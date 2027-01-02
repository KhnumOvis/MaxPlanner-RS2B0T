// A quest, level or quest points that open a shop are noticed at once, and the Quartermaster uses it without waiting.
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const no = () => false, empty = () => [];
let clock = 1e12, qp, levels, quests, reads; Date.now = () => clock;
const reset = () => { qp = 10; levels = {}; quests = { "Dragon Slayer": "inProgress", "Priest in Peril": "notStarted", "Cook's Assistant": "complete" }; reads = 0; };
reset();
globalThis.__rs2b0t = {
  apiVersion: 1, Tile, reader: {}, events: { on: () => no }, Trade: { active: no }, ChatDialog: { isOpen: no, canContinue: no }, Shop: { isOpen: no, close: async () => {} },
  Game: { tile: () => new Tile(3180, 3440), inCombat: no, ingame: () => true }, Locs: {}, LoopingBot: class {},
  Skills: { xp: () => 0, level: (s) => levels[s] ?? 1, hpFraction: () => 1 }, Inventory: { items: empty, countById: () => 0, free: () => 28 },
  Equipment: { items: empty, contains: no }, Bank: { isOpen: no, items: empty }, Execution: { delayTicks: async () => {}, noteProgress() {} },
  Quests: { points: () => qp, all: () => { reads++; return Object.entries(quests).map(([name, status]) => ({ name, status })); } }
};
const { MaxPlanner } = await import("../src/MaxPlanner.js");
const { shopUnlockMethods } = await import("../src/services/shopUnlocks.js");
const { navigationMethods } = await import("../src/services/navigation/navigation.js");
const { schedulerMethods } = await import("../src/core/scheduler.js");
const { meshQuartermasterMethods: qm } = await import("../src/mesh/quartermaster/meshQuartermaster.js");
const { normQuest } = await import("../src/data/quests.js");
const CHAIN = 1113, PLATE = 1127, MIN = 60000;

const bot = (o = {}) => ({
  ...qm, ...navigationMethods, ...shopUnlockMethods, logs: [], log(m) { this.logs.push(m); }, recordError(_, e) { throw e; },
  shopWatch: new MaxPlanner().shopWatch, hasAuditedBankOnce: true,
  questMap: new Map(Object.entries(quests).map(([k, v]) => [normQuest(k), v])), isSourceBlocked: no,
  mesh: { peers: new Map(), digests: new Map(), peerId: "boss", qmBuyCooldown: new Map(), qmInitialSyncDone: true, qmBusyShopAt: clock, lastMatchCheckAt: clock }, ...o
});
const unlocks = (b) => b.logs.filter((l) => l.startsWith("shop unlocked"));
const look = (b, ms = 5000) => { clock += ms; b.noticeShopUnlocks(); };

test("32 quest points open Scavvo's shop on the same tick, once", () => {
  reset(); const b = bot(); look(b); assert.equal(unlocks(b).length, 0);
  qp = 32; look(b, 600);
  assert.equal(unlocks(b).length, 1); assert.match(unlocks(b)[0], /Scavvo now sells to us - Rune platelegs/);
  assert.equal(b.mesh.qmBusyShopAt, 0); assert.equal(b.mesh.lastMatchCheckAt, 0);
  b.mesh.qmBusyShopAt = clock; look(b); look(b);
  assert.equal(unlocks(b).length, 1); assert.equal(b.mesh.qmBusyShopAt, clock - 10000);
});

test("a quest just done opens its shop before the next bank audit", () => {
  reset(); const b = bot(); look(b); assert.equal(b.resolveQmShopSource(PLATE), null);
  quests["Dragon Slayer"] = "complete"; quests["Cook's Assistant"] = "notStarted"; qp += 2; look(b, 600);
  assert.match(unlocks(b)[0], /Oziach/); assert.equal(b.resolveQmShopSource(PLATE).npc, "Oziach");
  assert.equal(b.questMap.get("cook's assistant"), "complete"); // only the shops' quests are touched, and only when done
  assert.equal(b.questMap.get("priest in peril"), "notStarted");
});

test("a level opens a shop, and a drained level does not open it again", () => {
  reset(); const b = bot(); look(b);
  levels = { ranged: 40 }; look(b); assert.match(unlocks(b)[0], /Armour salesman/);
  levels = { ranged: 38 }; look(b); levels = { ranged: 40 }; look(b);
  assert.equal(unlocks(b).length, 1);
});

test("what was open from the start is not news, nor is anything before the first audit", () => {
  reset(); qp = 40; levels = { ranged: 40, magic: 66, fishing: 68 }; const b = bot(); look(b); look(b);
  assert.deepEqual(b.logs, []); assert.equal(b.mesh.qmBusyShopAt, clock - 10000);
  reset(); const c = bot({ hasAuditedBankOnce: false }); look(c); qp = 40; look(c); c.hasAuditedBankOnce = true; look(c);
  const d = bot({ questMap: new Map() }); look(d);
  assert.deepEqual([...c.logs, ...d.logs], []);
});

test("the quest list is read every few seconds at most, and no more once all shop quests are done", () => {
  reset(); const b = bot(); look(b); assert.equal(reads, 1);
  for (let i = 0; i < 8; i++) look(b, 600);
  assert.equal(reads, 1); look(b, 600); assert.equal(reads, 2);
  for (const q of ["Dragon Slayer", "Priest in Peril", "Heroes' Quest", "Shilo Village"]) quests[q] = "complete";
  look(b); assert.equal(reads, 3);
  look(b); look(b); assert.equal(reads, 3);
});

test("it runs before the mesh on every step", async () => {
  const seen = [];
  await schedulerMethods.stepMaintenance.call({ trackProgress() {}, saveState() {}, retryLoadState: no, noticeShopUnlocks: () => seen.push("shops"), meshTick: async () => seen.push("mesh") });
  assert.deepEqual(seen, ["shops", "mesh"]);
});

test("the Quartermaster goes for rune gear at once, though he shopped for busy bots a minute ago", async () => {
  reset();
  const want = { id: CHAIN, qty: 1, totalQty: 1, cat: "combat", estCost: 50000 };
  const b = bot({
    settings: { num: (_, d) => d, bool: (_, d) => d }, cachedBankOnly: new Map([[995, 1e6]]), fleetStock: new Map(), qmSession: null,
    isDesignatedQuartermaster: () => true, isMidQuestStep: no, meshElectQuartermaster: () => ({ isSelf: true }), readQmDirective: () => null, isPeerEligibleForQm: () => true,
    meshSameWorldPeers: () => [{ peerId: "a", name: "a" }], collectFleetGearDemand: () => ({ peers: [{ peerId: "a", name: "a", items: [want] }], totals: [want] }),
    canQuartermasterUseHub: no, qmGivers: empty, qmTotalSpareWithAnyOf: () => 0, qmCraftable: () => 0, shouldQmStockUp: no, isQmPeerPaused: no, refreshQmPlan() {}, getMyName: () => "boss"
  });
  b.mesh.peers.set("a", { peerId: "a", name: "a", qmBusy: "quest" });
  look(b); b.mesh.qmBusyShopAt = clock - MIN;
  assert.equal(await b.meshMaybeStartQuartermaster(clock), false); // locked
  qp = 32;
  assert.equal(await b.meshMaybeStartQuartermaster(clock), false); // open, but he still takes his break
  look(b, 600);
  assert.equal(await b.meshMaybeStartQuartermaster(clock), true);
  assert.equal(b.mesh.qmBusyShopAt, clock); // the next break counts again
});
