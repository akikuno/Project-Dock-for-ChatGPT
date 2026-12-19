from pathlib import Path
from playwright.sync_api import sync_playwright
import os, json

# Only synthetic project names and IDs are used in this fixture.
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
 p=b.new_page(viewport={'width':820,'height':630},color_scheme='dark')
 p.set_default_timeout(3000)
 state=dict(folders=[dict(id='f-root',name='Research',parent='',closed=False),dict(id='f-inner',name='Lab',parent='f-root',closed=False)],
    locations={'p:g-p-study':'f-inner','p:g-p-misc':'f-root'},parents={},folded=[],stars=['p:g-p-study'],order=[],pins={},links={},
    hidden={'p:g-p-misc':'Miscellaneous'})
 seed={'native3':state,'visit:p:g-p-study':100,'visit:p:g-p-misc':200}
 p.add_init_script("""
 const seed="""+json.dumps(seed)+""";
 window.chrome=window.chrome||{};
 window.data=JSON.parse(localStorage.data||JSON.stringify(seed));
 const update=(keys)=>window.onchangeMock?.({pdRevision:{newValue:{changed:keys}}},'local');
 window.update=(values)=>{Object.assign(data,values);localStorage.data=JSON.stringify(data);update(Object.keys(values))};
 window.clearVisit=()=>{for(const k of Object.keys(data))if(k.startsWith('visit:'))delete data[k];localStorage.data=JSON.stringify(data);update(['visitsCleared'])};
 chrome.i18n={getUILanguage:()=> 'en'};
 chrome.storage={local:{get:async k=>data},onChanged:{addListener:f=>window.onchangeMock=f}};
 chrome.runtime={sendMessage:async({localVault:op,arg})=>({ok:true,value:op==='get'?data:op==='set'?window.update(arg):op==='undoState'?(window.update({native3:arg.previous}),true):op==='saveState'?(window.update({native3:arg.next}),true):true}),onMessage:{addListener(){}}};
 """+Path('extension/main.js').read_text())
 p.route('**/*',lambda r:r.fulfill(content_type='text/html',body=Path('test-fixtures/project-navigation.html').read_text()))
 p.goto('https://chatgpt.com/')
 p.add_style_tag(path='extension/native.css')
 p.locator('pd-create').wait_for()
 for name in ['Research','Lab']:
  assert p.locator('pd-folder').filter(has=p.locator('.pd-open[aria-label="'+name+'"]')).locator('.pd-folder-count').inner_text()=='1'
 p.keyboard.press('Alt+Shift+k')
 d=p.locator('.pd-finder')
 q=d.locator('input')
 rows=d.locator('div:last-child > button')
 assert not d.locator('[data-filter=recent]').is_visible()
 q.fill('research lab notes')
 assert rows.count()==1 and 'Research / Lab' in rows.first.inner_text()
 assert 'Viewed' not in rows.first.inner_text()
 d.locator('[data-filter=stars]').click()
 assert rows.count()==1
 q.fill('misc')
 assert rows.count()==0
 d.locator('[data-filter=hidden]').click()
 assert rows.count()==1
 p.evaluate("document.querySelector('.pd-finder [data-current]').click()")
 assert d.is_visible() and p.evaluate("!!data.native3.hidden['p:g-p-misc']")
 rows.first.click()
 d.wait_for(state='detached')
 assert not p.evaluate("!!data.native3.hidden['p:g-p-misc']")
 p.locator('pd-undo-toast .pd-undo-action').wait_for()
 p.evaluate("document.querySelector('pd-undo-toast button').click()")
 assert not p.evaluate("!!data.native3.hidden['p:g-p-misc']")
 p.locator('pd-undo-toast .pd-undo-action').click()
 p.wait_for_function("!!data.native3.hidden['p:g-p-misc']")
 p.keyboard.press('Alt+Shift+k')
 d.locator('[data-filter=hidden]').click()
 d.locator('div:last-child > button').first.click()
 d.wait_for(state='detached')
 p.wait_for_function("!data.native3.hidden['p:g-p-misc']")
 p.locator('pd-folder').filter(has=p.locator('.pd-open[aria-label="Research"]')).locator('.pd-folder-count').get_by_text('2',exact=True).wait_for()
 p.evaluate("window.update({pdPrefs:{trackVisits:true}})")
 p.wait_for_timeout(150)
 p.keyboard.press('Alt+Shift+k')
 d.locator('[data-filter=recent]').click()
 p.wait_for_function("document.querySelectorAll('.pd-finder > div:last-child button').length===2")
 assert rows.first.get_attribute('aria-label')=='Miscellaneous'
 assert rows.nth(1).get_attribute('aria-label')=='Study notes'
 p.screenshot(path='/tmp/dock-finder144.png')
 p.evaluate("window.clearVisit()")
 p.wait_for_function("document.querySelectorAll('.pd-finder > div:last-child button').length===0")
 p.evaluate("window.update({pdPrefs:{trackVisits:false}})")
 d.locator('[data-filter=recent]').wait_for(state='hidden')
 p.keyboard.press('Escape')
 d.wait_for(state='detached')
 p.keyboard.press('Alt+Shift+k')
 q.fill('study')
 p.keyboard.press('Enter')
 p.wait_for_url('**/g/g-p-study/project')
 assert p.evaluate("Object.keys(JSON.parse(localStorage.data)).every(k=>!k.startsWith('visit:'))")
 print('PASS full paths, stars, explicit hidden restore, synthetic click blocked, recent order, clear, opt-out, native navigation')
 b.close()
