// src/activities/skills/jewelryMagic.js: Jewelry Crafting, Enchanting & Batch Fountain of Heroes Glory Recharging
import { Bank, ChatDialog, Equipment, Execution, Game, Inventory, Locs, Skills } from "@rs2b0t/api";
import { bankCount, interactAny, invCountById, invFree, invUsed, isAtReachableTile, isHeroesBasementTile, isWithinTile, localTile, planarDist, safeDepositAllExcept, safeWithdrawById, walkNear, rethrowStop } from "../../core/abiHelpers.js";
import { itemName, lcName, n } from "../../data/items.js";
import { HEROES_FOUNTAIN } from "../../data/world.js";

export const jewelryMagicMethods = {
  // ---- Crafting: Mixed Enchantable Jewelry Furnace Runner ---------------------------------------
  async runJewelryJob() {
    const job = this.activeJob;
    if (!job)
      return;
    const { jewel, furnace } = job;

    const jGoalHit = this.checkJobSkillGoal(job, "crafting");
    if (jGoalHit) {
      this.completeSkillGoal(jGoalHit, "jewelry");
      this.activeJob = null;
      this.needsReaudit = true;
      return;
    }
    if (job.fails >= 4 || !this.canTravelTo(furnace.tile)) {
      if (job.fails >= 4) {
        this.log(`jewelry: ${jewel.name} at ${furnace.label} failed ${job.fails} times - resetting job`);
        this.noteGivenUp?.(`failed ${job.fails} times`);
      }
      this.activeJob = null;
      this.focus = null;
      this.clearLockedTask();
      this.needsReaudit = true;
      return;
    }

    const haveMould = invCountById(jewel.mouldId) > 0;
    const haveGold = invCountById(2357) > 0;
    const haveGem = jewel.gemId === null || invCountById(jewel.gemId) > 0;

    if (!haveMould || !haveGold || !haveGem) {
      this.status = `banking for ${jewel.name}`;
      const prefBank = furnace.bankTile ? { name: `${furnace.label} bank`, tile: furnace.bankTile } : null;
      if (!await this.goToOpenBank(prefBank))
        return;

      await safeDepositAllExcept([]);
      this.captureOpenBankSnapshot();

      // Re-evaluate Rev 289 priority queue & stock caps on every fresh bank trip!
      const rubyAtCap = job.jewel.key === "ruby_ring" && this.rubyRingSlotsLeft() <= 0;
      const dstoneRingAtCap = job.jewel.key === "dragonstone_ring" && this.dragonstoneRingSlotsLeft() <= 0;
      const nextPick = this.pickJewelryJob();
      if ((rubyAtCap && (!nextPick || nextPick.jewel.key === "ruby_ring")) || (dstoneRingAtCap && (!nextPick || nextPick.jewel.key === "dragonstone_ring"))) {
        this.log(`skipping ${job.jewel.name} crafting - stock cap reached`);
        await Bank.close();
        this.syncLiveStockFromCache();
        this.activeJob = null;
        this.focus = null;
        this.needsReaudit = true;
        return;
      }
      if (job.qmJob && nextPick?.jewel.key !== job.jewel.key) { // the order is done as far as the material goes
        await this.closeBankAndSync();
        this.activeJob = null;
        this.focus = null;
        this.needsReaudit = true;
        return;
      }
      if (nextPick) {
        if (nextPick.jewel.key !== job.jewel.key) {
          this.log(`jewelry ${rubyAtCap || dstoneRingAtCap ? "cap reached" : (nextPick.priorityReason ? `priority: ${nextPick.priorityReason}` : "mix rotation")}: switching to ${nextPick.jewel.name}`);
          job.jewel = nextPick.jewel;
          job.furnace = nextPick.furnace;
        }
        job.priorityCap = nextPick.priorityCap ?? null;
        job.priorityReason = nextPick.priorityReason ?? null;
      }
      const cur = job.jewel;
      if (bankCount(cur.mouldId) < 1 || !await safeWithdrawById(cur.mouldId, 1)) {
        await this.closeBankAndSync();
        if (this.startSkillShopJob(cur.mouldId, 1, "crafting", `missing ${itemName(cur.mouldId)} for ${cur.name}`))
          return;
        this.activeJob = null;
        this.focus = null;
        this.clearLockedTask();
        this.needsReaudit = true;
        return;
      }

      const slots = Math.max(0, 28 - invUsed());
      const perSet = cur.gemId !== null ? 2 : 1;
      let sets = Math.floor(slots / perSet);
      sets = Math.min(sets, this.unreservedBankCount(2357));
      if (cur.gemId !== null)
        sets = Math.min(sets, this.unreservedBankCount(cur.gemId));
      if (cur.key === "ruby_ring")
        sets = Math.min(sets, this.rubyRingSlotsLeft());
      if (cur.key === "dragonstone_ring")
        sets = Math.min(sets, this.dragonstoneRingSlotsLeft());
      if (typeof job.priorityCap === "number" && job.priorityCap > 0)
        sets = Math.min(sets, job.priorityCap);

      if (sets < 1) {
        this.log(`jewelry finished for ${cur.name} - re-auditing for stringing / enchanting`);
        await this.closeBankAndSync();
        const unstrungAmuletIds = [1675, 1677, 1679, 1681, 1683];
        const unstrungTotal = unstrungAmuletIds.reduce((sum, aid) => sum + (this.cachedBankOnly.get(aid) ?? 0), 0);
        const woolHave = (this.cachedBankOnly.get(1759) ?? 0) + (this.cachedBankOnly.get(1737) ?? 0);
        if (unstrungTotal > 0 && woolHave < unstrungTotal && this.canBuySkillSupplyNow(1759, Math.min(200, unstrungTotal - woolHave))) {
          const buyWool = Math.min(200, unstrungTotal - woolHave);
          if (this.startSkillShopJob(1759, buyWool, "crafting", `Ball of wool for ${unstrungTotal} unstrung amulets`))
            return;
        }
        this.activeJob = null;
        this.focus = null;
        this.needsReaudit = true;
        return;
      }

      if (!await safeWithdrawById(2357, sets) || (cur.gemId !== null && !await safeWithdrawById(cur.gemId, sets))) {
        await this.closeBankAndSync();
        job.fails++;
        return;
      }
      await this.closeBankAndSync();
      return;
    }

    if (!isAtReachableTile(job.furnace.tile, 2)) {
      this.status = `walking to ${job.furnace.label}`;
      if (!await this.safeWalkNear(job.furnace.tile, 1, job.furnace.label)) {
        job.fails++;
        await Execution.delayTicks(2);
      }
      return;
    }

    if (ChatDialog.canContinue()) {
      await ChatDialog.continue();
      await Execution.delayTicks(1);
      return;
    }

    const cur = job.jewel;
    const beforeGold = invCountById(2357);
    const wantSets = cur.gemId !== null ? Math.min(beforeGold, invCountById(cur.gemId)) : beforeGold;
    this.status = `crafting ${cur.name} (${wantSets} left)`;

    if (!ChatDialog.isMainMakePanel() && !ChatDialog.isMakeMenu()) {
      const furnaceLoc = Locs.query().name("Furnace").withinOf(job.furnace.tile, 8).nearest();
      if (!furnaceLoc) {
        job.fails++;
        await Execution.delayTicks(3);
        return;
      }
      const goldItem = Inventory.items().find((i) => i.id === 2357);
      if (!goldItem) {
        job.fails++;
        return;
      }
      await goldItem.useOn(furnaceLoc);
      await Execution.delayUntil(() => ChatDialog.isMainMakePanel() || ChatDialog.isMakeMenu() || ChatDialog.canContinue() || invCountById(2357) < beforeGold, 6000);
      if (ChatDialog.canContinue() && !ChatDialog.isMainMakePanel() && !ChatDialog.isMakeMenu()) {
        await ChatDialog.continue();
        await Execution.delayTicks(1);
        return;
      }
    }

    const xp0 = Skills.xp("crafting");
    let openedMenu = false;
    if (ChatDialog.isMainMakePanel()) {
      openedMenu = true;
      const desiredOp = wantSets >= 6 ? "Make 10" : wantSets >= 2 ? "Make 5" : "Make";
      let clicked = false;
      for (const k of cur.panelMatch) {
        if (await ChatDialog.makeFromPanel(k, desiredOp)) {
          clicked = true;
          break;
        }
      }
      if (!clicked) {
        for (const k of cur.panelMatch) {
          if (await ChatDialog.makeFromPanelMax(k) || await ChatDialog.makeFromPanel(k)) {
            clicked = true;
            break;
          }
        }
      }
      if (!clicked) {
        this.log(`jewelry panel had no match for ${cur.name} (panel: [${ChatDialog.mainMakeProducts().join(", ")}])`);
        job.fails++;
        await Execution.delayTicks(2);
        return;
      }
    } else if (ChatDialog.isMakeMenu()) {
      openedMenu = true;
      const prods = ChatDialog.makeProducts();
      const hit = prods.find((p) => cur.panelMatch.some((k) => lcName(p).includes(k))) ?? prods[0];
      if (hit)
        await ChatDialog.makeX(hit, 28) || await ChatDialog.make(hit);
    }

    if (openedMenu) {
      let mark = invCountById(2357);
      let craftedInBatch = 0;
      for (let guard = 0, idle = 0; guard < 240 && idle < (craftedInBatch > 0 ? 8 : 14) && mark > 0 && Game.ingame(); guard++) {
        if (this.hasUrgentQmInterrupt())
          break;
        if (ChatDialog.canContinue()) {
          await ChatDialog.continue();
          break;
        }
        if (cur.gemId !== null && invCountById(cur.gemId) < 1)
          break;
        await Execution.delayTicks(1);
        const nowGold = invCountById(2357);
        if (nowGold < mark) {
          craftedInBatch += mark - nowGold;
          mark = nowGold;
          idle = 0;
        } else {
          idle++;
        }
      }
    }

    const made = beforeGold - invCountById(2357);
    if (made > 0 || Skills.xp("crafting") > xp0) {
      job.fails = 0;
      this.jewelryMixCounts[cur.key] = (this.jewelryMixCounts[cur.key] ?? 0) + Math.max(1, made);
      if (invCountById(2357) < 1 || (cur.gemId !== null && invCountById(cur.gemId) < 1)) {
        job.trips++;
        this.log(`crafted ${Math.max(1, made)} x ${cur.name} (mix total=${this.jewelryMixCounts[cur.key]})`);
        // Ball of wool for unstrung amulets is purchased just-in-time when the jewelry batch finishes (never queued globally).
      }
    } else {
      job.fails++;
    }
  },

  // ---- Magic: Highest-Level Enchant Jewelry Runner (consumes Cosmic runes) ----------------------
  async castEnchantOnItem(spell, item) {
    const cached = this.resolvedSpellNames.get(spell.tier);
    const names = cached ? [cached, ...spell.spellNames.filter((s) => s !== cached)] : spell.spellNames;
    for (const nm of names) {
      try {
        if (await Game.castOnItem(nm, item)) {
          this.resolvedSpellNames.set(spell.tier, nm);
          return true;
        }
      } catch (err) { rethrowStop(err); this.recordError("jewelryMagic:castEnchantOnItem", err); }
    }
    return false;
  },

  async runEnchantJob() {
    const job = this.activeJob;
    if (!job)
      return;
    const { spell, targetId } = job;

    const enchGoalHit = this.checkJobSkillGoal(job, "magic");
    if (enchGoalHit) {
      this.completeSkillGoal(enchGoalHit, "enchant");
      this.activeJob = null;
      this.needsReaudit = true;
      return;
    }
    if (job.fails >= 4) {
      if (job.fails >= 4)
        this.log(`enchant: ${spell.label} failed ${job.fails} times - resetting job`);
        this.noteGivenUp?.(`failed ${job.fails} times`);
      this.activeJob = null;
      this.focus = null;
      this.clearLockedTask();
      this.needsReaudit = true;
      return;
    }

    const hasTarget = invCountById(targetId) > 0;
    const hasRunesNow = spell.runes.every((ru) => {
      if (ru.staffId && Equipment.contains(itemName(ru.staffId)))
        return true;
      return invCountById(ru.id) >= ru.qty;
    });

    if (!hasTarget || !hasRunesNow) {
      this.status = `banking for ${spell.label} (${itemName(targetId)})`;
      if (!await this.goToOpenBank())
        return;

      // Keep runes in pack while banking finished enchanted jewelry
      const keepRuneNames = spell.runes.map((ru) => itemName(ru.id));
      await safeDepositAllExcept(keepRuneNames);
      this.captureOpenBankSnapshot();

      // Re-pick highest enchant tier available (in case Magic leveled up to unlock a higher Enchant spell!)
      const freshPick = this.pickEnchantJob();
      if (!freshPick || (job.qmJob && freshPick.targetId !== job.targetId)) {
        this.log("enchanting finished - no more enchantable jewelry or runes");
        await Bank.close();
        this.syncLiveStockFromCache();
        this.activeJob = null;
        this.focus = null;
        this.needsReaudit = true;
        return;
      }
      if (freshPick.spell.tier !== spell.tier) {
        await safeDepositAllExcept(freshPick.spell.runes.map((ru) => itemName(ru.id)));
        this.captureOpenBankSnapshot();
      }
      job.spell = freshPick.spell;
      job.targetId = freshPick.targetId;
      job.priorityCap = freshPick.priorityCap ?? null;
      job.priorityReason = freshPick.priorityReason ?? null;
      const curSpell = job.spell;

      // Equip the best matching elemental staff if owned (saves elemental runes!)
      let staffToEquip = null;
      let staffEquippedId = null;
      for (const ru of curSpell.runes) {
        if (!ru.staffId)
          continue;
        if (Equipment.contains(itemName(ru.staffId))) {
          staffEquippedId = ru.staffId;
          break;
        }
      }
      if (!staffEquippedId) {
        // For Lvl-5 Enchant (Water+Earth), prefer staffing whichever rune we have fewer of
        const staffChoices = curSpell.runes.filter((ru) => ru.staffId && (bankCount(ru.staffId) > 0 || invCountById(ru.staffId) > 0))
          .sort((a, b) => (bankCount(a.id) + invCountById(a.id)) - (bankCount(b.id) + invCountById(b.id)));
        if (staffChoices.length) {
          const pickStaff = staffChoices[0].staffId;
          if (invCountById(pickStaff) > 0 || await safeWithdrawById(pickStaff, 1)) {
            staffToEquip = itemName(pickStaff);
            staffEquippedId = pickStaff;
          }
        }
      }

      // Compute how many casts we can fund & fit in inventory (leaving quest-reserved runes & targets untouched)
      let maxCasts = 28;
      for (const ru of curSpell.runes) {
        if (ru.staffId && ru.staffId === staffEquippedId)
          continue;
        const avail = invCountById(ru.id) + this.unreservedBankCount(ru.id);
        maxCasts = Math.min(maxCasts, Math.floor(avail / ru.qty));
      }
      const availTargets = this.unreservedBankCount(job.targetId);
      const missingRuneSlots = curSpell.runes.filter((ru) => !(ru.staffId && ru.staffId === staffEquippedId) && invCountById(ru.id) < 1).length;
      const freeForTargets = Math.max(0, 28 - invUsed() - missingRuneSlots);
      let drawTargets = Math.min(availTargets, maxCasts, freeForTargets);
      if (job.targetId === 1641)
        drawTargets = Math.min(drawTargets, this.ringOfForgingSlotsLeft());
      if (typeof job.priorityCap === "number" && job.priorityCap > 0)
        drawTargets = Math.min(drawTargets, job.priorityCap);

      if (drawTargets < 1) {
        this.log(`enchanting stopped: need runes/targets for ${curSpell.label}`);
        await this.closeBankAndSync();
        this.activeJob = null;
        this.focus = null;
        this.needsReaudit = true;
        return;
      }

      for (const ru of curSpell.runes) {
        if (ru.staffId && ru.staffId === staffEquippedId)
          continue;
        const bankSpare = this.unreservedBankCount(ru.id);
        const want = Math.min(bankSpare, Math.max(drawTargets * ru.qty, ru.qty * 100) - invCountById(ru.id));
        if (want > 0)
          await safeWithdrawById(ru.id, want);
      }
      if (!await safeWithdrawById(job.targetId, drawTargets)) {
        await this.closeBankAndSync();
        job.fails++;
        return;
      }
      await this.closeBankAndSync();
      if (staffToEquip) {
        if (await Equipment.equip(staffToEquip))
          this.log(`enchanting: equipped ${staffToEquip}`);
      }
      return;
    }

    if (Bank.isOpen()) {
      await Bank.close();
      return;
    }

    const curSpell = job.spell;
    const beforeCount = invCountById(job.targetId);
    const xp0 = Skills.xp("magic");
    this.status = `${curSpell.label}: ${itemName(job.targetId)} (${beforeCount} left)`;
    const item = Inventory.items().find((i) => i.id === job.targetId);
    if (!item) {
      job.trips++;
      return;
    }

    const dispatched = await this.castEnchantOnItem(curSpell, item);
    if (!dispatched) {
      job.fails++;
      this.log(`enchant: Game.castOnItem failed for ${curSpell.label} (${job.fails}/4)`);
      await Execution.delayTicks(3);
      return;
    }

    await Execution.delayUntil(() => invCountById(job.targetId) < beforeCount || Skills.xp("magic") > xp0, 3500);
    if (ChatDialog.canContinue())
      await ChatDialog.continue();

    if (invCountById(job.targetId) < beforeCount || Skills.xp("magic") > xp0) {
      job.fails = 0;
      if (invCountById(job.targetId) === 0)
        job.trips++;
    } else {
      job.fails++;
    }
  },

  // ---- Utility: Batch Amulet of Glory Recharging at the Fountain of Heroes (1704 -> 1712) -------
  pickNativeGloryRechargePlan(snap = null) {
    if (!this.settings.bool("autoUtilities", true))
      return null;
    if (!this.isQuestConfirmedComplete("heroes' quest"))
      return null;
    const s = snap ?? this.getSnapshot();
    const uncharged = s.unchargedGlories ?? (this.usableStockMap().get(HEROES_FOUNTAIN.unchargedId) ?? 0);
    const charged = s.chargedGlories ?? this.countJewelryFamilyStock("glory");
    // Trigger batch recharge at 4+ uncharged Glories, or 1+ if 0 charged Glories remain!
    if (uncharged < 4 && !(uncharged >= 1 && charged === 0))
      return null;
    if (!this.canTravelTo(HEROES_FOUNTAIN.guildDoorTile))
      return null;
    return {
      uncharged,
      charged,
      reason: `recharging ${n(uncharged)} Amulet${uncharged === 1 ? "" : "s"} of glory at ${HEROES_FOUNTAIN.label}`
    };
  },

  startNativeGloryRecharge(plan) {
    if (!plan)
      return false;
    this.mode = "glory_recharge";
    this.activeJob = {
      type: "glory_recharge",
      recharged: 0,
      trips: 0,
      fails: 0,
      startedAt: Date.now()
    };
    this.log(`glory recharge: ${plan.reason}`);
    return true;
  },

  async runGloryRechargeJob() {
    const job = this.activeJob;
    if (!job)
      return;

    const timedOut = Date.now() - job.startedAt > 10 * 60000;
    if (timedOut || job.fails >= 5) {
      this.log(`glory recharge finished: recharged ${n(job.recharged)} (${timedOut ? "time cap" : "repeated failures"})`);
      this.activeJob = null;
      this.needsReaudit = true;
      return;
    }

    const unchargedId = HEROES_FOUNTAIN.unchargedId;
    const heldUncharged = invCountById(unchargedId);
    const here = localTile();
    const inBasement = isHeroesBasementTile(here);

    // 1. Inside Heroes' Guild basement -> recharge all held uncharged Glories at Fountain of Heroes, then climb out!
    if (inBasement) {
      if (heldUncharged > 0) {
        if (!isWithinTile(HEROES_FOUNTAIN.fountainTile, 6)) {
          this.status = `walking to ${HEROES_FOUNTAIN.label} (${heldUncharged} to recharge)`;
          if (!await walkNear(HEROES_FOUNTAIN.fountainTile, 2, false))
            job.fails++;
          return;
        }
        const fountain = Locs.query()
          .where((l) => l && (l.id === HEROES_FOUNTAIN.fountainId || /fountain of heroes/i.test(String(l.name ?? ""))))
          .withinOf(HEROES_FOUNTAIN.fountainTile, 12)
          .nearest();
        const glory = Inventory.items().find((i) => i && i.id === unchargedId && !i.noted);
        if (!fountain || !glory) {
          job.fails++;
          await Execution.delayTicks(3);
          return;
        }
        this.status = `recharging ${heldUncharged} Amulet(s) of glory at ${HEROES_FOUNTAIN.label}`;
        const before = heldUncharged;
        await glory.useOn(fountain);
        await Execution.delayUntil(() => invCountById(unchargedId) < before || ChatDialog.canContinue(), 5000);
        if (ChatDialog.canContinue()) {
          await ChatDialog.continue();
          await Execution.delayTicks(1);
        }
        const doneNow = Math.max(0, before - invCountById(unchargedId));
        if (doneNow > 0) {
          job.recharged += doneNow;
          job.fails = 0;
          this.log(`glory recharge: recharged ${doneNow} Amulet${doneNow === 1 ? "" : "s"} of glory (total ${job.recharged})`);
        } else {
          job.fails++;
        }
        return;
      }

      // All held Glories recharged -> leave basement cleanly without burning a freshly charged Glory charge!
      if (this.settings.bool("useTeleports", true) && this.findHeldTeleportItem("dueling")) {
        if (await this.rubTeleportJewelry("dueling", "castle_wars"))
          return;
      }
      await this.leaveHeroesBasementIfNeeded(null);
      return;
    }

    // 2. Holding uncharged Glories on surface -> travel to Heroes' Guild (using Games Necklace if held) and climb down!
    if (heldUncharged > 0) {
      if (this.settings.bool("useTeleports", true) && planarDist(here, HEROES_FOUNTAIN.guildDoorTile) > 60 && this.findHeldTeleportItem("games")) {
        this.status = "teleporting to Burthorpe (Games necklace) for Heroes' Guild";
        if (await this.rubTeleportJewelry("games", "burthorpe"))
          return;
      }
      if (!isWithinTile(HEROES_FOUNTAIN.ladderDownTile, 6)) {
        this.status = `walking to Heroes' Guild basement ladder (${heldUncharged} Glories)`;
        // Open Heroes' Guild entrance door if standing right outside it
        if (isWithinTile(HEROES_FOUNTAIN.guildDoorTile, 4)) {
          const door = Locs.query().name("Door").withinOf(HEROES_FOUNTAIN.guildDoorTile, 3).nearest();
          if (door) {
            try { await interactAny(door, ["Open"]); await Execution.delayTicks(1); } catch (err) { rethrowStop(err); this.recordError("jewelryMagic:runGloryRechargeJob", err); }
          }
        }
        if (!await this.safeWalkNear(HEROES_FOUNTAIN.ladderDownTile, 2, "Heroes' Guild ladder"))
          job.fails++;
        return;
      }
      const ladder = Locs.query().name("Ladder").withinOf(HEROES_FOUNTAIN.ladderDownTile, 8).nearest();
      if (!ladder) {
        job.fails++;
        await Execution.delayTicks(3);
        return;
      }
      this.status = "climbing down to Heroes' Guild basement";
      await interactAny(ladder, ["Climb-down", "Climb down", "Climb"]);
      await Execution.delayUntil(() => isHeroesBasementTile(localTile()), 5000);
      if (!isHeroesBasementTile(localTile()))
        job.fails++;
      else
        job.fails = 0;
      return;
    }

    // 3. Bank freshly recharged Glories and withdraw any remaining uncharged Glories (1704)
    this.status = "banking recharged Amulets of glory";
    const prefBank = this.canTravelTo(HEROES_FOUNTAIN.bankTile)
      ? { name: HEROES_FOUNTAIN.bankName, tile: HEROES_FOUNTAIN.bankTile }
      : null;
    if (!await this.goToOpenBank(prefBank, job))
      return;

    await safeDepositAllExcept([]);
    this.captureOpenBankSnapshot();

    const bankedUncharged = this.unreservedBankCount(unchargedId);
    if (bankedUncharged < 1) {
      await this.closeBankAndSync();
      this.log(`glory recharge complete: recharged ${n(job.recharged)} Amulet${job.recharged === 1 ? "" : "s"} of glory -> (4)`);
      this.activeJob = null;
      this.needsReaudit = true;
      return;
    }

    // Withdraw 1 Games Necklace if far from Heroes' Guild (e.g., West side or distant East bank)
    if (this.settings.bool("useTeleports", true) && planarDist(localTile(), HEROES_FOUNTAIN.guildDoorTile) > 60) {
      await this.withdrawLowestChargeJewelry("games", false);
    }

    const drawQty = Math.min(bankedUncharged, invFree());
    if (drawQty < 1 || !await safeWithdrawById(unchargedId, drawQty)) {
      await this.closeBankAndSync();
      job.fails++;
      return;
    }
    job.trips++;
    job.fails = 0;
    await this.closeBankAndSync();
  }
};
