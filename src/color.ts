import { tr } from "./i18n";

export function colors(initial = "", name = "フォルダーの色") {
  const host = document.createElement("section");
  host.className = "pd-colors";
  const select = document.createElement("select");
  select.ariaLabel = tr(name);
  const label = document.createElement("label");
  label.textContent = tr(name);
  const input = document.createElement("input");
  input.type = "color";
  input.ariaLabel = tr("色を選択");
  for (const [title, hex] of [
    ["標準の色", ""], ["ブルー", "#398be9"], ["グリーン", "#28ac78"],
    ["オレンジ", "#ed9135"], ["パープル", "#9c76ea"],
    ["ピンク", "#e96398"], ["レッド", "#ed5b52"],
  ]) select.add(new Option(tr(title), hex));
  select.add(new Option(tr("任意の色"), "custom"));
  const hex = initial.toLowerCase();
  input.value = /^#[0-9a-f]{6}$/.test(hex) ? hex : "#398be9";
  select.value = Array.from(select.options).some(o => o.value === hex) ? hex : "custom";
  if (hex === "custom") select.value = "";
  function update() {
    input.hidden = select.value !== "custom";
    if (select.value && select.value !== "custom") input.value = select.value;
  }
  select.onchange = update;
  update();
  label.append(select);
  host.append(label, input);
  return { host, value: () => select.value === "custom" ? input.value : select.value };
}
