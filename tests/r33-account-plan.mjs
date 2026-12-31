// Tests for the pure side-by-side holistic account planner prototype (src/planner/accountPlan.js).
import assert from "node:assert/strict";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
globalThis.__rs2b0t = { apiVersion: 1, Tile, reader: {}, events: { on: () => () => {} } };

const { buildAccountCache, buildAccountPlan, shouldSwitchTask } = await import("../src/planner/accountPlan.js");
const { xpForLevel } = await import("../src/planner/engine.js");

test("buildAccountCache merges bank/inv/equip and subtracts fleetStock and questReserved", () => {
  const cache = buildAccountCache({
    rev: 2,
    capturedAt: 1000,
    bank: [[995, 5000], [954, 3]],
    inv: [[995, 500], [444, 10]],
    equip: [[1387, 1]],
    fleetStock: [[954, 1]],
    questReserved: [[954, 1]],
    xp: { mining: xpForLevel(40) },
    disabledSkills: ["rc", "defense"]
  });
  assert.equal(cache.rev, 2);
  assert.equal(cache.levels.mining, 40);
  assert.equal(cache.stock.get(995), 5500);
  assert.equal(cache.stock.get(954), 2);
  assert.equal(cache.usableStock.get(954), 1);
  assert.equal(cache.coins, 5500);
  assert.ok(cache.disabledSkills.has("runecraft"));
  assert.ok(cache.disabledSkills.has("defence"));
});

test("buildAccountPlan propagates gold bars into crafting only when smithing is executable", () => {
  const cache = buildAccountCache({
    xp: { smithing: xpForLevel(40), crafting: xpForLevel(40) },
    bank: [[444, 10], [1592, 1]]
  });
  const blocked = buildAccountPlan(cache, { canExecuteRecipe: (rc) => rc.skill !== "smithing" });
  assert.equal(blocked.bankPlans.has("smithing"), false);
  assert.equal(blocked.bankPlans.has("crafting"), false);

  const allowed = buildAccountPlan(cache, { canExecuteRecipe: () => true });
  assert.equal(allowed.bankPlans.has("smithing"), true);
  assert.equal(allowed.bankPlans.has("crafting"), true);
});

test("buildAccountPlan prioritizes non-combat quest skill gates ahead of generic bank plans", () => {
  const cache = buildAccountCache({
    xp: { mining: xpForLevel(38), cooking: xpForLevel(40) },
    bank: [[377, 10]],
    questStatuses: [
      {
        state: "NEEDS_SKILLS",
        quest: { name: "Family Crest", aioId: "familycrest", tier: "unlock", skills: { mining: 40 } }
      }
    ]
  });
  const p = buildAccountPlan(cache, { canExecuteRecipe: () => true });
  assert.equal(p.questSkillTargets.length, 1);
  assert.equal(p.recommended.skill, "mining");
  assert.equal(p.stopCondition.kind, "level");
  assert.equal(p.stopCondition.target, 40);
});

test("buildAccountPlan bounds long gathering breakpoints by batchMinutes", () => {
  const cache = buildAccountCache({
    xp: { mining: xpForLevel(70), woodcutting: xpForLevel(99), fishing: xpForLevel(99) }
  });
  const p = buildAccountPlan(cache, {
    milestones: { mining: [85] },
    batchMinutes: 45
  });
  const mine = p.candidates.find((c) => c.key === "gather:mining");
  assert.ok(mine);
  assert.equal(mine.stopCondition.kind, "batch");
  assert.equal(mine.stopCondition.target, 45);
});

test("shouldSwitchTask enforces hysteresis except for urgent quests or exhausted tasks", () => {
  const cur = { key: "gather:mining", kind: "gather", score: 400 };
  assert.equal(shouldSwitchTask(cur, { key: "gather:fishing", kind: "gather", score: 450 }), false);
  assert.equal(shouldSwitchTask(cur, { key: "bank:crafting", kind: "bank_plan", score: 520 }), true);
  assert.equal(shouldSwitchTask(cur, { key: "quest:lostcity", kind: "quest", score: 1000 }), true);
  assert.equal(shouldSwitchTask({ ...cur, exhausted: true }, { key: "gather:fishing", kind: "gather", score: 10 }), true);
});
