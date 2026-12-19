import { appearanceAllowed, renderAppearance } from "./appearance";
import { resolveIdentities, noteLayoutIntent, hasLegacy } from "./identity";
import { tr, initLanguage } from "./i18n";
import { local, request } from "./local";
import { matchPins } from "./pinMatch";
import { search, resetView, view, prefs, shortcuts, resetVisits } from "./tools";
import { diag, diagnostics } from "./diagnose";
import { listenForProjects } from "./projectDrag";
import {
  renderFolders,
  assign,
  resetFolders,
  moveDialog,
  convertLegacy,
  folderIcon,
} from "./folders";
import { syncPositions } from "./position";
import { load, State, Entry, chatId, project, check } from "./data";
import { findRows, Row, branch, common, all, rootSelector } from "./discover";
// Comparison data must stay inside the isolated content script.
const signatures = new WeakMap<Element, string>();
let state: State,
  rows: Row[] = [],
  nativeRows: Row[] = [],
  frame = 0,
  menuRow: Row | undefined,
  menuTime = 0;

const star = "M12 2l3 6.5 7 1-5 5 1.2 7-6.2-3.4-6.2 3.4 1.2-7-5-5 7-1z";
const grip = folderIcon;
const stop = (e: Event) => e.stopPropagation();
function button(
  title: string,
  fn: () => void,
  path?: string,
  pressed?: boolean,
) {
  const b = document.createElement("button");
  b.title = title;
  b.type = "button";
  b.setAttribute("aria-label", title);
  if (pressed !== undefined) b.setAttribute("aria-pressed", String(pressed));
  if (path) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    const shape = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "path",
    );
    for (const [name, value] of Object.entries({
      d: path,
      stroke: "currentColor",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "stroke-width": "1.7",
      fill: "inherit",
    }))
      shape.setAttribute(name, value);
    svg.setAttribute("fill", "none");
    svg.append(shape);
    b.append(svg);
  } else b.textContent = title;
  b.onpointerdown = b.onmousedown = b.onkeydown = b.onkeyup = stop;
  b.onclick = (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (e.isTrusted) fn();
  };
  return b;
}
let snapshot: State;
const past: State[] = [];
const stable = (v: unknown) => JSON.stringify(v, (_, item) =>
  item && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(k => [k, item[k]])) : item);
