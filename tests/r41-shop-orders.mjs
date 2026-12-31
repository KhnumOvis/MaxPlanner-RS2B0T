// Where the Quartermaster is not let in, a bot that is buys on his order: who goes, who pays, and what stays refused.
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const no = () => false, empty = () => [], MIN = 60000;
let clock = 1e12, qp = 10, pocket = 0, open = false, shelf = [], pack = []; Date.now = () => clock;
const here = new Tile(3180, 3440);
globalThis.__rs2b0t = {
  apiVersion: 1, Tile, reader: {}, events: { on: () => no }, Trade: { active: no }, ChatDialog: { isOpen: no }, Locs: {}, Npcs: {}, AXES: [], PICKAXES: [],
  Shop: { isOpen: () => open, close: async () => { open = false; }, stock: () => shelf.map((s) => ({ ...s })),
    buy: async (name, qty) => { const s = shelf.find((x) => x.name === name), got = Math.min(qty, s.count); s.count -= got; pocket -= got * s.price; for (let i = 0; i < got; i++) pack.push({ id: s.id, name, count: 1 }); return got; } },
  Game: { tile: () => here, inCombat: no, ingame: () => true }, Skills: { xp: () => 0, level: () => 40, hpFraction: () => 1 },
  Inventory: { items: () => [...pack, ...(pocket ? [{ id: 995, name: "Coins", count: pocket }] : [])], countById: (id) => (id === 995 ? pocket : pack.filter((i) => i.id === id).length), count: (name) => pack.filter((i) => i.name === name).length, free: () => 28 - pack.length, used: () => pack.length, isFull: no },
  Equipment: { items: empty, contains: no }, Quests: { points: () => qp }, Bank: { isOpen: no, items: empty },
  Execution: { delayTicks: async () => {}, delayUntil: async (f) => !!f(), noteProgress() {} }
};
const pick = async (path, key) => Object.values(await import(path)).find((v) => v?.[key]);
const parts = [];
for (const [path, key] of [["mesh/mesh.js", "isMeshEnabled"], ["activities/utilities/shopAndTools.js", "resolveShopSource"], ["mesh/quartermaster/procurement.js", "qmShelf"], ["mesh/quartermaster/ownership.js", "mergePeerSkillAndQuestTelemetry"],
  ["mesh/quartermaster/qmProduction.js", "refreshQmJobs"], ["mesh/quartermaster/amuletOrder.js", "assignAmulets"], ["mesh/quartermaster/meshQuartermaster.js", "meshElectQuartermaster"], ["mesh/quartermaster/qmDelivery.js", "onlineQuartermaster"],
  ["mesh/quartermaster/shopOrder.js", "startBuyOrder"], ["mesh/supplyPolicy.js", "mustAskQm"]])
  parts.push(await pick(`../src/${path}`, key));
