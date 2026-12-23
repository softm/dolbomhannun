import {refreshSession,currentSession,api,previewPage,isAdminPreviewWindow} from './care-member-api.mjs';
import {finishLoading} from './care-shell.mjs';
import {alertsEnabled,enableInstitutionAlerts,disableInstitutionAlerts} from './care-institution-alerts.mjs';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const typeNames={'daycare':'주·야간보호','facility':'시설 요양','home-care':'방문요양','home-nursing':'방문간호','home-bath':'방문목욕','short-stay':'단기보호','welfare-equipment':'복지용구','dementia':'치매전담','nursing-hospital':'요양병원'};
const states={new:'새 상담',read:'확인함',in_progress:'상담 중',completed:'완료'};
let opening=null,owner='',generation=0,nextBefore=null,loading=false;
const chosen=()=>$('inboxInstitution').value;
function message(text,error=false){$('inboxMessage').textContent=text;$('inboxMessage').dataset.error=String(error);}
function institutionActions(){
 $('institutionActions').hidden=false;
 $('institutionReviews').href=previewPage('institution-signup.html');
 $('institutionAdd').href=previewPage('institution-signup.html?add=1');
}
function clear(){
 $('institutionActions').hidden=true;
 $('institutionManage').hidden=true;
 $('institutionManage').removeAttribute('href');
$('inboxLogin').hidden=true;generation++;loading=false;owner='';nextBefore=null;$('inboxMore').hidden=true;$('inboxRefresh').disabled=false;$('inboxMore').disabled=false;$('inboxWorkspace').hidden=true;$('inboxList').replaceChildren();$('inboxInstitution').replaceChildren();$('inboxReceiver').reset();$('inboxCount').textContent='';for(const id of ['inboxUnread','inboxTotal'])if($(id))$(id).textContent='—';$('inboxReceiverStatus').textContent='';}
function accessCard(title,description,{member=false,reviewLabel='기관 가입·심사 현황'}={}){
 const panel=$('inboxLogin'),[primary,review]=panel.querySelectorAll('a');
 panel.querySelector('h2').textContent=title;panel.querySelector('p').textContent=description;
 primary.textContent=member?'회원정보':'기관회원 로그인';
 primary.href=member?previewPage('care-account.html'):isAdminPreviewWindow()?previewPage('care-account.html'):'care-account.html?kind=institution&return='+encodeURIComponent(document.getElementById('mypageInbox')?'care-mypage.html?tab=inbox':'institution-inbox.html');
 review.textContent=reviewLabel;review.href=previewPage('institution-signup.html');
 panel.hidden=false;
}
function loggedOut(){clear();accessCard('기관회원으로 로그인해 주세요','기관 심사 승인 후 해당 기관의 상담을 확인할 수 있습니다.');message('');}
async function memberAccess(session=currentSession()){
 clear();institutionActions();message('');
 const ticket=generation,uid=session?.user?.id;
 accessCard('기관 심사 상태를 확인하고 있습니다','기관회원으로 로그인되어 있습니다. 승인 후 상담 수신함을 이용할 수 있습니다.',{member:true});
 let rows;try{rows=await api('/api/registrations');}catch{
  if(ticket===generation&&currentSession()?.user?.id===uid)accessCard('기관 관리 권한 확인이 필요합니다','기관회원으로 로그인되어 있습니다. 심사 현황을 확인하거나 잠시 후 다시 시도해 주세요.',{member:true,reviewLabel:'기관 심사 현황'});
  return;
 }
 if(ticket!==generation||currentSession()?.user?.id!==uid)return;
 const statuses=new Set(Array.isArray(rows)?rows.map(row=>row.status):[]);
 let title='기관 심사 상태를 확인해 주세요',description='기관회원으로 로그인되어 있습니다. 기관 심사가 승인되면 상담 수신함을 이용할 수 있습니다.',reviewLabel='기관 심사 현황';
 if(statuses.has('pending')){title='기관 가입 심사 대기 중입니다';description='기관회원으로 로그인되어 있습니다. 운영자의 가입 심사 승인 후 상담 수신함을 이용할 수 있습니다.';}
 else if(statuses.has('needs_info')){title='기관 가입 정보 보완이 필요합니다';description='심사 현황에서 보완 요청 내용을 확인하고 정보를 수정해 주세요.';}
 else if(statuses.has('approved')){title='기관 관리 권한을 확인해 주세요';description='가입 심사는 승인되었으나 상담 수신함 접근 권한이 확인되지 않습니다. 다시 접속하거나 운영자에게 문의해 주세요.';}
 else if(statuses.has('draft')){title='기관 정보 제출이 필요합니다';description='기관회원으로 로그인되어 있습니다. 작성 중인 기관 정보와 증빙을 제출해 주세요.';reviewLabel='기관 정보 작성 이어가기';}
 else if(statuses.has('rejected')){title='기관 가입 심사 결과를 확인해 주세요';description='기관 가입 심사가 반려되었습니다. 심사 결과와 안내 사항을 확인해 주세요.';}
 else if(Array.isArray(rows)&&!rows.length){title='기관 정보 등록이 필요합니다';description='기관회원 계정으로 로그인되어 있습니다. 관리할 기관 정보를 등록하고 심사를 신청해 주세요.';reviewLabel='기관 정보 등록';}
 accessCard(title,description,{member:true,reviewLabel});
}
function alertLabel(){$('inboxAlerts').textContent=alertsEnabled()?'기기 알림 끄기':'기기 알림 켜기';}
function card(item){const p=item.payload,article=document.createElement('article');article.className='inbox-card';article.dataset.id=item.id;
 article.innerHTML=`<header><span class="inbox-state" data-state="${esc(item.status)}">${states[item.status]}</span><small>${new Date(item.created_at*1000).toLocaleString('ko-KR')}</small></header><h2>${esc(p.applicantName)} 님의 상담</h2><p>${esc(p.topics?.join(' · ')||'일반 문의')} · ${esc(p.institutionName)}</p><details${item.status==='new'?' open':''}><summary>상담 내용 확인</summary><dl><dt>연락처</dt><dd><a href="tel:${esc(p.phone)}">${esc(p.phone)}</a></dd><dt>보호자</dt><dd>${esc(p.guardianName||'입력 없음')}</dd><dt>희망 지역</dt><dd>${esc(p.region||'입력 없음')}</dd><dt>관계·연령</dt><dd>${esc(p.elderInfo||'입력 없음')}</dd><dt>급여유형</dt><dd>${esc(typeNames[p.institutionType]||p.institutionType)}</dd><dt>문의 내용</dt><dd>${esc(p.message||'입력 없음')}</dd></dl><div class="inbox-actions">${['read','in_progress','completed'].map(state=>`<button type="button" data-status="${state}" ${item.status===state?'disabled':''}>${states[state]}</button>`).join('')}</div></details>`;
 for(const button of article.querySelectorAll('[data-status]'))button.onclick=async()=>{const id=chosen(),ticket=generation;button.disabled=true;try{await api(`/api/institution-inbox/${encodeURIComponent(id)}/${item.id}`,{method:'PATCH',body:{status:button.dataset.status}});if(ticket===generation){message('상담 상태를 저장했습니다.');await load();}}catch(e){if(ticket===generation)message(e.message,true);}finally{if(button.isConnected)button.disabled=false;}};
 return article;
}
async function load(more=false){
 if(!owner||!chosen()||loading)return;loading=true;const ticket=++generation,id=chosen();$('inboxRefresh').disabled=true;$('inboxMore').disabled=true;
 if(!more)$('inboxList').replaceChildren();message('상담을 확인하고 있습니다.');
 try{const query=new URLSearchParams({status:$('inboxStatus').value});if(more&&nextBefore)query.set('before',nextBefore);
 const result=await api(`/api/institution-inbox/${encodeURIComponent(id)}?${query}`);if(ticket!==generation)return;
 if(!result.items.length&&!more)$('inboxList').textContent='아직 해당 상담이 없습니다. 기관 제공에 동의한 상담이 이곳에 표시됩니다.';
 for(const item of result.items)$('inboxList').append(card(item));nextBefore=result.nextBefore;$('inboxMore').hidden=!nextBefore;
 const rows=await api('/api/institution-inbox');if(ticket!==generation)return;const row=rows.find(x=>x.id===id);if(!row)throw Object.assign(new Error('기관 관리 권한을 확인해 주세요.'),{status:403});$('inboxCount').textContent=`새 상담 ${row.unread}건 · 전체 ${row.total}건`;if($('inboxUnread'))$('inboxUnread').textContent=row.unread;if($('inboxTotal'))$('inboxTotal').textContent=row.total;message('최신 상담을 확인했습니다.');
 }catch(e){if(ticket!==generation)return;if(e.status===401){loggedOut();message(e.message,true);}else if(e.status===403&&currentSession()?.user?.kind==='institution'){await memberAccess();}else message(e.message,true);}finally{if(ticket===generation){loading=false;$('inboxRefresh').disabled=false;$('inboxMore').disabled=false;}}
}
let receiverRevision=0;
async function switchInstitution(){
 const id=chosen(),uid=owner;
 if(!id||!uid)return;
 generation++;loading=false;nextBefore=null;
 const revision=++receiverRevision;
 const url=new URL(location.href);
 url.searchParams.set('institutionId',id);
 history.replaceState(history.state,'',url);
 try{sessionStorage.setItem('careInstitution:'+uid,id);}catch{}
 const manage=$('institutionManage');
 manage.href=previewPage('institution-portal.html?institutionId='+encodeURIComponent(id));
 manage.hidden=false;
 $('inboxMore').hidden=true;
 $('inboxStatus').value='all';
 $('inboxCount').textContent='';
 for(const key of ['inboxUnread','inboxTotal'])if($(key))$(key).textContent='—';
 const form=$('inboxReceiver'),save=form.querySelector('button[type=submit]');
 form.reset();form.elements.phone.disabled=true;save.disabled=true;
 $('inboxReceiverStatus').textContent='';
 const active=()=>revision===receiverRevision&&uid===owner&&id===chosen();
 const loadingList=load();
 try{
  const r=await api('/api/institution-inbox/'+encodeURIComponent(id)+'/receivers');
  if(active()){form.elements.phone.value=r.phone;form.elements.phone.disabled=false;save.disabled=false;}
 }catch(e){if(active())$('inboxReceiverStatus').textContent=e.message;}
 await loadingList;
}
async function boot(knownSession){const start=++generation;try{const session=knownSession&&currentSession()===knownSession?knownSession:await refreshSession();if(start!==generation)return;if(session?.user?.kind!=='institution'){loggedOut();return;}if(session.user.onboarding!=='complete'){await memberAccess(session);return;}owner=session.user.id;const ticket=++generation,rows=await api('/api/institution-inbox');if(ticket!==generation)return;
 if(!rows.length){await memberAccess(session);return;}
 institutionActions();$('inboxLogin').hidden=true;$('inboxWorkspace').hidden=false;for(const row of rows){const option=document.createElement('option');option.value=row.id;option.textContent=`${row.name}${/^\d{11}$/.test(row.id)?' · '+row.id:''}${row.unread?' · 새 상담 '+row.unread+'건':''}`;$('inboxInstitution').append(option);}alertLabel();
 let preferred=new URLSearchParams(location.search).get('institutionId');
 try{preferred||=sessionStorage.getItem('careInstitution:'+owner);}catch{}
 if(rows.some(row=>row.id===preferred))$('inboxInstitution').value=preferred;
 else if(preferred||rows.length>1){
  const placeholder=new Option('관리할 기관을 선택해 주세요','',true,true);
  placeholder.disabled=true;
  $('inboxInstitution').prepend(placeholder);
  $('inboxInstitution').value='';
  $('inboxRefresh').disabled=true;
  $('inboxReceiver').elements.phone.disabled=true;
  $('inboxReceiver').querySelector('button[type=submit]').disabled=true;
  message(preferred?'이전에 선택한 기관의 승인 상태가 변경되었습니다. 다른 기관을 선택해 주세요.':'관리할 기관을 선택하면 상담과 기관 정보를 확인할 수 있습니다.');
  return;
 }
 await switchInstitution();
 }catch(e){if(start===generation||owner===currentSession()?.user?.id){if(e.status!==401&&currentSession()?.user?.kind==='institution'){await memberAccess();if(e.status!==403)message(e.message,true);}else{loggedOut();message(e.message,true);}}}finally{finishLoading();}}
