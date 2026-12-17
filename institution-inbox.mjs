import {refreshSession,currentSession,api} from './care-member-api.mjs';
import {finishLoading} from './care-shell.mjs';
import {alertsEnabled,enableInstitutionAlerts,disableInstitutionAlerts} from './care-institution-alerts.mjs';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const typeNames={'daycare':'주·야간보호','facility':'시설 요양','home-care':'방문요양','home-nursing':'방문간호','home-bath':'방문목욕','short-stay':'단기보호','welfare-equipment':'복지용구','dementia':'치매전담','nursing-hospital':'요양병원'};
const states={new:'새 상담',read:'확인함',in_progress:'상담 중',completed:'완료'};
let opening=null,owner='',generation=0,nextBefore=null,loading=false;
const chosen=()=>$('inboxInstitution').value;
function message(text,error=false){$('inboxMessage').textContent=text;$('inboxMessage').dataset.error=String(error);}
function clear(){generation++;loading=false;owner='';nextBefore=null;$('inboxMore').hidden=true;$('inboxRefresh').disabled=false;$('inboxMore').disabled=false;$('inboxWorkspace').hidden=true;$('inboxList').replaceChildren();$('inboxInstitution').replaceChildren();$('inboxReceiver').reset();$('inboxCount').textContent='';for(const id of ['inboxUnread','inboxTotal'])if($(id))$(id).textContent='—';$('inboxReceiverStatus').textContent='';}
function loggedOut(){clear();$('inboxLogin').hidden=false;message('');}
function alertLabel(){$('inboxAlerts').textContent=alertsEnabled()?'기기 알림 끄기':'기기 알림 켜기';}
function card(item){const p=item.payload,article=document.createElement('article');article.className='inbox-card';article.dataset.id=item.id;
 article.innerHTML=`<header><span class="inbox-state" data-state="${esc(item.status)}">${states[item.status]}</span><small>${new Date(item.created_at*1000).toLocaleString('ko-KR')}</small></header><h2>${esc(p.applicantName)} 님의 상담</h2><p>${esc(p.topics?.join(' · ')||'일반 문의')} · ${esc(p.institutionName)}</p><details><summary>상담 내용 확인</summary><dl><dt>연락처</dt><dd><a href="tel:${esc(p.phone)}">${esc(p.phone)}</a></dd><dt>보호자</dt><dd>${esc(p.guardianName||'입력 없음')}</dd><dt>희망 지역</dt><dd>${esc(p.region||'입력 없음')}</dd><dt>관계·연령</dt><dd>${esc(p.elderInfo||'입력 없음')}</dd><dt>급여유형</dt><dd>${esc(typeNames[p.institutionType]||p.institutionType)}</dd><dt>문의 내용</dt><dd>${esc(p.message||'입력 없음')}</dd></dl><div class="inbox-actions">${['read','in_progress','completed'].map(state=>`<button type="button" data-status="${state}" ${item.status===state?'disabled':''}>${states[state]}</button>`).join('')}</div></details>`;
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
 }catch(e){if(ticket!==generation)return;if([401,403].includes(e.status))loggedOut();message(e.message,true);}finally{if(ticket===generation){loading=false;$('inboxRefresh').disabled=false;$('inboxMore').disabled=false;}}
}
async function settings(){const id=chosen(),ticket=generation;$('inboxReceiver').reset();try{const r=await api(`/api/institution-inbox/${encodeURIComponent(id)}/receivers`);if(ticket===generation&&id===chosen())$('inboxReceiver').elements.phone.value=r.phone;}catch(e){if(ticket===generation)message(e.message,true);}}
async function boot(){const start=++generation;try{const session=await refreshSession();if(start!==generation)return;if(session?.user?.kind!=='institution'||session.user.onboarding!=='complete'){loggedOut();return;}owner=session.user.id;const ticket=++generation,rows=await api('/api/institution-inbox');if(ticket!==generation)return;
 if(!rows.length){loggedOut();message('승인된 기관 담당자 권한이 없습니다. 기관 가입·심사 현황을 확인해 주세요.');return;}
 $('inboxLogin').hidden=true;$('inboxWorkspace').hidden=false;for(const row of rows){const option=document.createElement('option');option.value=row.id;option.textContent=`${row.name} · ${row.id}`;$('inboxInstitution').append(option);}alertLabel();await load();if(owner===session.user.id&&chosen())await settings();
 }catch(e){if(start===generation||owner===currentSession()?.user?.id){loggedOut();message(e.message,true);}}finally{finishLoading();}}
$('inboxRefresh').onclick=()=>load();$('inboxMore').onclick=()=>load(true);$('inboxStatus').onchange=()=>{generation++;loading=false;void load();};$('inboxInstitution').onchange=async()=>{generation++;loading=false;await load();await settings();};
$('inboxAlerts').onclick=async()=>{try{if(alertsEnabled()){disableInstitutionAlerts();message('이 기기의 시스템 알림을 껐습니다.');}else{const result=await enableInstitutionAlerts();message(result==='requested'?'앱의 알림 허용 여부를 선택해 주세요.':'기기 알림을 켰습니다.');}alertLabel();}catch(e){message(e.message,true);}};
$('inboxReceiver').onsubmit=async event=>{event.preventDefault();const id=chosen(),ticket=generation,button=event.submitter;button.disabled=true;try{await api(`/api/institution-inbox/${encodeURIComponent(id)}/receivers`,{method:'PUT',body:{phone:event.target.elements.phone.value,smsEnabled:false}});if(ticket===generation){$('inboxReceiverStatus').textContent='휴대폰 정보를 저장했습니다. 문자 발송은 아직 연결되지 않았습니다.';$('inboxReceiverStatus').dataset.error='false';}}catch(e){if(ticket===generation){$('inboxReceiverStatus').textContent=e.message;$('inboxReceiverStatus').dataset.error='true';}}finally{button.disabled=false;}};
addEventListener('care:session',()=>{if(owner&&(currentSession()?.user?.id!==owner||currentSession()?.user?.kind!=='institution'||currentSession()?.user?.onboarding!=='complete'))loggedOut();});
addEventListener('care:inbox-updated',()=>{message('새 상담이 도착했습니다. 새로고침하면 확인할 수 있어요.');});
addEventListener('care:inbox-access',event=>{if(owner&&chosen()&&!event.detail.institutionIds.includes(chosen())){loggedOut();message('기관 관리 권한이 변경되었습니다. 기관 가입·심사 현황을 확인해 주세요.',true);}});
export async function openInbox(){if(opening)await opening;clear();opening=boot().finally(()=>{opening=null;});return opening;}
if(!document.getElementById('mypageInbox'))void openInbox();

addEventListener('care:notification-permission',event=>{alertLabel();message(event.detail?.granted?'기기 알림을 켰습니다.':'알림을 허용하지 않았습니다. 화면 안의 새 상담 안내는 계속 표시됩니다.');});
