// Who may give a bot orders: the Quartermaster, known by his id. And a round says why it ended.
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const no = () => false, empty = () => [], MIN = 60000, SEC = 1000;
let clock = 1e12, hp = 1, combat = false; Date.now = () => clock;
const disk = new Map();
globalThis.localStorage = { getItem: (k) => disk.get(k) ?? null, setItem: (k, v) => disk.set(k, String(v)), removeItem: (k) => disk.delete(k), key: (i) => [...disk.keys()][i] ?? null, get length() { return disk.size; } };
globalThis.__rs2b0t = {
  apiVersion: 1, Tile, reader: {}, events: { on: () => no }, Trade: { active: no }, ChatDialog: { isOpen: no, canContinue: no }, Locs: {}, Npcs: {}, Shop: { isOpen: no },
  Game: { tile: () => new Tile(2725, 3491), inCombat: () => combat, ingame: () => true }, Skills: { xp: () => 0, level: () => 60, hpFraction: () => hp }, Equipment: { items: empty, contains: no }, Quests: { points: () => 40 },
  Inventory: { items: empty, countById: () => 0, free: () => 28 }, Bank: { isOpen: no, items: empty }, Execution: { delayTicks: async () => {}, delayUntil: async (f) => !!f(), noteProgress() {} }
};
const { meshMethods: mm } = await import("../src/mesh/mesh.js");
const { meshQuartermasterMethods: qm } = await import("../src/mesh/quartermaster/meshQuartermaster.js");
const CH = "maxplanner:mesh:v1";
const presence = (peerId, name, o = {}) => ({ peerId, name, normName: name.toLowerCase(), meshRole: "quartermaster", qmEnabled: true, qmActive: true, world: 1, seq: 1, at: clock, ...o });
const bot = (peers = [], o = {}) => {
  disk.clear();
  const { cfg = "", ...rest } = o;
  return { ...mm, ...qm, mesh: { peerId: "me", channelName: CH, seq: 0, outbox: [], recentPacketIds: new Map(), inboundQueue: [], digests: new Map(), peers: new Map(peers.map((p) => [p.peerId, p])) },
    settings: { str: (k, d) => (k === "quartermasterName" ? cfg : d), bool: (_, d) => d, num: (_, d) => d }, isMeshEnabled: () => true, getMyName: () => "Alice", getMeshWorld: () => 1, isActiveQuartermasterLeader: no, isDesignatedQuartermaster: no,
    assignedQm: "", cachedBankOnly: new Map(), logs: [], log(m) { this.logs.push(m); }, sent: [], sendMeshPacket(type, pkt) { this.sent.push([type, pkt]); }, canAcceptQmPreempt: () => true, canAcceptQmSyncReason: () => "", recordError(w, e) { throw e; }, ...rest };
};
const from = (id, name = "Boss", o = {}) => ({ type: "QM_PING", from: id, to: "me", name, world: 1, at: clock, txId: "t1", items: [[960, 5, "Plank"]], expiresAt: clock + MIN, ...o });
const store = (p) => disk.set([...keysFor(p.peerId)][0], JSON.stringify(p));
const keysFor = (id) => { const b = { ...mm, mesh: { peerId: id, channelName: CH } }, had = new Set(disk.keys()); b.writeSelfToMeshStorage({ peerId: id, at: clock }); const k = [...disk.keys()].filter((x) => !had.has(x) || x.endsWith(id)); return k; };

