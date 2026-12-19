import { tr, localizePage } from "./i18n";
import { local, request } from "./local";
import { load } from "./data";
function setupOpen() {
  chrome.tabs
    .query({ active: true, currentWindow: true })
    .then(async ([tab]) => {
      if (!tab?.id) return;
      try {
        const s = await chrome.tabs.sendMessage(tab.id, "status");
        document.querySelector("#status")!.textContent =
          s.projects || s.chats
            ? tr("検出したプロジェクト ") +
              s.projects +
              tr("件、対象チャット ") +
              s.chats +
              tr("件")
            : tr(
                "対象が見つかりません。サイドバーでプロジェクトを展開し、再読み込みしてください。",
              );
      } catch {
        document.querySelector("#status")!.textContent = tr(
          "ChatGPTのタブを開いて再読み込みしてください。",
        );
      }
    });

  document.getElementById("export")!.onclick = async () => {
    void chrome.tabs.create({
      url: chrome.runtime.getURL("restore.html#protect"),
    });
  };
  document.getElementById("import")!.onclick = () => {
    void chrome.tabs.create({ url: chrome.runtime.getURL("restore.html#backup") });
  };
  async function status() {
    const el = document.querySelector("#cloud")!;
    const refresh = document.getElementById("refresh") as HTMLButtonElement;
    refresh.disabled = true;
    el.textContent = tr("同期を確認中…");
    try {
      const count = await chrome.runtime.sendMessage("syncFolders");
      el.textContent =
        count === -2
          ? tr(
              "このPCだけで利用中です。別のPCでも使う場合は「同期設定」を開いてください。",
            )
          : typeof count === "number" && count >= 0
            ? tr("このPCの同期確認に成功しました。") + " " +
              new Intl.DateTimeFormat(document.documentElement.lang, {hour:"2-digit", minute:"2-digit"}).format(new Date()) +
              " · " + tr("{n}フォルダー").replace("{n}", String(count)) + "\n" +
              tr("他のPCへの反映は、そのPCで確認してください。")
            : tr("同期できませんでした。端末の設定は保持しています。");
    } catch {
      el.textContent = tr("同期状況を取得できませんでした。");
    } finally { refresh.disabled = false; }
  }
  document.getElementById("refresh")!.onclick = status;
  status();
  const info = document.getElementById("info")!;
  async function send(msg: string) {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!tab?.id) throw Error();
    return chrome.tabs.sendMessage(tab.id, msg);
  }
  async function setup() {
    const s = await local.get(["syncPins", "pdPrefs"]);
    const prefs = (s.pdPrefs || {}) as Record<string, boolean>;
    for (const key of ["compact", "auto", "trackVisits", "syncPins"]) {
      const input = document.getElementById(key) as HTMLInputElement;
      input.checked = key === "syncPins" ? s.syncPins === true : !!prefs[key];
      input.onchange = async (e) => {
        if (!e.isTrusted) return;
        input.disabled = true;
        try {
        if (key === "syncPins") {
          await local.set({ syncPins: input.checked });
          await status();
        } else {
          await request("setPref", { key, value: input.checked });
          prefs[key] = input.checked;
        }
        } catch {
          input.checked = !input.checked;
          info.textContent = tr("設定を保存できませんでした");
        } finally { input.disabled = false; }
      };
    }
  }
  setup();
  const clear = document.getElementById("clearVisits") as HTMLButtonElement;
  clear.onclick = async e => {
    if (!e.isTrusted) return;
    clear.disabled = true;
    try {
      await request("clearVisits");
      document.getElementById("visitStatus")!.textContent = tr("利用履歴を削除しました");
    } catch {
      document.getElementById("visitStatus")!.textContent = tr("利用履歴を削除できませんでした");
    } finally { clear.disabled = false; }
  };
  for (const key of ["undo", "search"]) {
    document.getElementById(key)!.onclick = async () => {
      try {
        const ok = await send(key);
        if (ok) window.close();
        else info.textContent = tr("このタブで元に戻せる変更はありません。");
      } catch {
        info.textContent = tr("ChatGPTを再読み込みしてから操作してください。");
      }
    };
  }
  const diagButton = document.getElementById("diag")!;
  function caption() {
    diagButton.textContent = tr("診断結果を保存（JSON）");
  }
  send("hasReport")
    .then((has) => {
      if (has) caption();
    })
    .catch(() => {});
  diagButton.onclick = async () => {
    try {
      const has = await send("hasReport");
      const report = await send(has ? "report" : "diagnostics");
      if (!has) {
        caption();
        info.textContent = tr(
          "診断中です。30秒以内に症状を再現し、タブを再読み込みせず結果を保存してください。",
        );
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(report, null, 2)], {
          type: "application/json",
        }),
      );
      a.download = "project-dock-diagnostic.json";
      a.click();
      info.textContent = tr(
        "診断結果を保存しました。再計測するにはChatGPTを再読み込みしてください。",
      );
    } catch {
      info.textContent = tr("ChatGPTのタブを開いてください。");
    }
  };
}
void localizePage().then(() => {
  document.getElementById("openVault")!.onclick = () =>
    void chrome.tabs.create({ url: chrome.runtime.getURL("restore.html") });
  request("status")
    .catch(() => "error")
    .then((status) => {
      if (status === "open") {
        document.getElementById("ready")!.hidden = false;
        setupOpen();
        return;
      }
      document.getElementById("locked")!.hidden = false;
      if (status === "error")
        document.getElementById("notice")!.textContent = tr(
          "保存状態を確認できません。拡張を削除せず、再読み込みしてください。",
        );
    });
});
