// src/planner/snapshot.js: Strict Top-Priority Quest Execution & Requirements Gate
import { Game, Skills } from "@rs2b0t/api";
import { activityRegistryMethods } from "../core/activityRegistry.js";
import { isKaramjaTile, isSameSideOfMountain, localTile, rethrowStop } from "../core/abiHelpers.js";
import { QUEST_START, normQuest, normalizeQuestStatus, questNeedsFullKit, questRequirements } from "../data/quests.js";
import { getNativeQuest, isNativeQuest } from "../quests/registry.js";
import { SKILLS, levelForXp } from "./engine.js";

export const snapshotActivityMethods = {
  ...activityRegistryMethods,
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
      if (act.isDelegate && !includeDelegates || this.isSkipped?.(`activity:${actId}`))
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

    const forced = this.forcedTask?.();
    if (forced) {
      this.startForcedTask(forced);
      return true;
    }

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
      if (act.isDelegate && !includeDelegates || this.isSkipped?.(`activity:${act.id}`))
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
    if (includeDelegates) {
      if (this.releaseSkipped?.())
        this.deadline = 0;
      else
        this.skipChoosing = 0; // there is none
    }
    return false;
  }
};
