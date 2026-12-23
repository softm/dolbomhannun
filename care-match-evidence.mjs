import {serviceDays,recordQuestions,lastAnswers,formatConsultationAnswer,CALL_OUTCOMES} from './care-consultation-model.mjs';
import {factState,knownFact,SOURCE_LABELS,factText,SUPPORT_STATES,SUPPORT_ITEMS} from './care-service-facts-model.mjs';

const topics={
 '실내 부축':'mobility.escort','화장실 동행':'support.toilet','식사 보조':'support.meal',
 '시야 불편':'mobility.guide','길 찾기 어려움':'mobility.guide','낙상':'support.fall','기억력':'support.memory',
 '토요일':'schedule.saturday','승하차 도움':'shuttle.boarding','송영 필수':'shuttle.door',
 '오전':'schedule.morning','오후':'schedule.afternoon','저녁':'schedule.evening',
 '담당자 배정':'staff.assignment','교체 절차':'replacement','야간 돌봄':'support.night',
 '입소 대기':'availability','면회':'visiting','간호 범위':'procedure','방문 절차':'admission',
 '차량 목욕':'bath','가정 내 목욕':'bath','숙박 가능일':'schedule','휠체어':'product','보행기':'product',
 '대여':'rental','설치':'delivery','인지활동':'cognition','전담 인력':'staff','간병 방식':'caregiver',
 '입원 절차':'admission','재활치료':'rehab','평일':'schedule','일요일':'schedule'
};
export function priorities(type,items,draft={},separate=new Set()){
 const defs=recordQuestions(type),ids=new Set(items.map(item=>topics[item]));
 const has=(key,x)=>draft[key]?.includes(x);
 // SOFTM-GUARDIAN6 START 날짜:20261224 : 현재 유형의 허용 질문만 하나씩 연결
 if(has('mobilitySupport','dressing'))ids.add('support.dressing');
 if(has('careNeeds','daily'))ids.add('support');
 if(has('careNeeds','meals')&&!ids.has('support.meal'))ids.add(type==='home-care'?'meal_help':'meal');
 if(has('careNeeds','rehabilitation'))ids.add(type==='nursing-hospital'?'rehab':'program');
 if(has('careNeeds','cognitive')||has('careNeeds','dementia')||has('behaviorNeeds','specialist'))ids.add('support.memory');
 if(has('careNeeds','nursing'))ids.add(type==='facility'?'nursing':'procedure');
 for(const day of draft.preferredDays||[]){
  if(!serviceDays[day-1])continue;
  ids.add('schedule.'+serviceDays[day-1]);
  if(type==='daycare'&&day!==6)ids.add('availability.'+serviceDays[day-1]);
 }
 if(has('careTimeSlots','all'))ids.add('support.night');
 if(has('sensoryNeeds','direction'))ids.add('mobility.guide');
 if(has('behaviorNeeds','cognitive'))ids.add('support.memory');
 if(has('careTimeSlots','night'))ids.add('support.night');
 if(has('mobilitySupport','equipment'))ids.add('product');
 if(['walker','wheelchair','bedridden','assisted'].includes(draft.mobility)||has('mobilitySupport','walker'))ids.add('mobility');
 if(has('behaviorNeeds','nursing'))ids.add(type==='facility'?'nursing':'procedure');
 if(has('behaviorNeeds','bath')||has('behaviorNeeds','visitBath'))ids.add(type==='home-bath'?'bath':'support');
 // SOFTM-GUARDIAN6 END
 if(ids.has('schedule.saturday')&&type==='daycare')ids.add('availability.saturday');
 if(type==='home-care')for(const id of ['schedule','staff.assignment','staff','support'])ids.add(id);
 if(has('mobilitySupport','arm'))ids.add('mobility.escort');
 if(has('mobilitySupport','toilet'))ids.add('support.toilet');
 if(has('mobilitySupport','fall'))ids.add('support.fall');
 if(has('sensoryNeeds','memory'))ids.add('support.memory');
 if(has('sensoryNeeds','vision'))ids.add('mobility.guide');
 if(has('mealSupport','assist'))ids.add('support.meal');
 // Resolve to a recordable topic or name the missing support in the search review.
 const resolve=(id,alternative,label)=>{
  if(!ids.has(id)||defs.some(q=>q.id===id))return;
  if(alternative&&defs.some(q=>q.id===alternative))ids.add(alternative);
  else separate.add(label);
 };
 resolve('procedure','support.nursing','전문 간호');
 resolve('support.memory','cognition','인지활동');
 resolve('support.meal','meal','식사 보조');
 resolve('mobility.escort',null,'실내 부축');
 resolve('mobility.guide',null,'이동 안내');
 resolve('support.toilet',null,'화장실 동행');
 resolve('support.fall',null,'낙상 예방');
 resolve('support.dressing',null,'옷 갈아입기');
 resolve('support.night',null,'야간 지원');
 resolve('schedule.saturday',null,'토요일 이용');
 resolve('program',null,'재활 지원');
 if(has('mobilitySupport','equipment')&&type!=='welfare-equipment')separate.add('복지용구');
 if(has('behaviorNeeds','hospital')&&type!=='nursing-hospital')separate.add('입원 상담');
 if(has('behaviorNeeds','visitBath')&&type!=='home-bath')separate.add('방문목욕');
 resolve('mobility',type==='welfare-equipment'?'product':'mobility.escort','이동 지원');
 if(ids.has('support.memory')&&type==='dementia')ids.add('cognition');
 const matched=[...ids].map(id=>defs.find(q=>q.id===id)).filter(Boolean);
 return matched.length?matched:defs.filter(q=>q.core).slice(0,3);
}
const factKey={
 'schedule.saturday':'schedule','availability.saturday':'availability','shuttle.door':'shuttle','shuttle.boarding':'shuttle',
 'mobility.escort':'support','support.toilet':'support','support.meal':'support','mobility.guide':'support',
 'support.fall':'support','support.memory':'support','support.night':'support'
};
const statusLabels={available:'상담 가능',waiting:'대기',unavailable:'이용 불가',unknown:'미확인'};
export function publicEvidence(type,q,data,now=Date.now()/1000){
 const unknown={value:'미확인',source:'상담 필요',confirmed:false};
 if(type!=='daycare'||!data?.pilot)return unknown;
 const structured=Object.hasOwn(SUPPORT_ITEMS,q.id)?data.facts?.support?.value?.capabilities?.[q.id]:null;
 if(Object.hasOwn(SUPPORT_ITEMS,q.id)&&!structured)return unknown;
 const [kind,suffix]=q.id.split('.');
 const dayIndex=['availability','schedule'].includes(kind)?serviceDays.indexOf(suffix)+1:0;
 const key=dayIndex?kind:structured?'support':factKey[q.id]||q.id,fact=data.facts?.[key];
 if(!knownFact(key,fact))return unknown;
 const state=factState(fact,now);
 if(state==='unknown')return unknown;
 const source=SOURCE_LABELS[fact.source]+' · '+new Date(fact.confirmedAt*1000).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'});
 if(state==='stale')return {value:'재확인 필요',source,confirmed:false};
 if(structured){
  if(!Object.hasOwn(SUPPORT_STATES,structured.state)||structured.state==='unknown'||(structured.state==='conditional'&&!structured.condition?.trim()))return unknown;
  return {state:structured.state,value:SUPPORT_STATES[structured.state],source,detail:[structured.condition,fact.conditions].filter(Boolean).join(' · '),confirmed:true};
 }
 const detail=factText(key,fact);
 if(dayIndex){
  const day=fact.value.days.find(d=>d.day===dayIndex);
  if(!day||day.state==='unknown')return unknown;
  const value=key==='schedule'?day.start+'–'+day.end:statusLabels[day.state];
  return {value,source,detail:fact.conditions,confirmed:!fact.conditions,
    state:key==='schedule'?'possible':day.state==='available'?'possible':day.state,
    hours:key==='schedule'?[day.start,day.end]:null};
 }
 if(q.private||['support','shuttle'].includes(key))return {...unknown,source,detail:[detail,fact.conditions].filter(Boolean).join(' · ')};
 return {value:detail,source,confirmed:!fact.conditions};
}
// Compare like-for-like facts only. A missing, expired or unknown value is not a disagreement.
function discrepancy(published,answer){
 if(!published.state||answer.outcome==='unknown')return '';
 if(published.state!==answer.outcome)return '상태가 다릅니다';
 if(published.hours){
  const {start,end}=answer.details||{};
  if((start&&published.hours[0]!==start)||(end&&published.hours[1]!==end))return '운영 시간이 다릅니다';
 }
 const normalize=s=>s?.normalize('NFKC').replace(/\s+/gu,'').toLowerCase();
 if(published.state==='conditional'&&published.detail&&
    normalize(published.detail)!==normalize(answer.answer))return '지원 조건을 확인하세요';
 return '';
}
export function institutionEvidence(input,entry,data,record){
 const {type,priorities:questions}=input;
 const history=record?.key===type+':'+entry.row.i?lastAnswers(record):new Map();
 return questions.map(q=>{
  const published=publicEvidence(type,q,data);
  const call=history.get(q.id);
  if(!call)return {q,...published};
  const {answer,date}=call;
  const previous=call.previous;
  const value=answer.outcome==='unknown'?'미확인'+(previous?' · 직전 '+(q.outcomes[previous.outcome]||CALL_OUTCOMES[previous.outcome])+' ('+previous.date+')':''):q.outcomes[answer.outcome]||CALL_OUTCOMES[answer.outcome];
  const conflict=discrepancy(published,answer);
  return {q,value:conflict?value+' · 재확인 필요':value,source:'보호자 통화 · '+date,confirmed:!conflict&&answer.outcome!=='unknown',
    detail:[conflict,formatConsultationAnswer(q,answer)].filter(Boolean).join(' · '),published};
 });
}
export function publicFeatures(input,entry){
 const ids=new Set(input.selected);
 if(input.priorities.some(q=>['support.memory','cognition'].includes(q.id))){
  ids.add('feature:cognitive');
 }
 if(input.specialist)ids.add('feature:dementia');
 return entry.conditions.filter(c=>ids.has(c.id)&&c.id.startsWith('feature:'));
}
