// Phase 3: Verified r289 agility shortcuts registry, pure selector, HP/level gating, cooldown backoff & safeWalkNear hook.
import assert from "node:assert/strict";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
let pos = new Tile(2596, 3477, 0);
let agil = 45;
let maxHp = 60;
let curHp = 60;
let inCombat = false;
let clock = 1_000_000;
let foundLoc = null;
let interactResult = true;
let crossMovesTo = null;
let walks = [];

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
  Locs: {
    query: () => ({
      where: () => ({ withinOf: () => ({ nearest: () => foundLoc }) }),
      name: () => ({ action: () => ({ within: () => ({ nearest: () => null }) }) })
    })
  },
  Npcs: {},
  Shop: { isOpen: no, close: async () => {} },
  Quests: { points: () => 100 },
  Game: { tile: () => pos, inCombat: () => inCombat, ingame: () => true, teleport: async () => false, openSideTab: async () => {} },
  Skills: {
    xp: () => 0,
    level: (s) => (s === "agility" ? agil : s === "hitpoints" ? maxHp : 60),
    effective: (s) => (s === "agility" ? agil : s === "hitpoints" ? curHp : 60),
    hpFraction: () => curHp / maxHp
  },
  Equipment: { items: empty, contains: no },
  Inventory: { items: empty, countById: () => 0, free: () => 20 },
  Bank: { isOpen: no, items: empty, close: async () => {} },
  Banking: {},
  Reachability: { canReach: () => true },
  Traversal: {
    walkResilient: async (g) => { walks.push(g); return true; },
    walkTo: async (g) => { walks.push(g); return true; }
  },
  depositAllExcept: async () => true,
  withdrawOp: async () => true,
  bankUnlocked: () => true,
  nearestBank: () => null,
  nearestUsableBank: () => null,
  isEntNpcId: no,
  ENT_NPC_IDS: new Set(),
  Execution: {
    delayTicks: async () => {},
    delayUntil: async (f) => {
      if (crossMovesTo) { pos = crossMovesTo; crossMovesTo = null; }
      return !!f();
    },
    noteProgress() {}
  }
};

const { SHORTCUTS_2004, hasHpForShortcut, selectShortcutForLeg, shortcutMethods } = await import("../src/services/navigation/shortcuts.js");
const { navigationMethods } = await import("../src/services/navigation/navigation.js");

const reset = (o = {}) => {
  pos = o.pos ?? new Tile(2596, 3477, 0);
  agil = o.agil ?? 45;
  maxHp = o.maxHp ?? 60;
  curHp = o.curHp ?? maxHp;
  inCombat = o.combat ?? false;
  clock = o.clock ?? 1_000_000;
  foundLoc = o.loc ?? null;
  interactResult = o.interact ?? true;
  crossMovesTo = o.crossTo ?? null;
  walks = [];
};

const makeBot = (o = {}) => ({
  ...navigationMethods,
  ...shortcutMethods,
  bankStock: new Map(),
  bankRouteFails: new Map(),
  spellTeleFails: new Map(),
  navTelemetry: { spellTeleports: 0, jewelryTeleports: 0, lastSpellTeleport: null },
  settings: { bool: (k, d) => (k in (o.settings ?? {}) ? o.settings[k] : d), num: (_, d) => d, str: (_, d) => d },
  isQuestConfirmedComplete: () => true,
  usableStockMap: (m) => m,
  canTravelTo: () => true,
  isMountainTunnelOpen: () => false,
  isQuestCrossWwmAllowed: () => false,
  canWalkOverMountain: () => false,
  disembarkShipIfNeeded: async () => {},
  leaveCampDungeonIfNeeded: async () => true,
  descendUpperFloorIfNeeded: async () => {},
  leaveKaramjaIfNeeded: async () => true,
  leaveEntranaIfNeeded: async () => true,
  leaveZanarisIfNeeded: async () => true,
  leaveHeroesBasementIfNeeded: async () => true,
  log() {},
  recordError(w, e) { throw e; },
  ...o
});

test("SHORTCUTS_2004 contains verified r289 IDs and levels", () => {
  const byId = new Map(SHORTCUTS_2004.map((s) => [s.id, s]));
  assert.deepEqual(byId.get("coal_trucks_log")?.locIds, [2296]);
  assert.equal(byId.get("coal_trucks_log")?.level, 20);
  assert.deepEqual(byId.get("brimhaven_moss_swing_to")?.locIds, [2322]);
  assert.equal(byId.get("brimhaven_moss_swing_to")?.twoWay, false);
  assert.equal(byId.get("brimhaven_moss_swing_back")?.level, 1);
  assert.deepEqual(byId.get("edgeville_dungeon_monkeybars")?.locIds, [2320]);
  assert.equal(byId.get("edgeville_dungeon_monkeybars")?.level, 15);
  assert.deepEqual(byId.get("karamja_log_balance")?.locIds, [2332]);
  assert.equal(byId.get("yanille_dungeon_ledge")?.level, 40);
});

