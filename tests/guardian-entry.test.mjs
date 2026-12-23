import test from 'node:test';
import assert from 'node:assert/strict';
import { groupsFor, applicable, toggleAnswer } from '../guardian-entry.mjs';

test('all nine service types have distinct questions',()=>{
    const types=['daycare','facility','home-care','home-bath','home-nursing','short-stay','welfare-equipment','dementia','nursing-hospital'];
    assert.equal(new Set(types.map(type=>JSON.stringify(groupsFor(type)))).size,9);
});
test('changing service filters irrelevant answers without losing the original draft',()=>{
    const answers=new Set(['실내 부축','토요일','송영 필수','승하차 도움']);
    assert.deepEqual(applicable('home-care',answers),['실내 부축','토요일']);
    assert.deepEqual(new Set(applicable('daycare',answers)),answers);
    assert.deepEqual(applicable('welfare-equipment',answers),[]);
});
test('mutually exclusive choices stay consistent',()=>{
    const answers=new Set(['기억력','시야 불편','송영 필수','승하차 도움']);
    toggleAnswer(answers,'없음');
    toggleAnswer(answers,'직접 이동');
    assert.deepEqual(applicable('daycare',answers),['승하차 도움','직접 이동']);
    toggleAnswer(answers,'낙상');
    toggleAnswer(answers,'송영 필수');
    assert.deepEqual([...answers],['승하차 도움','낙상','송영 필수']);
});

import {fromProfile,recommend,missing,toggle} from '../care-recommendation.mjs';
import {MATCH_CONSENT} from '../care-recipient-model.mjs';
test('assisted movement does not imply inability to go out; unknown is an answer',()=>{
    const draft=fromProfile({mobility:'assisted',careNeeds:[],outing:'hard'});
    assert.deepEqual(recommend(draft),[]);
    assert.equal(missing(draft).length,3);
    for(const key of missing(draft))toggle(draft,key,'unknown');
    assert.deepEqual(missing(draft),[]);
    assert.deepEqual(recommend(draft),[]);
});
test('recommendations include reasons, alternatives and checks for all services',()=>{
    const options=recommend({careTimeSlots:['saturday','temporary'],outing:'assisted',livingArrangement:'limited',behaviorNeeds:['visitBath','nursing','specialist','hospital'],mobilitySupport:['equipment']});
    assert.equal(new Set(options.map(x=>x.type)).size,9);
    assert.ok(options.every(x=>x.reason&&x.check));
    assert.deepEqual(recommend({outing:'hard',careTimeSlots:['weekday']}).map(x=>x.type),['home-care']);
    assert.deepEqual(recommend({outing:'yes',careTimeSlots:['weekday']}).map(x=>x.type),['daycare','home-care']);
});
test('explicit clears win over old profile defaults and unknown grade is not converted',()=>{
    const d=fromProfile({matchingConsent:MATCH_CONSENT,mobility:'assisted',mobilitySupport:[],careNeeds:['meals'],mealSupport:[],gradeStatus:'pending'});
    assert.deepEqual(d.mobilitySupport,[]);
    assert.deepEqual(d.mealSupport,[]);
    assert.equal(d.grade,'pending');
    toggle(d,'preferredDays','6');
    assert.deepEqual(d.preferredDays,[6]);
});
// SOFTM-GUARDIAN6 START 날짜:20261224 : 미확인 상태에서 서비스 추정 방지
test('explicit intent, temporary gap, and non-diagnostic alternatives',()=>{
 const types=d=>recommend(d).map(x=>x.type);
 assert.deepEqual(types({sensoryNeeds:['memory'],behaviorNeeds:['bath']}),[]);
 assert.deepEqual(types({careTimeSlots:['temporary'],livingArrangement:'limited'}),['short-stay','facility']);
 assert.deepEqual(types({preferredSetting:'center',outing:'hard'}),['home-care','daycare']);
 assert.deepEqual(types({careTimeSlots:['night'],nightPlan:'visit'}),['home-care']);
 assert.deepEqual(types({careTimeSlots:['sunday'],outing:'assisted'}),['daycare','home-care']);
 assert.deepEqual(fromProfile({careNeeds:['meals','cognitive'],mobility:'assisted'}),{mobility:'assisted'});
});
// SOFTM-GUARDIAN6 END

import {matchingChanges} from '../care-matching-save.mjs';
import {clarification} from '../care-recommendation.mjs';
test('destination preferences are not hidden-field edits; inactive night deletion is visible',()=>{
 const profile={matchingConsent:MATCH_CONSENT,preferredServiceType:'daycare',preferredDays:[1,3],transportNeeds:['ride','boarding'],careTimeSlots:['night'],nightPlan:'visit'};
 const draft={preferredServiceType:'home-care',transportNeeds:['boarding'],careTimeSlots:['weekday']};
 const {rows,patch}=matchingChanges(profile,draft);
 assert.deepEqual(patch,{preferredServiceType:'home-care',careTimeSlots:['weekday'],clearMatchingKeys:['nightPlan']});
 assert.ok(rows.includes('nightPlan'));
 assert.deepEqual(matchingChanges(profile,{preferredServiceType:'home-care'}).patch,{preferredServiceType:'home-care'});
 assert.deepEqual(profile.transportNeeds,['ride','boarding']);
});
test('resolve conflicting preferences once, or compare without a default winner',()=>{
 for(const d of [{preferredSetting:'home',longTermGap:'yes'},{preferredSetting:'residential',careTimeSlots:['temporary']},{preferredSetting:'center',outing:'hard'}]){
  for(const choice of [undefined,'unknown'])assert.ok(recommend(d,choice).every(x=>x.role==='함께 비교할 유형'));
  for(const [choice] of clarification(d).choices){
   const [first]=recommend(d,choice);
   assert.equal(first.type,choice);
   assert.equal(first.role,'먼저 살펴볼 유형');
  }
 }
});
test('explicit deselection clears only selected fields, rehab keeps other care needs',()=>{
 const old={matchingConsent:MATCH_CONSENT,outing:'hard',gradeStatus:'pending',careNeeds:['nursing','rehabilitation']};
 const d=fromProfile(old);
 toggle(d,'outing','hard');toggle(d,'grade','pending');toggle(d,'rehab','yes');
 const {patch}=matchingChanges(old,d);
 assert.deepEqual(patch.clearMatchingKeys.sort(),['gradeStatus','outing']);
 assert.equal(patch.grade,'');
 assert.deepEqual(patch.careNeeds,['nursing']);
});
test('daytime and all-day slot rules preserve independent temporary needs',()=>{
 const d={careTimeSlots:['temporary','sunday']};
 toggle(d,'careTimeSlots','day');assert.deepEqual(d.careTimeSlots,['temporary','day']);
 toggle(d,'careTimeSlots','weekday');assert.deepEqual(d.careTimeSlots,['temporary','weekday']);
 toggle(d,'careTimeSlots','all');assert.deepEqual(d.careTimeSlots,['temporary','all']);
});
