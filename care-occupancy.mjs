// Same source as the public index: one service snapshot per code, KST calendar day.
export function collectionDay(timestamp){
  if(typeof timestamp!=='string'||!/^\d{4}-\d{2}-\d{2}T.+(?:Z|[+-]\d\d:\d\d)$/.test(timestamp)||!validDay(timestamp.slice(0,10)))return
  const time=Date.parse(timestamp)
  if(Number.isFinite(time))return new Date(time+9*3600000).toISOString().slice(0,10)
}
function validDay(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false
  const day=new Date(value+'T00:00:00Z')
  return Number.isFinite(day.getTime())&&day.toISOString().slice(0,10)===value
}
const count=n=>Number.isSafeInteger(n)&&n>=0

// The type catalogue, not a document's primary service or category, defines the group.
export function benefitCodes(row){
  const codes=String(row.t||'').toUpperCase().split(',').map(code=>code.trim())
  return codes.every(code=>/^[A-Z]\d{2}$/.test(code))?[...new Set(codes)]:[]
}
function indexedPart(id,code,occupancy,vacant){
  const key=id+':'+code,pair=occupancy?.[key],places=vacant?.[key]
  const valid=Array.isArray(pair)&&pair.length===2&&count(pair[0])&&validDay(pair[1])
  return {code,current:valid?pair[0]:null,day:valid?pair[1]:undefined,
    places:count(places)&&places>0?places:null}
}
function detailPart(doc,detail,code){
  const service=doc?.serviceDetails?.[code]??detail
  if(service?.serviceCode!==code)return {code,current:null}
  const section=service.sections?.capacity,{male,female}=section?.current||{}
  const current=count(male)&&count(female)?male+female:null
  return {code,section,day:collectionDay(service.collectedAt),current,
    total:count(section?.capacity)?section.capacity:null}
}
function sameDay(parts){
  const day=parts[0]?.day
  if(day&&parts.every(p=>p.day===day&&count(p.current)))return day
}
const sum=(parts,read)=>parts.reduce((n,p)=>n+read(p),0)
const zeroConflict=p=>p.total===0&&p.current>0

// Only positive vacancies are indexed. For a code without one, capacity <= current.
// Sum of all (current + positive vacancy) minus the catalogue total bounds the
// deficit of ANY one code. If it can cover that code's entire current count,
// a zero capacity is possible. Wait for direct evidence instead of adding it.
function needsDetails(parts,total,vacant){
  if(!vacant||!count(total))return true
  const deficit=sum(parts,p=>p.current+(p.places??0))-total
  return deficit<0||parts.some(p=>!p.places&&p.current>0&&p.current<=deficit)
}

export function occupancyScope(row,{occupancy,vacant,details,legacyVacancy}={}){
  const codes=benefitCodes(row),multiple=codes.length>1
  const id=String(row.i??''),doc=details?.document
  if(!id||!codes.length)return {parts:[],multiple:false,total:null,places:null}
  const match=doc&&String(doc.institutionId||doc.id)===id
  const indexed=codes.map(code=>indexedPart(id,code,occupancy,vacant))
  const direct=match?codes.map(code=>detailPart(doc,multiple?null:details.detail,code)):[]
  const indexDay=sameDay(indexed),detailDay=sameDay(direct)
  const useDetail=detailDay&&(!indexDay||detailDay>=indexDay)
  const parts=useDetail||(!indexDay&&match)?direct:indexed
  const day=useDetail?detailDay:indexDay
  const total=count(row.z)?row.z:direct.length&&direct.every(p=>count(p.total))?sum(direct,p=>p.total):null
  const review=direct.some(zeroConflict)||total===0&&parts.some(p=>p.current>0)
  const pending=multiple&&!!day&&(useDetail?
    !direct.every(p=>count(p.total))||sum(direct,p=>p.total)!==total:
    needsDetails(indexed,total,vacant))
  const value=day&&!review&&!pending?sum(parts,p=>p.current):null
  const known=count(value)?{value,day}:undefined
  let places=null
  if(known&&total>0)places=Math.max(0,total-value)
  else if(!multiple&&!review&&!known&&total!==0){
    const positive=indexed[0].places??legacyVacancy
    if(count(positive)&&positive>0&&(total===null||positive<=total))places=positive
  }
  return {parts,multiple,total,known,places,review,pending}
}
export const statusText=scope=>scope.review||scope.pending?'확인 필요':'미확인'
export function benefitLines(scope){
  const people=n=>count(n)?n+'명':'미확인'
  return scope.parts.map(p=>p.code+' 정원 '+people(p.total)+' · 현원 '+people(p.current)+
    (zeroConflict(p)?' · 확인 필요':'')+(p.day?' ('+p.day+')':''))
}
export function indexedPlaces(row,vacant,occupancy){
  return occupancyScope(row,{vacant,occupancy}).places
}
export function verifiedOccupancy(row,index,details,vacant){
  return occupancyScope(row,{occupancy:index,details,vacant}).known
}
