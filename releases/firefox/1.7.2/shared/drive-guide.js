(()=>{
  const copy={
    en:['Optional Google Drive sync','For Chrome and Firefox, choose Google Drive instead of browser sync. Create on the first device with a separate passphrase of at least 12 characters. Join on other devices with the same Google account and passphrase. Drive takes priority for matching settings on first connection.','Project Dock encrypts folders, project IDs, arrangement, appearance and optional pin fingerprints locally. Google sign-in grants access to this app’s private Drive area only. Chat content and attachments are excluded. Stopping removes local access but keeps files and Google consent.','If sync stops, check the account and local history. For damaged or full storage, stop on every device. Choose Recover sync on the correct device and create a separate set. Join elsewhere using its recovery code and new passphrase. Do not delete the old files.','Open sync settings'],
    ja:['Google Drive 同期（任意）','Chrome と Firefox の間で同期する場合はブラウザ同期を停止します。最初の端末で専用のパスフレーズ（12文字以上）を設定し、他の端末では同じ Google アカウントとパスフレーズで参加します。初回接続時に重複する設定は Drive 側を優先します。','フォルダー、プロジェクト ID、配置、外観、任意のピン照合用ハッシュを端末内で暗号化します。Google 認証で使う範囲はアプリ専用領域のみです。チャット本文や添付ファイルは送信しません。停止後も Drive のファイルと Google 側の認可は残ります。','同期が止まったらアカウントと端末の履歴を確認してください。破損や容量超過時は全端末で停止し、正しい設定が残る端末の「同期を復旧する」から別の同期先を作成します。他の端末で復旧コードと新しいパスフレーズを入力します。元のファイルは消さないでください。','同期設定を開く'],
    'zh-CN':['Google Drive 同步（可选）','跨浏览器同步前请停止浏览器同步。在第一台设备上创建至少12个字符的专用密码短语。其他设备使用同一 Google 账号和密码短语加入。首次连接时重复设置以云端为准。','文件夹、项目 ID、布局、外观和可选的置顶指纹在本机加密。Google 授权仅限应用专用区域，不上传聊天正文或附件。停止后保留云端文件和 Google 授权。','检查账号和本地历史。文件损坏或空间已满时，在所有设备上停止同步。在设置正确的设备上选择“恢复同步”并新建同步组。其他设备用恢复码和新密码短语加入。请保留原文件。','打开同步设置'],
    'zh-TW':['Google Drive 同步（選用）','跨瀏覽器同步前請停止瀏覽器同步。在第一台裝置上建立至少12個字元的專用密碼短語。其他裝置使用同一 Google 帳戶和密碼短語加入。首次連線時重複設定以雲端為準。','資料夾、專案 ID、版面、外觀和選用的釘選指紋在本機加密。Google 授權僅限應用程式專用區域，不上傳聊天內文或附件。停止後保留雲端檔案和 Google 授權。','檢查帳戶和本機紀錄。檔案損毀或空間已滿時，在所有裝置上停止同步。在設定正確的裝置上選擇「復原同步」並建立新群組。其他裝置以復原碼和新密碼短語加入。請保留原檔案。','開啟同步設定'],
    ko:['Google Drive 동기화(선택)','브라우저 간 동기화 전에 브라우저 동기화를 중지하세요. 첫 기기에서 12자 이상의 전용 암호를 만들고 다른 기기에서는 같은 Google 계정과 암호로 참여하세요. 처음 연결할 때 중복 설정은 Drive를 우선합니다.','폴더, 프로젝트 ID, 배치, 모양 및 선택한 고정 항목의 지문은 기기에서 암호화됩니다. Google 권한은 앱 전용 영역으로 제한되며 대화 본문과 첨부 파일은 전송하지 않습니다. 중지 후에도 Drive 파일과 Google 승인은 유지됩니다.','계정과 기기 기록을 확인하세요. 파일 손상이나 용량 초과 시 모든 기기에서 중지하고 올바른 기기에서 동기화 복구를 선택하여 새 그룹을 만드세요. 다른 기기는 복구 코드와 새 암호로 참여하세요. 기존 파일은 보관하세요.','동기화 설정 열기']
  };
  const section=document.createElement('section');
  document.querySelector('main').append(section);
  function render(){
    section.replaceChildren();
    const lang=document.documentElement.lang;
    (Object.hasOwn(copy,lang)?copy[lang]:copy.en).forEach((text,i)=>{
      const el=document.createElement(i===0?'h2':i===4?'a':'p');
      if(i===4){el.href='restore.html#protect';el.className='start';}
      el.textContent=text;
      section.append(el);
    });
  }
  render();
  new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
})();
