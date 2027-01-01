// Phase 4: Pure multi-hop region-graph travel planner (teleports + jewelry + boats + WWM tunnel + agility shortcuts).
import assert from "node:assert/strict";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
let pos = new Tile(3200, 3220, 0);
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

const { BANKS_2004 } = await import("../src/data/world.js");
const { planTravelRoute, regionOfTile } = await import("../src/services/navigation/travelPlanner.js");

test("regionOfTile classifies East, West, and Karamja correctly", () => {
  assert.equal(regionOfTile(BANKS_2004.varrockWest.tile), "east");
  assert.equal(regionOfTile(BANKS_2004.ardougneNorth.tile), "west");
  assert.equal(regionOfTile(BANKS_2004.shiloVillage.tile), "karamja");
  assert.equal(regionOfTile(new Tile(2890, 3679, 0)), "east"); // Trollheim
});

test("East -> West uses Camelot teleport when available, tunnel when open without teles, and Karamja boats otherwise", () => {
  const from = BANKS_2004.varrockWest.tile;
  const to = BANKS_2004.seers.tile;

  // 1. With Camelot teleport -> single spell + short walk
  const withTele = planTravelRoute(from, to, {
    useTeleports: true,
    hasSpell: (s) => s.key === "camelot",
    tunnelOpen: true,
    coins: 100
  });
  assert.equal(withTele?.firstHop?.kind, "spell");
  assert.equal(withTele?.firstHop?.spellKey, "camelot");

  // 2. Without teleports, Fishing Contest tunnel open -> walk + tunnel + walk
  const withTunnel = planTravelRoute(from, to, {
    useTeleports: false,
    tunnelOpen: true,
    coins: 100
  });
  assert.ok(withTunnel?.hops.some((h) => h.kind === "tunnel" && h.side === "west"));

  // 3. No teleports, no tunnel, 60gp -> two Karamja boat hops
  const viaBoats = planTravelRoute(from, to, {
    useTeleports: false,
    tunnelOpen: false,
    coins: 60
  });
  assert.equal(viaBoats?.hops.filter((h) => h.kind === "boat").length, 2);

  // 4. No teleports, no tunnel, no coins -> unreachable
  assert.equal(planTravelRoute(from, to, { useTeleports: false, tunnelOpen: false, coins: 0 }), null);
});

test("East -> Trollheim prefers Trollheim Teleport over Games necklace when both are unlocked", () => {
  const route = planTravelRoute(BANKS_2004.varrockWest.tile, new Tile(2890, 3679, 0), {
    useTeleports: true,
    hasSpell: (s) => s.key === "trollheim",
    hasJewelry: (f) => f === "games"
  });
  assert.equal(route?.firstHop?.kind, "spell");
  assert.equal(route?.firstHop?.spellKey, "trollheim");

  // Without Trollheim spell, falls back to Games necklace -> Burthorpe
  const fallback = planTravelRoute(BANKS_2004.varrockWest.tile, new Tile(2890, 3679, 0), {
    useTeleports: true,
    hasSpell: () => false,
    hasJewelry: (f) => f === "games"
  });
  assert.equal(fallback?.firstHop?.kind, "jewelry");
  assert.equal(fallback?.firstHop?.familyKey, "games");
});

test("Glory -> Karamja chains straight to Brimhaven/Shilo, and fragile items disable teleport hops", () => {
  const gloria = planTravelRoute(BANKS_2004.varrockWest.tile, BANKS_2004.shiloVillage.tile, {
    useTeleports: true,
    hasJewelry: (f) => f === "glory",
    heroesComplete: true,
    coins: 100
  });
  assert.equal(gloria?.firstHop?.kind, "jewelry");
  assert.equal(gloria?.firstHop?.destKey, "karamja");

  // Fragile item (Karamjan rum / plague sample) forces boat instead of teleport!
  const fragile = planTravelRoute(BANKS_2004.varrockWest.tile, BANKS_2004.shiloVillage.tile, {
    useTeleports: true,
    hasFragileItem: true,
    hasJewelry: (f) => f === "glory",
    coins: 100
  });
  assert.ok(fragile?.hops.every((h) => h.kind !== "jewelry" && h.kind !== "spell"));
  assert.ok(fragile?.hops.some((h) => h.kind === "boat"));
});

test("walk legs insert eligible agility shortcuts (Coal Trucks log balance)", () => {
  const route = planTravelRoute(new Tile(2595, 3477, 0), new Tile(2620, 3477, 0), {
    useTeleports: false,
    useShortcuts: true,
    agilityLevel: 25
  });
  assert.equal(route?.firstHop?.kind, "shortcut");
  assert.equal(route?.firstHop?.shortcutId, "coal_trucks_log");
});
