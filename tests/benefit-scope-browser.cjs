// Offline PC/mobile checks against a read-only checkout of the public data repository.
// PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=... node tests/benefit-scope-browser.cjs /path/to/data
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs')
const {gunzipSync}=require('node:zlib')
const root=path.resolve(__dirname,'..'),data=path.resolve(process.argv[2]),origin='http://localhost:3001'
const cases=[
  ['동해','dementia','24217000070',50,'52명',['H31 정원 25명 · 현원 26명','H32 정원 25명 · 현원 26명']],
  ['남양주','daycare','24136000691',63,'65명',['B03 정원 43명 · 현원 41명','H31 정원 20명 · 현원 24명']],
  ['괴산','facility','14376000107',29,'확인 필요',['A03 정원 0명 · 현원 29명','M31 정원 29명 · 현원 29명']]
]
async function check(browser,width,[city,type,id,z,n,lines]){
  const page=await browser.newPage({viewport:{width,height:width<700?844:900},isMobile:width<700,hasTouch:width<700,serviceWorkers:'block'})
  page.setDefaultTimeout(9000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const rows=JSON.parse(gunzipSync(fs.readFileSync(path.join(data,'care',type+'.json.gz'))))
  const row=rows.find(r=>r.i===id),pair=[id,rows.find(r=>r.i!==id&&r.z>0).i]
  const v=n==='확인 필요'?n:'0명'
  const checkLines=text=>{
    for(const line of lines)assert(text.includes(line),line+' / '+text.slice(0,350))
    if(city==='동해')assert(!text.includes('B03 정원'))
    if(city==='괴산')assert(!text.includes('58명'))
  }
  await page.route('**/*',route=>{
    const url=new URL(route.request().url()),name=url.pathname
    const app=url.origin===origin
    const file=app?path.resolve(root,'.'+(name.endsWith('/')?name+'index.html':name)):
      name.includes('/data/')?path.resolve(data,name.split('/data/')[1]):null
    if(file&&file.startsWith((app?root:data)+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())
      return route.fulfill({path:file,headers:{'access-control-allow-origin':'*'},...(file.endsWith('.mjs')?{contentType:'text/javascript'}:{})})
    if(name.includes('/nhis/evaluation-history/'))return route.fulfill({json:{institutions:{}},headers:{'access-control-allow-origin':'*'}})
    if(name.includes('/api/'))return route.fulfill({json:{},status:401,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'}})
    return route.abort()
  })
  const visit=async suffix=>page.goto(origin+suffix,{waitUntil:'domcontentloaded'})
  try{
    const query='?type='+type+'&q='+id
    await visit('/index.html'+query+'&mode=list')
    const card=page.locator('#list article.row[data-id="'+id+'"] [data-list-state="ready"]').first()
    await card.waitFor()
    checkLines(await card.textContent())
    const top=await card.innerText()
    assert(top.includes('합산')&&top.includes(n===v?v:String(z)),top)
    await visit('/care-facility.html?type='+type+'&id='+id+'&service='+row.t.split(',')[0])
    const detail=page.locator('.care-benefit-breakdown').first()
    await detail.waitFor({state:'attached'})
    checkLines(await detail.textContent())
    assert((await detail.textContent()).includes('남은자리 '+v))
    await page.evaluate(({type,pair})=>localStorage.setItem('careCompare:v1:'+type,JSON.stringify(pair)),{type,pair})
    await visit('/care-compare.html?type='+type+'&ids='+pair.join(','))
    const cell=metric=>page.locator('[data-compare-metric="'+metric+'"] .care-compare-value').first()
    await cell('benefits').filter({hasText:lines[0]}).waitFor({state:'attached'})
    checkLines(await cell('benefits').textContent())
    assert.equal(await cell('current').locator('strong').textContent(),n)
    assert.equal(await cell('vacancy').locator('strong').textContent(),v)
    await visit('/index.html'+query+'&mode=list&vacancy=1')
    await page.waitForFunction(()=>document.querySelector('#vacancyOnly')?.checked&&document.querySelector('#q')?.value)
    await page.locator('#list .empty').waitFor()
    assert.equal(await page.locator('#list article.row[data-id="'+id+'"]').count(),0)
    await visit('/new/'+query)
    const item=page.locator('.he-card').first()
    await item.waitFor()
    await page.waitForFunction(n=>document.querySelector('.he-card .he-value:last-of-type')&&[...document.querySelectorAll('.he-card .he-value')].at(-1)?.textContent===n,n)
    assert.equal(await page.locator('.he-card').count(),1)
    assert(!(await item.innerText()).includes('계산상'))
    await item.locator('.he-plus').click()
    await page.click('#compared')
    const table=page.locator('#savedList')
    await table.locator('tr').first().waitFor()
    checkLines(await table.textContent())
    assert((await table.textContent()).includes(row.tn))
    const matrix=await table.locator('tr').evaluateAll(rows=>Object.fromEntries(rows.map(r=>[r.cells[0].textContent,r.cells[1]?.textContent])))
    assert.equal(matrix['현원'],n);assert.equal(matrix['계산상 남은자리'],v)
    await page.keyboard.press('Escape')
    await item.locator('.he-open').click()
    await page.locator('#detail').filter({hasText:lines[0]}).waitFor()
    const panel=await page.locator('#detail').textContent()
    checkLines(panel)
    assert(panel.includes(row.tn))
    await visit('/new/'+query+'&vacant=1')
    await page.waitForFunction(()=>document.querySelector('#vacant')?.getAttribute('aria-pressed')==='true'&&document.querySelector('#message')?.textContent.includes('기관이 없습니다'))
    assert.equal(await page.locator('.he-card').count(),0)
    assert.deepEqual(errors,[])
    console.log('OK',width,city,z,n,v)
  }catch(e){
    console.error(width,city,page.url(),errors,(await page.locator('body').innerText()).slice(0,520))
    throw e
  }finally{await page.close()}
}
;(async()=>{
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH})
  try{for(const width of [1360,390])for(const sample of cases)await check(browser,width,sample)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
