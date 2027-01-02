// Regression tests for QM <-> peer ping, directive, collect, queue dedup, ledger & settle reliability.
import assert from "node:assert/strict";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
let inv = [];
let delayTickCount = 0;
let onDelayTick = null;
let acceptImpl = async () => true;
const storage = new Map();

globalThis.localStorage = {
  getItem: (k) => storage.has(k) ? storage.get(k) : null,
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: (k) => storage.delete(k),
  key: (i) => [...storage.keys()][i] ?? null,
  get length() { return storage.size; }
};

globalThis.__rs2b0t = {
  apiVersion: 1,
  Tile,
  NAV_WITH_TELES: {},
  ENT_NPC_IDS: new Set(),
  isEntNpcId: () => false,
  depositAllExcept: async () => true,
  withdrawOp: async () => null,
  Bank: { isOpen: () => false, close: async () => {}, waitReady: async () => true, items: () => [] },
  Banking: { open: async () => false },
  ChatDialog: { isOpen: () => false, canContinue: () => false, options: () => [] },
  Equipment: { items: () => [], contains: () => false },
  Execution: {
    delayTicks: async (n = 1) => {
      for (let i = 0; i < n; i++) {
        delayTickCount++;
        if (onDelayTick)
          onDelayTick(delayTickCount);
      }
    },
    delayUntil: async (fn) => !!fn()
  },
  Game: { tile: () => new Tile(2725, 3492, 0), inCombat: () => false, ingame: () => true },
  Inventory: {
    items: () => inv,
    countById: (id) => inv.filter((i) => i.id === id).reduce((s, i) => s + (i.count ?? 1), 0),
    free: () => Math.max(0, 28 - inv.length)
  },
  Locs: { query: () => ({}) },
  Npcs: { query: () => ({}) },
  Players: { query: () => ({ where: () => ({ nearest: () => null }) }) },
  Prayer: { available: () => false, active: () => false, set: async () => {} },
  Quests: { points: () => 0 },
  Reachability: { canReach: () => true, walkable: () => true, probeable: () => true },
  Shop: { isOpen: () => false, close: async () => {} },
  Skills: { xp: () => 0, level: () => 1, effective: () => 1, hpFraction: () => 1 },
  Special: {},
  Trade: {
    active: () => false,
    onOfferScreen: () => false,
    onConfirmScreen: () => true,
    accept: () => acceptImpl(),
    decline: async () => true
  },
  Traversal: { walkResilient: async () => true, walkTo: async () => true },
  events: { on: () => () => {} },
  reader: {}
};

const { meshMethods } = await import("../src/mesh/mesh.js");
const { qmProductionMethods } = await import("../src/mesh/quartermaster/qmProduction.js");
const { tradeLedgerMethods } = await import("../src/mesh/tradeLedger.js");
const { meshTransferMethods } = await import("../src/mesh/meshTransfer.js");
const { meshQuartermasterMethods } = await import("../src/mesh/quartermaster/meshQuartermaster.js");

test("absorbQmDirective preserves rev and seq for ledger parity and dedup", () => {
  storage.clear();
  const queued = [];
  const bot = {
    ...meshMethods,
    mesh: { peerId: "peer1", world: 301, recentPacketIds: new Set(), inboundQueue: [] },
    meshTransfer: null,
    isMeshEnabled: () => true,
    getMeshWorld: () => 301,
    isActiveQuartermasterLeader: () => false,
    readQmDirective: () => ({
      type: "QM_PING", to: "peer1", from: "qm1", name: "Boss", world: 301, seq: 42, rev: 7,
      txId: "tx-rev", items: [[960, 5, "Plank"]], bankName: "Seers' Village bank", bankTile: { x: 2725, z: 3492, level: 0 },
      expiresAt: Date.now() + 60000
    }),
    enqueueMeshPacket: (pkt) => queued.push(pkt)
  };
  bot.absorbQmDirective({
    type: "QM_PING", to: "peer1", from: "qm1", name: "Boss", world: 301, seq: 42, rev: 7,
    txId: "tx-rev", items: [[960, 5, "Plank"]], bankName: "Seers' Village bank", bankTile: { x: 2725, z: 3492, level: 0 },
    expiresAt: Date.now() + 60000
  });
  assert.equal(queued.length, 1);
  assert.equal(queued[0].rev, 7);
  assert.equal(queued[0].seq, 42);
});

