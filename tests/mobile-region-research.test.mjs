import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
test('mobile map keeps manual region search when controls collapse',()=>{
 const css=read('care-mobile-focus.css')
 for(const state of ['care-mobile-map-menu-collapsed','care-mobile-map-immersive']){
  const blocks=css.split('}').filter(x=>x.includes(state))
  assert.ok(blocks.length)
  for(const block of blocks.filter(x=>x.includes('.care-region-research')))assert.doesNotMatch(block,/visibility:\s*hidden|opacity:\s*0|pointer-events:\s*none|display:\s*none/)
 }
 assert.match(read('map-experience.js'),/controller\.research\('manual'\)/)
})