function organization(v: State) {
  // Opening or closing a folder is navigation, not a reason to interrupt the user.
  const { folded, orderTime, starsTime, pinsTime, ...rest } = v;
  return stable({...rest, folders: v.folders.map(({closed, ...f}) => f)});
}
let noticeTimer = 0, saveSequence = 0, undoBusy = false, pendingUndo = "", saveEpoch = 0;
let saveQueue: Promise<void> = Promise.resolve();
let pendingSaves = 0;
function undoSignature(v: State) {
  const {orderTime, starsTime, pinsTime, ...rest} = v;
  return stable(rest);
}
function dismissNotice() {
  clearTimeout(noticeTimer);
  document.querySelector("pd-undo-toast")?.remove();
}
function notice(text: string, action = false) {
  dismissNotice();
  const el = document.createElement("pd-undo-toast");
  const message = document.createElement("span");
  message.setAttribute("role", "status");
  message.textContent = text;
  el.append(message);
  if (action) {
    const b = button(tr("元に戻す"), () => { undo(); });
    b.className = "pd-undo-action";
    el.append(b);
  }
  document.body.append(el);
  noticeTimer = window.setTimeout(dismissNotice, 6000);
}
function undo() {
  if (undoBusy || !past.length) return false;
  const previous = past.pop()!;
  const expected = structuredClone(state);
  undoBusy = true;
  pendingUndo = undoSignature(previous);
  saveSequence++;
  dismissNotice();
  // Never restore a stale whole-state snapshot over another tab/device.
  void saveQueue.then(() => request("undoState", {expected, previous})).then(ok => {
    if (!ok) {
      pendingUndo = "";
      past.length = 0;
      notice(tr("設定が更新されたため、元に戻せませんでした"));
    }
  }).catch(() => {
    pendingUndo = "";
    past.length = 0;
    notice(tr("変更を元に戻せませんでした"));
  }).finally(() => { undoBusy = false; });
  return true;
}
function save(record = true) {
  const seq = ++saveSequence;
  pendingUndo = "";
  dismissNotice();
  const edited = record && snapshot && organization(snapshot) !== organization(state);
  if (snapshot && stable(snapshot) === stable(state)) { schedule(); return; }
  const previous = structuredClone(snapshot);
  if (record && snapshot) {
    past.push(snapshot);
    if (past.length > 30) past.shift();
  } else if (!record) past.length = 0;
  snapshot = structuredClone(state);
  const saved = stable(snapshot);
  schedule();
  const next = structuredClone(snapshot), epoch = saveEpoch;
  pendingSaves++;
  saveQueue = saveQueue.then(async () => {
    if (epoch !== saveEpoch) return;
    const ok = await request("saveState", {expected: previous, next});
    if (!ok) throw Error("Stale state");
    if (edited && seq === saveSequence && !undoBusy && past.length && saved === stable(state))
      notice(tr("整理を更新しました"), true);
  }).catch(async () => {
    saveEpoch++;
    past.length = 0;
    dismissNotice();
    const latest = await load().catch(() => null);
    if (latest) {
      state = latest; snapshot = structuredClone(latest); schedule();
      notice(tr("設定が更新されました。開き直してください。"));
    } else alert(tr("設定を保存できませんでした。タブを再読み込みしてください。"));
  }).finally(() => { pendingSaves--; });
}
// Legacy records may contain a chat URL explicitly belonging to another project.
function pinBelongs(key: string, x: Entry) {
  try {
    const url = new URL(x.url);
    const match = url.pathname.match(/^\/(?:g\/(g-p-[\w-]+)\/)?c\/[\w-]+\/?$/);
    return url.origin === "https://chatgpt.com" && !url.username && !url.password &&
      !!match && (!match[1] || key === "p:" + match[1]);
  } catch { return false; }
}
function safePins(key: string) {
  return (state.pins[key] || []).filter(x => pinBelongs(key, x));
}
function pinned(key: string, entry: Entry) {
  return (
    safePins(key).some((x) => chatId(x.url) === chatId(entry.url)) || false
  );
}
function toggle(key: string, entry: Entry) {
  if (!pinBelongs(key, entry)) return;
  state.pinsTime = Math.max(Date.now(), (state.pinsTime || 0) + 1);
  const list = (state.pins[key] ??= []);
  if (pinned(key, entry))
    state.pins[key] = list.filter((i) => !pinBelongs(key, i) || chatId(i.url) !== chatId(entry.url));
  else list.unshift(entry);
  save();
}
function live(r: Row) {
  return r.el.isConnected && resolveIdentities(findRows()).some(x =>
    x.el === r.el && x.key === r.key && !x.layoutOnly && !!x.entry === !!r.entry &&
    (!r.entry || x.entry?.url === r.entry.url));
}
// A remembered visual slot may survive a replacement of the native row, but
// only on the already known project's route; the row remains unverified.
for (const type of ["pointerdown","keydown"] as const) window.addEventListener(type,e=>{
  if (!e.isTrusted || !(e.target instanceof Element) ||
      e.target.closest("pd-control,pd-folder,pd-create,dialog,[aria-haspopup]") ||
      (e instanceof KeyboardEvent && !["Enter"," "].includes(e.key)) ||
      (e instanceof PointerEvent && (e.button!==0 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey))) return;
  noteLayoutIntent(rows.find(r=>!r.entry && r.el.contains(e.target as Node)),rows);
},true);
window.addEventListener("popstate",()=>noteLayoutIntent());
function like(r: Row) {
  if (!live(r)) return;
  if (r.entry) toggle(r.key, r.entry);
  else {
    if (state.stars.includes(r.key))
      state.stars = state.stars.filter((k) => k !== r.key);
    else state.stars.unshift(r.key);
    state.starsTime = Math.max(Date.now(), (state.starsTime || 0) + 1);
    save();
  }
}
const rank = (k: string) =>
  state.stars.includes(k)
    ? -100000 + state.stars.indexOf(k)
    : state.order.includes(k)
      ? state.order.indexOf(k)
      : 100000;
