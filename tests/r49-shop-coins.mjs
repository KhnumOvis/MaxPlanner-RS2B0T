// Shopping for the fleet: nothing drops off the list for a slow window or too few coins in the pack, and he sets out with enough.
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const no = () => false, empty = () => [], MIN = 60000, COINS = 995, DEATH = 560, PICK = 1271, KNIFE = 946;
let clock = 1e12, here, open, blank, keepers, pack, bank; Date.now = () => clock;
const held = (id) => pack.reduce((s, i) => s + (i.id === id ? i.count : 0), 0);
const shelf = () => keepers.find((k) => k.tile.x === here.x && k.tile.z === here.z)?.goods ?? [];
const priceOf = (g) => Math.floor(g.price * Math.min(6, 1 + (g.climb ?? 0) / 1000 * g.gone));
globalThis.__rs2b0t = {
  apiVersion: 1, Tile, reader: {}, events: { on: () => no }, Trade: { active: no }, ChatDialog: { isOpen: no, canContinue: no }, Locs: {}, Npcs: {},
  Shop: { isOpen: () => open, close: async () => { open = false; }, stock: () => (blank > 0 ? (blank--, []) : shelf().map((g, slot) => ({ name: g.name, count: g.count, slot }))), // no prices, as in the client
    buy: async (name, qty) => { const g = shelf().find((x) => x.name === name), purse = pack.find((i) => i.id === COINS); let got = 0;
      while (g && got < qty && g.count > 0 && (purse?.count ?? 0) >= priceOf(g)) { purse.count -= priceOf(g); g.gone++; g.count--; got++; }
      if (got) pack.push({ id: g.id, name, count: got }); return got; } },
  Game: { tile: () => here, inCombat: no, ingame: () => true }, Skills: { xp: () => 0, level: () => 60, hpFraction: () => 1 }, Equipment: { items: empty, contains: no }, Quests: { points: () => 40 }, Bank: { isOpen: no, items: empty },
  Inventory: { items: () => pack, countById: held, count: () => 0, free: () => 20, used: () => pack.length, isFull: no }, Execution: { delayTicks: async (t) => { clock += 600 * t; }, delayUntil: async (f) => !!f(), noteProgress() {} }
};
const { meshQuartermasterMethods: qm } = await import("../src/mesh/quartermaster/meshQuartermaster.js");
const { qmDeliveryMethods: dl } = await import("../src/mesh/quartermaster/qmDelivery.js");
const { shopCost, shopKey } = await import("../src/mesh/quartermaster/shopTrip.js");
const { SHOP_OPTIONS } = await import("../src/data/shops.js");
const aubury = SHOP_OPTIONS[DEATH].find((s) => s.npc === "Aubury"), nurmof = SHOP_OPTIONS[PICK][0];
const goods = (shop, id, count, o = {}) => ({ tile: shop.tile, goods: [{ id, name: shop.shopItem, count, price: shop.approxCost, climb: shop.climb, gone: 0, ...o }] });
// He stands at his bank with an empty pack, and shops until the list is done.
const shopping = (want, shops, gold, o = {}) => {
  here = new Tile(3185, 3440); open = false; blank = 0; pack = []; bank = gold; keepers = shops;
  const b = { ...qm, ...dl, settings: { num: (_, d) => d, bool: (_, d) => d }, mesh: { peers: new Map(), digests: new Map(), peerId: "boss", qmBuyCooldown: new Map() }, questReserved: new Map(), questStatuses: [], fleetStock: new Map(), idNames: new Map(), logs: [], trips: 0, opened: 0, log(m) { this.logs.push(m); },
    isDesignatedQuartermaster: () => true, isActiveQuartermasterLeader: () => true, isQuestConfirmedComplete: () => true, isSourceBlocked: no, canQuartermasterUseHub: no, resolveNearestBank: () => ({ name: "bank", tile: new Tile(3185, 3440) }), referencePrice: () => 100,
    recordError(w, e) { throw e; }, heldFood: () => null, trimQmShopQueue() {}, qmWaitingPeer: no, qmStepReady: no, climbToShop: async () => "there", safeWalkNear: async (t) => { here = t; return true; }, openShopVendor: async () => { b.opened++; return (open = true); },
    prepCoinsOnlyAtNearestBank: async (gp) => { b.trips++; here = new Tile(3185, 3440); bank += held(COINS); const take = Math.min(bank, Math.floor(gp)); bank -= take; pack = take ? [{ id: COINS, name: "Coins", count: take }] : []; b.sync(); return "ready"; },
    sync() { b.cachedBankOnly = new Map([[COINS, bank]]); b.coins = bank + held(COINS); }, ...o };
  b.sync();
  b.qmSession = { phase: "buy_shop", startedAt: clock, capFrom: clock, itemsBought: 0, boughtCounts: new Map(), busyAt: new Map(), servicedPeers: new Set(), sentAt: new Map(), hubQueue: [], collectQueue: [], craftQueue: [] };
  b.qmSession.shopQueue = b.planQmShopQueue(want.map(([id, qty]) => ({ id, qty, estCost: 100 })));
  return b;
};
const run = async (b) => { for (let i = 0; i < 200 && b.qmSession.phase === "buy_shop" && b.qmSession.shopQueue.length > 0; i++, clock += 600) await b.runQuartermasterJob(); return b.qmSession.itemsBought; };
const all = (id, count = 5000) => SHOP_OPTIONS[id].map((s) => goods(s, id, count));

