// src/mesh/quartermaster/qmDelivery.js: where the Quartermaster meets a bot, and bots that ask for a delivery on the spot
import { Bank, Execution, Game, Npcs, Skills } from "@rs2b0t/api";
import { getTileCoords, idsForItem, invCoins, invFree, isKaramjaTile, isInWhiteWolfPass, isWithinTile, isZanarisTile, isEntranaTile, isHeroesBasementTile, isGnomeStrongholdTile, isSameSideOfMountain, localTile, noteAlive, planarDist, countHeld, isCrandorTile, walkNear } from "../../core/abiHelpers.js";
import { normalizeName } from "../../core/chatParsers.js";
import { meshRegionForTile } from "../mesh.js";
import { COINS_ID, FOOD_RANK, itemName, lcName } from "../../data/items.js";
import { normalizeQuestStatus } from "../../data/quests.js";
import { BANKS_2004_LIST, PVM_CAMPS, TRADING_HUB_NAME, TRADING_HUB_TILE } from "../../data/world.js";
import { WOLF_SAFE_LEVEL } from "../../services/navigation/boatBridge.js";
import { TUNNEL } from "../../services/navigation/mountainTunnel.js";
import { QM_OWN_QUEST_MS, QM_QUEST_ANYOF, isMeshTransferStackable, qmMaxQty } from "./qmConstants.js";
export { QM_OWN_QUEST_MS } from "./qmConstants.js";

var RESUPPLY_WAIT_MS = 300000; // agreed: wait five minutes for a delivery, then get it yourself
var RESUPPLY_ANSWER_MS = 90000; // no sign that he has it and is coming
var RESUPPLY_PAUSE_MS = 1200000;
var RESUPPLY_MAX_DIST = 450;
var FARE_REQUEST_VALID_MS = 900000;
var QM_HOLD_FORGET_MS = 1800000;
var QM_HOLD_MS = 90000;
var QM_HOLD_COMING_MS = 240000;
var QM_HOLD_LINE = 4;
var QM_LEG_MS = 8000;
var QM_CLEAR_TILES = 14;
var QM_HOLD_PAUSE_MS = 600000;
var QM_OWN_COINS = 2000;
var QM_OWN_FOOD = 20;
var RESUPPLY_MARK = -1; // in the delivery plan: "I am coming to where you stand"
// Upstairs, or closed to some of the bots
var NO_MEETING_BANKS = new Set(["canifis", "zanaris", "shiloVillage", "fishingGuild", "gnomeSouth", "grandTree"]);
// When the way to the usual bank fails
var FALLBACK_BANK = { east: "faladorEast", west: "seers" };
var MEET_HOLD_MS = 1800000;
var QM_BASE_HOLD_MS = 600000;
// Where a boat puts you down on each side
var BOAT_TILES = 240; // from one of them to the other by way of Karamja, 180 of them on foot. Two tiles a tick
var TUNNEL_TILES = 64; // from stairs to stairs
var FARE_BOTH_WAYS = 120; // a bot that sails to him has to get home again
var CLEARLY_SOONER = 50; // tiles, about a quarter of a minute
var DOCK_BY_SIDE = { west: { x: 2683, z: 3271 }, east: { x: 3029, z: 3217 } };

