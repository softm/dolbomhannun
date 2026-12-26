import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const src=readFileSync('care-web-config.js','utf8');
test('tagged campaign only, no cookies, fixed expiry and no unrelated URL fields',async()=>{
 const storage=new Map(),calls=[];
 let time=1000;
 const context={location:{origin:'https://dolbomhannun.kr',pathname:'/',search:'?sns=ig01&excellent=1&name=secret'},crypto,URL,URLSearchParams,
  sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
  Date:{now:()=>time},fetch:async(u,v)=>{calls.push(v);return {ok:true}}};
 const run=()=>vm.runInNewContext(src,context);
 run();await new Promise(r=>setImmediate(r));const id=context.careSocialVisit();
 assert.deepEqual(JSON.parse(calls[0].body),{id,code:'ig01'});
 assert.equal(calls[0].credentials,'omit');assert.equal(calls[0].referrerPolicy,'no-referrer');
 run();assert.equal(calls.length,1);assert.equal(context.careSocialVisit(),id);
 context.location.search='?sns=tt14';run();assert.notEqual(context.careSocialVisit(),id);
 time+=1800000;assert.equal(context.careSocialVisit(),undefined);
 context.location.search='?sns=x99';run();assert.equal(calls.length,2);
 context.location.search='?sns=fb01';context.navigator={globalPrivacyControl:true};run();assert.equal(calls.length,2);
});
