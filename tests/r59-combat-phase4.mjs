// Potion ids and the cannonball recipe as r289 has them.
import assert from "node:assert/strict";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
globalThis.__rs2b0t = { apiVersion: 1, Tile };

const { COMBAT_POTIONS } = await import("../src/data/combat.js");
const { RECIPES } = await import("../src/data/recipes.js");

test("COMBAT_POTIONS uses verified r289 IDs including strength(4)=113", () => {
  assert.ok(COMBAT_POTIONS.strength.includes(113));
  assert.equal(COMBAT_POTIONS.attack[0], 2436);
  assert.equal(COMBAT_POTIONS.strength[0], 2440);
  assert.equal(COMBAT_POTIONS.defence[0], 2442);
  assert.equal(COMBAT_POTIONS.ranged[0], 2444);
  assert.equal(COMBAT_POTIONS.prayer[0], 2434);
  assert.equal(COMBAT_POTIONS.antipoison[0], 2448);
  assert.deepEqual(COMBAT_POTIONS.agility, [3032, 3034, 3036, 3038]);
});

test("cannonball recipe matches r289 (Dwarf Cannon, Steel bar + Ammo mould -> 4 cannonballs)", () => {
  const cb = RECIPES.find((r) => r.name === "Smelt cannonballs");
  assert.ok(cb);
  assert.equal(cb.level, 35);
  assert.equal(cb.xp, 25.6);
  assert.equal(cb.reqQuest, "dwarf cannon");
  assert.equal(cb.toolId, 4);
  assert.deepEqual(cb.inputs, [{ id: 2353, qty: 1 }]);
  assert.deepEqual(cb.outputs, [{ id: 2, qty: 4 }]);
});
