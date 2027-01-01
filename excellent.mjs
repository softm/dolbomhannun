import {attachFilterShell} from './required-filter-0.4.64.js';
import {openLinkActions} from './shared/link-actions.mjs';
import './care-shell.mjs';
import { basketIds, setBasket } from './care-workspace.mjs';
import { institutionCover } from './institution-content.js';
import { sortDetailPhotos } from './care-detail-content.mjs';

const $ = id => document.getElementById(id==='region'?'province':id);
const [normal,saved,match]=document.querySelectorAll('#hcPrimaryNav a');
normal.id='normalList';
saved.id='savedLink';
match.classList.add('care-match-start');
const params = new URLSearchParams(location.search);
let onlyExcellent=ExcellentScope.enabled(params,true);
const extra=new Set((params.get('grades')||'').split(',').filter(v=>ExcellentScope.historyModes.includes(v)));
const scores=new Set((params.get('scores')||'').split(',').filter(Boolean));
const confidence=new Set((params.get('conf')||'').split(',').filter(Boolean));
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
  const {id,type,services}=host.closest('.row').dataset;
  try {
    const cover=await institutionCover(id,type).catch(()=>null);
    if(!host.isConnected)return;
    const photo=cover || sortDetailPhotos((await NhisStaticData.photos(id,services)).photos||[])[0];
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
  $('savedLink').setAttribute('aria-label','담은기관 '+total+'곳');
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
  item.dataset.services=r.t;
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
let careNaverSdkPromise=null;
function ensureCareNaverSdk(){
 if(window.naver?.maps?.Service)return Promise.resolve();
 if(careNaverSdkPromise)return careNaverSdkPromise;
 careNaverSdkPromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.async=true;
  let poll;
  const fail=()=>{clearTimeout(poll);script.remove();reject(new Error('위치의 지역명을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'))};
  /** SOFTM-MAP-START START 날짜:20261129 : 느린 모바일 연결에서 지도 본체를 받는 시간과 주소 검색 모듈 준비 시간을 따로 보장 */
  let deadline=Date.now()+30000;
  script.onload=()=>{deadline=Date.now()+20000;};
  const ready=()=>{if(window.naver?.maps?.Service){resolve();return;}if(Date.now()>=deadline){fail();return;}poll=setTimeout(ready,100)};
  /** SOFTM-MAP-START END */
  script.src='https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=etfcybk8vf&submodules=geocoder';
  script.onerror=fail;document.head.appendChild(script);ready();
 }).catch(error=>{careNaverSdkPromise=null;throw error});
 return careNaverSdkPromise;
}

