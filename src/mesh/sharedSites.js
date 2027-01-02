// src/mesh/sharedSites.js: Spreads our own bots over shared sites, gathering nodes & agility pipe queues.
// A place is { tile, capacity }. Without other bots around every place has room, so a lone bot simply takes the nearest.
import { Skills } from "@rs2b0t/api";
import { getTileCoords, localTile, planarDist } from "../core/abiHelpers.js";

export const NODE_CLAIM_TTL_MS = 15000;
export const PIPE_ANTI_STARVE_MS = 15000;
const PIPE_SKIP_THRESHOLD_MS = 300000;

function tileOfNode(node) {
  return typeof node?.tile === "function" ? node.tile() : node?.tile ?? node;
}

export function nodeKeyForTile(tile, id = "") {
  const c = getTileCoords(tile);
  if (!c)
    return null;
  return id !== "" && id !== null && id !== undefined
    ? `node:${id}:${c.x},${c.z},${c.level}`
    : `node:${c.x},${c.z},${c.level}`;
}

function compareNodeCoords(a, b) {
  const ca = getTileCoords(tileOfNode(a)) ?? { x: 0, z: 0, level: 0 };
  const cb = getTileCoords(tileOfNode(b)) ?? { x: 0, z: 0, level: 0 };
  return ca.level - cb.level || ca.x - cb.x || ca.z - cb.z;
}

// Deterministically partitions nearby nodes (trees/rocks) across same-world peers at the same spot.
export function assignNodesForPeers(nodes, peersAtSpot, myPeerId) {
  if (!Array.isArray(nodes) || nodes.length <= 1 || !Array.isArray(peersAtSpot) || peersAtSpot.length === 0)
    return Array.isArray(nodes) ? nodes : [];
  const peerIds = [...new Set([String(myPeerId ?? ""), ...peersAtSpot.map((p) => String(p?.peerId ?? "")).filter(Boolean)])].sort();
  const myIdx = peerIds.indexOf(String(myPeerId ?? ""));
  if (peerIds.length <= 1 || myIdx < 0)
    return nodes;
  const sorted = [...nodes].sort(compareNodeCoords);
  return sorted.filter((_, idx) => idx % peerIds.length === myIdx);
}

// Picks the best delegated node for this bot, falling back to any unclaimed/available node so it never sits idle.
export function pickDelegatedNode(nodes, peersAtSpot, myPeerId, hereTile, {
  now = Date.now(),
  nodeClaimTtlMs = NODE_CLAIM_TTL_MS,
  nodeId = ""
} = {}) {
  if (!Array.isArray(nodes) || nodes.length === 0)
    return { node: null, delegated: false };
  const peers = Array.isArray(peersAtSpot) ? peersAtSpot.filter((p) => p && p.peerId !== myPeerId) : [];
  const nearest = (list) => {
    if (!hereTile)
      return list[0] ?? null;
    let best = list[0] ?? null;
    let bestDist = best ? planarDist(hereTile, tileOfNode(best)) : Infinity;
    for (let i = 1; i < list.length; i++) {
      const d = planarDist(hereTile, tileOfNode(list[i]));
      if (d < bestDist) {
        best = list[i];
        bestDist = d;
      }
    }
    return best;
  };
  if (peers.length === 0)
    return { node: nearest(nodes), delegated: false };

  const claimed = new Set();
  for (const p of peers) {
    if (!p.nodeKey)
      continue;
    const at = Number(p.nodeAt ?? p.at ?? 0) || 0;
    if (at > 0 && now - at <= nodeClaimTtlMs)
      claimed.add(p.nodeKey);
  }
  const unclaimed = nodes.filter((n) => {
    const k = nodeKeyForTile(tileOfNode(n), nodeId);
    return !k || !claimed.has(k);
  });
  const pool = unclaimed.length > 0 ? unclaimed : nodes;
  const slice = assignNodesForPeers(pool, peers, myPeerId);
  if (slice.length > 0)
    return { node: nearest(slice), delegated: true };
  return { node: nearest(pool), delegated: false };
}

// Hybrid Gnome pipe queue:
// Tier 0: bots that skipped last lap (pipeMissed or claimedAt offset by PIPE_SKIP_BONUS_MS)
// Tier 1: anti-starvation FIFO once a bot has waited >= antiStarveMs
// Tier 2: highest Agility level first, tie-broken by earlier claimedAt then peerId
export function rankGnomePipeQueue(me, peers, {
  antiStarveMs = PIPE_ANTI_STARVE_MS,
  skipThresholdMs = PIPE_SKIP_THRESHOLD_MS,
  now = Date.now()
} = {}) {
  const toEntry = (p, isMe) => {
    const claimedAt = Number(p?.claimedAt ?? p?.spotClaimedAt ?? p?.at ?? now) || now;
    const waitedMs = typeof p?.waitedMs === "number" ? p.waitedMs : Math.max(0, now - claimedAt);
    const skipped = Boolean(p?.pipeMissed) || (now - claimedAt >= skipThresholdMs);
    const tier = skipped ? 0 : (waitedMs >= antiStarveMs ? 1 : 2);
    return {
      isMe,
      peerId: String(p?.peerId ?? ""),
      agilityLevel: Math.max(1, Number(p?.agilityLevel ?? p?.levels?.agility ?? 1) || 1),
      claimedAt,
      waitedMs,
      skipped,
      tier
    };
  };
  const myEntry = toEntry(me, true);
  const all = [myEntry, ...(Array.isArray(peers) ? peers : []).filter((p) => p && String(p.peerId) !== myEntry.peerId).map((p) => toEntry(p, false))];
  all.sort((a, b) =>
    a.tier - b.tier
    || (a.tier === 2 ? b.agilityLevel - a.agilityLevel : 0)
    || a.claimedAt - b.claimedAt
    || a.peerId.localeCompare(b.peerId)
  );
  const rank = all.findIndex((e) => e.isMe);
  if (rank <= 0)
    return { rank: 0, ahead: 0, reason: myEntry.skipped ? "skipped_first" : "clear" };
  const first = all[0];
  let reason = "fifo";
  if (first.skipped)
    reason = "skipped_first";
  else if (first.tier === 1 && myEntry.tier === 2)
    reason = "anti_starve";
  else if (myEntry.tier === 2 && first.agilityLevel > myEntry.agilityLevel)
    reason = "higher_level";
  return { rank, ahead: rank, reason };
}

