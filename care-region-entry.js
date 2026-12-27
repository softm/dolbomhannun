/** SOFTM-REGION-ENTRY START 날짜:20260913 : 위치를 못 찾은 방문자가 전국 지도 대신 직접 정한 지역에서 탐색하도록 지원 */
(function(root){
 'use strict';
 const key='careRecentRegion:v1',maxAge=30*24*60*60*1000;
 let adapter,panel,waiting=false,manual=false,manualMode='viewport',restored='';
 function valid(record,rows,now=Date.now()){
  return record?.version===1&&['region','viewport'].includes(record.mode)&&Number.isFinite(record.savedAt)&&record.savedAt<=now&&now-record.savedAt<=maxAge
   &&Number.isFinite(record.lat)&&record.lat>=33&&record.lat<=39&&Number.isFinite(record.lng)&&record.lng>=124&&record.lng<=132
   &&Number.isInteger(record.zoom)&&record.zoom>=7&&record.zoom<=19&&(record.mode!=='viewport'||record.zoom>=11)
   &&typeof record.province==='string'&&typeof record.city==='string'&&!!record.city
   &&rows.some(row=>row.p===record.province&&row.c===record.city);
 }
 function read(rows,storage,now=Date.now()){
  try{const record=JSON.parse((storage||root.localStorage).getItem(key)||'null');return valid(record,rows,now)?record:null}catch{return null}
 }
 function save(record,rows,storage,now=Date.now()){
  const value={...record,version:1,savedAt:now};
  if(!valid(value,rows,now))return false;
  try{(storage||root.localStorage).setItem(key,JSON.stringify(value));return true}catch{return false}
 }
 function sync(){
  if(!panel)return;
  const province=panel.querySelector('[data-region-province]'),city=panel.querySelector('[data-region-city]');
  province.innerHTML=adapter.province.innerHTML;province.value=adapter.province.value;
  province.options[0].textContent='시도를 선택해 주세요';
  updateDistricts(adapter.city.value);
 }
 function updateDistricts(value=''){
  const p=panel.querySelector('[data-region-province]').value,city=panel.querySelector('[data-region-city]');
  city.replaceChildren(new Option('시군구를 선택해 주세요',''));
  if(p)for(const name of adapter.districts(p))city.add(new Option(name,name));
  city.value=value;city.disabled=!p;
  panel.querySelector('[data-region-search]').disabled=!p||!city.value;
 }
 function show(){if(!panel||panel.open)return;sync();panel.showModal()}
 function hide(){root.document.body.classList.remove('care-region-pending');if(panel?.open)panel.close()}
 function mount(config){
  adapter=config;panel=root.document.createElement('dialog');panel.className='care-region-entry';
  panel.setAttribute('aria-label','지역 선택');
  panel.innerHTML='<div><h2>지역 선택</h2><label>시도<select data-region-province></select></label><label>시군구<select data-region-city></select></label><button type="button" data-region-search>이 지역 기관 찾기</button><button type="button" data-region-close>취소</button></div>';
  root.document.body.append(panel);
  const province=panel.querySelector('[data-region-province]'),city=panel.querySelector('[data-region-city]'),apply=panel.querySelector('[data-region-search]');
  province.onchange=()=>updateDistricts();
  city.onchange=()=>apply.disabled=!province.value||!city.value;
  apply.onclick=()=>{
   if(!province.value||!city.value)return;
   config.cancel();config.province.value=province.value;config.updateCities();config.city.value=city.value;
   hide();config.search();
  };
  panel.querySelector('[data-region-close]').onclick=hide;
 }
 root.CareRegionEntry={key,valid,read,save,mount,show,hide,sync,waiting:()=>waiting,markManual(mode='viewport'){manual=true;manualMode=mode;restored=''},manual:()=>manual,mode:()=>manualMode,
  automatic(){manual=false;restored=''},restoreLabel(label){restored=label;manual=false},label:()=>restored};
})(globalThis);
/** SOFTM-REGION-ENTRY END */
