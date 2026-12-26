// node scripts/sync-link-actions.mjs /path/to/hannun-map-web
// softm/hannun-map-web 0.4.46 @ 27999d60bed99e77acd9572eb3976c8090f052ef
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const file=new URL('../shared/link-actions.mjs',import.meta.url)
const verify=process.argv[2]==='--check'
const input=readFileSync(verify?file:resolve(process.argv[2],'src/link-actions.mjs'))
assert.equal(createHash('sha256').update(input).digest('hex'),'04d166bc1adc1f8f1d554c39154720bb8afebf405f03bab1475c5e07f07b53cc')
if(!verify)writeFileSync(file,input)
