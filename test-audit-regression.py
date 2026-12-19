from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
import os,json,hashlib
def fixture(f,state,path='/',html=None,pto=''):
    page=f.new_page()
    page.set_default_timeout(2400)
    page.on('pageerror',lambda e:print('pageerror',str(e)))
    page.route('**/*',lambda r:r.fulfill(content_type='text/html',body=html or Path('test-fixtures/project-navigation.html').read_text()))
    init="""if(location.origin==='https://chatgpt.com'){
    window.chrome=window.chrome||{};const initial="""+json.dumps(state)+""";
    if(!localStorage.dock)localStorage.dock=JSON.stringify({native3:initial});
    chrome.storage={local:{get:async()=>JSON.parse(localStorage.dock),set:async v=>{localStorage.dock=JSON.stringify({...JSON.parse(localStorage.dock),...v})}},onChanged:{addListener(){}}};
    window.ptoMessages=[];
    chrome.i18n={getUILanguage:()=>'en',getMessage:k=>k};
    chrome.runtime={id:'test',sendMessage:async m=>m.localVault?({ok:true,value:m.localVault==="saveState"?(await chrome.storage.local.set({native3:m.arg.next}),true):await chrome.storage.local[m.localVault](m.arg)}):(window.ptoMessages.push(m),true),onMessage:{addListener(){}}};
    """+pto+'\n'+assets['main.js'].decode()+'\n}'
    page.add_init_script(init)
    page.add_init_script("document.addEventListener('DOMContentLoaded',()=>{let css=document.createElement('style');css.textContent="+json.dumps(assets['native.css'].decode())+";document.head.append(css)})")
    page.goto('https://chatgpt.com'+path)
    page.wait_for_timeout(220)
    return page
def basic(**kwargs):
    return dict(folders=[],locations={},parents={},folded=[],stars=[],order=[],pins={},links={}) | kwargs
def state(page):
    return page.evaluate('JSON.parse(localStorage.dock).native3')

def expect(ok, msg):
    if not ok: raise AssertionError(msg)
def test_history_back(browser):
    page=fixture(browser,basic(aliases={'p:g-p-study':'Synthetic private B'},stars=['p:g-p-study'],projectAppearance={'p:g-p-study':{'emoji':'🧬'}}),'/g/g-p-study/project')
    page.evaluate("""()=>{history.pushState({},'','/');document.querySelector('#daily').onclick=()=>{document.querySelector('#daily').ariaExpanded='true'; document.querySelector('#daily-chats').innerHTML='<li><a href="/c/generic-journal">Synthetic entry A</a></li>'}}""")
    page.wait_for_timeout(700)
    page.locator('#daily span').click()
    page.wait_for_timeout(100)
    page.go_back()
    page.wait_for_timeout(750)
    expect(page.url.endswith('/g/g-p-study/project'),'test navigation did not reach B')
    expect(page.locator('#study [data-pd-star][aria-pressed=true]').count()==1, 'verified B must keep its star')
    expect(not page.locator('#daily [data-pd-alias],#daily[data-pd-alias],#daily pd-control,#daily pd-appearance,#daily-chats pd-control').count(), 'back to B granted identity to unverified A')
    expect(state(page)['stars']==['p:g-p-study'] and not state(page)['pins'],'unintended star/pin edit')
def replace_nav(new):
    base=Path('test-fixtures/project-navigation.html').read_text()
    return base[:base.index('<nav')]+'<nav>'+new+'</nav>'+base[base.index('<main'):base.index('<script>')]
def test_flat_siblings(browser):
    html=replace_nav('<button class="project" id="a" aria-expanded="false" role="treeitem">Independent A</button><a id="b" href="/g/g-p-b/c/chat-of-other">Separate recent B</a><a id="c" href="/g/g-p-c/project">Verified C</a>')
    p=fixture(browser,basic(aliases={'p:g-p-b':'Synthetic B alias'},stars=['p:g-p-b']),html=html)
    expect(p.locator('#c [data-pd-star]').count()==1, 'verified C is missing')
    expect(not p.locator('#a [data-pd-star],#a[data-pd-alias],#a [data-pd-alias]').count(),'same-level chat B granted identity to collapsed A')
