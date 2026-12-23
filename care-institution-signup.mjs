import {regionFields,mountRegionSelect} from './care-region-select.mjs';
import {registrationNameLink} from './care-registration-link.mjs';
/** SOFTM-MEMBERS START 날짜:20261120 : 실제 기관 목록 검색과 증빙 제출을 기관회원 가입 흐름에 연결 */
import { api, refreshSession, download, previewPage } from './care-member-api.mjs';
import { notice, task, finishLoading } from './care-shell.mjs';
import { LABELS, read, write } from './care-workspace.mjs';
import { escapeHtml as esc } from './care-photos-common.js';
const content=document.getElementById('hcContent'),labels={draft:'작성 중',pending:'심사 대기',needs_info:'보완 요청',approved:'승인 완료',rejected:'반려'};
let current=null,searchRows=[];
const rawId=row=>row.source==='hira'?new TextDecoder().decode(Uint8Array.from(atob(row.institution_id.slice(5).replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))):row.source==='manual'?'':row.institution_id;
function registrationForm(user,old=null){
 current=old;searchRows=[];
 const additional=user.onboarding==='complete';
 let draftKey=`careInstitutionDraft:${user.id}:${old?.id||'new'}`;
 const cached=read(draftKey,additional?{}:read(`careInstitutionDraft:${user.id}`,{}));
 document.querySelector('h1').textContent=old?'기관 신청 수정':additional?'기관 추가 등록':'기관회원 가입';
 const fields=old?{institutionType:old.institution_type,institutionName:old.institution_name,institutionId:rawId(old),source:old.source,address:old.address,businessNumber:old.business_number,representative:old.representative,contactName:old.contact_name,contactPhone:old.contact_phone,contactEmail:old.contact_email}:cached;
 if(!old&&!fields.contactName)fields.contactName=user.name||'';
 if(!fields.contactEmail)fields.contactEmail=user.email||'';
 const input=(name,label,extra='')=>`<label>${label}<input name="${name}" value="${esc(fields[name]||'')}" ${extra} required></label>`;
 content.innerHTML=`<div class="hc-grid"><section class="hc-card white"><span class="hc-pill">기관회원 · ${old?esc(labels[old.status]):'정보 입력'}</span><h2 style="margin-top:16px">운영하시는 기관을 알려주세요</h2>${old?.review_reason?`<p class="hc-note">심사 안내: ${esc(old.review_reason)}</p>`:''}<div class="hc-note"><h3>가입 계정</h3><p>아이디: <strong>${esc(user.username||'미확인')}</strong></p><p>이메일 주소: <strong>${esc(user.email||'미등록 또는 확인 불가')}</strong></p></div><form id="registrationForm" class="hc-form">${additional?'':regionFields({...user,...Object.fromEntries(['province','city','town'].filter(k=>Object.hasOwn(cached,k)).map(k=>[k,cached[k]]))})}<label>기관 유형<select name="institutionType">${Object.entries(LABELS).map(([k,v])=>`<option value="${k}" ${fields.institutionType===k?'selected':''}>${v}</option>`).join('')}</select></label><div class="hc-note"><label>기관명으로 찾기<input id="institutionSearch" placeholder="기관명 또는 주소를 입력하세요" autocomplete="off"></label><div class="hc-actions" style="margin-top:12px"><button type="button" id="searchInstitutions" class="secondary">기관 검색</button><button type="button" id="manualInstitution" class="quiet">목록에 없는 기관</button></div><div id="institutionResults" class="hc-list" style="margin-top:12px"></div></div><input type="hidden" name="institutionId" value="${esc(fields.institutionId||'')}"><input type="hidden" name="source" value="${esc(fields.source||'manual')}">${input('institutionName','기관명','maxlength="120"')}${input('address','기관 주소','maxlength="200" autocomplete="street-address"')}<div class="hc-two">${input('businessNumber','사업자등록번호','maxlength="12" inputmode="numeric" placeholder="000-00-00000"')}${input('representative','대표자명','maxlength="80"')}</div><div class="hc-two">${input('contactName','담당자명','maxlength="80"')}${input('contactPhone','담당자 연락처','type="tel" maxlength="30"')}</div>${input('contactEmail','담당자 이메일','type="email" maxlength="200"')}<label>사업자등록증<input type="file" id="registrationDocument" accept="application/pdf,image/jpeg,image/png"><small class="hc-help">PDF·JPG·PNG · 10MB 이하 · 신청자와 심사 담당자만 확인합니다.</small></label>${old?.hasDocument?'<div class="hc-actions"><span class="hc-pill">증빙 첨부됨</span><button type="button" class="secondary" id="downloadDocument">첨부파일 확인</button></div>':''}<label class="check"><input type="checkbox" name="consent"><span>기관 운영 권한이 있으며 입력한 내용과 증빙이 사실임을 확인합니다.</span></label><p id="registrationError" role="alert" tabindex="-1" hidden style="color:#a43322;font-weight:700"></p><div class="hc-actions"><button type="submit" name="action" value="draft" class="secondary">작성 내용 저장</button><button type="submit" name="action" value="submit">기관 심사 신청 →</button></div></form></section><aside class="hc-stack"><section class="hc-card"><h2>기관 가입 진행</h2><ol class="hc-steps"><li><div><strong>기관회원 계정 확인</strong><small>기관회원은 아이디·비밀번호로 로그인</small></div></li><li><div><strong>기관정보와 증빙 제출</strong><small>사업자등록증으로 운영 권한 확인</small></div></li><li><div><strong>운영자 확인</strong><small>보완 요청·승인 결과는 이 화면에서 확인</small></div></li><li><div><strong>기관 정보 관리</strong><small>승인 후 운영정보·프로그램·사진 등록</small></div></li></ol></section><section class="hc-card"><h2>무료 시범운영</h2><p>결제정보 입력 없이 신청합니다. 운영정보는 직접 공개하기 전까지 초안으로 보관합니다.</p><a href="care-account.html">내 계정 보기 →</a></section></aside></div>`;
 if(!additional)mountRegionSelect(content);const form=document.getElementById('registrationForm');form.oninput=()=>write(draftKey,Object.fromEntries([...new FormData(form)].filter(([,value])=>typeof value==='string')));
 form.elements.institutionType.onchange=()=>{form.elements.institutionId.value='';form.elements.source.value='manual';searchRows=[];document.getElementById('institutionResults').replaceChildren();};
 document.getElementById('manualInstitution').onclick=()=>{form.elements.institutionId.value='';form.elements.source.value='manual';notice('기관명과 주소를 직접 입력해 주세요. 운영자가 자료를 확인합니다.');form.elements.institutionName.focus();};
 document.getElementById('searchInstitutions').onclick=event=>task(event.target,async()=>{const query=document.getElementById('institutionSearch').value.trim().toLowerCase();if(query.length<2)throw new Error('기관명이나 주소를 두 글자 이상 입력해 주세요.');searchRows=(await CareData.category(form.elements.institutionType.value)).filter(r=>`${r.n} ${r.a}`.toLowerCase().includes(query));const target=document.getElementById('institutionResults');target.innerHTML=searchRows.length?searchRows.slice(0,30).map((r,i)=>`<button type="button" class="quiet" data-pick="${i}" style="display:block;text-align:left;border-radius:12px"><strong>${esc(r.n)}</strong><small style="display:block">${esc(r.a)}</small></button>`).join(''):'<p>검색 결과가 없습니다. 다른 이름으로 검색하거나 직접 입력해 주세요.</p>';if(searchRows.length>30)notice('검색 결과 중 30곳을 표시합니다. 지역을 더 입력해 주세요.');target.onclick=e=>{const b=e.target.closest('[data-pick]');if(!b)return;const r=searchRows[Number(b.dataset.pick)];form.elements.institutionId.value=r.i;form.elements.institutionName.value=r.n;form.elements.address.value=r.a;form.elements.source.value=form.elements.institutionType.value==='nursing-hospital'?'hira':'nhis';target.innerHTML=`<p class="hc-pill">${esc(r.n)} 선택됨</p>`;form.oninput();};});
 document.getElementById('downloadDocument')?.addEventListener('click',e=>task(e.target,()=>download(`/api/registrations/${current.id}/document`,current.document_name||'사업자등록증')));
 form.onsubmit=event=>{event.preventDefault();const action=event.submitter.value;void task(event.submitter,async()=>{
 const errorBox=document.getElementById('registrationError');errorBox.hidden=true;errorBox.textContent='';
 form.querySelectorAll('[data-registration-field-error]').forEach(el=>el.remove());
 form.querySelectorAll('[aria-invalid="true"]').forEach(el=>{el.removeAttribute('aria-invalid');el.removeAttribute('aria-describedby');});
 const invalid=(name,message)=>{const input=form.elements.namedItem(name)||document.getElementById(name);if(input){input.setAttribute('aria-invalid','true');const help=document.createElement('small');help.id=`registration-error-${name}`;help.dataset.registrationFieldError='';help.textContent=message;help.style.color='#a43322';input.insertAdjacentElement('afterend',help);input.setAttribute('aria-describedby',help.id);input.focus();}throw new Error(message);};
 try{
 const body=Object.fromEntries(new FormData(form));
 for(const key of Object.keys(body))if(typeof body[key]==='string')body[key]=body[key].trim();
 if(!Object.hasOwn(LABELS,body.institutionType))invalid('institutionType','기관 유형을 선택해 주세요.');
 for(const [key,label] of [['institutionName','기관명'],['address','기관 주소'],['representative','대표자명'],['contactName','담당자명']])if(!body[key])invalid(key,`${label}을 입력해 주세요. 공백만 입력한 경우에는 저장되지 않습니다.`);
 if(!['manual','nhis','hira'].includes(body.source))invalid('institutionName','기관 검색에서 기관을 다시 선택하거나 목록에 없는 기관을 눌러 주세요.');
 if(body.source==='nhis'&&!/^\d{11}$/.test(body.institutionId||''))invalid('institutionName','기관 식별정보가 올바르지 않습니다. 기관 검색에서 다시 선택해 주세요.');
 if(body.source==='hira'&&(!(body.institutionId?.length>5)||body.institutionId.length>256))invalid('institutionName','병원 식별정보가 올바르지 않습니다. 기관 검색에서 다시 선택해 주세요.');

 if(!/^\d{10}$/.test(String(body.businessNumber||'').replace(/\D/g,'')))invalid('businessNumber','사업자등록번호는 숫자 10자리로 입력해 주세요.');
 if(!/^0[0-9 -]{8,14}$/.test(body.contactPhone||''))invalid('contactPhone','담당자 연락처를 0으로 시작하는 전화번호로 입력해 주세요. 예: 010-1234-5678');
 if(!/^\S+@\S+\.\S+$/.test(body.contactEmail||''))invalid('contactEmail','담당자 이메일 주소를 확인해 주세요.');
 const file=document.getElementById('registrationDocument').files[0];
 if(file&&(!['application/pdf','image/jpeg','image/png'].includes(file.type)||file.size>10*1024*1024))invalid('registrationDocument','사업자등록증은 10MB 이하 PDF·JPG·PNG 파일로 첨부해 주세요.');
 if(action==='submit'){
  if(body.consent!=='on')invalid('consent','기관 운영 권한과 입력 내용 확인에 동의해 주세요.');
  if(!file&&!current?.hasDocument)invalid('registrationDocument','사업자등록증을 첨부한 후 가입 신청을 제출해 주세요.');
 }
 current=await api('/api/registrations',{method:'POST',body:{...body,id:current?.id,revision:current?.revision}});
 try{write(draftKey,{});}catch{}
 draftKey=`careInstitutionDraft:${user.id}:${current.id}`;
 const route=new URL(location.href);route.searchParams.delete('add');route.searchParams.set('edit',current.id);history.replaceState(null,'',route);
 if(file){const data=new FormData();data.append('document',file);current=await api(`/api/registrations/${current.id}/document`,{method:'POST',body:data});}
 if(action==='submit'){
  if(!current.hasDocument)throw new Error('사업자등록증을 첨부해 주세요. 작성 내용은 저장되었습니다.');
  current=await api(`/api/registrations/${current.id}/submit`,{method:'POST',body:{revision:current.revision,consent:true,province:body.province||'',city:body.city||'',town:body.town||''}});
  const mail=current.approvalNotification;
  history.replaceState(null,'',previewPage('institution-signup.html'));
  await render({...user,onboarding:'complete'});notice(mail==='failed'?'기관 가입 신청은 제출되었으나 운영자 메일 발송에 실패했습니다.':'기관 가입 신청을 제출했습니다.',mail==='failed');
 }else{await render(user);notice('작성 내용과 첨부파일을 저장했습니다.');}
 }catch(error){if(error.code==='registration_required')error.message='서버에서 기관정보 형식을 확인하지 못했습니다. 사업자등록번호 10자리와 0으로 시작하는 연락처, 기관 선택 정보를 확인해 주세요. 입력 내용은 유지됩니다.';errorBox.textContent=error.message||'가입 신청을 처리하지 못했습니다. 다시 시도해 주세요.';errorBox.hidden=false;errorBox.scrollIntoView({block:'center',behavior:'smooth'});throw error;}
 });};
}
async function render(user){
 const registrations=await api('/api/registrations');
 const params=new URLSearchParams(location.search);
 const editable=row=>['draft','needs_info','rejected'].includes(row.status);
 const edit=registrations.find(row=>row.id===params.get('edit')&&editable(row));
 const listUrl=previewPage('institution-signup.html');
 const addUrl=previewPage('institution-signup.html?add=1');
 const myPage=previewPage('care-mypage.html?tab=inbox');
 const heading=document.querySelector('.hc-intro');
 heading.querySelector('.hc-kicker').textContent='기관회원';
 heading.querySelector('.hc-actions')?.remove();
 const formOpen=edit||!registrations.length||params.get('add')==='1';
 heading.insertAdjacentHTML('beforeend',`<div class="hc-actions">
  ${user.onboarding==='complete'?`<a class="hc-action secondary" href="${esc(myPage)}">마이페이지</a>`:''}
  ${formOpen&&registrations.length?`<a class="hc-action secondary" href="${esc(listUrl)}">기관별 심사 현황</a>`:''}
  ${!formOpen?`<a class="hc-action" href="${esc(addUrl)}">＋ 기관 추가</a>`:''}</div>`);
 if(formOpen){registrationForm(user,edit);return;}
 heading.querySelector('h1').textContent='기관별 심사 현황';
 content.innerHTML=`<div class="hc-grid"><div class="hc-stack">${registrations.map(r=>{
  const key=encodeURIComponent(r.institution_id);
  const manage=previewPage('institution-portal.html?institutionId='+key);
  const inbox=previewPage('care-mypage.html?tab=inbox&institutionId='+key);
  return `<section class="hc-card white"><span class="hc-pill ${r.status==='approved'?'':'warning'}">${labels[r.status]}</span>
  <h2 style="margin-top:12px">${registrationNameLink(r)}</h2><p>${esc(r.address)}</p>
  ${r.source==='nhis'?`<p>기관기호 ${esc(r.institution_id)}</p>`:''}
  ${r.review_reason?`<p class="hc-note">${esc(r.review_reason)}</p>`:''}
  <div class="hc-actions">
  ${editable(r)?`<a class="hc-action" href="${esc(previewPage('institution-signup.html?edit='+encodeURIComponent(r.id)))}">작성 이어가기</a>`:''}
  ${r.status==='approved'?`<a class="hc-action" href="${esc(manage)}">기관 정보 관리</a><a class="hc-action secondary" href="${esc(inbox)}">상담 수신함</a>`:''}
  ${r.hasDocument?`<button class="secondary" data-document="${esc(r.id)}">증빙 확인</button>`:''}</div></section>`;
 }).join('')}</div><aside class="hc-card"><h2>기관별 승인 안내</h2>
 <p>기관마다 사업자등록증을 첨부해 심사를 신청해 주세요. 새 기관을 심사하는 동안에도 이미 승인된 기관은 계속 관리할 수 있습니다.</p>
 <button id="refreshRegistrations" class="secondary">상태 새로고침</button></aside></div>`;
 content.querySelectorAll('[data-document]').forEach(b=>b.onclick=()=>task(b,()=>download(`/api/registrations/${b.dataset.document}/document`,'사업자등록증')));
 document.getElementById('refreshRegistrations').onclick=e=>task(e.target,()=>render(user));
}
try{const data=await refreshSession();if(!data?.user||data.user.kind!=='institution'){content.innerHTML='<section class="hc-card"><h2>기관회원 계정으로 시작해 주세요</h2><p>기관회원은 아이디·비밀번호로 로그인하고, 기관정보와 사업자등록증을 제출합니다.</p><div class="hc-actions"><a class="hc-action" href="care-account.html?view=signup&kind=institution">기관회원 가입</a><a class="hc-action secondary" href="care-account.html?return=institution-signup.html">기관회원 로그인</a></div></section>';}else{let email='';try{email=(await api('/api/auth/email')).email||'';}catch{}await render({...data.user,email});}}catch(e){notice(e.message,true);content.innerHTML='<a class="hc-action secondary" href="institution-signup.html">다시 연결</a>';}finally{finishLoading();}
/** SOFTM-MEMBERS END */
