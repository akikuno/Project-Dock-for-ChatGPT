function dockDrive({api,firefox,serial,disk,check,same,seal,unseal,derive,salt,encode,decode,fingerprint,browserKey}) {
  const configId=firefox?globalThis.dockDriveFirefoxId:api.runtime.getManifest().oauth2?.client_id;
  const transport=dockDriveApi(api,firefox,configId);
  const model=dockDriveModel({check,same,fingerprint});
  const alarm='pdDrivePoll', scope='drive-v1', tick='pdDriveChange';
  let job=null, pending=false, timer, last=0, status='', controller, epoch=0, visitAt=0;
  const fail=code=>{throw Error(code);};
  const report=e=>['invalid','auth','permission','config','network','size','pass','existing','missing','busy','browser','locked','account','cancel','duplicate','cleanup','key','review','conflict'].includes(e.message)?e.message:'network';
  const namespace=transport.name||'ProjectDock.v1';
  const marker=namespace==='ProjectDock.v1'?'pdDriveStopping':namespace+'.stopping';
  const stopping=async()=>!!(await api.storage.local.get(marker))[marker];
  let closing=null,review=null;
  const get=async()=> (await disk.get('pdDrive')).pdDrive;
  const read=()=>serial(async()=>{
    const {pdDrive:cfg,native3:state,syncPins,pdDriveSlot}=await disk.get(['pdDrive','native3','syncPins','pdDriveSlot']);
    return {cfg,state,pins:syncPins===true,slot:pdDriveSlot};
  });
  // A single opaque receipt in the encrypted vault, with no login or decryption capability.
  async function slot(file,writer,s){
    const value=JSON.stringify([namespace,file,writer,s]);
    return encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))));
  }
  async function restrict() {if(await browserKey())fail('browser');}
  // Keep the wrapped secret inside the locked vault. The device key alone cannot open Drive.
  async function deviceKey(mode) {
    const db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open(namespace+'.wrapping',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('keys');
      req.onerror=req.onblocked=()=>reject(Error('key'));
      req.onsuccess=()=>resolve(req.result);
    });
    try {
      const fresh=mode==='create'?await crypto.subtle.generateKey({name:'AES-KW',length:256},false,['wrapKey','unwrapKey']):null;
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction('keys','readwrite'),store=tx.objectStore('keys');
        const req=store.get('device');
        req.onsuccess=()=>{
          if(mode==='clear')store.delete('device');
          else if(!req.result&&fresh)store.add(fresh,'device');
        };
        tx.oncomplete=()=>resolve(req.result||fresh);
        tx.onabort=()=>reject(Error('key'));
      });
    } finally {db.close();}
  }
  async function wrap(key) {
    const kek=await deviceKey('create');
    return encode(new Uint8Array(await crypto.subtle.wrapKey('raw',key,kek,'AES-KW')));
  }
  async function setupKey(pass,s) {
    if(typeof pass!=='string' || Array.from(pass.trim()).length<12 || pass.length>512) fail('pass');
    const k=await derive(pass,s,true);
    return k;
  }
  async function material(cfg) {
    const usage=['encrypt','decrypt'];
    try {
      if(cfg.raw&&!cfg.wrapped){
        const legacy=await crypto.subtle.importKey('raw',decode(cfg.raw),'AES-GCM',true,usage);
        cfg.wrapped=await wrap(legacy);
        delete cfg.raw;
      }
      const key=await crypto.subtle.unwrapKey('raw',decode(cfg.wrapped),await deviceKey('read'),'AES-KW','AES-GCM',false,usage);
      return {salt:cfg.salt,key};
    } catch {fail('key');}
  }
  async function unpack(box,k) {
    let v;
    try{v=await unseal(box,k,scope);}catch{fail('pass');}
    if(v?.v!==1||typeof v.writer!=='string'||!/^[-a-f0-9]{36}$/.test(v.writer)) fail('invalid');
    return v;
  }
  async function schedule(){
    const current=await api.alarms.get(alarm);
    if(current?.periodInMinutes!==5) await api.alarms.create(alarm,{periodInMinutes:5});
  }
  async function synchronize(action,pass,approval,requestedGroup) {
    const initial=action==='create'||action==='join';
    const start=epoch;
    const guard=()=>{if(start!==epoch || controller.signal.aborted)fail('cancel');};
    if(closing||await stopping())fail('cleanup');
    const before=await read();
    guard();
    if(!initial&&!before.cfg) return;
    if(initial&&before.cfg)fail('existing');
    // Restore a lost alarm after unlock, even offline or with no new edits.
    if(!initial) await serial(async()=>{guard();await schedule();});
    await serial(restrict);
    if(initial && (typeof pass!=='string'||Array.from(pass.trim()).length<12 ||pass.length>512)) fail('pass');
    guard();
    const group=initial?(requestedGroup??''):(before.cfg.group??'');
    if(typeof group!=='string'||(group!==''&&!/^[a-f0-9]{24}$/.test(group)))fail('invalid');
    const {service,files}=await transport.connect(action!=='auto'&&!approval,controller.signal,group);
    guard();
    if(action==='create' && files.length)fail('existing');
    if(action==='join' && !files.length)fail('missing');
    let cfg=before.cfg, key;
    if(initial) {
      const s=files.length?(await service.read(files[0].id)).salt:salt();
      key=await setupKey(pass,s);
      cfg={salt:s,group,writer:crypto.randomUUID(),root:files[0]?.id,base:{},records:{}};
    } else {
      if(!files.some(f=>f.id===cfg.root) || (cfg.file&&!files.some(f=>f.id===cfg.file))) fail('account');
      const migrate=!!cfg.raw;
      key=await serial(async()=>{
        guard();
        const result=await material(cfg);
        guard();
        if(migrate)await disk.set({pdDrive:cfg});
        return result;
      });
    }
    guard();
    const stamp=files.map(f=>[f.id,f.version]);
    if(!initial && !cfg.inflight && same(stamp,cfg.stamp) && before.pins===cfg.pins &&
       same(await model.snapshot(before.state,before.pins),cfg.base)) {
      last=Date.now();review=null;return;
    }
    let remote={}, own,anchor;
    const writers=new Set();
    for(const f of files) {
      const v=await unpack(await service.read(f.id),key);
      if(writers.has(v.writer))fail('duplicate');
      writers.add(v.writer);
      if(v.depends&&!files.some(x=>x.id===v.depends&&x.id<f.id))fail('missing');
      if(f===files[0])anchor=v.records;
      if(action==='join'&&before.slot&&before.slot===await slot(f.id,v.writer,cfg.salt)){
        cfg.writer=v.writer;
        cfg.file=f.id;
      }
      if(v.writer===cfg.writer) {own=f.id;cfg.recovered=v.records;}
      remote=model.union(remote,v.records);
    }
    if(cfg.file && own!==cfg.file) fail('account');
    if(cfg.recovered) {
      // A write may have reached Drive even if its HTTP response was lost.
      if(cfg.inflight && same(cfg.inflight.sent,cfg.recovered)) cfg.base=cfg.inflight.base;
      cfg.records=model.union(cfg.records,cfg.recovered);
      delete cfg.recovered;
    }
    delete cfg.inflight;
    const merged=await model.merge(before.state,cfg,remote,before.pins,initial);
    guard();
    const {incoming,outgoing}=merged;
    if(incoming||outgoing>=2){
      // Bind approval to the exact local snapshot and remote file versions.
      const payload=JSON.stringify([group,before.state,before.pins,stamp,incoming,outgoing,merged.base]);
      const signature=encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(payload))));
      guard();
      const reviewKey=namespace+'.review';
      const saved=(await api.storage.session.get(reviewKey))[reviewKey];
      guard();
      if(saved?.signature===signature&&saved.until>Date.now())review=saved;
      else {
        review={signature,token:crypto.randomUUID(),incoming,outgoing,until:Date.now()+300000};
        await api.storage.session.set({[reviewKey]:review});
      }
      if(action==='auto'||approval!==review.token)fail('review');
    }
    await api.storage.session.remove(namespace+'.review');
    review=null;
    if(initial)await serial(async()=>{guard();cfg.wrapped=await wrap(key.key);});
    const recheck=async()=>{
      guard();
      await restrict();
      const stored=await disk.get(['pdDrive','native3','syncPins']);
      if((stored.syncPins===true)!==before.pins || !same(stored.native3,before.state) ||
          stored.pdDrive?.writer!==before.cfg?.writer) {pending=true;fail('busy');}
    };
    const write=merged.changed || action==='create';
    if(write) {
      const replica=model.compact(merged.records,cfg.writer,own,files,anchor);
      const box=await seal({v:1,writer:cfg.writer,...replica},key,scope);
      const baseline=await model.snapshot(before.state,before.pins);
      await serial(async()=>{
        await recheck();
        // An edit, including an undo, can occur while a PATCH is in flight.
        // Save its baseline in the encrypted vault, never in extension local storage.
        if(!initial) await disk.set({pdDrive:{...cfg,inflight:{base:baseline,sent:replica.records}}});
      });
      if(action==='create' && (await service.list()).length) fail('existing');
      guard();
      own=await service.write(own,box,stamp);
      if(!same(await service.read(own),box)) fail('invalid');
      if(action==='create' && (await service.list()).some(f=>f.id!==own))fail('duplicate');
    }
    await serial(async()=>{
      await recheck();
      guard();
      const nextConfig={...cfg,root:cfg.root||own,file:own,base:merged.base,records:merged.records,
        pins:before.pins,stamp:write?null:stamp,at:Date.now()};
      const patch={pdDrive:nextConfig,pdDriveSlot:null};
      if(!same(before.state,merged.next))patch.native3=merged.next;
      await disk.set(patch);
      last=nextConfig.at;
    });
    if(initial)await serial(async()=>{guard();await schedule();});
  }
  function run(action='auto',pass,approval,group) {
    if(closing)return Promise.resolve('cleanup');
    if(job) {
      if(action==='auto') pending=true;
      return Promise.resolve('busy');
    }
    controller=new AbortController();
    job=synchronize(action,pass,approval,group).then(()=>status='',e=>status=report(e)).finally(()=>{
      job=null;
      if(pending){pending=false;wake();}
    });
    return job;
  }
  function wake() {
    clearTimeout(timer);
    timer=setTimeout(()=>{void api.alarms.clear(tick);void run();},3500);
    // Service workers can be suspended before the debounce expires.
    void api.alarms.create(tick,{when:Date.now()+60000});
  }
  async function active(){return !closing&&!await stopping()&&!!await get();}
  async function info() {
    if(closing||await stopping())return {on:true,configured:true,status:'cleanup'};
    return serial(async()=>{
      const c=await get();
      const prompt=status==='review'&&review?{token:review.token,incoming:review.incoming,outgoing:review.outgoing}:undefined;
      const unusedGrant=!c&&await transport.granted();
      return {on:!!c,group:c?.group||'',configured:!!configId,legacy:!!await browserKey(),at:c?(last||c.at):0,status,busy:!!job,prompt,unusedGrant};
    });
  }
  function cancel() {
    epoch++;controller?.abort();pending=false;clearTimeout(timer);review=null;
  }
  async function disconnect(){
    cancel();
    const flag=api.storage.local.set({[marker]:true});
    const results=await Promise.allSettled([flag,api.storage.session.remove(namespace+'.review'),api.alarms.clear(alarm),api.alarms.clear(tick),
      transport.disconnect(),serial(async()=>{
        const cfg=await get();
        if(cfg)await disk.set({pdDrive:null,pdDriveSlot:cfg.file?await slot(cfg.file,cfg.writer,cfg.salt):null});
        await deviceKey('clear');
      })]);
    if(results.some(r=>r.status==='rejected'))fail('cleanup');
    await api.storage.local.remove(marker);
    last=0;status='';
  }
  function stop(){
    if(!closing)closing=disconnect().finally(()=>{closing=null;});
    return closing;
  }
  async function handle(msg) {
    const action=msg.drive;
    if(action==='info')return info();
    if(action==='stop') {
      try{await stop();}catch{return {on:true,configured:true,status:'cleanup'};}
      return info();
    }
    if(!['create','join','now'].includes(action))fail('invalid');
    const error=await run(action,msg.pass,msg.approval,msg.group);
    return {...await info(),status:error};
  }
  api.runtime.onMessage.addListener((msg,sender,reply)=>{
    if(!msg?.drive || sender.id!==api.runtime.id)return;
    const settings=api.runtime.getURL('restore.html');
    if(![settings,settings+'#protect',settings+'#backup'].includes(sender.url))return;
    handle(msg).then(reply,()=>reply({status:'locked'}));
    return true;
  });
  api.alarms.onAlarm.addListener(a=>{
    if(a.name===alarm || a.name===tick) void run();
  });
  api.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local')return;
    const fields=changes.pdRevision?.newValue?.changed||[];
    if(fields.includes('locked'))cancel();
    if(fields.includes('open'))void stopping().then(flag=>flag&&stop()).catch(()=>{});
    if(fields.some(k=>['open','native3','syncPins'].includes(k))) void serial(active).then(on=>{if(on)wake();},()=>{});
  });
  api.permissions.onRemoved.addListener(()=>{cancel();void transport.clear().catch(()=>{});});
  function startup(){
    void stopping().then(flag=>flag&&stop()).catch(()=>{});
    void serial(active).then(on=>{if(on)void run();},()=>{});
  }
  api.runtime.onStartup.addListener(startup);
  api.runtime.onInstalled.addListener(startup);
  function visit() {
    if(Date.now()-visitAt<30000)return;
    visitAt=Date.now();
    void serial(active).then(on=>{if(on)void run();},()=>{});
  }
  return {active,run,cancel,visit};
}
