import { diag } from "./diagnose";
import { Row, label, rootSelector } from "./discover";

type Drop = { el: HTMLElement; folder?: string; row?: Row; after?: boolean };
type Session = {
  id: number;
  source: Row;
  activation: HTMLElement;
  x: number;
  y: number;
  startX: number;
  startY: number;
  active: boolean;
};
export function listenForProjects(
  rows: () => Row[],
  boundary: (
    key: string,
    target: Row,
  ) => { row: Row; after: boolean } | undefined,
  commit: (source: Row, drop: Drop, activation: HTMLElement) => void,
) {
  let session: Session | undefined,
    marker: HTMLElement | undefined,
    raf = 0,
    blockClick = false;
  const preview = document.createElement("pd-preview");
  preview.setAttribute("aria-hidden", "true");
  function identify(x: number, y: number): Drop | undefined {
    if (!session) return;
    // A floating drag preview can intercept elementFromPoint on release.
    const stack = document.elementsFromPoint(x, y);
    if (stack[0]?.closest("dialog,[role=menu]")) return;
    const target = stack.find((el) =>
      el.matches("pd-folder,pd-create,[data-pd-row]"),
    );
    if (target instanceof HTMLElement) {
      if (target.matches("pd-folder") && target.dataset.pdId)
        return { el: target, folder: target.dataset.pdId };
      if (target.matches("pd-create")) return { el: target, folder: "" };
    }
    const source = session.source;
    if (source.layoutOnly) return; // only explicit folder targets can verify a closed row
    const candidates = rows().filter(
      (r) =>
        !r.entry &&
        r.section === source.section &&
        r.el !== source.el &&
        r.el.querySelector("[data-pd-move]:not([hidden])"),
    );
    let row = target && candidates.find((r) => r.el.contains(target));
    // Accept the gap between adjacent rows, including the indented left gutter.
    if (!row && (!target || source.el.contains(target))) {
      const root = source.el.closest(rootSelector);
      if (root && stack.includes(root)) {
        row = candidates.find((r) => {
          const b = r.el.getBoundingClientRect();
          return (
            root.contains(r.el) &&
            b.height > 0 &&
            y >= b.top - 6 &&
            y <= b.bottom + 6
          );
        });
      }
    }
    if (row && row.key !== session.source.key) {
      const bound = boundary(session.source.key, row);
      if (bound) return { el: bound.row.el, ...bound };
      const box = row.el.getBoundingClientRect();
      const ratio = (y - box.top) / box.height;
      const after =
        ratio > 0.6 ||
        (ratio >= 0.4 &&
          session.source.el.getBoundingClientRect().top < box.top);
      return { el: row.el, row, after };
    }
  }
  function highlight(dest?: Drop) {
    if (marker && marker !== dest?.el) delete marker.dataset.pdTarget;
    marker = dest?.el;
    if (dest)
      dest.el.dataset.pdTarget = dest.row
        ? dest.after
          ? "after"
          : "before"
        : "folder";
  }
  function scroll() {
    const s = session;
    if (!s?.active) return;
    let node =
      document
        .elementFromPoint(s.x, s.y)
        ?.closest<HTMLElement>("pd-folder,pd-create,[data-pd-row],nav,aside") ||
      null;
    while (node && node !== document.body) {
      if (
        node.scrollHeight > node.clientHeight + 2 &&
        /auto|scroll/.test(getComputedStyle(node).overflowY)
      ) {
        const r = node.getBoundingClientRect();
        const speed = s.y < r.top + 28 ? -7 : s.y > r.bottom - 28 ? 7 : 0;
        if (speed) {
          node.scrollTop += speed;
          highlight(identify(s.x, s.y));
        }
        break;
      }
      node = node.parentElement;
    }
    raf = requestAnimationFrame(scroll);
  }
  function end() {
    if (session?.active) {
      blockClick = true;
      window.setTimeout(() => {
        blockClick = false;
      }, 300);
    }
    session = undefined;
    highlight();
    preview.remove();
    cancelAnimationFrame(raf);
    if (document.body) delete document.body.dataset.pdDragging;
  }
  // Observe before React's drag sensors; do not block ordinary click or menu events.
  window.addEventListener(
    "pointerdown",
    (e) => {
      if (session) end();
      blockClick = false;
      if (
        !e.isTrusted ||
        !e.isPrimary ||
        e.button !== 0 ||
        e.pointerType === "touch" ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.shiftKey ||
        !(e.target instanceof Element)
      )
        return;
      const target = e.target;
      const handle = target.closest("[data-pd-move]");
      if (!handle && !document.querySelector("pd-folder")) return;
      if (
        !handle &&
        target.closest(
          "pd-control,pd-folder,pd-create,dialog,[role=menu],input,select,textarea,[contenteditable=true]",
        )
      )
        return;
      // Native drag sensors can sit over the title as separate siblings.
      const root = target.closest(rootSelector);
      const stack = document.elementsFromPoint(e.clientX, e.clientY);
      const source = rows().find(
        (r) =>
          !r.entry &&
          (r.el.querySelector("[data-pd-move]:not([hidden])") ||
            (r.layoutOnly && (r.kind === "projects" || r.kind === "pinned" ||
              (r.kind === "unknown" && r.el.matches("[aria-expanded],[role=treeitem],[data-testid*=project]"))) &&
              r.el.ariaExpanded !== "true")) &&
          (r.el.contains(target) ||
            (root &&
              root.contains(r.el) &&
              stack.includes(r.el) &&
              r.el.parentElement?.contains(target))),
      );
      if (!source) return;
      const other = target.closest(
        'button,[role="button"],[aria-haspopup="menu"]',
      );
      if (
        !handle &&
        other &&
        other !== source.el &&
        !other.contains(source.el)
      ) {
        if (
          other.matches("[aria-haspopup]") ||
          (other.getBoundingClientRect().width < 60 &&
            !other.textContent?.trim())
        )
          return;
      }
      session = {
        source,
        activation: target instanceof HTMLElement && source.el.contains(target) ? target : source.el,
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
        active: false,
      };
      // Block known native drag sensors on an already identified draggable
      // wrapper, but allow normal native pointerdown on title-only rows.
      if (handle || (!source.layoutOnly && source.el.closest('[draggable="true"]')))
        e.stopImmediatePropagation();
    },
    true,
  );
  window.addEventListener(
    "mousedown",
    (e) => {
      if (session?.active && e.button === 0) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    true,
  );
  window.addEventListener(
    "dragstart",
    (e) => {
      if (session) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  window.addEventListener(
    "pointermove",
    (e) => {
      const s = session;
      if (!e.isTrusted || !s || s.id !== e.pointerId) return;
      if (!(e.buttons & 1)) {
        end();
        return;
      }
      s.x = e.clientX;
      s.y = e.clientY;
      if (!s.active) {
        if (Math.hypot(s.x - s.startX, s.y - s.startY) < 5) return;
        s.active = true;
        diag.drag.start++;
        document.body.dataset.pdDragging = "";
        preview.textContent = label(s.source.el);
        document.body.append(preview);
        if (
          document.body.hasPointerCapture?.(e.pointerId) === false &&
          e.isTrusted
        ) {
          try {
            document.body.setPointerCapture(e.pointerId);
          } catch {}
        }
        raf = requestAnimationFrame(scroll);
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      preview.style.left =
        Math.max(0, Math.min(s.x + 14, innerWidth - preview.offsetWidth - 4)) +
        "px";
      preview.style.top =
        Math.max(
          0,
          Math.min(s.y + 16, innerHeight - preview.offsetHeight - 4),
        ) + "px";
      highlight(identify(s.x, s.y));
    },
    true,
  );
  window.addEventListener(
    "pointerup",
    (e) => {
      if (!e.isTrusted || !session || session.id !== e.pointerId) return;
      if (!session.active) {
        end();
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      const dest = identify(e.clientX, e.clientY),
        source = session.source, activation=session.activation;
      const same = rows().some(r => r.el === source.el && r.nameKey === source.nameKey &&
        (r.key === source.key || (source.layoutOnly && !r.layoutOnly && source.key.startsWith("u:"))));
      end();
      if (dest && same) {
        diag.drag[dest.row ? "project" : "folder"]++;
        commit(source, dest, activation);
      } else diag.drag.miss++;
    },
    true,
  );
  window.addEventListener(
    "click",
    (e) => {
      if (blockClick && e.detail > 0) {
        blockClick = false;
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && session) {
        end();
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    true,
  );
  window.addEventListener("pointercancel", end, true);
  window.addEventListener("blur", end);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) end();
  });
}
