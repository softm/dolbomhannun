import test from 'node:test'
import assert from 'node:assert/strict'
import {readSavedBaskets} from '../care-workspace.mjs'
import {planAddition} from '../new/saved.mjs'

test('legacy and v2 basket projection uses only reads and honors owner, removals and timestamps',t=>{
  const basket='careCompare:v1:daycare',flags='careSavedState:v2:daycare'
  const session={ [basket]:'["guest1","guest1","guest2"]','careCompareRemoved:v1:daycare':'["guest2"]' }
  const local={}
  const store=data=>({getItem:key=>data[key]??null,setItem:()=>assert.fail('source write'),removeItem:()=>assert.fail('source delete')})
  globalThis.sessionStorage=store(session)
  globalThis.localStorage=store(local)
  t.after(()=>{delete globalThis.sessionStorage;delete globalThis.localStorage})
  assert.deepEqual(readSavedBaskets('').daycare,['guest1'])
  session.careWorkspaceOwner='member'
  assert.deepEqual(readSavedBaskets('').daycare,[])
  local[flags]=JSON.stringify([{institutionId:'device',isSaved:true}])
  assert.deepEqual(readSavedBaskets('').daycare,['device'])
  const remote={v:1,savedStates:{daycare:[
    {institutionId:'guest1',isSaved:false,updatedAt:100},
    {institutionId:'kept',isSaved:true,updatedAt:5}
  ]}}
  const original=structuredClone(remote)
  assert.deepEqual(readSavedBaskets('member',remote).daycare,['kept'])
  assert.deepEqual(readSavedBaskets('other',{baskets:{daycare:['remote']}}).daycare,['remote'])
  assert.deepEqual(remote,original)
})
test('additive selection deduplicates and never partially fills an over-limit comparison',()=>{
  const old=new Set(['a','b'])
  assert.deepEqual([...planAddition(old,['a','c','c'],'compared')],['a','b','c'])
  assert.throws(()=>planAddition(old,['c','d'],'compared'),/3곳/)
  assert.deepEqual([...planAddition(old,['c','d'],'favorite')],['a','b','c','d'])
  assert.deepEqual([...old],['a','b'])
})
