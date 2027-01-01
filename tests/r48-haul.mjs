// What the Quartermaster carries for the others: he doesn't eat it, and the round is not over before it is in the bank.
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const no = () => false, empty = () => [], MIN = 60000, SEERS = { x: 2725, z: 3491 }, BREAD = 2309, TROUT = 333, ROPE = 954;
let clock = 1e12, here = new Tile(SEERS.x, SEERS.z), hp = 1, open = false, pack = []; Date.now = () => clock;
globalThis.__rs2b0t = {
  apiVersion: 1, Tile, reader: {}, events: { on: () => no }, Trade: { active: no }, ChatDialog: { isOpen: no, canContinue: no }, Locs: {}, Npcs: {}, Shop: { isOpen: no, close: async () => {}, stock: empty },
  Game: { tile: () => here, inCombat: no, ingame: () => true }, Skills: { xp: () => 0, level: () => 60, hpFraction: () => hp }, Equipment: { items: empty, contains: no }, Quests: { points: () => 40 },
  Inventory: { items: () => pack, countById: (id) => pack.filter((i) => i.id === id).length, free: () => 28 - pack.length, used: () => pack.length, isFull: no },
  Bank: { isOpen: () => open, items: empty, close: async () => { open = false; }, depositAllMatching: async (f) => { pack = pack.filter((i) => !f(i)); } }, depositAllExcept: (keep) => (i) => !keep.includes(i.name),
  Execution: { delayTicks: async (t) => { clock += 600 * t; }, delayUntil: async (f) => !!f(), noteProgress() {} }
};
const { meshQuartermasterMethods: qm } = await import("../src/mesh/quartermaster/meshQuartermaster.js");
const { qmDeliveryMethods: dl } = await import("../src/mesh/quartermaster/qmDelivery.js");
const { upkeepMethods: up } = await import("../src/core/upkeep.js");
const food = (id, name) => ({ id, name, count: 1 }), bread = () => food(BREAD, "Bread"), trout = () => food(TROUT, "Trout");
const eats = (items, o = {}) => { pack = items; return up.heldFood.call({ questReserved: new Map(), cachedBankOnly: new Map(), fleetStock: new Map(), ...o })?.id ?? null; };

test("food he has for the others is not his to eat; his own is", () => {
  hp = .6; const fleetStock = new Map([[BREAD, 1]]);
  assert.equal(eats([bread()], { fleetStock }), null); assert.equal(eats([bread(), trout()], { fleetStock }), TROUT); assert.equal(eats([bread(), bread()], { fleetStock }), BREAD);
  assert.equal(eats([bread()], { fleetStock, cachedBankOnly: new Map([[BREAD, 1]]) }), BREAD); // theirs lies in the bank
  assert.equal(eats([bread()]), BREAD);
  assert.equal(eats([bread()], { fleetStock, questReserved: new Map([[BREAD, 1]]), cachedBankOnly: new Map([[BREAD, 1]]) }), null); // one for his quest, one for them
});
test("the food of a delivery under way stays, also from his own stock; a receiver may eat", () => {
  hp = .6; const bundle = [{ id: BREAD, itemIds: [BREAD] }];
  assert.equal(eats([bread()], { meshTransfer: { role: "donor", bundle } }), null); assert.equal(eats([bread(), trout()], { meshTransfer: { role: "donor", bundle } }), TROUT);
  assert.equal(eats([bread()], { meshTransfer: { role: "receiver", bundle } }), BREAD);
});
test("close to death he eats it all the same", () => {
  hp = .3; assert.equal(eats([bread()], { fleetStock: new Map([[BREAD, 1]]), meshTransfer: { role: "donor", bundle: [{ id: BREAD }] } }), BREAD); hp = 1;
});
const boss = (session, opens) => {
  here = new Tile(SEERS.x, SEERS.z); open = false; pack = [{ id: 995, name: "Coins", count: 10 }, food(ROPE, "Rope")];
  const b = { ...qm, ...dl, settings: { num: (_, d) => d, bool: (_, d) => d }, mesh: { peers: new Map(), digests: new Map(), peerId: "boss", qmBuyCooldown: new Map() }, cachedBankOnly: new Map(), coins: 0, fleetStock: new Map([[ROPE, 1]]), questReserved: new Map(), questStatuses: [],
    idNames: new Map(), ended: "", log() {}, sendMeshPacket() {}, writeQmDirective() {}, clearQmDirective() {}, syncLiveStockFromCache() {}, heldFood: () => null, keepNamesInPack: empty, closeBankAndSync: async () => { open = false; }, recordError(w, e) { throw e; }, isQmTradeOneByOne: no,
    isDesignatedQuartermaster: () => true, isActiveQuartermasterLeader: () => true, canQuartermasterUseHub: no, resolveNearestBank: () => ({ name: "Seers", tile: SEERS }), meshSameWorldPeers: empty, collectFleetGearDemand: () => ({ peers: [], totals: [] }),
    stepTravelToMeet: async (t) => { clock += 5000; here = new Tile(t.x, t.z); return "arrived"; }, openBankReady: async () => { clock += 6000; return (open = opens()); }, finishQuartermasterSession(why) { b.ended = why; b.left = pack.some((i) => i.id === ROPE); b.qmSession = null; } };
  b.qmSession = { startedAt: clock, capFrom: clock, shopQueue: [], hubQueue: [], collectQueue: [], craftQueue: [], boughtCounts: b.fleetStock, busyAt: new Map(), servicedPeers: new Set(), deliveredPeers: new Set(), collectedFrom: new Set(), sentAt: new Map(), packClearTries: 0, sideFails: 0, ...session };
  return b;
};
const run = async (b) => { const from = clock; while (b.qmSession && clock - from < 30 * MIN) { await b.runQuartermasterJob(); clock += 600; } return (clock - from) / MIN; };
for (const phase of ["buy_shop", "distribute"]) {
  test(`${phase}: the bank opens late, and the haul is in it before the round is over`, async () => {
    const ready = clock + 50000, b = boss({ phase }, () => clock > ready); await run(b);
    assert.equal(b.ended, "all_peers_serviced"); assert.equal(b.left, false);
  });
  test(`${phase}: no bank opens, and the round does not pass for a finished one`, async () => {
    const b = boss({ phase }, no), took = await run(b); assert.equal(b.ended, "bank_not_opening"); assert.equal(b.left, true); assert.ok(took < 5, String(took));
  });
}
test("a bank that is full does not keep him for ever", async () => {
  const b = boss({ phase: "distribute" }, () => true), real = globalThis.__rs2b0t.Bank.depositAllMatching; globalThis.__rs2b0t.Bank.depositAllMatching = async () => {};
  const took = await run(b); globalThis.__rs2b0t.Bank.depositAllMatching = real; assert.equal(b.ended, "all_peers_serviced"); assert.ok(took < 5);
});
