"""Package only the runtime assets. Keep the local development key out of the store upload."""
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
root = Path('extension')
manifest = json.loads((root/'manifest.json').read_text(encoding='utf-8'))
manifest.pop('key', None)
files = ['native.css', 'EMOJI-LICENSE.txt', 'main.js', 'sync.js']
files += [x+'.'+ext for x in ('guide','popup','restore') for ext in ('html','js')]
files += list(manifest['icons'].values())
files += ['_locales/'+x+'/messages.json' for x in ('en','ja','zh_CN','zh_TW','ko')]
assert all((root/f).is_file() for f in files)
assert manifest['permissions']==['storage']
assert manifest['content_scripts'][0]['matches']==['https://chatgpt.com/*']
with ZipFile('Project-Dock-'+manifest['version']+'-CWS.zip','w',ZIP_DEFLATED) as out:
    out.writestr('manifest.json',json.dumps(manifest,ensure_ascii=False,indent=2))
    for path in files:
        out.write(root/path,path)
