import type { Row } from "./discover";
import type { State } from "./data";

// The native project label, href, event handlers, and SVG remain intact.
// Never use another project's appearance when the only identity is ambiguous.
export function appearanceAllowed(row: Row, rows: Row[], state: State) {
  return !row.entry && (row.key.startsWith("p:") ||
    (state.projectIds?.[row.key] !== null && rows.filter(r => !r.entry && r.key === row.key).length === 1));
}

function glyph(row: HTMLElement) {
  const box = row.getBoundingClientRect();
  const candidates = Array.from(row.querySelectorAll<SVGSVGElement>("svg")).filter(el => {
    if (el.closest("pd-control, [aria-haspopup], pd-appearance")) return false;
    const action = el.closest("button,a,[role=button]");
    if (action && action !== row && row.contains(action)) return false;
    const r = el.getBoundingClientRect();
    return r.width >= 12 && r.width <= 36 && r.height >= 12 && r.height <= 36 &&
      r.left >= box.left - 1 && r.right <= box.left + 85 &&
      getComputedStyle(el).visibility !== "hidden";
  });
  // Multiple leading SVGs may be chevron + icon. The last in visual order
  // is closest to the label. Do not touch a glyph inside an action button.
  return candidates.sort((a,b) => b.getBoundingClientRect().left - a.getBoundingClientRect().left)[0];
}

export function renderAppearance(rows: Row[], state: State) {
  // Executed only inside the existing observer-disconnected render transaction.
  // Reuse decorations, and remove only stale ones. No native text mutations.
  const kept = new Set<Element>(), glyphs = new Set<SVGSVGElement>();
  const spaced = new Set<HTMLElement>();
  function set(el: HTMLElement | SVGElement, property: string, value: string) {
    if (el.style.getPropertyValue(property) !== value)
      el.style.setProperty(property, value);
  }
  function clearSpace(el: HTMLElement) {
    if (!el.hasAttribute("data-pd-icon-space")) return;
    delete el.dataset.pdIconSpace;
    el.style.removeProperty("--pd-icon-padding");
  }
  for (const r of rows) {
    if (!appearanceAllowed(r, rows, state)) continue;
    const style = state.projectAppearance?.[r.key];
    if (!style || !r.el.getClientRects().length) continue;
    const icon = glyph(r.el);
    if (icon) clearSpace(r.el);
    if (icon && !style.emoji && style.color) {
      glyphs.add(icon);
      if (icon.dataset.pdGlyph !== "color") icon.dataset.pdGlyph = "color";
      set(icon, "--pd-glyph-color", style.color);
      continue;
    }
    let mark = r.el.querySelector<HTMLElement>(":scope > pd-appearance");
    if (!mark) {
      mark = document.createElement("pd-appearance");
      mark.setAttribute("aria-hidden", "true");
      r.el.append(mark);
    }
    kept.add(mark);
    if (style.emoji) {
      if (mark.dataset.emoji !== style.emoji) mark.dataset.emoji = style.emoji;
    } else delete mark.dataset.emoji;
    if (style.color) set(mark, "--pd-glyph-color", style.color);
    else mark.style.removeProperty("--pd-glyph-color");
    const box = r.el.getBoundingClientRect();
    if (icon) {
      const at = icon.getBoundingClientRect();
      set(mark, "left", (at.left - box.left - r.el.clientLeft + at.width / 2) + "px");
      glyphs.add(icon);
      if (icon.dataset.pdGlyph !== "replaced") icon.dataset.pdGlyph = "replaced";
      icon.style.removeProperty("--pd-glyph-color");
    } else {
      // No reliable SVG: reserve an independent slot rather than cover text.
      const existing = r.el.style.getPropertyValue("--pd-icon-padding");
      const pad = existing ? parseFloat(existing) - 25 :
        (parseFloat(getComputedStyle(r.el).paddingLeft) || 0);
      spaced.add(r.el);
      if (!r.el.hasAttribute("data-pd-icon-space")) r.el.dataset.pdIconSpace = "";
      set(r.el, "--pd-icon-padding", (pad + 25) + "px");
      set(mark, "left", (pad + 10) + "px");
    }
  }
  for (const old of document.querySelectorAll("pd-appearance"))
    if (!kept.has(old)) old.remove();
  for (const el of document.querySelectorAll<SVGSVGElement>("[data-pd-glyph]")) {
    if (glyphs.has(el)) continue;
    el.removeAttribute("data-pd-glyph");
    el.style.removeProperty("--pd-glyph-color");
  }
  for (const el of document.querySelectorAll<HTMLElement>("[data-pd-icon-space]"))
    if (!spaced.has(el)) clearSpace(el);
}
