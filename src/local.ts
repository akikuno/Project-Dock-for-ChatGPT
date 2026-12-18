// Front-end boundary. Only the extension worker can open the on-disk store.
export async function request(op: string, arg?: unknown) {
  const r = await chrome.runtime.sendMessage({ localVault: op, arg });
  if (!r?.ok) throw Error("Project Dock locked or unavailable");
  return r.value;
}
export const local = {
  get: (keys: string | string[]): Promise<Record<string, any>> =>
    request("get", keys),
  set: (values: Record<string, unknown>): Promise<void> =>
    request("set", values),
};
