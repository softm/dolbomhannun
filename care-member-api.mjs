/** SOFTM-MEMBERS START 날짜:20261120 : 브라우저에는 인증 토큰을 저장하지 않고 전용 계정 쿠키와 CSRF로 통신 */
export const API_BASE=typeof location!=='undefined'&&['localhost','127.0.0.1'].includes(location.hostname)?`${location.protocol}//${location.hostname}:8788`:'https://api.dolbomhannun.kr'; // SOFTM-DOMAIN-MIGRATION 날짜:20261124 : 새 공식 도메인에서 SameSite 회원 쿠키를 유지하도록 API도 같은 사이트로 이전
export const ACCOUNT_BASE='https://softm-hannun-account.softm.workers.dev';
let auth=null,sessionRevision=0,pendingSession=null;
export const currentSession=()=>auth;
export const ADMIN_PREVIEW_KEY='careAdminPreview:v1';
export function adminPreviewKey(){try{return sessionStorage.getItem(ADMIN_PREVIEW_KEY)||'';}catch{return '';}}
export function isAdminPreviewWindow(){return Boolean(adminPreviewKey())||(typeof location!=='undefined'&&new URLSearchParams(location.search).get('adminPreview')==='1');}
export function previewPage(path){const url=new URL(path,location.href);if(isAdminPreviewWindow())url.searchParams.set('adminPreview','1');return url.href;}
export async function returnFromAdminPreview(){
 if(adminPreviewKey()){
  try{if(!auth?.csrf)await refreshSession();if(auth?.csrf)await api('/api/auth/logout',{method:'POST',body:{}});}catch(error){if(error.status!==401)throw error;}
  sessionStorage.removeItem(ADMIN_PREVIEW_KEY);
  acceptSession(null);
 }
 if(window.opener&&!window.opener.closed){try{window.opener.focus();window.close();}catch{}}
 if(!window.closed)location.replace('care-mypage.html?tab=institutions');
}
export async function api(path,{method='GET',body,headers={},blob=false}={}) {
 const h=new Headers(headers);const preview=adminPreviewKey();if(isAdminPreviewWindow()&&!preview){const error=new Error('기관회원 임시 로그인이 만료되었습니다. 관리자 기관 목록으로 돌아가 주세요.');error.status=401;throw error;}if(preview)h.set('X-Care-Admin-Preview',preview); if(body&&!(body instanceof FormData)){h.set('Content-Type','application/json');body=JSON.stringify(body);}
 if(method!=='GET'&&auth?.csrf)h.set('X-CSRF-Token',auth.csrf);
 let response;try{response=await fetch(`${API_BASE}${path}`,{method,headers:h,body,credentials:'include',cache:'no-store',signal:AbortSignal.timeout(25000)});}catch{throw new Error('회원 서비스에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.');}
 if(blob&&response.ok)return response.blob();
 const result=await response.json().catch(()=>({}));
 if(!response.ok){const e=new Error(result.error?.message||'요청을 처리하지 못했습니다.');e.status=response.status;e.code=result.error?.code;throw e;}
 return result.data;
}
export function acceptSession(value) {sessionRevision++;auth=value;globalThis.dispatchEvent?.(new CustomEvent('care:session',{detail:auth}));return value;}
export function refreshSession() {
 if(pendingSession)return pendingSession;
 const revision=sessionRevision;
 pendingSession=(async()=>{try{const value=await api('/api/auth/session');if(isAdminPreviewWindow()&&(value?.adminPreview!==true||value?.isAdmin||value?.user?.kind!=='institution'))return revision===sessionRevision?acceptSession(null):auth;return revision===sessionRevision?acceptSession(value):auth;}catch(e){if(e.status===401)return revision===sessionRevision?acceptSession(null):auth;throw e;}finally{pendingSession=null;}})();
 return pendingSession;
}
export async function login(body){return acceptSession(await api('/api/auth/login',{method:'POST',body}));}
export async function signup(body){const value=await api('/api/auth/signup',{method:'POST',body});acceptSession(value);return value;}
export async function logout(){
 if(isAdminPreviewWindow())return returnFromAdminPreview();
 if(!auth?.csrf)await refreshSession();
 for(let attempt=0;auth;attempt++){
  if(!auth.csrf)throw new Error('로그인 상태를 확인할 수 없습니다.');
  try{
   await api('/api/auth/logout',{method:'POST',body:{}});
   break;
  }catch(error){
   if(error.status===401)break;
   // A login in another window can replace the cookie while this page retains the old CSRF token.
   if(attempt!==0||error.status!==403||error.code!=='csrf_invalid')throw error;
   await refreshSession();
  }
 }
 if(auth)acceptSession(null);
}
const SOCIAL_PROOF=/^[A-Za-z0-9_-]{43}$/;
const NATIVE_AUTH_STORAGE='careNativeAuth:v1';
const encodeSocialProof=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const nativeAndroidApp=()=>typeof navigator!=='undefined'&&navigator.userAgent.includes('AdMobNative/1')&&location.origin==='https://dolbomhannun.kr';
// Android 앱의 루트 지도 주소도 기존 복귀 주소 검사를 통과하도록 정규화한다.
export function nativeSearchReturn(value,origin) {
 try {
  const url=new URL(value||'/index.html',origin);
  if(url.origin!==origin||!['/','/index.html','/new/','/new/index.html'].includes(url.pathname))return '/index.html';
  for(const key of ['workspace','detail','institution','browse','match','photoInstitution','adminPreview'])url.searchParams.delete(key);
  return (url.pathname.startsWith('/new/')?'/new/index.html':'/index.html')+url.search;
 } catch {return '/index.html';}
}
async function finishSocial(code,verifier,returnTo,native=false) {
 if(!SOCIAL_PROOF.test(code)||!SOCIAL_PROOF.test(verifier))throw new Error('잘못된 인증 응답입니다.');
 const exchanged=await fetch(`${ACCOUNT_BASE}/api/connect/exchange`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({site:'homecare',origin:location.origin,code,verifier}),cache:'no-store'}),value=await exchanged.json().catch(()=>({}));
 if(!exchanged.ok||!SOCIAL_PROOF.test(value.accessToken||''))throw new Error(value.message||'한눈 계정 로그인을 완료하지 못했습니다.');
 const result=await api('/api/auth/common',{method:'POST',body:{accessToken:value.accessToken}});acceptSession(result);
 const destination=native?nativeSearchReturn(returnTo,location.origin):safeReturn(returnTo);
 const next=result.user.onboarding==='complete'?destination:`care-account.html?view=complete&return=${encodeURIComponent(destination)}`;
 if(native)location.replace(next);
 else location.href=next;
 return result;
}
export async function startSocial(provider,returnTo='care-account.html',{review=false}={}) {
 if(!['google','kakao','naver'].includes(provider))throw new Error('지원하지 않는 SNS 로그인입니다.');
 if(review&&(provider!=='naver'||nativeAndroidApp()||location.origin!=='https://dolbomhannun.kr'))throw new Error('검수 인증은 돌봄한눈 웹에서만 사용할 수 있습니다.');
 const nativeApp=nativeAndroidApp(),popup=nativeApp?null:window.open('about:blank','_blank','popup,width=480,height=780');
 if(!nativeApp&&!popup)throw new Error('로그인 팝업을 허용해 주세요.');
 try {
  const verifier=encodeSocialProof(crypto.getRandomValues(new Uint8Array(32))),challenge=encodeSocialProof(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)))),requestId=encodeSocialProof(crypto.getRandomValues(new Uint8Array(32)));
  const connect=new URL('/connect',ACCOUNT_BASE);connect.search=new URLSearchParams({site:'homecare',origin:location.origin,challenge,request:requestId,provider,...(review?{review:'1'}:{}),...(nativeApp?{transport:'android'}:{})});
  if(nativeApp){
   localStorage.setItem(NATIVE_AUTH_STORAGE,JSON.stringify({requestId,verifier,returnTo:nativeSearchReturn(returnTo,location.origin),createdAt:Date.now()}));
   location.assign(connect.href);
   return {nativePending:true};
  }
  const code=await new Promise((resolve,reject)=>{let settled=false,timer,watch;const cleanup=()=>{removeEventListener('message',receive);clearTimeout(timer);clearInterval(watch);};const stop=error=>{if(settled)return;settled=true;cleanup();try{popup.close();}catch{}reject(error);};const receive=event=>{if(event.source!==popup||event.origin!==new URL(ACCOUNT_BASE).origin||event.data?.type!=='softm:authorization'||event.data?.requestId!==requestId)return;settled=true;cleanup();resolve(event.data.code);};addEventListener('message',receive);timer=setTimeout(()=>stop(new Error('로그인 시간이 만료됐습니다.')),300000);watch=setInterval(()=>{if(popup.closed)stop(new Error('로그인 창이 닫혔습니다.'));},700);popup.location.assign(connect.href);});
  const result=await finishSocial(code,verifier,returnTo);try{popup.close();}catch{}return result;
 } catch(error) {try{popup.close();}catch{}throw error;}
}
export async function resumeNativeSocial() {
 const fields=new URLSearchParams(location.hash.slice(1));
 if(fields.get('nativeAuth')!=='1')return null;
 history.replaceState(null,'',location.pathname+location.search);
 let pending;try{pending=JSON.parse(localStorage.getItem(NATIVE_AUTH_STORAGE)||'null');}catch{pending=null;}
 localStorage.removeItem(NATIVE_AUTH_STORAGE);
 const request=fields.get('request'),code=fields.get('code'),error=fields.get('error');
 if(!pending||!SOCIAL_PROOF.test(pending.requestId)||pending.requestId!==request||!SOCIAL_PROOF.test(pending.verifier)||!Number.isFinite(pending.createdAt)||Date.now()-pending.createdAt<0||Date.now()-pending.createdAt>300000)throw new Error('로그인 요청이 만료됐습니다. 다시 시도해 주세요.');
 if(error==='cancelled')throw new Error('로그인을 취소했습니다.');
 if(error||!SOCIAL_PROOF.test(code))throw new Error('로그인을 완료하지 못했습니다. 다시 시도해 주세요.');
 return finishSocial(code,pending.verifier,pending.returnTo,true);
}
export function safeReturn(value){try{const url=new URL(value||'care-account.html',location.href);if(url.pathname==='/'&&url.origin===location.origin&&nativeAndroidApp())return nativeSearchReturn(url.href,location.origin);return url.origin===location.origin&&/\/(?:index|care-[\w-]+|institution-[\w-]+)\.html$/.test(url.pathname)?url.pathname+url.search+(url.pathname.endsWith('/care-account.html')&&url.hash==='#careRecipient'?'#careRecipient':''):'care-account.html';}catch{return 'care-account.html';}} // SOFTM-RECIPIENT-RETURN 날짜:20261121 : 로그인 뒤 명시적인 대상자 입력 위치만 보존하며 외부 주소와 기타 해시는 계속 차단
// Browser-managed downloads have no completion callback. Keep the local file
// available for a real tap after async rendering, even in an unbranded WebView.
function offerFile(blob,name,report){
 const dialog=document.createElement('dialog');
 dialog.className='care-file-actions';
 dialog.setAttribute('aria-label','파일 저장');
 dialog.style.cssText='box-sizing:border-box;width:min(420px,92vw);max-height:80vh;max-height:80dvh;overflow:auto;padding:18px;border:0;border-radius:18px;color:#153d37;background:white;margin:auto';
 const add=(tag,text)=>{
  const item=document.createElement(tag);
  item.textContent=text;
  dialog.append(item);
  return item;
 };
 const action=(tag,text)=>{
  const item=add(tag,text);
  item.style.cssText='display:flex;align-items:center;justify-content:center;width:100%;box-sizing:border-box;min-height:44px;margin:8px 0;border:1px solid #176c58;border-radius:10px;background:white;color:#176c58;font:inherit;text-decoration:none';
  return item;
 };
 add('strong',name).style.overflowWrap='anywhere';
 const status=add('p','파일이 준비됐습니다. 저장 방법을 선택해 주세요.');
 status.setAttribute('role','status');
 const url=URL.createObjectURL(blob);
 const save=action('a','기기에 다운로드');
 save.href=url;
 save.download=name;
 save.onclick=()=>{status.textContent='다운로드를 요청했습니다. 기기의 다운로드 목록을 확인해 주세요.'};
 try{
  const file=new File([blob],name,{type:blob.type.split(';')[0]});
  const payload={files:[file]};
  if(typeof navigator.share==='function'&&navigator.canShare?.(payload)){
   const share=action('button','파일 공유');
   share.style.background='#176c58';
   share.style.color='white';
   share.onclick=async()=>{
    share.disabled=true;
    try{
     await navigator.share(payload);
     status.textContent='공유할 앱으로 파일을 전달했습니다.';
    }catch(error){
     status.textContent=error.name==='AbortError'?'공유를 취소했습니다.':'공유할 수 없습니다. 다른 저장 방법을 선택해 주세요.';
    }finally{share.disabled=false}
   };
  }
 }catch{/* Older browsers can still use the direct link. */}
 if(report&&blob.type==='application/pdf'){
  const open=action('a','PDF 열기');
  open.href=url;open.target='_blank';open.rel='noopener noreferrer';
 }
 if(report&&blob.type==='image/png'){
  add('p','아래 이미지를 길게 눌러 저장할 수도 있습니다.');
  const img=add('img','');
  img.alt='보고서 미리보기';img.src=url;
  img.style.cssText='width:100%;height:auto;display:block;-webkit-touch-callout:default;user-select:auto';
 }
 add('p','저장되지 않으면 앱 메뉴에서 외부 브라우저로 열고 파일을 다시 만들어 주세요.');
 action('button','닫기').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{
  dialog.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
 },{once:true});
 document.body.append(dialog);
 try{dialog.showModal()}catch(error){dialog.remove();URL.revokeObjectURL(url);throw error}
}

