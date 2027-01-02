// src/mesh/mesh.js: Bot Mesh v3.8: Shared Ready-Quest Item Needs + Full 19-Skill Peer Telemetry
import { Bank, ChatDialog, Equipment, Game, Inventory, Quests, SettingsStore, Skills, Trade } from "@rs2b0t/api";
import { countHeld, getTileCoords, idsForItem, inHuntingDungeon, isAltarPlaneTile, isBrimhavenArenaTile, isEntranaTile, isKaramjaTile, isWithinTile, localTile, mountainSideOfTile, stepBracket, planarDist } from "../core/abiHelpers.js";
import { cleanUsername, normalizeName } from "../core/chatParsers.js";
import { storeKeysWithPrefix, storeRead, storeRemove, storeWrite } from "../core/persistence.js";
import { COINS_ID, itemName, lcName, n } from "../data/items.js";
import { BANKS_2004_LIST } from "../data/world.js";
import { isQuestComplete, isQuestNotStarted } from "../data/quests.js";
import { SHOP_PATH_QUESTS } from "../services/unlockPath.js";
import { SKILLS, evaluateQuests } from "../planner/engine.js";

export var MESH_PROTOCOL_VERSION = 2;
var MESH_HEARTBEAT_MS = 5000;
var MESH_PEER_TTL_MS = 45000;
var MESH_BACKGROUND_BEAT_MS = 9000;
var MESH_STORAGE_SYNC_MS = 8000;
var MESH_INTEL_DEDUPE_MS = 4000;
var MESH_YIELD_HOLD_MS = 15000;
var MESH_OUTBOX_MAX = 32;
var MESH_OUTBOX_TTL_MS = 45000;
var MESH_PACKET_DEDUPE_TTL_MS = MESH_OUTBOX_TTL_MS + 15000;
var MESH_DIGEST_INTERVAL_MS = 60000;
var MESH_DIGEST_TTL_MS = 150000;
var MESH_BANK_CACHE_TTL_MS = 600000;


