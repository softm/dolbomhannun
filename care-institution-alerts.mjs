import {api,currentSession} from './care-member-api.mjs';
let owner='',generation=0,timer=0,busy=false;const cursors=new Map();
const key=uid=>`careInstitutionAlerts:${uid}`;
export function alertsEnabled(){try{return localStorage.getItem(key(currentSession()?.user?.id))==='1';}catch{return false;}}
export async function enableInstitutionAlerts(){
 let permission='unavailable';
 if(typeof window.hannunConsultationNotification==='function')permission=window.hannunConsultationNotification({action:'request'});
 else if('Notification' in window&&isSecureContext)permission=await Notification.requestPermission();
 if(permission==='granted'||permission==='requested'){try{localStorage.setItem(key(currentSession().user.id),'1');}catch{}return permission;}
 throw new Error(permission==='denied'?'알림이 차단되어 있습니다. 브라우저 또는 앱 설정에서 허용해 주세요.':'이 환경은 시스템 알림을 지원하지 않습니다. 화면 안의 새 상담 안내는 계속 표시됩니다.');
}
export function disableInstitutionAlerts(){try{localStorage.removeItem(key(currentSession()?.user?.id));}catch{}}
function announce(){
 let banner=document.getElementById('careInboxAlert');if(!banner){banner=document.createElement('aside');banner.id='careInboxAlert';banner.setAttribute('role','status');banner.style.cssText='position:fixed;top:72px;right:16px;z-index:20000;max-width:calc(100vw - 32px);padding:14px 18px;background:#164e43;color:#fff;border-radius:14px;box-shadow:0 6px 24px #0002;display:flex;gap:18px;align-items:center';banner.innerHTML='<a href="institution-inbox.html" style="color:inherit;font-weight:700">새 상담이 도착했어요 · 수신함 열기</a><button type="button" aria-label="새 상담 안내 닫기" style="min-width:44px;min-height:44px;background:transparent;color:inherit;border:0;font-size:24px">×</button>';banner.querySelector('button').onclick=()=>banner.remove();document.body.append(banner);}
}
async function systemAlert(seq){
 if(!alertsEnabled())return;
 if(typeof window.hannunConsultationNotification==='function'){window.hannunConsultationNotification({action:'show',id:String(seq)});return;}
 if(!('Notification' in window)||Notification.permission!=='granted')return;
 const options={body:'기관 상담 수신함에서 확인해 주세요.',tag:'care-institution-consultation',data:{url:'institution-inbox.html'}};
 const registration=await navigator.serviceWorker?.getRegistration();
 if(registration?.active)await registration.showNotification('새 상담이 도착했습니다',options);
 else{const n=new Notification('새 상담이 도착했습니다',options);n.onclick=()=>{location.href='institution-inbox.html';n.close();};}
}
async function poll(){
 const user=currentSession()?.user;if(!owner||user?.id!==owner||busy)return;
 const ticket=generation;busy=true;
 try{
  const rows=await api('/api/institution-inbox');if(ticket!==generation)return;
  const ids=new Set(rows.map(row=>row.id));for(const id of cursors.keys())if(!ids.has(id))cursors.delete(id);
  dispatchEvent(new CustomEvent('care:inbox-access',{detail:{institutionIds:[...ids]}}));
  let changed=false,latest=0;
  for(const row of rows){const old=cursors.get(row.id);if(old!==undefined&&row.latestSeq>old){changed=true;latest=Math.max(latest,row.latestSeq);}cursors.set(row.id,row.latestSeq);}
  if(changed){announce();void systemAlert(latest).catch(()=>{});dispatchEvent(new CustomEvent('care:inbox-updated'));}
 }catch(error){if(ticket===generation&&(error.status===401||error.status===403)){dispatchEvent(new CustomEvent('care:inbox-access',{detail:{institutionIds:[]}}));owner='';cursors.clear();document.getElementById('careInboxAlert')?.remove();}}
 finally{busy=false;if(owner){clearTimeout(timer);timer=setTimeout(poll,ticket!==generation?500:(document.hidden?60000:20000));}}
}
function sessionChanged(){const user=currentSession()?.user,next=user?.kind==='institution'&&user.onboarding==='complete'?user.id:'';if(next===owner)return;clearTimeout(timer);generation++;owner=next;cursors.clear();document.getElementById('careInboxAlert')?.remove();if(owner)void poll();}
if(typeof window!=='undefined'){addEventListener('care:session',sessionChanged);document.addEventListener('visibilitychange',()=>{if(!document.hidden){clearTimeout(timer);void poll();}});addEventListener('pageshow',sessionChanged);sessionChanged();}

addEventListener('care:notification-permission',event=>{if(!event.detail?.granted)disableInstitutionAlerts();});
