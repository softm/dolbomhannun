import {acceptSession, api, login, safeReturn, signup} from './care-member-api.mjs';
import {notice} from './care-shell.mjs';
import {showAccountToast} from './assets/account/account-menu.mjs';
import {escapeHtml as esc} from './care-photos-common.js';

const root=document.getElementById('hcContent');
const params=new URLSearchParams(location.search);
const isAdmin=params.get('kind')==='admin';
const returnTo=safeReturn(params.get('return'));
const loginUrl=`care-account.html?kind=${isAdmin?'admin&admin=1':'institution'}&return=${encodeURIComponent(returnTo)}`;
const usernameField='<label>아이디<input name="username" required minlength="4" maxlength="32" pattern="[a-zA-Z0-9][a-zA-Z0-9_.-]{3,31}" autocomplete="username" placeholder="영문·숫자 4~32자"></label>';
const emailField='<label>이메일 주소<input type="email" name="email" required maxlength="254" autocomplete="email" placeholder="name@example.com"></label>';
const codeInput=(describedBy='emailCodeStatus')=>`<label>인증번호<input type="text" name="code" required inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" placeholder="6자리 숫자" aria-describedby="${describedBy}"></label>`;
const codeField=codeInput();
const passwordField=(name,label,autocomplete)=>`<label>${label}<input type="password" name="${name}" required minlength="8" maxlength="128" autocomplete="${autocomplete}" placeholder="8자 이상 입력해 주세요"></label>`;
const confirmationField='<label>새 비밀번호 확인<input type="password" name="passwordConfirm" required minlength="8" maxlength="128" autocomplete="new-password" placeholder="새 비밀번호를 다시 입력해 주세요"></label>';
const termsField='<label class="check"><input type="checkbox" name="terms" required><span><a href="terms.html" target="_blank" rel="noopener">서비스 이용약관</a>과 <a href="privacy.html" target="_blank" rel="noopener">회원정보 처리 안내</a>에 동의합니다. (필수)</span></label>';
const side='<aside class="hc-card"><span class="hc-pill">가족의 선택을 함께</span><h2 style="margin-top:20px">찾은 기관을 비교하고<br>다음 질문을 준비하세요.</h2><ol class="hc-steps"><li><div><strong>한눈에 시설 비교</strong><small>공개 정보의 출처와 확인 날짜까지</small></div></li><li><div><strong>상담과 방문 기록</strong><small>질문·답변·방문 점검을 한곳에</small></div></li><li><div><strong>가족과 함께 확인</strong><small>선택한 기록만 안전하게 공유</small></div></li></ol><hr><a href="index.html">지도에서 먼저 둘러보기 →</a></aside>';

function title(text){document.querySelector('h1').textContent=text;}
function errorNotice(message){if(!showAccountToast(message))notice(message,true);}
function validate(form,names){
 const fields=names?names.map(name=>form.elements[name]).filter(Boolean):[...form.elements];
 const email=fields.find(field=>field.name==='email'&&field.willValidate);
 if(email){
  const address=email.value.trim();
  if(!address||address.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(address)||address.split('@').length!==2||email.validity.typeMismatch){
   email.focus();
   errorNotice(!address?'이메일을 입력해 주세요.':'올바른 이메일 주소를 입력해 주세요.');
   return false;
  }
 }
 const invalid=fields.find(field=>field.willValidate&&!field.validity.valid);
 if(!invalid)return true;
 invalid.focus();
 errorNotice(invalid.validationMessage||'입력 내용을 확인해 주세요.');
 return false;
}
function validPasswordPair(form){
 const password=form.elements.password,confirmation=form.elements.passwordConfirm;
 if(password.value===confirmation.value)return true;
 confirmation.focus();
 errorNotice('새 비밀번호가 일치하지 않습니다.');
 return false;
}
function bindSubmit(form,handler,{confirmPassword=false,preValidate=()=>true,canSubmit=()=>true}={}){
 form.noValidate=true;
 let pending=false;
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(pending||!preValidate()||!validate(form)||(confirmPassword&&!validPasswordPair(form)))return;
  pending=true;
  const button=event.submitter;
  if(button)button.disabled=true;
  try{await handler(new FormData(form));}
  catch(error){errorNotice(error?.message||'요청을 완료하지 못했습니다. 다시 시도해 주세요.');}
  finally{pending=false;if(button)button.disabled=!canSubmit();}
 });
}
function value(form,name){return String(form.elements[name]?.value||'');}
function identityValue(name,input){const raw=value(input,name);return name==='username'||name==='email'?raw.trim().toLowerCase():raw;}
function identity(form,names){return Object.fromEntries(names.map(name=>[name,identityValue(name,form)]));}
function sameIdentity(first,second){return JSON.stringify(first)===JSON.stringify(second);}
function sendButton(label='인증번호 받기'){return `<button type="button" class="secondary" data-email-send>${label}</button>`;}
function codeStatus(id='emailCodeStatus'){return `<p id="${id}" class="hc-help" data-code-status role="status" aria-live="polite"></p>`;}

