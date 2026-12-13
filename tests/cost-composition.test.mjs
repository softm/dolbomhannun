import test from 'node:test';
import assert from 'node:assert/strict';
import '../care-cost-preview.js';
const {compositionParts,renderComposition,renderCell}=globalThis.CareCostPreview;
const result=(copay,excess=0)=>({low:{copay,excess},high:{copay,excess}});
const amounts=html=>[...html.matchAll(/data-cost-amount="([\d.]+)"/g)].map(match=>Number(match[1]));

test('composition preserves the displayed low/high total and exposes only the variable amount as a range',()=>{
 const composition=compositionParts(result(239812),{total:155000,low:100000,high:210000,estimated:true});
 assert.equal(composition.reduce((sum,p)=>sum+p.low,0),339812);
 assert.equal(composition.reduce((sum,p)=>sum+p.high,0),449812);
 const html=renderComposition({composition,loaded:true});
 assert.deepEqual(amounts(html),[239812,100000,110000]);
 assert.match(html,/data-cost-amount="110000" data-cost-variation/);
 assert.match(html,/비급여 \(추정\)/);
 assert.equal(amounts(html).reduce((sum,n)=>sum+n,0),449812);
});
test('excess is a separate full payment and is not included twice in the copay segment',()=>{
 const composition=compositionParts(result(80000,30000),{total:20000});
 assert.deepEqual(composition.map(p=>[p.key,p.low]),[['benefit',80000],['excess',30000],['noncovered',20000]]);
 assert.deepEqual(amounts(renderComposition({composition,loaded:true})),[80000,30000,20000]);
});
test('manual zero replaces estimated noncovered fees without keeping an estimated label or range',()=>{
 const composition=compositionParts(result(200000),{total:100000,low:50000,high:150000,estimated:true},0);
 assert.equal(composition[1].label,'입력한 비급여');
 assert.equal(composition[1].low,0);assert.equal(composition[1].high,0);
 assert.doesNotMatch(renderComposition({composition,loaded:true}),/data-cost-variation|비급여 추정/);
});
test('unknown fees stay unknown and are explicitly excluded from the bar',()=>{
 const composition=compositionParts(result(150000),{total:null});
 const html=renderComposition({composition,loaded:true});
 assert.equal(composition[1].low,null);assert.deepEqual(amounts(html),[150000]);
 assert.match(html,/비급여 미확인 · 막대 미포함/);assert.match(html,/care-cost-part-value">미확인/);
});
test('zero total produces an empty track rather than a fabricated percentage',()=>{
 const html=renderComposition({composition:compositionParts(result(0),{total:0}),loaded:true});
 assert.deepEqual(amounts(html),[]);assert.doesNotMatch(html,/NaN|Infinity/);assert.match(html,/0원/);
});
test('invalid or reversed amounts do not render a misleading composition',()=>{
 for(const pair of [[-1,10],[20,10],[NaN,10]])assert.equal(renderComposition({composition:[{key:'benefit',label:'급여',low:pair[0],high:pair[1]}]}),'');
});
test('composition leaves the original exact total and calculation table in the cost cell',()=>{
 const cost={key:'daycare:fixture',label:'월 예상 비용',exactAmount:'339,812원~449,812원',composition:compositionParts(result(239812),{low:100000,high:210000,estimated:true}),calculation:'<table><caption>계산 내역</caption></table>'};
 const html=renderCell(cost);assert.match(html,/339,812원/);assert.match(html,/449,812원/);assert.match(html,/<caption>계산 내역<\/caption>/);assert.match(html,/data-cost-composition/);
});
