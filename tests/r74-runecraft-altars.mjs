// node --test tests/r74-runecraft-altars.mjs
// Full offline simulation of all 10 in-era 2004scape r289 Runecrafting altars.
import test from "node:test";
import assert from "node:assert/strict";

class Tile {
  constructor(x, z, level = 0) {
    this.x = x;
    this.z = z;
    this.level = level;
  }
}

const NAMES = {
  554: "Fire rune", 555: "Water rune", 556: "Air rune", 557: "Earth rune",
  558: "Mind rune", 559: "Body rune", 561: "Nature rune", 562: "Chaos rune",
  563: "Law rune", 564: "Cosmic rune", 772: "Dramen staff", 995: "Coins",
  1333: "Rune scimitar", 1436: "Rune essence",
  1438: "Air talisman", 1440: "Earth talisman", 1442: "Fire talisman",
  1444: "Water talisman", 1446: "Body talisman", 1448: "Mind talisman",
  1452: "Chaos talisman", 1454: "Cosmic talisman", 1458: "Law talisman", 1462: "Nature talisman",
  1704: "Amulet of glory", 1706: "Amulet of glory(1)", 1708: "Amulet of glory(2)",
  1710: "Amulet of glory(3)", 1712: "Amulet of glory(4)",
  2552: "Ring of dueling(8)", 2566: "Ring of dueling(1)"
};
const STACK = new Set([554, 555, 556, 557, 558, 559, 561, 562, 563, 564, 995]);
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));

let W;
function resetWorld(opts = {}) {
  W = {
    tile: opts.tile ?? new Tile(3094, 3493, 0),
    inv: (opts.inv ?? []).map((x) => ({ ...x })),
    eq: (opts.eq ?? []).map((x) => ({ ...x })),
    bank: new Map(Object.entries(opts.bank ?? {}).map(([k, v]) => [Number(k), v])),
    bankOpen: false,
    rcLevel: opts.rcLevel ?? 60,
    xp: opts.xp ?? 0,
    locs: opts.locs ?? [],
    npcs: opts.npcs ?? [],
    ground: opts.ground ?? [],
    dialogOpen: false,
    altar: opts.altar ?? null,
    disembarks: 0,
    leaves: 0,
    crafted: 0,
    usedTal: 0,
    rubbed: [],
    takenGround: [],
    entReject: false
  };
}

const invAdd = (id, qty = 1) => {
  if (STACK.has(id)) {
    const e = W.inv.find((i) => i.id === id);
    if (e) { e.count += qty; return qty; }
    if (W.inv.length >= 28) return 0;
    W.inv.push({ id, count: qty });
    return qty;
  }
  let n = 0;
  while (n < qty && W.inv.length < 28) {
    W.inv.push({ id, count: 1 });
    n++;
  }
  return n;
};
const invDel = (id, qty = 1) => {
  let rem = qty;
  for (let i = W.inv.length - 1; i >= 0 && rem > 0; i--) {
    if (W.inv[i].id !== id) continue;
    const d = Math.min(W.inv[i].count, rem);
    W.inv[i].count -= d;
    rem -= d;
    if (W.inv[i].count <= 0) W.inv.splice(i, 1);
  }
  return qty - rem;
};
const invCnt = (id) => W.inv.filter((i) => i.id === id).reduce((s, i) => s + i.count, 0);
const bankAdd = (id, qty) => W.bank.set(id, (W.bank.get(id) ?? 0) + qty);
const bankTake = (id, qty) => {
  const d = Math.min(qty, W.bank.get(id) ?? 0);
  if (d > 0) W.bank.set(id, (W.bank.get(id) ?? 0) - d);
  return d;
};
const itemView = (i) => ({
  id: i.id,
  count: i.count,
  name: NAMES[i.id] ?? `Item${i.id}`,
  ops: () => [],
  actions: () => [],
  useOn: async (loc) => {
    if (!W.altar || loc?.id !== W.altar.ruinsId) return false;
    if (i.id !== W.altar.talismanId) return false;
    W.usedTal++;
    W.tile = new Tile(W.altar.altarTile.x, W.altar.altarTile.z, 0);
    return true;
  },
  interact: async () => true
});

