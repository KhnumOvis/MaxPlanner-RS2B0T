// src/MaxPlanner.js: Core bot class and main loop
import { Bank, Execution, Game, LoopingBot, Shop, Trade } from "@rs2b0t/api";
import { getTileCoords, invCoins, invUsed, isInWhiteWolfPass, isMountainTunnelTile, localTile, noteAlive } from "./core/abiHelpers.js";
import { meshMethods } from "./mesh/mesh.js";
import { cleanUsername } from "./core/chatParsers.js";
import { TRADING_HUB_NAME, TRADING_HUB_TILE } from "./data/world.js";
import { delegateMethods } from "./delegates/builtins.js";
import { pvmDelegateMethods } from "./delegates/pvm.js";
import { skillingDelegateMethods } from "./delegates/skilling.js";
import { barcrawlMethods } from "./quests/barcrawl.js";
import { mountainTunnelMethods } from "./services/navigation/mountainTunnel.js";
import { snapshotActivityMethods } from "./planner/snapshot.js";
import { navigationMethods } from "./services/navigation/navigation.js";
import { boatBridgeMethods } from "./services/navigation/boatBridge.js";
import { auditMethods } from "./planner/audit.js";
import { tradingHubMethods } from "./trading/hub.js";
import { upkeepMethods } from "./core/upkeep.js";
import { runtimeMethods } from "./core/runtime.js";
import { skillPlannerMethods } from "./planner/skillPlanner.js";
import { bankstandingMethods } from "./activities/skills/bankstanding.js";
import { smithingMethods } from "./activities/skills/smithing.js";
import { jewelryMagicMethods } from "./activities/skills/jewelryMagic.js";
import { runecraftMethods } from "./activities/skills/runecraft.js";
import { agilityMethods } from "./activities/skills/agility.js";
import { thievingFiremakingMethods } from "./activities/skills/thievingFiremaking.js";
import { fightKitMethods } from "./activities/combat/fightKit.js";
import { combatCannonMethods } from "./activities/combat/combatCannon.js";
import { gatheringEconomyMethods } from "./activities/skills/gatheringEconomy.js";
import { questSupplyMethods } from "./activities/quests/questSupplies.js";
import { questTrainingMethods } from "./activities/quests/questTraining.js";
import { sharedSiteMethods } from "./mesh/sharedSites.js";
import { questPartnerMethods } from "./activities/quests/questPartner.js";
import { shopAndToolsMethods } from "./activities/utilities/shopAndTools.js";
import { lootAndSkillingMethods } from "./activities/utilities/lootAndSkilling.js";
import { herblorePipelineMethods } from "./activities/skills/herblorePipeline.js";
import { amuletOrderMethods } from "./mesh/quartermaster/amuletOrder.js";
import { qmOrderMethods } from "./mesh/quartermaster/qmOrders.js";
import { supplyPolicyMethods } from "./mesh/supplyPolicy.js";
import { tradeLedgerMethods } from "./mesh/tradeLedger.js";
import { dropHuntMethods } from "./activities/combat/dropHunt.js";
import { pvmCampMethods } from "./activities/combat/pvmCamps.js";
import { exposeQmTrace, qmTraceExport, qmTrace } from "./mesh/quartermaster/qmTrace.js";
import { meshTransferMethods } from "./mesh/meshTransfer.js";
import { qmDeliveryMethods } from "./mesh/quartermaster/qmDelivery.js";
import { qmProductionMethods } from "./mesh/quartermaster/qmProduction.js";
import { meshQuartermasterMethods } from "./mesh/quartermaster/meshQuartermaster.js";
import { nativeQuestMethods } from "./activities/quests/nativeQuests.js";
import { listNativeQuestIds } from "./quests/registry.js";

// The client draws its chat window here (479x96 at 17,357).
const CHAT_OVERLAY = { x: 17, y: 357, w: 479, h: 96, row: 13 };

// Shown on the overlay and in the log, so an outdated copy is easy to spot.
const MAXPLANNER_VERSION = "10.38.17";

