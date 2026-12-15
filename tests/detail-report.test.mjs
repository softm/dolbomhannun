import test from 'node:test';
import assert from 'node:assert/strict';
import {reportHtml,loadReportParts} from '../care-detail-report.mjs';
test('report excludes raw institution markup',()=>{const html=reportHtml({n:'<script>',a:'주소'},null,{source:'hira'});assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>'));});
test('report renders cost summary only once',()=>{const html=reportHtml({n:'기관'},{capacityTop:'비용요약',capacityBody:'정원',staffBody:'인력',nonCoveredBody:'공개금액'},{source:'nhis'});assert.equal(html.split('비용요약').length,2);});
test('report waits for both public requests and rejects failed data',async()=>{let called=[];await assert.rejects(loadReportParts({i:'1'},{source:'nhis',serviceCode:'A'},{detail:async()=>{called.push('detail');throw Error('failed');},evaluations:async()=>{called.push('evaluation');return [];}}),/failed/);assert.deepEqual(called,['detail','evaluation']);});
