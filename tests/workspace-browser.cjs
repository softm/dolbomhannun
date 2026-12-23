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
 const filename=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 if(!filename.startsWith(root+path.sep)||!fs.existsSync(filename)||!fs.statSync(filename).isFile()){res.writeHead(404).end();return;}
 res.writeHead(200,{'Content-Type':mime[path.extname(filename)]||'application/octet-stream'});fs.createReadStream(filename).pipe(res);
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
 try{await Promise.all([466,1440].map(async width=>{
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
  let remote=structuredClone(saved),revision=1,requests=[],conflicts=0;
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
    if(u.pathname==='/api/me/care-recipient')return route.fulfill({json:{data:{guardian:{userId:'test-member'},profile:null}},headers});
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
   await address.waitFor({state:'visible',timeout:20000});
   await page.waitForFunction(()=>document.querySelector('#hcCommonAccountSlot'));
   await page.waitForTimeout(1300);
   assert.deepEqual(requests,[{method:'GET',frame:'top'}],'initial load');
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
   assert.deepEqual(errors,[]);
   console.log('PASS',width,'px',JSON.stringify(requests));
  }finally{await context.close();}
 }));}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
