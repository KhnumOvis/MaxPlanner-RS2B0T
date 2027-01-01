// Phase 6: Teleport circuit breakers, cooldown isolation, tiles-saved telemetry & summary formatting.
import assert from "node:assert/strict";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
let pos = new Tile(3200, 3220, 0);
let clock = 1_000_000;
let inv = [];
let teleMove = null;
Date.now = () => clock;

const no = () => false;
const empty = () => [];
globalThis.__rs2b0t = {
  apiVersion: 1,
  Tile,
  NAV_WITH_TELES: {},
  BANK_LOCATIONS: [],
  reader: {},
  events: { on: () => no },
  Trade: { active: no },
  ChatDialog: { isOpen: no, canContinue: no, options: empty },
  Locs: { query: () => ({ where: () => ({ withinOf: () => ({ nearest: () => null }) }) }) },
  Npcs: {},
  Shop: { isOpen: no, close: async () => {} },
  Quests: { points: () => 100 },
  Game: {
    tile: () => pos,
    inCombat: no,
    ingame: () => true,
    openSideTab: async () => {},
    teleport: async () => { if (teleMove) { pos = teleMove; return true; } return false; }
  },
  Skills: { xp: () => 0, level: () => 70, effective: () => 70, hpFraction: () => 1 },
  Equipment: { items: empty, contains: no },
  Inventory: { items: () => inv, countById: (id) => inv.filter((i) => i.id === id).reduce((s, i) => s + (i.count ?? 1), 0), free: () => 20 },
  Bank: { isOpen: no, items: empty, close: async () => {} },
  Banking: {},
  Reachability: { canReach: () => true },
  Traversal: { walkResilient: async () => true, walkTo: async () => true },
  depositAllExcept: async () => true,
  withdrawOp: async () => true,
  bankUnlocked: () => true,
  nearestBank: () => null,
  nearestUsableBank: () => null,
  isEntNpcId: no,
  ENT_NPC_IDS: new Set(),
  Execution: { delayTicks: async () => {}, delayUntil: async (f) => !!f(), noteProgress() {} }
};

const { BANKS_2004, SPELLBOOK_TELEPORTS } = await import("../src/data/world.js");
const { navigationMethods } = await import("../src/services/navigation/navigation.js");

const makeBot = () => ({
  ...navigationMethods,
  bankStock: new Map(),
  bankRouteFails: new Map(),
  spellTeleFails: new Map(),
  navTelemetry: { spellTeleports: 0, jewelryTeleports: 0, shortcutsUsed: 0, failedTeleports: 0, tilesSaved: 0, lastSpellTeleport: null, lastShortcut: null },
  settings: { bool: (_, d) => d, num: (_, d) => d, str: (_, d) => d },
  isQuestConfirmedComplete: () => true,
  usableStockMap: (m) => m,
  log() {},
  recordError(w, e) { throw e; }
});

test("spell circuit breaker cools down after 2 failures and resumes after cooldown", async () => {
  clock = 1_000_000;
  pos = new Tile(3200, 3220, 0);
  inv = [{ id: 563, count: 10 }, { id: 556, count: 20 }, { id: 554, count: 10 }];
  teleMove = null;
  const b = makeBot();

  assert.equal(await b.castSpellbookTeleport("varrock"), false);
  assert.equal(b.isTeleportOnCooldown("spell:varrock", clock), false);
  assert.equal(await b.castSpellbookTeleport("varrock"), false);
  assert.equal(b.isTeleportOnCooldown("spell:varrock", clock), true);
  assert.equal(b.canCastSpellbookTeleport(SPELLBOOK_TELEPORTS.varrock, true), false);
  assert.equal(b.navTelemetry.failedTeleports, 2);

  // Cooldown expires after 5 minutes
  clock += 5 * 60000 + 1;
  assert.equal(b.isTeleportOnCooldown("spell:varrock", clock), false);
  teleMove = new Tile(3212, 3424, 0);
  assert.equal(await b.castSpellbookTeleport("varrock"), true);
  assert.equal(b.navTelemetry.spellTeleports, 1);
  assert.ok(b.navTelemetry.tilesSaved >= 200);
});

test("jewelry circuit breaker isolates failing destinations without blocking others", () => {
  clock = 2_000_000;
  pos = new Tile(3200, 3220, 0);
  inv = [{ id: 1712, count: 1 }];
  const b = makeBot();

  b.recordTeleportFailure("jewelry:glory:edgeville", clock);
  b.recordTeleportFailure("jewelry:glory:edgeville", clock);
  assert.equal(b.isTeleportOnCooldown("jewelry:glory:edgeville", clock), true);
  assert.equal(b.isTeleportOnCooldown("jewelry:glory:al_kharid", clock), false);
  assert.equal(b.bestJewelryTeleportFor(BANKS_2004.edgeville.tile, true)?.destKey === "edgeville", false);
  assert.equal(b.bestJewelryTeleportFor(BANKS_2004.alKharid.tile, true)?.destKey, "al_kharid");
});

test("navTelemetrySummary formats counts and tilesSaved cleanly", () => {
  const b = makeBot();
  Object.assign(b.navTelemetry, { spellTeleports: 3, jewelryTeleports: 2, shortcutsUsed: 4, failedTeleports: 1, tilesSaved: 512 });
  assert.equal(b.navTelemetrySummary(), "spells=3 jewelry=2 shortcuts=4 fails=1 tilesSaved=512");
});
