// Training Phase 3: Dynamic Runecraft rune demand, charged jewelry reserves & Ring of Forging iron-smelting synergy.
import assert from "node:assert/strict";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
globalThis.__rs2b0t = { apiVersion: 1, Tile };
const { evaluateJewelryReserve, evaluateRuneDemand, shouldPreferRingOfForging } = await import("../src/planner/synergyPipelines.js");

const quests = new Map([["rune mysteries", "complete"], ["lost city", "complete"], ["heroes' quest", "complete"]]);
const lvls = { runecraft: 54, magic: 60, crafting: 50 };

test("evaluateRuneDemand prioritizes Law, scales Nature to Superheat/Alch, and gates Cosmic on Lost City + Dramen", () => {
  assert.deepEqual(evaluateRuneDemand(new Map(), lvls, new Map()), []);

  const d1 = evaluateRuneDemand(new Map([[563, 10], [561, 20], [564, 5], [772, 1], [444, 150], [855, 50], [567, 40]]), lvls, quests);
  assert.equal(d1[0]?.key, "law");
  const nat = d1.find((r) => r.key === "nature");
  assert.equal(nat?.target, 200); // 150 gold ore + 50 yew longbows
  const cos = d1.find((r) => r.key === "cosmic");
  assert.equal(cos?.target, 120); // 40 unpowered orbs * 3

  // Without Dramen staff, Cosmic is omitted
  const noDramen = evaluateRuneDemand(new Map([[563, 100], [561, 200], [564, 0]]), lvls, quests);
  assert.equal(noDramen.find((r) => r.key === "cosmic"), undefined);
});

test("evaluateJewelryReserve tracks charged reserves and triggers Heroes' Guild glory recharge", () => {
  const r1 = evaluateJewelryReserve(new Map([[1704, 1], [2552, 1]]), quests, { targetEach: 1 });
  assert.equal(r1.gloryCharged, 0);
  assert.equal(r1.needGloryRecharge, true);
  assert.deepEqual(r1.short, { glory: 1, dueling: 0, games: 1 });

  // Batch recharge triggers when >= 2 uncharged even if 1 charged is already held
  const r2 = evaluateJewelryReserve(new Map([[1712, 1], [1704, 2]]), quests, { targetEach: 1 });
  assert.equal(r2.needGloryRecharge, true);

  // No Heroes' Quest -> never triggers recharge
  const r3 = evaluateJewelryReserve(new Map([[1704, 5]]), new Map(), { targetEach: 1 });
  assert.equal(r3.needGloryRecharge, false);
});

test("shouldPreferRingOfForging equips, enchants, crafts, or skips when Superheating", () => {
  assert.equal(shouldPreferRingOfForging(new Map([[440, 100], [2568, 1]]), lvls, { superheating: true }).action, "none");
  assert.equal(shouldPreferRingOfForging(new Map([[440, 50], [2568, 1]]), lvls).action, "equip");
  assert.equal(shouldPreferRingOfForging(new Map([[440, 50], [1641, 1], [564, 1]]), lvls).action, "enchant");
  assert.equal(shouldPreferRingOfForging(new Map([[440, 50], [1603, 1], [2357, 1], [1592, 1], [564, 1]]), lvls).action, "craft");
  assert.equal(shouldPreferRingOfForging(new Map([[440, 5]]), lvls).action, "none");
});
