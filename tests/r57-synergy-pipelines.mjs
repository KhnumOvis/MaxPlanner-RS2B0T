// Training Phase 2: Pure cross-skill production pipelines (r289) + cannonball smelting recipe.
import assert from "node:assert/strict";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
globalThis.__rs2b0t = { apiVersion: 1, Tile };
const { RECIPES } = await import("../src/data/recipes.js");
const { evaluateCrossSkillPipelines } = await import("../src/planner/synergyPipelines.js");

const levels = { cooking: 80, magic: 70, crafting: 85, smithing: 50, fletching: 85, prayer: 50 };
const quests = new Map([["heroes' quest", "complete"], ["dwarf cannon", "complete"]]);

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

test("Fishing -> Cooking buffer triggers when cooked food is below target", () => {
  const pipes = evaluateCrossSkillPipelines(new Map([[377, 15]]), levels, quests, { cookedFoodCount: 10, foodTarget: 40 });
  assert.equal(pipes[0]?.step, "cook_food_buffer");
  assert.equal(pipes[0]?.inputId, 377);
  assert.equal(pipes[0]?.count, 15);
  assert.equal(evaluateCrossSkillPipelines(new Map([[377, 15]]), levels, quests, { cookedFoodCount: 40, foodTarget: 40 }).length, 0);
});

test("Crystal Chest -> Dragonstone -> Amulet -> String -> Enchant -> Glory recharge chain progresses end-to-end", () => {
  assert.equal(evaluateCrossSkillPipelines(new Map([[985, 1], [987, 1]]), levels, quests)[0]?.step, "crystal_chest");
  assert.equal(evaluateCrossSkillPipelines(new Map([[1631, 2]]), levels, quests)[0]?.step, "cut_dragonstone");
  assert.equal(evaluateCrossSkillPipelines(new Map([[1615, 2], [2357, 2], [1595, 1]]), levels, quests)[0]?.step, "craft_dragonstone_amulet");
  assert.equal(evaluateCrossSkillPipelines(new Map([[1683, 1], [1759, 1]]), levels, quests)[0]?.step, "string_dragonstone_amulet");
  assert.equal(evaluateCrossSkillPipelines(new Map([[1702, 1], [564, 1]]), levels, quests)[0]?.step, "enchant_glory");
  assert.equal(evaluateCrossSkillPipelines(new Map([[1704, 2]]), levels, quests)[0]?.step, "recharge_glory");
  // Without Heroes' Quest, recharge_glory is not emitted
  assert.equal(evaluateCrossSkillPipelines(new Map([[1704, 2]]), levels, new Map()).find((p) => p.step === "recharge_glory"), undefined);
});

test("Cannonball smelting pipeline requires Dwarf Cannon, ammo mould, steel bars, and cannon (or explicit opt-in)", () => {
  const full = new Map([[6, 1], [8, 1], [10, 1], [12, 1], [4, 1], [2353, 10]]);
  const hit = evaluateCrossSkillPipelines(full, levels, quests).find((p) => p.key === "cannonball_to_ranged");
  assert.equal(hit?.step, "smelt_cannonballs");
  assert.equal(hit?.count, 40);
  // Missing Dwarf Cannon quest -> blocked
  assert.equal(evaluateCrossSkillPipelines(full, levels, new Map()).find((p) => p.key === "cannonball_to_ranged"), undefined);
  // Explicit opt-in without parts
  assert.equal(evaluateCrossSkillPipelines(new Map([[4, 1], [2353, 5]]), levels, quests, { wantCannonballs: true }).find((p) => p.key === "cannonball_to_ranged")?.count, 20);
});

test("WC -> Fletch -> High Alch and Dragon -> Prayer/Tan/Craft pipelines chain cleanly", () => {
  assert.equal(evaluateCrossSkillPipelines(new Map([[855, 5], [561, 10]]), levels, quests).find((p) => p.key === "wc_fletch_alch")?.step, "alch_bows");
  assert.equal(evaluateCrossSkillPipelines(new Map([[66, 5], [1777, 5]]), levels, quests).find((p) => p.key === "wc_fletch_alch")?.step, "string_bows");
  assert.equal(evaluateCrossSkillPipelines(new Map([[1515, 5]]), levels, quests).find((p) => p.key === "wc_fletch_alch")?.step, "cut_bows");

  const dr = evaluateCrossSkillPipelines(new Map([[536, 4], [1745, 6]]), levels, quests);
  assert.ok(dr.some((p) => p.step === "bury_dragon_bones" && p.count === 4));
  assert.ok(dr.some((p) => p.step === "craft_dhide_body" && p.count === 2));
  assert.equal(evaluateCrossSkillPipelines(new Map([[1753, 3]]), levels, quests, { coins: 100 }).find((p) => p.step === "tan_dhide")?.count, 3);
});
