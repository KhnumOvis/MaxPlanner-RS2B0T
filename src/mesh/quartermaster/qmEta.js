// src/mesh/quartermaster/qmEta.js: How long until the bot the Quartermaster waits for is at the meeting bank. Only for the display:
// the bot measures its own way and puts the result in its heartbeat, the Quartermaster's side reads it. Nothing here decides anything.
import { Bank } from "@rs2b0t/api";
import {
  chebyshevDist, getTileCoords, isAltarPlaneTile, isEntranaTile, isKaramjaTile, isSameSideOfMountain, localTile, planarDist
} from "../../core/abiHelpers.js";
import { MESH_PROTOCOL_VERSION, isSameMeshWorld } from "../mesh.js";

const ETA_ARRIVE_TILES = 6; // as in runMeshTransferJob: from here on the bot uses the bank
const ETA_SAMPLE_GAP_MS = 1000; // two heartbeats in the same moment are one look
const ETA_WINDOW_MS = 40000;
const ETA_MIN_SAMPLES = 3;
const ETA_MIN_SPAN_MS = 5000;
const ETA_MIN_GAIN = 5; // tiles nearer
const ETA_MIN_SPEED = 0.25; // tiles a second
const ETA_RUN_SPEED = 10 / 3; // two tiles a tick, nobody is faster
const ETA_RECENT_MS = 9000;
const ETA_STILL_MS = 12000;
const ETA_MAX_SECONDS = 3600;
const ETA_MAX_TILES = 10000;
const ETA_FRESH_MS = 25000;
const ETA_CLOCK_SLACK_MS = 2000;
const ETA_FARE_MS = 120000;
const ETA_RETRY_MS = 30000;
const ETA_SENT_STATES = new Set(["preparing", "travelling", "transit", "recalculating", "delayed", "arrived"]);
const ETA_LABELS = {
  preparing: "Preparing", travelling: "Travelling", transit: "In transit", recalculating: "Recalculating", delayed: "Delayed",
  arrived: "Arrived", ready: "Ready to trade", awaiting: "Awaiting update", enroute: "En route"
};

const isSameEtaTile = (a, b) => !!a && !!b && a.x === b.x && a.z === b.z && (a.level ?? 0) === (b.level ?? 0);

// One look at the bot's own way. Takes the track of the last look and returns the new one; `out` is what goes into the heartbeat.
// obs: { now, peerId, txId, rev, world, tile, target, preparing, crossing }
export function trackEta(track, obs) {
  const { now, tile, target } = obs;
  const rev = obs.rev ?? 0;
  const sameTrip = track?.txId === obs.txId && track.peerId === obs.peerId;
  const samePlan = sameTrip && track.rev === rev && track.world === obs.world && isSameEtaTile(track.target, target);
  const last = sameTrip ? track.samples.at(-1) : null;
  if (samePlan && now >= last.at && now - last.at < ETA_SAMPLE_GAP_MS)
    return track;
  const here = { x: tile.x, z: tile.z, level: tile.level ?? 0, at: now, left: Math.max(0, planarDist(tile, target) - ETA_ARRIVE_TILES) };
  const walking = track?.out?.state === "travelling" || track?.out?.state === "recalculating";
  const moved = last ? planarDist({ ...last, level: here.level }, here) : 0;
  // A teleport, a ladder, another world, order or meeting place: what was measured before says nothing about the rest
  const jumped = !!last && (!samePlan || now < last.at || last.level !== here.level || moved > 4 * (now - last.at) / 1000 + 6);
  const next = {
    peerId: obs.peerId, txId: obs.txId, rev, target: { ...target }, world: obs.world,
    broken: sameTrip && (track.broken || jumped || obs.crossing),
    still: last && !jumped && planarDist({ ...track.still, level: here.level }, here) < 2 ? track.still : here,
    samples: last && !jumped && walking ? [...track.samples.filter((s) => now - s.at <= ETA_WINDOW_MS), here] : [here]
  };
  const tiles = Math.round(here.left);
  const say = (state, seconds = null) => {
    next.out = { state, seconds, tiles: state === "arrived" ? 0 : tiles, sampledAt: now, rev, target: [target.x, target.z, target.level ?? 0] };
    return next;
  };
  const startOver = (state) => {
    next.samples = [here];
    if (state === "preparing" || state === "transit")
      next.still = here; // standing still at a bank or on a ship is part of it
    return say(state);
  };
  if (chebyshevDist(tile, target) <= ETA_ARRIVE_TILES)
    return say("arrived");
  if (obs.preparing)
    return startOver("preparing");
  if (obs.crossing)
    return startOver("transit"); // the straight line to the bank is not the way there
  if (now - next.still.at >= ETA_STILL_MS)
    return startOver("delayed");
  const first = next.samples[0];
  const span = now - first.at;
  const gain = first.left - here.left;
  const speed = Math.min(ETA_RUN_SPEED, gain / (span / 1000));
  if (next.samples.length < ETA_MIN_SAMPLES || span < ETA_MIN_SPAN_MS)
    return say(next.broken ? "recalculating" : "travelling");
  if (next.samples.filter((s) => now - s.at >= ETA_RECENT_MS).at(-1)?.left <= here.left) {
    next.broken = true;
    return startOver("recalculating"); // on a way round: the speed from before is no longer true
  }
  const seconds = Math.max(1, Math.round(here.left / speed));
  if (gain < ETA_MIN_GAIN || speed < ETA_MIN_SPEED || seconds > ETA_MAX_SECONDS)
    return say("recalculating"); // hardly getting nearer
  next.broken = false;
  return say("travelling", seconds);
}

