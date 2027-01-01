// src/planner/accountPlan.js: Pure side-by-side holistic account planner prototype.
// Single simulation over an immutable AccountCache with unified quest-gate, cross-skill chain,
// resource-aware stop condition, and switching-hysteresis logic. No live @rs2b0t/api calls.
import { DEFAULT_RATES, MELEE_SKILLS } from "../data/combat.js";
import { COINS_ID, MAX_XP } from "../data/items.js";
import { isQuestComplete, normQuest } from "../data/quests.js";
import { RECIPES, TAN_RECIPES } from "../data/recipes.js";
import { SKILLS, evaluateQuests, levelForXp, xpForLevel } from "./engine.js";
import {
  evaluateCrossSkillPipelines,
  evaluateJewelryReserve,
  evaluateRuneDemand,
  findSupersededAlchCandidates,
  pickRangedMagicCampSpot,
  shouldPreferRingOfForging
} from "./synergyPipelines.js";

var PLAN_BANK_SKILL_ORDER = [
  "prayer",
  "cooking",
  "smithing",
  "crafting",
  "magic",
  "fletching",
  "firemaking",
  "herblore",
  "runecraft"
];

var PLAN_PROPAGATED_IDS = new Set([
  2357, 1615, 1601, 1603, 1605, 1607,
  1637, 1639, 1641, 1643, 1645,
  1656, 1675, 1677, 1679, 1681, 1683,
  1694, 1696, 1698, 1700, 1702, 1777
]);

var PLAN_RAW_HIDE_ORDER = [1747, 1749, 1751, 1753, 1739];

var PLAN_GATHER_SKILLS = ["woodcutting", "fishing", "mining"];
var PLAN_DEFAULT_SWITCH_MARGIN = 0.25;
var PLAN_DEFAULT_BATCH_MINUTES = 45;

function toStockMap(source) {
  if (source instanceof Map)
    return new Map(source);
  const out = new Map();
  if (Array.isArray(source)) {
    for (const row of source) {
      if (Array.isArray(row) && row.length >= 2 && row[1] > 0)
        out.set(Number(row[0]), (out.get(Number(row[0])) ?? 0) + Number(row[1]));
      else if (row && typeof row.id === "number" && (row.count ?? 1) > 0)
        out.set(row.id, (out.get(row.id) ?? 0) + (row.count ?? 1));
    }
  } else if (source && typeof source === "object") {
    for (const [k, v] of Object.entries(source)) {
      const qty = Number(v);
      if (Number.isFinite(qty) && qty > 0)
        out.set(Number(k), qty);
    }
  }
  return out;
}

function mergeStockMaps(maps, subtract = null) {
  const out = new Map();
  for (const m of maps) {
    for (const [id, qty] of toStockMap(m)) {
      if (qty > 0)
        out.set(id, (out.get(id) ?? 0) + qty);
    }
  }
  if (subtract) {
    for (const [id, qty] of toStockMap(subtract)) {
      if (qty > 0 && out.has(id))
        out.set(id, Math.max(0, out.get(id) - qty));
    }
  }
  return out;
}

function isRecipeQuestMet(recipe, questMap) {
  if (!questMap || questMap.size === 0)
    return true;
  if (recipe.reqQuest && !isQuestComplete(questMap.get(normQuest(recipe.reqQuest))))
    return false;
  if (Array.isArray(recipe.reqQuests) && recipe.reqQuests.some((q) => !isQuestComplete(questMap.get(normQuest(q)))))
    return false;
  return true;
}

function nextBreakpointFor(skill, curLvl, milestones, extraLevels = []) {
  const set = new Set(milestones?.[skill] ?? []);
  for (const lvl of extraLevels) {
    if (typeof lvl === "number" && lvl > curLvl && lvl < 99)
      set.add(lvl);
  }
  const sorted = [...set].filter((l) => l > curLvl && l < 99).sort((a, b) => a - b);
  return sorted[0] ?? null;
}

function estimateSkillHours(skill, curXp, targetLevel, rates) {
  const targetXp = xpForLevel(Math.min(99, Math.max(1, targetLevel)));
  const needed = Math.max(0, targetXp - curXp);
  if (needed <= 0)
    return 0;
  const rate = rates?.[skill] ?? DEFAULT_RATES[skill] ?? 0;
  return rate > 0 ? needed / rate : Infinity;
}

