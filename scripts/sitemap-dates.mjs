// Public content dates come from HTML, never from checkout or deployment time.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,relative} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const map=resolve(root,'sitemap.xml');
const input=readFileSync(map,'utf8');
const output=input.replace(/<loc>([^<]+)<\/loc>(\s*)<lastmod>([^<]+)<\/lastmod>/g,(entry,url,gap,previous)=>{
  const pathname=decodeURIComponent(new URL(url).pathname);
  const file=resolve(root,pathname==='/'?'index.html':pathname.slice(1));
  if(relative(root,file).startsWith('..')||!file.endsWith('.html')) throw Error(url);
  const html=readFileSync(file,'utf8');
  const date=html.match(/<meta name="dcterms.modified" content="(\d{4}-\d{2}-\d{2})"/)?.[1];
  if(!date||new Date(date).toISOString().slice(0,10)!==date) throw Error('Invalid modified date '+url);
  return entry.replace('<lastmod>'+previous,'<lastmod>'+date);
});
if(output!==input){
  if(process.argv.includes('--check')) throw Error('Sitemap dates differ. Run npm run build.');
  writeFileSync(map,output);
}
