import {mountAdminCatalog,gridLib} from './care-admin-catalog.mjs';
import {api,currentSession,ADMIN_PREVIEW_KEY} from './care-member-api.mjs';
import {escapeHtml as esc} from './care-photos-common.js';
import {registrationNameLink} from './care-registration-link.mjs';
const states={all:'전체',draft:'작성 중',pending:'심사 대기',approved:'승인 완료',needs_info:'보완 요청',rejected:'반려'};
export async function mountAdminInstitutions(host,{openReview}={}){
 if(!currentSession()?.isAdmin)return;
 host.innerHTML='<div class="hc-actions"><button type="button" data-catalog>전체 기관 조회</button><button type="button" class="secondary" data-registered>가입 기관 관리</button></div><div data-catalog-panel></div><div data-registered-panel hidden></div>';
 const catalog=host.querySelector('[data-catalog-panel]'),registered=host.querySelector('[data-registered-panel]');
 let loaded=false;
 host.querySelector('[data-catalog]').onclick=()=>{catalog.hidden=false;registered.hidden=true;};
 host.querySelector('[data-registered]').onclick=()=>{catalog.hidden=true;registered.hidden=false;if(!loaded){loaded=true;void mountRegistered(registered,{openReview});}};
 if(openReview&&location.search.includes('registration=')){host.querySelector('[data-registered]').click();}
 await mountAdminCatalog(catalog,{onManage:institutionId=>{
  catalog.hidden=true;registered.hidden=false;loaded=true;void mountRegistered(registered,{openReview,initialQuery:institutionId});
 }});
}
async function mountRegistered(host,{openReview,initialQuery=''}={}){
 if(!currentSession()?.isAdmin)return;
 host.innerHTML=`<section class="hc-card white"><h2>가입 기관 목록</h2><form class="hc-form admin-institution-filter"><div class="hc-two"><label>기관명·기관번호·주소·담당자 검색<input name="q" maxlength="100" placeholder="기관 검색"></label><label>신청 상태<select name="status">${Object.entries(states).map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label></div><div class="hc-actions"><button type="submit">조회</button><button type="button" class="secondary" data-refresh>새로고침</button></div></form><p role="status" data-list-status></p><div data-list class="hc-list"></div><div class="hc-actions"><button type="button" class="secondary" data-prev disabled>이전</button><button type="button" class="secondary" data-next disabled>다음</button></div><dialog data-member-dialog class="hc-card white" style="width:min(92vw,520px);max-height:90vh;overflow:auto"></dialog></section>`;
 const form=host.querySelector('form'),out=host.querySelector('[data-list]'),status=host.querySelector('[data-list-status]'),prev=host.querySelector('[data-prev]'),next=host.querySelector('[data-next]');
 const dialog=host.querySelector('[data-member-dialog]');
 let offset=0,revision=0,nextOffset=null,busy=false,gridRoot=null;form.elements.q.value=initialQuery;
 const active=()=>host.contains(form)&&currentSession()?.isAdmin;
 async function action(run,message){
  if(busy||!active())return;
  busy=true;
  try{await run();if(active()){if(dialog.open)dialog.close();if(offset>0&&out.children.length===1)offset=Math.max(0,offset-50);await load();status.textContent=message;}}
  catch(error){if(active()){const errorBox=dialog.open?dialog.querySelector('[data-dialog-status]'):status;errorBox.textContent=error.message;}}
  finally{busy=false;}
 }
 function showDialog(markup,submit){
  dialog.innerHTML=markup;
  const editor=dialog.querySelector('form'),cancel=dialog.querySelector('[data-cancel]');
  cancel.onclick=()=>{if(!busy)dialog.close();};
  editor.onsubmit=e=>{e.preventDefault();if(!busy)submit(Object.fromEntries(new FormData(editor)));};
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  dialog.showModal();
 }
 async function editMember(row){
  if(busy)return;
  busy=true;status.textContent='회원정보 불러오는 중…';
  try{
   const member=await api('/api/admin/institution-members/'+encodeURIComponent(row.id));
   if(!active())return;
   status.textContent='';
   showDialog(`<h2>기관회원 정보 수정</h2><form class="hc-form"><p>${esc(row.institution_name)}</p><label>아이디<input value="${esc(member.username||'')}" readonly></label><label>인증 이메일<input value="${esc(member.email||'')}" readonly></label><label>담당자 이름<input name="name" value="${esc(member.name||row.contact_name||'')}" required maxlength="80"></label><label>담당자 휴대전화<input name="phone" value="${esc(member.phone||'')}" type="tel" maxlength="30"></label><div class="hc-two"><label>관심 시도<input name="province" value="${esc(member.province||'')}" maxlength="30"></label><label>관심 시군구<input name="city" value="${esc(member.city||'')}" maxlength="40"></label></div><p class="hc-help">가입 신청서의 담당자 정보와 인증 이메일은 변경되지 않습니다.</p><p role="status" data-dialog-status></p><div class="hc-actions"><button type="submit">저장</button><button type="button" class="secondary" data-cancel>취소</button></div></form>`,body=>void action(()=>api('/api/admin/institution-members/'+encodeURIComponent(row.id),{method:'PATCH',body:{...body,userId:member.id}}),'회원정보를 수정했습니다.'));
  }catch(error){if(active())status.textContent=error.message;}finally{busy=false;}
 }
 function cancelApproval(row){
  if(busy)return;
  showDialog(`<h2>기관 승인취소</h2><form class="hc-form"><p>${esc(row.institution_name)}의 신청을 심사 대기로 변경하고 해당 기관의 관리 권한을 회수합니다.</p><label>승인취소 사유<textarea name="reason" required maxlength="1000"></textarea></label><p role="status" data-dialog-status></p><div class="hc-actions"><button class="danger" type="submit">승인취소</button><button type="button" class="secondary" data-cancel>닫기</button></div></form>`,body=>void action(()=>api('/api/admin/registrations/'+encodeURIComponent(row.id)+'/cancel-approval',{method:'POST',body:{...body,revision:row.revision}}),'기관 승인을 취소했습니다.'));
 }
 async function loginMember(row){
  if(busy||!active()||!confirm(`${row.username||row.memberName||row.contact_name} 기관회원으로 임시 로그인하시겠습니까?\n새 창에서 15분 동안 기관회원으로 접속합니다. 관리자 기관 목록은 유지됩니다.`))return;
  const popup=window.open('about:blank','_blank');
  if(!popup){status.textContent='새 창을 열 수 없습니다. 팝업 허용 후 다시 시도해 주세요.';return;}
  busy=true;
  try{
   popup.document.body.textContent='기관회원 로그인 중…';
   const result=await api('/api/admin/institution-members/' +encodeURIComponent(row.id)+'/preview',{method:'POST',body:{userId:row.user_id,confirm:'기관회원 로그인'}});
   if(!/^[\w-]{43}$/.test(result.previewKey||''))throw Error('임시 로그인 정보를 받지 못했습니다.');
   if(popup.closed)throw Error('기관회원 로그인 창이 닫혔습니다.');
   popup.sessionStorage.setItem(ADMIN_PREVIEW_KEY,result.previewKey);
   popup.location.replace(new URL(result.user.onboarding==='complete'?'care-mypage.html?tab=inbox&adminPreview=1':'institution-signup.html?adminPreview=1',location.href).href);
   status.textContent='기관회원 로그인 창을 열었습니다.';
  }catch(error){try{popup.close();}catch{}status.textContent=error.message;}finally{busy=false;}
 }
 function deleteMember(row){
  if(busy||!confirm(`${row.username||row.memberName||row.contact_name} 기관회원을 삭제하시겠습니까?\n해당 회원의 모든 기관 가입 신청, 회원정보 및 저장 자료가 삭제되며 복구할 수 없습니다. 기관 자체 및 다른 회원의 자료는 유지됩니다.`))return;
  void action(()=>api('/api/admin/institution-members/'+encodeURIComponent(row.id),{method:'DELETE',body:{userId:row.user_id,confirm:'회원삭제'}}),'기관회원을 삭제했습니다.');
 }
 async function load(){
  const token=++revision,owner=currentSession()?.user?.id;
  status.textContent='기관 목록 불러오는 중…';prev.disabled=next.disabled=true;
  try{
   const params=new URLSearchParams({...Object.fromEntries(new FormData(form)),offset:String(offset)});
   const result=await api('/api/admin/registered-institutions?'+params);
   if(token!==revision||!host.contains(form)||!currentSession()?.isAdmin||currentSession()?.user?.id!==owner)return;
   try{
    const {h,createRoot,DataGrid}=await gridLib();
    if(token!==revision||!active())return;
    if(!gridRoot){out.replaceChildren();out.style.height='620px';out.style.width='100%';gridRoot=createRoot(out);}
    const btn=(label,fn,danger=false)=>h('button',{type:'button',className:danger?'danger':'secondary',onClick:fn,style:{padding:'4px 7px',fontSize:'12px',minHeight:30,whiteSpace:'nowrap'}},label);
    gridRoot.render(h(DataGrid,{rows:result.items,columns:[
     {field:'institution_name',headerName:'기관명',minWidth:200,flex:1,renderCell:p=>{const a=registrationNameLink(p.row);return h('span',{dangerouslySetInnerHTML:{__html:a}});}},
     {field:'institution_id',headerName:'기관번호',width:150},
     {field:'username',headerName:'아이디',width:120},
     {field:'contact_name',headerName:'담당자',width:110},
     {field:'status',headerName:'신청 상태',width:115,renderCell:p=>states[p.value]||p.value},
     {field:'actions',headerName:'회원관리',width:420,sortable:false,filterable:false,renderCell:p=>h('div',{style:{display:'flex',gap:4,alignItems:'center',height:'100%'}},btn('심사 관리',()=>openReview?.(p.row.id)),btn('정보 수정',()=>void editMember(p.row)),btn('기관회원 로그인',()=>void loginMember(p.row)),p.row.status==='approved'?btn('승인취소',()=>cancelApproval(p.row)):null,btn('회원삭제',()=>deleteMember(p.row),true))}
    ],paginationModel:{page:0,pageSize:50},hideFooter:true,disableRowSelectionOnClick:true,localeText:{noRowsLabel:'해당 신청 기관이 없습니다.'}}));
   }catch(error){
    if(!active()||token!==revision)return;
    if(gridRoot){gridRoot.unmount();gridRoot=null;}out.style.height='';
   out.innerHTML=result.items.length?result.items.map((r,i)=>`<article class="hc-note admin-institution-row"><span class="hc-pill">${esc(states[r.status]||r.status)}</span><h3>${registrationNameLink(r)}</h3><p>기관번호: ${esc(r.institution_id)} · 아이디: ${esc(r.username||'—')}</p><p>${esc(r.address)} · 신청 담당자: ${esc(r.contact_name)} · 회원명: ${esc(r.memberName||"—")}</p><div class="hc-actions"><button type="button" class="secondary" data-review-index="${i}">심사 관리</button><button type="button" class="secondary" data-edit-index="${i}">회원정보 수정</button><button type="button" class="secondary" data-login-index="${i}">기관회원 로그인</button>${r.status==="approved"?`<button type="button" class="secondary" data-cancel-index="${i}">승인취소</button>`:""}<button type="button" class="danger" data-delete-index="${i}">회원삭제</button></div></article>`).join(''):'<p>해당 신청 기관이 없습니다.</p>';
   out.querySelectorAll('[data-review-index]').forEach(b=>b.onclick=()=>openReview?.(result.items[Number(b.dataset.reviewIndex)].id));
   out.querySelectorAll('[data-login-index]').forEach(b=>b.onclick=()=>void loginMember(result.items[Number(b.dataset.loginIndex)]));
   out.querySelectorAll('[data-edit-index]').forEach(b=>b.onclick=()=>void editMember(result.items[Number(b.dataset.editIndex)]));
   out.querySelectorAll('[data-cancel-index]').forEach(b=>b.onclick=()=>cancelApproval(result.items[Number(b.dataset.cancelIndex)]));
   out.querySelectorAll('[data-delete-index]').forEach(b=>b.onclick=()=>deleteMember(result.items[Number(b.dataset.deleteIndex)]));
   }
   nextOffset=result.nextOffset;status.textContent=result.items.length?`${offset+1}–${offset+result.items.length}번째 신청`:'검색 결과 없음';prev.disabled=offset===0;next.disabled=nextOffset==null;
  }catch(error){if(token===revision&&host.contains(form)){status.textContent=error.message;out.replaceChildren();prev.disabled=offset===0;}}
 }
 form.onsubmit=e=>{e.preventDefault();offset=0;void load();};host.querySelector('[data-refresh]').onclick=()=>void load();prev.onclick=()=>{offset=Math.max(0,offset-50);void load();};next.onclick=()=>{if(nextOffset!=null){offset=nextOffset;void load();}};
 await load();
}
