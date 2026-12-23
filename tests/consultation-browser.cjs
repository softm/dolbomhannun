// The real care-record.html and scripts are served from the checked-out commit.
// All non-local requests are intercepted: no production writes, tracking, or test personal data.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const dir='/tmp/consultation-screens';
fs.mkdirSync(dir,{recursive:true});
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+decodeURIComponent(u.pathname));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);});
const record={key:'facility:123',type:'facility',institutionId:'123',name:'테스트 요양원',phone:'0212345678',address:'',status:'preparing',visitAt:'',questions:[{id:'q:1',text:'기존 질문',answer:'이전 답변',checked:true}],checklist:[{id:'space',text:'생활공간 확인',checked:false}],notes:'이전 메모',updatedAt:1};
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});try{
 for(const width of [320,390,768,1024,1440]){
  const context=await browser.newContext({viewport:{width,height:844},isMobile:width<=390,hasTouch:width<=390,deviceScaleFactor:1,serviceWorkers:'block'});
  const page=await context.newPage();let remote=[record],revision=1;const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await context.addInitScript(r=>{if(!sessionStorage.getItem('careMemberRecords:v1'))sessionStorage.setItem('careMemberRecords:v1',JSON.stringify([r]));},record);
  await context.route('**/*',async route=>{const req=route.request(),u=new URL(req.url());if(u.origin===origin)return route.continue();if(u.hostname==='127.0.0.1'&&u.port==='8788'){
   const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-headers':req.headers()['access-control-request-headers']||'content-type,x-care-guest,if-match','access-control-allow-methods':'GET,PUT,POST,OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   if(u.pathname==='/api/auth/session')return route.fulfill({json:{data:null},headers});
   if(u.pathname==='/api/guest/records'){if(req.method()==='PUT'){remote=req.postDataJSON().records;revision++;}return route.fulfill({json:{data:{records:remote,revision}},headers});}
   return route.fulfill({json:{data:null},headers});
  }return route.abort();});
  try{
   await page.goto(origin+'/care-record.html?key=facility%3A123');
   await page.locator('#rd-tab-0').waitFor({state:'visible'});
   await page.waitForTimeout(700); // allow the mock guest load/render to settle
   await page.locator('[data-question="fees"] [data-answer]').fill('월 33만원');
   await page.locator('[data-question="fees"] [data-detail="amount"]').fill('330000');
   await page.locator('[data-question="fees"] [data-detail="unit"]').selectOption('month');
   assert.match(await page.locator('[data-call-progress]').innerText(),/1\/8/);
   await page.locator('#recordSave').click();
   assert.equal(await page.locator('#rd-tab-1').getAttribute('aria-selected'),'true');
   assert.match(await page.locator('#rd-panel-1').innerText(),/월 33만원/);
   assert.ok(await page.evaluate(()=>scrollY<=2),'history starts at top');
   assert.ok((await page.locator('.rd-progress').boundingBox()).height<100,'compact progress');
   await page.locator('[data-correct]').click();
   await page.locator('[data-question="fees"] [data-answer]').fill('월 35만원');
   await page.locator('[data-question="fees"] [data-detail="amount"]').fill('350000');
   await page.locator('#recordSave').click();
   assert.match(await page.locator('#rd-panel-1').innerText(),/정정 전/);
   await page.screenshot({path:dir+'/'+width+'-history.png'});
   await page.locator('#rd-tab-2').click();
   await page.locator('[data-visit-state]').selectOption('completed');
   await page.locator('[data-completed]').fill('2026-01-01');
   await page.locator('[data-rating="space"] select').selectOption('good');
   await page.locator('#recordSave').click();
   const result=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('careMemberRecords:v1'))[0]);
   assert.equal(result.callHistory.length,2);
   assert.equal(result.visitDetail.items.space.rating,'good');
   assert.equal(result.questions[0].answer,'이전 답변');
   assert.equal(await page.locator('dialog[open]').count(),0);
   const compare=await page.evaluate(async()=>{const {privateConsultationComparison}=await import('/care-consultation-comparison.mjs');return privateConsultationComparison('facility',[{i:'123',n:'기관'}]);});
   assert.match(compare,/월 35만원/);assert.match(compare,/350,000원/);assert.doesNotMatch(compare,/월 33만원/);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow at '+width);
   await page.screenshot({path:dir+'/'+width+'-visit.png'});
   await page.locator('#rd-tab-0').click();
   await page.screenshot({path:dir+'/'+width+'-call.png'});
   await page.getByText('가족 공유·인쇄·기록 관리',{exact:true}).click();
   await page.locator('#shareRecord').click();
   await page.locator('dialog[open]').waitFor({state:'visible'});
   for(const name of ['includeAnswers','includeUseCheck','includeVisitEvaluation','includeNotes'])assert.equal(await page.locator('dialog [name="'+name+'"]').isChecked(),false);
   await page.screenshot({path:dir+'/'+width+'-share.png'});
   await require('./family-publication-browser.cjs')(page,origin,width,dir);
   await page.locator('dialog [data-close]').click();
   assert.deepEqual(errors,[]);
   if([390,1440].includes(width))await require('./match-results-browser.cjs')(page,origin,width,dir);
   console.log('PASS',width,'px: consultation, correction, visit, comparison, share defaults');
  }catch(e){await page.screenshot({path:dir+'/'+width+'-failure.png'}).catch(()=>{});throw e;}
  finally{await context.close();}
 }
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
