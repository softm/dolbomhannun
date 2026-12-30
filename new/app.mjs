import {mountEntityResults,renderComparisonTable,mapIcon,navigationLinks,mountMapListHeader,distance} from './map-0.4.67.mjs'
import {mountHannunFilter} from '../required-filter-0.4.64.js'
import {type,code,key,describe,readCovers,readDetails} from './model.mjs'
import {mountLocations} from './locations.mjs'

// A previously installed root worker may fall back to the old home page on offline navigation.
// Keep the preview shell under its own path, without search terms, coordinates or member data.
navigator.serviceWorker?.controller?.postMessage({type:'PRECACHE_URLS',urls:[new URL('./',location.href).href]})

const $=id=>document.getElementById(id)
const province=$('province'),city=$('city'),query=$('query'),sort=$('sort'),root=$('workspace')
const switches=[$('vacant'),$('excellent')],mobile=matchMedia('(max-width:880px)')
const params=new URLSearchParams(location.search)
const byKey=new Map(),cache=new Map(),pageSize=20
let all=[],matches=[],limit=pageSize,origin,filters={},sourceDate='',features,covers={},vacancies
let area=null,operation=0,timer,started=false
function notify(text){
  clearTimeout(timer)
  $('toast').hidden=false;$('toast').textContent=text
  timer=setTimeout(()=>{$('toast').hidden=true},3400)
}
for(const el of document.querySelectorAll('[data-icon]'))el.prepend(mapIcon(document,el.dataset.icon))
for(const modal of document.querySelectorAll('dialog'))modal.querySelector('button').onclick=()=>modal.close()
const storageKey=kind=>'dolbom:new:v1:'+kind
function restore(kind){
  try{
    const saved=JSON.parse(localStorage.getItem(storageKey(kind))||'[]')
    return new Set(saved.filter(k=>typeof k==='string'&&k.startsWith('daycare:')))
  }catch{return new Set()}
}
const favorite=restore('favorite'),compared=restore('compared')
function counts(){
  $('favorite').querySelector('b').textContent=favorite.size
  $('compared').querySelector('b').textContent=compared.size
}
let states=new Map(),stateRevision=0
// Look up only the viewer's status. Submission, history and reapplication stay on the existing institution page.
async function syncConsultations(){
  if(location.origin!=='https://dolbomhannun.kr'||document.hidden)return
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
    const dialog=$('consult')
    dialog.querySelector('p').textContent=[r.n,state].filter(Boolean).join(' · ')
    dialog.querySelector('a').textContent='기관 상세에서 '+(state&&state!=='상담완료'?'상담 내역 보기':label+'하기')
    dialog.querySelector('a').href='../care-facility.html?'+new URLSearchParams({type,id:r.i,service:code(r)})
    dialog.showModal()
  }
  return [
    {id:'phone',label:'전화',icon:'phone',visible:!!tel,run:()=>{location.href='tel:'+tel}},
    {id:'consult',label,icon:'account',run:consult},
    {id:'directions',label:point?'길찾기':'지도 검색',icon:'directions',primary:true,visible:!!(point||r.a),run:go},
    {id:'retry',label:'재시도',icon:'refresh',visible:retry,run:()=>results.refresh()}
  ]
}
function km(r){return distance(origin,locations.point(r))}
function model(r){
  const d=km(r)
  return describe(r,{index:features,cover:covers[r.i],details:cache.get(key(r)),point:locations.point(r),
    originDistance:Number.isFinite(d)?(d>=1?d.toFixed(1)+'km':Math.round(d*1000)+'m'):'',sourceDate,actions})
}
function syncPanel(){root.inert=mobile.matches&&!!results.selected}
const results=mountEntityResults({
  list:$('results'),detail:$('detail'),history:true,favorite,compared,limit:3,
  persist:(kind,ids)=>localStorage.setItem(storageKey(kind),JSON.stringify(ids)),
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
  choose:k=>{results.open(k)},onArea:()=>searchArea(),onOrigin:p=>{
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
const filter=mountHannunFilter({host:$('panel'),trigger:$('filter'),title:'기관 필터',
  fields:[
    {key:'grade',label:'공단 평가',options:[['','전체'],...['A','B','C','D','E'].map(v=>[v,v+'등급']),['none','등급 없음']]},
    {key:'capacity',label:'정원',options:[['','전체'],['small','30명 미만'],['medium','30~49명'],['large','50명 이상']]},
    {key:'feature',label:'특화 서비스',options:[['','전체'],['cognitive-daycare','인지활동형'],['dementia-daycare','치매전담실']]}
  ],read:()=>filters,apply:values=>{
    if(values.feature&&!features){notify('특화 서비스 자료를 확인 중입니다.');return false}
    filters=values;search(false)
  }})
mountMapListHeader({root},{total:$('total'),filterButton:$('filter'),switches})
const active=b=>b.getAttribute('aria-pressed')==='true'
function filtered(){
  const terms=query.value.toLowerCase().trim().split(/\s+/).filter(Boolean)
  return all.filter(r=>{
    if(province.value&&r.p!==province.value||city.value&&r.c!==city.value)return false
    if(filters.grade&&(r.g||'none')!==filters.grade)return false
    if(filters.feature&&!features?.hasFeature(r,filters.feature))return false
    if(filters.capacity&&!(r.z>0&&(r.z<30?'small':r.z<50?'medium':'large')===filters.capacity))return false
    if(active($('excellent'))&&CareFiveA.count(r)<5)return false
    if(active($('vacant'))&&!(vacancies?.[r.i+':'+code(r)]>0))return false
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
  add([province.value,city.value].filter(Boolean).join(' '),()=>{province.value='';cities()})
  if(area)add('지도 영역',()=>{area=null})
  if(query.value.trim())add(query.value.trim(),()=>{query.value=''})
  if(filters.grade)add(filters.grade==='none'?'등급 없음':filters.grade+'등급',()=>{filters.grade=''})
  add(({small:'30명 미만',medium:'30~49명',large:'50명 이상'})[filters.capacity],()=>{filters.capacity=''})
  if(filters.feature)add(filters.feature==='cognitive-daycare'?'인지활동형':'치매전담실',()=>{filters.feature=''})
  for(const b of switches)if(active(b))add(b.textContent,()=>b.setAttribute('aria-pressed','false'))
  host.hidden=host.childElementCount===1&&!province.value&&!city.value
}
function display(reset,fit){
  const rows=matches.slice(0,limit)
  results.setItems(rows.map(model),{reset})
  $('total').textContent=matches.length.toLocaleString('ko-KR')
  $('more').hidden=matches.length<=rows.length
  $('more').textContent='더 보기 · '+rows.length+' / '+matches.length
  $('message').textContent=matches.length?'':'조건에 맞는 기관이 없습니다. 지역이나 필터를 변경해 보세요.'
  chips()
  void locations.locate(rows,fit)
}
function search(fit=true,areaChecked=false){
  if(!started)return
  if(area&&!areaChecked)return void searchArea()
  operation++;locations.cancel()
  let values=filtered()
  if(area)values=values.filter(r=>area.has(key(r)))
  const order=sort.value
  const name=(a,b)=>a.n.localeCompare(b.n,'ko')
  matches=values.sort((a,b)=>{
    if(order==='distance')return km(a)-km(b)||name(a,b)
    if(order==='name')return name(a,b)
    const field=order==='score'?'es':'z'
    return (b[field]??-1)-(a[field]??-1)||name(a,b)
  })
  limit=pageSize
  display(true,fit&&!area)
}
async function searchArea(){
  if(!started)return
  if(results.selected)results.close()
  const run=++operation
  const values=await locations.inBounds(filtered())
  if(!values||run!==operation)return
  area=new Set(values.map(key));search(false,true)
}
function browse(){
  area=null
  if(sort.value==='distance')sort.value='score'
  search()
}
province.onchange=()=>{cities();browse()}
city.onchange=browse
$('search').onsubmit=e=>{e.preventDefault();browse()}
$('more').onclick=()=>{limit+=pageSize;display(false,!area)}
sort.onchange=()=>{
  if(sort.value==='distance'&&!origin){
    sort.value='score';notify('지도에서 내 위치를 먼저 선택해 주세요.');return
  }
  search(false)
}
for(const b of switches)b.onclick=()=>{b.setAttribute('aria-pressed',String(!active(b)));search(false)}
function clearFilters(){
  filters={};filter.refresh();query.value='';province.value='';cities()
  for(const b of switches)b.setAttribute('aria-pressed','false')
}
$('reset').onclick=()=>{clearFilters();browse()}
$('mode').onclick=()=>{
  const on=root.classList.toggle('map-mode')
  $('mode').replaceChildren(mapIcon(document,on?'list':'map'),on?'목록':'지도')
  if(on)requestAnimationFrame(()=>locations.resize(!area))
}
mobile.addEventListener('change',syncPanel)
function showSaved(kind){
  const dialog=$('saved'),host=$('savedList'),compare=kind==='compared'
  $('savedTitle').textContent=compare?'비교함':'즐겨찾기'
  const items=[...(compare?compared:favorite)].map(k=>byKey.get(k)).filter(Boolean).map(model)
  const fields=['공단 평가','정원','현원'].map((label,i)=>({label,value:r=>r.metrics[i].display}))
  fields.push({label:'주소',value:r=>r.address})
  renderComparisonTable(host,{items,fields,id:r=>r.entityKey,name:r=>r.title,empty:'아직 저장한 기관이 없습니다.',
    onRemove:k=>{
      const set=compare?compared:favorite
      if(results.get(k))results.toggle(kind,k)
      else try{
        localStorage.setItem(storageKey(kind),JSON.stringify([...set].filter(id=>id!==k)))
        set.delete(k);counts()
      }catch{notify('저장할 수 없습니다.')}
      showSaved(kind)
    },
    onSelect:k=>{
      dialog.close()
      if(!results.get(k)){
        const r=byKey.get(k)
        clearFilters()
        province.value=r.p;cities(r.c);query.value=r.i;browse()
      }
      results.open(k)
    }})
  if(!dialog.open)dialog.showModal()
}
for(const kind of ['favorite','compared'])$(kind).onclick=()=>showSaved(kind)
async function start(){
  counts()
  const manifest=await CareData.manifest()
  all=await CareData.category(type)
  sourceDate=manifest[type].sourceDate
  for(const r of all)byKey.set(key(r),r)
  for(const set of [favorite,compared])for(const k of set)if(!byKey.has(k))set.delete(k)
  counts()
  const recent=CareRegionEntry.read(all)
  const full=params.has('q')||params.has('p')||params.has('c')
  choices(province,'전국 시·도',all.map(r=>r.p),full?params.get('p'):recent?.province||'경기도')
  cities(full?params.get('c'):recent?.city||'광명시')
  query.value=params.get('q')||''
  started=true;search()
  void readCovers(all).then(data=>{covers=data;refreshModels()}).catch(()=>notify('목록 사진을 불러오지 못했습니다.'))
  void CareAdvancedSearch.loadIndex().then(data=>{
    features=CareAdvancedSearch.createMatcher(data,type);refreshModels()
  }).catch(()=>notify('특화 서비스 자료를 불러오지 못했습니다.'))
  void NhisStaticData.vacancies().then(data=>{
    if(data.schemaVersion!==1||!data.vacant)throw Error()
    vacancies=data.vacant;$('vacant').disabled=false
  }).catch(()=>notify('남은자리 자료를 불러오지 못했습니다.'))
}
start().catch(error=>{
  const retry=document.createElement('button')
  retry.textContent='다시 시도';retry.onclick=()=>location.reload()
  $('message').replaceChildren('기관 자료를 확인할 수 없습니다. '+error.message,retry)
})