const SITE_SETTLE_MS = 20000; // claims of bots that started together need a heartbeat or two to arrive
const SITE_IDLE_MS = 90000;
const SITE_IDLE_HOLD_MS = 5 * 60000;
const SITE_CLAIM_MS = 5 * 60000; // a claim nobody renews, for example because the quest went on to its next stage

export const sharedSiteMethods = {
  // Picks a place for `job`, or keeps the one it has. `busy` keeps it whatever happens (mid-fight, loot on the ground).
  // Returns { site } or, with nowhere to go, { site: null, crowded }.
  pickSharedSite(job, kind, sites, { busy = false } = {}) {
    const now = Date.now();
    const keyOf = (s) => `${kind}:${s.tile.x},${s.tile.z},${s.tile.level ?? 0}`;
    const room = (s) => s.capacity ?? 1;
    const reachable = sites.filter((s) => this.canTravelTo(s.tile));
    const current = reachable.find((s) => keyOf(s) === job.site?.key);
    if (current && (busy || now - job.site.since < SITE_SETTLE_MS || this.sharedSiteRank(job.site.key) < room(current))) {
      job.site.seen = now;
      return { site: current };
    }

    const awake = reachable.filter((s) => now >= (this.siteHolds.get(keyOf(s)) ?? 0));
    const free = (awake.length ? awake : reachable).filter((s) => s !== current && this.meshPeerCountAtSpot(keyOf(s)) < room(s));
    if (!free.length) {
      this.releaseSharedSite(job);
      return { site: null, crowded: reachable.length > 0 };
    }
    const here = localTile();
    const steps = (s) => Math.floor(planarDist(here, s.tile) / 25); // near-equal distances are split between the bots
    const load = (s) => this.meshPeerCountAtSpot(keyOf(s)) / room(s);
    const site = free.sort((a, b) => steps(a) - steps(b) || load(a) - load(b) || this.meshSpotTieBreak(keyOf(a)) - this.meshSpotTieBreak(keyOf(b)))[0];
    if (current)
      this.log(`${kind}: too many of our bots at ${current.tile.x}, ${current.tile.z} - moving to ${site.tile.x}, ${site.tile.z}`);
    job.site = { key: keyOf(site), since: now, seen: now, idleAt: 0 };
    this.meshClaimSpot(job.site.key);
    return { site };
  },

  // How many of our bots claimed this place before us. The last ones to come are the ones to leave.
  sharedSiteRank(key) {
    const mine = this.mesh.lastSpotKey === key ? this.mesh.spotClaimedAt : Date.now();
    return this.meshPeersAtSpot(key).filter((p) => {
      const theirs = p.spotClaimedAt || p.at || 0;
      return theirs !== mine ? theirs < mine : String(p.peerId) < String(this.mesh.peerId);
    }).length;
  },

  // Call after each try. A place where nothing turns up for a while is left alone for five minutes.
  noteSharedSite(job, found) {
    if (!job.site)
      return;
    if (found) {
      job.site.idleAt = 0;
      return;
    }
    job.site.idleAt ||= Date.now();
    if (Date.now() - job.site.idleAt < SITE_IDLE_MS)
      return;
    this.siteHolds.set(job.site.key, Date.now() + SITE_IDLE_HOLD_MS);
    this.releaseSharedSite(job);
  },

  releaseSharedSite(job) {
    job.site = null;
  },

  // Lightweight per-node claim riding on the next heartbeat (no extra packet spam).
  meshClaimNode(nodeKey, now = Date.now()) {
    if (!this.mesh)
      return;
    const next = nodeKey || null;
    if (this.mesh.lastNodeKey === next) {
      if (next)
        this.mesh.nodeClaimedAt = now;
      return;
    }
    this.mesh.lastNodeKey = next;
    this.mesh.nodeClaimedAt = next ? now : 0;
  },

  // Hybrid Gnome Agility pipe rank (skipped-first -> anti-starvation -> highest Agility -> FIFO -> peerId).
  gnomePipeRank(key, job, now = Date.now()) {
    if (!this.isMeshEnabled())
      return { rank: 0, ahead: 0, reason: "clear" };
    const peers = this.meshPeersAtSpot(key);
    if (peers.length === 0)
      return { rank: 0, ahead: 0, reason: "clear" };
    const mine = {
      peerId: this.mesh.peerId,
      agilityLevel: Skills.level("agility"),
      claimedAt: this.mesh.lastSpotKey === key ? this.mesh.spotClaimedAt : now,
      pipeMissed: Boolean(job?.pipeMissed),
      waitedMs: job?.pipeSince ? Math.max(0, now - job.pipeSince) : 0
    };
    return rankGnomePipeQueue(mine, peers, { now });
  },

  // What the heartbeat announces for the job at hand, or null.
  sharedSiteKey() {
    const site = this.activeJob?.site;
    return site && Date.now() - site.seen < SITE_CLAIM_MS ? site.key : null;
  }
};
