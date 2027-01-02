// node --test tests/r78-combat-overhaul-p1-p2.mjs
// Offline tests for Combat Overhaul Phase 1 (bug fixes & data) + Phase 2 (tiered food, dynamic eat, prayer, retreat).
import test from "node:test";
import assert from "node:assert/strict";

class Tile {
  constructor(x, z, level = 0) {
    this.x = x;
    this.z = z;
    this.level = level;
  }
}

let W;
const reset = (opts = {}) => {
  W = {
    tile: opts.tile ?? new Tile(2654, 3308, 0),
    inv: (opts.inv ?? []).map((x) => ({ ...x })),
    eq: (opts.eq ?? []).map((x) => ({ ...x })),
    bank: new Map(Object.entries(opts.bank ?? {}).map(([k, v]) => [Number(k), v])),
    bankOpen: opts.bankOpen ?? false,
    hp: opts.hp ?? 1,
    maxHp: opts.maxHp ?? 60,
    cookLvl: opts.cookLvl ?? 1,
    inCombat: opts.inCombat ?? false,
    prayPts: opts.prayPts ?? 50,
    prayMax: opts.prayMax ?? 50,
    prayActive: new Set(),
    prayCleared: 0,
    withdrawn: [],
    unequipped: [],
    eaten: [],
    combatMode: null,
    teleported: []
  };
};

const NAMES = {
  315: "Shrimps", 329: "Salmon", 333: "Trout", 361: "Tuna", 365: "Bass",
  373: "Swordfish", 379: "Lobster", 383: "Raw shark", 385: "Shark",
  391: "Manta ray", 397: "Sea turtle", 995: "Coins", 1333: "Rune scimitar",
  1973: "Chocolate bar", 2434: "Prayer potion(4)", 317: "Raw shrimps"
};

const itemView = (i) => ({
  id: i.id,
  count: i.count ?? 1,
  name: i.name ?? NAMES[i.id] ?? `Item${i.id}`,
  ops: () => [],
  actions: () => ["Eat", "Drink"],
  interact: async (act) => {
    if (act === "Eat" || act === "Drink") {
      W.eaten.push(i.id);
      const idx = W.inv.indexOf(i);
      if (idx >= 0) W.inv.splice(idx, 1);
      return true;
    }
    return true;
  }
});

globalThis.__rs2b0t = {
  apiVersion: 1,
  Tile,
  Game: {
    tile: () => W.tile,
    ingame: () => true,
    inCombat: () => W.inCombat,
    tick: () => 1,
    combatStyles: () => [{ mode: 0, label: "Accurate" }, { mode: 1, label: "Rapid" }, { mode: 2, label: "Longrange" }],
    setCombatMode: (m) => { W.combatMode = m; return true; },
    setCombatStyle: () => true
  },
  Skills: {
    level: (s) => (s === "hitpoints" ? W.maxHp : s === "cooking" ? W.cookLvl : s === "prayer" ? W.prayMax : 50),
    effective: (s) => (s === "hitpoints" ? Math.round(W.maxHp * W.hp) : 50),
    xp: () => 100000,
    hpFraction: () => W.hp
  },
  Prayer: {
    points: () => W.prayPts,
    max: () => W.prayMax,
    full: () => W.prayPts >= W.prayMax,
    available: () => W.prayMax >= 43,
    active: (nm) => W.prayActive.has(nm),
    set: async (nm, on) => { if (on) W.prayActive.add(nm); else W.prayActive.delete(nm); return true; },
    clear: async () => { W.prayActive.clear(); W.prayCleared++; }
  },
  Inventory: {
    items: () => W.inv.map(itemView),
    countById: (id) => W.inv.filter((i) => i.id === id).reduce((s, i) => s + (i.count ?? 1), 0),
    free: () => 28 - W.inv.length,
    used: () => W.inv.length,
    isFull: () => W.inv.length >= 28
  },
  Equipment: {
    items: () => W.eq.map(itemView),
    contains: (nm) => W.eq.some((e) => (NAMES[e.id] ?? "").toLowerCase() === nm.toLowerCase()),
    unequip: async (nm) => { W.unequipped.push(nm); return true; }
  },
  Bank: {
    isOpen: () => W.bankOpen,
    items: () => [...W.bank].filter(([, c]) => c > 0).map(([id, count]) => itemView({ id, count })),
    waitReady: async () => true,
    close: async () => { W.bankOpen = false; },
    withdraw: async (nm, op) => {
      const id = Number(Object.keys(NAMES).find((k) => NAMES[k].toLowerCase() === nm.toLowerCase()));
      const avail = W.bank.get(id) ?? 0;
      const qty = Math.min(avail, /all/i.test(String(op)) ? avail : (Number(String(op).match(/\d+/)?.[0]) || 1));
      if (qty <= 0) return false;
      W.bank.set(id, avail - qty);
      for (let k = 0; k < qty; k++) W.inv.push({ id, count: 1 });
      W.withdrawn.push([nm, qty]);
      return true;
    },
    withdrawX: async (nm, qty) => {
      const id = Number(Object.keys(NAMES).find((k) => NAMES[k].toLowerCase() === nm.toLowerCase()));
      const take = Math.min(qty, W.bank.get(id) ?? 0);
      if (take <= 0) return false;
      W.bank.set(id, (W.bank.get(id) ?? 0) - take);
      for (let k = 0; k < take; k++) W.inv.push({ id, count: 1 });
      W.withdrawn.push([nm, take]);
      return true;
    },
    withdrawById: async (id, qty) => {
      const take = Math.min(qty, W.bank.get(id) ?? 0);
      if (take <= 0) return false;
      W.bank.set(id, (W.bank.get(id) ?? 0) - take);
      W.inv.push({ id, count: 1 });
      W.withdrawn.push([NAMES[id] ?? id, take]);
      return true;
    }
  },
  Locs: { query: () => ({ withinOf: () => ({ nearest: () => null }), where: () => ({ withinOf: () => ({ nearest: () => null }) }) }) },
  Npcs: { query: () => ({ within: () => ({ nearest: () => null }) }) },
  GroundItems: { query: () => ({ withinOf: () => ({ where: () => ({ nearest: () => null }) }) }) },
  ChatDialog: { isOpen: () => false },
  Shop: { isOpen: () => false },
  Trade: { active: () => false },
  Execution: { delayTicks: async () => {}, delayUntil: async (f) => !!f(), delay: async () => {} },
  Traversal: { walkTo: async () => true, walkResilient: async () => true },
  Reachability: { canReach: () => true, canStep: () => true, walkable: () => true, probeable: () => true },
  Players: { query: () => ({ within: () => ({ results: () => [] }) }) },
  Quests: { points: () => 0, isComplete: () => false },
  SettingsStore: { onChange: () => () => {} },
  events: { on: () => () => {} },
  LoopingBot: class {},
  defineBot: (x) => x,
  depositAllExcept: (keep) => (i) => !keep.some((x) => x.toLowerCase() === i.name.toLowerCase()),
  withdrawOp: () => null,
  ENT_NPC_IDS: [], WHIRLPOOL_IDS: [], GAS_ROCK_IDS: [], BANK_LOCATIONS: [], PICKAXES: [], AXES: []
};

