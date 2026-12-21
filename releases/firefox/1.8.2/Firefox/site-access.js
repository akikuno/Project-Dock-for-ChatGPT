// Only extension-owned pages. Never request permission without a user gesture.
(() => {
  const access = { origins: ["https://chatgpt.com/*"] };
  const copy = {
    en: ["Allow Project Dock to run on chatgpt.com", "To start automatically, open Firefox’s Extensions menu on ChatGPT and allow Project Dock to always run on chatgpt.com. Reload the ChatGPT tab.", "Reload your ChatGPT tab to start Project Dock."],
    ja: ["chatgpt.com での実行を許可", "自動起動には、ChatGPT で Firefox の拡張機能メニューを開き、Project Dock を chatgpt.com で常に許可してから、タブを再読み込みしてください。", "ChatGPT のタブを再読み込みすると Project Dock が起動します。"],
    "zh-CN": ["允许在 chatgpt.com 上运行", "在 ChatGPT 页面打开 Firefox 扩展菜单，允许 Project Dock 始终在 chatgpt.com 上运行，然后刷新页面。", "刷新 ChatGPT 标签页即可启动 Project Dock。"],
    "zh-TW": ["允許在 chatgpt.com 執行", "在 ChatGPT 頁面開啟 Firefox 擴充套件選單，允許 Project Dock 一律在 chatgpt.com 執行，然後重新載入頁面。", "重新載入 ChatGPT 分頁即可啟動 Project Dock。"],
    ko: ["chatgpt.com에서 실행 허용", "ChatGPT에서 Firefox 확장 기능 메뉴를 열고 Project Dock을 chatgpt.com에서 항상 허용한 다음 탭을 새로고침하세요.", "ChatGPT 탭을 새로고침하면 Project Dock이 시작됩니다."]
  };
  const panel = document.createElement("div");
  const info = document.createElement("p");
  const button = document.createElement("button");
  panel.append(info, button);
  info.setAttribute("role","status");
  button.type = "button";
  let shown = false;
  async function check() {
    const granted = await browser.permissions.contains(access).catch(() => false);
    if (granted && !shown) return;
    const lang = (await browser.storage.local.get("pdLanguage")).pdLanguage;
    const ui = browser.i18n.getUILanguage();
    const locale = /^zh/i.test(ui) ? (/tw|hk|mo|hant/i.test(ui) ? "zh-TW" : "zh-CN") : ui.split("-")[0];
    const labels = copy[lang] || copy[locale] || copy.en;
    info.textContent = labels[granted ? 2 : 1];
    button.textContent = labels[0];
    button.hidden = granted;
    if (!panel.isConnected) document.querySelector("header")?.after(panel);
    shown = true;
  }
  button.onclick = async () => {
    await browser.permissions.request(access).catch(() => false);
    await check();
  };
  browser.permissions.onAdded.addListener(check);
  browser.permissions.onRemoved.addListener(check);
  void check();
})();
