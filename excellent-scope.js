// The existing map owns marker placement, viewport queries, popups and navigation.
(function(root){
  const types=['facility','daycare','home-care','home-bath','home-nursing','short-stay','welfare-equipment'];
  const historyModes=['fiveA','streak2','streak3'];
  const fields=['q','owner','facility','features','address','addressMode','vacancy','scores','conf'];
  const eligible=row=>Boolean(root.CareFiveA.count(row)||root.CareFiveA.streak(row));
  function toMap(list,province){
    const out=new URLSearchParams({mode:'map',excellent:'1',type:list.get('type')||'all'});
    for(const key of fields)if(list.get(key))out.set(key,list.get(key));
    if(province)out.set('p',province);
    if(list.get('city'))out.set('c',list.get('city'));
    const grades=new Set((list.get('grades')||'').split(',').filter(Boolean));
    if(historyModes.includes(list.get('mode')))grades.add(list.get('mode'));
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
    const mode=historyModes.find(v=>grades.has(v));
    if(mode){out.set('mode',mode);grades.delete(mode)}
    if(grades.size)out.set('grades',[...grades].join(','));
    out.set('sort',map.get('sort')==='rating'?'score':map.get('sort')||'name');
    out.set('listView',map.get('excellentView')||'cards');
    return out;
  }
  async function load(type){
    const categories=types.includes(type)?[type]:types;
    const groups=await Promise.all(categories.map(async service=>
      (await root.CareData.category(service)).filter(eligible).map(row=>({...row,excellentType:service}))));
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
  root.ExcellentScope={types,historyModes,eligible,toMap,toList,load,unique,scopedBasket};
})(globalThis);
