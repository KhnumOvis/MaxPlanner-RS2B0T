// src/MaxPlanner.js: Core bot class and main loop
import { Bank, ChatDialog, Execution, Game, LoopingBot, Shop } from "@rs2b0t/api";
import { getTileCoords, haltWalk, invCoins, invUsed, localTile } from "./core/abiHelpers.js";
import { schedulerMethods } from "./core/scheduler.js";
import { paintButtonStrip, paintChatOverlay, paintFullOverlay, paintMinimized } from "./ui/overlay.js";
import { paintEtaPanel } from "./ui/qmEtaOverlay.js";
import { forcedTaskMethods } from "./core/forcedTasks.js";
import { playerControlMethods } from "./core/playerControls.js";
import { meshMethods } from "./mesh/mesh.js";
import { cleanUsername } from "./core/chatParsers.js";
import { TRADING_HUB_NAME, TRADING_HUB_TILE } from "./data/world.js";
import { delegateMethods } from "./delegates/builtins.js";
import { pvmDelegateMethods } from "./delegates/pvm.js";
import { skillingDelegateMethods } from "./delegates/skilling.js";
import { barcrawlMethods } from "./quests/barcrawl.js";
import { dramenStaffMethods } from "./quests/lostcity.js";
import { zanarisMethods } from "./services/navigation/zanaris.js";
import { mountainTunnelMethods } from "./services/navigation/mountainTunnel.js";
import { snapshotActivityMethods } from "./planner/snapshot.js";
import { navigationMethods } from "./services/navigation/navigation.js";
import { shopUnlockMethods } from "./services/shopUnlocks.js";
import { boatBridgeMethods } from "./services/navigation/boatBridge.js";
import { auditMethods } from "./planner/audit.js";
import { tradingHubMethods } from "./trading/hub.js";
import { upkeepMethods } from "./core/upkeep.js";
import { runtimeMethods } from "./core/runtime.js";
import { giveUpMethods } from "./core/giveUp.js";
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
import { timedChoppingMethods } from "./core/tickManipulation/timedChopping.js";
import { dropCatchMethods } from "./activities/skills/dropCatch.js";
import { questSupplyMethods } from "./activities/quests/questSupplies.js";
import { questTrainingMethods } from "./activities/quests/questTraining.js";
import { sharedSiteMethods } from "./mesh/sharedSites.js";
import { questPartnerMethods } from "./activities/quests/questPartner.js";
import { shopAndToolsMethods } from "./activities/utilities/shopAndTools.js";
import { lootAndSkillingMethods } from "./activities/utilities/lootAndSkilling.js";
import { herblorePipelineMethods } from "./activities/skills/herblorePipeline.js";
import { amuletOrderMethods } from "./mesh/quartermaster/amuletOrder.js";
import { shopOrderMethods } from "./mesh/quartermaster/shopOrder.js";
import { unlockAdviceMethods } from "./mesh/quartermaster/unlockAdvice.js";
import { qmOrderMethods } from "./mesh/quartermaster/qmOrders.js";
import { supplyPolicyMethods } from "./mesh/supplyPolicy.js";
import { tradeLedgerMethods } from "./mesh/tradeLedger.js";
import { dropHuntMethods } from "./activities/combat/dropHunt.js";
import { pvmCampMethods } from "./activities/combat/pvmCamps.js";
import { exposeQmTrace, qmTraceExport, qmTrace } from "./mesh/quartermaster/qmTrace.js";
import { meshTransferMethods } from "./mesh/meshTransfer.js";
import { qmDeliveryMethods } from "./mesh/quartermaster/qmDelivery.js";
import { etaLogLine, qmEtaMethods } from "./mesh/quartermaster/qmEta.js";
import { qmProductionMethods } from "./mesh/quartermaster/qmProduction.js";
import { meshQuartermasterMethods } from "./mesh/quartermaster/meshQuartermaster.js";
import { nativeQuestMethods } from "./activities/quests/nativeQuests.js";
import { listNativeQuestIds } from "./quests/registry.js";