const { ITEM_NAMES, FOOD_PREF, FOOD_SET, FOOD_RANK, FOOD_HEAL, foodHealOf, isStackableItemId } = await import("../src/data/items.js");
const { CRYSTAL_CHEST, HERBLORE_SECONDARY_SOURCES, PRAYER_ALTARS } = await import("../src/data/world.js");
const { COMBAT_TIERS } = await import("../src/data/combat.js");
const { upkeepMethods } = await import("../src/core/upkeep.js");
const { combatCannonMethods } = await import("../src/activities/combat/combatCannon.js");
const { qmDeliveryMethods } = await import("../src/mesh/quartermaster/qmDelivery.js");

test("Phase 1 data foundations: ITEM_NAMES, r289 quirks, Crystal Chest, white_berries, stackables", () => {
  assert.equal(ITEM_NAMES[4], "Ammo mould");
  assert.equal(ITEM_NAMES[995], "Coins");
  assert.equal(ITEM_NAMES[379], "Lobster");
  assert.equal(ITEM_NAMES[385], "Shark");
  assert.equal(ITEM_NAMES[391], "Manta ray");
  assert.equal(ITEM_NAMES[397], "Sea turtle");
  assert.equal(ITEM_NAMES[1891], "Cake");
  assert.equal(ITEM_NAMES[2303], "1/2pineapple pizza");
  assert.equal(FOOD_SET.has("chocolate bar"), false, "Chocolate bar must not be treated as combat food");
  assert.equal(FOOD_SET.has("burnt pie"), false);
  assert.ok(FOOD_RANK.get("manta ray") < FOOD_RANK.get("shark"));
  assert.ok(FOOD_RANK.get("bass") < FOOD_RANK.get("lobster"));
  assert.equal(foodHealOf("Shark")?.heal, 20);
  assert.equal(FOOD_HEAL["1/2pineapple pizza"].heal, 11);
  assert.equal(isStackableItemId(1333), false, "Rune scimitar is NOT stackable");
  assert.equal(isStackableItemId(563), true, "Law rune IS stackable");
  assert.equal(isStackableItemId(892), true, "Rune arrow IS stackable");
  assert.ok(CRYSTAL_CHEST.rewardOrder.includes("runite bar"));
  assert.equal(CRYSTAL_CHEST.rewardOrder.includes("rune bar"), false);
  const wb = HERBLORE_SECONDARY_SOURCES.find((s) => s.id === "white_berries");
  assert.equal(wb.bankName, "Edgeville bank");
  assert.ok(PRAYER_ALTARS.length >= 3);
  assert.ok(COMBAT_TIERS.every((t) => (t.maxHit ?? 0) > 0));
});

