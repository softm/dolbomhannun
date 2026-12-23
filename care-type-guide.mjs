// Each answer belongs to one step. Going back discards all later decisions.
const yesNo = {yes:'네', no:'아니요'};
const questions = {
    goal: ['지금 부모님께 가장 필요한 도움은 무엇인가요?', {
        daily:'식사나 옷 입기 등 일상생활 도움', company:'혼자 계시는 시간의 돌봄',
        bath:'집에서 받는 목욕 도움', nurse:'집에서 받는 간호', equipment:'이동·생활 보조용품',
        short:'잠시 머물 곳', long:'장기간 생활할 곳', hospital:'요양병원 상담'
    }],
    more: ['이 도움 외에 일상 돌봄도 필요하세요?', yesNo],
    admission: ['입원 치료를 위해 요양병원을 알아보고 계세요?', yesNo],
    time: ['언제 돌봄이 필요하세요?', {
        hours:'하루 중 몇 시간', day:'낮 시간 대부분', night:'저녁이나 밤', all:'밤낮으로 계속', short:'며칠 동안 숙박'
    }],
    stay: ['얼마 동안 머물 곳이 필요하세요?', {short:'며칠 동안',long:'장기간 계속'}],
    family: ['가족이나 주변 분이 언제 함께할 수 있나요?', {
        day:'낮', night:'저녁이나 밤', sometimes:'수시로 잠깐', always:'대부분 함께해요', none:'정기적으로 함께하기 어려워요'
    }, true],
    place: ['어디에서 도움받기를 원하세요?', {
        home:'집에서만', prefer:'집을 선호하지만 외출도 가능해요', center:'센터에 다녀오기',
        stay:'기관에서 지내기', any:'장소는 상관없어요'
    }],
    mobility: ['이동할 때 어떤 도움이 필요하세요?', {
        alone:'혼자 이동할 수 있어요', help:'부축이나 보행기가 필요해요',
        chair:'휠체어를 사용해요', bed:'주로 침대에서 생활해요'
    }],
    ride: ['차량을 타고 내릴 때 도와줄 분이 있나요?', {
        family:'가족 등이 도울 수 있어요', service:'기관의 도움이 필요해요', impossible:'외출이 어려워요'
    }],
    needs: ['일상에서 어떤 도움이 더 필요하세요?', {
        daily:'식사·옷 입기', wash:'씻기', move:'이동·화장실 이용', memory:'인지·기억 지원',
        nurse:'방문간호 상담', equipment:'이동·생활 보조용품', none:'추가로 필요한 도움은 없어요'
    }, true],
    bath: ['방문목욕 서비스를 따로 찾으세요?', yesNo],
    specialist: ['치매전담형 기관도 알아볼까요?', yesNo],
    clarify: ['어떤 방식의 돌봄부터 살펴볼까요?', {
        home:'집으로 찾아오는 돌봄', center:'센터에 다녀오는 돌봄', short:'잠시 머무는 돌봄', long:'장기 입소'
    }]
};

export function question(key) {
    const [title, choices, multi=false] = questions[key];
    return {title, multi, choices:{...choices, unknown:'잘 모르겠어요'}};
}

export function toggle(selected, value) {
    const exclusive = v => ['none','unknown','always','sometimes'].includes(v);
    if (selected.includes(value)) return selected.filter(v => v !== value);
    if (exclusive(value)) return [value];
    return [...selected.filter(v => !exclusive(v)), value];
}

const special = {bath:'home-bath', nurse:'home-nursing', equipment:'welfare-equipment'};
const duration = a => a.time === 'short' ? 'short' : a.stay;
function familyGap(a, period) {
    return [period,'all'].includes(a.time) && !!a.family?.length &&
        !a.family.some(v => [period,'always','unknown'].includes(v));
}

export function nextQuestion(a) {
    if (!a.goal) return 'goal';
    if (special[a.goal]) {
        if (!a.more) return 'more';
        if (a.more === 'no') return null;
    }
    if (a.goal === 'hospital') {
        if (!a.admission) return 'admission';
        if (a.admission === 'yes') return null;
    }
    if (['short','long'].includes(a.goal)) {
        if (!a.stay) return 'stay';
    } else if (!a.time) return 'time';
    if (!['short','long'].includes(duration(a))) {
        if (!a.family) return 'family';
        if (!a.place) return 'place';
        if (a.place === 'stay' && !a.stay) return 'stay';
    }
    if (!a.mobility) return 'mobility';
    const considerCenter = !['home','stay'].includes(a.place) && !['short','long'].includes(duration(a))
        && (a.place === 'center' || ['day','all','night'].includes(a.time));
    if (considerCenter && ['help','chair','bed'].includes(a.mobility) && !a.ride) return 'ride';
    if (!a.needs) return 'needs';
    if (a.needs.includes('wash') && a.goal !== 'bath' && !a.bath) return 'bath';
    if (a.needs.includes('memory') && !a.specialist) return 'specialist';
    if (!a.clarify && !recommend(a).length) return 'clarify';
    return null;
}