function queryOf(list, mapper) {
  let rows = [...list];
  const q = {
    within: (d) => { rows = rows.filter((x) => cheb(x.tile, W.tile) <= d); return q; },
    withinOf: (t, d) => { rows = rows.filter((x) => cheb(x.tile, t) <= d); return q; },
    name: (nm) => { rows = rows.filter((x) => x.name.toLowerCase() === nm.toLowerCase()); return q; },
    action: () => q,
    where: (fn) => { rows = rows.filter((x) => fn(mapper(x))); return q; },
    nearest: () => {
      if (!rows.length) return null;
      rows.sort((a, b) => cheb(a.tile, W.tile) - cheb(b.tile, W.tile));
      return mapper(rows[0]);
    },
    first: () => (rows[0] ? mapper(rows[0]) : null),
    results: () => rows.map(mapper)
  };
  return q;
}

const locMapper = (l) => ({
  id: l.id,
  name: l.name,
  tile: () => l.tile,
  distance: () => cheb(l.tile, W.tile),
  actions: () => l.actions ?? [],
  interact: async (act) => {
    if (act === "Craft-rune" && W.altar && l.id === W.altar.altarId) {
      const n = invCnt(1436);
      if (n <= 0) return false;
      invDel(1436, n);
      invAdd(W.altar.runeId, n);
      W.xp += n * W.altar.xp;
      W.crafted += n;
      return true;
    }
    if ((act === "Use" || act === "Enter") && l.name === "Portal" && W.altar) {
      W.tile = new Tile(W.altar.ruinsTile.x, W.altar.ruinsTile.z, 0);
      return true;
    }
    return true;
  }
});

const npcMapper = (n) => ({
  id: n.id ?? 1,
  name: n.name,
  tile: () => n.tile,
  valid: () => true,
  distance: () => cheb(n.tile, W.tile),
  actions: () => n.actions ?? [],
  interact: async () => {
    if (n.name === "Monk of Entrana" && W.altar?.entrana) {
      const unsafe = W.eq.some((e) => e.id === 1333);
      if (unsafe) { W.entReject = true; return false; }
      W.tile = new Tile(W.altar.entranaDock.x, W.altar.entranaDock.z, 1); // land on ship deck level 1
      return true;
    }
    return true;
  }
});

const groundMapper = (g) => ({
  id: g.id,
  name: g.name ?? NAMES[g.id] ?? `Item${g.id}`,
  tile: () => g.tile,
  interact: async (act) => {
    if (act === "Take") {
      W.takenGround.push(g.id);
      invAdd(g.id, 1);
      W.ground = W.ground.filter((x) => x !== g);
      return true;
    }
    return false;
  }
});

