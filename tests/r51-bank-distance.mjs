// The bank a bot goes to when nobody names one is the nearest on foot, above and below ground
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
// As in the client: other tiles of the same banks, in its own order
const CLIENT_BANKS = Object.entries({
  "Varrock East": [3253, 3420], "Varrock West": [3185, 3440], "Al Kharid": [3269, 3167], "Draynor": [3093, 3243], "Falador East": [3013, 3355],
  "Falador West": [2946, 3369], "Edgeville": [3094, 3493], "Seers": [2725, 3491], "Catherby": [2809, 3441], "Yanille": [2612, 3092],
  "Ardougne West": [2616, 3332], "Ardougne East": [2655, 3283], "Canifis": [3512, 3480], "Shilo Village": [2852, 2954], "Zanaris": [3153, 9576],
  "Fishing Guild": [2586, 3420], "Legends Guild": [2732, 3378, 2], "Shantay Pass": [3308, 3120], "Grand Tree": [2449, 3482, 1]
}).map(([name, t]) => ({ name, tile: new Tile(...t) }));
let here = new Tile(3200, 3200);
const no = () => false;
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, Tile, BANK_LOCATIONS: CLIENT_BANKS, bankUnlocked: () => true, nearestBank: () => null, Game: { tile: () => here, inCombat: no, ingame: () => true },
  Skills: { level: () => 99, xp: () => 0, hpFraction: () => 1 }, events: { on: () => no }
}, { get: (o, k) => k in o ? o[k] : new Proxy(() => undefined, { get: () => () => null }) });

const { navigationMethods } = await import("../src/services/navigation/navigation.js");
const { combatCannonMethods } = await import("../src/activities/combat/combatCannon.js");
const { bankWalkTiles } = await import("../src/services/navigation/bankDistance.js");
const { BANK_DISTANCES, BANK_DISTANCE_STANDS } = await import("../src/data/bankDistances.js");
const { BANKS_2004, BANKS_2004_LIST } = await import("../src/data/world.js");
const { isSameSideOfMountain, isKaramjaTile } = await import("../src/core/abiHelpers.js");

const CLOSED = ["Canifis bank", "Zanaris bank", "Shilo Village bank", "Fishing Guild bank", "Legends Guild"];
const bot = (o = {}) => ({
  ...navigationMethods, bankRouteFails: new Map(), settings: { bool: (_, v) => v, num: (_, v) => v }, recordError(k, e) { throw e; }, log() {},
  isValid2004BankTile: () => true, isBankLocationUsable(b) { return !CLOSED.includes(this.normalizeBankEntry(b).name); },
  canTravelTo: (t) => isKaramjaTile(here) || isSameSideOfMountain(here, t), ...o
});
const from = (x, z, level = 0, o = {}) => { here = new Tile(x, z, level); return bot(o).resolveNearestBank()?.name; };

