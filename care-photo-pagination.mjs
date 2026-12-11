// Both full-page and popup galleries render ten photos at a time.
const active=new Map();
function mount(grid){
 const template=grid.querySelector(':scope > template');if(!template)return;
 const items=[...template.content.children];template.remove();
 const sentinel=document.createElement('button');sentinel.type='button';sentinel.className='secondary hc-photo-more';sentinel.style.gridColumn='1 / -1';grid.append(sentinel);
 let shown=0,busy=false;
 const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting))append();},{rootMargin:'0px'});
 function append(){
  if(busy||!grid.isConnected)return;busy=true;
  const end=Math.min(shown+10,items.length);const batch=document.createDocumentFragment();
  items.slice(shown,end).forEach(item=>batch.append(item));grid.insertBefore(batch,sentinel);shown=end;
  sentinel.textContent=`사진 더 보기 (${shown} / ${items.length}장)`;
  if(shown===items.length){observer.disconnect();sentinel.remove();active.delete(grid);}
  busy=false;
  if(shown<items.length){observer.unobserve(sentinel);requestAnimationFrame(()=>{if(grid.isConnected)observer.observe(sentinel);});}
 }
 sentinel.onclick=append;active.set(grid,observer);append();if(shown<items.length)observer.observe(sentinel);
}
function scan(){
 for(const [grid,observer] of active)if(!grid.isConnected){observer.disconnect();active.delete(grid);}
 document.querySelectorAll('[data-photo-pagination]:not([data-photo-pagination-ready])').forEach(grid=>{grid.dataset.photoPaginationReady='true';mount(grid);});
}
function start(){scan();new MutationObserver(scan).observe(document.body,{childList:true,subtree:true});}
if(document.body)start();else document.addEventListener('DOMContentLoaded',start,{once:true});
