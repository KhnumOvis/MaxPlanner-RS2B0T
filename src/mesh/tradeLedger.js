// src/mesh/tradeLedger.js: the record of every delivery, kept apart from the saved state, so that a restart in the
// middle of a trade neither loses nor repeats it
import { countHeld, idsForItem } from "../core/abiHelpers.js";
import { normalizeName } from "../core/chatParsers.js";
import { storeReadStrict, storeWrite } from "../core/persistence.js";
import { COINS_ID, itemName, n } from "../data/items.js";

const DONE_MAX = 80;
const APPLIED_MAX = 120;
const DONE_KEEP_MS = 172800000;
const WARN_MS = 600000;
const PEER_SETTLED_MS = 60000; // by then it has put the things in its bank and counted again
const RELEASE_MS = 7200000; // a trade that nothing can clear up holds its items back for so long, and no longer
const STORAGE_RETRY_MS = 30000;

function ledgerKey(name) {
  return `maxplanner:ledger:${normalizeName(name || "")}`;
}

function rowsText(items) {
  return items.map(([id, qty]) => `${n(qty)} x ${itemName(id)}`).join(", ");
}

const isCount = (v, min) => Number.isSafeInteger(v) && v >= min;
const isRows = (rows, min) => Array.isArray(rows) && rows.every((r) => Array.isArray(r) && isCount(r[0], 1) && isCount(r[1], min));
const isRecord = (r, states) => !!r && typeof r.txId === "string" && !!r.txId && ["donor", "receiver"].includes(r.role) && typeof r.peer === "string"
  && states.includes(r.state) && (r.at === undefined || isCount(r.at, 0)) && isRows(r.items, 1);
// An open one is only worth something with what there was of every item before the trade. Nothing there is a zero, not a gap.
const isOpenRecord = (r) => isRecord(r, ["confirming", "uncertain"]) && r.items.length > 0 && isRows(r.before, 0)
  && r.items.every(([id]) => r.before.some((b) => b[0] === id));

function isLedger(v) {
  return v?.v === 1 && Array.isArray(v.open) && Array.isArray(v.done) && v.open.every(isOpenRecord) && v.done.every((r) => isRecord(r, ["traded", "canceled"]));
}

