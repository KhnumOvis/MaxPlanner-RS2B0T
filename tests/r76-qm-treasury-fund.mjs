// node --test tests/r76-qm-treasury-fund.mjs
// Offline tests for Phase 4: parameterized 100k QM treasury target, fund job dispatch, and coin hand-in carve-out.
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
    bank: new Map(Object.entries(opts.bank ?? {}).map(([k, v]) => [Number(k), v])),
    bankOpen: false,
    thievingLvl: opts.thievingLvl ?? 60,
    hp: 1,
    maxHp: 50,
    canReachArd: opts.canReachArd ?? true
  };
};

const invCoins = () => W.inv.filter((i) => i.id === 995).reduce((s, i) => s + i.count, 0);
globalThis.__rs2b0t = {
  apiVersion: 1,
  Tile,
  Game: { tile: () => W.tile, ingame: () => true, inCombat: () => false, tick: () => 1 },
  Skills: {
    level: (s) => (s === "thieving" ? W.thievingLvl : s === "hitpoints" ? W.maxHp : 50),
    effective: (s) => (s === "thieving" ? W.thievingLvl : 50),
    xp: () => 300000,
    hpFraction: () => W.hp
  },
  Inventory: {
    items: () => W.inv.map((i) => ({ ...i, name: i.id === 995 ? "Coins" : `Item${i.id}` })),
    countById: (id) => W.inv.filter((i) => i.id === id).reduce((s, i) => s + i.count, 0),
    free: () => 28 - W.inv.length,
    used: () => W.inv.length,
    isFull: () => W.inv.length >= 28
  },
  Equipment: { items: () => [], contains: () => false },
  Bank: {
    isOpen: () => W.bankOpen,
    items: () => [...W.bank].filter(([, c]) => c > 0).map(([id, count]) => ({ id, count, name: id === 995 ? "Coins" : `Item${id}` })),
    waitReady: async () => true,
    close: async () => { W.bankOpen = false; },
    depositAllMatching: async (pred) => {
      for (const it of [...W.inv]) {
        const view = { id: it.id, count: it.count, name: it.id === 995 ? "Coins" : `Item${it.id}` };
        if (!pred(view)) continue;
        W.bank.set(it.id, (W.bank.get(it.id) ?? 0) + it.count);
        W.inv.splice(W.inv.indexOf(it), 1);
      }
      return true;
    }
  },
  Locs: { query: () => ({ within: () => ({ nearest: () => null }) }) },
  Npcs: { query: () => ({ within: () => ({ nearest: () => null }) }) },
  GroundItems: { query: () => ({ within: () => ({ nearest: () => null }) }) },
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

const { qmProductionMethods } = await import("../src/mesh/quartermaster/qmProduction.js");
const { thievingFiremakingMethods } = await import("../src/activities/skills/thievingFiremaking.js");
const { shopAndToolsMethods } = await import("../src/activities/utilities/shopAndTools.js");
const { isArdougneTarget } = await import("../src/data/world.js");

function makeBot(opts = {}) {
  const settings = { qmTreasuryTargetGp: 0, enableHubTrading: true, ...opts.settings };
  const bot = {
    ...qmProductionMethods,
    ...thievingFiremakingMethods,
    ...shopAndToolsMethods,
    mesh: { peerId: "qm", qmJobs: {}, qmJobItems: new Map(), qmFunding: false, ...opts.mesh },
    cachedBankOnly: new Map(W.bank),
    coins: (W.bank.get(995) ?? 0) + invCoins(),
    hasAuditedBankOnce: true,
    goldShortfallTarget: 0,
    coinRequestGp: opts.coinRequestGp ?? 0,
    idNames: new Map(),
    questStatuses: [],
    wantedMap: new Map(),
    thieving: { stunnedUntil: 0, pickpockets: 0, stallSteals: 0, badSpots: new Map() },
    activeJob: opts.job ?? null,
    mode: "waiting",
    needsReaudit: false,
    status: "",
    logs: [],
    settings: {
      num: (k, d) => (typeof settings[k] === "number" ? settings[k] : d),
      bool: (k, d) => (typeof settings[k] === "boolean" ? settings[k] : d),
      str: (k, d) => (typeof settings[k] === "string" ? settings[k] : d)
    },
    log: (m) => bot.logs.push(m),
    isMeshEnabled: () => true,
    isActiveQuartermasterLeader: () => false,
    isFreeForQmJob: () => true,
    isFreeForHunt: () => true,
    isFreeForQmSelfJob: () => true,
    myQmJob: () => opts.order ?? null,
    myBuyOrder: () => null,
    buyCoinsMissing: () => 0,
    planQuestCoins: () => opts.questCoins ?? null,
    needsStarterKit: () => false,
    foodCount: () => 10,
    pickHubBuyerForItem: () => ({ partner: "Buyer", price: 150 }),
    canTravelTo: (t) => (isArdougneTarget({ tile: t }) ? W.canReachArd : true),
    goToOpenBank: async () => { W.bankOpen = true; return true; },
    closeBankAndSync: async () => {
      W.bankOpen = false;
      bot.cachedBankOnly = new Map(W.bank);
      bot.coins = (W.bank.get(995) ?? 0) + invCoins();
    }
  };
  return bot;
}

test("default qmTreasuryTargetGp=0 dispatches zero fund jobs and keeps 25k BOT_KEEP_COINS", () => {
  reset({ bank: { 995: 30000 } });
  const bot = makeBot();
  assert.equal(bot.qmTreasuryDeficit(), 0);
  const jobs = {};
  bot.assignFundJobs(jobs, [{ peerId: "a", side: "west", skills: { thieving: 80 } }], {}, 1000);
  assert.deepEqual(jobs, {});
  assert.equal(bot.meshSurplusOf(995), 5000, "idle rich bot must strictly keep 25,000 gp");
});

test("treasury hysteresis starts below 100k, holds until 120k, and caps at 3 Ardougne-first workers", () => {
  reset({ bank: { 995: 40000 } });
  const bot = makeBot({ settings: { qmTreasuryTargetGp: 100000 } });
  assert.equal(bot.qmTreasuryDeficit(), 60000);
  assert.equal(bot.mesh.qmFunding, true);

  // Hysteresis holds ON at 105k (below 120k)
  bot.cachedBankOnly.set(995, 105000);
  assert.equal(bot.qmTreasuryDeficit(), 0);
  assert.equal(bot.mesh.qmFunding, true);

  // Turns OFF at 120k and stays OFF at 105k
  bot.cachedBankOnly.set(995, 120000);
  assert.equal(bot.qmTreasuryDeficit(), 0);
  assert.equal(bot.mesh.qmFunding, false);
  bot.cachedBankOnly.set(995, 105000);
  assert.equal(bot.mesh.qmFunding, false);

  // Re-triggers below 100k and caps at 3, preferring west side + highest Thieving
  bot.cachedBankOnly.set(995, 40000);
  const workers = [
    { peerId: "e1", side: "east", skills: { thieving: 90 } },
    { peerId: "w1", side: "west", skills: { thieving: 55 } },
    { peerId: "w2", side: "west", skills: { thieving: 80 } },
    { peerId: "w3", side: "west", skills: { thieving: 70 } },
    { peerId: "w4", side: "west", skills: { thieving: 20 } }
  ];
  const jobs = {};
  bot.assignFundJobs(jobs, workers, {}, 5000);
  assert.deepEqual(Object.keys(jobs).sort(), ["w1", "w2", "w3"]);
  for (const j of Object.values(jobs)) {
    assert.equal(j.id, 995);
    assert.equal(j.fund, true);
    assert.equal(j.ardougne, true);
    assert.equal(j.qty, 20000);
  }
});

test("fund job carve-out exposes earned coins while non-fund broke bot exposes 0", () => {
  reset({ bank: { 995: 10000 } });
  const idle = makeBot();
  assert.equal(idle.meshSurplusOf(995), 0);

  reset({ bank: { 995: 25500 } });
  const worker = makeBot({ mesh: { peerId: "w1", qmJobs: {}, qmJobItems: new Map([[995, { own: 500 }]]) } });
  assert.equal(worker.meshSurplusOf(995), 25000);
});

test("meshCoinNeed supports explicit 100k coinRequestGp without altering default quest cap", () => {
  reset({ bank: { 995: 500 } });
  const botDefault = makeBot({ questCoins: { targetGp: 50000 } });
  assert.equal(botDefault.meshCoinNeed().gp, 12500, "quest coin cap stays at 13,000");

  const botReq = makeBot({ coinRequestGp: 100000 });
  assert.equal(botReq.meshCoinNeed().gp, 99500);
});

test("pickCoinTarget with preferArdougne picks highest available Ardougne NPC and falls back east", () => {
  for (const [lvl, expected] of [
    [80, "Ardougne Heroes"],
    [70, "Ardougne Castle Paladins"],
    [55, "Ardougne Knights"],
    [1, "Ardougne Men"]
  ]) {
    reset({ tile: new Tile(2654, 3308, 0), thievingLvl: lvl, canReachArd: true });
    const bot = makeBot();
    assert.equal(bot.pickCoinTarget({ neededGp: 20000, preferArdougne: true })?.label, expected);
  }

  // Broke east-side bot unable to reach Ardougne falls back cleanly
  reset({ tile: new Tile(3220, 3219, 0), thievingLvl: 45, canReachArd: false });
  const east = makeBot();
  const pick = east.pickCoinTarget({ neededGp: 10000, preferArdougne: true });
  assert.ok(pick && !isArdougneTarget(pick), `expected east-side fallback, got ${pick?.label}`);
});

test("tryStartQmJob launches forcePickpocket fund job and runEarnGoldJob banks earned coins first", async () => {
  reset({ tile: new Tile(2654, 3308, 0), bank: { 995: 500 }, thievingLvl: 70 });
  const order = { id: 995, qty: 20000, since: 1000, fund: true, ardougne: true };
  const bot = makeBot({ order });
  assert.equal(bot.tryStartQmJob(), true);
  assert.equal(bot.activeJob.type, "pickpocket", "must skip flax_sell when forcePickpocket is set");
  assert.equal(bot.activeJob.qmJob, true);
  assert.equal(bot.activeJob.target.label, "Ardougne Castle Paladins");
  assert.equal(bot.mesh.qmJobItems.get(995).own, 500);

  // Simulate earning 20,000 gp in inventory -> runEarnGoldJob banks coins before clearing activeJob
  W.inv.push({ id: 995, count: 20000 });
  await bot.runEarnGoldJob();
  assert.equal(W.bank.get(995), 20500);
  assert.equal(invCoins(), 0);
  assert.equal(bot.meshSurplusOf(995), 20000);
});
