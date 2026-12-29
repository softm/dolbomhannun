const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..'), origin='http://localhost:8787';
(async()=>{
 const browser=await chromium.launch();
 try {
  for(const width of [320,390,740,1360]){
   const page=await browser.newPage({viewport:{width,height:900},javaScriptEnabled:false,serviceWorkers:'block'});
   await page.route('**/*',route=>{
    const url=new URL(route.request().url()), file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
    if(url.origin!==origin||!file.startsWith(root+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return route.abort();
    return route.fulfill({path:file});
   });
   await page.goto(origin+'/daycare-map.html');
   await page.locator('a[href="regions/gyeonggi-daycare.html"]').click();
   await page.locator('a[href="gyeonggi-%EC%9A%A9%EC%9D%B8%EC%8B%9C-%EA%B8%B0%ED%9D%A5%EA%B5%AC-daycare.html"]').click();
   assert.equal(await page.locator('.institution-card').count(),41);
   const card=page.locator('[data-institution-id="24146001045"]');
   assert.equal(await card.locator('[data-field="na"]').textContent(),'2명');
   assert.equal(await card.locator('[data-field="rn"]').textContent(),'미확인');
   assert.match(await page.locator('[data-summary="sourceDate"]').textContent(),/2026.09.30/);
   const link=await card.locator('h3 a').getAttribute('href'),url=new URL(link,await page.url());
   assert.equal(url.searchParams.get('p'),'경기도');
   assert.equal(url.searchParams.get('c'),'용인시 기흥구');
   assert.equal(url.searchParams.get('type'),'daycare');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow at '+width);
   await page.locator('.regional-back').click();
   assert.equal(new URL(page.url()).pathname,'/regions/gyeonggi-daycare.html');
   await page.close();
   console.log('Static region navigation and updated facts:',width);
  }
 } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
