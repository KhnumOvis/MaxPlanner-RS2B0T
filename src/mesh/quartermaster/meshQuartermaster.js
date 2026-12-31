// src/mesh/quartermaster/meshQuartermaster.js: Audit Hardening: Quest-Log Ping Guard, AnyOf Spare Pooling, Operational Floors & Shop Escalation Resilience
import { qmTrace, qmTraceChange } from "./qmTrace.js";
import { Bank, Banking, ChatDialog, Equipment, Execution, Game, Inventory, Locs, Quests, Shop, Skills, Tile, Trade } from "@rs2b0t/api";
import { bankCount, countHeld, findNearbyPlayer, findShopStockEntry, getTileCoords, hasNonCoinItemsInPack, idsForItem, interactAny, isAltarPlaneTile, invCoins, invCountById, invFree, isKaramjaTile, isWithinTile, localTile, planarDist, safeDepositAllExcept, safeShopBuy, waitForShopStock, rethrowStop } from "../../core/abiHelpers.js";
import { AMULET_PARTS } from "./amuletOrder.js";
import { inHuntingDungeon } from "../../activities/combat/dropHunt.js";
import { cleanUsername, normalizeName } from "../../core/chatParsers.js";
import { COMBAT_MELEE_SLOTS, COMBAT_RANGED_SLOTS } from "../../data/combat.js";
import { COINS_ID, FOOD_SET, noteOf, WHITE_WOLF_DIVIDER_X, itemName, lcName, n } from "../../data/items.js";
import { normalizeQuestStatus } from "../../data/quests.js";
import { meshRegionForTile } from "../mesh.js";
import { isMeshTransferStackable, qmBundleEntrySlots } from "../meshTransfer.js";
import { NON_2004_SHOP_NPC_RE, SHOP_OPTIONS, TOOL_TIER_CATALOG, TRADING_HUB_NAME, TRADING_HUB_TILE } from "../../data/world.js";

var QM_PING_TIMEOUT_MS = 45000;
var QM_PING_RETRY_MS = 10000;
var QM_PING_MAX_MS = 180000;
var QM_MOMENT = new Set(["in_combat", "in_dialogue"]); // over soon, unlike a quest or a delivery
var QM_MOMENT_ASK_MS = 5000;
var QM_EXTRA_MS = 30000; // once a round, when somebody is on its way out of a fight as his time runs out
var QM_LEAVING_MS = 15000; // that long after the last sign of it he believes it: one answer may be missing
var QM_BANK_SYNC_TIMEOUT_MS = 180000;
var QM_BANK_SYNC_REBROADCAST_MS = 8000;
var QM_ENROUTE_WEST_TIMEOUT_MS = 240000;
var QM_ENROUTE_FAR_TIMEOUT_MS = 600000;
var QM_BUY_HUB_MAX_MS = 300000;
var QM_SESSION_MAX_MS = 1800000; // from the start of the round, the end of the shopping or the last delivery
var QM_SHOP_MAX_MS = 600000; // then he brings what he has; the rest is for the next round
var QM_DETOUR_PAUSE_MS = 120000;
var QM_ASK_AGAIN_MS = 1500;
var QM_SILENT_MS = 45000; // no answer and no sign of life for so long: not called now
var QM_BUSY_SHOP_EVERY_MS = 300000;
var QM_SHELF_MIN_MS = 1800000; // an emptied shelf of a slow shop is not worth another trip before this
var QM_ASK_FREE_WAIT_MS = 4000;
var QM_NO_CROSS_MS = 1800000; // could not get over: for half an hour the bots over there that can come to him
var QM_ASK_FREE_VALID_MS = 30000;
var QM_BANK_SYNC_GIVE_UP_MS = 600000;
var QM_MOVED_ON_MS = 30000;
// How long the Quartermaster leaves a bot alone after an attempt; "failed" grows with every failure in a row
var QM_PEER_PAUSE_MS = { busy: 120000, owned: 600000, failed: [120000, 300000, 600000, 900000] };
// Enchanted meats for Druidic Ritual: every bot makes its own, the server refuses to trade them
var QM_UNTRADEABLE_IDS = new Set([522, 523, 524, 525]);


// Practical woodcutting axe tiers (skipping Black axe in favor of Steel at lvl 6 since Steel is widely stocked)
var QM_PRACTICAL_AXE_RANKS = new Set([7, 6, 5, 3, 2]); // Rune(41), Addy(31), Mith(21), Steel(6), Iron(1)
var QM_PRACTICAL_PICK_RANKS = new Set([6, 5, 4, 3, 2]); // Rune(41), Addy(31), Mith(21), Steel(6), Iron(1)

// Core skilling tools checked across full bank + inventory + equipment
const OWED_AUDIT_WAIT_MS = 3000;
// Not made up for: a quest ends with a look into the bank of its own, and the rest is no bad moment but a no.
const AUDIT_NEVER = new Set(["mid_quest", "waiting_here", "qm_disabled", "is_qm_leader", "qm_session_active", "sync_already_pending"]);

var QM_CORE_TOOLS = [
  { id: 590, name: "Tinderbox", skill: null, req: 1, estCost: 20, prio: 60 },
  { id: 946, name: "Knife", skill: null, req: 1, estCost: 20, prio: 60 },
  { id: 1755, name: "Chisel", skill: null, req: 1, estCost: 20, prio: 60 },
  { id: 2347, name: "Hammer", skill: null, req: 1, estCost: 20, prio: 60 },
  { id: 1733, name: "Needle", skill: null, req: 1, estCost: 20, prio: 55 },
  { id: 1387, name: "Staff of fire", skill: null, req: 1, estCost: 1800, prio: 65 },
  { id: 303, name: "Small fishing net", skill: "fishing", req: 1, estCost: 25, prio: 55 },
  { id: 309, name: "Fly fishing rod", skill: "fishing", req: 20, estCost: 30, prio: 55 },
  { id: 311, name: "Harpoon", skill: "fishing", req: 35, estCost: 30, prio: 55 },
  { id: 301, name: "Lobster pot", skill: "fishing", req: 40, estCost: 50, prio: 55 },
  { id: 1592, name: "Ring mould", skill: "crafting", req: 5, estCost: 30, prio: 50 },
  { id: 1597, name: "Necklace mould", skill: "crafting", req: 6, estCost: 30, prio: 50 },
  { id: 1595, name: "Amulet mould", skill: "crafting", req: 8, estCost: 30, prio: 50 }
];

var QM_CORE_TOOL_ID_SET = new Set(QM_CORE_TOOLS.map((t) => t.id));

// Item equivalence sets so full bank scan never buys duplicates of equivalent items
var QM_EQUIVALENTS = {
  1079: [1093], // Rune plateskirt satisfies Rune platelegs
  1731: [1704, 1706, 1708, 1710, 1712], // Any Amulet of glory satisfies Amulet of power
  1725: [1731, 1704, 1706, 1708, 1710, 1712], // Power or Glory satisfies Amulet of strength
  1201: [1187], // Dragon sq shield satisfies Rune kiteshield
  179: [2446, 175, 177] // Any Antipoison dose satisfies Family Crest Antipoison(1)
};

// Equivalent spare item IDs QM may substitute when delivering ready-quest items (lowest dose first)
export var QM_QUEST_ANYOF = {
  179: [179, 177, 175, 2446],
  2064: [2064, 2028],
  1079: [1079, 1093], // rune platelegs or plateskirt
  1333: [1333, 1303], // rune scimitar or longsword, no other stand-in
  2028: [2028, 2064]
};

// Personal operational floors kept in QM's bank (never blocks items explicitly bought for the fleet via qmSession.boughtCounts!)
var QM_PERSONAL_KEEP_FLOOR = {
  554: 100, // Fire runes (teleport / superheat / alch)
  555: 100, // Water runes (teleport / enchant)
  556: 100, // Air runes (Camelot / Varrock teleport)
  557: 100  // Earth runes (teleport / enchant)
};
var QM_ANTIPOISON_IDS = [179, 177, 175, 2446];

// Rare/ultra-expensive drop-only Dragon pieces QM does not auto-buy (still recognized as owned if a peer has one!)
// From rune on a bot waits for the real thing and gets nothing weaker in the meantime.
var QM_NO_STAND_IN_TIER = 7;
var QM_SKIP_BUY_GEAR_IDS = new Set([1187, 1149, 1377, 1434]);

// Arrows and runes by the hundred are ordinary; more than 250 of anything else is a mistake in the list.
export function qmMaxQty(id) {
  return isMeshTransferStackable(id) ? 5000 : 250;
}

// The one clock of a round, for the limit and for the diagnostics.
export function qmRoundTime(qm, now = Date.now()) {
  const elapsed = now - Math.max(qm.startedAt, qm.capFrom || 0);
  return { elapsed, remaining: QM_SESSION_MAX_MS - elapsed };
}

function newQmSession(startedAt, phase, syncState, boughtCounts) {
  return {
    startedAt,
    phase,
    selfAudited: false,
    selfDeposited: false,
    selfBankSortDone: false,
    selfSorting: false,
    syncState,
    buyHubStartedAt: 0,
    hubQueue: [],
    shopQueue: [],
    pingPending: null,
    enRoutePeer: null,
    standbyJob: null,
    servicedPeers: new Set(),
    deliveredPeers: new Set(),
    deliveredToPeer: new Map(),
    freeAsk: null,
    crossTo: null,
    sideFails: 0,
    plan: {},
    stockUp: false,
    collectQueue: [],
    collectPlanned: false,
    collectedFrom: new Set(),
    craftQueue: [],
    craftPlanned: false,
    crafting: null,
    packClearTries: 0,
    activeOneByOnePeerId: null,
    oneByOneLastDoneAt: 0,
    oneByOneNextPingAt: 0,
    busyRetries: new Map(),
    boughtCounts, // the bot's fleetStock itself: it outlives the round and a restart
    sentAt: new Map(), // peer -> last delivery
    sentLog: [], // every delivery of this round: { peerId, id, qty, at }
    asked: new Map(), // peer -> item -> why, from its last list
    owned: new Map(), // peer -> item -> how many it said it has, against its own list
    shopMs: 0,
    shopTickAt: 0,
    capFrom: 0,
    stockFirst: "",
    busyAt: new Map(),
    moment: new Set(), // bots that are only fighting or talking
    momentUntil: 0,
    momentAskAt: 0,
    momentLast: false, // the last question has been asked
    momentExtra: false, // the extra time has been given
    leavingAt: new Map(), // peer -> its last word that it is on its way out
    itemsBought: 0,
    peersDelivered: 0,
    itemsDelivered: 0,
    hubWaitSince: 0
  };
}

