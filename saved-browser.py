from playwright.sync_api import sync_playwright
from pathlib import Path
h=Path('index.html').read_text()
m=Path('map-experience.js').read_text()
def between(s,a,b):
 i=s.index(a);return s[i:s.index(b,i)]
source=between(m,'function installSavedScroll()', '/** SOFTM-SAVED-SCROLL END')+between(h,'function activeMarkerClass(', '/** SOFTM-MOBILE-MAP END')+between(h,'function focusCenter(id)', '\n')
click=between(m,"bar.addEventListener('keydown',event=>{if(!['Enter',' ']",'            /** SOFTM-SAVED-CARD END')+'});'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
 for width in [390,1360]:
  page=b.new_page(viewport={'width':width,'height':840})
  errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('console',lambda m:print(m.text))
  page.set_content('<body class="care-map-page"><div id="tabs"></div><section id="bar" style="height:305px;overflow-y:auto"><ol class="care-basket-items" style="margin:0">'+''.join(f'<li class="care-saved-shared-card" data-basket-id="{i}" style="height:100px"><article tabindex="0" class="row" data-id="{i}">기관{i}</article></li>' for i in range(10))+'</ol><footer class="care-saved-footer"></footer></section><div class="map-wrap"></div><aside id="detailSheet" hidden></aside>')
  page.add_style_tag(content='\n'.join(x for x in Path('map-experience.css').read_text().splitlines() if x.startswith('.care-map-page .care-mobile-active-marker {')))
  page.add_script_tag(content="""
const root=window,bar=document.querySelector('section'),tabs=document.querySelector('#tabs'),workspace='saved',isListMode=()=>false,bindSelectionIntent=()=>{};let selectionPaused=false,detailSelection=null;
const markers=new Map(),DATA=[],mapReady=true,map={getBounds:()=>({hasLatLng:()=>true}),panTo(){}},CareListMode={isListMode,isList:isListMode},CareMapExperience={isBasketMap:()=>true,contains:()=>true,beginDetail(){}}
let mobileActiveMarker,mobileActiveIcon,activeDetail,detailMoveTimer,markerBlinkTimer,refreshTimer,skipIdleUntil
const $=id=>document.getElementById(id),preserveCareSelectionResults=()=>{},restoreBlinkedMarker=()=>{},syncDetailOverlayChrome=()=>{},focusMapCenter=()=>{},setStatus=()=>{},CareDetailLayout={focus(){}},blinkMarker=(c,m,cb)=>cb()
function openDetail(c){console.log('open',c.i);activeDetail=c;$('detailSheet').textContent=c.i;$('detailSheet').hidden=false}
for(let n=0;n<10;n++){
 const id=String(n),el=document.createElement('div');DATA.push({i:id});document.querySelector('.map-wrap').append(el)
 markers.set(id,{icon:{content:id},getIcon(){return this.icon},getMap(){return map},getPosition(){return id},setIcon(i){this.icon=i;el.innerHTML=i.content},setZIndex(z){el.style.zIndex=z}})
}
document.addEventListener('keydown',e=>console.log(e.key,e.target.outerHTML.slice(0,90)),true);const options={mobileFocus:focusMobileRow,savedDetail:openSavedInstitution}
"""+source+chr(10)+click+'installSavedScroll();')
  for y,key in [(0,'0'),(300,'4'),(900,'9'),(0,'0')]:
   page.locator('#bar').evaluate('(el,y)=>el.scrollTop=y',y)
   page.wait_for_function("id=>document.querySelector('.care-mobile-active-marker')?.textContent===id",arg=key,timeout=2500)
   assert page.locator('.care-mobile-active-marker').count()==1
  page.locator('[data-id="1"]').click()
  page.wait_for_selector('#detailSheet:visible',timeout=2000)
  assert page.locator('#detailSheet').inner_text()=='1'
  page.locator('[data-id="2"]').press('Enter')
  print(errors)
  page.wait_for_function("document.getElementById('detailSheet').innerText==='2'",timeout=2000)
  assert not errors,errors
  print(width,'scroll + click + Enter OK')
 b.close()
