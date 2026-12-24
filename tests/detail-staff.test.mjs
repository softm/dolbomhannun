import test from 'node:test';import assert from 'node:assert/strict';
import {groupStaff,staffChart} from '../care-detail-staff.mjs';
import {facilityDetailHtml,sortDetailPhotos} from '../care-detail-content.mjs';
const items=[['요양보호사 · 1급',9],['사회복지사',2],['간호요원 · 조무사',1],['조리원',2],['보조원',2],['시설장',1],['사무원',1],['물리치료사',0]].map(([label,value])=>({label,value}));
test('18 registered staff are counted once across four groups',()=>{const g=groupStaff({items,declaredTotal:18});assert.equal(g.total,18);assert.deepEqual(g.groups.map(x=>[x.key,x.count]),[['care',9],['professional',3],['support',4],['operation',2]]);assert.equal(g.groups[0].percent,50);assert.equal(g.mainCount,12);assert.equal(g.mismatch,false);assert.equal(g.zeros[0].label,'물리치료사');});
test('unknown and zero remain distinct; a declared-total mismatch is disclosed',()=>{const g=groupStaff({items:[...items,{label:'작업치료사',value:null},{label:'그 밖의 직종',value:1}],declaredTotal:25});assert.equal(g.total,19);assert.equal(g.mismatch,true);assert.equal(g.partial,true);assert.equal(g.mainCount,null);assert.equal(g.groups.at(-1).key,'other');assert.match(staffChart({items,declaredTotal:20}),/공단 총인원 20명 · 직종별 합계 18명/);});
function daycareSummary(current,careWorker=5,socialWorker=1){
 const staff={careWorker,socialWorker,nurse:0,nursingAssistant:0,physicalTherapist:0,occupationalTherapist:0,careWorkerSecondary:0,careWorkerDeferred:0};
 const detail={sections:{capacity:{capacity:30,current},staff},officialPage:{tabs:{14:{lastModifiedDate:'2026.12.04'}}}};
 const document={capacity:{capacity:200,current:{male:60,female:40}},serviceDetails:{C03:detail}};
 return facilityDetailHtml({}, {document},{serviceCode:'C03',type:'daycare'});
}
test('선택 급여의 현원 10명과 주요 돌봄인력 6명으로 비율을 산출하고 정원은 남은자리에만 사용한다',()=>{
 const html=daycareSummary({male:3,female:7});
 assert.match(html.capacityBody,/<dt>[^<]*현원[^<]*돌봄인력[^<]*<\/dt><dd>1\.7명당 1명/);
 assert.match(html.capacityTop,/care-staff-ratio-person">[^<]*<b>1\.7명<\/b>/);
 assert.match(html.capacityTop,/돌봄인력\s*1명당/);
 assert.match(html.capacityTop,/<strong>20<em> \/ 정원 30명/);
 assert.match(html.capacityTop,/남\s*3명[^<0-9]*여\s*7명/);
 assert.match(html.capacityTop,/공단 평가/);
 assert.match(html.staffBody,/최종변경일 2026\.12\.04/);
});
test('성별 현원 0명은 유효하며 현원 누락 또는 돌봄인력 0명은 산출 불가다',()=>{
 assert.match(daycareSummary({male:0,female:12}).capacityBody,/2\.0명당 1명/);
 for(const html of [daycareSummary({male:3}),daycareSummary({female:7}),daycareSummary({male:3,female:7},0,0)]){
  assert.match(html.capacityBody,/<dt>[^<]*현원[^<]*돌봄인력[^<]*<\/dt><dd>산출 불가/);
  assert.match(html.capacityTop,/care-staff-ratio-value">산출 불가/);
 }
});
test('facility photos lead the complete stable category sequence',()=>{const photos=[{title:'행사1',category:'행사'},{title:'전경1',category:'시설구조 및 전경'},{title:'행사2',category:'행사'},{title:'전경2',category:'시설전경'}];assert.deepEqual(sortDetailPhotos(photos).map(p=>p.title),['전경1','전경2','행사1','행사2']);assert.equal(photos[0].title,'행사1');});

test('exterior leads facility category without reordering other photos',()=>{const photos=[{title:'행사',category:'행사',isRepresentative:true},{title:'사무실',category:'시설구조·전경'},{title:'센터 외관',category:'시설구조·전경'},{title:'내부 전경',category:'시설구조·전경'},{title:'건물 정면',category:'시설구조·전경'}];assert.deepEqual(sortDetailPhotos(photos).map(p=>p.title),['센터 외관','건물 정면','사무실','내부 전경','행사']);assert.equal(photos[0].title,'행사');assert.deepEqual(sortDetailPhotos(photos.filter(p=>!/외관|정면/.test(p.title))).map(p=>p.title),['사무실','내부 전경','행사']);});
