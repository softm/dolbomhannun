import './care-shell.mjs';
import { basketIds, setBasket } from './care-workspace.mjs';
import { institutionCover } from './institution-content.js';
import { sortDetailPhotos } from './care-detail-content.mjs';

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
const preview = new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
    if(!isIntersecting) continue;
    preview.unobserve(target);
    void loadPhoto(target);
  }
},{rootMargin:'120px'});

async function loadPhoto(host){
  const {id,type}=host.closest('.row').dataset;
  try {
    const cover=await institutionCover(id,type).catch(()=>null);
    if(!host.isConnected)return;
    const photo=cover || sortDetailPhotos((await NhisStaticData.photos(id)).photos||[])[0];
    if(!photo){host.textContent='등록사진 없음';return;}
    const url=new URL(photo.thumbnailUrl||photo.url);
    if(url.protocol!=='https:')throw Error();
    const img=new Image();
    img.alt=photo.title||photo.alt||'기관 대표사진';
    img.loading='lazy';
    img.onerror=()=>{host.textContent='사진 정보 없음'};
    img.src=url.href;
    host.replaceChildren(img);
  }catch{host.textContent='사진 정보 없음'}
}

function syncSaved(){
  let saved;
  try{saved=new Map(types.map(({value})=>[value,new Set(basketIds(value))]));}
  catch{$('hcStatus').textContent='브라우저 저장소를 사용할 수 없습니다.';return;}
  for(const card of $('list').children){
    const {type,id}=card.dataset;
    const active=saved.get(type).has(id);
    const button=card.querySelector('.care-basket-button');
    button.setAttribute('aria-pressed',String(active));
    button.textContent=active?'✓':'+';
    button.title=active?'담기 해제':'담기';
    button.setAttribute('aria-label',card.querySelector('h3 a').textContent+' '+title.get(type)+' '+button.title);
  }
  const total=[...saved.values()].reduce((sum,s)=>sum+s.size,0);
  $('savedLink').textContent='담은기관'+(total?' '+total:'');
  const type=[$('type').value,...saved.keys()].find(t=>saved.get(t)?.size);
  $('savedLink').href='care-saved.html?mode=list'+(type?'&type='+type:'');
}
window.addEventListener('care:records-loaded',syncSaved);
window.addEventListener('pageshow',syncSaved);
window.addEventListener('care:session',syncSaved);

