// src/activities/skills/runecraft.js: Law, Nature, Zanaris Cosmic & Elemental Runecrafting
import { Bank, ChatDialog, Equipment, Execution, Game, GroundItems, Inventory, Locs, Npcs, Skills, Tile } from "@rs2b0t/api";
import { bankCoins, bankCount, chebyshevDist, driveChatDialog, interactAny, interactReachable, invCoins, invCountById, invFree, invFull, invUsed, isEntranaTile, isKaramjaTile, isWithinTile, isZanarisTile, localTile, pickFightTarget, planarDist, safeDepositAllExcept, safeWithdrawById, walkNear, safeWithdrawByName, rethrowStop } from "../../core/abiHelpers.js";
import { itemName, lcName, pickBestLoot } from "../../data/items.js";
import { isQuestComplete } from "../../data/quests.js";
import { BANKS_2004, ALL_TELE_JEWELRY_IDS, TELEPORT_JEWELRY } from "../../data/world.js";

export const runecraftMethods = {
  // ---- Runecrafting: Talisman Hunt Runner (Nature / Fire / Air / Body / Earth / Water / Mind) ---
  async runTalismanHuntJob() {
    const job = this.activeJob;
    if (!job || !job.spot)
      return;
    const { talismanId, spot } = job;
    const talName = itemName(talismanId);
    const maxHuntMs = 25 * 60000;

    if (job.tries >= 6 || Date.now() - job.startedAt > maxHuntMs) {
      this.log(`talisman hunt: resetting ${talName} hunt (${job.tries >= 6 ? "repeated errors" : "25 min cap reached"})`);
      this.activeJob = null;
      this.focus = null;
      this.needsReaudit = true;
      return;
    }

    // Success! Talisman obtained in inventory -> bank it and transition directly into Runecrafting!
    if (invCountById(talismanId) > 0) {
      this.status = `banking ${talName}`;
      if (await this.walkToNearestBank() && await this.openBankReady()) {
        await safeDepositAllExcept([]);
        await this.closeBankAndSync();
        this.log(`talisman hunt COMPLETE: banked ${talName}! Ready to start Runecrafting.`);
        this.activeJob = null;
        this.focus = { skill: "runecraft", mode: "runecraft" };
        this.needsReaudit = true;
      }
      return;
    }

    if (job.phase === "bank") {
      this.status = `gearing up for ${talName} (${spot.label})`;
      const prefBank = spot.bankTile ? { name: `${spot.label} bank`, tile: spot.bankTile } : null;
      if (!await this.walkToNearestBank(prefBank))
        return;
      if (!await this.openBankReady()) {
        job.tries++;
        return;
      }
      await safeDepositAllExcept([]);
      const { toWear, shopUpgrade } = await this.prepareCombatGearAtBank({ style: "melee", allowShop: true });
      if (shopUpgrade) {
        await Bank.close();
        this.syncLiveStockFromCache();
        if (this.startSkillShopJob(shopUpgrade.id, 1, "combat", `talisman hunt ${shopUpgrade.slot} upgrade (${shopUpgrade.name})`))
          return;
      }
      // Take teleport jewelry if it speeds up travel to the hunting ground!
      const teleNeed = this.bestJewelryTeleportFor(spot.tile, false);
      if (teleNeed)
        await this.withdrawLowestChargeJewelry(teleNeed.familyKey, false);

      if (spot.food)
        await this.withdrawFood(Math.min(18, Math.max(0, invFree() - 1)));
      await this.closeBankAndSync();
      const left = await this.wearAndCheck(toWear, "talisman hunt");
      if (left.length > 0 && (job.gearTries = (job.gearTries ?? 0) + 1) <= 3)
        return; // back to the bank for the next best
      const gap = this.fightKitGap({ tier: { food: !!spot.food } });
      if (gap) {
        this.restSkill("combat", `${gap} for ${spot.label}`);
        return;
      }
      job.phase = "walk";
      job.walkTries = 0;
      return;
    }

    if (job.phase === "walk") {
      this.status = `walking to ${spot.label} for ${talName}`;
      if (!isWithinTile(spot.tile, spot.radius)) {
        if (++job.walkTries > 15 || !await this.safeWalkNear(spot.tile, 3, spot.label)) {
          this.activeJob = null;
          this.focus = null;
          this.needsReaudit = true;
        }
        return;
      }
      job.phase = "fight";
      job.idle = 0;
      return;
    }

    // Fight & loot target talisman (plus any other dropped talismans)
    if (!isWithinTile(spot.tile, spot.radius + 12)) {
      job.phase = "walk";
      return;
    }
    const hp = Skills.hpFraction();
    if (hp < this.settings.num("eatBelowPercent", 60) / 100) {
      const food = this.heldFood();
      if (food) {
        this.status = `eating ${food.name}`;
        await food.interact("Eat");
        await Execution.delayTicks(3);
        return;
      }
      if (spot.food && hp < 0.45) {
        job.phase = "bank";
        return;
      }
    }

    if (Date.now() - (job.styleAt ?? 0) > 20000) {
      job.styleAt = Date.now();
      try { Game.setCombatStyle(this.resolveEffectiveMeleeStyle()); } catch (err) { this.recordError("runecraft:runTalismanHuntJob", err); }
    }

    // Always prioritize the target talisman first, then rares/other talismans/herbs when pack has room.
    const freeSlots = invFree();
    const picked = pickBestLoot(
      GroundItems.query().withinOf(spot.tile, spot.radius + 4).results(),
      {
        targetTalismanId: talismanId,
        allowSet: new Set(),
        skipOtherTalismans: freeSlots < 2,
        skipHerbs: freeSlots < 2,
        skipGems: true,
        isClue: (id, name) => !!this.isClueLikeItem?.(id, name),
        origin: localTile(),
        skip: (g) => !!this.isLootCoolingDown?.(g)
      }
    );
    const talLoot = picked?.item ?? null;
    if (talLoot) {
      if (invFull()) {
        const food = (typeof this.worstHeldFood === "function" ? this.worstHeldFood() : null) ?? this.heldFood();
        if (food) {
          await food.interact("Eat");
          await Execution.delayTicks(2);
        }
      }
      if (!invFull()) {
        const before = typeof talLoot.id === "number" ? invCountById(talLoot.id) : 0;
        this.status = `looting ${talLoot.name}`;
        const ok = await talLoot.interact("Take");
        await Execution.delayTicks(3);
        const after = typeof talLoot.id === "number" ? invCountById(talLoot.id) : 0;
        if (ok && (typeof talLoot.id !== "number" || after > before))
          this.clearLootCooldown?.(talLoot);
        else
          this.noteLootUnreachable?.(talLoot);
        return;
      }
    }

    if (Game.inCombat()) {
      await this.tryArmCombatSpecial(`talisman hunt (${spot.npc})`);
      this.status = `hunting ${talName} (${spot.npc})`;
      job.idle = 0;
      await Execution.delayTicks(2);
      return;
    }

    const alive = (npc) => npc.valid() && !(npc.health === 0 && npc.snap?.totalHealth > 0);
    const target = pickFightTarget(() => Npcs.query().name(spot.npc).withinOf(spot.tile, spot.radius), alive);
    if (!target) {
      this.status = `waiting for ${spot.npc} (${talName})`;
      if (++job.idle > 25) {
        job.phase = "walk";
        job.idle = 0;
      }
      await Execution.delayTicks(3);
      return;
    }
    this.status = `attacking ${spot.npc} for ${talName}`;
    job.idle = 0;
    if (await interactReachable(target, ["Attack"], { bot: this, walkTimeoutMs: 8000 }))
      await Execution.delayUntil(() => Game.inCombat() || !target.valid(), 4000);
    else
      await Execution.delayTicks(2);
  },

  // ---- Runecrafting: Rune Essence Mine Runner (Aubury / Wizard Cromperty) -----------------------
  async runEssenceMineJob() {
    const job = this.activeJob;
    if (!job || !job.teleporter)
      return;
    const maxTrips = 10;
    const { teleporter } = job;
    if (job.untilStock && (this.bankStock.get(1436) ?? 0) >= job.untilStock) {
      this.activeJob = null; // the quest has what it needs
      this.needsReaudit = true;
      return;
    }

    const here = localTile();
    const inMine = !!(here && here.z >= 4750 && here.x >= 2860 && here.x <= 2960);

    if (job.trips >= maxTrips || job.fails >= 4 || (!this.canTravelTo(teleporter.tile) && !(job.forcedTask && inMine))) {
      if (job.fails >= 4) {
        this.log(`essence mining: ${teleporter.label} failed ${job.fails} times - resetting job`);
        this.noteGivenUp?.(`failed ${job.fails} times`);
      }
      this.activeJob = null;
      if (!job.forcedTask) // that one mines on after the next look at the plan
        this.focus = { skill: "runecraft", mode: "runecraft" };
      this.needsReaudit = true;
      return;
    }

    // 1. Inside Rune Essence mine -> mine until full, then exit via Portal!
    if (inMine) {
      if (invFull()) {
        this.status = "exiting Rune Essence mine";
        const portal = Locs.query().name("Portal").within(25).nearest()
          ?? Npcs.query().name("Portal").within(25).nearest();
        if (portal) {
          await interactAny(portal, ["Use", "Exit", "Enter"]);
          await Execution.delayUntil(() => (localTile()?.z ?? 5000) < 4000, 6000);
        } else {
          await walkNear(new Tile(2911, 4832, 0), 3);
        }
        return;
      }
      this.status = `mining Rune essence (${invCountById(1436)} held)`;
      const rock = Locs.query().where((l) => l.id === 2491 || lcName(l.name) === "rune essence").within(25).nearest();
      if (!rock) {
        await walkNear(new Tile(2911, 4832, 0), 4);
        await Execution.delayTicks(3);
        return;
      }
      const before = invCountById(1436);
      await rock.interact("Mine");
      await Execution.delayUntil(() => invCountById(1436) > before || invFull(), 6000);
      return;
    }

    // 2. Ensure & auto-upgrade pickaxe (bank -> shop/hub -> earn GP if short)
    const pick = await this.ensureTool("pickaxe");
    if (!pick) {
      if (this.mode === "earn_gold" || this.needsReaudit || this.toolTransitActive)
        return;
      if (job.forcedTask)
        return this.missForcedGear(job, "a pickaxe you can use");
      job.fails++;
      await Execution.delayTicks(4);
      return;
    }

    // 3. Bank full essence inventory
    if (invFull() || invCountById(1436) >= 20) {
      this.status = `banking Rune essence (${job.trips + 1}/${maxTrips})`;
      const prefBank = teleporter.bankTile ? { name: `${teleporter.label} bank`, tile: teleporter.bankTile } : null;
      if (await this.walkToNearestBank(prefBank) && await this.openBankReady()) {
        await safeDepositAllExcept([pick]);
        await this.closeBankAndSync();
        job.trips++;
        job.fails = 0;
      }
      return;
    }

    // 4. Walk to teleporter NPC & enter Essence mine
    if (!isWithinTile(teleporter.tile, 6)) {
      this.status = `walking to ${teleporter.label}`;
      if (!await this.safeWalkNear(teleporter.tile, 2, teleporter.label)) {
        job.fails++;
      }
      return;
    }

    const npc = Npcs.query().name(teleporter.npc).withinOf(teleporter.tile, 10).nearest();
    if (!npc) {
      job.fails++;
      await Execution.delayTicks(3);
      return;
    }
    this.status = `teleporting to Rune Essence mine (${teleporter.npc})`;
    const ok = await interactReachable(npc, ["Teleport"], { bot: this, walkTimeoutMs: 6000 });
    if (!ok) {
      await interactReachable(npc, ["Talk-to"], { bot: this, walkTimeoutMs: 6000 });
      await Execution.delayUntil(() => ChatDialog.isOpen(), 3500);
      await driveChatDialog(/teleport|essence|mine/i, { maxSteps: 5, stopWhen: () => (localTile()?.z ?? 0) >= 4000, breakOnMatch: true, breakOnNoMatch: true });
    }
    await Execution.delayUntil(() => (localTile()?.z ?? 0) >= 4750, 6000);
    if ((localTile()?.z ?? 0) < 4750)
      job.fails++;
    else
      job.fails = 0;
  },

  // ---- Runecrafting: Altar Runner (Law & Nature Priority + Teleport Jewelry Optimization) -------
  async stripCombatGearForEntrana() {
    if (!Bank.isOpen())
      return false;
    const eq = Equipment.items();
    const unsafe = eq.filter((i) => i && !ALL_TELE_JEWELRY_IDS.has(i.id));
    if (!unsafe.length)
      return true;
    await Bank.close();
    for (const item of unsafe) {
      try {
        await Equipment.unequip(item.name);
      } catch (err) { rethrowStop(err); this.recordError("runecraft:stripCombatGearForEntrana", err); }
      await Execution.delayTicks(1);
    }
    const stillUnsafe = Equipment.items().filter((i) => i && !ALL_TELE_JEWELRY_IDS.has(i.id));
    if (stillUnsafe.length > 0)
      return false;
    if (await this.openBankReady()) {
      await safeDepositAllExcept([]);
      return true;
    }
    return false;
  },

  async runRunecraftJob() {
    const job = this.activeJob;
    if (!job || !job.altar)
      return;
    const altar = job.altar;

    if (job.fails >= 4) {
      this.log(`runecraft: ${altar.label} failed ${job.fails} times - resetting job`);
      this.noteGivenUp?.(`failed ${job.fails} times`);
      this.activeJob = null;
      this.focus = null;
      this.clearLockedTask();
      this.needsReaudit = true;
      return;
    }

    const here = localTile();
    const inAltar = !!(here && chebyshevDist(here, altar.altarTile) <= 35);
    const onEntrana = isEntranaTile(here);
    const inZanaris = isZanarisTile(here);
    // Direct quest-gate guards (protects restored/stale runecraft jobs from bypassing quest prereqs).
    if (!inAltar && !onEntrana && ((typeof this.hasRuneMysteries === "function" && !this.hasRuneMysteries()) || (altar.zanaris && typeof this.hasLostCity === "function" && !this.hasLostCity()))) {
      this.log(`runecraft: missing quest prerequisite for ${altar.label} — resetting job`);
      this.activeJob = null;
      this.focus = null;
      this.clearLockedTask?.();
      this.needsReaudit = true;
      return;
    }
    const rcGoalHit = !inAltar && !onEntrana ? this.checkJobSkillGoal(job, "runecraft") : null;
    if (rcGoalHit) {
      this.completeSkillGoal(rcGoalHit, "runecraft");
      this.activeJob = null;
      this.needsReaudit = true;
      return;
    }
    const hasTal = invCountById(altar.talismanId) > 0;
    const hasEss = invCountById(1436) > 0;

    // 1. Inside the Runecrafting Altar -> craft runes, then teleport directly back to bank (or exit via Portal)!
    if (inAltar) {
      if (hasEss) {
        this.status = `crafting ${itemName(altar.runeId)} at ${altar.label}`;
        const altarLoc = Locs.query().where((l) => l.id === altar.altarId || lcName(l.name) === "altar").within(25).nearest();
        if (!altarLoc) {
          const farFromCenter = chebyshevDist(here, altar.altarTile) > 10;
          await walkNear(altar.altarTile, 3);
          if (!farFromCenter)
            job.fails++;
          return;
        }
        const beforeEss = invCountById(1436);
        const xp0 = Skills.xp("runecraft");
        await interactReachable(altarLoc, ["Craft-rune"], { bot: this, walkTimeoutMs: 6000 });
        await Execution.delayUntil(() => invCountById(1436) < beforeEss || Skills.xp("runecraft") > xp0, 5000);
        if (invCountById(1436) < beforeEss || Skills.xp("runecraft") > xp0) {
          job.fails = 0;
          job.trips++;
          if (altar.key === "law" || altar.key === "nature") {
            this.rcRunCounts[altar.key] = (this.rcRunCounts[altar.key] ?? 0) + 1;
            this.saveState(true);
          }
          this.log(`runecraft: crafted ${itemName(altar.runeId)} (trip ${job.trips}, Law:${this.rcRunCounts.law} Nat:${this.rcRunCounts.nature})`);
        } else {
          job.fails++;
        }
        return;
      }

      // Done crafting inside altar! Fast teleport directly to bank via held/equipped jewelry if available.
      if (this.settings.bool("useTeleports", true)) {
        for (const tb of altar.teleBack ?? []) {
          if (this.findHeldTeleportItem(tb.family)) {
            this.status = `teleporting back to bank (${TELEPORT_JEWELRY[tb.family].dests[tb.dest].label})`;
            if (await this.rubTeleportJewelry(tb.family, tb.dest))
              return;
          }
        }
      }
      // Fallback: exit altar via Portal (Cosmic altar portals sit 20 tiles out on N/S/E/W arms; Chaos sits in a maze)
      this.status = `exiting ${altar.label} portal`;
      const portal = Locs.query().name("Portal").within(altar.key === "chaos" ? 32 : 28).nearest();
      if (portal) {
        await interactReachable(portal, ["Use", "Enter"], { bot: this, walkTimeoutMs: 6000 });
        await Execution.delayUntil(() => chebyshevDist(localTile(), altar.altarTile) > 40, 5000);
      } else if (altar.key === "cosmic") {
        await walkNear(new Tile(2162, 4833, 0), 3);
      } else {
        await walkNear(altar.altarTile, 4);
      }
      return;
    }

    // 2. Out of essence or missing talisman -> return to bank and restock!
    if (!hasEss || !hasTal) {
      // If standing on Entrana with no essence, either teleport off or ride the Monk boat back to Port Sarim
      if (onEntrana) {
        if (this.settings.bool("useTeleports", true)) {
          for (const tb of altar.teleBack ?? []) {
            if (this.findHeldTeleportItem(tb.family) && await this.rubTeleportJewelry(tb.family, tb.dest))
              return;
          }
        }
        this.status = "taking Monk boat off Entrana";
        if (typeof this.leaveEntranaIfNeeded === "function") {
          if (!await this.leaveEntranaIfNeeded(altar.bankTile))
            job.fails++;
          return;
        }
        if (!isWithinTile(altar.entranaDock, 8)) {
          await walkNear(altar.entranaDock, 3);
          return;
        }
        const monk = Npcs.query().name("Monk of Entrana").within(12).nearest();
        if (monk) {
          await interactReachable(monk, ["Take-boat", "Talk-to"], { bot: this, walkTimeoutMs: 6000 });
          await Execution.delayUntil(() => !isEntranaTile(localTile()) || ChatDialog.isOpen(), 5000);
          if (ChatDialog.isOpen())
            await driveChatDialog(/yes|port sarim|leave/i, { maxSteps: 5, stopWhen: () => !isEntranaTile(localTile()) });
          await this.disembarkShipIfNeeded?.();
        }
        return;
      }

      // If stranded on Karamja without Shilo bank and without held teleport jewelry, sail back from Brimhaven first!
      const hasShilo = isQuestComplete(this.questMap.get("shilo village"));
      if (isKaramjaTile(here) && !hasShilo && !this.findHeldTeleportItem("dueling") && !this.findHeldTeleportItem("glory") && !this.findHeldTeleportItem("games")) {
        if (await this.sailBackFromBrimhaven())
          return;
        job.fails++;
        return;
      }

      // Choose the best bank for this altar:
      // - Cosmic (Zanaris): Zanaris bank once inside Zanaris; Draynor/nearest mainland bank before entering!
      // - Nature: Shilo Village bank if unlocked & on Karamja; Castle Wars if using Ring of dueling
      let prefBank = { name: altar.bankName, tile: altar.bankTile };
      if (altar.zanaris) {
        prefBank = inZanaris
          ? { name: altar.bankName, tile: altar.bankTile }
          : { name: altar.prepBankName, tile: altar.prepBankTile };
      } else if (altar.karamja && hasShilo && isKaramjaTile(here)) {
        prefBank = { name: "Shilo Village bank", tile: altar.shiloBankTile };
      } else if (this.settings.bool("useTeleports", true) && this.findHeldTeleportItem("dueling") && (altar.key === "fire" || altar.key === "nature" || altar.key === "law")) {
        prefBank = { name: "Castle Wars bank", tile: BANKS_2004.castleWars.tile };
      }

      this.status = `banking for ${altar.label}`;
      if (!await this.goToOpenBank(prefBank))
        return;

      await safeDepositAllExcept([]);
      this.captureOpenBankSnapshot();

      // Re-pick altar on each bank trip (supports Law/Nature alternation & level-ups to 44/54!)
      const freshPlan = this.pickRunecraftPlan();
      if (!freshPlan || freshPlan.kind !== "runecraft") {
        await Bank.close();
        this.syncLiveStockFromCache();
        this.activeJob = null;
        this.focus = null;
        this.needsReaudit = true;
        return;
      }
      job.altar = freshPlan.altar;
      const curAltar = job.altar;

      // For Entrana (Law altar), strip all weapons & armor before departing!
      if (curAltar.entrana) {
        await this.stripCombatGearForEntrana();
        if (!Bank.isOpen())
          return;
      }

      // Withdraw talisman
      if (invCountById(curAltar.talismanId) < 1) {
        if (bankCount(curAltar.talismanId) < 1 || !await safeWithdrawById(curAltar.talismanId, 1)) {
          await this.closeBankAndSync();
          this.activeJob = null;
          this.focus = null;
          this.needsReaudit = true;
          return;
        }
      }

      // Withdraw optimal teleport jewelry & Dramen staff (equip after bank closes to maximize essence per trip!)
      const equipAfterClose = [];
      if (curAltar.zanaris && !isZanarisTile(localTile())) {
        const staffId = curAltar.dramenStaffId ?? 772;
        if (!Equipment.contains("Dramen staff")) {
          if (invCountById(staffId) > 0 || (bankCount(staffId) > 0 && await safeWithdrawById(staffId, 1))) {
            equipAfterClose.push("Dramen staff");
          } else {
            this.log("runecraft: missing Dramen staff (772) for Zanaris Cosmic altar — re-auditing");
            await this.closeBankAndSync();
            this.activeJob = null;
            this.focus = null;
            this.needsReaudit = true;
            return;
          }
        }
      }
      if (this.settings.bool("useTeleports", true) && !(curAltar.zanaris && isZanarisTile(localTile()))) {
        if (curAltar.teleOut && !this.findHeldTeleportItem(curAltar.teleOut.family)) {
          const nm = await this.withdrawLowestChargeJewelry(curAltar.teleOut.family, true);
          if (typeof nm === "string")
            equipAfterClose.push(nm);
        }
        for (const tb of curAltar.teleBack ?? []) {
          if (this.findHeldTeleportItem(tb.family))
            break;
          if (this.hasJewelryFamily(tb.family)) {
            const nm = await this.withdrawLowestChargeJewelry(tb.family, true);
            if (typeof nm === "string")
              equipAfterClose.push(nm);
            break;
          }
        }
      }

      // On Karamja altars (Nature), if our only Glory is on its last charge (1706) and we have no Dueling ring, carry 60gp boat fare as a safety net!
      if (curAltar.karamja && !isQuestComplete(this.questMap.get("shilo village")) && !this.findHeldTeleportItem("dueling")) {
        const heldGlory = this.findHeldTeleportItem("glory");
        if (!heldGlory || heldGlory.id === 1706) {
          if (invCoins() < 60 && bankCoins() >= 60)
            await safeWithdrawByName("Coins", 60);
          else if (!heldGlory && invCoins() < 60) {
            this.log(`runecraft: insufficient fare (${invCoins()}gp) for Karamja ${curAltar.label} — re-auditing`);
            await this.closeBankAndSync();
            this.activeJob = null;
            this.focus = null;
            this.needsReaudit = true;
            return;
          }
        }
      }

      const availEss = this.unreservedBankCount(1436);
      const freeSlots = Math.max(0, 28 - invUsed());
      let drawEss = Math.min(availEss, freeSlots);
      if (curAltar.key === "law")
        drawEss = Math.min(drawEss, this.lawRunesLeftToCap());
      if (curAltar.key === "cosmic" && Skills.level("runecraft") >= 44) {
        const needCosEss = this.cosmicEssenceNeededToFloor();
        if (needCosEss > 0)
          drawEss = Math.min(drawEss, needCosEss);
      }
      if (drawEss < 1 || !await safeWithdrawById(1436, drawEss)) {
        this.log(`runecraft: out of Rune essence (${availEss} unreserved) - re-auditing for essence mining`);
        await this.closeBankAndSync();
        this.activeJob = null;
        this.focus = null;
        this.needsReaudit = true;
        return;
      }

      await this.closeBankAndSync();
      for (const eqName of equipAfterClose) {
        if (await Equipment.equip(eqName))
          this.log(`runecraft: equipped ${eqName} for teleport optimization`);
      }
      return;
    }

    // 3. Travel to the Mysterious ruins (Zanaris shed for Cosmic; Entrana boat for Law; Glory -> Karamja for Nature; Dueling -> Fire)
    if (altar.zanaris && !inZanaris) {
      if (Equipment.contains("Dramen staff") && this.settings.bool("useTeleports", true) && altar.teleOut && this.findHeldTeleportItem(altar.teleOut.family) && planarDist(here, altar.shedTile) > 55)
        await this.rubTeleportJewelry(altar.teleOut.family, altar.teleOut.dest);
      const step = await this.enterZanaris();
      if (step === "no staff") {
        this.log("runecraft: the Dramen staff is gone - no cosmic runes for now");
        this.activeJob = null;
        this.focus = null;
        this.clearLockedTask();
        this.forceBankAudit = true;
        this.needsReaudit = true;
      } else if (step === "failed")
        job.fails++;
      else if (step === "inside")
        job.fails = 0;
      return;
    }

    if (altar.entrana && !onEntrana) {
      if (!isWithinTile(altar.monkTile, 8)) {
        this.status = "traveling to Port Sarim (Entrana boat)";
        if (this.settings.bool("useTeleports", true) && altar.teleOut && this.findHeldTeleportItem(altar.teleOut.family) && planarDist(here, altar.monkTile) > 55) {
          await this.rubTeleportJewelry(altar.teleOut.family, altar.teleOut.dest);
        }
        await this.safeWalkNear(altar.monkTile, 3, "Port Sarim Monk of Entrana");
        return;
      }
      this.status = "boarding Monk of Entrana boat";
      const monk = Npcs.query().name("Monk of Entrana").within(12).nearest();
      if (!monk) {
        job.fails++;
        await Execution.delayTicks(3);
        return;
      }
      await interactAny(monk, ["Take-boat", "Talk-to"]);
      await Execution.delayUntil(() => isEntranaTile(localTile()) || ChatDialog.isOpen(), 5000);
      if (ChatDialog.isOpen())
        await driveChatDialog(/yes|entrana|okay/i, { maxSteps: 6, stopWhen: () => isEntranaTile(localTile()) });
      await this.disembarkShipIfNeeded?.();
      if (!isEntranaTile(localTile()))
        job.fails++;
      return;
    }

    if (!isWithinTile(altar.ruinsTile, 7)) {
      this.status = `traveling to ${altar.label} ruins`;
      if (this.settings.bool("useTeleports", true) && altar.teleOut && this.findHeldTeleportItem(altar.teleOut.family)) {
        const dNow = planarDist(localTile(), altar.ruinsTile);
        const teleDest = TELEPORT_JEWELRY[altar.teleOut.family]?.dests?.[altar.teleOut.dest];
        const dTele = teleDest ? chebyshevDist(teleDest.tile, altar.ruinsTile) : Infinity;
        if ((altar.karamja && !isKaramjaTile(localTile())) || (dNow > 55 && dTele + 35 < dNow)) {
          await this.rubTeleportJewelry(altar.teleOut.family, altar.teleOut.dest);
        }
      }
      if (!await this.safeWalkNear(altar.ruinsTile, 3, `${altar.label} ruins`)) {
        job.fails++;
      }
      return;
    }

    // 4. Use talisman on Mysterious ruins to enter the altar!
    this.status = `entering ${altar.label}`;
    const ruins = Locs.query().where((l) => l.id === altar.ruinsId || lcName(l.name) === "mysterious ruins").withinOf(altar.ruinsTile, 8).nearest();
    const talItem = Inventory.items().find((i) => i && i.id === altar.talismanId);
    if (!ruins || !talItem) {
      job.fails++;
      await Execution.delayTicks(3);
      return;
    }
    await talItem.useOn(ruins);
    await Execution.delayUntil(() => chebyshevDist(localTile(), altar.altarTile) <= 35, 5500);
    if (chebyshevDist(localTile(), altar.altarTile) > 35)
      job.fails++;
    else
      job.fails = 0;
  }
};