// Count the default route until a choice adds or skips follow-up questions.
// Forecasts stay local and are never used as the person's actual answers.
export function stepTotal(answers, selection=[]) {
    const route = {...answers};
    const defaults = {goal:'daily', more:'no', admission:'yes', stay:'short',
        family:['unknown'], needs:['none']};
    const current = nextQuestion(route);
    if (current && selection.length) route[current] = selection;
    let step = nextQuestion(route);
    if (step === 'clarify') return Object.keys(route).length + 1;
    while (step && step !== 'clarify') {
        route[step] = defaults[step] ?? 'unknown';
        step = nextQuestion(route);
    }
    return Object.keys(route).length;
}

// Rank within each group only. A different setting never outranks a requested one.
export function recommend(a) {
    const results = [];
    const add = (type, reason, priority, alternative=false) => {
        results.push({type,reason,priority,alternative});
    };
    if (a.admission === 'yes') {
        add('nursing-hospital','입원 치료를 위한 요양병원을 찾고 계세요. 입원 가능 여부는 의료진과 상담해 주세요.',5);
        return results;
    }
    const needs = key => a.needs?.includes(key);
    const place = a.clarify && a.clarify !== 'unknown' ? a.clarify : a.place;
    const stay = ['short','long'].includes(a.clarify) ? a.clarify : duration(a);
    const resident = ['short','long'].includes(stay) || place === 'stay';
    const home = place === 'home' || place === 'prefer';
    const atCenter = place === 'center';
    const daily = a.goal === 'daily' || a.more === 'yes' || ['move','daily','wash'].some(needs);
    const gap = familyGap(a,'day');
    const nightGap = familyGap(a,'night');
    const aroundClock = ['night','all'].includes(a.time);
    const outside = a.ride !== 'impossible';
    const primary = special[a.goal];
    const otherSetting = resident || atCenter;
    const nightNote = nightGap ? ' 밤에 가족이 함께하기 어려우므로 야간 지원이 가능한지 별도로 확인하세요.' : '';
    const mobilityNote = ['help','chair','bed'].includes(a.mobility) ?
        ' 이동할 때 받을 수 있는 도움도 확인하세요.' : '';
    if (primary === 'home-nursing' || needs('nurse'))
        add('home-nursing','집에서 간호받기를 원하셨어요. 방문간호지시서가 필요하니 발급 절차를 확인하세요.',primary==='home-nursing'?8:2,otherSetting);
    if (primary === 'home-bath' || a.bath === 'yes')
        add('home-bath','집에서 목욕 도움을 요청하셨어요. 이용 가능한 장비와 방문 시간을 확인하세요.',primary==='home-bath'?8:2,otherSetting);
    if (primary === 'welfare-equipment' || needs('equipment'))
        add('welfare-equipment','이동이나 생활에 쓸 보조용품을 찾고 계세요. 필요한 제품의 대여·구입을 상담해 보세요.',primary==='welfare-equipment'?8:1);
    if (a.more === 'no') return results;
    if (stay === 'short') add('short-stay','며칠 동안 머물며 돌봄받을 곳이 필요하세요. 희망 날짜에 숙박이 가능한지 확인하세요.',5);
    if (stay === 'long') add('facility','장기간 기관에서 생활하며 돌봄받기를 원하셨어요. 입소 조건과 대기 기간을 확인하세요.',5);
    if (!resident && (home || daily || a.time === 'hours' || a.goal === 'company' || aroundClock || !outside)) {
        const reason = home ? '집에서 돌봄받기를 원하셨어요.' : daily ? '일상생활에 도움이 필요해 집에서 방문 지원을 알아볼 수 있어요.' :
            '필요한 시간에 집으로 찾아오는 돌봄을 알아볼 수 있어요.';
        add('home-care', reason + (nightNote || (gap || aroundClock || a.time === 'day' ?
            ' 방문 가능한 시간과 돌봄이 비는 시간을 확인하세요.' : ' 식사나 이동 등 필요한 도움을 상담해 보세요.')) + mobilityNote,
            home ? 6 : daily ? 5 : 3, atCenter);
    }
    if (!resident && outside && (atCenter || a.time === 'day' || gap || a.time === 'all' || a.time === 'night')) {
        const reason = gap ? '낮에 가족이 함께하기 어려운 시간을 센터에서 보낼 수 있어요.' :
            atCenter ? '센터에 다녀오며 돌봄받기를 원하셨어요.' : '하루 중 일정 시간 센터에서 돌봄받는 방법이에요.';
        const note = (nightNote || (aroundClock ? ' 야간 운영 시간과 귀가 후 돌봄을 확인하세요.' : ' 이용 시간을 확인하세요.')) +
            (a.ride === 'service' ? ' 차량 승하차 지원도 확인하세요.' : '');
        add('daycare',(home ? '외출이 가능하다면 고려해 보세요. ' : '') + reason + note,atCenter || gap ? 6 : nightGap ? 3 : 4,home);
    }
    if (a.specialist === 'yes' && outside) add('dementia','치매전담형을 희망하셨어요. 통원형과 입소형이 있어 이용 방식과 자격을 확인해야 해요.',4,home || stay==='short');
    const order = ['daycare','facility','home-care','home-nursing','home-bath','short-stay','welfare-equipment','dementia','nursing-hospital'];
    const sorted = results.sort((x,y)=>y.priority-x.priority || order.indexOf(x.type)-order.indexOf(y.type));
    const alternatives = sorted.filter(item=>item.alternative);
    const preferred = sorted.filter(item=>!item.alternative).slice(0,alternatives.length ? 2 : 3);
    return [...preferred,...alternatives.slice(0,3-preferred.length)];
}