// The heartbeat field as it came in, or null when it is not about this delivery or can't be right.
export function readEta(peer, ep, world, now) {
  const eta = peer?.qmEta;
  if (!eta || typeof eta !== "object" || peer.peerId !== ep.peerId || peer.txId !== ep.txId || !isSameMeshWorld(peer.world, world))
    return null;
  const [x, z, level] = Array.isArray(eta.target) ? eta.target : [];
  if (!isSameEtaTile({ x, z, level }, getTileCoords(ep.meet?.tile)) || (eta.rev ?? 0) !== (ep.rev ?? 0))
    return null;
  if (!ETA_SENT_STATES.has(eta.state) || !Number.isFinite(eta.sampledAt) || eta.sampledAt > now + ETA_CLOCK_SLACK_MS)
    return null;
  if (eta.seconds !== null && !(Number.isFinite(eta.seconds) && eta.seconds >= 0 && eta.seconds <= ETA_MAX_SECONDS))
    return null;
  const tiles = eta.tiles == null ? null : (Number.isInteger(eta.tiles) && eta.tiles >= 0 && eta.tiles <= ETA_MAX_TILES ? eta.tiles : undefined);
  if (tiles === undefined)
    return null;
  return { state: eta.state, seconds: eta.state === "travelling" ? eta.seconds : null, tiles, sampledAt: eta.sampledAt };
}

// What a packet that still waits in the queue says about this delivery: "heartbeat", "ready", "over", or "" when it is for another
// bot, another world or another delivery, or can't be true. The same questions are asked when it is processed.
export function readWaiting(pkt, ep, me, world, now) {
  if (!pkt || pkt.from !== ep.peerId || (pkt.to && pkt.to !== me) || (pkt.v !== MESH_PROTOCOL_VERSION && pkt.v !== 1))
    return "";
  if (!Number.isFinite(pkt.at) || pkt.at > now + ETA_CLOCK_SLACK_MS || (typeof pkt.expiresAt === "number" && now > pkt.expiresAt))
    return "";
  if (pkt.type === "BYE")
    return "over"; // to everybody, and whatever the world: its peerId never comes back
  if (!isSameMeshWorld(pkt.world ?? pkt.peer?.world, world))
    return "";
  if (["HELLO", "HEARTBEAT", "CLAIM_SPOT"].includes(pkt.type))
    return "heartbeat";
  if (pkt.txId !== ep.txId)
    return "";
  if (pkt.type === "TX_CANCEL")
    return "over"; // does not grow old: this delivery is not taken up again
  // A bot that hands things in says TX_READY, all others QM_READY. Without items there is no trade.
  if (pkt.type !== (ep.collect ? "TX_READY" : "QM_READY") || now - pkt.at > ETA_FRESH_MS || !Array.isArray(pkt.items))
    return "";
  const counts = (row) => Array.isArray(row)
    && (!ep.collect || (Number.isSafeInteger(row[1]) && row[1] > 0 && (ep.items ?? []).some(([id]) => id === row[0])));
  return pkt.items.some(counts) ? "ready" : "";
}

