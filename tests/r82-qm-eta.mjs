// The Quartermaster's screen can show when the bot he waits for will be there. The bot measures its way, its heartbeat carries the
// result, and nothing but the picture depends on it.
import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
class LoopingBot { settings = settings({}); lines = []; log(m) { this.lines.push(m); } on() {} }
const none = new Proxy(() => undefined, { get: () => () => null });
let clock, who, bankOpen = false, talking = false;
Date.now = () => clock;
const settings = (set) => { const get = (key, fallback) => set[key] ?? fallback; return { bool: get, str: get, num: get }; };
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, Tile, LoopingBot, reader: {}, events: { on: () => () => 0 }, ENT_NPC_IDS: new Set(), AXES: [], PICKAXES: [],
  Game: { tile: () => who?.at ?? null, inCombat: () => false, ingame: () => true, myName: () => who?.called ?? "" },
  Skills: { level: () => 40, xp: () => 0, hpFraction: () => 1 }, Equipment: { items: () => [], contains: () => false }, Quests: { points: () => 0 },
  Inventory: { items: () => [], countById: () => 0, count: () => 0, free: () => 28 }, Bank: { isOpen: () => bankOpen, items: () => [], close: async () => {} }, Shop: { isOpen: () => false },
  Trade: { active: () => false }, ChatDialog: { isOpen: () => talking, canContinue: () => false }, Execution: { delayTicks: async () => {}, delayUntil: async (f) => Boolean(f()) }
}, { get: (o, k) => k in o ? o[k] : none });

const { MaxPlanner } = await import("../src/MaxPlanner.js");
const { SETTINGS } = await import("../src/settings.js");
const { trackEta, readEta, etaView, etaLogLine, etaClock } = await import("../src/mesh/quartermaster/qmEta.js");
const { paintEtaPanel, placeEtaPanel } = await import("../src/ui/qmEtaOverlay.js");
const { paintFullOverlay } = await import("../src/ui/overlay.js");

const SEERS = new Tile(2725, 3491), MEET = { name: "Seers' Village bank", tile: SEERS, inPlace: false };
beforeEach(() => { clock = 1.8e12; who = null; bankOpen = talking = false; });
const as = (bot, run) => { const before = who; who = bot; try { return run(); } finally { who = before; } };

// Two real bots, joined by a channel. The peer walks, the Quartermaster stands at the bank.
const pair = (set = {}, { from = new Tile(2725, 3291), tx = {}, ep = {} } = {}) => {
  const make = (called, at, cfg) => { const b = new MaxPlanner(); Object.assign(b, { called, at, sent: [], errors: [], settings: settings(cfg) }); b.recordError = (tag, err) => b.errors.push(`${tag}: ${err.message}`); Object.assign(b.mesh, { peerId: `${called}-1`, channelName: "c", world: 1 }); b.getMeshWorld = () => b.mesh.world; return b; };
  const qm = make("Boss", SEERS, { meshRole: "quartermaster", ...set }), peer = make("Peerfighter", from, {});
  for (const [a, b] of [[qm, peer], [peer, qm]])
    a.mesh.bc = { postMessage: (pkt) => { a.sent.push(pkt); const copy = structuredClone(pkt); as(b, () => b.enqueueMeshPacket(copy)); } };
  peer.mode = "mesh_transfer"; peer.activeJob = { type: "mesh_transfer", txId: "t1" };
  peer.meshTransfer = { txId: "t1", rev: 3, isQmBundle: true, role: "receiver", phase: "prep_bank", peerId: "Boss-1", peerName: "Boss", bankName: MEET.name, bankTile: SEERS, startedAt: clock, bundle: [], ...tx };
  qm.mode = "mesh_quartermaster"; qm.activeJob = { type: "mesh_quartermaster" };
  qm.qmSession = { phase: "standby", servicedPeers: new Set(), standbyJob: null, enRoutePeer: { txId: "t1", rev: 3, peerId: "Peerfighter-1", peerName: "Peerfighter", items: [], meet: MEET, acceptedAt: clock, timeoutAt: clock + 300000, ...ep } };
  qm.pickQuartermasterStandbyJob = () => null;
  return { qm, peer };
};
const beat = (peer) => as(peer, () => { peer.mesh.lastBeatAt = 0; peer.meshBackgroundBeat(); });
const drain = async (qm) => { who = qm; await qm.drainMeshInboundQueue(); who = null; };
const look = (qm) => as(qm, () => qm.qmEtaForPaint(clock));
// `step` moves the peer once a second; a heartbeat every five seconds.
const walk = async ({ qm, peer }, seconds, step, { every = 5, each = () => {} } = {}) => {
  for (let s = 1; s <= seconds; s++) { clock += 1000; step(peer, s); if (s % every === 0) { beat(peer); await drain(qm); } each(s); }
};
const north = (speed) => (peer) => { const z = Math.min(SEERS.z, peer.at.z + speed); peer.at = new Tile(peer.at.x, z, peer.at.level); };
const secs = (view) => { const m = /~(?:(\d+):)?(\d+):(\d+)$/.exec(view.eta); return m ? (Number(m[1] ?? 0) * 60 + Number(m[2])) * 60 + Number(m[3]) : null; };

