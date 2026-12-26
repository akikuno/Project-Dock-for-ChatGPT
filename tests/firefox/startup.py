"""Firefox, disposable profile, synthetic sidebar only. Never visits ChatGPT."""
import json, sys, tempfile, threading, zipfile, os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.firefox.service import Service
from time import sleep

root=Path(sys.argv.pop(1)).resolve()
class Page(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type","text/html")
        self.end_headers()
        self.wfile.write(b"""<!doctype html><style>nav{width:260px}a{display:block;height:40px}</style>
        <nav id="sidebar"><h2>Projects</h2><a href="/g/g-p-abcdef12345678901234567890123456/project">Fixture</a></nav>
        <script>if(location.search=='?late')document.querySelector('nav').style.display='none'</script>""")

opts=webdriver.FirefoxOptions()
opts.add_argument('-headless')
opts.set_preference('extensions.update.enabled',False)
opts.set_preference('toolkit.telemetry.enabled',False)
driver=Service(os.environ['GECKODRIVER'])
with ThreadingHTTPServer(('127.0.0.1',0),Page) as site,tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as temp,webdriver.Firefox(service=driver,options=opts) as d:
    threading.Thread(target=site.serve_forever,daemon=True).start()
    url='http://127.0.0.1:'+str(site.server_port)
    def controls():
        return d.execute_script("return document.querySelectorAll('pd-control').length")
    print('Firefox',d.capabilities['browserVersion'],flush=True)
    for case in sys.argv[1:] or ['heading','normal','late','retry','locked','stars']:
        target=Path(temp)/(case+'.xpi')
        with zipfile.ZipFile(target,'w') as z:
            for f in (root/'Firefox').rglob('*'):
                if not f.is_file():continue
                b=f.read_bytes()
                if f.name=='manifest.json':
                    m=json.loads(b)
                    m['content_scripts'][0]['matches']=['http://127.0.0.1/*']
                    m['host_permissions']=['http://127.0.0.1/*']
                    m['browser_specific_settings']['gecko'].pop('update_url',None)
                    b=json.dumps(m).encode()
                if f.name=='main.js':
                    b=b.replace(b'https://chatgpt.com',url.encode())
                    if case=='heading':
                        b=b.replace(b'return await load();',b"""
                          const initial=await load();
                          initial.projectAppearance={
                            'p:g-p-abcdef12345678901234567890123456':{emoji:'\\u{1FAA1}',color:'#3388ff'},
                            'p:g-p-11111111111111111111111111111111':{color:'#448822'}
                          };
                          return initial;
                        """)
                    if case=='stars':
                        b=b.replace(b'return await load();',b"""
                          const initial=await load();
                          const nav=document.querySelector('nav');
                          nav.querySelector('a').remove();
                          const seeded=structuredClone(initial);
                          const folder=initial.folders[0] || newFolder(seeded,'Test');
                          for(let i=0;i<13;i++){
                            const id='g-p-'+String(i).padStart(32,'0');
                            const a=document.createElement('a');
                            a.href='/g/'+id+'/project';a.textContent='Fixture '+i;nav.append(a);
                            assign(seeded,'p:'+id,folder.id);
                          }
                          if(!initial.folders.length && !await request('saveState',{expected:initial,next:seeded}))throw Error();
                          return seeded;
                        """)
                    if case in ('retry','locked'):
                        b=b.replace(b'async function load() {',b'let failures=0; async function load() { if (++failures <= 2) throw Error("fixture");')
                    if case=='locked':
                        b=b.replace(b'async function request(op, arg) {',b'async function request(op, arg) { if(op==="status") return "locked";')
                z.writestr(f.relative_to(root/'Firefox').as_posix(),b)
        d.get(url)
        addon=d.install_addon(str(target),temporary=True)
        d.get(url+('/?late' if case=='late' else '/?refresh'))
        d.refresh()
        sleep(.3)
        d.switch_to.window(d.current_window_handle)
        WebDriverWait(d,5).until(lambda _:d.execute_script('return !document.hidden'))
        if case=='late':
            sleep(1)
            d.execute_script("document.querySelector('nav').style.display='block'")
        if case=='heading':
            wait=WebDriverWait(d,6)
            js=d.execute_script
            wait.until(lambda _:controls()==1)
            path='/g/g-p-abcdef12345678901234567890123456/project'
            js("""history.pushState({},'',arguments[0]);
              document.body.insertAdjacentHTML('beforeend','<main><div style="display:flex;align-items:center;gap:12px"><button id="icon"><svg width="40" height="40" stroke="blue"><circle cx="20" cy="20" r="16"/></svg></button><h1>Fixture</h1><button><svg width="32" height="32"></svg></button></div></main>');
              icon.setAttribute('onclick','this.dataset.clicked="yes"')""",path)
            def visible():
                return js("""const m=document.querySelector('main pd-appearance'),s=icon.querySelector('svg');
                  if(!m||m.dataset.emoji!==document.querySelector('nav pd-appearance')?.dataset.emoji)return false;
                  const a=m.getBoundingClientRect(),b=s.getBoundingClientRect();
                  return Math.abs(a.left-b.left)<1 && Math.abs(a.top-b.top)<1 && a.width===40 &&
                    getComputedStyle(s).opacity==='0' && getComputedStyle(m,'::before').content.includes('🪡') &&
                    document.querySelectorAll('main [data-pd-glyph]').length===1""")
            wait.until(lambda _:visible())
            d.find_element('id','icon').click()
            assert js('return icon.dataset.clicked')=='yes',js('return icon.outerHTML')
            js("icon.innerHTML='<svg width=40 height=40 stroke=blue></svg>'")
            wait.until(lambda _:visible())
            def route(dest):
                js("history.pushState({},'',arguments[0]);document.querySelector('main').append(document.createTextNode(''))",dest)
            route(path.replace('abcdef12345678901234567890123456','1'*32))
            wait.until(lambda _:js("""return !document.querySelector('main pd-appearance') &&
                getComputedStyle(icon.querySelector('svg')).stroke==='rgb(68, 136, 34)'"""))
            route(path)
            wait.until(lambda _:visible())
            for dest in [path.replace('/project','/c/123'),path.replace('abcdef','000000')]:
                route(dest)
                wait.until(lambda _:js("""return !document.querySelector('main pd-appearance,main [data-pd-glyph],[data-pd-heading-host]') &&
                  getComputedStyle(icon.querySelector('svg')).opacity==='1'"""))
            for tag,size,pair in [('h1',24,False),('h2',36,False),('h1',24,True)]:
                js("""const other=arguments[2]?'<button><svg width="40" height="40"></svg></button>':'';
                    document.querySelector('main').innerHTML='<div style="display:flex;align-items:center"><div style="display:flex">'+other+'<button><svg width="'+arguments[1]+'" height="'+arguments[1]+'"></svg></button></div><'+arguments[0]+'>Files</'+arguments[0]+'></div>'""",tag,size,pair)
                route(path)
                wait.until(lambda _:js('return !!document.querySelector("main pd-tabs")'))
                assert js("return !document.querySelector('main pd-appearance,main [data-pd-glyph]')"),tag
                route('/')
                wait.until(lambda _:js('return !document.querySelector("main pd-tabs")'))
            print('PASS heading emoji, click, redraw, same-name routes, color, cleanup and unrelated controls')
        elif case=='stars':
            def count():
                return len(d.find_elements('css selector','a [data-pd-star][aria-pressed=true]'))
            WebDriverWait(d,6).until(lambda _:controls()==13)
            for i in range(13):
                if i==2:
                    # ChatGPT replaces a project row during the third star click.
                    d.execute_script("""
                      window.addEventListener('click',e=>{
                        const a=e.target.closest('a');
                        const fresh=a.cloneNode(true);
                        fresh.querySelector('pd-control').remove();
                        a.replaceWith(fresh);
                      },{once:true,capture:true});
                    """)
                d.find_element('css selector',f'a[href*="{i:032d}"] [data-pd-star]').click()
                WebDriverWait(d,3).until(lambda _:count()==i+1)
            sleep(.5)
            d.refresh()
            WebDriverWait(d,5).until(lambda _:count()==13)
        elif case=='locked':
            sleep(4)
            assert not controls()
        else:
            WebDriverWait(d,8).until(lambda _:controls()>0)
            sleep(.6)
            assert controls()==1,controls()
            if case=='normal':
                d.execute_script("""
                  const nav=document.querySelector('nav');
                  nav.insertAdjacentHTML('beforeend','<div role="group"><a style="padding-left:42px;display:flex" aria-current="page" href="/g/g-p-abcdef12345678901234567890123456/c/01234567-89ab-cdef-0123-456789abcdef"><span class="truncate" dir="auto" style="flex:1;mask-image:linear-gradient(to right,black,transparent)">&#31563;&#12488;&#12524;</span></a></div>');
                """)
                WebDriverWait(d,5).until(lambda _:controls()==2)
                for width in [230,300]:
                    d.execute_script("document.querySelector('nav').style.width=arguments[0]+'px'",width)
                    sleep(.25)
                    info=d.execute_script("""
                      const title=document.querySelector('.truncate');
                      const pin=title.parentNode.querySelector('pd-control');
                      return [getComputedStyle(title).maskImage,title.scrollWidth<=title.clientWidth,
                              title.getBoundingClientRect().right<=pin.getBoundingClientRect().left+1];
                    """,width)
                    assert info==['none',True,True],(info,d.execute_script("return [...document.querySelectorAll('nav,a,.truncate,pd-control')].map(n=>[n.localName,n.getBoundingClientRect().left,n.getBoundingClientRect().right,getComputedStyle(n).paddingRight,n.style.cssText])"))
                print('chat label PASS')
                from selenium.webdriver import ActionChains
                d.execute_script("""
                  const project=document.querySelector('nav a'),chat=document.querySelector('[aria-current]');
                  project.style.display='flex';
                  project.firstChild.remove();
                  project.insertAdjacentHTML('afterbegin','<span class="truncate" dir="auto">Project name</span>');
                  chat.querySelector('.truncate').remove();
                  chat.insertAdjacentHTML('afterbegin','<div class="title-wrap"><span class="text">New title</span></div><svg width="16" height="16" aria-hidden="true"></svg>');
                  document.head.insertAdjacentHTML('beforeend','<style>nav a {align-items:center} .title-wrap{flex:1;display:flex;overflow:hidden}.text{white-space:nowrap}nav a:not(:hover) .title-wrap,nav a:not(:hover) .truncate{mask-image:linear-gradient(to right,black calc(100% - 120px),transparent calc(100% - 80px))}</style>');
                """)
                for width in (230,260,300):
                    d.execute_script("document.querySelector('nav').style.width=arguments[0]+'px'",width)
                    for selector in ('nav h2','[aria-current]','nav h2'):
                        ActionChains(d).move_to_element(d.find_element('css selector',selector)).perform()
                        sleep(.25)
                        info=d.execute_script("""
                          return [...document.querySelectorAll('.title-wrap,.truncate')].map(t=>{
                            const b=t.getBoundingClientRect(),c=t.closest('a').querySelector('pd-control');
                            return [getComputedStyle(t).maskImage,b.width,b.right<=c.getBoundingClientRect().left+1,getComputedStyle(t).visibility];
                          })
                        """)
                        assert len(info)==2 and all(m=='none' and w>35 and fit and vis=='visible' for m,w,fit,vis in info),(width,selector,info)
                print('PASS nested title + clock, project label, before/during/after hover')
        print(case,'PASS',flush=True)
        d.uninstall_addon(addon)
    site.shutdown()