export async function saveBlob(blob,name,options={}){
 const nativeSave=typeof globalThis.hannunSaveFile==='function'
  ? globalThis.hannunSaveFile
  : /\bAdMobNative\/1\b/.test(globalThis.navigator?.userAgent||'') && typeof globalThis.prompt==='function'
   ? data=>globalThis.prompt('SOFTM_SAVE_FILE',JSON.stringify(data))==='saved'
   : null;
 if(nativeSave){
  if(blob.size>25*1024*1024)throw new Error('25MB 이하 파일을 저장할 수 있습니다.');
  const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('파일을 읽지 못했습니다.'));reader.readAsDataURL(blob);});
  if(!nativeSave({name,type:blob.type.split(';')[0],base64:data,...(options.share===true?{share:true}:{})}))throw new Error('파일 저장을 취소했거나 완료하지 못했습니다.');
  return '앱에 파일을 전달했습니다.';
 }
 const nav=globalThis.navigator;
 const mobile=/Android|iPhone|iPad|iPod|Mobile|Twitter|KAKAOTALK|FBAN|FBAV|Instagram|NAVER\(inapp|\bwv\b/i.test(nav?.userAgent||'')||(/Macintosh/.test(nav?.userAgent||'')&&nav.maxTouchPoints>1);
 if(mobile&&typeof globalThis.HTMLDialogElement?.prototype.showModal==='function'){
  offerFile(blob,name,options.share===true);
  return '파일 준비를 마쳤습니다. 다시 받으려면 형식을 선택해 주세요.';
 }
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=name;document.body.append(a);
 try{a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
 return '다운로드를 요청했습니다. 다운로드 목록을 확인해 주세요.';
}
export async function download(path,name){await saveBlob(await api(path,{blob:true}),name);}
/** SOFTM-MEMBERS END */
