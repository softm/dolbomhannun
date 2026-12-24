import {finishLoading} from './care-shell.mjs';
import {activityApi} from './care-share-activity.mjs?v=20261216-share-stability1';
import {beginShareAction,shareUrlUnavailableReason,validatedShareUrl} from './care-share-delivery.mjs?v=20261223-share-status1';
import {currentSession,refreshSession,isAdminPreviewWindow,previewPage} from './care-member-api.mjs';
import {escapeHtml as esc} from './care-photos-common.js';

const host=document.getElementById('hcContent');
if(isAdminPreviewWindow())for(const link of document.querySelectorAll('a[href^="care-account.html"],a[href^="institution-portal.html"],a[href^="institution-signup.html"]')){link.href=previewPage(link.getAttribute('href'));link.target='_self';}
const navigation=document.getElementById('mypageNavigation'),inbox=document.getElementById('mypageInbox'),shareTab=document.getElementById('mypageShareTab'),inboxTab=document.getElementById('mypageInboxTab'),recordsTab=document.getElementById('mypageRecordsTab'),recordPanel=document.getElementById('mypageRecords');
let inboxModule=null,recordModule=null,requestModule=null,requestItems=[],selectedTab=null,recordTicket=0;
function institutionMember(){return currentSession()?.user?.kind==='institution'&&currentSession()?.user?.onboarding==='complete';}
function paintRecords(){
 if(selectedTab!=='records'||!recordModule)return;
 recordModule.dashboard({host:document.getElementById('mypageRecordList'),intro:document.getElementById('mypageRecordHeading'),requests:requestItems,onRequestChanged:()=>void loadRecords()});
}
async function loadRecords(){
 const ticket=++recordTicket,account=currentSession()?.user?.id||null,notice=document.getElementById('mypageRecordNotice');
 notice.textContent='상담 신청 정보를 불러오는 중…';
 try{
  recordModule??=await import('./care-records.mjs?v=20261220-question2');
  requestModule??=await import('./care-request-history.mjs');
  if(ticket!==recordTicket||selectedTab!=='records')return;
  paintRecords();
  const rows=await requestModule.loadOwnRequests();
  if(ticket!==recordTicket||selectedTab!=='records'||account!==(currentSession()?.user?.id||null))return;
  requestItems=rows;notice.textContent='';notice.dataset.error='false';paintRecords();
  const key=new URLSearchParams(location.hash.slice(1)).get('consult');
  if(key){
   history.replaceState(history.state,'',location.pathname+location.search);
   const matches=rows.filter(r=>r.institutionType+':'+r.institutionId===key);
   if(matches.length)requestModule.openRequestHistory(matches,()=>void loadRecords());
   else notice.textContent='현재 계정에서 해당 기관의 상담 신청을 찾을 수 없습니다.';
  }
 }catch(error){
  if(ticket!==recordTicket||selectedTab!=='records')return;
  notice.textContent='상담 신청 정보를 불러오지 못했습니다. '+error.message+' ';notice.dataset.error='true';
  const retry=document.createElement('button');retry.type='button';retry.className='secondary';retry.textContent='다시 불러오기';retry.onclick=()=>void loadRecords();notice.append(retry);
 }
}
const funnelTab=document.getElementById('mypageFunnelTab'),funnelPanel=document.getElementById('mypageFunnel');
const institutionsTab=document.getElementById('mypageInstitutionsTab'),reviewTab=document.getElementById('mypageReviewTab'),institutionsPanel=document.getElementById('mypageInstitutions'),reviewPanel=document.getElementById('mypageReview');
const isAdmin=()=>currentSession()?.isAdmin===true;
const defaultTab=()=>isAdmin()?'institutions':institutionMember()?'inbox':'records';
const allowed=tab=>isAdmin()?['institutions','review','funnel'].includes(tab):institutionMember()?tab==='inbox':['records','share'].includes(tab);
async function selectTab(tab,registrationId=''){
 if(!allowed(tab))tab=defaultTab();
 selectedTab=tab;host.hidden=tab!=='share';inbox.hidden=tab!=='inbox';recordPanel.hidden=tab!=='records';institutionsPanel.hidden=tab!=='institutions';reviewPanel.hidden=tab!=='review';funnelPanel.hidden=tab!=='funnel';
 for(const [button,key] of [[shareTab,'share'],[inboxTab,'inbox'],[recordsTab,'records'],[institutionsTab,'institutions'],[reviewTab,'review'],[funnelTab,'funnel']]){button.setAttribute('aria-selected',String(tab===key));button.tabIndex=tab===key?0:-1;}
 const url=new URL(location.href);url.searchParams.set('tab',tab);if(tab==='review'&&registrationId)url.searchParams.set('registration',registrationId);else url.searchParams.delete('registration');history.replaceState(null,'',url);
 if(tab==='inbox'){try{inboxModule??=await import('./institution-inbox.mjs?v=20261223-multi1');if(selectedTab==='inbox'&&institutionMember())await inboxModule.openInbox(currentSession());}catch(error){status(error.message,true);}}
 if(tab==='funnel'){
  try{
   const {mountFunnel}=await import('./care-admin-funnel.mjs');
   if(selectedTab==='funnel'&&isAdmin())mountFunnel(funnelPanel);
  }catch{funnelPanel.textContent='통계 화면을 불러오지 못했습니다.';}
 }
 if(tab==='records')await loadRecords();
 if(tab==='share')await load().catch(error=>status(error.message,true));
 if(tab==='institutions'){try{const mod=await import('./care-admin-institutions.mjs?v=20261220-admin-detail-link1');if(selectedTab===tab&&isAdmin())await mod.mountAdminInstitutions(institutionsPanel);}catch(error){status(error.message,true);}}
 if(tab==='review'){try{const mod=await import('./care-institution-review.mjs');if(selectedTab===tab&&isAdmin()){reviewPanel.innerHTML='<h2>운영자 기관 심사</h2><div data-review-host></div>';await mod.renderInstitutionReviews(reviewPanel.querySelector('[data-review-host]'),{registrationId});}}catch(error){status(error.message,true);}}
}
function syncNavigation(){
 navigation.hidden=false;

 inboxTab.hidden=isAdmin()||!institutionMember();recordsTab.hidden=isAdmin()||institutionMember();shareTab.hidden=isAdmin()||institutionMember();funnelTab.hidden=institutionsTab.hidden=reviewTab.hidden=!isAdmin();
 if(!isAdmin()){funnelPanel.replaceChildren();institutionsPanel.replaceChildren();reviewPanel.replaceChildren();}
 if(selectedTab&&!allowed(selectedTab))void selectTab(defaultTab());
}
funnelTab.onclick=()=>void selectTab('funnel');
shareTab.onclick=()=>void selectTab('share');inboxTab.onclick=()=>void selectTab('inbox');recordsTab.onclick=()=>void selectTab('records');institutionsTab.onclick=()=>void selectTab('institutions');reviewTab.onclick=()=>void selectTab('review');
navigation.addEventListener('keydown',event=>{const buttons=[...navigation.querySelectorAll('button:not([hidden])')],index=buttons.indexOf(event.target);if(index<0)return;const next=event.key==='ArrowRight'?(index+1)%buttons.length:event.key==='ArrowLeft'?(index+buttons.length-1)%buttons.length:event.key==='Home'?0:event.key==='End'?buttons.length-1:-1;if(next<0)return;event.preventDefault();buttons[next].focus();buttons[next].click();});
addEventListener('care:records-loaded',paintRecords);
let items=[],kind='detail',loadRevision=0,shareOwner=currentSession()?.user?.id||null;
const labels={detail:'상세',basket:'담은기관',family:'가족공유'};
const delivery={prepared:'링크 생성',copied:'링크 복사',shared:'공유 창 전달',cancelled:'공유 취소',failed:'공유 실패'};
const active=r=>!r.revoked_at&&r.expires_at*1000>Date.now();