// { open: [record], done: [record] }. A record: { txId, role, peer, world, rev, collect, at, state, items: [[id, qty]], before: [[id, total]] }.
// state: "confirming" | "uncertain" while open, "traded" | "canceled" once closed.
export const tradeLedgerMethods = {
  // Kept in memory only when it was really read, or when there really is none yet. Until then this is an empty list that nobody
  // writes down (ledgerUnread says why), and no trade begins.
  readLedger(now = Date.now()) {
    if (this.ledger)
      return this.ledger;
    const name = this.getMyName();
    const nothing = { open: [], done: [] };
    if (!name) {
      this.ledgerUnread = "name";
      return nothing;
    }
    if (this.ledgerUnread && this.ledgerUnread !== "name" && now < this.ledgerReadAt)
      return nothing;
    const { state, value } = storeReadStrict(ledgerKey(name), isLedger);
    const before = this.ledgerUnread;
    if (state === "ok" || state === "none") {
      if (before && before !== "name")
        this.log("my delivery record can be read again - trades go on");
      this.ledgerUnread = "";
      this.ledger = { open: value?.open ?? [], done: value?.done ?? [] };
      return this.ledger;
    }
    this.ledgerUnread = state;
    this.ledgerReadAt = now + STORAGE_RETRY_MS;
    if (before !== state || now - (this.ledgerWarnedAt ?? 0) > WARN_MS) {
      this.ledgerWarnedAt = now;
      this.log(state === "damaged"
        ? `STORAGE ERROR: my delivery record is damaged (${ledgerKey(name)}). I leave it as it is and trade with nobody until somebody has looked at it`
        : "STORAGE ERROR: my delivery record can't be read right now. No trades with the other bots until it can", "warn");
    }
    return nothing;
  },

  writeLedger() {
    const { open, done } = this.readLedger();
    if (!this.ledger)
      return false; // never over something that was not read
    const ok = !!this.getMyName() && storeWrite(ledgerKey(this.getMyName()), { v: 1, at: Date.now(), open: open.map((rec) => ({ ...rec, applied: undefined, late: undefined })), done });
    if (!ok && !this.ledgerRefused)
      this.log("STORAGE ERROR: the browser storage refused the delivery record. No trades with the other bots until it works again", "warn");
    if (ok && this.ledgerRefused)
      this.log("the browser storage takes the delivery record again - trades go on");
    this.ledgerRefused = !ok;
    if (!ok)
      this.ledgerRetryAt = Date.now() + STORAGE_RETRY_MS;
    return ok;
  },

  // Whether a trade may begin: record and saved state were read, the record is on disk and nothing booked is still waiting to be saved.
  isStorageReady(now = Date.now()) {
    const book = this.readLedger(now);
    if (!this.ledger || this.stateUnread)
      return false;
    if (this.ledgerRefused && now >= (this.ledgerRetryAt ?? 0))
      this.writeLedger();
    return !this.ledgerRefused && !book.open.some((r) => r.applied);
  },

  // Everything this bot has of an item, bank and pack, notes included.
  ledgerTotal(id) {
    return (this.cachedBankOnly.get(id) ?? 0) + countHeld(idsForItem(id));
  },

  // Written before the last click of a trade: from here on it may go through without us seeing it. False when it could not be
  // written: then there is no last click.
  openLedger(tx) {
    const book = this.readLedger();
    if (!this.ledger)
      return false;
    const rows = tx.agreement.filter((b) => b.actualQty > 0);
    const rec = {
      txId: tx.txId, role: tx.role, peer: normalizeName(tx.peerName), world: this.getMeshWorld?.() ?? this.mesh.world ?? 0, rev: tx.rev ?? 0, collect: !!tx.collect, at: Date.now(), state: "confirming",
      items: rows.map((b) => [b.id, b.actualQty]),
      before: rows.map((b) => [b.id, (this.cachedBankOnly.get(b.id) ?? 0) + b.preHeld]) // what is on the trade screen is out of the pack
    };
    if (!isOpenRecord(rec)) {
      this.log(`trade with ${rec.peer}: no complete record of it possible - not accepted`, "warn");
      return false; // written down like this it would count as damaged
    }
    book.open = book.open.filter((r) => r.txId !== tx.txId);
    book.open.push(rec);
    book.done = book.done.filter((r) => r.txId !== tx.txId); // an earlier try of the same delivery says nothing about this one
    if (this.writeLedger())
      return true;
    book.open = book.open.filter((r) => r.txId !== tx.txId);
    return false;
  },

  markLedgerUncertain(tx) {
    const rec = this.readLedger().open.find((r) => r.txId === tx?.txId);
    if (!rec)
      return;
    rec.state = "uncertain";
    this.writeLedger();
  },

  closeLedger(txId, state) {
    const book = this.readLedger();
    const rec = book.open.find((r) => r.txId === txId);
    if (!rec)
      return;
    book.open = book.open.filter((r) => r !== rec);
    book.done = [...book.done.filter((r) => r.txId !== txId && Date.now() - r.at < DONE_KEEP_MS), { ...rec, state, at: rec.late ? rec.at : Date.now(), applied: undefined, late: undefined }].slice(-DONE_MAX);
    this.writeLedger();
  },

  // The stock marks are changed and the trade is noted as applied in one saved state, so neither can be there without the other.
  // Only when that is on disk is the record closed.
  applyLedger(txId) {
    if (!this.ledger)
      return;
    this.appliedTx = [...(this.appliedTx ?? []).filter((id) => id !== txId), txId].slice(-APPLIED_MAX);
    const rec = this.ledger.open.find((r) => r.txId === txId);
    if (rec)
      rec.applied = true;
  },

  closeAppliedLedger() {
    for (const rec of this.ledger?.open.filter((r) => r.applied) ?? [])
      this.closeLedger(rec.txId, "traded");
  },

  // ---- After a restart ---------------------------------------------------------------------------------------
  // Our own count against the one before the trade: "traded" | "canceled" | "unclear".
  ledgerEvidence(rec) {
    const sign = rec.role === "donor" ? -1 : 1;
    if (!isOpenRecord(rec))
      return "unclear";
    const moved = rec.items.map(([id, qty]) => [sign * (this.ledgerTotal(id) - rec.before.find((b) => b[0] === id)[1]), qty]);
    return moved.every(([d, qty]) => d === qty) ? "traded" : moved.every(([d]) => d === 0) ? "canceled" : "unclear";
  },

  // What the other bot wrote down about the same trade. All bots share one browser storage. The same transaction with another
  // partner, world, revision or other amounts proves nothing: "conflict". A record that can't be read may say anything: "unreadable".
  ledgerOfPeer(rec) {
    const { state, value } = storeReadStrict(ledgerKey(rec.peer), isLedger);
    if (state === "unreadable" || state === "damaged")
      return "unreadable";
    const closed = value?.done.find((r) => r.txId === rec.txId && !r.released);
    const theirs = closed ?? value?.open.find((r) => r.txId === rec.txId);
    if (!theirs)
      return "unknown";
    const sum = (r) => JSON.stringify([...(r.items ?? [])].sort((a, b) => a[0] - b[0]));
    const same = theirs.peer === normalizeName(this.getMyName()) && theirs.role !== rec.role && !!theirs.collect === !!rec.collect
      && theirs.world === rec.world && theirs.rev === rec.rev && sum(theirs) === sum(rec);
    return !same ? "conflict" : closed ? theirs.state : this.ledgerPeerCount(theirs, rec.peer);
  },

  // The other bot has not made up its mind either: its count before the trade against the bank list it has shared since.
  ledgerPeerCount(theirs, name) {
    const peer = [...this.mesh?.peers?.values() ?? []].find((p) => (p.normName || normalizeName(p.name)) === name);
    const cache = peer && this.readPeerBankCache?.(peer.peerId);
    if (!Array.isArray(cache?.bank) || !Array.isArray(cache.inv) || !(cache.at > theirs.at + PEER_SETTLED_MS))
      return "unknown";
    const sum = (rows, ids) => (rows ?? []).reduce((total, [id, qty]) => total + (ids.has(id) ? qty : 0), 0);
    const sign = theirs.role === "donor" ? -1 : 1;
    const moved = [];
    for (const [id, qty] of theirs.items) {
      const ids = new Set(idsForItem(id));
      if (sum(cache.equip, ids) > 0)
        return "unknown"; // worn things are not in the count before the trade
      moved.push([sign * (sum(cache.bank, ids) + sum(cache.inv, ids) - theirs.before.find((b) => b[0] === id)[1]), qty]);
    }
    return moved.every(([d, qty]) => d === qty) ? "traded" : moved.every(([d]) => d === 0) ? "canceled" : "unknown";
  },

  // With a fresh look into the bank: closes what is certain and leaves the rest open, for everybody to see.
  settleLedger(now = Date.now()) {
    if (this.stateUnread)
      return; // it says which trades were booked already
    const open = this.readLedger().open.filter((r) => r.txId !== this.meshTransfer?.txId && !r.applied);
    if (!open.length)
      return;
    for (const rec of open) {
      if (this.appliedTx?.includes(rec.txId)) {
        this.closeLedger(rec.txId, "traded");
        continue;
      }
      const mine = this.ledgerEvidence(rec);
      const theirs = this.ledgerOfPeer(rec);
      const result = mine === theirs || theirs === "unknown" ? mine : mine === "unclear" && theirs !== "conflict" && theirs !== "unreadable" ? theirs : "unclear";
      if (result !== "traded" && result !== "canceled") {
        rec.state = "uncertain";
        if (!rec.unclearAt) {
          rec.unclearAt = now;
          this.writeLedger();
        }
        if (now - rec.unclearAt >= RELEASE_MS) {
          // The stock marks stay as they are: trimFleetStock() takes off what is not there any more.
          this.log(`trade with ${rec.peer} could not be cleared up in ${Math.round(RELEASE_MS / 3600000)} hours: ${rowsText(rec.items)}. I go by what is in the bank now and give these things out again`, "warn");
          rec.released = true; // no proof of anything for the other bot
          this.closeLedger(rec.txId, "canceled");
          continue;
        }
        if (now - (rec.warnedAt ?? 0) > WARN_MS) {
          rec.warnedAt = now;
          this.log(`UNRESOLVED trade with ${rec.peer}: ${rowsText(rec.items)} (my count says ${mine}, its record says ${theirs}). Nothing of it is sent again or given away until that is clear`, "warn");
          this.writeLedger();
        }
        continue;
      }
      this.log(`trade with ${rec.peer} from before the restart: ${rowsText(rec.items)} ${result === "traded" ? "changed hands" : "stayed where it was"}`);
      if (result === "canceled") {
        this.closeLedger(rec.txId, "canceled");
        continue;
      }
      rec.late = true; // it happened back then, not now
      this.bookLedger(rec);
      this.applyLedger(rec.txId);
      this.saveState(true);
    }
  },

  // The stock kept for the others after a trade that nobody booked.
  bookLedger(rec) {
    for (const [id, qty] of rec.items) {
      if (id === COINS_ID)
        continue;
      if (rec.role === "donor") {
        const left = (this.fleetStock.get(id) ?? 0) - qty;
        if (left > 0)
          this.fleetStock.set(id, left);
        else
          this.fleetStock.delete(id);
      } else if (rec.collect) {
        this.fleetStock.set(id, (this.fleetStock.get(id) ?? 0) + qty);
      } else {
        this.noteQmReceived([id]);
      }
    }
  },

  // ---- For the Quartermaster's planning ------------------------------------------------------------------------
  // Units of these items that went to a bot since it wrote its list, whatever round or session that was in.
  ledgerSentSince(peerName, ids, listAt) {
    const peer = normalizeName(peerName || "");
    return this.readLedger().done.reduce((sum, r) => sum + (r.role === "donor" && r.state === "traded" && r.peer === peer && r.at >= listAt
      ? r.items.reduce((s, [id, qty]) => s + (ids.has(id) ? qty : 0), 0) : 0), 0);
  },

  // Items of a trade with this bot that is not cleared up: neither sent again nor promised to it.
  isLedgerOpen(peerName, id) {
    const peer = normalizeName(peerName || "");
    const { open } = this.readLedger();
    return !this.ledger || open.some((r) => !r.applied && r.role === "donor" && r.peer === peer && r.txId !== this.meshTransfer?.txId && r.items.some(([other]) => other === id));
  },

  // Set aside until it is clear whether they have gone.
  ledgerHeldQty(id) {
    const { open } = this.readLedger();
    if (!this.ledger)
      return Infinity; // who knows
    return open.reduce((sum, r) => sum + (!r.applied && r.state === "uncertain" && r.role === "donor" ? r.items.reduce((s, [other, qty]) => s + (other === id ? qty : 0), 0) : 0), 0);
  }
};
