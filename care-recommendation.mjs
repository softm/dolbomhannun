import {MATCH_FIELDS,CARE_GRADES,MOBILITY,MATCH_CONSENT,matchingFields} from './care-recipient-model.mjs';

export const fields={...MATCH_FIELDS,
    mobility:['평소 이동 방법',MOBILITY,'single'],
    grade:['장기요양등급',{...CARE_GRADES,pending:'신청 중',unknown:'모름'},'single']
};
delete fields.grade[1][''];
export const life=['mobility','mobilitySupport','mealSupport','sensoryNeeds','behaviorNeeds'];
export const family=['careTimeSlots','outing','preferredSetting','livingArrangement','transportNeeds','preferredDays','grade','eligibleBenefits'];
export function fromProfile(profile){
    if(!profile)return {};
    const draft=profile.matchingConsent===MATCH_CONSENT?matchingFields({},profile):{};
    if(profile.grade||draft.gradeStatus)draft.grade=profile.grade||draft.gradeStatus;
    if(profile.mobility)draft.mobility=profile.mobility;
    if(profile.mobility==='assisted')draft.mobilitySupport??=['arm'];
    if(profile.careNeeds?.includes('meals'))draft.mealSupport??=['assist'];
    if(profile.careNeeds?.includes('cognitive'))draft.sensoryNeeds??=['memory'];
    draft.behaviorNeeds??=['nursing','dementia'].filter(x=>profile.careNeeds?.includes(x)).map(x=>x==='dementia'?'cognitive':x);
    return draft;
}
export function describe(d,key){
    const values=[d[key]].flat().filter(x=>x!==undefined);
    if(!values.length)return '미선택';
    return values.map(x=>fields[key][1][x]+(key==='preferredDays'?'요일':'')).join(' · ');
}
export function toggle(d,key,value){
    const single=fields[key][2]==='single';
    if(single){ d[key]=value;return; }
    const item=key==='preferredDays'?Number(value):value;
    const selected=new Set(d[key]);
    if(!selected.delete(item)){
        const exclusive=['unknown','none','own'];
        if(exclusive.includes(item))selected.clear();
        else exclusive.forEach(x=>selected.delete(x));
        selected.add(item);
    }
    d[key]=[...selected];
}
export function missing(d){
    return ['careTimeSlots','outing','preferredSetting'].filter(k=>!d[k]?.length);
}
export function recommend(d){
    const result=[];
    const add=(type,reason,check)=>result.push({type,reason,check});
    const times=d.careTimeSlots||[], extra=d.behaviorNeeds||[];
    const day=times.some(t=>['weekday','saturday','all'].includes(t));
    const out=['yes','assisted'].includes(d.outing);
    const home=d.preferredSetting==='home'||d.outing==='hard';
    const center=d.preferredSetting==='center';
    if(d.preferredSetting==='residential'||d.livingArrangement==='limited')
        add('facility','장기 입소를 원하시거나 집에서 장기간 돌보기 어렵다고 하셨어요.','시설급여 인정 여부와 야간 지원을 확인하세요.');
    if(times.includes('temporary'))add('short-stay','잠시 숙박하며 돌볼 곳이 필요하다고 하셨어요.','희망 기간과 실제 숙박 가능일을 확인하세요.');
    if(home)add('home-care',d.outing==='hard'?'외출이 어렵다면 집에서 받는 도움을 먼저 살펴보세요.':'집에서 돌봄 받기를 원하셨어요.','방문 시간과 담당자 배정, 도움 범위를 확인하세요.');
    if((center||day&&out)&&d.outing!=='hard')add('daycare',day&&out?'낮에 도움이 필요하고 외출할 수 있다고 하셨어요.':'센터에서 돌봄 받기를 원하셨어요.',(times.includes('saturday')||d.preferredDays?.includes(6)?'토요일 운영':'운영 요일')+'과 송영·승하차 도움을 확인하세요.');
    if(extra.includes('bath'))add('home-bath','목욕 보조를 선택하셨어요.','목욕 차량이나 가정 내 목욕 환경을 확인하세요.');
    if(extra.includes('nursing'))add('home-nursing','전문 간호를 문의하셨어요.','방문 절차와 가능한 간호 범위를 확인하세요.');
    if(extra.includes('cognitive')||d.sensoryNeeds?.includes('memory'))add('dementia','인지활동이나 기억력 지원을 선택하셨어요.','전담실과 실제 프로그램, 이용 조건을 확인하세요.');
    if(d.mobilitySupport?.includes('equipment'))add('welfare-equipment','이동 보조용품이 필요하다고 하셨어요.','품목별 대여와 설치를 확인하세요.');
    if(extra.includes('hospital'))add('nursing-hospital','입원 치료를 직접 문의하셨어요.','입원 필요성은 의료진과 상의하세요.');
    if(!home&&result.some(x=>x.type==='daycare'))add('home-care','대안으로 집에 방문해 도움을 받는 방법도 있어요.','원하는 요일과 방문 시간을 확인하세요.');
    return result;
}
