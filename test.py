from playwright.sync_api import sync_playwright
import os,tempfile
ext=os.path.abspath("extension")
with sync_playwright() as w,tempfile.TemporaryDirectory() as d:
 c=w.chromium.launch_persistent_context(d,executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),ignore_default_args=['--disable-extensions'],headless=True,args=['--disable-extensions-except='+ext,'--load-extension='+ext,'--no-sandbox'])
 if os.getenv('MOCK_EXTENSION')=='1':
  c.add_init_script("""if(location.origin==='https://chatgpt.com') {window.chrome=window.chrome||{};chrome.storage={local:{get:async()=>JSON.parse(localStorage.getItem('dock')||'{}'),set:async v=>{localStorage.setItem('dock',JSON.stringify({...await chrome.storage.local.get(),...v}));window.storageEvent?.({pdRevision:{newValue:{changed:Object.keys(v)}}},'local')}},onChanged:{addListener(fn){window.storageEvent=fn}}};chrome.runtime={sendMessage:async({localVault:op,arg})=>({ok:true,value:op==="undoState"?(await chrome.storage.local.set({native3:arg.previous}),true):op==="saveState"?(await chrome.storage.local.set({native3:arg.next}),true):await chrome.storage.local[op](arg)}),onMessage:{addListener(){}}};"""+open('extension/main.js').read()+'\n}')
  c.add_init_script("document.addEventListener('DOMContentLoaded',()=>{let css=document.createElement('style');css.textContent="+__import__('json').dumps(open('extension/native.css').read())+";document.head.append(css)})")
 page=c.new_page()
 page.set_default_timeout(3000)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('console',lambda m:print(m.text) if m.type=='error' else None)
 html="""<!doctype html><meta charset=utf-8><style>body{margin:0;font:14px system-ui;background:black;color:#eee}nav{width:335px;height:100vh;overflow:auto;padding:7px}a,nav button[aria-expanded]{box-sizing:border-box;text-decoration:none;color:inherit;border:none;font:inherit;text-align:left;display:flex;align-items:center;background:none;width:100%;height:39px;padding:0 6px}ul{margin:0;padding:0 0 0 24px}li{list-style:none}h3{color:#aaa;font-weight:500;font-size:13px}a:hover{background:#242424;border-radius:7px}</style>
 <nav aria-label="チャット履歴"><h3>ピン留め</h3>
 <a href="/c/normal">通常のチャット</a>
 <section id="lecture"><a href="/g/g-p-123/project">一般向けオンライン講義</a><ul>
 <li><a href="/c/one">スライド作成依頼</a></li>
 <li><a href="/c/two">講義日程</a></li>
 <li><a href="/c/three">講演情報確認メール</a></li>
 </ul></section>
 <section id="grant"><button data-project-id="g-p-grant" aria-expanded="true">ABC企画</button><ul>
 <li><a href="/c/four">研究概要シート作成</a></li>
 <li><a href="/c/five">サンプルの手続き</a></li></ul></section>
 <h3>最近</h3><a href="/c/recent">最近のチャット</a></nav>"""
 c.route('**/*',lambda r:r.fulfill(content_type='text/html',body=html))
 page.goto('https://chatgpt.com/c/normal')
 def row(n):return page.locator('nav [href="/c/'+n+'"]')
 def pin(n):row(n).hover();row(n).locator('pd-control button').click()
 def y(el):return el.bounding_box()['y']
 def checkpos(a,b):
  page.wait_for_function("""([a,b])=>document.querySelector(a).getBoundingClientRect().top<document.querySelector(b).getBoundingClientRect().top""",arg=[a,b])
 page.locator('pd-control').first.wait_for()
 assert page.locator('pd-control').count()==7
 assert not row('normal').locator('pd-control').count() and not row('recent').locator('pd-control').count()
 assert not page.locator('project-dock-root').count()
 pin('two')
 checkpos('[href="/c/two"]','[href="/c/one"]')
 page.locator('#grant [data-pd-star]').click()
 checkpos('#grant','#lecture')
 assert y(row('normal'))<y(page.locator('#grant'))
 page.reload()
 checkpos('#grant','#lecture')
 checkpos('[href="/c/two"]','[href="/c/one"]')
 if os.getenv('PREVIEW'):page.screenshot(path=os.environ['PREVIEW'],clip={'x':0,'y':0,'width':349,'height':455})
 pin('two')
 checkpos('[href="/c/one"]','[href="/c/two"]')
 page.locator('#grant [data-pd-star]').click()
 checkpos('#lecture','#grant')
 page.locator('#grant [data-pd-drag]').press('ArrowUp')
 checkpos('#grant','#lecture')
 page.evaluate("""document.querySelector('#lecture ul').insertAdjacentHTML('beforeend','<li><a href="/c/more">追加表示</a></li>')""")
 pin('more')
 checkpos('[href="/c/more"]','[href="/c/one"]')
 page.evaluate("""document.querySelector('a[href="/c/more"]').parentElement.remove()""")
 page.wait_for_timeout(200)
 assert page.locator('pd-extra').count()==0
 page.evaluate("""document.querySelector('#lecture ul').insertAdjacentHTML('beforeend','<li><a href="/c/more">追加表示</a></li>')""")
 page.locator('pd-extra').wait_for(state='detached')
 page.evaluate("""document.querySelector('#grant').outerHTML='<section id="grant"><button data-project-id="g-p-grant" aria-expanded="true">ABC企画</button><ul><li><a href="/c/four">研究概要シート作成</a></li><li><a href="/c/five">サンプルの手続き</a></li></ul></section>'""")
 pin('five')
 checkpos('[href="/c/five"]','[href="/c/four"]')
 page.evaluate("""history.pushState({},'', '/g/g-p-123/project');document.body.insertAdjacentHTML('beforeend','<main><h1>講義</h1><a href="/c/one">資料</a><a href="/c/two">予定</a></main>')""")
 page.locator('pd-tabs').wait_for()
 page.locator('pd-tabs button').first.click()
 page.locator('pd-tabs a').wait_for()
 assert page.locator('pd-tabs a').count()==1
 page.evaluate("""history.pushState({},'', '/c/normal');document.querySelector('main').remove();document.querySelector('nav').innerHTML='<a href="/g/g-p-flat/project">Project A</a><a style="padding-left:32px" href="/c/a">First</a><a style="padding-left:32px" href="/c/b">Second</a><a href="/g/g-p-next/project">Project B</a><a style="padding-left:32px" href="/c/c">Third</a><h3>最近</h3><a href="/c/global">Ordinary</a>'""")
 page.locator('pd-tabs').wait_for(state='detached')
 pin('b')
 checkpos('[href="/c/b"]','[href="/c/a"]')
 page.locator('[href="/g/g-p-next/project"] [data-pd-star]').click()
 checkpos('[href="/c/c"]','[href="/g/g-p-flat/project"]')
 checkpos('[href="/c/b"]','[href="/c/a"]')
 assert row('global').locator('pd-control').count()==0
 page.evaluate("""const a=document.querySelector('a[href="/c/a"]');a.insertAdjacentHTML('beforeend','<button aria-haspopup="menu">…</button>');a.lastElementChild.onclick=e=>{e.preventDefault();document.body.insertAdjacentHTML('beforeend','<div role="menu">Menu</div>')};void 0""")
 row('a').locator('[aria-haspopup]').click()
 page.locator('[data-pd-menu]').click()
 checkpos('[href="/c/a"]','[href="/c/b"]')
 if os.getenv('MOCK_EXTENSION')=='1':
  page.evaluate("""localStorage.setItem('dock',JSON.stringify({sections:[{projects:[{url:'https://chatgpt.com/g/g-p-123/project',star:true,tabs:[{id:'pins',items:[{name:'Legacy',url:'https://chatgpt.com/c/three'}]}]}]}]}))""")
  page.reload()
  checkpos('[href="/c/three"]','[href="/c/one"]')
  assert page.locator('#lecture [data-pd-star]').get_attribute('aria-pressed')=='true'
 page.evaluate("""document.querySelector('nav').innerHTML=`<button aria-expanded="true" id="pet"><svg width="20" height="20"></svg>テストボット</button>
 <div>ピン留め</div><a href="/g/g-p-999/c/random">音声入力で日記を記録</a>
 <div id="closed" data-project-id="g-p-closed" style="height:40px"><svg width="20" height="20"></svg>ABC企画</div>
 <div>プロジェクト</div>
 <section><div id="job" data-project-id="g-p-job" style="height:40px" tabindex="0"><svg width="20" height="20"></svg>2027-企画会議</div><ul><li><a href="/c/random2">来年度イベント要約</a></li></ul></section>
 <section><div id="target" data-project-id="g-p-target" style="height:40px"><svg width="20" height="20"></svg><span>DEMOITEM</span><button style="float:right;width:25px" aria-haspopup="menu">…</button></div><ul><li><a href="/c/progress">テスト資料の書き出し</a></li><li><a href="/c/paper">資料作成の運用方針<button style="position:absolute;right:26px;width:24px" id="native">📌</button></a></li></ul></section>`""")
 page.locator('#target [data-pd-star]').wait_for()
 assert page.locator('#pet pd-control').count()==0 and row('random').locator('pd-control').count()==0
 assert page.locator('nav [data-pd-star]').count()==3
 page.locator('#target [data-pd-star]').click()
 checkpos('#target','#job')
 checkpos('#closed','#target')
 row('paper').hover()
 action=row('paper').locator('[data-pd-fix]')
 assert action.get_attribute('data-pd-fix')=='available'
 rect=action.bounding_box()
 assert rect['x']+rect['width']<page.locator('#native').bounding_box()['x']
 assert action.locator('svg circle').get_attribute('fill')=='none'
 action.click()
 checkpos('[href="/c/paper"]','[href="/c/progress"]')
 assert action.get_attribute('data-pd-fix')=='fixed'
 assert action.locator('svg circle').get_attribute('fill')=='currentColor'
 assert action.get_attribute('aria-pressed')=='true'
 assert page.locator('#native').is_visible()
 assert page.locator('#native').inner_text()=='📌'
 page.mouse.move(450,300)
 if os.getenv('PREVIEW'):page.screenshot(path='/tmp/new31.png',clip={'x':0,'y':0,'width':349,'height':410})
 # Reproduce ChatGPT revealing two native controls inside, or beside, a shrinking link.
 page.evaluate("""() => {
 const css=document.createElement('style')
 css.textContent=`
 .outer{display:flex;align-items:center;width:100%;height:40px}
 #case2{width:calc(100% - 9px)} #case3{width:calc(100% - 5px)}
 .outer:hover{background:#222;border-radius:10px}
 .outer>a{flex:1;min-width:0;padding:0 7px;position:relative;overflow:hidden}
 .outer .title{white-space:nowrap;min-width:max-content;overflow:visible}
 .outer .actions{display:none;width:56px;height:24px;flex:none;font-size:14px;text-align:center}
 .outer:hover .actions {display:block}
 .outer .inside {position:absolute;right:3px;top:8px}
 .outer .inside button{width:24px}
 `
 document.head.append(css)
 document.querySelector('nav').innerHTML=`<h3>プロジェクト</h3><section>
 <div class="outer" id="case1"><a href="/g/g-p-777/project"><span class="title">DEMOITEM・プロジェクトの長いタイトルの表示テスト</span></a><div class="actions">…　✎</div></div>
 <ul><li class="outer" id="case2"><a href="/c/geometry"><span class="title">サンプル資料の更新手順についての長いタイトル</span></a><div class="actions">⚑　…</div></li>
 <li class="outer" id="case3"><a href="/c/layout"><span class="title">資料作成の運用方針についての長いタイトル</span><div class="actions inside"><button>⚑</button><button>…</button></div></a></li></ul>
 </section>`
 }""")
 page.locator('#case3 pd-control').wait_for()
 def metrics(i):
  return page.locator('#case'+str(i)).evaluate("""async el=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const rect=s=>el.querySelector(s).getBoundingClientRect()
  const label=rect('.title'),controls=rect('pd-control'),actions=rect('.actions')
  return [label.left,label.right,controls.left,controls.right,actions.left,actions.width,el.getBoundingClientRect().height,getComputedStyle(el.querySelector('.title')).overflow]}""")
 for width in [335,260,210]:
  page.locator('nav').evaluate('(el,w)=>el.style.width=w+"px"',width)
  for i in range(1,4):
   page.mouse.move(500,500)
   before=metrics(i)
   page.locator('#case'+str(i)).hover()
   after=metrics(i)
   axes=page.locator('nav pd-control button:last-child svg').evaluate_all("els=>els.map(el=>{const r=el.getBoundingClientRect();return r.left+r.width/2})")
   print(width,i,axes)
   assert len(axes)==3 and max(axes)-min(axes)<0.1
   assert after[:4]==before[:4] and after[6]==before[6]
   assert after[1]<=after[2]-2 and after[3]<=after[4] and after[5]>0 and after[7]=='hidden'
   if width==335 and i==2 and os.getenv('PREVIEW'):page.screenshot(path='/tmp/geom32.png',clip={'x':0,'y':0,'width':349,'height':205})
 page.locator('nav').evaluate('(el)=>el.style.width="335px"')
 page.mouse.move(500,500)
 page.locator('nav').evaluate('(el)=>el.style.width="335px"')
 # Native actions may be outside the link wrapper, or just occupy a grid track.
 page.evaluate("""()=>{
 const outer=document.querySelector('#case1'), link=outer.querySelector('a')
 const shell=document.createElement('div')
 shell.style.cssText='min-width:0;flex:1'
 link.before(shell);shell.append(link)
 link.style.overflow='hidden'
 outer.querySelector('.actions').style.width='56px'
 const css=document.createElement('style')
 css.textContent='#case1:hover{column-gap:0px} #case1.grid{display:grid;grid-template-columns:minmax(0,1fr) auto} #case1.grid:hover{column-gap:8px}'
 document.head.append(css)
 }""")
 for mode in ['flex','grid']:
  page.locator('#case1').evaluate('(e,mode)=>e.className="outer "+mode',mode)
  page.mouse.move(500,500)
  before=metrics(1)
  for repeat in range(4):
   page.locator('#case1').hover()
   after=metrics(1)
   print('Nested',mode,'shift',after[3]-before[3])
   assert after[:4]==before[:4],(before,after)
   assert after[1]<=after[2]-2 and after[3]<=after[4]
   page.mouse.move(500,500)
   assert metrics(1)[:4]==before[:4]
 page.evaluate("""()=>{const o=document.querySelector('#case1'), a=o.querySelector('a');a.parentElement.replaceWith(a);o.className='outer'}""")
 # A narrow or transient sibling must never move other titles or controls.
 page.locator('#case1').hover()
 positions=page.evaluate("""async () => {
 const next=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
 const sample=()=>['#case1 .title','#case1 pd-control','#case2 .title','#case2 pd-control'].map(s=>document.querySelector(s).getBoundingClientRect().right)
 const sibling=document.querySelector('#case3')
 await next()
 const samples=[sample()]
 for(let i=0;i<12;i++){
   sibling.style.width=i%2?'':'150px'
   await next()
   samples.push(sample())
 }
 return samples
 }""")
 print('Stationary hover positions:',set(map(tuple,positions)))
 assert len(set(map(tuple,positions)))==1
 page.locator('#case1 [data-pd-star]').click()
 pin('geometry')
 page.mouse.move(500,500)
 page.locator('#case2 [aria-pressed=true]').wait_for()
 if os.getenv('PREVIEW'):page.screenshot(path='/tmp/aligned.png',clip={'x':0,'y':0,'width':349,'height':195})
 page.reload()
 def setup():
  page.evaluate("""document.querySelector('nav').innerHTML='<h3>プロジェクト</h3>'+[1,2,3,4,5].map(n=>`<section id="p${n}"><a href="/g/g-p-test${n}/project">${["","研究プロジェクト","サンプル","2027-企画会議","DEMOITEM","demoAB"][n]}</a><ul>${n==1?'<li role="button">チャットはありません</li>':`<li><a href="/c/sub${n}">相談 ${n}</a></li>`}</ul></section>`).join('')""")
  page.locator('pd-create button').first.wait_for()
 def submit():
  page.locator('dialog button[type=submit]').click()
  page.locator('dialog').wait_for(state='detached')
  page.evaluate('''async ()=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))}''')
 def move(n,name):
  page.locator('#p'+str(n)+' [data-pd-move]').click()
  page.locator('dialog select[aria-label=移動先]').select_option(label=name)
  submit()
 def new(name):
  page.locator('dialog input[placeholder^=フォルダー]').fill(name)
  submit()
 setup()
 assert page.locator('#p1 [data-pd-star]').count()==1
 page.locator('pd-create [data-pd-new]').click()
 new("研究プロジェクト")
 move(4,"研究プロジェクト")
 checkpos('pd-folder','#p4')
 checkpos('#p4','#p2')
 def adjacent(a,b):
  page.wait_for_function("""([a,b])=>{const top=document.querySelector(a),next=document.querySelector(b);if(!top||!next)return false;const gap=next.getBoundingClientRect().top-top.getBoundingClientRect().bottom;return gap>-1 && gap<6}""",arg=[a,b])
  gap=y(page.locator(b))-y(page.locator(a))-page.locator(a).bounding_box()['height']
  assert -1<gap<6,(a,b,gap)
 adjacent('pd-folder','#p4')
 assert 'チャットはありません' not in page.locator('pd-folder').inner_text()
 page.locator('#p5 [data-pd-drag]').drag_to(page.locator('pd-folder .pd-open'))
 checkpos('#p5','#p2')
 adjacent('#p4','#p5')
 page.locator('pd-folder .pd-open').click()
 page.locator('#p4').wait_for(state='hidden')
 assert not row('sub5').is_visible() and row('sub2').is_visible()
 page.reload()
 setup()
 page.locator('#p4').wait_for(state='hidden')
 page.locator('pd-folder .pd-open').click()
 row('sub4').wait_for()
 adjacent('pd-folder','#p4')
 page.locator('pd-folder button[title="サブフォルダーを作成"]').click()
 new('解析')
 move(5,'研究プロジェクト / 解析')
 adjacent('pd-folder:nth-of-type(2)','#p5')
 if os.getenv('PREVIEW'):page.screenshot(path='/tmp/folders5.png',clip={'x':0,'y':0,'width':349,'height':700})
 page.locator('pd-folder .pd-open').last.click()
 page.locator('#p5').wait_for(state='hidden')
 assert row('sub4').is_visible()
 page.locator('pd-folder button[title="フォルダーを編集"]').last.click()
 page.once("dialog",lambda dialog:dialog.accept())
 page.locator('dialog .pd-delete').click()
 row('sub5').wait_for()
 move(4,'プロジェクト一覧（フォルダーの外）')
 adjacent('pd-folder','#p5')
 if os.getenv('MOCK_EXTENSION')=='1':
  page.evaluate("""localStorage.setItem('dock',JSON.stringify({native3:{parents:{'p:g-p-test4':'p:g-p-test1'},stars:[],order:[],folded:[],pins:{},links:{}}}))""")
  page.reload()
  setup()
  page.locator('pd-folder').wait_for()
  adjacent('pd-folder','#p4')
  assert not page.locator('#p1').is_visible()
  page.locator('pd-folder button[title="フォルダーを編集"]').click()
  page.locator('dialog input[type=checkbox]:not([data-pd-folder-star])').check()
  submit()
  assert page.locator('#p1').is_visible()
  page.evaluate("""() => {const a=document.createElement('div'),b=document.createElement('div');const n=document.querySelector('nav');n.append(a,b);for(const i of [1,2])a.append(document.querySelector('#p'+i));for(const i of [3,4,5])b.append(document.querySelector('#p'+i))}""")
  checkpos('#p4','#p2')
  adjacent("pd-folder","#p4")
  print('Migration and nested wrapper OK')
 def folder(n):return page.locator('pd-folder').filter(has=page.locator('.pd-open[aria-label="'+n+'"]'))
 def head(n):return folder(n).locator('.pd-open')
 def above(a,b):
  page.wait_for_function("""([a,b])=>document.querySelector('.pd-open[aria-label="'+a+'"]').getBoundingClientRect().top<document.querySelector('.pd-open[aria-label="'+b+'"]').getBoundingClientRect().top""",arg=[a,b])
 def edit(n):folder(n).locator('[title="フォルダーを編集"]').click()
 page.locator('[data-pd-new]').click()
 page.locator('.pd-toggle').click()
 page.locator('.pd-grid button[aria-label="🧬"]').click()
 new('実験')
 assert folder('実験').locator('.pd-emoji').inner_text()=='🧬'
 page.locator('[data-pd-new]').click()
 page.locator('[aria-label="絵文字を入力"]').fill('👩🏽‍🔬')
 new('論文')
 assert folder('論文').locator('.pd-emoji').inner_text()=='👩🏽‍🔬'
 head('論文').drag_to(head('実験'))
 above('論文','実験')
 head('論文').locator('.pd-emoji').drag_to(head('実験'))
 above('実験','論文')
 edit('研究プロジェクト')
 page.locator('.pd-toggle').click()
 page.locator('.pd-picker select').select_option(label='道具')
 page.locator('.pd-grid button[aria-label="🔬"]').click()
 submit()
 head('研究プロジェクト').drag_to(head('論文'))
 above('論文','研究プロジェクト')
 adjacent('pd-folder:has(.pd-open[aria-label="研究プロジェクト"])','#p4')
 page.reload()
 setup()
 above('論文','研究プロジェクト')
 assert folder('研究プロジェクト').locator('.pd-emoji').inner_text()=='🔬'
 assert folder('論文').locator('.pd-emoji').inner_text()=='👩🏽‍🔬'
 edit('実験')
 page.locator('.pd-picker').get_by_text('標準に戻す').click()
 submit()
 assert folder('実験').locator('.pd-emoji').count()==0
 print('Emoji and folder dragging OK')
 def nest(a,b):
  page.keyboard.down('Shift')
  try:head(a).drag_to(head(b))
  finally:page.keyboard.up('Shift')
 nest('論文','実験')
 page.locator('pd-folder[data-pd-depth="1"] .pd-open[aria-label="論文"]').wait_for()
 nest('実験','論文')
 assert head('実験').is_visible() and head('論文').is_visible()
 head('論文').drag_to(page.locator('pd-create'))
 page.locator('pd-folder:not([data-pd-depth]) .pd-open[aria-label="論文"]').wait_for()
 above('研究プロジェクト','論文')
 print('Nested move, cycle check and root drop OK')
 # Simulate an existing page-level drag sensor and a draggable wrapper.
 page.evaluate("""()=>{
 window.nativeStarts=0
 document.addEventListener('pointerdown',e=>{if(e.target.closest('[data-native-drag]'))window.nativeStarts++},true)
 const source=document.querySelector('#p2 > a')
 source.closest('section').draggable=true
 source.dataset.nativeDrag='yes'
 source.firstChild.textContent=''
 source.insertAdjacentHTML('afterbegin','<span class="project-name">テスト用–長いタイトル例</span>')
 }""")
 src=page.locator('#p2 .project-name')
 dest=folder('研究プロジェクト')
 head('研究プロジェクト').click()
 row('sub4').wait_for(state='hidden')
 def center(el):
  box=el.bounding_box()
  return box['x']+box['width']/2,box['y']+box['height']/2
 page.mouse.move(*center(src));page.mouse.down()
 page.mouse.move(*center(dest.locator('.pd-emoji')),steps=10)
 assert dest.get_attribute('data-pd-target')=='folder'
 assert page.evaluate('window.nativeStarts')==0
 page.mouse.up()
 row('sub4').wait_for()
 adjacent('pd-folder:has(.pd-open[aria-label="研究プロジェクト"])','#p2')
 assert src.locator('..').get_attribute('data-pd-depth')=='1'
 assert not page.locator('pd-preview').count()
 # Escape: cancel a prospective move without activating the folder.
 page.mouse.move(*center(src));page.mouse.down()
 page.mouse.move(*center(head('論文')),steps=6)
 page.keyboard.press('Escape');page.mouse.up()
 assert not page.locator('[data-pd-target]').count()
 adjacent('pd-folder:has(.pd-open[aria-label="研究プロジェクト"])','#p2')
 src.drag_to(folder('論文').locator('button[title="フォルダーを編集"]'))
 page.locator('pd-preview').wait_for(state='detached')
 assert not page.locator('dialog').count()
 adjacent('pd-folder:has(.pd-open[aria-label="論文"])','#p2')
 page.reload();setup()
 adjacent('pd-folder:has(.pd-open[aria-label="論文"])','#p2')
 page.locator('#p2 > a').click()
 page.wait_for_url('**/g/g-p-test2/project')
 print('Name drag, collapsed drop, native conflict, escape, move, reload, link click OK')
 print('Folders OK')
 # Short scrollport with flexible rows, storage updates, and ongoing page mutations.
 page.reload();setup()
 page.locator('nav').evaluate("""n=>{
 n.style.height='185px'
 n.insertAdjacentHTML('beforeend',Array.from({length:35},(_,i)=>'<a style="min-height:0" href="/g/g-p-long'+i+'/project">Project '+i+'</a>').join(''))
 }""")
 page.locator('[href*="long34"] pd-control').wait_for()
 for i in range(6):
  page.locator('[data-pd-new]').click()
  new('追加'+str(i))
  assert head('追加'+str(i)).evaluate("el=>{const r=el.getBoundingClientRect(),n=el.closest('nav').getBoundingClientRect();return r.top>=n.top && r.bottom<=n.bottom}")
 page.reload();setup()
 for i in range(6):assert head('追加'+str(i)).count()==1
 page.locator('nav').evaluate("""n=>{
 n.style.height='185px'
 n.insertAdjacentHTML('beforeend',Array.from({length:35},(_,i)=>'<a style="min-height:0" href="/g/g-p-long'+i+'/project">Project '+i+'</a>').join(''))
 }""")
 page.locator('[href*="long34"] pd-control').wait_for()
 page.mouse.move(140,120)
 page.mouse.wheel(0,5000)
 page.wait_for_function('''()=>{const n=document.querySelector("nav");return n.scrollTop>1200 && n.scrollTop+n.clientHeight>=n.scrollHeight-1}''')
 page.evaluate("""async()=>{for(let i=0;i<10;i++){document.querySelector("nav").setAttribute("data-state",String(i));await new Promise(r=>requestAnimationFrame(r))}}""")
 assert page.locator('[href*="long34"]').evaluate("el=>{const r=el.getBoundingClientRect(),n=el.closest('nav').getBoundingClientRect();return r.height>=38 && r.top>=n.top && r.bottom<=n.bottom}")
 print('Six new folders, reload, wheel to bottom, redraw OK')
 for title in ['最近の項目','Recent items','最近のチャット','Recents']:
  page.evaluate("""title=>{ document.querySelector("nav").innerHTML=`<h3>プロジェクト</h3>
   <a href="/g/g-p-real/project">DEMOITEM</a>
   <div id="recentHeader" data-sidebar-item style="display:flex;height:40px">
   <button aria-expanded="false"><span>${title}</span><svg></svg></button>
   <button aria-label="表示設定">設定</button><button aria-label="新規">作成</button></div>
   <ul><li><a href="/c/recent">通常</a></li><li><a href="/g/g-p-real/c/abc">履歴</a></li></ul>` }""",title)
  page.locator('[href="/g/g-p-real/project"] [data-pd-star]').wait_for()
  assert page.locator('#recentHeader pd-control,nav ul pd-control').count()==0
  assert page.locator('#recentHeader button').count()==3
 print('Recent headers and chats unchanged OK')
 # Nested native title button, separate drag layer, and overlay over drop target.
 page.reload();setup()
 page.locator('[data-pd-new]').click()
 new('研究')
 page.locator('[data-pd-new]').click()
 new('テスト1')
 move(2,'テスト1')
 page.evaluate("""()=>{
  const el=document.querySelector('#p2 > a')
  el.firstChild.remove()
  el.insertAdjacentHTML('afterbegin','<button class="title-button" style="width:145px;height:35px">テスト用–長いタイトル例</button>')
  document.querySelector('#p2').draggable=true
  window.starts=0
  document.addEventListener('pointerdown',e=>{if(e.target.closest('#p2'))window.starts++},true)
 }""")
 source=page.locator('.title-button')
 page.mouse.move(*center(source));page.mouse.down()
 page.mouse.move(*center(head('研究')),steps=8)
 assert page.evaluate("window.starts")==0
 assert folder('研究').get_attribute('data-pd-target')=='folder'
 page.evaluate("""()=>{let d=document.createElement('div');d.id='cover';d.style.cssText='position:fixed;inset:0;z-index:99999';document.body.append(d)}""")
 page.mouse.up()
 page.evaluate("document.querySelector('#cover').remove()")
 page.wait_for_timeout(120)
 adjacent('pd-folder:has(.pd-open[aria-label="研究"])','#p2')
 page.evaluate("""()=>{
  const p=document.querySelector('#p2')
  p.style.position='relative'
  p.insertAdjacentHTML('beforeend','<div class="sensor" style="position:absolute;left:4px;top:0;width:135px;height:38px"></div>')
 }""")
 page.locator('.sensor').drag_to(head('テスト1'))
 page.wait_for_timeout(120)
 adjacent('pd-folder:has(.pd-open[aria-label="テスト1"])','#p2')
 page.reload();setup()
 adjacent('pd-folder:has(.pd-open[aria-label="テスト1"])','#p2')
 print('Cross-folder drag, nested button, overlay, sibling sensor, reload OK')
 # Unrelated animations and tooltip churn must not trigger sidebar layout.
 result=page.evaluate("""async()=>{
 const nav=document.querySelector("nav"), el=document.createElement("div")
 document.body.append(el)
 let writes=0
 const observer=new MutationObserver(rs=>writes+=rs.length)
 observer.observe(nav,{subtree:true,childList:true,attributes:true,attributeFilter:['data-pd-place','data-pd-depth','data-pd-row']})
 for(let i=0;i<30;i++){
   el.textContent=String(i)
   nav.dispatchEvent(new Event('transitionend',{bubbles:true}))
   await new Promise(r=>requestAnimationFrame(r))
 }
 observer.disconnect()
 el.remove()
 return writes
 }""")
 print('Layout writes during 30 animation cycles',result)
 assert result==0
 if os.getenv('MOCK_EXTENSION')=='1':
  page.evaluate('localStorage.removeItem("dock")')
  page.reload();setup()
  page.locator('[data-pd-new]').click()
  new('test')
  for i in [2,3,4,5]:move(i,'test')
  def verify(order,favorites):
   page.evaluate('''async ()=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))}''')
   actual=page.evaluate("""()=>[2,3,4,5].sort((a,b)=>document.querySelector('#p'+a).getBoundingClientRect().top-document.querySelector('#p'+b).getBoundingClientRect().top)""")
   assert actual==order,(actual,order)
   for i in actual:
    assert page.locator('#p%d [data-pd-star]'%i).get_attribute('aria-pressed')==str(i in favorites).lower()
    assert page.locator('#p%d > a'%i).get_attribute('data-pd-depth')=='1'
  def reorder(a,b):
   page.locator('#p%d > a'%a).drag_to(page.locator('#p%d > a'%b),source_position={'x':35,'y':18},target_position={'x':35,'y':19})
  assert folder('test').locator('.pd-folder-count').inner_text()=='4'
  page.locator('[data-pd-new]').click();new('priority')
  edit('priority')
  page.locator('[data-pd-folder-star]').check()
  submit()
  folder('priority').locator('.pd-folder-star').wait_for()
  above('priority','test')
  page.reload();setup()
  above('priority','test')
  assert folder('priority').locator('.pd-folder-count').inner_text()=='0'
  edit('priority')
  page.locator('[data-pd-folder-star]').uncheck()
  submit()
  above('test','priority')
  verify([2,3,4,5],[])
  reorder(2,3)
  verify([3,2,4,5],[])
  reorder(5,4)
  verify([3,2,5,4],[])
  for i in [2,5]:page.locator('#p%d [data-pd-star]'%i).click()
  verify([5,2,3,4],[2,5])
  reorder(2,5)
  verify([2,5,3,4],[2,5])
  reorder(4,3)
  verify([2,5,4,3],[2,5])
  reorder(3,2)
  verify([2,5,3,4],[2,5])
  reorder(2,4)
  verify([5,2,3,4],[2,5])
  page.locator('#p3 [data-pd-move]').press('ArrowUp')
  verify([5,2,3,4],[2,5])
  page.locator('#p5 [data-pd-move]').press('ArrowDown')
  page.reload();setup()
  verify([2,5,3,4],[2,5])
  print('PASS folder order: unstarred, starred, boundaries, keys, reload')
  page.locator('.pd-collapse').click()
  page.locator('#p3').wait_for(state='hidden')
  page.locator('.pd-collapse').click()
  page.locator('#p3').wait_for()
  page.locator('#p3 [data-pd-move]').click()
  page.locator('[aria-label="表示名"]').fill('企画')
  submit()
  page.locator('[data-pd-alias="企画"]').wait_for()
  page.keyboard.press('Alt+Shift+k')
  query=page.locator('.pd-finder input')
  query.fill('test 企画')
  assert page.locator('.pd-finder [data-current]').count()==1
  assert not page.locator('.pd-filters [data-filter=recent]').is_visible()
  page.locator('.pd-filters [data-filter=stars]').click()
  assert page.locator('.pd-finder [data-current]').count()==0
  query.fill('')
  assert page.locator('.pd-finder > div:last-child button').count()==2
  page.locator('.pd-filters [data-filter=all]').click()
  assert page.evaluate("Object.keys(JSON.parse(localStorage.dock)).every(k=>!k.startsWith('visit:'))")
  page.keyboard.press('Escape')
  page.locator('#p3 [data-pd-move]').click()
  page.locator('dialog input[type=checkbox]').check()
  submit()
  page.locator('#p3').wait_for(state='hidden')
  page.locator('.pd-tools button').first.click()
  query.fill('企画')
  assert page.locator('.pd-finder [data-current]').count()==0
  page.locator('.pd-filters [data-filter=hidden]').click()
  page.locator('.pd-finder [data-current]').wait_for()
  page.evaluate("document.querySelector('.pd-finder [data-current]').click()")
  assert page.locator('.pd-finder').is_visible() and not page.locator('#p3').is_visible()
  page.locator('.pd-finder [data-current]').click()
  page.locator('#p3').wait_for()
  edit('test')
  page.locator('dialog [aria-label="フォルダーの色"]').locator('[data-pd-color="#398be9"]').click()
  submit()
  assert '3px' in folder('test').get_attribute('style')
  page.locator('.pd-tools button').first.click()
  page.get_by_role('button',name='複数選択').click()
  for n in ['企画','サンプル']:page.locator('.pd-finder').get_by_role('button',name=n,exact=True).click()
  page.locator('.pd-bulk button').click()
  page.locator('#p3 > a:not([data-pd-depth])').wait_for()
  page.locator('#p2 > a:not([data-pd-depth])').wait_for()
  page.locator('#p3 [data-pd-move]').focus()
  page.keyboard.press('Control+z')
  page.locator('#p3 > a[data-pd-depth]').wait_for()
  page.evaluate("""()=>chrome.storage.local.set({pdPrefs:{compact:true,auto:true}})""")
  page.locator('#p2 > a[data-pd-small]').wait_for()
  assert page.locator('#p2 > a').bounding_box()['height']==29
  page.evaluate("""()=>{document.querySelector('#p2 > a').onclick=e=>e.preventDefault()}""")
  page.locator('#p2 > a').click(position={'x':20,'y':12})
  row('sub3').wait_for(state='hidden')
  row('sub2').wait_for()
  page.keyboard.press('Alt+Shift+k')
  query.fill('demoit')
  page.keyboard.press('Enter')
  page.wait_for_url('**/g/g-p-test4/project')
  print('PASS collapse, alias, hide/reveal, color, bulk, undo, compact, auto, search')
 assert not errors,errors
 print('PASS')
 c.close()