function makeMeshPeerId() {
  return `mp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function meshRegionForTile(tile) {
  const c = getTileCoords(tile);
  if (!c)
    return "unknown";
  if (isKaramjaTile(c))
    return "karamja";
  return mountainSideOfTile(c);
}

function meshStoragePrefix(kind, channelName) {
  return `maxplanner:mesh:${kind}:${String(channelName || "maxplanner:mesh:v1").trim()}:`;
}

function meshPeerStoragePrefix(ch) { return meshStoragePrefix("peer", ch); }
function meshPeerStorageKey(ch, id) { return `${meshStoragePrefix("peer", ch)}${id}`; }
function meshOutboxStoragePrefix(ch) { return meshStoragePrefix("outbox", ch); }
function meshOutboxStorageKey(ch, id) { return `${meshStoragePrefix("outbox", ch)}${id}`; }
function meshBankCacheStoragePrefix(ch) { return meshStoragePrefix("bankcache", ch); }
function meshBankCacheStorageKey(ch, id) { return `${meshStoragePrefix("bankcache", ch)}${id}`; }

function meshQmDirectiveStorageKey(channelName) {
  return `maxplanner:mesh:qm_directive:${String(channelName || "maxplanner:mesh:v1").trim()}`;
}

function detectMeshWorld() {
  const parsePosInt = (v) => {
    const num = Number(v);
    return Number.isInteger(num) && num > 0 && num < 10000 ? num : 0;
  };
  const probes = [
    () => globalThis?.rs2b0t?.world,
    () => {
      const search = globalThis?.location?.search;
      if (!search || typeof URLSearchParams !== "function")
        return 0;
      const params = new URLSearchParams(search);
      return params.get("world") ?? params.get("w") ?? 0;
    }
  ];
  for (const fn of probes) {
    try {
      const w = parsePosInt(fn());
      if (w > 0)
        return w;
    } catch { /* ignore */ }
  }
  return 0;
}

export function isSameMeshWorld(worldA, worldB) {
  const a = Number(worldA) || 0;
  const b = Number(worldB) || 0;
  return a === 0 || b === 0 || a === b;
}

function meshHashJitter(str, spreadMs) {
  let h = 2166136261;
  const s = String(str ?? "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % Math.max(1, spreadMs);
}

const BREAK_TRY_MS = 60000;
const BREAK_WALK_MS = 600000; // it has left the fight and is on its way to a bank
const BREAK_PAUSE_MS = 300000;

export const meshMethods = {
  isMeshEnabled() {
    return this.settings.bool("enableBotMesh", true);
  },

  getConfiguredQuartermasterName() {
    return normalizeName(this.settings.str("quartermasterName", ""));
  },

  getMeshRole() {
    const cfgQm = this.getConfiguredQuartermasterName();
    if (cfgQm) {
      const myNorm = normalizeName(this.getMyName());
      return (myNorm && myNorm === cfgQm) ? "quartermaster" : "peer";
    }
    const raw = String(this.settings.str("meshRole", "peer") ?? "peer").trim().toLowerCase();
    const compact = raw.replace(/[\s_-]+/g, "");
    return (compact === "quartermaster" || compact === "qm") ? "quartermaster" : "peer";
  },

  isDesignatedQuartermaster() {
    return this.isMeshEnabled() && this.getMeshRole() === "quartermaster";
  },

  // True ONLY for the single elected Quartermaster leader on this world.
  // Prevents shared SettingsStore (meshRole="quartermaster" across all MultiBox tabs) from blocking peers!
  isActiveQuartermasterLeader(now = Date.now()) {
    if (!this.isDesignatedQuartermaster())
      return false;
    const leader = this.meshElectQuartermaster(now);
    return !!(leader && leader.isSelf);
  },

  // Fast 1-tick interrupt check for long-running loops (spinning, smelting, fletching, cooking, stall, delegates)
  hasUrgentQmInterrupt() {
    const m = this.mesh;
    if (!m || !this.isMeshEnabled())
      return false;
    const isLeader = this.isActiveQuartermasterLeader();
    if (isLeader) {
      m.qmSyncUrgent = false;
      m.qmPingUrgent = false;
      return !!m.qmReadyUrgent && (!!this.qmSession || !!(this.meshTransfer?.isQmBundle && this.meshTransfer.role === "donor"));
    }
    m.qmReadyUrgent = false;
    if (m.qmSyncUrgent || m.qmPingUrgent)
      return true;
    const now = Date.now();
    const dir = this.readQmDirective(now);
    if (dir && dir.from && dir.from !== m.peerId && isSameMeshWorld(dir.world, this.getMeshWorld())) {
      if (dir.type === "QM_SYNC_BANKS" && dir.syncId && m.lastHandledSyncId !== dir.syncId && m.pendingBankSync?.syncId !== dir.syncId) {
        const doneIds = Array.isArray(dir.doneIds) ? dir.doneIds : [];
        if (!doneIds.includes(m.peerId) && !this.canAcceptQmSyncReason() && this.isAuthorizedQuartermasterSender(dir, now)) {
          m.qmSyncUrgent = true;
          return true;
        }
      }
      if (dir.type === "QM_PING" && dir.to === m.peerId && dir.txId
        && m.lastDeclinedTxId !== dir.txId
        && !(this.meshTransfer?.isQmBundle && this.meshTransfer.txId === dir.txId)
        && this.canAcceptQmPreempt(dir.txId) && this.isAuthorizedQuartermasterSender(dir, now)) {
        m.qmPingUrgent = true;
        return true;
      }
    }
    return false;
  },

  getMeshChannelName() {
    return "maxplanner:mesh:v1";
  },

  getMeshWorld() {
    const detected = detectMeshWorld();
    if (detected > 0)
      this.mesh.world = detected;
    return this.mesh.world || 0;
  },

  // The same world, but nothing is noted.
  peekMeshWorld() {
    return detectMeshWorld() || this.mesh.world || 0;
  },

  currentMeshSpotKey() {
    const job = this.activeJob;
    const shared = this.sharedSiteKey();
    if (shared)
      return shared;
    if (this.mode === "pickup" && job?.spawn)
      return this.pickupSpotKey(job.id, job.spawn);
    if (this.mode === "gather" && job?.source) {
      const src = job.source;
      const tile = src.tile ?? src.flaxTile;
      return src.spotKey ?? this.gatherSpotKey(job.id, tile);
    }
    if (this.mode === "gnome_magic" && job) {
      return `gnome_magic:${(job.standIdx ?? 0) % 3}`;
    }
    if (this.mode === "pvm_camp" && job?.campKey) {
      if (job.campKey === "rockcrab")
        return `pvm:rockcrab:${job.spotIdx ?? 0}`;
      if (job.campKey === "chaosdruid")
        return `pvm:chaosdruid:${lcName(job.subSpot || "default")}`;
      if (job.campKey === "hillgiant")
        return `pvm:hillgiant:${job.spotIdx ?? 0}`;
      return `pvm:${job.campKey}`;
    }
    if (this.mode === "shop" && job?.shop) {
      return `shop:${lcName(job.shop.npc)}:${job.id}`;
    }
    if (this.mode === "agility" && typeof job?.pipeLane === "number")
      return `gnome_pipe:${job.pipeLane}`;
    if (this.mode === "thieving" && job?.target) {
      if (job.target.kind === "cake_stall" || job.target.kind === "tea_stall")
        return `stall:${job.target.kind}`;
      return `thieving:${lcName(job.target.label)}`;
    }
    if (this.mode === "firemaking" && job?.spot) {
      const idx = (job.laneIdx ?? 0) % Math.max(1, job.spot.lanes?.length ?? 1);
      return `fm:${lcName(job.spot.label)}:${idx}`;
    }
    return null;
  },

  buildMeshSkillsSnapshot() {
    const levels = {};
    for (const sk of SKILLS)
      levels[sk] = Math.max(1, Number(Skills.level(sk) ?? 1) || 1);
    return levels;
  },

  buildMeshQuestsSnapshot() {
    let qp = null;
    try {
      const val = Quests.points();
      if (typeof val === "number" && Number.isFinite(val))
        qp = val;
    } catch (err) { this.recordError("mesh:buildMeshQuestsSnapshot", err); }
    let doneCount = 0;
    for (const st of this.questMap.values()) {
      if (isQuestComplete(st))
        doneCount++;
    }
    // Quests that open a shop and those before them, by name. Before the quest list was read there is nothing to say about them.
    const forShops = this.questMap.size > 0 ? Object.fromEntries(SHOP_PATH_QUESTS.map((q) => [q, isQuestComplete(this.questMap.get(q))])) : {};
    return {
      ...forShops,
      lostCity: isQuestComplete(this.questMap.get("lost city")),
      dragonSlayer: isQuestComplete(this.questMap.get("dragon slayer")),
      heroesQuest: isQuestComplete(this.questMap.get("heroes' quest")),
      legendsQuest: isQuestComplete(this.questMap.get("legends' quest")),
      waterfall: isQuestComplete(this.questMap.get("waterfall quest")),
      "dwarf cannon": isQuestComplete(this.questMap.get("dwarf cannon")),
      qp,
      doneCount
    };
  },

  // Live missing item shortfalls ONLY for quests whose skill & Quest Point requirements are ALREADY met!
  buildMeshReadyQuestNeeds(liveBankItems = null) {
    // With quests switched off, what it asked for is still on the list
    const quests = this.shouldPrepQuests() && this.questMap?.size > 0;
    if (!quests && !this.supplyAsks?.size)
      return [];
    if (!this.hasAuditedBankOnce && !Array.isArray(liveBankItems) && !Bank.isOpen())
      return [];

    const stock = new Map();
    const addItem = (id, qty) => {
      if (typeof id === "number" && id > 0 && qty > 0)
        stock.set(id, (stock.get(id) ?? 0) + qty);
    };
    if (Array.isArray(liveBankItems)) {
      for (const item of liveBankItems) {
        if (item)
          addItem(this.normalizeItemId(item), item.count ?? 1);
      }
    } else if (Bank.isOpen()) {
      for (const item of Bank.items()) {
        if (item)
          addItem(this.normalizeItemId(item), item.count ?? 1);
      }
    } else {
      for (const [id, qty] of this.cachedBankOnly)
        addItem(id, qty);
    }
    for (const item of Inventory.items()) {
      if (item)
        addItem(this.normalizeItemId(item), item.count ?? 1);
    }
    for (const item of Equipment.items()) {
      if (item)
        addItem(this.normalizeItemId(item), item.count ?? 1);
    }

    const xp = Object.fromEntries(SKILLS.map((sk) => [sk, Skills.xp(sk)]));
    let currentQp = null;
    try {
      const val = Quests.points();
      if (typeof val === "number" && Number.isFinite(val))
        currentQp = val;
    } catch (err) { this.recordError("mesh:buildMeshReadyQuestNeeds", err); }

    const readyQuestNeeds = quests ? evaluateQuests(xp, stock, this.questMap, true, currentQp, this.getQuestMode(), this.questItemsShort, this.suppliedQuestIds()).readyQuestNeeds : new Map();
    // The bow, arrows or runes of a fight are in no item list; one quest ahead is enough.
    const next = (quests ? this.questStatuses ?? [] : []).filter((qs) => ["READY_FOR_AIOQUESTER", "NEEDS_ITEMS"].includes(qs.state)).sort((a, b) => this.questTurn(a) - this.questTurn(b))
      .map((qs) => this.questFightShortfall(qs.quest)).find((short) => short?.kind === "ammo");
    for (const { id, qty } of next?.missing ?? [])
      readyQuestNeeds.set(id, Math.max(readyQuestNeeds.get(id) ?? 0, qty));
    // What it could not train with, asked for in askQm
    for (const [id, qty] of this.mustAskQm?.(null) ? this.openSupplyAsks(stock) : [])
      readyQuestNeeds.set(id, Math.max(readyQuestNeeds.get(id) ?? 0, qty));
    const out = [];
    for (const [id, qty] of readyQuestNeeds.entries()) {
      const need = Math.max(0, Math.round(qty));
      if (need > 0)
        out.push([id, need]);
    }
    return out;
  },

  buildMeshPresence(now = Date.now()) {
    const qmEta = this.qmEtaForPresence?.(now); // on the way to the Quartermaster (quartermaster/qmEta.js)
    const name = cleanUsername(this.getMyName());
    const tile = getTileCoords(localTile());
    const world = this.getMeshWorld();
    const spotKey = this.currentMeshSpotKey();
    if (spotKey !== this.mesh.lastSpotKey) {
      this.mesh.lastSpotKey = spotKey;
      this.mesh.spotClaimedAt = spotKey ? now : 0;
    }
    return {
      peerId: this.mesh.peerId,
      name,
      normName: normalizeName(name),
      world,
      seq: this.mesh.seq,
      mode: this.mode,
      activityId: this.lastActivityId || this.mode,
      tile,
      side: meshRegionForTile(tile),
      spotKey,
      spotClaimedAt: this.mesh.spotClaimedAt,
      nodeKey: this.mesh.lastNodeKey ?? null,
      nodeAt: this.mesh.nodeClaimedAt ?? 0,
      bankCoins: this.hasAuditedBankOnce ? (this.cachedBankOnly.get(COINS_ID) ?? 0) : 0,
      coins: this.hasAuditedBankOnce ? this.coins : 0,
      combatLevel: this.combatLevel(),
      levels: this.buildMeshSkillsSnapshot(),
      quests: this.buildMeshQuestsSnapshot(),
      meshRole: this.getMeshRole(),
      qmActive: !!this.qmSession,
      qmEnabled: this.isMeshEnabled(),
      qmBusy: this.qmDeferReason(),
      txId: this.currentMeshTxId(),
      resupply: this.meshResupplyRequest(),
      jobFree: this.isFreeForQmJob(),
      buysOnOrder: true, // knows what to do with a shopping order (shopOrder.js)
      working: this.currentQmWork?.() ?? null,
      hunts: this.huntCamps(),
      huntFree: !this.qmBusyReason() && this.isFreeForHunt(),
      hunting: this.activeJob?.hunt?.camp ?? "",
      jobNo: [...(this.mesh.qmJobNo ?? new Map())].filter(([, until]) => until > now).map(([id]) => id),
      qmJobs: this.isActiveQuartermasterLeader(now) ? (this.mesh.qmJobs ?? null) : null,
      getting: this.currentMeshGetting(),
      qmPlan: this.qmSession?.plan ?? null,
      qmAcks: this.isActiveQuartermasterLeader(now) ? (this.mesh.qmAcks ?? null) : null,
      qmOwed: this.isActiveQuartermasterLeader(now) ? (this.mesh.qmOwed ?? null) : null,
      waitsForQm: this.qmHold?.at ?? 0,
      tunnel: this.isMountainTunnelOpen(), // it may come through the dwarves' tunnel for a delivery
      partner: this.questPartnerAdsForPresence?.() ?? null, // two-bot quests (activities/quests/questPartner.js)
      ...(qmEta ? { qmEta } : {}),
      at: now
    };
  },

  // The delivery this bot is working on, so the other side notices when it has moved on without telling (lost packet, restart).
  currentMeshTxId() {
    return this.meshTransfer?.txId ?? this.qmSession?.enRoutePeer?.txId ?? this.qmSession?.pingPending?.txId ?? "";
  },

  // One loop step (a long walk, a boat) can take longer than the peer time limit. Without this beat the other bots
  // would take a walking bot for a disconnected one and drop its delivery.
  meshBackgroundBeat() {
    const now = Date.now();
    try {
      if (!this.mesh?.peerId || !this.isMeshEnabled() || !Game.ingame() || now - this.mesh.lastBeatAt < MESH_BACKGROUND_BEAT_MS)
        return;
      const presence = this.buildMeshPresence(now);
      this.mesh.lastBeatAt = now;
      this.sendMeshPacket("HEARTBEAT", { peer: presence });
      this.writeSelfToMeshStorage(presence);
    } catch (err) { this.recordError("mesh:meshBackgroundBeat", err); }
  },

  startBotMesh() {
    if (this.mesh.peerId || this.mesh.bc || this.mesh.storageHandler)
      this.stopBotMesh(true);
    if (!this.isMeshEnabled())
      return;

    const channelName = this.getMeshChannelName();
    this.mesh.peerId = makeMeshPeerId();
    this.mesh.channelName = channelName;
    this.mesh.world = detectMeshWorld();
    this.mesh.seq = 0;
    this.mesh.peers.clear();
    this.mesh.recentPacketIds.clear();
    this.mesh.recentInboundKeys.clear();
    this.mesh.pendingSnapshots.clear();
    this.mesh.digests.clear();
    this.mesh.lastDigestAt = 0;
    this.mesh.lastMatchCheckAt = 0;
    this.mesh.qmPingUrgent = false;
    this.mesh.qmReadyUrgent = false;
    this.mesh.qmSyncUrgent = false;
    this.mesh.lastDeclinedTxId = "";
    this.mesh.lastMeshRole = this.getMeshRole();
    this.mesh.qmInitialSyncDone = false;
    this.mesh.pendingBankSync = null;
    this.mesh.outbox = [];
    this.mesh.inboundQueue = [];
    this.mesh.lastBeatAt = 0;
    this.mesh.lastPruneAt = 0;
    this.mesh.lastStorageSyncAt = 0;
    this.mesh.lastMode = this.mode;
    this.mesh.lastSpotKey = null;
    this.mesh.spotClaimedAt = 0;
    this.mesh.startedAt = Date.now();

    let transport = "localStorage-bus";
    if (typeof globalThis.BroadcastChannel === "function") {
      try {
        const bc = new globalThis.BroadcastChannel(channelName);
        bc.onmessage = (ev) => this.enqueueMeshPacket(ev?.data);
        this.mesh.bc = bc;
        transport = "BroadcastChannel+atomicLS";
      } catch (err) {
        this.mesh.bc = null;
        this.log(`mesh: BroadcastChannel unavailable (${err?.message ?? err}) — using localStorage bus`);
      }
    }
    this.mesh.transport = transport;

    if (typeof globalThis.addEventListener === "function") {
      const peerPrefix = meshPeerStoragePrefix(channelName);
      const outboxPrefix = meshOutboxStoragePrefix(channelName);
      const directiveKey = meshQmDirectiveStorageKey(channelName);
      const handler = (ev) => {
        if (!ev || !ev.key)
          return;
        if (ev.key === directiveKey && ev.newValue) {
          try {
            const dir = JSON.parse(ev.newValue);
            this.absorbQmDirective(dir);
          } catch (err) { this.recordError("mesh:startBotMesh", err); }
          return;
        }
        if (ev.key.startsWith(outboxPrefix) && ev.newValue) {
          const pid = ev.key.slice(outboxPrefix.length);
          if (!pid || pid === this.mesh.peerId)
            return;
          try {
            const list = JSON.parse(ev.newValue);
            if (Array.isArray(list)) {
              for (const pkt of list)
                this.enqueueMeshPacket(pkt);
            }
          } catch (err) { this.recordError("mesh:startBotMesh", err); }
          return;
        }
        if (ev.key.startsWith(peerPrefix)) {
          const pid = ev.key.slice(peerPrefix.length);
          if (!pid || pid === this.mesh.peerId)
            return;
          if (!ev.newValue) {
            const gone = this.mesh.peers.get(pid);
            this.mesh.peers.delete(pid);
            if (gone)
              this.log(`mesh peer left: ${gone.name || pid} (${this.meshActivePeers().length} online)`);
            return;
          }
          try {
            const entry = JSON.parse(ev.newValue);
            if (entry && typeof entry.at === "number" && Date.now() - entry.at <= MESH_PEER_TTL_MS)
              this.upsertMeshPeer(entry, true);
          } catch (err) { this.recordError("mesh:startBotMesh", err); }
        }
      };
      try {
        globalThis.addEventListener("storage", handler);
        this.mesh.storageHandler = handler;
      } catch (err) { this.recordError("mesh:startBotMesh", err); }
    }

    try {
      this.mesh.settingsUnsub = SettingsStore.onChange((botName, key, val) => {
        if (botName && String(botName).toLowerCase() !== "maxplanner")
          return;
        if (key === "meshRole" || key === "quartermasterName") {
          const compact = String(val ?? "").trim().toLowerCase().replace(/[\s_-]+/g, "");
          const triggeredQm = (key === "meshRole" && (compact === "quartermaster" || compact === "qm"))
            || (key === "quartermasterName" && normalizeName(val) && normalizeName(val) === normalizeName(this.getMyName()));
          if (triggeredQm) {
            this.mesh.qmInitialSyncDone = false;
            this.mesh.pendingBankSync = null;
            this.mesh.lastMatchCheckAt = 0;
            this.mesh.lastMeshRole = "peer"; // force immediate role-switch transition on next tick
            this.log("mesh: Quartermaster selected in settings — forcing immediate fleet bank sync");
          }
        }
      });
    } catch (err) { this.recordError("mesh:startBotMesh", err); }

    const now = Date.now();
    this.syncPeersFromMeshStorage(now);
    this.mesh.lastMilestoneSig = this.getMilestoneSignature();
    const presence = this.buildMeshPresence(now);
    this.writeSelfToMeshStorage(presence);
    this.sendMeshPacket("HELLO", { peer: presence });
    this.mesh.lastBeatAt = now;
    this.mesh.lastStorageSyncAt = now;
    this.mesh.beatTimer = setInterval(() => this.meshBackgroundBeat(), MESH_BACKGROUND_BEAT_MS + 1000);

    const peerCount = this.meshActivePeers(now).length;
    const worldTag = this.mesh.world > 0 ? `W${this.mesh.world}` : "W?";
    this.log(`mesh v${MESH_PROTOCOL_VERSION} started on "${channelName}" [${worldTag}] (${transport}, id=${this.mesh.peerId}, ${peerCount} peer${peerCount === 1 ? "" : "s"} online)`);
  },

  stopBotMesh(broadcastBye = true) {
    const m = this.mesh;
    if (!m)
      return;
    if (m.beatTimer) {
      clearInterval(m.beatTimer);
      m.beatTimer = null;
    }
    if (broadcastBye && m.peerId && m.channelName) {
      if (this.qmSession?.pingPending?.peerId) {
        this.sendMeshPacket("TX_CANCEL", { to: this.qmSession.pingPending.peerId, txId: this.qmSession.pingPending.txId, reason: "mesh_stopped" });
      }
      if (this.qmSession?.enRoutePeer?.peerId) {
        this.sendMeshPacket("TX_CANCEL", { to: this.qmSession.enRoutePeer.peerId, txId: this.qmSession.enRoutePeer.txId, reason: "mesh_stopped" });
      }
      if (this.meshTransfer?.peerId) {
        this.sendMeshPacket("TX_CANCEL", { to: this.meshTransfer.peerId, txId: this.meshTransfer.txId, reason: "mesh_stopped" });
      }
      this.clearQmDirective();
      this.sendMeshPacket("BYE", {});
      this.removeSelfFromMeshStorage();
    }
    if (m.bc) {
      try { m.bc.onmessage = null; m.bc.close(); } catch (err) { this.recordError("mesh:stopBotMesh", err); }
      m.bc = null;
    }
    if (m.storageHandler && typeof globalThis.removeEventListener === "function") {
      try { globalThis.removeEventListener("storage", m.storageHandler); } catch (err) { this.recordError("mesh:stopBotMesh", err); }
      m.storageHandler = null;
    }
    if (m.settingsUnsub) {
      try { m.settingsUnsub(); } catch (err) { this.recordError("mesh:stopBotMesh", err); }
      m.settingsUnsub = null;
    }
    m.peers.clear();
    m.pendingSnapshots.clear();
    m.recentPacketIds.clear();
    m.digests.clear();
    this.meshTransfer = null;
    this.qmSession = null;
    m.qmPingUrgent = false;
    m.qmReadyUrgent = false;
    m.qmSyncUrgent = false;
    m.pendingBankSync = null;
    m.outbox = [];
    m.inboundQueue = [];
    m.peerId = "";
    m.channelName = "";
    m.transport = "none";
  },

  sendMeshPacket(type, payload = {}) {
    if (!this.isMeshEnabled() || !this.mesh.peerId || !this.mesh.channelName)
      return false;
    const seq = ++this.mesh.seq;
    const pkt = {
      v: MESH_PROTOCOL_VERSION,
      seq,
      world: this.getMeshWorld(),
      type,
      from: this.mesh.peerId,
      name: cleanUsername(this.getMyName()),
      at: Date.now(),
      ...payload
    };
    const isCriticalQmPkt = type === "QM_SYNC_BANKS" || type === "QM_AUDIT_DONE"
      || type === "QM_PING" || type === "QM_ACCEPT" || type === "QM_DECLINE" || type === "QM_READY"
      || type === "QM_ASK_FREE" || type === "QM_FREE"
      || type === "TX_READY" || type === "TX_DONE" || type === "TX_CANCEL" || type === "TX_COUNTED";
    let sentBc = false;
    if (this.mesh.bc) {
      try {
        this.mesh.bc.postMessage(pkt);
        sentBc = true;
      } catch {
        sentBc = false;
      }
    }
    if (sentBc && !isCriticalQmPkt)
      return true;
    // Dual-transport persistence for critical QM/TX commands (and fallback when BC is unavailable):
    // guarantees background-throttled or newly opened MultiBox tabs never miss QM_SYNC_BANKS / QM_PING / QM_READY!
    const now = pkt.at;
    const ring = (Array.isArray(this.mesh.outbox) ? this.mesh.outbox : [])
      .filter((p) => p && typeof p.at === "number" && now - p.at <= MESH_OUTBOX_TTL_MS);
    ring.push(pkt);
    while (ring.length > MESH_OUTBOX_MAX)
      ring.shift();
    this.mesh.outbox = ring;
    const wroteLs = storeWrite(meshOutboxStorageKey(this.mesh.channelName, this.mesh.peerId), ring);
    return sentBc || wroteLs;
  },

  // Per-peer atomic localStorage key: zero cross-bot read-modify-write races across MultiBox walls.
  writeSelfToMeshStorage(presence) {
    if (!this.mesh.channelName || !presence?.peerId)
      return;
    storeWrite(meshPeerStorageKey(this.mesh.channelName, presence.peerId), presence);
  },

  // Publish full bank + inventory + equipment + levels/quests cache to an atomic per-peer localStorage key
  // so the Quartermaster can read every peer's exact bank contents directly with zero duplicate buys!
  writeMeshBankCache(now = Date.now()) {
    if (!this.isMeshEnabled() || !this.mesh.channelName || !this.mesh.peerId || !this.hasAuditedBankOnce)
      return false;
    const needs = this.buildMeshReadyQuestNeeds();
    const bankEntries = [...this.cachedBankOnly.entries()].filter(([, q]) => q > 0);
    const invEntries = Inventory.items().filter(Boolean).map((i) => [this.normalizeItemId(i), i.count ?? 1, i.name || ""]);
    const eqEntries = Equipment.items().filter(Boolean).map((i) => [this.normalizeItemId(i), i.count ?? 1, i.name || ""]);
    const nameEntries = [];
    for (const [id, nm] of this.idNames) {
      if (nm && (this.cachedBankOnly.has(id) || (this.bankStock.get(id) ?? 0) > 0))
        nameEntries.push([id, nm]);
      if (nameEntries.length >= 450)
        break;
    }
    const questLogUnreadable = this.questMap instanceof Map && this.questMap.size === 0;
    const order = questLogUnreadable
      ? (this.order?.rev ? { rev: this.order.rev, since: this.order.since, quest: this.orderQuest?.() ?? "", stage: "", now: [] } : null)
      : (this.meshOrder?.(needs, now) ?? null);
    const payload = {
      v: 1,
      peerId: this.mesh.peerId,
      name: cleanUsername(this.getMyName()),
      normName: normalizeName(this.getMyName()),
      world: this.getMeshWorld(),
      at: now,
      bankCoins: this.cachedBankOnly.get(COINS_ID) ?? 0,
      meshRole: this.getMeshRole(),
      role: this.getMeshRole(),
      useCombat: !this.isSkillDisabled("combat"),
      useRanged: !this.isSkillDisabled("ranged"),
      useCannon: !!this.settings?.bool?.("useCannon", false),
      combatLevel: this.combatLevel(),
      levels: this.buildMeshSkillsSnapshot(),
      quests: this.buildMeshQuestsSnapshot(),
      readyQuestNeeds: needs,
      order,
      spare: this.meshSurplus(),
      next: this.meshNextNeeds(),
      coinNeed: this.meshCoinNeed(),
      bank: bankEntries,
      inv: invEntries,
      equip: eqEntries,
      names: nameEntries
    };
    return storeWrite(meshBankCacheStorageKey(this.mesh.channelName, this.mesh.peerId), payload);
  },

  readPeerBankCache(peerId, now = Date.now(), world = null) {
    if (!this.mesh.channelName || !peerId || peerId === this.mesh.peerId)
      return null;
    const entry = storeRead(meshBankCacheStorageKey(this.mesh.channelName, peerId));
    if (!entry || typeof entry.at !== "number" || now - entry.at > MESH_BANK_CACHE_TTL_MS)
      return null;
    if (!isSameMeshWorld(entry.world, world ?? this.getMeshWorld()))
      return null;
    return entry;
  },

  // Dedicated atomic QM directive key so 30+ peers never suffer outbox ring eviction during force-bank sync!
  writeQmDirective(directive) {
    if (!this.mesh.channelName || !this.mesh.peerId || !directive)
      return false;
    this.mesh._dirCache = null;
    return storeWrite(meshQmDirectiveStorageKey(this.mesh.channelName), {
      ...directive,
      from: this.mesh.peerId,
      name: cleanUsername(this.getMyName()),
      world: this.getMeshWorld(),
      at: Date.now()
    });
  },

  readQmDirective(now = Date.now()) {
    if (!this.mesh.channelName)
      return null;
    const key = meshQmDirectiveStorageKey(this.mesh.channelName);
    const cached = this.mesh._dirCache;
    if (cached && cached.key === key && now - cached.at < 250 && (!cached.val || now <= cached.val.expiresAt))
      return cached.val;
    const dir = storeRead(key);
    if (!dir || typeof dir.expiresAt !== "number" || now > dir.expiresAt) {
      if (dir)
        storeRemove(key);
      this.mesh._dirCache = { key, at: now, val: null };
      return null;
    }
    this.mesh._dirCache = { key, at: now, val: dir };
    return dir;
  },

  clearQmDirective() {
    if (!this.mesh.channelName || !this.mesh.peerId)
      return;
    const key = meshQmDirectiveStorageKey(this.mesh.channelName);
    const cur = storeRead(key);
    if (cur && cur.from === this.mesh.peerId) {
      storeRemove(key);
      this.mesh._dirCache = null;
    }
  },

  absorbQmDirective(dir, now = Date.now()) {
    if (!dir || !dir.type || !dir.from || dir.from === this.mesh.peerId)
      return;
    if (!this.isMeshEnabled() || this.isActiveQuartermasterLeader(now))
      return;
    if (typeof dir.expiresAt === "number" && now > dir.expiresAt)
      return;
    if (!isSameMeshWorld(dir.world, this.getMeshWorld()))
      return;
    if (dir.type === "QM_SYNC_BANKS") {
      if (this.mesh.lastHandledSyncId === dir.syncId || this.mesh.pendingBankSync?.syncId === dir.syncId)
        return;
      if (Array.isArray(dir.doneIds) && dir.doneIds.includes(this.mesh.peerId))
        return;
      this.enqueueMeshPacket({
        v: MESH_PROTOCOL_VERSION,
        world: dir.world,
        type: "QM_SYNC_BANKS",
        from: dir.from,
        name: dir.name,
        at: dir.at ?? now,
        syncId: dir.syncId,
        expiresAt: dir.expiresAt,
        doneIds: dir.doneIds
      });
    } else if (dir.type === "QM_PING" && dir.to === this.mesh.peerId && dir.txId) {
      if (this.meshTransfer?.isQmBundle && this.meshTransfer.txId === dir.txId)
        return;
      this.enqueueMeshPacket({
        v: MESH_PROTOCOL_VERSION,
        world: dir.world,
        seq: dir.seq,
        type: "QM_PING",
        to: dir.to,
        from: dir.from,
        name: dir.name,
        at: dir.at ?? now,
        txId: dir.txId,
        rev: dir.rev,
        items: dir.items,
        bankName: dir.bankName,
        bankTile: dir.bankTile,
        expiresAt: dir.expiresAt,
        oneByOne: !!dir.oneByOne,
        oneByOneMore: dir.oneByOneMore ?? 0,
        inPlace: !!dir.inPlace,
        collect: !!dir.collect
      });
    }
  },

  // Compact signature of gear, tool, ranged, magic, crafting & quest unlock thresholds so peers auto-refresh QM telemetry!
  getMilestoneSignature() {
    const q = this.buildMeshQuestsSnapshot();
    const qSig = `${q.lostCity ? 1 : 0}${q.dragonSlayer ? 1 : 0}${q.heroesQuest ? 1 : 0}${q.legendsQuest ? 1 : 0}/${q.doneCount}/${q.qp ?? "?"}`;
    const rqSig = `rq${this.readyQuestNeeds?.size ?? 0}`;
    return [
      stepBracket(Skills.level("attack"), [1, 5, 10, 20, 30, 40, 60]),
      stepBracket(Skills.level("defence"), [1, 5, 10, 20, 30, 40, 60]),
      stepBracket(Skills.level("ranged"), [1, 20, 40, 50, 60, 70]),
      stepBracket(Skills.level("magic"), [1, 7, 25, 43, 45, 55, 59, 66]),
      stepBracket(Skills.level("woodcutting"), [1, 6, 21, 31, 36, 41]),
      stepBracket(Skills.level("mining"), [1, 6, 21, 31, 40, 41, 50]),
      stepBracket(Skills.level("smithing"), [1, 40]),
      stepBracket(Skills.level("fishing"), [1, 20, 35, 40, 46, 50, 53, 68]),
      stepBracket(Skills.level("crafting"), [1, 10, 20, 31, 40, 57, 66, 73, 79]),
      qSig,
      rqSig
    ].join(":");
  },

  removeSelfFromMeshStorage() {
    if (!this.mesh.channelName || !this.mesh.peerId)
      return;
    storeRemove(meshPeerStorageKey(this.mesh.channelName, this.mesh.peerId));
    storeRemove(meshOutboxStorageKey(this.mesh.channelName, this.mesh.peerId));
    storeRemove(meshBankCacheStorageKey(this.mesh.channelName, this.mesh.peerId));
  },

  syncPeersFromMeshStorage(now = Date.now()) {
    if (!this.mesh.channelName)
      return;
    const prefix = meshPeerStoragePrefix(this.mesh.channelName);
    const myNorm = normalizeName(this.getMyName());
    for (const key of storeKeysWithPrefix(prefix)) {
      const pid = key.slice(prefix.length);
      if (!pid || pid === this.mesh.peerId)
        continue;
      const entry = storeRead(key);
      if (!entry || typeof entry.at !== "number" || now - entry.at > MESH_PEER_TTL_MS) {
        storeRemove(key);
        this.mesh.peers.delete(pid);
        continue;
      }
      if (myNorm && entry.normName && entry.normName === myNorm) {
        // Stale tab from our own character name — prune older storage key
        if (entry.at < now - 2000)
          storeRemove(key);
        continue;
      }
      this.upsertMeshPeer(entry, true);
    }

    // Drain peer outbox rings (polled safety net + reaping expired outboxes)
    const outboxPrefix = meshOutboxStoragePrefix(this.mesh.channelName);
    for (const key of storeKeysWithPrefix(outboxPrefix)) {
      const pid = key.slice(outboxPrefix.length);
      if (!pid || pid === this.mesh.peerId)
        continue;
      const list = storeRead(key);
      if (!Array.isArray(list) || list.length === 0) {
        storeRemove(key);
        continue;
      }
      const newestAt = list[list.length - 1]?.at ?? 0;
      if (now - newestAt > MESH_OUTBOX_TTL_MS) {
        storeRemove(key);
        continue;
      }
      for (const pkt of list)
        this.enqueueMeshPacket(pkt);
    }

    // Poll atomic QM directive key so 30+ peers never miss an active force-bank sync!
    const activeDir = this.readQmDirective(now);
    if (activeDir)
      this.absorbQmDirective(activeDir, now);

    // Reap stale bank caches belonging to long-gone tabs
    const bankCachePrefix = meshBankCacheStoragePrefix(this.mesh.channelName);
    for (const key of storeKeysWithPrefix(bankCachePrefix)) {
      const pid = key.slice(bankCachePrefix.length);
      if (!pid || pid === this.mesh.peerId)
        continue;
      const entry = storeRead(key);
      if (!entry || typeof entry.at !== "number" || now - entry.at > MESH_BANK_CACHE_TTL_MS) {
        storeRemove(key);
      } else if (myNorm && entry.normName && entry.normName === myNorm && entry.at < now - 2000) {
        storeRemove(key);
      }
    }
  },

  // What is known about a bot right now. Its heartbeat may still be in the queue or in the storage while this bot is on a long walk.
  refreshMeshPeer(peerId, now = Date.now()) {
    const beats = (this.mesh.inboundQueue ?? []).filter((q) => q?.from === peerId && q.peer?.peerId === peerId).map((q) => q.peer);
    const saved = this.mesh.channelName ? storeRead(meshPeerStorageKey(this.mesh.channelName, peerId)) : null;
    if (saved?.peerId === peerId && now - saved.at <= MESH_PEER_TTL_MS)
      beats.push(saved);
    for (const beat of beats)
      this.upsertMeshPeer(beat, true);
    return this.mesh.peers.get(peerId) ?? null;
  },

  upsertMeshPeer(peer, silentIfExisting = false) {
    if (!peer || !peer.peerId || peer.peerId === this.mesh.peerId)
      return;
    const myNorm = normalizeName(this.getMyName());
    if (myNorm && peer.normName && peer.normName === myNorm)
      return;
    const existing = this.mesh.peers.get(peer.peerId);
    if (existing) {
      const newSeq = typeof peer.seq === "number" ? peer.seq : -1;
      const oldSeq = typeof existing.seq === "number" ? existing.seq : -1;
      if (peer.at < existing.at && newSeq <= oldSeq)
        return;
    }
    const isNew = !existing;
    // Drop any older peerId belonging to the same character name (tab reload)
    if (peer.normName) {
      if (isNew && [...this.mesh.peers.values()].some((old) => old.normName === peer.normName && old.at > peer.at))
        return; // this one is the older: what a closed tab left behind
      for (const [pid, old] of this.mesh.peers) {
        if (pid !== peer.peerId && old.normName === peer.normName)
          this.mesh.peers.delete(pid);
      }
    }
    this.mesh.peers.set(peer.peerId, peer);
    if (isNew && !silentIfExisting) {
      const wTag = peer.world > 0 ? `W${peer.world}` : "W?";
      this.log(`mesh peer joined: ${peer.name || peer.peerId} [${wTag}, ${peer.mode}, ${peer.side}] (${this.meshActivePeers().length} online)`);
    }
  },

  pruneMeshPeers(now = Date.now()) {
    for (const [pid, peer] of this.mesh.peers) {
      if (!peer || now - (peer.at ?? 0) > MESH_PEER_TTL_MS) {
        this.mesh.peers.delete(pid);
        this.mesh.digests.delete(pid);
        // Never immediately drop active QM enRoutePeer or pending bank-sync peers on a single heartbeat TTL miss;
        // runQuartermasterJob() & runQuartermasterStandbyTick() manage explicit MultiBox grace windows cleanly!
        if (this.qmSession?.pingPending?.peerId === pid && now >= this.qmSession.pingPending.expiresAt) {
          this.qmSession.pingPending = null;
          this.clearQmDirective?.();
        }
      }
    }
    for (const [pid, dg] of this.mesh.digests) {
      if (!dg || now - (dg.at ?? 0) > MESH_DIGEST_TTL_MS)
        this.mesh.digests.delete(pid);
    }
    for (const [targetId, item] of this.mesh.pendingSnapshots) {
      if (!item || now - item.createdAt > 15000)
        this.mesh.pendingSnapshots.delete(targetId);
    }
    if (this.mesh.recentInboundKeys.size > 250) {
      for (const [k, ts] of this.mesh.recentInboundKeys) {
        if (now - ts > 30000)
          this.mesh.recentInboundKeys.delete(k);
      }
    }
    if (this.mesh.recentPacketIds.size > 400) {
      for (const [k, ts] of this.mesh.recentPacketIds) {
        if (now - ts > MESH_PACKET_DEDUPE_TTL_MS)
          this.mesh.recentPacketIds.delete(k);
      }
    }
  },

  meshActivePeers(now = Date.now(), sameWorldOnly = false, world = null) {
    const out = [];
    const myNorm = normalizeName(this.getMyName());
    const myWorld = sameWorldOnly ? world ?? this.getMeshWorld() : 0;
    for (const peer of this.mesh.peers.values()) {
      if (!peer || peer.peerId === this.mesh.peerId)
        continue;
      if (now - (peer.at ?? 0) > MESH_PEER_TTL_MS)
        continue;
      if (myNorm && peer.normName && peer.normName === myNorm)
        continue;
      if (sameWorldOnly && !isSameMeshWorld(peer.world, myWorld))
        continue;
      out.push(peer);
    }
    return out;
  },

  meshSameWorldPeers(now = Date.now(), world = null) {
    return this.meshActivePeers(now, true, world);
  },

  // Eagerly claim a spot/shop/camp immediately on selection so peers see it before the next heartbeat!
  // `since` keeps a place in line that was earned earlier.
  meshClaimSpot(spotKey, since = 0) {
    if (!this.isMeshEnabled() || !this.mesh.peerId)
      return;
    const now = Date.now();
    const nextKey = spotKey || null;
    if (nextKey === this.mesh.lastSpotKey && nextKey !== null)
      return;
    this.mesh.lastSpotKey = nextKey;
    this.mesh.spotClaimedAt = nextKey ? since || now : 0;
    const presence = this.buildMeshPresence(now);
    presence.spotKey = nextKey;
    presence.spotClaimedAt = this.mesh.spotClaimedAt;
    this.writeSelfToMeshStorage(presence);
    this.sendMeshPacket("CLAIM_SPOT", { peer: presence, spotKey: nextKey });
    this.mesh.lastBeatAt = now;
  },

  meshHasShareableIntel(now = Date.now()) {
    for (const p of this.priceBook.values()) {
      if (p && now - p.at <= 600000 && p.unit > 0)
        return true;
    }
    if (this.vendorDoesNotSell.size > 0)
      return true;
    return false;
  },

  // Single-responder snapshot election: lowest peerId on same world replies first; others wait as fallback and cancel on seeing any snapshot for that joiner.
  scheduleSnapshotForJoiner(joinerPeerId, joinerWorld, now = Date.now()) {
    if (!this.isMeshEnabled() || !joinerPeerId || !this.meshHasShareableIntel(now))
      return;
    const myWorld = this.getMeshWorld();
    if (!isSameMeshWorld(joinerWorld, myWorld))
      return;
    const eligibleIds = this.meshSameWorldPeers(now)
      .map((p) => p.peerId)
      .filter((pid) => pid && pid !== joinerPeerId);
    eligibleIds.push(this.mesh.peerId);
    eligibleIds.sort();
    const isLeader = eligibleIds[0] === this.mesh.peerId;
    const delayMs = isLeader ? 150 : (1800 + meshHashJitter(this.mesh.peerId, 1400));
    this.mesh.pendingSnapshots.set(joinerPeerId, {
      dueAt: now + delayMs,
      createdAt: now
    });
  },

  flushPendingSnapshots(now = Date.now()) {
    if (!this.mesh.pendingSnapshots.size)
      return;
    for (const [targetId, item] of this.mesh.pendingSnapshots) {
      if (now >= item.dueAt) {
        this.mesh.pendingSnapshots.delete(targetId);
        if (this.mesh.peers.has(targetId))
          this.meshSendIntelSnapshot(targetId);
      }
    }
  },

  enqueueMeshPacket(pkt) {
    if (!pkt || typeof pkt !== "object" || !this.isMeshEnabled())
      return;
    // Drop already-processed or already-queued duplicate packets BEFORE queueing (stops 8s outbox polls from flooding inboundQueue!)
    if (typeof pkt.seq === "number" && pkt.from) {
      const pidKey = `${pkt.from}:${pkt.seq}`;
      if (this.mesh.recentPacketIds.has(pidKey))
        return;
      if (Array.isArray(this.mesh.inboundQueue) && this.mesh.inboundQueue.some((q) => q?.from === pkt.from && q?.seq === pkt.seq))
        return;
    }
    if (!Array.isArray(this.mesh.inboundQueue))
      this.mesh.inboundQueue = [];
    // Answered at once, even in the middle of a long step: the Quartermaster only waits a few seconds.
    if (pkt.type === "QM_ASK_FREE") {
      this.answerQmAskFree(pkt);
      return;
    }
    // Only the newest heartbeat of a bot matters; a pile of old ones must not push a delivery packet out of the queue.
    if (pkt.type === "HEARTBEAT") {
      const old = this.mesh.inboundQueue.findIndex((q) => q?.type === "HEARTBEAT" && q.from === pkt.from);
      if (old >= 0)
        this.mesh.inboundQueue.splice(old, 1);
    }
    if (this.mesh.inboundQueue.length >= 160)
      this.mesh.inboundQueue.shift();
    this.mesh.inboundQueue.push(pkt);
    // Only arm urgent Quartermaster interrupt flags for fresh, same-world, actionable packets!
    const now = Date.now();
    if (!pkt.from || pkt.from === this.mesh.peerId || (pkt.to && pkt.to !== this.mesh.peerId))
      return;
    if (!isSameMeshWorld(pkt.world ?? pkt.peer?.world ?? 0, this.getMeshWorld()))
      return;
    if (typeof pkt.expiresAt === "number" && now > pkt.expiresAt)
      return;
    const isLeader = this.isActiveQuartermasterLeader(now);
    if (pkt.type === "QM_PING" && !isLeader && pkt.txId) {
      if (this.mesh.lastDeclinedTxId !== pkt.txId
        && !(this.meshTransfer?.isQmBundle && this.meshTransfer.txId === pkt.txId)
        && this.canAcceptQmPreempt(pkt.txId) && this.isAuthorizedQuartermasterSender(pkt, now)) {
        this.mesh.qmPingUrgent = true;
      }
    } else if ((pkt.type === "QM_READY" || pkt.type === "TX_READY") && isLeader) {
      if (this.qmSession || (this.meshTransfer?.isQmBundle && this.meshTransfer.role === "donor"))
        this.mesh.qmReadyUrgent = true;
    } else if (pkt.type === "QM_SYNC_BANKS" && !isLeader && pkt.syncId) {
      const doneIds = Array.isArray(pkt.doneIds) ? pkt.doneIds : [];
      if (this.mesh.lastHandledSyncId !== pkt.syncId
        && this.mesh.pendingBankSync?.syncId !== pkt.syncId
        && !doneIds.includes(this.mesh.peerId)
        && !this.canAcceptQmSyncReason() && this.isAuthorizedQuartermasterSender(pkt, now)) {
        this.mesh.qmSyncUrgent = true;
      }
    }
  },

  async drainMeshInboundQueue() {
    if (!Array.isArray(this.mesh.inboundQueue) || this.mesh.inboundQueue.length === 0) {
      this.mesh.qmSyncUrgent = false;
      this.mesh.qmPingUrgent = false;
      this.mesh.qmReadyUrgent = false;
      return;
    }
    const batch = this.mesh.inboundQueue.splice(0, 80);
    for (const pkt of batch) {
      await this.handleMeshPacket(pkt);
    }
    if (this.mesh.inboundQueue.length === 0) {
      this.mesh.qmSyncUrgent = false;
      this.mesh.qmPingUrgent = false;
      this.mesh.qmReadyUrgent = false;
    }
  },

  async meshTick() {
    if (!this.isMeshEnabled()) {
      if (this.mesh.peerId || this.mesh.bc || this.mesh.storageHandler)
        this.stopBotMesh(true);
      return;
    }
    const desiredChannel = this.getMeshChannelName();
    if (!this.mesh.peerId || this.mesh.channelName !== desiredChannel) {
      this.startBotMesh();
      return;
    }

    const now = Date.now();
    // Poll the single atomic QM directive key EVERY tick (O(1) read) so peers react immediately even in throttled tabs!
    const liveDir = this.readQmDirective(now);
    if (liveDir)
      this.absorbQmDirective(liveDir, now);

    // Process all queued BroadcastChannel / localStorage packets safely between loop() ticks (zero mid-await re-entrancy!)
    await this.drainMeshInboundQueue();
    this.warnWithoutQm?.(now);
    await this.runOwedAudit?.(now);
    this.flushPendingSnapshots(now);

    const curRole = this.getMeshRole();
    const prevRole = this.mesh.lastMeshRole || curRole;
    if (curRole !== prevRole) {
      this.mesh.lastMeshRole = curRole;
      if (curRole === "quartermaster") {
        this.mesh.qmInitialSyncDone = false;
        this.mesh.pendingBankSync = null;
        this.mesh.lastMatchCheckAt = 0;
        this.log("mesh role changed -> QUARTERMASTER (immediately forcing fleet bank sync & bulk supply)");
      } else {
        this.log("mesh role changed -> PEER (standing down as Quartermaster)");
        if (this.qmSession)
          await this.finishQuartermasterSession("role_changed_to_peer");
      }
    }

    const prevWorld = this.mesh.world;
    const curWorld = this.getMeshWorld();
    const curSpot = this.currentMeshSpotKey();
    // Bought or picked something up: tell the Quartermaster now, before he buys the same.
    const getting = this.currentMeshGetting().join();
    if (this.mesh.lastGetting && getting !== this.mesh.lastGetting && this.hasAuditedBankOnce)
      this.meshPublishSupplyDigest(true, now);
    const gettingChanged = getting !== (this.mesh.lastGetting ?? "");
    this.mesh.lastGetting = getting;
    const stateChanged = this.mode !== this.mesh.lastMode || curSpot !== this.mesh.lastSpotKey || curWorld !== prevWorld || curRole !== prevRole || gettingChanged;

    if (stateChanged || now - this.mesh.lastBeatAt >= MESH_HEARTBEAT_MS) {
      this.mesh.lastMode = this.mode;
      const presence = this.buildMeshPresence(now);
      this.sendMeshPacket("HEARTBEAT", { peer: presence });
      this.mesh.lastBeatAt = now;
      if (stateChanged || now - this.mesh.lastStorageSyncAt >= MESH_STORAGE_SYNC_MS) {
        this.writeSelfToMeshStorage(presence);
        this.syncPeersFromMeshStorage(now);
        this.mesh.lastStorageSyncAt = now;
        // Drain any outbox/directive packets discovered during storage sync on THIS EXACT TICK!
        if (this.mesh.inboundQueue.length > 0)
          await this.drainMeshInboundQueue();
      }
    }

    if (this.mesh.transport === "localStorage-bus" && now - (this.mesh.lastBusPollAt ?? 0) >= 1000) {
      this.mesh.lastBusPollAt = now;
      this.syncPeersFromMeshStorage(now);
      if (this.mesh.inboundQueue.length > 0)
        await this.drainMeshInboundQueue();
    }

    if (now - this.mesh.lastPruneAt >= 5000) {
      this.mesh.lastPruneAt = now;
      this.pruneMeshPeers(now);
    }

    // Top Priority: Elected Quartermaster leader launches startup force-bank sync immediately (after 2s peer discovery settle)!
    if (this.isActiveQuartermasterLeader(now) && !this.qmSession && !this.mesh.qmInitialSyncDone && now - (this.mesh.startedAt ?? 0) >= 2000) {
      await this.meshMaybeStartQuartermaster(now);
    }

    if (this.isActiveQuartermasterLeader(now) && this.mesh.qmInitialSyncDone) {
      this.refreshQmJobs(now);
      this.logUnlockAdvice(now);
    }
    this.noteQmAnswer?.(now);

    if (this.isMeshEnabled() && this.hasAuditedBankOnce) {
      // Event-driven milestone refresh: crossing a tool/gear level unlock immediately updates QM bank cache & digest!
      if (!this.isActiveQuartermasterLeader(now)) {
        const curMilestone = this.getMilestoneSignature();
        if (this.mesh.lastMilestoneSig && curMilestone !== this.mesh.lastMilestoneSig) {
          this.mesh.lastMilestoneSig = curMilestone;
          this.log(`mesh: unlocked new gear/tool milestone (${curMilestone}) — refreshing QM bank cache & digest`);
          this.meshPublishSupplyDigest(true, now);
        } else if (!this.mesh.lastMilestoneSig) {
          this.mesh.lastMilestoneSig = curMilestone;
        }
      }
      if (now - this.mesh.lastDigestAt >= MESH_DIGEST_INTERVAL_MS) {
        this.meshPublishSupplyDigest(false, now);
      }
      if (now - this.mesh.lastMatchCheckAt >= 6000) {
        this.mesh.lastMatchCheckAt = now;
        await this.meshMaybeStartQuartermaster(now);
      }
    }
  },

  // ---- Phase 2A: World-Scoped Fleet Intelligence Sync -----------------------------------------
  meshBroadcastPrice(vendor, id, unit) {
    if (!this.isMeshEnabled() || !vendor || !(unit > 0))
      return;
    this.mesh.intelSent++;
    this.sendMeshPacket("INTEL_PRICE", { vendor, id, unit });
  },

  meshBroadcastVendorReject(vendorLower, itemId) {
    if (!this.isMeshEnabled() || !vendorLower || itemId === null || itemId === undefined)
      return;
    this.mesh.intelSent++;
    this.sendMeshPacket("INTEL_VENDOR_REJECT", { vendor: vendorLower, id: itemId });
  },

  meshSendIntelSnapshot(targetPeerId) {
    if (!this.isMeshEnabled())
      return;
    const now = Date.now();
    const prices = [];
    for (const p of this.priceBook.values()) {
      if (p && now - p.at <= 600000 && p.unit > 0)
        prices.push({ vendor: p.vendor, id: p.id, unit: p.unit, at: p.at });
    }
    const rejects = [...this.vendorDoesNotSell].slice(0, 150);
    if (prices.length === 0 && rejects.length === 0)
      return;
    this.mesh.intelSent++;
    this.sendMeshPacket("INTEL_SNAPSHOT", {
      to: targetPeerId,
      prices: prices.slice(0, 120),
      rejects
    });
  },

  async handleMeshPacket(pkt) {
    if (!pkt || typeof pkt !== "object")
      return;
    if (pkt.v !== MESH_PROTOCOL_VERSION && pkt.v !== 1)
      return;
    if (!pkt.from || pkt.from === this.mesh.peerId)
      return;
    if (!this.isMeshEnabled())
      return;

    const now = Date.now();

    // Cancel backup snapshot reply if another peer already sent INTEL_SNAPSHOT for the same joiner!
    if (pkt.type === "INTEL_SNAPSHOT" && pkt.to && pkt.to !== this.mesh.peerId) {
      this.mesh.pendingSnapshots.delete(pkt.to);
      return;
    }
    if (pkt.to && pkt.to !== this.mesh.peerId)
      return;

    // Monotonic packet deduplication (safe across BroadcastChannel + localStorage bus fallback)
    if (typeof pkt.seq === "number") {
      const pktId = `${pkt.from}:${pkt.seq}`;
      if (this.mesh.recentPacketIds.has(pktId))
        return;
      this.mesh.recentPacketIds.set(pktId, now);
    }

    const myWorld = this.getMeshWorld();
    const pktWorld = Number(pkt.world ?? pkt.peer?.world ?? 0) || 0;
    const sameWorld = isSameMeshWorld(pktWorld, myWorld);

    switch (pkt.type) {
      case "HELLO": {
        if (pkt.peer)
          this.upsertMeshPeer(pkt.peer);
        const presence = this.buildMeshPresence(now);
        this.sendMeshPacket("HEARTBEAT", { to: pkt.from, peer: presence });
        if (sameWorld)
          this.scheduleSnapshotForJoiner(pkt.from, pktWorld, now);
        return;
      }
      case "HEARTBEAT":
      case "CLAIM_SPOT": {
        if (pkt.peer)
          this.upsertMeshPeer(pkt.peer);
        return;
      }
      case "BYE": {
        const gone = this.mesh.peers.get(pkt.from);
        this.mesh.peers.delete(pkt.from);
        this.mesh.pendingSnapshots.delete(pkt.from);
        this.mesh.digests.delete(pkt.from);
        if (this.qmSession?.pingPending?.peerId === pkt.from) {
          this.qmSession.pingPending = null;
          this.clearQmDirective?.();
        }
        if (this.qmSession?.syncState?.pendingPeers?.has(pkt.from)) {
          this.qmSession.syncState.pendingPeers.delete(pkt.from);
          this.qmSession.syncState.donePeers.add(pkt.from);
        }
        if (this.qmSession?.enRoutePeer?.peerId === pkt.from) {
          this.log(`mesh qm [standby]: ${this.qmSession.enRoutePeer.peerName} disconnected while en route — advancing to next peer`);
          this.qmSession.servicedPeers?.add(pkt.from);
          if (this.qmSession.activeOneByOnePeerId === pkt.from)
            this.qmSession.activeOneByOnePeerId = null;
          this.qmSession.enRoutePeer = null;
          this.qmSession.standbyJob = null;
          this.qmSession.phase = "distribute";
        }
        if (this.meshTransfer?.peerId === pkt.from && !this.meshTransfer.confirmed)
          await this.abortMeshTransfer("peer_disconnected", false);
        if (gone)
          this.log(`mesh peer left: ${gone.name || pkt.from} (${this.meshActivePeers(now).length} online)`);
        return;
      }
      case "INTEL_PRICE": {
        if (!this.isMeshEnabled() || !sameWorld)
          return;
        if (!pkt.vendor || typeof pkt.id !== "number" || !(pkt.unit > 0))
          return;
        const dk = `price:${normalizeName(pkt.vendor)}:${pkt.id}:${pkt.unit}`;
        if (now - (this.mesh.recentInboundKeys.get(dk) ?? 0) < MESH_INTEL_DEDUPE_MS)
          return;
        this.mesh.recentInboundKeys.set(dk, now);
        this.mesh.intelReceived++;
        this.notePrice(pkt.vendor, pkt.id, null, pkt.unit, pkt.unit, true, pkt.name || pkt.from);
        return;
      }
      case "INTEL_VENDOR_REJECT": {
        if (!this.isMeshEnabled() || !sameWorld)
          return;
        if (!pkt.vendor || typeof pkt.id !== "number")
          return;
        const key = `${normalizeName(pkt.vendor)}:${pkt.id}`;
        if (!this.vendorDoesNotSell.has(key)) {
          this.vendorDoesNotSell.add(key);
          this.mesh.intelReceived++;
          if ((this.wantedMap.get(pkt.id) ?? 0) > 0)
            this.log(`mesh intel (${pkt.name || "peer"}): ${pkt.vendor} does not sell ${itemName(pkt.id)}`);
        }
        return;
      }
      case "INTEL_SNAPSHOT": {
        if (!this.isMeshEnabled() || !sameWorld)
          return;
        let absorbed = 0;
        for (const p of pkt.prices ?? []) {
          if (!p || !p.vendor || typeof p.id !== "number" || !(p.unit > 0))
            continue;
          const pKey = `${normalizeName(p.vendor)}:${p.id}`;
          const cur = this.priceBook.get(pKey);
          if (!cur || (p.at ?? now) > cur.at) {
            this.priceBook.set(pKey, { vendor: p.vendor, id: p.id, unit: p.unit, at: p.at ?? now });
            const hist = this.priceHistory.get(p.id);
            if (!hist || now - hist.at > 6 * 3600000 || p.unit < hist.unit)
              this.priceHistory.set(p.id, { unit: p.unit, vendor: p.vendor, at: p.at ?? now });
            absorbed++;
          }
        }
        for (const rk of pkt.rejects ?? []) {
          if (typeof rk === "string" && rk.includes(":") && !this.vendorDoesNotSell.has(rk)) {
            this.vendorDoesNotSell.add(rk);
            absorbed++;
          }
        }

        if (absorbed > 0) {
          this.mesh.intelReceived += absorbed;
          this.log(`mesh intel snapshot from ${pkt.name || pkt.from}: synced ${n(absorbed)} entries`);
        }
        return;
      }
      case "SUPPLY_DIGEST": {
        if (!this.isMeshEnabled() || !sameWorld || !pkt.digest)
          return;
        this.mesh.digests.set(pkt.from, { ...pkt.digest, peerId: pkt.from, at: pkt.at ?? now });
        return;
      }
      case "TX_READY": {
        if (this.startQmCollect(pkt, sameWorld))
          return;
        const tx = this.meshTransfer;
        if (!tx || !tx.isQmBundle || !sameWorld || tx.txId !== pkt.txId || tx.peerId !== pkt.from)
          return;
        tx.peerReady = true;
        if (typeof pkt.freeSlots === "number" && pkt.freeSlots > 0)
          tx.peerFreeSlots = pkt.freeSlots;
        // Sync receiver's bundle manifest until confirm/finish begins (safe on Offer screen too: receiver inventory has not changed yet!)
        if (tx.role === "receiver" && tx.phase !== "finish" && !tx.confirmed && !Trade.onConfirmScreen()) {
          if (Array.isArray(pkt.items) && pkt.items.length > 0) {
            const incomingSig = pkt.items.map(([id, qty]) => `${id}:${Math.max(1, qty || 1)}`).join(",");
            if (!tx.donorBundleSynced || tx.donorBundleSig !== incomingSig) {
              const oldPreHeld = new Map((tx.bundle ?? []).map((b) => [b.id, b.preHeld]));
              tx.bundle = pkt.items.map(([id, qty, nm]) => {
                const itemIds = idsForItem(id);
                return {
                  id,
                  qty: Math.max(1, qty || 1),
                  actualQty: Math.max(1, qty || 1),
                  name: nm || itemName(id),
                  itemIds,
                  noted: false,
                  preHeld: oldPreHeld.has(id) ? oldPreHeld.get(id) : countHeld(itemIds)
                };
              });
              tx.qty = tx.bundle.reduce((s, b) => s + b.actualQty, 0);
              tx.actualQty = tx.qty;
              tx.donorBundleSynced = true;
              tx.donorBundleSig = incomingSig;
              tx.agreement = null;
              tx.acceptSucceededFor = "";
            }
          }
        }
        return;
      }
      case "TX_ASK": {
        const tx = this.meshTransfer;
        if (tx?.isQmBundle && sameWorld && tx.txId === pkt.txId && tx.peerId === pkt.from)
          tx.askedAt = Math.max(tx.askedAt ?? 0, pkt.at ?? now);
        return;
      }
      case "TX_COUNTED":
        if (sameWorld && pkt.txId)
          (this.mesh.countedTx ??= new Map()).set(pkt.from, pkt.txId);
        return;
      case "TX_DONE":
        return;
      case "TX_CANCEL": {
        if (this.qmSession?.enRoutePeer && this.qmSession.enRoutePeer.txId === pkt.txId && this.qmSession.enRoutePeer.peerId === pkt.from) {
          const ep = this.qmSession.enRoutePeer;
          this.log(`mesh qm [standby]: ${ep.peerName} canceled en route (${pkt.reason || "unknown"}) — advancing to next peer`);
          this.qmSession.servicedPeers?.add(ep.peerId);
          this.noteQmPeerResult(ep.peerName, pkt.reason === "receiver_already_owns_all" ? "owned" : "failed");
          if (pkt.reason === "cannot_reach_bank" && !ep.meet?.inPlace)
            this.noteMeetingFailed(ep.peerName, ep.meet?.tile);
          if (this.qmSession.activeOneByOnePeerId === ep.peerId)
            this.qmSession.activeOneByOnePeerId = null;
          this.qmSession.enRoutePeer = null;
          this.qmSession.standbyJob = null;
          this.qmSession.phase = "distribute";
          return;
        }
        // The bot gave up before its answer to the ping got here
        const ping = this.qmSession?.pingPending;
        if (ping && ping.txId === pkt.txId && ping.peerId === pkt.from) {
          this.log(`mesh qm: ${ping.peerName} canceled (${pkt.reason || "unknown"}) - advancing to next bot`);
          this.qmSession.servicedPeers.add(ping.peerId);
          if (this.qmSession.activeOneByOnePeerId === ping.peerId)
            this.qmSession.activeOneByOnePeerId = null;
          this.noteQmPeerResult(ping.peerName, pkt.reason === "receiver_already_owns_all" ? "owned" : "failed");
          this.qmSession.pingPending = null;
          this.clearQmDirective();
          return;
        }
        const tx = this.meshTransfer;
        // The items may already have changed hands when a late cancel comes in: then finish (bank them) as usual
        if (tx && tx.txId === pkt.txId && tx.peerId === pkt.from && !tx.confirmed) {
          await this.abortMeshTransfer(`peer_canceled:${pkt.reason || "unknown"}`, false);
        }
        return;
      }
      case "QM_FREE": {
        this.handleQmFree(pkt, sameWorld);
        return;
      }
      case "QM_PING": {
        await this.handleQmPing(pkt, sameWorld, now);
        return;
      }
      case "QM_ACCEPT": {
        this.handleQmAccept(pkt, sameWorld, now);
        return;
      }
      case "QM_DECLINE": {
        this.handleQmDecline(pkt, sameWorld, now);
        return;
      }
      case "QM_READY": {
        await this.handleQmReady(pkt, sameWorld);
        return;
      }
      case "QM_SYNC_BANKS": {
        await this.handleQmSyncBanks(pkt, sameWorld, now);
        return;
      }
      case "QM_AUDIT_DONE": {
        this.handleQmAuditDone(pkt, sameWorld);
      }
    }
  },

  // ---- Layer C: Quartermaster Fleet Preempt & Supply Digest (QM-Only; No Direct Peer-to-Peer) -
  // Unconditional Top-Priority Quartermaster preempt check: peers ALWAYS drop regular tasks, combat, delegates, shops,
  // banks, pending bank sync, and hub orders to meet the Quartermaster at Seers' Village bank!
  // Quests are only left at a bank: anywhere else the way back, a disguise or a half-done step could be lost.
  isMidQuestStep() {
    const questing = this.activeJob?.type === "native_quest"
      || this.delegate?.canonicalName === "AIOQuester";
    if (!questing)
      return false;
    const here = localTile();
    // Still on the way to whoever gives the quest: nothing begun, nothing to lose.
    if (here && this.activeJob?.type === "native_quest" && !this.activeJob.data?.ptrade && !this.activeJob.partner
      && this.isResupplySpot(here) && !ChatDialog.isOpen() && isQuestNotStarted(this.liveQuestStatusByAioId(this.activeJob.aioId)))
      return false;
    return !here || Game.inCombat() || ChatDialog.isOpen() || !BANKS_2004_LIST.some((b) => isWithinTile(b.tile, 8));
  },

  canAcceptQmPreempt(incomingTxId = "") {
    return !this.qmDeferReason(incomingTxId);
  },

  // What he is told: busy for the reasons below, and also during a fight or a talk, however long that takes. A bot that trains
  // by fighting makes a break for him (qmBreakWanted). A delivery it is already on its way to is not given up for a fight.
  qmDeferReason(incomingTxId = "") {
    const reason = this.qmBusyReason(incomingTxId);
    if (reason || (incomingTxId && this.meshTransfer?.txId === incomingTxId))
      return reason;
    if (this.isStorageReady && !this.isStorageReady())
      return "storage_refused";
    return this.momentReason();
  },

  // A bad moment, over by itself.
  momentReason() {
    return ChatDialog.isOpen() ? "in_dialogue" : Game.inCombat() ? "in_combat" : "";
  },

  // He has something for this bot, or a look into the bank is owed: no new target, so the fight ends. Not for ever, though:
  // when something keeps attacking, training goes on after a minute and the next try is five minutes later.
  qmBreakWanted(now = Date.now()) {
    const m = this.mesh;
    if (!m || this.activeJob?.hunt || !(m.auditOwed || this.canHoldForQuartermaster(now)) || this.qmBusyReason()) {
      if (m)
        m.breakSince = 0;
      return false;
    }
    if (now < (m.breakAfter ?? 0))
      return false;
    m.breakSince ||= now;
    if (now - m.breakSince < (this.activeJob?.qmLeave ? BREAK_WALK_MS : BREAK_TRY_MS))
      return true;
    if (this.activeJob)
      this.activeJob.qmLeave = 0;
    m.breakSince = 0;
    m.breakAfter = now + BREAK_PAUSE_MS;
    return false;
  },

  // Why this bot can't come to the Quartermaster now, or "" when it is free.
  qmBusyReason(incomingTxId = "") {
    if (!this.isMeshEnabled())
      return "mesh_off";
    if (this.qmSession || this.isActiveQuartermasterLeader())
      return "is_quartermaster";
    if (this.isSkipped?.("activity:mesh"))
      return "skipped_by_player";
    // Except when he comes to us with the boat fare the quest is waiting for
    if (this.isMidQuestStep() && !(this.hasFareRequest() && this.isResupplySpot(localTile()) && !ChatDialog.isOpen()))
      return "mid_quest";
    // Allow re-ping for the exact same QM transfer; only decline if already in a DIFFERENT active QM bundle handoff!
    if (this.meshTransfer?.isQmBundle && (!incomingTxId || this.meshTransfer.txId !== incomingTxId))
      return "other_delivery";
    if (inHuntingDungeon(this))
      return "in_dungeon"; // free again at the bank between two trips
    if (Skills.hpFraction() < 0.3)
      return "low_hp";
    if ((this.cannon?.placedAt ?? 0) > 0)
      return "cannon_placed";
    const here = localTile();
    if (!here || isBrimhavenArenaTile(here) || isAltarPlaneTile(here) || isEntranaTile(here))
      return "out_of_reach";
    return "";
  },

  // Unconditional Top-Priority force-bank sync check: ALL non-leader peers obey QM_SYNC_BANKS regardless of current activity!
  canAcceptQmSyncReason() {
    if (!this.isMeshEnabled())
      return "qm_disabled";
    if (this.isActiveQuartermasterLeader())
      return "is_qm_leader";
    if (this.qmSession)
      return "qm_session_active";
    if (this.meshTransfer?.isQmBundle)
      return "qm_bundle_active";
    if (this.mesh.pendingBankSync)
      return "sync_already_pending";
    if (this.isSkipped?.("activity:mesh"))
      return "skipped_by_player";
    if (this.resupply)
      return "waiting_here"; // he is bringing something to this spot
    if (this.isMidQuestStep())
      return "mid_quest";
    if (Skills.hpFraction() < 0.3)
      return "low_hp";
    if ((this.cannon?.placedAt ?? 0) > 0)
      return "cannon_placed";
    const here = localTile();
    if (!here)
      return "no_local_tile";
    if (isBrimhavenArenaTile(here))
      return "in_brimhaven_arena";
    if (isAltarPlaneTile(here))
      return "in_rc_altar";
    if (isEntranaTile(here))
      return "on_entrana";
    if (inHuntingDungeon(this))
      return "in_dungeon";
    return this.momentReason() || null;
  },

  // Quartermaster-only supply digest: publishes gear/tool needs for the designated Quartermaster (zero peer-to-peer matching).
  buildMeshSupplyDigest(now = Date.now()) {
    const name = cleanUsername(this.getMyName());
    const tile = getTileCoords(localTile());
    const side = meshRegionForTile(tile);
    const isQmLeader = this.isActiveQuartermasterLeader(now);
    const needs = isQmLeader ? [] : this.buildMeshReadyQuestNeeds();
    return {
      peerId: this.mesh.peerId,
      name,
      normName: normalizeName(name),
      world: this.getMeshWorld(),
      side,
      role: this.getMeshRole(),
      tile,
      combatLevel: this.combatLevel(),
      levels: this.buildMeshSkillsSnapshot(),
      quests: this.buildMeshQuestsSnapshot(),
      gearNeeds: isQmLeader ? [] : this.buildFleetGearNeeds(),
      readyQuestNeeds: needs,
      order: isQmLeader ? null : this.meshOrder?.(needs, now) ?? null,
      coins: this.coins,
      at: now
    };
  },

  meshPublishSupplyDigest(force = false, now = Date.now()) {
    if (!this.isMeshEnabled() || !this.mesh.peerId || !this.hasAuditedBankOnce)
      return;
    if (!force && now - this.mesh.lastDigestAt < MESH_DIGEST_INTERVAL_MS)
      return;
    this.writeMeshBankCache(now);
    const digest = this.buildMeshSupplyDigest(now);
    this.mesh.lastDigestAt = now;
    const hasGear = Array.isArray(digest.gearNeeds) && digest.gearNeeds.length > 0;
    const hasQuest = Array.isArray(digest.readyQuestNeeds) && digest.readyQuestNeeds.length > 0;
    if (!hasGear && !hasQuest)
      return;
    this.sendMeshPacket("SUPPLY_DIGEST", { digest });
  },

  // ---- Phase 2B: World-Scoped Spot De-Confliction Helpers -------------------------------------
  meshPeersAtSpot(spotKey) {
    if (!spotKey || !this.isMeshEnabled())
      return [];
    return this.meshSameWorldPeers().filter((p) => p.spotKey === spotKey);
  },

  meshPeerCountAtSpot(spotKey) {
    return this.meshPeersAtSpot(spotKey).length;
  },

  // Deterministic per-peer tie-break score so bots starting or yielding on the same tick
  // fan out across equal-count alternate spots instead of clumping on index 0.
  // Sorts spots nearest first. With the mesh on, spots with fewer of our bots come first, and near-equal spots are split
  // between bots by a fixed per-bot order. Pass keyOf = null to sort by distance only.
  sortSpots(spots, here, keyOf, alwaysSplit = false) {
    const spread = !!keyOf && this.isMeshEnabled();
    return spots.sort((a, b) => {
      const da = planarDist(here, a.tile);
      const db = planarDist(here, b.tile);
      if (spread) {
        const ka = keyOf(a);
        const kb = keyOf(b);
        const ca = this.meshPeerCountAtSpot(ka);
        const cb = this.meshPeerCountAtSpot(kb);
        if (ca !== cb)
          return ca - cb;
        if (alwaysSplit || ca > 0 || Math.abs(da - db) <= 25) {
          const tb = this.meshSpotTieBreak(ka) - this.meshSpotTieBreak(kb);
          if (tb !== 0)
            return tb;
        }
      }
      return da - db;
    });
  },

  meshSpotTieBreak(spotKey) {
    const id = this.mesh?.peerId || normalizeName(this.getMyName()) || "self";
    return meshHashJitter(`${id}|${spotKey}`, 1000000);
  },

  // True when an older-claiming same-world peer owns this spot and hysteresis hold window has elapsed.
  meshShouldYieldSpot(spotKey) {
    if (!spotKey || !this.isMeshEnabled())
      return false;
    const now = Date.now();
    if (now - (this.mesh.lastYieldAt ?? 0) < MESH_YIELD_HOLD_MS)
      return false;
    const peersHere = this.meshPeersAtSpot(spotKey);
    if (!peersHere.length)
      return false;
    const myClaim = this.mesh.spotClaimedAt || now;
    return peersHere.some((p) => {
      const peerClaim = p.spotClaimedAt || p.at || 0;
      if (peerClaim !== myClaim)
        return peerClaim < myClaim;
      return String(p.peerId) < String(this.mesh.peerId);
    });
  },

  meshHudLine() {
    if (!this.isMeshEnabled())
      return "Mesh: OFF";
    const now = Date.now();
    const allPeers = this.meshActivePeers(now, false);
    const swPeers = this.meshActivePeers(now, true);
    let west = 0;
    let east = 0;
    let karamja = 0;
    for (const p of swPeers) {
      if (p.side === "west") west++;
      else if (p.side === "east") east++;
      else if (p.side === "karamja") karamja++;
    }
    const wTag = this.mesh.world > 0 ? `W${this.mesh.world}` : "W?";
    const txTag = this.mesh.bc ? "BC" : "LS";
    const peerLabel = allPeers.length !== swPeers.length
      ? `${swPeers.length}/${allPeers.length} peers`
      : `${swPeers.length} peer${swPeers.length === 1 ? "" : "s"}`;
    const sideStr = swPeers.length > 0
      ? ` (${[west ? `${west}W` : "", east ? `${east}E` : "", karamja ? `${karamja}K` : ""].filter(Boolean).join("/") || "?"})`
      : "";
    const leader = this.meshElectQuartermaster(now);
    const qmTag = this.qmSession
      ? (this.qmSession.phase === "sync_banks" && this.qmSession.syncState
        ? ` | QM:sync_banks(${this.qmSession.syncState.donePeers.size}/${this.qmSession.syncState.totalPeers})`
        : (this.qmSession.phase === "standby" && this.qmSession.enRoutePeer
          ? ` | QM:standby(<-${this.qmSession.enRoutePeer.peerName})`
          : ` | QM:${this.qmSession.phase}`))
      : (this.isActiveQuartermasterLeader(now)
        ? " | QM:ME"
        : (this.mesh.pendingBankSync
          ? " | PEER:sync_bank"
          : (leader ? ` | PEER (QM:${leader.name})` : " | PEER")));
    const oneByOneBadge = (this.isQmTradeOneByOne() || this.meshTransfer?.oneByOne) ? " [1x1]" : "";
    const txTag2 = this.meshTransfer
      ? ` | Tx${oneByOneBadge}: ${this.meshTransfer.role === "donor" ? "->" : "<-"}${this.meshTransfer.peerName} (${this.meshTransfer.isQmBundle ? this.meshTransfer.itemName : `${n(this.meshTransfer.actualQty || this.meshTransfer.qty)} ${this.meshTransfer.itemName}`})`
      : (this.isMeshEnabled() ? ` | Tx${oneByOneBadge}: ${this.mesh.transfersCompleted}` : "");
    return `Mesh [${wTag}/${txTag}]: ${peerLabel}${sideStr}${qmTag} | Intel +${this.mesh.intelReceived}/-${this.mesh.intelSent} | Spreads: ${this.mesh.spotAvoids}${txTag2}`;
  }
};