function status(message,error=false){
 const el=document.getElementById('hcStatus');
 if(el){el.textContent=message;el.dataset.error=String(error);}
}

function serverUrl(r){
 return validatedShareUrl(r,location);
}

function paint(){
 const rows=items.filter(r=>r.kind===kind),urls=new Map();
 let invalidUrl=false,securityUnavailable=false,missingUrl=false;
 for(const r of rows){
  if(!active(r))continue;
  try{
   const url=serverUrl(r);
   urls.set(r.id,url);
   if(!url){
    if(shareUrlUnavailableReason(r)==='security')securityUnavailable=true;
    else missingUrl=true;
   }
  }
  catch{invalidUrl=true;}
 }
 if(invalidUrl)status('공유 주소를 확인할 수 없습니다. 새로고침 후 다시 시도해 주세요.',true);
 else if(securityUnavailable&&missingUrl)status('공유 링크 보안 설정을 확인해 주세요. 일부 링크 주소를 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.',true);
 else if(securityUnavailable)status('공유 링크 보안 설정을 확인해 주세요.');
 else if(missingUrl)status('공유 링크를 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.',true);
 else status('');
 host.innerHTML=`<div class="mypage-tabs" role="tablist" aria-label="공유 종류">${Object.entries(labels).map(([key,label])=>`<button type="button" role="tab" aria-selected="${kind===key}" data-kind="${key}">${label} <span>${items.filter(r=>r.kind===key).length}</span></button>`).join('')}</div><p class="hc-help">링크 방문 횟수이며 사람 수나 실제 상담 수를 의미하지 않습니다. 비로그인 기록은 이 브라우저에서 확인할 수 있습니다.</p><section role="tabpanel" aria-label="${labels[kind]} 공유목록">${rows.length?rows.map(r=>{const url=urls.get(r.id),isActive=active(r),title=isActive&&url?`<a href="${esc(url)}">${esc(r.title)}</a>`:esc(r.title),view=isActive?(url?`<a class="hc-action secondary" href="${esc(url)}">다시 보기</a>`:'<button type="button" disabled>다시 보기</button>'):'';return `<article class="mypage-row"><div><h2>${title}</h2><p data-summary="${esc(r.id)}">${esc(r.title)}</p><p>${new Date(r.created_at*1000).toLocaleDateString('ko-KR')} · ${delivery[r.delivery]||'링크 생성'}</p><small>${r.revoked_at?'공유 중단':r.expires_at*1000<Date.now()?'만료됨':new Date(r.expires_at*1000).toLocaleDateString('ko-KR')+' 만료'}${r.viewed_at?' · 최근 방문 '+new Date(r.viewed_at*1000).toLocaleDateString('ko-KR'):''}</small></div><div class="mypage-count"><strong>${r.visits??'—'}</strong><span>방문</span></div>${isActive?`${view}<button type="button" data-copy="${esc(r.id)}" ${url?'':'disabled'}>링크 복사</button><button type="button" data-share="${esc(r.id)}" ${url?'':'disabled'}>다시 공유</button><button type="button" data-revoke="${esc(r.id)}">공유 중단</button>`:''}</article>`;}).join(''):'<p class="hc-card">아직 공유 기록이 없습니다.</p>'}</section>`;
 host.querySelectorAll('[data-summary]').forEach(el=>{
  const r=items.find(x=>x.id===el.dataset.summary);
  void summary(r).then(text=>{el.textContent=text;}).catch(()=>{});
 });
 host.querySelectorAll('[data-copy],[data-share]').forEach(button=>{
  button.onclick=()=>{
   try{
    const id=button.dataset.copy||button.dataset.share,r=items.find(x=>x.id===id);
    if(!active(r))throw new Error('만료되었거나 중단된 공유입니다.');
    const started=beginShareAction({
     button,record:r,location,
     share:typeof navigator.share==='function'?navigator.share.bind(navigator):undefined,
     copy:typeof navigator.clipboard?.writeText==='function'?navigator.clipboard.writeText.bind(navigator.clipboard):undefined,
    });
    if(!started){
     if(button.disabled)return;
     throw new Error('공유 링크 보안 설정을 확인해 주세요.');
    }
    button.disabled=true;
    const {delivery:result,action}=started;
    void Promise.resolve(action).then(()=>{
     status(result==='shared'?'공유 창에서 전달했습니다.':'링크를 복사했습니다.');
    },error=>{
     status(error.name==='AbortError'?'공유를 취소했습니다.':error.message||'공유하지 못했습니다.',error.name!=='AbortError');
    }).finally(()=>{button.disabled=false;});
   }catch(error){status(error.message,true);button.disabled=false;}
  };
 });
 host.querySelectorAll('[data-kind]').forEach(button=>button.onclick=()=>{
  kind=button.dataset.kind;paint();host.querySelector(`[data-kind="${kind}"]`).focus();
 });
 host.querySelectorAll('[data-revoke]').forEach(button=>button.onclick=async()=>{
  button.disabled=true;
  try{
   const id=button.dataset.revoke;
   await activityApi('/api/activity/shares/'+encodeURIComponent(id),{method:'DELETE'});
   items=items.filter(item=>item.id!==id);
   paint();
   await load();
  }catch(error){status(error.message,true);button.disabled=false;}
 });
}

