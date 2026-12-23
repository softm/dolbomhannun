import {MATCH_FIELDS,CARE_GRADES,MOBILITY,MATCH_CONSENT,matchingFields} from './care-recipient-model.mjs';

export const fields={...MATCH_FIELDS,
    rehab:['재활 지원',{yes:'재활 지원'},'single'],
    mobility:['평소 이동 방법',MOBILITY,'single'],
    grade:['장기요양등급',{...CARE_GRADES,pending:'신청 중',unknown:'모름'},'single']
};
delete fields.grade[1][''];
// SOFTM-GUARDIAN6 START 날짜:20261224 : 상태와 환경을 분리하고 응답한 근거만 표시
export const life=['mobility','mobilitySupport','mealSupport','sensoryNeeds','behaviorNeeds','grade','eligibleBenefits'];
export const family=['careTimeSlots','outing','preferredSetting','livingArrangement','longTermGap'];
export function fromProfile(profile){
    if(!profile)return {};
    const draft=profile.matchingConsent===MATCH_CONSENT?matchingFields({},profile):{};
    if(profile.grade||draft.gradeStatus)draft.grade=profile.grade||draft.gradeStatus;
    if(profile.mobility)draft.mobility=profile.mobility;
    if(profile.careNeeds?.includes('rehabilitation'))draft.rehab='yes';
    return draft;
}
export function describe(d,key){
    const values=[d[key]].flat().filter(x=>x!==undefined);
    if(d[key]===''||!values.length)return '미선택';
    return values.map(x=>fields[key][1][x]+(key==='preferredDays'?'요일':'')).join(' · ');
}
export function toggle(d,key,value){
    const single=fields[key][2]==='single';
    if(single){d[key]=d[key]===value?'':value;return;}
    const item=key==='preferredDays'?Number(value):value;
    const selected=new Set(d[key]);
    if(!selected.delete(item)){
        if(key==='transportNeeds'){
            if(item!=='boarding')for(const other of ['own','ride','unknown'])selected.delete(other);
            selected.add(item);d[key]=[...selected];return;
        }
        if(key==='careTimeSlots'){
            if(item.startsWith('temporary'))for(const other of selected)if(other.startsWith('temporary'))selected.delete(other);
            if(item==='day')for(const x of ['weekday','saturday','sunday'])selected.delete(x);
            if(['weekday','saturday','sunday'].includes(item))selected.delete('day');
            if(item==='all')for(const other of ['day','weekday','saturday','sunday','night'])selected.delete(other);
            if(['day','weekday','saturday','sunday','night'].includes(item))selected.delete('all');
            if(!selected.has('night')&&!selected.has('all')&&!['night','all'].includes(item))delete d.nightPlan;
        }
        const exclusive=['unknown','none','own'];
        if(exclusive.includes(item))selected.clear();
        else exclusive.forEach(x=>selected.delete(x));
        selected.add(item);
    }
    d[key]=[...selected];
    if(key==='careTimeSlots'&&!selected.has('night')&&!selected.has('all'))delete d.nightPlan;
}
export function missing(d){
    return ['careTimeSlots','outing','preferredSetting'].filter(k=>!d[k]?.length);
}
// These answers affect only this search, never the saved profile.
export function clarification(d){
    const slots=d.careTimeSlots||[];
    const night=slots.some(x=>['night','all'].includes(x))?d.nightPlan:null;
    const long=d.preferredSetting==='residential'||night==='residential'||d.longTermGap==='yes'||(!d.longTermGap&&d.livingArrangement==='limited');
    const temporary=slots.includes('temporary')||night==='stay';
    const home=d.preferredSetting==='home'||night==='visit';
    if(temporary&&long)return {question:'이번에는 얼마나 머물 곳이 필요하세요?',choices:[['short-stay','일시적으로 숙박'],['facility','장기간 입소']]};
    if(home&&long)return {question:'집에서 계속 지내는 방법을 먼저 알아볼까요?',choices:[['home-care','집에서 방문 도움 받기'],['facility','장기 입소 알아보기']]};
    if(d.preferredSetting==='center'&&d.outing==='hard')return {question:'송영과 승하차 도움이 있으면 센터에 다닐 수 있나요?',choices:[['daycare','네, 센터 이용을 원해요'],['home-care','어려워요. 집에서 도움받고 싶어요']]};
    return null;
}
export function recommend(d,choice){
    const result=[];
    const add=(type,reason,check)=>result.push({type,reason,check});
    const times=d.careTimeSlots||[], extra=d.behaviorNeeds||[];
    const day=times.some(t=>['day','weekday','saturday','sunday','temporaryDay','all'].includes(t));
    const night=times.some(t=>['night','all'].includes(t))?d.nightPlan:null;
    const out=['yes','assisted'].includes(d.outing);
    const home=night==='visit'||d.preferredSetting==='home'||d.outing==='hard';
    const center=d.preferredSetting==='center';
    if(times.includes('temporary')||night==='stay')add('short-stay','일시적으로 밤에도 머물 곳이 필요하다고 하셨어요.','희망 기간과 실제 숙박 가능일을 확인하세요.');
    if(night==='residential'||d.preferredSetting==='residential'||d.longTermGap==='yes'||(!d.longTermGap&&d.livingArrangement==='limited'))
        add('facility','장기 입소를 원하시거나 집에서 장기간 돌보기 어렵다고 하셨어요.','시설급여 인정 여부와 야간 지원을 확인하세요.');
    if(home)add('home-care',night==='visit'?'밤에 집에서 방문 도움을 원하셨어요.':d.outing==='hard'?'외출이 어려워 집에서 받는 도움을 먼저 살펴볼 수 있어요.':'집에서 돌봄 받기를 원하셨어요.','희망 시간에 방문 가능한지와 지원 범위를 확인하세요.');
    if(center||day&&out)add('daycare',center&&d.outing==='hard'?'센터를 원하시지만 외출이 어려워 송영 지원 여부를 먼저 확인해야 해요.':day&&out?'낮에 도움이 필요하고 외출할 수 있다고 하셨어요.':'센터에서 돌봄 받기를 원하셨어요.',(times.includes('saturday')||d.preferredDays?.includes(6)?'토요일 운영':'운영 요일')+'과 송영·승하차 도움을 확인하세요.');
    if(!home&&result.some(x=>x.type==='daycare'))add('home-care','대안으로 집에 방문해 도움을 받는 방법도 있어요.','원하는 요일과 방문 시간을 확인하세요.');
    const mainCount=result.length;
    if(extra.includes('visitBath'))add('home-bath','집에서 목욕 도움을 받길 원하셨어요.','목욕 차량이나 가정 내 목욕 환경을 확인하세요.');
    if(extra.includes('nursing'))add('home-nursing','전문 간호를 문의하셨어요.','방문 절차와 가능한 간호 범위를 확인하세요.');
    if(extra.includes('specialist'))add('dementia','전담 돌봄을 희망하셨어요.','전담실과 실제 프로그램, 이용 조건을 확인하세요.');
    if(d.mobilitySupport?.includes('equipment'))add('welfare-equipment','이동 보조용품이 필요하다고 하셨어요.','품목별 대여와 설치를 확인하세요.');
    if(extra.includes('hospital'))add('nursing-hospital','입원 치료를 직접 문의하셨어요.','입원 필요성은 의료진과 상의하세요.');
    const question=clarification(d);
    const selected=question?.choices.find(([id])=>id===choice);
    if(selected){
        const index=result.findIndex(x=>x.type===choice);
        const [first]=result.splice(index,1);
        first.reason='추가 확인에서 “'+selected[1]+'”를 선택하셨어요.';
        result.unshift(first);
    }
    return result.map((item,i)=>({...item,role:item.type==='nursing-hospital'?'의료기관 상담':i>=mainCount?'추가 서비스':i||question&&!selected?'함께 비교할 유형':'먼저 살펴볼 유형'}));
}
// SOFTM-GUARDIAN6 END