function move(key: string, target: string, after: boolean) {
  if (!key || key === target) return;
  const favorite = state.stars.includes(key);
  const folder = state.locations[target] || "";
  const list = favorite
    ? state.stars
    : Array.from(
        new Set([
          ...state.order,
          ...rows.filter((r) => !r.entry && !r.layoutOnly).map((r) => r.key),
        ]),
      );
  const rest = list.filter((k) => k !== key);
  let index = rest.indexOf(target) + Number(after);
  if (favorite !== state.stars.includes(target)) {
    // Dropping across the boundary goes to the closest legal position.
    const group = rest.filter(
      (k) =>
        (state.locations[k] || "") === folder &&
        state.stars.includes(k) === favorite,
    );
    index = group.length
      ? favorite
        ? rest.indexOf(group[group.length - 1]) + 1
        : rest.indexOf(group[0])
      : rest.length;
  }
  rest.splice(index, 0, key);
  const listKey = favorite ? "stars" : "order";
  const stamp = favorite ? "starsTime" : "orderTime";
  if (JSON.stringify(state[listKey]) !== JSON.stringify(rest)) {
    state[listKey] = rest;
    state[stamp] = Math.max(Date.now(), (state[stamp] || 0) + 1);
  }
  if ((state.locations[key] || "") !== folder) assign(state, key, folder);
  save();
}
function roundPin(on: boolean, activate: () => void) {
  const title = on
    ? tr("プロジェクト内の固定を解除")
    : tr("このプロジェクト内だけで上部に固定");
  const b = button(title, activate, "M12 13v9", on);
  b.dataset.pdFix = on ? "fixed" : "available";
  const svg = b.querySelector("svg")!;
  svg.setAttribute("aria-hidden", "true");
  const head = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  head.setAttribute("cx", "12");
  head.setAttribute("cy", "7.5");
  head.setAttribute("r", "5.5");
  head.setAttribute("stroke", "currentColor");
  head.setAttribute("stroke-width", "2");
  head.setAttribute("fill", on ? "currentColor" : "none");
  svg.append(head);
  return b;
}
function organize(r: Row) {
  const current = rows.find(x => x.el === r.el && x.key === r.key && !x.entry);
  if (!current || !live(current)) return;
  const opening = state;
  moveDialog(current, state, save, appearanceAllowed(current, rows, state),
    () => state === opening && live(current),
    !!current.nameKey && nativeRows.filter(x => !x.entry && x.nameKey === current.nameKey).length === 1 && hasLegacy(state, current.nameKey, current.key));
}
function control(r: Row) {
  const { el, entry, key } = r;
  if (r.layoutOnly) { el.querySelector(":scope>pd-control")?.remove(); delete el.dataset.pdRow; return; }
  const on = entry ? pinned(key, entry) : state.stars.includes(key);
  const signature = JSON.stringify([key, entry, on, state.locations[key]]);
  const old = el.querySelector<HTMLElement>(":scope>pd-control");
  if (old && signatures.get(old) === signature) return;
  old?.remove();
  const box = document.createElement("pd-control");
  signatures.set(box, signature);
  const b = entry
    ? roundPin(on, () => like(r))
    : button(
        on ? tr("スターを外す") : tr("スターを付ける"),
        () => like(r),
        star,
        on,
      );
  if (!entry) {
    b.dataset.pdStar = "";
    const edit = () => organize(r);
    b.oncontextmenu = (e) => {
      e.preventDefault();
      stop(e);
      if (e.isTrusted) edit();
    };
    const h = button(tr("プロジェクトの整理"), edit, grip);
    h.dataset.pdDrag = "";
    h.dataset.pdMove = "";
    h.onkeydown = (e) => {
      stop(e);
      if (!e.isTrusted || !live(r) || !["ArrowUp", "ArrowDown"].includes(e.key)) return;
      e.preventDefault();
      const heads = rows
        .filter(
          (x) =>
            !x.entry && !x.layoutOnly &&
            x.section === r.section &&
            x.el.getClientRects().length > 0 &&
            state.locations[x.key] === state.locations[key] &&
            state.stars.includes(x.key) === state.stars.includes(key),
        )
        .sort(
          (a, b) =>
            a.el.getBoundingClientRect().top - b.el.getBoundingClientRect().top,
        );
      const idx = heads.findIndex((x) => x.el === el),
        down = e.key === "ArrowDown";
      const t = heads[idx + (down ? 1 : -1)];
      if (t) move(key, t.key, down);
    };
    box.append(h);
  }
  box.append(b);
  el.dataset.pdRow = "";
  el.append(box);
}
// A closed title-only row can be dragged to a folder. We expand it only after
// a deliberate drop and wait for independent, native identity evidence. Never
// infer identity from the route, title, or a historical association alone.
let pendingDrop = 0;
window.addEventListener("pointerdown", e => { if (e.isTrusted) pendingDrop++; }, true);
window.addEventListener("keydown", e => { if (e.isTrusted) pendingDrop++; }, true);
window.addEventListener("blur", () => pendingDrop++);
function verifyClosedDrop(source: Row, folder: string, activation: HTMLElement) {
  const epoch = ++pendingDrop, seq = saveSequence, initialPath = location.pathname;
  const initialRows = resolveIdentities(findRows());
  const initial = initialRows.find(r => !r.entry && r.el === source.el && r.nameKey === source.nameKey);
  if (!initial || !source.el.isConnected || (folder && !state.folders.some(f=>f.id===folder))) return;
  const conflicting = new Set(initialRows.filter(r=>!r.entry && !r.layoutOnly && r.el!==source.el &&
    (r.section===source.section || r.nameKey!==source.nameKey)).map(r=>r.key));
  const cutoff = performance.now() + 3500;
  let witness:{key:string;el:HTMLElement;at:number}|undefined;
  function finish() {
    if (epoch !== pendingDrop || document.hidden) return;
    if (seq !== saveSequence || (folder && !state.folders.some(f=>f.id===folder))) {
      notice(tr("設定が更新されました。開き直してください。")); return;
    }
    const found=resolveIdentities(findRows()).filter(r=>!r.entry && !r.layoutOnly &&
        r.key.startsWith("p:") && !conflicting.has(r.key) && r.nameKey===source.nameKey &&
        r.section===source.section && (!source.key.startsWith("p:") || source.key===r.key));
    const current=found.length===1 && (found[0].el===source.el ||
      (source.key.startsWith("p:") && found[0].key===source.key) ||
      (!source.el.isConnected && source.nativeParent?.isConnected &&
        found[0].el.parentElement===source.nativeParent)) ? found[0] : undefined;
    const route = project(location.pathname) ||
      (location.pathname.match(/^\/g\/(g-p-[\w-]+)\/c\/[\w-]+\/?$/)?.[1] ? "p:"+location.pathname.split("/")[2] : "");
    if (current && (location.pathname===initialPath || !route || route===current.key)) {
      if (!witness || witness.el!==current.el || witness.key!==current.key) witness={key:current.key,el:current.el,at:performance.now()};
      else if (performance.now()-witness.at >= 300) {
        pendingDrop++;
        assign(state,current.key,folder);
        save();
        return;
      }
    } else witness=undefined;
    if (performance.now() < cutoff) window.setTimeout(finish,70);
    else notice(tr("プロジェクトIDを確認できませんでした。開いてから再度移動してください。"));
  }
  if (initial.layoutOnly && initial.el.ariaExpanded !== "true") {
    // Trigger the source row's original navigation, not a guessed URL.
    (initial.el.contains(activation) && activation.isConnected ? activation : initial.el).click();
  }
  window.setTimeout(finish,0);
}
listenForProjects(
  () => rows,
  (key, target) => {
    const favorite = state.stars.includes(key);
    if (favorite === state.stars.includes(target.key)) return;
    const group = rows
      .filter(
        (r) =>
          !r.entry && !r.layoutOnly &&
          r.section === target.section &&
          r.el.getClientRects().length > 0 &&
          state.locations[r.key] === state.locations[target.key] &&
          state.stars.includes(r.key) === favorite,
      )
      .sort((a, b) => rank(a.key) - rank(b.key));
    return {
      row: group.length
        ? favorite
          ? group[group.length - 1]
          : group[0]
        : target,
      after: group.length ? favorite : !favorite,
    };
  },
  (source, dest, activation) => {
    if (source.layoutOnly) {
      if (dest.folder !== undefined) verifyClosedDrop(source,dest.folder,activation);
      return;
    }
    const key = source.key;
    if (!rows.some(r => !r.entry && r.key === key && !r.layoutOnly && live(r)) || (dest.row && !live(dest.row))) return;
    if (dest.folder !== undefined) {
      if (dest.folder && !state.folders.some((f) => f.id === dest.folder))
        return;
      assign(state, key, dest.folder);
      save();
    } else if (dest.row) move(key, dest.row.key, !!dest.after);
  },
);
const ranks = new Map<HTMLElement, number>();
function order(list: Row[], heads: boolean) {
  if (list.length < 2) return;
  const root = common(list.map((r) => r.el));
  if (!root || root === document.body || root === document.documentElement)
    return;
  const parts = list.map((r) => branch(r.el, root));
  if (new Set(parts).size !== list.length) {
    for (const part of new Set(parts))
      order(
        list.filter((r) => part.contains(r.el)),
        heads,
      );
    return;
  }
  const layout = getComputedStyle(root);
  if (
    !["block", "flex", "grid", "flow-root"].includes(layout.display) ||
    (layout.display === "flex" && layout.flexDirection !== "column")
  )
    return;
  const children = Array.from(root.children) as HTMLElement[];
  const score = (r: Row) =>
    heads
      ? rank(r.key)
      : (safePins(r.key).findIndex(
          (x) => chatId(x.url) === chatId(r.entry!.url),
        ) ?? -1);
  const val = (r: Row) => (!heads && score(r) < 0 ? 100000 : score(r));
  const ranked = [...list].sort((a, b) => val(a) - val(b));
  const sorted = ranked;
  if (sorted.every((x, i) => x === list[i])) return;
  if (heads) {
    // Move each project as a block, including adjacent indented rows in flat lists.
    const blocks = parts.map((p, i) => {
      const block = [p];
      for (let j = children.indexOf(p) + 1; j < children.length; j++) {
        const child = children[j];
        if (parts.includes(child) || child.matches("h2,h3,[role=heading],hr"))
          break;
        if (
          !rows.some(
            (r) => r.entry && r.key === list[i].key && child.contains(r.el),
          )
        )
          break;
        block.push(child);
      }
      return block;
    });
    const flat = blocks.flat();
    if (flat.length !== new Set(flat).size) return;
    const replacement = sorted.flatMap((r) => blocks[list.indexOf(r)]);
    let offset = 0;
    children
      .map((x) => (flat.includes(x) ? replacement[offset++] : x))
      .forEach((e, i) => ranks.set(e, i));
    return;
  }
  const places = parts.map((p) => ranks.get(p) ?? children.indexOf(p));
  children.forEach((e, i) => {
    if (!ranks.has(e)) ranks.set(e, i);
  });
  sorted.forEach((r, i) => ranks.set(parts[list.indexOf(r)], places[i]));
}
function layout() {
  ranks.clear();
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const k =
      (r.el.closest("main") ? "main" : "side") +
      String(r.section) +
      ":" +
      (r.entry ? r.key : "headers");
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  }
  for (const list of groups.values()) order(list, !list[0].entry);
  const parents = new Set(Array.from(ranks.keys(), (x) => x.parentElement!));
  for (const e of all(document, "[data-pd-sort]"))
    if (!parents.has(e)) delete e.dataset.pdSort;
  for (const e of all(document, "[data-pd-rank]"))
    if (!ranks.has(e)) {
      delete e.dataset.pdRank;
      e.style.removeProperty("--pd-rank");
    }
  for (const p of parents)
    if (
      getComputedStyle(p).display === "block" ||
      getComputedStyle(p).display === "flow-root"
    )
      p.dataset.pdSort = "";
  for (const [el, i] of ranks)
    if (el.style.getPropertyValue("--pd-rank") !== String(i)) {
      el.dataset.pdRank = "";
      el.style.setProperty("--pd-rank", String(i));
    }
}
let panel = "",
  lastPath = "";