def test_pending_pins(browser):
    pin=hashlib.sha256(b'pd-pin-v1:synthetic-chat').hexdigest()
    html=Path('test-fixtures/project-navigation.html').read_text().replace('</main>','<a id="oldChat" href="/g/g-p-journal/c/synthetic-chat">Journal chat</a></main>')
    page=fixture(browser,basic(pendingPins=[pin]),'/g/g-p-study/project',html)
    observed=state(page)
    expect(observed.get('pendingPins')==[pin] and not observed['pins'].get('p:g-p-study'), 'foreign chat consumed pending pin under B')
    page.evaluate("document.querySelector('#oldChat').remove()")
    page.locator('#daily span').click()
    page.wait_for_timeout(350)
    observed=state(page)
    expect(not observed.get('pendingPins') and len(observed['pins'].get('p:g-p-journal',[]))==1 and page.locator('#daily-chats [data-pd-fix="fixed"]').count()==1,'legitimate A did not receive its pending pin')
def test_form(browser):
    p=fixture(browser,basic())
    p.locator('[data-pd-new]').click()
    p.locator('form input').first.fill('Synthetic folder')
    p.evaluate("document.querySelector('dialog form').requestSubmit()")
    p.wait_for_timeout(150)
    expect(not state(p)['folders'],'folder persisted without an explicit save operation')
    p.locator("dialog[open]").get_by_role('button',name='Create',exact=True).click()
    p.wait_for_timeout(150)
    expect([f['name'] for f in state(p)['folders']]==['Synthetic folder'],'trusted create button must still work')
def test_hidden_duplicate(browser):
    html=replace_nav('<h3>Pinned</h3><a id="pinned" href="/g/g-p-b/project">Pin B</a><h3>Projects</h3><a id="project" href="/g/g-p-b/project">Project B</a><a href="/g/g-p-c/project">Project C</a>')
    p=fixture(browser,basic(hidden={'p:g-p-b':'Project B'}),html=html)
    visible=[sel for sel in ['#pinned','#project'] if p.locator(sel).is_visible()]
    p.keyboard.press('Alt+Shift+k')
    p.locator('[data-filter=hidden]').click()
    results=p.locator('.pd-finder > div:last-child > button')
    expect(results.count()==1 and not visible,'hidden copies remain visible '+str(visible)+' or finder contains '+str(results.count())+' matches')
    results.first.click()
    p.wait_for_timeout(180)
    expect(not state(p).get('hidden',{}).get('p:g-p-b') and all(p.locator(sel).is_visible() for sel in ['#pinned','#project']),'restore must reveal both copies')
def test_thread_swap(browser):
    html=replace_nav('<h3>Projects</h3><div><a id="project" href="/g/g-p-b/project">Project B</a><div id="thread" data-thread-id="chat-1">Chat</div></div>')
    p=fixture(browser,basic(pins={'p:g-p-b':[dict(name='Chat',url='https://chatgpt.com/c/chat-1')]}),html=html)
    expect(p.locator('#thread [data-pd-fix]').get_attribute('data-pd-fix')=='fixed','initial chat must be pinned')
    p.evaluate("document.querySelector('#thread').dataset.threadId='chat-2'")
    p.wait_for_timeout(750)
    expect(p.locator('#thread [data-pd-fix]').get_attribute('data-pd-fix')=='available','stale old pin still displayed on chat-2')
    p.locator('#thread [data-pd-fix]').press('Enter')
    p.wait_for_timeout(180)
    expect({x['url'].split('/')[-1] for x in state(p)['pins']['p:g-p-b']}=={'chat-1','chat-2'},'new chat control did not save correct chat')
