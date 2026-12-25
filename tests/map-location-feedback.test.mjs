import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
test('automatic events cannot create overlays or change map colors',()=>{
  const window={}
  vm.runInNewContext(read('care-location-state.js'),{window})
  const html=read('index.html')
  assert.doesNotMatch(html,/care-location-state\.css/)
  assert.match(html,/if\(!initial\)window.careMapLocationFeedback/)
  assert.match(html,/return await restoreCareRecentRegion\(query\)/)
})
test('manual failure uses one toast or permission help, cancelled request stays quiet',()=>{
  const calls=[]
  const retry=()=>{}
  const window={CareLocation:{info:e=>({...e,title:e.reason}),showNotice:(e,cb)=>{assert.equal(cb,retry);calls.push('settings')}}}
  vm.runInNewContext(read('care-location-state.js'),{window})
  for(const reason of ['timeout','unavailable','policy','denied']){
    window.careMapLocationFeedback({reason},retry,t=>calls.push(t))
  }
  window.careMapLocationFeedback({name:'AbortError'},retry,t=>calls.push(t))
  assert.deepEqual(calls,['timeout','unavailable','settings','settings'])
})
