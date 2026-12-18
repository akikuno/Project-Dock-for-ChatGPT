"""Synthetic project navigation regression; no real project data or network."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from zipfile import ZipFile
import os,json
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
    page=browser.new_page()
    page.set_default_timeout(2500)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    state=dict(folders=[dict(id='f-life',name='Personal',parent='',closed=False)],locations={'n:Daily journal':'f-life'},parents={},folded=[],stars=['n:Daily journal'],order=['n:Daily journal','p:g-p-study'],pins={'n:Daily journal':[{'name':'Synthetic pin','url':'https://chatgpt.com/g/g-p-journal/c/synthetic-chat'}]},links={'n:Daily journal':[{'name':'Synthetic link','url':'https://example.org/'}]})
    opener=os.environ.get('PTO_ZIP')
    pto=''
    if opener:
        with ZipFile(opener) as z:
            assert json.loads(z.read('manifest.json'))['version']=='1.5.0.2'
            pto='\n'.join(z.read(f).decode() for f in ['resolve.js','fallback.js','click.js'])
    dock=Path('extension/main.js').read_text()
    css=Path('extension/native.css').read_text()
    if os.environ.get('DOCK_ZIP'):
        with ZipFile(os.environ['DOCK_ZIP']) as z:
            dock=z.read('extension/main.js').decode()
            css=z.read('extension/native.css').decode()
    scripts=(pto+'\n'+dock) if os.environ.get('PTO_FIRST')=='1' else (dock+'\n'+pto)
    page.add_init_script("""if(location.origin==='https://chatgpt.com'){
    window.chrome=window.chrome||{};const initial="""+json.dumps(state)+""";
    if(!localStorage.dock)localStorage.dock=JSON.stringify({native3:initial});
    chrome.storage={local:{get:async()=>JSON.parse(localStorage.dock),set:async v=>{localStorage.dock=JSON.stringify({...JSON.parse(localStorage.dock),...v})}},onChanged:{addListener(){}}};
    window.ptoMessages=[];
    chrome.i18n={getUILanguage:()=>'en',getMessage:k=>k};
    chrome.runtime={id:'test',sendMessage:async m=>m.localVault?({ok:true,value:await chrome.storage.local[m.localVault](m.arg)}):(window.ptoMessages.push(m),true),onMessage:{addListener(){}}};
    """+scripts+"""
    }""")
    page.add_init_script("document.addEventListener('DOMContentLoaded',()=>{let css=document.createElement('style');css.textContent="+json.dumps(css)+";document.head.append(css)})")
    page.route('**/*',lambda r:r.fulfill(content_type='text/html',body=Path('test-fixtures/project-navigation.html').read_text()))
    page.goto('https://chatgpt.com/')
    daily=page.locator('#daily')
    def filed():
        daily.locator('[data-pd-star]').wait_for()
        page.wait_for_function("""()=>{const b=document.querySelector('#daily'),f=document.querySelector('pd-folder');return b.dataset.pdDepth==='1' && b.querySelector('[data-pd-star]').getAttribute('aria-pressed')==='true' && b.getBoundingClientRect().top>f.getBoundingClientRect().top && b.getBoundingClientRect().top<document.querySelector('#study').getBoundingClientRect().top}""")
    filed()
    daily.locator('span').click()
    page.locator('#daily-chats a').wait_for()
    daily.locator('[data-pd-star]').wait_for()
    page.wait_for_timeout(300)
    print('After expansion:',daily.get_attribute('data-pd-depth'), daily.locator('[data-pd-star]').get_attribute('aria-pressed'),flush=True)
    if os.environ.get('EXPECT_REGRESSION')=='1':
        assert daily.get_attribute('data-pd-depth') is None
        assert daily.locator('[data-pd-star]').get_attribute('aria-pressed')=='false'
        assert page.evaluate("JSON.parse(localStorage.dock).native3.locations") == {'n:Daily journal':'f-life'}
        print('CONFIRMED original bug: project moved out of folder, star disappeared, saved assignment still exists')
        browser.close()
        raise SystemExit(0)
    filed()
    migrated=page.evaluate('JSON.parse(localStorage.dock).native3')
    assert migrated['locations']=={'p:g-p-journal':'f-life'}
    assert migrated['stars']==['p:g-p-journal'] and migrated['order'][0]=='p:g-p-journal'
    assert migrated['projectIds']=={'n:Daily journal':'p:g-p-journal'}
    assert migrated['pins']['p:g-p-journal'][0]['name']=='Synthetic pin'
    assert migrated['links']['p:g-p-journal'][0]['name']=='Synthetic link'
    daily.locator('span').click()
    page.locator('#daily-chats a').wait_for(state='detached')
    filed()
    page.reload()
    filed()
    # Repeated navigation must never reorder, re-migrate, or write new organization state.
    for _ in range(10):
        daily.locator('span').click()
        page.locator('#daily-chats a').wait_for()
        filed()
        daily.locator('span').click()
        page.locator('#daily-chats a').wait_for(state='detached')
        filed()
    assert page.evaluate('JSON.parse(localStorage.dock).native3')==migrated
    print('PASS 20 repeated clicks preserve folder, manual order, star, pin, link and stored state')
    # A React-style replacement of the native button by a direct link.
    page.evaluate("""()=>{const data=JSON.parse(localStorage.dock);delete data.native3.projectIds;data.native3.locations={'n:Daily journal':'f-life'};data.native3.stars=['n:Daily journal'];localStorage.dock=JSON.stringify(data)}""")
    page.reload()
    filed()
    page.evaluate("""()=>{const b=document.querySelector('#daily');b.onclick=()=>{b.outerHTML='<a href="/g/g-p-journal/project" id="daily"><span>Daily journal</span></a>';history.pushState({},'', '/g/g-p-journal/project')}}""")
    daily.locator('span').click()
    daily.wait_for()
    filed()
    assert daily.evaluate("e=>e.tagName")=='A'
    # A separate project with the same title must not inherit the learned ID.
    page.evaluate("""()=>{document.querySelector('#misc').insertAdjacentHTML('beforeend','<a id="duplicate" href="/g/g-p-different/project">Daily journal</a>')}""")
    page.locator('#duplicate [data-pd-star]').wait_for()
    assert page.locator('#duplicate [data-pd-star]').get_attribute('aria-pressed')=='false'
    assert page.locator('#duplicate').get_attribute('data-pd-depth') is None
    if opener:
        study=page.locator('#study a')
        page.evaluate('window.ptoMessages=[]')
        study.click(modifiers=['Control'])
        page.wait_for_function("""()=>window.ptoMessages.some(m=>m.path==='/g/g-p-study/project')""")
        assert page.url.endswith('/g/g-p-journal/project')
        study.click(button='middle')
        page.wait_for_function("""()=>window.ptoMessages.filter(m=>m.path==='/g/g-p-study/project').length===2""")
        study.focus();study.press('Control+Enter')
        page.wait_for_function("""()=>window.ptoMessages.filter(m=>m.path==='/g/g-p-study/project').length===3""")
        # Plain Dock actions must not produce new-tab requests.
        study.locator('[data-pd-star]').click()
        study.locator('[data-pd-star][aria-pressed=true]').wait_for()
        assert page.evaluate("window.ptoMessages.filter(m=>m.path).length")==3
        study.drag_to(page.locator('pd-folder .pd-open'),source_position={'x':25,'y':14})
        page.wait_for_function("()=>document.querySelector('#study a').dataset.pdDepth==='1'")
        assert page.evaluate("window.ptoMessages.filter(m=>m.path).length")==3
        print('PASS Tab Opener 1.5.0.2 Ctrl/middle/keyboard open request & ordinary Dock star and drag')
    print('PASS native node replacement and duplicate-title isolation')
    assert not errors,errors
    print('PASS expanding, collapsing and reloading preserve folder and star')
    browser.close()
