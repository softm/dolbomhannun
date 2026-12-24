const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const modes = [...document.querySelectorAll('[data-mode]')];
const types = [...$('type').options].slice(1);
const title = new Map(types.map(o=>[o.value,o.text]));
const modeNames = modes.map(b=>b.dataset.mode);
let mode = modeNames.includes(params.get('mode')) ? params.get('mode') : 'all';
let rows = [], result = [], limit = 24, ready = false;
const text = (tag,value) => {
  const el = document.createElement(tag);
  el.textContent = value;
  return el;
};
function select(id,value) {
  $(id).value = [...$(id).options].some(o=>o.value===value) ? value : '';
}
const province = () => $('region').value ? $('region').selectedOptions[0].text : '';
function cities(chosen='') {
  const p=province();
  $('city').replaceChildren(new Option('전체 시군구',''));
  $('city').disabled=!p;
  if (p) {
    const names=new Set(rows.filter(r=>r.p===p).map(r=>r.c).filter(Boolean));
    for(const city of [...names].sort((a,b)=>a.localeCompare(b,'ko'))) $('city').add(new Option(city,city));
    select('city',chosen);
  }
}
function card(r) {
  const item=document.createElement('article');
  const meta=text('div',title.get(r.type)+' · '+[r.p,r.c].filter(Boolean).join(' '));
  item.append(meta);
  const link=text('a',r.n+' ↗');
  link.href='care-facility.html?'+new URLSearchParams({type:r.type,id:r.i});
  const heading=document.createElement('h3');
  heading.append(link);
  item.append(heading,text('p',r.a||'주소 미확인'));
  const evidence=document.createElement('footer');
  // Only the shared, validated badge markup is treated as HTML.
  evidence.innerHTML=CareFiveA.cumulativeBadge(r,false,true)+CareFiveA.streakBadge(r,false);
  evidence.append(text('div','최근 공개 평가 '+(r.ey?r.ey+'년 ':'')+(r.g?r.g+'등급':'미확인')));
  if(CareFiveA.count(r)) evidence.append(text('p','누적 A 연도 '+r.nhisAYears.join(', ')));
  if(CareFiveA.streak(r)) evidence.append(text('p','연속 A 회차 '+r.regularAYears.join(', ')));
  item.append(evidence);
  return item;
}
function display(start=0) {
  if(!start) $('results').replaceChildren();
  $('results').append(...result.slice(start,limit).map(card));
  $('more').hidden=limit>=result.length;
  $('more').textContent='더 보기 ('+Math.min(limit,result.length)+' / '+result.length+')';
}
function search() {
  for(const b of modes)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  if(!ready)return;
  const url=new URL(location.href);
  url.search='';
  for(const key of ['region','city','type','q'])if($(key).value.trim())url.searchParams.set(key,$(key).value.trim());
  if(mode!=='all')url.searchParams.set('mode',mode);
  history.replaceState(null,'',url);
  $('copied').textContent='';
  const p=province(),c=$('city').value,t=$('type').value,q=$('q').value.trim().toLowerCase().split(/\s+/);
  const filters=new Set(mode==='all'?[]:[mode]);
  result=rows.filter(r=>(!p||r.p===p)&&(!c||r.c===c)&&(!t||r.type===t)&&
    CareFiveA.matches(r,filters,r.g)&&q.every(word=>r.search.includes(word)));
  const total=new Set(result.map(r=>r.i)).size;
  $('count').textContent=[c||p||'전국',total.toLocaleString('ko-KR')+'개 기관','급여 '+result.length.toLocaleString('ko-KR')+'건'].join(' · ');
  $('hint').textContent=total?'기관명을 누르면 상세정보가 열립니다. 같은 기관도 급여에 따라 평가가 다를 수 있습니다.':'일치하는 이력이 없습니다. 지역이나 평가 조건을 바꿔 보세요.';
  limit=24;
  display();
}
select('region',params.get('region'));
select('type',params.get('type'));
$('q').value=(params.get('q')||'').slice(0,80);
$('region').onchange=()=>{cities();search()};
$('city').onchange=$('type').onchange=$('q').oninput=search;
$('filters').onsubmit=e=>{e.preventDefault();search()};
$('filters').onreset=e=>{
  e.preventDefault();
  for(const key of ['q','region','type'])$(key).value='';
  mode='all';cities();search();
};
for(const b of modes)b.onclick=()=>{mode=b.dataset.mode;search()};
$('more').onclick=()=>{const start=limit;limit+=24;display(start)};
$('copy').onclick=async()=>{
  try {await navigator.clipboard.writeText(location.href);$('copied').textContent='링크를 복사했습니다.'}
  catch {prompt('검색 주소를 복사하세요.',location.href)}
};
search();
try {
  await CareData.manifest();
  const batches=await Promise.allSettled(types.map(async({value:type})=>
    (await CareData.category(type)).filter(r=>CareFiveA.count(r)||CareFiveA.streak(r))
      .map(r=>({...r,type,search:[r.n,r.a,r.p,r.c].join(' ').toLowerCase()}))));
  const missing=types.filter((_,i)=>batches[i].status==='rejected');
  if(missing.length===types.length)throw Error();
  if(missing.length){
    $('notice').hidden=false;
    $('notice').textContent=missing.map(o=>o.text).join(', ')+' 자료가 빠진 결과입니다. 새로고침해 주세요.';
  }
  rows=batches.flatMap(b=>b.value||[]).sort((a,b)=>a.n.localeCompare(b.n,'ko')||a.i.localeCompare(b.i));
  ready=true;cities(params.get('city'));search();
} catch {
  $('count').textContent='기관 자료를 불러오지 못했습니다.';
  $('hint').textContent='잠시 후 새로고침해 주세요. 아래 시도별 현황은 계속 확인할 수 있습니다.';
}
