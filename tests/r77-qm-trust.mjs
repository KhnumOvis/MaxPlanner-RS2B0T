// All bots follow one Quartermaster, and take from him whatever he sends.
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const no = () => false, empty = () => [], MIN = 60000;
let clock = 1e12; Date.now = () => clock;
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
globalThis.__rs2b0t = {
  apiVersion: 1, Tile, reader: {}, events: { on: () => no }, Trade: { active: no }, ChatDialog: { isOpen: no, canContinue: no }, Locs: {}, Npcs: {}, Shop: { isOpen: no },
  Game: { tile: () => new Tile(2725, 3491), inCombat: no, ingame: () => true }, Skills: { xp: () => 0, level: () => 1, hpFraction: () => 1 }, Equipment: { items: empty, contains: no }, Quests: { points: () => 0 },
  Inventory: { items: empty, countById: () => 0, free: () => 28 }, Bank: { isOpen: no, items: empty }, Execution: { delayTicks: async () => {}, delayUntil: async (f) => !!f(), noteProgress() {} }
};
const { meshMethods } = await import("../src/mesh/mesh.js");
const { meshQuartermasterMethods } = await import("../src/mesh/quartermaster/meshQuartermaster.js");
const { qmDeliveryMethods } = await import("../src/mesh/quartermaster/qmDelivery.js");
const { supplyPolicyMethods } = await import("../src/mesh/supplyPolicy.js");
const qm = (name, o = {}) => ({ peerId: name + "-1", name, normName: name.toLowerCase(), meshRole: "quartermaster", qmEnabled: true, qmActive: false, world: 1, at: clock, ...o });
const bot = (o = {}) => {
  const { cfg = "", role = "peer", ...rest } = o;
  const b = {
    ...meshMethods, ...meshQuartermasterMethods, ...qmDeliveryMethods, ...supplyPolicyMethods, mesh: { peerId: "me", peers: new Map() }, here: [], logs: [], sent: [], saves: 0,
    settings: { str: (k, d) => (k === "quartermasterName" ? cfg : k === "meshRole" ? role : d), bool: (_, d) => d, num: (_, d) => d },
    getMyName: () => "Alice", getMeshWorld: () => 1, assignedQm: "", cachedBankOnly: new Map(), readPeerBankCache: () => null, meshSameWorldPeers: () => b.here, refreshMeshPeer: (id) => b.here.find((p) => p.peerId === id),
    log: (m) => b.logs.push(m), saveState: () => { b.saves++; }, sendMeshPacket: (type, pkt) => b.sent.push([type, pkt]), recordError: (w, e) => { throw e; }, ...rest
  };
  return b;
};
const leader = (b) => b.meshElectQuartermaster(clock)?.name ?? null;
const obeys = (b, name) => b.isAuthorizedQuartermasterSender({ from: name + "-1" }, clock);

