import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createWorkspaceSync,workspaceHost,workspaceSignature} from '../care-workspace-sync.mjs';
import {TYPES,mergeSnapshots,applySnapshot,snapshot,saveConditions,setBasket} from '../care-workspace.mjs';

const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const empty=()=>({v:1,conditions:null,consultations:[],baskets:{},savedStates:{}});
const fixture=(remote=empty(),local=empty())=>{
 let revision=remote?1:0,conflicts=0,requests=[],errors=[],loaded=0;
 const sync=createWorkspaceSync({delay:15,
  snapshot:()=>structuredClone(local),applySnapshot:value=>{local=structuredClone(value);sync.schedule();},
  mergeSnapshots:(remote,local)=>({...remote,...local,conditions:local.conditions||remote?.conditions||null}),
  api:async(path,options={})=>{
   assert.equal(path,'/api/me/workspace');requests.push(options.method||'GET');
   if(!options.method)return {workspace:structuredClone(remote),revision};
   if(conflicts>0){conflicts--;revision++;throw Object.assign(Error('conflict'),{status:409});}
   assert.equal(options.headers['If-Match'],String(revision));remote=structuredClone(options.body);return {revision:++revision};
  },onError:e=>errors.push(e),onLoaded:()=>loaded++});
 sync.setOwner('member');
 return {sync,requests,errors,change(value){local={...local,conditions:value};sync.schedule();},conflicts(n){conflicts=n;},get remote(){return remote;},get loaded(){return loaded;}};
};
test('idle and identical events cause one GET, no PUT; object order is not a change',async()=>{
 const f=fixture();await f.sync.run();for(let i=0;i<10;i++)f.sync.schedule();await wait(60);
 assert.deepEqual(f.requests,['GET']);assert.equal(f.loaded,1);
 assert.equal(workspaceSignature({b:2,a:1}),workspaceSignature({a:1,b:2}));
});
test('new account with no data does not create an empty workspace',async()=>{
 const f=fixture(null);await f.sync.run();await wait(45);assert.deepEqual(f.requests,['GET']);
 f.change({address:'changed'});await wait(45);assert.deepEqual(f.requests,['GET','PUT']);
});
test('input burst and repeated same value are debounced to a single PUT',async()=>{
 const f=fixture();await f.sync.run();for(let i=0;i<10;i++)f.change({address:'test '+i});
 await wait(65);assert.deepEqual(f.requests,['GET','PUT']);assert.equal(f.remote.conditions.address,'test 9');
 f.change({address:'test 9'});await wait(45);assert.equal(f.requests.length,2);
});
test('409 conflict refetch succeeds once and then stays idle',async()=>{
 const f=fixture();await f.sync.run();f.conflicts(1);f.change({address:'new'});await wait(70);
 assert.deepEqual(f.requests,['GET','PUT','GET','PUT']);assert.equal(f.remote.conditions.address,'new');
});
test('409 retry limit: repeated unchanged events do not restart; genuine edit resumes',async()=>{
 const f=fixture();await f.sync.run();f.conflicts(3);f.change({address:'new'});await wait(65);
 assert.deepEqual(f.requests,['GET','PUT','GET','PUT','GET','PUT']);assert.equal(f.errors.length,1);
 for(let i=0;i<5;i++){f.sync.schedule();await wait(25);}
 assert.equal(f.requests.length,6);
 f.change({address:'newer'});await wait(50);assert.deepEqual(f.requests.slice(6),['GET','PUT']);
 assert.equal(f.remote.conditions.address,'newer');
});
test('edit during PUT is not overwritten; the latest value is written next',async()=>{
 let local=empty(),resolvePut,requests=[],rev=1;
 const sync=createWorkspaceSync({delay:10,snapshot:()=>structuredClone(local),applySnapshot:x=>{local=x;},mergeSnapshots:(r,l)=>l,api:async(p,o={})=>{
  if(!o.method)return {workspace:empty(),revision:rev};
  requests.push(o.body.conditions.address);
  if(requests.length===1)await new Promise(resolve=>{resolvePut=resolve;});
  return {revision:++rev};
 }});
 sync.setOwner('a');await sync.run();local.conditions={address:'first'};const pending=sync.run();
 local.conditions={address:'second'};sync.schedule();resolvePut();await pending;await wait(40);
 assert.deepEqual(requests,['first','second']);assert.equal(local.conditions.address,'second');
});
test('old account GET response cannot overwrite switched account',async()=>{
 let local=empty(),resolveOld,applied=0,requests=0;
 const sync=createWorkspaceSync({snapshot:()=>local,applySnapshot:x=>{applied++;local=x;},mergeSnapshots:(r,l)=>r||l,api:async()=>{requests++;return new Promise(resolve=>{resolveOld=resolve;});}});
 sync.setOwner('old');const pending=sync.run();sync.setOwner('');local={...empty(),conditions:{address:'new account'}};
 resolveOld({workspace:{...empty(),conditions:{address:'old account'}},revision:4});await pending;
 assert.equal(applied,0);assert.equal(requests,1);assert.equal(local.conditions.address,'new account');
});
test('same-origin frame uses tab host; cross-origin host is not contacted',()=>{
 const top={location:{origin:'https://example.test'}};top.top=top;
 assert.equal(workspaceHost(top),top);assert.equal(workspaceHost({top,location:top.location}),top);
 const cross={top,location:{origin:'https://other.test'}};assert.equal(workspaceHost(cross),cross);
});
test('canonical shell module identity across entry points and iframe forwarding',()=>{
 for(const file of readdirSync(new URL('../',import.meta.url)).filter(x=>/\.(html|js|mjs)$/.test(x)&&x!=='member-shell.js')){
  const source=readFileSync(new URL('../'+file,import.meta.url),'utf8');
  assert.doesNotMatch(source,/care-shell\.mjs\?v=/,file);
 }
 const shell=readFileSync(new URL('../care-shell.mjs',import.meta.url),'utf8');
 assert.match(shell,/if\(embedded\)\{host\.dispatchEvent/);
 assert.match(shell,/if\(!embedded\)\{const changed=workspaceSync\.setOwner/);
});
test('real workspace merge retains saved states, removals, conditions and consultation fields',()=>{
 const data=new Map(),events=[];
 globalThis.sessionStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};
 globalThis.dispatchEvent=e=>events.push(e.type);
 const remote={v:1,conditions:{type:'facility',address:'saved',radius:3,preferences:[]},consultations:[],savedStates:Object.fromEntries(TYPES.map(t=>[t,t==='facility'?[{institutionId:'a',isSaved:true,isCompare:false,createdAt:1,updatedAt:1},{institutionId:'b',isSaved:false,isCompare:false,createdAt:2,updatedAt:3}]:[]])),baskets:{},activeCompare:{}};
 try{
  applySnapshot(mergeSnapshots(remote,snapshot()));
  assert.deepEqual(snapshot().baskets.facility,['a']);
  assert.equal(snapshot().savedStates.facility.find(r=>r.institutionId==='b').isSaved,false);
  assert.deepEqual(snapshot().conditions,remote.conditions);
  const before=events.length;saveConditions(remote.conditions);assert.equal(events.length,before);
  setBasket('facility',['a','c']);assert.deepEqual(snapshot().baskets.facility,['a','c']);
 }finally{delete globalThis.sessionStorage;delete globalThis.dispatchEvent;}
});
