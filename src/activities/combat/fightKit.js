// src/activities/combat/fightKit.js: before a training fight, what is really worn and carried counts, not what was clicked (C4)
import { Execution } from "@rs2b0t/api";
import { invCountById, isZanarisTile, localTile } from "../../core/abiHelpers.js";
import { COMBAT_MELEE_SLOTS } from "../../data/combat.js";

const UNWEARABLE_MS = 1800000;
const TIER_FOOD = 8; // as combatReady() asks for before the job starts
const CAMP_FOOD = { firegiant: 12, brimfire: 12, brimdemon: 12, chaosdruid: 8, hillgiant: 8, rockcrab: 0 }; // as pvmCamps.js asks for

export const fightKitMethods = {
  isUnwearable(id) {
    return Date.now() < (this.unwearable?.get(id) ?? 0);
  },

  // Puts everything on and looks. A piece that still is not worn after a second try is left out for half an hour, so that the
  // next best one gets its turn. Returns those pieces.
  async wearAndCheck(toWear, label) {
    const missing = () => toWear.filter((e) => !this.isWearingCombatItem(e));
    await this.equipGearList(toWear, label);
    if (missing().length > 0) {
      await Execution.delayTicks(2);
      if (missing().length > 0)
        await this.equipGearList(missing(), label);
    }
    const left = missing();
    for (const e of left) {
      (this.unwearable ??= new Map()).set(e.id, Date.now() + UNWEARABLE_MS);
      this.log(`${label}: ${e.name} does not go on - using something else for half an hour`);
    }
    return left;
  },

  fightFoodMin(job) {
    return job.campKey ? CAMP_FOOD[job.campKey] ?? TIER_FOOD : job.tier?.food ? TIER_FOOD : 0;
  },

  // Why this job must not go into its fight now, "" when all is well. On arrival some food may be gone.
  fightKitGap(job, arrived = false) {
    const food = this.fightFoodMin(job);
    const have = this.foodInPack();
    if (have < (arrived ? Math.ceil(food / 2) : food))
      return `only ${have} of ${food} food`;
    return this.weaponGap(job, arrived);
  },

  // The same without food: what has to be in hand for a blow, a shot or a spell. Away from the bank any proper weapon will do.
  weaponGap(job, arrived = false) {
    if (job.style === "magic")
      return this.trainingKitHeld(job) ? "" : "no runes";
    if (job.style === "ranged") {
      const [bow, arrows] = job.wear ?? [];
      if (bow && !this.isWearingCombatItem(bow))
        return `${bow.name} is not worn`;
      if (!arrows || this.isWearingCombatItem(arrows))
        return this.trainingKitHeld(job) ? "" : "no arrows";
      return invCountById(arrows.id) > 0 ? `${arrows.name} is not worn` : "no arrows";
    }
    const best = this.bestGearFor("weapon", "melee");
    if (best && this.isWearingCombatItem(best))
      return "";
    if (job.tier?.zanaris && !isZanarisTile(localTile())) // the Dramen staff is in hand until he is inside
      return best && invCountById(best.id) > 0 ? "" : "no weapon in the pack for Zanaris";
    if (arrived && !(best && invCountById(best.id) > 0) && COMBAT_MELEE_SLOTS.weapon.some((e) => this.isWearingCombatItem(e)))
      return "";
    if (best)
      return `${best.name} is not worn`;
    return job.campKey || job.tier?.food ? "no weapon" : ""; // cows and the like go without one
  },

  gapItem(job) {
    return job.style === "ranged" ? job.wear.find((e) => !this.isWearingCombatItem(e)) : this.bestGearFor("weapon", "melee");
  },

  // Puts on what the gap is about, when it is in the pack. Returns the gap that is left.
  async closeWeaponGap(job, label) {
    const gap = this.weaponGap(job, true);
    if (!/ is not worn$/.test(gap))
      return gap;
    const entry = this.gapItem(job);
    if (invCountById(entry.id) < 1)
      return gap;
    await this.equipGearList([entry], label); // waits until it is in the slot
    return this.weaponGap(job, true);
  },

  // On arrival, once per trip. True when the bot has to go back to the bank.
  async turnsBackFromFight(job) {
    if (job.kitSeen)
      return false;
    let gap = this.fightKitGap(job, true);
    if (/ is not worn$/.test(gap)) {
      await this.closeWeaponGap(job, "before the fight");
      gap = this.fightKitGap(job, true);
    }
    if (!gap) {
      job.kitSeen = true;
      job.kitTurns = 0;
      return false;
    }
    job.kitTurns = (job.kitTurns ?? 0) + 1;
    this.leaveUnarmed(job, gap, job.kitTurns);
    return true;
  },

  // Before every new attack: arrows run out, and a weapon can be lost while the bot waits for an opponent. A few tries, then the
  // bank. Food does not count here.
  async readyToStrike(job) {
    const gap = await this.closeWeaponGap(job, "fight");
    if (!gap) {
      job.strikeFails = 0;
      job.strikeTurns = 0;
      return true;
    }
    job.strikeFails = (job.strikeFails ?? 0) + 1;
    if (/ is not worn$/.test(gap) && invCountById(this.gapItem(job).id) > 0 && job.strikeFails < 3) { // it is here, only not on yet
      await Execution.delayTicks(1);
      return false;
    }
    job.strikeFails = 0;
    job.strikeTurns = (job.strikeTurns ?? 0) + 1;
    this.leaveUnarmed(job, gap, job.strikeTurns);
    return false;
  },

  leaveUnarmed(job, gap, turns) {
    this.log(`not starting this fight: ${gap} - back to the bank`);
    job.phase = "bank";
    job.walkTries = 0;
    if (turns >= 3)
      this.restSkill(this.fightSkill(job), `${gap}, three times in a row`);
  }
};