function bindEmailChallenge(form,{request,identityNames,requestFields=identityNames,sentMessage,onReset=()=>{}}){
 const button=form.querySelector('[data-email-send]'),code=form.elements.code,status=form.querySelector('[data-code-status]');
 let challenge=null,timer=null,pending=false;
 const reset=message=>{
  clearInterval(timer);timer=null;challenge=null;code.value='';button.disabled=false;button.textContent='인증번호 받기';
  status.textContent=message||'';onReset();
 };
 const current=()=>{
  if(!challenge||Date.now()>=challenge.expiresAt||!sameIdentity(challenge.identity,identity(form,identityNames))){
   if(challenge)reset('인증번호가 만료되었거나 입력 정보가 바뀌었습니다. 다시 받아 주세요.');
   return null;
  }
  return challenge;
 };
 form.addEventListener('input',event=>{
  if(identityNames.includes(event.target.name)&&challenge&&!sameIdentity(challenge.identity,identity(form,identityNames)))reset('입력 정보가 바뀌어 인증번호를 다시 받아야 합니다.');
  if(event.target===code)code.value=code.value.replace(/\D/g,'').slice(0,6);
 });
 button.addEventListener('click',async()=>{
  if(pending||button.disabled)return;
  if(requestFields.includes('terms')&&!form.elements.terms.checked){errorNotice('서비스 이용에대한 동의가 필요합니다.');form.elements.terms.focus();return;}
  if(!validate(form,requestFields))return;
  const lockedFields=[...new Set([...identityNames,...requestFields])].map(name=>form.elements[name]).filter(Boolean);
  const wasDisabled=lockedFields.map(field=>field.disabled);
  lockedFields.forEach(field=>{field.disabled=true;});
  pending=true;button.disabled=true;button.textContent='발송 중…';
  try{
   const result=await request(identity(form,identityNames));
   if(typeof result?.challengeId!=='string'||!result.challengeId)throw new Error('인증 요청을 확인하지 못했습니다. 다시 시도해 주세요.');
   const seconds=Number(result.expiresIn);
   if(!Number.isFinite(seconds)||seconds<=0)throw new Error('인증 유효시간을 확인하지 못했습니다. 다시 시도해 주세요.');
   challenge={id:result.challengeId,expiresAt:Date.now()+seconds*1000,identity:identity(form,identityNames)};
   const update=()=>{
    const remaining=Math.max(0,Math.ceil(((challenge?.expiresAt||0)-Date.now())/1000));
    if(remaining===0){reset('인증번호가 만료되었습니다. 다시 받아 주세요.');return;}
    button.disabled=true;
    button.textContent=`재발송 가능 ${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`;
    status.textContent=`${sentMessage} 인증번호는 ${Math.floor(remaining/60)}분 ${remaining%60}초 뒤 만료됩니다.`;
   };
   timer=setInterval(update,1000);update();
  }catch(error){reset('');errorNotice(error?.message||'인증번호를 요청하지 못했습니다.');}
  finally{lockedFields.forEach((field,index)=>{field.disabled=wasDisabled[index];});pending=false;}
 });
 return {getChallenge:current,reset};
}

