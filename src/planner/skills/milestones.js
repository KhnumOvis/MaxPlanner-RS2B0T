// src/planner/skills/milestones.js: Pure milestone table, skill/melee goal targets & trip sizing
import { Skills } from "@rs2b0t/api";

// Server-verified r289 unlock milestones across all 19 skills (gear, tools, spells, altars, courses, recipes)
export var SKILL_MILESTONES = {
  attack: [5, 10, 20, 30, 40, 60],
  strength: [10, 20, 30, 40, 50, 60, 70, 80, 90],
  defence: [5, 10, 20, 30, 40, 60],
  hitpoints: [20, 30, 40, 50, 60, 70, 80, 90],
  ranged: [5, 20, 30, 40, 50, 60, 70],
  prayer: [4, 13, 31, 37, 40, 43],
  woodcutting: [6, 15, 21, 30, 31, 36, 41, 45, 60, 75],
  fishing: [5, 10, 15, 20, 25, 30, 35, 40, 46, 50, 53, 62, 68, 76],
  cooking: [15, 25, 30, 32, 40, 43, 45, 53, 80, 82, 91],
  fletching: [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85],
  firemaking: [15, 30, 45, 60, 75],
  mining: [6, 15, 21, 30, 31, 40, 41, 50, 55, 60, 70, 85],
  smithing: [15, 20, 30, 40, 50, 70, 85],
  magic: [7, 21, 25, 27, 31, 37, 43, 45, 49, 51, 55, 57, 58, 59, 66, 68],
  crafting: [10, 14, 20, 24, 27, 28, 31, 34, 40, 43, 50, 55, 57, 60, 63, 66, 68, 70, 71, 73, 75, 77, 79, 80, 82, 84],
  herblore: [3, 5, 12, 20, 22, 25, 34, 38, 40, 45, 48, 50, 54, 55, 63, 65, 66, 70, 72, 75, 78],
  runecraft: [2, 5, 9, 14, 20, 27, 35, 44, 54, 59],
  agility: [15, 20, 40, 52, 70],
  thieving: [5, 25, 40, 55]
};

