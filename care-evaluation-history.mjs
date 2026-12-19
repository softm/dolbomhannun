const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hints={facility:['입소시설','공동생활가정','노인요양시설'],daycare:['주야간보호'],'home-care':['방문요양'],'home-nursing':['방문간호'],'home-bath':['방문목욕'],'short-stay':['단기보호'],'welfare-equipment':['복지용구'],dementia:['입소시설','공동생활가정','주야간보호']};
const valid=n=>n!==null&&n!==undefined&&n!==''&&n!==false&&Number.isFinite(Number(n))&&Number(n)>=0&&Number(n)<=100;
export function evaluationsFor(row,type,history=[]){
 const normalize=s=>String(s||'').replace(/[\s·ㆍ.]/g,'');
 const services=[row.et,...(hints[type]||[])].filter(Boolean).map(normalize);
 const matched=history.filter(item=>services.some(service=>normalize(item.service).includes(service)));
 const items=matched.length?matched:row.ev?[row.ev]:[];
 return [...items].sort((a,b)=>Number(b.year||String(b.evaluation).match(/\d{4}/)?.[0]||0)-Number(a.year||String(a.evaluation).match(/\d{4}/)?.[0]||0));
}
export function evaluationHtml(item={}){
 const revised=item.criteriaVersion==='2025'||['operation2025','respect2025','service2025','result2025'].some(key=>valid(item[key]));
 const domains=revised?[['기관운영',item.operation2025],['수급자 존중',item.respect2025],['서비스 제공',item.service2025],['서비스 결과',item.result2025]]:[['기관운영',item.operation],['환경·안전',item.safety],['수급자 권리보장',item.rights],['급여제공과정',item.process],['급여제공결과',item.result]];
 return `<div class="care-eval-summary"><div><span>평가등급</span><strong>${/^[A-E]$/.test(item.grade)?esc(item.grade)+'등급':'미확인'}</strong></div><div><span>총점</span><strong>${valid(item.score)?Number(item.score).toFixed(1)+'점':'미확인'}</strong></div><div><span>평가일</span><strong>${esc(item.date||'미확인')}</strong></div></div><div class="care-eval-bars">${domains.map(([label,value])=>`<div><span>${label}</span><span class="care-eval-track" ${valid(value)?`role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Number(value)}"`:''}><i style="width:${valid(value)?Number(value):0}%"></i></span><b>${valid(value)?Number(value)+'점':'미공개'}</b></div>`).join('')}</div><p class="care-eval-note">영역별 100점 만점${revised?' · 2025년 개편 기준 (4개 영역)':' · 5개 영역 기준'} · 평가 기준이 다른 연도는 직접 비교에 주의해 주세요.</p>`;
}
export function mountEvaluation(host,row,type,history=[],onChange){
 const evaluations=evaluationsFor(row,type,history),fallback={grade:row.g,score:row.es,date:row.ed,year:row.ey};
 const items=evaluations.filter(item=>['operation','safety','rights','process','result','operation2025','respect2025','service2025','result2025'].some(key=>valid(item[key])));
 host.classList.add('care-evaluation-history');host.removeAttribute('aria-busy');
 host.hidden=!items.length;
 if(!items.length){host.replaceChildren();onChange?.(evaluations[0]||fallback);return;}
 host.innerHTML=`<header><h3>영역별 평가</h3>${items.length?`<label><select aria-label="평가연도 선택">${items.map((item,i)=>`<option value="${i}">${esc([item.evaluation||item.year&&item.year+'년 평가',item.service].filter(Boolean).join(' · ')||'평가연도 미확인')}</option>`).join('')}</select></label>`:''}</header><div data-evaluation-detail></div>`;
 const apply=index=>{const item=items[index]||fallback;host.querySelector('[data-evaluation-detail]').innerHTML=evaluationHtml(item);onChange?.(item);};
 host.querySelector('select')?.addEventListener('change',e=>apply(Number(e.target.value)));apply(0);
}
