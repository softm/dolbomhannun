// Consume the data repository's generated HTML; collectors and templates stay upstream.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {verifyIndexableHtml} from './seo-library.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const origin='https://dolbomhannun.kr/';
export function regionalHtml(source,url){
  if(!source.includes('SOFTM-REGIONAL-SEO START')) throw Error('Not a generated regional page: '+url);
  verifyIndexableHtml(source,url);
  if(source.includes('care-web-config.js')) throw Error('Unexpected upstream web adapter: '+url);
  return source.replace('<head>','<head><script src="../care-web-config.js?v=20261211-split1"></script>');
}

export function syncRegionalPages({sourceDir=resolve(root,'.care-source'),check=false}={}){
  const lock=JSON.parse(readFileSync(resolve(root,'regional-seo-source.json'),'utf8'));
  const git=(...args)=>execFileSync('git',['-C',sourceDir,...args],{encoding:'utf8'}).trim();
  if(git('rev-parse','HEAD')!==lock.commit) throw Error('Regional source commit differs from regional-seo-source.json');
  if(git('status','--porcelain','--','regions','data/care')) throw Error('Regional source has uncommitted changes');
  const urls=[...readFileSync(resolve(root,'sitemap.xml'),'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map(m=>m[1]).filter(u=>u.startsWith(origin+'regions/'));
  const files=urls.map(u=>decodeURIComponent(new URL(u).pathname.slice(1)));
  const upstream=readdirSync(resolve(sourceDir,'regions')).filter(f=>f.endsWith('.html')).map(f=>'regions/'+f).sort();
  if(urls.length!==lock.pages||new Set(files).size!==lock.pages||JSON.stringify([...files].sort())!==JSON.stringify(upstream))
    throw Error('Regional URL set changed; review additions/removals and sitemap before syncing');
  // Validate the complete batch before writing any file. Preserve upstream content dates.
  const updates=urls.map((url,i)=>({file:files[i],html:regionalHtml(readFileSync(resolve(sourceDir,files[i]),'utf8'),url)}))
    .filter(({file,html})=>readFileSync(resolve(root,file),'utf8')!==html);
  if(check&&updates.length) throw Error(`Stale regional pages: ${updates.length}; run npm run build with the pinned .care-source checkout`);
  if(!check) for(const {file,html} of updates) writeFileSync(resolve(root,file),html);
  return {pages:urls.length,changed:updates.length,source:lock.commit};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const args=process.argv.slice(2);
  if(args.some(a=>a!=='--check')) throw Error('Supported argument: --check');
  console.log('Regional source:',syncRegionalPages({check:args.includes('--check')}));
}