// Normalizes raw bank/inv/equip/skill/quest observations into one immutable AccountCache snapshot.
export function buildAccountCache(input = {}) {
  const xp = Object.fromEntries(SKILLS.map((sk) => [sk, Math.max(0, Number(input.xp?.[sk] ?? 0) || 0)]));
  const levels = Object.fromEntries(SKILLS.map((sk) => [sk, levelForXp(xp[sk])]));
  const stock = input.stock instanceof Map
    ? new Map(input.stock)
    : mergeStockMaps([input.bank, input.inv, input.equip], input.fleetStock);
  const questMap = input.questMap instanceof Map ? new Map(input.questMap) : new Map();
  const qp = typeof input.qp === "number" && Number.isFinite(input.qp) ? input.qp : null;
  const prepQuests = input.prepQuests !== false;
  const questMode = input.questMode ?? "unlocks";

  let questStatuses = Array.isArray(input.questStatuses) ? input.questStatuses : null;
  let questReserved = toStockMap(input.questReserved);
  let readyQuestNeeds = toStockMap(input.readyQuestNeeds);

  if (!questStatuses && questMap.size > 0) {
    const evalRes = evaluateQuests(xp, stock, questMap, prepQuests, qp, questMode, input.itemsShort ?? null, input.firstQuestIds ?? []);
    questStatuses = evalRes.questStatuses;
    questReserved = evalRes.questReserved;
    readyQuestNeeds = evalRes.readyQuestNeeds;
  } else if (!questStatuses) {
    questStatuses = [];
  }

  const usableStock = mergeStockMaps([stock], questReserved);
  const disabled = new Set([...(input.disabledSkills ?? [])].map((s) => String(s).trim().toLowerCase()));
  if (disabled.has("defense"))
    disabled.add("defence");
  if (disabled.has("rc"))
    disabled.add("runecraft");
  if (disabled.has("wc"))
    disabled.add("woodcutting");
  if (disabled.has("fm"))
    disabled.add("firemaking");
  if (disabled.has("melee"))
    disabled.add("combat");

  return {
    rev: Number(input.rev ?? 0) || 0,
    capturedAt: Number(input.capturedAt ?? 0) || 0,
    xp,
    levels,
    stock,
    usableStock,
    coins: usableStock.get(COINS_ID) ?? 0,
    questMap,
    qp,
    questStatuses,
    questReserved,
    readyQuestNeeds,
    hasGauntlets: !!input.hasGauntlets || stock.has(775),
    disabledSkills: disabled,
    rates: { ...DEFAULT_RATES, ...(input.rates ?? {}) }
  };
}

function isCacheSkillDisabled(cache, skill) {
  if (cache.disabledSkills.has(skill))
    return true;
  if (MELEE_SKILLS.includes(skill) && cache.disabledSkills.has("combat"))
    return true;
  if (skill === "combat" && MELEE_SKILLS.every((m) => cache.disabledSkills.has(m)))
    return true;
  return false;
}

