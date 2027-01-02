// src/activities/utilities/lootAndSkilling.js: Phase 2 Native Runners + Bot Mesh v2.1 Magic Grove Yield & Spreading
import { Bank, ChatDialog, Equipment, Execution, Game, GroundItems, Inventory, Locs, Skills, withdrawOp } from "@rs2b0t/api";
import { bankCount, chebyshevDist, idsForItem, invCount, invCountById, invFree, invFull, invUsed, isWithinTile, localTile, nearbyEntTiles, safeDepositAllExcept, safeWithdrawById, rethrowStop } from "../../core/abiHelpers.js";
import { ALCH_FODDER_CATALOG, HERBLORE_DELEGATE_PAIRS, MAX_XP, isStackableItemId, noteOf, lcName, n } from "../../data/items.js";
import { isQuestComplete } from "../../data/quests.js";
import { CRYSTAL_CHEST, FALADOR_FOUNTAIN, FALADOR_WEST_BANK, GNOME_MAGIC_TREES } from "../../data/world.js";

const CRYSTAL_REWARD_RANK = new Map(CRYSTAL_CHEST.rewardOrder.map((name, idx) => [name, idx]));
const CRYSTAL_JUNK_SET = new Set(CRYSTAL_CHEST.junk.map(lcName));
const HIGH_ALCH_SPELL = "High Level Alchemy";
const LOW_ALCH_SPELL = "Low Level Alchemy";
const MAGIC_TAB = 6;
const ALCH_TICKS = 5;

