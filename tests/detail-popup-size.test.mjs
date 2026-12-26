import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
function fixture(){
 const ctx=vm.createContext({CareDetailLayout:{
  setExpanded(sheet,value){sheet.expanded=value},
  isExpanded(sheet){return sheet.expanded},
  reset(sheet){sheet.expanded=false;sheet.scrollTop=0}
 }})
 vm.runInContext(html.slice(html.indexOf('let detailSessionOpen='),html.indexOf('function openDetail(c,')),ctx)
 return ctx
}
test('first open expands, switching institutions preserves the current size',()=>{
 const ctx=fixture(),sheet={}
 ctx.applyDetailSize(sheet)
 assert.equal(sheet.expanded,true)
 for(const expanded of [false,true,false]){
  sheet.expanded=expanded
  sheet.hidden=true
  ctx.applyDetailSize(sheet)
  assert.equal(sheet.expanded,expanded)
 }
})
test('close and history cleanup preserve both sizes across institutions, but reset scroll',()=>{
 assert.match(html,/if\(finishView\)\{resetDetailForClose\(\$\('detailSheet'\)\)/)
 const ctx=fixture(),sheet={}
 ctx.resetDetailForClose(sheet)
 ctx.applyDetailSize(sheet)
 assert.equal(sheet.expanded,true)
 for(const expanded of [false,true,false]){
  Object.assign(sheet,{expanded,scrollTop:150})
  ctx.resetDetailForClose(sheet)
  ctx.resetDetailForClose(sheet)
  ctx.applyDetailSize(sheet)
  assert.equal(sheet.expanded,expanded)
  assert.equal(sheet.scrollTop,0)
 }
 fixture().applyDetailSize(sheet)
 assert.equal(sheet.expanded,true)
})
