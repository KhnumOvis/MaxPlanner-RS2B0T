// The Quartermaster: a quest reward nobody sells must not hide the rune gear, and an emptied shelf is remembered at every shop.
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const no = () => false, empty = () => [], MIN = 60000;
let clock = 1e12, here, open, shelf, pack; Date.now = () => clock;
const reset = () => { here = new Tile(3180, 3440); open = false; shelf = []; pack = []; };
reset();
globalThis.__rs2b0t = {
  apiVersion: 1, Tile, reader: {}, events: { on: () => no }, Trade: { active: no }, ChatDialog: { isOpen: no }, Locs: {},
  Shop: { isOpen: () => open, close: async () => { open = false; }, stock: () => shelf.map((s) => ({ ...s })),
    buy: async (name, qty) => { const s = shelf.find((x) => x.name === name), got = Math.min(qty, s.count); s.count -= got; pack.push({ id: s.id, name, count: got }); return got; } },
  Game: { tile: () => here, inCombat: no, ingame: () => true }, Skills: { xp: () => 0, level: () => 60, hpFraction: () => 1 },
  Inventory: { items: () => pack, countById: (id) => pack.reduce((s, i) => s + (i.id === id ? i.count : 0), 0), free: () => 20 },
  Equipment: { items: empty, contains: no }, Quests: { points: () => 40 }, Bank: { isOpen: no, items: empty },
  Execution: { delayTicks: async () => {}, delayUntil: async (f) => !!f(), noteProgress() {} }
};
const { meshQuartermasterMethods: qm } = await import("../src/mesh/quartermaster/meshQuartermaster.js");
const { qmDeliveryMethods: dl } = await import("../src/mesh/quartermaster/qmDelivery.js");
const { SHOP_OPTIONS } = await import("../src/data/world.js");
const DRAGON = 1305, SCIM = 1333, PLATE = 1127, CHAIN = 1113, RUNE_PICK = 1275, ADDY_PICK = 1271, FIRE = 554, SHEARS = 1735;

const boss = (o = {}) => ({
  ...qm, ...dl, settings: { num: (_, d) => d, bool: (_, d) => d }, mesh: { peers: new Map(), digests: new Map(), peerId: "boss", qmBuyCooldown: new Map() },
  cachedBankOnly: new Map([[995, 1e6]]), coins: 1e6, questReserved: new Map(), questStatuses: [], fleetStock: new Map(), idNames: new Map(), logs: [], log(m) { this.logs.push(m); },
  isDesignatedQuartermaster: () => true, isActiveQuartermasterLeader: () => true, isQuestConfirmedComplete: () => true, isSourceBlocked: no, canQuartermasterUseHub: no, resolveNearestBank: () => ({ name: "bank", tile: here }), referencePrice: () => 100, recordError(w, e) { throw e; }, ...o
});
// What the Quartermaster puts on the list for one bot, through the real demand code.
const LEVELS = { attack: 60, defence: 40, strength: 40, mining: 31 };
const demand = (b, quests, owned = [], levels = LEVELS) => {
  Object.assign(b, {
    meshSameWorldPeers: () => [{ peerId: "a", name: "A", at: clock, tile: here }], isPeerEligibleForQm: () => true, isQmPeerPaused: no,
    readPeerBankCache: () => ({ at: clock, bank: [], useRanged: false }), buildOwnershipIndexFromPeerCache: () => ({}), ownsExactItem: (_, id) => owned.includes(id),
    mergePeerSkillAndQuestTelemetry: () => ({ levels, quests }), resupplyItems: empty, qmSpareCoins: () => 0, qmSentSince: () => 0
  });
  return b.collectFleetGearDemand(clock).totals.map((t) => t.id);
};

