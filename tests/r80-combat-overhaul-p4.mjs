// node --test tests/r80-combat-overhaul-p4.mjs
// Offline tests for Combat Overhaul Phase 4: unified ranged/magic ladders, elemental staff & arrow progression,
// besideUs export, multi-combat/caged CANNON_SPOTS gating, cannon safe-spot state machine & Nulodion reclaim.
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
    tile: opts.tile ?? new Tile(2525, 3409, 0),
    inv: (opts.inv ?? []).map((x) => ({ ...x })),
    eq: (opts.eq ?? []).map((x) => ({ ...x })),
    bank: new Map(Object.entries(opts.bank ?? {}).map(([k, v]) => [Number(k), v])),
    bankOpen: opts.bankOpen ?? false,
    inCombat: opts.inCombat ?? false,
    hp: opts.hp ?? 1,
    world: opts.world ?? 1,
    npcs: (opts.npcs ?? []).map((n) => ({ ...n })),
    ground: (opts.ground ?? []).map((g) => ({ ...g })),
    prayActive: new Set(),
    prayCleared: 0,
    autoRetaliate: true,
    taken: [],
    dialogOpened: false
  };
};

const NAMES = {
  2: "Cannonball", 6: "Cannon base", 8: "Cannon stand", 10: "Cannon barrels", 12: "Cannon furnace",
  379: "Lobster", 385: "Shark", 577: "Wizards robe", 579: "Wizards hat", 849: "Willow shortbow",
  861: "Magic shortbow", 882: "Bronze arrow", 884: "Iron arrow", 890: "Adamant arrow", 892: "Rune arrow",
  1011: "Blue skirt", 1201: "Rune kiteshield", 1249: "Dragon spear", 1381: "Staff of air",
  1727: "Amulet of magic", 2434: "Prayer potion(4)"
};

const itemView = (i) => ({
  id: i.id,
  count: i.count ?? 1,
  name: i.name ?? NAMES[i.id] ?? `Item${i.id}`,
  ops: () => [],
  actions: () => ["Eat", "Set-up", "Drop"],
  interact: async (act) => {
    if (act === "Set-up" && i.failSetup) return false;
    return true;
  },
  useOn: async () => true
});

const npcView = (n) => ({
  name: n.name,
  size: n.size ?? 1,
  tile: () => n.tile,
  networkTile: () => n.tile,
  valid: () => true,
  interact: async () => { W.dialogOpened = true; return true; }
});

const groundView = (g) => ({
  id: g.id,
  name: g.name ?? NAMES[g.id] ?? `Item${g.id}`,
  tile: () => g.tile,
  interact: async (act) => {
    if (act === "Take") {
      W.taken.push(g.id);
      return true;
    }
    return false;
  }
});

