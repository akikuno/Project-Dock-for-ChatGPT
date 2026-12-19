const utf = new TextEncoder();
const magic = "ProjectDock-AES256-GCM-v1";
function encode(data: Uint8Array) {
  let result = "";
  for (let i = 0; i < data.length; i += 8192)
    result += String.fromCharCode(...data.subarray(i, i + 8192));
  return btoa(result);
}
function decode(s: string) {
  if (typeof s !== "string") throw Error();
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}
export const salt = () => encode(crypto.getRandomValues(new Uint8Array(16)));
export type Key = { salt: string; key: CryptoKey };
export async function derive(
  password: string,
  s: string,
  temporary = false,
): Promise<Key> {
  const raw = decode(s);
  if (raw.length !== 16 || !password) throw Error();
  const material = await crypto.subtle.importKey(
    "raw",
    utf.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: raw, iterations: 600000, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    temporary,
    ["encrypt", "decrypt"],
  );
  return { salt: s, key };
}
export async function seal(
  value: unknown,
  k: Key,
  scope: "sync" | "local",
) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: utf.encode(magic + scope) },
    k.key,
    utf.encode(JSON.stringify(value)),
  );
  return {
    format: magic,
    salt: k.salt,
    iv: encode(iv),
    data: encode(new Uint8Array(bytes)),
  };
}
export async function unseal(
  box: Awaited<ReturnType<typeof seal>>,
  k: Key,
  scope: "sync" | "local",
) {
  if (
    box.format !== magic ||
    box.salt !== k.salt ||
    decode(box.iv).length !== 12
  )
    throw Error();
  const bytes = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: decode(box.iv),
      additionalData: utf.encode(magic + scope),
    },
    k.key,
    decode(box.data),
  );
  return JSON.parse(new TextDecoder().decode(bytes));
}
// Non-extractable sync keys stay in the extension origin, never storage.sync.
export function keyStore(value?: Key | null): Promise<Key | undefined> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("ProjectDockKeys", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("keys");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(
        "keys",
        value === undefined ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("keys");
      const r =
        value === undefined
          ? store.get("sync")
          : value === null
            ? store.delete("sync")
            : store.put(value, "sync");
      tx.oncomplete = () => {
        db.close();
        resolve(value === undefined ? r.result : undefined);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
type Data = Record<string, unknown>;
export function envelope(raw: Data) {
  const m = raw.v110 as { salt: string; n: number };
  if (!m) {
    if (Object.keys(raw).some((k) => k.startsWith("v110:"))) throw Error();
    return;
  }
  if (!Number.isInteger(m.n) || m.n < 1 || m.n > 14) throw Error();
  let str = "";
  for (let i = 0; i < m.n; i++) {
    const part = raw["v110:" + i];
    if (typeof part !== "string") throw Error();
    str += part;
  }
  const box = JSON.parse(str);
  if (
    !box ||
    typeof box !== "object" ||
    box.salt !== m.salt ||
    box.format !== magic
  )
    throw Error();
  return box;
}
export function oldKeys(raw: Data) {
  return Object.keys(raw).filter((k) =>
    /^(fd:|loc:|pd73:(order|stars)(:|$))/.test(k),
  );
}
export async function openSync(raw: Data, k: Key) {
  const box = envelope(raw);
  if (box) return (await unseal(box, k, "sync")) as Data;
  return Object.fromEntries(oldKeys(raw).map((id) => [id, raw[id]]));
}
export async function publish(raw: Data, value: Data, k: Key) {
  const payload = JSON.stringify(await seal(value, k, "sync"));
  const chunks = payload.match(/.{1,7600}/g)!;
  if (chunks.length < 1 || chunks.length > 14) throw Error("Encrypted sync capacity");
  const data: Data = { v110: { n: chunks.length, salt: k.salt } };
  chunks.forEach((part, i) => (data["v110:" + i] = part));
  const latest = await chrome.storage.sync.get(null);
  if (
    JSON.stringify(latest.v110) !== JSON.stringify(raw.v110) ||
    latest["v110:0"] !== raw["v110:0"]
  )
    throw Error("Concurrent sync");
  const size = (item: Data) => Object.entries(item).reduce((n,[id,v]) => n + utf.encode(id + JSON.stringify(v)).length, 0);
  if (Object.entries(data).some(([id,v]) => size({[id]:v}) > (chrome.storage.sync.QUOTA_BYTES_PER_ITEM || 8192)) ||
      size({...latest,...data}) > (chrome.storage.sync.QUOTA_BYTES || 102400)) throw Error("Encrypted sync capacity");
  await chrome.storage.sync.set(data);
  const verified = await chrome.storage.sync.get(null);
  if (verified["v110:0"] !== data["v110:0"]) throw Error();
  await openSync(verified, k);
  const obsolete = Object.keys(verified).filter(
    (id) => /^v110:[0-9]+$/.test(id) && !(id in data),
  );
  if (obsolete.length) await chrome.storage.sync.remove(obsolete);
}