test("foodCount subtracts fleetStock, effectiveFoodCount filters heal, and worstHeldFood picks lowest", () => {
  reset({ inv: [{ id: 385, count: 1 }, { id: 315, count: 1 }], bank: { 379: 30, 315: 20 } });
  const bot = {
    ...upkeepMethods,
    idNames: new Map(),
    questReserved: new Map(),
    fleetStock: new Map([[379, 25]]),
    cachedBankOnly: new Map(W.bank),
    usableStockMap: () => new Map([[379, 30], [315, 20]])
  };
  assert.equal(bot.foodCount(), 25, "must subtract 25 fleetStock lobsters leaving 5 lobsters + 20 shrimps");
  assert.equal(bot.effectiveFoodCount(12), 5, "only 5 lobsters meet minHeal=12");
  assert.equal(bot.worstHeldFood()?.id, 315, "worstHeldFood must pick Shrimps, not Shark");
  assert.equal(bot.heldFood()?.id, 385, "heldFood still picks Shark");
});

test("withdrawFood supports risk-based tiering and allowRawFallback honors Cooking level", async () => {
  reset({ bankOpen: true, bank: { 385: 10, 379: 10, 333: 10 }, maxHp: 60 });
  const bot = {
    ...upkeepMethods,
    questDeaths: new Map(),
    activeJob: { type: "combat" },
    unreservedBankCountByName: (nm) => {
      const id = Number(Object.keys(NAMES).find((k) => NAMES[k].toLowerCase() === nm.toLowerCase()));
      return W.bank.get(id) ?? 0;
    }
  };
  // Low monster maxHit (4 -> targetHeal = 6): picks Trout (7) before Lobster (12) or Shark (20)!
  await bot.withdrawFood(5, { monsterMaxHit: 4 });
  assert.deepEqual(W.withdrawn, [["Trout", 5]]);

  // Raw fallback at Cooking 1 skips Raw shark (80) and takes Raw shrimps (1)
  reset({ bankOpen: true, cookLvl: 1, bank: { 383: 10, 317: 5 } });
  await bot.withdrawFood(5, { allowRawFallback: true });
  assert.deepEqual(W.withdrawn, [["Raw shrimps", 5]]);
});

test("dynamicEatThreshold scales up for multi/poison/high maxHit and caps anti-overheal on weak mobs", () => {
  reset({ maxHp: 60, inv: [{ id: 385, count: 1 }] });
  const bot = {
    ...upkeepMethods,
    settings: { num: () => 60 },
    heldFood: () => ({ id: 385, name: "Shark" })
  };
  const weak = bot.dynamicEatThreshold({ maxHit: 1, heal: 20 });
  const risky = bot.dynamicEatThreshold({ maxHit: 17, heal: 20, multiCount: 2, poison: true });
  assert.ok(risky > weak, `expected risky (${risky}) > weak (${weak})`);
  assert.ok(risky >= 0.75, "high maxHit + multi + poison must eat defensively high");
});

test("resupplyItems sorts food by FOOD_RANK descending instead of raw bank stack count", () => {
  reset({ bank: { 315: 500, 379: 30, 385: 25 } });
  const bot = {
    ...qmDeliveryMethods,
    idNames: new Map(),
    cachedBankOnly: new Map(W.bank)
  };
  const rows = bot.resupplyItems({ items: [], food: 5 });
  assert.equal(rows[0].id, 385, "must pick Shark over 500 Shrimps");
  assert.equal(rows[0].qty, 5);
});

test("Magic style returns magic robe candidates (no melee armor), manages Prayer, and emergencyRetreat teleports safely", async () => {
  reset({ hp: 0.25, inCombat: true, prayPts: 40, prayMax: 50, inv: [{ id: 2434, count: 1 }] });
  const settings = { useProtectionPrayers: true, usePrayerPotions: true };
  const bot = {
    ...combatCannonMethods,
    settings: { bool: (k, d) => (k in settings ? settings[k] : d), num: (k, d) => d },
    log: () => {},
    bestAnyTeleportFor: (dest, heldOnly, opts) => {
      assert.equal(heldOnly, true);
      assert.equal(opts.emergency, true);
      return { kind: "spell", spellKey: "varrock", spell: { label: "Varrock" } };
    },
    castSpellbookTeleport: async (k) => { W.teleported.push(k); return true; }
  };
  const magicBody = bot.combatSlotCandidates("body", "magic");
  assert.ok(magicBody.some((b) => b.name === "Wizards robe"), "Magic body uses Wizard robes");
  assert.ok(!magicBody.some((b) => /platebody|chainbody/i.test(b.name)), "Magic body excludes melee armor");
  assert.equal(await bot.manageCombatPrayer("melee", { maxHit: 11 }), true);
  assert.equal(W.prayActive.has("Protect from Melee"), true);
  assert.equal(await bot.emergencyRetreat({}, "Fire giant", { maxHit: 11 }), true);
  assert.deepEqual(W.teleported, ["varrock"]);
  assert.ok(W.prayCleared >= 1);
  assert.ok(FOOD_PREF.length >= 40);
});