// Shown on the overlay and in the log, so an outdated copy is easy to spot.
const MAXPLANNER_VERSION = "10.41.0";
const CHAT_CLEAR_MS = 1200; // two game ticks: between two pages of a dialogue the chat box is empty for a moment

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
  auditBankRetryAt = 0;
  auditFails = 0;
  lastQuestReadAt = 0;
  shopWatch = { at: 0, qp: null, open: new Set(), locked: new Set() }; // services/shopUnlocks.js
  activeBankInfo = { name: TRADING_HUB_NAME, tile: TRADING_HUB_TILE };
  lastMainlandSide = null;
  deadline = 0;
  summary = [];
  summaryLine = "";
  chatBusyUntil = 0;
  logMinimized = false; // only the heading and the buttons, so the player can watch the chat and dialogues
  logControls = null;
  logNote = null;
  pausedAt = 0;
  nudgedAt = 0;
  skipRequest = null;
  skipped = new Set; // "skill:x", "quest:x", "activity:x" or "trade:x": not again before another task
  skippedAt = 0;
  skipChoosing = 0; // since when the bot looks for a new task after a skip
  otherTask = null; // worked on since the last skip
  forcedTaskReleased = false; // Force Task (core/forcedTasks.js) ends with Skip, until the next start
  forcedTaskRest = null;
  forcedTaskSaid = "";
  sealedQuest = null; // skipped where only the quest leads out
  cannonLeft = null; // the bot can't get its cannon back: { why, tile } for the player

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
  towerExitAttempts = 0;
  questLogAwaited = false;
  heroGangSeen = null;
  dragonGearFails = 0;
  banksOutOfReach = 0;
  passingMountain = false;
  wolfWalkUntil = 0;
  tunnelTarget = null;
  tunnelMouthUntil = 0;
  fareRequest = null;
  fareRun = null;
  _boatFareEatTried = null;
  _boatFareEquipTried = null;
  _boatFareDropFailed = null;
  _boatFareLoggedPackDiag = false;
  _keepIds = null;
  _runnerGuardState = null;
  _limits = null;
  _limitsRaw = undefined;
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
  stateRetryAt = 0;
  stateWarnedAt = 0;
  appliedTx = [];
  ledger = null;
  ledgerUnread = undefined;
  ledgerReadAt = 0;
  ledgerWarnedAt = 0;
  ledgerRefused = false;
  ledgerRetryAt = 0;
  qmHold = null;
  resupplyPausedUntil = 0;
  meshOffWarned = false;
  noQmSince = 0; // since when no Quartermaster has shown up, and when that was last in the log
  noQmWarnedAt = 0;
  metQm = null; // the name in the settings, or "", with which one was met
  clueHeldLogged = "";
  lowBidders = new Map(); // "trader:item id" -> until when nothing of it is offered to him
  huntDeaths = new Map();
  fightBlocks = new Map(); // training spot -> until when this bot stays away, after dying there again and again
  assignedQm = ""; // the Quartermaster this account belongs to, when the settings name none
  qmJobBook = []; // Quartermaster: who has which order, by name
  knownFleet = []; // Quartermaster: every bot he has met
  fleetStock = new Map; // Quartermaster: what he holds for the other bots, item id -> count. Never his own to use.

  toolUpgradeAsked = new Map;
  toolTransitActive = false;
  recentMsgDedupe = new Map;
  cannon = { ammo: 0, ammoAt: 0, burn: null, placedAt: 0, loadedFull: false, msg: {}, tile: null, trip: null, xp: 0, xpAt: 0, noXpRounds: 0 };
  stallLockout = false;
  stallLockoutUntil = 0;
  stallStandAlt = false;
  poisonedUntil = 0;
  lastJunkCheck = 0;
  readyCallouts = [];
  vendorDoesNotSell = new Set;
  lastOwnChat = { text: "", at: 0 };
  lastOrderedItemId = null;
  lastOrderedQty = 100;
  lastTradeSentAt = 0;
  priceHistory = new Map;
  gearAsked = new Map;
  combat = { deaths: [], spotDeaths: new Map(), specialsArmed: 0, lastSpecialArmAt: 0, lastSpecialWeapon: "" };
  wd = { sig: "", at: Date.now(), checkedAt: 0, warned: false, resets: [] };
  reauditThrash = { sig: "", hits: [] };
  prog = { last: null, lastAt: 0, gain: {}, ms: {}, startedAt: Date.now(), startTotal: null, savedAt: 0, saveFailedAt: 0 };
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
    qmJobItems: new Map,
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
  navTelemetry = { spellTeleports: 0, jewelryTeleports: 0, shortcutsUsed: 0, failedTeleports: 0, tilesSaved: 0, lastSpellTeleport: null, lastShortcut: null };
  meshTransfer = null;
  qmSession = null;
  qmEtaTrack = null; // the bot's own way to the Quartermaster, for the display on his side (mesh/quartermaster/qmEta.js)
  qmEtaSeen = null; // Quartermaster: the newest reading of the bot he waits for
  qmEtaRetryAt = 0;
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
    this.installLogControls();
    this.installTickPort();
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
    this.log(`travel: ${this.navTelemetrySummary()}`);
    const { total, byTag } = this.errorTelemetrySummary();
    if (total > 0)
      this.log(`errors: ${Object.entries(byTag).map(([tag, count]) => `${tag} x${count}`).join(", ")}`);
    this.logControls?.remove();
    this.onCannonStop?.();
    this.stopBotMesh(true);
    this.stopBuiltin("MaxPlanner stopped");
    if (this.stateUnread === "")
      this.saveState(true); // stopped before the start was through, there is nothing to save, only something to lose
  }

  // Called by the client when the script fails.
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

  stallDetails() {
    const f = this.focus ? `${this.focus.skill}/${this.focus.mode}` : "none";
    const jobTag = this.activeJob?.type ? `${this.activeJob.type}${this.activeJob.phase ? `/${this.activeJob.phase}` : ""}` : "none";
    return `mode=${this.mode} act=${this.lastActivityId || "none"} job=${jobTag} focus=${f} bank=${Bank.isOpen()} shop=${Shop.isOpen()} inv=${invUsed()}/28 status="${this.status}"`;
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

  // --------------------------------------------------------------------------
  // HUD Overlay (delegated to pure src/ui/overlay.js renderers)
  // --------------------------------------------------------------------------
  // A dialogue, a make menu or a level-up message has the chat box, or had it a moment ago.
  isChatBusy() {
    if (ChatDialog.isOpen())
      this.chatBusyUntil = Date.now() + CHAT_CLEAR_MS;
    return Date.now() < this.chatBusyUntil;
  }

  onPaint(ctx) {
    this.logControls?.publish([], []); // the client has just wiped the last frame
    haltWalk();
    this.sampleXp();
    this.keepLoggedIn();
    const eta = this.qmEtaForPaint();
    const where = this.lastActivityId && this.lastActivityId !== this.mode ? `/${this.lastActivityId}` : "";
    const view = {
      heading: `MaxPlanner v${MAXPLANNER_VERSION}`,
      statusLine: `${this.isAlternativeRoute() ? "[ALT] " : ""}[${this.mode.toUpperCase()}${where}]: ${this.status}`,
      bankName: this.activeBankInfo?.name ?? "nearest usable",
      tradeHubLabel: this.isHubTradeEnabled() ? TRADING_HUB_NAME : "off",
      next: this.upcomingActions(),
      xp: this.xpLines(),
      progress: this.progressLines(),
      summary: this.summary,
      summaryLine: this.summaryLine,
      meshHudLine: this.meshHudLine(),
      hubLine: this.isHubTradeEnabled()
        ? `Chat scanned: ${this.chatScannedCount} | Ready queue: ${this.readyCallouts.length} | Skipped: ${this.vendorDoesNotSell.size}`
        : "Hub trading: OFF (enable enableHubTrading in settings to trade at Seers')"
    };
    if (eta?.where === "log") {
      view.etaLine = etaLogLine(eta);
      if (this.mode === "mesh_quartermaster")
        view.next = view.next.slice(0, 1); // the second says who he waits for, as the new line does: nothing else is pushed out
    }
    let taken = null; // what the log covers in this frame
    try {
      const buttons = this.logButtonState();
      const onTop = this.settings.str("overlayPosition", "chat") === "top";
      const talking = this.isChatBusy();
      let drawn = null;
      if (onTop) {
        taken = [paintFullOverlay(ctx, view)];
        if (buttons && (!talking || buttons.paused))
          drawn = paintButtonStrip(ctx, buttons);
      } else if (buttons && (this.logMinimized || (talking && buttons.paused)))
        drawn = paintMinimized(ctx, view.heading, buttons, this.logMinimized); // clear of dialogues, so it can stay
      else if (!talking)
        drawn = paintChatOverlay(ctx, view, buttons);
      this.logControls?.publish(drawn?.areas ?? [], drawn?.buttons ?? []);
      taken = [...(taken ?? []), ...(drawn?.areas ?? [])];
    } catch (err) { this.recordError("MaxPlanner:onPaint", err); }
    if (eta?.where === "panel" && taken) {
      try {
        paintEtaPanel(ctx, eta, taken);
      } catch (err) { this.noteQmEtaError(err); }
    }
  }
}

Object.assign(
  MaxPlanner.prototype,
  schedulerMethods,
  forcedTaskMethods,
  playerControlMethods,
  delegateMethods,
  pvmDelegateMethods,
  skillingDelegateMethods,
  barcrawlMethods,
  dramenStaffMethods,
  zanarisMethods,
  mountainTunnelMethods,
  snapshotActivityMethods,
  navigationMethods,
  shopUnlockMethods,
  boatBridgeMethods,
  auditMethods,
  tradingHubMethods,
  upkeepMethods,
  runtimeMethods,
  giveUpMethods,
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
  timedChoppingMethods,
  dropCatchMethods,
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
  shopOrderMethods,
  unlockAdviceMethods,
  supplyPolicyMethods,
  qmOrderMethods,
  tradeLedgerMethods,
  meshTransferMethods,
  meshQuartermasterMethods,
  qmDeliveryMethods,
  qmEtaMethods,
  qmProductionMethods,
  nativeQuestMethods
);
