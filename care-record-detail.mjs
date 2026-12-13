import {escapeHtml as esc} from './care-photos-common.js';
import {FACT_KEYS,FACT_LABELS,DAYS} from './care-service-facts-model.mjs';
import {OUTCOMES,cleanUseConditions,conditionsChanged} from './care-consultation-model.mjs';

const statuses={preparing:'준비 중',contacted:'연락 완료',scheduled:'방문 예정',completed:'확인 완료'};
const paths={back:'m15 18-6-6 6-6',more:'M5 12h.01M12 12h.01M19 12h.01',close:'m6 6 12 12M6 18 18 6',chevron:'m9 5 7 7-7 7',down:'m6 9 6 6 6-6',phone:'M7 3H4a1 1 0 0 0-1 1c0 9.4 7.6 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 2a14 14 0 0 1-7-7l2-2-2-5Z',calendar:'M4 5h16v16H4ZM8 3v4m8-4v4M4 10h16',check:'m5 12 4 4L19 6',settings:'M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-6 0v6',schedule:'M12 8v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18',availability:'M5 12V7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v5M3 11h3v6h12v-6h3v9H3Zm3 9v2m12-2v2',shuttle:'M5 4h14v14H5ZM5 11h14M8 18v3m8-3v3M8 15h1m6 0h1',fees:'M3 5h17v15H3ZM3 9h17m-5 4h5v4h-5Z',support:'M9 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6M3 20v-5a6 6 0 0 1 12 0v5m3-8h4m-2-2v4',share:'M8 10l8-5M8 14l8 5M6 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M18 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6M18 16a3 3 0 1 0 0 6 3 3 0 0 0 0-6',info:'M4 21V3h16v18M8 7h2m4 0h2M8 11h2m4 0h2M10 21v-6h4v6',print:'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6Z',user:'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 21v-2a8 8 0 0 1 16 0v2',trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7'};
const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]||paths.chevron}"/></svg>`;
const conditionText=c=>`${c.days.length?c.days.map(d=>DAYS[d-1]).join('·'):'요일 미설정'}${c.start||c.end?` · ${c.start||'--:--'}–${c.end||'--:--'}`:''}`;
let disposePrevious=()=>{};

