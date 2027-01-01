// What was written but never connected: antipoison works in ordinary fights, cooking keeps to the range closest to the bank,
// and nothing is imported without a use.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test, { beforeEach } from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const none = new Proxy(() => undefined, { get: () => () => null });
let clock, pack, bank, here, drinkWorks, range;
const drinkable = (id, name) => ({ id, name, count: 1, interact: async () => { if (drinkWorks) pack = pack.filter((i) => i.id !== id); return true; }, actions: () => ["Drink"] });
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, Tile, reader: {}, events: { on: () => () => 0 }, Game: { tile: () => here, inCombat: () => true, ingame: () => true }, Skills: { level: () => 50, xp: () => 0, hpFraction: () => 1 },
  Inventory: { items: () => pack, countById: (id) => pack.filter((i) => i.id === id).length, count: () => 0, free: () => 28 - pack.length, used: () => pack.length, first: () => null, isFull: () => false },
  Equipment: { items: () => [], contains: () => false }, Trade: { active: () => false }, ChatDialog: { isMakeMenu: () => false, canContinue: () => false, isOpen: () => false },
  Locs: { query: () => ({ name: () => ({ withinOf: () => ({ nearest: () => range }) }) }) },
  Bank: { isOpen: () => bank !== null, count: (id) => bank?.get(id) ?? 0, countById: (id) => bank?.get(id) ?? 0, items: () => [...(bank ?? [])].map(([id, count]) => ({ id, count, name: `item ${id}` })) },
  Execution: { delayTicks: async () => {}, delayUntil: async (f) => Boolean(f()) }
}, { get: (o, k) => k in o ? o[k] : none });

const methods = async (path, key) => Object.values(await import(path)).find((v) => v?.[key]);
const combat = await methods("../src/activities/combat/combatCannon.js", "curePoison");
const upkeep = await methods("../src/core/upkeep.js", "cookRaw");
const hub = await methods("../src/trading/hub.js", "hear");
const { BANKS_2004, PVM_CAMPS, COOK_SPOTS } = await import("../src/data/world.js");

beforeEach(() => { clock = 1e12; Date.now = () => clock; pack = []; bank = null; here = new Tile(3110, 9936); drinkWorks = true; range = {}; });
const ANTIPOISON = 175, SUPER = 2448;
const fighter = (more = {}) => ({ ...combat, activeJob: { type: "pvm_camp" }, poisonedUntil: 0, lines: [], log(line) { this.lines.push(line); }, ...more });

test("the chat line starts it, one dose ends it", async () => {
  const bot = fighter();
  pack = [drinkable(ANTIPOISON, "Antipoison(3)"), drinkable(SUPER, "Superantipoison(4)")];
  assert.equal(await bot.curePoison(), false);
  bot.hearPoison("You have been poisoned!");
  assert.equal(await bot.curePoison(), true);
  assert.equal(pack.length, 1);
  assert.equal(await bot.curePoison(), false);
});

test("a dose that did not go down is tried again, and poison wears off by itself", async () => {
  const bot = fighter();
  pack = [drinkable(ANTIPOISON, "Antipoison(3)")];
  bot.hearPoison("You have been poisoned!");
  drinkWorks = false;
  await bot.curePoison();
  assert.ok(bot.poisonedUntil > clock);
  clock += 17 * 60000;
  assert.equal(await bot.curePoison(), false);
});

test("a dose that may belong to a quest or another bot is not touched, nor one while the bank is open", async () => {
  pack = [drinkable(ANTIPOISON, "Antipoison(3)")];
  for (const activeJob of [{ type: "native_quest" }, { type: "pickup" }, null]) {
    const bot = fighter({ activeJob });
    bot.hearPoison("You have been poisoned!");
    assert.equal(await bot.curePoison(), false);
  }
  const bot = fighter();
  bot.hearPoison("You have been poisoned!");
  bank = new Map();
  assert.equal(await bot.curePoison(), false);
  assert.equal(pack.length, 1);
});

test("only the game itself is believed, not a player who says it", () => {
  const heard = [];
  const bot = { ...hub, recentMsgDedupe: new Map(), hearPipeBusy() {}, hearPoison: (text) => heard.push(text), getMyName: () => "Alice", isHubTradeEnabled: () => false };
  for (const [type, name] of [[2, "Joker"], [0, ""]]) {
    try { bot.hear(type, name, "You have been poisoned!"); } catch { /* the rest of the chat code is not the point here */ }
  }
  assert.equal(heard.length, 1);
});

