import { tr } from "./i18n";
import { local, request } from "./local";
import { assign } from "./folders";
export const extraOwners = new WeakMap<Element, string>();
const visits: Record<string, number> = {};
let visitEpoch = 0;
let redrawFinder: (() => void) | undefined;
export function resetVisits() {
  visitEpoch++;
  for (const key of Object.keys(visits)) delete visits[key];
  redrawFinder?.();
}
function visit(key: string) {
  const now = Date.now();
  if (!prefs.trackVisits || !/^p:[\w-]+$/.test(key) || now - (visits[key] || 0) < 60000) return;
  visits[key] = now;
  void local.set({ ["visit:" + key]: now }).catch(() => {});
}
import { Row, label, all } from "./discover";
import { State, project, chatId } from "./data";
type Context = { rows: Row[]; state: State; save: () => void };
let ctx: Context,
  active = "",
  path = "";
export const prefs = { compact: false, auto: false, trackVisits: false };
const title = (r: Row) => ctx.state.aliases?.[r.key] || label(r.el);
function btn(name: string, run: () => void) {
  const b = document.createElement("button");
  b.type = "button";
  b.title = name;
  b.ariaLabel = name;
  b.textContent = name;
  b.onclick = (e) => { if (e.isTrusted) run(); };
  return b;
}
function fold(yes: boolean) {
  for (const f of ctx.state.folders) f.closed = yes;
  ctx.save();
}
function reveal(key: string) {
  const s = ctx.state;
  let changed = !!s.hidden?.[key];
  if (s.hidden) delete s.hidden[key];
  let id = s.locations[key];
  while (id) {
    const f = s.folders.find((f) => f.id === id);
    if (!f) break;
    if (f.closed) { f.closed = false; changed = true; }
    id = f.parent;
  }
  active = key;
  if (changed) ctx.save();
}
export function search() {
  if (!ctx || document.querySelector("dialog[open]")) return;
  const d = document.createElement("dialog");
  d.className = "pd-finder";
  d.dataset.pdTree = "";
  const input = document.createElement("input"),
    results = document.createElement("div");
  input.placeholder = tr("プロジェクトを検索");
  input.ariaLabel = input.placeholder;
  const close = btn(tr("閉じる"), () => d.close());
  const top = document.createElement("div");
  top.append(input, close);
  const filters = document.createElement("div");
  filters.className = "pd-filters";
  filters.setAttribute("role", "group");
  filters.ariaLabel = tr("検索対象");
  type Filter = "all" | "stars" | "recent" | "hidden";
  let filter: Filter = "all";
  const choices: [Filter, string][] = [
    ["all", tr("すべて")], ["stars", tr("スター付き")],
    ["recent", tr("最近使った項目")], ["hidden", tr("非表示")],
  ];
  const filterButtons = choices.map(([key, name]) => {
    const b = btn(name, () => { filter = key; draw(); });
    b.dataset.filter = key;
    filters.append(b);
    return b;
  });
  function folderPath(state: State, id: string) {
    const names: string[] = [], seen = new Set<string>();
    while (id && !seen.has(id)) {
      seen.add(id);
      const f = state.folders.find(f => f.id === id);
      if (!f) break;
      names.unshift(f.name);
      id = f.parent;
    }
    return names.join(" / ");
  }
  // Ambiguous or disconnected native rows must not be clicked or edited.
  function liveRow(key: string) {
    const matches = ctx.rows.filter(r => !r.entry && r.key === key && r.el.isConnected);
    return matches.length === 1 && !(key.startsWith("n:") && ctx.state.projectIds?.[key] === null)
      ? matches[0] : undefined;
  }
  const selected = new Set<string>();
  const bulk = document.createElement("div"), to = document.createElement("select");
  to.ariaLabel = tr("一括移動先");
  to.add(new Option(tr("一覧に戻す"), ""));
  for (const folder of ctx.state.folders)
    to.add(new Option(folderPath(ctx.state, folder.id), folder.id));
  const commit = btn(tr("移動"), () => {
    if (!selected.size || (to.value && !ctx.state.folders.some(f => f.id === to.value))) return;
    if ([...selected].some(k => !liveRow(k) || ctx.state.hidden?.[k])) {
      selected.clear(); updateCount(); draw(); return;
    }
    for (const k of selected) assign(ctx.state, k, to.value);
    ctx.save();
    d.close();
  });
  function updateCount() {
    commit.disabled = !selected.size;
    commit.textContent = selected.size ? tr("{n}件を移動").replace("{n}", String(selected.size)) : tr("移動");
  }
  updateCount();
  const multiple = btn(tr("複数選択"), () => {
    bulk.hidden = !bulk.hidden;
    selected.clear();
    updateCount();
    multiple.textContent = bulk.hidden ? tr("複数選択") : tr("選択を終了");
    draw();
  });
  top.insertBefore(multiple, close);
  bulk.className = "pd-bulk";
  bulk.hidden = true;
  bulk.append(to, commit);
  d.append(top, filters, bulk, results);
  d.onclose = () => { if (redrawFinder === draw) redrawFinder = undefined; d.remove(); };
  const norm = (v: string) => v.normalize("NFKC").toLowerCase();
  let index = 0, buttons: HTMLButtonElement[] = [], actions: (() => void)[] = [];
  function select(i: number) {
    if (!buttons.length) return;
    index = (i + buttons.length) % buttons.length;
    buttons.forEach((b, n) => b.toggleAttribute("data-current", index === n));
    buttons[index].scrollIntoView({ block: "nearest" });
  }
  function draw() {
    if (!d.open) return;
    if (!prefs.trackVisits && filter === "recent") filter = "all";
    filterButtons.forEach((b, i) => {
      b.hidden = (choices[i][0] === "recent" && !prefs.trackVisits);
      b.setAttribute("aria-pressed", String(choices[i][0] === filter));
    });
    multiple.disabled = filter === "hidden";
    if (filter === "hidden" && !bulk.hidden) {
      bulk.hidden = true; selected.clear(); updateCount(); multiple.textContent = tr("複数選択");
    }
    results.replaceChildren();
    buttons = []; actions = [];
    const s = ctx.state;
    const terms = norm(input.value).trim().split(/\s+/);
    const candidates = new Map<string, {name: string; original: string}>();
    for (const r of ctx.rows)
      if (!r.entry && liveRow(r.key) === r)
        candidates.set(r.key, {name: title(r), original: label(r.el)});
    if (filter === "hidden")
      for (const [k, v] of Object.entries(s.hidden || {}))
        if (!(k.startsWith("n:") && (s.projectIds?.[k] === null || ctx.rows.filter(r => !r.entry && r.key === k).length > 1)))
          candidates.set(k, {name: s.aliases?.[k] || v, original: v});
    const ordered = [...candidates];
    if (filter === "recent") ordered.sort(([a], [b]) => (visits[b] || 0) - (visits[a] || 0));
    for (const [key, {name, original}] of ordered) {
      const hidden = !!s.hidden?.[key];
      if (filter === "hidden" ? !hidden : hidden) continue;
      if (filter === "stars" && !s.stars.includes(key)) continue;
      if (filter === "recent" && (!prefs.trackVisits || !visits[key])) continue;
      const folder = folderPath(s, s.locations[key]);
      if (!terms.every(t => norm(name + " " + original + " " + folder).includes(t))) continue;
      const action = () => {
        if (!d.open) return;
        const current = ctx.state;
        if (hidden !== !!current.hidden?.[key]) { draw(); return; }
        if (!bulk.hidden) {
          if (!liveRow(key) || hidden) return;
          if (selected.has(key)) selected.delete(key); else selected.add(key);
          b.setAttribute("aria-pressed", String(selected.has(key)));
          updateCount();
          return;
        }
        if (hidden) {
          if (key.startsWith("n:") && (current.projectIds?.[key] === null || ctx.rows.filter(r => !r.entry && r.key === key).length > 1)) return;
          reveal(key); d.close(); return;
        }
        if (!liveRow(key)) { draw(); return; }
        d.close();
        reveal(key);
        requestAnimationFrame(() => {
          const row = liveRow(key);
          if (!row || !row.el.getClientRects().length || ctx.state.hidden?.[key]) return;
          const links = [row.el, ...all(row.el, 'a[href*="/project"]')].filter(
            (el): el is HTMLAnchorElement => el instanceof HTMLAnchorElement);
          const link = links.find(el => el.origin === location.origin && project(el.pathname) === key);
          if (links.length && !link) return;
          row.el.scrollIntoView({ block: "nearest" });
          (link || row.el).click();
          visit(key);
        });
      };
      const b = btn(name, action);
      b.dataset.pdSelected = tr("✓ 選択中");
      if (!bulk.hidden) b.setAttribute("aria-pressed", String(selected.has(key)));
      const days = Math.max(0, Math.floor((Date.now() - visits[key]) / 86400000));
      const age = prefs.trackVisits && visits[key] ? (days > 0 ? tr("{n}日前に表示").replace("{n}", String(days)) : tr("本日表示")) : "";
      const note = document.createElement("small");
      note.textContent = [hidden ? tr("再表示") : "", folder, original !== name ? original : "", age]
        .filter(Boolean).join(tr(" ・ "));
      b.append(note);
      actions.push(action); buttons.push(b); results.append(b);
    }
    if (!buttons.length) results.textContent = tr("該当するプロジェクトがありません");
    select(0);
  }
  input.oninput = (e) => { if (e.isTrusted) draw(); };
  input.onkeydown = (e) => {
    if (!e.isTrusted || e.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); select(index + (e.key === "ArrowDown" ? 1 : -1));
    }
    if (e.key === "Enter") { e.preventDefault(); actions[index]?.(); }
  };
  document.body.append(d);
  d.showModal();
  redrawFinder = draw;
  draw();
  input.focus();
  if (!prefs.trackVisits) return;
  const epoch = visitEpoch;
  const keys = ctx.rows.filter(r => !r.entry && /^p:[\w-]+$/.test(r.key)).map(r => "visit:" + r.key);
  local.get(keys).then(values => {
    if (epoch !== visitEpoch || !prefs.trackVisits) return;
    for (const k of keys)
      if (typeof values[k] === "number") visits[k.slice(6)] = Math.max(visits[k.slice(6)] || 0, values[k]);
    if (d.open) draw();
  }).catch(() => {});
}

