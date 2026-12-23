import {escapeHtml as esc} from './care-photos-common.js';
import {saveRecord,questionId} from './care-workspace.mjs';
import {DAYS} from './care-service-facts-model.mjs';
import {trackPilot} from './care-service-facts.mjs?v=20261121-facts1';
import {CALL_OUTCOMES as OUTCOMES,recordQuestions,lastAnswers,consultationProgress,formatConsultationAnswer,isAnswered,conditionsChanged,cleanCall,consultationHistory,latestConsultation,MAX_CALL_HISTORY,cleanVisitDetail,visitForRecord,VISIT_LABELS,visitItemsFor,VISIT_RATINGS} from './care-consultation-model.mjs';

const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Seoul'});
const options=(values,selected)=>Object.entries(values).map(([v,l])=>`<option value="${v}" ${v===selected?'selected':''}>${esc(l)}</option>`).join('');
const htmlDate=v=>esc(v||'');
const uuid=()=>crypto.randomUUID();
const validPhone=v=>/^[+\d ()-]{5,30}$/.test(v||'');
export function enhanceRecordDetail(form,record){
 const content=form.closest('#hcContent'),intro=document.querySelector('.hc-intro'),oldTabs=content.querySelector('.hc-tabs'),infoHref=oldTabs.querySelector('a:last-child').href;
 const check=form.querySelector('#useCheck'),[progress,questions,visitSection]=[...form.children].filter(el=>el.tagName==='SECTION'&&el!==check);
 const aside=content.querySelector('aside'),oldActions=form.querySelector(':scope > .hc-actions');
 const statuses={preparing:'준비 중',contacted:'연락 완료',scheduled:'방문 예정',completed:'확인 완료'};
 const bridge=window.frameElement?.matchPriorities;
 const order=bridge?.key===record.key?bridge.ids:[];
 const previous=lastAnswers(record);
 const defs=recordQuestions(record.type).filter(q=>!q.private||order.includes(q.id)||previous.has(q.id)||record.callDraft?.answers?.[q.id]||record.callHistory?.some(call=>call.answers[q.id]));
 const priority=[...new Set(order)].map(id=>defs.find(q=>q.id===id)).filter(Boolean);
 const other=defs.filter(q=>!order.includes(q.id));
 const normalized=v=>String(v||'').normalize('NFKC').replace(/[\s?？.,·]/gu,'');
 const aliases=new Map([
  ['현재 이용 가능한 자리와 이용 시작일을 알려주실 수 있나요?','availability'],
  ['이용 조건에 따른 본인부담금과 식비 등 추가 비용은 얼마인가요?','fees'],
  ['재활 지원 프로그램과 담당 인력, 실제 이용 조건을 확인할 수 있나요?','program'],
  ['식사 도움과 식이 조절이 필요한 경우 어떤 지원을 받을 수 있나요?','meal']
 ].map(([text,id])=>[normalized(text),id]));
 const same=(q,text)=>aliases.get(normalized(text))===q.id||[q.label,q.prompt].some(v=>v&&normalized(v)===normalized(text));
 const priorQuestions=q=>record.questions.filter(old=>same(q,old.text));
 const fieldInput=(f,d)=>{const value=d[f.id]??'',tag=f.kind==='select'?'<select data-detail="'+f.id+'">'+options({'':'미확인',...f.options},value)+'</select>':'<input data-detail="'+f.id+'" type="'+(f.kind==='text'?'text':f.kind)+'" '+(f.kind==='number'?'min="0" max="'+f.max+'" step="1" inputmode="numeric"':f.kind==='text'?'maxlength="300"':'')+' value="'+esc(value)+'">';return '<label>'+esc(f.label)+tag+'</label>';};
 const renderQuestion=(q,d)=>{
  const a=d.answers[q.id]||{},selected=a.outcome||'unknown',outcomes=Object.hasOwn(q.outcomes,selected)?q.outcomes:{...q.outcomes,[selected]:OUTCOMES[selected]};
  const earlier=lastAnswers(record).get(q.id);
  const prior=(earlier?'<p class="hc-help">보호자 통화 · '+esc(earlier.date)+' · '+esc(OUTCOMES[earlier.answer.outcome])+' '+esc(formatConsultationAnswer(q,earlier.answer))+'</p>':'')+priorQuestions(q).filter(old=>old.checked||old.answer).map(old=>'<p class="hc-help">기존 질문 기록(상담일 미확인): '+esc(old.answer||'확인함')+'</p>').join('');
  return '<div class="hc-question rd-question" data-question="'+q.id+'"'+(q.appliesTo?' data-applies="'+q.appliesTo+'"':'')+'><h3>'+esc(q.prompt||q.label)+'</h3>'+prior+'<fieldset class="rd-outcomes"><legend class="rd-sr-only">확인 결과</legend>'+Object.entries(outcomes).map(([v,l])=>'<label><input type="radio" name="rd-answer-'+q.id+'" data-outcome value="'+v+'" '+(selected===v?'checked':'')+'><span>'+esc(l)+'</span></label>').join('')+'</fieldset>'+q.fields.map(f=>fieldInput(f,a.details||{})).join('')+'<label>실제 답변<textarea data-answer maxlength="1000" placeholder="기관에서 안내한 내용">'+esc(a.answer||'')+'</textarea></label></div>';
 };
 const updateCallProgress=d=>{
  const p=consultationProgress(record,d),node=editor.querySelector('[data-call-progress]');
  const warning=editor.querySelector('[data-condition-warning]');if(warning)warning.hidden=!conditionsChanged(latestConsultation(record),d.conditions);
  if(node)node.textContent='기본 질문 '+p.checked+'/'+p.total+' 확인'+(p.notApplicable?' · 미해당 '+p.notApplicable:'')+(p.additional?' · 추가 '+p.additional:'');
  for(const el of editor.querySelectorAll('[data-applies]')){const id=el.dataset.question;el.hidden=el.dataset.applies!==d.answers.service_type?.details?.serviceKind&&!isAnswered(d.answers[id]);}
 };
 form.noValidate=true; oldTabs.remove(); oldActions.hidden=true;oldActions.style.display="none";
 if(check){check.hidden=true;check.style.display="none";}
 content.querySelector('.hc-grid').classList.add('rd-layout');
 intro.innerHTML=`<div class="rd-top"><a href="care-mypage.html?tab=records" class="rd-back">← 상담기록</a><a href="${esc(infoHref)}">기관 공개정보</a></div><h1>${esc(record.name)}</h1>`;
 const legacy=document.createElement('details');legacy.className='hc-card';legacy.innerHTML='<summary>기존 질문·메모</summary>';questions.querySelector('h2')?.remove();questions.querySelector(':scope > p')?.remove();legacy.append(questions,form.elements.notes.closest('label'));
 legacy.querySelector('summary').textContent='직접 작성 질문·기존 질문·메모';
 const existingList=questions.querySelector('.hc-list');
 // Identical labels stay available as prior reference without creating a second current question.
 for(const [i,q] of record.questions.entries())if(defs.some(d=>same(d,q.text)))existingList.children[i]?.setAttribute('hidden','');
 const add=document.createElement('div');add.className='hc-form';add.innerHTML='<label>직접 작성 질문<input data-custom-question maxlength="500" placeholder="추가로 확인할 내용"></label><button type="button" class="secondary" data-add-custom>질문 추가</button><p role="status" data-custom-status></p>';legacy.prepend(add);
 add.querySelector('[data-custom-question]').oninput=e=>e.stopPropagation();
 add.querySelector('[data-add-custom]').onclick=()=>{
  const input=add.querySelector('[data-custom-question]'),value=normalized(input.value),status=add.querySelector('[data-custom-status]');
  if(!value){status.textContent='질문 내용을 입력해 주세요.';return;}
  if(defs.some(d=>normalized(d.label)===value)||record.questions.some(q=>normalized(q.text)===value)){status.textContent='이미 있는 질문입니다.';return;}
  if(record.questions.length>=60){status.textContent='직접 작성 질문은 60개까지 보관할 수 있습니다.';return;}
  const i=record.questions.length;record.questions.push({id:questionId(value),text:value,answer:'',checked:false});
  existingList.insertAdjacentHTML('beforeend','<div class="hc-question"><label class="check"><input type="checkbox" name="checked-'+i+'">'+esc(value)+'</label><label class="hc-help">답변 기록<textarea name="answer-'+i+'" maxlength="2000"></textarea></label></div>');
  input.value='';saveRecord(record);status.textContent='질문을 추가했습니다.';
 };
 const call=document.createElement('section'),history=document.createElement('section'),visit=document.createElement('section');
 for(const p of [call,history,visit])p.className='rd-panel hc-stack';
 const tabs=document.createElement('div');tabs.className='rd-tabs';tabs.setAttribute('role','tablist');tabs.innerHTML=['상담 질문·답변','상담 이력','방문 관리'].map((l,i)=>`<button type="button" role="tab" id="rd-tab-${i}" aria-controls="rd-panel-${i}" data-tab="${i}">${l}</button>`).join('');
 const panels=[call,history,visit];panels.forEach((p,i)=>{p.id='rd-panel-'+i;p.setAttribute('role','tabpanel');p.setAttribute('aria-labelledby','rd-tab-'+i);});
 const editor=document.createElement('div');editor.className='hc-card hc-form';call.append(editor,legacy);
 const visitEditor=document.createElement('div');visitEditor.className='hc-card hc-form';visit.append(visitEditor,visitSection);
 progress.querySelector('h2').remove();progress.classList.add('rd-progress');form.elements.visitAt.closest('label').hidden=true;
 const more=document.createElement('details');more.className='hc-card';more.innerHTML='<summary>가족 공유·인쇄·기록 관리</summary>';aside.querySelectorAll('button').forEach(b=>b.type='button');more.append(aside);
 const dock=document.createElement('div');dock.className='rd-dock';dock.innerHTML=`<a id="recordPhoneAction" class="rd-phone" href="${esc(validPhone(record.phone)?'tel:'+record.phone:infoHref)}">${validPhone(record.phone)?'전화하기':'연락처 확인'}</a><button type="button" id="recordSave">상담 기록 저장</button>`;
 const message=document.createElement('p');message.setAttribute('role','status');message.className='hc-help';
 form.prepend(tabs);form.append(progress,call,history,visit,more,message,dock);
 dock.querySelector('a').onclick=()=>{if(record.type==='daycare'&&dock.querySelector('a').href.startsWith('tel:'))void trackPilot('phone',record.institutionId);};
 const phone=check?.querySelector('#consultationPhone');if(phone){const syncPhone=()=>{const a=phone.querySelector('a[href^="tel:"]');if(a){dock.querySelector('a').href=a.href;dock.querySelector('a').textContent='전화하기';}};syncPhone();new MutationObserver(syncPhone).observe(phone,{childList:true,subtree:true});}
 let active=0,draft=record.callDraft||null;
 const fresh=()=>({id:uuid(),confirmedDate:today(),createdAt:Date.now(),updatedAt:Date.now(),conditions:record.useConditions||{days:[],start:'',end:'',needs:''},answers:{},notes:''});
 const setMessage=(v,error=false)=>{message.textContent=v;message.style.color=error?'#b42318':'';};
 function showTab(i){const changed=active!==i;active=i;panels.forEach((p,x)=>p.hidden=x!==i);tabs.querySelectorAll('button').forEach((b,x)=>{b.setAttribute('aria-selected',String(x===i));b.tabIndex=x===i?0:-1;});dock.querySelector('button').textContent=i===0?(priority.length?'내 상담기록에만 저장':'상담 기록 저장'):i===2?'방문 기록 저장':'새 상담 기록';if(i===1)renderHistory();if(changed)window.scrollTo({top:0,behavior:'instant'});}
 tabs.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>showTab(i));
 tabs.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const i=e.key==='Home'?0:e.key==='End'?2:(active+(e.key==='ArrowRight'?1:2))%3;showTab(i);tabs.querySelectorAll('button')[i].focus();};
 function renderCall(){
  const d=draft||fresh();editor.innerHTML=`<h2>${d.supersedes?'상담 기록 정정':'전화 상담 질문'}</h2><p class="hc-help">기관에서 확인한 내용만 입력해 주세요. 입력 중 초안은 자동 저장되며 기록 저장 시 이력에 추가됩니다.</p><label>상담일<input type="date" data-date max="${today()}" value="${htmlDate(d.confirmedDate)}"></label><details><summary>내 이용 조건 (비공개)</summary><div class="hc-form"><div class="hc-actions">${DAYS.map((day,i)=>`<label class="check"><input type="checkbox" data-day="${i+1}" ${d.conditions.days?.includes(i+1)?'checked':''}>${esc(day)}</label>`).join('')}</div><div class="hc-two"><label>시작<input type="time" data-start value="${esc(d.conditions.start||'')}"></label><label>종료<input type="time" data-end value="${esc(d.conditions.end||'')}"></label></div><label>필요한 돌봄<textarea data-needs maxlength="500">${esc(d.conditions.needs||'')}</textarea></label></div></details><p class="hc-help" data-condition-warning hidden>이전 상담 이후 이용 조건이 변경되었습니다. 해당 질문을 다시 확인해 주세요.</p><p class="rd-call-progress" data-call-progress aria-live="polite"></p>${priority.length?'<h3>이번 검색에서 확인할 질문</h3>'+priority.slice(0,3).map(q=>renderQuestion(q,d)).join('')+'<details class="rd-extra"><summary>다른 상담 질문 보기</summary>'+[...priority.slice(3),...other].map(q=>renderQuestion(q,d)).join('')+'</details>':defs.filter(q=>q.core).map(q=>renderQuestion(q,d)).join('')+'<details class="rd-extra" '+(defs.some(q=>!q.core&&isAnswered(d.answers[q.id]))?'open':'')+'><summary>추가 질문 (선택)</summary>'+defs.filter(q=>!q.core).map(q=>renderQuestion(q,d)).join('')+'</details>'}<label>상담 메모 (비공개)<textarea data-notes maxlength="2000">${esc(d.notes)}</textarea></label><p data-draft-text class="hc-help">${draft?'저장된 초안을 이어서 작성 중':''}</p><button type="button" class="quiet" data-discard>초안 지우기</button>`;
  updateCallProgress(d);editor.dataset.id=d.id;editor.dataset.createdAt=d.createdAt;editor.querySelector("[data-discard]").onclick=()=>{if(!draft||confirm("작성 중인 초안을 지울까요?")){draft=null;record.callDraft=null;saveRecord(record);renderCall();setMessage("초안을 지웠습니다.");}};
 }
 function readCall(isDraft){
  const now=Date.now();return cleanCall(record.type,{id:editor.dataset.id,...(draft?.supersedes?{supersedes:draft.supersedes}:{}),confirmedDate:editor.querySelector('[data-date]').value,createdAt:Number(editor.dataset.createdAt),updatedAt:Math.max(now,(draft?.updatedAt||0)+1),conditions:{days:[...editor.querySelectorAll('[data-day]:checked')].map(x=>Number(x.dataset.day)),start:editor.querySelector('[data-start]').value,end:editor.querySelector('[data-end]').value,needs:editor.querySelector('[data-needs]').value},answers:Object.fromEntries([...editor.querySelectorAll('[data-question]')].map(el=>[el.dataset.question,{outcome:el.querySelector('[data-outcome]:checked').value,answer:el.querySelector('[data-answer]').value,details:Object.fromEntries([...el.querySelectorAll('[data-detail]')].filter(e=>e.value!=='').map(e=>[e.dataset.detail,e.type==='number'?Number(e.value):e.value]))}]).filter(([,a])=>a.outcome!=='unknown'||a.answer.trim()||Object.keys(a.details).length)),notes:editor.querySelector('[data-notes]').value},{draft:isDraft});
 }
 editor.oninput=e=>{e.stopPropagation();try{draft=readCall(true);updateCallProgress(draft);record.callDraft=draft;record.useConditions=draft.conditions;saveRecord(record);editor.querySelector('[data-draft-text]').textContent='초안 저장됨';setMessage('');}catch(err){setMessage(err.message,true);}};
 function commitCall(){
  try{const item=readCall(false),prior=[...(record.callHistory||[])];if(item.supersedes&&!prior.some(c=>c.id===item.supersedes)){const source=consultationHistory(record).find(c=>c.id===item.supersedes);if(source)prior.push(source);}
   if(prior.length>=MAX_CALL_HISTORY)throw new Error('상담 이력 최대 20건에 도달했습니다. 기존 기록은 삭제되지 않습니다.');
   record.callHistory=[...prior,item];record.callDraft=null;record.useConditions=item.conditions;if(record.status==='preparing'){record.status='contacted';form.elements.status.value='contacted';}saveRecord(record);if(record.type==='daycare'&&!item.supersedes)void trackPilot('consultation',record.institutionId);draft=null;renderCall();showTab(1);setMessage('상담 기록을 저장했습니다.');
  }catch(err){setMessage(err.message,true);}
 }
 function renderHistory(){
  const entries=consultationHistory(record),latest=latestConsultation(record),superseded=new Set(entries.map(c=>c.supersedes).filter(Boolean));
  history.innerHTML=`<div class="hc-card"><h2>상담 이력</h2><p class="hc-help">최근 상담은 비교에 사용할 수 있습니다. 정정해도 기존 기록은 보존됩니다. (${record.callHistory?.length||0}/${MAX_CALL_HISTORY}건)</p><button type="button" data-new>새 상담 작성</button></div>${entries.length?entries.map(c=>`<article class="hc-card"><h3>${esc(c.confirmedDate)} ${c.id===latest?.id?'· 최근 상담':''} ${superseded.has(c.id)?'· 정정 전':''} ${c.supersedes?'· 정정 기록':''}</h3>${defs.filter(q=>isAnswered(c.answers[q.id])).map(q=>`<p><strong>${esc(q.label)}</strong> · ${esc(OUTCOMES[c.answers[q.id].outcome])}${formatConsultationAnswer(q,c.answers[q.id])?`<span style="display:block;white-space:pre-wrap">${esc(formatConsultationAnswer(q,c.answers[q.id]))}</span>`:''}</p>`).join('')}${c.notes?`<p style="white-space:pre-wrap">${esc(c.notes)}</p>`:''}<details><summary>상담 당시 이용 조건</summary><p>${esc((c.conditions.days||[]).map(d=>DAYS[d-1]).join('·'))} ${esc(c.conditions.start)}–${esc(c.conditions.end)}</p><p>${esc(c.conditions.needs)}</p></details>${superseded.has(c.id)?'':`<button type="button" class="secondary" data-correct="${esc(c.id)}">기록 정정</button>`}</article>`).join(''):'<p class="hc-card">아직 저장한 상담 이력이 없습니다.</p>'}`;
  history.querySelector('[data-new]').onclick=()=>{showTab(0);};
  history.querySelectorAll('[data-correct]').forEach(b=>b.onclick=()=>{if(draft){setMessage('작성 중인 초안을 먼저 저장해 주세요.',true);showTab(0);return;}const src=entries.find(c=>c.id===b.dataset.correct);draft={...src,id:uuid(),supersedes:src.id,createdAt:Date.now(),updatedAt:Date.now()};record.callDraft=draft;saveRecord(record);renderCall();showTab(0);});
 }
 function renderVisit(){const v=visitForRecord(record);visitEditor.innerHTML=`<h2>방문 일정 및 평가</h2><label>방문 상태<select data-visit-state>${options(VISIT_LABELS,v.state)}</select></label><label>방문 예정일<input type="datetime-local" data-scheduled value="${htmlDate(v.scheduledAt)}"></label><label>실제 방문일<input type="date" data-completed max="${today()}" value="${htmlDate(v.completedAt)}"></label>${Object.entries(visitItemsFor(record.type)).map(([id,label])=>`<div class="hc-question" data-rating="${id}"><h3>${esc(label)}</h3><label>평가<select>${options(VISIT_RATINGS,v.items[id]?.rating||'unknown')}</select></label><label>방문 소감<textarea maxlength="1000">${esc(v.items[id]?.note||'')}</textarea></label></div>`).join('')}<label>방문 메모 (비공개)<textarea data-visit-notes maxlength="2000">${esc(v.notes)}</textarea></label>`;}
 function saveVisit(){try{const v=cleanVisitDetail({state:visitEditor.querySelector('[data-visit-state]').value,scheduledAt:visitEditor.querySelector('[data-scheduled]').value,completedAt:visitEditor.querySelector('[data-completed]').value,items:Object.fromEntries([...visitEditor.querySelectorAll('[data-rating]')].map(el=>[el.dataset.rating,{rating:el.querySelector('select').value,note:el.querySelector('textarea').value}])),notes:visitEditor.querySelector('[data-visit-notes]').value,updatedAt:Math.max(Date.now(),(record.visitDetail?.updatedAt||0)+1)},record.type);const previousState=record.visitDetail?.state;record.visitDetail=v;record.visitAt=v.state==='scheduled'?v.scheduledAt:'';form.elements.visitAt.value=record.visitAt;if(v.state==='scheduled'&&record.status!=='completed'){record.status='scheduled';form.elements.status.value=record.status;}saveRecord(record);if(record.type==='daycare'&&v.state!==previousState&&['scheduled','completed'].includes(v.state))void trackPilot(v.state==='scheduled'?'visit_scheduled':'visit_completed',record.institutionId);setMessage('방문 기록을 저장했습니다.');}catch(err){setMessage(err.message,true);}}
 visitEditor.oninput=e=>{e.stopPropagation();setMessage('방문 기록을 저장해 주세요.');};
 dock.querySelector('button').onclick=()=>active===0?commitCall():active===2?saveVisit():showTab(0);
 form.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation();dock.querySelector('button').click();},true);
 const printed=document.createElement('div');printed.className='rd-print';content.append(printed);
 const printRecord=()=>{const v=visitForRecord(record);printed.innerHTML=`<h1>${esc(record.name)}</h1><h2>상담 이력</h2>${consultationHistory(record).map(c=>`<div><h3>${esc(c.confirmedDate)}</h3>${defs.filter(q=>isAnswered(c.answers[q.id])).map(q=>`<p>${esc(q.label)} · ${esc(OUTCOMES[c.answers[q.id].outcome])} · ${esc(formatConsultationAnswer(q,c.answers[q.id]))}</p>`).join('')}<p>${esc(c.notes)}</p></div>`).join('')}<h2>방문 평가 · ${esc(VISIT_LABELS[v.state])}</h2>${Object.entries(visitItemsFor(record.type)).map(([id,l])=>`<p>${esc(l)} · ${esc(VISIT_RATINGS[v.items[id]?.rating]||'미평가')} · ${esc(v.items[id]?.note||'')}</p>`).join('')}<p>${esc(v.notes)}</p><h2>기존 질문·메모</h2>${record.questions.map(q=>`<p>${esc(q.text)} · ${esc(q.answer)}</p>`).join('')}<p>${esc(record.notes)}</p><h2>방문 점검표</h2>${record.checklist.map(q=>`<p>${q.checked?'✓':'○'} ${esc(q.text)}</p>`).join('')}`;};
 window.addEventListener('beforeprint',printRecord);renderCall();renderVisit();showTab(0);
}
