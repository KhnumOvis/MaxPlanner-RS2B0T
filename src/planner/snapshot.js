// src/planner/snapshot.js: Strict Top-Priority Quest Execution & Requirements Gate
import { Game, Skills } from "@rs2b0t/api";
import { isKaramjaTile, isSameSideOfMountain, localTile, rethrowStop } from "../core/abiHelpers.js";
import { itemName, lcName, n } from "../data/items.js";
import { QUEST_START, isQuestNotStarted, normQuest, normalizeQuestStatus, questNeedsFullKit, questRequirements } from "../data/quests.js";
import { getNativeQuest, isNativeQuest } from "../quests/registry.js";
import { SKILLS, levelForXp } from "./engine.js";

export const snapshotActivityMethods = {
  // ---- AccountSnapshot & Activity Registry Engine (Phase 2) ------------------------------------
  buildAccountSnapshot(extra = null) {
    const now = Date.now();
    const xp = extra?.xp ?? Object.fromEntries(SKILLS.map((skill) => [skill, Skills.xp(skill)]));
    const levels = Object.fromEntries(SKILLS.map((skill) => [skill, levelForXp(xp[skill] ?? 0)]));
    const bankStock = extra?.rawStock ?? this.bankStock;
    const usableStock = this.usableStockMap(bankStock);
    const questStatuses = extra?.questStatuses ?? this.questStatuses;
    const asks = !!this.mustAskQm?.(null); // the Quartermaster gets it: no reason to put off training
    const urgentQuestPickup = !asks && [...this.questWantedIds].some((id) => (this.wantedMap.get(id) ?? 0) > 0 && !!this.resolveGroundSpawn(id));
    const urgentQuestShop = !asks && [...this.questWantedIds].some((id) => (this.wantedMap.get(id) ?? 0) > 0 && this.shopFirst(id));

    return {
      capturedAt: now,
      tile: localTile(),
      xp,
      levels,
      combatLevel: this.combatLevel(),
      meleeAvg: this.meleeAvg(),
      questMap: this.questMap,
      qp: extra?.qp ?? null,
      questStatuses,
      bankStock,
      usableStock,
      coins: this.coins,
      wantedMap: this.wantedMap,
      readyQuestNeeds: this.readyQuestNeeds,
      foodCount: this.foodCount(),
      ownedClue: this.findOwnedClue(),
      atTradingHub: this.isAtTradingHub(),
      hasHubTradeWork: this.hasHubTradeWork(),
      hasShopWork: this.hasShopWork(),
      urgentQuestPickup,
      urgentQuestShop,
      hasExecutableBankPlan: this.hasExecutableBankPlan(),
      ordinaryCaskets: bankStock.get(405) ?? 0,
      crystalKeyHalves: Math.min(bankStock.get(985) ?? 0, bankStock.get(987) ?? 0),
      crystalKeys: bankStock.get(989) ?? 0,
      unchargedGlories: usableStock.get(1704) ?? 0,
      chargedGlories: this.countJewelryFamilyStock("glory", bankStock)
    };
  },

  getSnapshot(forceRebuild = false) {
    if (!forceRebuild && this.snapshot && Date.now() - this.snapshot.capturedAt < 10000)
      return this.snapshot;
    this.snapshot = this.buildAccountSnapshot();
    return this.snapshot;
  },

  registerModeMeta(mode, meta) {
    if (!mode)
      return;
    this.activityByMode.set(mode, {
      mode,
      busy: false,
      watchdogWaiting: false,
      allowSustain: true,
      allowBankFood: false,
      allowClean: true,
      tick: null,
      ...meta
    });
  },

  registerActivity(def) {
    if (!def || !def.id)
      return;
    const entry = {
      category: "general",
      isDelegate: false,
      order: this.activities.length,
      ...def
    };
    const existingIdx = this.activities.findIndex((a) => a.id === entry.id);
    if (existingIdx >= 0) {
      entry.order = this.activities[existingIdx].order;
      this.activities[existingIdx] = entry;
    } else {
      this.activities.push(entry);
    }
    this.activityById.set(entry.id, entry);
  },

  initActivityRegistry() {
    this.activities = [];
    this.activityById.clear();
    this.activityByMode.clear();

    // 1. Mode runtime metadata + tick dispatch (replaces hardcoded busyModes, watchdog waiting, sustain guards & 20-branch loop() chain)
    this.registerModeMeta("delegate", { busy: true, watchdogWaiting: true, allowSustain: false, allowClean: false });
    this.registerModeMeta("native_quest", { busy: true, watchdogWaiting: false, allowSustain: false, allowClean: false, tick: () => this.runNativeQuestJob() });
    this.registerModeMeta("audit", { busy: false, watchdogWaiting: false, allowSustain: true, allowClean: true });
    this.registerModeMeta("listen", { busy: false, watchdogWaiting: true, allowSustain: true, allowClean: true });
    this.registerModeMeta("waiting", { busy: false, watchdogWaiting: true, allowSustain: true, allowClean: true });
    this.registerModeMeta("done", { busy: false, watchdogWaiting: true, allowSustain: true, allowClean: true });
    this.registerModeMeta("trade", { busy: false, watchdogWaiting: true, allowSustain: false, allowClean: false });
    this.registerModeMeta("sell_trade", { busy: false, watchdogWaiting: true, allowSustain: false, allowClean: false });
    this.registerModeMeta("scan", { busy: false, watchdogWaiting: true, allowSustain: false, allowClean: false });

    this.registerModeMeta("pickup", { busy: true, allowSustain: true, allowClean: true, tick: () => this.runPickupJob() });
    this.registerModeMeta("supply", { busy: true, allowSustain: false, allowClean: false, tick: () => this.runSupplyJob() });
    this.registerModeMeta("shop", { busy: true, allowSustain: true, allowClean: false, tick: () => this.runShopJob() });
    this.registerModeMeta("gather", { busy: true, allowSustain: true, allowClean: false, tick: () => this.runGatherJob() });
    this.registerModeMeta("train", { busy: true, allowSustain: true, allowClean: true, tick: () => this.runTrainJob() });
    this.registerModeMeta("tan", { busy: true, allowSustain: true, allowClean: true, tick: () => this.runTanJob() });
    this.registerModeMeta("bank_spin", { busy: true, allowSustain: true, allowClean: true, tick: () => this.runBankSpinJob() });
    this.registerModeMeta("smelt", { busy: true, allowSustain: true, allowClean: true, tick: () => this.runSmeltJob() });
    this.registerModeMeta("superheat", { busy: true, allowSustain: true, allowClean: true, tick: () => this.runSuperheatJob() });
    this.registerModeMeta("anvil", { busy: true, allowSustain: true, allowClean: true, tick: () => this.runAnvilJob() });
    this.registerModeMeta("jewelry", { busy: true, allowSustain: true, allowClean: true, tick: () => this.runJewelryJob() });
    this.registerModeMeta("enchant", { busy: true, allowSustain: true, allowClean: true, tick: () => this.runEnchantJob() });
    this.registerModeMeta("runecraft", { busy: true, allowSustain: true, allowClean: true, tick: () => this.runRunecraftJob() });
    this.registerModeMeta("talisman_hunt", { busy: true, allowSustain: true, allowClean: true, tick: () => this.runTalismanHuntJob() });
    this.registerModeMeta("mine_essence", { busy: true, allowSustain: true, allowClean: true, tick: () => this.runEssenceMineJob() });
    this.registerModeMeta("agility", { busy: true, allowSustain: false, allowClean: false, tick: () => this.runAgilityJob() });
    this.registerModeMeta("thieving", { busy: true, allowSustain: false, allowClean: false, tick: () => this.runThievingJob() });
    this.registerModeMeta("firemaking", { busy: true, allowSustain: false, allowClean: false, tick: () => this.runFiremakingJob() });
    this.registerModeMeta("cannon", { busy: true, allowSustain: false, allowClean: false, tick: () => this.runCannonJob() });
    this.registerModeMeta("combat", { busy: true, allowSustain: false, allowClean: false, tick: () => this.runCombatJob() });
    this.registerModeMeta("caskets", { busy: true, allowSustain: true, allowClean: false, tick: () => this.runCasketsJob() });
    this.registerModeMeta("crystal_chest", { busy: true, allowSustain: true, allowClean: false, tick: () => this.runCrystalChestJob() });
    this.registerModeMeta("glory_recharge", { busy: true, allowSustain: true, allowClean: false, tick: () => this.runGloryRechargeJob() });
    this.registerModeMeta("alch", { busy: true, allowSustain: true, allowClean: false, tick: () => this.runAlchJob() });
    this.registerModeMeta("vial_filler", { busy: true, allowSustain: true, allowClean: false, tick: () => this.runVialFillerJob() });
    this.registerModeMeta("gnome_magic", { busy: true, allowSustain: true, allowClean: false, tick: () => this.runGnomeMagicJob() });
    this.registerModeMeta("herb_secondary", { busy: true, allowSustain: false, allowClean: false, tick: () => this.runHerbSecondaryJob() });
    this.registerModeMeta("potion_maker", { busy: true, allowSustain: true, allowClean: false, tick: () => this.runPotionMakerJob() });
    this.registerModeMeta("pvm_camp", { busy: true, allowSustain: false, allowClean: false, tick: () => this.runPvMCampJob() });
    this.registerModeMeta("mesh_transfer", { busy: true, watchdogWaiting: false, allowSustain: true, allowClean: false, tick: () => this.runMeshTransferJob() });
    this.registerModeMeta("mesh_bank_sync", { busy: true, watchdogWaiting: false, allowSustain: true, allowClean: false, tick: () => this.runMeshBankSyncJob() });
    this.registerModeMeta("mesh_quartermaster", { busy: true, watchdogWaiting: false, allowSustain: true, allowClean: false, tick: () => this.runQuartermasterJob() });
    this.registerModeMeta("earn_gold", {
      busy: false,
      allowSustain: (job) => job?.type !== "pickpocket", // looks after its own hitpoints
      allowClean: (job) => job?.type !== "flax_sell",
      tick: () => this.runEarnGoldJob()
    });

    // 2. Schedulable Activities (evaluated & scored uniformly against AccountSnapshot)
    // Note: BankSorter is intentionally NOT scheduled here — it runs strictly right before Quartermaster bank sync!
    this.registerActivity({
      id: "native_quest",
      category: "quest",
      isDelegate: false,
      canRun: (snap) => {
        if (!this.shouldAutoRunQuests())
          return null;
        const nativeReady = (snap.questStatuses ?? []).filter((qs) => this.canStartQuestStrict(qs, snap) && isNativeQuest(qs.quest.aioId));
        if (nativeReady.length === 0)
          return null;
        // Only evaluate retry conditions once all normal readiness checks pass.
        const next = nativeReady
          .filter((qs) => !(isQuestNotStarted(qs.rawStatus) && this.qmQuestsCanWait()))
          .filter((qs) => !this.isNativeQuestHeld(qs.quest.aioId) && !this.questWaitsForPartner(qs.quest.aioId))
          .sort((a, b) => this.questTurn(a) - this.questTurn(b))[0];
        if (!next || this.waitsForEasierQuest(next))
          return null;
        return { aioId: next.quest.aioId, reason: next.quest.name };
      },
      score: () => 990,
      start: (_snap, plan) => this.startNativeQuest(plan.aioId, plan.reason)
    });

    this.registerActivity({
      id: "quest_fight_prep",
      category: "quest",
      canRun: (snap) => (this.shouldAutoRunQuests() ? this.planQuestFightPrep(snap) : null),
      score: () => 985,
      start: (_snap, plan) => this.startQuestFightPrep(plan)
    });

    // Comes after everything that can be done for a quest now: levels are the slowest thing to fetch.
    this.registerActivity({
      id: "quest_level_up",
      category: "quest",
      canRun: (snap) => (this.shouldAutoRunQuests() ? this.planQuestLevelUp(snap) : null),
      score: () => 935,
      start: (_snap, plan) => this.startQuestLevelUp(plan)
    });

    this.registerActivity({
      id: "clue_solver",
      category: "clue",
      isDelegate: true,
      canRun: (snap) => {
        if (!this.settings.bool("autoSolveClues", true) || !this.getBuiltinMeta("ClueSolver"))
          return null;
        // The solver walks over White Wolf Mountain by itself: not for bots the wolves attack.
        if (!this.settings.bool("allowCrossWhiteWolf", false) || !this.canWalkOverMountain())
          return null;
        const clue = snap.ownedClue;
        return clue && Date.now() > (this.clueNoUntil?.get(clue.id) ?? 0) ? clue : null;
      },
      score: () => 900,
      start: async (_snap, clue) => await this.startClueSolver(clue)
    });

    this.registerActivity({
      id: "native_caskets",
      category: "utility",
      isDelegate: false,
      canRun: (snap) => this.pickNativeCasketsPlan(snap),
      score: () => 930,
      start: (_snap, plan) => this.startNativeCaskets(plan)
    });

    this.registerActivity({
      id: "native_crystal_chest",
      category: "utility",
      isDelegate: false,
      canRun: (snap) => this.pickNativeCrystalChestPlan(snap),
      score: (_snap, plan) => (plan.phase === "combine" ? 925 : 915),
      start: (_snap, plan) => this.startNativeCrystalChest(plan)
    });

    this.registerActivity({
      id: "native_glory_recharge",
      category: "utility",
      isDelegate: false,
      canRun: (snap) => this.pickNativeGloryRechargePlan(snap),
      score: () => 920,
      start: (_snap, plan) => this.startNativeGloryRecharge(plan)
    });

    this.registerActivity({
      id: "barcrawl",
      category: "quest",
      isDelegate: false,
      canRun: () => this.pickBarcrawlPlan(),
      score: () => 910,
      start: (_snap, plan) => this.startBarcrawl(plan)
    });

    this.registerActivity({
      id: "native_alch",
      category: "skilling",
      isDelegate: false,
      canRun: (snap) => (!snap.urgentQuestPickup && !snap.urgentQuestShop) ? this.pickNativeAlchPlan(snap) : null,
      score: (_snap, plan) => (plan.spell === "High" ? 825 : 760),
      start: (_snap, plan) => this.startNativeAlch(plan)
    });

    this.registerActivity({
      id: "native_potion_maker",
      category: "skilling",
      isDelegate: false,
      canRun: (snap) => (!snap.urgentQuestPickup && !snap.urgentQuestShop) ? this.pickNativePotionMakerPlan(snap) : null,
      score: () => 815,
      start: (_snap, plan) => this.startNativePotionMaker(plan)
    });

    this.registerActivity({
      id: "native_vial_filler",
      category: "supply",
      isDelegate: false,
      canRun: (snap) => (!snap.urgentQuestPickup && !snap.urgentQuestShop) ? this.pickNativeVialFillerPlan(snap) : null,
      score: () => 625,
      start: (_snap, plan) => this.startNativeVialFiller(plan)
    });

    this.registerActivity({
      id: "native_herblore_vials",
      category: "supply",
      isDelegate: false,
      canRun: (snap) => (!snap.urgentQuestPickup && !snap.urgentQuestShop) ? this.pickNativeHerbVialsPlan(snap) : null,
      score: () => 620,
      start: (_snap, plan) => this.startSkillShopJob(227, plan.qty, "herblore", plan.reason)
    });

    this.registerActivity({
      id: "native_herb_secondary",
      category: "supply",
      isDelegate: false,
      canRun: (snap) => (!snap.urgentQuestPickup && !snap.urgentQuestShop) ? this.pickNativeHerbSecondaryPlan(snap) : null,
      score: () => 615,
      start: (_snap, plan) => this.startNativeHerbSecondary(plan)
    });

    this.registerActivity({
      id: "ranging_guild",
      category: "skilling",
      isDelegate: true,
      canRun: (snap) => {
        if (snap.wantedMap.size > 0 && (snap.urgentQuestPickup || snap.urgentQuestShop))
          return null;
        return this.pickRangingGuildPlan(snap);
      },
      score: (snap) => ((snap.levels.ranged ?? 1) < (snap.meleeAvg - 5) ? 430 : 340),
      start: async (_snap, plan) => await this.startRangingGuild(plan)
    });

    this.registerActivity({
      id: "native_gnome_magic",
      category: "skilling",
      isDelegate: false,
      canRun: (snap) => {
        if (snap.wantedMap.size > 0 && (snap.urgentQuestPickup || snap.urgentQuestShop))
          return null;
        return this.pickNativeGnomeMagicPlan(snap);
      },
      score: () => 360,
      start: (_snap, plan) => this.startNativeGnomeMagic(plan)
    });

    this.registerActivity({
      id: "jive_dragons",
      category: "combat",
      isDelegate: true,
      canRun: (snap) => {
        if (snap.wantedMap.size > 0 && (snap.urgentQuestPickup || snap.urgentQuestShop))
          return null;
        return this.pickJiveDragonsPlan(snap);
      },
      score: (snap) => {
        const lowestGather = Math.min(snap.levels.woodcutting ?? 99, snap.levels.fishing ?? 99, snap.levels.mining ?? 99);
        return snap.meleeAvg <= lowestGather + 10 ? 415 : 325;
      },
      start: async (_snap, plan) => await this.startJiveDragons(plan)
    });

    this.registerActivity({
      id: "native_pvm_camp",
      category: "combat",
      isDelegate: false,
      canRun: (snap) => {
        if (snap.wantedMap.size > 0 && (snap.urgentQuestPickup || snap.urgentQuestShop))
          return null;
        return this.pickNativePvMCampPlan(snap);
      },
      score: (snap) => {
        const lowestGather = Math.min(snap.levels.woodcutting ?? 99, snap.levels.fishing ?? 99, snap.levels.mining ?? 99);
        return snap.meleeAvg <= lowestGather + 10 ? 410 : 320;
      },
      start: (_snap, plan) => this.startNativePvMCamp(plan)
    });


    this.registerActivity({
      id: "hub_listen_at_hub",
      category: "trade",
      canRun: (snap, opts) => {
        if (opts?.skipAtHubListen || snap.wantedMap.size === 0)
          return null;
        return (snap.atTradingHub && snap.hasHubTradeWork && !snap.hasShopWork) ? { atHub: true } : null;
      },
      score: () => 850,
      start: () => {
        this.resetToHubListen();
        return true;
      }
    });

    this.registerActivity({
      id: "bank_plan_train",
      category: "skilling",
      canRun: (snap) => {
        if (!this.settings.bool("autoTrain", true))
          return null;
        if (snap.wantedMap.size === 0)
          return { reason: "all needs met", priority: 880 };
        if (!snap.urgentQuestPickup && !snap.urgentQuestShop && snap.hasExecutableBankPlan)
          return { reason: "cached-bank Game Plan", priority: 800 };
        return null;
      },
      score: (_snap, plan) => plan.priority,
      start: () => this.startTrainJob()
    });

    // Global free-pickup & NPC-shop activities run ONLY for quests that already meet all skill & QP requirements!
    // All skilling tools & consumables (Herblore, Crafting, Firemaking, Smithing, Fishing, etc.) are sourced just-in-time by that specific skill.
    this.registerActivity({
      id: "pickup",
      category: "supply",
      canRun: (snap) => {
        const qNeeds = snap.readyQuestNeeds;
        if (!qNeeds || qNeeds.size === 0 || this.mustAskQm?.(null))
          return null;
        const entries = [...qNeeds.entries()]
          .map(([id, qty]) => [id, qty, this.resolveGroundSpawn(id)])
          .filter(([id, qty, sp]) => qty > 0 && !!sp && !this.isQmBringing(id));
        if (!entries.length)
          return null;
        const [id, qty, spawn] = entries[0];
        return { id, qty: Math.min(qty, 4), spawn, isQuest: true };
      },
      score: () => 960,
      start: (_snap, plan) => {
        this.mode = "pickup";
        this.activeJob = { type: "pickup", id: plan.id, qty: plan.qty, spawn: plan.spawn, fails: 0 };
        this.meshClaimSpot(this.pickupSpotKey(plan.id, plan.spawn));
        this.log(`quest prep: picking up free ${itemName(plan.id)} at ${plan.spawn.label}`);
        return true;
      }
    });

    // Quest items nobody sells: made from ingredients in stock, or hunted. Missing ingredients are on the same shopping list.
    this.registerActivity({
      id: "quest_supply",
      category: "supply",
      canRun: () => (this.mustAskQm?.(null) ? null : this.pickSupplyJob()),
      score: () => 965,
      start: (_snap, plan) => this.startSupplyJob(plan)
    });

    this.registerActivity({
      id: "shop",
      category: "supply",
      canRun: (snap) => {
        const qNeeds = snap.readyQuestNeeds;
        if (!qNeeds || qNeeds.size === 0 || this.mustAskQm?.(null))
          return null;
        const shopEntries = [...qNeeds.entries()]
          .map(([id, qty]) => [id, qty, this.resolveShopSource(id)])
          .filter(([id, qty, shop]) => qty > 0 && !!shop && !this.isQmBringing(id));

        for (const [id, qty, shop] of shopEntries) {
          const tripQty = shop.stackable ? Math.min(qty, 1000) : Math.min(qty, 27);
          const estCost = tripQty * shop.approxCost + 50;
          if (snap.coins < estCost && !this.pickCoinTarget({ neededGp: estCost - snap.coins }))
            continue;
          if (snap.coins < estCost)
            return { fundGold: true, targetGp: estCost + 300, reason: `fund quest ${itemName(id)} shop run`, isQuest: true };
          return { fundGold: false, id, qty, shop, isQuest: true };
        }
        return null;
      },
      score: () => 950,
      start: (_snap, plan) => {
        if (plan.fundGold) {
          this.startEarnGoldJob(plan.targetGp, plan.reason);
          return true;
        }
        this.mode = "shop";
        this.jobTripsDone = 0;
        this.activeJob = { type: "shop", id: plan.id, qty: plan.qty, bought: 0, shop: plan.shop };
        this.meshClaimSpot(`shop:${lcName(plan.shop.npc)}:${plan.id}`);
        this.log(`quest prep: buying ${n(plan.qty)} x ${itemName(plan.id)} from ${plan.shop.npc}`);
        return true;
      }
    });

    this.registerActivity({
      id: "gather",
      category: "supply",
      canRun: (snap) => {
        if (snap.wantedMap.size === 0 || this.mustAskQm?.(null))
          return null;
        return this.pickBestGatherJob();
      },
      score: (_snap, candidate) => (candidate?.isQuest ? 940 : 600),
      start: (_snap, candidate) => {
        this.mode = "gather";
        this.jobTripsDone = 0;
        this.activeJob = candidate;
        this.meshClaimSpot(candidate.source.spotKey ?? this.gatherSpotKey(candidate.id, candidate.source.tile ?? candidate.source.flaxTile));
        this.log(`self-sufficiency: gathering ${itemName(candidate.id)} via ${candidate.source.label}${candidate.note ? ` - levelling ${candidate.note}` : ""}`);
        return true;
      }
    });

    this.registerActivity({
      id: "quest_coins",
      category: "economy",
      canRun: () => this.planQuestCoins(),
      score: () => 590,
      start: (_snap, plan) => {
        this.startEarnGoldJob(plan.targetGp, `${plan.quest} costs ${n(plan.targetGp)}gp`);
        return !!this.activeJob;
      }
    });

    this.registerActivity({
      id: "earn_gold",
      category: "economy",
      canRun: (snap) => {
        if (!this.isHubTradeEnabled() || snap.wantedMap.size === 0 || this.mustAskQm?.(null))
          return null;
        const goldTarget = Math.max(this.settings.num("goldTarget", 25000), this.goldShortfallTarget);
        if (snap.coins >= goldTarget)
          return null;
        return { targetGp: goldTarget, reason: "fund hub purchases at Seers' Village bank" };
      },
      score: () => 500,
      start: (_snap, plan) => {
        this.startEarnGoldJob(plan.targetGp, plan.reason);
        return true;
      }
    });

    this.registerActivity({
      id: "train_focus",
      category: "skilling",
      canRun: () => (this.settings.bool("autoTrain", true) ? { fallback: true } : null),
      score: () => 300,
      start: () => this.startTrainJob()
    });

    this.registerActivity({
      id: "hub_listen",
      category: "trade",
      canRun: (snap) => (snap.wantedMap.size > 0 && snap.hasHubTradeWork ? { listen: true } : null),
      score: () => 100,
      start: () => {
        this.resetToHubListen();
        return true;
      }
    });
  },

  // Hard pre-flight quest gate: verifies quest log, QP, every skill level, every required item in bank+inv+equip, and WWM side!
  canStartQuestStrict(qs, snap = null, ignoreFight = false) {
    if (!qs || qs.state !== "READY_FOR_AIOQUESTER" || !qs.quest?.aioId)
      return false;
    if (qs.rawStatus === "unknown")
      return false;
    if ((qs.missingSkills?.length ?? 0) > 0 || (qs.missingItems?.length ?? 0) > 0)
      return false;

    const s = snap ?? this.getSnapshot();
    if (qs.quest.questPoints) {
      if (typeof s.qp !== "number" || !Number.isFinite(s.qp) || s.qp < qs.quest.questPoints)
        return false;
    }
    for (const [skill, reqLvl] of Object.entries(qs.quest.skills ?? {})) {
      const curLvl = s.levels?.[skill] ?? Skills.level(skill);
      if (curLvl < reqLvl)
        return false;
    }
    const stock = s.bankStock ?? this.bankStock;
    const needsKit = questNeedsFullKit(qs.quest, qs.rawStatus, this.questItemsShort);
    if (needsKit && (qs.quest.coins ?? 0) > (s.coins ?? this.coins ?? 0))
      return false;
    for (const req of needsKit ? questRequirements(qs.quest, (skill) => s.levels?.[skill] ?? Skills.level(skill)).items : []) {
      const ids = Array.isArray(req.anyOf) && req.anyOf.length ? req.anyOf : [req.id];
      const haveTotal = ids.reduce((sum, id) => sum + (stock.get(id) ?? 0), 0);
      if (haveTotal < (req.qty ?? 1))
        return false;
    }

    if (!ignoreFight && isNativeQuest(qs.quest.aioId) && this.questFightShortfall(qs.quest))
      return false;

    return this.canGoToQuest(qs, s.tile ?? localTile());
  },

  // Whether White Wolf Mountain lets us get to a quest. Every quest starts from its own side; a started one that may
  // cross (see isQuestCrossWwmAllowed) goes on from either side, or a death or restart over there would end it for good.
  canGoToQuest(qs, here = localTile()) {
    const startTile = QUEST_START[normQuest(qs.quest.name)]?.tile;
    if (this.settings.bool("allowCrossWhiteWolf", false) || this.isMountainTunnelOpen() || !here || !startTile || isSameSideOfMountain(here, startTile))
      return true;
    if (isKaramjaTile(startTile))
      return true; // boats sail there from both sides, and the quest earns its fare
    const def = getNativeQuest(qs.quest.aioId);
    if (def?.startsAnywhere)
      return true;
    return normalizeQuestStatus(qs.rawStatus) === "in_progress" && (!!def?.allowCrossWwm || def?.side === "west");
  },

  async tryStartPriorityQuestOrPrep(s, includeDelegates, opts = {}) {
    const priorityIds = ["native_quest", "quest_fight_prep", "quest_supply", "pickup", "shop", "gather", "quest_coins", "quest_level_up"];
    for (const actId of priorityIds) {
      const act = this.activityById.get(actId);
      if (!act)
        continue;
      if (act.isDelegate && !includeDelegates)
        continue;
      let actPlan;
      try {
        actPlan = act.canRun(s, opts);
      } catch (err) {
        this.log(`activity ${act.id} canRun error: ${err?.message ?? err}`);
        continue;
      }
      if (!actPlan)
        continue;
      if (actId === "gather" && !actPlan.isQuest)
        continue;

      // Preserve any active locked skill/combat task into suspendedTask so it resumes seamlessly after the quest!
      if (this.lockedTask && !this.suspendedTask) {
        this.suspendedTask = { ...this.lockedTask };
        this.saveState(true);
      }
      try {
        const started = await act.start(s, actPlan);
        if (started) {
          this.lastActivityId = act.id;
          return true;
        }
      } catch (err) {
        rethrowStop(err);
        this.log(`activity ${act.id} start error: ${err?.message ?? err}`);
      }
    }
    return false;
  },

  async scheduleNextActivity(snap = null, opts = {}) {
    if (this.activities.length === 0)
      this.initActivityRegistry();
    // A safe-spot fight switches this off, and a death or an interruption leaves it that way.
    if (!Game.autoRetaliateOn())
      Game.setAutoRetaliate(true);
    const s = snap ?? this.getSnapshot(true);
    const includeDelegates = opts.includeDelegates !== false;
    if (this.holdForQuartermaster())
      return true;

    if (this.tryStartQmPickup?.())
      return true;

    // #1 Priority: Verified Ready Quests & Ready-Quest Item Prep ALWAYS take priority over skilling/combat!
    if (await this.tryStartPriorityQuestOrPrep(s, includeDelegates, opts))
      return true;

    // A free bot gathers for the others before it goes on training
    if (this.tryStartQmJob())
      return true;

    // #2 Priority: Task Lock / Post-QM Resume — finish the prior started skill or combat task
    // until its milestone (or +1 level when no milestone remains) before starting unrelated skilling!
    if (await this.tryResumeLockedOrSuspendedTask(s, includeDelegates))
      return true;

    const candidates = [];

    for (const act of this.activities) {
      if (act.isDelegate && !includeDelegates)
        continue;
      let actPlan;
      try {
        actPlan = act.canRun(s, opts);
      } catch (err) {
        this.log(`activity ${act.id} canRun error: ${err?.message ?? err}`);
        continue;
      }
      if (!actPlan)
        continue;
      const sc = typeof act.score === "function" ? act.score(s, actPlan, opts) : 0;
      candidates.push({ act, plan: actPlan, score: sc });
    }

    candidates.sort((a, b) => b.score - a.score || a.act.order - b.act.order);

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      try {
        const started = await c.act.start(s, c.plan);
        if (started) {
          this.lastActivityId = c.act.id;
          return true;
        }
        if (c.act.isDelegate) {
          const next = candidates[i + 1];
          this.log(`delegate activity "${c.act.id}" did not start — falling back immediately to ${next ? next.act.id : "next eligible task"}`);
        }
      } catch (err) {
        rethrowStop(err);
        this.log(`activity ${c.act.id} start error: ${err?.message ?? err}`);
      }
    }

    if (s.wantedMap.size === 0) {
      this.mode = "done";
      this.lastActivityId = "done";
      return false;
    }
    this.mode = "waiting";
    this.lastActivityId = "waiting";
    this.deadline = Date.now() + 15000;
    this.status = "no eligible activity right now - re-scanning soon";
    return false;
  }
};
