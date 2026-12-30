import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,existsSync} from 'node:fs'
import {facilityUrl,importSearch,readFilters,matchesCare} from '../new/profile.mjs'
import {nativeSearchReturn} from '../care-member-api.mjs'

const root=new URL('../new/',import.meta.url)
const origin='https://dolbomhannun.kr'
test('all new HTML entries stay in the preview and link to real documents',()=>{
  const pages=readdirSync(root).filter(name=>name.endsWith('.html'))
  assert.ok(pages.includes('care-analysis.html')&&pages.includes('care-saved.html'))
  for(const name of pages){
    const text=readFileSync(new URL(name,root),'utf8')
    assert.match(text,/name="robots" content="noindex/)
    // Runtime advertisement templates are scripts, not static page links.
    const markup=text.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
    for(const [,href] of markup.matchAll(/<a\s[^>]*?\bhref=["']([^"']+)["']/gi)){
      const url=new URL(href,origin+'/new/'+name)
      if(url.origin!==origin)continue
      assert.ok(url.pathname.startsWith('/new/'),name+' → '+href)
      assert.ok(existsSync(new URL(url.pathname.slice(5)||'index.html',root)),name+' → '+href)
    }
  }
  assert.match(facilityUrl({i:'0001',t:'B03'}),/^\.\/care-facility\.html\?/)
})
test('old match and gallery links retain valid conditions without overriding new keys',()=>{
  const fields=[{key:'feature-service',multiple:true,options:[['bath'],['meal']]},{key:'capacity',options:[['1-20'],['21-40']]}]
  const q=importSearch(new URLSearchParams('features=meal,x&grades=A,B&scores=high,mid&cap=21-40&sort=new&detail=001&vacancy=1'),fields)
  const filters=readFilters(q,fields)
  assert.deepEqual(filters['feature-service'],['meal'])
  assert.equal(q.get('institution'),'001')
  assert.equal(q.get('score'),'90,80')
  assert.equal(q.get('grade'),'A,B')
  assert.equal(q.get('sort'),'date')
  assert.equal(q.get('vacant'),'1')
  const matches=z=>matchesCare({z},filters,{}, {matches:()=>true})
  assert.deepEqual([20,21,40,41,null].map(matches),[false,true,true,false,false])
  const explicit=importSearch(new URLSearchParams('grade=A&grades=B&score=70&scores=high'),fields)
  assert.equal(explicit.get('grade'),'A')
  assert.equal(explicit.get('score'),'70')
})
test('only same-origin native search entries can return to the new map',()=>{
  assert.equal(nativeSearchReturn('/new/?type=daycare&detail=123&adminPreview=1',origin),'/new/index.html?type=daycare')
  assert.equal(nativeSearchReturn('https://other.example/new/index.html',origin),'/index.html')
  assert.equal(nativeSearchReturn('/new/institution-review.html',origin),'/index.html')
})
