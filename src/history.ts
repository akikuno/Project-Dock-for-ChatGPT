import { blank, check, State } from "./data";
export type Snapshot = { at: number; value: State };
export function backup(previous: unknown, history: Snapshot[]) {
  const value = check(structuredClone((previous as State) ?? blank()));

  const list = [{ at: Date.now(), value }, ...(history as Snapshot[])].slice(
    0,
    30,
  );
  // Bound the cost of encrypting the history on every edit.
  while (
    list.length > 1 &&
    new TextEncoder().encode(JSON.stringify(list)).length > 5_000_000
  )
    list.pop();
  return list;
}
export function renew(next: State, prev: State) {
  for (const k of ["orderTime", "starsTime", "pinsTime"] as const)
    next[k] = Math.max(Date.now(), (prev[k] || 0) + 1);
}
