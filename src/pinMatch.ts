import { chatId, Entry, State } from "./data";
import type { Row } from "./discover";
export async function fingerprint(item: Entry) {
  const id = chatId(item.url);
  if (!id) throw Error();
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode("pd-pin-v1:" + id),
  );
  return Array.from(new Uint8Array(hash), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
export async function matchPins(state: State, rows: Row[]) {
  const wait = state.pendingPins;
  if (!wait?.length) return false;
  const found = await Promise.all(
    rows
      .filter((r) => {
        if (!r.entry || r.layoutOnly || !r.key.startsWith("p:")) return false;
        const explicit = new URL(r.entry.url).pathname.match(/^\/g\/(g-p-[\w-]+)\/c\//)?.[1];
        return !explicit || r.key === "p:" + explicit;
      })
      .map(async (r) => ({ r, id: await fingerprint(r.entry!) })),
  );
  let changed = false;
  for (const { r, id } of found) {
    if (!wait.includes(id)) continue;
    wait.splice(wait.indexOf(id), 1);
    const list = (state.pins[r.key] ??= []);
    if (!list.some((e) => chatId(e.url) === chatId(r.entry!.url)))
      list.push(r.entry!);
    changed = true;
  }
  return changed;
}
