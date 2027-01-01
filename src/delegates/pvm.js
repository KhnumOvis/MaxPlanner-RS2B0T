// src/delegates/pvm.js: Opt-In Heavyweight Dragon Delegate: JiveDragons; RockCrab, ChaosDruidKiller, HillGiant & FireGiant moved to native src/activities/combat/pvmCamps.js
import { Equipment, Tile } from "@rs2b0t/api";
import { isSameSideOfMountain, localTile } from "../core/abiHelpers.js";
import { MELEE_SKILLS } from "../data/combat.js";
import { MAX_XP } from "../data/items.js";
import { isQuestComplete } from "../data/quests.js";

export const pvmDelegateMethods = {
  pickJiveDragonsPlan(snap = null) {
    if (this.isSkillDisabled("combat"))
      return null;

    const modePref = String(this.settings.str("pvmMode", "auto") ?? "auto").trim().toLowerCase();
    if (modePref !== "dragons")
      return null;
    if (!this.getBuiltinMeta("JiveDragons") || this.isFightSpotBlocked("JiveDragons"))
      return null;

    const s = snap ?? this.getSnapshot();
    const meleeOpen = MELEE_SKILLS.some((sk) => (s.xp[sk] ?? 0) < MAX_XP);
    const prayerOpen = (s.xp.prayer ?? 0) < MAX_XP;
    if (!meleeOpen && !prayerOpen)
      return null;

    const avg = s.meleeAvg;
    const food = s.foodCount;
    const minFood = 8;
    const hasShield = (s.bankStock.get(1540) ?? 0) >= 1 || Equipment.contains("Dragonfire shield");
    const hasDustyKey = (s.bankStock.get(1590) ?? 0) >= 1;
    const hasHeroes = isQuestComplete(s.questMap.get("heroes' quest"));
    const hasWatchtower = isQuestComplete(s.questMap.get("watchtower"));

    if (!hasShield || avg < 60 || food < Math.max(14, minFood))
      return null;

    let site = null;
    if (hasHeroes)
      site = "heroes-blue";
    else if (hasWatchtower)
      site = "gutanoth-blue";
    else if (hasDustyKey || (s.levels.agility ?? 1) >= 70)
      site = "taverley-blue";
    if (!site)
      return null;
    if (!this.settings.bool("allowCrossWhiteWolf", false) || !this.canWalkOverMountain()) {
      const siteTile = site === "gutanoth-blue" ? new Tile(2560, 3040, 0) : new Tile(2905, 3480, 0);
      const here = localTile();
      if (here && !isSameSideOfMountain(here, siteTile))
        return null;
    }

    const meleeStyle = this.resolveMeleeStyleForCamp();
    return {
      site,
      meleeStyle,
      reason: `Blue dragons (${site}, ${meleeStyle})`
    };
  },

  async startJiveDragons(plan) {
    if (!plan)
      return false;
    const ready = await this.ensureDelegateCombatGear("melee", { skipSlots: new Set(["shield"]), forceIds: [1540], label: "JiveDragons" });
    if (!ready || !Equipment.items().some((i) => i?.id === 1540)) { // no step towards a dragon without the shield on the arm
      if ((this.dragonGearFails = (this.dragonGearFails ?? 0) + 1) >= 3) {
        this.dragonGearFails = 0;
        this.restSkill("combat", "no weapon or no anti-dragon shield in hand");
      }
      return false;
    }
    this.dragonGearFails = 0;
    const goal = this.computeMeleeStopTarget(plan.meleeStyle);
    const started = await this.startBuiltin("JiveDragons", {
      overrides: {
        site: plan.site,
        combatStyle: "melee",
        meleeStyle: plan.meleeStyle
      },
      requiredKeys: ["site"],
      reason: goal ? `${plan.reason} -> ${goal.label}` : plan.reason,
      maxMinutes: 0,
      stopCheck: () => {
        const hit = this.checkSkillGoalReached(goal);
        if (hit) {
          this.completeSkillGoal(hit, "JiveDragons");
          return `${hit.skill} ${hit.reason} reached`;
        }
        return null;
      }
    });
    if (started && this.delegate) {
      this.delegate.skillGoal = goal;
      const snapTask = this.captureCurrentTaskState();
      if (snapTask)
        this.lockSkillTask(snapTask);
    }
    return started;
  }
};
