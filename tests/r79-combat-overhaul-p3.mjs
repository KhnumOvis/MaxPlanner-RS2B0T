// node --test tests/r79-combat-overhaul-p3.mjs
// Offline tests for Combat Overhaul Phase 3: unified value-priority loot scorer, questGoal rare drops,
// unreachable-drop cooldown, bone burying & worst-food slot clearing, Fire Giant east-room bounds,
// Hill Giant herbs, and Herblore delegate pairs (Lantadyme / Dragon scale dust / Chocolate dust).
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
    tile: opts.tile ?? new Tile(2575, 9893, 0),
    inv: (opts.inv ?? []).map((x) => ({ ...x })),
    ground: (opts.ground ?? []).map((g) => ({ ...g })),
    inCombat: opts.inCombat ?? false,
    hp: opts.hp ?? 1,
    eaten: [],
    buried: [],
    taken: [],
    takeReturns: opts.takeReturns ?? true,
    takeAdds: opts.takeAdds ?? true
  };
};

const NAMES = {
  225: "Limpwurt root", 241: "Dragon scale dust", 243: "Blue dragon scale",
  315: "Shrimps", 385: "Shark", 526: "Bones", 532: "Big bones",
  561: "Nature rune", 884: "Iron arrow", 985: "Half of a key",
  995: "Coins", 1149: "Dragon med helm", 1249: "Dragon spear",
  1333: "Rune scimitar", 1440: "Earth talisman", 1442: "Fire talisman",
  1623: "Uncut sapphire", 199: "Herb", 2366: "Shield left half",
  2481: "Lantadyme", 2714: "Casket"
};

const itemView = (i) => ({
  id: i.id,
  count: i.count ?? 1,
  name: i.name ?? NAMES[i.id] ?? `Item${i.id}`,
  ops: () => [],
  actions: () => ["Eat", "Bury"],
  interact: async (act) => {
    if (act === "Eat") {
      W.eaten.push(i.id);
      const idx = W.inv.indexOf(i);
      if (idx >= 0) W.inv.splice(idx, 1);
      return true;
    }
    if (act === "Bury") {
      W.buried.push(i.id);
      const idx = W.inv.indexOf(i);
      if (idx >= 0) W.inv.splice(idx, 1);
      return true;
    }
    return true;
  }
});

const groundView = (g) => ({
  id: g.id,
  name: g.name ?? NAMES[g.id] ?? `Item${g.id}`,
  tile: () => g.tile,
  interact: async (act) => {
    if (act === "Take") {
      W.taken.push(g.id);
      if (!W.takeReturns) return false;
      if (W.takeAdds) {
        W.inv.push({ id: g.id, count: 1, name: g.name ?? NAMES[g.id] });
        const idx = W.ground.indexOf(g);
        if (idx >= 0) W.ground.splice(idx, 1);
      }
      return true;
    }
    return false;
  }
});

const makeGroundQuery = () => {
  let list = W.ground.slice();
  const q = {
    withinOf: (center, r) => {
      list = list.filter((g) => Math.max(Math.abs(g.tile.x - center.x), Math.abs(g.tile.z - center.z)) <= r);
      return q;
    },
    where: (fn) => {
      list = list.filter((g) => fn(groundView(g)));
      return q;
    },
    results: () => list.map(groundView),
    nearest: () => (list[0] ? groundView(list[0]) : null)
  };
  return q;
};

