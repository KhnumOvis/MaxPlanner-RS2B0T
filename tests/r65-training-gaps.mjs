// Ranged and Magic are trained without a quest, and a bot that only walks to and fro is noticed.
import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const none = new Proxy(() => undefined, { get: () => () => null });
let clock, here, levels, xp, pack;
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, Tile, reader: {}, events: { on: () => () => 0 }, Game: { tile: () => here, inCombat: () => false, ingame: () => true },
  Skills: { level: (s) => levels[s] ?? 1, xp: (s) => xp[s] ?? 0, hpFraction: () => 1 },
  Equipment: { items: () => [], contains: () => false }, Inventory: { items: () => pack, countById: (id) => pack.find((i) => i.id === id)?.count ?? 0, used: () => pack.length, free: () => 28 - pack.length },
  Trade: { active: () => false }, Shop: { isOpen: () => false }, Bank: { isOpen: () => false, items: () => [] }, ChatDialog: { canContinue: () => false, isOpen: () => false },
  Execution: { delayTicks: async () => {}, delayUntil: async (f) => Boolean(f()) }
}, { get: (o, k) => k in o ? o[k] : none });

const methods = async (path, key) => Object.values(await import(path)).find((v) => v?.[key]);
const training = await methods("../src/activities/quests/questTraining.js", "trainingKit");
const combat = await methods("../src/activities/combat/combatCannon.js", "startCombatTraining");
const kit = await methods("../src/activities/combat/fightKit.js", "readyToStrike");
const planner = await methods("../src/planner/skillPlanner.js", "selectNextFocusPass");
const goals = await methods("../src/planner/skills/milestones.js", "attachFocusGoal");
const tasks = await methods("../src/planner/skills/taskManager.js", "captureCurrentTaskState");
const prefs = await methods("../src/planner/skills/preferences.js", "filterSpotsByRoute");
const shops = await methods("../src/activities/utilities/shopAndTools.js", "startSkillShopJob");
const supply = await methods("../src/mesh/supplyPolicy.js", "askQm");
const runtime = await methods("../src/core/runtime.js", "watchdogTick");
const controls = await methods("../src/core/playerControls.js", "giveUpTask");

beforeEach(() => { clock = 1e12; Date.now = () => clock; here = new Tile(2664, 3340); levels = { hitpoints: 15, attack: 12, strength: 12, defence: 12, woodcutting: 20, fishing: 20, mining: 20 }; xp = {}; pack = []; });
const BOW = 841, BRONZE = 882, IRON = 884, AIR = 556, MIND = 558;
const no = () => false, nil = () => null;
const makeBot = ({ set = {}, ...more } = {}) => {
  const get = (key, fallback) => set[key] ?? fallback;
  return {
    ...planner, ...goals, ...tasks, ...prefs, ...shops, ...supply, ...training, ...combat, ...kit, ...runtime, ...controls,
    settings: { bool: get, num: get, str: get }, lines: [], log(line) { this.lines.push(line); }, saveState() {}, recordError(_, err) { throw err; },
    bankStock: new Map(), cachedBankOnly: new Map(), fleetStock: new Map(), questStatuses: [], questMap: new Map(), skillPlans: new Map(), supplyAsks: new Map(), skillRests: new Map(), skipped: new Set(), fightBlocks: new Map(),
    coins: 5000, spendableCoins() { return Math.max(0, this.coins - 2000); }, mustAskQm: no, resolveShopSource: () => ({ npc: "Lowe", approxCost: 3, stackable: true }), meshClaimSpot() {},
    canTravelTo: () => true, isMeshEnabled: no, isHubTradeEnabled: no, cannonReady: no, shouldPrepQuests: no, pickTrainRecipe: nil, pickEnchantJob: nil, pickRunecraftPlan: nil, pickAgilityCourse: nil, pickThievingTarget: nil,
    bestSourceFor: () => ({ id: 1 }), foodCount: () => 0, focus: null, lockedTask: null, suspendedTask: null, activeJob: null, lastActivityId: "train_focus",
    reports: ["ranged", "magic", "attack", "strength", "defence", "fishing", "mining", "woodcutting"].map((skill) => ({ skill })),
    activityByMode: new Map(), mesh: {}, wd: { sig: "", at: clock, checkedAt: 0, warned: false, resets: [] }, stallDetails: () => "", ...more
  };
};
const owned = (...ids) => new Map(ids.map((id) => [id, id === BOW ? 1 : 200]));

