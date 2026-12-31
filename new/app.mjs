import {matchDialog} from '../care-match-dialog.js'
import {mountCareAccountMenu} from '../care-account-menu.mjs'
import {openConsultation} from '../care-consultation-request.mjs?v=20261228-scroll'
import {mountSavedImport,collectionStorage} from './saved.mjs?v=20261231'
import {mountEntityResults,renderComparisonTable,mapIcon,navigationLinks,mountMapListHeader,distance,
  mountHannunFilter,mountSearchTools,createPlaceSearch,createMapShareUrl,readMapShareUrl,
  readSearchArea,writeSearchArea,readCollectionShareUrl,openMapReport,mountVisitPlanner} from './map-0.4.68.mjs'
import {importSearch,filterFields,readFilters,advancedState,matchesCare,types,label,hospital,residential,canCompareStaff} from './profile.mjs?v=20261231'
import {command,showTool,sendLink,shareRows,detailTools,comparisonFields,excel} from './tools.mjs?v=20261231-scope1'
import {type,code,key,describe,indexedPlaces,readCovers,readDetails} from './model.mjs?v=20261231-scope1'
import {mountLocations} from './locations.mjs?v=20261231-map1'

// A previously installed root worker may fall back to the old home page on offline navigation.
// Keep the preview shell under its own path, without search terms, coordinates or member data.
navigator.serviceWorker?.controller?.postMessage({type:'PRECACHE_URLS',urls:[new URL('./',location.href).href]})

