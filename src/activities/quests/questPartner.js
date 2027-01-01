// src/activities/quests/questPartner.js: two of the owner's own bots doing one quest together (Shield of Arrav, Heroes' Quest)
// Pairing and hand-overs go through the mesh only: a partner is a bot in our own mesh (same browser, same owner) on
// our world, and a trade is accepted only from that bot's name. Every hand-over moves one item one way; the R4
// settlement checks of meshTransfer.js (meshAgreement, meshSettlementState) decide whether it moved.
import { Execution, Trade, reader } from "@rs2b0t/api";
import { countHeld, findNearbyPlayer, idsForItem, invFree, isWithinTile, rethrowStop, TRADE_SCREEN_GAP_MS } from "../../core/abiHelpers.js";
import { normalizeName } from "../../core/chatParsers.js";
import { storeRead, storeWrite } from "../../core/persistence.js";
import { itemName } from "../../data/items.js";
import { getNativeQuest } from "../../quests/registry.js";
import { filterRealTradeItems, inspectBundlePanel } from "../../mesh/meshTransfer.js";

export const PARTNER_GANGS = ["phoenix", "blackarm"];
const PARTNER_AD_TTL_MS = 120000; // renewed with every heartbeat while the quest runs; a ready one at every plan
const PARTNER_READY_TTL_MS = 900000; // a bot that is only "ready" may be busy with a long job in between
const PARTNER_WAIT_MS = 1200000; // one wait for the partner, then the quest is held
const PARTNER_TRADE_RETRIES = 5;
const PARTNER_STAGE_STALL_MS = 90000;
const PARTNER_SETTLE_TICKS = 12;
const PARTNER_LOG_EVERY_MS = 600000;

export const partnerOther = (gang) => (gang === "phoenix" ? "blackarm" : gang === "blackarm" ? "phoenix" : null);

// Who goes with whom, and in which gang. `list`: [{ name, gang (committed on the server, or null), with (the partner
// it had last) }]. Every bot computes this from the same heartbeats, so all of them come to the same answer:
// 1. two bots that name each other stay together (unless the server put both in one gang);
// 2. the rest pair up in name order, each with the first later bot it can go with;
// 3. a bot without a committed gang takes the other one's opposite; with neither committed, the lower name is Phoenix.
export function partnerPairs(list) {
  const rows = [...new Map(list.filter((e) => e?.name).map((e) => [normalizeName(e.name), { ...e, name: normalizeName(e.name), with: e.with ? normalizeName(e.with) : null }])).values()]
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const fits = (a, b) => !(a.gang && b.gang && a.gang === b.gang);
  const out = new Map;
  const join = (a, b) => {
    const ga = a.gang ?? partnerOther(b.gang) ?? "phoenix";
    out.set(a.name, { partner: b.name, gang: ga });
    out.set(b.name, { partner: a.name, gang: b.gang ?? partnerOther(ga) });
  };
  for (const a of rows) {
    const b = rows.find((x) => x.name === a.with);
    if (!out.has(a.name) && b && !out.has(b.name) && b.with === a.name && fits(a, b))
      join(a, b);
  }
  for (const a of rows) {
    if (out.has(a.name))
      continue;
    // A committed bot first looks for the other gang, so two free bots do not take the only Black Arm from a Phoenix.
    const free = rows.filter((x) => x.name > a.name && !out.has(x.name) && fits(a, x));
    const b = free.find((x) => !!a.gang && x.gang === partnerOther(a.gang)) ?? free[0];
    if (b)
      join(a, b);
  }
  return out;
}

// One wait in minutes, so the stall guard of the quest runner sees a new stage every minute; null once it is over.
export function partnerWaitStage(since, now) {
  const mins = Math.floor((now - since) / 60000);
  return now - since > PARTNER_WAIT_MS ? null : `wait_partner_${mins}`;
}

const partnerPrefKey = (name) => `maxplanner:partner:${normalizeName(name || "unknown")}`;

