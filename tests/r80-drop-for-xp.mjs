// 3-tick for the XP, and "Drop items for XP": 3-tick training drops the logs it chopped, and nothing that anybody wants.
// Real bot methods on the small server of fixtures/chopping-world.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import { AXE, KNIFE, LOGS, WILLOW, W, YEW, client, held, pass, settle, world } from "./fixtures/chopping-world.mjs";
const { MaxPlanner } = await import("../src/MaxPlanner.js");
const { SETTINGS } = await import("../src/settings.js");
const { SUPPLY_RECIPES } = await import("../src/data/supplies.js");
const Tile = globalThis.__rs2b0t.Tile, KIT = [AXE, KNIFE, LOGS];

function start({ tick = true, drop = true, job = {}, banked = {}, settings = {}, mesh = false, ...o } = {}) {
  world({ chance: 1, pack: [...KIT], ...o });
  for (const [item, n] of Object.entries(banked)) W.bank.set(Number(item), n);
  globalThis.rs2b0t = client();
  const b = new MaxPlanner(), read = (k, d) => ({ useTickMethods: tick, dropItemsForXp: drop, ...settings })[k] ?? SETTINGS[k]?.default ?? d;
  Object.assign(b, { settings: { bool: read, num: read, str: read }, logs: [], trips: 0, peers: [], caches: {}, log(m) { this.logs.push(m); }, recordError(w, e) { throw e; }, ensureTool: async () => "Rune axe", loop: null,
    hasUrgentQmInterrupt: () => !!W.urgent, isMeshEnabled: () => mesh, meshSameWorldPeers: () => b.peers, readPeerBankCache: (id) => b.caches[id] ?? null, maybeYieldGatherSpotToPeer: () => false, canTravelTo: () => true, checkJobSkillGoal: () => null,
    walkToNearestBank: async () => true, openBankReady: async () => { if (!W.bankOpen) b.trips++; return (W.bankOpen = true); }, writeMeshBankCache() {}, saveState() {} });
  b.installTickPort();
  b.cachedBankOnly = new Map(W.bank); b.bankStock = new Map(W.bank);
  b.mode = "gather"; b.needsReaudit = false;
  b.activeJob = { id: WILLOW, qty: 2700, training: true, source: { kind: "woodcutting", tile: new Tile(10, 11), label: "Willows", treeNames: ["Willow"] }, ...job };
  return b;
}
async function run(b, ticks) {
  for (let i = 0; i < ticks; i++) {
    if (!b.turn && b.activeJob && W.state === "running") { b.turn = true; b.runGatherJob().catch((e) => { b.failed = e; }).finally(() => { b.turn = false; b.afterTurn?.(); }); await settle(); }
    await pass();
    if (b.failed) throw b.failed;
  }
}
const nothingLost = (id = WILLOW) => assert.equal(W.got, W.ground.length + held(id) + (W.bank.get(id) ?? 0));

