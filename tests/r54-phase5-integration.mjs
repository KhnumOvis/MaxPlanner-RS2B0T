// Phase 5: Integration tests for questTravel(), resolveEssenceTeleporter(), and short-walk teleport suppression.
import assert from "node:assert/strict";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
let pos = new Tile(3087, 3480, 0);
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
  Game: { tile: () => pos, inCombat: no, ingame: () => true, teleport: async () => false, openSideTab: async () => {} },
  Skills: { xp: () => 0, level: () => 60, effective: () => 60, hpFraction: () => 1 },
  Equipment: { items: empty, contains: no },
  Inventory: { items: empty, countById: () => 0, free: () => 20 },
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

const { BANKS_2004, ESSENCE_TELEPORTERS } = await import("../src/data/world.js");
const { planTravelRoute } = await import("../src/services/navigation/travelPlanner.js");
const { questTravel } = await import("../src/quests/helpers.js");
const { skillPlannerMethods } = await import("../src/planner/skillPlanner.js");

test("planTravelRoute does not waste a teleport on a short same-region walk", () => {
  const r = planTravelRoute(new Tile(3087, 3480, 0), new Tile(3087, 3496, 0), {
    useTeleports: true,
    hasJewelry: () => true,
    heroesComplete: true
  });
  assert.equal(r?.firstHop?.kind, "walk");
});

test("questTravel executes planned spell/jewelry/tunnel/shortcut hops and falls back on failure", async () => {
  pos = new Tile(3200, 3220, 0);
  const calls = [];
  const spellBot = {
    planTravelRoute: () => ({ firstHop: { kind: "spell", spellKey: "trollheim" } }),
    castSpellbookTeleport: async (k) => { calls.push(["spell", k]); return true; },
    safeWalkNear: async () => { calls.push(["walk"]); }
  };
  await questTravel(spellBot, new Tile(2890, 3679, 0), 2, "Trollheim");
  assert.deepEqual(calls, [["spell", "trollheim"]]);

  calls.length = 0;
  const tunnelBot = {
    planTravelRoute: () => ({ firstHop: { kind: "tunnel", side: "west" } }),
    passMountainTunnel: async (s) => { calls.push(["tunnel", s]); return true; },
    crossMountainViaBoatBridge: async () => { calls.push(["boat"]); }
  };
  await questTravel(tunnelBot, BANKS_2004.ardougneNorth.tile, 2, "Ardougne");
  assert.deepEqual(calls, [["tunnel", "west"]]);

  calls.length = 0;
  const failBot = {
    planTravelRoute: () => ({ firstHop: { kind: "jewelry", familyKey: "glory", destKey: "edgeville" } }),
    rubTeleportJewelry: async () => { calls.push(["glory_fail"]); return false; },
    safeWalkNear: async () => { calls.push(["walk_fallback"]); }
  };
  await questTravel(failBot, BANKS_2004.edgeville.tile, 2, "Edgeville");
  assert.deepEqual(calls, [["glory_fail"], ["walk_fallback"]]);
});

test("resolveEssenceTeleporter ranks teleporters by planTravelRoute cost when available", () => {
  pos = new Tile(3200, 3220, 0);
  const picked = skillPlannerMethods.resolveEssenceTeleporter.call({
    canTravelTo: () => true,
    planTravelRoute: (tile) => ({ totalCost: tile.x === ESSENCE_TELEPORTERS[ESSENCE_TELEPORTERS.length - 1].tile.x ? 12 : 999 })
  });
  assert.equal(picked?.tile.x, ESSENCE_TELEPORTERS[ESSENCE_TELEPORTERS.length - 1].tile.x);
});
