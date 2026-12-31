// src/planner/engine.js: Strict QP & Quest Readiness Gate
import { COINS_ID, MAX_XP } from "../data/items.js";
import { QUEST_CATALOG, REUSABLE_QUEST_TOOL_IDS, isQuestComplete, meleeCombatLevel, normQuest, normalizeQuestStatus, questCombatShort, questNeedsFullKit, questRequirements } from "../data/quests.js";
import { questRank } from "../data/questOrder.js";
import { ASSUMES, METHODS, RECIPES, lossFor, method } from "../data/recipes.js";

export var SKILLS = [
  "attack",
  "strength",
  "defence",
  "hitpoints",
  "ranged",
  "prayer",
  "woodcutting",
  "fishing",
  "cooking",
  "fletching",
  "firemaking",
  "mining",
  "smithing",
  "magic",
  "crafting",
  "herblore",
  "runecraft",
  "agility",
  "thieving"
];

export function xpForLevel(level) {
  let points = 0;
  for (let l = 1; l < level; l++)
    points += Math.floor(l + 300 * 2 ** (l / 7));
  return Math.floor(points / 4);
}

export function levelForXp(xp) {
  let level = 1;
  while (level < 99 && xp >= xpForLevel(level + 1))
    level++;
  return level;
}

export function evaluateQuests(xpBySkill, rawStock, questMap, prepQuestsEnabled, currentQuestPoints = null, questMode = "unlocks", itemsShort = null, firstQuestIds = []) {
  const remainingStock = new Map(rawStock);
  const questNeeds = new Map;
  const readyQuestNeeds = new Map;
  const questReserved = new Map;
  const questStatuses = [];
  const readyForAIOQuester = [];

  // Compute highest QP ceiling required by any incomplete unlock quest (32 for Dragon Slayer, 55 for Heroes' Quest)
  let neededQpCeiling = 0;
  for (const q of QUEST_CATALOG) {
    if (q.tier === "qp" || !q.questPoints)
      continue;
    if (!isQuestComplete(questMap.get(normQuest(q.name))))
      neededQpCeiling = Math.max(neededQpCeiling, q.questPoints);
  }
  const hasNumericQp = typeof currentQuestPoints === "number" && Number.isFinite(currentQuestPoints);
  const needMoreQp = questMode === "all" || (neededQpCeiling > 0 && (!hasNumericQp || currentQuestPoints < neededQpCeiling));

  // Easiest first, which also decides who gets scarce items. Quests we collected for come before that,
  // so no other quest can claim their items.
  // A quest that is started, or whose state is unreadable, asks for nothing, but it keeps what it may still need.
  const keepHeld = (quest) => {
    const reserved = new Map;
    for (const req of quest.keepItems && prepQuestsEnabled ? quest.items : []) {
      let left = req.qty;
      for (const id of req.anyOf ?? [req.id]) {
        const used = Math.min(left, remainingStock.get(id) ?? 0);
        if (used <= 0)
          continue;
        left -= used;
        remainingStock.set(id, remainingStock.get(id) - used);
        reserved.set(id, used);
        questReserved.set(id, (questReserved.get(id) ?? 0) + used);
      }
    }
    return reserved;
  };
  const turn = (quest) => (firstQuestIds.includes(quest.aioId) ? firstQuestIds.indexOf(quest.aioId) - 1000 : questRank(quest));
  const catalog = [...QUEST_CATALOG].sort((a, b) => turn(a) - turn(b));
  for (const quest of catalog) {
    const rawStatus = questMap.get(normQuest(quest.name)) ?? "unknown";
    if (quest.tier === "qp" && !needMoreQp && !isQuestComplete(rawStatus))
      continue;
    if (isQuestComplete(rawStatus)) {
      questStatuses.push({ quest, state: "COMPLETE", missingSkills: [], missingItems: [] });
      continue;
    }
    // Never plan items for a quest whose status we could not read: it may already be done.
    if (rawStatus === "unknown") {
      keepHeld(quest);
      questStatuses.push({ quest, state: "UNVERIFIED", missingSkills: [], missingItems: [], rawStatus });
      continue;
    }

    const missingSkills = [];
    const lacks = { skills: [], combat: null, qp: null, quests: [], coins: 0 }; // the same, for planning ahead
    if (quest.questPoints) {
      if (typeof currentQuestPoints !== "number" || !Number.isFinite(currentQuestPoints))
        missingSkills.push(`QP ?/${quest.questPoints}`);
      else if (currentQuestPoints < quest.questPoints)
        missingSkills.push(`QP ${currentQuestPoints}/${quest.questPoints}`);
      if (!(currentQuestPoints >= quest.questPoints))
        lacks.qp = { have: currentQuestPoints ?? 0, need: quest.questPoints };
    }
    for (const prereq of quest.prereqQuests ?? []) {
      if (!isQuestComplete(questMap.get(normQuest(prereq)))) {
        missingSkills.push(`quest ${prereq}`);
        lacks.quests.push(prereq);
      }
    }
    const levelOf = (skill) => levelForXp(xpBySkill[skill] ?? 0);
    const required = questRequirements(quest, levelOf);
    const inProgress = normalizeQuestStatus(rawStatus) === "in_progress";
    const tooWeak = inProgress ? null : questCombatShort(quest, levelOf);
    if (tooWeak) {
      missingSkills.push(tooWeak);
      lacks.combat = { have: meleeCombatLevel(levelOf), need: quest.combat };
    }
    for (const [skill, reqLvl] of Object.entries(required.skills)) {
      const curLvl = levelOf(skill);
      if (curLvl < reqLvl) {
        missingSkills.push(`${skill} ${curLvl}/${reqLvl}`);
        lacks.skills.push({ skill, have: curLvl, need: reqLvl });
      }
    }

    const needsKit = questNeedsFullKit(quest, rawStatus, itemsShort);
    if (needsKit && (quest.coins ?? 0) > (rawStock.get(COINS_ID) ?? 0)) {
      missingSkills.push(`${quest.coins} coins`);
      lacks.coins = quest.coins;
    }

    const missingItems = [];
    const reserved = needsKit ? new Map : keepHeld(quest);
    for (const req of needsKit ? required.items : []) {
      const idsToCheck = Array.isArray(req.anyOf) && req.anyOf.length ? req.anyOf : [req.id];
      let remaining = req.qty;
      for (const altId of idsToCheck) {
        if (remaining <= 0)
          break;
        const reusable = REUSABLE_QUEST_TOOL_IDS.has(altId);
        const have = (reusable ? rawStock.get(altId) : remainingStock.get(altId)) ?? 0;
        const used = Math.min(have, remaining);
        if (used > 0) {
          if (!reusable) {
            remainingStock.set(altId, have - used);
            reserved.set(altId, (reserved.get(altId) ?? 0) + used);
            if (prepQuestsEnabled)
              questReserved.set(altId, (questReserved.get(altId) ?? 0) + used);
          }
          remaining -= used;
        }
      }
      if (remaining > 0) {
        missingItems.push({ id: req.id, qty: remaining });
        if (prepQuestsEnabled) {
          questNeeds.set(req.id, (questNeeds.get(req.id) ?? 0) + remaining);
          if (missingSkills.length === 0)
            readyQuestNeeds.set(req.id, (readyQuestNeeds.get(req.id) ?? 0) + remaining);
        }
      }
    }

    let state = "READY_FOR_AIOQUESTER";
    if (missingSkills.length > 0)
      state = "NEEDS_SKILLS";
    else if (missingItems.length > 0)
      state = "NEEDS_ITEMS";
    else
      readyForAIOQuester.push(quest.name);

    questStatuses.push({ quest, state, missingSkills, missingItems, rawStatus, reserved, lacks });
  }

  if (prepQuestsEnabled) {
    if ((xpBySkill.smithing ?? 0) < MAX_XP || (xpBySkill.magic ?? 0) < MAX_XP) {
      if ((rawStock.get(1387) ?? 0) < 1)
        questNeeds.set(1387, Math.max(questNeeds.get(1387) ?? 0, 1));
    }
    if ((xpBySkill.fletching ?? 0) < MAX_XP) {
      if ((rawStock.get(946) ?? 0) < 1)
        questNeeds.set(946, Math.max(questNeeds.get(946) ?? 0, 1));
    }
  }

  return { questStatuses, readyForAIOQuester, questNeeds, readyQuestNeeds, questReserved, remainingStock };
}

