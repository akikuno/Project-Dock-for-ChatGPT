// Use the sidebar and the native action strip. Never observe the decorated
// title or use its changing width as input to its own padding.
const sidebar =
  'nav,aside,[role="navigation"],#stage-slideover-sidebar,#sidebar,[data-testid="sidebar"],[data-testid="sidebar-container"]';
type Layout = {
  el: HTMLElement;
  root: HTMLElement | null;
  parent: HTMLElement;
  actions: HTMLElement[];
};
let layouts: Layout[] = [];
const watched = new Set<HTMLElement>();
const observer = new ResizeObserver(place);
function place() {
  const axes = new Map<HTMLElement, number>();
  const pending = new Map<HTMLElement, [string, string]>();
  for (const { el, root, parent, actions } of layouts) {
    if (!el.isConnected) continue;
    let inset = 72,
      anchor = "";
    if (root) {
      let axis = axes.get(root);
      if (axis === undefined) {
        const box = root.getBoundingClientRect();
        axis =
          box.left +
          root.clientLeft +
          root.clientWidth -
          (parseFloat(getComputedStyle(root).paddingRight) || 0) -
          81;
        axes.set(root, axis);
      }
      // Anchor the icons from the left. A shortened link cannot push them left.
      const rect = el.getBoundingClientRect();
      if (rect.width) anchor = axis - rect.left - el.clientLeft + "px";
      let edge = axis + 81;
      if (parent !== root) {
        const frame = parent.getBoundingClientRect();
        if (frame.width > 0 && Math.abs(frame.right - edge) <= 81)
          edge =
            frame.right -
            (parseFloat(getComputedStyle(parent).paddingRight) || 0);
      }
      for (const action of actions) {
        const box = action.getBoundingClientRect();
        if (box.width > 0 && box.width <= 80 && Math.abs(box.right - edge) < 8)
          edge = box.left;
      }
      inset = Math.max(0, Math.min(96, edge - axis));
    }
    pending.set(el, [inset + "px", anchor]);
  }
  for (const [el, [inset, anchor]] of pending) {
    if (el.style.getPropertyValue("--pd-inset") !== inset)
      el.style.setProperty("--pd-inset", inset);
    if (el.style.getPropertyValue("--pd-axis") !== anchor)
      el.style.setProperty("--pd-axis", anchor);
  }
}
export function syncPositions(els: HTMLElement[]) {
  const next = new Set(els);
  for (const { el } of layouts)
    if (!next.has(el)) {
      el.style.removeProperty("--pd-inset");
      el.style.removeProperty("--pd-axis");
    }
  const wanted = new Set<HTMLElement>();
  layouts = els.map((el) => {
    const parent = el.parentElement!;
    const root = el.closest<HTMLElement>(sidebar);
    if (root) {
      wanted.add(root);
      if (!next.has(parent)) wanted.add(parent);
    }
    const actions: HTMLElement[] = [];
    if (
      parent !== root &&
      getComputedStyle(parent).flexDirection === "row" &&
      getComputedStyle(parent).display.includes("flex")
    ) {
      for (
        let sibling = el.nextElementSibling;
        sibling;
        sibling = sibling.nextElementSibling
      ) {
        if (
          !(sibling instanceof HTMLElement) ||
          sibling.matches("pd-control,[data-pd-row],pd-folder,pd-create") ||
          ["absolute", "fixed"].includes(getComputedStyle(sibling).position)
        )
          continue;
        actions.unshift(sibling);
        wanted.add(sibling);
      }
    }
    return { el, parent, root, actions };
  });
  for (const el of watched)
    if (!wanted.has(el)) {
      observer.unobserve(el);
      watched.delete(el);
    }
  for (const el of wanted)
    if (!watched.has(el)) {
      watched.add(el);
      observer.observe(el, { box: "border-box" });
    }
  place();
}
