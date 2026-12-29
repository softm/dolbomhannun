import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {regionalHtml,syncRegionalPages} from '../scripts/sync-regional-pages.mjs';

test('all published regional HTML matches the pinned generated source',()=>{
  assert.deepEqual(syncRegionalPages({check:true}).changed,0);
});
test('regional import rejects a foreign canonical and indexing block',()=>{
  const url='https://dolbomhannun.kr/regions/sample.html';
  const source='<!-- SOFTM-REGIONAL-SEO START --><head><link rel="canonical" href="'+url+'"></head><body>실제 기관</body>';
  assert.match(regionalHtml(source,url),/care-web-config\.js/);
  assert.throws(()=>regionalHtml(source.replace(url,'https://example.com/'),url),/canonical/i);
  assert.throws(()=>regionalHtml(source.replace('</head>','<meta name="robots" content="noindex"></head>'),url),/noindex|robots/i);
});
test('updated institution facts and unknown values are preserved without changing the source date',()=>{
  const html=readFileSync('regions/gyeonggi-용인시-기흥구-daycare.html','utf8');
  const card=html.split('data-institution-id="24146001045"')[1].split('</li>')[0];
  assert.match(card,/data-field="na">2명/);
  assert.match(card,/data-field="rn">미확인/);
  assert.match(html,/수집목록 <time datetime="2026-09-30">/);
  assert.match(html,/name="dcterms.modified" content="2026-12-29"/);
});
