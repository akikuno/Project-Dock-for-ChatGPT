"""Closed project drag and native wrapper replacement, synthetic data only."""
import json, os
from pathlib import Path
from playwright.sync_api import sync_playwright
state=dict(folders=[dict(id='f-work',name='Work',closed=False,parent='')],locations={},stars=[],order=[],parents={},folded=[],pins={},links={})
html='''<!doctype html><meta charset=utf-8><style>
body{margin:0;font:15px system-ui; background:#18191a;color:#eee}nav{width:320px;height:90vh;overflow:auto;padding:8px}nav button.project,nav a{box-sizing:border-box;display:flex;width:100%;height:40px;align-items:center;padding:8px;background:#222;color:#eee;border:0;text-decoration:none;text-align:left}ul{list-style:none;margin:0;padding-left:24px}section{margin:3px 0}</style>
<nav aria-label="Sidebar"><h3>Projects</h3><section id="group"></section><section><a id="other" href="/g/g-p-other/project">Other</a></section><h3>Recent chats</h3><a href="/c/recent">Recent</a></nav><main><h1>Fixture</h1></main>
<script>
window.pointerSeen=0;window.opened=0;
function row(open,replace=true){
 let block=document.querySelector('#group');
 if(replace || !block.querySelector('button')) block.innerHTML='<button id="closed" class="project"><span>Closed project</span></button><ul></ul>';
 let button=block.querySelector('button'),list=block.querySelector('ul');
 // A closed project in the real UI may omit aria-expanded.
 if(open)button.setAttribute('aria-expanded','true'); else button.removeAttribute('aria-expanded');
 list.innerHTML=open?'<li><a href="/g/g-p-closed/c/synthetic">Conversation</a></li>':'';
 button.onpointerdown=()=>window.pointerSeen++;
 button.onclick=()=>{window.opened++; const next=button.getAttribute('aria-expanded')!=='true';
   history.pushState({},'',next?'/g/g-p-closed/project':'/');
   row(next,true); // simulate React replacing the entire header on opening and collapsing
 };
}
row(false);
</script>'''
stale=os.environ.get("STALE_CHILD")=="1"
if stale:
    html=html.replace('>Other</a>','>Closed project</a>').replace('/g/g-p-closed/c/synthetic','/g/g-p-other/c/synthetic').replace('row(next,true);','row(next,true);setTimeout(()=>{if(next)document.querySelector("#group ul a").href="/g/g-p-closed/c/actual"},135);')
with sync_playwright() as w:
    browser=w.chromium.launch(executable_path=os.environ.get("CHROMIUM","/usr/bin/chromium"),headless=True,args=['--no-sandbox'])
    page=browser.new_page()
    page.set_default_timeout(3500)
    page.route('**/*',lambda r:r.fulfill(content_type='text/html',body=html))
    css=Path('extension/native.css').read_text()
    code=Path('extension/main.js').read_text()
    page.add_init_script("""window.chrome=window.chrome||{};const initial="""+json.dumps(state)+""";
    if(!localStorage.dock)localStorage.dock=JSON.stringify({native3:initial});
    chrome.storage={local:{get:async()=>JSON.parse(localStorage.dock),set:async v=>{localStorage.dock=JSON.stringify({...JSON.parse(localStorage.dock),...v})}},onChanged:{addListener(){}}};
    chrome.runtime={sendMessage:async m=>({ok:true,value:m.localVault==='saveState'?(await chrome.storage.local.set({native3:m.arg.next}),true):await chrome.storage.local[m.localVault](m.arg)}),onMessage:{addListener(){}}};
    chrome.i18n={getUILanguage:()=> 'en'};
    """+code+"""
    document.addEventListener('DOMContentLoaded',()=>{let style=document.createElement('style');style.textContent="""+json.dumps(css)+""";document.head.append(style)});
    """)
    page.goto('https://chatgpt.com/')
    source=page.locator('#closed');folder=page.locator('pd-folder')
    folder.wait_for()
    assert source.locator('pd-control').count()==0
    a=source.bounding_box();b=folder.bounding_box()
    page.mouse.move(a['x']+50,a['y']+18);page.mouse.down()
    page.mouse.move(b['x']+70,b['y']+15,steps=15);page.mouse.up()
    page.wait_for_function("JSON.parse(localStorage.dock).native3.locations['p:g-p-closed']==='f-work'")
    page.wait_for_function("document.querySelector('#closed').dataset.pdDepth==='1'")
    assert page.locator('#closed ul').count()==0
    assert page.evaluate('window.opened')==1
    assert 'p:g-p-other' not in page.evaluate("JSON.parse(localStorage.dock).native3.locations")
    if stale:
        print('PASS transient other-project child URL cannot misassign same-name project')
        browser.close()
        raise SystemExit(0)
    # Closing replaces the native node, removes aria-expanded and removes child IDs.
    source.locator('span').click()
    page.wait_for_function("window.opened===2 && document.querySelector('#closed').dataset.pdDepth==='1'")
    assert page.evaluate('window.pointerSeen')>=1, 'native pointerdown must reach native UI'
    assert source.locator('pd-control').count()==0
    page.wait_for_timeout(3700)
    page.evaluate("history.pushState({},'', '/g/g-p-other/project');row(false,true)")
    page.wait_for_function("document.querySelector('#closed').dataset.pdDepth==='1'")
    assert source.locator('pd-control').count()==0
    assert page.evaluate("JSON.parse(localStorage.dock).native3.locations['p:g-p-closed']")== 'f-work'
    source.locator('span').click()
    page.wait_for_function("window.opened===3 && document.querySelector('#closed').dataset.pdDepth==='1' && !!document.querySelector('#closed [data-pd-star]')")
    assert page.evaluate("JSON.parse(localStorage.dock).native3.locations['p:g-p-closed']")=='f-work'
    print('PASS closed drag, native pointerdown, full closed-row replacement, no secret controls, reopening preserves folder')
    browser.close()
