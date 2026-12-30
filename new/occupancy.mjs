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

function combine(codes,read){
  let value=0,day
  for(const code of codes){
    const pair=read(code)
    if(!Array.isArray(pair)||pair.length!==2||!count(pair[0])||!validDay(pair[1]))return
    if(day&&day!==pair[1])return
    day=pair[1]
    value+=pair[0]
  }
  if(day&&count(value))return {value,day}
}

export function verifiedOccupancy(row,index,details={}){
  // A catalog row may combine several services. Never publish the first service as the total.
  const codes=new Set(String(row.t||'').toUpperCase().split(','))
  if(codes.has(''))return
  const indexed=combine(codes,code=>index?.[row.i+':'+code])
  const doc=details.document
  if(!doc||String(doc.institutionId||doc.id)!==String(row.i))return indexed
  const snapshot=combine(codes,code=>{
    const service=doc.serviceDetails?.[code]??(codes.size===1?details.detail:null)
    if(service?.serviceCode!==code)return
    const current=service.sections?.capacity?.current
    if(!count(current?.male)||!count(current?.female))return
    return [current.male+current.female,collectionDay(service.collectedAt)]
  })
  return snapshot&&(!indexed||snapshot.day>=indexed.day)?snapshot:indexed
}
