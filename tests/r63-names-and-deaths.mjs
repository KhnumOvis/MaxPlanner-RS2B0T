// Every name in src/ is declared or imported; a full pack no longer breaks two quests; and a training spot that keeps killing the
// bot is left alone for a while.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test, { beforeEach } from "node:test";
import { missingNames } from "../scripts/check-names.mjs";

const SHOW = { "/src/quests/throne.js": "tomGetCake, CAKE_STALL", "/src/quests/p2pQuick.js": "gcSearchCrates" };
registerHooks({ load(url, context, next) {
  const res = next(url, context);
  const names = Object.entries(SHOW).find(([file]) => url.endsWith(file))?.[1];
  return names ? { ...res, source: `${Buffer.from(res.source)}\nexport { ${names} };` } : res;
} });

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
let here, pack, level, equipment;
const none = new Proxy(() => undefined, { get: () => () => null });
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, Tile, Game: { tile: () => here, inCombat: () => false, tick: () => 0, ingame: () => true }, events: { on: () => () => 0 },
  Skills: { level: () => level, effective: () => level, xp: () => 0, hpFraction: () => 1 },
  Inventory: { items: () => pack, countById: (id) => pack.filter((i) => i.id === id).length, count: () => 0, isFull: () => pack.length >= 28, free: () => 28 - pack.length, used: () => pack.length },
  Equipment: { items: () => equipment, contains: () => false }, Trade: { active: () => false },
  Execution: { delayTicks: async () => {}, delayUntil: async (f) => Boolean(f()) }, ChatDialog: { isOpen: () => false, canContinue: () => false }
}, { get: (o, k) => k in o ? o[k] : none });
const throne = await import("../src/quests/throne.js");
const quick = await import("../src/quests/p2pQuick.js");
const { combatCannonMethods } = await import("../src/activities/combat/combatCannon.js");
const { pvmCampMethods } = await import("../src/activities/combat/pvmCamps.js");
const { pvmDelegateMethods } = await import("../src/delegates/pvm.js");
const { questTrainingMethods } = await import("../src/activities/quests/questTraining.js");
const { skillPreferenceMethods } = await import("../src/planner/skills/preferences.js");
const { COMBAT_TIERS } = await import("../src/data/combat.js");
const { PVM_CAMPS } = await import("../src/data/world.js");

const realNow = Date.now;
let clock;
beforeEach(() => {
  here = new Tile(3200, 3200);
  level = 50;
  equipment = [];
  pack = Array.from({ length: 28 }, () => ({ id: 1, name: "Junk", actions: () => ["Drop"] }));
  clock = 1e12;
  Date.now = () => clock;
});
test.after(() => { Date.now = realNow; });

const HOUR = 3600000;
const tier = (name) => COMBAT_TIERS.find((t) => t.name === name);
const makeBot = (more = {}) => ({
  ...combatCannonMethods, ...pvmCampMethods, ...pvmDelegateMethods, ...questTrainingMethods, lines: [], saves: 0, combat: { deaths: [] }, cannon: {}, questMap: new Map(),
  log(line) { this.lines.push(line); }, saveState() { this.saves++; }, recordError(_, err) { throw err; }, noteQuestDeath() {}, noteHuntDeath() {}, isCannonOut: () => false,
  meleeAvg: () => level, canTravelTo: () => true, isAlternativeRoute: () => false, filterSpotsByRoute: skillPreferenceMethods.filterSpotsByRoute,
  foodCount: () => 20, isMeshEnabled: () => false, isSkillDisabled: () => false, resolveEffectiveMeleeStyle: () => "strength",
  settings: { str: (_, fallback) => fallback, bool: (_, fallback) => fallback, num: (_, fallback) => fallback }, stopBuiltin() { this.delegate = null; }, ...more
});
const die = (bot, job, times = 1, gap = 60000) => {
  for (let i = 0; i < times; i++) {
    clock += gap;
    bot.activeJob = job;
    bot.onDeath();
  }
};
const fight = (name) => ({ type: "combat", tier: tier(name) });

test("every name in src/ is declared or imported", () => assert.deepEqual(missingNames(), []));

test("the check finds a wrong name, a forgotten import, one the browser also has, and an import of something that isn't there", () => {
  const found = missingNames(process.cwd(), new Map([["src/zz-broken.js",
    "import { itemName, notThere } from \"./data/items.js\";\nexport const a = () => WRONG_NAME;\nexport const b = () => invFree();\nexport const c = () => status;\nexport const d = [itemName, notThere, setTimeout];\n"]]));
  assert.deepEqual(found.map((line) => line.split(" ")[0]).sort(), ["src/zz-broken.js:1", "src/zz-broken.js:2", "src/zz-broken.js:3", "src/zz-broken.js:4"]);
});

