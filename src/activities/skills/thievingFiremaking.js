// src/activities/skills/thievingFiremaking.js: Thieving and Firemaking
import { Bank, Execution, Game, Inventory, Locs, Npcs, Reachability, Skills, Tile, Trade, Traversal } from "@rs2b0t/api";
import { bankCount, getTileCoords, interactAny, invCountById, invFull, invUsed, isWithinTile, localTile, planarDist, safeDepositAllExcept, safeWithdrawById, rethrowStop, walkNear } from "../../core/abiHelpers.js";
import { MAX_XP, lcName } from "../../data/items.js";
import { CAKE_STALL, COIN_TARGETS, FIREMAKING_LOGS, FIREMAKING_SPOTS, TEA_STALL, THIEVING_TRAINING_LADDER, isArdougneTarget } from "../../data/world.js";

export const thievingFiremakingMethods = {
  // ============================================================================
  // Thieving Training Engine (Men -> Baker's/Tea Stall -> Warriors -> Guards -> Knights 99)
  // ============================================================================
  hearThieving(text, now) {
    if (/you'?ve been stunned/i.test(text))
      this.thieving.stunnedUntil = Math.max(this.thieving.stunnedUntil, now + 5000); // 8 ticks
    if (/you fail to pick|what do you think you'?re doing/i.test(text))
      this.thieving.stunnedUntil = Math.max(this.thieving.stunnedUntil, now + 3200);
    if (/you pick the .* pocket/i.test(text))
      this.thieving.pickpockets++;
    if (/you steal a|you steal some/i.test(text))
      this.thieving.stallSteals++;
  },

  pickThievingTarget() {
    if (this.isSkillDisabled("thieving") || Skills.xp("thieving") >= MAX_XP)
      return null;
    const lvl = Skills.level("thieving");
    const here = localTile();
    const eligible = THIEVING_TRAINING_LADDER.filter((t) => {
      if (lvl < t.level || !this.canTravelTo(t.tile) || this.isPlaceAvoided?.(this.tilePlaceKey?.(t.tile)))
        return false;
      if (t.food && !isArdougneTarget(t) && this.foodCount() < 8)
        return false;
      return true;
    });
    if (!eligible.length)
      return null;
    const pool = this.filterSpotsByRoute(eligible);
    // Highest unlocked tier first; tie-break by nearest reachable spot
    const topLvl = Math.max(...pool.map((t) => t.level));
    const topTier = pool.filter((t) => t.level === topLvl);
    const keyOf = (t) => (t.kind === "cake_stall" || t.kind === "tea_stall") ? `stall:${t.kind}` : `thieving:${lcName(t.label)}`;
    this.sortSpots(topTier, here, keyOf);
    return topTier[0];
  },

  // Free food near by: Baker's stall in the west, the Tea stall in the east. `ticksPerHp` is what a hitpoint costs there.
  freeFoodStall() {
    if (Skills.level("thieving") < 5)
      return null;
    const here = localTile();
    if (this.canTravelTo(CAKE_STALL.stand) && (!here || planarDist(here, CAKE_STALL.stand) <= 240))
      return { kind: "cake", stand: CAKE_STALL.stand, ticksPerHp: 1.5, load: 110 };
    return this.canTravelTo(TEA_STALL.stand) && (!here || planarDist(here, TEA_STALL.stand) <= 240)
      ? { kind: "tea", stand: TEA_STALL.stand, ticksPerHp: 5.5, load: 60 }
      : null;
  },

  // The pickpocket target that earns `neededGp` soonest from `near`, or null. Counts the walk, the chance of success,
  // the stuns, and what it takes to win back the hitpoints: own food, a food stall, or 100 ticks each by resting.
  pickCoinTarget({ near = localTile(), neededGp = 1000, avoid = [], preferArdougne = false } = {}) {
    const level = Skills.level("thieving");
    const hp = Skills.level("hitpoints") * Skills.hpFraction();
    const stall = this.freeFoodStall();
    const ownFood = this.foodCount() >= 3;
    let best = null;
    let bestArd = null;
    for (const target of COIN_TARGETS) {
      if (level < target.level)
        continue;
      const chance = Math.min(1, (target.odds[0] + (target.odds[1] - target.odds[0]) * (level - 1) / 98 + 1) / 256);
      const tries = Math.max(1, neededGp) / (target.gp * chance);
      const spare = hp - this.thievingHpFloor(target.hurt);
      const heal = Math.max(0, tries * (1 - chance) * target.hurt - Math.max(0, spare));
      for (const spot of target.spots) {
        if (avoid.includes(spot.label) || !this.canTravelTo(spot.tile) || Date.now() < (this.thieving.badSpots.get(spot.label) ?? 0))
          continue;
        const stallCost = stall ? stall.ticksPerHp + 2 * planarDist(spot.tile, stall.stand) / stall.load : 100;
        const perHp = Math.min(ownFood ? 2 : 100, stallCost);
        const ticks = planarDist(near, spot.tile) + tries * (chance * 4 + (1 - chance) * 13) + heal * perHp;
        const cand = { npcs: target.npcs, tile: spot.tile, label: spot.label, gp: target.gp, level: target.level, hurt: target.hurt, ticks };
        if (!best || ticks < best.ticks)
          best = cand;
        if (preferArdougne && isArdougneTarget(spot) && (!bestArd || target.level > bestArd.level || (target.level === bestArd.level && ticks < bestArd.ticks)))
          bestArd = cand;
      }
    }
    return bestArd ?? best;
  },

  // Below this many hitpoints a failed try is no longer safe.
  thievingHpFloor(hurt) {
    return Math.max(hurt * 2 + 1, Math.ceil(Skills.level("hitpoints") * 0.25));
  },

  blockCoinSpot(label, why) {
    this.thieving.badSpots.set(label, Date.now() + 30 * 60000);
    this.log(`${label}: ${why} - trying another target for 30 min`);
  },

  // Keeps a pickpocket alive: eats, fetches food from the bank or a free stall, or rests on the spot. True when it did something.
  async recoverForThieving(job, hurt) {
    const max = Skills.level("hitpoints");
    const hp = max * Skills.hpFraction();
    const tea = Inventory.items().find((i) => i.id === TEA_STALL.teaId);
    const food = this.heldFood();
    if (hp <= max * 0.5 && (food || tea)) {
      this.status = `${food ? "eating" : "drinking"} ${(food ?? tea).name} while thieving`;
      await interactAny(food ?? tea, food ? ["Eat"] : ["Drink"]);
      await Execution.delayTicks(3);
      return true;
    }
    const stall = Date.now() < (job.stallShutUntil ?? 0) ? null : this.freeFoodStall();
    // The Baker's guards may give chase, so go there with some hitpoints left.
    const floor = Math.max(this.thievingHpFloor(hurt), stall?.kind === "cake" ? Math.ceil(max * 0.4) : 0);
    if (!stall || food || tea)
      job.stocking = false;
    if (hp > floor && !job.resting && !job.stocking) // hitpoints come back on the way to a stall; get the food all the same
      return false;
    // Prefer the free adjacent Baker's stall over leaving Ardougne to withdraw banked fish!
    const preferCakeStall = stall?.kind === "cake" && isWithinTile(CAKE_STALL.stand, 40);
    if (!preferCakeStall && !job.resting && this.foodCount() >= 3 && !job.bankFoodGone) {
      this.status = "fetching food for thieving";
      if (await this.goToOpenBank()) {
        await safeDepositAllExcept(["Coins"]);
        const { total } = await this.withdrawFood(14);
        job.bankFoodGone = total === 0; // what is there belongs to a quest
        await this.closeBankAndSync();
      }
      return true;
    }
    if (stall) {
      job.stocking = true;
      if (!isWithinTile(stall.stand, 8)) {
        this.status = `walking to the ${stall.kind === "cake" ? "Baker's" : "Tea"} stall for free food`;
        if (!await this.safeWalkNear(stall.stand, 1, "food stall"))
          job.stallShutUntil = Date.now() + 10 * 60000;
        return true;
      }
      const res = stall.kind === "cake" ? await this.stockFromStall(14) : await this.stockFromTeaStall(12);
      const got = this.heldFood() || invCountById(TEA_STALL.teaId) > 0;
      this.log(`free food from the ${stall.kind} stall: ${res}`);
      job.stallFails = got ? 0 : (job.stallFails ?? 0) + 1;
      if (!got)
        job.stallShutUntil = Date.now() + (job.stallFails >= 3 ? 10 * 60000 : 15000);
      job.resting = false;
      job.stocking = false;
      return true;
    }
    // Hitpoints come back at one a minute wherever we stand, so rest here for a handful of tries.
    job.resting = hp < Math.min(max * 0.9, floor + hurt * 5);
    if (!job.resting)
      return false;
    this.status = `resting: ${Math.floor(hp)}/${max} hitpoints and no food`;
    this.noteObservedProgress(`rest:${Math.floor(hp)}`); // standing still on purpose
    this.wd.at = Date.now();
    await Execution.delayTicks(10);
    return true;
  },

  async stockFromTeaStall(fillTo) {
    const deadline = Date.now() + 6 * 60000;
    let refusals = 0;
    const held = () => invCountById(TEA_STALL.teaId);
    while (Date.now() < deadline && held() < fillTo && !invFull()) {
      if (this.hasUrgentQmInterrupt() || Trade.active())
        return "interrupted";
      if (Game.inCombat())
        return "attacked";
      if (!isWithinTile(TEA_STALL.stand, 0)) {
        await walkNear(TEA_STALL.stand, 0, false);
        await Execution.delayTicks(1);
      }
      const stall = Locs.query().name("Tea stall").withinOf(TEA_STALL.tile, 4).nearest();
      if (!stall) {
        this.status = `waiting for the Tea stall (${held()}/${fillTo})`;
        await Execution.delayTicks(2);
        continue;
      }
      this.status = `taking tea (${held()}/${fillTo})`;
      const before = held();
      await interactAny(stall, ["Steal-from"]);
      if (await Execution.delayUntil(() => held() > before, 3000))
        refusals = 0;
      else if (++refusals >= 25)
        return "the seller keeps watching";
    }
    return `${held()} cups`;
  },

  // One try at the nearest target we can walk to. False when there is none.
  async pickpocketOnce(npcs, tile, opts = {}) {
    if (invFull()) {
      const cup = Inventory.items().find((i) => i.id === TEA_STALL.emptyCupId);
      if (cup) {
        await interactAny(cup, ["Drop"]);
        await Execution.delayTicks(1);
      } else if (await this.goToOpenBank()) {
        await safeDepositAllExcept(["Coins"]);
        await this.closeBankAndSync();
      }
      return true;
    }
    const npc = Npcs.query().name(...npcs).action("Pickpocket").withinOf(tile, 22)
      .where((x) => Reachability.canReach(x.tile(), { adjacentOk: true })).nearest();
    if (!npc) {
      const shut = Npcs.query().name(...npcs).action("Pickpocket").withinOf(tile, 22).nearest(); // behind a door or gate
      if (!shut)
        return false;
      const walked = await this.safeWalkNear(shut.tile(), 1, shut.name);
      if (!walked && opts.job)
        opts.job.walkFails = (opts.job.walkFails ?? 0) + 1;
      return walked;
    }
    const xp = Skills.xp("thieving");
    const hp = Skills.hpFraction();
    const stun = this.thieving.stunnedUntil;
    if (await npc.interact("Pickpocket"))
      await Execution.delayUntil(() => Skills.xp("thieving") > xp || Skills.hpFraction() < hp || this.thieving.stunnedUntil > stun, 4000);
    else
      await Execution.delayTicks(2);
    return true;
  },

  async runThievingJob() {
    const job = this.activeJob;
    if (!job || !job.target)
      return;
    const now = Date.now();
    const xp = Skills.xp("thieving");

    if (xp !== job.lastXp) {
      job.lastXp = xp;
      job.lastXpAt = now;
      job.noXpRounds = 0;
    } else if (now - job.lastXpAt > 180000) {
      job.lastXpAt = now;
      job.noXpRounds++;
      this.log(`thieving (${job.target.label}): no XP for 3 min (round ${job.noXpRounds})`);
      if (job.noXpRounds >= 3) {
        this.activeJob = null;
        this.focus = null;
        this.clearLockedTask();
        this.needsReaudit = true;
        return;
      }
    }

    const thievGoalHit = this.checkJobSkillGoal(job, "thieving");
    if (thievGoalHit) {
      this.completeSkillGoal(thievGoalHit, "thieving");
      this.activeJob = null;
      this.needsReaudit = true;
      return;
    }

    // Re-evaluate tier on level-up so Men -> Cake stall -> Warriors -> Guards -> Knights upgrades seamlessly!
    const bestNow = this.pickThievingTarget();
    if (Skills.xp("thieving") >= MAX_XP || job.fails >= 8 || !bestNow) {
      this.log(`thieving ended at lvl ${Skills.level("thieving")} (pickpockets=${this.thieving.pickpockets}, stalls=${this.thieving.stallSteals})`);
      if (job.fails >= 8)
        this.noteGivenUp?.(`${job.target.label} failed ${job.fails} times`);
      this.activeJob = null;
      this.focus = null;
      this.clearLockedTask();
      this.needsReaudit = true;
      return;
    }
    if (bestNow.label !== job.target.label && bestNow.level > job.target.level) {
      this.log(`thieving tier upgrade: ${job.target.label} -> ${bestNow.label} (lvl ${Skills.level("thieving")})`);
      job.target = bestNow;
      job.fails = 0;
    }
    const target = job.target;

    // 1. Wait out brief pickpocket stun cleanly
    if (now < this.thieving.stunnedUntil) {
      this.status = `thieving stunned (${Math.ceil((this.thieving.stunnedUntil - now) / 1000)}s)`;
      await Execution.delayTicks(2);
      return;
    }

    // 2. Eat, restock or rest (using actual tier damage instead of hardcoded 3)
    const hurt = target.hurt ?? (target.npc === "Hero" ? 4 : target.npc === "Knight of Ardougne" || target.npc === "Paladin" ? 3 : target.npc === "Warrior woman" || target.npc === "Guard" ? 2 : 1);
    if (target.kind !== "cake_stall" && await this.recoverForThieving(job, hurt))
      return;
    if (this.qmBreakWanted()) { // every hit counts as a fight, so no new try until he has had his turn
      this.status = "no new try: the Quartermaster has something for me";
      await Execution.delayTicks(2);
      return;
    }

    // 3. Mode A: Baker's stall (Lvl 5-24 on West side) — steals & banks cakes/bread for free combat food!
    if (target.kind === "cake_stall") {
      if (invFull()) {
        this.status = "banking Baker's stall food at Ardougne South bank";
        const prefBank = { name: "Ardougne South bank", tile: target.bankTile };
        if (await this.walkToNearestBank(prefBank) && await this.openBankReady()) {
          await safeDepositAllExcept(["Coins"]);
          await this.closeBankAndSync();
        }
        return;
      }
      const res = await this.stockFromStall(26);
      if (res === "full_junk") {
        const prefBank = { name: "Ardougne South bank", tile: target.bankTile };
        if (await this.walkToNearestBank(prefBank) && await this.openBankReady()) {
          await safeDepositAllExcept(["Coins"]);
          await this.closeBankAndSync();
        }
      } else if (res === "aborted" || res === "ran out of time") {
        job.fails++;
      } else if (res === "caught by a guard") {
        job.stallCatches = (job.stallCatches ?? 0) + 1;
        if (job.stallCatches >= 3)
          job.fails++;
      } else {
        job.fails = 0;
        job.stallCatches = 0;
      }
      return;
    }

    // 4. Mode B: Varrock Tea stall (Lvl 5-24 on East side)
    if (target.kind === "tea_stall") {
      if (invFull()) {
        const tea = Inventory.items().find((i) => /cup of tea/i.test(i.name ?? ""));
        if (tea) {
          this.status = "dropping Cup of tea";
          await interactAny(tea, ["Drop", "Drink"]);
          await Execution.delayTicks(1);
          return;
        }
        const prefBank = { name: "Varrock East bank", tile: target.bankTile };
        if (await this.walkToNearestBank(prefBank) && await this.openBankReady()) {
          await safeDepositAllExcept([]);
          await this.closeBankAndSync();
        }
        return;
      }
      if (!isWithinTile(target.stand, 2)) {
        this.status = `walking to ${target.label}`;
        if (!await this.safeWalkNear(target.stand, 1, target.label))
          job.fails++;
        return;
      }
      const stall = Locs.query().name(target.stallName).withinOf(target.tile, 4).nearest();
      if (!stall) {
        this.status = "waiting for Tea stall restock";
        await Execution.delayTicks(2);
        return;
      }
      this.status = `stealing from ${target.label}`;
      const xp0 = Skills.xp("thieving");
      let ok = false;
      for (const op of target.ops) {
        try {
          if (await stall.interact(op)) { ok = true; break; }
        } catch (err) { rethrowStop(err); this.recordError("thievingFiremaking:runThievingJob", err); }
      }
      if (ok) {
        await Execution.delayUntil(() => Skills.xp("thieving") > xp0, 2600);
        job.fails = 0;
      } else {
        job.fails++;
        await Execution.delayTicks(2);
      }
      return;
    }

    // 5. Mode C: Pickpocketing (Men -> Warriors -> Guards -> Knights -> Paladins -> Heroes)
    if (isArdougneTarget(target) && Skills.level("thieving") >= 5 && this.heldFood() === null && this.stallFoodCount() < 3 && Date.now() >= (job.stallShutUntil ?? 0)) {
      const res = await this.stockFromStall(14);
      this.log(`thieving Baker's stall stock-up: ${res} (${this.stallFoodCount()} food)`);
      if (res === "full_junk") {
        const prefBank = { name: "Ardougne South bank", tile: target.bankTile };
        if (await this.walkToNearestBank(prefBank) && await this.openBankReady()) {
          await safeDepositAllExcept(["Coins"]);
          await this.closeBankAndSync();
        }
        return;
      }
      if (res === "caught by a guard" || res === "ran out of time" || res === "aborted") {
        job.stallFails = (job.stallFails ?? 0) + 1;
        job.stallShutUntil = Date.now() + (job.stallFails >= 3 ? 5 * 60000 : 15000);
        if (job.stallFails >= 3)
          job.fails++;
      } else {
        job.stallFails = 0;
      }
      return;
    }
    if (target.food && !isArdougneTarget(target) && this.heldFood() === null) {
      this.status = `banking food for ${target.label}`;
      const prefBank = target.bankTile ? { name: `${target.label} bank`, tile: target.bankTile } : null;
      if (!await this.goToOpenBank(prefBank, job))
        return;
      await safeDepositAllExcept([]);
      const { total: taken } = await this.withdrawFood(14);
      await this.closeBankAndSync();
      if (taken > 0 || this.heldFood() !== null) {
        job.fails = 0;
        return;
      }
      this.log(`thieving: no cooked food in bank for ${target.label} - re-auditing`);
      this.activeJob = null;
      this.focus = null;
      this.needsReaudit = true;
      return;
    }

    if (!isWithinTile(target.tile, 10)) {
      this.status = `walking to ${target.label}`;
      if (!await this.safeWalkNear(target.tile, 3, target.label))
        job.fails++;
      return;
    }

    this.status = `pickpocketing ${target.label} (lvl ${Skills.level("thieving")})`;
    if (await this.pickpocketOnce([target.npc], target.tile, { job })) {
      job.fails = 0;
      return;
    }
    this.status = `waiting for ${target.npc}`;
    if (!isWithinTile(target.tile, 3))
      await this.safeWalkNear(target.tile, 2, target.label);
    await Execution.delayTicks(3);
  },

  // ============================================================================
  // Firemaking Training Engine (East-to-West Line Burning near Nearest Bank)
  // ============================================================================
  hearFiremaking(text, now) {
    if (/can'?t light a fire|cannot light a fire|already a fire/i.test(text))
      this.firemaking.fireBlockedAt = now;
  },

  resolveFiremakingSpot() {
    if (this.isSkillDisabled("firemaking"))
      return null;
    const here = localTile();
    const eligible = FIREMAKING_SPOTS.filter((sp) => this.canTravelTo(sp.bankTile) && Date.now() >= (this.firemaking.badSpots.get(sp.label) ?? 0));
    if (!eligible.length)
      return null;
    const routed = this.filterSpotsByRoute(eligible);
    routed.sort((a, b) => planarDist(here, a.bankTile) - planarDist(here, b.bankTile));
    return routed[0];
  },

  blockFiremakingSpot(spot, why) {
    this.firemaking.badSpots.set(spot.label, Date.now() + 30 * 60000);
    this.log(`firemaking: ${spot.label} ${why} - trying other lanes for 30 min`);
  },

  pickFiremakingJob() {
    const stockMap = this.usableStockMap();
    const fmLvl = Skills.level("firemaking");
    if (this.isSkillDisabled("firemaking") || Skills.xp("firemaking") >= MAX_XP)
      return null;
    if (!this.hasToolOrFreeSpawn(590))
      return null;
    const spot = this.resolveFiremakingSpot();
    if (!spot)
      return null;
    for (const lg of FIREMAKING_LOGS) {
      if (fmLvl >= lg.level && (stockMap.get(lg.id) ?? 0) >= 1)
        return { log: lg, spot };
    }
    return null;
  },

  hasFireOnTile(tile) {
    const c = getTileCoords(tile);
    if (!c)
      return false;
    try {
      const fires = Locs.query().name("Fire").withinOf(tile, 1).results();
      return fires.some((f) => {
        const ft = getTileCoords(f.tile());
        return ft && ft.x === c.x && ft.z === c.z && ft.level === c.level;
      });
    } catch {
      return false;
    }
  },

  async runFiremakingJob() {
    const job = this.activeJob;
    if (!job || !job.log || !job.spot)
      return;
    const { log, spot } = job;

    const fmGoalHit = this.checkJobSkillGoal(job, "firemaking");
    if (fmGoalHit) {
      this.completeSkillGoal(fmGoalHit, "firemaking");
      this.activeJob = null;
      this.needsReaudit = true;
      return;
    }
    if (job.fails >= 6 || !this.canTravelTo(spot.bankTile)) {
      if (job.fails >= 6)
        this.blockFiremakingSpot(spot, `failed ${job.fails} times`);
      this.activeJob = null;
      this.focus = null;
      this.clearLockedTask();
      this.needsReaudit = true;
      return;
    }

    const hasTinderbox = invCountById(590) > 0;
    const logsHeld = invCountById(log.id);

    // 1. Out of logs or missing Tinderbox -> restock at the bank we stand at, else at the one by the lanes
    if (!hasTinderbox || logsHeld < 1) {
      this.status = `banking for Firemaking (${log.name})`;
      const near = this.resolveNearestBank();
      const prefBank = near && isWithinTile(near.tile, 8) ? near : { name: `${spot.label} bank`, tile: spot.bankTile };
      if (!await this.walkToNearestBank(prefBank)) {
        job.fails++;
        return;
      }
      if (!await this.openBankReady()) {
        job.fails++;
        await Execution.delayTicks(4);
        return;
      }

      await safeDepositAllExcept(["Tinderbox"]);
      this.captureOpenBankSnapshot();

      // Re-pick highest unlocked log on every bank trip (supports automatic level-ups!)
      const freshPick = this.pickFiremakingJob();
      if (!freshPick) {
        this.log("firemaking finished - no more burnable logs or Tinderbox");
        await Bank.close();
        this.syncLiveStockFromCache();
        this.activeJob = null;
        this.focus = null;
        this.needsReaudit = true;
        return;
      }
      job.log = freshPick.log;
      job.spot = freshPick.spot;

      if (invCountById(590) < 1) {
        if (bankCount(590) < 1 || !await safeWithdrawById(590, 1)) {
          await this.closeBankAndSync();
          if (this.startSkillShopJob(590, 1, "firemaking", "missing Tinderbox for Firemaking"))
            return;
          if (this.isHubTradeEnabled())
            this.extraWanted.set(590, 1);
          this.activeJob = null;
          this.focus = null;
          this.clearLockedTask();
          this.needsReaudit = true;
          return;
        }
      }

      const availLogs = this.unreservedBankCount(job.log.id);
      const drawLogs = Math.min(availLogs, Math.max(0, 28 - invUsed()));
      if (drawLogs < 1 || !await safeWithdrawById(job.log.id, drawLogs)) {
        await this.closeBankAndSync();
        this.activeJob = null;
        this.focus = null;
        this.needsReaudit = true;
        return;
      }

      await this.closeBankAndSync();
      // Rotate to next peer-free clean lane for this inventory
      if (this.isMeshEnabled() && job.spot.lanes.length > 1) {
        const ranked = job.spot.lanes
          .map((_, i) => {
            const k = `fm:${lcName(job.spot.label)}:${i}`;
            return { i, peers: this.meshPeerCountAtSpot(k), same: i === job.laneIdx ? 1 : 0, tb: this.meshSpotTieBreak(k) };
          })
          .sort((a, b) => a.peers - b.peers || a.same - b.same || a.tb - b.tb || a.i - b.i);
        job.laneIdx = ranked[0].i;
      } else {
        job.laneIdx = (this.firemaking.laneIdx++) % job.spot.lanes.length;
      }
      this.meshClaimSpot(`fm:${lcName(job.spot.label)}:${job.laneIdx}`);
      return;
    }

    if (Bank.isOpen()) {
      await Bank.close();
      return;
    }

    // 2. Position on a clear tile inside our active east-to-west lane
    const lane = job.spot.lanes[job.laneIdx % job.spot.lanes.length];
    const here = getTileCoords(localTile());
    const onLane = !!(here && here.level === 0 && here.z === lane.z && here.x >= lane.minX && here.x <= lane.startX);
    const blockedNow = !onLane || this.hasFireOnTile(here) || (Date.now() - this.firemaking.fireBlockedAt < 2500);

    if (blockedNow) {
      let targetTile = null;
      for (let attempt = 0; attempt < job.spot.lanes.length; attempt++) {
        const idx = (job.laneIdx + attempt) % job.spot.lanes.length;
        const cand = job.spot.lanes[idx];
        // Scan east-to-west from startX down to minX for the first open tile with no fire
        for (let x = cand.startX; x >= cand.minX; x -= 1) {
          const t = new Tile(x, cand.z, 0);
          if (!this.hasFireOnTile(t) && !this.firemaking.badTiles.has(`${t.x},${t.z}`)) {
            job.laneIdx = idx;
            targetTile = t;
            break;
          }
        }
        if (targetTile)
          break;
      }
      if (!targetTile) {
        job.laneIdx = (job.laneIdx + 1) % job.spot.lanes.length;
        targetTile = new Tile(job.spot.lanes[job.laneIdx].startX, job.spot.lanes[job.laneIdx].z, 0);
      }
      this.meshClaimSpot(`fm:${lcName(job.spot.label)}:${job.laneIdx}`);
      this.status = `positioning on Firemaking lane (${targetTile.x}, ${targetTile.z})`;
      this.firemaking.fireBlockedAt = 0;
      if (!isWithinTile(targetTile, 15) && !await this.safeWalkNear(targetTile, 4, job.spot.label)) {
        job.fails++;
        return;
      }
      await Traversal.walkTo(targetTile, { radius: 0, timeoutMs: 12000 });
      await Execution.delayTicks(1);
      const landed = getTileCoords(localTile());
      if (!landed || landed.x !== targetTile.x || landed.z !== targetTile.z || landed.level !== 0) {
        this.firemaking.badTiles.add(`${targetTile.x},${targetTile.z}`); // blocked or taken
        job.laneIdx = (job.laneIdx + 1) % job.spot.lanes.length;
        job.fails++;
      }
      return;
    }

    // 3. Use Tinderbox on log and wait for ignition + automatic west step!
    const tinderbox = Inventory.items().find((i) => i && i.id === 590);
    const logItem = Inventory.items().find((i) => i && i.id === job.log.id);
    if (!tinderbox || !logItem) {
      job.trips++;
      return;
    }

    const beforeLogs = invCountById(job.log.id);
    const xp0 = Skills.xp("firemaking");
    const blockedBefore = this.firemaking.fireBlockedAt;
    this.status = `burning ${job.log.name} (${beforeLogs} left)`;

    await tinderbox.useOn(logItem);
    await Execution.delayUntil(
      () => invCountById(job.log.id) < beforeLogs || Skills.xp("firemaking") > xp0 || this.firemaking.fireBlockedAt > blockedBefore,
      8500
    );

    if (this.firemaking.fireBlockedAt > blockedBefore) {
      job.laneIdx = (job.laneIdx + 1) % job.spot.lanes.length;
      return;
    }

    if (invCountById(job.log.id) < beforeLogs || Skills.xp("firemaking") > xp0) {
      job.fails = 0;
      this.firemaking.burned++;
      // Brief pause for player auto-step west to finish cleanly
      await Execution.delayUntil(() => {
        const cur = getTileCoords(localTile());
        return !cur || !here || cur.x !== here.x || cur.z !== here.z;
      }, 1800);
      if (invCountById(job.log.id) < 1)
        job.trips++;
    } else {
      job.fails++;
      await Execution.delayTicks(2);
    }
  }
};
