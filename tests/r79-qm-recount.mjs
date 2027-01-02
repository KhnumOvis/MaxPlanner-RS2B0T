// After a trade both bots bank, count, share the list and say so; he waits for that word before the next delivery, but not for ever.
import test from "node:test";
import assert from "node:assert/strict";
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
let clock = 1e12, fight, open, here, done, pack; Date.now = () => clock;
const no = () => false;
globalThis.__rs2b0t = {
  apiVersion: 1, Tile, depositAllExcept: () => () => true, reader: {}, events: { on: () => no }, Execution: { delayTicks: async (n) => { clock += n * 600; }, delayUntil: async (f, ms) => { for (const end = clock + ms; clock < end && !f(); clock += 600); return f(); } },
  Game: { inCombat: () => fight, tile: () => here, ingame: () => true }, Skills: { hpFraction: () => 1 }, Trade: { active: no, decline: async () => {} }, Shop: { isOpen: no }, ChatDialog: { canContinue: no }, Equipment: { items: () => [] },
  Inventory: { items: () => pack, free: () => 28 }, Bank: { isOpen: () => open, items: () => [], close: async () => { open = false; done.push("close"); }, setNoteMode: async () => {}, depositAllMatching: async () => { done.push("deposit"); pack = []; return true; } }
};
const { meshTransferMethods } = await import("../src/mesh/meshTransfer.js");
const { meshMethods } = await import("../src/mesh/mesh.js");
const BANK = new Tile(2725, 3491);
const make = (o = {}, b0 = {}) => {
  fight = open = false; here = new Tile(2725, 3492); done = []; pack = [{ id: 960, name: "Plank", count: 1 }];
  const tx = { txId: "t", role: "donor", peerId: "p", peerName: "Alice", isQmBundle: true, bankTile: BANK, bankName: "Seers", bundle: [{ id: 960, itemIds: [960], qty: 1, actualQty: 1 }], ...o };
  const b = { ...meshTransferMethods, meshTransfer: tx, mesh: {}, log() {}, logQm1x1() {}, recordError: (w, e) => done.push("error " + e.message), syncLiveStockFromCache() {}, keepNamesInPack: () => [], openBankReady: async () => (open = true), captureOpenBankSnapshot: () => done.push("count"), closeBankAndSync: async () => {},
    writeMeshBankCache: () => done.push("share"), sendMeshPacket: (type) => done.push(type), noteQmPeerResult() {}, endResupply() {}, ...b0 };
  return { b, tx };
};
const seen = () => done.filter((d) => ["count", "share", "TX_COUNTED"].includes(d) || d.startsWith("error"));
test("at the bank: everything in, counted, shared, and then the word", async () => {
  const { b, tx } = make(); assert.equal(await b.recountAfterTrade(tx), true); assert.deepEqual(seen(), ["count", "share", "TX_COUNTED"]); assert.ok(done.indexOf("count") < done.indexOf("close"));
});
test("on the spot there is no bank: the pack is shared as it is", async () => {
  const { b, tx } = make({ inPlace: true }); assert.equal(await b.recountAfterTrade(tx), false); assert.deepEqual(done, ["share", "TX_COUNTED"]);
});
test("a bank that stays shut or an error holds nobody up, and the word still goes out", async () => {
  for (const openBankReady of [async () => false, async () => { throw new Error("x"); }]) { const { b, tx } = make({}, { openBankReady }); assert.equal(await b.recountAfterTrade(tx), false); assert.deepEqual(seen().slice(-2), ["share", "TX_COUNTED"]); }
});
test("given up after a window was open: counted too; without one, in a fight or away from the bank: not", async () => {
  const gaveUp = async (o, f) => { const { b } = make(o); f?.(); await b.abortMeshTransfer("trade_closed", true); return seen().length; };
  assert.equal(await gaveUp({ tradeRetries: 2 }), 3); assert.equal(await gaveUp({ windowSeen: true, role: "receiver" }), 3); assert.equal(await gaveUp({}), 0);
  assert.equal(await gaveUp({ windowSeen: true }, () => { fight = true; }), 0); assert.equal(await gaveUp({ windowSeen: true }, () => { here = new Tile(2600, 3300); }), 0);
});
test("the other one's word is kept by bot and delivery; he waits twelve seconds at most", async () => {
  const { b, tx } = make({}, { qmSession: {} }); b.awaitPeerCount(tx); assert.deepEqual(b.qmSession.countWait, { peerId: "p", peerName: "Alice", txId: "t", until: clock + 12000 });
  assert.match(String(meshMethods.sendMeshPacket), /TX_COUNTED/); // also over the storage when the channel fails
});
