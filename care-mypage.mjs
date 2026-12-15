import {finishLoading} from './care-shell.mjs';
import {activityApi} from './care-share-activity.mjs';
import {escapeHtml as esc} from './care-photos-common.js';
const host=document.getElementById('hcContent');let items=[],kind='detail';
const links=new Map(),details=new Map(),ready=new Map();
const storageKey=id=>'hc-share-link-v2:'+id;
function cached(id){try{return sessionStorage.getItem(storageKey(id));}catch{return null;}}
function remember(id,url){try{sessionStorage.setItem(storageKey(id),url);}catch{}}
function forget(id){try{sessionStorage.removeItem(storageKey(id));}catch{}ready.delete(id);links.delete(id);details.delete(id);}
const active=r=>!r.revoked_at&&r.expires_at*1000>Date.now();
const labels={detail:'상세',basket:'담은기관',family:'가족공유'},delivery={prepared:'링크 생성',copied:'링크 복사',shared:'공유 창 전달',cancelled:'공유 취소',failed:'공유 실패'};
function paint(){const rows=items.filter(r=>r.kind===kind);host.innerHTML=`<div class="mypage-tabs" role="tablist" aria-label="공유 종류">${Object.entries(labels).map(([key,label])=>`<button type="button" role="tab" aria-selected="${kind===key}" data-kind="${key}">${label} <span>${items.filter(r=>r.kind===key).length}</span></button>`).join('')}</div><p class="hc-help">링크 방문 횟수이며 사람 수나 실제 상담 수를 의미하지 않습니다. 비로그인 기록은 이 브라우저에서 확인할 수 있습니다.</p><section role="tabpanel" aria-label="${labels[kind]} 공유목록">${rows.length?rows.map(r=>`<article class="mypage-row"><div><h2>${active(r)?`<button type="button" data-open="${esc(r.id)}">${esc(r.title)}</button>`:esc(r.title)}</h2><p data-summary="${esc(r.id)}">${esc(r.title)}</p><p>${new Date(r.created_at*1000).toLocaleDateString('ko-KR')} · ${delivery[r.delivery]||'링크 생성'}</p><small>${r.revoked_at?'공유 중단':r.expires_at*1000<Date.now()?'만료됨':new Date(r.expires_at*1000).toLocaleDateString('ko-KR')+' 만료'}${r.viewed_at?' · 최근 방문 '+new Date(r.viewed_at*1000).toLocaleDateString('ko-KR'):''}</small></div><div class="mypage-count"><strong>${r.visits??'—'}</strong><span>방문</span></div>${!r.revoked_at&&r.expires_at*1000>Date.now()?`<button type="button" data-open="${esc(r.id)}">다시 보기</button><button type="button" data-copy="${esc(r.id)}">링크 복사</button><button type="button" data-share="${esc(r.id)}">다시 공유</button><button type="button" data-revoke="${r.id}">공유 중단</button>`:''}</article>`).join(''):'<p class="hc-card">아직 공유 기록이 없습니다.</p>'}</section>`;
 host.querySelectorAll('[data-summary]').forEach(el=>{const r=items.find(x=>x.id===el.dataset.summary);void summary(r).then(t=>{el.textContent=t;}).catch(()=>{});});
 host.querySelectorAll('[data-copy],[data-share]').forEach(b=>{const id=b.dataset.copy||b.dataset.share;b.disabled=!ready.has(id);});
 host.querySelectorAll('[data-open],[data-copy],[data-share]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{const id=b.dataset.open||b.dataset.copy||b.dataset.share,r=items.find(x=>x.id===id),url=b.dataset.open?await shareUrl(r):ready.get(id);if(!active(r)||!url)throw Error('공유 링크를 확인할 수 없습니다.');if(b.dataset.open){location.assign(url);return;}if(b.dataset.share&&navigator.share){await navigator.share({title:r.title,url});}else{await navigator.clipboard.writeText(url);document.getElementById('hcStatus').textContent='링크를 복사했습니다.';}}catch(e){if(e.name!=='AbortError')document.getElementById('hcStatus').textContent=e.message;}finally{b.disabled=false;}});
 host.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{kind=b.dataset.kind;paint();host.querySelector(`[data-kind="${kind}"]`).focus();});host.querySelectorAll('[data-revoke]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await activityApi('/api/activity/shares/'+b.dataset.revoke,{method:'DELETE'});forget(b.dataset.revoke);await load();}catch(e){document.getElementById('hcStatus').textContent=e.message;b.disabled=false;}});
}
async function publicNames(target){
 if(!target)return [];
 const params=new URL(target,location.href).searchParams,type=params.get('type');
 const ids=params.has('id')?[params.get('id')]:(params.get('basket')||'').replace(/^v1\./,'').split(',').filter(Boolean);
 if(!type||!ids.length)return [];
 const rows=await globalThis.CareData.category(type),names=new Map(rows.map(row=>[String(row.i),row.n]));
 return ids.map(id=>names.get(id)||'기관명 확인 불가 ('+id+')');
}
function detail(r){if(!details.has(r.id))details.set(r.id,activityApi('/api/activity/shares/'+encodeURIComponent(r.id)).catch(e=>{details.delete(r.id);throw e;}));return details.get(r.id);}
async function summary(r){
 const d=await detail(r);
 const names=r.kind==='family'?(d.payload?.records||[]).map(x=>x.name).filter(Boolean):await publicNames(d.target);
 return (names.join(' · ')||r.title)+' — '+({detail:'기관 상세정보',basket:'담은기관 목록',family:'기관 비교 · 상담 질문 · 방문 점검'}[r.kind]);
}
async function shareUrl(r){
 if(!active(r))throw Error('만료되었거나 중단된 공유입니다.');
 if(!links.has(r.id))links.set(r.id,(async()=>{const d=await detail(r);if(!active(d))throw Error('만료되었거나 중단된 공유입니다.');const url=d.url||cached(r.id)||(await activityApi('/api/activity/shares/'+encodeURIComponent(r.id)+'/reissue',{method:'POST',body:{}})).url;const parsed=new URL(url,location.href);if(parsed.origin!==location.origin)throw Error('잘못된 공유 주소입니다.');remember(r.id,parsed.href);return parsed.href;})().catch(e=>{links.delete(r.id);throw e;}));
 return links.get(r.id);
}
async function load(){items=await activityApi('/api/activity/shares');ready.clear();details.clear();links.clear();paint();await Promise.allSettled(items.filter(active).map(async r=>{const url=await shareUrl(r);ready.set(r.id,url);for(const b of host.querySelectorAll('[data-copy],[data-share]'))if((b.dataset.copy||b.dataset.share)===r.id)b.disabled=false;}));}
try{await load();}catch(e){host.textContent=e.message;const button=document.createElement('button');button.textContent='다시 불러오기';button.onclick=()=>location.reload();host.append(button);}finally{finishLoading();}
