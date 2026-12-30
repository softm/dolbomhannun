import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {capacity,remainingPlaces,key,describe,photoModel,readDetails} from '../new/model.mjs'

const row={i:'30000000001',t:'B03',n:'예시 센터',a:'예시 주소',g:'A',ey:2023,es:96,z:20}
const snapshot=(male,female)=>({capacity:{capacity:18,current:{male,female}}})
const details={document:{institutionId:row.i},detail:{serviceCode:'B03',collectedAt:'2026-11-01T03:00:00Z',sections:snapshot(0,5)}}
const read=name=>readFileSync(new URL('../new/'+name,import.meta.url))
test('new route pins its opt-in assets and stays outside the member shell',()=>{
  const lock=JSON.parse(read('map.lock.json'))
  assert.equal(lock.repo,'softm/hannun-map-web')
  assert.match(lock.commit,/^[a-f0-9]{40}$/)
  for(const name of ['map-'+lock.version+'.mjs','entity-'+lock.version+'.css','geocoder-'+lock.version+'.mjs']){
    assert.equal(createHash('sha256').update(read(name)).digest('hex'),lock.outputs[name])
  }
  assert(read('index.html').toString().includes('entity-'+lock.version+'.css'))
  assert(read('app.mjs').toString().includes('map-'+lock.version+'.mjs'))
  assert.match(read('index.html').toString(),/noindex,nofollow/)
  assert.doesNotMatch(readFileSync(new URL('../member-shell.js',import.meta.url),'utf8'),/["']\.?\/?new\//)
})
test('independent institution service keys, valid zeros, incomplete and invalid counts',()=>{
  assert.notEqual(key(row),key({...row,t:'B01'}))
  assert.deepEqual(capacity(row,snapshot(0,'0')),[20,0])
  assert.deepEqual(capacity({},snapshot('2',3)),[18,5])
  assert.deepEqual(capacity({},{}),[null,null])
  for(const n of [null,undefined,'',false,-1,0.5,[],{},'0x5'])assert.deepEqual(capacity(row,snapshot(n,1)),[20,null])
})
test('one projection for list, detail and comparison, and grade and facility data are not inferred',t=>{
  globalThis.CareFiveA={count:()=>5}
  t.after(()=>delete globalThis.CareFiveA)
  const build=details=>describe(row,{actions:()=>[],sourceDate:'2026-12-29',details})
  const before=build({}),after=build(details)
  assert.deepEqual(before.metrics.map(x=>x.display),['A등급','20명','미확인'])
  assert.deepEqual(after.metrics.map(x=>x.display),['A등급','20명','5명'])
  assert.equal(before.entityKey,after.entityKey)
  assert.deepEqual(before.badges.map(x=>x.label),['장기우수'])
  assert.deepEqual(after.badges.map(x=>x.label),['계산상 15자리','장기우수'])
  assert.equal(after.sections.find(s=>s.id==='facility').rows.length,0)
  assert.match(after.sections.find(s=>s.id==='evaluation').rows[0].value,/96점/)
  assert.deepEqual(after.photos,[])
})
test('only HTTPS photos on the NHIS host are allowed',()=>{
  for(const url of ['http://www.longtermcare.or.kr/1','https://www.longtermcare.or.kr.invalid/1','javascript:alert(1)',''])assert.equal(photoModel({url}),null)
  const url='https://www.longtermcare.or.kr/photo'
  assert.equal(photoModel({url}).url,url)
})
test('partial loads retain verified data and reject other institutions, services and cancelled writes',async t=>{
  const data={detail:async()=>details,photos:async()=>({id:'wrong',photos:[{}]}),evaluations:async()=>{throw Error('offline')}}
  globalThis.NhisStaticData=data
  t.after(()=>delete globalThis.NhisStaticData)
  const load=async()=>{
    const result={}
    await readDetails(row,new AbortController().signal,patch=>Object.assign(result,patch))
    return result
  }
  const result=await load()
  assert.equal(result.detail,details.detail)
  assert.equal(result.retry,true)
  assert.deepEqual(result.photos,[])
  data.detail=async()=>({...details,document:{id:'wrong'}})
  assert.equal((await load()).detail,undefined)
  data.detail=async()=>({...details,detail:{serviceCode:'B01'}})
  assert.equal((await load()).detail,undefined)
  const controller=new AbortController(),writes=[]
  const request=readDetails(row,controller.signal,patch=>writes.push(patch))
  controller.abort()
  await request
  assert.equal(writes.length,1)
  assert.equal(writes[0].status,'상세 자료 확인 중')
})

test('catalog and shared search preserve only supported conditions',async()=>{
  const {types,category,readFilters,matchesCare}=await import('../new/profile.mjs')
  assert.equal(Object.keys(types).length,9)
  assert.equal(category('nursing-hospital'),'nursing-hospital')
  assert.equal(category('__proto__'),'daycare')
  const fields=[{key:'grade',multiple:true,options:[['A'],['B']]},
    {key:'score',multiple:true,options:[['90'],['none']]},{key:'addressMode',initial:'dong',options:[['road'],['dong']]}]
  const selected=readFilters(new URLSearchParams('grade=A,B,X,B&score=90&addressMode=road'),fields)
  assert.deepEqual(selected,{grade:['A','B'],score:['90'],addressMode:'dong'})
  const allowed=r=>matchesCare(r,selected,{}, {matches:()=>true})
  assert(allowed(row))
  assert(allowed({...row,g:'B'}))
  assert(!allowed({...row,es:null}))
  assert(!allowed({...row,g:'C'}))
  assert(!allowed({...row,es:89.9}))
})

test('vacancy index is service-specific, incomplete counts stay unknown, detail wins',t=>{
  const index={[row.i+':B03']:3}
  assert.equal(remainingPlaces(row,null,index),3)
  assert.equal(remainingPlaces({...row,t:'B01'},null,index),null)
  assert.equal(remainingPlaces(row,snapshot(0,null),{}),null)
  assert.equal(remainingPlaces(row,snapshot(15,8),index),0)
  assert.equal(remainingPlaces(row,snapshot(0,0),index),20)
  for(const v of [0,-1,1.5,'1',21,true])assert.equal(remainingPlaces(row,{}, {[row.i+':B03']:v}),null)
  globalThis.CareFiveA={count:()=>5}
  t.after(()=>delete globalThis.CareFiveA)
  const m=describe(row,{vacancy:remainingPlaces(row,null,index),actions:()=>[]})
  assert.equal(m.metrics.length,3)
  assert.equal(m.sections[0].rows.find(r=>r.label==='계산상 남은자리').value,'3명')
  assert.deepEqual(m.badges.map(b=>b.label),['계산상 3자리','장기우수'])
})