// 기존 입력 노드/핸들러를 옮겨 사용한다. 저장 키, 레코드 형식, 공유 API는 변경하지 않는다.
export function enhanceRecordDetail(form,record){
 disposePrevious();
 const content=form.closest('#hcContent'),intro=document.querySelector('.hc-intro'),check=form.querySelector('#useCheck');
 const sections=[...form.children].filter(el=>el.tagName==='SECTION'&&el!==check);
 const [progress,questions,visitSection]=sections;
 const originalActions=form.querySelector(':scope > .hc-actions');
 const aside=content.querySelector('aside'),oldTabs=content.querySelector('.hc-tabs');
 const infoHref=oldTabs.querySelector('a:last-child').getAttribute('href');
 const controls={status:form.elements.status.closest('label'),visitAt:form.elements.visitAt.closest('label')};
 const conditions=check?.querySelectorAll('fieldset')[0],results=check?.querySelectorAll('fieldset')[1];
 const checkSave=check?.querySelector('[data-save-check]'),checkStatus=check?.querySelector('.sf-status');
 const callInputs=check?[...check.querySelectorAll('[data-outcome]')]:[];
 const checkDate=check?.querySelector('[data-check-date]');
 const visitSelect=check?.querySelector('[data-use-visit]');
 const originalCheckSave=checkSave?.onclick;
 const questionItems=[...questions.querySelectorAll('.hc-question')];
 const notes=form.elements.notes.closest('label');
 let dirtyCall=false,dialog=null,activeTab=check?'call':'questions',phoneObserver,printing=false,noticeTimer;
 const statusHost=document.getElementById('hcStatus');
 const noticeObserver=new MutationObserver(()=>{clearTimeout(noticeTimer);if(statusHost.textContent&&statusHost.dataset.error!=='true')noticeTimer=setTimeout(()=>{if(statusHost.dataset.error!=='true')statusHost.textContent='';},3500);});noticeObserver.observe(statusHost,{childList:true,characterData:true,subtree:true});
 form.noValidate=true;
 intro.innerHTML=`<div class="rd-top"><a href="care-records.html" class="rd-back">${icon('back')}상담기록</a><button type="button" class="rd-icon" id="recordDetailMore" aria-label="상담 기록 더보기" aria-haspopup="dialog">${icon('more')}</button></div><div class="rd-identity"><h1>${esc(record.name)}</h1><button type="button" id="recordDetailStatus" class="rd-status" aria-haspopup="dialog"></button></div>`;
 oldTabs.remove();
 const grid=content.querySelector('.hc-grid');grid.classList.add('rd-layout');
 const stash=document.createElement('div');stash.hidden=true;stash.className='rd-stash';form.append(stash);
 stash.append(progress,originalActions,aside);aside.querySelectorAll('button').forEach(button=>button.type='button');
 const navigation=document.createElement('div');navigation.className='rd-tabs';navigation.setAttribute('role','tablist');navigation.setAttribute('aria-label','상담 기록 구분');
 const tabKeys=check?['call','questions','visit']:['questions','visit'];
 navigation.innerHTML=tabKeys.map(key=>`<button type="button" role="tab" id="rd-tab-${key}" aria-controls="rd-panel-${key}" data-record-tab="${key}">${{call:'상담 확인',questions:'질문·메모',visit:'방문'}[key]}</button>`).join('');form.prepend(navigation);
 const panels={call:check,questions,visit:visitSection};
 for(const key of tabKeys){const panel=panels[key];panel.classList.add('rd-panel');panel.id=`rd-panel-${key}`;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',`rd-tab-${key}`);}
 if(check){
  const raw=document.createElement('div');raw.className='rd-call-source';raw.hidden=true;
  raw.append(...check.childNodes);check.append(raw);
  const summary=document.createElement('div');summary.className='rd-call-summary';summary.innerHTML=`<button type="button" class="rd-condition" id="recordConditions">${icon('settings')}<span><small>내 이용 조건</small><strong data-condition-text></strong><small data-condition-needs></small></span>${icon('chevron')}</button><p class="rd-warning" data-record-warning hidden></p><div class="rd-section-heading"><h2>통화 확인</h2><span data-call-count></span></div><div class="rd-call-rows">${FACT_KEYS.map(key=>`<button type="button" data-record-outcome="${key}">${icon(key)}<span>${FACT_LABELS[key]}</span><small data-result="${key}"></small>${icon('chevron')}</button>`).join('')}</div><button type="button" class="rd-date" id="recordCheckDate"><span>${icon('calendar')}확인일</span><span data-check-date-text></span>${icon('down')}</button><button type="button" class="rd-date" id="recordCheckSnapshot" hidden>저장 당시 이용 조건 ${icon('chevron')}</button><p class="rd-call-draft" aria-live="polite" data-call-draft></p>`;check.prepend(summary);
 }
 questions.classList.add('rd-questions');questions.querySelector(':scope > p')?.remove();
 questions.querySelector('h2').outerHTML='<div class="rd-section-heading"><h2>기관에 확인할 질문</h2><span data-question-count></span></div>';
 for(const [index,item] of questionItems.entries()){
  const details=document.createElement('details');details.className='rd-question';
  const summary=document.createElement('summary');summary.innerHTML=`<span data-question-indicator="${index}" aria-hidden="true"></span><span>${esc(record.questions[index].text)}</span>${icon('down')}`;
  item.before(details);details.append(summary,item);item.classList.add('rd-answer');
  const label=item.querySelector('label.check');label.lastChild.textContent=' 확인했어요';
 }
 questions.append(notes);notes.classList.add('rd-notes');
 visitSection.querySelector(':scope > hr')?.remove();visitSection.querySelector('h2').outerHTML='<div class="rd-section-heading"><h2>방문 점검</h2><span data-visit-count></span></div>';
 const visitHeader=document.createElement('button');visitHeader.type='button';visitHeader.className='rd-condition';visitHeader.id='recordVisit';visitHeader.innerHTML=`${icon('calendar')}<span><small>방문 일정·상태</small><strong data-visit-text></strong></span>${icon('chevron')}`;visitSection.prepend(visitHeader);
 const dock=document.createElement('div');dock.className='rd-dock';dock.innerHTML=`<a id="recordPhoneAction" class="rd-phone" href="${esc(infoHref)}">${icon('phone')}연락처 확인</a><button type="submit" id="recordSave">${icon('check')}기록 저장</button>`;form.append(dock);

 function sync(){
  intro.querySelector('#recordDetailStatus').innerHTML=`${statuses[form.elements.status.value]||'준비 중'}${icon('down')}`;
  const done=record.questions.filter(q=>q.checked).length;questions.querySelector('[data-question-count]').textContent=`${done}/${record.questions.length} 확인`;
  questionItems.forEach((item,i)=>{const el=questions.querySelector(`[data-question-indicator="${i}"]`);el.textContent=form.elements[`checked-${i}`].checked?'✓':'○';el.classList.toggle('is-done',form.elements[`checked-${i}`].checked);});
  const visitDone=record.checklist.filter(q=>q.checked).length;visitSection.querySelector('[data-visit-count]').textContent=`${visitDone}/${record.checklist.length} 확인`;
  visitSection.querySelector('[data-visit-text]').textContent=`${visitSelect?{none:'미정',scheduled:'방문 예정',completed:'방문 완료'}[visitSelect.value]:form.elements.visitAt.value?'방문 예정':'미정'}${form.elements.visitAt.value?' · '+form.elements.visitAt.value.replace('T',' '):''}`;
  if(!check)return;
  const c=cleanUseConditions(record.useConditions);check.querySelector('[data-condition-text]').textContent=conditionText(c);check.querySelector('[data-condition-needs]').textContent=c.needs;
  check.querySelector('[data-call-count]').textContent=`${callInputs.filter(el=>el.value!=='unknown').length}/${FACT_KEYS.length} 확인`;
  for(const el of callInputs){const target=check.querySelector(`[data-result="${el.dataset.outcome}"]`);target.textContent={unknown:'미확인',possible:'가능 안내',conditional:'조건부',unavailable:'어려움'}[el.value];target.dataset.value=el.value;target.parentElement.setAttribute('aria-label',`${FACT_LABELS[el.dataset.outcome]}: ${OUTCOMES[el.value]}`);}
  check.querySelector('[data-check-date-text]').textContent=checkDate.value.replaceAll('-','. ');
  const warning=check.querySelector('[data-record-warning]');warning.hidden=!conditionsChanged(record.useCheck,c);warning.textContent='이용 조건이 바뀌었어요. 이전 통화 결과를 다시 확인해 주세요.';
  check.querySelector('#recordCheckSnapshot').hidden=!record.useCheck;
  check.querySelector('[data-call-draft]').textContent=dirtyCall?'통화 결과 변경사항이 있습니다. 기록 저장을 눌러 주세요.':'';
 }
 function setTab(key){activeTab=key;for(const k of tabKeys){panels[k].hidden=k!==key;const b=navigation.querySelector(`[data-record-tab="${k}"]`);b.setAttribute('aria-selected',String(k===key));b.tabIndex=k===key?0:-1;}}
 function close(){dialog?.close();}
 function openSheet(title,nodes=[],options={}){
  close();
  const trigger=document.activeElement,element=document.createElement('dialog');dialog=element;element.className='hc-dialog rd-sheet';element.setAttribute('aria-label',title);
  element.innerHTML=`<header><h2>${esc(title)}</h2><button type="button" class="rd-icon" data-rd-close aria-label="닫기">${icon('close')}</button></header><div class="rd-sheet-body"></div><p class="rd-sheet-error" role="alert"></p>${options.apply?'<footer><button type="button" data-rd-apply>적용</button></footer>':''}`;
  const body=element.querySelector('.rd-sheet-body'),homes=nodes.map(node=>{const anchor=document.createComment('record-control');node.before(anchor);body.append(node);return {node,anchor};});
  if(check?.hidden){check.hidden=false;check.classList.add('rd-sheet-host');}
  (check||form).append(element);
  const restore=()=>{homes.forEach(({node,anchor})=>{anchor.replaceWith(node)});element.remove();if(check?.classList.contains('rd-sheet-host')){check.classList.remove('rd-sheet-host');check.hidden=activeTab!=='call';}if(dialog===element)dialog=null;if(trigger?.isConnected)trigger.focus();sync();};
  // Restore moved form nodes synchronously, before opening another sheet.
  const nativeClose=element.close.bind(element);element.close=()=>{if(!element.open)return;nativeClose();restore();};
  element.addEventListener('cancel',event=>{event.preventDefault();element.close();});
  element.querySelector('[data-rd-close]').onclick=()=>element.close();
  element.addEventListener('click',event=>{if(event.target!==element)return;const r=element.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)element.close();});
  if(options.apply)element.querySelector('[data-rd-apply]').onclick=()=>{const result=options.apply();if(result===false)return;element.close();};
  element.showModal();return {element,body,error:text=>element.querySelector('[role=alert]').textContent=text};
 }
 const message=(text,error=false)=>{const el=document.getElementById('hcStatus');el.textContent=text;el.dataset.error=String(error);if(dialog)dialog.querySelector('[role=alert]').textContent=error?text:'';};
 function commitCall(){
  if(!check||!dirtyCall)return true;
  if(visitSelect.value==='scheduled'&&!form.elements.visitAt.value){message('방문 탭에서 방문 예정일을 입력해 주세요.',true);return false;}
  const before=record.useCheck;originalCheckSave();
  if(record.useCheck===before){message(checkStatus.textContent||'통화 확인 내용을 확인해 주세요.',true);return false;}
  dirtyCall=false;sync();return true;
 }
 if(checkSave)checkSave.onclick=()=>{dirtyCall=true;return commitCall();};
 const onInput=event=>{if(event.target.matches('[data-outcome],[data-check-date],[data-use-visit]'))dirtyCall=true;queueMicrotask(sync);};form.addEventListener('input',onInput);
 const onSubmit=event=>{if(!commitCall()){event.preventDefault();event.stopImmediatePropagation();}};form.addEventListener('submit',onSubmit,true);
 navigation.onclick=event=>{const button=event.target.closest('[data-record-tab]');if(button)setTab(button.dataset.recordTab);};
 navigation.onkeydown=event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const i=tabKeys.indexOf(activeTab),next=event.key==='Home'?0:event.key==='End'?tabKeys.length-1:(i+(event.key==='ArrowRight'?1:tabKeys.length-1))%tabKeys.length;setTab(tabKeys[next]);navigation.querySelector(`[data-record-tab="${activeTab}"]`).focus();};
 intro.querySelector('#recordDetailStatus').onclick=()=>openSheet('상담 진행',[controls.status,controls.visitAt],{apply:()=>{if(form.elements.status.value==='scheduled'&&!form.elements.visitAt.value){message('방문 예정일을 입력해 주세요.',true);return false;}sync();}});
 visitHeader.onclick=()=>openSheet('방문 일정',[...(visitSelect?[visitSelect.closest('label')]:[]),controls.visitAt],{apply:()=>{if(visitSelect?.value==='scheduled'&&!form.elements.visitAt.value){message('방문 예정일을 입력해 주세요.',true);return false;}if(visitSelect?.value==='scheduled'){form.elements.status.value='scheduled';form.elements.status.dispatchEvent(new Event('input',{bubbles:true}));}sync();}});
 if(check){
  check.querySelector('#recordConditions').onclick=()=>openSheet('내 이용 조건',[conditions],{apply:()=>{const c=cleanUseConditions(record.useConditions);if(c.start&&c.end&&c.start>=c.end){message('종료 시간을 시작 시간 이후로 선택해 주세요.',true);return false;}sync();}});
  check.querySelectorAll('[data-record-outcome]').forEach(button=>button.onclick=()=>{
   const input=callInputs.find(el=>el.dataset.outcome===button.dataset.recordOutcome),label=input.closest('label');label.classList.add('rd-source-control');
   const {body}=openSheet(FACT_LABELS[input.dataset.outcome],[label],{apply:sync}),choices=document.createElement('div');choices.className='rd-options';
   choices.innerHTML=Object.entries(OUTCOMES).map(([value,text])=>`<label><span>${text}</span><input type="radio" name="rd-outcome-choice" value="${value}" ${input.value===value?'checked':''}></label>`).join('');
   choices.onchange=event=>{input.value=event.target.value;input.dispatchEvent(new Event('input',{bubbles:true}));};body.append(choices);
  });
  check.querySelector('#recordCheckDate').onclick=()=>openSheet('통화 확인 날짜',[checkDate.closest('label')],{apply:()=>{if(!checkDate.value||checkDate.value>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Seoul'})){message('오늘 또는 이전 확인 날짜를 입력해 주세요.',true);return false;}sync();}});
  check.querySelector('#recordCheckSnapshot').onclick=()=>{const {body}=openSheet('저장 당시 이용 조건');const c=cleanUseConditions(record.useCheck?.conditions);body.innerHTML=`<p>${esc(record.useCheck.confirmedDate)}</p><strong>${esc(conditionText(c))}</strong><p>${esc(c.needs||'추가 지원 조건 없음')}</p>`;};
  const phoneHost=check.querySelector('#consultationPhone');
  const updatePhone=()=>{const link=phoneHost.querySelector('a[href^="tel:"]');if(!link)return;const text=link.textContent;link.id='recordPhoneAction';link.className='rd-phone';link.setAttribute('aria-label',text);link.innerHTML=icon('phone')+'전화';dock.querySelector('.rd-phone').replaceWith(link);phoneObserver?.disconnect();};
  phoneObserver=new MutationObserver(updatePhone);phoneObserver.observe(phoneHost,{childList:true,subtree:true});updatePhone();
 }else if(record.phone&&String(record.phone).replace(/[^\d+]/g,'').length>=7){const link=dock.querySelector('.rd-phone');link.href='tel:'+String(record.phone).replace(/[^\d+]/g,'');link.innerHTML=icon('phone')+'전화';link.setAttribute('aria-label',record.phone+' 전화');}
 intro.querySelector('#recordDetailMore').onclick=()=>{
  const {element,body}=openSheet('더보기');body.classList.add('rd-menu');
  body.innerHTML=`<a href="${esc(infoHref)}">${icon('info')}<span>기관정보</span>${icon('chevron')}</a>${[['shareRecord','share','가족 공유'],['printRecord','print','질문·기록 인쇄'],['guardian','user','보호자 연락처'],['deleteRecord','trash','이 기기 기록 삭제']].map(([key,i,label])=>`<button type="button" data-rd-action="${key}">${icon(i)}<span>${label}</span>${icon('chevron')}</button>`).join('')}`;
  body.querySelectorAll('[data-rd-action]').forEach(button=>button.onclick=()=>{const key=button.dataset.rdAction;if(key==='guardian'){element.close();const node=aside.querySelector('#guardianContact');if(node.hidden){const {body}=openSheet('보호자 연락처');body.innerHTML='<p>로그인하면 보호자 연락처를 확인할 수 있어요.</p><a class="hc-action secondary" href="care-account.html?return=care-records.html">로그인</a>';}else openSheet('보호자 연락처',[node]);return;}
   if((key==='shareRecord'||key==='printRecord')&&!commitCall())return;
   element.close();if(key==='printRecord'){form.requestSubmit();}aside.querySelector('#'+key).click();
  });
 };
 function beforePrint(){if(printing)return;printing=true;const print=document.createElement('article');print.className='rd-print';const c=cleanUseConditions(record.useConditions);print.innerHTML=`<h1>${esc(record.name)}</h1><p>${statuses[record.status]}${record.visitAt?' · 방문 '+esc(record.visitAt.replace('T',' ')):''}</p>${check?`<h2>이용 조건</h2><p>${esc(conditionText(c))} · ${esc(c.needs)}</p><h2>통화 확인</h2>${record.useCheck?`<p>확인일 ${esc(record.useCheck.confirmedDate)} · 확인 당시 조건 ${esc(conditionText(cleanUseConditions(record.useCheck.conditions)))}</p>${FACT_KEYS.map(k=>`<p>${FACT_LABELS[k]}: ${OUTCOMES[record.useCheck.outcomes[k]]}</p>`).join('')}`:'<p>저장된 통화 결과 없음</p>'}`:''}<h2>질문·답변</h2>${record.questions.map(q=>`<div><strong>${q.checked?'✓':'○'} ${esc(q.text)}</strong><p>${esc(q.answer||'답변 미입력')}</p></div>`).join('')}<h2>방문 점검</h2>${record.checklist.map(q=>`<p>${q.checked?'✓':'○'} ${esc(q.text)}</p>`).join('')}<h2>가족 메모</h2><p style="white-space:pre-wrap">${esc(record.notes)}</p>`;content.append(print);}
 function afterPrint(){printing=false;content.querySelector('.rd-print')?.remove();}
 window.addEventListener('beforeprint',beforePrint);window.addEventListener('afterprint',afterPrint);
 disposePrevious=()=>{close();clearTimeout(noticeTimer);noticeObserver.disconnect();phoneObserver?.disconnect();window.removeEventListener('beforeprint',beforePrint);window.removeEventListener('afterprint',afterPrint);};
 setTab(activeTab);sync();
}
