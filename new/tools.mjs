import {mapIcon,openMapReport,shareCollectionLink,createCollectionShareUrl} from './map-0.4.68.mjs'
import {type,label,code,key,hospital,withCost,canCompareStaff,facilityUrl,officialUrl} from './profile.mjs?v=20261231'
import {mountEvaluation} from '../care-evaluation-history.mjs'
import {facilityDetailHtml,bindProgramSelect,bindStaffCharts} from '../care-detail-content.mjs'

const $=id=>document.getElementById(id)
export function command(host,text,run,icon){
  const b=document.createElement('button')
  b.type='button'
  if(icon)b.append(mapIcon(document,icon))
  b.append(text)
  b.onclick=run
  host.append(b)
  return b
}
// A detail tool is a layer above the current institution. Returning from it keeps the detail open.
export function showTool(dialog){
  if(!dialog.open)dialog.showModal()
  else if(history.state?.careTool===dialog.id)return
  if(history.state?.heLayer!==1)return
  history.pushState({...history.state,careTool:dialog.id},'')
  const onBack=()=>{if(dialog.open)dialog.close()}
  window.addEventListener('popstate',onBack,{once:true})
  dialog.addEventListener('close',()=>{
    window.removeEventListener('popstate',onBack)
    if(!dialog.open&&history.state?.careTool===dialog.id)history.back()
  },{once:true})
}
function extra(title){
  const dialog=$('extra'),body=$('extraBody')
  $('extraTitle').textContent=title
  body.replaceChildren()
  showTool(dialog)
  dialog.scrollTop=0
  return body
}
export function costCalculator(row){
  const host=document.createElement('div')
  extra(row.n+' · 비용 계산').append(host)
  CareCostUI.mount(host,{service:type,institution:{id:row.i,name:row.n,serviceCodes:String(row.t||'').split(',')}})
}
export function sendLink(url,title){
  const body=extra(title)
  const field=document.createElement('input')
  field.readOnly=true;field.value=url;field.setAttribute('aria-label','공유 링크')
  field.onfocus=()=>field.select()
  const info=document.createElement('p')
  info.setAttribute('role','status')
  info.textContent='링크를 받은 사람은 공유한 공개 정보를 볼 수 있습니다.'
  body.append(field,info)
  command(body,'링크 복사',async()=>{
    try{await navigator.clipboard.writeText(url);info.textContent='링크를 복사했습니다.'}
    catch{field.select();info.textContent='선택한 주소를 직접 복사해 주세요.'}
  },'copy')
  if(navigator.share||window.HannunTextShare)command(body,'공유하기',async()=>{
    const result=await shareCollectionLink({url,title})
    if(result==='manual'){field.select();info.textContent='선택한 주소를 직접 복사해 주세요.'}
    if(result==='copied')info.textContent='링크를 복사했습니다.'
  },'share')
}
export function shareRows(rows,kind){
  const url=new URL('./',location.href)
  const link=new URL(createCollectionShareUrl(url.href,{site:'care-'+type,kind,ids:rows.map(key)}))
  link.searchParams.set('type',type)
  sendLink(link.href,label+' '+rows.length+'곳 공유')
}
const act=(id,label,icon,run)=>({id,label,icon,run})
export function detailTools(row,{details,navigate,position,total,notify,showPoint,sourceDate}){
  const launch=url=>window.open(url,'_blank','noopener')
  const official=act('official',hospital?'심평원 원문':'공단 원문','external',()=>launch(officialUrl(row)))
  const full=act('full','전체 상세','external',()=>location.assign(facilityUrl(row)))
  const copy=act('copy','주소 복사','copy',async()=>{
    try{await navigator.clipboard.writeText(row.a);notify('주소를 복사했습니다.')}
    catch{const input=document.createElement('input');input.readOnly=true;input.value=row.a;extra('주소 복사').append(input);input.select()}
  })
  copy.visible=!!row.a
  const share=act('share','공유','share',()=>{
    const url=new URL('./',location.href)
    url.search=new URLSearchParams({type,institution:row.i})
    sendLink(url.href,row.n+' 공유')
  })
  const operations={copy,full,official,map:act('locate','지도에서 보기','map',showPoint)}
  const drawer=(id,text,icon,render)=>act(id,text,icon,()=>{
    const body=extra(text)
    const heading=document.createElement('h3')
    heading.textContent=row.n;body.append(heading)
    const host=document.createElement('div')
    host.className='care-extra'
    body.append(host)
    try{render(host)}catch{host.textContent='세부 자료를 확인할 수 없습니다.'}
    command(body,'전체 상세에서 보기',full.run,'external')
  })
  if(!hospital){
    const history=details?.history||[]
    if(history.length||row.ev)operations.evaluation=drawer('evaluation','연도별 평가','report',host=>{
      mountEvaluation(host,row,type,history)
      if(host.hidden){host.hidden=false;host.textContent='영역별 점수 미공개'}
    })
    if(withCost)operations.cost=act('cost','비용 계산','price',()=>costCalculator(row))
    if(details?.detail){
      // Reuse the original escaped care renderers for the detailed content only.
      const view=()=>facilityDetailHtml(row,{...details,evaluations:history},{type,serviceCode:code(row),sourceDate})
      if(canCompareStaff)operations.staff=drawer('staff','인력 현황','users',host=>{
        host.innerHTML=view().staffBody
        bindStaffCharts(host)
      })
      if(details.detail.sections?.programs?.length||details.detail.officialPage?.tabs?.['17']?.programs?.length)
        operations.program=drawer('program','프로그램','list',host=>{
          host.innerHTML=view().programBody
          bindProgramSelect(host,details,code(row))
        })
      if(details.detail.sections?.nonCovered?.length)
        operations.fees=drawer('fees','비급여 내역','price',host=>{host.innerHTML=view().nonCoveredBody})
    }
  }
  const more=act('more','더보기','menu',m=>{
    const body=extra(row.n)
    const report=()=>{
      $('extra').close()
      const rows=m.sections.flatMap(s=>s.rows||[]).filter(r=>r.value!=null&&String(r.value).trim())
      openMapReport(document,{title:'기관 요약 보고서',items:[{name:m.title}],
        fields:[...m.metrics.map(t=>({label:t.label,value:()=>t.display})),...rows.map(t=>({label:t.label,value:()=>t.value}))],
        note:m.sections[0].note})
    }
    command(body,'요약 보고서 · PDF',report,'report')
    if(!hospital)command(body,'기관 상세 보고서',async()=>{
      $('extra').close()
      try{
        const {openDetailReport}=await import('../care-detail-report.mjs?v=20261225-streak2')
        await openDetailReport(row,{type,serviceCode:code(row),sourceDate,source:'nhis'})
      }catch{notify('기관 상세 보고서를 불러오지 못했습니다.')}
    },'report')
    for(const item of [official,full,operations.cost,operations.program,operations.fees,operations.map].filter(Boolean)){
      command(body,item.label,()=>{
        if(item===operations.cost||item===operations.program||item===operations.fees)return item.run()
        if(item===operations.map&&history.state?.careTool==='extra'){
          window.addEventListener('popstate',item.run,{once:true})
          $('extra').close()
        }else{$('extra').close();item.run()}
      },item.icon)
    }
  })
  const move=(delta,name,disabled)=>({...act(name,name==='previous'?'이전':'다음','chevron',()=>navigate(delta)),
    disabled,ariaLabel:(delta===1?'다음':'이전')+' 기관'})
  return {tools:[move(-1,'previous',position<1),move(1,'next',position<0||position+1>=total),share,more],operations}
}

