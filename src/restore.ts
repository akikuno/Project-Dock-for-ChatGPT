import { tr, language, localizePage } from "./i18n";
import { local, request } from "./local";
import {
  derive,
  salt,
  seal,
  unseal,
  keyStore,
  openSync,
  oldKeys,
  envelope,
} from "./vault";
import { Snapshot, renew } from "./history";
import { load, check, migrate, State } from "./data";
function setupOpen() {
  const pick = document.querySelector<HTMLInputElement>("input[type=file]")!;
  const message = document.getElementById("msg")!;
  const preview = document.getElementById("preview")!;
  const apply = document.querySelector<HTMLButtonElement>("#apply")!;
  let pending: State | undefined;
  function show(id: string, s: State) {
    const box = document.getElementById(id)!;
    box.textContent =
      tr("フォルダー ") +
      s.folders.length +
      tr("件　所属プロジェクト ") +
      Object.keys(s.locations).length +
      tr("件　スター ") +
      s.stars.length +
      tr("件　ピン ") +
      Object.values(s.pins).flat().length +
      tr("件");
    if (s.folders.length) {
      const p = document.createElement("p");
      p.textContent = s.folders
        .map((f) => [f.emoji, f.name].filter(Boolean).join(" "))
        .join(" ／ ");
      box.append(p);
    }
  }
  function reset() {
    pending = undefined;
    preview.hidden = true;
    pick.value = "";
    message.textContent = "";
  }
  document.getElementById("cancel")!.onclick = reset;
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !pick.disabled) reset();
  });
  load()
    .then((s) => show("now", s))
    .catch(() => (message.textContent = tr("現在の設定を読み込めません。")));
  pick.onchange = async () => {
    const f = pick.files?.[0];
    reset();
    if (!f) return;
    pick.disabled = true;
    try {
      if (f.size > 16000000) throw Error();
      const rawFile = JSON.parse(await f.text());
      const pw = field("unlock").value;
      field("unlock").value = "";
      const raw =
        rawFile?.format !== undefined
          ? await unseal(rawFile, await derive(pw, rawFile.salt), "backup")
          : rawFile;
      pending = Array.isArray(raw) ? migrate(raw) : check(raw);
      show("summary", pending);
      preview.hidden = false;
    } catch {
      message.textContent = tr(
        "ファイルを読み込めませんでした。パスフレーズまたはファイルを確認してください。設定は変更していません。",
      );
    } finally {
      pick.disabled = false;
    }
  };
  apply.onclick = async () => {
    if (!pending || apply.disabled) return;
    const native3 = pending;
    apply.disabled = pick.disabled = true;
    preview.hidden = true;
    try {
      const prev = await load();
      renew(native3, prev);

      await local.set({ native3, previousImport: prev });
      show("now", native3);
      reset();
      message.textContent = tr(
        "復元しました。このタブを閉じ、ChatGPTを再読み込みしてください。",
      );
    } catch {
      message.textContent = tr(
        "復元に失敗しました。元のJSONを保管してください。",
      );
    } finally {
      apply.disabled = pick.disabled = false;
    }
  };

  const historyMenu = document.querySelector<HTMLSelectElement>("#history")!;
  local.get("history").then(({ history = [] }) => {
    const records = history as Snapshot[];
    for (const [i, r] of records.entries())
      historyMenu.add(
        new Option(
          new Date(r.at).toLocaleString(language) +
            tr("　フォルダー ") +
            r.value.folders.length +
            tr("件"),
          String(i),
        ),
      );
    historyMenu.onchange = () => {
      reset();
      if (historyMenu.value === "") return;
      pending = check(
        structuredClone(records[Number(historyMenu.value)].value),
      );
      historyMenu.value = "";
      show("summary", pending);
      preview.hidden = false;
    };
  });
  function field(id: string) {
    return document.getElementById(id) as HTMLInputElement;
  }
  const info = document.getElementById("security")!;
  function password() {
    const pw = field("pw").value;
    if (Array.from(pw.trim()).length < 4 || pw !== field("repeat").value)
      throw Error("password");
    field("pw").value = field("repeat").value = "";
    return pw;
  }
  function bind(id: string, fn: () => Promise<string>) {
    const button = field(id);
    button.onclick = async () => {
      button.disabled = true;
      const target = id === "convert" ? message : info;
      target.textContent = tr("処理中…");
      try {
        target.textContent = await fn();
      } catch (e) {
        target.textContent =
          e instanceof Error && e.message === "password"
            ? tr(
                "上の暗号化設定に4文字以上の同じパスフレーズを2回入力してください。",
              )
            : tr(
                "処理できませんでした。パスフレーズと同期状態を確認してください。",
              );
      } finally {
        button.disabled = false;
      }
    };
  }
  async function download(value: State) {
    const key = await derive(password(), salt());
    const box = await seal(value, key, "backup");
    check(await unseal(box, key, "backup"));
    const a = document.createElement("a");
    a.download = "project-dock-encrypted.json";
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(box)], { type: "application/json" }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 20000);
    return tr(
      "暗号化JSONの保存を開始しました。元のファイルは変更していません。",
    );
  }
  bind("export", async () => download(await load()));
  bind("convert", async () => download(check(pending!)));
  for (const mode of ["enable", "join"])
    bind(mode, async () => {
      const pw = password();
      const raw = await chrome.storage.sync.get(null);
      const box = envelope(raw);
      if (!box && mode === "join")
        return tr(
          "まだ同期データが届いていません。Chromeの同期設定を確認し、後で接続してください。",
        );
      if (box && mode === "enable")
        return tr(
          "暗号化データがあります。「既存の同期に接続」を選んでください。",
        );
      const key = await derive(pw, box?.salt ?? salt());
      await openSync(raw, key);
      if (mode === "enable" && (await keyStore()))
        return tr("このPCには鍵があります。同期を確認してください。");
      await keyStore(key);
      const result = await chrome.runtime.sendMessage("syncFolders");
      return typeof result === "number" && result >= 0
        ? tr(
            "暗号化同期を有効にしました。他のPCでも同じパスフレーズを設定してください。",
          )
        : tr(
            "鍵を保存しましたが同期は未完了です。拡張アイコンで再確認してください。",
          );
    });
  bind("stop", async () => {
    await keyStore(null);
    return tr("このPCの同期鍵を削除しました。同期済みのデータは残ります。");
  });
  bind("cleanup", async () => {
    if (!field("consent").checked) return tr("削除前の確認が必要です。");
    const key = await keyStore(),
      raw = await chrome.storage.sync.get(null);
    if (!key || !raw.v110) throw Error();
    await openSync(raw, key);
    const ids = oldKeys(raw);
    if (ids.length) await chrome.storage.sync.remove(ids);
    field("consent").checked = false;
    return tr("旧版用データを{n}件削除しました。").replace(
      "{n}",
      String(ids.length),
    );
  });
}
const node = (id: string) => document.getElementById(id)!;
async function modeUI() {
  const auto = await request("automatic");
  node("modeText").textContent = auto
    ? tr("自動解除が有効です。次回からも入力なしで使えます。")
    : tr("起動時ロックが有効です。次回の起動時にパスフレーズを入力します。");
  node("modeLabel").textContent = auto
    ? tr("起動時にロックする")
    : tr("次回から自動で解除する");
  node("modePrompt").textContent = auto
    ? tr("新しいPC用パスフレーズ（4文字以上、忘れると復号できません）")
    : tr("現在のPC用パスフレーズ");
  node("twice").hidden = !auto;
  const details = node("change") as HTMLDetailsElement,
    btn = node("switchMode") as HTMLButtonElement;
  details.open = false;
  details.hidden = false;
  btn.textContent = auto
    ? tr("次の起動からロックする")
    : tr("自動解除に切り替える");
  btn.onclick = async () => {
    const a = node("localPass") as HTMLInputElement,
      b = node("localRepeat") as HTMLInputElement;
    if (
      Array.from(a.value.trim()).length < 4 ||
      (auto && a.value !== b.value)
    ) {
      node("modeResult").textContent = tr(
        "4文字以上で入力し、確認欄がある場合は同じ値を入力してください。",
      );
      return;
    }
    btn.disabled = true;
    const work = request(auto ? "protect" : "auto", a.value);
    a.value = b.value = "";
    try {
      await work;
      await modeUI();
      node("modeResult").textContent = tr("起動設定を変更しました。");
    } catch {
      node("modeResult").textContent = tr(
        "変更を確認できません。画面を再読み込みし、現在の設定とパスフレーズを確認してください。",
      );
    } finally {
      btn.disabled = false;
    }
  };
}
function showSettings() {
  node("gate").hidden = true;
  node("ready").hidden = false;
  setupOpen();
  void modeUI().catch(() => {
    node("modeText").textContent = tr(
      "設定を確認できません。再読み込みしてください。",
    );
  });
  if (location.hash === "#protect") node("protect").scrollIntoView();
}
void localizePage().then(() => {
  request("status")
    .catch(() => "error")
    .then((mode) => {
      if (mode === "open") return showSettings();
      if (mode !== "locked") {
        node("heading").textContent = tr(
          "保存データを確認できません。初期化を中止しました。",
        );
        return;
      }
      node("heading").textContent = tr("Project Dockのロックを解除");
      node("hint").textContent = tr(
        "以前に設定したPC用パスフレーズを入力してください。解除後に「このPCの起動設定」で自動解除を選べます。",
      );
      node("fields").hidden = false;
      const a = node("phrase") as HTMLInputElement,
        btn = node("startVault") as HTMLButtonElement;
      btn.textContent = tr("ロックを解除");
      btn.onclick = async () => {
        if (btn.disabled) return;
        btn.disabled = true;
        node("warning").textContent = tr("確認しています…");
        const result = request("unlock", a.value);
        a.value = "";
        try {
          await result;
        } catch {
          node("warning").textContent = tr(
            "解除できません。パスフレーズまたは保存データを確認してください。",
          );
          btn.disabled = false;
          return;
        }
        node("unlocked").textContent = tr(
          "ロックを解除しました。反映されない場合はChatGPTのタブを再読み込みしてください。",
        );
        showSettings();
      };
      a.onkeydown = (e) => {
        if (e.key === "Enter" && !e.isComposing) btn.click();
      };
      a.focus();
    });
});