function computeBankPlansPure(cache, settings) {
  const plans = new Map();
  const canExecute = typeof settings.canExecuteRecipe === "function"
    ? settings.canExecuteRecipe
    : () => true;
  const canTan = typeof settings.canTan === "function" ? settings.canTan : () => true;
  const rofCap = Math.max(0, Number(settings.ringOfForgingCap ?? 0) || 0);
  const lawCap = Math.max(0, Number(settings.lawRuneCap ?? 10000) || 0);
  const burnFactor = typeof settings.cookBurnFactor === "number" ? settings.cookBurnFactor : 0.95;

  const questGateLevels = new Map();
  for (const qs of cache.questStatuses) {
    if (qs.state !== "NEEDS_SKILLS")
      continue;
    for (const [sk, reqLvl] of Object.entries(qs.quest?.skills ?? {})) {
      if ((cache.levels[sk] ?? 1) < reqLvl) {
        const list = questGateLevels.get(sk) ?? [];
        list.push(reqLvl);
        questGateLevels.set(sk, list);
      }
    }
  }

  const rawSkillSet = [...new Set(RECIPES.map((rc) => rc.skill))];
  const skillOrder = [
    ...PLAN_BANK_SKILL_ORDER.filter((s) => rawSkillSet.includes(s)),
    ...rawSkillSet.filter((s) => !PLAN_BANK_SKILL_ORDER.includes(s))
  ];
  const globalStock = new Map(cache.usableStock);

  for (const skill of skillOrder) {
    const startXp = cache.xp[skill] ?? 0;
    if (startXp >= MAX_XP || isCacheSkillDisabled(cache, skill))
      continue;
    const startLevel = levelForXp(startXp);
    const stock = new Map(globalStock);
    const has = (id) => stock.get(id) ?? 0;
    let simXp = startXp;
    let simCoins = has(COINS_ID);
    const steps = [];
    const skillRecipes = RECIPES.filter((rc) => rc.skill === skill);

    if (skill === "crafting") {
      for (const rawId of PLAN_RAW_HIDE_ORDER) {
        const rawQty = has(rawId);
        if (rawQty <= 0)
          continue;
        const curCraftLvl = levelForXp(simXp);
        const tan = TAN_RECIPES.find((t) => t.rawId === rawId && (rawId !== 1739 || curCraftLvl >= t.minCraft));
        if (!tan)
          continue;
        const maxAfford = tan.cost > 0 ? Math.floor(simCoins / tan.cost) : rawQty;
        const tanQty = Math.min(rawQty, maxAfford);
        if (tanQty <= 0)
          continue;
        const executable = Boolean(canTan(tan, stock, curCraftLvl));
        if (!executable)
          continue;
        stock.set(rawId, rawQty - tanQty);
        stock.set(tan.outId, has(tan.outId) + tanQty);
        simCoins -= tanQty * tan.cost;
        steps.push({
          kind: "tan",
          name: `Tan -> ${tan.label}`,
          count: tanQty,
          xpGain: 0,
          xpPerHr: 120000,
          estMinutes: Math.max(0.5, (tanQty / 1200) * 60),
          executable
        });
      }
    }

    for (let guard = 0; guard < 80 && simXp < MAX_XP; guard++) {
      const curLvl = levelForXp(simXp);
      let best = null;
      let bestRate = -1;
      for (const rc of skillRecipes) {
        if (rc.level > curLvl)
          continue;
        if (!isRecipeQuestMet(rc, cache.questMap))
          continue;
        if (rc.gauntlets && !cache.hasGauntlets)
          continue;
        if (rc.bonus && (cache.levels[rc.bonus.skill] ?? 1) < rc.bonus.level)
          continue;
        if (rc.outputs?.[0]?.id === 1641 && (has(2568) + has(1641)) >= rofCap)
          continue;
        if (rc.outputs?.[0]?.id === 2568 && has(2568) >= rofCap)
          continue;
        if (rc.altarKey === "law" && has(563) >= lawCap)
          continue;
        if (!rc.inputs.every((inp) => has(inp.id) >= inp.qty))
          continue;
        if (!canExecute(rc, stock, cache.levels))
          continue;
        const rate = rc.rate ?? rc.xp * 1400;
        if (!best || rate > bestRate || (rate === bestRate && rc.xp > best.xp)) {
          best = rc;
          bestRate = rate;
        }
      }
      if (!best)
        break;

      const eachXp = best.xp * (skill === "cooking" ? burnFactor : 1);
      const toNext = curLvl < 99 ? xpForLevel(curLvl + 1) - simXp : MAX_XP - simXp;
      let maxSets = Math.min(...best.inputs.map((inp) => Math.floor(has(inp.id) / inp.qty)));
      if (best.outputs?.[0]?.id === 1641)
        maxSets = Math.min(maxSets, Math.max(0, rofCap - (has(2568) + has(1641))));
      if (best.outputs?.[0]?.id === 2568)
        maxSets = Math.min(maxSets, Math.max(0, rofCap - has(2568)));
      if (best.altarKey === "law")
        maxSets = Math.min(maxSets, Math.max(0, lawCap - has(563)));
      const count = Math.min(maxSets, Math.max(1, Math.ceil(Math.min(toNext, MAX_XP - simXp) / eachXp)));
      if (count <= 0)
        break;

      for (const inp of best.inputs)
        stock.set(inp.id, has(inp.id) - inp.qty * count);
      for (const out of best.outputs ?? []) {
        const produced = out.qty * count;
        stock.set(out.id, has(out.id) + produced);
        if (PLAN_PROPAGATED_IDS.has(out.id))
          globalStock.set(out.id, (globalStock.get(out.id) ?? 0) + produced);
      }
      const gained = eachXp * count;
      simXp += gained;
      const estMins = bestRate > 0 ? (gained / bestRate) * 60 : 0;
      const prev = steps[steps.length - 1];
      if (prev && prev.name === best.name) {
        prev.count += count;
        prev.xpGain += gained;
        prev.estMinutes += estMins;
      } else {
        steps.push({
          kind: "recipe",
          name: best.name,
          count,
          xpGain: gained,
          xpPerHr: bestRate,
          estMinutes: estMins,
          executable: true
        });
      }
    }

    if (steps.length > 0) {
      const bankedXp = Math.floor(simXp - startXp);
      const estMinutes = steps.reduce((s, st) => s + st.estMinutes, 0);
      const avgXpPerHr = estMinutes > 0 ? Math.round((bankedXp / estMinutes) * 60) : 0;
      const endLevel = levelForXp(simXp);
      const xpSteps = steps.filter((s) => s.xpGain > 0);
      plans.set(skill, {
        skill,
        startLevel,
        endLevel,
        bankedXp,
        estMinutes,
        avgXpPerHr,
        bestExecRate: xpSteps.length ? Math.max(...xpSteps.map((s) => s.xpPerHr)) : 0,
        questRequired: questGateLevels.has(skill),
        steps
      });
    }
  }

  return plans;
}

