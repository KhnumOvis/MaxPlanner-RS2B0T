// src/mesh/sharedSites.js: Spreads our own bots over the places where the same monsters or items spawn.
// A place is { tile, capacity }. Without other bots around every place has room, so a lone bot simply takes the nearest.
import { localTile, planarDist } from "../core/abiHelpers.js";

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

  // What the heartbeat announces for the job at hand, or null.
  sharedSiteKey() {
    const site = this.activeJob?.site;
    return site && Date.now() - site.seen < SITE_CLAIM_MS ? site.key : null;
  }
};