export const skillGoalMethods = {
  // ---- Pure Milestone-or-Level Goal Engine ---------------------------------------------------
  // Every started skill or combat task runs uninterrupted until its next milestone (pushing across
  // any late-game gap), or +1 level when no milestones remain before 99. Only Quartermaster pings
  // interrupt an active task, and the peer resumes its exact prior task immediately afterward!
  nextMilestoneForSkill(skill, curLvl = Skills.level(skill)) {
    const sk = String(skill ?? "").toLowerCase();
    const list = new Set(SKILL_MILESTONES[sk] ?? []);
    if (sk === "agility")
      list.add(40);
    if (this.shouldPrepQuests()) {
      for (const qs of this.questStatuses ?? []) {
        if (qs.state === "NEEDS_SKILLS" && typeof qs.quest?.skills?.[sk] === "number")
          list.add(qs.quest.skills[sk]);
      }
    }
    const sorted = [...list].filter((lvl) => lvl > curLvl && lvl < 99).sort((a, b) => a - b);
    return sorted[0] ?? null;
  },

  computeSkillStopTarget(skill) {
    if (!skill)
      return null;
    const sk = String(skill).toLowerCase();
    const curLvl = Skills.level(sk);
    if (curLvl >= 99)
      return null;
    const nextMs = this.nextMilestoneForSkill(sk, curLvl);
    const hasMilestone = nextMs !== null;
    const targetLevel = hasMilestone ? nextMs : Math.min(99, curLvl + 1);
    const reason = hasMilestone ? `milestone ${nextMs}` : `+1 lvl (${targetLevel})`;
    const label = hasMilestone ? `milestone ${nextMs}` : `lvl ${targetLevel} (+1)`;
    return {
      isMelee: false,
      skill: sk,
      startLevel: curLvl,
      targetLevel,
      nextMilestone: nextMs,
      hasMilestone,
      reason,
      label
    };
  },

  // Resolves meleeStyle setting into a concrete @rs2b0t/api MeleeCombatStyle ("attack" | "strength" | "defence" | "controlled" | "minimum").
  // For "strength_lead": keeps Strength ~7 levels ahead of Attack, keeps Defence within 10 levels of Attack up to 40 (Rune armor),
  // unlocks 60 Attack (Dragon weapons), then pushes 99 Strength -> 99 Attack -> 99 Defence.
  resolveEffectiveMeleeStyle(styleOverride = null) {
    const raw = String(styleOverride ?? this.settings.str("meleeStyle", "minimum") ?? "minimum").trim().toLowerCase();
    if (raw === "defense")
      return "defence";
    if (["attack", "strength", "defence", "controlled", "minimum"].includes(raw))
      return raw;
    if (raw === "strength_lead") {
      const atk = Skills.level("attack");
      const str = Skills.level("strength");
      const def = Skills.level("defence");
      const atkOpen = atk < 99 && !this.isSkillDisabled("attack");
      const strOpen = str < 99 && !this.isSkillDisabled("strength");
      const defOpen = def < 99 && !this.isSkillDisabled("defence");

      // Keep Defence within 10 levels of Attack up to 40 (and finish 40 Def once Rune weapon + 45 Str are online).
      if (defOpen && def < 40 && ((atk >= 40 && str >= 45) || def < atk - 10))
        return "defence";
      // Lead Attack with Strength by 7 levels until 60 Attack (Dragon tier) is unlocked.
      if (atk < 60) {
        if (strOpen && str < Math.min(67, atk + 7))
          return "strength";
        if (atkOpen)
          return "attack";
      }
      // Post-60 Attack: finish 40 Defence if still below, then 99 Strength -> 99 Attack -> 99 Defence.
      if (defOpen && def < 40)
        return "defence";
      if (strOpen)
        return "strength";
      if (atkOpen)
        return "attack";
      if (defOpen)
        return "defence";
    }
    return "minimum";
  },

  computeMeleeStopTarget(styleOverride = null) {
    const style = this.resolveEffectiveMeleeStyle(styleOverride);
    const tracked = ["attack", "strength", "defence"].includes(style)
      ? [style]
      : ["attack", "strength", "defence"];
    const targets = {};
    const parts = [];
    for (const sk of tracked) {
      const g = this.computeSkillStopTarget(sk);
      if (g) {
        targets[sk] = g;
        parts.push(`${sk.slice(0, 3)} ${g.hasMilestone ? `ms ${g.targetLevel}` : `${g.targetLevel}(+1)`}`);
      }
    }
    if (parts.length === 0)
      return null;
    return {
      isMelee: true,
      style,
      targets,
      label: parts.join("/")
    };
  },

  checkSkillGoalReached(goal) {
    if (!goal)
      return null;
    if (goal.isMelee && goal.targets) {
      for (const [sk, sub] of Object.entries(goal.targets)) {
        if (!sub)
          continue;
        const cur = Skills.level(sk);
        if (cur >= sub.targetLevel) {
          const isMilestone = !!(sub.hasMilestone && sub.nextMilestone && cur >= sub.nextMilestone);
          const hitReason = isMilestone ? `milestone ${sub.nextMilestone}` : `level ${cur} (+1)`;
          return { reached: true, isMelee: true, skill: sk, level: cur, reason: hitReason };
        }
      }
      return null;
    }
    if (goal.skill && typeof goal.targetLevel === "number") {
      const cur = Skills.level(goal.skill);
      if (cur >= goal.targetLevel) {
        const isMilestone = !!(goal.hasMilestone && goal.nextMilestone && cur >= goal.nextMilestone);
        const hitReason = isMilestone ? `milestone ${goal.nextMilestone}` : `level ${cur} (+1)`;
        return { reached: true, isMelee: false, skill: goal.skill, level: cur, reason: hitReason };
      }
    }
    return null;
  },

  isSkillGoalValidFor(goal, skill, isMelee = false) {
    if (!goal || typeof goal !== "object")
      return false;
    if (isMelee)
      return !!goal.isMelee && !!goal.targets && typeof goal.targets === "object";
    const sk = String(skill ?? "").toLowerCase();
    return !goal.isMelee && !!sk && String(goal.skill ?? "").toLowerCase() === sk && typeof goal.targetLevel === "number";
  },

  checkJobSkillGoal(job, skill, isMelee = false) {
    if (!job)
      return null;
    if (!this.isSkillGoalValidFor(job.skillGoal, skill, isMelee)) {
      const focusGoal = this.focus?.skillGoal;
      const lockedGoal = this.lockedTask?.skillGoal;
      if (this.isSkillGoalValidFor(focusGoal, skill, isMelee))
        job.skillGoal = focusGoal;
      else if (this.isSkillGoalValidFor(lockedGoal, skill, isMelee))
        job.skillGoal = lockedGoal;
      else
        job.skillGoal = isMelee ? this.computeMeleeStopTarget(job.meleeStyle) : this.computeSkillStopTarget(skill);
    }
    return this.checkSkillGoalReached(job.skillGoal);
  },

  completeSkillGoal(hit, contextLabel = "") {
    if (!hit)
      return;
    this.log(`=== SKILL GOAL REACHED${contextLabel ? ` (${contextLabel})` : ""}: ${hit.skill} hit lvl ${hit.level} (${hit.reason}) — re-evaluating plan ===`);
    this.focus = null;
    this.lockedTask = null;
    this.suspendedTask = null;
    this.saveState(true);
  },

  attachFocusGoal(focusObj, existingGoal = null) {
    if (!focusObj || focusObj.foodRun || focusObj.mode === "coal_resupply" || focusObj.mode === "tan") {
      if (focusObj?.skillGoal)
        delete focusObj.skillGoal;
      return focusObj;
    }
    const isMelee = focusObj.mode === "combat";
    const validExisting = this.isSkillGoalValidFor(existingGoal, focusObj.skill, isMelee) ? existingGoal : null;
    const goal = validExisting
      ?? (isMelee ? this.computeMeleeStopTarget() : this.computeSkillStopTarget(focusObj.skill));
    if (goal) {
      focusObj.skillGoal = goal;
      if (!goal.isMelee && typeof goal.targetLevel === "number")
        focusObj.untilLevel = goal.targetLevel;
    }
    return focusObj;
  },

  formatFocusGoalTag(focusObj = this.focus) {
    if (!focusObj)
      return "";
    if (focusObj.foodRun)
      return " -> food run (40 food)";
    const isMelee = focusObj.mode === "combat";
    if (this.isSkillGoalValidFor(focusObj.skillGoal, focusObj.skill, isMelee) && focusObj.skillGoal?.label)
      return ` -> ${focusObj.skillGoal.label}`;
    if (focusObj.untilLevel)
      return ` -> lvl ${focusObj.untilLevel}`;
    return "";
  },

  formatJobGoalTag(job = this.activeJob) {
    if (this.focus?.foodRun && this.mode === "gather")
      return " -> food run (40 food)";
    const g = job?.skillGoal ?? this.focus?.skillGoal ?? this.lockedTask?.skillGoal;
    return g?.label ? ` -> ${g.label}` : "";
  },

  recipeSetsPerTrip(recipePlan) {
    if (recipePlan.per.every((p) => p.stackable))
      return 1500;
    const slotsPerSet = recipePlan.per.reduce((sum, p) => sum + (p.stackable ? 0 : p.qty), 0);
    return Math.max(1, Math.floor((28 - recipePlan.tools.length) / Math.max(1, slotsPerSet)));
  }
};
