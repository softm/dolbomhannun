import test from 'node:test'
import assert from 'node:assert/strict'
import {occupancyScope,indexedPlaces,benefitLines} from '../care-occupancy.mjs'
import {facilityDetailHtml} from '../care-detail-content.mjs'
import {listSummaryHtml} from '../care-list-summary.mjs'
import {describe} from '../new/model.mjs'
import {comparisonFields} from '../new/tools.mjs'

const day='2026-12-27',id='20000000001'
const service=(serviceCode,capacity,male,female=0,collectedAt=day+'T01:00:00Z')=>({
  serviceCode,collectedAt,sections:{capacity:{capacity,current:{male,female}}}
})
function fixture(t,z,...services){
  const row={i:id,t,z,tn:t.split(',').map(c=>c+' 급여').join(' · ')}
  const serviceDetails=Object.fromEntries(services.map(s=>[s.serviceCode,s]))
  const basic={services:services.map(s=>({code:s.serviceCode,category:'daycare'}))}
  const document={institutionId:id,serviceDetails,basic}
  return {row,details:{document,detail:services[0]}}
}
test('the selected type owns the exact set, independent of primary, same-category services and duplicates',()=>{
  const {row,details}=fixture('H31,H32,H31',50,service('B03',30,27),service('H31',25,26),service('H32',25,26))
  const part=facilityDetailHtml(row,details,{type:'dementia',serviceCode:'B03'})
  assert.deepEqual(part.vacancy,{total:50,current:52,value:0,overCapacity:true})
  const capacity=html=>html.match(/<article class="care-capacity-top-vacancy">.*?<\/article>/)[0]
  assert.equal(capacity(part.capacityTop),capacity(listSummaryHtml(row,'dementia',details,'H31')))
  assert.doesNotMatch(part.capacityBody,/B03 정원/)
  assert.equal(part.scope.parts.length,2)
  assert.equal(occupancyScope({...row,i:'other'},{details}).known,undefined)
  details.document.serviceDetails.H32.serviceCode='B03'
  assert.equal(occupancyScope(row,{details}).places,null)
})
test('compute net places once, including negative contributions from over-capacity rooms',()=>{
  const {row,details}=fixture('B03,H31',63,service('B03',43,41),service('H31',20,24))
  const vacant={[id+':B03']:2},occupancy={[id+':B03']:[41,day],[id+':H31']:[24,day]}
  assert.equal(indexedPlaces(row,vacant,occupancy),0)
  assert.equal(occupancyScope(row,{details}).places,0)
  assert.equal(indexedPlaces({...row,t:'H31,B03'},vacant,occupancy),0)
  assert.equal(indexedPlaces(row,vacant,{...occupancy,[id+':H31']:[21,day]}),1)
  assert.equal(indexedPlaces(row,vacant,{...occupancy,[id+':H31']:[21,'2026-12-26']}),null)
  assert.equal(indexedPlaces(row,vacant,{[id+':B03']:[41,day]}),null)
  delete details.document.serviceDetails.H31.sections.capacity.current.female
  assert.equal(occupancyScope(row,{details}).known,undefined)
})
test('positive headcount in a zero-capacity service is neither dropped nor added to confirmed results',t=>{
  globalThis.CareFiveA={count:()=>0}
  t.after(()=>delete globalThis.CareFiveA)
  for(const n of [29,25,null]){
    const {row,details}=fixture('A03,M31',29,service('A03',0,29),service('M31',29,n))
    const occupancy={[id+':A03']:[29,day],[id+':M31']:[n,day]},vacancies=n===25?{[id+':M31']:4}:{}
    const scope=occupancyScope(row,{details})
    assert(scope.review)
    assert.equal(scope.known,undefined)
    assert.equal(scope.places,null)
    assert.equal(indexedPlaces(row,vacancies,occupancy),null)
    assert.match(benefitLines(scope)[0],/A03 정원 0명 · 현원 29명 · 확인 필요/)
    const html=listSummaryHtml(row,'facility',details,'M31')
    assert.match(html,/확인 필요/)
    assert.doesNotMatch(html,/58명|54명|care-capacity-top-vacancy/)
    const item=describe(row,{details,occupancy,vacancies,actions:()=>[]})
    assert.equal(item.metrics[2].raw,null)
    assert(!item.badges.some(b=>b.label.startsWith('계산상')))
    const read=label=>comparisonFields([item]).find(f=>f.label===label).value(item)
    assert.equal(read('현원'),'확인 필요')
    assert.equal(read('계산상 남은자리'),'확인 필요')
    assert.equal(read('제공 급여'),row.tn)
    assert.match(read('급여별 정원·현원'),/M31 정원 29명/)
  }
})
test('a reported 0/0 service is retained and a solitary 0/positive service is flagged',()=>{
  const {row,details}=fixture('B03,H31',10,service('B03',0,0),service('H31',10,3))
  assert.equal(occupancyScope(row,{details}).places,7)
  const single=fixture('B03',0,service('B03',0,1))
  assert.equal(occupancyScope(single.row,single).review,true)
  assert.equal(occupancyScope(single.row,single).places,null)
})