const historyButton=b=>ExcellentScope.historyModes.includes(b.dataset.value);
const filterButtons=[...document.querySelectorAll('#filterLines [data-filter]')];
const gradeButtons=filterButtons.filter(b=>b.dataset.filter==='grade'&&!historyButton(b));
const grades=new Set((params.get('grades')||'').split(',').filter(g=>gradeButtons.some(b=>b.dataset.value===g)&&g!=='all'));
const toggle=document.querySelector('.care-mobile-filter-toggle');
let advanced, vacant;
function syncFilters(){
  for(const b of filterButtons){
    const values=b.dataset.filter==='score'?scores:b.dataset.filter==='confidence'?confidence:grades;
    const history=historyButton(b);
    b.hidden=history&&!onlyExcellent;
    const active=history?(extra.has(b.dataset.value)||mode===b.dataset.value):
      b.dataset.value==='all'?!values.size&&(values!==grades||!onlyExcellent||(!extra.size&&mode==='all')):values.has(b.dataset.value);
    b.classList.toggle('active',active);
    b.setAttribute('aria-pressed',String(active));
  }
  const state=advanced?.state()||{};
  const count=(onlyExcellent?new Set([...extra,...(mode==="all"?[]:[mode])]).size:0)+scores.size+confidence.size+grades.size+[state.address,state.owner,state.facility,...(state.features||[])].filter(Boolean).length;
  toggle.dataset.filterCount=count;
  toggle.querySelector('b').textContent=count||'';
  $('applied').replaceChildren(...gradeButtons.filter(b=>grades.has(b.dataset.value)).map(b=>{
    const chip=text('button',b.textContent+' ×');
    chip.type='button';
    chip.onclick=()=>b.click();
    return chip;
  }));
  for(const [values,label] of [[extra,'평가 이력'],[scores,'평가점수'],[confidence,'평가 신뢰도']]){
    if(!values.size)continue;
    const chip=text('button',label+' ×');
    chip.type='button';
    chip.onclick=()=>{values.clear();search()};
    $('applied').append(chip);
  }
}
for(const b of filterButtons)b.onclick=()=>{
  const g=b.dataset.value;
  const values=b.dataset.filter==='score'?scores:b.dataset.filter==='confidence'?confidence:historyButton(b)?extra:grades;
  if(g==='all'){
    values.clear();
    if(values===grades){mode='all';extra.clear()}
  }else if(historyButton(b)&&mode===g){mode='all';extra.delete(g)}
  else if(values.has(g))values.delete(g);
  else values.add(g);
  if($('detailFilters').open)syncFilters();else search();
};
const dialog=$('detailFilters');
attachFilterShell({panel:dialog,triggers:[toggle],header:dialog.querySelector('header'),
 footer:dialog.querySelector('footer'),submit:$('applyFilters')});