globalThis.__rs2b0t = {
  apiVersion: 1,
  Tile,
  Game: { tile: () => W.tile, ingame: () => true, inCombat: () => false, tick: () => 1, setCombatStyle: () => {} },
  Skills: {
    level: (s) => (s === "runecraft" ? W.rcLevel : 50),
    effective: (s) => (s === "runecraft" ? W.rcLevel : 50),
    xp: (s) => (s === "runecraft" ? W.xp : 100000),
    hpFraction: () => 1
  },
  Inventory: {
    items: () => W.inv.map(itemView),
    countById: invCnt,
    free: () => 28 - W.inv.length,
    used: () => W.inv.length,
    isFull: () => W.inv.length >= 28
  },
  Equipment: {
    items: () => W.eq.map(itemView),
    contains: (nm) => W.eq.some((e) => (NAMES[e.id] ?? "").toLowerCase() === nm.toLowerCase()),
    equip: async (nm) => {
      const idx = W.inv.findIndex((i) => (NAMES[i.id] ?? "").toLowerCase() === nm.toLowerCase());
      if (idx < 0) return false;
      const [it] = W.inv.splice(idx, 1);
      W.eq.push(it);
      return true;
    },
    unequip: async (nm) => {
      const idx = W.eq.findIndex((i) => (NAMES[i.id] ?? "").toLowerCase() === nm.toLowerCase());
      if (idx < 0) return false;
      const [it] = W.eq.splice(idx, 1);
      invAdd(it.id, it.count);
      return true;
    }
  },
  Bank: {
    isOpen: () => W.bankOpen,
    items: () => [...W.bank].filter(([, c]) => c > 0).map(([id, count]) => itemView({ id, count })),
    waitReady: async () => true,
    close: async () => { W.bankOpen = false; },
    depositAllExcept: async (keep = []) => {
      const ks = new Set(keep.map((k) => k.toLowerCase()));
      for (const it of [...W.inv]) {
        if (ks.has((NAMES[it.id] ?? "").toLowerCase())) continue;
        bankAdd(it.id, it.count);
        W.inv.splice(W.inv.indexOf(it), 1);
      }
      return true;
    },
    depositAllMatching: async (pred) => {
      for (const it of [...W.inv]) {
        if (!pred(itemView(it))) continue;
        bankAdd(it.id, it.count);
        W.inv.splice(W.inv.indexOf(it), 1);
      }
      return true;
    },
    withdrawById: async (id, qty) => {
      const took = bankTake(id, qty);
      if (took <= 0) return false;
      invAdd(id, took);
      return true;
    },
    withdrawXById: async (id, qty) => {
      const took = bankTake(id, qty);
      if (took <= 0) return false;
      invAdd(id, took);
      return true;
    },
    withdrawByName: async (nm, qty) => {
      const id = Number(Object.keys(NAMES).find((k) => NAMES[k].toLowerCase() === nm.toLowerCase()));
      if (!id) return false;
      const took = bankTake(id, qty);
      if (took <= 0) return false;
      invAdd(id, took);
      return true;
    },
    withdraw: async (nm, op) => {
      const id = Number(Object.keys(NAMES).find((k) => NAMES[k].toLowerCase() === nm.toLowerCase()));
      if (!id) return false;
      const avail = W.bank.get(id) ?? 0;
      const want = /all/i.test(String(op)) ? avail : (Number(String(op).match(/\d+/)?.[0]) || 1);
      const took = bankTake(id, want);
      if (took <= 0) return false;
      invAdd(id, took);
      return true;
    },
    withdrawX: async (nm, qty) => {
      const id = Number(Object.keys(NAMES).find((k) => NAMES[k].toLowerCase() === nm.toLowerCase()));
      if (!id) return false;
      const took = bankTake(id, qty);
      if (took <= 0) return false;
      invAdd(id, took);
      return true;
    }
  },
  Locs: { query: () => queryOf(W.locs, locMapper) },
  Npcs: { query: () => queryOf(W.npcs, npcMapper) },
  GroundItems: { query: () => queryOf(W.ground, groundMapper) },
  ChatDialog: { isOpen: () => W.dialogOpen, canContinue: () => false, options: () => [], texts: () => [], continue: async () => {} },
  Shop: { isOpen: () => false },
  Execution: { delayTicks: async () => {}, delayUntil: async (fn) => !!fn(), delay: async () => {} },
  Traversal: { walkResilient: async (d) => { W.tile = new Tile(d.x, d.z, d.level ?? 0); return true; } },
  Reachability: { canReach: () => true, canStep: () => true, walkable: () => true, probeable: () => true },
  Players: { query: () => queryOf([], (x) => x) },
  Quests: { points: () => 0, isComplete: () => false },
  SettingsStore: { onChange: () => () => {} },
  events: { on: () => () => {} },
  LoopingBot: class {},
  defineBot: (x) => x,
  depositAllExcept: (keep) => (i) => !keep.some((x) => x.toLowerCase() === i.name.toLowerCase()),
  withdrawOp: () => null,
  ENT_NPC_IDS: [], WHIRLPOOL_IDS: [], GAS_ROCK_IDS: [], BANK_LOCATIONS: [], PICKAXES: [], AXES: []
};

const { RC_ALTARS, TALISMAN_HUNT_SPOTS, TELEPORT_JEWELRY } = await import("../src/data/world.js");
const { RECIPES } = await import("../src/data/recipes.js");
const { SKILL_MILESTONES } = await import("../src/planner/skills/milestones.js");
const { runecraftMethods } = await import("../src/activities/skills/runecraft.js");
const { skillPlannerMethods } = await import("../src/planner/skillPlanner.js");
const { navigationMethods } = await import("../src/services/navigation/navigation.js");

