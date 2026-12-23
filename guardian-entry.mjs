import {CARE_NEEDS,recipientSummary} from './care-recipient-model.mjs';
import {escapeHtml as esc} from './care-photos-common.js';
import {priorities} from './care-match-evidence.mjs';
// Only the temporary selection lives here. Never send it to the URL or workspace conditions.
// SOFTM-GUARDIAN6 START 날짜:20261224 : 상태 → 환경 → 추천 → 유형별 이용 조건
const common = ['실내 부축','화장실 동행','식사 보조'];
const concerns = ['시야 불편','길 찾기 어려움','낙상','기억력','없음'];
const days = ['평일','토요일','일요일'];
const groups = {
    daycare: [['센터에 다니는 날',days],['차량 이용',['송영 필수','직접 이동','미정']]],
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
        ...(type==='daycare'?[['승하차',['승하차 도움']]]:[]),...(groups[type]||[]),['특히 신경 쓸 부분',concerns]];
}
export function applicable(type, answers) {
    return groupsFor(type).flatMap(([,items])=>items).filter(x=>answers.has(x)&&x!=='없음');
}
export function toggleAnswer(answers,item) {
    if (answers.delete(item)) return;
    if (item==='없음') concerns.forEach(x=>answers.delete(x));
    if (concerns.includes(item)) answers.delete('없음');
    if(['직접 이동','송영 필수','미정'].includes(item))for(const x of ['직접 이동','송영 필수','미정'])answers.delete(x);
    answers.add(item);
}
import {fields,life,family,fromProfile,describe,toggle,recommend,clarification,missing} from './care-recommendation.mjs';
import {savePanel,saveMatching} from './care-matching-save.mjs';

