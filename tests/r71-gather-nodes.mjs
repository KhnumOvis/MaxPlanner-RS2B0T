// Trees and rocks at a shared spot: a bot finishes its tree, gives up its claim when it is done, and leaves what it cannot get to.
import assert from "node:assert/strict";
import test from "node:test";

let clock = 1e9, world, me; // me: the bot that is acting now
Date.now = () => clock;
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const none = () => null, loose = (o = {}) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : none) });
const gap = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
const query = (all) => {
  const tests = [];
  const q = new Proxy({
    name: (...names) => { tests.push((l) => names.some((s) => s.toLowerCase() === l.name.toLowerCase())); return q; },
    action: (a) => { tests.push((l) => l.actions().includes(a)); return q; },
    where: (f) => { tests.push(f); return q; },
    withinOf: (t, r) => { tests.push((l) => gap(l.tile(), t) <= r); return q; },
    results: () => all().filter((l) => tests.every((f) => f(l))),
    nearest: () => q.results().sort((a, b) => gap(a.tile(), me.at) - gap(b.tile(), me.at))[0] ?? null
  }, { get: (t, k) => t[k] ?? (() => q) });
  return q;
};
const rows = (m) => [...m].filter(([, n]) => n > 0).map(([id, count]) => ({ id, count, name: `item ${id}` }));
const used = () => [...me.pack.values()].reduce((a, n) => a + n, 0);
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, LoopingBot: class {}, Tile, NAV_WITH_TELES: {}, ENT_NPC_IDS: new Set(), GAS_ROCK_IDS: [], depositAllExcept: () => () => true,
  Execution: { delayTicks: async (n) => { clock += n * 600; }, delayUntil: async (f, ms) => Boolean(f() || (clock += ms, f())), noteProgress() {} },
  Skills: loose({ level: () => 99, xp: () => me.xp }), Game: loose({ tile: () => me.at, ingame: () => true }), Equipment: loose({ items: () => [] }),
  Inventory: loose({ items: () => rows(me.pack), countById: (id) => me.pack.get(id) ?? 0, used, free: () => 28 - used(), isFull: () => used() >= 28 }),
  Bank: loose({ isOpen: () => me.open, items: () => rows(me.bank), close: async () => { me.open = false; return true; }, depositAllMatching: async () => {
    for (const [id, n] of me.refuse ? [] : [...me.pack]) { me.bank.set(id, (me.bank.get(id) ?? 0) + n); me.pack.delete(id); }
  } }),
  Locs: { query: () => query(() => world) }, Npcs: { query: () => query(() => []) }, Players: { query: () => query(() => []) }, ChatDialog: loose({ isOpen: () => false }),
  Reachability: { canReach: (t) => !world.some((l) => l.walled && gap(l.tile(), t) === 0), walkable: () => true, probeable: () => true },
  Traversal: loose({ walkResilient: async (t) => { clock += 3000; if (world.some((l) => l.walled && gap(l.tile(), t) === 0)) return false; me.at = t; return true; } })
}, { get: (t, k) => (k in t ? t[k] : loose()) });
const { MaxPlanner } = await import("../src/MaxPlanner.js");

const LOG = 1515, ORE = 440;
function node(x, { ore = false, walled = false } = {}) {
  return {
    id: ore ? 2092 : 1309, name: ore ? "Rocks" : "Yew", walled, tile: () => new Tile(x, 100), actions: () => [ore ? "Mine" : "Chop down"], valid: () => true,
    interact: async () => { clock += 600; me.at = new Tile(x, 101); me.did.push(x); me.xp += 10; me.pack.set(ore ? ORE : LOG, (me.pack.get(ore ? ORE : LOG) ?? 0) + 1); return true; }
  };
}
const source = (kind) => ({ kind, label: "the spot", tile: new Tile(100, 100), treeNames: ["Yew"], rockType: "iron", level: 1, spotKey: "spot" });
function bot(peerId, kind, { qty = 20, others = () => [], ...extra } = {}) {
  const id = kind === "mining" ? ORE : LOG, b = new MaxPlanner();
  Object.assign(b, {
    at: new Tile(100, 101), pack: new Map(), bank: new Map(), open: false, xp: 0, did: [], logs: [], log(m) { this.logs.push(m); }, settings: { bool: (k, d) => d, num: (k, d) => d, str: (k, d) => d },
    isMeshEnabled: () => true, canTravelTo: () => true, writeMeshBankCache() {}, ensureTool: async () => 1351, maybeYieldGatherSpotToPeer: () => false, needsReaudit: false,
    meshPeersAtSpot: () => others().map((o) => ({ peerId: o.mesh.peerId, spotKey: "spot", nodeKey: o.mesh.lastNodeKey ?? null, nodeAt: o.mesh.nodeClaimedAt ?? 0 })),
    goToOpenBank: async () => { b.open = true; return true; }, cachedBankOnly: new Map(), wantedMap: new Map([[id, 99]]), activeJob: { id, qty, source: source(kind) }, ...extra
  });
  b.mesh.peerId = peerId;
  return b;
}
const turn = async (b) => { me = b; await b.runGatherJob(); };
const at = (x, id) => `node:${id}:${x},100,0`;

