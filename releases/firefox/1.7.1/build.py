"""Prepare the two local packages. Run from any directory. Never rewrites signed packages."""
import argparse, json, re, shutil
from pathlib import Path
root=Path(__file__).resolve().parent
opt=argparse.ArgumentParser()
opt.add_argument('--chrome-id')
opt.add_argument('--firefox-id')
args=opt.parse_args()
if args.chrome_id or args.firefox_id:
    ids=[args.chrome_id,args.firefox_id]
    if not all(re.fullmatch(r'[0-9]+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com',v or '') for v in ids):
        opt.error('Supply both public OAuth client IDs')
    if ids[0]==ids[1] or ids[0].split('-')[0]!=ids[1].split('-')[0]:
        opt.error('Use two clients in the same Google Cloud project')
scope='https://www.googleapis.com/auth/drive.appdata'
shared=['drive-model.js','drive-api.js','drive.js']
for name in ('Firefox',):
    ff=name=='Firefox'
    path=root/name
    m=json.loads((path/'manifest.json').read_text(encoding='utf8'))
    m['permissions']=['storage','identity','alarms']
    m['optional_host_permissions']=['https://www.googleapis.com/*']
    m['content_security_policy']['extension_pages']=m['content_security_policy']['extension_pages'].replace("connect-src 'none'","connect-src https://www.googleapis.com")
    if ff:
        m['browser_specific_settings']['gecko']['data_collection_permissions']={'required':['none'],'optional':['websiteContent','authenticationInfo']}
        m['background']['scripts']=['drive-client.js',*shared,'sync.js']
        file=path/'drive-client.js'
        if args.firefox_id or not file.exists():
            file.write_text('globalThis.dockDriveFirefoxId='+json.dumps(args.firefox_id or '')+';\n',encoding='utf8')
    elif args.chrome_id:
        m['oauth2']={'client_id':args.chrome_id,'scopes':[scope]}
    (path/'manifest.json').write_text(json.dumps(m,indent=2)+'\n',encoding='utf8')
    for f in [*shared,'drive-ui.js','drive-guide.js']:
        shutil.copyfile(root/'shared'/f,path/f)
    def edit(f,old,new):
        file=path/f
        s=file.read_text(encoding='utf8')
        if new in s:return
        if old not in s or (s.count(old)!=1 and old!="(() => {"):raise ValueError((f,old))
        file.write_text(s.replace(old,new,1),encoding='utf8',newline='\n')
    edit('restore.html','<script src="restore.js"></script>','<script src="restore.js"></script>\n<script src="drive-ui.js"></script>')
    edit('restore.html','</style>','#drive{border-color:#8772dc}#drive h2{font-size:21px}#drive-create,#drive-now{background:#604bc2;color:white;font-weight:650}#drive [role=status]{font-weight:600}#drive [hidden]{display:none}</style>')
    edit('guide.html','<script src="guide.js"></script>','<script src="guide.js"></script><script src="drive-guide.js"></script>')
    edit('restore.js','    request("status").catch(() => "error").then((mode) => {','''    // A worker update can interrupt the first read. Never retry writes here.
    async function readStartupStatus() {
      for (let attempt = 0; attempt < 2; attempt++) {
        let timer;
        try {
          const timeout = new Promise(resolve => { timer = setTimeout(resolve, 4000); });
          const mode = await Promise.race([request("status"), timeout]);
          if (mode) return mode;
        } catch {} finally { clearTimeout(timer); }
      }
      return "error";
    }
    readStartupStatus().then((mode) => {''')
    if not ff:
        edit('sync.js','(() => {','importScripts("drive-model.js","drive-api.js","drive.js");\n(() => {')
    api='browser' if ff else 'chrome'
    key='syncKey' if ff else 'keyStore'
    edit('sync.js','    delete data.pdEnrolled;',"""    delete data.pdEnrolled;
    delete data.pdDriveStopping;""")
    edit('sync.js','  function queue() {',f'''  const drive = dockDrive({{api:{api},firefox:{str(ff).lower()},serial,disk,check,same,seal,unseal,derive,salt,encode,decode,fingerprint,browserKey:{key}}});
  function queue() {{''')
    edit('sync.js','  async function setupSync(arg) {','  async function setupSync(arg) {\n    if (await drive.active()) throw Error("Drive active");')
    edit('sync.js','  async function reconcile() {','  async function reconcile() {\n    if (await drive.active()) return -2;')
    edit('sync.js','        reply({ ok: true, value });','''        reply({ ok: true, value });
        if (op === "unlock" || op === "unlockPin" && value === true) void drive.run();''')
    edit('sync.js','    if (message === "syncFolders") {','''    if (message === "pdDriveVisit") {
      if (sender.id === '''+api+'''.runtime.id && sender.tab && sender.frameId === 0 &&
          sender.url?.startsWith("https://chatgpt.com/")) drive.visit();
      reply(true);
      return;
    }
    if (message === "syncFolders") {''')
    edit('main.js','(() => {','(() => {\n  const visitDrive = () => '+api+'.runtime.sendMessage("pdDriveVisit").catch(()=>{});\n  visitDrive();\n  window.addEventListener("online", visitDrive);')
    configured = ('.apps.googleusercontent.com' in (path/'drive-client.js').read_text(encoding='utf8')
                  if ff else bool(m.get('oauth2')))
    print(name,'configured' if configured else 'local build')


import zipfile
out=root/'dist'
out.mkdir(exist_ok=True)
with zipfile.ZipFile(out/'Project-Dock-1.7.1-Firefox-unsigned.zip','w') as z:
    for f in sorted(path.rglob('*'),key=lambda f:f.relative_to(path).as_posix()):
        if f.is_file():
            data=f.read_bytes()
            if f.name=='manifest.json':data=data.replace(b'\r\n',b'\n')
            z.writestr(zipfile.ZipInfo(f.relative_to(path).as_posix()),data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