globalThis.__rs2b0t = {
  apiVersion: 1,
  Tile,
  Game: {
    tile: () => W.tile,
    ingame: () => true,
    inCombat: () => W.inCombat,
    world: () => W.world,
    tick: () => 1,
    setAutoRetaliate: (v) => { W.autoRetaliate = v; },
    setCombatStyle: () => true,
    combatStyles: () => [],
    setCombatMode: () => true
  },
  Skills: {
    level: (s) => (s === "hitpoints" ? 60 : s === "prayer" ? 50 : s === "ranged" ? 50 : s === "magic" ? 45 : 40),
    effective: () => 50,
    xp: () => 200000,
    hpFraction: () => W.hp
  },
  Prayer: {
    points: () => 40,
    max: () => 50,
    available: () => true,
    active: (nm) => W.prayActive.has(nm),
    set: async (nm, on) => { if (on) W.prayActive.add(nm); else W.prayActive.delete(nm); return true; },
    clear: async () => { W.prayActive.clear(); W.prayCleared++; }
  },
  Inventory: {
    items: () => W.inv.map(itemView),
    first: (nm) => W.inv.map(itemView).find((i) => i.name.toLowerCase() === nm.toLowerCase()) ?? null,
    countById: (id) => W.inv.filter((i) => i.id === id).reduce((s, i) => s + (i.count ?? 1), 0),
    free: () => Math.max(0, 28 - W.inv.length),
    used: () => W.inv.length,
    isFull: () => W.inv.length >= 28
  },
  Equipment: {
    items: () => W.eq.map(itemView),
    contains: (nm) => W.eq.some((e) => (NAMES[e.id] ?? "").toLowerCase() === nm.toLowerCase())
  },
  Bank: {
    isOpen: () => W.bankOpen,
    items: () => [...W.bank].filter(([, c]) => c > 0).map(([id, count]) => itemView({ id, count })),
    close: async () => { W.bankOpen = false; },
    withdraw: async () => true,
    withdrawX: async () => true,
    withdrawById: async (id) => {
      const c = W.bank.get(id) ?? 0;
      if (c <= 0) return false;
      W.bank.set(id, c - 1);
      W.inv.push({ id, count: 1 });
      return true;
    }
  },
  withdrawOp: (ops, q) => (ops?.find?.((o) => String(o).includes(String(q))) ?? String(q)),
  ChatDialog: { isOpen: () => W.dialogOpened, canContinue: () => false, options: () => [] },
  Reachability: { canReach: () => true, canStep: () => true },
  GroundItems: {
    query: () => {
      let list = W.ground.slice();
      const q = {
        withinOf: (c, r) => { list = list.filter((g) => Math.max(Math.abs(g.tile.x - c.x), Math.abs(g.tile.z - c.z)) <= r); return q; },
        where: (fn) => { list = list.filter((g) => fn(groundView(g))); return q; },
        results: () => list.map(groundView),
        nearest: () => (list[0] ? groundView(list[0]) : null)
      };
      return q;
    }
  },
  Locs: { query: () => ({ name: () => ({ withinOf: () => ({ nearest: () => null }), within: () => ({ nearest: () => null }) }), withinOf: () => ({ nearest: () => null }), results: () => [] }) },
  Npcs: {
    query: () => {
      let list = W.npcs.slice();
      const q = {
        name: (nm) => { list = list.filter((n) => n.name === nm); return q; },
        within: (r) => { list = list.filter((n) => Math.max(Math.abs(n.tile.x - W.tile.x), Math.abs(n.tile.z - W.tile.z)) <= r); return q; },
        results: () => list.map(npcView),
        nearest: () => (list[0] ? npcView(list[0]) : null)
      };
      return q;
    }
  },
  Special: { energy: () => 0, armed: () => false },
  Trade: { active: () => false },
  Execution: { delayTicks: async () => {}, delayUntil: async (fn) => !!fn(), delayMs: async () => {} }
};

const { ARROWS, BLAST_SPELLS, BOLT_SPELLS, BOWS, COMBAT_MAGIC_SLOTS, COMBAT_RANGED_SLOTS, STAFF_FREE_RUNE, STRIKE_SPELLS } = await import("../src/data/combat.js");
const { CANNON, CANNON_SPOTS } = await import("../src/data/world.js");
const { besideUs } = await import("../src/quests/safespot.js");
const { combatCannonMethods } = await import("../src/activities/combat/combatCannon.js");
const { questTrainingMethods } = await import("../src/activities/quests/questTraining.js");
const { upkeepMethods } = await import("../src/core/upkeep.js");

