// Usage: node tests/benefit-scope-audit.mjs /path/to/original/data /path/to/current/data
// Read-only. Neither input nor the derived institution list is written to the web tree.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {occupancyScope,indexedPlaces} from '../care-occupancy.mjs'
import {facilityDetailHtml} from '../care-detail-content.mjs'
import {listSummaryHtml} from '../care-list-summary.mjs'
import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads'

globalThis.CareFiveA={count:()=>0}
const [base,...others]=process.argv.slice(2)
assert(base,'Specify at least one public data directory')
const cohort=new Map()
const types=['facility','daycare','dementia','short-stay']
const kst=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'})
const read=(dir,file)=>JSON.parse(gunzipSync(readFileSync(dir+'/'+file+'.json.gz')))
const valid=n=>Number.isSafeInteger(n)&&n>=0
function expected(document,codes){
  const people=codes.map(code=>{
    const s=document.serviceDetails?.[code],c=s?.sections?.capacity
    const {male,female}=c?.current||{}
    return {z:c?.capacity,n:s?.serviceCode===code&&valid(male)&&valid(female)?male+female:null,
      date:s?.collectedAt?kst.format(new Date(s.collectedAt)):null}
  })
  const complete=people.every(p=>p.date&&p.date===people[0].date&&valid(p.n))
  const review=people.some(p=>p.z===0&&p.n>0)
  const raw=complete?people.reduce((a,p)=>a+p.n,0):null
  return {raw,review,n:review?null:raw,people}
}
// Profile selection runs once when the new route is imported. Isolate each
// type just as separate page navigations would, including the same institution
// under different codes. Send only counters and a few failure keys back.
if(isMainThread){
  const summary=new Map()
  for(const type of types){
    const worker=new Worker(new URL(import.meta.url),{workerData:type,argv:[base,...others]})
    worker.on('message',({dir,stats,errors})=>{
      const total=summary.get(dir)||{}
      for(const [k,n] of Object.entries(stats))total[k]=(total[k]||0)+n
      summary.set(dir,total)
      if(errors.length)console.error(type,errors)
    })
    await new Promise((resolve,reject)=>{
      worker.on('error',reject)
      worker.on('exit',code=>code?reject(Error('Audit failed for '+type)):resolve())
    })
  }
  for(const [dir,counts] of summary){
    console.log(dir,counts)
    if(counts.errors||counts.missing)process.exitCode=1
  }
}else{
 const type=workerData
 globalThis.location={search:'?type='+type}
 const {describe,type:active}=await import('../new/model.mjs')
 const {comparisonFields}=await import('../new/tools.mjs')
 assert.equal(active,type)
 for(const dir of [base,...others]){
  const index=read(dir,'nhis/vacancy-index')
  const result={rows:0,known:0,over:0,multiOver:0,review:0,reviewOver:0,positive:0,original:0,stillOver:0,resolved:0,unconfirmed:0,entered:0,changed:0}
  const errors=[],seen=new Set()
  const rows=read(dir,'care/'+type)
  for(const r of rows){
    const codes=r.t.split(','),serviceCode=codes[0],key=[type,r.i,...[...codes].sort()].join(':')
    assert(!seen.has(key),key);seen.add(key)
    const document=read(dir,'nhis/details/'+r.i.slice(0,2)+'/'+r.i)
    assert.equal(document.institutionId||document.id,r.i)
    const details={document,detail:document.serviceDetails?.[serviceCode]}
    const {raw,review,n,people}=expected(document,codes),over=r.z>0&&raw>r.z
    const places=n===null||!(r.z>0)?null:Math.max(0,r.z-n)
    result.rows++
    if(raw!==null)result.known++
    if(review)result.review++
    if(places>0)result.positive++
    if(over){
      result.over++
      if(review)result.reviewOver++
      if(codes.length>1)result.multiOver++
      if(dir===base)cohort.set(key,raw)
      if(!cohort.has(key))result.entered++
    }
    if(cohort.has(key)){
      result.original++
      if(cohort.get(key)!==raw)result.changed++
      if(over)result.stillOver++
      else if(raw===null)result.unconfirmed++
      else result.resolved++
    }
    const detail=facilityDetailHtml(r,details,{type,serviceCode})
    const list=listSummaryHtml(r,type,details,serviceCode)
    const filter=indexedPlaces(r,index.vacant,index.occupancy)
    const opts={occupancy:index.occupancy,vacancies:index.vacant,actions:()=>[]}
    const preview=describe(r,opts),card=codes.length>1?describe(r,{...opts,details:{document}}):preview
    const opened=describe(r,{...opts,details})

    const fields=Object.fromEntries(comparisonFields([opened]).map(f=>[f.label,f.value(opened)]))
    const text=value=>value!==null?value+'명':review?'확인 필요':'미확인'
    const check=(ok,label)=>{if(!ok)errors.push([key,label,r.z,raw,places,filter,fields['현원']])}
    check(card.metrics[1].raw===r.z&&opened.metrics[1].raw===r.z,'catalogue capacity')
    if(n!==null)check(card.metrics[2].collectedOn===people[0].date&&detail.scope.known?.day===people[0].date,'KST date')
    check(list===detail.capacityTop&&detail.scope.known?.value=== (n??undefined),'legacy list')
    check((detail.vacancy?.value??null)===places&&!!detail.review===review,'detail')
    check(filter===places,'filter')
    check(preview.metrics[2].raw===null||preview.metrics[2].raw===n,'unverified preview')
    check(card.metrics[2].display===text(n)&&opened.metrics[2].display===text(n),'new current')
    check(card.metrics[2].raw===n&&opened.metrics[2].raw===n,'new raw')
    check(card.badges.some(b=>b.label.startsWith('계산상'))===(places>0),'badge')
    check(fields['현원']===text(n)&&fields['계산상 남은자리']===text(places),'compare')
    check(fields['제공 급여']===r.tn,'service names')
    if(codes.length>1){
      check(people.every((p,i)=>{
        const raw=codes[i]+' 정원 '+(valid(p.z)?p.z+'명':'미확인')+' · 현원 '+(valid(p.n)?p.n+'명':'미확인')
        return detail.capacityBody.includes(raw)&&list.includes(raw)&&fields['급여별 정원·현원']?.includes(raw)
      }),'breakdown')
    }
    if(review)check(list.includes('확인 필요')&&!detail.vacancy&&!occupancyScope(r,{details}).known,'unresolved')
  }
  parentPort.postMessage({dir,stats:{...result,missing:cohort.size-result.original,errors:errors.length},errors:errors.slice(0,6)})
 }
}