const $=id=>document.getElementById(id)
const province=$('province'),city=$('city'),query=$('query'),sort=$('sort'),root=$('workspace')
const switches=[$('vacant'),$('excellent'),$('hasPhoto')],mobile=matchMedia('(max-width:880px)')
const params=new URLSearchParams(location.search)
const fields=filterFields()
importSearch(params,fields)
const sharing={includeCenter:true,filterKeys:['listView','p','c','q','sort','area','vacant','excellent','hasPhoto',...fields.map(f=>f.key)]}
const shared=readMapShareUrl(location.href,sharing)
if(shared)for(const [k,v] of Object.entries(shared.filters||{}))params.set(k,v)
let pendingArea=readSearchArea(params.get('area')),region={},isolated=null,privateOrigin=false
const byKey=new Map(),cache=new Map(),pageSize=20
let all=[],matches=[],limit=pageSize,origin,filters=readFilters(params,fields),sourceDate='',features=CareAdvancedSearch.createMatcher(null,type),covers={},vacancies,occupancy
let indexData,facilityIndex,coverReady=false,sharedView=shared
let priorSearch=null,savedSubset=false
let area=null,operation=0,timer,started=false,nearby=null
function notify(text){
  clearTimeout(timer)
  $('toast').hidden=false;$('toast').textContent=text
  timer=setTimeout(()=>{$('toast').hidden=true},3400)
}
for(const el of document.querySelectorAll('[data-icon]'))el.prepend(mapIcon(document,el.dataset.icon))
for(const modal of document.querySelectorAll('dialog'))modal.querySelector('button').onclick=()=>modal.close()
const favorite=new Set(),compared=new Set()
function useSet(kind,values){
  const target=kind==='favorite'?favorite:compared
  target.clear()
  for(const k of values)if(!started||byKey.has(k))target.add(k)
  counts()
}
function persist(kind,ids){collectionStorage(savedAccess.owner,type,kind).write(ids)}
const savedAccess=mountSavedImport({
  notify,
  onOwner(owner,previous){
    if(previous!==undefined){
      stateRevision++;states.clear()
      if(!$('endRoute').hidden)$('endRoute').click()
      for(const d of document.querySelectorAll('dialog[open]'))d.close()
      for(const id of ['savedList','savedActions','savedNote','extraBody'])$(id).replaceChildren()
      if(results.selected)results.close()
      if(isolated&&savedSubset)$('unrestrict').click()
    }
    for(const kind of ['favorite','compared']){
      useSet(kind,[])
      if(owner===undefined)continue
      try{useSet(kind,collectionStorage(owner,type,kind).read())}
      catch{notify('새 화면의 저장 목록을 읽을 수 없습니다.')}
    }
    if(started)refreshModels()
  },
  onImported(category,kind,values){
    if(category!==type)return
    useSet(kind,values);refreshModels()
  }
})
function counts(){
  $('favorite').querySelector('b').textContent=favorite.size
  $('compared').querySelector('b').textContent=compared.size
}
let states=new Map(),stateRevision=0
// Reuse the member and guest history used by the request form.
async function syncConsultations(){
  if(hospital||location.origin!=='https://dolbomhannun.kr'||document.hidden)return
  const revision=++stateRevision
  states=new Map()
  if(results.selected)refreshModels()
  try{
    const {refreshSession}=await import('../care-member-api.mjs')
    const {ownRequestStates}=await import('../care-request-history.mjs?v=20261225-reapply')
    await refreshSession()
    const latest=await ownRequestStates()
    if(revision!==stateRevision)return
    states=latest
    if(results.selected)refreshModels()
  }catch{/* The existing institution page checks the session again. */}
}
document.addEventListener('visibilitychange',syncConsultations)
window.addEventListener('pageshow',syncConsultations)
function actions(r,tel,point,retry){
  const state=states.get(type+':'+r.i)
  const label=state==='상담완료'?'재상담':state||'상담'
  const go=()=>window.open(navigationLinks({name:r.n,address:r.a,point}).web,'_blank','noopener')
  const consult=()=>{
    if(state&&state!=='상담완료'){
      location.assign('./care-mypage.html?tab=records#consult='+encodeURIComponent(type+':'+r.i))
      return
    }
    const dialog=openConsultation(r,type,undefined,state==='상담완료')
    if(!dialog)return
    dialog.id='institutionConsultation'
    showTool(dialog)
    dialog.addEventListener('close',syncConsultations,{once:true})
  }
  return [
    {id:'official',label:'심평원',visible:hospital,icon:'external',run:()=>window.open('https://www.hira.or.kr/ra/hosp/hospInfoAjax.do?ykiho='+encodeURIComponent(r.i),'_blank','noopener')},
    {id:'phone',label:'전화',icon:'phone',visible:!!tel,run:()=>{location.href='tel:'+tel}},
    {id:'consult',label,visible:!hospital,icon:'account',run:consult},
    {id:'directions',label:point?'길찾기':'지도 검색',icon:'directions',primary:true,visible:!!(point||r.a),run:go},
    {id:'retry',label:'재시도',icon:'refresh',visible:retry,run:()=>results.refresh()}
  ]
}
function km(r){return distance(origin,locations.point(r))}
function navigate(r,delta){
  const i=matches.indexOf(r)+delta
  if(i<0||i>=matches.length)return
  if(i>=limit){limit+=pageSize;display(false,false)}
  const el=$('results').children[i]
  el?.scrollIntoView({block:'nearest'})
  results.open(key(matches[i]))
}
function showPoint(r){
  const p=locations.point(r)
  if(!p||!locations.view())return notify('지도 위치를 아직 확인하지 못했습니다.')
  results.close()
  setMapMode(true,false)
  requestAnimationFrame(()=>locations.center(p))
}
function model(r){
  const d=km(r)
  const details=cache.get(key(r)),consultation=states.get(type+':'+r.i)
  const tools=detailTools(r,{details,notify,position:positions.get(r.i)??-1,total:matches.length,
    navigate:delta=>navigate(r,delta),showPoint:()=>showPoint(r),sourceDate})
  return describe(r,{...tools,consultation,occupancy,vacancies,index:features,cover:covers[r.i],details,point:locations.point(r),
    originDistance:Number.isFinite(d)?(d>=1?d.toFixed(1)+'km':Math.round(d*1000)+'m'):'',sourceDate,actions})
}
function syncPanel(){root.inert=mobile.matches&&!!results.selected}
const positions=new Map()
const results=mountEntityResults({
  list:$('results'),detail:$('detail'),history:true,favorite,compared,limit:3,
  persist,
  onChange:counts,onError:notify,
  onSelection:m=>{syncPanel();locations.select(m)},
  loadDetail(m,signal,commit){
    const r=byKey.get(m.entityKey)
    return readDetails(r,signal,patch=>{
      cache.set(m.entityKey,{...cache.get(m.entityKey),...patch})
      commit(model(r))
    })
  }
})
const locations=mountLocations({host:$('map'),here:$('here'),research:$('research'),status:$('mapStatus'),notify,
  initialView:shared,deferLocations:()=>!!(pendingArea||nearby),onReady:()=>restoreArea()||showNearby(),
  choose:k=>{results.open(k)},onArea:bounds=>searchArea(bounds),onOrigin:p=>{
    privateOrigin=true;isolated=null;region={}
    origin=p;sort.value='distance';province.value='';cities();query.value='';void searchArea()
  },onPoints:()=>{refreshModels();if(results.selected)locations.select(results.get(results.selected))}})
