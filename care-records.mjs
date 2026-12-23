import {composeFamily,renderFamily} from './care-family-ui.mjs';
import {openRequestHistory} from './care-request-history.mjs';
import {consultationComparisonHTML} from './care-consultation-comparison.mjs';
import {facilityDetailHtml,bindStaffCharts,bindProgramSelect} from './care-detail-content.mjs';
import {createFamilyShare,activityApi,visitFields,recordDelivery} from './care-share-activity.mjs';
import {FACT_KEYS,FACT_LABELS} from './care-service-facts-model.mjs';
import {enhanceRecordDetail} from './care-record-detail.mjs?v=20261224-guardian3';
import {CALL_OUTCOMES as OUTCOMES,consultationHistory,recordQuestions,consultationProgress,latestConsultation,formatConsultationAnswer,isAnswered,VISIT_LABELS,visitItemsFor,VISIT_RATINGS} from './care-consultation-model.mjs'; // SOFTM-KEY 날짜:20261121 : 내보내기에서도 통화 확인일과 결과 보존
import {mountConsultationCheck,sharedCheckHTML} from './care-consultation-check.mjs'; // SOFTM-KEY 날짜:20261121 : 상담 조건별 확인 기록 연결
/** SOFTM-MEMBERS START 날짜:20261120 : 상담 질문·방문·가족 공유를 실제 기록과 연결하고 자동 공유를 방지 */
import { records,saveRecord,write,ensureRecord,TYPES } from './care-workspace.mjs';
import { api,refreshSession,currentSession,saveBlob } from './care-member-api.mjs';
import {mountGuardianContact} from './care-recipient.mjs'; // SOFTM-GUARDIAN 날짜:20261120 : 상담 연락 대상을 가입한 보호자로 표시
import { notice,task,finishLoading } from './care-shell.mjs';
import { escapeHtml as esc } from './care-photos-common.js';
const content=document.getElementById('hcContent'),params=new URLSearchParams(location.search),page=document.body.dataset.page;
const statuses={preparing:'준비 중',contacted:'연락 완료',scheduled:'방문 예정',completed:'확인 완료'};
const date=value=>value?new Date(value).toLocaleString('ko-KR'):'기록 없음';
/** SOFTM-FAMILY-COMPARE-SHARE START 날짜:20261124 : 가족도 같은 공공 지표를 읽되 개인정보·추정비용은 보지 않도록 비교표를 제한 */
const comparisonItems=[['grade','공공 평가',value=>value?(value==='N'?'미평가':`${value}등급`):'미확인'],['capacity','공개 정원',value=>value===null||value===undefined?'미확인':`${value}명`],['nursing','간호 인력',value=>value===null||value===undefined?'미확인':`${value}명`],['caregivers','요양보호사',value=>value===null||value===undefined?'미확인':`${value}명`],['designatedDate','지정·개설일',value=>value||'미확인']];
function sharedComparison(records){if(!records.some(record=>record.comparison))return '';return `<section class="hc-card"><span class="hc-pill">가족 공동 비교</span><h2 style="margin-top:12px">같은 공개 기준으로 함께 확인하세요</h2><p>등급은 평가연도와 함께 읽고, 미확인은 낮은 점수나 서비스 미제공을 뜻하지 않습니다.</p><div class="hc-table-wrap"><table class="hc-table"><thead><tr><th>비교 지표</th>${records.map(record=>`<th>${esc(record.name)}</th>`).join('')}</tr></thead><tbody>${comparisonItems.map(([key,label,format])=>`<tr><th>${label}</th>${records.map(record=>{const value=record.comparison?.[key],sub=key==='grade'&&record.comparison?.evaluationYear?`<small>${esc(record.comparison.evaluationYear)}년 평가</small>`:'';return `<td><strong>${esc(format(value))}</strong>${sub}</td>`;}).join('')}</tr>`).join('')}</tbody></table></div><p class="hc-help">공공자료 기준의 읽기 전용 비교입니다. 주소·연락처·대상자 정보·개인 이용조건·예상비용은 공유하지 않습니다.</p></section>`;}
/** SOFTM-FAMILY-COMPARE-SHARE END */
function csv(value){const v=String(value??'');return '"'+(/^[=+@\-\t\r]/.test(v)?"'"+v:v).replace(/"/g,'""')+'"';}
async function exportRecords(){const rows=[['기관명','상태','방문 예정','질문·평가','답변','확인 상태','확인일','메모']];for(const r of records()){for(const q of r.questions)rows.push([r.name,statuses[r.status],r.visitAt,q.text,q.answer,q.checked?'확인':'미확인','',r.notes]);for(const c of consultationHistory(r))for(const q of recordQuestions(r.type)){const a=c.answers[q.id];if(isAnswered(a))rows.push([r.name,statuses[r.status],r.visitAt,q.label,formatConsultationAnswer(q,a),OUTCOMES[a.outcome],c.confirmedDate,c.notes]);}if(r.visitDetail)for(const [id,label] of Object.entries(visitItemsFor(r.type))){const item=r.visitDetail.items[id];rows.push([r.name,VISIT_LABELS[r.visitDetail.state],r.visitDetail.scheduledAt,label,item?.note||'',VISIT_RATINGS[item?.rating]||'미평가',r.visitDetail.completedAt,r.visitDetail.notes]);}}await saveBlob(new Blob(['\ufeff'+rows.map(r=>r.map(csv).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'돌봄한눈-상담기록.csv');}
// 상담 목록에서는 정보의 순서를 유지하고 관리 기능만 별도 시트로 모은다.
let recordFilterValue='';
const recordIcon=path=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
const recordChevron=recordIcon('<path d="m9 5 7 7-7 7"/>');
function recordSheet(title,markup,trigger){
 const dialog=document.createElement('dialog');
 dialog.className='hc-dialog cr-sheet';
 dialog.setAttribute('aria-labelledby','recordSheetTitle');
 dialog.innerHTML=`<header class="cr-sheet-header"><h2 id="recordSheetTitle">${title}</h2><button type="button" class="cr-icon-button" aria-label="닫기" data-sheet-close>${recordIcon('<path d="m6 6 12 12M6 18 18 6"/>')}</button></header><div class="cr-sheet-body">${markup}</div>`;
 document.body.append(dialog);
 dialog.querySelector('[data-sheet-close]').onclick=()=>dialog.close();
 dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const box=dialog.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)dialog.close();});
 dialog.addEventListener('close',()=>{dialog.remove();if(trigger?.isConnected)trigger.focus();},{once:true});
 dialog.showModal();
 return dialog;
}
export function dashboard({host=content,intro=document.querySelector('.hc-intro'),requests=[],onRequestChanged=()=>{}}={}){
 document.querySelector('.cr-sheet')?.close();
 const all=records();
 const statusOf=r=>Object.hasOwn(statuses,r.status)?r.status:'preparing';
 const count=value=>all.filter(r=>!value||statusOf(r)===value).length;
 const shortDate=value=>{const d=new Date(value);return value&&Number.isFinite(d.getTime())?d.toLocaleDateString('ko-KR',{year:'numeric',month:'numeric',day:'numeric'}):'';};
 intro.innerHTML=`<div class="cr-title"><${page==='care-mypage'?'h2':'h1'}>상담기록</${page==='care-mypage'?'h2':'h1'}><span>${all.length}곳</span></div><button type="button" id="recordMore" class="cr-icon-button" aria-label="상담기록 더보기" aria-haspopup="dialog">${recordIcon('<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>')}</button>`;
 host.innerHTML='<div class="cr-toolbar"><button type="button" id="recordFilter" class="cr-filter" aria-haspopup="dialog"></button><span>질문 확인 현황</span></div><section id="recordList" aria-label="기관별 상담기록"></section>';
 const filterButton=document.getElementById('recordFilter');
 const list=()=>{
  const selected=all.filter(r=>!recordFilterValue||statusOf(r)===recordFilterValue);
  filterButton.innerHTML=`${statuses[recordFilterValue]||'전체'} <strong>${selected.length}</strong>${recordIcon('<path d="m6 9 6 6 6-6"/>')}`;
  filterButton.setAttribute('aria-label',`상태 필터: ${statuses[recordFilterValue]||'전체'} ${selected.length}곳`);
  document.getElementById('recordList').innerHTML=selected.length?`<ul class="cr-list">${selected.map(r=>{
   const requestItems=requests.filter(item=>item.institutionType===r.type&&String(item.institutionId)===String(r.institutionId)),institutionUrl=familyDetailUrl(r.type,r.institutionId);
   const latest=latestConsultation(r),progress=consultationProgress(r,latest),checked=progress.checked,total=progress.total,status=statusOf(r),updated=latest?.confirmedDate||'',visit=shortDate(r.visitAt);
   return `<li class="${institutionUrl||requestItems.length?'cr-request-row':''}"><a class="cr-record" href="care-record.html?key=${encodeURIComponent(r.key)}"><span class="cr-state" data-state="${status}">${statuses[status]}</span><strong class="cr-name">${esc(r.name)}</strong><span class="cr-progress"><span class="cr-progress-bar" aria-hidden="true"><i style="width:${total?checked/total*100:0}%"></i></span><span>기본 질문 <b>${checked}/${total}</b> 확인${progress.notApplicable?' · 미해당 '+progress.notApplicable:''}</span></span><span class="cr-date">${visit&&status==='scheduled'?`방문 ${esc(visit)}`:updated?`최근 상담 ${esc(updated)}`:'기록 없음'}</span><span class="cr-chevron">${recordChevron}</span></a>${institutionUrl||requestItems.length?`<div class="cr-record-actions">${institutionUrl?`<a class="cr-institution-link" href="${esc(institutionUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(r.name)} 기관 상세보기 (새 창)">${recordIcon('<path d="M4 21V7l8-4 8 4v14M9 21v-5h6v5M8 9h1m6 0h1M8 12h1m6 0h1"/>')}<span>기관 상세보기 ↗</span></a>`:''}${requestItems.length?`<button type="button" class="cr-request-badge" data-request-key="${esc(r.key)}" aria-label="${esc(r.name)} 상담신청 상세">${recordIcon('<path d="M20 11.5a8 8 0 0 1-8 8H5l-3 2v-9a9 9 0 0 1 18-1Z"/><path d="m8 11 2 2 4-4"/>')}<span>${requestItems.some(item=>item.institutionRequested)?'상담신청 요청됨':'상담 접수됨'}</span></button>`:''}</div>`:''}</li>`;
  }).join('')}</ul>`:`<div class="cr-empty"><h2>${all.length?'해당 상태의 기록이 없어요':'아직 상담기록이 없어요'}</h2>${all.length?'<button type="button" id="recordFilterReset" class="secondary">전체 기록 보기</button>':'<a class="hc-action secondary" href="care-saved.html">담은 기관 보기</a>'}</div>`;
  host.querySelectorAll('[data-request-key]').forEach(button=>button.onclick=()=>{const record=all.find(r=>r.key===button.dataset.requestKey);if(record)openRequestHistory(requests.filter(item=>item.institutionType===record.type&&String(item.institutionId)===String(record.institutionId)),onRequestChanged);});
  document.getElementById('recordFilterReset')?.addEventListener('click',()=>{recordFilterValue='';list();filterButton.focus();});
 };
 filterButton.onclick=()=>{
  const sheet=recordSheet('상태 필터',`<div class="cr-filter-options">${[['','전체'],...Object.entries(statuses)].map(([value,label])=>`<button type="button" data-record-status="${value}" aria-pressed="${recordFilterValue===value}"><span>${label}</span><span class="cr-option-count">${count(value)}곳</span><span class="cr-check" aria-hidden="true">${recordFilterValue===value?'✓':''}</span></button>`).join('')}</div>`,filterButton);
  sheet.querySelectorAll('[data-record-status]').forEach(button=>button.onclick=()=>{recordFilterValue=button.dataset.recordStatus;list();sheet.close();});
 };
 const moreButton=document.getElementById('recordMore');
 moreButton.onclick=()=>{
  const sheet=recordSheet('더보기',`<div class="cr-manage"><button type="button" id="exportRecords">${recordIcon('<path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/>')}<span>기록 내보내기</span>${recordChevron}</button><a href="care-share.html?manage=1">${recordIcon('<circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 10 6-4M9 14l6 4"/>')}<span>가족 공유 관리</span>${recordChevron}</a><button type="button" id="recordGuardian">${recordIcon('<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>')}<span>보호자 연락처</span>${recordChevron}</button><button type="button" data-storage-open>${recordIcon('<path d="M4 3h13l3 3v15H4ZM8 3v6h8V3M8 21v-8h8v8"/>')}<span>저장 상태</span>${recordChevron}</button></div>`,moreButton);
  sheet.querySelector('#exportRecords').onclick=event=>task(event.currentTarget,async()=>{await exportRecords();sheet.close();notice('상담기록을 내보냈습니다.');});
  sheet.querySelector('[data-storage-open]').addEventListener('click',()=>sheet.close());
  sheet.querySelector('#recordGuardian').onclick=()=>{
   sheet.close();
   const guardianSheet=recordSheet('보호자 연락처','<div id="recordGuardianContent" class="cr-guardian" role="status">불러오는 중…</div>',moreButton),host=guardianSheet.querySelector('#recordGuardianContent');
   void mountGuardianContact(host).then(()=>{if(host.hidden){host.hidden=false;host.innerHTML='<p>로그인하면 보호자 연락처를 확인할 수 있어요.</p><a class="hc-action secondary" href="care-account.html?return=care-records.html">로그인</a>';}});
  };
 };
 list();
}
function detail(){const record=records().find(r=>r.key===params.get('key'));if(!record)throw new Error('상담 기록을 찾지 못했습니다. 시설 비교표에서 상담을 준비해 주세요.');document.querySelector('h1').textContent=record.name;content.innerHTML=`<div class="hc-tabs"><a href="care-records.html">← 상담 목록</a><a href="care-facility.html?type=${encodeURIComponent(record.type)}&id=${encodeURIComponent(record.institutionId)}">기관 공개정보</a></div><div class="hc-grid"><form class="hc-stack hc-form" id="recordForm"><section class="hc-card"><h2>상담 진행</h2><div class="hc-two"><label>진행 상태<select name="status">${Object.entries(statuses).map(([v,l])=>`<option value="${v}" ${record.status===v?'selected':''}>${l}</option>`).join('')}</select></label><label>방문 예정일<input type="datetime-local" name="visitAt" value="${esc(record.visitAt)}"></label></div></section><section class="hc-card"><h2>기관에 확인할 질문</h2><p>공개정보로 확인하기 어려운 내용부터 질문해 보세요.</p><div class="hc-list">${record.questions.map((q,i)=>`<div class="hc-question"><label class="check"><input type="checkbox" name="checked-${i}" ${q.checked?'checked':''}>${esc(q.text)}</label><label class="hc-help">답변 기록<textarea name="answer-${i}" maxlength="2000" placeholder="기관에서 확인한 답변을 기록하세요">${esc(q.answer)}</textarea></label></div>`).join('')}</div></section><section class="hc-card"><h2>방문 점검표</h2><div class="hc-form">${record.checklist.map((q,i)=>`<label class="check"><input name="visit-${i}" type="checkbox" ${q.checked?'checked':''}>${esc(q.text)}</label>`).join('')}</div><hr><label>가족을 위한 메모<textarea name="notes" maxlength="5000" placeholder="비교할 점과 다음에 확인할 내용을 적어 주세요">${esc(record.notes)}</textarea></label></section><div class="hc-actions"><button type="submit">기록 저장</button></div></form><aside class="hc-stack"><section class="hc-card" id="guardianContact"></section><section class="hc-card"><span class="hc-pill">기본 질문 확인 ${consultationProgress(record).checked}/${consultationProgress(record).total}</span><h2 style="margin-top:16px">가족과 함께 판단하세요</h2><p>기록은 자동으로 공유되지 않습니다. 공유할 항목을 선택해 주세요.</p><button id="shareRecord">가족 공유 만들기</button></section><section class="hc-card"><h2>방문 준비</h2><p>질문과 점검표를 인쇄하거나 파일로 보관할 수 있어요.</p><button id="printRecord" class="secondary">질문·기록 인쇄</button><hr><button id="deleteRecord" class="danger">이 기기 기록 삭제</button><p class="hc-help">로그인 상태에서는 변경한 기록이 계정에 자동 저장됩니다.</p></section></aside></div>`;
 const form=document.getElementById('recordForm');mountConsultationCheck(form,record);const save=()=>{const data=new FormData(form);record.status=data.get('status');record.visitAt=data.get('visitAt');record.notes=data.get('notes');record.questions.forEach((q,i)=>{q.checked=data.get(`checked-${i}`)==='on';q.answer=data.get(`answer-${i}`)||'';});record.checklist.forEach((q,i)=>q.checked=data.get(`visit-${i}`)==='on');saveRecord(record);};form.oninput=save;form.onsubmit=e=>{e.preventDefault();save();notice('이 기기에 기록을 저장했습니다.');};document.getElementById('shareRecord').onclick=e=>task(e.target,()=>{save();return shareDialog([record]);});document.getElementById('printRecord').onclick=()=>window.print();document.getElementById('deleteRecord').onclick=()=>{if(confirm('이 기기의 상담 기록을 삭제할까요?')){write('careMemberRecords:v1',records().filter(r=>r.key!==record.key));location.href='care-records.html';}};enhanceRecordDetail(form,record);}
// SOFTM-FAMILY-SHARE-TITLE 날짜:20261219 : 공유하는 보호자의 가입 이름과 한국 날짜로 기본 제목을 구성
function defaultFamilyShareTitle(){
 const parts=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
 const day=['year','month','day'].map(type=>parts.find(part=>part.type===type).value).join('');
 const prefix=day+' [',suffix='] 우리 가족 시설 비교';
 const name=(String(currentSession()?.user?.name||'').trim()||'보호자').slice(0,100-prefix.length-suffix.length);
 return prefix+name+suffix;
}
export async function shareDialog(selected){const dialog=document.createElement('dialog');const next=composeFamily(dialog,selected,defaultFamilyShareTitle(),sharedComparison);
 document.body.append(dialog);dialog.showModal();dialog.onclose=()=>dialog.remove();dialog.querySelector('[data-close]').onclick=()=>dialog.close();
 const edit=dialog.querySelector('[data-edit]'),submit=dialog.querySelector('[type=submit]');
 dialog.querySelector('form').onsubmit=async e=>{
 e.preventDefault();if(submit.disabled||submit.hidden)return;
 submit.disabled=edit.disabled=true;
 const status=dialog.querySelector('[role=status]');
 try{const body=next();if(!body)return;
 const result=await createFamilyShare(body);
 edit.hidden=true;
 status.innerHTML=`<label>가족에게 보낼 링크<input readonly value="${esc(result.url)}" class="hc-input"></label><span class="hc-actions"><button type="button" id="copyShare" class="secondary">링크 복사</button><button type="button" id="nativeShare">공유하기</button></span>`;dialog.querySelector('#copyShare').onclick=async()=>{try{await navigator.clipboard.writeText(result.url);await recordDelivery(result.id,'copied');notice('가족 비교 링크를 복사했습니다.');}catch{status.querySelector('input').select();notice('링크를 선택했습니다. 복사해 주세요.');}};dialog.querySelector('#nativeShare').onclick=async()=>{
 const button=dialog.querySelector('#nativeShare');
 if(!navigator.share){dialog.querySelector('#copyShare').click();return;}
 button.disabled=true;
 try{await navigator.share({title:'우리 가족 시설 비교',url:result.url});void recordDelivery(result.id,'shared').catch(()=>{});notice('가족 비교 링크를 공유했습니다.');}
 catch(error){if(error.name==='AbortError'){void recordDelivery(result.id,'cancelled').catch(()=>{});}else notice('공유 창을 열지 못했습니다. 링크 복사를 이용해 주세요.');}
 finally{button.disabled=false;}
 };submit.hidden=true;}catch(err){status.textContent=err.message;}finally{submit.disabled=edit.disabled=false;}};}

// Shared links resolve only public catalog records, never the viewer's saved conditions.
function familyDetailUrl(type,id){return TYPES.includes(type)&&id!=null&&String(id).trim()? 'care-facility.html?'+new URLSearchParams({type,id:String(id)}):'';}
async function mountFamilyComparison(host,records){
 const manifest=await CareData.manifest(),groups=new Map();
 for(const record of records){if(!familyDetailUrl(record.type,record.institutionId))continue;if(!groups.has(record.type))groups.set(record.type,[]);groups.get(record.type).push(record);}
 const sections=[];
 for(const [type,items] of groups){
  try{
   const catalog=await CareData.category(type),rows=items.map(r=>catalog.find(row=>String(row.i)===String(r.institutionId))).filter(Boolean);
   if(!rows.length)continue;
   const clean=rows.map(({_distance,...row})=>row);
   const cards=clean.map(row=>{const url=familyDetailUrl(type,row.i);return `<article class="hc-card"><a href="${esc(url)}" data-family-photo="${esc(row.i)}" aria-label="${esc(row.n)} 상세정보"><span>기관 사진 확인 중</span></a><h3><a href="${esc(url)}">${esc(row.n)}</a></h3><p>${esc(row.a||'주소 미확인')}</p><a class="hc-action secondary" href="${esc(url)}">기관 상세정보 보기 →</a><details data-family-public-detail="${esc(row.i)}"><summary>시설·인력·프로그램·공개 비급여</summary><div data-family-public-body>공개자료 확인 중</div></details></article>`;}).join('');
   sections.push(`<section class="hc-card" data-family-type="${esc(type)}"><h2>기관 공개정보 비교</h2><p>현재 공개자료 기준 · 상담 기록과 별도</p><div class="family-share-cards">${cards}</div>${CareComparisonWorkspace.render({rows:clean,type,allowSingle:true,source:manifest[type]?.source,sourceDate:manifest[type]?.sourceDate,omitMetrics:['distance','cost']})}${CareComparisonWorkspace.renderFull({rows:clean,type})}<p class="hc-help">프로그램·시설 상세 및 공개 비용은 각 기관 상세정보에서 확인할 수 있습니다.</p></section>`);
  }catch{ /* keep the original shared snapshot if public catalog is unavailable */ }
 }
 if(!sections.length)return;
 host.innerHTML=sections.join('');
 host.querySelectorAll('[data-family-type]').forEach(section=>{const type=section.dataset.familyType;section.querySelectorAll('[data-comparison-detail]').forEach(button=>{const a=document.createElement('a');a.href=familyDetailUrl(type,button.dataset.comparisonDetail);a.textContent='상세 보기';a.className='hc-action secondary';button.replaceWith(a);});});
 await Promise.all([...host.querySelectorAll('[data-family-public-detail]')].map(async detail=>{const body=detail.querySelector('[data-family-public-body]'),type=detail.closest('[data-family-type]').dataset.familyType;try{if(manifest[type]?.source!=='nhis')throw Error('unsupported');const catalog=await CareData.category(type),row=catalog.find(r=>String(r.i)===detail.dataset.familyPublicDetail);if(!row)throw Error('missing');const serviceCode=String(row.t||'').split(',')[0].toUpperCase();const payload=await globalThis.NhisStaticData.detail(row.i,serviceCode);const parts=facilityDetailHtml(row,payload,{type,serviceCode,sourceDate:manifest[type]?.sourceDate});body.innerHTML=[['정원·현원',parts.capacityBody],['인력 현황',parts.staffBody],['시설 현황',parts.facilityBody],['프로그램',parts.programBody],['공개 비급여',parts.nonCoveredBody]].filter(([,html])=>html).map(([label,html])=>`<section><h4>${label}</h4>${html}</section>`).join('');bindStaffCharts(body);bindProgramSelect(body,payload,serviceCode);}catch{body.textContent='공개 상세자료 미확인 · 기관 상세정보에서 확인해 주세요.';}}));
 await Promise.all([...host.querySelectorAll('[data-family-photo]')].map(async a=>{try{const data=await globalThis.NhisStaticData.photos(a.dataset.familyPhoto);const photo=data?.photos?.find(p=>p.thumbnailUrl||p.url);const url=new URL(photo?.thumbnailUrl||photo?.url||'',location.href);if(!photo||!['https:','http:'].includes(url.protocol))throw Error('photo');const img=document.createElement('img');img.src=url.href;img.alt='기관 대표사진';img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>{a.textContent='기관 사진 미확인';};a.replaceChildren(img);}catch{a.textContent='기관 사진 미확인';}}));
}
async function shares(){document.querySelector('h1').textContent='가족 공유';if(location.hash.length>1){const token=location.hash.slice(1);const data=await activityApi('/api/shared',{method:'POST',body:{token,...visitFields()}});document.querySelector('h1').textContent=data.title;if(data.familyVersion===2){
 content.innerHTML='<p class="hc-muted">'+new Date(data.expiresAt*1000).toLocaleDateString('ko-KR')+'까지 볼 수 있는 읽기 전용 비교입니다.</p><div data-snapshot></div>';
 renderFamily(content.querySelector('[data-snapshot]'),data,sharedComparison);return;}content.innerHTML=`<p class="hc-muted">${new Date(data.expiresAt*1000).toLocaleDateString('ko-KR')}까지 열 수 있는 읽기 전용 비교입니다.</p><div class="hc-stack"><div id="familyPublicComparison">${sharedComparison(data.records)}</div>${consultationComparisonHTML(data.records,{shared:true})}<div class="hc-list">${data.records.map(r=>`<section class="hc-card"><span class="hc-pill">${statuses[r.status]}</span><h2 style="margin-top:12px"><a href="${esc(familyDetailUrl(r.type,r.institutionId)||'#')}">${esc(r.name)}</a></h2><details><summary>상담 질문 및 방문 점검</summary><div class="hc-list">${r.questions.map(q=>`<div class="hc-note"><strong>${q.checked?'✓':'○'} ${esc(q.text)}</strong>${q.answer?`<p>${esc(q.answer)}</p>`:''}</div>`).join('')}</div><h3 style="margin-top:20px">방문 점검</h3>${r.checklist.map(q=>`<p>${q.checked?'✓':'○'} ${esc(q.text)}</p>`).join('')}${sharedCheckHTML(r.useCheck)}${r.notes?`<h3>공유된 메모</h3><p style="white-space:pre-wrap">${esc(r.notes)}</p>`:''}<a href="care-facility.html?type=${encodeURIComponent(r.type)}&id=${encodeURIComponent(r.institutionId)}">기관 상세정보 보기 →</a></details></section>`).join('')}</div></div>`;void mountFamilyComparison(document.getElementById('familyPublicComparison'),data.records).catch(()=>{});return;}
 const items=(await activityApi('/api/activity/shares')).filter(s=>s.kind==='family'&&!s.revoked_at),all=records(),preselected=new Set((params.get('ids')||'').split(',').filter(Boolean));content.innerHTML=`<div class="hc-grid"><section class="hc-card"><span class="hc-pill">가족 공동 결정</span><h2 style="margin-top:12px">공유할 기관 선택</h2><p>최대 3곳을 같은 공개 기준으로 비교하고, 포함할 상담 기록은 직접 고릅니다.</p><form class="hc-form" id="shareSelection">${all.length?all.map(r=>`<label class="check"><input name="key" type="checkbox" value="${esc(r.key)}" ${preselected.has(String(r.institutionId))&&(!params.get('type')||r.type===params.get('type'))?'checked':''}>${esc(r.name)}</label>`).join(''):'<p>시설 비교표에서 후보를 고르면 가족 비교 공유를 만들 수 있어요.</p>'}<button ${all.length?'':'disabled'}>선택한 기관 가족 공유</button></form><p class="hc-help">공공 평가·정원·인력·지정일은 기본 포함됩니다. 주소·연락처·대상자 정보·개인 조건·예상비용은 제외됩니다.</p></section><section class="hc-card"><h2>공유 중인 링크</h2><p>링크는 7일 후 만료되며, 그전에도 언제든 중단할 수 있습니다.</p><div class="hc-list">${items.length?items.map(s=>`<article class="hc-note"><strong>${date(s.created_at*1000)} 생성</strong><p>${s.expires_at*1000>Date.now()?'만료 예정':'만료됨'}: ${date(s.expires_at*1000)}<br>${s.viewed_at?'최근 열람: '+date(s.viewed_at*1000):'아직 열람하지 않음'}</p><button class="secondary" data-revoke="${s.id}">공유 중단</button></article>`).join(''):'<p>공유 중인 링크가 없습니다.</p>'}</div></section></div>`;document.getElementById('shareSelection').onsubmit=e=>{e.preventDefault();void task(e.submitter,async()=>{const keys=new FormData(e.target).getAll('key');if(!keys.length||keys.length>3)throw new Error('공유할 기관을 1~3곳 선택해 주세요.');await shareDialog(all.filter(r=>keys.includes(r.key)));});};content.querySelectorAll('[data-revoke]').forEach(b=>b.onclick=()=>task(b,async()=>{await activityApi(`/api/activity/shares/${b.dataset.revoke}`,{method:'DELETE'});await shares();notice('공유를 중단했습니다.');}));}
async function render(){if(page==='care-record'&&!params.get('key')&&params.get('type')==='daycare'&&/^\d{11}$/.test(params.get('id')||'')){const row=(await CareData.category('daycare')).find(r=>String(r.i)===params.get('id'));if(!row)throw Error('기관을 찾지 못했습니다.');const r=ensureRecord('daycare',row);params.set('key',r.key);history.replaceState(null,'',`care-record.html?key=${encodeURIComponent(r.key)}`);}if(page==='care-records')dashboard();else if(page==='care-record')detail();else await shares();void mountGuardianContact(document.getElementById('guardianContact'));}
if(page==='care-records'){location.replace('care-mypage.html?tab=records');}
else if(page==='care-record'||page==='care-share'){const receiver=page==='care-share'&&location.hash.length>1;try{if(!receiver)await refreshSession().catch(()=>{});await render();}catch(e){notice(e.message,true);content.innerHTML=receiver?'':'<a class="hc-action secondary" href="care-mypage.html?tab=records">상담 목록으로 돌아가기</a>';}finally{finishLoading();}
if(!receiver)globalThis.addEventListener('care:records-loaded',()=>task(null,render));}
/** SOFTM-MEMBERS END */