test("Ranged lags behind: its supplies are bought one after the other, then the fight begins", () => {
  levels.magic = 30;
  const bot = makeBot();
  assert.equal(bot.startTrainJob(), true);
  assert.deepEqual([bot.focus.skill, bot.focus.mode, bot.activeJob.type, bot.activeJob.id], ["ranged", "fight", "shop", BOW]);
  bot.bankStock = owned(BOW);
  bot.startTrainJob();
  assert.deepEqual([bot.activeJob.type, bot.activeJob.id, bot.activeJob.qty], ["shop", BRONZE, 150]);
  bot.bankStock = owned(BOW, BRONZE);
  assert.equal(bot.startTrainJob(), true);
  assert.deepEqual([bot.activeJob.type, bot.activeJob.style, bot.activeJob.tier.name], ["combat", "ranged", "Cows (Ardougne)"]);
  assert.equal(bot.focus.skillGoal.skill, "ranged");
  assert.equal(bot.lockedTask.skill, "ranged");
});

test("Magic the same with strike spells, and it stops at 25", () => {
  levels.ranged = 40;
  const bot = makeBot({ bankStock: owned(AIR, MIND) });
  assert.equal(bot.startTrainJob(), true);
  assert.equal(bot.activeJob.style, "magic");
  levels.magic = 25;
  assert.equal(bot.canTrainStyle("magic"), false);
  levels.ranged = 39;
  assert.equal(bot.canTrainStyle("ranged"), true);
});

test("melee keeps its turn, and so do the gathering skills", () => {
  const bot = makeBot({ bankStock: owned(BOW, BRONZE, AIR, MIND) });
  levels.ranged = levels.magic = 12;
  assert.equal(bot.selectNextFocusPass(bot.reports).mode, "combat");
  levels.attack = levels.strength = levels.defence = 35; // melee is ahead of the gathering skills
  assert.equal(bot.selectNextFocusPass(bot.reports).skill, "ranged");
  levels.ranged = levels.magic = 31;
  assert.equal(bot.selectNextFocusPass(bot.reports).mode, "gather");
});

test("without money, with the skill or all fights switched off, nothing of the kind is started", () => {
  assert.equal(makeBot({ coins: 2050 }).canTrainStyle("ranged"), false);
  assert.equal(makeBot({ coins: 2350, bankStock: owned(BOW) }).trainingPurchases("ranged")[0].qty, 60);
  assert.equal(makeBot({ bankStock: owned(BOW, BRONZE), set: { disabledSkills: "ranged" } }).canTrainStyle("ranged"), false);
  assert.equal(makeBot({ bankStock: owned(BOW, BRONZE), set: { disabledSkills: "combat" } }).canTrainStyle("ranged"), false);
});

test("a bot that has to ask gets one kind of arrow, and trains something else until they are there", () => {
  const asked = new Map();
  levels.magic = 30;
  const bot = makeBot({ mustAskQm: () => true, askQm: (id, qty) => asked.set(id, qty), isAskPending: (id) => asked.has(id) });
  assert.equal(bot.startTrainJob(), false);
  assert.deepEqual([...asked], [[BRONZE, 150], [BOW, 1]]);
  assert.equal(bot.canTrainStyle("ranged"), false);
  assert.notEqual(bot.ensureFocus().skill, "ranged");
  assert.equal(asked.has(IRON), false);
});

test("better opponents come with the level, never ones that ask for food", () => {
  const bot = makeBot();
  levels.ranged = 30;
  assert.match(bot.styleTrainingTier("ranged").name, /Cows/);
  levels.attack = levels.strength = levels.defence = 40;
  assert.equal(bot.styleTrainingTier("ranged").name, "Barbarian Village");
  levels.ranged = 15;
  assert.match(bot.styleTrainingTier("ranged").name, /Cows/);
});

