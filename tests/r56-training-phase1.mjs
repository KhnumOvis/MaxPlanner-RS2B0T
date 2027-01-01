// Training Phase 1: Barbarian/Wilderness Agility, Mithril-Runite mining + Iron powermining, Magic mid-bridge & Prayer bone-farming.
import assert from "node:assert/strict";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
let pos = new Tile(2551, 3554, 0);
let skills = { agility: 40, mining: 85, magic: 50, prayer: 20 };
let inv = [];
let dropped = [];
let bankWalks = 0;

const no = () => false;
const empty = () => [];
globalThis.__rs2b0t = {
  apiVersion: 1,
  Tile,
  NAV_WITH_TELES: {},
  BANK_LOCATIONS: [],
  GAS_ROCK_IDS: [],
  WHIRLPOOL_IDS: [],
  resolveRockIds: () => [],
  spotMatchesMethod: () => true,
  reader: {},
  events: { on: () => no },
  Trade: { active: no },
  ChatDialog: { isOpen: no, canContinue: no, options: empty },
  Locs: { query: () => ({ where: () => ({ withinOf: () => ({ nearest: () => null }) }), action: () => ({ withinOf: () => ({ where: () => ({ nearest: () => null }) }) }) }) },
  Npcs: {},
  Players: { all: empty },
  Shop: { isOpen: no, close: async () => {} },
  Quests: { points: () => 100 },
  Game: { tile: () => pos, inCombat: no, ingame: () => true },
  Skills: {
    xp: (s) => (skills[s] ?? 1) * 1000,
    level: (s) => skills[s] ?? 1,
    effective: (s) => skills[s] ?? 1,
    hpFraction: () => 1
  },
  Equipment: { items: empty, contains: no },
  Inventory: {
    items: () => inv,
    countById: (id) => inv.filter((i) => i.id === id).reduce((s, i) => s + (i.count ?? 1), 0),
    free: () => Math.max(0, 28 - inv.length),
    isFull: () => inv.length >= 28
  },
  Bank: { isOpen: no, items: empty, close: async () => {} },
  Banking: {},
  Reachability: { canReach: () => true },
  Traversal: { walkResilient: async () => true, walkTo: async () => true },
  depositAllExcept: async () => true,
  withdrawOp: async () => true,
  bankUnlocked: () => true,
  nearestBank: () => null,
  isEntNpcId: no,
  ENT_NPC_IDS: new Set(),
  Execution: { delayTicks: async () => {}, delayUntil: async (f) => !!f(), noteProgress() {} }
};

const { BARBARIAN_AGILITY, GATHER_SOURCES, WILDERNESS_AGILITY } = await import("../src/data/world.js");
const { RECIPES } = await import("../src/data/recipes.js");
const { agilityMethods } = await import("../src/activities/skills/agility.js");
const { gatheringEconomyMethods } = await import("../src/activities/skills/gatheringEconomy.js");
const { skillPlannerMethods } = await import("../src/planner/skillPlanner.js");

const makeBot = (o = {}) => {
  const { settings: sCfg = {}, ...rest } = o;
  return {
    ...agilityMethods,
    ...gatheringEconomyMethods,
    ...skillPlannerMethods,
    bankStock: o.stock ?? new Map(),
    cachedBankOnly: o.stock ?? new Map(),
    questMap: o.questMap ?? new Map([["heroes' quest", "complete"]]),
    barcrawlDone: o.barcrawlDone ?? true,
    coins: o.coins ?? 5000,
    jobTripsDone: 0,
    isSkillDisabled: () => false,
    isCombatOff: () => false,
    canTravelTo: () => true,
    foodCount: () => o.food ?? 20,
    combatLevel: () => o.combat ?? 80,
    meleeAvg: () => o.avg ?? 60,
    getMiningPreference: () => o.minePref ?? "high",
    isSourceBlocked: () => false,
    filterSpotsByRoute: (l) => l,
    isMeshEnabled: () => false,
    sortSpots: (l) => l,
    mustAskQm: () => false,
    ensureTool: async () => "Rune pickaxe",
    walkToNearestBank: async () => { bankWalks++; return false; },
    log() {},
    recordError(w, e) { throw e; },
    ...rest,
    settings: { bool: (k, d) => (k in sCfg ? sCfg[k] : d), str: (_, d) => d, num: (_, d) => d }
  };
};

