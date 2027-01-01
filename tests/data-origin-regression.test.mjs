import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

test('real NHIS loaders never request the retired web /data paths reported by Googlebot',async()=>{
 const requests=[];
 const context=vm.createContext({URL,Blob,Response,TextDecoder,Uint8Array,DecompressionStream,
  fetch:async url=>{requests.push(String(url));return new Response(JSON.stringify({id:'14413000271',photos:[]}),{status:200})}});
 context.window=context;
 vm.runInContext(readFileSync('care-web-config.js','utf8'),context);
 vm.runInContext(readFileSync('nhis-static-data.js','utf8'),context);
 await Promise.all([context.NhisStaticData.manifest(),context.NhisStaticData.photos('14413000271'),
  context.NhisStaticData.evaluations('14413000271'),context.NhisStaticData.vacancies()]);
 assert.equal(requests.length,4);
 for(const url of requests) assert.ok(url.startsWith('https://softm.github.io/homecare-nationwide-care-services-map/data/nhis/'),url);
});
test('entry pages invalidate pre-split data loader URLs',()=>{
 for(const file of ['index.html','care-facility.html','data-status.html']){
  const html=readFileSync(file,'utf8');
  const refs=[...html.matchAll(/(?:nhis-static-data|advanced-search|data-status)\.js\?v=([^"\s]+)/g)];
  assert.ok(refs.length,file);
  for(const [url,version] of refs){
   const expected=file==='index.html'&&url.startsWith('advanced-search.js')?'20261230-filter064':'20261229-data-origin1';
   assert.equal(version,expected,file+' '+url);
  }
  if(file==='index.html')assert.ok(refs.some(([url])=>url.startsWith('advanced-search.js')));
 }
});