const linked=['mobilitySupport','sensoryNeeds','mealSupport','transportNeeds'];
export function mountGuardianEntry({labels,typeIcon,select,stage,host,invalidate,syncTypeChoices,onClear,onSaved,retry,onReview}){
    const main=host.parentElement, review=document.createElement('div');
    review.id='guardianReview';
    stage.before(review);
    const trail=[], answers=new Set(), imported=new Set();
    const params=new URLSearchParams(location.search);
    const route=params.get('entry')==='needs'?'life':'match';
    const byType=new Map(), partialDays=new Map(), dates=new Map();
    let extras=new Set(), conflicts=[], withConditions=false;
    function schedule(){
        if(!['short-stay','facility'].includes(select.value))return '';
        const [start='',end='']=dates.get(select.value)||[];
        return '<fieldset><legend>희망 일정 · 이번 검색에서만 사용</legend><label>시작일 <input type="date" data-visit="0" value="'+esc(start)+'"></label>'+
         (select.value==='short-stay'?'<label>종료일 <input type="date" data-visit="1" min="'+esc(start)+'" value="'+esc(end)+'"></label>':'')+'</fieldset>';
    }
    host.addEventListener('change',event=>{
        const el=event.target;
        if(el.dataset.visit===undefined)return;
        const values=dates.get(select.value)||[];
        values[Number(el.dataset.visit)]=el.value;
        dates.set(select.value,values);
        const end=host.querySelector('[data-visit="1"]');
        if(end)end.min=values[0]||'';
        summary();
    });
    let activeType=select.value, resolution=null;
    let screen=route, applied=false, context=null, draft={}, status='저장한 돌봄정보 확인 중…';
    let saving=false, generation=0;
    const name=()=>labels[select.value];
    const button=(id,label,style='ge-link')=>`<button type="button" class="${style}" data-go="${id}">${label}</button>`;
    const days=()=>draft.preferredDays||[];
    function refreshNeeds(b){
        const y=b.getBoundingClientRect().top;
        const selector=b.dataset.field?'[data-field="preferredDays"][data-value="'+b.dataset.value+'"]':'[data-answer="'+CSS.escape(b.dataset.answer)+'"]';
        show('needs',false);
        const replacement=host.querySelector(selector);
        if(replacement){
            replacement.focus({preventScroll:true});
            const delta=replacement.getBoundingClientRect().top-y;
            if(Math.abs(delta)>1)window.scrollBy(0,delta);
        }
    }
    function reflect(){
        for(const key of linked){
            for(const [id,label] of Object.entries(fields[key][1])){
                if(draft[key]?.includes(id))answers.add(label);
                else answers.delete(label);
            }
        }
        for(const [label,active] of [['평일',[1,2,3,4,5].every(x=>days().includes(x))],['토요일',days().includes(6)],['일요일',days().includes(7)]]){
            if(active)answers.add(label);else answers.delete(label);
        }
    }
    function chooseAnswer(item){
        if(!['평일','토요일','일요일'].includes(item)&&!['송영 필수','직접 이동','미정'].includes(item)){
            toggleAnswer(extras,item);return;
        }
        imported.delete(item);
        toggleAnswer(answers,item);
        for(const key of linked){
            const entries=Object.entries(fields[key][1]);
            if(entries.some(([,label])=>label===item)||(item==='없음'&&key==='mobilitySupport')||(item==='낙상'&&key==='sensoryNeeds')){

                draft[key]=entries.filter(([,label])=>answers.has(label)).map(([id])=>id);
            }
        }
        if(['평일','토요일','일요일'].includes(item)){
            const ids=item==='평일'?[1,2,3,4,5]:[item==='토요일'?6:7];
            if(item==='평일'){
                if(answers.has(item))partialDays.set(activeType,days().filter(x=>x<=5));
                else{
                    draft.preferredDays=[...new Set([...(partialDays.get(activeType)||[]),...days().filter(x=>x>5)])].sort();
                    reflect();return;
                }
            }
            draft.preferredDays=answers.has(item)?[...new Set([...days(),...ids])].sort():days().filter(x=>!ids.includes(x));
        }
    }
    function chosen(){
        const list=applicable(select.value,answers).filter(x=>!['보행기','인지활동'].includes(x));
        for(const item of extras)if(!list.includes(item))list.push(item);
        if(!['daycare','home-care','home-bath','home-nursing'].includes(select.value))return list;
        return [...new Set(list)];
    }
    function effectiveProfile(profile){
        if(!applied||!profile)return profile;
        return {...profile,mobility:draft.mobility||profile.mobility,careNeeds:needsList()};
    }
    function info(){
        const keys=[...life,...family,...(draft.careTimeSlots?.some(x=>['night','all'].includes(x))?['nightPlan']:[]),'transportNeeds','preferredDays'].filter(k=>k!=='transportNeeds'||select.value==='daycare'||['life','family','gaps','recommend'].includes(screen));
        const parts=keys.filter(k=>draft[k]?.length).map(k=>describe(draft,k));
        if(dates.get(select.value)?.some(Boolean))parts.push(dates.get(select.value).filter(Boolean).join(" ~ "));
        if(needsList().length)parts.push(needsList().map(k=>CARE_NEEDS[k]).filter(Boolean).join(' · '));
        return [...new Set([...parts,...chosen().filter(x=>!parts.some(p=>p.includes(x)))])].join(' · ');
    }
    function banner(){
        if(screen==='restore')return '';
        if(applied)return '<p>저장한 돌봄정보 적용 중 '+button('reset','새로 입력')+'</p>';
        return '<p role="status">'+status+(context?.profile?button('restore','저장한 돌봄정보 불러오기'):'')+(status.includes('실패')?button('retry','다시 시도'):'')+'</p>';
    }
    function needsList(){
        const list=new Set(applied?context?.profile?.careNeeds:[]);
        if(draft.rehab)list.add('rehabilitation');else if(draft.rehab==='')list.delete('rehabilitation');
        return [...list];
    }
    function questions(separate){
        return priorities(select.value,chosen(),{...draft,careNeeds:needsList()},separate);
    }
    function updateReview(){
        review.innerHTML=button('edit','‹ 선택 내용 수정')+button('save','돌봄정보에 저장')+
            '<p>이번 검색에만 적용 · '+name()+'</p><span></span>';
        review.querySelector('span').textContent=info()?'기관에 확인할 내용 · '+info():'지역과 거리로 직접 검색합니다.';
        const separate=new Set();
        questions(separate);
        if(separate.size){
            const note=document.createElement('p');
            note.textContent='이 유형의 상담 질문에 포함되지 않아 별도로 확인할 항목 · '+[...separate].join(', ');
            review.append(note);
        }
    }
    function controls(keys,onlyBoarding=false,subset=null,heading=null){
        return keys.map(k=>{
            const [label,opts,kind]=fields[k];
            return `<fieldset><legend>${heading||(onlyBoarding?'차량에 타고 내릴 때':label)}</legend><div class="ge-options">${Object.entries(opts).filter(([id])=>( !onlyBoarding||id==='boarding')&&(!subset||subset.includes(id))).map(([id,value])=>{
                const active=kind==='single'?draft[k]===id:draft[k]?.includes(k==='preferredDays'?Number(id):id);
                return `<button type="button" data-answer="${value}" data-field="${k}" data-value="${id}" aria-pressed="${!!active}">${value}</button>`;
            }).join('')}</div></fieldset>`;
        }).join('');
    }
    function nightControls(){
        return draft.careTimeSlots?.some(t=>['night','all'].includes(t))?controls(['nightPlan']):'';
    }
    function show(next,focus=true){
        const question=next==='recommend'?clarification(draft):null;
        screen=question&&!resolution?'clarify':next;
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
            title='어떻게 기관을 찾아볼까요?';
            withConditions=false;
            content=button('guide','부모님 상태로 찾기 →<small>필요한 도움을 고르면 돌봄유형과 이유를 알려드려요.</small>','ge-choice ge-current')
                +button('types','돌봄유형 직접 선택하기 →<small>원하는 유형을 선택하고 지역과 거리로 바로 검색해요.</small>','ge-choice')
                +button('search',typeIcon(select.value)+name()+'로 계속하기 →','ge-choice');
        }else if(screen==='restore'){
            title='저장한 돌봄정보를 사용할까요?';
            const saved=fromProfile(context.profile);
            content='<p>'+esc(recipientSummary(context.profile))+'</p>'+Object.keys(fields).filter(k=>saved[k]?.length).map(k=>'<p>'+fields[k][0]+' · '+esc(describe(saved,k))+'</p>').join('')+
                '<p>불러오면 현재 입력을 교체합니다. 저장한 원본은 바뀌지 않아요.</p>'+button('quick','불러와서 바로 추천받기','ge-choice');
            action=nextButton('import','불러와서 확인하기');
        }else if(screen==='types'){
            title='필요한 돌봄';
            content=(trail.at(-1)==='match'?'<label><input type="checkbox" data-with-conditions> 유형 선택 후 이용 조건도 추가하기</label>':'')+'<div class="ge-grid">'+Object.entries(labels).map(([id,label])=>button(id,typeIcon(id)+label,id===select.value?'ge-current':'')).join('')+'</div>'+button('guide','부모님 상태로 추천받기 →');
        }else if(screen==='life'){
            title='부모님께 어떤 도움이 필요하세요?';
            content='<p>1 / 2　일상생활 · 여러 항목을 선택할 수 있어요.</p>'+button('types','유형을 알고 있어요 · 직접 선택하기 〉')+
                controls(['mobility'])+controls(['mobilitySupport'],false,['arm','walker'],'이동할 때')+controls(['transportNeeds'],true)+
                controls(['mobilitySupport'],false,['toilet','dressing'],'일상생활')+controls(['mealSupport'])+
                controls(['mobilitySupport'],false,['fall'],'안전')+controls(['sensoryNeeds'])+controls(['rehab'])+
                controls(['mobilitySupport'],false,['equipment'],'용품 문의')+controls(['behaviorNeeds','grade','eligibleBenefits']);
            action=nextButton('family','돌봄 시간과 장소 선택하기');
        }else if(screen==='gaps'){
            title='아직 답하지 않은 항목만 확인해 주세요';
            content=controls(missing(draft))+'<div id="geNight">'+nightControls()+'</div>';
            action=nextButton('recommend','돌봄유형 추천받기');
        }else if(screen==='family'){
            title='언제, 어디서 돌봄이 필요하세요?';
            content='<p>2 / 2　가족이 돌보기 어려운 시간과 원하는 장소를 선택하세요. 모르는 항목은 건너뛸 수 있어요.</p>'+controls(family)+
                '<div id="geNight">'+nightControls()+'</div>';
            action=nextButton('recommend','돌봄유형 추천받기');
        }else if(screen==='clarify'){
            title=question.question;
            content='<p>선택하신 조건이 겹쳐서 한 가지만 더 확인할게요. 이번 추천에만 반영됩니다.</p>'+
                [...question.choices,['unknown','잘 모르겠어요 · 함께 비교하기']].map(([id,label])=>button('resolve-'+id,label,'ge-choice')).join('');
        }else if(screen==='recommend'){
            title='부모님께 맞는 돌봄유형을 살펴보세요';
            const candidates=recommend(draft,resolution);
            const compare=!candidates.length;
            const nightOnly=draft.careTimeSlots?.some(x=>['night','all'].includes(x))&&(!draft.nightPlan||draft.nightPlan==='unknown');
            content=(question&&resolution==='unknown'?'<p>우선순위를 정하지 않고 함께 비교합니다.</p>':'')+(nightOnly?'<p>야간 방문과 숙박 중 어느 쪽이 필요한지 이전 화면에서 선택하면 더 구체적으로 안내할 수 있어요.</p>':'')+'<p>급여 자격과 실제 이용 가능 여부는 별도 확인이 필요합니다.</p>'+
                (compare&&nightOnly?button('family','야간 방문·숙박·장기 입소 중 선택하기','ge-choice'):
                compare?'<p>아직 한 유형을 정하기 어려워요. 집에서 방문 도움을 받을지, 낮에 센터를 이용할지 비교해 보세요.</p>'+
                    ['home-care','daycare'].map(k=>button(k,typeIcon(k)+labels[k]+(k==='daycare'?' · 낮에 센터 이용':' · 집에서 방문 도움'),'ge-choice')).join(''):'')+
                candidates.map(({type,reason,check,role},i)=>(i===2?'<details><summary>다른 유형과 추가 서비스 보기</summary>':'')+button(type,'<small>'+role+'</small>'+typeIcon(type)+labels[type]+' 〉<small>'+reason+'</small><small>'+check+'</small><b>이 유형으로 기관 찾기 →</b>','ge-choice')).join('')+(candidates.length>2?'</details>':'')+
                (nightOnly?'':button('life','답변 수정'))+button('types','전체 돌봄유형 보기 →');
        }else if(screen==='conflicts'){
            title='다른 화면에서 변경된 항목이 있어요';
            content=conflicts.map(({key,before,remote})=>'<fieldset><legend>'+fields[key][0]+'</legend>이전 값 · '+describe(before,key)+
                '<label><input type="radio" name="resolve-'+key+'" value="remote"> 최신 저장값 · '+describe(remote,key)+'</label>'+
                '<label><input type="radio" name="resolve-'+key+'" value="mine"> 이번 선택 · '+describe(draft,key)+'</label></fieldset>').join('')+'<p role="alert"></p>';
            action=nextButton('resolved','선택 결과 확인하기');

        }else if(screen==='save'){
            title='돌봄정보에도 저장할까요?';
            content=savePanel(context,{...draft,preferredServiceType:select.value});
            action=button('back','이번 검색에만 적용','ge-next');
        }else{
            title='이용 조건을 선택해 주세요';
            content=button('types',typeIcon(select.value)+name()+'　 유형 변경 〉','ge-choice ge-current')+
                (select.value==='daycare'&&draft.transportNeeds?.includes('boarding')?button('life','승하차 도움 선택됨 · 상태 수정'):'')
                +schedule()+(['daycare','home-care','home-bath','home-nursing'].includes(select.value)?controls(['preferredDays'],false,null,'이용 요일 · 개별 선택'):'')
                +groups[select.value].map(([legend,items])=>`<fieldset><legend>${legend}</legend><div class="ge-options">${items.map(x=>`<button type="button" data-answer="${x}" aria-pressed="${extras.has(x)||(!['보행기','인지활동'].includes(x)&&answers.has(x))}">${x}</button>`).join('')}</div></fieldset>`).join('');
            action=nextButton('search','지역과 검색 조건 확인하기');
        }
        const heading=screen==='save'?'변경 전 확인':['life','family','restore','recommend'].includes(screen)?'선택한 돌봄정보':name();
        host.innerHTML=`<section>${trail.length?button('back','‹ 이전'):''}<h2 tabindex="-1">${title}</h2><div class="ge-banner">${screen==='save'?'':banner()}</div>${content}</section>
            <aside class="${action&&screen!=='save'?'ge-dock':''}"><button type="button" class="ge-toggle" aria-controls="geDetails" aria-expanded="false">이번 검색 조건 보기</button><div id="geDetails"><h3>이번 검색 조건</h3><strong>${heading}</strong><p aria-live="polite"></p><small>직접 저장하기 전까지 원본은 바뀌지 않습니다.</small></div>${action}</aside>`;
        if(screen==='match'){
            const banner=host.querySelector('.ge-banner');
            host.querySelector('[data-go=types]').after(banner);
        }
        summary();
        if(focus){
            host.querySelector('h2').focus({preventScroll:true});
            host.scrollIntoView({block:'start',behavior:'instant'});
        }
    }
    function summary(){host.querySelector('[aria-live]').textContent=info()||'선택한 추가 조건이 없습니다.';}
    function previous(){
        if(saving)return true;
        if(screen==='conflicts'){conflicts=[];show('search');return true;}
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
        trail.length=0;extras.clear();partialDays.clear();dates.clear();conflicts=[];byType.clear();answers.clear();imported.clear();draft={};applied=false;
        onClear();
        show(route);
    }
    function apply(profile){
        byType.clear();extras.clear();partialDays.clear();dates.clear();
        activeType=select.value;
        for(const [type,p] of Object.entries(profile.servicePreferences||{})){
            if(Object.hasOwn(labels,type))byType.set(type,{days:p.preferredDays,transport:p.transportNeeds,extras:[]});
        }
        draft=fromProfile(profile);
        if(Object.hasOwn(labels,draft.preferredServiceType)&&draft.preferredServiceType!==select.value){
            byType.set(draft.preferredServiceType,{days:draft.preferredDays,transport:draft.transportNeeds,extras:[]});
            const current=byType.get(select.value);
            if(current?.days)draft.preferredDays=current.days;
            else delete draft.preferredDays;
            if(draft.transportNeeds?.includes('boarding'))draft.transportNeeds=['boarding'];
            else delete draft.transportNeeds;
            if(current?.transport?.length)draft.transportNeeds=[...current.transport,...(draft.transportNeeds||[])];
        }
        answers.clear();imported.clear();reflect();
        for(const item of answers)imported.add(item);
        applied=true;

    }
    function switchPreferences(type){
        if(type===activeType)return;

        byType.set(activeType,{days:draft.preferredDays,transport:draft.transportNeeds,extras:[...extras]});
        const saved=byType.get(type);
        if(saved?.days)draft.preferredDays=saved.days;else delete draft.preferredDays;
        const boarding=draft.transportNeeds?.includes('boarding');
        draft.transportNeeds=[...(saved?.transport||[]).filter(x=>x!=='boarding'),...(boarding?['boarding']:[])];
        if(!draft.transportNeeds.length&&!saved?.transport)delete draft.transportNeeds;
        extras=new Set(saved?.extras||[]);
        activeType=type;reflect();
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
                apply(context.profile);
                const remote={...draft};
                conflicts=Object.keys(changes).filter(k=>fields[k]&&describe(before,k)!==describe(remote,k)&&describe(remote,k)!==describe(changes,k)).map(key=>({key,before,remote}));
                draft={...draft,...changes};reflect();
                if(conflicts.length){show('conflicts');return;}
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
        if(go?.startsWith('resolve-')){
            resolution=go.slice(8);
            show('recommend');return;
        }
        if(go==='recommend')resolution=null;
        if(go==='retry'){retry();return;}

        if(go==='resolved'){
            for(const {key,remote} of conflicts){
                const choice=host.querySelector('[name="resolve-'+key+'"]:checked');
                if(!choice){host.querySelector('[role=alert]').textContent='모든 항목을 선택해 주세요.';return;}
                if(choice.value==='remote')draft[key]=remote[key]??'';
            }
            conflicts=[];reflect();show('save');return;
        }
        if(go==='search'&&host.querySelector('input:invalid'))return host.querySelector('input:invalid').reportValidity();
        if(field){
            toggle(draft,field,value);reflect();
            for(const el of b.parentElement.children){
                const id=el.dataset.value;
                const active=fields[field][2]==='single'?draft[field]===id:draft[field]?.includes(field==='preferredDays'?Number(id):id);
                el.setAttribute('aria-pressed',String(!!active));
            }
            if(field==='careTimeSlots')host.querySelector('#geNight').innerHTML=nightControls();
            if(field==='preferredDays'){refreshNeeds(b);return;}
            summary();return;
        }
        if(answer){
            chooseAnswer(answer);
            refreshNeeds(b);return;
        }
        if(screen==='conflicts'&&go==='back'){conflicts=[];return show('search');}
        if(go==='reset')return reset();
        if(go==='commit')return void commit();
        if(go==='quick'&&context?.profile){
            apply(context.profile);onSaved(context);resolution=null;
            trail.push(screen);
            return show(missing(draft).length?'gaps':'recommend');
        }
        if(go==='import'){
            if(!context?.profile)return show(route);
            apply(context.profile);onSaved(context);
            if(trail.at(-1)==='life')trail.pop();
            return show('life');
        }
        if(go==='back')return previous();
        trail.push(screen);
        if(go==='guide')go='life';
        if(Object.hasOwn(labels,go)){
            withConditions=host.querySelector('[data-with-conditions]')?.checked;
            changeType(go);
            show(screen==='types'&&trail.at(-2)==='match'&&!withConditions?'search':'needs');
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
        typeChanged(){switchPreferences(select.value);if(screen==='search')updateReview();},
        specialist:()=>draft.behaviorNeeds?.includes('specialist')||applied&&context?.profile?.careNeeds?.includes('dementia'),
        priorities:()=>questions(),
        detach(){
            if(!applied)return;
            applied=false;status='이번 검색에만 적용합니다.';
            for(const item of imported)answers.delete(item);
            imported.clear();byType.clear();draft={};
            if(screen==='search')updateReview();else show(screen,false);
        },
        prefill(data,error){
            context=data;
            status=error?(error.status===401?'로그인이 만료되었습니다.':'돌봄정보 조회 실패'):!data?'로그인 없이도 검색할 수 있어요.':data.profile?'이번 검색에만 적용합니다.':'저장된 돌봄정보가 없습니다.';
            if(screen==='save'&&!saving)show('save',false);
            if(screen==='restore')show(data?.profile?'restore':route,false);
            const bannerHost=host.querySelector('.ge-banner');
            if(bannerHost&&screen!=='save')bannerHost.innerHTML=banner();
            return false;
        }
    };
}

// SOFTM-GUARDIAN6 END
