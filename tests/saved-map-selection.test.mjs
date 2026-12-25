import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
function fixture(list=false){
 const events=[]
 const markers=new Map(['001','002'].map(id=>[id,{
  icon:{content:id},getIcon(){return this.icon},setIcon(icon){this.icon=icon},
  getMap(){return true},setZIndex(z){this.z=z},getPosition(){return id}
 }]))
 const ctx=vm.createContext({
  DATA:[{i:'001'},{i:'002'}], CareListMode:{isList:()=>list},
  CareMapExperience:{contains:()=>true,isBasketMap:()=>true},
  focusCenter:id=>events.push(['popup',id]), serviceOf:()=> 'daycare',
  URLSearchParams,location:{assign:url=>events.push(['navigate',url])},
  mapReady:true,activeDetail:null,mobileActiveMarker:null,mobileActiveIcon:null,
  markers,map:{getBounds:()=>({hasLatLng:()=>true})}
 })
 vm.runInContext(html.slice(html.indexOf('function activeMarkerClass('),html.indexOf('/** SOFTM-MOBILE-MAP END',html.indexOf('function focusMobileRow('))),ctx)
 return {ctx,events,markers}
}
test('saved map scroll highlights only the current marker and restores the previous icon',()=>{
 const {ctx,markers}=fixture()
 for(const id of ['001','002','002','001']){
  ctx.focusMobileRow(id,true,true)
  for(const [key,m] of markers){
   if(key===id){assert.match(m.icon.content,/class="care-mobile-active-marker"/);assert.equal(m.z,4500)}
   else assert.equal(m.icon.content,key)
  }
 }
})
test('saved map uses the normal popup handler, with no full page navigation',()=>{
 assert.match(html,/savedDetail:openSavedInstitution/)
 const {ctx,events}=fixture()
 ctx.openSavedInstitution('001')
 ctx.openSavedInstitution('missing')
 assert.deepEqual(events,[['popup','001']])
})
test('list-only mode retains full details without activating map markers',()=>{
 const {ctx,events,markers}=fixture(true)
 ctx.openSavedInstitution('002')
 ctx.focusMobileRow('002',true,true)
 assert.equal(markers.get('002').icon.content,'002')
 assert.deepEqual(events,[['navigate','care-facility.html?type=daycare&id=002&section=top']])
})
test('saved panel scroll selects first, reading line and last card',()=>{
 const source=readFileSync(new URL('../map-experience.js',import.meta.url),'utf8')
 const noop=()=>{},listeners={},frames=[]
 const bar={scrollTop:0,scrollHeight:1000,clientHeight:300,
  getBoundingClientRect:()=>({top:0,bottom:300,left:0,right:360}),
  querySelector:name=>name==='.care-basket-items'?{querySelectorAll:()=>cards}:{getBoundingClientRect:()=>({height:0})},
  addEventListener:(name,fn)=>{listeners[name]=fn}}
 const cards=Array.from({length:10},(_,i)=>({
  dataset:{basketId:String(i)},classList:{add:noop,remove:noop,contains:()=>false},
  setAttribute:noop,removeAttribute:noop,
  getBoundingClientRect:()=>({top:i*100-bar.scrollTop,bottom:i*100+100-bar.scrollTop})
 }))
 const calls=[]
 const ctx=vm.createContext({bar,tabs:{getBoundingClientRect:()=>({bottom:0})},
  root:{innerWidth:390,innerHeight:844,addEventListener:noop},
  document:{body:{classList:{contains:()=>false}},createElement:()=>({setAttribute:noop,remove:noop}),querySelector:noop,addEventListener:noop},
  MutationObserver:class{observe(){}},requestAnimationFrame:fn=>frames.push(fn),getComputedStyle:()=>({overflowY:'auto'}),
  bindSelectionIntent:noop,workspace:'saved',selectionPaused:false,isListMode:()=>false,detailSelection:null,
  options:{mobileFocus:(id,follow)=>calls.push([id,follow])}})
 vm.runInContext(source.slice(source.indexOf('function installSavedScroll()'),source.indexOf('/** SOFTM-SAVED-SCROLL END'))+'\ninstallSavedScroll()',ctx)
 frames.shift()()
 for(const y of [300,700,0]){bar.scrollTop=y;listeners.scroll();frames.shift()()}
 assert.deepEqual(calls,[['0',false],['4',true],['9',true],['0',true]])
})
