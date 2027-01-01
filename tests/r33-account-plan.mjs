// Tests for the pure side-by-side holistic account planner prototype (src/planner/accountPlan.js).
import assert from "node:assert/strict";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
globalThis.__rs2b0t = { apiVersion: 1, Tile, reader: {}, events: { on: () => () => {} } };

const { buildAccountCache, buildAccountPlan, evaluatePromotionReadiness, shouldSwitchTask } = await import("../src/planner/accountPlan.js");
const { SKILLS, xpForLevel } = await import("../src/planner/engine.js");
const { QUEST_CATALOG, normQuest } = await import("../src/data/quests.js");
const { RECIPES } = await import("../src/data/recipes.js");
const { MELEE_SKILLS } = await import("../src/data/combat.js");
const { MAX_XP } = await import("../src/data/items.js");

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

test("buildAccountPlan skips quest skill targets with unmet prereqQuests, QP, or combat gates", () => {
  const questMap = new Map([["druidic ritual", "notStarted"]]);
  const cache = buildAccountCache({
    xp: { herblore: xpForLevel(1), agility: xpForLevel(1), mining: xpForLevel(38) },
    qp: 0,
    questMap,
    questStatuses: [
      { state: "NEEDS_SKILLS", lacks: { quests: ["Druidic Ritual"], qp: null, combat: null, skills: [{ skill: "herblore", have: 1, need: 3 }], coins: 0 }, quest: { name: "Jungle Potion", aioId: "junglepotion", tier: "unlock", prereqQuests: ["Druidic Ritual"], skills: { herblore: 3 } } },
      { state: "NEEDS_SKILLS", lacks: { quests: [], qp: { have: 0, need: 32 }, combat: null, skills: [{ skill: "mining", have: 38, need: 40 }], coins: 0 }, quest: { name: "Locked QP Quest", aioId: "lockedqp", tier: "unlock", questPoints: 32, skills: { mining: 40 } } },
      { state: "NEEDS_SKILLS", lacks: { quests: [], qp: null, combat: { have: 3, need: 40 }, skills: [{ skill: "agility", have: 1, need: 10 }], coins: 0 }, quest: { name: "Locked Combat Quest", aioId: "lockedcb", tier: "unlock", skills: { agility: 10 } } },
      { state: "NEEDS_SKILLS", lacks: { quests: [], qp: null, combat: null, skills: [{ skill: "mining", have: 38, need: 40 }], coins: 0 }, quest: { name: "Open Quest", aioId: "openq", tier: "unlock", skills: { mining: 40 } } }
    ]
  });
  const p = buildAccountPlan(cache);
  assert.deepEqual(p.questSkillTargets.map((t) => t.aioId), ["openq"]);
});

test("tan-only crafting bank plan yields 0 bestExecRate and is not emitted as a standalone bank_plan candidate", () => {
  const cache = buildAccountCache({
    xp: { crafting: xpForLevel(30), woodcutting: xpForLevel(50), mining: xpForLevel(50), fishing: xpForLevel(50) },
    bank: [[1739, 20], [995, 5000]],
    questMode: "off"
  });
  const p = buildAccountPlan(cache, { canTan: () => true, canExecuteRecipe: () => false });
  assert.equal(p.bankPlans.get("crafting")?.bankedXp, 0);
  assert.equal(p.bankPlans.get("crafting")?.bestExecRate, 0);
  assert.equal(p.candidates.some((c) => c.key === "bank:crafting"), false);
});

