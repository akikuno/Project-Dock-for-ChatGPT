import { local, request } from "./local";
import { validIcon } from "./emoji";
export type Entry = { name: string; url: string };
export type Folder = {
  id: string;
  name: string;
  parent: string;
  closed: boolean;
  starred?: boolean;
  color?: string;
  emoji?: string;
  legacy?: string;
  showLegacy?: boolean;
};
export type Appearance = { emoji?: string; color?: string };
export type State = {
  projectAppearance?: Record<string, Appearance>;
  aliases?: Record<string, string>;
  projectIds?: Record<string, string | null>;
  hidden?: Record<string, string>;
  pinsTime?: number;
  pendingPins?: string[];
  orderTime?: number;
  starsTime?: number;
  folders: Folder[];
  locations: Record<string, string>;
  parents: Record<string, string>;
  folded: string[];
  stars: string[];
  order: string[];
  pins: Record<string, Entry[]>;
  links: Record<string, Entry[]>;
};
export const blank = (): State => ({
  folders: [],
  locations: {},
  parents: {},
  folded: [],
  stars: [],
  order: [],
  pins: {},
  links: {},
});
export function project(path: string) {
  const m = path.match(/^\/g\/(g-p-[\w-]+)\/project\/?$/);
  return m ? "p:" + m[1] : "";
}
export const chatId = (url: string) =>
  url.match(/\/c\/([\w-]+)\/?(?:[?#].*)?$/)?.[1];
export function check(x: State) {
  for (const t of [x.orderTime, x.starsTime, x.pinsTime])
    if (t !== undefined && (!Number.isSafeInteger(t) || t < 0)) throw Error();
  if (
    x.projectIds !== undefined &&
    (!x.projectIds || typeof x.projectIds !== "object" ||
      Array.isArray(x.projectIds) ||
      Object.entries(x.projectIds).some(([name, id]) =>
        !/^n:.+$/.test(name) || (id !== null && (typeof id !== "string" || !/^p:[\w-]+$/.test(id)))))
  ) throw Error("Invalid project identity");
  if (x.projectAppearance !== undefined) {
    const map = x.projectAppearance;
    if (!map || typeof map !== "object" || Array.isArray(map)) throw Error("Invalid appearance map");
    for (const [key, value] of Object.entries(map)) {
      if (!/^(p|n):.+$/.test(key) || !value || typeof value !== "object" ||
          Array.isArray(value) || Object.keys(value).some(k => k !== "emoji" && k !== "color") ||
          (!value.emoji && !value.color) ||
          (value.emoji !== undefined && !validIcon(value.emoji)) ||
          (value.color !== undefined && (typeof value.color !== "string" || !/^#[0-9a-f]{6}$/i.test(value.color))))
        throw Error("Invalid project appearance");
    }
  }
  for (const map of [x.aliases, x.hidden])
    if (
      map !== undefined &&
      (!map ||
        typeof map !== "object" ||
        Array.isArray(map) ||
        Object.entries(map).some(
          ([k, v]) => !/^(p|n):.+/.test(k) || typeof v !== "string",
        ))
    )
      throw Error();
  if (
    x.pendingPins !== undefined &&
    (!Array.isArray(x.pendingPins) ||
      x.pendingPins.some(
        (v) => typeof v !== "string" || !/^[0-9a-f]{64}$/.test(v),
      ))
  )
    throw Error();
  x.folders ??= [];
  x.locations ??= {};
  if (
    !Array.isArray(x.folders) ||
    typeof x.locations !== "object" ||
    Array.isArray(x.locations)
  )
    throw Error();
  const ids = new Set<string>();
  for (const f of x.folders) {
    if (
      !f ||
      typeof f.id !== "string" ||
      !/^f-[a-zA-Z0-9-]+$/.test(f.id) ||
      ids.has(f.id) ||
      typeof f.name !== "string" ||
      !f.name.trim() ||
      typeof f.parent !== "string" ||
      typeof f.closed !== "boolean"
    )
      throw Error();
    if (f.starred !== undefined && typeof f.starred !== "boolean") throw Error("Invalid folder star");
    if (
      f.legacy !== undefined &&
      (typeof f.legacy !== "string" || !/^(p|n):.+/.test(f.legacy))
    )
      throw Error();
    if (f.emoji !== undefined && f.emoji !== "" && !validIcon(f.emoji))
      throw Error();
    if (f.color !== undefined && !/^#[0-9a-f]{6}$/i.test(f.color))
      throw Error();
    ids.add(f.id);
  }
  for (const f of x.folders) {
    let parent = f.parent;
    const seen = new Set([f.id]);
    while (parent) {
      if (seen.has(parent) || !ids.has(parent)) throw Error();
      seen.add(parent);
      parent = x.folders.find((x) => x.id === parent)!.parent;
    }
  }
  for (const [k, v] of Object.entries(x.locations))
    if (!/^(p|n):.+/.test(k) || !ids.has(v)) throw Error();
  x.parents ??= {};
  x.folded ??= [];
  if (typeof x.parents !== "object" || Array.isArray(x.parents)) throw Error();
  for (const [key, value] of Object.entries(x.parents)) {
    if (
      !/^(p|n):.+/.test(key) ||
      typeof value !== "string" ||
      !/^(p|n):.+/.test(value)
    )
      throw Error();
    const seen = new Set<string>();
    for (let k = key; k; k = x.parents[k]) {
      if (seen.has(k)) throw Error();
      seen.add(k);
    }
  }
  for (const list of [x.stars, x.order, x.folded])
    if (
      !Array.isArray(list) ||
      list.some((k) => typeof k !== "string" || !/^(p|n):.+/.test(k))
    )
      throw Error();
  for (const map of [x.pins, x.links]) {
    if (!map || typeof map !== "object" || Array.isArray(map)) throw Error();
    for (const [key, arr] of Object.entries(map)) {
      if (!/^(p|n):.+/.test(key) || !Array.isArray(arr)) throw Error();
      for (const item of arr) {
        if (typeof item.name !== "string" || typeof item.url !== "string")
          throw Error();
        const u = new URL(item.url);
        if (
          !/^https?:$/.test(u.protocol) ||
          u.username ||
          u.password ||
          (map === x.pins &&
            (u.origin !== "https://chatgpt.com" || !chatId(u.href)))
        )
          throw Error();
      }
    }
  }
  return x;
}
export function migrate(old: any[]) {
  const state = blank();
  for (const section of old)
    for (const p of section.projects) {
      const u = new URL(p.url),
        key = project(u.pathname);
      if (!key || u.origin !== "https://chatgpt.com") continue;
      if (p.star) state.stars.push(key);
      state.order.push(key);
      for (const tab of p.tabs)
        for (const { name, url } of tab.items) {
          const map = tab.id === "pins" ? state.pins : state.links;
          (map[key] ??= []).push({ name, url });
        }
    }
  return check(state);
}
export async function load() {
  const { native3, sections } = await local.get(["native3", "sections"]);
  return native3
    ? check(native3 as State)
    : Array.isArray(sections)
      ? migrate(sections)
      : blank();
}
