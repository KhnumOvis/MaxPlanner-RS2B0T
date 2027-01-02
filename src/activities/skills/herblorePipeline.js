// src/activities/skills/herblorePipeline.js: Skill-Scoped Herblore Vials, Brewable-Only Secondary Collector & Fast Potion Maker
import { Bank, ChatDialog, Equipment, Execution, GroundItems, Inventory, Locs, Shop, Skills } from "@rs2b0t/api";
import { bankCoins, bankCount, chebyshevDist, findShopStockEntry, invCoins, invCountById, invFree, invFull, isWithinTile, localTile, planarDist, safeDepositAllExcept, safeShopBuy, safeWithdrawById, safeWithdrawByName, waitForShopStock, rethrowStop } from "../../core/abiHelpers.js";
import { HERBLORE_DELEGATE_PAIRS, MAX_XP, lcName, n } from "../../data/items.js";
import { isQuestComplete } from "../../data/quests.js";
import { FALADOR_FOUNTAIN, HERBLORE_SECONDARY_SOURCES, NON_2004_SHOP_NPC_RE } from "../../data/world.js";

const SHOP_COIN_CAP = 5000;
const MIXES_PER_TICK = 5;
const POTION_BATCH = 14;

// The name of an ingredient that lies on the ground outside the Wilderness and can be collected in numbers, or "".
export function groundSecondaryName(id) {
  return HERBLORE_SECONDARY_SOURCES.find((s) => s.itemId === id && !s.wilderness && ["loot", "loot_process"].includes(s.mode))?.name ?? "";
}