test("a dragon weapon nobody sells leaves the rune weapon on the list", () => {
  reset();
  assert.ok(demand(boss(), {}, [1331]).includes(SCIM));
  const after = demand(boss(), { lostCity: true }, [1331]);
  assert.ok(after.includes(SCIM)); assert.ok(!after.includes(DRAGON));
});
test("the dragon weapon is asked for once somebody has one, or the bot has rune already", () => {
  reset();
  assert.ok(demand(boss({ qmSpareBankCount: (id) => (id === DRAGON ? 1 : 0) }), { lostCity: true }, [1331]).includes(DRAGON));
  const owner = demand(boss(), { lostCity: true }, [SCIM]);
  assert.ok(owner.includes(DRAGON)); assert.ok(!owner.includes(SCIM));
});
test("a rune platebody he may not buy leaves the chainbody, but an empty shelf at Oziach does not", () => {
  reset();
  const locked = demand(boss({ isQuestConfirmedComplete: no }), { dragonSlayer: true });
  assert.ok(locked.includes(CHAIN)); assert.ok(!locked.includes(PLATE));
  const b = boss(); b.noteQmShelf(SHOP_OPTIONS[PLATE][0], PLATE, 0);
  const waits = demand(b, { dragonSlayer: true });
  assert.ok(waits.includes(PLATE)); assert.ok(!waits.includes(CHAIN));
});
test("an emptied ordinary shop is left alone for ten minutes, and longer each time it is still empty", () => {
  reset();
  const b = boss(), nurmof = b.resolveQmShopSource(RUNE_PICK);
  assert.equal(b.qmShelf(nurmof, RUNE_PICK), 1);
  b.noteQmShelf(nurmof, RUNE_PICK, 0);
  assert.equal(b.resolveQmShopSource(RUNE_PICK), null); assert.ok(b.resolveQmShopSource(ADDY_PICK)); // only that item
  clock += 9 * MIN; assert.equal(b.resolveQmShopSource(RUNE_PICK), null);
  clock += MIN; assert.ok(b.resolveQmShopSource(RUNE_PICK));
  for (const wait of [20, 40, 60, 60]) {
    b.noteQmShelf(nurmof, RUNE_PICK, 0, true);
    clock += (wait - 1) * MIN; assert.equal(b.resolveQmShopSource(RUNE_PICK), null, `${wait}`);
    clock += MIN; assert.ok(b.resolveQmShopSource(RUNE_PICK), `${wait}`);
  }
  b.noteQmShelf(nurmof, RUNE_PICK, 3); assert.equal(b.qmShelf(nurmof, RUNE_PICK), 1); // never more than fits
  b.noteQmShelf(nurmof, RUNE_PICK, 0); clock += 10 * MIN; assert.ok(b.resolveQmShopSource(RUNE_PICK)); // there was some: from the start
});
test("the next shop with the item takes over, also when the keepers share a name", () => {
  reset();
  const b = boss(), first = b.resolveQmShopSource(FIRE);
  b.noteQmShelf(first, FIRE, 0);
  assert.notEqual(b.resolveQmShopSource(FIRE).npc, first.npc);
  const [lumbridge, khazard] = SHOP_OPTIONS[SHEARS];
  assert.equal(lumbridge.npc, khazard.npc);
  b.noteQmShelf(lumbridge, SHEARS, 0);
  assert.equal(b.qmShelf(lumbridge, SHEARS), 0); assert.equal(b.qmShelf(khazard, SHEARS), 2);
});
test("an empty shelf does not make a bot settle for a weaker pickaxe", () => {
  reset();
  const b = boss(); b.noteQmShelf(b.resolveQmShopSource(ADDY_PICK), ADDY_PICK, 0);
  const list = demand(b, {});
  assert.ok(list.includes(ADDY_PICK)); assert.ok(!list.includes(1273));
});
const visit = async (stock, items, at = SHOP_OPTIONS[RUNE_PICK][0].tile) => {
  reset(); here = at; open = true; shelf = stock; pack = [{ id: 995, name: "Coins", count: 5e5 }];
  const b = boss({ trimQmShopQueue() {}, qmWaitingPeer: no, qmStepReady: no });
  b.qmSession = { phase: "buy_shop", startedAt: clock, capFrom: 0, shopMs: 0, shopTickAt: 0, itemsBought: 0, boughtCounts: new Map(), busyAt: new Map(), servicedPeers: new Set(), sentAt: new Map(),
    shopQueue: items.map(([id, qty]) => ({ id, qty, estCost: 100 })) };
  b.qmSession.shopQueue = b.planQmShopQueue(b.qmSession.shopQueue);
  await b.runQuartermasterJob();
  return b;
};
test("a visit is remembered: what was bought out, what is left and what was not there", async () => {
  const b = await visit([{ id: RUNE_PICK, name: "Rune pickaxe", count: 1, price: 32000 }, { id: ADDY_PICK, name: "Adamant pickaxe", count: 5, price: 3200 }, { id: 1273, name: "Mithril pickaxe", count: 0, price: 1300 }], [[RUNE_PICK, 4], [ADDY_PICK, 2], [1273, 1]]);
  assert.equal(b.qmSession.itemsBought, 3);
  const shop = (id) => SHOP_OPTIONS[id][0];
  assert.deepEqual([RUNE_PICK, ADDY_PICK, 1273].map((id) => b.qmShelf(shop(id), id)), [0, 2, 0]);
});
test("a shop window that never showed its goods says nothing about the shelf", async () => {
  const b = await visit([], [[RUNE_PICK, 1]]);
  assert.equal(b.qmShelf(SHOP_OPTIONS[RUNE_PICK][0], RUNE_PICK), 1);
});
