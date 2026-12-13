const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const types={'1':'인지기능향상','2':'운동보조','3':'기타'};
const known=value=>value!==null&&value!==undefined&&String(value).trim()!=='';
export function programType(program){return String(program.typeName||types[program.type]||program.type||'분류 미확인');}
export function programFrequency(value){
 const text=String(value??'').trim();
 if(/^(매일|일(?:간)?\s*\d+\s*회)/.test(text))return '매일';
 if(/^(매주|주(?:간)?\s*\d+\s*회)/.test(text))return '매주';
 if(/^(매월|월(?:간)?\s*\d+\s*회)/.test(text))return '매월';
 return text&&/[가-힣]/.test(text)?'기타 주기':'주기 미확인';
}
function tone(type){return type==='인지기능향상'?'cognitive':type==='운동보조'?'exercise':'other';}
const target=p=>known(p.targetCount)?`${p.targetCount}명`:'미확인';
export function programCommonInfo(programs=[]){
 const common=values=>values.length&&values.every(v=>known(v)&&v===values[0])?values[0]:null;
 return {target:common(programs.map(p=>known(p.targetCount)?String(p.targetCount):null)),duration:common(programs.map(p=>String(p.cycle??'').match(/\((\d+(?:\.\d+)?\s*시간(?:\s*\d+\s*분)?|\d+\s*분)\)/)?.[1]?.replace(/\s+/g,'')||null))};
}
export function programCards(programs=[]){
 if(!programs.length)return '<p class="hc-facility-detail-empty">공개된 프로그램이 없습니다.</p>';
 const common=programCommonInfo(programs);
 const categories=[...new Set(programs.map(programType))],count=label=>programs.filter(p=>programType(p)===label).length;
 const summary=categories.map(label=>`${label} ${count(label)}개`).join(' · ');
 const groups=['매일','매주','매월','기타 주기','주기 미확인'].map(group=>{
  const items=programs.filter(p=>programFrequency(p.cycle)===group);if(!items.length)return '';
  return `<details class="care-program-group" data-program-group ${group==='주기 미확인'?'':'open'}><summary><strong>${group}</strong><span data-program-group-count>${items.length}개</span><span class="care-program-preview">${esc(items.slice(0,2).map(p=>p.name||'이름 미확인').join(' · '))}${items.length>2?' 외':''}</span></summary><div class="hc-facility-programs">${items.map(p=>{
   const type=programType(p),frequency=programFrequency(p.cycle),cycle=frequency==='주기 미확인'?'주기 미확인':common.duration?String(p.cycle).replace(/\([^)]*\)/,'').trim():p.cycle;
   return `<article data-program-type="${esc(type)}" data-program-place="${esc(p.place||'미확인')}" data-program-tone="${tone(type)}"><div class="care-program-row-heading"><h5>${esc(p.name||'프로그램명 미확인')}</h5><span class="care-program-cycle">${esc(cycle)}</span></div><p class="care-program-row-meta"><span>${esc(type)}</span>${common.target===null?`<span>대상 ${esc(target(p))}</span>`:''}<span>${esc(p.place||'장소 미확인')}</span></p></article>`;
  }).join('')}</div></details>`;
 }).join('');
 return `<div class="care-program-visual care-program-compact"><div class="care-program-overview"><strong>총 ${programs.length}개 프로그램</strong><div class="care-program-kpis">${common.target!==null?`<span>공통 대상 ${esc(common.target)}명</span>`:''}${common.duration?`<span>회당 ${esc(common.duration)}</span>`:''}</div><div class="care-program-bars" role="img" aria-label="${esc(summary)}">${categories.map(label=>`<div class="care-program-bar-row" data-program-tone="${tone(label)}"><span>${esc(label)}</span><div class="care-program-bar-track"><i style="width:${count(label)/programs.length*100}%"></i></div><b>${count(label)}개</b></div>`).join('')}</div></div><details class="care-program-original" open><summary>프로그램 표</summary><div class="care-source-table-wrap"><table class="care-source-table"><caption>공개 프로그램 전체 ${programs.length}개</caption><thead><tr><th scope="col">종류</th><th scope="col">프로그램명</th><th scope="col">대상</th><th scope="col">주기(원문)</th><th scope="col">장소</th></tr></thead><tbody>${programs.map(p=>`<tr><td>${esc(programType(p))}</td><td>${esc(p.name||'미확인')}</td><td>${esc(target(p))}</td><td>${esc(known(p.cycle)?p.cycle:'미확인')}</td><td>${esc(p.place||'미확인')}</td></tr>`).join('')}</tbody></table></div></details><div class="care-program-groups">${groups}</div></div>`;
}
export function bindProgramFilters(root){
 if(root.dataset.programFiltersBound)return;root.dataset.programFiltersBound='true';
 root.addEventListener('click',event=>{
  const button=event.target.closest('[data-program-filter],[data-program-place-filter]');if(!button||!root.contains(button))return;
  const visual=button.closest('.care-program-visual'),selector=button.hasAttribute('data-program-filter')?'[data-program-filter]':'[data-program-place-filter]';
  visual.querySelectorAll(selector).forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
  const category=visual.querySelector('[data-program-filter][aria-pressed="true"]')?.dataset.programFilter,place=visual.querySelector('[data-program-place-filter][aria-pressed="true"]')?.dataset.programPlaceFilter;
  visual.querySelectorAll('[data-program-type]').forEach(card=>{card.hidden=Boolean((category&&card.dataset.programType!==category)||(place&&card.dataset.programPlace!==place));});
  visual.querySelectorAll('[data-program-group]').forEach(group=>{const count=group.querySelectorAll('[data-program-type]:not([hidden])').length;group.hidden=!count;group.querySelector('[data-program-group-count]').textContent=count+'개';});
 });
}
