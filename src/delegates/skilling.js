// src/delegates/skilling.js: Skilling Built-In Adapters: RangingGuild & Opt-in TickWoodcutter; HerbloreSecondaries & PotionMaker moved to native src/activities/skills/herblorePipeline.js
import { Tile } from "@rs2b0t/api";
import { isSameSideOfMountain, localTile } from "../core/abiHelpers.js";
import { MAX_XP, n } from "../data/items.js";

export const skillingDelegateMethods = {
  // ---- RangingGuild (Ranged 40+, self-funds Rune arrows; kept delegated due to private ifButton(4552) ticket shop) ----
  pickRangingGuildPlan(snap = null) {
    if (this.isSkillDisabled("ranged"))
      return null;
    if (!this.getBuiltinMeta("RangingGuild"))
      return null;
    // Ranging Guild is on the West side (2658, 3439) — never launch from East side when White Wolf Mountain crossing is OFF!
    if (!this.settings.bool("allowCrossWhiteWolf", false) || !this.canWalkOverMountain()) {
      const here = localTile();
      if (here && !isSameSideOfMountain(here, new Tile(2658, 3439, 0)))
        return null;
    }
    const s = snap ?? this.getSnapshot();
    if ((s.xp.ranged ?? 0) >= MAX_XP || (s.levels.ranged ?? 1) < 40)
      return null;
    const reserve = this.settings.num("coinReserve", 2000);
    if (s.coins < reserve + 2000)
      return null;
    const perTrip = Math.min(20000, Math.max(2000, s.coins - reserve));
    return {
      coinsReserve: reserve,
      coinsPerTrip: perTrip,
      reason: `Ranged ${s.levels.ranged} archery competition (${n(perTrip)}gp/trip)`
    };
  },

  async startRangingGuild(plan) {
    if (!plan)
      return false;
    const goal = this.computeSkillStopTarget("ranged");
    const started = await this.startBuiltin("RangingGuild", {
      overrides: {
        coinsReserve: plan.coinsReserve,
        coinsPerTrip: plan.coinsPerTrip
      },
      reason: goal ? `${plan.reason} -> ${goal.label}` : plan.reason,
      maxMinutes: 0,
      stopCheck: () => {
        const hit = this.checkSkillGoalReached(goal);
        if (hit) {
          this.completeSkillGoal(hit, "RangingGuild");
          return `Ranged ${hit.reason} reached`;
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