function hasUnmetNonSkillGates(qs, cache) {
  if (qs.lacks) {
    if (Array.isArray(qs.lacks.quests) && qs.lacks.quests.length > 0)
      return true;
    if (qs.lacks.qp)
      return true;
    if (qs.lacks.combat)
      return true;
  }
  const hasMap = cache.questMap instanceof Map && cache.questMap.size > 0;
  if (hasMap && Array.isArray(qs.quest?.prereqQuests)) {
    if (qs.quest.prereqQuests.some((pq) => !isQuestComplete(cache.questMap.get(normQuest(pq)))))
      return true;
  }
  if (qs.quest?.questPoints && typeof cache.qp === "number" && cache.qp < qs.quest.questPoints)
    return true;
  return false;
}

function collectQuestSkillTargets(cache, settings) {
  const maxQuestHours = typeof settings.maxQuestSkillHours === "number" ? settings.maxQuestSkillHours : 12;
  const targets = [];
  for (const qs of cache.questStatuses) {
    if (qs.state !== "NEEDS_SKILLS" || !qs.quest)
      continue;
    if (hasUnmetNonSkillGates(qs, cache))
      continue;
    const missing = [];
    for (const [sk, reqLvl] of Object.entries(qs.quest.skills ?? {})) {
      const curLvl = cache.levels[sk] ?? 1;
      if (curLvl >= reqLvl || isCacheSkillDisabled(cache, sk))
        continue;
      missing.push({
        skill: sk,
        from: curLvl,
        to: reqLvl,
        hours: estimateSkillHours(sk, cache.xp[sk] ?? 0, reqLvl, cache.rates)
      });
    }
    if (missing.length === 0)
      continue;
    const totalHours = missing.reduce((s, m) => s + m.hours, 0);
    if (!Number.isFinite(totalHours) || totalHours > maxQuestHours)
      continue;
    targets.push({
      questName: qs.quest.name,
      aioId: qs.quest.aioId,
      tier: qs.quest.tier ?? "unlock",
      missing,
      totalHours
    });
  }
  targets.sort((a, b) => a.totalHours - b.totalHours);
  return targets;
}