export function etaClock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)) || 0;
  const two = (v) => String(v).padStart(2, "0");
  return s < 3600 ? `${two(Math.floor(s / 60))}:${two(s % 60)}` : `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}

// What both displays show. `seen` is the newest good reading, `heardAt` the newest sign of life of any kind.
export function etaView(ep, seen, heardAt, ready, now) {
  let state = seen?.state ?? "enroute"; // a bot of an older version tells no time
  if (ready)
    state = "ready";
  else if (now - (seen?.sampledAt ?? Math.max(heardAt, ep.acceptedAt)) > ETA_FRESH_MS)
    state = "awaiting";
  const left = state === "travelling" && seen.seconds !== null ? Math.max(0, seen.seconds * 1000 - Math.max(0, now - seen.sampledAt)) : null;
  const tiles = (state === "ready" || state === "arrived") ? 0 : (state === "awaiting" || !seen ? null : (seen.tiles ?? null));
  const distance = tiles !== null && tiles > 0 ? `${tiles} ${tiles === 1 ? "tile" : "tiles"}` : "";
  return {
    peerName: ep.peerName, place: ep.meet.name, state, label: ETA_LABELS[state],
    tiles, distance,
    eta: left !== null ? `ETA ~${etaClock(left)}` : state === "travelling" ? "ETA --:--" : "",
    timeout: etaClock(ep.timeoutAt - now)
  };
}

export function etaLogLine(view, room = 72) {
  const distTag = view.tiles > 0 ? `${view.tiles}t · ` : "";
  const tail = ` | ${distTag}${view.eta || view.label} | Timeout ${view.timeout}`;
  const head = `QM · ${view.peerName} → `;
  const space = Math.max(4, room - head.length - tail.length);
  return `${head}${view.place.length > space ? `${view.place.slice(0, space - 1)}…` : view.place}${tail}`;
}

export const qmEtaMethods = {
  // The bot's side, for every heartbeat of a delivery it walks to. Null when it is not on such a way.
  qmEtaForPresence(now = Date.now()) {
    try {
      const tx = this.meshTransfer;
      const comesToHim = tx?.isQmBundle && !tx.inPlace && !tx.confirmed && (tx.role === "receiver") !== !!tx.collect
        && (tx.phase === "prep_bank" || tx.phase === "rendezvous");
      const tile = comesToHim ? getTileCoords(localTile()) : null;
      const target = tile && getTileCoords(tx.bankTile);
      if (!comesToHim)
        this.qmEtaTrack = null;
      if (!target)
        return null;
      const below = (t) => t.z >= 6400;
      this.qmEtaTrack = trackEta(this.qmEtaTrack, {
        now, tile, target, peerId: tx.peerId, txId: tx.txId, rev: tx.rev, world: this.peekMeshWorld(),
        preparing: (!!this.fareRun && now - this.fareRun.lastTick < ETA_FARE_MS) || Bank.isOpen(), // at some other bank
        crossing: below(tile) !== below(target) || isKaramjaTile(tile) !== isKaramjaTile(target) || isEntranaTile(tile) || isAltarPlaneTile(tile)
          || !isSameSideOfMountain(tile, target)
      });
      return this.qmEtaTrack.out;
    } catch (err) {
      this.qmEtaTrack = null;
      this.recordError("qmEta:qmEtaForPresence", err);
      return null;
    }
  },

  // The Quartermaster's side, for every frame: what to show and where, or null. Reads only, also packets that still wait in the
  // queue because he is in the middle of a long step.
  qmEtaForPaint(now = Date.now()) {
    if (now < this.qmEtaRetryAt)
      return null;
    try {
      const where = this.settings.str("qmEtaDisplay", "off");
      const qm = this.qmSession;
      const ep = qm?.phase === "standby" ? qm.enRoutePeer : null;
      if ((where !== "log" && where !== "panel") || !ep?.meet || ep.meet.inPlace || this.meshTransfer) {
        this.qmEtaSeen = null;
        return null;
      }
      const world = this.peekMeshWorld();
      const waiting = (this.mesh.inboundQueue ?? []).map((pkt) => ({ pkt, says: readWaiting(pkt, ep, this.mesh.peerId, world, now) }));
      if (waiting.some((w) => w.says === "over")) {
        this.qmEtaSeen = null;
        return null;
      }
      const meet = getTileCoords(ep.meet.tile);
      const trip = [ep.peerId, ep.txId, ep.rev ?? 0, world, meet?.x, meet?.z, meet?.level].join("|");
      if (this.qmEtaSeen?.trip !== trip)
        this.qmEtaSeen = { trip, best: null, heardAt: 0 }; // what was read for another world, order or place is not shown any more
      const seen = this.qmEtaSeen;
      for (const peer of [this.mesh.peers.get(ep.peerId), ...waiting.filter((w) => w.says === "heartbeat").map((w) => w.pkt.peer)]) {
        if (peer?.peerId !== ep.peerId || peer.txId !== ep.txId || !isSameMeshWorld(peer.world, world))
          continue;
        if (peer.at <= now + ETA_CLOCK_SLACK_MS)
          seen.heardAt = Math.max(seen.heardAt, peer.at);
        const eta = readEta(peer, ep, world, now);
        if (eta && eta.sampledAt > (seen.best?.sampledAt ?? 0))
          seen.best = eta;
      }
      if (where === "panel" && Bank.isOpen())
        return null; // the panel would lie on the bank window; the readings above are kept for afterwards
      return { where, ...etaView(ep, seen.best, seen.heardAt, waiting.some((w) => w.says === "ready"), now) };
    } catch (err) {
      this.noteQmEtaError(err, now);
      return null;
    }
  },

  // A display that fails is left out for a while, so that it does not fill the log with every frame.
  noteQmEtaError(err, now = Date.now()) {
    this.qmEtaRetryAt = now + ETA_RETRY_MS;
    this.recordError("qmEta:display", err);
  }
};