function makeBot(opts = {}) {
  const quests = new Map(Object.entries(opts.quests ?? { "rune mysteries": "complete", "lost city": "complete" }));
  const logs = [];
  const settings = { rcPriority: "law_nature", useTeleports: true, enableHubTrading: false, allowCrossWhiteWolf: true, ...opts.settings };
  const bot = {
    ...runecraftMethods,
    ...skillPlannerMethods,
    ...navigationMethods,
    questMap: quests,
    logs,
    rcRunCounts: { law: 0, nature: 0 },
    extraWanted: new Map(),
    bankStock: new Map(W.bank),
    coins: W.bank.get(995) ?? 0,
    status: "",
    needsReaudit: false,
    focus: { skill: "runecraft", mode: "runecraft" },
    activeJob: opts.job ?? null,
    settings: {
      bool: (k, d) => (typeof settings[k] === "boolean" ? settings[k] : d),
      str: (k, d) => (typeof settings[k] === "string" ? settings[k] : d),
      num: (k, d) => (typeof settings[k] === "number" ? settings[k] : d)
    },
    log: (m) => logs.push(m),
    recordError: (k, e) => { throw new Error(`${k}: ${e.message}`); },
    saveState: () => {},
    clearLockedTask: () => {},
    noteGivenUp: () => {},
    checkJobSkillGoal: () => null,
    completeSkillGoal: () => {},
    isSkillDisabled: () => false,
    isCombatOff: () => false,
    meleeAvg: () => 60,
    foodCount: () => 20,
    heldFood: () => null,
    isFightSpotBlocked: () => false,
    isPlaceAvoided: () => false,
    tilePlaceKey: (t) => `${t?.x},${t?.z}`,
    usableStockMap: () => new Map(bot.bankStock),
    unreservedBankCount: (id) => W.bank.get(id) ?? 0,
    captureOpenBankSnapshot: () => { bot.bankStock = new Map(W.bank); bot.coins = W.bank.get(995) ?? 0; },
    closeBankAndSync: async () => { W.bankOpen = false; bot.bankStock = new Map(W.bank); bot.coins = W.bank.get(995) ?? 0; },
    goToOpenBank: async (pref) => {
      if (pref?.tile) W.tile = new Tile(pref.tile.x, pref.tile.z, pref.tile.level ?? 0);
      W.bankOpen = true;
      return true;
    },
    openBankReady: async () => { W.bankOpen = true; return true; },
    walkToNearestBank: async (pref) => {
      if (pref?.tile) W.tile = new Tile(pref.tile.x, pref.tile.z, pref.tile.level ?? 0);
      return true;
    },
    safeWalkNear: async (t) => { W.tile = new Tile(t.x, t.z, t.level ?? 0); return true; },
    canTravelTo: function (t) { return navigationMethods.canTravelTo.call(this, t); },
    isMountainTunnelOpen: () => false,
    needsCosmicRestock: () => opts.needsCosmicRestock ?? false,
    cosmicEssenceNeededToFloor: () => opts.cosmicEssNeed ?? 0,
    hasDramenStaff: () => (W.bank.get(772) ?? 0) > 0 || invCnt(772) > 0 || W.eq.some((e) => e.id === 772),
    hasJewelryFamily: (fam) => {
      const ids = fam === "glory" ? [1706, 1708, 1710, 1712] : fam === "dueling" ? [2552, 2566] : [];
      return ids.some((id) => (W.bank.get(id) ?? 0) > 0 || invCnt(id) > 0 || W.eq.some((e) => e.id === id));
    },
    findHeldTeleportItem: (fam) => {
      const ids = fam === "glory" ? [1706, 1708, 1710, 1712] : fam === "dueling" ? [2552, 2566] : [];
      return [...W.eq, ...W.inv].find((i) => ids.includes(i.id)) ?? null;
    },
    withdrawLowestChargeJewelry: async (fam) => {
      const ids = fam === "glory" ? [1706, 1708, 1710, 1712] : fam === "dueling" ? [2552, 2566] : [];
      for (const id of ids) {
        if ((W.bank.get(id) ?? 0) > 0) {
          bankTake(id, 1);
          invAdd(id, 1);
          return NAMES[id];
        }
      }
      return null;
    },
    rubTeleportJewelry: async (fam, dest) => {
      const held = bot.findHeldTeleportItem(fam);
      if (!held) return false;
      W.rubbed.push(`${fam}:${dest}`);
      // Decrement glory(1) -> uncharged glory(1704)
      if (held.id === 1706) {
        held.id = 1704;
      }
      const d = TELEPORT_JEWELRY[fam]?.dests?.[dest]?.tile;
      if (d) W.tile = new Tile(d.x, d.z, d.level ?? 0);
      return true;
    },
    enterZanaris: async () => {
      if (!W.eq.some((e) => e.id === 772)) return "no staff";
      W.tile = new Tile(3220, 9592, 0);
      return "inside";
    },
    disembarkShipIfNeeded: async () => {
      if (W.tile.level === 1) {
        W.disembarks++;
        W.tile = new Tile(W.tile.x, W.tile.z, 0);
      }
      return true;
    },
    leaveEntranaIfNeeded: async (dest) => {
      W.leaves++;
      await bot.disembarkShipIfNeeded();
      W.tile = new Tile(dest?.x ?? 3048, dest?.z ?? 3235, 0);
      return true;
    },
    sailBackFromBrimhaven: async () => {
      if (invCnt(995) < 30) return false;
      invDel(995, 30);
      W.tile = new Tile(2683, 3271, 0);
      return true;
    },
    pickRunecraftPlan: function () { return opts.fixedPlan ?? skillPlannerMethods.pickRunecraftPlan.call(this); }
  };
  return bot;
}

