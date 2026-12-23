// One writer per same-origin tab; embedded views share its sessionStorage.
export function workspaceHost(root=globalThis){
 try{if(root.top&&root.top!==root&&root.top.location.origin===root.location.origin)return root.top;}catch{}
 return root;
}

// Object property order is not a change; array ordering (e.g. saved institutions) is.
export function workspaceSignature(value){
 return JSON.stringify(value,(_,item)=>item&&typeof item==='object'&&!Array.isArray(item)
  ?Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])):item);
}

const emptyWorkspace=value=>value?.v===1&&!value.conditions&&!value.consultations?.length&&
 !Object.values(value.savedStates||{}).some(rows=>rows.length)&&!Object.values(value.baskets||{}).some(rows=>rows.length);

export function createWorkspaceSync({api,snapshot,applySnapshot,mergeSnapshots,onLoaded=()=>{},onError=()=>{},delay=400,maxAttempts=3}){
 let owner='',generation=0,revision=0,baseline=null,ready=false,busy=null,timer=null,applying=false,blocked=null;
 const signature=()=>workspaceSignature(snapshot());
 const cancelTimer=()=>{if(timer!==null)clearTimeout(timer);timer=null;};
 function setOwner(next){
  if(next===owner)return false;
  cancelTimer();owner=next;generation++;revision=0;baseline=null;ready=false;busy=null;blocked=null;return true;
 }
 function schedule({force=false}={}){
  if(!owner||applying)return;
  if(force)blocked=null;
  if(busy)return; // completion checks the latest local snapshot, not just the sent body
  cancelTimer();
  timer=setTimeout(()=>{
   timer=null;
   // Read only after the current storage transaction (basket and selection
   // keys are written together) and after the input debounce.
   const local=signature();
   if((ready&&local===baseline)||blocked===local)return;
   void run().catch(()=>{});
  },delay);
 }
 async function run(){
  if(!owner)return null;
  cancelTimer();
  if(busy)return busy;
  const ticket=generation,isCurrent=()=>ticket===generation;
  blocked=null;
  const work=(async()=>{
   let loaded=false;
   for(let attempt=0;attempt<maxAttempts;attempt++){
    if(!isCurrent())return null;
    if(!ready){
     const remote=await api('/api/me/workspace');
     if(!isCurrent())return null;
     // Merge against the latest local edits, then apply before PUT so an edit
     // made while PUT is pending can never be replaced by that response.
     const local=snapshot(),merged=mergeSnapshots(remote.workspace,local);
     revision=remote.revision;baseline=workspaceSignature(remote.workspace??(emptyWorkspace(merged)?merged:null));
     if(workspaceSignature(local)!==workspaceSignature(merged)){
      applying=true;try{applySnapshot(merged);}finally{applying=false;}
     }
     ready=true;loaded=true;
    }
    const local=snapshot(),sent=workspaceSignature(local);
    if(sent===baseline){if(loaded)onLoaded();return local;}
    try{
     const response=await api('/api/me/workspace',{method:'PUT',headers:{'If-Match':String(revision)},body:local});
     if(!isCurrent())return null;
     revision=response.revision;baseline=sent;
     if(loaded)onLoaded();
     return local;
    }catch(error){
     if(!isCurrent())return null;
     if(error.status!==409)throw error;
     ready=false;
     // Refetch with the new revision at most twice in this run.
     if(attempt===maxAttempts-1)throw error;
    }
   }
  })();
  busy=work;
  try{return await work;}
  catch(error){
   if(isCurrent()){
    // A real new edit, reconnect, or explicit retry can resume. Identical
    // render/storage events cannot restart an exhausted retry loop.
    blocked=signature();
    onError(error);
   }
   throw error;
  }finally{
   if(isCurrent()){
    busy=null;
    if(blocked===null)schedule();
   }
  }
 }
 return {setOwner,schedule,run};
}
