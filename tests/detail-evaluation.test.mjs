import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluationsFor,evaluationHtml} from '../care-evaluation-history.mjs';
import {facilityDetailHtml} from '../care-detail-content.mjs';
test('선택 서비스 이력만 최신 연도순으로 표시한다',()=>{
 const values=evaluationsFor({},'daycare',[{year:2021,service:'주·야간보호'},{year:2025,service:'방문요양'},{year:2024,service:'주야간보호'}]);
 assert.deepEqual(values.map(v=>v.year),[2024,2021]);
 assert.deepEqual(evaluationsFor({},'daycare',[{year:2025,service:'방문요양'}]),[]);
});
test('0점과 미공개를 구분하고 2025 영역 개편을 적용한다',()=>{
 const html=evaluationHtml({criteriaVersion:'2025',operation2025:0,respect2025:88,score:90});
 assert.match(html,/aria-valuenow="0"/);assert.match(html,/미공개/);assert.match(html,/수급자 존중/);assert.doesNotMatch(html,/급여제공과정/);
});
test('공통 상세에 이용현황과 기관정보 묶음을 동일하게 생성한다',()=>{
 const parts=facilityDetailHtml({z:40},{document:{basic:{phone:'032-351-7575'},capacity:{capacity:40,current:{male:10,female:20}}}},{type:'daycare'});
 assert.match(parts.capacityBody,/남은자리 10명/);assert.match(parts.contact,/연락·운영/);assert.doesNotMatch(parts.contact,/전문인배상책임보험|손해배상책임보험/);assert.doesNotMatch(parts.contact,/>미가입</);
});

test('근속 막대 안에 기간을 표시하고 0명 직종은 보존한다',async()=>{
 const {tenureDiagram}=await import('../care-detail-content.mjs');
 const table={caption:'근속현황',rows:[{cells:['직종','합계','3개월미만','2년이상'].map(text=>({text,header:true}))},{cells:['사회복지사','2','0','2'].map(text=>({text}))}]};
 const diagram=tenureDiagram([table]);assert.match(diagram,/사회복지사/);assert.match(diagram,/2년이상/);assert.match(diagram,/2년이상<b>2명/);assert.doesNotMatch(diagram,/care-tenure-legend/);
 const parts=facilityDetailHtml({}, {document:{staff:{nurse:0,careWorker:2},officialPage:{tabs:{14:{tables:[table]}}}}},{type:'daycare'});
 assert.match(parts.staffBody,/등록 인원 0명인 직종 1<\/summary><p>간호사/);assert.doesNotMatch(parts.staffBody,/인력·근속 공개 원자료 보기/);assert.match(parts.staffBody,/근속기간별 인력 분포/);
});
