// src/mesh/quartermaster/election.js: Single-leader Quartermaster election & peer eligibility
import { cleanUsername, normalizeName } from "../../core/chatParsers.js";
import { COINS_ID } from "../../data/items.js";

export const qmElectionMethods = {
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
  }
};
