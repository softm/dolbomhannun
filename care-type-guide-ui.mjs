import {nextQuestion,question,recommend,toggle,stepTotal} from './care-type-guide.mjs';

export function mountTypeGuide({labels,apply}) {
    const start = document.getElementById('typeGuideStart');
    const view = document.getElementById('typeGuide');
    const embedded = document.documentElement.classList.contains('analysis-embedded') && window !== window.parent;
    let history = [], selected = [], key, answers;
    const button = (action,text,style='') =>
        `<button type="button" class="${style}" data-guide="${action}">${text}</button>`;

    function results() {
        const items = recommend(answers);
        const group = (alternative,title) => {
            const cards = items.filter(item=>item.alternative===alternative);
            if (!cards.length) return '';
            return `<h3>${title}</h3>` + cards.map(({type,reason}) =>
                button('apply:'+type,`<strong>${labels[type]}</strong><span>${reason}</span><b>이 유형 선택 →</b>`,'tg-card')).join('');
        };
        return '<h2 tabindex="-1">어떤 돌봄을 찾아볼까요?</h2>' +
            (!items.length ? '<p>답변만으로 유형을 좁히기 어려워요. 답변을 수정하거나 직접 유형을 선택해 주세요.</p>' :
            !items.some(i=>!i.alternative) ? '<p>희망 조건에 맞는 유형을 찾지 못했어요. 다른 이용 방식도 살펴보세요.</p>' : '') +
            group(false,'추천 유형') + group(true,'대안') +
            '<p>기관을 찾기 위한 안내입니다. 실제 이용 가능 여부는 기관에 확인하세요.</p>';
    }
    function render(restore=[]) {
        answers = Object.fromEntries(history);
        key = nextQuestion(answers);
        selected = restore;
        const q = key && question(key);
        const header = `<header>${button('back','‹ 이전')}<strong>부모님 상태로 찾기</strong>${embedded?'':button('exit','닫기')}</header>`;
        const prompt = q ? `<small id="tg-progress"><span aria-live="polite">질문 ${history.length+1}/${stepTotal(answers)}</span>${q.multi?' · 여러 개 선택 가능':''}</small>
            <h2 tabindex="-1" aria-describedby="tg-progress">${q.title}</h2>
            <div class="tg-options">${Object.entries(q.choices).map(([value,label])=>
                button('answer:'+value,label,'tg-answer')).join('')}</div>
            ${q.multi?button('next','다음 →','tg-next'):''}` : results();
        view.innerHTML = `<div class="tg-inner">${header}${prompt}${button('exit','직접 유형 선택하기','tg-return')}</div>`;
        if (q?.multi) updateChecks();
        view.scrollTop = 0;
        view.querySelector('h2').focus({preventScroll:true});
    }
    function updateChecks() {
        view.querySelector('#tg-progress span').textContent = `질문 ${history.length+1}/${stepTotal(answers,selected)}`;
        for (const el of view.querySelectorAll('.tg-answer'))
            el.setAttribute('aria-pressed',String(selected.includes(el.dataset.guide.split(':')[1])));
        view.querySelector('.tg-next').disabled = !selected.length;
    }
    start.onclick = () => {
        history = [];
        view.showModal();
        render();
    };
    view.addEventListener('close',()=>{
        if (view.open) return;
        history = []; selected = []; answers = {};
        view.replaceChildren();
        start.focus({preventScroll:true});
    });
    view.onclick = event => {
        const control = event.target.closest('[data-guide]');
        if (!control) return;
        const [action,value] = control.dataset.guide.split(':');
        if (action === 'exit') return view.close();
        if (action === 'apply') {
            view.close();
            apply(value);
            return;
        }
        if (action === 'back') {
            if (!history.length) return view.close();
            const [,previous] = history.pop();
            return render(Array.isArray(previous)?previous:[]);
        }
        if (action === 'answer' && question(key).multi) {
            selected = toggle(selected,value);
            return updateChecks();
        }
        history.push([key, action==='next' ? selected : value]);
        render();
    };
}
