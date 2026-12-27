import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const chrome=process.env.CHROME_PATH||'/usr/bin/google-chrome'
import {existsSync} from 'node:fs'
test('region dialog exposes both selects and actions before any scrolling', {skip:!existsSync(chrome)},()=>{
 const tmp=mkdtempSync(join(tmpdir(),'care-picker-'))
 try{
  const fixture=join(tmp,'index.html')
  writeFileSync(fixture,`<!doctype html><meta charset="utf-8"><style>${read('care-region-entry.css')}</style><body>
  <script>${read('care-region-entry.js')}
  const province=document.createElement('select')
  province.add(new Option('전체',''));province.add(new Option('경기도','경기도'))
  CareRegionEntry.mount({province,city:{value:''},districts:()=>['광명시']})
  CareRegionEntry.show()
  const d=document.querySelector('dialog'),p=d.querySelector('select')
  p.value='경기도';p.onchange()
  const r=d.getBoundingClientRect()
  const controls=[...d.querySelectorAll('select,button')]
  if(controls.length===4&&r.top>=0&&r.bottom<=innerHeight&&d.scrollHeight<=d.clientHeight&&!d.scrollTop&&controls.every(e=>{
    const b=e.getBoundingClientRect()
    return b.height>=44&&b.top>=r.top&&b.bottom<=r.bottom&&b.left>=r.left&&b.right<=r.right
  }))d.dataset.fits='yes'
  </script>`)
  for(const size of ['382,504','360,390','320,320','1360,900']){
   const html=execFileSync(chrome,['--headless','--disable-gpu','--no-sandbox','--user-data-dir='+tmp,'--window-size='+size,'--dump-dom',pathToFileURL(fixture).href],{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:20000})
   assert.ok(html.includes('data-fits="yes"'),size)
  }
 }finally{rmSync(tmp,{recursive:true,force:true})}
})