test("r289 era guard: exact 10 altars, Chaos included, zero post-r289 content", () => {
  const keys = Object.keys(RC_ALTARS).sort();
  assert.deepEqual(keys, ["air", "body", "chaos", "cosmic", "earth", "fire", "law", "mind", "nature", "water"]);
  assert.equal(RC_ALTARS.chaos.level, 35);
  assert.equal(RC_ALTARS.chaos.ruinsId, 2461);
  assert.equal(RC_ALTARS.chaos.altarId, 2487);
  assert.equal(RC_ALTARS.chaos.talismanId, 1452);
  assert.equal(RC_ALTARS.chaos.runeId, 562);
  assert.equal(RC_ALTARS.death, undefined);
  assert.equal(RC_ALTARS.blood, undefined);
  assert.equal(RC_ALTARS.soul, undefined);
  assert.ok(SKILL_MILESTONES.runecraft.includes(35));
  assert.ok(RECIPES.some((r) => r.skill === "runecraft" && r.altarKey === "chaos" && r.level === 35 && r.reqQuest === "rune mysteries"));
  assert.ok(Array.isArray(TALISMAN_HUNT_SPOTS[1452]) && TALISMAN_HUNT_SPOTS[1452].length > 0);
});

for (const key of ["air", "mind", "water", "earth", "fire", "body", "cosmic", "chaos", "nature", "law"]) {
  test(`full runecrafting cycle succeeds at ${key} altar`, async () => {
    const altar = RC_ALTARS[key];
    const bank = { 1436: 30, [altar.talismanId]: 1, 995: 500 };
    if (altar.zanaris) bank[772] = 1;
    if (altar.teleOut?.family === "glory" || altar.teleBack?.some((t) => t.family === "glory")) bank[1712] = 1;
    if (altar.teleOut?.family === "dueling" || altar.teleBack?.some((t) => t.family === "dueling")) bank[2552] = 1;

    const portalTile = key === "chaos"
      ? new Tile(altar.altarTile.x + 28, altar.altarTile.z, 0)
      : new Tile(altar.altarTile.x + 20, altar.altarTile.z, 0);

    resetWorld({
      tile: new Tile(altar.bankTile.x, altar.bankTile.z, 0),
      altar,
      rcLevel: Math.max(altar.level, 54),
      bank,
      eq: key === "law" ? [{ id: 1333, count: 1 }] : [],
      locs: [
        { id: altar.ruinsId, name: "Mysterious ruins", tile: altar.ruinsTile, actions: [] },
        { id: altar.altarId, name: "Altar", tile: altar.altarTile, actions: ["Craft-rune"] },
        { id: 2470, name: "Portal", tile: portalTile, actions: ["Enter"] }
      ],
      npcs: key === "law" ? [{ name: "Monk of Entrana", tile: altar.monkTile, actions: ["Take-boat"] }] : []
    });

    const job = { type: "runecraft", altar, fails: 0, trips: 0 };
    const bot = makeBot({
      job,
      fixedPlan: { kind: "runecraft", altar },
      settings: { useTeleports: key !== "chaos" } // also verifies Chaos maze portal exit when not teleporting
    });

    for (let step = 0; step < 18 && job.trips < 1; step++)
      await bot.runRunecraftJob();
    assert.equal(job.trips, 1, `expected 1 completed trip at ${key}, logs=${bot.logs.join(" | ")}`);
    assert.equal(W.usedTal, 1, `expected talisman ${altar.talismanId} used on ruins`);
    assert.ok(W.crafted > 0 && W.xp === W.crafted * altar.xp);
    if (key === "law") {
      assert.equal(W.entReject, false, "should strip weapon before Entrana boat");
      assert.ok(W.disembarks >= 1, "should disembark level 1 ship deck");
    }

    // Complete exit + return bank deposit
    for (let step = 0; step < 10 && (W.bank.get(altar.runeId) ?? 0) === 0; step++)
      await bot.runRunecraftJob();
    assert.equal(W.bank.get(altar.runeId), W.crafted, `expected crafted ${NAMES[altar.runeId]} deposited in bank`);
  });
}