function verificationControl(message){
 return `<button type="button" class="secondary" data-email-verify>인증번호 확인</button><p data-email-verified class="hc-help" role="status" aria-live="polite">${message}</p>`;
}
function passwordVerificationFields(label='새 비밀번호'){
 return `${verificationControl('인증번호 확인 후 비밀번호를 입력할 수 있습니다.')}<fieldset data-reset-password disabled style="border:0;margin:0;padding:0;min-width:0;display:grid;gap:12px">${passwordField('password',label,'new-password')}${confirmationField}</fieldset>`;
}
// OTP verification is shared across signup, reset / password change, and enrollment.
function bindVerifiedEmail(form,{request,verifyRequest,complete,identityNames,requestFields=identityNames,sentMessage,withPassword=false,lockedMessage,successMessage,extraValidate=()=>true}){
 const passwordFields=form.querySelector('[data-reset-password]'),submit=form.querySelector('[type=submit]'),verify=form.querySelector('[data-email-verify]'),verifiedStatus=form.querySelector('[data-email-verified]');
 let grant=null,verifying=false;
 const lock=()=>{grant=null;if(passwordFields){passwordFields.disabled=true;form.elements.password.value='';form.elements.passwordConfirm.value='';}submit.disabled=true;verify.disabled=verifying;verifiedStatus.textContent=lockedMessage;};
 const otp=bindEmailChallenge(form,{identityNames,requestFields,sentMessage,request,onReset:lock});
 form.addEventListener('input',event=>{
  if(grant&&[...identityNames,'code'].includes(event.target.name))otp.reset('입력 정보가 바뀌어 인증번호를 다시 받아야 합니다.');
 });
 verify.addEventListener('click',async()=>{
  if(verifying||grant||!extraValidate())return;
  const challenge=otp.getChallenge();
  if(!challenge){errorNotice('인증번호를 먼저 요청해 주세요.');return;}
  if(!validate(form,[...identityNames,'code']))return;
  const fields=[...new Set([...identityNames,...requestFields,'code'])].map(name=>form.elements[name]).filter(Boolean),wasDisabled=fields.map(field=>field.disabled);
  const values=identity(form,identityNames),code=value(form,'code');
  fields.forEach(field=>{field.disabled=true;});verifying=true;verify.disabled=true;
  try{
   const result=await verifyRequest(values,challenge.id,code);
   if(otp.getChallenge()!==challenge)return;
   const seconds=Number(result?.expiresIn);
   if(result?.verified!==true||typeof result.verificationToken!=='string'||!result.verificationToken||!Number.isFinite(seconds)||seconds<=0)throw Error('인증번호를 확인해 주세요.');
   challenge.expiresAt=Math.min(challenge.expiresAt,Date.now()+seconds*1000);
   grant={id:challenge.id,token:result.verificationToken};if(passwordFields)passwordFields.disabled=false;submit.disabled=false;verifiedStatus.textContent=successMessage;if(withPassword)form.elements.password.focus();else submit.focus();
  }catch(error){lock();errorNotice(error?.message||'인증번호를 확인해 주세요.');}
  finally{fields.forEach((field,index)=>{field.disabled=wasDisabled[index];});verifying=false;verify.disabled=Boolean(grant);}
 });
 const canSubmit=()=>{const current=otp.getChallenge();return Boolean(grant&&current&&current.id===grant.id);};
 bindSubmit(form,async()=>{
  try{await complete(grant,value(form,'password'));otp.reset('');}
  catch(error){if(error?.code==='invalid_code')otp.reset('인증번호를 다시 요청해 주세요.');throw error;}
 },{confirmPassword:withPassword,canSubmit,preValidate:()=>{
  if(!extraValidate())return false;
  if(!canSubmit()){lock();errorNotice('인증번호를 먼저 확인해 주세요.');return false;}return true;
 }});
}
function bindPasswordReset(form,{request,complete}){
 bindVerifiedEmail(form,{
  identityNames:['username','email'],sentMessage:'등록된 이메일로 인증번호를 보냈습니다.',request,withPassword:true,
  lockedMessage:'인증번호 확인 후 새 비밀번호를 입력할 수 있습니다.',successMessage:'인증이 완료되었습니다. 새 비밀번호를 입력해 주세요.',
  verifyRequest:(fields,challengeId,code)=>api('/api/auth/email/reset/verify',{method:'POST',body:{username:fields.username,challengeId,code}}),
  complete:async(grant,password)=>{
   await api('/api/auth/email/reset/confirm',{method:'POST',body:{username:value(form,'username'),challengeId:grant.id,verificationToken:grant.token,password}});
   await complete(password);
  }
 });
}

