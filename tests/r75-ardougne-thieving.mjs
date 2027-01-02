// node --test tests/r75-ardougne-thieving.mjs
// Offline tests for Phase 3 Ardougne Thieving & Baker's stall hardening.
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
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
function reset(opts = {}) {
  W = {
    tile: opts.tile ?? new Tile(2654, 3308, 0),
    inv: (opts.inv ?? []).map((x) => ({ ...x })),
    bank: new Map(Object.entries(opts.bank ?? {}).map(([k, v]) => [Number(k), v])),
    bankOpen: false,
    combat: opts.combat ?? false,
    hp: opts.hp ?? 1,
    maxHp: opts.maxHp ?? 50,
    thievingLvl: opts.thievingLvl ?? 60,
    xp: opts.xp ?? 300000,
    tick: opts.tick ?? 100,
    eaten: [],
    deposited: [],
    keepSeen: [],
    walks: [],
    stallDrops: opts.stallDrops ?? [1891], // Cake
    stallFound: opts.stallFound ?? true
  };
}

const NAMES = { 995: "Coins", 1511: "Logs", 1891: "Cake", 1893: "2/3 cake", 1895: "Slice of cake", 2309: "Bread", 385: "Shark", 1978: "Cup of tea", 1980: "Empty cup" };
const itemView = (i) => ({
  id: i.id,
  count: i.count,
  name: i.name ?? NAMES[i.id] ?? `Item${i.id}`,
  ops: () => [],
  actions: () => ["Eat", "Drop", "Drink"],
  interact: async (act) => {
    if (act === "Eat") {
      W.eaten.push(i.id);
      W.hp = Math.min(1, W.hp + 0.12);
      const idx = W.inv.indexOf(i);
      if (idx >= 0) W.inv.splice(idx, 1);
      return true;
    }
    if (act === "Drop") {
      const idx = W.inv.indexOf(i);
      if (idx >= 0) W.inv.splice(idx, 1);
      return true;
    }
    return true;
  }
});

function queryOf(list, mapper) {
  let rows = [...list];
  const q = {
    within: (d) => { rows = rows.filter((x) => cheb(x.tile, W.tile) <= d); return q; },
    withinOf: (t, d) => { rows = rows.filter((x) => cheb(x.tile, t) <= d); return q; },
    name: (...nms) => { const s = new Set(nms.map((n) => n.toLowerCase())); rows = rows.filter((x) => s.has(x.name.toLowerCase())); return q; },
    action: () => q,
    where: (fn) => { rows = rows.filter((x) => fn(mapper(x))); return q; },
    nearest: () => (rows[0] ? mapper(rows[0]) : null),
    first: () => (rows[0] ? mapper(rows[0]) : null),
    results: () => rows.map(mapper)
  };
  return q;
}

