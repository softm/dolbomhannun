import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {showAccountToast} from '../assets/account/account-menu.mjs';
test('shared toast dispatches only to the requested account portal',()=>{
 const events=[];
 const original=globalThis.document;
 globalThis.document={querySelectorAll:()=>[{dataset:{site:'other'},dispatchEvent:()=>assert.fail('wrong portal')},{dataset:{site:'homecare'},dispatchEvent:e=>events.push(e)}]};
 try{
  assert.equal(showAccountToast('로그인 오류'),true);
  assert.equal(events[0].type,'softm:account-toast');
  assert.equal(events[0].detail,'로그인 오류');
  assert.equal(showAccountToast('error','missing'),false);
 }finally{if(original===undefined)delete globalThis.document;else globalThis.document=original;}
});
test('login validation and SNS errors use shared toast without changing other forms',()=>{
 const source=readFileSync(new URL('../care-account.mjs',import.meta.url),'utf8');
 assert.match(source,/if\(loginOnly\)form\.noValidate=true/);
 assert.match(source,/loginError\(invalid\.validationMessage\)/);
 assert.match(source,/loginOnly\?loginTask:task/);
 assert.match(source,/button\.onclick=\(\)=>loginTask\(button,async\(\)=>\{const result=await startSocial/);
 assert.match(source,/if\(!showAccountToast\(message\)\)notice\(message,true\)/);
});

test('Android login restores the search mode from root and index links', async()=>{
 const {nativeSearchReturn}=await import('../care-member-api.mjs');
 const origin='https://dolbomhannun.kr';
 for(const [input,expected] of [
  ['/?mode=list&type=daycare&q=test','/index.html?mode=list&type=daycare&q=test'],
  ['/index.html?type=facility&mode=map','/index.html?type=facility&mode=map'],
  ['/?mode=list&detail=1&workspace=saved&match=1','/index.html?mode=list'],
  ['/?type=home-care','/index.html?type=home-care'],
  ['//example.org/index.html?mode=list','/index.html'],
  ['care-account.html','/index.html']
 ])assert.equal(nativeSearchReturn(input,origin),expected);
});
