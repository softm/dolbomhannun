import test from 'node:test';
import assert from 'node:assert/strict';
import {publicFoodCosts} from '../care-meal-costs.mjs';
const row=(kind,basis,amount)=>({kind,basis,amount,updatedDate:'2026-12-01'});
test('기관별 식당 요금과 일일 식사 횟수를 곱하고 간식비를 합산한다',()=>{
 const c=publicFoodCosts([row('1','1식 3500원 X 2식/일',3500),row('4','간식 1일',1000)],22);
 assert.equal(c.total,176000);assert.equal(c.complete,true);assert.equal(c.items[0].quantity,44);
});
test('서로 다른 식비 요금을 임의로 더하지 않는다',()=>{
 const c=publicFoodCosts([row('1','1식 3000원 X 1식/일',3000),row('1','1식 3500원 X 1식/일',3500),row('4','간식 1일',1000)],22);
 assert.equal(c.total,22000);assert.equal(c.complete,false);assert.match(c.reason,/복수 요금/);
});
test('미공개와 명시적인 무료를 구분한다',()=>{
 assert.equal(publicFoodCosts([],22).total,null);
 const c=publicFoodCosts([row('1','',0),row('4','간식',0)],22);
 assert.equal(c.total,0);assert.equal(c.complete,true);
});
test('횟수가 없는 1식 요금은 합산하지 않는다',()=>{
 assert.equal(publicFoodCosts([row('1','1식 3500원',3500)],22).total,null);
});
test('월정액은 이용일수를 곱하지 않는다',()=>{
 const c=publicFoodCosts([row('1','식비 월정액',100000),row('4','간식 월정액',20000)],22);
 assert.equal(c.total,120000);assert.equal(c.complete,true);
});

const {estimate}=await import('../care-comparison-cost.mjs');
test('비교표 합계는 급여 부담액과 기관 비급여 합계가 일치한다',()=>{
 const state={grade:'4',burden:'general',quantity:22,daycareBand:'8-10',extras:{},foodCosts:{test:{rows:[row('1','1식 3500원 X 2식/일',3500),row('4','간식 1일',1000)]}}};
 const c=estimate('daycare',{i:'test',t:['B03']},state);
 const won=n=>n.toLocaleString('ko-KR')+'원';
 assert.equal(c.low,c.result.low.total+176000);
 assert.equal(c.high,c.low);
 assert.equal(c.value,won(c.low));
 assert.equal(c.tone,'confirmed');
 assert.match(c.note,/식비 154,000원/);
 assert.match(c.note,/간식비 22,000원/);
 assert.match(c.calculation,/<tfoot>.*<th[^>]*>[^<]*(?:합계|총액)/);
 assert.ok(c.calculation.includes('<td>'+c.value+'</td></tr></tfoot>'));
 assert.doesNotMatch(c.calculation,/간식비 \(추정\)/);

 // 간식 단가 미공개 시 하루 500~1,500원 예산을 사용한다.
 state.foodCosts.test.rows.pop();
 const partial=estimate('daycare',{i:'test',t:['B03']},state);
 assert.equal(partial.low,c.result.low.total+154000+500*22);
 assert.equal(partial.high,c.result.high.total+154000+1500*22);
 assert.equal(partial.value,won(partial.low)+' ~ '+won(partial.high));
 assert.equal(partial.tone,'verify');
 assert.match(partial.calculation,/간식비 \(추정\)/);
 assert.match(partial.calculation,/class="care-cost-estimate-note">[^<]*(?:추정|예산)[^<]*확정[^<]*(?:아니|아닙)/);
 assert.ok(partial.calculation.includes('<td>'+partial.value+'</td></tr></tfoot>'));
});