globalThis.__rs2b0t = {
  apiVersion: 1,
  Tile,
  Game: {
    tile: () => W.tile,
    ingame: () => true,
    inCombat: () => W.inCombat,
    tick: () => 1,
    setCombatStyle: () => true,
    combatStyles: () => [],
    setCombatMode: () => true
  },
  Skills: {
    level: () => 70,
    effective: () => 70,
    xp: () => 500000,
    hpFraction: () => W.hp
  },
  Prayer: {
    points: () => 50,
    max: () => 50,
    available: () => true,
    active: () => false,
    set: async () => true,
    clear: async () => {}
  },
  Inventory: {
    items: () => W.inv.map(itemView),
    countById: (id) => W.inv.filter((i) => i.id === id).reduce((s, i) => s + (i.count ?? 1), 0),
    free: () => Math.max(0, 28 - W.inv.length),
    used: () => W.inv.length,
    isFull: () => W.inv.length >= 28
  },
  Equipment: { items: () => [], contains: () => false },
  Bank: { isOpen: () => false, items: () => [], close: async () => {} },
  ChatDialog: { isOpen: () => false },
  GroundItems: { query: makeGroundQuery },
  Locs: { query: () => ({ name: () => ({ withinOf: () => ({ nearest: () => null }) }), withinOf: () => ({ nearest: () => null }), results: () => [] }) },
  Npcs: {
    query: () => {
      const q = {
        name: () => q,
        withinOf: () => q,
        within: () => q,
        action: () => q,
        where: () => q,
        results: () => [],
        nearest: () => null
      };
      return q;
    }
  },
  Special: { energy: () => 0, armed: () => false },
  Trade: { active: () => false },
  Execution: {
    delayTicks: async () => {},
    delayUntil: async (fn) => !!fn(),
    delayMs: async () => {}
  }
};

const { HERBLORE_DELEGATE_PAIRS, ITEM_NAMES, lcName, lootPriorityScore, pickBestLoot } = await import("../src/data/items.js");
const { COMBAT_TIERS } = await import("../src/data/combat.js");
const { HERBLORE_SECONDARY_SOURCES, PVM_CAMPS } = await import("../src/data/world.js");
const { combatCannonMethods } = await import("../src/activities/combat/combatCannon.js");
const { pvmCampMethods } = await import("../src/activities/combat/pvmCamps.js");
const { runecraftMethods } = await import("../src/activities/skills/runecraft.js");
const { upkeepMethods } = await import("../src/core/upkeep.js");

const makeBot = () => {
  const bot = {
    status: "",
    logs: [],
    poisonedUntil: 0,
    settings: {
      num: (_k, d) => d,
      bool: (_k, d) => d,
      str: (_k, d) => d
    },
    log: (m) => bot.logs.push(m),
    recordError: (_w, err) => { throw err; },
    isClueLikeItem: (id, name) => /^clue scroll|^casket$/i.test(lcName(name)) || id === 2714,
    turnsBackFromFight: async () => false,
    leaveFightForQm: () => false,
    tryArmCombatSpecial: async () => false,
    maybeDrinkCombatPotions: async () => {},
    resolveEffectiveMeleeStyle: () => "strength",
    readyToStrike: async () => true,
    checkJobSkillGoal: () => null,
    meleeXp: () => 500000
  };
  Object.assign(bot, upkeepMethods, combatCannonMethods, pvmCampMethods, runecraftMethods);
  return bot;
};

