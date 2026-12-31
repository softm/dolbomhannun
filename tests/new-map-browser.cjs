// Reuse new-entity-browser's local HTML and data routes. Only the remote SDK
// is simulated. Real loader, adapter, geocoder, cache and map UI run together.
const assert=require('node:assert/strict')

function installSdk(){
  const events=new WeakMap()
  const Event={
    addListener(target,name,fn){
      if(!events.has(target))events.set(target,{})
      const handlers=events.get(target)[name]??=new Set()
      handlers.add(fn)
      return ()=>handlers.delete(fn)
    },
    removeListener:off=>off()
  }
  class LatLng{
    constructor(y,x){this.lat=()=>y;this.lng=()=>x}
  }
  class Bounds{
    extend(){}
    getSW(){return new LatLng(33,124)}
    getNE(){return new LatLng(39,132)}
  }
  const probe=window.mapProbe={calls:[],maps:[],pass:false}
  class TestMap{
    constructor(host,options){
      Object.assign(this,options,{host})
      probe.maps.push(this)
    }
    tiles(){events.get(this).tilesloaded.forEach(fn=>fn())}
    getBounds(){return new Bounds()}
    getCenter(){return this.center}
    getZoom(){return this.zoom}
    getProjection(){return {fromCoordToOffset:p=>({x:90+(p.lng()-127)*1000,y:100})}}
    fitBounds(){}
    setCenter(p){this.center=p}
    setZoom(z){this.zoom=z}
    destroy(){this.disposed=true}
  }
  class Marker{
    constructor(options){
      this.node=document.createElement('div')
      this.setOptions(options)
    }
    setMap(map){if(map)map.host.append(this.node);else this.node.remove()}
    setOptions({map,icon}){this.node.innerHTML=icon.content;this.setMap(map)}
  }
  const Service={Status:{OK:200},reverseGeocode(){},geocode({query},callback){
    const i=Number(query.split(' ').at(-1))
    const ok=(x=127+i/200)=>callback(200,{v2:{addresses:[{x,y:37.56}]}})
    probe.calls.push({query,ok})
    if(probe.pass)ok()
  }}
  window.naver={maps:{Map:TestMap,Event,Service,Marker,LatLng,LatLngBounds:Bounds,
    Point:class{},Position:{},ZoomControlStyle:{}}}
}

// Hold the entry module instead of asserting machine-dependent millisecond limits.
// The browser should fetch the hints now, then reuse them when the real imports run.
async function checkEarlyFetch(page,url){
  const app='**/new/app.mjs*',sdk='https://oapi.map.naver.com/openapi/v3/maps.js*'
  const paths=['/openapi/v3/maps.js','/care-consultation-model.mjs',
    '/care-service-facts-model.mjs','/care-detail-content.mjs']
  const requests=[]
  const record=request=>requests.push(new URL(request.url()).pathname)
  let release
  const gate=new Promise(resolve=>{release=resolve})
  const hold=async route=>{await gate;return route.fallback()}
  const respond=route=>route.fulfill({contentType:'text/javascript',body:'('+installSdk.toString()+')()'})
  await page.route(app,hold)
  await page.route(sdk,respond)
  page.on('request',record)
  try{
    const early=paths.map(path=>page.waitForRequest(req=>new URL(req.url()).pathname===path))
    await Promise.all([...early,page.goto(url,{waitUntil:'commit'})])
    assert.equal(await page.evaluate(()=>!!window.mapProbe),false)
    release()
    await page.waitForFunction(()=>window.mapProbe?.calls.length===4)
    assert.equal(await page.locator('script[src*="/openapi/v3/maps.js"]').count(),1)
    for(const path of paths)assert.equal(requests.filter(value=>value===path).length,1,path)
    await page.evaluate(()=>{mapProbe.maps[0].tiles();mapProbe.calls[0].ok()})
    await page.locator('#map .pin').first().waitFor()
  }finally{
    release()
    page.off('request',record)
    await page.unroute(app,hold)
    await page.unroute(sdk,respond)
  }
}

