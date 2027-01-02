// src/activities/skills/smithing.js: Smelting, Superheat Item and anvil smithing
import { Bank, ChatDialog, Equipment, Execution, Game, Inventory, Locs, Skills } from "@rs2b0t/api";
import { bankCount, invCountById, invUsed, isAtReachableTile, isWithinTile, localTile, planarDist, safeDepositAllExcept, safeWithdrawById, rethrowStop } from "../../core/abiHelpers.js";
import { GAUNTLETS, itemName, lcName } from "../../data/items.js";
import { ANVIL_PRODUCTS, SUPERHEAT_SPELL } from "../../data/recipes.js";

export const smithingMethods = {
  // ---- Smithing: Furnace Smelting Runner (ALL ores + Gold bar pipeline) -------------------------
  async runSmeltJob() {
    const job = this.activeJob;
    if (!job)
      return;
    const { smelt, furnace } = job;

    const smeltGoalHit = this.checkJobSkillGoal(job, "smithing");
    if (smeltGoalHit) {
      this.completeSkillGoal(smeltGoalHit, "smelt");
      this.activeJob = null;
      this.needsReaudit = true;
      return;
    }
    if (job.fails >= 4 || !this.canTravelTo(furnace.tile)) {
      if (job.fails >= 4) {
        this.log(`smelting: ${furnace.label} failed ${job.fails} times - resetting job`);
        this.noteGivenUp?.(`failed ${job.fails} times`);
      }
      this.activeJob = null;
      this.focus = null;
      this.clearLockedTask();
      this.needsReaudit = true;
      return;
    }

    const haveAllInputs = smelt.inputs.every((inp) => invCountById(inp.id) >= inp.qty);
    if (!haveAllInputs) {
      this.status = `banking to smelt ${smelt.name}`;
      const prefBank = furnace.bankTile ? { name: `${furnace.label} bank`, tile: furnace.bankTile } : null;
      if (!await this.goToOpenBank(prefBank))
        return;

      await safeDepositAllExcept([]);
      // Auto-equip Goldsmith gauntlets (776) for Gold or Ring of forging (2568) for Iron if owned in bank!
      let equipName = null;
      if (smelt.equipsGauntlets && !Equipment.contains("Goldsmith gauntlets") && !Equipment.contains("Goldsmith gauntlet")) {
        if (bankCount(GAUNTLETS) > 0 && await safeWithdrawById(GAUNTLETS, 1))
          equipName = Inventory.items().find((i) => i.id === GAUNTLETS)?.name ?? null;
      }
      if (smelt.equipsForgingRing && !Equipment.contains("Ring of forging")) {
        if (bankCount(2568) > 0 && await safeWithdrawById(2568, 1))
          equipName = Inventory.items().find((i) => i.id === 2568)?.name ?? null;
      }

      const freeSlots = Math.max(0, 28 - invUsed());
      const slotsPerSet = smelt.inputs.reduce((s, inp) => s + inp.qty, 0);
      let sets = Math.floor(freeSlots / Math.max(1, slotsPerSet));
      for (const inp of smelt.inputs)
        sets = Math.min(sets, Math.floor(this.unreservedBankCount(inp.id) / inp.qty));

      if (sets < 1) {
        const primaryLeft = this.unreservedBankCount(smelt.primaryOre);
        const coalLeft = this.unreservedBankCount(453);
        if (smelt.key === "steel" && primaryLeft < 1)
          this.steelRunActive = false;
        if (smelt.coalPerBar > 0 && primaryLeft > 0 && coalLeft < smelt.coalPerBar) {
          if (smelt.key === "steel")
            this.steelRunActive = true;
          this.log(`smelting ${smelt.name}: out of Coal (${coalLeft} left, ${primaryLeft} ${itemName(smelt.primaryOre)} left) - switching to mine more Coal`);
        } else {
          this.log(`smelting finished for ${smelt.name} - re-auditing next ore / jewelry`);
        }
        await this.closeBankAndSync();
        this.activeJob = null;
        this.focus = null;
        this.needsReaudit = true;
        return;
      }

      for (const inp of smelt.inputs) {
        if (!await safeWithdrawById(inp.id, sets * inp.qty)) {
          await this.closeBankAndSync();
          job.fails++;
          return;
        }
      }
      await this.closeBankAndSync();
      if (equipName) {
        if (await Equipment.equip(equipName))
          this.log(`smelting: equipped ${equipName}`);
      }
      return;
    }

    if (!isAtReachableTile(furnace.tile, 2)) {
      this.status = `walking to ${furnace.label}`;
      if (!await this.safeWalkNear(furnace.tile, 1, furnace.label)) {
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

    this.status = `smelting ${smelt.name} (${invCountById(smelt.primaryOre)} ore left)`;
    const beforePrimary = invCountById(smelt.primaryOre);
    const xp0 = Skills.xp("smithing");

    if (!ChatDialog.isMakeMenu() && !ChatDialog.isMainMakePanel()) {
      const furnaceLoc = Locs.query().name("Furnace").withinOf(furnace.tile, 8).nearest();
      if (!furnaceLoc) {
        job.fails++;
        await Execution.delayTicks(3);
        return;
      }
      const oreItem = Inventory.items().find((i) => i.id === smelt.primaryOre);
      if (oreItem && typeof oreItem.useOn === "function")
        await oreItem.useOn(furnaceLoc);
      else
        await furnaceLoc.interact("Smelt");

      await Execution.delayUntil(() => ChatDialog.isMakeMenu() || ChatDialog.isMainMakePanel() || ChatDialog.canContinue() || invCountById(smelt.primaryOre) < beforePrimary, 6000);
      if (ChatDialog.canContinue() && !ChatDialog.isMakeMenu() && !ChatDialog.isMainMakePanel()) {
        await ChatDialog.continue();
        await Execution.delayTicks(1);
        return;
      }
    }

    let openedMenu = false;
    if (ChatDialog.isMakeMenu()) {
      openedMenu = true;
      const products = ChatDialog.makeProducts();
      const hit = products.find((p) => smelt.menuMatch.some((k) => lcName(p).includes(k))) ?? products[0];
      if (hit)
        await ChatDialog.makeX(hit, 28) || await ChatDialog.make(hit);
    } else if (ChatDialog.isMainMakePanel()) {
      openedMenu = true;
      for (const k of smelt.menuMatch) {
        if (await ChatDialog.makeFromPanelMax(k) || await ChatDialog.makeFromPanel(k))
          break;
      }
    }

    if (openedMenu) {
      let mark = invCountById(smelt.primaryOre);
      for (let guard = 0, idle = 0; guard < 240 && idle < 14 && mark > 0 && Game.ingame(); guard++) {
        if (this.hasUrgentQmInterrupt())
          break;
        if (ChatDialog.canContinue()) {
          await ChatDialog.continue();
          break;
        }
        if (!smelt.inputs.every((inp) => invCountById(inp.id) >= inp.qty))
          break;
        await Execution.delayTicks(1);
        const nowPrimary = invCountById(smelt.primaryOre);
        if (nowPrimary < mark) {
          mark = nowPrimary;
          idle = 0;
        } else {
          idle++;
        }
      }
    } else if (invCountById(smelt.primaryOre) < beforePrimary || Skills.xp("smithing") > xp0) {
      // 2004 r289 ore-on-furnace smelts 1 bar directly with no Smelt-X menu: immediately loop 1-by-1 with zero 14-tick stalls!
      let misses = 0;
      for (let step = 0; step < 28 && Game.ingame(); step++) {
        if (this.hasUrgentQmInterrupt())
          break;
        if (ChatDialog.canContinue()) {
          await ChatDialog.continue();
          await Execution.delayTicks(1);
        }
        if (!smelt.inputs.every((inp) => invCountById(inp.id) >= inp.qty))
          break;
        const nextOre = Inventory.items().find((i) => i && i.id === smelt.primaryOre);
        const curFurnace = Locs.query().name("Furnace").withinOf(furnace.tile, 8).nearest();
        if (!nextOre || !curFurnace)
          break;
        const stepBefore = invCountById(smelt.primaryOre);
        await nextOre.useOn(curFurnace);
        await Execution.delayUntil(() => invCountById(smelt.primaryOre) < stepBefore || ChatDialog.isMakeMenu() || ChatDialog.isMainMakePanel() || ChatDialog.canContinue(), 5000);
        if (ChatDialog.isMakeMenu() || ChatDialog.isMainMakePanel())
          break;
        if (invCountById(smelt.primaryOre) < stepBefore) {
          misses = 0;
        } else if (++misses >= 2) {
          break;
        }
      }
    }

    if (invCountById(smelt.primaryOre) < beforePrimary || Skills.xp("smithing") > xp0) {
      job.fails = 0;
      if (smelt.key === "steel")
        this.steelRunActive = true;
      if (!smelt.inputs.every((inp) => invCountById(inp.id) >= inp.qty))
        job.trips++;
    } else {
      job.fails++;
    }
  },

  // ---- Smithing: Superheat Item Bankstanding Runner (Prioritized Smithing + 53 Magic XP) --------
  async castSuperheatOnItem(item) {
    const cached = this.resolvedSpellNames.get("superheat");
    const names = cached ? [cached, ...SUPERHEAT_SPELL.spellNames.filter((s) => s !== cached)] : SUPERHEAT_SPELL.spellNames;
    for (const nm of names) {
      try {
        if (await Game.castOnItem(nm, item)) {
          this.resolvedSpellNames.set("superheat", nm);
          return true;
        }
      } catch (err) { rethrowStop(err); this.recordError("smithing:castSuperheatOnItem", err); }
    }
    return false;
  },

  async runSuperheatJob() {
    const job = this.activeJob;
    if (!job || !job.smelt)
      return;
    const smelt = job.smelt;

    const shGoalHit = this.checkJobSkillGoal(job, "smithing");
    if (shGoalHit) {
      this.completeSkillGoal(shGoalHit, "superheat");
      this.activeJob = null;
      this.needsReaudit = true;
      return;
    }
    if (job.fails >= 4) {
      this.log(`superheat: ${smelt.name} failed ${job.fails} times - resetting job`);
      this.noteGivenUp?.(`failed ${job.fails} times`);
      this.activeJob = null;
      this.focus = null;
      this.clearLockedTask();
      this.needsReaudit = true;
      return;
    }

    const haveAllInputs = smelt.inputs.every((inp) => invCountById(inp.id) >= inp.qty);
    const hasFireNow = Equipment.contains("Staff of fire") || invCountById(554) >= 4;
    const hasRunesNow = invCountById(561) >= 1 && hasFireNow;

    if (!haveAllInputs || !hasRunesNow) {
      this.status = `banking to Superheat ${smelt.name}`;
      if (!await this.goToOpenBank())
        return;

      await safeDepositAllExcept(["Nature rune", "Fire rune"]);
      this.captureOpenBankSnapshot();

      const freshPick = this.pickSuperheatJob();
      if (!freshPick || freshPick.needCoal) {
        if (freshPick?.needCoal)
          this.log(`superheat: out of Coal for ${freshPick.smelt.name} - switching to mine more Coal`);
        else
          this.log("superheat finished - out of ores or runes; re-auditing next task");
        await Bank.close();
        this.syncLiveStockFromCache();
        this.activeJob = null;
        this.focus = null;
        this.needsReaudit = true;
        return;
      }
      job.smelt = freshPick.smelt;
      const curSmelt = job.smelt;
      if (curSmelt.key === "steel")
        this.steelRunActive = true;

      // Equip Staff of fire (1387) and Goldsmith gauntlets (776) if owned
      const equipAfterClose = [];
      let haveStaff = Equipment.contains("Staff of fire");
      if (!haveStaff && (invCountById(1387) > 0 || (bankCount(1387) > 0 && await safeWithdrawById(1387, 1)))) {
        const nm = Inventory.items().find((i) => i.id === 1387)?.name ?? "Staff of fire";
        equipAfterClose.push(nm);
        haveStaff = true;
      }
      if (curSmelt.equipsGauntlets && !Equipment.contains("Goldsmith gauntlets") && !Equipment.contains("Goldsmith gauntlet")) {
        if (invCountById(GAUNTLETS) > 0 || (bankCount(GAUNTLETS) > 0 && await safeWithdrawById(GAUNTLETS, 1))) {
          const nm = Inventory.items().find((i) => i.id === GAUNTLETS)?.name;
          if (nm)
            equipAfterClose.push(nm);
        }
      }

      // Compute max casts allowed by unreserved runes & inventory space
      const availNats = invCountById(561) + this.unreservedBankCount(561);
      const availFires = haveStaff ? 1e9 : (invCountById(554) + this.unreservedBankCount(554));
      let maxCasts = Math.min(availNats, Math.floor(availFires / 4));
      const slotsForRunes = (invCountById(561) > 0 ? 0 : 1) + (haveStaff || invCountById(554) > 0 ? 0 : 1);
      const freeSlots = Math.max(0, 28 - invUsed() - slotsForRunes);
      const slotsPerSet = curSmelt.inputs.reduce((s, inp) => s + inp.qty, 0);
      let sets = Math.min(Math.floor(freeSlots / Math.max(1, slotsPerSet)), maxCasts);
      for (const inp of curSmelt.inputs)
        sets = Math.min(sets, Math.floor(this.unreservedBankCount(inp.id) / inp.qty));

      if (sets < 1) {
        this.log(`superheat: cannot withdraw a full cast for ${curSmelt.name} (nats=${availNats}) - re-auditing`);
        await this.closeBankAndSync();
        this.activeJob = null;
        this.focus = null;
        this.needsReaudit = true;
        return;
      }

      const wantNats = Math.min(this.unreservedBankCount(561), Math.max(sets, 200) - invCountById(561));
      if (wantNats > 0)
        await safeWithdrawById(561, wantNats);
      if (!haveStaff) {
        const wantFires = Math.min(this.unreservedBankCount(554), Math.max(sets * 4, 800) - invCountById(554));
        if (wantFires > 0)
          await safeWithdrawById(554, wantFires);
      }

      for (const inp of curSmelt.inputs) {
        if (!await safeWithdrawById(inp.id, sets * inp.qty)) {
          await this.closeBankAndSync();
          job.fails++;
          return;
        }
      }
      await this.closeBankAndSync();
      for (const eqName of equipAfterClose) {
        if (await Equipment.equip(eqName))
          this.log(`superheat: equipped ${eqName}`);
      }
      return;
    }

    if (Bank.isOpen()) {
      await Bank.close();
      return;
    }

    const curSmelt = job.smelt;
    const beforePrimary = invCountById(curSmelt.primaryOre);
    const smithXp0 = Skills.xp("smithing");
    const magicXp0 = Skills.xp("magic");
    this.status = `Superheat Item: ${curSmelt.name} (${beforePrimary} ore left)`;
    const oreItem = Inventory.items().find((i) => i.id === curSmelt.primaryOre);
    if (!oreItem) {
      job.trips++;
      return;
    }

    const dispatched = await this.castSuperheatOnItem(oreItem);
    if (!dispatched) {
      job.fails++;
      this.log(`superheat: Game.castOnItem failed for Superheat Item (${job.fails}/4)`);
      await Execution.delayTicks(3);
      return;
    }

    await Execution.delayUntil(
      () => invCountById(curSmelt.primaryOre) < beforePrimary || Skills.xp("smithing") > smithXp0 || Skills.xp("magic") > magicXp0,
      3500
    );
    if (ChatDialog.canContinue())
      await ChatDialog.continue();

    if (invCountById(curSmelt.primaryOre) < beforePrimary || Skills.xp("smithing") > smithXp0 || Skills.xp("magic") > magicXp0) {
      job.fails = 0;
      if (!curSmelt.inputs.every((inp) => invCountById(inp.id) >= inp.qty))
        job.trips++;
    } else {
      job.fails++;
    }
  },

  // ---- Smithing: Anvil Smithing Runner (ALL metal bars) -----------------------------------------
  async runAnvilJob() {
    const job = this.activeJob;
    if (!job)
      return;
    const { tier, anvil } = job;

    const anvilGoalHit = this.checkJobSkillGoal(job, "smithing");
    if (anvilGoalHit) {
      this.completeSkillGoal(anvilGoalHit, "anvil");
      this.activeJob = null;
      this.needsReaudit = true;
      return;
    }
    if (job.fails >= 4 || !this.canTravelTo(anvil.tile)) {
      if (job.fails >= 4) {
        this.log(`anvil: ${anvil.label} failed ${job.fails} times - resetting job`);
        this.noteGivenUp?.(`failed ${job.fails} times`);
      }
      this.activeJob = null;
      this.focus = null;
      this.clearLockedTask();
      this.needsReaudit = true;
      return;
    }

    const smithLvl = Skills.level("smithing");
    const product = ANVIL_PRODUCTS.find((p) => smithLvl >= tier.baseLvl + p.offset && (invCountById(tier.barId) >= p.bars || (this.bankStock.get(tier.barId) ?? 0) >= p.bars))
      ?? job.product
      ?? ANVIL_PRODUCTS[ANVIL_PRODUCTS.length - 1];
    job.product = product;

    const barsHeld = invCountById(tier.barId);
    const hasHammer = invCountById(2347) > 0;
    if (!hasHammer || barsHeld < product.bars) {
      this.status = `banking for ${tier.label} bars`;
      const prefBank = anvil.bankTile ? { name: `${anvil.label} bank`, tile: anvil.bankTile } : null;
      if (!await this.goToOpenBank(prefBank))
        return;

      await safeDepositAllExcept(["Hammer"]);
      if (invCountById(2347) < 1) {
        if (bankCount(2347) < 1 || !await safeWithdrawById(2347, 1)) {
          const groundSpawn = this.resolveGroundSpawn(2347);
          const shopSource = this.shopFirst(2347) ? this.resolveShopSource(2347) : null;
          const here = localTile();
          const shopIsCloser = !!(shopSource && groundSpawn && this.coins >= 15 && planarDist(here, shopSource.tile) + 20 < planarDist(here, groundSpawn.tile));
          if (groundSpawn && !shopIsCloser) {
            await this.closeBankAndSync();
            if (await this.tryPickupGroundTool(2347, groundSpawn))
              return;
          }
          if (Bank.isOpen()) {
            await this.closeBankAndSync();
          }
          if (shopSource && this.startSkillShopJob(2347, 1, "smithing", "missing Hammer for anvil smithing"))
            return;
          if (this.isHubTradeEnabled())
            this.extraWanted.set(2347, 1);
          this.activeJob = null;
          this.focus = null;
          this.clearLockedTask();
          this.needsReaudit = true;
          return;
        }
      }

      const availBars = bankCount(tier.barId);
      const drawBars = Math.min(availBars, Math.max(0, 28 - invUsed()));
      if (drawBars < product.bars) {
        this.log(`anvil finished for ${tier.label} bars (${availBars} left)`);
        await this.closeBankAndSync();
        this.activeJob = null;
        this.focus = null;
        this.needsReaudit = true;
        return;
      }
      if (!await safeWithdrawById(tier.barId, drawBars)) {
        await this.closeBankAndSync();
        job.fails++;
        return;
      }
      await this.closeBankAndSync();
      return;
    }

    if (!isWithinTile(anvil.tile, 6)) {
      this.status = `walking to ${anvil.label}`;
      if (!await this.safeWalkNear(anvil.tile, 2, anvil.label)) {
        this.activeJob = null;
        this.focus = null;
        this.needsReaudit = true;
      }
      return;
    }

    this.status = `smithing ${tier.label} bars (${barsHeld} left)`;
    const anvilLoc = Locs.query().name("Anvil").withinOf(anvil.tile, 10).nearest();
    if (!anvilLoc) {
      job.fails++;
      await Execution.delayTicks(3);
      return;
    }

    const beforeBars = invCountById(tier.barId);
    const xp0 = Skills.xp("smithing");
    const barItem = Inventory.items().find((i) => i.id === tier.barId);
    if (!barItem) {
      job.fails++;
      return;
    }
    await barItem.useOn(anvilLoc);
    await Execution.delayUntil(() => ChatDialog.isMainMakePanel() || ChatDialog.isMakeMenu() || invCountById(tier.barId) < beforeBars, 4000);

    let openedMenu = false;
    if (ChatDialog.isMainMakePanel()) {
      openedMenu = true;
      const panelProds = ChatDialog.mainMakeProducts();
      let picked = false;
      for (const k of product.match) {
        if (await ChatDialog.makeFromPanelMax(k) || await ChatDialog.makeFromPanel(k)) {
          picked = true;
          break;
        }
      }
      if (!picked && panelProds.length) {
        const fallback = panelProds.find((p) => /dagger|sword|axe|helm|body|legs/i.test(p)) ?? panelProds[0];
        await ChatDialog.makeFromPanelMax(fallback) || await ChatDialog.makeFromPanel(fallback);
      }
    } else if (ChatDialog.isMakeMenu()) {
      openedMenu = true;
      const prods = ChatDialog.makeProducts();
      const hit = prods.find((p) => product.match.some((k) => lcName(p).includes(k))) ?? prods[0];
      if (hit)
        await ChatDialog.makeX(hit, 28) || await ChatDialog.make(hit);
    }

    if (openedMenu) {
      let mark = invCountById(tier.barId);
      for (let guard = 0, idle = 0; guard < 240 && idle < 8 && mark >= product.bars && Game.ingame(); guard++) {
        if (this.hasUrgentQmInterrupt())
          break;
        if (ChatDialog.canContinue()) {
          await ChatDialog.continue();
          break;
        }
        await Execution.delayTicks(1);
        const nowBars = invCountById(tier.barId);
        if (nowBars < mark) {
          mark = nowBars;
          idle = 0;
        } else {
          idle++;
        }
      }
    }

    if (invCountById(tier.barId) < beforeBars || Skills.xp("smithing") > xp0) {
      job.fails = 0;
      if (invCountById(tier.barId) < product.bars)
        job.trips++;
    } else {
      job.fails++;
    }
  }
};
