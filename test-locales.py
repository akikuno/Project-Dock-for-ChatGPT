from playwright.sync_api import sync_playwright
from pathlib import Path
import os,re,json,subprocess
# Verify every literal tr() call has all four non-Japanese translations.
messages=json.loads(subprocess.check_output(['node','-e',r"""
const fs=require('fs'),ts=require('typescript');
const source=fs.readFileSync('src/messages.ts','utf8');
const messages=eval('('+source.slice(source.indexOf('{'),source.lastIndexOf('};')+1)+')');
for(const file of fs.readdirSync('src').filter(v=>v.endsWith('.ts'))){
 const tree=ts.createSourceFile(file,fs.readFileSync('src/'+file,'utf8'),ts.ScriptTarget.Latest,true);
 function visit(n){
  if(ts.isCallExpression(n)&&n.expression.getText(tree)==='tr'&&ts.isStringLiteralLike(n.arguments[0])){
   const k=n.arguments[0].text;
   if(!messages[k]||messages[k].length!==4)throw Error(file+': '+k)
  }
  ts.forEachChild(n,visit);
 }
 visit(tree);
}
console.log(JSON.stringify(messages));
"""]))
def translated(key,lang):
 return key if lang=='ja' else messages[key][['en','zh-CN','zh-TW','ko'].index(lang)]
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
    assert not p.is_visible('#history') and not p.locator('#export,#convert,#unlock,input[type=file]').count()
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
  # Verify every label, option, and validation in the folder editor.
  d=p.locator('dialog')
  assert d.locator('strong').inner_text()==folder
  assert d.locator('select').first.locator('option').first.inner_text()==translated('プロジェクト一覧（フォルダーの外）',lang)
  name=d.locator('input').first
  assert name.get_attribute('placeholder')==translated('フォルダー名（例：研究プロジェクト）',lang)
  assert d.locator('.pd-toggle').inner_text()==translated('絵文字を選択 ▾',lang)
  emoji=d.locator('.pd-icon-line input')
  assert emoji.get_attribute('placeholder')==translated('絵文字を貼り付け',lang)
  assert emoji.get_attribute('aria-label')==translated('絵文字を入力',lang)
  assert d.locator('.pd-icon-line button').last.inner_text()==translated('標準に戻す',lang)
  color=d.locator('.pd-palette').first
  assert color.locator('button').evaluate_all("els=>els.map(e=>e.getAttribute('aria-label'))")==[translated(k,lang) for k in ['標準の色','レッド','オレンジ','イエロー','グリーン','ブルー','パープル','ピンク','任意の色']]
  assert color.locator('[data-pd-color="default"]').get_attribute('aria-pressed')=='true'
  assert d.locator('button[type=submit]').inner_text()==translated('作成',lang)
  d.locator('button[type=submit]').click()
  assert d.locator('[role=alert]').inner_text()==translated('フォルダー名を入力してください',lang)
  d.locator('.pd-toggle').click()
  categories=d.locator('.pd-picker select')
  assert categories.locator('option').all_text_contents()==[translated(k,lang) for k in ['おすすめ','顔・感情','人・身体','動物・自然','食べ物','旅行・場所','活動','道具','記号','旗']]
  emoji.fill('invalid')
  assert emoji.evaluate('e=>e.validationMessage')==translated('絵文字を1つ入力してください。',lang)
  d.locator('.pd-icon-line button').last.click()
  assert emoji.input_value()==''
  name.fill('研究')
  assert name.input_value()=='研究' # Never translate a user's folder name.
  d.get_by_role('button',name=translated('キャンセル',lang),exact=True).click()
  p.locator('nav a [data-pd-move]').first.click()
  d=p.locator('dialog[data-pd-tree]')
  group=d.locator('.pd-appearance-fields')
  assert group.locator('legend').inner_text()==translated('プロジェクトのアイコンと色',lang)
  palette=group.locator('.pd-palette')
  assert palette.get_attribute('aria-label')==translated('プロジェクトの色',lang)
  assert palette.locator('button').count()==9
  assert palette.locator('[data-pd-color="custom"]').get_attribute('aria-label')==translated('任意の色',lang)
  yellow=palette.locator('[data-pd-color="#ebc13b"]')
  assert yellow.get_attribute('aria-label')==translated('イエロー',lang)
  yellow.click()
  assert yellow.get_attribute('aria-pressed')=='true'
  palette.locator('[data-pd-color="custom"]').click()
  assert group.locator('input[type=color]').get_attribute('aria-label')==translated('色を選択',lang)
  d.get_by_role('button',name=translated('キャンセル',lang),exact=True).click()
  print('PASS',lang,'folder/project editor, emoji, colors, validation')
 p.goto('https://extension.test/popup.html?lang=ja')
 p.select_option('#locale','zh-TW')
 p.wait_for_function("document.documentElement.lang==='zh-TW'")
 p.locator('#changed').wait_for()
 p.goto('https://extension.test/guide.html?lang=en')
 p.wait_for_function("document.documentElement.lang==='zh-TW'")
 assert not errors,errors
 print('PASS manual override')
 b.close()