test("the two switches: all four ways, and only a clear yes counts", async () => {
  assert.equal(SETTINGS.useTickMethods.default, false); assert.equal(SETTINGS.dropItemsForXp.default, false);
  for (const tick of [true, false, undefined, "true", 1]) for (const drop of [true, false, undefined, "true", 1]) {
    const b = start({ settings: { useTickMethods: tick, dropItemsForXp: drop } }), what = `3-tick ${tick}, drop ${drop}`; await run(b, 300);
    assert.equal(W.batches.length > 40, tick === true, what); assert.equal(W.ground.length > 40, tick === true && drop === true, what); assert.equal(b.trips > 0, !(tick === true && drop === true), what);
    if (tick !== true || drop !== true) assert.equal(W.ground.length, 0, what);
    nothingLost();
  }
});
test("3-tick for the XP with dropping off: every log is banked, and the knife and one log stay", async () => {
  for (const o of [{}, { pack: [AXE], banked: { [KNIFE]: 1, [LOGS]: 3 } }]) {
    const b = start({ drop: false, ...o }); await run(b, 400);
    assert.ok(W.batches.length > 50); assert.ok(b.trips >= 2); assert.equal(W.ground.length, 0); assert.deepEqual([held(KNIFE), held(LOGS)], [1, 1]); nothingLost();
  }
});
test("training towards a level uses it too, orders and quests never", () => {
  const b = start({ job: { levelUpFor: YEW } }), job = b.activeJob;
  assert.equal(b.wantsTimedChopping(job), true); assert.equal(b.dropsCatch(job), true);
  for (const flag of ["isQuest", "qmJob"]) { assert.equal(b.wantsTimedChopping({ ...job, [flag]: true }), false); assert.equal(b.dropsCatch({ ...job, [flag]: true }), false); }
  b.pendingOrder = { id: 1 }; assert.equal(b.dropsCatch(job), false); b.pendingOrder = null;
  assert.equal(b.dropsCatch({ ...job, training: false, tickBulk: true }), false);
  for (const kind of ["fishing", "mining"]) assert.equal(b.dropsCatch({ ...job, source: { ...job.source, kind } }), false);
});
test("what the plan is short of is banked, with dropping on too", async () => {
  const b = start({ job: { training: false, tickBulk: true, qty: 5000 } });
  b.wantedMap.set(WILLOW, 5000); b.reports = [{ need: [{ id: WILLOW, qty: 5000 }] }]; b.captureTickPlan(b.reports, new Map()); await run(b, 400);
  assert.ok(W.batches.length > 50); assert.equal(W.ground.length, 0); nothingLost();
});