globalThis.__rs2b0t = {
  apiVersion: 1,
  Tile,
  Game: {
    tile: () => W.tile,
    ingame: () => true,
    inCombat: () => W.combat,
    tick: () => W.tick,
    setCombatStyle: () => {}
  },
  Skills: {
    level: (s) => (s === "thieving" ? W.thievingLvl : s === "hitpoints" ? W.maxHp : 50),
    effective: (s) => (s === "thieving" ? W.thievingLvl : 50),
    xp: (s) => (s === "thieving" ? W.xp : 100000),
    hpFraction: () => W.hp
  },
  Inventory: {
    items: () => W.inv.map(itemView),
    countById: (id) => W.inv.filter((i) => i.id === id).reduce((s, i) => s + i.count, 0),
    free: () => 28 - W.inv.length,
    used: () => W.inv.length,
    isFull: () => W.inv.length >= 28
  },
  Equipment: { items: () => [], contains: () => false },
  Bank: {
    isOpen: () => W.bankOpen,
    items: () => [...W.bank].filter(([, c]) => c > 0).map(([id, count]) => itemView({ id, count })),
    waitReady: async () => true,
    close: async () => { W.bankOpen = false; },
    depositAllMatching: async (pred) => {
      for (const it of [...W.inv]) {
        if (!pred(itemView(it))) { W.keepSeen.push(itemView(it).name); continue; }
        W.deposited.push(it.id);
        W.bank.set(it.id, (W.bank.get(it.id) ?? 0) + it.count);
        W.inv.splice(W.inv.indexOf(it), 1);
      }
      return true;
    }
  },
  Locs: {
    query: () => queryOf(
      W.stallFound ? [{ name: "Baker's stall", tile: new Tile(2667, 3310, 0) }] : [],
      (l) => ({
        name: l.name,
        tile: () => l.tile,
        interact: async () => {
          if (W.combat) return false;
          const drop = W.stallDrops.shift();
          if (drop && W.inv.length < 28) {
            W.inv.push({ id: drop, count: 1 });
            W.xp += 16;
          }
          return true;
        }
      })
    )
  },
  Npcs: {
    query: () => queryOf(W.npcs ?? [], (n) => ({
      name: n.name,
      tile: () => n.tile,
      valid: () => true,
      targetsMe: () => !!n.targetsMe,
      interact: async () => true
    }))
  },
  GroundItems: { query: () => queryOf([], (x) => x) },
  ChatDialog: { isOpen: () => false, canContinue: () => false, options: () => [], texts: () => [] },
  Shop: { isOpen: () => false },
  Trade: { active: () => false },
  Execution: {
    delayTicks: async (n = 1) => { W.tick += n; if (W.onTick) W.onTick(); },
    delayUntil: async (fn) => { W.tick += 1; if (W.onTick) W.onTick(); return !!fn(); },
    delay: async () => {}
  },
  Traversal: {
    walkTo: async (t) => { W.walks.push(t); W.tile = new Tile(t.x, t.z, t.level ?? 0); return true; },
    walkResilient: async (t) => { W.walks.push(t); W.tile = new Tile(t.x, t.z, t.level ?? 0); return true; }
  },
  Reachability: { canReach: () => false, canStep: () => true, walkable: () => true, probeable: () => true },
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

const { CAKE_STALL, COIN_TARGETS, THIEVING_TRAINING_LADDER, isArdougneTarget } = await import("../src/data/world.js");
const { upkeepMethods } = await import("../src/core/upkeep.js");
const { thievingFiremakingMethods } = await import("../src/activities/skills/thievingFiremaking.js");
const { qmDeliveryMethods } = await import("../src/mesh/quartermaster/qmDelivery.js");

function makeBot(opts = {}) {
  const logs = [];
  return {
    ...upkeepMethods,
    ...thievingFiremakingMethods,
    ...qmDeliveryMethods,
    logs,
    status: "",
    mode: opts.mode ?? "thieving",
    stallLockout: false,
    stallLockoutUntil: 0,
    stallStandAlt: false,
    thieving: { stunnedUntil: 0, pickpockets: 0, stallSteals: 0, badSpots: new Map() },
    wd: { at: 0 },
    mesh: { breakSince: 0 },
    activeJob: opts.job ?? null,
    log: (m) => logs.push(m),
    recordError: (k, e) => { throw new Error(`${k}: ${e.message}`); },
    hasUrgentQmInterrupt: () => false,
    qmBreakWanted: () => !!opts.qmBreak,
    momentReason: () => null,
    isNearAnyBank: () => false,
    suspendTaskForQuartermaster: () => {},
    holdForQuartermaster: () => true,
    isSkillDisabled: () => false,
    filterSpotsByRoute: (xs) => xs,
    sortSpots: () => {},
    canTravelTo: opts.canTravelTo ?? (() => true),
    foodCount: () => W.bank.get(385) ?? 0,
    heldFood: () => {
      const f = W.inv.find((i) => i.id === 1891 || i.id === 1893 || i.id === 1895 || i.id === 385);
      return f ? itemView(f) : null;
    },
    withdrawFood: async () => ({ total: 0 }),
    walkToNearestBank: async (pref) => { if (pref?.tile) W.tile = new Tile(pref.tile.x, pref.tile.z, 0); return true; },
    openBankReady: async () => { W.bankOpen = true; return true; },
    goToOpenBank: async () => { W.bankOpen = true; return true; },
    closeBankAndSync: async () => { W.bankOpen = false; },
    safeWalkNear: opts.safeWalkNear ?? (async (t) => { W.walks.push(t); W.tile = new Tile(t.x, t.z, t.level ?? 0); return true; }),
    checkJobSkillGoal: () => null,
    completeSkillGoal: () => {},
    clearLockedTask: () => {},
    noteGivenUp: () => {},
    noteObservedProgress: () => {}
  };
}

test("Paladin (70) and Hero (80) are in COIN_TARGETS, ladder, and isArdougneTarget", () => {
  const pal = COIN_TARGETS.find((t) => t.level === 70);
  const hero = COIN_TARGETS.find((t) => t.level === 80);
  assert.ok(pal && pal.npcs.includes("Paladin"));
  assert.ok(hero && hero.npcs.includes("Hero"));
  assert.ok(THIEVING_TRAINING_LADDER.some((t) => t.level === 70 && t.npc === "Paladin" && t.hurt === 3));
  assert.ok(THIEVING_TRAINING_LADDER.some((t) => t.level === 80 && t.npc === "Hero" && t.hurt === 4));
  assert.equal(isArdougneTarget({ tile: new Tile(2578, 3293, 1) }), true, "Ardougne Castle Paladin");
  assert.equal(isArdougneTarget({ tile: new Tile(2621, 3293, 0) }), true, "Ardougne Men");
  assert.equal(isArdougneTarget({ tile: new Tile(2647, 3364, 0) }), true, "Ardougne Farmers");
});

test("stockFromStall returns full_junk when full of non-food and Mode C banks keeping Coins", async () => {
  reset({
    tile: CAKE_STALL.stand,
    thievingLvl: 55,
    inv: [
      { id: 995, count: 500 },
      ...Array.from({ length: 27 }, () => ({ id: 1511, count: 1 }))
    ]
  });
  const target = THIEVING_TRAINING_LADDER.find((t) => t.npc === "Knight of Ardougne");
  const job = { target, fails: 0, lastXp: W.xp, lastXpAt: Date.now(), noXpRounds: 0 };
  const bot = makeBot({ job });
  assert.equal(await bot.stockFromStall(14), "full_junk");

  await bot.runThievingJob();
  assert.ok(W.deposited.includes(1511), "should bank junk logs");
  assert.ok(W.keepSeen.includes("Coins"), "must keep Coins when banking");
  assert.equal(W.inv.some((i) => i.id === 995), true);
});

test("Mode A counts repeated guard catches toward fails", async () => {
  reset({ tile: CAKE_STALL.stand, thievingLvl: 10, combat: true });
  const target = THIEVING_TRAINING_LADDER.find((t) => t.kind === "cake_stall");
  const job = { target, fails: 0, stallCatches: 0, lastXp: W.xp, lastXpAt: Date.now(), noXpRounds: 0 };
  const bot = makeBot({ job });
  W.onTick = () => { W.combat = false; };
  await bot.runThievingJob();
  assert.equal(job.stallCatches, 1);
  assert.equal(job.fails, 0);
  W.combat = true;
  await bot.runThievingJob();
  W.combat = true;
  await bot.runThievingJob();
  assert.equal(job.stallCatches, 3);
  assert.equal(job.fails, 1);
});

test("fleeStall eats held cake while fleeing at low HP", async () => {
  reset({
    tile: CAKE_STALL.stand,
    hp: 0.3,
    combat: true,
    inv: [{ id: 1891, count: 1 }]
  });
  let ticks = 0;
  W.onTick = () => { if (++ticks >= 2) W.combat = false; };
  const bot = makeBot();
  await bot.fleeStall();
  assert.deepEqual(W.eaten, [1891], "should eat held cake while fleeing");
});

test("recoverForThieving prefers adjacent Baker's stall over banked sharks and freeFoodStall bounds distance", async () => {
  reset({
    tile: new Tile(2654, 3308, 0),
    thievingLvl: 55,
    hp: 0.3,
    bank: { 385: 20 },
    stallDrops: [1891, 1891, 1891, 1891]
  });
  const bot = makeBot();
  const job = { stocking: false, resting: false };
  const acted = await bot.recoverForThieving(job, 3);
  assert.equal(acted, true);
  assert.equal(W.bankOpen, false, "must use free adjacent Baker's stall instead of withdrawing banked sharks");

  // Far away across the map -> freeFoodStall returns null
  reset({ tile: new Tile(2400, 3100, 0), thievingLvl: 55 });
  assert.equal(bot.freeFoodStall(), null);
});

test("pickpocketOnce preserves Coins on full pack and records walkFails on shut-in NPC", async () => {
  reset({
    inv: [
      { id: 995, count: 1200 },
      ...Array.from({ length: 27 }, () => ({ id: 1511, count: 1 }))
    ]
  });
  const bot = makeBot();
  await bot.pickpocketOnce(["Knight of Ardougne"], new Tile(2654, 3308, 0));
  assert.ok(W.keepSeen.includes("Coins"));
  assert.ok(W.deposited.includes(1511));

  // Unreachable shut-in NPC increments job.walkFails
  reset({ tile: new Tile(2654, 3308, 0), inv: [] });
  W.npcs = [{ name: "Knight of Ardougne", tile: new Tile(2656, 3308, 0) }];
  const job = { walkFails: 0 };
  const botFail = makeBot({ safeWalkNear: async () => false });
  const ok = await botFail.pickpocketOnce(["Knight of Ardougne"], new Tile(2654, 3308, 0), { job });
  assert.equal(ok, false);
  assert.equal(job.walkFails, 1);
});

test("breakForQuartermaster yields cleanly from earn_gold mode", () => {
  reset({ tile: new Tile(2654, 3308, 0) });
  W.npcs = [];
  const bot = makeBot({ mode: "earn_gold", qmBreak: true, job: { type: "pickpocket" } });
  assert.equal(bot.breakForQuartermaster(), true);
  assert.equal(bot.activeJob, null);
});
