import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync,existsSync} from 'node:fs';
const config=readFileSync('care-web-config.js','utf8');
test('data paths stay on the original repository regardless of web origin',()=>{
 const context=vm.createContext({URL});vm.runInContext(config,context);
 for(const path of ['data/care/daycare.json.gz','/data/nhis/manifest.json','data/care-photos/daycare.json.gz?v=1'])assert.equal(context.CareWebConfig.dataUrl(path),'https://softm.github.io/homecare-nationwide-care-services-map/'+path.replace(/^\//,''));
});
test('collectors and backend are excluded',()=>{for(const path of ['data','source-data','services','requirements.txt'])assert.equal(existsSync(path),false,path);});
test('Cloudflare endpoints are retained',()=>{assert.match(readFileSync('care-member-api.mjs','utf8'),/https:\/\/api\.dolbomhannun\.kr/);assert.match(readFileSync('institution-content.js','utf8'),/https:\/\/softm-homecare-pilot\.softm\.workers\.dev/);});

test('production Pages custom domain is retained',()=>{assert.equal(readFileSync('CNAME','utf8').trim(),'dolbomhannun.kr');});

const indexHtml=readFileSync('index.html','utf8');
function shareSearch({list=true,sort='name',source='nhis',native=false,mapReady=true,view='cards'}={}){
 const shared=[],copied=[],input={q:'  행복 요양  ',province:'경기도',city:'광명시',sort};
 const context=vm.createContext({
  URL,location:{href:'https://dolbomhannun.kr/?loginView=secret&token=private&lat=37.123&lng=126.123#private'},
  TYPE:'daycare',CONFIG:{label:'주간보호센터',source},
  $:id=>({value:input[id]}),CareListMode:{isList:()=>list},CareListView:{getView:()=>view},
  gradeFilters:new Set(['B','A']),scoreFilters:new Set(['high']),confidenceFilters:new Set(['high']),vacancyOnly:true,
  advancedSearch:{write(params){params.set('service','visit');}},mapReady,
  map:{getCenter:()=>({lat:()=>37.123456,lng:()=>126.123456}),getZoom:()=>12},
  navigator:native?{share(data){shared.push(data);return Promise.resolve();}}:{},
  copy:(url,message)=>copied.push({url,message})
 });
 const share=indexHtml.match(/function shareState\(\)\{[\s\S]*?\n\}/)?.[0];
 assert.ok(share);
 vm.runInContext(share+'\nshareState();',context);
 return {shared,copied,url:new URL((shared[0]||copied[0]).url)};
}
test('list share uses the existing public search filters, restores list mode, and omits private state and map coordinates',()=>{
 const {url,shared}=shareSearch({native:true});
 assert.equal(shared[0].title,'전국 주간보호센터 목록');
 assert.equal(url.hash,'');
 assert.deepEqual(Object.fromEntries(url.searchParams),{type:'daycare',q:'행복 요양',p:'경기도',c:'광명시',grades:'A,B',scores:'high',conf:'high',vacancy:'1',service:'visit',mode:'list',listView:'cards',sort:'name'});
 const context=vm.createContext({URL});
 vm.runInContext(readFileSync('care-list-mode.js','utf8'),context);
 assert.equal(context.CareListMode.resolveMode(url.href),'list');
});
test('list share uses the existing clipboard fallback and safe non-location sort defaults',()=>{
 for(const [source,expected] of [['nhis','rating'],['hira','name']]){
  const {url,copied}=shareSearch({sort:'distance',source,mapReady:false});
  assert.equal(url.searchParams.get('sort'),expected);
  assert.equal(copied[0].message,'공유 링크를 복사했습니다.');
  assert.equal(url.searchParams.has('lat'),false);
 }
});
test('map share still preserves map center and zoom and map title',()=>{
 const {url,shared}=shareSearch({list:false,native:true});
 assert.equal(shared[0].title,'전국 주간보호센터 지도');
 assert.equal(url.searchParams.get('share'),'map');
 assert.equal(url.searchParams.get('lat'),'37.12346');
 assert.equal(url.searchParams.get('lng'),'126.12346');
 assert.equal(url.searchParams.get('z'),'12');
 assert.equal(url.searchParams.has('mode'),false);
});
test('list share button is connected to the map share handler and visible in list search only',()=>{
 assert.match(indexHtml,/<div class="list-head"><h2>검색한 기관<\/h2><button type="button" id="listShareBtn"/);
 assert.match(indexHtml,/\$\('shareBtn'\)\.onclick=shareState;\$\('listShareBtn'\)\.onclick=shareState;/);
 const css=readFileSync('care-list-mode.css','utf8');
 assert.match(css,/\.care-list-share-btn \{ display:none!important; \}/);
 assert.ok(css.includes('body.care-map-page[data-care-mode="list"]:not([data-care-workspace="saved"]) .results .list-head .care-list-share-btn'));
});

const listViewSource=readFileSync('care-list-view.js','utf8');
function readListView(url,saved){
 const context=vm.createContext({URL,location:{href:url},sessionStorage:{getItem:()=>saved}});
 vm.runInContext(listViewSource,context);
 return context.CareListView.getView();
}
test('all list view modes survive sharing and take priority over recipients local preference',()=>{
 for(const view of ['cards','rows','compact']){
  const {url}=shareSearch({view});
  assert.equal(url.searchParams.get('listView'),view);
  assert.equal(readListView(url.href,view==='cards'?'compact':'cards'),view);
 }
 assert.equal(readListView('https://dolbomhannun.kr/?mode=list&listView=invalid','rows'),'rows');
 assert.equal(readListView('https://dolbomhannun.kr/?mode=list','compact'),'compact');
 assert.equal(readListView('https://dolbomhannun.kr/?mode=map&listView=rows','cards'),'cards');
 assert.equal(shareSearch({list:false,view:'rows'}).url.searchParams.has('listView'),false);
});
test('metric popup uses the common dialog and intercepts the metric without expanding the card',()=>{
 const source=readFileSync('care-list-summary.mjs','utf8');
 const css=readFileSync('care-list-summary.css','utf8');
 assert.match(source,/metricDialog.className = 'hc-dialog care-list-metric-dialog'/);
 assert.match(source,/event.preventDefault\(\);\s*event.stopPropagation\(\);\s*openMetricDialog\(node, details\)/);
 assert.match(source,/details.open = false/);
 assert.match(source,/aria-haspopup', 'dialog'/);
 assert.match(source,/dialog.showModal\(\)/);
 assert.doesNotMatch(source,/scrollIntoView|care-list-expanded-panel/);
 assert.doesNotMatch(css,/content:'(?:펼치기|접기)/);
 assert.match(css,/position:fixed; inset:0; margin:auto/);
 assert.match(readFileSync('care-cost-preview.js','utf8'),/!event.target.closest\('\[data-list-summary\]'\)/);
});

test('metric popup reuses original contents, restores trigger focus without scrolling and does not restore stale data',()=>{
 const source=readFileSync('care-list-summary.mjs','utf8');
 const section=source.slice(source.indexOf('const metricDetailsSelector'),source.indexOf('function compactMetrics'));
 function element(){
  return {childNodes:[],attributes:{},events:{},isConnected:true,open:false,
   append(...nodes){for(const n of nodes){if(n.parentElement)n.parentElement.childNodes=n.parentElement.childNodes.filter(c=>c!==n);n.parentElement=this;this.childNodes.push(n);}},
   replaceChildren(...nodes){this.childNodes.forEach(n=>n.parentElement=null);this.childNodes=[];this.append(...nodes);},
   setAttribute(k,v){this.attributes[k]=v;},removeAttribute(k){delete this.attributes[k];},
   addEventListener(k,v){this.events[k]=v;},focus(options){this.focusOptions=options;}
  };
 }
 const dialog=element(),fields=new Map();
 dialog.querySelector=selector=>{if(!fields.has(selector))fields.set(selector,element());return fields.get(selector);};
 dialog.showModal=()=>{dialog.open=true;};
 dialog.close=()=>{dialog.open=false;};
 dialog.getBoundingClientRect=()=>({left:10,right:110,top:10,bottom:110});
 const context=vm.createContext({document:{createElement:()=>dialog,body:element()}});
 vm.runInContext(section+'\nglobalThis.metricTest={openMetricDialog,closeMetricDialog,cleanListDetails};',context);
 const host={isConnected:true,dataset:{listSummary:JSON.stringify({row:{n:'행복센터'}})}};
 const details=element(),summary=element(),content=element();
 details.matches=()=>true;details.querySelector=()=>summary;details.append(summary,content);
 summary.querySelector=selector=>selector.includes('span')?{textContent:'월 예상 비용'}:{textContent:'37만원'};
 const {openMetricDialog,cleanListDetails}=context.metricTest;
 openMetricDialog(host,details);
 assert.equal(details.open,false);
 assert.equal(dialog.open,true);
 assert.equal(details.childNodes.length,1);
 assert.equal(fields.get('[data-metric-content]').childNodes[0],content);
 assert.equal(fields.get('#careListMetricTitle').textContent,'월 예상 비용 상세');
 assert.equal(fields.get('[data-metric-institution]').textContent,'행복센터');
 fields.get('[data-metric-close]').events.click();
 assert.equal(dialog.open,false);
 assert.equal(details.childNodes[1],content);
 assert.equal(summary.focusOptions.preventScroll,true);
 openMetricDialog(host,details);
 dialog.events.cancel({preventDefault(){}});
 assert.equal(details.childNodes[1],content);
 openMetricDialog(host,details);
 dialog.events.click({target:dialog,clientX:50,clientY:50});
 assert.equal(dialog.open,true);
 dialog.events.click({target:dialog,clientX:1,clientY:1});
 assert.equal(dialog.open,false);
 assert.equal(details.childNodes[1],content);
 openMetricDialog(host,details);
 const latest=element();details.append(latest);
 cleanListDetails();
 assert.equal(dialog.open,false);
 assert.equal(details.childNodes.length,2);
 assert.equal(details.childNodes[1],latest);
});