export function plan(account) {
  const stock = new Map(account.stock);
  const xp = Object.fromEntries(SKILLS.map((skill) => [skill, account.xp[skill] ?? 0]));
  const banked = Object.fromEntries(SKILLS.map((skill) => [skill, 0]));
  const level = (skill) => levelForXp(xp[skill]);
  const gain = (skill, amt) => {
    xp[skill] += amt;
    banked[skill] += amt;
  };
  const has = (id) => stock.get(id) ?? 0;
  // Virtually convert banked raw hides into tanned leather for accurate Crafting banked-XP projections
  // (prefer Hard leather when Crafting >= 28 or cowhide count is high enough to reach 28).
  const simCraftLvl = level("crafting");
  let simCoins = has(COINS_ID);
  const virtualTan = (rawId, outId, cost) => {
    const rawQty = has(rawId);
    if (rawQty <= 0)
      return;
    const canAfford = cost > 0 ? Math.floor(simCoins / cost) : rawQty;
    const amt = Math.min(rawQty, canAfford);
    if (amt > 0) {
      stock.set(rawId, rawQty - amt);
      stock.set(outId, has(outId) + amt);
      simCoins -= amt * cost;
    }
  };
  virtualTan(1747, 2509, 20);
  virtualTan(1749, 2507, 20);
  virtualTan(1751, 2505, 20);
  virtualTan(1753, 1745, 20);
  if (simCraftLvl >= 28)
    virtualTan(1739, 1743, 3);
  else
    virtualTan(1739, 1741, 1);

  const hasQuestMap = account.questMap && account.questMap.size > 0;
  const questOk = (recipe) => {
    if (!hasQuestMap)
      return true;
    if (recipe.reqQuest && !isQuestComplete(account.questMap.get(normQuest(recipe.reqQuest))))
      return false;
    if (Array.isArray(recipe.reqQuests) && recipe.reqQuests.some((q) => !isQuestComplete(account.questMap.get(normQuest(q)))))
      return false;
    return true;
  };
  const usable = (recipe) => level(recipe.skill) >= recipe.level && questOk(recipe) && (!recipe.gauntlets || account.gauntlets) && (!recipe.bonus || level(recipe.bonus.skill) >= recipe.bonus.level) && recipe.inputs.every((input) => has(input.id) >= input.qty);
  const consume = (skill) => {
    const recipes = RECIPES.filter((recipe) => recipe.skill === skill);
    while (xp[skill] < MAX_XP) {
      let best;
      for (const recipe of recipes)
        if (usable(recipe) && (!best || (recipe.rate ?? recipe.xp) > (best.rate ?? best.xp) || ((recipe.rate ?? recipe.xp) === (best.rate ?? best.xp) && recipe.xp > best.xp)))
          best = recipe;
      if (!best)
        return;
      const each = best.xp * lossFor(account, skill);
      const toNext = level(skill) < 99 ? xpForLevel(level(skill) + 1) - xp[skill] : MAX_XP - xp[skill];
      const count = Math.min(...best.inputs.map((input) => Math.floor(has(input.id) / input.qty)), Math.max(1, Math.ceil(Math.min(toNext, MAX_XP - xp[skill]) / each)));
      for (const input of best.inputs)
        stock.set(input.id, has(input.id) - input.qty * count);
      for (const output of best.outputs ?? [])
        stock.set(output.id, has(output.id) + output.qty * count);
      gain(skill, each * count);
      if (best.bonus)
        gain(best.bonus.skill, best.bonus.xp * count);
    }
  };
  for (const skill of new Set(RECIPES.map((recipe) => recipe.skill)))
    consume(skill);

  const need = {};
  const notes = {};
  const afterBank = { ...xp };
  const projected = { ...xp };
  for (const [skill, ladder] of Object.entries(METHODS)) {
    need[skill] = new Map;
    notes[skill] = [];
    let at = projected[skill];
    if (at >= MAX_XP)
      continue;
    if (ASSUMES[skill])
      notes[skill].push(ASSUMES[skill]);
    if (at < xpForLevel(ladder[0][0])) {
      notes[skill].push(`reach level ${ladder[0][0]} by another method or quest first`);
      at = xpForLevel(ladder[0][0]);
    }
    for (let i = 0; i < ladder.length; i++) {
      const end = i + 1 < ladder.length ? Math.min(MAX_XP, xpForLevel(ladder[i + 1][0])) : MAX_XP;
      if (at >= end)
        continue;
      const steps = ladder[i][1].map(method);
      const each = steps.reduce((sum, step) => sum + step.xp, 0) * lossFor(account, skill);
      const count = Math.ceil((end - at) / each);
      const made = new Set(steps.flatMap((step) => (step.outputs ?? []).map((output) => output.id)));
      for (const input of steps.flatMap((step) => step.inputs)) {
        if (made.has(input.id))
          continue;
        const wanted = input.qty * count;
        const spare = Math.min(wanted, has(input.id));
        stock.set(input.id, has(input.id) - spare);
        if (wanted > spare)
          need[skill].set(input.id, (need[skill].get(input.id) ?? 0) + wanted - spare);
      }
      for (const step of steps)
        if (step.bonus)
          projected[step.bonus.skill] += step.bonus.xp * count;
      at += each * count;
    }
  }
  return SKILLS.map((skill) => ({
    skill,
    xp: account.xp[skill] ?? 0,
    banked: Math.floor(banked[skill]),
    short: Math.max(0, Math.ceil(MAX_XP - afterBank[skill])),
    need: [...need[skill] ?? []].map(([id, qty]) => ({ id, qty })),
    notes: notes[skill] ?? []
  }));
}
