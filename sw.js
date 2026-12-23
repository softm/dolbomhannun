importScripts('member-shell.js'); // SOFTM-MEMBERS 날짜:20261120 : 빌드가 생성한 정적 화면 의존성만 선캐시
const CACHE_NAME='hannun-pwa-shell-20261224-guardian9-brand1-'+self.HOMECARE_MEMBER_REVISION; // SOFTM-GUIDED-PWA 날짜:20261120 : 맞춤 비교 화면과 안전한 탐색 캐시 정책을 이전 셸과 구분해 즉시 갱신
const ROOT='./';
// 회원 화면의 첫 진입은 브라우저 HTTP 캐시보다 최신 배포본을 우선한다.
const freshMemberAsset=url=>/\/(?:care-mypage|care-account|institution-inbox|care-analysis|care-shell|care-workspace(?:-sync)?|care-guest-records|care-pages|care-records|care-web-config|guardian-entry|care-match(?:-dialog|-results|-evidence)?|care-matching-save|care-recommendation|care-recipient(?:-model)?|care-family-(?:ui|projection)|care-service-facts(?:-model|-editor)?|care-share|institution-portal)\.(?:html|mjs|js|css)$/.test(url.pathname);
// 맞춤찾기 진입 시 이전 HTML이 구버전 지도 모듈을 선택하지 않도록 HTTP 캐시를 건너뛴다.
const matchEntry=url=>url.searchParams.get('match')==='1' &&
 [new URL(ROOT,self.location.href).pathname,new URL('index.html',self.location.href).pathname].includes(url.pathname);
const isRuntimeData=url=>url.pathname.includes('/data/')||url.pathname.includes('/api/')||url.pathname.includes('/auth/')||url.pathname.endsWith('/auth-callback.html')||/\.(?:json|csv|gz|zip)(?:$|\?)/i.test(url.href);
// Never replay navigation, entry parameters, or fragments from the page resource list.
const staticVersion=url=>!url.hash&&(!url.search||/^\?v=[A-Za-z0-9_.-]{1,96}$/.test(url.search));
const sameOriginStatic=value=>{try{const url=new URL(value,self.location.href);return url.origin===self.location.origin&&staticVersion(url)&&!matchEntry(url)&&!isRuntimeData(url);}catch{return false;}};

self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll([ROOT,...self.HOMECARE_MEMBER_SHELL].map(path=>new Request(new URL(path,self.location.href),{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('hannun-pwa-shell-')&&key!==CACHE_NAME).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('message',event=>{
 if(event.data?.type!=='PRECACHE_URLS'||!Array.isArray(event.data.urls))return;
 const urls=[...new Set(event.data.urls)].filter(sameOriginStatic).slice(0,300);
 event.waitUntil(caches.open(CACHE_NAME).then(cache=>Promise.allSettled(urls.map(url=>cache.add(url)))));
});
self.addEventListener('fetch',event=>{
 const request=event.request;if(request.method!=='GET')return;
 const url=new URL(request.url);if(url.origin!==self.location.origin||isRuntimeData(url))return;
 /** SOFTM-GUIDED-PWA START 날짜:20261119 : 한 번 방문한 맞춤 비교 단계의 화면 구조를 오프라인에서도 같은 주소로 복원 */
 if(request.mode==='navigate'){
  const pageKey=`${url.origin}${url.pathname}`;
  event.respondWith(fetch(request,(freshMemberAsset(url)||matchEntry(url))?{cache:'reload'}:undefined).then(response=>{if(response.ok)caches.open(CACHE_NAME).then(cache=>cache.put(pageKey,response.clone()));return response;}).catch(()=>caches.match(pageKey).then(hit=>hit||caches.match(ROOT))));return; // SOFTM-NAV-CACHE-PRIVACY 날짜:20261120 : 주소·검색·좌표 쿼리를 캐시 키에 남기지 않고 같은 화면 셸만 경로별로 보관
 }
 /** SOFTM-GUIDED-PWA END */
 /** SOFTM-ASSET-VERSION START 날짜:20261121 : 새 CSS·모듈 버전을 이전 캐시로 바꾸지 않고 오프라인에서는 준비된 셸을 계속 사용 */
 event.respondWith(caches.open(CACHE_NAME).then(async cache=>{
  const bareKey=`${url.origin}${url.pathname}`,versioned=url.searchParams.has('v')&&staticVersion(url);
  if(freshMemberAsset(url)){
   try{const response=await fetch(request,{cache:'reload'});if(response.ok)await cache.put(versioned?request:bareKey,response.clone()).catch(()=>{});return response;}
   catch(error){const hit=await cache.match(request)||await cache.match(bareKey);if(hit)return hit;throw error;}
  }
  const cached=await cache.match(request,{ignoreSearch:!versioned});
  const refresh=fetch(request).then(async response=>{if(response.ok)await cache.put(versioned?request:bareKey,response.clone()).catch(()=>{});return response;});
  if(cached){event.waitUntil(refresh.catch(()=>{}));return cached;}
  return refresh.catch(async error=>{const fallback=await cache.match(bareKey);if(fallback)return fallback;throw error;});
 }));
 /** SOFTM-ASSET-VERSION END */
});

self.addEventListener('notificationclick',event=>{if(event.notification.tag!=='care-institution-consultation')return;event.notification.close();event.waitUntil(self.clients.openWindow(new URL('institution-inbox.html',self.location.href).href));});
