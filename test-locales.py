from playwright.sync_api import sync_playwright
from pathlib import Path
import os,re
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
 p=b.new_page(viewport={'width':350,'height':630})
 p.set_default_timeout(3000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script("""window.chrome=window.chrome||{};
 const lang=new URLSearchParams(location.search).get("lang");
 chrome.i18n={getUILanguage:()=>lang};
 chrome.storage={onChanged:{addListener(){}},sync:{get:async()=>({})},local:{get:async()=>JSON.parse(localStorage.pref||'{}'),set:async v=>localStorage.pref=JSON.stringify(v)}};
 chrome.tabs={query:async()=>[{id:1}],sendMessage:async(_,m)=>m==="status"?{projects:3,chats:2}:false};
 chrome.runtime={onMessage:{addListener(){}},sendMessage:async m=>m.localVault?{ok:true,value:m.localVault==="status"?"open":m.localVault==="automatic"?true:{}}:-2};
 if(location.host==="chatgpt.com"){"""+Path('extension/main.js').read_text()+'\n}')
 def route(r):
  if r.request.url.startswith("https://chatgpt.com/"):
   r.fulfill(content_type='text/html',body=f"""<meta charset=utf-8><style>nav{{width:300px}}nav a,nav button{{display:block;height:36px}}</style><nav><h3>{heading}</h3><section><a href="/g/g-p-test/project">キャンセル</a><ul><li><a href="/c/test">Demo</a></li></ul></section><h3 id="recent">{recent}</h3><button aria-expanded="false">Recent sample</button></nav>""")
  else:r.fulfill(path='extension/'+r.request.url.split('/')[-1].split('?')[0])
 p.route('**/*',route)
 for code,lang,heading,recent,folder,save in [
  ('ja-JP','ja','プロジェクト','最近の項目','フォルダーを作成','同期設定'),
  ('en-US','en','Projects','Recents','New folder','Sync settings'),
  ('zh-Hans','zh-CN','项目','最近的聊天','新建文件夹','同步设置'),
  ('zh-TW','zh-TW','專案','最近的項目','新增資料夾','同步設定'),
  ('ko-KR','ko','프로젝트','최근 항목','새 폴더','동기화 설정'),
  ('ar','en','Projects','Recents','New folder','Sync settings')]:
  for page in ['guide','restore','popup']:
   p.goto('https://extension.test/'+page+'.html?lang='+code)
   p.wait_for_function('v=>document.documentElement.lang===v',arg=lang)
   if page=='guide':
    assert p.locator('figure svg').count()==2 and p.locator('li').count()==3
    assert p.locator('a[href="restore.html#protect"]').count()==1
    assert p.evaluate("Array.from(document.querySelectorAll('svg text')).every(t=>t.getBBox().x+t.getBBox().width<340)")
    if lang=='ja':
     p.set_viewport_size({'width':820,'height':830})
     p.emulate_media(color_scheme='dark')
     p.screenshot(path='/tmp/guide140.png',full_page=True)
     p.set_viewport_size({'width':350,'height':630})
   if page!='guide':p.locator('#ready').wait_for()
   if page=='restore':
    p.get_by_text({'ja':'このPCの同期は未設定です。','en':'Sync has not been set up on this PC.','zh-CN':'本机尚未设置同步。','zh-TW':'本機尚未設定同步。','ko':'이 PC에는 동기화가 설정되지 않았습니다.'}[lang],exact=True).wait_for()
    assert p.is_visible('#enable') and p.is_visible('#join')
    assert not p.is_visible('#history') and not p.locator('#export,#convert').count()
    if lang=='ja':
     p.set_viewport_size({'width':840,'height':820});p.emulate_media(color_scheme='dark')
     p.screenshot(path='/tmp/dock142-sync.png',full_page=True)
     p.set_viewport_size({'width':350,'height':630})
   if page=='popup':assert p.locator('#export').inner_text()==save
   if lang!='ja':assert not re.search('[ぁ-んァ-ヺ]',p.locator('body').text_content()),(lang,page,p.locator('body').text_content()[:200])
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(lang,page)
  p.goto('https://chatgpt.com/?lang='+code)
  p.add_style_tag(path='extension/native.css')
  item=p.locator('pd-create [data-pd-new]')
  item.wait_for()
  assert item.text_content()==folder
  assert p.locator('#recent pd-control, #recent + button pd-control').count()==0
  assert 'キャンセル' in p.locator('nav a').first.text_content()
  item.click()
  p.locator('dialog').wait_for()
  assert folder in p.locator('dialog').inner_text()
  print('PASS',lang)
 p.goto('https://extension.test/popup.html?lang=ja')
 p.select_option('#locale','zh-TW')
 p.wait_for_function("document.documentElement.lang==='zh-TW'")
 p.locator('#changed').wait_for()
 p.goto('https://extension.test/guide.html?lang=en')
 p.wait_for_function("document.documentElement.lang==='zh-TW'")
 assert not errors,errors
 print('PASS manual override')
 b.close()
