import {familyProjection,familyNotes,familyLabel} from './care-family-projection.mjs';
import {serviceDays,recordQuestions,lastAnswers,latestConsultation,shareVisitEvaluation,VISIT_RATINGS,VISIT_LABELS,visitItemsFor,CALL_OUTCOMES} from './care-consultation-model.mjs';
import {escapeHtml as esc} from './care-photos-common.js';
import {loadFacts} from './care-service-facts.mjs?v=20261121-facts1';
import {publicEvidence} from './care-match-evidence.mjs';
import {SUPPORT_ITEMS} from './care-service-facts-model.mjs';

const label=(q,a)=>familyLabel(q)+' · '+(q.private?q.outcomes:CALL_OUTCOMES)[a.outcome]+' · '+a.date;
function supportTable(records,host){
 const subset=records.filter(r=>r.type==='daycare');
 if(!subset.length)return;
 const panel=host.querySelector('[data-support-table]');
 const fields={...SUPPORT_ITEMS};
 for(const [i,key] of serviceDays.entries()){
  if(i!==5&&!subset.some(r=>r.results?.some(q=>q.id==='schedule.'+key||q.id==='availability.'+key)))continue;
  fields['schedule.'+key]='월화수목금토일'[i]+'요일 운영';
  fields['availability.'+key]='월화수목금토일'[i]+'요일 자리';
 }
 panel.innerHTML=`<h3>주야간보호 이용 조건 비교</h3><p class="hc-help">기관 공개 정보는 열람 시점 기준입니다. 가족의 상담 결과와 다르거나 미확인이면 이용 전에 다시 확인해 주세요.</p>
 <div class="hc-table-wrap" tabindex="0"><table class="hc-table"><thead><tr><th>확인 항목</th>${subset.map(r=>`<th scope="col">${esc(r.name)}</th>`).join('')}</tr></thead>
 <tbody>${Object.entries(fields).map(([id,name])=>`<tr><th scope="row">${name}</th>${subset.map((r,i)=>{
  const result=r.results?.find(a=>a.id===id);
  const q=recordQuestions(r.type).find(q=>q.id===id);
  return `<td><div data-cell="${i}-${id}">조회 중…</div>${result?`<p><strong>가족 상담 · ${esc(q.outcomes[result.outcome])}</strong><br>${esc(result.date)}</p>`:''}</td>`;
 }).join('')}</tr>`).join('')}</tbody></table></div>`;
 subset.forEach((r,i)=>loadFacts(r.institutionId).then(data=>{
  for(const id of Object.keys(fields)){
   const e=publicEvidence(r.type,{id,private:true},data);
   panel.querySelector('[data-cell="'+i+'-'+id+'"]').innerHTML=`<strong>${esc(e.value)}</strong> ${esc(e.detail||'')}<br><small>${esc(e.source)}</small>`;
  }
 }));
}

export function renderFamily(host,data,comparison){
 host.innerHTML=`<div class="hc-stack family-safe">${comparison(data.records)}
 <p>공유 당시의 기관 정보와 선택한 상담 결과입니다. 기관 공개 지원 정보는 열람 시점에 다시 조회합니다.</p>
 ${data.records.some(r=>r.distanceBand)?'<p>공유 시점 직선거리 · '+data.records.map(r=>esc(r.name)+' '+esc(r.distanceBand||'미확인')).join(' / ')+'</p>':''}
 ${data.records.some(r=>r.type==='daycare')?'<section class="hc-card" data-support-table></section>':''}
 ${data.records.map(r=>{
  const qs=recordQuestions(r.type),v=r.visitEvaluation;
  return `<section class="hc-card"><h3>${esc(r.name)}</h3>
  ${r.lastContact?`<p>최근 상담일 · ${esc(r.lastContact)}</p>`:''}
  ${r.results?.length?'<strong>가족이 상담에서 확인한 내용</strong>'+r.results.map(a=>{
   const q=qs.find(q=>q.id===a.id);
   return q?`<p>${esc(label(q,a))}</p>`:'';
  }).join(''):''}
  ${v?`<strong>방문 평가 · ${esc(VISIT_LABELS[v.state])}</strong>`+Object.entries(v.items).map(([id,item])=>`<p>${esc(visitItemsFor(r.type)[id])} · ${esc(VISIT_RATINGS[item.rating])}</p>`).join(''):''}</section>`;
 }).join('')}${data.noteCode?`<p class="hc-card">${esc(familyNotes[data.noteCode])}</p>`:''}</div>`;
 supportTable(data.records,host);
}

