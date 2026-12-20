import {ensureRecord,records} from './care-workspace.mjs';
import {syncGuestRecords} from './care-guest-records.mjs';
let panel;
const splitMedia=matchMedia('(max-width: 760px)');
const DEFAULT_SPLIT=56;
const MIN_SPLIT=25;
const MAX_SPLIT=80;

// One divider controls both panes. Pointer capture keeps a touch drag active
// even when it crosses the iframe; the frame retains its own scrolling.
function bindSplit(current){
 const handle=current.querySelector('.care-call-resize');
 const body=document.body;
 let percent=DEFAULT_SPLIT,drag=null;
 const update=value=>{
  percent=Math.round(Math.max(MIN_SPLIT,Math.min(MAX_SPLIT,value)));
  body.style.setProperty('--care-call-height',`${percent}dvh`);
  handle.setAttribute('aria-valuenow',String(percent));
  handle.setAttribute('aria-valuetext',`상담 영역 ${percent}%`);
 };
 const finish=()=>{drag=null;current.classList.remove('is-resizing');};
 handle.addEventListener('pointerdown',event=>{
  if(!splitMedia.matches||!event.isPrimary||event.button!==0)return;
  event.preventDefault();handle.focus({preventScroll:true});
  const height=current.getBoundingClientRect().height;
  drag={id:event.pointerId,y:event.clientY,percent,viewport:height/(percent/100)||window.innerHeight};
  handle.setPointerCapture(event.pointerId);current.classList.add('is-resizing');
 });
 handle.addEventListener('pointermove',event=>{
  if(drag?.id===event.pointerId)update(drag.percent+(drag.y-event.clientY)*100/drag.viewport);
 });
 for(const name of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(name,event=>{if(drag?.id===event.pointerId)finish();});
 handle.addEventListener('keydown',event=>{
  const values={ArrowUp:percent+5,ArrowDown:percent-5,Home:MIN_SPLIT,End:MAX_SPLIT};
  if(!Object.hasOwn(values,event.key))return;event.preventDefault();update(values[event.key]);
 });
 update(DEFAULT_SPLIT);
 return finish;
}
export async function openCallRecord(row,type,phone=''){
 if(panel){const old=panel;panel=null;old.close();old.remove();}
 const previous=document.activeElement;
 // Keep existing answers, status and evaluation; a phone click is only a draft.
 const record=records().find(r=>r.key===`${type}:${row.i}`)||ensureRecord(type,{...row,phone});
 panel=document.createElement('dialog');panel.className='care-call-record';panel.setAttribute('aria-label','상담 기록');
 panel.innerHTML=`<div class="care-call-resize" role="separator" tabindex="0" aria-label="상담 기록 크기 조절" aria-orientation="horizontal" aria-valuemin="${MIN_SPLIT}" aria-valuemax="${MAX_SPLIT}" aria-valuenow="${DEFAULT_SPLIT}"></div><header><strong>상담 기록</strong><button type="button" aria-label="상담 기록 닫기">×</button></header><p role="status">상담 기록을 준비하고 있습니다.</p>`;
 document.body.append(panel);const current=panel;
 const finish=bindSplit(current);
 const close=()=>{finish();current.remove();if(panel!==current)return;panel=null;document.body.classList.remove('care-call-split');document.body.style.removeProperty('--care-call-height');previous?.focus({preventScroll:true});};
 current.addEventListener('close',close,{once:true});current.querySelector('button').onclick=()=>current.close();
 if(splitMedia.matches){document.body.classList.add('care-call-split');current.show();}else{document.body.classList.remove('care-call-split');current.showModal();}
 await syncGuestRecords();if(!current.isConnected)return;
 const frame=document.createElement('iframe');frame.title=`${record.name} 상담 기록`;frame.src='care-record.html?'+new URLSearchParams({key:record.key,embed:'1'});current.querySelector('p').remove();current.querySelector('strong').textContent=record.name+' · 상담 기록';current.append(frame);
}
const css=document.createElement('style');css.textContent=`
.care-call-record{box-sizing:border-box;width:min(880px,calc(100vw - 32px));height:86dvh;max-height:calc(100dvh - 24px);padding:0;border:1px solid #bdd8ce;border-radius:20px;overflow:hidden;z-index:2147482000;background:white;color:#174d40}
.care-call-record[open]{display:flex;flex-direction:column}
.care-call-record::backdrop{background:#12352d66}
.care-call-record header{height:52px;flex:none;box-sizing:border-box;padding:4px 16px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #dce8e3}
.care-call-record header strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;font-size:15px}
.care-call-record button{width:44px;height:44px;padding:0;flex:none;border-radius:10px!important;min-width:44px;min-height:44px;font-size:24px;background:none;border:0;color:inherit}
.care-call-record iframe{display:block;width:100%;flex:1;min-height:0;border:0}
.care-call-record>p{padding:16px}
.care-call-resize{display:none}
@media(max-width:760px){
 .care-call-split .care-call-record{position:fixed;inset:auto 0 0;margin:0;width:100%;height:var(--care-call-height,56dvh);max-height:var(--care-call-height,56dvh);border-radius:20px 20px 0 0}
 .care-call-split .care-call-resize{display:grid;place-items:center;flex:0 0 28px;cursor:ns-resize;touch-action:none;user-select:none;background:#f4f8f6;border-bottom:1px solid #dce8e3}
 .care-call-resize::before{content:'';width:48px;height:5px;border-radius:99px;background:#86aa9e}
 .care-call-resize:focus-visible{outline:2px solid #087e64;outline-offset:-3px}
 .care-call-record.is-resizing iframe{pointer-events:none}
 body.care-map-page.care-call-split #detailSheet{bottom:var(--care-call-height,56dvh)!important;max-height:calc(100dvh - var(--care-call-height,56dvh))!important;height:auto!important;top:0!important;min-height:0!important}
 .care-call-split .hc-family-detail{padding-bottom:calc(var(--care-call-height,56dvh) + env(safe-area-inset-bottom))}
 .care-call-split>.hc-nav,.care-call-split .hc-family-action-dock{visibility:hidden}
 body.care-map-page.care-call-split #detailSheet #detailActionDock{display:none}
}
`;
css.textContent+='@media(min-width:761px) and (max-width:1000px){body[data-page="care-facility"] .hc-family-action-dock{bottom:calc(70px + env(safe-area-inset-bottom))}}';
 document.head.append(css);
if(new URLSearchParams(location.search).get('embed')==='1'&&parent!==self){document.documentElement.classList.add('care-record-embedded');const style=document.createElement('style');style.textContent='.care-record-embedded .hc-header,.care-record-embedded .hc-nav,.care-record-embedded .hc-footer,.care-record-embedded .hc-intro,.care-record-embedded .rd-back,.care-record-embedded [data-pwa-install]{display:none!important}.care-record-embedded .hc-main{margin:0!important;padding:8px 12px 86px!important;max-width:none}.care-record-embedded .rd-dock{bottom:0!important}.care-record-embedded #hcStatus:empty{display:none}.care-record-embedded .hc-main{width:100%!important}.care-record-embedded .hc-status{margin:0}.care-record-embedded .rd-tabs{margin-top:0}';document.head.append(style);}
else document.addEventListener('click',event=>{
 const link=event.target.closest('a[href^="tel:"]');if(!link||!link.closest('#detailSheet,.hc-family-detail,.hc-family-action-dock'))return;
 let type,id,name,address;
 if(link.closest('#detailSheet')){const url=new URL(document.getElementById('detailFullPage').href);type=url.searchParams.get('type')||'daycare';id=url.searchParams.get('id');name=document.getElementById('detailName')?.textContent;address=document.getElementById('detailAddressText')?.textContent;}
 else{const query=new URLSearchParams(location.search);type=query.get('type')||'daycare';id=query.get('id');name=document.querySelector('.hc-family-identity h1')?.textContent;address=document.querySelector('.hc-family-address-text')?.textContent;}
 if(!id)return;
 if(!matchMedia('(max-width:760px)').matches)event.preventDefault();
 void openCallRecord({i:id,n:name,a:address},type,link.getAttribute('href').slice(4));
},true);
