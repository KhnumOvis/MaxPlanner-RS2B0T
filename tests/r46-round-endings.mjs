// What ends a round of the Quartermaster, and what does not: a short fight, the time limit, a bank that stays shut, a hub out of reach.
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const no = () => false, empty = () => [], SEC = 1000, MIN = 60000, SEERS = { x: 2725, z: 3491 };
let clock = 1e12, here, combat; Date.now = () => clock;
globalThis.__rs2b0t = {
  apiVersion: 1, Tile, reader: {}, events: { on: () => no }, Trade: { active: no }, ChatDialog: { isOpen: no, canContinue: no }, Locs: {}, Npcs: {},
  Shop: { isOpen: no, close: async () => {}, stock: empty }, Game: { tile: () => here, inCombat: () => combat, ingame: () => true }, Skills: { xp: () => 0, level: () => 60, hpFraction: () => 1 },
  Inventory: { items: empty, countById: () => 0, free: () => 28, used: () => 0, isFull: no }, Equipment: { items: empty, contains: no }, Quests: { points: () => 40 }, Bank: { isOpen: no, items: empty, close: async () => {} },
  Execution: { delayTicks: async (t) => { clock += 600 * t; }, delayUntil: async (f) => !!f(), noteProgress() {} }
};
const { meshQuartermasterMethods: qm } = await import("../src/mesh/quartermaster/meshQuartermaster.js");
const { qmDeliveryMethods: dl } = await import("../src/mesh/quartermaster/qmDelivery.js");
const ROPE = 954, RUNE = 1333;
const boss = (session, o = {}) => {
  combat = false; here = new Tile(SEERS.x, SEERS.z);
  const b = {
    ...qm, ...dl, settings: { num: (_, d) => d, bool: (_, d) => d }, mesh: { peers: new Map(), digests: new Map(), peerId: "boss", qmBuyCooldown: new Map() }, cachedBankOnly: new Map([[995, 1e6]]), coins: 1e6,
    questReserved: new Map(), questStatuses: [], fleetStock: new Map(), idNames: new Map(), logs: [], sent: [], ended: "", log(m) { this.logs.push(m); }, sendMeshPacket(t, p) { this.sent.push([t, p]); }, writeQmDirective() {}, clearQmDirective() {},
    syncLiveStockFromCache() {}, heldFood: () => null, keepNamesInPack: empty, closeBankAndSync: async () => {}, isDesignatedQuartermaster: () => true, isActiveQuartermasterLeader: () => true, isQuestConfirmedComplete: () => true,
    isSourceBlocked: no, canQuartermasterUseHub: no, resolveNearestBank: () => ({ name: "Seers", tile: SEERS }), referencePrice: () => 100, recordError(w, e) { throw e; }, meshSameWorldPeers: empty, openBankReady: async () => { clock += 6000; return false; },
    stepTravelToMeet: async (t) => { clock += 5000; here = new Tile(t.x, t.z); return "arrived"; }, trimQmShopQueue() {}, qmWaitingPeer: no, qmStepReady: no, ...o
  };
  const finish = b.finishQuartermasterSession;
  b.finishQuartermasterSession = function (why) { this.ended = why; return finish.call(this, why); };
  b.qmSession = { phase: "standby", startedAt: clock, capFrom: clock, itemsBought: 0, itemsDelivered: 0, peersDelivered: 0, boughtCounts: new Map(), busyAt: new Map(), servicedPeers: new Set(), deliveredPeers: new Set(), collectedFrom: new Set(), sentAt: new Map(),
    hubQueue: [], shopQueue: [], collectQueue: [], craftQueue: [], packClearTries: 0, sideFails: 0, ...session };
  return b;
};
const coming = () => ({ enRoutePeer: { peerId: "a", peerName: "A", txId: "t1", acceptedAt: clock, timeoutAt: clock + 4 * MIN, meet: { name: "Seers", tile: SEERS, inPlace: true } } });
const run = async (b, ms, step = 600) => { b.mesh.peers.set("a", { peerId: "a", name: "A", mode: "mesh_transfer", at: clock }); for (const end = clock + ms; clock < end && b.qmSession; clock += step) await b.runQuartermasterJob(); return b; };

