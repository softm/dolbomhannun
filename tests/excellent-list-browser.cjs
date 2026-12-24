const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+decodeURIComponent(u.pathname));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});try{
 const common={g:'A',ey:2025,es:95,z:32,cw:8,t:'A03',p:'경기도',c:'광명시',a:'경기도 광명시',regularAYears:[2018,2021,2025]};
 const rows=Array.from({length:28},(_,i)=>({...common,i:String(14100000000+i),n:'요양원'+i,es:95+i/10}));
 const shared={...rows[0],n:'방문센터',ey:2023,regularAYears:[2019,2023],nhisAYears:[2010,2013,2016,2019,2023]};
 const data={daycare:[],facility:rows,'home-care':[shared],'home-bath':[],'home-nursing':[],'short-stay':[],'welfare-equipment':[]};
 const manifest=Object.fromEntries(Object.entries(data).map(([k,v])=>[k,{file:k+'.json',count:v.length,source:'nhis',label:k}]));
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
   if(url.pathname.includes('/nhis/photos/'))return json({photos:[{title:'기관 사진',url:'https://www.longtermcare.or.kr/sample.png'}]});
   if(url.pathname==='/sample.png')return route.fulfill({path:path.join(root,'assets/brand/dolbom-hannun-icon-20261122-tight.png')});
   return route.abort();
  });
  const list=page.locator('#list .row'),count=page.locator('#count');
  await page.goto(origin+'/excellent.html?region=gyeonggi&mode=streak3&listView=rows');
  await list.first().waitFor();
  assert.match(await count.innerText(),/28개 기관/);
  assert.equal(await list.count(),24);
  assert.equal(await page.locator('body').getAttribute('data-care-list-view'),'rows');
  await list.first().locator('img').waitFor();
  await page.locator('#more').click();
  assert.equal(await list.count(),28);
  // The map must use the complete filtered result even when the list is paged.
  await page.evaluate(()=>{
   const marked=window.marked=[];
   window.naver={maps:{Service:{},Map:class {setSize(){} fitBounds(){} setCenter(){} setZoom(){}},
    LatLng:class {},LatLngBounds:class {extend(){}},Size:class {},Point:class {},
    Marker:class {constructor(opts){this.opts=opts;marked.push(opts.title)}getPosition(){return this.opts.position}setMap(){}},
    Event:{addListener(){}}}};
   NaverGeocoder.geocodeInstitution=async r=>({lat:37,lng:126+Number(r.i.slice(-2))/100});
  });
  const before=page.url();
  await page.locator('[data-care-mode-choice="map"]').click();
  await page.waitForFunction(()=>window.marked.length===28);
  assert.equal(await page.locator('#list').isVisible(),false);
  assert.ok(!(await page.evaluate(()=>window.marked.includes('방문센터'))));
  assert.equal(new URL(page.url()).searchParams.get('view'),'map');
  await page.locator('[data-care-mode-choice="list"]').click();
  assert.equal(page.url(),before);
  const mobile=width<=1000;
  await page.locator('.care-menu-trigger').click();
  assert.equal(await page.locator('#careNavigationMenu [data-menu-target]:disabled').count(),0);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#hcPrimaryNav a').count(),4);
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
  assert.match(await count.innerText(),/28개 기관 · 급여 29건/);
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
  await page.locator('#copy').click();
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
  await page.locator('#resetFilters').click();
  assert.equal(await list.count(),24);
  assert.deepEqual(errors,[]);
  console.log('PASS',width);
  await page.close();
 }
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