export const lootAndSkillingMethods = {
  // ============================================================================
  // 1. Native Ordinary Loot Caskets Runner (id 405 — replaces JiveCaskets)
  // ============================================================================
  pickNativeCasketsPlan(snap = null) {
    if (!this.settings.bool("autoUtilities", true))
      return null;
    const s = snap ?? this.getSnapshot();
    const count = s.ordinaryCaskets ?? 0;
    if (count < 1)
      return null;
    return { count, reason: `opening ${n(count)} ordinary loot casket${count === 1 ? "" : "s"}` };
  },

  startNativeCaskets(plan) {
    if (!plan)
      return false;
    this.mode = "caskets";
    this.activeJob = {
      type: "caskets",
      opened: 0,
      fails: 0,
      startedAt: Date.now()
    };
    this.log(`native caskets: ${plan.reason}`);
    return true;
  },

  async runCasketsJob() {
    const job = this.activeJob;
    if (!job)
      return;
    const timedOut = Date.now() - job.startedAt > 10 * 60000;
    if (timedOut || job.fails >= 4) {
      this.log(`native caskets finished: opened ${n(job.opened)} (${timedOut ? "time cap" : "repeated failures"})`);
      this.activeJob = null;
      this.forceBankAudit = true;
      this.needsReaudit = true;
      return;
    }

    const caskets = Inventory.items().filter((i) => i && i.id === 405 && !i.noted).slice(0, 5);
    if (caskets.length > 0) {
      if (Bank.isOpen()) {
        this.status = "closing bank to open caskets";
        await Bank.close();
        return;
      }
      this.status = `opening caskets (${invCountById(405)} in pack, ${job.opened} opened)`;
      const before = invCountById(405);
      let sent = 0;
      for (const casket of caskets) {
        if (await casket.interact("Open"))
          sent++;
      }
      if (sent > 0)
        await Execution.delayUntilTicks(() => invCountById(405) <= before - sent, 3);
      const openedNow = Math.max(0, before - invCountById(405));
      if (openedNow > 0) {
        job.opened += openedNow;
        job.fails = 0;
      } else {
        job.fails++;
      }
      return;
    }

    this.status = "banking casket loot & withdrawing caskets";
    if (!await this.goToOpenBank(null, job))
      return;

    await safeDepositAllExcept([]);
    const banked = bankCount(405);
    if (banked < 1) {
      await this.closeBankAndSync();
      this.log(`native caskets complete: opened ${n(job.opened)} caskets (bank empty)`);
      this.activeJob = null;
      this.needsReaudit = true;
      return;
    }

    try { await Bank.setNoteMode(false); } catch (err) { rethrowStop(err); this.recordError("lootAndSkilling:runCasketsJob", err); }
    const withdrew = await Bank.withdrawLoad(405);
    await this.closeBankAndSync();
    if (!withdrew && invCountById(405) === 0)
      job.fails++;
    else
      job.fails = 0;
  },

  // ============================================================================
  // 2. Native Crystal Key Combiner & Taverley Chest Runner (replaces JiveChests)
  // ============================================================================
  pickNativeCrystalChestPlan(snap = null) {
    if (!this.settings.bool("autoUtilities", true))
      return null;
    const s = snap ?? this.getSnapshot();
    const pairs = s.crystalKeyHalves ?? 0;
    const keys = s.crystalKeys ?? 0;
    if (pairs >= 1) {
      return {
        phase: "combine",
        pairs,
        keys,
        canOpenChest: this.canTravelTo(CRYSTAL_CHEST.stand),
        reason: `combining ${n(pairs)} crystal key pair${pairs === 1 ? "" : "s"}`
      };
    }
    if (keys >= 1 && this.canTravelTo(CRYSTAL_CHEST.stand)) {
      return {
        phase: "chest",
        pairs: 0,
        keys,
        canOpenChest: true,
        reason: `opening Taverley Crystal Chest with ${n(keys)} key${keys === 1 ? "" : "s"}`
      };
    }
    return null;
  },

  startNativeCrystalChest(plan) {
    if (!plan)
      return false;
    this.mode = "crystal_chest";
    this.activeJob = {
      type: "crystal_chest",
      phase: plan.phase,
      canOpenChest: !!plan.canOpenChest,
      combined: 0,
      opened: 0,
      banking: plan.phase === "chest" && invCountById(989) === 0,
      fails: 0,
      startedAt: Date.now()
    };
    this.log(`native crystal chest: ${plan.reason}`);
    return true;
  },

  canFaladorTeleportNow() {
    if (Skills.level("magic") < 37)
      return false;
    const hasLaw = invCountById(563) >= 1;
    const hasWater = Equipment.contains("Staff of water") || invCountById(555) >= 1;
    const hasAir = Equipment.contains("Staff of air") || invCountById(556) >= 3;
    return hasLaw && hasWater && hasAir;
  },

  async runCrystalChestJob() {
    const job = this.activeJob;
    if (!job)
      return;
    const timedOut = Date.now() - job.startedAt > 20 * 60000;
    if (timedOut || job.fails >= 5) {
      this.log(`native crystal chest stopped: combined=${job.combined}, opened=${job.opened} (${timedOut ? "time cap" : "repeated failures"})`);
      this.activeJob = null;
      this.forceBankAudit = true;
      this.needsReaudit = true;
      return;
    }

    // ---- Sub-mode A: Combine Tooth (985) + Loop (987) -> Crystal key (989) at nearest bank ----
    if (job.phase === "combine") {
      const pack = Inventory.items();
      const teeth = pack.filter((i) => i && i.id === 985 && !i.noted);
      const loops = pack.filter((i) => i && i.id === 987 && !i.noted);
      const pairs = Math.min(5, teeth.length, loops.length);
      if (pairs > 0) {
        if (Bank.isOpen()) {
          await Bank.close();
          return;
        }
        this.status = `combining crystal keys (${Math.min(teeth.length, loops.length)} pairs in pack)`;
        const beforeKeys = invCountById(989);
        let sent = 0;
        for (let i = 0; i < pairs; i++) {
          if (await teeth[i].useOn(loops[i]))
            sent++;
        }
        if (sent > 0)
          await Execution.delayUntilTicks(() => invCountById(989) >= beforeKeys + sent, 3);
        const made = Math.max(0, invCountById(989) - beforeKeys);
        if (made > 0) {
          job.combined += made;
          job.fails = 0;
        } else {
          job.fails++;
        }
        return;
      }

      this.status = "banking combined crystal keys";
      if (!await this.goToOpenBank(null, job))
        return;

      await safeDepositAllExcept([]);
      const availPairs = Math.min(bankCount(985), bankCount(987));
      if (availPairs < 1) {
        const totalKeys = bankCount(989);
        await this.closeBankAndSync();
        this.log(`native crystal keys: combined ${n(job.combined)} keys (${n(totalKeys)} ready in bank)`);
        if (totalKeys >= 1 && this.canTravelTo(CRYSTAL_CHEST.stand)) {
          job.phase = "chest";
          job.banking = true;
          job.fails = 0;
          return;
        }
        this.activeJob = null;
        this.needsReaudit = true;
        return;
      }

      const draw = Math.min(14, availPairs);
      try { await Bank.setNoteMode(false); } catch (err) { rethrowStop(err); this.recordError("lootAndSkilling:runCrystalChestJob", err); }
      const ok1 = await safeWithdrawById(985, draw);
      const ok2 = await safeWithdrawById(987, draw);
      await this.closeBankAndSync();
      if (!ok1 || !ok2)
        job.fails++;
      else
        job.fails = 0;
      return;
    }

    // ---- Sub-mode B: Open Taverley Crystal Chest (2914, 3451, 0) from Falador West Bank ----
    if (!this.canTravelTo(CRYSTAL_CHEST.stand)) {
      this.log("native crystal chest: Taverley chest unreachable from current side — finishing");
      this.activeJob = null;
      this.needsReaudit = true;
      return;
    }

    const keysHeld = invCountById(989);
    const atChest = isWithinTile(CRYSTAL_CHEST.stand, 7);

    // Check overflow ground loot at chest before banking
    if (atChest) {
      const groundRewards = GroundItems.query().withinOf(CRYSTAL_CHEST.stand, 5).results()
        .filter((g) => g && CRYSTAL_REWARD_RANK.has(lcName(g.name)))
        .sort((a, b) => (CRYSTAL_REWARD_RANK.get(lcName(a.name)) ?? 999) - (CRYSTAL_REWARD_RANK.get(lcName(b.name)) ?? 999));

      if (groundRewards.length > 0) {
        const bestLoot = groundRewards[0];
        const canMerge = invCount(bestLoot.name) > 0 && isStackableItemId(bestLoot.id);
        if (invFree() > 0 || canMerge) {
          this.status = `looting ${bestLoot.name} at Crystal Chest`;
          await bestLoot.interact("Take");
          await Execution.delayTicks(2);
          return;
        }
        const junkItem = Inventory.items().find((i) => i && CRYSTAL_JUNK_SET.has(lcName(i.name)));
        if (junkItem) {
          this.status = `dropping ${junkItem.name} for ${bestLoot.name}`;
          await junkItem.interact("Drop");
          await Execution.delayTicks(2);
          return;
        }
        job.banking = true;
      }
    }

    if (job.banking || keysHeld < 1 || invFree() < 1) {
      if (atChest && this.canFaladorTeleportNow()) {
        this.status = "teleporting to Falador to bank chest loot";
        try {
          if (await Game.teleport("Falador")) {
            await Execution.delayUntil(() => !isWithinTile(CRYSTAL_CHEST.stand, 15), 5500);
          }
        } catch (err) { rethrowStop(err); this.recordError("lootAndSkilling:runCrystalChestJob", err); }
      }

      this.status = "banking Crystal Chest rewards at Falador West";
      const prefBank = { name: "Falador West bank", tile: CRYSTAL_CHEST.bankTile };
      if (!await this.goToOpenBank(prefBank, job))
        return;

      await safeDepositAllExcept([]);
      const availKeys = bankCount(989);
      if (availKeys < 1) {
        await this.closeBankAndSync();
        this.log(`native crystal chest complete: opened ${n(job.opened)} chests`);
        this.activeJob = null;
        this.needsReaudit = true;
        return;
      }

      try { await Bank.setNoteMode(false); } catch (err) { rethrowStop(err); this.recordError("lootAndSkilling:runCrystalChestJob", err); }
      const drawKeys = Math.min(CRYSTAL_CHEST.keysPerTrip, availKeys);
      const gotKeys = await safeWithdrawById(989, drawKeys);

      // Optional Falador teleport runes for fast bank returns (Magic 37+)
      if (Skills.level("magic") >= 37) {
        const needWater = !Equipment.contains("Staff of water");
        const needAir = !Equipment.contains("Staff of air");
        const canStock = bankCount(563) >= 1 && (!needWater || bankCount(555) >= 1) && (!needAir || bankCount(556) >= 3);
        if (canStock) {
          await safeWithdrawById(563, Math.min(10, bankCount(563)));
          if (needWater)
            await safeWithdrawById(555, Math.min(10, bankCount(555)));
          if (needAir)
            await safeWithdrawById(556, Math.min(30, bankCount(556)));
        }
      }

      await this.closeBankAndSync();
      job.banking = false;
      if (!gotKeys || invCountById(989) < 1)
        job.fails++;
      else
        job.fails = 0;
      return;
    }

    if (!atChest) {
      this.status = "walking to Taverley Crystal Chest";
      if (!await this.safeWalkNear(CRYSTAL_CHEST.stand, 2, "Taverley Crystal Chest"))
        job.fails++;
      return;
    }

    // Use Crystal key on Closed chest (oploc1 only says "securely locked shut", oplocu opens it)
    const key = Inventory.items().find((i) => i && i.id === 989 && !i.noted);
    if (!key) {
      job.banking = true;
      return;
    }
    const chest = Locs.query().name(CRYSTAL_CHEST.name).withinOf(CRYSTAL_CHEST.stand, 6).nearest();
    if (!chest) {
      const openChest = Locs.query().name("Open chest").withinOf(CRYSTAL_CHEST.stand, 6).nearest();
      if (openChest) {
        this.status = "waiting for Crystal Chest to close (contested)";
        await Execution.delayTicks(3);
        return;
      }
      job.fails++;
      await Execution.delayTicks(2);
      return;
    }
    this.status = `opening Taverley Crystal Chest (${keysHeld} keys left)`;
    const before = invCountById(989);
    if (!await key.useOn(chest)) {
      job.fails++;
      await Execution.delayTicks(2);
      return;
    }
    const unlocked = await Execution.delayUntil(() => invCountById(989) < before, 4000);
    if (unlocked) {
      await Execution.delayTicks(2);
      job.opened++;
      job.fails = 0;
      if (ChatDialog.canContinue())
        await ChatDialog.continue();
    } else {
      job.fails++;
    }
  },

  // ============================================================================
  // 3. Native Alchemy Runner (High/Low Alch over ALCH_FODDER_CATALOG — replaces Alcher)
  // ============================================================================
  findAlchableFodder(stockMap = this.usableStockMap()) {
    const matches = [];
    let totalCount = 0;
    for (const entry of ALCH_FODDER_CATALOG) {
      const qty = Math.max(0, (stockMap.get(entry.id) ?? 0) - (entry.minKeep ?? 0));
      if (qty > 0) {
        matches.push({ ...entry, qty });
        totalCount += qty;
      }
    }
    matches.sort((a, b) => (b.alchValue ?? 0) - (a.alchValue ?? 0));
    return { items: matches, totalCount };
  },

  pickNativeAlchPlan(snap = null) {
    if (this.isSkillDisabled("magic"))
      return null;
    const s = snap ?? this.getSnapshot();
    if ((s.xp.magic ?? 0) >= MAX_XP)
      return null;
    const magicLvl = s.levels.magic ?? 1;
    if (magicLvl < 21)
      return null;
    const spell = magicLvl >= 55 ? "High" : "Low";
    const nats = s.usableStock.get(561) ?? 0;
    if (nats < 10)
      return null;
    const hasFireStaff = (s.bankStock.get(1387) ?? 0) >= 1 || Equipment.contains("Staff of fire");
    const fireNeed = spell === "High" ? 5 : 3;
    const fires = s.usableStock.get(554) ?? 0;
    if (!hasFireStaff && fires < fireNeed * 10)
      return null;
    const fodder = this.findAlchableFodder(s.usableStock);
    if (fodder.totalCount < 5)
      return null;
    const casts = Math.min(nats, fodder.totalCount, hasFireStaff ? 1000 : Math.floor(fires / fireNeed));
    if (casts < 5)
      return null;
    return {
      spell,
      spellName: spell === "High" ? HIGH_ALCH_SPELL : LOW_ALCH_SPELL,
      fireNeed,
      fodder: fodder.items,
      casts,
      reason: `${spell} Alch x${n(casts)} (${fodder.items.slice(0, 3).map((i) => i.name).join(", ")})`
    };
  },

  startNativeAlch(plan) {
    if (!plan)
      return false;
    this.mode = "alch";
    this.activeJob = {
      type: "alch",
      spell: plan.spell,
      spellName: plan.spellName,
      fireNeed: plan.fireNeed,
      targetItem: null,
      targetCastId: null,
      castsDone: 0,
      lastCastTick: 0,
      fails: 0,
      skillGoal: this.computeSkillStopTarget("magic"),
      startedAt: Date.now()
    };
    const snapTask = this.captureCurrentTaskState();
    if (snapTask)
      this.lockSkillTask(snapTask);
    this.log(`native alchemy: ${plan.reason}${this.formatJobGoalTag(this.activeJob)}`);
    return true;
  },

  findHeldAlchTarget(job) {
    const items = Inventory.items();
    if (job.targetCastId !== null) {
      const hit = items.find((i) => i && i.id === job.targetCastId);
      if (hit)
        return hit;
    }
    for (const entry of ALCH_FODDER_CATALOG) {
      const ids = idsForItem(entry.id);
      const hit = items.find((i) => i && ids.includes(i.id));
      if (hit) {
        job.targetItem = entry;
        job.targetCastId = hit.id;
        return hit;
      }
    }
    return null;
  },

  async runAlchJob() {
    const job = this.activeJob;
    if (!job)
      return;
    const alchGoalHit = this.checkJobSkillGoal(job, "magic");
    if (alchGoalHit) {
      this.completeSkillGoal(alchGoalHit, "native alchemy");
      this.activeJob = null;
      this.forceBankAudit = true;
      this.needsReaudit = true;
      return;
    }
    if (job.fails >= 5 || Skills.xp("magic") >= MAX_XP) {
      this.log(`native alchemy finished: ${n(job.castsDone)} casts (${job.fails >= 5 ? "repeated failures" : "99 Magic"})`);
      this.activeJob = null;
      this.clearLockedTask();
      this.forceBankAudit = true;
      this.needsReaudit = true;
      return;
    }

    const magicLvl = Skills.level("magic");
    if (magicLvl >= 55 && job.spell !== "High") {
      job.spell = "High";
      job.spellName = HIGH_ALCH_SPELL;
      job.fireNeed = 5;
    }

    const hasFireStaff = Equipment.contains("Staff of fire");
    const hasRunes = invCountById(561) >= 1 && (hasFireStaff || invCountById(554) >= job.fireNeed);
    const heldTarget = this.findHeldAlchTarget(job);

    if (!hasRunes || !heldTarget) {
      this.status = `banking for ${job.spell} Alch`;
      if (!await this.goToOpenBank(null, job))
        return;

      try { await Bank.setNoteMode(false); } catch (err) { rethrowStop(err); this.recordError("lootAndSkilling:runAlchJob", err); }
      await safeDepositAllExcept(["Nature rune", "Fire rune", "Coins"]);
      this.captureOpenBankSnapshot();

      // Equip Staff of fire (1387) if owned in bank or pack
      let staffToEquip = null;
      let staffReady = Equipment.contains("Staff of fire");
      if (!staffReady && (invCountById(1387) > 0 || (bankCount(1387) > 0 && await safeWithdrawById(1387, 1)))) {
        staffToEquip = Inventory.items().find((i) => i && i.id === 1387)?.name ?? "Staff of fire";
        staffReady = true;
      }

      const availNats = invCountById(561) + this.unreservedBankCount(561);
      const availFires = staffReady ? 1e9 : (invCountById(554) + this.unreservedBankCount(554));
      const maxRuneCasts = Math.min(availNats, Math.floor(availFires / job.fireNeed));

      // Pick richest alchable fodder currently in the bank (respecting minKeep & quest reservations)
      const richest = [...ALCH_FODDER_CATALOG].sort((a, b) => (b.alchValue ?? 0) - (a.alchValue ?? 0));
      let nextEntry = null;
      let drawQty = 0;
      for (const entry of richest) {
        const spare = Math.max(0, this.unreservedBankCount(entry.id) - (entry.minKeep ?? 0));
        if (spare >= 1) {
          nextEntry = entry;
          drawQty = Math.min(spare, maxRuneCasts, 1000);
          break;
        }
      }

      if (!nextEntry || drawQty < 1 || maxRuneCasts < 1) {
        this.log(`native alchemy complete: ${n(job.castsDone)} casts (out of fodder or runes)`);
        await this.closeBankAndSync();
        this.activeJob = null;
        this.clearLockedTask();
        this.needsReaudit = true;
        return;
      }

      const needNats = Math.min(this.unreservedBankCount(561), Math.max(0, drawQty - invCountById(561)));
      if (needNats > 0)
        await safeWithdrawById(561, needNats);
      if (!staffReady) {
        const needFires = Math.min(this.unreservedBankCount(554), Math.max(0, drawQty * job.fireNeed - invCountById(554)));
        if (needFires > 0)
          await safeWithdrawById(554, needFires);
      }

      // Withdraw fodder as noted stack whenever notable so a full trip fits in 1 slot!
      const noteId = noteOf(nextEntry.id);
      const isNotable = noteId > 0;
      let withdrew = false;
      if (isNotable) {
        try { await Bank.setNoteMode(true); } catch (err) { rethrowStop(err); this.recordError("lootAndSkilling:runAlchJob", err); }
        try {
          withdrew = await Bank.withdrawXById(nextEntry.id, drawQty, noteId);
        } catch (err) { rethrowStop(err); withdrew = false; }
        if (!withdrew) {
          const bankItems = Bank.items();
          const bankSlot = bankItems.find((i) => i && i.id === nextEntry.id);
          if (bankSlot) {
            const allOp = withdrawOp(bankSlot.ops ?? [], "all");
            const sameNameSlots = bankItems.filter((i) => i && lcName(i.name) === lcName(bankSlot.name));
            try {
              if (drawQty >= (bankSlot.count ?? 1) && drawQty > 10 && allOp ) {
                await Bank.withdrawById(nextEntry.id, allOp);
              } else if (sameNameSlots.length === 1 || sameNameSlots[0]?.id === nextEntry.id) {
                if (drawQty >= (bankSlot.count ?? 1) && drawQty > 10)
                  await Bank.withdraw(bankSlot.name, allOp ?? "Withdraw-All");
                else
                  await Bank.withdrawX(bankSlot.name, drawQty);
              }
              await Execution.delayUntil(() => invCountById(noteId) > 0 || invCountById(nextEntry.id) > 0, 3000);
              withdrew = invCountById(noteId) > 0 || invCountById(nextEntry.id) > 0;
            } catch (err) { rethrowStop(err); this.recordError("lootAndSkilling:runAlchJob", err); }
          }
        }
        try { await Bank.setNoteMode(false); } catch (err) { rethrowStop(err); this.recordError("lootAndSkilling:runAlchJob", err); }
      }
      if (!withdrew) {
        withdrew = await safeWithdrawById(nextEntry.id, Math.min(drawQty, Math.max(1, invFree())));
      }

      await this.closeBankAndSync();

      if (staffToEquip) {
        if (await Equipment.equip(staffToEquip))
          this.log(`native alchemy: equipped ${staffToEquip}`);
      }

      job.targetItem = nextEntry;
      job.targetCastId = (isNotable && invCountById(noteId) > 0) ? noteId : nextEntry.id;
      if (!withdrew || !this.findHeldAlchTarget(job)) {
        job.fails++;
        return;
      }
      job.fails = 0;
      this.log(`native alchemy: alching x${n(invCountById(job.targetCastId))} ${nextEntry.name} via ${job.spellName}`);
      return;
    }

    if (Bank.isOpen()) {
      await Bank.close();
      return;
    }

    // Respect exact 5-tick alchemy cadence so server never bins a cast
    const curTick = Game.tick();
    if (job.lastCastTick > 0 && curTick > 0 && curTick - job.lastCastTick < ALCH_TICKS) {
      await Execution.delayTicks(ALCH_TICKS - (curTick - job.lastCastTick));
    }

    try { await Game.openSideTab(MAGIC_TAB); } catch (err) { rethrowStop(err); this.recordError("lootAndSkilling:runAlchJob", err); }

    const beforeCount = invCountById(heldTarget.id);
    const xp0 = Skills.xp("magic");
    this.status = `${job.spell} Alch: ${job.targetItem?.name ?? heldTarget.name} (${n(beforeCount)} left)`;
    const sent = await Game.castOnItem(job.spellName, heldTarget);
    if (!sent) {
      job.fails++;
      await Execution.delayTicks(2);
      return;
    }
    job.lastCastTick = Game.tick();

    const landed = await Execution.delayUntilTicks(() => invCountById(heldTarget.id) < beforeCount || Skills.xp("magic") > xp0, 3);

    if (landed || invCountById(heldTarget.id) < beforeCount || Skills.xp("magic") > xp0) {
      job.castsDone++;
      job.fails = 0;
    } else {
      job.fails++;
    }
    if (ChatDialog.canContinue())
      await ChatDialog.continue();
  },

  // ============================================================================
  // 4. Native Falador Vial Filler Runner (id 229 -> 227 — replaces VialFiller)
  // ============================================================================
  pickNativeVialFillerPlan(snap = null) {
    if (this.isSkillDisabled("herblore"))
      return null;
    if (!this.canTravelTo(FALADOR_FOUNTAIN))
      return null;
    const s = snap ?? this.getSnapshot();
    if (!isQuestComplete(s.questMap.get("druidic ritual")) || (s.xp.herblore ?? 0) >= MAX_XP)
      return null;
    const emptyVials = s.usableStock.get(229) ?? 0;
    if (emptyVials < 14)
      return null;
    const waterVials = s.usableStock.get(227) ?? 0;
    const seenHerbs = new Set();
    const cleanHerbs = HERBLORE_DELEGATE_PAIRS.reduce((acc, p) => {
      if ((s.levels.herblore ?? 1) < p.level || seenHerbs.has(p.herbId))
        return acc;
      seenHerbs.add(p.herbId);
      return acc + (s.usableStock.get(p.herbId) ?? 0);
    }, 0);
    if (cleanHerbs < 14 || waterVials >= cleanHerbs)
      return null;
    return {
      reason: `filling ${n(emptyVials)} empty vials at Falador fountain for ${n(cleanHerbs)} herbs`
    };
  },

  startNativeVialFiller(plan) {
    if (!plan)
      return false;
    this.mode = "vial_filler";
    this.activeJob = {
      type: "vial_filler",
      filled: 0,
      trips: 0,
      fails: 0,
      startedAt: Date.now()
    };
    this.log(`native vial filler: ${plan.reason}`);
    return true;
  },

  async runVialFillerJob() {
    const job = this.activeJob;
    if (!job)
      return;
    if (job.fails >= 5 || !this.canTravelTo(FALADOR_FOUNTAIN)) {
      this.log(`native vial filler finished: filled ${n(job.filled)} vials in ${job.trips} trips`);
      this.activeJob = null;
      this.needsReaudit = true;
      return;
    }

    const emptyHeld = invCountById(229);
    if (emptyHeld < 1) {
      this.status = "banking filled vials at Falador West";
      const prefBank = { name: "Falador West bank", tile: FALADOR_WEST_BANK };
      if (!await this.goToOpenBank(prefBank, job))
        return;

      await safeDepositAllExcept([]);
      const avail = this.unreservedBankCount(229);
      if (avail < 1) {
        await this.closeBankAndSync();
        this.log(`native vial filler complete: filled ${n(job.filled)} vials (no empty vials left)`);
        this.activeJob = null;
        this.needsReaudit = true;
        return;
      }

      try { await Bank.setNoteMode(false); } catch (err) { rethrowStop(err); this.recordError("lootAndSkilling:runVialFillerJob", err); }
      const withdrew = await Bank.withdrawLoad(229);
      await this.closeBankAndSync();
      if (!withdrew && invCountById(229) < 1)
        job.fails++;
      else
        job.fails = 0;
      return;
    }

    if (!isWithinTile(FALADOR_FOUNTAIN, 5)) {
      this.status = "walking to Falador West fountain";
      if (!await this.safeWalkNear(FALADOR_FOUNTAIN, 2, "Falador fountain"))
        job.fails++;
      return;
    }

    const fountain = Locs.query().name("Fountain").within(7).nearest();
    const vial = Inventory.items().find((i) => i && i.id === 229 && !i.noted);
    if (!fountain || !vial) {
      job.fails++;
      await Execution.delayTicks(2);
      return;
    }

    const before = invCountById(229);
    this.status = `filling vials at Falador fountain (${before} left)`;
    if (!await vial.useOn(fountain)) {
      job.fails++;
      await Execution.delayTicks(2);
      return;
    }
    const ok = await Execution.delayUntil(() => invCountById(229) < before, 4000);
    if (ok) {
      job.filled += Math.max(1, before - invCountById(229));
      job.fails = 0;
      if (invCountById(229) < 1)
        job.trips++;
      // Protected op: wait 1 tick so the next fill click is never dropped
      await Execution.delayTicks(1);
    } else {
      job.fails++;
    }
  },

  // ============================================================================
  // 5. Native Gnome Stronghold Magic Tree Chopper (WC 75+ + optional Fletch — replaces GnomeMagicChopper)
  // ============================================================================
  pickNativeGnomeMagicPlan(snap = null) {
    if (this.isSkillDisabled("woodcutting"))
      return null;
    if (!this.canTravelTo(GNOME_MAGIC_TREES.gateTile))
      return null;
    const s = snap ?? this.getSnapshot();
    if ((s.xp.woodcutting ?? 0) >= MAX_XP || (s.levels.woodcutting ?? 1) < 75)
      return null;
    const fletchLogs = (s.levels.fletching ?? 1) >= 80
      && (s.xp.fletching ?? 0) < MAX_XP
      && ((s.bankStock.get(946) ?? 0) >= 1 || invCountById(946) >= 1);
    return {
      fletchLogs,
      reason: `Gnome Stronghold Magic trees (WC ${s.levels.woodcutting}${fletchLogs ? " + fletch" : ""})`
    };
  },

  startNativeGnomeMagic(plan) {
    if (!plan)
      return false;
    let startIdx = 1; // default south-bank magics
    if (this.isMeshEnabled()) {
      const candidates = [1, 2, 0].map((idx) => {
        const k = `gnome_magic:${idx}`;
        return { idx, peers: this.meshPeerCountAtSpot(k), tb: this.meshSpotTieBreak(k) };
      });
      candidates.sort((a, b) => a.peers - b.peers || a.tb - b.tb);
      startIdx = candidates[0].idx;
      if (startIdx !== 1 && this.meshPeerCountAtSpot("gnome_magic:1") > 0) {
        this.mesh.spotAvoids++;
        this.log(`mesh spread: starting Gnome Magics at ${GNOME_MAGIC_TREES.stands[startIdx].label} (avoiding peer at south-bank grove)`);
      }
    }
    this.mode = "gnome_magic";
    this.activeJob = {
      type: "gnome_magic",
      fletchLogs: !!plan.fletchLogs,
      standIdx: startIdx,
      trips: 0,
      fails: 0,
      skillGoal: this.computeSkillStopTarget("woodcutting"),
      startedAt: Date.now()
    };
    this.meshClaimSpot(`gnome_magic:${startIdx}`);
    const snapTask = this.captureCurrentTaskState();
    if (snapTask)
      this.lockSkillTask(snapTask);
    this.log(`native gnome magic chopper: ${plan.reason}${this.formatJobGoalTag(this.activeJob)}`);
    return true;
  },

  async runGnomeMagicJob() {
    const job = this.activeJob;
    if (!job)
      return;
    const gmGoalHit = this.checkJobSkillGoal(job, "woodcutting");
    if (gmGoalHit) {
      this.completeSkillGoal(gmGoalHit, "gnome magic trees");
      this.activeJob = null;
      this.needsReaudit = true;
      return;
    }
    if (job.fails >= 6 || Skills.xp("woodcutting") >= MAX_XP) {
      this.log(`native gnome magic chopper finished (${job.trips} trips)`);
      this.activeJob = null;
      this.clearLockedTask();
      this.needsReaudit = true;
      return;
    }

    const axe = await this.ensureTool("axe");
    if (!axe) {
      if (this.mode === "earn_gold" || this.needsReaudit || this.toolTransitActive)
        return;
      job.fails++;
      await Execution.delayTicks(4);
      return;
    }

    const wantFletch = job.fletchLogs && Skills.level("fletching") >= 80 && Skills.xp("fletching") < MAX_XP;
    const hasKnife = invCountById(946) > 0;
    const magicLogsHeld = invCountById(1513);

    // 1. Optional on-site fletching when pack is full of Magic logs and holding a Knife
    if (invFull() && wantFletch && hasKnife && magicLogsHeld > 0) {
      const knife = Inventory.items().find((i) => i && i.id === 946);
      const log = Inventory.items().find((i) => i && i.id === 1513);
      if (knife && log) {
        const keyword = Skills.level("fletching") >= 85 ? "longbow" : "shortbow";
        this.status = `fletching Magic ${keyword}s (${magicLogsHeld} logs left)`;
        await knife.useOn(log);
        await Execution.delayUntil(() => ChatDialog.isMakeMenu() || ChatDialog.isMainMakePanel() || invCountById(1513) < magicLogsHeld, 3500);
        if (ChatDialog.isMakeMenu()) {
          const prods = ChatDialog.makeProducts();
          const hit = prods.find((p) => lcName(p).includes(keyword)) ?? prods[0];
          if (hit)
            await ChatDialog.makeX(hit, 28) || await ChatDialog.make(hit);
          let mark = invCountById(1513);
          for (let guard = 0, idle = 0; guard < 240 && idle < 8 && mark > 0 && Game.ingame(); guard++) {
            if (this.hasUrgentQmInterrupt())
              break;
            if (ChatDialog.canContinue()) {
              await ChatDialog.continue();
              break;
            }
            await Execution.delayTicks(1);
            const cur = invCountById(1513);
            if (cur < mark) {
              mark = cur;
              idle = 0;
            } else {
              idle++;
            }
          }
          return;
        }
      }
    }

    // 2. Bank upstairs at Tree Gnome Stronghold bank when full (or need Knife for fletching)
    const needKnifeFromBank = wantFletch && !hasKnife && (this.cachedBankOnly.get(946) ?? 0) > 0;
    if (invFull() || needKnifeFromBank) {
      this.status = `banking Magic logs/bows at Gnome Stronghold (trip ${job.trips + 1})`;
      const prefBank = { name: "Tree Gnome Stronghold bank", tile: GNOME_MAGIC_TREES.bankTile };
      if (!await this.goToOpenBank(prefBank, job))
        return;

      const keep = [axe];
      if (wantFletch)
        keep.push("Knife");
      await safeDepositAllExcept(keep);
      if (wantFletch && invCountById(946) < 1) {
        if (bankCount(946) > 0)
          await safeWithdrawById(946, 1);
        else
          job.fletchLogs = false;
      }
      await this.closeBankAndSync();
      if (invFull())
        job.fails++;
      else {
        job.trips++;
        job.fails = 0;
      }
      return;
    }

    // 3. Enter Tree Gnome Stronghold gate if south of stronghold
    const here = localTile();
    if (here && here.z < 3384 && chebyshevDist(here, GNOME_MAGIC_TREES.gateTile) <= 12) {
      const gate = Locs.query().where((l) => l.id === GNOME_MAGIC_TREES.gateId || lcName(l.name) === "gate").withinOf(GNOME_MAGIC_TREES.gateTile, 6).nearest();
      if (gate) {
        this.status = "opening Gnome Stronghold gate";
        await gate.interact("Open");
        await Execution.delayUntil(() => (localTile()?.z ?? 0) >= 3384 || ChatDialog.isOpen(), 4500);
        while (ChatDialog.canContinue()) {
          await ChatDialog.continue();
          await Execution.delayTicks(2);
        }
        return;
      }
    }

    // 4. Find the nearest standing Magic tree across Stronghold (avoiding Ents)
    const entTiles = nearbyEntTiles(here, 25);
    const notEnt = (loc) => {
      if (!entTiles.length)
        return true;
      const lt = loc.tile();
      return !entTiles.some((et) => chebyshevDist(et, lt) <= 1);
    };

    const stands = GNOME_MAGIC_TREES.stands;
    const curIdx = job.standIdx % stands.length;
    const curGroveKey = `gnome_magic:${curIdx}`;
    if (this.meshShouldYieldSpot(curGroveKey)) {
      const peersHere = this.meshPeerCountAtSpot(curGroveKey);
      const alts = stands
        .map((_, idx) => {
          const k = `gnome_magic:${idx}`;
          return { idx, peers: this.meshPeerCountAtSpot(k), tb: this.meshSpotTieBreak(k) };
        })
        .filter((c) => c.idx !== curIdx && c.peers < peersHere)
        .sort((a, b) => a.peers - b.peers || a.tb - b.tb);
      if (alts.length > 0) {
        job.standIdx = alts[0].idx;
        this.mesh.spotAvoids++;
        this.mesh.lastYieldAt = Date.now();
        this.meshClaimSpot(`gnome_magic:${job.standIdx}`);
        this.log(`mesh spread: yielding ${stands[curIdx].label} to peer -> moving to ${stands[job.standIdx].label}`);
        this.status = `spreading to ${stands[job.standIdx].label} (mesh)`;
        return;
      }
    }
    const curStand = stands[job.standIdx % stands.length];

    const chopActionOf = (loc) => {
      const acts = loc?.actions() ?? [];
      return acts.find((a) => /chop/i.test(String(a ?? ""))) ?? null;
    };
    const isLiveMagicTree = (loc) => {
      const nm = lcName(loc?.name);
      if (!nm.includes("magic") || !nm.includes("tree") || nm.includes("stump"))
        return false;
      return chopActionOf(loc) !== null && notEnt(loc);
    };

    // Check if any Magic tree is already loaded nearby on plane 0
    let tree = (here?.level ?? 0) === 0
      ? Locs.query().within(28).where(isLiveMagicTree).nearest()
      : null;

    if (!tree) {
      if (!isWithinTile(curStand.tile, 10)) {
        this.status = `walking to ${curStand.label}`;
        if (!await this.safeWalkNear(curStand.tile, 3, curStand.label))
          job.fails++;
        return;
      }
      tree = Locs.query().withinOf(curStand.tile, 16).where(isLiveMagicTree).nearest();
      if (!tree) {
        // Rotate to the least-crowded alternate Stronghold Magic tree grove
        if (this.isMeshEnabled()) {
          const curI = job.standIdx % stands.length;
          const ranked = stands
            .map((_, idx) => {
              const k = `gnome_magic:${idx}`;
              return { idx, peers: this.meshPeerCountAtSpot(k), tb: this.meshSpotTieBreak(k) };
            })
            .filter((c) => c.idx !== curI)
            .sort((a, b) => a.peers - b.peers || a.tb - b.tb);
          job.standIdx = ranked.length ? ranked[0].idx : (job.standIdx + 1) % stands.length;
        } else {
          job.standIdx = (job.standIdx + 1) % stands.length;
        }
        this.meshClaimSpot(`gnome_magic:${job.standIdx}`);
        this.status = `all Magic trees down here — rotating to ${stands[job.standIdx].label}`;
        await Execution.delayTicks(2);
        return;
      }
    }

    const chopOp = chopActionOf(tree) ?? "Chop down";
    this.status = `chopping Magic tree (${invCountById(1513)} logs in pack)`;
    const beforeXp = Skills.xp("woodcutting");
    const beforeUsed = invUsed();
    if (!await tree.interact(chopOp)) {
      job.fails++;
      await Execution.delayTicks(2);
      return;
    }
    await Execution.delayUntil(() => invUsed() > beforeUsed || Skills.xp("woodcutting") > beforeXp || invFull(), 8000);
    if (invUsed() > beforeUsed || Skills.xp("woodcutting") > beforeXp)
      job.fails = 0;
  }
};
