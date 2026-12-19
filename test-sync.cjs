const vm = require("node:vm"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
// Isolate two-device reconciliation from the encrypted disk layer tested in test-restore.py.
const code = require("esbuild").buildSync({
  stdin: {
    contents: fs
      .readFileSync("src/sync.ts", "utf8")
      .replace(
        /import .* from "\.\/disk";/,
        "const disk=chrome.storage.local; const dispatch=()=>{};",
      ),
    resolveDir: __dirname + "/src",
    loader: "ts",
  },
  bundle: true,
  write: false,
}).outputFiles[0].text;
const cloud = {};
let keyRecord;
function machine(local, record = keyRecord) {
  const indexedDB = {
    open() {
      const req = {
        result: {
          close() {},
          transaction() {
            const tx = {
              objectStore: () => ({ get: () => ({ result: record }) }),
            };
            queueMicrotask(() => tx.oncomplete());
            return tx;
          },
        },
      };
      queueMicrotask(() => req.onsuccess());
      return req;
    },
  };
  let receive, changed;
  const event = { addListener() {} };
  const area = (obj) => ({
    remove: async (keys) => keys.forEach((k) => delete obj[k]),
    get: async () => structuredClone(obj),
    set: async (patch) => Object.assign(obj, JSON.parse(JSON.stringify(patch))),
  });
  const chrome = {
    runtime: {
      onInstalled: event,
      onStartup: event,
      onMessage: {
        addListener(fn) {
          receive = fn;
        },
      },
    },
    storage: {
      local: area(local),
      sync: area(cloud),
      onChanged: {
        addListener(f) {
          changed = f;
        },
      },
    },
  };
  vm.runInNewContext(code, {
    chrome,
    structuredClone,
    URL,
    console,
    TextEncoder,
    TextDecoder,
    btoa,
    atob,
    indexedDB,
    crypto: require("node:crypto").webcrypto,
  });
  const run = () =>
    new Promise((resolve) => receive("syncFolders", {}, resolve));
  run.edit = (oldValue) =>
    changed({ native3: { oldValue, newValue: local.native3 } }, "local");
  return run;
}
const state = {
  folders: [
    { id: "f-a", name: "研究", parent: "", emoji: "🔬", closed: false },
    { id: "f-b", name: "解析", parent: "f-a", closed: true },
  ],
  locations: { "p:g-p-1": "f-b" },
  stars: [],
  order: [],
  parents: {},
  folded: [],
  pins: {},
  links: { "p:g-p-1": [{ name: "private", url: "https://example.org/" }] },
};
(async () => {
  assert.equal(await machine({})(), -2);
  assert.deepEqual(cloud, {});
  keyRecord = {
    salt: btoa("0123456789012345"),
    key: await crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    ),
  };
  const a = { native3: structuredClone(state) },
    b = {};
  const first = machine(a),
    second = machine(b);
  assert.equal(await first(), 2);
  assert.deepEqual(a.native3, state);
  assert(!JSON.stringify(cloud).includes("private"));
  assert.equal(await second(), 2);
  assert.deepEqual(b.native3.folders, state.folders);
  assert.deepEqual(b.native3.locations, state.locations);
  assert.deepEqual(b.native3.links, {});
  assert.equal(await machine(a)(), 2);
  assert(!JSON.stringify(cloud).includes("研究"));
  assert(!JSON.stringify(cloud).includes("p:g-p-1"));
  const backup = structuredClone(cloud);
  const wrong = {
    ...keyRecord,
    key: await crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    ),
  };
  assert.equal(await machine({}, wrong)(), null);
  assert.deepEqual(cloud, backup);
  await first();
  assert.equal(a.native3.folders.length, 2);
  b.native3.folders[0].name = "研究2";
  await second();
  await first();
  assert.equal(a.native3.folders[0].name, "研究2");
  a.native3.folders.pop();
  a.native3.locations = {};
  await first();
  await second();
  assert.equal(b.native3.folders.length, 1);
  assert.deepEqual(b.native3.locations, {});
  assert.equal(await machine(b)(), 1);
  a.native3.folders = [];
  await first();
  await second();
  assert.equal(b.native3.folders.length, 0);
  // Different pre-upgrade orders, then offline edits arriving out of time order.
  const x = {
    native3: {
      ...structuredClone(state),
      order: ["p:a", "p:b"],
      stars: ["p:c", "p:d"],
    },
  };
  const y = {
    native3: {
      ...structuredClone(state),
      order: ["p:b", "p:a"],
      stars: ["p:d", "p:c"],
    },
  };
  const left = machine(x),
    right = machine(y);
  await left();
  await right();
  assert.deepEqual(y.native3.order, ["p:a", "p:b"]);
  assert.deepEqual(y.native3.stars, ["p:c", "p:d"]);
  x.native3.order = ["p:b", "p:a"];
  x.native3.orderTime = 150;
  y.native3.order = ["p:b", "p:c", "p:a"];
  y.native3.orderTime = 200;
  x.native3.stars = ["p:d", "p:c"];
  x.native3.starsTime = 210;
  await right();
  await left();
  await right();
  assert.deepEqual(x.native3.order, ["p:b", "p:c", "p:a"]);
  assert.deepEqual(y.native3.stars, ["p:d", "p:c"]);
  y.native3.stars = [];
  y.native3.starsTime = 220;
  await right();
  await left();
  assert.deepEqual(x.native3.stars, []);
  const prior = structuredClone(y.native3.order);
  x.native3.order = Array.from(
    { length: 600 },
    (_, i) => "p:g-p-" + String(i).padStart(32, "0"),
  );
  x.native3.orderTime = 400;
  await left();
  const part = cloud["v110:1"];
  assert(part);
  delete cloud["v110:1"];
  assert.equal(await right(), null);
  assert.deepEqual(y.native3.order, prior);
  cloud["v110:1"] = part;
  await right();
  assert.deepEqual(y.native3.order, x.native3.order);
  assert(!JSON.stringify(cloud).includes("private"));
  for (const [k, v] of Object.entries(cloud))
    assert(Buffer.byteLength(k + JSON.stringify(v)) < 8192);
  const snapshot = structuredClone(cloud);
  await machine(x)();
  await machine(y)();
  assert.deepEqual(cloud, snapshot);
  x.native3.pins = {
    "p:a": [{ name: "Private pin", url: "https://chatgpt.com/c/test" }],
  };
  x.native3.pinsTime = 500;
  await left();
  assert(!JSON.stringify(cloud).includes("Private pin"));
  x.syncPins = true;
  await left();
  await right();
  assert.deepEqual(y.native3.pins, {});
  y.syncPins = true;
  await right();
  assert.equal(y.native3.pendingPins.length, 1);
  assert.deepEqual(y.native3.pins, {});
  assert(!JSON.stringify(y).includes("Private pin"));
  y.native3.pendingPins = [];
  y.native3.pins = {};
  y.native3.pinsTime = 501;
  await right();
  await left();
  assert.deepEqual(x.native3.pins, {});
  // Canonical project IDs learned on one device survive on another.
  x.native3.projectIds = {"n:Private journal": "p:g-p-journal"};
  await left();
  await right();
  assert.deepEqual(y.native3.projectIds, x.native3.projectIds);
  assert(!JSON.stringify(cloud).includes("Private journal"));
  assert(!JSON.stringify(cloud).includes("g-p-journal"));
  // Two contradictory observations must disable the title-only association.
  y.native3.projectIds["n:Private journal"] = "p:g-p-other";
  await right();
  await left();
  assert.equal(x.native3.projectIds["n:Private journal"], null);
  assert.equal(y.native3.projectIds["n:Private journal"], null);
  console.log("PASS encrypted identity sync and ambiguous-name conflict");
  // Upgrading an existing profile must preserve organization and sync opt-in.
  x.native3.folders[0].starred = true;
  await left(); await right();
  assert.equal(y.native3.folders[0].starred, true);
  delete y.native3.folders[0].starred;
  await right(); await left();
  assert.equal(x.native3.folders[0].starred, undefined);
  console.log("PASS encrypted folder priority, cross-device reset");
  const tree = structuredClone(x.native3.folders);
  const order = structuredClone(x.native3.order);
  x.native3.projectAppearance = {"p:g-p-journal": {emoji: "🧬", color: "#a1b2c3"}};
  await left(); await right();
  assert.deepEqual(y.native3.projectAppearance, x.native3.projectAppearance);
  assert.deepEqual(y.native3.folders, tree);
  assert.deepEqual(y.native3.order, order);
  assert(!JSON.stringify(cloud).includes("🧬"));
  assert(!JSON.stringify(cloud).includes("#a1b2c3"));
  y.native3.projectAppearance["p:g-p-journal"] = {color: "#f0e1d2"};
  await right(); await left();
  assert.deepEqual(x.native3.projectAppearance, y.native3.projectAppearance);
  delete y.native3.projectAppearance["p:g-p-journal"];
  await right(); await left();
  assert.deepEqual(x.native3.projectAppearance, {});
  await machine(x)(); await machine(y)();
  assert.deepEqual(y.native3.projectAppearance, {});
  console.log("PASS encrypted project appearance, cross-device edit, reset, restart, preserved folders/order");
  // Concurrent non-overlapping folder edits must merge rather than revert.
  const f = x.native3.folders[0].id;
  x.native3.folders[0].name = "Renamed concurrently";
  x.native3.folders[0].starred = true;
  y.native3.folders[0].closed = !x.native3.folders[0].closed;
  await left(); await right(); await left();
  assert.equal(x.native3.folders.find(z=>z.id===f).name,"Renamed concurrently");
  assert.equal(y.native3.folders.find(z=>z.id===f).starred,true);
  assert.equal(x.native3.folders.find(z=>z.id===f).closed,y.native3.folders.find(z=>z.id===f).closed);
  console.log("PASS concurrent rename/star and collapse merged");
  // A deleted empty folder and a concurrent assignment into it must converge.
  const fresh = {id:"f-deleted-concurrently",name:"Temporary",parent:"",closed:false};
  x.native3.folders.push(fresh); await left(); await right();
  x.native3.folders = x.native3.folders.filter(z=>z.id!==fresh.id);
  y.native3.locations["p:g-p-concurrent"]=fresh.id;
  await left(); await right(); await left();
  assert(!x.native3.folders.some(z=>z.id===fresh.id));
  assert(!y.native3.folders.some(z=>z.id===fresh.id));
  assert.equal(y.native3.locations["p:g-p-concurrent"],undefined);
  assert.equal(x.native3.locations["p:g-p-concurrent"],undefined);
  assert.deepEqual(x.native3.folders,y.native3.folders);
  console.log("PASS concurrent deletion/assignment safely returns project to root");
  const lastGood = structuredClone(cloud);
  const savedLocalOrder = structuredClone(x.native3.order);
  x.native3.order = Array.from({length: 5000}, (_, i) => "p:g-p-oversize-" + i + "-" + "z".repeat(60));
  x.native3.orderTime = Date.now() + 1000;
  await left();
  assert.deepEqual(cloud, lastGood, "oversized sync must preserve last valid ciphertext");
  x.native3.order = savedLocalOrder;
  console.log("PASS oversize sync preserves last valid ciphertext");
  console.log("PASS opt-in pin sync, removal");
  console.log(
    "PASS legacy, newest edit wins, independent stars, clear, 600 projects, partial delivery, restart",
  );
  console.log(
    "PASS update, two devices, missing key, rename, explicit delete, privacy",
  );
})();
