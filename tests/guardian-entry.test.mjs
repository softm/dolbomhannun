import test from 'node:test';
import assert from 'node:assert/strict';
import { groupsFor, applicable, toggleAnswer } from '../guardian-entry.mjs';

test('all nine service types have distinct questions',()=>{
    const types=['daycare','facility','home-care','home-bath','home-nursing','short-stay','welfare-equipment','dementia','nursing-hospital'];
    assert.equal(new Set(types.map(type=>JSON.stringify(groupsFor(type)))).size,9);
});
test('changing service filters irrelevant answers without losing the original draft',()=>{
    const answers=new Set(['실내 부축','토요일','송영 필수','승하차 도움']);
    assert.deepEqual(applicable('home-care',answers),['실내 부축','토요일']);
    assert.deepEqual(applicable('daycare',answers),[...answers]);
    assert.deepEqual(applicable('welfare-equipment',answers),[]);
});
test('mutually exclusive choices stay consistent',()=>{
    const answers=new Set(['기억력','시야 불편','송영 필수','승하차 도움']);
    toggleAnswer(answers,'없음');
    toggleAnswer(answers,'직접 이동');
    assert.deepEqual(applicable('daycare',answers),['직접 이동']);
    toggleAnswer(answers,'낙상');
    toggleAnswer(answers,'송영 필수');
    assert.deepEqual([...answers],['낙상','송영 필수']);
});
