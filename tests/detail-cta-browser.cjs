const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+decodeURIComponent(u.pathname));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});try{
 const row={g:'A',nhisAYears:[2010,2012,2015,2018,2021],i:'12345678901',n:'테스트 요양원',a:'경기도 광명시',x:126.86,y:37.44};
 for(const full of [false,true]){
  const page=await browser.newPage({serviceWorkers:'block'});
  page.setDefaultTimeout(3500);
  const errors=[];
  const openings=[];
  page.on('request',req=>{
   if(req.method()==='POST'&&req.url().endsWith('/consultation-requests/open'))openings.push(req.postDataJSON());
  });
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin)return route.abort();
   if(url.pathname==='/care-data.js')return route.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(root,'care-data.js'),'utf8')+'\n;'+`window.CareData={category:async()=>[${JSON.stringify(row)}],manifest:async()=>({facility:{label:'요양원',source:'nhis',count:1,sourceDate:'2026-12-01'}})}`});
   return route.continue();
  });
  await page.goto(origin+'/'+(full?'care-facility':'index')+'.html?type=facility&id=12345678901');
  if(!full)await page.evaluate(r=>{openDetail({...r,i:'12245678901',n:'이전 기관'});openDetail(r)},row);
  const dock=page.locator(full?'.hc-family-action-dock':'#detailActionDock');
  await dock.locator('.care-consult-trigger').waitFor();
  assert.deepEqual(await dock.locator(':scope > *').allTextContents(),full?['전화','상담','길찾기','담기']:['전화','상담','담기']);
  assert.equal(await page.locator('.care-title-route').count(),full?0:1);
  assert.equal(await page.locator('.care-consult-card').count(),1);
  assert.ok(await page.locator(full?'.hc-family-detail .nhis-five-a':'#detailDecision .nhis-five-a').count());
  const route=page.locator(full?'[data-fixed-navigation]':'.care-title-route');
  assert.ok(await route.getAttribute('href'));
  assert.match(await route.getAttribute('data-web-fallback'),/^https:/);
  const card=page.locator('.care-consult-card');
  for(const part of ['strong','div > span']){
   const prompt=card.locator(part);
   assert.ok(await prompt.isVisible());
   assert.match(await prompt.innerText(),/입소|빈자리|비용/);
  }
  const waitForState=async label=>{
   const current=page.locator('.care-consult-card[data-consult-state="'+label+'"]');
   await current.waitFor();
   if(label)assert.ok((await current.locator('strong').innerText()).includes(label));
   else await current.locator(':scope > button[aria-haspopup="dialog"]').waitFor();
  };
  for(const width of [320,390,1280]){
   await page.setViewportSize({width,height:844});
   const controls=page.locator((full?'.hc-family-action-dock':'#detailActionDock')+' > *, .care-consult-card > .care-consult-trigger, .care-title-route');
   const sizes=await controls.evaluateAll(nodes=>nodes.map(el=>[el.textContent,el.clientWidth,el.scrollWidth,el.getBoundingClientRect().height]));
   console.log(full?'전체상세':'상세 팝업',width);
   assert.ok(sizes.every(([,w,s,h])=>w>=s&&h>=44));
   for(const button of [dock.locator('.care-consult-trigger'),page.locator('.care-consult-card > .care-consult-trigger')]){
    await button.click();
    await page.locator('dialog.care-consult-dialog[open]').waitFor();
    assert.match(await page.locator('dialog.care-consult-dialog').innerText(),/테스트 요양원/);
    const q=page.locator('.care-question-options input').first(),msg=page.locator('[name=message]');
    await msg.fill('기존 문의');
    await q.check();
    assert.equal(await msg.inputValue(),'기존 문의\n입소 대기가 얼마나 되나요?');
    await q.uncheck();assert.equal(await msg.inputValue(),'기존 문의');
    await msg.fill('가'.repeat(2000));await q.click();assert.equal(await q.isChecked(),false);
    assert.equal((await msg.inputValue()).length,2000);
    await page.locator('.care-consult-close').click();
   }
  }
  assert.equal(openings.length,6);
  assert.equal(new Set(openings.map(x=>x.id)).size,6);
  assert.ok(openings.every((e,i)=>e.placement===(full?'full':'popup')+(i%2?'-card':'-dock')&&e.province==='경기'));
  if(!full)await page.evaluate(row=>{
   document.querySelector('#list').innerHTML=careResultCardHtml(row,0);
   document.querySelector('#naverMap').insertAdjacentHTML('beforeend',consultationIndicator(row,true));
  },row);
  // No live credentials or production requests. Simulate both owner paths.
  const receipt={requestId:'12345678-1234-1234-1234-123456789012',receiptToken:'A'.repeat(43),expiresAt:Date.now()+60000};
  const item={id:receipt.requestId,institutionId:row.i,institutionType:'facility',institutionName:row.n,inboxStatus:"new",createdAt:1700000000};
  const session=full?{user:{id:'test-owner',kind:'personal',name:'보호자',phone:'01000000000'},csrf:'fixture'}:null;
  const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-headers':'content-type,x-csrf-token'};
  let reads=0;const saved=[];
  await page.route('**/api/**',route=>{
   const req=route.request(),url=new URL(req.url());
   const reply=data=>route.fulfill({headers,json:{data}});
   if(req.method()==='OPTIONS')return reply(null);
   if(url.pathname==='/api/auth/session')return reply(session);
   if(url.pathname==='/api/consultation-requests'){
    assert.deepEqual(req.postDataJSON().attempt,openings.at(-1));
    saved.push(req.postDataJSON());
    return reply({id:req.postDataJSON().requestId});
   }
   if(url.pathname==='/api/consultation-requests/notification')return reply({sendAllowed:false,notificationStatus:'failed'});
   if(url.pathname==='/api/consultation-requests/mine'){
    reads++;
    assert.equal(req.postDataJSON().receipts.length,full?0:1+saved.length);
    return reply([item,{...item,institutionType:'daycare',createdAt:1800000000,inboxStatus:'completed'},
     ...saved.map((b,i)=>({...item,id:b.requestId,institutionId:b.institutionId,createdAt:item.createdAt+i+1,inboxStatus:'new'}))]);
   }
   if(url.pathname==='/api/consultation-requests/mine/detail'){
    assert.equal(req.postDataJSON().requestId,item.id);
    assert.equal(req.postDataJSON().receiptToken,full?undefined:receipt.receiptToken);
    return reply({...item,payload:{topics:[],message:'테스트'}});
   }
   return route.abort();
  });
  await page.evaluate(async ({receipt,session})=>{
   if(session)(await import('./care-member-api.mjs')).acceptSession(session);
   else{
    localStorage.setItem('careConsultationReceipts:v1',JSON.stringify([receipt]));
    dispatchEvent(new StorageEvent('storage',{key:'careConsultationReceipts:v1'}));
   }
  },{receipt,session});
  await waitForState('상담접수');
  const active=dock.locator('.care-consult-trigger');
  assert.equal(await active.textContent(),'상담접수');
  assert.match(await active.getAttribute('aria-label'),/상담접수.*상담기록/);
  for(const width of [320,360,390,1280]){
   await page.setViewportSize({width,height:844});
   assert.ok(await active.evaluate(el=>el.scrollWidth<=el.clientWidth));
  }
  assert.equal(reads,1);
  if(!full){
   assert.equal(await page.locator('#naverMap .care-request-pin:not([hidden])').count(),1);
   for(const view of ['cards','rows','compact']){
    await page.evaluate(v=>document.body.dataset.careListView=v,view);
    assert.match(await page.locator('#list .care-request-link:not([hidden])').getAttribute('href'),/consult=facility%3A12345678901/);
   }
   await page.evaluate(r=>openDetail({...r,i:'12245678901'}),row);
   await waitForState('');
   await dock.locator('.care-consult-trigger').click();
   await page.fill('[name=applicantName]','테스트');
   await page.fill('[name=phone]','01000000000');
   await page.check('[name=consent]');
   await page.check('[name=institutionConsent]');
   await page.click('.care-consult-form [type=submit]');
   await page.click('[data-done]');
   await waitForState('상담접수');
   await page.evaluate(r=>openDetail(r),row);
   await waitForState('상담접수');
   assert.equal(reads,2);
  }else{
   await page.evaluate(async()=>{(await import('./care-member-api.mjs')).acceptSession(null)});
   await waitForState('');
   await page.evaluate(async s=>{(await import('./care-member-api.mjs')).acceptSession(s)},session);
   await waitForState('상담접수');
  }
  await page.locator('.care-request-again').click();
  await page.locator('.care-consult-close').click();
  for(const [status,label] of [['read','상담중'],['in_progress','상담중'],['completed','상담완료']]){
   item.inboxStatus=status;
   const refreshed=page.waitForResponse(r=>r.url().endsWith('/consultation-requests/mine')&&r.request().method()==='POST');
   await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
   await refreshed;
   await waitForState(label);
   assert.equal(await active.textContent(),status==='completed'?'재상담':label);
   if(!full){
    assert.equal(await page.locator('#naverMap .care-request-pin').getAttribute('title'),label);
    assert.ok((await page.locator('#list .care-request-link').innerText()).includes(label));
   }
  }
  assert.equal(await page.locator('.care-consult-card > button').textContent(),'이전 상담기록 보기');
  await active.click();
  await page.locator('.care-consult-close').click();
  assert.equal(await active.textContent(),'재상담');
  await active.click();
  assert.equal(await page.inputValue('[name=message]'),'');
  if(full)await page.waitForFunction(()=>document.querySelector('[name=applicantName]').value==='보호자');
  await page.fill('[name=applicantName]','테스트');
  await page.fill('[name=phone]','01000000000');
  await page.check('[name=consent]');
  await page.check('[name=institutionConsent]');
  await page.click('.care-consult-form [type=submit]');
  await page.click('[data-done]');
  const latest=saved.at(-1);
  assert.notEqual(latest.requestId,item.id);
  assert.notEqual(latest.receiptToken,receipt.receiptToken);
  assert.equal(latest.institutionId,row.i);
  assert.equal(await active.textContent(),'상담접수');
  const reloaded=page.waitForResponse(r=>r.url().endsWith('/consultation-requests/mine')&&r.request().method()==='POST');
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await reloaded;
  await waitForState('상담접수');
  await active.click();
  await page.locator('[data-request-index]').first().waitFor();
  assert.equal(await page.locator('[data-request-index]').count(),2);
  await page.getByText(/기관 상담 완료/).click();
  await page.locator('.cr-request-dialog[open] strong').waitFor();
  assert.equal(await page.locator('.cr-request-dialog strong').first().textContent(),row.n);
  assert.ok(!page.url().includes(receipt.receiptToken));
  assert.deepEqual(errors,[]);
  await page.close();
 }
 const adminPage=await browser.newPage({serviceWorkers:'block',viewport:{width:360,height:800}});
 adminPage.setDefaultTimeout(5000);
 const query=[];
 await adminPage.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin===origin)return route.continue();
  const reply=data=>route.fulfill({headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'},json:{data}});
  if(url.pathname==='/api/auth/session')return reply({user:{id:'tester',kind:'personal',name:'보호자',phone:'01000000000'},isAdmin:true});
  if(url.pathname==='/api/admin/consultation-funnel'){
   query.push(url.search);
   return reply({provinces:['경기'],types:['facility'],end:1700000000,rows:[{placement:'popup-card',opened:10,submitted:4,completed:1}]});
  }
  return route.abort();
 });
 await adminPage.goto(origin+'/care-mypage.html?tab=funnel');
 await adminPage.locator('.funnel-stats').waitFor();
 assert.deepEqual(await adminPage.locator('.funnel-stats strong').allTextContents(),['10','4','1','40.0%','25.0%']);
 await adminPage.selectOption('#mypageFunnel [name=type]','facility');
 await adminPage.locator('.funnel-stats').waitFor();
 assert.match(query.at(-1),/type=facility/);
 await adminPage.evaluate(async()=>{(await import('./care-member-api.mjs')).acceptSession(null)});
 assert.equal(await adminPage.locator('.funnel-stats').count(),0);
 assert.equal(await adminPage.locator('#mypageFunnelTab').isVisible(),false);
 const checks=await adminPage.evaluate(async()=>{
  const {mountQuestions,makeAttempt}=await import('./care-consultation-options.mjs');
  const {LABELS}=await import('./care-workspace.mjs');
  return Object.keys(LABELS).map(type=>{
   const f=document.createElement('form');
   f.innerHTML='<label><textarea name="message" maxlength="2000"></textarea></label>';
   document.body.append(f);mountQuestions(f,type);
   const box=f.querySelector('input');box.click();
   const first=f.elements.message.value;
   f.elements.message.value+=' 수정';
   f.elements.message.dispatchEvent(new Event('input'));
   const attempt=makeAttempt({a:'충청남도 서산시',n:'example'},type,'full-card');
   f.remove();return [first,f.elements.message.value,attempt.province];
  });
 });
 assert.equal(checks.length,9);
 assert.ok(checks.every(([first,value,region])=>first&&value===first+' 수정'&&region==='충남'));
 await adminPage.close();
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1}).finally(()=>server.close());
