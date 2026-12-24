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
  assert.match(await page.locator('.care-consult-card').innerText(),/입소가 가능할까요/);
  for(const width of [320,390,1280]){
   await page.setViewportSize({width,height:844});
   const controls=page.locator((full?'.hc-family-action-dock':'#detailActionDock')+' > *, .care-consult-card button, .care-title-route');
   const sizes=await controls.evaluateAll(nodes=>nodes.map(el=>[el.textContent,el.clientWidth,el.scrollWidth,el.getBoundingClientRect().height]));
   console.log(full?'전체상세':'상세 팝업',width);
   assert.ok(sizes.every(([,w,s,h])=>w>=s&&h>=44));
   for(const button of [dock.locator('.care-consult-trigger'),page.locator('.care-consult-card button')]){
    await button.click();
    await page.locator('dialog.care-consult-dialog[open]').waitFor();
    assert.match(await page.locator('dialog.care-consult-dialog').innerText(),/테스트 요양원/);
    await page.locator('.care-consult-close').click();
   }
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1}).finally(()=>server.close());
