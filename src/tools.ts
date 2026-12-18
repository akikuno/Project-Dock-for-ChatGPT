import { tr } from "./i18n";
import { local, request } from "./local";
import { assign } from "./folders";
export const extraOwners = new WeakMap<Element, string>();
const visits: Record<string, number> = {};
function visit(key: string) {
  const now = Date.now();
  if (!key || now - (visits[key] || 0) < 60000) return;
  visits[key] = now;
  void local.set({ ["visit:" + key]: now }).catch(() => {});
}
import { Row, label, all } from "./discover";
import { State, project, chatId } from "./data";
type Context = { rows: Row[]; state: State; save: () => void };
let ctx: Context,
  active = "",
  path = "";
export const prefs = { compact: false, auto: false };
const title = (r: Row) => ctx.state.aliases?.[r.key] || label(r.el);
function btn(name: string, run: () => void) {
  const b = document.createElement("button");
  b.type = "button";
  b.title = name;
  b.ariaLabel = name;
  b.textContent = name;
  b.onclick = run;
  return b;
}
function fold(yes: boolean) {
  for (const f of ctx.state.folders) f.closed = yes;
  ctx.save();
}
function reveal(key: string) {
  const s = ctx.state;
  if (s.hidden) delete s.hidden[key];
  let id = s.locations[key];
  while (id) {
    const f = s.folders.find((f) => f.id === id);
    if (!f) break;
    f.closed = false;
    id = f.parent;
  }
  active = key;
  ctx.save();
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
  const selected = new Set<string>();
  const bulk = document.createElement("div"),
    to = document.createElement("select");
  to.ariaLabel = tr("一括移動先");
  to.add(new Option(tr("一覧に戻す"), ""));
  for (const folder of ctx.state.folders) {
    let name = folder.name,
      p = folder.parent;
    while (p) {
      const parent = ctx.state.folders.find((f) => f.id === p);
      if (!parent) break;
      name = parent.name + " / " + name;
      p = parent.parent;
    }
    to.add(new Option(name, folder.id));
  }
  const commit = btn(tr("移動"), () => {
    if (
      !selected.size ||
      (to.value && !ctx.state.folders.some((f) => f.id === to.value))
    )
      return;
    for (const k of selected) assign(ctx.state, k, to.value);
    ctx.save();
    d.close();
  });
  commit.disabled = true;
  const multiple = btn(tr("複数選択"), () => {
    bulk.hidden = !bulk.hidden;
    multiple.textContent = bulk.hidden ? tr("複数選択") : tr("選択を終了");
    draw();
  });
  top.insertBefore(multiple, close);
  bulk.className = "pd-bulk";
  bulk.hidden = true;
  bulk.append(to, commit);
  d.append(top, bulk, results);
  d.onclose = () => d.remove();
  const norm = (v: string) => v.normalize("NFKC").toLowerCase();
  let index = 0,
    buttons: HTMLButtonElement[] = [];
  function select(i: number) {
    if (!buttons.length) return;
    index = (i + buttons.length) % buttons.length;
    buttons.forEach((b, n) => b.toggleAttribute("data-current", index === n));
    buttons[index].scrollIntoView({ block: "nearest" });
  }
  function draw() {
    results.replaceChildren();
    buttons = [];
    const s = ctx.state;
    const seen = new Set<string>();
    const terms = norm(input.value).split(/\s+/);
    const add = (key: string, name: string, original: string, r?: Row) => {
      if (seen.has(key)) return;
      seen.add(key);
      const folder =
        s.folders.find((f) => f.id === s.locations[key])?.name || "";
      if (
        !terms.every((t) =>
          norm(name + " " + original + " " + folder).includes(t),
        )
      )
        return;
      const hidden = !!s.hidden?.[key];
      const b = btn(name, () => {
        if (!bulk.hidden) {
          if (selected.has(key)) selected.delete(key);
          else selected.add(key);
          b.setAttribute("aria-pressed", String(selected.has(key)));
          commit.disabled = !selected.size;
          commit.textContent = tr("{n}件を移動").replace(
            "{n}",
            String(selected.size),
          );
          return;
        }
        d.close();
        if (hidden || s.locations[key]) reveal(key);
        if (!r || hidden) return;
        requestAnimationFrame(() => {
          const row = ctx.rows.find(
            (x) => !x.entry && x.key === key && x.el.getClientRects().length,
          );
          if (row) {
            row.el.scrollIntoView({ block: "nearest" });
            const link = row.el.querySelector<HTMLElement>(
              'a[href*="/project"]',
            );
            (link || row.el).click();
          }
        });
      });
      b.dataset.pdSelected = tr("✓ 選択中");
      if (!bulk.hidden)
        b.setAttribute("aria-pressed", String(selected.has(key)));
      const days = Math.floor((Date.now() - visits[key]) / 86400000);
      const age = visits[key]
        ? days > 0
          ? tr("{n}日前に表示").replace("{n}", String(days))
          : tr("本日表示")
        : "";
      const note = document.createElement("small");
      note.textContent = [
        hidden ? tr("再表示") : "",
        folder,
        original !== name ? original : "",
        age,
      ]
        .filter(Boolean)
        .join(tr(" ・ "));
      b.append(note);
      buttons.push(b);
      results.append(b);
    };
    for (const r of ctx.rows)
      if (!r.entry) add(r.key, title(r), label(r.el), r);
    for (const [k, v] of Object.entries(s.hidden || {}))
      add(k, s.aliases?.[k] || v, v);
    if (!buttons.length)
      results.textContent = tr("該当するプロジェクトがありません");
    select(0);
  }
  input.oninput = draw;
  input.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      select(index + (e.key === "ArrowDown" ? 1 : -1));
    }
    if (e.key === "Enter") {
      e.preventDefault();
      buttons[index]?.click();
    }
  };
  document.body.append(d);
  d.showModal();
  draw();
  input.focus();
  const keys = ctx.rows.filter((r) => !r.entry).map((r) => "visit:" + r.key);
  local.get(keys).then((values) => {
    let changed = false;
    for (const k of keys)
      if (typeof values[k] === "number" && !visits[k.slice(6)]) {
        visits[k.slice(6)] = values[k] as number;
        changed = true;
      }
    if (changed && d.open) draw();
  });
}
export function resetView() {
  for (const el of all(document, "[data-pd-alias]")) delete el.dataset.pdAlias;
  for (const el of all(document, "[data-pd-small]")) delete el.dataset.pdSmall;
}
export function view(rows: Row[], state: State, save: () => void) {
  ctx = { rows, state, save };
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
