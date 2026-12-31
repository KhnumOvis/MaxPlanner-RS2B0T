// Run with node --test tests/r9-live-fixes.mjs (Node 22.15 or newer, needs @rs2b0t/api in node_modules).
// The fixes that came out of the live runs of 2026-12-28. Real module code against a simulated client; every test here fails
// on the code before its fix. Functions a module keeps to itself are exported by the load hook below, in memory only.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
const INNER = {
  "/src/quests/regicide.js": ["regCatapult", "regPassKit"], "/src/quests/monkeymadness.js": ["mkyWalkVillage", "MKY_NODES"],
  "/src/quests/eadgar.js": ["erPack"], "/src/quests/heroquest.js": ["heroGloves"], "/src/quests/hauntedmine.js": ["hmPassShortCart"]
};
registerHooks({ load(url, context, next) {
  const res = next(url, context);
  const names = Object.entries(INNER).find(([file]) => url.endsWith(file))?.[1];
  return names ? { ...res, source: `${Buffer.from(res.source)}\nexport { ${names.join(", ")} };\n` } : res;
} });

let now = 1e12;
Date.now = () => now;
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
let here = new Tile(3200, 3400), pack = [], bank = [], prayer = 43, points = 43, bankOpen = false, drunk = 0;
let npcs = [], locs = [], visited = [], onTick = () => {};
const count = (id) => pack.filter((i) => i.id === id).reduce((n, i) => n + (i.count ?? 1), 0);
const give = (id, n = 1) => { for (let i = 0; i < n; i++) pack.push(item(id)); };
const take = (id) => { const i = pack.findIndex((x) => x.id === id); if (i >= 0) pack.splice(i, 1); };
const item = (id) => ({ id, name: `item ${id}`, count: 1, actions: () => ["Drink"], useOn: async (target) => target.used(id),
  interact: async (op) => { if (op === "Drink") { drunk++; points = Math.min(prayer, points + 17); } return true; } });
const query = (list) => {
  const of = (rows) => ({
    where: (fn) => of(rows.filter(fn)), name: (...names) => of(rows.filter((r) => names.includes(r.name))), action: () => of(rows),
    within: (r) => of(rows.filter((x) => near(x.tile(), here, r))), withinOf: (t, r) => of(rows.filter((x) => near(x.tile(), t, r))),
    nearest: () => rows[0] ?? null, results: () => rows, exists: () => rows.length > 0
  });
  return of(list());
};
const near = (a, b, r) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)) <= r;
const walk = async (t) => { visited.push(t); here = new Tile(t.x, t.z, t.level ?? 0); now += 600; return true; };
const tick = async (n = 1) => { for (let i = 0; i < n; i++) { now += 600; onTick(); } };
const trade = { open: false, screen: "offer", offered: [], accepts: 0, declines: 0 };
let modal = -1;
const closed = { isOpen: () => false };
const store = new Map;
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), key: () => null, length: 0 };
globalThis.MAXPLANNER_UNTESTED_QUESTS = true;
globalThis.__rs2b0t = {
  apiVersion: 1, Tile, events: { on: () => () => {} }, reader: { modals: () => ({ main: modal }) },
  Inventory: { items: () => pack, countById: count, free: () => 28 - pack.length }, Equipment: { items: () => [] },
  Prayer: { points: () => points, available: () => points > 0, active: () => false, set: async () => {}, full: () => points >= prayer },
  Skills: { level: (s) => (s === "prayer" ? prayer : 70), effective: () => 70, hpFraction: () => 1, xp: () => 0 },
  Game: { tile: () => here, inCombat: () => false, energy: () => 100 },
  Npcs: { query: () => query(() => npcs) }, Locs: { query: () => query(() => locs) }, GroundItems: { query: () => query(() => []) },
  ChatDialog: { isOpen: () => false, canContinue: () => false, texts: () => [], options: () => [] }, Shop: closed,
  Bank: { isOpen: () => bankOpen, items: () => bank, depositAllMatching: async () => {} },
  Reachability: { canReach: () => true, routeProbe: () => () => true },
  Traversal: { walkResilient: walk }, DirectNavigator: { walk, walkTo: walk },
  Execution: { delayTicks: tick, delayUntil: async (fn, ms) => { for (const end = now + ms; now <= end; await tick()) if (fn()) return true; return !!fn(); } },
  Trade: {
    active: () => trade.open, partner: () => "bob", onConfirmScreen: () => trade.screen === "confirm", myOffer: () => [], theirOffer: () => trade.offered,
    accept: async () => { trade.accepts++; }, decline: async () => { trade.declines++; trade.open = false; }, removeAll: async () => {}
  }
};
const { questPartnerMethods } = await import("../src/activities/quests/questPartner.js");
const { meshTransferMethods } = await import("../src/mesh/meshTransfer.js");
const { QUEST_CATALOG } = await import("../src/data/quests.js");
const { erGuardThrowers, erPack } = await import("../src/quests/eadgar.js");
const { regCatapult, regPassKit } = await import("../src/quests/regicide.js");
const { MKY_NODES, mkyWalkVillage } = await import("../src/quests/monkeymadness.js");
const { heroGloves } = await import("../src/quests/heroquest.js");
const { hmPassShortCart } = await import("../src/quests/hauntedmine.js");
const base = { log() {}, noteObservedProgress() {}, cachedBankOnly: new Map, bankStock: new Map, foodInPack: () => 0, foodCount: () => 0, heldFood: () => null, bestAnyTeleportFor: () => null, recordError(k, e) { throw e; } };
const reset = (tile) => { here = tile; pack = []; npcs = []; locs = []; visited = []; drunk = 0; onTick = () => {}; };

