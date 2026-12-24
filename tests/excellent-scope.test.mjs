import test from 'node:test';
import assert from 'node:assert/strict';
import '../excellent-scope.js';
const scope=globalThis.ExcellentScope;

test('excellent searches retain the service, view, history, and search fields on both transitions',()=>{
  for(const mode of ['all','fiveA','streak2','streak3']){
    for(const type of ['all',...scope.types]){
      const fields={q:'행복',owner:'1',features:'x,y',addressMode:'dong',address:'철산동',vacancy:'1',
        city:'광명시',listView:'rows',sort:'years',grades:'A,B'};
      const map=scope.toMap(new URLSearchParams({...fields,mode,type}),'경기도');
      assert.equal(map.get('excellent'),'1');
      assert.equal(map.get('mode'),'map');
      assert.equal(map.get('type'),type);
      assert.equal(map.get('grades'),mode==='all'?'A,B':'A,B,'+mode);
      const list=scope.toList(map);
      assert.equal(list.get('p'),'경기도');
      assert.equal(list.get('mode')||'all',mode);
      assert.equal(list.get('type')||'all',type);
      for(const [key,value] of Object.entries(fields))assert.equal(list.get(key),value);
    }
  }
});
test('exclude ordinary institutions even without a history filter and retain matching services until marker creation',async()=>{
  const rows=[{i:'1',g:'A'},{i:'2',g:'A',streak:2},{i:'3',g:'B',count:5}];
  globalThis.CareData={category:async()=>rows};
  globalThis.CareFiveA={count:r=>r.count,streak:r=>r.streak};
  const data=await scope.load('all');
  assert.equal(data.length,14);
  assert.deepEqual(scope.unique(data).map(r=>r.i),['2','3']);
  assert.equal(scope.unique(data.filter(r=>r.excellentType==='home-care'))[0].excellentType,'home-care');
});
test('clearing visible excellent institutions preserves other saved institutions',()=>{
  const ids=new Set(['1','2']);
  const create=()=>({ids:()=>[...ids],has:id=>ids.has(id),toggle:id=>ids.has(id)?ids.delete(id):ids.add(id)});
  const basket=scope.scopedBasket(null,create,new Map([['2',{excellentServices:['facility'],excellentType:'facility'}]]),['facility']);
  assert.deepEqual(basket.ids(),['2']);
  basket.clear();
  assert.deepEqual([...ids],['1']);
  basket.toggle('2');
  assert.deepEqual([...ids],['1','2']);
});
test('entry defaults and off state survive both transitions without dropping other search filters',()=>{
  assert.equal(scope.enabled(new URLSearchParams(),true),true);
  assert.equal(scope.enabled(new URLSearchParams(),false),false);
  assert.equal(scope.enabled(new URLSearchParams('onlyExcellent=1'),false),true);
  const list=new URLSearchParams('onlyExcellent=0&mode=fiveA&grades=A,B,streak2&vacancy=1&sort=score&listView=rows');
  const map=scope.toMap(list,'경기도');
  assert.equal(scope.enabled(map,true),false);
  assert.equal(map.get('grades'),'A,B');
  assert.equal(map.get('awardHistory'),'fiveA,streak2');
  const back=scope.toList(map);
  for(const [key,value] of list)assert.equal(back.get(key),value);
});