test("Phase 3: value-priority loot scorer ordering & tie-breaking", () => {
  const allow = new Set(["big bones", "coins", "nature rune", "herb", "uncut sapphire", "rune scimitar", "dragon spear"]);
  const s = (id, name, opts = {}) => lootPriorityScore({ id, name }, { allowSet: allow, ...opts });
  assert.equal(s(1333, "Rune scimitar", { huntId: 1333 }), 100);
  assert.equal(s(1442, "Fire talisman", { targetTalismanId: 1442 }), 100);
  assert.equal(s(1249, "Dragon spear"), 90);
  assert.equal(s(1149, "Dragon med helm"), 90);
  assert.equal(s(2366, "Shield left half"), 90);
  assert.equal(s(985, "Half of a key"), 90);
  assert.equal(s(1631, "Uncut dragonstone"), 90);
  assert.equal(s(2714, "Casket"), 90);
  assert.equal(s(1440, "Earth talisman"), 80);
  assert.equal(s(199, "Herb"), 65);
  assert.equal(s(225, "Limpwurt root"), 65);
  assert.equal(s(243, "Blue dragon scale"), 65);
  assert.equal(s(1333, "Rune scimitar"), 55);
  assert.equal(s(1623, "Uncut sapphire"), 45);
  assert.equal(s(561, "Nature rune"), 40);
  assert.equal(s(995, "Coins"), 30);
  assert.equal(s(532, "Big bones"), 15);
  assert.equal(s(9999, "Bronze dagger"), 0);

  // Closer bones must NOT beat farther Dragon spear or Rune scimitar
  const picked = pickBestLoot([
    { id: 532, name: "Big bones", tile: () => new Tile(2575, 9893, 0) },
    { id: 1333, name: "Rune scimitar", tile: () => new Tile(2578, 9893, 0) },
    { id: 1249, name: "Dragon spear", tile: () => new Tile(2582, 9893, 0) }
  ], { allowSet: allow, origin: new Tile(2575, 9893, 0) });
  assert.equal(picked.item.id, 1249);
  assert.equal(picked.score, 90);

  // Tie-break by distance
  const herbTie = pickBestLoot([
    { id: 199, name: "Herb", tile: () => new Tile(2580, 9893, 0) },
    { id: 225, name: "Limpwurt root", tile: () => new Tile(2576, 9893, 0) }
  ], { allowSet: allow, origin: new Tile(2575, 9893, 0) });
  assert.equal(herbTie.item.id, 225);
});

test("Phase 3: combatLoot preserves rare drops, herbs & arrows during job.questGoal", () => {
  reset({
    tile: new Tile(3168, 3329, 0),
    ground: [
      { id: 526, name: "Bones", tile: new Tile(3168, 3329, 0) },
      { id: 995, name: "Coins", tile: new Tile(3168, 3330, 0) },
      { id: 1249, name: "Dragon spear", tile: new Tile(3170, 3329, 0) }
    ]
  });
  const bot = makeBot();
  const job = {
    questGoal: { quest: "Waterfall Quest" },
    arrowId: 884,
    tier: { anchor: new Tile(3168, 3329, 0), radius: 12, loot: ["Bones", "Coins"] }
  };
  assert.equal(bot.combatLoot(job).item.id, 1249);

  // Without rare drop, questGoal skips bones & coins
  reset({
    tile: new Tile(3168, 3329, 0),
    ground: [
      { id: 526, name: "Bones", tile: new Tile(3168, 3329, 0) },
      { id: 995, name: "Coins", tile: new Tile(3168, 3330, 0) }
    ]
  });
  assert.equal(bot.combatLoot(job), null);

  // Own arrows & herbs still picked up during questGoal
  W.ground.push({ id: 199, name: "Herb", tile: new Tile(3169, 3329, 0) });
  assert.equal(bot.combatLoot(job).item.id, 199);
  W.ground.pop();
  W.ground.push({ id: 884, name: "Iron arrow", tile: new Tile(3169, 3329, 0) });
  assert.equal(bot.combatLoot(job).item.id, 884);
});

test("Phase 3: unreachable-drop cooldown retries once then cools down for 30s", () => {
  reset();
  const bot = makeBot();
  const bad = { id: 1249, name: "Dragon spear", tile: () => new Tile(2580, 9890, 0) };
  const good = { id: 1333, name: "Rune scimitar", tile: () => new Tile(2576, 9893, 0) };
  const t0 = 1_000_000;

  assert.equal(bot.isLootCoolingDown(bad, t0), false);
  bot.noteLootUnreachable(bad, t0);
  // 1st fail retries immediately on next tick
  assert.equal(bot.isLootCoolingDown(bad, t0 + 100), false);
  bot.noteLootUnreachable(bad, t0 + 1000);
  // 2nd consecutive fail activates 30s cooldown
  assert.equal(bot.isLootCoolingDown(bad, t0 + 2000), true);
  const next = pickBestLoot([bad, good], { skip: (g) => bot.isLootCoolingDown(g, t0 + 2000) });
  assert.equal(next.item.id, 1333);
  // Cooldown expires after 30s
  assert.equal(bot.isLootCoolingDown(bad, t0 + 32000), false);
  // Clearing resets it
  bot.clearLootCooldown(bad);
  assert.equal(bot.isLootCoolingDown(bad, t0 + 2000), false);
});

