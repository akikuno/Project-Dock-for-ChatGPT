"""Build both editions from the ChatGPT sources. No network or signing keys."""
from pathlib import Path
import json, re, zipfile, hashlib, io

ROOT = Path(__file__).resolve().parent
EXTRAS = {'ai-popup.js', 'ai-worker.js', 'ai-dock.js', 'ai-dock.css'}
SITES = ['https://claude.ai/*', 'https://gemini.google.com/*']
CHAT = 'https://chatgpt.com/*'
MULTI = 'preview-dock@akikuno.github.io'

def require(ok, message):
    if not ok:
        raise ValueError(message)

def encode(obj):
    return (json.dumps(obj, indent=2)+'\n').encode()

def pack(files):
    data = io.BytesIO()
    with zipfile.ZipFile(data, 'w') as z:
        for name, content in sorted(files.items()):
            info=zipfile.ZipInfo(name)
            info.create_system=3
            z.writestr(info, content, compress_type=zipfile.ZIP_DEFLATED)
    return data.getvalue()

def unpack(blob):
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        require(len(z.namelist()) == len(set(z.namelist())), 'duplicate file')
        return {k:z.read(k) for k in z.namelist()}

def combined(base, browser):
    m = json.loads(base['manifest.json'])
    m['name'] = m['action']['default_title'] = 'Project Dock for ChatGPT, Claude & Gemini'
    m['optional_host_permissions'] += SITES
    m['permissions'].append('scripting')
    if browser == 'Firefox':
        m['browser_specific_settings']['gecko']['id'] = MULTI
        scripts = m['background']['scripts']
        scripts.insert(scripts.index('sync.js'), 'ai-worker.js')
    else:
        m['background']['service_worker'] = 'multi-worker.js'
    return m

def verify(one, many, browser):
    a,b = unpack(one),unpack(many)
    m = json.loads(a['manifest.json'])
    require(m['content_scripts'][0]['matches']==[CHAT] and
            m['optional_host_permissions']==['https://www.googleapis.com/*'] and
            'scripting' not in m['permissions'], 'unexpected base permissions')
    require(json.loads(b['manifest.json']) == combined(a,browser), 'edition manifest drift')
    require(set(b)-set(a)==EXTRAS | ({'multi-worker.js'} if browser=='Chrome' else set()), 'unexpected files')
    for name in a.keys()-{'manifest.json'}:
        require(a[name]==b.get(name), 'ChatGPT mismatch: '+name)

def build(browser, version):
    folder=ROOT/browser
    files={p.relative_to(folder).as_posix():p.read_bytes() for p in folder.rglob('*') if p.is_file()}
    require(all(re.fullmatch(r'[a-z0-9-]+\.(js|css|html|png)|EMOJI-LICENSE.txt|_locales/[A-Za-z_]+/messages.json|manifest.json', n)
                for n in files), 'unexpected source path')
    extra={k:files.pop(k) for k in EXTRAS}
    m=json.loads(files['manifest.json'])
    m['version']=version
    m['permissions'].remove('scripting')
    for site in SITES:
        m['optional_host_permissions'].remove(site)
    if browser=='Firefox':
        m['background']['scripts'].remove('ai-worker.js')
    else:
        m.pop('key',None)
        m.pop('update_url',None)
        extra['multi-worker.js']=b"importScripts('ai-worker.js','drive-worker.js');\n"
        files['drive-worker.js']=files['drive-worker.js'].replace(b"'ai-worker.js',",b'')
        require(b'ai-worker.js' not in files['drive-worker.js'], 'worker entry changed')
    files['manifest.json']=encode(m)
    tag=b'<script src="ai-popup.js"></script>'
    page='permissions.html' if browser=='Firefox' else 'popup.html'
    require(files[page].count(tag)==1, 'popup entry changed')
    files[page]=files[page].replace(tag,b'<script src="optional-popup.js"></script>')
    files['optional-popup.js']=b"""if ((globalThis.browser || chrome).runtime.getManifest().permissions.includes('scripting')) {
  const script = document.createElement('script');
  script.src = 'ai-popup.js';
  document.body.append(script);
}
"""
    one=pack(files)
    many=pack({**files,**extra,'manifest.json':encode(combined(files,browser))})
    verify(one,many,browser)
    return one,many

if __name__=='__main__':
    version=json.loads((ROOT/'Firefox/manifest.json').read_bytes())['version']
    require(re.fullmatch(r'\d+(\.\d+){1,3}',version), 'invalid version')
    out=ROOT/'dist'/'paired'/version
    products={browser:build(browser,version) for browser in ['Firefox','Chrome'] if (ROOT/browser).is_dir()}
    out.mkdir(parents=True,exist_ok=True)
    for browser, blobs in products.items():
        for edition,blob in zip(['ChatGPT','Multi'],blobs):
            name=f'Project-Dock-{edition}-{version}-{browser}-unsigned.zip'
            (out/name).write_bytes(blob)
            print(name,hashlib.sha256(blob).hexdigest())

    source={'build.py':Path(__file__).read_bytes()}
    source.update({'Firefox/'+p.relative_to(ROOT/'Firefox').as_posix():p.read_bytes()
                   for p in (ROOT/'Firefox').rglob('*') if p.is_file()})
    readme=f'''# Project Dock {version} for Firefox

Both editions use the same ChatGPT files. The multi edition retains the
previous preview ID. Claude and Gemini require separate optional grants.
Their organization data is local only. Use only one Dock edition per site.

Extract the source ZIP on Linux or Windows and run python3 build.py from
this directory with Python 3.12. No network or third party tools required.
The script generates both unsigned packages under dist/paired/{version}/.
Compare extracted files if your zlib version differs.
'''
    for edition,blob in zip(['ChatGPT','Multi'],products['Firefox']):
        readme+=edition+' SHA256 '+hashlib.sha256(blob).hexdigest()+'\n'
    source['README.md']=readme.encode()
    (out/f'Project-Dock-{version}-Firefox-source.zip').write_bytes(pack(source))