def test_restore_race(b):
 p=b.new_page(viewport={"width":500,"height":600})
 p.set_default_timeout(2500)
 p.add_init_script("""
 window.chrome=window.chrome||{};
 const session={};
 function area(name){
 const read=()=>name?JSON.parse(localStorage.getItem(name)||'{}'):session;
 const save=data=>name?localStorage.setItem(name,JSON.stringify(data)):Object.assign(session,data);
 return {get:async keys=>{const d=read();return keys==null?d:Object.fromEntries([keys].flat().filter(k=>Object.hasOwn(d,k)).map(k=>[k,d[k]]))},
 set:async values=>save({...read(),...values}),remove:async keys=>{let d=read();for(let k of [keys].flat())delete d[k];save(d)}}
 }
 const noop={addListener(){}};
 chrome.storage={local:area('legacy'),session:area(),sync:area('cloud'),onChanged:noop};
 chrome.runtime={id:'test',getURL:p=>'https://extension.test/'+p,onInstalled:{addListener(f){window.install=f}},onStartup:noop,onMessage:{addListener(f){window.handler=f}},
 sendMessage:msg=>new Promise(resolve=>handler(structuredClone(msg),{id:'test',url:location.href},v=>resolve(structuredClone(v))))};
 window.opened=[];chrome.tabs={create:async o=>opened.push(o.url)};
 chrome.action={setBadgeBackgroundColor:async()=>{},setBadgeText:async o=>window.badge=o.text,setTitle:async()=>{}};
 window.op=(localVault,arg)=>chrome.runtime.sendMessage({localVault,arg});
 if(!localStorage.legacy){
 const old={folders:[],locations:{},parents:{},folded:[],stars:[],order:[],pins:{},links:{},aliases:{'p:a':'SecretTitle'}};
 localStorage.legacy=JSON.stringify({native3:old,history:[{at:100,value:old}],pdPrefs:{compact:true},'visit:p:a':123,previousImport:old,folderBackup:old});
 }
 window.box=change=>new Promise(resolve=>{
 let req=indexedDB.open("ProjectDockEncrypted");
 req.onsuccess=()=>{let db=req.result,t=db.transaction("vault","readwrite"),st=t.objectStore("vault"),r=st.get("current");
 r.onsuccess=()=>{if(change)st.put(change,"current")};t.oncomplete=()=>{db.close();resolve(r.result)}}
 });
 """+assets['sync.js'].decode())
 p.route("**/*",lambda r:r.fulfill(content_type='text/javascript' if r.request.url.endswith('.js') else 'text/html',body=assets.get(r.request.url.split('/')[-1],b'')))
 p.goto("https://extension.test/restore.html")
 errors=[]
 p.on('dialog',lambda d:(errors.append(d.message),d.dismiss()))
 p.on('pageerror',lambda e:errors.append(str(e)))
 def pick_history(index=0):
  if not p.locator("#backup").evaluate("e=>e.open"):p.locator("#backup > summary").click()
  p.locator(f'#history option[value="{index}"]').wait_for(state="attached")
  p.select_option('#history',str(index))
 def saved():return p.evaluate("op('get',['native3','history','pdPrefs','visit:p:a','previousImport']).then(r=>r.value)")
 phrase='試験用鍵'
 def unlock():
  p.fill('#phrase',phrase)
  p.click('#startVault')
  p.locator('#ready').wait_for()
 p.locator('#ready').wait_for()

 pick_history(0)
 p.evaluate("""async ()=>{
 const send=chrome.runtime.sendMessage;
 const expected=(await op('get','native3')).value.native3;
 chrome.runtime.sendMessage=async m=>{
   if (!window.sibling && m.localVault && !['get','status','automatic'].includes(m.localVault)) {
    const next={...expected,stars:['p:g-p-other'],starsTime:Date.now()};
    window.sibling=await new Promise(resolve=>handler({localVault:'saveState',arg:{expected,next}},{id:'test',url:'https://chatgpt.com/'},resolve));
   }
   return send(m);
 }
 }""")
 p.click('#apply')
 p.wait_for_function("document.querySelector('#msg').textContent.length>0")
 data=saved()
 expect(p.evaluate('window.sibling?.value')==True,'competing save was not accepted, fixture requires review')
 expect(data['native3']['stars']==['p:g-p-other'], 'restore overwrote a competing save, previousImport stars '+str(data.get('previousImport',{}).get('stars',[])))
 expect(not errors,'page error '+str(errors))
if __name__=='__main__':
 import sys
 target=Path(sys.argv[1]).resolve()
 os.chdir(Path(__file__).resolve().parent)
 if target.is_dir():
    if (target/'extension').is_dir(): target=target/'extension'
    assets={x.name:x.read_bytes() for x in target.iterdir() if x.is_file()}
 else:
    with ZipFile(target) as z: assets={x:z.read(x) for x in z.namelist()}
    print('SHA256',hashlib.sha256(target.read_bytes()).hexdigest())
 print('Manifest',json.loads(assets['manifest.json'])['version'],flush=True)
 failures=[]
 with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-background-networking','--disable-component-update'])
    for fn in [test_history_back,test_flat_siblings,test_pending_pins,test_form,test_hidden_duplicate,test_thread_swap,test_restore_race]:
       try:
           fn(browser)
           print('PASS',fn.__name__,flush=True)
       except Exception as error:
           failures.append(fn.__name__)
           print('FAIL',fn.__name__,str(error)[:380],flush=True)
       finally:
           for c in browser.contexts:c.close()
    browser.close()
 print('Failed',len(failures),'of 7')
 sys.exit(int(bool(failures)))