const { SHOP_OPTIONS } = await import("../src/data/shops.js");
const LEGS = 1079, PLATE = 1127, ROPE = 954, SCIM = 1333, COINS = 995; // Scavvo sells the legs (32 quest points), Oziach the body
const reset = () => { qp = 10; pocket = 0; open = false; shelf = []; pack = []; };
const bot = (o = {}) => Object.assign({}, ...parts, {
  settings: { bool: (k, d) => o.set?.[k] ?? d, num: (k, d) => o.set?.[k] ?? d, str: (k, d) => o.set?.[k] ?? d }, mesh: { peerId: "q", peers: new Map(), digests: new Map(), qmBuyCooldown: new Map() }, supplyAsks: new Map(), sourceFails: new Map(),
  bankStock: new Map(), cachedBankOnly: new Map([[COINS, 1e6]]), wantedMap: new Map(), readyQuestNeeds: new Map(), questStatuses: [], idNames: new Map(), knownFleet: [], assignedQm: "", coins: 1e6, questMap: new Map([["dragon slayer", "in progress"]]), logs: [],
  log(m) { this.logs.push(m); }, saveState() {}, meshPublishSupplyDigest() { this.published = (this.published ?? 0) + 1; }, meshClaimSpot() {}, canTravelTo: () => true, sortSpots() {}, isQuestConfirmedComplete: no, hasAuditedBankOnce: true,
  isSourceBlocked: no, noteSourceWorked() {}, recordError(w, e) { throw e; }, ...o
});
const peer = (id, o = {}) => ({ peerId: id, name: id, normName: id.toLowerCase(), jobFree: true, buysOnOrder: true, side: "east", jobNo: [], bankCoins: 200000, levels: {}, quests: { qp: 40, "dragon slayer": true }, ...o });
const boss = (peers, totals, o = {}) => {
  const caches = o.caches ?? {};
  const b = bot({ getMyName: () => "Boss", set: { quartermasterName: "Boss" }, isActiveQuartermasterLeader: () => true, isPeerEligibleForQm: () => true, isFreeForQmSelfJob: no, noteQmOwed() {}, qmPlanAhead: empty, assignQmHunts() {},
    qmTotalSpareWithAnyOf: () => 0, qmSpareBankCount: () => 0, qmCraftable: () => 0, qmGivers: empty, meshSameWorldPeers: () => peers, readPeerBankCache: (id) => caches[id] ?? { bank: [] }, ...o });
  b.mesh.peers = new Map(peers.map((p) => [p.peerId, p]));
  b.demand = { peers: o.wants ?? [], totals };
  b.collectFleetGearDemand = () => b.demand;
  b.caches = caches;
  b.round = () => { clock += 61000; b.refreshQmJobs(); return b.mesh.qmJobs; };
  return b;
};
const legs = (qty = 1) => [{ id: LEGS, totalQty: qty, cat: "combat", estCost: 64000 }];
const buyers = (jobs) => Object.entries(jobs).filter(([, j]) => j.buy).map(([p]) => p);

