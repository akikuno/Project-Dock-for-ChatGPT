from playwright.sync_api import sync_playwright
from pathlib import Path
import json,os
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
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
 """+Path('extension/sync.js').read_text())
 p.route("**/*",lambda r:r.fulfill(path='extension/'+r.request.url.split('/')[-1]))
 p.goto("https://extension.test/restore.html")
 errors=[]
 p.on('dialog',lambda d:(errors.append(d.message),d.dismiss()))
 p.on('pageerror',lambda e:errors.append(str(e)))
 def pick(data):
  if not p.locator("#backup").evaluate("e=>e.open"):p.locator("#backup > summary").click()
  p.locator("input[type=file]").set_input_files({"name":"project-dock.json","mimeType":"application/json","buffer":json.dumps(data).encode()})
 def saved():return p.evaluate("op('get',['native3','history','pdPrefs','visit:p:a','previousImport']).then(r=>r.value)")
 phrase='試験用鍵'
 def unlock():
  p.fill('#phrase',phrase)
  p.click('#startVault')
  p.locator('#ready').wait_for()
 p.locator('#ready').wait_for()
 assert p.evaluate("op('automatic').then(r=>r.value)")
 assert p.is_visible('#enable') and p.is_visible('#join')
 assert not p.locator('#backup').evaluate('e=>e.open')
 assert not p.locator('#localMode').evaluate('e=>e.open')
 assert p.locator('#export,#convert,#backupPw,#backupRepeat').count()==0
 assert p.locator('#protect').evaluate("e=>!!(e.compareDocumentPosition(document.querySelector('#backup')) & Node.DOCUMENT_POSITION_FOLLOWING)")
 assert p.evaluate("()=>{install({reason:'install'});install({reason:'update'});return opened}")==['https://extension.test/guide.html']
 assert p.evaluate('box().then(x=>x.device.extractable===false)')
 assert p.evaluate("localStorage.cloud===undefined")
 before=saved()
 p.reload();p.locator('#ready').wait_for()
 assert saved()==before
 def switch(password,protect):
  if not p.locator("#localMode").evaluate("e=>e.open"):p.locator("#localMode > summary").click()
  p.click('#modeLabel')
  p.fill('#localPass',password)
  if protect:p.fill('#localRepeat',password)
  p.click('#switchMode')
  p.locator('#change:not([open])').wait_for(state='attached')
 assert not p.evaluate("op('protect','123').then(r=>r.ok)")
 switch(phrase,True)
 p.reload();p.wait_for_function("window.badge==='LOCK'");unlock()
 assert not p.evaluate("op('auto','1234').then(r=>r.ok)")
 switch(phrase,False)
 p.reload();p.locator('#ready').wait_for()
 assert saved()==before
 switch(phrase,True)
 print("PASS install guide once, no sync, automatic restart, lock badge, four characters, switch both ways")
 initial=saved()
 assert initial['native3']['aliases']['p:a']=='SecretTitle' and initial['history'][0]['at']==100 and initial['visit:p:a']==123
 assert set(p.evaluate('JSON.parse(localStorage.legacy)'))=={'pdEnrolled','pdRevision'}
 first=p.evaluate("box()")
 assert 'SecretTitle' not in str(first) and set(first)=={'format','salt','iv','data'}
 assert not p.evaluate("new Promise(resolve=>handler({localVault:'get',arg:'history'},{id:'test',url:'https://chatgpt.com/'},r=>resolve(r.ok)))")
 print('PASS migration, encrypted disk, metadata only, history permission')
 sample=dict(folders=[dict(id='f-one',name='研究',emoji='🔬',closed=False,parent='')],locations={'p:g-p-test2':'f-one'},parents={},folded=[],order=[],stars=[],pins={},links={})
 pick(sample)
 p.locator('#cancel').click()
 assert saved()==initial
 pick(sample)
 p.locator('#apply').wait_for()
 p.keyboard.press("Escape")
 assert saved()==initial and not p.locator('#apply').is_visible()
 pick(sample)
 p.locator('#apply').click()
 p.get_by_text('復元しました。',exact=False).wait_for()
 assert all(saved()['native3'][k]==v for k,v in sample.items())
 p.reload()
 assert not p.evaluate("op('set',{pdPrefs:{}}).then(r=>r.ok)")
 p.fill('#phrase','wrong password long enough')
 p.click('#startVault')
 p.locator('#warning').get_by_text('解除できません',exact=False).wait_for()
 assert not p.is_visible('#ready')
 unlock()
 p.locator('#now').get_by_text('🔬 研究').wait_for()
 pick({"folders":"broken"})
 p.get_by_text('ファイルを読み込めませんでした。',exact=False).wait_for()
 assert all(saved()['native3'][k]==v for k,v in sample.items()) and not errors,errors
 print('PASS preview, cancel, Escape, restore, reload, invalid JSON, no modal')
 pw='abcd'
 def enter():
  p.fill('#pw',pw);p.fill('#repeat',pw)
 # Create a synthetic legacy v1.4.1 file with the documented wire format.
 encrypted=p.evaluate("""async ({pw,value})=>{
 const utf=new TextEncoder();
 const salt=crypto.getRandomValues(new Uint8Array(16));
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const material=await crypto.subtle.importKey("raw",utf.encode(pw),"PBKDF2",false,["deriveKey"]);
 const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt"]);
 const format="ProjectDock-AES256-GCM-v1";
 const data=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:utf.encode(format+"backup")},key,utf.encode(JSON.stringify(value)));
 const b64=v=>btoa(String.fromCharCode(...new Uint8Array(v)));
 return {format,salt:b64(salt),iv:b64(iv),data:b64(data)};
 }""",{'pw':pw,'value':sample})
 assert '研究' not in json.dumps(encrypted,ensure_ascii=False)
 previous=saved()
 for attempt,value in [('bad',encrypted),(pw,dict(encrypted,data="AA"+encrypted['data'][2:]))]:
  p.fill('#unlock',attempt);pick(value)
  p.get_by_text('ファイルを読み込めませんでした。',exact=False).wait_for()
  assert saved()==previous and not p.is_visible('#apply')
 p.fill('#unlock',pw);pick(encrypted)
 p.locator('#summary').get_by_text('🔬 研究').wait_for()
 p.click('#cancel')
 enter();p.click('#join');p.get_by_text('まだ同期データ',exact=False).wait_for()
 enter();p.click('#enable');p.get_by_text('暗号化同期を有効にしました',exact=False).wait_for()
 p.click('#stop');p.get_by_text('このPCの同期鍵を削除しました',exact=False).wait_for()
 assert not errors,errors
 print("PASS no settings export, legacy encrypted import, wrong password, tampering, import preview, key store")
 for i in range(32):
  assert p.evaluate("async i=>{let state=(await op('get','native3')).value.native3;state.stars=['p:'+i];return (await op('set',{native3:state})).ok}",i)
 current=saved()
 assert len(current['history'])==30 and current['history'][0]['value']['stars']==['p:30']
 last=p.evaluate('box()')
 assert last['iv']!=first['iv'] and '研究' not in str(last)
 p.reload();unlock()
 assert saved()==current
 bad=dict(last,data=('B' if last['data'][0]=='A' else 'A')+last['data'][1:])
 p.evaluate('x=>box(x)',bad)
 assert not p.evaluate("op('set',{pdPrefs:{compact:false}}).then(r=>r.ok)")
 assert p.evaluate("box()")==bad
 p.reload()
 assert not p.evaluate("pw=>op('unlock',pw).then(r=>r.ok)",phrase)
 assert not p.evaluate("pw=>op('create',pw).then(r=>r.ok)",phrase)
 assert p.evaluate("box()")==bad
 p.evaluate('x=>box(x)',last)
 p.reload();unlock()
 assert saved()==current and not errors,errors
 print("PASS 30 snapshots, relock, wrong key, corrupted vault, recovery")
 p.evaluate("localStorage.legacy=JSON.stringify({pdEnrolled:true,pdPrefs:{compact:false}})")
 p.reload()
 assert not p.evaluate("pw=>op('unlock',pw).then(r=>r.ok)",phrase)
 assert p.evaluate("JSON.parse(localStorage.legacy).pdPrefs.compact") is False and p.evaluate('box()')==last
 print("PASS migration conflict retains both copies")
 b.close()