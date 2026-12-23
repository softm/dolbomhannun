// Real app pages + member API mock; never contact production or use member data.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const types=['daycare','facility','home-care','home-nursing','home-bath','short-stay','welfare-equipment','dementia','nursing-hospital'];
const emptyTypes=()=>Object.fromEntries(types.map(t=>[t,[]]));
const conditions={type:'facility',address:'테스트 주소',radius:3,preferences:[]};
const saved={v:1,baskets:emptyTypes(),activeCompare:emptyTypes(),savedStates:emptyTypes(),conditions,consultations:[]};
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 const filename=path.resolve(root,pathname==='/'?'index.html':'.'+pathname);
 if(!filename.startsWith(root+path.sep)||!fs.existsSync(filename)||!fs.statSync(filename).isFile()){res.writeHead(404).end();return;}
 res.writeHead(200,{'Content-Type':mime[path.extname(filename)]||'application/octet-stream'});fs.createReadStream(filename).pipe(res);
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
 try{await Promise.all([466,1440].map(async width=>{
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
  let remote=structuredClone(saved),revision=1,requests=[],conflicts=0,profileWrites=0,profile=null,profileRev=4,failProfile=false;
  await context.addInitScript(({conditions})=>{
   if(!sessionStorage.getItem('careWorkspaceOwner')){
    sessionStorage.setItem('careWorkspaceOwner','test-member');
    sessionStorage.setItem('careUnifiedConditions:v1',JSON.stringify(conditions));
   }
   localStorage.setItem('hannunPwaGuideSeen:v1','1');
  },{conditions});
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===origin)return route.continue();
   if(u.hostname==='127.0.0.1'&&u.port==='8788'){
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-headers':req.headers()['access-control-request-headers']||'content-type,x-csrf-token,if-match','access-control-allow-methods':'GET,PUT,POST,OPTIONS'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(u.pathname==='/api/auth/session')return route.fulfill({json:{data:{user:{id:'test-member',kind:'personal',onboarding:'complete',name:'테스트'},csrf:'test'}},headers});
    if(u.pathname==='/api/me/care-recipient'){
     if(failProfile)return route.fulfill({status:503,json:{error:{message:'test error'}},headers});
     if(req.method()==='PUT'){
      profileWrites++;
      assert.equal(req.headers()['if-match'],String(profileRev));
      profileRev++;
      if(profileWrites===1){
       profile.burden='reduced40';
       return route.fulfill({status:409,json:{error:{code:'conflict',message:'conflict'}},headers});
      }
      profile=req.postDataJSON();
     }
     return route.fulfill({json:{data:{guardian:{userId:'test-member'},profile,capabilities:['guardian-details-v6'],revision:profileRev,matchingVersion:'care-matching-20261224'}},headers});
    }
    if(u.pathname==='/api/me/workspace'){
     requests.push({method:req.method(),frame:req.frame().parentFrame()?'iframe':'top'});
     if(req.method()==='PUT'){
      if(conflicts>0){conflicts--;revision++;return route.fulfill({status:409,json:{error:{code:'conflict',message:'conflict'}},headers});}
      assert.equal(req.headers()['if-match'],String(revision));remote=req.postDataJSON();revision++;return route.fulfill({json:{data:{revision}},headers});
     }
     return route.fulfill({json:{data:{workspace:remote,revision}},headers});
    }
    return route.fulfill({json:{data:null},headers});
   }
   if(u.pathname.endsWith('/data/care/manifest.json'))return route.fulfill({json:Object.fromEntries(types.map(t=>[t,{file:t+'.json.gz',revision:'test',count:0}])),headers:{'access-control-allow-origin':'*'}});
   if(u.pathname.includes('/data/care/')&&u.pathname.endsWith('.json.gz'))return route.fulfill({json:[],headers:{'access-control-allow-origin':'*'}});
   return route.abort();
  });
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto(origin+'/index.html?type=facility&mode=list&match=1');
   const frame=page.frameLocator('#careMatchDialog iframe');const address=frame.locator('#analysisAddress');
   await frame.getByRole('button',{name:/계속하기/}).click({timeout:20000});
   await address.waitFor({state:'visible',timeout:20000});
   await page.waitForFunction(()=>document.querySelector('#hcCommonAccountSlot'));
   await page.waitForTimeout(1300);
   assert.deepEqual(requests,[{method:'GET',frame:'top'}],'initial load');
   for(let cycle=0;cycle<5;cycle++){
    await page.locator('#careMatchDialog [data-match-close]').click();
    await page.waitForFunction(()=>!document.querySelector('#careMatchDialog').open && !new URLSearchParams(location.search).has('match'));
    await page.locator('#hcPrimaryNav a[href^="care-analysis"]').dispatchEvent('click');
    await frame.getByRole('button',{name:/계속하기/}).click({timeout:5000});
    await address.waitFor({state:'visible',timeout:5000});
   }
   const idleMs=Number(process.env.WORKSPACE_IDLE_MS||60000);
   await page.waitForTimeout(idleMs);
   assert.equal(requests.length,1,'no idle requests');
   console.log('PASS',width,'px: idle',idleMs,'ms, additional workspace requests: 0');
   for(let i=0;i<5;i++)await address.fill('수정한 테스트 주소 '+i);
   await page.waitForTimeout(1100);
   assert.equal(remote.conditions.address,'수정한 테스트 주소 4');
   assert.deepEqual(requests.map(r=>r.method),['GET','PUT']);
   conflicts=3;await address.fill('충돌 테스트 주소');
   await page.waitForTimeout(1300);
   assert.deepEqual(requests.map(r=>r.method),['GET','PUT','PUT','GET','PUT','GET','PUT']);
   await page.waitForTimeout(3500);
   assert.equal(requests.length,7,'bounded conflict requests');
   await address.fill('충돌 해결 후 주소');await page.waitForTimeout(1100);
   assert.equal(remote.conditions.address,'충돌 해결 후 주소');
   assert.deepEqual(requests.map(r=>r.method),['GET','PUT','PUT','GET','PUT','GET','PUT','GET','PUT']);
   assert.ok(requests.every(r=>r.frame==='top'),'only top frame writes and reads workspace');
   await page.locator('#careMatchDialog [data-match-close]').click();
   await page.waitForTimeout(650);
   assert.equal(requests.length,9,'closing popup causes no extra requests');
   const badgeValues=await page.evaluate(()=>{
    const original=window.CareMapExperience;
    try{
     return [0,1,6,12,0].map(count=>{
      window.CareMapExperience={...original,rows:()=>Array(count)};
      window.dispatchEvent(new Event('care:basket-count'));
      const badge=document.querySelector('#hcPrimaryNav .guardian-count');
      return badge.hidden?'':badge.textContent;
     });
    }finally{window.CareMapExperience=original;}
   });
   assert.deepEqual(badgeValues,['','1','6','12','']);
   if(width<1000){
    // Mount the real dock without requiring the external map SDK.
    await page.evaluate(()=>{
     document.body.dataset.careMode='map';
     document.body.classList.add('care-map-focus');
     if(!document.querySelector('.care-mobile-focus')){
      window.CareMobileFocus.mount({card:document.querySelector('.map-card'),config:{resize(){},overlayOpen:()=>false,results(){}},enter(){},leave(){}}).enter();
     }else{
      document.body.classList.add('care-mobile-focus-active');
      document.querySelector('.care-mobile-focus').hidden=false;
     }
    });
    await page.locator('.care-mobile-focus-dock [data-needs-entry]').click({timeout:4000});
   }else await page.locator('.care-needs-entry').click({timeout:4000});
   const press=key=>frame.locator('#guardianEntry [data-go="'+key+'"]').click({timeout:5000});
   // SOFTM-GUARDIAN6 START 날짜:20261224 : 상태와 유형별 조건을 독립 검증
   await frame.locator('[data-answer="실내 부축"]').click();
   await press('types');
   assert.equal(await frame.locator('.ge-grid button svg').count(),9);
   await press('daycare');
   await frame.locator('[data-answer="송영 필수"]').click();
   await press('types');
   await press('home-care');
   await press('search');
   const review=await frame.locator('#guardianReview').innerText();
   assert.match(review,/실내 부축/);
   assert.doesNotMatch(review,/송영 필수/);
   await frame.locator('[data-go=edit]').click();
   await press('back');
   await press('daycare');
   assert.equal(await frame.locator('[data-answer="송영 필수"]').getAttribute('aria-pressed'),'true');
   assert.equal(profileWrites,0);
   assert.equal(requests.length,9);
   assert.deepEqual(errors,[]);
   console.log('PASS',width,'px',JSON.stringify(requests));
   const shots=()=>frame.locator('#guardianEntry h2').innerText();
   const option=(key,val)=>frame.locator(`[data-field="${key}"][data-value="${val}"]`).click({timeout:4500});
   for(const savedInfo of [false,true])for(const known of [true,false])for(const needs of [false,true]){
    profile=savedInfo?{relationship:'parent',sex:'unspecified',mobility:'assisted',careNeeds:['meals'],grade:'',burden:'',authority:'subject-consent'}:null;
    await page.goto(origin+'/index.html?type=daycare&match=1'+(needs?'&entry=needs':''));
    await frame.locator('.ge-banner').getByText(savedInfo?/저장한 돌봄정보 불러오기/:/저장된 돌봄정보가 없습니다/).first().waitFor({timeout:9000});
    assert.match(await shots(),needs?/부모님께/:/어떻게 기관/);
    if(savedInfo){
     await press('restore');await press('import');
     assert.equal(await frame.locator('[data-answer="실내 부축"]').getAttribute('aria-pressed'),'false');
     assert.equal(await frame.locator('[data-field=mobility][data-value=assisted]').getAttribute('aria-pressed'),'true');
    }
    if(needs)await option('sensoryNeeds','vision');
    if(known){
     await press('types');await press('daycare');
     if(needs||savedInfo)await press('search');
    }else{
     if(!needs&&!savedInfo)await press('guide');
     if(!savedInfo)await option('mobility','assisted');
     await press('family');
     await option('careTimeSlots','saturday');
     await option('outing','assisted');
     await option('preferredSetting','center');
     await press('recommend');
     assert.match(await frame.locator('[data-go=daycare]').innerText(),/토요일 운영/);
     await press('daycare');
     assert.match(await shots(),/이용 조건/);
     await press('search');
    }
    await address.waitFor({state:'visible',timeout:5000});
    const summary=await frame.locator('#guardianReview').innerText();
    if(needs)assert.match(summary,/시야 불편/);
    if(savedInfo)assert.match(summary,/식사 도움/);
    if(!known)assert.match(summary,/토요일/);
    assert.equal(profileWrites,0);
    assert.doesNotMatch(page.url(),/vision|assisted|saturday/);
   }
   console.log('PASS eight routes',width);
   await frame.locator('[data-go=save]').click();
   const consent=async()=>{
    await frame.locator('#geAuthority').selectOption('subject-consent');
    await frame.locator('#geConsent').check();
    await press('commit');
   };
   await press('commit');
   await frame.locator('#guardianEntry [role=alert]').getByText(/동의/).waitFor({timeout:4000});
   assert.equal(profileWrites,0);
   await consent();
   await frame.getByText(/다른 화면에서 변경/).waitFor({timeout:4000});
   assert.equal(profileWrites,1);
   await consent();
   await frame.getByText(/내 돌봄정보에 저장했습니다/).waitFor({timeout:4000});
   assert.equal(profileWrites,2);
   assert.equal(profile.burden,'reduced40');
   assert.equal(profile.outing,'assisted');
   await page.reload();
   await press('restore');await press('import');
   await press('family');await press('recommend');
   assert.match(await shots(),/돌봄유형/);
   await press('reset');
   assert.equal(await frame.locator('[data-answer="시야 불편"]').getAttribute('aria-pressed'),'false');
   assert.equal(profileWrites,2);
   failProfile=true;
   await page.reload();
   await frame.locator('[data-go=retry]').waitFor({timeout:6000});
   failProfile=false;
   await press('retry');
   await press('restore');await press('import');
   // SOFTM-GUARDIAN6 END
   assert.equal(profileWrites,2);
   await page.evaluate(()=>dispatchEvent(new CustomEvent('care:session',{detail:{user:{id:'other-member'}}})));
   await frame.getByText(/계정이 변경되었습니다/).first().waitFor({timeout:5000});
   assert.equal(await frame.locator('[data-answer="시야 불편"]').getAttribute('aria-pressed'),'false');
   assert.equal(await frame.locator('#guardianReview').textContent(),'');
   assert.equal(profileWrites,2);
   console.log('PASS consent, conflict, manual import, reset and retry',width);
   // SOFTM-GUARDIAN6 START 날짜:20261224 : 실제 마이페이지 편집기와 검색 간 왕복
   profile={relationship:'parent',sex:'unspecified',mobility:'assisted',careNeeds:['meals'],grade:'',burden:'reduced40',authority:'subject-consent',matchingConsent:'care-matching-20261224',sensoryNeeds:['vision']};
   await page.goto(origin+'/care-account.html');
   await page.evaluate(async()=>{
    const node=document.createElement('div');
    node.id='fixture6';document.body.prepend(node);
    const {mountRecipientEditor}=await import('/care-recipient.mjs');
    await mountRecipientEditor(node);
   });
   const editor=page.locator('#fixture6');
   const submit=()=>editor.locator('form').evaluate(f=>f.requestSubmit(f.querySelector('.hc-actions button')));
   await editor.locator('[name=healthConsent]').evaluate(n=>n.click());
   await submit();
   await editor.getByText('변경된 항목이 없습니다.').waitFor({timeout:4000});
   assert.equal(profileWrites,2);
   await editor.locator('[data-extra=mobilitySupport][value=dressing]').evaluate(n=>n.click());
   await editor.locator('#recipientExtraConsent').evaluate(n=>n.click());
   await submit();
   await editor.getByText(/저장했습니다/).waitFor({timeout:4000});
   assert.equal(profileWrites,3);
   assert.deepEqual(profile.mobilitySupport,['dressing']);
   assert.equal(profile.burden,'reduced40');
   await page.goto(origin+'/index.html?type=daycare&match=1&entry=needs');
   await press('restore');await press('import');
   assert.equal(await frame.locator('[data-field=mobilitySupport][data-value=dressing]').getAttribute('aria-pressed'),'true');
   await press('family');
   await option('preferredSetting','center');
   await option('outing','hard');
   await press('recommend');
   assert.match(await shots(),/송영과 승하차/);
   await press('resolve-unknown');
   assert.doesNotMatch(await frame.locator("#guardianEntry").innerText(),/먼저 살펴볼 유형/);
   assert.match(await frame.locator("#guardianEntry").innerText(),/함께 비교/);
   await page.goto(origin+'/index.html?type=daycare&match=1');
   await press('types');
   await frame.locator('[data-with-conditions]').check();
   await press('daycare');
   await option('preferredDays','1');await option('preferredDays','3');
   await frame.locator('[data-answer="평일"]').click();
   await frame.locator('[data-answer="평일"]').click();
   for(const id of [1,3])assert.equal(await frame.locator('[data-field=preferredDays][data-value="'+id+'"]').getAttribute('aria-pressed'),'true');
   await press('search');
   assert.match(await frame.locator('#guardianReview').innerText(),/월요일.*수요일/);
   await page.reload();await press('restore');await press('quick');
   assert.match(await shots(),/아직 답하지 않은|돌봄유형/);
   console.log('PASS equal comparison after clarification',width);
   console.log('PASS mypage round trip and unchanged PUT suppression',width);
   // SOFTM-GUARDIAN6 END
   assert.deepEqual(errors,[]);
  }finally{await context.close();}
 }));await require("./guardian-layout-browser.cjs")(browser,origin);await require("./guardian-pwa-browser.cjs")(browser,origin);}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
