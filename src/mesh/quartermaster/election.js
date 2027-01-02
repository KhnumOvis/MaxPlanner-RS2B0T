// src/mesh/quartermaster/election.js: Single-leader Quartermaster election & peer eligibility
import { cleanUsername, normalizeName } from "../../core/chatParsers.js";
import { COINS_ID } from "../../data/items.js";

const QM_GONE_MS = 600000; // away for this long while another Quartermaster is here: that one is followed

export const qmElectionMethods = {
  // Single-leader QM election: if quartermasterName is set, only that account qualifies;
  // if blank and multiple MultiBox tabs share meshRole="quartermaster", elects ONE deterministic leader (active QM -> highest GP -> peerId)
  // while every other tab automatically serves as a peer and obeys QM_SYNC_BANKS & QM_PING!
  // Our own Quartermaster, by the settings or the first one met, keeps his place until he has been gone for ten minutes.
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
      if ((p.meshRole !== "quartermaster" && !(cfgQm && p.normName === cfgQm)) || !p.qmEnabled)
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

    // Prefer an already-active QM session first, then highest bank GP, then deterministic peerId tie-break
    designated.sort((a, b) =>
      (Number(b.qmActive) - Number(a.qmActive))
      || (b.bankCoins - a.bankCoins)
      || String(a.peerId).localeCompare(String(b.peerId))
    );
    const mine = cfgQm || this.assignedQm;
    const him = mine ? designated.find((d) => d.normName === mine) : designated[0];
    if (him) {
      this.mesh.qmGoneSince = 0;
      this.mesh.standInQm = "";
      if (!mine)
        this.noteAssignedQm?.(him.name === him.peerId ? "" : him.name);
      return him;
    }
    if (!mine)
      return null;
    this.mesh.qmGoneSince ||= now;
    const other = designated.find((d) => d.normName && d.name !== d.peerId);
    if (!other || this.stateUnread)
      return null;
    if (now - this.mesh.qmGoneSince < QM_GONE_MS) {
      if (now - (this.mesh.otherQmLogAt ?? 0) > QM_GONE_MS) {
        this.mesh.otherQmLogAt = now;
        this.log(`${other.name} is a Quartermaster too, but mine is ${mine}. If he does not show up within ${QM_GONE_MS / 60000} minutes, I follow ${other.name}`, "warn");
      }
      return null;
    }
    if (!cfgQm) {
      this.assignedQm = "";
      this.noteAssignedQm?.(other.name);
    } else if (this.mesh.standInQm !== other.normName) {
      this.mesh.standInQm = other.normName;
      this.log(`the Quartermaster "${cfgQm}" from the settings is not here - following ${other.name} until he is. Check the name in the settings`, "warn");
    }
    return other;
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
