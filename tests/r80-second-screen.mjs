// The second trade screen is only accepted. Whether the things changed hands says the server.
import test from "node:test";
import assert from "node:assert/strict";
let clock = 1e12, screen, held, heard, declined, accepted; Date.now = () => clock;
const junk = () => { throw new Error("the second screen was read"); };
globalThis.__rs2b0t = {
  apiVersion: 1, Tile: class {}, Skills: { hpFraction: () => 1 }, Execution: { delayTicks: async (n) => { clock += n * 600; }, delayUntil: async (f) => f() }, Inventory: { items: () => (held ? [{ id: 960, count: held }] : []), free: () => 20 },
  reader: { tradeConfirmReady: junk, tradeConfirmOffers: junk }, Game: { inCombat: () => false, tile: () => null }, ChatDialog: { canContinue: () => false }, Bank: { isOpen: () => false }, Shop: { isOpen: () => false },
  Trade: { active: () => !!screen, onOfferScreen: () => screen === "offer", onConfirmScreen: () => screen === "confirm", myOffer: junk, theirOffer: junk, partner: junk, accept: async () => { accepted++; return false; }, decline: async () => { declined++; screen = null; } },
  events: { on: (_, cb) => { heard.add(cb); return () => heard.delete(cb); } }
};
const { meshTransferMethods } = await import("../src/mesh/meshTransfer.js");
const { qmTraceExport } = await import("../src/mesh/quartermaster/qmTrace.js");
const say = (text, username = null) => { for (const cb of [...heard]) cb({ type: 0, username, text }); };
const make = (role, o = {}) => {
  screen = "confirm"; held = role === "donor" ? 0 : 5; heard = new Set(); declined = accepted = 0;
  const row = { id: 960, itemIds: [960, 961], name: "Plank", preHeld: role === "donor" ? 5 : 0, qty: 5, actualQty: 5 };
  const tx = { txId: "t", role, peerId: "p", peerName: "Other", isQmBundle: true, tradeSeen: true, windowSeen: true, phase: "trade", bundle: [row], acceptedAgreement: [{ ...row }], startedAt: clock, arrivedAt: clock };
  const b = { ...meshTransferMethods, meshTransfer: tx, mesh: { peers: new Map() }, seen: [], log() {}, sendMeshPacket() {}, logQm1x1() {}, recordError(_, e) { throw e; }, openLedger: () => true, closeLedger: (_, s) => b.seen.push(s), markLedgerUncertain: () => b.seen.push("uncertain"),
    creditMeshTransfer: async () => { b.seen.push("credited"); }, ...o };
  return { b, tx };
};
test("accepted without reading it, again and again, and never declined", async () => {
  for (const role of ["donor", "receiver"]) {
    const { b, tx } = make(role); for (let i = 0; i < 40; i++) await b.handleMeshBundleTrade(tx);
    assert.ok(accepted > 5); assert.equal(declined, 0); assert.equal(tx.confirmed, true); assert.equal(heard.size, 1);
  }
});
test("a list that is missing or a record that can't be saved stops nothing", async () => {
  for (const o of [{ openLedger: () => false }, {}]) { const { b, tx } = make("donor", o); if (!o.openLedger) tx.acceptedAgreement = null; await b.handleMeshBundleTrade(tx); assert.equal(accepted, 1); assert.equal(declined, 0); assert.equal(tx.agreement[0].actualQty, 5); }
});
test("only a bot that has frozen for five minutes ends it", async () => {
  const { b, tx } = make("donor"), T = globalThis.__rs2b0t.Trade; await b.handleMeshBundleTrade(tx); clock += 290000; await b.handleMeshBundleTrade(tx); assert.equal(declined, 0); clock += 20000; T.myOffer = T.theirOffer = () => []; await b.handleMeshBundleTrade(tx); T.myOffer = T.theirOffer = junk; assert.equal(declined, 1);
});
test("the other bot's sign of life missing does not close an open window", async () => {
  const { b, tx } = make("donor", { isMeshEnabled: () => true }); tx.bankTile = { x: 1, z: 1 }; tx.peerMissingSince = clock - 200000;
  await b.runMeshTransferJob(); assert.equal(b.meshTransfer, tx); assert.equal(declined, 0); assert.equal(accepted, 1);
});
test("\"Accepted trade.\" settles it, also when the pack looks different", async () => {
  const { b, tx } = make("donor"); await b.handleMeshBundleTrade(tx); say("Accepted trade."); held = 2; screen = null; await b.finishMeshTransfer(tx); assert.deepEqual(b.seen, ["credited"]); assert.equal(heard.size, 0);
});
test("\"Other player declined trade.\": traded again at once, things kept", async () => {
  const { b, tx } = make("donor"); await b.handleMeshBundleTrade(tx); say("Other player declined trade."); held = 5; screen = null; await b.finishMeshTransfer(tx);
  assert.deepEqual(b.seen, ["canceled"]); assert.equal(b.meshTransfer, tx); assert.equal(tx.phase, "rendezvous"); assert.equal(tx.result, null); assert.equal(heard.size, 0);
});
test("a player who writes it proves nothing", async () => { const { b, tx } = make("donor"); await b.handleMeshBundleTrade(tx); say("Accepted trade.", "Liar"); assert.ok(!tx.result); });
test("window gone for a moment: he goes on accepting", async () => {
  const { b, tx } = make("donor"); await b.handleMeshBundleTrade(tx); tx.phase = "finish"; screen = null; const wait = globalThis.__rs2b0t.Execution.delayTicks; globalThis.__rs2b0t.Execution.delayTicks = async (n) => { clock += n * 600; screen = "confirm"; };
  await b.finishMeshTransfer(tx); globalThis.__rs2b0t.Execution.delayTicks = wait; assert.equal(tx.phase, "trade"); assert.equal(tx.settling, false); assert.deepEqual(b.seen, []); assert.equal(declined, 0);
});
test("he trades again for ten minutes, however many tries that takes", async () => {
  const { b, tx } = make("donor"); b.abortMeshTransfer = async (r) => b.seen.push(r); for (let i = 0; i < 50; i++) { await b.retryMeshTrade(tx, "x"); clock += 10000; } assert.deepEqual(b.seen, []); clock += 120000; await b.retryMeshTrade(tx, "x"); assert.deepEqual(b.seen, ["x"]);
});
test("the report says what the server said about each try", async () => {
  for (const [text, said, reason] of [["Accepted trade.", "accepted", "server_message"], ["Other player declined trade.", "declined", "declined_on_confirm"]]) {
    const { b, tx } = make("donor"); await b.handleMeshBundleTrade(tx); say("Welcome."); say(text); held = said === "declined" ? 5 : 0; screen = null; await b.finishMeshTransfer(tx);
    const { history, attempts, errors } = qmTraceExport(b), lines = history.filter((h) => h.event === "server"); assert.equal(errors, 0);
    assert.deepEqual(lines.map((h) => [h.result, h.tx, h.direction]), [[said, "t", "donor"]]); assert.equal(attempts.at(-1).server, said); assert.equal(attempts.at(-1).reason, reason);
  }
});
