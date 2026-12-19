"""Regression tests against the supplied Project Dock submission ZIP.

Run with CHROMIUM=/path/to/chromium python sync-regression.py <path/to/dock.zip>.
All Chrome storage is synthetic. Each device is an isolated browser context.
Delivery of the encrypted sync data is simulated at explicit points. Requests
are served only from the local submission ZIP, with all other requests blocked.
"""
import argparse, hashlib, io, json, os, sys, tempfile
from pathlib import Path
from zipfile import ZipFile
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

FOLDER = dict(id='f-one', name='A', closed=False, parent='')
INITIAL = dict(folders=[FOLDER], locations={}, parents={}, folded=[], order=[], stars=[], pins={}, links={})
ORIGIN = 'https://extension.test/'
STUB = r"""
window.chrome = window.chrome || {};
let session = {};
function area(name) {
  const read = () => name ? JSON.parse(localStorage.getItem(name) || '{}') : structuredClone(session);
  const save = data => {if (name) localStorage.setItem(name, JSON.stringify(data)); else session = structuredClone(data);};
  return {
    get: async keys => {
      const d=read();
      return keys==null ? d : Object.fromEntries([keys].flat().filter(k => Object.hasOwn(d,k)).map(k => [k,d[k]]));
    },
    set: async values => save({...read(), ...values}),
    remove: async keys => {const d=read(); for (const k of [keys].flat()) delete d[k]; save(d);},
    clear: async () => save({})
  };
}
const noop = {addListener(){}};
chrome.storage = {local:area('legacy'), session:area(), sync:area('cloud'), onChanged:noop};
chrome.runtime = {
  id:'test', getURL:path=>'https://extension.test/'+path, onInstalled:noop, onStartup:noop,
  onMessage:{addListener(f){window.handler=f}},
  sendMessage:msg=>new Promise(resolve=>handler(structuredClone(msg),{id:'test',url:location.href},v=>resolve(structuredClone(v))))
};
window.opened=[]; chrome.tabs={create:async o=>opened.push(o.url)};
chrome.action={setBadgeBackgroundColor:async()=>{},setBadgeText:async o=>window.badge=o.text,setTitle:async()=>{}};
window.op=(localVault,arg)=>chrome.runtime.sendMessage({localVault,arg});
window.edit=async next=>{
  const expected=(await op('get','native3')).value.native3;
  return await new Promise(resolve=>handler({localVault:'saveState',arg:{expected,next}},
    {id:'test',url:'https://chatgpt.com/'},r=>resolve(r)));
};
"""
def check(condition, msg):
    if not condition:
        raise AssertionError(msg)

def status(p):
    return p.evaluate('chrome.runtime.sendMessage("syncFolders")')

def state(p):
    return p.evaluate("op('get','native3').then(r=>r.value.native3)")

def write(p, new):
    result=p.evaluate('s=>edit(s)',new)
    check(result and result.get('ok') and result.get('value') is True, f'edit rejected: {result}')
    return status(p)

def connect(p, action='enable', phrase="syntheticOnly"):
    p.fill('#pw',phrase)
    p.fill('#repeat',phrase)
    p.click('#'+action)
    p.wait_for_function("id=>!document.getElementById(id).disabled",arg=action)
    return p.locator('#security').inner_text()

def deliver(source, receiver):
    data = source.evaluate('localStorage.cloud')
    check(data is not None,'no encrypted sync data to deliver')
    receiver.evaluate('v=>localStorage.cloud=v',data)

def pair(device):
    a,b = device(),device()
    check(write(a, INITIAL)==-2,'expected local-only startup')
    msg=connect(a)
    check(status(a)==1,'initial create failed '+msg)
    deliver(a,b)
    msg=connect(b,'join')
    check(status(b)==1 and state(b)['folders']==[FOLDER],'initial join failed '+msg)
    return a,b

def delete_and_assign(device):
    a,b = pair(device)
    check(write(a,{**state(a),'folders':[]})==0,'A deletion failed')
    check(write(b,{**state(b),'locations':{'p:g-p-1':'f-one'}})==1,'B assignment failed')
    deliver(a,b)
    statuses=[status(b),status(b),status(b)]
    b.reload(); b.locator('#ready').wait_for()
    statuses.append(status(b))
    statuses.append(write(b,{**state(b),'stars':['p:g-p-2'],'starsTime':12345}))
    current=state(b)
    check(all(isinstance(x,int) and x>=0 for x in statuses),
          f'B sync counts [3 retries, reload, unrelated edit]={statuses}, state={current}')
    check(not current['folders'] and not current['locations'],
          f'deleted root folder or dangling assignment remained on B: {current}')
    deliver(b,a)
    check(status(a)==0 and state(a)['stars']==['p:g-p-2'] and not state(a)['locations'],
          f'unrelated star failed to reach A or stale folder revived: {state(a)}')
    return f'B sync counts {statuses}, unrelated star reached A'

