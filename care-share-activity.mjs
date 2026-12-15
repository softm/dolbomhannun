import {api,refreshSession} from './care-member-api.mjs';
const KEY='careGuestOwner:v1',pageEventId=crypto.randomUUID();
export function guestToken(){let token=localStorage.getItem(KEY);if(!/^[A-Za-z0-9_-]{43}$/.test(token||'')){token=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');localStorage.setItem(KEY,token);}return token;}
export const guestHeaders=()=>({'X-Care-Guest':guestToken()});
export async function activityApi(path,options={}){await refreshSession();return api(path,{...options,headers:{...guestHeaders(),...options.headers}});}
export function visitFields(){let visitor;try{visitor=sessionStorage.getItem('careShareVisitor');if(!visitor){visitor=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');sessionStorage.setItem('careShareVisitor',visitor);}}catch{visitor=guestToken();}return {eventId:pageEventId,visitor};}
export async function createFamilyShare(body){return activityApi('/api/activity/shares',{method:'POST',body:{...body,kind:'family'}});}
export async function recordDelivery(id,delivery){return activityApi('/api/activity/shares/'+id,{method:'PATCH',body:{delivery}});}
export async function sharePublic({kind,type,ids,title}){
 const dialog=document.createElement('dialog');dialog.className='care-activity-dialog';dialog.setAttribute('aria-label','기관 정보 공유');
 dialog.innerHTML='<h2>공유</h2><p data-state role="status">공유 링크를 준비하고 있습니다.</p><input readonly aria-label="공유 링크" hidden><div><button type="button" data-native hidden>공유하기</button><button type="button" data-copy hidden>링크 복사</button><button type="button" data-close>닫기</button></div>';
 const previous=document.activeElement;document.body.append(dialog);dialog.showModal();dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.onclose=()=>{dialog.remove();previous?.focus({preventScroll:true});};
 const state=dialog.querySelector('[data-state]');
 try{
  const result=await activityApi('/api/activity/shares',{method:'POST',body:{kind,type,ids,title}});if(!dialog.isConnected)return;
  const input=dialog.querySelector('input');input.value=result.url;input.hidden=false;state.textContent='링크 생성과 링크 방문 횟수가 기록됩니다.';
  const act=async(button,delivery,fn)=>{button.disabled=true;try{await fn();await recordDelivery(result.id,delivery);state.textContent=delivery==='copied'?'링크를 복사했습니다.':'공유 창에서 전달했습니다.';}catch(e){state.textContent=e.name==='AbortError'?'공유를 취소했습니다.':e.message||'공유하지 못했습니다. 링크를 직접 복사해 주세요.';if(e.name==='AbortError')void recordDelivery(result.id,'cancelled').catch(()=>{});}finally{button.disabled=false;}};
  const copy=dialog.querySelector('[data-copy]');copy.hidden=false;copy.onclick=()=>act(copy,'copied',()=>navigator.clipboard.writeText(result.url));
  const native=dialog.querySelector('[data-native]');native.hidden=!navigator.share;native.onclick=()=>act(native,'shared',()=>navigator.share({title,url:result.url}));input.onclick=()=>input.select();
 }catch(e){state.textContent=e.message;}
}
const style=document.createElement('style');style.textContent='.care-activity-dialog{box-sizing:border-box;width:min(440px,calc(100vw - 24px));padding:24px;border:1px solid #d3e4df;border-radius:22px;color:#173f35}.care-activity-dialog::backdrop{background:#102d3566}.care-activity-dialog input{box-sizing:border-box;width:100%;padding:12px;border:1px solid #bcd5cd;border-radius:10px}.care-activity-dialog>div{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}.care-activity-dialog button{min-height:44px;padding:10px 16px;border:1px solid #bedbd2;border-radius:12px;background:#087e68;color:white;font:inherit}.care-activity-dialog [hidden]{display:none!important}';document.head.append(style);
const sid=new URL(location.href).searchParams.get('sid');if(sid&&/^[a-f0-9-]{36}$/i.test(sid)){const body={id:sid,...visitFields()};const send=()=>activityApi('/api/activity/visit',{method:'POST',body}).catch(()=>{});void send();addEventListener('online',send,{once:true});}
