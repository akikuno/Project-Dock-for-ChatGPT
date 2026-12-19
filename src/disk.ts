import { seal, unseal, derive, salt, Key } from "./vault";
import { State, blank, check, migrate } from "./data";
import { backup, renew } from "./history";
type Data = Record<string, any>;
type Box = Awaited<ReturnType<typeof seal>> & { device?: CryptoKey };
const sessionID = "pdLocalKey";
function record(box?: Box, expected?: Box): Promise<Box | undefined> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("ProjectDockEncrypted", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("vault");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction("vault", box ? "readwrite" : "readonly", {
          durability: "strict",
        });
      const store = tx.objectStore("vault");
      const r = store.get("current");
      // Compare and replace within one transaction. Reject stale workers or an altered record.
      if (box)
        r.onsuccess = () => {
          if (JSON.stringify(r.result) !== JSON.stringify(expected)) {
            tx.abort();
            return;
          }
          store.put(box, "current");
        };
      tx.oncomplete = () => {
        db.close();
        resolve(box ?? r.result);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
let cache: { key: Key; data: Data; box: Box } | undefined;
async function deviceKey(): Promise<Key> {
  return {
    salt: salt(),
    key: await crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    ),
  };
}
async function open() {
  if (cache) return cache;
  let box = await record();
  if (!box) {
    if ((await chrome.storage.local.get("pdEnrolled")).pdEnrolled)
      throw Error("Missing vault");
    const old = await legacy(),
      data = structuredClone(old);
    data.native3 = check(
      data.native3 ??
        (Array.isArray(data.sections) ? migrate(data.sections) : blank()),
    );
    const key = await deviceKey();
    const created = { ...(await seal(data, key, "local")), device: key.key };
    await record(created);
    box = await record();
    if (
      !box?.device ||
      JSON.stringify(
        await unseal(box, { salt: box.salt, key: box.device }, "local"),
      ) !== JSON.stringify(data)
    )
      throw Error("Verification failed");
  }
  let key: Key;
  if (box.device) key = { key: box.device, salt: box.salt };
  else {
    const session = (await chrome.storage.session.get(sessionID))[sessionID] as
      string | undefined;
    if (!session) throw Error("Locked");
    key = {
      salt: box.salt,
      key: await crypto.subtle.importKey(
        "raw",
        Uint8Array.from(atob(session), (c) => c.charCodeAt(0)),
        "AES-GCM",
        false,
        ["encrypt", "decrypt"],
      ),
    };
  }
  const data = await unseal(box, key, "local");
  check(data.native3);
  await finishMigration(data);
  cache = { key, data, box };
  return cache;
}
async function legacy() {
  const data = await chrome.storage.local.get(null);
  delete data.pdLanguage;
  delete data.pdRevision;
  delete data.pdEnrolled;
  return data as Data;
}
async function notify(changed: string[]) {
  await chrome.storage.local.set({
    pdEnrolled: true,
    pdRevision: { id: crypto.randomUUID(), changed },
  });
}
async function finishMigration(data: Data) {
  // Remove only verified copies. Never discard divergent legacy data.
  await chrome.storage.local.set({ pdEnrolled: true });
  const old = await legacy();
  const names = Object.keys(old);
  if (names.length) {
    for (const name of names) {
      if (name === "native3" && old[name]) check(old[name]);
      if (JSON.stringify(data[name]) !== JSON.stringify(old[name]))
        throw Error("Migration conflict");
    }
    await chrome.storage.local.remove(names);
  }
  if (Object.keys(await legacy()).length) throw Error("Incomplete migration");
}
function valid(password: string) {
  if (
    typeof password !== "string" ||
    Array.from(password.trim()).length < 4 ||
    password.length > 512
  )
    throw Error("Password");
}
async function remember(key: Key) {
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", key.key));
  await chrome.storage.session.set({
    [sessionID]: btoa(String.fromCharCode(...raw)),
  });
  raw.fill(0);
}
async function unlock(password: string) {
  valid(password);
  const box = await record();
  if (!box || box.device) throw Error();
  const key = await derive(password, box.salt, true);
  const data = await unseal(box, key, "local");
  check(data.native3);
  await finishMigration(data);
  await remember(key);
  cache = undefined;
  await open();
  await notify(["open"]);
  return true;
}
async function changeMode(password: string, automatic: boolean) {
  valid(password);
  const current = await open();
  if (automatic === !!current.box.device) throw Error();
  if (automatic)
    await unseal(
      current.box,
      await derive(password, current.box.salt),
      "local",
    );
  const key = automatic
    ? await deviceKey()
    : await derive(password, salt(), true);
  const next: Box = await seal(current.data, key, "local");
  if (automatic) next.device = key.key;
  if (
    JSON.stringify(await unseal(next, key, "local")) !==
    JSON.stringify(current.data)
  )
    throw Error();
  await record(next, current.box);
  cache = undefined;
  if (automatic) await chrome.storage.session.remove(sessionID);
  else await remember(key);
  await open();
  return true;
}
export async function status() {
  if (cache) return "open";
  const present = await record();
  if (
    present &&
    !present.device &&
    !(await chrome.storage.session.get(sessionID))[sessionID]
  )
    return "locked";
  await open();
  return "open";
}
export const disk = {
  async get(keys: string | string[]) {
    const { data } = await open();
    return structuredClone(
      Object.fromEntries(
        (Array.isArray(keys) ? keys : [keys])
          .filter((k) => Object.hasOwn(data, k))
          .map((k) => [k, data[k]]),
      ),
    ) as Data;
  },
  async clearVisits() {
    const current = await open();
    const data = Object.fromEntries(Object.entries(current.data).filter(([k]) => !k.startsWith("visit:")));
    const encrypted: Box = await seal(data, current.key, "local");
    if (current.box.device) encrypted.device = current.box.device;
    await record(encrypted, current.box);
    current.box = encrypted;
    current.data = data;
    await notify(["visitsCleared"]);
  },
  async set(values: Data) {
    const current = await open(),
      old = current.data;
    const data = { ...old, ...structuredClone(values) };
    const changed = Object.keys(values).filter(
      (k) => JSON.stringify(data[k]) !== JSON.stringify(old[k]),
    );
    if (!changed.length) return;
    if (changed.includes("native3")) {
      check(data.native3);
      data.history = backup(old.native3, old.history ?? []);
    }
    const encrypted: Box = await seal(data, current.key, "local");
    if (current.box.device) encrypted.device = current.box.device;
    await record(encrypted, current.box);
    current.box = encrypted;
    current.data = data;
    const signal = changed.filter((k) =>
      ["native3", "pdPrefs", "syncPins"].includes(k),
    );
    if (signal.length) await notify(signal);
  },
};
export async function dispatch(op: string, arg: any, internal: boolean) {
  if (op === "status") return status();
  if (internal && op === "unlock") return unlock(arg);
  if (internal && op === "automatic") return !!(await open()).box.device;
  if (internal && (op === "protect" || op === "auto"))
    return changeMode(arg, op === "auto");
  // Compare-and-set while the worker queue is serialized. Reject stale undo requests
  // instead of overwriting another tab or incoming sync. Timestamps are renewed here.
  if (op === "saveState") {
    if (!arg?.expected || !arg?.next) throw Error("Invalid save");
    const current = (await disk.get("native3")).native3 as State;
    const canonical = (value: unknown) => JSON.stringify(value, (_, item) =>
      item && typeof item === "object" && !Array.isArray(item)
        ? Object.fromEntries(Object.keys(item).sort().map(k => [k,item[k]])) : item);
    if (canonical(check(structuredClone(current))) !== canonical(check(structuredClone(arg.expected)))) return false;
    const next = check(structuredClone(arg.next as State));
    await disk.set({native3: next});
    return true;
  }
  if (internal && op === "restoreState") {
    if (!arg?.expected || !arg?.next) throw Error("Invalid restore");
    const current = (await disk.get("native3")).native3 as State;
    const canonical = (value: unknown) => JSON.stringify(value, (_, item) =>
      item && typeof item === "object" && !Array.isArray(item)
        ? Object.fromEntries(Object.keys(item).sort().map(k => [k,item[k]])) : item);
    if (canonical(current) !== canonical(arg.expected)) return false;
    const next = check(structuredClone(arg.next as State));
    renew(next, current);
    await disk.set({native3:next, previousImport:current});
    return next;
  }
  if (op === "undoState") {
    if (!arg || !arg.expected || !arg.previous) throw Error("Invalid undo");
    const current = (await disk.get("native3")).native3 as State;
    const stable = (value: unknown) => JSON.stringify(value, (_, item) =>
      item && typeof item === "object" && !Array.isArray(item)
        ? Object.fromEntries(Object.keys(item).sort().map(k => [k, item[k]])) : item);
    if (stable(current) !== stable(arg.expected)) return false;
    const next = check(structuredClone(arg.previous as State));
    const changed = {
      orderTime: stable(next.order) !== stable(current.order),
      starsTime: stable(next.stars) !== stable(current.stars),
      pinsTime: stable([next.pins, next.pendingPins]) !== stable([current.pins, current.pendingPins]),
    };
    for (const key of ["orderTime", "starsTime", "pinsTime"] as const) {
      if (changed[key]) next[key] = Math.max(Date.now(), (current[key] || 0) + 1);
      else if (current[key] === undefined) delete next[key];
      else next[key] = current[key];
    }
    await disk.set({native3: next});
    return true;
  }
  if (internal && op === "clearVisits") return disk.clearVisits();
  if (internal && op === "setPref") {
    if (!arg || !["compact", "auto", "trackVisits"].includes(arg.key) || typeof arg.value !== "boolean") throw Error();
    const { pdPrefs } = await disk.get("pdPrefs");
    await disk.set({ pdPrefs: { ...pdPrefs, [arg.key]: arg.value } });
    return true;
  }
  const allowed = (k: string) =>
    ["native3", "sections", "pdPrefs"].includes(k) ||
    k.startsWith("visit:") ||
    (internal && ["syncPins", "previousImport", "history"].includes(k));
  if (op === "get" && (Array.isArray(arg) ? arg : [arg]).every(allowed)) {
    const keys: string[] = Array.isArray(arg) ? arg : [arg];
    if (!internal && keys.some(k => k.startsWith("visit:")) && !(await disk.get("pdPrefs")).pdPrefs?.trackVisits)
      return disk.get(keys.filter(k => !k.startsWith("visit:")));
    return disk.get(arg);
  }
  if (
    op === "set" &&
    arg &&
    Object.keys(arg).every(
      (k) => allowed(k) && !["sections", "history"].includes(k),
    )
  ) {
    const visitKeys = Object.keys(arg).filter(k => k.startsWith("visit:"));
    if (visitKeys.length && !internal) {
      if (!(await disk.get("pdPrefs")).pdPrefs?.trackVisits) return false;
      if (Object.keys(arg).length !== visitKeys.length || visitKeys.some(k =>
        !/^visit:p:[\w-]+$/.test(k) || !Number.isSafeInteger(arg[k]) || arg[k] <= 0 || arg[k] > Date.now() + 1000))
        throw Error("Invalid visit");
    }
    if (!internal && Object.hasOwn(arg, "native3")) throw Error("Use compare-and-set");
    if (!internal && Object.hasOwn(arg, "pdPrefs")) throw Error("Preferences must be changed in extension settings");
    await disk.set(arg);
    return true;
  }
  throw Error("Unsupported operation");
}
