// Only the already-filtered excellent list enters this renderer. Drilling into
// a regional count never changes the user's search or fetches another category.
export function createExcellentMap(loadSdk,labels){
  const host=document.getElementById('excellentMap');
  const canvas=document.getElementById('awardCanvas');
  const status=document.getElementById('awardMapStatus');
  const choices=document.getElementById('awardChoices');
  const back=document.getElementById('awardBack');
  const count=rows=>new Set(rows.map(r=>r.i)).size;
  let map, markers=[], version=0, timer;
  function clear(){
    ++version;
    clearTimeout(timer);
    for(const marker of markers)marker.setMap(null);
    markers=[];
    choices.replaceChildren();
    back.hidden=true;
    status.textContent='';
  }
  function group(rows,key){
    const groups=new Map();
    for(const row of rows){
      const name=key(row);
      if(!groups.has(name))groups.set(name,[]);
      groups.get(name).push(row);
    }
    return groups;
  }
  function details(rows){
    const buttons=[...choices.querySelectorAll('button:not([data-return])')];
    const restore=document.createElement('button');
    restore.type='button';
    restore.dataset.return='';
    restore.textContent='전체 위치';
    choices.replaceChildren(restore,...buttons);
    for(const button of buttons)button.hidden=true;
    restore.onclick=()=>{
      buttons.forEach(button=>button.hidden=false);
      choices.replaceChildren(...buttons);
      choices.scrollTop=0;
    };
    for(const row of rows){
      const link=document.createElement('a');
      link.href='care-facility.html?'+new URLSearchParams({type:row.type,id:row.i});
      link.textContent=row.n+' · '+labels.get(row.type)+' · '+(row.a||'주소 미확인');
      choices.append(link);
    }
    choices.scrollTop=0;
    choices.firstChild?.focus({preventScroll:true});
  }
  async function draw(rows,current,previous){
    if(!current())return;
    canvas.hidden=!rows.length;
    if(!rows.length){status.textContent='표시할 장기우수기관이 없습니다.';return}
    status.textContent='지도를 준비하고 있습니다.';
    await loadSdk();
    if(!current())return;
    const api=window.naver.maps;
    if(!map){
      map=new api.Map(canvas,{center:new api.LatLng(36.3,127.8),zoom:7,zoomControl:true});
      new ResizeObserver(()=>{
        if(canvas.clientWidth&&canvas.clientHeight)map.setSize(new api.Size(canvas.clientWidth,canvas.clientHeight));
      }).observe(canvas);
    }else map.setSize(new api.Size(canvas.clientWidth,canvas.clientHeight));
    back.hidden=!previous;
    back.onclick=previous;
    const bounds=new api.LatLngBounds();
    function pin(lat,lng,label,title,click){
      const position=new api.LatLng(lat,lng);
      bounds.extend(position);
      const dot=document.createElement('span');
      dot.className='award-pin';
      dot.textContent=label;
      const marker=new api.Marker({map,position,title,icon:{content:dot.outerHTML,anchor:new api.Point(18,18)}});
      api.Event.addListener(marker,'click',()=>{if(current())click()});
      markers.push(marker);
    }
    function fit(){
      if(markers.length===1){map.setCenter(markers[0].getPosition());map.setZoom(15)}
      else if(markers.length)map.fitBounds(bounds,{top:48,bottom:48,left:50,right:50});
    }
    // Reduce nationwide requests before geocoding. Region centres are only
    // used for labelled counts, never as an institution's street location.
    const provinces=group(rows,r=>r.p);
    const byProvince=provinces.size>1;
    const groups=byProvince?provinces:group(rows,r=>r.c);
    if(rows.length>60&&groups.size>1){
      status.textContent='지역별 기관 수 · 지역을 선택하면 더 자세히 볼 수 있습니다.';
      for(const [name,items] of groups){
        const open=()=>show(items,()=>show(rows,previous));
        const button=document.createElement('button');
        button.type='button';
        button.textContent=(name||'지역 미확인')+' '+count(items)+'곳';
        button.onclick=open;
        choices.append(button);
        const box=MapViewportSearch.regionBounds(items[0].p,byProvince?'':items[0].c);
        if(box)pin((box[1]+box[3])/2,(box[0]+box[2])/2,button.textContent,button.textContent,open);
      }
      fit();
      return;
    }
    const points=new Map();
    let missing=0;
    const {results}=await MapViewportSearch.resolve(rows,r=>NaverGeocoder.geocodeInstitution(r),{
      current,concurrency:4,
      onProgress:(done,total)=>{status.textContent='기관 위치 확인 중 · '+done+' / '+total}
    });
    if(!current())return;
    // Coordinate requests finish out of order. Keep the chosen list sort.
    results.forEach(({value:p},index)=>{
      if(!Number.isFinite(p?.lat)||!Number.isFinite(p?.lng)){missing++;return}
      const key=p.lat+','+p.lng;
      if(!points.has(key))points.set(key,{...p,items:[]});
      points.get(key).items.push(rows[index]);
    });
    let rank=0;
    for(const {lat,lng,items} of points.values()){
      const label=String(++rank);
      const open=()=>details(items);
      pin(lat,lng,label,items[0].n,open);
      const button=document.createElement('button');
      button.type='button';
      button.textContent=label+'. '+items[0].n+(items.length>1?' 외 '+(items.length-1)+'건':'');
      button.onclick=()=>{map.setCenter(new api.LatLng(lat,lng));map.setZoom(16);open()};
      choices.append(button);
    }
    fit();
    status.textContent='장기우수기관 위치 '+points.size+'곳 · 핀을 누르면 상세 링크가 열립니다.'+
      (missing?' 위치 미확인 '+missing+'건은 목록에서 확인해 주세요.':'');
  }
  function show(rows,previous=null){
    clear();
    host.hidden=false;
    canvas.hidden=true;
    const id=version,current=()=>version===id;
    timer=setTimeout(()=>draw(rows,current,previous).catch(()=>{
      if(!current())return;
      status.textContent='지도를 열지 못했습니다. 목록에서 같은 검색 결과를 확인할 수 있습니다.';
      back.hidden=false;
      back.textContent='다시 시도';
      back.onclick=()=>show(rows,previous);
    }),180);
    back.textContent='이전 지역';
  }
  return {show,hide(){clear();host.hidden=true}};
}
