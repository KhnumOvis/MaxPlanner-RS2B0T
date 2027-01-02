// node --test tests/r81-combat-overhaul-p5.mjs
// Offline tests for Combat Overhaul Phase 5: QM bulk commodity caps, cannonball/arrow SUPPLY_RECIPES,
// supplyBlocker reqQuest gate, GATHER_SOURCES[379/385/1513], opt-in food sharing, and cannon set/ball demand.
import test from "node:test";
import assert from "node:assert/strict";

class Tile {
  constructor(x, z, level = 0) {
    this.x = x;
    this.z = z;
    this.level = level;
  }
}

globalThis.__rs2b0t = {
  apiVersion: 1,
  Tile,
  Game: { tile: () => new Tile(3185, 3440, 0), ingame: () => true, inCombat: () => false, tick: () => 1 },
  Skills: { level: () => 85, effective: () => 85, xp: () => 3000000, hpFraction: () => 1 },
  Inventory: { items: () => [], countById: () => 0, free: () => 28, used: () => 0, isFull: () => false },
  Equipment: { items: () => [], contains: () => false },
  Bank: { isOpen: () => false, items: () => [] },
  ChatDialog: { isOpen: () => false },
  Trade: { active: () => false },
  Shop: { isOpen: () => false },
  Execution: { delayTicks: async () => {}, delayUntil: async (f) => !!f() }
};

const { CANNONBALL_ID, CANNON_ASK_BALLS, CANNON_PART_IDS, QM_BULK_MAX_QTY, qmMaxQty } = await import("../src/mesh/quartermaster/qmConstants.js");
const { SUPPLY_RECIPES } = await import("../src/data/supplies.js");
const { GATHER_SOURCES, GNOME_MAGIC_TREES } = await import("../src/data/world.js");
const { SETTINGS } = await import("../src/settings.js");
const { questSupplyMethods } = await import("../src/activities/quests/questSupplies.js");
const { qmProductionMethods } = await import("../src/mesh/quartermaster/qmProduction.js");
const { qmGearDemandMethods } = await import("../src/mesh/quartermaster/gearDemand.js");
const { combatCannonMethods } = await import("../src/activities/combat/combatCannon.js");

test("Phase 5: QM bulk commodity caps preserve iron bar 250 and lift essence/logs/food", () => {
  assert.equal(qmMaxQty(2351), 250, "iron bar stays capped at 250");
  assert.equal(qmMaxQty(2), 5000, "cannonballs stackable -> 5000");
  assert.equal(qmMaxQty(884), 5000, "iron arrows stackable -> 5000");
  for (const id of [1436, 1511, 1513, 1515, 1517, 1519, 1521]) {
    assert.equal(qmMaxQty(id), 5000, `bulk id ${id} -> 5000`);
    assert.equal(QM_BULK_MAX_QTY[id], 5000);
  }
  for (const id of [373, 379, 385]) {
    assert.equal(qmMaxQty(id), 2000, `bulk food id ${id} -> 2000`);
    assert.equal(QM_BULK_MAX_QTY[id], 2000);
  }
});

test("Phase 5: SUPPLY_RECIPES for cannonball & arrows + supplyBlocker reqQuest gate", () => {
  assert.equal(SUPPLY_RECIPES[2].reqQuest, "dwarf cannon");
  assert.deepEqual(SUPPLY_RECIPES[2].tools, [4]);
  assert.equal(SUPPLY_RECIPES[2].makes, 4);
  for (const id of [52, 53, 882, 884, 886, 888, 890, 892])
    assert.ok(SUPPLY_RECIPES[id], `SUPPLY_RECIPES[${id}] present`);

  const supplyBot = {
    ...questSupplyMethods,
    supplyHolds: new Map(),
    canTravelTo: () => true,
    isQuestConfirmedComplete: (q) => q === "dwarf cannon" ? false : true
  };
  assert.equal(supplyBot.supplyBlocker(2), "needs dwarf cannon");
  supplyBot.isQuestConfirmedComplete = () => true;
  assert.equal(supplyBot.supplyBlocker(2), "");
});

test("Phase 5: GATHER_SOURCES adds Lobster(379), Shark(385) and Gnome Magic logs(1513)", () => {
  assert.equal(GATHER_SOURCES[379].cookAfterCatch, true);
  assert.equal(GATHER_SOURCES[379].rawId, 377);
  assert.equal(GATHER_SOURCES[385].cookAfterCatch, true);
  assert.equal(GATHER_SOURCES[385].rawId, 383);
  assert.equal(GATHER_SOURCES[1513].kind, "woodcutting");
  assert.equal(GATHER_SOURCES[1513].level, 75);
  assert.deepEqual(GATHER_SOURCES[1513].bankTile, GNOME_MAGIC_TREES.bankTile);
  assert.equal(GATHER_SOURCES[1513].altSpots.length, GNOME_MAGIC_TREES.stands.length);
});

