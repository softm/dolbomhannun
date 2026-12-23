const assert=require('node:assert/strict');
module.exports=async function verifyMatching(page,origin,width,dir){
 const ids=['12345678901','12345678902'];
 const rows=ids.map((i,k)=>({i,n:'테스트 기관 '+(k+1),p:'테스트지역',c:'가상구',a:'가상구 테스트동',g:'A',ey:'2025',z:30}));
 const requests=[];
 const at=Math.floor(Date.now()/1000)-1000;
 const fact=value=>({value,confirmedAt:at,expiresAt:at+604800,source:'institution'});
 await page.route('**/api/public/service-facts*',route=>{
  const query=new URL(route.request().url()).searchParams.get('ids');
  if(query)requests.push(query.split(','));
  return route.fulfill({headers:{'access-control-allow-origin':'*'},json:{data:[{institutionId:ids[0],pilot:true,recent:false,facts:{
   schedule:fact({days:[{day:6,start:'09:00',end:'16:00'}]}),
   availability:fact({days:[{day:6,state:'waiting',count:null}]}),
   shuttle:fact({areas:'차량 보유',conditions:'승하차 별도 협의'})
  }}]}});
 });
 let sent=0;
 await page.route('**/api/consultation-requests*',route=>{if(route.request().method()==='POST')sent++;return route.abort();});
 await page.route('**/data/care/manifest.json',route=>route.fulfill({headers:{'access-control-allow-origin':'*'},json:{'home-care':{file:'home-care.json.gz',revision:'mock',count:2},daycare:{file:'daycare.json.gz',revision:'mock',count:2,sourceDate:'2026-06-01'}}}));
 await page.route('**/data/care/home-care.json.gz*',route=>route.fulfill({headers:{'access-control-allow-origin':'*'},json:rows}));
 await page.route('**/data/care/daycare.json.gz*',route=>route.fulfill({headers:{'access-control-allow-origin':'*'},json:rows}));
 await page.goto(origin+'/care-analysis.html?type=daycare&entry=needs');
 page.setDefaultTimeout(6500);
 await page.locator('[data-answer="승하차 도움"]').waitFor();
 const setup=()=>page.evaluate(ids=>{
  sessionStorage.setItem('careConsultation:v1:daycare',JSON.stringify({[ids[0]]:[0]}));
  window.naver={maps:{Service:{geocode(){}}}};
  ids.forEach((id,i)=>localStorage.setItem('careCoord:'+id,JSON.stringify({lat:37.48+i*.001,lng:126.85})));
  window.CareAdvancedSearch={...CareAdvancedSearch,loadIndex:async()=>({sourceDate:'2026-06-01'}),createMatcher:()=>({hasFeature:row=>row.i===ids[0]})};
 },ids);
 await setup();
 for(const label of ['승하차 도움','화장실 동행','기억력'])await page.locator('[data-answer="'+label+'"]').click();
 for(const id of ['types','daycare'])await page.locator('[data-go='+id+']').click();
 await page.locator('[data-answer="토요일"]').click();
 await page.locator('[data-go=search]').click();
 await page.locator('#analysisProvince').selectOption('테스트지역');
 await page.locator('#analysisRun').click();
 const card=page.locator('[data-match-card="'+ids[0]+'"]');
 await card.getByText(/09:00/).first().waitFor();
 assert.match(await card.innerText(),/대기/);
 assert.match(await card.innerText(),/승하차 도움/);
 assert.match(await card.innerText(),/공개 목록 확인/);
 assert.equal(await page.locator('[data-match-card]').count(),2);
 assert.ok(requests.some(ids=>ids.length===2));
 await card.locator('[data-match-request]').click();
 const dialog=page.locator('.care-consult-dialog');
 const message=dialog.locator('[name=message]');
 assert.equal(await message.inputValue(),'');
 await dialog.locator('fieldset').filter({hasText:'기관에 물어볼 질문 선택'}).locator('input').first().check();
 await dialog.getByText('선택한 질문을 문의 내용에 추가',{exact:true}).click();
 assert.ok((await message.inputValue()).endsWith('?'));
 assert.equal(await dialog.locator('[name=elderInfo]').inputValue(),'');
 await dialog.locator('.care-consult-close').click();
 await page.locator('[data-analysis-compare-nearest]').click();
 await page.locator('#analysisCompareTray [data-analysis-go=compare]').click();
 const table=page.locator('[data-match-table]');
 const cell=table.locator('[data-match-topic="shuttle.boarding"]').first();
 assert.equal(await cell.innerText(),'미확인');
 await cell.click();
 const frame=page.frameLocator('.gm-record iframe[title$="질문 및 답변"]');
 await frame.locator('#rd-tab-0').waitFor();
 if(width>=1024){
  assert.equal(await page.locator('.gm-panes.wide iframe:visible').count(),2);
 }else{
  const toggle=page.locator('.gm-record header').getByRole('button',{name:'기관 상세'});
  await toggle.click();
  assert.equal(await page.locator('.gm-panes iframe[title$="기관 상세"]').isVisible(),true);
  await page.locator('.gm-record header').getByRole('button',{name:'질문으로 돌아가기'}).click();
 }
 assert.equal(await frame.locator('[data-question]').first().getAttribute('data-question'),'shuttle.boarding');
 assert.equal(await frame.locator('[data-question]').count(),19);
 await frame.locator('[data-question="shuttle.boarding"] [data-outcome][value=conditional]+span').click();
 await frame.locator('[data-question="shuttle.boarding"] [data-answer]').fill('현관에서 협의');
 await frame.locator('[data-question="support.toilet"] [data-outcome][value=possible]+span').click();
 await frame.locator('#recordSave').click();
 await frame.locator('#rd-tab-1[aria-selected=true]').waitFor();
 await page.locator('.gm-record header').getByRole('button',{name:'닫기',exact:true}).click();
 await table.getByText('조건부',{exact:true}).first().waitFor();
 assert.equal(await table.locator('[data-match-topic="support.toilet"]').first().innerText(),'가능');
 assert.equal(await table.locator('[data-match-topic="support.toilet"]').last().innerText(),'미확인');
 assert.match(await table.innerText(),/보호자 통화/);
 const saved=await page.evaluate(id=>JSON.parse(sessionStorage.getItem('careMemberRecords:v1')).find(r=>r.key==='daycare:'+id),ids[0]);
 assert.ok(saved.questions[0].checked,'legacy question checked state');
 assert.equal(saved.callHistory[0].answers['shuttle.boarding'].answer,'현관에서 협의');
 assert.equal(saved.callHistory[0].answers['support.toilet'].outcome,'possible');
 assert.equal(sent,0);
 await page.screenshot({path:dir+'/'+width+'-matching.png'});
 await page.locator("#analysisComparisonDialog [data-analysis-family-share]").first().click();
 const family=page.locator("dialog.family-safe[open]");
 await family.locator("[name=includeAnswers]").check();
 await family.locator('[value="shuttle.boarding"]').check();
 await family.locator("[type=submit]").click();
 assert.match(await family.locator("[data-output]").innerText(),/가족 상담 · 조건부/);
 assert.doesNotMatch(await family.locator("[data-output]").innerText(),/현관에서 협의/);
 await family.locator("[data-close]").click();
 assert.equal(await cell.innerText(),"조건부");
 assert.equal(sent,0);
 await page.emulateMedia({reducedMotion:'reduce'});
 for(const type of ['daycare','home-care']){
  await page.goto(origin+'/care-analysis.html?type=daycare'+(type==='daycare'?'':'&entry=needs'));
  await page.locator('[data-go=types]').waitFor();
  await setup();
  if(type==='home-care'){
   for(const id of ['types','daycare'])await page.locator('[data-go='+id+']').click();
   await page.locator('[data-answer="송영 필수"]').click();
   await page.locator('[data-go=types]').click();
   await page.locator('[data-go=home-care]').click();
   await page.locator('[data-answer="담당자 배정"]').click();
  }
  await page.locator('#guardianEntry [data-go=search]').click();
  assert.doesNotMatch(await page.locator('#guardianReview').innerText(),/송영 필수/);
  await page.locator('#analysisProvince').selectOption('테스트지역');
  await page.locator('#analysisRun').click();
  await card.waitFor();
  const placement=await page.evaluate(()=>[document.querySelector('#analysisResults').getBoundingClientRect().top,document.querySelector('.hc-header')?.getBoundingClientRect().bottom||0]);
  assert.ok(placement[0]>=placement[1]-1,'results behind header '+placement);
  if(type==='home-care'){
   assert.match(await card.innerText(),/담당자 배정/);
   assert.doesNotMatch(await card.innerText(),/승하차|송영 필수/);
  }
  await page.screenshot({path:dir+'/'+width+(type==='daycare'?'-10D':'-10V')+'.png'});
 }
 console.log('PASS',width,'px: matching evidence, comparison, private answers and history');
};
