// Lazy parallel board. Runs in the same isolated content-script world as main.js.
globalThis.openProjectBoard=function(folderRequest,projects,local,loadProjects){
  if(window!==top||location.origin!=='https://chatgpt.com')return;
  if(globalThis.__dockParallel?.isConnected){
    const d=globalThis.__dockParallel;
    if(folderRequest)return globalThis.__parallelPicker(folderRequest);
    if(!d.open)d.showModal();
    if(!d.querySelector('article'))globalThis.__parallelStart();
    return;
  }
  const host = document.createElement('div');
  const shadow = host.attachShadow({mode:'closed'});
  const make = (parent, tag, text, cls) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    parent.append(el);
    return el;
  };
  const button = (parent, label, action, cls) => {
    const b = make(parent,'button',label,cls);
    b.type = 'button';
    b.onclick = action;
    return b;
  };
  make(shadow,'style',`
    :host{all:initial}
    dialog{color-scheme:light;--bg:#f5f7fb;--card:#fff;--text:#202b40;--title:#264a96;--btn:#e3ebff;--btn-text:#234887;--accent:#315cc2;--on-accent:#fff;--hover:#edf2ff;--hover-filter:.94;--tile:#f3f6fc;--muted:#53637e;--line:#e8edf6;--dot:#c9d4ea;--plan:#f7f9fd;--shadow:#23396908;--backdrop:#13254e55;--ok:#1d6b3a;--warn:#9a3412}
[data-theme=standard]{--bg:#f6f6f6;--card:#fff;--text:#181818;--title:#171717;--btn:#eaeaea;--btn-text:#242424;--accent:#202020;--on-accent:#fff;--hover:#eee;--muted:#595959;--line:#dedede;--ok:#333;--warn:#555}
    .trail{display:flex;align-items:center;flex:1;min-width:0;gap:6px}
    section .trail .badge{font-size:13px;max-width:54%;text-align:left;padding:0 5px}
    .trail b{font-size:14px}
    .trail span{color:var(--muted)}
    .choose label{display:grid;gap:4px;cursor:default}
    .choose select{width:100%;min-width:0}
    .choose p{overflow-wrap:anywhere}
    @media(max-width:1100px){.trail{flex-wrap:wrap;gap:0}.trail b{flex-basis:100%}section .trail .badge{max-width:100%;padding:0}.trail span{display:none}}
[data-theme=oat]{--bg:#f0eee6;--card:#faf9f5;--text:#2b2722;--title:#8f3a1b;--btn:#e8e4d7;--btn-text:#6b3418;--accent:#b54821;--hover:#efeadc;--tile:#f0eee6;--muted:#6b645a;--line:#e5e0d2;--dot:#d8d1c0;--plan:#f4f1e9;--shadow:#3a2a1a0d;--backdrop:#2b1d1255;--ok:#3d6b2a;--warn:#a1361a}
[data-theme=matcha]{--bg:#e8f1e3;--card:#f6fbf4;--text:#22301f;--title:#3b6b33;--btn:#dbead1;--btn-text:#2f5a28;--accent:#b54821;--hover:#e3efdc;--tile:#edf5e9;--muted:#5a6b55;--line:#dbe8d3;--dot:#c3d6b8;--plan:#eff6eb;--shadow:#1f3a1a0d;--backdrop:#16291255;--ok:#2f6b2a;--warn:#a1361a}
[data-theme=sakura]{--bg:#fee7eb;--card:#fff7f8;--text:#3a2228;--title:#a33a52;--btn:#ffd9e0;--btn-text:#8c2f45;--accent:#b4415b;--hover:#ffe9ed;--tile:#fdeef1;--muted:#7a5a62;--line:#f6d9df;--dot:#efc3cd;--plan:#fff0f3;--shadow:#5a1a2a0d;--backdrop:#3a121d55;--ok:#3d6b2a;--warn:#a1361a}
[data-theme=charcoal],[data-theme=blueberry],[data-theme=harbor]{color-scheme:dark;--hover-filter:1.15;--shadow:#0005;--backdrop:#000a;--ok:#8fd27f;--warn:#f4a585}
[data-theme=charcoal]{--bg:#1a1a1a;--card:#262626;--text:#ece8e1;--title:#e08a6a;--btn:#373737;--btn-text:#f0d4c8;--accent:#d77757;--on-accent:#1a1a1a;--hover:#323232;--tile:#303030;--muted:#a8a29a;--line:#3a3a3a;--dot:#555;--plan:#202020}
[data-theme=blueberry]{--bg:#181a22;--card:#222532;--text:#e6e8f5;--title:#b1b9f9;--btn:#323647;--btn-text:#d4d8fb;--accent:#b1b9f9;--on-accent:#181a22;--hover:#2c3040;--tile:#2a2e3d;--muted:#a0a6c0;--line:#343849;--dot:#4a4f66;--plan:#1d2029}
[data-theme=harbor]{--bg:#131b22;--card:#1b2833;--text:#e2edf3;--title:#5fd8e8;--btn:#273949;--btn-text:#c6eef4;--accent:#00c7df;--on-accent:#0b1a20;--hover:#223442;--tile:#223241;--muted:#93a9b6;--line:#2a3c4b;--dot:#3f5566;--plan:#16212a}

    *{box-sizing:border-box}
    dialog{position:fixed;inset:0;margin:0;width:100%;max-width:none;height:100%;max-height:none;
      padding:0;border:0;color:var(--text);background:var(--bg);font:14px/1.45 system-ui,sans-serif}
    dialog[open]{display:flex;flex-direction:column}
    header,section,form,footer{display:flex;align-items:center;gap:8px}
    header{padding:12px 16px;flex-wrap:wrap}
    strong{font-size:18px;color:var(--title);margin-right:auto}
    button,select,input{font:inherit;min-height:38px;border:0;border-radius:10px;
      padding:0 12px;background:var(--btn);color:var(--btn-text);cursor:pointer}
    input{cursor:text;background:var(--card);color:var(--text);border:1px solid var(--line);min-width:0;flex:1}
    input::placeholder{color:var(--muted)}
    button:hover,select:hover{filter:brightness(var(--hover-filter))}
    :focus-visible{outline:2px solid var(--accent);outline-offset:1px}
    .add{background:var(--accent);color:var(--on-accent);font-weight:600}
    button:disabled{opacity:.55;cursor:default}
    form{padding:0 16px 12px;flex-wrap:wrap}
    form input:first-child{max-width:190px}
    small,footer{color:var(--muted);font-size:12px}
    main{flex:1;min-height:0;display:grid;gap:10px;grid-template-columns:repeat(var(--cols),minmax(0,1fr));
      grid-auto-rows:minmax(430px,1fr);padding:2px 12px 6px;overflow:auto;overscroll-behavior:contain}
    article{background:var(--card);border-radius:16px;border:1px solid var(--line);min-width:0;overflow:hidden;display:flex;flex-direction:column}
    article:focus-within{border-color:var(--accent)}
    section{padding:6px 9px 6px 14px;border-bottom:1px solid var(--line)}
    section b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1}
    section button{background:transparent;min-width:36px;padding:0 7px;font-size:16px}
    section button:hover{background:var(--hover)}
    iframe{border:none;width:100%;flex:1;min-height:0;background:var(--card)}
    footer{justify-content:space-between;padding:4px 16px 10px}
    [hidden]{display:none!important}
    @media(max-width:740px){
      header{gap:6px;padding:9px}strong{font-size:15px}button,select{padding:0 8px;min-height:42px}
      main{display:flex;padding:0 8px 4px;scroll-snap-type:x mandatory;scroll-padding:8px}
      article{flex:0 0 100%;scroll-snap-align:start}
      form{padding:0 9px 8px}form input:first-child,form input{max-width:none;flex:1 1 100%;font-size:16px}
      footer{padding:4px 10px 8px}header>select:first-of-type{display:none}
    }
    .tools{display:contents}
    .draft{padding:6px 12px 10px;border-top:1px solid var(--line)}
    .draft textarea{margin:0 0 6px;resize:vertical;max-height:140px}
    .draft div{display:flex;align-items:center;gap:6px}
    .draft small{flex:1}
    .draft button{font-size:12px;min-height:30px}
    section{gap:5px;padding:2px 6px}
    section button{min-height:30px;min-width:28px}
    section .badge.empty{color:var(--muted);background:transparent;padding:0;font-size:15px}
    @media(min-width:741px){
      header{padding:7px 12px;gap:6px}
      header button,header select{min-height:32px;padding:0 8px;font-size:13px}
      footer{padding:1px 14px 4px}
      footer:has(span:empty){display:none}
    }
    .tools select{max-width:190px}
    .grip{cursor:grab;color:var(--muted);font-size:20px}
    .drag iframe{pointer-events:none}
    .badge{order:-1;max-width:24%;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:var(--btn)}
    .grip{order:-2}
    section small{white-space:nowrap}
    section small:before{content:'● ';font-size:10px}
    [data-state=回答中]{color:var(--warn)}
    [data-state=完了]{color:var(--ok)}
    .panel{margin:auto;width:min(490px,94vw);height:fit-content;max-height:86dvh;border-radius:18px;border:1px solid var(--line);background:var(--card)}
    .panel::backdrop{background:#0008}
    .body{padding:6px 18px 20px;overflow:auto;overflow-wrap:anywhere}
    .body button,.body small{margin:6px 5px 4px 0;display:inline-block}
    label{display:flex;align-items:center;gap:10px;padding:8px}
    label:hover,.project-row:hover{background:var(--hover)}
    .project-row{display:flex;align-items:center;gap:6px}
    .project-row label{flex:1;min-width:0}
    .project-row button{flex:none}
    .selection{position:sticky;bottom:0;background:var(--card);border-top:1px solid var(--line);padding-top:6px}
    .folder{font-weight:bold;color:var(--title);margin-top:8px}
    input[type=checkbox]{flex:none;width:18px;height:18px;min-height:0;cursor:pointer;accent-color:var(--accent)}
    textarea{display:block;width:100%;margin:12px 0;border:1px solid var(--line);border-radius:12px;background:var(--bg);color:var(--text);font:inherit;padding:12px}
    @media(max-width:500px){section{gap:4px;padding:4px}section button{min-width:30px}.tools select{max-width:110px}}
  `);
  const view = make(shadow,'dialog');
  view.dataset.theme='standard';
  view.setAttribute('aria-label','Project Dock 並列チャット');
  const bar = make(view,'header');
  make(bar,'strong','▦  Project Dock');
  const columns = make(bar,'select');
  columns.setAttribute('aria-label','列数');
  for(const n of [0,1,2,3,4]) columns.add(new Option(n?n+' 列':'自動',n));
  const themes = make(bar,'select');
  themes.setAttribute('aria-label','テーマ');
  for(const [id,name] of Object.entries({standard:'標準（モノクロ）',blue:'ブルー',oat:'オーツ',matcha:'抹茶',sakura:'桜',charcoal:'チャコール',blueberry:'ブルーベリー',harbor:'ハーバー'}))
    themes.add(new Option(name,id));
  themes.value=view.dataset.theme;
  themes.onchange=()=>view.dataset.theme=themes.value;
  const fresh=button(bar,'＋ 新しいチャット',()=>create('/'),'add');
  const add = button(bar,'URL から追加',()=>{form.hidden=!form.hidden;if(!form.hidden) url.focus()});
  button(bar,'並列表示を閉じる',()=>view.close());
  const tips=make(view,'aside');
  tips.hidden=true;
  tips.style.cssText='padding:10px 16px;margin:0 12px 8px;background:var(--card);border-radius:12px;max-height:30vh;overflow:auto';
  make(tips,'b','並列表示の使い方');
  make(tips,'p','各カードの「ChatGPT に聞く」に質問を入力して、カードごとに送信します。練習用の文章は不要です。');
  make(tips,'p','「プロジェクトを開く」で一覧から選ぶか、「＋ 新しいチャット」で追加できます（最大6枚）。再読み込みやロックの前に、未送信の文章は控えてください。');
  let touched=false;
  function showTips(on){
    touched=true;
    tips.hidden=!on;
    if(!on)browser.storage.local.set({pdParallelTipsSeen:true}).catch(()=>{});
  }
  button(tips,'わかりました',()=>showTips(false),'add');
  button(bar,'使い方',()=>showTips(tips.hidden));
  browser.storage.local.get('pdParallelTipsSeen').then(p=>{
    if(!touched&&!p.pdParallelTipsSeen)tips.hidden=false;
  }).catch(()=>{});
  const form=make(view,'form');
  form.hidden=true;
  form.autocomplete='off';
  function input(hint){
    const el=make(form,'input');
    el.placeholder=hint;
    el.setAttribute('aria-label',hint);
    el.spellcheck=false;
    return el;
  }
  const name=input('カード名（任意）');
  name.maxLength=50;
  const url=input('ChatGPT のプロジェクト・会話 URL（空欄で新規）');
  url.oninput=()=>url.setCustomValidity('');
  make(form,'button','開く','add').type='submit';
  button(form,'キャンセル',()=>{form.reset();url.setCustomValidity('');form.hidden=true});
  const grid=make(view,'main');
  const footer=make(view,'footer');
  const info=make(footer,'span');
  const pager=make(footer,'div');
  const narrow=matchMedia('(max-width:740px)');
  const pages=()=>cards.filter(c=>!c.el.hidden).map(c=>c.el);
  const pageIndex=()=>Math.max(0,pages().findIndex(c=>c.getBoundingClientRect().left>=-grid.clientWidth/2));
  function go(i){pages()[i]?.scrollIntoView({inline:'start',block:'nearest'})}
  button(pager,'‹',()=>go(pageIndex()-1)).setAttribute('aria-label','前のカード');
  const number=make(pager,'span');
  button(pager,'›',()=>go(pageIndex()+1)).setAttribute('aria-label','次のカード');
  function count(){number.textContent=' '+(pageIndex()+1)+' / '+pages().length+' '}
  grid.onscroll=count;
  const cards=[];
  let focus=null,serial=0,drag=null;
  const tools=make(bar,'div',null,'tools');
  bar.insertBefore(tools,columns);
  const groups=make(tools,'select');
  groups.setAttribute('aria-label','プロジェクト');
  groups.onchange=()=>{focus=null;arrange()};
  const storage={get:local.get,set:local.set,remove:()=>local.set({parallel:null})};
  let snapshot;
  const panel=make(view,'dialog');
  panel.className='panel';
  function popup(title){
    panel.dataset.theme=view.dataset.theme;
    panel.replaceChildren();
    const head=make(panel,'header');
    make(head,'strong',title);
    button(head,'閉じる',()=>panel.close());
    if(!panel.open)panel.showModal();
    return make(panel,'div',null,'body');
  }
  function note(text){info.textContent=text}
  function options(){
    const current=groups.value;
    const names=[...new Set(cards.map(c=>c.group))];
    groups.replaceChildren(new Option('すべて ('+cards.length+')',''));
    for(const g of names)groups.add(new Option(g||'未分類',':'+g));
    groups.value=names.includes(current.slice(1))?current:'';
  }
  function arrange(){
    options();
    cards.forEach((c,i)=>{
      c.el.style.order=i;
      c.el.hidden=focus?focus!==c:!!groups.value&&groups.value!==':'+c.group;
      c.expand.textContent=focus?'↙':'↗';
      c.expand.title=focus?'一覧に戻る':'最大化';
      c.expand.setAttribute('aria-label',c.expand.title);
      c.remove.disabled=cards.length===1;
      c.badge.textContent=c.group||'＋ プロジェクト';
      c.badge.classList.toggle('empty',!c.group);
      c.badge.title=(c.group?c.group+' › ':'')+c.label.textContent;
    });
    const n=pages().length;
    grid.style.setProperty('--cols',Math.max(1,Math.min(n,Number(columns.value)||Math.floor(innerWidth/385),Math.floor(innerWidth/320))));
    fresh.disabled=add.disabled=cards.length>=6;
    if(add.disabled)form.hidden=true;
    pager.hidden=!narrow.matches||n<=1;
    count();
  }
  columns.onchange=arrange;
  window.addEventListener('resize',arrange);
  function pathOf(raw){
    const u=new URL(raw,location.origin);
    if(/^\/g\/g-p-[\w-]+\/?$/.test(u.pathname))u.pathname=u.pathname.replace(/\/$/,'')+'/project';
    if(u.origin!==location.origin||u.username||u.password)throw Error();
    if(!/^\/(?:c\/[\w-]+|g\/g-p-[\w-]+\/(?:project|c\/[\w-]+))?\/?$/.test(u.pathname))throw Error();
    return u.pathname.replace(/\/$/,'')||'/';
  }
  const project=p=>p.match(/^\/g\/(g-p-[\w-]+)/)?.[1];
  function inspect(c){
    try{
      const d=c.frame.contentDocument;
      if(!d||!d.body||(d.location.origin!==location.origin))return;
      return {d,path:pathOf(d.location.href)};
    }catch{}
  }
  const stop='[data-testid="stop-button"],button[aria-label="Stop streaming"],button[aria-label="応答を停止"],.result-streaming';
  function busy(d){return [...d.querySelectorAll(stop)].some(e=>e.getClientRects().length)}
  function update(c){
    const ctx=inspect(c);
    let state='未接続';
    if(!c.finished&&!c.el.hidden&&view.open){
      const ready=editor(c);
      c.insert.disabled=!!c.transferred||!ready||!c.field.value;
      if((ready||(ctx&&ctx.path!==c.startPath))&&!c.field.value&&shadow.activeElement!==c.field){
        c.wrap.hidden=true;c.finished=true;
      }
    }
    if(ctx){
      const {d,path}=ctx;
      if(c.path!==path||c.doc!==d){
        c.running=c.done=false;
        c.path=path;c.doc=d;
      }
      const pid=project(path);
      if(pid!==c.pid||(!pid&&c.lastPath!==path)){
        if(!sameProject(pid,c.pid)&&c.lastPath){c.projectName='';c.knownFolder='';c.fallback=''}
        c.pid=pid;c.lookup=0;
      }
      c.lastPath=path;
      if(!c.manual&&(!c.lookup||Date.now()-c.lookup>2500)){
        c.lookup=Date.now();
        const item=lookup(path);
        if(item){
          c.projectName=item.name;c.knownFolder=item.folder;
        }else if(pid&&!c.projectName){
          const link=Array.from(d.querySelectorAll('nav a[href*="/g/g-p-"],header a[href*="/g/g-p-"],aside a[href*="/g/g-p-"]')).find(a=>
            a.origin===location.origin&&sameProject(project(a.pathname),pid)&&a.pathname.endsWith('/project'));
          c.projectName=clean(link?.innerText||link?.ariaLabel||link?.title||link?.textContent);
        }
        const next=c.projectName?trail(c.knownFolder,c.projectName):c.fallback||(pid?'プロジェクト':'');
        if(c.group!==next){c.group=next;arrange()}
      }
      const title=clean(d.title.replace(/^(ChatGPT\s*[-–—|]\s*)|(\s*[-–—|]\s*ChatGPT)$/gi,''));
      let label=title&&!/^ChatGPT$|^New chat$|^新しいチャット$/i.test(title)?title:c.caption;
      if(path.endsWith('/project')&&c.group)label='新しいチャット';
      if(c.projectName&&label.startsWith(c.projectName+' - '))label=label.slice(c.projectName.length+3);
      const full=[c.group,label].filter(Boolean).join(' › ');
      if(c.label.textContent!==label)c.label.textContent=label;
      if(c.frame.title!==full)c.frame.title=c.label.title=c.badge.title=full;
      const active=busy(d);
      if(c.running&&!active)c.done=true;
      c.running=active;
      state=active?'回答中':c.done?'完了':'待機中';
    }
    if(!c.finished&&c.insert.disabled&&!c.field.value&&(!ctx||ctx.path===c.startPath)&&!editor(c)&&!c.running)state='読込中';
    if(c.status.textContent!==state)c.status.textContent=c.status.dataset.state=state;
    return ctx;
  }
  function move(c,to){
    if(to<0||to>=cards.length)return;
    cards.splice(cards.indexOf(c),1);cards.splice(to,0,c);
    arrange();c.el.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function create(path,caption,group,manual=false){
    if(cards.length>=6)return;
    focus=null;groups.value='';
    const el=make(grid,'article'),head=make(el,'section');
    const pid=project(path);
    const info=lookup(path),fallback=clean(group);
    const c={el,path,pid,manual,fallback,projectName:info?.name||'',knownFolder:info?.folder||'',
      group:manual?fallback:info?trail(info.folder,info.name):fallback||(pid?'プロジェクト':''),
      caption:clean(caption)||'チャット '+(serial+1)};
    cards.push(c);serial++;
    const grip=make(head,'span','⠿','grip');
    grip.style.cssText='touch-action:none;user-select:none;cursor:grab;padding:4px';
    grip.tabIndex=0;
    grip.title='ドラッグまたは左右キーで移動';
    grip.setAttribute('aria-label',grip.title);
    grip.onkeydown=e=>{
      if(['ArrowLeft','ArrowRight'].includes(e.key)){
        e.preventDefault();move(c,cards.indexOf(c)+(e.key==='ArrowLeft'?-1:1));
      }
    };
    grip.onpointerdown=e=>{
      if(e.button!==0||drag)return;
      grip.setPointerCapture(e.pointerId);
      drag=c;grid.classList.add('drag');
    };
    const under=e=>cards.find(x=>!x.el.hidden&&x.el.contains(shadow.elementFromPoint(e.clientX,e.clientY)));
    grip.onpointermove=e=>{
      if(!grip.hasPointerCapture(e.pointerId))return;
      const dest=under(e);
      for(const x of cards)x.el.style.outline=x===dest?'2px solid var(--accent)':'';
    };
    grip.onpointerup=e=>{
      if(!grip.hasPointerCapture(e.pointerId))return;
      const dest=under(e);
      if(dest)move(c,cards.indexOf(dest));
    };
    grip.onlostpointercapture=()=>{
      drag=null;grid.classList.remove('drag');
      for(const x of cards)x.el.style.outline='';
    };
    const line=make(head,'div',null,'trail');
    c.badge=button(line,'プロジェクトを選択',()=>choose(c),'badge');
    c.badge.setAttribute('aria-label','所属プロジェクトを選択・会話を移動');
    make(line,'span','›');
    c.label=make(line,'b',c.caption);
    c.status=make(head,'small','接続中');
    c.expand=button(head,'↗',()=>{focus=focus?null:c;arrange();el.scrollIntoView({block:'nearest'})});
    c.remove=button(head,'×',()=>{
      if(cards.length===1)return;
      if(c.remove.textContent==='×'){
        c.remove.textContent='閉じる？';
        setTimeout(()=>c.remove.textContent='×',3500);
        return;
      }
      cards.splice(cards.indexOf(c),1);el.remove();focus=null;arrange();
    });
    c.remove.setAttribute('aria-label','カードを閉じる（再度押して確定）');
    const frame=c.frame=make(el,'iframe');
    frame.title=c.caption;frame.referrerPolicy='no-referrer';
    draft(c);
    frame.onload=()=>update(c);
    frame.src=location.origin+path;
    arrange();
    if(narrow.matches)go(cards.length-1);
  }
  const clean=value=>String(value||'').trim().replace(/^g-p-[\w-]+$/i,'');
  const stableId=id=>id?.match(/^g-p-[\da-f]{32}(?=-|$)/i)?.[0]||id;
  const sameProject=(a,b)=>!!a&&stableId(a)===stableId(b);
  const sessionId=path=>path.match(/\/c\/([\w-]+)/)?.[1];
  const trail=(folder,name)=>[folder?.replaceAll(' / ',' › ')||'フォルダー外',clean(name)||'プロジェクト'].join(' › ');
  function lookup(path,items=projects()){
    const pid=project(path),sid=sessionId(path);
    return items.find(p=>pid?sameProject(project(p.path),pid):sid&&p.sessions?.some(s=>sessionId(s.path)===sid));
  }
  // Use ChatGPT's own picker. Never click a destination or infer a move from a click.
  function moveControl(body,card){
    const start=inspect(card);
    const sid=start&&sessionId(start.path);
    const action=button(body,'この会話をプロジェクトに移動',async event=>{
      if(!event.isTrusted||action.disabled)return;
      const current=inspect(card);
      if(current?.d!==start.d||current.path!==start.path||busy(start.d)){
        hint.textContent='会話が変わったか、回答中です。回答終了後にもう一度開いてください。';
        return;
      }
      panel.close();
      card.el.scrollIntoView({block:'nearest'});
      const d=start.d;
      const active=()=>view.open&&!panel.open&&!document.hidden&&!card.el.hidden&&
        inspect(card)?.d===d&&inspect(card)?.path===start.path&&!busy(d);
      const visible=e=>e.getClientRects().length&&!e.closest('[aria-hidden=true],[inert],[hidden],article,[contenteditable=true]')&&
        !e.matches(':disabled,[aria-disabled=true]')&&e.checkVisibility({visibilityProperty:true,opacityProperty:true});
      const find=selector=>Array.from(d.querySelectorAll(selector)).filter(visible);
      const menu='[role=menu]';
      const fallback='カード内の会話名横のメニューか、履歴の「…」から「プロジェクトに移動」を選んでください。';
      const moveItem=()=>find('[role=menu] [role=menuitem], [role=menu] button').filter(el=>
        /^(プロジェクトに移動|プロジェクトへ移動|プロジェクトに追加|Move to project|Add to project)$/i.test((el.innerText||el.ariaLabel||'').trim()));
      if(!active())return;
      if(find(menu).length){note('開いているメニューを閉じてからもう一度お試しください。');return}
      {
        let buttons=find('header [data-testid="conversation-options-button"], #page-header [data-testid="conversation-options-button"], header button[aria-label="会話のオプション"], header button[aria-label="Conversation options"]');
        if(!buttons.length)buttons=find('[data-testid="conversation-options-button"]').filter(b=>!b.closest('nav,aside,[role=dialog]'));
        if(!buttons.length)buttons=find('header button[aria-haspopup=menu],#page-header button[aria-haspopup=menu]').filter(b=>
          b.innerText.trim()===card.label.textContent.trim()&&b.innerText.trim());
        if(!buttons.length){
          const links=find('nav a[href*="/c/"],aside a[href*="/c/"]').filter(a=>a.origin===location.origin&&sessionId(a.pathname)===sid);
          if(links.length===1){
            const row=links[0].closest('li,[data-testid^="history-item-"]:not(button)')||links[0];
            buttons=Array.from(row.querySelectorAll('button[aria-haspopup=menu],button[data-testid$="-options"]')).filter(visible);
          }
        }
        if(buttons.length!==1){note(fallback);return}
        const trigger=buttons[0];
        trigger.focus();
        trigger.click();
        await new Promise(resolve=>setTimeout(resolve,180));
        if(!active())return;
        if(!find(menu).length&&trigger.isConnected&&trigger.ariaExpanded!=='true'&&!find('[role=dialog]').length){
          trigger.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,button:0,pointerType:'mouse'}));
        }
      }
      for(let i=0;i<20;i++){
        await new Promise(resolve=>setTimeout(resolve,75));
        if(!active())return;
        if(find(menu).length>1){note(fallback);return}
        const targets=moveItem();
        if(targets.length===1&&find(menu).length===1){
          const target=targets[0];
          target.focus();
          if(target.isConnected&&target.ariaExpanded!=='true'&&active())target.click();
          note('ChatGPT の一覧から移動先を選んでください。共有プロジェクトでは参加者に会話が公開されます。');
          return;
        }
      }
      note(fallback+' 項目がない会話は移動できません。');
    },'add');
    action.disabled=!sid||busy(start.d);
    const hint=make(body,'p',!sid?'最初のメッセージを送信すると、会話を移動できます。':
      action.disabled?'回答が終わったらもう一度開いてください。':
      'ChatGPT のメニューで移動先を選びます。共有プロジェクトでは参加者も会話を読めます。');
    make(body,'hr');
    make(body,'strong','別のセッションを開く');
  }
  function choose(card,preferred){
    const items=projects();
    const body=popup('フォルダー › プロジェクト › セッション');
    body.classList.add('choose');
    if(card)moveControl(body,card);
    const folders=[...new Set(items.map(p=>p.folder))];
    const initial=preferred||card&&lookup(card.path,items);
    function selector(name){
      const field=make(body,'label',name);
      const select=make(field,'select');
      select.setAttribute('aria-label',name);
      return select;
    }
    const folder=selector('フォルダー'),projectList=selector('プロジェクト'),session=selector('セッション');
    folders.forEach(f=>folder.add(new Option(f.replaceAll(' / ',' › ')||'フォルダー外')));
    if(initial)folder.selectedIndex=folders.indexOf(initial.folder);
    const summary=make(body,'p');
    const info=make(body,'small');
    let list=[],choices=[];
    const chosen=()=>list[projectList.selectedIndex];
    const pick=()=>choices[session.selectedIndex];
    const existing=()=>cards.find(c=>pick()&&(pick().path===c.path||
      (sessionId(pick().path)?sessionId(pick().path)===sessionId(c.path):c.path.endsWith('/project')&&sameProject(project(c.path),project(pick().path)))));
    const open=button(body,'開く',()=>{
      const x=pick(),p=chosen(),found=existing();
      if(!x||!p)return;
      if(found){
        groups.value='';focus=found;arrange();panel.close();found.el.scrollIntoView({block:'nearest'});
      }else if(cards.length<6){
        create(x.path,x.name,trail(p.folder,p.name));
        panel.close();go(cards.length-1);
      }
    },'add');
    function refresh(){
      const p=chosen(),x=pick(),found=existing();
      summary.textContent=x?trail(p.folder,p.name)+' › '+x.name:'';
      open.disabled=!x||(!found&&cards.length>=6);
      open.textContent=found?'表示中のカードへ':cards.length>=6?'最大6枚です':'新しいカードで開く';
    }
    function sessions(){
      const p=chosen();
      session.replaceChildren();
      choices=[];
      if(p){
        const pid=project(p.path);
        choices.push({name:'新しいチャット',path:p.path});
        function include(path,title){
          const id=sessionId(path),name=clean(title);
          if(!id||!name||choices.some(x=>sessionId(x.path)===id))return;
          choices.push({name,path});
        }
        for(const x of p.sessions||[])include(x.path,x.name);
        for(const c of cards){
          if(!sameProject(c.pid,pid))continue;
          include(c.path,c.label.textContent);
          const doc=inspect(c)?.d;
          if(!doc)continue;
          for(const a of doc.querySelectorAll('nav a[href*="/c/"],aside a[href*="/c/"],main a[href*="/c/"]')){
            if(a.origin!==location.origin||a.closest('article,[contenteditable]'))continue;
            if(!sameProject(project(a.pathname),pid)&&!(c.path.endsWith('/project')&&a.closest('main')&&!project(a.pathname)))continue;
            try{include(pathOf(a.href),a.innerText||a.ariaLabel)}catch{}
          }
        }
        choices.forEach(x=>session.add(new Option(x.name)));
        const pos=card?choices.findIndex(x=>x.path===card.path||
          (sessionId(x.path)&&sessionId(x.path)===sessionId(card.path))):-1;
        if(pos>=0)session.selectedIndex=pos;
      }
      info.textContent=p?'読み込み済みの会話とピン留めした会話を表示します。':'プロジェクト一覧を読み込んでください。';
      refresh();
    }
    function fill(preselect){
      list=items.filter(p=>p.folder===folders[folder.selectedIndex]);
      projectList.replaceChildren();
      list.forEach(p=>projectList.add(new Option(clean(p.name)||'プロジェクト')));
      if(preselect&&list.includes(initial))projectList.selectedIndex=list.indexOf(initial);
      sessions();
    }
    folder.onchange=()=>fill(false);
    projectList.onchange=sessions;
    session.onchange=refresh;
    fill(true);
    button(body,'プロジェクト一覧',()=>picker());
    if(card){
      const details=make(body,'details');
      make(details,'summary','グループ名を手動で設定');
      const input=make(details,'input');
      input.value=card.manual?clean(card.group):'';
      input.placeholder='空欄で自動表示に戻す';
      input.maxLength=60;
      button(details,'保存',()=>{
        card.group=clean(input.value);card.manual=!!card.group;card.lookup=0;card.fallback='';
        groups.value='';panel.close();arrange();update(card);
      });
    }
  }
  function choice(parent,title){
    const line=make(parent,'label'),box=make(line,'input');
    box.type='checkbox';make(line,'span',title);
    return box;
  }
  button(tools,'プロジェクトを開く',()=>picker());
  function picker(target,keep=null){
    if(!view.open)view.showModal();
    const body=popup(target?'並べて開く · '+(target.name||''):'Project Dock から追加');
    const items=projects(target),selected=[];
    if(cards.length>=6){make(body,'p','カードは最大6枚です。追加するには不要なカードを閉じてください。');return}
    const active=()=>view.open&&panel.open&&body.isConnected;
    const status=make(body,'p',items.length?'「開く」で1件を追加。複数ならチェックして、下のボタンで開けます。':'プロジェクトを読み込んでいます…');
    status.setAttribute('role','status');
    const more=button(body,items.length?'さらに読み込む':'再読み込み',()=>refreshList(true));
    if(!target)button(body,'セッションを選ぶ',()=>choose());
    if(!target)button(body,'URL から追加',()=>{panel.close();form.hidden=false;url.focus()});
    async function refreshList(next){
      more.disabled=true;
      status.textContent='プロジェクトを読み込んでいます…';
      try{
        await loadProjects(target,next,active);
        if(!active())return;
        const found=projects(target);
        if(found.some(p=>!items.some(x=>x.path===p.path))){
          picker(target,items.length?new Set(selected.filter(x=>x.box.checked).map(x=>x.p.path)):null);
          return;
        }
        status.textContent=items.length?'追加のプロジェクトは見つかりませんでした。':target?'このフォルダーの項目が見つかりません。再読み込みをお試しください。':'一覧を取得できませんでした。再読み込みするか、プロジェクトの URL を指定してください。';
      }catch{status.textContent='一覧を読み込めませんでした。再度お試しください。'}
      finally{more.disabled=false}
    }
    if(!items.length){void refreshList(!!target);return}
    for(const key of new Set(items.map(p=>p.folder))){
      const all=choice(body,key||'フォルダー外');
      all.parentNode.className='folder';
      const boxes=[];
      for(const p of items.filter(p=>p.folder===key)){
        const opened=cards.some(c=>c.path===p.path);
        const line=make(body,'div',null,'project-row');
        const box=choice(line,p.name+(opened?'（表示中）':''));
        box.checked=!opened&&!!keep?.has(p.path);
        if(!opened){
          const open=button(line,'開く',()=>{
            if(!active()||cards.length>=6)return;
            create(p.path,p.name,p.name);
            panel.close();
            go(cards.length-1);
          });
          open.setAttribute('aria-label',p.name+' を開く');
        }
        box.disabled=opened;
        boxes.push(box);selected.push({box,p});
      }
      const enabled=boxes.filter(b=>!b.disabled);
      all.disabled=!enabled.length;
      all.onchange=()=>{enabled.forEach(b=>b.checked=all.checked);refresh()};
      if(!keep&&target&&items.length<=6-cards.length){
        enabled.forEach(b=>b.checked=true);
        all.checked=enabled.length>0;
      }
      if(keep){
        all.checked=!!enabled.length&&enabled.every(x=>x.checked);
        all.indeterminate=!all.checked&&enabled.some(x=>x.checked);
      }
      for(const b of enabled)b.onchange=()=>{
        all.checked=enabled.every(x=>x.checked);
        all.indeterminate=!all.checked&&enabled.some(x=>x.checked);refresh();
      };
    }
    const actions=make(body,'div',null,'selection');
    const msg=make(actions,'small','追加可能 '+(6-cards.length)+' 枚');
    const openSelected=button(actions,'選択したプロジェクトを開く',()=>{
      const chosen=selected.filter(x=>x.box.checked);
      if(!chosen.length||chosen.length+cards.length>6){msg.textContent='選択数を確認してください（全体で最大6枚）';return}
      const first=cards.length;
      for(const {p} of chosen)create(p.path,p.name,p.name);
      panel.close();go(first);
    },'add');
    function refresh(){
      const n=selected.filter(x=>x.box.checked).length;
      msg.textContent=n+' 枚選択中 · 追加可能 '+(6-cards.length)+' 枚';
      openSelected.disabled=n===0||n+cards.length>6;
    }
    refresh();
  }

  button(tools,'配置',async()=>{
    const body=popup('配置の保存・復元');
    make(body,'p','会話とプロジェクトのパス、カード名、グループ、順序、列数、テーマをこの端末に保存します。本文と下書きは保存しません。');
    const msg=make(body,'small');
    try{
      if(storage)snapshot=(await storage.get('parallel')).parallel;
    }catch{msg.textContent='保存データを読み込めません';return}
    let invalid=false;
    if(snapshot){
      try{
        const {items,cols,theme,filter}=snapshot;
        if(!Array.isArray(items)||!items.length||items.length>6||typeof filter!=='string'||
           ![...themes.options].some(o=>o.value===theme)||![...columns.options].some(o=>o.value===cols)||
           !items.every(x=>typeof x.caption==='string'&&typeof x.group==='string'&&typeof x.manual==='boolean'&&
             (pathOf(x.path)===x.path)))throw Error();
      }catch{invalid=true;snapshot=null}
    }
    msg.textContent=invalid?'保存情報が不正です。現在の配置で上書きできます。':snapshot?'保存済み · '+snapshot.items.length+' 枚':'保存された配置はありません';
    button(body,'現在の配置を保存',async()=>{
      if(!cards.every(c=>update(c))){msg.textContent='接続できないカードがあります';return}
      const data={theme:themes.value,cols:columns.value,filter:groups.value,
        items:cards.map(({path,caption,group,manual})=>({path,caption,group,manual}))};
      try{
        if(storage)await storage.set({parallel:data});
        snapshot=data;panel.close();note('この端末に配置を保存しました');
      }catch{msg.textContent='保存できませんでした'}
    },'add');
    if(!snapshot)return;
    make(body,'p','復元すると現在のカードを閉じます。未送信の下書きは失われます。');
    button(body,'配置を復元',e=>{
      if(e.target.textContent==='配置を復元'){e.target.textContent='現在のカードを閉じて復元';return}
      const items=snapshot.items.map(x=>({...x,path:pathOf(x.path)}));
      grid.replaceChildren();cards.length=0;
      themes.value=view.dataset.theme=snapshot.theme;columns.value=snapshot.cols;
      for(const x of items)create(x.path,x.caption,x.group,x.manual);
      groups.value=snapshot.filter;arrange();go(0);panel.close();note('配置を復元しました');
    });
    button(body,'保存を消去',async()=>{
      try{if(storage)await storage.remove('parallel');snapshot=null;panel.close();note('保存を消去しました')}
      catch{msg.textContent='消去できませんでした'}
    });
  });
  function editor(c){
    const ctx=inspect(c);
    if(!ctx||ctx.path!==c.startPath)return;
    const el=ctx.d.querySelector('#prompt-textarea');
    if(el&&!el.disabled&&!el.readOnly&&(el.isContentEditable||el.matches('textarea'))&&el.getClientRects().length)return el;
  }
  function draft(c){
    c.startPath=c.path;
    const wrap=c.wrap=make(c.el,'div',null,'draft');
    wrap.hidden=true;
    setTimeout(()=>{
      if(!c.finished&&wrap.isConnected&&!editor(c))wrap.hidden=false;
    },2500);
    const field=c.field=make(wrap,'textarea');
    field.placeholder='読み込み中に下書きを書けます';
    field.setAttribute('aria-label',c.caption+' の下書き');
    field.rows=2;
    const line=make(wrap,'div');
    const hint=make(line,'small','このカードだけの下書きです');
    const insert=c.insert=button(line,'入力欄に移す',()=>{
      const target=editor(c);
      if(c.transferred||!target||!field.value)return;
      const value=()=>target.value??target.innerText;
      if(value().trim()||busy(target.ownerDocument)){
        hint.textContent='転記していません。回答が終わり、入力欄が空になってからお試しください。';return;
      }
      try{
        target.focus();
        if(value().trim()||editor(c)!==target||busy(target.ownerDocument))throw Error();
        c.transferred=true;
        insert.disabled=true;
        if(target.isContentEditable)target.ownerDocument.execCommand('insertText',false,field.value);
        else{
          Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(target,field.value);
          target.dispatchEvent(new Event('input',{bubbles:true}));
        }
        const norm=v=>v.trim().replace(/\r/g,'').replace(/\u00a0/g,' ');
        if(norm(value())!==norm(field.value))throw Error();
        wrap.hidden=true;c.finished=true;field.value='';
      }catch{
        if(!c.transferred){
          hint.textContent='転記していません。入力欄を確認し、再度お試しください。';
          return;
        }
        // A rich editor may reformat paragraphs after insertion. Keep the original available.
        hint.textContent='転記結果を確認してください。重複を防ぐため再転記を停止しました。';
        field.readOnly=true;
        insert.textContent='転記を停止';
      }
    },'add');
    insert.disabled=true;
    button(line,'閉じる',e=>{
      if(field.value&&e.target.textContent==='閉じる'){e.target.textContent='破棄する';return}
      wrap.hidden=true;c.finished=true;field.value='';
    });
    field.oninput=()=>{insert.disabled=!!c.transferred||!field.value||!editor(c)};
  }
  const poll=setInterval(()=>{
    if(!host.isConnected){clearInterval(poll);window.removeEventListener('resize',arrange);return}
    if(view.open&&!document.hidden)for(const c of cards)update(c);
  },550);
  note('');
  form.onsubmit=e=>{
    e.preventDefault();
    let path='/';
    if(url.value.trim()){
      try{path=pathOf(url.value.trim())}
      catch{url.setCustomValidity('chatgpt.com のプロジェクトまたは会話のリンクを指定してください。');url.reportValidity();return}
    }
    create(path,name.value.trim());
    form.reset();form.hidden=true;
  };
  view.onclose=()=>{panel.close();form.reset();url.setCustomValidity('');form.hidden=true};
  document.documentElement.append(host);
  globalThis.closeProjectBoard=()=>{
    clearInterval(poll);
    window.removeEventListener('resize',arrange);
    panel.close();view.close();
    grid.replaceChildren();cards.length=0;snapshot=null;
    host.remove();
    delete globalThis.__dockParallel;
    delete globalThis.__parallelPicker;
    delete globalThis.__parallelStart;
    delete globalThis.closeProjectBoard;
  };
  globalThis.__dockParallel=view;
  globalThis.__parallelPicker=picker;
  panel.onclose=()=>{if(!cards.length)view.close()};
  globalThis.__parallelStart=()=>{
    let initial='/';
    try{initial=pathOf(location.href)}catch{}
    create(initial,initial==='/'?'チャット 1':'元の会話・プロジェクト');
    create('/','新しいチャット');
  };
  if(folderRequest){picker(folderRequest);return}
  view.showModal();
  globalThis.__parallelStart();
  go(0);
};