export function comparisonFields(items){
  if(!items.length)return []
  const fields=items[0].metrics.map(({id,label},i)=>({label:({current:'현원',capacity:'정원'})[id]||label,value:r=>r.metrics[i].display}))
  if(items.some(r=>r.summary))fields.push({label:'집계 범위',value:r=>r.summary||'단일 급여'})
  if(items[0].metrics.some(t=>t.id==='current'))fields.push({
    label:'현원 수집일',value:r=>r.metrics.find(t=>t.id==='current')?.collectedOn||'미확인'
  })
  for(const title of ['제공 급여','급여별 정원·현원','계산상 남은자리','전화번호','지정일','요양보호사','사회복지사','간호사','간호조무사','직선거리']){
    const value=r=>r.sections.flatMap(s=>s.rows||[]).find(f=>f.label===title)?.value
    if(items.some(value))fields.push({label:title,value:r=>value(r)||'미확인'})
  }
  fields.push({label:'주소',value:r=>r.address})
  return fields
}
let sheetLoader
export async function excel(items,fields){
  if(!window.XLSX){
    sheetLoader??=new Promise((resolve,reject)=>{
      const script=document.createElement('script')
      script.src='https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'
      script.onload=resolve
      script.onerror=()=>{sheetLoader=null;script.remove();reject(Error('엑셀 도구를 불러올 수 없습니다.'))}
      document.head.append(script)
    })
    await sheetLoader
  }
  const x=window.XLSX,book=x.utils.book_new()
  const rows=[['기관명',...fields.map(f=>f.label)],...items.map(r=>[r.title,...fields.map(f=>String(f.value(r)??''))])]
  const sheet=x.utils.aoa_to_sheet(rows)
  sheet['!cols']=rows[0].map((_,i)=>({wch:i?22:34}))
  x.utils.book_append_sheet(book,sheet,'기관 비교')
  const {saveBlob}=await import('../care-member-api.mjs')
  return saveBlob(new Blob([x.write(book,{bookType:'xlsx',type:'array',compression:true})],
    {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),'돌봄한눈_기관비교.xlsx')
}