test("Phase 3: ITEM_NAMES, HERBLORE_DELEGATE_PAIRS, HERBLORE_SECONDARY_SOURCES & camp loot lists", () => {
  assert.equal(ITEM_NAMES[1249], "Dragon spear");
  assert.equal(ITEM_NAMES[2366], "Shield left half");

  const lant = HERBLORE_DELEGATE_PAIRS.find((p) => p.herbId === 2481);
  assert.ok(lant, "Lantadyme pair present");
  assert.equal(lant.unfId, 2483);
  assert.equal(lant.secId, 241);
  assert.equal(lant.requiresBankItem, 243);

  const energy = HERBLORE_DELEGATE_PAIRS.find((p) => p.secId === 1975);
  assert.ok(energy, "Chocolate dust pair present");
  assert.equal(energy.herbId, 255);
  assert.equal(energy.unfId, 97);

  const dustSrc = HERBLORE_SECONDARY_SOURCES.find((s) => s.itemId === 241 && s.mode === "bank_grind");
  assert.ok(dustSrc, "dragon_scale_dust bank_grind source present");
  assert.equal(dustSrc.grindFromId, 243);

  assert.ok(PVM_CAMPS.hillgiant.loot.includes("herb"), "Hill Giants loot includes herb");
  assert.ok(PVM_CAMPS.firegiant.loot.includes("dragon spear"));
  assert.ok(PVM_CAMPS.firegiant.loot.includes("rune spear"));
  assert.ok(PVM_CAMPS.firegiant.loot.includes("uncut dragonstone"));
  assert.ok(PVM_CAMPS.brimdemon.loot.includes("dragon spear"));
  assert.ok(PVM_CAMPS.brimfire.loot.includes("dragon spear"));
  assert.ok(COMBAT_TIERS.find((t) => t.name === "Moss giants").loot.includes("Herb"));
  assert.ok(COMBAT_TIERS.find((t) => t.name === "Zanaris Otherworldly Beings").loot.includes("Herb"));
});

test("Phase 3: Fire Giant east-room clamp includes crate alcove & excludes locked doorway", async () => {
  const bot = makeBot();
  const job = {
    campKey: "firegiant",
    phase: "fight",
    spotTile: PVM_CAMPS.firegiant.meleeAnchor,
    styleAt: Date.now()
  };

  // Drop in eastern alcove (2589, 9888) — previously missed by x <= 2586
  reset({
    tile: new Tile(2575, 9893, 0),
    ground: [
      { id: 1249, name: "Dragon spear", tile: new Tile(2589, 9888, 0) }
    ]
  });
  bot.activeJob = job;
  await bot.runPvMCampJob();
  assert.deepEqual(W.taken, [1249], "looted drop at (2589, 9888) in east room");

  // Drop behind locked door (2568, 9893) must still be ignored
  reset({
    tile: new Tile(2575, 9893, 0),
    ground: [
      { id: 1249, name: "Dragon spear", tile: new Tile(2568, 9893, 0) }
    ]
  });
  bot.activeJob = { ...job, phase: "fight", styleAt: Date.now() };
  await bot.runPvMCampJob();
  assert.deepEqual(W.taken, [], "ignored drop behind locked door at (2568, 9893)");
});