// Single pure entry point: returns a holistic, ROI-scored leveling plan from an immutable AccountCache.
export function buildAccountPlan(inputCache, settings = {}) {
  const cache = inputCache?.usableStock instanceof Map ? inputCache : buildAccountCache(inputCache);
  const milestones = settings.milestones ?? {};
  const batchMinutes = typeof settings.batchMinutes === "number" ? settings.batchMinutes : PLAN_DEFAULT_BATCH_MINUTES;
  const preferBankedXp = settings.bankPlanPriority === "banked_xp" || settings.bankPlanPriority === "most_xp";

  const readyQuests = cache.questStatuses
    .filter((qs) => qs.state === "READY_FOR_AIOQUESTER" && qs.quest)
    .map((qs) => ({ aioId: qs.quest.aioId, name: qs.quest.name, tier: qs.quest.tier ?? "unlock" }));

  const bankPlans = computeBankPlansPure(cache, settings);
  const questSkillTargets = settings.questMode === "off" ? [] : collectQuestSkillTargets(cache, settings);
  const cookedFoodIds = [385, 373, 365, 379, 361, 329, 333, 315];
  const cookedFoodCount = typeof settings.cookedFoodCount === "number"
    ? settings.cookedFoodCount
    : cookedFoodIds.reduce((sum, id) => sum + (cache.usableStock.get(id) ?? 0), 0);
  const pipelines = evaluateCrossSkillPipelines(cache.usableStock, cache.levels, cache.questMap, {
    cookedFoodCount,
    coins: cache.coins,
    wantCannonballs: !!settings.wantCannonballs
  });
  const runeDemand = evaluateRuneDemand(cache.usableStock, cache.levels, cache.questMap, settings.runeDemandOpts);
  const jewelryReserve = evaluateJewelryReserve(cache.usableStock, cache.questMap, settings.jewelryReserveOpts);
  const ringOfForging = shouldPreferRingOfForging(cache.usableStock, cache.levels, {
    superheating: (cache.levels.magic ?? 1) >= 43 && (cache.usableStock.get(561) ?? 0) >= 1
  });
  const alchCandidates = findSupersededAlchCandidates(cache.usableStock, cache.levels, cache.questMap, settings.alchOpts);

  const candidates = [];

  // 1. Immediately runnable quests always lead.
  for (const q of readyQuests) {
    candidates.push({
      kind: "quest",
      key: `quest:${q.aioId}`,
      skill: null,
      score: q.tier === "unlock" ? 1000 : 960,
      reason: `ready quest: ${q.name}`,
      stopCondition: { kind: "quest", target: q.aioId, reason: `complete ${q.name}` }
    });
  }

  // 2. Short quest-unlock skill prerequisites (both combat AND non-combat skills!).
  for (const qt of questSkillTargets) {
    const first = qt.missing.sort((a, b) => a.hours - b.hours)[0];
    const hasXpBankPlan = (bankPlans.get(first.skill)?.bankedXp ?? 0) > 0;
    const bankBonus = hasXpBankPlan ? 25 : 0;
    const speedScore = Math.max(0, 120 - Math.round(qt.totalHours * 15));
    const unlockBonus = qt.tier === "unlock" ? 40 : 0;
    candidates.push({
      kind: hasXpBankPlan ? "bank_plan" : "quest_skill",
      key: `quest_skill:${qt.aioId}:${first.skill}`,
      skill: first.skill,
      questAioId: qt.aioId,
      estHours: first.hours,
      score: 740 + speedScore + unlockBonus + bankBonus,
      reason: `${first.skill} ${first.from}->${first.to} for ${qt.questName} (~${first.hours.toFixed(1)}h)`,
      stopCondition: { kind: "level", target: first.to, reason: `unlock ${qt.questName}` }
    });
  }

  // 3. Executable cached-bank plans (single unified simulation, resource-bounded stop targets).
  for (const [skill, bp] of bankPlans) {
    if (bp.bankedXp <= 0)
      continue;
    const rateNorm = Math.min(180, Math.round(bp.bestExecRate / 1000));
    const bankedNorm = Math.min(140, Math.round(bp.bankedXp / 2500));
    const value = preferBankedXp ? (bankedNorm * 1.4 + rateNorm * 0.4) : (rateNorm + bankedNorm * 0.4);
    const questBonus = bp.questRequired ? 60 : 0;
    candidates.push({
      kind: "bank_plan",
      key: `bank:${skill}`,
      skill,
      estMinutes: bp.estMinutes,
      score: Math.round(520 + value + questBonus),
      reason: `${skill} bank plan ${bp.startLevel}->${bp.endLevel} (+${bp.bankedXp} xp, ~${Math.round(bp.estMinutes)}m)`,
      stopCondition: {
        kind: "supplies",
        target: bp.endLevel,
        reason: `exhaust cached ${skill} supplies (lvl ${bp.endLevel})`
      }
    });
  }

  // 4. Sustainable gathering / combat / utility skills scored by lowest-level catch-up & breakpoint distance.
  const openGather = PLAN_GATHER_SKILLS.filter((sk) => (cache.xp[sk] ?? 0) < MAX_XP && !isCacheSkillDisabled(cache, sk));
  const lowestGather = openGather.length ? Math.min(...openGather.map((sk) => cache.levels[sk])) : 99;
  for (const sk of openGather) {
    const lvl = cache.levels[sk];
    const bp = nextBreakpointFor(sk, lvl, milestones);
    const target = bp ?? Math.min(99, lvl + 1);
    const hrs = estimateSkillHours(sk, cache.xp[sk] ?? 0, target, cache.rates);
    const catchup = Math.max(0, (lowestGather + 10) - lvl) * 6;
    const boundedByTime = hrs * 60 > batchMinutes;
    candidates.push({
      kind: "gather",
      key: `gather:${sk}`,
      skill: sk,
      estHours: hrs,
      score: Math.round(360 + catchup + (bp ? 20 : 0)),
      reason: `${sk} ${lvl}->${target}${bp ? " (unlock breakpoint)" : ""}`,
      stopCondition: boundedByTime
        ? { kind: "batch", target: batchMinutes, reason: `${batchMinutes}m ${sk} segment before re-scoring` }
        : { kind: "level", target, reason: `${sk} lvl ${target}` }
    });
  }

  const meleeOpen = MELEE_SKILLS.filter((sk) => (cache.xp[sk] ?? 0) < MAX_XP && !isCacheSkillDisabled(cache, sk));
  if (meleeOpen.length) {
    const avg = meleeOpen.reduce((s, sk) => s + cache.levels[sk], 0) / meleeOpen.length;
    const lowestMelee = meleeOpen.sort((a, b) => cache.levels[a] - cache.levels[b])[0];
    const bp = nextBreakpointFor(lowestMelee, cache.levels[lowestMelee], milestones);
    const target = bp ?? Math.min(99, cache.levels[lowestMelee] + 1);
    const catchup = Math.max(0, (lowestGather + 12) - avg) * 6;
    candidates.push({
      kind: "combat",
      key: "combat:melee",
      skill: lowestMelee,
      score: Math.round(350 + catchup + (bp ? 15 : 0)),
      reason: `melee (${lowestMelee} ${cache.levels[lowestMelee]}->${target})`,
      stopCondition: { kind: "batch", target: batchMinutes, reason: `${batchMinutes}m combat segment before re-scoring` }
    });
  }

  // 5. Phase 5 synergy signals: cross-skill pipelines, dynamic RC demand, superseded drop High Alch sink.
  for (const pipe of pipelines) {
    const primarySkill = (pipe.skills ?? []).find((sk) => (cache.xp[sk] ?? 0) < MAX_XP && !isCacheSkillDisabled(cache, sk)) ?? null;
    if (pipe.skills?.length && !primarySkill)
      continue;
    const rechargeBoost = pipe.step === "recharge_glory" && jewelryReserve.needGloryRecharge ? 35 : 0;
    candidates.push({
      kind: "synergy",
      key: `synergy:${pipe.key}:${pipe.step}`,
      skill: primarySkill,
      score: Math.round(460 + Math.min(120, pipe.priority) + rechargeBoost),
      reason: pipe.reason,
      stopCondition: { kind: "supplies", target: pipe.count, reason: `complete ${pipe.step} batch (${pipe.count})` }
    });
  }

  const essenceHave = cache.usableStock.get(1436) ?? 0;
  if (essenceHave >= 1 && (cache.xp.runecraft ?? 0) < MAX_XP && !isCacheSkillDisabled(cache, "runecraft")) {
    const topDemand = runeDemand[0];
    if (topDemand) {
      candidates.push({
        kind: "runecraft_demand",
        key: `rc_demand:${topDemand.key}`,
        skill: "runecraft",
        score: Math.round(480 + topDemand.priority),
        reason: topDemand.reason,
        stopCondition: { kind: "supplies", target: topDemand.target, reason: `craft ${topDemand.key} runes up to ${topDemand.target}` }
      });
    }
  }

  if (alchCandidates.length > 0 && (cache.xp.magic ?? 0) < MAX_XP && !isCacheSkillDisabled(cache, "magic")) {
    const totalDrops = alchCandidates.reduce((s, c) => s + c.count, 0);
    candidates.push({
      kind: "alch_sink",
      key: "alch:superseded_drops",
      skill: "magic",
      score: 495,
      reason: `High Alch ${totalDrops} superseded drop(s) (top: ${alchCandidates[0].name})`,
      stopCondition: { kind: "supplies", target: totalDrops, reason: `alch ${totalDrops} superseded item(s)` }
    });
  }

  // 6. Utility & ranged/magic camp coverage so all 19 skills are visible to the holistic planner.
  for (const utilSk of ["agility", "thieving"]) {
    if ((cache.xp[utilSk] ?? 0) >= MAX_XP || isCacheSkillDisabled(cache, utilSk))
      continue;
    const lvl = cache.levels[utilSk];
    const bp = nextBreakpointFor(utilSk, lvl, milestones);
    const target = bp ?? Math.min(99, lvl + 1);
    const catchup = Math.max(0, (lowestGather + 8) - lvl) * 5;
    candidates.push({
      kind: utilSk,
      key: `skill:${utilSk}`,
      skill: utilSk,
      score: Math.round(330 + catchup + (bp ? 15 : 0)),
      reason: `${utilSk} ${lvl}->${target}${bp ? " (unlock breakpoint)" : ""}`,
      stopCondition: { kind: "batch", target: batchMinutes, reason: `${batchMinutes}m ${utilSk} segment before re-scoring` }
    });
  }

  for (const campStyle of ["ranged", "magic"]) {
    if ((cache.xp[campStyle] ?? 0) >= MAX_XP || isCacheSkillDisabled(cache, campStyle))
      continue;
    const camp = pickRangedMagicCampSpot(null, campStyle, cache.levels, cache.questMap);
    if (!camp)
      continue;
    const hasSupply = campStyle === "ranged"
      ? ((cache.usableStock.get(882) ?? 0) + (cache.usableStock.get(884) ?? 0) + (cache.usableStock.get(886) ?? 0) + (cache.usableStock.get(888) ?? 0) + (cache.usableStock.get(890) ?? 0) + (cache.usableStock.get(892) ?? 0)) >= 20
      : (cache.usableStock.get(558) ?? 0) >= 20;
    if (!hasSupply)
      continue;
    const lvl = cache.levels[campStyle];
    candidates.push({
      kind: "camp",
      key: `camp:${campStyle}:${camp.campKey}`,
      skill: campStyle,
      score: 345,
      reason: `${campStyle} standoff camp at ${camp.campKey} (lvl ${lvl})`,
      stopCondition: { kind: "batch", target: batchMinutes, reason: `${batchMinutes}m ${campStyle} camp segment` }
    });
  }

  candidates.sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
  const recommended = candidates[0] ?? null;

  return {
    rev: cache.rev,
    capturedAt: cache.capturedAt,
    readyQuests,
    questSkillTargets,
    bankPlans,
    pipelines,
    runeDemand,
    jewelryReserve,
    ringOfForging,
    alchCandidates,
    candidates,
    recommended,
    stopCondition: recommended?.stopCondition ?? null
  };
}