test("direct quest guards abort stale runecraft jobs", async () => {
  resetWorld({ tile: new Tile(2984, 3291, 0), inv: [{ id: 1438, count: 1 }, { id: 1436, count: 10 }], altar: RC_ALTARS.air });
  const job1 = { type: "runecraft", altar: RC_ALTARS.air, fails: 0, trips: 0 };
  const bot1 = makeBot({ job: job1, quests: {} });
  await bot1.runRunecraftJob();
  assert.equal(bot1.activeJob, null);
  assert.equal(bot1.needsReaudit, true);

  resetWorld({ tile: new Tile(3200, 3169, 0), inv: [{ id: 1454, count: 1 }, { id: 1436, count: 10 }], altar: RC_ALTARS.cosmic });
  const job2 = { type: "runecraft", altar: RC_ALTARS.cosmic, fails: 0, trips: 0 };
  const bot2 = makeBot({ job: job2, quests: { "rune mysteries": "complete" } });
  await bot2.runRunecraftJob();
  assert.equal(bot2.activeJob, null);
});

test("Karamja round-trip fare guard prevents 30-59gp stranding and protects glory(1)", async () => {
  resetWorld({ tile: new Tile(3093, 3243, 0), bank: { 995: 45 }, altar: RC_ALTARS.nature });
  const bot = makeBot({ settings: { useTeleports: false } });
  assert.equal(bot.canTravelTo(RC_ALTARS.nature.ruinsTile), false, "45gp should not allow round-trip Karamja travel");
  bot.coins = 60;
  assert.equal(bot.canTravelTo(RC_ALTARS.nature.ruinsTile), true, "60gp allows round-trip Karamja travel");

  // With glory(1) (1706) and 60gp in bank (no Dueling/Shilo), withdraw 60gp safety net
  resetWorld({
    tile: new Tile(3093, 3243, 0),
    altar: RC_ALTARS.nature,
    bank: { 1436: 25, 1462: 1, 1706: 1, 995: 60 },
    locs: [
      { id: 2460, name: "Mysterious ruins", tile: RC_ALTARS.nature.ruinsTile, actions: [] },
      { id: 2486, name: "Altar", tile: RC_ALTARS.nature.altarTile, actions: ["Craft-rune"] }
    ]
  });
  const job = { type: "runecraft", altar: RC_ALTARS.nature, fails: 0, trips: 0 };
  const botG = makeBot({ job, fixedPlan: { kind: "runecraft", altar: RC_ALTARS.nature } });
  await botG.runRunecraftJob(); // bank + withdraw glory(1), tal, 60gp, ess
  assert.equal(invCnt(995), 60, "expected 60gp safety net withdrawn with glory(1)");
  for (let i = 0; i < 8 && job.trips < 1; i++)
    await botG.runRunecraftJob();
  assert.equal(job.trips, 1);
  assert.ok(W.eq.some((e) => e.id === 1704), "glory(1) should discharge to 1704");
  assert.equal(invCnt(995), 60, "60gp fare stays available for return boat");

  // With 0gp, no Glory/Dueling, and no Shilo, refuse to depart
  resetWorld({
    tile: new Tile(3093, 3243, 0),
    altar: RC_ALTARS.nature,
    bank: { 1436: 25, 1462: 1, 995: 0 }
  });
  const job0 = { type: "runecraft", altar: RC_ALTARS.nature, fails: 0, trips: 0 };
  const bot0 = makeBot({ job: job0, fixedPlan: { kind: "runecraft", altar: RC_ALTARS.nature }, settings: { useTeleports: false } });
  await bot0.runRunecraftJob();
  assert.equal(bot0.activeJob, null);
  assert.equal(bot0.needsReaudit, true);
});

