import {loadFacts} from './care-service-facts.mjs?v=20261121-facts1';
import {escapeHtml as esc} from './care-photos-common.js?v=20260910-1';
import {records} from './care-workspace.mjs';
import {institutionEvidence,publicFeatures} from './care-match-evidence.mjs';

function detail(cell){
 const before=cell.published;
 const lines=[cell.detail,before&&before.source!=='상담 필요'&&[before.source,before.value,before.detail].filter(Boolean).join(' · ')].filter(Boolean);
 return lines.length?'<details><summary>조건·출처 보기</summary>'+lines.map(line=>'<p>'+esc(line)+'</p>').join('')+'</details>':'';
}
function button(id,text,question=''){
 return `<button type="button" data-match-record="${esc(id)}" data-match-topic="${esc(question)}">${esc(text)}</button>`;
}
function features(context,entry){
 const list=publicFeatures(context.input,entry);
 if(!list.length)return '';
 return '<p>공단 공개 특화서비스 · '+esc(context.report.featureDate||'기준일 미확인')+'</p>'+
 list.map(c=>esc(c.label)+' · '+(c.status==='confirmed'?'공개 목록 확인':'미확인')).join('<br>');
}
export function matchResults(context){
 const {input,report,rowById}=context,type=input.type;
 const entries=new Map(report.nearby.map(entry=>[String(entry.row.i),entry]));
 const facts=new Map(),requested=new Set();
 const entryFor=id=>entries.get(id)||{row:rowById.get(id),conditions:[]};
 function evidence(id,all=records()){
  return institutionEvidence(input,entryFor(id),facts.get(id),all.find(r=>r.key===type+':'+id));
 }
 function card(host,id){
  const checks=evidence(id);
  const known=checks.filter(c=>c.confirmed),pending=checks.filter(c=>!c.confirmed);
  host.innerHTML='<strong>이번 조건으로 확인할 내용</strong>'+features(context,entryFor(id))+
   known.map(c=>'<p>'+esc(c.q.label)+' · '+esc(c.value)+'<small>'+esc(c.source)+'</small></p>'+detail(c)).join('')+
   (pending.length?'<p>상담 필요 · '+pending.map(c=>esc(c.q.label)+(c.value.includes('재확인')?' ('+esc(c.value)+')':'')).join(', ')+'</p>':'')+
   pending.filter(c=>c.detail||c.source!=='상담 필요').map(c=>'<small>'+esc(c.q.label)+' · '+esc(c.source)+'</small>'+detail(c)).join('')+
   button(id,'상담 질문 보기 〉')+
   '<button type="button" class="gm-open" data-match-request="'+esc(id)+'">기관에 상담 신청하기 〉</button>';
 }
 function comparison(host,rows){
  const all=records();
  const cols=rows.map(row=>({row,id:String(row.i),items:evidence(String(row.i),all)}));
  const line=(label,render)=>'<tr><th scope="row">'+esc(label)+'</th>'+cols.map(col=>'<td>'+render(col)+'</td>').join('')+'</tr>';
  // Saved institutions can be outside the visible candidate page.
  if(type==='daycare'){
   const missing=cols.filter(c=>!facts.has(c.id)&&!requested.has(c.id)&&!document.querySelector('#analysisCards [data-service-facts-id="'+CSS.escape(c.id)+'"]'));
   if(missing.length)void Promise.all(missing.map(async ({id})=>{
    requested.add(id);
    const data=await loadFacts(id);
    if(data?.institutionId===id)facts.set(id,data);
   })).then(()=>{if(host.isConnected)comparison(host,rows);});
  }
  const publicRow=cols.some(c=>features(context,entryFor(c.id)))?line('공단 특화',c=>{
   const list=publicFeatures(input,entryFor(c.id));
   return list.map(q=>esc(q.label)+' · '+(q.status==='confirmed'?'확인':'미확인')).join('<br>')+'<small>'+esc(report.featureDate||'기준일 미확인')+'</small>';
  }):'';
  host.innerHTML='<h3>필요한 도움 비교</h3><p>미확인은 상담이 필요한 항목입니다. 항목을 누르면 해당 질문부터 열립니다.</p><div class="gm-scroll" tabindex="0"><table><thead><tr><th scope="col">확인 항목</th>'+
   cols.map(c=>'<th scope="col">'+esc(c.row.n)+'</th>').join('')+'</tr></thead><tbody>'+
   line('직선거리',c=>Number.isFinite(entries.get(c.id)?.distance)?entries.get(c.id).distance.toFixed(1)+' km':'미확인')+publicRow+
   input.priorities.map((q,i)=>line(q.label,c=>{
    const cell=c.items[i];
    return button(c.id,cell.value,q.id)+'<small>'+esc(cell.source)+'</small>'+detail(cell);
   })).join('')+'</tbody></table></div>';
 }
 function open(row,record,topic,onClose,detailUrl){
  const id=String(row.i);
  const rank=c=>Number(c.confirmed)*10+(/^(mobility|support|shuttle)/.test(c.q.id)?0:/^(schedule|availability)/.test(c.q.id)?1:2);
  const sorted=evidence(id).sort((a,b)=>rank(a)-rank(b));
  const dialog=document.createElement('dialog');
  dialog.className='gm-record';
  dialog.setAttribute('aria-label','맞춤 상담 기록');
  dialog.innerHTML='<header><strong>내 상담기록 · 기관에 전송되지 않습니다</strong><button type="button">닫기</button></header>';
  const frame=document.createElement('iframe');
  frame.title=record.name+' 상담 질문 및 답변';
  // Same-origin child reads only fixed question IDs, never a profile or free text.
  frame.matchPriorities={key:record.key,ids:[...new Set([topic,...sorted.map(c=>c.q.id)].filter(Boolean))]};
  frame.src='care-record.html?'+new URLSearchParams({key:record.key,embed:'1'});
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{dialog.remove();onClose();},{once:true});
  document.body.append(dialog);dialog.showModal();
  const panes=document.createElement('div');
  panes.className='gm-panes';dialog.append(panes);
  if(detailUrl){
   const toggle=document.createElement('button');
   toggle.type='button';toggle.textContent='기관 상세';
   dialog.querySelector('header').append(toggle);
   const detail=document.createElement('iframe');
   detail.loading='lazy';
   detail.title=record.name+' 기관 상세';detail.src=detailUrl;
   const resize=document.createElement('input');
   resize.type='range';resize.min=30;resize.max=65;resize.value=48;resize.setAttribute('aria-label','상세와 상담 화면 너비 조절');
   resize.oninput=()=>panes.style.setProperty('--detail',resize.value+'%');
   dialog.querySelector('header').append(resize);
   function layout(){
    const wide=matchMedia('(min-width:1024px)').matches;
    panes.classList.toggle('wide',wide);
    resize.hidden=!wide;toggle.hidden=wide;detail.hidden=!wide;frame.hidden=false;
    toggle.textContent='기관 상세';
   }
   layout();const media=matchMedia('(min-width:1024px)');media.addEventListener('change',layout);
   dialog.addEventListener('close',()=>media.removeEventListener('change',layout),{once:true});
   toggle.onclick=()=>{
    detail.hidden=!detail.hidden;frame.hidden=!detail.hidden;
    toggle.textContent=detail.hidden?'기관 상세':'질문으로 돌아가기';
   };
   panes.append(detail);
  }
  panes.append(frame);
 }
 return {card,comparison,open,updateFacts(id,data){if(type==='daycare'&&data?.institutionId===id)facts.set(id,data);else facts.delete(id);}};
}