test("selectShortcutForLeg respects level, directionality, and exit distance", () => {
  // Coal trucks log (west -> east): allowed at 20, denied at 19
  assert.equal(selectShortcutForLeg(new Tile(2595, 3477), new Tile(2620, 3477), { agilityLevel: 19 }), null);
  const east = selectShortcutForLeg(new Tile(2595, 3477), new Tile(2620, 3477), { agilityLevel: 20 });
  assert.equal(east?.shortcut.id, "coal_trucks_log");
  assert.deepEqual({ x: east.entry.x, z: east.entry.z }, { x: 2598, z: 3477 });
  assert.deepEqual({ x: east.exit.x, z: east.exit.z }, { x: 2603, z: 3477 });

  // Walking away from the log (westward from west side) must NOT cross east!
  assert.equal(selectShortcutForLeg(new Tile(2598, 3477), new Tile(2580, 3477), { agilityLevel: 40 }), null);

  // One-way ropeswing: allowed from sideA -> sideB, NOT sideB -> sideA
  const toIsland = selectShortcutForLeg(new Tile(2712, 3209), new Tile(2700, 3209), { agilityLevel: 10 });
  assert.equal(toIsland?.shortcut.id, "brimhaven_moss_swing_to");
  const wrongWay = selectShortcutForLeg(new Tile(2704, 3209), new Tile(2712, 3209), { agilityLevel: 40 });
  assert.notEqual(wrongWay?.shortcut.id, "brimhaven_moss_swing_to");
});

test("hasHpForShortcut blocks fall-damage shortcuts when HP is too low", () => {
  const bars = SHORTCUTS_2004.find((s) => s.id === "edgeville_dungeon_monkeybars");
  reset({ maxHp: 60, curHp: 12 }); // worstHit = ceil(60*0.16)+3 = 13
  assert.equal(hasHpForShortcut(bars), false);
  reset({ maxHp: 60, curHp: 20 });
  assert.equal(hasHpForShortcut(bars), true);

  const log = SHORTCUTS_2004.find((s) => s.id === "coal_trucks_log");
  reset({ maxHp: 60, curHp: 1 });
  assert.equal(hasHpForShortcut(log), true); // zero fall damage
});

test("cooldown backoff pauses a shortcut after 3 failures and clears on success", () => {
  reset({ clock: 1000 });
  const b = makeBot();
  b.recordShortcutFailure("coal_trucks_log", 1000);
  b.recordShortcutFailure("coal_trucks_log", 2000);
  assert.equal(b.isShortcutOnCooldown("coal_trucks_log", 2000), false);
  b.recordShortcutFailure("coal_trucks_log", 3000);
  assert.equal(b.isShortcutOnCooldown("coal_trucks_log", 3001), true);
  assert.equal(b.isShortcutOnCooldown("coal_trucks_log", 3000 + 5 * 60 * 1000 + 1), false);
  b.recordShortcutSuccess("coal_trucks_log");
  assert.equal(b.isShortcutOnCooldown("coal_trucks_log", 3001), false);
  assert.equal(b.navTelemetry.shortcutsUsed, 1);
  assert.equal(b.navTelemetry.lastShortcut, "coal_trucks_log");
});

test("tryCrossShortcut interacts and updates telemetry, and safeWalkNear falls back cleanly on fail", async () => {
  const actions = [];
  reset({
    pos: new Tile(2598, 3477, 0),
    agil: 25,
    loc: { id: 2296, name: "Log balance", interact: async (op) => { actions.push(op); return interactResult; } },
    crossTo: new Tile(2603, 3477, 0)
  });
  const b = makeBot();
  const choice = b.bestShortcutFor(new Tile(2620, 3477, 0));
  assert.equal(choice?.shortcut.id, "coal_trucks_log");
  const ok = await b.tryCrossShortcut(choice, new Tile(2620, 3477, 0));
  assert.equal(ok, true);
  assert.deepEqual(actions, ["Walk-across"]);
  assert.equal(b.navTelemetry.shortcutsUsed, 1);

  // When loc is missing, safeWalkNear still walks normally without throwing
  reset({ pos: new Tile(2598, 3477, 0), agil: 25, loc: null });
  const walked = await b.safeWalkNear(new Tile(2620, 3477, 0), 2, "Seers");
  assert.equal(walked, true);
  assert.ok(walks.length >= 1);
});
