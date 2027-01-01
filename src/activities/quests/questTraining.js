// src/activities/quests/questTraining.js: Trains only as far as the next quest needs, in the style that gets there soonest,
// and keeps the runes, arrows and bow for safe-spotted quest fights in stock
import { Skills } from "@rs2b0t/api";
import { itemName } from "../../data/items.js";
import { COMBAT_TIERS, SHORTBOWS, STRIKE_SPELLS } from "../../data/combat.js";
import { meleeCombatLevel, questSafeStyles, questStylePlan } from "../../data/quests.js";
import { xpForLevel } from "../../planner/engine.js";
import { getNativeQuest, isNativeQuest } from "../../quests/registry.js";

const MAX_TRAINING_HOURS = 12; // longer gaps are left to the ordinary skill plan
const TRAINING_CASTS = 250; // Wind Strikes bought per trip
const MELEE_GROWTH = ["attack", "strength", "defence"];

const levelNow = (skill) => Skills.level(skill);

export const questTrainingMethods = {
  // Combat levels a quest asks of this account now, by the rules of questFightShortfall(): without a way out and
  // after two deaths it is more than the catalogue says. `safe` goes with a safe-spot style.
  questFightGoal(quest) {
    const deaths = this.questDeaths.get(quest.aioId);
    const beaten = (deaths?.count ?? 0) >= 2;
    const escapeTile = getNativeQuest(quest.aioId)?.escapeBank;
    const canEscape = !escapeTile || !!this.bestAnyTeleportFor(escapeTile, false);
    return {
      melee: Math.max((canEscape ? quest.combat : (quest.combatNoEscape ?? quest.combat)) ?? 0, beaten ? deaths.level + 2 : 0),
      safe: beaten ? Infinity : (quest.combatSafe ?? 0) + (canEscape ? 0 : 5)
    };
  },

  // The style for a quest's fights: "melee" once the level is there, else a safe-spot style the account can use.
  questFightStyle(quest) {
    const have = meleeCombatLevel(levelNow);
    const goal = this.questFightGoal(quest);
    if (have >= goal.melee || have < goal.safe)
      return "melee";
    const usable = questSafeStyles(quest, levelNow).filter((plan) => this.styleKitMissing(this.questStyleKit(plan)).every((need) => this.shopFirst(need.id)));
    return usable[0]?.style ?? "melee";
  },

  // What to carry into a quest's fights: { style, spell, items: [{ id, qty }] }. Melee brings nothing extra.
  questFightKit(quest) {
    const style = this.questFightStyle(quest);
    return style === "melee" ? { style, spell: null, items: [] } : this.questStyleKit(questStylePlan(quest, style));
  },

  questStyleKit({ style, shots }, level = Skills.level(style)) {
    if (style === "magic") {
      const spell = STRIKE_SPELLS.find((s) => level >= s.level);
      return { style, spell: spell.name, items: spell.runes.map(([id, per]) => ({ id, qty: per * shots })) };
    }
    return { style, spell: null, items: [{ id: this.bestShortbow() ?? 841, qty: 1 }, { id: 884, qty: Math.ceil(shots * 1.2) }] };
  },

  bestShortbow() {
    return SHORTBOWS.find(([id, level]) => Skills.level("ranged") >= level && (this.bankStock.get(id) ?? 0) > 0)?.[0] ?? null;
  },

  styleKitMissing(kit) {
    return kit.items.map(({ id, qty }) => ({ id, qty: qty - (this.bankStock.get(id) ?? 0) })).filter((need) => need.qty > 0);
  },

  // ---- Training for the next quest --------------------------------------------------------------
  // Hours of melee training from the present levels to a combat level, raising the lowest skill each time.
  meleeTrainingHours(target) {
    const level = Object.fromEntries([...MELEE_GROWTH, "hitpoints", "prayer"].map((s) => [s, Skills.level(s)]));
    let hpXp = Skills.xp("hitpoints");
    let hours = 0;
    while (meleeCombatLevel((s) => level[s]) < target) {
      const skill = [...MELEE_GROWTH].sort((a, b) => level[a] - level[b])[0];
      if (level[skill] >= 99)
        return Infinity;
      const xp = xpForLevel(level[skill] + 1) - xpForLevel(level[skill]);
      hours += xp / (1500 + 120 * (level.attack + level.strength) / 2);
      level[skill]++;
      hpXp += xp / 3;
      while (level.hitpoints < 99 && hpXp >= xpForLevel(level.hitpoints + 1))
        level.hitpoints++;
    }
    return hours;
  },

  // Same for Magic or Ranged, with the time to earn the runes or arrows added.
  styleTrainingHours(style, target) {
    const xp = Math.max(0, xpForLevel(target) - Skills.xp(style));
    if (style === "magic")
      return xp / 5000 + xp / 7 * 11 / 3000;
    return xp / (1500 + 120 * (Skills.level("ranged") + target) / 2) + 400 / 3000;
  },

  // The quickest way to be strong enough for one quest, or null.
  questLevelPlan(quest) {
    const have = meleeCombatLevel(levelNow);
    const goal = this.questFightGoal(quest);
    const options = [{ style: "melee", level: goal.melee, hours: this.meleeTrainingHours(goal.melee) }];
    for (const style of ["magic", "ranged"]) {
      const plan = questStylePlan(quest, style);
      if (!plan || goal.safe === Infinity || this.isSkillDisabled(style) || Skills.level(style) >= plan.level && have >= goal.safe)
        continue; // no such safe spot, or only its runes or arrows are missing
      // First the melee levels for the rest of the quest, then the style itself.
      const base = have < goal.safe ? this.meleeTrainingHours(goal.safe) : 0;
      const hours = base + this.styleTrainingHours(style, plan.level);
      options.push(base > 0 ? { style: "melee", level: goal.safe, hours } : { style, level: plan.level, hours });
    }
    const canSupply = (kit) => this.styleKitMissing(kit).every((need) => this.shopFirst(need.id));
    const supplied = (option) => option.style === "melee" || canSupply(this.trainingKit(option.style)) && canSupply(this.questStyleKit(questStylePlan(quest, option.style), option.level));
    return options.filter((o) => o.hours > 0 && Number.isFinite(o.hours) && supplied(o)).sort((a, b) => a.hours - b.hours)[0] ?? null;
  },

  trainingKit(style) {
    if (style === "magic")
      return { style, spell: "Wind Strike", items: [{ id: 556, qty: TRAINING_CASTS }, { id: 558, qty: TRAINING_CASTS }] };
    const arrow = [884, 882].find((id) => (this.bankStock.get(id) ?? 0) >= 60) ?? ([882, 884].find((id) => this.shopFirst(id)) ?? 882);
    return { style, spell: null, items: [{ id: this.bestShortbow() ?? 841, qty: 1 }, { id: arrow, qty: 150 }] };
  },

  planQuestLevelUp(snap) {
    if (this.isCombatOff() || !this.settings.bool("autoTrain", true))
      return null;
    const plans = [];
    for (const qs of snap.questStatuses ?? []) {
      if (!isNativeQuest(qs.quest?.aioId) || !this.canGoToQuest(qs))
        continue;
      const onlyLevels = qs.state === "NEEDS_SKILLS"
        ? qs.missingSkills.length > 0 && qs.missingSkills.every((text) => text.startsWith("melee combat"))
        : qs.state === "READY_FOR_AIOQUESTER" && this.questFightShortfall(qs.quest)?.kind === "combat";
      const plan = onlyLevels ? this.questLevelPlan(qs.quest) : null;
      if (plan && plan.hours <= MAX_TRAINING_HOURS)
        plans.push({ quest: qs.quest, ...plan });
    }
    const best = plans.sort((a, b) => a.hours - b.hours)[0];
    const tier = best && this.questTrainingTier(best.style, best.quest.food);
    return tier ? { ...best, tier } : null;
  },

  // An opponent for these levels. Only the harmless ones unless there is food beyond what the quest needs;
  // Magic and Ranged start on them too.
  questTrainingTier(style, questFood = 0) {
    const tier = this.combatTier();
    if (style === "melee" && tier && (!tier.food || this.foodCount() >= 8 + questFood))
      return tier;
    return COMBAT_TIERS.filter((t) => !t.food && !t.freeHealNpc && !this.isFightSpotBlocked(t.name) && this.canTravelTo(t.anchor) && (style !== "melee" ? t.target === "Cow" : this.meleeAvg() >= t.minAvg))
      .sort((a, b) => b.minAvg - a.minAvg)[0] ?? null;
  },

  startQuestLevelUp({ quest, style, level, hours, tier }) {
    if (style !== "melee") {
      const kit = this.trainingKit(style);
      const enough = style === "magic" ? kit.items.every(({ id }) => (this.bankStock.get(id) ?? 0) >= 25) : this.styleKitMissing({ items: [kit.items[0], { ...kit.items[1], qty: 30 }] }).length === 0;
      if (!enough) {
        const need = this.styleKitMissing(kit)[0];
        return this.startSkillShopJob(need.id, need.qty, style, `${style} training for ${quest.name}`);
      }
    }
    const goal = style === "melee" ? `combat ${meleeCombatLevel(levelNow)} -> ${level}` : `${style} ${Skills.level(style)} -> ${level}`;
    this.log(`training for ${quest.name}: ${goal} at ${tier.name} (about ${hours.toFixed(1)}h)`);
    this.focus = { skill: style === "melee" ? "strength" : style, mode: "combat" };
    this.startCombatTraining(tier, { style, questGoal: { quest: quest.name, style, level, food: quest.food ?? 0 } });
    return true;
  },

  questGoalReached({ style, level }) {
    return (style === "melee" ? meleeCombatLevel(levelNow) : Skills.level(style)) >= level;
  },

  describeMissing(needs) {
    return needs.map((need) => `${need.qty} x ${itemName(need.id)}`).join(", ");
  }
};
