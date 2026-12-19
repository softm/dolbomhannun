import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {beginShareDelivery,validatedShareUrl} from '../care-share-delivery.mjs';

const mypage=readFileSync(new URL('../care-mypage.mjs',import.meta.url),'utf8');
const activity=readFileSync(new URL('../care-share-activity.mjs',import.meta.url),'utf8');

test('My Page invokes the one-click delivery helper without awaiting a link lookup',()=>{
 const handler=mypage.slice(mypage.indexOf("host.querySelectorAll('[data-copy],[data-share]')"),mypage.indexOf("host.querySelectorAll('[data-kind]')"));
 assert.match(handler,/button\.onclick=\(\)=>/);
 assert.match(handler,/beginShareDelivery\(\{/);
 assert.doesNotMatch(handler,/\bawait\b/);
 assert.match(mypage,/activityApi\('\/api\/activity\/shares'\)/);
 assert.doesNotMatch(mypage,/\/reissue|sessionStorage|localStorage|ready\.get|links\.has/);
 assert.match(mypage,/data-kind/);
 assert.match(mypage,/다시 보기/);
 assert.match(mypage,/data-summary/);
 assert.match(mypage,/r\.visits\?\?'\u2014'/);
 assert.match(mypage,/care:session/);
 assert.match(mypage,/shareOwner=currentSession\(\)\?\.user\?\.id\|\|null/);
 assert.match(mypage,/shareOwner=nextOwner;loadRevision\+\+;items=\[\];host.replaceChildren\(\);/);
 assert.match(activity,/\/api\/activity\/visit/);
});

test('only active, server-provided same-origin URLs can be used',()=>{
 const origin={href:'https://dolbomhannun.kr/care-mypage.html',origin:'https://dolbomhannun.kr'};
 const now=1_800_000_000_000;
 const active={expires_at:now/1000+60,url:'/care-share.html#existing-token'};
 assert.equal(validatedShareUrl(active,origin,now),'https://dolbomhannun.kr/care-share.html#existing-token');
 assert.equal(validatedShareUrl({...active,revoked_at:now/1000},origin,now),null);
 assert.equal(validatedShareUrl({...active,expires_at:now/1000},origin,now),null);
 assert.equal(validatedShareUrl({...active,url:null},origin,now),null);
 assert.throws(()=>validatedShareUrl({...active,url:'https://evil.example/share'},origin,now),/공유 주소가 올바르지 않습니다/);
});

test('native sharing starts synchronously in the initiating click stack',async()=>{
 let active=true,calls=0,resolveAction;
 const action=new Promise(resolve=>{resolveAction=resolve;});
 const delivery=beginShareDelivery({
  url:'https://dolbomhannun.kr/care-share.html#opaque-token',
  title:'기관 공유',
  mode:'share',
  share:data=>{assert.equal(active,true);assert.deepEqual(data,{title:'기관 공유',url:'https://dolbomhannun.kr/care-share.html#opaque-token'});calls++;return action;},
  copy:()=>assert.fail('native sharing should be preferred'),
 });
 active=false;
 assert.equal(calls,1);
 assert.equal(delivery.delivery,'shared');
 resolveAction();
 await delivery.action;
});

test('unsupported native sharing falls back to one synchronous clipboard request',()=>{
 let active=true,copied;
 const delivery=beginShareDelivery({
  url:'https://dolbomhannun.kr/care-share.html#opaque-token',
  title:'기관 공유',
  mode:'share',
  share:undefined,
  copy:url=>{assert.equal(active,true);copied=url;return Promise.resolve();},
 });
 active=false;
 assert.equal(copied,'https://dolbomhannun.kr/care-share.html#opaque-token');
 assert.equal(delivery.delivery,'copied');
});

test('explicit copy does not open native sharing and rejected share remains distinguishable',async()=>{
 let copied='';
 const copy=beginShareDelivery({url:'safe-url',title:'기관 공유',mode:'copy',share:()=>assert.fail('copy must not share'),copy:url=>{copied=url;}});
 assert.equal(copied,'safe-url');
 assert.equal(copy.delivery,'copied');
 const cancelled=Object.assign(new Error('cancelled'),{name:'AbortError'});
 const share=beginShareDelivery({url:'safe-url',title:'기관 공유',mode:'share',share:()=>Promise.reject(cancelled),copy:()=>assert.fail('supported share must not copy')});
 await assert.rejects(share.action,error=>error===cancelled&&error.name==='AbortError');
});

test('copy reports unsupported clipboard instead of returning a success-shaped result',()=>{
 assert.throws(()=>beginShareDelivery({url:'safe-url',title:'기관 공유',mode:'copy',share:undefined,copy:undefined}),/복사할 수 없습니다/);
});

test('owner switch clears hidden share rows and rejects a stale in-flight list response',async()=>{
 const start=mypage.indexOf('async function load(){');
 const end=mypage.indexOf('try{const params=new URLSearchParams(location.search)',start);
 assert.ok(start>=0&&end>start);
 let owner='A',requests=[],listeners={},painted=[],clears=0;
 const context={
  currentSession:()=>({user:{id:owner}}),isAdmin:()=>false,institutionMember:()=>false,
  activityApi:()=>new Promise((resolve,reject)=>requests.push({resolve,reject})),
  addEventListener:(name,fn)=>listeners[name]=fn,
  paint:()=>painted.push(context.readItems().map(x=>x.id)),syncNavigation:()=>{},
  host:{replaceChildren:()=>clears++},recordPanel:{querySelector:()=>({replaceChildren(){}})},
  loadRecords:()=>{},status:()=>{}
 };
 runInNewContext("let loadRevision=0,shareOwner='A',items=[{id:'old'}],requestItems=[],recordTicket=0,selectedTab='records';"+mypage.slice(start,end)+";globalThis.readItems=()=>items;globalThis.loadShares=load;",context);
 const pending=context.loadShares();
 owner='B';listeners['care:session']({detail:{user:{id:'B'}}});
 assert.equal(clears,1);assert.equal(context.readItems().length,0);
 requests[0].resolve([{id:'A-stale'}]);await pending;
 assert.equal(context.readItems().length,0);assert.equal(painted.length,0);
 const next=context.loadShares();requests[1].resolve([{id:'B-new'}]);await next;
 assert.equal(context.readItems()[0].id,'B-new');assert.equal(painted.length,1);
});
