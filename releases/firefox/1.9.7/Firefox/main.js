"use strict";
(() => {
  const visitDrive = () => browser.runtime.sendMessage("pdDriveVisit").catch(()=>{});
  visitDrive();
  window.addEventListener("online", visitDrive);
  // src/appearance.js
  function appearanceAllowed(row, rows2, state2) {
    return !row.entry && !row.layoutOnly && row.key.startsWith("p:");
  }
  function glyph(row) {
    const box = row.getBoundingClientRect();
    const candidates = Array.from(row.querySelectorAll("svg")).filter((el) => {
      if (el.closest("pd-control, [aria-haspopup], pd-appearance")) return false;
      const action2 = el.closest("button,a,[role=button]");
      if (action2 && action2 !== row && row.contains(action2)) return false;
      const r = el.getBoundingClientRect();
      return r.width >= 12 && r.width <= 36 && r.height >= 12 && r.height <= 36 && r.left >= box.left - 1 && r.right <= box.left + 85 && getComputedStyle(el).visibility !== "hidden";
    });
    return candidates.sort((a, b) => b.getBoundingClientRect().left - a.getBoundingClientRect().left)[0];
  }
  // Only the project landing route identifies the project. Never infer it from title text.
  function projectHeadingGlyph(rows2, key) {
    const title = document.querySelector('main h1,main [role=heading][aria-level="1"]') || document.querySelector('main h2');
    if (!title || title.closest('article,dialog,nav,[role=dialog]')) return;
    // A lower-level heading may belong to Files or another section. The route
    // supplies the ID; use the verified row only as a secondary title check.
    if (title.matches("h2") && !rows2.some(r => !r.entry && !r.layoutOnly &&
        r.key === key && label(r.el) === title.innerText.trim())) return;
    const heading = title.getBoundingClientRect();
    if (!heading.width || !heading.height) return;
    // The icon button can precede the title or its wrapper, or be inside the title.
    const roots = [title, title.previousElementSibling, title.parentElement?.previousElementSibling];
    const icons = [];
    for (const root of roots) {
      if (!root || root.closest('article,nav,aside,form,dialog')) continue;
      const candidates = root.matches('svg') ? [root] : root.querySelectorAll('svg');
      if (root !== title && candidates.length > 1) continue;
      for (const svg of candidates) {
        if (svg.closest('a,nav,article,pd-tabs,[role=menu]')) continue;
        const box = svg.getBoundingClientRect();
        const gap = heading.left - box.right;
        if (box.width < 32 || box.width > 88 || Math.abs(box.width - box.height) > 4 ||
            Math.abs(box.top + box.height/2 - heading.top - heading.height/2) > 22 ||
            (root === title ? Math.abs(box.left - heading.left) > 12 : gap < -2 || gap > 36) ||
            getComputedStyle(svg).visibility !== 'visible') continue;
        icons.push(svg);
      }
    }
    if (icons.length === 1 && icons[0].parentElement instanceof HTMLElement) return icons[0];
  }
  function renderAppearance(rows2, state2) {
    const kept = /* @__PURE__ */ new Set(), glyphs = /* @__PURE__ */ new Set();
    const spaced = /* @__PURE__ */ new Set();
    function set(el, property, value) {
      if (el.style.getPropertyValue(property) !== value)
        el.style.setProperty(property, value);
    }
    function clearSpace(el) {
      if (!el.hasAttribute("data-pd-icon-space")) return;
      delete el.dataset.pdIconSpace;
      el.style.removeProperty("--pd-icon-padding");
    }
    for (const r of rows2) {
      if (!appearanceAllowed(r, rows2, state2)) continue;
      const style = state2.projectAppearance?.[r.key];
      if (!style || !r.el.getClientRects().length) continue;
      const icon2 = glyph(r.el);
      if (icon2) clearSpace(r.el);
      if (icon2 && !style.emoji && style.color) {
        glyphs.add(icon2);
        if (icon2.dataset.pdGlyph !== "color") icon2.dataset.pdGlyph = "color";
        set(icon2, "--pd-glyph-color", style.color);
        continue;
      }
      let mark = r.el.querySelector(":scope > pd-appearance");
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
      if (icon2) {
        const at = icon2.getBoundingClientRect();
        set(mark, "left", at.left - box.left - r.el.clientLeft + at.width / 2 + "px");
        glyphs.add(icon2);
        if (icon2.dataset.pdGlyph !== "replaced") icon2.dataset.pdGlyph = "replaced";
        icon2.style.removeProperty("--pd-glyph-color");
      } else {
        const existing = r.el.style.getPropertyValue("--pd-icon-padding");
        const pad = existing ? parseFloat(existing) - 25 : parseFloat(getComputedStyle(r.el).paddingLeft) || 0;
        spaced.add(r.el);
        if (!r.el.hasAttribute("data-pd-icon-space")) r.el.dataset.pdIconSpace = "";
        set(r.el, "--pd-icon-padding", pad + 25 + "px");
        set(mark, "left", pad + 10 + "px");
      }
    }
    const key = project(location.pathname);
    const appearance = key && !state2.hidden?.[key] && state2.projectAppearance?.[key];
    const icon = appearance && projectHeadingGlyph(rows2, key);
    const host = icon?.parentElement;
    for (const old of document.querySelectorAll("[data-pd-heading-host]"))
      if (old !== host || !appearance.emoji) delete old.dataset.pdHeadingHost;
    if (icon && (appearance.emoji || appearance.color)) {
      glyphs.add(icon);
      const mode = appearance.emoji ? "heading-emoji" : "heading-color";
      if (icon.dataset.pdGlyph !== mode) icon.dataset.pdGlyph = mode;
      if (!appearance.emoji) set(icon, "--pd-glyph-color", appearance.color);
      else {
        icon.style.removeProperty("--pd-glyph-color");
        if (getComputedStyle(host).position === "static") host.dataset.pdHeadingHost = "";
        let mark = host.querySelector(":scope > pd-appearance[data-pd-heading]");
        if (!mark) {
          mark = document.createElement("pd-appearance");
          mark.dataset.pdHeading = "";
          mark.setAttribute("aria-hidden", "true");
          host.append(mark);
        }
        kept.add(mark);
        if (mark.dataset.emoji !== appearance.emoji) mark.dataset.emoji = appearance.emoji;
        if (appearance.color) set(mark, "--pd-glyph-color", appearance.color);
        else mark.style.removeProperty("--pd-glyph-color");
        const at = icon.getBoundingClientRect(), box = host.getBoundingClientRect();
        set(mark, "left", at.left - box.left - host.clientLeft + host.scrollLeft + "px");
        set(mark, "top", at.top - box.top - host.clientTop + host.scrollTop + "px");
        set(mark, "--pd-size", at.width + "px");
      }
    }
    for (const old of document.querySelectorAll("pd-appearance"))
      if (!kept.has(old)) old.remove();
    for (const el of document.querySelectorAll("[data-pd-glyph]")) {
      if (glyphs.has(el)) continue;
      el.removeAttribute("data-pd-glyph");
      el.style.removeProperty("--pd-glyph-color");
    }
    for (const el of document.querySelectorAll("[data-pd-icon-space]"))
      if (!spaced.has(el)) clearSpace(el);
  }

  // src/local.js
  async function request(op, arg) {
    const r = await browser.runtime.sendMessage({ localVault: op, arg });
    if (!r?.ok) throw Error("Project Dock locked or unavailable");
    return r.value;
  }
  var local = {
    get: (keys) => request("get", keys),
    set: (values) => request("set", values)
  };

  // src/messages.js
  var messages = {
    "\u3055\u3089\u306B\u8AAD\u307F\u8FBC\u3080": ["Load more", "\u52A0\u8F7D\u66F4\u591A", "\u8F09\u5165\u66F4\u591A", "\uB354 \uBD88\uB7EC\uC624\uAE30"],
    "\u8AAD\u307F\u8FBC\u307F\u4E2D\u2026": ["Loading\u2026", "\u52A0\u8F7D\u4E2D\u2026", "\u8F09\u5165\u4E2D\u2026", "\uBD88\uB7EC\uC624\uB294 \uC911\u2026"],
    "\u4E00\u6642\u79FB\u52D5\u3057\u307E\u3057\u305F\u3002\u3053\u306E\u753B\u9762\u3067\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3092\u958B\u3044\u3066ID\u3092\u78BA\u8A8D\u3067\u304D\u308B\u3068\u4FDD\u5B58\u3055\u308C\u307E\u3059\u3002": ["Moved temporarily. Open it here to save once its ID is verified.", "\u5DF2\u4E34\u65F6\u79FB\u52A8\u3002\u5728\u6B64\u6253\u5F00\u9879\u76EE\u5E76\u786E\u8BA4 ID \u540E\u4FDD\u5B58\u3002", "\u5DF2\u66AB\u6642\u79FB\u52D5\u3002\u5728\u6B64\u958B\u555F\u5C08\u6848\u4E26\u78BA\u8A8D ID \u5F8C\u5132\u5B58\u3002", "\uC784\uC2DC \uC774\uB3D9\uD588\uC2B5\uB2C8\uB2E4. \uC5EC\uAE30\uC11C \uD504\uB85C\uC81D\uD2B8\uB97C \uC5F4\uC5B4 ID\uAC00 \uD655\uC778\uB418\uBA74 \uC800\uC7A5\uB429\uB2C8\uB2E4."],
    "\u30AF\u30EA\u30C3\u30AF\u307E\u305F\u306FEnter\u3067\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3092\u958B\u304F": ["Click or press Enter to open a project", "\u70B9\u51FB\u6216\u6309 Enter \u6253\u5F00\u9879\u76EE", "\u9EDE\u9078\u6216\u6309 Enter \u958B\u555F\u5C08\u6848", "\uD074\uB9AD\uD558\uAC70\uB098 Enter \uD0A4\uB97C \uB20C\uB7EC \uD504\uB85C\uC81D\uD2B8 \uC5F4\uAE30"],
    "\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3092\u958B\u3051\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u30B5\u30A4\u30C9\u30D0\u30FC\u3067\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Could not open this project. Check the sidebar.", "\u65E0\u6CD5\u6253\u5F00\u9879\u76EE\uFF0C\u8BF7\u68C0\u67E5\u4FA7\u8FB9\u680F\u3002", "\u7121\u6CD5\u958B\u555F\u5C08\u6848\uFF0C\u8ACB\u6AA2\u67E5\u5074\u908A\u6B04\u3002", "\uD504\uB85C\uC81D\uD2B8\uB97C \uC5F4 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4. \uC0AC\uC774\uB4DC\uBC14\uB97C \uD655\uC778\uD558\uC138\uC694."],
    "\u8AAD\u307F\u8FBC\u307F\u6E08\u307F\u306E\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u306B\u4E00\u81F4\u3059\u308B\u3082\u306E\u304C\u3042\u308A\u307E\u305B\u3093\u3002\u30B5\u30A4\u30C9\u30D0\u30FC\u306E\u300C\u3082\u3063\u3068\u8868\u793A\u3059\u308B\u300D\u3082\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["No matching loaded projects. Check Show more in the sidebar.", "\u5DF2\u52A0\u8F7D\u7684\u9879\u76EE\u4E2D\u6CA1\u6709\u5339\u914D\u9879\u3002\u8BF7\u67E5\u770B\u4FA7\u8FB9\u680F\u7684\u201C\u663E\u793A\u66F4\u591A\u201D\u3002", "\u5DF2\u8F09\u5165\u7684\u5C08\u6848\u4E2D\u6C92\u6709\u76F8\u7B26\u9805\u76EE\u3002\u8ACB\u67E5\u770B\u5074\u908A\u6B04\u7684\u300C\u986F\u793A\u66F4\u591A\u300D\u3002", "\uBD88\uB7EC\uC628 \uD504\uB85C\uC81D\uD2B8 \uC911 \uC77C\uCE58\uD558\uB294 \uD56D\uBAA9\uC774 \uC5C6\uC2B5\uB2C8\uB2E4. \uC0AC\uC774\uB4DC\uBC14\uC758 \uB354\uBCF4\uAE30\uB97C \uD655\uC778\uD558\uC138\uC694."],
    "ID\u672A\u78BA\u8A8D\u306E\u305F\u3081\u4E00\u6642\u7684\u306A\u79FB\u52D5\u3067\u3059\u3002\u4FDD\u5B58\u3059\u308B\u306B\u306F\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3092\u958B\u3044\u3066\u518D\u5EA6\u79FB\u52D5\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Temporary move. Open the project and move it again to save.", "\u56E0 ID \u672A\u786E\u8BA4\uFF0C\u6B64\u6B21\u79FB\u52A8\u4E3A\u4E34\u65F6\u79FB\u52A8\u3002\u8BF7\u6253\u5F00\u9879\u76EE\u540E\u91CD\u65B0\u79FB\u52A8\u4EE5\u4FDD\u5B58\u3002", "\u56E0 ID \u672A\u78BA\u8A8D\uFF0C\u6B64\u6B21\u79FB\u52D5\u70BA\u66AB\u6642\u79FB\u52D5\u3002\u8ACB\u958B\u555F\u5C08\u6848\u5F8C\u91CD\u65B0\u79FB\u52D5\u4EE5\u5132\u5B58\u3002", "ID \uBBF8\uD655\uC778\uC73C\uB85C \uC784\uC2DC \uC774\uB3D9\uD588\uC2B5\uB2C8\uB2E4. \uC800\uC7A5\uD558\uB824\uBA74 \uD504\uB85C\uC81D\uD2B8\uB97C \uC5F4\uACE0 \uB2E4\uC2DC \uC774\uB3D9\uD558\uC138\uC694."],
    "ID\u672A\u78BA\u8A8D\u306E\u305F\u3081\u4E00\u6642\u7684\u306A\u4E26\u3079\u66FF\u3048\u3067\u3059\u3002\u4FDD\u5B58\u3059\u308B\u306B\u306F\u4E21\u65B9\u3092\u958B\u3044\u3066\u4E26\u3079\u66FF\u3048\u3066\u304F\u3060\u3055\u3044\u3002": ["Temporary order. To save it, open both projects and reorder them again.", "\u672A\u80FD\u786E\u8BA4 ID\uFF0C\u6392\u5E8F\u4EC5\u4E34\u65F6\u751F\u6548\u3002\u8BF7\u5C55\u5F00\u4E24\u4E2A\u9879\u76EE\u540E\u91CD\u65B0\u6392\u5E8F\u4EE5\u4FDD\u5B58\u3002", "\u672A\u80FD\u78BA\u8A8D ID\uFF0C\u6392\u5E8F\u50C5\u66AB\u6642\u751F\u6548\u3002\u8ACB\u5C55\u958B\u5169\u500B\u5C08\u6848\u5F8C\u91CD\u65B0\u6392\u5E8F\u4EE5\u5132\u5B58\u3002", "ID\uB97C \uD655\uC778\uD560 \uC218 \uC5C6\uC5B4 \uC784\uC2DC\uB85C \uC815\uB82C\uD588\uC2B5\uB2C8\uB2E4. \uC800\uC7A5\uD558\uB824\uBA74 \uB450 \uD504\uB85C\uC81D\uD2B8\uB97C \uC5F4\uACE0 \uB2E4\uC2DC \uC815\uB82C\uD558\uC138\uC694."],
    "\u304A\u3059\u3059\u3081": ["Favorites", "\u63A8\u8350", "\u63A8\u85A6", "\uCD94\uCC9C"],
    "\u9854\u30FB\u611F\u60C5": ["Smileys & emotions", "\u8868\u60C5\u4E0E\u60C5\u611F", "\u8868\u60C5\u8207\u60C5\u611F", "\uD45C\uC815\uACFC \uAC10\uC815"],
    "\u4EBA\u30FB\u8EAB\u4F53": ["People & body", "\u4EBA\u7269\u4E0E\u8EAB\u4F53", "\u4EBA\u7269\u8207\u8EAB\u9AD4", "\uC0AC\uB78C\uACFC \uC2E0\uCCB4"],
    "\u52D5\u7269\u30FB\u81EA\u7136": ["Animals & nature", "\u52A8\u7269\u4E0E\u81EA\u7136", "\u52D5\u7269\u8207\u81EA\u7136", "\uB3D9\uBB3C\uACFC \uC790\uC5F0"],
    "\u98DF\u3079\u7269": ["Food & drink", "\u7F8E\u98DF\u4E0E\u996E\u54C1", "\u98DF\u7269\u8207\u98F2\u6599", "\uC74C\uC2DD\uACFC \uC74C\uB8CC"],
    "\u65C5\u884C\u30FB\u5834\u6240": ["Travel & places", "\u65C5\u884C\u4E0E\u5730\u70B9", "\u65C5\u904A\u8207\u5730\u9EDE", "\uC5EC\uD589\uACFC \uC7A5\uC18C"],
    "\u6D3B\u52D5": ["Activities", "\u6D3B\u52A8", "\u6D3B\u52D5", "\uD65C\uB3D9"],
    "\u9053\u5177": ["Objects", "\u7269\u54C1", "\u7269\u54C1", "\uC0AC\uBB3C"],
    "\u8A18\u53F7": ["Symbols", "\u7B26\u53F7", "\u7B26\u865F", "\uAE30\uD638"],
    "\u65D7": ["Flags", "\u65D7\u5E1C", "\u65D7\u5E5F", "\uAE43\uBC1C"],
    "\u7D75\u6587\u5B57\u3092\u5165\u529B": ["Enter emoji", "\u8F93\u5165\u8868\u60C5\u7B26\u53F7", "\u8F38\u5165\u8868\u60C5\u7B26\u865F", "\uC774\uBAA8\uC9C0 \uC785\uB825"],
    "\u7D75\u6587\u5B57\u3092\u8CBC\u308A\u4ED8\u3051": ["Paste emoji", "\u7C98\u8D34\u8868\u60C5\u7B26\u53F7", "\u8CBC\u4E0A\u8868\u60C5\u7B26\u865F", "\uC774\uBAA8\uC9C0 \uBD99\uC5EC\uB123\uAE30"],
    "\u7D75\u6587\u5B57\u306E\u30AB\u30C6\u30B4\u30EA": ["Emoji category", "\u8868\u60C5\u5206\u7C7B", "\u8868\u60C5\u985E\u5225", "\uC774\uBAA8\uC9C0 \uBD84\uB958"],
    "\u7D75\u6587\u5B57\u3092\u9078\u629E": ["Choose emoji", "\u9009\u62E9\u8868\u60C5", "\u9078\u64C7\u8868\u60C5\u7B26\u865F", "\uC774\uBAA8\uC9C0 \uC120\uD0DD"],
    "\u7D75\u6587\u5B57\u30921\u3064\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Enter one emoji.", "\u8BF7\u8F93\u5165\u4E00\u4E2A\u8868\u60C5\u7B26\u53F7\u3002", "\u8ACB\u8F38\u5165\u4E00\u500B\u8868\u60C5\u7B26\u865F\u3002", "\uC774\uBAA8\uC9C0\uB97C \uD558\uB098\uB9CC \uC785\uB825\uD558\uC138\uC694."],
    "\u6A19\u6E96\u306B\u623B\u3059": ["Reset", "\u6062\u590D\u9ED8\u8BA4", "\u9084\u539F\u9810\u8A2D\u503C", "\uAE30\uBCF8\uAC12\uC73C\uB85C"],
    "\u7D75\u6587\u5B57\u3092\u9078\u629E \u25BE": ["Choose emoji \u25BE", "\u9009\u62E9\u8868\u60C5 \u25BE", "\u9078\u64C7\u8868\u60C5\u7B26\u865F \u25BE", "\uC774\uBAA8\uC9C0 \uC120\uD0DD \u25BE"],
    "\u30D5\u30A9\u30EB\u30C0\u30FC\u306B\u79FB\u52D5": ["Move to folder", "\u79FB\u81F3\u6587\u4EF6\u5939", "\u79FB\u81F3\u8CC7\u6599\u593E", "\uD3F4\uB354\uB85C \uC774\uB3D9"],
    "\u30D5\u30A9\u30EB\u30C0\u30FC\u3092\u7DE8\u96C6": ["Edit folder", "\u7F16\u8F91\u6587\u4EF6\u5939", "\u7DE8\u8F2F\u8CC7\u6599\u593E", "\uD3F4\uB354 \uD3B8\uC9D1"],
    "\u30D5\u30A9\u30EB\u30C0\u30FC\u3092\u4F5C\u6210": ["New folder", "\u65B0\u5EFA\u6587\u4EF6\u5939", "\u65B0\u589E\u8CC7\u6599\u593E", "\uC0C8 \uD3F4\uB354"],
    "\u30D5\u30A9\u30EB\u30C0\u30FC\u540D\uFF08\u4F8B\uFF1A\u7814\u7A76\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\uFF09": ["Folder name (e.g. Research)", "\u6587\u4EF6\u5939\u540D\u79F0\uFF08\u5982\u7814\u7A76\uFF09", "\u8CC7\u6599\u593E\u540D\u7A31\uFF08\u5982\u7814\u7A76\uFF09", "\uD3F4\uB354 \uC774\uB984(\uC608: \uC5F0\uAD6C)"],
    "\u79FB\u52D5\u5148": ["Destination", "\u76EE\u6807\u4F4D\u7F6E", "\u76EE\u7684\u5730", "\uC774\uB3D9\uD560 \uC704\uCE58"],
    "\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u4E00\u89A7\uFF08\u30D5\u30A9\u30EB\u30C0\u30FC\u306E\u5916\uFF09": ["Projects (outside folders)", "\u9879\u76EE\u5217\u8868\uFF08\u6587\u4EF6\u5939\u5916\uFF09", "\u5C08\u6848\u6E05\u55AE\uFF08\u8CC7\u6599\u593E\u5916\uFF09", "\uD504\uB85C\uC81D\uD2B8 \uBAA9\uB85D(\uD3F4\uB354 \uBC16)"],
    "\uFF0B \u65B0\u3057\u3044\u30D5\u30A9\u30EB\u30C0\u30FC\u3092\u4F5C\u6210": ["\uFF0B New folder", "\uFF0B \u65B0\u5EFA\u6587\u4EF6\u5939", "\uFF0B \u65B0\u589E\u8CC7\u6599\u593E", "\uFF0B \uC0C8 \uD3F4\uB354"],
    "\u30AD\u30E3\u30F3\u30BB\u30EB": ["Cancel", "\u53D6\u6D88", "\u53D6\u6D88", "\uCDE8\uC18C"],
    "\u79FB\u52D5": ["Move", "\u79FB\u52A8", "\u79FB\u52D5", "\uC774\uB3D9"],
    "\u4FDD\u5B58": ["Save", "\u4FDD\u5B58", "\u5132\u5B58", "\uC800\uC7A5"],
    "\u4F5C\u6210": ["Create", "\u521B\u5EFA", "\u5EFA\u7ACB", "\uB9CC\uB4E4\uAE30"],
    "\u8868\u793A\u540D\uFF08\u7A7A\u6B04\u3067\u5143\u306E\u540D\u524D\uFF09": ["Display name (blank for original)", "\u663E\u793A\u540D\u79F0\uFF08\u7559\u7A7A\u4F7F\u7528\u539F\u540D\uFF09", "\u986F\u793A\u540D\u7A31\uFF08\u7559\u7A7A\u4F7F\u7528\u539F\u540D\uFF09", "\uD45C\uC2DC \uC774\uB984(\uBE44\uC6CC \uB450\uBA74 \uC6D0\uB798 \uC774\uB984 \uC0AC\uC6A9)"],
    "\u8868\u793A\u540D": ["Display name", "\u663E\u793A\u540D\u79F0", "\u986F\u793A\u540D\u7A31", "\uD45C\uC2DC \uC774\uB984"],
    " \u4E00\u89A7\u304B\u3089\u975E\u8868\u793A\uFF08\u691C\u7D22\u304B\u3089\u623B\u305B\u307E\u3059\uFF09": [" Hide from list (restore via search)", " \u4ECE\u5217\u8868\u9690\u85CF\uFF08\u53EF\u901A\u8FC7\u641C\u7D22\u6062\u590D\uFF09", " \u5F9E\u6E05\u55AE\u96B1\u85CF\uFF08\u53EF\u900F\u904E\u641C\u5C0B\u9084\u539F\uFF09", " \uBAA9\uB85D\uC5D0\uC11C \uC228\uAE30\uAE30(\uAC80\uC0C9\uC73C\uB85C \uBCF5\uC6D0)"],
    "\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u306E\u6574\u7406": ["Organize project", "\u6574\u7406\u9879\u76EE", "\u6574\u7406\u5C08\u6848", "\uD504\uB85C\uC81D\uD2B8 \uC815\uB9AC"],
    "\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u304C\u66F4\u65B0\u3055\u308C\u307E\u3057\u305F\u3002\u958B\u304D\u76F4\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["The project has changed. Reopen this dialog.", "\u9879\u76EE\u5DF2\u66F4\u65B0\uFF0C\u8BF7\u91CD\u65B0\u6253\u5F00\u6B64\u5BF9\u8BDD\u6846\u3002", "\u5C08\u6848\u5DF2\u66F4\u65B0\uFF0C\u8ACB\u91CD\u65B0\u958B\u555F\u6B64\u5C0D\u8A71\u6846\u3002", "\uD504\uB85C\uC81D\uD2B8\uAC00 \uBCC0\uACBD\uB418\uC5C8\uC2B5\uB2C8\uB2E4. \uC774 \uCC3D\uC744 \uB2E4\uC2DC \uC5EC\uC138\uC694."],
    "\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u306E\u30A2\u30A4\u30B3\u30F3\u3068\u8272": ["Project icon and color", "\u9879\u76EE\u56FE\u6807\u548C\u989C\u8272", "\u5C08\u6848\u5716\u793A\u8207\u984F\u8272", "\uD504\uB85C\uC81D\uD2B8 \uC544\uC774\uCF58 \uBC0F \uC0C9\uC0C1"],
    "\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u306E\u8272": ["Project color", "\u9879\u76EE\u989C\u8272", "\u5C08\u6848\u984F\u8272", "\uD504\uB85C\uC81D\uD2B8 \uC0C9\uC0C1"],
    "\u4EFB\u610F\u306E\u8272": ["Custom color", "\u81EA\u5B9A\u4E49\u989C\u8272", "\u81EA\u8A02\u984F\u8272", "\uC0AC\uC6A9\uC790 \uC9C0\uC815 \uC0C9\uC0C1"],
    "\u8272\u3092\u9078\u629E": ["Choose color", "\u9009\u62E9\u989C\u8272", "\u9078\u64C7\u984F\u8272", "\uC0C9\uC0C1 \uC120\uD0DD"],
    "\u7D75\u6587\u5B57\u3092\u8A2D\u5B9A\u3057\u305F\u5834\u5408\u3001\u8272\u306F\u30A2\u30A4\u30B3\u30F3\u306E\u80CC\u666F\u306B\u53CD\u6620\u3055\u308C\u307E\u3059\u3002": ["When using an emoji, the color is applied to its background.", "\u4F7F\u7528\u8868\u60C5\u7B26\u53F7\u65F6\uFF0C\u989C\u8272\u5E94\u7528\u4E8E\u56FE\u6807\u80CC\u666F\u3002", "\u4F7F\u7528\u8868\u60C5\u7B26\u865F\u6642\uFF0C\u984F\u8272\u5957\u7528\u81F3\u5716\u793A\u80CC\u666F\u3002", "\uC774\uBAA8\uC9C0\uB97C \uC0AC\uC6A9\uD558\uBA74 \uC0C9\uC0C1\uC774 \uC544\uC774\uCF58 \uBC30\uACBD\uC5D0 \uC801\uC6A9\uB429\uB2C8\uB2E4."],
    "\u30D5\u30A9\u30EB\u30C0\u30FC\u306E\u8272": ["Folder color", "\u6587\u4EF6\u5939\u989C\u8272", "\u8CC7\u6599\u593E\u984F\u8272", "\uD3F4\uB354 \uC0C9\uC0C1"],
    "\u6A19\u6E96\u306E\u8272": ["Default", "\u9ED8\u8BA4", "\u9810\u8A2D", "\uAE30\uBCF8"],
    "\u30A4\u30A8\u30ED\u30FC": ["Yellow", "\u9EC4\u8272", "\u9EC3\u8272", "\uB178\uB791"],
    "\u30D6\u30EB\u30FC": ["Blue", "\u84DD\u8272", "\u85CD\u8272", "\uD30C\uB791"],
    "\u30B0\u30EA\u30FC\u30F3": ["Green", "\u7EFF\u8272", "\u7DA0\u8272", "\uCD08\uB85D"],
    "\u30AA\u30EC\u30F3\u30B8": ["Orange", "\u6A59\u8272", "\u6A58\u8272", "\uC8FC\uD669"],
    "\u30D1\u30FC\u30D7\u30EB": ["Purple", "\u7D2B\u8272", "\u7D2B\u8272", "\uBCF4\uB77C"],
    "\u30D4\u30F3\u30AF": ["Pink", "\u7C89\u8272", "\u7C89\u7D05\u8272", "\uBD84\uD64D"],
    "\u30EC\u30C3\u30C9": ["Red", "\u7EA2\u8272", "\u7D05\u8272", "\uBE68\uAC15"],
    " \u65E7\u7248\u306E\u7A7A\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3082\u4E00\u89A7\u306B\u8868\u793A": [" Show empty projects from older versions", " \u663E\u793A\u65E7\u7248\u7684\u7A7A\u9879\u76EE", " \u986F\u793A\u820A\u7248\u7684\u7A7A\u5C08\u6848", " \uC774\uC804 \uBC84\uC804\uC758 \uBE48 \uD504\uB85C\uC81D\uD2B8 \uD45C\uC2DC"],
    "\u30D5\u30A9\u30EB\u30C0\u30FC\u3092\u524A\u9664": ["Delete folder", "\u5220\u9664\u6587\u4EF6\u5939", "\u522A\u9664\u8CC7\u6599\u593E", "\uD3F4\uB354 \uC0AD\uC81C"],
    "\u3053\u306E\u30D5\u30A9\u30EB\u30C0\u30FC\u3092\u524A\u9664\u3057\u3001\u4E2D\u8EAB\u30921\u3064\u4E0A\u306E\u968E\u5C64\u306B\u623B\u3057\u307E\u3059\u3002\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3068\u30C1\u30E3\u30C3\u30C8\u306F\u6B8B\u308A\u307E\u3059\u3002": ["Delete this folder and move its contents up one level? Projects and chats will be kept.", "\u5220\u9664\u6B64\u6587\u4EF6\u5939\u5E76\u5C06\u5185\u5BB9\u79FB\u81F3\u4E0A\u4E00\u7EA7\uFF1F\u9879\u76EE\u548C\u804A\u5929\u5C06\u4FDD\u7559\u3002", "\u522A\u9664\u6B64\u8CC7\u6599\u593E\u4E26\u5C07\u5167\u5BB9\u79FB\u81F3\u4E0A\u4E00\u5C64\uFF1F\u5C08\u6848\u548C\u804A\u5929\u6703\u4FDD\u7559\u3002", "\uD3F4\uB354\uB97C \uC0AD\uC81C\uD558\uACE0 \uB0B4\uC6A9\uC744 \uD55C \uB2E8\uACC4 \uC704\uB85C \uC62E\uAE38\uAE4C\uC694? \uD504\uB85C\uC81D\uD2B8\uC640 \uCC44\uD305\uC740 \uC720\uC9C0\uB429\uB2C8\uB2E4."],
    "\u30D5\u30A9\u30EB\u30C0\u30FC\u540D\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044": ["Enter a folder name.", "\u8BF7\u8F93\u5165\u6587\u4EF6\u5939\u540D\u79F0\u3002", "\u8ACB\u8F38\u5165\u8CC7\u6599\u593E\u540D\u7A31\u3002", "\uD3F4\uB354 \uC774\uB984\uC744 \uC785\uB825\uD558\uC138\uC694."],
    "\u540C\u3058\u5834\u6240\u306B\u540C\u540D\u306E\u30D5\u30A9\u30EB\u30C0\u30FC\u304C\u3042\u308A\u307E\u3059": ["A folder with this name already exists here.", "\u6B64\u5904\u5DF2\u6709\u540C\u540D\u6587\u4EF6\u5939\u3002", "\u9019\u88E1\u5DF2\u6709\u540C\u540D\u8CC7\u6599\u593E\u3002", "\uC5EC\uAE30\uC5D0 \uAC19\uC740 \uC774\uB984\uC758 \uD3F4\uB354\uAC00 \uC788\uC2B5\uB2C8\uB2E4."],
    "\u4E00\u89A7\u306B\u623B\u3059": ["To root", "\u79FB\u5230\u9876\u5C42", "\u79FB\u81F3\u9802\u5C64", "\uCD5C\uC0C1\uC704\uB85C"],
    "\u3053\u3053\u306B\u30C9\u30ED\u30C3\u30D7\u3057\u3066\u30D5\u30A9\u30EB\u30C0\u30FC\u306E\u5916\u3078\u79FB\u52D5": ["Drop here to move out of the folder", "\u62D6\u5230\u6B64\u5904\u79FB\u51FA\u6587\u4EF6\u5939", "\u62D6\u66F3\u5230\u9019\u88E1\u79FB\u51FA\u8CC7\u6599\u593E", "\uC5EC\uAE30\uC5D0 \uB193\uC544 \uD3F4\uB354 \uBC16\uC73C\uB85C \uC774\uB3D9"],
    "\u30B5\u30D6\u30D5\u30A9\u30EB\u30C0\u30FC\u3092\u4F5C\u6210": ["New subfolder", "\u65B0\u5EFA\u5B50\u6587\u4EF6\u5939", "\u65B0\u589E\u5B50\u8CC7\u6599\u593E", "\uD558\uC704 \uD3F4\uB354 \uB9CC\uB4E4\uAE30"],
    "\u8A2D\u5B9A\u3092\u4FDD\u5B58\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u30BF\u30D6\u3092\u518D\u8AAD\u307F\u8FBC\u307F\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Could not save settings. Reload this tab.", "\u65E0\u6CD5\u4FDD\u5B58\u8BBE\u7F6E\u3002\u8BF7\u5237\u65B0\u6B64\u6807\u7B7E\u9875\u3002", "\u7121\u6CD5\u5132\u5B58\u8A2D\u5B9A\u3002\u8ACB\u91CD\u65B0\u8F09\u5165\u6B64\u5206\u9801\u3002", "\uC124\uC815\uC744 \uC800\uC7A5\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4. \uD0ED\uC744 \uC0C8\uB85C\uACE0\uCE68\uD558\uC138\uC694."],
    "\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u5185\u306E\u56FA\u5B9A\u3092\u89E3\u9664": ["Unpin from project", "\u53D6\u6D88\u9879\u76EE\u5185\u7F6E\u9876", "\u53D6\u6D88\u5C08\u6848\u5167\u91D8\u9078", "\uD504\uB85C\uC81D\uD2B8 \uACE0\uC815 \uD574\uC81C"],
    "\u3053\u306E\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u5185\u3060\u3051\u3067\u4E0A\u90E8\u306B\u56FA\u5B9A": ["Pin to the top of this project only", "\u4EC5\u5728\u6B64\u9879\u76EE\u5185\u7F6E\u9876", "\u50C5\u5728\u6B64\u5C08\u6848\u5167\u91D8\u9078", "\uC774 \uD504\uB85C\uC81D\uD2B8\uC5D0\uC11C\uB9CC \uC0C1\uB2E8\uC5D0 \uACE0\uC815"],
    "\u30B9\u30BF\u30FC\u3092\u5916\u3059": ["Remove star", "\u53D6\u6D88\u661F\u6807", "\u79FB\u9664\u661F\u865F", "\uBCC4\uD45C \uD574\uC81C"],
    "\u30B9\u30BF\u30FC\u3092\u4ED8\u3051\u308B": ["Add star", "\u6DFB\u52A0\u661F\u6807", "\u52A0\u4E0A\u661F\u865F", "\uBCC4\uD45C \uCD94\uAC00"],
    "\u4E0A\u90E8\u306B\u56FA\u5B9A": ["Pinned", "\u7F6E\u9876", "\u5DF2\u91D8\u9078", "\uACE0\uC815\uB428"],
    "\u30EA\u30F3\u30AF": ["Links", "\u94FE\u63A5", "\u9023\u7D50", "\uB9C1\uD06C"],
    "\u56FA\u5B9A\u89E3\u9664": ["Unpin", "\u53D6\u6D88\u7F6E\u9876", "\u53D6\u6D88\u91D8\u9078", "\uACE0\uC815 \uD574\uC81C"],
    "\u524A\u9664": ["Delete", "\u5220\u9664", "\u522A\u9664", "\uC0AD\uC81C"],
    "\u30EA\u30F3\u30AF\u3092\u524A\u9664\u3057\u307E\u3059\u304B\uFF1F": ["Delete this link?", "\u5220\u9664\u6B64\u94FE\u63A5\uFF1F", "\u522A\u9664\u6B64\u9023\u7D50\uFF1F", "\uB9C1\uD06C\uB97C \uC0AD\uC81C\uD560\uAE4C\uC694?"],
    "\uFF0B \u30EA\u30F3\u30AF\u3092\u8FFD\u52A0": ["\uFF0B Add link", "\uFF0B \u6DFB\u52A0\u94FE\u63A5", "\uFF0B \u65B0\u589E\u9023\u7D50", "\uFF0B \uB9C1\uD06C \uCD94\uAC00"],
    "URL\uFF08https \u307E\u305F\u306F http\uFF09": ["URL (https or http)", "\u7F51\u5740\uFF08https \u6216 http\uFF09", "\u7DB2\u5740\uFF08https \u6216 http\uFF09", "URL(https \uB610\uB294 http)"],
    "URL\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044": ["Check the URL.", "\u8BF7\u68C0\u67E5\u7F51\u5740\u3002", "\u8ACB\u6AA2\u67E5\u7DB2\u5740\u3002", "URL\uC744 \uD655\uC778\uD558\uC138\uC694."],
    "\u30EA\u30F3\u30AF\u540D": ["Link name", "\u94FE\u63A5\u540D\u79F0", "\u9023\u7D50\u540D\u7A31", "\uB9C1\uD06C \uC774\uB984"],
    "\u30C1\u30E3\u30C3\u30C8\u540D\u306E\u53F3\u306B\u3042\u308B\u4E38\u3044\u30D4\u30F3\u3092\u62BC\u3059\u3068\u3001\u3053\u3053\u306B\u8868\u793A\u3055\u308C\u307E\u3059\u3002": ["Click the round pin next to a chat to show it here.", "\u70B9\u51FB\u804A\u5929\u540D\u79F0\u53F3\u4FA7\u7684\u5706\u5934\u56FE\u9489\u5373\u53EF\u5728\u6B64\u663E\u793A\u3002", "\u9EDE\u9078\u804A\u5929\u540D\u7A31\u53F3\u5074\u7684\u5713\u982D\u5716\u91D8\u5373\u53EF\u5728\u9019\u88E1\u986F\u793A\u3002", "\uCC44\uD305 \uC774\uB984 \uC624\uB978\uCABD\uC758 \uB465\uADFC \uD540\uC744 \uB204\uB974\uBA74 \uC5EC\uAE30\uC5D0 \uD45C\uC2DC\uB429\uB2C8\uB2E4."],
    "\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u5185\u306B\u56FA\u5B9A": ["Pin in project", "\u5728\u9879\u76EE\u5185\u7F6E\u9876", "\u5728\u5C08\u6848\u5167\u91D8\u9078", "\uD504\uB85C\uC81D\uD2B8\uC5D0 \uACE0\uC815"],
    "\u79FB\u52D5\u5148\u306B\u540C\u540D\u306E\u30D5\u30A9\u30EB\u30C0\u30FC\u304C\u3042\u308A\u307E\u3059\u3002\u5148\u306B\u540D\u524D\u3092\u5909\u66F4\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["A folder with this name already exists there. Rename it first.", "\u76EE\u6807\u4F4D\u7F6E\u5DF2\u6709\u540C\u540D\u6587\u4EF6\u5939\uFF0C\u8BF7\u5148\u91CD\u547D\u540D\u3002", "\u76EE\u7684\u5730\u5DF2\u6709\u540C\u540D\u8CC7\u6599\u593E\uFF0C\u8ACB\u5148\u91CD\u65B0\u547D\u540D\u3002", "\uAC19\uC740 \uC774\uB984\uC758 \uD3F4\uB354\uAC00 \uC788\uC2B5\uB2C8\uB2E4. \uBA3C\uC800 \uC774\uB984\uC744 \uBCC0\uACBD\uD558\uC138\uC694."],
    "\uFF08\u30C9\u30E9\u30C3\u30B0\u3067\u4E26\u3079\u66FF\u3048\u3001Shift\u3092\u62BC\u3057\u306A\u304C\u3089\u30C9\u30ED\u30C3\u30D7\u3067\u4E2D\u306B\u79FB\u52D5\uFF09": [" (Drag to reorder. Shift-drop to nest.)", "\uFF08\u62D6\u52A8\u6392\u5E8F\uFF0C\u6309\u4F4FShift\u653E\u5165\u6587\u4EF6\u5939\uFF09", "\uFF08\u62D6\u66F3\u6392\u5E8F\uFF0C\u6309\u4F4FShift\u653E\u5165\u8CC7\u6599\u593E\uFF09", " (\uB4DC\uB798\uADF8\uB85C \uC815\uB82C, Shift\uB97C \uB204\uB978 \uCC44 \uB193\uC544 \uC548\uC73C\uB85C \uC774\uB3D9)"],
    "\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3092\u691C\u7D22": ["Search projects", "\u641C\u7D22\u9879\u76EE", "\u641C\u5C0B\u5C08\u6848", "\uD504\uB85C\uC81D\uD2B8 \uAC80\uC0C9"],
    "\u9589\u3058\u308B": ["Close", "\u5173\u95ED", "\u95DC\u9589", "\uB2EB\uAE30"],
    "\u4E00\u62EC\u79FB\u52D5\u5148": ["Move selected projects to", "\u6279\u91CF\u79FB\u52A8\u5230", "\u6279\u6B21\u79FB\u81F3", "\uC77C\uAD04 \uC774\uB3D9 \uC704\uCE58"],
    "\u8907\u6570\u9078\u629E": ["Select multiple", "\u591A\u9009", "\u591A\u9078", "\uC5EC\uB7EC \uAC1C \uC120\uD0DD"],
    "\u9078\u629E\u3092\u7D42\u4E86": ["Done", "\u7ED3\u675F\u9009\u62E9", "\u7D50\u675F\u9078\u53D6", "\uC120\uD0DD \uC644\uB8CC"],
    "{n}\u4EF6\u3092\u79FB\u52D5": ["Move ({n})", "\u79FB\u52A8{n}\u9879", "\u79FB\u52D5{n}\u9805", "{n}\uAC1C \uC774\uB3D9"],
    "{n}\u65E5\u524D\u306B\u8868\u793A": ["Days since last view: {n}", "{n}\u5929\u524D\u67E5\u770B", "{n}\u5929\u524D\u6AA2\u8996", "{n}\uC77C \uC804\uC5D0 \uBD04"],
    "\u672C\u65E5\u8868\u793A": ["Viewed today", "\u4ECA\u5929\u67E5\u770B", "\u4ECA\u5929\u6AA2\u8996", "\uC624\uB298 \uBD04"],
    "\u518D\u8868\u793A": ["Show again", "\u91CD\u65B0\u663E\u793A", "\u91CD\u65B0\u986F\u793A", "\uB2E4\uC2DC \uD45C\uC2DC"],
    " \u30FB ": [" \xB7 ", " \xB7 ", " \xB7 ", " \xB7 "],
    "\u8A72\u5F53\u3059\u308B\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u304C\u3042\u308A\u307E\u305B\u3093": ["No matching projects", "\u672A\u627E\u5230\u5339\u914D\u7684\u9879\u76EE", "\u627E\u4E0D\u5230\u7B26\u5408\u7684\u5C08\u6848", "\uC77C\uCE58\uD558\uB294 \uD504\uB85C\uC81D\uD2B8 \uC5C6\uC74C"],
    "\u691C\u7D22\uFF08Alt+Shift+K\uFF09": ["Search (Alt+Shift+K)", "\u641C\u7D22\uFF08Alt+Shift+K\uFF09", "\u641C\u5C0B\uFF08Alt+Shift+K\uFF09", "\uAC80\uC0C9(Alt+Shift+K)"],
    "\u691C\u7D22": ["Search", "\u641C\u7D22", "\u641C\u5C0B", "\uAC80\uC0C9"],
    "\u4E00\u62EC\u958B\u9589": ["Expand or collapse all", "\u5168\u90E8\u5C55\u5F00\u6216\u6298\u53E0", "\u5168\u90E8\u5C55\u958B\u6216\u6536\u5408", "\uBAA8\uB450 \uD3BC\uCE58\uAE30 \uB610\uB294 \uC811\uAE30"],
    "\u5168\u3066\u9589\u3058\u308B": ["Collapse", "\u5168\u6536\u8D77", "\u5168\u6536\u5408", "\uBAA8\uB450 \uC811\uAE30"],
    "\u5168\u3066\u958B\u304F": ["Expand", "\u5168\u5C55\u5F00", "\u5168\u5C55\u958B", "\uBAA8\uB450 \uD3BC\uCE58\uAE30"],
    "\u691C\u51FA\u3057\u305F\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8 ": ["Projects: ", "\u9879\u76EE\u6570 ", "\u5C08\u6848\u6578 ", "\uD504\uB85C\uC81D\uD2B8 "],
    "\u4EF6\u3001\u5BFE\u8C61\u30C1\u30E3\u30C3\u30C8 ": [" \xB7 Chats: ", " \xB7 \u804A\u5929\u6570 ", " \xB7 \u804A\u5929\u6578 ", " \xB7 \uCC44\uD305 "],
    "\u4EF6": ["", "", "", ""],
    "\u5BFE\u8C61\u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093\u3002\u30B5\u30A4\u30C9\u30D0\u30FC\u3067\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3092\u5C55\u958B\u3057\u3001\u518D\u8AAD\u307F\u8FBC\u307F\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["No projects found. Expand Projects in the sidebar and reload.", "\u672A\u627E\u5230\u9879\u76EE\u3002\u8BF7\u5C55\u5F00\u4FA7\u8FB9\u680F\u7684\u9879\u76EE\u5E76\u5237\u65B0\u3002", "\u627E\u4E0D\u5230\u5C08\u6848\u3002\u8ACB\u5C55\u958B\u5074\u908A\u6B04\u7684\u5C08\u6848\u4E26\u91CD\u65B0\u8F09\u5165\u3002", "\uC0AC\uC774\uB4DC\uBC14\uC5D0\uC11C \uD504\uB85C\uC81D\uD2B8\uB97C \uD3BC\uCE58\uACE0 \uC0C8\uB85C\uACE0\uCE68\uD558\uC138\uC694."],
    "ChatGPT\u306E\u30BF\u30D6\u3092\u958B\u3044\u3066\u518D\u8AAD\u307F\u8FBC\u307F\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Open a ChatGPT tab and reload it.", "\u8BF7\u6253\u5F00ChatGPT\u6807\u7B7E\u9875\u5E76\u5237\u65B0\u3002", "\u8ACB\u958B\u555FChatGPT\u5206\u9801\u4E26\u91CD\u65B0\u8F09\u5165\u3002", "ChatGPT \uD0ED\uC744 \uC5F4\uACE0 \uC0C8\uB85C\uACE0\uCE68\uD558\uC138\uC694."],
    "Firefox\u540C\u671F\u7528\u306E\u4FDD\u5B58\u9818\u57DF\u306B\u30D5\u30A9\u30EB\u30C0\u30FC": ["Folders in Firefox sync: ", "Firefox\u540C\u6B65\u6587\u4EF6\u5939\u6570 ", "Firefox\u540C\u6B65\u8CC7\u6599\u593E\u6578 ", "Firefox \uB3D9\uAE30\uD654 \uD3F4\uB354 \uC218 "],
    "\u4EF6\u3002\u624B\u52D5\u9806\u3068\u30B9\u30BF\u30FC\u306F\u6700\u65B0\u306E\u7DE8\u96C6\u3092\u512A\u5148\u3057\u307E\u3059\u3002\u5404PC\u3067Firefox\u306E\u62E1\u5F35\u6A5F\u80FD\u306E\u540C\u671F\u3092\u30AA\u30F3\u306B\u3057\u3066\u304F\u3060\u3055\u3044\u3002": [". Latest edits to order and stars take priority. Enable extension sync on each computer.", "\u3002\u6392\u5E8F\u548C\u661F\u6807\u4EE5\u6700\u65B0\u4FEE\u6539\u4E3A\u51C6\u3002\u8BF7\u5728\u5404\u53F0\u7535\u8111\u542F\u7528\u6269\u5C55\u7A0B\u5E8F\u540C\u6B65\u3002", "\u3002\u6392\u5E8F\u8207\u661F\u865F\u4EE5\u6700\u65B0\u4FEE\u6539\u70BA\u6E96\u3002\u8ACB\u5728\u5404\u53F0\u96FB\u8166\u555F\u7528\u64F4\u5145\u529F\u80FD\u540C\u6B65\u3002", "\uAC1C. \uC21C\uC11C\uC640 \uBCC4\uD45C\uB294 \uCD5C\uC2E0 \uBCC0\uACBD\uC774 \uC6B0\uC120\uB429\uB2C8\uB2E4. \uAC01 PC\uC5D0\uC11C \uD655\uC7A5 \uD504\uB85C\uADF8\uB7A8 \uB3D9\uAE30\uD654\uB97C \uCF1C\uC138\uC694."],
    "\u540C\u671F\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u7AEF\u672B\u306E\u8A2D\u5B9A\u306F\u4FDD\u6301\u3057\u3066\u3044\u307E\u3059\u3002": ["Sync failed. Local settings are intact.", "\u540C\u6B65\u5931\u8D25\uFF0C\u672C\u673A\u8BBE\u7F6E\u5DF2\u4FDD\u7559\u3002", "\u540C\u6B65\u5931\u6557\uFF0C\u5DF2\u4FDD\u7559\u672C\u6A5F\u8A2D\u5B9A\u3002", "\uB3D9\uAE30\uD654 \uC2E4\uD328. \uB85C\uCEEC \uC124\uC815\uC740 \uC720\uC9C0\uB429\uB2C8\uB2E4."],
    "\u540C\u671F\u72B6\u6CC1\u3092\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002": ["Could not check sync status.", "\u65E0\u6CD5\u83B7\u53D6\u540C\u6B65\u72B6\u6001\u3002", "\u7121\u6CD5\u53D6\u5F97\u540C\u6B65\u72C0\u614B\u3002", "\uB3D9\uAE30\uD654 \uC0C1\uD0DC\uB97C \uD655\uC778\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4."],
    "\u3053\u306E\u30BF\u30D6\u3067\u5143\u306B\u623B\u305B\u308B\u5909\u66F4\u306F\u3042\u308A\u307E\u305B\u3093\u3002": ["Nothing to undo in this tab.", "\u6B64\u6807\u7B7E\u9875\u6CA1\u6709\u53EF\u64A4\u9500\u7684\u64CD\u4F5C\u3002", "\u6B64\u5206\u9801\u6C92\u6709\u53EF\u5FA9\u539F\u7684\u64CD\u4F5C\u3002", "\uC774 \uD0ED\uC5D0\uC11C \uC2E4\uD589 \uCDE8\uC18C\uD560 \uC791\uC5C5\uC774 \uC5C6\uC2B5\uB2C8\uB2E4."],
    "ChatGPT\u3092\u518D\u8AAD\u307F\u8FBC\u307F\u3057\u3066\u304B\u3089\u64CD\u4F5C\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Reload ChatGPT and try again.", "\u8BF7\u5237\u65B0ChatGPT\u540E\u91CD\u8BD5\u3002", "\u8ACB\u91CD\u65B0\u8F09\u5165ChatGPT\u5F8C\u518D\u8A66\u3002", "ChatGPT\uB97C \uC0C8\uB85C\uACE0\uCE68\uD55C \uD6C4 \uB2E4\uC2DC \uC2DC\uB3C4\uD558\uC138\uC694."],
    "\u8A3A\u65AD\u7D50\u679C\u3092\u4FDD\u5B58\uFF08JSON\uFF09": ["Save diagnostics (JSON)", "\u4FDD\u5B58\u8BCA\u65AD\u7ED3\u679C\uFF08JSON\uFF09", "\u5132\u5B58\u8A3A\u65B7\u7D50\u679C\uFF08JSON\uFF09", "\uC9C4\uB2E8 \uACB0\uACFC \uC800\uC7A5(JSON)"],
    "\u8A3A\u65AD\u4E2D\u3067\u3059\u300230\u79D2\u4EE5\u5185\u306B\u75C7\u72B6\u3092\u518D\u73FE\u3057\u3001\u30BF\u30D6\u3092\u518D\u8AAD\u307F\u8FBC\u307F\u305B\u305A\u7D50\u679C\u3092\u4FDD\u5B58\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Reproduce the issue within 30 seconds and save without reloading.", "\u8BF7\u572830\u79D2\u5185\u91CD\u73B0\u95EE\u9898\u5E76\u4FDD\u5B58\u7ED3\u679C\uFF0C\u4E0D\u8981\u5237\u65B0\u9875\u9762\u3002", "\u8ACB\u572830\u79D2\u5167\u91CD\u73FE\u554F\u984C\u4E26\u5132\u5B58\u7D50\u679C\uFF0C\u8ACB\u52FF\u91CD\u65B0\u8F09\u5165\u3002", "30\uCD08 \uC548\uC5D0 \uBB38\uC81C\uB97C \uC7AC\uD604\uD558\uACE0 \uC0C8\uB85C\uACE0\uCE68 \uC5C6\uC774 \uC800\uC7A5\uD558\uC138\uC694."],
    "\u8A3A\u65AD\u7D50\u679C\u3092\u4FDD\u5B58\u3057\u307E\u3057\u305F\u3002\u518D\u8A08\u6E2C\u3059\u308B\u306B\u306FChatGPT\u3092\u518D\u8AAD\u307F\u8FBC\u307F\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Diagnostics saved. Reload ChatGPT to run again.", "\u8BCA\u65AD\u5DF2\u4FDD\u5B58\u3002\u91CD\u65B0\u8BCA\u65AD\u8BF7\u5237\u65B0ChatGPT\u3002", "\u8A3A\u65B7\u5DF2\u5132\u5B58\u3002\u518D\u6B21\u8A3A\u65B7\u8ACB\u91CD\u65B0\u8F09\u5165ChatGPT\u3002", "\uC9C4\uB2E8 \uACB0\uACFC\uAC00 \uC800\uC7A5\uB418\uC5C8\uC2B5\uB2C8\uB2E4. \uB2E4\uC2DC \uCE21\uC815\uD558\uB824\uBA74 ChatGPT\uB97C \uC0C8\uB85C\uACE0\uCE68\uD558\uC138\uC694."],
    "ChatGPT\u306E\u30BF\u30D6\u3092\u958B\u3044\u3066\u304F\u3060\u3055\u3044\u3002": ["Open a ChatGPT tab.", "\u8BF7\u6253\u5F00ChatGPT\u6807\u7B7E\u9875\u3002", "\u8ACB\u958B\u555FChatGPT\u5206\u9801\u3002", "ChatGPT \uD0ED\uC744 \uC5EC\uC138\uC694."],
    "\u4FDD\u5B58\u72B6\u614B\u3092\u78BA\u8A8D\u3067\u304D\u307E\u305B\u3093\u3002\u62E1\u5F35\u3092\u524A\u9664\u305B\u305A\u3001\u518D\u8AAD\u307F\u8FBC\u307F\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Storage unavailable. Reload the extension without removing it.", "\u65E0\u6CD5\u8BFB\u53D6\u5B58\u50A8\u3002\u8BF7\u91CD\u65B0\u52A0\u8F7D\u6269\u5C55\u7A0B\u5E8F\uFF0C\u4E0D\u8981\u5378\u8F7D\u3002", "\u7121\u6CD5\u8B80\u53D6\u5132\u5B58\u8CC7\u6599\u3002\u8ACB\u91CD\u65B0\u8F09\u5165\u64F4\u5145\u529F\u80FD\uFF0C\u8ACB\u52FF\u79FB\u9664\u3002", "\uC800\uC7A5 \uC0C1\uD0DC\uB97C \uD655\uC778\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4. \uC0AD\uC81C\uD558\uC9C0 \uB9D0\uACE0 \uD655\uC7A5 \uD504\uB85C\uADF8\uB7A8\uC744 \uB2E4\uC2DC \uB85C\uB4DC\uD558\uC138\uC694."],
    "\u30D5\u30A9\u30EB\u30C0\u30FC ": ["Folders: ", "\u6587\u4EF6\u5939 ", "\u8CC7\u6599\u593E ", "\uD3F4\uB354 "],
    "\u4EF6\u3000\u6240\u5C5E\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8 ": [" \xB7 Filed projects: ", " \xB7 \u5DF2\u5F52\u7C7B\u9879\u76EE ", " \xB7 \u5DF2\u5206\u985E\u5C08\u6848 ", " \xB7 \uBD84\uB958\uB41C \uD504\uB85C\uC81D\uD2B8 "],
    "\u4EF6\u3000\u30B9\u30BF\u30FC ": [" \xB7 Stars: ", " \xB7 \u661F\u6807 ", " \xB7 \u661F\u865F ", " \xB7 \uBCC4\uD45C "],
    "\u4EF6\u3000\u30D4\u30F3 ": [" \xB7 Pins: ", " \xB7 \u7F6E\u9876 ", " \xB7 \u91D8\u9078 ", " \xB7 \uACE0\uC815 "],
    "\u73FE\u5728\u306E\u8A2D\u5B9A\u3092\u8AAD\u307F\u8FBC\u3081\u307E\u305B\u3093\u3002": ["Cannot read current settings.", "\u65E0\u6CD5\u8BFB\u53D6\u5F53\u524D\u8BBE\u7F6E\u3002", "\u7121\u6CD5\u8B80\u53D6\u76EE\u524D\u8A2D\u5B9A\u3002", "\uD604\uC7AC \uC124\uC815\uC744 \uC77D\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4."],
    "\u5FA9\u5143\u3057\u307E\u3057\u305F\u3002\u3053\u306E\u30BF\u30D6\u3092\u9589\u3058\u3001ChatGPT\u3092\u518D\u8AAD\u307F\u8FBC\u307F\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Restored. Close this tab and reload ChatGPT.", "\u5DF2\u6062\u590D\u3002\u8BF7\u5173\u95ED\u6B64\u6807\u7B7E\u9875\u5E76\u5237\u65B0ChatGPT\u3002", "\u5DF2\u9084\u539F\u3002\u8ACB\u95DC\u9589\u6B64\u5206\u9801\u4E26\u91CD\u65B0\u8F09\u5165ChatGPT\u3002", "\uBCF5\uC6D0\uD588\uC2B5\uB2C8\uB2E4. \uC774 \uD0ED\uC744 \uB2EB\uACE0 ChatGPT\uB97C \uC0C8\uB85C\uACE0\uCE68\uD558\uC138\uC694."],
    "\u3000\u30D5\u30A9\u30EB\u30C0\u30FC ": [" \xB7 Folders: ", " \xB7 \u6587\u4EF6\u5939 ", " \xB7 \u8CC7\u6599\u593E ", " \xB7 \uD3F4\uB354 "],
    "\u51E6\u7406\u4E2D\u2026": ["Working\u2026", "\u5904\u7406\u4E2D\u2026", "\u8655\u7406\u4E2D\u2026", "\uCC98\uB9AC \uC911\u2026"],
    "\u51E6\u7406\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u30D1\u30B9\u30D5\u30EC\u30FC\u30BA\u3068\u540C\u671F\u72B6\u614B\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Check your passphrase and sync status.", "\u8BF7\u68C0\u67E5\u5BC6\u7801\u77ED\u8BED\u548C\u540C\u6B65\u72B6\u6001\u3002", "\u8ACB\u6AA2\u67E5\u901A\u95DC\u5BC6\u8A9E\u8207\u540C\u6B65\u72C0\u614B\u3002", "\uC554\uD638\uC640 \uB3D9\uAE30\uD654 \uC0C1\uD0DC\uB97C \uD655\uC778\uD558\uC138\uC694."],
    "\u307E\u3060\u540C\u671F\u30C7\u30FC\u30BF\u304C\u5C4A\u3044\u3066\u3044\u307E\u305B\u3093\u3002Firefox\u306E\u540C\u671F\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3001\u5F8C\u3067\u63A5\u7D9A\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["No sync data yet. Check Firefox sync and try again later.", "\u5C1A\u672A\u6536\u5230\u540C\u6B65\u6570\u636E\u3002\u8BF7\u68C0\u67E5Firefox\u540C\u6B65\u8BBE\u7F6E\uFF0C\u7A0D\u540E\u91CD\u8BD5\u3002", "\u5C1A\u672A\u6536\u5230\u540C\u6B65\u8CC7\u6599\u3002\u8ACB\u6AA2\u67E5Firefox\u540C\u6B65\u8A2D\u5B9A\uFF0C\u7A0D\u5F8C\u518D\u8A66\u3002", "\uC544\uC9C1 \uB3D9\uAE30\uD654 \uB370\uC774\uD130\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4. Firefox \uB3D9\uAE30\uD654\uB97C \uD655\uC778\uD558\uACE0 \uB098\uC911\uC5D0 \uB2E4\uC2DC \uC5F0\uACB0\uD558\uC138\uC694."],
    "\u6697\u53F7\u5316\u30C7\u30FC\u30BF\u304C\u3042\u308A\u307E\u3059\u3002\u300C\u65E2\u5B58\u306E\u540C\u671F\u306B\u63A5\u7D9A\u300D\u3092\u9078\u3093\u3067\u304F\u3060\u3055\u3044\u3002": ["Encrypted data exists. Choose Connect to existing sync.", "\u5DF2\u6709\u52A0\u5BC6\u6570\u636E\u3002\u8BF7\u9009\u62E9\u201C\u8FDE\u63A5\u73B0\u6709\u540C\u6B65\u201D\u3002", "\u5DF2\u6709\u52A0\u5BC6\u8CC7\u6599\u3002\u8ACB\u9078\u64C7\u300C\u9023\u63A5\u73FE\u6709\u540C\u6B65\u300D\u3002", "\uC554\uD638\uD654\uB41C \uB370\uC774\uD130\uAC00 \uC788\uC2B5\uB2C8\uB2E4. \uAE30\uC874 \uB3D9\uAE30\uD654\uC5D0 \uC5F0\uACB0\uC744 \uC120\uD0DD\uD558\uC138\uC694."],
    "\u3053\u306EPC\u306B\u306F\u9375\u304C\u3042\u308A\u307E\u3059\u3002\u540C\u671F\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["This PC already has a key. Check sync.", "\u672C\u673A\u5DF2\u6709\u5BC6\u94A5\u3002\u8BF7\u68C0\u67E5\u540C\u6B65\u3002", "\u672C\u6A5F\u5DF2\u6709\u91D1\u9470\u3002\u8ACB\u6AA2\u67E5\u540C\u6B65\u3002", "\uC774 PC\uC5D0 \uD0A4\uAC00 \uC788\uC2B5\uB2C8\uB2E4. \uB3D9\uAE30\uD654\uB97C \uD655\uC778\uD558\uC138\uC694."],
    "\u6697\u53F7\u5316\u540C\u671F\u3092\u6709\u52B9\u306B\u3057\u307E\u3057\u305F\u3002\u4ED6\u306EPC\u3067\u3082\u540C\u3058\u30D1\u30B9\u30D5\u30EC\u30FC\u30BA\u3092\u8A2D\u5B9A\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Encrypted sync is on. Use the same passphrase on your other computers.", "\u5DF2\u542F\u7528\u52A0\u5BC6\u540C\u6B65\u3002\u8BF7\u5728\u5176\u4ED6\u7535\u8111\u4F7F\u7528\u76F8\u540C\u7684\u5BC6\u7801\u77ED\u8BED\u3002", "\u5DF2\u555F\u7528\u52A0\u5BC6\u540C\u6B65\u3002\u8ACB\u5728\u5176\u4ED6\u96FB\u8166\u4F7F\u7528\u76F8\u540C\u7684\u901A\u95DC\u5BC6\u8A9E\u3002", "\uC554\uD638\uD654 \uB3D9\uAE30\uD654\uB97C \uCF30\uC2B5\uB2C8\uB2E4. \uB2E4\uB978 PC\uC5D0\uB3C4 \uAC19\uC740 \uC554\uD638\uB97C \uC785\uB825\uD558\uC138\uC694."],
    "\u9375\u3092\u4FDD\u5B58\u3057\u307E\u3057\u305F\u304C\u540C\u671F\u306F\u672A\u5B8C\u4E86\u3067\u3059\u3002\u62E1\u5F35\u30A2\u30A4\u30B3\u30F3\u3067\u518D\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Key saved. Sync is pending. Check the extension icon.", "\u5BC6\u94A5\u5DF2\u4FDD\u5B58\u3002\u540C\u6B65\u5C1A\u672A\u5B8C\u6210\uFF0C\u8BF7\u70B9\u51FB\u6269\u5C55\u56FE\u6807\u67E5\u770B\u3002", "\u91D1\u9470\u5DF2\u5132\u5B58\u3002\u540C\u6B65\u5C1A\u672A\u5B8C\u6210\uFF0C\u8ACB\u9EDE\u9078\u64F4\u5145\u529F\u80FD\u5716\u793A\u67E5\u770B\u3002", "\uD0A4\uAC00 \uC800\uC7A5\uB418\uC5C8\uC2B5\uB2C8\uB2E4. \uB3D9\uAE30\uD654\uAC00 \uB05D\uB098\uC9C0 \uC54A\uC558\uC2B5\uB2C8\uB2E4. \uD655\uC7A5 \uC544\uC774\uCF58\uC5D0\uC11C \uD655\uC778\uD558\uC138\uC694."],
    "\u3053\u306EPC\u306E\u540C\u671F\u9375\u3092\u524A\u9664\u3057\u307E\u3057\u305F\u3002\u540C\u671F\u6E08\u307F\u306E\u30C7\u30FC\u30BF\u306F\u6B8B\u308A\u307E\u3059\u3002": ["Sync key removed from this PC. Synced data remains.", "\u5DF2\u5220\u9664\u672C\u673A\u540C\u6B65\u5BC6\u94A5\u3002\u5DF2\u540C\u6B65\u7684\u6570\u636E\u4ECD\u4FDD\u7559\u3002", "\u5DF2\u79FB\u9664\u672C\u6A5F\u540C\u6B65\u91D1\u9470\u3002\u5DF2\u540C\u6B65\u7684\u8CC7\u6599\u4ECD\u4FDD\u7559\u3002", "\uC774 PC\uC758 \uB3D9\uAE30\uD654 \uD0A4\uB97C \uC0AD\uC81C\uD588\uC2B5\uB2C8\uB2E4. \uB3D9\uAE30\uD654\uB41C \uB370\uC774\uD130\uB294 \uB0A8\uC544 \uC788\uC2B5\uB2C8\uB2E4."],
    "\u524A\u9664\u524D\u306E\u78BA\u8A8D\u304C\u5FC5\u8981\u3067\u3059\u3002": ["Confirm deletion first.", "\u8BF7\u5148\u786E\u8BA4\u5220\u9664\u3002", "\u8ACB\u5148\u78BA\u8A8D\u522A\u9664\u3002", "\uBA3C\uC800 \uC0AD\uC81C\uB97C \uD655\uC778\uD558\uC138\uC694."],
    "\u3053\u306EPC\u306B\u6697\u53F7\u5316\u3057\u3066\u4FDD\u5B58\u3055\u308C\u305F\u5C65\u6B74\u304B\u3089\u8A2D\u5B9A\u3092\u5FA9\u5143\u3067\u304D\u307E\u3059\u3002": ["Restore settings from the encrypted history stored on this PC.", "\u53EF\u4EE5\u4ECE\u672C\u673A\u52A0\u5BC6\u4FDD\u5B58\u7684\u5386\u53F2\u8BB0\u5F55\u4E2D\u6062\u590D\u8BBE\u7F6E\u3002", "\u53EF\u5F9E\u672C\u6A5F\u52A0\u5BC6\u5132\u5B58\u7684\u6B77\u53F2\u8A18\u9304\u9084\u539F\u8A2D\u5B9A\u3002", "\uC774 PC\uC5D0 \uC554\uD638\uD654\uD558\uC5EC \uC800\uC7A5\uB41C \uAE30\uB85D\uC5D0\uC11C \uC124\uC815\uC744 \uBCF5\uC6D0\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4."],
    "\u81EA\u52D5\u4FDD\u5B58\u5C65\u6B74\u3092\u8AAD\u307F\u8FBC\u3081\u307E\u305B\u3093\u3067\u3057\u305F\u3002": ["Could not load automatic recovery history.", "\u65E0\u6CD5\u8BFB\u53D6\u81EA\u52A8\u4FDD\u5B58\u5386\u53F2\u8BB0\u5F55\u3002", "\u7121\u6CD5\u8B80\u53D6\u81EA\u52D5\u5132\u5B58\u8A18\u9304\u3002", "\uC790\uB3D9 \uC800\uC7A5 \uAE30\uB85D\uC744 \uBD88\uB7EC\uC624\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4."],
    "\u5FA9\u5143\u306B\u5931\u6557\u3057\u307E\u3057\u305F\u3002\u4FDD\u5B58\u72B6\u614B\u3092\u78BA\u8A8D\u3057\u3066\u304B\u3089\u518D\u8A66\u884C\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Restore failed. Check storage status and try again.", "\u6062\u590D\u5931\u8D25\u3002\u8BF7\u68C0\u67E5\u4FDD\u5B58\u72B6\u6001\u540E\u91CD\u8BD5\u3002", "\u9084\u539F\u5931\u6557\u3002\u8ACB\u78BA\u8A8D\u5132\u5B58\u72C0\u614B\u5F8C\u91CD\u8A66\u3002", "\uBCF5\uC6D0\uD558\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4. \uC800\uC7A5 \uC0C1\uD0DC\uB97C \uD655\uC778\uD55C \uD6C4 \uB2E4\uC2DC \uC2DC\uB3C4\uD558\uC138\uC694."],
    "\u65E7\u7248\u7528\u30C7\u30FC\u30BF\u3092{n}\u4EF6\u524A\u9664\u3057\u307E\u3057\u305F\u3002": ["Legacy entries deleted: {n}", "\u5DF2\u5220\u9664{n}\u6761\u65E7\u7248\u6570\u636E\u3002", "\u5DF2\u522A\u9664{n}\u7B46\u820A\u7248\u8CC7\u6599\u3002", "\uC774\uC804 \uBC84\uC804 \uB370\uC774\uD130 {n}\uAC1C\uB97C \uC0AD\uC81C\uD588\uC2B5\uB2C8\uB2E4."],
    "\u81EA\u52D5\u89E3\u9664\u304C\u6709\u52B9\u3067\u3059\u3002\u6B21\u56DE\u304B\u3089\u3082\u5165\u529B\u306A\u3057\u3067\u4F7F\u3048\u307E\u3059\u3002": ["Auto-unlock is on. No passphrase is needed at startup.", "\u5DF2\u542F\u7528\u81EA\u52A8\u89E3\u9501\u3002\u542F\u52A8\u65F6\u65E0\u9700\u8F93\u5165\u5BC6\u7801\u77ED\u8BED\u3002", "\u5DF2\u555F\u7528\u81EA\u52D5\u89E3\u9396\u3002\u555F\u52D5\u6642\u7121\u9700\u8F38\u5165\u901A\u95DC\u5BC6\u8A9E\u3002", "\uC790\uB3D9 \uC7A0\uAE08 \uD574\uC81C \uC0C1\uD0DC\uC785\uB2C8\uB2E4. \uC2DC\uC791\uD560 \uB54C \uC554\uD638\uAC00 \uD544\uC694 \uC5C6\uC2B5\uB2C8\uB2E4."],
    "\u8D77\u52D5\u6642\u30ED\u30C3\u30AF\u304C\u6709\u52B9\u3067\u3059\u3002\u6B21\u56DE\u306E\u8D77\u52D5\u6642\u306B\u30DE\u30B9\u30BF\u30FC\u30D1\u30B9\u30EF\u30FC\u30C9\u3092\u5165\u529B\u3057\u307E\u3059\u3002": ["Startup lock is on. Enter your master password next time.", "\u5DF2\u542F\u7528\u542F\u52A8\u9501\u3002\u4E0B\u6B21\u542F\u52A8\u65F6\u8BF7\u8F93\u5165\u4E3B\u5BC6\u7801\u3002", "\u5DF2\u555F\u7528\u555F\u52D5\u9396\u5B9A\u3002\u4E0B\u6B21\u555F\u52D5\u8ACB\u8F38\u5165\u4E3B\u5BC6\u78BC\u3002", "\uC2DC\uC791 \uC2DC \uC7A0\uAE08 \uC0C1\uD0DC\uC785\uB2C8\uB2E4. \uB2E4\uC74C \uC2DC\uC791 \uC2DC \uB9C8\uC2A4\uD130 \uBE44\uBC00\uBC88\uD638\uB97C \uC785\uB825\uD558\uC138\uC694."],
    "\u8D77\u52D5\u6642\u306B\u30ED\u30C3\u30AF\u3059\u308B": ["Lock on startup", "\u542F\u52A8\u65F6\u9501\u5B9A", "\u555F\u52D5\u6642\u9396\u5B9A", "\uC2DC\uC791 \uC2DC \uC7A0\uAE08"],
    "\u6B21\u56DE\u304B\u3089\u81EA\u52D5\u3067\u89E3\u9664\u3059\u308B": ["Unlock automatically next time", "\u4E0B\u6B21\u81EA\u52A8\u89E3\u9501", "\u4E0B\u6B21\u81EA\u52D5\u89E3\u9396", "\uB2E4\uC74C\uBD80\uD130 \uC790\uB3D9 \uC7A0\uAE08 \uD574\uC81C"],
    "\u65B0\u3057\u3044\u30DE\u30B9\u30BF\u30FC\u30D1\u30B9\u30EF\u30FC\u30C9\uFF0812\u6587\u5B57\u4EE5\u4E0A\u3002\u82F1\u5B57\u30FB\u6570\u5B57\u30FB\u8A18\u53F7\u3092\u4F7F\u3048\u307E\u3059\u3002\u5FD8\u308C\u308B\u3068\u5FA9\u53F7\u3067\u304D\u307E\u305B\u3093\uFF09": ["New master password (12+ characters; letters, numbers and symbols allowed; cannot be recovered)", "\u65B0\u4E3B\u5BC6\u7801\uFF08\u81F3\u5C1112\u4E2A\u5B57\u7B26\uFF0C\u53EF\u4F7F\u7528\u5B57\u6BCD\u3001\u6570\u5B57\u548C\u7B26\u53F7\uFF0C\u5FD8\u8BB0\u540E\u65E0\u6CD5\u6062\u590D\uFF09", "\u65B0\u4E3B\u5BC6\u78BC\uFF08\u81F3\u5C1112\u500B\u5B57\u5143\uFF0C\u53EF\u4F7F\u7528\u5B57\u6BCD\u3001\u6578\u5B57\u548C\u7B26\u865F\uFF0C\u5FD8\u8A18\u5F8C\u7121\u6CD5\u9084\u539F\uFF09", "\uC0C8 \uB9C8\uC2A4\uD130 \uBE44\uBC00\uBC88\uD638(12\uC790 \uC774\uC0C1, \uC601\uBB38\xB7\uC22B\uC790\xB7\uAE30\uD638 \uC0AC\uC6A9 \uAC00\uB2A5, \uBD84\uC2E4 \uC2DC \uBCF5\uAD6C \uBD88\uAC00)"],
    "\u73FE\u5728\u306E\u30DE\u30B9\u30BF\u30FC\u30D1\u30B9\u30EF\u30FC\u30C9": ["Current master password", "\u5F53\u524D\u4E3B\u5BC6\u7801", "\u76EE\u524D\u7684\u4E3B\u5BC6\u78BC", "\uD604\uC7AC \uB9C8\uC2A4\uD130 \uBE44\uBC00\uBC88\uD638"],
    "\u6B21\u306E\u8D77\u52D5\u304B\u3089\u30ED\u30C3\u30AF\u3059\u308B": ["Lock at next startup", "\u4E0B\u6B21\u542F\u52A8\u65F6\u9501\u5B9A", "\u4E0B\u6B21\u555F\u52D5\u6642\u9396\u5B9A", "\uB2E4\uC74C \uC2DC\uC791\uBD80\uD130 \uC7A0\uAE08"],
    "\u81EA\u52D5\u89E3\u9664\u306B\u5207\u308A\u66FF\u3048\u308B": ["Enable auto-unlock", "\u542F\u7528\u81EA\u52A8\u89E3\u9501", "\u555F\u7528\u81EA\u52D5\u89E3\u9396", "\uC790\uB3D9 \uC7A0\uAE08 \uD574\uC81C \uC0AC\uC6A9"],
    "12\u6587\u5B57\u4EE5\u4E0A\u3067\u30012\u56DE\u540C\u3058\u5024\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Use at least 12 characters and enter them the same way twice.", "\u8BF7\u8F93\u5165\u81F3\u5C1112\u4E2A\u5B57\u7B26\uFF0C\u4E14\u4E24\u6B21\u8F93\u5165\u5FC5\u987B\u4E00\u81F4\u3002", "\u8ACB\u8F38\u5165\u81F3\u5C1112\u500B\u5B57\u5143\uFF0C\u4E14\u5169\u6B21\u8F38\u5165\u9808\u76F8\u540C\u3002", "12\uC790 \uC774\uC0C1\uC744 \uB450 \uBC88 \uB611\uAC19\uC774 \uC785\uB825\uD558\uC138\uC694."],
    "\u73FE\u5728\u306E\u30DE\u30B9\u30BF\u30FC\u30D1\u30B9\u30EF\u30FC\u30C9\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Enter your current master password.", "\u8BF7\u8F93\u5165\u5F53\u524D\u4E3B\u5BC6\u7801\u3002", "\u8ACB\u8F38\u5165\u76EE\u524D\u7684\u4E3B\u5BC6\u78BC\u3002", "\uD604\uC7AC \uB9C8\uC2A4\uD130 \uBE44\uBC00\uBC88\uD638\uB97C \uC785\uB825\uD558\uC138\uC694."],
    "\u8D77\u52D5\u8A2D\u5B9A\u3092\u5909\u66F4\u3057\u307E\u3057\u305F\u3002": ["Startup settings updated.", "\u542F\u52A8\u8BBE\u7F6E\u5DF2\u66F4\u65B0\u3002", "\u555F\u52D5\u8A2D\u5B9A\u5DF2\u66F4\u65B0\u3002", "\uC2DC\uC791 \uC124\uC815\uC744 \uBCC0\uACBD\uD588\uC2B5\uB2C8\uB2E4."],
    "\u5909\u66F4\u3092\u78BA\u8A8D\u3067\u304D\u307E\u305B\u3093\u3002\u753B\u9762\u3092\u518D\u8AAD\u307F\u8FBC\u307F\u3057\u3001\u73FE\u5728\u306E\u8A2D\u5B9A\u3068\u30DE\u30B9\u30BF\u30FC\u30D1\u30B9\u30EF\u30FC\u30C9\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Could not confirm the change. Reload this page and check your settings and master password.", "\u65E0\u6CD5\u786E\u8BA4\u66F4\u6539\u3002\u8BF7\u91CD\u65B0\u52A0\u8F7D\u6B64\u9875\u9762\uFF0C\u5E76\u68C0\u67E5\u5F53\u524D\u8BBE\u7F6E\u548C\u4E3B\u5BC6\u7801\u3002", "\u7121\u6CD5\u78BA\u8A8D\u8B8A\u66F4\u3002\u8ACB\u91CD\u65B0\u8F09\u5165\u6B64\u9801\u9762\uFF0C\u4E26\u6AA2\u67E5\u76EE\u524D\u8A2D\u5B9A\u8207\u4E3B\u5BC6\u78BC\u3002", "\uBCC0\uACBD\uC744 \uD655\uC778\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4. \uD398\uC774\uC9C0\uB97C \uC0C8\uB85C\uACE0\uCE68\uD558\uACE0 \uD604\uC7AC \uC124\uC815\uACFC \uB9C8\uC2A4\uD130 \uBE44\uBC00\uBC88\uD638\uB97C \uD655\uC778\uD558\uC138\uC694."],
    "\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3067\u304D\u307E\u305B\u3093\u3002\u518D\u8AAD\u307F\u8FBC\u307F\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Cannot check settings. Reload this page.", "\u65E0\u6CD5\u786E\u8BA4\u8BBE\u7F6E\u3002\u8BF7\u5237\u65B0\u3002", "\u7121\u6CD5\u78BA\u8A8D\u8A2D\u5B9A\u3002\u8ACB\u91CD\u65B0\u8F09\u5165\u3002", "\uC124\uC815\uC744 \uD655\uC778\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4. \uC0C8\uB85C\uACE0\uCE68\uD558\uC138\uC694."],
    "\u4FDD\u5B58\u30C7\u30FC\u30BF\u3092\u78BA\u8A8D\u3067\u304D\u307E\u305B\u3093\u3002\u521D\u671F\u5316\u3092\u4E2D\u6B62\u3057\u307E\u3057\u305F\u3002": ["Cannot verify saved data. Initialization stopped.", "\u65E0\u6CD5\u9A8C\u8BC1\u5DF2\u4FDD\u5B58\u6570\u636E\u3002\u5DF2\u505C\u6B62\u521D\u59CB\u5316\u3002", "\u7121\u6CD5\u9A57\u8B49\u5DF2\u5132\u5B58\u8CC7\u6599\u3002\u5DF2\u505C\u6B62\u521D\u59CB\u5316\u3002", "\uC800\uC7A5 \uB370\uC774\uD130\uB97C \uD655\uC778\uD560 \uC218 \uC5C6\uC5B4 \uCD08\uAE30\uD654\uB97C \uC911\uB2E8\uD588\uC2B5\uB2C8\uB2E4."],
    "Project Dock\u306E\u30ED\u30C3\u30AF\u3092\u89E3\u9664": ["Unlock Project Dock", "\u89E3\u9501Project Dock", "\u89E3\u9396Project Dock", "Project Dock \uC7A0\uAE08 \uD574\uC81C"],
    "\u30DE\u30B9\u30BF\u30FC\u30D1\u30B9\u30EF\u30FC\u30C9\uFF08\u4EE5\u524D\u306EPC\u7528\u30D1\u30B9\u30D5\u30EC\u30FC\u30BA\uFF09\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002\u89E3\u9664\u5F8C\u306B\u300C\u3053\u306EPC\u306E\u8D77\u52D5\u8A2D\u5B9A\u300D\u3067\u81EA\u52D5\u89E3\u9664\u3092\u9078\u3079\u307E\u3059\u3002": ["Enter your master password (formerly the local passphrase). You can enable auto-unlock in Startup settings.", "\u8BF7\u8F93\u5165\u4E3B\u5BC6\u7801\uFF08\u5373\u4EE5\u524D\u7684\u672C\u673A\u5BC6\u7801\u77ED\u8BED\uFF09\u3002\u89E3\u9501\u540E\u53EF\u5728\u672C\u673A\u542F\u52A8\u8BBE\u7F6E\u4E2D\u542F\u7528\u81EA\u52A8\u89E3\u9501\u3002", "\u8ACB\u8F38\u5165\u4E3B\u5BC6\u78BC\uFF08\u5373\u5148\u524D\u7684\u672C\u6A5F\u901A\u95DC\u5BC6\u8A9E\uFF09\u3002\u89E3\u9396\u5F8C\u53EF\u5728\u672C\u6A5F\u555F\u52D5\u8A2D\u5B9A\u4E2D\u555F\u7528\u81EA\u52D5\u89E3\u9396\u3002", "\uB9C8\uC2A4\uD130 \uBE44\uBC00\uBC88\uD638(\uC774\uC804\uC758 PC \uC554\uD638)\uB97C \uC785\uB825\uD558\uC138\uC694. \uC7A0\uAE08 \uD574\uC81C \uD6C4 \uC774 PC\uC758 \uC2DC\uC791 \uC124\uC815\uC5D0\uC11C \uC790\uB3D9 \uC7A0\uAE08 \uD574\uC81C\uB97C \uCF24 \uC218 \uC788\uC2B5\uB2C8\uB2E4."],
    "\u30ED\u30C3\u30AF\u3092\u89E3\u9664": ["Unlock", "\u89E3\u9501", "\u89E3\u9396", "\uC7A0\uAE08 \uD574\uC81C"],
    "\u78BA\u8A8D\u3057\u3066\u3044\u307E\u3059\u2026": ["Checking\u2026", "\u68C0\u67E5\u4E2D\u2026", "\u6AA2\u67E5\u4E2D\u2026", "\uD655\uC778 \uC911\u2026"],
    "\u89E3\u9664\u3067\u304D\u307E\u305B\u3093\u3002\u30DE\u30B9\u30BF\u30FC\u30D1\u30B9\u30EF\u30FC\u30C9\u307E\u305F\u306F\u4FDD\u5B58\u30C7\u30FC\u30BF\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Unable to unlock. Check your master password or saved data.", "\u65E0\u6CD5\u89E3\u9501\u3002\u8BF7\u68C0\u67E5\u4E3B\u5BC6\u7801\u6216\u5DF2\u4FDD\u5B58\u6570\u636E\u3002", "\u7121\u6CD5\u89E3\u9396\u3002\u8ACB\u6AA2\u67E5\u4E3B\u5BC6\u78BC\u6216\u5DF2\u5132\u5B58\u8CC7\u6599\u3002", "\uC7A0\uAE08 \uD574\uC81C \uC2E4\uD328. \uB9C8\uC2A4\uD130 \uBE44\uBC00\uBC88\uD638\uB098 \uC800\uC7A5 \uB370\uC774\uD130\uB97C \uD655\uC778\uD558\uC138\uC694."],
    "\u30ED\u30C3\u30AF\u3092\u89E3\u9664\u3057\u307E\u3057\u305F\u3002\u53CD\u6620\u3055\u308C\u306A\u3044\u5834\u5408\u306FChatGPT\u306E\u30BF\u30D6\u3092\u518D\u8AAD\u307F\u8FBC\u307F\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Unlocked. Reload ChatGPT if needed.", "\u5DF2\u89E3\u9501\u3002\u5982\u672A\u751F\u6548\uFF0C\u8BF7\u5237\u65B0ChatGPT\u3002", "\u5DF2\u89E3\u9396\u3002\u82E5\u672A\u751F\u6548\uFF0C\u8ACB\u91CD\u65B0\u8F09\u5165ChatGPT\u3002", "\uC7A0\uAE08\uC744 \uD574\uC81C\uD588\uC2B5\uB2C8\uB2E4. \uD544\uC694\uD558\uBA74 ChatGPT\uB97C \uC0C8\uB85C\uACE0\uCE68\uD558\uC138\uC694."],
    "Project Dock \uFF5C \u30ED\u30C3\u30AF\u3092\u89E3\u9664": ["Project Dock \xB7 Unlock", "Project Dock \xB7 \u89E3\u9501", "Project Dock \xB7 \u89E3\u9396", "Project Dock \xB7 \uC7A0\uAE08 \uD574\uC81C"],
    "Project Dock \uFF5C \u8A2D\u5B9A\u3092\u78BA\u8A8D": ["Project Dock \xB7 Check settings", "Project Dock \xB7 \u68C0\u67E5\u8BBE\u7F6E", "Project Dock \xB7 \u6AA2\u67E5\u8A2D\u5B9A", "Project Dock \xB7 \uC124\uC815 \uD655\uC778"],
    "Project Dock \uFF5C \u4F7F\u3044\u65B9\u30FB\u540C\u671F\u8A2D\u5B9A": ["Project Dock \xB7 Guide and sync", "Project Dock \xB7 \u6307\u5357\u4E0E\u540C\u6B65", "Project Dock \xB7 \u6307\u5357\u8207\u540C\u6B65", "Project Dock \xB7 \uB3C4\uC6C0\uB9D0 \uBC0F \uB3D9\uAE30\uD654"],
    "\u4F7F\u3044\u65B9\u30FBPC\u9593\u306E\u540C\u671F\u30AC\u30A4\u30C9": ["Guide and sync setup", "\u4F7F\u7528\u4E0E\u540C\u6B65\u6307\u5357", "\u4F7F\u7528\u8207\u540C\u6B65\u6307\u5357", "\uC0AC\uC6A9 \uBC0F \uB3D9\uAE30\uD654 \uC548\uB0B4"],
    "\u30ED\u30C3\u30AF\u4E2D\u306E\u305F\u3081\u30B5\u30A4\u30C9\u30D0\u30FC\u306E\u8FFD\u52A0\u6A5F\u80FD\u3092\u505C\u6B62\u3057\u3066\u3044\u307E\u3059\u3002": ["Sidebar tools are locked.", "\u4FA7\u8FB9\u680F\u5DE5\u5177\u5DF2\u9501\u5B9A\u3002", "\u5074\u908A\u6B04\u5DE5\u5177\u5DF2\u9396\u5B9A\u3002", "\uC0AC\uC774\uB4DC\uBC14 \uB3C4\uAD6C\uAC00 \uC7A0\uACBC\uC2B5\uB2C8\uB2E4."],
    "ChatGPT\u306E\u30BF\u30D6\u3067\u958B\u3044\u3066\u304F\u3060\u3055\u3044\u3002": ["Open this in a ChatGPT tab.", "\u8BF7\u5728ChatGPT\u6807\u7B7E\u9875\u4E2D\u6253\u5F00\u3002", "\u8ACB\u5728ChatGPT\u5206\u9801\u4E2D\u958B\u555F\u3002", "ChatGPT \uD0ED\uC5D0\uC11C \uC5EC\uC138\uC694."],
    "\u691C\u7D22\u3000Alt + Shift + K": ["Search  Alt + Shift + K", "\u641C\u7D22  Alt + Shift + K", "\u641C\u5C0B  Alt + Shift + K", "\uAC80\uC0C9  Alt + Shift + K"],
    "\u5143\u306B\u623B\u3059": ["Undo", "\u64A4\u9500", "\u5FA9\u539F", "\uC2E4\uD589 \uCDE8\uC18C"],
    "\u30B3\u30F3\u30D1\u30AF\u30C8\u8868\u793A": ["Compact view", "\u7D27\u51D1\u89C6\u56FE", "\u7CBE\u7C21\u6AA2\u8996", "\uAC04\uB7B5\uD788 \uBCF4\uAE30"],
    "\u9078\u629E\u4E2D\u306E\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3060\u3051\u5C55\u958B": ["Expand only the active project", "\u4EC5\u5C55\u5F00\u5F53\u524D\u9879\u76EE", "\u50C5\u5C55\u958B\u76EE\u524D\u5C08\u6848", "\uD604\uC7AC \uD504\uB85C\uC81D\uD2B8\uB9CC \uD3BC\uCE58\uAE30"],
    "\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u5185\u306E\u30D4\u30F3\u3092\u540C\u671F": ["Sync project pins", "\u540C\u6B65\u9879\u76EE\u5185\u7F6E\u9876", "\u540C\u6B65\u5C08\u6848\u5167\u91D8\u9078", "\uD504\uB85C\uC81D\uD2B8 \uACE0\uC815 \uB3D9\uAE30\uD654"],
    "\u30AA\u30F3\u306B\u3057\u305FPC\u3067\u30D4\u30F3\u306E\u7167\u5408\u7528\u30CF\u30C3\u30B7\u30E5\u3060\u3051\u3092\u6697\u53F7\u5316\u3057\u3066\u540C\u671F\u3057\u307E\u3059\u3002\u30C1\u30E3\u30C3\u30C8\u540D\u30FBURL\u30FB\u672C\u6587\u306F\u9001\u4FE1\u3057\u307E\u305B\u3093\u3002": ["Only encrypted pin-matching hashes sync between enabled PCs. No chat titles, URLs or messages are sent.", "\u4EC5\u5728\u542F\u7528\u7684\u7535\u8111\u95F4\u540C\u6B65\u52A0\u5BC6\u7684\u7F6E\u9876\u5339\u914D\u54C8\u5E0C\u503C\u3002\u4E0D\u53D1\u9001\u804A\u5929\u6807\u9898\u3001\u7F51\u5740\u6216\u5185\u5BB9\u3002", "\u50C5\u5728\u555F\u7528\u7684\u96FB\u8166\u9593\u540C\u6B65\u52A0\u5BC6\u7684\u91D8\u9078\u6BD4\u5C0D\u96DC\u6E4A\u503C\u3002\u4E0D\u50B3\u9001\u804A\u5929\u6A19\u984C\u3001\u7DB2\u5740\u6216\u5167\u5BB9\u3002", "\uD65C\uC131\uD654\uD55C PC \uAC04\uC5D0 \uACE0\uC815 \uD56D\uBAA9 \uB300\uC870\uC6A9 \uD574\uC2DC\uB9CC \uC554\uD638\uD654\uD574 \uB3D9\uAE30\uD654\uD569\uB2C8\uB2E4. \uCC44\uD305 \uC81C\uBAA9, URL, \uBCF8\uBB38\uC740 \uBCF4\uB0B4\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4."],
    "\u540C\u671F\u3092\u78BA\u8A8D\u4E2D\u2026": ["Checking sync\u2026", "\u6B63\u5728\u68C0\u67E5\u540C\u6B65\u2026", "\u6B63\u5728\u6AA2\u67E5\u540C\u6B65\u2026", "\uB3D9\uAE30\uD654 \uD655\uC778 \uC911\u2026"],
    "\u540C\u671F\u3092\u78BA\u8A8D": ["Check sync", "\u68C0\u67E5\u540C\u6B65", "\u6AA2\u67E5\u540C\u6B65", "\uB3D9\uAE30\uD654 \uD655\uC778"],
    "\u5C65\u6B74\u30FB\u5FA9\u5143": ["History & restore", "\u5386\u53F2\u4E0E\u6062\u590D", "\u6B77\u7A0B\u8207\u9084\u539F", "\uAE30\uB85D \uBC0F \uBCF5\uC6D0"],
    "\u5B9F\u6A5F\u8A3A\u65AD\u3092\u958B\u59CB\uFF0830\u79D2\uFF09": ["Run diagnostics (30 seconds)", "\u5F00\u59CB\u8BCA\u65AD\uFF0830\u79D2\uFF09", "\u958B\u59CB\u8A3A\u65B7\uFF0830\u79D2\uFF09", "\uC9C4\uB2E8 \uC2DC\uC791(30\uCD08)"],
    "\u8A3A\u65AD\u306E\u958B\u59CB\u5F8C\u306F\u30DD\u30C3\u30D7\u30A2\u30C3\u30D7\u3092\u9589\u3058\u3066\u64CD\u4F5C\u3057\u3001\u518D\u5EA6\u958B\u3044\u3066\u7D50\u679C\u3092\u4FDD\u5B58\u3067\u304D\u307E\u3059\u3002": ["Close this popup, reproduce the issue and reopen it to save the results.", "\u5173\u95ED\u5F39\u7A97\uFF0C\u91CD\u73B0\u95EE\u9898\u540E\u91CD\u65B0\u6253\u5F00\u5E76\u4FDD\u5B58\u7ED3\u679C\u3002", "\u95DC\u9589\u5F48\u51FA\u8996\u7A97\uFF0C\u91CD\u73FE\u554F\u984C\u5F8C\u91CD\u65B0\u958B\u555F\u4E26\u5132\u5B58\u7D50\u679C\u3002", "\uD31D\uC5C5\uC744 \uB2EB\uACE0 \uBB38\uC81C\uB97C \uC7AC\uD604\uD55C \uD6C4 \uB2E4\uC2DC \uC5F4\uC5B4 \uACB0\uACFC\uB97C \uC800\uC7A5\uD558\uC138\uC694."],
    "\u8A2D\u5B9A\u306E\u5FA9\u5143 | Project Dock for ChatGPT": ["Restore settings \xB7 Project Dock for ChatGPT", "\u6062\u590D\u8BBE\u7F6E \xB7 Project Dock for ChatGPT", "\u9084\u539F\u8A2D\u5B9A \xB7 Project Dock for ChatGPT", "\uC124\uC815 \uBCF5\uC6D0 \xB7 Project Dock for ChatGPT"],
    "\u4FDD\u5B58\u72B6\u614B\u3092\u78BA\u8A8D\u3057\u3066\u3044\u307E\u3059": ["Checking storage\u2026", "\u6B63\u5728\u68C0\u67E5\u5B58\u50A8\u2026", "\u6B63\u5728\u6AA2\u67E5\u5132\u5B58\u72C0\u614B\u2026", "\uC800\uC7A5 \uC0C1\uD0DC \uD655\uC778 \uC911\u2026"],
    "PIN\u304C\u9055\u3044\u307E\u3059\u3002\u3042\u3068{n}\u56DE\u9593\u9055\u3048\u308B\u3068\u3001\u30DE\u30B9\u30BF\u30FC\u30D1\u30B9\u30EF\u30FC\u30C9\u304C\u5FC5\u8981\u306B\u306A\u308A\u307E\u3059\u3002": ["Wrong PIN. After {n} more wrong attempts you will need your master password.", "PIN\u9519\u8BEF\u3002\u518D\u8F93\u9519{n}\u6B21\u540E\u9700\u8981\u8F93\u5165\u4E3B\u5BC6\u7801\u3002", "PIN\u932F\u8AA4\u3002\u518D\u8F38\u932F{n}\u6B21\u5F8C\u9700\u8981\u8F38\u5165\u4E3B\u5BC6\u78BC\u3002", "PIN\uC774 \uD2C0\uB838\uC2B5\uB2C8\uB2E4. {n}\uBC88 \uB354 \uD2C0\uB9AC\uBA74 \uB9C8\uC2A4\uD130 \uBE44\uBC00\uBC88\uD638\uAC00 \uD544\uC694\uD569\uB2C8\uB2E4."],
    "PIN\u306F\u4F7F\u3048\u306A\u304F\u306A\u308A\u307E\u3057\u305F\u3002\u30DE\u30B9\u30BF\u30FC\u30D1\u30B9\u30EF\u30FC\u30C9\u3067\u89E3\u9664\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["The PIN can no longer be used. Unlock with your master password.", "PIN\u5DF2\u5931\u6548\u3002\u8BF7\u4F7F\u7528\u4E3B\u5BC6\u7801\u89E3\u9501\u3002", "PIN\u5DF2\u5931\u6548\u3002\u8ACB\u4F7F\u7528\u4E3B\u5BC6\u78BC\u89E3\u9396\u3002", "PIN\uC744 \uB354 \uC774\uC0C1 \uC0AC\uC6A9\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4. \uB9C8\uC2A4\uD130 \uBE44\uBC00\uBC88\uD638\uB85C \uC7A0\uAE08\uC744 \uD574\uC81C\uD558\uC138\uC694."],
    "PIN\u3067\u89E3\u9664": ["Unlock with PIN", "\u4F7F\u7528PIN\u89E3\u9501", "\u4F7F\u7528PIN\u89E3\u9396", "PIN\uC73C\uB85C \uC7A0\uAE08 \uD574\uC81C"],
    "\u30DE\u30B9\u30BF\u30FC\u30D1\u30B9\u30EF\u30FC\u30C9\u3067\u89E3\u9664": ["Unlock with master password", "\u4F7F\u7528\u4E3B\u5BC6\u7801\u89E3\u9501", "\u4F7F\u7528\u4E3B\u5BC6\u78BC\u89E3\u9396", "\uB9C8\uC2A4\uD130 \uBE44\uBC00\uBC88\uD638\uB85C \uC7A0\uAE08 \uD574\uC81C"],
    "\u4ECA\u3059\u3050\u30ED\u30C3\u30AF": ["Lock now", "\u7ACB\u5373\u9501\u5B9A", "\u7ACB\u5373\u9396\u5B9A", "\uC9C0\uAE08 \uC7A0\uADF8\uAE30"],
    "\u30ED\u30C3\u30AF\u3068PIN": ["Lock and PIN", "\u9501\u5B9A\u4E0EPIN", "\u9396\u5B9A\u8207PIN", "\uC7A0\uAE08 \uBC0F PIN"],
    "PIN\u306F\u3001Firefox\u3092\u8D77\u52D5\u3057\u3066\u30DE\u30B9\u30BF\u30FC\u30D1\u30B9\u30EF\u30FC\u30C9\u3067\u4E00\u5EA6\u89E3\u9664\u3057\u305F\u3042\u3068\u3001\u9589\u3058\u308B\u307E\u3067\u306E\u9593\u3060\u3051\u4F7F\u3048\u307E\u3059\u30025\u56DE\u9593\u9055\u3048\u308B\u3068\u30DE\u30B9\u30BF\u30FC\u30D1\u30B9\u30EF\u30FC\u30C9\u304C\u5FC5\u8981\u306B\u306A\u308A\u307E\u3059\u3002": ["The PIN works only after you unlock once with your master password, until Firefox is closed. After 5 wrong attempts you need the master password.", "PIN\u4EC5\u5728\u542F\u52A8Firefox\u5E76\u7528\u4E3B\u5BC6\u7801\u89E3\u9501\u4E00\u6B21\u4E4B\u540E\u3001\u5173\u95EDFirefox\u4E4B\u524D\u53EF\u7528\u3002\u8F93\u95195\u6B21\u540E\u9700\u8981\u8F93\u5165\u4E3B\u5BC6\u7801\u3002", "PIN\u50C5\u5728\u555F\u52D5Firefox\u4E26\u4EE5\u4E3B\u5BC6\u78BC\u89E3\u9396\u4E00\u6B21\u4E4B\u5F8C\u3001\u95DC\u9589Firefox\u4E4B\u524D\u53EF\u7528\u3002\u8F38\u932F5\u6B21\u5F8C\u9700\u8981\u8F38\u5165\u4E3B\u5BC6\u78BC\u3002", "PIN\uC740 Firefox\uB97C \uC2DC\uC791\uD574 \uB9C8\uC2A4\uD130 \uBE44\uBC00\uBC88\uD638\uB85C \uD55C \uBC88 \uC7A0\uAE08\uC744 \uD574\uC81C\uD55C \uB4A4 Firefox\uB97C \uB2EB\uC744 \uB54C\uAE4C\uC9C0\uB9CC \uC0AC\uC6A9\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4. 5\uBC88 \uD2C0\uB9AC\uBA74 \uB9C8\uC2A4\uD130 \uBE44\uBC00\uBC88\uD638\uAC00 \uD544\uC694\uD569\uB2C8\uB2E4."],
    "\u4F7F\u308F\u306A\u3044\u3068\u304D\u306B\u81EA\u52D5\u3067\u30ED\u30C3\u30AF": ["Lock automatically when not in use", "\u95F2\u7F6E\u65F6\u81EA\u52A8\u9501\u5B9A", "\u9592\u7F6E\u6642\u81EA\u52D5\u9396\u5B9A", "\uC0AC\uC6A9\uD558\uC9C0 \uC54A\uC744 \uB54C \uC790\uB3D9 \uC7A0\uAE08"],
    "\u3057\u306A\u3044": ["Never", "\u4ECE\u4E0D", "\u6C38\u4E0D", "\uC548 \uD568"],
    "5\u5206\u5F8C": ["After 5 minutes", "5\u5206\u949F\u540E", "5\u5206\u9418\u5F8C", "5\uBD84 \uD6C4"],
    "15\u5206\u5F8C": ["After 15 minutes", "15\u5206\u949F\u540E", "15\u5206\u9418\u5F8C", "15\uBD84 \uD6C4"],
    "30\u5206\u5F8C": ["After 30 minutes", "30\u5206\u949F\u540E", "30\u5206\u9418\u5F8C", "30\uBD84 \uD6C4"],
    "60\u5206\u5F8C": ["After 60 minutes", "60\u5206\u949F\u540E", "60\u5206\u9418\u5F8C", "60\uBD84 \uD6C4"],
    "\u65B0\u3057\u3044PIN\uFF08\u6570\u5B576\u6841\u4EE5\u4E0A\uFF09": ["New PIN (6 or more digits)", "\u65B0PIN\uFF08\u81F3\u5C116\u4F4D\u6570\u5B57\uFF09", "\u65B0PIN\uFF08\u81F3\u5C116\u4F4D\u6578\u5B57\uFF09", "\uC0C8 PIN(\uC22B\uC790 6\uC790\uB9AC \uC774\uC0C1)"],
    "PIN\u3092\u8A2D\u5B9A": ["Set PIN", "\u8BBE\u7F6EPIN", "\u8A2D\u5B9APIN", "PIN \uC124\uC815"],
    "PIN\u3092\u524A\u9664": ["Remove PIN", "\u5220\u9664PIN", "\u522A\u9664PIN", "PIN \uC0AD\uC81C"],
    "PIN\u306F\u8A2D\u5B9A\u6E08\u307F\u3067\u3059\u3002\u65B0\u3057\u3044PIN\u3092\u5165\u529B\u3059\u308B\u3068\u5909\u66F4\u3067\u304D\u307E\u3059\u3002": ["A PIN is set. Enter a new one to change it.", "\u5DF2\u8BBE\u7F6EPIN\u3002\u8F93\u5165\u65B0PIN\u5373\u53EF\u66F4\u6539\u3002", "\u5DF2\u8A2D\u5B9APIN\u3002\u8F38\u5165\u65B0PIN\u5373\u53EF\u8B8A\u66F4\u3002", "PIN\uC774 \uC124\uC815\uB418\uC5B4 \uC788\uC2B5\uB2C8\uB2E4. \uC0C8 PIN\uC744 \uC785\uB825\uD558\uBA74 \uBCC0\uACBD\uB429\uB2C8\uB2E4."],
    "PIN\u306F\u672A\u8A2D\u5B9A\u3067\u3059\u3002": ["No PIN is set.", "\u5C1A\u672A\u8BBE\u7F6EPIN\u3002", "\u5C1A\u672A\u8A2D\u5B9APIN\u3002", "PIN\uC774 \uC124\uC815\uB418\uC9C0 \uC54A\uC558\uC2B5\uB2C8\uB2E4."],
    "\u81EA\u52D5\u30ED\u30C3\u30AF\u306E\u6642\u9593\u3092\u5909\u66F4\u3057\u307E\u3057\u305F\u3002": ["Automatic lock time updated.", "\u5DF2\u66F4\u6539\u81EA\u52A8\u9501\u5B9A\u65F6\u95F4\u3002", "\u5DF2\u8B8A\u66F4\u81EA\u52D5\u9396\u5B9A\u6642\u9593\u3002", "\uC790\uB3D9 \uC7A0\uAE08 \uC2DC\uAC04\uC744 \uBCC0\uACBD\uD588\uC2B5\uB2C8\uB2E4."],
    "PIN\u306F\u6570\u5B576\u6841\u4EE5\u4E0A\u3067\u30012\u56DE\u540C\u3058\u3082\u306E\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002\u540C\u3058\u6570\u5B57\u306E\u7E70\u308A\u8FD4\u3057\u3084\u9023\u756A\u306F\u4F7F\u3048\u307E\u305B\u3093\u3002": ["Enter the same PIN twice, with 6 or more digits. Repeated digits and simple sequences are not allowed.", "\u8BF7\u8F93\u5165\u4E24\u6B21\u76F8\u540C\u7684PIN\uFF08\u81F3\u5C116\u4F4D\u6570\u5B57\uFF09\u3002\u4E0D\u80FD\u4F7F\u7528\u91CD\u590D\u6570\u5B57\u6216\u8FDE\u7EED\u6570\u5B57\u3002", "\u8ACB\u8F38\u5165\u5169\u6B21\u76F8\u540C\u7684PIN\uFF08\u81F3\u5C116\u4F4D\u6578\u5B57\uFF09\u3002\u4E0D\u80FD\u4F7F\u7528\u91CD\u8907\u6578\u5B57\u6216\u9023\u7E8C\u6578\u5B57\u3002", "\uC22B\uC790 6\uC790\uB9AC \uC774\uC0C1\uC758 \uAC19\uC740 PIN\uC744 \uB450 \uBC88 \uC785\uB825\uD558\uC138\uC694. \uAC19\uC740 \uC22B\uC790 \uBC18\uBCF5\uC774\uB098 \uC5F0\uC18D\uB41C \uC22B\uC790\uB294 \uC0AC\uC6A9\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4."],
    "PIN\u3092\u8A2D\u5B9A\u3057\u307E\u3057\u305F\u3002": ["PIN set.", "\u5DF2\u8BBE\u7F6EPIN\u3002", "\u5DF2\u8A2D\u5B9APIN\u3002", "PIN\uC744 \uC124\uC815\uD588\uC2B5\uB2C8\uB2E4."],
    "PIN\u3092\u524A\u9664\u3057\u307E\u3057\u305F\u3002": ["PIN removed.", "\u5DF2\u5220\u9664PIN\u3002", "\u5DF2\u522A\u9664PIN\u3002", "PIN\uC744 \uC0AD\uC81C\uD588\uC2B5\uB2C8\uB2E4."],
    "\u5909\u66F4\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u30DE\u30B9\u30BF\u30FC\u30D1\u30B9\u30EF\u30FC\u30C9\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Could not make the change. Check your master password.", "\u65E0\u6CD5\u66F4\u6539\u3002\u8BF7\u68C0\u67E5\u4E3B\u5BC6\u7801\u3002", "\u7121\u6CD5\u8B8A\u66F4\u3002\u8ACB\u6AA2\u67E5\u4E3B\u5BC6\u78BC\u3002", "\uBCC0\uACBD\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4. \uB9C8\uC2A4\uD130 \uBE44\uBC00\uBC88\uD638\uB97C \uD655\uC778\uD558\uC138\uC694."],
    "\u65E7\u7248\u3067\u4F5C\u3063\u305F\u540C\u671F\u306E\u9375\u306F\u3001\u30DE\u30B9\u30BF\u30FC\u30D1\u30B9\u30EF\u30FC\u30C9\u3067\u4FDD\u8B77\u3055\u308C\u3066\u3044\u307E\u305B\u3093\u3002\u540C\u671F\u7528\u30D1\u30B9\u30D5\u30EC\u30FC\u30BA\u3092\u5165\u529B\u3057\u3001\u300C\u65E2\u5B58\u306E\u540C\u671F\u306B\u63A5\u7D9A\u300D\u3092\u62BC\u3059\u3068\u4FDD\u8B77\u3055\u308C\u307E\u3059\u3002": ["The sync key made by an older version is not protected by your master password. To protect it, enter your sync passphrase and connect to the existing sync.", "\u65E7\u7248\u521B\u5EFA\u7684\u540C\u6B65\u5BC6\u94A5\u4E0D\u53D7\u4E3B\u5BC6\u7801\u4FDD\u62A4\u3002\u8F93\u5165\u540C\u6B65\u5BC6\u7801\u77ED\u8BED\u5E76\u8FDE\u63A5\u5230\u73B0\u6709\u540C\u6B65\u540E\u5373\u53EF\u53D7\u5230\u4FDD\u62A4\u3002", "\u820A\u7248\u5EFA\u7ACB\u7684\u540C\u6B65\u91D1\u9470\u4E0D\u53D7\u4E3B\u5BC6\u78BC\u4FDD\u8B77\u3002\u8F38\u5165\u540C\u6B65\u901A\u95DC\u5BC6\u8A9E\u4E26\u9023\u63A5\u81F3\u73FE\u6709\u540C\u6B65\u5F8C\u5373\u53EF\u53D7\u5230\u4FDD\u8B77\u3002", "\uC774\uC804 \uBC84\uC804\uC5D0\uC11C \uB9CC\uB4E0 \uB3D9\uAE30\uD654 \uD0A4\uB294 \uB9C8\uC2A4\uD130 \uBE44\uBC00\uBC88\uD638\uB85C \uBCF4\uD638\uB418\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4. \uB3D9\uAE30\uD654 \uC554\uD638\uB97C \uC785\uB825\uD558\uACE0 \uAE30\uC874 \uB3D9\uAE30\uD654\uC5D0 \uC5F0\uACB0\uD558\uBA74 \uBCF4\uD638\uB429\uB2C8\uB2E4."],
    "\u30DE\u30B9\u30BF\u30FC\u30D1\u30B9\u30EF\u30FC\u30C9": ["Master password", "\u4E3B\u5BC6\u7801", "\u4E3B\u5BC6\u78BC", "\uB9C8\uC2A4\uD130 \uBE44\uBC00\uBC88\uD638"],
    "\u3053\u306EPC\u306E\u8A2D\u5B9A\u3068\u81EA\u52D5\u4FDD\u5B58\u5C65\u6B74\u306F\u6697\u53F7\u5316\u3055\u308C\u3066\u3044\u307E\u3059\u3002": ["Settings and automatic backups on this PC are encrypted.", "\u672C\u673A\u8BBE\u7F6E\u548C\u81EA\u52A8\u4FDD\u5B58\u8BB0\u5F55\u5DF2\u52A0\u5BC6\u3002", "\u672C\u6A5F\u8A2D\u5B9A\u548C\u81EA\u52D5\u5132\u5B58\u7D00\u9304\u5DF2\u52A0\u5BC6\u3002", "\uC774 PC\uC758 \uC124\uC815\uACFC \uC790\uB3D9 \uC800\uC7A5 \uAE30\uB85D\uC740 \uC554\uD638\uD654\uB429\uB2C8\uB2E4."],
    "\u8A2D\u5B9A\u306E\u4FDD\u8B77\u3068\u5FA9\u5143": ["Protect and restore settings", "\u4FDD\u62A4\u548C\u6062\u590D\u8BBE\u7F6E", "\u4FDD\u8B77\u8207\u9084\u539F\u8A2D\u5B9A", "\uC124\uC815 \uBCF4\uD638 \uBC0F \uBCF5\uC6D0"],
    "\u73FE\u5728\u306E\u30D5\u30A9\u30EB\u30C0\u30FC\u304C\u63C3\u3063\u3066\u3044\u308C\u3070\u3001\u4F55\u3082\u5909\u66F4\u305B\u305A\u306B\u3053\u306E\u30BF\u30D6\u3092\u9589\u3058\u3066\u304F\u3060\u3055\u3044\u3002": ["If all folders are present, you can close this tab.", "\u5982\u679C\u6587\u4EF6\u5939\u9F50\u5168\uFF0C\u53EF\u4EE5\u5173\u95ED\u6B64\u6807\u7B7E\u9875\u3002", "\u5982\u679C\u8CC7\u6599\u593E\u9F4A\u5168\uFF0C\u53EF\u4EE5\u95DC\u9589\u6B64\u5206\u9801\u3002", "\uD3F4\uB354\uAC00 \uBAA8\uB450 \uBCF4\uC774\uBA74 \uC774 \uD0ED\uC744 \uB2EB\uC73C\uC138\uC694."],
    "\u3053\u306EPC\u306E\u8D77\u52D5\u8A2D\u5B9A": ["Startup settings", "\u672C\u673A\u542F\u52A8\u8BBE\u7F6E", "\u672C\u6A5F\u555F\u52D5\u8A2D\u5B9A", "\uC774 PC\uC758 \uC2DC\uC791 \uC124\uC815"],
    "\u81EA\u52D5\u89E3\u9664\u3067\u306F\u6697\u53F7\u9375\u3082\u3053\u306EFirefox\u30D7\u30ED\u30D5\u30A3\u30FC\u30EB\u306B\u4FDD\u5B58\u3057\u307E\u3059\u3002\u540C\u3058\u30D7\u30ED\u30D5\u30A3\u30FC\u30EB\u3092\u4F7F\u3048\u308B\u4EBA\u3082\u8A2D\u5B9A\u3092\u958B\u3051\u307E\u3059\u3002\u5171\u6709PC\u3067\u306F\u8D77\u52D5\u6642\u30ED\u30C3\u30AF\u3092\u63A8\u5968\u3057\u307E\u3059\u3002": ["Auto-unlock stores the key in this Firefox profile. Anyone using it can open your settings. Use startup lock on shared computers.", "\u81EA\u52A8\u89E3\u9501\u4F1A\u5C06\u5BC6\u94A5\u4FDD\u5B58\u5728\u6B64Firefox\u4E2A\u4EBA\u8D44\u6599\u4E2D\u3002\u4F7F\u7528\u8BE5\u4E2A\u4EBA\u8D44\u6599\u7684\u4EBA\u5747\u53EF\u6253\u5F00\u8BBE\u7F6E\u3002\u5171\u7528\u7535\u8111\u5EFA\u8BAE\u542F\u7528\u542F\u52A8\u9501\u3002", "\u81EA\u52D5\u89E3\u9396\u6703\u5C07\u91D1\u9470\u5132\u5B58\u5728\u6B64Firefox\u500B\u4EBA\u8CC7\u6599\u4E2D\u3002\u4F7F\u7528\u6B64\u8A2D\u5B9A\u6A94\u7684\u4EBA\u90FD\u80FD\u958B\u555F\u8A2D\u5B9A\u3002\u5171\u7528\u96FB\u8166\u5EFA\u8B70\u555F\u7528\u555F\u52D5\u9396\u5B9A\u3002", "\uC790\uB3D9 \uC7A0\uAE08 \uD574\uC81C \uD0A4\uB294 \uC774 Firefox \uD504\uB85C\uD544\uC5D0 \uC800\uC7A5\uB429\uB2C8\uB2E4. \uD504\uB85C\uD544 \uC0AC\uC6A9\uC790\uB77C\uBA74 \uC124\uC815\uC744 \uC5F4 \uC218 \uC788\uC2B5\uB2C8\uB2E4. \uACF5\uC6A9 PC\uC5D0\uC11C\uB294 \uC2DC\uC791 \uC2DC \uC7A0\uAE08\uC744 \uAD8C\uC7A5\uD569\uB2C8\uB2E4."],
    "\u78BA\u8A8D\u7528\u306B\u518D\u5165\u529B": ["Confirm passphrase", "\u786E\u8BA4\u5BC6\u7801\u77ED\u8BED", "\u78BA\u8A8D\u901A\u95DC\u5BC6\u8A9E", "\uC554\uD638 \uD655\uC778"],
    "\u5909\u66F4\u3059\u308B": ["Apply", "\u5E94\u7528", "\u5957\u7528", "\uC801\uC6A9"],
    "\u73FE\u5728\u306E\u8A2D\u5B9A": ["Current settings", "\u5F53\u524D\u8BBE\u7F6E", "\u76EE\u524D\u8A2D\u5B9A", "\uD604\uC7AC \uC124\uC815"],
    "\u3053\u306EPC\u3060\u3051\u3067\u4F7F\u3046\u5834\u5408\u306F\u8A2D\u5B9A\u4E0D\u8981\u3067\u3059\u3002\u5225\u306EPC\u3067\u4F7F\u3046\u5834\u5408\u306F\u3001\u540C\u3058Mozilla\u30A2\u30AB\u30A6\u30F3\u30C8\u3067Firefox\u306E\u62E1\u5F35\u6A5F\u80FD\u306E\u540C\u671F\u3092\u30AA\u30F3\u306B\u3057\u3001\u5404PC\u3067\u4E0B\u306E\u8A2D\u5B9A\u3092\u884C\u3044\u307E\u3059\u3002": ["No setup is needed for one PC. For multiple PCs, enable Firefox extension sync with the same Mozilla account and configure each PC below.", "\u4EC5\u672C\u673A\u4F7F\u7528\u65E0\u9700\u8BBE\u7F6E\u3002\u8DE8\u7535\u8111\u4F7F\u7528\u8BF7\u7528\u540C\u4E00Mozilla\u8D26\u53F7\u5F00\u542FFirefox\u6269\u5C55\u7A0B\u5E8F\u540C\u6B65\uFF0C\u5E76\u5728\u5404\u7535\u8111\u4E0A\u5B8C\u6210\u4EE5\u4E0B\u8BBE\u7F6E\u3002", "\u50C5\u672C\u6A5F\u4F7F\u7528\u7121\u9700\u8A2D\u5B9A\u3002\u8DE8\u96FB\u8166\u4F7F\u7528\u8ACB\u4EE5\u76F8\u540CMozilla\u5E33\u6236\u958B\u555FFirefox\u64F4\u5145\u529F\u80FD\u540C\u6B65\uFF0C\u4E26\u5728\u5404\u96FB\u8166\u5B8C\u6210\u4E0B\u5217\u8A2D\u5B9A\u3002", "\uD55C PC\uC5D0\uC11C\uB9CC \uC0AC\uC6A9\uD558\uBA74 \uC124\uC815\uC774 \uD544\uC694 \uC5C6\uC2B5\uB2C8\uB2E4. \uC5EC\uB7EC PC\uC5D0\uC11C\uB294 \uAC19\uC740 Mozilla \uACC4\uC815\uC73C\uB85C Firefox \uD655\uC7A5 \uD504\uB85C\uADF8\uB7A8 \uB3D9\uAE30\uD654\uB97C \uCF1C\uACE0 \uAC01 PC\uC5D0\uC11C \uC544\uB798 \uC124\uC815\uC744 \uC644\uB8CC\uD558\uC138\uC694."],
    "\u73FE\u5728\u306E\u8A2D\u5B9A\u3092\u6697\u53F7\u5316\u3057\u3066\u4FDD\u5B58": ["Save encrypted settings", "\u4FDD\u5B58\u52A0\u5BC6\u8BBE\u7F6E", "\u5132\u5B58\u52A0\u5BC6\u8A2D\u5B9A", "\uC124\uC815 \uC554\uD638\uD654 \uC800\uC7A5"],
    "\u540C\u671F\u306F\u4EFB\u610F\u3067\u3059\u3002\u5404PC\u3067\u540C\u3058\u30D1\u30B9\u30D5\u30EC\u30FC\u30BA\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002\u5FA9\u53F7\u7528\u306E\u9375\u306F\u3001\u3053\u306EPC\u306E\u8A2D\u5B9A\u3068\u4E00\u7DD2\u306B\u6697\u53F7\u5316\u3057\u3066\u4FDD\u5B58\u3057\u307E\u3059\u3002\u540C\u671F\u5BFE\u8C61\u306F\u30D5\u30A9\u30EB\u30C0\u30FC\u30FB\u6240\u5C5E\u30FB\u30B9\u30BF\u30FC\u30FB\u4E26\u3073\u9806\u30FB\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u306E\u7D75\u6587\u5B57\u3068\u8272\u3001\u304A\u3088\u3073\u30AA\u30F3\u306B\u3057\u305F\u5834\u5408\u306E\u30D4\u30F3\u7167\u5408\u60C5\u5831\u3067\u3059\u3002": ["Use the same passphrase on each PC. The key is encrypted together with the settings on this PC. Sync includes folders, assignments, stars, order, project emoji and colors, and optional pin matching.", "\u5404\u7535\u8111\u4F7F\u7528\u540C\u4E00\u5BC6\u7801\u77ED\u8BED\u3002\u5BC6\u94A5\u4E0E\u672C\u673A\u8BBE\u7F6E\u4E00\u8D77\u52A0\u5BC6\u4FDD\u5B58\u3002\u540C\u6B65\u6587\u4EF6\u5939\u3001\u5F52\u5C5E\u3001\u661F\u6807\u3001\u6392\u5E8F\u3001\u9879\u76EE\u8868\u60C5\u7B26\u53F7\u548C\u989C\u8272\u53CA\u53EF\u9009\u7684\u7F6E\u9876\u5339\u914D\u4FE1\u606F\u3002", "\u5404\u96FB\u8166\u4F7F\u7528\u76F8\u540C\u901A\u95DC\u5BC6\u8A9E\u3002\u91D1\u9470\u8207\u672C\u6A5F\u8A2D\u5B9A\u4E00\u8D77\u52A0\u5BC6\u5132\u5B58\u3002\u540C\u6B65\u8CC7\u6599\u593E\u3001\u6B78\u5C6C\u3001\u661F\u865F\u3001\u6392\u5E8F\u3001\u5C08\u6848\u8868\u60C5\u7B26\u865F\u8207\u984F\u8272\uFF0C\u4EE5\u53CA\u9078\u7528\u7684\u91D8\u9078\u6BD4\u5C0D\u8CC7\u8A0A\u3002", "\uAC01 PC\uC5D0\uC11C \uAC19\uC740 \uC554\uD638\uB97C \uC0AC\uC6A9\uD558\uC138\uC694. \uD0A4\uB294 \uC774 PC\uC758 \uC124\uC815\uACFC \uD568\uAED8 \uC554\uD638\uD654\uB418\uC5B4 \uC800\uC7A5\uB429\uB2C8\uB2E4. \uD3F4\uB354, \uC18C\uC18D, \uBCC4\uD45C, \uC21C\uC11C, \uD504\uB85C\uC81D\uD2B8 \uC774\uBAA8\uC9C0 \uBC0F \uC0C9\uC0C1\uACFC \uC120\uD0DD\uD55C \uACBD\uC6B0 \uACE0\uC815 \uB300\uC870 \uC815\uBCF4\uAC00 \uB3D9\uAE30\uD654\uB429\uB2C8\uB2E4."],
    "\u6700\u521D\u306EPC\u3060\u3051\u3067\u65B0\u898F\u4F5C\u6210\u3057\u307E\u3059\u3002\u4ED6\u306EPC\u3067\u306F\u540C\u671F\u30C7\u30FC\u30BF\u304C\u5C4A\u3044\u3066\u304B\u3089\u63A5\u7D9A\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Start sync on the first PC only. On other PCs, wait for sync data before connecting.", "\u4EC5\u5728\u7B2C\u4E00\u53F0\u7535\u8111\u521B\u5EFA\u540C\u6B65\u3002\u5176\u4ED6\u7535\u8111\u8BF7\u7B49\u5F85\u540C\u6B65\u6570\u636E\u5230\u8FBE\u540E\u518D\u8FDE\u63A5\u3002", "\u53EA\u5728\u7B2C\u4E00\u53F0\u96FB\u8166\u5EFA\u7ACB\u540C\u6B65\u3002\u5176\u4ED6\u96FB\u8166\u8ACB\u7B49\u540C\u6B65\u8CC7\u6599\u9001\u9054\u5F8C\u518D\u9023\u63A5\u3002", "\uCCAB PC\uC5D0\uC11C\uB9CC \uC0C8\uB85C \uB9CC\uB4DC\uC138\uC694. \uB2E4\uB978 PC\uB294 \uB3D9\uAE30\uD654 \uB370\uC774\uD130\uAC00 \uB3C4\uCC29\uD55C \uD6C4 \uC5F0\uACB0\uD558\uC138\uC694."],
    "\u3053\u306EPC\u3067\u65B0\u898F\u4F5C\u6210": ["Start sync on this PC", "\u5728\u672C\u673A\u521B\u5EFA\u540C\u6B65", "\u5728\u672C\u6A5F\u5EFA\u7ACB\u540C\u6B65", "\uC774 PC\uC5D0\uC11C \uC0C8\uB85C \uB9CC\uB4E4\uAE30"],
    "\u65E2\u5B58\u306E\u540C\u671F\u306B\u63A5\u7D9A": ["Connect to existing sync", "\u8FDE\u63A5\u73B0\u6709\u540C\u6B65", "\u9023\u63A5\u73FE\u6709\u540C\u6B65", "\uAE30\uC874 \uB3D9\uAE30\uD654\uC5D0 \uC5F0\uACB0"],
    "\u3053\u306EPC\u3067\u540C\u671F\u3092\u505C\u6B62": ["Stop sync on this PC", "\u505C\u6B62\u672C\u673A\u540C\u6B65", "\u505C\u6B62\u672C\u6A5F\u540C\u6B65", "\uC774 PC\uC5D0\uC11C \uB3D9\uAE30\uD654 \uC911\uC9C0"],
    "\u65E7\u7248\u306E\u540C\u671F\u30C7\u30FC\u30BF\u306B\u3064\u3044\u3066": ["Legacy sync data", "\u65E7\u7248\u540C\u6B65\u6570\u636E", "\u820A\u7248\u540C\u6B65\u8CC7\u6599", "\uC774\uC804 \uBC84\uC804 \uB3D9\uAE30\uD654 \uB370\uC774\uD130"],
    "\u65E7\u7248\u7528\u306E\u540C\u671F\u30C7\u30FC\u30BF\u3092\u524A\u9664\u3059\u308B": ["Delete legacy sync data", "\u5220\u9664\u65E7\u7248\u540C\u6B65\u6570\u636E", "\u522A\u9664\u820A\u7248\u540C\u6B65\u8CC7\u6599", "\uC774\uC804 \uB3D9\uAE30\uD654 \uB370\uC774\uD130 \uC0AD\uC81C"],
    "\u65E7\u7248\u7528\u30C7\u30FC\u30BF\u306E\u307F\u524A\u9664": ["Delete legacy data only", "\u4EC5\u5220\u9664\u65E7\u7248\u6570\u636E", "\u50C5\u522A\u9664\u820A\u7248\u8CC7\u6599", "\uC774\uC804 \uB370\uC774\uD130\uB9CC \uC0AD\uC81C"],
    "\u3053\u306EPC\u306E\u81EA\u52D5\u4FDD\u5B58\u5C65\u6B74\uFF08\u6700\u592730\u4EF6\uFF09": ["Automatic backups on this PC (up to 30)", "\u672C\u673A\u81EA\u52A8\u4FDD\u5B58\u8BB0\u5F55\uFF08\u6700\u591A30\u6761\uFF09", "\u672C\u6A5F\u81EA\u52D5\u5132\u5B58\u7D00\u9304\uFF08\u6700\u591A30\u7B46\uFF09", "\uC774 PC\uC758 \uC790\uB3D9 \uC800\uC7A5 \uAE30\uB85D(\uCD5C\uB300 30\uAC1C)"],
    "\u5FA9\u5143\u3059\u308B\u65E5\u6642\u3092\u9078\u629E": ["Choose a restore point", "\u9009\u62E9\u6062\u590D\u65F6\u95F4", "\u9078\u64C7\u9084\u539F\u6642\u9593", "\uBCF5\uC6D0 \uC2DC\uC810 \uC120\uD0DD"],
    "\u5FA9\u5143\u3059\u308B\u3068\u73FE\u5728\u306E\u8A2D\u5B9A\u3092\u7F6E\u304D\u63DB\u3048\u307E\u3059\u3002\u624B\u52D5\u9806\u30FB\u30B9\u30BF\u30FC\u30FB\u30D5\u30A9\u30EB\u30C0\u30FC\u306E\u5FA9\u5143\u306F\u6700\u65B0\u306E\u7DE8\u96C6\u3068\u3057\u3066Firefox\u540C\u671F\u4E2D\u306E\u4ED6\u306EPC\u306B\u3082\u53CD\u6620\u3055\u308C\u307E\u3059\u3002": ["Restoring replaces current settings. Order, stars and folders will count as the latest edits on other synced PCs.", "\u6062\u590D\u5C06\u66FF\u6362\u5F53\u524D\u8BBE\u7F6E\u3002\u6392\u5E8F\u3001\u661F\u6807\u548C\u6587\u4EF6\u5939\u5C06\u4F5C\u4E3A\u6700\u65B0\u4FEE\u6539\u540C\u6B65\u5230\u5176\u4ED6\u7535\u8111\u3002", "\u9084\u539F\u6703\u53D6\u4EE3\u76EE\u524D\u8A2D\u5B9A\u3002\u6392\u5E8F\u3001\u661F\u865F\u548C\u8CC7\u6599\u593E\u5C07\u8996\u70BA\u6700\u65B0\u4FEE\u6539\u540C\u6B65\u5230\u5176\u4ED6\u96FB\u8166\u3002", "\uBCF5\uC6D0\uD558\uBA74 \uD604\uC7AC \uC124\uC815\uC774 \uB300\uCCB4\uB429\uB2C8\uB2E4. \uC21C\uC11C, \uBCC4\uD45C, \uD3F4\uB354\uAC00 \uCD5C\uC2E0 \uBCC0\uACBD\uC73C\uB85C \uB2E4\uB978 PC\uC5D0\uB3C4 \uB3D9\uAE30\uD654\uB429\uB2C8\uB2E4."],
    "\u3053\u306E\u5185\u5BB9\u3092\u6697\u53F7\u5316\u3057\u3066\u4FDD\u5B58": ["Save this encrypted copy", "\u52A0\u5BC6\u4FDD\u5B58\u6B64\u5185\u5BB9", "\u52A0\u5BC6\u5132\u5B58\u6B64\u5167\u5BB9", "\uC774 \uB0B4\uC6A9 \uC554\uD638\uD654 \uC800\uC7A5"],
    "\u3053\u306E\u5185\u5BB9\u3067\u5FA9\u5143": ["Restore these settings", "\u6062\u590D\u8FD9\u4E9B\u8BBE\u7F6E", "\u9084\u539F\u9019\u4E9B\u8A2D\u5B9A", "\uC774 \uC124\uC815\uC73C\uB85C \uBCF5\uC6D0"],
    "\u306F\u3058\u3081\u306B\uFF5CProject Dock for ChatGPT": ["Get started \xB7 Project Dock for ChatGPT", "\u5165\u95E8\u6307\u5357 \xB7 Project Dock for ChatGPT", "\u5165\u9580\u6307\u5357 \xB7 Project Dock for ChatGPT", "\uC2DC\uC791\uD558\uAE30 \xB7 Project Dock for ChatGPT"],
    "\u3044\u3064\u3082\u306E\u30B5\u30A4\u30C9\u30D0\u30FC\u3067\u3001\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3092\u6574\u7406": ["Organize projects in your ChatGPT sidebar", "\u5728ChatGPT\u4FA7\u8FB9\u680F\u6574\u7406\u9879\u76EE", "\u5728ChatGPT\u5074\u908A\u6B04\u6574\u7406\u5C08\u6848", "ChatGPT \uC0AC\uC774\uB4DC\uBC14\uC5D0\uC11C \uD504\uB85C\uC81D\uD2B8 \uC815\uB9AC\uD558\uAE30"],
    "ChatGPT\u3092\u958B\u304F \u2197": ["Open ChatGPT \u2197", "\u6253\u5F00ChatGPT \u2197", "\u958B\u555FChatGPT \u2197", "ChatGPT \uC5F4\uAE30 \u2197"],
    "\u307E\u305A\u306F\u30D5\u30A9\u30EB\u30C0\u30FC\u3092\u4F5C\u6210": ["Create your first folder", "\u521B\u5EFA\u7B2C\u4E00\u4E2A\u6587\u4EF6\u5939", "\u5EFA\u7ACB\u7B2C\u4E00\u500B\u8CC7\u6599\u593E", "\uCCAB \uD3F4\uB354 \uB9CC\uB4E4\uAE30"],
    "\u30D0\u30C3\u30AF\u30A2\u30C3\u30D7": ["Backup", "\u5907\u4EFD", "\u5099\u4EFD", "\uBC31\uC5C5"],
    "\u6700\u4E0A\u4F4D\u306B\u79FB\u52D5": ["Move to root", "\u79FB\u81F3\u9876\u5C42", "\u79FB\u81F3\u9802\u5C64", "\uCD5C\uC0C1\uC704\uB85C \uC774\uB3D9"],
    "\u2713 \u9078\u629E\u4E2D": ["\u2713 Selected", "\u2713 \u5DF2\u9009", "\u2713 \u5DF2\u9078", "\u2713 \uC120\uD0DD\uB428"],
    "\u8A00\u8A9E": ["Language", "\u8BED\u8A00", "\u8A9E\u8A00", "\uC5B8\uC5B4"],
    "\u81EA\u52D5": ["Automatic", "\u81EA\u52A8", "\u81EA\u52D5", "\uC790\uB3D9"],
    "\u5909\u66F4\u5F8C\u306FChatGPT\u3092\u518D\u8AAD\u307F\u8FBC\u307F\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Reload ChatGPT to apply the change.", "\u8BF7\u5237\u65B0ChatGPT\u4EE5\u5E94\u7528\u66F4\u6539\u3002", "\u8ACB\u91CD\u65B0\u8F09\u5165ChatGPT\u4EE5\u5957\u7528\u8B8A\u66F4\u3002", "ChatGPT\uB97C \uC0C8\uB85C\uACE0\uCE68\uD558\uBA74 \uC801\uC6A9\uB429\uB2C8\uB2E4."],
    "\u958B\u3044\u3066\u3044\u308BChatGPT\u3092\u518D\u8AAD\u307F\u8FBC\u307F\u3057\u3001\u30B5\u30A4\u30C9\u30D0\u30FC\u306E\u300C\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u300D\u3092\u5C55\u958B\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Reload ChatGPT and expand Projects in the sidebar.", "\u8BF7\u5237\u65B0ChatGPT\u5E76\u5C55\u5F00\u4FA7\u8FB9\u680F\u4E2D\u7684\u9879\u76EE\u3002", "\u8ACB\u91CD\u65B0\u8F09\u5165ChatGPT\u4E26\u5C55\u958B\u5074\u908A\u6B04\u7684\u5C08\u6848\u3002", "ChatGPT\uB97C \uC0C8\uB85C\uACE0\uCE68\uD558\uACE0 \uC0AC\uC774\uB4DC\uBC14\uC5D0\uC11C \uD504\uB85C\uC81D\uD2B8\uB97C \uD3BC\uCE58\uC138\uC694."],
    "\u300C\u30D5\u30A9\u30EB\u30C0\u30FC\u3092\u4F5C\u6210\u300D\u3092\u62BC\u3057\u3066\u540D\u524D\u3092\u4ED8\u3051\u307E\u3059\u3002\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u540D\u3092\u30D5\u30A9\u30EB\u30C0\u30FC\u306B\u30C9\u30E9\u30C3\u30B0\u3057\u3001\u884C\u304C\u9752\u304F\u306A\u3063\u305F\u3089\u96E2\u3057\u307E\u3059\u3002": ["Click New folder and give it a name. Drag a project onto the folder and release when the row turns blue.", "\u70B9\u51FB\u201C\u65B0\u5EFA\u6587\u4EF6\u5939\u201D\u5E76\u547D\u540D\u3002\u628A\u9879\u76EE\u540D\u79F0\u62D6\u5230\u6587\u4EF6\u5939\u4E0A\uFF0C\u7B49\u8BE5\u884C\u53D8\u84DD\u540E\u677E\u5F00\u3002", "\u9EDE\u9078\u300C\u65B0\u589E\u8CC7\u6599\u593E\u300D\u4E26\u547D\u540D\u3002\u5C07\u5C08\u6848\u540D\u7A31\u62D6\u66F3\u5230\u8CC7\u6599\u593E\uFF0C\u7B49\u8A72\u5217\u8B8A\u85CD\u5F8C\u653E\u958B\u3002", "\uC0C8 \uD3F4\uB354\uB97C \uB204\uB974\uACE0 \uC774\uB984\uC744 \uC9C0\uC815\uD558\uC138\uC694. \uD504\uB85C\uC81D\uD2B8 \uC774\uB984\uC744 \uD3F4\uB354\uB85C \uB4DC\uB798\uADF8\uD558\uACE0 \uD589\uC774 \uD30C\uB780\uC0C9\uC73C\uB85C \uBC14\uB00C\uBA74 \uB193\uC73C\uC138\uC694."],
    "\u2606\u306E\u5DE6\u306E\u30D5\u30A9\u30EB\u30C0\u30FC\u30A2\u30A4\u30B3\u30F3\u304B\u3089\u3001\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u306E\u7D75\u6587\u5B57\u3068\u8272\u3092\u5909\u66F4\u3067\u304D\u307E\u3059\u3002\u300C\u4EFB\u610F\u306E\u8272\u300D\u3067\u306F\u30AB\u30E9\u30FC\u30D4\u30C3\u30AB\u30FC\u3092\u4F7F\u3048\u307E\u3059\u3002": ["Click the folder icon next to \u2606 to change the project emoji and color. Choose Custom color to open the color picker.", "\u70B9\u51FB\u2606\u5DE6\u4FA7\u7684\u6587\u4EF6\u5939\u56FE\u6807\u53EF\u66F4\u6539\u9879\u76EE\u8868\u60C5\u7B26\u53F7\u548C\u989C\u8272\u3002\u9009\u62E9\u81EA\u5B9A\u4E49\u989C\u8272\u5373\u53EF\u4F7F\u7528\u53D6\u8272\u5668\u3002", "\u9EDE\u9078\u2606\u5DE6\u5074\u7684\u8CC7\u6599\u593E\u5716\u793A\u5373\u53EF\u66F4\u6539\u5C08\u6848\u8868\u60C5\u7B26\u865F\u8207\u984F\u8272\u3002\u9078\u53D6\u81EA\u8A02\u984F\u8272\u5373\u53EF\u4F7F\u7528\u8272\u5F69\u9078\u64C7\u5668\u3002", "\u2606 \uC67C\uCABD\uC758 \uD3F4\uB354 \uC544\uC774\uCF58\uC744 \uB20C\uB7EC \uD504\uB85C\uC81D\uD2B8 \uC774\uBAA8\uC9C0\uC640 \uC0C9\uC0C1\uC744 \uBCC0\uACBD\uD558\uC138\uC694. \uC0AC\uC6A9\uC790 \uC9C0\uC815 \uC0C9\uC0C1\uC744 \uC120\uD0DD\uD558\uBA74 \uC0C9\uC0C1 \uC120\uD0DD\uAE30\uB97C \uC0AC\uC6A9\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4."],
    "\u2606\u3092\u62BC\u3059\u3068\u3001\u30D5\u30A9\u30EB\u30C0\u30FC\u5185\u306E\u5148\u982D\u306B\u79FB\u52D5\u3057\u307E\u3059\u3002\u30B9\u30BF\u30FC\u4ED8\u304D\u540C\u58EB\u3001\u30B9\u30BF\u30FC\u306A\u3057\u540C\u58EB\u3067\u3001\u305D\u308C\u305E\u308C\u30C9\u30E9\u30C3\u30B0\u3057\u3066\u4E26\u3079\u66FF\u3048\u3089\u308C\u307E\u3059\u3002": ["Click \u2606 to move a project to the top of its folder. Drag to reorder starred and unstarred projects within their groups.", "\u70B9\u51FB\u2606\u5C06\u9879\u76EE\u79FB\u81F3\u6587\u4EF6\u5939\u9876\u90E8\u3002\u661F\u6807\u548C\u975E\u661F\u6807\u9879\u76EE\u53EF\u5206\u522B\u62D6\u52A8\u6392\u5E8F\u3002", "\u9EDE\u9078\u2606\u5C07\u5C08\u6848\u79FB\u81F3\u8CC7\u6599\u593E\u9802\u7AEF\u3002\u661F\u865F\u8207\u975E\u661F\u865F\u5C08\u6848\u53EF\u5206\u5225\u62D6\u66F3\u6392\u5E8F\u3002", "\u2606\uB97C \uB204\uB974\uBA74 \uD3F4\uB354 \uB9E8 \uC704\uB85C \uC774\uB3D9\uD569\uB2C8\uB2E4. \uBCC4\uD45C\uAC00 \uC788\uB294 \uD56D\uBAA9\uB07C\uB9AC, \uC5C6\uB294 \uD56D\uBAA9\uB07C\uB9AC \uB4DC\uB798\uADF8\uD574 \uC815\uB82C\uD558\uC138\uC694."],
    "\u30D5\u30A9\u30EB\u30C0\u30FC\u306B\u30C9\u30E9\u30C3\u30B0": ["Drag into the folder", "\u62D6\u5165\u6587\u4EF6\u5939", "\u62D6\u66F3\u81F3\u8CC7\u6599\u593E", "\uD3F4\uB354\uB85C \uB4DC\uB798\uADF8"],
    "\u2606\u3067\u5148\u982D\u306B\u79FB\u52D5": ["Star to move to the top", "\u70B9\u2606\u79FB\u5230\u9876\u90E8", "\u9EDE\u2606\u79FB\u81F3\u9802\u7AEF", "\u2606\uB85C \uB9E8 \uC704\uB85C \uC774\uB3D9"],
    "\u7814\u7A76": ["Research", "\u7814\u7A76", "\u7814\u7A76", "\uC5F0\uAD6C"],
    "\u8AD6\u6587": ["Paper", "\u8BBA\u6587", "\u8AD6\u6587", "\uB17C\uBB38"],
    "\u8CC7\u6599": ["Notes", "\u8D44\u6599", "\u8CC7\u6599", "\uC790\uB8CC"],
    "\u4ED6\u306EPC\u3068\u306E\u540C\u671F\u8A2D\u5B9A": ["Sync with other computers", "\u4E0E\u5176\u4ED6\u7535\u8111\u540C\u6B65", "\u8207\u5176\u4ED6\u96FB\u8166\u540C\u6B65", "\uB2E4\uB978 PC\uC640 \uB3D9\uAE30\uD654"],
    "\u6700\u521D\u306EPC": ["First computer", "\u7B2C\u4E00\u53F0\u7535\u8111", "\u7B2C\u4E00\u53F0\u96FB\u8166", "\uCCAB \uBC88\uC9F8 PC"],
    "Firefox\u306E\u62E1\u5F35\u6A5F\u80FD\u306E\u540C\u671F\u3092\u30AA\u30F3\u306B\u3057\u307E\u3059\u3002\u4E0B\u306E\u300C\u540C\u671F\u8A2D\u5B9A\u3092\u958B\u304F\u300D\u304B\u3089\u540C\u671F\u7528\u30D1\u30B9\u30D5\u30EC\u30FC\u30BA\u30922\u56DE\u5165\u529B\u3057\u3001\u300C\u3053\u306EPC\u3067\u65B0\u898F\u4F5C\u6210\u300D\u3092\u62BC\u3057\u307E\u3059\u3002": ["Enable extension sync in Firefox. Click Open sync settings below, enter your sync passphrase twice and choose Start sync on this PC.", "\u5F00\u542FFirefox\u6269\u5C55\u7A0B\u5E8F\u540C\u6B65\u3002\u70B9\u51FB\u4E0B\u65B9\u201C\u6253\u5F00\u540C\u6B65\u8BBE\u7F6E\u201D\uFF0C\u8F93\u5165\u4E24\u6B21\u540C\u6B65\u5BC6\u7801\u77ED\u8BED\uFF0C\u9009\u62E9\u201C\u5728\u672C\u673A\u521B\u5EFA\u540C\u6B65\u201D\u3002", "\u958B\u555FFirefox\u64F4\u5145\u529F\u80FD\u540C\u6B65\u3002\u9EDE\u9078\u4E0B\u65B9\u300C\u958B\u555F\u540C\u6B65\u8A2D\u5B9A\u300D\uFF0C\u8F38\u5165\u5169\u6B21\u540C\u6B65\u901A\u95DC\u5BC6\u8A9E\uFF0C\u9078\u64C7\u300C\u5728\u672C\u6A5F\u5EFA\u7ACB\u540C\u6B65\u300D\u3002", "Firefox\uC5D0\uC11C \uD655\uC7A5 \uD504\uB85C\uADF8\uB7A8 \uB3D9\uAE30\uD654\uB97C \uCF1C\uC138\uC694. \uC544\uB798 \uB3D9\uAE30\uD654 \uC124\uC815 \uC5F4\uAE30\uB97C \uB204\uB974\uACE0 \uC554\uD638\uB97C \uB450 \uBC88 \uC785\uB825\uD55C \uB4A4 \uC774 PC\uC5D0\uC11C \uC0C8\uB85C \uB9CC\uB4E4\uAE30\uB97C \uB204\uB974\uC138\uC694."],
    "\u4ED6\u306EPC": ["Other computers", "\u5176\u4ED6\u7535\u8111", "\u5176\u4ED6\u96FB\u8166", "\uB2E4\uB978 PC"],
    "\u540C\u3058Mozilla\u30A2\u30AB\u30A6\u30F3\u30C8\u3067Firefox\u306B\u30ED\u30B0\u30A4\u30F3\u3057\u3001\u62E1\u5F35\u6A5F\u80FD\u306E\u540C\u671F\u3092\u30AA\u30F3\u306B\u3057\u307E\u3059\u3002\u5404PC\u306B\u540C\u3058\u7248\u306EProject Dock\u3092\u30A4\u30F3\u30B9\u30C8\u30FC\u30EB\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Sign in to Firefox with the same Mozilla account and turn on extension sync. Install the same version of Project Dock on each computer.", "\u7528\u540C\u4E00Mozilla\u8D26\u53F7\u767B\u5F55Firefox\u5E76\u5F00\u542F\u6269\u5C55\u7A0B\u5E8F\u540C\u6B65\u3002\u5728\u5404\u53F0\u7535\u8111\u5B89\u88C5\u76F8\u540C\u7248\u672C\u7684Project Dock\u3002", "\u4EE5\u76F8\u540CMozilla\u5E33\u6236\u767B\u5165Firefox\u4E26\u958B\u555F\u64F4\u5145\u529F\u80FD\u540C\u6B65\u3002\u5728\u6BCF\u53F0\u96FB\u8166\u5B89\u88DD\u76F8\u540C\u7248\u672C\u7684Project Dock\u3002", "\uAC19\uC740 Mozilla \uACC4\uC815\uC73C\uB85C Firefox\uC5D0 \uB85C\uADF8\uC778\uD558\uACE0 \uD655\uC7A5 \uD504\uB85C\uADF8\uB7A8 \uB3D9\uAE30\uD654\uB97C \uCF1C\uC138\uC694. \uAC01 PC\uC5D0 \uAC19\uC740 \uBC84\uC804\uC758 Project Dock\uC744 \uC124\uCE58\uD558\uC138\uC694."],
    "\u65E2\u5B58\u306E\u540C\u671F\u306B\u63A5\u7D9A\u3059\u308B": ["Connect to the first computer\u2019s sync", "\u8FDE\u63A5\u73B0\u6709\u540C\u6B65", "\u9023\u63A5\u73FE\u6709\u540C\u6B65", "\uAE30\uC874 \uB3D9\uAE30\uD654 \uC5F0\uACB0"],
    "\u4ED6\u306EPC\u3067\u540C\u671F\u30C7\u30FC\u30BF\u304C\u5C4A\u3044\u305F\u3089\u3001\u540C\u3058\u30D1\u30B9\u30D5\u30EC\u30FC\u30BA\u30922\u56DE\u5165\u529B\u3057\u3001\u300C\u65E2\u5B58\u306E\u540C\u671F\u306B\u63A5\u7D9A\u300D\u3092\u62BC\u3057\u307E\u3059\u3002": ["When the sync data arrives on the other computer, enter the same passphrase twice and choose Connect to existing sync.", "\u5176\u4ED6\u7535\u8111\u6536\u5230\u540C\u6B65\u6570\u636E\u540E\uFF0C\u8F93\u5165\u4E24\u6B21\u76F8\u540C\u7684\u5BC6\u7801\u77ED\u8BED\uFF0C\u9009\u62E9\u201C\u8FDE\u63A5\u73B0\u6709\u540C\u6B65\u201D\u3002", "\u5176\u4ED6\u96FB\u8166\u6536\u5230\u540C\u6B65\u8CC7\u6599\u5F8C\uFF0C\u8F38\u5165\u5169\u6B21\u76F8\u540C\u7684\u901A\u95DC\u5BC6\u8A9E\uFF0C\u9078\u64C7\u300C\u9023\u63A5\u73FE\u6709\u540C\u6B65\u300D\u3002", "\uB2E4\uB978 PC\uC5D0 \uB370\uC774\uD130\uAC00 \uB3C4\uCC29\uD558\uBA74 \uAC19\uC740 \uC554\uD638\uB97C \uB450 \uBC88 \uC785\uB825\uD558\uACE0 \uAE30\uC874 \uB3D9\uAE30\uD654\uC5D0 \uC5F0\uACB0\uC744 \uB204\uB974\uC138\uC694."],
    "\u540C\u671F\u8A2D\u5B9A\u3092\u958B\u304F \u2192": ["Open sync settings \u2192", "\u6253\u5F00\u540C\u6B65\u8BBE\u7F6E \u2192", "\u958B\u555F\u540C\u6B65\u8A2D\u5B9A \u2192", "\uB3D9\uAE30\uD654 \uC124\uC815 \uC5F4\uAE30 \u2192"],
    "\u30C7\u30FC\u30BF\u304C\u672A\u7740\u306E\u5834\u5408\u306F\u3001\u65B0\u898F\u4F5C\u6210\u305B\u305A\u3001\u3057\u3070\u3089\u304F\u5F85\u3063\u3066\u304B\u3089\u63A5\u7D9A\u3057\u76F4\u3057\u3066\u304F\u3060\u3055\u3044\u3002\u63A5\u7D9A\u5F8C\u306F\u3001\u4E21\u65B9\u306EPC\u3067\u30D5\u30A9\u30EB\u30C0\u30FC\u3068\u4E26\u3073\u9806\u3092\u78BA\u8A8D\u3057\u307E\u3059\u3002": ["If the data has not arrived, wait and reconnect without starting a new sync. Check folders and order on both computers.", "\u5982\u679C\u5C1A\u672A\u6536\u5230\u6570\u636E\uFF0C\u8BF7\u7B49\u5F85\u540E\u91CD\u65B0\u8FDE\u63A5\uFF0C\u4E0D\u8981\u521B\u5EFA\u65B0\u540C\u6B65\u3002\u8FDE\u63A5\u540E\u8BF7\u6838\u5BF9\u4E24\u53F0\u7535\u8111\u7684\u6587\u4EF6\u5939\u53CA\u6392\u5E8F\u3002", "\u82E5\u5C1A\u672A\u6536\u5230\u8CC7\u6599\uFF0C\u8ACB\u7A0D\u5019\u518D\u9023\u63A5\uFF0C\u52FF\u5EFA\u7ACB\u65B0\u540C\u6B65\u3002\u9023\u63A5\u5F8C\u8ACB\u6838\u5C0D\u5169\u53F0\u96FB\u8166\u7684\u8CC7\u6599\u593E\u53CA\u6392\u5E8F\u3002", "\uB370\uC774\uD130\uAC00 \uC624\uC9C0 \uC54A\uC558\uB2E4\uBA74 \uC0C8\uB85C \uB9CC\uB4E4\uC9C0 \uB9D0\uACE0 \uC7A0\uC2DC \uD6C4 \uB2E4\uC2DC \uC5F0\uACB0\uD558\uC138\uC694. \uB450 PC\uC758 \uD3F4\uB354\uC640 \uC21C\uC11C\uB97C \uD655\uC778\uD558\uC138\uC694."],
    "\u8A2D\u5B9A": ["Settings", "\u8BBE\u7F6E", "\u8A2D\u5B9A", "\uC124\uC815"],
    "\u540C\u671F\u8A2D\u5B9A": ["Sync settings", "\u540C\u6B65\u8BBE\u7F6E", "\u540C\u6B65\u8A2D\u5B9A", "\uB3D9\uAE30\uD654 \uC124\uC815"],
    "\u30D0\u30C3\u30AF\u30A2\u30C3\u30D7\u30FB\u5FA9\u5143": ["Backup & restore", "\u5907\u4EFD\u4E0E\u6062\u590D", "\u5099\u4EFD\u8207\u9084\u539F", "\uBC31\uC5C5 \uBC0F \uBCF5\uC6D0"],
    "\u30D0\u30C3\u30AF\u30A2\u30C3\u30D7\u30FB\u5FA9\u5143\uFF08\u4EFB\u610F\uFF09": ["Backup & restore (optional)", "\u5907\u4EFD\u4E0E\u6062\u590D\uFF08\u53EF\u9009\uFF09", "\u5099\u4EFD\u8207\u9084\u539F\uFF08\u9078\u7528\uFF09", "\uBC31\uC5C5 \uBC0F \uBCF5\uC6D0(\uC120\uD0DD \uC0AC\uD56D)"],
    "\u540C\u671F\u7528\u30D1\u30B9\u30D5\u30EC\u30FC\u30BA\uFF08\u65B0\u898F\u4F5C\u6210\u306F12\u6587\u5B57\u4EE5\u4E0A\uFF09": ["Sync passphrase (12+ characters for a new one)", "\u540C\u6B65\u5BC6\u7801\u77ED\u8BED\uFF08\u65B0\u5EFA\u65F6\u81F3\u5C1112\u4E2A\u5B57\u7B26\uFF09", "\u540C\u6B65\u901A\u95DC\u5BC6\u8A9E\uFF08\u65B0\u5EFA\u6642\u81F3\u5C1112\u500B\u5B57\u5143\uFF09", "\uB3D9\uAE30\uD654 \uC554\uD638(\uC0C8\uB85C \uB9CC\uB4E4 \uB54C 12\uC790 \uC774\uC0C1)"],
    "\u77ED\u3044\u30D1\u30B9\u30D5\u30EC\u30FC\u30BA\u306F\u63A8\u6E2C\u3055\u308C\u3084\u3059\u3044\u305F\u3081\u300116\u6587\u5B57\u4EE5\u4E0A\u306E\u30E9\u30F3\u30C0\u30E0\u306A\u6587\u5B57\u5217\u3092\u63A8\u5968\u3057\u307E\u3059\u3002ChatGPT\u306E\u30D1\u30B9\u30EF\u30FC\u30C9\u306F\u4F7F\u308F\u306A\u3044\u3067\u304F\u3060\u3055\u3044\u3002": ["Short passphrases are easy to guess. Use at least 16 random characters. Do not use your ChatGPT password.", "\u77ED\u5BC6\u7801\u77ED\u8BED\u5BB9\u6613\u88AB\u731C\u51FA\uFF0C\u5EFA\u8BAE\u81F3\u5C11\u4F7F\u752816\u4E2A\u968F\u673A\u5B57\u7B26\u3002\u8BF7\u52FF\u4F7F\u7528ChatGPT\u5BC6\u7801\u3002", "\u77ED\u901A\u95DC\u5BC6\u8A9E\u5BB9\u6613\u88AB\u731C\u51FA\uFF0C\u5EFA\u8B70\u81F3\u5C11\u4F7F\u752816\u500B\u96A8\u6A5F\u5B57\u5143\u3002\u8ACB\u52FF\u4F7F\u7528ChatGPT\u5BC6\u78BC\u3002", "\uC9E7\uC740 \uC554\uD638\uB294 \uCD94\uCE21\uD558\uAE30 \uC27D\uC2B5\uB2C8\uB2E4. \uBB34\uC791\uC704 16\uC790 \uC774\uC0C1\uC744 \uAD8C\uC7A5\uD569\uB2C8\uB2E4. ChatGPT \uBE44\uBC00\uBC88\uD638\uB294 \uC0AC\uC6A9\uD558\uC9C0 \uB9C8\uC138\uC694."],
    "\u65E7\u7248\u3067\u540C\u671F\u3057\u305F\u5E73\u6587\u30C7\u30FC\u30BF\u306F\u5225\u306B\u6B8B\u308A\u307E\u3059\u3002\u5168PC\u306E\u65E7\u7248\u3092\u505C\u6B62\u3057\u3001\u65B0\u3057\u3044\u540C\u671F\u3067\u8A2D\u5B9A\u304C\u63C3\u3063\u305F\u3053\u3068\u3092\u78BA\u8A8D\u3057\u3066\u304B\u3089\u524A\u9664\u3057\u3066\u304F\u3060\u3055\u3044\u3002\u65E7\u7248\u306B\u306F\u623B\u305B\u306A\u304F\u306A\u308A\u307E\u3059\u3002": ["Older unencrypted sync data remains separate. Stop older versions on every PC and verify that settings match via the new sync before deleting it. You cannot revert afterward.", "\u65E7\u7248\u660E\u6587\u540C\u6B65\u6570\u636E\u4ECD\u5355\u72EC\u4FDD\u7559\u3002\u8BF7\u505C\u7528\u6240\u6709\u7535\u8111\u4E0A\u7684\u65E7\u7248\u5E76\u786E\u8BA4\u65B0\u7248\u8BBE\u7F6E\u5DF2\u540C\u6B65\u540E\u518D\u5220\u9664\u3002\u5220\u9664\u540E\u65E0\u6CD5\u56DE\u9000\u3002", "\u820A\u7248\u660E\u6587\u540C\u6B65\u8CC7\u6599\u4ECD\u53E6\u884C\u4FDD\u7559\u3002\u8ACB\u505C\u7528\u6240\u6709\u96FB\u8166\u4E0A\u7684\u820A\u7248\u4E26\u78BA\u8A8D\u65B0\u7248\u8A2D\u5B9A\u5DF2\u540C\u6B65\u5F8C\u518D\u522A\u9664\u3002\u522A\u9664\u5F8C\u7121\u6CD5\u56DE\u5FA9\u820A\u7248\u3002", "\uC774\uC804 \uBC84\uC804\uC758 \uD3C9\uBB38 \uB3D9\uAE30\uD654 \uB370\uC774\uD130\uB294 \uBCC4\uB3C4\uB85C \uB0A8\uC2B5\uB2C8\uB2E4. \uBAA8\uB4E0 PC\uC758 \uC774\uC804 \uBC84\uC804\uC744 \uC911\uC9C0\uD558\uACE0 \uC0C8 \uB3D9\uAE30\uD654\uC5D0\uC11C \uC124\uC815\uC774 \uC77C\uCE58\uD558\uB294\uC9C0 \uD655\uC778\uD55C \uD6C4 \uC0AD\uC81C\uD558\uC138\uC694. \uC0AD\uC81C \uD6C4\uC5D0\uB294 \uC774\uC804 \uBC84\uC804\uC73C\uB85C \uB3CC\uC544\uAC08 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4."],
    "\u3053\u306EPC\u306B\u540C\u671F\u9375\u304C\u8A2D\u5B9A\u3055\u308C\u3066\u3044\u307E\u3059\u3002\u540C\u671F\u72B6\u6CC1\u306F\u62E1\u5F35\u30A2\u30A4\u30B3\u30F3\u3067\u78BA\u8A8D\u3067\u304D\u307E\u3059\u3002": ["A sync key is configured on this PC. Check sync status in the extension popup.", "\u672C\u673A\u5DF2\u8BBE\u7F6E\u540C\u6B65\u5BC6\u94A5\u3002\u8BF7\u5728\u6269\u5C55\u7A0B\u5E8F\u5F39\u7A97\u4E2D\u67E5\u770B\u540C\u6B65\u72B6\u6001\u3002", "\u672C\u6A5F\u5DF2\u8A2D\u5B9A\u540C\u6B65\u91D1\u9470\u3002\u8ACB\u5728\u64F4\u5145\u529F\u80FD\u5F48\u51FA\u8996\u7A97\u67E5\u770B\u540C\u6B65\u72C0\u614B\u3002", "\uC774 PC\uC5D0 \uB3D9\uAE30\uD654 \uD0A4\uAC00 \uC124\uC815\uB418\uC5C8\uC2B5\uB2C8\uB2E4. \uD655\uC7A5 \uD504\uB85C\uADF8\uB7A8 \uD31D\uC5C5\uC5D0\uC11C \uB3D9\uAE30\uD654 \uC0C1\uD0DC\uB97C \uD655\uC778\uD558\uC138\uC694."],
    "\u540C\u671F\u30C7\u30FC\u30BF\u304C\u3042\u308A\u307E\u3059\u3002\u65E2\u5B58\u306E\u540C\u671F\u306B\u63A5\u7D9A\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Sync data is available. Connect to existing sync.", "\u5DF2\u6709\u540C\u6B65\u6570\u636E\uFF0C\u8BF7\u8FDE\u63A5\u73B0\u6709\u540C\u6B65\u3002", "\u5DF2\u6709\u540C\u6B65\u8CC7\u6599\uFF0C\u8ACB\u9023\u63A5\u73FE\u6709\u540C\u6B65\u3002", "\uB3D9\uAE30\uD654 \uB370\uC774\uD130\uAC00 \uC788\uC2B5\uB2C8\uB2E4. \uAE30\uC874 \uB3D9\uAE30\uD654\uC5D0 \uC5F0\uACB0\uD558\uC138\uC694."],
    "\u3053\u306EPC\u306E\u540C\u671F\u306F\u672A\u8A2D\u5B9A\u3067\u3059\u3002": ["Sync has not been set up on this PC.", "\u672C\u673A\u5C1A\u672A\u8BBE\u7F6E\u540C\u6B65\u3002", "\u672C\u6A5F\u5C1A\u672A\u8A2D\u5B9A\u540C\u6B65\u3002", "\uC774 PC\uC5D0\uB294 \uB3D9\uAE30\uD654\uAC00 \uC124\uC815\uB418\uC9C0 \uC54A\uC558\uC2B5\uB2C8\uB2E4."],
    "\u540C\u3058\u30D1\u30B9\u30D5\u30EC\u30FC\u30BA\u30922\u56DE\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002\u65B0\u898F\u4F5C\u6210\u306B\u306F12\u6587\u5B57\u4EE5\u4E0A\u304C\u5FC5\u8981\u3067\u3059\u3002": ["Enter the same passphrase twice. A new one needs at least 12 characters.", "\u8BF7\u8F93\u5165\u4E24\u6B21\u76F8\u540C\u7684\u5BC6\u7801\u77ED\u8BED\u3002\u65B0\u5EFA\u65F6\u81F3\u5C11\u9700\u898112\u4E2A\u5B57\u7B26\u3002", "\u8ACB\u8F38\u5165\u5169\u6B21\u76F8\u540C\u7684\u901A\u95DC\u5BC6\u8A9E\u3002\u65B0\u5EFA\u6642\u81F3\u5C11\u9700\u898112\u500B\u5B57\u5143\u3002", "\uAC19\uC740 \uC554\uD638\uB97C \uB450 \uBC88 \uC785\uB825\uD558\uC138\uC694. \uC0C8\uB85C \uB9CC\uB4E4\uB824\uBA74 12\uC790 \uC774\uC0C1\uC774 \uD544\uC694\uD569\uB2C8\uB2E4."],
    "\u3053\u306EPC\u3060\u3051\u3067\u5229\u7528\u4E2D\u3067\u3059\u3002\u5225\u306EPC\u3067\u3082\u4F7F\u3046\u5834\u5408\u306F\u300C\u540C\u671F\u8A2D\u5B9A\u300D\u3092\u958B\u3044\u3066\u304F\u3060\u3055\u3044\u3002": ["Local only. To use another computer, open Sync settings.", "\u4EC5\u5728\u672C\u673A\u4F7F\u7528\u3002\u8DE8\u7535\u8111\u4F7F\u7528\u8BF7\u6253\u5F00\u201C\u540C\u6B65\u8BBE\u7F6E\u201D\u3002", "\u50C5\u5728\u672C\u6A5F\u4F7F\u7528\u3002\u8DE8\u96FB\u8166\u4F7F\u7528\u8ACB\u958B\u555F\u300C\u540C\u6B65\u8A2D\u5B9A\u300D\u3002", "\uC774 PC\uC5D0\uC11C\uB9CC \uC0AC\uC6A9 \uC911\uC785\uB2C8\uB2E4. \uB2E4\uB978 PC\uC5D0\uC11C\uB3C4 \uC4F0\uB824\uBA74 \uB3D9\uAE30\uD654 \uC124\uC815\uC744 \uC5EC\uC138\uC694."],
    "\u691C\u7D22\u5BFE\u8C61": ["Search scope", "\u641C\u7D22\u8303\u56F4", "\u641C\u5C0B\u7BC4\u570D", "\uAC80\uC0C9 \uBC94\uC704"],
    "\u3059\u3079\u3066": ["All", "\u5168\u90E8", "\u5168\u90E8", "\uC804\uCCB4"],
    "\u30B9\u30BF\u30FC\u4ED8\u304D": ["Starred", "\u5DF2\u52A0\u661F\u6807", "\u5DF2\u52A0\u661F\u865F", "\uBCC4\uD45C"],
    "\u6700\u8FD1\u4F7F\u3063\u305F\u9805\u76EE": ["Recent", "\u6700\u8FD1\u4F7F\u7528", "\u6700\u8FD1\u4F7F\u7528", "\uCD5C\uADFC \uC0AC\uC6A9"],
    "\u975E\u8868\u793A": ["Hidden", "\u5DF2\u9690\u85CF", "\u5DF2\u96B1\u85CF", "\uC228\uAE40"],
    "\u8A2D\u5B9A\u3092\u4FDD\u5B58\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F": ["Could not save settings.", "\u65E0\u6CD5\u4FDD\u5B58\u8BBE\u7F6E\u3002", "\u7121\u6CD5\u5132\u5B58\u8A2D\u5B9A\u3002", "\uC124\uC815\uC744 \uC800\uC7A5\uD558\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4."],
    "\u5229\u7528\u5C65\u6B74\uFF08\u4EFB\u610F\uFF09": ["Recent use (optional)", "\u4F7F\u7528\u8BB0\u5F55\uFF08\u53EF\u9009\uFF09", "\u4F7F\u7528\u7D00\u9304\uFF08\u9078\u586B\uFF09", "\uC0AC\uC6A9 \uAE30\uB85D(\uC120\uD0DD)"],
    "\u6700\u8FD1\u4F7F\u3063\u305F\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3092\u8A18\u9332": ["Record recently used projects", "\u8BB0\u5F55\u6700\u8FD1\u4F7F\u7528\u7684\u9879\u76EE", "\u8A18\u9304\u6700\u8FD1\u4F7F\u7528\u7684\u5C08\u6848", "\uCD5C\uADFC \uC0AC\uC6A9\uD55C \uD504\uB85C\uC81D\uD2B8 \uAE30\uB85D"],
    "\u3053\u306EPC\u5185\u306E\u307F\u6697\u53F7\u5316\u3057\u3066\u4FDD\u5B58\u3057\u307E\u3059\u3002\u540C\u671F\u3057\u307E\u305B\u3093\u3002": ["Stored encrypted only on this PC. Not synced.", "\u4EC5\u5728\u672C\u673A\u52A0\u5BC6\u4FDD\u5B58\uFF0C\u4E0D\u540C\u6B65\u3002", "\u50C5\u5728\u672C\u6A5F\u52A0\u5BC6\u5132\u5B58\uFF0C\u4E0D\u540C\u6B65\u3002", "\uC774 PC\uC5D0\uB9CC \uC554\uD638\uD654\uD558\uC5EC \uC800\uC7A5\uD558\uBA70 \uB3D9\uAE30\uD654\uD558\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4."],
    "\u5229\u7528\u5C65\u6B74\u3092\u524A\u9664": ["Clear recent use", "\u5220\u9664\u4F7F\u7528\u8BB0\u5F55", "\u6E05\u9664\u4F7F\u7528\u7D00\u9304", "\uC0AC\uC6A9 \uAE30\uB85D \uC0AD\uC81C"],
    "\u5229\u7528\u5C65\u6B74\u3092\u524A\u9664\u3057\u307E\u3057\u305F": ["Recent use cleared.", "\u5DF2\u5220\u9664\u4F7F\u7528\u8BB0\u5F55\u3002", "\u5DF2\u6E05\u9664\u4F7F\u7528\u7D00\u9304\u3002", "\uC0AC\uC6A9 \uAE30\uB85D\uC744 \uC0AD\uC81C\uD588\uC2B5\uB2C8\uB2E4."],
    "\u5229\u7528\u5C65\u6B74\u3092\u524A\u9664\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F": ["Could not clear recent use.", "\u65E0\u6CD5\u5220\u9664\u4F7F\u7528\u8BB0\u5F55\u3002", "\u7121\u6CD5\u6E05\u9664\u4F7F\u7528\u7D00\u9304\u3002", "\uC0AC\uC6A9 \uAE30\uB85D\uC744 \uC0AD\uC81C\uD558\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4."],
    " \u30B9\u30BF\u30FC\u4ED8\u304D\u30D5\u30A9\u30EB\u30C0\u30FC\u3068\u3057\u3066\u512A\u5148\u8868\u793A": [" Prioritize this starred folder", " \u5C06\u6B64\u6587\u4EF6\u5939\u52A0\u661F\u5E76\u4F18\u5148\u663E\u793A", " \u5C07\u6B64\u8CC7\u6599\u593E\u52A0\u661F\u4E26\u512A\u5148\u986F\u793A", " \uBCC4\uD45C \uD3F4\uB354\uB85C \uC6B0\uC120 \uD45C\uC2DC"],
    "\u767B\u9332\u6E08\u307F\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u6570\uFF08\u30B5\u30D6\u30D5\u30A9\u30EB\u30C0\u30FC\u3092\u542B\u3080\u30FB\u975E\u8868\u793A\u3092\u9664\u304F\uFF09": ["Saved project count (includes subfolders, excludes hidden)", "\u5DF2\u767B\u8BB0\u9879\u76EE\u6570\uFF08\u542B\u5B50\u6587\u4EF6\u5939\uFF0C\u4E0D\u542B\u9690\u85CF\u9879\u76EE\uFF09", "\u5DF2\u767B\u8A18\u5C08\u6848\u6578\uFF08\u542B\u5B50\u8CC7\u6599\u593E\uFF0C\u4E0D\u542B\u96B1\u85CF\u5C08\u6848\uFF09", "\uB4F1\uB85D\uB41C \uD504\uB85C\uC81D\uD2B8 \uC218(\uD558\uC704 \uD3F4\uB354 \uD3EC\uD568, \uC228\uAE40 \uC81C\uC678)"],
    "\u3053\u306EPC\u306E\u540C\u671F\u78BA\u8A8D\u306B\u6210\u529F\u3057\u307E\u3057\u305F\u3002": ["Sync check succeeded on this PC.", "\u672C\u673A\u540C\u6B65\u68C0\u67E5\u6210\u529F\u3002", "\u672C\u6A5F\u540C\u6B65\u6AA2\u67E5\u6210\u529F\u3002", "\uC774 PC\uC758 \uB3D9\uAE30\uD654 \uD655\uC778\uC5D0 \uC131\uACF5\uD588\uC2B5\uB2C8\uB2E4."],
    "{n}\u30D5\u30A9\u30EB\u30C0\u30FC": ["Folders: {n}", "\u6587\u4EF6\u5939\uFF1A{n}", "\u8CC7\u6599\u593E\uFF1A{n}", "\uD3F4\uB354: {n}"],
    "\u4ED6\u306EPC\u3078\u306E\u53CD\u6620\u306F\u3001\u305D\u306EPC\u3067\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Check the other PC to confirm its changes.", "\u8BF7\u5728\u5176\u4ED6\u7535\u8111\u4E0A\u786E\u8BA4\u540C\u6B65\u7ED3\u679C\u3002", "\u8ACB\u5728\u5176\u4ED6\u96FB\u8166\u4E0A\u78BA\u8A8D\u540C\u6B65\u7D50\u679C\u3002", "\uB2E4\uB978 PC\uC5D0\uC11C \uB3D9\uAE30\uD654 \uACB0\uACFC\uB97C \uD655\uC778\uD558\uC138\uC694."],
    "\u6574\u7406\u3092\u66F4\u65B0\u3057\u307E\u3057\u305F": ["Organization updated", "\u6574\u7406\u5DF2\u66F4\u65B0", "\u6574\u7406\u5DF2\u66F4\u65B0", "\uC815\uB9AC\uAC00 \uC5C5\uB370\uC774\uD2B8\uB418\uC5C8\uC2B5\uB2C8\uB2E4"],
    "\u5909\u66F4\u3092\u5143\u306B\u623B\u3057\u307E\u3057\u305F": ["Change undone", "\u5DF2\u64A4\u9500\u66F4\u6539", "\u5DF2\u5FA9\u539F\u8B8A\u66F4", "\uBCC0\uACBD\uC744 \uCDE8\uC18C\uD588\uC2B5\uB2C8\uB2E4"],
    "\u8A2D\u5B9A\u304C\u66F4\u65B0\u3055\u308C\u305F\u305F\u3081\u3001\u5143\u306B\u623B\u305B\u307E\u305B\u3093\u3067\u3057\u305F": ["Settings changed elsewhere. Undo skipped.", "\u8BBE\u7F6E\u5DF2\u66F4\u65B0\uFF0C\u65E0\u6CD5\u64A4\u9500\u3002", "\u8A2D\u5B9A\u5DF2\u66F4\u65B0\uFF0C\u7121\u6CD5\u5FA9\u539F\u3002", "\uC124\uC815\uC774 \uBCC0\uACBD\uB418\uC5B4 \uCDE8\uC18C\uD558\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4."],
    "\u5909\u66F4\u3092\u5143\u306B\u623B\u305B\u307E\u305B\u3093\u3067\u3057\u305F": ["Could not undo the change.", "\u65E0\u6CD5\u64A4\u9500\u66F4\u6539\u3002", "\u7121\u6CD5\u5FA9\u539F\u8B8A\u66F4\u3002", "\uBCC0\uACBD\uC744 \uCDE8\uC18C\uD558\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4."],
    "\u30D5\u30A9\u30EB\u30C0\u30FC\u306E\u300C\u22EF\u300D\u304B\u3089\u30B9\u30BF\u30FC\u4ED8\u304D\u306B\u3067\u304D\u307E\u3059\u3002\u53F3\u5074\u306E\u6570\u5B57\u306F\u767B\u9332\u6E08\u307F\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u6570\u3067\u3059\uFF08\u975E\u8868\u793A\u3092\u9664\u304F\uFF09\u3002": ["Star a folder from its \u22EF menu. The number on the right counts saved projects, excluding hidden ones.", "\u901A\u8FC7\u6587\u4EF6\u5939\u7684\u201C\u22EF\u201D\u83DC\u5355\u6DFB\u52A0\u661F\u6807\u3002\u53F3\u4FA7\u6570\u5B57\u662F\u5DF2\u767B\u8BB0\u9879\u76EE\u6570\uFF08\u4E0D\u542B\u9690\u85CF\u9879\u76EE\uFF09\u3002", "\u900F\u904E\u8CC7\u6599\u593E\u7684\u300C\u22EF\u300D\u9078\u55AE\u52A0\u661F\u3002\u53F3\u5074\u6578\u5B57\u662F\u5DF2\u767B\u8A18\u5C08\u6848\u6578\uFF08\u4E0D\u542B\u96B1\u85CF\u5C08\u6848\uFF09\u3002", "\uD3F4\uB354\uC758 \u22EF \uBA54\uB274\uC5D0\uC11C \uBCC4\uD45C\uB97C \uC9C0\uC815\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4. \uC624\uB978\uCABD \uC22B\uC790\uB294 \uC228\uAE40 \uD56D\uBAA9\uC744 \uC81C\uC678\uD55C \uB4F1\uB85D \uD504\uB85C\uC81D\uD2B8 \uC218\uC785\uB2C8\uB2E4."],
    "Alt\uFF0BShift\uFF0BK\u3067\u691C\u7D22\u3057\u3001\u30B9\u30BF\u30FC\u4ED8\u304D\u3084\u975E\u8868\u793A\u306E\u9805\u76EE\u3092\u7D5E\u308A\u8FBC\u3081\u307E\u3059\u3002\u6574\u7406\u306E\u5909\u66F4\u76F4\u5F8C\u306F\u300C\u5143\u306B\u623B\u3059\u300D\u3092\u62BC\u305B\u307E\u3059\u3002": ["Press Alt+Shift+K to search and filter starred or hidden items. Use Undo immediately after an organization change.", "\u6309Alt+Shift+K\u641C\u7D22\u5E76\u7B5B\u9009\u661F\u6807\u6216\u9690\u85CF\u9879\u76EE\u3002\u6574\u7406\u540E\u53EF\u7ACB\u5373\u64A4\u9500\u3002", "\u6309Alt+Shift+K\u641C\u5C0B\u4E26\u7BE9\u9078\u661F\u865F\u6216\u96B1\u85CF\u5C08\u6848\u3002\u6574\u7406\u5F8C\u53EF\u7ACB\u5373\u5FA9\u539F\u3002", "Alt+Shift+K\uB85C \uAC80\uC0C9\uD558\uACE0 \uBCC4\uD45C \uB610\uB294 \uC228\uAE40 \uD56D\uBAA9\uC744 \uD544\uD130\uB9C1\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4. \uC815\uB9AC \uC9C1\uD6C4 \uC2E4\uD589 \uCDE8\uC18C\uB97C \uB204\uB974\uC138\uC694."],
    "\u8A2D\u5B9A\u304C\u66F4\u65B0\u3055\u308C\u307E\u3057\u305F\u3002\u958B\u304D\u76F4\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Settings changed. Reopen this dialog.", "\u8BBE\u7F6E\u5DF2\u66F4\u65B0\uFF0C\u8BF7\u91CD\u65B0\u6253\u5F00\u5BF9\u8BDD\u6846\u3002", "\u8A2D\u5B9A\u5DF2\u66F4\u65B0\uFF0C\u8ACB\u91CD\u65B0\u958B\u555F\u5C0D\u8A71\u6846\u3002", "\uC124\uC815\uC774 \uBCC0\uACBD\uB418\uC5C8\uC2B5\uB2C8\uB2E4. \uB300\uD654 \uC0C1\uC790\uB97C \uB2E4\uC2DC \uC5EC\uC138\uC694."],
    "\u65E7\u7248\u306E\u8A2D\u5B9A\u3092\u5F15\u304D\u7D99\u3050": ["Recover legacy settings", "\u6062\u590D\u65E7\u7248\u8BBE\u7F6E", "\u5FA9\u539F\u820A\u7248\u8A2D\u5B9A", "\uC774\uC804 \uBC84\uC804 \uC124\uC815 \uBCF5\uAD6C"],
    "\u540C\u540D\u306E\u65E7\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u304C\u3053\u306E\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3068\u540C\u3058\u3082\u306E\u3067\u3042\u308B\u3053\u3068\u3092\u78BA\u8A8D\u3057\u307E\u3057\u305F\u304B\uFF1F\u65E7\u7248\u306E\u8A2D\u5B9A\u3092\u5F15\u304D\u7D99\u304E\u307E\u3059\u3002": ["Confirm that the old project with the same name is this very project before recovering its settings.", "\u8BF7\u786E\u8BA4\u65E7\u7248\u540C\u540D\u9879\u76EE\u786E\u5B9E\u662F\u5F53\u524D\u9879\u76EE\uFF0C\u7136\u540E\u6062\u590D\u8BBE\u7F6E\u3002", "\u8ACB\u78BA\u8A8D\u820A\u7248\u540C\u540D\u5C08\u6848\u78BA\u5BE6\u662F\u76EE\u524D\u5C08\u6848\uFF0C\u518D\u5FA9\u539F\u8A2D\u5B9A\u3002", "\uAC19\uC740 \uC774\uB984\uC758 \uC774\uC804 \uD504\uB85C\uC81D\uD2B8\uAC00 \uD604\uC7AC \uD504\uB85C\uC81D\uD2B8\uC640 \uB3D9\uC77C\uD55C\uC9C0 \uD655\uC778\uD55C \uD6C4 \uC124\uC815\uC744 \uBCF5\uAD6C\uD569\uB2C8\uB2E4."],
    "\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u306E\u6574\u7406\u30DC\u30BF\u30F3\u304C\u898B\u3064\u304B\u3089\u306A\u3044\u5834\u5408\u306F\u3001\u305D\u306E\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3092\u4E00\u5EA6\u958B\u3044\u3066\u304F\u3060\u3055\u3044\u3002\u8A2D\u5B9A\u306FFirefox\u30D7\u30ED\u30D5\u30A3\u30FC\u30EB\u5358\u4F4D\u3067\u3059\u3002\u7570\u306A\u308BChatGPT\u30A2\u30AB\u30A6\u30F3\u30C8\u306B\u306F\u5225\u306EFirefox\u30D7\u30ED\u30D5\u30A3\u30FC\u30EB\u3092\u4F7F\u7528\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["If organization controls are missing, open the project once. Settings belong to your Firefox profile. Use separate Firefox profiles for different ChatGPT accounts.", "\u5982\u679C\u672A\u663E\u793A\u6574\u7406\u6309\u94AE\uFF0C\u8BF7\u5148\u6253\u5F00\u8BE5\u9879\u76EE\u3002\u8BBE\u7F6E\u6309 Firefox \u4E2A\u4EBA\u8D44\u6599\u4FDD\u5B58\u3002\u4E0D\u540C ChatGPT \u8D26\u53F7\u8BF7\u4F7F\u7528\u4E0D\u540C\u7684 Firefox \u4E2A\u4EBA\u8D44\u6599\u3002", "\u5982\u679C\u672A\u986F\u793A\u6574\u7406\u6309\u9215\uFF0C\u8ACB\u5148\u958B\u555F\u8A72\u5C08\u6848\u3002\u8A2D\u5B9A\u4F9D Firefox \u500B\u4EBA\u8CC7\u6599\u5132\u5B58\u3002\u4E0D\u540C ChatGPT \u5E33\u865F\u8ACB\u4F7F\u7528\u4E0D\u540C\u7684 Firefox \u500B\u4EBA\u8CC7\u6599\u3002", "\uC815\uB9AC \uBC84\uD2BC\uC774 \uBCF4\uC774\uC9C0 \uC54A\uC73C\uBA74 \uD574\uB2F9 \uD504\uB85C\uC81D\uD2B8\uB97C \uD55C \uBC88 \uC5EC\uC138\uC694. \uC124\uC815\uC740 Firefox \uD504\uB85C\uD544 \uB2E8\uC704\uC785\uB2C8\uB2E4. \uB2E4\uB978 ChatGPT \uACC4\uC815\uC5D0\uB294 \uBCC4\uB3C4\uC758 Firefox \uD504\uB85C\uD544\uC744 \uC0AC\uC6A9\uD558\uC138\uC694."],
    "\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8ID\u3092\u78BA\u8A8D\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u958B\u3044\u3066\u304B\u3089\u518D\u5EA6\u79FB\u52D5\u3057\u3066\u304F\u3060\u3055\u3044\u3002": ["Could not verify the project ID. Open the project and try moving it again.", "\u65E0\u6CD5\u786E\u8BA4\u9879\u76EE ID\u3002\u8BF7\u6253\u5F00\u9879\u76EE\u540E\u518D\u5C1D\u8BD5\u79FB\u52A8\u3002", "\u7121\u6CD5\u78BA\u8A8D\u5C08\u6848 ID\u3002\u8ACB\u958B\u555F\u5C08\u6848\u5F8C\u518D\u5617\u8A66\u79FB\u52D5\u3002", "\uD504\uB85C\uC81D\uD2B8 ID\uB97C \uD655\uC778\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4. \uD504\uB85C\uC81D\uD2B8\uB97C \uC5F4\uACE0 \uB2E4\uC2DC \uC774\uB3D9\uD558\uC138\uC694."]
  };
  var messages_default = messages;

  // src/i18n.js
  var choices = ["ja", "en", "zh-CN", "zh-TW", "ko"];
  var language = "ja";
  var preference = "auto";
  function tr(text) {
    const i = choices.indexOf(language);
    return i > 0 ? messages_default[text]?.[i - 1] ?? text : text;
  }
  async function initLanguage() {
    const ui = browser.i18n?.getUILanguage?.() ?? "ja";
    const fallback = /^zh[-_](tw|hk|mo|hant)/i.test(ui) ? "zh-TW" : /^zh/i.test(ui) ? "zh-CN" : /^ko/i.test(ui) ? "ko" : /^ja/i.test(ui) ? "ja" : "en";
    try {
      const value = (await browser.storage.local.get("pdLanguage")).pdLanguage;
      preference = typeof value === "string" && choices.includes(value) ? value : "auto";
    } catch {
      preference = "auto";
    }
    language = preference === "auto" ? fallback : preference;
  }

  // src/catalog.js
  var catalog_default = [["\u{1F600}", "\u{1F603}", "\u{1F604}", "\u{1F601}", "\u{1F606}", "\u{1F605}", "\u{1F923}", "\u{1F602}", "\u{1F642}", "\u{1F643}", "\u{1FAE0}", "\u{1F609}", "\u{1F60A}", "\u{1F607}", "\u{1F970}", "\u{1F60D}", "\u{1F929}", "\u{1F618}", "\u{1F617}", "\u263A\uFE0F", "\u{1F61A}", "\u{1F619}", "\u{1F972}", "\u{1F60B}", "\u{1F61B}", "\u{1F61C}", "\u{1F92A}", "\u{1F61D}", "\u{1F911}", "\u{1F917}", "\u{1F92D}", "\u{1FAE2}", "\u{1FAE3}", "\u{1F92B}", "\u{1F914}", "\u{1FAE1}", "\u{1F910}", "\u{1F928}", "\u{1F610}", "\u{1F611}", "\u{1F636}", "\u{1FAE5}", "\u{1F636}\u200D\u{1F32B}\uFE0F", "\u{1F60F}", "\u{1F612}", "\u{1F644}", "\u{1F62C}", "\u{1F62E}\u200D\u{1F4A8}", "\u{1F925}", "\u{1FAE8}", "\u{1F642}\u200D\u2194\uFE0F", "\u{1F642}\u200D\u2195\uFE0F", "\u{1F60C}", "\u{1F614}", "\u{1F62A}", "\u{1F924}", "\u{1F634}", "\u{1FAE9}", "\u{1F637}", "\u{1F912}", "\u{1F915}", "\u{1F922}", "\u{1F92E}", "\u{1F927}", "\u{1F975}", "\u{1F976}", "\u{1F974}", "\u{1F635}", "\u{1F635}\u200D\u{1F4AB}", "\u{1F92F}", "\u{1F920}", "\u{1F973}", "\u{1F978}", "\u{1F60E}", "\u{1F913}", "\u{1F9D0}", "\u{1F615}", "\u{1FAE4}", "\u{1F61F}", "\u{1F641}", "\u2639\uFE0F", "\u{1F62E}", "\u{1F62F}", "\u{1F632}", "\u{1F633}", "\u{1FAEA}", "\u{1F97A}", "\u{1F979}", "\u{1F626}", "\u{1F627}", "\u{1F628}", "\u{1F630}", "\u{1F625}", "\u{1F622}", "\u{1F62D}", "\u{1F631}", "\u{1F616}", "\u{1F623}", "\u{1F61E}", "\u{1F613}", "\u{1F629}", "\u{1F62B}", "\u{1F971}", "\u{1F624}", "\u{1F621}", "\u{1F620}", "\u{1F92C}", "\u{1F608}", "\u{1F47F}", "\u{1F480}", "\u2620\uFE0F", "\u{1F4A9}", "\u{1F921}", "\u{1F479}", "\u{1F47A}", "\u{1F47B}", "\u{1F47D}", "\u{1F47E}", "\u{1F916}", "\u{1F63A}", "\u{1F638}", "\u{1F639}", "\u{1F63B}", "\u{1F63C}", "\u{1F63D}", "\u{1F640}", "\u{1F63F}", "\u{1F63E}", "\u{1F648}", "\u{1F649}", "\u{1F64A}", "\u{1F48C}", "\u{1F498}", "\u{1F49D}", "\u{1F496}", "\u{1F497}", "\u{1F493}", "\u{1F49E}", "\u{1F495}", "\u{1F49F}", "\u2763\uFE0F", "\u{1F494}", "\u2764\uFE0F\u200D\u{1F525}", "\u2764\uFE0F\u200D\u{1FA79}", "\u2764\uFE0F", "\u{1FA77}", "\u{1F9E1}", "\u{1F49B}", "\u{1F49A}", "\u{1F499}", "\u{1FA75}", "\u{1F49C}", "\u{1F90E}", "\u{1F5A4}", "\u{1FA76}", "\u{1F90D}", "\u{1F48B}", "\u{1F4AF}", "\u{1F4A2}", "\u{1FAEF}", "\u{1F4A5}", "\u{1F4AB}", "\u{1F4A6}", "\u{1F4A8}", "\u{1F573}\uFE0F", "\u{1F4AC}", "\u{1F441}\uFE0F\u200D\u{1F5E8}\uFE0F", "\u{1F5E8}\uFE0F", "\u{1F5EF}\uFE0F", "\u{1F4AD}", "\u{1F4A4}"], ["\u{1F44B}", "\u{1F91A}", "\u{1F590}\uFE0F", "\u270B", "\u{1F596}", "\u{1FAF1}", "\u{1FAF2}", "\u{1FAF3}", "\u{1FAF4}", "\u{1FAF7}", "\u{1FAF8}", "\u{1F44C}", "\u{1F90C}", "\u{1F90F}", "\u270C\uFE0F", "\u{1F91E}", "\u{1FAF0}", "\u{1F91F}", "\u{1F918}", "\u{1F919}", "\u{1F448}", "\u{1F449}", "\u{1F446}", "\u{1F595}", "\u{1F447}", "\u261D\uFE0F", "\u{1FAF5}", "\u{1F44D}", "\u{1F44E}", "\u270A", "\u{1F44A}", "\u{1F91B}", "\u{1F91C}", "\u{1F44F}", "\u{1F64C}", "\u{1FAF6}", "\u{1F450}", "\u{1F932}", "\u{1F91D}", "\u{1F64F}", "\u270D\uFE0F", "\u{1F485}", "\u{1F933}", "\u{1F4AA}", "\u{1F9BE}", "\u{1F9BF}", "\u{1F9B5}", "\u{1F9B6}", "\u{1F442}", "\u{1F9BB}", "\u{1F443}", "\u{1F9E0}", "\u{1FAC0}", "\u{1FAC1}", "\u{1F9B7}", "\u{1F9B4}", "\u{1F440}", "\u{1F441}\uFE0F", "\u{1F445}", "\u{1F444}", "\u{1FAE6}", "\u{1F476}", "\u{1F9D2}", "\u{1F466}", "\u{1F467}", "\u{1F9D1}", "\u{1F471}", "\u{1F468}", "\u{1F9D4}", "\u{1F9D4}\u200D\u2642\uFE0F", "\u{1F9D4}\u200D\u2640\uFE0F", "\u{1F468}\u200D\u{1F9B0}", "\u{1F468}\u200D\u{1F9B1}", "\u{1F468}\u200D\u{1F9B3}", "\u{1F468}\u200D\u{1F9B2}", "\u{1F469}", "\u{1F469}\u200D\u{1F9B0}", "\u{1F9D1}\u200D\u{1F9B0}", "\u{1F469}\u200D\u{1F9B1}", "\u{1F9D1}\u200D\u{1F9B1}", "\u{1F469}\u200D\u{1F9B3}", "\u{1F9D1}\u200D\u{1F9B3}", "\u{1F469}\u200D\u{1F9B2}", "\u{1F9D1}\u200D\u{1F9B2}", "\u{1F471}\u200D\u2640\uFE0F", "\u{1F471}\u200D\u2642\uFE0F", "\u{1F9D3}", "\u{1F474}", "\u{1F475}", "\u{1F64D}", "\u{1F64D}\u200D\u2642\uFE0F", "\u{1F64D}\u200D\u2640\uFE0F", "\u{1F64E}", "\u{1F64E}\u200D\u2642\uFE0F", "\u{1F64E}\u200D\u2640\uFE0F", "\u{1F645}", "\u{1F645}\u200D\u2642\uFE0F", "\u{1F645}\u200D\u2640\uFE0F", "\u{1F646}", "\u{1F646}\u200D\u2642\uFE0F", "\u{1F646}\u200D\u2640\uFE0F", "\u{1F481}", "\u{1F481}\u200D\u2642\uFE0F", "\u{1F481}\u200D\u2640\uFE0F", "\u{1F64B}", "\u{1F64B}\u200D\u2642\uFE0F", "\u{1F64B}\u200D\u2640\uFE0F", "\u{1F9CF}", "\u{1F9CF}\u200D\u2642\uFE0F", "\u{1F9CF}\u200D\u2640\uFE0F", "\u{1F647}", "\u{1F647}\u200D\u2642\uFE0F", "\u{1F647}\u200D\u2640\uFE0F", "\u{1F926}", "\u{1F926}\u200D\u2642\uFE0F", "\u{1F926}\u200D\u2640\uFE0F", "\u{1F937}", "\u{1F937}\u200D\u2642\uFE0F", "\u{1F937}\u200D\u2640\uFE0F", "\u{1F9D1}\u200D\u2695\uFE0F", "\u{1F468}\u200D\u2695\uFE0F", "\u{1F469}\u200D\u2695\uFE0F", "\u{1F9D1}\u200D\u{1F393}", "\u{1F468}\u200D\u{1F393}", "\u{1F469}\u200D\u{1F393}", "\u{1F9D1}\u200D\u{1F3EB}", "\u{1F468}\u200D\u{1F3EB}", "\u{1F469}\u200D\u{1F3EB}", "\u{1F9D1}\u200D\u2696\uFE0F", "\u{1F468}\u200D\u2696\uFE0F", "\u{1F469}\u200D\u2696\uFE0F", "\u{1F9D1}\u200D\u{1F33E}", "\u{1F468}\u200D\u{1F33E}", "\u{1F469}\u200D\u{1F33E}", "\u{1F9D1}\u200D\u{1F373}", "\u{1F468}\u200D\u{1F373}", "\u{1F469}\u200D\u{1F373}", "\u{1F9D1}\u200D\u{1F527}", "\u{1F468}\u200D\u{1F527}", "\u{1F469}\u200D\u{1F527}", "\u{1F9D1}\u200D\u{1F3ED}", "\u{1F468}\u200D\u{1F3ED}", "\u{1F469}\u200D\u{1F3ED}", "\u{1F9D1}\u200D\u{1F4BC}", "\u{1F468}\u200D\u{1F4BC}", "\u{1F469}\u200D\u{1F4BC}", "\u{1F9D1}\u200D\u{1F52C}", "\u{1F468}\u200D\u{1F52C}", "\u{1F469}\u200D\u{1F52C}", "\u{1F9D1}\u200D\u{1F4BB}", "\u{1F468}\u200D\u{1F4BB}", "\u{1F469}\u200D\u{1F4BB}", "\u{1F9D1}\u200D\u{1F3A4}", "\u{1F468}\u200D\u{1F3A4}", "\u{1F469}\u200D\u{1F3A4}", "\u{1F9D1}\u200D\u{1F3A8}", "\u{1F468}\u200D\u{1F3A8}", "\u{1F469}\u200D\u{1F3A8}", "\u{1F9D1}\u200D\u2708\uFE0F", "\u{1F468}\u200D\u2708\uFE0F", "\u{1F469}\u200D\u2708\uFE0F", "\u{1F9D1}\u200D\u{1F680}", "\u{1F468}\u200D\u{1F680}", "\u{1F469}\u200D\u{1F680}", "\u{1F9D1}\u200D\u{1F692}", "\u{1F468}\u200D\u{1F692}", "\u{1F469}\u200D\u{1F692}", "\u{1F46E}", "\u{1F46E}\u200D\u2642\uFE0F", "\u{1F46E}\u200D\u2640\uFE0F", "\u{1F575}\uFE0F", "\u{1F575}\uFE0F\u200D\u2642\uFE0F", "\u{1F575}\uFE0F\u200D\u2640\uFE0F", "\u{1F482}", "\u{1F482}\u200D\u2642\uFE0F", "\u{1F482}\u200D\u2640\uFE0F", "\u{1F977}", "\u{1F477}", "\u{1F477}\u200D\u2642\uFE0F", "\u{1F477}\u200D\u2640\uFE0F", "\u{1FAC5}", "\u{1F934}", "\u{1F478}", "\u{1F473}", "\u{1F473}\u200D\u2642\uFE0F", "\u{1F473}\u200D\u2640\uFE0F", "\u{1F472}", "\u{1F9D5}", "\u{1F935}", "\u{1F935}\u200D\u2642\uFE0F", "\u{1F935}\u200D\u2640\uFE0F", "\u{1F470}", "\u{1F470}\u200D\u2642\uFE0F", "\u{1F470}\u200D\u2640\uFE0F", "\u{1F930}", "\u{1FAC3}", "\u{1FAC4}", "\u{1F931}", "\u{1F469}\u200D\u{1F37C}", "\u{1F468}\u200D\u{1F37C}", "\u{1F9D1}\u200D\u{1F37C}", "\u{1F47C}", "\u{1F385}", "\u{1F936}", "\u{1F9D1}\u200D\u{1F384}", "\u{1F9B8}", "\u{1F9B8}\u200D\u2642\uFE0F", "\u{1F9B8}\u200D\u2640\uFE0F", "\u{1F9B9}", "\u{1F9B9}\u200D\u2642\uFE0F", "\u{1F9B9}\u200D\u2640\uFE0F", "\u{1F9D9}", "\u{1F9D9}\u200D\u2642\uFE0F", "\u{1F9D9}\u200D\u2640\uFE0F", "\u{1F9DA}", "\u{1F9DA}\u200D\u2642\uFE0F", "\u{1F9DA}\u200D\u2640\uFE0F", "\u{1F9DB}", "\u{1F9DB}\u200D\u2642\uFE0F", "\u{1F9DB}\u200D\u2640\uFE0F", "\u{1F9DC}", "\u{1F9DC}\u200D\u2642\uFE0F", "\u{1F9DC}\u200D\u2640\uFE0F", "\u{1F9DD}", "\u{1F9DD}\u200D\u2642\uFE0F", "\u{1F9DD}\u200D\u2640\uFE0F", "\u{1F9DE}", "\u{1F9DE}\u200D\u2642\uFE0F", "\u{1F9DE}\u200D\u2640\uFE0F", "\u{1F9DF}", "\u{1F9DF}\u200D\u2642\uFE0F", "\u{1F9DF}\u200D\u2640\uFE0F", "\u{1F9CC}", "\u{1FAC8}", "\u{1F486}", "\u{1F486}\u200D\u2642\uFE0F", "\u{1F486}\u200D\u2640\uFE0F", "\u{1F487}", "\u{1F487}\u200D\u2642\uFE0F", "\u{1F487}\u200D\u2640\uFE0F", "\u{1F6B6}", "\u{1F6B6}\u200D\u2642\uFE0F", "\u{1F6B6}\u200D\u2640\uFE0F", "\u{1F6B6}\u200D\u27A1\uFE0F", "\u{1F6B6}\u200D\u2640\uFE0F\u200D\u27A1\uFE0F", "\u{1F6B6}\u200D\u2642\uFE0F\u200D\u27A1\uFE0F", "\u{1F9CD}", "\u{1F9CD}\u200D\u2642\uFE0F", "\u{1F9CD}\u200D\u2640\uFE0F", "\u{1F9CE}", "\u{1F9CE}\u200D\u2642\uFE0F", "\u{1F9CE}\u200D\u2640\uFE0F", "\u{1F9CE}\u200D\u27A1\uFE0F", "\u{1F9CE}\u200D\u2640\uFE0F\u200D\u27A1\uFE0F", "\u{1F9CE}\u200D\u2642\uFE0F\u200D\u27A1\uFE0F", "\u{1F9D1}\u200D\u{1F9AF}", "\u{1F9D1}\u200D\u{1F9AF}\u200D\u27A1\uFE0F", "\u{1F468}\u200D\u{1F9AF}", "\u{1F468}\u200D\u{1F9AF}\u200D\u27A1\uFE0F", "\u{1F469}\u200D\u{1F9AF}", "\u{1F469}\u200D\u{1F9AF}\u200D\u27A1\uFE0F", "\u{1F9D1}\u200D\u{1F9BC}", "\u{1F9D1}\u200D\u{1F9BC}\u200D\u27A1\uFE0F", "\u{1F468}\u200D\u{1F9BC}", "\u{1F468}\u200D\u{1F9BC}\u200D\u27A1\uFE0F", "\u{1F469}\u200D\u{1F9BC}", "\u{1F469}\u200D\u{1F9BC}\u200D\u27A1\uFE0F", "\u{1F9D1}\u200D\u{1F9BD}", "\u{1F9D1}\u200D\u{1F9BD}\u200D\u27A1\uFE0F", "\u{1F468}\u200D\u{1F9BD}", "\u{1F468}\u200D\u{1F9BD}\u200D\u27A1\uFE0F", "\u{1F469}\u200D\u{1F9BD}", "\u{1F469}\u200D\u{1F9BD}\u200D\u27A1\uFE0F", "\u{1F3C3}", "\u{1F3C3}\u200D\u2642\uFE0F", "\u{1F3C3}\u200D\u2640\uFE0F", "\u{1F3C3}\u200D\u27A1\uFE0F", "\u{1F3C3}\u200D\u2640\uFE0F\u200D\u27A1\uFE0F", "\u{1F3C3}\u200D\u2642\uFE0F\u200D\u27A1\uFE0F", "\u{1F9D1}\u200D\u{1FA70}", "\u{1F483}", "\u{1F57A}", "\u{1F574}\uFE0F", "\u{1F46F}", "\u{1F46F}\u200D\u2642\uFE0F", "\u{1F46F}\u200D\u2640\uFE0F", "\u{1F9D6}", "\u{1F9D6}\u200D\u2642\uFE0F", "\u{1F9D6}\u200D\u2640\uFE0F", "\u{1F9D7}", "\u{1F9D7}\u200D\u2642\uFE0F", "\u{1F9D7}\u200D\u2640\uFE0F", "\u{1F93A}", "\u{1F3C7}", "\u26F7\uFE0F", "\u{1F3C2}", "\u{1F3CC}\uFE0F", "\u{1F3CC}\uFE0F\u200D\u2642\uFE0F", "\u{1F3CC}\uFE0F\u200D\u2640\uFE0F", "\u{1F3C4}", "\u{1F3C4}\u200D\u2642\uFE0F", "\u{1F3C4}\u200D\u2640\uFE0F", "\u{1F6A3}", "\u{1F6A3}\u200D\u2642\uFE0F", "\u{1F6A3}\u200D\u2640\uFE0F", "\u{1F3CA}", "\u{1F3CA}\u200D\u2642\uFE0F", "\u{1F3CA}\u200D\u2640\uFE0F", "\u26F9\uFE0F", "\u26F9\uFE0F\u200D\u2642\uFE0F", "\u26F9\uFE0F\u200D\u2640\uFE0F", "\u{1F3CB}\uFE0F", "\u{1F3CB}\uFE0F\u200D\u2642\uFE0F", "\u{1F3CB}\uFE0F\u200D\u2640\uFE0F", "\u{1F6B4}", "\u{1F6B4}\u200D\u2642\uFE0F", "\u{1F6B4}\u200D\u2640\uFE0F", "\u{1F6B5}", "\u{1F6B5}\u200D\u2642\uFE0F", "\u{1F6B5}\u200D\u2640\uFE0F", "\u{1F938}", "\u{1F938}\u200D\u2642\uFE0F", "\u{1F938}\u200D\u2640\uFE0F", "\u{1F93C}", "\u{1F93C}\u200D\u2642\uFE0F", "\u{1F93C}\u200D\u2640\uFE0F", "\u{1F93D}", "\u{1F93D}\u200D\u2642\uFE0F", "\u{1F93D}\u200D\u2640\uFE0F", "\u{1F93E}", "\u{1F93E}\u200D\u2642\uFE0F", "\u{1F93E}\u200D\u2640\uFE0F", "\u{1F939}", "\u{1F939}\u200D\u2642\uFE0F", "\u{1F939}\u200D\u2640\uFE0F", "\u{1F9D8}", "\u{1F9D8}\u200D\u2642\uFE0F", "\u{1F9D8}\u200D\u2640\uFE0F", "\u{1F6C0}", "\u{1F6CC}", "\u{1F9D1}\u200D\u{1F91D}\u200D\u{1F9D1}", "\u{1F46D}", "\u{1F46B}", "\u{1F46C}", "\u{1F48F}", "\u{1F469}\u200D\u2764\uFE0F\u200D\u{1F48B}\u200D\u{1F468}", "\u{1F468}\u200D\u2764\uFE0F\u200D\u{1F48B}\u200D\u{1F468}", "\u{1F469}\u200D\u2764\uFE0F\u200D\u{1F48B}\u200D\u{1F469}", "\u{1F491}", "\u{1F469}\u200D\u2764\uFE0F\u200D\u{1F468}", "\u{1F468}\u200D\u2764\uFE0F\u200D\u{1F468}", "\u{1F469}\u200D\u2764\uFE0F\u200D\u{1F469}", "\u{1F468}\u200D\u{1F469}\u200D\u{1F466}", "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}", "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466}", "\u{1F468}\u200D\u{1F469}\u200D\u{1F466}\u200D\u{1F466}", "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F467}", "\u{1F468}\u200D\u{1F468}\u200D\u{1F466}", "\u{1F468}\u200D\u{1F468}\u200D\u{1F467}", "\u{1F468}\u200D\u{1F468}\u200D\u{1F467}\u200D\u{1F466}", "\u{1F468}\u200D\u{1F468}\u200D\u{1F466}\u200D\u{1F466}", "\u{1F468}\u200D\u{1F468}\u200D\u{1F467}\u200D\u{1F467}", "\u{1F469}\u200D\u{1F469}\u200D\u{1F466}", "\u{1F469}\u200D\u{1F469}\u200D\u{1F467}", "\u{1F469}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466}", "\u{1F469}\u200D\u{1F469}\u200D\u{1F466}\u200D\u{1F466}", "\u{1F469}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F467}", "\u{1F468}\u200D\u{1F466}", "\u{1F468}\u200D\u{1F466}\u200D\u{1F466}", "\u{1F468}\u200D\u{1F467}", "\u{1F468}\u200D\u{1F467}\u200D\u{1F466}", "\u{1F468}\u200D\u{1F467}\u200D\u{1F467}", "\u{1F469}\u200D\u{1F466}", "\u{1F469}\u200D\u{1F466}\u200D\u{1F466}", "\u{1F469}\u200D\u{1F467}", "\u{1F469}\u200D\u{1F467}\u200D\u{1F466}", "\u{1F469}\u200D\u{1F467}\u200D\u{1F467}", "\u{1F5E3}\uFE0F", "\u{1F464}", "\u{1F465}", "\u{1FAC2}", "\u{1F46A}", "\u{1F9D1}\u200D\u{1F9D1}\u200D\u{1F9D2}", "\u{1F9D1}\u200D\u{1F9D1}\u200D\u{1F9D2}\u200D\u{1F9D2}", "\u{1F9D1}\u200D\u{1F9D2}", "\u{1F9D1}\u200D\u{1F9D2}\u200D\u{1F9D2}", "\u{1F463}", "\u{1FAC6}"], ["\u{1F435}", "\u{1F412}", "\u{1F98D}", "\u{1F9A7}", "\u{1F436}", "\u{1F415}", "\u{1F9AE}", "\u{1F415}\u200D\u{1F9BA}", "\u{1F429}", "\u{1F43A}", "\u{1F98A}", "\u{1F99D}", "\u{1F431}", "\u{1F408}", "\u{1F408}\u200D\u2B1B", "\u{1F981}", "\u{1F42F}", "\u{1F405}", "\u{1F406}", "\u{1F434}", "\u{1FACE}", "\u{1FACF}", "\u{1F40E}", "\u{1F984}", "\u{1F993}", "\u{1F98C}", "\u{1F9AC}", "\u{1F42E}", "\u{1F402}", "\u{1F403}", "\u{1F404}", "\u{1F437}", "\u{1F416}", "\u{1F417}", "\u{1F43D}", "\u{1F40F}", "\u{1F411}", "\u{1F410}", "\u{1F42A}", "\u{1F42B}", "\u{1F999}", "\u{1F992}", "\u{1F418}", "\u{1F9A3}", "\u{1F98F}", "\u{1F99B}", "\u{1F42D}", "\u{1F401}", "\u{1F400}", "\u{1F439}", "\u{1F430}", "\u{1F407}", "\u{1F43F}\uFE0F", "\u{1F9AB}", "\u{1F994}", "\u{1F987}", "\u{1F43B}", "\u{1F43B}\u200D\u2744\uFE0F", "\u{1F428}", "\u{1F43C}", "\u{1F9A5}", "\u{1F9A6}", "\u{1F9A8}", "\u{1F998}", "\u{1F9A1}", "\u{1F43E}", "\u{1F983}", "\u{1F414}", "\u{1F413}", "\u{1F423}", "\u{1F424}", "\u{1F425}", "\u{1F426}", "\u{1F427}", "\u{1F54A}\uFE0F", "\u{1F985}", "\u{1F986}", "\u{1F9A2}", "\u{1F989}", "\u{1F9A4}", "\u{1FAB6}", "\u{1F9A9}", "\u{1F99A}", "\u{1F99C}", "\u{1FABD}", "\u{1F426}\u200D\u2B1B", "\u{1FABF}", "\u{1F426}\u200D\u{1F525}", "\u{1F438}", "\u{1F40A}", "\u{1F422}", "\u{1F98E}", "\u{1F40D}", "\u{1F432}", "\u{1F409}", "\u{1F995}", "\u{1F996}", "\u{1F433}", "\u{1F40B}", "\u{1F42C}", "\u{1FACD}", "\u{1F9AD}", "\u{1F41F}", "\u{1F420}", "\u{1F421}", "\u{1F988}", "\u{1F419}", "\u{1F41A}", "\u{1FAB8}", "\u{1FABC}", "\u{1F980}", "\u{1F99E}", "\u{1F990}", "\u{1F991}", "\u{1F9AA}", "\u{1F40C}", "\u{1F98B}", "\u{1F41B}", "\u{1F41C}", "\u{1F41D}", "\u{1FAB2}", "\u{1F41E}", "\u{1F997}", "\u{1FAB3}", "\u{1F577}\uFE0F", "\u{1F578}\uFE0F", "\u{1F982}", "\u{1F99F}", "\u{1FAB0}", "\u{1FAB1}", "\u{1F9A0}", "\u{1F490}", "\u{1F338}", "\u{1F4AE}", "\u{1FAB7}", "\u{1F3F5}\uFE0F", "\u{1F339}", "\u{1F940}", "\u{1F33A}", "\u{1F33B}", "\u{1F33C}", "\u{1F337}", "\u{1FABB}", "\u{1F331}", "\u{1FAB4}", "\u{1F332}", "\u{1F333}", "\u{1F334}", "\u{1F335}", "\u{1F33E}", "\u{1F33F}", "\u2618\uFE0F", "\u{1F340}", "\u{1F341}", "\u{1F342}", "\u{1F343}", "\u{1FAB9}", "\u{1FABA}", "\u{1F344}", "\u{1FABE}"], ["\u{1F347}", "\u{1F348}", "\u{1F349}", "\u{1F34A}", "\u{1F34B}", "\u{1F34B}\u200D\u{1F7E9}", "\u{1F34C}", "\u{1F34D}", "\u{1F96D}", "\u{1F34E}", "\u{1F34F}", "\u{1F350}", "\u{1F351}", "\u{1F352}", "\u{1F353}", "\u{1FAD0}", "\u{1F95D}", "\u{1F345}", "\u{1FAD2}", "\u{1F965}", "\u{1F951}", "\u{1F346}", "\u{1F954}", "\u{1F955}", "\u{1F33D}", "\u{1F336}\uFE0F", "\u{1FAD1}", "\u{1F952}", "\u{1F96C}", "\u{1F966}", "\u{1F9C4}", "\u{1F9C5}", "\u{1F95C}", "\u{1FAD8}", "\u{1F330}", "\u{1FADA}", "\u{1FADB}", "\u{1F344}\u200D\u{1F7EB}", "\u{1FADC}", "\u{1F35E}", "\u{1F950}", "\u{1F956}", "\u{1FAD3}", "\u{1F968}", "\u{1F96F}", "\u{1F95E}", "\u{1F9C7}", "\u{1F9C0}", "\u{1F356}", "\u{1F357}", "\u{1F969}", "\u{1F953}", "\u{1F354}", "\u{1F35F}", "\u{1F355}", "\u{1F32D}", "\u{1F96A}", "\u{1F32E}", "\u{1F32F}", "\u{1FAD4}", "\u{1F959}", "\u{1F9C6}", "\u{1F95A}", "\u{1F373}", "\u{1F958}", "\u{1F372}", "\u{1FAD5}", "\u{1F963}", "\u{1F957}", "\u{1F37F}", "\u{1F9C8}", "\u{1F9C2}", "\u{1F96B}", "\u{1F371}", "\u{1F358}", "\u{1F359}", "\u{1F35A}", "\u{1F35B}", "\u{1F35C}", "\u{1F35D}", "\u{1F360}", "\u{1F362}", "\u{1F363}", "\u{1F364}", "\u{1F365}", "\u{1F96E}", "\u{1F361}", "\u{1F95F}", "\u{1F960}", "\u{1F961}", "\u{1F366}", "\u{1F367}", "\u{1F368}", "\u{1F369}", "\u{1F36A}", "\u{1F382}", "\u{1F370}", "\u{1F9C1}", "\u{1F967}", "\u{1F36B}", "\u{1F36C}", "\u{1F36D}", "\u{1F36E}", "\u{1F36F}", "\u{1F37C}", "\u{1F95B}", "\u2615", "\u{1FAD6}", "\u{1F375}", "\u{1F376}", "\u{1F37E}", "\u{1F377}", "\u{1F378}", "\u{1F379}", "\u{1F37A}", "\u{1F37B}", "\u{1F942}", "\u{1F943}", "\u{1FAD7}", "\u{1F964}", "\u{1F9CB}", "\u{1F9C3}", "\u{1F9C9}", "\u{1F9CA}", "\u{1F962}", "\u{1F37D}\uFE0F", "\u{1F374}", "\u{1F944}", "\u{1F52A}", "\u{1FAD9}", "\u{1F3FA}"], ["\u{1F30D}", "\u{1F30E}", "\u{1F30F}", "\u{1F310}", "\u{1F5FA}\uFE0F", "\u{1F5FE}", "\u{1F9ED}", "\u{1F3D4}\uFE0F", "\u26F0\uFE0F", "\u{1F6D8}", "\u{1F30B}", "\u{1F5FB}", "\u{1F3D5}\uFE0F", "\u{1F3D6}\uFE0F", "\u{1F3DC}\uFE0F", "\u{1F3DD}\uFE0F", "\u{1F3DE}\uFE0F", "\u{1F3DF}\uFE0F", "\u{1F3DB}\uFE0F", "\u{1F3D7}\uFE0F", "\u{1F9F1}", "\u{1FAA8}", "\u{1FAB5}", "\u{1F6D6}", "\u{1F3D8}\uFE0F", "\u{1F3DA}\uFE0F", "\u{1F3E0}", "\u{1F3E1}", "\u{1F3E2}", "\u{1F3E3}", "\u{1F3E4}", "\u{1F3E5}", "\u{1F3E6}", "\u{1F3E8}", "\u{1F3E9}", "\u{1F3EA}", "\u{1F3EB}", "\u{1F3EC}", "\u{1F3ED}", "\u{1F3EF}", "\u{1F3F0}", "\u{1F492}", "\u{1F5FC}", "\u{1F5FD}", "\u26EA", "\u{1F54C}", "\u{1F6D5}", "\u{1F54D}", "\u26E9\uFE0F", "\u{1F54B}", "\u26F2", "\u26FA", "\u{1F301}", "\u{1F303}", "\u{1F3D9}\uFE0F", "\u{1F304}", "\u{1F305}", "\u{1F306}", "\u{1F307}", "\u{1F309}", "\u2668\uFE0F", "\u{1F3A0}", "\u{1F6DD}", "\u{1F3A1}", "\u{1F3A2}", "\u{1F488}", "\u{1F3AA}", "\u{1F682}", "\u{1F683}", "\u{1F684}", "\u{1F685}", "\u{1F686}", "\u{1F687}", "\u{1F688}", "\u{1F689}", "\u{1F68A}", "\u{1F69D}", "\u{1F69E}", "\u{1F68B}", "\u{1F68C}", "\u{1F68D}", "\u{1F68E}", "\u{1F690}", "\u{1F691}", "\u{1F692}", "\u{1F693}", "\u{1F694}", "\u{1F695}", "\u{1F696}", "\u{1F697}", "\u{1F698}", "\u{1F699}", "\u{1F6FB}", "\u{1F69A}", "\u{1F69B}", "\u{1F69C}", "\u{1F3CE}\uFE0F", "\u{1F3CD}\uFE0F", "\u{1F6F5}", "\u{1F9BD}", "\u{1F9BC}", "\u{1F6FA}", "\u{1F6B2}", "\u{1F6F4}", "\u{1F6F9}", "\u{1F6FC}", "\u{1F68F}", "\u{1F6E3}\uFE0F", "\u{1F6E4}\uFE0F", "\u{1F6E2}\uFE0F", "\u26FD", "\u{1F6DE}", "\u{1F6A8}", "\u{1F6A5}", "\u{1F6A6}", "\u{1F6D1}", "\u{1F6A7}", "\u2693", "\u{1F6DF}", "\u26F5", "\u{1F6F6}", "\u{1F6A4}", "\u{1F6F3}\uFE0F", "\u26F4\uFE0F", "\u{1F6E5}\uFE0F", "\u{1F6A2}", "\u2708\uFE0F", "\u{1F6E9}\uFE0F", "\u{1F6EB}", "\u{1F6EC}", "\u{1FA82}", "\u{1F4BA}", "\u{1F681}", "\u{1F69F}", "\u{1F6A0}", "\u{1F6A1}", "\u{1F6F0}\uFE0F", "\u{1F680}", "\u{1F6F8}", "\u{1F6CE}\uFE0F", "\u{1F9F3}", "\u231B", "\u23F3", "\u231A", "\u23F0", "\u23F1\uFE0F", "\u23F2\uFE0F", "\u{1F570}\uFE0F", "\u{1F55B}", "\u{1F567}", "\u{1F550}", "\u{1F55C}", "\u{1F551}", "\u{1F55D}", "\u{1F552}", "\u{1F55E}", "\u{1F553}", "\u{1F55F}", "\u{1F554}", "\u{1F560}", "\u{1F555}", "\u{1F561}", "\u{1F556}", "\u{1F562}", "\u{1F557}", "\u{1F563}", "\u{1F558}", "\u{1F564}", "\u{1F559}", "\u{1F565}", "\u{1F55A}", "\u{1F566}", "\u{1F311}", "\u{1F312}", "\u{1F313}", "\u{1F314}", "\u{1F315}", "\u{1F316}", "\u{1F317}", "\u{1F318}", "\u{1F319}", "\u{1F31A}", "\u{1F31B}", "\u{1F31C}", "\u{1F321}\uFE0F", "\u2600\uFE0F", "\u{1F31D}", "\u{1F31E}", "\u{1FA90}", "\u2B50", "\u{1F31F}", "\u{1F320}", "\u{1F30C}", "\u2601\uFE0F", "\u26C5", "\u26C8\uFE0F", "\u{1F324}\uFE0F", "\u{1F325}\uFE0F", "\u{1F326}\uFE0F", "\u{1F327}\uFE0F", "\u{1F328}\uFE0F", "\u{1F329}\uFE0F", "\u{1F32A}\uFE0F", "\u{1F32B}\uFE0F", "\u{1F32C}\uFE0F", "\u{1F300}", "\u{1F308}", "\u{1F302}", "\u2602\uFE0F", "\u2614", "\u26F1\uFE0F", "\u26A1", "\u2744\uFE0F", "\u2603\uFE0F", "\u26C4", "\u2604\uFE0F", "\u{1F525}", "\u{1F4A7}", "\u{1F30A}"], ["\u{1F383}", "\u{1F384}", "\u{1F386}", "\u{1F387}", "\u{1F9E8}", "\u2728", "\u{1F388}", "\u{1F389}", "\u{1F38A}", "\u{1F38B}", "\u{1F38D}", "\u{1F38E}", "\u{1F38F}", "\u{1F390}", "\u{1F391}", "\u{1F9E7}", "\u{1F380}", "\u{1F381}", "\u{1F397}\uFE0F", "\u{1F39F}\uFE0F", "\u{1F3AB}", "\u{1F396}\uFE0F", "\u{1F3C6}", "\u{1F3C5}", "\u{1F947}", "\u{1F948}", "\u{1F949}", "\u26BD", "\u26BE", "\u{1F94E}", "\u{1F3C0}", "\u{1F3D0}", "\u{1F3C8}", "\u{1F3C9}", "\u{1F3BE}", "\u{1F94F}", "\u{1F3B3}", "\u{1F3CF}", "\u{1F3D1}", "\u{1F3D2}", "\u{1F94D}", "\u{1F3D3}", "\u{1F3F8}", "\u{1F94A}", "\u{1F94B}", "\u{1F945}", "\u26F3", "\u26F8\uFE0F", "\u{1F3A3}", "\u{1F93F}", "\u{1F3BD}", "\u{1F3BF}", "\u{1F6F7}", "\u{1F94C}", "\u{1F3AF}", "\u{1FA80}", "\u{1FA81}", "\u{1F52B}", "\u{1F3B1}", "\u{1F52E}", "\u{1FA84}", "\u{1F3AE}", "\u{1F579}\uFE0F", "\u{1F3B0}", "\u{1F3B2}", "\u{1F9E9}", "\u{1F9F8}", "\u{1FA85}", "\u{1FAA9}", "\u{1FA86}", "\u2660\uFE0F", "\u2665\uFE0F", "\u2666\uFE0F", "\u2663\uFE0F", "\u265F\uFE0F", "\u{1F0CF}", "\u{1F004}", "\u{1F3B4}", "\u{1F3AD}", "\u{1F5BC}\uFE0F", "\u{1F3A8}", "\u{1F9F5}", "\u{1FAA1}", "\u{1F9F6}", "\u{1FAA2}"], ["\u{1F453}", "\u{1F576}\uFE0F", "\u{1F97D}", "\u{1F97C}", "\u{1F9BA}", "\u{1F454}", "\u{1F455}", "\u{1F456}", "\u{1F9E3}", "\u{1F9E4}", "\u{1F9E5}", "\u{1F9E6}", "\u{1F457}", "\u{1F458}", "\u{1F97B}", "\u{1FA71}", "\u{1FA72}", "\u{1FA73}", "\u{1F459}", "\u{1F45A}", "\u{1FAAD}", "\u{1F45B}", "\u{1F45C}", "\u{1F45D}", "\u{1F6CD}\uFE0F", "\u{1F392}", "\u{1FA74}", "\u{1F45E}", "\u{1F45F}", "\u{1F97E}", "\u{1F97F}", "\u{1F460}", "\u{1F461}", "\u{1FA70}", "\u{1F462}", "\u{1FAAE}", "\u{1F451}", "\u{1F452}", "\u{1F3A9}", "\u{1F393}", "\u{1F9E2}", "\u{1FA96}", "\u26D1\uFE0F", "\u{1F4FF}", "\u{1F484}", "\u{1F48D}", "\u{1F48E}", "\u{1F507}", "\u{1F508}", "\u{1F509}", "\u{1F50A}", "\u{1F4E2}", "\u{1F4E3}", "\u{1F4EF}", "\u{1F514}", "\u{1F515}", "\u{1F3BC}", "\u{1F3B5}", "\u{1F3B6}", "\u{1F399}\uFE0F", "\u{1F39A}\uFE0F", "\u{1F39B}\uFE0F", "\u{1F3A4}", "\u{1F3A7}", "\u{1F4FB}", "\u{1F3B7}", "\u{1F3BA}", "\u{1FA8A}", "\u{1FA97}", "\u{1F3B8}", "\u{1F3B9}", "\u{1F3BB}", "\u{1FA95}", "\u{1F941}", "\u{1FA98}", "\u{1FA87}", "\u{1FA88}", "\u{1FA89}", "\u{1F4F1}", "\u{1F4F2}", "\u260E\uFE0F", "\u{1F4DE}", "\u{1F4DF}", "\u{1F4E0}", "\u{1F50B}", "\u{1FAAB}", "\u{1F50C}", "\u{1F4BB}", "\u{1F5A5}\uFE0F", "\u{1F5A8}\uFE0F", "\u2328\uFE0F", "\u{1F5B1}\uFE0F", "\u{1F5B2}\uFE0F", "\u{1F4BD}", "\u{1F4BE}", "\u{1F4BF}", "\u{1F4C0}", "\u{1F9EE}", "\u{1F3A5}", "\u{1F39E}\uFE0F", "\u{1F4FD}\uFE0F", "\u{1F3AC}", "\u{1F4FA}", "\u{1F4F7}", "\u{1F4F8}", "\u{1F4F9}", "\u{1F4FC}", "\u{1F50D}", "\u{1F50E}", "\u{1F56F}\uFE0F", "\u{1F4A1}", "\u{1F526}", "\u{1F3EE}", "\u{1FA94}", "\u{1F4D4}", "\u{1F4D5}", "\u{1F4D6}", "\u{1F4D7}", "\u{1F4D8}", "\u{1F4D9}", "\u{1F4DA}", "\u{1F4D3}", "\u{1F4D2}", "\u{1F4C3}", "\u{1F4DC}", "\u{1F4C4}", "\u{1F4F0}", "\u{1F5DE}\uFE0F", "\u{1F4D1}", "\u{1F516}", "\u{1F3F7}\uFE0F", "\u{1FA99}", "\u{1F4B0}", "\u{1FA8E}", "\u{1F4B4}", "\u{1F4B5}", "\u{1F4B6}", "\u{1F4B7}", "\u{1F4B8}", "\u{1F4B3}", "\u{1F9FE}", "\u{1F4B9}", "\u2709\uFE0F", "\u{1F4E7}", "\u{1F4E8}", "\u{1F4E9}", "\u{1F4E4}", "\u{1F4E5}", "\u{1F4E6}", "\u{1F4EB}", "\u{1F4EA}", "\u{1F4EC}", "\u{1F4ED}", "\u{1F4EE}", "\u{1F5F3}\uFE0F", "\u270F\uFE0F", "\u2712\uFE0F", "\u{1F58B}\uFE0F", "\u{1F58A}\uFE0F", "\u{1F58C}\uFE0F", "\u{1F58D}\uFE0F", "\u{1F4DD}", "\u{1F4BC}", "\u{1F4C1}", "\u{1F4C2}", "\u{1F5C2}\uFE0F", "\u{1F4C5}", "\u{1F4C6}", "\u{1F5D2}\uFE0F", "\u{1F5D3}\uFE0F", "\u{1F4C7}", "\u{1F4C8}", "\u{1F4C9}", "\u{1F4CA}", "\u{1F4CB}", "\u{1F4CC}", "\u{1F4CD}", "\u{1F4CE}", "\u{1F587}\uFE0F", "\u{1F4CF}", "\u{1F4D0}", "\u2702\uFE0F", "\u{1F5C3}\uFE0F", "\u{1F5C4}\uFE0F", "\u{1F5D1}\uFE0F", "\u{1F512}", "\u{1F513}", "\u{1F50F}", "\u{1F510}", "\u{1F511}", "\u{1F5DD}\uFE0F", "\u{1F528}", "\u{1FA93}", "\u26CF\uFE0F", "\u2692\uFE0F", "\u{1F6E0}\uFE0F", "\u{1F5E1}\uFE0F", "\u2694\uFE0F", "\u{1F4A3}", "\u{1FA83}", "\u{1F3F9}", "\u{1F6E1}\uFE0F", "\u{1FA9A}", "\u{1F527}", "\u{1FA9B}", "\u{1F529}", "\u2699\uFE0F", "\u{1F5DC}\uFE0F", "\u2696\uFE0F", "\u{1F9AF}", "\u{1F517}", "\u26D3\uFE0F\u200D\u{1F4A5}", "\u26D3\uFE0F", "\u{1FA9D}", "\u{1F9F0}", "\u{1F9F2}", "\u{1FA9C}", "\u{1FA8F}", "\u2697\uFE0F", "\u{1F9EA}", "\u{1F9EB}", "\u{1F9EC}", "\u{1F52C}", "\u{1F52D}", "\u{1F4E1}", "\u{1F489}", "\u{1FA78}", "\u{1F48A}", "\u{1FA79}", "\u{1FA7C}", "\u{1FA7A}", "\u{1FA7B}", "\u{1F6AA}", "\u{1F6D7}", "\u{1FA9E}", "\u{1FA9F}", "\u{1F6CF}\uFE0F", "\u{1F6CB}\uFE0F", "\u{1FA91}", "\u{1F6BD}", "\u{1FAA0}", "\u{1F6BF}", "\u{1F6C1}", "\u{1FAA4}", "\u{1FA92}", "\u{1F9F4}", "\u{1F9F7}", "\u{1F9F9}", "\u{1F9FA}", "\u{1F9FB}", "\u{1FAA3}", "\u{1F9FC}", "\u{1FAE7}", "\u{1FAA5}", "\u{1F9FD}", "\u{1F9EF}", "\u{1F6D2}", "\u{1F6AC}", "\u26B0\uFE0F", "\u{1FAA6}", "\u26B1\uFE0F", "\u{1F9FF}", "\u{1FAAC}", "\u{1F5FF}", "\u{1FAA7}", "\u{1FAAA}"], ["\u{1F3E7}", "\u{1F6AE}", "\u{1F6B0}", "\u267F", "\u{1F6B9}", "\u{1F6BA}", "\u{1F6BB}", "\u{1F6BC}", "\u{1F6BE}", "\u{1F6C2}", "\u{1F6C3}", "\u{1F6C4}", "\u{1F6C5}", "\u26A0\uFE0F", "\u{1F6B8}", "\u26D4", "\u{1F6AB}", "\u{1F6B3}", "\u{1F6AD}", "\u{1F6AF}", "\u{1F6B1}", "\u{1F6B7}", "\u{1F4F5}", "\u{1F51E}", "\u2622\uFE0F", "\u2623\uFE0F", "\u2B06\uFE0F", "\u2197\uFE0F", "\u27A1\uFE0F", "\u2198\uFE0F", "\u2B07\uFE0F", "\u2199\uFE0F", "\u2B05\uFE0F", "\u2196\uFE0F", "\u2195\uFE0F", "\u2194\uFE0F", "\u21A9\uFE0F", "\u21AA\uFE0F", "\u2934\uFE0F", "\u2935\uFE0F", "\u{1F503}", "\u{1F504}", "\u{1F519}", "\u{1F51A}", "\u{1F51B}", "\u{1F51C}", "\u{1F51D}", "\u{1F6D0}", "\u269B\uFE0F", "\u{1F549}\uFE0F", "\u2721\uFE0F", "\u2638\uFE0F", "\u262F\uFE0F", "\u271D\uFE0F", "\u2626\uFE0F", "\u262A\uFE0F", "\u262E\uFE0F", "\u{1F54E}", "\u{1F52F}", "\u{1FAAF}", "\u2648", "\u2649", "\u264A", "\u264B", "\u264C", "\u264D", "\u264E", "\u264F", "\u2650", "\u2651", "\u2652", "\u2653", "\u26CE", "\u{1F500}", "\u{1F501}", "\u{1F502}", "\u25B6\uFE0F", "\u23E9", "\u23ED\uFE0F", "\u23EF\uFE0F", "\u25C0\uFE0F", "\u23EA", "\u23EE\uFE0F", "\u{1F53C}", "\u23EB", "\u{1F53D}", "\u23EC", "\u23F8\uFE0F", "\u23F9\uFE0F", "\u23FA\uFE0F", "\u23CF\uFE0F", "\u{1F3A6}", "\u{1F505}", "\u{1F506}", "\u{1F4F6}", "\u{1F6DC}", "\u{1F4F3}", "\u{1F4F4}", "\u2640\uFE0F", "\u2642\uFE0F", "\u26A7\uFE0F", "\u2716\uFE0F", "\u2795", "\u2796", "\u2797", "\u{1F7F0}", "\u267E\uFE0F", "\u203C\uFE0F", "\u2049\uFE0F", "\u2753", "\u2754", "\u2755", "\u2757", "\u3030\uFE0F", "\u{1F4B1}", "\u{1F4B2}", "\u2695\uFE0F", "\u267B\uFE0F", "\u269C\uFE0F", "\u{1F531}", "\u{1F4DB}", "\u{1F530}", "\u2B55", "\u2705", "\u2611\uFE0F", "\u2714\uFE0F", "\u274C", "\u274E", "\u27B0", "\u27BF", "\u303D\uFE0F", "\u2733\uFE0F", "\u2734\uFE0F", "\u2747\uFE0F", "\xA9\uFE0F", "\xAE\uFE0F", "\u2122\uFE0F", "\u{1FADF}", "#\uFE0F\u20E3", "*\uFE0F\u20E3", "0\uFE0F\u20E3", "1\uFE0F\u20E3", "2\uFE0F\u20E3", "3\uFE0F\u20E3", "4\uFE0F\u20E3", "5\uFE0F\u20E3", "6\uFE0F\u20E3", "7\uFE0F\u20E3", "8\uFE0F\u20E3", "9\uFE0F\u20E3", "\u{1F51F}", "\u{1F520}", "\u{1F521}", "\u{1F522}", "\u{1F523}", "\u{1F524}", "\u{1F170}\uFE0F", "\u{1F18E}", "\u{1F171}\uFE0F", "\u{1F191}", "\u{1F192}", "\u{1F193}", "\u2139\uFE0F", "\u{1F194}", "\u24C2\uFE0F", "\u{1F195}", "\u{1F196}", "\u{1F17E}\uFE0F", "\u{1F197}", "\u{1F17F}\uFE0F", "\u{1F198}", "\u{1F199}", "\u{1F19A}", "\u{1F201}", "\u{1F202}\uFE0F", "\u{1F237}\uFE0F", "\u{1F236}", "\u{1F22F}", "\u{1F250}", "\u{1F239}", "\u{1F21A}", "\u{1F232}", "\u{1F251}", "\u{1F238}", "\u{1F234}", "\u{1F233}", "\u3297\uFE0F", "\u3299\uFE0F", "\u{1F23A}", "\u{1F235}", "\u{1F534}", "\u{1F7E0}", "\u{1F7E1}", "\u{1F7E2}", "\u{1F535}", "\u{1F7E3}", "\u{1F7E4}", "\u26AB", "\u26AA", "\u{1F7E5}", "\u{1F7E7}", "\u{1F7E8}", "\u{1F7E9}", "\u{1F7E6}", "\u{1F7EA}", "\u{1F7EB}", "\u2B1B", "\u2B1C", "\u25FC\uFE0F", "\u25FB\uFE0F", "\u25FE", "\u25FD", "\u25AA\uFE0F", "\u25AB\uFE0F", "\u{1F536}", "\u{1F537}", "\u{1F538}", "\u{1F539}", "\u{1F53A}", "\u{1F53B}", "\u{1F4A0}", "\u{1F518}", "\u{1F533}", "\u{1F532}"], ["\u{1F3C1}", "\u{1F6A9}", "\u{1F38C}", "\u{1F3F4}", "\u{1F3F3}\uFE0F", "\u{1F3F3}\uFE0F\u200D\u{1F308}", "\u{1F3F3}\uFE0F\u200D\u26A7\uFE0F", "\u{1F3F4}\u200D\u2620\uFE0F", "\u{1F1E6}\u{1F1E8}", "\u{1F1E6}\u{1F1E9}", "\u{1F1E6}\u{1F1EA}", "\u{1F1E6}\u{1F1EB}", "\u{1F1E6}\u{1F1EC}", "\u{1F1E6}\u{1F1EE}", "\u{1F1E6}\u{1F1F1}", "\u{1F1E6}\u{1F1F2}", "\u{1F1E6}\u{1F1F4}", "\u{1F1E6}\u{1F1F6}", "\u{1F1E6}\u{1F1F7}", "\u{1F1E6}\u{1F1F8}", "\u{1F1E6}\u{1F1F9}", "\u{1F1E6}\u{1F1FA}", "\u{1F1E6}\u{1F1FC}", "\u{1F1E6}\u{1F1FD}", "\u{1F1E6}\u{1F1FF}", "\u{1F1E7}\u{1F1E6}", "\u{1F1E7}\u{1F1E7}", "\u{1F1E7}\u{1F1E9}", "\u{1F1E7}\u{1F1EA}", "\u{1F1E7}\u{1F1EB}", "\u{1F1E7}\u{1F1EC}", "\u{1F1E7}\u{1F1ED}", "\u{1F1E7}\u{1F1EE}", "\u{1F1E7}\u{1F1EF}", "\u{1F1E7}\u{1F1F1}", "\u{1F1E7}\u{1F1F2}", "\u{1F1E7}\u{1F1F3}", "\u{1F1E7}\u{1F1F4}", "\u{1F1E7}\u{1F1F6}", "\u{1F1E7}\u{1F1F7}", "\u{1F1E7}\u{1F1F8}", "\u{1F1E7}\u{1F1F9}", "\u{1F1E7}\u{1F1FB}", "\u{1F1E7}\u{1F1FC}", "\u{1F1E7}\u{1F1FE}", "\u{1F1E7}\u{1F1FF}", "\u{1F1E8}\u{1F1E6}", "\u{1F1E8}\u{1F1E8}", "\u{1F1E8}\u{1F1E9}", "\u{1F1E8}\u{1F1EB}", "\u{1F1E8}\u{1F1EC}", "\u{1F1E8}\u{1F1ED}", "\u{1F1E8}\u{1F1EE}", "\u{1F1E8}\u{1F1F0}", "\u{1F1E8}\u{1F1F1}", "\u{1F1E8}\u{1F1F2}", "\u{1F1E8}\u{1F1F3}", "\u{1F1E8}\u{1F1F4}", "\u{1F1E8}\u{1F1F5}", "\u{1F1E8}\u{1F1F6}", "\u{1F1E8}\u{1F1F7}", "\u{1F1E8}\u{1F1FA}", "\u{1F1E8}\u{1F1FB}", "\u{1F1E8}\u{1F1FC}", "\u{1F1E8}\u{1F1FD}", "\u{1F1E8}\u{1F1FE}", "\u{1F1E8}\u{1F1FF}", "\u{1F1E9}\u{1F1EA}", "\u{1F1E9}\u{1F1EC}", "\u{1F1E9}\u{1F1EF}", "\u{1F1E9}\u{1F1F0}", "\u{1F1E9}\u{1F1F2}", "\u{1F1E9}\u{1F1F4}", "\u{1F1E9}\u{1F1FF}", "\u{1F1EA}\u{1F1E6}", "\u{1F1EA}\u{1F1E8}", "\u{1F1EA}\u{1F1EA}", "\u{1F1EA}\u{1F1EC}", "\u{1F1EA}\u{1F1ED}", "\u{1F1EA}\u{1F1F7}", "\u{1F1EA}\u{1F1F8}", "\u{1F1EA}\u{1F1F9}", "\u{1F1EA}\u{1F1FA}", "\u{1F1EB}\u{1F1EE}", "\u{1F1EB}\u{1F1EF}", "\u{1F1EB}\u{1F1F0}", "\u{1F1EB}\u{1F1F2}", "\u{1F1EB}\u{1F1F4}", "\u{1F1EB}\u{1F1F7}", "\u{1F1EC}\u{1F1E6}", "\u{1F1EC}\u{1F1E7}", "\u{1F1EC}\u{1F1E9}", "\u{1F1EC}\u{1F1EA}", "\u{1F1EC}\u{1F1EB}", "\u{1F1EC}\u{1F1EC}", "\u{1F1EC}\u{1F1ED}", "\u{1F1EC}\u{1F1EE}", "\u{1F1EC}\u{1F1F1}", "\u{1F1EC}\u{1F1F2}", "\u{1F1EC}\u{1F1F3}", "\u{1F1EC}\u{1F1F5}", "\u{1F1EC}\u{1F1F6}", "\u{1F1EC}\u{1F1F7}", "\u{1F1EC}\u{1F1F8}", "\u{1F1EC}\u{1F1F9}", "\u{1F1EC}\u{1F1FA}", "\u{1F1EC}\u{1F1FC}", "\u{1F1EC}\u{1F1FE}", "\u{1F1ED}\u{1F1F0}", "\u{1F1ED}\u{1F1F2}", "\u{1F1ED}\u{1F1F3}", "\u{1F1ED}\u{1F1F7}", "\u{1F1ED}\u{1F1F9}", "\u{1F1ED}\u{1F1FA}", "\u{1F1EE}\u{1F1E8}", "\u{1F1EE}\u{1F1E9}", "\u{1F1EE}\u{1F1EA}", "\u{1F1EE}\u{1F1F1}", "\u{1F1EE}\u{1F1F2}", "\u{1F1EE}\u{1F1F3}", "\u{1F1EE}\u{1F1F4}", "\u{1F1EE}\u{1F1F6}", "\u{1F1EE}\u{1F1F7}", "\u{1F1EE}\u{1F1F8}", "\u{1F1EE}\u{1F1F9}", "\u{1F1EF}\u{1F1EA}", "\u{1F1EF}\u{1F1F2}", "\u{1F1EF}\u{1F1F4}", "\u{1F1EF}\u{1F1F5}", "\u{1F1F0}\u{1F1EA}", "\u{1F1F0}\u{1F1EC}", "\u{1F1F0}\u{1F1ED}", "\u{1F1F0}\u{1F1EE}", "\u{1F1F0}\u{1F1F2}", "\u{1F1F0}\u{1F1F3}", "\u{1F1F0}\u{1F1F5}", "\u{1F1F0}\u{1F1F7}", "\u{1F1F0}\u{1F1FC}", "\u{1F1F0}\u{1F1FE}", "\u{1F1F0}\u{1F1FF}", "\u{1F1F1}\u{1F1E6}", "\u{1F1F1}\u{1F1E7}", "\u{1F1F1}\u{1F1E8}", "\u{1F1F1}\u{1F1EE}", "\u{1F1F1}\u{1F1F0}", "\u{1F1F1}\u{1F1F7}", "\u{1F1F1}\u{1F1F8}", "\u{1F1F1}\u{1F1F9}", "\u{1F1F1}\u{1F1FA}", "\u{1F1F1}\u{1F1FB}", "\u{1F1F1}\u{1F1FE}", "\u{1F1F2}\u{1F1E6}", "\u{1F1F2}\u{1F1E8}", "\u{1F1F2}\u{1F1E9}", "\u{1F1F2}\u{1F1EA}", "\u{1F1F2}\u{1F1EB}", "\u{1F1F2}\u{1F1EC}", "\u{1F1F2}\u{1F1ED}", "\u{1F1F2}\u{1F1F0}", "\u{1F1F2}\u{1F1F1}", "\u{1F1F2}\u{1F1F2}", "\u{1F1F2}\u{1F1F3}", "\u{1F1F2}\u{1F1F4}", "\u{1F1F2}\u{1F1F5}", "\u{1F1F2}\u{1F1F6}", "\u{1F1F2}\u{1F1F7}", "\u{1F1F2}\u{1F1F8}", "\u{1F1F2}\u{1F1F9}", "\u{1F1F2}\u{1F1FA}", "\u{1F1F2}\u{1F1FB}", "\u{1F1F2}\u{1F1FC}", "\u{1F1F2}\u{1F1FD}", "\u{1F1F2}\u{1F1FE}", "\u{1F1F2}\u{1F1FF}", "\u{1F1F3}\u{1F1E6}", "\u{1F1F3}\u{1F1E8}", "\u{1F1F3}\u{1F1EA}", "\u{1F1F3}\u{1F1EB}", "\u{1F1F3}\u{1F1EC}", "\u{1F1F3}\u{1F1EE}", "\u{1F1F3}\u{1F1F1}", "\u{1F1F3}\u{1F1F4}", "\u{1F1F3}\u{1F1F5}", "\u{1F1F3}\u{1F1F7}", "\u{1F1F3}\u{1F1FA}", "\u{1F1F3}\u{1F1FF}", "\u{1F1F4}\u{1F1F2}", "\u{1F1F5}\u{1F1E6}", "\u{1F1F5}\u{1F1EA}", "\u{1F1F5}\u{1F1EB}", "\u{1F1F5}\u{1F1EC}", "\u{1F1F5}\u{1F1ED}", "\u{1F1F5}\u{1F1F0}", "\u{1F1F5}\u{1F1F1}", "\u{1F1F5}\u{1F1F2}", "\u{1F1F5}\u{1F1F3}", "\u{1F1F5}\u{1F1F7}", "\u{1F1F5}\u{1F1F8}", "\u{1F1F5}\u{1F1F9}", "\u{1F1F5}\u{1F1FC}", "\u{1F1F5}\u{1F1FE}", "\u{1F1F6}\u{1F1E6}", "\u{1F1F7}\u{1F1EA}", "\u{1F1F7}\u{1F1F4}", "\u{1F1F7}\u{1F1F8}", "\u{1F1F7}\u{1F1FA}", "\u{1F1F7}\u{1F1FC}", "\u{1F1F8}\u{1F1E6}", "\u{1F1F8}\u{1F1E7}", "\u{1F1F8}\u{1F1E8}", "\u{1F1F8}\u{1F1E9}", "\u{1F1F8}\u{1F1EA}", "\u{1F1F8}\u{1F1EC}", "\u{1F1F8}\u{1F1ED}", "\u{1F1F8}\u{1F1EE}", "\u{1F1F8}\u{1F1EF}", "\u{1F1F8}\u{1F1F0}", "\u{1F1F8}\u{1F1F1}", "\u{1F1F8}\u{1F1F2}", "\u{1F1F8}\u{1F1F3}", "\u{1F1F8}\u{1F1F4}", "\u{1F1F8}\u{1F1F7}", "\u{1F1F8}\u{1F1F8}", "\u{1F1F8}\u{1F1F9}", "\u{1F1F8}\u{1F1FB}", "\u{1F1F8}\u{1F1FD}", "\u{1F1F8}\u{1F1FE}", "\u{1F1F8}\u{1F1FF}", "\u{1F1F9}\u{1F1E6}", "\u{1F1F9}\u{1F1E8}", "\u{1F1F9}\u{1F1E9}", "\u{1F1F9}\u{1F1EB}", "\u{1F1F9}\u{1F1EC}", "\u{1F1F9}\u{1F1ED}", "\u{1F1F9}\u{1F1EF}", "\u{1F1F9}\u{1F1F0}", "\u{1F1F9}\u{1F1F1}", "\u{1F1F9}\u{1F1F2}", "\u{1F1F9}\u{1F1F3}", "\u{1F1F9}\u{1F1F4}", "\u{1F1F9}\u{1F1F7}", "\u{1F1F9}\u{1F1F9}", "\u{1F1F9}\u{1F1FB}", "\u{1F1F9}\u{1F1FC}", "\u{1F1F9}\u{1F1FF}", "\u{1F1FA}\u{1F1E6}", "\u{1F1FA}\u{1F1EC}", "\u{1F1FA}\u{1F1F2}", "\u{1F1FA}\u{1F1F3}", "\u{1F1FA}\u{1F1F8}", "\u{1F1FA}\u{1F1FE}", "\u{1F1FA}\u{1F1FF}", "\u{1F1FB}\u{1F1E6}", "\u{1F1FB}\u{1F1E8}", "\u{1F1FB}\u{1F1EA}", "\u{1F1FB}\u{1F1EC}", "\u{1F1FB}\u{1F1EE}", "\u{1F1FB}\u{1F1F3}", "\u{1F1FB}\u{1F1FA}", "\u{1F1FC}\u{1F1EB}", "\u{1F1FC}\u{1F1F8}", "\u{1F1FD}\u{1F1F0}", "\u{1F1FE}\u{1F1EA}", "\u{1F1FE}\u{1F1F9}", "\u{1F1FF}\u{1F1E6}", "\u{1F1FF}\u{1F1F2}", "\u{1F1FF}\u{1F1FC}", "\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}", "\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}", "\u{1F3F4}\u{E0067}\u{E0062}\u{E0077}\u{E006C}\u{E0073}\u{E007F}"]];

  // src/emoji.js
  var titles = () => [
    tr("\u304A\u3059\u3059\u3081"),
    tr("\u9854\u30FB\u611F\u60C5"),
    tr("\u4EBA\u30FB\u8EAB\u4F53"),
    tr("\u52D5\u7269\u30FB\u81EA\u7136"),
    tr("\u98DF\u3079\u7269"),
    tr("\u65C5\u884C\u30FB\u5834\u6240"),
    tr("\u6D3B\u52D5"),
    tr("\u9053\u5177"),
    tr("\u8A18\u53F7"),
    tr("\u65D7")
  ];
  var popular = "\u{1F9EC} \u{1F52C} \u{1F9EA} \u{1F9EB} \u{1F42D} \u{1F400} \u{1F9E0} \u{1FAC0} \u{1F393} \u{1F4DA} \u{1F4DD} \u{1F4CA} \u{1F4BB} \u{1F4A1} \u{1F9F5} \u{1F4C5} \u{1F4B0} \u{1F3E6} \u{1F4AA} \u{1F3C3} \u{1F3E0} \u{1F46A} \u{1F3AF} \u2B50".split(
    " "
  );
  var catalog = [popular, ...catalog_default];
  var segmenter = new Intl.Segmenter(void 0, { granularity: "grapheme" });
  function validIcon(text) {
    return typeof text === "string" && text.length <= 64 && [...segmenter.segment(text)].length === 1 && new RegExp("\\p{Extended_Pictographic}|\\p{Regional_Indicator}|\\u20E3", "u").test(text);
  }
  function action(title2, fn) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = title2;
    b.onclick = fn;
    return b;
  }
  function picker(initial = "", defaultGlyph = "\u{1F4C1}") {
    const host = document.createElement("section");
    host.className = "pd-picker";
    const line = document.createElement("section");
    line.className = "pd-icon-line";
    const input = document.createElement("input");
    input.setAttribute("aria-label", tr("\u7D75\u6587\u5B57\u3092\u5165\u529B"));
    input.placeholder = tr("\u7D75\u6587\u5B57\u3092\u8CBC\u308A\u4ED8\u3051");
    input.maxLength = 64;
    input.autocomplete = "off";
    input.value = initial;
    const panel2 = document.createElement("section");
    panel2.hidden = true;
    const category = document.createElement("select");
    category.setAttribute("aria-label", tr("\u7D75\u6587\u5B57\u306E\u30AB\u30C6\u30B4\u30EA"));
    titles().forEach((label3, i) => category.add(new Option(label3, String(i))));
    const grid = document.createElement("section");
    grid.className = "pd-grid";
    function choose(value) {
      input.value = value;
      sync();
      panel2.hidden = true;
      preview.focus();
    }
    function populate() {
      grid.replaceChildren();
      for (const glyph2 of catalog[category.selectedIndex]) {
        const b = action(glyph2, () => choose(glyph2));
        b.setAttribute("aria-label", glyph2);
        grid.append(b);
      }
      grid.scrollTop = 0;
      sync();
    }
    const preview = action("", () => {
      panel2.hidden = !panel2.hidden;
      if (!panel2.hidden) populate();
      sync();
    });
    preview.title = tr("\u7D75\u6587\u5B57\u3092\u9078\u629E");
    preview.setAttribute("aria-label", preview.title);
    preview.className = "pd-preview";
    function sync() {
      const v = input.value.trim();
      preview.textContent = validIcon(v) ? v : defaultGlyph;
      preview.setAttribute("aria-expanded", String(!panel2.hidden));
      input.setCustomValidity(
        v && !validIcon(v) ? tr("\u7D75\u6587\u5B57\u30921\u3064\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002") : ""
      );
      for (const b of grid.querySelectorAll("button"))
        b.setAttribute("aria-pressed", String(b.textContent === v));
    }
    input.oninput = sync;
    category.onchange = populate;
    const reset = action(tr("\u6A19\u6E96\u306B\u623B\u3059"), () => choose(""));
    line.append(preview, input, reset);
    panel2.append(category, grid);
    const label2 = document.createElement("button");
    label2.type = "button";
    label2.className = "pd-toggle";
    label2.textContent = tr("\u7D75\u6587\u5B57\u3092\u9078\u629E \u25BE");
    label2.onclick = () => preview.click();
    host.append(label2, line, panel2);
    sync();
    return {
      host,
      value: () => input.value.trim(),
      expand: () => preview.click()
    };
  }

  // src/data.js
  var blank = () => ({
    folders: [],
    locations: {},
    parents: {},
    folded: [],
    stars: [],
    order: [],
    pins: {},
    links: {}
  });
  function project(path2) {
    const m = path2.match(/^\/g\/(g-p-[\w-]+)\/project\/?$/);
    return m ? "p:" + m[1] : "";
  }
  var chatId = (url) => url.match(/\/c\/([\w-]+)\/?(?:[?#].*)?$/)?.[1];
  function check(x) {
    for (const t of [x.orderTime, x.starsTime, x.pinsTime])
      if (t !== void 0 && (!Number.isSafeInteger(t) || t < 0)) throw Error();
    if (x.projectIds !== void 0 && (!x.projectIds || typeof x.projectIds !== "object" || Array.isArray(x.projectIds) || Object.entries(x.projectIds).some(([name, id]) => !/^n:.+$/.test(name) || id !== null && (typeof id !== "string" || !/^p:[\w-]+$/.test(id))))) throw Error("Invalid project identity");
    if (x.projectAppearance !== void 0) {
      const map = x.projectAppearance;
      if (!map || typeof map !== "object" || Array.isArray(map)) throw Error("Invalid appearance map");
      for (const [key, value] of Object.entries(map)) {
        if (!/^(p|n):.+$/.test(key) || !value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).some((k) => k !== "emoji" && k !== "color") || !value.emoji && !value.color || value.emoji !== void 0 && !validIcon(value.emoji) || value.color !== void 0 && (typeof value.color !== "string" || !/^#[0-9a-f]{6}$/i.test(value.color)))
          throw Error("Invalid project appearance");
      }
    }
    for (const map of [x.aliases, x.hidden])
      if (map !== void 0 && (!map || typeof map !== "object" || Array.isArray(map) || Object.entries(map).some(
        ([k, v]) => !/^(p|n):.+/.test(k) || typeof v !== "string"
      )))
        throw Error();
    if (x.pendingPins !== void 0 && (!Array.isArray(x.pendingPins) || x.pendingPins.some(
      (v) => typeof v !== "string" || !/^[0-9a-f]{64}$/.test(v)
    )))
      throw Error();
    x.folders ??= [];
    x.locations ??= {};
    if (!Array.isArray(x.folders) || typeof x.locations !== "object" || Array.isArray(x.locations))
      throw Error();
    const ids = /* @__PURE__ */ new Set();
    for (const f of x.folders) {
      if (!f || typeof f.id !== "string" || !/^f-[a-zA-Z0-9-]+$/.test(f.id) || ids.has(f.id) || typeof f.name !== "string" || !f.name.trim() || typeof f.parent !== "string" || typeof f.closed !== "boolean")
        throw Error();
      if (f.starred !== void 0 && typeof f.starred !== "boolean") throw Error("Invalid folder star");
      if (f.legacy !== void 0 && (typeof f.legacy !== "string" || !/^(p|n):.+/.test(f.legacy)))
        throw Error();
      if (f.emoji !== void 0 && f.emoji !== "" && !validIcon(f.emoji))
        throw Error();
      if (f.color !== void 0 && !/^#[0-9a-f]{6}$/i.test(f.color))
        throw Error();
      ids.add(f.id);
    }
    for (const f of x.folders) {
      let parent = f.parent;
      const seen = /* @__PURE__ */ new Set([f.id]);
      while (parent) {
        if (seen.has(parent) || !ids.has(parent)) throw Error();
        seen.add(parent);
        parent = x.folders.find((x2) => x2.id === parent).parent;
      }
    }
    for (const [k, v] of Object.entries(x.locations))
      if (!/^(p|n):.+/.test(k) || !ids.has(v)) throw Error();
    x.parents ??= {};
    x.folded ??= [];
    if (typeof x.parents !== "object" || Array.isArray(x.parents)) throw Error();
    for (const [key, value] of Object.entries(x.parents)) {
      if (!/^(p|n):.+/.test(key) || typeof value !== "string" || !/^(p|n):.+/.test(value))
        throw Error();
      const seen = /* @__PURE__ */ new Set();
      for (let k = key; k; k = x.parents[k]) {
        if (seen.has(k)) throw Error();
        seen.add(k);
      }
    }
    for (const list of [x.stars, x.order, x.folded])
      if (!Array.isArray(list) || list.some((k) => typeof k !== "string" || !/^(p|n):.+/.test(k)))
        throw Error();
    for (const map of [x.pins, x.links]) {
      if (!map || typeof map !== "object" || Array.isArray(map)) throw Error();
      for (const [key, arr] of Object.entries(map)) {
        if (!/^(p|n):.+/.test(key) || !Array.isArray(arr)) throw Error();
        for (const item of arr) {
          if (typeof item.name !== "string" || typeof item.url !== "string")
            throw Error();
          const u = new URL(item.url);
          if (!/^https?:$/.test(u.protocol) || u.username || u.password || map === x.pins && (u.origin !== "https://chatgpt.com" || !chatId(u.href)))
            throw Error();
        }
      }
    }
    return x;
  }
  function migrate(old) {
    const state2 = blank();
    for (const section of old)
      for (const p of section.projects) {
        const u = new URL(p.url), key = project(u.pathname);
        if (!key || u.origin !== "https://chatgpt.com") continue;
        if (p.star) state2.stars.push(key);
        state2.order.push(key);
        for (const tab of p.tabs)
          for (const { name, url } of tab.items) {
            const map = tab.id === "pins" ? state2.pins : state2.links;
            (map[key] ??= []).push({ name, url });
          }
      }
    return check(state2);
  }
  async function load() {
    const { native3, sections } = await local.get(["native3", "sections"]);
    return native3 ? check(native3) : Array.isArray(sections) ? migrate(sections) : blank();
  }

  // src/reactId.js
  var idFormat = /^g-p-[\w-]+$/;
  var holders = ["project", "gizmo", "item", "data", "node"];
  var idFields = ["id", "projectId", "gizmoId", "project_id", "gizmo_id"];
  var fiberKey = "";
  var isObject = (v) => !!v && typeof v === "object";
  var asId = (v) => typeof v === "string" && v.length < 200 && idFormat.test(v) ? v : "";
  var sameName = (v, name) => typeof v === "string" && v.replace(/\s+/g, " ").trim() === name;
  function named(v, name) {
    return ["name", "title", "label"].some((k) => sameName(v[k], name)) || isObject(v.display) && sameName(v.display.name, name) || isObject(v.gizmo) && isObject(v.gizmo.display) && sameName(v.gizmo.display.name, name);
  }
  function idOf(v) {
    for (const k of idFields) {
      const id = asId(v[k]);
      if (id) return id;
    }
    for (const k of ["gizmo", "project"]) {
      const id = isObject(v[k]) && asId(v[k].id);
      if (id) return id;
    }
    return "";
  }
  function fromProps(props, name) {
    if (!isObject(props)) return "";
    const nested = isObject(props.project) ? props.project.gizmo : void 0;
    for (const v of [props, ...holders.map((k) => props[k]), nested]) {
      if (!isObject(v) || !named(v, name)) continue;
      const id = idOf(v);
      if (id) return id;
    }
    return "";
  }
  function fiberOf(el) {
    const page = el.wrappedJSObject;
    if (!page) return;
    if (!fiberKey || !(fiberKey in page)) {
      const found = Object.keys(page).find((k) => k.startsWith("__reactFiber$"));
      if (!found) return;
      fiberKey = found;
    }
    return page[fiberKey];
  }
  function reactProjectId(el, name, shared) {
    const wanted = name.replace(/\s+/g, " ").trim();
    if (!wanted) return "";
    try {
      let fiber = fiberOf(el);
      for (let i = 0; isObject(fiber) && i < 24; i++, fiber = fiber.return) {
        const host = fiber.stateNode;
        if (i && isObject(host) && host.nodeType === 1 && shared(host)) return "";
        const id = fromProps(fiber.memoizedProps, wanted);
        if (id) return id;
      }
    } catch {
    }
    return "";
  }

  // src/discover.js
  var rootSelector = '#stage-slideover-sidebar,#sidebar,[data-testid="sidebar"],[data-testid="sidebar-container"],nav,aside,[role=navigation],[aria-label*="\u30B5\u30A4\u30C9\u30D0\u30FC"],[aria-label*="sidebar" i],[aria-label*="\u4FA7\u8FB9\u680F"],[aria-label*="\u5074\u908A\u6B04"],[aria-label*="\uC0AC\uC774\uB4DC\uBC14"]';
  var all = (root, sel) => Array.from(root.querySelectorAll(sel));
  var label = (el) => (el.innerText || el.ariaLabel || el.title || "").trim().split("\n")[0].trim();
  var projectSelector = 'a[href*="/project"],a[href*="/g/g-p-"],[data-project-id],[data-testid*="project"][role=button],button[data-testid*="project"],[aria-expanded],[role=treeitem],[role=button],button:not([aria-haspopup]),[data-sidebar-item]';
  var chatSelector = 'a[href*="/c/"],[data-conversation-id],[data-thread-id]';
  function local2(el) {
    return !el.closest(
      "pd-folder,pd-create,pd-control,pd-tabs,pd-extra,[role=menu],main article"
    );
  }
  function indexRows(list) {
    const index = /* @__PURE__ */ new Map();
    for (const r of list)
      for (let el = r.el; el; el = el.parentElement) {
        const inside = index.get(el);
        if (inside) inside.push(r);
        else index.set(el, [r]);
      }
    return index;
  }
  function groupBy(list, pick) {
    const groups = /* @__PURE__ */ new Map();
    for (const item of list) {
      const key = pick(item), group = groups.get(key);
      if (group) group.push(item);
      else groups.set(key, [item]);
    }
    return groups;
  }
  function readChat(el) {
    const url = el instanceof HTMLAnchorElement ? el.href : "https://chatgpt.com/c/" + (el.dataset.conversationId || el.dataset.threadId || "");
    let u;
    try {
      u = new URL(url, location.origin);
    } catch {
      return;
    }
    if (u.origin !== location.origin || !chatId(u.href) || !/^\/(g\/g-p-[\w-]+\/)?c\/[\w-]+\/?$/.test(u.pathname))
      return;
    return { name: label(el) || "ChatGPT", url: u.origin + u.pathname };
  }
  function landmarks(root) {
    const out = [];
    for (const el of all(
      root,
      "h1,h2,h3,h4,[role=heading],span,div,button,strong"
    )) {
      if (!local2(el) || !el.offsetWidth || el.closest("a") || el.childElementCount > 4)
        continue;
      const name = el.textContent?.trim() || el.ariaLabel?.trim() || "";
      if (!/^(项目|專案|項目|프로젝트|置顶|已置顶|釘選|已釘選|已固定|고정|고정됨|고정된 채팅|最近|最近使用|最近使用的項目|最近的项目|最近的項目|最近的聊天|最近聊天|最近使用的项目|最近的交談|聊天记录|聊天記錄|你的聊天|您的聊天|我的聊天|최근|최근 항목|최근 채팅|내 채팅|채팅 기록|プロジェクト|ピン留め|最近|最近の項目|最近のチャット|チャット履歴|あなたのチャット|Projects|Pinned|Recents?|Recent items|Recent chats|Your chats|History)$/i.test(
        name
      ))
        continue;
      if (out.some((m) => m.el.contains(el))) continue;
      out.push({
        el,
        kind: /^(项目|專案|項目|프로젝트|プロジェクト|Projects)$/i.test(name) ? "projects" : /^(置顶|已置顶|釘選|已釘選|已固定|고정|고정됨|고정된 채팅|ピン留め|Pinned)$/i.test(
          name
        ) ? "pinned" : "other"
      });
    }
    return out;
  }
  function header(el, kind) {
    if (/^(暂无聊天|还没有聊天|没有聊天|尚無聊天|沒有聊天|目前沒有聊天|尚無對話|채팅 없음|채팅이 없습니다|아직 채팅이 없습니다|チャットはありません|チャットがありません|No chats|No chats yet|No conversations yet)[。.]?$/i.test(
      label(el)
    ))
      return "";
    if (el instanceof HTMLAnchorElement) {
      if (el.origin !== location.origin) return "";
      return project(el.pathname) || (/^\/g\/g-p-[\w-]+\/?$/.test(el.pathname) ? "p:" + el.pathname.split("/")[2] : "");
    }
    if (el.matches("[data-conversation-id],[data-thread-id]") || el.closest("a,header,footer") || el.querySelector(chatSelector + ',a[href*="/project"]'))
      return "";
    const name = label(el);
    if (!name || /^(项目|專案|項目|프로젝트|置顶|已置顶|釘選|已釘選|已固定|고정|고정됨|고정된 채팅|最近|最近使用|最近使用的項目|最近的项目|最近的項目|最近的聊天|最近聊天|最近使用的项目|最近的交談|聊天记录|聊天記錄|你的聊天|您的聊天|我的聊天|최근|최근 항목|최근 채팅|내 채팅|채팅 기록|显示更多|查看更多|顯示更多|檢視更多|查看更多項目|더 보기|더보기|新项目|新建项目|创建项目|新增專案|新專案|建立專案|새 프로젝트|프로젝트 만들기|新聊天|新建聊天|新增聊天|새 채팅|聊天|채팅|搜索聊天|搜尋聊天|채팅 검색|更多|其他|기타|앱|应用|應用程式|Space|プラグイン|アプリ|GPTs?|新しいチャット|チャットを検索|もっと表示する|もっと表示|さらに表示|Show more projects|Load more projects|ピン留め|最近|最近の項目|最近のチャット|チャット履歴|あなたのチャット|Recent items|Recent chats|Your chats|History|チャット|その他|プロジェクト|新しいプロジェクト|プロジェクトを作成|Show more|Pinned|Recent[s]?|Projects|New project|More|Chats|New chat|Search chats)$/i.test(
      name
    ))
      return "";
    const pid = el.closest("[data-project-id]")?.dataset.projectId;
    if (pid && /^g-p-[\w-]+$/.test(pid)) return "p:" + pid;
    if (kind === "other" || kind === "before") return "";
    const parent = el.parentElement;
    const next = el.nextElementSibling || parent?.nextElementSibling;
    const nested = parent && !parent.matches(rootSelector) && parent.querySelector(chatSelector) && !parent.querySelector("h2,h3,[role=heading]") && parent.querySelectorAll(
      "[aria-expanded]:not([aria-haspopup]),[role=treeitem]"
    ).length <= 1;
    const grouped = next?.matches("ol,ul,[role=group]") && next.querySelector(chatSelector);
    const explicit = /project/i.test(el.dataset.testid || "") || el.matches("[role=treeitem]");
    const candidate = el.matches(
      "[aria-expanded],[role=button],button,[data-sidebar-item],[tabindex]"
    ) || !!el.querySelector("svg:not(pd-control svg)");
    if (explicit || candidate && (nested || grouped || kind === "projects" || kind === "pinned" && !!el.querySelector("svg:not(pd-control svg)")))
      return "n:" + name;
    return "";
  }
  // A collapsed sidebar can become visible through CSS alone, without a DOM mutation.
  const waitingForSidebar = new ResizeObserver((entries) => {
    if (locked) return;
    for (const { target } of entries) {
      const box = target.getBoundingClientRect();
      if (box.width >= 170 && box.height > 0) {
        waitingForSidebar.unobserve(target);
        schedule();
      }
    }
  });
  function findRows() {
    const rows2 = [];
    waitingForSidebar.disconnect();
    const roots = all(document, rootSelector).filter(
      (el) => {
        if (el.closest("main,article,[role=main]")) return false;
        const box = el.getBoundingClientRect();
        if (box.width >= 170 && box.height > 0) return true;
        waitingForSidebar.observe(el);
        return false;
      }
    );
    for (const root of roots.filter(
      (el) => !roots.some((other) => other !== el && other.contains(el))
    )) {
      const heads = [], headEls = /* @__PURE__ */ new Set();
      const insideHead = (el) => {
        for (let n = el; n; n = n.parentElement) if (headEls.has(n)) return true;
        return false;
      };
      const marks = landmarks(root);
      const sectionOf = (el) => marks.reduce(
        (acc, m, i) => m.el.compareDocumentPosition(el) & 4 && !m.el.contains(el) ? i : acc,
        -1
      );
      const candidates = new Set(all(root, projectSelector + ", [tabindex]"));
      for (const icon2 of all(root, "svg")) {
        if (!local2(icon2) || icon2.closest("a,button,[aria-haspopup=menu]"))
          continue;
        let row = icon2.parentElement;
        while (row && row !== root && row.offsetHeight <= 64) {
          if (row.offsetWidth >= 120 && label(row) && !row.querySelector(chatSelector)) {
            candidates.add(row);
            break;
          }
          row = row.parentElement;
        }
      }
      for (const el of [...candidates].sort(
        (a, b) => a.compareDocumentPosition(b) & 4 ? -1 : 1
      )) {
        if (!local2(el) || el.offsetWidth < 45 || el.offsetHeight > 72 || insideHead(el))
          continue;
        if (marks.some((m) => m.el.contains(el) || el.contains(m.el))) continue;
        const section = sectionOf(el);
        const kind = marks[section]?.kind || (marks.some((m) => m.kind !== "other") ? "before" : "unknown");
        const key2 = header(el, kind);
        if (key2) headEls.add(el), heads.push({
          el,
          key: key2,
          section,
          kind,
          nativeParent: el.parentElement,
          nameKey: "n:" + label(el),
          fallbackKey: key2.startsWith("n:") ? key2 : void 0
        });
      }
      rows2.push(...heads);
      const boundaries = all(root, "h2,h3,[role=heading],hr");
      const chats = all(root, chatSelector).filter(
        (el) => local2(el) && !el.querySelector('a[href*="/c/"]') && el.offsetWidth > 0
      );
      const headIndex = indexRows(heads);
      const headBefore = (c) => {
        let low = 0, high = heads.length;
        while (low < high) {
          const mid = low + high >> 1;
          if (heads[mid].el.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING) low = mid + 1;
          else high = mid;
        }
        return heads[low - 1];
      };
      for (const c of chats) {
        const entry = readChat(c);
        if (!entry) continue;
        const prev = headBefore(c);
        const fromUrl = new URL(entry.url).pathname.match(
          /^\/g\/(g-p-[\w-]+)\/c\//
        )?.[1];
        let key2 = "";
        if (prev && prev.section === sectionOf(c)) {
          let group = prev.el.parentElement;
          while (group && group !== root && !group.contains(c))
            group = group.parentElement;
          const isolated = group && group !== root && headIndex.get(group)?.length === 1 && !group.querySelector("h2,h3,[role=heading]");
          const ownIndent = (el) => el.hasAttribute("data-pd-depth") ? parseFloat(el.style.getPropertyValue("--pd-indent")) || 0 : 0;
          const indent2 = (el) => el.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingLeft) - ownIndent(el);
          const indented = indent2(c) - indent2(prev.el) > 9;
          const boundary = boundaries.some(
            (el) => prev.el.compareDocumentPosition(el) & 4 && el.compareDocumentPosition(c) & 4
          );
          const adjacent = group && branch(prev.el, group).nextElementSibling === branch(c, group) && branch(c, group).matches("ul,ol,[role=group]");
          if (!boundary && (isolated || adjacent || indented && !(fromUrl && prev.key.startsWith("n:"))) && (!fromUrl || prev.key.startsWith("n:") && prev.el.ariaExpanded !== "false" || prev.key === "p:" + fromUrl))
            key2 = fromUrl ? "p:" + fromUrl : prev.key;
        }
        if (key2) rows2.push({
          el: c,
          key: key2,
          entry,
          section: sectionOf(c),
          owner: prev && prev.section === sectionOf(c) ? prev : void 0
        });
      }
      const owned2 = groupBy(rows2.filter((r) => r.entry && r.owner), (r) => r.owner);
      for (const [position, h] of heads.entries()) {
        if (!h.key.startsWith("n:") || h.el.ariaExpanded === "false") continue;
        const next = heads[position + 1];
        const members = (owned2.get(h) || []).filter(
          (r) => r.entry && r.owner === h && root.contains(r.el) && r.section === h.section && h.el.compareDocumentPosition(r.el) & 4 && (!next || r.el.compareDocumentPosition(next.el) & 4)
        );
        const ids = new Set(
          members.map((r) => r.key).filter((k) => k.startsWith("p:"))
        );
        if (ids.size === 1) {
          const stable2 = [...ids][0];
          for (const member of members)
            if (member.key === h.key) member.key = stable2;
          h.key = stable2;
          h.inferred = true;
        }
      }
      identifyClosed(heads, headIndex, owned2);
    }
    const key = project(location.pathname);
    if (key && rows2.some((r) => !r.entry && r.key === key))
      for (const el of all(document, 'main a[href*="/c/"]')) {
        if (!local2(el) || el.closest("aside,nav,article,[contenteditable]"))
          continue;
        const entry = readChat(el);
        const explicit = entry && new URL(entry.url).pathname.match(/^\/g\/(g-p-[\w-]+)\/c\//)?.[1];
        if (entry && (explicit ? key === "p:" + explicit : rows2.some((r) => r.entry && r.key === key && chatId(r.entry.url) === chatId(entry.url)))) rows2.push({ el, key, entry });
      }
    return rows2;
  }
  function identifyClosed(heads, headIndex, owned2) {
    const shared = (box) => headIndex.get(box)?.length > 1;
    const place2 = (h, key) => h.section + " " + key;
    const uses = /* @__PURE__ */ new Map(), found = [];
    for (const h of heads) {
      const open = h.key.startsWith("p:") && !h.inferred;
      const id = open ? "" : reactProjectId(h.el, h.nameKey.slice(2), shared);
      const key = open ? h.key : id && "p:" + id;
      if (!key) continue;
      uses.set(place2(h, key), (uses.get(place2(h, key)) || 0) + 1);
      if (id) found.push([h, key]);
    }
    for (const [h, key] of found) {
      if (uses.get(place2(h, key)) > 1) continue;
      if (h.inferred) {
        if (h.key === key) h.inferred = false;
        continue;
      }
      for (const member of owned2.get(h) || [])
        if (member.key === h.key) member.key = key;
      h.key = key;
    }
  }
  function branch(el, root) {
    while (el.parentElement && el.parentElement !== root) el = el.parentElement;
    return el;
  }
  function common(els) {
    let p = els[0]?.parentElement;
    while (p && !els.every((el) => p.contains(el))) p = p.parentElement;
    return p;
  }
  function moreProjects(rows2) {
    const heads = rows2.filter((r) => !r.entry && r.kind === "projects" && r.el.isConnected);
    if (!heads.length) return;
    const last2 = heads[heads.length - 1].el;
    const root = last2.closest(rootSelector);
    if (!root || !heads.every((r) => root.contains(r.el))) return;
    const controls = all(root, "button,[role=button]").filter((b) => {
      if (!local2(b) || !b.offsetWidth || !b.offsetHeight || getComputedStyle(b).visibility !== "visible" || b.closest("a,form,dialog,[inert],[hidden],[aria-hidden=true],[aria-busy=true],[aria-haspopup],[aria-expanded],[data-project-id],[aria-disabled=true],:disabled,[role=group],[role=treeitem],[data-pd-row]") || !/^(show more( projects)?|load more projects|もっと表示する|もっと表示|さらに表示|显示更多|查看更多|顯示更多|檢視更多|查看更多項目|더 보기|더보기)$/i.test((b.textContent?.trim() || b.ariaLabel || "").trim()) || !(last2.compareDocumentPosition(b) & 4) || last2.contains(b)) return false;
      return true;
    });
    if (!controls.length) return;
    const marks = landmarks(root);
    const matches = controls.filter((b) => {
      const before = marks.filter((m) => m.el.compareDocumentPosition(b) & 4);
      if (before.at(-1)?.kind !== "projects" || !(before.at(-1).el.compareDocumentPosition(last2) & 4) || marks.some((m) => last2.compareDocumentPosition(m.el) & 4 && m.el.compareDocumentPosition(b) & 4)) return false;
      const list = common([last2, b]);
      if (!list || !heads.every((r) => list.contains(r.el))) return false;
      const tail = branch(last2, list);
      if (rows2.some((r) => r.entry && r.owner?.el === last2 && !tail.contains(r.el) && r.el.compareDocumentPosition(b) & 4)) return false;
      const block = branch(b, list);
      return !block.querySelector("a,[data-project-id],h2,h3,[role=heading]") && (heads.length > 1 || last2.parentElement === list || last2.parentElement?.parentElement === list && last2.parentElement.matches('section,li,[data-testid*="project"]'));
    });
    return matches.length === 1 ? matches[0] : void 0;
  }

  // src/identity.js
  function recoverLegacy(s, old, id) {
    if (!/^n:.+$/.test(old) || !/^p:[\w-]+$/.test(id) || s.projectIds?.[old] !== void 0 && s.projectIds[old] !== id) return false;
    let changed = false;
    for (const map of [s.locations, s.aliases, s.hidden]) {
      if (!map || !Object.hasOwn(map, old)) continue;
      if (!Object.hasOwn(map, id)) map[id] = map[old];
      delete map[old];
      changed = true;
    }
    if (s.projectAppearance && Object.hasOwn(s.projectAppearance, old)) {
      if (!Object.hasOwn(s.projectAppearance, id))
        s.projectAppearance[id] = s.projectAppearance[old];
      delete s.projectAppearance[old];
      changed = true;
    }
    for (const f of s.folders) {
      if (f.legacy === old) {
        f.legacy = id;
        changed = true;
      }
    }
    for (const key of ["stars", "order", "folded"]) {
      if (!s[key].includes(old)) continue;
      s[key] = [...new Set(s[key].map((k) => k === old ? id : k))];
      if (key !== "folded") {
        const stamp = key === "stars" ? "starsTime" : "orderTime";
        s[stamp] = Math.max(Date.now(), (s[stamp] || 0) + 1);
      }
      changed = true;
    }
    for (const map of [s.pins, s.links]) {
      if (!Object.hasOwn(map, old)) continue;
      const byUrl = /* @__PURE__ */ new Map();
      const rejected = [];
      for (const item of [...map[id] || [], ...map[old]]) {
        const owner = map === s.pins ? new URL(item.url).pathname.match(/^\/g\/(g-p-[\w-]+)\/c\//)?.[1] : void 0;
        if (owner && "p:" + owner !== id) {
          rejected.push(item);
          continue;
        }
        if (!byUrl.has(item.url)) byUrl.set(item.url, item);
      }
      map[id] = [...byUrl.values()];
      if (rejected.length) map[old] = rejected;
      else delete map[old];
      changed = true;
    }
    if (changed) (s.projectIds ??= {})[old] = id;
    return changed;
  }
  var continuity = /* @__PURE__ */ new WeakMap();
  var unresolved = /* @__PURE__ */ new WeakMap();
  var evidence = /* @__PURE__ */ new WeakMap();
  var sidebarHints = /* @__PURE__ */ new WeakMap();
  function rememberVisual(row) {
    const root = row.el.closest(rootSelector);
    if (!root || !row.nameKey || !row.key.startsWith("p:")) return;
    let map = sidebarHints.get(root);
    if (!map) sidebarHints.set(root, map = /* @__PURE__ */ new Map());
    map.set(row.nameKey, { id: row.key, name: row.nameKey, section: row.section, el: row.el, at: performance.now() });
  }
  var activeLayout;
  var layoutIntent;
  function noteLayoutIntent(row, visible = []) {
    if (row) {
      for (const r of visible) if (!r.entry && !r.layoutOnly && r.el.isConnected) rememberVisual(r);
    }
    const known = row && continuity.get(row.el);
    layoutIntent = row && known && row.nameKey === known.name && row.key === known.id ? { id: known.id, name: known.name, section: row.section, at: performance.now() } : void 0;
  }
  function resolveIdentities(rows2) {
    const heads = rows2.filter((r) => !r.entry);
    const groups = /* @__PURE__ */ new Map();
    for (const r of heads) {
      if (!r.nameKey) continue;
      const group = groups.get(r.nameKey) || [];
      group.push(r);
      groups.set(r.nameKey, group);
    }
    const active2 = project(location.pathname) || (location.pathname.match(/^\/g\/(g-p-[\w-]+)\/c\/[\w-]+\/?$/)?.[1] ? "p:" + location.pathname.split("/")[2] : "");
    if (!active2 || activeLayout?.id !== active2) activeLayout = void 0;
    if (layoutIntent && performance.now() - layoutIntent.at > 2500) layoutIntent = void 0;
    if (active2 && layoutIntent?.id === active2) {
      activeLayout = layoutIntent;
      layoutIntent = void 0;
    }
    // Empty projects have no child chat URLs. Resolve a single explicitly current
    // project against its own route, never by matching the display name alone.
    const route=project(location.pathname);
    if(route&&!heads.some(r=>r.key===route)){
      const active=heads.filter(r=>r.kind==='projects'&&r.el.matches('[aria-current="page"],[aria-current="true"]'));
      const r=active.length===1?active[0]:null;
      if(r&&r.key.startsWith('n:')&&groups.get(r.nameKey)?.length===1&&
         (!continuity.has(r.el)||continuity.get(r.el).id===route)){
        r.key=route;
        r.inferred=true;
      }
    }
    const observed = heads.map((r) => ({ row: r, key: r.key }));
    const observedId = new Map(observed.map((x) => [x.row, x.key]));
    for (const row of heads) {
      if (!row.inferred || !row.key.startsWith("p:")) {
        evidence.delete(row.el);
        continue;
      }
      const conflict = observed.some((x) => x.row !== row && x.key === row.key && (x.row.section === row.section || x.row.nameKey !== row.nameKey));
      const previous = evidence.get(row.el);
      if (conflict || !previous || previous.id !== row.key || previous.name !== row.nameKey) {
        evidence.set(row.el, { id: row.key, name: row.nameKey, at: performance.now() });
        row.evidencePending = !conflict;
        row.key = row.nameKey || "n:";
      } else if (performance.now() - previous.at < 250) {
        row.evidencePending = true;
        row.key = row.nameKey || "n:";
      }
    }
    const confirmed = heads.filter((r) => r.key.startsWith("p:"));
    const current = confirmed.filter((r) => r.key === active2);
    if (current.length === 1 && current[0].nameKey && groups.get(current[0].nameKey)?.length === 1)
      activeLayout = { id: active2, name: current[0].nameKey, section: current[0].section };
    const owned2 = groupBy(rows2.filter((x) => x.entry && x.owner), (x) => x.owner);
    for (const r of heads) {
      if (r.key.startsWith("p:")) {
        continuity.set(r.el, { id: r.key, name: r.nameKey || "" });
        if (groups.get(r.nameKey || "")?.length === 1) rememberVisual(r);
        continue;
      }
      const prior = continuity.get(r.el);
      const members = owned2.get(r) || [];
      const closed = r.el.ariaExpanded !== "true" && !members.length;
      const root = r.el.closest(rootSelector);
      const replacement = root && sidebarHints.get(root)?.get(r.nameKey || "");
      const candidate = observedId.get(r);
      const matchingPending = (id) => r.evidencePending && candidate === id;
      const intentional = (id) => layoutIntent?.id === id && layoutIntent.name === r.nameKey && layoutIntent.section === r.section;
      const replacementId = replacement && (closed || matchingPending(replacement.id) || intentional(replacement.id)) && replacement.section === r.section && replacement.el !== r.el && !replacement.el.isConnected && !confirmed.some((x) => x.key === replacement.id) ? replacement.id : void 0;
      const hint = prior && prior.name === r.nameKey && !confirmed.some((x) => x.key === prior.id) ? prior.id : activeLayout && activeLayout.name === r.nameKey && activeLayout.section === r.section && !confirmed.some((x) => x.key === activeLayout.id) ? activeLayout.id : replacementId;
      if (hint && groups.get(r.nameKey || "")?.length === 1) {
        r.key = hint;
        continuity.set(r.el, { id: hint, name: r.nameKey || "" });
        rememberVisual(r);
        r.layoutOnly = true;
      } else {
        continuity.delete(r.el);
        if (!unresolved.has(r.el)) unresolved.set(r.el, "u:" + crypto.randomUUID());
        r.key = unresolved.get(r.el);
        r.layoutOnly = true;
      }
    }
    const reliable = new Set(heads.filter((r) => r.key.startsWith("p:") && !r.layoutOnly));
    for (const r of rows2) {
      if (!r.entry || !r.owner || !reliable.has(r.owner)) continue;
      if (r.key.startsWith("n:")) r.key = r.owner.key;
    }
    return rows2.filter((r) => !r.entry || r.key.startsWith("p:") && (!r.owner || reliable.has(r.owner) && r.owner.key === r.key));
  }
  function hasLegacy(s, name, id) {
    if (!/^n:.+$/.test(name) || s.projectIds?.[name] !== void 0 && s.projectIds[name] !== id) return false;
    return [s.locations, s.aliases, s.hidden, s.projectAppearance, s.pins, s.links].some((m) => m && Object.hasOwn(m, name)) || [s.stars, s.order, s.folded].some((list) => list.includes(name));
  }

  // src/pinMatch.js
  async function fingerprint(item) {
    const id = chatId(item.url);
    if (!id) throw Error();
    const hash = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode("pd-pin-v1:" + id)
    );
    return Array.from(
      new Uint8Array(hash),
      (n) => n.toString(16).padStart(2, "0")
    ).join("");
  }
  async function matchPins(state2, rows2) {
    const wait = state2.pendingPins;
    if (!wait?.length) return false;
    const found = await Promise.all(
      rows2.filter((r) => {
        if (!r.entry || r.layoutOnly || !r.key.startsWith("p:")) return false;
        const explicit = new URL(r.entry.url).pathname.match(/^\/g\/(g-p-[\w-]+)\/c\//)?.[1];
        return !explicit || r.key === "p:" + explicit;
      }).map(async (r) => ({ r, id: await fingerprint(r.entry) }))
    );
    let changed = false;
    for (const { r, id } of found) {
      if (!wait.includes(id)) continue;
      wait.splice(wait.indexOf(id), 1);
      const list = state2.pins[r.key] ??= [];
      if (!list.some((e) => chatId(e.url) === chatId(r.entry.url)))
        list.push(r.entry);
      changed = true;
    }
    return changed;
  }

  // src/tools.js
  var extraOwners = /* @__PURE__ */ new WeakMap();
  var visits = {};
  var visitEpoch = 0;
  var redrawFinder;
  function resetVisits() {
    visitEpoch++;
    for (const key of Object.keys(visits)) delete visits[key];
    redrawFinder?.();
  }
  function visit(key) {
    const now = Date.now();
    if (!prefs.trackVisits || !/^p:[\w-]+$/.test(key) || now - (visits[key] || 0) < 6e4) return;
    visits[key] = now;
    void local.set({ ["visit:" + key]: now }).catch(() => {
    });
  }
  var ctx;
  var active = "";
  var path = "";
  var prefs = { compact: false, auto: false, trackVisits: false };
  var title = (r) => ctx.state.aliases?.[r.key] || label(r.el);
  function btn(name, run) {
    const b = document.createElement("button");
    b.type = "button";
    b.title = name;
    b.ariaLabel = name;
    b.textContent = name;
    b.onclick = (e) => {
      if (e.isTrusted) run();
    };
    return b;
  }
  // Request native project pages only on a user action. A name-only
  // reference can trigger discovery but never establishes an ID.
  var folderPages, lastPage;
  const deferredPages = new Set();
  function stopFolderPages() {
    clearTimeout(folderPages?.timer);
    folderPages = void 0;
    for (const el of document.querySelectorAll("pd-folder .pd-load[aria-busy]"))
      el.removeAttribute("aria-busy");
  }
  function loadFolderPages(id, retry = false) {
    if (!ctx || locked) return;
    const now = performance.now();
    if (folderPages && folderPages.state === ctx.state && folderPages.path === location.pathname) {
      folderPages.targets.add(id);
      if (retry) folderPages.retry.add(id);
      return;
    }
    stopFolderPages();
    const task = folderPages = {
      state: ctx.state, targets: new Set([id]), retry: new Set(retry ? [id] : []),
      path: location.pathname, until: now + 20000, remaining: 12, since: now
    };
    function step() {
      if (folderPages !== task) return;
      const now = performance.now();
      if (locked || document.hidden || redrawFinder || ctx?.state !== task.state ||
          state !== task.state || location.pathname !== task.path ||
          document.querySelector("dialog[open],[data-pd-dragging],[data-pd-moving-folder]"))
        return stopFolderPages();
      const heads = ctx.rows.filter(r => !r.entry && r.kind === "projects" && r.el.isConnected);
      const loaded = new Set(heads.filter(r => !r.layoutOnly).map(r => r.key));
      const names = new Set(heads.map(r => r.nameKey));
      const missing = new Set(), pending = [];
      for (const key of Object.keys(state.locations)) {
        if (loaded.has(key) || (key.startsWith("n:") && names.has(key)) || state.hidden?.[key]) continue;
        const path = pathFor(state, ctx.folder(key));
        if (!path.length || path.some(f => f.closed) ||
            !(task.targets.has("") || path.some(f => task.targets.has(f.id)))) continue;
        if (deferredPages.has(key) && !path.some(f => task.retry.has(f.id))) continue;
        pending.push(key);
        for (const f of path) missing.add(f.id);
      }
      if (!pending.length) return stopFolderPages();
      if (!task.remaining || now > task.until || now - task.since >= 4500) {
        if (task.remaining < 12) for (const key of pending) deferredPages.add(key);
        return stopFolderPages();
      }
      for (const el of document.querySelectorAll("pd-folder")) {
        const button = el.querySelector(".pd-load");
        if (missing.has(el.dataset.pdId)) button?.setAttribute("aria-busy", "true");
        else button?.removeAttribute("aria-busy");
      }
      // Reopening a folder must not re-request a page still in flight.
      const waiting = lastPage && heads.length <= lastPage.count && now - lastPage.at < 4500;
      if (!waiting && heads.length && !heads.some(r => r.evidencePending)) {
        const next = moreProjects(ctx.rows);
        if (next?.isConnected) {
          task.remaining--;
          task.since = now;
          lastPage = {count: heads.length, at: now};
          next.click();
        }
      }
      task.timer = setTimeout(step, 250);
    }
    task.timer = setTimeout(step, 100);
  }
  function fold(yes) {
    for (const f of ctx.state.folders) f.closed = yes;
    ctx.save();
    if (yes) stopFolderPages();
    else loadFolderPages("");
  }
  function reveal(key) {
    const s = ctx.state;
    let changed = !!s.hidden?.[key];
    if (s.hidden) delete s.hidden[key];
    let id = s.locations[key];
    while (id) {
      const f = s.folders.find((f2) => f2.id === id);
      if (!f) break;
      if (f.closed) {
        f.closed = false;
        changed = true;
      }
      id = f.parent;
    }
    active = key;
    if (changed) ctx.save();
  }
  function openResult(source2) {
    const original = source2.el, parent = original.parentElement, name = source2.nameKey;
    const path2 = location.href, start2 = performance.now();
    const stop2 = new AbortController();
    const abort = () => stop2.abort();
    for (const type of ["pointerdown", "keydown", "pagehide"])
      window.addEventListener(type, abort, { capture: true, signal: stop2.signal });
    window.addEventListener("blur", abort, { signal: stop2.signal });
    function failed() {
      abort();
      const toast = document.createElement("pd-undo-toast");
      toast.setAttribute("role", "status");
      toast.textContent = tr("\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3092\u958B\u3051\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u30B5\u30A4\u30C9\u30D0\u30FC\u3067\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002");
      document.body.append(toast);
      setTimeout(() => toast.remove(), 4e3);
    }
    let activated = false;
    function open() {
      if (!ctx || stop2.signal.aborted || document.hidden || location.href !== path2) {
        abort();
        return;
      }
      const matches = ctx.rows.filter((r) => !r.entry && r.section === source2.section && r.el.isConnected && r.nameKey === name && (r.el === original || !original.isConnected && parent?.isConnected && r.el.parentElement === parent));
      const row = matches.length === 1 ? matches[0] : void 0;
      if (row && !row.layoutOnly && /^p:g-p-[\w-]+$/.test(row.key)) {
        if (source2.key.startsWith("p:") && source2.key !== row.key || ctx.state.hidden?.[row.key]) return failed();
        const link = row.el instanceof HTMLAnchorElement ? row.el : null;
        if (link && (link.origin !== location.origin || project(link.pathname) !== row.key && link.pathname.replace(/\/$/, "") !== "/g/" + row.key.slice(2))) return failed();
        abort();
        visit(row.key);
        const dest = "/g/" + row.key.slice(2) + "/project";
        if (project(location.pathname) !== row.key) location.assign(dest);
        else row.el.scrollIntoView({ block: "nearest" });
        return;
      }
      if (performance.now() - start2 > 3500) return failed();
      if (row && !activated && row.el.getClientRects().length && !row.evidencePending && row.el.ariaExpanded !== "true" && !ctx.rows.some((r) => r.entry && r.owner === row)) {
        if (row.el.matches("a,[aria-haspopup],[role=menuitem]") || row.el.closest("a")) return failed();
        activated = true;
        row.el.scrollIntoView({ block: "nearest" });
        ctx.arm(row.el);
        row.el.click();
      }
      window.setTimeout(open, 70);
    }
    requestAnimationFrame(open);
  }
  function search() {
    if (!ctx || document.querySelector("dialog[open]")) return;
    const d = document.createElement("dialog");
    d.className = "pd-finder";
    d.dataset.pdTree = "";
    const input = document.createElement("input"), results = document.createElement("div");
    input.placeholder = tr("\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3092\u691C\u7D22");
    input.ariaLabel = input.placeholder;
    const close = btn(tr("\u9589\u3058\u308B"), () => d.close());
    const top = document.createElement("div");
    top.append(input, close);
    const filters = document.createElement("div");
    filters.className = "pd-filters";
    filters.setAttribute("role", "group");
    filters.ariaLabel = tr("\u691C\u7D22\u5BFE\u8C61");
    let filter = "all";
    const choices2 = [
      ["all", tr("\u3059\u3079\u3066")],
      ["stars", tr("\u30B9\u30BF\u30FC\u4ED8\u304D")],
      ["recent", tr("\u6700\u8FD1\u4F7F\u3063\u305F\u9805\u76EE")],
      ["hidden", tr("\u975E\u8868\u793A")]
    ];
    const filterButtons = choices2.map(([key, name]) => {
      const b = btn(name, () => {
        filter = key;
        draw();
      });
      b.dataset.filter = key;
      filters.append(b);
      return b;
    });
    function folderPath(state2, id) {
      const names = [], seen = /* @__PURE__ */ new Set();
      while (id && !seen.has(id)) {
        seen.add(id);
        const f = state2.folders.find((f2) => f2.id === id);
        if (!f) break;
        names.unshift(f.name);
        id = f.parent;
      }
      return names.join(" / ");
    }
    function liveRow(key) {
      const matches = ctx.rows.filter((r) => !r.entry && !r.layoutOnly && r.key === key && r.el.isConnected);
      if (!key.startsWith("p:")) return;
      return matches.find((r) => r.kind === "projects") ?? matches[0];
    }
    const selected = /* @__PURE__ */ new Map();
    const bulk = document.createElement("div"), to = document.createElement("select");
    to.ariaLabel = tr("\u4E00\u62EC\u79FB\u52D5\u5148");
    to.add(new Option(tr("\u4E00\u89A7\u306B\u623B\u3059"), ""));
    for (const folder2 of ctx.state.folders)
      to.add(new Option(folderPath(ctx.state, folder2.id), folder2.id));
    const commit = btn(tr("\u79FB\u52D5"), () => {
      if (!selected.size || to.value && !ctx.state.folders.some((f) => f.id === to.value)) return;
      if (!ctx.move([...selected.values()], to.value)) {
        selected.clear();
        updateCount();
        draw();
        hint.hidden = false;
        hint.textContent = tr("\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u304C\u66F4\u65B0\u3055\u308C\u307E\u3057\u305F\u3002\u958B\u304D\u76F4\u3057\u3066\u304F\u3060\u3055\u3044\u3002");
        return;
      }
      d.close();
    });
    function updateCount() {
      commit.disabled = !selected.size;
      commit.textContent = selected.size ? tr("{n}\u4EF6\u3092\u79FB\u52D5").replace("{n}", String(selected.size)) : tr("\u79FB\u52D5");
    }
    updateCount();
    const multiple = btn(tr("\u8907\u6570\u9078\u629E"), () => {
      bulk.hidden = !bulk.hidden;
      selected.clear();
      updateCount();
      multiple.textContent = bulk.hidden ? tr("\u8907\u6570\u9078\u629E") : tr("\u9078\u629E\u3092\u7D42\u4E86");
      draw();
    });
    top.insertBefore(multiple, close);
    bulk.className = "pd-bulk";
    bulk.hidden = true;
    bulk.append(to, commit);
    const hint = document.createElement("small");
    hint.textContent = tr("\u30AF\u30EA\u30C3\u30AF\u307E\u305F\u306FEnter\u3067\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3092\u958B\u304F");
    const load2 = btn(tr("\u3055\u3089\u306B\u8AAD\u307F\u8FBC\u3080"), () => {
      remaining = 12;
      waiting = false;
      page();
    });
    load2.hidden = true;
    filters.append(load2);
    let remaining = 12, waiting = false, count = 0, since = 0;
    function page() {
      if (!d.open || document.hidden) return;
      const size = ctx.rows.filter((r) => !r.entry && r.kind === "projects").length;
      if (waiting && size <= count && performance.now() - since < 4500) return;
      if (waiting && size <= count) remaining = 0;
      waiting = false;
      const next = moreProjects(ctx.rows);
      load2.hidden = !next;
      load2.disabled = false;
      if (next && remaining > 0) {
        remaining--;
        count = size;
        waiting = true;
        since = performance.now();
        load2.disabled = true;
        next.click();
      }
      const text = waiting ? tr("\u8AAD\u307F\u8FBC\u307F\u4E2D\u2026") : tr("\u3055\u3089\u306B\u8AAD\u307F\u8FBC\u3080");
      if (load2.textContent !== text) load2.textContent = load2.title = load2.ariaLabel = text;
    }
    d.append(top, filters, bulk, hint, results);
    d.onclose = () => {
      if (redrawFinder === draw) redrawFinder = void 0;
      d.remove();
    };
    const norm = (v) => v.normalize("NFKC").toLowerCase();
    let index = 0, buttons = [], actions = [];
    function select(i) {
      if (!buttons.length) return;
      index = (i + buttons.length) % buttons.length;
      buttons.forEach((b, n) => b.toggleAttribute("data-current", index === n));
      buttons[index].scrollIntoView({ block: "nearest" });
    }
    function draw() {
      if (!d.open) return;
      if (!prefs.trackVisits && filter === "recent") filter = "all";
      filterButtons.forEach((b, i) => {
        b.hidden = choices2[i][0] === "recent" && !prefs.trackVisits;
        b.setAttribute("aria-pressed", String(choices2[i][0] === filter));
      });
      hint.hidden = !bulk.hidden || filter === "hidden";
      multiple.disabled = filter === "hidden";
      if (filter === "hidden" && !bulk.hidden) {
        bulk.hidden = true;
        selected.clear();
        updateCount();
        multiple.textContent = tr("\u8907\u6570\u9078\u629E");
      }
      results.replaceChildren();
      buttons = [];
      actions = [];
      const s = ctx.state;
      const terms = norm(input.value).trim().split(/\s+/);
      const candidates = /* @__PURE__ */ new Map();
      for (const r of ctx.rows) {
        if (r.entry || !r.el.isConnected) continue;
        if (r.layoutOnly) {
          if (filter !== "all" || r.kind !== "projects" || liveRow(r.key)) continue;
        } else if (liveRow(r.key) !== r) continue;
        const original = r.nameKey?.slice(2) || label(r.el);
        if (!original) continue;
        candidates.set(r.key, { name: r.layoutOnly ? original : title(r), original, source: r });
      }
      const ordered = [...candidates];
      if (filter === "recent") ordered.sort(([a], [b]) => (visits[b] || 0) - (visits[a] || 0));
      for (const [key, { name, original, source: source2 }] of ordered) {
        const hidden = !!s.hidden?.[key];
        if (filter === "hidden" ? !hidden : hidden) continue;
        if (filter === "stars" && !s.stars.includes(key)) continue;
        if (filter === "recent" && (!prefs.trackVisits || !visits[key])) continue;
        const folder2 = folderPath(s, ctx.folder(key));
        if (!terms.every((t) => norm(name + " " + original + " " + folder2).includes(t))) continue;
        const action2 = () => {
          if (!d.open) return;
          const current = ctx.state;
          if (hidden !== !!current.hidden?.[key]) {
            draw();
            return;
          }
          if (!bulk.hidden) {
            if (!source2.el.isConnected || hidden) return;
            if (selected.has(key)) selected.delete(key);
            else selected.set(key, source2);
            b.setAttribute("aria-pressed", String(selected.has(key)));
            updateCount();
            return;
          }
          if (hidden) {
            if (key.startsWith("n:") && (current.projectIds?.[key] === null || ctx.rows.filter((r) => !r.entry && r.key === key).length > 1)) return;
            reveal(key);
            d.close();
            return;
          }
          if (!source2.el.isConnected || !ctx.rows.some((r) => r.el === source2.el && r.nameKey === source2.nameKey && !r.entry)) {
            draw();
            return;
          }
          d.close();
          reveal(key);
          openResult(source2);
        };
        const b = btn(name, action2);
        b.dataset.pdSelected = tr("\u2713 \u9078\u629E\u4E2D");
        if (!bulk.hidden) b.setAttribute("aria-pressed", String(selected.has(key)));
        const days = Math.max(0, Math.floor((Date.now() - visits[key]) / 864e5));
        const age = !source2.layoutOnly && prefs.trackVisits && visits[key] ? days > 0 ? tr("{n}\u65E5\u524D\u306B\u8868\u793A").replace("{n}", String(days)) : tr("\u672C\u65E5\u8868\u793A") : "";
        const note = document.createElement("small");
        note.textContent = [hidden ? tr("\u518D\u8868\u793A") : "", folder2, original !== name ? original : "", age].filter(Boolean).join(tr(" \u30FB "));
        b.append(note);
        actions.push(action2);
        buttons.push(b);
        results.append(b);
      }
      if (!buttons.length) results.textContent = filter === "all" && bulk.hidden ? tr("\u8AAD\u307F\u8FBC\u307F\u6E08\u307F\u306E\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u306B\u4E00\u81F4\u3059\u308B\u3082\u306E\u304C\u3042\u308A\u307E\u305B\u3093\u3002\u30B5\u30A4\u30C9\u30D0\u30FC\u306E\u300C\u3082\u3063\u3068\u8868\u793A\u3059\u308B\u300D\u3082\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002") : tr("\u8A72\u5F53\u3059\u308B\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u304C\u3042\u308A\u307E\u305B\u3093");
      select(0);
    }
    input.oninput = (e) => {
      if (e.isTrusted) draw();
    };
    input.onkeydown = (e) => {
      if (!e.isTrusted || e.isComposing) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        select(index + (e.key === "ArrowDown" ? 1 : -1));
      }
      if (e.key === "Enter") {
        e.preventDefault();
        actions[index]?.();
      }
    };
    document.body.append(d);
    d.showModal();
    redrawFinder = draw;
    const signature = () => JSON.stringify(ctx.rows.filter((r) => !r.entry).map((r) => [r.key, r.nameKey, r.layoutOnly]));
    let previous = signature();
    const refresh = window.setInterval(() => {
      if (!d.open) {
        clearInterval(refresh);
        return;
      }
      page();
      const next = signature();
      if (next !== previous) {
        previous = next;
        draw();
      }
    }, 300);
    draw();
    input.focus();
    if (!prefs.trackVisits) return;
    const epoch = visitEpoch;
    const keys = ctx.rows.filter((r) => !r.entry && !r.layoutOnly && /^p:[\w-]+$/.test(r.key)).map((r) => "visit:" + r.key);
    local.get(keys).then((values) => {
      if (epoch !== visitEpoch || !prefs.trackVisits) return;
      for (const k of keys)
        if (typeof values[k] === "number") visits[k.slice(6)] = Math.max(visits[k.slice(6)] || 0, values[k]);
      if (d.open) draw();
    }).catch(() => {
    });
  }
  function resetView() {
    for (const el of all(document, "[data-pd-alias]")) delete el.dataset.pdAlias;
    for (const el of all(document, "[data-pd-small]")) delete el.dataset.pdSmall;
  }
  function view(rows2, state2, save2, move3, arm, folder2) {
    ctx = { rows: rows2, state: state2, save: save2, move: move3, arm, folder: folder2 };
    for (const el of all(document, "pd-folder,pd-create")) el.toggleAttribute("data-pd-small", prefs.compact);
    const create = document.querySelector("pd-create");
    if (create) {
      if (!create.querySelector(".pd-tools")) {
        const tools = document.createElement("div");
        tools.className = "pd-tools";
        const find = btn(tr("\u691C\u7D22\uFF08Alt+Shift+K\uFF09"), search);
        find.textContent = tr("\u691C\u7D22");
        const collapse = btn(
          tr("\u4E00\u62EC\u958B\u9589"),
          () => fold(ctx.state.folders.some((f) => !f.closed))
        );
        collapse.className = "pd-collapse";
        const parallel = btn("並列表示", () => openBoard());
        parallel.textContent = "並列表示";
        parallel.className = "pd-parallel";
        tools.append(find, parallel, collapse);
        create.append(tools);
      }
      const toggle2 = create.querySelector(".pd-collapse");
      const caption = state2.folders.some((f) => !f.closed) ? tr("\u5168\u3066\u9589\u3058\u308B") : tr("\u5168\u3066\u958B\u304F");
      if (toggle2.textContent !== caption) toggle2.textContent = caption;
      toggle2.hidden = !state2.folders.length;
    }
    if (path !== location.pathname || !active) {
      path = location.pathname;
      active = project(path) || rows2.find(
        (r) => r.entry && chatId(r.entry.url) === chatId(path) && !!chatId(path)
      )?.key || "";
      visit(active);
    }
    for (const r of rows2) {
      if (r.el.closest("main")) continue;
      if (prefs.compact) r.el.dataset.pdSmall = "";
      if (r.layoutOnly) continue;
      if (r.entry) {
        if (state2.hidden?.[r.key] || prefs.auto && active && active !== r.key) r.el.dataset.pdFolded = "";
        continue;
      }
      if (state2.hidden?.[r.key]) {
        r.el.dataset.pdFolded = "";
        continue;
      }
      const alias = state2.aliases?.[r.key];
      if (alias) {
        const target = all(r.el, ".truncate,[dir=auto],span,div").find(
          (el) => !el.closest("pd-control") && el.textContent?.trim() === label(r.el) && !el.querySelector("button,svg")
        );
        (target || r.el).dataset.pdAlias = alias;
      }
    }
    for (const extra of all(document, "pd-extra")) {
      if (prefs.compact) extra.dataset.pdSmall = "";
      if (prefs.auto && active && extraOwners.get(extra) !== active)
        extra.dataset.pdFolded = "";
    }
  }
  function shortcuts(refresh, undo2) {
    document.addEventListener(
      "click",
      (e) => {
        if (!e.isTrusted || !ctx || !(e.target instanceof Element) || e.target.closest("pd-control,[aria-haspopup],pd-folder,pd-create"))
          return;
        const row = ctx.rows.find((r) => r.el.contains(e.target));
        if (row && !row.layoutOnly) {
          active = row.key;
          visit(row.key);
          if (prefs.auto) refresh();
        }
      },
      true
    );
    document.addEventListener(
      "keydown",
      (e) => {
        if (!e.isTrusted || e.isComposing || e.defaultPrevented || document.querySelector("dialog[open]"))
          return;
        if (e.altKey && e.shiftKey && e.code === "KeyK") {
          e.preventDefault();
          search();
          return;
        }
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.code === "KeyZ" && e.target instanceof Element && !e.target.closest("textarea,input,select,[contenteditable]") && (e.target.closest("pd-create,pd-folder,[data-pd-row]") || document.querySelector(
          "pd-create:hover,pd-folder:hover,[data-pd-row]:hover"
        )) && undo2())
          e.preventDefault();
      },
      true
    );
  }
  function clearView() {
    resetVisits();
    stopFolderPages();
    lastPage = void 0;
    deferredPages.clear();
    ctx = redrawFinder = void 0;
    active = path = "";
  }

  // src/diagnose.js
  var diag = {
    renders: 0,
    started: Date.now(),
    errors: 0,
    drag: { start: 0, folder: 0, project: 0, miss: 0 },
    samples: []
  };
  var widths = /* @__PURE__ */ new WeakMap();
  function sample() {
    let widthDelta = 0;
    const axes = [];
    for (const control2 of document.querySelectorAll("pd-control")) {
      const el = control2.parentElement;
      if (el.closest("main")) continue;
      const r = control2.getBoundingClientRect();
      if (!r.width || r.bottom < 0 || r.top > innerHeight) continue;
      const title2 = el.querySelector(":scope > .truncate,:scope > span,:scope > div") || el;
      const width = title2.getBoundingClientRect().width;
      widthDelta = Math.max(
        widthDelta,
        Math.abs(width - (widths.get(title2) ?? width))
      );
      widths.set(title2, width);
      axes.push(r.right);
    }
    diag.samples.push({
      at: Date.now(),
      rows: axes.length,
      widthDelta,
      axisSpread: axes.length ? Math.max(...axes) - Math.min(...axes) : 0
    });
    if (diag.samples.length > 60) diag.samples.shift();
  }
  var timer = 0;
  function diagnostics() {
    if (!timer) {
      timer = window.setInterval(() => {
        if (!document.hidden) sample();
      }, 500);
      window.setTimeout(() => {
        clearInterval(timer);
        timer = 0;
      }, 3e4);
    }
    sample();
    return diag;
  }
  window.addEventListener("error", (e) => {
    if (e.filename?.startsWith(browser.runtime.getURL("")))
      diag.errors++;
  });

  // src/projectDrag.js
  function listenForProjects(rows2, boundary, commit) {
    let session, marker, raf = 0, blockClick = false;
    const preview = document.createElement("pd-preview");
    preview.setAttribute("aria-hidden", "true");
    function identify(x, y) {
      if (!session) return;
      const stack = document.elementsFromPoint(x, y);
      if (stack[0]?.closest("dialog,[role=menu]")) return;
      const target = stack.find(
        (el) => el.matches("pd-folder,pd-create,[data-pd-row]")
      );
      if (target instanceof HTMLElement) {
        if (target.matches("pd-folder") && target.dataset.pdId)
          return { el: target, folder: target.dataset.pdId };
        if (target.matches("pd-create")) return { el: target, folder: "" };
      }
      const source2 = session.source;
      const candidates = rows2().filter(
        (r) => !r.entry && r.section === source2.section && r.el !== source2.el && r.key !== source2.key && r.el.querySelector("[data-pd-move]:not([hidden])")
      );
      let row = target && candidates.find((r) => r.el.contains(target));
      if (!row && (!target || source2.el.contains(target))) {
        const root = source2.el.closest(rootSelector);
        if (root && stack.includes(root)) {
          row = candidates.find((r) => {
            const b = r.el.getBoundingClientRect();
            return root.contains(r.el) && b.height > 0 && y >= b.top - 6 && y <= b.bottom + 6;
          });
        }
      }
      if (row && row.key !== session.source.key) {
        const bound = source2.layoutOnly || row.layoutOnly ? void 0 : boundary(session.source.key, row);
        if (bound) return { el: bound.row.el, ...bound };
        const box = row.el.getBoundingClientRect();
        const ratio = (y - box.top) / box.height;
        const after = ratio > 0.6 || ratio >= 0.4 && (session.source.el.isConnected ? session.source.el.getBoundingClientRect().top : session.startY - 17) < box.top;
        return { el: row.el, row, after };
      }
    }
    function highlight(dest) {
      if (marker && marker !== dest?.el) delete marker.dataset.pdTarget;
      marker = dest?.el;
      if (dest)
        dest.el.dataset.pdTarget = dest.row ? dest.after ? "after" : "before" : "folder";
    }
    function scroll() {
      const s = session;
      if (!s?.active) return;
      let node = document.elementFromPoint(s.x, s.y)?.closest("pd-folder,pd-create,[data-pd-row],nav,aside") || null;
      while (node && node !== document.body) {
        if (node.scrollHeight > node.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(node).overflowY)) {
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
      session = void 0;
      highlight();
      preview.remove();
      cancelAnimationFrame(raf);
      if (document.body) delete document.body.dataset.pdDragging;
    }
    window.addEventListener(
      "pointerdown",
      (e) => {
        if (session) end();
        blockClick = false;
        if (!e.isTrusted || !e.isPrimary || e.button !== 0 || e.pointerType === "touch" || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !(e.target instanceof Element))
          return;
        const target = e.target;
        const handle = target.closest("[data-pd-move]");
        if (!handle && !document.querySelector("pd-folder")) return;
        if (!handle && target.closest(
          "pd-control,pd-folder,pd-create,dialog,[role=menu],input,select,textarea,[contenteditable=true]"
        ))
          return;
        const root = target.closest(rootSelector);
        const stack = document.elementsFromPoint(e.clientX, e.clientY);
        const source2 = rows2().find(
          (r) => !r.entry && (r.el.querySelector("[data-pd-move]:not([hidden])") || r.layoutOnly && (r.kind === "projects" || r.kind === "pinned" || r.kind === "unknown" && r.el.matches("[aria-expanded],[role=treeitem],[data-testid*=project]")) && r.el.ariaExpanded !== "true") && (r.el.contains(target) || root && root.contains(r.el) && stack.includes(r.el) && r.el.parentElement?.contains(target))
        );
        if (!source2) return;
        const other = target.closest(
          'button,[role="button"],[aria-haspopup="menu"]'
        );
        if (!handle && other && other !== source2.el && !other.contains(source2.el)) {
          if (other.matches("[aria-haspopup]") || other.getBoundingClientRect().width < 60 && !other.textContent?.trim())
            return;
        }
        session = {
          source: source2,
          activation: target instanceof HTMLElement && source2.el.contains(target) ? target : source2.el,
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          startX: e.clientX,
          startY: e.clientY,
          active: false
        };
        if (handle || !source2.layoutOnly && source2.el.closest('[draggable="true"]'))
          e.stopImmediatePropagation();
      },
      true
    );
    window.addEventListener(
      "mousedown",
      (e) => {
        if (session?.active && e.button === 0) {
          e.stopImmediatePropagation();
          e.preventDefault();
        }
      },
      true
    );
    window.addEventListener(
      "dragstart",
      (e) => {
        if (session) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true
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
          if (document.body.hasPointerCapture?.(e.pointerId) === false && e.isTrusted) {
            try {
              document.body.setPointerCapture(e.pointerId);
            } catch {
            }
          }
          raf = requestAnimationFrame(scroll);
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        preview.style.left = Math.max(0, Math.min(s.x + 14, innerWidth - preview.offsetWidth - 4)) + "px";
        preview.style.top = Math.max(
          0,
          Math.min(s.y + 16, innerHeight - preview.offsetHeight - 4)
        ) + "px";
        highlight(identify(s.x, s.y));
      },
      true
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
        const dest = identify(e.clientX, e.clientY), activation = session.activation;
        let source2 = session.source;
        let same = rows2().some((r) => r.el === source2.el && r.nameKey === source2.nameKey && (r.key === source2.key || source2.layoutOnly && !r.layoutOnly && source2.key.startsWith("u:")));
        if (same && source2.layoutOnly && source2.key.startsWith("u:")) {
          const resolved=rows2().find(r=>!r.entry&&r.el===source2.el&&r.nameKey===source2.nameKey&&r.section===source2.section&&!r.layoutOnly);
          if(resolved)source2=resolved;
        }
        if (!same && !source2.el.isConnected) {
          const again = rows2().filter((r) => !r.entry && r.section === source2.section && r.nameKey === source2.nameKey);
          if (again.length === 1 && again[0].key === source2.key && again[0].el.isConnected) {
            source2 = again[0];
            same = true;
          }
        }
        end();
        if (dest && same) {
          diag.drag[dest.row ? "project" : "folder"]++;
          commit(source2, dest, activation);
        } else diag.drag.miss++;
      },
      true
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
      true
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
      true
    );
    window.addEventListener("pointercancel", end, true);
    window.addEventListener("blur", end);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) end();
    });
  }

  // src/color.js
  var swatches = [
    ["\u6A19\u6E96\u306E\u8272", ""],
    ["\u30EC\u30C3\u30C9", "#ed5b52"],
    ["\u30AA\u30EC\u30F3\u30B8", "#ed9135"],
    ["\u30A4\u30A8\u30ED\u30FC", "#ebc13b"],
    ["\u30B0\u30EA\u30FC\u30F3", "#28ac78"],
    ["\u30D6\u30EB\u30FC", "#398be9"],
    ["\u30D1\u30FC\u30D7\u30EB", "#9c76ea"],
    ["\u30D4\u30F3\u30AF", "#e96398"]
  ];
  function colors(initial = "", name = "\u30D5\u30A9\u30EB\u30C0\u30FC\u306E\u8272") {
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
    input.ariaLabel = tr("\u8272\u3092\u9078\u629E");
    const hex = initial.toLowerCase();
    input.value = /^#[0-9a-f]{6}$/.test(hex) ? hex : "#398be9";
    let selected = swatches.some(([, value]) => value === hex) ? hex : "custom";
    if (!/^#[0-9a-f]{6}$/.test(hex)) selected = "";
    const options = [...swatches, ["\u4EFB\u610F\u306E\u8272", "custom"]];
    const buttons = options.map(([title2, value]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pd-swatch";
      b.dataset.pdColor = value || "default";
      b.title = b.ariaLabel = tr(title2);
      if (value && value !== "custom") b.style.setProperty("--pd-swatch", value);
      if (value === "custom") b.textContent = "\uFF0B";
      b.onclick = (e) => {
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
      buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(options[i][1] === selected)));
      input.hidden = selected !== "custom";
    }
    update();
    host.append(caption, group, input);
    return { host, value: () => selected === "custom" ? input.value : selected };
  }

  // src/reorder.js
  var source = "";
  var shiftPressed = false;
  document.addEventListener("keydown", (e) => {
    if (e.isTrusted && e.key === "Shift") shiftPressed = true;
  }, true);
  document.addEventListener("keyup", (e) => {
    if (e.isTrusted && e.key === "Shift") shiftPressed = false;
  }, true);
  window.addEventListener("blur", () => {
    shiftPressed = false;
  });
  function markNone() {
    for (const el of document.querySelectorAll("[data-pd-drop]"))
      el.removeAttribute("data-pd-drop");
  }
  function finish() {
    source = "";
    markNone();
    document.body.removeAttribute("data-pd-moving-folder");
  }
  function move(s, from, target, where, save2) {
    const item = s.folders.find((f) => f.id === from);
    if (!item || target?.id === from) return;
    const parent = target ? where === "inside" ? target.id : target.parent : "";
    let ancestor = parent;
    while (ancestor) {
      if (ancestor === item.id) return;
      ancestor = s.folders.find((f) => f.id === ancestor)?.parent || "";
    }
    if (s.folders.some(
      (f) => f !== item && f.parent === parent && f.name === item.name
    )) {
      alert(
        tr("\u79FB\u52D5\u5148\u306B\u540C\u540D\u306E\u30D5\u30A9\u30EB\u30C0\u30FC\u304C\u3042\u308A\u307E\u3059\u3002\u5148\u306B\u540D\u524D\u3092\u5909\u66F4\u3057\u3066\u304F\u3060\u3055\u3044\u3002")
      );
      return;
    }
    if (target && where !== "inside" && parent === item.parent && !!target.starred !== !!item.starred) return;
    const rest = s.folders.filter((f) => f !== item);
    const index = target && where !== "inside" ? rest.indexOf(target) + Number(where === "after") : rest.length;
    item.parent = parent;
    if (target && where === "inside") target.closed = false;
    rest.splice(index, 0, item);
    s.folders = rest;
    save2();
  }
  function bindReorder(el, f, s, save2) {
    const handle = el.querySelector(".pd-open");
    if (handle && f) {
      handle.draggable = true;
      handle.title = f.name + tr("\uFF08\u30C9\u30E9\u30C3\u30B0\u3067\u4E26\u3079\u66FF\u3048\u3001Shift\u3092\u62BC\u3057\u306A\u304C\u3089\u30C9\u30ED\u30C3\u30D7\u3067\u4E2D\u306B\u79FB\u52D5\uFF09");
      handle.ondragstart = (e) => {
        if (!e.isTrusted) return;
        source = f.id;
        e.stopPropagation();
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = "move";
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
        const down = e.key === "ArrowDown", dest = siblings[siblings.indexOf(f) + (down ? 1 : -1)];
        if (dest) move(s, f.id, dest, down ? "after" : "before", save2);
      };
    }
    function spot(e) {
      if (!f) return "root";
      if (e.shiftKey || shiftPressed) return "inside";
      const box = el.getBoundingClientRect();
      const ratio = (e.clientY - box.top) / box.height;
      if (ratio < 0.4) return "before";
      if (ratio > 0.6) return "after";
      const previous = Array.from(
        document.querySelectorAll("pd-folder")
      ).find((n) => n.dataset.pdId === source);
      return previous && previous.getBoundingClientRect().top < box.top ? "after" : "before";
    }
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
      const id = source, where = f && (e.shiftKey || shiftPressed) ? "inside" : el.dataset.pdDrop || spot(e);
      finish();
      move(s, id, f, where, save2);
    };
  }

  // src/folders.js
  var folderSignatures = /* @__PURE__ */ new WeakMap();
  var folderIcon = "M2 6a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM2 10h20";
  function icon(d) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg"), path2 = document.createElementNS(ns, "path");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    path2.setAttribute("d", d);
    svg.append(path2);
    return svg;
  }
  function btn2(text, click, graphic) {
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
  function headerButton(text, click, graphic) {
    const b = document.createElement("div");
    b.setAttribute("role", "button");
    b.tabIndex = 0;
    b.title = text;
    b.setAttribute("aria-label", text);
    b.append(icon(graphic));
    b.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.isTrusted) click();
    };
    b.addEventListener("keydown", (e) => {
      if (e.target !== b || !["Enter", " "].includes(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.isTrusted && !e.repeat) click();
    });
    return b;
  }
  function folder(state2, id) {
    return state2.folders.find((x) => x.id === id);
  }
  function pathFor(state2, id) {
    const path2 = [];
    let f = folder(state2, id);
    while (f && !path2.includes(f)) {
      path2.unshift(f);
      f = folder(state2, f.parent);
    }
    return path2;
  }
  function newFolder(s, name, parent = "") {
    const f = {
      name: name.trim(),
      parent,
      id: "f-" + crypto.randomUUID(),
      closed: false
    };
    s.folders.push(f);
    return f;
  }
  function convertLegacy(rows2, s) {
    let changed = false;
    const cache = /* @__PURE__ */ new Map();
    function ensure(key) {
      if (cache.has(key)) return cache.get(key);
      const row = rows2.find((r) => !r.entry && r.key === key);
      if (!row || row.layoutOnly || !key.startsWith("p:")) return "";
      const name = row ? label(row.el) : key.slice(2);
      if (!name) return "";
      const parent = s.parents[key] ? ensure(s.parents[key]) : "";
      if (s.parents[key] && !parent) return "";
      const f = s.folders.find((f2) => f2.parent === parent && f2.name === name) || newFolder(s, name, parent);
      f.legacy = key;
      cache.set(key, f.id);
      return f.id;
    }
    const done = [];
    for (const [child, parent] of Object.entries(s.parents)) {
      if (!rows2.some((r) => !r.entry && !r.layoutOnly && r.key === child)) continue;
      const id = ensure(parent);
      if (!id) continue;
      s.locations[child] ??= id;
      done.push(child);
      changed = true;
    }
    for (const k of done) delete s.parents[k];
    return changed;
  }
  function assign(s, key, id) {
    if (id) s.locations[key] = id;
    else delete s.locations[key];
    delete s.parents[key];
    for (const f of pathFor(s, id)) f.closed = false;
  }
  var revealFolder = "";
  function editor(s, save2, opts) {
    const { row, edit } = opts;
    const d = document.createElement("dialog"), form = document.createElement("form");
    d.dataset.pdTree = "";
    const title2 = document.createElement("strong");
    title2.textContent = row ? tr("\u30D5\u30A9\u30EB\u30C0\u30FC\u306B\u79FB\u52D5") : edit ? tr("\u30D5\u30A9\u30EB\u30C0\u30FC\u3092\u7DE8\u96C6") : tr("\u30D5\u30A9\u30EB\u30C0\u30FC\u3092\u4F5C\u6210");
    const input = document.createElement("input");
    input.placeholder = tr("\u30D5\u30A9\u30EB\u30C0\u30FC\u540D\uFF08\u4F8B\uFF1A\u7814\u7A76\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\uFF09");
    input.maxLength = 80;
    input.value = edit?.name || "";
    const symbols = picker(edit?.emoji);
    const color = colors(edit?.color);
    const projectSymbols = picker(row ? s.projectAppearance?.[row.key]?.emoji : void 0, "\u25C7");
    const projectColor = colors(row ? s.projectAppearance?.[row.key]?.color : void 0, "\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u306E\u8272");
    const select = document.createElement("select");
    select.setAttribute("aria-label", tr("\u79FB\u52D5\u5148"));
    select.add(new Option(tr("\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u4E00\u89A7\uFF08\u30D5\u30A9\u30EB\u30C0\u30FC\u306E\u5916\uFF09"), ""));
    for (const f of s.folders) {
      const path2 = pathFor(s, f.id);
      if (edit && path2.includes(edit)) continue;
      select.add(new Option(path2.map((t) => t.name).join(" / "), f.id));
    }
    if (row) select.add(new Option(tr("\uFF0B \u65B0\u3057\u3044\u30D5\u30A9\u30EB\u30C0\u30FC\u3092\u4F5C\u6210"), "new"));
    select.value = (row ? opts.initial ?? s.locations[row.key] : edit?.parent ?? opts.parent) || "";
    const actions = document.createElement("div"), error = document.createElement("small");
    error.setAttribute("role", "alert");
    const cancel = btn2(tr("\u30AD\u30E3\u30F3\u30BB\u30EB"), () => d.close());
    const ok = document.createElement("button");
    ok.type = "submit";
    ok.textContent = row ? tr("\u79FB\u52D5") : edit ? tr("\u4FDD\u5B58") : tr("\u4F5C\u6210");
    actions.append(cancel, ok);
    form.append(title2);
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
        symbols.host.querySelector("input").disabled = input.hidden;
        if (!input.hidden) input.focus();
      };
    }
    symbols.host.hidden = input.hidden;
    color.host.hidden = input.hidden;
    form.append(select, input, symbols.host, color.host, error);
    const alias = document.createElement("input"), hide2 = document.createElement("input");
    if (row && !opts.moveOnly) {
      alias.placeholder = tr("\u8868\u793A\u540D\uFF08\u7A7A\u6B04\u3067\u5143\u306E\u540D\u524D\uFF09");
      alias.ariaLabel = tr("\u8868\u793A\u540D");
      alias.maxLength = 80;
      alias.value = s.aliases?.[row.key] || "";
      hide2.type = "checkbox";
      hide2.checked = !!s.hidden?.[row.key];
      const line = document.createElement("label");
      line.append(hide2, tr(" \u4E00\u89A7\u304B\u3089\u975E\u8868\u793A\uFF08\u691C\u7D22\u304B\u3089\u623B\u305B\u307E\u3059\uFF09"));
      if (opts.allowRecovery && row.nameKey) {
        const recover = btn2(tr("\u65E7\u7248\u306E\u8A2D\u5B9A\u3092\u5F15\u304D\u7D99\u3050"), () => {
          if (!opts.stillCurrent?.()) return;
          if (!confirm(tr("\u540C\u540D\u306E\u65E7\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u304C\u3053\u306E\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3068\u540C\u3058\u3082\u306E\u3067\u3042\u308B\u3053\u3068\u3092\u78BA\u8A8D\u3057\u307E\u3057\u305F\u304B\uFF1F\u65E7\u7248\u306E\u8A2D\u5B9A\u3092\u5F15\u304D\u7D99\u304E\u307E\u3059\u3002"))) return;
          if (recoverLegacy(s, row.nameKey, row.key)) save2();
          d.close();
        });
        form.append(recover);
      }
      const appearance = document.createElement("fieldset");
      appearance.className = "pd-appearance-fields";
      const legend = document.createElement("legend");
      legend.textContent = tr("\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u306E\u30A2\u30A4\u30B3\u30F3\u3068\u8272");
      const hint = document.createElement("small");
      hint.textContent = tr("\u7D75\u6587\u5B57\u3092\u8A2D\u5B9A\u3057\u305F\u5834\u5408\u3001\u8272\u306F\u30A2\u30A4\u30B3\u30F3\u306E\u80CC\u666F\u306B\u53CD\u6620\u3055\u308C\u307E\u3059\u3002");
      appearance.append(legend, projectSymbols.host, projectColor.host, hint);
      appearance.disabled = opts.allowAppearance === false;
      appearance.hidden = opts.allowAppearance === false;
      form.append(alias, appearance, line);
      ok.textContent = tr("\u4FDD\u5B58");
      title2.textContent = tr("\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u306E\u6574\u7406");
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
      line.append(priority, tr(" \u30B9\u30BF\u30FC\u4ED8\u304D\u30D5\u30A9\u30EB\u30C0\u30FC\u3068\u3057\u3066\u512A\u5148\u8868\u793A"));
      form.append(line);
    }
    const reveal2 = document.createElement("input");
    if (edit?.legacy) {
      const line = document.createElement("label");
      reveal2.type = "checkbox";
      reveal2.checked = !!edit.showLegacy;
      line.append(reveal2, tr(" \u65E7\u7248\u306E\u7A7A\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3082\u4E00\u89A7\u306B\u8868\u793A"));
      form.append(line);
    }
    if (edit) {
      const remove = btn2(tr("\u30D5\u30A9\u30EB\u30C0\u30FC\u3092\u524A\u9664"), () => {
        if (opts.stillCurrent && !opts.stillCurrent()) {
          error.textContent = tr("\u8A2D\u5B9A\u304C\u66F4\u65B0\u3055\u308C\u307E\u3057\u305F\u3002\u958B\u304D\u76F4\u3057\u3066\u304F\u3060\u3055\u3044\u3002");
          return;
        }
        if (!confirm(
          tr(
            "\u3053\u306E\u30D5\u30A9\u30EB\u30C0\u30FC\u3092\u524A\u9664\u3057\u3001\u4E2D\u8EAB\u30921\u3064\u4E0A\u306E\u968E\u5C64\u306B\u623B\u3057\u307E\u3059\u3002\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3068\u30C1\u30E3\u30C3\u30C8\u306F\u6B8B\u308A\u307E\u3059\u3002"
          )
        ))
          return;
        for (const f of s.folders)
          if (f.parent === edit.id) f.parent = edit.parent;
        for (const [key, id] of Object.entries(s.locations))
          if (id === edit.id) assign(s, key, edit.parent);
        s.folders = s.folders.filter((f) => f !== edit);
        save2();
        d.close();
      });
      remove.className = "pd-delete";
      form.append(remove);
    }
    form.append(actions);
    let submitGesture = false;
    const permit = (e) => {
      if (!e.isTrusted || e instanceof KeyboardEvent && (e.key !== "Enter" || e.isComposing)) return;
      submitGesture = true;
      setTimeout(() => {
        submitGesture = false;
      }, 0);
    };
    ok.addEventListener("click", permit, true);
    form.addEventListener("keydown", permit, true);
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!e.isTrusted || !submitGesture) return;
      submitGesture = false;
      if (opts.stillCurrent && !opts.stillCurrent()) {
        error.textContent = row ? tr("\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u304C\u66F4\u65B0\u3055\u308C\u307E\u3057\u305F\u3002\u958B\u304D\u76F4\u3057\u3066\u304F\u3060\u3055\u3044\u3002") : tr("\u8A2D\u5B9A\u304C\u66F4\u65B0\u3055\u308C\u307E\u3057\u305F\u3002\u958B\u304D\u76F4\u3057\u3066\u304F\u3060\u3055\u3044\u3002");
        return;
      }
      const name = input.value.trim(), parent = select.value === "new" ? "" : select.value;
      if (!input.hidden) {
        if (!name) {
          error.textContent = tr("\u30D5\u30A9\u30EB\u30C0\u30FC\u540D\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044");
          return;
        }
        if (s.folders.some(
          (f) => f !== edit && f.parent === parent && f.name === name
        )) {
          error.textContent = tr("\u540C\u3058\u5834\u6240\u306B\u540C\u540D\u306E\u30D5\u30A9\u30EB\u30C0\u30FC\u304C\u3042\u308A\u307E\u3059");
          return;
        }
      }
      function create(parentId) {
        const created = newFolder(s, name, parentId);
        created.emoji = symbols.value();
        if (!row && priority.checked) created.starred = true;
        if (color.value()) created.color = color.value();
        revealFolder = created.id;
        return created;
      }
      if (row && opts.moveOnly) {
        const created = select.value === "new" ? create("") : void 0;
        if (opts.moveOnly(created?.id ?? parent, !!created)) d.close();
        else {
          if (created) s.folders = s.folders.filter((f) => f !== created);
          error.textContent = tr("\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u304C\u66F4\u65B0\u3055\u308C\u307E\u3057\u305F\u3002\u958B\u304D\u76F4\u3057\u3066\u304F\u3060\u3055\u3044\u3002");
        }
        return;
      }
      if (row) {
        const emoji = projectSymbols.value(), color2 = projectColor.value();
        if (emoji && !validIcon(emoji)) return;
        if (opts.allowAppearance !== false && (emoji || color2)) {
          (s.projectAppearance ??= {})[row.key] = {
            ...emoji ? { emoji } : {},
            ...color2 ? { color: color2 } : {}
          };
        } else if (opts.allowAppearance !== false && s.projectAppearance) delete s.projectAppearance[row.key];
        if (alias.value.trim()) (s.aliases ??= {})[row.key] = alias.value.trim();
        else if (s.aliases) delete s.aliases[row.key];
        if (hide2.checked) (s.hidden ??= {})[row.key] = label(row.el);
        else if (s.hidden) delete s.hidden[row.key];
        assign(s, row.key, select.value === "new" ? create("").id : parent);
      } else {
        if (edit) {
          edit.name = name;
          if (color.value()) edit.color = color.value();
          else delete edit.color;
          edit.emoji = symbols.value();
          edit.parent = parent;
          if (priority.checked) edit.starred = true;
          else delete edit.starred;
          if (edit.legacy) edit.showLegacy = reveal2.checked;
        } else create(parent);
        for (const f of pathFor(s, parent)) f.closed = false;
      }
      save2();
      d.close();
    };
    d.append(form);
    d.onclose = () => d.remove();
    document.body.append(d);
    d.showModal();
    if (input.hidden) select.focus();
    else input.focus();
  }
  function moveDialog(row, state2, save2, allowAppearance = true, stillCurrent, allowRecovery = false, moveOnly, initial) {
    editor(state2, save2, { row, allowAppearance, stillCurrent, allowRecovery, moveOnly, initial });
  }
  function resetFolders() {
    for (const el of all(document, "[data-pd-folded]")) delete el.dataset.pdFolded;
  }
  function applyMarks({ depth, flat, roots, place: place2 }) {
    for (const el of all(document, "[data-pd-depth],[data-pd-flat],[data-pd-folder-root],[data-pd-place]")) {
      if (el.hasAttribute("data-pd-depth") && !depth.has(el)) {
        delete el.dataset.pdDepth;
        el.style.removeProperty("--pd-indent");
      }
      if (el.hasAttribute("data-pd-flat") && !flat.has(el)) delete el.dataset.pdFlat;
      if (el.hasAttribute("data-pd-folder-root") && !roots.has(el)) delete el.dataset.pdFolderRoot;
      if (el.hasAttribute("data-pd-place") && !place2.has(el)) {
        delete el.dataset.pdPlace;
        el.style.removeProperty("--pd-place");
      }
    }
    const write = (el, name, value) => {
      if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value);
    };
    for (const [el, n] of depth) {
      if (el.dataset.pdDepth !== String(n)) el.dataset.pdDepth = String(n);
      write(el, "--pd-indent", Math.min(n * 14, 56) + "px");
    }
    for (const el of flat) if (!el.hasAttribute("data-pd-flat")) el.dataset.pdFlat = "";
    for (const el of roots) if (!el.hasAttribute("data-pd-folder-root")) el.dataset.pdFolderRoot = "";
    for (const [el, i] of place2) {
      if (!el.hasAttribute("data-pd-place")) el.dataset.pdPlace = "";
      write(el, "--pd-place", String(i));
    }
  }
  function slots(root, index, marks) {
    const out = [];
    function visit2(parent) {
      for (const el of Array.from(parent.children)) {
        if (el.matches("pd-create,pd-folder")) continue;
        const inside = index.get(el) || [];
        if (inside.length > 1) {
          marks.flat.add(el);
          visit2(el);
        } else out.push(el);
      }
    }
    visit2(root);
    return out;
  }
  function renderFolders(...args) {
    const marks = { depth: /* @__PURE__ */ new Map(), flat: /* @__PURE__ */ new Set(), roots: /* @__PURE__ */ new Set(), place: /* @__PURE__ */ new Map() };
    let sequence;
    try {
      sequence = drawFolders(marks, ...args);
    } finally {
      applyMarks(marks);
    }
    if (sequence && revealFolder) showCreated(sequence);
  }
  function showCreated(sequence) {
    const target = sequence.find((el) => el.dataset.pdId === revealFolder);
    if (!target) return;
    revealFolder = "";
    target.scrollIntoView({ block: "nearest", behavior: "instant" });
    target.animate(
      [
        { backgroundColor: "rgba(38,158,232,.32)" },
        { backgroundColor: "transparent" }
      ],
      { duration: 1300 }
    );
  }
  function drawFolders(marks, rows2, s, save2, rank2, stillCurrent, nativeRows2 = rows2, displayedFolder2 = (key) => s.locations[key] || "") {
    const heads = rows2.filter((r) => !r.entry);
    const first = heads.find((r) => r.kind === "projects") || heads.find((r) => r.kind !== "pinned") || heads[0];
    const ports = /* @__PURE__ */ new Map();
    function port(el) {
      const p = el.parentElement;
      if (!p || p === document.body) return null;
      if (!ports.has(p))
        ports.set(
          p,
          /auto|scroll/.test(getComputedStyle(p).overflowY) ? p : port(p)
        );
      return ports.get(p);
    }
    const boundary = first ? port(first.el) : null;
    const group = heads.filter(
      (r) => r.section === first?.section && port(r.el) === boundary
    );
    const grouped = new Set(group);
    for (const h of heads) {
      const b = h.el.querySelector("[data-pd-move]");
      if (b) b.hidden = !grouped.has(h);
    }
    let root = group.length ? common(group.map((x) => x.el)) : null;
    if (root && group.length === 1) {
      while (root.parentElement && root !== boundary && !root.matches(rootSelector) && !root.querySelector("h2,h3,[role=heading]") && root.parentElement !== document.body && root.parentElement.getBoundingClientRect().width <= root.getBoundingClientRect().width + 100)
        root = root.parentElement;
    }
    const existing = all(document, "pd-create,pd-folder");
    if (!root || !first || root === document.body) {
      existing.forEach((el) => el.remove());
      return;
    }
    const groupIndex = indexRows(group);
    const blocks = slots(root, groupIndex, marks);
    const shown = new Set(rows2);
    const nativeEntries = indexRows(nativeRows2.filter((r) => r.entry));
    const shownEntries = indexRows(rows2.filter((r) => r.entry));
    const units = /* @__PURE__ */ new Map();
    let owner;
    for (const el of blocks) {
      const h = groupIndex.get(el)?.[0];
      if (h) {
        owner = h;
        units.set(h, [el]);
        continue;
      }
      if (!owner) continue;
      const key = owner.key;
      if (nativeEntries.get(el)?.some((r) => r.owner === owner) || shownEntries.get(el)?.some((r) => r.key === key) || el.matches("pd-extra") || /^(暂无聊天|还没有聊天|没有聊天|尚無聊天|沒有聊天|目前沒有聊天|尚無對話|채팅 없음|채팅이 없습니다|아직 채팅이 없습니다|チャットはありません|No chats yet)$/i.test(
        label(el)
      ))
        units.get(owner).push(el);
      else owner = void 0;
    }
    if (!units.size) {
      existing.forEach((el) => el.remove());
      return;
    }
    for (const [h, blocks2] of units)
      if (!h.layoutOnly && s.hidden?.[h.key])
        for (const block of blocks2) block.dataset.pdFolded = "";
    const anchor = branch(first.el, root);
    const kept = /* @__PURE__ */ new Set();
    function reuse(tag, id) {
      let el = existing.find(
        (e) => e.dataset.pdId === id && e.parentElement === root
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
    if (!create.dataset.pdTop) create.dataset.pdTop = tr("\u6700\u4E0A\u4F4D\u306B\u79FB\u52D5");
    if (!create.querySelector("[data-pd-new]") || create._state !== s) {
      create._state = s;
      const add = btn2(
        tr("\u30D5\u30A9\u30EB\u30C0\u30FC\u3092\u4F5C\u6210"),
        () => editor(s, save2, { stillCurrent }),
        "M3 5h6l3 3h9v12H3zM12 11v6M9 14h6"
      );
      add.append(tr("\u30D5\u30A9\u30EB\u30C0\u30FC\u3092\u4F5C\u6210"));
      add.dataset.pdNew = "";
      create.replaceChildren(add);
    }
    if (!s.folders.length) {
      create.querySelector(".pd-out")?.remove();
      existing.forEach((x) => {
        if (!kept.has(x)) x.remove();
      });
      marks.flat.clear();
      if (create.nextElementSibling !== anchor) anchor.before(create);
      return;
    }
    if (!create.querySelector(".pd-out")) {
      const outside = btn2(
        tr("\u4E00\u89A7\u306B\u623B\u3059"),
        () => {
        },
        "M4 10l5-5 5 5M9 5v9q0 4 4 4h7"
      );
      outside.title = tr("\u3053\u3053\u306B\u30C9\u30ED\u30C3\u30D7\u3057\u3066\u30D5\u30A9\u30EB\u30C0\u30FC\u306E\u5916\u3078\u79FB\u52D5");
      outside.append(tr("\u4E00\u89A7\u306B\u623B\u3059"));
      outside.className = "pd-out";
      create.append(outside);
    }
    bindReorder(create, void 0, s, save2);
    const sequence = [create];
    const ranking = new Map(group.map((r) => [r.key, rank2(r.key)]));
    const sorted = group.slice().sort((a, b) => ranking.get(a.key) - ranking.get(b.key));
    const byFolder = groupBy(sorted, (x) => displayedFolder2(x.key));
    const byOwner = groupBy(nativeRows2.filter((r) => r.owner), (r) => r.owner);
    const byKey = groupBy(nativeRows2.filter((r) => shown.has(r)), (r) => r.key);
    const nativeSet = new Set(nativeRows2);
    const indent = (el, n) => {
      if (n) marks.depth.set(el, n);
    };
    const counts = new Map(), absent = new Map();
    const present = new Set(group.filter(r => !r.layoutOnly).map(r => r.key));
    for (const key of /* @__PURE__ */ new Set([...Object.keys(s.locations), ...group.map((r) => r.key)])) {
      const id = displayedFolder2(key);
      if (s.hidden?.[key]) continue;
      const folders = pathFor(s, id);
      const unloaded = !present.has(key) && !folders.some(f => f.closed);
      for (const f of folders) {
        counts.set(f.id, (counts.get(f.id) || 0) + 1);
        if (unloaded) absent.set(f.id, (absent.get(f.id) || 0) + 1);
      }
    }
    function descend(id, depth, hidden) {
      const siblings = s.folders.filter((f) => f.parent === id).sort((a, b) => Number(!!b.starred) - Number(!!a.starred));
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
          counts.get(f.id) || 0, !!absent.get(f.id)
        ]);
        if (folderSignatures.get(el) !== sig || el._state !== s) {
          folderSignatures.set(el, sig);
          el._state = s;
          const open = headerButton(
            f.name,
            () => {
              if (!stillCurrent() || !s.folders.includes(f)) return;
              f.closed = !f.closed;
              save2();
              if (!f.closed) loadFolderPages(f.id);
            },
            f.closed ? "M9 5l7 7-7 7" : "M5 9l7 7 7-7"
          );
          open.className = "pd-open";
          open.setAttribute("aria-expanded", String(!f.closed));
          const name = document.createElement("span");
          name.textContent = f.name;
          if (f.emoji) {
            const glyph2 = document.createElement("span");
            glyph2.className = "pd-emoji";
            glyph2.textContent = f.emoji;
            glyph2.setAttribute("aria-hidden", "true");
            open.append(glyph2);
          } else open.append(icon(folderIcon));
          const starButton = btn2(tr(f.starred ? "\u30B9\u30BF\u30FC\u3092\u5916\u3059" : "\u30B9\u30BF\u30FC\u3092\u4ED8\u3051\u308B"), () => {
            if (!stillCurrent() || !s.folders.includes(f)) return;
            if (f.starred) delete f.starred;
            else f.starred = true;
            save2();
          }, "M12 2l3 6.5 7 1-5 5 1.2 7-6.2-3.4-6.2 3.4 1.2-7-5-5 7-1z");
          starButton.className = "pd-folder-star";
          starButton.setAttribute("aria-pressed", String(!!f.starred));
          name.className = "pd-folder-name";
          open.append(name);
          const count = document.createElement("span");
          count.className = "pd-folder-count";
          count.textContent = String(counts.get(f.id) || 0);
          count.title = tr("\u767B\u9332\u6E08\u307F\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u6570\uFF08\u30B5\u30D6\u30D5\u30A9\u30EB\u30C0\u30FC\u3092\u542B\u3080\u30FB\u975E\u8868\u793A\u3092\u9664\u304F\uFF09");
          count.setAttribute("aria-label", count.title + ": " + count.textContent);
          if (!absent.has(f.id)) open.append(count);
          const parallel = btn2("並べて開く", () => {
            if (stillCurrent() && s.folders.includes(f)) openBoard({id:f.id,name:f.name});
          }, "M3 4h7v16H3zM14 4h7v16h-7z");
          parallel.className = "pd-parallel";
          el.replaceChildren(
            open,
            starButton,
            parallel,
            btn2(
              tr("\u30B5\u30D6\u30D5\u30A9\u30EB\u30C0\u30FC\u3092\u4F5C\u6210"),
              () => editor(s, save2, { parent: f.id, stillCurrent }),
              "M12 5v14M5 12h14"
            ),
            btn2(
              tr("\u30D5\u30A9\u30EB\u30C0\u30FC\u3092\u7DE8\u96C6"),
              () => editor(s, save2, { edit: f, stillCurrent }),
              "M5 12h.5M12 12h.5M19 12h.5"
            )
          );
        }
        if (absent.has(f.id)) {
          const label = tr("\u3055\u3089\u306B\u8AAD\u307F\u8FBC\u3080");
          let more = el.querySelector(".pd-load");
          if (!more) {
            more = btn(label, () => {
              if (stillCurrent() && !f.closed) loadFolderPages(f.id, true);
            });
            more.className = "pd-folder-count pd-load";
            el.querySelector(".pd-open").after(more);
          }
          const total = counts.get(f.id);
          const text = (total - absent.get(f.id)) + "/" + total;
          if (more.textContent !== text) more.textContent = text;
          more.ariaLabel = label + " " + text;
        }
        bindReorder(el, f, s, save2);
        indent(el, depth);
        if (hidden) el.dataset.pdFolded = "";
        sequence.push(el);
        descend(f.id, depth + 1, hidden || f.closed);
      }
      for (const h of byFolder.get(id) || []) {
        const block = units.get(h) || [];
        const old = !h.layoutOnly && s.folders.find((f) => f.legacy === h.key && !f.showLegacy);
        const empty = old && block.some(
          (part) => /暂无聊天|还没有聊天|没有聊天|尚無聊天|沒有聊天|目前沒有聊天|尚無對話|채팅 없음|채팅이 없습니다|아직 채팅이 없습니다|チャットはありません|チャットがありません|No chats yet/i.test(
            part.innerText
          )
        ) && !rows2.some((r) => r.key === h.key && r.entry);
        for (const el of block) {
          if (hidden || empty) el.dataset.pdFolded = "";
          sequence.push(el);
        }
        if (depth) {
          for (const r of /* @__PURE__ */ new Set([...nativeSet.has(h) ? [h] : [], ...byOwner.get(h) || [], ...byKey.get(h.key) || []]))
            if (r.section === h.section) indent(r.el, depth);
        }
      }
    }
    descend("", 0, false);
    existing.forEach((x) => {
      if (!kept.has(x)) x.remove();
    });
    const used2 = new Set(sequence);
    const pos = blocks.findIndex((el) => used2.has(el));
    const final = [
      ...blocks.slice(0, pos),
      ...sequence,
      ...blocks.slice(pos).filter((el) => !used2.has(el))
    ];
    marks.roots.add(root);
    final.forEach((el, i) => marks.place.set(el, i));
    return sequence;
  }

  // src/position.js
  var sidebar = 'nav,aside,[role="navigation"],#stage-slideover-sidebar,#sidebar,[data-testid="sidebar"],[data-testid="sidebar-container"]';
  var layouts = [];
  var watched = /* @__PURE__ */ new Set();
  var observer = new ResizeObserver(place);
  function place() {
    const axes = /* @__PURE__ */ new Map();
    const pending = /* @__PURE__ */ new Map();
    for (const { el, root, parent, actions } of layouts) {
      if (!el.isConnected) continue;
      let inset = 72, anchor = "";
      if (root) {
        let axis = axes.get(root);
        if (axis === void 0) {
          const box = root.getBoundingClientRect();
          axis = box.left + root.clientLeft + root.clientWidth - (parseFloat(getComputedStyle(root).paddingRight) || 0) - 81;
          axes.set(root, axis);
        }
        const rect = el.getBoundingClientRect();
        if (rect.width) anchor = axis - rect.left - el.clientLeft + "px";
        let edge = axis + 81;
        if (parent !== root) {
          const frame2 = parent.getBoundingClientRect();
          if (frame2.width > 0 && Math.abs(frame2.right - edge) <= 81)
            edge = frame2.right - (parseFloat(getComputedStyle(parent).paddingRight) || 0);
        }
        for (const action2 of actions) {
          const box = action2.getBoundingClientRect();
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
  function syncPositions(els) {
    const next = new Set(els);
    for (const { el } of layouts)
      if (!next.has(el)) {
        el.style.removeProperty("--pd-inset");
        el.style.removeProperty("--pd-axis");
      }
    const wanted = /* @__PURE__ */ new Set();
    layouts = els.map((el) => {
      const parent = el.parentElement;
      const root = el.closest(sidebar);
      if (root) {
        wanted.add(root);
        if (!next.has(parent)) wanted.add(parent);
      }
      const actions = [];
      if (parent !== root && getComputedStyle(parent).flexDirection === "row" && getComputedStyle(parent).display.includes("flex")) {
        for (let sibling = el.nextElementSibling; sibling; sibling = sibling.nextElementSibling) {
          if (!(sibling instanceof HTMLElement) || sibling.matches("pd-control,[data-pd-row],pd-folder,pd-create") || ["absolute", "fixed"].includes(getComputedStyle(sibling).position))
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

  // src/carry.js
  var isOurs = (el) => el.localName.startsWith("pd-");
  var children = (el) => Array.from(el.children).filter((x) => !isOurs(x));
  function copyMarks(from, to) {
    for (const { name, value } of Array.from(from.attributes))
      if (name.startsWith("data-pd-") && name !== "data-pd-target") to.setAttribute(name, value);
    for (const name of Array.from(from.style || []))
      if (name.startsWith("--pd-")) to.style.setProperty(name, from.style.getPropertyValue(name));
  }
  function pathTo(top, el) {
    const path2 = [];
    for (; el !== top; el = el.parentElement) {
      if (!el.parentElement) return;
      path2.unshift(children(el.parentElement).indexOf(el));
    }
    return path2;
  }
  function follow(top, path2) {
    const out = [top];
    for (const i of path2) {
      const next = children(out[out.length - 1])[i];
      if (!next) return;
      out.push(next);
    }
    return out;
  }
  function carryMarks(records, rows2) {
    const removed = /* @__PURE__ */ new Map(), added = /* @__PURE__ */ new Map();
    const collect = (map, r, nodes) => {
      for (const n of nodes) if (n instanceof HTMLElement && !isOurs(n)) {
        if (!map.has(r.target)) map.set(r.target, []);
        map.get(r.target).push(n);
      }
    };
    for (const r of records) if (r.type === "childList") {
      collect(removed, r, r.removedNodes);
      collect(added, r, r.addedNodes);
    }
    for (const [parent, olds] of removed) {
      const news = (added.get(parent) || []).filter((x) => x.isConnected);
      if (!news.length || olds.length > 50) continue;
      for (const old of olds) {
        if (old.isConnected) continue;
        const inside = rows2.filter((r) => !r.entry && old.contains(r.el));
        if (inside.length !== 1) continue;
        const row = inside[0].el, name = label(row), path2 = pathTo(old, row);
        if (!path2 || !name) continue;
        const match = news.filter((x) => x.localName === old.localName).map((x) => follow(x, path2)).filter((x) => x && x[x.length - 1].localName === row.localName && label(x[x.length - 1]) === name);
        if (match.length !== 1) continue;
        const before = follow(old, path2), after = match[0], target = after[after.length - 1];
        before.forEach((el, i) => copyMarks(el, after[i]));
        for (const own of row.children)
          if (isOurs(own) && !target.querySelector(":scope>" + own.localName)) target.append(own.cloneNode(true));
        const glyphs = row.querySelectorAll("svg"), next = target.querySelectorAll("svg");
        glyphs.forEach((g, i) => g.hasAttribute("data-pd-glyph") && next[i] && copyMarks(g, next[i]));
      }
    }
  }
  function clearMarks() {
    for (const el of document.querySelectorAll("*")) {
      for (const name of el.getAttributeNames())
        if (name.startsWith("data-pd-") && name !== "data-pd-target") el.removeAttribute(name);
      for (const name of Array.from(el.style || [])) if (name.startsWith("--pd-")) el.style.removeProperty(name);
    }
  }

  // src/idle.js
  var limit = 0;
  var last = 0;
  async function read() {
    limit = await request("idle").catch(() => 0) * 6e4;
  }
  function used(e) {
    const now = Date.now();
    if (!e.isTrusted || !limit || now - last < 3e4) return;
    last = now;
    void request("touch").catch(() => {
    });
  }
  function watchIdle() {
    last = Date.now();
    void read();
    for (const type of ["pointerdown", "pointermove", "keydown", "wheel"])
      window.addEventListener(type, used, { capture: true, passive: true });
    setInterval(async () => {
      if (limit && Date.now() - last > limit && await request("status").catch(() => "") === "locked") limit = 0;
    }, 3e4);
    browser.storage.onChanged.addListener((changes, area) => {
      const fields = changes.pdRevision?.newValue?.changed;
      if (area !== "local" || !fields?.some((k) => k === "open" || k === "idle")) return;
      last = Date.now();
      void read();
    });
  }

  // src/main.js
  var signatures = /* @__PURE__ */ new WeakMap();
  var state;
  var rows = [];
  var nativeRows = [];
  var frame = 0;
  var menuRow;
  var menuTime = 0;
  var star = "M12 2l3 6.5 7 1-5 5 1.2 7-6.2-3.4-6.2 3.4 1.2-7-5-5 7-1z";
  var grip = folderIcon;
  var stop = (e) => e.stopPropagation();
  function button(title2, fn, path2, pressed) {
    const b = document.createElement("button");
    b.title = title2;
    b.type = "button";
    b.setAttribute("aria-label", title2);
    if (pressed !== void 0) b.setAttribute("aria-pressed", String(pressed));
    if (path2) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      const shape = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "path"
      );
      for (const [name, value] of Object.entries({
        d: path2,
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "1.7",
        fill: "inherit"
      }))
        shape.setAttribute(name, value);
      svg.setAttribute("fill", "none");
      svg.append(shape);
      b.append(svg);
    } else b.textContent = title2;
    b.onpointerdown = b.onmousedown = b.onkeydown = b.onkeyup = stop;
    b.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (e.isTrusted) fn();
    };
    return b;
  }
  var snapshot;
  var past = [];
  var stable = (v) => JSON.stringify(v, (_, item) => item && typeof item === "object" && !Array.isArray(item) ? Object.fromEntries(Object.keys(item).sort().map((k) => [k, item[k]])) : item);
  function organization(v) {
    const { folded, orderTime, starsTime, pinsTime, ...rest } = v;
    return stable({ ...rest, folders: v.folders.map(({ closed, ...f }) => f) });
  }
  var noticeTimer = 0;
  var saveSequence = 0;
  var undoBusy = false;
  var pendingUndo = "";
  var saveEpoch = 0;
  var saveQueue = Promise.resolve();
  var pendingSaves = 0;
  function undoSignature(v) {
    const { orderTime, starsTime, pinsTime, ...rest } = v;
    return stable(rest);
  }
  function dismissNotice() {
    clearTimeout(noticeTimer);
    document.querySelector("pd-undo-toast")?.remove();
  }
  function notice(text, action2 = false) {
    dismissNotice();
    const el = document.createElement("pd-undo-toast");
    const message = document.createElement("span");
    message.setAttribute("role", "status");
    message.textContent = text;
    el.append(message);
    if (action2) {
      const b = button(tr("\u5143\u306B\u623B\u3059"), () => {
        undo();
      });
      b.className = "pd-undo-action";
      el.append(b);
    }
    document.body.append(el);
    noticeTimer = window.setTimeout(dismissNotice, 6e3);
  }
  function undo() {
    if (undoBusy || !past.length) return false;
    const previous = past.pop();
    const expected = structuredClone(state);
    undoBusy = true;
    pendingUndo = undoSignature(previous);
    saveSequence++;
    dismissNotice();
    void saveQueue.then(() => request("undoState", { expected, previous })).then((ok) => {
      if (!ok) {
        pendingUndo = "";
        past.length = 0;
        notice(tr("\u8A2D\u5B9A\u304C\u66F4\u65B0\u3055\u308C\u305F\u305F\u3081\u3001\u5143\u306B\u623B\u305B\u307E\u305B\u3093\u3067\u3057\u305F"));
      }
    }).catch(() => {
      pendingUndo = "";
      past.length = 0;
      notice(tr("\u5909\u66F4\u3092\u5143\u306B\u623B\u305B\u307E\u305B\u3093\u3067\u3057\u305F"));
    }).finally(() => {
      undoBusy = false;
    });
    return true;
  }
  function save(record = true) {
    visualOrder.clear();
    const seq = ++saveSequence;
    pendingUndo = "";
    dismissNotice();
    const edited = record && snapshot && organization(snapshot) !== organization(state);
    if (snapshot && stable(snapshot) === stable(state)) {
      schedule();
      return;
    }
    const previous = structuredClone(snapshot);
    if (record && snapshot) {
      past.push(snapshot);
      if (past.length > 30) past.shift();
    } else if (!record) past.length = 0;
    snapshot = structuredClone(state);
    const saved = stable(snapshot);
    schedule();
    const next = structuredClone(snapshot), epoch = saveEpoch;
    pendingSaves++;
    saveQueue = saveQueue.then(async () => {
      if (epoch !== saveEpoch) return;
      const ok = await request("saveState", { expected: previous, next });
      if (!ok) throw Error("Stale state");
      if (edited && seq === saveSequence && !undoBusy && past.length && saved === stable(state))
        notice(temporaryFolders.size ? tr("\u4E00\u6642\u79FB\u52D5\u3057\u307E\u3057\u305F\u3002\u3053\u306E\u753B\u9762\u3067\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3092\u958B\u3044\u3066ID\u3092\u78BA\u8A8D\u3067\u304D\u308B\u3068\u4FDD\u5B58\u3055\u308C\u307E\u3059\u3002") : tr("\u6574\u7406\u3092\u66F4\u65B0\u3057\u307E\u3057\u305F"), true);
    }).catch(async () => {
      saveEpoch++;
      past.length = 0;
      dismissNotice();
      if (locked) return;
      const latest = await load().catch(() => null);
      if (latest) {
        state = latest;
        snapshot = structuredClone(latest);
        schedule();
        notice(tr("\u8A2D\u5B9A\u304C\u66F4\u65B0\u3055\u308C\u307E\u3057\u305F\u3002\u958B\u304D\u76F4\u3057\u3066\u304F\u3060\u3055\u3044\u3002"));
      } else alert(tr("\u8A2D\u5B9A\u3092\u4FDD\u5B58\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u30BF\u30D6\u3092\u518D\u8AAD\u307F\u8FBC\u307F\u3057\u3066\u304F\u3060\u3055\u3044\u3002"));
    }).finally(() => {
      pendingSaves--;
    });
  }
  function pinBelongs(key, x) {
    try {
      const url = new URL(x.url);
      const match = url.pathname.match(/^\/(?:g\/(g-p-[\w-]+)\/)?c\/[\w-]+\/?$/);
      return url.origin === "https://chatgpt.com" && !url.username && !url.password && !!match && (!match[1] || key === "p:" + match[1]);
    } catch {
      return false;
    }
  }
  function safePins(key) {
    return (state.pins[key] || []).filter((x) => pinBelongs(key, x));
  }
  function pinned(key, entry) {
    return safePins(key).some((x) => chatId(x.url) === chatId(entry.url)) || false;
  }
  function toggle(key, entry) {
    if (!pinBelongs(key, entry)) return;
    state.pinsTime = Math.max(Date.now(), (state.pinsTime || 0) + 1);
    const list = state.pins[key] ??= [];
    if (pinned(key, entry))
      state.pins[key] = list.filter((i) => !pinBelongs(key, i) || chatId(i.url) !== chatId(entry.url));
    else list.unshift(entry);
    save();
  }
  function live(r) {
    return r.el.isConnected && resolveIdentities(findRows()).some((x) => x.el === r.el && x.key === r.key && !x.layoutOnly && !!x.entry === !!r.entry && (!r.entry || x.entry?.url === r.entry.url));
  }
  for (const type of ["pointerdown", "keydown"]) window.addEventListener(type, (e) => {
    if (!e.isTrusted || !(e.target instanceof Element) || e.target.closest("pd-control,pd-folder,pd-create,dialog,[aria-haspopup]") || e instanceof KeyboardEvent && !["Enter", " "].includes(e.key) || e instanceof PointerEvent && (e.button !== 0 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey)) return;
    noteLayoutIntent(rows.find((r) => !r.entry && r.el.contains(e.target)), rows);
  }, true);
  function like(r, retry = true) {
    if (locked) return;
    if (!live(r)) {
      // Sidebar replacement between drawing the star and receiving the click.
      // Only accept the same confirmed ID, never a title match.
      if (retry && !r.entry && r.key.startsWith("p:")) {
        const wasStarred = state.stars.includes(r.key);
        const seq = saveSequence, epoch = saveEpoch, intent = pendingDrop;
        const retryStar = (left) => {
          if (locked || document.hidden || seq !== saveSequence || epoch !== saveEpoch ||
              intent !== pendingDrop || state.stars.includes(r.key) !== wasStarred) return;
          const matches = resolveIdentities(findRows()).filter(x =>
            !x.entry && !x.layoutOnly && x.key === r.key && x.section === r.section);
          if (matches.length === 1) return like(matches[0], false);
          if (left) setTimeout(() => retryStar(left - 1), 180);
          else schedule();
        };
        setTimeout(() => retryStar(3), 120);
      }
      return;
    }
    if (r.entry) toggle(r.key, r.entry);
    else {
      if (state.stars.includes(r.key))
        state.stars = state.stars.filter((k) => k !== r.key);
      else state.stars.unshift(r.key);
      state.starsTime = Math.max(Date.now(), (state.starsTime || 0) + 1);
      save();
    }
  }
  var folderRank = /* @__PURE__ */ new Map();
  var folderRankSequence = 0;
  function rememberFolderOrder() {
    for (const r of rows) if (!r.entry && r.key.startsWith("p:") && !folderRank.has(r.key))
      folderRank.set(r.key, folderRankSequence++);
  }
  var verifiedSlots = /* @__PURE__ */ new WeakMap();
  function rememberSlots() {
    const heads = rows.filter((r) => !r.entry);
    const index = indexRows(heads), named2 = groupBy(heads, (r) => r.nameKey);
    for (const r of heads) {
      const parent = r.el.parentElement, root = r.el.closest(rootSelector);
      if (!parent || !root || parent === root) continue;
      if (!r.nameKey || index.get(parent).length > 1 || named2.get(r.nameKey).length > 1) {
        verifiedSlots.delete(parent);
        continue;
      }
      if (!r.layoutOnly && r.key.startsWith("p:")) {
        verifiedSlots.set(parent, { el:r.el, id: r.key, name: r.nameKey, section: r.section, root });
      } else if (verifiedSlots.get(parent)?.id !== r.key) verifiedSlots.delete(parent);
    }
  }
  function reorderable(r, current) {
    const row = current.find((x) => !x.entry && x.el === r.el && x.key === r.key && x.nameKey === r.nameKey);
    if (!row || !row.key.startsWith("p:")) return false;
    if (!row.layoutOnly) return true;
    const parent = row.el.parentElement, slot = parent && verifiedSlots.get(parent);
    return !!slot && (row.el.ariaExpanded !== "true" || row.el===slot.el) && !row.evidencePending && slot.id === row.key && slot.name === row.nameKey && slot.section === row.section && slot.root === row.el.closest(rootSelector) && !current.some((x) => !x.entry && x !== row && (x.key === row.key || x.nameKey === row.nameKey || parent.contains(x.el)));
  }
  var visualOrder = /* @__PURE__ */ new Map();
  var temporaryFolders = /* @__PURE__ */ new Map();
  function moveProjects(items, folder2, created = false) {
    if (!items.length || folder2 && !state.folders.some((f) => f.id === folder2)) return false;
    const current = resolveIdentities(findRows());
    if (items.some((r) => state.hidden?.[r.key] || !current.some((x) => !x.entry && x.el === r.el && x.key === r.key && x.nameKey === r.nameKey && x.section === r.section))) return false;
    let pending = false, write = created;
    for (const r of items) {
      temporaryFolders.delete(r.key);
      if (reorderable(r, current)) {
        assign(state, r.key, folder2);
        write = true;
      } else {
        pending = true;
        temporaryFolders.set(r.key, {
          unique: current.filter(x=>!x.entry&&x.nameKey===r.nameKey).length===1,
          el: r.el,
          name: r.nameKey,
          folder: folder2,
          parent: r.el.parentElement,
          section: r.section,
          original: state,
          locations: ""
        });
      }
    }
    const locations = stable(state.locations);
    for (const t of temporaryFolders.values()) if (t.original === state) t.locations = locations;
    if (write) save();
    else schedule();
    if (pending) notice(tr("\u4E00\u6642\u79FB\u52D5\u3057\u307E\u3057\u305F\u3002\u3053\u306E\u753B\u9762\u3067\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u3092\u958B\u3044\u3066ID\u3092\u78BA\u8A8D\u3067\u304D\u308B\u3068\u4FDD\u5B58\u3055\u308C\u307E\u3059\u3002"));
    return true;
  }
  window.addEventListener("click", (e) => {
    if (!e.isTrusted || !(e.target instanceof Element) || e.target.closest("pd-control,[aria-haspopup],dialog") || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    armMove(e.target);
  }, true);
  function armMove(target) {
    for (const t of temporaryFolders.values()) {
      t.until = t.el.contains(target) && rows.filter((x) => !x.entry && x.nameKey === t.name).length === 1 ? performance.now() + 4e3 : void 0;
    }
  }
  function reconcileMoves() {
    if (!temporaryFolders.size) return;
    const locations = stable(state.locations);
    for (const [key, t] of temporaryFolders) {
      if (t.original !== state || t.locations !== locations || t.folder && !state.folders.some((f) => f.id === t.folder)) {
        temporaryFolders.delete(key);
        continue;
      }
      const match = rows.filter((r2) => !r2.entry && r2.nameKey === t.name && r2.section === t.section);
      const r = match.length === 1 ? match[0] : void 0;
      // The original element can acquire a real id after a drag, without a click.
      if(r&&t.unique&&r.el===t.el&&r.el.parentElement===t.parent&&!r.layoutOnly&&
         r.key.startsWith('p:g-p-')&&(!key.startsWith('p:')||key===r.key)&&!state.hidden?.[r.key]&&
         !rows.some(x=>!x.entry&&x!==r&&x.key===r.key)){
        temporaryFolders.delete(key);
        assign(state,r.key,t.folder);
        const updated=stable(state.locations);
        for(const other of temporaryFolders.values())if(other.original===state&&other.locations===locations)other.locations=updated;
        save();
        return;
      }
      if (t.until && t.until > performance.now() && r && t.parent?.isConnected && r.el.parentElement === t.parent && (r.el === t.el || !t.el.isConnected) && !rows.some((x) => !x.entry && x !== r && t.parent.contains(x.el))) {
        if (!r.layoutOnly && r.key.startsWith("p:g-p-") && (!key.startsWith("p:") || key === r.key) && project(location.pathname) === r.key && !state.hidden?.[r.key] && !rows.some((x) => !x.entry && x !== r && x.key === r.key)) {
          temporaryFolders.delete(key);
          assign(state, r.key, t.folder);
          for (const other of temporaryFolders.values()) if (other.original === state && other.locations === t.locations) other.locations = stable(state.locations);
          save();
          return;
        }
        if (r.layoutOnly) {
          t.el = r.el;
          continue;
        }
      }
      if (!match.some((x) => x.el === t.el && x.key === key)) temporaryFolders.delete(key);
    }
  }
  function openBoard(target) {
    if(locked||!state||window!==top)return;
    globalThis.openProjectBoard(target, boardProjects, local, loadBoardProjects);
  }
  // Only operate on unambiguous, explicitly labelled controls on the host page.
  async function loadBoardProjects(target, more, active) {
    const path=location.pathname;
    const current=()=>!locked&&state&&active()&&location.pathname===path;
    const before=new Set(boardProjects(target).map(p=>p.path));
    let opened=false,expanded=false,requested=false;
    const started=performance.now();
    while(current()&&performance.now()-started<5000){
      const items=boardProjects(target);
      if(items.some(p=>!before.has(p.path)))return;
      const unique=(selector,match)=>{
        const buttons=all(document,selector).filter(b=>b.offsetWidth&&b.offsetHeight&&
          !b.closest('dialog,form,article,[hidden],[inert],[aria-hidden=true],:disabled,[aria-disabled=true],pd-folder,pd-create')&&
          getComputedStyle(b).visibility==='visible'&&match(b));
        return buttons.length===1?buttons[0]:null;
      };
      const sidebar=!opened&&unique('button,[role=button]',b=>
        (!b.closest('main,[role=main]')||b.closest('header'))&&
        b.getAttribute('aria-expanded')!=='true'&&
        (/^(open sidebar|サイドバーを開く|打开侧边栏|開啟側邊欄|사이드바 열기)$/i.test((b.ariaLabel||b.title||'').trim())||
         b.dataset.testid==='open-sidebar-button'));
      if(sidebar&&!opened){
        opened=true;sidebar.click();
      }else if(!expanded&&!rows.some(r=>!r.entry&&r.kind==='projects'&&r.el.isConnected)){
        const section=unique('button[aria-expanded=false],[role=button][aria-expanded=false]',b=>
          b.parentElement?.closest(rootSelector)&&!b.closest('main,[data-project-id],a,[data-pd-row]')&&
          /^(projects|プロジェクト|项目|專案|프로젝트)$/i.test((b.ariaLabel||b.textContent||'').trim()));
        if(section){expanded=true;section.click()}
      }
      if(more&&!requested&&!folderPages&&(!lastPage||performance.now()-lastPage.at>4500||
          rows.filter(r=>!r.entry&&r.kind==='projects').length>lastPage.count)){
        const next=moreProjects(rows);
        if(next){
          requested=true;
          lastPage={count:rows.filter(r=>!r.entry&&r.kind==='projects').length,at:performance.now()};
          next.click();
        }
      }
      await new Promise(resolve=>setTimeout(resolve,200));
    }
  }
  function boardProjects(target) {
    if(locked||!state)return [];
    const projects=new Map();
    for(const row of rows.slice().sort((a,b)=>rank(a.key)-rank(b.key))){
      if(row.entry||row.layoutOnly||!row.el.isConnected||state.hidden?.[row.key]||
         !/^p:g-p-[\w-]+$/.test(row.key)||projects.has(row.key))continue;
      const chain=pathFor(state,displayedFolder(row.key));
      if(target&&!chain.some(f=>f.id===target.id))continue;
      const name=state.aliases?.[row.key]||label(row.el)||row.el.textContent.trim()||"プロジェクト";
      projects.set(row.key,{name,folder:chain.map(f=>f.name).join(" / "),path:"/g/"+row.key.slice(2)+"/project"});
    }
    // Narrow or collapsed sidebars can still contain authoritative project links.
    if(!projects.size){
      const sidebarNodes=all(document,'a[href*="/g/g-p-"],[data-project-id]');
      for(const el of sidebarNodes){
        if(!el.closest(rootSelector)||el.closest('main,article,[role=main],dialog')||!local2(el))continue;
        const id=el.dataset.projectId;
        const key=el.matches('a')?header(el,'projects'):
          id&&/^g-p-[\w-]+$/.test(id)&&!el.querySelector(chatSelector)?'p:'+id:'';
        const name=(el.getAttribute('aria-label')||el.title||el.textContent||'').trim().split('\n')[0].trim();
        if(!key||!name||projects.has(key)||state.hidden?.[key]||state.hidden?.['n:'+name])continue;
        const chain=pathFor(state,displayedFolder(key));
        if(target&&!chain.some(f=>f.id===target.id))continue;
        projects.set(key,{name:state.aliases?.[key]||name,folder:chain.map(f=>f.name).join(' / '),path:'/g/'+key.slice(2)+'/project'});
      }
    }
    if(!target){
      for(const [key,p] of projects){
        p.sessions=[];
        const add=entry=>{
          if(!entry?.name||!pinBelongs(key,entry))return;
          const path=new URL(entry.url).pathname;
          if(!p.sessions.some(x=>chatId(x.path)===chatId(path)))p.sessions.push({path,name:entry.name});
        };
        for(const pin of safePins(key))add(pin);
        for(const row of rows)if(row.entry&&row.key===key&&!row.layoutOnly&&row.el.isConnected)add(row.entry);
      }
    }
    return [...projects.values()];
  }
  function displayedFolder(key) {
    return temporaryFolders.get(key)?.folder ?? state.locations[key] ?? "";
  }
  var rank = (k) => visualOrder.get(k) ?? baseRank(k);
  var baseRank = (k) => state.stars.includes(k) ? -1e5 + state.stars.indexOf(k) : state.order.includes(k) ? state.order.indexOf(k) : 1e5 + (state.locations[k] ? folderRank.get(k) ?? 0 : 0);
  function reorderWithoutOpening(source2, target, after) {
    const current = resolveIdentities(findRows());
    if (![source2, target].every((r) => current.some((x) => !x.entry && x.el === r.el && x.nameKey === r.nameKey && x.key === r.key))) return;
    const sameFolder = displayedFolder(source2.key) === displayedFolder(target.key);
    if (!temporaryFolders.has(source2.key) && !temporaryFolders.has(target.key) && reorderable(source2, current) && reorderable(target, current) && (sameFolder || !source2.layoutOnly && !target.layoutOnly)) {
      move2(source2.key, target.key, after);
      return;
    }
    if (!sameFolder) {
      moveProjects([source2], displayedFolder(target.key));
      return;
    }
    const starred = state.stars.includes(source2.key);
    const group = rows.filter((r) => !r.entry && r.section === source2.section && displayedFolder(r.key) === displayedFolder(source2.key) && state.stars.includes(r.key) === starred && r.el.getClientRects().length).sort((a, b) => a.el.getBoundingClientRect().top - b.el.getBoundingClientRect().top).map((r) => r.key).filter((k) => k !== source2.key);
    const index = group.indexOf(target.key);
    group.splice(index < 0 ? starred ? group.length : 0 : index + Number(after), 0, source2.key);
    group.forEach((k, i) => visualOrder.set(k, (starred ? -2e5 : 0) + i));
    schedule();
    notice(tr("ID\u672A\u78BA\u8A8D\u306E\u305F\u3081\u4E00\u6642\u7684\u306A\u4E26\u3079\u66FF\u3048\u3067\u3059\u3002\u4FDD\u5B58\u3059\u308B\u306B\u306F\u4E21\u65B9\u3092\u958B\u3044\u3066\u4E26\u3079\u66FF\u3048\u3066\u304F\u3060\u3055\u3044\u3002"));
  }
  function move2(key, target, after) {
    visualOrder.clear();
    if (!key || key === target) return;
    const favorite = state.stars.includes(key);
    const folder2 = state.locations[target] || "";
    const list = favorite ? state.stars : Array.from(
      /* @__PURE__ */ new Set([
        ...state.order,
        ...rows.filter((r) => !r.entry && (!r.layoutOnly || r.key.startsWith("p:") && state.locations[r.key])).sort((a, b) => rank(a.key) - rank(b.key)).map((r) => r.key),
        ...[key, target]
      ])
    );
    const rest = list.filter((k) => k !== key);
    let index = rest.indexOf(target) + Number(after);
    if (favorite !== state.stars.includes(target)) {
      const group = rest.filter(
        (k) => (state.locations[k] || "") === folder2 && state.stars.includes(k) === favorite
      );
      index = group.length ? favorite ? rest.indexOf(group[group.length - 1]) + 1 : rest.indexOf(group[0]) : rest.length;
    }
    rest.splice(index, 0, key);
    const listKey = favorite ? "stars" : "order";
    const stamp = favorite ? "starsTime" : "orderTime";
    if (JSON.stringify(state[listKey]) !== JSON.stringify(rest)) {
      state[listKey] = rest;
      state[stamp] = Math.max(Date.now(), (state[stamp] || 0) + 1);
    }
    if ((state.locations[key] || "") !== folder2) assign(state, key, folder2);
    save();
  }
  function roundPin(on, activate) {
    const title2 = on ? tr("\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u5185\u306E\u56FA\u5B9A\u3092\u89E3\u9664") : tr("\u3053\u306E\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u5185\u3060\u3051\u3067\u4E0A\u90E8\u306B\u56FA\u5B9A");
    const b = button(title2, activate, "M12 13v9", on);
    b.dataset.pdFix = on ? "fixed" : "available";
    const svg = b.querySelector("svg");
    svg.setAttribute("aria-hidden", "true");
    const head = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    head.setAttribute("cx", "12");
    head.setAttribute("cy", "7.5");
    head.setAttribute("r", "5.5");
    head.setAttribute("stroke", "currentColor");
    head.setAttribute("stroke-width", "2");
    head.setAttribute("fill", on ? "currentColor" : "none");
    svg.append(head);
    return b;
  }
  function organize(r) {
    const current = rows.find((x) => x.el === r.el && x.key === r.key && !x.entry);
    if (!current || !live(current)) return;
    const opening = state;
    moveDialog(
      current,
      state,
      save,
      appearanceAllowed(current, rows, state),
      () => state === opening && live(current),
      !!current.nameKey && nativeRows.filter((x) => !x.entry && x.nameKey === current.nameKey).length === 1 && hasLegacy(state, current.nameKey, current.key)
    );
  }
  function control(r) {
    const { el, entry, key } = r;
    if (r.layoutOnly && (entry || r.kind !== "projects" && el.ariaExpanded === "true" && !r.evidencePending && !key.startsWith("p:") || !["projects", "pinned", "unknown"].includes(r.kind || ""))) {
      el.querySelector(":scope>pd-control")?.remove();
      delete el.dataset.pdRow;
      return;
    }
    const on = entry ? pinned(key, entry) : key.startsWith("p:") && state.stars.includes(key);
    const signature = JSON.stringify([key, entry, on, !!r.layoutOnly, state.locations[key]]);
    const old = el.querySelector(":scope>pd-control");
    if (old && signatures.get(old) === signature) return;
    old?.remove();
    const box = document.createElement("pd-control");
    signatures.set(box, signature);
    box.toggleAttribute("data-pd-pending", !!r.layoutOnly);
    const b = entry ? roundPin(on, () => like(r)) : button(
      on ? tr("\u30B9\u30BF\u30FC\u3092\u5916\u3059") : tr("\u30B9\u30BF\u30FC\u3092\u4ED8\u3051\u308B"),
      () => r.layoutOnly ? verifyProject(r, r.el, (current) => like(current)) : like(r),
      star,
      on
    );
    if (!entry) {
      b.dataset.pdStar = "";
      const edit = () => {
        if (!r.layoutOnly) return organize(r);
        const original = state;
        moveDialog(
          r,
          state,
          save,
          false,
          () => original === state,
          false,
          (folder2, created) => moveProjects([r], folder2, created),
          displayedFolder(key)
        );
      };
      b.oncontextmenu = (e) => {
        e.preventDefault();
        stop(e);
        if (e.isTrusted) edit();
      };
      const h = button(tr("\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u306E\u6574\u7406"), edit, grip);
      h.dataset.pdDrag = "";
      h.dataset.pdMove = "";
      h.onkeydown = (e) => {
        stop(e);
        if (!e.isTrusted || !live(r) || !["ArrowUp", "ArrowDown"].includes(e.key)) return;
        e.preventDefault();
        const heads = rows.filter(
          (x) => !x.entry && !x.layoutOnly && x.section === r.section && x.el.getClientRects().length > 0 && state.locations[x.key] === state.locations[key] && state.stars.includes(x.key) === state.stars.includes(key)
        ).sort(
          (a, b2) => a.el.getBoundingClientRect().top - b2.el.getBoundingClientRect().top
        );
        const idx = heads.findIndex((x) => x.el === el), down = e.key === "ArrowDown";
        const t = heads[idx + (down ? 1 : -1)];
        if (t) move2(key, t.key, down);
      };
      box.append(h);
    }
    box.append(b);
    el.dataset.pdRow = "";
    el.append(box);
  }
  var pendingDrop = 0;
  window.addEventListener("pointerdown", (e) => {
    if (e.isTrusted) pendingDrop++;
  }, true);
  window.addEventListener("keydown", (e) => {
    if (e.isTrusted) pendingDrop++;
  }, true);
  window.addEventListener("blur", () => pendingDrop++);
  function verifyProject(source2, activation, done) {
    const epoch = ++pendingDrop, seq = saveSequence, initialPath = location.pathname;
    const initialRows = resolveIdentities(findRows());
    const same = initialRows.filter((r) => !r.entry && r.nameKey === source2.nameKey && r.section === source2.section && (r.el === source2.el || source2.key.startsWith("p:") && r.key === source2.key || !source2.el.isConnected && source2.nativeParent?.isConnected && r.el.parentElement === source2.nativeParent));
    const initial = same.length === 1 ? same[0] : void 0;
    if (!initial || !initial.el.isConnected ||
        (source2.key.startsWith("p:") && initial.key !== source2.key)) return;
    source2 = initial;
    noteLayoutIntent(initial, initialRows);
    const conflicting = new Set(initialRows.filter((r) => !r.entry && !r.layoutOnly && r.el !== source2.el && (r.section === source2.section || r.nameKey !== source2.nameKey)).map((r) => r.key));
    const cutoff = performance.now() + 3500;
    let witness;
    function finish2() {
      if (epoch !== pendingDrop || document.hidden) return;
      if (seq !== saveSequence) {
        notice(tr("\u8A2D\u5B9A\u304C\u66F4\u65B0\u3055\u308C\u307E\u3057\u305F\u3002\u958B\u304D\u76F4\u3057\u3066\u304F\u3060\u3055\u3044\u3002"));
        return;
      }
      const found = resolveIdentities(findRows()).filter((r) => !r.entry && !r.layoutOnly && r.key.startsWith("p:") && !conflicting.has(r.key) && r.nameKey === source2.nameKey && r.section === source2.section && (!source2.key.startsWith("p:") || source2.key === r.key));
      const current = found.length === 1 && (found[0].el === source2.el || source2.key.startsWith("p:") && found[0].key === source2.key || !source2.el.isConnected && source2.nativeParent?.isConnected && found[0].el.parentElement === source2.nativeParent) ? found[0] : void 0;
      const route = project(location.pathname) || (location.pathname.match(/^\/g\/(g-p-[\w-]+)\/c\/[\w-]+\/?$/)?.[1] ? "p:" + location.pathname.split("/")[2] : "");
      if (current && (location.pathname === initialPath || !route || route === current.key)) {
        if (!witness || witness.el !== current.el || witness.key !== current.key) witness = { key: current.key, el: current.el, at: performance.now() };
        else if (performance.now() - witness.at >= 300) {
          pendingDrop++;
          done(current);
          return;
        }
      } else witness = void 0;
      if (performance.now() < cutoff) window.setTimeout(finish2, 70);
      else notice(tr("\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8ID\u3092\u78BA\u8A8D\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u958B\u3044\u3066\u304B\u3089\u518D\u5EA6\u79FB\u52D5\u3057\u3066\u304F\u3060\u3055\u3044\u3002"));
    }
    if (initial.layoutOnly && initial.el.ariaExpanded !== "true") {
      (initial.el.contains(activation) && activation.isConnected && !activation.closest("pd-control") ? activation : initial.el).click();
    }
    window.setTimeout(finish2, 0);
  }
  listenForProjects(
    () => rows,
    (key, target) => {
      const favorite = state.stars.includes(key);
      if (favorite === state.stars.includes(target.key)) return;
      const group = rows.filter(
        (r) => !r.entry && !r.layoutOnly && r.section === target.section && r.el.getClientRects().length > 0 && state.locations[r.key] === state.locations[target.key] && state.stars.includes(r.key) === favorite
      ).sort((a, b) => rank(a.key) - rank(b.key));
      return {
        row: group.length ? favorite ? group[group.length - 1] : group[0] : target,
        after: group.length ? favorite : !favorite
      };
    },
    (source2, dest, activation) => {
      if (dest.row) {
        reorderWithoutOpening(source2, dest.row, !!dest.after);
        return;
      }
      const folder2 = dest.folder;
      if (folder2 === void 0 || folder2 && !state.folders.some((f) => f.id === folder2)) return;
      moveProjects([source2], folder2);
    }
  );
  var ranks = /* @__PURE__ */ new Map();
  function order(list, heads) {
    if (list.length < 2) return;
    const root = common(list.map((r) => r.el));
    if (!root || root === document.body || root === document.documentElement)
      return;
    const parts = list.map((r) => branch(r.el, root));
    if (new Set(parts).size !== list.length) {
      for (const part of new Set(parts))
        order(
          list.filter((_, i) => parts[i] === part),
          heads
        );
      return;
    }
    const layout2 = getComputedStyle(root);
    const placed = root.matches("[data-pd-flat],[data-pd-folder-root]");
    if (!placed && !["block", "flex", "grid", "flow-root"].includes(layout2.display) || layout2.display === "flex" && layout2.flexDirection !== "column")
      return;
    const children2 = Array.from(root.children);
    const score = (r) => heads ? rank(r.key) : safePins(r.key).findIndex(
      (x) => chatId(x.url) === chatId(r.entry.url)
    ) ?? -1;
    const val = (r) => !heads && score(r) < 0 ? 1e5 : score(r);
    const values = new Map(list.map((r) => [r, val(r)]));
    const ranked = [...list].sort((a, b) => values.get(a) - values.get(b));
    const sorted = ranked;
    if (sorted.every((x, i) => x === list[i])) return;
    if (heads) {
      const partSet = new Set(parts), at = new Map(children2.map((x, i) => [x, i]));
      const entries = indexRows(rows.filter((r) => r.entry));
      const blocks = parts.map((p, i) => {
        const block = [p];
        for (let j = at.get(p) + 1; j < children2.length; j++) {
          const child = children2[j];
          if (partSet.has(child) || child.matches("h2,h3,[role=heading],hr"))
            break;
          if (!entries.get(child)?.some((r) => r.key === list[i].key))
            break;
          block.push(child);
        }
        return block;
      });
      const flat = blocks.flat();
      if (flat.length !== new Set(flat).size) return;
      const blockOf = new Map(list.map((r, i) => [r, blocks[i]]));
      const replacement = sorted.flatMap((r) => blockOf.get(r));
      const flatSet = new Set(flat);
      let offset = 0;
      children2.map((x) => flatSet.has(x) ? replacement[offset++] : x).forEach((e, i) => ranks.set(e, i));
      return;
    }
    const places = parts.map((p) => ranks.get(p) ?? children2.indexOf(p));
    children2.forEach((e, i) => {
      if (!ranks.has(e)) ranks.set(e, i);
    });
    sorted.forEach((r, i) => ranks.set(parts[list.indexOf(r)], places[i]));
  }
  function layout() {
    ranks.clear();
    const groups = /* @__PURE__ */ new Map();
    for (const r of rows) {
      const k = (r.el.closest("main") ? "main" : "side") + String(r.section) + ":" + (r.entry ? r.key : "headers");
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    }
    for (const list of groups.values()) order(list, !list[0].entry);
    const parents = new Set(Array.from(ranks.keys(), (x) => x.parentElement));
    for (const e of all(document, "[data-pd-sort]"))
      if (!parents.has(e)) delete e.dataset.pdSort;
    for (const e of all(document, "[data-pd-rank]"))
      if (!ranks.has(e)) {
        delete e.dataset.pdRank;
        e.style.removeProperty("--pd-rank");
      }
    for (const p of parents)
      if (p.matches("[data-pd-flat],[data-pd-folder-root]") || ["block", "flow-root"].includes(getComputedStyle(p).display))
        p.dataset.pdSort = "";
    for (const [el, i] of ranks)
      if (el.style.getPropertyValue("--pd-rank") !== String(i)) {
        el.dataset.pdRank = "";
        el.style.setProperty("--pd-rank", String(i));
      }
  }
  var panel = "";
  var lastPath = "";
  function tabs() {
    const key = project(location.pathname);
    if (location.pathname !== lastPath) {
      panel = "";
      lastPath = location.pathname;
    }
    const existing = document.querySelector("pd-tabs");
    const title2 = document.querySelector(
      'main h1,main [role=heading][aria-level="1"],main h2'
    );
    if (!key || !title2 || !rows.some((r) => !r.entry && !r.layoutOnly && r.key === key)) {
      existing?.remove();
      panel = "";
      return;
    }
    const sig = JSON.stringify([key, panel, state.pins[key], state.links[key]]);
    if (existing && signatures.get(existing) === sig) return;
    existing?.remove();
    const box = document.createElement("pd-tabs");
    signatures.set(box, sig);
    for (const [type, name, items] of [
      ["pins", tr("\u4E0A\u90E8\u306B\u56FA\u5B9A"), safePins(key)],
      ["links", tr("\u30EA\u30F3\u30AF"), state.links[key] || []]
    ]) {
      box.append(
        button(
          name + " " + items.length,
          () => {
            if (project(location.pathname) !== key || !rows.some((r) => !r.entry && r.key === key && live(r))) return;
            panel = panel === type ? "" : type;
            schedule();
          },
          void 0,
          panel === type
        )
      );
    }
    if (panel) {
      const list = panel === "pins" ? safePins(key) : state.links[key] || [];
      for (const item of list) {
        const row = document.createElement("div"), a = document.createElement("a");
        a.href = item.url;
        a.textContent = item.name;
        a.rel = "noopener noreferrer";
        if (panel === "links") a.target = "_blank";
        row.append(
          a,
          button(panel === "pins" ? tr("\u56FA\u5B9A\u89E3\u9664") : tr("\u524A\u9664"), () => {
            if (project(location.pathname) !== key || !rows.some((r) => !r.entry && r.key === key && live(r))) return;
            if (panel === "pins") toggle(key, item);
            else if (confirm(tr("\u30EA\u30F3\u30AF\u3092\u524A\u9664\u3057\u307E\u3059\u304B\uFF1F"))) {
              state.links[key] = list.filter((x) => x.url !== item.url);
              save();
            }
          })
        );
        box.append(row);
      }
      if (panel === "links")
        box.append(
          button(tr("\uFF0B \u30EA\u30F3\u30AF\u3092\u8FFD\u52A0"), () => {
            if (project(location.pathname) !== key || !rows.some((r) => !r.entry && r.key === key && live(r))) return;
            const input = prompt(tr("URL\uFF08https \u307E\u305F\u306F http\uFF09"))?.trim();
            if (!input) return;
            let u;
            try {
              u = new URL(input);
              if (!/^https?:$/.test(u.protocol) || u.username || u.password)
                throw Error();
            } catch {
              return alert(tr("URL\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044"));
            }
            const name = prompt(tr("\u30EA\u30F3\u30AF\u540D"), u.hostname)?.trim();
            if (name) {
              (state.links[key] ??= []).push({ name, url: u.href });
              save();
            }
          })
        );
      else if (!list.length)
        box.append(
          tr("\u30C1\u30E3\u30C3\u30C8\u540D\u306E\u53F3\u306B\u3042\u308B\u4E38\u3044\u30D4\u30F3\u3092\u62BC\u3059\u3068\u3001\u3053\u3053\u306B\u8868\u793A\u3055\u308C\u307E\u3059\u3002")
        );
    }
    const header2 = title2.closest("header") || title2;
    header2.after(box);
  }
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (!e.isTrusted || !(e.target instanceof Element)) return;
      const t = e.target;
      if (t.closest("pd-folder,pd-create,pd-control,[data-pd-menu]")) return;
      menuRow = void 0;
      const trigger = t.closest(
        '[aria-haspopup=menu],button[data-testid*="options"],button[aria-label*="\u30AA\u30D7\u30B7\u30E7\u30F3"],button[aria-label*="options" i],button[aria-label*="\u9009\u9879"],button[aria-label*="\u9078\u9805"],button[aria-label*="\uC635\uC158"]'
      );
      if (!trigger) return;
      menuRow = rows.find(
        (r) => r.el.contains(trigger) || r.el.parentElement?.contains(trigger) && r.el.parentElement.querySelectorAll("[data-pd-row]").length === 1
      );
      menuTime = Date.now();
    },
    true
  );
  function menu() {
    const r = menuRow;
    if (!r || Date.now() - menuTime > 2500 || !live(r)) return;
    const host = all(document, "[role=menu]").find(
      (x) => x.offsetWidth && !x.querySelector("[data-pd-menu]")
    );
    if (!host) return;
    const b = button(
      !r.entry ? tr("\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u306E\u6574\u7406") : pinned(r.key, r.entry) ? tr("\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u5185\u306E\u56FA\u5B9A\u3092\u89E3\u9664") : tr("\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u5185\u306B\u56FA\u5B9A"),
      () => {
        if (r.entry) like(r);
        else setTimeout(() => organize(r), 0);
        host.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
        );
        b.remove();
      }
    );
    b.dataset.pdMenu = "";
    b.setAttribute("role", "menuitem");
    host.prepend(b);
    menuRow = void 0;
  }
  function missing() {
    for (const extra of all(document, "pd-extra")) extra.remove();
  }
  function render() {
    frame = 0;
    observer2.disconnect();
    try {
      diag.renders++;
      resetView();
      resetFolders();
      const before = rows.filter((r) => !r.entry && !r.layoutOnly);
      nativeRows = findRows();
      rows = resolveIdentities(nativeRows);
      rememberFolderOrder();
      rememberSlots();
      reconcileMoves();
      for (const key of visualOrder.keys()) if (!rows.some((r) => !r.entry && r.key === key)) {
        visualOrder.clear();
        break;
      }
      if (rows.some((r) => r.evidencePending)) window.setTimeout(schedule, 260);
      const current = new Map(rows.filter((x) => !x.entry && !x.layoutOnly).map((x) => [x.el, x.key]));
      if (before.some((r) => current.get(r.el) !== r.key)) {
        document.querySelectorAll("dialog[data-pd-tree][open]").forEach((d) => d.close());
        document.querySelectorAll("[data-pd-menu]").forEach((e) => e.remove());
      }
      const migrated = convertLegacy(rows.filter((r) => !r.layoutOnly), state);
      if (migrated) save(false);
      if (state.pendingPins?.length) {
        const original = state, initialPins = stable([state.pins, state.pendingPins]), copy = structuredClone(state);
        void matchPins(copy, rows).then((changed) => {
          if (changed && original === state && original.pinsTime === copy.pinsTime && initialPins === stable([state.pins, state.pendingPins])) {
            state.pins = copy.pins;
            state.pendingPins = copy.pendingPins;
            save(false);
          }
        });
      }
      const live2 = new Set(rows.map((r) => r.el));
      for (const el of all(document, "[data-pd-row]"))
        if (!live2.has(el)) {
          delete el.dataset.pdRow;
          el.querySelector(":scope>pd-control")?.remove();
        }
      for (const row of rows) control(row);
      missing();
      layout();
      const displayed = state;
      renderFolders(rows, displayed, save, rank, () => state === displayed, nativeRows, displayedFolder);
      view(rows, state, save, moveProjects, armMove, displayedFolder);
      renderAppearance(rows, state);
      const ranked = all(document, "[data-pd-rank],[data-pd-place]");
      const ports = ranked.filter(
        (el) => /auto|scroll/.test(getComputedStyle(el).overflowY)
      );
      for (const el of all(document, "[data-pd-scrollport]"))
        if (!ports.includes(el)) delete el.dataset.pdScrollport;
      for (const el of ports) el.dataset.pdScrollport = "";
      syncPositions([...live2, ...all(document, "pd-extra")]);
      menu();
      tabs();
    } finally {
      observer2.observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: [
          "href",
          "aria-expanded",
          "data-state",
          "aria-current",
          "data-project-id",
          "data-conversation-id",
          "data-thread-id"
        ]
      });
    }
  }
  function schedule() {
    if (!locked && !frame) frame = requestAnimationFrame(render);
  }
  var owned = "pd-control,pd-folder,pd-create,pd-preview,pd-extra,pd-tabs,pd-appearance,pd-undo-toast,[data-pd-menu],[data-pd-tree]";
  var relevant = rootSelector + ", [role=menu],main h1,main h2,main [role=heading]";
  var observer2 = new MutationObserver((records) => {
    if (state) {
      carryMarks(records, rows);
      observer2.takeRecords();
    }
    if (location.pathname !== lastPath) {
      schedule();
      return;
    }
    for (const r of records) {
      const el = r.target instanceof Element ? r.target : r.target.parentElement;
      if (!(el instanceof Element) || el.closest(owned) || el.closest("main article"))
        continue;
      if (r.type === "attributes" && r.attributeName === "data-state" && !el.matches("[role=menu],[aria-expanded],[aria-haspopup]"))
        continue;
      if (el.closest(rootSelector + ", [role=menu]") || project(location.pathname) && el.closest("main")) {
        schedule();
        return;
      }
      for (const n of [...r.addedNodes, ...r.removedNodes]) {
        if (n instanceof Element && !n.matches(owned) && (n.matches(relevant) || n.querySelector(relevant))) {
          schedule();
          return;
        }
      }
    }
  });
  var locked = false;
  function hide() {
    if (locked) return;
    globalThis.closeProjectBoard?.();
    waitingForSidebar.disconnect();
    locked = true;
    observer2.disconnect();
    cancelAnimationFrame(frame);
    frame = 0;
    saveEpoch++;
    dismissNotice();
    for (const d of all(document, "dialog[data-pd-tree][open]")) d.close();
    for (const el of all(document, owned)) el.remove();
    clearMarks();
    clearView();
    for (const kept of [visualOrder, temporaryFolders, folderRank]) kept.clear();
    rows = [];
    nativeRows = [];
    past.length = 0;
    menuRow = void 0;
    state = blank();
    snapshot = structuredClone(state);
  }
  async function resume() {
    const x = await load().catch(() => null);
    if (!x || !locked) return;
    state = x;
    snapshot = structuredClone(x);
    locked = false;
    schedule();
  }
  var running = false;
  var waitingForUnlock = false;
  async function initialState() {
    await initLanguage();
    for (const delay of [0, 250, 750, 2000, 4000]) {
      if (delay) {
        await new Promise(resolve => setTimeout(resolve, delay));
        const status = await request("status").catch(() => null);
        if (status === "locked") {
          waitingForUnlock = true;
          break;
        }
        if (status !== "open") continue;
      }
      try {
        return await load();
      } catch {
        if (await request("status").catch(() => null) === "locked") {
          waitingForUnlock = true;
          break;
        }
      }
    }
    throw Error("Project Dock is locked or unavailable");
  }
  // The two editions use distinct storage. Only one may own a document.
  // Give the ChatGPT-only edition priority during document startup.
  let claimed = false, delayed = false;
  function start() {
    if (running || waitingForUnlock) return;
    if (!claimed) {
      const root = document.documentElement;
      if (!root || root.hasAttribute("data-pd-mounted")) return;
      if (!delayed && (globalThis.browser || chrome).runtime.getManifest().permissions.includes("scripting")) {
        delayed = true;
        setTimeout(start, 100);
        return;
      }
      root.setAttribute("data-pd-mounted", "");
      claimed = true;
    }
    running = true;
    initialState().then((x) => {
      state = x;
      snapshot = structuredClone(x);
      shortcuts(schedule, undo);
      local.get("pdPrefs").then((p) => {
        if (p.pdPrefs) {
          Object.assign(prefs, p.pdPrefs);
          schedule();
        }
      });
      schedule();
      watchIdle();
      window.addEventListener("resize", schedule);
      setInterval(() => {
        if (lastPath !== location.pathname) schedule();
      }, 600);
      browser.storage.onChanged.addListener(async (changes, area) => {
        const fields = changes.pdRevision?.newValue?.changed;
        if (area === "local" && fields?.includes("locked")) return hide();
        if (locked || area !== "local" || !fields || !fields.some((k) => ["pdPrefs", "native3", "visitsCleared"].includes(k)))
          return;
        if (fields.includes("visitsCleared")) resetVisits();
        if (fields.includes("native3") && pendingSaves) await saveQueue;
        const readAt = saveSequence;
        const latest = await local.get(fields.filter((k) => ["pdPrefs", "native3"].includes(k))).catch(() => null);
        if (!latest || locked) return;
        if (fields.includes("pdPrefs") && latest.pdPrefs) {
          Object.assign(prefs, latest.pdPrefs);
          if (!prefs.trackVisits) resetVisits();
          schedule();
        }
        if (fields.includes("native3") && latest.native3 && readAt === saveSequence && !pendingSaves) {
          const received = check(latest.native3);
          if (stable(state) === stable(received)) return;
          state = received;
          if (stable(snapshot) !== stable(state)) {
            const ownUndo = pendingUndo && pendingUndo === undoSignature(state);
            pendingUndo = "";
            visualOrder.clear();
            saveSequence++;
            dismissNotice();
            if (ownUndo) notice(tr("\u5909\u66F4\u3092\u5143\u306B\u623B\u3057\u307E\u3057\u305F"));
            else past.length = 0;
          }
          snapshot = structuredClone(state);
          schedule();
        }
      });
      browser.runtime.onMessage.addListener((msg, _, reply) => {
        if (msg === "openParallel") {
          openBoard();
          reply(Boolean(globalThis.__dockParallel?.open));
          return;
        }
        if (msg === "hasReport") reply(diag.samples.length > 0);
        if (msg === "report") reply(diag);
        if (msg === "diagnostics") reply(diagnostics());
        if (msg === "undo") reply(undo());
        if (msg === "search") {
          search();
          reply(true);
        }
        if (msg === "status")
          reply({
            projects: rows.filter((r) => !r.entry && !r.layoutOnly).length,
            chats: rows.filter((r) => r.entry).length
          });
      });
    }).catch(() => {
      running = false;
    });
  }
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.pdRevision?.newValue?.changed?.includes("open")) {
      waitingForUnlock = false;
      locked ? void resume() : start();
    }
  });
  // The first tab may be hidden behind the installation guide. Firefox can
  // suspend animation frames while hidden, including the first layout pass.
  function foreground() {
    if (document.hidden || document.readyState === "loading" || locked) return;
    if (!running) return start();
    if (!state) return;
    cancelAnimationFrame(frame);
    frame = 0;
    schedule();
  }
  document.addEventListener("visibilitychange", foreground);
  window.addEventListener("pageshow", foreground);
  window.addEventListener("focus", foreground);
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
