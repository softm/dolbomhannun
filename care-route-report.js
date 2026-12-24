/* SOFTM-ROUTE-REPORT 날짜:20261206 : 현재 탐색 결과를 기기 안에서 PNG·PDF로 저장 */
(function(root){
'use strict';
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const icons={report:'M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h7',compare:'M4 4h6v16H4z M14 4h6v16h-6z',route:'M5 5h9a5 5 0 0 1 0 10H9 M12 12l-3 3 3 3',image:'M3 3h18v18H3z M3 17l6-6 4 4 3-3 5 5',pdf:'M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h5'};
function icon(name){return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]||icons.report}"/></svg>`;}
// SOFTM-REPORT-TILES 날짜:20261211 : 실제 표시한 네이버 지도 타일과 동일한 경계에 경로를 투영해 PNG·PDF에 함께 저장.
async function routeMap(result,options={}){
 const sourceMap=options.map,maps=root.naver?.maps;
 if(!sourceMap||!maps?.Map)throw new Error('지도를 표시한 뒤 보고서를 다시 만들어 주세요.');
 const valid=p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1]);
 const path=(result.path||[]).filter(valid);if(path.length<2)throw new Error('경로를 다시 탐색해 주세요.');
 const markers=[{point:result.origin.point,label:'출발'},...result.stops.map((stop,i)=>({point:stop.point,label:String(i+1)}))];
 // Render a separate landscape map so exports never inherit a phone viewport.
 const host=document.createElement('div');host.dataset.reportMap='';host.setAttribute('aria-hidden','true');
 host.style.cssText='position:fixed;left:-20000px;top:0;width:976px;height:590px;min-width:976px;max-width:none;pointer-events:none';document.body.append(host);
 let map;
 try{
 map=new maps.Map(host,{center:sourceMap.getCenter(),zoom:sourceMap.getZoom(),mapTypeId:sourceMap.getMapTypeId(),zoomControl:false,mapTypeControl:false,scaleControl:false});
 const reportBounds=new maps.LatLngBounds();[...path.map(([lng,lat])=>({lng,lat})),...markers.map(m=>m.point)].forEach(p=>reportBounds.extend(new maps.LatLng(p.lat,p.lng)));
 map.fitBounds(reportBounds,{top:55,right:55,bottom:55,left:55});
 const visibleTiles=()=>{const box=host.getBoundingClientRect();return [...host.querySelectorAll('img')].filter(img=>{const r=img.getBoundingClientRect();return img.naturalWidth>=128&&img.naturalHeight>=128&&r.width>=128&&r.height>=128&&r.right>box.left&&r.left<box.right&&r.bottom>box.top&&r.top<box.bottom&&getComputedStyle(img).visibility!=='hidden'&&getComputedStyle(img).display!=='none';});};
 let previous='',stable=0,tiles=[];
 for(let attempt=0;attempt<80;attempt++){
  await new Promise(resolve=>setTimeout(resolve,100));tiles=visibleTiles();
  const signature=tiles.map(img=>{const r=img.getBoundingClientRect();return [img.currentSrc||img.src,r.x,r.y,r.width,r.height].join(',');}).join('|');
  const box=host.getBoundingClientRect(),pending=[...host.querySelectorAll('img')].some(img=>{const r=img.getBoundingClientRect();return r.width>=128&&r.height>=128&&r.right>box.left&&r.left<box.right&&r.bottom>box.top&&r.top<box.bottom&&(!img.complete||!img.naturalWidth);});
  stable=!pending&&signature&&signature===previous?stable+1:0;previous=signature;if(stable>=4)break;
 }
 if(!tiles.length||stable<4)throw new Error('지도 이미지가 아직 준비되지 않았습니다. 지도가 모두 표시된 후 다시 시도해 주세요.');
 const box=host.getBoundingClientRect(),bounds=map.getBounds(),sw=bounds.getSW(),ne=bounds.getNE();
 const snapshots=tiles.map(img=>({src:img.currentSrc||img.src,rect:img.getBoundingClientRect()}));
 let images=[];
 try{
  images=await Promise.all(snapshots.map(async tile=>{
   const image=new Image();image.crossOrigin='anonymous';
   await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('timeout')),10000);image.onload=()=>{clearTimeout(timer);resolve();};image.onerror=()=>{clearTimeout(timer);reject(new Error('tile'));};image.src=tile.src;});return {...tile,image};
  }));
 }catch{throw new Error('지도 이미지를 불러오지 못했습니다. 네트워크 연결을 확인한 뒤 다시 시도해 주세요.');}
 const width=976,height=620,footer=30,scale=Math.min(width/box.width,(height-footer)/box.height),dx=(width-box.width*scale)/2,dy=(height-footer-box.height*scale)/2;
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const g=canvas.getContext('2d');g.fillStyle='#eff5f2';g.fillRect(0,0,width,height);
 g.save();g.beginPath();g.rect(dx,dy,box.width*scale,box.height*scale);g.clip();
 images.forEach(({image,rect})=>g.drawImage(image,dx+(rect.left-box.left)*scale,dy+(rect.top-box.top)*scale,rect.width*scale,rect.height*scale));
 const mercator=lat=>Math.log(Math.tan(Math.PI/4+lat*Math.PI/360)),north=mercator(ne.lat()),south=mercator(sw.lat());
 const point=([lng,lat])=>[dx+(lng-sw.lng())/(ne.lng()-sw.lng())*box.width*scale,dy+(north-mercator(lat))/(north-south)*box.height*scale];
 function road(color,w){g.beginPath();path.forEach((p,i)=>{const [x,y]=point(p);i?g.lineTo(x,y):g.moveTo(x,y);});g.strokeStyle=color;g.lineWidth=w;g.lineJoin='round';g.lineCap='round';g.stroke();}road('#fff',10);road('#175cb5',6);
 markers.forEach((m,i)=>{const [x,y]=point([m.point.lng,m.point.lat]);g.beginPath();g.arc(x,y,i===0?24:20,0,Math.PI*2);g.fillStyle=i===0?'#173f6b':'#176c58';g.fill();g.lineWidth=3;g.strokeStyle='#fff';g.stroke();g.font='bold 20px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fff';g.fillText(m.label,x,y);});g.restore();
 g.textAlign='left';g.textBaseline='alphabetic';g.font='16px sans-serif';g.fillStyle='#24493b';g.fillText('© NAVER Corp. · 실제 탐색 경로 · 번호는 방문 순서',16,height-9);
 try{canvas.toDataURL('image/png');}catch{throw new Error('지도 이미지 저장이 제한되었습니다. 다시 시도해 주세요.');}
 return canvas;
 }finally{try{map?.destroy();}finally{host.remove();}}
}
// Keep the current comparison layout, with a more compact download size.
const COMPARISON_REPORT_SCALE=1;
async function comparisonCanvas(node,title,highRes=false){
 if(!node)throw new Error('비교표를 다시 연 뒤 보고서를 만들어 주세요.');
 if(!root.htmlToImage)await import('./assets/vendor/html-to-image-1.11.13.js');
 await document.fonts.ready;
 const holder=document.createElement('section'),clone=node.cloneNode(true);
 const columns=Number(node.querySelector('.care-compare-matrix')?.style.getPropertyValue('--care-compare-count')||0);
 const width=Math.max(node.scrollWidth,columns?180+columns*580:760);
 holder.style.cssText=`position:absolute;left:-30000px;top:0;width:${width}px;background:white;pointer-events:none`;holder.setAttribute('aria-hidden','true');
 clone.style.cssText+=`;width:${width}px;max-width:none;max-height:none;height:auto;overflow:visible`;
 const originalFields=[...node.querySelectorAll('input,select,textarea')];clone.querySelectorAll('input,select,textarea').forEach((field,i)=>{const source=originalFields[i];if(source){field.value=source.value;if(field.type==='checkbox')field.checked=source.checked;}});
 clone.querySelectorAll('dialog,[data-cost-settings-open]').forEach(node=>node.remove());
 clone.querySelectorAll('details').forEach(detail=>detail.open=true);
 clone.querySelectorAll('.care-cost-table-scroll').forEach(table=>{table.style.overflow='visible';table.style.maxWidth='none';});
 clone.querySelectorAll('.care-cost-calculation table').forEach(table=>{table.style.width='100%';table.style.minWidth='0';});
 holder.append(clone);document.body.append(holder);
 let image;try{image=await root.htmlToImage.toCanvas(clone,{backgroundColor:'#ffffff',pixelRatio:highRes?Math.max(2,2480/width):2,width,height:clone.scrollHeight,preferredFontFormat:'woff2'});}finally{holder.remove();}
 const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height+132;
 const ctx=canvas.getContext('2d');ctx.fillStyle='#164d45';ctx.fillRect(0,0,canvas.width,132);ctx.fillStyle='#fff';ctx.font='bold 32px Pretendard, sans-serif';ctx.fillText(title,24,56);ctx.font='20px Pretendard, sans-serif';ctx.fillText(new Date().toLocaleString('ko-KR'),24,95);ctx.drawImage(image,0,132);
 const compact=document.createElement('canvas');compact.width=Math.round(canvas.width*COMPARISON_REPORT_SCALE);compact.height=Math.round(canvas.height*COMPARISON_REPORT_SCALE);
 const compactContext=compact.getContext('2d');compactContext.imageSmoothingQuality='high';compactContext.drawImage(canvas,0,0,compact.width,compact.height);
 return compact;
}
function comparisonPages(canvas,node,highRes=false){
 const output=[],width=highRes?2480:1120,height=highRes?3508:1584,padding=highRes?53:24,scale=(width-padding*2)*COMPARISON_REPORT_SCALE/canvas.width,available=(height-padding*2)/scale;
 const bounds=node.getBoundingClientRect(),ratio=(canvas.width/node.scrollWidth);
 const breaks=[...node.querySelectorAll('.care-compare-matrix')].map(row=>132*COMPARISON_REPORT_SCALE+(row.getBoundingClientRect().bottom-bounds.top)*ratio);
 let top=0;
 while(top<canvas.height){
  let bottom=Math.min(canvas.height,top+available);
  if(bottom<canvas.height){const boundary=breaks.filter(y=>y>top+available*.25&&y<=bottom).at(-1);if(boundary)bottom=boundary;}
  const page=document.createElement('canvas');page.width=width;page.height=height;const ctx=page.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);ctx.drawImage(canvas,0,top,canvas.width,bottom-top,(width-canvas.width*scale)/2,padding,canvas.width*scale,(bottom-top)*scale);output.push(page);top=bottom;
 }
 return output;
}
async function routeComparisonPages(result,rows,options){
 if(!root.CareComparisonWorkspace)throw new Error('비교표를 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.');
 const ordered=result?result.stops.map(stop=>rows.find(row=>String(row.i)===String(stop.id))).filter(Boolean):rows,output=[];
 const host=document.createElement('section');host.style.cssText='position:fixed;left:-20000px;top:0;width:1000px;background:white;pointer-events:none';host.setAttribute('aria-hidden','true');document.body.append(host);
 try{
  for(let start=0;start<ordered.length;start+=3){
   const group=ordered.slice(start,start+3),type=options.type||new URL(location.href).searchParams.get('type')||'daycare';
   host.innerHTML=root.CareComparisonWorkspace.render({rows:group,type,allowSingle:true});
   await root.CareComparisonWorkspace.mountCosts(host,{type,rows:group});
   root.CareComparisonWorkspace.highlightMetrics(host.querySelector('.care-compare-workspace'));
   const table=host.querySelector('.care-compare-main');
   output.push(...comparisonPages(await comparisonCanvas(table,`방문기관 비교표 · ${start+1}–${start+group.length} / ${ordered.length}곳`,options.highRes),table,options.highRes));
  }
  return output;
 }finally{host.remove();}
}