test("a fight of less than a minute does not end the round, and the bot on its way is not sent home", async () => {
  const b = boss(coming()); combat = true;
  await run(b, 50 * SEC); assert.ok(b.qmSession); assert.deepEqual(b.sent, []);
});
test("a fight that goes on ends it, and he takes a break before the next round", async () => {
  const b = boss(coming()), from = clock; combat = true;
  await run(b, 5 * MIN); assert.equal(b.ended, "combat_interrupt"); assert.ok(clock - from > 170 * SEC && clock - from < 190 * SEC); // a bot is on its way: three minutes
  assert.equal(b.sent[0][0], "TX_CANCEL"); assert.ok(b.mesh.qmRestUntil > clock);
  assert.equal(await b.meshMaybeStartQuartermaster(clock), false);
});
test("with nobody on the way one minute of fighting is enough", async () => {
  const b = boss(coming()), from = clock; b.isQmServing = no; combat = true;
  await run(b, 5 * MIN); assert.equal(b.ended, "combat_interrupt"); assert.ok(clock - from < 70 * SEC);
});
test("short fights with a pause between them do not add up", async () => {
  const b = boss(coming()); b.qmSession.enRoutePeer.timeoutAt += 10 * MIN;
  for (let i = 0; i < 4; i++) { combat = true; await run(b, 30 * SEC); combat = false; await run(b, 25 * SEC); }
  assert.ok(b.qmSession);
});
test("time up: the bot on its way is still served, and nothing new is begun after it", async () => {
  const late = { startedAt: clock - 31 * MIN, capFrom: 0 }, b = boss({ ...late, ...coming() });
  await run(b, MIN); assert.ok(b.qmSession); assert.deepEqual(b.sent, []);
  b.qmSession.enRoutePeer = null; b.qmSession.phase = "distribute";
  await run(b, 5 * SEC); assert.equal(b.ended, "session_cap");
});
test("time up with a bot that never arrives: its own limit still holds", async () => {
  const b = boss({ startedAt: clock - 31 * MIN, capFrom: 0, ...coming() }), from = clock; b.mesh.peers.clear();
  for (; clock - from < 20 * MIN && b.qmSession; clock += 600) await b.runQuartermasterJob();
  assert.equal(b.ended, "session_cap"); assert.ok(clock - from < 5 * MIN);
});
test("time up with a call that is not answered yet", async () => {
  const b = boss({ startedAt: clock - 31 * MIN, capFrom: 0, phase: "distribute", pingPending: { peerId: "a", peerName: "A", txId: "t1", items: [], sentAt: clock, lastSentAt: clock, expiresAt: clock + 45 * SEC, meet: { name: "Seers", tile: SEERS } } }, { isPingWorthWaiting: no });
  await run(b, 30 * SEC); assert.ok(b.qmSession); await run(b, MIN); assert.equal(b.ended, "session_cap");
});
for (const phase of ["audit_hub", "sync_banks"]) test(`a bank that stays shut (${phase}): another bank first, then the round is over`, async () => {
  const b = boss({ phase }), from = clock;
  await run(b, 30 * MIN); assert.equal(b.ended, "bank_not_opening"); assert.ok(clock - from < 4 * MIN, `${(clock - from) / MIN}`);
  assert.equal(b.logs.filter((l) => /does not open at Seers - going to /.test(l)).length, 1);
  assert.ok(b.mesh.qmRestUntil > clock); assert.equal(await b.meshMaybeStartQuartermaster(clock), false);
});
test("only the first bank is shut: he goes on at the next one", async () => {
  let b = null; const opens = async () => { clock += 6000; return here.x !== SEERS.x; };
  b = boss({ phase: "audit_hub" }, { openBankReady: opens, trimFleetStock() {}, collectFleetGearDemand: () => ({ peers: [], totals: [] }) });
  await run(b, 10 * MIN); assert.equal(b.ended, "no_peers_waiting");
  clock += 11 * MIN; here = new Tile(SEERS.x, SEERS.z); assert.equal(b.qmBase().tile, SEERS); // tried again later
});
test("a bank that opens within the minute is not left", async () => {
  const ready = clock + 40 * SEC, b = boss({ phase: "audit_hub" }, { openBankReady: async () => { clock += 6000; return clock > ready; }, trimFleetStock() {}, collectFleetGearDemand: () => ({ peers: [], totals: [] }) });
  await run(b, 5 * MIN); assert.equal(b.ended, "no_peers_waiting"); assert.equal(b.mesh.qmBaseHolds, undefined);
});
const toHub = (step, queue) => boss({ phase: "buy_hub", buyHubStartedAt: clock, hubQueue: queue }, { canQuartermasterUseHub: () => true, isAtTradingHub: no, stepTravelToSeersHub: async () => { clock += 5000; return step; }, planQmShopQueue: (q) => q });
test("a hub he can't get to: the shops instead", async () => {
  const b = toHub("failed", [{ id: ROPE, qty: 2 }, { id: 1305, qty: 1 }]), from = clock; // no shop has the dragon sword
  while (b.qmSession.phase === "buy_hub" && clock - from < 30 * MIN) await b.runQuartermasterJob();
  assert.equal(b.qmSession.phase, "buy_shop"); assert.deepEqual(b.qmSession.shopQueue.map((e) => e.id), [ROPE]); assert.ok(clock - from < MIN);
});
test("a way to the hub without an end stops after five minutes", async () => {
  const b = toHub("in_progress", [{ id: RUNE, qty: 1 }]), from = clock;
  while (b.qmSession.phase === "buy_hub" && clock - from < 30 * MIN) await b.runQuartermasterJob();
  assert.ok(clock - from < 6 * MIN); assert.notEqual(b.qmSession.phase, "buy_hub");
});