export const meshQuartermasterMethods = {
  isQmTradeOneByOne() {
    return this.settings.bool("qmTradeOneByOne", false);
  },
  // Strict QM sender verification: peers ONLY obey QM_SYNC_BANKS / QM_PING from the designated Quartermaster!
  isAuthorizedQuartermasterSender(pkt, now = Date.now()) {
    if (!pkt?.from || pkt.from === this.mesh.peerId)
      return false;
    const cfgQm = this.getConfiguredQuartermasterName();
    const peer = this.mesh.peers.get(pkt.from);
    const senderNorm = normalizeName(pkt.name || peer?.name || "");
    if (cfgQm)
      return Boolean(senderNorm && senderNorm === cfgQm);
    if (peer && peer.meshRole !== "quartermaster" && !peer.qmActive)
      return false;
    const leader = this.meshElectQuartermaster(now);
    if (leader)
      return !leader.isSelf && (leader.peerId === pkt.from || Boolean(senderNorm && leader.normName === senderNorm));
    return true;
  },

  // A bot on this side that stands and waits, for something that is in the bank.
  currentQmSide() {
    return meshRegionForTile(localTile());
  },

  qmWaitingPeer(qm, now = Date.now()) {
    if (now - (qm.waitCheckAt ?? 0) < 5000)
      return false;
    qm.waitCheckAt = now;
    const side = meshRegionForTile(localTile());
    const waits = (p) => p.waitsForQm > (qm.sentAt.get(p.peerId) ?? 0) && now - (p.at ?? 0) < 30000 && p.side === side;
    if (!this.meshSameWorldPeers(now).some(waits))
      return false;
    return [...this.qmShareOut(this.collectFleetGearDemand(now, true).peers).keys()].some((id) => waits(this.mesh.peers.get(id) ?? {}));
  },

  // ---- "Are you free?" ------------------------------------------------------------------------
  // Asked before a ping, so nobody is called away from a quest and the Quartermaster doesn't wait for a bot that can't come.
  sendQmAskFree(qm, peers, now = Date.now()) {
    const askId = `ask-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    qm.freeAsk = { askId, at: now, asked: new Set(peers.map((p) => p.peerId)), answers: new Map(), answeredAt: new Map() };
    this.sendMeshPacket("QM_ASK_FREE", { askId, peers: [...qm.freeAsk.asked], expiresAt: now + QM_ASK_FREE_WAIT_MS });
  },

  answerQmAskFree(pkt) {
    const now = Date.now();
    if (!pkt.askId || !pkt.from || pkt.from === this.mesh.peerId)
      return;
    if (typeof pkt.expiresAt === "number" && now > pkt.expiresAt)
      return;
    if (Array.isArray(pkt.peers) && !pkt.peers.includes(this.mesh.peerId))
      return;
    if (!this.isAuthorizedQuartermasterSender(pkt, now))
      return;
    const reason = this.qmDeferReason ? this.qmDeferReason() : this.qmBusyReason();
    qmTrace(this, "readiness", () => ({ask:pkt.askId,peer:pkt.from,reason}));
    let leaving = false;
    if (QM_MOMENT.has(reason)) { // he is here and asks for us: a break is due, however the last one went
      this.mesh.breakAfter = 0;
      this.mesh.qmHoldAfter = 0;
      leaving = reason === "in_combat" && this.isLeavingFight(now);
      if (!leaving && this.mesh.breakAfter > now) { // its minute ran out with this very question, which starts a new one
        this.mesh.breakAfter = 0;
        leaving = reason === "in_combat" && this.isLeavingFight(now);
      }
    }
    this.sendMeshPacket("QM_FREE", { to: pkt.from, askId: pkt.askId, free: !reason, reason, leaving });
  },

  handleQmFree(pkt, sameWorld) {
    const ask = this.qmSession?.freeAsk;
    if (!sameWorld || !ask || ask.askId !== pkt.askId || !ask.asked.has(pkt.from)) {
      qmTrace(this, "ignored_reply", () => ({peer:pkt.from,ask:pkt.askId,current:ask?.askId,
        reason:!sameWorld?"world":!ask?"closed":ask.askId!==pkt.askId?"superseded":"unasked"}));
      return;
    }
    ask.answers.set(pkt.from, pkt.free ? "" : (pkt.reason || "busy"));
    ask.answeredAt?.set(pkt.from, Date.now());
    if (pkt.leaving === true)
      this.qmSession.leavingAt?.set(pkt.from, Date.now());
    else if (pkt.leaving === false && !pkt.free)
      this.qmSession.leavingAt?.delete(pkt.from);
    qmTrace(this, "reply", () => ({peer:pkt.from,ask:ask.askId,ageMs:Date.now()-ask.at,free:!!pkt.free,reason:pkt.reason}));
  },

  // "" = free, a reason = busy. Free takes an answer to the present question, and no newer heartbeat that says otherwise.
  // The bot itself checks once more when it is called.
  // A bot in the middle of a long walk reads its mail when it arrives. While it is alive and says it is free, he waits longer.
  isPingWorthWaiting(ping, now = Date.now()) {
    return now >= ping.expiresAt - QM_PING_RETRY_MS && now < ping.sentAt + QM_PING_MAX_MS && this.qmPeerBusyReason(ping.peerId, now) === "";
  },

  qmPeerBusyReason(peerId, now = Date.now()) {
    const ask = this.qmSession?.freeAsk;
    const peer = this.mesh.peers.get(peerId);
    if (!peer || now - (peer.at ?? 0) > QM_SILENT_MS)
      return "silent";
    const answer = ask?.answers.get(peerId);
    if (answer)
      return answer;
    if (peer.qmBusy && (answer === undefined || (peer.at ?? 0) > (ask.answeredAt?.get(peerId) ?? 0)))
      return peer.qmBusy;
    return ask && answer === undefined ? "no_answer" : "";
  },

  // Everybody who can come has been served, and nothing is left to buy. Bots on this side that are only fighting or talking get a
  // little time, once a round. He keeps asking, and once more when the time is up: somebody may have got free
  // since the last question, or while he served another bot. Nobody is called out of a fight. A bot that is on its way out by then
  // gets up to thirty seconds more, once a round and only as long as it goes on saying so. True while he waits.
  waitForMoment(qm, now = Date.now()) {
    const side = this.currentQmSide();
    const peers = [...qm.moment ?? []].map((id) => this.mesh.peers.get(id)).filter((p) => p && p.side === side && now - (p.at ?? 0) <= QM_SILENT_MS);
    if (!peers.length)
      return false;
    const names = peers.map((p) => p.name).join(", ");
    if (!qm.momentUntil) {
      const seconds = Math.min(60, Math.max(30, Number(this.settings.str?.("qmFightWaitSeconds", "60")) || 60));
      qm.momentUntil = now + seconds * 1000;
      qm.momentAskAt = now + QM_MOMENT_ASK_MS;
      this.log(`mesh qm: waiting up to ${seconds} seconds for ${names} to finish a fight or a talk`);
    }
    const leaving = peers.filter((p) => now - (qm.leavingAt?.get(p.peerId) ?? -Infinity) <= QM_LEAVING_MS);
    let last = now >= qm.momentUntil;
    if (last && qm.momentLast && !qm.momentExtra && leaving.length > 0) {
      Object.assign(qm, { momentExtra: true, momentLast: false, momentUntil: now + QM_EXTRA_MS, momentAskAt: now + QM_MOMENT_ASK_MS });
      last = false;
      this.log(`mesh qm: up to ${QM_EXTRA_MS / 1000} more seconds for ${leaving.map((p) => p.name).join(", ")}, on the way out of a fight`);
    }
    if ((last && qm.momentLast) || (qm.momentExtra && !leaving.length)) {
      this.log(`mesh qm: ${names} did not get free in time - trying again later`);
      qm.moment.clear();
      return false;
    }
    this.status = last ? `QM: asking ${names} one last time` : `QM: waiting for ${names} (${Math.ceil((qm.momentUntil - now) / 1000)}s)`;
    if (last || now >= qm.momentAskAt) {
      qm.momentLast = last;
      qm.momentAskAt = now + QM_MOMENT_ASK_MS;
      qm.freeAsk = null;
      for (const p of peers) {
        qm.servicedPeers.delete(p.peerId);
        const key = normalizeName(p.name);
        if (this.mesh.qmPeerPause?.get(key)?.busy)
          this.mesh.qmPeerPause.delete(key);
      }
    }
    return true;
  },

  // Without a pause a delivery that keeps failing would start a new session every few seconds.
  noteQmPeerResult(peerName, result, now = Date.now()) {
    const key = normalizeName(peerName);
    if (!key)
      return;
    this.mesh.qmPeerPause ??= new Map();
    if (result === "ok") {
      this.mesh.qmPeerPause.delete(key);
      return;
    }
    const prev = this.mesh.qmPeerPause.get(key);
    const steps = QM_PEER_PAUSE_MS.failed;
    const fails = (prev?.fails ?? 0) + (result === "failed" ? 1 : 0);
    const ms = result === "failed" ? steps[Math.min(fails, steps.length) - 1] : QM_PEER_PAUSE_MS[result];
    this.mesh.qmPeerPause.set(key, { until: now + ms, fails, at: now, busy: result === "busy" });
  },

  // A bot that has asked for a delivery since then gets one more try. For a busy one he goes on buying.
  isQmPeerPaused(peerName, now = Date.now(), askedAt = 0, buying = false) {
    const pause = this.mesh.qmPeerPause?.get(normalizeName(peerName));
    return !!pause && !(pause.busy && buying) && pause.until > now && !(askedAt > pause.at);
  },

  // True when the other bot has been on another delivery, or none, for a while: the message that ended ours was lost.
  hasQmPeerMovedOn(state, now = Date.now()) {
    const peer = this.mesh.peers.get(state.peerId);
    if (!peer || typeof peer.txId !== "string" || peer.txId === state.txId || (peer.at ?? 0) < (state.acceptedAt ?? state.startedAt ?? 0)) {
      state.otherTxSince = 0;
      return false;
    }
    state.otherTxSince ||= now;
    return now - state.otherTxSince > QM_MOVED_ON_MS;
  },

  // How many of an asked item an equal item (another dose of the same potion) may stand in for.
  isQmUntradeable(id) {
    return QM_UNTRADEABLE_IDS.has(id);
  },

  canQuartermasterUseHub() {
    return this.settings.bool("enableHubTrading", false) && this.settings.bool("meshQuartermasterUseHub", true);
  },

  isQuartermasterHubBuying() {
    return !!(this.qmSession && this.qmSession.phase === "buy_hub" && this.canQuartermasterUseHub());
  },

  // Single-leader QM election: if quartermasterName is set, only that account qualifies;
  // if blank and multiple MultiBox tabs share meshRole="quartermaster", elects ONE deterministic leader (active QM -> highest GP -> peerId)
  // while every other tab automatically serves as a peer and obeys QM_SYNC_BANKS & QM_PING!
  meshElectQuartermaster(now = Date.now()) {
    if (!this.isMeshEnabled())
      return null;
    const swPeers = this.meshSameWorldPeers(now);
    const cfgQm = this.getConfiguredQuartermasterName();
    const myBankGp = this.hasAuditedBankOnce ? (this.cachedBankOnly.get(COINS_ID) ?? 0) : 0;
    const designated = [];

    if (this.isDesignatedQuartermaster()) {
      designated.push({
        peerId: this.mesh.peerId,
        name: cleanUsername(this.getMyName()),
        normName: normalizeName(this.getMyName()),
        bankCoins: myBankGp,
        qmActive: !!this.qmSession,
        isSelf: true,
        explicit: true
      });
    }

    for (const p of swPeers) {
      const peerMatchesCfg = cfgQm ? (p.normName === cfgQm) : (p.meshRole === "quartermaster");
      if (!peerMatchesCfg || !p.qmEnabled)
        continue;
      const peerCache = this.readPeerBankCache(p.peerId, now);
      const peerBankGp = typeof peerCache?.bankCoins === "number"
        ? peerCache.bankCoins
        : (typeof p.bankCoins === "number" ? p.bankCoins : (Number(p.coins ?? 0) || 0));
      designated.push({
        peerId: p.peerId,
        name: p.name || p.peerId,
        normName: p.normName || normalizeName(p.name),
        bankCoins: Math.max(0, Number(peerBankGp) || 0),
        qmActive: !!p.qmActive,
        isSelf: false,
        explicit: true
      });
    }

    // Without a name in the settings: the one this bot has always had, and nobody else while he is away.
    const mine = cfgQm ? "" : this.assignedQm;
    if (mine) {
      const him = designated.find((d) => d.normName === mine) ?? null;
      if (!him && designated.length && now - (this.mesh.otherQmLogAt ?? 0) > 600000) {
        this.mesh.otherQmLogAt = now;
        this.log(`${designated[0].name} also has the role of Quartermaster, but ${mine} is mine. Set the Quartermaster name in the settings to change that`, "warn");
      }
      return him;
    }
    if (!designated.length)
      return null;
    // Prefer an already-active QM session first, then highest bank GP, then deterministic peerId tie-break
    designated.sort((a, b) =>
      (Number(b.qmActive) - Number(a.qmActive))
      || (b.bankCoins - a.bankCoins)
      || String(a.peerId).localeCompare(String(b.peerId))
    );
    this.noteAssignedQm?.(designated[0].name === designated[0].peerId ? "" : designated[0].name);
    return designated[0];
  },

  isPeerEligibleForQm(peer) {
    if (!peer || !peer.peerId || peer.peerId === this.mesh.peerId)
      return false;
    if (peer.qmActive)
      return false;
    const cfgQm = this.getConfiguredQuartermasterName();
    if (cfgQm && peer.normName && peer.normName === cfgQm)
      return false;
    return true;
  },

  // ---- Full Bank + Inventory + Equipment Ownership Scanner ------------------------------------
  createOwnershipIndex(peerNames = null) {
    const byId = new Map();
    const byName = new Map();
    const addEntry = (id, name, count) => {
      const qty = Math.max(0, Number(count ?? 1) || 0);
      if (qty <= 0)
        return;
      if (typeof id === "number" && id > 0) {
        const normId = this.normalizeItemId({ id, name });
        byId.set(normId, (byId.get(normId) ?? 0) + qty);
        if (id !== normId)
          byId.set(id, (byId.get(id) ?? 0) + qty);
      }
      const nm = lcName(name || peerNames?.get(id) || (typeof id === "number" ? (this.idNames.get(id) ?? itemName(id)) : ""));
      if (nm)
        byName.set(nm, (byName.get(nm) ?? 0) + qty);
    };
    return { byId, byName, addEntry };
  },

  buildFullOwnershipIndex(liveBankItems = null) {
    const { byId, byName, addEntry } = this.createOwnershipIndex();

    if (Array.isArray(liveBankItems)) {
      for (const item of liveBankItems) {
        if (item)
          addEntry(item.id, item.name, item.count ?? 1);
      }
    } else if (Bank.isOpen()) {
      for (const item of Bank.items()) {
        if (item)
          addEntry(item.id, item.name, item.count ?? 1);
      }
    } else {
      for (const [id, qty] of this.cachedBankOnly)
        addEntry(id, this.idNames.get(id) ?? itemName(id), qty);
    }

    for (const item of Inventory.items()) {
      if (item)
        addEntry(item.id, item.name, item.count ?? 1);
    }
    for (const item of Equipment.items()) {
      if (item)
        addEntry(item.id, item.name, item.count ?? 1);
    }
    return { byId, byName };
  },

  ownsExactItem(idx, id, name = "") {
    if ((idx.byId.get(id) ?? 0) > 0)
      return true;
    const nm = lcName(name || this.idNames.get(id) || itemName(id));
    if (nm && (idx.byName.get(nm) ?? 0) > 0)
      return true;
    const eqs = QM_EQUIVALENTS[id];
    if (Array.isArray(eqs)) {
      for (const eqId of eqs) {
        if ((idx.byId.get(eqId) ?? 0) > 0)
          return true;
        const eqNm = lcName(this.idNames.get(eqId) || itemName(eqId));
        if (eqNm && (idx.byName.get(eqNm) ?? 0) > 0)
          return true;
      }
    }
    return false;
  },

  ownsToolTierOrHigher(idx, kind, targetRank) {
    for (const t of TOOL_TIER_CATALOG[kind] ?? []) {
      if (t.rank >= targetRank && this.ownsExactItem(idx, t.id, t.name))
        return true;
    }
    return false;
  },

  qmCanWearEntry(entry, levels, quests) {
    if (!entry)
      return false;
    if (entry.reqQuest) {
      const q = quests ?? {};
      const qk = String(entry.reqQuest).toLowerCase();
      if (qk === "lost city" && !q.lostCity)
        return false;
      if (qk === "dragon slayer" && !q.dragonSlayer)
        return false;
      if (qk === "heroes' quest" && !q.heroesQuest)
        return false;
      if (qk === "legends' quest" && !q.legendsQuest)
        return false;
    }
    if (entry.reqs && typeof entry.reqs === "object") {
      for (const [sk, reqLvl] of Object.entries(entry.reqs)) {
        const have = Math.max(1, Number(levels?.[sk] ?? 1) || 1);
        if (have < reqLvl)
          return false;
      }
      return true;
    }
    if (entry.skill && entry.req) {
      const have = Math.max(1, Number(levels?.[entry.skill] ?? 1) || 1);
      return have >= entry.req;
    }
    return true;
  },

  qmBestOwnedTierInSlot(idx, slot, style = "melee") {
    const list = (style === "ranged" ? COMBAT_RANGED_SLOTS[slot] : COMBAT_MELEE_SLOTS[slot]) ?? [];
    let bestTier = 0;
    for (const e of list) {
      if (e.tier > bestTier && this.ownsExactItem(idx, e.id, e.name))
        bestTier = e.tier;
    }
    return bestTier;
  },

  ownsGearSlotOrHigher(idx, slot, targetTier, style = "melee") {
    return this.qmBestOwnedTierInSlot(idx, slot, style) >= targetTier;
  },

  mergePeerSkillAndQuestTelemetry(cache, peer, dg) {
    const mergedLevels = {};
    for (const src of [cache?.levels, dg?.levels, peer?.levels]) {
      if (!src || typeof src !== "object")
        continue;
      for (const [sk, val] of Object.entries(src)) {
        const num = Number(val);
        if (Number.isFinite(num) && num > (mergedLevels[sk] ?? 0))
          mergedLevels[sk] = num;
      }
    }
    const mergedQuests = {};
    for (const src of [cache?.quests, dg?.quests, peer?.quests]) {
      if (!src || typeof src !== "object")
        continue;
      for (const [k, v] of Object.entries(src)) {
        if (typeof v === "boolean")
          mergedQuests[k] = Boolean(mergedQuests[k] || v);
        else if (typeof v === "number" && Number.isFinite(v))
          mergedQuests[k] = Math.max(mergedQuests[k] ?? 0, v);
      }
    }
    return { levels: mergedLevels, quests: mergedQuests };
  },

  // Build full ownership index directly from another peer's shared bank + inventory + equipment cache!
  buildOwnershipIndexFromPeerCache(cache) {
    const peerNames = new Map(Array.isArray(cache?.names) ? cache.names : []);
    const { byId, byName, addEntry } = this.createOwnershipIndex(peerNames);

    for (const row of cache?.bank ?? []) {
      if (Array.isArray(row))
        addEntry(row[0], peerNames.get(row[0]) || "", row[1]);
    }
    for (const row of cache?.inv ?? []) {
      if (Array.isArray(row))
        addEntry(row[0], row[2] || peerNames.get(row[0]) || "", row[1]);
    }
    for (const row of cache?.equip ?? []) {
      if (Array.isArray(row))
        addEntry(row[0], row[2] || peerNames.get(row[0]) || "", row[1]);
    }
    return { byId, byName };
  },

  // Unified skill- & quest-aware gear/tool need calculator shared by self (`buildFleetGearNeeds`) AND Quartermaster fleet planning!
  // Supports Melee (all 6 slots incl. Rune chainbody pre-Dragon Slayer & equivalent fallback detection),
  // Ranged (Studded / Green-Black d'hide / Coif), and shop-fallback sourcing when hub trading is OFF.
  computeGearNeedsForAccount(idx, levels, quests, opts = {}) {
    const lvl = (skill) => Math.max(1, Number(levels?.[skill] ?? 1) || 1);
    const out = [];
    const seen = new Set();
    const canSourceId = typeof opts.canSourceId === "function" ? opts.canSourceId : null;
    const pushNeed = (id, cat, estCost, prio) => {
      if (!id || seen.has(id))
        return;
      seen.add(id);
      out.push({ id, qty: 1, cat, estCost: Math.max(10, Math.round(estCost || 100)), prio });
    };

    // 1. Best unlocked Woodcutting Axe & Mining Pickaxe (with shop/spare fallback when hub buying is OFF!)
    {
      const pickTool = (kind, skillLvl, practicalRanks, prio) => {
        const list = (TOOL_TIER_CATALOG[kind] ?? []).filter((t) => skillLvl >= t.req && practicalRanks.has(t.rank));
        if (!list.length)
          return;
        const ownedBest = (TOOL_TIER_CATALOG[kind] ?? []).find((t) => this.ownsExactItem(idx, t.id, t.name))?.rank ?? 0;
        const top = list[0];
        if (ownedBest >= top.rank)
          return;
        let chosen = top;
        if (!/^Rune /.test(top.name) && canSourceId && !canSourceId(top.id)) {
          const fallback = list.find((t) => t.rank > ownedBest && canSourceId(t.id));
          if (fallback)
            chosen = fallback;
        }
        const est = this.referencePrice(chosen.id) ?? (chosen.shopCost || chosen.hubEst || 500);
        pushNeed(chosen.id, "tool", est, prio);
      };
      pickTool("axe", lvl("woodcutting"), QM_PRACTICAL_AXE_RANKS, 100);
      pickTool("pickaxe", lvl("mining"), QM_PRACTICAL_PICK_RANKS, 98);
    }

    // 2. Core skilling tools (only if completely absent across bank + inv + equip)
    for (const tool of QM_CORE_TOOLS) {
      if (tool.skill && lvl(tool.skill) < tool.req)
        continue;
      if (!this.ownsExactItem(idx, tool.id, tool.name)) {
        pushNeed(tool.id, "tool", this.referencePrice(tool.id) ?? tool.estCost, tool.prio);
      }
    }

    // 3. Melee combat equipment across all 6 slots (using full COMBAT_MELEE_SLOTS + quest unlocks + shop fallback!)
    if (opts.useCombat !== false) {
      const slotPrio = { weapon: 95, amulet: 85, legs: 80, helm: 78, shield: 76, body: 74 };

      for (const slot of ["weapon", "amulet", "legs", "helm", "shield", "body"]) {
        const list = (COMBAT_MELEE_SLOTS[slot] ?? []).filter((e) => {
          if (QM_SKIP_BUY_GEAR_IDS.has(e.id))
            return false;
          if (slot !== "amulet" && e.tier <= 1)
            return false; // Skip Bronze starter items
          if (slot === "amulet" && e.tier > 4)
            return false; // Target Amulet of power (tier 4); owned Glory (tier 5) already satisfies ownsGearSlotOrHigher!
          return this.qmCanWearEntry(e, levels, quests);
        });
        if (!list.length)
          continue;

        const ownedTier = this.qmBestOwnedTierInSlot(idx, slot, "melee");
        const top = list[0];
        if (ownedTier >= top.tier)
          continue;

        let chosen = top;
        if (top.tier < QM_NO_STAND_IN_TIER && canSourceId && !canSourceId(top.id)) {
          // Hub trading off & no bank spare for top tier -> pick highest wearable tier that QM CAN supply from bank spare or NPC shop!
          const fallback = list.find((e) => e.tier > ownedTier && canSourceId(e.id));
          if (fallback)
            chosen = fallback;
        }
        const est = this.referencePrice(chosen.id) ?? (chosen.cost * 2);
        pushNeed(chosen.id, "combat", est, slotPrio[slot] ?? 70);
      }
    }

    // 4. Ranged armor equipment (Studded 20+, Green/Blue/Red/Black d'hide 40-70+, Coif 20+) using live Ranged + Defence levels!
    if (opts.useRanged !== false && lvl("ranged") >= 20) {
      const rangedPrio = { body: 68, legs: 66, hands: 64, helm: 62 };
      for (const slot of ["body", "legs", "hands", "helm"]) {
        const list = (COMBAT_RANGED_SLOTS[slot] ?? []).filter((e) => {
          if (e.tier <= 2)
            return false; // Skip plain Leather/Hardleather; start at Studded (tier 3) / Coif (tier 3)
          return this.qmCanWearEntry(e, levels, quests);
        });
        if (!list.length)
          continue;

        const ownedTier = this.qmBestOwnedTierInSlot(idx, slot, "ranged");
        const top = list[0];
        if (ownedTier >= top.tier)
          continue;

        let chosen = top;
        if (canSourceId && !canSourceId(top.id)) {
          const fallback = list.find((e) => e.tier > ownedTier && canSourceId(e.id));
          if (fallback)
            chosen = fallback;
        }
        const est = this.referencePrice(chosen.id) ?? (chosen.cost * 2);
        pushNeed(chosen.id, "ranged", est, rangedPrio[slot] ?? 62);
      }
    }

    out.sort((a, b) => b.prio - a.prio || a.estCost - b.estCost);
    return out.slice(0, 22).map((x) => [x.id, x.qty, x.cat, x.estCost]);
  },

  // Compute exact missing tools & combat gear for this bot after scanning ALL of bank + inventory + equipment.
  buildFleetGearNeeds() {
    if (!this.hasAuditedBankOnce && !Bank.isOpen())
      return [];
    const idx = this.buildFullOwnershipIndex();
    const levels = this.buildMeshSkillsSnapshot();
    const quests = this.buildMeshQuestsSnapshot();
    return this.computeGearNeedsForAccount(idx, levels, quests, {
      useCombat: !this.isSkillDisabled("combat"),
      useRanged: !this.isSkillDisabled("ranged")
    });
  },

  // Total deliverable QM bank spares across `id` and all QM_QUEST_ANYOF alternates (e.g. mixed Antipoison doses)
  qmTotalSpareWithAnyOf(id, liveOpenBank = false) {
    const alts = QM_QUEST_ANYOF[id];
    if (!Array.isArray(alts) || alts.length === 0)
      return this.qmSpareBankCount(id, liveOpenBank);
    const seen = new Set([id, ...alts]);
    let total = 0;
    for (const candidateId of seen)
      total += this.qmSpareBankCount(candidateId, liveOpenBank);
    return total;
  },

  // Live Bank Verification executed by the receiver AT Seers' Village bank before telling the Quartermaster what to withdraw!
  // Accepts any wearable, strictly-upgrading melee/ranged/tool item (including NPC-shop fallbacks when hub trading is OFF)
  // while strictly rejecting anything already owned or outclassed in live Bank + Inventory + Equipment!
  verifyNeededGearAgainstLiveBank(manifestItems) {
    const liveBank = Bank.isOpen() ? Bank.items() : null;
    const idx = this.buildFullOwnershipIndex(liveBank);
    const levels = this.buildMeshSkillsSnapshot();
    const quests = this.buildMeshQuestsSnapshot();
    const liveQuestMap = new Map(this.buildMeshReadyQuestNeeds(liveBank));
    const kept = [];
    const skipped = [];

    const need = this.meshCoinNeed();
    for (const entry of manifestItems ?? []) {
      const id = Array.isArray(entry) ? entry[0] : entry.id;
      const qty = Math.max(1, Number(Array.isArray(entry) ? entry[1] : (entry.qty ?? 1)) || 1);
      const nm = Array.isArray(entry) ? (entry[2] || itemName(id)) : (entry.name || itemName(id));

      const giftWant = id === COINS_ID ? need.gp : (FOOD_SET.has(lcName(nm)) ? need.food : 0);
      if (giftWant > 0) {
        const giftQty = Math.min(qty, giftWant);
        kept.push({ id, qty: giftQty, actualQty: giftQty, cat: "gift", name: nm, itemIds: idsForItem(id), noted: false, preHeld: 0 });
        continue;
      }

      // Phase 4: Check live ready-quest item deficits FIRST (handles partial stacks like 20/50 Rune essence & anyOf doses!)
      let questDeficit = liveQuestMap.get(id) ?? 0;
      if (questDeficit <= 0) {
        for (const [baseIdStr, alts] of Object.entries(QM_QUEST_ANYOF)) {
          if (alts.includes(id) && (liveQuestMap.get(Number(baseIdStr)) ?? 0) > 0) {
            questDeficit = liveQuestMap.get(Number(baseIdStr));
            break;
          }
        }
      }
      if (questDeficit > 0) {
        const needQty = Math.min(qty, questDeficit);
        kept.push({
          id,
          qty: needQty,
          actualQty: needQty,
          cat: "quest",
          name: nm,
          itemIds: idsForItem(id),
          noted: false,
          preHeld: 0
        });
        continue;
      }

      if (AMULET_PARTS.has(id) && this.amuletOrder?.()) {
        kept.push({ id, qty, actualQty: qty, cat: "quest", name: nm, itemIds: idsForItem(id), noted: false, preHeld: 0 });
        continue;
      }

      let reject = this.ownsExactItem(idx, id, nm);
      let matchedCatalog = false;

      if (!reject) {
        const axeTier = (TOOL_TIER_CATALOG.axe ?? []).find((t) => t.id === id);
        if (axeTier) {
          matchedCatalog = true;
          if ((levels.woodcutting ?? 1) < axeTier.req || this.ownsToolTierOrHigher(idx, "axe", axeTier.rank))
            reject = true;
        }
      }
      if (!reject && !matchedCatalog) {
        const pickTier = (TOOL_TIER_CATALOG.pickaxe ?? []).find((t) => t.id === id);
        if (pickTier) {
          matchedCatalog = true;
          if ((levels.mining ?? 1) < pickTier.req || this.ownsToolTierOrHigher(idx, "pickaxe", pickTier.rank))
            reject = true;
        }
      }
      if (!reject && !matchedCatalog) {
        const coreTool = QM_CORE_TOOLS.find((t) => t.id === id);
        if (coreTool) {
          matchedCatalog = true;
          if (coreTool.skill && (levels[coreTool.skill] ?? 1) < coreTool.req)
            reject = true;
        }
      }
      if (!reject && !matchedCatalog) {
        for (const slot of Object.keys(COMBAT_MELEE_SLOTS)) {
          const hit = (COMBAT_MELEE_SLOTS[slot] ?? []).find((e) => e.id === id);
          if (hit) {
            matchedCatalog = true;
            if (!this.qmCanWearEntry(hit, levels, quests) || this.ownsGearSlotOrHigher(idx, slot, hit.tier, "melee"))
              reject = true;
            break;
          }
        }
      }
      if (!reject && !matchedCatalog) {
        for (const slot of Object.keys(COMBAT_RANGED_SLOTS)) {
          const hit = (COMBAT_RANGED_SLOTS[slot] ?? []).find((e) => e.id === id);
          if (hit) {
            matchedCatalog = true;
            if (!this.qmCanWearEntry(hit, levels, quests) || this.ownsGearSlotOrHigher(idx, slot, hit.tier, "ranged"))
              reject = true;
            break;
          }
        }
      }

      if (reject || !matchedCatalog) {
        skipped.push(nm);
        continue;
      }
      kept.push({
        id,
        qty: Math.max(1, qty),
        actualQty: Math.max(1, qty),
        name: nm,
        itemIds: idsForItem(id),
        noted: false,
        preHeld: 0
      });
    }

    if (skipped.length > 0) {
      this.log(`mesh qm [receiver]: full bank scan excluded [${skipped.join(", ")}] from handoff`);
    }
    return kept;
  },

  // After a look into the bank: never count more for the others than there is (eaten, used up, lost in a death).
  trimFleetStock() {
    for (const [id, qty] of this.fleetStock) {
      const held = (this.cachedBankOnly.get(id) ?? 0) + countHeld(idsForItem(id));
      if (held <= 0)
        this.fleetStock.delete(id);
      else if (held < qty)
        this.fleetStock.set(id, held);
    }
  },

  // The others come first: the Quartermaster only holds back what a quest he has already begun needs.
  qmOwnReserve(id) {
    if (!this.isDesignatedQuartermaster())
      return this.questReserved.get(id) ?? 0;
    return (this.questStatuses ?? []).reduce((sum, qs) => sum
      + (normalizeQuestStatus(qs.rawStatus) === "in_progress" ? qs.reserved?.get(id) ?? 0 : 0), 0);
  },

  // How many copies of `id` the Quartermaster can safely hand out from bank:
  // Items bought, made or collected for the fleet (fleetStock, also from earlier rounds) are ALWAYS 100% deliverable,
  // while pre-existing personal gear/tools keep 1 copy for the Quartermaster unless it wears/holds a copy or owns a higher tier.
  qmSpareBankCount(id, liveOpenBank = false) {
    const inBank = (liveOpenBank && Bank.isOpen())
      ? Math.max(0, bankCount(id) - this.qmOwnReserve(id))
      : Math.max(0, (this.cachedBankOnly.get(id) ?? 0) - this.qmOwnReserve(id));
    if (inBank <= 0)
      return 0;
    if (id === COINS_ID)
      return this.qmSpareCoins();
    return Math.max(0, this.qmSpareBeforeHolds(id, inBank, liveOpenBank) - (this.ledgerHeldQty?.(id) ?? 0));
  },

  qmSpareBeforeHolds(id, inBank, liveOpenBank) {
    const fleetBought = (this.qmSession?.boughtCounts ?? this.fleetStock)?.get(id) ?? 0;

    // If QM already holds or wears 1 copy outside the bank, ALL bank copies are spare!
    const nm = this.idNames.get(id) ?? itemName(id);
    if (Equipment.contains(nm) || invCountById(id) > 0)
      return inBank;

    const idx = this.buildFullOwnershipIndex(liveOpenBank && Bank.isOpen() ? Bank.items() : null);
    let personalKeep = 0;

    const axeTier = (TOOL_TIER_CATALOG.axe ?? []).find((t) => t.id === id);
    if (axeTier) {
      const hasBetter = (TOOL_TIER_CATALOG.axe ?? []).some((t) => t.rank > axeTier.rank && this.ownsExactItem(idx, t.id, t.name));
      personalKeep = hasBetter ? 0 : 1;
    } else {
      const pickTier = (TOOL_TIER_CATALOG.pickaxe ?? []).find((t) => t.id === id);
      if (pickTier) {
        const hasBetter = (TOOL_TIER_CATALOG.pickaxe ?? []).some((t) => t.rank > pickTier.rank && this.ownsExactItem(idx, t.id, t.name));
        personalKeep = hasBetter ? 0 : 1;
      } else {
        let matchedGear = false;
        for (const slotMap of [COMBAT_MELEE_SLOTS, COMBAT_RANGED_SLOTS]) {
          for (const slot of Object.keys(slotMap)) {
            const list = slotMap[slot] ?? [];
            const hit = list.find((e) => e.id === id);
            if (hit) {
              matchedGear = true;
              const hasBetter = list.some((e) => e.tier > hit.tier && this.ownsExactItem(idx, e.id, e.name));
              personalKeep = hasBetter ? 0 : 1;
              break;
            }
          }
          if (matchedGear)
            break;
        }
        if (!matchedGear && QM_CORE_TOOL_ID_SET.has(id)) {
          personalKeep = 1;
        } else if (!matchedGear && typeof QM_PERSONAL_KEEP_FLOOR[id] === "number") {
          personalKeep = QM_PERSONAL_KEEP_FLOOR[id];
        } else if (!matchedGear && QM_ANTIPOISON_IDS.includes(id)) {
          // Keep 1 Antipoison across the dose family unless QM holds another dose in bank/pack
          const hasHigherAlt = QM_ANTIPOISON_IDS.some((altId) => {
            if (altId === id)
              return false;
            const altBank = (liveOpenBank && Bank.isOpen())
              ? Math.max(0, bankCount(altId) - this.qmOwnReserve(altId))
              : Math.max(0, (this.cachedBankOnly.get(altId) ?? 0) - this.qmOwnReserve(altId));
            return altBank > 0 || invCountById(altId) > 0;
          });
          personalKeep = hasHigherAlt ? 0 : 1;
        }
      }
    }

    return Math.min(inBank, Math.max(0, inBank - personalKeep, fleetBought));
  },

  // ---- Quartermaster Trigger & Session Lifecycle ----------------------------------------------
  async meshMaybeStartQuartermaster(now = Date.now()) {
    if (!this.isDesignatedQuartermaster())
      return false;
    if (this.qmSession || this.meshTransfer?.isQmBundle)
      return false;
    if (Skills.hpFraction() < 0.35 || (this.cannon?.placedAt ?? 0) > 0)
      return false;
    if (this.isMidQuestStep())
      return false; // his own quest gets a safe stopping point too
    if (inHuntingDungeon(this))
      return false; // after this trip

    const leader = this.meshElectQuartermaster(now);
    if (!leader || !leader.isSelf)
      return false;

    // Startup split-brain guard: never overwrite an unexpired QM_SYNC_BANKS directive already issued by another
    // same-world tab while heartbeats/election settle (unless our character is explicitly named in quartermasterName).
    const activeDir = this.readQmDirective(now);
    if (activeDir && activeDir.type === "QM_SYNC_BANKS" && activeDir.from && activeDir.from !== this.mesh.peerId
      && (!activeDir.expiresAt || now < activeDir.expiresAt)) {
      const myWorld = this.getMeshWorld();
      const dirWorld = Number(activeDir.world) || 0;
      const sameDirWorld = myWorld === 0 || dirWorld === 0 || myWorld === dirWorld;
      if (sameDirWorld) {
        const cfgQm = this.getConfiguredQuartermasterName();
        const myNorm = normalizeName(this.getMyName());
        const dirNorm = normalizeName(activeDir.name || "");
        if (!cfgQm || !myNorm || myNorm !== cfgQm || dirNorm === cfgQm)
          return false;
      }
    }

    if (this.fleetReady && !this.fleetReady(now))
      return false;
    if (this.isStorageReady && !this.isStorageReady(now))
      return false;
    const peerBots = this.meshSameWorldPeers(now).filter((p) => this.isPeerEligibleForQm(p));
    if (peerBots.length === 0)
      return false;

    const bankGp = this.hasAuditedBankOnce ? (this.cachedBankOnly.get(COINS_ID) ?? 0) : invCoins();

    // Top-Priority One-Time Startup Fleet Bank Sync: runs IMMEDIATELY when Quartermaster is selected
    // (preempts QM's own delegate/combat/non-QM transfer/shop and forces ALL same-world peers to bank)!
    if (!this.mesh.qmInitialSyncDone) {
      if (this.delegate) {
        this.stopBuiltin("preempted by Quartermaster activation");
        this.log("mesh qm: preempted own delegate to start immediate fleet bank sync");
      }
      try { if (Shop.isOpen()) await Shop.close(); } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:meshMaybeStartQuartermaster", err); }
      try { if (ChatDialog.canContinue()) await ChatDialog.continue(); } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:meshMaybeStartQuartermaster", err); }
      this.activeDeal = null;
      this.pendingOrder = null;

      const syncId = `sync-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const expiresAt = now + QM_BANK_SYNC_TIMEOUT_MS;
      const targetIds = peerBots.map((p) => p.peerId);
      const syncState = {
        syncId,
        startedAt: now,
        lastBroadcastAt: now,
        expiresAt,
        pendingPeers: new Set(targetIds),
        donePeers: new Set(),
        totalPeers: targetIds.length
      };

      this.activeJob = { type: "mesh_quartermaster" };
      this.pendingOrder = null;
      this.mode = "mesh_quartermaster";
      this.qmSession = newQmSession(now, "sync_banks", syncState, this.fleetStock);

      this.writeQmDirective({ type: "QM_SYNC_BANKS", syncId, expiresAt, doneIds: [] });
      this.sendMeshPacket("QM_SYNC_BANKS", { syncId, expiresAt, doneIds: [] });
      this.log(`=== FLEET QUARTERMASTER ACTIVATED (Leader: ${this.getMyName() || this.mesh.peerId} | W${this.mesh.world || "?"}) — sent FORCE-BANK SYNC to ${targetIds.length} peer(s) ===`);
      return true;
    }

    // Subsequent sessions after initial sync: require own audit + cooldown + actionable peer demand
    if (!this.hasAuditedBankOnce)
      return false;
    if (this.meshTransfer || this.activeDeal || this.pendingOrder || Trade.active())
      return false;

    const demand = this.collectFleetGearDemand(now, false);
    const reserve = Math.max(this.settings.num("coinReserve", 2000), this.settings.num("meshQuartermasterReserveGp", 25000));
    const budget = Math.max(0, bankGp - reserve);
    const someoneFree = demand.peers.some((p) => !this.mesh.peers.get(p.peerId)?.qmBusy);
    const givers = someoneFree ? this.qmGivers(now) : [];
    const funds = budget + givers.reduce((sum, g) => sum + (g.spare.get(COINS_ID) ?? 0), 0); // short of coins he asks the others
    const allowHubBuy = this.canQuartermasterUseHub();
    const allowShopBuy = true;
    // While all are on a quest he still buys what they need, but not without a break.
    const canShopForBusy = now - (this.mesh.qmBusyShopAt ?? 0) > QM_BUSY_SHOP_EVERY_MS;
    // Item by item: what lies ready is a reason to start only if a bot that is free wants it.
    // One that was busy a moment ago is still left alone, and a round for it would end with nothing.
    const canServe = (p) => {
      const seen = this.mesh.peers.get(p.peerId);
      return !seen?.qmBusy && !this.isQmPeerPaused(p.name, now, Math.max(seen?.resupply?.at ?? 0, seen?.waitsForQm ?? 0));
    };
    const freeWants = new Set(demand.peers.filter(canServe).flatMap((p) => p.items.map((it) => it.id)));
    const actionable = (item, forFree) => {
      const spare = this.qmTotalSpareWithAnyOf(item.id, false);
      if (forFree && spare > 0)
        return true;
      if (spare >= item.totalQty)
        return false;
      if (givers.some((g) => g.spare.has(item.id)) || this.qmCraftable(item.id, 1) > 0)
        return true;
      if ((this.mesh.qmBuyCooldown.get(item.id) ?? 0) > now)
        return false;
      if (allowHubBuy)
        return item.estCost <= budget;
      return allowShopBuy && this.qmBuyOptions(item.id).some(([, shop]) => Math.min(item.estCost, shop.approxCost || Infinity) <= funds);
    };
    const forFreeBot = demand.totals.some((item) => freeWants.has(item.id) && actionable(item, true));
    const hasSomethingActionable = forFreeBot || (canShopForBusy && demand.totals.some((item) => actionable(item, false)));
    const stockUp = !hasSomethingActionable && this.shouldQmStockUp(budget, now);
    if (!hasSomethingActionable && !stockUp)
      return false;

    if (this.delegate)
      this.stopBuiltin("preempted by Quartermaster session");
    try { if (Shop.isOpen()) await Shop.close(); } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:meshMaybeStartQuartermaster", err); }

    this.activeJob = { type: "mesh_quartermaster" };
    this.pendingOrder = null;
    this.mode = "mesh_quartermaster";
    this.qmSession = newQmSession(now, "audit_hub", null, this.fleetStock);
    this.qmSession.stockUp = stockUp;
    if (!forFreeBot)
      this.mesh.qmBusyShopAt = now;
    if (stockUp) {
      this.mesh.qmStockUpAt = now;
      this.log("mesh qm: nobody needs anything now - stocking up for the next quests");
    }
    this.refreshQmPlan(demand.peers); // the bots hear at once that somebody is on it
    this.log(`=== FLEET QUARTERMASTER RESUMED (Role: QUARTERMASTER | ${n(bankGp)}gp in bank) — ${demand.peers.length} peer(s) need ${demand.totals.length} supply/gear/quest type(s) ===`);
    return true;
  },

  // Units that went out after the bot wrote its list, so they are not on it yet. Counted delivery by delivery.
  qmSentSince(peerId, id, listAt) {
    const same = new Set([id, ...(QM_QUEST_ANYOF[id] ?? [])]);
    const booked = new Set(this.ledger?.done.map((r) => r.txId)); // in the record, which also knows earlier rounds
    return (this.qmSession?.sentLog ?? []).reduce((sum, d) => sum + (d.peerId === peerId && same.has(d.id) && d.at >= listAt && !booked.has(d.txId) ? d.qty : 0), 0)
      + (this.ledgerSentSince?.(this.mesh.peers.get(peerId)?.name, same, listAt) ?? 0);
  },

  // The bot turned an item down because it has it, whatever its list says: not again in this round, unless it asks for
  // more, or a newer list came without the item: what it asks for after that is a new request.
  noteQmOwned(peerId, sentId, qty) {
    const owned = this.qmSession?.owned;
    if (!owned)
      return;
    if (!owned.has(peerId))
      owned.set(peerId, new Map());
    // What it asked for: he may have offered a substitute, another dose for example.
    const asked = this.qmSession.asked?.get(peerId) ?? new Map();
    const id = asked.has(sentId) ? sentId : [...asked.keys()].find((k) => QM_QUEST_ANYOF[k]?.includes(sentId)) ?? sentId;
    owned.get(peerId).set(id, { qty: Math.max(owned.get(peerId).get(id)?.qty ?? 0, Math.max(1, qty || 1)), at: Date.now(), quest: asked.get(id) === "quest" });
  },

  // Gear can also be missing because he has no source for it now (`canSource`); that is not taken off the list.
  forgetQmOwned(peerId, wanted, listAt, canSource) {
    const owned = this.qmSession?.owned?.get(peerId);
    for (const [id, no] of owned ?? []) {
      if (listAt > no.at && !wanted.some((it) => it.id === id) && (no.quest || canSource(id)))
        owned.delete(id);
    }
  },

  // Directly reads every same-world peer's full bank + inventory + equipment cache (no distance or side restriction!).
  collectFleetGearDemand(now = Date.now(), forDistribute = false, withPaused = false) {
    const peers = [];
    const byItem = new Map();
    const myTile = localTile() ?? TRADING_HUB_TILE;
    const mySide = meshRegionForTile(myTile);

    for (const peer of this.meshSameWorldPeers(now)) {
      if (!this.isPeerEligibleForQm(peer) || (!withPaused && this.isQmPeerPaused(peer.name, now, Math.max(peer.resupply?.at ?? 0, peer.waitsForQm ?? 0), !forDistribute)))
        continue;
      const cache = this.readPeerBankCache(peer.peerId, now);
      const dg = this.mesh.digests.get(peer.peerId);

      // All peers (meshRole !== "quartermaster") are eligible for QM bulk supply & priority distribution pings;
      // let handleQmPing() enforce live safety on the peer side instead of trusting a stale heartbeat!
      void forDistribute;

      let gearRows = [];
      let source = "none";
      const allowHubBuy = this.canQuartermasterUseHub();
      const canSourceId = (itemId) => allowHubBuy || this.qmSpareBankCount(itemId, false) > 0 || !!this.resolveQmShopSource(itemId);
      if (cache && Array.isArray(cache.bank)) {
        const idx = this.buildOwnershipIndexFromPeerCache(cache);
        const live = this.mergePeerSkillAndQuestTelemetry(cache, peer, dg);
        gearRows = this.computeGearNeedsForAccount(idx, live.levels, live.quests, {
          useCombat: cache.useCombat,
          useRanged: cache.useRanged,
          canSourceId
        });
        source = "bankcache";
      } else if (dg && now - (dg.at ?? 0) <= 150000 && Array.isArray(dg.gearNeeds)) {
        gearRows = dg.gearNeeds;
        source = "digest";
      }

      // Phase 4: Merge peer's live readyQuestNeeds (only quests whose skill & QP requirements are ALREADY met!)
      if (this.qmSession?.phase === "audit_hub" && !forDistribute)
        qmTrace(this, "needs", () => ({peer:peer.peerId,
          cacheAgeMs: cache ? now-cache.at : null, digestAgeMs: dg ? now-dg.at : null,
          cacheRows:cache?.readyQuestNeeds?.length, digestRows:dg?.readyQuestNeeds?.length,
          cacheAt:cache?.at, digestAt:dg?.at}));
      const fromDigest = dg && now - (dg.at ?? 0) <= 150000 && Array.isArray(dg.readyQuestNeeds) && (dg.at ?? 0) >= (Array.isArray(cache?.readyQuestNeeds) ? cache.at : 0);
      const rawQuestRows = fromDigest ? dg.readyQuestNeeds : (cache?.readyQuestNeeds ?? []); // the newer of the two
      const listAt = Math.max(cache?.at ?? 0, fromDigest ? dg.at : 0);
      const order = (fromDigest ? dg.order : cache?.order) ?? null;
      const nowQty = new Map((order?.now ?? []).filter(Array.isArray)); // what the quest waits for, out of the whole amount

      // Shared wealth: coins a quest costs, or a new account's first coins and food
      const gift = [];
      if (cache?.coinNeed?.gp > 0 && this.qmSpareCoins() - this.settings.num("meshQuartermasterReserveGp", 25000) >= cache.coinNeed.gp)
        gift.push([COINS_ID, Math.min(15000, cache.coinNeed.gp)]);
      const giftItems = this.resupplyItems({ items: gift, food: cache?.coinNeed?.food ?? 0 }, 15000);
      const resupply = peer.resupply && peer.resupply.tile && now - (peer.at ?? 0) < 60000 ? peer.resupply : null;
      if (!resupply && !this.mesh.qmJobs?.[peer.peerId]?.make && !gearRows.length && !rawQuestRows.length && !giftItems.length) {
        this.forgetQmOwned(peer.peerId, [], listAt, source === "bankcache" ? canSourceId : () => true);
        continue;
      }
      const getting = new Set(Array.isArray(peer.getting) ? peer.getting : []);

      const peerItemMap = new Map();
      // 1. Add ready-quest items FIRST (top priority so peers unlock quests in the same Seers' handoff!)
      for (const row of rawQuestRows) {
        if (!Array.isArray(row) || typeof row[0] !== "number")
          continue;
        const qid = row[0];
        if (QM_UNTRADEABLE_IDS.has(qid) || getting.has(qid) || this.isLedgerOpen?.(peer.name, qid))
          continue; // it is fetching that itself
        const qQty = Math.max(1, Math.min(qmMaxQty(qid), Math.round(Number(row[1]) || 1)));
        const shop = this.resolveQmShopSource(qid);
        const estCost = Math.max(2, shop?.approxCost ?? this.referencePrice(qid) ?? 100);
        const existing = peerItemMap.get(qid);
        if (existing) {
          existing.qty = Math.max(existing.qty, qQty);
        } else {
          peerItemMap.set(qid, { id: qid, qty: qQty, cat: "quest", estCost, prio: nowQty.has(qid) ? 120 : 110 });
        }
      }

      // 2. Merge gear & tools (deduplicating reusable tools like Knife/Hammer/Lobster pot/Moulds!)
      for (const row of gearRows) {
        if (!Array.isArray(row) || typeof row[0] !== "number")
          continue;
        const [id, qty, cat, estCost] = row;
        const needQty = Math.max(1, Number(qty) || 1);
        const existing = peerItemMap.get(id);
        if (existing) {
          existing.qty = Math.max(existing.qty, needQty);
        } else {
          peerItemMap.set(id, { id, qty: needQty, cat: cat || "tool", estCost: estCost || 100, prio: cat === "tool" ? 90 : 75 });
        }
      }

      // The bot that makes the amulets gets the material for them
      for (const [id, qty] of this.mesh.qmJobs?.[peer.peerId]?.make ? this.amuletParts(peer.peerId, new Map(cache?.bank ?? [])) : []) {
        const row = peerItemMap.get(id) ?? { id, qty: 0, cat: "quest", estCost: Math.max(2, this.resolveQmShopSource(id)?.approxCost ?? this.referencePrice(id) ?? 100), prio: 60 };
        row.qty = Math.max(row.qty, qty);
        peerItemMap.set(id, row);
      }

      for (const it of giftItems)
        peerItemMap.set(it.id, it);
      const wanted = resupply ? this.resupplyItems(resupply) : [...peerItemMap.values()].sort((a, b) => (b.prio ?? 0) - (a.prio ?? 0) || a.estCost - b.estCost);
      // What we handed over after it wrote that list is not on it yet.
      const askedAt = resupply ? resupply.at ?? 0 : listAt;
      if (!resupply)
        this.forgetQmOwned(peer.peerId, wanted, listAt, source === "bankcache" ? canSourceId : () => true);
      if (this.qmSession)
        (this.qmSession.asked ??= new Map()).set(peer.peerId, new Map(wanted.map((it) => [it.id, it.cat])));
      const counted = new Map(); // an item can be on the list twice (quest item and food): each delivery counts once
      const items = wanted.map((it) => {
        const key = Math.min(it.id, ...(QM_QUEST_ANYOF[it.id] ?? []));
        const used = counted.get(key) ?? 0;
        const sent = Math.min(it.qty, Math.max(0, this.qmSentSince(peer.peerId, it.id, askedAt) - used));
        counted.set(key, used + sent);
        const urgent = resupply ? it.qty : Math.min(it.qty, nowQty.get(it.id) ?? 0);
        return { ...it, qty: it.qty - sent, now: Math.max(0, urgent - sent) };
      })
        .filter((it) => it.qty > 0 && it.qty > (this.qmSession?.owned?.get(peer.peerId)?.get(it.id)?.qty ?? 0));
      if (items.length === 0)
        continue;
      for (const it of items) {
        const cur = byItem.get(it.id) ?? { id: it.id, totalQty: 0, cat: it.cat, estCost: it.estCost };
        if (it.cat === "quest")
          cur.cat = "quest";
        cur.totalQty += it.qty;
        cur.estCost = Math.min(cur.estCost, it.estCost);
        byItem.set(it.id, cur);
      }

      if (items.length > 0) {
        const peerTile = peer.tile ?? dg?.tile ?? null;
        const side = peer.side || dg?.side || "unknown";
        const distToHub = peerTile ? planarDist(peerTile, myTile) : 9999; // from the Quartermaster
        const hasQuestNeeds = items.some((x) => x.cat === "quest");
        peers.push({ peerId: peer.peerId, name: peer.name || peer.peerId, side, tile: peerTile, distToHub, source, hasQuestNeeds, items, resupply, order });
      }
    }

    // Our own side first (or the one we are sailing to), so the mountain is crossed once -> bots standing and waiting
    // -> quest items -> nearest
    const firstSide = this.qmSession?.crossTo ?? mySide;
    peers.sort((a, b) => {
      const srA = Number(a.side !== firstSide);
      const srB = Number(b.side !== firstSide);
      if (srA !== srB)
        return srA - srB;
      if (!a.resupply !== !b.resupply)
        return a.resupply ? -1 : 1;
      const qA = a.hasQuestNeeds ? 0 : 1;
      const qB = b.hasQuestNeeds ? 0 : 1;
      if (qA !== qB)
        return qA - qB;
      if (a.distToHub !== b.distToHub)
        return a.distToHub - b.distToHub;
      return b.items.length - a.items.length;
    });

    const catRank = (cat) => (cat === "quest" ? 0 : (cat === "tool" ? 1 : (cat === "combat" ? 2 : 3)));
    const totals = [...byItem.values()].sort((a, b) =>
      catRank(a.cat) - catRank(b.cat) || a.estCost - b.estCost
    );
    return { peers, totals };
  },

  // Called from src/trading/hub.js when a hub scan/trade completes or fails during Quartermaster buying
  afterQuartermasterHubStep(itemId, boughtQty = 0, failedReason = "") {
    const qm = this.qmSession;
    if (!qm)
      return false;
    qmTrace(this, "hub_purchase", () => ({itemId,boughtQty,failed:!!failedReason}));
    if (boughtQty > 0) {
      qm.itemsBought += boughtQty;
      qm.boughtCounts.set(itemId, (qm.boughtCounts.get(itemId) ?? 0) + boughtQty);
      const entry = qm.hubQueue.find((x) => x.id === itemId);
      if (entry) {
        entry.qty = Math.max(0, entry.qty - boughtQty);
        if (entry.qty === 0)
          qm.hubQueue = qm.hubQueue.filter((x) => x.id !== itemId);
      }
      this.log(`mesh qm: bought ${n(boughtQty)} x ${itemName(itemId)} at Seers' hub (${qm.hubQueue.length} item type(s) left to buy)`);
    } else if (failedReason) {
      const removed = qm.hubQueue.find((x) => x.id === itemId);
      qm.hubQueue = qm.hubQueue.filter((x) => x.id !== itemId);
      if (removed && this.resolveQmShopSource(itemId)) {
        qm.shopQueue.push(removed);
        this.log(`mesh qm: ${itemName(itemId)} unavailable at Seers' (${failedReason}) — queuing for NPC shop fallback`);
      } else {
        this.log(`mesh qm: skipping ${itemName(itemId)} (${failedReason})`);
      }
    }
    this.activeDeal = null;
    this.pendingOrder = null;
    this.needsReaudit = false;
    this.mode = "mesh_quartermaster";
    return true;
  },

  // How a round of deliveries ended, bot by bot.
  qmOutcome(qm, now = Date.now()) {
    const short = this.collectFleetGearDemand(now, true, true).peers.map((p) => p.peerId);
    const silent = [...(qm.freeAsk?.asked ?? [])].filter((id) => !qm.freeAsk.answers.has(id));
    const busy = short.filter((id) => qm.busyAt.has(id)).length;
    const partial = short.filter((id) => qm.deliveredPeers.has(id)).length;
    const unclear = this.ledger?.open.filter((r) => r.state === "uncertain").length ?? 0;
    return { delivered: qm.deliveredPeers.size, busy, unfilled: short.length - busy, silent: silent.length, partial, unclear };
  },

  async finishQuartermasterSession(reason = "done", outcome = null) {
    qmTrace(this, "round_end", () => ({reason,...outcome,delivered:this.qmSession?.deliveredPeers?.size,shopRowsLeft:this.qmSession?.shopQueue?.length}));
    const qm = this.qmSession;
    if (qm?.pingPending?.peerId) {
      this.sendMeshPacket("TX_CANCEL", { to: qm.pingPending.peerId, txId: qm.pingPending.txId, reason: "qm_finished" });
    }
    if (qm?.enRoutePeer?.peerId) {
      this.sendMeshPacket("TX_CANCEL", { to: qm.enRoutePeer.peerId, txId: qm.enRoutePeer.txId, reason: "qm_finished" });
    }
    this.clearQmDirective();
    if (this.delegate?.canonicalName === "BankSorter")
      this.stopBuiltin("quartermaster session ended");
    if (this.meshTransfer)
      await this.abortMeshTransfer("qm_finished", true);
    try { if (Shop.isOpen()) await Shop.close(); } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:finishQuartermasterSession", err); }
    try {
      if (this.isAtQmBase() && (invCoins() > 0 || invFree() < 24)) {
        if (await this.openBankReady()) {
          await safeDepositAllExcept(this.keepNamesInPack(false));
          await this.closeBankAndSync();
        }
      }
    } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:finishQuartermasterSession", err); }

    if (qm) {
      this.log(`=== FLEET QUARTERMASTER FINISHED (${reason}) | Bought: ${qm.itemsBought} | Delivered: ${qm.itemsDelivered} item(s) to ${qm.peersDelivered} bot(s)${outcome ? ` | Busy: ${outcome.busy} | Still short: ${outcome.unfilled}${outcome.partial ? ` (${outcome.partial} got a part)` : ""}${outcome.silent ? ` | No answer: ${outcome.silent}` : ""}${outcome.unclear ? ` | Unresolved: ${outcome.unclear}` : ""}` : ""} ===`);
    }
    this.qmSession = null;
    if (this.activeJob?.type === "mesh_quartermaster")
      this.activeJob = null;
    this.mode = "waiting";
    this.deadline = Date.now() + 2000;
    this.needsReaudit = true;
  },

  // Quartermaster-specific cross-mountain shop resolver: considers BOTH West and East NPC shops
  // (e.g. Harry/Arhein/Aemad on West + Nurmof/Bob/Gerrant/Rommik on East), preferring same-side first!
  resolveQmShopSource(id, preferredSide = null) {
    const list = SHOP_OPTIONS[id];
    if (!Array.isArray(list) || list.length === 0)
      return null;
    const here = localTile() ?? TRADING_HUB_TILE;
    const mySide = preferredSide || (here.x < WHITE_WOLF_DIVIDER_X ? "west" : "east");
    const eligible = list.filter((s) => {
      if (!s || !s.tile || !s.npc || NON_2004_SHOP_NPC_RE.test(s.npc))
        return false;
      if (isKaramjaTile(s.tile) || this.isSourceBlocked(s, id))
        return false;
      if (s.reqSkill && Skills.level(s.reqSkill.skill) < s.reqSkill.level)
        return false;
      if ((s.reqQuest && !this.isQuestConfirmedComplete(s.reqQuest)) || (s.reqQp && !(Quests.points() >= s.reqQp)))
        return false;
      return this.qmShelf(s, id) > 0;
    });
    if (!eligible.length)
      return null;
    eligible.sort((a, b) => {
      const aSide = a.tile.x < WHITE_WOLF_DIVIDER_X ? "west" : "east";
      const bSide = b.tile.x < WHITE_WOLF_DIVIDER_X ? "west" : "east";
      const aSame = aSide === mySide ? 0 : 1;
      const bSame = bSide === mySide ? 0 : 1;
      if (aSame !== bSame)
        return aSame - bSame;
      return planarDist(here, a.tile) - planarDist(here, b.tile);
    });
    return eligible[0];
  },

  // How many pieces of an item to expect in a slow shop. Nobody has looked yet: a full shelf. After a visit: what was left, and
  // a full shelf again once there was time for it. Without this he would run to an empty shelf over and over.
  qmShelf(shop, id, now = Date.now()) {
    if (!shop.stock)
      return Infinity;
    const seen = this.mesh.qmShelves?.get(`${shop.npc}:${id}`);
    if (!seen || now - seen.at >= Math.max(QM_SHELF_MIN_MS, (shop.stock - seen.left) * shop.restock * 600))
      return shop.stock;
    return seen.left;
  },

  noteQmShelf(shop, id, left) {
    if (shop.stock)
      (this.mesh.qmShelves ??= new Map()).set(`${shop.npc}:${id}`, { left: Math.max(0, Math.min(left, shop.stock)), at: Date.now() });
  },

  // Where he can buy an item or one that counts as the same: [[id, shop, how many are there]].
  qmBuyOptions(id) {
    return [...new Set([id, ...(QM_QUEST_ANYOF[id] ?? [])])].map((opt) => [opt, this.resolveQmShopSource(opt)]).filter(([, shop]) => shop).map(([opt, shop]) => [opt, shop, this.qmShelf(shop, opt)]);
  },

  // The walker finds its way through doors, not up to a shop on another floor.
  async climbToShop(shop) {
    const level = localTile()?.level ?? 0;
    if (!shop.stairs || level === shop.tile.level)
      return "there";
    if (!isWithinTile(shop.stairs.stand, 3))
      return await this.safeWalkNear(shop.stairs.stand, 1, `stairs to ${shop.npc}`) ? "on_the_way" : "failed";
    const stairs = Locs.query().where((l) => l.id === shop.stairs.up).within(6).nearest();
    if (!stairs || !await interactAny(stairs, ["Climb-up", "Walk-up"]))
      return "failed";
    await Execution.delayUntil(() => (localTile()?.level ?? level) !== level, 5000);
    return (localTile()?.level ?? level) !== level ? "on_the_way" : "failed";
  },

  // Group & sort Quartermaster NPC shop queue by side (current side first -> single opposite-side sweep), then by vendor!
  sortQmShopQueueByVendor(queue) {
    if (!Array.isArray(queue) || queue.length === 0)
      return [];
    const here = localTile() ?? TRADING_HUB_TILE;
    const mySide = here.x < WHITE_WOLF_DIVIDER_X ? "west" : "east";
    const eastAnchor = new Tile(3027, 3218, 0); // Port Sarim arrival dock for East-side sweep
    const groups = new Map();
    for (const entry of queue) {
      if (!entry || !(entry.qty > 0))
        continue;
      const shop = this.resolveQmShopSource(entry.id, mySide);
      if (!shop)
        continue;
      const side = shop.tile.x < WHITE_WOLF_DIVIDER_X ? "west" : "east";
      const key = `${side}:${lcName(shop.npc)}`;
      let g = groups.get(key);
      if (!g) {
        const anchor = side === mySide ? here : (side === "east" ? eastAnchor : TRADING_HUB_TILE);
        g = { npc: shop.npc, side, sameSide: side === mySide ? 0 : 1, tile: shop.tile, dist: planarDist(anchor, shop.tile), entries: [] };
        groups.set(key, g);
      }
      entry.vendorNpc = shop.npc;
      entry.vendorSide = side;
      g.entries.push(entry);
    }
    const orderedGroups = [...groups.values()].sort((a, b) => a.sameSide - b.sameSide || a.dist - b.dist || a.npc.localeCompare(b.npc));
    const flattened = [];
    for (const g of orderedGroups) {
      g.entries.sort((a, b) => (a.estCost ?? 0) - (b.estCost ?? 0));
      flattened.push(...g.entries);
    }
    return flattened;
  },

  async runQuartermasterJob() {
    qmTraceChange(this, this.qmSession, this.qmSession?.phase, "phase", () => ({remainingMs:qmRoundTime(this.qmSession).remaining}));
    const qm = this.qmSession;
    const now = Date.now();
    if (!qm || !this.isActiveQuartermasterLeader(now)) {
      await this.finishQuartermasterSession(this.isDesignatedQuartermaster() ? "yielded_to_elected_qm" : "disabled");
      return;
    }
    if (Skills.hpFraction() < 0.65) {
      const bite = this.heldFood();
      if (bite) {
        this.status = `QM: eating ${bite.name}`;
        await bite.interact("Eat");
        await Execution.delayTicks(2);
      }
    }
    const qmAllowTransitCombat = qm.phase === "sync_banks" || qm.phase === "audit_hub";
    if (qmRoundTime(qm, now).remaining < 0 || Skills.hpFraction() < 0.30 || (Game.inCombat() && !qmAllowTransitCombat)) {
      qmTrace(this, "guard", () => ({ageMs:now-qm.startedAt,lowHp:Skills.hpFraction()<0.30,combat:Game.inCombat()}));
      await this.finishQuartermasterSession(Game.inCombat() ? "combat_interrupt" : "session_cap");
      return;
    }

    // ---- Phase 0 (One-Time Startup): Force ALL peers to bank & cache while QM audits at Seers' --
    if (qm.phase === "sync_banks") {
      const sync = qm.syncState;
      if (sync) {
        let enrolledNew = false;
        // Enroll any newly discovered same-world peer that came online during the sync window!
        for (const p of this.meshSameWorldPeers(now)) {
          if (!this.isPeerEligibleForQm(p))
            continue;
          if (!sync.donePeers.has(p.peerId) && !sync.pendingPeers.has(p.peerId)) {
            sync.pendingPeers.add(p.peerId);
            sync.totalPeers++;
            enrolledNew = true;
          }
        }
        // Single broadcast + atomic directive refresh using doneIds (any non-done same-world peer obeys immediately!)
        if (sync.pendingPeers.size > 0 && (enrolledNew || now - (sync.lastBroadcastAt ?? 0) >= QM_BANK_SYNC_REBROADCAST_MS)) {
          sync.lastBroadcastAt = now;
          const doneIds = [...sync.donePeers];
          this.writeQmDirective({ type: "QM_SYNC_BANKS", syncId: sync.syncId, expiresAt: sync.expiresAt, doneIds });
          this.sendMeshPacket("QM_SYNC_BANKS", { syncId: sync.syncId, expiresAt: sync.expiresAt, doneIds });
        }
      }

      // Walk/sail to Seers' bank & audit own bank concurrently while peers check their nearest banks!
      if (!this.isAtQmBase()) {
        const navState = await this.stepToQmBase();
        if (navState === "failed") {
          qm.navFails = (qm.navFails ?? 0) + 1;
          if (qm.navFails >= 8)
            await this.finishQuartermasterSession("cannot_reach_seers");
        } else {
          qm.navFails = 0;
        }
        return;
      }

      if (!qm.selfAudited) {
        if (qm.selfSorting) {
          if (this.delegate?.canonicalName === "BankSorter") {
            this.status = "QM: running BankSorter at Seers' bank before fleet sync";
            await this.runBuiltinTick();
            if (this.delegate?.canonicalName === "BankSorter")
              return;
          }
          qm.selfSorting = false;
          qm.selfBankSortDone = true;
          if (!Bank.isOpen())
            return;
        }
        this.status = "QM: scanning Seers' bank while peers sync theirs";
        if (!await this.openBankReady()) {
          await Execution.delayTicks(3);
          return;
        }
        if (!qm.selfDeposited) {
          await safeDepositAllExcept([]);
          qm.selfDeposited = true;
        }
        if (!qm.selfBankSortDone) {
          qm.selfBankSortDone = true;
          if (this.canRunBankSorterForQmSync()) {
            this.status = "QM: starting BankSorter at Seers' bank before fleet sync";
            const started = await this.startBankSorter({
              forQmSync: true,
              embeddedMode: "mesh_quartermaster",
              keepBankOpenOnFinish: true,
              reason: "pre-QM fleet bank sync (leader)"
            });
            if (started && this.delegate?.canonicalName === "BankSorter") {
              qm.selfSorting = true;
              return;
            }
            if (!Bank.isOpen())
              return;
          }
        }
        this.captureOpenBankSnapshot();
        this.hasAuditedBankOnce = true;
        this.forceBankAudit = false;
        await Bank.close();
        this.syncLiveStockFromCache();
        qm.selfAudited = true;
        this.trimFleetStock();
        this.syncLiveStockFromCache();
        qmTrace(this, "audit_snapshot", () => ({bankIds:this.cachedBankOnly.size}));
      }

      if (!sync) {
        this.mesh.qmInitialSyncDone = true;
        qm.phase = "audit_hub";
        return;
      }

      // Give missing sync peers a 60s MultiBox grace window; auto-extend sync deadline while any peer is actively syncing!
      sync.missingSince ??= new Map();
      let anyActivelySyncing = false;
      for (const pid of [...sync.pendingPeers]) {
        const p = this.mesh.peers.get(pid);
        if (!p) {
          const since = sync.missingSince.get(pid) ?? now;
          sync.missingSince.set(pid, since);
          if (now - since > 60000) {
            sync.pendingPeers.delete(pid);
            sync.donePeers.add(pid);
            sync.missingSince.delete(pid);
          }
        } else {
          sync.missingSince.delete(pid);
          if (p.mode === "mesh_bank_sync")
            anyActivelySyncing = true;
        }
      }
      const maxSyncDeadline = sync.startedAt + 420000;
      if (anyActivelySyncing && sync.expiresAt - now < 45000 && sync.expiresAt < maxSyncDeadline) {
        sync.expiresAt = Math.min(maxSyncDeadline, now + 60000);
      }

      const secsLeft = Math.max(0, Math.ceil((sync.expiresAt - now) / 1000));
      if (sync.pendingPeers.size === 0 || now >= sync.expiresAt) {
        this.mesh.qmInitialSyncDone = true;
        this.clearQmDirective();
        const timedOut = sync.pendingPeers.size;
        this.log(`mesh qm: one-time fleet bank sync finished (${sync.donePeers.size}/${sync.totalPeers} peer(s) ready${timedOut > 0 ? `, ${timedOut} timed out after grace window` : ""}) — aggregating total fleet needs`);
        qm.syncState = null;
        qm.phase = "audit_hub";
        return;
      }

      this.status = `QM: syncing peer banks (${sync.donePeers.size}/${sync.totalPeers} done, ${secsLeft}s grace)`;
      await Execution.delayTicks(2);
      return;
    }

    // ---- Phase 1: Audit Seers' bank & aggregate total fleet needs across ALL synced peer caches -
    if (qm.phase === "audit_hub") {
      if (!this.isAtQmBase()) {
        const navState = await this.stepToQmBase();
        if (navState === "failed") {
          qm.navFails = (qm.navFails ?? 0) + 1;
          if (qm.navFails >= 8)
            await this.finishQuartermasterSession("cannot_reach_seers");
        } else {
          qm.navFails = 0;
        }
        return;
      }

      if (!qm.selfAudited) {
        this.status = "QM: scanning Seers' bank for fleet spares & GP";
        if (!await this.openBankReady()) {
          await Execution.delayTicks(4);
          return;
        }
        await safeDepositAllExcept([]);
        await this.closeBankAndSync();
        qm.selfAudited = true;
        this.trimFleetStock();
        this.syncLiveStockFromCache();
        qmTrace(this, "audit_snapshot", () => ({bankIds:this.cachedBankOnly.size}));
      }

      const demand = this.collectFleetGearDemand(now, false);
      qmTrace(this, "demand", () => ({distinct:demand.totals.length,units:demand.totals.reduce((n,r)=>n+r.totalQty,0),
        peers:demand.peers.map(p=>[p.peerId,p.source,p.items.length,now-(this.mesh.peers.get(p.peerId)?.at??now)])}));
      // Somebody stands and waits for things we have: bring those first, the shopping can wait
      if (demand.peers.some((p) => p.resupply && p.items.some((it) => this.qmTotalSpareWithAnyOf(it.id, false) > 0))) {
        this.refreshQmPlan(demand.peers);
        qm.phase = "distribute";
        return;
      }
      // The same for bots that are free now: hand out what is there, then count again and go shopping.
      if (!qm.stockFirst && demand.peers.some((p) => !this.mesh.peers.get(p.peerId)?.qmBusy && p.items.some((it) => this.qmTotalSpareWithAnyOf(it.id, false) > 0))) {
        qm.stockFirst = "audit_hub";
        this.refreshQmPlan(demand.peers);
        qm.phase = "distribute";
        this.log("mesh qm: handing out what is in the bank before the shopping");
        return;
      }
      if (qm.stockUp)
        demand.totals = this.qmStockUpList(Math.max(0, this.coins - this.settings.num("meshQuartermasterReserveGp", 25000)), now);
      if (demand.totals.length === 0) {
        await this.finishQuartermasterSession("no_peers_waiting");
        return;
      }

      this.refreshQmPlan(demand.peers);
      const totalUnitsNeeded = demand.totals.reduce((s, r) => s + r.totalQty, 0);
      this.log(`mesh qm: fleet bank aggregation across ${demand.peers.length} peer(s) = ${n(totalUnitsNeeded)} total item(s): ${demand.totals.map((x) => `${x.totalQty}x ${itemName(x.id)}`).join(", ")}`);

      const reserve = Math.max(this.settings.num("coinReserve", 2000), this.settings.num("meshQuartermasterReserveGp", 25000));
      let budget = Math.max(0, this.coins - reserve);
      const allowHubBuy = this.canQuartermasterUseHub();
      const allowShopBuy = true;
      const hubQueue = [];
      const shopQueue = [];

      // First what other bots can spare, then what can be made, and only then the shops
      const short = demand.totals.map((t) => [t.id, t.totalQty - this.qmTotalSpareWithAnyOf(t.id, false)]).filter(([id, qty]) => qty > 0 && id !== COINS_ID);
      if (!qm.collectPlanned) {
        qm.collectPlanned = true;
        const cost = short.reduce((sum, [id, qty]) => {
          let left = qty; // no more than what is on the shelves now
          for (const [, shop, there] of this.qmBuyOptions(id)) {
            const part = Math.min(left, there);
            sum += part * (shop.qmOnly ? shop.approxCost : demand.totals.find((t) => t.id === id)?.estCost ?? 0);
            left -= part;
          }
          return sum;
        }, 0);
        qm.collectQueue = this.planQmCollects(short, qm.stockUp ? 0 : Math.max(0, Math.ceil(cost * 1.2) - budget), now);
        if (qm.collectQueue.length > 0) {
          qmTrace(this, "inbound_plan", () => ({peers:qm.collectQueue.map(c=>[c.peerId,c.items.map(([id,qty])=>[id,qty])])}));
          qm.phase = "distribute";
          this.log(`mesh qm: ${qm.collectQueue.map((c) => `${c.name} hands in ${c.items.map(([, qty, nm]) => `${n(qty)} x ${nm}`).join(", ")}`).join("; ")}`);
          return;
        }
      }
      if (!qm.craftPlanned) {
        qm.craftPlanned = true;
        qm.craftQueue = short.map(([id, qty]) => ({ id, qty: this.qmCraftable(id, qty) })).filter((c) => c.qty > 0);
        if (qm.craftQueue.length > 0) {
          qm.phase = "craft";
          return;
        }
      }

      for (const req of demand.totals) {
        if (req.id === COINS_ID)
          continue;
        const spare = this.qmTotalSpareWithAnyOf(req.id, false);
        const shortfall = Math.max(0, req.totalQty - spare);
        qmTrace(this, "stock", () => ({id:req.id,need:req.totalQty,bank:this.cachedBankOnly.get(req.id)??0,
          held:invCountById(req.id),reserved:this.qmOwnReserve(req.id),alternates:QM_QUEST_ANYOF[req.id],
          spare,shortfall,bought:qm.boughtCounts?.get(req.id)??0,inbound:qm.collectQueue?.flatMap(x=>x.items.filter(([id])=>id===req.id).map(([,qty])=>qty))}));
        if (shortfall <= 0)
          continue;
        if ((this.mesh.qmBuyCooldown.get(req.id) ?? 0) > now)
          continue;
        const slow = allowHubBuy ? [] : this.qmBuyOptions(req.id).filter(([, s]) => s.qmOnly);
        let left = shortfall;
        for (const [id, s, there] of slow) {
          const qty = Math.min(left, there, Math.floor(budget / s.approxCost));
          if (qty <= 0)
            continue;
          budget -= qty * s.approxCost;
          left -= qty;
          shopQueue.push({ id, forId: req.id, qty, cat: req.cat, estCost: s.approxCost });
        }
        if (slow.length > 0)
          continue;
        const shop = allowShopBuy ? this.resolveQmShopSource(req.id) : null;
        if (!allowHubBuy && !shop)
          continue;
        const unitEst = req.cat === "quest" && shop
          ? Math.max(2, shop.approxCost || this.referencePrice(req.id) || req.estCost)
          : Math.max(10, this.referencePrice(req.id) ?? req.estCost);
        const affordQty = Math.min(shortfall, Math.floor(budget / unitEst));
        if (affordQty <= 0)
          continue;
        budget -= affordQty * unitEst;
        const entry = { id: req.id, qty: affordQty, cat: req.cat, estCost: unitEst };
        // Route ready-quest NPC-shop items directly to bulk shopQueue (faster & cheaper); hubQueue handles non-shop & combat items when hub trading is ON!
        if (req.cat === "quest" && shop) {
          shopQueue.push(entry);
        } else if (allowHubBuy && (!shop || req.cat === "combat" || unitEst >= 150)) {
          hubQueue.push(entry);
        } else if (shop) {
          shopQueue.push(entry);
        } else if (allowHubBuy) {
          hubQueue.push(entry);
        }
      }

      qm.hubQueue = hubQueue;
      qm.shopQueue = this.sortQmShopQueueByVendor(shopQueue);
      if (hubQueue.length > 0 && allowHubBuy) {
        this.seedConfiguredVendors();
        qm.phase = "buy_hub";
        qm.buyHubStartedAt = now;
        qm.hubWaitSince = now;
        this.log(`mesh qm: buying ${hubQueue.length} fleet item type(s) at Seers' hub: ${hubQueue.map((x) => `${x.qty}x ${itemName(x.id)}`).join(", ")}`);
      } else if (qm.shopQueue.length > 0 && allowShopBuy) {
        qm.phase = "buy_shop";
        qm.shopMs = 0;
        qm.shopTickAt = 0;
        const vendorNames = [...new Set(qm.shopQueue.map((x) => x.vendorNpc).filter(Boolean))];
        this.log(`mesh qm: bulk shopping ${qm.shopQueue.length} tool type(s) across ${vendorNames.length} vendor(s) [${vendorNames.join(" -> ")}]: ${qm.shopQueue.map((x) => `${x.qty}x ${itemName(x.id)}`).join(", ")}`);
      } else {
        qm.phase = "distribute";
        this.log(`mesh qm: using spare bank stock${allowHubBuy ? "" : " (buy_hub disabled: enableHubTrading OFF)"} — moving directly to West-first Seers' distribution`);
      }
      return;
    }

    // ---- Phase 2: Buy tools & combat equipment at Seers' Village bank (strictly requires enableHubTrading ON) -
    if (qm.phase === "buy_hub") {
      if (!this.canQuartermasterUseHub()) {
        qm.hubQueue = [];
        qm.shopQueue = this.sortQmShopQueueByVendor(qm.shopQueue);
        qm.phase = qm.shopQueue.length > 0 ? "buy_shop" : "distribute";
        this.log("mesh qm: skipping buy_hub because Seers' hub trading (enableHubTrading) is OFF");
        return;
      }
      if (!this.isAtTradingHub()) {
        await this.stepTravelToSeersHub(true);
        return;
      }
      if (qm.hubQueue.length === 0 || now - qm.buyHubStartedAt > QM_BUY_HUB_MAX_MS) {
        qm.shopQueue = this.sortQmShopQueueByVendor(qm.shopQueue);
        qm.phase = qm.shopQueue.length > 0 ? "buy_shop" : "distribute";
        return;
      }

      this.scanHubChat();
      const next = qm.hubQueue[0];
      const reserve = Math.max(this.settings.num("coinReserve", 2000), this.settings.num("meshQuartermasterReserveGp", 25000));
      const spendable = Math.max(0, this.coins - reserve);
      if (spendable < 50) {
        this.log("mesh qm: GP reserve reached — moving to distribution");
        qm.phase = "distribute";
        return;
      }

      // 1. Check direct player seller at Seers' bank for this item
      for (const offer of this.sellerOffers.values()) {
        if (offer.id !== next.id || offer.spread || !offer.each || !(offer.unitPrice > 0))
          continue;
        if (now - offer.seenAt > 180000 || this.isVendorBlockedForItem(offer.seller, next.id))
          continue;
        if (offer.unitPrice > this.unitCapFor(next.id) || offer.unitPrice > spendable)
          continue;
        if (!findNearbyPlayer(offer.seller, 25))
          continue;
        const maxQty = Math.min(next.qty, offer.advertisedQty, Math.floor(Math.min(spendable, this.dealCap()) / offer.unitPrice));
        if (maxQty > 0) {
          this.activeDeal = {
            side: "buy", isVendor: false, partner: offer.seller, id: next.id, maxQty,
            advertisedUnitPrice: offer.unitPrice, quotedTotal: null, quotedQty: null,
            itemsFirstSeenAt: 0, lastObservedQty: 0, fallbackQuotes: [],
            agreedQty: 0, agreedCost: 0, aborted: false
          };
          this.tradeStartedAt = now;
          this.tradeLastRequestAt = 0;
          this.mode = "trade";
          return;
        }
      }

      // 2. Ask Seers' hub merchant bots ("buying X rune scimitar")
      const vendors = this.nearbyVendors().filter((v) => v.canBuyOrders && !this.isVendorBlockedForItem(v.name, next.id));
      if (vendors.length === 0) {
        if (now - (qm.hubWaitSince || now) < 8000) {
          this.status = `QM: scanning Seers' vendors for ${itemName(next.id)}`;
          await Execution.delayTicks(2);
          return;
        }
        this.afterQuartermasterHubStep(next.id, 0, "no_seers_vendors_available");
        return;
      }

      this.status = `QM: ordering ${next.qty} x ${itemName(next.id)} at Seers'`;
      await this.startHubOrder({ id: next.id, qty: next.qty });
      return;
    }

    // ---- Phase 3: Vendor-Batched Bulk NPC Shopping (buys all fleet totals per vendor w/ multi-inventory loops) ----
    if (qm.phase === "craft") {
      if (!await this.runQmCraft(qm, now))
        qm.phase = "audit_hub";
      return;
    }

    if (qm.phase === "buy_shop") {
      qm.shopQueue = qm.shopQueue.filter((e) => e && e.qty > 0);
      // A random event took him away. That place is on neither side of the mountain, so no plans from there.
      if (isAltarPlaneTile(localTile())) {
        this.status = "QM: waiting for a random event to end";
        qm.shopTickAt = 0;
        await Execution.delayTicks(3);
        return;
      }
      if (!Shop.isOpen())
        this.trimQmShopQueue(qm, now);
      // Only time spent on this counts: the boats and the way to a waiting bot stop the clock.
      qm.shopMs = (qm.shopMs ?? 0) + (qm.shopTickAt ? now - qm.shopTickAt : 0);
      qm.shopTickAt = now;
      if (!Shop.isOpen() && qm.shopQueue.length > 0 && qm.shopMs > QM_SHOP_MAX_MS) {
        this.log(`mesh qm: ${Math.round(QM_SHOP_MAX_MS / 60000)} minutes of shopping - bringing what I have, ${qm.shopQueue.length} item type(s) are for the next round`);
        qm.shopQueue = [];
      }
      // A bot has finished its quest and waits for things that lie in the bank: it goes before the next shop.
      if (!Shop.isOpen() && qm.shopQueue.length > 0 && (this.qmWaitingPeer(qm, now) || this.qmStepReady?.(qm, now))) {
        qm.stockFirst = "buy_shop";
        qm.shopTickAt = 0;
        qm.freeAsk = null;
        qm.phase = "distribute";
        return;
      }
      if (qm.shopQueue.length === 0) {
        if (Shop.isOpen())
          await Shop.close();
        if (!this.isAtQmBase()) {
          this.status = "QM: banking the purchases for the bots";
          await this.stepToQmBase();
          return;
        }
        if (await this.openBankReady()) {
          await safeDepositAllExcept([]);
          await this.closeBankAndSync();
        }
        qm.phase = "distribute";
        qm.capFrom = now;
        return;
      }

      const head = qm.shopQueue[0];
      const headShop = this.resolveQmShopSource(head.id, head.vendorSide || null);
      if (!headShop) {
        qm.shopQueue.shift();
        qm.shopQueue = this.sortQmShopQueueByVendor(qm.shopQueue);
        return;
      }

      // Batch ALL queued items sold by this same NPC vendor into a single visit!
      const vendorKey = lcName(headShop.npc);
      const vendorSide = headShop.tile.x < WHITE_WOLF_DIVIDER_X ? "west" : "east";
      const vendorBatch = [];
      for (const entry of qm.shopQueue) {
        const s = this.resolveQmShopSource(entry.id, vendorSide);
        if (s && lcName(s.npc) === vendorKey)
          vendorBatch.push({ entry, shop: s });
      }
      if (vendorBatch.length === 0) {
        qm.shopQueue.shift();
        qm.shopQueue = this.sortQmShopQueueByVendor(qm.shopQueue);
        return;
      }

      // Safe cross-mountain bridge: if the next vendor batch is on the opposite side of White Wolf Mountain,
      // bank any held haul, withdraw GP + 90gp boat fare buffer, and cross via jewelry or Karamja boat bridge!
      const curTile = localTile();
      const mySide = curTile ? (isKaramjaTile(curTile) ? "karamja" : (curTile.x < WHITE_WOLF_DIVIDER_X ? "west" : "east")) : "west";
      if (mySide !== vendorSide) {
        if (Shop.isOpen())
          await Shop.close();
        const reserve = Math.max(this.settings.num("coinReserve", 2000), this.settings.num("meshQuartermasterReserveGp", 25000));
        const sideTotalGp = Math.max(
          250,
          qm.shopQueue
            .filter((e) => (e.vendorSide || vendorSide) === vendorSide)
            .reduce((sum, e) => sum + e.qty * Math.max(10, e.estCost || 50), 0) + 600
        );
        if (mySide !== "karamja") {
          const wantCrossGp = Math.min(sideTotalGp + 90, Math.max(90, this.coins - reserve));
          if (hasNonCoinItemsInPack() || invCoins() < Math.min(wantCrossGp, 200)) {
            this.status = `QM: banking haul & prepping ${n(wantCrossGp)}gp before crossing to ${vendorSide} shops`;
            const prep = await this.prepCoinsOnlyAtNearestBank(wantCrossGp);
            if (prep !== "ready")
              return;
          }
        }
        qm.shopTickAt = 0;
        this.status = `QM: crossing safely to ${vendorSide} side for ${headShop.npc} (${vendorBatch.length} item type(s))`;
        const crossState = await this.crossMountainViaBoatBridge(vendorSide);
        if (crossState === "failed") {
          qm.crossFails = (qm.crossFails ?? 0) + 1;
          if (qm.crossFails >= 6) {
            this.log(`mesh qm: could not cross to ${vendorSide} side for ${headShop.npc} — skipping ${vendorSide} shop batch`);
            qm.shopQueue = qm.shopQueue.filter((e) => (e.vendorSide || vendorSide) !== vendorSide);
            qm.crossFails = 0;
          }
        } else {
          qm.crossFails = 0;
        }
        return;
      }

      const reserve = Math.max(this.settings.num("coinReserve", 2000), this.settings.num("meshQuartermasterReserveGp", 25000));
      const totalVendorGp = Math.max(
        250,
        Math.ceil(vendorBatch.reduce((sum, b) => {
          const baseUnit = Math.max(10, b.shop.approxCost || 50);
          const inflation = b.entry.qty > 3 ? 1.5 : 1.15;
          return sum + b.entry.qty * baseUnit * inflation;
        }, 0)) + 500
      );
      const minItemGp = Math.min(...vendorBatch.map((b) => Math.max(1, b.shop.approxCost || 10)));
      const totalNonStack = vendorBatch.reduce((sum, b) => sum + (b.shop.stackable ? 0 : b.entry.qty), 0);
      const nearVendor = isWithinTile(headShop.tile, 10);
      const needPackClear = (totalNonStack > 0 && invFree() < 1)
        || (!nearVendor && (hasNonCoinItemsInPack() || (totalNonStack > 0 && invFree() < Math.min(totalNonStack, 22))));
      const needCoinTopUp = (!nearVendor && invCoins() < Math.min(totalVendorGp, Math.max(0, this.coins - reserve)))
        || invCoins() < minItemGp;

      if (needPackClear || needCoinTopUp) {
        if (Shop.isOpen())
          await Shop.close();
        const targetGp = Math.min(totalVendorGp, Math.max(0, this.coins - reserve));
        this.status = `QM: banking bulk haul & prepping ${n(targetGp)}gp for ${headShop.npc}`;
        const res = await this.prepCoinsOnlyAtNearestBank(targetGp);
        if (res !== "ready")
          return;
        if (invCoins() < minItemGp) {
          this.log(`mesh qm: insufficient GP for ${headShop.npc} batch (${n(invCoins())}gp held, need >= ${n(minItemGp)}gp) — pruning unaffordable items`);
          const dropIds = new Set(vendorBatch.filter((b) => (b.shop.approxCost || 10) > invCoins()).map((b) => b.entry.id));
          qm.shopQueue = qm.shopQueue.filter((e) => !dropIds.has(e.id));
          qm.shopQueue = this.sortQmShopQueueByVendor(qm.shopQueue);
        }
        return;
      }

      if (headShop.stairs && !needPackClear && !needCoinTopUp) {
        this.status = `QM: going up to ${headShop.npc}`;
        const climb = await this.climbToShop(headShop);
        if (climb === "failed" && (qm.climbFails = (qm.climbFails ?? 0) + 1) >= 5) {
          this.log(`mesh qm: can't get up to ${headShop.npc} - leaving that for later`);
          qm.climbFails = 0;
          for (const b of vendorBatch)
            this.noteQmShelf(b.shop, b.entry.id, 0);
        }
        if (climb !== "there")
          return;
        qm.climbFails = 0;
      }

      if (!isWithinTile(headShop.tile, 6)) {
        const batchDesc = vendorBatch.map((b) => `${b.entry.qty}x ${b.shop.shopItem}`).join(", ");
        this.status = `QM: walking to ${headShop.npc} for bulk batch (${batchDesc})`;
        if (await this.safeWalkNear(headShop.tile, 2, headShop.npc)) {
          qm.shopWalkFails = 0;
        } else if ((qm.shopWalkFails = (qm.shopWalkFails ?? 0) + 1) >= 3) {
          qm.shopWalkFails = 0;
          this.log(`mesh qm: can't get to ${headShop.npc} - leaving that shop out`);
          const dropIds = new Set(vendorBatch.map((b) => b.entry.id));
          qm.shopQueue = qm.shopQueue.filter((e) => !dropIds.has(e.id));
          qm.shopQueue = this.sortQmShopQueueByVendor(qm.shopQueue);
        }
        return;
      }

      if (headShop.buyViaDialog) {
        if (Shop.isOpen())
          await Shop.close();
        for (const { entry, shop } of vendorBatch) {
          if (!shop.stackable && invFree() < 1)
            break;
          const unitPrice = Math.max(1, shop.approxCost || 15);
          const affordable = Math.floor(invCoins() / unitPrice);
          if (affordable <= 0)
            break;
          const buyAmt = shop.stackable
            ? Math.min(entry.qty, affordable, 28)
            : Math.min(entry.qty, affordable, invFree());
          if (buyAmt <= 0)
            continue;
          this.status = `QM: buying ${buyAmt}x ${shop.shopItem} via dialogue @ ${shop.npc} (${entry.qty} needed)`;
          const res = await this.buyFromDialogVendor(shop, entry.id, buyAmt);
          const bought = res.bought ?? 0;
          qmTrace(this, "purchase", () => ({id:entry.id,vendor:shop.npc,requested:buyAmt,bought,remainingMs:qmRoundTime(qm).remaining}));
          if (bought > 0) {
            qm.itemsBought += bought;
            qm.boughtCounts.set(entry.id, (qm.boughtCounts.get(entry.id) ?? 0) + bought);
            entry.qty = Math.max(0, entry.qty - bought);
            entry.buyFails = 0;
            this.log(`mesh qm: bought ${bought} x ${shop.shopItem} via dialogue from ${shop.npc} (${entry.qty} left)`);
          } else {
            entry.buyFails = (entry.buyFails ?? 0) + 1;
            if (entry.buyFails >= 3)
              entry.qty = 0;
          }
        }
      } else {
        if (!Shop.isOpen() && !await this.openShopVendor(headShop)) {
          head.openFails = (head.openFails ?? 0) + 1;
          if (head.openFails >= 4) {
            const dropIds = new Set(vendorBatch.map((b) => b.entry.id));
            qm.shopQueue = qm.shopQueue.filter((e) => !dropIds.has(e.id));
            qm.shopQueue = this.sortQmShopQueueByVendor(qm.shopQueue);
          }
          await Execution.delayTicks(3);
          return;
        }

        let stock = await waitForShopStock(2500);
        for (const { entry, shop } of vendorBatch) {
          if (!Shop.isOpen())
            break;
          if (!shop.stackable && invFree() < 1)
            break;
          const stockEntry = findShopStockEntry(stock, shop.shopItem, shop);
          if (!stockEntry || stockEntry.count <= 0) {
            if (shop.stock)
              this.log(`mesh qm: ${shop.npc} has no ${shop.shopItem} now - again later`);
            this.noteQmShelf(shop, entry.id, 0);
            entry.qty = 0;
            continue;
          }

          const livePrice = Number(stockEntry.price ?? stockEntry.cost ?? stockEntry.value ?? shop.approxCost);
          const unitPrice = Number.isFinite(livePrice) && livePrice > 0 ? livePrice : (shop.approxCost || 10);
          const affordable = Math.floor(invCoins() / Math.max(1, unitPrice));
          if (affordable <= 0)
            break;
          const chunkCap = entry.maxBuyChunk > 0 ? entry.maxBuyChunk : (shop.stackable ? 250 : 28);
          const buyAmt = shop.stackable
            ? Math.min(stockEntry.count, entry.qty, affordable, chunkCap)
            : Math.min(stockEntry.count, entry.qty, affordable, invFree(), chunkCap);
          if (buyAmt <= 0)
            continue;

          const buyItemName = stockEntry.name || shop.shopItem;
          const qmMatchIds = [entry.id, ...(shop.shopItemIds ?? [])];
          this.status = `QM: bulk buying ${buyAmt}x ${buyItemName} @ ${shop.npc} (${entry.qty} needed)`;
          const bought = await safeShopBuy(buyItemName, buyAmt, qmMatchIds);
          qmTrace(this, "purchase", () => ({id:entry.id,vendor:shop.npc,requested:buyAmt,bought,remainingMs:qmRoundTime(qm).remaining}));
          if (bought > 0) {
            qm.itemsBought += bought;
            qm.boughtCounts.set(entry.id, (qm.boughtCounts.get(entry.id) ?? 0) + bought);
            entry.qty = Math.max(0, entry.qty - bought);
            entry.buyFails = 0;
            this.log(`mesh qm: bulk bought ${bought} x ${shop.shopItem} from ${shop.npc} (${entry.qty} left)`);
            this.noteQmShelf(shop, entry.id, stockEntry.count - bought);
            if (entry.qty > 0 && bought >= stockEntry.count)
              entry.qty = 0;
            try { stock = Shop.stock() ?? stock; } catch (err) { this.recordError("meshQuartermaster:runQuartermasterJob", err); }
          } else {
            // Handle r289 shop price escalation as stock depletes: halve chunk size before marking failed!
            if (buyAmt > 1) {
              entry.maxBuyChunk = Math.max(1, Math.floor(buyAmt / 2));
            }
            entry.buyFails = (entry.buyFails ?? 0) + 1;
            if (entry.buyFails >= 4)
              entry.qty = 0;
          }
        }
      }

      qm.shopQueue = qm.shopQueue.filter((e) => e && e.qty > 0);
      const stillAtSameVendor = qm.shopQueue.some((e) => {
        const s = this.resolveQmShopSource(e.id, vendorSide);
        return s && lcName(s.npc) === vendorKey;
      });
      if (!stillAtSameVendor || invFree() < 1) {
        await Shop.close();
        if (!stillAtSameVendor && qm.shopQueue.length > 0)
          qm.shopQueue = this.sortQmShopQueueByVendor(qm.shopQueue);
      }
      return;
    }

    // ---- Phase 4: Ping EACH bot ONE AT A TIME to Seers' Village bank ----------------------------
    if (qm.phase === "distribute") {
      const oneByOne = this.isQmTradeOneByOne();

      // Items left in the pack by a canceled trade are missing from the bank count and would never be offered again
      // On the way to the other side the pack holds food for the trip: taking that for a leftover sent him back from the dock for good.
      if (!qm.pingPending && !qm.crossTo && hasNonCoinItemsInPack() && qm.packClearTries < 4) {
        if (!this.isAtQmBase()) {
          if (await this.stepToQmBase() === "failed")
            qm.packClearTries++;
          return;
        }
        qm.packClearTries++;
        this.status = "QM: putting leftover items back in the bank";
        if (await this.openBankReady()) {
          await safeDepositAllExcept([]);
          await this.closeBankAndSync();
        }
        return;
      }
      qm.packClearTries = 0;

      // If a ping is already out to 1 bot, strictly WAIT & re-ping periodically until it replies or times out!
      if (qm.pingPending) {
        if (this.isPingWorthWaiting(qm.pingPending, now))
          qm.pingPending.expiresAt = now + 2 * QM_PING_RETRY_MS;
        if (now >= qm.pingPending.expiresAt) {
          this.log(`mesh qm: ${qm.pingPending.peerName} did not answer ping — moving to next bot`);
          this.clearQmDirective();
          qm.servicedPeers.add(qm.pingPending.peerId);
          this.noteQmPeerResult(qm.pingPending.peerName, "failed", now);
          if (qm.activeOneByOnePeerId === qm.pingPending.peerId)
            qm.activeOneByOnePeerId = null;
          qm.pingPending = null;
          return;
        }
        if (now - (qm.pingPending.lastSentAt ?? qm.pingPending.sentAt) >= QM_PING_RETRY_MS) {
          qm.pingPending.lastSentAt = now;
          const pingPayload = {
            to: qm.pingPending.peerId,
            txId: qm.pingPending.txId,
            rev: qm.pingPending.rev,
            items: qm.pingPending.items,
            bankName: qm.pingPending.meet.name,
            bankTile: qm.pingPending.meet.tile,
            inPlace: qm.pingPending.meet.inPlace,
            collect: !!qm.pingPending.collect,
            expiresAt: qm.pingPending.expiresAt,
            oneByOne: !!qm.pingPending.oneByOne,
            oneByOneMore: qm.pingPending.oneByOneMore ?? 0
          };
          this.writeQmDirective({ type: "QM_PING", ...pingPayload });
          this.sendMeshPacket("QM_PING", pingPayload);
        }
        this.status = `QM${qm.pingPending.oneByOne ? " [1x1]" : ""}: pinging ${qm.pingPending.peerName} to ${qm.pingPending.meet.name} (${Math.ceil((qm.pingPending.expiresAt - now) / 1000)}s)`;
        await Execution.delayTicks(2);
        return;
      }

      if (qm.collectQueue.length > 0) {
        this.pingQmCollect(qm, qm.collectQueue.shift(), now);
        qm.collecting = true;
        await Execution.delayTicks(1);
        return;
      }
      if (qm.collecting) {
        qm.collecting = false;
        qm.phase = "audit_hub"; // count again, then make and buy the rest
        return;
      }

      // In 1x1 mode, give the peer already standing at Seers' bank a brief moment to bank the previous item & publish its fresh bank cache!
      if (oneByOne && qm.activeOneByOnePeerId && now < (qm.oneByOneNextPingAt ?? 0)) {
        const peerCache = this.readPeerBankCache(qm.activeOneByOnePeerId, now);
        const peerState = this.mesh.peers.get(qm.activeOneByOnePeerId);
        const cacheRefreshed = !!(peerCache && peerCache.at > (qm.oneByOneLastDoneAt ?? 0) && peerState?.mode !== "mesh_transfer");
        if (!cacheRefreshed) {
          const secsLeft = Math.max(1, Math.ceil((qm.oneByOneNextPingAt - now) / 1000));
          this.status = `QM [1x1]: waiting for ${peerState?.name || "peer"} to bank previous item (${secsLeft}s)`;
          await Execution.delayTicks(1);
          return;
        }
      }

      // Pick ONE next peer ordered strictly West-first, shortest distance to Seers' bank, then most deliverable items!
      // In 1x1 mode, keep the peer already at Seers' bank at the very front until all their items are delivered.
      const demand = this.collectFleetGearDemand(now, true);
      const orderedPeers = [...demand.peers];
      if (oneByOne && qm.activeOneByOnePeerId) {
        const activeIdx = orderedPeers.findIndex((p) => p.peerId === qm.activeOneByOnePeerId);
        if (activeIdx > 0) {
          const [activePeer] = orderedPeers.splice(activeIdx, 1);
          orderedPeers.unshift(activePeer);
        }
      }

      for (const [peerId, at] of qm.busyAt) { // busy then, waiting for us now
        if ((this.mesh.peers.get(peerId)?.waitsForQm ?? 0) > at) {
          qm.busyAt.delete(peerId);
          qm.servicedPeers.delete(peerId);
        }
      }
      // What he hands out is what he promised: one division of the stock for both.
      const share = this.refreshQmPlan(demand.peers) ?? new Map();
      const open = orderedPeers.filter((p) => !qm.servicedPeers.has(p.peerId) && (share.has(p.peerId) || (oneByOne && p.peerId === qm.activeOneByOnePeerId)));
      const across = qm.crossTo ? open.find((p) => p.side === qm.crossTo) : null;
      if (across && qm.sideFails < 6 && !await this.crossToQmSide(qm, this.pickQmMeeting(across)))
        return;
      if (qm.crossTo && (!across || qm.sideFails >= 6)) {
        if (across)
          this.mesh.qmNoCross = { side: qm.crossTo, until: now + QM_NO_CROSS_MS };
        for (const p of open.filter((o) => across && o.side === qm.crossTo)) {
          if (this.pickQmMeeting(p).side !== p.side) {
            this.log(`mesh qm: I can't get to the ${p.side} side - ${p.name} can come to me`);
            continue;
          }
          qm.servicedPeers.add(p.peerId);
          this.noteQmPeerResult(p.name, "failed", now);
        }
        qm.crossTo = null;
        qm.sideFails = 0;
        return;
      }
      if (open.length > 0 && !(oneByOne && qm.activeOneByOnePeerId)) {
        const ask = qm.freeAsk;
        if (!ask || now - ask.at > QM_ASK_FREE_VALID_MS || open.some((p) => !ask.asked.has(p.peerId))) {
          this.status = `QM: asking ${open.length} bot(s) if they are free`;
          this.sendQmAskFree(qm, open, now);
          qmTrace(this, "poll", () => ({ask:qm.freeAsk.askId,count:open.length,peers:open.map(p=>p.peerId),waitMs:QM_ASK_FREE_WAIT_MS}));
          await Execution.delayTicks(1);
          return;
        }
        if (now - ask.at < QM_ASK_FREE_WAIT_MS && open.some((p) => !ask.answers.has(p.peerId))) {
          // A lost packet would cost the bot its turn: ask the quiet ones again
          if (now - (ask.againAt ?? ask.at) > QM_ASK_AGAIN_MS) {
            ask.againAt = now;
            this.sendMeshPacket("QM_ASK_FREE", { askId: ask.askId, peers: open.map((p) => p.peerId).filter((id) => !ask.answers.has(id)), expiresAt: ask.at + QM_ASK_FREE_WAIT_MS });
          }
          await Execution.delayTicks(1);
          return;
        }
      }

      if (this.isStorageReady && !this.isStorageReady(now)) {
        await this.finishQuartermasterSession("storage_refused");
        return;
      }
      let nextCandidate = null;
      let someBusy = false;
      for (const p of open) {
        const busy = oneByOne && qm.activeOneByOnePeerId === p.peerId ? "" : this.qmPeerBusyReason(p.peerId);
        if (qm.freeAsk && !qm.freeAsk.answers.has(p.peerId))
          qmTraceChange(this, p, qm.freeAsk.askId, "missing_reply", () => ({peer:p.peerId,ask:qm.freeAsk.askId,
            ageMs:now-qm.freeAsk.at,result:busy}));
        (qm.moment ??= new Set())[QM_MOMENT.has(busy) ? "add" : "delete"](p.peerId);
        if (busy) {
          if (!qm.momentUntil || !QM_MOMENT.has(busy))
            this.log(`mesh qm: ${p.name} is busy (${busy}) - trying again later`);
          qm.servicedPeers.add(p.peerId);
          qm.busyAt.set(p.peerId, now);
          this.noteQmPeerResult(p.name, "busy", now);
          someBusy = true;
        }
      }
      if (someBusy) { // their part goes to the others: divide again
        await Execution.delayTicks(1);
        return;
      }
      for (const p of open) {
        const allDeliverable = [];
        let usedSlots = 0;
        // An item that is on the list twice has its parts under one key: every row takes its own part from there.
        const dealt = new Map([...share.get(p.peerId) ?? []].map(([id, parts]) => [id, [...parts]]));
        const parts = p.items.flatMap((it) => {
          const own = [];
          for (let need = Math.max(1, it.qty || 1); need > 0 && dealt.get(it.id)?.length; need -= own.at(-1)[1])
            own.push(dealt.get(it.id).shift());
          return own;
        });
        for (const [sendId, part] of parts) {
          let sendQty = part;
          if (!isMeshTransferStackable(sendId) && !noteOf(sendId))
            sendQty = Math.min(sendQty, Math.max(1, 20 - usedSlots));
          const needSlots = qmBundleEntrySlots(sendId, sendQty);
          if (p.resupply && !isMeshTransferStackable(sendId) && usedSlots >= 24)
            continue;
          if (!oneByOne && allDeliverable.length > 0 && (allDeliverable.length >= 18 || usedSlots + needSlots > 20))
            continue;
          const same = allDeliverable.find(([id]) => id === sendId);
          if (same)
            same[1] += sendQty;
          else
            allDeliverable.push([sendId, sendQty, this.idNames.get(sendId) ?? itemName(sendId)]);
          usedSlots += needSlots;
        }
        if (allDeliverable.length === 0) {
          if (oneByOne && qm.activeOneByOnePeerId === p.peerId) {
            qm.servicedPeers.add(p.peerId);
            qm.activeOneByOnePeerId = null;
            this.log(`[QM-1x1] [donor]: finished all queued items for ${p.name} — advancing to next peer`);
          }
          continue;
        }
        const deliverable = oneByOne ? [allDeliverable[0]] : allDeliverable;
        const oneByOneMore = oneByOne ? Math.max(0, allDeliverable.length - 1) : 0;
        nextCandidate = {
          peerId: p.peerId,
          name: p.name,
          rev: p.order?.rev ?? 0,
          side: p.side || "unknown",
          distToHub: p.distToHub ?? 9999,
          deliverable,
          oneByOne,
          oneByOneMore,
          oneByOneTotal: allDeliverable.length,
          meet: this.pickQmMeeting(p)
        };
        if (oneByOne)
          qm.activeOneByOnePeerId = p.peerId;
        break;
      }

      if (!nextCandidate) {
        if (oneByOne && qm.activeOneByOnePeerId) {
          qm.servicedPeers.add(qm.activeOneByOnePeerId);
          qm.activeOneByOnePeerId = null;
        }
        if (qm.stockFirst === "audit_hub" || (qm.stockFirst === "buy_shop" && qm.shopQueue.length > 0)) {
          qm.phase = qm.stockFirst;
          if (qm.phase === "buy_shop") {
            qm.waitCheckAt = now + QM_DETOUR_PAUSE_MS; // one shop at least before the next bot
          }
          qm.stockFirst = "done";
          qm.crossTo = null;
          qm.servicedPeers.clear(); // everybody gets another turn once the shopping is done
          qm.busyAt.clear();
          qm.freeAsk = null;
          qm.capFrom = now;
          return;
        }
        if (this.waitForMoment(qm, now)) {
          await Execution.delayTicks(1);
          return;
        }
        const outcome = this.qmOutcome(qm, now);
        await this.finishQuartermasterSession(outcome.delivered === 0 && outcome.busy > 0 && outcome.unfilled === 0 ? "all_peers_busy" : outcome.busy + outcome.unfilled > 0 ? "some_still_short" : "all_peers_serviced", outcome);
        return;
      }

      if (!await this.crossToQmSide(qm, nextCandidate.meet))
        return;

      const meet = nextCandidate.meet;
      const txId = `qm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const expiresAt = now + QM_PING_TIMEOUT_MS;
      qm.pingPending = {
        txId,
        peerId: nextCandidate.peerId,
        peerName: nextCandidate.name,
        side: nextCandidate.side,
        distToHub: nextCandidate.distToHub,
        items: nextCandidate.deliverable,
        oneByOne: nextCandidate.oneByOne && !meet.inPlace,
        oneByOneMore: nextCandidate.oneByOneMore,
        meet,
        rev: nextCandidate.rev,
        sentAt: now,
        expiresAt
      };

      const pingPayload = {
        to: nextCandidate.peerId,
        txId,
        rev: nextCandidate.rev,
        items: nextCandidate.deliverable,
        bankName: meet.name,
        bankTile: meet.tile,
        inPlace: meet.inPlace,
        expiresAt,
        oneByOne: nextCandidate.oneByOne && !meet.inPlace,
        oneByOneMore: nextCandidate.oneByOneMore
      };
      this.writeQmDirective({ type: "QM_PING", ...pingPayload });
      this.sendMeshPacket("QM_PING", pingPayload);
      const distTag = nextCandidate.distToHub < 9000 ? `, ~${nextCandidate.distToHub}t` : "";
      const itemsText = nextCandidate.deliverable.map((x) => (x[1] > 1 ? `${n(x[1])}x ${x[2]}` : x[2])).join(", ");
      if (nextCandidate.oneByOne) {
        this.log(`[QM-1x1] [donor]: pinged ${nextCandidate.name} [${nextCandidate.side}${distTag}] tx=${txId} for 1/${nextCandidate.oneByOneTotal} item: ${itemsText} (${nextCandidate.oneByOneMore} remaining)`);
      } else {
        this.log(`mesh qm: pinged ${nextCandidate.name} [${nextCandidate.side}${distTag}] to ${meet.name} for ${nextCandidate.deliverable.length} item(s): ${itemsText}`);
      }
      await Execution.delayTicks(2);
      return;
    }

    // ---- Phase 5: Non-Blocking Standby at Seers' Bank while pinged peer is en route -------------
    if (qm.phase === "standby") {
      await this.runQuartermasterStandbyTick(qm, now);
    }
  },

  pingQmCollect(qm, c, now = Date.now()) {
    const meet = this.pickQmMeeting(c);
    qm.collectedFrom.add(c.peerId);
    const ping = {
      txId: `qm-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      peerId: c.peerId, peerName: c.name, side: c.side, items: c.items, collect: true, oneByOne: false, oneByOneMore: 0, meet, sentAt: now, expiresAt: now + QM_PING_TIMEOUT_MS
    };
    qm.pingPending = ping;
    const payload = { to: c.peerId, txId: ping.txId, items: c.items, bankName: meet.name, bankTile: meet.tile, inPlace: false, collect: true, expiresAt: ping.expiresAt, oneByOne: false, oneByOneMore: 0 };
    this.writeQmDirective({ type: "QM_PING", ...payload });
    this.sendMeshPacket("QM_PING", payload);
    this.log(`mesh qm: asked ${c.name} to hand in ${c.items.map(([, qty, nm]) => `${n(qty)} x ${nm}`).join(", ")} at ${meet.name}`);
  },

  // Pick strictly zero-travel bankstanding work right at Seers' Village bank while a pinged peer travels over!
  pickQuartermasterStandbyJob() {
    if (!this.settings.bool("autoTrain", true))
      return null;

    const shPick = this.pickSuperheatJob();
    if (shPick && !shPick.needCoal) {
      return {
        kind: "superheat",
        label: `Superheat ${shPick.smelt.name}`,
        job: { type: "superheat", smelt: shPick.smelt, trips: 0, fails: 0 }
      };
    }

    const enPick = this.pickEnchantJob();
    if (enPick) {
      return {
        kind: "enchant",
        label: `${enPick.spell.label} (${itemName(enPick.targetId)})`,
        job: { type: "enchant", spell: enPick.spell, targetId: enPick.targetId, trips: 0, fails: 0 }
      };
    }

    const alchPlan = this.pickNativeAlchPlan();
    if (alchPlan) {
      return {
        kind: "alch",
        label: `${alchPlan.spell} Alch`,
        job: {
          type: "alch",
          spell: alchPlan.spell,
          spellName: alchPlan.spellName,
          fireNeed: alchPlan.fireNeed,
          targetItem: null,
          targetCastId: null,
          castsDone: 0,
          lastCastTick: 0,
          fails: 0,
          startedAt: Date.now()
        }
      };
    }

    const potPlan = this.pickNativePotionMakerPlan();
    if (potPlan) {
      return {
        kind: "potion_maker",
        label: `Herblore (${potPlan.pair.herbName})`,
        job: {
          type: "potion_maker",
          pair: potPlan.pair,
          mixed: 0,
          batches: 0,
          fails: 0,
          startedAt: Date.now()
        }
      };
    }

    // Pure bankstanding recipes only (never leaves Seers' bank for ranges, wheels, furnaces, anvils, or ground spawns!)
    for (const sk of ["fletching", "herblore", "crafting", "prayer"]) {
      const choice = this.pickTrainRecipe(sk);
      if (!choice || choice.plan?.kind !== "train")
        continue;
      if (choice.plan.steps.some((s) => s.kind === "cook"))
        continue;
      if (choice.plan.tools.some((tid) => (this.bankStock.get(tid) ?? 0) < 1))
        continue;
      const { rc, plan: recipePlan } = choice;
      const sets = this.recipeSetsPerTrip(recipePlan);
      return {
        kind: "train",
        label: rc.name,
        job: {
          type: "train",
          skill: sk,
          recipe: rc,
          steps: recipePlan.steps,
          per: recipePlan.per,
          tools: recipePlan.tools,
          sets,
          trips: 0,
          stepIdx: 0,
          stuck: 0
        }
      };
    }

    return null;
  },

  async runQuartermasterStandbyTick(qm, now = Date.now()) {
    const ep = qm.enRoutePeer;
    if (!ep) {
      qm.standbyJob = null;
      qm.phase = "distribute";
      return;
    }

    const liveEnRoute = this.mesh.peers.get(ep.peerId);
    if (!liveEnRoute) {
      ep.missingSince ||= now;
    } else {
      ep.missingSince = 0;
      // Auto-extend standby deadline (up to 15 min total) while peer is actively traveling in mesh_transfer!
      const maxEnRouteAt = ep.acceptedAt + 900000;
      if (liveEnRoute.mode === "mesh_transfer" && ep.timeoutAt - now < 60000 && ep.timeoutAt < maxEnRouteAt) {
        ep.timeoutAt = Math.min(maxEnRouteAt, now + 120000);
      }
    }
    const peerTimedOutOffline = !liveEnRoute && ep.missingSince > 0 && now - ep.missingSince > 60000;
    const movedOn = this.hasQmPeerMovedOn(ep, now);
    if (peerTimedOutOffline || movedOn || now >= ep.timeoutAt) {
      const why = peerTimedOutOffline ? "peer_offline" : (movedOn ? "peer_moved_on" : "enroute_timeout");
      this.log(`mesh qm [standby]: ${ep.peerName} did not arrive (${why}) — advancing to next peer`);
      if (liveEnRoute)
        this.sendMeshPacket("TX_CANCEL", { to: ep.peerId, txId: ep.txId, reason: why });
      qm.servicedPeers.add(ep.peerId);
      this.noteQmPeerResult(ep.peerName, "failed", now);
      if (qm.activeOneByOnePeerId === ep.peerId)
        qm.activeOneByOnePeerId = null;
      qm.enRoutePeer = null;
      qm.standbyJob = null;
      try { if (Bank.isOpen()) await Bank.close(); } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:runQuartermasterStandbyTick", err); }
      qm.phase = "distribute";
      return;
    }

    if (!ep.meet.inPlace && !isWithinTile(ep.meet.tile, 6)) {
      this.status = `QM [standby]: going to ${ep.meet.name} to meet ${ep.peerName}`;
      await this.stepTravelToMeet(ep.meet.tile, ep.meet.name);
      return;
    }

    // If QM_READY arrived while running a previous tick, yield immediately so meshTick dispatches the handoff!
    if (this.mesh.qmReadyUrgent)
      return;

    const secsLeft = Math.max(0, Math.ceil((ep.timeoutAt - now) / 1000));
    if (!qm.standbyJob && !ep.meet.inPlace) {
      qm.standbyJob = this.pickQuartermasterStandbyJob();
      if (qm.standbyJob)
        this.log(`mesh qm [standby]: running ${qm.standbyJob.label} at ${ep.meet.name} while ${ep.peerName} travels over`);
    }

    const sb = qm.standbyJob;
    if (!sb) {
      this.status = `QM [standby]: ${ep.peerName} en route to ${ep.meet.name} (${secsLeft}s)`;
      await Execution.delayTicks(2);
      return;
    }

    // Anchor bank to Seers' Village so zero-travel bankstanding never leaves the rendezvous tile
    const savedFocus = this.focus;
    this.activeBankInfo = { name: ep.meet.name, tile: new Tile(ep.meet.tile.x, ep.meet.tile.z, 0) };
    this.activeJob = sb.job;
    try {
      if (sb.kind === "superheat")
        await this.runSuperheatJob();
      else if (sb.kind === "enchant")
        await this.runEnchantJob();
      else if (sb.kind === "alch")
        await this.runAlchJob();
      else if (sb.kind === "potion_maker")
        await this.runPotionMakerJob();
      else if (sb.kind === "train")
        await this.runTrainJob();
    } catch (err) {
      rethrowStop(err);
      this.log(`mesh qm [standby] ${sb.kind} error (pausing standby): ${err?.message ?? err}`);
      this.activeJob = null;
    }

    // If a transfer did not take over, restore Quartermaster session state cleanly
    if (!this.meshTransfer && this.qmSession === qm) {
      if (!this.activeJob || this.activeJob !== sb.job)
        qm.standbyJob = null;
      this.activeJob = { type: "mesh_quartermaster" };
      this.mode = "mesh_quartermaster";
      this.focus = savedFocus;
      this.needsReaudit = false;
      this.status = `QM [standby: ${sb.label} | <-${ep.peerName} ${secsLeft}s]`;
    }
  },

  // The look into the bank that did not suit us when he asked for it. Not needed any more once we have been there anyway.
  async runOwedAudit(now = Date.now()) {
    const owed = this.mesh.auditOwed;
    if (!owed)
      return;
    if ((this.mesh.bankLookAt ?? 0) > owed.at || !this.mesh.peers.has(owed.pkt.from)) {
      this.mesh.auditOwed = null;
      return;
    }
    if (this.canAcceptQmSyncReason()) {
      owed.freeAt = 0;
      return;
    }
    owed.freeAt ||= now;
    if (now - owed.freeAt < OWED_AUDIT_WAIT_MS)
      return; // one swing apart is still the same fight
    this.mesh.auditOwed = null;
    this.mesh.lastHandledSyncId = "";
    await this.handleQmSyncBanks(owed.pkt, true, now);
  },

  // ---- One-Time Fleet Bank Sync Handlers (QM Broadcast -> Peer Nearest-Bank Cache Refresh) ----
  async handleQmSyncBanks(pkt, sameWorld, now) {
    this.mesh.qmSyncUrgent = false;
    if (!sameWorld || !this.isMeshEnabled() || !pkt.syncId)
      return;
    if (this.isActiveQuartermasterLeader(now))
      return;
    if (!this.isAuthorizedQuartermasterSender(pkt, now))
      return;
    if (this.mesh.lastHandledSyncId === pkt.syncId) {
      this.sendMeshPacket("QM_AUDIT_DONE", { to: pkt.from, syncId: pkt.syncId, status: "already_synced" });
      return;
    }
    // Already actively syncing this exact syncId — ignore duplicate re-broadcast cleanly!
    if (this.mesh.pendingBankSync?.syncId === pkt.syncId)
      return;
    if (Array.isArray(pkt.doneIds) && pkt.doneIds.includes(this.mesh.peerId))
      return;
    if (pkt.expiresAt && now > pkt.expiresAt)
      return;

    const skipReason = this.canAcceptQmSyncReason();
    if (skipReason) {
      if (skipReason === "no_local_tile")
        return; // still logging in; retry on next tick when tile loads
      this.log(`mesh qm [peer]: skipping FORCE-BANK SYNC (${skipReason}) from ${pkt.name || pkt.from}`);
      if (!AUDIT_NEVER.has(skipReason))
        this.mesh.auditOwed = { pkt: { ...pkt, expiresAt: 0, doneIds: [] }, at: now }; // one at most, the newest
      this.mesh.lastHandledSyncId = pkt.syncId;
      if (this.hasAuditedBankOnce)
        this.writeMeshBankCache(now);
      this.sendMeshPacket("QM_AUDIT_DONE", { to: pkt.from, syncId: pkt.syncId, status: `skipped_${skipReason}` });
      return;
    }

    // Save active skill/combat task so peer resumes and finishes it automatically right after QM bank sync!
    this.suspendTaskForQuartermaster("qm_sync_banks");
    // Unconditional Top-Priority Preempt: drop any non-QM transfer, hub trade, order, delegate, shop, or combat!
    const peer = this.mesh.peers.get(pkt.from);
    const qmName = cleanUsername(pkt.name || peer?.name || "Quartermaster");
    const prevMode = this.mode;
    this.activeDeal = null;
    this.pendingOrder = null;
    try { if (Trade.active()) await Trade.decline(); } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:handleQmSyncBanks", err); }
    if (this.delegate) {
      const delName = this.delegate.scriptName || "delegate";
      this.stopBuiltin("preempted by Quartermaster startup bank sync");
      this.log(`mesh qm [peer]: preempted ${delName} for force-bank sync (no cooldown)`);
    }
    try { if (Shop.isOpen()) await Shop.close(); } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:handleQmSyncBanks", err); }
    try { if (ChatDialog.canContinue()) await ChatDialog.continue(); } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:handleQmSyncBanks", err); }

    this.mesh.pendingBankSync = {
      syncId: pkt.syncId,
      qmPeerId: pkt.from,
      qmName,
      startedAt: now,
      expiresAt: pkt.expiresAt || (now + QM_BANK_SYNC_TIMEOUT_MS),
      fails: 0,
      bankSortDone: false,
      sorting: false
    };
    this.activeJob = { type: "mesh_bank_sync", syncId: pkt.syncId };
    this.pendingOrder = null;
    this.mode = "mesh_bank_sync";
    this.log(`mesh qm [peer]: FORCE-BANK SYNC (${prevMode} -> nearest bank) ordered by ${qmName}`);
  },

  handleQmAuditDone(pkt, sameWorld) {
    const sync = this.qmSession?.syncState;
    if (!sync || !sameWorld || !pkt.syncId || sync.syncId !== pkt.syncId)
      return;
    if (!sync.donePeers.has(pkt.from)) {
      if (!sync.pendingPeers.has(pkt.from))
        sync.totalPeers++;
      sync.pendingPeers.delete(pkt.from);
      sync.donePeers.add(pkt.from);
      this.log(`mesh qm [sync]: ${pkt.name || pkt.from} bank cache updated (${pkt.status || "ok"}) [${sync.donePeers.size}/${sync.totalPeers}]`);
    }
  },

  async runMeshBankSyncJob() {
    const sync = this.mesh.pendingBankSync;
    if (!sync) {
      if (this.mode === "mesh_bank_sync") {
        this.mode = "waiting";
        this.needsReaudit = true;
      }
      return;
    }
    const finishSync = (status) => {
      if (this.hasAuditedBankOnce)
        this.writeMeshBankCache(Date.now());
      this.mesh.lastHandledSyncId = sync.syncId;
      this.sendMeshPacket("QM_AUDIT_DONE", { to: sync.qmPeerId, syncId: sync.syncId, status });
      this.mesh.pendingBankSync = null;
      if (this.activeJob?.type === "mesh_bank_sync")
        this.activeJob = null;
      this.mode = "waiting";
      this.deadline = Date.now() + 1000;
      this.needsReaudit = true;
    };

    if (Date.now() - sync.startedAt > QM_BANK_SYNC_GIVE_UP_MS) {
      this.log("mesh qm [peer]: no bank reached in 10 minutes - giving up on the bank sync");
      finishSync("timeout");
      return;
    }

    if (Skills.hpFraction() < 0.70) {
      const bite = this.heldFood();
      if (bite) {
        this.status = `QM sync: eating ${bite.name} while heading to nearest bank`;
        await bite.interact("Eat");
        await Execution.delayTicks(2);
      }
    }

    // Mandatory QM Bank Sync Lock: NEVER quit on low HP, timer expiry, walk fails, or bank open fails!
    // Recover HP / obstacles and stay locked until the bank is opened, cached, and reported.
    if (Skills.hpFraction() < 0.35 && !this.heldFood() && !Game.inCombat()) {
      this.status = `QM sync: regenerating HP before finishing bank sync for ${sync.qmName}`;
      await Execution.delayTicks(5);
      return;
    }

    // If BankSorter is actively running right before this QM bank sync, tick it until finished!
    if (sync.sorting) {
      if (this.delegate?.canonicalName === "BankSorter") {
        this.status = `QM sync: running BankSorter before bank sync for ${sync.qmName}`;
        await this.runBuiltinTick();
        if (this.delegate?.canonicalName === "BankSorter")
          return;
      }
      sync.sorting = false;
      sync.bankSortDone = true;
      if (!Bank.isOpen())
        return;
    }

    if (!Bank.isOpen()) {
      await this.disembarkShipIfNeeded();
      await this.descendUpperFloorIfNeeded(null, false);
      const beforePos = getTileCoords(localTile());
      this.status = `QM sync: walking to nearest bank to refresh cache for ${sync.qmName}`;
      if (!await this.walkToNearestBank()) {
        const afterPos = getTileCoords(localTile());
        const moved = !!(beforePos && afterPos && (beforePos.x !== afterPos.x || beforePos.z !== afterPos.z || beforePos.level !== afterPos.level));
        if (moved || isKaramjaTile(localTile())) {
          sync.fails = 0;
        } else {
          sync.fails = (sync.fails ?? 0) + 1;
          if (sync.fails >= 6) {
            this.log(`mesh qm [peer]: bank sync walk hiccup — recovering & retrying nearest bank (mandatory QM task)`);
            try { if (Shop.isOpen()) await Shop.close(); } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:runMeshBankSyncJob", err); }
            try { if (Trade.active()) await Trade.decline(); } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:runMeshBankSyncJob", err); }
            try { if (ChatDialog.canContinue()) await ChatDialog.continue(); } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:runMeshBankSyncJob", err); }
            await this.descendUpperFloorIfNeeded(null, true);
            sync.fails = 0;
          }
        }
        await Execution.delayTicks(2);
        return;
      }
      if (!await Banking.open({ log: (m) => this.log(m) })) {
        sync.fails = (sync.fails ?? 0) + 1;
        if (sync.fails >= 5) {
          this.log(`mesh qm [peer]: bank open hiccup — clearing modals & retrying (mandatory QM task)`);
          try { if (Shop.isOpen()) await Shop.close(); } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:runMeshBankSyncJob", err); }
          try { if (ChatDialog.canContinue()) await ChatDialog.continue(); } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:runMeshBankSyncJob", err); }
          sync.fails = 0;
        }
        await Execution.delayTicks(3);
        return;
      }
      if (!await Bank.waitReady(6000, (m) => this.log(m))) {
        await Execution.delayTicks(2);
        return;
      }
    }

    if (!sync.bankSortDone) {
      sync.bankSortDone = true;
      if (this.canRunBankSorterForQmSync()) {
        this.status = `QM sync: starting BankSorter before bank sync for ${sync.qmName}`;
        const started = await this.startBankSorter({
          forQmSync: true,
          embeddedMode: "mesh_bank_sync",
          keepBankOpenOnFinish: true,
          reason: `pre-QM bank sync (${sync.qmName})`
        });
        if (started && this.delegate?.canonicalName === "BankSorter") {
          sync.sorting = true;
          return;
        }
        if (!Bank.isOpen())
          return;
      }
    }

    this.status = `QM sync: updating bank cache for ${sync.qmName}`;
    this.captureOpenBankSnapshot();
    this.hasAuditedBankOnce = true;
    this.forceBankAudit = false;
    await Bank.close();
    this.syncLiveStockFromCache();
    if (!this.questMap || this.questMap.size === 0) {
      try {
        this.questMap = await this.readQuestLog();
        this.lastQuestReadAt = Date.now();
      } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:runMeshBankSyncJob", err); }
    }
    this.writeMeshBankCache(Date.now());
    this.meshPublishSupplyDigest(true);
    this.log(`mesh qm [peer]: bank cache refreshed (${this.cachedBankOnly.size} bank stacks) & reported to ${sync.qmName}`);
    finishSync("ok");
  },

  // ---- Quartermaster Packet Handlers (Receiver & Donor) ---------------------------------------
  async handleQmPing(pkt, sameWorld, now) {
    this.mesh.qmPingUrgent = false;
    const decline = (reason) => {
      if (pkt.txId)
        this.mesh.lastDeclinedTxId = pkt.txId;
      if (reason === "already_owned")
        this.meshPublishSupplyDigest(true); // his list is out of date
      this.sendMeshPacket("QM_DECLINE", { to: pkt.from, txId: pkt.txId, reason, moment: reason === "busy" ? this.momentReason?.() : "" });
    };
    if (!sameWorld || !this.isMeshEnabled() || !pkt.txId || !Array.isArray(pkt.items) || pkt.items.length === 0) {
      decline("invalid_ping");
      return;
    }
    if (!this.isAuthorizedQuartermasterSender(pkt, now)) {
      decline("not_quartermaster");
      return;
    }
    // Turned down is turned down: he has gone on, and calls again under a new number
    if (this.mesh.lastDeclinedTxId === pkt.txId)
      return;
    // Duplicate re-ping for the exact QM transfer we already accepted -> simply re-send QM_ACCEPT!
    if (this.meshTransfer?.isQmBundle && this.meshTransfer.txId === pkt.txId) {
      this.sendMeshPacket("QM_ACCEPT", { to: pkt.from, txId: pkt.txId });
      return;
    }
    if (pkt.expiresAt && now > pkt.expiresAt) {
      decline("expired");
      return;
    }
    // On its way out of a fight for him: he repeats the call, and by then nothing is after the bot any more
    if (this.activeJob?.qmLeave && !this.qmSession && this.qmDeferReason(pkt.txId) === "in_combat")
      return;
    if (!this.canAcceptQmPreempt(pkt.txId) || this.qmSession) {
      decline("busy");
      return;
    }

    // Ensure quest log is read before pre-verifying ready-quest items so partial/missing quest items are never falsely declined!
    if (this.hasAuditedBankOnce && (!this.questMap || this.questMap.size === 0)) {
      try {
        this.questMap = await this.readQuestLog();
        this.lastQuestReadAt = Date.now();
      } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:handleQmPing", err); }
    }

    // Preliminary ownership filter against cached bank + live inv + equip before walking
    // (If not yet audited, keep the requested bundle and let the live Seers' Village bank scan verify!)
    const inPlace = !!pkt.inPlace;
    const meetName = String(pkt.bankName || TRADING_HUB_NAME);
    const meetTile = getTileCoords(pkt.bankTile) ?? getTileCoords(TRADING_HUB_TILE);
    const preVerified = pkt.collect ? this.verifyCollectItems(pkt.items) : inPlace ? this.verifyResupplyItems(pkt.items) : this.hasAuditedBankOnce
      ? this.verifyNeededGearAgainstLiveBank(pkt.items)
      : pkt.items.map(([id, qty, nm]) => ({
          id,
          qty: Math.max(1, qty || 1),
          actualQty: Math.max(1, qty || 1),
          name: nm || itemName(id),
          itemIds: idsForItem(id),
          noted: false,
          preHeld: 0
        }));
    if (preVerified.length === 0) {
      decline("already_owned");
      return;
    }

    const peer = this.mesh.peers.get(pkt.from);
    const peerName = cleanUsername(pkt.name || peer?.name || "");
    if (!peerName) {
      decline("unknown_qm_name");
      return;
    }

    // Save active skill/combat task so peer resumes and finishes it automatically right after QM gear pickup!
    this.suspendTaskForQuartermaster("qm_ping");
    // Unconditional Top-Priority Preempt: drop ANY active task, non-QM transfer, bank sync, hub order, trade, delegate, or combat!
    const prevMode = this.mode;
    if (this.mesh.pendingBankSync) {
      this.mesh.pendingBankSync = null;
    }
    this.activeDeal = null;
    this.pendingOrder = null;
    try { if (Trade.active()) await Trade.decline(); } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:handleQmPing", err); }
    if (this.delegate) {
      const delName = this.delegate.scriptName || "delegate";
      this.stopBuiltin("preempted by Quartermaster ping");
      this.log(`mesh qm [receiver]: preempted ${delName} immediately for ${peerName} gear pickup (no cooldown)`);
    }
    try { if (Bank.isOpen()) await Bank.close(); } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:handleQmPing", err); }
    try { if (Shop.isOpen()) await Shop.close(); } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:handleQmPing", err); }
    try { if (ChatDialog.canContinue()) await ChatDialog.continue(); } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:handleQmPing", err); }

    const isOneByOne = !inPlace && !pkt.collect && !!(pkt.oneByOne || this.isQmTradeOneByOne());
    const oneByOneMore = Math.max(0, Number(pkt.oneByOneMore ?? 0) || 0);
    this.activeJob = { type: "mesh_transfer", txId: pkt.txId };
    this.pendingOrder = null;
    this.mode = "mesh_transfer";
    this.meshTransfer = {
      txId: pkt.txId,
      rev: pkt.rev ?? 0,
      isQmBundle: true,
      oneByOne: isOneByOne,
      oneByOneMore,
      role: pkt.collect ? "donor" : "receiver",
      phase: inPlace ? "rendezvous" : "prep_bank",
      inPlace,
      collect: !!pkt.collect,
      kit: !pkt.collect && this.needsStarterKit(),
      peerId: pkt.from,
      peerName,
      itemId: preVerified[0].id,
      itemName: preVerified.length === 1 ? preVerified[0].name : `${preVerified.length} gear/tools`,
      itemIds: preVerified[0].itemIds,
      category: "tool",
      qty: preVerified.reduce((s, b) => s + b.qty, 0),
      actualQty: preVerified.reduce((s, b) => s + b.qty, 0),
      bundle: preVerified,
      noted: false,
      bankName: inPlace ? "this spot" : meetName,
      bankTile: inPlace ? getTileCoords(localTile()) : meetTile,
      peerReady: false,
      peerFreeSlots: 28,
      startedAt: now,
      arrivedAt: inPlace ? now : 0,
      lastRequestAt: 0,
      confirmed: false,
      preHeld: 0
    };

    this.sendMeshPacket("QM_ACCEPT", { to: pkt.from, txId: pkt.txId });
    if (inPlace) {
      this.meshTransfer.lastReadySentAt = now;
      this.sendMeshPacket("QM_READY", { to: pkt.from, txId: pkt.txId, items: preVerified.map((b) => [b.id, b.qty, b.name]), freeSlots: invFree() });
    }
    if (isOneByOne) {
      this.log(`[QM-1x1] [receiver]: accepted ping tx=${pkt.txId} (${prevMode} -> mesh_transfer) from ${peerName} for ${preVerified.map((x) => (x.qty > 1 ? `${n(x.qty)}x ${x.name}` : x.name)).join(", ")} (${oneByOneMore} more after this)`);
    } else {
      this.log(`mesh qm [receiver]: PRIORITY PREEMPT (${prevMode} -> mesh_transfer) accepted ping from ${peerName} — ${inPlace ? "waiting here" : `heading straight to ${meetName}`} for ${preVerified.map((x) => x.name).join(", ")}`);
    }
  },

  handleQmAccept(pkt, sameWorld, now) {
    const qm = this.qmSession;
    // Ignore harmless duplicate QM_ACCEPT if we already promoted this exact txId to enRoutePeer or active meshTransfer!
    if (sameWorld && qm?.enRoutePeer && qm.enRoutePeer.txId === pkt.txId && qm.enRoutePeer.peerId === pkt.from)
      return;
    if (sameWorld && this.meshTransfer?.isQmBundle && this.meshTransfer.role === "donor" && this.meshTransfer.txId === pkt.txId && this.meshTransfer.peerId === pkt.from)
      return;
    const ping = qm?.pingPending;
    if (!qm || !ping || !sameWorld || ping.txId !== pkt.txId || ping.peerId !== pkt.from) {
      this.sendMeshPacket("TX_CANCEL", { to: pkt.from, txId: pkt.txId, reason: "ping_expired" });
      return;
    }
    qm.pingPending = null;
    this.clearQmDirective();
    if (!ping.oneByOne && !ping.collect)
      qm.servicedPeers.add(ping.peerId);

    // Non-blocking standby: keep QM productively bankstanding at Seers' Village bank until peer arrives & sends QM_READY!
    const travelLimit = ping.side === meshRegionForTile(localTile()) ? QM_ENROUTE_WEST_TIMEOUT_MS : QM_ENROUTE_FAR_TIMEOUT_MS;
    qm.enRoutePeer = {
      txId: ping.txId,
      rev: ping.rev,
      peerId: ping.peerId,
      peerName: ping.peerName,
      side: ping.side || "unknown",
      items: ping.items,
      oneByOne: !!ping.oneByOne,
      oneByOneMore: ping.oneByOneMore ?? 0,
      meet: ping.meet,
      collect: !!ping.collect,
      acceptedAt: now,
      timeoutAt: now + travelLimit
    };
    qm.standbyJob = null;
    qm.phase = "standby";
    this.activeJob = { type: "mesh_quartermaster" };
    this.mode = "mesh_quartermaster";
    if (ping.oneByOne) {
      this.log(`[QM-1x1] [donor]: ${ping.peerName} accepted tx=${ping.txId} — awaiting QM_READY at ${ping.meet.name} (${ping.oneByOneMore ?? 0} more after this)`);
    } else {
      this.log(`mesh qm [standby]: ${ping.peerName} (${ping.side || "?"}) accepted — meeting at ${ping.meet.name}, until live bank scan arrives`);
    }
  },

  handleQmDecline(pkt, sameWorld, now) {
    const qm = this.qmSession;
    const ping = qm?.pingPending;
    if (!qm || !ping || !sameWorld || ping.txId !== pkt.txId || ping.peerId !== pkt.from)
      return;
    this.clearQmDirective();
    if (ping.collect) {
      this.log(`mesh qm: ${ping.peerName} hands in nothing (${pkt.reason || "busy"})`);
      qm.pingPending = null;
      return;
    }
    if (pkt.reason === "already_owned") {
      if (ping.oneByOne && Array.isArray(ping.items) && ping.items.length > 0) {
        const [ownedId, ownedQty, ownedName] = ping.items[0];
        this.noteQmOwned(ping.peerId, ownedId, ownedQty);
        this.log(`[QM-1x1] [donor]: ${ping.peerName} already owns ${ownedName || itemName(ownedId)} — skipping to next item`);
      } else {
        this.log(`mesh qm: ${ping.peerName} already owns all items — moving on`);
        qm.servicedPeers.add(ping.peerId);
        this.noteQmPeerResult(ping.peerName, "owned", now);
        if (qm.activeOneByOnePeerId === ping.peerId)
          qm.activeOneByOnePeerId = null;
      }
    } else if (pkt.reason === "expired" && (qm.lateAnswers = (qm.lateAnswers ?? 0) + 1) <= 6) {
      this.log(`mesh qm: ${ping.peerName} answered too late - calling it once more`); // it was in the middle of a long walk
      qm.freeAsk = null;
    } else if (!ping.oneByOne) {
      this.log(`mesh qm: ${ping.peerName} can't come now (${pkt.moment || pkt.reason || "busy"}) - trying again later`);
      if (pkt.reason === "busy" && QM_MOMENT.has(pkt.moment)) {
        (qm.moment ??= new Set()).add(ping.peerId);
        qm.busyAt.set(ping.peerId, now);
      }
      qm.servicedPeers.add(ping.peerId);
      this.noteQmPeerResult(ping.peerName, pkt.reason === "busy" ? "busy" : "failed", now);
    } else {
      qm.busyRetries ??= new Map();
      const tries = (qm.busyRetries.get(ping.peerId) ?? 0) + 1;
      qm.busyRetries.set(ping.peerId, tries);
      const maxBusyTries = (ping.oneByOne && pkt.reason === "busy") ? 6 : 3;
      if (tries < maxBusyTries) {
        const retryDelayMs = (ping.oneByOne && pkt.reason === "busy") ? 4000 : 20000;
        this.log(`${ping.oneByOne ? "[QM-1x1] " : ""}mesh qm: ${ping.peerName} temporarily busy (${pkt.reason || "busy"}, retry ${tries}/${maxBusyTries}) — retrying in ${Math.round(retryDelayMs / 1000)}s`);
        if (ping.oneByOne && pkt.reason === "busy")
          qm.oneByOneNextPingAt = now + retryDelayMs;
      } else {
        this.log(`mesh qm: ${ping.peerName} stayed busy (${tries}/${maxBusyTries}) — moving on for now`);
        qm.servicedPeers.add(ping.peerId);
        this.noteQmPeerResult(ping.peerName, "busy", now);
        if (qm.activeOneByOnePeerId === ping.peerId)
          qm.activeOneByOnePeerId = null;
      }
    }
    qm.pingPending = null;
  },

  async handleQmReady(pkt, sameWorld) {
    this.mesh.qmReadyUrgent = false;
    if (!sameWorld)
      return;

    const verified = Array.isArray(pkt.items)
      ? pkt.items.map(([id, qty, nm]) => ({
          id,
          qty: Math.max(1, qty || 1),
          actualQty: Math.max(1, qty || 1),
          name: nm || itemName(id),
          itemIds: idsForItem(id),
          noted: false,
          preHeld: 0
        }))
      : [];

    // Fast-path promotion: if peer was already at Seers' and QM_READY arrived before QM_ACCEPT was processed!
    const qm = this.qmSession;
    if (qm?.pingPending && qm.pingPending.txId === pkt.txId && qm.pingPending.peerId === pkt.from) {
      const p = qm.pingPending;
      qm.pingPending = null;
      this.clearQmDirective();
      if (!p.oneByOne)
        qm.servicedPeers.add(p.peerId);
      qm.enRoutePeer = {
        txId: p.txId,
        rev: p.rev,
        peerId: p.peerId,
        peerName: p.peerName,
        side: p.side || "unknown",
        items: p.items,
        oneByOne: !!p.oneByOne,
        oneByOneMore: p.oneByOneMore ?? 0,
        meet: p.meet,
        acceptedAt: Date.now(),
        timeoutAt: Date.now() + QM_ENROUTE_WEST_TIMEOUT_MS
      };
      qm.standbyJob = null;
    }

    // Primary path: Quartermaster was in non-blocking standby at Seers' bank waiting for this peer's QM_READY!
    if (qm?.enRoutePeer && qm.enRoutePeer.txId === pkt.txId && qm.enRoutePeer.peerId === pkt.from) {
      const ep = qm.enRoutePeer;
      qm.enRoutePeer = null;
      qm.standbyJob = null;
      if (verified.length === 0) {
        this.sendMeshPacket("TX_CANCEL", { to: ep.peerId, txId: ep.txId, reason: "receiver_already_owns_all" });
        if (ep.oneByOne && Array.isArray(ep.items) && ep.items.length > 0) {
          const [ownedId, ownedQty, ownedName] = ep.items[0];
          this.noteQmOwned(ep.peerId, ownedId, ownedQty);
          this.log(`[QM-1x1] [donor]: ${ep.peerName} live bank scan already owns ${ownedName || itemName(ownedId)} — advancing to next item`);
        } else {
          qm.servicedPeers.add(ep.peerId);
          this.noteQmPeerResult(ep.peerName, "owned");
          if (qm.activeOneByOnePeerId === ep.peerId)
            qm.activeOneByOnePeerId = null;
          this.log(`mesh qm [donor]: ${ep.peerName} live bank scan already owns all items — advancing to next peer`);
        }
        qm.phase = "distribute";
        return;
      }
      try { if (Shop.isOpen()) await Shop.close(); } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:handleQmReady", err); }
      try { if (ChatDialog.canContinue()) await ChatDialog.continue(); } catch (err) { rethrowStop(err); this.recordError("meshQuartermaster:handleQmReady", err); }
      const now = Date.now();
      const isOneByOne = !ep.meet.inPlace && !!(ep.oneByOne || this.isQmTradeOneByOne());
      this.activeJob = { type: "mesh_transfer", txId: ep.txId };
      this.mode = "mesh_transfer";
      this.meshTransfer = {
        txId: ep.txId,
        rev: ep.rev,
        isQmBundle: true,
        oneByOne: isOneByOne,
        oneByOneMore: ep.oneByOneMore ?? 0,
        awaitingLiveScan: false,
        role: "donor",
        phase: "prep_bank",
        inPlace: ep.meet.inPlace,
        prepBank: ep.meet.inPlace ? this.resolveNearestBank(true) : null,
        peerId: ep.peerId,
        peerName: ep.peerName,
        itemId: verified[0].id,
        itemName: verified.length === 1 ? verified[0].name : `${verified.length} gear/tools`,
        itemIds: verified[0].itemIds,
        category: "tool",
        qty: verified.reduce((s, b) => s + b.qty, 0),
        actualQty: verified.reduce((s, b) => s + b.qty, 0),
        bundle: verified,
        noted: false,
        bankName: ep.meet.name,
        bankTile: ep.meet.tile,
        peerReady: true,
        peerFreeSlots: (typeof pkt.freeSlots === "number" && pkt.freeSlots > 0) ? pkt.freeSlots : 20,
        startedAt: now,
        arrivedAt: 0,
        lastRequestAt: 0,
        confirmed: false,
        preHeld: 0
      };
      if (isOneByOne) {
        this.log(`[QM-1x1] [donor]: ${ep.peerName} sent QM_READY tx=${ep.txId} (freeSlots=${this.meshTransfer.peerFreeSlots}) — withdrawing ${verified.map((b) => (b.qty > 1 ? `${n(b.qty)}x ${b.name}` : b.name)).join(", ")}`);
      } else {
        this.log(`mesh qm [donor]: ${ep.peerName} arrived & verified live bank — switching from standby to withdraw ${verified.map((b) => (b.qty > 1 ? `${n(b.qty)}x ${b.name}` : b.name)).join(", ")}`);
      }
      return;
    }

    // Duplicate QM_READY guard & legacy fallback if already in meshTransfer:
    // NEVER overwrite tx.bundle / preHeld once donor already withdrew items! Just re-send TX_READY to wake the peer.
    const tx = this.meshTransfer;
    if (!tx || !tx.isQmBundle || tx.role !== "donor" || tx.txId !== pkt.txId || tx.peerId !== pkt.from) {
      // That delivery is over here (our cancel got lost): tell the bot, or it would keep standing at the bank
      if (this.isDesignatedQuartermaster())
        this.sendMeshPacket("TX_CANCEL", { to: pkt.from, txId: pkt.txId, reason: "delivery_over" });
      return;
    }
    if (!tx.awaitingLiveScan) {
      if (tx.phase === "rendezvous") {
        this.sendMeshPacket("TX_READY", {
          to: tx.peerId,
          txId: tx.txId,
          items: (tx.bundle ?? []).map((b) => [b.id, b.actualQty ?? b.qty, b.name]),
          freeSlots: invFree()
        });
      }
      return;
    }
    if (verified.length === 0) {
      await this.abortMeshTransfer("receiver_already_owns_all", false);
      return;
    }
    tx.bundle = verified;
    tx.itemId = verified[0].id;
    tx.itemName = verified.length === 1 ? verified[0].name : `${verified.length} gear/tools`;
    tx.itemIds = verified[0].itemIds;
    tx.qty = verified.reduce((s, b) => s + b.qty, 0);
    tx.actualQty = tx.qty;
    tx.awaitingLiveScan = false;
    tx.peerReady = true;
    if (typeof pkt.freeSlots === "number" && pkt.freeSlots > 0)
      tx.peerFreeSlots = pkt.freeSlots;
    this.log(`mesh qm [donor]: ${tx.peerName} verified live bank — withdrawing ${verified.map((b) => (b.qty > 1 ? `${n(b.qty)}x ${b.name}` : b.name)).join(", ")}`);
  }
};