function tabs() {
  const key = project(location.pathname);
  if (location.pathname !== lastPath) {
    panel = "";
    lastPath = location.pathname;
  }
  const existing = document.querySelector<HTMLElement>("pd-tabs");
  const title = document.querySelector<HTMLElement>(
    'main h1,main [role=heading][aria-level="1"],main h2',
  );
  if (!key || !title || !rows.some(r => !r.entry && !r.layoutOnly && r.key === key)) {
    existing?.remove();
    panel = "";
    return;
  }
  const sig = JSON.stringify([key, panel, state.pins[key], state.links[key]]);
  if (existing && signatures.get(existing) === sig) return;
  existing?.remove();
  const box = document.createElement("pd-tabs");
  signatures.set(box, sig);
  for (const [type, name, items] of [
    ["pins", tr("上部に固定"), safePins(key)],
    ["links", tr("リンク"), state.links[key] || []],
  ] as const) {
    box.append(
      button(
        name + " " + items.length,
        () => {
          if (project(location.pathname) !== key || !rows.some(r => !r.entry && r.key === key && live(r))) return;
          panel = panel === type ? "" : type;
          schedule();
        },
        undefined,
        panel === type,
      ),
    );
  }
  if (panel) {
    const list =
      panel === "pins" ? safePins(key) : state.links[key] || [];
    for (const item of list) {
      const row = document.createElement("div"),
        a = document.createElement("a");
      a.href = item.url;
      a.textContent = item.name;
      a.rel = "noopener noreferrer";
      if (panel === "links") a.target = "_blank";
      row.append(
        a,
        button(panel === "pins" ? tr("固定解除") : tr("削除"), () => {
          if (project(location.pathname) !== key || !rows.some(r => !r.entry && r.key === key && live(r))) return;
          if (panel === "pins") toggle(key, item);
          else if (confirm(tr("リンクを削除しますか？"))) {
            state.links[key] = list.filter((x) => x.url !== item.url);
            save();
          }
        }),
      );
      box.append(row);
    }
    if (panel === "links")
      box.append(
        button(tr("＋ リンクを追加"), () => {
          if (project(location.pathname) !== key || !rows.some(r => !r.entry && r.key === key && live(r))) return;
          const input = prompt(tr("URL（https または http）"))?.trim();
          if (!input) return;
          let u: URL;
          try {
            u = new URL(input);
            if (!/^https?:$/.test(u.protocol) || u.username || u.password)
              throw Error();
          } catch {
            return alert(tr("URLを確認してください"));
          }
          const name = prompt(tr("リンク名"), u.hostname)?.trim();
          if (name) {
            (state.links[key] ??= []).push({ name, url: u.href });
            save();
          }
        }),
      );
    else if (!list.length)
      box.append(
        tr("チャット名の右にある丸いピンを押すと、ここに表示されます。"),
      );
  }
  const header = title.closest("header") || title;
  header.after(box);
}
document.addEventListener(
  "pointerdown",
  (e) => {
    if (!e.isTrusted || !(e.target instanceof Element)) return;
    const t = e.target;
    if (t.closest("pd-folder,pd-create,pd-control,[data-pd-menu]")) return;
    menuRow = undefined;
    const trigger = t.closest(
      '[aria-haspopup=menu],button[data-testid*="options"],button[aria-label*="オプション"],button[aria-label*="options" i],button[aria-label*="选项"],button[aria-label*="選項"],button[aria-label*="옵션"]',
    );
    if (!trigger) return;
    menuRow = rows.find(
      (r) =>
        r.el.contains(trigger) ||
        (r.el.parentElement?.contains(trigger) &&
          r.el.parentElement.querySelectorAll("[data-pd-row]").length === 1),
    );
    menuTime = Date.now();
  },
  true,
);
function menu() {
  const r = menuRow;
  if (!r || Date.now() - menuTime > 2500 || !live(r)) return;
  const host = all(document, "[role=menu]").find(
    (x) => x.offsetWidth && !x.querySelector("[data-pd-menu]"),
  );
  if (!host) return;
  const b = button(
    !r.entry
      ? tr("プロジェクトの整理")
      : pinned(r.key, r.entry)
        ? tr("プロジェクト内の固定を解除")
        : tr("プロジェクト内に固定"),
    () => {
      if (r.entry) like(r);
      else setTimeout(() => organize(r), 0);
      host.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
      b.remove();
    },
  );
  b.dataset.pdMenu = "";
  b.setAttribute("role", "menuitem");
  host.prepend(b);
  menuRow = undefined;
}
// Chats that fell outside the native recent window stay reachable when the group is expanded.
function missing() {
  // Stored titles/URLs not present in ChatGPT must not be injected automatically.
  // They remain accessible through the user-opened project pins panel.
  for (const extra of all(document, "pd-extra")) extra.remove();
}

