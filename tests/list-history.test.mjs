import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const page=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const source=page.slice(page.indexOf('function rememberListDetail('),page.indexOf('const listDetailReturn='));
function fixture(){
 let y=390,nav='back_forward',workspace='search',scroll=1500,resize,focus;
 const card={dataset:{id:'B'},isConnected:true,getBoundingClientRect:()=>({top:y}),focus:options=>focus=options.preventScroll};
 const list={querySelectorAll:()=>[card]};
 const doc={body:{dataset:{get careWorkspace(){return workspace}}},querySelectorAll:()=>[card],querySelector:()=>list};
 const history={state:{existing:true},replaceState(next,name,...url){assert.equal(url.length,0);this.state=next}};
 const win=new EventTarget();
 class ResizeObserver{constructor(fn){resize=fn}observe(){}disconnect(){resize=()=>{}}}
 const ctx=vm.createContext({history,window:win,document:doc,areaRows:[{i:'A'},{i:'B'}],TYPE:'daycare',
  CareListSticky:{capture:()=>({scroll,stage:'reading'}),restore:v=>{scroll=v.scroll;assert.equal(v.stage,'reading')},scroller:()=>({get scrollTop(){return scroll}})},
  performance:{getEntriesByType:()=>[{type:nav}]},CareListMode:{isList:()=>true},
  params:new URLSearchParams(),careMatchScope:'전국',$:key=>key==='list'?list:{value:'rating'},
  AbortController,ResizeObserver,requestAnimationFrame:fn=>fn(),cancelAnimationFrame(){},setTimeout(){},clearTimeout(){}});
 win.ResizeObserver=ResizeObserver;
 vm.runInContext(source,ctx);
 return {ctx,history,save:()=>ctx.rememberListDetail('B'),read:()=>ctx.takeListDetail(),
  workspace:v=>workspace=v,nav:v=>nav=v,follow:s=>ctx.followListAnchor(s,()=>true),
  adjust:v=>{y=v;resize();return scroll},stop:()=>win.dispatchEvent(new Event('pointerdown')),focus:()=>focus};
}
test('detail history is single-use, leaves the current URL and unrelated state intact',()=>{
 const f=fixture();f.save();const state=f.read();
 assert.deepEqual([...state.ids],['A','B']);assert.equal(state.anchor,'B');
 assert.equal(state.y,390);assert.equal(state.position.scroll,1500);assert.equal(f.history.state.existing,true);
 assert.equal(f.read(),null);
});
test('ignore saved lists, reloads, expired entries and another service type',()=>{
 const saved=fixture();saved.workspace('saved');saved.save();assert.equal(saved.read(),null);
 for(const change of [f=>f.nav('reload'),f=>f.ctx.TYPE='facility',f=>f.history.state.detailList.time=1]){
  const f=fixture();
  f.save();change(f);assert.equal(f.read(),null);
 }
});
test('delayed card resizing adjusts the selected row until a new gesture',()=>{
 const f=fixture();f.save();f.follow(f.read());assert.equal(f.focus(),true);
 assert.equal(f.adjust(424),1534);f.stop();assert.equal(f.adjust(500),1534);
});
