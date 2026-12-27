import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
test('both search entry points offer the same grades, history, scores and confidence',()=>{
 const choices=p=>[...read(p).matchAll(/data-filter="(grade|score|confidence)" data-value="([^"]+)"[^>]*>([^<]+)</g)].map(m=>m.slice(1))
 const expected=choices('index.html')
 assert.equal(expected.length,21)
 assert.deepEqual(choices('excellent.html'),expected)
})