const makeBot = (overrides = {}) => {
  const settingsMap = overrides.settingsMap ?? {};
  const bot = {
    status: "",
    logs: [],
    bankStock: new Map(),
    fleetStock: new Map(),
    questMap: new Map([["dwarf cannon", "complete"]]),
    cannon: { placedAt: 0, tile: null, ammo: 0, ammoAt: 0, burn: null, xp: 0, xpAt: 0, noXpRounds: 0, msg: {}, trip: null, spill: null, world: null },
    settings: {
      bool: (k, d) => (k in settingsMap ? settingsMap[k] : d),
      num: (k, d) => (k in settingsMap ? settingsMap[k] : d),
      str: (k, d) => (k in settingsMap ? settingsMap[k] : d)
    },
    log: (m) => bot.logs.push(m),
    saveState: () => {},
    recordError: (_w, err) => { throw err; },
    canTravelTo: () => true,
    isFightSpotBlocked: () => false,
    isQuestConfirmedComplete: () => true,
    isUnwearable: () => false,
    captureOpenBankSnapshot: () => {},
    planCombatShopUpgrade: () => null,
    shopFirst: () => true,
    checkJobSkillGoal: () => null,
    clearLockedTask: () => {},
    isHubTradeEnabled: () => false,
    safeWalkNear: async (t) => { W.tile = new Tile(t.x, t.z, t.level ?? 0); return true; },
    isClueLikeItem: () => false
  };
  Object.assign(bot, upkeepMethods, combatCannonMethods, questTrainingMethods, overrides);
  return bot;
};

test("Phase 4: unified ranged/magic tables & verified r289 IDs (no Mystic robes)", () => {
  assert.deepEqual(ARROWS, [882, 884, 886, 888, 890, 892]);
  assert.ok(BOWS.length >= 6 && BOWS[0][0] === 861);
  assert.ok(STRIKE_SPELLS.some((s) => s.name === "Fire Strike"));
  assert.ok(BOLT_SPELLS.some((s) => s.name === "Fire Bolt"));
  assert.ok(BLAST_SPELLS.some((s) => s.name === "Fire Blast"));
  assert.ok(STAFF_FREE_RUNE.length === 4);

  assert.ok(COMBAT_RANGED_SLOTS.weapon.some((w) => w.id === 861 && w.twoHanded === true));
  assert.ok(COMBAT_RANGED_SLOTS.ammo.some((a) => a.id === 892));
  assert.ok(COMBAT_MAGIC_SLOTS.body.some((b) => b.id === 577 && b.name === "Wizards robe"));
  // Ensure post-r289 Mystic robes (4089..4115) are NOT present
  const allMagicIds = Object.values(COMBAT_MAGIC_SLOTS).flat().map((x) => x.id);
  for (const id of [4089, 4091, 4093, 4095, 4099, 4101, 4103, 4105, 4109, 4111, 4113, 4115])
    assert.ok(!allMagicIds.includes(id), `post-r289 Mystic item ${id} must not be in COMBAT_MAGIC_SLOTS`);
});

test("Phase 4: magic gearing, 2H bow shield skip, bracket sig & questTraining kits", async () => {
  reset({ eq: [{ id: 1381 }], bankOpen: true, bank: { 861: 1, 1201: 1, 577: 1, 579: 1, 1011: 1, 1727: 1 } });
  const bot = makeBot({
    bankStock: new Map([[861, 1], [892, 200], [1201, 1], [577, 1], [579, 1], [1011, 1], [1727, 1], [558, 500], [556, 500]])
  });

  // Magic slot candidates return Wizard robes, NOT melee armor
  const magBody = bot.combatSlotCandidates("body", "magic");
  assert.ok(magBody.some((b) => b.id === 577));
  assert.ok(!magBody.some((b) => b.id === 1127));
  assert.ok(bot.combatGearBracketSig("magic").startsWith("magic:"));

  // Ranged with 2H bow must skip shield slot
  const rngPrep = await bot.prepareCombatGearAtBank({ style: "ranged", allowShop: false });
  assert.ok(rngPrep.toWear.some((x) => x.id === 861));
  assert.ok(!rngPrep.toWear.some((x) => x.id === 1201), "must not equip Rune kiteshield with 2H Magic shortbow");

  // questTraining picks Rune arrows (892) with Magic shortbow and skips Air runes when wielding Staff of air
  const rKit = bot.trainingKit("ranged");
  assert.equal(rKit.items[0].id, 861);
  assert.equal(rKit.items[1].id, 892);
  const mKit = bot.trainingKit("magic");
  assert.ok(!mKit.items.some((x) => x.id === 556), "Staff of air removes Air rune requirement");
});

