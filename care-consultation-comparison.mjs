import {escapeHtml as esc} from './care-photos-common.js';
import {records} from './care-workspace.mjs';
import {consultationQuestions,applicableQuestions,latestConsultation,visitItemsFor,VISIT_RATINGS,VISIT_LABELS,CALL_OUTCOMES as OUTCOMES,formatConsultationAnswer,isAnswered} from './care-consultation-model.mjs';
export function consultationComparisonHTML(rows,{shared=false}={}){
 const entries=rows.map(r=>({record:r,call:shared?r.latestConsultation:latestConsultation(r),visit:shared?r.visitEvaluation:r.visitDetail}));
 if(!entries.some(e=>e.call||e.visit))return '';
 // Only align genuinely identical IDs and labels. Non-applicable services never look like missing answers.
 const key=q=>q.id+'|'+q.label;
 const entryQuestions=e=>consultationQuestions(e.record.type).filter(q=>applicableQuestions(e.record.type,e.call?.answers).some(a=>a.id===q.id)||isAnswered(e.call?.answers?.[q.id]));
 const labels=new Map(entries.flatMap(e=>entryQuestions(e).filter(q=>q.core||isAnswered(e.call?.answers?.[q.id])).map(q=>[key(q),q])));
 const visitLabels=[...new Map(entries.flatMap(e=>Object.entries(visitItemsFor(e.record.type)).map(([id,label])=>[id+'|'+label,[id,label]]))).values()];
 const cell=s=>esc(s||'미확인');
 return `<section class="hc-card care-consultation-comparison" style="margin-top:16px"><h2>실제 상담·방문 비교</h2><p>보호자가 확인한 기록입니다. 미확인은 이용 불가를 뜻하지 않습니다. 비용은 같은 기준과 포함 항목에서만 비교하세요.</p><div style="overflow-x:auto"><table class="hc-table" style="width:100%;border-collapse:collapse"><thead><tr><th scope="col">확인 항목</th>${entries.map(e=>`<th scope="col">${esc(e.record.name)}</th>`).join('')}</tr></thead><tbody><tr><th scope="row">최근 상담일</th>${entries.map(e=>`<td>${cell(e.call?.confirmedDate)}</td>`).join('')}</tr>${[...labels].map(([k,q])=>`<tr><th scope="row">${esc(q.label)}</th>${entries.map(e=>{if(!entryQuestions(e).some(a=>key(a)===k))return '<td>미해당</td>';const a=e.call?.answers?.[q.id],answer=formatConsultationAnswer(q,a);return `<td>${cell(a?.outcome==='unknown'&&isAnswered(a)?'답변 기록':OUTCOMES[a?.outcome])}${answer?`<div style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(answer)}</div>`:''}</td>`;}).join('')}</tr>`).join('')}<tr><th scope="row">방문 상태</th>${entries.map(e=>`<td>${cell(VISIT_LABELS[e.visit?.state])}</td>`).join('')}</tr>${[...visitLabels].map(([id,label])=>`<tr><th scope="row">${esc(label)}</th>${entries.map(e=>`<td>${visitItemsFor(e.record.type)[id]===label?cell(VISIT_RATINGS[e.visit?.items?.[id]?.rating]):'미해당'}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
}
export function privateConsultationComparison(type,rows){const local=records();return consultationComparisonHTML(rows.map(row=>local.find(r=>r.type===type&&r.institutionId===String(row.i))||{type,institutionId:String(row.i),name:row.n}));}
export function mountPrivateConsultationComparison(host,type,rows){if(!host?.isConnected)return;host.querySelector('.care-consultation-comparison')?.remove();host.insertAdjacentHTML('beforeend',privateConsultationComparison(type,rows));}