// Detail reports retain the existing DOM layout; comparison exports use their original renderer.
function isDetailCapture(node){return node?.id==='detailSheet'||node?.matches?.('.hc-family-detail');}
function detailPageRanges(height,limit,boundaries,blocked=[]){
 const ranges=[];let top=0;
 while(top<height){let bottom=Math.min(height,top+limit);
  if(bottom<height){const safe=boundaries.filter(y=>y>top+limit*.25&&y<=bottom&&!blocked.some(([a,b])=>a<y&&y<b)).at(-1);if(safe!==undefined)bottom=safe;else{const crossing=blocked.filter(([a,b])=>a>top&&a<bottom&&b>bottom).map(([a])=>a);if(crossing.length)bottom=Math.min(...crossing);}}
  ranges.push([top,bottom]);top=bottom;
 }return ranges;
}
async function detailLayoutCapture(node,highRes){
 if(!node||node.nodeType!==1)throw new Error('기관 보고서 데이터를 준비하지 못했습니다.');
 if(!root.htmlToImage)await import('./assets/vendor/html-to-image-1.11.13.js');
 await document.fonts.ready;
 const holder=document.createElement('div'),clone=node.cloneNode(true),width=760;
 holder.style.cssText='position:fixed;left:-30000px;top:0;width:760px;background:white;pointer-events:none';
 holder.setAttribute('aria-hidden','true');
 clone.style.cssText+=';position:static!important;transform:none!important;inset:auto!important;width:760px!important;max-width:none!important;height:auto!important;max-height:none!important;overflow:visible!important;display:block!important;visibility:visible!important;box-sizing:border-box!important;padding:16px!important';
 clone.hidden=false;
 const sources=[...node.querySelectorAll('*')],targets=[...clone.querySelectorAll('*')];
 sources.forEach((source,i)=>{const target=targets[i];if(!target)return;
 if(source.tagName==='IMG'){target.removeAttribute('srcset');target.loading='eager';target.src=source.currentSrc||source.src;}
 if(source.matches('input,select,textarea')){const value=source.tagName==='SELECT'?source.selectedOptions[0]?.textContent:source.value;const span=document.createElement('span');span.textContent=value||'';target.replaceWith(span);}
 });
 clone.querySelectorAll('button,[role="button"],dialog,iframe,script,nav,[hidden],.hc-family-report-row,.care-detail-icon-actions,[data-facility-map],.hc-family-hero-empty').forEach(el=>el.remove());
 clone.querySelectorAll('details').forEach(el=>el.open=true);
 clone.querySelectorAll('section,article,div,table,tbody').forEach(el=>{el.style.maxHeight='none';if(el.scrollHeight>el.clientHeight||el.matches('.care-cost-table-scroll'))el.style.overflow='visible';if(el.matches('.care-cost-table-scroll'))el.style.maxWidth='none';});
 clone.querySelectorAll('table').forEach(el=>{el.style.width='100%';el.style.minWidth='0';});
 holder.append(clone);document.body.append(holder);
 try{
  clone.querySelectorAll('section,article,div,table,tbody').forEach(el=>{if(el.scrollHeight>el.clientHeight)el.style.overflow='visible';});
  clone.querySelectorAll('tr').forEach(tr=>{if(!tr.innerText.replace(/[\s·.\-—]/g,''))tr.remove();});
  await Promise.all([...clone.querySelectorAll('img')].map(async img=>{
   try{const url=new URL(img.src,location.href);if(url.origin!==location.origin&&url.protocol!=='data:'&&url.protocol!=='blob:'){const response=await fetch(url,{mode:'cors',signal:AbortSignal.timeout(4000)});if(!response.ok)throw Error('image');const blob=await response.blob();img.src=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});}await Promise.race([img.decode(),new Promise((_,reject)=>setTimeout(()=>reject(Error('image timeout')),4000))]);}catch{const figure=img.closest('figure');if(figure)figure.remove();else img.remove();}
  }));
  clone.querySelectorAll('section').forEach(section=>{if(!section.querySelector('figure')&&section.querySelector('h2')?.textContent==='기관 등록사진')section.remove();});
  const height=Math.ceil(clone.scrollHeight),rect=clone.getBoundingClientRect();
  if(height<=0)throw Error('출력할 기관 정보가 없습니다.');
  const bounds=el=>{const r=el.getBoundingClientRect();return [Math.max(0,Math.floor(r.top-rect.top)),Math.ceil(r.bottom-rect.top)];};
  const blocked=[...clone.querySelectorAll('tr,article,figure,.hc-family-section-title')].map(bounds).filter(([a,b])=>b>a&&b-a<1000);
  const boundaries=[...new Set([...clone.querySelectorAll('section,article,tr,figure')].map(el=>bounds(el)[1]).filter(y=>y>0&&y<height))].sort((a,b)=>a-b);
  const ratio=highRes?2374/width:Math.min(2,Math.sqrt(24000000/(width*height)),16000/height);
  const ranges=highRes?detailPageRanges(height,Math.floor(3402/ratio),boundaries,blocked):[[0,height]];
  const output=[];
  for(const [top,bottom] of ranges){
   const frame=document.createElement('div');frame.style.cssText='width:760px;height:'+(bottom-top)+'px;overflow:hidden;background:white;position:relative';
   const copy=clone.cloneNode(true);copy.style.setProperty('position','absolute','important');copy.style.setProperty('top',-top+'px','important');copy.style.setProperty('left','0','important');frame.append(copy);holder.append(frame);
   try{const canvas=await root.htmlToImage.toCanvas(frame,{backgroundColor:'#ffffff',width,height:bottom-top,pixelRatio:ratio,preferredFontFormat:'woff2',skipAutoScale:true,imagePlaceholder:'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='});
    if(highRes){const page=document.createElement('canvas');page.width=2480;page.height=3508;const ctx=page.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,2480,3508);ctx.drawImage(canvas,53,53);output.push(page);}else output.push(canvas);
   }finally{frame.remove();}
  }return output;
 }finally{holder.remove();}
}

