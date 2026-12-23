/** 웹과 데이터 저장소의 배포 주소를 분리합니다. */
(function(root){
 'use strict';
 const dataBase='https://softm.github.io/homecare-nationwide-care-services-map/data/';
 function dataUrl(path){return new URL(String(path).replace(/^\/?data\//,''),dataBase).href;}
 root.CareWebConfig=Object.freeze({dataBase,dataUrl});
})(globalThis);

// Guest selections persist across visits; account workspace data stays session-scoped.
(function(root){
 const basketKey=key=>/^(careSavedState:|careCompare:|careCompareRemoved:|careCompareActive:)/.test(key);
 const guest=()=>{try{return !root.sessionStorage.getItem('careWorkspaceOwner')}catch{return true}};
 const localGet=key=>{try{return root.localStorage.getItem(key)}catch{return null}};
 const localSet=(key,value)=>{try{root.localStorage.setItem(key,value)}catch{}};
 const storage={
  get length(){return root.sessionStorage.length},key:i=>root.sessionStorage.key(i),
  getItem(key){if(basketKey(key)&&guest()){const saved=localGet(key);if(saved!==null)return saved;const old=root.sessionStorage.getItem(key);if(old!==null)localSet(key,old);return old}return root.sessionStorage.getItem(key)},
  setItem(key,value){const changed=/^careCompare(?:Removed|Active)?:/.test(key)&&this.getItem(key)!==String(value);root.sessionStorage.setItem(key,value);if(basketKey(key)&&guest())localSet(key,value);if(changed)root.dispatchEvent(new CustomEvent('care:workspace-change'))},
  removeItem(key){root.sessionStorage.removeItem(key);if(basketKey(key)&&guest())try{root.localStorage.removeItem(key)}catch{}}
 };
 const costKey='careGuestCost:v1';
 const valid=value=>value&&['','1','2','3','4','5','cognitive'].includes(value.grade)&&['','general','reduced40','reduced60','exempt'].includes(value.burden);
 const readCost=()=>{if(!guest())return {};try{const value=JSON.parse(localGet(costKey));return valid(value)?{grade:value.grade,burden:value.burden}:{}}catch{return {}}};
 const saveCost=value=>{if(!guest()||!valid(value)||value.example)return;const next=JSON.stringify({grade:value.grade,burden:value.burden});if(localGet(costKey)===next)return;localSet(costKey,next);root.dispatchEvent(new CustomEvent('care:guest-cost',{detail:readCost()}))};
 root.CareGuestStorage={storage,guest,readCost,saveCost};
 root.addEventListener?.('storage',event=>{if(event.key===costKey&&guest())root.dispatchEvent(new CustomEvent('care:guest-cost',{detail:readCost()}))});
})(globalThis);

// Cloudflare Web Analytics — 운영 웹에서만 한 번 로드하고 로그인 콜백은 제외합니다.
(function(root){
 const doc=root.document, url=root.location;
 if(!doc||url?.origin!=='https://dolbomhannun.kr'||url.pathname==='/auth-callback.html')return;
 function install(){
  if(doc.querySelector('script[data-cf-beacon],script[src^="https://static.cloudflareinsights.com/beacon.min.js"]'))return;
  const beacon=doc.createElement('script');
  beacon.type='module';
  beacon.src='https://static.cloudflareinsights.com/beacon.min.js';
  beacon.setAttribute('data-cf-beacon',JSON.stringify({token:'e785b6e73aae445980ea58a64ecc9059'}));
  doc.body.appendChild(beacon);
 }
 if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',install,{once:true});
 else install();
})(globalThis);
