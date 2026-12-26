import {api,currentSession} from './care-member-api.mjs';
import {LABELS} from './care-workspace.mjs';

const labels={'popup-card':'팝업 카드','popup-dock':'팝업 하단','full-card':'전체상세 카드','full-dock':'전체상세 하단'};
const number=n=>n.toLocaleString('ko-KR');
const percent=(n,d)=>d?(100*n/d).toFixed(1)+'%':'—';
export function mountFunnel(host){
 const owner=currentSession()?.user?.id;
 if(!owner||!currentSession()?.isAdmin)return;
 host.innerHTML=`<h2>상담 전환 분석</h2>
 <form><label>기간<select name="days"><option value="7">최근 7일</option><option value="30" selected>최근 30일</option><option value="90">최근 90일</option></select></label>
 <label>기관 소재지<select name="province"><option value="">전체 지역</option></select></label>
 <label>기관 유형<select name="type"><option value="">전체 유형</option></select></label>
 <button type="submit">조회</button></form>
 <p role="status"></p><div data-results></div>
 <p>한국 시간 기준으로 선택한 기간에 열린 신청창을 추적합니다. 신청률은 접수 건수를 열린 신청창 수로, 완료율은 최초 완료 건수를 접수 건수로 나눕니다. 기록 조회와 알림 재전송은 제외합니다.</p>`;
 const form=host.querySelector('form'),status=host.querySelector('[role=status]'),results=host.querySelector('[data-results]');
 let seq=0;
 async function load(){
  const ticket=++seq;
  const current=()=>ticket===seq&&host.contains(form)&&currentSession()?.user?.id===owner&&currentSession()?.isAdmin;
  results.replaceChildren();status.textContent='통계를 불러오고 있습니다.';
  try{
   const data=await api('/api/admin/consultation-funnel?'+new URLSearchParams(new FormData(form)));
   if(!current())return;
   for(const [name,options] of [['province',data.provinces],['type',data.types]]){
    const select=form.elements[name];
    if(select.length===1)for(const v of options)select.add(new Option(LABELS[v]||v,v));
   }
   const rows=data.rows, sum=k=>rows.reduce((n,r)=>n+r[k],0);
   const opened=sum('opened'),submitted=sum('submitted'),completed=sum('completed');
   const metrics=[['상담창 열기',number(opened)],['신청 접수',number(submitted)],['상담 완료',number(completed)],['신청률',percent(submitted,opened)],['접수 후 완료율',percent(completed,submitted)]];
   status.textContent=opened?`미완료 ${number(submitted-completed)}건 · ${new Date(data.end*1000).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})} 기준`:'해당 기간과 조건에 맞는 상담 기록이 없습니다.';
   const summary=document.createElement('div');summary.className='funnel-stats';
   for(const [name,value] of metrics){
    const cell=document.createElement('div'),count=document.createElement('strong');
    count.textContent=value;cell.append(name,count);summary.append(cell);
   }
   const scroll=document.createElement('div');scroll.className='funnel-table';
   scroll.innerHTML='<table><caption>진입 위치별 성과</caption><thead><tr><th>위치</th><th>열기</th><th>접수</th><th>완료</th><th>신청률</th><th>완료율</th></tr></thead><tbody></tbody></table>';
   for(const r of rows){
    const tr=scroll.querySelector('tbody').insertRow();
    for(const v of [labels[r.placement],number(r.opened),number(r.submitted),number(r.completed),percent(r.submitted,r.opened),percent(r.completed,r.submitted)])tr.insertCell().textContent=v;
   }
   results.append(summary,scroll);
   const social=document.createElement('section');
   results.append(social);
   try{
    const report=await api('/api/admin/social-funnel?days='+form.elements.days.value);
    if(current())socialTable(social,report.rows);
   }catch{if(current())social.textContent='SNS 집계를 불러오지 못했습니다.';}
  }catch{if(current())status.textContent='통계를 불러오지 못했습니다. 조회 버튼으로 다시 시도해 주세요.';}
 }
 form.onsubmit=e=>{e.preventDefault();void load();};
 form.onchange=load;
 void load();
}

function socialTable(host,rows){
 const names={fb:'페이스북',th:'스레드',bs:'블루스카이',ig:'인스타그램',yt:'유튜브',tt:'틱톡',pi:'핀터레스트'};
 host.innerHTML='<h3>SNS 유입과 상담 전환</h3><p>선택 기간에 추적 링크로 시작된 방문 기준입니다. 같은 탭에서 같은 코드로 30분 안에 재방문하면 한 번으로 셉니다. 각 단계는 방문당 최대 한 번 집계합니다. 신청 전환율은 접수한 방문 ÷ 전체 유입입니다. 지역·유형 필터는 위 통계에만 적용됩니다.</p><div class="funnel-table"><table><thead><tr><th>채널</th><th>유입</th><th>창 열기</th><th>접수</th><th>완료</th><th>신청 전환율</th></tr></thead><tbody></tbody></table></div>';
 const body=host.querySelector('tbody');
 for(const [key,name] of Object.entries(names)){
  const group=rows.filter(r=>r.code.startsWith(key));
  const sum=field=>group.reduce((n,r)=>n+r[field],0);
  const tr=body.insertRow();
  for(const value of [name,sum('visits'),sum('opened'),sum('submitted'),sum('completed'),percent(sum('submitted'),sum('visits'))])tr.insertCell().textContent=value;
 }
}
