import { tr, initLanguage } from "./i18n";
import { keyStore, openSync, publish, derive, salt, envelope } from "./vault";
import { disk, dispatch } from "./disk";
import { reconcileOrder } from "./orderSync";
// A missing remote key is never a deletion. Only an explicit tombstone deletes.
import { check, blank, State, Folder, Appearance } from "./data";
type Entries = Record<string, unknown>;
function entries(s: State) {
  const result: Entries = {};
  s.folders.forEach((folder, index) => {
    result["fd:" + folder.id] = { folder, index };
  });
  for (const [key, id] of Object.entries(s.locations))
    result["loc:" + key] = id;
  for (const [name, id] of Object.entries(s.projectIds || {}))
    result["identity:" + name] = { id };
  for (const [key, value] of Object.entries(s.projectAppearance || {}))
    result["appearance:" + key] = value;
  return result;
}
const stable = (v: unknown) =>
  JSON.stringify(v, (_, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(
          Object.keys(item)
            .sort()
            .map((k) => [k, item[k]]),
        )
      : item,
  );
const same = (a: unknown, b: unknown) => stable(a) === stable(b);
type FolderRecord = {folder: Folder; index:number};
function mergeFolder(local: FolderRecord, remote: FolderRecord, base: FolderRecord): FolderRecord {
  const folder = {} as Record<string, unknown>;
  const l = local.folder as unknown as Record<string, unknown>;
  const r = remote.folder as unknown as Record<string, unknown>;
  const b = base.folder as unknown as Record<string, unknown>;
  for (const k of new Set([...Object.keys(l),...Object.keys(r),...Object.keys(b)])) {
    const value = !same(l[k],b[k]) ? l[k] : r[k];
    if (value !== undefined) folder[k] = value;
  }
  return {folder:folder as unknown as Folder,index:local.index !== base.index ? local.index : remote.index};
}
async function reconcile() {
  const local = await disk.get([
    "native3",
    "folderBase",
    "syncPins",
    "encryptedReady",
  ]);
  const current = check(structuredClone((local.native3 as State) ?? blank()));
  const base: Entries = local.native3
    ? ((local.folderBase as Entries) ?? {})
    : {};
  const here = entries(current);
  const key = await keyStore();
  if (!key) return -2;
  const raw = await chrome.storage.sync.get(null);
  if (!raw.v110 && local.encryptedReady)
    throw Error("Waiting for encrypted data");
  const remote = await openSync(raw, key);
  const patch: Entries = {},
    merged: Entries = {};
  for (const k of new Set([
    ...Object.keys(remote),
    ...Object.keys(base),
    ...Object.keys(here),
  ])) {
    const identity = k.startsWith("identity:");
    if (!k.startsWith("fd:") && !k.startsWith("loc:") && !identity && !k.startsWith("appearance:")) continue;
    const changed = !same(here[k], base[k]);
    let value = changed
      ? (here[k] ?? null)
      : remote[k] === undefined
        ? here[k]
        : remote[k];
    // A deletion wins over simultaneous modifications of an existing folder.
    // A later explicit restore can recreate it once deletion has been observed.
    if (k.startsWith("fd:") && base[k]) {
      if (remote[k] === null || here[k] === undefined) value = null;
      else if (here[k] && remote[k]) value = mergeFolder(here[k] as FolderRecord, remote[k] as FolderRecord, base[k] as FolderRecord);
    }
    // A conflicting name-to-ID association is unsafe; never pick one by recency.
    if (identity && here[k] && remote[k] && !same(here[k], remote[k]))
      value = { id: null };
    if (value != null) merged[k] = value;
    if (value !== undefined && !same(value, remote[k])) patch[k] = value;
  }
  const list: { folder: Folder; index: number }[] = [];
  const locations: Record<string, string> = {};
  const projectIds: Record<string, string | null> = {};
  const projectAppearance: Record<string, Appearance> = {};
  for (const [k, v] of Object.entries(merged)) {
    if (k.startsWith("fd:")) {
      const item = v as { folder: Folder; index: number };
      if (item.folder.id !== k.slice(3) || !Number.isInteger(item.index))
        throw Error("Invalid folder");
      list.push(structuredClone(item));
    } else if (k.startsWith("identity:")) {
      const id = (v as { id: string | null })?.id;
      if (id !== null && typeof id !== "string") throw Error("Invalid identity");
      projectIds[k.slice("identity:".length)] = id;
    } else if (k.startsWith("appearance:")) {
      projectAppearance[k.slice("appearance:".length)] = v as Appearance;
    } else locations[k.slice(4)] = v as string;
  }
  list.sort(
    (a, b) => a.index - b.index || a.folder.id.localeCompare(b.folder.id),
  );
  const folders = list.map((item) => item.folder);
  // Repair only references to a folder that is explicitly deleted. A partial
  // or otherwise malformed envelope is not interpreted as a deletion.
  const byId = new Map(folders.map(f => [f.id,f]));
  function survivingParent(id:string):string {
    const seen = new Set<string>();
    while (id && !byId.has(id)) {
      if (seen.has(id)) return "";
      seen.add(id);
      if (patch["fd:"+id] !== null && remote["fd:"+id] !== null) throw Error("Missing folder");
      const prior = (here["fd:"+id] ?? base["fd:"+id]) as FolderRecord | undefined;
      id = prior?.folder.parent || "";
    }
    return id;
  }
  for (const f of folders) {
    const parent = survivingParent(f.parent);
    if (parent !== f.parent) f.parent = parent;
  }
  for (const [key,id] of Object.entries(locations)) {
    const target = survivingParent(id);
    if (target !== id) {
      if (target) locations[key] = target; else delete locations[key];
      patch["loc:"+key] = target || null;
    }
  }
  // Two independent legal moves can form a cycle. Break it deterministically
  // without deleting a folder or project; keep the old tree in local history.
  for (const f of folders) {
    const path:string[] = [];
    let id = f.id;
    while (id) {
      if (path.includes(id)) {
        const first = path.slice(path.indexOf(id)).sort()[0];
        byId.get(first)!.parent = "";
        break;
      }
      path.push(id);
      id = byId.get(id)!.parent;
    }
  }
  for (const [index,item] of list.entries()) {
    item.index = index;
    const key = "fd:" + item.folder.id;
    if (!same(item,remote[key])) patch[key] = item;
    else delete patch[key];
  }
  // Wait for the remaining keys if Chrome delivers a tree in several events.
  const next = check({ ...current, folders, locations,
    ...(current.projectIds || Object.keys(projectIds).length ? { projectIds } : {}),
    ...(current.projectAppearance || Object.keys(projectAppearance).length ? { projectAppearance } : {}),
  });
  const orderPatch: Entries = {};
  const ordered = { ...next };
  let orderOK = true;
  try {
    await reconcileOrder(ordered, remote, orderPatch, local.syncPins === true);
  } catch {
    orderOK = false;
  }
  const latest = (await disk.get("native3")).native3;
  if (!same(latest, local.native3)) return reconcileLater();
  if (!orderOK) throw Error("Sync incomplete");
  if (!raw.v110 || Object.keys(patch).length || Object.keys(orderPatch).length)
    await publish(raw, { ...remote, ...patch, ...orderPatch }, key);
  Object.assign(next, ordered);
  const updated: Entries = {};
  if (!local.encryptedReady) updated.encryptedReady = true;
  updated.syncSalt = key.salt;
  if (!same(base, entries(next))) updated.folderBase = entries(next);
  if (!same(current, next)) {
    updated.folderBackup = current;
    updated.native3 = next;
  }
  if (Object.keys(updated).length) {
    if (!same((await disk.get("native3")).native3, local.native3))
      return reconcileLater();
    await disk.set(updated);
  }
  if (!orderOK) throw Error("Order sync pending");
  return folders.length;
}
// Explicit setup and stop are serialized with reconciliation. Absence of data
// never resets the sync base unless the user explicitly starts a new sync.
async function setupSync(arg: {mode:string; password:string}) {
  const {mode,password} = arg || {};
  if (!["enable","join"].includes(mode) || typeof password !== "string" ||
      Array.from(password.trim()).length < 4 || password.length > 512) throw Error("Password");
  const current = await disk.get(["native3","syncSalt","folderBase"]);
  const raw = await chrome.storage.sync.get(null);
  const box = envelope(raw);
  if (mode === "join" && !box) return "missing";
  if (mode === "enable" && box) return "existing";
  if (mode === "enable" && await keyStore()) return "key";
  const key = await derive(password, box?.salt ?? salt());
  await openSync(raw, key);
  // Chrome may deliver data while deriving the key. Do not overwrite it.
  if (!same(raw, await chrome.storage.sync.get(null))) throw Error("Sync changed");
  if (mode === "enable" || current.syncSalt !== key.salt) {
    await disk.set({
      encryptedReady: mode === "join",
      syncSalt: key.salt,
      // Joining an unrelated sync group: remote data wins for overlapping IDs;
      // non-overlapping local settings are still retained.
      folderBase: mode === "enable" ? {} : entries(check(structuredClone((current.native3 as State) ?? blank()))),
    });
  }
  await keyStore(key);
  return await reconcile().catch(() => null);
}
function reconcileLater(): number {
  void queue();
  return -1;
}
let tail: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>) {
  const work = tail.then(fn, fn);
  tail = work.catch(() => null);
  return work;
}
function queue() {
  return serial(reconcile).catch(() => null);
}
async function badge(state: unknown) {
  if (!chrome.action) return;
  await initLanguage();
  const text = state === "open" ? "" : state === "locked" ? "LOCK" : "!";
  await chrome.action.setBadgeBackgroundColor({ color: "#6345C6" });
  await chrome.action.setBadgeText({ text });
  await chrome.action.setTitle({
    title:
      text === "LOCK"
        ? tr("Project Dock ｜ ロックを解除")
        : text
          ? tr("Project Dock ｜ 設定を確認")
          : tr("Project Dock ｜ 使い方・同期設定"),
  });
}
function init() {
  serial(() => dispatch("status", undefined, true)).then(
    (s) => {
      void badge(s);
      if (s === "open") void queue();
    },
    () => void badge("error"),
  );
}
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install")
    void chrome.tabs.create({ url: chrome.runtime.getURL("guide.html") });
  init();
});
chrome.runtime.onStartup.addListener(init);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync") void queue();
});
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message === "syncFolders") {
    queue().then(reply);
    return true;
  }
  if (!message?.localVault) return;
  const internal =
    sender.id === chrome.runtime.id &&
    sender.url?.startsWith(chrome.runtime.getURL("")) === true;
  const { localVault: op, arg } = message;
  serial<unknown>(() => {
    if (internal && op === "setupSync") return setupSync(arg);
    if (internal && op === "stopSync") return keyStore(null).then(() => true);
    return dispatch(op, arg, internal);
  }).then(
    (value) => {
      reply({ ok: true, value });
      if (
        op === "unlock" ||
        op === "status" ||
        op === "protect" ||
        op === "auto"
      )
        void badge(op === "status" ? value : "open");
      if (
        op === "unlock" ||
        ((op === "undoState" || op === "saveState" || op === "restoreState") && !!value) ||
        (op === "set" && (arg.native3 || "syncPins" in arg))
      )
        void queue();
    },
    () => reply({ ok: false }),
  );
  return true;
});
