"""Synthetic Firefox regression. No ChatGPT requests, temporary profile."""
import tempfile,sys,json,os,threading,zipfile,time
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from selenium import webdriver
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.support.ui import WebDriverWait
class Page(BaseHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  self.send_response(200)
  self.send_header('Content-Type','text/html; charset=utf-8')
  self.end_headers()
  self.wfile.write("""<!doctype html><style>nav{width:280px}a{display:block;height:36px}</style>
  <nav id="sidebar"><h2>プロジェクト</h2><button id="more">もっと表示する</button>
  <h2>最近の項目</h2><button id="wrong">もっと表示する</button></nav>
  <script>
  window.loads=0;window.bad=0;window.n=0;window.opens=0;
  function add(k){while(n<k){
   const a=document.createElement('a');a.href='/g/g-p-'+String(n).padStart(32,'0')+'/project';a.textContent='Demo '+(n++%3);
   a.setAttribute('aria-expanded','false');
   if(n===14)a.textContent='TargetLast';
   a.onclick=e=>{e.preventDefault();opens++;a.setAttribute('aria-expanded',String(a.getAttribute('aria-expanded')!=='true'))};more.before(a);
  }}
  add(location.search.includes('loaded')?15:1);
  if(location.search.includes('ambiguous')){const other=more.cloneNode(true);other.id='other';more.after(other);other.onclick=()=>bad++}
  if(location.search.includes('busy'))more.setAttribute('aria-busy','true');
  wrong.onclick=()=>bad++;
  more.onclick=()=>{loads++;
    if(location.search.includes('late-control')){
      more.disabled=true;setTimeout(()=>more.disabled=false,520)
    }
    setTimeout(()=>{if(!location.search.includes('stalled'))add(Math.min(14,n+4))},120)};
  </script>""".encode())
opts=webdriver.FirefoxOptions()
opts.add_argument('-headless')
opts.set_preference('extensions.update.enabled',False)
opts.set_preference('toolkit.telemetry.enabled',False)
with ThreadingHTTPServer(('127.0.0.1',0),Page) as server,tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp,webdriver.Firefox(options=opts,service=Service(os.environ['GECKODRIVER'])) as d:
 threading.Thread(target=server.serve_forever,daemon=True).start()
 url='http://127.0.0.1:'+str(server.server_port)
 file=Path(tmp)/'trial.xpi'
 with zipfile.ZipFile(Path(sys.argv[1])) as src,zipfile.ZipFile(file,'w') as z:
  for name in src.namelist():
   if name.startswith('META-INF/'):continue
   b=src.read(name)
   if name=='manifest.json':
    m=json.loads(b)
    m['content_scripts'][0]['matches']=m['host_permissions']=['http://127.0.0.1/*']
    m['browser_specific_settings']['gecko'].pop('update_url')
    b=json.dumps(m).encode()
   if name=='sync.js':b=b.replace(b'https://chatgpt.com',url.encode())
   if name=='main.js':
    b=b.replace(b'https://chatgpt.com',url.encode()).replace(b'return await load();',b"""
      const initial=await load();if(initial.folders.length)return initial;
      const seed=structuredClone(initial),a=newFolder(seed,'Research'),b=newFolder(seed,'Talk');
      for(let i=0;i<14;i++)assign(seed,'p:g-p-'+String(i).padStart(32,'0'),i<13?a.id:b.id);
      const secret='p:g-p-'+String(14).padStart(32,'0');
      seed.hidden={[secret]:'SensitiveTestName'};
      seed.aliases={[secret]:'SyntheticSecretAlias'};
      a.closed=b.closed=true;
      if(!await request('saveState',{expected:initial,next:seed}))throw Error();
      return seed;""")
   z.writestr(name,b)
 d.get(url)
 handle=d.current_window_handle
 d.install_addon(str(file),temporary=True)
 time.sleep(.4);d.switch_to.window(handle)
 wait=WebDriverWait(d,6,poll_frequency=.1)
 js=d.execute_script
 def click(i):d.find_elements('css selector','.pd-open')[i].click()
 def stats():return js('return [loads,bad,opens,document.querySelectorAll("a pd-control").length,Array.from(document.querySelectorAll("nav a")).filter(a=>a.offsetWidth).length]')
 def start(q):
  d.get(url+'/?'+q)
  wait.until(lambda _:len(d.find_elements('css selector','.pd-open'))==2)
  assert js("return Array.from(document.querySelectorAll('.pd-folder-count'),c=>c.textContent.split('/').pop())")==['13','1']
  for i in range(2):
   if d.find_elements('css selector','.pd-open')[i].get_attribute('aria-expanded')=='true':click(i);time.sleep(.35)
  assert stats()[0]==0
 print('Firefox',d.capabilities['browserVersion'],flush=True)
 start('loaded')
 from selenium.webdriver import ActionChains
 from selenium.webdriver.common.keys import Keys
 def el(sel):return d.find_element('css selector',sel)
 # Simulate a site reset that hides native checkmarks. Exercise both click targets.
 for starred in (True,False):
  js("""const style=document.createElement('style');
  style.textContent='input[type=checkbox]{appearance:none;background:transparent}';
  document.head.append(style)""")
  el('pd-folder:has([aria-label="Talk"]) > button:last-child').click()
  box=el('[data-pd-folder-star]')
  assert box.is_selected()!=starred
  before=box.screenshot_as_png
  box.click()
  assert box.is_selected()==starred
  assert before!=box.screenshot_as_png,'Checkbox changed state but looks identical'
  el('label:has([data-pd-folder-star])').click()
  assert box.is_selected()!=starred
  box.send_keys(Keys.SPACE)
  assert box.is_selected()==starred
  el('dialog[open] button[type=submit]').click()
  def saved():
   return js("""const first=[...document.querySelectorAll('.pd-open')].sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top)[0];
   return first?.ariaLabel===arguments[0] &&
    document.querySelector('pd-folder:has([aria-label="Talk"]) .pd-folder-star')?.getAttribute('aria-pressed')===arguments[1]""",
    'Talk' if starred else 'Research',str(starred).lower())
  wait.until(lambda _:saved())
  time.sleep(.5)
  d.refresh()
  wait.until(lambda _:saved())
 print('PASS folder star visibility, label, Space, order and reload',flush=True)
 click(0);click(1)
 time.sleep(.7)
 assert not js("return document.body.innerHTML.includes('SyntheticSecretAlias') || document.body.innerHTML.includes('SensitiveTestName')")
 assert not el('nav a:last-of-type').is_displayed()
 print('PASS hidden DOM',flush=True)
 src=el('nav a')
 dest=el('.pd-open[aria-label="Talk"]')
 ActionChains(d).move_to_element_with_offset(src,-70,0).click_and_hold().pause(.25).move_by_offset(0,11).move_to_element(dest).pause(.4).release().perform()
 time.sleep(.65)
 counts=js("return [...document.querySelectorAll('.pd-folder-count')].map(x=>x.textContent)")
 print('drag',counts,stats(),flush=True)
 assert stats()[2]==0 and counts==['12','2']
 d.refresh()
 wait.until(lambda _:js("return [...document.querySelectorAll('.pd-folder-count')].map(x=>x.textContent)")==['12','2'])
 print('PASS drag closed and reload',flush=True)
 js("""const a=document.querySelector('nav a');history.pushState({},'',a.pathname);
 document.body.insertAdjacentHTML('beforeend','<main><h1>Demo</h1></main>');
 a.setAttribute('aria-expanded','true');a.insertAdjacentHTML('afterend','<div role="group"><a style="padding-left:42px" aria-current="page" href="'+a.pathname.replace('/project','/c/01234567-89ab-cdef-0123-456789abcdef')+'">ChatLabel</a></div>')""")
 wait.until(lambda _:d.find_elements('css selector','pd-tabs button'))
 chat=el('[aria-current="page"]')
 ActionChains(d).move_to_element(chat).perform()
 wait.until(lambda _:d.find_elements('css selector','[aria-current] pd-control button'))
 el('[aria-current] pd-control button').click()
 time.sleep(.7)
 assert chat.is_displayed()
 js("document.querySelector('[aria-current]').parentNode.remove()")
 time.sleep(.7)
 el('pd-tabs button').click()
 wait.until(lambda _:d.find_elements('css selector','pd-tabs a'))
 assert el('pd-tabs a').text=='ChatLabel'
 print('PASS current chat and project tab after removal',flush=True)
 js("""window.changes=0;new MutationObserver(()=>changes++).observe(document.querySelector('nav'),{childList:true,subtree:true,characterData:true})""")
 time.sleep(1)
 assert js('return changes')<4,js('return changes')
 print('PASS redraw',flush=True)
 js("document.querySelector('main').remove();history.pushState({},'', '/');document.querySelector('nav a').setAttribute('aria-expanded','true')")
 time.sleep(.7)
 a=js("return [...document.querySelectorAll('nav a')].filter(a=>a.offsetWidth).sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top)[0]")
 js("arguments[0].setAttribute('aria-expanded','true')",a)
 time.sleep(.4)
 assert a.get_attribute('aria-expanded')=='true'
 order=js("return [...document.querySelectorAll('nav a')].filter(a=>a.offsetWidth).sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top).map(a=>a.pathname)")
 a.find_element('css selector','[data-pd-move]').send_keys(Keys.ARROW_DOWN)
 time.sleep(.65)
 assert js("return [...document.querySelectorAll('nav a')].filter(a=>a.offsetWidth).sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top).map(a=>a.pathname)")[1]==order[0]
 assert stats()[2]==0
 print('PASS expanded reorder',flush=True)
 server.shutdown()
