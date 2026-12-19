import test from 'node:test';
import assert from 'node:assert/strict';
import {consultationQuestions,cleanCall,cleanConsultationFields,mergeConsultationFields,legacyCall,MAX_CALL_HISTORY} from '../care-consultation-model.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const call=(n=1)=>({id:id(n),confirmedDate:'2026-01-01',createdAt:n,updatedAt:n,conditions:{days:[1],start:'08:00',end:'18:00'},answers:{fees:{outcome:'unknown',answer:'월 28만원'}}});
test('기관별 질문과 공개정보의 키를 분리한다',()=>{
 const types=['daycare','facility','home-care','home-nursing','home-bath','short-stay','welfare-equipment','dementia','nursing-hospital'];
 for(const type of types){const questions=consultationQuestions(type);assert.ok(questions.length>=4);assert.equal(new Set(questions.map(q=>q.id)).size,questions.length);}
 assert.ok(consultationQuestions('daycare').some(q=>q.id==='shuttle'));
 assert.ok(!consultationQuestions('facility').some(q=>q.id==='shuttle'));
 assert.deepEqual(consultationQuestions('toString'),[]);
});
test('구체적 답변을 보존하고 날짜/알 수 없는 키를 거부한다',()=>{
 assert.equal(cleanCall('daycare',call()).answers.fees.answer,'월 28만원');
 assert.throws(()=>cleanCall('daycare',{...call(),confirmedDate:'2099-01-01'}));
 assert.throws(()=>cleanCall('daycare',{...call(),confirmedDate:'2026-02-30'}));
 assert.throws(()=>cleanCall('facility',{...call(),answers:{shuttle:{outcome:'possible',answer:''}}}));
 assert.throws(()=>cleanCall('daycare',{...call(),conditions:{start:'18:00',end:'08:00'}}));
});
test('빈 초안은 허용하지만 실제 상담 기록으로 확정할 수 없다',()=>{
 const blank={...call(),answers:{}};
 assert.throws(()=>cleanCall('daycare',blank));
 assert.deepEqual(cleanConsultationFields('daycare',{callDraft:blank}).callDraft.answers,{});
});
test('이력 합치기 및 재전송은 중복 없이 보존되고 충돌은 거부한다',()=>{
 const previous={callHistory:[call()]},incoming={callHistory:[call(2)]};
 assert.equal(mergeConsultationFields('daycare',previous,incoming).callHistory.length,2);
 assert.equal(mergeConsultationFields('daycare',previous,previous).callHistory.length,1);
 assert.deepEqual(mergeConsultationFields('daycare',previous,{}).callHistory,[cleanCall('daycare',call())]);
 assert.throws(()=>mergeConsultationFields('daycare',previous,{callHistory:[{...call(),notes:'충돌'}]}));
 assert.throws(()=>cleanConsultationFields('daycare',{callHistory:[call(),call()]}));
 assert.throws(()=>cleanConsultationFields('daycare',{callHistory:Array.from({length:MAX_CALL_HISTORY+1},(_,i)=>call(i+1))}));
});
test('레거시 날짜 및 결과만 이전 상담으로 투영한다',()=>{
 const record={type:'daycare',useCheck:{confirmedDate:'2026-01-01',conditions:{},outcomes:{schedule:'possible'},visit:'none'},notes:'기존 메모'};
 assert.equal(legacyCall(record).id,'legacy-2026-01-01');
 assert.equal(legacyCall(record).answers.schedule.outcome,'possible');
 assert.equal(legacyCall(record).notes,'');
 assert.equal(legacyCall({type:'daycare',notes:'메모만'}),null);
});
import {consultationHistory,latestConsultation,shareLatestConsultation,cleanVisitDetail,shareVisitEvaluation} from '../care-consultation-model.mjs';
test('정정은 기존 이력을 보존하며 최신 결과에만 반영된다',()=>{
 const old=call(),corrected={...call(2),supersedes:old.id,answers:{fees:{outcome:'possible',answer:'30만원'}}};
 const merged=mergeConsultationFields('daycare',{callHistory:[old]},{callHistory:[old,corrected]});
 const record={type:'daycare',...merged};assert.equal(consultationHistory(record).length,2);assert.equal(latestConsultation(record).id,corrected.id);
 assert.throws(()=>cleanConsultationFields('daycare',{callHistory:[corrected]}));
 assert.throws(()=>cleanConsultationFields('daycare',{callHistory:[old,corrected,{...call(3),supersedes:old.id}]}));
 const shared=shareLatestConsultation(record);assert.equal(shared.answers.fees.answer,undefined);assert.equal(shared.conditions,undefined);assert.equal(shared.id,undefined);assert.equal(shareLatestConsultation(record,true).answers.fees.answer,'30만원');
});
test('방문 평가의 일자 검증과 공유 범위',()=>{
 const visit={state:'completed',completedAt:'2026-01-01',items:{space:{rating:'good',note:'개인 메모'}},notes:'비공개',updatedAt:10};
 assert.throws(()=>cleanVisitDetail({...visit,completedAt:''}));assert.throws(()=>cleanVisitDetail({...visit,state:'scheduled',scheduledAt:'2026-02-30T09:00'}));
 assert.deepEqual(shareVisitEvaluation({visitDetail:visit}),{state:'completed',items:{space:{rating:'good'}}});
 const merged=mergeConsultationFields('daycare',{visitDetail:visit},{visitDetail:{...visit,updatedAt:9,notes:'오래된 기기'}});assert.equal(merged.visitDetail.notes,'비공개');
});
test('확정된 초안을 재전송해도 다시 나타나지 않는다',()=>{
 const item=call();assert.equal(mergeConsultationFields('daycare',{callHistory:[item],callDraft:null},{callDraft:item}).callDraft,null);
});

