import test from 'node:test';
import assert from 'node:assert/strict';
import {nextQuestion,question,recommend,toggle,stepTotal} from '../care-type-guide.mjs';

function walk(input) {
    const answers = {};
    for(let i=0;i<16;i++) {
        const step = nextQuestion(answers);
        if(!step) return {answers,items:recommend(answers)};
        assert.ok(!Object.hasOwn(answers,step),step);
        const {choices,multi} = question(step);
        answers[step] = input[step] ?? (multi?['unknown']:'unknown');
        for(const v of [answers[step]].flat()) assert.ok(Object.hasOwn(choices,v),step);
    }
    assert.fail('질문이 끝나지 않습니다');
}

for (const [type,answers] of Object.entries({
    daycare:{goal:'daily',time:'day',family:['night'],place:'any'},
    facility:{goal:'long',stay:'long'},
    'home-care':{goal:'daily',place:'home'},
    'home-nursing':{goal:'nurse',more:'no'},
    'home-bath':{goal:'bath',more:'no'},
    'short-stay':{goal:'short',stay:'short'},
    'welfare-equipment':{goal:'equipment',more:'no'},
    dementia:{needs:['memory'],specialist:'yes'},
    'nursing-hospital':{goal:'hospital',admission:'yes'}
})) test('문답으로 선택 가능 · '+type,()=>assert.equal(walk(answers).items[0].type,type));

test('집에서만 돌봄을 원하면 방문요양 우선, 센터는 별도 대안',()=>{
    const {items}=walk({goal:'company',time:'day',family:['night'],place:'home'});
    assert.deepEqual(items.map(i=>[i.type,i.alternative]),[['home-care',false],['daycare',true]]);
    assert.match(items[1].reason,/낮에 가족/);
});
test('용품만 필요하면 두 질문으로 종료',()=>{
    assert.deepEqual(Object.keys(walk({goal:'equipment',more:'no'}).answers),['goal','more']);
});
test('입원, 전담형, 방문목욕을 상태만으로 추론하지 않음',()=>{
    const {items}=walk({goal:'hospital',admission:'no',mobility:'bed',needs:['memory','wash'],bath:'no',specialist:'no'});
    assert.deepEqual(items.map(item=>item.type),["home-care"]);
});
test('결정하기 어려우면 추가 확인 후 직접 선택',()=>{
    assert.equal(walk({}).answers.clarify,'unknown');
    assert.deepEqual(walk({}).items,[]);
    assert.equal(walk({clarify:'short'}).items[0].type,'short-stay');
});
test('외출이 어려운 경우와 중복 추천 제한',()=>{
    const {items}=walk({goal:'daily',time:'day',place:'center',mobility:'chair',ride:'impossible',
        needs:['daily','memory','nurse','wash','equipment'],specialist:'yes',bath:'yes'});
    assert.equal(items.length,3);
    assert.equal(new Set(items.map(i=>i.type)).size,3);
    assert(!items.some(i=>['daycare','dementia'].includes(i.type)));
});
test('모름과 없음은 복수 선택에서 기존 답변과 섞이지 않음',()=>{
    assert.deepEqual(toggle(['night'],'day'),['night','day']);
    assert.deepEqual(toggle(['day','night'],'none'),['none']);
    assert.deepEqual(toggle(['unknown'],'daily'),['daily']);
});
test('야간 공백은 운영 시간 확인을 안내하고 장기 입소로 가정하지 않음',()=>{
    const {items}=walk({goal:'company',time:'night',family:['day'],place:'home'});
    assert.equal(items[0].type,'home-care');
    assert.match(items[0].reason,/야간 지원/);
    assert(!items.some(i=>['facility','short-stay','nursing-hospital'].includes(i.type)));
});
test('미정인 숙박 기간을 장기 입소로 확정하지 않음',()=>{
    const {items}=walk({goal:'short',stay:'unknown',place:'stay'});
    assert.deepEqual(items,[]);
});
test('방문간호가 주목적이면 일상생활 도움보다 먼저 안내',()=>{
    const {items}=walk({goal:'nurse',more:'yes',place:'home',time:'hours'});
    assert.deepEqual(items.map(i=>i.type),['home-nursing','home-care']);
});

test('단계 수는 단축 경로와 추가 질문을 반영하고 원본 답변은 보존',()=>{
    assert.equal(stepTotal({}),6);
    assert.equal(stepTotal({goal:'equipment'}),2);
    assert.equal(stepTotal({goal:'equipment',more:'yes'}),7);
    assert.equal(stepTotal({goal:'daily',time:'short'}),4);
    const route=Object.freeze({goal:'daily',time:'day',family:['night'],place:'center',mobility:'chair'});
    assert.equal(stepTotal(route),7);
    assert.equal(stepTotal({...route,ride:'service'},['wash','memory']),9);
    assert.equal(stepTotal({...route,ride:'service'},['none']),7);
});
test('답변이 불충분하면 추가 확인까지 전체 단계에 포함',()=>{
    const a={goal:'unknown',time:'unknown',family:['unknown'],place:'unknown',mobility:'unknown'};
    assert.equal(stepTotal(a,['unknown']),7);
    assert.equal(stepTotal({...a,needs:['unknown']}),7);
});
