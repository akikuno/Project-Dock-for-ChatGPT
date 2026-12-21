(() => {
  const messages = {
  "ja": [
    "Chrome で自動的に使うには",
    "Chrome のメニューから「拡張機能」→「拡張機能を管理」を開き、Project Dock の「詳細」を選びます。",
    "サイトへのアクセスを確認します。クリック時のみ許可する設定なら、「特定のサイト」で https://chatgpt.com を許可してください。すでに許可済みなら変更は不要です。",
    "ChatGPT のタブを再読み込みします。次回からアイコンを押す必要はありません。",
    "許可の範囲とプライバシー",
    "この設定で、chatgpt.com のページを開くたびに拡張機能がページの情報を読み取り、表示を変更できます。他のサイトへのアクセスは許可されません。同じメニューで「クリック時のみ」に戻せます。",
    "サイドバーの整理に項目名やリンクを使用します。チャット本文や添付ファイルは収集せず、開発者への送信もありません。Google Drive 同期は別途許可した場合のみ、暗号化した設定を送信します。"
  ],
  "en": [
    "Start automatically in Chrome",
    "Open the Chrome menu, choose Extensions, then Manage extensions. Select Details for Project Dock.",
    "Check Site access. If it is set to run only on click, choose “On specific sites” and allow https://chatgpt.com. Skip this step if already allowed.",
    "Reload the ChatGPT tab. You will no longer need to click the icon each time.",
    "Site access and privacy",
    "This lets the extension read and change page content whenever you visit chatgpt.com. It grants no access to other sites. You can return to click-only access in the same menu.",
    "Sidebar organization uses item names and links. No chat bodies or attachments are collected. No data goes to the developer. Google Drive sync sends encrypted settings only with separate permission."
  ],
  "zh-CN": [
    "在 Chrome 中自动运行",
    "打开 Chrome 菜单，选择“扩展程序”中的“管理扩展程序”，打开 Project Dock 的详细信息。",
    "检查网站访问权限。如果仅允许点击时运行，请选择“在特定网站上”并允许 https://chatgpt.com。已允许则无需更改。",
    "刷新 ChatGPT 标签页，以后无需每次点击图标。",
    "网站权限和隐私",
    "这项权限允许扩展在每次访问 chatgpt.com 时读取和更改页面内容，不授予其他网站的访问权限。随时可在同一菜单中改回仅点击时运行。",
    "整理侧边栏会使用项目名称和链接。不收集聊天正文或附件，也不向开发者发送数据。Google Drive 同步仅在另行授权后发送加密设置。"
  ],
  "zh-TW": [
    "在 Chrome 自動執行",
    "開啟 Chrome 選單，選擇「擴充功能」中的「管理擴充功能」，開啟 Project Dock 的詳細資料。",
    "查看網站存取權。如果僅允許點擊時執行，請選擇「在特定網站上」並允許 https://chatgpt.com。已允許則無須變更。",
    "重新載入 ChatGPT 分頁，之後不必每次點擊圖示。",
    "網站權限與隱私",
    "這項權限允許擴充套件在每次造訪 chatgpt.com 時讀取與修改頁面內容，不會授予其他網站的存取權。可隨時在同一選單中改回僅在點擊時執行。",
    "整理側邊欄會使用項目名稱與連結。不收集聊天內文或附件，也不向開發者傳送資料。Google Drive 同步僅在另行授權後傳送加密設定。"
  ],
  "ko": [
    "Chrome에서 자동으로 실행하기",
    "Chrome 메뉴에서 확장 프로그램 관리로 이동하여 Project Dock의 세부정보를 엽니다.",
    "사이트 액세스를 확인하세요. 클릭할 때만 실행하도록 되어 있다면 특정 사이트에서 https://chatgpt.com 을 허용하세요. 이미 허용한 경우 변경할 필요가 없습니다.",
    "ChatGPT 탭을 새로고침하세요. 이제 매번 아이콘을 누르지 않아도 됩니다.",
    "사이트 권한 및 개인정보",
    "이 권한을 허용하면 chatgpt.com을 방문할 때마다 확장 기능이 페이지 내용을 읽고 변경할 수 있습니다. 다른 사이트에 대한 권한은 부여되지 않습니다. 같은 메뉴에서 클릭할 때만 허용하도록 되돌릴 수 있습니다.",
    "사이드바 정리에 항목 이름과 링크를 사용합니다. 채팅 본문이나 첨부 파일은 수집하지 않으며 개발자에게 데이터를 전송하지 않습니다. Google Drive 동기화는 별도로 허용한 경우에만 암호화된 설정을 전송합니다."
  ]
};
  const panel = document.createElement('section');
  document.querySelector('header').after(panel);
  const root = document.documentElement;
  function render() {
    const ui = root.lang || chrome.i18n.getUILanguage();
    const lang = /^zh/i.test(ui) ? (/tw|hk|mo|hant/i.test(ui) ? 'zh-TW' : 'zh-CN') : ui.split('-')[0];
    const [title, first, second, last, privacy, scope, usage] = messages[lang] || messages.en;
    function el(tag, text) {
      const node = document.createElement(tag);
      node.textContent = text;
      return node;
    }
    const steps = document.createElement('ol');
    steps.append(el('li', first), el('li', second), el('li', last));
    const box = document.createElement('div');
    box.style.cssText = 'background:rgba(126,107,235,.10);border-left:4px solid #8975ec;padding:14px 18px;border-radius:8px;font-size:.94em';
    box.append(el('strong', privacy), el('p', scope), el('p', usage));
    panel.replaceChildren(el('h2', title), steps, box);
  }
  render();
  new MutationObserver(render).observe(root, {attributes:true,attributeFilter:['lang']});
})();
