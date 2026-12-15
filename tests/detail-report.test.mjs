import test from 'node:test';
import assert from 'node:assert/strict';
import {reportHtml,loadReportParts} from '../care-detail-report.mjs';
test('report excludes raw institution markup',()=>{const html=reportHtml({n:'<script>',a:'주소'},null,{source:'hira'});assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>'));});
test('report renders cost summary only once',()=>{const html=reportHtml({n:'기관'},{capacityTop:'비용요약',capacityBody:'정원',staffBody:'인력',nonCoveredBody:'공개금액'},{source:'nhis'});assert.equal(html.split('비용요약').length,2);});
test('report waits for both public requests and rejects failed data',async()=>{let called=[];await assert.rejects(loadReportParts({i:'1'},{source:'nhis',serviceCode:'A'},{detail:async()=>{called.push('detail');throw Error('failed');},evaluations:async()=>{called.push('evaluation');return [];}}),/failed/);assert.deepEqual(called,['detail','evaluation']);});

test('report follows detail screen order and excludes duplicate hero photo',()=>{const html=reportHtml({n:'기관',a:'주소'},{capacityTop:'핵심',capacityBody:'정원',staffBody:'인력',facilityBody:'시설',programBody:'프로그램자료',nonCoveredBody:'비급여자료',photos:[{url:'https://example.org/hero.jpg'},{url:'https://example.org/room.jpg'}]},{source:'nhis'});assert.equal(html.split('hero.jpg').length,2);assert.ok(html.indexOf('hero.jpg')<html.indexOf('핵심 정보'));assert.ok(html.indexOf('프로그램자료')<html.indexOf('비급여자료'));assert.ok(html.includes('위치와 방문 경로'));});

test('independent report capture accepts detached document elements',async()=>{const {readFile}=await import('node:fs/promises');const code=await readFile(new URL('../care-route-report.js',import.meta.url),'utf8');const capture=code.slice(code.indexOf('async function detailLayoutCapture'),code.indexOf('async function detailLayoutCapture')+300);assert.ok(!capture.includes('isConnected'));assert.ok(capture.includes('nodeType'));});