async function pages(result,rows,options={}){
 if(options.detailLayout)return detailLayoutCapture(options.capture,options.highRes);
 if(options.detailText){options={...options,capture:null,lines:options.detailText};}
 if(options.capture)return comparisonPages(await comparisonCanvas(options.capture,options.title,options.highRes),options.capture,options.highRes);
 await document.fonts.ready;
 const output=[];let c,ctx,y;
 function page(){c=document.createElement('canvas');c.width=options.highRes?2480:1120;c.height=options.highRes?3508:1584;ctx=c.getContext('2d');if(options.highRes)ctx.scale(c.width/1120,c.height/1584);ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#176c58';ctx.fillRect(0,0,c.width,12);y=82;output.push(c);}
 function line(value,{size=26,bold=false,color='#273d36'}={}){
  ctx.font=`${bold?700:400} ${size}px Pretendard, sans-serif`;let text='';const lines=[];
  for(const ch of String(value??'')){if(ch==='\n'||ctx.measureText(text+ch).width>976){lines.push(text);text=ch==='\n'?'':ch;}else text+=ch;}lines.push(text);
  for(const row of lines){if(y+size*1.6>1480){page();ctx.font=`${bold?700:400} ${size}px Pretendard, sans-serif`;}ctx.fillStyle=color;ctx.fillText(row,72,y);y+=size*1.6;}
 }
 page();line(options.title||(result?'돌봄한눈 · 방문 경로 보고서':'돌봄한눈 · 담은기관 보고서'),{size:40,bold:true});line(new Date().toLocaleString('ko-KR'),{size:20,color:'#65776f'});y+=24;
 if(!result){
  if(options.detailRows?.length){
   for(const row of options.detailRows){
    const label=String(row[0]||''),value=String(row[1]||'');
    ctx.font='24px Pretendard, sans-serif';
    const wrap=(text,max)=>{const out=[];let part='';for(const ch of text){if(ch==='\n'||ctx.measureText(part+ch).width>max){out.push(part);part='';}if(ch!=='\n')part+=ch;}out.push(part);return out;};
    const labels=wrap(label,250),values=wrap(value,680);
    const count=Math.max(labels.length,values.length);
    for(let start=0;start<count;){
     if(y+72>1480)page();
     const n=Math.min(count-start,Math.max(1,Math.floor((1480-y-24)/34)));
     const h=n*34+24;
     ctx.fillStyle='#edf5f2';ctx.fillRect(72,y,280,h);
     ctx.fillStyle='#fff';ctx.fillRect(352,y,696,h);
     ctx.strokeStyle='#b8cbc5';ctx.lineWidth=1;ctx.strokeRect(72,y,976,h);ctx.strokeRect(72,y,280,h);
     ctx.font='24px Pretendard, sans-serif';ctx.fillStyle='#273d36';
     for(let i=0;i<n;i++){ctx.fillText(labels[start+i]||'',84,y+32+i*34);ctx.fillText(values[start+i]||'',364,y+32+i*34);}
     y+=h;start+=n;
    }
   }
  }else if(options.lines)options.lines.forEach(text=>line(text,{size:24}));
  else{line(`담은 기관 ${rows.length}곳`,{size:30,bold:true});rows.forEach((row,i)=>{line(`${i+1}. ${row.n}`,{bold:true});line(row.a||'주소 미확인',{size:23});line(`전화: ${row.tel||row.phone||'미확인'} · 평가: ${row.g||row.ev?.grade||'미확인'}`,{size:23});if(root.CareFiveA?.streak(row))line(root.CareFiveA.streakLabel(row)+' · 정기평가 '+row.regularAYears.join(', '),{size:22});if(root.CareFiveA?.count(row))line(root.CareFiveA.label(row)+' · 공단 2009~2023년',{size:22});y+=20;});line('경로 미탐색 · 거리와 예상 시간은 포함하지 않습니다.',{size:21,color:'#65776f'});}if(!options.detailText)output.push(...await routeComparisonPages(null,rows,options));return output;
 }
 line(`${(result.distance/1000).toFixed(1)} km · 약 ${Math.round(result.duration/60000)}분 · ${result.stops.length}곳 방문`,{size:32,bold:true});line(`출발: ${result.origin.label}`);y+=20;
 line('방문 경로 지도',{size:30,bold:true});
 const map=await routeMap(result,options);if(y+map.height>1480)page();ctx.drawImage(map,72,y);y+=map.height+48;
 line('방문 순서',{size:30,bold:true});
 result.stops.forEach((stop,i)=>{const row=rows.find(row=>String(row.i)===String(stop.id));line(`${i+1}. ${stop.name}`,{bold:true});if(row?.a)line(row.a,{size:23,color:'#65776f'});if(root.CareFiveA?.streak(row))line(root.CareFiveA.streakLabel(row)+' · 정기평가 '+row.regularAYears.join(', '),{size:22});if(root.CareFiveA?.count(row))line(root.CareFiveA.label(row)+' · 공단 2009~2023년',{size:22});y+=14;});
 if(result.optimization?.requested){y+=14;line(result.optimization.changed?'최적경로 적용 · 방문 순서 변경':'최적경로 적용 · 방문 순서 유지',{bold:true});if(result.optimization.changed){line('변경 전: '+result.optimization.before.map(x=>x.name).join(' → '),{size:23});line('변경 후: '+result.optimization.after.map(x=>x.name).join(' → '),{size:23});}}
 y+=20;line('자동차 경로 기준의 예상 거리·시간입니다. 실제 교통상황에 따라 달라질 수 있습니다.',{size:21,color:'#65776f'});
 output.push(...await routeComparisonPages(result,rows,options));
 output.forEach((canvas,i)=>{const g=canvas.getContext('2d');g.font='20px sans-serif';g.fillStyle='#65776f';g.save();g.setTransform(canvas.width/1120,0,0,canvas.height/1584,0,0);g.fillText(`돌봄한눈 · ${i+1} / ${output.length}`,72,1536);g.restore();});return output;
}
async function pdf(images){
 const enc=new TextEncoder(),parts=[],offsets=[0];let length=0;const add=x=>{const data=typeof x==='string'?enc.encode(x):x;parts.push(data);length+=data.length;};
 const object=(id,data)=>{offsets[id]=length;add(`${id} 0 obj\n`);add(data);add('\nendobj\n');};
 add('%PDF-1.4\n');object(1,'<< /Type /Catalog /Pages 2 0 R >>');object(2,`<< /Type /Pages /Count ${images.length} /Kids [${images.map((_,i)=>`${3+i*3} 0 R`).join(' ')}] >>`);
 for(let i=0;i<images.length;i++){
 const canvas=images[i],id=3+i*3;
 object(id,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im ${id+1} 0 R >> >> /Contents ${id+2} 0 R >>`);
 const rgba=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
 const rgb=new Uint8Array(canvas.width*canvas.height*3);
 for(let j=0,k=0;j<rgba.length;j+=4){rgb[k++]=rgba[j];rgb[k++]=rgba[j+1];rgb[k++]=rgba[j+2];}
 const compressed=typeof CompressionStream==='function';
 const bytes=compressed?new Uint8Array(await new Response(new Blob([rgb]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()):rgb;
 offsets[id+1]=length;add(`${id+1} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 ${compressed?'/Filter /FlateDecode':''} /Length ${bytes.length} >>\nstream\n`);add(bytes);add('\nendstream\nendobj\n');
 const stream='q 595.28 0 0 841.89 0 0 cm /Im Do Q';object(id+2,`<< /Length ${enc.encode(stream).length} >>\nstream\n${stream}\nendstream`);
 }
 const start=length;add(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);for(const offset of offsets.slice(1))add(`${String(offset).padStart(10,'0')} 00000 n \n`);add(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`);return new Blob(parts,{type:'application/pdf'});
}
async function download(result,rows,format,options){
 const progress=options.progress||(()=>{});
 const stage=async(n,label)=>{progress(n,label);await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));};
 await stage(2,'고해상도 보고서 생성 중');
 let blob;
 if(options.detailLayout){const sheets=await detailLayoutCapture(options.capture,format==='pdf');await stage(3,'PDF·이미지 파일 변환 중');blob=format==='pdf'?await pdf(sheets):await new Promise(resolve=>sheets[0].toBlob(resolve,'image/png'));}
 else if(options.capture&&!options.detailText&&format==='png'){const canvas=await comparisonCanvas(options.capture,options.title);blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));}
 else{const sheets=await pages(result,rows,{...options,highRes:format==='pdf'});await stage(3,'PDF·이미지 파일 변환 중');if(format==='pdf')blob=await pdf(sheets);else{const c=document.createElement('canvas');c.width=1120;c.height=1584*sheets.length;const ctx=c.getContext('2d');sheets.forEach((page,i)=>ctx.drawImage(page,0,i*1584));blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));}}
 if(!blob)throw new Error('파일을 만들지 못했습니다.');
 await stage(4,'파일 저장 및 공유 중');
 const {saveBlob}=await import('./care-member-api.mjs');
 const now=new Date(),date=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
 await saveBlob(blob,`돌봄한눈_${(options.detailLayout||options.detailText)?'기관상세보고서':options.capture?'비교보고서':'방문보고서'}_${date}.${format}`,{share:true});
}
// SOFTM-REPORT-MAP 날짜:20261210 : 로드된 지도 타일을 복사해 실제 지도와 경로를 브라우저 PDF에 유지
function printReport(result,rows){
 const map=document.getElementById('naverMap');if(!map||!map.clientWidth)throw new Error('지도를 표시한 뒤 보고서를 열어 주세요.');
 const report=window.open('','_blank');if(!report)throw new Error('보고서 창을 열도록 팝업을 허용해 주세요.');
 report.opener=null;const doc=report.document;doc.title='돌봄한눈 방문 경로 보고서';
 const style=doc.createElement('style');style.textContent='body{font:16px sans-serif;margin:24px;color:#173f36}h1{font-size:24px}.report-map{position:relative;overflow:hidden;break-inside:avoid;max-width:100%}button{padding:12px 20px}@media print{button{display:none}body{margin:0}@page{size:A4 landscape;margin:12mm}}';doc.head.append(style);
 const title=doc.createElement('h1');title.textContent='돌봄한눈 · 방문 경로 보고서';doc.body.append(title);
 const button=doc.createElement('button');button.textContent='PDF로 저장 / 인쇄';button.onclick=()=>report.print();doc.body.append(button);
 const description=doc.createElement('p');description.textContent=`출발: ${result.origin.label} · ${(result.distance/1000).toFixed(1)}km · 약 ${Math.round(result.duration/60000)}분`;doc.body.append(description);
 const clone=map.cloneNode(true),sources=[map,...map.querySelectorAll('*')],targets=[clone,...clone.querySelectorAll('*')];
 sources.forEach((source,index)=>{const target=targets[index],computed=getComputedStyle(source);for(const key of computed)target.style.setProperty(key,computed.getPropertyValue(key));target.removeAttribute('id');if(source.tagName==='IMG'&&source.complete&&source.naturalWidth){const tile=doc.createElement('canvas');tile.width=source.naturalWidth;tile.height=source.naturalHeight;tile.style.cssText=target.style.cssText;tile.getContext('2d').drawImage(source,0,0);target.replaceWith(tile);}else if(source.tagName==='IMG'){target.src=source.currentSrc||source.src;target.loading='eager';}if(source.tagName==='CANVAS'){target.width=source.width;target.height=source.height;target.getContext('2d')?.drawImage(source,0,0);}});
 const scale=Math.min(1,976/map.clientWidth,520/map.clientHeight),frame=doc.createElement('div');frame.className='report-map';frame.style.width=`${map.clientWidth*scale}px`;frame.style.height=`${map.clientHeight*scale}px`;clone.style.cssText+=`;position:absolute;left:0;top:0;width:${map.clientWidth}px;height:${map.clientHeight}px;max-height:none;transform:scale(${scale});transform-origin:top left;`;frame.append(clone);doc.body.append(frame);
 const list=doc.createElement('ol');result.stops.forEach(stop=>{const item=doc.createElement('li');item.textContent=stop.name;list.append(item);});doc.body.append(list);
 const credit=doc.createElement('p');credit.textContent='지도: NAVER · 현재 탐색 경로 · '+new Date().toLocaleString('ko-KR');doc.body.append(credit);doc.close();
}
function open(result,rows,options={}){if(options.prepareCapture||isDetailCapture(options.capture))options={...options,detailLayout:true};const dialog=document.createElement('dialog');dialog.className='care-report-dialog';dialog.innerHTML=`<h2>${options.title||(result?'방문 경로 보고서':'담은기관 보고서')}</h2><p>${options.description?esc(options.description):options.capture?'현재 비교표의 배치와 색상을 유지하여 저장합니다.':options.lines?'선택한 기관의 비교 정보를 저장합니다.':result?'경로 지도·방문 순서·예상 거리와 시간·기관 비교표를 함께 저장합니다.':'담은 기관 정보를 저장합니다.'}</p><div><button data-format="png">${icon('image')}이미지 다운로드</button><button data-format="pdf">${icon('pdf')}PDF 다운로드</button></div><progress max="4" value="0" hidden style="width:100%;height:12px;accent-color:#176c58"></progress><p role="status" aria-live="polite"></p><button data-close>닫기</button>`;document.body.append(dialog);dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.querySelectorAll('[data-format]').forEach(button=>button.onclick=async()=>{if(dialog.dataset.busy)return;dialog.dataset.busy='true';const status=dialog.querySelector('[role="status"]');const bar=dialog.querySelector('progress');bar.hidden=false;const progress=(n,label)=>{bar.value=n;status.textContent=`${n}/4 · ${label}`;};progress(1,'기관 정보 준비 중');try{await download(result,rows,button.dataset.format,{...options,capture:options.prepareCapture?await options.prepareCapture():options.capture,progress});status.textContent='다운로드 파일을 만들었습니다.';}catch(error){bar.hidden=true;status.textContent=error.message;}finally{delete dialog.dataset.busy;}});dialog.showModal();}
root.CareRouteReport={open,pages,pdf,icon,routeMap,printReport,routeComparisonPages,detailPageRanges,isDetailCapture};
})(globalThis);
