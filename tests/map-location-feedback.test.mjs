import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
test('automatic events cannot create overlays or change map colors',()=>{
  const window={}
  vm.runInNewContext(read('care-location-state.js'),{window})
  const html=read('index.html')
  assert.doesNotMatch(html,/care-location-state\.css/)
  assert.doesNotMatch(html,/function showCareDefaultMap[^}]*CareRegionEntry\.show/)
  assert.match(html,/careRegionNotice\(target.label\)/)
  assert.match(html,/return await restoreCareRecentRegion\(query\)/)
})
test('manual failure uses one toast or permission help, cancelled request stays quiet',()=>{
  const calls=[]
  const retry=()=>{}
  const window={CareLocation:{info:e=>({...e,title:e.reason}),showNotice:(e,cb)=>{assert.equal(cb,retry);calls.push('settings')}}}
  vm.runInNewContext(read('care-location-state.js'),{window})
  for(const reason of ['timeout','unavailable','policy','denied']){
    window.careMapLocationFeedback({reason},retry,t=>calls.push(t))
  }
  window.careMapLocationFeedback({name:'AbortError'},retry,t=>calls.push(t))
  assert.deepEqual(calls,['timeout','unavailable','settings','settings'])
})
const html=read('index.html')
for(const initial of [true,false])for(const code of [1,2,3]) test(`location initial=${initial} code=${code}`,async()=>{
 let messages=[],attempts=[],label='',button={setAttribute(){},removeAttribute(){}}
 const noop=()=>{}
 const ctx={navigator:{geolocation:{getCurrentPosition(ok,fail,opts){attempts.push(opts.timeout);fail({code})}}},
 $:()=>button, baseMarker:null,careRegionNotice:s=>messages.push(s),mapReady:true,beginCareQuery:()=>({current:()=>true}),resetCurrentLocationRegion:noop,
 CareRegionEntry:{automatic:noop,waiting:()=>false,read:()=>({province:'경기도',city:'광명시',mode:'viewport'}),restoreLabel:s=>label=s,label:()=>label,hide:noop},
 showLoading:noop,hideLoading:noop,setStatus:noop,careViewportKey:noop,clearTimeout,refreshTimer:0,areaLocationRequest:0,DATA:[],updateCities:noop,updateAreaLocation:noop,refreshFromMap:noop,toast:t=>messages.push(t),map:{setCenter:noop,setZoom:noop},naver:{maps:{LatLng:class{}}}}
 ctx.window=ctx
 vm.createContext(ctx)
 for(let p of ['care-location.js','care-location-state.js'])vm.runInContext(read(p),ctx)
 ctx.CareLocation={...ctx.CareLocation,showNotice:()=>messages.push('settings')}
 for(let fn of ['restoreCareRecentRegion','useCurrentLocation'])vm.runInContext(html.match(new RegExp('async function '+fn+'\\([\\s\\S]*?\\n}'))[0],ctx)
 await ctx.useCurrentLocation(initial)
 assert.deepEqual(attempts,code===1?[5000]:[5000,initial?7000:10000])
 assert.equal(label,'최근 탐색 지역 · 경기도 광명시')
 assert.deepEqual(messages,[label])
 assert.equal(button.disabled,false)

})