export const qmDeliveryMethods = {
  // ---- Meeting place -----------------------------------------------------------------------------
  // The bank both reach soonest, on the bot's own side of White Wolf Mountain: the Quartermaster does the crossing, and looks
  // again for the best bank once he is over. A bot comes to him, by tunnel or boat, when that is clearly sooner or he can't cross.
  // A bot that asked for a delivery on the spot is visited where it stands. When the best bank is one that the
  // two did not get to, they meet at the fixed one of that side, and if that one is no good either, at the next nearest.
  pickQmMeeting(peer) {
    if (peer.resupply)
      return { name: `${peer.name}'s spot`, tile: { level: 0, ...peer.resupply.tile }, side: meshRegionForTile(peer.resupply.tile), inPlace: true };
    const surface = (t) => ({ x: t.x, z: t.z > 6400 ? t.z - 6400 : t.z, level: 0 });
    const here = getTileCoords(localTile()) ?? getTileCoords(TRADING_HUB_TILE);
    const mySide = meshRegionForTile(here);
    const side = DOCK_BY_SIDE[peer.side] ? peer.side : (DOCK_BY_SIDE[mySide] ? mySide : "west");
    if (side !== mySide && DOCK_BY_SIDE[mySide]) {
      const over = this.pickBankAcross(peer, here, mySide);
      if (over)
        return over;
    }
    const qmFrom = mySide === side ? surface(here) : DOCK_BY_SIDE[side];
    const botFrom = peer.side === side && peer.tile ? surface(peer.tile) : DOCK_BY_SIDE[side];
    const cost = (bank) => {
      const a = planarDist(qmFrom, bank.tile);
      const b = planarDist(botFrom, bank.tile);
      return Math.max(a, b) + (a + b) / 4;
    };
    const banks = BANKS_2004_LIST.filter((b) => b.side === side && !NO_MEETING_BANKS.has(b.key)).sort((a, b) => cost(a) - cost(b));
    const open = banks.filter((b) => !this.isMeetingHeld("", b.tile) && !this.isMeetingHeld(peer.name, b.tile));
    const missed = banks[0] !== open[0]; // another bank that is closed doesn't matter
    const bank = (missed && open.find((b) => b.key === FALLBACK_BANK[side])) || open[0] || banks[0];
    return { name: bank.name, tile: getTileCoords(bank.tile), side, inPlace: false };
  },

  // The bank on his side for a bot that comes by tunnel or boat, or null when he had better go to it. By boat only with the fare
  // for both ways. When he can't get across it comes to any bank here that is not held. Counted in tiles: until both are there, and the time the two lose together, with the bot's way back.
  // His own crossing serves everybody who waits over there, so each of them bears only a part of it.
  pickBankAcross(peer, here, mySide) {
    const seen = this.mesh?.peers?.get(peer.peerId);
    const byTunnel = !!(peer.tunnel ?? seen?.tunnel);
    const canSail = (peer.coins ?? seen?.coins ?? 0) >= FARE_BOTH_WAYS || (peer.combatLevel ?? seen?.combatLevel ?? 0) >= WOLF_SAFE_LEVEL;
    if (!(byTunnel || canSail) || !peer.tile || peer.tile.z > 6400 || here.z > 6400)
      return null;
    const noCross = this.mesh?.qmNoCross; // his last try to get over there failed
    const stuckHere = noCross?.side === peer.side && noCross.until > Date.now();
    const banks = BANKS_2004_LIST.filter((b) => !NO_MEETING_BANKS.has(b.key));
    const mine = banks.filter((b) => b.side === mySide), his = banks.filter((b) => b.side === peer.side);
    if (!stuckHere && mine.some((b) => this.isMeetingHeld(peer.name, b.tile)))
      return null;
    const tunnel = this.isMountainTunnelOpen();
    if (!stuckHere && !tunnel && this.bestAnyTeleportFor?.(DOCK_BY_SIDE[peer.side], false))
      return null;
    const waiting = Object.keys(this.qmSession?.plan ?? {}).filter((id) => this.mesh.peers.get(id)?.side === peer.side).length;
    const crossing = (tunnel ? planarDist(here, TUNNEL[mySide].top) + TUNNEL_TILES : planarDist(here, DOCK_BY_SIDE[mySide]) + BOAT_TILES) / Math.max(1, waiting);
    const landing = tunnel ? TUNNEL[peer.side].out : DOCK_BY_SIDE[peer.side];
    const botOver = byTunnel ? planarDist(peer.tile, TUNNEL[peer.side].top) + TUNNEL_TILES : planarDist(peer.tile, DOCK_BY_SIDE[peer.side]) + BOAT_TILES;
    const botLands = byTunnel ? TUNNEL[mySide].out : DOCK_BY_SIDE[mySide];
    const best = (list, both, lost) => list.map((bank) => ({ bank, both: both(bank), lost: lost(bank) })).sort((a, b) => a.lost - b.lost)[0];
    // There the bot is only called when he has crossed, until then it goes on with its work
    const there = (b) => Math.max(planarDist(landing, b.tile), planarDist(peer.tile, b.tile));
    const stay = best(his, (b) => crossing + there(b), (b) => crossing + 2 * there(b) + planarDist(peer.tile, b.tile));
    const way = (b) => botOver + planarDist(botLands, b.tile);
    const both = (b) => Math.max(planarDist(here, b.tile), way(b));
    const over = best(mine.filter((b) => !this.isMeetingHeld("", b.tile) && !this.isMeetingHeld(peer.name, b.tile)), both, (b) => 2 * both(b) + way(b));
    if (!over || (!stuckHere && (over.both + CLEARLY_SOONER > stay.both || over.lost + CLEARLY_SOONER > stay.lost)))
      return null;
    return { name: over.bank.name, tile: getTileCoords(over.bank.tile), side: mySide, inPlace: false };
  },

  // A bank that one of the two could not reach is left out for half an hour: for this bot, and for all when he is the one.
  noteMeetingFailed(peerName, tile, his = false, now = Date.now()) {
    if (!tile)
      return;
    const fails = this.mesh.qmMeetFails ??= new Map();
    for (const who of his ? ["", normalizeName(peerName)] : [normalizeName(peerName)])
      fails.set(`${who}@${tile.x},${tile.z}`, now + MEET_HOLD_MS);
    this.log(`mesh qm: ${his ? "I" : peerName} can't get to the bank at ${tile.x}, ${tile.z} - meeting somewhere else next time`);
  },

  isMeetingHeld(peerName, tile, now = Date.now()) {
    return (this.mesh?.qmMeetFails?.get(`${normalizeName(peerName)}@${tile.x},${tile.z}`) ?? 0) > now;
  },

  // Step-wise travel to a meeting place, by boat when the mountain is in the way. "arrived" | "in_progress" | "failed"
  async stepTravelToMeet(tile, name, radius = 5) {
    if (isWithinTile(tile, radius))
      return "arrived";
    if (planarDist(tile, TRADING_HUB_TILE) === 0)
      return this.stepTravelToSeersHub(true, radius);
    await this.disembarkShipIfNeeded();
    if (isGnomeStrongholdTile(localTile()) && (localTile()?.level ?? 0) > 0)
      await this.descendUpperFloorIfNeeded(tile, false);
    const here = localTile();
    if (!here)
      return "in_progress";
    if (isKaramjaTile(tile)) {
      const state = await this.stepTravelToKaramja();
      if (state !== "arrived")
        return state;
    } else if (isKaramjaTile(here) || isEntranaTile(here) || isZanarisTile(here) || isHeroesBasementTile(here)
      || !isSameSideOfMountain(here, tile)) {
      const state = await this.crossMountainViaBoatBridge(meshRegionForTile(tile));
      if (state !== "arrived")
        return state;
    }
    this.status = `walking to ${name}`;
    const ok = await this.safeWalkNear(tile, Math.min(2, radius), name);
    if (isWithinTile(tile, radius))
      return "arrived";
    return ok ? "in_progress" : "failed";
  },

  // The Quartermaster works from the nearest bank; buying from players only happens at Seers' Village.
  qmBase() {
    const seers = { name: TRADING_HUB_NAME, tile: TRADING_HUB_TILE };
    const base = this.canQuartermasterUseHub() ? seers : (this.resolveNearestBank(true) ?? seers);
    return this.isQmBaseHeld(base.tile) ? this.otherQmBase() ?? base : base;
  },

  // The nearest bank on this side of the mountain that is not left out just now.
  otherQmBase() {
    const here = getTileCoords(localTile());
    const side = here && meshRegionForTile(here);
    return here ? BANKS_2004_LIST.filter((b) => b.side === side && !NO_MEETING_BANKS.has(b.key) && !this.isQmBaseHeld(b.tile))
      .sort((a, b) => planarDist(here, a.tile) - planarDist(here, b.tile))[0] ?? null : null;
  },

  // Two lists of banks can differ by a tile or two about where a bank is.
  isQmBaseHeld(tile, now = Date.now()) {
    return (this.mesh.qmBaseHolds ?? []).some((h) => h.until > now && planarDist(h, tile) <= 6);
  },

  holdQmBase(tile, now = Date.now()) {
    this.mesh.qmBaseHolds = [...(this.mesh.qmBaseHolds ?? []).filter((h) => h.until > now), { x: tile.x, z: tile.z, level: tile.level ?? 0, until: now + QM_BASE_HOLD_MS }];
  },

  isAtQmBase() {
    return isWithinTile(this.qmBase().tile, 6);
  },

  async stepToQmBase() {
    const base = this.qmBase();
    return this.stepTravelToMeet(base.tile, base.name);
  },

  // Brings the Quartermaster to the bot's side before he calls it, so it doesn't stand waiting for a boat trip.
  // Returns true once he is there.
  async crossToQmSide(qm, meet) {
    if (meet.side === "karamja" || meshRegionForTile(localTile()) === meet.side) {
      qm.crossTo = null;
      qm.sideFails = 0;
      if (this.mesh.qmNoCross?.side === meet.side && meet.side === meshRegionForTile(localTile()))
        this.mesh.qmNoCross = null;
      return true;
    }
    if (qm.crossTo !== meet.side) {
      qm.crossTo = meet.side;
      this.log(`mesh qm: nobody left to serve here - going to the ${meet.side} side`);
    }
    this.status = `QM: on the way to the ${meet.side} side`;
    const state = await this.crossMountainViaBoatBridge(meet.side);
    qm.sideFails = state === "failed" ? (qm.sideFails ?? 0) + 1 : 0;
    return false;
  },

  // ---- Plan: who is getting what ------------------------------------------------------------------
  // Published with every heartbeat, so a bot doesn't walk to a shop for something already on its way.
  refreshQmPlan(peers) {
    const qm = this.qmSession;
    if (!qm)
      return;
    const share = this.noteQmOwed(peers);
    const queued = new Set([...qm.shopQueue, ...qm.hubQueue].map((e) => e.forId ?? e.id));
    qm.plan = {};
    for (const p of peers) {
      if (qm.servicedPeers.has(p.peerId))
        continue;
      const ids = p.items.map((it) => it.id).filter((id) => queued.has(id) || share.get(p.peerId)?.has(id));
      if (p.resupply && ids.length > 0)
        ids.push(RESUPPLY_MARK);
      if (ids.length > 0)
        qm.plan[p.peerId] = ids;
    }
    return share;
  },

  // Deals out what lies in his bank, each piece once: bot -> the item it wants -> [what it gets for that, how many]. First
  // those who stand and wait, then the free ones, then the busy ones, then those who did not come before, last those who had
  // their turn in this round.
  qmShareOut(peers) {
    const turn = (p) => {
      const seen = this.mesh.peers.get(p.peerId);
      if (this.qmSession?.servicedPeers?.has(p.peerId))
        return 4;
      if (p.resupply || seen?.waitsForQm > 0)
        return 0;
      return this.isQmPeerPaused(p.name) ? 3 : seen?.qmBusy ? 2 : 1;
    };
    const left = new Map();
    const share = new Map();
    const deal = (p, rows) => {
      const ids = share.get(p.peerId) ?? new Map();
      for (const it of rows) {
        let need = Math.max(1, it.qty || 1);
        for (const id of new Set([it.id, ...(QM_QUEST_ANYOF[it.id] ?? [])])) {
          const take = Math.min(need, left.get(id) ?? this.qmSpareBankCount(id, false));
          left.set(id, (left.get(id) ?? this.qmSpareBankCount(id, false)) - take);
          need -= take;
          if (take > 0)
            ids.set(it.id, [...(ids.get(it.id) ?? []), [id, take]]);
        }
      }
      if (ids.size > 0)
        share.set(p.peerId, ids);
    };
    // Among those who can come now, what a quest is waiting for goes before everything else; the older request first.
    const order = [...peers].map((p) => [p, turn(p)]).sort(([a, x], [b, y]) => x - y || (a.order?.since ?? 0) - (b.order?.since ?? 0));
    const groups = [order.filter(([, t]) => t <= 1), ...[2, 3, 4].map((t) => order.filter(([, other]) => other === t))];
    for (const group of groups) {
      for (const [p] of group)
        deal(p, p.items.filter((it) => it.now > 0).map((it) => ({ id: it.id, qty: it.now })));
      for (const [p] of group)
        deal(p, p.items.filter((it) => it.qty > (it.now ?? 0)).map((it) => ({ id: it.id, qty: it.qty - (it.now ?? 0) })));
    }
    return share;
  },

  // The bots whose things lie ready in his bank. They wait for him when their quest is done (holdForQuartermaster).
  noteQmOwed(peers) {
    const share = this.qmShareOut(peers);
    this.mesh.qmOwed = [...share.keys()];
    this.noteQmAcks?.(peers, share);
    return share;
  },

  // Things for the others come before a new quest of his own, unless nobody has come for them in twenty minutes.
  qmQuestsCanWait(now = Date.now()) {
    if (!this.isActiveQuartermasterLeader())
      return false;
    if (this.fleetReady && !this.fleetReady(now))
      return true; // the others are still coming
    if (!this.mesh.qmOwed?.length)
      return false;
    this.mesh.qmOwnQuestAfter ??= now + QM_OWN_QUEST_MS;
    return now < this.mesh.qmOwnQuestAfter;
  },

  // Between two jobs: the Quartermaster has things for us, so stay free for a moment instead of vanishing into the next quest.
  holdForQuartermaster(now = Date.now()) {
    if (!this.canHoldForQuartermaster(now))
      return false;
    this.qmHold = { at: now, done: this.mesh.transfersCompleted };
    this.mode = "waiting";
    this.log("the Quartermaster has things for me - staying free for a moment");
    return true;
  },

  canHoldForQuartermaster(now = Date.now()) {
    if (!this.isMeshEnabled() || this.isSkipped?.("activity:mesh") || this.isDesignatedQuartermaster() || this.meshTransfer || !this.hasAuditedBankOnce || now < (this.mesh.qmHoldAfter ?? 0) || this.qmBusyReason())
      return false;
    const qm = this.onlineQuartermaster();
    if (!qm?.qmOwed?.includes(this.mesh.peerId) || qm.mode === "native_quest" || qm.side !== meshRegionForTile(localTile()))
      return false;
    // He serves one at a time, so only a few stand in line. The others go on and ask again after their next job.
    if (this.meshSameWorldPeers(now).filter((p) => p.waitsForQm > 0).length >= QM_HOLD_LINE)
      return false;
    return true;
  },

  // Many monsters attack by themselves, so among them the fighting never stops. The bot finishes the opponent it has, takes no
  // new one and goes to its bank, as it does without food. True when it leaves.
  leaveFightForQm(job, now = Date.now()) {
    if (!this.qmBreakWanted(now)) {
      job.qmFoe = null;
      return false;
    }
    const foe = Npcs.query().where((npc) => npc.valid() && npc.targetsMe() && !(npc.health === 0 && npc.snap?.totalHealth > 0));
    job.qmFoe ??= foe.nearest()?.index ?? -1;
    if (job.qmFoe >= 0 && foe.where((npc) => npc.index === job.qmFoe).nearest())
      return false;
    job.qmFoe = null;
    job.qmLeave = now;
    job.phase = "bank";
    job.walkTries = 0;
    this.log("the Quartermaster has something for me - leaving the fight for the bank");
    return true;
  },

  // True when the bot has really begun to leave: it is finishing its last opponent, or walking away from the monsters.
  isLeavingFight(now = Date.now()) {
    const job = this.activeJob;
    return ["combat", "pvm_camp"].includes(this.mode) && (job?.qmLeave > 0 || (job?.qmFoe ?? -1) >= 0) && Skills.hpFraction() > 0.5 && this.qmBreakWanted(now);
  },

  // The way out in short stretches: on a long walk the bot would not hear him. False when the usual way to the bank has to do.
  async walkOffForQm(job) {
    const here = localTile(), bank = this.resolveNearestBank();
    if (!job.qmLeave || !here || !bank || isWithinTile(bank.tile, 6) || (here.level ?? 0) > 0 || !this.qmBreakWanted()
      || [isKaramjaTile, isCrandorTile, isEntranaTile, isZanarisTile, isHeroesBasementTile, isGnomeStrongholdTile].some((f) => f(here) !== f(bank.tile)))
      return false;
    this.status = `going towards ${bank.name} for the Quartermaster`;
    if (await this.leaveCampDungeonIfNeeded(bank.tile))
      await walkNear(bank.tile, 2, false, QM_LEG_MS);
    return true;
  },

  // Far enough from the monsters: none is after the bot, and none of their kind is near.
  isClearOfFight(job) {
    if (this.isNearAnyBank(8))
      return true;
    if (this.mode === "thieving" || this.mode === "earn_gold")
      return !Npcs.query().where((npc) => npc.valid() && npc.targetsMe()).within(QM_CLEAR_TILES).nearest(); // the victims don't come after us
    const kind = lcName(job?.campKey === "chaosdruid" ? "Chaos druid" : PVM_CAMPS[job?.campKey]?.npc ?? job?.tier?.target ?? "");
    return !!job?.qmLeave && !Npcs.query().where((npc) => npc.valid() && (npc.targetsMe() || lcName(npc.name) === kind)).within(QM_CLEAR_TILES).nearest();
  },

  // Out of the fight: the training is put aside for the delivery, or for the look into the bank that he asked for.
  breakForQuartermaster(now = Date.now()) {
    if (!["combat", "pvm_camp", "thieving", "earn_gold"].includes(this.mode) || this.momentReason() || Bank.isOpen() || !this.qmBreakWanted(now) || !this.isClearOfFight(this.activeJob))
      return false;
    this.mesh.breakSince = 0;
    if (!this.mesh.auditOwed) {
      if (this.activeJob)
        this.activeJob.qmLeave = 0;
      this.suspendTaskForQuartermaster("the delivery");
      this.activeJob = null;
      return this.holdForQuartermaster(now);
    }
    this.status = "free for the Quartermaster's bank check";
    this.mesh.breakSince = now;
    return true;
  },

  // Returns true while waiting.
  async runQmHold(now = Date.now()) {
    const { at, done } = this.qmHold;
    const qm = this.onlineQuartermaster();
    const coming = qm?.qmPlan?.[this.mesh.peerId];
    const got = this.mesh.transfersCompleted > done;
    // Several can step into the line at the same moment. Once they see each other, all but the first few go on.
    const ahead = this.meshSameWorldPeers(now).filter((p) => p.waitsForQm > 0 && (p.waitsForQm < at || (p.waitsForQm === at && p.peerId < this.mesh.peerId))).length;
    if (!got && ahead >= QM_HOLD_LINE) {
      this.qmHold = null;
      this.mesh.qmHoldAfter = now + 60000;
      this.log("enough bots wait for the Quartermaster - going on, he keeps my things");
      this.needsReaudit = true;
      return false;
    }
    if (!got && qm && now - at < (coming ? QM_HOLD_COMING_MS : QM_HOLD_MS) && !Game.inCombat() && Skills.hpFraction() > 0.5
      && (now - at < 15000 || qm.qmOwed?.includes(this.mesh.peerId))) {
      this.status = "waiting for the Quartermaster's delivery";
      noteAlive(); // on purpose, with a time limit
      this.wd.at = now;
      await Execution.delayTicks(2);
      return true;
    }
    this.qmHold = null;
    this.mesh.qmHoldAfter = got ? 0 : now + QM_HOLD_PAUSE_MS;
    this.log(got ? "delivery received - going on" : "no delivery now - going on, he keeps my things");
    this.needsReaudit = true;
    return false;
  },

  // Buys nothing that a bot has got, or is fetching, in the meantime.
  trimQmShopQueue(qm, now = Date.now()) {
    if (now - (qm.trimmedAt ?? 0) < 10000)
      return;
    qm.trimmedAt = now;
    const demand = this.collectFleetGearDemand(now, true, true);
    this.refreshQmPlan(demand.peers);
    const wanted = new Map((qm.stockUp ? this.qmPlanAhead(now) : demand.totals).map((t) => [t.id, t.totalQty]));
    for (const entry of qm.shopQueue) {
      const carried = countHeld(idsForItem(entry.id));
      const forId = entry.forId ?? entry.id; // a plateskirt for platelegs: two rows for one wish
      const twin = qm.shopQueue.reduce((sum, e) => sum + (e !== entry && (e.forId ?? e.id) === forId && qm.shopQueue.indexOf(e) < qm.shopQueue.indexOf(entry) ? e.qty : 0), 0);
      const twinCarried = entry.forId ? (QM_QUEST_ANYOF[forId] ?? []).reduce((sum, id) => sum + (id !== entry.id ? countHeld(idsForItem(id)) : 0), 0) : 0;
      const need = Math.max(0, (wanted.get(forId) ?? 0) - this.qmTotalSpareWithAnyOf(forId, false) - carried - twinCarried - twin);
      if (need < entry.qty) {
        this.log(`mesh qm: ${need > 0 ? `only ${need}` : "no more"} x ${itemName(entry.id)} to buy - the bots have the rest`);
        entry.qty = need;
      }
    }
    qm.shopQueue = qm.shopQueue.filter((e) => e.qty > 0);
  },

  // What this bot is fetching itself right now.
  currentMeshGetting() {
    const job = this.activeJob;
    // A gathering job carries its source instead of a type; things gathered for the Quartermaster are not for us
    return job && typeof job.id === "number" && !job.qmJob && !job.training && (job.source || ["shop", "pickup", "supply"].includes(job.type)) ? [job.id] : [];
  },

  onlineQuartermaster() {
    const mine = this.mesh?.standInQm || this.assignedQmName?.();
    return this.meshSameWorldPeers().find((p) => p.meshRole === "quartermaster" && (!mine || (p.normName || normalizeName(p.name)) === mine)) ?? null;
  },

  // True while the Quartermaster, on our side of the mountain, is bringing this item. After five minutes we go ourselves.
  isQmBringing(id) {
    const now = Date.now();
    const holds = this.mesh.qmHolds ??= new Map();
    const qm = this.onlineQuartermaster();
    if (!qm?.qmPlan?.[this.mesh.peerId]?.includes(id) || qm.side !== meshRegionForTile(localTile()))
      return false;
    const since = holds.get(id);
    if (since === undefined || now - since > QM_HOLD_FORGET_MS) {
      holds.set(id, now);
      this.log(`${itemName(id)}: the Quartermaster is bringing it - not buying it myself`);
      return true;
    }
    return !!this.mustAskQm?.() || now - since < RESUPPLY_WAIT_MS;
  },

  // ---- Asking for a delivery on the spot -----------------------------------------------------------
  hasFareRequest(now = Date.now()) {
    return !!this.fareRequest && now - this.fareRequest.at < FARE_REQUEST_VALID_MS && invCoins() < this.fareRequest.gp + (this.fareRequest.had ?? 0);
  },

  // A place another player can walk to and stand in safely.
  isResupplySpot(tile) {
    const c = getTileCoords(tile);
    return !!c && c.level === 0 && c.z < 6400 && !Game.inCombat() && !isInWhiteWolfPass(tile) && !isEntranaTile(tile);
  },

  // What to publish: { items: [[id, qty]], food, tile, at }, or null.
  meshResupplyRequest() {
    const tile = getTileCoords(localTile());
    if (!this.isMeshEnabled() || !this.isResupplySpot(tile))
      return null;
    if (this.resupply?.items)
      return { items: this.resupply.items, food: this.resupply.food, tile, at: this.resupply.since };
    if (this.hasFareRequest())
      return { items: [[COINS_ID, Math.min(250, this.fareRequest.gp)]], food: 0, tile, at: this.fareRequest.at };
    return null;
  },

  // A started quest is short of something: stay here when the Quartermaster is near enough to bring it.
  startResupplyWait(aioId) {
    const now = Date.now();
    const qm = this.onlineQuartermaster();
    const here = localTile();
    if (!qm?.tile || now < (this.resupplyPausedUntil ?? 0) || !this.hasAuditedBankOnce || !this.isResupplySpot(here))
      return false;
    if (normalizeQuestStatus(this.liveQuestStatusByAioId(aioId)) !== "in_progress" || qm.side !== meshRegionForTile(here) || planarDist(qm.tile, here) > RESUPPLY_MAX_DIST)
      return false;
    this.resupply = { aioId, since: now, items: null, food: 0 };
    this.forceBankAudit = false; // that would walk us away; done after all when nobody comes
    return true;
  },

  endResupply(why) {
    if (!this.resupply)
      return;
    this.log(`delivery on the spot: ${why}`);
    this.resupply = null;
    this.resupplyPausedUntil = Date.now() + RESUPPLY_PAUSE_MS;
    this.forceBankAudit = true;
    this.needsReaudit = true;
  },

  // Returns true while waiting.
  async runResupplyWait() {
    const r = this.resupply;
    const now = Date.now();
    if (!r.items) {
      await this.refreshPlanFromLocalState(false);
      const qs = this.questStatuses.find((s) => s.quest.aioId === r.aioId);
      r.items = (qs?.missingItems ?? []).filter((m) => m.qty > 0).map((m) => [m.id, m.qty]);
      const short = qs ? this.questFightShortfall(qs.quest) : null;
      for (const { id, qty } of short?.kind === "ammo" ? short.missing : []) { // the bow, arrows or runes of the fight
        const have = r.items.find(([other]) => other === id);
        if (have)
          have[1] = Math.max(have[1], qty);
        else
          r.items.push([id, qty]);
      }
      r.food = short?.kind === "food" ? Math.min(20, short.missing) : 0;
      if (r.items.length === 0 && r.food === 0) {
        this.endResupply("nothing a delivery can solve");
        return false;
      }
      r.since = now;
      this.log(`waiting here for the Quartermaster: ${[...r.items.map(([id, qty]) => `${qty} x ${itemName(id)}`), ...(r.food ? [`${r.food} food`] : [])].join(", ")}`);
    }
    const qm = this.onlineQuartermaster();
    let stop = "";
    if (now - r.since > RESUPPLY_WAIT_MS)
      stop = "nobody came in 5 minutes - going on without it";
    else if (!this.isResupplySpot(localTile()) || Skills.hpFraction() < 0.5)
      stop = "not safe here - going on without it";
    else if (!qm || qm.side !== meshRegionForTile(localTile()))
      stop = "the Quartermaster is gone or across the mountain - going on without it";
    else if (now - r.since > RESUPPLY_ANSWER_MS && !qm.qmPlan?.[this.mesh.peerId]?.includes(RESUPPLY_MARK))
      stop = "the Quartermaster can't bring it now - going on without it";
    if (stop) {
      this.endResupply(stop);
      return false;
    }
    this.status = `waiting for the Quartermaster (${Math.round((RESUPPLY_WAIT_MS - (now - r.since)) / 1000)}s)`;
    noteAlive(); // on purpose, with a time limit
    this.wd.at = now;
    await Execution.delayTicks(2);
    return true;
  },

  // The bundle of a delivery on the spot: only what we asked for, and only what fits, as notes are no use here. One item
  // can be both a quest item and food (bread): the quest's part is counted first, for all items, and food gets the rest.
  verifyResupplyItems(items) {
    const ask = this.meshResupplyRequest();
    if (!ask)
      return [];
    let room = invFree();
    const rows = items.map(([id, rawQty, nm]) => ({ id, left: Math.max(1, rawQty || 1), qty: 0, name: nm || itemName(id) }));
    const take = (row, want) => {
      const stackable = isMeshTransferStackable(row.id);
      const slots = stackable && row.qty > 0 ? 0 : 1; // a second part joins the stack
      const qty = room < slots ? 0 : Math.min(want, row.left, stackable ? Infinity : room);
      if (qty <= 0)
        return 0;
      room -= stackable ? slots : qty;
      row.left -= qty;
      row.qty += qty;
      return qty;
    };
    const quest = ask.items.map(([id, qty]) => ({ id, qty }));
    for (const same of [(q, id) => q.id === id, (q, id) => !!QM_QUEST_ANYOF[q.id]?.includes(id)]) {
      for (const row of rows) {
        for (const q of quest) {
          if (same(q, row.id))
            q.qty -= take(row, q.qty);
        }
      }
    }
    let food = ask.food;
    for (const row of rows) {
      if (FOOD_RANK.has(lcName(row.name)))
        food -= take(row, food);
    }
    return rows.filter((r) => r.qty > 0).map(({ id, qty, name }) => ({ id, qty, actualQty: qty, cat: "resupply", name, itemIds: idsForItem(id), noted: false, preHeld: countHeld(idsForItem(id)) }));
  },

  // ---- Quartermaster side ---------------------------------------------------------------------------
  // The items to bring for a request; food is whatever cooked food he has most of.
  resupplyItems(request, maxQty = 0) {
    const items = (request.items ?? [])
      .filter((r) => Array.isArray(r) && typeof r[0] === "number" && r[1] > 0)
      .map(([id, qty]) => ({ id, qty: Math.min(maxQty || qmMaxQty(id), qty), cat: "quest", estCost: 100, prio: 200 }));
    if (request.food > 0) {
      const rankOf = (id) => FOOD_RANK.get(lcName(this.idNames.get(id) ?? itemName(id)));
      const best = [...this.cachedBankOnly]
        .filter(([id, qty]) => qty > QM_OWN_FOOD && rankOf(id) !== undefined)
        .sort((a, b) => rankOf(a[0]) - rankOf(b[0]) || b[1] - a[1])[0];
      if (best)
        items.push({ id: best[0], qty: Math.min(request.food, best[1] - QM_OWN_FOOD), cat: "quest", estCost: 100, prio: 190 });
    }
    return items;
  },

  qmSpareCoins() {
    const inBank = Bank.isOpen() ? (Bank.items().find((i) => i?.id === COINS_ID)?.count ?? 0) : (this.cachedBankOnly.get(COINS_ID) ?? 0);
    return Math.max(0, inBank - QM_OWN_COINS);
  }
};
