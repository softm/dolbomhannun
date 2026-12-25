// node scripts/sync-location-feedback.mjs /path/to/hannun-map-web
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const root=process.argv[2]
const hash=b=>createHash('sha256').update(b).digest('hex')
const manifest=readFileSync(resolve(root,'release/0.4.33.json'))
assert.equal(hash(manifest),'6555d021c0a4ef5bfa573de6215695667a6377980eef283a45bcd6ba3c53915c')
const path='src/location.mjs'
const source=readFileSync(resolve(root,path),'utf8')
assert.equal(hash(source),JSON.parse(manifest).files[path].sha256)
const feedback=source.match(/export (function locationFeedback\([\s\S]*?\n})/)[1]
const file=new URL('../care-location-state.js',import.meta.url)
writeFileSync(file,readFileSync(file,'utf8').replace(/\/\* shared start \*\/[\s\S]*?\/\* shared end \*\//,()=>[
 '/* shared start */','// hannun-map-web 0.4.33 · scripts/sync-location-feedback.mjs',feedback,'/* shared end */'
].join('\n')))
