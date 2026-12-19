import { recoverLegacy } from "./identity";
import { tr } from "./i18n";
import { picker, validIcon } from "./emoji";
import { colors } from "./color";
import { bindReorder } from "./reorder";
import { Row, label, all, common, branch, rootSelector } from "./discover";
import { Folder, State } from "./data";
const folderSignatures = new WeakMap<Element, string>();
export const folderIcon =
  "M2 6a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM2 10h20";
function icon(d: string) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg"),
    path = document.createElementNS(ns, "path");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  path.setAttribute("d", d);
  svg.append(path);
  return svg;
}
function btn(text: string, click: () => void, graphic?: string) {
  const b = document.createElement("button");
  b.type = "button";
  b.title = text;
  b.setAttribute("aria-label", text);
  if (graphic) b.append(icon(graphic));
  else b.textContent = text;
  b.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.isTrusted) click();
  };
  return b;
}
function folder(state: State, id: string) {
  return state.folders.find((x) => x.id === id);
}
function pathFor(state: State, id: string) {
  const path: Folder[] = [];
  let f = folder(state, id);
  while (f && !path.includes(f)) {
    path.unshift(f);
    f = folder(state, f.parent);
  }
  return path;
}
function newFolder(s: State, name: string, parent = "") {
  const f: Folder = {
    name: name.trim(),
    parent,
    id: "f-" + crypto.randomUUID(),
    closed: false,
  };
  s.folders.push(f);
  return f;
}
export function convertLegacy(rows: Row[], s: State) {
  let changed = false;
  const cache = new Map<string, string>();
  function ensure(key: string): string {
    if (cache.has(key)) return cache.get(key)!;
    const row = rows.find((r) => !r.entry && r.key === key);
    if (!row || row.layoutOnly || !key.startsWith("p:")) return "";
    const name = row ? label(row.el) : key.slice(2);
    if (!name) return "";
    const parent = s.parents[key] ? ensure(s.parents[key]) : "";
    if (s.parents[key] && !parent) return "";
    const f =
      s.folders.find((f) => f.parent === parent && f.name === name) ||
      newFolder(s, name, parent);
    f.legacy = key;
    cache.set(key, f.id);
    return f.id;
  }
  const done: string[] = [];
  for (const [child, parent] of Object.entries(s.parents)) {
    if (!rows.some(r => !r.entry && !r.layoutOnly && r.key === child)) continue;
    const id = ensure(parent);
    if (!id) continue;
    s.locations[child] ??= id;
    done.push(child);
    changed = true;
  }
  for (const k of done) delete s.parents[k];
  return changed;
}
export function assign(s: State, key: string, id: string) {
  if (id) s.locations[key] = id;
  else delete s.locations[key];
  delete s.parents[key];
  for (const f of pathFor(s, id)) f.closed = false;
}
let revealFolder = "";
function editor(
  s: State,
  save: () => void,
  opts: { row?: Row; edit?: Folder; parent?: string; allowAppearance?: boolean; stillCurrent?: () => boolean; allowRecovery?: boolean },
) {
  const { row, edit } = opts;
  const d = document.createElement("dialog"),
    form = document.createElement("form");
  d.dataset.pdTree = "";
  const title = document.createElement("strong");
  title.textContent = row
    ? tr("フォルダーに移動")
    : edit
      ? tr("フォルダーを編集")
      : tr("フォルダーを作成");
  const input = document.createElement("input");
  input.placeholder = tr("フォルダー名（例：研究プロジェクト）");
  input.maxLength = 80;
  input.value = edit?.name || "";
  const symbols = picker(edit?.emoji);
  const color = colors(edit?.color);
  const projectSymbols = picker(row ? s.projectAppearance?.[row.key]?.emoji : undefined, "◇");
  const projectColor = colors(row ? s.projectAppearance?.[row.key]?.color : undefined, "プロジェクトの色");
  const select = document.createElement("select");
  select.setAttribute("aria-label", tr("移動先"));
  select.add(new Option(tr("プロジェクト一覧（フォルダーの外）"), ""));
  for (const f of s.folders) {
    const path = pathFor(s, f.id);
    if (edit && path.includes(edit)) continue;
    select.add(new Option(path.map((t) => t.name).join(" / "), f.id));
  }
  if (row) select.add(new Option(tr("＋ 新しいフォルダーを作成"), "new"));
  select.value =
    (row ? s.locations[row.key] : (edit?.parent ?? opts.parent)) || "";
  const actions = document.createElement("div"),
    error = document.createElement("small");
  error.setAttribute("role", "alert");
  const cancel = btn(tr("キャンセル"), () => d.close());
  const ok = document.createElement("button");
  ok.type = "submit";
  ok.textContent = row ? tr("移動") : edit ? tr("保存") : tr("作成");
  actions.append(cancel, ok);
  form.append(title);
  if (row) {
    const name = document.createElement("span");
    name.textContent = label(row.el);
    form.append(name);
    input.hidden = true;
    if (!s.folders.length) {
      select.value = "new";
      input.hidden = false;
    }
    select.onchange = () => {
      input.hidden = select.value !== "new";
      symbols.host.hidden = input.hidden;
      color.host.hidden = input.hidden;
      symbols.host.querySelector("input")!.disabled = input.hidden;
      if (!input.hidden) input.focus();
    };
  }
  symbols.host.hidden = input.hidden;
  color.host.hidden = input.hidden;
  form.append(select, input, symbols.host, color.host, error);
  const alias = document.createElement("input"),
    hide = document.createElement("input");
  if (row) {
    alias.placeholder = tr("表示名（空欄で元の名前）");
    alias.ariaLabel = tr("表示名");
    alias.maxLength = 80;
    alias.value = s.aliases?.[row.key] || "";
    hide.type = "checkbox";
    hide.checked = !!s.hidden?.[row.key];
    const line = document.createElement("label");
    line.append(hide, tr(" 一覧から非表示（検索から戻せます）"));
    if (opts.allowRecovery && row.nameKey) {
      const recover = btn(tr("旧版の設定を引き継ぐ"), () => {
        if (!opts.stillCurrent?.()) return;
        if (!confirm(tr("同名の旧プロジェクトがこのプロジェクトと同じものであることを確認しましたか？旧版の設定を引き継ぎます。"))) return;
        if (recoverLegacy(s, row.nameKey!, row.key)) save();
        d.close();
      });
      form.append(recover);
    }
    const appearance = document.createElement("fieldset");
    appearance.className = "pd-appearance-fields";
    const legend = document.createElement("legend");
    legend.textContent = tr("プロジェクトのアイコンと色");
    const hint = document.createElement("small");
    hint.textContent = tr("絵文字を設定した場合、色はアイコンの背景に反映されます。");
    appearance.append(legend, projectSymbols.host, projectColor.host, hint);
    appearance.disabled = opts.allowAppearance === false;
    appearance.hidden = opts.allowAppearance === false;
    form.append(alias, appearance, line);
    ok.textContent = tr("保存");
    title.textContent = tr("プロジェクトの整理");
    if (!s.folders.length) {
      select.value = "";
      select.dispatchEvent(new Event("change"));
    }
  }
  const priority = document.createElement("input");
  if (!row) {
    priority.type = "checkbox";
    priority.checked = !!edit?.starred;
    priority.dataset.pdFolderStar = "";
    const line = document.createElement("label");
    line.append(priority, tr(" スター付きフォルダーとして優先表示"));
    form.append(line);
  }
  const reveal = document.createElement("input");
  if (edit?.legacy) {
    const line = document.createElement("label");
    reveal.type = "checkbox";
    reveal.checked = !!edit.showLegacy;
    line.append(reveal, tr(" 旧版の空プロジェクトも一覧に表示"));
    form.append(line);
  }
  if (edit) {
    const remove = btn(tr("フォルダーを削除"), () => {
      if (opts.stillCurrent && !opts.stillCurrent()) { error.textContent = tr("設定が更新されました。開き直してください。"); return; }
      if (
        !confirm(
          tr(
            "このフォルダーを削除し、中身を1つ上の階層に戻します。プロジェクトとチャットは残ります。",
          ),
        )
      )
        return;
      for (const f of s.folders)
        if (f.parent === edit.id) f.parent = edit.parent;
      for (const [key, id] of Object.entries(s.locations))
        if (id === edit.id) assign(s, key, edit.parent);
      s.folders = s.folders.filter((f) => f !== edit);
      save();
      d.close();
    });
    remove.className = "pd-delete";
    form.append(remove);
  }
  form.append(actions);
  // requestSubmit() produces a trusted SubmitEvent even when invoked by the host.
  // Require a real input gesture on this form, not merely a trusted form event.
  let submitGesture = false;
  const permit = (e: Event) => {
    if (!e.isTrusted || (e instanceof KeyboardEvent && (e.key !== "Enter" || e.isComposing))) return;
    submitGesture = true;
    setTimeout(() => { submitGesture = false; }, 0);
  };
  ok.addEventListener("click", permit, true);
  form.addEventListener("keydown", permit, true);
  form.onsubmit = (e) => {
    e.preventDefault();
    if (!e.isTrusted || !submitGesture) return;
    submitGesture = false;
    if (opts.stillCurrent && !opts.stillCurrent()) {
      error.textContent = row ? tr("プロジェクトが更新されました。開き直してください。") : tr("設定が更新されました。開き直してください。");
      return;
    }
    const name = input.value.trim(),
      parent = select.value === "new" ? "" : select.value;
    if (!input.hidden) {
      if (!name) {
        error.textContent = tr("フォルダー名を入力してください");
        return;
      }
      if (
        s.folders.some(
          (f) => f !== edit && f.parent === parent && f.name === name,
        )
      ) {
        error.textContent = tr("同じ場所に同名のフォルダーがあります");
        return;
      }
    }
    function create(parentId: string) {
      const created = newFolder(s, name, parentId);
      created.emoji = symbols.value();
      if (!row && priority.checked) created.starred = true;
      if (color.value()) created.color = color.value();
      revealFolder = created.id;
      return created;
    }
    if (row) {
      const emoji = projectSymbols.value(), color = projectColor.value();
      if (emoji && !validIcon(emoji)) return;
      if (opts.allowAppearance !== false && (emoji || color)) {
        (s.projectAppearance ??= {})[row.key] = {
          ...(emoji ? { emoji } : {}), ...(color ? { color } : {}),
        };
      } else if (opts.allowAppearance !== false && s.projectAppearance) delete s.projectAppearance[row.key];
      if (alias.value.trim()) (s.aliases ??= {})[row.key] = alias.value.trim();
      else if (s.aliases) delete s.aliases[row.key];
      if (hide.checked) (s.hidden ??= {})[row.key] = label(row.el);
      else if (s.hidden) delete s.hidden[row.key];
      assign(s, row.key, select.value === "new" ? create("").id : parent);
    } else {
      if (edit) {
        edit.name = name;
        if (color.value()) edit.color = color.value();
        else delete edit.color;
        edit.emoji = symbols.value();
        edit.parent = parent;
        if (priority.checked) edit.starred = true; else delete edit.starred;
        if (edit.legacy) edit.showLegacy = reveal.checked;
      } else create(parent);
      for (const f of pathFor(s, parent)) f.closed = false;
    }
    save();
    d.close();
  };
  d.append(form);
  d.onclose = () => d.remove();
  document.body.append(d);
  d.showModal();
  if (input.hidden) select.focus();
  else input.focus();
}
export function moveDialog(row: Row, state: State, save: () => void, allowAppearance = true, stillCurrent?: () => boolean, allowRecovery = false) {
  editor(state, save, { row, allowAppearance, stillCurrent, allowRecovery });
}
export function resetFolders() {
  for (const el of all(
    document,
    "[data-pd-folded],[data-pd-depth],[data-pd-flat],[data-pd-folder-root],[data-pd-place]",
  )) {
    delete el.dataset.pdFolded;
    delete el.dataset.pdDepth;
    delete el.dataset.pdFlat;
    delete el.dataset.pdFolderRoot;
    delete el.dataset.pdPlace;
    el.style.removeProperty("--pd-indent");
    el.style.removeProperty("--pd-place");
  }
}
// Flatten layout-only wrappers with CSS. Native nodes stay in the React tree.
function slots(root: HTMLElement, heads: Row[]) {
  const out: HTMLElement[] = [];
  function visit(parent: HTMLElement, group: Row[]) {
    for (const el of Array.from(parent.children) as HTMLElement[]) {
      if (el.matches("pd-create,pd-folder")) continue;
      const inside = group.filter((r) => el.contains(r.el));
      if (inside.length > 1) {
        el.dataset.pdFlat = "";
        visit(el, inside);
      } else out.push(el);
    }
  }
  visit(root, heads);
  return out;
}
function indent(el: HTMLElement, n: number) {
  if (!n) return;
  el.dataset.pdDepth = String(n);
  el.style.setProperty("--pd-indent", Math.min(n * 14, 56) + "px");
}
export function renderFolders(
  rows: Row[],
  s: State,
  save: () => void,
  rank: (key: string) => number,
  stillCurrent: () => boolean,
) {
  const heads = rows.filter((r) => !r.entry);
  const first =
    heads.find((r) => r.kind === "projects") ||
    heads.find((r) => r.kind !== "pinned") ||
    heads[0];
  // A scroll container must retain its box. Never flatten it into a parent list.
  const ports = new Map<HTMLElement, HTMLElement | null>();
  function port(el: HTMLElement): HTMLElement | null {
    const p = el.parentElement;
    if (!p || p === document.body) return null;
    if (!ports.has(p))
      ports.set(
        p,
        /auto|scroll/.test(getComputedStyle(p).overflowY) ? p : port(p),
      );
    return ports.get(p)!;
  }
  const boundary = first ? port(first.el) : null;
  const group = heads.filter(
    (r) => r.section === first?.section && port(r.el) === boundary,
  );
  for (const h of heads) {
    const b = h.el.querySelector<HTMLElement>("[data-pd-move]");
    if (b) b.hidden = !group.includes(h);
  }
  let root = group.length ? common(group.map((x) => x.el)) : null;
  if (root && group.length === 1) {
    while (
      root.parentElement &&
      root !== boundary &&
      !root.matches(rootSelector) &&
      !root.querySelector("h2,h3,[role=heading]") &&
      root.parentElement !== document.body &&
      root.parentElement.getBoundingClientRect().width <=
        root.getBoundingClientRect().width + 100
    )
      root = root.parentElement;
  }
  const existing = all(document, "pd-create,pd-folder");
  if (!root || !first || root === document.body) {
    existing.forEach((el) => el.remove());
    return;
  }
  const blocks = slots(root, group);
  const units = new Map<Row, HTMLElement[]>();
  let owner: Row | undefined;
  for (const el of blocks) {
    const h = group.find((x) => el.contains(x.el));
    if (h) {
      owner = h;
      units.set(h, [el]);
      continue;
    }
    if (!owner) continue;
    const key = owner.key;
    if (
      rows.some((r) => r.entry && r.key === key && el.contains(r.el)) ||
      el.matches("pd-extra") ||
      /^(显示更多|查看更多|顯示更多|檢視更多|查看更多項目|더 보기|더보기|もっと表示する|Show more|暂无聊天|还没有聊天|没有聊天|尚無聊天|沒有聊天|目前沒有聊天|尚無對話|채팅 없음|채팅이 없습니다|아직 채팅이 없습니다|チャットはありません|No chats yet)$/i.test(
        label(el),
      )
    )
      units.get(owner)!.push(el);
    else owner = undefined;
  }
  if (!units.size) {
    existing.forEach((el) => el.remove());
    return;
  }
  for (const [h, blocks] of units)
    if (!h.layoutOnly && s.hidden?.[h.key])
      for (const block of blocks) block.dataset.pdFolded = "";
  const anchor = branch(first.el, root);
  const kept = new Set<HTMLElement>();
  function reuse(tag: string, id: string) {
    let el = existing.find(
      (e) => e.dataset.pdId === id && e.parentElement === root,
    );
    if (!el) {
      el = document.createElement(tag);
      el.dataset.pdId = id;
      anchor.before(el);
    }
    kept.add(el);
    return el;
  }
  const create = reuse("pd-create", "create");
  if (!create.dataset.pdTop) create.dataset.pdTop = tr("最上位に移動");
  if (!create.querySelector("[data-pd-new]") || (create as any)._state !== s) {
    (create as any)._state = s;
    const add = btn(
      tr("フォルダーを作成"),
      () => editor(s, save, { stillCurrent }),
      "M3 5h6l3 3h9v12H3zM12 11v6M9 14h6",
    );
    add.append(tr("フォルダーを作成"));
    add.dataset.pdNew = "";
    create.replaceChildren(add);
  }
  if (!s.folders.length) {
    create.querySelector(".pd-out")?.remove();
    existing.forEach((x) => {
      if (!kept.has(x)) x.remove();
    });
    for (const el of all(root, "[data-pd-flat]")) delete el.dataset.pdFlat;
    if (create.nextElementSibling !== anchor) anchor.before(create);
    return;
  }
  if (!create.querySelector(".pd-out")) {
    const outside = btn(
      tr("一覧に戻す"),
      () => {},
      "M4 10l5-5 5 5M9 5v9q0 4 4 4h7",
    );
    outside.title = tr("ここにドロップしてフォルダーの外へ移動");
    outside.append(tr("一覧に戻す"));
    outside.className = "pd-out";

    create.append(outside);
  }

  bindReorder(create, undefined, s, save);
  const sequence: HTMLElement[] = [create];
  const sorted = group.slice().sort((a, b) => rank(a.key) - rank(b.key));
  // Count unique saved project assignments, including descendants, excluding hidden items.
  // This is not a count from the ChatGPT backend; entries not loaded may still be registered.
  const counts = new Map<string, number>();
  for (const [key, id] of Object.entries(s.locations)) {
    if (s.hidden?.[key]) continue;
    for (const f of pathFor(s, id)) counts.set(f.id, (counts.get(f.id) || 0) + 1);
  }
  function descend(id: string, depth: number, hidden: boolean) {
    const siblings = s.folders.filter(f => f.parent === id).sort((a,b) => Number(!!b.starred) - Number(!!a.starred));
    for (const f of siblings) {
      const el = reuse("pd-folder", f.id);
      el.style.borderInlineStart = f.color ? "3px solid " + f.color : "";
      const sig = JSON.stringify([
        f.name,
        f.closed,
        f.parent,
        f.showLegacy,
        f.emoji,
        !!f.starred,
        counts.get(f.id) || 0,
      ]);
      if (folderSignatures.get(el) !== sig || (el as any)._state !== s) {
        folderSignatures.set(el, sig);
        (el as any)._state = s;
        const open = btn(
          f.name,
          () => {
            f.closed = !f.closed;
            save();
          },
          f.closed ? "M9 5l7 7-7 7" : "M5 9l7 7 7-7",
        );
        open.className = "pd-open";
        open.setAttribute("aria-expanded", String(!f.closed));
        const name = document.createElement("span");
        name.textContent = f.name;
        if (f.emoji) {
          const glyph = document.createElement("span");
          glyph.className = "pd-emoji";
          glyph.textContent = f.emoji;
          glyph.setAttribute("aria-hidden", "true");
          open.append(glyph);
        } else open.append(icon(folderIcon));
        if (f.starred) {
          const star = document.createElement("span");
          star.className = "pd-folder-star";
          star.textContent = "★";
          star.ariaLabel = tr("スター付き");
          open.append(star);
        }
        name.className = "pd-folder-name";
        open.append(name);
        const count = document.createElement("span");
        count.className = "pd-folder-count";
        count.textContent = String(counts.get(f.id) || 0);
        count.title = tr("登録済みプロジェクト数（サブフォルダーを含む・非表示を除く）");
        count.setAttribute("aria-label", count.title + ": " + count.textContent);
        open.append(count);
        el.replaceChildren(
          open,
          btn(
            tr("サブフォルダーを作成"),
            () => editor(s, save, { parent: f.id, stillCurrent }),
            "M12 5v14M5 12h14",
          ),
          btn(
            tr("フォルダーを編集"),
            () => editor(s, save, { edit: f, stillCurrent }),
            "M5 12h.5M12 12h.5M19 12h.5",
          ),
        );
      }

      bindReorder(el, f, s, save);
      indent(el, depth);
      if (hidden) el.dataset.pdFolded = "";
      sequence.push(el);
      descend(f.id, depth + 1, hidden || f.closed);
    }
    for (const h of sorted.filter((x) => (s.locations[x.key] || "") === id)) {
      const block = units.get(h) || [];
      const old = !h.layoutOnly && s.folders.find((f) => f.legacy === h.key && !f.showLegacy);
      const empty =
        old &&
        block.some((part) =>
          /暂无聊天|还没有聊天|没有聊天|尚無聊天|沒有聊天|目前沒有聊天|尚無對話|채팅 없음|채팅이 없습니다|아직 채팅이 없습니다|チャットはありません|チャットがありません|No chats yet/i.test(
            part.innerText,
          ),
        ) &&
        !rows.some((r) => r.key === h.key && r.entry);
      for (const el of block) {
        if (hidden || empty) el.dataset.pdFolded = "";
        sequence.push(el);
      }
      if (depth)
        for (const r of rows)
          if (r.key === h.key && r.section === h.section) indent(r.el, depth);
    }
  }
  descend("", 0, false);
  existing.forEach((x) => {
    if (!kept.has(x)) x.remove();
  });
  const used = new Set(sequence);
  const pos = blocks.findIndex((el) => used.has(el));
  const final = [
    ...blocks.slice(0, pos),
    ...sequence,
    ...blocks.slice(pos).filter((el) => !used.has(el)),
  ];
  root.dataset.pdFolderRoot = "";
  final.forEach((el, i) => {
    el.dataset.pdPlace = "";
    el.style.setProperty("--pd-place", String(i));
  });

  if (revealFolder) {
    const target = sequence.find((el) => el.dataset.pdId === revealFolder);
    if (target) {
      revealFolder = "";
      target.scrollIntoView({ block: "nearest", behavior: "instant" });
      target.animate(
        [
          { backgroundColor: "rgba(38,158,232,.32)" },
          { backgroundColor: "transparent" },
        ],
        { duration: 1300 },
      );
    }
  }
}
