import {createNaverAdapter,createViewportResearch,loadNaverSdk,contains,planMarkers,diffMarkers,gridCluster,box,createNaverVisitOverlay} from './map-0.4.68.mjs'
import {resolveCoordinates} from '../care-analysis-data.js'
import {key} from './model.mjs?v=20261231'

export function mountLocations({host,status,here,research,choose,onArea,onOrigin,notify,onPoints,initialView,onReady}){
  let adapter,maps,generation=0,items=[],selected=null,prior=new Map(),ready=false
  const points=new Map(),cluster=gridCluster(48,17)
  const grouped=document.getElementById('grouped')
  function pick(k){
    const group=prior.get(k)
    if(!group)return
    if(group.ids.length===1)return choose(group.ids[0])
    const list=grouped.querySelector('div')
    list.replaceChildren()
    for(const row of items.filter(r=>group.ids.includes(key(r)))){
      const button=document.createElement('button')
      button.textContent=row.n
      button.onclick=()=>{grouped.close();choose(key(row))}
      list.append(button)
    }
    grouped.showModal()
  }
  const layers=document.getElementById('layers'),fitButton=document.getElementById('fit'),clear=document.getElementById('endRoute')
  let overlay,authFailed=false
  function endRoute(){
    if(clear.hidden)return
    overlay?.clear();clear.hidden=true;paint()
  }
  clear.onclick=endRoute
  function route(plan){
    if(!ready)return
    overlay??=createNaverVisitOverlay({maps,map:adapter.instance})
    if(!overlay.draw(plan))return notify('방문 경로를 표시할 수 없습니다.')
    clear.hidden=false
    paint()
    const first=new maps.LatLng(plan.path[0].lat,plan.path[0].lng)
    const bounds=new maps.LatLngBounds(first,first)
    for(const p of plan.path)bounds.extend(new maps.LatLng(p.lat,p.lng))
    adapter.instance.fitBounds(bounds,{top:65,bottom:35,left:62,right:62})
  }
  function center(p){
    if(!ready||!p){notify('기관 위치를 확인 중입니다.');return false}
    adapter.setView({center:p,zoom:16})
    return true
  }
  function regionCenter(){
    const p=document.getElementById('province'),c=document.getElementById('city')
    const box=MapViewportSearch.regionBounds(p.value||'',c.value||'')
    return box?{lat:(box[1]+box[3])/2,lng:(box[0]+box[2])/2}:{lat:37.5663,lng:126.9779}
  }
  function point(r){
    if(points.has(r.i))return points.get(r.i)
    for(const prefix of ['daycareCoord:','careCoord:']){
      try{
        const p=JSON.parse(localStorage.getItem(prefix+r.i))
        if(Number.isFinite(p?.lat)&&Number.isFinite(p.lng)&&p.lat>=33&&p.lat<=39&&p.lng>=124&&p.lng<=132){
          points.set(r.i,p);return p
        }
      }catch{}
    }
    return null
  }
  function icon(g){
    const pin=document.createElement('div')
    pin.className='pin'+(g.selected?' active':'')+(g.ids.length>1?' group':'')
    if(g.ids.length===1&&g.excellent)pin.classList.add('excellent')
    pin.title=g.excellent?'장기우수 · '+g.name:g.name
    pin.textContent=g.ids.length>1?g.ids.length:g.grade||'•'
    if(g.label){
      const text=document.createElement('span')
      const {x,y}=adapter.project(g.point),rect=g.label.rect
      text.textContent=g.ids.length>1?g.ids.length+'개 기관':g.name
      text.style.left=Math.round(rect.left-x+14)+'px'
      text.style.top=Math.round(rect.top-y+14)+'px'
      pin.append(text)
    }
    return {content:pin.outerHTML,anchor:new maps.Point(15,15)}
  }
  function paint(){
    if(!ready)return
    const visible=clear.hidden?items.filter(r=>point(r)).map(r=>({id:key(r),name:r.n,point:point(r),grade:r.g,excellent:CareFiveA.count(r)>=5})):[]
    const view=adapter.view(),project=p=>adapter.project(p)
    const obstacles=[box(0,0,view.width,60),box(0,view.height-72,view.width,72),box(0,0,56,view.height),box(view.width-56,0,56,view.height)]
    const grades=new Map()
    for(const r of visible){
      const {x,y}=project(r.point)
      obstacles.push(box(x-12,y-12,24,24))
      grades.set(r.id,r)
    }
    const {groups}=planMarkers(visible,view,selected,prior,{project,cluster,obstacles,
      measure:(_,p)=>[box(p.left-54,p.top-38,128,28)]})
    for(const g of groups.values()){
      const row=grades.get(g.ids[0])
      g.grade=row?.grade
      g.excellent=g.ids.length===1&&row?.excellent
    }
    adapter.patch(diffMarkers(prior,groups))
    prior=groups
  }
  function fitPoints(found){
    if(selected||!found.length)return
    if(found.length===1)adapter.setView({center:found[0],zoom:16})
    else adapter.fitBounds(found)
  }
  async function resolveRows(rows){
    return resolveCoordinates(rows,{cachedCoord:point,geocode:r=>NaverGeocoder.geocodeAddress(r.a),
      saveCoord:(r,p)=>points.set(r.i,p)})
  }
  async function locate(rows,fit=true){
    endRoute()
    items=rows
    const run=++generation
    if(!ready)return
    paint()
    const current=()=>generation===run
    status.removeAttribute('data-ready')
    status.textContent=rows.length?'기관 위치 확인 중':'표시할 기관이 없습니다.'
    if(!rows.length)return
    try{
      const coords=await resolveCoordinates(rows,{cachedCoord:point,geocode:r=>NaverGeocoder.geocodeAddress(r.a),
        saveCoord:(r,p)=>points.set(r.i,p),isCurrent:current,
        onProgress:({done,total})=>{
          status.textContent='기관 위치 확인 중 · '+done+' / '+total
          if(done===1||done%4===0)paint()
        }})
      if(!current())return
      const found=[...coords.values()].filter(Boolean)
      paint()
      status.textContent='목록 '+rows.length+'곳 중 위치 확인 '+found.length+'곳'
      status.toggleAttribute('data-ready',found.length===rows.length)
      if(fit)fitPoints(found)
      onPoints()
    }catch(error){
      if(current()&&error.name!=='AbortError')status.textContent='위치를 확인할 수 없습니다.'
    }
  }
  async function inBounds(rows,limits){
    if(!ready||!limits)return null
    const bounds={getSW:()=>new maps.LatLng(limits.south,limits.west),getNE:()=>new maps.LatLng(limits.north,limits.east)}
    const candidates=MapViewportSearch.select(rows,bounds,point).candidates
    if(candidates.length>100){notify('지도에 후보가 많습니다. 지도를 확대해 주세요.');return null}
    status.removeAttribute('data-ready')
    const run=++generation
    status.textContent='지도 영역 안의 기관을 확인하고 있습니다.'
    try{
      await resolveCoordinates(candidates,{cachedCoord:point,geocode:r=>NaverGeocoder.geocodeAddress(r.a),
        saveCoord:(r,p)=>points.set(r.i,p),isCurrent:()=>generation===run})
      if(run!==generation)return null
      const visible=candidates.filter(r=>point(r)&&contains(limits,point(r)))
      if(!visible.length&&candidates.length&&candidates.every(r=>!point(r))){
        status.textContent='위치 확인에 실패했습니다. 기존 결과를 유지합니다.';return null
      }
      return visible
    }catch(error){if(error.name!=='AbortError')notify('영역 검색 실패');return null}
  }
  function select(m){
    selected=m?.entityKey||null
    paint()
    if(!ready)return
    if(!m){adapter.releaseFocus();return}
    const p=m.point
    if(!p)return
    const width=host.clientWidth-(innerWidth>880?document.querySelector('#detail').clientWidth:0)
    if(width>70)adapter.focusPoint(p,{left:15,right:width-15,top:20,bottom:host.clientHeight-20,width:width-30,height:host.clientHeight-40})
  }
  const fail=()=>{
    ready=false;generation++
    status.removeAttribute('data-ready')
    status.textContent='네이버 지도를 불러오지 못했습니다. 목록 검색은 이용할 수 있습니다.'
    here.disabled=layers.disabled=fitButton.disabled=true;research.hidden=true
  }
  const viewport=createViewportResearch({enabled:()=>ready&&!selected&&clear.hidden,prepare:()=>{},search:onArea})
  async function boot(){
    here.disabled=true
    window.navermap_authFailure=()=>{authFailed=true;fail()}
    try{
      maps=await loadNaverSdk({key:'etfcybk8vf'})
      adapter=createNaverAdapter({maps,host,icon,center:regionCenter(),tileTimeoutMs:45000,zoom:12,options:{zoomControl:true,
        zoomControlOptions:{position:maps.Position.RIGHT_BOTTOM,style:maps.ZoomControlStyle.SMALL}}})
      adapter.on('marker',pick)
      adapter.on('idle',paint)
      for(const event of ['drag','gesture','zoom','idle'])adapter.on(event,()=>viewport[event]())
      const activate=()=>{
        if(ready||authFailed)return
        ready=true;research.hidden=false;here.disabled=false
        research.onclick=()=>viewport.research()
        here.onclick=()=>{
          if(!navigator.geolocation)return notify('위치 기능이 지원되지 않습니다.')
          navigator.geolocation.getCurrentPosition(({coords})=>{
            const origin={lat:coords.latitude,lng:coords.longitude}
            adapter.setLocation(origin);adapter.setView({center:origin,zoom:15})
            onOrigin(origin)
          },()=>notify('현재 위치를 확인할 수 없습니다.'),{timeout:10000})
        }
        function layer(value){
          adapter.setMapType(value)
          layers.setAttribute('aria-pressed',String(adapter.getMapType()==='hybrid'))
        }
        layers.disabled=fitButton.disabled=false
        layers.onclick=()=>layer(adapter.getMapType()==='hybrid'?'normal':'hybrid')
        fitButton.onclick=()=>fitPoints(items.map(point).filter(Boolean))
        if(initialView?.mapType)layer(initialView.mapType)
        if(initialView?.center)adapter.setView(initialView)
        if(!onReady())void locate(items,!initialView?.center)
      }
      adapter.on('tiles',activate)
      await adapter.ready
      activate()
    }catch{fail()}
  }
  void boot()
  return {locate,inBounds,select,point,center,route,resolveRows,
    view:()=>ready?{...adapter.view(),mapType:adapter.getMapType()}:null,resize:fit=>{
    adapter?.resize()
    if(ready&&fit)fitPoints(items.map(point).filter(Boolean))
    paint()
  },cancel:()=>{generation++;viewport.cancel()}}
}
