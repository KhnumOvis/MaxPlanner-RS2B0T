// src/core/tickManipulation/timedChopping.js: 3-tick woodcutting for jobs that still need a lot of logs (off by default)
import { Bank, Game } from "@rs2b0t/api";
import { chebyshevDist, invCountById, nearbyEntTiles, rethrowStop, safeWithdrawById } from "../abiHelpers.js";
import { TICK_KNIFE_ID, TICK_LOG_ID, createTickPort } from "./clientPort.js";
import { gatherClock } from "./clock.js";

const TURN_MS = 6000; // the main loop is never kept waiting longer than this
const TURN_TICKS = 6; // after this many, the next batch is the last one of the turn
const REST_MS = 600000;
const MIN_DEFICIT = 50; // for fewer it isn't worth the two places in the pack

export const timedChoppingMethods = {
  // The one switch for every 3-tick method. Anything but a clear yes is a no.
  areTickMethodsAllowed() {
    return this.settings.bool("useTickMethods", false) === true;
  },

  // Before the first plan is made: captureTickPlan needs to know whether there is anything to capture it for.
  installTickPort() {
    this.tickPort = null;
    if (!this.areTickMethodsAllowed())
      return;
    this.tickPort = createTickPort();
    this.log(this.tickPort ? "3-tick woodcutting is on" : "3-tick woodcutting: this client can't do it - chopping as usual");
  },

  // What the skills are short of, together with the stock that was counted for it. The shortage has that stock taken off
  // already, so later only what came in since is taken off.
  captureTickPlan(reports, stock) {
    this.tickPlan = null;
    if (!this.tickPort)
      return;
    const needs = new Map();
    for (const row of reports)
      for (const { id, qty } of row.need)
        needs.set(id, (needs.get(id) ?? 0) + qty);
    this.tickPlan = { reports, needs, stock: new Map(stock) };
  },

  // How many are still missing, or 0 when a quest, another bot or an old plan has a part in it.
  tickDeficit(id) {
    const plan = this.tickPlan;
    const need = plan?.needs.get(id) ?? 0;
    if (!plan || plan.reports !== this.reports || this.needsReaudit || !(need > 0) || need !== this.wantedMap.get(id)
        || this.fleetStock?.get(id) || this.readyQuestNeeds?.get(id) || this.questWantedIds?.has(id))
      return 0;
    const gained = (this.cachedBankOnly.get(id) ?? 0) + invCountById(id) - (plan.stock.get(id) ?? 0);
    return gained < 0 ? 0 : Math.max(0, need - gained);
  },

  // For the XP always, for the plan while it is short of enough.
  wantsTimedChopping(job) {
    if (!this.tickPort || !this.areTickMethodsAllowed() || job?.source?.kind !== "woodcutting" || job.isQuest || job.qmJob || this.pendingOrder)
      return false;
    return job.training === true || job.tickBulk === true && !job.levelUpFor && this.tickDeficit(job.id) >= MIN_DEFICIT;
  },

  // What stays in the pack at the bank. One plain log is enough, so a pile of them goes in and one comes back.
  tickKitNames() {
    return invCountById(TICK_LOG_ID) === 1 ? ["Knife", "Logs"] : ["Knife"];
  },

  // At the open bank. Only what nobody else has a claim on, and only if both are there.
  async packTickKit() {
    const missing = [TICK_KNIFE_ID, TICK_LOG_ID].filter((id) => invCountById(id) === 0);
    if (!Bank.isOpen() || missing.some((id) => this.unreservedBankCount(id) < 1))
      return;
    for (const id of missing)
      await safeWithdrawById(id, 1);
  },

  // 3-tick and dropping pause meanwhile. Everything else the bot does goes on as it does without them.
  isTickPaused(tile = null) {
    return Game.inCombat() || !!globalThis.rs2b0t?.runner?.ctx?.watchdogHold // the client is busy with a random event
      || (!!tile && nearbyEntTiles(tile, 4).some((t) => chebyshevDist(t, tile) <= 1));
  },

  // After too many unclear answers the bot chops as usual for a while.
  isTickResting() {
    return Date.now() < (this.timedRun?.restUntil ?? 0);
  },

  // One turn at a tree. False: nothing was done, so the ordinary click is due. If something came up during the turn, the
  // tree was chosen before it, so the next pass looks afresh. The same if sending failed: the batch may have gone out.
  async timedChop(job, tree) {
    if (!this.wantsTimedChopping(job))
      return false;
    const at = tree.tile();
    const target = `${tree.id}:${at.x}:${at.z}`;
    const run = this.timedRun ??= { clock: gatherClock(), target: "", restUntil: 0 };
    run.at = at; // dropCatch asks for the tree of the last turn
    if (this.isTickResting() || this.isTickPaused(at))
      return false;
    if (run.target !== target) {
      run.target = target;
      run.clock.newTarget();
    }
    const calledOff = () => this.activeJob !== job || !!this.skipRequest || this.isPausedByPlayer() || this.hasUrgentQmInterrupt() || this.isTickPaused(at);
    let sent = 0, firstTick = null, handsOff = false, failed = false, unsure = false;
    try {
      await this.tickPort.drive(tree, TURN_MS, (seen) => {
        handsOff = calledOff();
        if (handsOff || !seen.ready || !this.wantsTimedChopping(job))
          return { stop: true };
        firstTick ??= seen.tick;
        const order = run.clock.step(seen);
        if (!order?.send)
          return order;
        unsure = true;
        return {
          send: true, stop: seen.tick - firstTick >= TURN_TICKS,
          submitted: (accepted) => {
            unsure = false;
            run.clock.submitted(accepted);
            if (accepted)
              sent++;
          }
        };
      });
    } catch (err) {
      rethrowStop(err);
      this.recordError("timedChop", err);
      failed = true;
    }
    if (failed || run.clock.failed()) {
      const why = failed ? "it ran into an error" : run.clock.refusedTooOften() ? "the client refused it several times" : "no clear answers from the server";
      run.restUntil = Date.now() + REST_MS;
      run.clock.reset();
      this.log(`3-tick woodcutting: ${why} - chopping as usual for 10 min`);
    }
    if (sent > 0)
      this.noteGatherNode(job, tree, true); // it stood at the tree, so it stays with this one
    return sent > 0 || unsure || handsOff || calledOff();
  }
};