test("Phase 3: PvM camp full-pack buries bones first, then eats worst food only for valuable drops", async () => {
  const bot = makeBot();
  const fullWithBone = Array.from({ length: 25 }, () => ({ id: 385, name: "Shark" }));
  fullWithBone.push({ id: 315, name: "Shrimps" }, { id: 532, name: "Big bones" }, { id: 1333, name: "Rune scimitar" });

  reset({
    tile: new Tile(2575, 9893, 0),
    inv: fullWithBone,
    ground: [{ id: 1249, name: "Dragon spear", tile: new Tile(2575, 9893, 0) }]
  });
  bot.activeJob = { campKey: "firegiant", phase: "fight", spotTile: PVM_CAMPS.firegiant.meleeAnchor, styleAt: Date.now() };
  await bot.runPvMCampJob();
  assert.deepEqual(W.buried, [532], "buried Big bones before touching food");
  assert.deepEqual(W.eaten, [], "did not eat food when bone slot was available");

  // No bones -> eats worstHeldFood (Shrimps, NOT Shark)
  const fullNoBone = Array.from({ length: 26 }, () => ({ id: 385, name: "Shark" }));
  fullNoBone.push({ id: 315, name: "Shrimps" }, { id: 1333, name: "Rune scimitar" });
  reset({
    tile: new Tile(2575, 9893, 0),
    inv: fullNoBone,
    ground: [{ id: 1249, name: "Dragon spear", tile: new Tile(2575, 9893, 0) }]
  });
  bot.activeJob = { campKey: "firegiant", phase: "fight", spotTile: PVM_CAMPS.firegiant.meleeAnchor, styleAt: Date.now() };
  await bot.runPvMCampJob();
  assert.deepEqual(W.eaten, [315], "ate Shrimps instead of Shark for Dragon spear");

  // Only Big bones on ground (score 15 < 35) -> must NOT eat food
  reset({
    tile: new Tile(2575, 9893, 0),
    inv: fullNoBone,
    ground: [{ id: 532, name: "Big bones", tile: new Tile(2575, 9893, 0) }]
  });
  bot.activeJob = { campKey: "firegiant", phase: "fight", spotTile: PVM_CAMPS.firegiant.meleeAnchor, styleAt: Date.now() };
  await bot.runPvMCampJob();
  assert.deepEqual(W.eaten, [], "did not waste food to pick up Big bones");
});

test("Phase 3: talisman hunt prioritizes target talisman and eats worst food when full", async () => {
  const bot = makeBot();
  const inv = Array.from({ length: 26 }, () => ({ id: 385, name: "Shark" }));
  inv.push({ id: 315, name: "Shrimps" }); // 27/28 (1 free slot)
  reset({
    tile: new Tile(3168, 3329, 0),
    inv,
    ground: [
      { id: 1440, name: "Earth talisman", tile: new Tile(3168, 3329, 0) },
      { id: 199, name: "Herb", tile: new Tile(3168, 3329, 0) },
      { id: 1442, name: "Fire talisman", tile: new Tile(3170, 3329, 0) }
    ]
  });
  bot.activeJob = {
    talismanId: 1442,
    phase: "fight",
    startedAt: Date.now(),
    tries: 0,
    styleAt: Date.now(),
    spot: { label: "test spot", tile: new Tile(3168, 3329, 0), radius: 10, npc: "Al-Kharid warrior", food: true }
  };
  await bot.runTalismanHuntJob();
  assert.deepEqual(W.taken, [1442], "target talisman picked over closer herb & other talisman");

  // With 1 free slot and no target talisman, ignores unrelated talismans & herbs
  reset({
    tile: new Tile(3168, 3329, 0),
    inv,
    ground: [
      { id: 1440, name: "Earth talisman", tile: new Tile(3168, 3329, 0) },
      { id: 199, name: "Herb", tile: new Tile(3168, 3329, 0) }
    ]
  });
  await bot.runTalismanHuntJob();
  assert.deepEqual(W.taken, [], "last slot preserved against unrelated talisman & herb");

  // When completely full (28/28) and target talisman drops, eats worst food (Shrimps)
  reset({
    tile: new Tile(3168, 3329, 0),
    inv: [...inv, { id: 385, name: "Shark" }],
    ground: [{ id: 1442, name: "Fire talisman", tile: new Tile(3168, 3329, 0) }]
  });
  await bot.runTalismanHuntJob();
  assert.deepEqual(W.eaten, [315], "ate Shrimps instead of Shark for target talisman");
  assert.deepEqual(W.taken, [1442], "took target talisman after freeing slot");
});
