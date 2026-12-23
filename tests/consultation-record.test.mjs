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

import {lastAnswers} from '../care-consultation-model.mjs';
import {priorities,publicEvidence,institutionEvidence,publicFeatures} from '../care-match-evidence.mjs';
import {FRESH_SECONDS} from '../care-service-facts-model.mjs';
import {loadFacts} from '../care-service-facts.mjs';

test('기관 운영일과 대기 상태는 분리하며 항목별 7일 경계와 출처를 확인한다',()=>{
 const now=1800000000;
 const fact=(value,age=1)=>({source:'operator_phone',value,confirmedAt:now-age,expiresAt:now-age+FRESH_SECONDS});
 const data={pilot:true,recent:false,facts:{
  schedule:fact({days:[{day:6,start:'08:30',end:'18:00'}]},FRESH_SECONDS-1),
  availability:fact({days:[{day:6,state:'waiting'}]}),
  shuttle:fact({areas:'차량 있음',conditions:'전화 확인'}),
  support:fact({details:'도움 가능'})
 }};
 const evidence=(q,at=now)=>publicEvidence('daycare',q,data,at);
 const [s,ride,toilet,wait]=priorities('daycare',['토요일','승하차 도움','화장실 동행']);
 assert.equal(evidence(s).value,'08:30–18:00');
 assert.match(evidence(s).source,/운영자 전화/);
 assert.equal(evidence(s,now+1).value,'재확인 필요');
 assert.equal(evidence(wait).value,'대기');
 assert.equal(evidence(ride).confirmed,false);
 assert.equal(evidence(toilet).confirmed,false);
 assert.equal(publicEvidence('home-care',s,data,now).confirmed,false);
 assert.equal(publicEvidence('daycare',s,null,now).value,'미확인');
 assert.equal(publicEvidence('daycare',s,{...data,pilot:false},now).value,'미확인');
});
test('방문요양은 방문 시간과 담당자부터 확인하고 송영 질문을 제외한다',()=>{
 const ids=priorities('home-care',['오전','승하차 도움','실내 부축','송영 필수']).map(q=>q.id);
 for(const id of ['schedule.morning','mobility.escort','staff.assignment','schedule','support'])assert.ok(ids.includes(id));
 assert.ok(!ids.some(id=>id.startsWith('shuttle')));
 assert.equal(consultationQuestions('daycare').length,14);
});
test('최신 항목별 답변만 사용하며 정정 이력·기관 구분과 공유 제한을 보존한다',()=>{
 const first={...call(1),answers:{'support.toilet':{outcome:'possible'}}};
 const correction={...call(2),supersedes:id(1),answers:{'support.toilet':{outcome:'conditional',answer:'비공개'}}};
 const record={type:'daycare',key:'daycare:101',callHistory:[call(3),first,correction]};
 assert.equal(lastAnswers(record).get('support.toilet').answer.outcome,'conditional');
 const input={type:'daycare',priorities:priorities('daycare',['화장실 동행']),selected:new Set()};
 const row=i=>institutionEvidence(input,{row:{i}},null,record)[0];
 assert.equal(row('101').value,'조건부');
 assert.equal(row('102').value,'미확인');
 assert.equal(row('101').published.value,'미확인');
 assert.deepEqual(shareLatestConsultation({...record,callHistory:[first,correction]},true).answers,{});
 assert.equal(record.callHistory.length,3);
});
test('인지 관련 공단 특화는 근거로 표시하고 일반 필터를 바꾸지 않는다',()=>{
 const selected=new Set(),input={selected,priorities:priorities('daycare',['기억력'])};
 const conditions=[{id:'feature:cognitive',status:'confirmed'},{id:'feature:dementia',status:'unknown'},{id:'evaluation-ab'}];
 assert.deepEqual(publicFeatures(input,{conditions}),conditions.slice(0,1));
 assert.deepEqual(publicFeatures({...input,specialist:true},{conditions}),conditions.slice(0,2));
 assert.equal(selected.size,0);
});
test('기관 운영정보는 중복 제거 후 50개 단위로 조회한다',async t=>{
 const original=global.fetch,sizes=[];
 t.after(()=>{global.fetch=original;});
 global.fetch=async url=>{sizes.push(new URL(url).searchParams.get('ids').split(',').length);return Response.json({data:[]});};
 const ids=Array.from({length:101},(_,i)=>String(10000000000+i));
 const result=await Promise.all([...ids,ids[0]].map(loadFacts));
 assert.deepEqual(sizes,[50,50,1]);
 assert.equal(result.length,102);
});

