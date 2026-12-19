import { tr } from "./i18n";

// A single palette for folders and project icons. Empty retains the original
// native color; preset values are unchanged for existing saved settings.
const swatches = [
  ["標準の色", ""], ["レッド", "#ed5b52"], ["オレンジ", "#ed9135"],
  ["イエロー", "#ebc13b"], ["グリーン", "#28ac78"], ["ブルー", "#398be9"],
  ["パープル", "#9c76ea"], ["ピンク", "#e96398"],
] as const;

export function colors(initial = "", name = "フォルダーの色") {
  const host = document.createElement("section");
  host.className = "pd-colors";
  const caption = document.createElement("span");
  caption.textContent = tr(name);
  const group = document.createElement("div");
  group.className = "pd-palette";
  group.setAttribute("role", "group");
  group.ariaLabel = tr(name);
  const input = document.createElement("input");
  input.type = "color";
  input.ariaLabel = tr("色を選択");
  const hex = initial.toLowerCase();
  input.value = /^#[0-9a-f]{6}$/.test(hex) ? hex : "#398be9";
  let selected = swatches.some(([,value]) => value === hex) ? hex : "custom";
  if (!/^#[0-9a-f]{6}$/.test(hex)) selected = "";
  const options = [...swatches, ["任意の色", "custom"]] as const;
  const buttons = options.map(([title,value]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "pd-swatch";
    b.dataset.pdColor = value || "default";
    b.title = b.ariaLabel = tr(title);
    if (value && value !== "custom") b.style.setProperty("--pd-swatch", value);
    if (value === "custom") b.textContent = "＋";
    b.onclick = e => {
      if (!e.isTrusted) return;
      selected = value;
      if (value && value !== "custom") input.value = value;
      update();
      if (value === "custom") input.focus();
    };
    group.append(b);
    return b;
  });
  function update() {
    buttons.forEach((b,i) => b.setAttribute("aria-pressed", String(options[i][1] === selected)));
    input.hidden = selected !== "custom";
  }
  update();
  host.append(caption, group, input);
  return { host, value: () => selected === "custom" ? input.value : selected };
}
