const assert=require('node:assert/strict');
module.exports=async(page,origin,width,dir)=>{
 const dialog=page.locator('dialog[open]');
 const posts=[];
 const context=page.context();
 const data={institutionId:'12345678901',institutionName:'검증 기관',supportVersion:1,pilot:{enabled:true},audit:[],
 items:Object.fromEntries(['schedule','availability','shuttle','fees','support'].map(key=>[key,{revision:1}]))};
 const changes=[];
 await context.route(/\/api\/(activity\/shares|shared|institutions\/12345678901\/service-facts)$/,async route=>{
  const req=route.request(),headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-headers':req.headers()['access-control-request-headers']||'content-type','access-control-allow-methods':'GET,PUT,POST,OPTIONS'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  let result=data;
  if(req.url().endsWith('/shares')){
   posts.push(req.postDataJSON());result={id:'test',url:origin+'/care-share.html#sample'};
  }else if(req.url().endsWith('/shared')){
   if(req.postDataJSON().token==='old')return route.fulfill({headers,json:{data:{title:'기존 가족 공유',expiresAt:Date.now()/1000+60,records:[{type:'facility',institutionId:'123',name:'기존 기관',status:'preparing',questions:[],checklist:[]}]}}});
   result=await page.evaluate(async body=>(await import('/care-family-projection.mjs')).familyProjection(body),posts[0]);
   result.expiresAt=Date.now()/1000+600;
  }else if(req.method()==='PUT'){
   const body=req.postDataJSON();changes.push(body);
   if(body.action==='draft')for(const item of body.items)data.items[item.key]={revision:2,draft:item};
  }
  return route.fulfill({headers,json:{data:result}});
 });
 await dialog.locator('[name=includeAnswers]').check();
 await dialog.locator('[name=choice-0]').first().check({timeout:3000});
 await dialog.locator('[name=includeNotes]').check();
 await dialog.locator('[type=submit]').click();
 await dialog.locator('[data-output] h3').waitFor({timeout:3000});
 assert.equal(posts.length,0);
 assert.doesNotMatch(await dialog.locator('[data-output]').innerText(),/35만원|이전 답변|이전 메모|0212345678/);
 await dialog.locator('[data-edit]').click();
 await dialog.locator('[type=submit]').click();
 await page.screenshot({path:dir+'/'+width+'-preview.png'});
 await dialog.locator('[type=submit]').click();
 await dialog.locator('#copyShare').waitFor({timeout:4000});
 assert.equal(posts.length,1);
 assert.equal(posts[0].records[0].results.length,1);
 assert.doesNotMatch(JSON.stringify(posts),/35만원|이전 답변|이전 메모|0212345678|visitEvaluation|answer"|details"/);
 const receiver=await context.newPage();
 await receiver.goto(origin+'/care-share.html#sample');
 await receiver.locator('[data-snapshot] h3').waitFor({timeout:4000});
 assert.equal(await receiver.locator('[data-snapshot]').innerText(),await dialog.locator('[data-output]').innerText());
 assert.equal(await receiver.locator('.hc-nav,form,[contenteditable]').count(),0);
 await receiver.screenshot({path:dir+'/'+width+'-recipient.png'});
 const now=Math.floor(Date.now()/1000);
 let fetches=0;
 await receiver.route('**/api/public/service-facts?*',route=>{
  fetches++;
  return route.fulfill({json:{data:[{institutionId:'12345678901',pilot:true,facts:{support:{
   source:'institution',confirmedAt:now,expiresAt:now+604800,value:{capabilities:{'support.toilet':{state:'conditional',condition:'오전만'}}}
  }}}]}});
 });
 await receiver.evaluate(async()=>{
  const rows=['12345678901','12345678902'].map((institutionId,i)=>({institutionId,type:'daycare',name:'기관 '+(i+1)}));
  rows[0].results=[{id:'support.toilet',outcome:'possible',date:'2026-12-24'}];
  (await import('/care-family-ui.mjs')).renderFamily(document.querySelector('[data-snapshot]'),{records:rows},()=> '');
 });
 await receiver.getByText(/오전만/).first().waitFor({timeout:3500});
 assert.equal(fetches,1);
 assert.doesNotMatch(await receiver.locator('[data-cell="0-mobility.escort"]').innerText(),/화장실|오전만/);
 assert.match(await receiver.locator('[data-cell="0-support.toilet"]').innerText(),/조건부/);
 assert.match(await receiver.locator('[data-cell="1-support.toilet"]').innerText(),/미확인/);
 assert.match(await receiver.locator('[data-support-table]').innerText(),/가족 상담 · 가능/);
 assert.ok(await receiver.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await receiver.screenshot({path:dir+'/'+width+'-family-table.png'});
 await receiver.evaluate(async()=>{
  const host=document.createElement('div');document.body.replaceChildren(host);
  await (await import('/care-service-facts-editor.mjs')).mountFactsEditor(host,'12345678901');
 });
 const cap=receiver.locator('[data-cap="support.toilet"]');
 await cap.selectOption('conditional',{timeout:4000});
 await receiver.locator('[value=draft]').click();
 assert.match(await receiver.locator('[role=status]').first().innerText(),/조건부/);
 assert.equal(changes.length,0);
 await receiver.locator('[name="support.toilet-condition"]').fill('오전');
 await receiver.screenshot({path:dir+'/'+width+'-support.png'});
 await receiver.locator('[value=draft]').click();
 await receiver.getByText(/초안을 저장했습니다/).waitFor({timeout:3000});
 assert.equal(changes[0].items.find(x=>x.key==='support').value.capabilities['support.toilet'].condition,'오전');
 await receiver.locator('[data-confirm-key=support]').check();
 receiver.once('dialog',d=>d.accept());
 await receiver.locator('[data-publish]').click();
 await receiver.getByText(/선택한 항목만 확인일/).waitFor({timeout:3000});
 assert.deepEqual(changes[1].items,[{key:'support',revision:2}]);
 await receiver.goto(origin+'/care-share.html?old=1#old');
 await receiver.locator('#familyPublicComparison').waitFor({state:'attached',timeout:3000});
 assert.match(await receiver.locator('#hcContent').innerText(),/기존 기관/);
 await receiver.close();
 console.log('PASS',width,'px: family preview, request, read-only recipient and institution support');
};
