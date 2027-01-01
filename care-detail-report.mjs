import {evaluationsFor,evaluationHtml} from './care-evaluation-history.mjs';
import {facilityDetailHtml,sortDetailPhotos} from './care-detail-content.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function loadReportParts(row,{type,serviceCode,sourceDate,source}={},api=globalThis.NhisStaticData){
 if(source!=='nhis')return null;
 if(!api)throw Error('기관 자료 조회 기능을 사용할 수 없습니다.');
 const [payload,evaluations,photoData]=await Promise.all([api.detail(row.i,serviceCode),api.evaluations(row.i),api.photos?api.photos(row.i,serviceCode||row.t).catch(()=>null):null]);
 return {...facilityDetailHtml(row,{...payload,evaluations},{type,serviceCode,sourceDate}),evaluation:evaluationsFor(row,type,evaluations)[0],photos:sortDetailPhotos(photoData?.photos||[])};
}
function photoHtml(photos=[],hero=false){
 const valid=photos.filter(p=>/^https:\/\//i.test(p.url||p.thumbnailUrl||'')).slice(0,hero?1:6);
 return valid.length?'<div style="display:grid;grid-template-columns:repeat('+(hero?1:2)+',minmax(0,1fr));gap:12px">'+valid.map(p=>'<figure style="margin:0"><img referrerpolicy="no-referrer" style="width:100%;height:'+(hero?220:180)+'px;object-fit:cover" src="'+esc(p.url||p.thumbnailUrl)+'" alt="'+esc(p.title||'기관 사진')+'"><figcaption>'+esc(p.title||'기관 사진')+'</figcaption></figure>').join('')+'</div>':'';
}
export function reportHtml(row,parts,{sourceDate,source}={}){
 const section=(title,body)=>body?'<section class="hc-family-section"><div class="hc-family-section-title"><h2>'+esc(title)+'</h2></div>'+body+'</section>':'';
 return '<header style="border-top:5px solid #176c58;padding:12px 0"><p style="font-weight:700;color:#176c58">돌봄한눈 · 기관 상세 보고서</p>'+photoHtml(parts?.photos,true)+'<h1>'+esc(row.n)+'</h1><p>'+esc(row.tn)+' · '+esc(row.a)+'</p><p>기관 상세 보고서 · '+esc(new Date().toLocaleDateString('ko-KR'))+'</p></header>'+
 (source==='nhis' ? globalThis.CareFiveA?.detail(row)||'' : '')+
 (parts?section('핵심 정보',parts.capacityTop)+section('가족의 기관 선택',parts.evaluation?'<div class="care-evaluation-history">'+evaluationHtml(parts.evaluation)+'</div>':'')+section('이용 현황',parts.capacityBody)+section('돌봄 인력',parts.staffBody)+section('시설 현황',parts.facilityBody)+section('프로그램',parts.programBody)+section('공개 비급여',parts.nonCoveredBody)+section('위치와 방문 경로','<p>'+esc(row.a||'주소 미확인')+'</p><p>네이버 지도: https://map.naver.com/p/search/'+esc(encodeURIComponent(row.a||row.n))+'</p>')+section('운영 및 연락처',parts.contact)+section('기관 등록사진',photoHtml(parts.photos?.slice(1))):section('공개 기관정보','<p>기관 유형: '+esc(row.tn||'미확인')+'</p><p>주소: '+esc(row.a||'미확인')+'</p>'))+
 '<footer>돌봄한눈 · '+esc(source==='nhis'?'국민건강보험공단':'공개 기관자료')+' · 자료 기준 '+esc(parts?.collected||sourceDate||'미확인')+'</footer>';
}
export async function prepareDetailReport(row,options){
 const parts=await loadReportParts(row,options);
 const node=document.createElement('div');node.className='hc-family-detail care-detail-report-document';node.style.cssText='color:#173f36;background:white;font-size:15px;line-height:1.5';node.innerHTML=reportHtml(row,parts,options);
 node.querySelectorAll('button,[role="button"],[role="status"],.hc-facility-detail-loading,nav,iframe').forEach(el=>el.remove());
 node.querySelectorAll('details').forEach(el=>el.open=true);
 node.querySelectorAll('section').forEach(el=>{el.style.cssText+=';margin:0 0 12px;padding:12px;border:1px solid #dce6e2;border-radius:10px;box-shadow:none';});
 node.querySelectorAll('table').forEach(el=>{el.style.cssText+=';width:100%;table-layout:auto;font-size:13px';});
 node.querySelectorAll('img').forEach(el=>{el.loading='eager';});
 return node;
}
export async function openDetailReport(row,options){
 await import('./care-route-report.js?v=20261228-file');
 globalThis.CareRouteReport.open(null,[row],{...options,title:'기관 상세 보고서',description:'조회한 기관 공개자료를 보고서로 저장합니다.',prepareCapture:()=>prepareDetailReport(row,options)});
}