export function emailSignupView(){
 title('기관·기업회원 가입');
 root.innerHTML=`<div class="hc-grid"><section class="hc-card white"><span class="hc-pill">기관 운영자 전용</span><h2 style="margin-top:16px">기관·기업회원 계정을 만드세요</h2><p>개인회원은 기존 Google·카카오·네이버 로그인으로 시작할 수 있습니다.</p><form class="hc-form" id="emailSignupForm"><input type="hidden" name="kind" value="institution">${usernameField}${emailField}<div class="hc-otp-row">${sendButton()}${codeField}</div>${codeStatus()}${passwordVerificationFields('비밀번호')}${termsField}<p class="hc-help">인증번호는 5분 동안 유효합니다. 계정을 만든 다음 기관정보와 사업자등록증을 제출해 운영 권한을 확인합니다.</p><button type="submit" disabled>기관회원 계정 만들기</button></form><p><a href="${esc(loginUrl)}">기관 로그인으로 돌아가기</a></p></section>${side}</div>`;
 const form=root.querySelector('#emailSignupForm');
 const termsValid=()=>{if(!form.elements.terms.checked){errorNotice('서비스 이용에대한 동의가 필요합니다.');form.elements.terms.focus();return false;}return true;};
 bindVerifiedEmail(form,{
  identityNames:['username','email'],requestFields:['username','email','terms'],sentMessage:'입력하신 이메일로 인증번호를 보냈습니다.',withPassword:true,extraValidate:termsValid,
  lockedMessage:'인증번호 확인 후 비밀번호를 입력할 수 있습니다.',successMessage:'인증이 완료되었습니다. 비밀번호를 입력해 주세요.',
  request:fields=>api('/api/auth/email/signup/request',{method:'POST',body:{kind:'institution',terms:form.elements.terms.checked,username:fields.username,email:fields.email}}),
  verifyRequest:(fields,challengeId,code)=>api('/api/auth/email/signup/verify',{method:'POST',body:{kind:'institution',terms:form.elements.terms.checked,username:fields.username,email:fields.email,challengeId,code}}),
  complete:async(grant,password)=>{
   await signup({kind:'institution',terms:form.elements.terms.checked,username:value(form,'username'),email:value(form,'email'),password,challengeId:grant.id,verificationToken:grant.token});
   location.href='institution-signup.html';
  }
 });
}

export function emailRecoverView(){
 title(isAdmin?'관리자 비밀번호 재설정':'기관회원 비밀번호 재설정');
 root.innerHTML=`<div class="hc-grid"><section class="hc-card white"><span class="hc-pill">${isAdmin?'관리자 전용':'기관·기업회원 전용'}</span><h2 style="margin-top:16px">등록된 이메일로 본인 확인</h2><p>가입 아이디와 등록 이메일을 입력해 주세요.</p><form class="hc-form" id="emailResetForm">${usernameField}${emailField}<div class="hc-otp-row">${sendButton()}${codeField}</div>${codeStatus()}${passwordVerificationFields()}<p class="hc-help">인증번호는 5분 동안 유효합니다. 개인회원은 가입에 사용한 Google·카카오·네이버 버튼으로 로그인해 주세요.</p><button type="submit" disabled>비밀번호 재설정</button></form><p><a href="${esc(loginUrl)}">로그인으로 돌아가기</a></p></section>${side}</div>`;
 const form=root.querySelector('#emailResetForm');
 bindPasswordReset(form,{
  request:fields=>api('/api/auth/email/reset/request',{method:'POST',body:{username:fields.username,email:fields.email}}),
  complete:()=>{acceptSession(null);location.href=loginUrl;}
 });
}