test("in a dungeon: the bank nearest to its way out, not the one furthest north", () => {
  assert.equal(from(3025, 9735), "Falador East bank", "Dwarven Mine");
  assert.equal(from(3040, 9775), "Falador East bank", "Dwarven Mine, north");
  assert.equal(from(3113, 9838), "Edgeville bank", "hill giants: the hut above them needs a key");
  assert.equal(from(3183, 9884), "Varrock East bank", "Varrock sewers");
  assert.equal(from(2892, 9907), "Falador West bank", "below the Heroes' Guild");
  assert.equal(from(2580, 9520), "Yanille bank", "Yanille agility dungeon");
});
test("above ground: by the way there is, not straight through water and walls", () => {
  assert.equal(from(3183, 3180), "Draynor Village bank", "Lumbridge Swamp");
  assert.equal(from(2897, 3565), "Falador West bank", "Burthorpe");
  assert.equal(from(2908, 3294), "Falador East bank", "coast at the Crafting Guild");
  assert.equal(from(2767, 3122), "Ardougne South bank", "Karamja, by ship from Brimhaven");
  assert.equal(from(2571, 3463), "Ardougne North bank", "Dwarf Cannon's camp");
});
test("next to a bank it is that bank, also from the floor above", () => {
  for (const b of BANKS_2004_LIST.filter((b) => !CLOSED.includes(b.name) && !["castleWars", "gnomeSouth"].includes(b.key)))
    assert.equal(from(b.tile.x + 2, b.tile.z + 2), b.name);
  assert.equal(from(2711, 3471, 1), "Seers' Village bank", "spinning wheel");
});
test("a closed or held bank is passed over for the next nearest on foot", () => {
  assert.equal(from(3025, 9735, 0, { isBankRouteHeld: (t) => t.x === BANKS_2004.faladorEast.tile.x }), "Falador West bank");
  assert.equal(from(3503, 3477), "Varrock East bank", "Canifis closed");
  assert.equal(from(3503, 3477, 0, { isBankLocationUsable: () => true }), "Canifis bank");
});
test("a place the table does not know still gets a bank, and nothing at all gives no distance", () => {
  assert.equal(BANK_DISTANCES["1_1"], undefined);
  assert.ok(from(40, 40));
  assert.equal(bankWalkTiles(null, BANKS_2004.seers.tile), Infinity);
  assert.ok(bankWalkTiles(new Tile(40, 40), BANKS_2004.seers.tile) < Infinity);
});
test("the cannon's bank on the way counts the walk too", () => {
  here = new Tile(3025, 9735);
  const b = { ...bot(), ...combatCannonMethods };
  b.isBankLocationUsable = (x) => !CLOSED.includes(x.name);
  assert.equal(b.bankOnTheWay(here, new Tile(3041, 9762)).name, "Falador East bank");
});
test("every bank of the list has its column in the table", () => {
  for (const b of BANKS_2004_LIST) {
    const s = BANK_DISTANCE_STANDS.find((x) => x.key === b.key);
    assert.deepEqual([s?.x, s?.z, s?.level], [b.tile.x, b.tile.z, b.tile.level ?? 0], b.name);
  }
  for (const [k, row] of Object.entries(BANK_DISTANCES))
    assert.equal(row.length, BANK_DISTANCE_STANDS.length * 2, k);
});

// The map check: the server's map against the table, and against every place the script names
const ROOT = process.env.CONTENT_ROOT;
test("map check", { skip: (!ROOT || !existsSync(`${ROOT}/maps`)) && "no CONTENT_ROOT" }, async (t) => {
  const { loadWorld } = await import("../scripts/world-map.mjs"), { BANK_STANDS, bankTable, measure, tableSource } = await import("../scripts/build-bank-distances.mjs");
  const world = loadWorld(ROOT), ways = measure(world);
  await t.test("the table is the one this map gives", () => {
    const now = readFileSync(new URL("../src/data/bankDistances.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
    assert.ok(now === tableSource(bankTable(world, ways)), "run scripts/build-bank-distances.mjs");
  });
  await t.test("from hardly any place of the script does a bot walk more than 40 tiles too far", () => {
    const src = new URL("../src/", import.meta.url), places = new Map();
    for (const f of readdirSync(src, { recursive: true }).filter((f) => /\.js$/.test(f) && !/bankDist/.test(f)))
      for (const [, x, z, l] of readFileSync(new URL(f.replace(/\\/g, "/"), src), "utf8").matchAll(/\b(?:\w*Tile|\w*[aA]t)\((\d{4}), ?(\d{4,5})(?:, ?(\d))?\)/g))
        places.set(`${x},${z},${l ?? 0}`, f);
    const open = BANK_STANDS.map(([key], i) => ({ i, bank: BANKS_2004[key] })).filter(({ bank }) => bank && !CLOSED.includes(bank.name) && !["castleWars", "gnomeSouth"].includes(bank.key));
    let n = 0;
    const bad = [];
    for (const [k, f] of places) {
      const [x, z, level] = k.split(",").map(Number), stands = world.standsAt({ x, z, level });
      here = new Tile(x, z, level);
      const way = ({ i }) => Math.min(...stands.map((s) => ways[i][s]).filter((d) => d >= 0), Infinity);
      const allowed = open.filter(({ bank }) => bot().canTravelTo(bank.tile)), best = Math.min(...allowed.map(way));
      if (best === Infinity)
        continue;
      n++;
      const name = bot({ isBankLocationUsable(b) { return open.some((o) => o.bank.name === this.normalizeBankEntry(b).name); } }).resolveNearestBank().name;
      const got = way(allowed.find(({ bank }) => bank.name === name));
      if (got - best > 40)
        bad.push(`${f} ${k}: ${name}, ${got} instead of ${best} tiles`);
    }
    assert.ok(n > 1000, `only ${n} places`);
    t.diagnostic(`${bad.length} of ${n} places`);
    assert.ok(bad.length <= n * 0.02, bad.join("\n"));
  });
});
