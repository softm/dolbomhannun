// Isolated, opt-in build from a checkout of the reviewed common library.
// First argument: checkout root, second: executable path to esbuild 0.27.2.
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'

const repo='softm/hannun-map-web'
const commit='83d1e51bf400ca2eddca34f6bcfb98821323e847'
const version='0.4.68'
const root=resolve(process.argv[2]),esbuild=resolve(process.argv[3])
const dir=new URL('../new/',import.meta.url)
const sha=b=>createHash('sha256').update(b).digest('hex')
const read=p=>readFileSync(resolve(root,p))
const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim()
assert.equal(git('rev-parse','HEAD'),commit)
assert.equal(execFileSync(esbuild,['--version'],{encoding:'utf8'}).trim(),'0.27.2')
const manifest='release/'+version+'.json'
assert.equal(git('status','--porcelain','--','src',manifest),'')
const {files}=JSON.parse(read(manifest))
for(const [path,info] of Object.entries(files))assert.equal(sha(read(path)),info.sha256,path)
const input=[
  "export {mountHannunFilter} from './src/required-filter.mjs'",
  "export {createMapShareUrl,readMapShareUrl} from './src/session.mjs'",
  "export {shareCollectionLink,createCollectionShareUrl,readCollectionShareUrl} from './src/collection-share.mjs'",
  "export {createPlaceSearch,mountSearchTools} from './src/discovery-tools.mjs'",
  "export {readSearchArea,writeSearchArea} from './src/discovery-rail.mjs'",
  "export {openMapReport} from './src/report.mjs'",
  "export {mountVisitPlanner,createNaverVisitOverlay} from './src/visit-route.mjs'",
  "export {mountEntityResults} from './src/entity.mjs'",
  "export {renderComparisonTable} from './src/comparison-workspace.mjs'",
  "export {loadNaverSdk} from './src/sdk.mjs'",
  "export {createNaverAdapter} from './src/naver.mjs'",
  "export {navigationLinks} from './src/navigation.mjs'",
  "export {distance,contains} from './src/geo.mjs'",
  "export {planMarkers,diffMarkers,gridCluster,box} from './src/markers.mjs'",
  "export {mapIcon} from './src/icons.mjs'",
  "export {createViewportResearch} from './src/controller.mjs'",
  "export {mountMapListHeader} from './src/map-list-header.mjs'"
].join('\n')
const bundle=source=>execFileSync(esbuild,['--bundle','--format=esm','--minify','--target=es2021','--charset=utf8'],{cwd:root,input:source})
// Keep the existing map bundle byte-identical for clients with the previous shell.
const assets={
  ['map-'+version+'.mjs']:bundle(input),
  ['geocoder-'+version+'.mjs']:bundle("export {createGeocoder,normalizeAddressKey} from './src/geocoder.mjs'"),
  ['entity-'+version+'.css']:read('src/entity.css')
}
const outputs={}
for(const [file,content] of Object.entries(assets)){
  outputs[file]=sha(content)
  writeFileSync(new URL(file,dir),content)
}
writeFileSync(new URL('map.lock.json',dir),JSON.stringify({repo,commit,version,manifestHash:sha(read(manifest)),outputs},null,2)+'\n')
