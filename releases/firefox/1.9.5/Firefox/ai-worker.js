// Optional sites share the vault's lock and write queue, never ChatGPT's sync model.
globalThis.installAiDock = ({api,serial,disk,status}) => {
  const sites = {'https://claude.ai':'claude','https://gemini.google.com':'gemini'};
  const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
  const grant = origin => api.permissions.contains({origins:[origin+'/*']});
  const peers = new Set();
  function notify(type,origin,except) {
    for (const port of peers) {
      if (origin && port.origin !== origin || port.tab === except) continue;
      try { port.channel.postMessage({type}); } catch {}
    }
  }
  function identify(sender) {
    if (sender.id !== api.runtime.id || !sender.tab || sender.frameId !== 0) return;
    const {origin,pathname} = new URL(sender.url);
    if (!Object.hasOwn(sites,origin) || sender.origin && sender.origin !== origin) return;
    const prefix = sites[origin]==='gemini' ? pathname.match(/^\/u\/\d{1,4}(?=\/|$)/)?.[0] || '' : '';
    return {origin,prefix,key:'ai:'+sites[origin]+prefix};
  }
  // Retain only connection metadata. A content port lets us clear UI after permission removal.
  api.runtime.onConnect.addListener(channel=>{
    if(channel.name!=='aiDock')return;
    const site=identify(channel.sender);
    if(!site)return;
    const peer={channel,origin:site.origin,tab:channel.sender.tab.id};
    peers.add(peer);
    channel.onDisconnect.addListener(()=>peers.delete(peer));
  });
  let pending=Promise.resolve();
  function refresh() {
    pending=pending.catch(()=>{}).then(async()=>{
      const entries=await api.scripting.getRegisteredContentScripts();
      for(const [origin,name] of Object.entries(sites)){
        const id='dock-'+name;
        const exists=entries.some(e=>e.id===id);
        if(await grant(origin)){
          if(!exists)await api.scripting.registerContentScripts([{id,matches:[origin+'/*'],
            js:['ai-dock.js'],css:['ai-dock.css'],runAt:'document_idle',persistAcrossSessions:true}]);
        }else{
          notify('aiDock.disable',origin);
          if(exists)await api.scripting.unregisterContentScripts({ids:[id]});
        }
      }
    });
    return pending;
  }
  const update=()=>{refresh().catch(()=>{});};
  api.permissions.onAdded.addListener(update);
  api.permissions.onRemoved.addListener(update);
  api.runtime.onInstalled.addListener(update);
  api.runtime.onStartup.addListener(update);
  api.storage.onChanged.addListener((changes,area)=>{
    if(area==='session' && changes.pdLocalKey){
      notify('aiDock.invalidate');
      // Also reach tabs that outlived an earlier service worker.
      for(const origin of Object.keys(sites))grant(origin).then(async ok=>{
        if(!ok)return;
        for(const tab of await api.tabs.query({url:origin+'/*'})){
          if(![...peers].some(p=>p.tab===tab.id))
            api.tabs.sendMessage(tab.id,{type:'aiDock.invalidate'}).catch(()=>{});
        }
      }).catch(()=>{});
    }
  });
  function validate(data,site) {
    const {folders,items,order,revision}=data;
    const require=ok=>{if(!ok)throw Error('invalid');};
    const path=p=>typeof p==='string' && !/[\r\n]/.test(p) && (sites[site.origin]==='claude'
      ? /^\/(chat|project)\//.test(p) && uuid.test(p.split('/').slice(2).join('/'))
      : p.startsWith(site.prefix+'/app/') && /^[a-f\d]{8,64}$/i.test(p.slice(site.prefix.length+5)));
    require(Number.isSafeInteger(revision) && revision>=0 && revision<Number.MAX_SAFE_INTEGER);
    require(Array.isArray(folders) && folders.length<=256 && Array.isArray(order) && order.length<=5256);
    require(items && typeof items==='object' && !Array.isArray(items) && Object.keys(items).length<=5000);
    const parents=new Map();
    const clean=folders.map(({id,name,parent,star})=>{
      require(typeof id==='string' && uuid.test(id) && !parents.has(id) && typeof name==='string' &&
        name.trim() && name.length<=80 && typeof star==='boolean' && typeof parent==='string');
      parents.set(id,parent);
      return {id,name,parent,star};
    });
    for(let id of parents.keys()){
      let depth=0;
      while(id!==''){require(++depth<=12 && parents.has(id));id=parents.get(id);}
    }
    const saved={};
    for(const [key,{parent,star,pin}] of Object.entries(items)){
      require(path(key) && (parent==='' || parents.has(parent)) && typeof star==='boolean' && typeof pin==='boolean');
      saved[key]={parent,star,pin};
    }
    require(new Set(order).size===order.length && order.every(k=>typeof k==='string' && (parents.has(k)||Object.hasOwn(saved,k))));
    return {folders:clean,items:saved,order,revision};
  }
  api.runtime.onMessage.addListener((msg,sender,reply)=>{
    if(msg?.type==='aiDock.refresh' && sender.id===api.runtime.id && sender.url===api.runtime.getURL('permissions.html')){
      refresh().then(()=>reply(true),()=>reply(false));
      return true;
    }
    if(!['aiDock.get','aiDock.set'].includes(msg?.type))return;
    const site=identify(sender);
    if(!site)return;
    serial(async()=>{
      if(!await grant(site.origin) || msg.scope!==site.prefix)return {ok:false,error:'permission'};
      if(await status()!=='open')return {ok:false,error:'locked'};
      const current=(await disk.get(site.key))[site.key] ?? {folders:[],items:{},order:[],revision:0};
      if(msg.type==='aiDock.get')return {ok:true,data:current};
      if(msg.data?.revision!==current.revision)return {ok:false,error:'conflict'};
      const data=validate(msg.data,site);
      data.revision++;
      await disk.set({[site.key]:data});
      notify('aiDock.invalidate',site.origin,sender.tab.id);
      return {ok:true,data};
    }).then(reply,()=>reply({ok:false,error:'invalid'}));
    return true;
  });
};
