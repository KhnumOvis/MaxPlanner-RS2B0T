// The Heroes' Guild and Shilo Village shops: who goes there, who does not, and that the figures are those of the server.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const no = () => false;
let here;
globalThis.__rs2b0t = {
  apiVersion: 1, Tile, reader: {}, events: { on: () => no }, Game: { tile: () => here }, Equipment: { contains: no, items: () => [] },
  Inventory: { items: () => [], countById: () => 0 }, Skills: { level: () => 70, xp: () => 0 }, Quests: { points: () => 100, all: () => [] }
};
const { SHOPS, SHOP_OPTIONS } = await import("../src/data/shops.js");
const { shopAndToolsMethods } = await import("../src/activities/utilities/shopAndTools.js");
const { qmProcurementMethods } = await import("../src/mesh/quartermaster/procurement.js");
const { qmProductionMethods } = await import("../src/mesh/quartermaster/qmProduction.js");
const { qmGearDemandMethods } = await import("../src/mesh/quartermaster/gearDemand.js");
const { qmOwnershipMethods } = await import("../src/mesh/quartermaster/ownership.js").then((m) => ({ qmOwnershipMethods: Object.values(m).find((v) => v?.qmCanWearEntry) }));
const NEW = ["helemos", "obli", "fernahei"], MACE = 1434, AXE = 1377, FLY_ROD = 309, BRONZE_BAR = 2349, MACHETE = 975, COOKED_MEAT = 2142, POT = 1931;

const bot = (done = ["shilo village", "heroes' quest"]) => ({
  ...shopAndToolsMethods, ...qmOwnershipMethods, ...qmGearDemandMethods, ...qmProductionMethods, ...qmProcurementMethods, mesh: { peers: new Map(), digests: new Map() }, questMap: new Map([["x", "complete"]]),
  isQuestConfirmedComplete: (q) => done.includes(q), canTravelTo: () => true, isSourceBlocked: no, referencePrice: () => null,
  idNames: new Map(), sortSpots: (l, at) => l.sort((a, b) => Math.hypot(at.x - a.tile.x, at.z - a.tile.z) - Math.hypot(at.x - b.tile.x, at.z - b.tile.z))
});

test("in Shilo Village a bot buys there, once the quest is done", () => {
  here = new Tile(2852, 2954);
  assert.equal(bot().resolveShopSource(FLY_ROD).npc, "Fernahei");
  assert.equal(bot().resolveShopSource(MACHETE).npc, "Obli");
  assert.equal(bot([]).resolveShopSource(MACHETE), null);
  assert.notEqual(bot([]).resolveShopSource(FLY_ROD).npc, "Fernahei");
});

test("nobody sails to Shilo Village for it", () => {
  for (here of [new Tile(2950, 3210), new Tile(3185, 3440), new Tile(2655, 3283)]) // Rimmington, Varrock, Ardougne
    for (const [id, rows] of Object.entries(SHOP_OPTIONS)) {
      const shop = bot().resolveShopSource(id);
      assert.ok(!["Obli", "Fernahei"].includes(shop?.npc), `${rows[0].shopItem} from ${here.x},${here.z}`);
      assert.ok(!["Obli", "Fernahei"].includes(bot().resolveQmShopSource(id)?.npc));
    }
});

test("the Quartermaster does not count on what only Shilo Village sells", () => {
  assert.equal(bot().isPurchasable(MACHETE), false);
  assert.equal(bot().isPurchasable(COOKED_MEAT), false);
  assert.equal(bot().isPurchasable(POT), true);
  assert.equal(bot().isPurchasable(BRONZE_BAR), true);
});

test("Helemos: only the Quartermaster, only after Heroes' Quest, by the guild's stairs, and not by himself", () => {
  here = new Tile(2946, 3369);
  assert.equal(bot().resolveShopSource(MACE), null);
  assert.equal(bot([]).resolveQmShopSource(MACE), null);
  const shop = bot().resolveQmShopSource(MACE);
  assert.equal(shop.npc, "Helemos"); assert.equal(shop.tile.level, 1); assert.equal(shop.stairs.up, 1738);
  assert.equal(bot().qmShelf(shop, MACE), 2);
  const b = bot();
  const needs = b.computeGearNeedsForAccount(b.createOwnershipIndex(new Map()), { attack: 60, strength: 60, defence: 60 }, { heroesQuest: true }, { canSourceId: (id) => !!b.resolveQmShopSource(id) });
  assert.ok(needs.length > 0); assert.ok(!needs.some(([id]) => id === MACE || id === AXE));
});

test("place, stock, price and pace are those of the server", { skip: !process.env.CONTENT_ROOT }, () => {
  const C = process.env.CONTENT_ROOT;
  const files = readdirSync(`${C}/scripts`, { recursive: true }).map((f) => `${C}/scripts/${f}`).filter((f) => !f.includes("_test"));
  const blocks = (ext, own = no) => {
    const out = {};
    for (const f of files.filter((p) => p.endsWith(ext) && (own === no || !p.includes("_unpack")))) {
      let cur;
      for (const l of readFileSync(f, "utf8").split(/\r?\n/).map((x) => x.trim())) {
        if (l[0] === "[") cur = out[l.slice(1, l.indexOf("]"))] ??= [];
        else cur?.push(l);
      }
    }
    return out;
  };
  const pack = (kind) => new Map(readFileSync(`${C}/pack/${kind}.pack`, "utf8").trim().split(/\r?\n/).map((l) => l.split("=").reverse()).map(([k, v]) => [k, Number(v)]));
  const npcs = blocks(".npc", true), invs = blocks(".inv", true), objs = blocks(".obj"), objIds = pack("obj"), npcIds = pack("npc");
  const get = (lines, key) => lines.find((l) => l.startsWith(key))?.slice(key.length);
  for (const key of NEW) {
    const shop = SHOPS[key];
    const [id, npc] = Object.entries(npcs).find(([, l]) => l.includes(`name=${shop.npc}`));
    const { x, z, level } = shop.tile, mx = x >> 6, mz = z >> 6;
    assert.ok(readFileSync(`${C}/maps/m${mx}_${mz}.jm2`, "utf8").split("==== NPC ====")[1].split("====")[0].split(/\r?\n/).includes(`${level} ${x & 63} ${z & 63}: ${npcIds.get(id)}`), `${key} stands there`);
    const mult = Number(get(npc, "param=shop_sell_multiplier,"));
    const server = invs[get(npc, "param=owned_shop,")].filter((l) => /^stock\d+=/.test(l)).map((l) => l.split("=")[1].split(",")).filter(([, stock]) => Number(stock) > 0)
      .map(([name, stock, restock]) => ({ id: objIds.get(name), name: get(objs[name], "name="), price: Math.floor(Number(get(objs[name], "cost=") ?? 1) * mult / 1000), stackable: objs[name].includes("stackable=yes"), stock: Number(stock), restock: Number(restock) }));
    assert.deepEqual(shop.goods.map(({ qmOnly, ...g }) => g), server, key);
  }
});
