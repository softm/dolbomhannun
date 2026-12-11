import {createRequire} from 'node:module';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=process.cwd();
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH}:{})});
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.woff2':'font/woff2'};
try{for(const width of [390,1440]){
const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
await context.addInitScript(()=>{localStorage.setItem('hannunPwaGuideSeen:v1','1');localStorage.setItem('hannun-pwa-install-dismissed','1');});
const page=await context.newPage();const errors=[],dataRequests=[];page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(r.url().includes('/homecare-nationwide-care-services-map/data/'))dataRequests.push(r.url());});
await page.route('https://dolbomhannun.kr/**',async route=>{
 const url=new URL(route.request().url());if(url.pathname.startsWith('/data/'))return route.continue();
 const file=path.join(root,decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
 try{if(!(await stat(file)).isFile())return route.continue();await route.fulfill({body:await readFile(file),contentType:mime[path.extname(file)]||'application/octet-stream'});}catch{return route.continue();}
});
await page.goto('https://dolbomhannun.kr/index.html?type=daycare&mode=list&p='+encodeURIComponent('서울특별시')+'&c='+encodeURIComponent('강남구'));
await page.locator('#list .row').first().waitFor({timeout:60000});
assert.ok(dataRequests.some(x=>x.includes('daycare.json.gz')));assert.equal(errors.length,0,errors.join('\n'));
const count=await page.locator('#list .row').count();await page.screenshot({path:`/private/tmp/dolbom-split-${width}.png`});
await page.locator('#list .care-result-heading').first().click();await page.waitForURL('**/care-facility.html**');await page.locator('.hc-family-identity').waitFor({timeout:40000});
assert.ok(dataRequests.some(x=>x.includes('/nhis/')));assert.equal(errors.length,0,errors.join('\n'));
console.log(JSON.stringify({width,listRows:count,externalDataRequests:dataRequests.length,detail:true,errors}));await context.close();
}}finally{await browser.close();}
