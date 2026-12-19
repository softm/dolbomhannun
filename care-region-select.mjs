import {escapeHtml as esc} from './care-photos-common.js';
const aliases={'강원도':'강원특별자치도','전라북도':'전북특별자치도','제주도':'제주특별자치도','서울':'서울특별시','부산':'부산광역시','인천':'인천광역시'};
const provinceName=v=>aliases[v]||v||'';
const ordered=values=>[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'));
const choices=()=>{const data=globalThis.NATIONAL_REGION_BOUNDS||{};return {regions:Object.keys(data.regions||{}).map(k=>k.split('|')),towns:Object.keys(data.neighborhoods||{}).map(k=>k.split('|'))};};
export function regionFields(user={}){
 return `<fieldset class="hc-optional-region" data-region-select><legend>관심 지역 <span>선택</span></legend><div class="hc-two"><label>시도<select name="province"><option value="${esc(user.province||'')}">${esc(user.province||'시도 선택')}</option></select></label><label>시군구<select name="city"><option value="${esc(user.city||'')}">${esc(user.city||'시군구 선택')}</option></select></label><label>읍면동<select name="town"><option value="${esc(user.town||'')}">${esc(user.town||'읍면동 선택')}</option></select></label></div><button type="button" class="secondary" data-region-locate>현재 위치</button><p role="status" data-region-message></p></fieldset>`;
}
let sdkTask;
function loadSdk(){
 if(globalThis.naver?.maps?.Service?.reverseGeocode)return Promise.resolve();
 return sdkTask??=new Promise((resolve,reject)=>{const script=document.createElement('script');let timer,poll;const done=error=>{clearTimeout(timer);clearInterval(poll);if(error){script.remove();reject(error);}else resolve();};timer=setTimeout(()=>done(Error('주소 검색 연결이 지연되고 있습니다.')),12000);script.src='https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=etfcybk8vf&submodules=geocoder';script.async=true;script.onerror=()=>done(Error('주소 검색을 불러오지 못했습니다.'));script.onload=()=>{poll=setInterval(()=>{if(globalThis.naver?.maps?.Service?.reverseGeocode)done();},100);};document.head.append(script);}).catch(e=>{sdkTask=null;throw e;});
}
export function mountRegionSelect(host){
 for(const box of host.querySelectorAll('[data-region-select]')){
  if(box.dataset.ready)return;box.dataset.ready='1';
  const p=box.querySelector('[name=province]'),c=box.querySelector('[name=city]'),t=box.querySelector('[name=town]'),button=box.querySelector('[data-region-locate]'),status=box.querySelector('[data-region-message]');
  const {regions,towns}=choices();let revision=0;
  const fill=(el,values,label,value)=>{el.replaceChildren(new Option(label,''),...ordered([...values,value]).map(v=>new Option(v,v)));el.value=value||'';};
  const cities=(province)=>regions.filter(r=>r[0]===province).map(r=>r[1]);
  const neighborhoods=(province,city)=>towns.filter(r=>r[0]===province&&r[1]===city).map(r=>r[2]);
  const set=(province,city,town)=>{province=provinceName(province);fill(p,regions.map(r=>r[0]),'시도 선택',province);fill(c,cities(province),'시군구 선택',city);fill(t,neighborhoods(province,city),'읍면동 선택',town);};
  set(p.value,c.value,t.value);
  p.onchange=()=>{revision++;set(p.value,'','');status.textContent='';button.disabled=false;};
  c.onchange=()=>{revision++;set(p.value,c.value,'');status.textContent='';button.disabled=false;};
  t.onchange=()=>{revision++;status.textContent='';button.disabled=false;};
  button.onclick=async()=>{const ticket=++revision;button.disabled=true;status.textContent='현재 위치 확인 중…';try{
    const point=await globalThis.CareLocation.request({isCurrent:()=>ticket===revision&&box.isConnected});await loadSdk();
    const address=await globalThis.NaverGeocoder.reverseGeocode(point.lat,point.lng);
    if(ticket!==revision||!box.isConnected)return;
    if(!address?.province||!address?.city)throw Error('현재 위치의 행정구역을 확인하지 못했습니다.');
    const province=provinceName(address.province), matchingCity=cities(province).find(v=>v===address.city)||address.city, town=address.neighborhood||address.district||'';
    set(province,matchingCity,town);box.dispatchEvent(new Event('input',{bubbles:true}));status.textContent=town?'현재 위치가 선택되었습니다.':'읍면동을 직접 선택해 주세요.';
   }catch(e){if(ticket===revision)status.textContent=e.message||'현재 위치를 확인하지 못했습니다.';}finally{if(ticket===revision)button.disabled=false;}};
 }
}