const paper = () => {
  const t = [], rects = []; let depth = 0;
  return { t, rects, get depth() { return depth; }, save() { depth++; }, restore() { depth--; }, beginPath() {}, rect() {}, clip() {}, fillRect: (...r) => rects.push(r), measureText(s) { return { width: String(s).length * (/18px/.test(this.font) ? 11 : /monospace/.test(this.font) ? 6.6 : 8) }; }, fillText(s, x, y) { t.push([String(s), x, y]); } };
};
const frame = (qm) => { const c = paper(); as(qm, () => qm.onPaint(c)); return c; };
const texts = (c) => c.t.map(([s]) => s);

test("the setting: one choice of three, off unless somebody chooses", () => {
  const s = SETTINGS.qmEtaDisplay;
  assert.equal(s.default, "off"); assert.deepEqual(s.options, ["off", "log", "panel"]); assert.deepEqual(s.showIf, SETTINGS.meshRole.showIf); assert.equal(s.group, SETTINGS.meshRole.group);
});

test("off, missing or unknown: the picture is the same as without the feature", async () => {
  for (const set of [{}, { qmEtaDisplay: "off" }, { qmEtaDisplay: "sideways" }]) {
    const p = pair(set); await walk(p, 30, north(3));
    const now = frame(p.qm); p.qm.qmEtaForPaint = () => null; const without = frame(p.qm);
    assert.deepEqual(now.t, without.t); assert.deepEqual(now.rects, without.rects); assert.ok(!texts(now).some((s) => /Timeout|ETA ~\d/.test(s)));
  }
});

test("a peer without any setting reports its way, and both displays show the same time", async () => {
  const shown = [];
  for (const qmEtaDisplay of ["log", "panel"]) {
    const p = pair({ qmEtaDisplay }); await walk(p, 30, north(3));
    const view = look(p.qm), c = frame(p.qm);
    assert.equal(view.state, "travelling"); assert.ok(Math.abs(secs(view) - (200 - 90 - 6) / 3) <= 2, view.eta);
    assert.ok(texts(c).some((s) => s.includes(view.eta)), view.eta); assert.deepEqual(p.qm.errors, []); shown.push(view.eta);
    assert.equal(texts(c).includes("QUARTERMASTER"), qmEtaDisplay === "panel"); assert.equal(c.depth, 0);
  }
  assert.equal(shown[0], shown[1]);
});

