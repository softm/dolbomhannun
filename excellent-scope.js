// The existing map owns marker placement, viewport queries, popups and navigation.
(function(root){
  const types=['facility','daycare','home-care','home-bath','home-nursing','short-stay','welfare-equipment'];
  const historyModes=['fiveA','streak2','streak3'];
  const fields=['q','owner','facility','features','address','addressMode','vacancy','scores','conf'];
  const eligible=row=>Boolean(root.CareFiveA.count(row)||root.CareFiveA.streak(row));
  function enabled(params,entry){
    return params.has('onlyExcellent')?params.get('onlyExcellent')==='1':entry;
  }
  function suspendHistory(grades){
    const paused=historyModes.filter(mode=>grades.delete(mode));
    return paused;
  }
  function mountToggle(host,checked,change){
    const control=document.createElement('label');
    control.className='excellent-switch';
    control.innerHTML='<input id="excellentOnly" type="checkbox" role="switch"><span aria-hidden="true">★</span>장기우수기관만';
    const input=control.querySelector('input');
    input.checked=checked;
    input.autocomplete='off';
    host.append(control);
    input.onchange=()=>change(input.checked);
    return input;
  }
  function mirror(host,before=null){
    const source=document.getElementById('excellentOnly');
    if(!host||!source||host.querySelector('.excellent-proxy'))return;
    const button=document.createElement('button');
    button.type='button';
    button.className='excellent-proxy';
    button.setAttribute('role','switch');
    button.innerHTML='<span aria-hidden="true">★</span>장기우수기관만';
    const sync=()=>button.setAttribute('aria-checked',String(source.checked));
    button.onclick=e=>{e.stopPropagation();source.click()};
    source.addEventListener('change',sync);
    sync();
    host.insertBefore(button,before);
  }
  function mobileSwitches(host){
    const vacancy=document.getElementById('vacancyOnly');
    if(!host||!vacancy||!document.getElementById('excellentOnly')||host.querySelector('.care-mobile-switches'))return;
    const row=document.createElement('div');
    row.className='care-mobile-switches';
    row.setAttribute('role','group');
    row.setAttribute('aria-label','기관 표시 조건');
    const button=host.querySelector('[data-sheet="vacancy"]')||document.createElement('button');
    if(!button.dataset.sheet){
      button.type='button';
      button.textContent='남은자리';
      button.setAttribute('role','switch');
      button.onclick=()=>vacancy.click();
      const label=vacancy.closest('label');
      const sync=()=>{
        button.hidden=label.hidden;
        button.disabled=vacancy.disabled;
        button.setAttribute('aria-checked',String(vacancy.checked));
      };
      const observer=new MutationObserver(sync);
      observer.observe(label,{attributes:true,attributeFilter:['hidden']});
      observer.observe(vacancy,{attributes:true,attributeFilter:['disabled']});
      vacancy.addEventListener('change',sync);
      sync();
    }
    button.classList.add('vacancy-proxy');
    row.append(button);
    mirror(row);
    host.append(row);
  }
  function toMap(list,province){
    const out=new URLSearchParams({mode:'map',excellent:'1',type:list.get('type')||'all'});
    for(const key of fields)if(list.get(key))out.set(key,list.get(key));
    if(province)out.set('p',province);
    if(list.get('city'))out.set('c',list.get('city'));
    const grades=new Set((list.get('grades')||'').split(',').filter(Boolean));
    if(historyModes.includes(list.get('mode')))grades.add(list.get('mode'));
    if(!enabled(list,true)){
      out.set('onlyExcellent','0');
      const paused=suspendHistory(grades);
      if(paused.length)out.set('awardHistory',paused.join(','));
    }
    if(grades.size)out.set('grades',[...grades].join(','));
    out.set('sort',list.get('sort')==='score'?'rating':list.get('sort')||'name');
    out.set('excellentView',list.get('listView')||'cards');
    return out;
  }
  function toList(map){
    const out=new URLSearchParams();
    for(const key of fields)if(map.get(key))out.set(key,map.get(key));
    if(types.includes(map.get('type')))out.set('type',map.get('type'));
    if(map.get('p'))out.set('p',map.get('p'));
    if(map.get('c'))out.set('city',map.get('c'));
    const grades=new Set((map.get('grades')||'').split(',').filter(Boolean));
    if(!enabled(map,true)){
      out.set('onlyExcellent','0');
      for(const v of (map.get('awardHistory')||'').split(','))if(historyModes.includes(v))grades.add(v);
    }
    const mode=historyModes.find(v=>grades.has(v));
    if(mode){out.set('mode',mode);grades.delete(mode)}
    if(grades.size)out.set('grades',[...grades].join(','));
    out.set('sort',map.get('sort')==='rating'?'score':map.get('sort')||'name');
    out.set('listView',map.get('excellentView')||'cards');
    return out;
  }
  async function load(type,only=true){
    const categories=types.includes(type)?[type]:types;
    const groups=await Promise.all(categories.map(async service=>
      (await root.CareData.category(service)).filter(row=>!only||eligible(row)).map(row=>({...row,excellentType:service}))));
    return groups.flat();
  }
  // One marker per institution. Keep every service until all predicates have run.
  function unique(rows){
    const byId=new Map();
    for(const row of rows)if(!byId.has(row.i))byId.set(row.i,row);
    return [...byId.values()];
  }
  // A narrowed map must never prune hidden institutions from the user's baskets.
  function scopedBasket(storage,create,rows,services){
    const baskets=new Map(services.map(t=>[t,create(storage,t)]));
    const visible=new Set(rows.keys());
    let order=[...new Set([...baskets.values()].flatMap(b=>b.ids()).filter(id=>visible.has(id)))];
    function toggle(id){
      if(!visible.has(id))return;
      if(order.includes(id)){
        for(const [type,b] of baskets)if(b.has(id)&&rows.get(id).excellentServices.includes(type))b.toggle(id);
        order=order.filter(item=>item!==id);
      }else{
        const basket=baskets.get(rows.get(id).excellentType);
        if(!basket.has(id))basket.toggle(id);
        order.push(id);
      }
    }
    order=order.filter(id=>rows.get(id).excellentServices.some(t=>baskets.get(t)?.has(id)));
    function replace(ids){
      const next=[...new Set(ids.filter(id=>visible.has(id)))];
      for(const id of order)if(!next.includes(id))toggle(id);
      for(const id of next)if(!order.includes(id))toggle(id);
      order=next;
    }
    return {ids:()=>[...order],has:id=>order.includes(id),toggle,replace,clear:()=>replace([]),
      move(id,index){if(order.includes(id)&&index>=0&&index<order.length)order.splice(index,0,order.splice(order.indexOf(id),1)[0])}};
  }
  root.ExcellentScope={enabled,suspendHistory,mountToggle,mirror,mobileSwitches,types,historyModes,eligible,toMap,toList,load,unique,scopedBasket};
})(globalThis);