def fold_and_rename(device):
    a,b = pair(device)
    changed = {**FOLDER,'name':'renamed','starred':True}
    check(write(a,{**state(a),'folders':[changed]})==1,'A folder edit failed')
    # Deliver the remote value before the automatic reconcile for B's local edit.
    # onChanged is deliberately deferred to avoid pulling the new name early.
    deliver(a,b)
    check(write(b,{**state(b),'folders':[{**FOLDER,'closed':True}]})==1,'B close failed')
    deliver(b,a)
    check(status(a)==1,'A follow-up sync failed')
    fa,fb=state(a)['folders'],state(b)['folders']
    check(all(len(x)==1 and x[0].get('name')=='renamed' and x[0].get('starred') is True for x in [fa,fb]),
          f'rename/star lost, A={fa}, B={fb}')
    check(fb[0].get('closed') is True, f'B close was ignored: {fb}')
    return f'preserved name and star on both devices, A={fa}, B={fb}'

def stop_clear_create(device):
    a=device()
    check(write(a,INITIAL)==-2,'expected local-only startup')
    msg=connect(a)
    check(status(a)==1,'initial create failed '+msg)
    a.click('#stop')
    a.wait_for_function("!document.getElementById('stop').disabled")
    check(status(a)==-2,'failed to stop')
    a.evaluate("localStorage.removeItem('cloud')")
    msg=connect(a,phrase='syntheticNew')
    statuses=[status(a),status(a)]
    a.reload(); a.locator('#ready').wait_for()
    statuses.append(status(a))
    check(statuses==[1,1,1] and state(a)['folders']==[FOLDER],
          f're-create failed: {msg}, sync counts={statuses}, local state={state(a)}')
    b=device()
    deliver(a,b)
    msg=connect(b,'join',phrase='syntheticNew')
    check(status(b)==1 and state(b)['folders']==[FOLDER],'fresh device could not join '+msg)
    return f're-created and reloaded, sync counts={statuses}, fresh device joined'

def run(browser, files, test):
    contexts=[]
    def device():
        ctx=browser.new_context(service_workers='block')
        contexts.append(ctx)
        def serve(r):
            u=urlsplit(r.request.url)
            name=u.path.lstrip('/')
            if u.scheme=='https' and u.netloc=='extension.test' and name in files:
                r.fulfill(body=files[name],content_type='text/html; charset=utf-8' if name.endswith('html') else 'text/javascript; charset=utf-8')
            else:
                r.abort()
        ctx.route('**/*',serve)
        p=ctx.new_page()
        p.set_default_timeout(5000)
        p.on('dialog',lambda dialog:dialog.accept())
        p.add_init_script(STUB+'\n'+files['sync.js'].decode())
        p.goto(ORIGIN+'restore.html')
        p.locator('#ready').wait_for()
        return p
    try:
        return test(device)
    finally:
        for ctx in contexts: ctx.close()

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('zip', type=Path)
    args=parser.parse_args()
    raw=args.zip.read_bytes()
    with ZipFile(io.BytesIO(raw)) as z:
        base='' if 'manifest.json' in z.namelist() else 'extension/'
        files={name:z.read(base+name) for name in ['manifest.json','sync.js','restore.js','restore.html']}
    print(f"ZIP {args.zip} v{json.loads(files['manifest.json'])['version']} SHA256 {hashlib.sha256(raw).hexdigest()}",flush=True)
    failed=0
    with tempfile.TemporaryDirectory(prefix='sync-tests-',dir=Path(__file__).resolve().parent) as tmp:
        os.environ['TMPDIR']=tmp
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),headless=True,
              args=['--no-sandbox','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND'])
            try:
                for test in (delete_and_assign,fold_and_rename,stop_clear_create):
                    try:
                        info=run(browser,files,test)
                        print('PASS',test.__name__,info,flush=True)
                    except Exception as err:
                        failed+=1
                        print('FAIL',test.__name__,type(err).__name__,str(err),flush=True)
            finally:
                browser.close()
    print(f'{3-failed}/3 passed',flush=True)
    return int(failed>0)

if __name__=='__main__':
    sys.exit(main())
