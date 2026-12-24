import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {reportHtml} from '../care-detail-report.mjs';

const read = path => readFileSync(path, 'utf8');
const context = vm.createContext({URL, CareWebConfig:{dataBase:'https://example.org/data/'}});
context.window = context;
for (const file of ['care-data.js','care-comparison-workspace.js']) vm.runInContext(read(file),context);
const {CareFiveA:history,CareComparisonWorkspace:compare} = context;
const row = {n:'기관',i:'11111111111',g:'A',nhisAYears:[2010,2012,2014,2016,2023]};
const older = {...row,i:'22222222222',g:'B'};

test('gold requires latest A and valid official history',()=>{
 assert.match(history.badge(row), /장기우수 · 누적 A 5회/);
 assert.match(history.badge(row,true),/★/);
 assert.doesNotMatch(history.badge(older),/장기우수|★/);
 assert.equal(history.badge({...row,g:'C'}),'');
 assert.match(history.detail({...row,g:'C'}),/2010, 2012, 2014, 2016, 2023/);
 for (const nhisAYears of [null,[],[2010,2012,2014,2016],[2010,2012,2014,2016,2016],[2010,2012,2014,2016,'<img>']])
  assert.equal(history.detail({...row,nhisAYears}),'');
});

test('cumulative condition intersects current grade selection',()=>{
 const matches=(item,...filters)=>history.matches(item,new Set(filters),item.g);
 assert.ok(matches(older,'fiveA'));
 assert.ok(matches(row,'fiveA','A','B'));
 assert.ok(!matches(older,'fiveA','A'));
 assert.ok(!matches({g:'A'},'fiveA','A'));
 assert.ok(matches({g:'A'},'A','B'));
 assert.ok(matches({g:'C'}));
});

test('family and standard comparisons retain public history without changing current grades',()=>{
 const options={rows:[row,older],type:'daycare',source:'nhis',omitMetrics:['distance','cost']};
 for(const render of [compare.render,compare.renderFull]){
  const html=render(options);
  assert.match(html,/누적 A 5회/);
  assert.match(html,/B등급/);
  assert.doesNotMatch(render({...options,rows:[{g:'A'},{g:'B'}]}),/누적 A/);
 }
});

test('PDF report includes historical years and official extract date only for NHIS',()=>{
 globalThis.CareFiveA=history;
 try {
  const html=reportHtml(row,null,{source:'nhis'});
  assert.match(html,/15127484/);
  assert.match(html,/2024.03.22/);
  assert.doesNotMatch(reportHtml(row,null,{source:'hira'}),/15127484/);
 } finally {delete globalThis.CareFiveA;}
});

test('recent streak intersects the cumulative filter and keeps gold priority',()=>{
 const recent={...row,ey:2025,regularAYears:[2018,2021,2025]};
 const two={...recent,nhisAYears:null,regularAYears:[2021,2025]};
 assert.match(history.badge(recent),/장기우수/);
 assert.match(history.detail(recent),/최근 3회 연속 A/);
 assert.match(history.badge(two),/최근 2회 연속 A/);
 assert.ok(history.matches(recent,new Set(['fiveA','streak2','A']),'A'));
 assert.ok(!history.matches(two,new Set(['fiveA','streak2']),'A'));
 assert.ok(!history.matches(two,new Set(['streak3']),'A'));
 assert.equal(history.streak({...recent,g:'B'}),0);
 assert.equal(history.streak({...two,regularAYears:[2018,2025]}),0);
 for(const render of [compare.render,compare.renderFull]){
  const html=render({rows:[recent,two],type:'facility',source:'nhis'});
  assert.match(html,/최근 3회 연속 A/);
  assert.match(html,/최근 2회 연속 A/);
 }
});
