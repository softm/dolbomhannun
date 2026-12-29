import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const root='https://dolbomhannun.kr/';
const links=[...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
const schemas=html=>[...html.matchAll(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)]
  .flatMap(m=>{const obj=JSON.parse(m[1]);return obj['@graph']??obj;});

test('all public URLs have unique titles, descriptions, canonical and crawlable HTML',()=>{
  assert.ok(links.length>=831);
  assert.equal(new Set(links).size,links.length);
  const titles=new Set(),descriptions=new Set();
  for(const url of links){
    assert.ok(url.startsWith(root),url);
    assert.equal(new URL(url).search,'',url);
    assert.equal(new URL(url).hash,'',url);
    assert.notEqual(url,root+'index.html');
    const html=read(decodeURIComponent(url.slice(root.length))||'index.html');
    const head=html.split('</head>')[0];
    assert.deepEqual([...head.matchAll(/<link rel="canonical"[^>]*href="([^"]*)"/g)].map(m=>m[1]),[url],url);
    assert.deepEqual([...head.matchAll(/<meta property="og:url"[^>]*content="([^"]*)"/g)].map(m=>m[1]),[url],url);
    assert.doesNotMatch(head,/<meta[^>]+name="(?:robots|yeti)"[^>]*noindex/i,url);
    assert.equal((html.match(/<h1\b/gi)||[]).length,1,url);
    assert.ok(schemas(head).length,url);
    for(const [set,value] of [[titles,head.match(/<title>(.*?)<\/title>/s)?.[1]],[descriptions,head.match(/<meta name="description"[^>]*content="([^"]+)"/)?.[1]]]){
      assert.ok(value&&!set.has(value),url);
      set.add(value);
    }
  }
  console.log(links.length,'public URLs checked');
});

test('brand graph, stable home identity and direct links to all nine services',()=>{
  const home=read('index.html'), graph=schemas(home);
  for(const type of ['WebSite','Organization']){
    const node=graph.find(n=>n['@type']===type);
    const guide=schemas(read('service-guide.html')).find(n=>n['@type']===type);
    assert.equal(node['@id'],guide['@id']);
    assert.equal(node.url,root);
    assert.equal(node.name,'돌봄한눈');
  }
  assert.equal(graph.find(n=>n['@type']==='WebSite').publisher['@id'],root+'#organization');
  for(const n of graph.filter(n=>['WebApplication','WebPage'].includes(n['@type']))){
    assert.equal(n.url,root);
    assert.equal(n.dateModified,home.match(/name="dcterms.modified" content="([^"]+)"/)[1]);
  }
  assert.doesNotMatch(home,/document\.title\s*=|updateSeo\(|\$\(['"](?:canonicalUrl|ogUrl|structuredData)['"]\)/);
  const nav=home.match(/<nav aria-label="기관 유형별 이용 안내">(.*?)<\/nav>/s)[1];
  const destinations=new Set([...nav.matchAll(/href="([^"]+)"/g)].map(m=>root+m[1]));
  assert.deepEqual(destinations,new Set(links.filter(url=>url.endsWith('-map.html')&&!url.endsWith('/care-gap-map.html'))));
});

test('long-term excellent care has one canonical URL and 17 distinct provincial searches',()=>{
  const html=read('excellent.html');
  assert.ok(links.includes(root+'excellent.html'));
  const regions=[...html.matchAll(/href="excellent\.html\?region=([a-z]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(regions).size,17);
  for (const key of regions) assert.ok(html.includes('value="'+key+'"'),key);
  assert.match(read('index.html'),/href="excellent\.html"/);
  assert.ok(!links.some(url=>url.includes('excellent.html?')));
});