test("Phase 4: besideUs export distinguishes cardinal vs diagonal adjacency", () => {
  const me = new Tile(2525, 3408, 0);
  assert.equal(besideUs(me, { tile: () => new Tile(2525, 3409, 0), networkTile: () => new Tile(2525, 3409, 0), size: 1 }), true);
  assert.equal(besideUs(me, { tile: () => new Tile(2526, 3409, 0), networkTile: () => new Tile(2526, 3409, 0), size: 1 }), false);
  assert.equal(besideUs(me, { tile: () => new Tile(2525, 3411, 0), networkTile: () => new Tile(2525, 3411, 0), size: 1 }), false);
});

test("Phase 4: cannonReady enforces multiway/caged spots and reqQuest gates", () => {
  reset();
  const stock = new Map([[6, 1], [8, 1], [10, 1], [12, 1], [2, 500]]);

  // Legacy single-way non-caged hillgiants is rejected
  const hgBot = makeBot({ bankStock: stock, settingsMap: { useCannon: true, cannonSpot: "hillgiants" } });
  assert.equal(hgBot.cannonReady(), false);

  // Caged ogres require biohazard
  const ogreNoQuest = makeBot({ bankStock: stock, settingsMap: { useCannon: true, cannonSpot: "ogres_camp" } });
  assert.equal(ogreNoQuest.cannonReady(), false);
  const ogreOk = makeBot({
    bankStock: stock,
    questMap: new Map([["dwarf cannon", "complete"], ["biohazard", "complete"]]),
    settingsMap: { useCannon: true, cannonSpot: "ogres_camp" }
  });
  assert.equal(ogreOk.cannonReady(), true);

  // Multiway spots without quest req work directly
  const varrock = makeBot({ bankStock: stock, settingsMap: { useCannon: true, cannonSpot: "mossgiants_varrock" } });
  assert.equal(varrock.cannonReady(), true);

  // Custom x,z allowed
  const custom = makeBot({ bankStock: stock, settingsMap: { useCannon: true, cannonSpot: "2525,3409" } });
  assert.equal(custom.cannonReady(), true);
});

test("Phase 4: cannonBuild silent failure increments tries; prayMelee allows build inCombat; world persisted", async () => {
  reset({ inCombat: true, inv: [{ id: 6, failSetup: true }], world: 42 });
  const bot = makeBot({ settingsMap: { useProtectionPrayers: true } });
  const job = { tries: 0, spot: CANNON_SPOTS.dagannoth_lighthouse };
  await bot.cannonBuild(job);
  assert.equal(job.tries, 1, "silent Set-up failure incremented job.tries");
  assert.equal(W.prayActive.has("Protect from Melee"), true, "enabled Protect from Melee for aggressive spot");

  // Successful placement records world ID (out of combat for caged ogres_camp)
  W.inCombat = false;
  W.inv = [{ id: 6 }];
  const bot2 = makeBot({ settingsMap: { useProtectionPrayers: true } });
  bot2.cannon.msg.base = 0;
  bot2.cannon.placedAt = 0;
  const origExec = globalThis.__rs2b0t.Execution.delayUntil;
  globalThis.__rs2b0t.Execution.delayUntil = async () => { bot2.cannon.msg.base = Date.now(); return true; };
  try {
    await bot2.cannonBuild({ tries: 0, spot: CANNON_SPOTS.ogres_camp });
  } finally {
    globalThis.__rs2b0t.Execution.delayUntil = origExec;
  }
  assert.equal(bot2.cannon.world, 42);
});

