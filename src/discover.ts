import { project, chatId, Entry } from "./data";
export type Row = {
  el: HTMLElement;
  key: string;
  section?: number;
  kind?: string;
  entry?: Entry;
  nameKey?: string;
  fallbackKey?: string;
  owner?: Row;
  nativeParent?: HTMLElement | null;
  layoutOnly?: boolean;
  inferred?: boolean;
  evidencePending?: boolean;
};
export const rootSelector =
  '#stage-slideover-sidebar,#sidebar,[data-testid="sidebar"],[data-testid="sidebar-container"],nav,aside,[role=navigation],[aria-label*="サイドバー"],[aria-label*="sidebar" i],[aria-label*="侧边栏"],[aria-label*="側邊欄"],[aria-label*="사이드바"]';
export const all = (root: ParentNode, sel: string) =>
  Array.from(root.querySelectorAll<HTMLElement>(sel));
export const label = (el: HTMLElement) =>
  (el.innerText || el.ariaLabel || el.title || "").trim().split("\n")[0].trim();
const projectSelector =
  'a[href*="/project"],a[href*="/g/g-p-"],[data-project-id],[data-testid*="project"][role=button],button[data-testid*="project"],[aria-expanded],[role=treeitem],[role=button],button:not([aria-haspopup]),[data-sidebar-item]';