test("Phase 5: opt-in surplus food sharing preserves default false behavior", () => {
  assert.equal(SETTINGS.qmShareSurplusFood.default, false);
  assert.equal(SETTINGS.qmFoodKeepMin.default, 100);

  const makePeer = (share, keepMin, lobsterQty) => ({
    ...qmProductionMethods,
    mesh: { qmJobItems: new Map(), qmReceived: new Map() },
    cachedBankOnly: new Map([[379, lobsterQty], [2, 200], [6, 1]]),
    idNames: new Map([[379, "Lobster"], [2, "Cannonball"], [6, "Cannon base"]]),
    wantedMap: new Map(),
    readyQuestNeeds: new Set(),
    questStatuses: [],
    amuletOrder: () => null,
    qmSpareBankCount: (id) => (id === 379 ? lobsterQty : id === 2 ? 200 : 1),
    settings: {
      bool: (k, d) => (k === "qmShareSurplusFood" ? share : d),
      num: (k, d) => (k === "qmFoodKeepMin" ? keepMin : d)
    }
  });

  // Default OFF: never shares Lobster (protects phase7.mjs:191)
  assert.equal(makePeer(false, 100, 300).meshSurplusOf(379), 0);
  // Opt-in ON: shares amount above qmFoodKeepMin
  assert.equal(makePeer(true, 100, 300).meshSurplusOf(379), 200);
  assert.equal(makePeer(true, 100, 80).meshSurplusOf(379), 0);
  // Cannon parts & cannonballs are now sharable
  assert.equal(makePeer(false, 100, 300).meshSurplusOf(CANNONBALL_ID), 200);
  assert.equal(makePeer(false, 100, 300).meshSurplusOf(6), 1);
});

test("Phase 5: gearDemand and cannonReady wire missing cannon set & cannonballs", () => {
  const bot = {
    ...qmGearDemandMethods,
    referencePrice: () => null,
    ownsExactItem: (idx, id) => (idx.byId.get(id) ?? 0) > 0,
    qmCanWearEntry: () => false,
    qmBestOwnedTierInSlot: () => 99
  };

  const emptyIdx = { byId: new Map(), byName: new Map() };
  const levels = { woodcutting: 1, mining: 1, fishing: 1, crafting: 1, ranged: 50 };
  const noQuest = {};
  const doneQuest = { "dwarf cannon": "complete" };

  // Disabled or incomplete quest -> no cannon demand
  assert.deepEqual(bot.computeGearNeedsForAccount(emptyIdx, levels, doneQuest, { useCombat: false, useRanged: false, useCannon: false }).filter(([id]) => [...CANNON_PART_IDS, CANNONBALL_ID].includes(id)), []);
  assert.deepEqual(bot.computeGearNeedsForAccount(emptyIdx, levels, noQuest, { useCombat: false, useRanged: false, useCannon: true }).filter(([id]) => [...CANNON_PART_IDS, CANNONBALL_ID].includes(id)), []);

  // Enabled & quest done -> demands all 4 parts + 500 cannonballs
  const needs = bot.computeGearNeedsForAccount(emptyIdx, levels, doneQuest, { useCombat: false, useRanged: false, useCannon: true });
  for (const p of CANNON_PART_IDS)
    assert.ok(needs.some(([id, qty]) => id === p && qty === 1), `missing cannon part ${p}`);
  assert.ok(needs.some(([id, qty]) => id === CANNONBALL_ID && qty === CANNON_ASK_BALLS));

  // Partially owned (base + 150 balls) -> omits base and cannonballs
  const partialIdx = { byId: new Map([[6, 1], [2, 150]]), byName: new Map() };
  const needs2 = bot.computeGearNeedsForAccount(partialIdx, levels, doneQuest, { useCombat: false, useRanged: false, useCannon: true });
  assert.ok(!needs2.some(([id]) => id === 6));
  assert.ok(!needs2.some(([id]) => id === CANNONBALL_ID));
  assert.ok(needs2.some(([id]) => id === 8));

  // cannonReady() emits askQm for missing cannon parts & balls when mustAskQm is true
  const asked = [];
  const cannonBot = {
    ...combatCannonMethods,
    bankStock: new Map([[6, 1], [2, 20]]),
    questMap: new Map([["dwarf cannon", "complete"]]),
    canTravelTo: () => true,
    isFightSpotBlocked: () => false,
    mustAskQm: () => true,
    isAskPending: () => false,
    askQm: (id, qty, why) => asked.push([id, qty, why]),
    settings: {
      bool: (k, d) => (k === "useCannon" ? true : d),
      str: (k, d) => (k === "cannonSpot" ? "mossgiants_varrock" : d)
    }
  };
  assert.equal(cannonBot.cannonReady(), false);
  assert.deepEqual(asked, [
    [8, 1, "cannon set"],
    [10, 1, "cannon set"],
    [12, 1, "cannon set"],
    [2, 500, "cannonballs"]
  ]);
});
