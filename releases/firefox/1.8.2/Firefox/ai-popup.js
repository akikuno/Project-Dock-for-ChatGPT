(() => {
  const api=globalThis.browser || chrome;
  const lang=api.i18n.getUILanguage().toLowerCase();
  const [title,info,done,error]=({
    ja:['ほかのサービス（任意）','表示中のリンクを整理します。設定はこの端末で暗号化し、同期しません。','対象のサイトを再読み込みしてください。','権限を確認してください。'],
    zh:['其他服务（可选）','整理已加载的链接。设置仅在本机加密保存，不同步。','请重新加载网站。','请检查权限。'],
    tw:['其他服務（選用）','整理已載入的連結。設定僅在本機加密儲存，不同步。','請重新載入網站。','請檢查權限。'],
    ko:['다른 서비스(선택)','로드된 링크를 정리합니다. 설정은 이 기기에 암호화하여 저장하며 동기화하지 않습니다.','해당 사이트를 새로고침하세요.','권한을 확인하세요.']
  })[/^zh-(tw|hk|hant|mo)/.test(lang)?'tw':lang.split('-')[0]] ||
    ['Other services (optional)','Organize loaded links. Settings are encrypted on this device and do not sync.','Reload the site to apply changes.','Check the site permission.'];
  const panel=document.createElement('section');
  const heading=document.createElement('strong'),help=document.createElement('aside'),notice=document.createElement('p');
  heading.textContent=title;
  help.textContent=info;
  notice.setAttribute('role','status');
  panel.append(heading,help);
  for(const [name,host] of [['Claude','claude.ai'],['Gemini','gemini.google.com']]){
    const label=document.createElement('label'),box=document.createElement('input');
    const grant={origins:['https://'+host+'/*']};
    box.type='checkbox';
    label.append(name,box);
    panel.append(label);
    const read=async()=>{
      try {box.checked=await api.permissions.contains(grant);box.disabled=false;}
      catch {notice.textContent=error;}
    };
    box.disabled=true;
    box.onchange=async()=>{
      box.disabled=true;
      try{
        const ok=await (box.checked?api.permissions.request(grant):api.permissions.remove(grant));
        notice.textContent=ok && await api.runtime.sendMessage({type:'aiDock.refresh'}) ? done : error;
      }catch{notice.textContent=error;}
      await read();
    };
    read();
  }
  panel.append(notice);
  document.querySelector('#locked').before(panel);
  const version=document.querySelector('header small');
  if(version)version.textContent='v'+api.runtime.getManifest().version;
})();