test("enqueueMeshPacket deduplicates already-queued packets and sets qmReadyUrgent on TX_READY", () => {
  const bot = {
    ...meshMethods,
    mesh: { peerId: "qm1", world: 301, recentPacketIds: new Set(), inboundQueue: [], qmReadyUrgent: false },
    qmSession: { phase: "standby" },
    isMeshEnabled: () => true,
    getMeshWorld: () => 301,
    isActiveQuartermasterLeader: () => true
  };
  const pkt = { type: "TX_READY", from: "peer1", to: "qm1", world: 301, seq: 9, txId: "tx-1", expiresAt: Date.now() + 30000 };
  bot.enqueueMeshPacket(pkt);
  bot.enqueueMeshPacket(pkt);
  bot.enqueueMeshPacket(pkt);
  assert.equal(bot.mesh.inboundQueue.length, 1);
  assert.equal(bot.mesh.qmReadyUrgent, true);
});

test("startQmCollect promotes pingPending when TX_READY overtakes QM_ACCEPT, keeps rev, and rejects empty bundle", () => {
  const bot = {
    ...qmProductionMethods,
    qmSession: {
      pingPending: {
        txId: "tx-col", rev: 4, collect: true, peerId: "peer1", peerName: "Alice", side: "west",
        items: [[960, 10, "Plank"]], meet: { name: "Seers' Village bank", tile: new Tile(2725, 3492, 0) }
      },
      enRoutePeer: null,
      standbyJob: { label: "cook" }
    },
    clearQmDirective() {}
  };
  // Unrequested item -> rejected without clearing pingPending
  assert.equal(bot.startQmCollect({ txId: "tx-col", from: "peer1", items: [[999, 5, "Junk"]] }, true), false);
  assert.ok(bot.qmSession.pingPending);

  // Valid item -> promotes pingPending and keeps rev=4
  assert.equal(bot.startQmCollect({ txId: "tx-col", from: "peer1", items: [[960, 15, "Plank"]] }, true), true);
  assert.equal(bot.meshTransfer.rev, 4);
  assert.equal(bot.meshTransfer.qty, 10); // clamped to asked qty
  assert.equal(bot.qmSession.enRoutePeer, null);
});

test("openLedger uses getMeshWorld() and ledgerOfPeer enforces strict world equality", () => {
  storage.clear();
  const key = "maxplanner:ledger:alice";
  const peerRec = (world) => ({
    v: 1, open: [],
    done: [{ txId: "tx-w", peer: "boss", role: "receiver", collect: false, world, rev: 3, state: "traded", at: Date.now(), items: [[960, 5]], before: [[960, 0]] }]
  });
  const boss = {
    ...tradeLedgerMethods,
    getMyName: () => "Boss",
    getMeshWorld: () => 301,
    cachedBankOnly: new Map([[960, 5]]),
    mesh: { world: 0, peers: new Map() }
  };
  assert.equal(boss.openLedger({ txId: "tx-w", role: "donor", peerName: "Alice", rev: 3, agreement: [{ id: 960, actualQty: 5, preHeld: 0 }] }), true);
  assert.equal(boss.ledger.open[0].world, 301);

  const baseRec = { txId: "tx-w", peer: "alice", role: "donor", collect: false, world: 301, rev: 3, items: [[960, 5]] };
  storage.set(key, JSON.stringify(peerRec(301)));
  assert.equal(boss.ledgerOfPeer(baseRec), "traded");

  storage.set(key, JSON.stringify(peerRec(0)));
  assert.equal(boss.ledgerOfPeer(baseRec), "conflict");

  storage.set(key, JSON.stringify(peerRec(302)));
  assert.equal(boss.ledgerOfPeer(baseRec), "conflict");
});

