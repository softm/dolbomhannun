import {finishLoading} from './care-shell.mjs';
import {activityApi} from './care-share-activity.mjs';
import {escapeHtml as esc} from './care-photos-common.js';
const host=document.getElementById('hcContent');let items=[],kind='detail';
const labels={detail:'상세',basket:'담은기관',family:'가족공유'},delivery={prepared:'링크 생성',copied:'링크 복사',shared:'공유 창 전달',cancelled:'공유 취소',failed:'공유 실패'};
function paint(){const rows=items.filter(r=>r.kind===kind);host.innerHTML=`<div class="mypage-tabs" role="tablist" aria-label="공유 종류">${Object.entries(labels).map(([key,label])=>`<button type="button" role="tab" aria-selected="${kind===key}" data-kind="${key}">${label} <span>${items.filter(r=>r.kind===key).length}</span></button>`).join('')}</div><p class="hc-help">링크 방문 횟수이며 사람 수나 실제 상담 수를 의미하지 않습니다. 비로그인 기록은 이 브라우저에서 확인할 수 있습니다.</p><section role="tabpanel" aria-label="${labels[kind]} 공유목록">${rows.length?rows.map(r=>`<article class="mypage-row"><div><h2><button type="button" data-detail="${esc(r.id)}">${esc(r.title)}</button></h2><p>${new Date(r.created_at*1000).toLocaleDateString('ko-KR')} · ${delivery[r.delivery]||'링크 생성'}</p><small>${r.revoked_at?'공유 중단':r.expires_at*1000<Date.now()?'만료됨':new Date(r.expires_at*1000).toLocaleDateString('ko-KR')+' 만료'}${r.viewed_at?' · 최근 방문 '+new Date(r.viewed_at*1000).toLocaleDateString('ko-KR'):''}</small></div><div class="mypage-count"><strong>${r.visits??'—'}</strong><span>방문</span></div>${!r.revoked_at&&r.expires_at*1000>Date.now()?`<button type="button" data-link="${esc(r.id)}">다시 보기 · 링크 복사 · 공유</button><button type="button" data-revoke="${r.id}">공유 중단</button>`:''}</article>`).join(''):'<p class="hc-card">아직 공유 기록이 없습니다.</p>'}</section>`;
 host.querySelectorAll('[data-detail],[data-link]').forEach(b=>b.onclick=()=>openShare(b.dataset.detail||b.dataset.link).catch(e=>{document.getElementById('hcStatus').textContent=e.message;}));
 host.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{kind=b.dataset.kind;paint();host.querySelector(`[data-kind="${kind}"]`).focus();});host.querySelectorAll('[data-revoke]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await activityApi('/api/activity/shares/'+b.dataset.revoke,{method:'DELETE'});await load();}catch(e){document.getElementById('hcStatus').textContent=e.message;b.disabled=false;}});
}
async function publicNames(target){
 if(!target)return [];
 const params=new URL(target,location.href).searchParams,type=params.get('type');
 const ids=params.has('id')?[params.get('id')]:(params.get('basket')||'').replace(/^v1\./,'').split(',').filter(Boolean);
 if(!type||!ids.length)return [];
 const rows=await globalThis.CareData.category(type),names=new Map(rows.map(row=>[String(row.i),row.n]));
 return ids.map(id=>names.get(id)||'기관명 확인 불가 ('+id+')');
}
async function openShare(id){
 const path='/api/activity/shares/'+encodeURIComponent(id),r=await activityApi(path);
 const dialog=document.createElement('dialog');dialog.className='care-activity-dialog';
 const heading=document.createElement('h2');heading.textContent=r.title;dialog.append(heading);
 const info=document.createElement('p');info.textContent=(r.payload?.records||[]).map(x=>x.name).filter(Boolean).join(', ')||r.title;dialog.append(info);
 if(r.payload?.records?.length){
 const preview=document.createElement('section');
 for(const record of r.payload.records){
  const h=document.createElement('h3');h.textContent=record.name||record.institutionId;preview.append(h);
  for(const value of [record.notes,...(record.questions||[]).map(q=>[q.text,q.answer].filter(Boolean).join(' — ')),...(record.checklist||[]).map(q=>q.text)].filter(Boolean)){
   const p=document.createElement('p');p.textContent=value;preview.append(p);
  }
 }
 dialog.append(preview);
 }
 const status=document.createElement('p');status.setAttribute('role','status');dialog.append(status);
 const actions=document.createElement('div');dialog.append(actions);
 const add=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>Promise.resolve().then(fn).catch(e=>{status.textContent=e.message;});actions.append(b);return b;};
 add('닫기',()=>dialog.close());dialog.onclose=()=>dialog.remove();
 document.body.append(dialog);dialog.showModal();
 if(r.kind!=='family')publicNames(r.target).then(names=>{if(names.length)info.textContent=names.join(', ');}).catch(()=>{info.textContent=r.title+' · 기관 자료 조회 실패';});
 if(r.revoked_at||r.expires_at*1000<=Date.now()){status.textContent='만료되었거나 중단된 공유입니다.';return;}
 let url=r.url;
 const prepare=add('공유 링크 준비',async()=>{prepare.disabled=true;try{if(!url)url=(await activityApi(path+'/reissue',{method:'POST',body:{}})).url;
 const input=document.createElement('input');input.readOnly=true;input.value=url;input.setAttribute('aria-label','공유 링크');dialog.insertBefore(input,actions);
 const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='공유 화면 다시 보기';actions.append(link);
 add('링크 복사',async()=>{await navigator.clipboard.writeText(url);status.textContent='링크를 복사했습니다.';});
 if(navigator.share)add('다시 공유',()=>navigator.share({title:r.title,url}));
 prepare.remove();}finally{prepare.disabled=false;}});
}
async function load(){items=await activityApi('/api/activity/shares');paint();}
try{await load();}catch(e){host.textContent=e.message;const button=document.createElement('button');button.textContent='다시 불러오기';button.onclick=()=>location.reload();host.append(button);}finally{finishLoading();}
