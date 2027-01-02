// src/activities/skills/dropCatch.js: "Drop items for XP" - 3-tick training drops its catch instead of banking it (off by default)
import { Execution, Inventory, Skills } from "@rs2b0t/api";
import { invCountById, invFull, noteAlive } from "../../core/abiHelpers.js";
import { TICK_KNIFE_ID, TICK_LOG_ID } from "../../core/tickManipulation/clientPort.js";
import { itemName } from "../../data/items.js";
import { SUPPLY_RECIPES } from "../../data/supplies.js";

const MIN_DROPS = 10; // with fewer to drop, the pack holds too much else and belongs at the bank
const DROPS_PER_TURN = 5; // then the main loop has its turn: it reads what the other bots and the Quartermaster sent
const MAX_REFUSED = 3; // turns in a row in which none could be dropped
const LOG_XP = { 1511: 25, 1521: 37.5, 1519: 67.5, 1517: 100, 1515: 175, 1513: 250 };

const looseLogs = (id) => Inventory.items().filter((held) => held.id === id && !held.noted && (held.count ?? 1) === 1);

export const dropCatchMethods = {
  // Only together with a 3-tick method, and only for the XP. Anything gathered for somebody goes to the bank.
  dropsCatch(job) {
    return this.settings.bool("dropItemsForXp", false) === true && job?.training === true && !this.isTickResting() && this.wantsTimedChopping(job);
  },

  // The plan, a quest, the Quartermaster or another bot wants it, or something that is made of it.
  isCatchWanted(id) {
    const uses = (item, depth = 0) => item === id || (depth < 6 && (SUPPLY_RECIPES[item]?.inputs ?? []).some(([part]) => uses(part, depth + 1)));
    const m = this.mesh;
    const asked = [...this.questWantedIds, m?.myOrder?.id, ...(m?.qmJobItems?.keys() ?? []), ...(this.meshTransfer?.bundle ?? []).map((b) => b.id)];
    for (const stock of [this.wantedMap, this.readyQuestNeeds, this.questReserved, this.fleetStock])
      asked.push(...[...stock].filter(([, qty]) => qty > 0).map(([item]) => item));
    for (const qs of this.questStatuses)
      if (qs.state !== "COMPLETE")
        asked.push(...(qs.quest?.items ?? []).flatMap((item) => [item.id, ...(item.anyOf ?? [])]));
    if (this.isMeshEnabled()) {
      const world = this.peekMeshWorld();
      const peers = this.meshSameWorldPeers(Date.now(), world);
      for (const orders of [m.qmJobs, ...peers.map((p) => p.qmJobs), ...(m.inboundQueue ?? []).map((pkt) => pkt?.peer?.qmJobs)]) // his orders, read or not, whoever has them
        asked.push(...Object.values(orders ?? {}).map((order) => order?.id));
      for (const peer of peers) { // and what he makes orders of
        const list = this.readPeerBankCache(peer.peerId, Date.now(), world);
        asked.push(...[...(list?.readyQuestNeeds ?? []), ...(list?.next ?? [])].map(([item]) => item));
      }
    }
    return asked.some((item) => uses(Number(item)));
  },

  // Before and after each turn of the job. All logs are its catch, however they were chopped, but for those it can't know
  // to be: "kept" says how many. They were there when it began, or came in between two turns without XP for them.
  startCatchTurn(job) {
    if (!this.dropsCatch(job)) {
      this.ownCatch = null;
      return;
    }
    const held = invCountById(job.id);
    let c = this.ownCatch;
    // A new plan makes a new job of the same work, which changes nothing. With the bank read meanwhile, something else was done.
    if (c?.job.id !== job.id || (c.job !== job && c.bank !== this.cachedBankOnly))
      c = this.ownCatch = { kept: held, held, xp: Skills.xp("woodcutting"), chopped: 0, drops: 0, refused: 0, dropping: false };
    c.job = job;
    const more = held - c.held; // such as the log of the last click, or those chopped while the player had it paused
    if (more > 0) {
      const paid = Math.round((Skills.xp("woodcutting") - c.xp) / (LOG_XP[job.id] ?? Infinity));
      const late = Math.min(more, Math.max(0, paid - c.chopped));
      c.chopped += late;
      c.kept += more - late;
    }
    c.drops = 0;
    this.noteCatch(c, held);
  },

  endCatchTurn(job) {
    const c = this.ownCatch;
    if (c?.job !== job)
      return;
    const held = invCountById(job.id);
    c.chopped += Math.max(0, held - c.held + c.drops);
    this.noteCatch(c, held);
  },

  noteCatch(c, held) {
    c.kept = Math.min(c.kept, held);
    c.held = held;
    c.bank = this.cachedBankOnly; // a new one each time the bank is read
  },

  // How many may be dropped, and how many are not its catch. One plain log always stays for the next batch.
  catchInPack(job) {
    const c = this.ownCatch, loose = looseLogs(job.id).length;
    const kept = c?.job.id === job.id ? c.kept : loose;
    return { kept, own: Math.max(0, loose - Math.max(kept, job.id === TICK_LOG_ID ? 1 : 0)) };
  },

  // From a full pack on, a few in each turn until only what has to stay is left. True: this turn was for dropping. False: to
  // the bank if the pack is full, else on with the job.
  async dropCatch(job) {
    const c = this.ownCatch;
    if (c?.job !== job)
      return false;
    if (!invFull() && !c.dropping) {
      c.refused = 0;
      return false;
    }
    const { own } = this.catchInPack(job);
    // Without the knife and the log there is no 3-tick chopping. At the bank it packs them.
    if (!this.dropsCatch(job) || [TICK_KNIFE_ID, TICK_LOG_ID].some((id) => invCountById(id) === 0) || own < 1 || (invFull() && own < MIN_DROPS) || c.refused >= MAX_REFUSED) {
      c.dropping = false;
      return false;
    }
    if (this.hasUrgentQmInterrupt())
      return true; // the next turn sees to it
    if (this.isTickPaused(this.timedRun?.at))
      return false; // what it has begun it ends afterwards
    this.meshClaimNode?.(null); // the tree is free for the others meanwhile
    this.status = `dropping ${own} x ${itemName(job.id)} for XP`;
    let dropped = 0;
    for (let i = 0; i < DROPS_PER_TURN && this.catchInPack(job).own > 0; i++) {
      if (this.activeJob !== job || this.skipRequest || this.isPausedByPlayer() || !this.dropsCatch(job) || this.hasUrgentQmInterrupt() || this.isTickPaused(this.timedRun?.at))
        return dropped > 0;
      if (this.isCatchWanted(job.id)) {
        c.dropping = false;
        return dropped > 0;
      }
      const before = looseLogs(job.id);
      await before[0].interact("Drop");
      if (!await Execution.delayUntil(() => looseLogs(job.id).length < before.length, 2400)) {
        if (dropped === 0 && ++c.refused === MAX_REFUSED)
          this.log(`Drop items for XP: ${itemName(job.id)} could not be dropped in ${MAX_REFUSED} tries - ${invFull() ? "banking them" : "chopping on until the pack is full"}`);
        return true; // the next turn tries again
      }
      c.refused = 0;
      c.drops++;
      dropped++;
      c.dropping = this.catchInPack(job).own > 0;
      this.wd.at = Date.now();
      noteAlive();
    }
    return true;
  }
};
