import {mountQuestions,makeAttempt} from './care-consultation-options.mjs';
import {consultationApi as api} from './care-consultation-api.mjs';
import {refreshSession,currentSession} from './care-member-api.mjs';
import {rememberGuestReceipt,ownRequestStates} from './care-request-history.mjs?v=20261225-reapply';
import {ensureRecord} from './care-workspace.mjs';
import {prefillConsultation,submitConsultation,CONSULTATION_CONSENT} from './care-consultation-request-model.mjs';
const bubble='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-8 8H5l-3 2v-9a9 9 0 0 1 18-1Z"/><path d="M7 11h.01M11 11h.01M15 11h.01"/></svg>';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function mountConsultationButton(host,row,type,label="상담"){
 if(!host)return;let button=host.querySelector('.care-consult-trigger');if(!button){button=document.createElement('button');button.type='button';button.className='care-consult-trigger';host.append(button);}
 button.innerHTML=`${bubble}<span>${esc(label)}</span>`;
 button.disabled=false;button.setAttribute('aria-label',`${row.n} ${label}`);button.setAttribute('aria-haspopup','dialog');button.onclick=()=>openConsultation(row,type);
 return button;
}
let activeDialog;
async function sendMail(payload){
 try{await import('./partner-inquiry-config.js');}catch{return false;}
 const key=globalThis.PARTNER_INQUIRY_CONFIG?.accessKey;if(!key)return false;
 const response=await fetch('https://api.web3forms.com/submit',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({access_key:key,...payload}),signal:AbortSignal.timeout(18000)});
 const result=await response.json();if(response.ok&&result.success===true)return true;
 return result.success===false&&response.status<500?false:null;
}
export function openConsultation(row,type,placement,reapply=false){
 if(activeDialog?.open){activeDialog.focus();return;}
 const previous=document.activeElement,dialog=document.createElement('dialog');activeDialog=dialog;dialog.className='care-consult-dialog';dialog.setAttribute('aria-labelledby','careConsultTitle');
 const field=(name,label,attrs='')=>`<label class="care-consult-field">${label}<input name="${name}" ${attrs}></label>`;
 dialog.innerHTML=`<header class="care-consult-head"><div><small>돌봄 상담</small><h2 id="careConsultTitle">궁금한 점을 남겨 주세요</h2></div><button class="care-consult-close" type="button" aria-label="상담창 닫기">×</button></header><div class="care-consult-scroll"><p class="care-consult-notice">운영자와 선택한 기관의 승인된 담당자가 확인해요.</p><div class="care-consult-context"><small>함께 알아볼 기관</small><strong>${esc(row.n)}</strong></div><form class="care-consult-form"><fieldset><legend>어떤 점이 궁금하세요? <small>(선택)</small></legend><div class="care-consult-topics">${['이용 가능 여부','비용','송영','방문 상담'].map(topic=>`<label><input type="checkbox" name="topics" value="${topic}"><span>${topic}</span></label>`).join('')}</div></fieldset><div class="care-consult-fields">${field('applicantName','신청인 이름 · 필수','required maxlength="80" autocomplete="name" placeholder="이름"')}${field('phone','연락처 · 필수','required type="tel" maxlength="30" autocomplete="tel" placeholder="010-0000-0000" pattern="0[0-9 -]{8,14}"')}</div><details class="care-consult-optional" open><summary>상담에 도움이 되는 정보 <small>선택</small></summary><div class="care-consult-fields">${field('guardianName','보호자 이름','maxlength="80" autocomplete="off" placeholder="보호자 이름"')}${field('region','희망 지역','maxlength="100" autocomplete="off" placeholder="예: 부천시 소사구"')}</div>${field('elderInfo','어르신과의 관계·연령','maxlength="120" autocomplete="off" placeholder="예: 어머니, 82세 · 실명·진료정보 제외"')}</details><label class="care-consult-field"><span>남기실 말씀 <small>(선택)</small></span><textarea name="message" maxlength="2000" rows="2" placeholder="편한 연락 시간이나 궁금한 점을 알려 주세요."></textarea></label><input type="text" name="website" tabindex="-1" autocomplete="off" hidden><label class="care-consult-consent"><input type="checkbox" name="consent" required><span>상담 접수를 위한 개인정보 수집·이용 및 메일 전송에 동의합니다. <a href="privacy.html#consultation" target="_blank" rel="noopener">내용 보기</a></span></label><label class="care-consult-consent"><input type="checkbox" name="institutionConsent" required><span>선택한 기관에 신청인·보호자 이름, 연락처와 입력한 상담 내용을 제공하는 데 동의합니다. 보유기간은 접수일로부터 90일입니다. <a href="privacy.html#consultation" target="_blank" rel="noopener">내용 보기</a></span></label><p class="care-consult-status" role="status" aria-live="polite"></p><button class="care-consult-submit" type="submit">상담 요청 보내기</button></form><section class="care-consult-success" hidden aria-live="polite"><span aria-hidden="true">✓</span><h3 tabindex="-1">상담 요청을 접수했어요</h3><p data-result></p><code data-receipt></code><button type="button" class="care-consult-submit" data-retry-mail hidden>메일 알림 다시 보내기</button><a class="care-consult-submit" href="${recordUrl(type,row.i)}">상담기록 보기</a><button type="button" class="care-consult-submit" data-done>확인</button></section></div>`;
 const scrollRoot=document.documentElement,previousOverflow=scrollRoot.style.overflow;document.body.append(dialog);dialog.showModal();scrollRoot.style.overflow='hidden';
 const form=dialog.querySelector('form'),status=form.querySelector('[role=status]'),submit=form.querySelector('[type=submit]'),close=dialog.querySelector('.care-consult-close');let busy=false,snapshot=null,snapshotOwner=null,generation=0;const touched=new Set(),autofilled=new Map();
 if(reapply){
  dialog.querySelector('#careConsultTitle').textContent='새 상담을 신청합니다';
  submit.textContent='재상담 신청하기';
 }
 mountQuestions(form,type);
 let attempt;
 if(placement&&globalThis.crypto?.randomUUID){
  attempt=makeAttempt(row,type,placement);
  void api('/api/consultation-requests/open',{method:'POST',body:attempt}).catch(()=>{});
 }
 form.addEventListener('input',event=>touched.add(event.target.name));
 const finish=()=>{if(!busy)dialog.close();};close.onclick=finish;dialog.querySelector('[data-done]').onclick=finish;dialog.querySelector('[data-retry-mail]').onclick=()=>form.requestSubmit();dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 dialog.addEventListener('close',()=>{scrollRoot.style.overflow=previousOverflow;generation++;removeEventListener('care:session',onSession);dialog.remove();if(activeDialog===dialog)activeDialog=null;if(previous?.isConnected)previous.focus();});
 const fill=values=>{for(const [key,value]of Object.entries(values)){const input=form.elements.namedItem(key);if(input&&!touched.has(key)&&(!input.value||autofilled.has(key))){input.value=value;autofilled.set(key,value);}}};
 let accountId=currentSession()?.user?.id;
 function onSession(event){const next=event.detail?.user;if(accountId!==next?.id){generation++;for(const [key,value]of autofilled){const input=form.elements.namedItem(key);if(input?.value===value)input.value='';}autofilled.clear();accountId=next?.id;}if(!snapshot)fill(prefillConsultation(next));}
 addEventListener('care:session',onSession);
 void(async()=>{try{const session=await refreshSession();if(!dialog.open||snapshot)return;accountId=session?.user?.id;fill(prefillConsultation(session?.user));if(session?.user?.kind==='personal'&&session.user.onboarding==='complete'){const ticket=++generation;const data=await api('/api/me/care-recipient');if(dialog.open&&!snapshot&&ticket===generation&&currentSession()?.user?.id===session.user.id)fill(prefillConsultation(session.user,data.guardian));}}catch{/* Manual entry remains available when profile lookup fails. */}})();
 form.onsubmit=async event=>{
  event.preventDefault();if(busy)return;if(!snapshot&&!form.reportValidity())return;
  if(!snapshot){snapshotOwner=currentSession()?.user?.id||null;const values=new FormData(form),token=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');snapshot={...Object.fromEntries(values),attempt,requestId:crypto.randomUUID(),receiptToken:token,institutionId:String(row.i),institutionName:row.n,institutionType:type,topics:values.getAll('topics'),consent:values.has('consent'),institutionConsent:values.has('institutionConsent'),consentVersion:CONSULTATION_CONSENT};}
  busy=true;generation++;dialog.querySelector('[data-retry-mail]').disabled=true;close.disabled=true;submit.disabled=true;form.querySelectorAll('input,textarea').forEach(x=>x.disabled=true);status.dataset.error='false';status.textContent='상담 내용을 안전하게 접수하고 있어요.';
  try{if(snapshotOwner!==(currentSession()?.user?.id||null)){snapshot=null;form.querySelectorAll('input,textarea').forEach(x=>x.disabled=false);throw Error('로그인 상태가 바뀌었습니다. 신청 내용을 확인하고 다시 보내 주세요.');}rememberGuestReceipt(snapshot);const result=await submitConsultation(snapshot,{api,sendMail,onSaved:()=>{try{if(snapshotOwner===(currentSession()?.user?.id||null)){markSubmitted(type,row.i);ensureRecord(type,row);}}catch{/* Server receipt remains available in My Page. */}status.textContent='접수 완료 · 메일 알림을 보내고 있어요.';}});form.hidden=true;const success=dialog.querySelector('.care-consult-success');success.hidden=false;success.querySelector('[data-result]').textContent=result.notificationStatus==='reported_sent'?'선택한 기관에 상담 요청을 접수했고 운영자에게 메일 알림을 보냈어요. 남겨 주신 연락처로 안내드리겠습니다.':result.notificationStatus==='failed'?'상담 내용은 저장됐지만 메일 알림을 보내지 못했어요. 아래에서 알림만 다시 보낼 수 있습니다.':'상담 내용은 저장됐어요. 메일 알림의 완료 여부는 확인되지 않았습니다. 중복 접수는 하지 않으셔도 됩니다.';success.querySelector('[data-retry-mail]').hidden=result.notificationStatus!=='failed';success.querySelector('[data-receipt]').textContent=`접수번호 ${result.id}`;success.querySelector('h3').focus();}
  catch(error){status.dataset.error='true';status.textContent=`${error.message} 입력 내용은 이 창에 유지됩니다.`;submit.textContent='접수 상태 다시 확인';if(error.status&&error.status<500&&error.status!==409){snapshot=null;form.querySelectorAll('input,textarea').forEach(x=>x.disabled=false);submit.textContent='상담 요청 보내기';}}
  finally{busy=false;close.disabled=false;submit.disabled=false;dialog.querySelector('[data-retry-mail]').disabled=false;}
 };
 return dialog;
}

const recordUrl=(type,id)=>'care-mypage.html?tab=records#consult='+encodeURIComponent(type+':'+id);
const consultationPrompts={
 facility:['입소가 가능할까요?','빈자리와 비용을 문의해 보세요.'],
 daycare:['지금 이용할 수 있을까요?','빈자리와 송영 지역을 문의해 보세요.'],
 'short-stay':['단기 입소가 가능할까요?','희망 날짜와 비용을 문의해 보세요.'],
 'nursing-hospital':['입원이 가능할까요?','입원 절차와 비용을 문의해 보세요.'],
 'welfare-equipment':['어떤 용구를 이용할 수 있을까요?','구입과 대여 비용을 문의해 보세요.']
};
export function mountDetailConsultation(badges,phone,row,type){
 const [title,hint]=consultationPrompts[type]??(type.startsWith('home-')
  ?['우리 집으로 방문이 가능할까요?','방문 지역과 일정을 문의해 보세요.']
  :['지금 이용할 수 있을까요?','이용 방법과 비용을 문의해 보세요.']);
 const card=document.createElement('div');
 card.className='care-consult-card';
 card.innerHTML=`<div><strong>${esc(title)}</strong><span>${esc(hint)}</span></div>`;
 badges.after(card);
 const request=mountConsultationButton(card,row,type,'이 기관에 상담 신청');
 const action=mountConsultationButton(phone.parentElement,row,type);
 phone.after(action);
 const key=type+':'+row.i;
 const retry=document.createElement('button');
 retry.type='button';
 retry.className='care-request-again';
 retry.textContent='새 상담 신청';
 const surface=phone.id==='detailPhone'?'popup':'full';
 retry.onclick=()=>openConsultation(row,type,surface+'-card');
 card.firstElementChild.append(retry);
 displayStatus=()=>{
  if(!card.isConnected)return;
  const state=submitted.get(key)||'',done=state==='상담완료';
  card.classList.toggle('has-request',!!state);
  card.dataset.consultState=state;
  card.querySelector('strong').textContent=state?'✓ '+state:title;
  card.querySelector('div span').textContent=done?'새 상담을 신청할 수 있어요.':state?'신청 내역을 확인하세요.':hint;
  retry.hidden=!state||done;
  for(const button of [request,action]){
   const isCard=button===request;
   const history=state&&(isCard||!done);
   const label=isCard?(done?'이전 상담기록 보기':state==='상담접수'?'신청 내용 확인':state?'상담기록 보기':'이 기관에 상담 신청')
    :(done?'재상담':state||'상담');
   button.dataset.consultState=state;
   button.querySelector('span').textContent=label;
   button.setAttribute('aria-label',row.n+' '+label+(history&&!isCard?' · 상담기록 보기':''));
   if(history)button.removeAttribute('aria-haspopup');
   else button.setAttribute('aria-haspopup','dialog');
   button.onclick=()=>{
    if(history)location.href=recordUrl(type,row.i);
    else openConsultation(row,type,surface+(isCard?'-card':'-dock'),done);
   };
  }
 };
 displayStatus();
 void syncStatus();
}

// Hold only institution keys and status labels in this page, scoped to the active session.
let submitted=new Map(),displayStatus,revision=0,loadedAt=0,pending;
const statusOwner=()=>currentSession()?.user?.id??null;
let account=statusOwner();
function markSubmitted(type,id){
 revision++;pending=null;loadedAt=0;
 submitted.set(type+':'+id,'상담접수');
 displayStatus?.();
 paintIndicators();
}
function syncStatus(force=false){
 if(pending||(!force&&Date.now()-loadedAt<60000))return pending;
 const ticket=revision;
 pending=ownRequestStates().then(states=>{
  if(ticket!==revision)return;
  submitted=states;
  loadedAt=Date.now();
  displayStatus?.();
  paintIndicators();
 }).catch(()=>{/* Leave the normal application form available offline. */})
 .finally(()=>{if(ticket===revision)pending=null;});
 return pending;
}
function resetStatus(){
 revision++;account=statusOwner();submitted.clear();loadedAt=0;pending=null;
 displayStatus?.();
 paintIndicators();
 if(displayStatus||indicatorType)void syncStatus();
}
addEventListener('care:session',()=>{if(account!==statusOwner())resetStatus();});
addEventListener('storage',event=>{if(!account&&(!event.key||event.key==='careConsultationReceipts:v1'))resetStatus();});
addEventListener('pageshow',event=>{if(event.persisted)resetStatus();});

// Reconcile changes made in the institution inbox without reloading the page.
function refreshVisible(){
 if(!document.hidden&&(indicatorType||displayStatus)&&!activeDialog?.open)void syncStatus(true);
}
document.addEventListener('visibilitychange',refreshVisible);
setInterval(()=>{if(submitted.size)refreshVisible();},60000);

let indicatorType;
export function paintIndicator(node){
 const state=submitted.get((node.dataset.consultType||indicatorType)+':'+node.dataset.consultIndicator)||'';
 node.hidden=!state;
 if(node.dataset.consultState===state)return;
 node.dataset.consultState=state;
 const pin=node.classList.contains('care-request-pin');
 node.textContent=pin?(state==='상담완료'?'✓':state==='상담중'?'…':'접'):state+' ›';
 node.title=pin?state:state+' · 상담기록 보기';
 node.setAttribute('aria-label',node.title);
}
function paintIndicators(){
 if(!indicatorType)return;
 for(const node of document.querySelectorAll('[data-consult-indicator]')){
  paintIndicator(node);
 }
}
export function bindIndicators(type){
 indicatorType=type;
 paintIndicators();
 void syncStatus();
 return (id,service=type)=>submitted.get(service+':'+id)||'';
}