test("two bots at one spot take a tree each and stay with it while it stands", async () => {
  for (const places of [[98, 99, 102, 104], [96, 101], [97, 99, 101, 103, 105]]) {
    world = places.map((x) => node(x));
    const a = bot("a", "woodcutting", { others: () => [b] }), b = bot("b", "woodcutting", { others: () => [a] });
    for (let i = 0; i < 10; i++) { await turn(a); await turn(b); }
    assert.equal(new Set(a.did).size, 1, String(a.did)); assert.equal(new Set(b.did).size, 1, String(b.did));
    assert.notEqual(a.did[0], b.did[0]); assert.equal(a.did.length, 10); assert.equal(a.mesh.lastNodeKey, at(a.did[0], LOG));
    world = world.filter((l) => l.tile().x !== a.did[0]); // it fell
    await turn(a);
    assert.equal(a.did.length, 11); assert.notEqual(a.did[10], a.did[0]);
  }
});

test("rocks are chosen anew after every ore, and two bots keep apart", async () => {
  world = [98, 99, 101, 102].map((x) => node(x, { ore: true }));
  const a = bot("a", "mining", { others: () => [b] }), b = bot("b", "mining", { others: () => [a] });
  for (let i = 0; i < 6; i++) {
    await turn(a); await turn(b);
    assert.notEqual(a.did.at(-1), b.did.at(-1));
  }
  assert.equal(a.activeJob.nodeSkips, undefined);
});

test("the claim is gone as soon as there is enough, whether or not the bank can be reached", async () => {
  for (const [kind, id] of [["woodcutting", LOG], ["mining", ORE]]) for (const qty of [3, 28]) for (const trouble of ["none", "no bank", "refused"]) {
    world = [node(101, { ore: kind === "mining" })];
    const a = bot("a", kind, { qty });
    for (let i = 0; i < qty; i++) await turn(a);
    assert.equal(a.did.length, qty); assert.equal(a.mesh.lastNodeKey, at(101, id));
    a.goToOpenBank = async () => {
      assert.equal(a.mesh.lastNodeKey, null, "before the way to the bank");
      a.open = trouble !== "no bank";
      return a.open;
    };
    a.refuse = trouble === "refused";
    await turn(a);
    assert.equal(a.mesh.lastNodeKey, null); assert.equal(a.did.length, qty);
    if (trouble === "none") { assert.equal(a.activeJob, null); assert.equal(a.bank.get(id), qty); continue; }
    assert.equal(a.activeJob.bankFails, trouble === "refused" ? 1 : undefined, "a bank out of reach is not a refusal");
    const b = bot("b", kind, { others: () => [a] }); // the other one may have it at once
    await turn(b);
    assert.deepEqual(b.did, [101]);
  }
});

test("a tree or rock it cannot get to: another one after three tries, and once more a minute later", async () => {
  for (const kind of ["woodcutting", "mining"]) for (const mates of [[], [bot("zz", kind)]]) {
    const ore = kind === "mining", near = node(101, { ore, walled: true });
    world = [near, node(106, { ore })];
    const a = bot("a", kind, { qty: 99, others: () => mates });
    for (let i = 0; i < 4; i++) await turn(a);
    assert.deepEqual(a.did, [106], kind); assert.equal(a.logs.filter((l) => l.includes("cannot get to")).length, 1);
    near.walled = false; // somebody opened the door
    a.pack.clear();
    await turn(a);
    assert.deepEqual(a.did, [106, 106], "not within the minute");
    clock += 61000; a.at = new Tile(100, 101); a.activeJob.nodeBegun = null;
    await turn(a);
    assert.equal(a.did.at(-1), 101);
  }
});

test("two tries without luck are no reason to leave it, and one that works wipes them out", async () => {
  const near = node(101, { walled: true });
  world = [near, node(106)];
  const a = bot("a", "woodcutting", { others: () => [] });
  await turn(a); await turn(a); near.walled = false; await turn(a);
  assert.deepEqual(a.did, [101]); assert.equal(a.activeJob.nodeFails, null); assert.equal(a.activeJob.nodeSkips, undefined);
});

test("only rocks it cannot get to: after three minutes the bot leaves the spot", async () => {
  world = [node(101, { ore: true, walled: true })];
  const a = bot("a", "mining"), from = clock;
  for (let i = 0; i < 400 && a.activeJob; i++) await turn(a);
  assert.equal(a.activeJob, null); assert.equal(a.needsReaudit, true); assert.deepEqual(a.did, []);
  assert.ok(clock - from >= 180000 && clock - from < 300000, `${clock - from}`);
});
