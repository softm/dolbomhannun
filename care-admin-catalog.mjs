import {api,currentSession} from './care-member-api.mjs';
import {LABELS} from './care-workspace.mjs';
import {registrationDetailUrl} from './care-registration-link.mjs';
import {escapeHtml as esc} from './care-photos-common.js';
const states={draft:'작성 중',pending:'심사 대기',approved:'승인 완료',needs_info:'보완 요청',rejected:'반려',none:'미가입'};
const townOf=row=>String(row.a||'').match(/(?:^|[\s(,])([가-힣0-9·]+(?:읍|면|동))(?:[\s),]|$)/)?.[1]||'';
const options=(values,label)=>'<option value="">'+label+'</option>'+[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko')).map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('');
const detail=row=>'care-facility.html?'+new URLSearchParams({type:row.type,id:row.code});
let mui;
async function gridLib(){
 return mui??=Promise.all([import('https://esm.sh/react@18.3.1'),import('https://esm.sh/react-dom@18.3.1/client?deps=react@18.3.1'),import('https://esm.sh/@mui/x-data-grid@7.29.0?deps=react@18.3.1,react-dom@18.3.1,@mui/material@5.16.14')]).then(([React,dom,grid])=>({h:React.createElement,createRoot:dom.createRoot,DataGrid:grid.DataGrid})).catch(error=>{mui=null;throw error;});
}
export async function mountAdminCatalog(host){
 const owner=currentSession()?.user?.id;
 const alive=()=>host.isConnected&&currentSession()?.isAdmin&&currentSession()?.user?.id===owner;
 host.innerHTML=`<section class="hc-card white"><h2>전체 기관 조회</h2><form class="hc-form"><div class="hc-two"><label>기관 유형<select name="type"><option value="">전체 유형</option>${Object.entries(LABELS).map(([k,v])=>`<option value="${esc(k)}">${esc(v)}</option>`).join('')}</select></label><label>가입 상태<select name="state"><option value="">전체 상태</option>${Object.entries(states).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label><label>시도<select name="province"><option value="">전체 시도</option></select></label><label>시군구<select name="city"><option value="">전체 시군구</option></select></label><label>읍면동<select name="town"><option value="">전체 읍면동</option></select></label><label>기관명·기관번호·주소<input name="q" placeholder="검색어"></label></div><button type="submit">조회</button></form><p data-status role="status"></p><div data-grid style="min-height:420px;width:100%"></div></section>`;
 const form=host.querySelector('form'),status=host.querySelector('[data-status]'),grid=host.querySelector('[data-grid]');let rows=[],root=null,lib=null,revision=0;
 function baseRows(){return rows.filter(r=>!form.elements.type.value||r.type===form.elements.type.value);}
 function fill(select,values,label){const old=select.value;select.innerHTML=options(values,label);if([...select.options].some(o=>o.value===old))select.value=old;}
 function regionOptions(){const p=form.elements.province,c=form.elements.city,t=form.elements.town,base=baseRows();fill(p,base.map(r=>r.province),'전체 시도');fill(c,base.filter(r=>!p.value||r.province===p.value).map(r=>r.city),'전체 시군구');fill(t,base.filter(r=>(!p.value||r.province===p.value)&&(!c.value||r.city===c.value)).map(r=>r.town),'전체 읍면동');}
 function native(items){let page=0;const paint=()=>{const start=page*50;grid.innerHTML=`<div style="overflow:auto"><table class="hc-table"><thead><tr><th>기관명</th><th>기관 유형</th><th>기관번호</th><th>주소</th><th>가입 상태</th></tr></thead><tbody>${items.slice(start,start+50).map(r=>`<tr><td><a href="${esc(detail(r))}" target="_blank" rel="noopener noreferrer">${esc(r.name)} ↗</a></td><td>${esc(r.label)}</td><td>${esc(r.code)}</td><td>${esc(r.address)}</td><td>${esc(r.stateLabel)}</td></tr>`).join('')}</tbody></table></div><div class="hc-actions"><button data-prev ${page===0?'disabled':''}>이전</button><span>${page+1} / ${Math.max(1,Math.ceil(items.length/50))}</span><button data-next ${start+50>=items.length?'disabled':''}>다음</button></div>`;grid.querySelector('[data-prev]').onclick=()=>{page--;paint();};grid.querySelector('[data-next]').onclick=()=>{page++;paint();};};paint();}
 async function render(){const token=++revision,params=Object.fromEntries(new FormData(form)),q=params.q.trim().toLowerCase();const items=baseRows().filter(r=>(!params.state||r.state===params.state)&&(!params.province||r.province===params.province)&&(!params.city||r.city===params.city)&&(!params.town||r.town===params.town)&&(!q||[r.name,r.code,r.address].some(v=>String(v).toLowerCase().includes(q))));status.textContent=`조회 결과 ${items.length.toLocaleString('ko-KR')}건`;
  try{lib??=await gridLib();if(!alive()||token!==revision)return;const {h,createRoot,DataGrid}=lib;if(!root){grid.replaceChildren();root=createRoot(grid);}grid.style.height='620px';root.render(h(DataGrid,{rows:items,columns:[{field:'name',headerName:'기관명 (상세보기)',minWidth:210,flex:1,renderCell:p=>h('a',{href:detail(p.row),target:'_blank',rel:'noopener noreferrer'},p.value+' ↗')},{field:'label',headerName:'기관 유형',width:150},{field:'code',headerName:'기관번호',width:145},{field:'address',headerName:'주소',minWidth:260,flex:1},{field:'stateLabel',headerName:'가입 상태',width:120}],initialState:{pagination:{paginationModel:{page:0,pageSize:50}}},pageSizeOptions:[25,50,100],disableRowSelectionOnClick:true,localeText:{noRowsLabel:'조회 결과 없음',footerRowSelected:count=>count+'개 선택'}}));}
  catch{if(alive()&&token===revision){status.textContent+=' · 기본 표로 표시';native(items);}}
 }
 form.onsubmit=e=>{e.preventDefault();void render();};for(const name of ['type','province','city','town','state'])form.elements[name].onchange=()=>{if(name==='type'||name==='province'||name==='city')regionOptions();void render();};
 status.textContent='전국 기관 자료 불러오는 중…';
 try{
  const registrations=[];let offset=0;while(offset!==null){const result=await api('/api/admin/registered-institutions?offset='+offset);registrations.push(...result.items);offset=result.nextOffset;if(!alive())return;}
  const byKey=new Map();for(const r of registrations){const url=registrationDetailUrl(r);if(!url)continue;const p=new URL(url,location.href).searchParams,key=p.get('type')+':'+p.get('id');if(!byKey.has(key)||r.status==='approved')byKey.set(key,r.status);}
  const groups=await Promise.all(Object.entries(LABELS).map(async ([type,label])=>(await CareData.category(type)).map(r=>{const code=String(r.i),id=type+':'+code,state=byKey.get(id)||'none';return {id,type,label,code,name:r.n||'',address:r.a||'',province:r.p||'',city:r.c||'',town:townOf(r),state,stateLabel:states[state]||state};})));
  if(!alive())return;rows=groups.flat();regionOptions();await render();
 }catch(error){if(alive())status.textContent=error.message;}
}
