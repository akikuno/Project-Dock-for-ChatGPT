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
 assert p.evaluate("op('automatic').then(r=>r.value)")
 assert p.is_visible('#enable') and p.is_visible('#join')
 assert not p.locator('#backup').evaluate('e=>e.open')
 assert not p.locator('#localMode').evaluate('e=>e.open')
 assert p.locator('#export,#convert,#backupPw,#backupRepeat,#unlock,input[type=file]').count()==0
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
 # Content scripts cannot read or write recent history before opt-in.
 p.evaluate("""()=>{window.contentOp=(localVault,arg)=>new Promise(resolve=>handler({localVault,arg},{id:'test',url:'https://chatgpt.com/'},resolve))}""")
 assert p.evaluate("contentOp('get','visit:p:a').then(r=>r.value)")=={}
 assert not p.evaluate("contentOp('set',{'visit:p:a':Date.now()}).then(r=>r.value)")
 assert not p.evaluate("contentOp('setPref',{key:'trackVisits',value:true}).then(r=>r.ok)")
 assert not p.evaluate("contentOp('clearVisits').then(r=>r.ok)")
 assert p.evaluate("op('setPref',{key:'trackVisits',value:true}).then(r=>r.ok)")
 assert p.evaluate("contentOp('set',{'visit:p:b':Date.now()}).then(r=>r.ok)")
 assert not p.evaluate("contentOp('set',{'visit:n:secret title':Date.now()}).then(r=>r.ok)")
 assert p.evaluate("contentOp('get','visit:p:a').then(r=>r.value['visit:p:a'])")==123
 checkpoint=saved()
 assert p.evaluate("op('clearVisits').then(r=>r.ok)")
 after=saved()
 assert 'visit:p:a' not in after and all(after[k]==checkpoint[k] for k in ['native3','history','previousImport','pdPrefs'])
 assert p.evaluate("op('get','visit:p:b').then(r=>r.value)")=={}
 assert p.evaluate("op('setPref',{key:'trackVisits',value:false}).then(r=>r.ok)")
 print('PASS opt-in history, content boundary, stable IDs only, selective encrypted deletion')
 # Ordinary writes from stale tabs must also fail without replacing the committed state.
 before_save=saved()['native3']
 edit_a={**before_save,'stars':['p:a'],'starsTime':7}
 edit_b={**before_save,'order':['p:b'],'orderTime':8}
 assert p.evaluate("args=>contentOp('saveState',args).then(r=>r.value)",{'expected':before_save,'next':edit_a})
 assert not p.evaluate("args=>contentOp('saveState',args).then(r=>r.value)",{'expected':before_save,'next':edit_b})
 assert saved()['native3']==edit_a
 assert not p.evaluate("s=>contentOp('set',{native3:s}).then(r=>r.ok)",edit_b)
 assert p.evaluate("args=>contentOp('saveState',args).then(r=>r.value)",{'expected':edit_a,'next':before_save})
 print('PASS ordinary stale write rejected and content cannot bypass compare-and-set')
 # The serialized worker must not accept an undo after another device/tab has edited.
 before_undo=saved()['native3']
 edit_undo={**before_undo,'stars':['p:a'],'starsTime':1,'orderTime':9}
 assert p.evaluate("s=>op('set',{native3:s}).then(r=>r.ok)",edit_undo)
 assert not p.evaluate("s=>op('undoState',{expected:s,previous:s}).then(r=>r.value)",before_undo)
 assert saved()['native3']==edit_undo
 assert p.evaluate("args=>op('undoState',args).then(r=>r.value)",{'expected':edit_undo,'previous':before_undo})
 reverted=saved()['native3']
 assert reverted['stars']==before_undo['stars'] and reverted['starsTime']>1 and reverted['orderTime']==9
 print('PASS stale undo rejected, valid undo restores and retains unrelated sync clock')

 sample=dict(projectAppearance={'p:g-p-test2':{'emoji':'🧪','color':'#abc123'}},folders=[dict(id='f-one',name='研究',emoji='🔬',closed=False,parent='')],locations={'p:g-p-test2':'f-one'},parents={},folded=[],order=[],stars=[],pins={},links={})
 invalid={**sample,'projectAppearance':{'p:g-p-test2':{'color':'url(https://example.org/private)'}}}
 assert not p.evaluate("s=>op('set',{native3:s}).then(r=>r.ok)",invalid)
 assert p.evaluate("s=>op('set',{native3:s}).then(r=>r.ok)",sample)
 assert 'abc123' not in str(p.evaluate("box()")) and '🧪' not in str(p.evaluate("box()"))
 assert p.evaluate("s=>op('set',{native3:s}).then(r=>r.ok)",initial['native3'])
 p.reload();unlock()
 checkpoint=saved()
 pick_history()
 p.locator('#summary').get_by_text('🔬 研究').wait_for()
 p.locator('#cancel').click()
 assert saved()==checkpoint
 pick_history()
 p.locator('#apply').wait_for()
 p.keyboard.press("Escape")
 assert saved()==checkpoint and not p.locator('#apply').is_visible()
 pick_history()
 p.locator('#apply').click()
 p.get_by_text('復元しました。',exact=False).wait_for()
 assert all(saved()['native3'][k]==v for k,v in sample.items())
 assert saved()['previousImport']==checkpoint['native3']
 p.reload()
 assert not p.evaluate("op('set',{pdPrefs:{}}).then(r=>r.ok)")
 p.fill('#phrase','wrong password long enough')
 p.click('#startVault')
 p.locator('#warning').get_by_text('解除できません',exact=False).wait_for()
 assert not p.is_visible('#ready')
 unlock()
 p.locator('#now').get_by_text('🔬 研究').wait_for()
 assert not p.locator('input[type=file],#unlock').count()
 assert all(saved()['native3'][k]==v for k,v in sample.items()) and not errors,errors
 print('PASS encrypted history preview, cancel, Escape, restore, reload, no file import or modal')
 pw='abcd'
 def enter():
  p.fill('#pw',pw);p.fill('#repeat',pw)
 enter();p.click('#join');p.get_by_text('まだ同期データ',exact=False).wait_for()
 enter();p.click('#enable');p.get_by_text('暗号化同期を有効にしました',exact=False).wait_for()
 p.click('#stop');p.get_by_text('このPCの同期鍵を削除しました',exact=False).wait_for()
 assert not errors,errors
 # Explicit re-create after user clears synced storage: do not keep stale encryptedReady.
 sync_preserve=saved()['native3']
 p.evaluate("localStorage.cloud='{}'")
 enter();p.click('#enable');p.get_by_text('暗号化同期を有効にしました',exact=False).wait_for()
 assert saved()['native3']==sync_preserve
 p.click('#stop');p.get_by_text('このPCの同期鍵を削除しました',exact=False).wait_for()
 print("PASS sync re-create after explicitly stopping and clearing cloud; settings preserved")
 print("PASS no settings JSON import/export, sync setup and stop")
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