import { tr } from "./i18n";
import groups from "./catalog";
const titles = () => [
  tr("おすすめ"),
  tr("顔・感情"),
  tr("人・身体"),
  tr("動物・自然"),
  tr("食べ物"),
  tr("旅行・場所"),
  tr("活動"),
  tr("道具"),
  tr("記号"),
  tr("旗"),
];
const popular =
  "🧬 🔬 🧪 🧫 🐭 🐀 🧠 🫀 🎓 📚 📝 📊 💻 💡 🧵 📅 💰 🏦 💪 🏃 🏠 👪 🎯 ⭐".split(
    " ",
  );
const catalog = [popular, ...groups];
const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
export function validIcon(text: string) {
  return (
    typeof text === "string" &&
    text.length <= 64 &&
    [...segmenter.segment(text)].length === 1 &&
    /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u.test(text)
  );
}
function action(title: string, fn: () => void) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = title;
  b.onclick = fn;
  return b;
}
export function picker(initial = "", defaultGlyph = "📁") {
  const host = document.createElement("section");
  host.className = "pd-picker";
  const line = document.createElement("section");
  line.className = "pd-icon-line";
  const input = document.createElement("input");
  input.setAttribute("aria-label", tr("絵文字を入力"));
  input.placeholder = tr("絵文字を貼り付け");
  input.maxLength = 64;
  input.autocomplete = "off";
  input.value = initial;
  const panel = document.createElement("section");
  panel.hidden = true;
  const category = document.createElement("select");
  category.setAttribute("aria-label", tr("絵文字のカテゴリ"));
  titles().forEach((label, i) => category.add(new Option(label, String(i))));
  const grid = document.createElement("section");
  grid.className = "pd-grid";
  function choose(value: string) {
    input.value = value;
    sync();
    panel.hidden = true;
    preview.focus();
  }
  function populate() {
    grid.replaceChildren();
    for (const glyph of catalog[category.selectedIndex]) {
      const b = action(glyph, () => choose(glyph));
      b.setAttribute("aria-label", glyph);
      grid.append(b);
    }
    grid.scrollTop = 0;
    sync();
  }
  const preview = action("", () => {
    panel.hidden = !panel.hidden;
    if (!panel.hidden) populate();
    sync();
  });
  preview.title = tr("絵文字を選択");
  preview.setAttribute("aria-label", preview.title);
  preview.className = "pd-preview";
  function sync() {
    const v = input.value.trim();
    preview.textContent = validIcon(v) ? v : defaultGlyph;
    preview.setAttribute("aria-expanded", String(!panel.hidden));
    input.setCustomValidity(
      v && !validIcon(v) ? tr("絵文字を1つ入力してください。") : "",
    );
    for (const b of grid.querySelectorAll("button"))
      b.setAttribute("aria-pressed", String(b.textContent === v));
  }
  input.oninput = sync;
  category.onchange = populate;
  const reset = action(tr("標準に戻す"), () => choose(""));
  line.append(preview, input, reset);
  panel.append(category, grid);
  const label = document.createElement("button");
  label.type = "button";
  label.className = "pd-toggle";
  label.textContent = tr("絵文字を選択 ▾");
  label.onclick = () => preview.click();
  host.append(label, line, panel);
  sync();
  return {
    host,
    value: () => input.value.trim(),
    expand: () => preview.click(),
  };
}