test("seeded 250-account random simulation preserves all planner invariants", () => {
  const itemPool = [...new Set([
    995, 1387, 946, 1733, 1734, 1592, 1595, 1597, 1755, 2347, 590, 775,
    444, 440, 453, 447, 449, 451, 2357, 1739, 1753, 1751, 1749, 1747,
    1779, 1777, 1511, 1521, 1519, 1517, 377, 371, 383, 554, 555, 556,
    557, 558, 560, 561, 562, 563, 564, 1436, 1617, 1619, 1621, 1623,
    ...RECIPES.flatMap((r) => r.inputs.map((i) => i.id))
  ])].filter((id) => Number.isInteger(id) && id > 0);
  const milestones = {
    attack: [5, 10, 20, 30, 40, 60],
    strength: [10, 20, 30, 40, 50, 60, 70, 80, 90],
    defence: [5, 10, 20, 30, 40, 60],
    woodcutting: [6, 15, 21, 30, 36, 41, 45, 60, 75],
    fishing: [5, 10, 15, 20, 30, 35, 40, 50, 62, 76],
    mining: [6, 15, 21, 30, 40, 41, 55, 60, 70, 85]
  };
  let seed = 20261231;
  const rng = () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const randInt = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];

  for (let i = 0; i < 250; i++) {
    const xp = Object.fromEntries(SKILLS.map((sk) => {
      const lvl = sk === "hitpoints" ? randInt(10, 99) : (rng() < 0.08 ? 99 : randInt(1, 90));
      return [sk, lvl >= 99 ? MAX_XP : xpForLevel(lvl)];
    }));
    const bank = [];
    const stacks = randInt(0, 35);
    for (let j = 0; j < stacks; j++) {
      const id = pick(itemPool);
      bank.push([id, id === 995 ? randInt(0, 150000) : randInt(1, 250)]);
    }
    const questMap = new Map();
    let qp = 0;
    for (const q of QUEST_CATALOG) {
      const zeroItem = (q.items ?? []).length === 0;
      if (zeroItem || rng() < 0.4) {
        questMap.set(normQuest(q.name), "complete");
        qp += q.qpReward ?? 1;
      } else {
        questMap.set(normQuest(q.name), rng() < 0.1 ? "inProgress" : "notStarted");
      }
    }
    const disabledSkills = i % 5 === 0 ? [pick(["combat", "mining", "woodcutting", "fishing", "rc"])] : [];
    const questMode = i % 4 === 0 ? "off" : "unlocks";
    const execSet = new Set(RECIPES.filter(() => rng() < 0.85).map((r) => r.name));
    const tanOk = rng() < 0.9;
    const cache = buildAccountCache({ rev: i, xp, bank, questMap, qp, disabledSkills, questMode });
    const stockBefore = [...cache.stock.entries()].sort((a, b) => a[0] - b[0]);
    const opts = {
      milestones,
      questMode,
      bankPlanPriority: i % 2 === 0 ? "normal" : "banked_xp",
      batchMinutes: 45,
      canExecuteRecipe: (rc) => execSet.has(rc.name),
      canTan: () => tanOk
    };

    const p1 = buildAccountPlan(cache, opts);
    const p2 = buildAccountPlan(cache, opts);
    assert.equal(p1.recommended?.key ?? null, p2.recommended?.key ?? null);
    assert.equal(p1.recommended?.score ?? null, p2.recommended?.score ?? null);
    assert.deepEqual([...cache.stock.entries()].sort((a, b) => a[0] - b[0]), stockBefore);
    if (questMode === "off")
      assert.equal(p1.questSkillTargets.length, 0);

    for (const qt of p1.questSkillTargets) {
      const st = cache.questStatuses.find((q) => q.quest?.aioId === qt.aioId);
      assert.equal(st?.lacks?.quests?.length ?? 0, 0);
      assert.equal(Boolean(st?.lacks?.qp), false);
      assert.equal(Boolean(st?.lacks?.combat), false);
    }
    for (const c of p1.candidates) {
      assert.ok(Number.isFinite(c.score));
      if (c.key.startsWith("bank:"))
        assert.ok((p1.bankPlans.get(c.skill)?.bankedXp ?? 0) > 0);
      if (c.skill) {
        assert.ok(!cache.disabledSkills.has(c.skill));
        if (MELEE_SKILLS.includes(c.skill))
          assert.ok(!cache.disabledSkills.has("combat"));
        assert.ok((cache.xp[c.skill] ?? 0) < MAX_XP);
      }
      if (c.stopCondition?.kind === "level" && c.skill)
        assert.ok(c.stopCondition.target > cache.levels[c.skill]);
    }
    for (const bp of p1.bankPlans.values()) {
      for (const st of bp.steps)
        assert.equal(st.executable, true);
    }
    assert.ok(Array.isArray(p1.pipelines));
    assert.ok(Array.isArray(p1.runeDemand));
    assert.ok(Array.isArray(p1.alchCandidates));
    assert.equal(typeof p1.jewelryReserve?.needGloryRecharge, "boolean");
    assert.equal(typeof p1.ringOfForging?.action, "string");
    for (const c of p1.alchCandidates) {
      assert.ok(c.tier < 7);
      assert.ok(c.count >= 1);
    }
    if (p1.candidates.some((c) => c.kind === "runecraft_demand"))
      assert.ok((cache.usableStock.get(1436) ?? 0) >= 1);
  }
});

