// Optional service sidebar. Only link paths are persisted. Titles are read from
// rendered navigation on each scan and never passed to the background script.
(() => {
  'use strict';
  const claude = location.origin === 'https://claude.ai';
  if (window.top !== window || (!claude && location.origin !== 'https://gemini.google.com')) return;
  const runtime = (globalThis.browser || chrome).runtime;
  if (globalThis.__pdOptional) { globalThis.__pdOptional(); return; }
  const lang = (navigator.language || 'en').toLowerCase();
  const locale = lang.startsWith('zh') ? (/hant|tw|hk|mo/.test(lang) ? 'tw' : 'zh') : lang.split('-')[0];
  const strings = {
    en: ['Search loaded links','New folder','Subfolder','Undo','Star','Unstar','Pin','Unpin','Move','Top level','Up','Down','Rename','Delete folder and move contents up one level','Save','Cancel','Unlock Project Dock in settings','Changes elsewhere. Retry.','Could not save or load settings','Retry','Folder name','No matching links'],
    ja: ['読み込み済みの項目を検索','新規フォルダー','サブフォルダー','取り消す','スターを付ける','スターを外す','ピン留め','ピン留めを解除','移動','最上位','上へ','下へ','名前を変更','フォルダーを削除し、中身を一つ上に移動','保存','キャンセル','設定で Project Dock のロックを解除してください','別の画面で変更されました。再試行してください','設定の保存または読み込みに失敗しました','再試行','フォルダー名','該当する項目がありません'],
    zh: ['搜索已加载的项目','新建文件夹','子文件夹','撤销','加星','取消加星','置顶','取消置顶','移动','顶层','上移','下移','重命名','删除文件夹并将内容上移一级','保存','取消','请在设置中解锁 Project Dock','其他地方有更改，请重试','无法保存或读取设置','重试','文件夹名称','没有匹配项'],
    tw: ['搜尋已載入的項目','新增資料夾','子資料夾','復原','加星號','移除星號','置頂','取消置頂','移動','最上層','上移','下移','重新命名','刪除資料夾並將內容上移一層','儲存','取消','請在設定中解鎖 Project Dock','其他地方有變更，請重試','無法儲存或讀取設定','重試','資料夾名稱','沒有符合的項目'],
    ko: ['로드된 항목 검색','새 폴더','하위 폴더','실행 취소','별표 추가','별표 삭제','고정','고정 해제','이동','최상위','위로','아래로','이름 변경','폴더를 삭제하고 내용을 한 단계 위로 이동','저장','취소','설정에서 Project Dock 잠금을 해제하세요','다른 곳에서 변경됨. 다시 시도하세요','설정을 저장하거나 불러올 수 없습니다','다시 시도','폴더 이름','일치하는 항목 없음']
  };
  const [search, create, sub, undo, star, unstar, pin, unpin, move, rootName, up, down,
    rename, remove, save, cancel, locked, conflict, failure, retry, name, empty] = strings[locale] || strings.en;
  const account = () => claude ? '' : location.pathname.match(/^\/u\/\d{1,4}(?=\/|$)/)?.[0] || '';
  let scope = account();
  function verified(link) {
    let url;
    try { url = new URL(link.href); } catch { return; }
    if (url.origin !== location.origin || url.username || url.password) return;
    const path = url.pathname.replace(/\/$/, '');
    if (claude) return /^\/(chat|project)\/[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(path) ? path : null;
    const match = path.match(/^(\/u\/\d{1,4})?(\/app\/[a-f\d]{8,64})$/i);
    if (match && (!match[1] || match[1] === scope)) return scope + match[2];
  }

  const el = (tag, text = '') => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  const host = el('div');
  host.dataset.aiDock = 'sidebar';
  const shadow = host.attachShadow({mode:'closed'});
  const style = el('style', `
    :host {display:block; min-width:0; container-type:inline-size}
    * {box-sizing:border-box}
    section {font:inherit; font-size:14px; line-height:1.4; color:inherit; margin:4px; padding-bottom:4px;
      border-bottom:1px solid color-mix(in srgb,currentColor 15%,transparent)}
    @container (width < 145px) { section {display:none} }
    .line {display:flex; align-items:center; min-height:32px; border-radius:8px}
    .line:hover,button:hover,a:hover {background:color-mix(in srgb,currentColor 8%,transparent)}
    button,a,input,select {font:inherit;color:inherit;border:0;background:none;padding:4px; border-radius:6px; min-width:0}
    button,a {cursor:pointer; text-align:start; text-decoration:none; display:block}
    button {min-width:26px; text-align:center}
    .label {flex:1; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-align:start}
    input,select {border:1px solid color-mix(in srgb,currentColor 25%,transparent);width:100%;margin:3px 0}
    select,option {background:Canvas;color:CanvasText}
    .list {max-height:32vh; overflow:auto; scrollbar-width:thin}
    .on {color:light-dark(#956100,#ffd34e)}
    .menu {display:flex; flex-wrap:wrap; gap:4px; padding:4px; font-size:13px}
    .drop {outline:1px solid currentColor;outline-offset:-2px}
    .before {box-shadow:inset 0 2px currentColor}
    [hidden] {display:none}
  `);
  const panel = el('section'), head = el('div'), filter = el('input'), status = el('div'), list = el('div');
  panel.setAttribute('aria-label','Project Dock');
  status.setAttribute('role','status');
  head.className = 'line';
  list.className = 'list';
  filter.type = 'search';
  filter.placeholder = search;
  filter.setAttribute('aria-label',search);
  filter.autocomplete = 'off';
  panel.append(head, status, filter, list);
  shadow.append(style, panel);
  for (const event of ['keydown','keypress','keyup','input','change']) panel.addEventListener(event, e => e.stopPropagation());
  const button = (text, label, action) => {
    const b = el('button', text);
    b.type = 'button';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.onclick = e => {
      e.stopPropagation();
      if (e.isTrusted && scope === account()) action();
    };
    return b;
  };
  let state, previous, message = '', collapsed = false, menu = '', dragging = '', writing = false, stopped = false;
  let links = new Map(), folded = new Set(), generation = 0, timer, ready = false;
  function clear() {
    generation++;
    state = previous = null;
    menu = dragging = message = filter.value = '';
    writing = false;
    folded.clear();
    draw();
  }
  async function load(reset = false) {
    if (stopped || (writing && !reset)) return;
    if (reset) clear();
    const id = ++generation;
    connect();
    let reply;
    try { reply = await runtime.sendMessage({type:'aiDock.get',scope}); }
    catch { /* Revoked permission or unloaded background context. */ }
    if (id !== generation || stopped || scope !== account()) return;
    if (!reply?.ok) {
      clear();
      message = reply?.error === 'locked' ? locked : failure;
    } else {
      if (reply.data.revision === state?.revision && !message) return;
      if (reply.data.revision !== state?.revision) {
        previous = null;
        menu = '';
      }
      state = reply.data;
      if (message !== conflict) message = '';
    }
    draw();
  }
  async function update(edit) {
    if (!state || writing || stopped || scope !== account()) return;
    const data = structuredClone(state);
    if (edit(data) === false) return;
    const id = ++generation;
    writing = true;
    connect();
    let reply;
    try { reply = await runtime.sendMessage({type:'aiDock.set',scope,data}); }
    catch { /* No local fallback for encrypted settings. */ }
    if (id !== generation || stopped || scope !== account()) return;
    writing = false;
    message = menu = '';
    if (reply?.ok) {
      previous = state;
      state = reply.data;
    } else if (reply?.error === 'conflict') {
      message = conflict;
      await load();
    } else {
      if (reply?.error === 'locked') clear();
      message = reply?.error === 'locked' ? locked : failure;
    }
    draw();
  }

  const folder = (data,key) => data.folders.find(f => f.id === key);
  const rowData = (data,key) => folder(data,key) || data.items[key] || {parent:'',star:false,pin:false};
  function change(data,key,patch) {
    const f = folder(data,key);
    if (f) Object.assign(f,patch);
    else if (links.has(key)) {
      const item = {...rowData(data,key),...patch};
      if (item.star || item.pin || item.parent || data.order.includes(key)) data.items[key] = item;
      else delete data.items[key];
    } else return false;
  }
  function allowed(key,parent) {
    while (parent) {
      if (parent === key) return false;
      parent = folder(state,parent)?.parent;
    }
    return true;
  }
  const priority = key => {
    const item = rowData(state,key);
    return item.pin ? 2 : item.star ? 1 : 0;
  };
  function relocate(key,parent,before) {
    if (!allowed(key,parent) || key === before) return;
    if (before && priority(key) !== priority(before)) before = '';
    folded.delete(parent);
    update(data => {
      const order = data.order.filter(k => k !== key);
      // Keep siblings before the drop position stable. Never save link titles.
      if (before && !order.includes(before)) {
        for (const sibling of [...data.folders.map(f => f.id),...links.keys()]) {
          if (sibling === key || order.includes(sibling) || rowData(data,sibling).parent !== parent ||
              priority(sibling) !== priority(key)) continue;
          order.push(sibling);
          if (!folder(data,sibling)) data.items[sibling] = rowData(data,sibling);
          if (sibling === before) break;
        }
        if (!order.includes(before)) return false;
      }
      order.splice(before ? order.indexOf(before) : order.length,0,key);
      data.order = order;
      return change(data,key,{parent});
    });
  }
  function target(node,key,parent,isFolder) {
    const reset = () => node.classList.remove('before','drop');
    node.ondragleave = reset;
    const nest = e => !key || (isFolder && e.clientY >= node.getBoundingClientRect().top + 9);
    node.ondragover = e => {
      reset();
      if (!dragging || dragging === key || !allowed(dragging,nest(e) ? key : parent)) return;
      e.preventDefault();
      node.classList.add(nest(e) ? 'drop' : 'before');
    };
    node.ondrop = e => {
      reset();
      if (!dragging || !e.isTrusted) return;
      e.preventDefault();
      e.stopPropagation();
      const inside = nest(e);
      relocate(dragging,inside ? key : parent,inside ? '' : key);
      dragging = '';
    };
  }
  target(head,'','',true);
  function openMenu(key) {
    menu = menu === key ? '' : key;
    renderRows();
  }
  function editor(parent,existing) {
    const form = el('div'), field = el('input');
    form.className = 'menu';
    field.placeholder = name;
    field.setAttribute('aria-label',name);
    field.autocomplete = 'off';
    field.maxLength = 80;
    field.value = existing?.name || '';
    const commit = () => {
      const value = field.value.trim();
      if (!value) return field.focus();
      folded.delete(parent);
      update(data => {
        if (existing) return change(data,existing.id,{name:value});
        data.folders.push({id:crypto.randomUUID(),parent,name:value,star:false});
      });
    };
    field.onkeydown = e => {
      if (!e.isTrusted || e.isComposing) return;
      if (e.key === 'Enter') { e.preventDefault(); commit(); }
      if (e.key === 'Escape') openMenu(menu);
    };
    form.append(field,button(save,save,commit),button(cancel,cancel,() => openMenu(menu)));
    list.append(form);
    field.focus({preventScroll:true});
  }
  function options(key,f,siblings) {
    const box = el('div'), select = el('select');
    box.className = 'menu';
    select.setAttribute('aria-label',move);
    const hint = new Option(move,'',true,true);
    hint.disabled = true;
    select.add(hint);
    for (const dest of [{id:'',name:rootName},...state.folders]) {
      if (!allowed(key,dest.id)) continue;
      let path = dest.name;
      for (let p = folder(state,dest.parent); p; p = folder(state,p.parent)) path = p.name + ' / ' + path;
      select.add(new Option(path,dest.id));
    }
    select.onchange = e => { if (e.isTrusted) relocate(key,select.value); };
    box.append(select);
    const i = siblings.indexOf(key);
    const parent = rowData(state,key).parent;
    if (i > 0) box.append(button('↑',up,() => relocate(key,parent,siblings[i-1])));
    if (i + 1 < siblings.length) box.append(button('↓',down,() => relocate(siblings[i+1],parent,key)));
    if (f) {
      box.append(button(sub,sub,() => openMenu('+' + key)),button(rename,rename,() => openMenu('=' + key)),
        button(remove,remove,() => update(data => {
          data.folders = data.folders.filter(x => x.id !== key);
          data.order = data.order.filter(x => x !== key);
          for (const child of [...data.folders,...Object.values(data.items)])
            if (child.parent === key) child.parent = parent;
        })));
    }
    list.append(box);
  }
  function renderRows() {
    list.replaceChildren();
    if (!state || collapsed) return;
    if (menu === '+') editor('');
    const query = filter.value.trim().toLowerCase();
    const byParent = new Map();
    const all = new Set([...state.order,...state.folders.map(f=>f.id),...links.keys()]);
    for (const key of all) {
      const f = folder(state,key);
      if (!f && !links.has(key)) continue;
      const {parent} = rowData(state,key);
      if (!byParent.has(parent)) byParent.set(parent,[]);
      byParent.get(parent).push(key);
    }
    function branch(parent,depth,matched = false) {
      const siblings = (byParent.get(parent) || []).sort((a,b) => priority(b)-priority(a));
      for (const key of siblings) {
        const f = folder(state,key), item = rowData(state,key);
        const label = f ? f.name : links.get(key);
        const match = matched || label.toLowerCase().includes(query);
        if (!match && !f) continue;
        const row = el('div');
        row.className = 'line';
        row.style.paddingInlineStart = Math.min(depth * 10,40) + 'px';
        const expanded = !!query || !folded.has(key);
        const title = f ? button((expanded ? '▾ ' : '▸ ') + label,label,() => {
          if (expanded) folded.add(key); else folded.delete(key);
          renderRows();
        }) : el('a',label);
        if (f) title.setAttribute('aria-expanded',String(expanded));
        else {
          title.href = location.origin + key;
          title.draggable = false;
          if (location.pathname === key) title.setAttribute('aria-current','page');
        }
        title.className = 'label';
        row.append(title);
        if (!f && !key.startsWith('/project/')) {
          const b = button(item.pin ? '●' : '○',item.pin ? unpin : pin,() =>
            update(data => change(data,key,{pin:!item.pin})));
          b.setAttribute('aria-pressed', String(item.pin));
          row.append(b);
        }
        const fav = button(item.star ? '★' : '☆',item.star ? unstar : star,() =>
          update(data => change(data,key,{star:!item.star})));
        fav.setAttribute('aria-pressed',String(item.star));
        if (item.star) fav.className = 'on';
        row.append(fav,button('⋯',move,() => openMenu(key)));
        row.draggable = true;
        row.ondragstart = e => {
          if (!e.isTrusted || query) return e.preventDefault();
          dragging = key;
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain','');
        };
        row.ondragend = () => { dragging = ''; };
        target(row,key,parent,!!f);
        list.append(row);
        if (menu === key) options(key,f,siblings.filter(k => priority(k) === priority(key)));
        if (f && menu === '+' + key) editor(key);
        if (f && menu === '=' + key) editor(parent,f);
        if (f && expanded) {
          const before = list.lastElementChild;
          branch(key,depth+1,match);
          if (!match && before === list.lastElementChild) row.remove();
        }
      }
    }
    branch('',0);
    if (query && !list.childElementCount) list.append(el('div',empty));
  }

  filter.oninput = () => { menu = ''; renderRows(); };
  function draw() {
    const toggle = button((collapsed ? '▸' : '▾') + ' Project Dock','Project Dock',() => {
      collapsed = !collapsed;
      menu = '';
      draw();
    });
    toggle.className = 'label';
    toggle.setAttribute('aria-expanded', String(!collapsed));
    head.replaceChildren(toggle);
    if (state && !collapsed) {
      head.append(button('+',create,() => openMenu('+')));
      if (previous) head.append(button('↶',undo,() => update(data => {
        Object.assign(data,previous,{revision:data.revision});
      })));
    }
    status.textContent = message;
    if (message) status.append(button(retry,retry,() => load(true)));
    status.hidden = collapsed;
    list.hidden = filter.hidden = collapsed || !state;
    renderRows();
  }

  const selector = 'nav,aside,[role="navigation"],[role="complementary"],[data-testid*="sidebar" i],mat-sidenav,bard-sidenav,side-navigation-v2';
  function scan() {
    timer = null;
    if (stopped) return;
    if (!runtime.id) return stop();
    if (scope !== account()) { scope = account(); links.clear(); clear(); ready = false; }
    let best, found = new Map();
    for (const nav of document.querySelectorAll(selector)) {
      if (nav.closest('main,[role="main"],article,[hidden],[aria-hidden="true"]') || !nav.getClientRects().length) continue;
      const candidates = new Map();
      for (const a of nav.querySelectorAll('a[href]')) {
        const key = verified(a);
        if (!key || a.closest('main,article,[hidden],[aria-hidden="true"]') || !a.getClientRects().length ||
            getComputedStyle(a).visibility !== 'visible') continue;
        const title = a.innerText?.trim().split('\n')[0]?.slice(0,250);
        if (title && !candidates.has(key)) candidates.set(key,title);
      }
      if (candidates.size > found.size) { best = nav; found = candidates; }
    }
    if (!best) {
      host.remove();
      links.clear();
      list.replaceChildren();
      return;
    }
    if (host.parentElement !== best) best.prepend(host);
    if (!ready) { ready = true; load(); }
    if (dragging || (menu && shadow.activeElement?.tagName === 'INPUT' && shadow.activeElement !== filter)) return;
    if (links.size !== found.size || [...found].some(([key,title]) => links.get(key) !== title)) {
      links = found;
      renderRows();
    }
  }
  function schedule() {
    if (!timer && !stopped) timer = setTimeout(scan,180);
  }
  function focus() {
    scan();
    if (host.isConnected && ready) load();
  }
  function receive(request) {
    if (request?.type === 'aiDock.disable') stop();
    if (request?.type === 'aiDock.invalidate') load(true);
  }
  function stop() {
    stopped = true;
    channel?.disconnect();
    generation++;
    observer.disconnect();
    clearTimeout(timer);
    window.removeEventListener('focus',focus);
    window.removeEventListener('popstate',schedule);
    window.removeEventListener('resize',schedule);
    if (runtime.id) { storage.onChanged.removeListener(changed); runtime.onMessage.removeListener(receive); }
    host.remove();
    delete globalThis.__pdOptional;
  }
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.target.parentElement?.closest('article,main,[role="main"]')) continue;
      schedule();
      break;
    }
  });
  globalThis.__pdOptional = focus;
  let channel;
  function connect() {
    if (stopped || !runtime.id || channel) return;
    channel = runtime.connect({name:'aiDock'});
    channel.onMessage.addListener(receive);
    channel.onDisconnect.addListener(() => { channel = null; });
  }
  connect();
  // The background worker may have gone idle while the tab was open.
  const changed = (updates,area) => {
    if (area === 'local' && updates.pdRevision?.newValue?.changed?.includes('locked')) clear();
  };
  const storage = (globalThis.browser || chrome).storage;
  storage.onChanged.addListener(changed);
  runtime.onMessage.addListener(receive);
  window.addEventListener('focus',focus);
  window.addEventListener('popstate',schedule);
  window.addEventListener('resize',schedule);
  observer.observe(document,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['href','hidden','aria-hidden']});
  scan();
})();
