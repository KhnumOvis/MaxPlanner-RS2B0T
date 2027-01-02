// src/mesh/meshTransfer.js: Hardened MultiBox QM Trade + 1x1 Debug Trace
import { qmTrace, qmTraceChange } from "./quartermaster/qmTrace.js";
import { Bank, Banking, ChatDialog, Execution, Game, Inventory, Shop, Skills, Tile, Trade, reader } from "@rs2b0t/api";
import { countHeld, findNearbyPlayer, getTileCoords, invCountById, invFree, isWithinTile, safeDepositAllExcept, safeWithdrawById, walkNear, invCoins, isKaramjaTile, localTile, planarDist, rethrowStop, settleWithin, TRADE_SCREEN_GAP_MS } from "../core/abiHelpers.js";
import { QM_OWN_QUEST_MS, isMeshTransferStackable, qmBundleEntrySlots } from "./quartermaster/qmConstants.js";
export { isMeshTransferStackable, qmBundleEntrySlots } from "./quartermaster/qmConstants.js";
import { cleanUsername, normalizeName } from "../core/chatParsers.js";
import { COINS_ID, FOOD_RANK, lcName, n, noteOf } from "../data/items.js";

var MESH_QM_TOTAL_TIMEOUT_MS = 900000;
// Both sides give up five minutes after reaching the bank; the bot then gets the items itself
var MESH_QM_HANDOFF_MAX_MS = 300000;
var MESH_QM_KARAMJA_MAX_MS = 720000;
var MESH_QM_OWN_FARE = 90;
var MESH_QM_STUCK_TRIES = 12;
var MESH_QM_STUCK_MS = 180000; // a walk that fails by running out of time takes minutes, so twelve of them would be too many
var MESH_QM_STUCK_PAUSE_MS = 120000; // as long as he leaves the bot alone after it (QM_PEER_PAUSE_MS)
var MESH_TX_MAX_TRADE_RETRIES = 5;
var MESH_TX_MAX_PANEL_RESETS = 4;
var MESH_READY_RETRY_MS = 8000;
var MESH_TX_SETTLE_TICKS = 12;
var MESH_TX_SETTLE_EXTRA_TICKS = 10; // longer, while the pack or the other bot's record leaves a doubt
var MESH_TX_CALM_TICKS = 6; // everything back in the pack for so long: nothing changed hands
var MESH_TX_WRONG_LOOKS = 5; // about three seconds
var MESH_TX_ITEMS_BACK_MS = 15000;
var MESH_TX_ASK_MS = 10000; // the giver asks for the trade again after so long
var MESH_TX_ANSWER_MS = 4000; // a later answer could meet his next question
var MESH_TX_ASK_ANYWAY_MS = 21000; // nothing heard of him: then the other one asks as well
var MESH_TX_FIGHT_MAX_MS = 180000;
var MESH_TX_SPOT_FIGHT_MS = 30000;
var MESH_TX_COUNT_WAIT_MS = 12000;
var MESH_TX_OPEN_TRADE_EXTRA_MS = 120000; // a trade that is under way may end after the waiting time is over
var MESH_TX_OFFER_STABLE_MS = 0;
var MESH_TX_PARTIAL_FALLBACK_MS = 12000;
var MESH_TX_STAGE_STALL_MS = 90000;
var MESH_TX_ACCEPT_TIMEOUT_MS = 6000;
var MESH_TX_ACCEPT_RECLICK_MS = 9000;

// The trade itself went wrong, with both bots standing there: he tries again soon
const MESH_TX_HICCUPS = /^(peer_canceled:)?(trade_closed|declined_on_confirm|receiver_no_slots|unexpected_counter_offer|offer_|bundle_|confirm_|missing_verified_offer|items_not_back)/;

function fmtBundleItemLabel(entry) {
  const qty = entry.actualQty ?? entry.qty ?? 1;
  const noteTag = entry.noted ? " (noted)" : "";
  return qty > 1 ? `${n(qty)}x ${entry.name}${noteTag}` : entry.name;
}

export function filterRealTradeItems(panelItems) {
  const out = [];
  for (const item of panelItems ?? []) {
    if (!item)
      continue;
    const nm = lcName(item.name);
    if (nm && (nm.startsWith("absolutely nothing") || nm === "nothing"))
      continue;
    const cnt = item.count ?? 1;
    if (cnt <= 0 && (item.id === undefined || item.id === null || item.id < 0))
      continue;
    out.push(item);
  }
  return out;
}

function fmtTradePanelDebug(panelItems) {
  const real = filterRealTradeItems(panelItems);
  if (real.length === 0)
    return "empty";
  return real.map((i) => `${i.id ?? "?"}:${i.name || "?"}x${i.count ?? 1}`).join(", ");
}

function buildBundleCheckSig(counts) {
  return [...counts.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => `${k}:${v}`).join(",");
}

// Inspect a trade panel against a multi-item bundle manifest (matches by ID first, with exact-name fallback for text confirm screens).
export function inspectBundlePanel(panelItems, bundle) {
  const counts = new Map();
  let foreign = false;
  let totalQty = 0;
  for (const item of filterRealTradeItems(panelItems)) {
    const cnt = item.count ?? 1;
    const hasId = typeof item.id === "number" && item.id >= 0;
    let match = hasId ? bundle.find((b) => b.itemIds.includes(item.id)) : null;
    if (!hasId && item.name) {
      const nm = lcName(item.name).replace(/\s*\(noted\)\s*$/i, "").replace(/\s*[x×]\s*[\d,.]+\s*$/i, "").trim();
      match = bundle.find((b) => lcName(b.name) === nm || (b.invName && lcName(b.invName) === nm));
    }
    if (!match || cnt <= 0) {
      foreign = true;
      continue;
    }
    counts.set(match.id, (counts.get(match.id) ?? 0) + cnt);
    totalQty += cnt;
  }
  let overQty = false;
  let allMatched = bundle.length > 0;
  for (const b of bundle) {
    const have = counts.get(b.id) ?? 0;
    const want = b.actualQty ?? b.qty;
    if (have > want)
      overQty = true;
    if (have !== want)
      allMatched = false;
  }
  return { counts, totalQty, foreign, overQty, allMatched };
}