async function publicNames(target){
 if(!target)return [];
 const params=new URL(target,location.href).searchParams,type=params.get('type');
 const ids=params.has('id')?[params.get('id')]:(params.get('basket')||'').replace(/^v1\./,'').split(',').filter(Boolean);
 if(!type||!ids.length)return [];
 const rows=await globalThis.CareData.category(type),names=new Map(rows.map(row=>[String(row.i),row.n]));
 return ids.map(id=>names.get(id)||'기관명 확인 불가 ('+id+')');
}

async function summary(r){
 const detail=await activityApi('/api/activity/shares/'+encodeURIComponent(r.id));
 const names=r.kind==='family'?(detail.payload?.records||[]).map(record=>record.name).filter(Boolean):await publicNames(detail.target);
 return (names.join(' · ')||r.title)+' — '+({detail:'기관 상세정보',basket:'담은기관 목록',family:'기관 비교 · 상담 질문 · 방문 점검'}[r.kind]);
}

async function load(){
 const revision=++loadRevision,owner=shareOwner;
 const stale=()=>revision!==loadRevision||owner!==shareOwner||owner!==(currentSession()?.user?.id||null)||isAdmin()||institutionMember();
 try{
  const nextItems=await activityApi('/api/activity/shares');
  if(stale())return;
  items=nextItems;paint();
 }catch(error){if(!stale())throw error;}
}

globalThis.addEventListener?.('care:session',event=>{
 const nextOwner=event.detail?.user?.id||null;
 if(shareOwner===nextOwner){syncNavigation();return;}
 funnelPanel.replaceChildren();
 shareOwner=nextOwner;loadRevision++;items=[];host.replaceChildren();requestItems=[];recordTicket++;recordPanel.querySelector('#mypageRecordList').replaceChildren();
 syncNavigation();
 if(selectedTab==='records')void loadRecords();
 if(selectedTab==='share'){paint();void load().catch(error=>status(error.message,true));}
});

try{const params=new URLSearchParams(location.search),requested=params.get('tab');await refreshSession();syncNavigation();await selectTab(requested||defaultTab(),params.get('registration')||'');}
catch(error){host.textContent=error.message;const button=document.createElement('button');button.textContent='다시 불러오기';button.onclick=()=>location.reload();host.append(button);}
finally{finishLoading();}