test("its own Quartermaster is gone for ten minutes: the bot goes over to the one who is there, for good", () => {
  const b = bot({ assignedQm: "oldboss" }); b.here = [qm("Boss")];
  assert.equal(leader(b), null); clock += 9 * MIN; assert.equal(leader(b), null); assert.equal(obeys(b, "Boss"), false); assert.equal(b.assignedQm, "oldboss");
  clock += MIN; assert.equal(leader(b), "Boss"); assert.equal(b.assignedQm, "boss"); assert.equal(b.saves, 1); assert.equal(obeys(b, "Boss"), true); assert.equal(b.onlineQuartermaster().name, "Boss");
  b.here = [qm("Boss"), qm("OldBoss")]; assert.equal(leader(b), "Boss"); assert.equal(obeys(b, "OldBoss"), false);
});
test("he comes back in time: nothing changes, and the ten minutes start again", () => {
  const b = bot({ assignedQm: "oldboss" }); b.here = [qm("Boss")];
  leader(b); clock += 9 * MIN; b.here.push(qm("OldBoss")); assert.equal(leader(b), "OldBoss");
  b.here.pop(); clock += 2 * MIN; assert.equal(leader(b), null); clock += 9 * MIN; assert.equal(leader(b), null); assert.equal(b.assignedQm, "oldboss");
});
test("nobody else is there: the bot waits for its own, however long", () => {
  const b = bot({ assignedQm: "oldboss" }); leader(b); clock += 300 * MIN; assert.equal(leader(b), null); assert.equal(b.assignedQm, "oldboss");
  b.here = [{ ...qm("Bob"), meshRole: "peer" }]; assert.equal(leader(b), null);
});
test("a name in the settings that is not there: another one stands in until he is", () => {
  const b = bot({ cfg: "Bos5" }); b.here = [qm("Boss")];
  assert.equal(leader(b), null); assert.equal(obeys(b, "Boss"), false); clock += 10 * MIN;
  assert.equal(leader(b), "Boss"); assert.equal(obeys(b, "Boss"), true); assert.equal(b.onlineQuartermaster().name, "Boss"); assert.equal(b.assignedQm, "");
  leader(b); assert.equal(b.logs.filter((l) => /following Boss/.test(l)).length, 1);
  b.here.push(qm("Bos5")); assert.equal(leader(b), "Bos5"); assert.equal(obeys(b, "Boss"), false); assert.equal(obeys(b, "Bos5"), true); assert.equal(b.onlineQuartermaster().name, "Bos5");
});
test("an ordinary bot never becomes the Quartermaster, whatever it calls itself", () => {
  for (const o of [{ cfg: "Bos5" }, { assignedQm: "oldboss" }, {}]) {
    const b = bot(o); b.here = [{ ...qm("Mallory"), meshRole: "peer" }]; leader(b); clock += 60 * MIN;
    assert.equal(leader(b), null); assert.equal(b.isAuthorizedQuartermasterSender({ from: "Mallory-1", name: "Boss" }, clock), false);
  }
});
test("a bot that belonged to another Quartermaster and is made one itself starts work after ten minutes", () => {
  const b = bot({ role: "quartermaster", assignedQm: "oldboss" }); assert.equal(b.isActiveQuartermasterLeader(clock), false);
  clock += 10 * MIN; assert.equal(b.isActiveQuartermasterLeader(clock), true); assert.equal(b.assignedQm, "alice");
});
test("a damaged save changes nobody's Quartermaster", () => {
  const b = bot({ assignedQm: "oldboss", stateUnread: "name" }); b.here = [qm("Boss")]; leader(b); clock += 60 * MIN; assert.equal(leader(b), null); assert.equal(b.assignedQm, "oldboss");
});
test("whatever he sends is taken: owned already, of no use yet, or unknown to the bot", async () => {
  const b = bot({ cfg: "Boss", hasAuditedBankOnce: true, questMap: new Map(), bankStock: new Map([[590, 9]]), canAcceptQmPreempt: () => true, suspendTaskForQuartermaster() {}, needsStarterKit: no }); b.here = [qm("Boss")];
  const items = [[590, 1, "Tinderbox"], [1275, 1, "Rune pickaxe"], [1, 3, "Something"], [995, 50000, "Coins"]];
  await b.handleQmPing({ from: "Boss-1", name: "Boss", txId: "t1", items, bankName: "x", bankTile: { x: 2725, z: 3491, level: 0 } }, true, clock);
  assert.deepEqual(b.sent.map((s) => s[0]), ["QM_ACCEPT"]); assert.deepEqual(b.meshTransfer.bundle.map((r) => [r.id, r.actualQty, r.name]), items);
});
test("rows that are no items are left out", () => {
  const b = bot(); assert.deepEqual(b.acceptQmItems([null, ["x", 1], [-1, 1], [590, -4, "Tinderbox"], [960, 2.7, "Plank"]]).map((r) => [r.id, r.qty]), [[590, 1], [960, 2]]); assert.deepEqual(b.acceptQmItems(undefined), []);
});
