// A native Firefox prompt can cover the toolbar popup. Request access only
// after an explicit second action in a full-size extension page.
(() => {
  const ui = browser.i18n.getUILanguage();
  const locale = /^zh/i.test(ui) ? (/tw|hk|mo|hant/i.test(ui) ? "zh-TW" : "zh-CN") : ui.split("-")[0];
  const labels = {
    en: ["Site permissions", "Open site permissions in a new tab"],
    ja: ["サイトの権限", "新しいタブでサイトの権限を設定"],
    "zh-CN": ["网站权限", "在新标签页中设置网站权限"],
    "zh-TW": ["網站權限", "在新分頁設定網站權限"],
    ko: ["사이트 권한", "새 탭에서 사이트 권한 설정"]
  };
  const page = location.pathname === "/permissions.html";
  const el = document.querySelector(page ? "h1" : "#pd-site-settings");
  function render(lang) {
    const [title, link] = labels[lang] || labels[locale] || labels.en;
    el.textContent = page ? title : link + " ↗";
    if (page) document.title = title + " · Project Dock";
  }
  render(locale);
  browser.storage.local.get("pdLanguage").then(x => render(x.pdLanguage)).catch(() => {});
  if (!page) el.onclick = async () => {
    el.disabled = true;
    try {
      await browser.tabs.create({url: browser.runtime.getURL("permissions.html"), active: true});
      window.close();
    } finally { el.disabled = false; }
  };
})();
