// The one shop list (src/data/shops.js): every entry is complete, and the tables made from it are the ones the bots had before.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
globalThis.__rs2b0t = { apiVersion: 1, Tile, reader: {}, events: { on: () => () => {} } };
const { SHOPS } = await import("../src/data/shops.js");
const { FISHING_VENDORS, HERBLORE_SECONDARY_SOURCES, SHOP_OPTIONS, TOOL_VENDORS } = await import("../src/data/world.js");
const { meshRegionForTile } = await import("../src/mesh/mesh.js");

const plain = (v) => JSON.parse(JSON.stringify(v, (k, x) => x instanceof RegExp ? String(x) : x));
const at = (t) => `${t.x},${t.z},${t.level}`;
const place = (row) => `${row.npc}@${at(row.tile)}`;

test("the item table is the one from before the shop list", () => {
  // tests/fixtures/shop-options.json is the hand-written table as it was. A shop or item added later is fine; one lost or changed is not.
  const before = JSON.parse(readFileSync(new URL("./fixtures/shop-options.json", import.meta.url), "utf8"));
  const now = plain(SHOP_OPTIONS);
  const reordered = [];
  for (const [id, rows] of Object.entries(before)) {
    const kept = (now[id] ?? []).filter((r) => rows.some((b) => place(b) === place(r)));
    assert.equal(kept.length, rows.length, `item ${id}`);
    for (const row of rows)
      assert.deepEqual(asBefore(kept.find((r) => place(r) === place(row)), row), row, `item ${id} at ${place(row)}`);
    if (kept.some((r, i) => place(r) !== place(rows[i])))
      reordered.push(Number(id));
  }
  // The order only decides between two shops exactly as far away. These are the only items where it differs.
  assert.deepEqual(reordered, REORDERED);
});
// Which shop it is and the shelf were filled in later.
const asBefore = (row, before) => Object.fromEntries(Object.entries(row).filter(([k]) => k in before || !["shopId", "climb", "stock", "restock"].includes(k)));
const REORDERED = [837, 877, 946, 954, 1933, 1975];

test("tools and fishing gear are fetched where they were", () => {
  const row = (npc, x, z, level, stocks, extra = {}) => ({ npc, tile: { x, z, level }, ...extra, stocks: stocks.sort() });
  const sorted = (list) => plain(list).map((v) => ({ ...v, stocks: v.stocks.sort() }));
  assert.deepEqual(sorted(TOOL_VENDORS.axe), [
    row("Aemad", 2613, 3294, 0, ["Iron axe"]),
    row("Gulluck", 2468, 3487, 2, ["Steel axe", "Iron axe"]),
    row("Bob", 3232, 3203, 0, ["Steel axe", "Iron axe", "Bronze axe"])
  ]);
  assert.deepEqual(sorted(TOOL_VENDORS.pickaxe), [
    row("Nurmof", 2998, 9844, 0, ["Rune", "Adamant", "Mithril", "Steel", "Iron", "Bronze"].map((m) => `${m} pickaxe`)),
    row("Arhein", 2803, 3430, 0, ["Bronze pickaxe"]),
    row("Aemad", 2613, 3294, 0, ["Bronze pickaxe"])
  ]);
  assert.deepEqual(sorted(FISHING_VENDORS), [
    row("Harry", 2834, 3445, 0, ["Lobster pot", "Harpoon", "Fishing rod", "Small fishing net", "Big fishing net", "Fishing bait"]),
    row("Roachey", 2596, 3400, 0, ["Feather", "Fishing bait"], { reqSkill: { skill: "fishing", level: 68 } }),
    row("Gerrant", 3013, 3225, 0, ["Fly fishing rod", "Feather", "Lobster pot", "Harpoon", "Fishing rod", "Small fishing net", "Fishing bait"]),
    row("Shantay", 3304, 3123, 0, ["Feather"])
  ]);
});

test("every shop is complete", () => {
  const places = new Set();
  for (const [key, shop] of Object.entries(SHOPS)) {
    assert.ok(shop.npc && shop.tile instanceof Tile, key);
    assert.equal(shop.area, meshRegionForTile(shop.tile), `${key}: area`);
    assert.ok(!places.has(place(shop)), `${key} is listed twice`);
    places.add(place(shop));
    for (const need of Object.keys(shop.needs ?? {}))
      assert.ok(["skill", "quest", "qp"].includes(need), `${key}: unknown need ${need}`);
    assert.ok(shop.goods.length > 0, key);
    assert.equal(new Set(shop.goods.map((g) => g.id)).size, shop.goods.length, `${key} sells something twice`);
    for (const g of shop.goods) {
      assert.ok(Number.isInteger(g.id) && g.name, `${key}: ${g.name}`);
      assert.ok(g.price === null || g.price > 0, `${key}: price of ${g.name}`);
      assert.equal(g.stock === undefined, g.restock === undefined, `${key}: ${g.name} has only one of stock and restock`);
    }
  }
});

test("Herblore buys from shops on the list", () => {
  const known = Object.values(SHOPS).map(place);
  for (const s of HERBLORE_SECONDARY_SOURCES.filter((x) => x.shopNpc))
    assert.ok(known.includes(`${s.shopNpc}@${at(s.shopStand)}`), s.id);
});
