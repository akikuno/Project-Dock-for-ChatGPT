(() => {
  const firefox=(globalThis.chrome?.runtime ?? browser.runtime).getURL('').startsWith('moz-extension:');
  const api=firefox?browser:chrome;
  const safety={
    en:['Sync paused. Folders to remove here: {in}. On Drive: {out}.','Review deletions','Apply these deletions?','Deletion conflicts with an edit. Sync paused. Undo the local change or stop sync to keep this copy.','Drive sync limit reached. Sync paused. Keep existing files.','Unlock your settings and retry stopping sync. Check extension permissions.','Device key unavailable. Check your passphrase before disconnecting.','Stopping releases optional permissions on this device. Google account access and Drive files remain.'],
    ja:['同期を保留中です。削除予定のフォルダーはこの端末で{in}件、Drive で{out}件です。','削除内容を確認','この削除を反映しますか？','削除と編集が競合したため同期を保留しました。端末の変更を取り消すか、同期を停止して端末の状態を維持してください。','同期の容量または件数の上限です。既存ファイルを残したまま同期を保留しました。','設定のロックを解除し、停止を再試行してください。拡張機能の権限も確認してください。','端末の鍵を読み込めません。接続を解除する前にパスフレーズを確認してください。','停止するとこの端末の追加権限を返します。Google 側の認可と Drive のファイルは残ります。'],
    'zh-CN':['同步已暂停。本机将删除 {in} 个文件夹，云端将删除 {out} 个。','检查删除操作','应用这些删除操作吗？','删除与编辑冲突。请撤销本地更改或停止同步以保留本地副本。','已达到同步上限。同步已暂停，请保留现有文件。','请解锁设置，重试停止同步并检查扩展权限。','无法读取设备密钥。断开前请确认密码短语。','停止后将释放此设备的可选权限。Google 授权和云端文件将保留。'],
    'zh-TW':['同步已暫停。本機將刪除 {in} 個資料夾，雲端將刪除 {out} 個。','檢查刪除操作','套用這些刪除操作嗎？','刪除與編輯衝突。請復原本機變更或停止同步以保留本機副本。','已達同步上限。同步已暫停，請保留現有檔案。','請解鎖設定，重試停止同步並檢查擴充功能權限。','無法讀取裝置金鑰。中斷前請確認密碼短語。','停止後將釋放此裝置的選用權限。Google 授權與雲端檔案將保留。'],
    ko:['동기화 보류 중입니다. 이 기기에서 폴더 {in}개, Drive에서 {out}개가 삭제됩니다.','삭제 검토','삭제를 적용할까요?','삭제와 편집이 충돌했습니다. 로컬 변경을 취소하거나 동기화를 중지하여 이 사본을 유지하세요.','동기화 한도에 도달했습니다. 기존 파일을 유지하세요.','설정 잠금을 해제하고 중지를 다시 시도하세요. 확장 권한을 확인하세요.','기기 키를 읽을 수 없습니다. 연결 해제 전에 암호를 확인하세요.','중지하면 이 기기의 선택 권한을 반납합니다. Google 승인 및 Drive 파일은 유지됩니다.']
  };
  const notices=()=>safety[document.documentElement.lang]||safety.en;
  const deletion=p=>notices()[0].replace('{in}',p.incoming).replace('{out}',p.outgoing);
  const labels={
    en:[
      'Google Drive sync','Sync Chrome and Firefox using the same Google account. Folders, project placement, stars, order and appearance are encrypted here before upload. Only verified project IDs are synced. Pin matching is optional.',
      'Create once. On another device, join with the same passphrase. Drive takes priority for matching entries on first join. Stopping leaves your files on Drive.',
      'Drive passphrase (12+ characters)','Repeat passphrase','Create on Drive','Join existing sync','Sync now','Stop on this device','Last sync','Working…','Not connected',
      'Check the passphrase and encrypted data. Use 12 or more characters and repeat it to create.',
      'Stop browser sync on this device before connecting Drive.','Google sign-in is not configured in this build.','Allow Drive access and sign in again.',
      'Sync already exists. Choose Join.','No sync found. Check the Google account.','Could not verify the sync files. Local settings are unchanged.','Offline or unavailable. Local changes are kept.','Sign in again','Optional · encrypted on this device'
    ],
    ja:[
      'Google Drive 同期','同じ Google アカウントで Chrome と Firefox を同期します。フォルダー、所属、スター、並び順、外観は端末で暗号化して送信します。プロジェクトは ID が確認できたものだけが対象です。ピンの照合は任意です。',
      '最初の端末で新規作成し、他の端末では同じパスフレーズで接続します。初回接続で重複する設定は Drive 側を優先します。停止しても Drive のファイルは残ります。',
      'Drive 用パスフレーズ（12文字以上）','確認のため再入力','Drive に新規作成','既存の同期に接続','今すぐ同期','この端末で停止','最終同期','処理中…','未接続',
      'パスフレーズと暗号化データをご確認ください。新規作成時は12文字以上で同じものを2回入力します。',
      'この端末のブラウザ同期を下の設定で停止してから接続してください。','この開発版には Google ログインの設定が必要です。','Drive へのアクセスを許可し、再ログインしてください。',
      '同期データがあります。「既存の同期に接続」を選んでください。','同期データが見つかりません。Google アカウントをご確認ください。','同期ファイルを確認できません。端末の設定は保持しています。','通信できません。変更は端末に残ります。','再ログイン','任意・端末で暗号化'
    ],
    'zh-CN':[
      'Google Drive 同步','使用同一 Google 账号同步 Chrome 和 Firefox。文件夹、归属、星标、顺序和外观在本机加密后上传。仅同步已确认 ID 的项目。置顶匹配可选。',
      '仅在第一台设备创建，在其他设备用相同口令加入。首次加入时重复项以 Drive 为准。停止后文件仍保留在 Drive。',
      'Drive 口令（至少 12 个字符）','再次输入口令','在 Drive 创建','加入现有同步','立即同步','在本机停止','上次同步','处理中…','未连接',
      '请检查口令和加密数据。创建时请两次输入相同的口令，至少 12 个字符。','请先在下方停止本机浏览器同步。','此版本尚未配置 Google 登录。','请允许访问 Drive 并重新登录。',
      '已有同步数据，请选择加入。','找不到同步数据，请检查 Google 账号。','无法验证同步文件，本机设置已保留。','网络不可用，更改保留在本机。','重新登录','可选 · 本机加密'
    ],
    'zh-TW':[
      'Google Drive 同步','使用同一個 Google 帳戶同步 Chrome 和 Firefox。資料夾、歸屬、星號、順序及外觀在本機加密後上傳。僅同步已確認 ID 的專案。釘選比對可選用。',
      '僅在第一台裝置建立，在其他裝置使用相同通關密語加入。首次加入時重複項目以 Drive 為準。停止後檔案仍保留在 Drive。',
      'Drive 通關密語（至少 12 個字元）','再次輸入通關密語','在 Drive 建立','加入現有同步','立即同步','在本機停止','上次同步','處理中…','未連線',
      '請檢查通關密語和加密資料。建立時請兩次輸入相同的通關密語，至少 12 個字元。','請先在下方停止本機瀏覽器同步。','此版本尚未設定 Google 登入。','請允許存取 Drive 並重新登入。',
      '已有同步資料，請選擇加入。','找不到同步資料，請檢查 Google 帳戶。','無法驗證同步檔案，本機設定已保留。','網路無法使用，變更保留在本機。','重新登入','選用 · 本機加密'
    ],
    ko:[
      'Google Drive 동기화','같은 Google 계정으로 Chrome과 Firefox를 동기화합니다. 폴더, 위치, 별표, 순서와 모양은 기기에서 암호화한 후 업로드합니다. ID가 확인된 프로젝트만 동기화합니다. 고정 항목 일치는 선택 사항입니다.',
      '처음 한 번만 만들고 다른 기기에서는 같은 암호로 연결하세요. 첫 연결 시 중복 설정은 Drive가 우선합니다. 중지해도 Drive 파일은 유지됩니다.',
      'Drive 암호(12자 이상)','암호 확인','Drive에 만들기','기존 동기화 연결','지금 동기화','이 기기에서 중지','마지막 동기화','처리 중…','연결 안 됨',
      '암호와 암호화된 데이터를 확인하세요. 새로 만들 때 같은 암호를 12자 이상 두 번 입력하세요.','먼저 아래에서 이 기기의 브라우저 동기화를 중지하세요.','이 버전에는 Google 로그인 설정이 필요합니다.','Drive 접근을 허용하고 다시 로그인하세요.',
      '동기화 데이터가 있습니다. 기존 연결을 선택하세요.','동기화 데이터를 찾을 수 없습니다. Google 계정을 확인하세요.','동기화 파일을 확인할 수 없습니다. 로컬 설정은 유지됩니다.','연결할 수 없습니다. 변경 사항은 기기에 유지됩니다.','다시 로그인','선택 사항 · 기기에서 암호화'
    ]
  };
  const ui={
    en:['First device','Another device','Browser sync','Use the same Google account in Chrome and Firefox.','How sync works','Automatic sync is on','Signing out here leaves your settings and Drive files intact.','Enter the same 12+ character passphrase as on your first device.'],
    ja:['最初の端末','2台目以降','ブラウザの同期','同じ Google アカウントで Chrome と Firefox の設定を共有します。','同期の仕組み','自動同期中','停止しても、この端末の設定と Drive のファイルは残ります。','最初の端末で設定した12文字以上のパスフレーズを入力してください。'],
    'zh-CN':['第一台设备','其他设备','浏览器同步','使用同一 Google 账号在 Chrome 和 Firefox 之间共享设置。','同步方式','自动同步已开启','停止后本机设置和 Drive 文件会保留。','请输入第一台设备上设置的口令（至少 12 个字符）。'],
    'zh-TW':['第一台裝置','其他裝置','瀏覽器同步','使用同一 Google 帳戶在 Chrome 和 Firefox 之間共用設定。','同步方式','自動同步已開啟','停止後會保留本機設定和 Drive 檔案。','請輸入第一台裝置上設定的通關密語（至少 12 個字元）。'],
    ko:['첫 기기','다른 기기','브라우저 동기화','같은 Google 계정으로 Chrome과 Firefox에서 설정을 공유하세요.','동기화 방법','자동 동기화 사용 중','중지해도 기기의 설정과 Drive 파일은 유지됩니다.','첫 기기에서 설정한 12자 이상의 암호를 입력하세요.']
  };
  const ready=document.getElementById('ready'), legacy=document.getElementById('protect');
  const root=document.createElement('section');
  root.id='drive';
  legacy.before(root);
  const add=(tag,parent=root)=>{
    const el=document.createElement(tag);parent.append(el);return el;
  };
  const old=document.createElement('details');
  legacy.before(old);
  const oldTitle=add('summary',old);
  old.append(legacy);
  const title=add('h2'), summary=add('p'), state=add('p');
  const choices=add('div');
  choices.className='drive-choice';
  let mode=0;
  const options=[0,1].map(i=>{
    const option=add('button',choices);
    option.type='button';option.id=i?'drive-other':'drive-first';
    option.onclick=()=>{
      mode=i;
      repeat.value='';
      render({...current,status:''});
      password.focus();
    };
    return option;
  });
  state.setAttribute('role','status');
  const fields=add('div'), a=add('label',fields), b=add('label',fields);
  const password=add('input',a), repeat=add('input',b);
  for (const input of [password,repeat]) {
    input.type='password';input.maxLength=512;input.autocomplete='new-password';
  }
  for(const label of [a,b])label.prepend(document.createTextNode(''));
  const actions=add('div');actions.className='sync-actions';
  const buttons=['create','join','now','stop'].map(name=>{
    const el=add('button',actions);
    el.id='drive-'+name;el.type='button';el.onclick=()=>void send(name);return el;
  });
  const explanation=add('details'),more=add('summary',explanation);
  const intro=add('p',explanation), help=add('p',explanation);
  const recoveryText={
    en:['Recover sync','If files are damaged or full, stop sync on all devices. Check local history first. Create a separate sync set on the device with the correct settings. Old files stay intact. Join on other devices with the code and the new passphrase.','Use a separate set','Enter recovery code','Use original set','Recovery code','Enter 24 hexadecimal characters.','Enter your passphrase again to review the current changes.'],
    ja:['同期を復旧する','破損や上限超過時は全端末で同期を停止し、履歴と端末の設定を確認してください。正しい端末で別の同期先を作成します。旧ファイルは残ります。他の端末では復旧コードと新しいパスフレーズで参加します。','別の同期先を準備','復旧コードを入力','元の同期先を使う','復旧コード','半角の16進数24文字を入力してください。','変更内容を再確認するにはパスフレーズを再入力してください。'],
    'zh-CN':['恢复同步','文件损坏或达到上限时，请在所有设备上停止同步并检查本地历史。在设置正确的设备上另建同步组。原文件会保留。其他设备用恢复码和新密码短语加入。','准备新同步组','输入恢复码','使用原同步组','恢复码','请输入24位十六进制字符。','请重新输入密码短语以检查更改。'],
    'zh-TW':['復原同步','檔案損毀或達到上限時，請在所有裝置上停止同步並檢查本機紀錄。在設定正確的裝置上另建同步群組。原檔案會保留。其他裝置以復原碼和新密碼短語加入。','準備新同步群組','輸入復原碼','使用原同步群組','復原碼','請輸入24位十六進位字元。','請重新輸入密碼短語以檢查變更。'],
    ko:['동기화 복구','파일 손상 또는 한도 초과 시 모든 기기에서 동기화를 중지하고 로컬 기록을 확인하세요. 설정이 올바른 기기에서 새 동기화 그룹을 만드세요. 이전 파일은 유지됩니다. 다른 기기에서는 복구 코드와 새 암호로 참여하세요.','새 그룹 준비','복구 코드 입력','기존 그룹 사용','복구 코드','16진수 24자를 입력하세요.','변경 사항을 검토하려면 암호를 다시 입력하세요.']
  };
  const recoveryLabels=()=>recoveryText[document.documentElement.lang]||recoveryText.en;
  let group='';
  const recovery=add('details'),heading=add('summary',recovery),instructions=add('p',recovery);
  const codeLine=add('p');codeLine.style.overflowWrap='anywhere';
  fields.before(codeLine);
  const tools=[0,1,2].map(i=>{
    const el=add('button',recovery);el.type='button';
    el.onclick=()=>{
      if(busy||current.on)return;
      const t=recoveryLabels();
      let next='';
      if(i===0)next=crypto.randomUUID().replaceAll('-','').slice(0,24);
      if(i===1){
        const value=prompt(t[3]);if(value===null)return;
        next=value.trim().toLowerCase();
        if(!/^[a-f0-9]{24}$/.test(next)){alert(t[6]);return;}
      }
      group=next;mode=i===1?1:0;
      password.value=repeat.value='';
      render({...current,status:'',prompt:null});
      password.focus();
    };
    return el;
  });
  const style=add('style',root);
  style.textContent='#drive .drive-choice{display:flex;gap:4px;padding:4px;background:#8882;border-radius:12px;margin:16px 0}#drive .drive-choice button{margin:0;flex:1;min-width:0;border-radius:9px;border:0;font-size:14px;padding:9px 5px}#drive [aria-pressed=true],#drive-join{background:#604bc2;color:white;font-weight:650}#drive [role=status]{color:inherit}#drive p{margin:8px 0}#drive details p{font-size:14px}#drive summary,#drive+details>summary{font-weight:600}#drive+details{margin:16px 0}#drive #drive-stop{font-size:14px}';
  let busy=false, current={},previousLegacy;
  const message=()=>labels[document.documentElement.lang]||labels.en;
  function render(info) {
    const t=message();
    const u=ui[document.documentElement.lang]||ui.en;
    current=info;
    title.textContent=t[0];intro.textContent=t[1];help.textContent=t[2];
    a.firstChild.textContent=t[3];b.firstChild.textContent=t[4];
    const on=!!info.on;
    const rt=recoveryLabels();
    heading.textContent=rt[0];instructions.textContent=rt[1];
    if(on)group=info.group||'';
    tools.forEach((el,i)=>{el.hidden=on||!!info.legacy;el.disabled=busy;el.textContent=rt[i+2];});
    codeLine.textContent=group?rt[5]+' · '+group:'';
    codeLine.hidden=!group;
    const blocked=!info.configured||info.legacy;
    fields.hidden=choices.hidden=on||blocked;
    b.hidden=mode===1;
    old.hidden=on;
    if(info.legacy!==previousLegacy){
      old.open=!!info.legacy;
      if(previousLegacy===undefined && info.configured && location.hash==='#protect')
        (old.open?old:root).scrollIntoView();
      previousLegacy=info.legacy;
    }
    oldTitle.textContent=u[2]+' · '+(firefox?'Firefox':'Chrome');
    more.textContent=u[4];
    summary.textContent=on?notices()[7]:u[3];
    if(!on&&mode===1&&!blocked)summary.textContent=t[2];
    if(on||blocked)password.value=repeat.value='';
    options.forEach((el,i)=>{
      el.textContent=u[i];el.setAttribute('aria-pressed',String(mode===i));el.disabled=busy;
    });
    buttons.forEach((el,i)=>{
      el.textContent=t[i===2 && ['auth','permission'].includes(info.status)?20:i+5];
      el.hidden=i<2?on||blocked||i!==mode:!on;
      el.disabled=busy;
      if(info.prompt&&(i===2||i===1))el.textContent=notices()[1];
      if(info.status==='cleanup'&&i===2)el.hidden=true;
      if(i===3&&info.unusedGrant){
        el.hidden=false;
        el.textContent=({ja:'追加権限を解除','zh-CN':'移除可选权限','zh-TW':'移除選用權限',ko:'선택 권한 해제'})[document.documentElement.lang]||'Remove optional access';
      }
    });
    const code=({pass:12,browser:13,config:14,auth:15,permission:15,existing:16,missing:17,account:17,
      invalid:18,size:18,duplicate:18,network:19,busy:10,locked:18})[info.status];
    const when=info.at?t[9]+' · '+new Date(info.at).toLocaleString(document.documentElement.lang):'';
    state.textContent=busy||info.busy?t[10]:!info.configured?t[14]:info.legacy?t[13]:
      code?[code===12&&mode===1?u[7]:t[code],when].filter(Boolean).join(' · '):on?[u[5],when].filter(Boolean).join(' · '):'';
    const warning=info.prompt?deletion(info.prompt):notices()[({conflict:3,size:4,cleanup:5,key:6})[info.status]];
    if(warning&&!busy&&!info.busy)state.textContent=warning;
    if(info.prompt&&!on&&!busy)state.textContent+=' '+rt[7];
    state.hidden=!state.textContent;
  }
  async function send(action) {
    if(busy || ready.hidden)return;
    const ask=['create','join','now'].includes(action);
    const pass=action==='create'||action==='join'?password.value:undefined;
    if(pass!==undefined && (Array.from(pass.trim()).length<12 || (action==='create' && pass!==repeat.value))){
      render({...current,status:'pass'});return;
    }
    let approval;
    if(current.prompt&&['now','join'].includes(action)){
      if(!confirm(deletion(current.prompt)+'\n'+notices()[2]))return;
      approval=current.prompt.token;
    }
    busy=true;
    if(action!=='info') render(current);
    try{
      if(ask) {
        const perms={origins:['https://www.googleapis.com/*']};
        if(firefox)perms.data_collection=['websiteContent','authenticationInfo'];
        if(!await api.permissions.request(perms)){current={...current,status:'permission'};return;}
      }
      if(ask || action==='stop') password.value=repeat.value='';
      let result=await api.runtime.sendMessage({drive:action,pass,approval,group});
      // Complete the confirmation in the same user action. Never persist the passphrase.
      if(action==='join'&&!approval&&result?.prompt&&!ready.hidden&&
         confirm(deletion(result.prompt)+'\n'+notices()[2])){
        result=await api.runtime.sendMessage({drive:action,pass,approval:result.prompt.token,group});
      }
      if(result){
        if(result.status==='existing'&&!result.on)mode=1;
        current=result;
      }
    }catch{current={...current,status:'network'};}
    finally{busy=false;render(current);}
  }
  const refresh=()=>{if(!ready.hidden)void send('info');else password.value=repeat.value='';};
  new MutationObserver(refresh).observe(ready,{attributes:true,attributeFilter:['hidden']});
  new MutationObserver(()=>render(current)).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  new MutationObserver(refresh).observe(document.getElementById('syncStatus'),{childList:true});
  window.addEventListener('focus',refresh);
  setInterval(()=>{if(!document.hidden && current.on)refresh();},15000);
  render(current);refresh();
})();