$('inboxRefresh').onclick=()=>load();$('inboxMore').onclick=()=>load(true);$('inboxStatus').onchange=()=>{generation++;loading=false;void load();};$('inboxInstitution').onchange=switchInstitution;
$('inboxAlerts').onclick=async()=>{try{if(alertsEnabled()){disableInstitutionAlerts();message('이 기기의 시스템 알림을 껐습니다.');}else{const result=await enableInstitutionAlerts();message(result==='requested'?'앱의 알림 허용 여부를 선택해 주세요.':'기기 알림을 켰습니다.');}alertLabel();}catch(e){message(e.message,true);}};
$('inboxReceiver').onsubmit=async event=>{event.preventDefault();const id=chosen(),ticket=receiverRevision,button=event.submitter;if(!owner||!id||!button||button.disabled)return;button.disabled=true;try{await api(`/api/institution-inbox/${encodeURIComponent(id)}/receivers`,{method:'PUT',body:{phone:event.target.elements.phone.value,smsEnabled:false}});if(ticket===receiverRevision&&id===chosen()){$('inboxReceiverStatus').textContent='휴대폰 정보를 저장했습니다. 문자 발송은 아직 연결되지 않았습니다.';$('inboxReceiverStatus').dataset.error='false';}}catch(e){if(ticket===receiverRevision&&id===chosen()){$('inboxReceiverStatus').textContent=e.message;$('inboxReceiverStatus').dataset.error='true';}}finally{if(ticket===receiverRevision)button.disabled=false;}};
addEventListener('care:session',()=>{if(owner&&(currentSession()?.user?.id!==owner||currentSession()?.user?.kind!=='institution'||currentSession()?.user?.onboarding!=='complete'))loggedOut();});
addEventListener('care:inbox-updated',()=>{message('새 상담이 도착했습니다. 새로고침하면 확인할 수 있어요.');});
addEventListener('care:inbox-access',event=>{const ids=event.detail.institutionIds;
 const known=Array.from($('inboxInstitution').options,o=>o.value).filter(Boolean);
 if(owner&&!opening&&(known.length!==ids.length||known.some(id=>!ids.includes(id))))void openInbox(currentSession());});
export async function openInbox(knownSession){if(opening)await opening;clear();opening=boot(knownSession).finally(()=>{opening=null;});return opening;}
if(!document.getElementById('mypageInbox'))void openInbox();

addEventListener('care:notification-permission',event=>{alertLabel();message(event.detail?.granted?'기기 알림을 켰습니다.':'알림을 허용하지 않았습니다. 화면 안의 새 상담 안내는 계속 표시됩니다.');});
