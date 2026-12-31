// src/mesh/quartermaster/qmOrders.js: a bot's request with its revision, and what the Quartermaster answers
import { countHeld, idsForItem } from "../../core/abiHelpers.js";
import { itemName, n } from "../../data/items.js";
import { normalizeQuestStatus } from "../../data/quests.js";

const ANSWER_LOG_MS = 300000;
const STEP_DETOUR_MS = 300000;
const LONG_TRIP_SHOPS = 2;
const LINES_SHOWN = 8;

export const qmOrderMethods = {
  // ---- The bot ----------------------------------------------------------------------------------------
  // The quest these things are for now: the one under way, else the one being prepared.
  orderQuest() {
    const running = this.activeJob?.type === "native_quest" ? this.activeJob.aioId : "";
    const started = this.questStatuses.find((qs) => normalizeQuestStatus(qs.rawStatus) === "in_progress" && qs.missingItems?.length > 0)?.quest.aioId;
    return running || started || this.prepQuestId || "";
  },

  // Published with the list of needs: { rev, since, quest, stage, now: [[id, qty]] }. `now` is what the quest lacks to go on:
  // while a bot waits on the spot, what it asked for there, else what is still missing for that quest. The rest can wait.
  // A new revision when the quest, those amounts or the list change, not with every step.
  meshOrder(rows, now = Date.now()) {
    const quest = this.orderQuest();
    const total = new Map(rows);
    const lacks = this.resupply?.items ?? (this.questStatuses.find((qs) => qs.quest.aioId === quest)?.missingItems ?? []).map((m) => [m.id, m.qty ?? 1]);
    const urgent = lacks.filter(([id]) => total.has(id)).map(([id, qty]) => [id, Math.min(qty, total.get(id))]).sort((a, b) => a[0] - b[0]);
    const sig = JSON.stringify([quest, !!this.resupply, urgent, [...rows].sort((a, b) => a[0] - b[0])]);
    if (sig !== this.order.sig) {
      this.order = { rev: this.order.rev + 1, since: now, sig };
      this.saveState(true);
    }
    return { rev: this.order.rev, since: this.order.since, quest, stage: this.activeJob?.type === "native_quest" ? String(this.activeJob.stage ?? "") : "", now: urgent };
  },

  // His answer to our present list: { rev, state, ready, lines: [[id, there, short now, short later]] }. It only informs: a quest starts when the things are here.
  qmAnswer() {
    const ack = this.onlineQuartermaster()?.qmAcks?.[this.mesh.peerId];
    return ack && ack.rev === this.order.rev ? ack : null;
  },

  qmAnswerText(ack = this.qmAnswer()) {
    if (!ack)
      return "";
    const list = (col) => (ack.lines ?? []).filter((l) => l[col] > 0).map((l) => `${n(l[col])} x ${itemName(l[0])}`).join(", ");
    const missing = list(2);
    const later = list(3);
    const lead = { ready: "has everything I need now", partial: `has ${n(ack.ready)} thing(s) for me`, shopping: "is getting my things", waiting: "has nothing for me yet", unclear: "is checking an unfinished trade with me" }[ack.state];
    return `Quartermaster ${lead}${missing ? `, missing: ${missing}` : ""}${later ? `, later: ${later}` : ""}`;
  },

  noteQmAnswer(now = Date.now()) {
    const ack = this.qmAnswer();
    const key = ack ? `${ack.rev}:${ack.state}:${JSON.stringify(ack.lines)}` : "";
    if (!ack || key === this.mesh.lastAckKey || now - (this.mesh.lastAckLogAt ?? 0) < ANSWER_LOG_MS)
      return;
    this.mesh.lastAckKey = key;
    this.mesh.lastAckLogAt = now;
    this.log(this.qmAnswerText(ack));
  },

  // ---- The Quartermaster --------------------------------------------------------------------------------
  // One answer per bot, from the same division of the stock that he hands out by.
  noteQmAcks(peers, share) {
    const acks = {};
    const queued = new Set([...(this.qmSession?.shopQueue ?? []), ...(this.qmSession?.hubQueue ?? [])].map((e) => e.forId ?? e.id));
    for (const p of peers) {
      if (!p.order?.rev)
        continue;
      const got = (id) => (share.get(p.peerId)?.get(id) ?? []).reduce((sum, [, qty]) => sum + qty, 0);
      const step = p.items.some((it) => it.now > 0);
      const lines = p.items.map((it) => {
        const there = Math.min(it.qty, got(it.id));
        const needNow = step ? it.now ?? 0 : it.qty; // no quest waits: then all of it counts
        const shortNow = Math.max(0, needNow - there);
        return [it.id, there, shortNow, it.qty - there - shortNow];
      });
      const missing = lines.filter((l) => l[2] > 0);
      const ready = lines.reduce((sum, l) => sum + l[1], 0);
      const unclear = this.readLedger?.().open.some((r) => r.state === "uncertain" && r.peer === (this.mesh.peers.get(p.peerId)?.normName ?? ""));
      const state = unclear ? "unclear" : missing.length === 0 ? "ready" : missing.some(([id]) => queued.has(id)) ? "shopping" : ready > 0 ? "partial" : "waiting";
      acks[p.peerId] = { rev: p.order.rev, state, ready, lines: [...missing, ...lines.filter((l) => l[2] === 0 && (l[1] > 0 || l[3] > 0))].slice(0, LINES_SHOWN) };
    }
    this.mesh.qmAcks = acks;
  },

  // Between two shops, with a long way still to go: a free bot on this side could go on with its quest if it had what is in
  // his pack and bank now.
  qmStepReady(qm, now = Date.now()) {
    if (now - (qm.stepDetourAt ?? qm.startedAt) < STEP_DETOUR_MS || new Set(qm.shopQueue.map((e) => e.shopId ?? this.resolveQmShopSource(e.id)?.npc)).size < LONG_TRIP_SHOPS)
      return false;
    const side = this.mesh.peers.size ? this.currentQmSide() : "";
    const left = new Map();
    const have = (id) => left.get(id) ?? this.qmTotalSpareWithAnyOf(id, false) + countHeld(idsForItem(id));
    for (const p of this.collectFleetGearDemand(now, true).peers) {
      const step = p.items.filter((it) => it.now > 0);
      if (!step.length || p.side !== side || this.mesh.peers.get(p.peerId)?.qmBusy || !step.every((it) => have(it.id) >= it.now))
        continue;
      qm.stepDetourAt = now;
      this.log(`mesh qm: ${p.name} can go on with its quest now - bringing that before the other ${qm.shopQueue.length} item type(s)`);
      return true;
    }
    return false;
  }
};
