import { fingerprint } from "./pinMatch";
import { State, check } from "./data";
type MapData = Record<string, unknown>;
const encoder = new TextEncoder();
async function hash(list: string[]) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(JSON.stringify(list)),
  );
  return Array.from(new Uint8Array(bytes), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
// The lists are independent. A star toggle must not undo a newer manual order.
export async function reconcileOrder(
  next: State,
  remote: MapData,
  patch: MapData,
  syncPins = false,
) {
  for (const key of ["order", "stars", "pins"] as const) {
    if (key === "pins" && !syncPins) continue;
    const stamp =
      key === "pins" ? "pinsTime" : key === "order" ? "orderTime" : "starsTime";
    const time = next[stamp] ?? 0;
    const list =
      key === "pins"
        ? Array.from(
            new Set([
              ...(next.pendingPins || []),
              ...(await Promise.all(
                Object.values(next.pins).flat().map(fingerprint),
              )),
            ]),
          ).sort()
        : next[key];
    const prefix = "pd73:" + key;
    const meta = remote[prefix] as
      { time: number; count: number; hash: string } | undefined;
    if (meta !== undefined) {
      if (
        !Number.isSafeInteger(meta?.time) ||
        meta.time < 0 ||
        !Number.isInteger(meta.count) ||
        meta.count < 0 ||
        meta.count > 512 ||
        typeof meta.hash !== "string"
      )
        throw Error("Invalid project order");
      if (meta.time >= time) {
        const incoming: string[] = [];
        for (let i = 0; i < meta.count; i++) {
          const part = remote[prefix + ":" + i];
          if (!Array.isArray(part)) throw Error("Awaiting project data");
          incoming.push(...part);
        }
        // Chrome can deliver chunks individually. Never publish a partial list.
        if (
          (await hash(incoming)) !== meta.hash ||
          incoming.some(
            (x) =>
              typeof x !== "string" || (key !== "pins" && !/^(p|n):.+/.test(x)),
          )
        )
          throw Error("Incomplete project data");
        if (key === "pins") {
          if (incoming.some((x) => !/^[0-9a-f]{64}$/.test(x))) throw Error();
          const pending = new Set(incoming);
          const pins: State["pins"] = {};
          for (const [id, items] of Object.entries(next.pins))
            for (const item of items) {
              if (pending.delete(await fingerprint(item)))
                (pins[id] ??= []).push(item);
            }
          next.pins = pins;
          next.pendingPins = [...pending];
        } else next[key] = incoming;
        if (meta.time) next[stamp] = meta.time;
        continue;
      }
    } else if (!time && !list.length) continue;
    const parts: string[][] = [];
    let size = 0;
    for (const id of list) {
      const bytes = encoder.encode(JSON.stringify(id)).length + 1;
      if (bytes > 7900) throw Error("Project key too large");
      if (!parts.length || size + bytes > 7900) {
        parts.push([]);
        size = 0;
      }
      parts[parts.length - 1].push(id);
      size += bytes;
    }
    patch[prefix] = { time, count: parts.length, hash: await hash(list) };
    parts.forEach((part, i) => (patch[prefix + ":" + i] = part));
    for (let i = parts.length; i < (meta?.count ?? 0); i++)
      patch[prefix + ":" + i] = null;
  }
}
