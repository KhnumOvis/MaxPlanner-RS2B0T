// Phase 1 + Phase 2: r289 teleport data, safety gates (Wilderness cap, fragile items, battlestaves), cost scoring & smart bank pre-fetch.
import assert from "node:assert/strict";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
let pos = new Tile(3200, 3200, 0);
let inv = [];
let eq = [];
let freeSlots = 20;
let inCombat = false;
let magicLvl = 70;
let bankOpen = false;
let quests = new Set();

const no = () => false;
const empty = () => [];
globalThis.__rs2b0t = {
  apiVersion: 1,
  Tile,
  NAV_WITH_TELES: {},
  BANK_LOCATIONS: {},
  reader: {},
  events: { on: () => no },
  Trade: { active: no },
  ChatDialog: { isOpen: no, canContinue: no, options: empty },
  Locs: { query: () => ({ name: () => ({ action: () => ({ within: () => ({ nearest: () => null }) }) }), where: () => ({ withinOf: () => ({ nearest: () => null }) }) }) },
  Npcs: {},
  Shop: { isOpen: no, close: async () => {} },
  Quests: { points: () => 100 },
  Game: { tile: () => pos, inCombat: () => inCombat, ingame: () => true, teleport: async () => false, openSideTab: async () => {} },
  Skills: { xp: () => 0, level: (s) => (s === "magic" ? magicLvl : 60), hpFraction: () => 1 },
  Equipment: { items: () => eq, contains: (name) => eq.some((i) => i.name === name) },
  Inventory: { items: () => inv, countById: (id) => inv.filter((i) => i.id === id).reduce((s, i) => s + (i.count ?? 1), 0), free: () => freeSlots },
  Bank: { isOpen: () => bankOpen, items: empty, close: async () => { bankOpen = false; } },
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

const { wildernessLevelOfTile } = await import("../src/core/abiHelpers.js");
const { normQuest } = await import("../src/data/quests.js");
const { BANKS_2004, SPELLBOOK_TELEPORTS, TELEPORT_JEWELRY } = await import("../src/data/world.js");
const { navigationMethods } = await import("../src/services/navigation/navigation.js");

const reset = (o = {}) => {
  pos = o.pos ?? new Tile(3200, 3200, 0);
  inv = o.inv ?? [];
  eq = o.eq ?? [];
  freeSlots = o.free ?? 20;
  inCombat = o.combat ?? false;
  magicLvl = o.magic ?? 70;
  bankOpen = false;
  quests = new Set((o.quests ?? []).map(normQuest));
};

const makeBot = (bankStock = new Map(), o = {}) => ({
  ...navigationMethods,
  bankStock,
  spellTeleFails: new Map(),
  navTelemetry: { spellTeleports: 0, jewelryTeleports: 0, lastSpellTeleport: null },
  settings: { bool: (k, d) => (k in (o.settings ?? {}) ? o.settings[k] : d), num: (_, d) => d, str: (_, d) => d },
  isQuestConfirmedComplete: (q) => quests.has(normQuest(q)),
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
  resolveNearestBank: () => o.bank ?? null,
  openBankReady: async () => true,
  closeBankAndSync: async () => {},
  withdrawSpellbookTeleportRunes: async () => true,
  withdrawLowestChargeJewelry: async () => true,
  castSpellbookTeleport: async () => true,
  rubTeleportJewelry: async () => true,
  log() {},
  recordError(w, e) { throw e; },
  ...o
});

test("Watchtower reqQuest matches normQuest and Trollheim Teleport matches r289", () => {
  assert.equal(SPELLBOOK_TELEPORTS.watchtower.reqQuest, normQuest("Watch Tower"));
  const th = SPELLBOOK_TELEPORTS.trollheim;
  assert.ok(th, "trollheim teleport missing");
  assert.equal(th.level, 61);
  assert.equal(th.reqQuest, normQuest("Eadgar's Ruse"));
  assert.equal(th.side, "east");
  assert.deepEqual({ x: th.tile.x, z: th.tile.z, level: th.tile.level }, { x: 2890, z: 3679, level: 0 });
  assert.deepEqual(th.runes, [{ id: 563, qty: 2 }, { id: 554, qty: 2, staffId: 1387 }]);
});

test("wildernessLevelOfTile follows the r289 border formula", () => {
  assert.equal(wildernessLevelOfTile(new Tile(3100, 3519, 0)), 0);
  assert.equal(wildernessLevelOfTile(new Tile(3100, 3520, 0)), 1);
  assert.equal(wildernessLevelOfTile(new Tile(3100, 3679, 0)), 20);
  assert.equal(wildernessLevelOfTile(new Tile(3100, 3680, 0)), 21);
  assert.equal(wildernessLevelOfTile(new Tile(3100, 3759, 0)), 30);
  assert.equal(wildernessLevelOfTile(new Tile(3100, 3760, 0)), 31);
});

test("Wilderness caps: spells/dueling/games stop at 20, glory stops at 30", () => {
  const fullInv = [
    { id: 563, count: 10 }, { id: 556, count: 20 }, { id: 554, count: 20 },
    { id: 1712, count: 1 }, { id: 2552, count: 1 }, { id: 3853, count: 1 }
  ];
  reset({ pos: new Tile(3100, 3680, 0), inv: fullInv }); // Wildy 21
  const b = makeBot();
  assert.equal(b.bestSpellbookTeleportFor(BANKS_2004.varrockWest.tile, true), null);
  const jew21 = b.bestJewelryTeleportFor(BANKS_2004.edgeville.tile, true);
  assert.equal(jew21?.familyKey, "glory");
  assert.equal(b.bestJewelryTeleportFor(BANKS_2004.alKharid.tile, true)?.familyKey, "glory");

  reset({ pos: new Tile(3100, 3760, 0), inv: fullInv }); // Wildy 31
  assert.equal(b.bestJewelryTeleportFor(BANKS_2004.edgeville.tile, true), null);
  assert.equal(b.bestAnyTeleportFor(BANKS_2004.edgeville.tile, true), null);
});

test("fragile r289 items (Karamjan rum, plague sample) block all teleports", () => {
  for (const fragileId of [431, 418]) {
    reset({ pos: new Tile(3200, 3200, 0), inv: [{ id: fragileId, count: 1 }, { id: 1712, count: 1 }, { id: 563, count: 5 }, { id: 556, count: 10 }, { id: 554, count: 5 }] });
    const b = makeBot();
    assert.equal(b.bestAnyTeleportFor(BANKS_2004.edgeville.tile, true), null);
    assert.equal(b.canCastSpellbookTeleport(SPELLBOOK_TELEPORTS.varrock, true), false);
  }
});

test("elemental battlestaves satisfy spellbook rune requirements", () => {
  reset({
    pos: new Tile(3200, 3200, 0),
    inv: [{ id: 563, count: 4 }],
    eq: [{ id: 1393, name: "Fire battlestaff" }],
    quests: ["Eadgar's Ruse"]
  });
  const b = makeBot();
  assert.equal(b.canCastSpellbookTeleport(SPELLBOOK_TELEPORTS.trollheim, true), true);
  assert.equal(b.canCastSpellbookTeleport(SPELLBOOK_TELEPORTS.falador, true), false);
});

test("cost model prefers post-Heroes Glory over Law-heavy spell on close distances, but spell when much closer", () => {
  reset({
    pos: new Tile(3222, 3218, 0),
    inv: [{ id: 1712, count: 1 }, { id: 563, count: 10 }, { id: 556, count: 20 }, { id: 554, count: 10 }],
    quests: ["Heroes' Quest", "Eadgar's Ruse"]
  });
  const b = makeBot();
  // Edgeville is right on Glory; Al Kharid is right on Glory too
  const nearEdge = b.bestAnyTeleportFor(new Tile(3087, 3496, 0), true);
  assert.equal(nearEdge?.kind, "jewelry");
  assert.equal(nearEdge?.familyKey, "glory");
  // Varrock West vs Glory (Edgeville is ~130 tiles away; Varrock teleport is ~30 tiles -> spell wins)
  const varrock = b.bestAnyTeleportFor(BANKS_2004.varrockWest.tile, true);
  assert.equal(varrock?.kind, "spell");
  assert.equal(varrock?.spellKey, "varrock");
  // Trollheim beats Glory Edgeville by > 150 tiles
  const troll = b.bestAnyTeleportFor(new Tile(2890, 3679, 0), true);
  assert.equal(troll?.kind, "spell");
  assert.equal(troll?.spellKey, "trollheim");
  // Watchtower unlocked once "Watch Tower" is complete (with earth runes)
  reset({
    pos: new Tile(2725, 3491, 0),
    inv: [{ id: 563, count: 4 }, { id: 557, count: 4 }],
    quests: ["Watch Tower"]
  });
  const wt = b.bestAnyTeleportFor(BANKS_2004.yanille.tile, true);
  assert.equal(wt?.kind, "spell");
  assert.equal(wt?.spellKey, "watchtower");
});

test("safeWalkNear pre-fetches teleport from a nearby bank on long same-side trips only", async () => {
  const actions = [];
  reset({ pos: new Tile(3200, 3220, 0), inv: [], free: 10 });
  const bank = { name: "Draynor bank", tile: new Tile(3205, 3220, 0) };
  const b = makeBot(new Map([[1706, 1]]), {
    bank,
    withdrawLowestChargeJewelry: async (fam) => { actions.push(["withdraw", fam]); return true; },
    rubTeleportJewelry: async (fam, dest) => { actions.push(["rub", fam, dest]); return true; }
  });
  await b.safeWalkNear(BANKS_2004.edgeville.tile, 2, "Edgeville");
  assert.deepEqual(actions, [["withdraw", "glory"], ["rub", "glory", "edgeville"]]);

  // Too little free space -> skip bank pre-fetch
  actions.length = 0;
  reset({ pos: new Tile(3200, 3220, 0), inv: [], free: 1 });
  await b.safeWalkNear(BANKS_2004.edgeville.tile, 2, "Edgeville");
  assert.deepEqual(actions, []);

  // Short trip -> skip bank pre-fetch
  actions.length = 0;
  reset({ pos: new Tile(3200, 3220, 0), inv: [], free: 10 });
  await b.safeWalkNear(new Tile(3220, 3260, 0), 2, "Lumbridge farm");
  assert.deepEqual(actions, []);
});

test("lowest-charge jewelry is preferred before fresh pieces", () => {
  reset({ pos: new Tile(3200, 3200, 0), inv: [{ id: 1712, count: 1 }, { id: 1706, count: 1 }, { id: 2552, count: 1 }, { id: 2566, count: 1 }] });
  const b = makeBot();
  assert.equal(b.findHeldTeleportItem("glory")?.id, 1706);
  assert.equal(b.findHeldTeleportItem("dueling")?.id, 2566);
});
