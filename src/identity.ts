import { State, Entry } from "./data";
import { Row } from "./discover";

// A title-only native row can disclose its stable project ID when expanded.
// Keep the confirmed association in encrypted settings so that collapsing,
// reloading, and syncing never detach the project from its folder.
function promote(s: State, old: string, id: string) {
  let changed = false;
  for (const map of [s.locations, s.aliases, s.hidden]) {
    if (!map || !Object.hasOwn(map, old)) continue;
    // Prefer an existing ID-based value. The pre-edit state is saved in history.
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
  for (const key of ["stars", "order", "folded"] as const) {
    if (!s[key].includes(old)) continue;
    s[key] = [...new Set(s[key].map(k => k === old ? id : k))];
    if (key !== "folded") {
      const stamp = key === "stars" ? "starsTime" : "orderTime";
      s[stamp] = Math.max(Date.now(), (s[stamp] || 0) + 1);
    }
    changed = true;
  }
  for (const map of [s.pins, s.links]) {
    if (!Object.hasOwn(map, old)) continue;
    const byUrl = new Map<string, Entry>();
    for (const item of [...(map[id] || []), ...map[old]])
      if (!byUrl.has(item.url)) byUrl.set(item.url, item);
    map[id] = [...byUrl.values()];
    delete map[old];
    changed = true;
  }
  return changed;
}

export function resolveIdentities(rows: Row[], s: State, previous: Row[] = []): boolean {
  const groups = new Map<string, Row[]>();
  let changed = false;
  for (const r of rows) {
    if (r.entry || !r.nameKey || r.nameKey === "n:") continue;
    const group = groups.get(r.nameKey) || [];
    group.push(r);
    groups.set(r.nameKey, group);
  }
  for (const [name, group] of groups) {
    const before = s.projectIds?.[name];
    const ids = new Set(group.filter(r=>r.key.startsWith("p:")).map(r=>r.key));
    // Never guess from a title shared by distinct project rows.
    if (ids.size > 1 || (before && ids.size === 1 && !ids.has(before))) {
      if (before !== null && (before !== undefined || group.some(r=>r.fallbackKey))) {
        (s.projectIds ??= {})[name] = null;
        changed = true;
      }
      continue;
    }
    if (group.length !== 1 || before === null) continue;
    const head = group[0];
    const prior = previous.filter(r => !r.entry && r.nameKey === name);
    // A native row can also be replaced by a real project link on selection.
    // Require the same row or its immediate native wrapper, not just a name.
    const directTransition = prior.length === 1 && !!prior[0].fallbackKey &&
      (prior[0].el === head.el ||
        (prior[0].nativeParent === head.el.parentElement &&
          !!head.el.parentElement && !head.el.parentElement.matches("nav,aside,[role=navigation]")));
    if (!head.fallbackKey && before !== head.key && !directTransition) continue;
    const id = head.key.startsWith("p:") ? head.key : before;
    if (!id || !/^p:[\w-]+$/.test(id)) continue;
    if (before === undefined) {
      (s.projectIds ??= {})[name] = id;
      changed = true;
    }
    // Reconcile synced old name keys as well as local ones.
    if (promote(s, name, id)) changed = true;
    head.key = id;
    for (const r of rows)
      if (r.entry && r.owner === head && r.key === name) r.key = id;
  }
  return changed;
}