test("Agility course ladder selects Gnome -> Barbarian -> Brimhaven -> Wilderness safely", () => {
  skills.agility = 20;
  assert.equal(makeBot().pickAgilityCourse(), "gnome");

  skills.agility = 36;
  assert.equal(makeBot({ barcrawlDone: false }).pickAgilityCourse(), "gnome");
  assert.equal(makeBot({ barcrawlDone: true, food: 10 }).pickAgilityCourse(), "barbarian");

  skills.agility = 45;
  assert.equal(makeBot({ coins: 500, food: 10 }).pickAgilityCourse(), "brimhaven");
  assert.equal(makeBot({ coins: 0, food: 10, barcrawlDone: true }).pickAgilityCourse(), "barbarian");

  skills.agility = 55;
  assert.equal(makeBot({ settings: { allowWilderness: false } }).pickAgilityCourse(), "brimhaven");
  assert.equal(makeBot({ settings: { allowWilderness: true }, food: 10 }).pickAgilityCourse(), "wilderness");
});

test("Barbarian and Wilderness stage detectors and r289 IDs match server scripts", () => {
  assert.deepEqual(BARBARIAN_AGILITY.stages.map((s) => s.ids[0]), [2282, 2294, 2284, 2302, 1948]);
  assert.deepEqual(WILDERNESS_AGILITY.stages.map((s) => s.ids[0]), [2288, 2283, 2311, 2297, 2328]);
  const b = makeBot();
  assert.equal(b.detectBarbarianStage(new Tile(2551, 3554, 0)), 0);
  assert.equal(b.detectBarbarianStage(new Tile(2551, 3546, 0)), 1);
  assert.equal(b.detectBarbarianStage(new Tile(2538, 3546, 0)), 2);
  assert.equal(b.detectBarbarianStage(new Tile(2536, 3547, 1)), 3);
  assert.equal(b.detectBarbarianStage(new Tile(2536, 3553, 0)), 4);
  assert.equal(b.detectWildernessStage(new Tile(3004, 3937, 0)), 0);
  assert.equal(b.detectWildernessStage(new Tile(3005, 3953, 0)), 1);
  assert.equal(b.detectWildernessStage(new Tile(3002, 3960, 0)), 2);
  assert.equal(b.detectWildernessStage(new Tile(3002, 3945, 0)), 3);
  assert.equal(b.detectWildernessStage(new Tile(2993, 3937, 0)), 4);
});

test("Mithril, Adamantite, and Runite ores exist and respect high mining preference", () => {
  assert.equal(GATHER_SOURCES[447].level, 55);
  assert.equal(GATHER_SOURCES[449].level, 70);
  assert.equal(GATHER_SOURCES[451].level, 85);
  skills.mining = 85;
  assert.equal(makeBot({ minePref: "high" }).bestSourceFor("mining")?.id, 451);
  skills.mining = 70;
  assert.equal(makeBot({ minePref: "high" }).bestSourceFor("mining")?.id, 449);
  skills.mining = 55;
  assert.equal(makeBot({ minePref: "high" }).bestSourceFor("mining")?.id, 447);
});

test("Iron powermining drops only iron ore (440) instead of banking", async () => {
  dropped = [];
  bankWalks = 0;
  const pick = { id: 1275, name: "Rune pickaxe", interact: async (op) => { dropped.push([1275, op]); } };
  inv = [pick, ...Array.from({ length: 27 }, () => ({ id: 440, name: "Iron ore", interact: async (op) => { dropped.push([440, op]); } }))];
  const b = makeBot({ settings: { powermineIron: true } });
  await b.doMining({ id: 440, training: true, isQuest: false, coalResupply: false, source: GATHER_SOURCES[440] });
  assert.equal(bankWalks, 0);
  assert.equal(dropped.length, 27);
  assert.ok(dropped.every(([id, op]) => id === 440 && op === "Drop"));
});

test("Magic mid-game bridge adds Low alchemy and r289 Charge Orb recipes", () => {
  const b = makeBot();
  assert.equal(b.resolveMagicAlchSpell(20), null);
  assert.equal(b.resolveMagicAlchSpell(21), "Low alchemy");
  assert.equal(b.resolveMagicAlchSpell(54), "Low alchemy");
  assert.equal(b.resolveMagicAlchSpell(55), "High alchemy");
  const byName = new Map(RECIPES.map((r) => [r.name, r]));
  assert.equal(byName.get("Low alchemy")?.level, 21);
  assert.equal(byName.get("Charge water orb")?.outputs[0].id, 571);
  assert.equal(byName.get("Charge earth orb")?.outputs[0].id, 575);
  assert.equal(byName.get("Charge fire orb")?.outputs[0].id, 569);
  assert.equal(byName.get("Charge air orb")?.outputs[0].id, 573);
});

test("pickPrayerBoneFarmPlan picks Hill Giants, Goblins for starters, and null when bones stocked", () => {
  assert.equal(makeBot({ stock: new Map([[532, 10]]) }).pickPrayerBoneFarmPlan(), null);
  assert.equal(makeBot({ stock: new Map(), avg: 40, food: 10 }).pickPrayerBoneFarmPlan()?.key, "hillgiant");
  assert.equal(makeBot({ stock: new Map(), avg: 10, food: 0 }).pickPrayerBoneFarmPlan()?.key, "goblin");
});