export const herblorePipelineMethods = {
  herbloreSupplies(s) {
    const owns = (id) => (s.bankStock.get(id) ?? 0) >= 1;
    return {
      herbLvl: s.levels.herblore ?? 1,
      allowWildy: this.settings.bool("allowWilderness", false),
      hasShield: owns(1540) || Equipment.contains("Dragonfire shield"),
      hasDustyKey: owns(1590) || invCountById(1590) >= 1,
      hasPestle: owns(233) || invCountById(233) >= 1
    };
  },

  // ============================================================================
  // 1. Native Herblore Secondary Collector (replaces HerbloreSecondaries)
  // ============================================================================
  findSecondarySourceDef(secName) {
    const want = lcName(secName);
    const allowWildy = this.settings.bool("allowWilderness", false);
    const matches = HERBLORE_SECONDARY_SOURCES.filter((s) =>
      lcName(s.name) === want
      && (!s.shopNpc || !NON_2004_SHOP_NPC_RE.test(s.shopNpc))
      && (!s.wilderness || allowWildy)
    );
    if (!matches.length)
      return null;
    if (matches.length === 1)
      return matches[0];
    const here = localTile();
    const reachable = matches.filter((s) => !s.anchor || this.canTravelTo(s.anchor));
    const pool = reachable.length ? reachable : matches;
    if (here && pool.length > 1)
      pool.sort((a, b) => planarDist(here, a.anchor) - planarDist(here, b.anchor));
    return pool[0];
  },

  pickNativeHerbVialsPlan(snap = null) {
    if (!this.settings.bool("autoTrain", true) || this.isSkillDisabled("herblore"))
      return null;
    const s = snap ?? this.getSnapshot();
    if (!isQuestComplete(s.questMap.get("druidic ritual")) || (s.xp.herblore ?? 0) >= MAX_XP)
      return null;
    if (!this.canBuySkillSupplyNow(227, 14))
      return null;
    // Prefer filling already-owned empty vials at Falador fountain before buying new Vials of water
    if ((s.usableStock.get(229) ?? 0) >= 14 && this.canTravelTo(FALADOR_FOUNTAIN))
      return null;

    const { herbLvl, allowWildy, hasShield, hasDustyKey, hasPestle } = this.herbloreSupplies(s);
    const waterHave = s.usableStock.get(227) ?? 0;

    let totalCleanFinishable = 0;
    const countedHerbs = new Set();
    for (const pair of HERBLORE_DELEGATE_PAIRS) {
      if (herbLvl < pair.level || countedHerbs.has(pair.herbId))
        continue;
      const cleanHave = s.usableStock.get(pair.herbId) ?? 0;
      if (cleanHave < 14)
        continue;
      const secHave = s.usableStock.get(pair.secId) ?? 0;
      let canFinish = secHave >= 14;
      if (!canFinish && pair.gatherable) {
        const def = this.findSecondarySourceDef(pair.secName);
        if (def
          && !((pair.wilderness || def.wilderness) && !allowWildy)
          && !((pair.needsShield || def.needShield) && !hasShield)
          && !(def.keyId && !hasDustyKey)
          && !((pair.needsFood || def.takeFood) && s.foodCount < 8)
          && !(pair.requiresBankItem && (s.usableStock.get(pair.requiresBankItem) ?? 0) < 10)
          && !((def.mode === "bank_grind" || def.mode === "buy_grind") && !hasPestle)
          && !((def.mode === "buy" || def.mode === "buy_grind") && s.coins < 500)
          && (!def.anchor || this.canTravelTo(def.anchor))) {
          canFinish = true;
        }
      }
      if (canFinish) {
        countedHerbs.add(pair.herbId);
        totalCleanFinishable += cleanHave;
      }
    }

    if (totalCleanFinishable >= 14 && waterHave < totalCleanFinishable) {
      const buyQty = Math.min(280, Math.max(14, totalCleanFinishable - waterHave));
      return {
        qty: buyQty,
        reason: `Vials of water for ${n(totalCleanFinishable)} banked herbs`
      };
    }
    return null;
  },

  pickNativeHerbSecondaryPlan(snap = null) {
    if (!this.settings.bool("autoTrain", true) || this.isSkillDisabled("herblore"))
      return null;
    const s = snap ?? this.getSnapshot();
    if (!isQuestComplete(s.questMap.get("druidic ritual")) || (s.xp.herblore ?? 0) >= MAX_XP)
      return null;

    const { herbLvl, allowWildy, hasShield, hasDustyKey, hasPestle } = this.herbloreSupplies(s);
    const minFood = 8;
    const askedHerbs = new Set();

    for (const pair of HERBLORE_DELEGATE_PAIRS) {
      if (!pair.gatherable || herbLvl < pair.level)
        continue;
      const def = this.findSecondarySourceDef(pair.secName);
      if (!def || this.isPlaceAvoided?.(`herb:${def.name}`))
        continue;
      if ((pair.wilderness || def.wilderness) && !allowWildy)
        continue;
      if ((pair.needsShield || def.needShield) && !hasShield)
        continue;
      if (def.keyId && !hasDustyKey)
        continue;
      if (def.mode !== "bank_grind" && this.mustAskQm?.(null)) {
        // He gets them, or orders a bot to collect them: ask for one secondary per herb at a time.
        if (askedHerbs.has(pair.herbId))
          continue;
        const herbs = (s.usableStock.get(pair.herbId) ?? 0) + (s.usableStock.get(pair.unfId) ?? 0);
        if (herbs >= 14 && (s.usableStock.get(pair.secId) ?? 0) < 14) {
          askedHerbs.add(pair.herbId);
          if (!this.isAskPending(pair.secId))
            this.askQm(pair.secId, Math.min(280, herbs), "herblore");
        }
        continue;
      }
      if ((pair.needsFood || def.takeFood) && s.foodCount < minFood)
        continue;
      if (pair.requiresBankItem && (s.usableStock.get(pair.requiresBankItem) ?? 0) < 10)
        continue;
      if ((def.mode === "bank_grind" || def.mode === "buy_grind") && !hasPestle)
        continue;
      if ((def.mode === "buy" || def.mode === "buy_grind") && s.coins < 500)
        continue;
      if (def.anchor && !this.canTravelTo(def.anchor))
        continue;

      const unfHave = s.usableStock.get(pair.unfId) ?? 0;
      const cleanHave = s.usableStock.get(pair.herbId) ?? 0;
      const waterCapacity = (s.usableStock.get(227) ?? 0)
        + (this.canTravelTo(FALADOR_FOUNTAIN) ? (s.usableStock.get(229) ?? 0) : 0)
        + (this.canBuySkillSupplyNow(227, 14) ? cleanHave : 0);
      const herbSupply = unfHave + Math.min(cleanHave, waterCapacity);
      const secHave = s.usableStock.get(pair.secId) ?? 0;
      if (herbSupply >= 14 && secHave < herbSupply) {
        return {
          def,
          pair,
          targetCollect: Math.min(280, Math.max(28, herbSupply - secHave)),
          foodWithdraw: (pair.needsFood || def.takeFood) ? Math.min(10, s.foodCount) : 0,
          reason: `collecting ${def.name} for ${n(herbSupply - secHave)} x ${pair.herbName}`
        };
      }
    }
    return null;
  },

  // Snape grass, spiders' eggs and the like, on order for the Quartermaster. Returns "" or why not.
  startHerbOrder(id, qty) {
    const def = this.findSecondarySourceDef(groundSecondaryName(id));
    const { hasShield, hasDustyKey } = this.herbloreSupplies(this.getSnapshot());
    const food = this.getSnapshot().foodCount;
    if (!def || (def.anchor && !this.canTravelTo(def.anchor)) || this.isPlaceAvoided?.(`herb:${def.name}`))
      return "out of reach";
    if ((def.needShield && !hasShield) || (def.keyId && !hasDustyKey))
      return "no shield or key for that place";
    if (def.takeFood && food < 8)
      return "too little food";
    this.startNativeHerbSecondary({ def, pair: null, targetCollect: Math.min(280, qty), foodWithdraw: def.takeFood ? Math.min(10, food) : 0, reason: `${n(qty)} x ${def.name} for the Quartermaster` });
    this.activeJob.qmJob = true;
    return "";
  },

  startNativeHerbSecondary(plan) {
    if (!plan)
      return false;
    this.mode = "herb_secondary";
    this.activeJob = {
      type: "herb_secondary",
      def: plan.def,
      pair: plan.pair,
      targetCollect: plan.targetCollect,
      foodWithdraw: plan.foodWithdraw,
      gathered: 0,
      trips: 0,
      fails: 0,
      banking: true,
      startedAt: Date.now()
    };
    this.log(`native herblore secondaries: ${plan.reason}`);
    return true;
  },

  async runHerbSecondaryJob() {
    const job = this.activeJob;
    if (!job || !job.def)
      return;
    const def = job.def;
    // A trip of our own from before: no further, only home with what is in the pack.
    if (!job.qmJob && !job.stopped && def.mode !== "bank_grind" && this.mustAskQm?.(null)) {
      job.stopped = true;
      this.askQm(def.itemId, Math.max(1, job.targetCollect - job.gathered), "herblore");
      job.targetCollect = 0;
      job.banking = true;
    }
    const reachedGoal = job.gathered >= job.targetCollect && invCountById(def.itemId) === 0;

    if (reachedGoal || job.fails >= 6) {
      if (Shop.isOpen())
        await Shop.close();
      if (def.gate && !await this.exitTaverleyScaleGate(def, job))
        return;
      if (!reachedGoal)
        this.noteGivenUp?.(`failed ${job.fails} times`);
      this.log(`native herblore secondaries finished: ${n(job.gathered)} x ${def.name} (${reachedGoal ? "target met" : "repeated failures"})`);
      this.activeJob = null;
      this.forceBankAudit = true;
      this.needsReaudit = true;
      return;
    }

    // ---- Survival eating while collecting on dangerous routes ----
    const hp = Skills.hpFraction();
    if (def.takeFood && hp < this.settings.num("eatBelowPercent", 60) / 100) {
      const food = this.heldFood();
      if (food) {
        this.status = `eating ${food.name} while collecting ${def.name}`;
        await food.interact("Eat");
        await Execution.delayTicks(3);
        return;
      }
      if (hp < 0.45) {
        this.log(`native herblore secondaries: low HP & out of food — banking ${def.name}`);
        job.banking = true;
      }
    }

    // ---- Mode A: Bank-grind (e.g. Unicorn horn 237 -> Unicorn horn dust 235) ----
    if (def.mode === "bank_grind") {
      const rawHeld = invCountById(def.grindFromId);
      const hasPestle = invCountById(def.toolId) > 0;
      if (rawHeld > 0 && hasPestle) {
        if (Bank.isOpen()) {
          await Bank.close();
          return;
        }
        this.status = `grinding ${def.grindFromName} -> ${def.name} (${rawHeld} left)`;
        const pestle = Inventory.items().find((i) => i && i.id === def.toolId);
        const sources = Inventory.items().filter((i) => i && i.id === def.grindFromId).slice(0, MIXES_PER_TICK);
        const beforeProd = invCountById(def.itemId);
        let sent = 0;
        for (const src of sources) {
          if (pestle && await pestle.useOn(src))
            sent++;
        }
        if (sent > 0)
          await Execution.delayTicks(2);
        const got = Math.max(0, invCountById(def.itemId) - beforeProd);
        if (got > 0) {
          job.gathered += got;
          job.fails = 0;
        } else {
          job.fails++;
        }
        return;
      }

      this.status = `banking for ${def.name} grinding`;
      if (!await this.goToOpenBank(null, job))
        return;

      await safeDepositAllExcept([def.toolName]);
      if (invCountById(def.toolId) < 1 && !await safeWithdrawById(def.toolId, 1)) {
        await this.closeBankAndSync();
        job.fails = 6;
        return;
      }
      const availRaw = this.unreservedBankCount(def.grindFromId);
      if (availRaw < 1) {
        await this.closeBankAndSync();
        this.log(`native herblore secondaries: ground ${n(job.gathered)} x ${def.name} (no ${def.grindFromName} left)`);
        this.activeJob = null;
        this.needsReaudit = true;
        return;
      }
      const draw = Math.min(availRaw, Math.max(1, invFree()));
      try { await Bank.setNoteMode(false); } catch (err) { rethrowStop(err); this.recordError("herblorePipeline:runHerbSecondaryJob", err); }
      await safeWithdrawById(def.grindFromId, draw);
      await this.closeBankAndSync();
      job.trips++;
      return;
    }

    // ---- Process Swamp toad -> Toad's legs on site when carrying toads ----
    if (def.mode === "loot_process" && invCountById(def.sourceId) > 0) {
      const toad = Inventory.items().find((i) => i && i.id === def.sourceId);
      if (toad) {
        this.status = `pulling ${def.name} from Swamp toad`;
        const before = invCountById(def.itemId);
        const acts = toad.actions();
        const op = acts.find((a) => /remove-legs|remove legs/i.test(a)) ?? "Remove-legs";
        await toad.interact(op);
        await Execution.delayUntil(() => invCountById(def.itemId) > before || invCountById(def.sourceId) === 0, 2500);
        const got = Math.max(0, invCountById(def.itemId) - before);
        if (got > 0)
          job.gathered += got;
        return;
      }
    }

    // ---- Grind Chocolate bars -> Chocolate dust right after buying ----
    if (def.mode === "buy_grind" && invCountById(def.grindFromId) > 0 && invCountById(def.toolId) > 0) {
      if (Shop.isOpen()) {
        await Shop.close();
        return;
      }
      this.status = `grinding ${def.grindFromName} -> ${def.name}`;
      const pestle = Inventory.items().find((i) => i && i.id === def.toolId);
      const bars = Inventory.items().filter((i) => i && i.id === def.grindFromId).slice(0, MIXES_PER_TICK);
      const before = invCountById(def.itemId);
      for (const bar of bars) {
        if (pestle)
          await pestle.useOn(bar);
      }
      await Execution.delayTicks(2);
      const got = Math.max(0, invCountById(def.itemId) - before);
      if (got > 0)
        job.gathered += got;
      return;
    }

    // ---- Decide if we need to bank / restock ----
    const needShieldNow = def.needShield && !Equipment.contains("Dragonfire shield");
    const needKeyNow = !!def.keyId && invCountById(def.keyId) < 1;
    const needToolNow = def.mode === "buy_grind" && invCountById(def.toolId) < 1;
    const needCoinsNow = (def.mode === "buy" || def.mode === "buy_grind") && invCoins() < 50;
    const fullAndNoFood = invFull() && (!def.takeFood || this.foodInPack() === 0);

    if (job.banking || fullAndNoFood || needShieldNow || needKeyNow || needToolNow || needCoinsNow) {
      if (Shop.isOpen())
        await Shop.close();
      if (def.gate && !await this.exitTaverleyScaleGate(def, job))
        return;
      this.status = `banking ${def.name} at ${def.bankName}`;
      const prefBank = def.bankTile ? { name: def.bankName, tile: def.bankTile } : null;
      if (!await this.goToOpenBank(prefBank, job))
        return;

      const keep = [];
      if (def.keyName) keep.push(def.keyName);
      if (def.toolName) keep.push(def.toolName);
      if (def.mode === "buy" || def.mode === "buy_grind") keep.push("Coins");
      await safeDepositAllExcept(keep);

      if (def.needShield && !Equipment.contains("Dragonfire shield")) {
        if (invCountById(1540) < 1 && !(bankCount(1540) > 0 && await safeWithdrawById(1540, 1))) {
          await this.closeBankAndSync();
          this.log(`native herblore secondaries: missing Dragonfire shield for ${def.name}`);
          job.fails = 6;
          return;
        }
      }
      if (def.keyId && invCountById(def.keyId) < 1) {
        if (!(bankCount(def.keyId) > 0 && await safeWithdrawById(def.keyId, 1))) {
          await this.closeBankAndSync();
          this.log(`native herblore secondaries: missing ${def.keyName} for ${def.name}`);
          job.fails = 6;
          return;
        }
      }
      if (def.mode === "buy_grind" && invCountById(def.toolId) < 1) {
        if (!(bankCount(def.toolId) > 0 && await safeWithdrawById(def.toolId, 1))) {
          await this.closeBankAndSync();
          job.fails = 6;
          return;
        }
      }
      if (def.mode === "buy" || def.mode === "buy_grind") {
        const wantGp = Math.max(0, SHOP_COIN_CAP - invCoins());
        if (wantGp > 0 && bankCoins() > 0)
          await safeWithdrawByName("Coins", Math.min(wantGp, bankCoins()));
        if (invCoins() < 50) {
          await this.closeBankAndSync();
          this.log(`native herblore secondaries: out of coins to buy ${def.name}`);
          this.activeJob = null;
          this.needsReaudit = true;
          return;
        }
      }
      if (def.takeFood && job.foodWithdraw > 0)
        await this.withdrawFood(Math.max(0, job.foodWithdraw - this.foodInPack()));

      await this.closeBankAndSync();

      if (def.needShield && !Equipment.contains("Dragonfire shield") && invCountById(1540) > 0) {
        await Equipment.equip("Dragonfire shield");
      }
      job.banking = false;
      job.trips++;
      job.fails = 0;
      return;
    }

    // ---- Mode B: Shop-buy (Eye of newt at Betty / Chocolate bar at Wydin) ----
    if (def.mode === "buy" || def.mode === "buy_grind") {
      const buyName = def.mode === "buy_grind" ? def.grindFromName : def.name;
      if (!isWithinTile(def.shopStand, 6)) {
        this.status = `walking to ${def.shopNpc} for ${buyName}`;
        if (!await this.safeWalkNear(def.shopStand, 2, def.shopNpc))
          job.fails++;
        return;
      }
      if (!Shop.isOpen() && !await Shop.open(def.shopNpc)) {
        job.fails++;
        await Execution.delayTicks(3);
        return;
      }
      const stock = await waitForShopStock(2500);
      const entry = findShopStockEntry(stock, buyName);
      if (!entry || entry.count < 1) {
        this.status = `waiting for ${def.shopNpc} to restock ${buyName}`;
        await Execution.delayTicks(4);
        return;
      }
      const buyAmt = Math.min(entry.count, invFree());
      if (buyAmt < 1) {
        await Shop.close();
        job.banking = true;
        return;
      }
      this.status = `buying ${buyAmt} x ${buyName} from ${def.shopNpc}`;
      const got = await safeShopBuy(buyName, buyAmt);
      if (got > 0) {
        if (def.mode === "buy")
          job.gathered += got;
        job.fails = 0;
      } else {
        job.fails++;
      }
      if (invFull())
        await Shop.close();
      return;
    }

    // ---- Mode C: Ground loot (Red spiders' eggs, Snape grass, Toads, Blue dragon scale, White berries) ----
    // Handle Taverley Dusty key gate for Blue dragon scales
    if (def.gate) {
      const here = localTile();
      if (here && here.x >= def.gate.outside.x && chebyshevDist(here, def.gate.outside) <= 10) {
        const gateLoc = Locs.query().where((l) => l.id === def.gate.locId || lcName(l.name) === "gate").withinOf(def.gate.outside, 5).nearest();
        if (gateLoc) {
          this.status = "opening Taverley Dusty key gate";
          const keyItem = Inventory.items().find((i) => i && i.id === def.keyId);
          if (keyItem)
            await keyItem.useOn(gateLoc);
          else
            await gateLoc.interact(def.gate.op);
          await Execution.delayUntil(() => (localTile()?.x ?? 9999) <= def.gate.inside.x, 4500);
          this.jobTried?.(job, "the Dusty key gate", (localTile()?.x ?? 9999) <= def.gate.inside.x);
          return;
        }
      }
    }

    if (!isWithinTile(def.anchor, def.searchRadius)) {
      this.status = `walking to ${def.name} spawns`;
      if (!await this.safeWalkNear(def.anchor, 3, def.name))
        job.fails++;
      return;
    }

    const targetGroundName = def.sourceName ?? def.name;
    const item = GroundItems.query().name(targetGroundName).withinOf(def.anchor, def.searchRadius).nearest();
    if (!item) {
      this.status = `waiting for ${targetGroundName} respawn (${job.gathered}/${job.targetCollect})`;
      await Execution.delayTicks(3);
      return;
    }

    // If pack is full while holding food, eat worst food first to free a slot for loot!
    if (invFull()) {
      const food = (typeof this.worstHeldFood === "function" ? this.worstHeldFood() : null) ?? this.heldFood();
      if (food) {
        this.status = `eating ${food.name} to free slot for ${targetGroundName}`;
        await food.interact("Eat");
        await Execution.delayTicks(3);
        return;
      }
      job.banking = true;
      return;
    }

    const watchId = def.sourceId ?? def.itemId;
    const before = invCountById(watchId);
    this.status = `looting ${targetGroundName} (${job.gathered}/${job.targetCollect})`;
    if (await item.interact("Take")) {
      await Execution.delayUntil(() => invCountById(watchId) > before, 4500);
      const got = Math.max(0, invCountById(watchId) - before);
      if (got > 0) {
        if (def.mode !== "loot_process")
          job.gathered += got;
        job.fails = 0;
      } else {
        job.fails++;
        await Execution.delayTicks(2);
      }
    } else {
      job.fails++;
      await Execution.delayTicks(2);
    }
  },

  async exitTaverleyScaleGate(def, job = null) {
    if (!def?.gate)
      return true;
    const here = localTile();
    const insideBlueLair = !!(here && here.x >= 2888 && here.x <= def.gate.inside.x && here.z >= 9769 && here.z <= 9816);
    if (!insideBlueLair)
      return true;
    if (!isWithinTile(def.gate.inside, 2)) {
      this.status = "walking to Taverley Dusty key gate (exit)";
      await this.jobWalk(job, def.gate.inside, 2, "Taverley Dusty key gate");
      return false;
    }
    const gateLoc = Locs.query().where((l) => l.id === def.gate.locId || lcName(l.name) === "gate").withinOf(def.gate.inside, 5).nearest();
    if (gateLoc) {
      this.status = "opening Taverley Dusty key gate (exit)";
      await gateLoc.interact(def.gate.op);
      await Execution.delayUntil(() => (localTile()?.x ?? 0) >= def.gate.outside.x, 4500);
    }
    return this.jobTried(job, "the Dusty key gate on the way out", (localTile()?.x ?? 0) >= def.gate.outside.x);
  },

  // ============================================================================
  // 2. Native Fast 5-per-tick Potion Maker (replaces PotionMaker)
  // ============================================================================
  pickNativePotionMakerPlan(snap = null) {
    if (this.isSkillDisabled("herblore"))
      return null;
    const s = snap ?? this.getSnapshot();
    if (!isQuestComplete(s.questMap.get("druidic ritual")) || (s.xp.herblore ?? 0) >= MAX_XP)
      return null;
    const herbLvl = s.levels.herblore ?? 1;
    const waterVials = s.usableStock.get(227) ?? 0;

    for (const pair of HERBLORE_DELEGATE_PAIRS) {
      if (herbLvl < pair.level)
        continue;
      const secHave = s.usableStock.get(pair.secId) ?? 0;
      if (secHave < 14)
        continue;
      const unfHave = s.usableStock.get(pair.unfId) ?? 0;
      const cleanHave = Math.min(s.usableStock.get(pair.herbId) ?? 0, waterVials);
      const makeable = Math.min(secHave, unfHave + cleanHave);
      if (makeable >= 14) {
        return {
          pair,
          makeable,
          reason: `brewing x${n(makeable)} ${pair.herbName} + ${pair.secName}`
        };
      }
    }
    return null;
  },

  startNativePotionMaker(plan) {
    if (!plan)
      return false;
    this.mode = "potion_maker";
    this.activeJob = {
      type: "potion_maker",
      pair: plan.pair,
      mixed: 0,
      batches: 0,
      fails: 0,
      skillGoal: this.computeSkillStopTarget("herblore"),
      startedAt: Date.now()
    };
    const snapTask = this.captureCurrentTaskState();
    if (snapTask)
      this.lockSkillTask(snapTask);
    this.log(`native potion maker: ${plan.reason}${this.formatJobGoalTag(this.activeJob)}`);
    return true;
  },

  async mixPotionPairsTick(ingredientId, solventId) {
    const items = Inventory.items();
    const ings = items.filter((i) => i && i.id === ingredientId && !i.noted);
    const sols = items.filter((i) => i && i.id === solventId && !i.noted);
    const pairs = Math.min(MIXES_PER_TICK, ings.length, sols.length);
    if (pairs < 1)
      return 0;
    const before = invCountById(ingredientId);
    let sent = 0;
    for (let i = 0; i < pairs; i++) {
      if (await ings[i].useOn(sols[i]))
        sent++;
    }
    if (sent > 0)
      await Execution.delayUntilTicks(() => invCountById(ingredientId) <= before - sent, 3);
    if (ChatDialog.canContinue())
      await ChatDialog.continue();
    return Math.max(0, before - invCountById(ingredientId));
  },

  async runPotionMakerJob() {
    const job = this.activeJob;
    if (!job || !job.pair)
      return;
    const herbGoalHit = this.checkJobSkillGoal(job, "herblore");
    if (herbGoalHit) {
      this.completeSkillGoal(herbGoalHit, "potion maker");
      this.activeJob = null;
      this.forceBankAudit = true;
      this.needsReaudit = true;
      return;
    }
    if (job.fails >= 5 || Skills.xp("herblore") >= MAX_XP) {
      this.log(`native potion maker finished: mixed ${n(job.mixed)} potions in ${job.batches} batches`);
      this.activeJob = null;
      this.clearLockedTask();
      this.forceBankAudit = true;
      this.needsReaudit = true;
      return;
    }

    const pair = job.pair;

    // 1. Mix held clean herb + Vial of water (227) -> unfinished potion (unfId) at 5/tick
    if (invCountById(pair.herbId) > 0 && invCountById(227) > 0) {
      if (Bank.isOpen()) {
        await Bank.close();
        return;
      }
      this.status = `mixing ${pair.herbName} + Vial of water (${invCountById(pair.herbId)} left)`;
      const made = await this.mixPotionPairsTick(pair.herbId, 227);
      if (made > 0)
        job.fails = 0;
      else
        job.fails++;
      return;
    }

    // 2. Mix held unfinished potion (unfId) + secondary (secId) -> finished potion at 5/tick
    if (invCountById(pair.unfId) > 0 && invCountById(pair.secId) > 0) {
      if (Bank.isOpen()) {
        await Bank.close();
        return;
      }
      this.status = `finishing ${pair.herbName} + ${pair.secName} (${invCountById(pair.unfId)} left)`;
      const made = await this.mixPotionPairsTick(pair.unfId, pair.secId);
      if (made > 0) {
        job.mixed += made;
        job.fails = 0;
      } else {
        job.fails++;
      }
      return;
    }

    // 3. Bank & withdraw next 14+14 batch (prefers finishing unf potions first, then making unf from clean herbs)
    this.status = `banking for ${pair.herbName} potions`;
    if (!await this.goToOpenBank(null, job))
      return;

    await safeDepositAllExcept([]);
    this.captureOpenBankSnapshot();
    try { await Bank.setNoteMode(false); } catch (err) { rethrowStop(err); this.recordError("herblorePipeline:runPotionMakerJob", err); }

    const herbLvl = Skills.level("herblore");
    let chosen = null;
    for (const cand of HERBLORE_DELEGATE_PAIRS) {
      if (herbLvl < cand.level)
        continue;
      const secAvail = this.unreservedBankCount(cand.secId);
      if (secAvail < 1)
        continue;
      const unfAvail = this.unreservedBankCount(cand.unfId);
      if (unfAvail >= 1) {
        chosen = { pair: cand, stage: "finish", qty: Math.min(POTION_BATCH, unfAvail, secAvail) };
        break;
      }
      const cleanAvail = this.unreservedBankCount(cand.herbId);
      const waterAvail = this.unreservedBankCount(227);
      if (cleanAvail >= 1 && waterAvail >= 1) {
        chosen = { pair: cand, stage: "unf", qty: Math.min(POTION_BATCH, cleanAvail, waterAvail, secAvail) };
        break;
      }
    }

    if (!chosen || chosen.qty < 1) {
      await this.closeBankAndSync();
      this.log(`native potion maker complete: mixed ${n(job.mixed)} potions across ${job.batches} batches`);
      this.activeJob = null;
      this.needsReaudit = true;
      return;
    }

    job.pair = chosen.pair;
    let ok;
    if (chosen.stage === "finish") {
      ok = await safeWithdrawById(chosen.pair.unfId, chosen.qty) && await safeWithdrawById(chosen.pair.secId, chosen.qty);
    } else {
      ok = await safeWithdrawById(chosen.pair.herbId, chosen.qty) && await safeWithdrawById(227, chosen.qty);
    }
    await this.closeBankAndSync();
    if (ok) {
      job.batches++;
      job.fails = 0;
    } else {
      job.fails++;
    }
  }
};