test("Law altar strips non-jewelry gear and leaves Entrana via leaveEntranaIfNeeded", async () => {
  const altar = RC_ALTARS.law;
  resetWorld({
    tile: new Tile(altar.entranaDock.x, altar.entranaDock.z, 1), // starts on Entrana ship deck (level 1)
    altar,
    inv: [],
    eq: [{ id: 1333, count: 1 }, { id: 1712, count: 1 }],
    bank: { 1436: 25, 1458: 1 }
  });
  const job = { type: "runecraft", altar, fails: 0, trips: 0 };
  const bot = makeBot({ job, fixedPlan: { kind: "runecraft", altar }, settings: { useTeleports: false } });
  await bot.runRunecraftJob(); // leaves Entrana with no essence
  assert.equal(W.leaves, 1);
  assert.equal(W.disembarks, 1);

  W.bankOpen = true;
  const ok = await bot.stripCombatGearForEntrana();
  assert.equal(ok, true);
  assert.equal(W.eq.some((e) => e.id === 1333), false, "weapon must be stripped");
  assert.equal(W.eq.some((e) => e.id === 1712), true, "teleport jewelry stays worn");
});

test("pickRunecraftPlan handles Chaos, Fire vs Cosmic priority, Law remainder, and Law cap", () => {
  // Chaos selected at lv35 when available
  resetWorld({ rcLevel: 35, bank: { 1436: 30, 1452: 1 } });
  const bChaos = makeBot();
  assert.equal(bChaos.pickRunecraftPlan()?.altar?.key, "chaos");

  // Chaos talisman hunted at lv35 when missing
  resetWorld({ rcLevel: 35, bank: { 1436: 30 } });
  const bHunt = makeBot();
  const huntPlan = bHunt.pickRunecraftPlan();
  assert.equal(huntPlan?.kind, "talisman_hunt");
  assert.equal(huntPlan?.talismanId, 1452);

  // Fire beats Cosmic when holding Dueling ring and !needsCosmicRestock
  resetWorld({ rcLevel: 30, bank: { 1436: 30, 1442: 1, 1454: 1, 2552: 1, 772: 1 } });
  const bFire = makeBot({ needsCosmicRestock: false });
  assert.equal(bFire.pickRunecraftPlan()?.altar?.key, "fire");

  // Cosmic beats Fire when needsCosmicRestock is true
  const bCos = makeBot({ needsCosmicRestock: true });
  assert.equal(bCos.pickRunecraftPlan()?.altar?.key, "cosmic");

  // Small Law remainder (<26 essence) crafts directly instead of mining
  resetWorld({ rcLevel: 54, bank: { 1436: 10, 1458: 1, 563: 9990 } });
  const bRem = makeBot();
  assert.equal(bRem.pickRunecraftPlan()?.kind, "runecraft");
  assert.equal(bRem.pickRunecraftPlan()?.altar?.key, "law");

  // Law cap hit (10,000) routes solely to Nature runes (with Glory to reach Karamja)
  resetWorld({ rcLevel: 54, bank: { 1436: 30, 1458: 1, 1462: 1, 563: 10000, 1712: 1 } });
  const bNat = makeBot();
  assert.equal(bNat.pickRunecraftPlan()?.altar?.key, "nature");
});

test("talisman hunt prioritizes target talisman ID over unrelated talismans", async () => {
  const spot = TALISMAN_HUNT_SPOTS[1462][0];
  resetWorld({
    tile: spot.tile,
    inv: Array.from({ length: 27 }, () => ({ id: 1436, count: 1 })), // only 1 free slot!
    ground: [
      { id: 1438, name: "Air talisman", tile: spot.tile },
      { id: 1462, name: "Nature talisman", tile: new Tile(spot.tile.x + 1, spot.tile.z, 0) }
    ]
  });
  const job = { talismanId: 1462, spot, phase: "fight", tries: 0, idle: 0, startedAt: Date.now() };
  const bot = makeBot({ job });
  await bot.runTalismanHuntJob();
  assert.deepEqual(W.takenGround, [1462], "must loot target Nature talisman first when nearly full");
});