test("a bot with the quest points buys at Scavvo's, and only as many as he has", () => {
  reset();
  const b = boss([peer("low", { quests: { qp: 20 } }), peer("ok")], legs(5)), jobs = b.round();
  assert.deepEqual(buyers(jobs), ["ok"]);
  assert.deepEqual([jobs.ok.id, jobs.ok.qty, jobs.ok.buy], [LEGS, 1, SHOP_OPTIONS[LEGS].find((s) => s.npc === "Scavvo").shopId]);
  assert.match(b.logs.join(), /Scavvo does not let me in - ok buys 1 x Rune platelegs/);
});
test("nobody is sent where he can go himself, or while his own quest points are not known yet", () => {
  reset(); qp = 32; assert.deepEqual(buyers(boss([peer("ok")], legs()).round()), []);
  qp = NaN; assert.deepEqual(buyers(boss([peer("ok")], legs()).round()), []);
  reset(); assert.deepEqual(buyers(boss([peer("ok")], [{ id: ROPE, totalQty: 3 }]).round()), []);
});
test("not a busy bot, one across the mountain, one that turned it down, or one on an older version", () => {
  reset();
  for (const o of [{ jobFree: false }, { side: "west" }, { jobNo: [LEGS] }, { buysOnOrder: undefined }, { quests: {} }])
    assert.deepEqual(buyers(boss([peer("x", o)], legs()).round()), [], JSON.stringify(o));
});
test("the bot that wants it itself goes first, and keeps its piece", () => {
  reset();
  const wants = [{ peerId: "b", items: [{ id: LEGS, qty: 1 }] }], jobs = boss([peer("a", { bankCoins: 9e5 }), peer("b")], legs(), { wants }).round();
  assert.deepEqual(buyers(jobs), ["b"]); assert.equal(jobs.b.own, 1);
});
test("nobody is left with less than 25,000 of its own; he pays the rest, if he can", () => {
  reset();
  const rich = boss([peer("a")], legs()).round().a; assert.ok(200000 - rich.gp >= 25000); assert.equal(rich.coins, rich.gp + 25000);
  const b = boss([peer("a", { bankCoins: 4000 })], legs()), order = b.round().a;
  assert.equal(order.coins, order.gp + 4000); assert.match(b.logs.join(), /I bring [\d,]+gp/);
  const poor = { cachedBankOnly: new Map([[COINS, 50000]]) };
  assert.deepEqual(buyers(boss([peer("a", { bankCoins: 4000 })], legs(), poor).round()), []);
  assert.deepEqual(buyers(boss([peer("a")], legs(), poor).round()), ["a"]); // it pays itself
});
test("he does not promise the same coins twice", () => {
  reset();
  const both = [...legs(), { id: PLATE, totalQty: 1, cat: "combat", estCost: 85000 }], two = () => [peer("a", { bankCoins: 0 }), peer("b", { bankCoins: 0 })];
  assert.equal(buyers(boss(two(), both).round()).length, 2);
  assert.equal(buyers(boss(two(), both, { cachedBankOnly: new Map([[COINS, 130000]]) }).round()).length, 1);
});
test("the order stays with its bot, ends when the thing is there, and is not bought twice", () => {
  reset();
  const b = boss([peer("a"), peer("b")], legs()); const [who] = buyers(b.round()), order = b.mesh.qmJobs[who];
  b.meshSameWorldPeers().find((p) => p.peerId !== who).bankCoins = 9e6;
  assert.deepEqual(buyers(b.round()), [who]); assert.equal(b.mesh.qmJobs[who].since, order.since);
  b.caches[who] = { bank: [[LEGS, 1]], spare: [[LEGS, 1]] }; b.meshSameWorldPeers().find((p) => p.peerId === who).side = "west";
  assert.deepEqual(buyers(b.round()), []);
  assert.equal(b.qmShelf(SHOP_OPTIONS[LEGS].find((s) => s.npc === "Scavvo"), LEGS), 0);
  b.caches[who] = { bank: [] }; b.demand = { peers: [], totals: legs() }; assert.deepEqual(buyers(b.round()), []); // sold out for now
});
test("across the mountain he fetches what was bought for him, nothing else", () => {
  reset();
  const p = peer("a", { side: "west", tile: { x: 2726, z: 3492 } }), b = boss([p], legs(), { isQmPeerPaused: no }); delete b.qmGivers; Object.assign(b, { qmGivers: parts.find((x) => x.qmGivers).qmGivers });
  b.caches.a = { bank: [[LEGS, 1]], spare: [[LEGS, 1], [ROPE, 5]] };
  assert.deepEqual(b.qmGivers(clock), []);
  b.noteQmPurchase({ id: LEGS, buy: "scavvo", qty: 1, had: 0 }, p);
  assert.deepEqual(b.qmGivers(clock).map((g) => [...g.spare]), [[[LEGS, 1]]]);
  b.mesh.qmNoCross = { side: "west" }; assert.deepEqual(b.qmGivers(clock), []);
});
test("a bot that gives up: the shelf counts as empty, nobody else runs there at once", () => {
  reset();
  const peers = [peer("a"), peer("b")], b = boss(peers, legs()), [who] = buyers(b.round());
  peers.find((p) => p.peerId === who).jobNo = [LEGS];
  assert.deepEqual(buyers(b.round()), []);
  clock += 24 * 60 * MIN; assert.equal(buyers(b.round()).length, 1);
});
test("what somebody is hunting is not bought as well", () => {
  reset(); const b = boss([peer("a"), peer("h")], legs()); b.mesh.qmJobs = { h: { id: LEGS, qty: 1, since: clock, hunt: "x" } };
  assert.deepEqual(buyers(b.round()), []);
});
test("a bot can ask for the thing only while somebody could buy it", () => {
  reset();
  assert.equal(boss([peer("a")], []).canQmOrderPurchase(PLATE), true);
  assert.equal(boss([peer("a", { quests: { qp: 40, "dragon slayer": false } })], []).canQmOrderPurchase(PLATE), false);
  assert.equal(boss([], []).canQmOrderPurchase(PLATE), false);
  assert.equal(boss([peer("a")], []).canQmOrderPurchase(ROPE), false);
});

const worker = (order, o = {}) => bot({ getMyName: () => "Alice", isFreeForQmJob: () => true, isActiveQuartermasterLeader: no, onlineQuartermaster: () => ({ qmJobs: { q: order } }), qmSpareBankCount: () => 0, isQuestConfirmedComplete: () => true, ...o });
const scavvo = SHOP_OPTIONS[LEGS].find((s) => s.npc === "Scavvo");
const order = (o = {}) => ({ id: LEGS, qty: 1, buy: scavvo.shopId, gp: 71000, coins: 96000, own: 0, had: 0, since: clock, ...o });

