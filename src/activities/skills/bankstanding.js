// src/activities/skills/bankstanding.js: Tanning, spinning and recipe training
import { Bank, ChatDialog, Execution, Game, GroundItems, Inventory, Locs, Npcs, Skills } from "@rs2b0t/api";
import { bankCoins, bankCount, canReachTile, interactReachable, invCoins, invCountById, isWithinTile, localTile, openBlockingDoor, planarDist, safeDepositAllExcept, safeWithdrawById, safeWithdrawByName, rethrowStop } from "../../core/abiHelpers.js";
import { TRAIN_TOOLS, itemName, lcName, n } from "../../data/items.js";

export const bankstandingMethods = {
  // ---- Hide Tanning Runner ----------------------------------------------------------------------
  async runTanJob() {
    const job = this.activeJob;
    if (!job)
      return;
    const { tan, tanner } = job;

    if (job.fails >= 4 || !this.canTravelTo(tanner.tile)) {
      if (job.fails >= 4) {
        this.log(`tanning: ${tanner.label} failed ${job.fails} times - resetting job`);
        this.noteGivenUp?.(`failed ${job.fails} times`);
      }
      this.activeJob = null;
      this.focus = null;
      this.needsReaudit = true;
      return;
    }

    const rawHeld = invCountById(tan.rawId);
    const coinsHeld = invCoins();

    // 1. Need hides or coins -> bank at the nearest usable bank (or tanner's paired bank)
    if (rawHeld === 0 || coinsHeld < tan.cost) {
      this.status = `banking for tanning (${itemName(tan.rawId)})`;
      const prefBank = tanner.bankTile ? { name: `${tanner.label} bank`, tile: tanner.bankTile } : null;
      if (!await this.goToOpenBank(prefBank))
        return;

      await safeDepositAllExcept([]);
      const availHides = this.unreservedBankCount(tan.rawId);
      const drawHides = Math.min(availHides, 27);
      const totalCoins = bankCoins();
      const affordableHides = Math.min(drawHides, Math.floor(totalCoins / Math.max(1, tan.cost)));
      if (affordableHides < 1) {
        this.log(`tanning finished for ${itemName(tan.rawId)} (banked hides=${availHides}, gp=${n(totalCoins)})`);
        await this.closeBankAndSync();
        this.activeJob = null;
        this.focus = { skill: "crafting", mode: "bank" };
        this.needsReaudit = true;
        return;
      }
      const exactFee = affordableHides * tan.cost;
      if (exactFee > 0 && !await safeWithdrawByName("Coins", exactFee)) {
        await this.closeBankAndSync();
        job.fails++;
        return;
      }
      if (affordableHides < 1 || !await safeWithdrawById(tan.rawId, affordableHides)) {
        await this.closeBankAndSync();
        job.fails++;
        return;
      }
      await this.closeBankAndSync();
      return;
    }

    // 2. Walk to the tanner NPC
    if (!isWithinTile(tanner.tile, 6)) {
      this.status = `walking to ${tanner.label}`;
      if (!await this.safeWalkNear(tanner.tile, 2, tanner.label)) {
        this.activeJob = null;
        this.focus = null;
        this.needsReaudit = true;
      }
      return;
    }

    // 3. Interact with the tanner & handle Main Make Panel, Make Menu, or Classic Dialogue
    this.status = `tanning ${rawHeld} x ${itemName(tan.rawId)} -> ${tan.label}`;
    const before = invCountById(tan.rawId);

    const trySelectTanPanelOrMenu = async () => {
      if (ChatDialog.isMainMakePanel()) {
        for (const key of tan.panelMatch) {
          try {
            if (await ChatDialog.makeFromPanelMax(key) || await ChatDialog.makeFromPanel(key)) {
              await Execution.delayUntil(() => invCountById(tan.rawId) < before, 3500);
              if (invCountById(tan.rawId) < before)
                return true;
            }
          } catch (err) { rethrowStop(err); this.recordError("bankstanding:runTanJob", err); }
        }
      }
      if (ChatDialog.isMakeMenu()) {
        const products = ChatDialog.makeProducts();
        for (const key of tan.panelMatch) {
          const hit = products.find((p) => lcName(p).includes(key));
          if (hit) {
            await ChatDialog.makeX(hit, 28) || await ChatDialog.make(hit);
            await Execution.delayUntil(() => invCountById(tan.rawId) < before, 3500);
            if (invCountById(tan.rawId) < before)
              return true;
          }
        }
      }
      return false;
    };

    if (!ChatDialog.isOpen() && !ChatDialog.isMainMakePanel() && !ChatDialog.isMakeMenu()) {
      const npc = Npcs.query().name(tanner.npc).withinOf(tanner.tile, 10).nearest();
      if (!npc) {
        job.fails++;
        await Execution.delayTicks(4);
        return;
      }
      const interacted = await interactReachable(npc, ["Trade", "Tan", "Talk-to"], {
        bot: this,
        walkTimeoutMs: 6000,
        onError: (err) => this.recordError("bankstanding:runTanJob", err)
      });
      if (!interacted) {
        job.fails++;
        await Execution.delayTicks(3);
        return;
      }
      await Execution.delayUntil(() => ChatDialog.isMainMakePanel() || ChatDialog.isMakeMenu() || ChatDialog.isOpen() || invCountById(tan.rawId) < before, 4500);
    }

    if (await trySelectTanPanelOrMenu()) {
      this.log(`tanned ${before - invCountById(tan.rawId)} x ${itemName(tan.rawId)} -> ${tan.label}`);
      job.fails = 0;
      job.trips++;
      return;
    }

    // Step through classic Tanner dialogue if opened via Talk-to
    for (let step = 0; step < 8 && invCountById(tan.rawId) === before; step++) {
      if (await trySelectTanPanelOrMenu())
        break;
      if (ChatDialog.canContinue()) {
        await ChatDialog.continue();
        await Execution.delayTicks(2);
        continue;
      }
      const opts = ChatDialog.options();
      if (opts.length > 0) {
        const wanted = [...tan.dialogMatch, "yes", "leather", "buy some leather", "tan"];
        const pick = opts.find((o) => wanted.some((w) => lcName(o).includes(w)));
        if (pick) {
          await ChatDialog.chooseOption(pick);
          await Execution.delayTicks(2);
          continue;
        }
      }
      break;
    }

    if (invCountById(tan.rawId) < before) {
      this.log(`tanned ${before - invCountById(tan.rawId)} x ${itemName(tan.rawId)} -> ${tan.label}`);
      job.fails = 0;
      job.trips++;
    } else {
      job.fails++;
      this.log(`tanning ${itemName(tan.rawId)} at ${tanner.label} did not convert hides (${job.fails}/4)`);
      await Execution.delayTicks(3);
    }
  },

  // ---- Banked Flax / Wool Spinning Runner -------------------------------------------------------
  async runBankSpinJob() {
    const job = this.activeJob;
    if (!job)
      return;
    const { rawId, outId, wheel } = job;

    const spinGoalHit = this.checkJobSkillGoal(job, job.skill ?? "crafting");
    if (spinGoalHit) {
      this.completeSkillGoal(spinGoalHit, "bank_spin");
      this.activeJob = null;
      this.needsReaudit = true;
      return;
    }
    if (job.fails >= 4 || !this.canTravelTo(wheel.tile)) {
      if (job.fails >= 4) {
        this.log(`spinning: ${wheel.label} failed ${job.fails} times - resetting job`);
        this.noteGivenUp?.(`failed ${job.fails} times`);
      }
      this.activeJob = null;
      this.focus = null;
      this.clearLockedTask();
      this.needsReaudit = true;
      return;
    }

    const rawHeld = invCountById(rawId);
    if (rawHeld === 0) {
      this.status = `banking for ${job.recipe.name}`;
      const prefBank = wheel.bankTile ? { name: `${wheel.label} bank`, tile: wheel.bankTile } : null;
      if (!await this.goToOpenBank(prefBank))
        return;
      await safeDepositAllExcept([]);
      const avail = this.unreservedBankCount(rawId);
      if (avail < 1 || !await safeWithdrawById(rawId, Math.min(avail, 28))) {
        await this.closeBankAndSync();
        this.activeJob = null;
        this.focus = null;
        this.needsReaudit = true;
        return;
      }
      await this.closeBankAndSync();
      return;
    }

    this.status = `spinning ${rawHeld} x ${itemName(rawId)} at ${wheel.label}`;
    if (!isWithinTile(wheel.tile, 5)) {
      await this.safeWalkNear(wheel.tile, 2, wheel.label);
      return;
    }

    const outName = itemName(outId);
    const waitSpin = async () => {
      let mark = invCountById(rawId);
      for (let guard = 0, idle = 0; guard < 200 && idle < 8 && mark > 0 && Game.ingame(); guard++) {
        if (this.hasUrgentQmInterrupt())
          break;
        if (ChatDialog.canContinue()) {
          await ChatDialog.continue();
          break;
        }
        await Execution.delayTicks(1);
        const nowRaw = invCountById(rawId);
        if (nowRaw < mark) {
          mark = nowRaw;
          idle = 0;
        } else {
          idle++;
        }
      }
    };

    const before = invCountById(rawId);
    if (ChatDialog.isMakeMenu()) {
      await ChatDialog.makeX(outName, 28) || await ChatDialog.make(outName);
      await waitSpin();
    } else if (ChatDialog.isMainMakePanel()) {
      await ChatDialog.makeFromPanelMax(outName) || await ChatDialog.makeFromPanel(outName);
      await waitSpin();
    } else {
      const wheelLoc = Locs.query().name("Spinning wheel").within(6).nearest();
      if (!wheelLoc) {
        job.fails++;
        await Execution.delayTicks(3);
        return;
      }
      const wt = wheelLoc.tile?.();
      if (wt && !canReachTile(wt))
        await openBlockingDoor(wt, { bot: this, radius: 6 });
      const rawItem = Inventory.items().find((i) => i.id === rawId);
      if (rawItem && typeof rawItem.useOn === "function")
        await rawItem.useOn(wheelLoc);
      else
        await interactReachable(wheelLoc, ["Spin"], { bot: this, walkTimeoutMs: 6000 });
      await Execution.delayUntil(() => ChatDialog.isMakeMenu() || ChatDialog.isMainMakePanel() || ChatDialog.canContinue() || invCountById(rawId) < before, 4000);
      if (ChatDialog.isMakeMenu()) {
        await ChatDialog.makeX(outName, 28) || await ChatDialog.make(outName);
        await waitSpin();
      } else if (ChatDialog.isMainMakePanel()) {
        await ChatDialog.makeFromPanelMax(outName) || await ChatDialog.makeFromPanel(outName);
        await waitSpin();
      } else if (invCountById(rawId) < before) {
        // 2004 r289 Spinning wheel has no Spin-X menu: immediately loop 1-by-1 without outer-tick stalls!
        let misses = 0;
        for (let step = 0; step < 28 && invCountById(rawId) > 0 && Game.ingame(); step++) {
          if (this.hasUrgentQmInterrupt())
            break;
          if (ChatDialog.canContinue()) {
            await ChatDialog.continue();
            await Execution.delayTicks(1);
          }
          const nextRaw = Inventory.items().find((i) => i && i.id === rawId);
          const curWheel = Locs.query().name("Spinning wheel").within(6).nearest();
          if (!nextRaw || !curWheel)
            break;
          const stepBefore = invCountById(rawId);
          if (typeof nextRaw.useOn === "function")
            await nextRaw.useOn(curWheel);
          else
            await curWheel.interact("Spin");
          await Execution.delayUntil(() => invCountById(rawId) < stepBefore || ChatDialog.isMakeMenu() || ChatDialog.isMainMakePanel() || ChatDialog.canContinue(), 4000);
          if (ChatDialog.isMakeMenu() || ChatDialog.isMainMakePanel())
            break;
          if (invCountById(rawId) < stepBefore) {
            misses = 0;
          } else if (++misses >= 2) {
            break;
          }
        }
      }
    }

    if (invCountById(rawId) < before) {
      job.fails = 0;
      if (invCountById(rawId) === 0)
        job.trips++;
    } else {
      job.fails++;
    }
  },

  endTrainJob(job, reason) {
    if (job && job.stuck >= 3 && job.skill) {
      this.log(`training ${job.skill} made no progress - resetting job`);
    } else if (reason) {
      this.log(reason);
    }
    this.activeJob = null;
    this.clearLockedTask();
    this.needsReaudit = true;
  },

  async runTrainJob() {
    const job = this.activeJob;
    if (!job)
      return;
    const trainGoalHit = this.checkJobSkillGoal(job, job.skill);
    if (trainGoalHit) {
      this.completeSkillGoal(trainGoalHit, job.recipe?.name ?? "train");
      this.endTrainJob(job, null);
      return;
    }
    if (job.stuck >= 3 || job.exhausted) {
      this.endTrainJob(job, job.exhausted ? `training ${job.skill}: ${job.exhausted}` : null);
      return;
    }

    const step = job.steps[job.stepIdx];
    const ready = step.kind === "cook" ? this.heldCookableRaw(step.a)[0]?.id === step.a : step.kind === "interact"
      ? invCountById(step.a) > 0
      : invCountById(step.a) > 0 && invCountById(step.b) > 0;
    if (ready) {
      await this.trainBatch(job, step);
      return;
    }
    if (job.stepIdx + 1 < job.steps.length) {
      job.stepIdx++;
      return;
    }
    job.stepIdx = 0;
    await this.trainRestock(job);
  },

  async tryPickupGroundTool(id, spawn) {
    if (!spawn || !this.canTravelTo(spawn.tile))
      return false;
    if (this.mustAskQm?.()) {
      this.askQm(id, 1, spawn.name);
      return false;
    }
    this.status = `picking up free ${spawn.name} (${spawn.label})`;
    this.log(`missing ${spawn.name} in bank - picking up free spawn at ${spawn.label}`);
    if (!isWithinTile(spawn.tile, 6) || !canReachTile(spawn.tile)) {
      if (!await this.safeWalkNear(spawn.tile, 2, spawn.label))
        return false;
    }
    const before = invCountById(id);
    for (let attempt = 0; attempt < 6 && invCountById(id) <= before; attempt++) {
      const gi = GroundItems.query()
        .withinOf(spawn.tile, 6)
        .where((g) => g.id === id || lcName(g.name) === lcName(spawn.name))
        .nearest();
      if (gi) {
        await gi.interact("Take");
        await Execution.delayUntil(() => invCountById(id) > before, 3000);
        if (invCountById(id) > before) {
          this.log(`picked up free ${spawn.name} from ${spawn.label}`);
          return true;
        }
      } else {
        await Execution.delayTicks(4);
      }
    }
    if (invCountById(id) > before)
      return true;
    if (this.activeJob?.type !== "pickup") // a pickup job counts its own tries
      this.noteSourceFailed(spawn, id, "nothing to pick up");
    return false;
  },

  async trainRestock(job) {
    this.status = `banking for ${job.recipe.name}`;
    if (!await this.goToOpenBank())
      return;

    const toolNames = job.tools.map((id) => TRAIN_TOOLS[id]).filter(Boolean);
    await safeDepositAllExcept(toolNames);
    for (const id of job.tools) {
      const wantQty = id === 1734 ? 50 : 1;
      const minHeld = id === 1734 ? Math.max(1, Math.ceil(job.sets / 3)) : 1;
      if (invCountById(id) < minHeld) {
        const avail = bankCount(id);
        const draw = Math.min(avail, wantQty);
        if (draw < 1 || !await safeWithdrawById(id, draw)) {
          const groundSpawn = this.resolveGroundSpawn(id);
          const shopSource = this.shopFirst(id) ? this.resolveShopSource(id) : null;
          const here = localTile();
          const shopIsCloser = !!(
            shopSource
            && groundSpawn
            && this.coins >= (shopSource.approxCost ?? 5) + 10
            && planarDist(here, shopSource.tile) + 20 < planarDist(here, groundSpawn.tile)
          );
          if (groundSpawn && id !== 1734 && !shopIsCloser) {
            await this.closeBankAndSync();
            if (await this.tryPickupGroundTool(id, groundSpawn)) {
              return;
            }
          }
          if (Bank.isOpen()) {
            await this.closeBankAndSync();
          }
          if (shopSource && this.startSkillShopJob(id, wantQty, job.skill, `missing ${TRAIN_TOOLS[id]} for ${job.recipe.name}`))
            return;
          job.exhausted = `missing ${TRAIN_TOOLS[id]} in the bank`;
          if (this.isHubTradeEnabled())
            this.extraWanted.set(id, wantQty);
          return;
        }
      }
    }

    // Full sets only, limited by the scarcest ingredient in the bank (counted by exact server item ID).
    let sets = job.sets;
    for (const p of job.per) {
      const have = this.unreservedBankCount(p.id);
      sets = Math.min(sets, Math.floor(have / Math.max(1, Math.ceil(p.qty))));
    }
    if (sets < 1) {
      job.exhausted = "ran out of materials";
      await this.closeBankAndSync();
      return;
    }
    for (const p of job.per) {
      const qty = p.id === 1734 ? Math.max(1, Math.ceil(sets * p.qty)) : sets * p.qty;
      if (!await safeWithdrawById(p.id, qty)) {
        job.exhausted = `could not withdraw ${itemName(p.id)} (id ${p.id})`;
        await this.closeBankAndSync();
        return;
      }
    }
    await this.closeBankAndSync();
    job.trips++;
  },

  async trainBatch(job, step) {
    if (Bank.isOpen()) {
      await Bank.close();
      return;
    }
    const xp0 = Skills.xp(job.skill);
    const before = invCountById(step.watch);
    this.status = `${job.skill}: ${job.recipe.name} (${before} left)`;

    if (step.kind === "cook") {
      const cooked = await this.cookRaw(step.a, job.trips ? this.activeBankInfo?.tile : null);
      const progressed = Skills.xp(job.skill) > xp0 || invCountById(step.watch) < before;
      job.stuck = (cooked && progressed) ? 0 : job.stuck + 1;
      return;
    }

    const items = Inventory.items();
    const first = items.find((i) => i.id === step.a);
    if (!first) {
      job.stuck++;
      return;
    }

    if (step.kind === "interact") {
      await first.interact(step.op);
      await Execution.delayUntil(() => invCountById(step.watch) < before, 3000);
    } else {
      const target = items.findLast((i) => i.id === step.b);
      if (!target) {
        job.stuck++;
        return;
      }
      await first.useOn(target);
      let openedMenu = false;
      if (step.menu || step.panelName) {
        await Execution.delayUntil(() => ChatDialog.isMakeMenu() || ChatDialog.isMainMakePanel() || invCountById(step.watch) < before, 3500);
        if (ChatDialog.isMainMakePanel() && step.panelName) {
          openedMenu = true;
          const picked = await ChatDialog.makeFromPanelMax(step.panelName) || await ChatDialog.makeFromPanel(step.panelName);
          if (!picked) {
            job.stuck++;
            return;
          }
        } else if (ChatDialog.isMakeMenu()) {
          openedMenu = true;
          const products = ChatDialog.makeProducts();
          const match = products.find((p) => p.toLowerCase().replace(/[^a-z]/g, "").includes(step.menu));
          if (!match) {
            this.log(`make menu has no '${step.menu}' (menu: ${products.join(", ")}) - refusing to guess`);
            job.stuck = 3;
            return;
          }
          const picked = await ChatDialog.makeX(match, 28) || await ChatDialog.make(match);
          if (!picked) {
            job.stuck++;
            return;
          }
        }
      } else if (step.stackable) {
        // Stackable fletching (arrows/darts): handle either direct instant batch or make menu
        await Execution.delayUntil(() => ChatDialog.isMakeMenu() || invCountById(step.watch) < before, 2000);
        if (ChatDialog.isMakeMenu()) {
          openedMenu = true;
          const firstProd = ChatDialog.makeProducts()?.[0];
          if (firstProd)
            await ChatDialog.makeX(firstProd, 10) || await ChatDialog.make(firstProd);
        }
      } else {
        await Execution.delayUntil(() => ChatDialog.isMakeMenu() || invCountById(step.watch) < before || ChatDialog.canContinue(), 2500);
        if (ChatDialog.isMakeMenu()) {
          openedMenu = true;
          const firstProd = ChatDialog.makeProducts()?.[0];
          if (firstProd)
            await ChatDialog.makeX(firstProd, 28) || await ChatDialog.make(firstProd);
        }
      }

      if (openedMenu) {
        let mark = invCountById(step.watch);
        let idle = 0;
        for (let guard = 0; guard < 300 && idle < 6; guard++) {
          if (this.hasUrgentQmInterrupt())
            break;
          if (ChatDialog.canContinue()) {
            await ChatDialog.continue();
            break;
          }
          if (ChatDialog.isMakeMenu() || invCountById(step.a) < 1 || invCountById(step.b) < 1)
            break;
          await Execution.delayTicks(1);
          const now = invCountById(step.watch);
          if (now < mark) {
            mark = now;
            idle = 0;
          } else {
            idle++;
          }
        }
      } else if (!step.stackable && invCountById(step.watch) < before) {
        // 2004 direct 1-by-1 combine (bow stringing, hardleather, gem cutting, amulet stringing, potion mixing):
        // burst through remaining pairs in pack with zero 6-tick idle stalls!
        let misses = 0;
        for (let burst = 0; burst < 27 && Game.ingame(); burst++) {
          if (this.hasUrgentQmInterrupt())
            break;
          if (ChatDialog.canContinue()) {
            await ChatDialog.continue();
            await Execution.delayTicks(1);
          }
          if (ChatDialog.isMakeMenu() || ChatDialog.isMainMakePanel())
            break;
          const liveItems = Inventory.items();
          const nextA = liveItems.find((i) => i && i.id === step.a);
          const nextB = liveItems.findLast((i) => i && i.id === step.b);
          if (!nextA || !nextB || (step.a === step.b && invCountById(step.a) < 2))
            break;
          const stepBefore = invCountById(step.watch);
          await nextA.useOn(nextB);
          await Execution.delayUntil(() => invCountById(step.watch) < stepBefore || ChatDialog.isMakeMenu() || ChatDialog.canContinue(), 2500);
          if (ChatDialog.isMakeMenu())
            break;
          if (invCountById(step.watch) < stepBefore) {
            misses = 0;
          } else if (++misses >= 2) {
            break;
          }
        }
      }
    }
    if (ChatDialog.canContinue())
      await ChatDialog.continue();

    const progressed = Skills.xp(job.skill) > xp0 || invCountById(step.watch) < before;
    job.stuck = progressed ? 0 : job.stuck + 1;
  }
};
