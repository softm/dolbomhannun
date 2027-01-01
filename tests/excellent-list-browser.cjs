const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+decodeURIComponent(u.pathname));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);});
async function checkSwitches(page,host){
 const switches=page.locator(host+' .care-mobile-switches button');
 await switches.first().waitFor();
 assert.deepEqual(await switches.evaluateAll(buttons=>buttons.map(b=>{
  const r=b.getBoundingClientRect();
  const track=getComputedStyle(b,'::after');
  return r.left>=0&&r.right<=innerWidth&&r.height>=40&&b.scrollWidth<=b.clientWidth&&
   parseFloat(track.width)>parseFloat(track.height)&&
   [r.left+6,r.x+r.width/2,r.right-6].every(x=>b.contains(document.elementFromPoint(x,r.y+r.height/2)));
 })),[true,true],host+' switch hit areas');
}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});try{
 const common={g:'A',ey:2025,es:95,z:32,cw:8,t:'A03',p:'경기도',c:'광명시',a:'경기도 광명시',regularAYears:[2018,2021,2025]};
 const rows=Array.from({length:28},(_,i)=>({...common,i:String(14100000000+i),n:'요양원'+i,es:95+i/10}));
 const shared={...rows[0],n:'방문센터',ey:2023,regularAYears:[2019,2023],nhisAYears:[2010,2013,2016,2019,2023]};
 const ordinary={...common,i:'14100000099',n:'일반기관',regularAYears:[]};
 const data={dementia:[],'nursing-hospital':[],daycare:[ordinary],facility:rows,'home-care':[shared],'home-bath':[],'home-nursing':[],'short-stay':[],'welfare-equipment':[]};
 const manifest=Object.fromEntries(Object.entries(data).map(([k,v])=>[k,{file:k+'.json',count:v.length,evaluationCount:v.length,sourceDate:'2026-09-30',source:'nhis',label:k}]));
 for(const width of [320,390,768,1024,1366]){
  const page=await browser.newPage({viewport:{width,height:850},serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin===origin)return route.continue();
   const json=value=>route.fulfill({json:value,headers:{'access-control-allow-origin':'*'}});
   if(url.pathname.includes('/data/care/')){
    const file=path.basename(url.pathname,'.json');
    return json(file==='manifest'?manifest:data[file]);
   }
   // SOFTM-PHOTO-ORIGINAL 날짜:20270101 : 실제 응답과 같이 요청 기관과 급여를 포함
   if(url.pathname.includes('/nhis/photos/'))return json({id:path.basename(url.pathname,'.json'),serviceCode:'A03',institutionTypeCode:'A03',photos:[{title:'기관 사진',url:'https://www.longtermcare.or.kr/sample.png'}]});
   if(url.pathname==='/sample.png')return route.fulfill({path:path.join(root,'assets/brand/dolbom-hannun-icon-20261122-tight.png')});
   return route.abort();
  });
  const list=page.locator('#list .row'),count=page.locator('#count');
  await page.goto(origin+'/excellent.html?region=gyeonggi&mode=streak3&listView=rows');
  await list.first().waitFor();
  assert.match(await count.innerText(),/\b28\b/);
  assert.equal(await list.count(),24);
  assert.equal(await page.locator('body').getAttribute('data-care-list-view'),'rows');
  await list.first().locator('img').waitFor();
  await page.locator('#more').click();
  assert.equal(await list.count(),28);
  const mapUrl=new URL(await page.locator('#mapLink').getAttribute('href'),origin);
  assert.equal(mapUrl.pathname,'/');
  assert.equal(mapUrl.searchParams.get('excellent'),'1');
  assert.equal(mapUrl.searchParams.get('type'),'all');
  assert.equal(mapUrl.searchParams.get('grades'),'streak3');
  assert.equal(mapUrl.searchParams.get('p'),'경기도');
  assert.equal(mapUrl.searchParams.get('mode'),'map');
  const mobile=width<=1000;
  await page.locator('.care-menu-trigger').click();
  assert.equal(await page.locator('#careNavigationMenu [data-menu-target]:disabled').count(),0);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#hcPrimaryNav a').count(),4);
  if(mobile)await checkSwitches(page,'.care-compact-search');
  const toggle=page.locator(mobile?'.care-compact-search .excellent-proxy':'.excellent-switch');
  await toggle.click();
  assert.match(await count.innerText(),/\b29\b[^0-9]+30\b/);
  assert.equal(new URL(page.url()).searchParams.get('onlyExcellent'),'0');
  const off=new URL(await page.locator('#mapLink').getAttribute('href'),origin);
  assert.equal(off.searchParams.get('awardHistory'),'streak3');
  assert.equal(off.searchParams.get('grades'),null);
  await toggle.click();
  assert.match(await count.innerText(),/\b28\b[^0-9]+28\b/);
  assert.equal(new URL(page.url()).searchParams.get('mode'),'streak3');
  if(mobile){
   await page.locator('[data-sheet="sort"]').click();
   await page.locator('[data-sort-choice="score"]').click();
   await page.locator('.care-search-sheet footer button').click();
  }else await page.locator('#sort').selectOption('score');
  const query=async value=>{
   if(!mobile)return page.locator('#q').fill(value);
   await page.locator('[data-sheet="search"]').click();
   await page.locator('.care-sheet-query input').fill(value);
   await page.locator('.care-search-sheet footer button').click();
  };
  assert.match(await list.first().innerText(),/요양원27/);
  for(const view of ['cards','rows','compact']){
   await page.locator('[data-list-view="'+view+'"]').click();
   assert.equal(new URL(page.url()).searchParams.get('listView'),view);
   assert.equal(new URL(page.url()).searchParams.get('mode'),'streak3');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.ok(await list.first().locator('.care-list-grade-badge').isVisible());
   assert.ok(!await list.first().locator('.care-decision-context').first().isVisible());
  }
  await page.locator('[data-mode="all"]').click();
  assert.match(await count.innerText(),/\b28\b[^0-9]+29\b/);
  await query('방문');
  assert.equal(await list.count(),1);
  const save=list.first().locator('.care-basket-button');
  await save.click();
  assert.equal(await save.getAttribute('aria-pressed'),'true');
  await query('요양원0');
  assert.equal(await save.getAttribute('aria-pressed'),'false');
  await page.locator('[data-mode="fiveA"]').click();
  assert.equal(await list.count(),0);
  await query('');
  assert.equal(await save.getAttribute('aria-pressed'),'true');
  // Clipboard and Web Share remain explicit choices, including on desktop.
  if(mobile)await page.evaluate(()=>Object.defineProperty(navigator,'userAgent',{configurable:true,value:'Android Mobile'}));
  await page.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{window.lastShared=data.url}}));
  await page.locator('#copy').click();
  const menu=page.locator('dialog[data-link-actions]');
  await menu.waitFor();
  const primary=await menu.locator('[data-primary=true]').getAttribute('data-link-action');
  assert.equal(primary,mobile?'share':'copy');
  await menu.locator('[data-link-action=share]').click();
  assert.equal(await page.evaluate(()=>window.lastShared),page.url());
  await menu.locator('[data-link-action=copy]').click();
  await menu.getByText('링크를 복사했습니다.').waitFor();
  await menu.getByText('닫기',{exact:true}).click();
  const copied=await page.evaluate(()=>navigator.clipboard.readText());
  assert.equal(copied,page.url());
  await list.first().locator('h3 a').click();
  await page.waitForURL(/care-facility.html\?type=home-care&id=14100000000/);
  await page.goBack();
  await list.first().waitFor();
  assert.equal(page.url(),copied);
  assert.equal(await save.getAttribute('aria-pressed'),'true');
  await save.click();
  assert.equal(await save.getAttribute('aria-pressed'),'false');
  await page.locator(mobile?'[data-sheet="filter"]':'.care-mobile-filter-toggle').click();
  const appliedCount=await list.count();
  const before=page.url();
  await page.locator('#resetFilters').click();
  assert.equal(await list.count(),appliedCount);
  assert.equal(page.url(),before);
  await page.locator('#closeFilters').click();
  assert.equal(page.url(),before);
  await page.locator(mobile?'[data-sheet="filter"]':'.care-mobile-filter-toggle').click();
  await page.locator('#resetFilters').click();
  await page.locator('#applyFilters').click();
  assert.equal(await page.locator('#detailFilters').isVisible(),false);
  assert.equal(await page.locator('#sort').inputValue(),'score');
  assert.equal(await list.count(),24);
  if(mobile){
   await page.goto(origin+'/index.html?type=facility&mode=map&excellent=1&p=경기도');
   await page.locator('#excellentOnly').waitFor({state:'attached'});
   await page.locator('.care-compact-search').waitFor({state:'attached'});
   // Mount the real mobile controls without loading external map tiles.
   await page.evaluate(()=>{
    window.naver={maps:{MapTypeId:{HYBRID:1},Event:{trigger(){}}}};
    map={getCenter:()=>({lat:()=>37.4,lng:()=>127}),setCenter(){},getMapTypeId:()=>1,getZoom:()=>13};
    mapReady=true;
    initCareMapFocus();
   });
   const menu=page.locator('.care-mobile-focus-menu');
   await page.locator('[data-mobile-focus=region]').waitFor();
   assert.equal(await menu.isVisible(),false);
   for (const action of ['search','region','filter']) {
    const btn=page.locator('.care-mobile-focus-search-tools [data-mobile-focus='+action+']');
    assert.ok(await btn.isVisible(),action);
   }
   await page.locator('#naverMap').dispatchEvent('click');
   await menu.waitFor();
   const badge=menu.locator('.hn-condition-indicator');
   await badge.waitFor();
   assert.match(await menu.getAttribute('aria-label'),/조회 조건 적용/);
   // Exercise each input independently without requesting additional map data.
   const states=await page.evaluate(()=>{
    const filter=document.querySelector('.care-mobile-filter-toggle');
    const q=document.querySelector('#q'),vacancy=document.querySelector('#vacancyOnly'),excellent=document.querySelector('#excellentOnly');
    const count=filter.dataset.filterCount,original=excellent.checked;
    const visible=()=>!!document.querySelector('.hn-condition-indicator').getClientRects().length;
    const refresh=()=>{q.dispatchEvent(new Event('input'));return visible()};
    const setCount=n=>{filter.dataset.filterCount=n;filter.dispatchEvent(new Event('care-filter-count'));return visible()};
    excellent.checked=false;
    const result=[setCount(0),setCount(1),setCount(0)];
    vacancy.checked=true;result.push(refresh());
    vacancy.checked=false;excellent.checked=true;result.push(refresh());
    excellent.checked=false;q.value='테스트 검색어'.repeat(10);result.push(refresh());
    const r=document.querySelector('.care-mobile-focus-query-status').getBoundingClientRect();
    result.push(r.width>0&&r.right<=innerWidth&&['.care-mode-toggle','.map-controls','[data-mobile-focus=share]'].every(selector=>{
     const b=document.querySelector(selector).getBoundingClientRect();
     return r.right<=b.left||r.left>=b.right||r.bottom<=b.top||r.top>=b.bottom;
    }));
    q.value='';result.push(refresh());excellent.checked=original;setCount(count);
    return result;
   });
   assert.deepEqual(states,[false,true,false,true,true,true,true,false]);
   const hit=await badge.boundingBox();
   await page.mouse.click(hit.x+hit.width/2,hit.y+hit.height/2);
   await menu.waitFor({state:'hidden'});
   assert.equal(await badge.isVisible(),false);
   await checkSwitches(page,'#careMobileFocusTools');
   await page.evaluate(()=>toast('남은자리 조건을 해제했습니다.'));
   const notification=await page.locator('#toast').boundingBox();
   const row=await page.locator('#careMobileFocusTools .care-mobile-switches').boundingBox();
   assert.ok(notification.y>row.y+row.height,'notification obscures switches');
   const conflicts=await page.evaluate(()=>{
    const areas=[...document.querySelectorAll('#careMobileFocusTools button,.care-mobile-focus-side button,.map-controls,.care-mode-toggle')];
    return areas.filter(b=>b.closest('.care-mobile-switches')).some(b=>areas.some(other=>{
     const a=b.getBoundingClientRect(),r=other.getBoundingClientRect();
     return b!==other&&r.width&&r.height&&a.left<r.right&&r.left<a.right&&a.top<r.bottom&&r.top<a.bottom;
    }));
   });
   assert.equal(conflicts,false,'map controls overlap switches at '+width);
  }else{
   for(const mode of ['map','list']){
    await page.goto(origin+'/index.html?type=facility&mode='+mode+'&p=경기도');
    const control=page.locator('#excellentOnly');
    await control.waitFor();
    for(const checked of [false,true]){
     if(checked)await control.click();
     assert.equal(await control.isChecked(),checked);
     const track=await control.boundingBox();
     const vacancy=await page.locator('.vacancy-switch-track').first().boundingBox();
     assert.ok(track.width>track.height*1.5,mode+' switch must remain oblong');
     assert.equal(track.width,vacancy.width);
     assert.equal(track.height,vacancy.height);
    }
   }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',width);
  await page.close();
 }
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