// ---- Two-bot trades ----
const KEY = 759, MEET = new Tile(3185, 3385, 0);
const partner = () => ({ ...base, ...meshTransferMethods, ...questPartnerMethods, partnerAds: new Map, getMyName: () => "amy", sendMeshTradeRequest: async () => {} });
const spec = { role: "receiver", id: KEY, qty: 1, rendezvous: MEET, label: "key" };
const peerHere = { name: "bob", partner: { shieldofarrav: { tx: { id: KEY, role: "donor", here: true } } } };

test("the gap between the offer and the confirm screen is no cancelled trade", async () => {
  reset(MEET);
  const b = partner(), job = { data: {}, questName: "Shield of Arrav" };
  const step = () => b.questPartnerTrade(job, "shieldofarrav", peerHere, spec);
  Object.assign(trade, { open: true, screen: "offer", offered: [{ id: KEY, count: 1, name: "Phoenix key" }], accepts: 0, declines: 0 });
  assert.equal(await step(), "trading");
  assert.ok(job.data.ptrade.agreement);
  trade.open = false; // both accepted
  let ticks = 0;
  onTick = () => { if (++ticks === 2) Object.assign(trade, { open: true, screen: "confirm" }); };
  assert.equal(await step(), "trading");
  assert.equal(job.data.ptrade.retries, 0);
  assert.equal(job.data.ptrade.confirmed, true);
  assert.equal(trade.declines, 0);
});

test("waiting at the meeting point is no stall for 20 minutes, and one after that", async () => {
  reset(MEET);
  trade.open = false;
  const b = partner(), job = { data: {}, questName: "Shield of Arrav", lastProgressAt: now };
  const away = { name: "bob", partner: {} };
  const start = now;
  while (now - start < 19 * 60000) {
    assert.equal(await b.questPartnerTrade(job, "shieldofarrav", away, spec), "waiting");
    assert.ok(now - job.lastProgressAt < 180000);
  }
  while (now - start < 24 * 60000)
    await b.questPartnerTrade(job, "shieldofarrav", away, spec);
  assert.ok(now - job.lastProgressAt >= 180000);
});

// ---- Heroes' Quest ----
test("the bot waits for the Ice Queen to come back, but not for ever", async () => {
  reset(new Tile(2866, 9956, 0));
  const job = { data: {}, lastProgressAt: now }, start = now;
  while (now - start < 4 * 60000) {
    await heroGloves(base, job);
    assert.ok(now - job.lastProgressAt < 180000);
  }
  while (now - start < 9 * 60000)
    await heroGloves(base, job);
  assert.ok(now - job.lastProgressAt >= 180000);
});

