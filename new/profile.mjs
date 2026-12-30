// Public categories and supported conditions follow the existing care catalogue.
export const types={
  facility:'요양원·공동생활가정',daycare:'주야간보호','home-care':'방문요양',
  'home-nursing':'방문간호','home-bath':'방문목욕','short-stay':'단기보호',
  'welfare-equipment':'복지용구',dementia:'치매전담형','nursing-hospital':'요양병원'
}
export function category(value){return Object.hasOwn(types,value)?value:'daycare'}
export const type=category(new URLSearchParams(globalThis.location?.search).get('type'))
export const hospital=type==='nursing-hospital'
export const residential=['facility','daycare','short-stay','dementia'].includes(type)
export const withCost=['facility','daycare','home-care'].includes(type)
export const canCompareStaff=!hospital&&type!=='welfare-equipment'
export const label=types[type]
export const code=r=>String(r.t||'').split(',')[0].toUpperCase()
export const key=r=>type+':'+code(r)+':'+r.i
export const facilityUrl=(r,section)=>'./care-facility.html?'+new URLSearchParams({type,id:r.i,service:code(r),...(section?{section}:{})})
export function officialUrl(r){
  if(hospital)return 'https://www.hira.or.kr/ra/hosp/hospInfoAjax.do?ykiho='+encodeURIComponent(r.i)
  return 'https://www.longtermcare.or.kr/npbs/r/a/201/selectLtcoSrchDetail.web?'+new URLSearchParams({
    aTab:'11',adminPttnCd:code(r),ltcAdminSym:r.i,paymtVltClsfcTypeCd:'',paymtVltClsfcTypeCdSusi:'',
    paymtVltMgmtNo:'',paymtVltMgmtNo2:'',paymtVltMgmtNoOld:'',showVlt:'Y',vltMgmtYyyy:''})
}
export function filterFields(){
  const fields=[]
  if(!hospital){
    fields.push({key:'grade',label:'공단 평가',multiple:true,options:[
      ...['A','B','C','D','E'].map(v=>[v,v+'등급']),['new','신설·미평가'],['unknown','평가 미확인'],
      ['fiveA','누적 A등급 5회 이상'],['streak2','연속 A등급 2회 이상'],['streak3','연속 A등급 3회 이상']]},
      {key:'confidence',label:'공개 평가 확인',multiple:true,options:[['high','평가 확인'],['medium','신설·미평가'],['low','평가 미확인']]},
      {key:'score',label:'평가 총점',multiple:true,options:[['90','90점 이상'],['80','80점대'],['70','70점대'],['under','70점 미만'],['none','미공개']]},
      {key:'streak',label:'연속 A등급',options:[['','전체'],['2','최근 2회 이상'],['3','최근 3회']]})
    if(residential)fields.push({key:'capacity',label:'정원',options:[['','전체'],['small','30명 미만'],['medium','30~49명'],['large','50명 이상'],
      ['1-20','1~20명'],['21-40','21~40명'],['41-60','41~60명'],['61+','61명 이상']]})
    if(canCompareStaff)fields.push({key:'staff',label:'인력',options:[['','전체'],['rehab','재활 인력'],['nurse','간호사'],['nursing','간호 인력'],['new','2023.06.10 이후 지정']]})
    fields.push({key:'owner',label:'설립 주체',options:[['','전체'],...['미확인','국가','지방자치단체','법인','개인','기타'].map((v,i)=>[String(i),v])]})
    if(type==='facility')fields.push({key:'facility',label:'시설 유형',options:[['','전체'],['facility','노인요양시설'],['home','노인요양공동생활가정']]})
  }
  fields.push({key:'addressMode',label:'주소 구분',initial:'dong',options:[['dong','읍·면·동'],['road','도로명']]},
    {key:'address',label:'주소 조건',placeholder:'예시 · 소하동, 소하로'})
  for(const group of CareAdvancedSearch.groupsFor(type))fields.push({
    key:'feature-'+group.id,label:group.label+(group.logic==='all'?' · 모두 충족':''),multiple:true,options:group.options})
  return fields
}
export function readFilters(params,fields){
  const draft={}
  for(const field of fields){
    const value=params.get(field.key)||''
    const valid=v=>field.options.some(([k])=>k===v)
    if(field.multiple)draft[field.key]=[...new Set(value.split(',').filter(valid))]
    else if(!field.options)draft[field.key]=value.trim().slice(0,80)
    else draft[field.key]=valid(value)?value:field.initial||''
  }
  if(!draft.address)draft.addressMode='dong'
  return draft
}
export function advancedState(filters){
  return CareAdvancedSearch.sanitize({address:filters.address,addressMode:filters.addressMode,
    owner:filters.owner,facility:filters.facility,
    features:Object.entries(filters).filter(([k])=>k.startsWith('feature-')).flatMap(([,v])=>v)},type)
}
export function matchesCare(row,filters,advanced,matcher){
  const grade=row.g||(row.d>='2023-06-10'?'new':'unknown')
  const confidence=row.g?'high':grade==='new'?'medium':'low'
  if(filters.confidence?.length&&!filters.confidence.includes(confidence))return false
  if(filters.grade?.length&&!filters.grade.some(g=>g===grade||g==='fiveA'&&CareFiveA.count(row)>=5||
    (g==='streak2'||g==='streak3')&&CareFiveA.streak(row)>=Number(g.at(-1))))return false
  const score=!Number.isFinite(row.es)?'none':row.es>=90?'90':row.es>=80?'80':row.es>=70?'70':'under'
  if(filters.score?.length&&!filters.score.includes(score))return false
  if(filters.streak&&CareFiveA.streak(row)<Number(filters.streak))return false
  if(filters.capacity){
    if(!(row.z>0))return false
    const band=row.z<30?'small':row.z<50?'medium':'large'
    const legacy=row.z<=20?'1-20':row.z<=40?'21-40':row.z<=60?'41-60':'61+'
    if(filters.capacity!==band&&filters.capacity!==legacy)return false
  }
  if(filters.staff&&((row.staffMissing&&filters.staff!=='new')||!CareAdvancedSearch.matchesLegacy(row,{staff:filters.staff})))return false
  return matcher.matches(row,advanced)
}

// Legacy public parameters may be supplied by the gallery and the match engine.
// Prefer the new explicit selection when both formats are present.
export function importSearch(params,fields){
  for(const [old,next] of Object.entries({grades:'grade',conf:'confidence',cap:'capacity',vacancy:'vacant',
    province:'p',city:'c',id:'institution',detail:'institution'})){
    if(!params.has(next)&&params.has(old))params.set(next,params.get(old))
  }
  if(params.has('scores')&&!params.has('score')){
    const band=new Map(Object.entries({high:'90',mid:'80',low:'70',lowest:'under',unknown:'none'}))
    params.set('score',params.get('scores').split(',').map(v=>band.get(v)).filter(Boolean).join(','))
  }
  const oldSort=new Map(Object.entries({rating:'score',new:'date',capacity:'size',priority:'accuracy'}))
  if(oldSort.has(params.get('sort')))params.set('sort',oldSort.get(params.get('sort')))
  if(['61 ','61-','61'].includes(params.get('capacity')))params.set('capacity','61+')
  if(params.has('features')){
    const selected=new Set(params.get('features').split(','))
    for(const {key,options} of fields){
      if(!key.startsWith('feature-')||params.has(key))continue
      const allowed=options.map(([id])=>id).filter(id=>selected.has(id))
      if(allowed.length)params.set(key,allowed.join(','))
    }
  }
  return params
}
