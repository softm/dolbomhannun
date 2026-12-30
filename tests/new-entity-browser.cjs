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
    if(name.endsWith('/care/manifest.json')||name.endsWith('/care-photos/manifest.json'))return json(manifest)
    if(name.endsWith('/care/daycare.json'))return json(rows)
    if(name.endsWith('/care-photos/daycare.json'))return json(Object.fromEntries(rows.map(r=>[r.i,{}])))
    if(name.endsWith('/nhis/manifest.json'))return json({detailIds:rows.map(r=>r.i)})
    if(name.includes('/nhis/evaluation-history/'))return json({institutions:{}})
    if(name.endsWith('/nhis/vacancy-index.json.gz'))return json({schemaVersion:1,vacant:{[rows[0].i+':B03']:2}})
    if(name.includes('/nhis/photos/'))return json({id:path.basename(name,'.json'),photos:[]})
    if(name.includes('/nhis/details/')){
      const id=path.basename(name,'.json.gz')
      requests.push(id)
      const sections={general:{phone:'02-000-0000'},capacity:{current:{male:0,female:23}},facilities:{bathRooms:0}}
      return json({institutionId:id,serviceDetails:{B03:{serviceCode:'B03',sections}}})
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
  assert.deepEqual(requests,[])
  const chosen=cards.nth(16)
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
  assert.equal(await cards.count(),1)
  await page.click('#favorite')
  await page.locator('#savedList button').filter({hasText:rows[16].n}).first().click()
  await page.locator('.he-identity').waitFor()
  assert.deepEqual(writes,[])
  assert.deepEqual(errors,[])
  console.log('new route OK',width)
  await page.close()
}
;(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH})
  try{for(const width of [320,390,740,1360])await check(browser,width)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
