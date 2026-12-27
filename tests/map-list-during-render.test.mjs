import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
function section(start,end){
 const i=html.indexOf(start),j=html.indexOf(end,i);
 assert.ok(i>=0&&j>i);
 return html.slice(i,j);
}
const source=[
 section('async function loadMarkers(', 'async function searchByControls('),
 section('async function restoreMapResultsInCareList(', ' CareListView.mount();')+'\n}'
].join('\n');

for(const [name,size,fit,changed] of [
 ['viewport',2367,false,false],['empty',0,false,false],
 ['fit beyond marker limit',120,true,false],['changed filters',5,false,true]
])test('switch while resolving markers - '+name,async()=>{
 const noop=()=>{},element={},center={lat:()=>0,lng:()=>0};
 let release,started,options,list=false,signature='original',summary,reload=0;
 const gate=new Promise(resolve=>release=resolve),busy=new Promise(resolve=>started=resolve);
 const api={suspendModeMap:noop,resumeModeMap:noop,refreshMatch:noop};
 const ctx=vm.createContext({
  CareListMode:{mount:o=>options=o,isList:()=>list,renderSummary:(rows,info)=>summary={rows,info}},
  CareMapExperience:api,CareListView:{sync:noop},CareListAds:{sync:noop},
  CareResultSort:{usesCenter:()=>false},mapReady:true,map:{setCenter:noop,setZoom:noop,getBounds:()=>({hasLatLng:p=>p.lat>=0}),getCenter:()=>center,getZoom:()=>10},
  window:{naver:{maps:{LatLngBounds:class{},LatLng:class{constructor(lat){this.lat=lat}}}}},
  $:()=>element,careFitRevision:0,careMarkerDensityLimit:()=>12,cachedCoord:c=>c,hav:()=>0,
  sortRows:noop,clearQueryMarkers:noop,renderList:noop,showLoading:noop,geocode:noop,
  MapViewportSearch:{resolve:async()=>{started();await gate;return {cancelled:true}}},
  careListSignature:()=>signature,careMatchPending:true,careMatchScope:'전국',careMatchError:false,
  careUnresolvedCount:0,areaRows:[],careMatchRows:[],resultCount:0,selected:new Set(),
  careMapFocus:null,closeDetail:noop,careListMapStarting:false,careListMapState:null,
  clearMapOnlyCareAds:noop,refreshToken:1,careListVersion:0,advancedSearch:null,clearTimeout,refreshTimer:null,
  careViewportResearch:null,hideLoading:noop,careListLocation:null,syncCareListSort:noop,renderNav:noop,
  TYPE:'care',CONFIG:{},PAGE_LIMIT:24,MAP_CANDIDATE_LIMIT:50,refreshCareList:()=>reload++,
  initCareAds:noop,initExpandedCareAds:noop,preserveCareSelectionResults:noop,skipIdleUntil:0,
  requestAnimationFrame:fn=>fn(),naver:{maps:{Event:{trigger:noop}}}
 });
 vm.runInContext(source+'\ninitCareListMode()',ctx);
 const rows=Array.from({length:size},(_,i)=>({i,lat:1,lng:1}));
 ctx.activeCareQuery={current:()=>ctx.refreshToken===1};
 const task=ctx.loadMarkers(fit?rows:[...rows,{i:-1,lat:-1,lng:1}],{fit,regionText:'지도 영역',query:ctx.activeCareQuery});
 await busy;
 if(changed)signature='new';
 options.beforeChange('list');list=true;
 const transition={current:()=>true};
 await options.change('list','map',transition);
 release();assert.ok((await task).cancelled);
 assert.equal(ctx.activeCareQuery.current(),false);
 assert.equal(reload,Number(changed));
 if(changed)return;
 assert.equal(summary.info.scope,'지도 영역');
 assert.deepEqual(Array.from(summary.rows,r=>r.i),rows.map(r=>r.i));
 assert.equal(ctx.resultCount,size);
 let resumed;
 ctx.loadMarkers=(items,params)=>resumed={items,params};
 options.beforeChange('map');list=false;
 await options.change('map','list',transition);
 assert.equal(resumed.items.length,size);
 assert.equal(resumed.params.fit,fit);
});