import {applicableQuestions,consultationProgress,formatConsultationAnswer,visitItemsFor,CALL_OUTCOMES,OUTCOMES} from '../care-consultation-model.mjs';
test('기존 ID 유지와 새 기본/추가 질문, 치매 선택 서비스 구성',()=>{
 const q=consultationQuestions('daycare');
 assert.equal(q.filter(x=>x.core).length,8);
 for(const id of ['schedule','availability','shuttle','fees','support','meal','program','emergency','cognition','medication'])assert.ok(q.some(x=>x.id===id));
 assert.ok(!applicableQuestions('dementia',{}).some(x=>x.id==='dementia_shuttle'));
 assert.ok(applicableQuestions('dementia',{service_type:{details:{serviceKind:'daycare'}}}).some(x=>x.id==='dementia_shuttle'));
 assert.ok(!applicableQuestions('dementia',{service_type:{details:{serviceKind:'facility'}}}).some(x=>x.id==='dementia_shuttle'));
 assert.equal(OUTCOMES.not_applicable,undefined);
 assert.equal(CALL_OUTCOMES.not_applicable,'미해당');
});
test('구조화 비용 0원·대기·시간, 공유 선택과 검증',()=>{
 const input={...call(),answers:{
  fees:{outcome:'confirmed',answer:'식비 포함',details:{amount:0,unit:'month',included:'식비'}},
  availability:{outcome:'conditional',answer:'',details:{waitAmount:2,waitUnit:'week',availableDate:'2026-12-30'}},
  schedule:{outcome:'possible',answer:'',details:{start:'08:00',end:'18:00',days:'월~토'}}
 }};
 const c=cleanCall('daycare',input),r={type:'daycare',callHistory:[c]};
 assert.equal(c.answers.fees.details.amount,0);
 assert.match(formatConsultationAnswer(consultationQuestions('daycare').find(q=>q.id==='fees'),c.answers.fees),/0원 \/ 월/);
 assert.equal(shareLatestConsultation(r).answers.fees.details,undefined);
 assert.deepEqual(shareLatestConsultation(r,true).answers.fees.details,c.answers.fees.details);
 for(const details of [{amount:-1},{amount:'1000'},{unit:'fake'},{private:'x'}])assert.throws(()=>cleanCall('daycare',{...call(),answers:{fees:{outcome:'confirmed',details}}}));
 assert.throws(()=>cleanCall('daycare',{...call(),answers:{availability:{outcome:'confirmed',details:{availableDate:'2026-02-30'}}}}));
});
test('확정 상담 진행률은 레거시 체크, 초안 및 미해당을 혼동하지 않는다',()=>{
 const latest=cleanCall('daycare',{...call(),answers:{fees:{outcome:'unknown',answer:'30만원'},shuttle:{outcome:'not_applicable'},meal:{outcome:'possible'},trial:{outcome:'confirmed'}}});
 const r={type:'daycare',questions:[{checked:true}],callHistory:[latest],callDraft:{answers:{schedule:{outcome:'possible'}}}};
 assert.deepEqual(consultationProgress(r),{checked:2,total:7,notApplicable:1,additional:1});
 assert.equal(consultationProgress({type:'daycare',questions:[{checked:true}]}).checked,0);
 assert.ok(visitItemsFor('facility').night_staff);
 assert.equal(visitItemsFor('home-care').night_staff,undefined);
});
