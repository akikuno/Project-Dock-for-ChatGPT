import { State, Entry, project } from "./data";
import { Row, rootSelector } from "./discover";

// A title-only native row can disclose its stable project ID when expanded.
// Only a deliberate recovery action can migrate legacy title-keyed data.
export function recoverLegacy(s: State, old: string, id: string) {
  if (!/^n:.+$/.test(old) || !/^p:[\w-]+$/.test(id) || (s.projectIds?.[old] !== undefined && s.projectIds[old] !== id)) return false;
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
    const rejected: Entry[] = [];
    for (const item of [...(map[id] || []), ...map[old]]) {
      const owner = map === s.pins ? new URL(item.url).pathname.match(/^\/g\/(g-p-[\w-]+)\/c\//)?.[1] : undefined;
      if (owner && "p:" + owner !== id) { rejected.push(item); continue; }
      if (!byUrl.has(item.url)) byUrl.set(item.url, item);
    }
    map[id] = [...byUrl.values()];
    if (rejected.length) map[old] = rejected; else delete map[old];
    changed = true;
  }
  if (changed) (s.projectIds ??= {})[old] = id;
  return changed;
}

// Historical name-to-ID associations are recovery hints, not identity evidence.
// Keep no persistent fallback from a project title to an ID.
const continuity = new WeakMap<HTMLElement, {id: string; name: string}>();
const unresolved = new WeakMap<HTMLElement,string>();
const evidence = new WeakMap<HTMLElement,{id:string;name?:string;at:number}>();
// Short-lived display-only continuity on the same verified project route.
// Never used for a pin, alias, star, drag write, or any persistent identity.
type VisualHint = {id:string; name:string; section?:number; el:HTMLElement; at:number};
const sidebarHints = new WeakMap<Element,Map<string,VisualHint>>();
function rememberVisual(row:Row) {
  const root=row.el.closest(rootSelector);
  if (!root || !row.nameKey || !row.key.startsWith("p:")) return;
  let map=sidebarHints.get(root);
  if (!map) sidebarHints.set(root,map=new Map());
  map.set(row.nameKey,{id:row.key,name:row.nameKey,section:row.section,el:row.el,at:performance.now()});
}
let activeLayout: {id:string;name:string;section?:number} | undefined;
let layoutIntent: (typeof activeLayout & {at:number}) | undefined;
export function noteLayoutIntent(row?:Row, visible:Row[] = []) {
  if (row) for (const r of visible) if (!r.entry && !r.layoutOnly && r.el.isConnected) rememberVisual(r);
  const known = row && continuity.get(row.el);
  layoutIntent = row && known && row.nameKey === known.name && row.key === known.id
    ? {id:known.id,name:known.name,section:row.section,at:performance.now()} : undefined;
}

export function resolveIdentities(rows: Row[]): Row[] {
  const heads = rows.filter(r => !r.entry);
  const groups = new Map<string, Row[]>();
  for (const r of heads) {
    if (!r.nameKey) continue;
    const group = groups.get(r.nameKey) || [];
    group.push(r); groups.set(r.nameKey, group);
  }
  const active = project(location.pathname) ||
    (location.pathname.match(/^\/g\/(g-p-[\w-]+)\/c\/[\w-]+\/?$/)?.[1] ? "p:"+location.pathname.split("/")[2] : "");
  if (!active || activeLayout?.id !== active) activeLayout = undefined;
  if (layoutIntent && performance.now()-layoutIntent.at>2500) layoutIntent=undefined;
  if (active && layoutIntent?.id === active) {
    activeLayout = layoutIntent;
    layoutIntent = undefined;
  }
  // Child URLs can remain from the previous render. Direct native IDs are
  // authoritative; inferred membership must be unambiguous and stable.
  const observed = heads.map(r=>({row:r,key:r.key}));
  for (const row of heads) {
    if (!row.inferred || !row.key.startsWith("p:")) { evidence.delete(row.el); continue; }
    const conflict = observed.some(x=>x.row!==row && x.key===row.key &&
      (x.row.section===row.section || x.row.nameKey!==row.nameKey));
    const previous = evidence.get(row.el);
    if (conflict || !previous || previous.id!==row.key || previous.name!==row.nameKey) {
      evidence.set(row.el,{id:row.key,name:row.nameKey,at:performance.now()});
      row.evidencePending = !conflict;
      row.key = row.nameKey || "n:";
    } else if (performance.now()-previous.at < 250) {
      row.evidencePending = true;
      row.key = row.nameKey || "n:";
    }
  }
  const confirmed = heads.filter(r=>r.key.startsWith("p:"));
  const current = confirmed.filter(r=>r.key===active);
  if (current.length===1 && current[0].nameKey && groups.get(current[0].nameKey)?.length===1)
    activeLayout = {id:active,name:current[0].nameKey,section:current[0].section};
  for (const r of heads) {
    if (r.key.startsWith("p:")) {
      continuity.set(r.el, {id: r.key, name: r.nameKey || ""});
      if (groups.get(r.nameKey || "")?.length===1) rememberVisual(r);
      continue;
    }
    const prior = continuity.get(r.el);
    const members = rows.filter(x => x.entry && x.owner === r);
    // A previously verified, unchanged native node may keep its visual position
    // when collapsed. Never use this continuity hint for any private content,
    // edits, search results, or attribution of chats.
    const closed = r.el.ariaExpanded !== "true" && !members.length;
    const root = r.el.closest(rootSelector);
    const replacement = root && sidebarHints.get(root)?.get(r.nameKey || "");
    const replacementId = closed && replacement && replacement.section===r.section &&
      replacement.el !== r.el && !replacement.el.isConnected &&
      !confirmed.some(x=>x.key===replacement.id) ? replacement.id : undefined;
    const hint = prior && prior.name === r.nameKey && !confirmed.some(x=>x.key===prior.id) &&
      (closed || prior.id===active)
      ? prior.id
      : activeLayout && activeLayout.name===r.nameKey && activeLayout.section===r.section &&
        !confirmed.some(x=>x.key===activeLayout!.id) ? activeLayout.id : replacementId;
    if (hint && groups.get(r.nameKey || "")?.length === 1) {
      r.key = hint;
      continuity.set(r.el,{id:hint,name:r.nameKey || ""});
      rememberVisual(r); // layout only: never use this hint to authorize edits
      r.layoutOnly = true;
    } else {
      continuity.delete(r.el);
      // A neutral, in-memory layout slot keeps the native row and folder creation
      // usable. It is never written to settings or used to load private metadata.
      if (!unresolved.has(r.el)) unresolved.set(r.el, "u:" + crypto.randomUUID());
      r.key = unresolved.get(r.el)!;
      r.layoutOnly = true;
    }
  }
  const reliable = new Set(heads.filter(r => r.key.startsWith("p:") && !r.layoutOnly));
  for (const r of rows) {
    if (!r.entry || !r.owner || !reliable.has(r.owner)) continue;
    if (r.key.startsWith("n:")) r.key = r.owner.key;
  }
  return rows.filter(r => !r.entry || (r.key.startsWith("p:") &&
    (!r.owner || (reliable.has(r.owner) && r.owner.key === r.key))));
}
export function hasLegacy(s: State, name: string, id: string) {
  if (!/^n:.+$/.test(name) || (s.projectIds?.[name] !== undefined && s.projectIds[name] !== id)) return false;
  return [s.locations,s.aliases,s.hidden,s.projectAppearance,s.pins,s.links].some(m => m && Object.hasOwn(m,name)) ||
    [s.stars,s.order,s.folded].some(list => list.includes(name));
}
