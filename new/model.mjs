import {verifiedOccupancy,collectionDay} from './occupancy.mjs?v=1'
import {sortDetailPhotos} from '../care-detail-content.mjs'
import {photoUrl,readJson} from '../care-photos-common.js'
import {evaluationsFor} from '../care-evaluation-history.mjs'

import {type,label,code,key,residential,hospital,canCompareStaff,withCost} from './profile.mjs?v=20261231'
export {type,code,key}
const valid=v=>['number','string'].includes(typeof v)&&/^\d+$/.test(String(v).trim())&&Number.isSafeInteger(+v)
const people=n=>valid(n)?Number(n)+'명':'미확인'
const line=(label,value,icon)=>({label,value,icon})
export function capacity(row,sections){
  const v=sections?.capacity
  const total=valid(row.z)&&+row.z>0?+row.z:valid(v?.capacity)&&+v.capacity>0?+v.capacity:null
  const current=v?.current
  const count=total&&valid(current?.male)&&valid(current?.female)?+current.male + +current.female:null
  return [total,count]
}
// NHIS only lists positive vacancies. A missing service is not evidence of zero.
// Use the open service's complete counts when available, including a verified zero.
export function remainingPlaces(r,sections,index){
  const [total,current]=capacity(r,sections)
  if(current!==null)return Math.max(0,total-current)
  const value=index?.[r.i+':'+code(r)]
  return Number.isSafeInteger(value)&&value>0&&(!total||value<=total)?value:null
}
// When the two files were collected on different days, never pair a newer
// headcount with an older vacancy. A single service cannot stand for a group.
function snapshotPlaces(row,total,known,legacy){
  if(known)return total?Math.max(0,total-known.value):null
  return String(row.t).includes(',')?null:legacy
}
export function indexedPlaces(row,vacancies,occupancy){
  const [total]=capacity(row)
  return snapshotPlaces(row,total,verifiedOccupancy(row,occupancy),remainingPlaces(row,null,vacancies))
}
export function photoModel(p){
  const url=photoUrl({url:p?.url})||photoUrl(p)
  return url?{url,alt:p.alt||p.title||'공단 등록사진',category:p.category,source:p.detailUrl}:null
}
export async function readCovers(rows){
  const manifest=await readJson(CareWebConfig.dataUrl('care-photos/manifest.json'))
  const config=manifest[type]
  const data=await readJson(CareWebConfig.dataUrl('care-photos/'+config.file+'?v='+encodeURIComponent(config.revision)))
  if(config.count!==rows.length||rows.some(r=>!Object.hasOwn(data,r.i)))throw Error('사진 자료 갱신 중')
  return data
}
export function describe(r,{index,occupancy,cover,details={},point,originDistance,sourceDate,actions,tools=[],operations={},vacancy,consultation}){
  const s=details.detail?.sections||{}
  const combined=String(r.t).includes(',')
  const [total]=capacity(r,combined?{}:s)
  const known=residential?verifiedOccupancy(r,occupancy,details):null
  const count=known?.value??null
  vacancy=snapshotPlaces(r,total,known,vacancy)
  const collected=known?'현원 기준 · '+known.day.replaceAll('-','.')+' 수집':''
  const grade=r.g?r.g+'등급':r.d>='2023-06-10'?'신설·미평가':'평가 미확인'
  const metric=(id,label,value)=>({id,label,display:value||'미확인'})
  const locality=metric('district','지역',r.c||r.p)
  const since=metric('since',hospital?'개설일':'지정일',r.d?.replaceAll('-','.'))
  const review=globalThis.CareDecisionSummary?.review(r,type)
  const questions={id:'check',title:'방문 전 확인',label:'확인',note:review?.note,
    rows:review?.verify.map(({label,detail})=>line(label,detail,'info'))}
  if(hospital)return {entityKey:key(r),contextKey:sourceDate,title:r.n,address:r.a,point,category:label,
    subtitle:[originDistance,r.a].filter(Boolean).join(' · '),
    metrics:[metric('type','구분','요양병원'),since,locality],
    badges:[{label:'의료기관',icon:'bed'}],photos:[],tools,
    sections:[{id:'home',label:'홈',title:'기본 정보',rows:[line('기관명',r.n,'bed'),line('개설일',r.d,'info')],
      note:'건강보험심사평가원 · 개설현황 '+sourceDate,actions:[operations.official].filter(Boolean)},
      questions,{id:'location',label:'위치',title:'위치',rows:[line('소재지',r.a,'map'),line('직선거리',originDistance,'locate')],
        actions:[operations.copy].filter(Boolean)}],actions:actions(r,null,point,false)}
  const ratings=evaluationsFor(r,type,details.history)
  const badges=[]
  const aCount=CareFiveA.count(r)
  if(consultation)badges.push({label:consultation,icon:'account',kind:'positive'})
  if(residential&&vacancy>0)badges.push({label:'계산상 '+vacancy+'자리',icon:'users',kind:'positive'})
  if(aCount>=5)badges.push({label:'장기우수',icon:'saved',kind:'award'})
  if(index?.hasFeature(r,'cognitive-daycare'))badges.push({label:'인지활동형',icon:'heart',kind:'positive'})
  if(index?.hasFeature(r,'dementia-daycare'))badges.push({label:'치매전담실',icon:'bed'})
  if(!badges.length)badges.push({label,icon:'users'})
  const facilities=[]
  for(const [id,label] of [['programRooms','프로그램실'],['trainingRooms','기능훈련실'],['cafeterias','식당'],['bathRooms','욕실'],['medicalRooms','의료·간호실'],['washRooms','세면장']]){
    const n=s.facilities?.[id]
    if(valid(n))facilities.push(line(label,n+'실','bed'))
  }
  for(const [id,label,summary] of [['careWorker','요양보호사',r.cw],['socialWorker','사회복지사',r.s],['nurse','간호사',r.rn],['nursingAssistant','간호조무사',r.na]]){
    const n=s.staff?.[id]??(r.staffMissing?null:summary)
    if(valid(n))facilities.push(line(label,people(n),'users'))
  }
  const evaluations=ratings.map(item=>line(item.evaluation||item.year+'년',[item.grade&&item.grade+'등급',Number.isFinite(item.score)?item.score+'점':''].filter(Boolean).join(' · '),'report'))
  if(!ratings.length&&(r.g||r.ey||r.d>='2023-06-10'))evaluations.push(line(r.ey?r.ey+'년 평가':'공단 평가',grade+(Number.isFinite(r.es)?' · '+r.es+'점':''),'report'))
  if(aCount)evaluations.push(line('누적 A등급',aCount+'회','saved'))
  const tel=String(s.general?.phone||'').replace(/[^0-9]/g,'')
  const phone=/^0\d{8,10}$/.test(tel)?s.general.phone:null
  // SOFTM-PHOTO-ORIGINAL 날짜:20270101 : 작은 목록은 요약 축소판을 쓰고 상세는 같은 대표의 원본을 연다.
  const representative=cover?.representative
  const photos=(details.photos??[representative&&{...representative,url:photoUrl(representative)}]).map(photoModel).filter(Boolean)
  let metrics=[
    {id:'grade',label:'공단 평가',raw:r.g||null,unit:'등급',display:grade,state:r.g?'known':'unknown',basis:r.ey?r.ey+'년 평가':''},
    {id:'capacity',label:'정원',raw:total,unit:'명',display:people(total),state:total?'known':'unknown',basis:'공단 공개 정원'},
    {id:'current',label:'현원',raw:count,unit:'명',display:people(count),state:count===null?'unknown':'known',basis:collected||'공단 현원 미확인',collectedOn:known?.day}
  ]
  if(!residential){
    const staffing=globalThis.CareDecisionSummary?.summary(r,type).cells[1]
    const score=metric('score','평가 총점',Number.isFinite(r.es)?r.es+'점':'')
    metrics=[metrics[0],score,canCompareStaff&&staffing?metric('staff',staffing.label,staffing.value):since]
  }
  const serviceName=String(r.tn||label).split(' · ')[0]
  const cost=details.detail&&withCost?globalThis.CareCostPreview?.build(type,{...r,t:code(r)}):null
  const basic=[line('소재지',r.a,'map'),line('제공 급여',serviceName,'heart'),
    ...(residential?[line('정원 / 현원',people(total)+' / '+people(count),'users'),line('현원 수집일',known?.day,'info')]:[]),
    line('전화번호',phone,'phone'),line('지정일',r.d,'info')]
  if(residential)basic.push(line('계산상 남은자리',people(vacancy),'users'))
  const detailDay=collectionDay(details.detail?.collectedAt)
  const note=['국민건강보험공단 · 기관 자료 '+sourceDate,
    detailDay?'상세 수집 '+detailDay:'',
    residential?'남은자리는 공개 정원과 현원으로 계산합니다. 실제 이용은 기관에 확인해 주세요.':'실제 이용 가능 여부는 기관에 확인해 주세요.',details.status].filter(Boolean).join(' · ')
  return {entityKey:key(r),contextKey:sourceDate,title:r.n,address:r.a,point,category:label,tools,
    subtitle:[[originDistance,r.a].filter(Boolean).join(' · '),collected].filter(Boolean).join('\n'),metrics,badges,photos,
    sections:[
      {id:'home',label:'홈',title:'기본 정보',rows:basic,note,actions:[operations.copy,operations.full].filter(Boolean)},
      {id:'evaluation',label:'평가',title:'평가 이력',rows:evaluations,
        actions:[operations.evaluation,operations.official].filter(Boolean)},
      {id:'facility',label:residential?'시설':'인력',title:'시설과 인력',rows:canCompareStaff?facilities:[],
        actions:[operations.staff,operations.program].filter(Boolean)},
      {id:'cost',label:'비용',title:'이용 비용',rows:cost?[line(cost.label,cost.exactAmount,'price')]:[],
        note:cost?[cost.year+'년 수가',cost.conditions,'비급여 별도 · 실제 이용비는 기관 확인'].join(' · '):'',
        actions:[operations.cost,operations.fees].filter(Boolean)},
      questions,
      {id:'location',label:'위치',title:'위치와 교통',rows:[line('소재지',r.a,'map'),line('직선거리',originDistance,'locate'),line('교통편',s.other?.transport,'directions'),line('주차',s.other?.parking,'info')],
        actions:[operations.map].filter(Boolean)}
    ],
    actions:actions(r,phone?tel:null,point,details.retry)}
}

