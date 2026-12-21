function dockDriveApi(api, firefox, client) {
  const scope='https://www.googleapis.com/auth/drive.appdata';
  const permissions={origins:['https://www.googleapis.com/*']};
  if(firefox) permissions.data_collection=['websiteContent','authenticationInfo'];
  const root='https://www.googleapis.com';
  const tokenKey='pdDriveSessionToken';
  const name='ProjectDock.v1';
  const max=4*1024*1024;
  function fail(code){throw Error(code);}
  let currentToken;
  async function clear(token=currentToken) {
    if (firefox) await api.storage.session.remove(tokenKey);
    else if(token) await api.identity.removeCachedAuthToken({token});
    currentToken=undefined;
  }
  async function disconnect() {
    // currentToken is lost when Chrome suspends its service worker.
    const tokens=!firefox&&api.identity.clearAllCachedAuthTokens?
      api.identity.clearAllCachedAuthTokens().then(()=>{currentToken=undefined;}):clear();
    const tasks=[tokens,api.permissions.remove({origins:permissions.origins})];
    if(firefox) tasks.push(api.permissions.remove({data_collection:permissions.data_collection}));
    const results=await Promise.allSettled(tasks);
    if(results.some(x=>x.status==='rejected') ||
       await api.permissions.contains({origins:permissions.origins})) fail('cleanup');
    for(const type of permissions.data_collection||[])
      if(await api.permissions.contains({data_collection:[type]}))fail('cleanup');
  }
  async function authorize(interactive,refresh=false) {
    if(!client) fail('config');
    if(!await api.permissions.contains(permissions)) fail('permission');
    try {
      if(!firefox) {
        const r=await api.identity.getAuthToken({interactive,scopes:[scope]});
        if(!r?.token) fail('auth');
        currentToken=r.token;
        return r.token;
      }
      const redirect=api.identity.getRedirectURL();
      const cached=(await api.storage.session.get(tokenKey))[tokenKey];
      const bound=cached?.client===client&&cached.redirect===redirect&&cached.scope===scope;
      if(!interactive&&!refresh&&bound&&cached.retryAfter>Date.now())fail('auth');
      if(!interactive&&!refresh&&bound&&typeof cached.token==='string'&&cached.token&&
         cached.until>Date.now()+60000&&cached.until<=Date.now()+3600000)return cached.token;
      if(cached)await clear();
      const state=crypto.randomUUID();
      const query=new URLSearchParams({client_id:client,redirect_uri:redirect,scope,
        response_type:'token',state,prompt:interactive?'select_account':'none'});
      let result;
      try{
        result=new URL(await api.identity.launchWebAuthFlow({
          interactive,url:'https://accounts.google.com/o/oauth2/v2/auth?'+query
        }));
      }catch{
        if(!interactive)await api.storage.session.set({[tokenKey]:{client,redirect,scope,retryAfter:Date.now()+300000}});
        fail('auth');
      }
      if(result.origin+result.pathname!==redirect || result.search||result.username||result.password) fail('auth');
      const values=new URLSearchParams(result.hash.slice(1));
      if(values.has('error')||['state','access_token','expires_in','scope','token_type'].some(k=>values.getAll(k).length!==1)||
         values.get('token_type').toLowerCase()!=='bearer')fail('auth');
      const token=values.get('access_token');
      if(!token || values.get('state')!==state || values.get('scope')!==scope) fail('auth');
      const ttl=Number(values.get('expires_in'));
      if(!Number.isSafeInteger(ttl)||ttl<=0)fail('auth');
      const until=Date.now()+1000*Math.min(ttl,3600);
      if(!await api.permissions.contains(permissions))fail('permission');
      await api.storage.session.set({[tokenKey]:{token,until,client,redirect,scope}});
      return token;
    } catch { fail('auth'); }
  }
  function connection(token,signal,group='') {
    if(group!==''&&!/^[a-f0-9]{24}$/.test(group))fail('invalid');
    const filename=group?name+'.recovery.'+group:name;
    async function call(path,options={}) {
      if(!await api.permissions.contains(permissions)) fail('permission');
      const timeout=new AbortController();
      const abort=()=>timeout.abort();
      if(signal.aborted) fail('cancel');
      signal.addEventListener('abort',abort,{once:true});
      const timer=setTimeout(abort,15000);
      try {
        const r=await fetch(root+path,{...options,credentials:'omit',cache:'no-store',redirect:'error',
          referrerPolicy:'no-referrer',signal:timeout.signal,
          headers:{...options.headers,Authorization:'Bearer '+token}});
        if(r.status===401){await clear(token);fail('auth');}
        if(r.status===403) fail('permission');
        if(!r.ok) fail('network');
        if(Number(r.headers.get('Content-Length'))>max) fail('size');
        const text=await r.text();
        if(text.length>max) fail('size');
        try{return JSON.parse(text);}catch{fail('invalid');}
      } finally {clearTimeout(timer);signal.removeEventListener('abort',abort);}
    }
    function id(value) {
      if(typeof value!=='string'||!/^[a-zA-Z0-9_-]{1,256}$/.test(value)) fail('invalid');
      return value;
    }
    async function list() {
      const query=new URLSearchParams({spaces:'appDataFolder',q:"name = '"+filename+"' and trashed = false",
        fields:'nextPageToken,incompleteSearch,files(id,version,size)',pageSize:'100'});
      const page=await call('/drive/v3/files?'+query);
      if(page.nextPageToken||page.incompleteSearch||!Array.isArray(page.files)||page.files.length>64) fail('size');
      let bytes=0;
      for(const item of page.files) {
        id(item.id);
        if(!item.version||!Number.isSafeInteger(+item.size)||+item.size<=0||+item.size>max) fail('invalid');
        bytes+=+item.size;
      }
      if(bytes>16*max) fail('size');
      return page.files.sort((a,b)=>a.id<b.id?-1:1);
    }
    const read=file=>call('/drive/v3/files/'+id(file)+'?alt=media');
    async function write(file,box,expected) {
      const bytes=JSON.stringify(box);
      if(bytes.length>max-2048) fail('size');
      const files=await list();
      if(!file&&files.length>=64)fail('size');
      const others=files.reduce((n,f)=>n+(f.id===file?0:Number(f.size)),0);
      if(others+new TextEncoder().encode(bytes).length>16*max)fail('size');
      if(JSON.stringify(files.map(f=>[f.id,f.version]))!==JSON.stringify(expected))fail('busy');
      const boundary='dock_'+crypto.randomUUID();
      const part='--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n';
      const meta=JSON.stringify({name:filename,parents:['appDataFolder']});
      const result=file?await call('/upload/drive/v3/files/'+id(file)+'?uploadType=media&fields=id',{
        method:'PATCH',headers:{'Content-Type':'application/json'},body:bytes
      }):await call('/upload/drive/v3/files?uploadType=multipart&fields=id',{
        method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},
        body:part+meta+'\r\n'+part+bytes+'\r\n--'+boundary+'--\r\n'
      });
      if(file && result.id!==file) fail('invalid');
      return id(result.id);
    }
    return {list,read,write};
  }
  const granted=()=>api.permissions.contains({origins:permissions.origins});
  async function connect(interactive,signal,group){
    for(let attempt=0;attempt<2;attempt++){
      if(signal.aborted)fail('cancel');
      const token=await authorize(interactive&&attempt===0,attempt>0);
      if(signal.aborted){await clear(token);fail('cancel');}
      const service=connection(token,signal,group);
      try{return {service,files:await service.list()};}
      catch(e){
        // Retry only the initial read. Never replay uploads or retry with a popup.
        if(interactive||!firefox||attempt||e.message!=='auth')throw e;
      }
    }
  }
  return {authorize,connection,clear,disconnect,name,granted,connect};
}