test("Phase 5: accountPlan surfaces synergy pipelines, RC demand (essence-gated), alch sink, and 19-skill utility/camp candidates", () => {
  const questMap = new Map([["rune mysteries", "complete"], ["heroes' quest", "complete"], ["lost city", "complete"]]);
  const cache = buildAccountCache({
    xp: {
      runecraft: xpForLevel(54),
      magic: xpForLevel(60),
      ranged: xpForLevel(55),
      agility: xpForLevel(40),
      thieving: xpForLevel(40),
      crafting: xpForLevel(60),
      attack: xpForLevel(60),
      strength: xpForLevel(60),
      defence: xpForLevel(60)
    },
    questMap,
    questMode: "off",
    bank: [
      [1436, 100], // Rune essence
      [563, 5],    // Low Law runes -> demand
      [1704, 2],   // Uncharged Glory -> Heroes' recharge
      [561, 20],   // Nature runes
      [1333, 1],   // Rune scimitar (kept)
      [1331, 2],   // Adamant scimitar (alch sink)
      [882, 50],   // Bronze arrows for ranged camp
      [558, 50]    // Mind runes for magic camp
    ]
  });
  const plan = buildAccountPlan(cache, { cookedFoodCount: 50 });
  assert.ok(plan.candidates.some((c) => c.kind === "synergy" && c.key === "synergy:crystal_chest_to_glory:recharge_glory"));
  assert.ok(plan.candidates.some((c) => c.kind === "runecraft_demand" && c.key === "rc_demand:law"));
  assert.ok(plan.candidates.some((c) => c.kind === "alch_sink" && c.key === "alch:superseded_drops"));
  assert.ok(plan.candidates.some((c) => c.kind === "agility"));
  assert.ok(plan.candidates.some((c) => c.kind === "thieving"));
  assert.ok(plan.candidates.some((c) => c.kind === "camp" && c.skill === "ranged"));
  assert.ok(plan.candidates.some((c) => c.kind === "camp" && c.skill === "magic"));
  assert.equal(plan.jewelryReserve.needGloryRecharge, true);

  // Without Rune essence, runecraft_demand is never emitted
  const noEss = buildAccountCache({ ...cache, stock: new Map([...cache.stock].filter(([id]) => id !== 1436)), questMap, questMode: "off" });
  const pNoEss = buildAccountPlan(noEss, { cookedFoodCount: 50 });
  assert.equal(pNoEss.candidates.some((c) => c.kind === "runecraft_demand"), false);

  // Promotion readiness comparison
  const match = evaluatePromotionReadiness({ recommended: { key: "rc_demand:law", skill: "runecraft" } }, { skill: "runecraft" });
  assert.equal(match.agree, true);
  assert.equal(match.deltaKind, "match");
  const div = evaluatePromotionReadiness({ recommended: { key: "rc_demand:law", skill: "runecraft" } }, { skill: "mining" });
  assert.equal(div.agree, false);
  assert.equal(div.deltaKind, "diverged");
});
