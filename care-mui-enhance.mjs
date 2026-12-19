// Progressive MUI enhancement: existing forms and event handlers remain authoritative.
const urls=['https://unpkg.com/react@18.3.1/umd/react.production.min.js','https://unpkg.com/react-dom@18.3.1/umd/react-dom.production.min.js','https://unpkg.com/@mui/material@5.16.14/umd/material-ui.production.min.js'];
let ready;
function script(src){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.crossOrigin='anonymous';s.onload=resolve;s.onerror=()=>reject(new Error('라이브러리 로딩 실패: '+src));document.head.append(s);});}
function libraries(){return ready??=urls.reduce((p,url)=>p.then(()=>script(url)),Promise.resolve()).then(()=>{const {React,ReactDOM,MaterialUI:M}=globalThis;if(!React||!ReactDOM||!M)throw Error('MUI unavailable');return {React,ReactDOM,M,theme:M.createTheme({palette:{primary:{main:'#087f69'}},typography:{fontFamily:'Pretendard, sans-serif'},shape:{borderRadius:12}})};});}
const mounted=new Map();
function mount(original,render,lib){if(mounted.has(original))return;const {React,ReactDOM,M,theme}=lib,h=React.createElement;const slot=document.createElement('span');slot.className='care-mui-slot';slot.style.display='block';original.after(slot);const root=ReactDOM.createRoot(slot);const paint=()=>root.render(h(M.ThemeProvider,{theme},render(h,M)));mounted.set(original,{root,slot,paint});paint();original.style.display='none';}
function scan(lib){
 for(const [node,entry] of mounted){if(!node.isConnected){entry.root.unmount();entry.slot.remove();mounted.delete(node);}}
 const nav=document.getElementById('mypageNavigation');
 if(nav&&!nav.hidden){mount(nav,(h,M)=>h(M.Tabs,{value:nav.querySelector('[aria-selected=true]')?.id||'mypageShareTab',onChange:(_,id)=>document.getElementById(id)?.click(),variant:'fullWidth','aria-label':'마이페이지'},...Array.from(nav.querySelectorAll('button:not([hidden])')).map(b=>h(M.Tab,{key:b.id,value:b.id,label:b.textContent,icon:h(M.SvgIcon,null,h('path',{d:b.id==='mypageInboxTab'?'M3 4h18v16H3zm2 2v8h4l2 3h2l2-3h4V6z':(b.id==='mypageRecordsTab'||b.id==='mypageReviewTab'||b.id==='mypageInstitutionsTab')?'M5 3h14v18H5zm2 2v14h10V5zm2 3h6v2H9zm0 4h6v2H9z':'M18 16a3 3 0 0 0-2.5 1.3L8.9 13a4 4 0 0 0 0-2l6.6-4.3A3 3 0 1 0 15 5L8 9a4 4 0 1 0 0 6l7 4a3 3 0 1 0 3-3z'})),iconPosition:'start',sx:{minHeight:56,fontWeight:800}}))),lib);}
 if(nav&&mounted.has(nav)){const entry=mounted.get(nav);entry.slot.hidden=nav.hidden;entry.paint();}
 for(const tabs of document.querySelectorAll('#hcContent .mypage-tabs')){
  mount(tabs,(h,M)=>h(M.Tabs,{value:tabs.querySelector('[aria-selected=true]')?.dataset.kind||'detail',onChange:(_,key)=>Array.from(tabs.querySelectorAll('button')).find(b=>b.dataset.kind===key)?.click(),variant:'fullWidth','aria-label':'공유 종류'},...Array.from(tabs.querySelectorAll('button')).map(b=>h(M.Tab,{key:b.dataset.kind,value:b.dataset.kind,label:b.textContent}))),lib);
 }
 const form=document.querySelector('#profileForm');
 if(form&&document.querySelector('#logout'))for(const input of form.querySelectorAll('input:not([type=checkbox])')){
 if(input.hasAttribute('list'))continue;
 mount(input,(h,M)=>h(M.TextField,{fullWidth:true,size:'small',defaultValue:input.value,type:input.type,required:input.required,placeholder:input.placeholder,inputProps:{maxLength:input.maxLength,autoComplete:input.autocomplete,'aria-label':input.parentElement.firstChild?.textContent?.trim()},onChange:e=>{input.value=e.target.value;input.dispatchEvent(new Event('input',{bubbles:true}));}}),lib);
 }
}
export async function enhanceMui(){try{const lib=await libraries();scan(lib);document.documentElement.dataset.muiStatus='ready';let queued=false;new MutationObserver(records=>{if(records.every(r=>r.target.closest?.('.care-mui-slot')||r.type==='childList'&&[...r.addedNodes,...r.removedNodes].every(n=>n.nodeType===1&&n.classList.contains('care-mui-slot'))))return;if(!queued){queued=true;queueMicrotask(()=>{queued=false;scan(lib);});}}).observe(document.getElementById('hcMain'),{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','aria-selected']});}catch(error){document.documentElement.dataset.muiStatus='failed';console.warn('MUI unavailable; native UI retained',error);}}
