import {photoUrl,readJson} from '../care-photos-common.js'
import {evaluationsFor} from '../care-evaluation-history.mjs'

export const type='daycare'
export const code=r=>String(r.t||'').split(',')[0].toUpperCase()
export const key=r=>type+':'+code(r)+':'+r.i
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
export function describe(r,{index,cover,details={},point,originDistance,sourceDate,actions}){
  const s=details.detail?.sections||{}
  const [total,count]=capacity(r,s)
  const grade=r.g?r.g+'등급':r.d>='2023-06-10'?'신설·미평가':'평가 미확인'
  const ratings=evaluationsFor(r,type,details.history)
  const badges=[]
  const aCount=CareFiveA.count(r)
  if(aCount>=5)badges.push({label:'장기우수',icon:'saved',kind:'award'})
  if(index?.hasFeature(r,'cognitive-daycare'))badges.push({label:'인지활동형',icon:'heart',kind:'positive'})
  if(index?.hasFeature(r,'dementia-daycare'))badges.push({label:'치매전담실',icon:'bed'})
  if(!badges.length)badges.push({label:'주·야간보호',icon:'users'})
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
  const photos=(details.photos??[cover?.representative]).map(photoModel).filter(Boolean)
  const metrics=[
    {id:'grade',label:'공단 평가',raw:r.g||null,unit:'등급',display:grade,state:r.g?'known':'unknown',basis:r.ey?r.ey+'년 평가':''},
    {id:'capacity',label:'정원',raw:total,unit:'명',display:people(total),state:total?'known':'unknown',basis:'공단 공개 정원'},
    {id:'current',label:'현원',raw:count,unit:'명',display:people(count),state:count===null?'unknown':'known',basis:'공단 공개 남녀 현원 합계'}
  ]
  const note=['국민건강보험공단 · 기관 자료 '+sourceDate,
    details.detail?.collectedAt?'상세 수집 '+details.detail.collectedAt.slice(0,10):'',
    '실제 이용 가능 여부는 기관에 확인해 주세요.',details.status].filter(Boolean).join(' · ')
  return {entityKey:key(r),contextKey:sourceDate,title:r.n,address:r.a,point,category:'주·야간보호',
    subtitle:[originDistance,r.a].filter(Boolean).join(' · '),metrics,badges,photos,
    sections:[
      {id:'home',label:'홈',title:'기본 정보',rows:[line('소재지',r.a,'map'),line('제공 급여',r.tn||'주·야간보호','heart'),line('정원 / 현원',people(total)+' / '+people(count),'users'),line('전화번호',phone,'phone')],note},
      {id:'evaluation',label:'평가',title:'평가 이력',rows:evaluations},
      {id:'facility',label:'시설',title:'시설과 인력',rows:facilities},
      {id:'location',label:'위치',title:'위치와 교통',rows:[line('소재지',r.a,'map'),line('직선거리',originDistance,'locate'),line('교통편',s.other?.transport,'directions'),line('주차',s.other?.parking,'info')]}
    ],
    actions:actions(r,phone?tel:null,point,details.retry)}
}

// NHIS requests are deduplicated by the existing loader. Only fetch the open institution.
export async function readDetails(row,signal,write){
  const codeMatches=data=>String(data.institutionId||data.id)===String(row.i)&&
    (!data.institutionTypeCode||String(row.t).split(',').includes(data.institutionTypeCode))
  const sources=[
    ['detail','기관 상세',async()=>{
      const {document,detail}=await NhisStaticData.detail(row.i,code(row))
      if(!detail||String(document?.institutionId||document?.id)!==String(row.i)||
          (detail.serviceCode&&detail.serviceCode!==code(row)))throw Error('급여 상세 미제공')
      return detail
    }],
    ['photos','사진',async()=>{
      const data=await NhisStaticData.photos(row.i)
      return codeMatches(data)?data.photos||[]:[]
    }],
    ['history','평가 이력',()=>NhisStaticData.evaluations(row.i)]
  ]
  const errors=[]
  let pending=sources.length
  write({status:'상세 자료 확인 중',retry:false})
  await Promise.all(sources.map(async ([field,label,load])=>{
    const patch={}
    try{patch[field]=await load()}catch{errors.push(label)}
    if(signal.aborted)return
    pending--
    patch.status=pending?'상세 자료 확인 중':errors.length?errors.join('·')+' 추가 자료 미확인':''
    patch.retry=!pending&&errors.length>0
    write(patch)
  }))
}
