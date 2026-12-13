import test from 'node:test';
import assert from 'node:assert/strict';
import '../care-location.js';

const api=globalThis.CareLocation;
const point={lat:37.48,lng:126.86};
function device(outcomes){
 const calls=[];
 return {calls,isSecureContext:true,navigator:{permissions:{query:async()=>({state:'granted'})},geolocation:{getCurrentPosition(success,error,options){
  calls.push(options);const next=outcomes.shift();
  if(next?.code)error(next);else success({coords:{latitude:next.lat,longitude:next.lng}});
 }}}};
}

test('첫 화면 저정밀 위치 실패 뒤 짧은 정밀 재시도로 복구',async()=>{
 const env=device([{code:3},point]);
 assert.deepEqual(await api.requestPosition(env,{quick:true}),point);
 assert.deepEqual(env.calls,[
  {enableHighAccuracy:false,timeout:5000,maximumAge:300000},
  {enableHighAccuracy:true,timeout:7000,maximumAge:0}
 ]);
});

test('권한 거절과 취소된 첫 화면 요청은 정밀 재시도하지 않음',async()=>{
 const denied=device([{code:1}]);
 await assert.rejects(api.requestPosition(denied,{quick:true}),error=>error.reason==='denied');
 assert.equal(denied.calls.length,1);
 const cancelled=device([{code:3}]);
 await assert.rejects(api.requestPosition(cancelled,{quick:true,isCurrent:()=>false}),error=>error.reason==='timeout');
 assert.equal(cancelled.calls.length,1);
});