// ---- Eadgar's Ruse ----
test("Eadgar's Ruse goes to pack only with a prayer potion in stock, or with Prayer 80", async () => {
  reset(new Tile(2946, 3369, 0));
  bankOpen = true;
  prayer = 43;
  const run = async (stock) => {
    pack = [];
    bank = [...stock].map(([id, n]) => ({ id, count: n, name: `item ${id}` }));
    let atBank = false;
    const bot = { ...base, cachedBankOnly: new Map(stock), isValid2004BankTile: () => true, safeWalkNear: async () => {},
      openBankReady: async () => { atBank = true; throw new Error("at the bank"); } };
    const res = await erPack(bot, { data: { freed: true } }, 10).catch((e) => e.message);
    return { res, atBank };
  };
  assert.deepEqual(await run([]), { res: "abort_missing_items", atBank: false });
  assert.deepEqual(await run([[143, 1]]), { res: "at the bank", atBank: true });
  prayer = 80;
  assert.deepEqual(await run([]), { res: "at the bank", atBank: true });
  prayer = 43;
  bankOpen = false;
});

test("prayer is filled up before a crossing, and only when a dose is not wasted", async () => {
  reset(new Tile(2907, 10035, 0));
  prayer = 43;
  give(2434);
  points = 26; // enough to set out by the old rule (24), not enough to arrive
  assert.equal(await erGuardThrowers(base, { data: {} }, "pass", "trollheim"), false);
  assert.equal(drunk, 1);
  await erGuardThrowers(base, { data: {} }, "pass", "trollheim");
  assert.equal(drunk, 1);
});

// ---- Regicide ----
const RABBIT = 3228, FUSED = 3219;
test("a fed catapult guard is not fed again: the bomb goes off", async () => {
  const stand = new Tile(2183, 3184, 0);
  reset(stand);
  let fed = false, fired = 0;
  npcs = [{ id: 1205, name: "Tyras guard", tile: () => stand, used: (id) => { if (id === RABBIT) { fed = true; take(RABBIT); } } }];
  locs = [{ id: 3976, name: "Catapult", tile: () => stand, actions: () => [], used: (id) => { if (fed) { fired++; take(id); } } }];
  give(FUSED);
  give(RABBIT);
  const job = { data: { refused: true, stepFails: { catapult: 3 } } }; // "Oi! Don't mess with that.", then a rabbit was fetched
  for (let i = 0; i < 3 && !fired; i++)
    await regCatapult(base, job, 11);
  assert.equal(fed, true);
  assert.equal(fired, 1);
  assert.ok(visited.every((t) => near(t, stand, 3)), "left the catapult for another rabbit");
});

test("the Regicide shopping list covers both walks through the pass", () => {
  const items = QUEST_CATALOG.find((q) => q.aioId === "regicide").items;
  const used = new Set([954, 882]); // ropes stay behind and arrows are shot; the other tools come back out
  for (const need of regPassKit().filter((r) => used.has(r.id)))
    assert.ok((items.find((i) => i.id === need.id)?.qty ?? 0) >= 2 * need.qty, `item ${need.id}`);
});

// ---- Monkey Madness ----
test("from every village node the walk to Garkor arrives, from the jail without passing the ravine", async () => {
  const garkor = new Tile(2805, 2762, 0);
  const go = async (from) => {
    reset(from);
    for (let i = 0; i < 80; i++)
      if (await mkyWalkVillage(base, garkor, "Garkor"))
        return visited;
    return null;
  };
  for (const [key, node] of MKY_NODES)
    assert.ok(await go(node.tile), `stuck from ${key}`);
  const way = await go(new Tile(2771, 2796, 0));
  assert.ok(way.every((t) => t.x >= 2750), `past the ravine: ${way.map((t) => `${t.x},${t.z}`).join(" ")}`);
});

// ---- Haunted Mine ----
test("the short track: x 2739 south of the rails counts as the south side", async () => {
  reset(new Tile(2739, 4526, 0));
  assert.equal(await hmPassShortCart(base, { data: {} }, true), true);
  assert.equal(visited.length, 0);
});