export class MaxPlanner extends LoopingBot {
  status = "starting";
  mode = "audit";
  reported = false;
  needsReaudit = true;
  hasAuditedBankOnce = false;
  auditWalkFails = 0;
  questFightClickAt = 0;
  questFightMisses = 0;
  questFightOn = null; // the monster we are really fighting: { job, index, id, at }
  questFightWalkLegs = 0;
  questsResumed = new Set;
  forceBankAudit = false;
  auditFails = 0;
  lastQuestReadAt = 0;
  activeBankInfo = { name: TRADING_HUB_NAME, tile: TRADING_HUB_TILE };
  lastMainlandSide = null;
  deadline = 0;
  summary = [];
  summaryLine = "";

  coins = 0;
  cachedBankOnly = new Map;
  bankStock = new Map;
  wantedMap = new Map;
  readyQuestNeeds = new Map;
  supplyHolds = new Map;
  supplyBlocked = new Map;
  lastSupplyBlocked = "";
  prepQuestId = null; // the quest we are collecting items for
  easierQuestWait = { id: null, since: 0 };
  nextQuestsFor = null; // the audit result nextQuests() was last worked out for
  nextQuestsAt = 0;
  nextQuestsList = [];
  collectedQuests = []; // quests whose items are together, oldest first
  questWantedIds = new Set;
  questReserved = new Map;
  questMap = new Map;
  questStatuses = [];
  nativeQuestFails = new Map();
  nativeQuestHolds = new Map();
  partnerQuestHolds = new Map(); // aioId -> how often a two-bot quest was held for its partner
  partnerAds = new Map(); // aioId -> what activities/quests/questPartner.js tells the mesh
  questItemsShort = new Set();
  readyForAIOQuester = [];
  delegate = null;
  delegateFailures = new Map;
  delegateWarned = new Set;
  lastBankSortAt = 0;
  barcrawlDone = false;
  xpMeter = { at: 0, last: null, skills: new Map };
  sourceFails = new Map; // "itemId@source:x,z" -> { fails, until }
  vendorTries = { key: "", count: 0 }; // tries in a row at one tool or fishing shop
  questDeaths = new Map; // quest -> { count, level }
  snapshot = null;
  activities = [];
  activityById = new Map;
  activityByMode = new Map;
  lastActivityId = "";
  reports = [];

  // Continuous hub chat scanner state
  recentChat = [];
  chatScannedCount = 0;
  heard = new Set;
  sellerOffers = new Map;
  buyerOffers = new Map;
  merchantBots = new Map;
  recentVendorQuotes = new Map;
  priceBook = new Map;
  focus = null;
  skillPlans = new Map;

  jewelryMixCounts = {};
  steelRunActive = false;

  rcRunCounts = { law: 0, nature: 0 };
  loggedLawQuestHint = false;
  loggedLawCapHit = false;
  agility = { brimhavenPaid: false, laps: 0, ticketsEarned: 0, taggedKey: null, lastHintKey: null };
  thieving = { stunnedUntil: 0, pickpockets: 0, stallSteals: 0, badSpots: new Map };
  firemaking = { fireBlockedAt: 0, burned: 0, laneIdx: 0, badSpots: new Map, badTiles: new Set };
  bankRouteFails = new Map;
  siteHolds = new Map;
  resolvedSpellNames = new Map;

  extraWanted = new Map;
  supplyAsks = new Map; // what this bot has asked the Quartermaster for: item id -> { qty, at }
  order = { rev: 0, since: 0, sig: "" }; // the list this bot last gave him
  stateUnread = undefined; // why the saved state could not be read; empty once it was, undefined before the start
  assignedQm = ""; // the Quartermaster this account belongs to, when the settings name none
  qmJobBook = []; // Quartermaster: who has which order, by name
  knownFleet = []; // Quartermaster: every bot he has met
  fleetStock = new Map; // Quartermaster: what he holds for the other bots, item id -> count. Never his own to use.