export async function emailPasswordView(data,panel=null){
 if((data.user.kind!=='institution'&&!data.isAdmin)||!data.user.username){notice('이 계정은 아이디 비밀번호 변경을 사용할 수 없습니다.',true);location.replace('care-account.html');return;}
 if(!panel)title('비밀번호 변경');
 const target=panel||root;
 const shell=(body)=>`${panel?'':'<div class="hc-grid">'}<section class="hc-card white"><span class="hc-pill">계정 보안</span><h2 style="margin-top:16px">등록된 이메일로 본인 확인</h2>${body}</section>${panel?'':side+'</div>'}`;
 target.innerHTML=shell('<p class="hc-help" role="status" aria-live="polite">등록된 이메일 정보를 불러오는 중…</p>');
 let emailState;
 try{emailState=await api('/api/auth/email');}
 catch(error){
  target.innerHTML=shell(`<p class="hc-help" role="status">${esc(error?.message||'이메일 인증 정보를 불러오지 못했습니다.')}</p><button type="button" class="secondary" data-retry>다시 불러오기</button>${panel?'':'<p><a href="care-account.html">내 정보로 돌아가기</a></p>'}`);
  target.querySelector('[data-retry]')?.addEventListener('click',()=>{void emailPasswordView(data,panel);});
  return;
 }
 if(!emailState.enabled||!emailState.email||!emailState.verified){
  target.innerHTML=shell(`<p>비밀번호를 변경하려면 계정에 인증된 이메일이 필요합니다. ${emailState.enabled?'계정 보안 탭에서 이메일 인증을 먼저 완료해 주세요.':'현재 이메일 인증을 사용할 수 없습니다.'}</p>${emailState.enabled?'<p><a href="care-account.html?view=security#emailAuthSection">이메일 인증하러 가기</a></p>':''}${panel?'':'<p><a href="care-account.html">내 정보로 돌아가기</a></p>'}`);
  return;
 }
 target.innerHTML=shell(`<p>등록된 이메일 <strong>${esc(emailState.email)}</strong>로 인증번호를 보내드립니다.</p><form class="hc-form" id="passwordChangeForm"><input type="hidden" name="username" value="${esc(data.user.username)}"><input type="hidden" name="email" value="${esc(emailState.email)}"><div class="hc-otp-row">${sendButton()}${codeInput('passwordCodeStatus')}</div>${codeStatus('passwordCodeStatus')}${passwordVerificationFields()}<p class="hc-help">인증번호는 5분 동안 유효합니다. 인증번호를 확인한 후 새 비밀번호를 입력해 주세요. 변경하면 다른 로그인 세션은 종료됩니다.</p><button type="submit" disabled>비밀번호 변경</button></form><p id="passwordChanged" class="hc-help" role="status" hidden></p>${panel?'':'<p><a href="care-account.html">내 정보로 돌아가기</a></p>'}`);
 const form=target.querySelector('#passwordChangeForm');
 bindPasswordReset(form,{
  request:()=>api('/api/auth/email/reset/request',{method:'POST',body:{username:data.user.username,email:emailState.email}}),
  complete:async password=>{
   acceptSession(null);
   try{await login({username:data.user.username,password});}catch{}
   form.hidden=true;
   const changed=target.querySelector('#passwordChanged');changed.hidden=false;changed.textContent='비밀번호를 변경했습니다. 이 계정의 다른 로그인 세션은 종료되었습니다.';
  }
 });
}

