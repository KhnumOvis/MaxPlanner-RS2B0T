// src/core/scheduler.js: Ordered main-loop scheduler stages (exact precedence preserved from MaxPlanner.runMainStep)
import { Execution, Shop, Trade } from "@rs2b0t/api";
import { isInWhiteWolfPass, isMountainTunnelTile, localTile, noteAlive, setWalkStop } from "./abiHelpers.js";

export const schedulerMethods = {
  async runMainStep() {
    if (await this.stepMaintenance())
      return;
    if (await this.watchdogTick())
      return;
    if (await this.stepNavigationSafety())
      return;
    if (await this.stepSkip())
      return;
    if (this.stepCannonReturn())
      return;
    // From here on a press on Skip breaks off a walk. The walks before this, out of danger or for the skip itself, go on.
    setWalkStop(() => this.isSkipWaiting());
    try {
      await this.runTaskSteps();
    } catch (err) {
      if (err?.name !== "WalkStopped")
        throw err;
    } finally {
      setWalkStop(null);
    }
  },

  async runTaskSteps() {
    if (await this.stepPreemptingSystems())
      return;
    if (await this.stepHubTradeGuards())
      return;
    if (await this.stepUpkeep())
      return;
    if (await this.stepActiveWork())
      return;
    if (await this.stepAuditOrRefresh())
      return;
    if (await this.stepForcedTask?.())
      return;
    if (await this.stepIdleOrDone())
      return;
    if (await this.stepHubOrderDispatch())
      return;
    if (await this.stepWaitOrListen())
      return;
    await this.stepActiveActivityTick();
  },

  async stepMaintenance() {
    this.trackProgress();
    this.saveState(false);
    this.noticeShopUnlocks();
    await this.meshTick();
    if (this.retryLoadState()) {
      this.status = "waiting: my saved state can't be read";
      noteAlive();
      this.wd.at = Date.now();
      await Execution.delayTicks(5);
      return true;
    }
    return !!await this.curePoison?.();
  },

  async stepNavigationSafety() {
    // Sync WWM pathfinder avoidZones & origin mainland side every tick
    this.syncWwmWalkBlock();

    // Hard White Wolf Mountain safety fence: if crossing is OFF, NO bot may step onto White Wolf Mountain
    // UNLESS it is actively running a quest that requires both sides (e.g. Family Crest, Merlin's Crystal, Biohazard, Heroes' Quest).
    if (!this.settings.bool("allowCrossWhiteWolf", false) && !this.isQuestCrossWwmAllowed() && isInWhiteWolfPass(localTile())
      && Date.now() > Math.max(this.tunnelMouthUntil ?? 0, this.wolfWalkUntil ?? 0)) {
      await this.retreatFromWhiteWolfMountain();
      return true;
    }

    // Whatever the job is, it goes on above ground.
    if (isMountainTunnelTile(localTile()) && !Trade.active()) {
      await this.leaveMountainTunnel();
      return true;
    }
    return false;
  },

  async stepPreemptingSystems() {
    // Top Priority: Active Quartermaster handoff preempts delegates & all regular activities immediately!
    if (this.mode === "mesh_transfer" || this.meshTransfer) {
      if (this.meshTransfer) {
        this.mode = "mesh_transfer";
        await this.runMeshTransferJob();
        return true;
      }
      this.mode = "waiting";
      this.needsReaudit = true;
    }

    // Top Priority: One-time Quartermaster fleet bank sync preempts peer immediately to update bank cache!
    if (this.mode === "mesh_bank_sync" || this.mesh.pendingBankSync) {
      if (this.mesh.pendingBankSync) {
        this.mode = "mesh_bank_sync";
        await this.runMeshBankSyncJob();
        return true;
      }
      this.mode = "waiting";
      this.needsReaudit = true;
    }

    // Top Priority: Active Fleet Quartermaster always owns loop (unless mid-hub-trade / order scan during buy_hub)
    if (this.mode === "mesh_quartermaster" && !this.activeDeal && !this.pendingOrder && !Trade.active()) {
      if (this.qmSession) {
        await this.runQuartermasterJob();
        return true;
      }
      this.mode = "waiting";
      this.needsReaudit = true;
    }

    // Active delegated built-in script owns the loop completely (with its own sustain, prep & safety)
    if (this.mode === "delegate") {
      if (this.delegate) {
        await this.runBuiltinTick();
        return true;
      }
      this.mode = "waiting";
      this.needsReaudit = true;
    }
    return false;
  },

  async stepHubTradeGuards() {
    // A hand-over between our two bots on a partner quest: questPartnerWindow checks who trades and what, and declines the rest.
    const questTrade = this.mode === "native_quest" && !!this.activeJob?.data?.ptrade;
    if (!this.isHubTradeEnabled()) {
      if (this.pendingOrder || this.activeDeal || this.readyCallouts.length > 0) {
        this.pendingOrder = null;
        this.activeDeal = null;
        this.readyCallouts = [];
      }
      if (Trade.active() && !questTrade) {
        this.log("declining trade (hub trading is OFF in settings)");
        await Trade.decline();
        return true;
      }
    } else if (Trade.active() || this.isAtTradingHub() || this.pendingOrder || this.activeDeal) {
      this.scanHubChat();
    }

    // Priority 0: If a trade window is actually open, own the loop
    if (Trade.active() && !questTrade) {
      await this.handleTrade();
      return true;
    }

    // Priority 0.5: If a vendor directly called our name ("Got your maple logs. Trade me, khnum."),
    // interrupt any scan or unaccepted trade request and trade them immediately!
    if (this.isHubTradeEnabled() && this.isAtTradingHub() && this.readyCallouts.length > 0) {
      const nextReady = this.popNextReadyCallout();
      if (nextReady && (!this.isQuartermasterHubBuying() || this.qmSession?.hubQueue?.some((x) => x.id === nextReady.id))) {
        this.pendingOrder = null;
        this.activeDeal = this.buildDealFromReadyCallout(nextReady);
        this.tradeStartedAt = Date.now();
        this.tradeLastRequestAt = 0;
        this.mode = "trade";
        await this.handleTrade();
        return true;
      }
    }
    return false;
  },

  async stepUpkeep() {
    const modeMeta = this.activityByMode.get(this.mode);
    // Upkeep: driven by Activity Registry metadata (always eat held food when allowed; never pull safe jobs off-site).
    const sustainAllowed = modeMeta ? (typeof modeMeta.allowSustain === "function" ? modeMeta.allowSustain(this.activeJob) : modeMeta.allowSustain) : true;
    if (!this.activeDeal && !this.pendingOrder && !Shop.isOpen() && sustainAllowed) {
      const allowBankFood = modeMeta ? (typeof modeMeta.allowBankFood === "function" ? modeMeta.allowBankFood(this.activeJob) : !!modeMeta.allowBankFood) : false;
      if (await this.sustain(false, allowBankFood))
        return true;
      const safeToClean = modeMeta ? (typeof modeMeta.allowClean === "function" ? modeMeta.allowClean(this.activeJob) : modeMeta.allowClean) : true;
      if (safeToClean && await this.cleanInventory())
        return true;
    }
    return false;
  },

  async stepActiveWork() {
    // Priority 1: Continue active trade request
    if (this.activeDeal) {
      await this.handleTrade();
      return true;
    }

    // Priority 2: Finish active item scan completely before trading or moving on
    if (this.pendingOrder) {
      await this.handlePendingOrder();
      return true;
    }

    // Priority 2.5: Active Fleet Quartermaster owns hub buying & 1-at-a-time Seers' distribution
    if (this.mode === "mesh_quartermaster") {
      if (this.qmSession) {
        await this.runQuartermasterJob();
        return true;
      }
      this.mode = "waiting";
      this.needsReaudit = true;
    }

    // Short of something in the middle of a quest, with the Quartermaster near: wait for him here
    if (this.resupply && await this.runResupplyWait())
      return true;
    if (this.qmHold && await this.runQmHold())
      return true;
    if (this.switchToHunt())
      return true;
    if (this.dropStaleQmJob())
      return true;
    if (this.breakForQuartermaster()) {
      await Execution.delayTicks(2);
      return true;
    }
    return false;
  },

  async stepAuditOrRefresh() {
    // Priority 3: One-time initial audit at nearest usable bank; thereafter scan live inventory + cached bank
    const resumingQuest = !!this.activeJob?.beforeAudit;
    const auditDue = (!this.hasAuditedBankOnce || this.forceBankAudit) && Date.now() >= (this.auditBankRetryAt ?? 0);
    if (auditDue && !resumingQuest) {
      await this.auditAtNearestBank();
      return true;
    }
    if ((this.needsReaudit || !this.reported) && !resumingQuest) {
      await this.refreshPlanFromLocalState(false);
      return true;
    }
    return false;
  },

  async stepIdleOrDone() {
    const isBusyMode = !!this.activityByMode.get(this.mode)?.busy;
    if (this.wantedMap.size === 0 && !this.activeJob && !isBusyMode) {
      const canScheduleMore = this.settings.bool("autoTrain", true)
        || (this.shouldAutoRunQuests() && this.readyForAIOQuester.length > 0)
        || this.settings.bool("autoSolveClues", true)
        || this.settings.bool("autoUtilities", true);
      if (canScheduleMore) {
        const snap = this.getSnapshot(true);
        await this.scheduleNextActivity(snap, { includeDelegates: true, skipAtHubListen: true });
        if (this.activeJob || this.delegate || (this.mode !== "waiting" && this.mode !== "done"))
          return true;
        if (this.settings.bool("autoTrain", true) && this.startTrainJob())
          return true;
      }
      if (this.releaseSkipped?.())
        return true;
      this.mode = "done";
      this.status = (this.readyForAIOQuester.length > 0
        ? `supplies banked! ${this.readyForAIOQuester.length} quest(s) ready`
        : "all planned supplies banked! press Stop");
      noteAlive();
      await Execution.delayTicks(10);
      return true;
    }
    return false;
  },

  async stepHubOrderDispatch() {
    // Priority 4: At Seers' hub -> check direct player seller OR start one item scan
    if (this.isHubTradeEnabled() && this.isAtTradingHub()) {
      const directDeal = this.pickDirectPlayerSeller();
      if (directDeal) {
        this.activeDeal = directDeal;
        this.tradeStartedAt = Date.now();
        this.tradeLastRequestAt = 0;
        this.mode = "trade";
        await this.handleTrade();
        return true;
      }

      const nextOrder = this.pickNextHubOrder();
      if (nextOrder) {
        await this.startHubOrder(nextOrder);
        return true;
      }
    }
    return false;
  },

  async stepWaitOrListen() {
    // Priority 5: Only go to Seers' Village bank when we actually need player/vendor trading
    if (this.mode === "listen" && this.hasShopWork()) {
      await this.chooseNextSelfSufficientJob();
    }
    if (this.mode === "waiting") {
      if (Date.now() >= this.deadline) {
        this.needsReaudit = true;
      }
      await Execution.delayTicks(5);
      return true;
    }
    if (this.mode === "listen") {
      if (!this.hasHubTradeWork()) {
        await this.chooseNextSelfSufficientJob();
        if (this.mode === "waiting") {
          await Execution.delayTicks(5);
          return true;
        }
      } else {
        if (!this.isAtTradingHub()) {
          await this.walkToTradingHub();
          return true;
        }
        if (Date.now() - this.lastProgressNote > 30000) {
          noteAlive();
          this.lastProgressNote = Date.now();
        }
        if (Date.now() < this.deadline) {
          const secsLeft = Math.max(0, Math.ceil((this.deadline - Date.now()) / 1000));
          this.status = `scanning Seers' chat (${secsLeft}s left)`;
          await Execution.delayTicks(2);
          return true;
        }
        this.logPriceBook();
        await this.chooseNextSelfSufficientJob();
      }
    }
    return false;
  },

  async stepActiveActivityTick() {
    // Priority 6: Unified Activity Registry tick dispatch
    const activeRunner = this.activityByMode.get(this.mode);
    if (activeRunner?.tick && this.activeJob) {
      await activeRunner.tick();
      return;
    }

    if (this.isHubTradeEnabled() && this.hasHubTradeWork()) {
      this.resetToHubListen();
    } else {
      this.mode = "waiting";
      this.deadline = Date.now() + 5000;
      this.status = "skipping Seers' listen - checking next task";
    }
    await Execution.delayTicks(5);
  }
};