test("the two camps near poison spiders are marked, and the camp's own place is looked up", () => {
  const { spots } = PVM_CAMPS.chaosdruid;
  assert.deepEqual(Object.keys(spots).filter((key) => spots[key].poisonous).sort(), ["Edgeville Dungeon", "Yanille Dungeon"]);
  assert.match(readFileSync("src/activities/combat/pvmCamps.js", "utf8"), /spots\?\.\[job\.subSpot\]\?\.poisonous/);
});

test("the bank gives the cure first, with combat potions off as well, but not what a quest waits for", async () => {
  const taken = async (options, more = {}) => {
    const looked = [];
    bank = new Map();
    globalThis.__rs2b0t.Bank.items = () => [ANTIPOISON, 2436].map((id) => ({ id, name: `item ${id}`, count: 1, ops: [] }));
    globalThis.__rs2b0t.Bank.withdrawXById = async (id) => { looked.push(id); pack.push({ id, name: `item ${id}`, count: 1 }); };
    pack = [];
    await fighter({ settings: { bool: () => true }, ...more }).withdrawCombatPotions("melee", options);
    return [...new Set(looked)];
  };
  const off = { settings: { bool: () => false } };
  assert.deepEqual(await taken({ poisonous: true }), [ANTIPOISON, 2436]);
  assert.deepEqual(await taken({}), [2436]);
  assert.deepEqual(await taken({ poisonous: true }, off), [ANTIPOISON]);
  assert.deepEqual(await taken({}, off), []);
  assert.deepEqual(await taken({ poisonous: true }, { ...off, questReserved: new Map([[ANTIPOISON, 1]]) }), []);
  assert.deepEqual(await taken({ poisonous: true }, { ...off, fleetStock: new Map([[ANTIPOISON, 1]]) }), []);
});

test("cooking stays at the range closest to the bank, wherever the bot stands and however often it fails", async () => {
  const walks = [];
  const tiles = { seers: BANKS_2004.seers.tile, catherby: BANKS_2004.catherby.tile, falador: BANKS_2004.faladorWest.tile, alKharid: BANKS_2004.alKharid.tile };
  let nearest = tiles.seers;
  const bot = { ...upkeep, log() {}, canTravelTo: () => true, isQuestConfirmedComplete: () => true, filterSpotsByRoute: (all) => all.filter((s) => s.route !== "alternative"), rawKeptForQuest: () => 0, heldCookableRaw: () => pack, resolveNearestBank: () => ({ tile: nearest }), safeWalkNear: async (_, __, label) => { walks.push(label); return true; } };
  pack = [{ id: 317, name: "Raw shrimps", count: 1, useOn: async () => {} }];
  const goesTo = async (...args) => { walks.length = 0; await bot.cookRaw(...args); return walks[0]; };
  here = new Tile(3110, 9936);
  assert.equal(await goesTo(317, tiles.catherby), "Catherby range");
  assert.equal(await goesTo(317, tiles.falador), "Al Kharid range"); // Catherby is closer only in a straight line
  assert.equal(await goesTo(), "Seers' Village range"); // no bank given: the one nearest to the bot
  nearest = tiles.alKharid;
  assert.equal(await goesTo(), "Al Kharid range");
  here = COOK_SPOTS.find((s) => s.label === "Seers' Village range").tile; // standing at another range changes nothing
  assert.equal(await goesTo(317, tiles.catherby), "Catherby range");

  here = COOK_SPOTS.find((s) => s.label === "Catherby range").tile;
  for (const found of [{}, null]) {
    range = found;
    for (let i = 0; i < 10; i++)
      assert.equal(await goesTo(317, tiles.catherby), undefined); // it is there and stays there
  }
});

test("nothing is imported without a use", () => {
  const idle = [];
  for (const file of readdirSync("src", { recursive: true }).filter((f) => f.endsWith(".js"))) {
    const code = readFileSync(`src/${file}`, "utf8");
    const body = code.replace(/^import\s*\{[^}]*\}\s*from.*$/gm, "").replace(/^\s*\/\/.*$/gm, "");
    for (const [, list] of code.matchAll(/^import\s*\{([^}]*)\}\s*from/gm))
      for (const name of list.split(",").map((part) => part.trim().split(/\s+as\s+/).pop()).filter(Boolean))
        if (!new RegExp(`(?<![\\w$])(?<!(?<!\\.\\.)\\.)${name.replace(/\$/g, "\\$")}(?![\\w$])`).test(body))
          idle.push(`${file}: ${name}`);
  }
  assert.deepEqual(idle, []);
});

test("what the client calls by name is there", () => {
  const code = readFileSync("src/MaxPlanner.js", "utf8");
  for (const hook of ["onStart", "onStop", "onPause", "onResume", "stallDetails", "failureEvidence"])
    assert.ok(new RegExp(`^  (async )?${hook}\\(`, "m").test(code) || /playerControl/.test(code) && /onPause|onResume/.test(hook), hook);
});