const made = Number(Object.keys(SUPPLY_RECIPES).find((id) => SUPPLY_RECIPES[id].inputs?.some(([part]) => GATHERED(part))));
function GATHERED(part) { return part === YEW || part === WILLOW || part === LOGS || part === 1521 || part === 1517 || part === 1513; }
const log = made ? SUPPLY_RECIPES[made].inputs.find(([part]) => GATHERED(part))[0] : WILLOW;
const ASKS = {
  "the plan": (b, id) => b.wantedMap.set(id, 5), "a quest that is ready": (b, id) => b.readyQuestNeeds.set(id, 5), "a quest's parts": (b, id) => b.questWantedIds.add(id), "a quest's share": (b, id) => b.questReserved.set(id, 5),
  "a later quest": (b, id) => { b.questStatuses = [{ state: "NEEDS_SKILLS", quest: { items: [{ id: 1, anyOf: [id] }] } }]; }, "held for the others": (b, id) => b.fleetStock.set(id, 5),
  "his order to this bot": (b, id) => { b.peers = [{ peerId: "qm", meshRole: "quartermaster", qmJobs: { me: { id, qty: 50 } } }]; }, "his order to another bot": (b, id) => { b.peers = [{ peerId: "qm", qmJobs: { other: { id, qty: 50 } } }]; },
  "the order it was at": (b, id) => { b.mesh.myOrder = { id, qty: 50 }; }, "gathered on order": (b, id) => b.mesh.qmJobItems.set(id, { own: 0 }), "the Quartermaster itself": (b, id) => { b.mesh.qmJobs = { other: { id, qty: 5 } }; },
  "a delivery": (b, id) => { b.meshTransfer = { bundle: [{ id, qty: 5 }] }; }, "another bot's quest": (b, id) => { b.peers = [{ peerId: "x" }]; b.caches.x = { readyQuestNeeds: [[id, 5]] }; }, "another bot's next quest": (b, id) => { b.peers = [{ peerId: "x" }]; b.caches.x = { next: [[id, 5]] }; }
};
test("whoever asks for it, before the first drop: everything is banked", async () => {
  for (const [name, ask] of Object.entries(ASKS)) {
    const b = start({ mesh: true }); ask(b, WILLOW); await run(b, 300);
    assert.equal(W.ground.length, 0, name); assert.ok(b.trips > 0, name); nothingLost();
  }
});
test("a request while the bot chops: nothing is dropped after it", async () => {
  for (const [name, ask] of Object.entries(ASKS)) {
    const b = start({ mesh: true }); await run(b, 30); assert.equal(W.ground.length, 0); ask(b, WILLOW); await run(b, 200);
    assert.equal(W.ground.length, 0, name); assert.ok(b.trips > 0, name); nothingLost();
  }
});
test("a request while the bot drops: it ends at once, and what is left is banked", async () => {
  for (const [name, ask] of Object.entries(ASKS)) for (const at of [1, 3, 5, 6, 12]) {
    const b = start({ mesh: true }); W.onDrop = () => { if (W.ground.length === at) ask(b, WILLOW); }; await run(b, 300);
    assert.equal(W.ground.length, at, name); assert.ok(b.trips > 0, name); nothingLost();
  }
});
test("his order as it really comes in: seen before the main loop has read it, and after that", async () => {
  const b = start({ mesh: true }); for (const real of ["meshSameWorldPeers", "readPeerBankCache"]) delete b[real];
  Object.assign(b.mesh, { peerId: "me", world: 1 });
  let seq = 0; const beat = (qmJobs) => b.enqueueMeshPacket({ v: 1, type: "HEARTBEAT", from: "qm", seq: ++seq, world: 1, peer: { peerId: "qm", name: "Boss", normName: "boss", meshRole: "quartermaster", world: 1, at: Date.now(), seq, qmJobs } });
  W.onDrop = () => { if (W.ground.length === 7) beat({ me: { id: WILLOW, qty: 50 } }); };
  while (W.ground.length < 7) await run(b, 1);
  assert.equal(b.mesh.inboundQueue.length, 1); await run(b, 5); assert.equal(W.ground.length, 7);
  await b.drainMeshInboundQueue(); assert.equal(b.mesh.inboundQueue.length, 0); assert.equal(b.mesh.peers.size, 1);
  for (let i = 0; i < 20; i++) { b.mesh.peers.get("qm").at = Date.now(); await run(b, 10); }
  assert.equal(W.ground.length, 7); assert.ok(b.trips > 0); nothingLost();
});
test("the main loop hears of a request after five items at most", async () => {
  const b = start({ mesh: true }); let turn = 0, most = 0; W.onDrop = () => { most = Math.max(most, ++turn); }; b.afterTurn = () => { turn = 0; };
  await run(b, 200); assert.equal(most, 5); assert.ok(W.ground.length > 20);
});
test("an order for something made of these logs counts as well", async () => {
  assert.ok(made);
  const b = start({ mesh: true, product: log, job: { id: log } }); b.peers = [{ peerId: "qm", qmJobs: { other: { id: made, qty: 5 } } }]; await run(b, 200);
  assert.equal(W.ground.length, 0); assert.ok(b.trips > 0);
});
test("with nobody asking, other requests change nothing, and a request that is over is forgotten", async () => {
  const b = start({ mesh: true }); b.peers = [{ peerId: "qm", qmJobs: { other: { id: 453, qty: 50 } } }]; await run(b, 150); assert.ok(W.ground.length > 10);
  b.peers[0].qmJobs.other.id = WILLOW; await run(b, 10); const before = W.ground.length; await run(b, 100); assert.equal(W.ground.length, before);
  b.peers[0].qmJobs = null; await run(b, 150); assert.ok(W.ground.length > before);
});
test("the knife, the axe and one plain log stay, also when plain logs are the catch", async () => {
  for (const o of [{}, { product: LOGS, job: { id: LOGS } }, { product: LOGS, job: { id: LOGS }, pack: [AXE], banked: { [KNIFE]: 1, [LOGS]: 3 } }]) {
    const b = start(o); W.onDrop = () => assert.ok(held(LOGS) >= 1 && held(KNIFE) === 1 && held(AXE) === 1); await run(b, 400);
    assert.ok(W.ground.length > 20); assert.ok(W.batches.length > 50); assert.ok(b.trips <= 1); assert.ok(W.ground.every((id) => id === b.activeJob.id));
  }
});
test("without the knife or the log there is no 3-tick, so nothing is dropped", async () => {
  for (const pack of [[AXE], [AXE, KNIFE], [AXE, LOGS]]) { const b = start({ pack }); await run(b, 300); assert.equal(W.ground.length, 0); assert.ok(b.trips > 0); }
  const b = start(); globalThis.rs2b0t.protocol.version = 291; b.installTickPort(); await run(b, 300); assert.equal(W.ground.length, 0); assert.ok(b.trips > 0);
});
test("what was in the pack before, or came from elsewhere, is not dropped", async () => {
  for (const late of [0, 1, 2]) { // logs that still come in while it drops
    const b = start({ pack: [...KIT, ...Array(8).fill(WILLOW)] }); let least = 28; W.onDrop = () => { least = Math.min(least, held(WILLOW)); if (W.ground.length > 3 && W.ground.length <= 3 + late) { W.pack.push(WILLOW); W.got++; } }; await run(b, 100);
    assert.equal(least, 8, `${late}`);
  }
  let b = start({ pack: [...KIT, ...Array(20).fill(WILLOW)] }); await run(b, 40); assert.equal(W.ground.length, 0); assert.equal(b.trips, 1, "too few of its own");
  b = start(); await run(b, 40); while (b.turn) await pass(); // somebody takes a few of them
  W.pack.splice(-3); W.seen.pack = [...W.pack]; let low = 28; assert.ok(held(WILLOW) > 5); W.onDrop = () => { low = Math.min(low, held(WILLOW)); }; await run(b, 150); assert.ok(W.ground.length > 0); assert.equal(low, 0, "what is left is still its own");
  b = start(); await run(b, 40); while (b.turn) await pass(); // another task swaps the logs for bought ones
  W.pack = W.seen.pack = [...KIT]; b.startCatchTurn(b.activeJob); b.endCatchTurn(b.activeJob); W.pack = W.seen.pack = [...KIT, ...Array(25).fill(WILLOW)];
  await run(b, 6); assert.equal(W.ground.length, 0); assert.equal(W.bank.get(WILLOW), 25);
  b = start(); await run(b, 40); while (b.turn) await pass(); b.activeJob = { ...b.activeJob }; b.cachedBankOnly = new Map(b.cachedBankOnly); const mine = held(WILLOW); let least = 28; W.onDrop = () => { least = Math.min(least, held(WILLOW)); };
  await run(b, 100); assert.ok(least >= mine, "something else was done at the bank meanwhile: whose logs these are is forgotten");
  b = start(); await run(b, 40); while (b.turn) await pass(); b.activeJob = { ...b.activeJob }; least = 28; W.onDrop = () => { least = Math.min(least, held(WILLOW)); }; await run(b, 100); assert.equal(least, 0, "a new plan for the same work forgets nothing");
});
test("Skip, Pause, another job, danger or either switch: dropping ends at the next item", async () => {
  const off = (b, key) => { const read = b.settings.bool; b.settings = { ...b.settings, bool: (k, d) => (k === key ? false : read(k, d)) }; };
  for (const [name, cause] of Object.entries({ skip: (b) => { b.skipRequest = { at: 0 }; }, pause: () => { W.state = "paused"; }, job: (b) => { b.activeJob = null; }, order: () => { W.urgent = true; }, event: () => { W.hold = "random event"; }, fight: () => { W.fighting = true; }, drop: (b) => off(b, "dropItemsForXp"), tick: (b) => off(b, "useTickMethods") })) {
    const b = start(); W.onDrop = () => { if (W.ground.length === 3) cause(b); }; await run(b, 130); assert.equal(W.ground.length, 3, name);
  }
});
test("in a fight with a full pack it goes to the bank, and an item that can't be dropped does not hold it up", async () => {
  let b = start(); while (W.pack.length < 28) await run(b, 1);
  W.fighting = true; await run(b, 12); assert.ok(b.trips > 0);
  b = start({ sticky: true }); await run(b, 200); assert.ok(b.trips > 0); assert.ok(W.bank.get(WILLOW) > 0);
});
test("while 3-tick rests after unclear answers, nothing is dropped and every log is banked", async () => {
  for (const before of [0, 36]) { // from the start, or with logs of 3-tick in the pack
    const b = start(); await run(b, 1); if (before) await run(b, before);
    b.timedRun.restUntil = Date.now() + 600000; const batches = W.batches.length, got = W.got;
    await run(b, 400); assert.ok(W.batches.length - batches <= 3); assert.ok(W.clicks.length > 50); assert.ok(W.got > got + 50); assert.equal(W.ground.length, 0); assert.ok(b.trips >= 2); nothingLost();
    W.ms += 600000; await run(b, 200); assert.ok(W.batches.length > batches + 20); assert.ok(W.ground.length > 20, "and afterwards it drops again"); nothingLost();
  }
});
test("the rest begins while it drops: that ends at the next item", async () => {
  const b = start(); W.onDrop = () => { if (W.ground.length === 3) b.timedRun.restUntil = Date.now() + 600000; };
  await run(b, 130); assert.equal(W.ground.length, 3); assert.ok(b.trips > 0); nothingLost();
});
test("logs of ordinary clicks in between, as in a fight, are its catch as well", async () => {
  const b = start(); await run(b, 20);
  W.fighting = true; const from = W.got; await run(b, 14); const ordinary = W.got - from; W.fighting = false; assert.ok(ordinary >= 3 && W.clicks.length > 0);
  let least = Infinity; W.onDrop = () => { least = Math.min(least, held(WILLOW)); };
  await run(b, 120); assert.ok(W.ground.length > 0); assert.equal(least, 0); nothingLost();
});
const ONE_TREE = { trees: [{ id: 1, x: 10, z: 12 }] };
test("an Ent at the tree before the first drop: nothing is dropped, and afterwards it drops again", async () => {
  for (const at of [[10, 12], [11, 13], [9, 12]]) {
    const b = start(ONE_TREE); while (W.pack.length < 28) await run(b, 1);
    W.ents = [new Tile(...at)]; const sent = W.batches.length, clicks = W.clicks.length; await run(b, 130);
    assert.equal(W.ground.length, 0, `${at}`); assert.ok(b.trips > 0, "to the bank, as in a fight"); assert.equal(W.batches.length, sent); assert.equal(W.clicks.length, clicks);
    W.ents = []; await run(b, 200); assert.ok(W.batches.length > sent + 20); assert.ok(W.ground.length > 10); nothingLost();
  }
});
test("an Ent that comes while it drops stops that at the next item, wherever in the turn it is", async () => {
  for (const after of [1, 3, 5, 6, 12]) {
    const b = start(ONE_TREE); W.onDrop = () => { if (W.ground.length === after) W.ents = [new Tile(10, 12)]; };
    await run(b, 130); assert.equal(W.ground.length, after); nothingLost();
    W.onDrop = null; W.ents = []; await run(b, 200); assert.ok(W.ground.length > after + 10, "and afterwards it drops again"); nothingLost();
  }
});
test("an Ent elsewhere does not stop it", async () => {
  const b = start(ONE_TREE); W.ents = [new Tile(13, 12)]; await run(b, 130); assert.ok(W.ground.length > 20); assert.equal(b.trips, 0); nothingLost();
});
test("after a fight, a random event, an order or Pause it drops again as well", async () => {
  for (const [name, begin, end] of [["fight", () => { W.fighting = true; }, () => { W.fighting = false; }], ["event", () => { W.hold = "random event"; }, () => { W.hold = null; }],
    ["order", () => { W.urgent = true; }, () => { W.urgent = false; }], ["pause", () => { W.state = "paused"; }, () => { W.state = "running"; }]]) {
    const b = start(ONE_TREE); W.onDrop = () => { if (W.ground.length === 3) begin(); }; await run(b, 130); assert.equal(W.ground.length, 3, name);
    W.onDrop = null; end(); await run(b, 200); assert.ok(W.ground.length > 13, name); nothingLost();
  }
});
