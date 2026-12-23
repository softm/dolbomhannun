const assert=require('node:assert/strict');
const fs=require('node:fs');
const dir='/tmp/consultation-screens';
fs.mkdirSync(dir,{recursive:true});
module.exports=async(browser,origin)=>{
 const context=await browser.newContext({serviceWorkers:'block',hasTouch:true});
 const page=await context.newPage(),errors=[];
 page.setDefaultTimeout(6000);
 page.on('pageerror',error=>errors.push(error.message));
 await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 const frame=page.frameLocator('#careMatchDialog iframe');
 const press=id=>frame.locator('#guardianEntry [data-go="'+id+'"]').click();
 const shot=async name=>{
  const box=await frame.locator('#guardianEntry').evaluate(root=>{
   const rect=root.getBoundingClientRect();
   const clipped=[...root.querySelectorAll('button')].filter(b=>b.offsetWidth&&(b.scrollWidth>b.clientWidth+2||b.getBoundingClientRect().right>innerWidth+1));
   return [rect.right<=innerWidth+1,clipped.map(b=>b.innerText)];
  });
  assert.deepEqual(box,[true,[]],name+' overflow '+JSON.stringify(box));
  await page.screenshot({path:dir+'/'+name+'.png'});
 };
 try{
 for(const [width,height] of [[360,800],[390,844],[430,932],[1024,768],[1280,720],[1680,899]]){
  await page.setViewportSize({width,height});
  await page.goto(origin+'/index.html?mode=list&type=daycare&match=1&entry=needs');
  const answer=t=>frame.locator('[data-answer="'+t+'"]');
  await answer('실내 부축').waitFor();
  await answer('실내 부축').click();
  await answer('길 찾기 어려움').click();
  await answer('없음').click();
  assert.equal(await answer('길 찾기 어려움').getAttribute('aria-pressed'),'false');
  assert.doesNotMatch(await frame.locator('#guardianEntry aside').innerText(),/길 찾기 어려움/);
  await frame.locator('h2[tabindex="-1"]').first().evaluate(el=>el.scrollIntoView({block:'start'}));
  await shot(width+'-03');
  if(width<=430){
   assert.ok(await frame.locator(".ge-next").evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1));
   await frame.locator(".ge-toggle").click();
   assert.match(await frame.locator("#geDetails").innerText(),/실내 부축/);
   await frame.locator(".ge-toggle").click();
  }
  await press('types');
  await shot(width+'-04P');
  await press('home-care');
  await shot(width+'-05');
  assert.equal(await answer('송영 필수').count(),0);
  await page.evaluate(()=>history.back());
  await frame.locator('.ge-grid').waitFor();
  await press('back');
  await answer('실내 부축').waitFor();
  if(width<=430){
   await page.setViewportSize({width:height,height:width});
   await shot(width+'-landscape');
   await page.setViewportSize({width,height});
   await frame.locator('html').evaluate(el=>el.style.fontSize='125%');
   await shot(width+'-zoom');
  }
  assert.equal(await answer('실내 부축').getAttribute('aria-pressed'),'true');
  await press('types');await press('guide');
  await shot(width+'-06');
  await press('family');
  await shot(width+'-07');
  await press('recommend');
  await shot(width+'-08');
  await frame.locator('[data-go=types]').first().focus();
  await page.keyboard.press('Escape');
  await page.locator('#careMatchDialog').waitFor({state:'hidden'});
  await page.waitForFunction(()=>!new URL(location.href).searchParams.has("match"));
  assert.equal(new URL(page.url()).search,'?mode=list&type=daycare');
  assert.deepEqual(errors,[]);
  console.log('PASS',width,height,'needs, back, rotation/zoom on mobile, guide, escape');
 }
 }finally{await context.close();}
};
