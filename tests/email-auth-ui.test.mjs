import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const account=readFileSync(new URL('../care-account.mjs',import.meta.url),'utf8');
const emailAuth=readFileSync(new URL('../care-email-auth.mjs',import.meta.url),'utf8');
const mypage=readFileSync(new URL('../care-mypage.html',import.meta.url),'utf8');

test('institution signup uses the confirmed email challenge contract',()=>{
 assert.match(emailAuth,/\/api\/auth\/email\/signup\/request/);
 assert.match(emailAuth,/body:\{kind:'institution',terms:form\.elements\.terms\.checked,username:fields\.username,email:fields\.email\}/);
 assert.match(emailAuth,/signup\(\{kind:'institution',terms:form\.elements\.terms\.checked,username:value\(form,'username'\),email:value\(form,'email'\),password:value\(form,'password'\),challengeId:challenge\.id,code:value\(form,'code'\)\}\)/);
});

test('password recovery and email enrollment use the confirmed shared endpoints',()=>{
 assert.match(emailAuth,/\/api\/auth\/email\/reset\/request/);
 assert.match(emailAuth,/body:\{username:fields\.username,email:fields\.email\}/);
 assert.match(emailAuth,/\/api\/auth\/email\/reset\/confirm/);
 assert.match(emailAuth,/body:\{username:value\(form,'username'\),challengeId:challenge\.id,code:value\(form,'code'\),password:value\(form,'password'\)\}/);
 assert.ok(emailAuth.includes("api('/api/auth/email')"));
 assert.match(emailAuth,/\/api\/auth\/email\/enroll\/request/);
 assert.match(emailAuth,/\/api\/auth\/email\/enroll\/confirm/);
 assert.match(emailAuth,/body:\{currentPassword:value\(form,'currentPassword'\),challengeId:challenge\.id,code:value\(form,'code'\)\}/);
});

test('OTP forms guard duplicate requests, bind inputs, expire challenges and confirm passwords',()=>{
 assert.match(emailAuth,/if\(pending\|\|button\.disabled\)return/);
 assert.match(emailAuth,/challenge=\{id:result\.challengeId,expiresAt:Date\.now\(\)\+seconds\*1000,identity:identity\(form,identityNames\)\}/);
 assert.match(emailAuth,/code\.value=code\.value\.replace\(\/\\D\/g,''\)\.slice\(0,6\)/);
 assert.match(emailAuth,/password\.value===confirmation\.value/);
 assert.match(emailAuth,/재발송 가능/);
});

test('password change uses the institution password tab or the separate administrator screen and recovery codes are not shown',()=>{
 assert.match(account,/\['password','비밀번호 변경','accountPasswordPanel'\]/);
 assert.match(account,/if\(panels\[2\]\)emailPasswordView\(data,panels\[2\]\)/);
 assert.match(account,/const requested=params.get\('tab'\)\|\|params.get\('view'\);/);
 assert.match(account,/requested==='password'\?2:0/);
 assert.match(account,/view==='password'&&data.user.kind!=='institution'\)emailPasswordView\(data\)/);
 assert.match(emailAuth,/if\(\(data.user.kind!=='institution'&&!data.isAdmin\)\|\|!data.user.username\)/);
 assert.match(account,/isAdminPreviewWindow\(\)\?0:/);
 assert.match(emailAuth,/\/api\/auth\/password/);
 assert.match(emailAuth,/body:\{currentPassword:value\(form,'currentPassword'\),password:value\(form,'password'\)\}/);
 assert.doesNotMatch(account,/recoveryDisplay|\/api\/auth\/recover|name="recoveryCode"/);
 assert.doesNotMatch(emailAuth,/recoveryCode/);
});

test('personal Google, Kakao and Naver login flow remains unchanged',()=>{
 assert.match(account,/const socialProviders=\[\['google','Google','G'\],\['kakao','카카오','●'\],\['naver','네이버','N'\]\]/);
 assert.match(account,/startSocial\(button\.dataset\.social,returnTo\)/);
});

test('My Page links directly to account security settings and the target scrolls into view',()=>{
 assert.match(mypage,/href="care-account\.html\?view=security#emailAuthSection"/);
 assert.match(mypage,/회원정보·계정 보안 설정/);
 assert.match(emailAuth,/location\.hash==='#emailAuthSection'\)section\.scrollIntoView/);
});