test("the bot goes shopping on order, although it may not buy anything for itself", () => {
  reset(); qp = 40;
  const b = worker(order());
  assert.equal(b.mustAskQm(null), true);
  assert.equal(b.tryStartQmJob(), true); assert.equal(b.mode, "shop");
  assert.deepEqual([b.activeJob.type, b.activeJob.id, b.activeJob.shop.npc, b.activeJob.qmJob], ["shop", LEGS, "Scavvo", true]);
  assert.equal(b.refuseOwnSupply(b.activeJob), false); assert.equal(b.currentQmWork().id, LEGS);
  assert.equal(b.refuseOwnSupply({ type: "shop", id: LEGS, qmJob: true }), true); assert.equal(b.refuseOwnSupply({ type: "shop", id: LEGS, qty: 1 }), true);
});
test("it waits for his coins, says so once, and does not hand them back", () => {
  reset(); qp = 40;
  const b = worker(order({ coins: 75000 }), { cachedBankOnly: new Map([[COINS, 4000]]), planQuestCoins: () => null, buildMeshSkillsSnapshot: () => ({}) });
  assert.equal(b.tryStartQmJob(), false); assert.equal(b.tryStartQmJob(), false);
  assert.equal(b.logs.length, 1); assert.equal(b.published, 1); assert.equal(b.meshCoinNeed().gp, 71000);
  assert.equal(b.mesh.qmJobNo, undefined); // waiting is not refusing
  b.cachedBankOnly.set(COINS, 75000); assert.equal(b.meshCoinNeed().gp, 0); assert.equal(b.meshSurplusOf(COINS), 0);
  assert.equal(b.tryStartQmJob(), true);
});
test("it says no when the shop is closed to it as well, or gave nothing three times", () => {
  reset(); qp = 5;
  const b = worker(order()); assert.equal(b.tryStartQmJob(), false); assert.ok(b.mesh.qmJobNo.has(LEGS)); assert.match(b.logs[0], /needs 32 quest points/);
  qp = 40; const c = worker(order());
  for (let i = 0; i < 3; i++) { assert.equal(c.tryStartQmJob(), true); c.activeJob = null; }
  assert.equal(c.tryStartQmJob(), false); assert.ok(c.mesh.qmJobNo.has(LEGS));
});
test("what it bought is handed in, less its own piece, and it does not go again", () => {
  reset(); qp = 40;
  for (const own of [0, 1]) {
    const b = worker(order({ own, since: clock + own })); assert.equal(b.tryStartQmJob(), true); b.activeJob = null;
    b.cachedBankOnly.set(LEGS, 1); b.bankStock.set(LEGS, 1);
    assert.equal(b.tryStartQmJob(), false); assert.equal(b.mesh.qmJobNo, undefined);
    assert.equal(b.meshSurplusOf(LEGS), 1 - own);
  }
});
test("the purchase itself: enough coins for one dear piece, and no earning of coins for him", async () => {
  reset(); qp = 40;
  let asked = 0; const b = worker(order(), { isSourceJobStuck: no, openShopVendor: async () => (open = true), prepCoinsOnlyAtNearestBank: async (gp) => { asked = gp; pocket = gp; return "ready"; }, climbToShop: async () => "there", safeWalkNear: async () => true, startEarnGoldJob() { throw new Error("earns coins"); } });
  b.tryStartQmJob(); b.activeJob.shop = { ...scavvo, tile: here }; shelf = [{ id: LEGS, name: "Rune platelegs", count: 1, price: 64000 }];
  await b.runShopJob(); assert.equal(asked >= 64000, true); assert.equal(pack.length, 1); assert.equal(b.activeJob.bought, 1);
  reset(); qp = 40; const c = worker(order(), { cachedBankOnly: new Map([[COINS, 96000]]), isSourceJobStuck: no, prepCoinsOnlyAtNearestBank: async () => { c.cachedBankOnly.set(COINS, 0); return "ready"; }, startEarnGoldJob() { throw new Error("earns coins"); } });
  c.tryStartQmJob(); await c.runShopJob(); assert.equal(c.activeJob, null);
});
test("a rune scimitar has no shop at all: nothing changes", () => {
  reset(); assert.deepEqual(boss([peer("a")], []).qmLockedShops(SCIM), []);
});