function refreshModels(){
  for(const r of matches.slice(0,limit))results.update(key(r),model(r))
}
function choices(el,initial,values,value){
  el.replaceChildren(new Option(initial,''),...[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko')).map(x=>new Option(x,x)))
  el.value=values.includes(value)?value:''
}
function cities(value){choices(city,'전체 시·군·구',all.filter(r=>!province.value||r.p===province.value).map(r=>r.c),value)}
const active=b=>b.getAttribute('aria-pressed')==='true'
function conditionsReady(values){
  const state=advancedState(values)
  if((state.features.length||state.owner)&&!indexData)return false
  return facilityIndex||!CareAdvancedSearch.groupsFor(type).some(g=>g.options.some(([k,,,src])=>src==='facility'&&state.features.includes(k)))
}
const filter=mountHannunFilter({host:$('panel'),trigger:$('filter'),title:'기관 필터',fields,
  read:()=>filters,apply:values=>{
    if(!conditionsReady(values)){
      const panel=document.querySelector('[data-hn-filter-shell]')
      let error=panel.querySelector('[role=status]')
      if(!error){error=document.createElement('span');error.setAttribute('role','status');panel.querySelector('[data-hn-filter-head]').append(error)}
      error.textContent='검색 자료 미확인'
      return false
    }
    filters=readFilters(new URLSearchParams(values),fields)
    search(false)
  }})
mountMapListHeader({root},{total:$('total'),filterButton:$('filter'),switches})
function filtered(){
  const terms=(region.q||'').toLowerCase().trim().split(/\s+/).filter(Boolean)
  const advanced=advancedState(filters)
  return all.filter(r=>{
    if(isolated&&!isolated.has(key(r)))return false
    if(region.p&&r.p!==region.p||region.c&&r.c!==region.c)return false
    if(active($('excellent'))&&CareFiveA.count(r)<5)return false
    // Keep the same search population regardless of which details were opened.
    if(active($('vacant'))&&!(indexedPlaces(r,vacancies,occupancy)>0))return false
    if(active($('hasPhoto'))&&!(covers[r.i]?.count>0))return false
    if(!matchesCare(r,filters,advanced,features))return false
    if(!terms.length)return true
    const text=[r.n,r.i,r.a,r.p,r.c].join(' ').toLowerCase()
    return terms.every(t=>text.includes(t))
  })
}
function chips(){
  const host=$('chips')
  host.replaceChildren($('reset'))
  function add(text,remove){
    if(!text)return
    const b=document.createElement('button')
    b.textContent=text+' ×';b.onclick=()=>{remove();filter.refresh();search(false)}
    host.append(b)
  }
  if(area)add('지도 영역',()=>{area=null})
  add([region.p,region.c].filter(Boolean).join(' '),()=>{region.p=region.c='';province.value='';cities()})
  if(region.q)add(region.q,()=>{region.q=query.value=''})
  for(const f of fields){
    if(f.key==='addressMode')continue
    const values=f.multiple?filters[f.key]:[filters[f.key]]
    for(const val of values.filter(Boolean)){
      const text=f.options?.find(([id])=>val===id)?.[1]||val
      add(text,()=>{filters[f.key]=f.multiple?values.filter(v=>v!==val):''})
    }
  }
  for(const b of switches)if(active(b))add(b.textContent,()=>b.setAttribute('aria-pressed','false'))
  host.hidden=host.childElementCount===1
  $('scope').hidden=!isolated
}
// Visible groups can contain a zero-capacity service even if another count
// is missing. Only read the breakdown for the current page, never the catalogue.
async function readGroup(r){
  const {document}=await NhisStaticData.detail(r.i,code(r))
  if(String(document?.institutionId||document?.id)!==String(r.i))return
  cache.set(key(r),{...cache.get(key(r)),document})
  if(results.get(key(r)))results.update(key(r),model(r))
}
const needsGroup=r=>residential&&String(r.t).includes(',')&&!cache.get(key(r))?.document
function display(reset,fit){
  const rows=matches.slice(0,limit)
  results.setItems(rows.map(model),{reset})
  for(const r of rows.filter(needsGroup))void readGroup(r).catch(()=>{})
  $('total').textContent=matches.length.toLocaleString('ko-KR')
  $('more').hidden=matches.length<=rows.length
  $('more').textContent='더 보기 · '+rows.length+' / '+matches.length
  $('message').textContent=matches.length?'':'조건에 맞는 기관이 없습니다. 지역이나 필터를 변경해 보세요.'
  chips()
  void locations.locate(rows,fit)
}
function search(fit=true,areaRows=null,restore=null){
  if(!started)return
  if(area&&!areaRows)return void searchArea(area)
  operation++;locations.cancel()
  const values=areaRows||filtered()
  const order=sort.value
  const name=(a,b)=>a.n.localeCompare(b.n,'ko')
  matches=values.sort((a,b)=>{
    if(order==='distance')return km(a)-km(b)||name(a,b)
    if(order==='name')return name(a,b)
    if(order==='accuracy')return CareResultSort.relevance(b,region.q)-CareResultSort.relevance(a,region.q)||name(a,b)
    if(order==='streak'||order==='years'){
      const metric=order==='streak'?CareFiveA.streak:CareFiveA.count
      return metric(b)-metric(a)||name(a,b)
    }
    if(order==='date')return (b.d||'').localeCompare(a.d||'')||name(a,b)
    const field=order==='score'?'es':'z'
    return (b[field]??-1)-(a[field]??-1)||name(a,b)
  })
  positions.clear();matches.forEach((r,i)=>positions.set(r.i,i))
  limit=restore?.limit||pageSize
  display(true,fit&&!area)
  if(restore)$('results').scrollTop=restore.scroll
}
async function searchArea(bounds=locations.view()?.bounds){
  if(!started||!bounds)return
  if(results.selected)results.close()
  const run=++operation
  const values=await locations.inBounds(filtered(),bounds)
  if(!values||run!==operation)return
  area=bounds;search(false,values)
}
function restoreArea(){
  if(!started||!pendingArea||!locations.view())return false
  const bounds=pendingArea;pendingArea=null
  void searchArea(bounds)
  return true
}
function showNearby(){
  if(!nearby||!locations.view())return false
  const target=nearby,run=operation
  nearby=null
  void locations.resolveRows([target]).then(()=>{
    if(run!==operation||results.selected)return
    const point=locations.point(target)
    if(!point)return notify('위치를 확인하지 못해 해당 지역의 목록을 표시합니다.')
    setMapMode(true,false)
    requestAnimationFrame(()=>{
      if(run!==operation||results.selected)return
      locations.center(point)
      void searchArea()
    })
  }).catch(()=>notify('주변 기관을 불러오지 못했습니다.'))
  return true
}
function applyRegion(){region={p:province.value,c:city.value,q:query.value.trim()}}
function browse(){
  area=pendingArea=isolated=priorSearch=null;sharedView=null
  if(sort.value==='distance')sort.value=hospital?'name':'score'
  applyRegion();search()
}
province.onchange=()=>cities()
$('search').onsubmit=e=>{e.preventDefault();browse()}
$('more').onclick=()=>{limit+=pageSize;display(false,false)}
sort.onchange=()=>{
  if(sort.value==='distance'&&!origin){
    sort.value=hospital?'name':'score';notify('지도에서 내 위치를 먼저 선택해 주세요.');return
  }
  search(false)
}
for(const b of switches)b.onclick=()=>{b.setAttribute('aria-pressed',String(!active(b)));search(false)}
function clearFilters(){
  filters=readFilters(new URLSearchParams(),fields);filter.refresh();query.value='';province.value='';cities()
  for(const b of switches)b.setAttribute('aria-pressed','false')
  area=pendingArea=null;applyRegion()
}
$('reset').onclick=()=>{clearFilters();browse()}
$('unrestrict').onclick=()=>{
  if(!priorSearch)return browse()
  const saved=priorSearch
  isolated=priorSearch=null
  region=saved.region;area=saved.area;filters=saved.filters
  province.value=region.p||'';cities(region.c);query.value=region.q||''
  switches.forEach((b,i)=>b.setAttribute('aria-pressed',String(saved.switches[i])))
  sort.value=saved.order;filter.refresh()
  setMapMode(saved.map,false)
  search(true,saved.rows,saved)
}
function setMapMode(on,fit=true){
  root.classList.toggle('map-mode',on)
  $('mode').replaceChildren(mapIcon(document,on?'list':'map'),on?'목록':'지도')
  if(on)requestAnimationFrame(()=>locations.resize(fit&&!area))
}
$('mode').onclick=()=>setMapMode(!root.classList.contains('map-mode'),!sharedView)
mobile.addEventListener('change',syncPanel)

function subset(keys,title,showMap=false,fromSaved=false){
  savedSubset=fromSaved
  if(!isolated&&matches.length)priorSearch={region,filters,area,limit,rows:matches,order:sort.value,
    switches:switches.map(active),scroll:$('results').scrollTop,map:root.classList.contains('map-mode')}
  if(!isolated&&!matches.length)priorSearch=null
  clearFilters()
  isolated=new Set(keys)
  $('scope').querySelector('span').textContent=title
  search()
  setMapMode(showMap)
}
const planner=mountVisitPlanner(document,{getOrigin:()=>origin,limit:3,onDraw:plan=>{
  $('saved').close();setMapMode(true,false)
  requestAnimationFrame(()=>locations.route(plan))
}})
// Fetch raw breakdowns only for saved groups. The NHIS loader deduplicates
// requests shared with open details. Ignore a late response after a tab switch.
let savedRun=0
async function showSaved(kind){
  const run=++savedRun
  const dialog=$('saved'),host=$('savedList'),compare=kind==='compared',bar=$('savedActions')
  const title=compare?'비교함':'즐겨찾기'
  dialog.dataset.kind=kind
  $('savedTitle').textContent=title
  const set=compare?compared:favorite
  const rows=[...set].map(k=>byKey.get(k)).filter(Boolean)
  const groups=rows.filter(needsGroup)
  if(groups.length){
    bar.replaceChildren()
    host.textContent='급여별 공개자료 확인 중'
    if(!dialog.open)dialog.showModal()
    await Promise.allSettled(groups.map(readGroup))
    if(run!==savedRun||!dialog.open)return
  }
  const items=rows.map(r=>({...model(r),name:r.n,id:key(r)}))
  const fields=comparisonFields(items)
  bar.replaceChildren()
  $('savedNote').textContent=items.length?label+' · 이 브라우저의 새 화면에만 저장됩니다.':''
  if(items.length){
    command(bar,'지도 보기',()=>{dialog.close();subset(set,title,true,true)},'map')
    command(bar,'공유',()=>{
      try{shareRows(rows,compare?'comparison':'favorites')}catch(e){$('savedNote').textContent=e.message}
    },'share')
    if(compare){
      command(bar,'PDF',()=>openMapReport(document,{title:label+' 비교',items,fields,comparison:true,note:'자료 기준 '+sourceDate}),'report')
      command(bar,'엑셀',async()=>{
        try{const note=await excel(items,fields);if(note)$('savedNote').textContent=note}
        catch(e){$('savedNote').textContent=e.message}
      })
      if(items.length>1)command(bar,'방문 순서',async()=>{
        if(!locations.view()){$('savedNote').textContent='지도가 준비되면 다시 시도하세요.';return}
        await locations.resolveRows(rows)
        if(!dialog.open||!bar.isConnected||rows.some(r=>!set.has(key(r))))return
        if(rows.some(r=>!locations.point(r))){$('savedNote').textContent='위치 미확인 기관이 있습니다.';return}
        planner.open(items.map((m,i)=>({...m,point:locations.point(rows[i])})))
      },'directions')
    }
  }
  renderComparisonTable(host,{items,fields,showDifferences:compare&&items.length>1,id:r=>r.entityKey,name:r=>r.title,
    empty:'아직 저장한 기관이 없습니다.',
    onRemove:k=>{
      if(results.get(k))results.toggle(kind,k)
      else try{
        persist(kind,[...set].filter(id=>id!==k))
        set.delete(k);counts()
      }catch{$('savedNote').textContent='저장할 수 없습니다.';return}
      showSaved(kind)
    },
    onSelect:k=>{
      dialog.close()
      if(!results.get(k))subset([k],title,false,true)
      results.open(k)
    }})
  bar.prepend(command(bar,'기존 담은 기관',savedAccess.open,'list'))
  if(!compare)host.querySelectorAll('.hn-comparison-remove').forEach((b,i)=>{
    b.setAttribute('aria-label',items[i].title+' 즐겨찾기에서 빼기')
  })
  if(!dialog.open)dialog.showModal()
}
for(const kind of ['favorite','compared'])$(kind).onclick=async()=>{
  if(await savedAccess.verify()===undefined)return notify('먼저 로그인 상태를 확인해 주세요.')
  if(!document.hidden&&!document.querySelector('dialog[open]'))showSaved(kind)
}

const lookup=mountSearchTools(document,{
  getMaps:()=>window.naver?.maps,
  local:()=>[],
  search:createPlaceSearch({getMaps:()=>window.naver?.maps,local:()=>matches.slice(0,limit)
    .map(r=>({label:r.a,point:locations.point(r)})).filter(r=>r.point)}),
  onVoice:value=>{query.value=value;browse()},
  onPlace:({point})=>{
    if(!locations.center(point))return false
    setMapMode(true,false);origin=point;privateOrigin=true
    province.value='';cities();query.value='';applyRegion();isolated=null
    sort.value='distance'
    requestAnimationFrame(()=>{locations.center(point);void searchArea()})
  }
})
$('place').onclick=()=>lookup.open(query.value)
$('share').onclick=()=>{
  if(isolated){
    try{shareRows(all.filter(r=>isolated.has(key(r))),'favorites')}catch(e){notify(e.message)}
    return
  }
  const state={...region,listView:root.dataset.listView,sort:sort.value==='distance'?(hospital?'name':'score'):sort.value}
  for(const f of fields)if(filters[f.key]?.length)state[f.key]=String(filters[f.key])
  for(const b of switches)if(active(b))state[b.id]='1'
  if(area&&!privateOrigin){
    const p=new URLSearchParams()
    writeSearchArea(p,area);state.area=p.get('area')
  }
  const map=locations.view()
  const isMap=!mobile.matches||root.classList.contains('map-mode')
  const url=new URL(createMapShareUrl(location.href,{mode:isMap?'map':'list',mapType:map?.mapType,
    center:!privateOrigin&&isMap?map?.center:null,zoom:map?.zoom,filters:state},sharing))
  url.searchParams.set('type',type)
  sendLink(url.href,privateOrigin?'검색 조건 공유 · 현재 위치 제외':isMap?'지도와 조건 공유':'목록 조건 공유')
}
function initTypes(){
  document.title='돌봄한눈 · '+label+' 찾기'
  $('category').querySelector('span').textContent=label
  $('menu').onclick=$('category').onclick=()=>{
    $('menuPanel').showModal()
    $('menuPanel').scrollTop=0
  }
  window.careLoginReturnPath=()=>new URL('index.html',location.href).pathname+'?'+new URLSearchParams({type,p:region.p||'',c:region.c||'',q:query.value})
  mountCareAccountMenu()
  const style=$('listView')
  if(['cards','rows','compact'].includes(params.get('listView')))style.value=params.get('listView')
  style.onchange=()=>{root.dataset.listView=style.value}
  style.onchange()
  for(const a of document.querySelectorAll('a[href^="./care-"]')){
    const url=new URL(a.href)
    url.searchParams.set('type',type)
    a.href=url.href
  }
  const match=matchDialog(type)
  for(const a of document.querySelectorAll('.care-match-start'))a.onclick=e=>{
    e.preventDefault();$('menuPanel').close();match.open()
  }
  for(const a of document.querySelectorAll('[data-excellent]')){
    a.href='./?type='+(hospital?'facility':type)+'&excellent=1'
    if(!hospital)a.onclick=e=>{
      e.preventDefault();$('menuPanel').close()
      if(isolated)$('unrestrict').click()
      $('excellent').setAttribute('aria-pressed','true')
      search()
    }
  }
  for(const [id,name] of Object.entries(types)){
    const a=document.createElement('a')
    a.textContent=name
    a.onclick=e=>{
      e.preventDefault()
      if(id===type)return $('menuPanel').close()
      const q=new URLSearchParams({type:id,p:region.p||'',c:region.c||''})
      location.assign('./?'+q)
    }
    a.href='./?type='+id
    if(id===type)a.setAttribute('aria-current','page')
    $('types').append(a)
  }
  if(!residential){sort.querySelector('[value=size]').remove();$('vacant').hidden=true}
  if(hospital){
    for(const value of ['score','streak','years'])sort.querySelector('[value='+value+']').remove()
    sort.querySelector('[value=date]').textContent='최근 개설순'
    $('excellent').hidden=$('hasPhoto').hidden=true
  }
  $('hasPhoto').disabled=true
  $('share').disabled=true
  if(params.get('sort')!=='distance'&&[...sort.options].some(o=>o.value===params.get('sort')))sort.value=params.get('sort')
}
async function start(){
  initTypes()
  counts()
  const manifest=await CareData.manifest()
  all=await CareData.category(type)
  sourceDate=manifest[type].sourceDate
  for(const r of all)byKey.set(key(r),r)
  for(const set of [favorite,compared])for(const k of set)if(!byKey.has(k))set.delete(k)
  counts()
  const recent=CareRegionEntry.read(all)
  const full=params.has('q')||params.has('p')||params.has('c')
  choices(province,'전국 시·도',all.map(r=>r.p),full?params.get('p'):recent?.province||'')
  cities(full?params.get('c'):recent?.city||'')
  query.value=(params.get('q')||'').slice(0,100);applyRegion()
  function refresh(){
    features=CareAdvancedSearch.createMatcher(indexData,type,facilityIndex)
    if(started)refreshModels()
  }
  const tasks=[]
  if(!hospital){
    tasks.push(readCovers(all).then(data=>{
      covers=data;coverReady=true;$('hasPhoto').disabled=false;refresh()
    }).catch(()=>notify('목록 사진을 불러오지 못했습니다.')))
    tasks.push(CareAdvancedSearch.loadIndex().then(data=>{
      indexData=data;refresh()
    }).catch(()=>notify('특화 서비스 자료를 불러오지 못했습니다.')))
    if(type==='facility')tasks.push(CareAdvancedSearch.loadFacilityIndex().then(data=>{
      facilityIndex=data;refresh()
    }).catch(()=>notify('시설 상세 조건을 불러오지 못했습니다.')))
    if(residential)tasks.push(NhisStaticData.vacancies().then(data=>{
      if(data.schemaVersion!==1||!data.vacant)throw Error()
      occupancy=data.occupancy
      vacancies=data.vacant;$('vacant').disabled=false;refresh()
      if($('saved').open)showSaved($('saved').dataset.kind)
    }).catch(()=>notify('남은자리 자료를 불러오지 못했습니다.')))
  }
  if(!conditionsReady(filters)||params.get('vacant')||params.get('hasPhoto'))await Promise.all(tasks)
  if(!conditionsReady(filters)||params.get('vacant')&&!vacancies||params.get('hasPhoto')&&!coverReady)
    throw Error('공유 조건 자료를 확인하지 못했습니다.')
  for(const b of switches)if(!b.hidden&&!b.disabled&&params.get(b.id)==='1')b.setAttribute('aria-pressed','true')
  const selection=readCollectionShareUrl(location.href,{site:'care-'+type,validIds:new Set(byKey.keys())})
  const id=params.get('institution')
  const target=id&&all.find(r=>String(r.i)===id)
  const rows=CareBasketShare.hasLink(location.href)?new Map(all.map(r=>[String(r.i),key(r)])):null
  const basket=rows&&CareBasketShare.readLink(location.href,type,rows)
  started=true;$('share').disabled=false
  if(selection?.ids?.length)subset(selection.ids,'공유받은 기관 '+selection.ids.length+'곳')
  else if(basket?.ids?.length){
    subset(basket.ids.map(id=>rows.get(id)),'공유받은 기관 '+basket.ids.length+'곳')
    if(basket.missing)notify('확인할 수 없는 기관 '+basket.missing+'곳을 제외했습니다.')
  }else if(target&&params.get('browse')==='nearby'){
    search(false)
    nearby=target
    showNearby()
  }else if(target){
    subset([key(target)],'공유받은 기관')
    results.open(key(target))
  }else{
    if(selection||basket||params.has('institution'))notify('공유한 기관을 확인할 수 없습니다.')
    if((shared?.mode||params.get('mode'))==='map')setMapMode(true,false)
    if(!restoreArea())search(!shared?.center)
    if(params.get('workspace')==='saved'||location.hash==='#careSavedPanel')await savedAccess.open()
  }
}
start().catch(error=>{
  const retry=document.createElement('button')
  retry.textContent='다시 시도';retry.onclick=()=>location.reload()
  $('message').replaceChildren('기관 자료를 확인할 수 없습니다. '+error.message,retry)
})
