import os, tempfile, zipfile, sys, time
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.support.ui import WebDriverWait
opts=webdriver.FirefoxOptions()
opts.add_argument('-headless')
opts.set_preference('extensions.update.enabled',False)
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp, webdriver.Firefox(options=opts,service=webdriver.FirefoxService(os.environ['GECKODRIVER'])) as d:
    wait=WebDriverWait(d,12)
    for path in sys.argv[1:]:
        name=Path(path).name
        multiple='Multi' in name
        target=Path(tmp)/name.replace('.zip','.xpi')
        with zipfile.ZipFile(path) as src,zipfile.ZipFile(target,'w') as dst:
            for n in src.namelist():
                if n.startswith('META-INF/'):continue
                b=src.read(n)
                if n in ('popup.html','popup.js','access-link.js'):
                    assert b'permissions.request' not in b and b'ai-popup.js' not in b
                if n=='access-guide.js':
                    b+=b"""\n;setTimeout(()=>{ if(document.querySelector('a[href="permissions.html"]')){location.hash='PASS';browser.tabs.create({url:browser.runtime.getURL('popup.html')});} },500);"""
                if n=='access-link.js':
                    b+=b"""\n;setTimeout(async()=>{
                      if(location.pathname==='/popup.html') document.getElementById('pd-site-settings').click();
                      else {
                        const boxes=document.querySelectorAll('input');
                        if(!document.querySelector('header+div p')||boxes.length!==(browser.runtime.getManifest().permissions.includes('scripting')?2:0))return;
                        if(boxes.length) {
                          boxes[0].click();
                          await new Promise(r=>setTimeout(r,300));
                          if(boxes[0].checked || boxes[0].disabled)return;
                        }
                        location.hash='PASS';
                      }
                    },750);"""
                if n in ('site-access.js','ai-popup.js'):
                    b=b.replace(b'api.permissions.request(grant)',b'Promise.resolve(false)').replace(b'browser.permissions.request(access)',b'Promise.resolve(false)')
                dst.writestr(n,b)
        addon=d.install_addon(str(target),temporary=True)
        def switch(page):
            for h in d.window_handles:
                d.switch_to.window(h)
                if d.current_url.endswith('/'+page):return h
        guide=wait.until(lambda _:switch('guide.html#PASS'))
        print('PASS fresh guide',name,flush=True)
        wait.until(lambda _:switch('permissions.html#PASS'))
        assert not switch('popup.html')
        print('PASS popup closes, separate permission page',name,flush=True)
        d.uninstall_addon(addon)
