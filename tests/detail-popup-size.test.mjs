import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
test('detail size follows the user until the popup is closed',()=>{
 const ctx=vm.createContext({CareDetailLayout:{setExpanded(sheet,value){sheet.expanded=value}}})
 vm.runInContext(html.slice(html.indexOf('let detailSessionOpen='),html.indexOf('function openDetail(c,')),ctx)
 const sheet={}
 ctx.applyDetailSize(sheet)
 assert.equal(sheet.expanded,true)
 for(const expanded of [false,true,false]){
  sheet.expanded=expanded
  sheet.hidden=true
  ctx.applyDetailSize(sheet)
  assert.equal(sheet.expanded,expanded)
 }
 assert.match(html,/if\(finishView\)\{detailSessionOpen=false;CareDetailLayout\.reset/)
 vm.runInContext('detailSessionOpen=false',ctx)
 ctx.applyDetailSize(sheet)
 assert.equal(sheet.expanded,true)
})
