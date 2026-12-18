export const diag = {
  renders: 0,
  started: Date.now(),
  errors: 0,
  drag: { start: 0, folder: 0, project: 0, miss: 0 },
  samples: [] as {
    at: number;
    rows: number;
    widthDelta: number;
    axisSpread: number;
  }[],
};
const widths = new WeakMap<Element, number>();
export function sample() {
  let widthDelta = 0;
  const axes: number[] = [];
  for (const control of document.querySelectorAll("pd-control")) {
    const el = control.parentElement!;
    if (el.closest("main")) continue;
    const r = control.getBoundingClientRect();
    if (!r.width || r.bottom < 0 || r.top > innerHeight) continue;
    const title =
      el.querySelector(":scope > .truncate,:scope > span,:scope > div") || el;
    const width = title.getBoundingClientRect().width;
    widthDelta = Math.max(
      widthDelta,
      Math.abs(width - (widths.get(title) ?? width)),
    );
    widths.set(title, width);
    axes.push(r.right);
  }
  diag.samples.push({
    at: Date.now(),
    rows: axes.length,
    widthDelta,
    axisSpread: axes.length ? Math.max(...axes) - Math.min(...axes) : 0,
  });
  if (diag.samples.length > 60) diag.samples.shift();
}
let timer = 0;
export function diagnostics() {
  if (!timer) {
    timer = window.setInterval(() => {
      if (!document.hidden) sample();
    }, 500);
    window.setTimeout(() => {
      clearInterval(timer);
      timer = 0;
    }, 30000);
  }
  sample();
  return diag;
}
window.addEventListener("error", (e) => {
  if (e.filename?.startsWith("chrome-extension://" + chrome.runtime.id + "/"))
    diag.errors++;
});
