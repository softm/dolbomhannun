import {priorities} from './care-match-evidence.mjs';
// Only the temporary selection lives here. Never send it to the URL or workspace conditions.
const common = ['실내 부축','화장실 동행','식사 보조'];
const concerns = ['시야 불편','길 찾기 어려움','낙상','기억력','없음'];
const days = ['평일','토요일','일요일'];
const groups = {
    daycare: [['센터에 다니는 날',days],['차량 이용',['송영 필수','승하차 도움','직접 이동']]],
    facility: [['입소 준비',['야간 돌봄','입소 대기','면회']]],
    'home-care': [['방문 희망일',days],['희망 시간대',['오전','오후','저녁']],['담당자',['담당자 배정','교체 절차']]],
    'home-bath': [['방문 희망일',days],['목욕 방법',['차량 목욕','가정 내 목욕']]],
    'home-nursing': [['방문 희망일',days],['방문간호',['간호 범위','방문 절차']]],
    'short-stay': [['단기 이용',['숙박 가능일','야간 돌봄']]],
    'welfare-equipment': [['필요한 용품',['휠체어','보행기','대여','설치']]],
    dementia: [['돌봄 환경',['인지활동','전담 인력','야간 돌봄']]],
    'nursing-hospital': [['입원 상담',['간병 방식','입원 절차','재활치료']]]
};
export function groupsFor(type) {
    return [...(type==='welfare-equipment'?[]:[['이동과 일상생활',common]]),
        ...(groups[type]||[]),['특히 신경 쓸 부분',concerns]];
}
export function applicable(type, answers) {
    return groupsFor(type).flatMap(([,items])=>items).filter(x=>answers.has(x)&&x!=='없음');
}
export function toggleAnswer(answers,item) {
    if (answers.delete(item)) return;
    if (item==='없음') concerns.forEach(x=>answers.delete(x));
    if (concerns.includes(item)) answers.delete('없음');
    if(item==='직접 이동') { answers.delete('송영 필수'); answers.delete('승하차 도움'); }
    if(['송영 필수','승하차 도움'].includes(item)) answers.delete('직접 이동');
    answers.add(item);
}
import {fields,life,family,fromProfile,describe,toggle,missing,recommend} from './care-recommendation.mjs';
import {savePanel,saveMatching} from './care-matching-save.mjs';

