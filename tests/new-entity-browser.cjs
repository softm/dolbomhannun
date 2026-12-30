// Deterministic degradation and isolation test. All requests are handled inside Playwright.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
const root=path.resolve(__dirname,'..')
const origin='http://localhost:3001'
const rows=Array.from({length:24},(_,i)=>({i:String(30000000000+i),t:'B03',n:'주야간보호센터 '+i,
  p:'경기도',c:'광명시',a:'광명시 예시로 '+i,g:'A',ey:2023,z:25,es:99-i}))
const manifest={daycare:{count:rows.length,revision:1,sourceDate:'2026-12-29',file:'daycare.json'}}
async function check(browser,width){
  const page=await browser.newPage({viewport:{width,height:820},serviceWorkers:'block'})
  const errors=[],requests=[],writes=[]
  let indexCalls=0
  const day='2026-11-01'
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(6000)
  await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url()),name=url.pathname
    if(req.method()!=='GET')writes.push(name)
    if(url.origin===origin){
      const file=path.resolve(root,'.'+(name==='/new/'?name+'index.html':name))
      assert(file.startsWith(root+path.sep))
      return route.fulfill({path:file,...(file.endsWith('.mjs')?{contentType:'text/javascript'}:{})})
    }
    const json=value=>route.fulfill({json:value,headers:{'access-control-allow-origin':'*'}})
    if(name==='/api/auth/session')return route.fulfill({status:401,json:{},headers:{
      'access-control-allow-origin':origin,'access-control-allow-credentials':'true'}})
    if(name.endsWith('/care/manifest.json')||name.endsWith('/care-photos/manifest.json'))return json(manifest)
    if(name.endsWith('/care/daycare.json'))return json(rows)
    if(name.endsWith('/care-photos/daycare.json'))return json(Object.fromEntries(rows.map(r=>[r.i,{}])))
    if(name.endsWith('/nhis/manifest.json'))return json({detailIds:rows.map(r=>r.i)})
    if(name.includes('/nhis/evaluation-history/'))return json({institutions:{}})
    if(name.endsWith('/nhis/vacancy-index.json.gz')){
      indexCalls++
      return json({schemaVersion:1,vacant:{[rows[0].i+':B03']:25,[rows[1].i+':B03']:2},occupancy:{
        [rows[0].i+':B03']:[0,day],[rows[1].i+':B03']:[23,day],[rows[16].i+':B03']:[25,'2026-10-31']
      }})
    }
    if(name.includes('/nhis/photos/'))return json({id:path.basename(name,'.json'),photos:[]})
    if(name.includes('/nhis/details/')){
      const id=path.basename(name,'.json.gz')
      requests.push(id)
      const female=id===rows[0].i?0:id===rows[2].i?null:23
      const sections={general:{phone:'02-000-0000'},capacity:{current:{male:0,female}},facilities:{bathRooms:0}}
      return json({institutionId:id,serviceDetails:{B03:{serviceCode:'B03',collectedAt:'2026-11-01T03:00:00Z',sections}}})
    }
    return route.abort()
  })
  await page.addInitScript(()=>localStorage.setItem('careCompare:v1:daycare','["keep"]'))
  await page.goto(origin+'/new/')
  const cards=page.locator('.he-card')
  await cards.first().waitFor()
  await page.waitForFunction(()=>document.querySelector('#mapStatus').textContent.includes('목록 검색'))
  assert.equal(await cards.count(),20)
  await page.click('#more')
  assert.equal(await cards.count(),24)
  await page.waitForFunction(()=>document.querySelector('.he-card').innerText.includes('2026.11.01'))
  const counts=['0명','23명','미확인']
  for(const [i,value] of counts.entries()){
    const card=cards.nth(i)
    assert.equal(await card.locator('.he-value').last().innerText(),value)
    assert.equal((await card.innerText()).includes('2026.11.01 수집'),i!==2)
    await card.locator('.he-plus').click()
  }
  if(process.env.CARE_PREVIEW_SHOTS)await page.screenshot({path:process.env.CARE_PREVIEW_SHOTS+'-list-'+width+'.png'})
  const compare=async()=>{
    await page.click('#compared')
    await page.locator('#savedList tr').first().waitFor()
    const cells=name=>page.locator('#savedList tr').evaluateAll((rows,name)=>{
      const row=rows.find(r=>r.cells[0]?.textContent===name)
      return row&&[...row.cells].slice(1).map(c=>c.textContent)
    },name)
    assert.deepEqual(await cells('현원'),counts)
    assert.deepEqual(await cells('현원 수집일'),[day,day,'미확인'])
    if(process.env.CARE_PREVIEW_SHOTS)await page.screenshot({path:process.env.CARE_PREVIEW_SHOTS+'-compare-'+width+'.png'})
    await page.keyboard.press('Escape')
  }
  await compare()
  assert.equal(indexCalls,1)
  for(let i=0;i<3;i++)await cards.nth(i).locator('.he-plus').click()
  assert.deepEqual(requests,[])
  const chosen=cards.nth(16)
  assert.equal(await chosen.locator('.he-value').last().innerText(),'25명')
  await chosen.locator('.he-open').click()
  const scroll=await page.locator('#results').evaluate(n=>n.scrollTop)
  assert(scroll>0)
  await page.waitForFunction(()=>document.querySelector('.he-identity').innerText.includes('23명'))
  assert.deepEqual(await chosen.locator('.he-value').allTextContents(),['A등급','25명','23명'])
  assert.deepEqual(requests,[rows[16].i])
  assert.equal(await page.locator('[data-section=photos]').count(),0)
  await page.click('[data-section=facility]')
  await page.locator('.he-compact').waitFor()
  assert(await page.evaluate(()=>[...document.querySelectorAll('.he-tabs,.he-actions,.he-card')].every(n=>n.clientWidth+1>=n.scrollWidth)&&document.documentElement.scrollWidth<=innerWidth))
  await page.click('.he-save')
  await page.goBack()
  await page.locator('#detail').waitFor({state:'hidden'})
  await page.waitForFunction(()=>document.activeElement.matches('.he-open'))
  assert.equal(await page.locator('#results').evaluate(n=>n.scrollTop),scroll)
  await chosen.locator('.he-heart').click()
  await chosen.locator('.he-plus').click()
  assert.deepEqual(await page.evaluate(()=>['careCompare:v1:daycare','dolbom:new:v1:favorite','dolbom:new:v1:compared'].map(k=>JSON.parse(localStorage.getItem(k)))),[['keep'],['daycare:B03:'+rows[16].i],[]])
  await page.click('#vacant')
  // Opening a detail with a more recent count must not change the indexed filter.
  assert.deepEqual(await cards.locator('.he-title').allTextContents(),rows.slice(0,2).map(r=>r.n))
  await page.click('#favorite')
  await page.locator('#savedList button').filter({hasText:rows[16].n}).first().click()
  await page.locator('.he-identity').waitFor()
  await page.click('.he-close:visible')
  await page.click('#unrestrict')
  assert.deepEqual(await cards.locator('.he-title').allTextContents(),rows.slice(0,2).map(r=>r.n))
  assert.equal(await page.getAttribute('#vacant','aria-pressed'),'true')
  await page.click('#vacant')
  await page.click('#category')
  assert.equal(await page.locator('#types a').count(),9)
  await page.keyboard.press('Escape')
  await page.click('#filter')
  await page.check('input[name=grade][value=A]')
  await page.check('input[name=grade][value=B]')
  await page.click('[data-hn-submit]')
  assert.equal(await page.locator('#chips button').filter({hasText:'등급'}).count(),2)
  await page.click('#share')
  const link=new URL(await page.inputValue('#extraBody input'))
  assert.equal(link.searchParams.get('type'),'daycare')
  assert(!link.href.includes('careCompare'))
  await page.keyboard.press('Escape')
  await cards.first().locator('.he-open').click()
  assert(await page.isDisabled('[data-tool=previous]'))
  await page.click('[data-tool=next]')
  assert.equal(await page.innerText('.he-identity .he-title'),rows[1].n)
  await page.click('[data-tool=previous]')
  assert.equal(await page.innerText('.he-identity .he-title'),rows[0].n)
  await page.click('[data-tool=share]')
  assert.equal(new URL(await page.inputValue('#extraBody input')).searchParams.get('institution'),rows[0].i)
  await page.goBack()
  await page.locator('#extra').waitFor({state:'hidden'})
  assert(await page.isVisible('#detail'))
  await page.goBack()
  await page.locator('#detail').waitFor({state:'hidden'})
  await page.goto(link.href)
  await cards.first().waitFor()
  assert.equal(await page.locator('#chips button').filter({hasText:'등급'}).count(),2)
  await page.waitForFunction(()=>!document.querySelector('#vacant').disabled)
  for(const [i,value] of counts.entries()){
    const card=cards.nth(i)
    await card.locator('.he-open').click()
    await page.getByText('02-000-0000',{exact:true}).first().waitFor()
    const identity=page.locator('.he-identity')
    assert.equal(await identity.locator('.he-value').last().innerText(),value)
    assert.equal((await identity.innerText()).includes('2026.11.01 수집'),i!==2)
    await page.click('.he-close:visible')
    assert.equal(await card.locator('.he-value').last().innerText(),value)
    await card.locator('.he-plus').click()
  }
  await compare()
  assert.equal(indexCalls,2)
  assert.deepEqual(writes,[])
  assert.deepEqual(errors,[])
  console.log('new route OK',width)
  await page.close()
}
;(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH})
  try{for(const width of [320,390,740,1360]){await check(browser,width);await require('./new-saved-browser.cjs')(browser,width)}}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