function card(r,rank){
  const item=document.createElement('article');
  item.className='row care-list-photo-card';
  item.dataset.id=r.i;
  item.dataset.type=r.type;
  const photo=text('span','사진 확인 중');
  photo.className='care-result-photo';
  const heading=document.createElement('div');
  heading.className='care-result-heading';
  const number=text('span',rank);
  number.className='care-result-rank';
  const name=document.createElement('h3');
  const link=text('a',r.n);
  link.href='care-facility.html?'+new URLSearchParams({type:r.type,id:r.i});
  const history=document.createElement('div');
  history.className='awards';
  history.innerHTML=CareFiveA.cumulativeBadge(r,false,true)+CareFiveA.streakBadge(r,false);
  history.prepend(text('small',title.get(r.type)));
  name.append(history,link);
  const dates=[];
  if(CareFiveA.count(r))dates.push('누적 '+r.nhisAYears.join('·'));
  if(CareFiveA.streak(r))dates.push('연속 '+r.regularAYears.join('·'));
  const years=text('small',dates.join(' / '));
  years.className='rounds';
  name.append(years);
  heading.append(number,name);
  const address=text('p',r.a||'주소 확인 필요');
  address.className='stitch-card-address';
  const evidence=document.createElement('div');
  evidence.className='care-list-evidence';
  evidence.innerHTML=CareDecisionSummary.renderList(r,r.type,{cost:CareCostPreview.build(r.type,r)});
  const save=text('button','+');
  save.className='care-basket-button';
  save.type='button';
  save.onclick=()=>{
    try{
      const ids=new Set(basketIds(r.type));
      if(!ids.delete(r.i))ids.add(r.i);
      setBasket(r.type,[...ids]);
      syncSaved();
      if(ids.has(r.i))$('savedLink').href='care-saved.html?mode=list&type='+r.type;
    }
    catch{$('hcStatus').textContent='저장 공간을 확인한 후 다시 시도해 주세요.'}
  };
  item.append(photo,heading,address,evidence,save);
  // The shared desktop table's distance slot shows the latest regular A run here.
  const metric=text('span',CareFiveA.streak(r)?CareFiveA.streak(r)+'회':'—');
  metric.className='care-list-distance';
  metric.setAttribute('aria-label','연속 A '+metric.textContent);
  const area=text('span',[r.p,r.c].join(' '));
  area.className='care-list-region';
  item.append(area,metric);
  item.onclick=e=>{
    if(e.target.closest('a,button,summary,details,input,label')||window.getSelection()?.toString())return;
    link.click();
  };
  preview.observe(photo);
  return item;
}
function display(start=0) {
  if(!start){
    preview.disconnect();
    $('list').replaceChildren();
  }
  $('list').append(...result.slice(start,limit).map((r,i)=>card(r,start+i+1)));
  syncSaved();
  $('more').hidden=limit>=result.length;
  $('more').textContent='더 보기 ('+Math.min(limit,result.length)+' / '+result.length+')';
}
const orders={
  name:()=>0,
  score:r=>Number(r.es??-1),
  streak:CareFiveA.streak,
  years:CareFiveA.count
};
function syncUrl(){
  const url=new URL(location.href);
  url.search='';
  for(const key of ['region','city','type','q'])if($(key).value.trim())url.searchParams.set(key,$(key).value.trim());
  if(mode!=='all')url.searchParams.set('mode',mode);
  if($('sort').value!=='name')url.searchParams.set('sort',$('sort').value);
  url.searchParams.set('listView',CareListView.getView());
  window.history.replaceState(window.history.state,'',url);
  const browse=new URLSearchParams({type:$('type').value||'daycare'});
  if(province())browse.set('p',province());
  if($('city').value)browse.set('c',$('city').value);
  if($('q').value.trim())browse.set('q',$('q').value.trim());
  if(mode!=='all')browse.set('grades',mode);
  $('mapLink').href='./?'+browse+'&mode=map';
  $('normalList').href='./?'+browse+'&mode=list&listView='+CareListView.getView();
}
function search() {
  for(const b of modes)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  if(!ready)return;
  syncUrl();
  window.scrollTo(0,0);
  $('copied').textContent='';
  const p=province(),c=$('city').value,t=$('type').value,q=$('q').value.trim().toLowerCase().split(/\s+/);
  const filters=new Set(mode==='all'?[]:[mode]);
  result=rows.filter(r=>(!p||r.p===p)&&(!c||r.c===c)&&(!t||r.type===t)&&
    CareFiveA.matches(r,filters,r.g)&&q.every(word=>r.search.includes(word)));
  const order=orders[$('sort').value];
  result.sort((a,b)=>order(b)-order(a));
  const total=new Set(result.map(r=>r.i)).size;
  $('count').textContent=[c||p||'전국',total.toLocaleString('ko-KR')+'개 기관','급여 '+result.length.toLocaleString('ko-KR')+'건'].join(' · ');
  $('hint').textContent=total?'기관명을 누르면 상세정보가 열립니다. 같은 기관도 급여에 따라 평가가 다를 수 있습니다.':'일치하는 이력이 없습니다. 지역이나 평가 조건을 바꿔 보세요.';
  limit=24;
  display();
}
CareListView.mount();
$('careListViewToolbar').addEventListener('click',()=>{syncUrl();$('copied').textContent=''});
select('sort',params.get('sort'));
if(!$('sort').value)$('sort').value='name';
$('sort').onchange=search;
select('region',params.get('region'));
select('type',params.get('type'));
$('q').value=(params.get('q')||'').slice(0,80);
$('region').onchange=()=>{cities();search()};
$('city').onchange=$('type').onchange=$('q').oninput=search;
$('filters').onsubmit=e=>{e.preventDefault();search()};
$('filters').onreset=e=>{
  e.preventDefault();
  for(const key of ['q','region','type'])$(key).value='';
  $('sort').value='name';mode='all';cities();search();
};
for(const b of modes)b.onclick=()=>{mode=b.dataset.mode;search()};
$('more').onclick=()=>{const start=limit;limit+=24;display(start)};
$('copy').onclick=async()=>{
  syncUrl();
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
  const back=history.state?.excellent;
  if(back&&back.url===location.href){
    if(back.limit>limit){const start=limit;limit=Math.min(back.limit,result.length);display(start);}
    requestAnimationFrame(()=>window.scrollTo(0,back.top));
  }
  window.addEventListener('pagehide',()=>{
    history.replaceState({...history.state,excellent:{url:location.href,top:scrollY,limit}},'',location.href);
  });
} catch {
  $('count').textContent='기관 자료를 불러오지 못했습니다.';
  $('hint').textContent='잠시 후 새로고침해 주세요. 아래 시도별 현황은 계속 확인할 수 있습니다.';
}