export function resetView() {
  for (const el of all(document, "[data-pd-alias]")) delete el.dataset.pdAlias;
  for (const el of all(document, "[data-pd-small]")) delete el.dataset.pdSmall;
}
export function view(rows: Row[], state: State, save: () => void) {
  ctx = { rows, state, save };
  for (const el of all(document, "pd-folder,pd-create")) el.toggleAttribute("data-pd-small", prefs.compact);
  const create = document.querySelector("pd-create");
  if (create) {
    if (!create.querySelector(".pd-tools")) {
      const tools = document.createElement("div");
      tools.className = "pd-tools";
      const find = btn(tr("検索（Alt+Shift+K）"), search);
      find.textContent = tr("検索");
      const collapse = btn(tr("一括開閉"), () =>
        fold(ctx.state.folders.some((f) => !f.closed)),
      );
      collapse.className = "pd-collapse";
      tools.append(find, collapse);
      create.append(tools);
    }
    const toggle = create.querySelector<HTMLButtonElement>(".pd-collapse")!;
    const caption = state.folders.some((f) => !f.closed)
      ? tr("全て閉じる")
      : tr("全て開く");
    if (toggle.textContent !== caption) toggle.textContent = caption;
    toggle.hidden = !state.folders.length;
  }
  if (path !== location.pathname || !active) {
    path = location.pathname;
    active =
      project(path) ||
      rows.find(
        (r) =>
          r.entry && chatId(r.entry.url) === chatId(path) && !!chatId(path),
      )?.key ||
      "";
    visit(active);
  }
  for (const r of rows) {
    if (r.el.closest("main")) continue;
    if (prefs.compact) r.el.dataset.pdSmall = "";
    if (r.entry) {
      if (prefs.auto && active && active !== r.key) r.el.dataset.pdFolded = "";
      continue;
    }
    const alias = state.aliases?.[r.key];
    if (alias) {
      const target = all(r.el, ".truncate,[dir=auto],span,div").find(
        (el) =>
          !el.closest("pd-control") &&
          el.textContent?.trim() === label(r.el) &&
          !el.querySelector("button,svg"),
      );
      (target || r.el).dataset.pdAlias = alias;
    }
  }
  for (const extra of all(document, "pd-extra")) {
    if (prefs.compact) extra.dataset.pdSmall = "";
    if (prefs.auto && active && extraOwners.get(extra) !== active)
      extra.dataset.pdFolded = "";
  }
}
export function shortcuts(refresh: () => void, undo: () => boolean) {
  document.addEventListener(
    "click",
    (e) => {
      if (
        !e.isTrusted ||
        !ctx ||
        !(e.target instanceof Element) ||
        e.target.closest("pd-control,[aria-haspopup],pd-folder,pd-create")
      )
        return;
      const row = ctx.rows.find((r) => r.el.contains(e.target as Node));
      if (row) {
        active = row.key;
        visit(row.key);
        if (prefs.auto) refresh();
      }
    },
    true,
  );
  document.addEventListener(
    "keydown",
    (e) => {
      if (
        !e.isTrusted ||
        e.isComposing ||
        e.defaultPrevented ||
        document.querySelector("dialog[open]")
      )
        return;
      if (e.altKey && e.shiftKey && e.code === "KeyK") {
        e.preventDefault();
        search();
        return;
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        e.code === "KeyZ" &&
        e.target instanceof Element &&
        !e.target.closest("textarea,input,select,[contenteditable]") &&
        (e.target.closest("pd-create,pd-folder,[data-pd-row]") ||
          document.querySelector(
            "pd-create:hover,pd-folder:hover,[data-pd-row]:hover",
          )) &&
        undo()
      )
        e.preventDefault();
    },
    true,
  );
}
