import test from 'node:test';import assert from 'node:assert/strict';
import {facilityDetailHtml,staffCategories,detailBadges,photoCategory,tenureDiagram} from '../care-detail-content.mjs';
const cell=(text,header=false,extra={})=>({text,header,...extra});
test('zero vacancies remain known; missing gender count remains unknown',()=>{const document={capacity:{capacity:10,current:{male:4,female:6}}};let p=facilityDetailHtml({}, {document},{type:'daycare'});assert.match(p.capacitySummary,/남은자리 0명/);delete document.capacity.current.female;p=facilityDetailHtml({}, {document},{type:'daycare'});assert.match(p.capacitySummary,/여 미확인/);assert.match(p.capacitySummary,/남은자리 미확인/);assert.doesNotMatch(p.capacitySummary,/미확인명/);});
test('service data overrides institution default and hides all-zero facilities',()=>{const document={capacity:{capacity:100},serviceDetails:{C03:{sections:{capacity:{capacity:10,current:{male:1,female:2}},facilities:{singleRooms:0,programRooms:0}}}}};const p=facilityDetailHtml({}, {document},{serviceCode:'C03',type:'daycare'});assert.match(p.capacitySummary,/정원 10명/);assert.equal(p.hideFacility,true);assert.equal(p.facilityBody,'');});
test('original staff table expands grouped headers, preserves zeros and ignores totals',()=>{const table={caption:'인력현황',rows:[{cells:[cell('급여종류',true,{rowspan:2}),cell('총인원',true,{rowspan:2}),cell('간호요원',true,{colspan:2})]},{cells:[cell('간호사',true),cell('조무사',true)]},{cells:[cell('주야간',false),cell('2'),cell('0'),cell('2')]}]};const p=staffCategories([table]);assert.deepEqual(p,[{service:'주야간',declaredTotal:2,items:[{label:'간호요원 · 간호사',value:0},{label:'간호요원 · 조무사',value:2}]}]);});
test('badges use confirmed fields and CCTV count',()=>{const document={programs:[{type:'1'},{type:'1'}],officialPage:{tabs:{11:{fields:{'전문인배상책임보험':'Y','통합재가급여 제공':'Y','통합재가급여 유형':'주야간보호형'}},19:{tables:[{rows:[{cells:[cell('전체'),cell('3 대')]}]}]}}}};assert.deepEqual(detailBadges({document}),['전문인배상책임보험','통합재가급여 · 주야간보호형','인지·여가','CCTV 설치']);});
test('photo categories prefer source category then existing title classifier',()=>{assert.equal(photoCategory({category:'시설구조 및 전경'}),'시설구조·전경');assert.equal(photoCategory({title:'센터 외관',categoryContext:'전체'}),'시설구조·전경');assert.equal(photoCategory({category:'행사',title:'센터 외관'}),'행사');assert.equal(photoCategory({}),'기타 사진');});
test('tenure labels appear inside bars without separate legend/source table',()=>{const html=tenureDiagram([{caption:'근속현황',rows:[{cells:['직종','합계','3개월미만','3개월이상'].map(v=>cell(v,true))},{cells:['사회복지사','2','0','2'].map(v=>cell(v))}]}]);assert.match(html,/3개월이상<b>2명/);assert.doesNotMatch(html,/care-tenure-legend|원자료 보기/);});

test('official service program schedule overrides incomplete numeric API cycle',()=>{
 const program={type:'2',name:'실버체조',targetCount:49,cycle:'1',place:'생활실'};
 const document={programs:[program],serviceDetails:{B03:{sections:{programs:[program]},officialPage:{tabs:{17:{programs:[{...program,cycle:'일 1회(1시간)'}]}}}}}};
 const result=facilityDetailHtml({}, {document},{serviceCode:'B03',type:'daycare'});
 assert.match(result.programBody,/일 1회/);assert.match(result.programBody,/회당 1시간/);assert.doesNotMatch(result.programBody,/주기 미확인/);
 const fallback=facilityDetailHtml({}, {document:{programs:[program]}},{type:'daycare'});
 assert.match(fallback.programBody,/주기 미확인/);
});

test('institution-specific services retain registered rooms without sharing missing detail data',async()=>{
 const {facilityServiceChoices}=await import('../care-detail-content.mjs');
 const general={code:'B03',name:'주야간보호'},room1={code:'G31',name:'치매전담1실'},room2={code:'G32',name:'치매전담2실'};
 const program=name=>({name,cycle:'주 1회(1시간)',type:'1'});
 const primary={serviceCode:'B03',sections:{capacity:{capacity:24,current:{male:6,female:12}},programs:[program('일반 프로그램')]}};
 const document={institutionTypeCode:'B03',basic:{services:[general,room1,room2]},capacity:primary.sections.capacity,programs:primary.sections.programs,serviceDetails:{B03:primary,G31:{sections:{capacity:{capacity:21,current:{male:3,female:13}},programs:[program('전담실 프로그램')]}}}};
 assert.deepEqual(facilityServiceChoices({document}).map(item=>item.name),['주야간보호','치매전담1실','치매전담2실']);
 const selected=facilityDetailHtml({z:24},{document,detail:primary},{serviceCode:'G31',type:'daycare'});
 assert.match(selected.capacitySummary,/정원 21명/);assert.match(selected.capacitySummary,/남은자리 5명/);assert.match(selected.programBody,/전담실 프로그램/);assert.doesNotMatch(selected.programBody,/일반 프로그램/);
 const missing=facilityDetailHtml({z:24},{document,detail:primary},{serviceCode:'G32',type:'daycare'});
 assert.match(missing.capacitySummary,/정원 미확인/);assert.doesNotMatch(missing.programBody,/일반 프로그램|전담실 프로그램/);
 assert.deepEqual(facilityServiceChoices({document:{services:[general]}}),[general]);
});
