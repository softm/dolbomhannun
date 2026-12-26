import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {beginShareAction,beginShareDelivery,shareUrlUnavailableReason,validatedShareUrl} from '../care-share-delivery.mjs';

const mypage=readFileSync(new URL('../care-mypage.mjs',import.meta.url),'utf8');
const mypageHtml=readFileSync(new URL('../care-mypage.html',import.meta.url),'utf8');
const deliverySource=readFileSync(new URL('../care-share-delivery.mjs',import.meta.url),'utf8');
const activity=readFileSync(new URL('../care-share-activity.mjs',import.meta.url),'utf8');

test('My Page invokes the one-click delivery helper without awaiting a link lookup',()=>{
 const handler=mypage.slice(mypage.indexOf("host.querySelectorAll('[data-copy]')"),mypage.indexOf("host.querySelectorAll('[data-kind]')"));
 assert.match(handler,/active\(r\)&&validatedShareUrl\(r,location\)/);
 assert.match(handler,/bindLinkActions\(\{/);
 assert.doesNotMatch(handler,/\bawait\b/);
 assert.match(mypage,/activityApi\('\/api\/activity\/shares'\)/);
 assert.doesNotMatch(mypage,/\/reissue|sessionStorage|localStorage|ready\.get|links\.has/);
 assert.match(mypage,/care-share-delivery\.mjs\?v=20261223-share-status1/);
 assert.match(mypageHtml,/care-mypage\.mjs\?v=20261225-funnel/);
 assert.match(mypage,/data-kind/);
 assert.match(mypage,/다시 보기/);
 assert.match(mypage,/data-summary/);
 assert.match(mypage,/r\.visits\?\?'\u2014'/);
 assert.match(mypage,/care:session/);
 assert.match(mypage,/shareOwner=currentSession\(\)\?\.user\?\.id\|\|null/);
 assert.match(mypage,/shareOwner=nextOwner;loadRevision\+\+;items=\[\];host.replaceChildren\(\);/);
 assert.match(mypage,/rows\.map\(r=>\{/);
 assert.match(mypage,/data-copy="\$\{esc\(r\.id\)\}" \$\{url\?'':'disabled'\}/);
 assert.match(mypage,/data-share="\$\{esc\(r\.id\)\}" \$\{url\?'':'disabled'\}/);
 assert.match(mypage,/공유 링크 보안 설정을 확인해 주세요/);
 assert.match(mypage,/공유 링크를 불러오지 못했습니다/);
 assert.match(mypage,/shareUrlUnavailableReason\(r\)==='security'/);
 assert.match(mypage,/summary\(r\)\.then/);
 assert.match(mypage,/detail\.payload\?\.records/);
 assert.match(mypage,/detail\.target/);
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
 assert.equal(validatedShareUrl({...active,urlStatus:'unavailable'},origin,now),null);
 assert.equal(validatedShareUrl({...active,urlStatus:'unavailable',url:active.url},origin,now),null);
 assert.equal(shareUrlUnavailableReason({...active,url:null,urlStatus:'unavailable'}),'security');
 assert.equal(shareUrlUnavailableReason({...active,url:null}),'missing');
 assert.throws(()=>validatedShareUrl({...active,url:'https://evil.example/share'},origin,now),/공유 주소가 올바르지 않습니다/);
});

test('URL-unavailable list response keeps share metadata visible and disables link actions',()=>{
 const origin={href:'https://dolbomhannun.kr/care-mypage.html',origin:'https://dolbomhannun.kr'};
 const now=1_800_000_000_000;
 const item={id:'locked-share',kind:'detail',title:'기관 공유',created_at:now/1000-86400,expires_at:now/1000+86400,visits:4,url:null,urlStatus:'unavailable',target:'https://dolbomhannun.kr/index.html?type=daycare&id=101'};
 assert.equal(validatedShareUrl(item,origin,now),null);
 assert.equal(shareUrlUnavailableReason(item),'security');
 let calls=0;
 const lockedButton={disabled:true,dataset:{share:'locked-share'}};
 assert.equal(beginShareAction({button:lockedButton,record:item,location:origin,share:()=>calls++,copy:()=>calls++}),null);
 assert.equal(beginShareAction({button:{disabled:false,dataset:{copy:'locked-share'}},record:item,location:origin,share:()=>calls++,copy:()=>calls++}),null);
 assert.equal(calls,0);
 assert.match(deliverySource,/if\(button\?\.disabled\)return null/);
 assert.equal(item.title,'기관 공유');
 assert.equal(item.visits,4);
 assert.equal(new Date(item.created_at*1000).getTime(),now-86400000);
 assert.equal(new Date(item.expires_at*1000).getTime(),now+86400000);
 assert.match(mypage,/const rows=items\.filter\(r=>r\.kind===kind\)/);
 assert.match(mypage,/rows\.length\?rows\.map/);
 assert.match(mypage,/title=isActive&&url/);
 assert.match(mypage,/new Date\(r\.created_at\*1000\)/);
 assert.match(mypage,/new Date\(r\.expires_at\*1000\)/);
 assert.match(mypage,/공유 링크 보안 설정을 확인해 주세요/);
 assert.match(mypage,/data-copy="\$\{esc\(r\.id\)\}" \$\{url\?'':'disabled'\}/);
 assert.match(mypage,/data-share="\$\{esc\(r\.id\)\}" \$\{url\?'':'disabled'\}/);
 assert.match(mypage,/bindLinkActions\(\{/);
});

test('a null URL without explicit unavailable status gets a generic notice, not the security notice',()=>{
 const item={url:null};
 assert.equal(shareUrlUnavailableReason(item),'missing');
 assert.notEqual(shareUrlUnavailableReason(item),'security');
 assert.match(mypage,/else if\(missingUrl\)status\('공유 링크를 불러오지 못했습니다/);
 assert.match(mypage,/else if\(securityUnavailable\)status\('공유 링크 보안 설정을 확인해 주세요/);
 assert.match(mypage,/data-copy="\$\{esc\(r\.id\)\}" \$\{url\?'':'disabled'\}/);
 assert.match(mypage,/data-share="\$\{esc\(r\.id\)\}" \$\{url\?'':'disabled'\}/);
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

test('enabled My Page share actions use the current server URL synchronously',async()=>{
 const origin={href:'https://dolbomhannun.kr/care-mypage.html',origin:'https://dolbomhannun.kr'};
 const record={title:'기관 공유',expires_at:4_100_000_000,url:'/care-share.html#stable-token'};
 let inActivation=true,calledWith;
 const started=beginShareAction({
  button:{disabled:false,dataset:{share:'share-id'}},
  record,location:origin,
  share:data=>{assert.equal(inActivation,true);calledWith=data;return Promise.resolve();},
  copy:()=>assert.fail('native share is available'),
 });
 inActivation=false;
 assert.equal(started.delivery,'shared');
 assert.deepEqual(calledWith,{title:'기관 공유',url:'https://dolbomhannun.kr/care-share.html#stable-token'});
 await started.action;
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
  funnelPanel:{replaceChildren(){}},host:{replaceChildren:()=>clears++},recordPanel:{querySelector:()=>({replaceChildren(){}})},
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