function render() {
  frame = 0;
  observer.disconnect();
  try {
    diag.renders++;
    resetView();
    resetFolders();
    const before = rows.filter(r => !r.entry && !r.layoutOnly);
    nativeRows = findRows();
    rows = resolveIdentities(nativeRows);
    if (rows.some(r=>r.evidencePending)) window.setTimeout(schedule,260);
    if (before.some(r => !rows.some(x => !x.entry && !x.layoutOnly && x.el === r.el && x.key === r.key))) {
      document.querySelectorAll<HTMLDialogElement>("dialog[data-pd-tree][open]").forEach(d => d.close());
      document.querySelectorAll("[data-pd-menu]").forEach(e => e.remove());
    }
    const migrated = convertLegacy(rows.filter(r => !r.layoutOnly), state);
    if (migrated) save(false);
    if (state.pendingPins?.length) {
      const original = state,
        initialPins = stable([state.pins,state.pendingPins]),
        copy = structuredClone(state);
      void matchPins(copy, rows).then((changed) => {
        if (
          changed &&
          original === state &&
          original.pinsTime === copy.pinsTime && initialPins === stable([state.pins,state.pendingPins])
        ) {
          state.pins = copy.pins;
          state.pendingPins = copy.pendingPins;
          save(false);
        }
      });
    }
    const live = new Set(rows.map((r) => r.el));
    for (const el of all(document, "[data-pd-row]"))
      if (!live.has(el)) {
        delete el.dataset.pdRow;
        el.querySelector(":scope>pd-control")?.remove();
      }
    for (const row of rows) control(row);
    missing();
    layout();
    const displayed = state;
    renderFolders(rows, displayed, save, rank, () => state === displayed);
    view(rows, state, save);
    renderAppearance(rows, state);
    const ranked = all(document, "[data-pd-rank],[data-pd-place]");
    const ports = ranked.filter((el) =>
      /auto|scroll/.test(getComputedStyle(el).overflowY),
    );
    for (const el of all(document, "[data-pd-scrollport]"))
      if (!ports.includes(el)) delete el.dataset.pdScrollport;
    for (const el of ports) el.dataset.pdScrollport = "";
    syncPositions([...live, ...all(document, "pd-extra")]);
    menu();
    tabs();
  } finally {
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [
        "href",
        "aria-expanded",
        "data-state",
        "data-project-id",
        "data-conversation-id",
        "data-thread-id",
      ],
    });
  }
}
function schedule() {
  if (!frame) frame = requestAnimationFrame(render);
}
const owned =
  "pd-control,pd-folder,pd-create,pd-preview,pd-extra,pd-tabs,pd-appearance,pd-undo-toast,[data-pd-menu],[data-pd-tree]";
