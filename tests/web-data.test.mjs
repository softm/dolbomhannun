import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync,existsSync} from 'node:fs';
const config=readFileSync('care-web-config.js','utf8');
test('data paths stay on the original repository regardless of web origin',()=>{
 const context=vm.createContext({URL});vm.runInContext(config,context);
 for(const path of ['data/care/daycare.json.gz','/data/nhis/manifest.json','data/care-photos/daycare.json.gz?v=1'])assert.equal(context.CareWebConfig.dataUrl(path),'https://softm.github.io/homecare-nationwide-care-services-map/'+path.replace(/^\//,''));
});
test('collectors and backend are excluded',()=>{for(const path of ['data','source-data','services','requirements.txt'])assert.equal(existsSync(path),false,path);});
test('Cloudflare endpoints are retained',()=>{assert.match(readFileSync('care-member-api.mjs','utf8'),/https:\/\/api\.dolbomhannun\.kr/);assert.match(readFileSync('institution-content.js','utf8'),/https:\/\/softm-homecare-pilot\.softm\.workers\.dev/);});

test('production Pages custom domain is retained',()=>{assert.equal(readFileSync('CNAME','utf8').trim(),'dolbomhannun.kr');});
