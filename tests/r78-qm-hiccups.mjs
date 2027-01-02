// A canceled trade is recognised as one, also when the items come back late, and both bots come to the same result.
import test from "node:test";
import assert from "node:assert/strict";
let tick, packAt, open, fight = false, box = false, clock = 1e12, declined; Date.now = () => clock;
globalThis.__rs2b0t = {
  apiVersion: 1, Tile: class { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } },
  Execution: { delayTicks: async (n) => { tick += n; clock += n * 600; } }, Inventory: { items: () => packAt(tick), free: () => 20 },
  Trade: { active: () => open, decline: async () => { declined++; open = false; }, myOffer: () => [], theirOffer: () => [], onOfferScreen: () => open, onConfirmScreen: () => false },
  Game: { inCombat: () => fight }, ChatDialog: { canContinue: () => box, continue: async () => { box = false; } }, Bank: { isOpen: () => false }, Shop: { isOpen: () => false }
};
const { meshTransferMethods } = await import("../src/mesh/meshTransfer.js");
const { tradeLedgerMethods } = await import("../src/mesh/tradeLedger.js");
const { meshQuartermasterMethods } = await import("../src/mesh/quartermaster/meshQuartermaster.js");
const pack = (n) => (n ? [{ id: 960, count: n }] : []);
const make = (role, timeline, verdict) => {
  tick = 0; open = false; declined = 0; packAt = timeline;
  const row = { id: 960, itemIds: [960, 961], name: "Plank", preHeld: role === "donor" ? 5 : 0, qty: 5, actualQty: 5 };
  const tx = { txId: "t", role, peerId: "p", peerName: "Other", isQmBundle: true, tradeSeen: true, confirmed: true, windowSeen: true, bundle: [row], agreement: [{ ...row }] };
  const b = { ...meshTransferMethods, meshTransfer: tx, mesh: { transfersCompleted: 0 }, seen: [], sent: [], log() {}, recordError(w, e) { throw e; }, sendMeshPacket: (type) => b.sent.push(type),
    creditMeshTransfer: async () => { b.seen.push("credited"); }, closeLedger: (_, s) => b.seen.push(s), markLedgerUncertain: () => b.seen.push("uncertain"),
    ...(verdict ? { ledger: { open: [{ txId: "t" }] }, ledgerOfPeer: () => verdict(tick) } : {}) };
  return { b, tx };
};
test("canceled, items back after one to eight seconds: canceled, and tried again at the same meeting", async () => {
  for (const back of [0, 2, 4, 9, 13]) {
    const { b, tx } = make("donor", (t) => pack(t < back ? 0 : 5), () => (tick >= 12 ? "canceled" : "unknown")); await b.finishMeshTransfer(tx);
    assert.deepEqual(b.seen, ["canceled"], `back after ${back}`); assert.equal(b.meshTransfer, tx); assert.equal(tx.phase, "rendezvous"); assert.ok(b.sent.includes("TX_READY")); assert.ok(tick <= 22);
  }
});
test("delivered: the giver doesn't wait longer than before when the other one has written it down", async () => {
  const { b, tx } = make("donor", () => pack(0), (t) => (t > 5 ? "traded" : "unknown")); await b.finishMeshTransfer(tx); assert.deepEqual(b.seen, ["credited"]); assert.equal(tick, 12);
});
test("the other one is slow or gone: after a longer look his own count decides", async () => {
  const { b, tx } = make("donor", () => pack(0), () => "unknown"); await b.finishMeshTransfer(tx); assert.deepEqual(b.seen, ["credited"]); assert.equal(tick, 22);
});
test("the two bots disagree: nothing is booked and nothing is sent again", async () => {
  for (const [role, held, verdict] of [["donor", 0, "canceled"], ["donor", 5, "traded"], ["receiver", 0, "traded"]]) {
    const { b, tx } = make(role, () => pack(held), () => verdict); b.abortMeshTransfer = async (r) => { b.seen.push(r); }; await b.finishMeshTransfer(tx);
    assert.deepEqual(b.seen, ["uncertain", "inventory_mismatch_after_confirm"], `${role} ${verdict}`); assert.equal(b.forceBankAudit, true);
  }
});
test("no new trade before the offered things are back in the pack, and not for ever", async () => {
  const { b, tx } = make("donor", (t) => pack(t < 3 ? 0 : 5)); Object.assign(tx, { tradeRetries: 1, windowSeen: false });
  assert.equal(await b.isOfferStillOut(tx, clock), true); tick = 3; assert.equal(await b.isOfferStillOut(tx, clock), false);
  tick = 0; b.abortMeshTransfer = async (r) => { b.seen.push(r); }; await b.isOfferStillOut(tx, clock); await b.isOfferStillOut(tx, clock + 16000); assert.deepEqual(b.seen, ["items_not_back"]);
  for (const o of [{ role: "receiver" }, { tradeRetries: 0 }, { windowSeen: true }]) assert.equal(await b.isOfferStillOut({ ...tx, role: "donor", ...o }, clock), false);
});
test("five wrong looks in a row count; another kind of fault starts again", async () => {
  const { b, tx } = make("donor", () => pack(5)), look = (w) => b.isStillWrong(tx, w);
  for (let i = 0; i < 4; i++) assert.equal(await look("a"), false); assert.equal(await look("b"), false);
  for (let i = 0; i < 3; i++) assert.equal(await look("b"), false); assert.equal(await look("b"), true); assert.equal(await look("b"), false);
});
test("an earlier canceled try of the same delivery is no proof about the next one", () => {
  const store = new Map(); globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem() {} };
  const b = { ...tradeLedgerMethods, getMyName: () => "Alice", log() {}, mesh: { world: 1 }, cachedBankOnly: new Map() }, tx = { txId: "t", role: "receiver", peerName: "Boss", agreement: [{ id: 960, actualQty: 5, preHeld: 0 }] };
  b.openLedger(tx); b.closeLedger("t", "canceled"); assert.equal(b.ledger.done.length, 1); assert.equal(b.openLedger(tx), true); assert.equal(b.ledger.done.length, 0); assert.equal(b.ledger.open.length, 1);
});
test("after the first hiccup he comes again in 15 seconds, then with the usual pauses", () => {
  const b = { ...meshQuartermasterMethods, mesh: {} }, pause = () => b.mesh.qmPeerPause.get("alice").until - clock;
  b.noteQmPeerResult("Alice", "hiccup", clock); assert.equal(pause(), 15000); b.noteQmPeerResult("Alice", "hiccup", clock); assert.equal(pause(), 300000);
  b.noteQmPeerResult("Alice", "ok", clock); b.noteQmPeerResult("Alice", "failed", clock); assert.equal(pause(), 120000);
});
test("only the giver asks for the trade; the other one answers each question once, and not too late", () => {
  const { b } = make("donor", () => pack(5)), g = { role: "donor", arrivedAt: clock }, r = { role: "receiver", arrivedAt: clock, askedAt: clock };
  assert.equal(b.mayRequestTrade(g, clock), true); g.lastRequestAt = clock; assert.equal(b.mayRequestTrade(g, clock + 9900), false); assert.equal(b.mayRequestTrade(g, clock + 10000), true);
  assert.equal(b.mayRequestTrade(r, clock + 1200), true); r.lastRequestAt = clock + 1200; assert.equal(b.mayRequestTrade(r, clock + 1800), false); assert.equal(b.mayRequestTrade(r, clock + 9000), false);
  assert.equal(b.mayRequestTrade({ role: "receiver", arrivedAt: clock, askedAt: clock }, clock + 4500), false);
});
test("an answer that led to nothing: the next question may open the window by itself, so the other one looks first", () => {
  const { b } = make("receiver", () => pack(0)), r = { role: "receiver", arrivedAt: clock, askedAt: clock };
  assert.equal(b.mayRequestTrade(r, clock + 600), true); r.lastRequestAt = clock + 600; r.askedAt = clock + 10000;
  assert.equal(b.mayRequestTrade(r, clock + 10600), false); assert.equal(b.mayRequestTrade(r, clock + 14000), true); assert.equal(b.mayRequestTrade(r, clock + 14600), false);
});
test("nothing heard of the giver: the other one asks as well, but not at once", () => {
  const { b } = make("receiver", () => pack(0)), r = { role: "receiver", arrivedAt: clock };
  assert.equal(b.mayRequestTrade(r, clock + 20000), false); assert.equal(b.mayRequestTrade(r, clock + 21000), true);
  assert.equal(b.mayRequestTrade({ ...r, windowClosedAt: clock + 9000 }, clock + 21000), false);
});
test("a window closed by a hit does not count as a failed try; the first one does, so the items are waited for", async () => {
  const { b, tx } = make("donor", () => pack(5)); fight = true; for (let i = 0; i < 9; i++) await b.retryMeshTrade(tx, "trade_closed");
  assert.equal(tx.tradeRetries, 1); fight = false; await b.retryMeshTrade(tx, "trade_closed"); assert.equal(tx.tradeRetries, 2);
});
test("a message box is closed before the trade, never in it", async () => {
  const { b } = make("receiver", () => pack(0)); box = true; open = true; assert.equal(await b.closeMessageBox(), false); assert.equal(box, true);
  open = false; assert.equal(await b.closeMessageBox(), true); assert.equal(box, false); assert.equal(await b.closeMessageBox(), false);
});