test("finishMeshTransfer grants grace ticks when donor exact delta lands on tick 12", async () => {
  delayTickCount = 0;
  inv = [{ id: 960, count: 5 }]; // offered items still present until tick 12
  let closed = null;
  let uncertain = false;
  const tx = {
    txId: "tx-late", role: "donor", peerId: "peer1", peerName: "Alice", isQmBundle: true,
    tradeSeen: true, confirmed: true,
    agreement: [{ id: 960, actualQty: 5, preHeld: 5, itemIds: [960], name: "Plank" }],
    bundle: [{ id: 960, actualQty: 5, preHeld: 5, itemIds: [960], name: "Plank" }],
    arrivedAt: Date.now(), startedAt: Date.now()
  };
  onDelayTick = (t) => {
    if (t === 12)
      inv = []; // exact removal lands on final tick 12!
  };
  const bot = {
    ...meshTransferMethods,
    meshTransfer: tx,
    qmSession: null,
    mesh: { world: 301, peerId: "qm1" },
    bankStock: new Map(),
    cachedBankOnly: new Map(),
    fleetStock: new Map(),
    log() {},
    logQm1x1() {},
    saveState() {},
    sendMeshPacket() {},
    applyLedger() {},
    closeLedger: (_id, st) => { closed = st; },
    markLedgerUncertain: () => { uncertain = true; },
    creditMeshTransfer() {}
  };
  await bot.finishMeshTransfer(tx);
  assert.equal(uncertain, false);
  assert.equal(tx.settled, true);
  assert.equal(closed, null); // closed by closeAppliedLedger after saveState
  onDelayTick = null;
});

test("safeMeshTradeAccept does not latch acceptSucceededFor when Trade.accept throws", async () => {
  acceptImpl = async () => { throw new Error("client busy"); };
  const tx = { txId: "tx-err", role: "donor", peerName: "Alice" };
  const bot = {
    ...meshTransferMethods,
    log() {},
    logQm1x1() {},
    recordError() {}
  };
  await bot.safeMeshTradeAccept(tx, "confirm", "sig1");
  assert.notEqual(tx.acceptSucceededFor, "confirm:sig1");
  assert.equal(tx.acceptSucceededFor, "");
  acceptImpl = async () => true;
});

test("handleQmPing declines busy instead of false already_owned when questMap is empty", async () => {
  const sent = [];
  const bot = {
    ...meshQuartermasterMethods,
    mesh: { peerId: "peer1", world: 301, lastDeclinedTxId: null, peers: new Map([["qm1", { peerId: "qm1", name: "Boss" }]]) },
    hasAuditedBankOnce: true,
    questMap: new Map(),
    activeJob: null,
    mode: "idle",
    isMeshEnabled: () => true,
    getMeshWorld: () => 301,
    isActiveQuartermasterLeader: () => false,
    isAuthorizedQuartermasterSender: () => true,
    refreshMeshPeer: (id) => bot.mesh.peers.get(id),
    canAcceptQmPreempt: () => true,
    readQuestLog: async () => new Map(),
    verifyNeededGearAgainstLiveBank: () => [],
    sendMeshPacket: (type, payload) => sent.push({ type, ...payload }),
    log() {},
    recordError() {}
  };
  await bot.handleQmPing({
    from: "qm1", to: "peer1", world: 301, txId: "tx-q0", items: [[1511, 5, "Logs"]],
    bankName: "Seers' Village bank", bankTile: { x: 2725, z: 3492, level: 0 }, expiresAt: Date.now() + 30000
  }, true, Date.now());
  assert.equal(sent.length, 1);
  assert.equal(sent[0].type, "QM_DECLINE");
  assert.equal(sent[0].reason, "busy");
});
