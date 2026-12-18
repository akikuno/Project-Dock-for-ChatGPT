from playwright.sync_api import sync_playwright
import os
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
 p=b.new_page(viewport={"width":346,"height":600},color_scheme="dark")
 p.set_default_timeout(2500)
 p.add_init_script("""window.chrome=window.chrome||{};window.settings={};chrome.storage={local:{get:async()=>settings,set:async v=>Object.assign(settings,v)}};chrome.runtime={getURL:p=>'https://extension.test/'+p,sendMessage:async m=>m.localVault?{ok:true,value:m.localVault==="status"?"open":await chrome.storage.local[m.localVault](m.arg)}:3};window.opened=[];chrome.tabs={create:async o=>opened.push(o.url),query:async()=>[{id:1}],sendMessage:async(id,msg)=>msg==="status"?{projects:13,chats:42}:msg==="hasReport"?window.started:msg==="diagnostics"?window.started=true:{samples:[]}}""")
 p.route("**/*",lambda r:r.fulfill(path='extension/'+r.request.url.split('/')[-1]))
 p.goto("https://extension.test/popup.html")
 p.locator("#compact").check()
 p.locator("#syncPins").check()
 assert p.evaluate("settings.pdPrefs.compact && settings.syncPins")
 assert p.evaluate("document.body.scrollHeight<580")
 p.screenshot(path="/tmp/popup110.png")
 p.locator('#export').click();p.locator('#import').click()
 assert p.evaluate('opened')==['https://extension.test/restore.html#protect','https://extension.test/restore.html#backup']
 p.locator("#diag").click()
 with p.expect_download() as d:p.locator("#diag").click()
 assert d.value.suggested_filename=="project-dock-diagnostic.json"
 print("PASS popup, preferences, diagnostic download")
 b.close()