module.exports=async function checkMap(page,width,rows){
  await page.setViewportSize({width,height:({320:640,390:844,740:360,1360:890})[width]})
  const url=new URL('/new/?mode=map',page.url()).href
  const retry=page.locator('#mapStatus button')
  const completed=page.locator('#mapStatus[data-ready]')
  const toggle=async()=>{if(width<880)await page.click('#mode')}
  const openList=async()=>{
    await toggle()
    await page.locator('.he-open').first().click()
    await page.locator('.he-detail:visible').first().waitFor()
    await page.click('.he-close:visible')
    await page.locator('#detail').waitFor({state:'hidden'})
    await toggle()
  }
  await page.clock.install()
  await page.goto(url)
  await retry.waitFor()
  await openList()
  // First load failed. A retry must re-request the SDK without a navigation.
  await page.route('https://oapi.map.naver.com/openapi/v3/maps.js*',route=>
    route.fulfill({contentType:'text/javascript',body:'('+installSdk.toString()+')()'}))
  await page.evaluate(()=>{window.sameDocument=true})
  await retry.click()
  await page.waitForFunction(()=>window.mapProbe?.calls.length===4)
  assert.equal(await page.locator('#research').isVisible(),false)
  await page.evaluate(()=>mapProbe.calls[0].ok())
  await page.waitForFunction(()=>mapProbe.calls.length===5)
  assert.equal(await page.locator('#map .pin').count(),0)
  await page.evaluate(()=>mapProbe.maps[0].tiles())
  await page.locator('#map .pin').first().waitFor()
  await openList()
  // Four callbacks never return. Time advances without a real 10 s CI sleep.
  await page.clock.fastForward(10500)
  await retry.waitFor()
  assert.match(await page.locator('#mapStatus').textContent(),/1 \/ 20곳/)
  assert.equal(await page.evaluate(()=>mapProbe.calls.length),5)
  await page.evaluate(()=>{mapProbe.pass=true})
  await retry.click()
  await completed.waitFor()
  assert.equal(await page.evaluate(()=>mapProbe.calls.length),5+19)
  assert.equal(await page.evaluate(()=>mapProbe.calls.filter(c=>c.query.endsWith(' 0')).length),1)
  assert.equal(await page.evaluate(()=>window.sameDocument),true)
  await page.evaluate(()=>mapProbe.calls[1].ok(129))
  assert.equal(await page.evaluate(a=>JSON.parse(localStorage.getItem('naverGeocoder:v1:address:'+a)).lng,rows[1].a),127.005)

  // Warm addresses, delayed tiles. Discard the retired map and its late events.
  await page.reload()
  await page.waitForFunction(()=>window.mapProbe?.maps.length===1)
  await page.clock.fastForward(10500)
  await retry.click()
  await page.waitForFunction(()=>mapProbe.maps.length===2)
  await page.evaluate(()=>mapProbe.maps[0].tiles())
  assert.equal(await page.evaluate(()=>mapProbe.maps[0].disposed),true)
  assert.equal(await page.locator('#map .pin').count(),0)
  await page.evaluate(()=>mapProbe.maps[1].tiles())
  await completed.waitFor()
  assert.equal(await page.evaluate(()=>mapProbe.calls.length),0)
  assert.equal(await page.locator('.hn-naver-surface').count(),1)
  assert(await page.locator('#map .pin').count()>0)

  // Search while geocoding. A late result must not restore the previous rows.
  await page.evaluate(()=>{
    for(const k of Object.keys(localStorage))if(k.startsWith('naverGeocoder:v1:address:'))localStorage.removeItem(k)
  })
  await page.reload()
  await page.waitForFunction(()=>window.mapProbe?.calls.length===4)
  await page.evaluate(()=>mapProbe.maps[0].tiles())
  await page.fill('#query',rows[1].i)
  await page.click('#search [type=submit]')
  await page.waitForFunction(()=>document.querySelectorAll('.he-card').length===1)
  await page.evaluate(()=>mapProbe.calls[1].ok())
  await completed.waitFor()
  await page.evaluate(()=>mapProbe.calls[0].ok())
  assert.equal(await page.locator('#map .pin').count(),1)
  assert.equal(await page.locator('#map .pin').getAttribute('title'),rows[1].n)
  assert.equal(await page.evaluate(a=>localStorage.getItem('naverGeocoder:v1:address:'+a),rows[0].a),null)
  assert.equal(await page.locator('#query').inputValue(),rows[1].i)
  // Force the opposite ordering (tiles before data) and reject bad cache entries.
  const cacheKey='naverGeocoder:v1:address:'+rows[0].a
  await page.evaluate(k=>localStorage.setItem(k,'{"lat":0,"lng":0}'),cacheKey)
  let release
  const dataGate=new Promise(resolve=>{release=resolve})
  await page.route('**/care/daycare.json*',async route=>{
    await dataGate
    return route.fallback()
  })
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.mapProbe?.maps.length===1)
  await page.evaluate(()=>mapProbe.maps[0].tiles())
  assert.equal(await page.locator('.he-card').count(),0)
  release()
  await page.waitForFunction(()=>mapProbe.calls.length===4)
  await page.evaluate(()=>{mapProbe.pass=true;mapProbe.calls.forEach(c=>c.ok(0))})
  await retry.waitFor()
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).lng,cacheKey),0)
  await retry.click()
  await completed.waitFor()
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).lng,cacheKey),127)
  assert.equal(await page.evaluate(()=>mapProbe.calls.length),19+4)
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.evaluate(()=>{
    for(const k of Object.keys(localStorage))if(k.startsWith('naverGeocoder:v1:address:'))localStorage.removeItem(k)
  })
  await checkEarlyFetch(page,url)
  console.log('map: overlap, list/detail, SDK + tile retry, timeout, partial/warm cache, late responses OK',width)
}
