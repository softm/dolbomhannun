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
  assert.match(active[0],/^hannun-pwa-shell-20261224-guardian9-brand1-/);
  // Exercise the install helper while online as well as actual offline navigation.
  await page.evaluate(async name=>{
   navigator.serviceWorker.controller.postMessage({type:'PRECACHE_URLS',urls:[
    '/care-analysis.html?type=daycare&embedded=1&entry=needs','/care-record.html?key=test',
    '/guardian-entry.css?v=probe'
   ].map(path=>new URL(path,location.href).href)});
   const cache=await caches.open(name);
   for(let i=0;i<100;i++){
    if(await cache.match('/guardian-entry.css?v=probe'))return;
    await new Promise(resolve=>setTimeout(resolve,40));
   }
   throw Error('missing static probe');
  },active[0]);
  await context.setOffline(true);
  await page.goto(origin+'/index.html?match=1&type=daycare&entry=needs',{waitUntil:'domcontentloaded'});
  const frame=page.frameLocator('#careMatchDialog iframe');
  await frame.locator('[data-answer="실내 부축"]').click();
  for(const id of ['types','daycare'])await frame.locator('[data-go='+id+']').click();
  await frame.locator('[data-go=search]').click();
  assert.match(await frame.locator('#guardianReview').innerText(),/실내 부축/);
  const keys=await page.evaluate(async()=>Promise.all((await caches.keys()).map(async name=>(await (await caches.open(name)).keys()).map(req=>req.url))));
  const unexpected=keys.flat().map(key=>new URL(key)).filter(url=>
   /\/(api|data)\//.test(url.pathname)||url.hash||[...url.searchParams.keys()].some(k=>k!=='v'));
  assert.deepEqual(unexpected.map(url=>[url.pathname,[...url.searchParams.keys()]]),[]);
  console.log('PASS offline PWA, replaced old cache, no private keys',active[0]);
 }finally{await context.close();}
};