export const meshTransferMethods = {
  // Freeze the verified offer before confirming. An omitted line in a negotiated
  // partial offer must stay unchanged and must never be credited as delivered.
  meshAgreement(bundle, counts) {
    const seen = new Set();
    const agreed = [];
    for (const b of bundle) {
      const qty = counts.get(b.id) ?? 0;
      if (!Number.isSafeInteger(qty) || qty < 0 || qty > (b.actualQty ?? b.qty)
          || !Number.isSafeInteger(b.preHeld) || b.preHeld < 0 || !b.itemIds?.length)
        return null;
      for (const id of b.itemIds) {
        if (seen.has(id))
          return null; // one inventory slot cannot prove two deliveries
        seen.add(id);
      }
      agreed.push({ ...b, itemIds: [...b.itemIds], actualQty: qty });
    }
    return agreed.some((b) => b.actualQty > 0) ? agreed : null;
  },

  // Take one inventory snapshot per sample, including both physical and noted IDs.
  meshSettlementState(tx) {
    const items = Inventory.items();
    let exact = true;
    let unchanged = true;
    for (const b of tx.agreement) {
      const held = items.reduce((sum, item) => sum + (item && b.itemIds.includes(item.id) ? item.count ?? 1 : 0), 0);
      const delta = tx.role === "donor" ? b.preHeld - held : held - b.preHeld;
      exact &&= delta === b.actualQty;
      unchanged &&= delta === 0;
    }
    return exact ? "exact" : unchanged ? "unchanged" : "mismatch";
  },

  // Free slots the offer on screen needs; the server cancels the whole trade when one is missing.
  tradeSlotsNeeded(theirItems) {
    return theirItems.filter((i) => !((isMeshTransferStackable(i.id) || (i.count ?? 1) > 1) && invCountById(i.id) > 0)).length;
  },

  // For a moment a trade window can show what belongs to the last one, or only half of it. Nothing is accepted meanwhile, and only
  // what stays wrong over several looks counts.
  async isStillWrong(tx, what) {
    tx.wrongLooks = tx.wrongWhat === what ? tx.wrongLooks + 1 : 1;
    tx.wrongWhat = what;
    if (tx.wrongLooks >= MESH_TX_WRONG_LOOKS) {
      tx.wrongWhat = "";
      return true;
    }
    this.status = `QM [${tx.role}]: looking at the trade window again`;
    await Execution.delayTicks(1);
    return false;
  },

  // After a canceled trade the offered things come back a little later. Until then no new offer, as the count before it would be wrong.
  async isOfferStillOut(tx, now) {
    if (tx.role !== "donor" || !tx.tradeRetries || tx.windowSeen || (tx.bundle ?? []).every((b) => countHeld(b.itemIds) >= (b.actualQty ?? b.qty))) {
      tx.itemsOutSince = 0;
      return false;
    }
    tx.itemsOutSince ||= now;
    if (now - tx.itemsOutSince > MESH_TX_ITEMS_BACK_MS)
      await this.abortMeshTransfer("items_not_back", true);
    else
      await Execution.delayTicks(1);
    return true;
  },

  // What the other bot wrote down about this very trade: "traded", "canceled", "unknown" (nothing yet) or "" (no help).
  peerTradeVerdict(tx) {
    const rec = this.ledger?.open.find((r) => r.txId === tx.txId);
    const theirs = rec ? this.ledgerOfPeer?.(rec) : "";
    return ["traded", "canceled", "unknown"].includes(theirs) ? theirs : "";
  },

  // After every trade, finished or given up, both bots put their things in the bank, count, and share the new list; then each
  // tells the other. Out with a bot that waits on the spot there is no bank: the pack is counted, the rest is as it was.
  async recountAfterTrade(tx) {
    let counted = false;
    try {
      const tile = tx.inPlace ? null : getTileCoords(tx.bankTile);
      for (let attempt = 0; attempt < 3 && tile && !counted; attempt++) {
        this.status = `QM [${tx.role}]: counting again after the trade with ${tx.peerName}`;
        if (!isWithinTile(tile, 5))
          await walkNear(new Tile(tile.x, tile.z, tile.level ?? 0), 2);
        if (await this.openBankReady()) {
          await safeDepositAllExcept(this.keepNamesInPack(false));
          this.captureOpenBankSnapshot();
          await Bank.close();
          counted = true;
        } else {
          await Execution.delayTicks(2);
        }
      }
    } catch (err) { rethrowStop(err); this.recordError("meshTransfer:recountAfterTrade", err); }
    this.syncLiveStockFromCache();
    this.writeMeshBankCache?.(Date.now());
    this.sendMeshPacket("TX_COUNTED", { to: tx.peerId, txId: tx.txId });
    return counted;
  },

  // He waits for the other one's word before the next delivery.
  awaitPeerCount(tx) {
    if (this.qmSession)
      this.qmSession.countWait = { peerId: tx.peerId, peerName: tx.peerName, txId: tx.txId, until: Date.now() + MESH_TX_COUNT_WAIT_MS };
  },

  // A level-up or any other message: as long as it is open the other bot only hears that we are busy.
  async closeMessageBox() {
    if (Trade.active() || !ChatDialog.canContinue())
      return false;
    this.status = "QM: closing a message before the trade";
    try { await ChatDialog.continue(); } catch (err) { rethrowStop(err); this.recordError("meshTransfer:closeMessageBox", err); }
    await Execution.delayTicks(1);
    return true;
  },

  // Nearly dead and nothing to eat, but the bank is right here.
  async fetchTradeFood(tx, tile) {
    if (tx.inPlace || (tx.foodTries ?? 0) >= 3 || invFree() < 1 || !isWithinTile(tile, 8))
      return false;
    tx.foodTries = (tx.foodTries ?? 0) + 1;
    this.status = "QM: getting something to eat from the bank";
    if (!await this.openBankReady())
      return true;
    const { total } = await this.withdrawFood(3);
    await this.closeBankAndSync();
    return total > 0;
  },

  // Two bots that both keep asking close each other's trade: whoever asks with the window open walks out of it. So only the giver
  // asks and says so, and the other one answers once.
  mayRequestTrade(tx, now) {
    const since = now - (tx.lastRequestAt || 0);
    if (tx.role === "donor")
      return since >= MESH_TX_ASK_MS;
    if (tx.askedAt && tx.askedAt !== tx.answeredAsk) {
      // An earlier answer without a window still counts for the game: his next question opens the window all by itself. So look first.
      const from = tx.answers ? MESH_TX_ANSWER_MS : 0;
      const age = now - tx.askedAt;
      if (age >= from && age < from + (from ? 2000 : MESH_TX_ANSWER_MS)) {
        tx.answeredAsk = tx.askedAt;
        tx.answers = (tx.answers ?? 0) + 1;
        return true;
      }
    }
    return Math.min(since, now - tx.arrivedAt, now - (tx.askedAt || 0), now - (tx.windowClosedAt || 0)) >= MESH_TX_ASK_ANYWAY_MS;
  },

  // Start the same handoff again after a trade that closed without moving anything.
  async retryMeshTrade(tx, reason) {
    qmTrace(this, "retry", () => ({reason}), tx);
    tx.agreement = null;
    tx.agreedQty = 0;
    tx.tradeSeen = false;
    // A hit closes the window. That is nobody's mistake, and the next try waits for the end of the fight.
    if (!Game.inCombat() || !tx.tradeRetries)
      tx.tradeRetries = (tx.tradeRetries ?? 0) + 1;
    tx.windowClosedAt = Date.now();
    tx.answers = 0;
    tx.stageTag = "";
    tx.stageSince = 0;
    tx.acceptFails = 0;
    tx.acceptAttempts = 0;
    tx.acceptSucceededFor = "";
    tx.lastAcceptClickAt = 0;
    tx.offerVerifiedSig = "";
    tx.agreedBundleSig = "";
    tx.lastBundleSig = "";
    tx.confirmEmptyFallbackLogged = false;
    tx.confirmed = false;
    tx.windowSeen = false;
    tx.panelResets = 0;
    tx.offerFails = 0;
    if (tx.tradeRetries > MESH_TX_MAX_TRADE_RETRIES) {
      await this.abortMeshTransfer(reason, true);
      return;
    }
    tx.phase = "rendezvous";
    tx.lastRequestAt = 0;
    tx.wrongWhat = "";
    if (tx.role === "donor") // in case the two lists differ
      this.sendMeshPacket("TX_READY", { to: tx.peerId, txId: tx.txId, items: (tx.bundle ?? []).map((b) => [b.id, b.actualQty ?? b.qty, b.name]), freeSlots: invFree() });
    this.log(`mesh tx [${tx.role}]: trade with ${tx.peerName} ended without items (${reason}) - trying again (${tx.tradeRetries}/${MESH_TX_MAX_TRADE_RETRIES})`);
  },

  logQm1x1(tx, msg, dedupeKey = null) {
    if (!tx || !(tx.oneByOne || this.isQmTradeOneByOne()))
      return;
    if (dedupeKey) {
      tx._dbg1x1Keys ??= new Set();
      if (tx._dbg1x1Keys.has(dedupeKey))
        return;
      tx._dbg1x1Keys.add(dedupeKey);
    }
    this.log(`[QM-1x1] [${tx.role}] tx=${tx.txId} w/${tx.peerName}: ${msg}`);
  },
  // After every step of the way, failed or not: another floor, more than eight tiles from the last mark, or at least four tiles
  // nearer than ever before is progress, and the count of failures starts again.
  noteTravelProgress(tx, dest) {
    const spot = getTileCoords(localTile());
    if (!spot)
      return;
    const left = planarDist(spot, { ...getTileCoords(dest), level: spot.level });
    if (tx.stuckAt && (tx.stuckAt.level ?? 0) === (spot.level ?? 0) && planarDist(tx.stuckAt, spot) <= 8 && left > tx.stuckBest - 4)
      return;
    Object.assign(tx, { stuckAt: spot, stuckTries: 0, stuckMs: 0, stuckBest: Math.min(left, tx.stuckBest ?? Infinity) });
  },

  async abortMeshTransfer(reason = "aborted", notifyPeer = true) {
    qmTrace(this, "abort", () => ({reason}));
    const tx = this.meshTransfer;
    if (tx && notifyPeer && tx.peerId) {
      this.sendMeshPacket("TX_CANCEL", {
        to: tx.peerId,
        txId: tx.txId,
        reason
      });
    }
    try { if (Trade.active()) await Trade.decline(); } catch (err) { rethrowStop(err); this.recordError("meshTransfer:abortMeshTransfer", err); }
    try {
      if (Bank.isOpen()) {
        await Bank.setNoteMode(false);
        await this.closeBankAndSync();
      }
    } catch (err) { rethrowStop(err); this.recordError("meshTransfer:abortMeshTransfer", err); }
    try { if (Shop.isOpen()) await Shop.close(); } catch (err) { rethrowStop(err); this.recordError("meshTransfer:abortMeshTransfer", err); }

    // A window was open: count again, unless something is hitting us or the bank is not here.
    if (tx?.isQmBundle && !tx.settled && (tx.windowSeen || tx.confirmed || tx.tradeRetries > 0) && !Game.inCombat() && (tx.inPlace || isWithinTile(getTileCoords(tx.bankTile), 8))) {
      if (tx.role === "donor" && !tx.confirmed) // the offered things are still on their way back
        await Execution.delayUntil(() => tx.bundle.every((b) => countHeld(b.itemIds) >= (b.actualQty ?? b.qty)), 5000);
      tx.settled = true;
      await this.recountAfterTrade(tx);
      if (reason !== "peer_offline")
        this.awaitPeerCount(tx);
    }

    const returnToQm = !!(tx?.isQmBundle && this.qmSession);
    if (tx) {
      this.log(`mesh tx [${tx.role}] canceled (${reason}): ${tx.itemName} w/ ${tx.peerName}`);
      if (returnToQm) {
        this.logQm1x1(tx, `aborted (${reason}) — clearing active 1x1 peer`);
        if (reason === "receiver_already_owns_all" && tx.oneByOne && Array.isArray(tx.bundle) && tx.bundle.length > 0) {
          for (const b of tx.bundle)
            this.noteQmOwned(tx.peerId, b.id, b.qty);
        } else {
          this.qmSession.servicedPeers?.add(tx.peerId);
          if (this.qmSession.activeOneByOnePeerId === tx.peerId)
            this.qmSession.activeOneByOnePeerId = null;
          const owned = /receiver_already_owns_all/.test(reason);
          if (reason === "walk_failed" && !tx.inPlace)
            this.noteMeetingFailed(tx.peerName, tx.bankTile, true);
          this.noteQmPeerResult(tx.peerName, owned ? "owned" : MESH_TX_HICCUPS.test(reason) ? "hiccup" : "failed");
        }
      }
    }
    this.meshTransfer = null;
    if (returnToQm) {
      this.activeJob = { type: "mesh_quartermaster" };
      this.mode = "mesh_quartermaster";
      this.qmSession.enRoutePeer = null;
      this.qmSession.standbyJob = null;
      this.qmSession.phase = "distribute";
      this.needsReaudit = false;
      return;
    }
    // The bot gets work at once instead of waiting for him, and that work uses another bank.
    if (tx?.role === "receiver" && reason === "cannot_reach_bank" && !tx.inPlace) {
      this.noteBankRoute({ name: tx.bankName, tile: tx.bankTile }, false, Math.max(3, tx.stuckTries ?? 0));
      this.mesh.qmHoldAfter = Date.now() + MESH_QM_STUCK_PAUSE_MS;
    }
    if (tx?.role === "receiver" && tx.inPlace)
      this.endResupply(`${reason} - getting it myself`);
    if (this.activeJob?.type === "mesh_transfer")
      this.activeJob = null;
    if (this.mode === "mesh_transfer")
      this.mode = "waiting";
    this.deadline = Date.now() + 1500;
    this.needsReaudit = true;
  },

  async sendMeshTradeRequest(playerEntity, fallbackName) {
    const cleanName = cleanUsername(playerEntity?.name ?? fallbackName);
    if (!cleanName) {
      qmTrace(this, "request", () => ({result:"no_name"}));
      return false;
    }
    try {
      const sent = await Trade.request(cleanName);
      qmTrace(this, "request", () => ({result:!!sent}));
      if (sent) return true;
    } catch (err) { rethrowStop(err); qmTrace(this, "request", () => ({result:"exception"})); this.recordError("meshTransfer:sendMeshTradeRequest", err); }
    return false;
  },

  async offerOneBundleEntry(entry, wantQty) {
    if (!Trade.active() || !entry || wantQty <= 0)
      return false;
    if (entry.id === COINS_ID) {
      const qty = Math.min(wantQty, invCoins());
      if (qty <= 0)
        return false;
      try {
        if (await Trade.offer("Coins", qty))
          return true;
      } catch (err) { rethrowStop(err); this.recordError("meshTransfer:offerOneBundleEntry", err); }
      try {
        if (qty >= invCoins() && await Trade.offerAll("Coins"))
          return true;
      } catch (err) { rethrowStop(err); this.recordError("meshTransfer:offerOneBundleEntry", err); }
      return false;
    }

    const invMatch = Inventory.items().find((i) => i && entry.itemIds.includes(i.id));
    if (!invMatch)
      return false;
    const exactName = invMatch.name || entry.name;
    entry.invName = exactName;
    const heldNow = countHeld(entry.itemIds);
    const want = Math.min(wantQty, heldNow);
    const picker = (slotItem) => !!slotItem && entry.itemIds.includes(slotItem.id);

    if (want >= heldNow) {
      try {
        if (await Trade.offerAll(exactName, picker))
          return true;
      } catch (err) { rethrowStop(err); this.recordError("meshTransfer:offerOneBundleEntry", err); }
      try {
        if (await Trade.offerAll(exactName))
          return true;
      } catch (err) { rethrowStop(err); this.recordError("meshTransfer:offerOneBundleEntry", err); }
    }
    try {
      if (await Trade.offer(exactName, want, picker))
        return true;
    } catch (err) { rethrowStop(err); this.recordError("meshTransfer:offerOneBundleEntry", err); }
    try {
      if (await Trade.offer(exactName, want))
        return true;
    } catch (err) { rethrowStop(err); this.recordError("meshTransfer:offerOneBundleEntry", err); }
    this.log(`mesh qm [donor]: offerOneBundleEntry failed for ${exactName} (id=${invMatch.id}, want=${want}, held=${heldNow})`);
    return false;
  },


  trackMeshTradeStage(tx, stageTag, now = Date.now()) {
    if (tx.stageTag !== stageTag) {
      tx.stageTag = stageTag;
      tx.stageSince = now;
      tx.acceptFails = 0;
      tx.acceptAttempts = 0;
      tx.acceptSucceededFor = "";
      tx.lastAcceptClickAt = 0;
    }
    return now - (tx.stageSince ?? now);
  },

  async recoverStalledMeshTrade(tx, reason) {
    const myCount = Trade.myOffer().length;
    const theirCount = Trade.theirOffer().length;
    this.log(
      `mesh tx [${tx.role}] trade stalled (${reason}) on stage=${tx.stageTag || "?"} (offer=${Trade.onOfferScreen()}, confirm=${Trade.onConfirmScreen()}, mine=${myCount}, theirs=${theirCount}, fails=${tx.acceptFails ?? 0})`
    );
    try {
      if (Trade.active())
        await Trade.decline();
    } catch (err) { rethrowStop(err); this.recordError("meshTransfer:recoverStalledMeshTrade", err); }
    await Execution.delayTicks(2);
    if (tx.confirmed) {
      tx.phase = "finish"; // verify any late inventory update before retrying
      return;
    }
    await this.retryMeshTrade(tx, reason);
  },

  // Non-declining, MultiBox-safe Trade.accept() for 25-30 throttled tabs.
  // In rs2b0t, Trade.accept() clicks Accept (server sets "Waiting for other player...") and often returns false
  // if the partner hasn't clicked Accept yet. Never treat a false/timeout return as a decline-worthy failure!
  async safeMeshTradeAccept(tx, stageTag, offerSig = "") {
    const now = Date.now();
    const stageKey = offerSig ? `${stageTag}:${offerSig}` : stageTag;
    const stageElapsed = this.trackMeshTradeStage(tx, stageKey, now);
    if (stageElapsed > MESH_TX_STAGE_STALL_MS) {
      await this.recoverStalledMeshTrade(tx, `${stageTag}_stage_timeout`);
      return false;
    }

    // Already clicked Accept for this exact screen/offer -> wait calmly for peer instead of hammering Accept or declining!
    if (tx.acceptSucceededFor === stageKey && now - (tx.lastAcceptClickAt ?? 0) < MESH_TX_ACCEPT_RECLICK_MS) {
      this.status = `QM [${tx.role}]: waiting for ${tx.peerName} on ${stageTag} screen`;
      await Execution.delayTicks(2);
      return !Trade.active() || (stageTag === "offer" && Trade.onConfirmScreen());
    }

    tx.acceptAttempts = (tx.acceptAttempts ?? 0) + 1;
    tx.lastAcceptClickAt = now;
    const accept = await settleWithin(Trade.accept(), MESH_TX_ACCEPT_TIMEOUT_MS);
    if (accept.error) {
      rethrowStop(accept.error);
      this.recordError("meshTransfer:safeMeshTradeAccept", accept.error);
    }
    const acceptRet = accept.done ? accept.value : "__timeout__";
    qmTrace(this, "accept", () => ({screen:stageTag, result:accept.error ? "exception" : acceptRet, attempt:tx.acceptAttempts}), tx);

    if (accept.done && !accept.error) {
      tx.acceptSucceededFor = stageKey;
      tx.acceptFails = 0;
    } else {
      // Timed out or threw: allow a quicker retry (2s) instead of latching for the full 9s re-click cooldown.
      tx.lastAcceptClickAt = now - Math.max(0, MESH_TX_ACCEPT_RECLICK_MS - 2000);
    }

    if (stageTag === "offer") {
      await Execution.delayUntil(() => !Trade.active() || Trade.onConfirmScreen(), 2500);
      const advanced = !Trade.active() || Trade.onConfirmScreen();
      this.logQm1x1(tx, `Trade.accept() #${tx.acceptAttempts} stage=offer sig=${offerSig || "-"} ret=${String(acceptRet)} -> active=${Trade.active()} offer=${Trade.onOfferScreen()} confirm=${Trade.onConfirmScreen()}`);
      return advanced;
    }

    await Execution.delayUntil(() => !Trade.active(), 4000);
    const closed = !Trade.active();
    this.logQm1x1(tx, `Trade.accept() #${tx.acceptAttempts} stage=confirm sig=${offerSig || "-"} ret=${String(acceptRet)} -> active=${Trade.active()} closed=${closed}`);
    return closed;
  },

  async runMeshTransferJob() {
    qmTraceChange(this, this.meshTransfer, this.meshTransfer?.phase ?? "initial", "transfer", () => ({step:this.meshTransfer?.phase}));
    const tx = this.meshTransfer;
    if (!tx || !tx.isQmBundle || !this.isMeshEnabled()) {
      await this.abortMeshTransfer("disabled_or_missing", !!tx);
      return;
    }
    const now = Date.now();

    if (tx.confirmed && !Trade.active()) {
      tx.phase = "finish";
      await this.finishMeshTransfer(tx);
      return;
    }
    const isMandatoryQmPeer = tx.role === "receiver";
    // The Quartermaster must not eat the food he is delivering
    if (!tx.windowSeen && !Trade.active() && Skills.hpFraction() < 0.70 && (tx.phase !== "travel" || isMandatoryQmPeer || !tx.bundle.some((b) => FOOD_RANK.has(lcName(b.name))))) {
      const bite = this.heldFood();
      if (bite) {
        this.status = `QM [${tx.role}]: eating ${bite.name} while completing Quartermaster task`;
        await bite.interact("Eat");
        await Execution.delayTicks(2);
      }
    }
    if (!tx.confirmed) {
      const extraMs = Trade.active() || (tx.windowSeen && tx.agreement) ? MESH_TX_OPEN_TRADE_EXTRA_MS : 0;
      if (now - tx.startedAt > MESH_QM_TOTAL_TIMEOUT_MS + extraMs) {
        await this.abortMeshTransfer("total_timeout", true);
        return;
      }
      if (tx.arrivedAt > 0 && now - tx.arrivedAt > (isKaramjaTile(tx.bankTile) ? MESH_QM_KARAMJA_MAX_MS : MESH_QM_HANDOFF_MAX_MS) + extraMs) {
        if (isMandatoryQmPeer)
          this.log(`mesh qm [receiver]: no delivery from ${tx.peerName} in 5 minutes - getting the items myself`);
        await this.abortMeshTransfer("handoff_timeout", true);
        return;
      }
      if (!Trade.active() && this.hasQmPeerMovedOn(tx, now)) {
        await this.abortMeshTransfer("peer_moved_on", true);
        return;
      }
    }
    const fighting = Game.inCombat();
    if (!fighting)
      tx.fightSince = 0;
    else
      tx.fightSince ||= now;
    if (isMandatoryQmPeer && tx.inPlace && !tx.confirmed && fighting && (Skills.hpFraction() < 0.4 || now - tx.fightSince > MESH_TX_SPOT_FIGHT_MS)) {
      await this.abortMeshTransfer("spot_not_safe", true);
      return;
    }
    const bankTile = tx.bankTile instanceof Tile
      ? tx.bankTile
      : new Tile(tx.bankTile.x, tx.bankTile.z, tx.bankTile.level ?? 0);

    // Low health alone stops nobody at the bank: a trade does no harm. In a fight it is different. A bot on its way isn't scared
    // off by one; the Quartermaster at the bank is, when it takes too long.
    const low = Skills.hpFraction() < 0.30;
    const atMeeting = tx.phase === "rendezvous" || tx.phase === "trade";
    if (!tx.confirmed && !Trade.active()) {
      if (low && fighting && tx.phase !== "travel" && !this.heldFood() && await this.fetchTradeFood(tx, tx.phase === "prep_bank" && tx.prepBank ? tx.prepBank.tile : bankTile))
        return;
      if (!isMandatoryQmPeer && fighting && tx.phase !== "travel" && (low || now - tx.fightSince > MESH_TX_FIGHT_MAX_MS)) {
        await this.abortMeshTransfer("combat_or_low_hp", true);
        return;
      }
      if (isMandatoryQmPeer && low && !fighting && !atMeeting && !this.heldFood() && !isWithinTile(bankTile, 8)) {
        this.status = `QM [receiver]: regenerating HP before continuing to ${tx.bankName}`;
        await Execution.delayTicks(5);
        return;
      }
      if (fighting && (atMeeting || (!isMandatoryQmPeer && tx.phase !== "travel"))) { // every hit would close the trade again
        this.status = "QM: waiting for the fight to end";
        await Execution.delayTicks(1);
        return;
      }
      if (atMeeting && await this.closeMessageBox())
        return;
    }
    // Extended MultiBox grace window on missing peer heartbeat (90s for QM receiver, 60s for QM donor)
    const missingGraceMs = isMandatoryQmPeer ? 90000 : 60000;
    if (!this.mesh.peers.has(tx.peerId)) {
      tx.peerMissingSince ||= now;
      if (now - tx.peerMissingSince > missingGraceMs) {
        await this.abortMeshTransfer("peer_offline", false);
        return;
      }
    } else {
      tx.peerMissingSince = 0;
    }

    // ---- Phase 1: Walk to rendezvous bank & prepare inventory -----------------------------------
    // A delivery on the spot is packed at the bank nearest to the Quartermaster, then carried over
    const prepTile = tx.prepBank?.tile ?? bankTile;
    const prepName = tx.prepBank?.name ?? tx.bankName;
    if (tx.phase === "prep_bank") {
      if (Trade.active()) {
        await Trade.decline();
        await Execution.delayTicks(1);
      }
      if (!isWithinTile(prepTile, 6)) {
        const walkedFrom = Date.now();
        const navState = await this.stepTravelToMeet(prepTile, prepName, 5);
        if (isMandatoryQmPeer)
          this.noteTravelProgress(tx, prepTile);
        if (navState === "failed") {
          tx.walkFails = (tx.walkFails ?? 0) + 1;
          if (isMandatoryQmPeer) {
            // No step nearer in twelve tries, or in three minutes: say so, instead of holding him up for a quarter of an hour
            tx.stuckMs += Date.now() - walkedFrom; // only the failed walks themselves, not a fight or a talk in between
            if (++tx.stuckTries >= MESH_QM_STUCK_TRIES || (tx.stuckTries > 1 && tx.stuckMs >= MESH_QM_STUCK_MS)) {
              await this.abortMeshTransfer("cannot_reach_bank", true);
              return;
            }
            if (tx.walkFails >= 4) {
              this.log(`mesh qm [receiver]: travel hiccup toward ${prepName} — recovering & continuing (mandatory QM task)`);
              await this.disembarkShipIfNeeded();
              await this.descendUpperFloorIfNeeded(prepTile, true);
              if (planarDist(localTile(), prepTile) <= 10)
                await walkNear(prepTile, 2);
              tx.walkFails = 0;
            }
          } else if (tx.walkFails >= 8) {
            await this.abortMeshTransfer("walk_failed", true);
          }
        } else {
          tx.walkFails = 0;
          if (!isWithinTile(prepTile, 6) && planarDist(localTile(), prepTile) <= 10)
            await walkNear(prepTile, 2);
        }
        return;
      }

      // Quartermaster Donor waits for receiver's live Seers' bank scan (QM_READY) BEFORE withdrawing!
      if (tx.role === "donor" && tx.awaitingLiveScan) {
        this.status = `QM: waiting for ${tx.peerName} to arrive & scan bank at ${prepName}`;
        await Execution.delayTicks(2);
        return;
      }

      if (tx.role === "receiver" && !tx.collect && (!this.questMap || this.questMap.size === 0)) {
        try {
          this.questMap = await this.readQuestLog();
          this.lastQuestReadAt = Date.now();
        } catch (err) { rethrowStop(err); this.recordError("meshTransfer:runMeshTransferJob", err); }
      }

      this.status = `mesh tx (${tx.role}): prepping ${tx.itemName} at ${prepName}`;
      if (!Bank.isOpen() && !await Banking.open({ log: (m) => this.log(m) })) {
        tx.bankFails = (tx.bankFails ?? 0) + 1;
        if (isMandatoryQmPeer) {
          if (tx.bankFails >= 4) {
            try { if (Shop.isOpen()) await Shop.close(); } catch (err) { rethrowStop(err); this.recordError("meshTransfer:runMeshTransferJob", err); }
            try { if (ChatDialog.canContinue()) await ChatDialog.continue(); } catch (err) { rethrowStop(err); this.recordError("meshTransfer:runMeshTransferJob", err); }
            await walkNear(prepTile, 2);
            tx.bankFails = 0;
          }
        } else if (tx.bankFails >= 5) {
          await this.abortMeshTransfer("bank_open_failed", true);
        }
        await Execution.delayTicks(3);
        return;
      }
      tx.bankFails = 0;
      if (!await Bank.waitReady(6000, (m) => this.log(m))) {
        await Execution.delayTicks(2);
        return;
      }

      if (tx.collect && tx.role === "receiver") {
        // The Quartermaster takes things in: an empty pack is all he needs
        await safeDepositAllExcept([]);
        await this.closeBankAndSync();
        for (const b of tx.bundle)
          b.preHeld = countHeld(b.itemIds);
        tx.phase = "rendezvous";
        tx.arrivedAt ||= Date.now();
        this.sendMeshPacket("TX_READY", { to: tx.peerId, txId: tx.txId, items: tx.bundle.map((b) => [b.id, b.actualQty, b.name]), freeSlots: invFree() });
        return;
      }

      // --- QUARTERMASTER MULTI-ITEM BUNDLE PREP ---
      if (tx.role === "receiver") {
        this.captureOpenBankSnapshot(); // the Quartermaster plans the next deliveries by it
        const needSlots = Math.min(24, tx.bundle.reduce((s, b) => s + qmBundleEntrySlots(b.id, b.qty), 0));
        if (invFree() < needSlots) {
          await safeDepositAllExcept(this.keepNamesInPack(false));
          if (invFree() < needSlots)
            await safeDepositAllExcept([]);
        }
        const slotsNow = invFree();
        await this.closeBankAndSync();

        if (slotsNow < 1) {
          await this.abortMeshTransfer("receiver_no_slots", true);
          return;
        }

        const fitting = [];
        let remSlots = slotsNow;
        for (const b of tx.bundle) {
          if (remSlots <= 0)
            break;
          const reqSlots = qmBundleEntrySlots(b.id, b.qty);
          if (reqSlots <= remSlots) {
            fitting.push(b);
            remSlots -= reqSlots;
          } else if (!isMeshTransferStackable(b.id) && !noteOf(b.id) && b.qty > 1) {
            fitting.push({ ...b, qty: remSlots, actualQty: remSlots });
            remSlots = 0;
          }
        }
        if (fitting.length === 0) {
          await this.abortMeshTransfer("receiver_no_slots", true);
          return;
        }

        tx.bundle = fitting;
        for (const b of tx.bundle)
          b.preHeld = countHeld(b.itemIds);
        tx.itemId = tx.bundle[0].id;
        tx.itemName = tx.bundle.length === 1 ? fmtBundleItemLabel(tx.bundle[0]) : `${tx.bundle.length} supply items`;
        tx.qty = tx.bundle.reduce((s, b) => s + b.qty, 0);
        tx.actualQty = tx.qty;
        tx.donorBundleSynced = false; // take his list again if this is a second visit to the bank
        tx.phase = "rendezvous";
        tx.arrivedAt ||= Date.now();

        this.sendMeshPacket("QM_READY", {
          to: tx.peerId,
          txId: tx.txId,
          items: tx.bundle.map((b) => [b.id, b.qty, b.name]),
          freeSlots: slotsNow
        });
        this.log(`mesh qm [receiver]: ready for ${tx.bundle.length} item(s) [${tx.bundle.map(fmtBundleItemLabel).join(", ")}] — awaiting ${tx.peerName}`);
        return;
      }

      // Quartermaster Donor: withdraw ONLY the receiver's bank-verified items (keeping QM's own copy!)
      // Multi-qty notable quest items (e.g. Rune essence, Planks, Rubies) are withdrawn as bank notes (1 slot)!
      await safeDepositAllExcept([]);
      if (tx.collect)
        this.captureOpenBankSnapshot(); // what we can spare goes by the bank as it is now
      const withdrawn = [];
      let peerRemSlots = Math.max(1, tx.peerFreeSlots || 20);
      for (const b of tx.bundle) {
        if (peerRemSlots < 1 || invFree() < 1)
          break;
        const spare = tx.collect ? this.meshSurplusOf(b.id) : this.qmSpareBankCount(b.id, true);
        if (spare < 1)
          continue;

        const stackable = isMeshTransferStackable(b.id);
        const notable = !stackable && noteOf(b.id) > 0;
        const wantQty = Math.min(Math.max(1, b.qty || 1), spare);
        const wantNote = notable && wantQty > 1 && !tx.inPlace; // notes are no use without a bank
        const draw = (stackable || wantNote)
          ? wantQty
          : Math.min(wantQty, invFree(), peerRemSlots);
        if (draw <= 0)
          continue;

        const preBefore = countHeld(b.itemIds);
        let ok = false;
        if (wantNote) {
          try {
            await Bank.setNoteMode(true);
            await Execution.delayTicks(1);
            await Bank.withdrawXById(b.id, draw, noteOf(b.id));
            await Execution.delayUntil(() => countHeld(b.itemIds) > preBefore, 3000);
            ok = countHeld(b.itemIds) > preBefore;
          } catch (err) { rethrowStop(err); this.recordError("meshTransfer:runMeshTransferJob", err); }
          try { await Bank.setNoteMode(false); } catch (err) { rethrowStop(err); this.recordError("meshTransfer:runMeshTransferJob", err); }
        }
        if (!ok) {
          const unnotedDraw = stackable ? draw : Math.min(draw, invFree(), peerRemSlots);
          if (unnotedDraw > 0)
            ok = await safeWithdrawById(b.id, unnotedDraw);
        }

        const afterHeld = countHeld(b.itemIds);
        const got = Math.max(0, afterHeld - preBefore);
        if (ok && got > 0) {
          const actualNoted = notable && invCountById(noteOf(b.id)) > 0;
          const slotsUsed = (stackable || actualNoted) ? 1 : got;
          peerRemSlots = Math.max(0, peerRemSlots - slotsUsed);
          withdrawn.push({
            ...b,
            actualQty: Math.min(draw, got),
            noted: actualNoted,
            preHeld: afterHeld
          });
        }
      }
      try { await Bank.setNoteMode(false); } catch (err) { rethrowStop(err); this.recordError("meshTransfer:runMeshTransferJob", err); }
      if (tx.inPlace && isKaramjaTile(bankTile) && withdrawn.length > 0)
        await safeWithdrawById(COINS_ID, MESH_QM_OWN_FARE); // there and back
      await this.closeBankAndSync();

      if (withdrawn.length === 0) {
        await this.abortMeshTransfer("qm_nothing_to_withdraw", true);
        return;
      }
      if (tx.collect)
        tx.peerReady = true; // he waits at the bank already

      tx.bundle = withdrawn;
      tx.itemId = withdrawn[0].id;
      tx.itemName = withdrawn.length === 1 ? fmtBundleItemLabel(withdrawn[0]) : `${withdrawn.length} supply items`;
      tx.qty = withdrawn.reduce((s, b) => s + b.actualQty, 0);
      tx.actualQty = tx.qty;
      if (tx.inPlace)
        tx.phase = "travel";
      else
        tx.arrivedAt ||= Date.now();
      if (!tx.inPlace)
        tx.phase = "rendezvous";
      this.sendMeshPacket("TX_READY", {
        to: tx.peerId,
        txId: tx.txId,
        items: withdrawn.map((b) => [b.id, b.actualQty, b.name]),
        freeSlots: invFree()
      });
      this.log(`mesh qm [donor]: withdrew ${withdrawn.length} item(s) [${withdrawn.map(fmtBundleItemLabel).join(", ")}] for ${tx.peerName}`);
      return;
    }

    // ---- Delivery on the spot: carry it to the waiting bot --------------------------------------
    if (tx.phase === "travel") {
      const from = localTile();
      const state = await this.stepTravelToMeet(bankTile, tx.bankName, 3);
      if (state === "arrived") {
        for (const b of tx.bundle)
          b.preHeld = countHeld(b.itemIds); // boats and food on the way must not look like a delivery
        tx.phase = "rendezvous";
        tx.arrivedAt = Date.now();
        return;
      }
      tx.walkFails = state === "failed" && from && planarDist(from, localTile() ?? from) < 4 ? (tx.walkFails ?? 0) + 1 : 0;
      if (tx.walkFails >= 4)
        await this.abortMeshTransfer("cannot_reach_bot", true);
      return;
    }

    // ---- Phase 2 & 3: Rendezvous & Zero-Trust Verified Trade Execution --------------------------
    if (tx.phase === "rendezvous" || tx.phase === "trade") {
      if (Trade.active()) {
        // The server names the partner on the offer screen only. The confirm screen after an offer we checked and accepted belongs
        // to that same partner, and what is on it is checked again.
        const partnerLabel = Trade.partner() || (tx.windowSeen && tx.agreement && Trade.onConfirmScreen() ? tx.peerName : null);
        if (!partnerLabel) {
          tx.partnerWaitSince ??= now;
          if (now - tx.partnerWaitSince > 12000) {
            await Trade.decline();
            tx.partnerWaitSince = undefined;
          }
          await Execution.delayTicks(1);
          return;
        }
        if (normalizeName(partnerLabel) !== normalizeName(tx.peerName)) {
          if (!await this.isStillWrong(tx, "partner"))
            return;
          this.log(`mesh tx: declining unrelated trade from ${partnerLabel} (waiting for ${tx.peerName})`);
          await Trade.decline();
          await Execution.delayTicks(1);
          return;
        }
        tx.partnerWaitSince = undefined;
        if (await this.isOfferStillOut(tx, now))
          return;
        if (!tx.windowSeen && Trade.onOfferScreen()) {
          // Travel, eating and earlier canceled attempts can change the baseline.
          for (const b of tx.bundle)
            b.preHeld = countHeld(b.itemIds);
        }
        tx.phase = "trade";
        tx.windowSeen = true;
        tx.tradeSeen = true;
        await this.handleMeshBundleTrade(tx);
        return;
      }

      if (tx.confirmed) {
        tx.phase = "finish";
        await this.finishMeshTransfer(tx);
        return;
      }
      if (tx.windowSeen) {
        // Once both have accepted, the offer screen is gone for a moment before the confirm screen opens. That is no canceled
        // trade: taking it for one forgot the agreement, and the confirm screen was then refused as a mismatch.
        if (tx.agreement && !tx.confirmed && await Execution.delayUntil(() => Trade.active(), TRADE_SCREEN_GAP_MS))
          return;
        // Closed on the offer screen: canceled, logged out, walked away, or the server found a full pack
        await Execution.delayTicks(2); // canceled offers return to the pack asynchronously
        if (this.meshTransfer === tx)
          await this.retryMeshTrade(tx, "trade_closed");
        return;
      }
      if (tx.role === "receiver" && invFree() < Math.min(24, (tx.bundle ?? []).reduce((s, b) => s + (tx.inPlace && !isMeshTransferStackable(b.id) ? b.qty : qmBundleEntrySlots(b.id, b.qty)), 0))) {
        if (tx.inPlace) {
          await this.abortMeshTransfer("receiver_no_slots", true);
          return;
        }
        this.log("mesh qm [receiver]: pack filled up while waiting - back to the bank first");
        tx.phase = "prep_bank";
        return;
      }

      if (!isWithinTile(bankTile, 5)) {
        this.status = `mesh tx (${tx.role}): returning to ${tx.bankName}`;
        await this.safeWalkNear(bankTile, 2, tx.bankName);
        return;
      }

      if (!tx.peerReady) {
        // Periodically re-transmit QM_READY / TX_READY while waiting so dropped/throttled packets never stall a Seers' trade!
        if (now - (tx.lastReadySentAt ?? tx.arrivedAt ?? 0) >= MESH_READY_RETRY_MS) {
          tx.lastReadySentAt = now;
          if (tx.role === "receiver") {
            this.sendMeshPacket("QM_READY", {
              to: tx.peerId,
              txId: tx.txId,
              items: (tx.bundle ?? []).map((b) => [b.id, b.qty, b.name]),
              freeSlots: invFree()
            });
          } else {
            this.sendMeshPacket("TX_READY", {
              to: tx.peerId,
              txId: tx.txId,
              items: (tx.bundle ?? []).map((b) => [b.id, b.actualQty ?? b.qty, b.name]),
              freeSlots: invFree()
            });
          }
        }
        this.status = `mesh tx (${tx.role}): waiting for ${tx.peerName} at ${tx.bankName}`;
        await Execution.delayTicks(2);
        return;
      }

      if (tx.collect && tx.role === "donor" && now - (tx.lastReadySentAt ?? tx.arrivedAt ?? 0) >= MESH_READY_RETRY_MS) {
        tx.lastReadySentAt = now;
        this.sendMeshPacket("TX_READY", {
          to: tx.peerId,
          txId: tx.txId,
          items: (tx.bundle ?? []).map((b) => [b.id, b.actualQty ?? b.qty, b.name]),
          freeSlots: invFree()
        });
      }

      if (await this.isOfferStillOut(tx, now))
        return;

      const peerEntity = findNearbyPlayer(tx.peerName, 14);
      if (!peerEntity) {
        this.status = `mesh tx (${tx.role}): scanning for ${tx.peerName} at ${tx.bankName}`;
        await Execution.delayTicks(2);
        return;
      }

      if (Bank.isOpen()) {
        await Bank.close();
        await Execution.delayTicks(1);
        return;
      }
      if (Shop.isOpen()) {
        await Shop.close();
        await Execution.delayTicks(1);
        return;
      }

      if (this.mayRequestTrade(tx, now)) {
        tx.lastRequestAt = now;
        this.status = `mesh tx (${tx.role}): trading ${tx.peerName} (${tx.itemName})`;
        if (!await this.sendMeshTradeRequest(peerEntity, tx.peerName)) { // no click was sent: again in a moment
          tx.answeredAsk = 0;
          tx.answers = Math.max(0, (tx.answers ?? 0) - 1);
          tx.lastRequestAt = now - MESH_TX_ASK_MS + 2000;
        } else if (tx.role === "donor") {
          this.sendMeshPacket("TX_ASK", { to: tx.peerId, txId: tx.txId });
        }
      }
      await Execution.delayTicks(2);
      return;
    }

    // ---- Phase 4: Finalize & bank received supplies ---------------------------------------------
    if (tx.phase === "finish") {
      await this.finishMeshTransfer(tx);
    }
  },

  // ---- Multi-Item Bundle Zero-Trust Trade Handler (Quartermaster Gear & Tools) ----------------
  async handleMeshBundleTrade(tx) {
    const observedOffer = Trade.onOfferScreen();
    qmTraceChange(this, tx, observedOffer ? "offer" : "other", "screen", () => ({
      screen: observedOffer ? "offer" : Trade.onConfirmScreen() ? "confirm" : "closed"
    }));
    const now = Date.now();
    const bundle = tx.bundle ?? [];

    if (observedOffer) {
      tx.confirmed = false;
      tx.agreement = null;
      tx.offerVerifiedSig = "";
      tx.agreedBundleSig = "";
    }
    if (tx.role === "donor") {
      if (Trade.onOfferScreen()) {
        const theirItems = filterRealTradeItems(Trade.theirOffer());
        if (theirItems.length > 0) {
          if (!await this.isStillWrong(tx, "counter"))
            return;
          this.log(`mesh qm [donor]: unexpected counter-offer from ${tx.peerName}: [${fmtTradePanelDebug(theirItems)}]`);
          await this.recoverStalledMeshTrade(tx, "unexpected_counter_offer");
          return;
        }
        const check = inspectBundlePanel(Trade.myOffer(), bundle);
        if (check.foreign || check.overQty) {
          if (!await this.isStillWrong(tx, "mine"))
            return;
          this.log(`mesh qm [donor]: panel mismatch (foreign=${check.foreign}, over=${check.overQty}, mine=[${fmtTradePanelDebug(Trade.myOffer())}]) — removing all`);
          tx.panelResets = (tx.panelResets ?? 0) + 1;
          if (tx.panelResets > MESH_TX_MAX_PANEL_RESETS) {
            await this.recoverStalledMeshTrade(tx, "offer_keeps_changing");
            return;
          }
          await Trade.removeAll();
          tx.offerVerifiedSig = "";
          tx.acceptSucceededFor = "";
          await Execution.delayTicks(2);
          return;
        }
        tx.wrongWhat = "";
        if (!check.allMatched) {
          const nextEntry = bundle.find((b) => (check.counts.get(b.id) ?? 0) < (b.actualQty ?? b.qty));
          if (nextEntry) {
            const rem = (nextEntry.actualQty ?? nextEntry.qty) - (check.counts.get(nextEntry.id) ?? 0);
            const beforeTotal = check.totalQty;
            this.status = `QM [donor]: offering ${nextEntry.name} (${beforeTotal}/${tx.actualQty})`;
            const ok = await this.offerOneBundleEntry(nextEntry, rem);
            if (ok) {
              tx.offerFails = 0;
              await Execution.delayUntil(
                () => !Trade.active() || !Trade.onOfferScreen() || inspectBundlePanel(Trade.myOffer(), bundle).totalQty > beforeTotal,
                2500
              );
            } else {
              tx.offerFails = (tx.offerFails ?? 0) + 1;
              if (tx.offerFails >= 6) {
                this.log(`mesh qm [donor]: failed offering ${nextEntry.name} 6x (mine=[${fmtTradePanelDebug(Trade.myOffer())}]) — starting the trade again`);
                await this.recoverStalledMeshTrade(tx, "bundle_offer_failed");
                return;
              }
              await Execution.delayTicks(2);
            }
            return;
          }
        }
        const offerSig = buildBundleCheckSig(check.counts);
        tx.agreement = this.meshAgreement(bundle, check.counts);
        if (!tx.agreement)
          return await this.abortMeshTransfer("ambiguous_offer", true);
        tx.offerVerifiedSig = offerSig;
        this.logQm1x1(tx, `offer screen ready: mine=[${fmtTradePanelDebug(Trade.myOffer())}] theirs=[${fmtTradePanelDebug(theirItems)}] expected=[${bundle.map(fmtBundleItemLabel).join(", ")}] sig=${offerSig}`, `donor_offer:${offerSig}`);
        this.status = `QM [donor]: accepting bundle (${bundle.length} items)`;
        await this.safeMeshTradeAccept(tx, "offer", offerSig);
        return;
      }

      if (Trade.onConfirmScreen()) {
        if (typeof reader?.tradeConfirmReady === "function" && !reader.tradeConfirmReady()) {
          if (this.trackMeshTradeStage(tx, "confirm_wait", now) > MESH_TX_STAGE_STALL_MS) {
            await this.recoverStalledMeshTrade(tx, "bundle_confirm_not_ready");
            return;
          }
          await Execution.delayTicks(1);
          return;
        }
        const screen = typeof reader?.tradeConfirmOffers === "function"
          ? reader.tradeConfirmOffers()
          : { mine: Trade.myOffer(), theirs: Trade.theirOffer() };
        const screenMine = filterRealTradeItems(screen?.mine);
        const screenTheirs = filterRealTradeItems(screen?.theirs);
        const confirmEmptyFallback = screenMine.length === 0 && screenTheirs.length === 0 && !!tx.offerVerifiedSig;

        if (confirmEmptyFallback) {
          if (!tx.confirmEmptyFallbackLogged) {
            tx.confirmEmptyFallbackLogged = true;
            this.log(`mesh qm [donor]: confirm screen panel empty on interface 3443 — using verified offer snapshot (${tx.offerVerifiedSig})`);
          }
        } else {
          const check = inspectBundlePanel(screenMine, bundle);
          if (screenTheirs.length > 0 || check.foreign || check.overQty || !check.allMatched) {
            if (!await this.isStillWrong(tx, "confirm"))
              return;
            this.log(
              `mesh qm [donor] confirm mismatch w/ ${tx.peerName}: mine=[${fmtTradePanelDebug(screenMine)}] theirs=[${fmtTradePanelDebug(screenTheirs)}] expected=[${bundle.map(fmtBundleItemLabel).join(", ")}] (foreign=${check.foreign}, over=${check.overQty}, allMatched=${check.allMatched})`
            );
            await this.recoverStalledMeshTrade(tx, "bundle_confirm_mismatch");
            return;
          }
        }
        if (!tx.agreement || !tx.offerVerifiedSig)
          return await this.recoverStalledMeshTrade(tx, "missing_verified_offer");
        if (this.openLedger?.(tx) === false)
          return await this.abortMeshTransfer("storage_refused", true);
        tx.confirmed = true;
        this.logQm1x1(tx, `confirm screen match: mine=[${fmtTradePanelDebug(screenMine)}] theirs=[${fmtTradePanelDebug(screenTheirs)}] expected=[${bundle.map(fmtBundleItemLabel).join(", ")}] emptyFallback=${confirmEmptyFallback}`, `donor_confirm:${tx.offerVerifiedSig}`);
        this.status = `QM [donor]: confirming ${bundle.length} items`;
        if (await this.safeMeshTradeAccept(tx, "confirm", tx.offerVerifiedSig) && !Trade.active()) {
          tx.phase = "finish";
          await this.finishMeshTransfer(tx);
        }
        return;
      }
      return;
    }

    // --- RECEIVER BUNDLE FLOW ---
    if (Trade.onOfferScreen()) {
      if (filterRealTradeItems(Trade.myOffer()).length > 0) {
        await Trade.removeAll();
        await Execution.delayTicks(2);
        return;
      }
      const theirItems = filterRealTradeItems(Trade.theirOffer());
      const check = inspectBundlePanel(theirItems, bundle);
      if (check.foreign || check.overQty) {
        if (!await this.isStillWrong(tx, "theirs"))
          return;
        this.log(`mesh qm [receiver] ALERT: unexpected item/qty in trade from ${tx.peerName} (theirs=[${fmtTradePanelDebug(theirItems)}], expected=[${bundle.map(fmtBundleItemLabel).join(", ")}]); declining`);
        await this.recoverStalledMeshTrade(tx, "bundle_wrong_item");
        return;
      }
      tx.wrongWhat = "";
      const sig = buildBundleCheckSig(check.counts);
      if (!check.allMatched && this.trackMeshTradeStage(tx, `offer_wait:${sig}`, now) > MESH_TX_STAGE_STALL_MS) {
        await this.recoverStalledMeshTrade(tx, "offer_not_filled");
        return;
      }
      if (check.totalQty > 0 && this.tradeSlotsNeeded(theirItems) > invFree()) {
        this.log(`mesh qm [receiver]: no room for ${theirItems.length} item(s) with ${invFree()} free slot(s) - banking first`);
        if (tx.inPlace) {
          await this.abortMeshTransfer("receiver_no_slots", true);
          return;
        }
        await Trade.decline();
        await this.retryMeshTrade(tx, "receiver_no_slots");
        if (this.meshTransfer === tx)
          tx.phase = "prep_bank";
        return;
      }
      if (check.totalQty <= 0) {
        tx.lastBundleSig = "";
        this.status = `QM [receiver]: waiting for ${tx.peerName} to offer gear/tools`;
        await Execution.delayTicks(2);
        return;
      }
      if (sig !== tx.lastBundleSig) {
        tx.lastBundleSig = sig;
        tx.offerStableSince = now;
        tx.agreedBundleSig = "";
        tx.acceptSucceededFor = "";
      }
      // Only accept a partial offer if the donor leaves it unchanged for 12 seconds.
      const waitMs = check.allMatched ? MESH_TX_OFFER_STABLE_MS : MESH_TX_PARTIAL_FALLBACK_MS;
      if (now - (tx.offerStableSince ?? now) < waitMs) {
        this.status = check.allMatched
          ? `QM [receiver]: verifying complete bundle (${check.totalQty}/${tx.actualQty}) from ${tx.peerName}`
          : `QM [receiver]: waiting for ${tx.peerName} to finish offering (${check.totalQty}/${tx.actualQty})`;
        await Execution.delayTicks(1);
        return;
      }
      tx.agreement = this.meshAgreement(bundle, check.counts);
      if (!tx.agreement)
        return await this.abortMeshTransfer("ambiguous_offer", true);
      tx.agreedBundleSig = sig;
      tx.agreedQty = check.totalQty;
      this.logQm1x1(tx, `offer screen matched: theirs=[${fmtTradePanelDebug(theirItems)}] expected=[${bundle.map(fmtBundleItemLabel).join(", ")}] allMatched=${check.allMatched} sig=${sig}`, `recv_offer:${sig}`);
      this.status = `QM [receiver]: accepting ${check.totalQty} item(s)`;
      await this.safeMeshTradeAccept(tx, "offer", sig);
      return;
    }

    if (Trade.onConfirmScreen()) {
      if (typeof reader?.tradeConfirmReady === "function" && !reader.tradeConfirmReady()) {
        if (this.trackMeshTradeStage(tx, "confirm_wait", now) > MESH_TX_STAGE_STALL_MS) {
          await this.recoverStalledMeshTrade(tx, "bundle_receiver_confirm_not_ready");
          return;
        }
        await Execution.delayTicks(1);
        return;
      }
      const screen = typeof reader?.tradeConfirmOffers === "function"
        ? reader.tradeConfirmOffers()
        : { mine: Trade.myOffer(), theirs: Trade.theirOffer() };
      const screenMine = filterRealTradeItems(screen?.mine);
      const screenTheirs = filterRealTradeItems(screen?.theirs);
      const confirmEmptyFallback = screenMine.length === 0 && screenTheirs.length === 0 && !!tx.agreedBundleSig;

      if (confirmEmptyFallback) {
        if (!tx.confirmEmptyFallbackLogged) {
          tx.confirmEmptyFallbackLogged = true;
          this.log(`mesh qm [receiver]: confirm screen panel empty on interface 3443 — using verified offer snapshot (${tx.agreedBundleSig})`);
        }
      } else {
        const check = inspectBundlePanel(screenTheirs, bundle);
        const sig = buildBundleCheckSig(check.counts);
        if (screenMine.length > 0 || check.foreign || check.overQty || !tx.agreedBundleSig || sig !== tx.agreedBundleSig) {
          if (!await this.isStillWrong(tx, "confirm"))
            return;
          this.log(
            `mesh qm [receiver] confirm mismatch w/ ${tx.peerName}: mine=[${fmtTradePanelDebug(screenMine)}] theirs=[${fmtTradePanelDebug(screenTheirs)}] agreed=${tx.agreedBundleSig || "none"} got=${sig} (foreign=${check.foreign}, over=${check.overQty})`
          );
          await this.recoverStalledMeshTrade(tx, "bundle_receiver_confirm_mismatch");
          return;
        }
      }
      if (!tx.agreement || !tx.agreedBundleSig)
        return await this.recoverStalledMeshTrade(tx, "missing_verified_offer");
      if (this.openLedger?.(tx) === false)
        return await this.abortMeshTransfer("storage_refused", true);
      tx.confirmed = true;
      this.logQm1x1(tx, `confirm screen match: mine=[${fmtTradePanelDebug(screenMine)}] theirs=[${fmtTradePanelDebug(screenTheirs)}] agreed=${tx.agreedBundleSig || "none"} emptyFallback=${confirmEmptyFallback}`, `recv_confirm:${tx.agreedBundleSig}`);
      this.status = `QM [receiver]: confirming ${tx.agreedQty} item(s)`;
      if (await this.safeMeshTradeAccept(tx, "confirm", tx.agreedBundleSig) && !Trade.active()) {
        tx.phase = "finish";
        await this.finishMeshTransfer(tx);
      }
    }
  },


  async finishMeshTransfer(tx) {
    if (this.meshTransfer !== tx || tx.settling || tx.settled || Trade.active())
      return;
    if (!tx.tradeSeen || !tx.confirmed || !tx.agreement?.length)
      return await this.abortMeshTransfer("unverified_settlement", true);

    // The window closes on success AND cancellation. Allow delayed updates.
    // Canceled is a pack that is as before for a while, also when the offered things came back late. In doubt the other bot's own
    // record helps, so that both come to the same result. What stays unclear requires a fresh audit.
    tx.settling = true;
    qmTrace(this, "settling", undefined, tx);
    let consecutive = 0;
    let calm = 0;
    let canceled = false;
    try {
      const maxTicks = MESH_TX_SETTLE_TICKS + MESH_TX_SETTLE_EXTRA_TICKS;
      for (let tick = 1; tick <= maxTicks; tick++) {
        await Execution.delayTicks(1);
        if (this.meshTransfer !== tx)
          return;
        if (Trade.active())
          break;
        const state = this.meshSettlementState(tx);
        qmTrace(this, "sample", () => ({tick,state}), tx);
        calm = state === "unchanged" ? calm + 1 : 0;
        consecutive = state === "exact" ? consecutive + 1 : 0;
        // Offered items temporarily disappear from the donor pack even on cancel.
        // Give the full observation window for returns before crediting the donor.
        if (tick < (tx.role === "donor" ? MESH_TX_SETTLE_TICKS : 4))
          continue;
        const last = tick === maxTicks;
        const theirs = this.peerTradeVerdict(tx);
        if (consecutive >= 2 && (tx.role === "receiver" || theirs === "traded" || theirs === "" || (theirs === "unknown" && (tx.collect || last)))) {
          tx.settled = true;
          break;
        }
        if (tick >= MESH_TX_SETTLE_TICKS && calm >= MESH_TX_CALM_TICKS && theirs !== "traded") {
          canceled = true;
          break;
        }
      }
      if (!tx.settled) {
        if (canceled && !Trade.active()) {
          this.closeLedger?.(tx.txId, "canceled");
          return await this.retryMeshTrade(tx, "declined_on_confirm");
        }
        this.markLedgerUncertain?.(tx);
        qmTrace(this, "uncertain", () => ({reason:"inventory_mismatch_after_confirm"}), tx);
        await this.abortMeshTransfer("inventory_mismatch_after_confirm", true);
        if (this.qmSession)
          await this.finishQuartermasterSession("unresolved_trade");
        this.forceBankAudit = true;
        this.needsReaudit = true;
        return;
      }
    } finally {
      tx.settling = false;
    }
    try {
      qmTrace(this, "verified", () => ({reason:"inventory_verified"}), tx);
      await this.creditMeshTransfer(tx);
    } catch (err) {
      qmTrace(this, "credit_error", undefined, tx);
      // A failed cache write or deposit must not strand a committed transaction
      // or run the credit path twice. Rebuild local state from a real bank read.
      if (this.meshTransfer === tx) {
        this.meshTransfer = null;
        this.activeJob = null;
        this.mode = "waiting";
        this.needsReaudit = true;
        this.forceBankAudit = true;
        if (this.qmSession)
          await this.finishQuartermasterSession("post_trade_error");
      }
      throw err;
    }
  },

  async creditMeshTransfer(tx) {
    const bundle = tx.agreement.filter((b) => b.actualQty > 0);
    const moved = bundle.reduce((sum, b) => sum + b.actualQty, 0);
    this.mesh.transfersCompleted++;
    this.sendMeshPacket("TX_DONE", { to: tx.peerId, txId: tx.txId });

    if (tx.role === "donor" || !tx.collect)
      this.applyLedger?.(tx.txId); // saved together with the stock below
    if (tx.role === "donor") {
      if (this.qmSession) {
        this.qmSession.deliveredPeers ??= new Set();
        if (!this.qmSession.deliveredPeers.has(tx.peerId)) {
          this.qmSession.deliveredPeers.add(tx.peerId);
          this.qmSession.peersDelivered++;
        }
        this.qmSession.itemsDelivered += moved;
        this.noteQmPeerResult(tx.peerName, "ok");
        this.qmSession.deliveredToPeer ??= new Map();
        let sentMap = this.qmSession.deliveredToPeer.get(tx.peerId);
        if (!sentMap) {
          sentMap = new Map();
          this.qmSession.deliveredToPeer.set(tx.peerId, sentMap);
        }
        for (const b of bundle) {
          const sentQty = b.actualQty;
          if (sentQty > 0) {
            sentMap.set(b.id, (sentMap.get(b.id) ?? 0) + sentQty);
            this.qmSession.sentLog?.push({ peerId: tx.peerId, id: b.id, qty: sentQty, at: Date.now(), txId: tx.txId });
            if (this.qmSession.boughtCounts?.has(b.id)) {
              const rem = Math.max(0, (this.qmSession.boughtCounts.get(b.id) ?? 0) - sentQty);
              if (rem > 0) this.qmSession.boughtCounts.set(b.id, rem);
              else this.qmSession.boughtCounts.delete(b.id);
            }
          }
        }
        this.qmSession.sentAt?.set(tx.peerId, Date.now());
        this.mesh.qmOwed = this.mesh.qmOwed?.filter((id) => id !== tx.peerId); // back on the list when there is more for it
        this.qmSession.capFrom = Date.now(); // a round that is delivering is not cut off
        this.mesh.qmOwnQuestAfter = Date.now() + QM_OWN_QUEST_MS;
        this.saveState(true);
        if (tx.oneByOne) {
          if ((tx.oneByOneMore ?? 0) > 0) {
            this.qmSession.activeOneByOnePeerId = tx.peerId;
            this.qmSession.oneByOneLastDoneAt = Date.now();
            this.qmSession.oneByOneNextPingAt = Date.now() + 4500;
            this.qmSession.busyRetries?.delete(tx.peerId);
            this.logQm1x1(tx, `keeping ${tx.peerName} queued at ${tx.bankName} for next item (${tx.oneByOneMore} remaining)`);
          } else {
            this.qmSession.servicedPeers?.add(tx.peerId);
            if (this.qmSession.activeOneByOnePeerId === tx.peerId)
              this.qmSession.activeOneByOnePeerId = null;
            this.logQm1x1(tx, `final item delivered to ${tx.peerName} — peer marked serviced`);
          }
        }
      }
      if (!this.qmSession) {
        // Handed in by a bot: what it bought on order stays bought, or it would get the money and buy it all again.
        const start = this.mesh.buyStart;
        for (const b of bundle) {
          if (start && b.id === start.id)
            start.had -= b.actualQty;
        }
        this.saveState(true);
      }
      this.log(`mesh qm COMPLETE [donor]: handed ${moved} item(s) [${bundle.map(fmtBundleItemLabel).join(", ")}] to ${tx.peerName} at ${tx.bankName}`);
      await this.recountAfterTrade(tx);
      this.awaitPeerCount(tx);
      this.meshTransfer = null;
      if (this.qmSession) {
        this.activeJob = { type: "mesh_quartermaster" };
        this.mode = "mesh_quartermaster";
        this.qmSession.phase = "distribute";
        this.needsReaudit = false;
        return;
      }
      this.activeJob = null;
      this.mode = "waiting";
      this.needsReaudit = true;
      this.meshPublishSupplyDigest(true);
      return;
    }

    // Receiver: immediately deposit at Seers' Village bank (up to 3 attempts) so bank cache is 100% current
    this.log(`mesh qm COMPLETE [receiver]: received ${moved} item(s) [${bundle.map(fmtBundleItemLabel).join(", ")}] from ${tx.peerName}`);
    if (!tx.collect)
      this.saveState(true);
    if (!tx.collect)
      this.noteQmReceived(bundle.map((b) => b.id));
    this.skillRests?.clear(); // there may be a tool among it
    if (!tx.collect && bundle.some((b) => b.id === COINS_ID)) {
      this.fareRequest = null;
      if (tx.kit)
        this.markStarterKit();
    }
    if (tx.inPlace) {
      // Everything stays in the pack and the quest goes on from here
      if (this.resupply) {
        // Only an interruption: the quest may go on at once and keeps its place in the order
        this.nativeQuestHolds.delete(this.resupply.aioId);
        this.nativeQuestFails.delete(this.resupply.aioId);
      }
      this.resupply = null;
      await this.recountAfterTrade(tx);
      this.meshTransfer = null;
      if (this.activeJob?.type === "mesh_transfer")
        this.activeJob = null;
      this.mode = "waiting";
      this.needsReaudit = true;
      this.meshPublishSupplyDigest(true);
      return;
    }
    const bankedAfterTrade = await this.recountAfterTrade(tx);
    this.awaitPeerCount(tx);
    const keepWaitingForNext1x1 = !!(tx.oneByOne && (tx.oneByOneMore ?? 0) > 0);
    const moreLeft = tx.oneByOneMore ?? 0;
    const bankLabel = tx.bankName;
    this.meshTransfer = null;
    if (this.activeJob?.type === "mesh_transfer")
      this.activeJob = null;
    if (this.qmSession) {
      for (const b of bundle) { // handed in for the others, so he keeps no copy of his own; coins pay for the shopping
        if (b.id !== COINS_ID)
          this.qmSession.boughtCounts.set(b.id, (this.qmSession.boughtCounts.get(b.id) ?? 0) + (b.actualQty ?? b.qty));
      }
      this.applyLedger?.(tx.txId);
      this.saveState(true);
      this.activeJob = { type: "mesh_quartermaster" };
      this.mode = "mesh_quartermaster";
      this.qmSession.phase = "distribute";
      this.needsReaudit = false;
      return;
    }
    if (keepWaitingForNext1x1) {
      this.mode = "waiting";
      this.deadline = Date.now() + 12000;
      this.needsReaudit = false;
      this.status = `QM [1x1]: banked item — staying at ${bankLabel} for next trade (${moreLeft} remaining)`;
      this.log(`[QM-1x1] [receiver]: banked item (ok=${bankedAfterTrade}) — staying at ${bankLabel} for next item (${moreLeft} remaining)`);
      this.meshPublishSupplyDigest(true);
      return;
    }
    this.mode = "waiting";
    this.needsReaudit = true;
    this.meshPublishSupplyDigest(true);
  }
};