test("the log gets one line, in place of the one that says the same, and nothing is written down", async () => {
  const p = pair({ qmEtaDisplay: "log" }); await walk(p, 30, north(3)); const lines = p.qm.lines.length;
  const c = frame(p.qm); for (let i = 0; i < 50; i++) { clock += 1000; frame(p.qm); }
  assert.equal(texts(c).filter((s) => /^QM · Peerfighter → Seers' Village.* \| \d+t · ETA ~00:3/.test(s)).length, 1); assert.ok(!texts(c).some((s) => s.startsWith("Then: Standby")));
  assert.equal(p.qm.lines.length, lines); p.qm.logMinimized = true; p.qm.logControls = { ready: true, publish() {} };
  assert.ok(!texts(frame(p.qm)).some((s) => s.startsWith("QM ·"))); p.qm.logMinimized = false; talking = true; assert.ok(!texts(frame(p.qm)).some((s) => s.startsWith("QM ·")));
});

test("the time runs down by the clock, not by the number of frames, and never below zero", async () => {
  const p = pair({ qmEtaDisplay: "panel" }); await walk(p, 30, north(3));
  const first = secs(look(p.qm)); for (let i = 0; i < 500; i++) look(p.qm); assert.equal(secs(look(p.qm)), first);
  clock += 10000; assert.equal(secs(look(p.qm)), first - 10);
  const q = pair({ qmEtaDisplay: "panel" }); await walk(q, 60, north(3)); assert.ok(secs(look(q.qm)) < 20);
  clock += 20000; assert.equal(look(q.qm).eta, "ETA ~00:00"); assert.equal(look(q.qm).state, "travelling", "zero is no arrival");
});

test("the timeout is its own number: longer limits don't touch the estimate", async () => {
  const p = pair({ qmEtaDisplay: "panel" }); await walk(p, 30, north(3)); const before = look(p.qm);
  p.qm.qmSession.enRoutePeer.timeoutAt += 120000; const after = look(p.qm);
  assert.equal(before.timeout, "04:30"); assert.equal(after.timeout, "06:30"); assert.equal(after.eta, before.eta);
  const limit = p.qm.qmSession.enRoutePeer.timeoutAt; who = p.qm; p.qm.status = ""; await p.qm.runQuartermasterStandbyTick(p.qm.qmSession, clock);
  assert.equal(p.qm.status, "QM [standby]: Peerfighter en route to Seers' Village bank (390s)"); assert.equal(p.qm.qmSession.enRoutePeer.timeoutAt, limit);
});

test("no time before the way has been measured, and a new speed is taken over", async () => {
  const p = pair({ qmEtaDisplay: "panel" }, { from: new Tile(2600, 3091) });
  await walk(p, 5, north(3)); assert.equal(look(p.qm).eta, "ETA --:--"); await walk(p, 5, north(3)); assert.equal(secs(look(p.qm)), null);
  await walk(p, 5, north(3)); assert.ok(secs(look(p.qm)) > 0);
  await walk(p, 60, north(1.5)); const left = SEERS.z - p.peer.at.z - 6; assert.ok(Math.abs(secs(look(p.qm)) - left / 1.5) <= 4, `${look(p.qm).eta} for ${left} tiles`);
});

const at = (x, z, level = 0) => ({ x, z, level });
const obs = (now, tile, more = {}) => ({ now: clock + now, txId: "t", rev: 0, world: 1, tile, target: at(100, 1000), preparing: false, crossing: false, ...more });
const run = (list) => list.reduce((track, o) => trackEta(track, o), null);
const steady = (n, from = 0, z = 0) => Array.from({ length: n }, (_, i) => obs(from + i * 5000, at(100, z + i * 15)));

test("several heartbeats in one moment are one look", () => {
  const one = trackEta(null, obs(0, at(100, 0))); assert.equal(trackEta(one, obs(0, at(100, 0))), one); assert.equal(trackEta(one, obs(999, at(100, 3))), one);
  assert.equal(run([0, 10, 20, 30, 40].map((ms, i) => obs(ms, at(100, i)))).out.seconds, null);
});
test("standing still is a delay, and the time afterwards is measured anew", () => {
  let t = run(steady(6)); assert.equal(t.out.state, "travelling"); assert.equal(t.out.seconds, Math.round((1000 - 75 - 6) / 3));
  for (let i = 1; i <= 4; i++) t = trackEta(t, obs(25000 + i * 5000, at(100, 75)));
  assert.equal(t.out.state, "delayed"); assert.equal(t.out.seconds, null);
  for (let i = 1; i <= 2; i++) t = trackEta(t, obs(45000 + i * 5000, at(100, 75 + i * 15))); assert.equal(t.out.seconds, null);
  t = trackEta(t, obs(60000, at(100, 120))); assert.ok(Math.abs(t.out.seconds - (880 - 6) / 3) <= 1, String(t.out.seconds));
});
test("a teleport, a ladder, another world, order or bank: measured anew", () => {
  for (const o of [obs(30000, at(100, 700)), obs(30000, at(100, 90, 1)), obs(30000, at(100, 90), { world: 2 }), obs(30000, at(100, 90), { target: at(400, 900) }), obs(30000, at(100, 90), { rev: 1 })]) {
    const t = trackEta(run(steady(6)), o); assert.equal(t.out.state, "recalculating"); assert.equal(t.out.seconds, null); assert.equal(t.samples.length, 1);
  }
  let t = trackEta(run(steady(6)), obs(30000, at(100, 700))); for (let i = 1; i <= 2; i++) t = trackEta(t, obs(30000 + i * 5000, at(100, 700 + i * 15)));
  assert.equal(t.out.seconds, Math.round((270 - 6) / 3));
  assert.equal(trackEta(t, obs(41000, at(100, 0), { txId: "other" })).out.state, "travelling", "a new delivery is no change of the old one");
});
test("another order, world or place within the same second counts at once", () => {
  const t = run(steady(6)); assert.equal(trackEta(t, obs(25500, at(100, 76))), t);
  for (const o of [{ rev: 1 }, { world: 2 }, { target: at(100, 1001) }, { target: at(100, 1000, 1) }, { peerId: "x" }, { txId: "x" }]) {
    const next = trackEta(t, obs(25500, at(100, 76), o)); assert.notEqual(next, t); assert.equal(next.out.seconds, null, JSON.stringify(o)); assert.equal(next.samples.length, 1); assert.equal(next.out.rev, o.rev ?? 0);
  }
});
test("on a way round there is no time instead of a wrong one", () => {
  let t = run(steady(6)); for (let i = 1; i <= 8; i++) t = trackEta(t, obs(25000 + i * 5000, at(100 + i * 15, 75)));
  assert.equal(t.out.state, "recalculating"); assert.equal(t.out.seconds, null);
  const times = []; t = run(steady(6)); for (let i = 1; i <= 8; i++) { t = trackEta(t, obs(25000 + i * 5000, at(100 + i * 15, 75))); times.push(t.out.seconds); }
  assert.ok(times.slice(1).every((s) => s === null), `no growing time while the speed from before fades: ${times}`);
});
test("boats and banks on the way: said so, without a time", () => {
  let t = trackEta(run(steady(6)), obs(30000, at(100, 90), { crossing: true })); assert.equal(t.out.state, "transit");
  t = trackEta(t, obs(35000, at(100, 95), { preparing: true })); assert.equal(t.out.state, "preparing"); assert.equal(t.out.seconds, null);
});
test("the clock going back or an endless way give no nonsense", () => {
  assert.equal(trackEta(run(steady(6)), obs(-60000, at(100, 90))).out.seconds, null);
  const far = { target: at(100, 9999) }; const t = run([0, 5000, 10000, 15000].map((ms, i) => obs(ms, at(100, i * 2), far))); assert.equal(t.out.seconds, null);
});

test("the real places: a boat trip, a bank on the way, the meeting bank", () => {
  const { peer } = pair(); const say = (tile) => { peer.at = tile; clock += 5000; return as(peer, () => peer.buildMeshPresence(clock)).qmEta.state; };
  assert.equal(say(new Tile(3185, 3440)), "transit", "east of the mountain"); assert.equal(say(new Tile(2800, 3150)), "transit", "Karamja"); assert.equal(say(new Tile(2820, 9870)), "transit", "the tunnel");
  assert.equal(say(new Tile(2655, 3283)), "recalculating"); bankOpen = true; assert.equal(say(new Tile(2655, 3283)), "preparing"); assert.equal(say(new Tile(2725, 3487)), "arrived", "the bank there is the meeting");
});

test("only the one who comes to the Quartermaster reports, and everything else in the heartbeat stays as it was", () => {
  const field = (tx) => { const { peer } = pair({}, { tx }); const p = as(peer, () => peer.buildMeshPresence(clock)); assert.deepEqual(peer.errors, []); return p; };
  for (const tx of [{}, { role: "donor", collect: true }, { phase: "rendezvous" }]) assert.ok(field(tx).qmEta);
  for (const tx of [{ inPlace: true }, { role: "donor" }, { role: "receiver", collect: true }, { confirmed: true }, { phase: "trade" }]) assert.ok(!("qmEta" in field(tx)), JSON.stringify(tx));
  const { peer } = pair(); peer.meshTransfer = null; assert.ok(!("qmEta" in as(peer, () => peer.buildMeshPresence(clock)))); assert.equal(peer.qmEtaTrack, null);
  const { qmEta, ...rest } = field({}); const q = pair(); q.peer.qmEtaForPresence = undefined; assert.deepEqual(rest, as(q.peer, () => q.peer.buildMeshPresence(clock))); assert.ok(JSON.stringify(qmEta).length < 130);
});

test("a bot of an older version: on its way, no time, no error", async () => {
  const p = pair({ qmEtaDisplay: "panel" }); p.peer.qmEtaForPresence = undefined; await walk(p, 60, north(3));
  const view = look(p.qm); assert.deepEqual([view.label, view.eta, view.timeout], ["En route", "", "04:00"]); assert.ok(texts(frame(p.qm)).includes("En route")); assert.deepEqual(p.qm.errors, []);
});
test("an older Quartermaster takes the new heartbeat as before", async () => {
  const p = pair(); await walk(p, 30, north(3)); const rec = p.qm.mesh.peers.get("Peerfighter-1"); assert.equal(rec.txId, "t1"); assert.equal(rec.mode, "mesh_transfer"); assert.deepEqual(rec.tile, { x: 2725, z: 3381, level: 0 });
});

test("no news for 25 seconds: waiting for news, not gone", async () => {
  const p = pair({ qmEtaDisplay: "panel" }); await walk(p, 30, north(3)); clock += 25000; assert.equal(look(p.qm).state, "travelling"); clock += 1000;
  assert.deepEqual([look(p.qm).label, look(p.qm).eta], ["Awaiting update", ""]); p.qm.mesh.peers.clear(); assert.equal(look(p.qm).label, "Awaiting update"); assert.ok(p.qm.qmSession.enRoutePeer);
  await walk(p, 5, north(3)); assert.notEqual(look(p.qm).state, "awaiting");
});
test("late, future, foreign and damaged readings are not used", async () => {
  const p = pair({ qmEtaDisplay: "panel" }); await walk(p, 30, north(3)); const good = structuredClone(p.qm.mesh.peers.get("Peerfighter-1")), ep = p.qm.qmSession.enRoutePeer, was = look(p.qm).eta;
  assert.ok(readEta(good, ep, 1, clock));
  for (const o of [{ sampledAt: clock + 60000 }, { sampledAt: "x" }, { state: "gone" }, { seconds: -5 }, { seconds: Infinity }, { seconds: NaN }, { seconds: "9" }, { seconds: undefined }, { target: [2725, 3491, 1] }, { target: null }, { rev: 4 }])
    assert.equal(readEta({ ...good, qmEta: { ...good.qmEta, ...o } }, ep, 1, clock), null, JSON.stringify(o));
  for (const o of [{ txId: "t0" }, { world: 2 }, { peerId: "x" }, { qmEta: 7 }, { qmEta: null }]) assert.equal(readEta({ ...good, ...o }, ep, 1, clock), null, JSON.stringify(o));
  p.qm.mesh.peers.set("Peerfighter-1", { ...good, qmEta: { ...good.qmEta, seconds: 900, sampledAt: good.qmEta.sampledAt - 5000 } }); assert.equal(look(p.qm).eta, was, "an older one came in later");
});
test("a new delivery to the same bot begins without the old time", async () => {
  const p = pair({ qmEtaDisplay: "panel" }); await walk(p, 30, north(3)); assert.ok(look(p.qm).eta.includes("~"));
  Object.assign(p.qm.qmSession.enRoutePeer, { txId: "t2", acceptedAt: clock }); assert.deepEqual([look(p.qm).state, look(p.qm).eta], ["enroute", ""]);
  Object.assign(p.peer.meshTransfer, { txId: "t2" }); p.peer.at = new Tile(2725, 3291); await walk(p, 5, north(3)); assert.equal(look(p.qm).eta, "ETA --:--");
});

const bump = {
  world: (p) => { p.qm.mesh.world = 2; }, "meeting tile": (p) => { p.qm.qmSession.enRoutePeer.meet = { ...MEET, tile: new Tile(2726, 3491) }; },
  "meeting floor": (p) => { p.qm.qmSession.enRoutePeer.meet = { ...MEET, tile: new Tile(2725, 3491, 1) }; }, order: (p) => { p.qm.qmSession.enRoutePeer.rev++; }
};
const follow = {
  world: (p) => { p.peer.mesh.world = 2; }, "meeting tile": (p) => { p.peer.meshTransfer.bankTile = new Tile(2726, 3491); },
  "meeting floor": (p) => { p.peer.meshTransfer.bankTile = new Tile(2725, 3491, 1); }, order: (p) => { p.peer.meshTransfer.rev++; }
};
test("another world, order or meeting place: the old time is gone at once, and a new one comes with the new way", async () => {
  for (const what of Object.keys(bump)) {
    const p = pair({ qmEtaDisplay: "panel" }, { from: new Tile(2725, 3241) }); await walk(p, 30, north(3)); assert.ok(secs(look(p.qm)) > 0);
    bump[what](p); assert.equal(secs(look(p.qm)), null, what); assert.equal(p.qm.qmEtaSeen.best, null); await walk(p, 5, north(3)); assert.equal(secs(look(p.qm)), null, `${what}: the bot still tells the old one`);
    follow[what](p); await walk(p, 5, north(3)); assert.equal(secs(look(p.qm)), null); await walk(p, 10, north(3)); assert.ok(secs(look(p.qm)) > 0, `${what}: ${look(p.qm).label}`);
  }
});
test("looking at the picture does not note the world", async () => {
  const p = pair({ qmEtaDisplay: "panel" }); await walk(p, 30, north(3)); globalThis.rs2b0t = { world: 2 };
  try { assert.equal(secs(look(p.qm)), null); assert.equal(p.qm.mesh.world, 1); } finally { delete globalThis.rs2b0t; }
});

// Puts a packet of the peer into his queue as the channel does, with something wrong about it.
const post = (p, type, more = {}) => as(p.qm, () => p.qm.enqueueMeshPacket({ v: 1, seq: 9000 + p.qm.mesh.inboundQueue.length, type, from: "Peerfighter-1", to: "Boss-1", txId: "t1", world: 1, at: clock, items: [[590, 1, "Tinderbox"]], ...more }));
const WRONG = { "another bot's": { to: "Other-1" }, "from somebody else": { from: "Other-1" }, "another world": { world: 2 }, "another delivery": { txId: "t0" }, expired: { expiresAt: 1 }, future: { at: 1.9e12 }, "no time": { at: undefined }, "unknown version": { v: 99 } };
test("a waiting message counts only when it is for him, for this delivery and still true", async () => {
  for (const type of ["QM_READY", "TX_CANCEL"]) for (const [what, more] of Object.entries(WRONG)) {
    const p = pair({ qmEtaDisplay: "panel" }); await walk(p, 30, north(3)); const before = look(p.qm); post(p, type, more); const queue = structuredClone(p.qm.mesh.inboundQueue);
    assert.deepEqual(look(p.qm), before, `${type}, ${what}`); assert.deepEqual(p.qm.mesh.inboundQueue, queue, "only read");
    if (["another bot's", "from somebody else", "another delivery", "unknown version"].includes(what)) { await drain(p.qm); assert.deepEqual(look(p.qm), before, `${type}, ${what}, processed`); }
  }
  for (const more of [{ items: [] }, { items: undefined }, { type: "TX_READY" }, { type: "NONSENSE" }]) { const p = pair({ qmEtaDisplay: "panel" }); await walk(p, 30, north(3)); post(p, "QM_READY", more); assert.equal(look(p.qm).label, "Travelling", JSON.stringify(more)); }
});
test("a bot that hands things in is ready with its own message, for things he asked for", async () => {
  const start = async () => { const p = pair({ qmEtaDisplay: "panel" }, { tx: { role: "donor", collect: true }, ep: { collect: true, items: [[590, 1, "Tinderbox"]] } }); await walk(p, 30, north(3)); assert.equal(look(p.qm).label, "Travelling"); return p; };
  for (const [type, more] of [["QM_READY", {}], ["TX_READY", { items: [[1, 1, "x"]] }], ["TX_READY", { items: [[590, 0, "x"]] }], ["TX_READY", { to: "Other-1" }]]) { const p = await start(); post(p, type, more); assert.equal(look(p.qm).label, "Travelling", type + JSON.stringify(more)); }
  const p = await start(); post(p, "TX_READY"); assert.equal(look(p.qm).label, "Ready to trade"); await drain(p.qm); assert.equal(p.qm.meshTransfer.collect, true); assert.equal(look(p.qm), null);
});
test("ready grows old like every other news, a repeated one is new again", async () => {
  const p = pair({ qmEtaDisplay: "panel" }); await walk(p, 30, north(3)); post(p, "QM_READY"); clock += 25000; assert.equal(look(p.qm).label, "Ready to trade"); clock += 5000; assert.equal(look(p.qm).label, "Awaiting update");
  post(p, "QM_READY"); assert.equal(look(p.qm).label, "Ready to trade"); post(p, "TX_CANCEL"); assert.equal(look(p.qm), null); clock += 60000; assert.equal(look(p.qm), null, "a cancel stays one");
});
test("goodbye is for everybody, but not one that names another bot", async () => {
  const p = pair({ qmEtaDisplay: "panel" }); await walk(p, 30, north(3)); post(p, "BYE", { to: "Other-1" }); assert.ok(look(p.qm)); post(p, "BYE", { to: undefined, txId: undefined }); assert.equal(look(p.qm), null);
});
test("messages that have nothing to do with it are no sign of life", async () => {
  const p = pair({ qmEtaDisplay: "panel" }); await walk(p, 30, north(3)); const peer = structuredClone(p.qm.mesh.peers.get("Peerfighter-1")); clock += 26000; assert.equal(look(p.qm).label, "Awaiting update");
  const beatOf = (more, pkt = {}) => { p.qm.mesh.inboundQueue = []; post(p, "HEARTBEAT", { txId: undefined, peer: { ...peer, at: clock, qmEta: { ...peer.qmEta, sampledAt: clock }, ...more }, ...pkt }); return look(p.qm).label; };
  for (const [more, pkt] of [[{ txId: "t0" }], [{ world: 2 }], [{ peerId: "x" }], [{}, { to: "Other-1" }], [{}, { world: 2 }], [{}, { expiresAt: 1 }], [{}, { type: "SUPPLY_DIGEST" }]]) assert.equal(beatOf(more, pkt), "Awaiting update", JSON.stringify([more, pkt]));
  assert.equal(beatOf({}), "Travelling"); await drain(p.qm); assert.equal(look(p.qm).label, "Travelling");
});
test("the log names the bank they really meet at", async () => {
  const FALADOR = { name: "Falador East bank", tile: new Tile(3013, 3355), inPlace: false };
  for (const qmEtaDisplay of ["off", "panel", "log"]) {
    const p = pair({ qmEtaDisplay }, { from: new Tile(3013, 3155), tx: { bankName: FALADOR.name, bankTile: FALADOR.tile }, ep: { meet: FALADOR } }); p.qm.at = FALADOR.tile; await walk(p, 30, north(3));
    const all = texts(frame(p.qm)); assert.ok(!all.some((s) => s.includes("Seers' Village")), all.join(" / ")); assert.ok(all.some((s) => s.startsWith("Next: Fleet Quartermaster [standby]")));
    assert.equal(all.filter((s) => s === "Then: Standby (ready) while Peerfighter travels to Falador East bank").length, qmEtaDisplay === "log" ? 0 : 1); assert.equal(all.filter((s) => s.startsWith("QM · Peerfighter → Falador East bank")).length, qmEtaDisplay === "log" ? 1 : 0);
  }
  const p = pair(); delete p.qm.qmSession.enRoutePeer.meet; assert.match(as(p.qm, () => p.qm.upcomingActions())[1], /travels to the meeting place$/);
});

test("arrived is where the bot stands; ready is its own message, even while he is busy with something else", async () => {
  const p = pair({ qmEtaDisplay: "panel" }, { from: new Tile(2725, 3461) }); await walk(p, 10, north(3)); assert.equal(look(p.qm).label, "Arrived");
  as(p.peer, () => p.peer.sendMeshPacket("QM_READY", { to: "Boss-1", txId: "t0", items: [] })); assert.equal(look(p.qm).label, "Arrived", "for another delivery");
  as(p.peer, () => p.peer.sendMeshPacket("QM_READY", { to: "Boss-1", txId: "t1", items: [[590, 1, "Tinderbox"]] })); assert.equal(look(p.qm).label, "Ready to trade");
  await drain(p.qm); assert.equal(p.qm.meshTransfer.role, "donor"); assert.equal(look(p.qm), null, "the trade begins, the display is gone"); assert.equal(p.qm.qmEtaSeen, null);
});
test("canceled, gone, replaced or stopped: nothing is shown any more", async () => {
  for (const end of [(p) => as(p.peer, () => p.peer.sendMeshPacket("TX_CANCEL", { to: "Boss-1", txId: "t1", reason: "x" })), (p) => as(p.peer, () => p.peer.sendMeshPacket("BYE", {}))]) {
    const p = pair({ qmEtaDisplay: "panel" }); await walk(p, 20, north(3)); assert.ok(look(p.qm)); end(p); assert.equal(look(p.qm), null); await drain(p.qm); assert.equal(p.qm.qmSession.enRoutePeer, null); assert.equal(look(p.qm), null);
  }
  const p = pair({ qmEtaDisplay: "panel" }); p.qm.qmSession = null; assert.equal(look(p.qm), null);
  const spot = pair({ qmEtaDisplay: "panel" }, { ep: { meet: { ...MEET, inPlace: true } } }); assert.equal(look(spot.qm), null, "he goes to the bot");
});
test("he is in the middle of a long step: the newest heartbeat counts although it still waits in the queue", async () => {
  const p = pair({ qmEtaDisplay: "panel" }); await walk(p, 30, north(3)); for (let s = 1; s <= 30; s++) { clock += 1000; north(3)(p.peer); if (s % 10 === 0) beat(p.peer); }
  const view = look(p.qm); assert.equal(view.state, "travelling"); assert.ok(Math.abs(secs(view) - (20 - 6) / 3) <= 1, view.eta); assert.equal(p.qm.mesh.inboundQueue.length, 1, "it is only read");
});
test("on his own way there, or at work while he waits: the same display", async () => {
  const p = pair({ qmEtaDisplay: "panel" }); await walk(p, 30, north(3)); const still = look(p.qm); p.qm.at = new Tile(2655, 3283); assert.deepEqual(look(p.qm), still, "the meeting place counts, not where he is");
  p.qm.qmSession.standbyJob = { label: "x" }; p.qm.mode = "train"; assert.deepEqual(look(p.qm), still);
});

test("the same packets and the same delivery with every choice, and with an estimate or a display that fails", async () => {
  const play = async (set, spoil = () => {}) => {
    clock = 1.8e12; const p = pair(set); spoil(p);
    await walk(p, 70, north(3), { each: () => { frame(p.qm); } });
    who = p.qm; await p.qm.runQuartermasterStandbyTick(p.qm.qmSession, clock); who = null;
    as(p.peer, () => p.peer.sendMeshPacket("QM_READY", { to: "Boss-1", txId: "t1", items: [[590, 1, "Tinderbox"]], freeSlots: 20 })); await drain(p.qm);
    const bare = (b) => b.sent.map((k) => [k.type, k.seq, k.at, k.peer && { ...k.peer, qmEta: undefined }]);
    return { result: { qm: bare(p.qm), peer: bare(p.peer), tx: p.qm.meshTransfer, status: p.qm.status }, p };
  };
  const { result: base } = await play({}, ({ peer }) => { peer.qmEtaForPresence = undefined; }); assert.equal(base.peer.length, 15); assert.equal(base.tx.phase, "prep_bank");
  for (const qmEtaDisplay of ["off", "log", "panel"]) assert.deepEqual((await play({ qmEtaDisplay })).result, base, qmEtaDisplay);
  const broken = await play({ qmEtaDisplay: "panel" }, ({ peer }) => { Object.defineProperty(peer, "fareRun", { get() { throw new Error("estimate"); } }); });
  assert.deepEqual(broken.result, base); assert.ok(broken.p.peer.errors.length > 0);
  const blind = await play({}, ({ qm }) => { const { str } = qm.settings; qm.settings.str = (key, d) => { if (key === "qmEtaDisplay") throw new Error("view"); return str(key, d); }; });
  assert.deepEqual(blind.result, base); assert.equal(blind.p.qm.errors.length, 3, "once in half a minute");
});
test("a panel that can't be drawn leaves the log and its buttons alone and is not tried with every frame", async () => {
  const p = pair({ qmEtaDisplay: "panel" }); await walk(p, 30, north(3)); let published; p.qm.logControls = { ready: true, publish: (a, b) => { published = b; } };
  const c = paper(), fill = c.fillText.bind(c); c.fillText = (s, x, y) => { if (s === "QUARTERMASTER") throw new Error("no paint"); fill(s, x, y); };
  for (let i = 0; i < 20; i++) as(p.qm, () => p.qm.onPaint(c));
  assert.deepEqual(p.qm.errors, ["qmEta:display: no paint"]); assert.ok(published.some((b) => b.id === "skip")); assert.equal(c.depth, 0);
  clock += 31000; assert.ok(texts(frame(p.qm)).includes("QUARTERMASTER"));
});

const VIEW = { peerName: "Peerfighter", place: "Seers' Village bank", state: "travelling", label: "Travelling", eta: "ETA ~01:24", timeout: "03:44" };
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
test("the panel: inside the game view, off the log in all its forms, hidden when nothing is free", () => {
  const view = { heading: "MaxPlanner", statusLine: "x".repeat(90), bankName: "b", tradeHubLabel: "off", xp: ["a", "b"], summary: ["1", "2", "3"], next: ["a", "b"], progress: ["a", "b"], hubLine: "h", meshHudLine: "m" };
  const top = paintFullOverlay(paper(), view);
  for (const taken of [[], [{ x: 0, y: 296, w: 516, h: 42 }], [{ x: 0, y: 338, w: 516, h: 165 }], [top]]) {
    const c = paper(), box = paintEtaPanel(c, VIEW, taken); assert.ok(box.x >= 4 && box.y >= 4 && box.x + box.w <= 516 && box.y + box.h <= 338); assert.ok(taken.every((t) => !overlaps(t, box)), JSON.stringify([taken, box])); assert.equal(c.depth, 0);
  }
  assert.equal(placeEtaPanel([{ x: 0, y: 20, w: 516, h: 318 }]), null); const c = paper(); assert.equal(paintEtaPanel(c, VIEW, [{ x: 0, y: 20, w: 516, h: 318 }]), null); assert.equal(c.t.length, 0);
});
test("minimized log and dialogues: the panel stays, and takes no clicks", async () => {
  const p = pair({ qmEtaDisplay: "panel" }); await walk(p, 30, north(3)); let areas; p.qm.logControls = { ready: true, publish: (a) => { areas = a; } };
  p.qm.logMinimized = true; assert.ok(texts(frame(p.qm)).includes("QUARTERMASTER")); assert.deepEqual(areas, [{ x: 0, y: 296, w: 516, h: 42 }]);
  p.qm.logMinimized = false; talking = true; assert.ok(texts(frame(p.qm)).includes("QUARTERMASTER")); assert.deepEqual(areas, []);
});
test("an open bank window: no panel over it, back with the newest time afterwards; the log line stays", async () => {
  const p = pair({ qmEtaDisplay: "panel" }); await walk(p, 30, north(3)); bankOpen = true;
  assert.ok(!texts(frame(p.qm)).includes("QUARTERMASTER")); assert.ok(p.qm.qmEtaSeen.best); assert.deepEqual(p.qm.errors, []);
  bankOpen = false; await walk(p, 5, north(3)); assert.ok(texts(frame(p.qm)).includes("QUARTERMASTER")); assert.ok(look(p.qm).eta.includes("~"));
  const q = pair({ qmEtaDisplay: "log" }); await walk(q, 30, north(3)); bankOpen = true; assert.ok(texts(frame(q.qm)).some((s) => s.startsWith("QM ·")));
});
test("long names and long times stay inside", () => {
  const long = { ...VIEW, peerName: "WWWWWWWWWWWWWWWW", place: "Tree Gnome Stronghold bank", label: "Awaiting update", eta: "ETA ~1:00:00", timeout: "15:00" }, c = paper();
  const at = []; const draw = c.fillText; c.fillText = function (s, x, y) { at.push([x, x + this.measureText(s).width, y]); draw(s, x, y); };
  const box = paintEtaPanel(c, long); for (const [l, r] of at) assert.ok(l >= box.x && r <= box.x + box.w);
  for (const y of new Set(at.map((a) => a[2]))) { const row = at.filter((a) => a[2] === y).sort((a, b) => a[0] - b[0]); for (let i = 1; i < row.length; i++) assert.ok(row[i][0] >= row[i - 1][1]); }
  for (const v of [VIEW, long]) assert.ok(etaLogLine(v).length <= 72, etaLogLine(v)); assert.match(etaLogLine(long), /\| Timeout 15:00$/);
  assert.equal(etaLogLine(VIEW), "QM · Peerfighter → Seers' Village bank | ETA ~01:24 | Timeout 03:44");
  assert.deepEqual([0, -5, 84000, 3599000, 3600000, NaN].map(etaClock), ["00:00", "00:00", "01:24", "59:59", "1:00:00", "00:00"]);
});

test("live tile distance decreases as peer approaches, stays optional for older peers, and fits both displays", async () => {
  const p = pair({ qmEtaDisplay: "panel" });
  await walk(p, 10, north(3));
  const first = look(p.qm);
  assert.ok(Number.isInteger(first.tiles) && first.tiles > 0, `expected positive tiles, got ${first.tiles}`);
  assert.equal(first.distance, `${first.tiles} ${first.tiles === 1 ? "tile" : "tiles"}`);
  await walk(p, 20, north(3));
  const closer = look(p.qm);
  assert.ok(closer.tiles < first.tiles, `expected tiles to shrink: ${first.tiles} -> ${closer.tiles}`);

  // Older peer without tiles field stays valid (null tiles, no distance tag)
  const peer = structuredClone(p.qm.mesh.peers.get("Peerfighter-1"));
  delete peer.qmEta.tiles;
  const legacy = readEta(peer, p.qm.qmSession.enRoutePeer, peer.world, clock);
  assert.equal(legacy.tiles, null);
  assert.equal(etaView(p.qm.qmSession.enRoutePeer, legacy, clock, false, clock).distance, "");

  // Invalid tiles are rejected
  assert.equal(readEta({ ...peer, qmEta: { ...peer.qmEta, tiles: -3 } }, p.qm.qmSession.enRoutePeer, peer.world, clock), null);
  assert.equal(readEta({ ...peer, qmEta: { ...peer.qmEta, tiles: 1.5 } }, p.qm.qmSession.enRoutePeer, peer.world, clock), null);

  // Panel renders distance on title row with no overlap, and log line stays <= 72 chars
  const c = paper();
  const at = [];
  const draw = c.fillText;
  c.fillText = function (s, x, y) { at.push([x, x + this.measureText(s).width, y]); draw(s, x, y); };
  const box = paintEtaPanel(c, closer);
  assert.ok(texts(c).includes(closer.distance));
  for (const [l, r] of at) assert.ok(l >= box.x && r <= box.x + box.w);
  for (const y of new Set(at.map((a) => a[2]))) {
    const row = at.filter((a) => a[2] === y).sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < row.length; i++) assert.ok(row[i][0] >= row[i - 1][1]);
  }
  const line = etaLogLine({ ...VIEW, tiles: 142, distance: "142 tiles", place: "Tree Gnome Stronghold bank" });
  assert.ok(line.length <= 72 && line.includes("142t · "), line);
});