export async function mountEmailSecurity(data){
 if((data.user.kind!=='institution'&&!data.isAdmin)||!data.user.username)return;
 root.querySelector('#emailAuthSection')?.remove();
 const profile=root.querySelector('#profileForm')?.closest('section');
 if(!profile)return;
 root.querySelector('#passwordForm')?.closest('section')?.remove();
 const section=document.createElement('section');section.id='emailAuthSection';section.className='hc-card white';section.innerHTML='<h2>계정 보안</h2><div data-email-auth-status class="hc-help" role="status" aria-live="polite">이메일 인증 정보를 불러오는 중…</div>';
 const panel=root.querySelector('#accountSecurityPanel');
 if(panel)panel.append(section);else profile.insertAdjacentElement('afterend',section);
 if(location.hash==='#emailAuthSection')section.scrollIntoView({block:'start'});
 const status=section.querySelector('[data-email-auth-status]');
 const passwordLink=document.createElement('a');passwordLink.className='hc-action secondary';passwordLink.href=`care-account.html?view=password&kind=${data.isAdmin?'admin':'institution'}`;passwordLink.textContent='비밀번호 변경';if(!panel)section.append(passwordLink);
 let emailState;
 try{emailState=await api('/api/auth/email');}
 catch(error){
  status.textContent=error?.message||'이메일 인증 정보를 불러오지 못했습니다.';
  const retry=document.createElement('button');retry.type='button';retry.className='secondary';retry.textContent='다시 불러오기';retry.addEventListener('click',()=>{retry.disabled=true;void mountEmailSecurity(data);});section.append(retry);return;
 }
 if(!emailState.enabled){status.textContent='현재 이메일 인증을 사용할 수 없습니다.';return;}
 const verifiedLabel=emailState.verified?'<span class="hc-pill">인증 완료</span>':'<span class="hc-pill warning">미인증</span>';
 status.innerHTML=`<p>등록 이메일: <strong>${esc(emailState.email||'없음')}</strong> ${verifiedLabel}</p><p>${emailState.email?'이메일 변경':'이메일 등록'}은 현재 비밀번호 재확인 후 진행됩니다.</p>`;
 const form=document.createElement('form');form.className='hc-form';form.id='emailEnrollForm';
 form.innerHTML=`<label>이메일 주소<input type="email" name="email" required maxlength="254" autocomplete="email" value="${esc(emailState.email||'')}" placeholder="name@example.com"></label>${passwordField('currentPassword','현재 비밀번호','current-password')}<div class="hc-otp-row">${sendButton('인증번호 받기')}<label>인증번호<input type="text" name="code" required inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" placeholder="6자리 숫자" aria-describedby="emailCodeStatus"></label></div>${codeStatus()}${verificationControl('인증번호 확인 후 이메일을 변경할 수 있습니다.')}<button type="submit" disabled>이메일 ${emailState.email?'변경':'등록'} 완료</button>`;
 section.append(form);
 bindVerifiedEmail(form,{
  identityNames:['email','currentPassword'],sentMessage:'입력하신 이메일로 인증번호를 보냈습니다.',
  lockedMessage:'인증번호 확인 후 이메일을 변경할 수 있습니다.',successMessage:'인증이 완료되었습니다. 이메일 등록 또는 변경을 완료해 주세요.',
  request:fields=>api('/api/auth/email/enroll/request',{method:'POST',body:{email:fields.email,currentPassword:fields.currentPassword}}),
  verifyRequest:(fields,challengeId,code)=>api('/api/auth/email/enroll/verify',{method:'POST',body:{email:fields.email,currentPassword:fields.currentPassword,challengeId,code}}),
  complete:async grant=>{
   const result=await api('/api/auth/email/enroll/confirm',{method:'POST',body:{email:value(form,'email'),currentPassword:value(form,'currentPassword'),challengeId:grant.id,verificationToken:grant.token}});
   notice(result.verified?'이메일 인증을 완료했습니다.':'이메일 정보를 확인해 주세요.');
   await mountEmailSecurity(data);
  }
 });
}
