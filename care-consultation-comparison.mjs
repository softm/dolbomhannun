import {escapeHtml as esc} from './care-photos-common.js';
import {records} from './care-workspace.mjs';
import {consultationQuestions,latestConsultation,VISIT_ITEMS,VISIT_RATINGS,VISIT_LABELS,OUTCOMES} from './care-consultation-model.mjs';
export function consultationComparisonHTML(rows,{shared=false}={}){
 const entries=rows.map(r=>({record:r,call:shared?r.latestConsultation:latestConsultation(r),visit:shared?r.visitEvaluation:r.visitDetail}));
 if(!entries.some(e=>e.call||e.visit))return '';
 const labels=new Map(entries.flatMap(({record})=>consultationQuestions(record.type).map(q=>[q.id,q.label])));
 const cell=s=>esc(s||'미확인');
 return `<section class="hc-card care-consultation-comparison" style="margin-top:16px"><h2>실제 상담·방문 비교</h2><p>기관 공개자료와 별도로 보호자가 확인한 기록입니다. 미확인은 이용 불가를 뜻하지 않습니다.</p><div style="overflow-x:auto"><table class="hc-table" style="width:100%;border-collapse:collapse"><thead><tr><th scope="col">확인 항목</th>${entries.map(e=>`<th scope="col">${esc(e.record.name)}</th>`).join('')}</tr></thead><tbody><tr><th scope="row">최근 상담일</th>${entries.map(e=>`<td>${cell(e.call?.confirmedDate)}</td>`).join('')}</tr>${[...labels].map(([id,label])=>`<tr><th scope="row">${esc(label)}</th>${entries.map(e=>{const a=e.call?.answers?.[id];return `<td>${cell(OUTCOMES[a?.outcome])}${a?.answer?`<div style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(a.answer)}</div>`:''}</td>`;}).join('')}</tr>`).join('')}<tr><th scope="row">방문 상태</th>${entries.map(e=>`<td>${cell(VISIT_LABELS[e.visit?.state])}</td>`).join('')}</tr>${Object.entries(VISIT_ITEMS).map(([id,label])=>`<tr><th scope="row">${esc(label)}</th>${entries.map(e=>`<td>${cell(VISIT_RATINGS[e.visit?.items?.[id]?.rating])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
}
export function privateConsultationComparison(type,rows){const local=records();return consultationComparisonHTML(rows.map(row=>local.find(r=>r.type===type&&r.institutionId===String(row.i))||{type,institutionId:String(row.i),name:row.n}));}
export function mountPrivateConsultationComparison(host,type,rows){if(!host?.isConnected)return;host.querySelector('.care-consultation-comparison')?.remove();host.insertAdjacentHTML('beforeend',privateConsultationComparison(type,rows));}
