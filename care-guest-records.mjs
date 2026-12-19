import {mergeConsultationFields} from './care-consultation-model.mjs';
import {api,currentSession} from './care-member-api.mjs';
import {records,write} from './care-workspace.mjs';
import {guestHeaders,guestToken} from './care-share-activity.mjs';
const embedded=parent!==self&&new URLSearchParams(location.search).get('embed')==='1';
let sessionOwner=Symbol('initial');
let generation=0,ready=false,revision=0,busy=false,applying=false,timer,baseline=[],pending=false;
const guest=()=>typeof sessionOwner!=='symbol'&&!currentSession()?.user;
const baselineKey=()=> 'careGuestRecordBase:'+guestToken();
function savedBase(){try{return JSON.parse(sessionStorage.getItem(baselineKey())||'[]');}catch{return [];}}
function setBase(rows){try{sessionStorage.setItem(baselineKey(),JSON.stringify(rows));}catch{}}
const outboxKey=()=> 'careGuestRecordPending:'+guestToken();
function pendingRead(){try{return JSON.parse(localStorage.getItem(outboxKey())||'null');}catch{return null;}}
function pendingSave(){try{const rows=records(),old=pendingRead(),keys=new Set(rows.map(r=>r.key));localStorage.setItem(outboxKey(),JSON.stringify({records:rows,removed:[...new Set([...(old?.removed||[]),...baseline.filter(r=>!keys.has(r.key)).map(r=>r.key)])].filter(k=>!keys.has(k)),at:Date.now()}));}catch{}}
function pendingClear(rows){try{const queued=pendingRead();if(!queued||JSON.stringify(queued.records)===JSON.stringify(rows))localStorage.removeItem(outboxKey());}catch{}}

function status(message,error=false){document.dispatchEvent(new CustomEvent('care:guest-save',{detail:{message,error}}));const node=document.getElementById('hcStatus');if(node&&/^care-record/.test(document.body.dataset.page||'')){node.textContent=message;node.dataset.error=String(error);}}
function merge(remote,local){const map=new Map(remote.map(r=>[r.key,r]));for(const row of local){const old=map.get(row.key);if(!old){map.set(row.key,row);continue;}const latest=(row.updatedAt||0)>=(old.updatedAt||0)?row:old;const earlier=latest===row?old:row;map.set(row.key,{...latest,...mergeConsultationFields(row.type,earlier,latest)});}return [...map.values()];}
export async function syncGuestRecords(){
 if(embedded||!guest()||busy)return;const ticket=generation;busy=true;
 try{
  const headers=guestHeaders();
  if(!ready){const remote=await api('/api/guest/records',{headers});if(ticket!==generation||!guest())return;revision=remote.revision;const queued=pendingRead(),local=merge(queued?.records||[],records()).filter(r=>remote.records.some(x=>x.key===r.key)||!savedBase().some(x=>x.key===r.key&&JSON.stringify(x)===JSON.stringify(r))),removed=new Set(queued?.removed||[]),combined=merge(remote.records.filter(r=>!removed.has(r.key)||(r.updatedAt||0)>(queued?.at||0)),local);baseline=remote.records;setBase(remote.records);applying=true;try{write('careMemberRecords:v1',combined);}finally{applying=false;}ready=true;dispatchEvent(new CustomEvent('care:records-loaded'));}
  const local=records();if(JSON.stringify(local)===JSON.stringify(baseline)){pending=false;pendingClear(local);return;}
  const response=await api('/api/guest/records',{method:'PUT',headers:{...headers,'If-Match':String(revision)},body:{records:local}});if(ticket!==generation||!guest())return;
  revision=response.revision;baseline=local;setBase(local);pending=false;pendingClear(local);status('이 브라우저의 상담 기록을 서버에 저장했습니다.');
  if(JSON.stringify(records())!==JSON.stringify(local))schedule();
 }catch(e){if(ticket!==generation)return;status(e.status===409?'다른 화면에서 변경된 기록이 있습니다. 이 화면의 내용을 복사한 뒤 새로 열어 주세요.': '서버 저장 대기 중 · '+e.message,true);if(e.status!==409){clearTimeout(timer);timer=setTimeout(()=>void syncGuestRecords(),15000);}}
 finally{busy=false;if(ticket!==generation&&guest())schedule();}
}
function schedule(){if(applying||!guest())return;if(embedded){parent.postMessage({type:'care:record-change'},location.origin);return;}pending=true;pendingSave();clearTimeout(timer);timer=setTimeout(()=>void syncGuestRecords(),600);}
addEventListener('care:workspace-change',schedule);
addEventListener('care:session',()=>{const owner=currentSession()?.user?.id||'';if(owner===sessionOwner)return;sessionOwner=owner;generation++;ready=false;revision=0;baseline=[];clearTimeout(timer);if(guest())setTimeout(()=>void syncGuestRecords(),0);});
addEventListener('online',()=>{if(guest())void syncGuestRecords();});
addEventListener('pagehide',()=>{if(guest()&&pending)pendingSave();});

addEventListener('message',event=>{if(event.origin===location.origin&&event.data?.type==='care:record-change'&&[...document.querySelectorAll('.care-call-record iframe')].some(f=>f.contentWindow===event.source))schedule();});
