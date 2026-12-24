import test from 'node:test';
import assert from 'node:assert/strict';
import {programCards,programFrequency,programType,programCommonInfo} from '../care-detail-programs.mjs';
test('program frequencies keep explicit periods and never infer numeric-only cycles',()=>{
 for(const [value,expected] of [['일 1회(1시간)','매일'],['주 3회(1시간)','매주'],['월 4회(1시간)','매월'],['1','주기 미확인'],[null,'주기 미확인'],['격주 1회','기타 주기']])assert.equal(programFrequency(value),expected);
});
test('program overview preserves source fields and original table with safe labels',()=>{
 const html=programCards([{type:'1',name:'<미술>',targetCount:0,cycle:'월 4회(1시간)',place:'프로그램실'},{type:'2',name:'체조',targetCount:49,cycle:'1',place:'생활실'},{type:'3',name:'활동',cycle:null}]);
 assert.equal(programType({type:'1'}),'인지기능향상');assert.equal(programType({type:'2'}),'운동보조');assert.equal(programType({type:'3'}),'기타');
 assert.match(html,/총 3개 프로그램/);
 assert.match(html,/인지기능향상 1개 · 운동보조 1개 · 기타 1개/);
 assert.match(html,/주기 미확인/);
 assert.doesNotMatch(html,/<미술>/);
 const original=html.match(/<details class="care-program-original" open>([\s\S]*?)<\/details>/)?.[1];
 assert.ok(original,'원본 프로그램 표는 기본으로 펼쳐져야 합니다.');
 assert.match(original,/<summary>[^<]*프로그램[^<]*<\/summary>/);
 assert.match(original,/<caption>[^<0-9]*3\s*개[^<0-9]*<\/caption>/);
 const rows=original.match(/<tbody>(.*?)<\/tbody>/s)?.[1];
 assert.equal(rows?.match(/<tr>/g)?.length,3);
 assert.match(rows,/<td>&lt;미술&gt;<\/td><td>0명<\/td><td>월 4회\(1시간\)<\/td><td>프로그램실<\/td>/);
 assert.match(rows,/<td>체조<\/td><td>49명<\/td><td>1<\/td>/);
 assert.match(rows,/<td>활동<\/td><td>미확인<\/td><td>미확인<\/td>/);
});

test('common program facts require every source row to agree',()=>{
 assert.deepEqual(programCommonInfo([{targetCount:49,cycle:'일 1회(1시간)'},{targetCount:49,cycle:'주 3회(1시간)'}]),{target:'49',duration:'1시간'});
 assert.deepEqual(programCommonInfo([{targetCount:49,cycle:'일 1회(1시간)'},{}]),{target:null,duration:null});
 assert.deepEqual(programCommonInfo([]),{target:null,duration:null});
});
