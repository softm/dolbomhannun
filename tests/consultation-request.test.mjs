import test from 'node:test';
import assert from 'node:assert/strict';
import {prefillConsultation,submitConsultation,consultationMail} from '../care-consultation-request-model.mjs';
const body={requestId:'test',receiptToken:'private-proof',applicantName:'보호자',institutionName:'기관',topics:['비용'],message:'문의'};
test('prefill uses matching guardian only, preserves distinction from patient',()=>{
 const user={id:'u',name:'회원',phone:'01012345678',province:'경기도',city:'부천시'};
 assert.equal(prefillConsultation(user,{userId:'other',name:'다른 보호자'}).guardianName,'');
 assert.deepEqual(prefillConsultation(user,{userId:'u',name:'보호자',phone:'01098765432'}),{applicantName:'회원',guardianName:'보호자',phone:'01098765432',region:'경기도 부천시'});assert.deepEqual(prefillConsultation(null),{});
});
test('DB save precedes mail; receipt secret not sent to provider',async()=>{
 const calls=[];const result=await submitConsultation(body,{api:async(path,{body:b})=>{calls.push(b.action||'save');return b.action==='start'?{sendAllowed:true}:{id:'test',notificationStatus:b.status};},sendMail:async p=>{calls.push('mail');assert.equal(p.receiptToken,undefined);return true;}});
 assert.deepEqual(calls,['save','start','mail','finish']);assert.equal(result.notificationStatus,'reported_sent');assert.equal(consultationMail(body).request_id,'test');
});
test('DB failure never sends; lost claim response never sends; replay never sends',async()=>{
 let sent=0;await assert.rejects(submitConsultation(body,{api:async()=>{throw Error('db');},sendMail:async()=>sent++}));assert.equal(sent,0);
 for(const claim of [null,{sendAllowed:false,notificationStatus:'sending'}]){const result=await submitConsultation(body,{api:async(path,{body:b})=>{if(b.action==='start'){if(!claim)throw Error('network');return claim;}return {accepted:true};},sendMail:async()=>sent++});assert.ok(['sending','unknown'].includes(result.notificationStatus));}assert.equal(sent,0);
});
test('ambiguous mail timeout remains unknown; explicit rejection failed; ack outage preserves accepted',async()=>{
 for(const [sendMail,expected]of [[async()=>{throw Error('timeout');},'unknown'],[async()=>false,'failed'],[async()=>true,'reported_sent']]){
 const result=await submitConsultation(body,{api:async(path,{body:b})=>{if(b.action==='start')return {sendAllowed:true};if(b.action==='finish')throw Error('ack');return {accepted:true};},sendMail});assert.equal(result.accepted,true);assert.equal(result.notificationStatus,expected);assert.equal(result.notificationRecorded,false);
 }
});