  toolUpgradeAsked = new Map;
  toolTransitActive = false;
  recentMsgDedupe = new Map;
  cannon = { ammo: 0, ammoAt: 0, burn: null, placedAt: 0, loadedFull: false, msg: {}, tile: null, xp: 0, xpAt: 0, noXpRounds: 0 };
  stallLockout = false;
  stallLockoutUntil = 0;
  stallStandAlt = false;
  cookFails = 0;
  lastJunkCheck = 0;
  readyCallouts = [];
  vendorDoesNotSell = new Set;
  lastOwnChat = { text: "", at: 0 };
  lastOrderedItemId = null;
  lastOrderedQty = 100;
  lastTradeSentAt = 0;
  priceHistory = new Map;
  gearAsked = new Map;
  combat = { deaths: [], specialsArmed: 0, lastSpecialArmAt: 0, lastSpecialWeapon: "" };
  wd = { sig: "", at: Date.now(), checkedAt: 0, warned: false, resets: [] };
  reauditThrash = { sig: "", hits: [] };
  prog = { last: null, lastAt: 0, gain: {}, ms: {}, startedAt: Date.now(), startTotal: null, savedAt: 0 };
  idNames = new Map;

  pendingOrder = null;
  activeDeal = null;
  tradeStartedAt = 0;
  tradeLastRequestAt = 0;
  blacklist = new Set;
  goldShortfallTarget = 0;

  activeJob = null;
  lockedTask = null;
  suspendedTask = null;
  jobTripsDone = 0;
  lastProgressNote = 0;
  seenProgress = new Set();
  overrunStep = null;
  mesh = {
    peerId: "",
    channelName: "",
    world: 0,
    seq: 0,
    transport: "none",
    bc: null,
    storageHandler: null,
    peers: new Map,
    recentPacketIds: new Map,
    pendingSnapshots: new Map,
    outbox: [],
    inboundQueue: [],
    lastBeatAt: 0,
    lastPruneAt: 0,
    lastStorageSyncAt: 0,
    lastMode: "",
    lastSpotKey: null,
    spotClaimedAt: 0,
    lastYieldAt: 0,
    intelSent: 0,
    intelReceived: 0,
    spotAvoids: 0,
    recentInboundKeys: new Map,
    digests: new Map,
    lastDigestAt: 0,
    lastMatchCheckAt: 0,
    transfersCompleted: 0,
    qmBuyCooldown: new Map,
    qmPingUrgent: false,
    qmReadyUrgent: false,
    qmSyncUrgent: false,
    lastMeshRole: "",
    qmInitialSyncDone: false,
    lastHandledSyncId: "",
    pendingBankSync: null,
    lastMilestoneSig: "",
    startedAt: 0
  };
  errorTelemetry = { total: 0, counts: new Map(), recent: [] };
  spellTeleFails = new Map();
  navTelemetry = { spellTeleports: 0, jewelryTeleports: 0, lastSpellTeleport: null };
  meshTransfer = null;
  qmSession = null;
  resupply = null; // waiting on the spot for the Quartermaster: { aioId, since, items, food }
  karamjaFare = { hired: false, packed: 0, crateFull: false, crateFails: 0, treeIdx: 0, treeMisses: 0, loggedTreeDiag: false };

  getMyName() {
    return cleanUsername(Game.myName());
  }

  isHubTradeEnabled() {
    return this.settings.bool("enableHubTrading", false);
  }

  qmTraceExport() { return qmTraceExport(this); }

  async onStart() {
    exposeQmTrace(this);
    await Execution.delayUntil(() => Game.ingame(), 0);
    this.initActivityRegistry();
    if (this.isHubTradeEnabled())
      this.seedConfiguredVendors();
    this.on("chat.message", (e) => this.hear(e.type, e.username, e.text));
    this.on("varp.changed", () => this.onNativeQuestVarpChanged());
    const t = getTileCoords(localTile());
    this.log(`MaxPlanner v${MAXPLANNER_VERSION} started as "${this.getMyName() || "unknown"}" @ (${t ? `${t.x}, ${t.z}, ${t.level}` : "unknown"})`);
    this.karamjaFare = { hired: false, packed: 0, crateFull: false, crateFails: 0, treeIdx: 0, treeMisses: 0, loggedTreeDiag: false };
    this.syncLiveStockFromCache();
    this.loadState();
    this.startBotMesh();
    this.logSettingsSummary();
    this.logDelegateHealth();
    const nativeQ = listNativeQuestIds();
    this.log(`Native quests ready (${nativeQ.length}): ${nativeQ.join(", ") || "none"}`);
  }

