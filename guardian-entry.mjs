// Only the temporary selection lives here. Never send it to the URL or workspace conditions.
const common = ['실내 부축','화장실 동행','식사 보조'];
const concerns = ['시야 불편','낙상','기억력','없음'];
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
const followUps = {
    '실내 부축':'실내 이동 시 부축을 받을 수 있나요?',
    '화장실 동행':'화장실까지 직원이 동행해 주시나요?',
    '승하차 도움':'차량에 타고 내릴 때 부축해 주시나요?',
    '송영 필수':'집 앞까지 송영이 가능한가요?',
    '시야 불편':'이동 중 장애물을 피하도록 안내해 주시나요?',
    '담당자 배정':'담당자 배정까지 얼마나 걸리나요?'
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
export function mountGuardianEntry({labels,select,stage,host,invalidate,syncTypeChoices,onClear}) {
    const main=host.parentElement;
    const review=document.createElement('div');
    review.id='guardianReview';
    stage.before(review);
    const answers=new Set(), imported=new Set();
    const trail=[];
    const route=new URLSearchParams(location.search).get('entry')==='needs'?'needs':'match';
    let screen=route, touched=false, applied=false;
    const name=()=>labels[select.value];
    const chosen=()=>applicable(select.value,answers);
    const button=(id,label,style='ge-link')=>`<button type="button" class="${style}" data-go="${id}">${label}</button>`;
    function updateReview(){
        review.innerHTML=button('edit','‹ 선택 내용 수정')+'<span></span>';
        review.querySelector('span').textContent=chosen().length?'상담 시 확인할 항목 · '+chosen().join(' · '):'';
    }
    function show(next,focus=true){
        screen=next;
        main.classList.toggle('guardian-start',screen!=='search');
        host.hidden=screen==='search';
        if(host.hidden){
            updateReview();
            if(focus)review.querySelector('button').focus();
            return;
        }
        const saved=applied?'<p>저장한 돌봄정보를 적용했습니다. '+button('reset','새로 입력')+'</p>':'';
        let title,content,action='';
        if(screen==='match'){
            title='찾고 계신 돌봄유형이 있으신가요?';
            content=button('search',name()+'로 계속하기 →<small>지역과 희망 조건을 확인합니다.</small>','ge-choice ge-current')
                +button('types','다른 유형으로 찾기 →<small>원하는 서비스를 직접 선택합니다.</small>','ge-choice')
                +button('guide','아직 잘 모르겠어요 →<small>생활 방식에 맞는 서비스를 살펴보세요.</small>','ge-choice');
        }else if(screen==='types'){
            title='어떤 서비스를 찾으세요?';
            content='<div class="ge-grid">'+Object.entries(labels).map(([id,label])=>button(id,label,id===select.value?'ge-current':'')).join('')+'</div>'+button('guide','아직 잘 모르겠어요 →');
        }else if(screen==='guide'){
            title='어떤 방식의 도움이 필요하세요?';
            content=[['daycare','낮에는 센터에서 지내고 저녁에 귀가'],['home-care','집에서 일상생활 도움 받기'],['short-stay','며칠 동안 숙박하며 돌봄 받기'],['facility','장기 입소 알아보기']]
                .map(([id,label])=>button(id,label+'<small>'+labels[id]+' 〉</small>','ge-choice')).join('')+button('types','전체 돌봄유형 보기 →');
        }else{
            title='부모님께 어떤 도움이 필요하세요?';
            content=button('types',name()+'　 유형 변경 〉','ge-choice ge-current')+button('guide','어떤 돌봄이 맞을지 잘 모르겠어요 →')
                +groupsFor(select.value).map(([legend,items])=>`<fieldset><legend>${legend}</legend><div class="ge-options">${items.map(x=>`<button type="button" data-answer="${x}" aria-pressed="${answers.has(x)}">${x}</button>`).join('')}</div></fieldset>`).join('');
            action=button('search','지역과 검색 조건 확인하기','ge-next');
        }
        host.innerHTML=`<section>${!trail.length?'':button('back','‹ 이전')}<h2 tabindex="-1">${title}</h2>${saved}${content}</section>
            <aside><h3>이번 검색 조건</h3><strong>${name()}</strong><p aria-live="polite"></p><small>기관에서 확인할 내용은 상담 질문에 반영합니다. 이번 선택은 돌봄정보 원본을 바꾸지 않습니다.</small>${action}</aside>`;
        summary();
        if(focus)host.querySelector('h2').focus();
    }
    function summary(){host.querySelector('[aria-live]').textContent=chosen().join(' · ')||'선택한 추가 조건이 없습니다.';}
    function reset(){
        trail.length=0;answers.clear();applied=false;touched=true;
        onClear();
        show(route);
    }
    host.addEventListener('click',event=>{
        const b=event.target.closest('button');
        if(!b)return;
        touched=true;
        const {answer,go}=b.dataset;
        if(answer){
            imported.delete(answer);
            toggleAnswer(answers,answer);
            for(const el of host.querySelectorAll('[data-answer]'))el.setAttribute('aria-pressed',String(answers.has(el.dataset.answer)));
            summary();
            return;
        }
        if(go==='reset')return reset();
        if(go==='back')return show(trail.pop()||route);
        trail.push(screen);
        if(Object.hasOwn(labels,go)){
            if(select.value!==go){
                select.value=go;
                select.dispatchEvent(new Event('change',{bubbles:true}));
                syncTypeChoices();
            }
            show(screen==='guide'||route==='needs'||trail.includes('needs')?'needs':'search');
        }else show(go);
    });
    review.addEventListener('click',event=>{
        if(event.target.closest('[data-go=edit]')){invalidate();show(trail.pop()||route);}
    });
    show(route,false);
    return {
        reset,
        typeChanged(){if(screen==='search')updateReview();},
        questions:()=>chosen().map(x=>followUps[x]||x+' 관련 지원과 이용 조건을 확인할 수 있나요?'),
        detach(){
            if(!applied)return;
            applied=false;
            for(const item of imported)answers.delete(item);
            imported.clear();
            if(screen==='search')updateReview();
            else show(screen,false);
        },
        prefill(profile){
            if(touched||!profile)return false;
            answers.clear();
            if(profile.mobility==='assisted')answers.add('실내 부축');
            if(profile.careNeeds?.includes('meals'))answers.add('식사 보조');
            if(profile.careNeeds?.includes('cognitive'))answers.add('기억력');
            for(const item of answers)imported.add(item);
            applied=true;show(route,false);return true;
        }
    };
}