// Shadow-mode comparison helper used to measure agreement before promoting accountPlan.js to primary.
export function evaluatePromotionReadiness(shadowPlan, liveFocus) {
  const rec = shadowPlan?.recommended ?? null;
  if (!rec && !liveFocus)
    return { agree: true, shadowKey: null, liveKey: null, deltaKind: "both_idle" };
  if (!rec)
    return { agree: false, shadowKey: null, liveKey: liveFocus?.skill ?? liveFocus?.key ?? "unknown", deltaKind: "shadow_idle" };
  if (!liveFocus)
    return { agree: false, shadowKey: rec.key, liveKey: null, deltaKind: "live_idle" };
  const liveSkill = liveFocus.skill ?? null;
  const agree = rec.key === liveFocus.key || (!!rec.skill && rec.skill === liveSkill);
  return {
    agree,
    shadowKey: rec.key,
    liveKey: liveFocus.key ?? liveSkill ?? "unknown",
    deltaKind: agree ? "match" : "diverged"
  };
}

// Hysteresis guard: keep the active task unless a new candidate is urgent (ready quest),
// the active task is missing/exhausted, or the challenger beats it by >= switchMargin.
export function shouldSwitchTask(currentTask, nextCandidate, opts = {}) {
  if (!nextCandidate)
    return false;
  if (!currentTask || currentTask.exhausted)
    return true;
  if (nextCandidate.kind === "quest" && currentTask.kind !== "quest")
    return true;
  if (currentTask.key === nextCandidate.key)
    return false;
  const margin = typeof opts.switchMargin === "number" ? opts.switchMargin : PLAN_DEFAULT_SWITCH_MARGIN;
  const curScore = Number(currentTask.score ?? 0);
  return nextCandidate.score >= curScore * (1 + margin);
}