export const questPartnerMethods = {
  // What this bot tells the others about a partner quest. `ad`: { gang, stage, need: [ids], give: [ids], tx, running }.
  questPartnerAd(aioId, ad) {
    this.partnerAds ??= new Map;
    const old = this.partnerAds.get(aioId);
    const next = { ...(old ?? {}), ...ad, t: Date.now() };
    this.partnerAds.set(aioId, next);
    // A changed hand-over goes out with the next mesh tick instead of up to five seconds later.
    if (this.mesh && JSON.stringify({ ...old, t: 0 }) !== JSON.stringify({ ...next, t: 0 }))
      this.mesh.lastBeatAt = 0;
  },

  questPartnerDrop(aioId) {
    this.partnerAds?.delete(aioId);
  },

  // The heartbeat field `partner` (mesh.js buildMeshPresence).
  questPartnerAdsForPresence() {
    const now = Date.now();
    const out = {};
    for (const [id, ad] of this.partnerAds ?? []) {
      // One step can be a walk of several minutes, and our partner must not take us for gone meanwhile.
      if (ad.running && this.activeJob?.aioId === id)
        ad.t = now;
      if (now - ad.t <= (ad.running ? PARTNER_AD_TTL_MS : PARTNER_READY_TTL_MS))
        out[id] = ad;
    }
    return Object.keys(out).length ? out : null;
  },

  // The partner a bot had last, kept across restarts (the gang itself the server keeps).
  questPartnerPref(aioId) {
    return storeRead(partnerPrefKey(this.getMyName()))?.[aioId] ?? null;
  },

  questPartnerRemember(aioId, partner, gang) {
    const key = partnerPrefKey(this.getMyName());
    const all = storeRead(key) ?? {};
    if (all[aioId]?.with === partner && all[aioId]?.gang === gang)
      return;
    all[aioId] = { with: partner, gang, at: Date.now() };
    storeWrite(key, all);
  },

  // The bot we do `aioId` with, and our gang: { peer, ad, gang } or null. Only bots of our own mesh on our world count.
  questPartnerFind(aioId, gang = null) {
    if (!this.isMeshEnabled?.() || !this.mesh?.peerId)
      return null;
    const now = Date.now();
    const me = normalizeName(this.getMyName());
    if (!me)
      return null;
    const lock = this.activeJob?.aioId === aioId && this.activeJob.data?.partnerLock;
    const peers = this.meshSameWorldPeers(now).filter((p) => {
      const ad = p.partner?.[aioId];
      if (lock && normalizeName(p.name) !== lock)
        return false;
      if (ad?.paired && normalizeName(ad.with) !== me)
        return false;
      return ad && p.name && now - (ad.t ?? 0) <= (ad.running ? PARTNER_AD_TTL_MS : PARTNER_READY_TTL_MS);
    });
    const mine = this.partnerAds?.get(aioId);
    const list = [
      { name: me, gang, with: mine?.with ?? this.questPartnerPref(aioId)?.with ?? null },
      ...peers.map((p) => ({ name: p.name, gang: p.partner[aioId].gang ?? null, with: p.partner[aioId].with ?? null }))
    ];
    const pair = partnerPairs(list).get(me);
    if (!pair)
      return null;
    const peer = peers.find((p) => normalizeName(p.name) === pair.partner);
    return peer ? { peer, ad: peer.partner[aioId], gang: pair.gang } : null;
  },

  // For the planner: why a ready partner quest cannot start now ("" when it can). Advertises the quest meanwhile,
  // so a second bot that gets ready finds this one.
  questWaitsForPartner(aioId) {
    const def = getNativeQuest(aioId);
    if (!def?.partnerGang)
      return false;
    const gang = def.partnerGang(this);
    if (def.partnerDone?.(this))
      return false;
    const ad = this.partnerAds?.get(aioId);
    if (!ad?.running || Date.now() - ad.t > PARTNER_AD_TTL_MS) // a running ad left behind by an interrupted job is stale
      this.questPartnerAd(aioId, { gang, ready: true, running: false, paired: false, with: null, tx: null, stage: null, token: null, attempt: null, role: null, at: 0 });
    const found = this.questPartnerFind(aioId, gang);
    if (found)
      return false;
    const now = Date.now();
    this.partnerHoldLog ??= new Map;
    if (now - (this.partnerHoldLog.get(aioId) ?? 0) > PARTNER_LOG_EVERY_MS) {
      this.partnerHoldLog.set(aioId, now);
      this.log(`${def.name} held: no partner bot of ours in the mesh on this world${gang ? ` (we are ${gang === "phoenix" ? "Phoenix" : "Black Arm"}, it needs the other gang)` : ""} - it needs two own accounts in opposite gangs`);
    }
    return true;
  },

  // Both active jobs must echo the same two job IDs. A ready ping alone
  // cannot release either quest. Keep the echo in the first running ads.
  async questPartnerStart(job, def) {
    const id = job.aioId;
    const data = job.data;
    const me = normalizeName(this.getMyName());
    const now = Date.now();
    if (!this.isMeshEnabled?.() || !this.mesh?.peerId || !me)
      return false;
    const token = data.startToken ??= this.mesh.peerId + "/" + job.startedAt;
    let gang = def.partnerGang(this);
    if (def.readGang) {
      gang = await def.readGang(this, job);
      if (!gang) {
        delete data.shieldGang;
        return false;
      }
      this.heroGangSeen = gang;
    }
    this.questPartnerAd(id, { gang, token, ready: true, running: false });
    const found = this.questPartnerFind(id, gang);
    if (!found || now - found.ad.t > 20000)
      return false;
    const peer = normalizeName(found.peer.name);
    const theirs = found.ad;
    // A reloaded page may still show "not started" after its peer has
    // already advanced. Only rejoin a running peer naming this account.
    if (theirs.running && theirs.stage != null && normalizeName(theirs.with ?? "") === me &&
        this.questPartnerPref(id)?.with === peer && theirs.gang === partnerOther(found.gang)) {
      data.partnerLock = peer;
      data.partnerSeenAt = now;
      this.questPartnerAd(id, { with: peer, paired: true, ready: false, running: true, gang: found.gang });
      this.questPartnerWaitOver(job);
      return true;
    }
    if (!theirs.token)
      return false;
    const attempt = [token, theirs.token].sort().join("|");
    if (data.attempt !== attempt) {
      data.attempt = attempt;
      data.releaseAt = 0;
    }
    const role = gang ?? found.gang;
    const matched = normalizeName(theirs.with ?? "") === me &&
      theirs.attempt === attempt && theirs.role === partnerOther(role);
    const leader = me < peer;
    // One clock for both pages. Only the leader proposes the release time.
    const at = !matched ? 0 : leader ? (data.releaseAt || now + 6000) : theirs.at;
    data.releaseAt = at;
    this.questPartnerAd(id, { with: peer, attempt, role, at, paired: matched });
    if (!matched || !at || theirs.at !== at || !theirs.paired || now < at)
      return false;
    if (now - at > 10000) {
      data.releaseAt = 0;
      return false;
    }
    data.partnerLock = peer;
    data.partnerSeenAt = now;
    this.questPartnerRemember(id, peer, role);
    this.questPartnerAd(id, { running: true, ready: false, gang: role });
    this.questPartnerWaitOver(job);
    this.log(job.questName + " paired with " + peer + " as " + role + " at " + now + " (release " + at + ")");
    return true;
  },

  // Starts or goes on with one wait for the partner. Returns the stage to show, or null when the wait is over.
  questPartnerWait(job, what) {
    const now = Date.now();
    job.data.partnerWaitSince ??= now;
    const stage = partnerWaitStage(job.data.partnerWaitSince, now);
    if (!stage)
      return null;
    job.stage = stage;
    this.status = `${job.questName}: waiting for ${what} (${Math.floor((now - job.data.partnerWaitSince) / 60000)}/${PARTNER_WAIT_MS / 60000} min)`;
    return stage;
  },

  // No partner in sight during the quest: wait a while when we had one a few minutes ago (it may be with the
  // Quartermaster or restarting), else the quest is held. True while waiting.
  questPartnerGone(job) {
    const now = Date.now();
    if (now - (job.data.partnerSeenAt ?? 0) > 300000)
      return false;
    return !!this.questPartnerWait(job, "our partner bot to come back");
  },

  questPartnerWaitOver(job) {
    delete job.data.partnerWaitSince;
  },

  // The inventory may change as soon as the window closes. Finish checking
  // the agreed transfer before quest logic recomputes either side's needs.
  async questPartnerPending(job) {
    const tr = job.data.ptrade;
    if (!tr?.spec || (!tr.windowSeen && !Trade.active()))
      return false;
    const result = await this.questPartnerTrade(job, job.aioId, { name: tr.name }, tr.spec);
    if (result === "done" || result === "mismatch" || result === "failed") {
      if (result !== "failed")
        job.journalDirty = true;
      this.questPartnerAd(job.aioId, { tx: null });
    }
    if (result === "failed")
      job.data.tradeFails = (job.data.tradeFails ?? 0) + 1;
    return true;
  },

  // One hand-over with the partner, one step at a time. `spec`: { role: "donor" | "receiver", id, qty, rendezvous, label }.
  // Returns "done", "walking", "waiting", "trading", "retry", "no_room", "mismatch" or "failed".
  async questPartnerTrade(job, aioId, peer, spec) {
    const now = Date.now();
    const key = `${spec.role}:${spec.id}:${normalizeName(peer.name)}`;
    let tr = job.data.ptrade;
    if (!tr || tr.key !== key)
      tr = job.data.ptrade = { key, retries: 0, since: now, spec, name: peer.name };
    const here = isWithinTile(spec.rendezvous, 4);
    this.questPartnerAd(aioId, { tx: { id: spec.id, role: spec.role, here } });

    if (Trade.active())
      return await this.questPartnerWindow(tr, peer, spec);
    // Once both accept, the offer screen is gone for a moment before the confirm screen opens. That is no cancelled trade.
    if (tr.windowSeen && tr.agreement && !tr.confirmed && await Execution.delayUntil(() => Trade.active(), TRADE_SCREEN_GAP_MS))
      return await this.questPartnerWindow(tr, peer, spec);
    if (tr.windowSeen) {
      tr.windowSeen = false;
      tr.stageTag = "";
      if (tr.confirmed) {
        const res = await this.questPartnerSettle(tr, spec);
        if (res === "done" || res === "mismatch") {
          delete job.data.ptrade;
          this.log(`${job.questName}: ${res === "done" ? (spec.role === "donor" ? "handed" : "got") : "unclear result for"} ${itemName(spec.id)} ${spec.role === "donor" ? "to" : "from"} ${peer.name}`);
          return res;
        }
      }
      tr.confirmed = false;
      tr.agreement = null;
      tr.bundle = null;
      tr.retries++;
      if (tr.retries > PARTNER_TRADE_RETRIES) {
        delete job.data.ptrade;
        return "failed";
      }
      this.log(`${job.questName}: trade with ${peer.name} closed without ${itemName(spec.id)} - again (${tr.retries}/${PARTNER_TRADE_RETRIES})`);
      return "retry";
    }
    if (!here) {
      this.status = `${job.questName}: walking to meet ${peer.name}`;
      await this.safeWalkNear(spec.rendezvous, 2, "meeting point");
      return "walking";
    }
    tr.hereAt ??= now;
    const other = peer.partner?.[aioId]?.tx;
    if (!other || other.id !== spec.id || other.role === spec.role || !other.here) {
      this.status = `${job.questName}: waiting for ${peer.name} at the meeting point (${itemName(spec.id)})`;
      if (now - tr.hereAt < PARTNER_WAIT_MS) { // the partner may still be half a map away: waiting here is no stall
        job.lastProgressAt = now;
        this.noteObservedProgress?.(`partner:${Math.floor((now - tr.hereAt) / 60000)}`);
      }
      await Execution.delayTicks(3);
      return "waiting";
    }
    if (spec.role === "receiver" && invFree() < 1)
      return "no_room";
    const ent = findNearbyPlayer(peer.name, 14);
    if (!ent) {
      this.status = `${job.questName}: looking for ${peer.name}`;
      await Execution.delayTicks(2);
      return "waiting";
    }
    // The giver asks first; the taker answers a little later, which also opens the window when the request got lost.
    if ((spec.role === "donor" || now - tr.hereAt > 4000) && now - (tr.lastRequestAt ?? 0) > 4000) {
      tr.lastRequestAt = now;
      this.status = `${job.questName}: trading ${peer.name} (${itemName(spec.id)})`;
      await this.sendMeshTradeRequest(ent, peer.name);
    }
    await Execution.delayTicks(2);
    return "waiting";
  },

  async questPartnerWindow(tr, peer, spec) {
    const now = Date.now();
    // No name on the confirm screen: it belongs to the partner whose offer we checked and accepted (see meshTransfer)
    const who = Trade.partner() || (tr.windowSeen && tr.agreement && Trade.onConfirmScreen() ? peer.name : null);
    if (!who) {
      tr.partnerWaitSince ??= now;
      if (now - tr.partnerWaitSince > 12000) {
        await Trade.decline();
        tr.partnerWaitSince = undefined;
      }
      await Execution.delayTicks(1);
      return "trading";
    }
    tr.partnerWaitSince = undefined;
    if (normalizeName(who) !== normalizeName(peer.name)) {
      this.log(`quest trade: declining a trade from ${who} - only our partner ${peer.name} may trade with us`);
      await Trade.decline();
      await Execution.delayTicks(1);
      return "waiting";
    }
    const screen = Trade.onConfirmScreen() ? "confirm" : "offer";
    if (tr.stageTag !== screen) {
      tr.stageTag = screen;
      tr.stageSince = now;
      tr.acceptedAt = 0;
    } else if (now - tr.stageSince > PARTNER_STAGE_STALL_MS) {
      this.log(`quest trade with ${peer.name}: stuck on the ${screen} screen - declining`);
      await Trade.decline();
      await Execution.delayTicks(2);
      return "trading";
    }
    if (!tr.windowSeen || !tr.bundle) {
      // The baseline is taken before anything is offered, as meshTransfer does on the offer screen.
      const ids = idsForItem(spec.id);
      tr.bundle = [{ id: spec.id, qty: spec.qty, actualQty: spec.qty, name: itemName(spec.id), itemIds: ids, noted: false, preHeld: countHeld(ids) }];
    }
    tr.windowSeen = true;
    const bundle = tr.bundle;
    const mine = filterRealTradeItems(Trade.myOffer());
    const theirs = filterRealTradeItems(Trade.theirOffer());
    const giving = spec.role === "donor";

    if (screen === "offer") {
      tr.confirmed = false;
      if ((giving ? theirs : mine).length > 0) {
        if (giving) {
          this.log(`quest trade: ${peer.name} offers something back - declining`);
          await Trade.decline();
          tr.windowSeen = false;
          tr.bundle = null;
          return "mismatch";
        }
        await Trade.removeAll();
        await Execution.delayTicks(2);
        return "trading";
      }
      const check = inspectBundlePanel(giving ? mine : theirs, bundle);
      if (check.foreign || check.overQty) {
        if (giving) {
          await Trade.removeAll();
          await Execution.delayTicks(2);
          return "trading";
        }
        this.log(`quest trade: ${peer.name} offers the wrong item - declining`);
        await Trade.decline();
        tr.windowSeen = false;
        tr.bundle = null;
        return "mismatch";
      }
      if (!check.allMatched) {
        if (giving) {
          const rem = spec.qty - (check.counts.get(spec.id) ?? 0);
          if (!await this.offerOneBundleEntry(bundle[0], rem))
            await Execution.delayTicks(2);
          else
            await Execution.delayUntil(() => !Trade.active() || inspectBundlePanel(filterRealTradeItems(Trade.myOffer()), bundle).totalQty > check.totalQty, 2500);
        } else {
          this.status = `waiting for ${peer.name} to offer ${itemName(spec.id)}`;
          await Execution.delayTicks(1);
        }
        return "trading";
      }
      if (!giving && this.tradeSlotsNeeded(theirs) > invFree()) {
        await Trade.decline();
        tr.windowSeen = false;
        tr.bundle = null;
        return "no_room";
      }
      tr.agreement = this.meshAgreement(bundle, check.counts);
      if (!tr.agreement) {
        await Trade.decline();
        tr.windowSeen = false;
        tr.bundle = null;
        return "mismatch";
      }
      await this.questPartnerAccept(tr);
      return "trading";
    }

    // Confirm screen: the same one item again, or nothing shown but our checked offer.
    const conf = typeof reader?.tradeConfirmOffers === "function" ? reader.tradeConfirmOffers() : { mine: Trade.myOffer(), theirs: Trade.theirOffer() };
    const cm = filterRealTradeItems(conf?.mine);
    const ct = filterRealTradeItems(conf?.theirs);
    if (cm.length || ct.length) {
      const check = inspectBundlePanel(giving ? cm : ct, bundle);
      if ((giving ? ct : cm).length > 0 || check.foreign || check.overQty || !check.allMatched) {
        this.log(`quest trade: confirm screen with ${peer.name} does not show ${itemName(spec.id)} alone - declining`);
        await Trade.decline();
        return "mismatch";
      }
    }
    if (!tr.agreement) {
      await Trade.decline();
      return "mismatch";
    }
    tr.confirmed = true;
    await this.questPartnerAccept(tr);
    return "trading";
  },

  // One Accept per screen; again only after a while, never a decline because the other one is slow.
  async questPartnerAccept(tr) {
    const now = Date.now();
    if (now - (tr.acceptedAt ?? 0) < 9000) {
      await Execution.delayTicks(2);
      return;
    }
    tr.acceptedAt = now;
    try {
      await Trade.accept();
    } catch (err) { rethrowStop(err); this.recordError("questPartner:accept", err); }
    await Execution.delayUntil(() => !Trade.active() || Trade.onConfirmScreen() !== (tr.stageTag === "confirm"), 3000);
  },

  // After the window closed on a confirmed trade: did the one item move? "done", "retry" (nothing moved) or "mismatch".
  async questPartnerSettle(tr, spec) {
    const tx = { agreement: tr.agreement, role: spec.role };
    let consecutive = 0;
    let changed = false;
    for (let tick = 1; tick <= PARTNER_SETTLE_TICKS; tick++) {
      await Execution.delayTicks(1);
      if (Trade.active())
        return "retry";
      const state = this.meshSettlementState(tx);
      changed ||= state !== "unchanged";
      consecutive = state === "exact" ? consecutive + 1 : 0;
      if (tick >= (spec.role === "donor" ? PARTNER_SETTLE_TICKS : 4) && consecutive >= 2)
        return "done";
    }
    return changed ? "mismatch" : "retry";
  }
};
