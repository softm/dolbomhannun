import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
test('institution inbox moves out of account and into mypage',()=>{
 assert.doesNotMatch(read('care-account.mjs'),/href="institution-inbox\.html"/);
 const html=read('care-mypage.html');
 assert.match(html,/id="mypageInboxTab"[^>]*aria-controls="mypageInbox"/);
 assert.match(html,/id="mypageInbox"[^>]*hidden/);
 for(const id of ['inboxLogin','inboxWorkspace','inboxInstitution','inboxReceiver','inboxList'])assert.equal(html.split('id="'+id+'"').length,2);
 assert.match(read('care-mypage.css'),/#mypageNavigation\[hidden\]/);
});
test('mypage checks member type and reuses existing inbox module',()=>{
 const js=read('care-mypage.mjs');
 assert.match(js,/function institutionMember\(\).*kind==='institution'.*onboarding==='complete'/);
 assert.match(js,/const allowed=tab=>isAdmin\(\)\?.*institutionMember\(\)\?tab==='inbox'/);
 assert.match(js,/import\('\.\/institution-inbox\.mjs\?/);
 const inbox=read('institution-inbox.mjs');
 assert.match(inbox,/export async function openInbox/);
 assert.match(inbox,/session\?\.user\?\.kind!=='institution'/);
 assert.match(inbox,/api\('\/api\/institution-inbox'\)/);
});

test('institution inbox is first and defaults to inbox unless share explicitly selected',()=>{
 const html=read('care-mypage.html'),js=read('care-mypage.mjs');
 assert.ok(html.indexOf('id="mypageInboxTab"')<html.indexOf('id="mypageShareTab"'));
 assert.match(js,/const defaultTab=\(\)=>isAdmin\(\)\?'institutions':institutionMember\(\)\?'inbox':'records'/);
 assert.match(html,/id="inboxUnread"/);assert.match(html,/id="inboxTotal"/);
});

test('institution selection follows the selected membership to the portal',()=>{
 const html=read('care-mypage.html'),inbox=read('institution-inbox.mjs'),portal=read('institution-portal.mjs');
 assert.match(html,/institution-signup\.html\?add=1/);
 assert.match(html,/관리할 기관<select id="inboxInstitution"/);
 assert.ok(inbox.includes("institution-portal.html?institutionId='+encodeURIComponent(id)"));
 assert.ok(portal.includes("approved.find(row=>row.id===selectedId)"));
 assert.ok(portal.includes("selectedId!==null&&!institution"));
 assert.doesNotMatch(portal,/firstApprovedInstitution/);
});

test('portal changes the selected institution directly and protects unsaved edits',()=>{
 const html=read('institution-portal.html'),portal=read('institution-portal.mjs');
 assert.match(html,/for="portalInstitution">관리할 기관/);
 assert.match(portal,/memberApi\('\/api\/institution-inbox'\)/);
 assert.ok(portal.includes("url.searchParams.set('institutionId',next)"));
 assert.ok(portal.includes('if(hasDraft()&&!window.confirm('));
 assert.ok(portal.includes('location.replace(url.href)'));
 assert.doesNotMatch(portal,/location\.replace\(back\.href\)/);
});