test("Throne of Miscellania: a full pack without bread is banked at the cake stall", async () => {
  here = throne.CAKE_STALL.stand;
  const walks = [];
  const bot = { log() {}, hasUrgentQmInterrupt: () => false, safeWalkNear: async (tile) => { walks.push(tile); return true; }, openBankReady: async () => { walks.push("bank"); return false; } };
  assert.equal(await throne.tomGetCake(bot, { data: {} }), "in_progress");
  assert.equal(walks.length, 1);
});

test("Gertrude's Cat: a full pack is no error in the lumber yard, food is eaten for room", async () => {
  const eaten = [];
  const food = { id: 333, name: "Trout", actions: () => ["Eat"], interact: async (op) => { eaten.push(op); return true; } };
  await quick.gcSearchCrates({ log() {}, heldFood: () => food }, { data: {} });
  assert.deepEqual(eaten, ["Eat"]);
});

test("three deaths at one spot within half an hour: another one for two hours, then the old one again", () => {
  const bot = makeBot();
  const first = bot.combatTier();
  die(bot, { type: "combat", tier: first }, 2);
  assert.equal(bot.combatTier(), first, "two deaths are not enough");
  die(bot, { type: "combat", tier: first });
  const next = bot.combatTier();
  assert.notEqual(next, first);
  assert.ok(next.minAvg <= level);
  assert.ok(bot.lines.some((l) => l.includes(first.name) && /2 hours/.test(l)));
  assert.ok(bot.saves > 0);
  clock += 2 * HOUR + 1;
  assert.equal(bot.combatTier(), first);
});

test("deaths far apart or at different spots shut nothing", () => {
  const bot = makeBot();
  die(bot, fight("Moss giants"), 5, 16 * 60000);
  for (const name of ["Moss giants", "Falador guards", "Barbarian Village"])
    die(bot, fight(name), 1, HOUR);
  assert.equal(bot.fightBlocks?.size ?? 0, 0);
});

test("with the spots of its level shut, a bot gets an easier one, never a harder one, and none when all are shut", () => {
  level = 25;
  const bot = makeBot();
  const seen = [];
  for (let t = bot.combatTier(); t; t = bot.combatTier()) {
    assert.ok(!seen.includes(t.name), `${t.name} is not shut`);
    assert.ok(t.minAvg <= level, `${t.name} is too hard`);
    seen.push(t.name);
    die(bot, { type: "combat", tier: t }, 3);
  }
  assert.ok(seen.includes("Cows (NW of Lumbridge)"));
  assert.equal(bot.combatTier(), null);
  assert.equal(bot.combatReady(), false);
  assert.equal(bot.questTrainingTier("melee"), null);
  assert.equal(bot.questTrainingTier("magic"), null);
});

test("without deaths the choice is the same as before, also when no spot fits the level", () => {
  level = 5;
  const bot = makeBot({ canTravelTo: (t) => t === tier("Falador guards").anchor });
  assert.equal(bot.combatTier().name, "Falador guards");
});

test("camps: a shut one is passed over, and one Chaos Druid place does not shut the other", () => {
  const bot = makeBot({ getSnapshot: () => ({ xp: {}, meleeAvg: 50, combatLevel: 60, foodCount: 20, questMap: new Map(), bankStock: new Map(), usableStock: new Map(), levels: { agility: 50, thieving: 50 } }) });
  const plan = () => bot.pickNativePvMCampPlan();
  assert.equal(plan().campKey, "rockcrab");
  die(bot, { type: "pvm_camp", campKey: "rockcrab" }, 3);
  assert.equal(plan().campKey, "hillgiant");
  die(bot, { type: "pvm_camp", campKey: "hillgiant" }, 3);
  const druids = plan();
  assert.equal(druids.campKey, "chaosdruid");
  die(bot, { type: "pvm_camp", campKey: "chaosdruid", subSpot: druids.subSpot }, 3);
  assert.equal(plan().campKey, "chaosdruid");
  assert.notEqual(plan().subSpot, druids.subSpot);
  assert.ok(PVM_CAMPS.chaosdruid.spots[plan().subSpot]);
  die(bot, { type: "pvm_camp", campKey: "chaosdruid", subSpot: plan().subSpot }, 3);
  assert.equal(plan(), null);
});

test("dragons: counted although the built-in script is gone by then", () => {
  const bot = makeBot();
  for (let i = 0; i < 3; i++) {
    bot.delegate = { canonicalName: "JiveDragons" };
    die(bot, null);
  }
  assert.ok(bot.isFightSpotBlocked("JiveDragons"));
});

test("quests, hunts on order and other work shut no training spot", () => {
  const bot = makeBot();
  die(bot, { type: "native_quest", aioId: "throne" }, 3);
  die(bot, { type: "pvm_camp", campKey: "hillgiant", hunt: { camp: "hillgiant" } }, 3);
  die(bot, { type: "gather" }, 3);
  die(bot, null, 3);
  assert.equal(bot.fightBlocks?.size ?? 0, 0);
});