const relevant =
  rootSelector + ", [role=menu],main h1,main h2,main [role=heading]";
const observer = new MutationObserver((records) => {
  if (location.pathname !== lastPath) {
    schedule();
    return;
  }
  for (const r of records) {
    const el = r.target instanceof Element ? r.target : r.target.parentElement;
    if (
      !(el instanceof Element) ||
      el.closest(owned) ||
      el.closest("main article")
    )
      continue;
    if (
      r.type === "attributes" &&
      r.attributeName === "data-state" &&
      !el.matches("[role=menu],[aria-expanded],[aria-haspopup]")
    )
      continue;
    if (
      el.closest(rootSelector + ", [role=menu]") ||
      (project(location.pathname) && el.closest("main"))
    ) {
      schedule();
      return;
    }
    for (const n of [...r.addedNodes, ...r.removedNodes]) {
      if (
        n instanceof Element &&
        !n.matches(owned) &&
        (n.matches(relevant) || n.querySelector(relevant))
      ) {
        schedule();
        return;
      }
    }
  }
});
let running = false;
function start() {
  if (running) return;
  running = true;
  initLanguage()
    .then(() => load())
    .then((x) => {
      state = x;
      snapshot = structuredClone(x);
      shortcuts(schedule, undo);
      local.get("pdPrefs").then((p) => {
        if (p.pdPrefs) {
          Object.assign(prefs, p.pdPrefs);
          schedule();
        }
      });
      schedule();
      window.addEventListener("resize", schedule);

      setInterval(() => {
        if (lastPath !== location.pathname) schedule();
      }, 600);
      chrome.storage.onChanged.addListener(async (changes, area) => {
        const fields = (
          changes.pdRevision?.newValue as { changed: string[] } | undefined
        )?.changed as string[] | undefined;
        if (
          area !== "local" ||
          !fields ||
          !fields.some((k) => ["pdPrefs", "native3", "visitsCleared"].includes(k))
        )
          return;
        if (fields.includes("visitsCleared")) resetVisits();
        if (fields.includes("native3") && pendingSaves) await saveQueue;
        const readAt = saveSequence;
        const latest = await local.get(fields.filter(k => ["pdPrefs", "native3"].includes(k))).catch(() => null);
        if (!latest) return;
        if (fields.includes("pdPrefs") && latest.pdPrefs) {
          Object.assign(prefs, latest.pdPrefs);
          if (!prefs.trackVisits) resetVisits();
          schedule();
        }
        if (fields.includes("native3") && latest.native3 && readAt === saveSequence && !pendingSaves) {
          const received = check(latest.native3 as State);
          if (stable(state) === stable(received)) return;
          state = received;
          if (stable(snapshot) !== stable(state)) {
            const ownUndo = pendingUndo && pendingUndo === undoSignature(state);
            pendingUndo = "";
            saveSequence++;
            dismissNotice();
            if (ownUndo) notice(tr("変更を元に戻しました"));
            else past.length = 0;
          }
          snapshot = structuredClone(state);
          schedule();
        }
      });
      chrome.runtime.onMessage.addListener((msg, _, reply) => {
        if (msg === "hasReport") reply(diag.samples.length > 0);
        if (msg === "report") reply(diag);
        if (msg === "diagnostics") reply(diagnostics());
        if (msg === "undo") reply(undo());
        if (msg === "search") {
          search();
          reply(true);
        }
        if (msg === "status")
          reply({
            projects: rows.filter((r) => !r.entry && !r.layoutOnly).length,
            chats: rows.filter((r) => r.entry).length,
          });
      });
    })
    .catch(() => {
      running = false;
    });
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (
    area === "local" &&
    (
      changes.pdRevision?.newValue as { changed: string[] } | undefined
    )?.changed?.includes("open")
  )
    start();
});
if (document.readyState === "loading")
  document.addEventListener("DOMContentLoaded", start, { once: true });
else start();
