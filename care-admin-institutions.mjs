import {api,currentSession} from './care-member-api.mjs';
import {escapeHtml as esc} from './care-photos-common.js';
import {registrationNameLink} from './care-registration-link.mjs';
const states={all:'전체',draft:'작성 중',pending:'심사 대기',approved:'승인 완료',needs_info:'보완 요청',rejected:'반려'};
export async function mountAdminInstitutions(host,{openReview}={}){
 if(!currentSession()?.isAdmin)return;
 host.innerHTML=`<section class="hc-card white"><h2>가입 기관 목록</h2><form class="hc-form admin-institution-filter"><div class="hc-two"><label>기관명·기관번호·주소·담당자 검색<input name="q" maxlength="100" placeholder="기관 검색"></label><label>신청 상태<select name="status">${Object.entries(states).map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label></div><div class="hc-actions"><button type="submit">조회</button><button type="button" class="secondary" data-refresh>새로고침</button></div></form><p role="status" data-list-status></p><div data-list class="hc-list"></div><div class="hc-actions"><button type="button" class="secondary" data-prev disabled>이전</button><button type="button" class="secondary" data-next disabled>다음</button></div></section>`;
 const form=host.querySelector('form'),out=host.querySelector('[data-list]'),status=host.querySelector('[data-list-status]'),prev=host.querySelector('[data-prev]'),next=host.querySelector('[data-next]');
 let offset=0,revision=0,nextOffset=null;
 async function load(){
  const token=++revision,owner=currentSession()?.user?.id;
  status.textContent='기관 목록 불러오는 중…';prev.disabled=next.disabled=true;
  try{
   const params=new URLSearchParams({...Object.fromEntries(new FormData(form)),offset:String(offset)});
   const result=await api('/api/admin/registered-institutions?'+params);
   if(token!==revision||!host.contains(form)||!currentSession()?.isAdmin||currentSession()?.user?.id!==owner)return;
   out.innerHTML=result.items.length?result.items.map((r,i)=>`<article class="hc-note admin-institution-row"><span class="hc-pill">${esc(states[r.status]||r.status)}</span><h3>${registrationNameLink(r)}</h3><p>기관번호: ${esc(r.institution_id)} · 아이디: ${esc(r.username||'—')}</p><p>${esc(r.address)} · 담당자: ${esc(r.contact_name)}</p><button type="button" class="secondary" data-review-index="${i}">심사 관리</button></article>`).join(''):'<p>해당 신청 기관이 없습니다.</p>';
   out.querySelectorAll('[data-review-index]').forEach(b=>b.onclick=()=>openReview?.(result.items[Number(b.dataset.reviewIndex)].id));
   nextOffset=result.nextOffset;status.textContent=result.items.length?`${offset+1}–${offset+result.items.length}번째 신청`:'검색 결과 없음';prev.disabled=offset===0;next.disabled=nextOffset==null;
  }catch(error){if(token===revision&&host.contains(form)){status.textContent=error.message;out.replaceChildren();prev.disabled=offset===0;}}
 }
 form.onsubmit=e=>{e.preventDefault();offset=0;void load();};host.querySelector('[data-refresh]').onclick=()=>void load();prev.onclick=()=>{offset=Math.max(0,offset-50);void load();};next.onclick=()=>{if(nextOffset!=null){offset=nextOffset;void load();}};
 await load();
}
