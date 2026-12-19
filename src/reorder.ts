import { tr } from "./i18n";
import { Folder, State } from "./data";
let source = "", shiftPressed = false;
document.addEventListener("keydown", e => { if (e.isTrusted && e.key === "Shift") shiftPressed = true; }, true);
document.addEventListener("keyup", e => { if (e.isTrusted && e.key === "Shift") shiftPressed = false; }, true);
window.addEventListener("blur", () => { shiftPressed = false; });
function markNone() {
  for (const el of document.querySelectorAll("[data-pd-drop]"))
    el.removeAttribute("data-pd-drop");
}
function finish() {
  source = "";
  markNone();
  document.body.removeAttribute("data-pd-moving-folder");
}
function move(
  s: State,
  from: string,
  target: Folder | undefined,
  where: string,
  save: () => void,
) {
  const item = s.folders.find((f) => f.id === from);
  if (!item || target?.id === from) return;
  const parent = target ? (where === "inside" ? target.id : target.parent) : "";
  let ancestor = parent;
  while (ancestor) {
    if (ancestor === item.id) return;
    ancestor = s.folders.find((f) => f.id === ancestor)?.parent || "";
  }
  if (
    s.folders.some(
      (f) => f !== item && f.parent === parent && f.name === item.name,
    )
  ) {
    alert(
      tr("移動先に同名のフォルダーがあります。先に名前を変更してください。"),
    );
    return;
  }
  // Starred folders are an independent priority group. Reorder within that group.
  if (target && where !== "inside" && parent === item.parent && !!target.starred !== !!item.starred) return;
  const rest = s.folders.filter((f) => f !== item);
  const index =
    target && where !== "inside"
      ? rest.indexOf(target) + Number(where === "after")
      : rest.length;
  item.parent = parent;
  if (target && where === "inside") target.closed = false;
  rest.splice(index, 0, item);
  s.folders = rest;
  save();
}
export function bindReorder(
  el: HTMLElement,
  f: Folder | undefined,
  s: State,
  save: () => void,
) {
  const handle = el.querySelector<HTMLElement>(".pd-open");
  if (handle && f) {
    handle.draggable = true;
    handle.title =
      f.name +
      tr("（ドラッグで並べ替え、Shiftを押しながらドロップで中に移動）");
    handle.ondragstart = (e) => {
      if (!e.isTrusted) return;
      source = f.id;
      e.stopPropagation();
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = "move";
        // Do not copy a potentially confidential folder name outside Chrome.
        e.dataTransfer.setData("text/plain", "Project Dock");
      }
      document.body.dataset.pdMovingFolder = source;
    };
    handle.ondragend = finish;
    handle.onkeydown = (e) => {
      if (!e.isTrusted || !e.altKey || !["ArrowUp", "ArrowDown"].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      const siblings = s.folders.filter((t) => t.parent === f.parent && !!t.starred === !!f.starred);
      const down = e.key === "ArrowDown",
        dest = siblings[siblings.indexOf(f) + (down ? 1 : -1)];
      if (dest) move(s, f.id, dest, down ? "after" : "before", save);
    };
  }
  function spot(e: DragEvent) {
    if (!f) return "root";
    if (e.shiftKey || shiftPressed) return "inside";
    const box = el.getBoundingClientRect();
    const ratio = (e.clientY - box.top) / box.height;
    if (ratio < 0.4) return "before";
    if (ratio > 0.6) return "after";
    const previous = Array.from(
      document.querySelectorAll<HTMLElement>("pd-folder"),
    ).find((n) => n.dataset.pdId === source);
    return previous && previous.getBoundingClientRect().top < box.top
      ? "after"
      : "before";
  }
  // All handlers are replaced when ChatGPT updates the sidebar.
  el.ondragenter = (e) => {
    if (source && source !== f?.id) e.preventDefault();
  };
  el.ondragover = (e) => {
    if (!source) return;
    if (source === f?.id) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    const side = spot(e);
    if (el.dataset.pdDrop !== side) {
      markNone();
      el.dataset.pdDrop = side;
    }
  };
  el.ondragleave = (e) => {
    if (!source) return;
    if (!(e.relatedTarget instanceof Node && el.contains(e.relatedTarget)))
      delete el.dataset.pdDrop;
  };
  el.ondrop = (e) => {
    if (!e.isTrusted || !source) return;
    e.preventDefault();
    e.stopPropagation();
    const id = source,
      where = f && (e.shiftKey || shiftPressed) ? "inside" : el.dataset.pdDrop || spot(e);
    finish();
    move(s, id, f, where, save);
  };
}