test("Phase 4: cannon state machine fire -> retreat -> safe-idle -> refill -> reclaim + 20m warning + onCannonStop", async () => {
  const spot = { key: "ogres_camp", ...CANNON_SPOTS.ogres_camp };
  reset({
    tile: spot.tile,
    inv: [{ id: 2, count: 100 }],
    ground: [{ id: 1249, name: "Dragon spear", tile: spot.tile }]
  });
  const bot = makeBot({
    settingsMap: { useProtectionPrayers: true },
    cannonFire: async () => true,
    cannonLoad: async () => { bot.cannon.ammo = 30; bot.cannon.ammoAt = Date.now(); return true; }
  });
  bot.activeJob = { type: "cannon", phase: "fire", spot, tries: 0 };

  // fire -> retreat (because spot.safeSpot exists)
  await bot.runCannonJob();
  assert.equal(bot.activeJob.phase, "retreat");

  // retreat disables AutoRetaliate & walks to safeSpot -> run
  await bot.runCannonJob();
  assert.equal(W.autoRetaliate, false);
  assert.equal(W.tile.x, spot.safeSpot.x);
  assert.equal(W.tile.z, spot.safeSpot.z);
  assert.equal(bot.activeJob.phase, "run");

  // Safe-spot idle with no adjacent NPC: clears prayer & safe-loots high-value Dragon spear
  bot.cannon.placedAt = Date.now() - (CANNON.warnMs + 1000);
  bot.cannon.ammo = 25;
  bot.cannon.ammoAt = Date.now();
  W.prayActive.add("Protect from Melee");
  await bot.runCannonJob();
  assert.equal(W.prayCleared >= 1, true, "dropped Protect from Melee when unthreatened");
  assert.ok(bot.logs.some((l) => /20\+ minutes/.test(l)), "logged 20-minute decay warning");
  assert.deepEqual(W.taken, [1249], "safe-looted Dragon spear");
  assert.equal(bot.activeJob.phase, "retreat", "returns to safe-spot after safe-looting");

  // Retreat returns to safeSpot -> run before low-ammo check
  await bot.runCannonJob();
  assert.equal(bot.activeJob.phase, "run");

  // Low ammo on safeSpot -> transitions to refill -> walks to cannon -> loads & retreats back to safeSpot
  bot.cannon.ammo = 2;
  bot.cannon.ammoAt = Date.now();
  W.ground = [];
  await bot.runCannonJob();
  assert.equal(bot.activeJob.phase, "refill");
  await bot.runCannonJob(); // walks from safeSpot (2521,3375) to cannon (2525,3375)
  assert.equal(bot.activeJob.phase, "refill");
  await bot.runCannonJob(); // loads & retreats
  assert.equal(bot.activeJob.phase, "retreat");

  // Decay message triggers reclaim phase when parts are missing & quest complete
  bot.cannon.msg.gone = Date.now() + 1;
  bot.activeJob.phase = "run";
  await bot.runCannonJob();
  assert.equal(bot.activeJob.phase, "reclaim");
  assert.equal(bot.cannon.placedAt, 0, "decay settles stale placedAt before reclaim");

  // onCannonStop logs warning while cannon is out
  bot.cannon.placedAt = Date.now();
  bot.cannon.msg.gone = 0;
  bot.cannon.tile = spot.tile;
  bot.onCannonStop();
  assert.ok(bot.logs.some((l) => /stopping while cannon is placed/i.test(l)));

  // recallCannon preserves world ID and trip.needsFood
  const botRecall = makeBot();
  botRecall.recallCannon({ placedAt: Date.now() - 60000, tile: { x: 2525, z: 3375, level: 0 }, world: 77, trip: { needsFood: true } });
  assert.equal(botRecall.cannon.world, 77);
  assert.equal(botRecall.cannon.trip?.needsFood, true);
});