const linked=['mobilitySupport','sensoryNeeds','mealSupport','transportNeeds'];
export function mountGuardianEntry({labels,select,stage,host,invalidate,syncTypeChoices,onClear,onSaved,retry,onReview}){
    const main=host.parentElement, review=document.createElement('div');
    review.id='guardianReview';
    stage.before(review);
    const trail=[], answers=new Set(), imported=new Set();
    const params=new URLSearchParams(location.search);
    const route=params.get('entry')==='needs'?'needs':'match';
    let screen=route, touched=false, applied=false, context=null, draft={}, status='저장한 돌봄정보 확인 중…';
    let saving=false, generation=0, gaps=[];
    const name=()=>labels[select.value];
    const button=(id,label,style='ge-link')=>`<button type="button" class="${style}" data-go="${id}">${label}</button>`;
    const days=()=>draft.preferredDays||[];
    function reflect(){
        for(const key of linked){
            for(const [id,label] of Object.entries(fields[key][1])){
                if(draft[key]?.includes(id))answers.add(label);
                else answers.delete(label);
            }
        }
        if(answers.has('없음')&&answers.has('낙상'))answers.delete('없음');
        for(const [label,active] of [['평일',days().some(x=>x<=5)],['토요일',days().includes(6)],['일요일',days().includes(7)]]){
            if(active)answers.add(label);else answers.delete(label);
        }
    }
    function chooseAnswer(item){
        imported.delete(item);
        toggleAnswer(answers,item);
        for(const key of linked){
            const entries=Object.entries(fields[key][1]);
            if(entries.some(([,label])=>label===item)||(item==='없음'&&key==='mobilitySupport')||(item==='낙상'&&key==='sensoryNeeds')){
                if(key==='transportNeeds')answers.delete('미정');
                draft[key]=entries.filter(([,label])=>answers.has(label)).map(([id])=>id);
            }
        }
        if(['평일','토요일','일요일'].includes(item)){
            const ids=item==='평일'?[1,2,3,4,5]:[item==='토요일'?6:7];
            draft.preferredDays=answers.has(item)?[...new Set([...days(),...ids])].sort():days().filter(x=>!ids.includes(x));
        }
    }
    function chosen(){
        const list=applicable(select.value,answers);
        if(!['daycare','home-care','home-bath','home-nursing'].includes(select.value))return list;
        const slots=draft.careTimeSlots||[];
        if(slots.includes('saturday')&&!Object.hasOwn(draft,'preferredDays'))list.push('토요일');
        if(slots.includes('weekday')&&!Object.hasOwn(draft,'preferredDays'))list.push('평일');
        return [...new Set(list)];
    }
    function effectiveProfile(profile){
        if(!applied||!profile)return profile;
        const needs=new Set(profile.careNeeds);
        if(draft.mealSupport&&!draft.mealSupport.includes('assist'))needs.delete('meals');
        if(draft.sensoryNeeds&&!draft.sensoryNeeds.includes('memory'))needs.delete('cognitive');
        if(draft.behaviorNeeds&&!draft.behaviorNeeds.includes('nursing'))needs.delete('nursing');
        return {...profile,mobility:draft.mobility||profile.mobility,careNeeds:[...needs]};
    }
    function info(){
        const keys=[...life,...family].filter(k=>k!=='transportNeeds'||select.value==='daycare'||['life','family','gaps','recommend'].includes(screen));
        const parts=keys.filter(k=>draft[k]?.length).map(k=>describe(draft,k));
        return [...new Set([...parts,...chosen().filter(x=>!parts.some(p=>p.includes(x)))])].join(' · ');
    }
    function banner(){
        if(applied)return '<p>저장한 돌봄정보 적용 중 '+button('reset','새로 입력')+'</p>';
        return '<p role="status">'+status+(context?.profile?button('restore','저장한 돌봄정보 불러오기'):'')+(status.includes('실패')?button('retry','다시 시도'):'')+'</p>';
    }
    function updateReview(){
        review.innerHTML=button('edit','‹ 선택 내용 수정')+button('save','돌봄정보에 저장')+
            '<p>이번 검색에만 적용 · '+name()+'</p><span></span>';
        review.querySelector('span').textContent=info()?'기관에 확인할 내용 · '+info():'지역과 거리로 직접 검색합니다.';
    }
    function controls(keys){
        return keys.map(k=>{
            const [label,opts,kind]=fields[k];
            return `<fieldset><legend>${label}</legend><div class="ge-options">${Object.entries(opts).map(([id,value])=>{
                const active=kind==='single'?draft[k]===id:draft[k]?.includes(k==='preferredDays'?Number(id):id);
                return `<button type="button" data-field="${k}" data-value="${id}" aria-pressed="${!!active}">${value}</button>`;
            }).join('')}</div></fieldset>`;
        }).join('');
    }
    function show(next,focus=true){
        screen=next;
        main.classList.toggle('guardian-start',screen!=='search');
        host.hidden=screen==='search';
        if(host.hidden){
            host.replaceChildren();
            updateReview();
            if(focus)onReview();
            if(focus)review.querySelector('button').focus();
            return;
        }
        let title,content,action='';
        const nextButton=(id,text)=>button(id,text,'ge-next');
        if(screen==='match'){
            title='찾고 계신 돌봄유형이 있으신가요?';
            content=button('search',name()+'로 계속하기 →<small>지역과 희망 조건을 확인합니다.</small>','ge-choice ge-current')
                +button('types','다른 유형으로 찾기 →<small>원하는 서비스를 직접 선택합니다.</small>','ge-choice')
                +button('guide','아직 잘 모르겠어요 →<small>생활과 가족 돌봄 환경을 바탕으로 유형을 비교합니다.</small>','ge-choice');
        }else if(screen==='types'){
            title='어떤 서비스를 찾으세요?';
            content='<div class="ge-grid">'+Object.entries(labels).map(([id,label])=>button(id,label,id===select.value?'ge-current':'')).join('')+'</div>'+button('guide','아직 잘 모르겠어요 →');
        }else if(screen==='life'){
            title='평소 어떤 도움이 필요하세요?';
            content='<p>생활과 이동 · 해당하는 항목을 골라 주세요.</p>'+controls(life);
            action=nextButton('family','가족 돌봄 환경 확인하기');
        }else if(screen==='family'||screen==='gaps'){
            title='언제 돌봄이 필요하세요?';
            content=(screen==='gaps'?'<p>저장한 정보에서 빠진 항목만 확인합니다.</p>'+button('life','입력 내용 수정 〉'):'')+
                controls(screen==='gaps'?gaps:family);
            action=nextButton('recommend','돌봄유형 살펴보기');
        }else if(screen==='recommend'){
            title='어떤 방식이 더 좋으세요?';
            const candidates=recommend(draft);
            content='<p>생활 방식에 따른 안내입니다. 급여 자격과 실제 이용 가능 여부는 별도 확인이 필요합니다.</p>'+
                (candidates.length?candidates.map(({type,reason,check})=>button(type,labels[type]+' 〉<small>'+reason+'</small><small>'+check+'</small>','ge-choice')).join(''):
                '<p>추천할 정보가 부족해요. 낮에 센터를 이용하거나 집으로 방문을 받을 수 있어요.</p>')+
                button('life','답변 수정')+button('types','전체 돌봄유형 보기 →');
        }else if(screen==='save'){
            title='돌봄정보에도 저장할까요?';
            content=savePanel(context,{...draft,preferredServiceType:select.value});
            action=button('back','이번 검색에만 적용','ge-next');
        }else{
            title='부모님께 어떤 도움이 필요하세요?';
            content=button('types',name()+'　 유형 변경 〉','ge-choice ge-current')+button('guide','어떤 돌봄이 맞을지 잘 모르겠어요 →')
                +groupsFor(select.value).map(([legend,items])=>`<fieldset><legend>${legend}</legend><div class="ge-options">${items.map(x=>`<button type="button" data-answer="${x}" aria-pressed="${answers.has(x)}">${x}</button>`).join('')}</div></fieldset>`).join('');
            action=nextButton('search','지역과 검색 조건 확인하기');
        }
        const heading=screen==='save'?'변경 전 확인':['life','family','gaps','recommend'].includes(screen)?'선택한 돌봄정보':name();
        host.innerHTML=`<section>${trail.length?button('back','‹ 이전'):''}<h2 tabindex="-1">${title}</h2><div class="ge-banner">${screen==='save'?'':banner()}</div>${content}</section>
            <aside class="${action&&screen!=='save'?'ge-dock':''}"><button type="button" class="ge-toggle" aria-controls="geDetails" aria-expanded="false">이번 검색 조건 보기</button><div id="geDetails"><h3>이번 검색 조건</h3><strong>${heading}</strong><p aria-live="polite"></p><small>직접 저장하기 전까지 원본은 바뀌지 않습니다.</small></div>${action}</aside>`;
        summary();
        if(focus){
            host.querySelector('h2').focus({preventScroll:true});
            host.scrollIntoView({block:'start',behavior:'instant'});
        }
    }
    function summary(){host.querySelector('[aria-live]').textContent=info()||'선택한 추가 조건이 없습니다.';}
    function previous(){
        if(saving)return true;
        if(!trail.length)return false;
        if(screen==='search')invalidate();
        show(trail.pop());
        return true;
    }
    function reset(logout=false){
        generation++;saving=false;
        if(logout){
            context=null;
            review.replaceChildren();
        }
        status=logout?'계정이 변경되었습니다.':'이번 검색에만 적용합니다.';
        trail.length=0;answers.clear();imported.clear();draft={};applied=false;touched=true;
        onClear();
        show(route);
    }
    function apply(profile){
        draft=fromProfile(profile);
        answers.clear();imported.clear();reflect();
        for(const item of answers)imported.add(item);
        applied=true;
        if(!params.has('type')&&!touched&&Object.hasOwn(labels,draft.preferredServiceType))changeType(draft.preferredServiceType);
    }
    function changeType(type){
        if(select.value===type)return;
        select.value=type;
        select.dispatchEvent(new Event('change',{bubbles:true}));
        syncTypeChoices();
    }
    async function commit(){
        const op=++generation;
        saving=true;
        host.querySelectorAll('button').forEach(b=>b.disabled=true);
        try{
            const result=await saveMatching(host,context,{...draft,preferredServiceType:select.value});
            if(op!==generation)return;
            if(result.conflict){
                const before=fromProfile(context.profile);
                const changes=Object.fromEntries(Object.entries(draft).filter(([key])=>JSON.stringify(before[key])!==JSON.stringify(draft[key])));
                context=result.fresh;
                draft={...fromProfile(context.profile),...changes};reflect();
                show('save');
                host.querySelector('h2').after(Object.assign(document.createElement('p'),{textContent:'다른 화면에서 변경되었습니다. 최신 내용과 비교하고 다시 확인해 주세요.'}));
                return;
            }
            context=result;applied=true;onSaved(result);
            window.dispatchEvent(new Event('care:recipient-changed'));
            show(trail.pop()||'search');
            review.querySelector('p').textContent='내 돌봄정보에 저장했습니다.';
        }catch(error){
            if(op===generation)host.querySelector('[role=alert]').textContent=error.message;
        }finally{
            if(op===generation){saving=false;host.querySelectorAll('button').forEach(b=>b.disabled=false);}
        }
    }
    host.addEventListener('click',event=>{
        const b=event.target.closest('button');
        if(!b||saving)return;
        if(b.matches('.ge-toggle')){
            const next=b.getAttribute('aria-expanded')!=='true';
            b.setAttribute('aria-expanded',String(next));
            b.textContent=next?'이번 검색 조건 접기':'이번 검색 조건 보기';
            return;
        }
        let {answer,go,field,value}=b.dataset;
        if(go==='retry'){retry();return;}
        touched=true;
        if(field){
            toggle(draft,field,value);reflect();
            for(const el of b.parentElement.children){
                const id=el.dataset.value;
                const active=fields[field][2]==='single'?draft[field]===id:draft[field]?.includes(field==='preferredDays'?Number(id):id);
                el.setAttribute('aria-pressed',String(!!active));
            }
            summary();return;
        }
        if(answer){
            chooseAnswer(answer);
            for(const el of host.querySelectorAll('[data-answer]'))el.setAttribute('aria-pressed',String(answers.has(el.dataset.answer)));
            summary();return;
        }
        if(go==='reset')return reset();
        if(go==='commit')return void commit();
        if(go==='restore'){apply(context.profile);onSaved(context);return show(screen);}
        if(go==='back')return previous();
        trail.push(screen);
        if(go==='guide'){
            gaps=missing(draft);
            go=!applied?'life':gaps.length?'gaps':'recommend';
        }
        if(Object.hasOwn(labels,go)){
            changeType(go);
            show(screen==='recommend'?'search':route==='needs'?'needs':'search');
        }else show(go);
    });
    review.addEventListener('click',event=>{
        if(event.target.closest('[data-go=edit]'))previous();
        if(event.target.closest('[data-go=save]')){trail.push('search');show('save');}
    });
    show(route,false);
    return {
        reset,effectiveProfile,previous,
        restore(){
            if(context?.profile){apply(context.profile);updateReview();}
        },
        typeChanged(){if(screen==='search')updateReview();},
        priorities:()=>priorities(select.value,chosen(),draft),
        detach(){
            if(!applied)return;
            applied=false;status='이번 검색에만 적용합니다.';
            for(const item of imported)answers.delete(item);
            imported.clear();draft={};
            if(screen==='search')updateReview();else show(screen,false);
        },
        prefill(data,error){
            context=data;
            status=error?(error.status===401?'로그인이 만료되었습니다.':'돌봄정보 조회 실패'):!data?'로그인 없이도 검색할 수 있어요.':data.profile?'이번 검색에만 적용합니다.':'저장된 돌봄정보가 없습니다.';
            if(screen==='save'&&!saving)show('save',false);
            if(!touched&&data?.profile){apply(data.profile);show(route,false);return true;}
            const bannerHost=host.querySelector('.ge-banner');
            if(bannerHost&&screen!=='save')bannerHost.innerHTML=banner();
            return false;
        }
    };
}
