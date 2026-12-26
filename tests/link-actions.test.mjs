import test from 'node:test'
import assert from 'node:assert/strict'
import {bindLinkActions,linkActionPolicy} from '../shared/link-actions.mjs'
import {validatedShareUrl} from '../care-share-delivery.mjs'
import {readFileSync} from 'node:fs'
const url='https://dolbomhannun.kr/care-share.html#test-only'
const record={url,title:'가족',expires_at:Date.now()/1000+60}
const resolve=()=>({url:validatedShareUrl(record,new URL(url)),title:record.title})
function mount(navigator){
 const make=()=>({style:{},dataset:{},ownerDocument:{defaultView:{navigator}}})
 const copy=make(),share=make(),status={},input={focus(){},select(){this.selected=true}}
 const first=bindLinkActions({share,copy,status,input,resolve})
 return {share,copy,status,input,first}
}
test('Android WebView, mobile web and PC prioritize the right action',()=>{
 for(const ua of ['Android','iPhone','AdMobNative/1','Windows NT']){
  const {share,copy,first}=mount({share(){},userAgent:ua})
  assert.equal(first,ua==='Windows NT'?copy:share)
 }
 assert.equal(linkActionPolicy({navigator:{userAgent:'Android'}}).primary,'copy')
})
test('either gesture uses the same family URL and rechecks revoked links',async()=>{
 const sent=[]
 const {share,copy}=mount({share:x=>sent.push(x),clipboard:{writeText:x=>sent.push(x)}})
 await share.onclick();await copy.onclick()
 record.revoked_at=1
 try{await share.onclick();await copy.onclick()}finally{delete record.revoked_at}
 assert.deepEqual(sent,[{title:record.title,url},url])
})
test('cancellation never writes, denied clipboard selects URL for manual copy',async()=>{
 const {share,copy,status,input}=mount({share:async()=>{throw {name:'AbortError'}}})
 await share.onclick();assert.match(status.textContent,/취소/);assert.equal(input.selected,undefined)
 await copy.onclick();assert.equal(input.value,url);assert.equal(input.selected,true)
})
test('all link producers use common actions',()=>{
 for(const file of ['index.html','care-analysis.js','excellent.mjs','care-pilot-admin.mjs','gwangmyeong-daycare-center-map.html','care-share-activity.mjs','care-mypage.mjs','care-records.mjs','care-detail-layout.js','care-pages.mjs','care-basket-share.js']){
  assert.match(readFileSync(new URL('../'+file,import.meta.url),'utf8'),/bindTrackedLink|bindLinkActions|openLinkActions|sharePublic/,file)
 }
})