test("Audit fixes: Nulodion dialog, dagannoth reqQuest, mesh snapshot, magic kit, combatBank closed", async () => {
  // 1. dagannoth_lighthouse reqQuest matches normQuest name
  assert.equal(CANNON_SPOTS.dagannoth_lighthouse.reqQuest, "horror from the deep");

  // 2. reclaim checks bank+inv parts, splits walk/reclaim tries, and matches "^i've lost my cannon" (NOT sell option)
  const optsPicked = [];
  const origDrive = globalThis.__rs2b0t.ChatDialog.isOpen;
  const origGetOpts = globalThis.__rs2b0t.ChatDialog.options;
  const origPick = globalThis.__rs2b0t.ChatDialog.chooseOption;
  reset({
    tile: new Tile(3011, 3453, 0),
    inv: [{ id: 6 }, { id: 8 }],
    npcs: [{ name: "Nulodion", tile: new Tile(3011, 3453, 0), actions: () => ["Talk-to"] }]
  });
  const reclaimBot = makeBot({
    bankStock: new Map([[10, 1]]), // furnace (12) still missing
    questMap: new Map([["dwarf cannon", "complete"]])
  });
  let opened = 0;
  globalThis.__rs2b0t.ChatDialog.isOpen = () => opened++ < 3;
  globalThis.__rs2b0t.ChatDialog.options = () => [
    "I was hoping you might sell me a cannon?",
    "Well, take care of yourself then.",
    "I want to know more about the cannon.",
    "I've lost my cannon."
  ];
  globalThis.__rs2b0t.ChatDialog.chooseOption = async (opt) => { optsPicked.push(opt); return true; };
  try {
    reclaimBot.activeJob = { type: "cannon", phase: "reclaim", spot: CANNON_SPOTS.ogres_camp, tries: 10, walkTries: 10, reclaimTries: 0 };
    await reclaimBot.runCannonJob();
  } finally {
    globalThis.__rs2b0t.ChatDialog.isOpen = origDrive;
    globalThis.__rs2b0t.ChatDialog.options = origGetOpts;
    globalThis.__rs2b0t.ChatDialog.chooseOption = origPick;
  }
  assert.ok(optsPicked.includes("I've lost my cannon.") && !optsPicked.includes("I was hoping you might sell me a cannon?"), `expected "I've lost my cannon.", got ${JSON.stringify(optsPicked)}`);
  assert.equal(reclaimBot.activeJob?.phase, "reclaim", "walkTries=10 must not prematurely abort reclaim talk");

  // 3. trainingKitHeld(magic) checks job.spell runes, not bankStock
  reset({ inv: [{ id: 556, count: 50 }, { id: 558, count: 50 }] }); // no fire runes
  const mageBot = makeBot({ bankStock: new Map([[556, 100], [558, 100], [554, 100]]) });
  mageBot.freeRunesHeld = () => new Set();
  assert.equal(mageBot.trainingKitHeld({ style: "magic", spell: "Fire Strike" }), false);
  assert.equal(mageBot.trainingKitHeld({ style: "magic", spell: "Wind Strike" }), true);

  // 4. gearDemand skips cannon parts when cannonOut is true
  const { qmGearDemandMethods } = await import("../src/mesh/quartermaster/gearDemand.js");
  const gdBot = {
    ...qmGearDemandMethods,
    ownsExactItem: () => false,
    qmCanWearEntry: () => false,
    referencePrice: () => 1000,
    questMap: new Map([["dwarf cannon", "complete"]]),
    isSkillDisabled: () => true
  };
  const emptyIdx = { byId: new Map(), byName: new Map() };
  const needsOut = gdBot.computeGearNeedsForAccount(emptyIdx, { combat: 50, ranged: 50, attack: 40, strength: 40, defence: 40 }, { "dwarf cannon": true }, { useCannon: true, cannonOut: true });
  assert.equal(needsOut.some(([id]) => id === 6), false, "must not demand cannon base while cannon is placed");
  assert.equal(needsOut.some(([id]) => id === 2), true, "may still request cannonballs while cannon is placed");
  const needsIn = gdBot.computeGearNeedsForAccount(emptyIdx, { combat: 50, ranged: 50, attack: 40, strength: 40, defence: 40 }, { "dwarf cannon": true }, { useCannon: true, cannonOut: false });
  assert.equal(needsIn.some(([id]) => id === 6), true, "demands cannon base when dwarf cannon complete and cannon not placed");
});