export function composeFamily(dialog,selected,title,comparison){
 const rows=selected.map(r=>{
  const answers=lastAnswers(r),results=[];
  for(const q of recordQuestions(r.type)){
   const entry=answers.get(q.id);
   if(entry?.answer&&Object.hasOwn(q.private?q.outcomes:CALL_OUTCOMES,entry.answer.outcome))
    results.push({id:q.id,outcome:entry.answer.outcome,date:entry.date,text:label(q,{...entry.answer,date:entry.date})});
  }
  return {type:r.type,name:r.name,institutionId:String(r.institutionId),comparison:r.comparison,distanceBand:r.distanceBand,results,lastContact:latestConsultation(r)?.confirmedDate,visitEvaluation:shareVisitEvaluation(r)};
 });
 dialog.className='hc-dialog family-safe';
 dialog.innerHTML=`<h2>가족 비교 공유 만들기</h2><form class="hc-form">
 <div data-options><label>내 공유 관리용 제목<input name="title" value="${esc(title)}" maxlength="100"></label>
 <p>${rows.map(r=>esc(r.name)).join(' · ')}</p>
 <p class="hc-help">기관명과 공개 정보를 공유합니다. 관리용 제목, 부모님 정보, 연락처, 답변 원문과 개인 메모는 가족에게 보이지 않습니다.</p>
 ${rows.some(r=>r.distanceBand)?'<label class="check"><input type="checkbox" name="includeDistance">직선거리 구간만 공유 (주소·좌표 제외)</label>':''}
 <label class="check"><input type="checkbox" name="includeAnswers">선택한 상담 결과와 확인일</label>
 <div data-answers hidden>${rows.map((r,i)=>`<section class="hc-card"><strong>${esc(r.name)}</strong>${r.results.map(a=>`<label class="check"><input type="checkbox" name="choice-${i}" value="${esc(a.id)}">${esc(a.text)}</label>`).join('')||'<p>선택할 상담 결과가 없습니다.</p>'}</section>`).join('')}</div>
 <label class="check"><input type="checkbox" name="includeUseCheck">최근 상담일</label>
 <label class="check"><input type="checkbox" name="includeVisitEvaluation">방문 상태와 항목별 평가</label>
 <label class="check"><input type="checkbox" name="includeNotes">가족에게 전할 문구 선택</label>
 <select hidden name="noteCode" aria-label="가족에게 전할 문구">${Object.entries(familyNotes).map(([k,t])=>`<option value="${k}">${t}</option>`).join('')}</select>
 <p class="hc-help">링크를 가진 누구나 7일 동안 볼 수 있습니다. 공유 관리에서 중단할 수 있습니다.</p></div>
 <div hidden data-preview><h3>가족이 볼 화면</h3><div data-output></div></div>
 <p role="status"></p><div class="hc-actions"><button type="button" data-edit hidden>수정</button><button type="submit">미리보기</button><button type="button" data-close class="quiet">닫기</button></div></form>`;
 const f=dialog.querySelector('form'),edit=f.querySelector('[data-edit]'),submit=f.querySelector('[type=submit]');
 const toggle=(name,selector)=>{f.elements[name].onchange=e=>{f.querySelector(selector).hidden=!e.target.checked;};};
 toggle('includeAnswers','[data-answers]');
 toggle('includeNotes','select');
 let body=null;
 function preview(on){
  f.querySelector('[data-options]').hidden=on;
  f.querySelector('[data-preview]').hidden=edit.hidden=!on;
  submit.textContent=on?'7일 공유 링크 만들기':'미리보기';
  f.querySelector('[role=status]').textContent='';
  dialog.scrollTop=0;
 }
 edit.onclick=()=>{body=null;preview(false);};
 return ()=>{
  if(body)return body;
  const form=new FormData(f);
  const flags=Object.fromEntries(['includeDistance','includeAnswers','includeNotes','includeUseCheck','includeVisitEvaluation'].map(key=>[key,form.has(key)]));
  const safe=familyProjection({...flags,noteCode:form.get('noteCode'),records:rows.map((r,i)=>({...r,selectedIds:form.getAll('choice-'+i)}))});
  if(flags.includeAnswers&&!safe.records.some(r=>r.results?.length))throw Error('공유할 상담 결과를 선택하거나 상담 결과 공유를 해제해 주세요.');
  renderFamily(f.querySelector('[data-output]'),safe,comparison);
  body={...safe,...flags,title:form.get('title'),records:safe.records.map(r=>({...r,selectedIds:r.results?.map(a=>a.id)||[]}))};
  preview(true);
  return null;
 };
}
