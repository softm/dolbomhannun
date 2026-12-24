import {api,currentSession} from './care-member-api.mjs';
import {consultationApi} from './care-consultation-api.mjs';
import {ensureRecord,records} from './care-workspace.mjs';
import {escapeHtml as esc} from './care-photos-common.js';

const KEY='careConsultationReceipts:v1',days=90*86400000;
const owner=()=>currentSession()?.user?.id||null;
function guestReceipts(){
 try{return JSON.parse(localStorage.getItem(KEY)||'[]').filter(r=>r.expiresAt>Date.now()&&/^[a-f0-9-]{36}$/i.test(r.requestId)&&/^[A-Za-z0-9_-]{43}$/.test(r.receiptToken));}catch{return [];}
}
// Only the guest capability is persisted, never the personal request payload.
export function rememberGuestReceipt(body){
 if(owner())return;
 const receipts=guestReceipts().filter(r=>r.requestId!==body.requestId);
 receipts.push({requestId:body.requestId,receiptToken:body.receiptToken,expiresAt:Date.now()+days});
 localStorage.setItem(KEY,JSON.stringify(receipts.slice(-100)));
}
function proof(requestId){
 if(owner())return {requestId};
 const found=guestReceipts().find(r=>r.requestId===requestId);
 if(!found)throw Error('이 브라우저의 상담 접수 정보를 찾을 수 없습니다.');
 return {requestId,receiptToken:found.receiptToken};
}
const call=(path,options)=>owner()?api(path,options):consultationApi(path,options);
async function fetchOwnRequests(skipEmpty=false){
 const account=owner(),receipts=account?[]:guestReceipts().map(({requestId,receiptToken})=>({requestId,receiptToken}));
 if(skipEmpty&&!account&&!receipts.length)return [];
 const rows=await call('/api/consultation-requests/mine',{method:'POST',body:{receipts}});
 if(owner()!==account)return [];
 return rows;
}
// Detail views only retain the latest state per institution. Opening a popup must never create records.
export async function ownRequestStates(){
 const latest=new Map();
 for(const row of await fetchOwnRequests(true)){
  const key=row.institutionType+':'+row.institutionId;
  if(!latest.has(key)||row.createdAt>latest.get(key).createdAt)latest.set(key,row);
 }
 const states=new Map();
 for(const [key,{inboxStatus}] of latest){
  const state=inboxStatus==='completed'?'상담완료':
   ['read','in_progress'].includes(inboxStatus)?'상담중':'상담접수';
  states.set(key,state);
 }
 return states;
}
export async function loadOwnRequests(){
 const rows=await fetchOwnRequests();
 // Keep the existing care record, including questions and visits, intact.
 const known=new Set(records().map(r=>r.key));
 for(const r of rows){const key=r.institutionType+':'+r.institutionId;if(!known.has(key)){ensureRecord(r.institutionType,{i:r.institutionId,n:r.institutionName});known.add(key);}}
 return rows;
}
const field=(name,label,max,required=false,type='text')=>`<label>${label}<input name="${name}" type="${type}" maxlength="${max}" ${required?'required':''}></label>`;
const topics=['이용 가능 여부','비용','송영','방문 상담'];
const inboxLabels={new:'기관에 접수됨',read:'기관 확인함',in_progress:'기관 상담 중',completed:'기관 상담 완료'};
export function openRequestHistory(items,onChanged=()=>{}){
 const account=owner(),dialog=document.createElement('dialog');dialog.className='hc-dialog cr-request-dialog';dialog.setAttribute('aria-label','상담신청 상세');
 const previous=document.activeElement;document.body.append(dialog);dialog.showModal();
 let generation=0;
 const close=()=>dialog.close();
 const sessionChanged=()=>{if(owner()!==account)close();};
 addEventListener('care:session',sessionChanged);
 dialog.onclose=()=>{generation++;removeEventListener('care:session',sessionChanged);dialog.remove();if(previous?.isConnected)previous.focus();};
 function base(markup){dialog.innerHTML=`<div class="hc-row"><h2>상담신청 상세</h2><button type="button" class="secondary" data-close>닫기</button></div>${markup}`;dialog.querySelector('[data-close]').onclick=close;}
 function choose(){
  base(`<p>확인할 상담 신청을 선택하세요.</p><div class="hc-list">${items.map((r,i)=>`<button type="button" class="secondary" data-request-index="${i}">${esc(new Date(r.createdAt*1000).toLocaleString('ko-KR'))} · ${esc(inboxLabels[r.inboxStatus]||'운영자 접수')}</button>`).join('')}</div>`);
  dialog.querySelectorAll('[data-request-index]').forEach(b=>b.onclick=()=>void show(items[Number(b.dataset.requestIndex)]));
 }
 async function show(item){
  const ticket=++generation;base('<p role="status">접수 내용을 불러오고 있습니다.</p>');
  try{
   const detail=await call('/api/consultation-requests/mine/detail',{method:'POST',body:proof(item.id)});
   if(!dialog.open||ticket!==generation||owner()!==account)return;
   base(`<p><strong>${esc(detail.institutionName)}</strong> · ${esc(inboxLabels[detail.inboxStatus]||'운영자 접수')}</p><p class="hc-help">접수번호 ${esc(detail.id)} · 기존 접수의 정보만 수정합니다.</p>${items.length>1?'<button type="button" class="secondary" data-back>다른 신청 보기</button>':''}<form class="hc-form"><fieldset><legend>상담 주제</legend>${topics.map(t=>`<label class="check"><input type="checkbox" name="topics" value="${esc(t)}" ${detail.payload.topics?.includes(t)?'checked':''}>${esc(t)}</label>`).join('')}</fieldset>${field('applicantName','신청인 이름',80,true)}${field('phone','연락처',30,true,'tel')}${field('guardianName','보호자 이름',80)}${field('region','희망 지역',100)}${field('elderInfo','어르신과의 관계·연령',120)}<label>남기실 말씀<textarea name="message" maxlength="2000" rows="4"></textarea></label><p class="hc-help">저장한 내용은 기존 동의 범위에서 신청 기관에 반영됩니다. 이전에 발송된 메일은 변경되지 않습니다.</p><p role="status"></p><button type="submit">수정 저장</button></form>`);
   dialog.querySelector('[data-back]')?.addEventListener('click',choose);
   const form=dialog.querySelector('form'),status=form.querySelector('[role=status]');
   for(const key of ['applicantName','phone','guardianName','region','elderInfo','message'])form.elements[key].value=detail.payload[key]||'';
   form.elements.phone.pattern='0[0-9 -]{8,14}';
   form.onsubmit=async e=>{
    e.preventDefault();const button=e.submitter;button.disabled=true;status.textContent='저장 중…';
    try{const data=new FormData(form),updated=await call('/api/consultation-requests/mine/update',{method:'PATCH',body:{...proof(item.id),...Object.fromEntries(data),topics:data.getAll('topics'),revision:detail.revision}});
     if(owner()!==account||!dialog.open)return;
     detail.revision=updated.revision;status.textContent='상담신청 정보를 수정했습니다.';onChanged();
    }catch(error){status.textContent=error.message;status.dataset.error='true';}finally{button.disabled=false;}
   };
  }catch(error){if(dialog.open&&ticket===generation&&owner()===account){base(`<p role="alert">${esc(error.message)}</p><button type="button" class="secondary" data-retry>다시 불러오기</button>`);dialog.querySelector('[data-retry]').onclick=()=>void show(item);}}
 }
 if(items.length===1)void show(items[0]);else choose();
}