test("the fight ends at the goal of its own skill", async () => {
  levels.ranged = 1;
  const bot = makeBot({ bankStock: owned(BOW, BRONZE), turnsBackFromFight: async () => false });
  bot.startCombatTraining(bot.styleTrainingTier("ranged"), { style: "ranged" });
  const job = bot.activeJob;
  job.skillGoal = bot.computeSkillStopTarget("ranged");
  levels.attack = 20; // a melee level changes nothing
  assert.equal(bot.checkSkillGoalReached(job.skillGoal), null);
  levels.ranged = 5;
  await bot.combatFight(job);
  assert.equal(job.phase, "finish");
  assert.equal(job.goalHit.skill, "ranged");
});

test("missing arrows rest Ranged, not melee", () => {
  const bot = makeBot();
  bot.leaveUnarmed({ style: "ranged" }, "no arrows", 3);
  assert.equal(bot.isSkillDisabled("ranged"), true);
  assert.equal(bot.isCombatOff(), false);
  bot.leaveUnarmed({ style: "ranged", campKey: "firegiant" }, "no arrows", 3);
  assert.equal(bot.isCombatOff(), true, "a camp would be chosen again");
});

// ---- Walking in circles ----
const circling = (more) => {
  const given = [];
  const bot = makeBot({ mode: "gather", activeJob: { type: "gather" }, focus: { skill: "mining", mode: "gather" }, giveUpTask: async (key, why) => { given.push([key, why]); }, ...more });
  return { bot, given };
};
const live = async (bot, minutes, each) => {
  for (let i = 0; i < minutes * 12; i++) {
    clock += 5000;
    each(i);
    await bot.watchdogTick();
  }
};
const pace = (i) => { here = new Tile(2664 + (i % 2) * 20, 3340); };

test("ten minutes of walking to and fro: the task is put aside", async () => {
  const { bot, given } = circling();
  await live(bot, 9, pace);
  assert.deepEqual(given, []);
  await live(bot, 2, pace);
  assert.deepEqual(given, [["skill:mining", "going in circles"]]);
});

test("banking the same things and eating on the way do not hide it", async () => {
  const { bot, given } = circling({ cachedBankOnly: new Map([[1, 50], [379, 100]]) });
  await live(bot, 12, (i) => {
    pace(i);
    bot.cachedBankOnly = new Map([[1, i % 2 ? 50 : 40], [379, 100 - (i >> 3)]]);
    pack = i % 2 ? [] : [{ id: 1, count: 10 }];
  });
  assert.equal(given.length, 1);
});

test("xp, more items, new ground, a quest's next step, standing and waiting are all left alone", async () => {
  const cases = {
    xp: [{}, (i) => { pace(i); xp.mining = i >> 5; }],
    items: [{}, (i, bot) => { pace(i); bot.cachedBankOnly = new Map([[1, i >> 5]]); }],
    ground: [{}, (i) => { here = new Tile(2000 + i * 8, 3340); }],
    quest: [{ activeJob: { type: "native_quest", aioId: "q" } }, (i, bot) => { pace(i); bot.activeJob.stage = `s${i >> 5}`; }],
    trade: [{ activeDeal: {} }, pace]
  };
  for (const [name, [more, step]] of Object.entries(cases)) {
    xp = {};
    const { bot, given } = circling(more);
    await live(bot, 40, (i) => step(i, bot));
    assert.deepEqual(given, [], name);
  }
  const { bot, given } = circling({ resetStalledTask: async () => true });
  await live(bot, 20, () => {});
  assert.deepEqual(given, [], "a bot that stands still is the older check's business");
});

test("what was put aside is not chosen again at once", async () => {
  const bot = makeBot({ activeJob: { type: "gather" }, focus: { skill: "mining", mode: "gather" }, mode: "gather", lockedTask: { skill: "mining" } });
  await live(bot, 11, pace);
  assert.equal(bot.isSkipped("skill:mining"), true);
  assert.equal(bot.isSkillDisabled("mining"), true);
  assert.equal(bot.lockedTask, null);
  assert.ok(bot.lines.some((line) => /going in circles: mining/.test(line)));
  assert.equal(bot.lines.some((line) => /by the player/.test(line)), false);
});

test("a delivery is started over in place, not given up", async () => {
  let over = 0;
  const { bot, given } = circling({ mode: "mesh_transfer", meshTransfer: { isQmBundle: true, role: "receiver", phase: "walk" }, resetStalledTask: async () => { over++; return true; } });
  await live(bot, 11, pace);
  assert.deepEqual([given.length, over], [0, 1]);
});