import {familyProjection} from '../care-family-projection.mjs';
test('institution support uses only explicit states from current eligible publications',()=>{
 const now=1800000000;
 const capabilities={'mobility.escort':{state:'possible'},'support.toilet':{state:'conditional',condition:'오전'},'shuttle.boarding':{state:'unavailable'}};
 const fact={value:{details:'가능',capabilities},source:'institution',confirmedAt:now,expiresAt:now+FRESH_SECONDS};
 const evidence=(id,time=now)=>publicEvidence('daycare',{id,private:true},{pilot:true,facts:{support:fact}},time);
 assert.equal(evidence('mobility.escort').value,'가능');
 assert.equal(evidence('support.toilet').detail,'오전');
 assert.equal(evidence('shuttle.boarding').value,'불가능');
 assert.equal(evidence('mobility.escort',fact.expiresAt).value,'재확인 필요');
 capabilities['support.toilet'].condition='';
 assert.equal(evidence('support.toilet').confirmed,false);
 delete fact.value.capabilities;
 assert.equal(evidence('mobility.escort').value,'미확인');
});
test('family comparison removes raw questions and unselected outcomes at both boundaries',()=>{
 const id='mobility.escort',result={id,outcome:'possible',date:'2026-12-24'};
 const row={type:'daycare',institutionId:'12345678901',name:'가상기관',selectedIds:[id],results:[{...result,answer:'비공개'},{...result,id:'support.toilet'}],notes:'비공개',questions:[{text:'비공개'}]};
 const body={records:[row],title:'비공개',noteCode:'visit'};
 assert.equal(familyProjection(body).records[0].results,undefined);
 const snapshot=familyProjection({...body,includeAnswers:true});
 assert.deepEqual(snapshot.records[0].results,[result]);
 assert.doesNotMatch(JSON.stringify(snapshot),/비공개|support.toilet|noteCode/);
 assert.throws(()=>familyProjection({records:[row,row]}));
});

test('nursing alongside mobility is retained as a private record topic',()=>{
 const q=priorities('daycare',['실내 부축'],{behaviorNeeds:['nursing']});
 assert.deepEqual(q.map(x=>x.id),['mobility.escort','support.nursing']);
 assert.ok(q[1].private);
 assert.ok(priorities('home-nursing',[],{behaviorNeeds:['nursing']}).some(x=>x.id==='procedure'));
});
test('compare states, Saturday hours and conditional details without treating unknown as conflict',()=>{
 const now=Math.floor(Date.now()/1000);
 const fact=value=>({value,source:'operator_phone',confirmedAt:now-1,expiresAt:now-1+FRESH_SECONDS});
 const data={pilot:true,facts:{availability:fact({days:[{day:6,state:'waiting'}]}),schedule:fact({days:[{day:6,start:'08:00',end:'18:00'}]}),support:fact({capabilities:{'support.toilet':{state:'conditional',condition:'오전만'}}})}};
 const input={type:'daycare',priorities:priorities('daycare',['토요일','화장실 동행'])};
 const check=(key,outcome,extra={})=>institutionEvidence(input,{row:{i:'1'}},data,{type:'daycare',key:'daycare:1',callHistory:[{...call(1),answers:{[key]:{outcome,...extra}}}]}).find(x=>x.q.id===key);
 assert.match(check('availability.saturday','possible').value,/재확인/);
 assert.equal(check('availability.saturday','waiting').confirmed,true);
 assert.equal(check('availability.saturday','unknown').value,'미확인');
 assert.match(check('schedule.saturday','possible',{details:{start:'09:00'}}).value,/재확인/);
 assert.equal(check('schedule.saturday','possible',{details:{start:'08:00'}}).confirmed,true);
 assert.match(check('support.toilet','conditional',{answer:'오후만'}).value,/재확인/);
 assert.equal(check('support.toilet','conditional',{answer:'오전 만'}).confirmed,true);
});
test('unsupported topics stay visible for separate follow-up',()=>{
 const separate=new Set();
 const defs=priorities('welfare-equipment',['대여'],{behaviorNeeds:['nursing'],sensoryNeeds:['vision']},separate);
 assert.ok(defs.some(x=>x.id==='rental'));
 assert.deepEqual([...separate].sort(),['전문 간호','이동 안내'].sort());
});
test('only requested weekdays produce separate operating and vacancy evidence',()=>{
 const list=priorities('daycare',[],{preferredDays:[1,7],careTimeSlots:['saturday']});
 assert.deepEqual(list.map(x=>x.id),['schedule.monday','availability.monday','schedule.sunday','availability.sunday']);
 const now=Math.floor(Date.now()/1000);
 const data={pilot:true,facts:{schedule:{source:'operator_phone',confirmedAt:now,expiresAt:now+FRESH_SECONDS,value:{days:[{day:7,start:'09:00',end:'14:00'}]}}}};
 assert.equal(publicEvidence('daycare',list[2],data,now).value,'09:00–14:00');
 assert.equal(publicEvidence('daycare',list[3],data,now).value,'미확인');
});