test("three hundred death runes in one trip: he takes what they will really cost", async () => {
  const b = shopping([[DEATH, 300]], all(DEATH), 1e6);
  assert.equal(await run(b), 300); assert.equal(b.trips, 1);
});
test("what others bought before makes it dearer, and he knows that from his last visit", () => {
  const b = shopping([[DEATH, 100]], all(DEATH), 1e6), row = [{ id: PICK, shop: nurmof, qty: 1 }], full = b.qmPurseFor(row);
  const stocked = { ...nurmof, stock: 30, restock: 100, climb: 30 }; b.noteQmShelf(stocked, PICK, 10);
  assert.ok(b.qmPurseFor([{ ...row[0], shop: stocked }]) >= shopCost(stocked, 1, 20)); assert.ok(b.qmPurseFor([{ ...row[0], shop: stocked }]) > full);
});
test("never fewer coins than before for a small order", () => {
  const b = shopping([[DEATH, 1]], all(DEATH), 1e6);
  for (const shop of Object.values(SHOP_OPTIONS).flat().filter((s) => s.npc && s.tile)) for (const qty of [1, 3, 4, 28])
    assert.ok(b.qmPurseFor([{ id: shop.id, shop, qty }]) >= qty * Math.max(10, shop.approxCost || 50) * (qty > 3 ? 1.5 : 1.15));
});
test("dearer than the coins in his pack: he fetches more instead of dropping it", async () => {
  const b = shopping([[PICK, 1]], SHOP_OPTIONS[PICK].map((s) => goods(s, PICK, 5, { price: s.approxCost * 2 })), 1e6);
  assert.equal(await run(b), 1); assert.equal(b.trips, 2); assert.ok(b.logs.some((l) => /is not enough for/.test(l)));
});
test("dearer than all he may spend: it ends, and the reserve stays", async () => {
  const b = shopping([[PICK, 1]], SHOP_OPTIONS[PICK].map((s) => goods(s, PICK, 5, { price: s.approxCost * 20 })), 1e6), from = clock;
  assert.equal(await run(b), 0); assert.deepEqual(b.qmSession.shopQueue, []); assert.ok(b.trips <= 3); assert.ok(clock - from < 5 * MIN);
  const poor = shopping([[PICK, 1]], SHOP_OPTIONS[PICK].map((s) => goods(s, PICK, 5, { price: s.approxCost * 2 })), 25000 + Math.ceil(nurmof.approxCost * 1.2));
  assert.equal(await run(poor), 0); assert.ok(bank >= 25000); assert.ok(poor.trips <= 2);
});
test("a window that loads late is opened again", async () => {
  const b = shopping([[PICK, 1]], all(PICK, 5), 1e6); blank = 4;
  assert.equal(await run(b), 1); assert.ok(b.opened > 1);
});
test("a shop that never shows its goods: the next one that has them, and nothing is said about its shelf", async () => {
  const b = shopping([[KNIFE, 1]], [], 1e6), first = b.qmSession.shopQueue[0].shopId; assert.ok(SHOP_OPTIONS[KNIFE].length > 1);
  keepers = SHOP_OPTIONS[KNIFE].filter((s) => shopKey(s) !== first).map((s) => goods(s, KNIFE, 5));
  const shop = SHOP_OPTIONS[KNIFE].find((s) => shopKey(s) === first), before = b.qmShelf(shop, KNIFE);
  b.crossMountainViaBoatBridge = async (to) => { here = to === "west" ? new Tile(2675, 3275) : new Tile(3027, 3218); return "arrived"; };
  assert.equal(await run(b), 1); assert.equal(b.qmShelf(shop, KNIFE), before);
});
test("the reserve is reached at the hub: the shops are still visited", async () => {
  const hub = { canQuartermasterUseHub: () => true, isAtTradingHub: () => true, scanHubChat() {} }, b = shopping([[KNIFE, 1]], all(KNIFE), 25010, hub);
  Object.assign(b.qmSession, { phase: "buy_hub", buyHubStartedAt: clock, hubQueue: [{ id: 1333, qty: 1 }] });
  await b.runQuartermasterJob(); assert.equal(b.qmSession.phase, "buy_shop"); assert.equal(b.qmSession.shopQueue.length, 1);
  b.qmSession.phase = "buy_hub"; b.qmSession.shopQueue = []; await b.runQuartermasterJob(); assert.equal(b.qmSession.phase, "distribute");
});
