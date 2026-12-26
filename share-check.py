from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
base='http://127.0.0.1:'+str(server.server_port)
records=Path('care-records.mjs').read_text()
dialog=records[records.index('async function shareDialog('):records.index('// Shared links resolve')]
Path('fixture.html').write_text('<!doctype html><meta charset=utf-8><body></body>')
Path('care-member-api.mjs').write_text("""
export async function refreshSession(){}
export async function api(path,{method,body}){
 if(method==='PATCH'){window.log.push(body.delivery);return {}}
 window.created=body
 return {url:location.origin+'/care-share.html#test',id:'fake-id'}
}
""")
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/google-chrome')
 for ua,width,prefer in [('Desktop',1360,'copy'),('Android Mobile',390,'share'),('Android AdMobNative/1',320,'share')]:
  page=b.new_page(user_agent=ua,viewport={'width':width,'height':750})
  page.set_default_timeout(3500)
  page.goto(base+'/fixture.html')
  page.evaluate("""async()=>{window.log=[];Object.defineProperty(navigator,'share',{value:async data=>{window.sent=data.url}})
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async link=>window.copied=link}})
  Object.assign(window,await import('./care-share-activity.mjs'))
  }""")
  page.add_script_tag(content="const defaultFamilyShareTitle=()=> 'test',esc=x=>x;"+dialog)
  for kind in ['family','detail','basket']:
   if kind=='family':
    page.evaluate("shareDialog([{name:'sample'}])")
    page.get_by_text('7일 공유 링크 만들기').click()
   else:
    page.evaluate("kind=>sharePublic({kind,type:'daycare',ids:['sample'],title:'test'})",kind)
   page.locator('[data-link-action]').first.wait_for()
   assert page.locator('[data-link-action]').first.get_attribute('data-link-action')==prefer
   assert page.evaluate('created.kind')==kind
   if kind=='family': assert not page.evaluate('created.includeNotes || created.includeAnswers')
   for mode in ['share','copy']:
    page.locator('[data-link-action='+mode+']').click()
   assert page.evaluate('sent===copied && sent===location.origin+"/care-share.html#test"')
   page.wait_for_function('log.length===2')
   assert page.evaluate('log.splice(0)')==['shared','copied']
   page.locator('dialog [data-close]').click()
   page.locator('dialog').wait_for(state='detached')
   print('PASS',ua,kind,prefer)
  page.close()
 b.close()
server.shutdown()