  onStop() {
    qmTrace(this, "stop");
    this.stopBotMesh(true);
    this.stopBuiltin("MaxPlanner stopped");
    if (this.stateUnread === "")
      this.saveState(true); // stopped before the start was through, there is nothing to save, only something to lose
  }

  stallDetails() {
    const f = this.focus ? `${this.focus.skill}/${this.focus.mode}` : "none";
    const jobTag = this.activeJob?.type ? `${this.activeJob.type}${this.activeJob.phase ? `/${this.activeJob.phase}` : ""}` : "none";
    return `mode=${this.mode} act=${this.lastActivityId || "none"} job=${jobTag} focus=${f} bank=${Bank.isOpen()} shop=${Shop.isOpen()} inv=${invUsed()}/28 status="${this.status}"`;
  }

  failureEvidence() {
    return {
      mode: this.mode,
      status: this.status,
      lastActivityId: this.lastActivityId || null,
      focus: this.focus ? `${this.focus.skill}/${this.focus.mode}` : null,
      activeJobType: this.activeJob?.type ?? (this.activeJob?.source?.kind ?? null),
      activeJobPhase: this.activeJob?.phase ?? null,
      bankOpen: Bank.isOpen(),
      shopOpen: Shop.isOpen(),
      invUsed: invUsed(),
      invCoins: invCoins(),
      cachedBankCoins: this.cachedBankOnly.get(995) ?? 0,
      needsReaudit: this.needsReaudit,
      forceBankAudit: this.forceBankAudit,
      toolTransitActive: this.toolTransitActive,
      mesh: {
        enabled: this.isMeshEnabled(),
        world: this.mesh.world || 0,
        transport: this.mesh.transport,
        peers: this.meshActivePeers().length,
        sameWorldPeers: this.meshSameWorldPeers().length,
        spotKey: this.mesh.lastSpotKey,
        intelSent: this.mesh.intelSent,
        intelReceived: this.mesh.intelReceived,
        spotAvoids: this.mesh.spotAvoids,
        transfersCompleted: this.mesh.transfersCompleted,
        activeTx: this.meshTransfer ? `${this.meshTransfer.role}/${this.meshTransfer.phase}/${this.meshTransfer.itemName}` : null,
        qmPhase: this.qmSession?.phase ?? null
      },
      combatSpecials: {
        specialsArmed: this.combat.specialsArmed ?? 0,
        lastSpecialWeapon: this.combat.lastSpecialWeapon || null
      },
      nativeQuest: this.activeJob?.type === "native_quest" ? { aioId: this.activeJob.aioId, stage: this.activeJob.stage } : null,
      nav: { ...this.navTelemetry },
      errors: this.errorTelemetrySummary()
    };
  }

  // --------------------------------------------------------------------------
  // Main decision loop
  // --------------------------------------------------------------------------
  async loop() {
    if (!Game.ingame()) {
      await Execution.delayTicks(5);
      return;
    }
    this.noteObservedProgress();
    if (this.overrunStep) {
      if (!this.overrunStep.done) {
        this.status = "waiting for a timed-out built-in script to end";
        await Execution.delayTicks(2);
        return;
      }
      this.overrunStep = null;
    }
    await this.runMainStep();
    if (Game.ingame())
      this.noteObservedProgress();
  }

