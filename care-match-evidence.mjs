import {recordQuestions,lastAnswers,formatConsultationAnswer,CALL_OUTCOMES} from './care-consultation-model.mjs';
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
export function priorities(type,items,draft={}){
 const defs=recordQuestions(type),ids=new Set(items.map(item=>topics[item]));
 const has=(key,x)=>draft[key]?.includes(x);
 // SOFTM-GUARDIAN6 START 날짜:20261224 : 현재 유형의 허용 질문만 하나씩 연결
 if(has('mobilitySupport','dressing'))ids.add('support.dressing');
 if(has('careNeeds','daily'))ids.add('support');
 if(has('careNeeds','meals')&&!ids.has('support.meal'))ids.add(type==='home-care'?'meal_help':'meal');
 if(has('careNeeds','rehabilitation'))ids.add(type==='nursing-hospital'?'rehab':'program');
 if(has('careNeeds','cognitive')||has('careNeeds','dementia')||has('behaviorNeeds','specialist'))ids.add('support.memory');
 if(has('careNeeds','nursing'))ids.add(type==='facility'?'nursing':'procedure');
 if(has('careTimeSlots','saturday')&&!draft.preferredDays?.length)ids.add('schedule.saturday');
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
 const key=structured?'support':factKey[q.id]||q.id,fact=data.facts?.[key];
 if(!knownFact(key,fact))return unknown;
 const state=factState(fact,now);
 if(state==='unknown')return unknown;
 const source=SOURCE_LABELS[fact.source]+' · '+new Date(fact.confirmedAt*1000).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'});
 if(state==='stale')return {value:'재확인 필요',source,confirmed:false};
 if(structured){
  if(!Object.hasOwn(SUPPORT_STATES,structured.state)||structured.state==='unknown'||(structured.state==='conditional'&&!structured.condition?.trim()))return unknown;
  return {value:SUPPORT_STATES[structured.state],source,detail:[structured.condition,fact.conditions].filter(Boolean).join(' · '),confirmed:true};
 }
 const detail=factText(key,fact);
 if(q.id.endsWith('.saturday')){
  const day=fact.value.days.find(d=>d.day===6);
  if(!day||day.state==='unknown')return unknown;
  const value=key==='schedule'?day.start+'–'+day.end:statusLabels[day.state];
  return {value,source,detail:fact.conditions,confirmed:!fact.conditions};
 }
 if(q.private||['support','shuttle'].includes(key))return {...unknown,source,detail:[detail,fact.conditions].filter(Boolean).join(' · ')};
 return {value:detail,source,confirmed:!fact.conditions};
}
export function institutionEvidence(input,entry,data,record){
 const {type,priorities:questions}=input;
 const history=record?.key===type+':'+entry.row.i?lastAnswers(record):new Map();
 return questions.map(q=>{
  const published=publicEvidence(type,q,data);
  const call=history.get(q.id);
  if(!call)return {q,...published};
  const {answer,date}=call;
  const value=answer.outcome==='unknown'?'미확인':q.outcomes[answer.outcome]||CALL_OUTCOMES[answer.outcome];
  const conflict=published.confirmed&&['가능','불가능','조건부'].includes(published.value)&&published.value!==value;
  return {q,value:conflict?value+' · 재확인 필요':value,source:'보호자 통화 · '+date,confirmed:!conflict&&answer.outcome!=='unknown',
    detail:formatConsultationAnswer(q,answer),published};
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
