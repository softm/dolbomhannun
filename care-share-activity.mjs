import {bindLinkActions} from './shared/link-actions.mjs';
import {api,refreshSession} from './care-member-api.mjs';
const KEY='careGuestOwner:v1',pageEventId=crypto.randomUUID();
export function guestToken(){let token=localStorage.getItem(KEY);if(!/^[A-Za-z0-9_-]{43}$/.test(token||'')){token=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');localStorage.setItem(KEY,token);}return token;}
export const guestHeaders=()=>({'X-Care-Guest':guestToken()});
export async function activityApi(path,options={}){await refreshSession();return api(path,{...options,headers:{...guestHeaders(),...options.headers}});}
export function visitFields(){let visitor;try{visitor=sessionStorage.getItem('careShareVisitor');if(!visitor){visitor=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');sessionStorage.setItem('careShareVisitor',visitor);}}catch{visitor=guestToken();}return {eventId:pageEventId,visitor};}
export async function createFamilyShare(body){return activityApi('/api/activity/shares',{method:'POST',body:{...body,kind:'family'}});}
export async function recordDelivery(id,delivery){return activityApi('/api/activity/shares/'+id,{method:'PATCH',body:{delivery}});}
// Bind after URL preparation. The later button click provides a fresh user gesture.
export function bindTrackedLink({result,title,share,copy,input,status}){
 share.hidden=copy.hidden=false;
 input.value=result.url;input.hidden=false;input.onclick=()=>input.select();
 const primary=bindLinkActions({share,copy,input,status,resolve:()=>({title,url:result.url}),
  onResult:delivery=>{if(delivery!=='failed')void recordDelivery(result.id,delivery).catch(()=>{});}});
 primary.focus({preventScroll:true});
}
export async function sharePublic({kind,type,ids,title}){
 const dialog=document.createElement('dialog');dialog.className='care-activity-dialog';dialog.setAttribute('aria-label','기관 정보 공유');
 dialog.innerHTML='<h2>공유</h2><p data-state role="status">공유 링크를 준비하고 있습니다.</p><input readonly aria-label="공유 링크" hidden><div><button type="button" data-native hidden>링크 공유</button><button type="button" data-copy hidden>링크 복사</button><button type="button" data-close>닫기</button></div>';
 const previous=document.activeElement;document.body.append(dialog);dialog.showModal();dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.onclose=()=>{dialog.remove();previous?.focus({preventScroll:true});};
 const state=dialog.querySelector('[data-state]');
 try{
  const result=await activityApi('/api/activity/shares',{method:'POST',body:{kind,type,ids,title}});if(!dialog.isConnected)return;
  const input=dialog.querySelector('input');input.value=result.url;input.hidden=false;state.textContent='링크 생성과 링크 방문 횟수가 기록됩니다.';
  bindTrackedLink({result,title,input,status:state,share:dialog.querySelector('[data-native]'),copy:dialog.querySelector('[data-copy]')});
 }catch(e){state.textContent=e.message;}
}
const style=document.createElement('style');style.textContent='.care-activity-dialog{box-sizing:border-box;width:min(440px,calc(100vw - 24px));padding:24px;border:1px solid #d3e4df;border-radius:22px;color:#173f35}.care-activity-dialog::backdrop{background:#102d3566}.care-activity-dialog input{box-sizing:border-box;width:100%;padding:12px;border:1px solid #bcd5cd;border-radius:10px}.care-activity-dialog>div{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}.care-activity-dialog button{min-height:44px;padding:10px 16px;border:1px solid #bedbd2;border-radius:12px;background:#087e68;color:white;font:inherit}.care-activity-dialog [hidden]{display:none!important}';document.head.append(style);
const sid=new URL(location.href).searchParams.get('sid');if(sid&&/^[a-f0-9-]{36}$/i.test(sid)){const body={id:sid,...visitFields()};const send=()=>activityApi('/api/activity/visit',{method:'POST',body}).catch(()=>{});void send();addEventListener('online',send,{once:true});}