  async runMainStep() {

    this.trackProgress();
    this.saveState(false);
    await this.meshTick();
    if (this.retryLoadState()) {
      this.status = "waiting: my saved state can't be read";
      noteAlive();
      this.wd.at = Date.now();
      await Execution.delayTicks(5);
      return;
    }

    // Watchdog runs BEFORE mesh/QM/delegate early returns so stalled handoffs, bank syncs, or QM shopping self-recover cleanly!
    if (await this.watchdogTick())
      return;

    // Sync WWM pathfinder avoidZones & origin mainland side every tick
    this.syncWwmWalkBlock();

    // Hard White Wolf Mountain safety fence: if crossing is OFF, NO bot may step onto White Wolf Mountain
    // UNLESS it is actively running a quest that requires both sides (e.g. Family Crest, Merlin's Crystal, Biohazard, Heroes' Quest).
    if (!this.settings.bool("allowCrossWhiteWolf", false) && !this.isQuestCrossWwmAllowed() && isInWhiteWolfPass(localTile())
      && Date.now() > Math.max(this.tunnelMouthUntil ?? 0, this.wolfWalkUntil ?? 0)) {
      await this.retreatFromWhiteWolfMountain();
      return;
    }

    // Whatever the job is, it goes on above ground.
    if (isMountainTunnelTile(localTile()) && !Trade.active()) {
      await this.leaveMountainTunnel();
      return;
    }

    // Top Priority: Active Quartermaster handoff preempts delegates & all regular activities immediately!
    if (this.mode === "mesh_transfer" || this.meshTransfer) {
      if (this.meshTransfer) {
        this.mode = "mesh_transfer";
        await this.runMeshTransferJob();
        return;
      }
      this.mode = "waiting";
      this.needsReaudit = true;
    }

    // Top Priority: One-time Quartermaster fleet bank sync preempts peer immediately to update bank cache!
    if (this.mode === "mesh_bank_sync" || this.mesh.pendingBankSync) {
      if (this.mesh.pendingBankSync) {
        this.mode = "mesh_bank_sync";
        await this.runMeshBankSyncJob();
        return;
      }
      this.mode = "waiting";
      this.needsReaudit = true;
    }

    // Top Priority: Active Fleet Quartermaster always owns loop (unless mid-hub-trade / order scan during buy_hub)
    if (this.mode === "mesh_quartermaster" && !this.activeDeal && !this.pendingOrder && !Trade.active()) {
      if (this.qmSession) {
        await this.runQuartermasterJob();
        return;
      }
      this.mode = "waiting";
      this.needsReaudit = true;
    }

    // Active delegated built-in script owns the loop completely (with its own sustain, prep & safety)
    if (this.mode === "delegate") {
      if (this.delegate) {
        await this.runBuiltinTick();
        return;
      }
      this.mode = "waiting";
      this.needsReaudit = true;
    }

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
        return;
      }
    } else if (Trade.active() || this.isAtTradingHub() || this.pendingOrder || this.activeDeal) {
      this.scanHubChat();
    }

    // Priority 0: If a trade window is actually open, own the loop
    if (Trade.active() && !questTrade) {
      await this.handleTrade();
      return;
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
        return;
      }
    }

    const modeMeta = this.activityByMode.get(this.mode);
    // Upkeep: driven by Activity Registry metadata (always eat held food when allowed; never pull safe jobs off-site).
    const sustainAllowed = modeMeta ? (typeof modeMeta.allowSustain === "function" ? modeMeta.allowSustain(this.activeJob) : modeMeta.allowSustain) : true;
    if (!this.activeDeal && !this.pendingOrder && !Shop.isOpen() && sustainAllowed) {
      const allowBankFood = modeMeta ? (typeof modeMeta.allowBankFood === "function" ? modeMeta.allowBankFood(this.activeJob) : !!modeMeta.allowBankFood) : false;
      if (await this.sustain(false, allowBankFood))
        return;
      const safeToClean = modeMeta ? (typeof modeMeta.allowClean === "function" ? modeMeta.allowClean(this.activeJob) : modeMeta.allowClean) : true;
      if (safeToClean && await this.cleanInventory())
        return;
    }

    // Priority 1: Continue active trade request
    if (this.activeDeal) {
      await this.handleTrade();
      return;
    }

    // Priority 2: Finish active item scan completely before trading or moving on
    if (this.pendingOrder) {
      await this.handlePendingOrder();
      return;
    }

    // Priority 2.5: Active Fleet Quartermaster owns hub buying & 1-at-a-time Seers' distribution
    if (this.mode === "mesh_quartermaster") {
      if (this.qmSession) {
        await this.runQuartermasterJob();
        return;
      }
      this.mode = "waiting";
      this.needsReaudit = true;
    }

    // Short of something in the middle of a quest, with the Quartermaster near: wait for him here
    if (this.resupply && await this.runResupplyWait())
      return;
    if (this.qmHold && await this.runQmHold())
      return;
    if (this.switchToHunt())
      return;
    if (this.dropStaleQmJob())
      return;
    if (this.breakForQuartermaster()) {
      await Execution.delayTicks(2);
      return;
    }

    // Priority 3: One-time initial audit at nearest usable bank; thereafter scan live inventory + cached bank
    const resumingQuest = !!this.activeJob?.beforeAudit;
    if ((!this.hasAuditedBankOnce || this.forceBankAudit) && !resumingQuest) {
      await this.auditAtNearestBank();
      return;
    }
    if ((this.needsReaudit || !this.reported) && !resumingQuest) {
      await this.refreshPlanFromLocalState(false);
      return;
    }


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
          return;
        if (this.settings.bool("autoTrain", true) && this.startTrainJob())
          return;
      }
      this.mode = "done";
      this.status = this.readyForAIOQuester.length > 0
        ? `supplies banked! ${this.readyForAIOQuester.length} quest(s) ready`
        : "all planned supplies banked! press Stop";
      noteAlive();
      await Execution.delayTicks(10);
      return;
    }

    // Priority 4: At Seers' hub -> check direct player seller OR start one item scan
    if (this.settings.bool("enableHubTrading", false) && this.isAtTradingHub()) {
      const directDeal = this.pickDirectPlayerSeller();
      if (directDeal) {
        this.activeDeal = directDeal;
        this.tradeStartedAt = Date.now();
        this.tradeLastRequestAt = 0;
        this.mode = "trade";
        await this.handleTrade();
        return;
      }

      const nextOrder = this.pickNextHubOrder();
      if (nextOrder) {
        await this.startHubOrder(nextOrder);
        return;
      }
    }

    // Priority 5: Only go to Seers' Village bank when we actually need player/vendor trading
    if (this.mode === "listen" && this.hasShopWork()) {
      await this.chooseNextSelfSufficientJob();
    }
    if (this.mode === "waiting") {
      if (Date.now() >= this.deadline) {
        this.needsReaudit = true;
      }
      await Execution.delayTicks(5);
      return;
    }
    if (this.mode === "listen") {
      if (!this.hasHubTradeWork()) {
        await this.chooseNextSelfSufficientJob();
        if (this.mode === "waiting") {
          await Execution.delayTicks(5);
          return;
        }
      } else {
        if (!this.isAtTradingHub()) {
          await this.walkToTradingHub();
          return;
        }
        if (Date.now() - this.lastProgressNote > 30000) {
          noteAlive();
          this.lastProgressNote = Date.now();
        }
        if (Date.now() < this.deadline) {
          const secsLeft = Math.max(0, Math.ceil((this.deadline - Date.now()) / 1000));
          this.status = `scanning Seers' chat (${secsLeft}s left)`;
          await Execution.delayTicks(2);
          return;
        }
        this.logPriceBook();
        await this.chooseNextSelfSufficientJob();
      }
    }

    // Priority 6: Unified Activity Registry tick dispatch (replaces hardcoded 20-mode if/else chain)
    const activeRunner = this.activityByMode.get(this.mode);
    if (activeRunner?.tick && this.activeJob) {
      await activeRunner.tick();
      return;
    }

    if (this.settings.bool("enableHubTrading", false) && this.hasHubTradeWork()) {
      this.resetToHubListen();
    } else {
      this.mode = "waiting";
      this.deadline = Date.now() + 5000;
      this.status = "skipping Seers' listen - checking next task";
    }
    await Execution.delayTicks(5);
  }

  // --------------------------------------------------------------------------
  // HUD Overlay
  // --------------------------------------------------------------------------
  onPaint(ctx) {
    this.sampleXp();
    if (this.mode === "delegate" && this.delegate?.bot && typeof this.delegate.bot.onPaint === "function") {
      try {
        this.delegate.bot.onPaint(ctx);
        return;
      } catch (err) { this.recordError("MaxPlanner:onPaint", err); }
    }
    const where = this.lastActivityId && this.lastActivityId !== this.mode ? `/${this.lastActivityId}` : "";
    const title = `MaxPlanner v${MAXPLANNER_VERSION}${this.isAlternativeRoute() ? " [ALT]" : ""} [${this.mode.toUpperCase()}${where}]: ${this.status}`;
    if (this.settings.str("overlayPosition", "chat") === "top")
      this.paintFullOverlay(ctx, title);
    else
      this.paintChatOverlay(ctx, title);
  }

  // Covers the chat window exactly; whatever does not fit is left out.
  paintChatOverlay(ctx, title) {
    const { x, y, w, h, row } = CHAT_OVERLAY;
    const next = this.upcomingActions();
    const xp = this.xpLines();
    const [maxLine, trainingLine] = this.progressLines();
    const lines = [title, next[0] && `Next: ${next[0]}`, ...xp, this.summaryLine, trainingLine, this.meshHudLine(), next[1] && `Then: ${next[1]}`, maxLine]
      .filter(Boolean).slice(0, Math.floor(h / row));
    ctx.fillStyle = "rgb(20, 18, 14)";
    ctx.fillRect(x, y, w, h);
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.font = "11px monospace";
    ctx.fillStyle = "#ffb15b";
    const fits = Math.floor((w - 8) / ctx.measureText("M").width);
    lines.forEach((line, i) => {
      ctx.fillStyle = xp.includes(line) ? "#8fe388" : "#ffb15b";
      ctx.fillText(line.length > fits ? `${line.slice(0, fits - 1)}…` : line, x + 4, y + 11 + i * row);
    });
  }

  paintFullOverlay(ctx, title) {
    const lines = [
      title,
      `Bank: ${this.activeBankInfo?.name ?? "nearest usable"} | Trade hub: ${this.settings.bool("enableHubTrading", false) ? TRADING_HUB_NAME : "off"}`,
      ...this.xpLines(),
      ...this.summary,
      ...this.upcomingActions().slice(0, 2).map((a, i) => `Next ${i + 1}: ${a}`),
      ...this.progressLines(),
      this.isHubTradeEnabled()
        ? `Chat scanned: ${this.chatScannedCount} | Ready queue: ${this.readyCallouts.length} | Skipped: ${this.vendorDoesNotSell.size}`
        : "Hub trading: OFF (enable enableHubTrading in settings to trade at Seers')",
      this.meshHudLine()
    ];
    ctx.font = "12px monospace";
    const x = 10;
    const y = 38;
    const w = Math.max(300, ...lines.map((l) => ctx.measureText(l).width + 16));
    const h = lines.length * 15 + 10;
    ctx.fillStyle = "rgba(0, 0, 0, 0.62)";
    ctx.fillRect(x - 4, y - 14, w, h);
    ctx.fillStyle = "#ffb15b";
    lines.forEach((line, i) => ctx.fillText(line, x + 2, y + i * 15));
  }
}

Object.assign(
  MaxPlanner.prototype,
  delegateMethods,
  pvmDelegateMethods,
  skillingDelegateMethods,
  barcrawlMethods,
  mountainTunnelMethods,
  snapshotActivityMethods,
  navigationMethods,
  boatBridgeMethods,
  auditMethods,
  tradingHubMethods,
  upkeepMethods,
  runtimeMethods,
  meshMethods,
  skillPlannerMethods,
  bankstandingMethods,
  smithingMethods,
  jewelryMagicMethods,
  runecraftMethods,
  agilityMethods,
  thievingFiremakingMethods,
  combatCannonMethods,
  fightKitMethods,
  gatheringEconomyMethods,
  questSupplyMethods,
  questTrainingMethods,
  sharedSiteMethods,
  questPartnerMethods,
  shopAndToolsMethods,
  lootAndSkillingMethods,
  herblorePipelineMethods,
  pvmCampMethods,
  dropHuntMethods,
  amuletOrderMethods,
  supplyPolicyMethods,
  qmOrderMethods,
  tradeLedgerMethods,
  meshTransferMethods,
  meshQuartermasterMethods,
  qmDeliveryMethods,
  qmProductionMethods,
  nativeQuestMethods
);
