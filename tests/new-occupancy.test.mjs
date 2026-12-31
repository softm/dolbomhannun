import test from 'node:test'
import assert from 'node:assert/strict'
import {verifiedOccupancy} from '../new/occupancy.mjs'
import {describe,indexedPlaces} from '../new/model.mjs'
import {comparisonFields} from '../new/tools.mjs'

const row={i:'30000000001',t:'C03',n:'예시 센터',a:'예시 주소',z:30}
const index=(value,day='2026-12-29')=>({[row.i+':C03']:[value,day]})
const detail=(male,female,stamp='2026-12-29T15:01:00Z')=>({
  document:{institutionId:row.i},
  detail:{serviceCode:'C03',collectedAt:stamp,sections:{capacity:{current:{male,female}}}}
})
test('missing or malformed index entries do not imply headcount, even if vacancy is known',t=>{
  globalThis.CareFiveA={count:()=>0}
  t.after(()=>delete globalThis.CareFiveA)
  for(const occupancy of [undefined,{},index('0'),index(null),index(false),index(-1),index(1.2),
    index(7,'2026-02-29'),index(5,''),index(9,null),{[row.i+':B03']:[0,'2026-12-29']}]){
    const metric=describe(row,{occupancy,vacancy:2,actions:()=>[]}).metrics[2]
    assert.equal(metric.display,'미확인')
    assert.equal(metric.raw,null)
    assert.equal(metric.collectedOn,undefined)
  }
  assert.deepEqual(verifiedOccupancy({...row,z:null},index(0)),{value:0,day:'2026-12-29'})
})
test('only a matched, fully reported, dated service can refresh the index, even when zero',()=>{
  const older=index(23)
  const expected={value:23,day:'2026-12-29'}
  for(const invalid of [detail(1,null),detail(1,-1),detail(2,'0'),detail(1,2,''),
    detail(0,0,'2026-12-30T00:01:00'),detail(0,1,'2026-12-27T12:00:00Z'),
    {...detail(0,0),document:{institutionId:'another'}},
    {...detail(0,0),detail:{...detail(0,0).detail,serviceCode:'B03'}}]){
    assert.deepEqual(verifiedOccupancy(row,older,invalid),expected)
  }
  assert.deepEqual(verifiedOccupancy(row,older,detail(0,0)),{value:0,day:'2026-12-30'})
  assert.deepEqual(verifiedOccupancy(row,undefined,detail(5,7)),{value:12,day:'2026-12-30'})
})
test('single service vacancy uses the same snapshot as the headcount, including full and empty',t=>{
  globalThis.CareFiveA={count:()=>0}
  t.after(()=>delete globalThis.CareFiveA)
  const stale=detail(0,10,'2026-12-23T12:00:00Z')
  const cases=[[29,stale],[30,stale],[0,stale],[29,detail(2,25)]]
  const items=cases.map(([n,details])=>describe(row,{occupancy:index(n),details,vacancy:20,actions:()=>[]}))
  const read=label=>items.map(comparisonFields(items).find(f=>f.label===label).value)
  assert.deepEqual(read('현원'),['29명','30명','0명','27명'])
  assert.deepEqual(read('계산상 남은자리'),['1명','0명','30명','3명'])
  assert.deepEqual(items.map(item=>item.badges.find(b=>b.label.startsWith('계산상'))?.label),
    ['계산상 1자리',undefined,'계산상 30자리','계산상 3자리'])
  const vacant={[row.i+':C03']:20}
  assert.equal(indexedPlaces(row,vacant,index(30)),0)
  assert.equal(indexedPlaces(row,vacant,undefined),20)
})
test('combined catalog rows need every service on one day and share values with comparison and exports',t=>{
  globalThis.CareFiveA={count:()=>0}
  t.after(()=>delete globalThis.CareFiveA)
  const multi={...row,t:'C03,H31'}
  const both={...index(10),[row.i+':H31']:[7,'2026-12-29']}
  const vacancies={[row.i+':C03']:8,[row.i+':H31']:5}
  assert.equal(indexedPlaces(multi,{},both),null)
  assert.equal(indexedPlaces(multi,vacancies,both),13)
  assert.equal(indexedPlaces(multi,{[row.i+':C03']:1},index(10)),null)
  assert.equal(indexedPlaces(multi,{[row.i+':C03']:1},{...both,...index(23)}),0)
  assert.equal(verifiedOccupancy(multi,index(10),detail(4,2)),undefined)
  assert.equal(verifiedOccupancy(multi,{...both,...index(8,'2026-12-28')}),undefined)
  const items=[both,index(10)].map(occupancy=>describe(multi,{occupancy,vacancies,vacancy:1,actions:()=>[]}))
  const read=label=>items.map(comparisonFields(items).find(f=>f.label===label).value)
  assert.deepEqual(read('현원'),['17명','미확인'])
  assert.deepEqual(read('현원 수집일'),['2026-12-29','미확인'])
  assert.deepEqual(read('계산상 남은자리'),['13명','미확인'])
  assert.deepEqual(verifiedOccupancy(multi,both,{document:{institutionId:row.i,serviceDetails:{
    C03:{...detail(10,0).detail,sections:{capacity:{capacity:18,current:{male:10,female:0}}}},
    H31:{...detail(2,1).detail,serviceCode:'H31',sections:{capacity:{capacity:12,current:{male:2,female:1}}}}
  }}}),{value:13,day:'2026-12-30'})
})