const chatSelector = 'a[href*="/c/"],[data-conversation-id],[data-thread-id]';
function local(el: HTMLElement) {
  return !el.closest(
    "pd-folder,pd-create,pd-control,pd-tabs,pd-extra,[role=menu],main article",
  );
}
export function readChat(el: HTMLElement): Entry | undefined {
  const url =
    el instanceof HTMLAnchorElement
      ? el.href
      : "https://chatgpt.com/c/" +
        (el.dataset.conversationId || el.dataset.threadId || "");
  let u: URL;
  try { u = new URL(url, location.origin); } catch { return; }
  if (
    u.origin !== location.origin ||
    !chatId(u.href) ||
    !/^\/(g\/g-p-[\w-]+\/)?c\/[\w-]+\/?$/.test(u.pathname)
  )
    return;
  return { name: label(el) || "ChatGPT", url: u.origin + u.pathname };
}
// Group labels can be plain text in the new sidebar. Limit fallback detection
// to the project and pinned groups, never to the navigation shortcuts above them.
function landmarks(root: HTMLElement) {
  const out: { el: HTMLElement; kind: string }[] = [];
  for (const el of all(
    root,
    "h1,h2,h3,h4,[role=heading],span,div,button,strong",
  )) {
    if (
      !local(el) ||
      !el.offsetWidth ||
      el.closest("a") ||
      el.childElementCount > 4
    )
      continue;
    const name = el.textContent?.trim() || el.ariaLabel?.trim() || "";
    if (
      !/^(项目|專案|項目|프로젝트|置顶|已置顶|釘選|已釘選|已固定|고정|고정됨|고정된 채팅|最近|最近使用|最近使用的項目|最近的项目|最近的項目|最近的聊天|最近聊天|最近使用的项目|最近的交談|聊天记录|聊天記錄|你的聊天|您的聊天|我的聊天|최근|최근 항목|최근 채팅|내 채팅|채팅 기록|プロジェクト|ピン留め|最近|最近の項目|最近のチャット|チャット履歴|あなたのチャット|Projects|Pinned|Recents?|Recent items|Recent chats|Your chats|History)$/i.test(
        name,
      )
    )
      continue;
    if (out.some((m) => m.el.contains(el))) continue;
    out.push({
      el,
      kind: /^(项目|專案|項目|프로젝트|プロジェクト|Projects)$/i.test(name)
        ? "projects"
        : /^(置顶|已置顶|釘選|已釘選|已固定|고정|고정됨|고정된 채팅|ピン留め|Pinned)$/i.test(
              name,
            )
          ? "pinned"
          : "other",
    });
  }
  return out;
}
function header(el: HTMLElement, kind: string) {
  if (
    /^(暂无聊天|还没有聊天|没有聊天|尚無聊天|沒有聊天|目前沒有聊天|尚無對話|채팅 없음|채팅이 없습니다|아직 채팅이 없습니다|チャットはありません|チャットがありません|No chats|No chats yet|No conversations yet)[。.]?$/i.test(
      label(el),
    )
  )
    return "";
  if (el instanceof HTMLAnchorElement) {
    if (el.origin !== location.origin) return "";
    return (
      project(el.pathname) ||
      (/^\/g\/g-p-[\w-]+\/?$/.test(el.pathname)
        ? "p:" + el.pathname.split("/")[2]
        : "")
    );
  }
  if (
    el.matches("[data-conversation-id],[data-thread-id]") ||
    el.closest("a,header,footer") ||
    el.querySelector(chatSelector + ',a[href*="/project"]')
  )
    return "";
  const name = label(el);
  if (
    !name ||
    /^(项目|專案|項目|프로젝트|置顶|已置顶|釘選|已釘選|已固定|고정|고정됨|고정된 채팅|最近|最近使用|最近使用的項目|最近的项目|最近的項目|最近的聊天|最近聊天|最近使用的项目|最近的交談|聊天记录|聊天記錄|你的聊天|您的聊天|我的聊天|최근|최근 항목|최근 채팅|내 채팅|채팅 기록|显示更多|查看更多|顯示更多|檢視更多|查看更多項目|더 보기|더보기|新项目|新建项目|创建项目|新增專案|新專案|建立專案|새 프로젝트|프로젝트 만들기|新聊天|新建聊天|新增聊天|새 채팅|聊天|채팅|搜索聊天|搜尋聊天|채팅 검색|更多|其他|기타|앱|应用|應用程式|Space|プラグイン|アプリ|GPTs?|新しいチャット|チャットを検索|もっと表示する|ピン留め|最近|最近の項目|最近のチャット|チャット履歴|あなたのチャット|Recent items|Recent chats|Your chats|History|チャット|その他|プロジェクト|新しいプロジェクト|プロジェクトを作成|Show more|Pinned|Recent[s]?|Projects|New project|More|Chats|New chat|Search chats)$/i.test(
      name,
    )
  )
    return "";
  const pid = el.closest<HTMLElement>("[data-project-id]")?.dataset.projectId;
  if (pid && /^g-p-[\w-]+$/.test(pid)) return "p:" + pid;
  if (kind === "other" || kind === "before") return "";
  const parent = el.parentElement;
  const next = el.nextElementSibling || parent?.nextElementSibling;
  const nested =
    parent &&
    !parent.matches(rootSelector) &&
    parent.querySelector(chatSelector) &&
    !parent.querySelector("h2,h3,[role=heading]") &&
    parent.querySelectorAll(
      "[aria-expanded]:not([aria-haspopup]),[role=treeitem]",
    ).length <= 1;
  const grouped =
    next?.matches("ol,ul,[role=group]") && next.querySelector(chatSelector);
  const explicit =
    /project/i.test(el.dataset.testid || "") || el.matches("[role=treeitem]");
  const candidate =
    el.matches(
      "[aria-expanded],[role=button],button,[data-sidebar-item],[tabindex]",
    ) || !!el.querySelector("svg:not(pd-control svg)");
  if (
    explicit ||
    (candidate &&
      (nested ||
        grouped ||
        kind === "projects" ||
        (kind === "pinned" && !!el.querySelector("svg:not(pd-control svg)"))))
  )
    return "n:" + name;
  return "";
}
export function findRows() {
  const rows: Row[] = [];
  const roots = all(document, rootSelector).filter(
    (el) =>
      !el.closest("main,article,[role=main]") &&
      el.getBoundingClientRect().width >= 170 &&
      el.getBoundingClientRect().height > 0,
  );
  for (const root of roots.filter(
    (el) => !roots.some((other) => other !== el && other.contains(el)),
  )) {
    const heads: Row[] = [];
    const marks = landmarks(root);
    const sectionOf = (el: HTMLElement) =>
      marks.reduce(
        (acc, m, i) =>
          m.el.compareDocumentPosition(el) & 4 && !m.el.contains(el) ? i : acc,
        -1,
      );
    const candidates = new Set(all(root, projectSelector + ", [tabindex]"));
    // Some project headers are divs with just a folder glyph and a text span.
    for (const icon of all(root, "svg")) {
      if (!local(icon) || icon.closest("a,button,[aria-haspopup=menu]"))
        continue;
      let row = icon.parentElement;
      while (row && row !== root && row.offsetHeight <= 64) {
        if (
          row.offsetWidth >= 120 &&
          label(row) &&
          !row.querySelector(chatSelector)
        ) {
          candidates.add(row);
          break;
        }
        row = row.parentElement;
      }
    }
    for (const el of [...candidates].sort((a, b) =>
      a.compareDocumentPosition(b) & 4 ? -1 : 1,
    )) {
      if (
        !local(el) ||
        el.offsetWidth < 45 ||
        el.offsetHeight > 72 ||
        heads.some((h) => h.el.contains(el))
      )
        continue;
      // Skip the whole section header, including its wrapper and action buttons.
      if (marks.some((m) => m.el.contains(el) || el.contains(m.el))) continue;
      const section = sectionOf(el);
      const kind =
        marks[section]?.kind ||
        (marks.some((m) => m.kind !== "other") ? "before" : "unknown");
      const key = header(el, kind);
      if (key) heads.push({
        el, key, section, kind, nativeParent: el.parentElement,
        nameKey: "n:" + label(el),
        fallbackKey: key.startsWith("n:") ? key : undefined,
      });
    }
    rows.push(...heads);
    const boundaries = all(root, "h2,h3,[role=heading],hr");
    const chats = all(root, chatSelector).filter(
      (el) =>
        local(el) && !el.querySelector('a[href*="/c/"]') && el.offsetWidth > 0,
    );
    for (const c of chats) {
      const entry = readChat(c);
      if (!entry) continue;
      const prev = heads
        .filter(
          (h) =>
            !!(
              h.el.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING
            ),
        )
        .at(-1);
      const fromUrl = new URL(entry.url).pathname.match(
        /^\/g\/(g-p-[\w-]+)\/c\//,
      )?.[1];
      let key = "";
      if (prev && prev.section === sectionOf(c)) {
        let group = prev.el.parentElement;
        while (group && group !== root && !group.contains(c))
          group = group.parentElement;
        const isolated =
          group &&
          group !== root &&
          heads.filter((h) => group!.contains(h.el)).length === 1 &&
          !group.querySelector("h2,h3,[role=heading]");
        const indent = (el: HTMLElement) =>
          el.getBoundingClientRect().left +
          parseFloat(getComputedStyle(el).paddingLeft);
        const indented = indent(c) - indent(prev.el) > 9;
        const boundary = boundaries.some(
          (el) =>
            prev.el.compareDocumentPosition(el) & 4 &&
            el.compareDocumentPosition(c) & 4,
        );
        const adjacent =
          group &&
          branch(prev.el, group).nextElementSibling === branch(c, group) &&
          branch(c, group).matches("ul,ol,[role=group]");
        if (
          !boundary &&
          (isolated || adjacent || (indented && !(fromUrl && prev.key.startsWith("n:")))) &&
          (!fromUrl || (prev.key.startsWith("n:") && prev.el.ariaExpanded !== "false") || prev.key === "p:" + fromUrl)
        )
          key = fromUrl ? "p:" + fromUrl : prev.key;
      }
      if (key) rows.push({ el: c, key, entry, section: sectionOf(c),
        owner: prev && prev.section === sectionOf(c) ? prev : undefined });
    }
    // An ID in a nested chat URL is stronger than a display name.
    for (const h of heads) {
      if (!h.key.startsWith("n:") || h.el.ariaExpanded === "false") continue;
      const next = heads[heads.indexOf(h) + 1];
      const members = rows.filter(
        (r) =>
          r.entry &&
          r.owner === h &&
          root.contains(r.el) &&
          r.section === h.section &&
          h.el.compareDocumentPosition(r.el) & 4 &&
          (!next || r.el.compareDocumentPosition(next.el) & 4),
      );
      const ids = new Set(
        members.map((r) => r.key).filter((k) => k.startsWith("p:")),
      );
      if (ids.size === 1) {
        const stable = [...ids][0];
        for (const member of members)
          if (member.key === h.key) member.key = stable;
        h.key = stable;
        h.inferred = true;
      }
    }
  }
  const key = project(location.pathname);
  if (key && rows.some(r => !r.entry && r.key === key))
    for (const el of all(document, 'main a[href*="/c/"]')) {
      if (!local(el) || el.closest("aside,nav,article,[contenteditable]"))
        continue;
      const entry = readChat(el);
      const explicit = entry && new URL(entry.url).pathname.match(/^\/g\/(g-p-[\w-]+)\/c\//)?.[1];
      if (entry && (explicit ? key === "p:" + explicit : rows.some(r => r.entry && r.key === key && chatId(r.entry.url) === chatId(entry.url)))) rows.push({ el, key, entry });
    }
  return rows;
}
// Group rows at the lowest common container so native wrappers stay intact.
export function branch(el: HTMLElement, root: HTMLElement) {
  while (el.parentElement && el.parentElement !== root) el = el.parentElement;
  return el;
}
export function common(els: HTMLElement[]) {
  let p = els[0]?.parentElement;
  while (p && !els.every((el) => p!.contains(el))) p = p.parentElement;
  return p;
}
