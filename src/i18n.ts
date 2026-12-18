import messages from "./messages";
const choices = ["ja", "en", "zh-CN", "zh-TW", "ko"];
export let language = "ja";
let preference = "auto";
export function tr(text: string) {
  const i = choices.indexOf(language);
  return i > 0 ? (messages[text]?.[i - 1] ?? text) : text;
}
export async function initLanguage() {
  const ui = chrome.i18n?.getUILanguage?.() ?? "ja";
  const fallback = /^zh[-_](tw|hk|mo|hant)/i.test(ui)
    ? "zh-TW"
    : /^zh/i.test(ui)
      ? "zh-CN"
      : /^ko/i.test(ui)
        ? "ko"
        : /^ja/i.test(ui)
          ? "ja"
          : "en";
  try {
    const value = (await chrome.storage.local.get("pdLanguage")).pdLanguage;
    preference =
      typeof value === "string" && choices.includes(value) ? value : "auto";
  } catch {
    preference = "auto";
  }
  language = preference === "auto" ? fallback : preference;
}
// Run once before binding any settings or user-provided content, on extension pages only.
export async function localizePage() {
  await initLanguage();
  document.documentElement.lang = language;
  const walker = document.createTreeWalker(
    document.documentElement,
    NodeFilter.SHOW_TEXT,
  );
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const value = n.nodeValue?.trim();
    if (value && Object.hasOwn(messages, value)) n.nodeValue = tr(value);
  }
  const backup = document.querySelector("input[type=file]");
  if (backup) backup.ariaLabel = tr("バックアップ");
  const select = document.querySelector<HTMLSelectElement>("#locale");
  if (select) {
    select.value = preference;
    if (location.hash === "#changed")
      document.getElementById("changed")!.hidden = false;
    select.onchange = async () => {
      select.disabled = true;
      try {
        await chrome.storage.local.set({ pdLanguage: select.value });
        location.hash = "changed";
        location.reload();
      } catch {
        select.value = preference;
        select.disabled = false;
        alert(tr("設定を保存できませんでした。タブを再読み込みしてください。"));
      }
    };
  }
}
