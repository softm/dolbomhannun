// The browser runs the actual API adapter. Only its HTTP responses are synthetic.
const assert=require('node:assert/strict')
const path=require('node:path')
const root=path.resolve(__dirname,'..'),origin='http://localhost:3001'
const rows=Array.from({length:8},(_,i)=>({i:String(30000000000+i),t:'B03',n:'광명 주야간보호센터 '+i,
  p:'경기도',c:'광명시',a:'경기도 광명시 기관 상세 도로명주소 '+i,g:'A',z:30}))
const ids=rows.map(r=>r.i)
const key=i=>'daycare:B03:'+ids[i]
module.exports=async function checkSaved(browser,width){
  const page=await browser.newPage({viewport:{width,height:width===320?568:820},serviceWorkers:'block'})
  page.setDefaultTimeout(6000)
  let account='',hold=false,release,reads=0,fail=false
  const errors=[],writes=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),name=url.pathname
    if(req.method()!=='GET')writes.push(name)
    if(url.origin===origin){
      const file=path.resolve(root,'.'+(name==='/new/'?name+'index.html':name))
      assert(file.startsWith(root+path.sep))
      return route.fulfill({path:file,...(file.endsWith('.mjs')?{contentType:'text/javascript'}:{})})
    }
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true'}
    const json=(value,status=200)=>route.fulfill({json:value,status,headers})
    if(name==='/api/auth/session')return account?json({data:{user:{id:account,onboarding:'complete'}}}):json({},401)
    if(name==='/api/me/workspace'){
      reads++
      const who=account
      if(hold)await new Promise(r=>{release=r})
      if(fail)return json({},503)
      const workspace=who==='a'?{v:1,savedStates:{daycare:[
        {institutionId:ids[5],updatedAt:50,isSaved:true},{institutionId:ids[0],updatedAt:50,isSaved:false}
      ]}}:{v:1,baskets:{daycare:[ids[6]]}}
      return json({data:{revision:5,workspace}})
    }
    if(name.endsWith('/care/manifest.json'))return json({daycare:{count:8,file:'daycare.json'},facility:{count:1,file:'facility.json'}})
    if(name.endsWith('/care/daycare.json'))return json(rows)
    if(name.endsWith('/care/facility.json'))return json([{...rows[0],t:'A03',n:'같은 기호 요양원'}])
    if(name.endsWith('/care-photos/manifest.json'))return json({daycare:{count:8,file:'daycare.json'}})
    if(name.endsWith('/care-photos/daycare.json'))return json(Object.fromEntries(ids.map(id=>[id,{}])))
    if(name.endsWith('/nhis/vacancy-index.json.gz'))return json({schemaVersion:1,vacant:{}})
    return route.abort()
  })
  await page.goto(origin+'/new/')
  await page.locator('.he-open').first().waitFor()
  await page.evaluate(ids=>{
    localStorage.setItem('careCompare:v1:daycare',JSON.stringify([...ids.slice(0,5),ids[0],'missing']))
    localStorage.setItem('careCompareRemoved:v1:daycare',JSON.stringify([ids[1]]))
    localStorage.setItem('careCompare:v1:facility',JSON.stringify([ids[0]]))
    sessionStorage.setItem('careWorkspaceOwner','a')
    sessionStorage.setItem('careCompare:v1:daycare',JSON.stringify([ids[0],ids[7]]))
    sessionStorage.setItem('careSavedState:v2:daycare',JSON.stringify([{institutionId:ids[0],updatedAt:10,isSaved:true}]))
  },ids)
  const original=()=>page.evaluate(()=>[localStorage,sessionStorage].map(s=>Object.fromEntries(Object.entries(s).filter(([k])=>k.startsWith('care')))))
  const before=await original()
  const dialog=page.locator('#importSaved')
  const boxes=dialog.locator('input')
  const open=async()=>{
    await page.click('#menu')
    await page.click('#openImport')
    await boxes.first().waitFor()
  }
  const session=async id=>{
    account=id
    await page.evaluate(async id=>(await import('/care-member-api.mjs')).acceptSession(id?{user:{id,onboarding:'complete'}}:null),id)
  }
  const keys=()=>boxes.evaluateAll(nodes=>nodes.map(n=>n.value))
  const click=async kind=>dialog.locator('[data-into='+kind+']').click()
  const status=async text=>dialog.locator('[role=status]').filter({hasText:text}).waitFor()
  await open()
  assert.deepEqual(await keys(),[0,2,3,4].map(key))
  assert.equal(reads,0)
  assert.equal(await dialog.locator(':checked[type=checkbox]').count(),0)
  await boxes.nth(1).check()
  if(process.env.CARE_PREVIEW_SHOTS)await page.screenshot({path:process.env.CARE_PREVIEW_SHOTS+'-'+width+'.png'})
  assert(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth&&
    [...d.querySelectorAll('footer button,select,header button')].every(n=>{
      const r=n.getBoundingClientRect()
      return r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&r.height>=44
    })))
  await click('favorite');await status('1곳을 추가')
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('dolbom:new:v1:favorite'))),[key(2)])
  for(const box of await boxes.all())await box.check()
  await click('compared');await status('최대 3곳')
  assert.equal(await page.evaluate(()=>localStorage.getItem('dolbom:new:v1:compared')),null)
  await boxes.last().uncheck();await click('compared');await status('3곳을 추가')
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('dolbom:new:v1:compared'))),[0,2,3].map(key))
  await dialog.locator('select').selectOption('facility')
  await dialog.getByText('같은 기호 요양원').waitFor()
  await boxes.first().check();await click('favorite');await status('1곳을 추가')
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('dolbom:new:v1:facility:favorite'))),['facility:A03:'+ids[0]])
  await session('a')
  assert(!await dialog.isVisible())
  assert.equal(await page.innerText('#favorite b'),'0')
  await open()
  assert.deepEqual(await keys(),[key(5),key(7)])
  await boxes.first().check();await click('favorite');await status('1곳을 추가')
  assert.equal(await page.innerText('#favorite b'),'1')
  await page.keyboard.press('Escape')
  await page.click('#favorite')
  await page.locator('#savedList').getByText(rows[5].n).waitFor()
  await session('b')
  assert(!await page.isVisible('#saved'))
  assert.equal(await page.textContent('#savedList'),'')
  assert.equal(await page.innerText('#favorite b'),'0')
  account='a'
  await page.click('#favorite')
  await page.locator('#savedList').getByText(rows[5].n).waitFor()
  await page.keyboard.press('Escape')
  account='b'
  await page.click('#favorite')
  await page.locator('#savedList').getByText('아직 저장한 기관이 없습니다.').waitFor()
  assert(!(await page.innerText('#savedList')).includes(rows[5].n))
  await page.keyboard.press('Escape')
  await open()
  assert.deepEqual(await keys(),[key(6)])
  await boxes.first().check()
  account='a' // another tab switches accounts before the user presses Add
  await click('compared')
  await dialog.waitFor({state:'hidden'})
  assert.equal(await page.innerText('#compared b'),'0')
  assert.equal(await page.innerText('#favorite b'),'1')
  hold=true
  await page.click('#menu');await page.click('#openImport')
  await dialog.waitFor()
  for(let n=0;!release&&n<50;n++)await page.waitForTimeout(20)
  assert(release)
  await session('b');hold=false;release()
  await open()
  assert.deepEqual(await keys(),[key(6)])
  await page.keyboard.press('Escape')
  fail=true
  await page.click('#menu');await page.click('#openImport')
  await status('불러올 수 없습니다')
  assert.equal(await boxes.count(),0)
  await session('')
  assert.equal(await page.innerText('#favorite b'),'1')
  assert.equal(await page.innerText('#compared b'),'3')
  await open()
  assert.deepEqual(await keys(),[0,2,3,4].map(key))
  assert.deepEqual(await original(),before)
  await page.keyboard.press('Escape')
  await page.click('#favorite')
  await page.locator('#savedActions button').filter({hasText:'기존 담은 기관'}).click()
  await boxes.first().waitFor()
  assert.deepEqual(await keys(),[0,2,3,4].map(key))
  assert.deepEqual(await original(),before)
  assert.deepEqual(writes,[])
  assert.deepEqual(errors,[])
  console.log('guest, member, account switch, logout, stale response and read-only source OK',width)
  await page.close()
}