test("the Quartermaster himself is obeyed, by name in the settings or by role", () => {
  for (const cfg of ["boss", ""]) assert.equal(bot([presence("q", "Boss")], { cfg }).isAuthorizedQuartermasterSender(from("q")), true);
});
test("his name on a message from another bot is not enough", () => {
  for (const cfg of ["boss", ""]) {
    const b = bot([presence("q", "Boss"), presence("x", "Mallory", { meshRole: "peer", qmActive: false })], { cfg });
    assert.equal(b.isAuthorizedQuartermasterSender(from("x", "Boss")), false);
    assert.equal(b.isAuthorizedQuartermasterSender(from("unknown", "Boss")), false);
    assert.equal(b.isAuthorizedQuartermasterSender(from("me")), false);
  }
});
test("a second one with the role is not obeyed, also while this bot's own Quartermaster is away", () => {
  const two = bot([presence("q", "Boss", { bankCoins: 9e5 }), presence("x", "Other", { bankCoins: 5 })]);
  assert.equal(two.isAuthorizedQuartermasterSender(from("q")), true); assert.equal(two.isAuthorizedQuartermasterSender(from("x", "Other")), false);
  const away = bot([presence("x", "Other")], { assignedQm: "boss" });
  assert.equal(away.isAuthorizedQuartermasterSender(from("x", "Other")), false); assert.equal(away.isAuthorizedQuartermasterSender(from("x", "Boss")), false);
});
test("back after a restart with a new id: his heartbeat in the storage or in the queue is enough", () => {
  for (const cfg of ["boss", ""]) for (const how of ["storage", "queue"]) {
    const b = bot([presence("q-old", "Boss", { at: clock - 5 * SEC })], { cfg, assignedQm: cfg ? "" : "boss" }), fresh = presence("q-new", "Boss");
    if (how === "storage") store(fresh); else b.mesh.inboundQueue.push({ type: "HELLO", from: "q-new", peer: fresh });
    assert.equal(b.isAuthorizedQuartermasterSender(from("q-new")), true, how); assert.deepEqual([...b.mesh.peers.keys()], ["q-new"]);
    assert.equal(b.isAuthorizedQuartermasterSender(from("q-old")), false);
  }
});
test("what a closed tab left in the storage does not push the living one out", () => {
  const b = bot([presence("q-new", "Boss")], { cfg: "boss" }); store(presence("q-old", "Boss", { at: clock - 20 * SEC }));
  assert.equal(b.isAuthorizedQuartermasterSender(from("q-old")), false); assert.equal(b.isAuthorizedQuartermasterSender(from("q-new")), true);
});
test("a heartbeat under another id proves nothing", () => {
  const b = bot([], { cfg: "boss" }); b.mesh.inboundQueue.push({ type: "HEARTBEAT", from: "x", peer: presence("q", "Boss") });
  assert.equal(b.isAuthorizedQuartermasterSender(from("x")), false);
});
test("his heartbeat is late, this bot being on a long walk: he is still obeyed", () => {
  for (const o of [{ cfg: "boss" }, { assignedQm: "boss" }, {}]) assert.equal(bot([presence("q", "Boss", { at: clock - 2 * MIN })], o).isAuthorizedQuartermasterSender(from("q")), true);
});
test("a call from a known bot that is not him is turned down; one from a stranger gets no answer, so the next one counts", async () => {
  const b = bot([presence("x", "Mallory", { meshRole: "peer", qmActive: false })], { cfg: "boss" });
  await b.handleQmPing(from("x"), true, clock); assert.equal(b.sent[0][0], "QM_DECLINE"); assert.equal(b.sent[0][1].reason, "not_quartermaster");
  b.sent = []; await b.handleQmPing(from("q", "Boss", { txId: "t2" }), true, clock); assert.deepEqual(b.sent, []); assert.notEqual(b.mesh.lastDeclinedTxId, "t2");
  store(presence("q", "Boss")); assert.equal(b.isAuthorizedQuartermasterSender(from("q", "Boss", { txId: "t2" })), true);
});
test("only his orders break into what a bot is doing", () => {
  const sync = (id) => ({ type: "QM_SYNC_BANKS", from: id, name: "Boss", world: 1, at: clock, syncId: "s1", expiresAt: clock + MIN, doneIds: [] });
  const peers = () => [presence("q", "Boss"), presence("x", "Mallory", { meshRole: "peer", qmActive: false })];
  for (const [id, yes] of [["q", true], ["x", false]]) for (const pkt of [from(id), sync(id)]) {
    const b = bot(peers(), { cfg: "boss" }); b.enqueueMeshPacket(pkt); assert.equal(!!(b.mesh.qmPingUrgent || b.mesh.qmSyncUrgent), yes, `${id} ${pkt.type}`);
    const c = bot(peers(), { cfg: "boss", readQmDirective: () => pkt }); assert.equal(c.hasUrgentQmInterrupt(), yes, `${id} ${pkt.type}`);
  }
});
test("a round that ends says why: health, a long fight or the time", async () => {
  const end = async (o) => { let why; hp = o.hp ?? 1; combat = !!o.fight;
    const b = { ...bot(), isActiveQuartermasterLeader: () => true, heldFood: () => null, finishQuartermasterSession: async (r) => { why = r; } };
    b.mesh.qmFight = o.fight ? { since: clock - 10 * MIN, seen: clock } : null; b.qmSession = { startedAt: clock - (o.age ?? 1) * MIN, phase: "buy_shop" };
    await b.runQuartermasterJob(); hp = 1; combat = false; return why; };
  assert.equal(await end({ hp: .2 }), "low_health"); assert.equal(await end({ age: 31 }), "session_cap"); assert.equal(await end({ fight: true }), "combat_interrupt");
  assert.equal(await end({ hp: .2, age: 31 }), "low_health"); assert.equal(await end({ hp: .2, fight: true }), "combat_interrupt"); // the fight also gives him a rest
});