const groups=[grades,extra,scores,confidence];
const stage=detail=>$('advancedSearch').dispatchEvent(new CustomEvent('care-filter-stage',{detail}));
let snapshot;
function cancelFilter(){
 if(!snapshot)return;
 stage('cancel');mode=snapshot.mode;
 groups.forEach((set,i)=>{set.clear();for(const v of snapshot.groups[i])set.add(v)});
 snapshot=null;syncFilters();
}
dialog.addEventListener('close',()=>{if(!dialog.open)cancelFilter()});
dialog.addEventListener('cancel',cancelFilter);
toggle.onclick=()=>{
  if(dialog.open)return;
  cancelFilter();
  snapshot={mode,groups:groups.map(set=>[...set])};stage('open');
  const panel=$('advancedSearch').querySelector('details');
  if(panel)panel.open=false;
  dialog.showModal();
  dialog.querySelector('.filter-body').scrollTop=0;
};
$('closeFilters').onclick=()=>{cancelFilter();dialog.close()};
$('applyFilters').onclick=()=>{stage('apply');snapshot=null;dialog.close();search()};
$('resetFilters').onclick=()=>{groups.forEach(set=>set.clear());mode='all';stage('reset');syncFilters()};
async function setVacancy(checked){
  const input=$('vacancyOnly');
  input.disabled=true;
  try{
    if(checked&&!vacant){
      const data=await NhisStaticData.vacancies();
      if(data?.schemaVersion!==1||!data.vacant)throw Error();
      vacant=data.vacant;
    }
  }catch{
    input.checked=false;
    $('hcStatus').textContent='남은자리 자료를 불러오지 못했습니다.';
  }finally{input.disabled=false}
  search();
}
function syncUrl(){
  const url=new URL(location.href);
  url.search='';
  for(const key of ['region','city','type','q'])if($(key).value.trim())url.searchParams.set(key,$(key).value.trim());
  if(!onlyExcellent)url.searchParams.set('onlyExcellent','0');
  if(mode!=='all')url.searchParams.set('mode',mode);
  if($('sort').value!=='name')url.searchParams.set('sort',$('sort').value);
  url.searchParams.set('listView',CareListView.getView());
  advanced?.write(url.searchParams);
  if(grades.size||extra.size)url.searchParams.set('grades',[...grades,...extra].join(','));
  if(scores.size)url.searchParams.set('scores',[...scores].join(','));
  if(confidence.size)url.searchParams.set('conf',[...confidence].join(','));
  if($('vacancyOnly').checked)url.searchParams.set('vacancy','1');
  window.history.replaceState(window.history.state,'',url);
  const browse=new URLSearchParams({type:$('type').value||'daycare'});
  if(province())browse.set('p',province());
  if($('city').value)browse.set('c',$('city').value);
  if($('q').value.trim())browse.set('q',$('q').value.trim());
  advanced?.write(browse);
  if($('vacancyOnly').checked)browse.set('vacancy','1');
  if(mode!=='all'||grades.size)browse.set('grades',[...grades,...(mode==='all'?[]:[mode])].join(','));
  match.href='care-analysis.html?type='+browse.get('type');
  document.querySelector('.care-photo-map-entry').href='care-photos.html?type='+browse.get('type')+'&scope=all';
  $('mapLink').href='./?'+ExcellentScope.toMap(url.searchParams,province());
  $('normalList').href='./?'+browse+'&mode=list&listView='+CareListView.getView();
}
function search() {
  document.querySelector('.award-title h1').textContent=onlyExcellent?'장기우수기관 찾기':'기관찾기';
  document.querySelector('.chips').hidden=!onlyExcellent;
  document.querySelector('.award-title a').hidden=!onlyExcellent;
  for(const b of modes)b.setAttribute('aria-pressed',String(b.dataset.mode==='all'?mode==='all'&&!extra.size:b.dataset.mode===mode||extra.has(b.dataset.mode)));
  syncFilters();
  if(!ready)return;
  syncUrl();
  window.scrollTo(0,0);
  $('copied').textContent='';
  const p=province(),c=$('city').value,t=$('type').value,q=$('q').value.trim().toLowerCase().split(/\s+/);
  const filters=new Set(onlyExcellent?[...extra,...(mode==='all'?[]:[mode])]:[]);
  result=rows.filter(r=>(!onlyExcellent||ExcellentScope.eligible(r))&&(!p||r.p===p)&&(!c||r.c===c)&&(!t||r.type===t)&&
    (!grades.size||grades.has(r.g||(r.d>='2023-06-10'?'new':'unknown')))&&
    (!scores.size||scores.has(!Number.isFinite(r.es)?'unknown':r.es>=90?'high':r.es>=80?'mid':r.es>=70?'low':'lowest'))&&
    (!confidence.size||confidence.has(r.g?'high':r.d>='2023-06-10'?'medium':'low'))&&(!advanced||advanced.matches(r))&&
    (!$('vacancyOnly').checked||Number(vacant?.[r.i+':'+String(r.t||'').split(',')[0].toUpperCase()])>0)&&
    CareFiveA.matches(r,filters,r.g)&&q.every(word=>r.search.includes(word)));
  const order=orders[$('sort').value];
  result.sort((a,b)=>order(b)-order(a));
  const total=new Set(result.map(r=>r.i)).size;
  $('count').textContent=[c||p||'전국',total.toLocaleString('ko-KR')+'개 기관','급여 '+result.length.toLocaleString('ko-KR')+'건'].join(' · ');
  $('hint').textContent=total?'':'일치하는 기관이 없습니다. 지역이나 평가 조건을 바꿔 보세요.';
  limit=24;
  display();
  $('applyFilters').textContent='조회';
  return {count:total,scope:c||p||'전국',mapReady:false,markerCount:0};
}
CareListView.mount();
$('careListViewToolbar').addEventListener('click',()=>{syncUrl();$('copied').textContent=''});
select('sort',params.get('sort'));
if(!$('sort').value)$('sort').value='name';
$('sort').onchange=search;
select('region',params.get('region')||[...$('region').options].find(o=>o.text===params.get('p'))?.value);
select('type',params.get('type'));
$('q').value=(params.get('q')||'').slice(0,80);
window.updateCities=()=>cities();
let pendingMap=params.get('view')==='map';
function enterMap(){
  if(!ready){pendingMap=true;return}
  syncUrl();
  if(pendingMap)location.replace($('mapLink').href);
  else location.assign($('mapLink').href);
}
CareListMode.mount({change:enterMap});
CareCategoryPicker.mount({type:$('type').value||'all',listTypes:types.map(t=>t.value),getMap:()=>null});
CareVoiceSearch.mount({input:$('q'),search:()=>search()});
CareListLocation.mount({
  enabled:()=>ready,signature:()=>location.href,
  describe:async point=>{await ensureCareNaverSdk();return NaverGeocoder.reverseGeocode(point.lat,point.lng)},
  apply:async address=>{
    const region=CareListLocation.resolveRegion(address,rows,MapViewportSearch.regionKey,NATIONAL_REGION_BOUNDS.regions);
    const opt=[...$('region').options].find(o=>o.text===region.province);
    if(!opt)throw Error('현재 위치의 시도를 확인하지 못했습니다.');
    $('region').value=opt.value;
    cities();
    if(![...$('city').options].some(o=>o.value===region.city))$('city').add(new Option(region.city,region.city));
    $('city').value=region.city;
    $('q').value='';
    return search();
  }
}).sync();
$('vacancyTools').hidden=!['','facility','daycare','short-stay'].includes($('type').value);
$('vacancyOnly').checked=!$('vacancyTools').hidden&&params.get('vacancy')==='1';
$('vacancyOnly').onchange=e=>setVacancy(e.target.checked);
ExcellentScope.mountToggle(document.querySelector('.award-title'),onlyExcellent,checked=>{
  onlyExcellent=checked;
  search();
});
$('region').onchange=()=>{cities();search()};
$('city').onchange=$('type').onchange=$('q').oninput=search;
$('filters').onsubmit=e=>{e.preventDefault();search()};
$('filters').onreset=e=>{
  e.preventDefault();
  $('detailFilters').close();
  grades.clear();extra.clear();scores.clear();confidence.clear();
  $('vacancyOnly').checked=false;
  $('advancedSearch').querySelector('.advanced-reset')?.click();
  for(const key of ['q','region'])$(key).value='';
  $('sort').value='name';mode='all';cities();search();
};
for(const b of modes)b.onclick=()=>{extra.clear();mode=b.dataset.mode;search()};
$('more').onclick=()=>{const start=limit;limit+=24;display(start)};
$('copy').onclick=async()=>{
  syncUrl();
  openLinkActions(document,{title:'돌봄한눈 · 장기우수기관 목록',url:location.href,onResult:(_,message)=>{$('copied').textContent=message}});
};
search();
try {
  await CareData.manifest();
  const batches=await Promise.allSettled(types.map(async({value:type})=>
    (await CareData.category(type))
      .map(r=>({...r,type,search:[r.n,r.i,r.a,r.p,r.c].join(' ').toLowerCase()}))));
  const missing=types.filter((_,i)=>batches[i].status==='rejected');
  if(missing.length===types.length)throw Error();
  if(missing.length){
    $('notice').hidden=false;
    $('notice').textContent=missing.map(o=>o.text).join(', ')+' 자료가 빠진 결과입니다. 새로고침해 주세요.';
  }
  rows=batches.flatMap(b=>b.value||[]).sort((a,b)=>a.n.localeCompare(b.n,'ko')||a.i.localeCompare(b.i));
  cities(params.get('city'));
  const type=$('type').value;
  [advanced]=await Promise.all([
    CareAdvancedSearch.mount({host:$('advancedSearch'),type:type||'all',rows:rows.filter(r=>!type||r.type===type),
      region:()=>({province:province(),city:$('city').value}),onChange:()=>search(),resultTarget:$('list')}),
    setVacancy($('vacancyOnly').checked)
  ]);
  if(Object.hasOwn(orders,params.get('sort')))select('sort',params.get('sort'));
  ready=true;
  search();
  if(pendingMap)enterMap();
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