// NHIS requests are deduplicated by the existing loader. Only fetch the open institution.
export async function readDetails(row,signal,write){
  if(hospital||signal.aborted)return
  const codeMatches=data=>String(data.institutionId||data.id)===String(row.i)&&
    (!data.institutionTypeCode||String(row.t).split(',').includes(data.institutionTypeCode))
  const sources=[
    ['detail','기관 상세',async()=>{
      const {document,detail}=await NhisStaticData.detail(row.i,code(row))
      if(!detail||String(document?.institutionId||document?.id)!==String(row.i)||
          (detail.serviceCode&&detail.serviceCode!==code(row)))throw Error('급여 상세 미제공')
      return {detail,document}
    }],
    ['photos','사진',async()=>{
      const data=await NhisStaticData.photos(row.i,row.t)
      return codeMatches(data)?sortDetailPhotos(data.photos||[]):[]
    }],
    ['history','평가 이력',()=>NhisStaticData.evaluations(row.i)]
  ]
  const errors=[]
  let pending=sources.length
  write({status:'상세 자료 확인 중',retry:false})
  await Promise.all(sources.map(async ([field,label,load])=>{
    const patch={}
    try{if(field==='detail')Object.assign(patch,await load());else patch[field]=await load()}catch{errors.push(label)}
    if(signal.aborted)return
    pending--
    patch.status=pending?'상세 자료 확인 중':errors.length?errors.join('·')+' 추가 자료 미확인':''
    patch.retry=!pending&&errors.length>0
    write(patch)
  }))
}
