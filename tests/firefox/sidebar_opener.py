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
  add(location.search.includes('loaded')?14:1);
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
   if name=='main.js':
    b=b.replace(b'https://chatgpt.com',url.encode()).replace(b'return await load();',b"""
      const initial=await load();if(initial.folders.length)return initial;
      const seed=structuredClone(initial),a=newFolder(seed,'Research'),b=newFolder(seed,'Talk');
      for(let i=0;i<14;i++)assign(seed,'p:g-p-'+String(i).padStart(32,'0'),i<13?a.id:b.id);
      a.closed=b.closed=true;
      if(!await request('saveState',{expected:initial,next:seed}))throw Error();
      return seed;""")
   z.writestr(name,b)
 d.get(url)
 handle=d.current_window_handle
 d.install_addon(str(file),temporary=True)
 time.sleep(.4);d.switch_to.window(handle)
 opener=Path(tmp)/'opener.xpi'
 with zipfile.ZipFile(sys.argv[2]) as src,zipfile.ZipFile(opener,'w') as z:
  for name in src.namelist():
   if name.startswith('META-INF/'):continue
   data=src.read(name)
   if name.endswith('.js'):data=data.replace(b'https://chatgpt.com',url.encode())
   if name=='manifest.json':
    m=json.loads(data)
    m['host_permissions']=['http://127.0.0.1/*']
    for c in m['content_scripts']:c['matches']=m['host_permissions']
    m['browser_specific_settings']['gecko'].pop('update_url',None)
    data=json.dumps(m).encode()
   z.writestr(name,data)
 d.install_addon(str(opener),temporary=True)
 time.sleep(.6);d.switch_to.window(handle)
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
 click(0);click(1)
 time.sleep(.7)
 before=set(d.window_handles)
 el('nav a [data-pd-star]').click()
 time.sleep(.7)
 assert before==set(d.window_handles) and stats()[2]==0
 a=el('nav a')
 dest=a.get_attribute('href')
 ActionChains(d).move_to_element_with_offset(a,-70,0).key_down(Keys.CONTROL).double_click().key_up(Keys.CONTROL).perform()
 time.sleep(1)
 assert len(set(d.window_handles)-before)==1 and d.current_url==url+'/?loaded' and stats()[2]==0,(len(set(d.window_handles)-before),stats())
 d.switch_to.window(next(iter(set(d.window_handles)-before)))
 wait.until(lambda _:d.current_url==dest)
 print('PASS opener star, double Ctrl+click, original tab and destination',flush=True)
 server.shutdown()
