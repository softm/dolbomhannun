const assert=require('node:assert/strict');
module.exports=async(browser,origin)=>{
 const context=await browser.newContext({viewport:{width:390,height:844}});
 try{
  const page=await context.newPage();
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  page.setDefaultTimeout(9000);
  await page.goto(origin+'/member-shell.js');
  const active=await page.evaluate(async()=>{
   const cache=await caches.open('hannun-pwa-shell-old-guardian');
   await cache.put('/guardian-entry.mjs',new Response('stale'));
   await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});
   await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('install timeout')),12000))]);
   if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener("controllerchange",resolve,{once:true}));
   return (await caches.keys()).filter(key=>key.startsWith('hannun-pwa-shell-'));
  });
  assert.equal(active.length,1);
  assert.match(active[0],/^hannun-pwa-shell-20261224-guardian5-/);
  await context.setOffline(true);
  await page.goto(origin+'/index.html?match=1&type=daycare&entry=needs',{waitUntil:'domcontentloaded'});
  const frame=page.frameLocator('#careMatchDialog iframe');
  await frame.locator('[data-answer="실내 부축"]').click();
  await frame.locator('[data-go=search]').click();
  assert.match(await frame.locator('#guardianReview').innerText(),/실내 부축/);
  const keys=await page.evaluate(async()=>Promise.all((await caches.keys()).map(async name=>(await (await caches.open(name)).keys()).map(req=>req.url))));
  assert.doesNotMatch(keys.flat().join('\n'),/\/api\/|entry=needs|match=1|\/data\//);
  console.log('PASS offline PWA, replaced old cache, no private keys',active[0]);
 }finally{await context.close();}
};
