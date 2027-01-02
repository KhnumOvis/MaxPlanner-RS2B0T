// src/mesh/supplyPolicy.js: only the Quartermaster gets supplies; a bot asks him and trains meanwhile
import { AXES, PICKAXES, Skills } from "@rs2b0t/api";
import { FISHING_GEAR_IDS } from "../data/world.js";
import { itemName, lcName, n } from "../data/items.js";
import { normalizeName } from "../core/chatParsers.js";

const ASK_WAIT_MS = 1800000; // so long a bot plans without the item it asked for
const ASK_KEEP_MS = 7200000; // so long the Quartermaster hears of it after the last time it was missed
const ASK_MAX = 40;
const SKILL_REST_MS = 1200000;
const ROSTER_LOG_MS = 60000;
const NO_QM_MS = 300000; // so long after the start a Quartermaster may take to show up
const NO_QM_AGAIN_MS = 1800000;

export const supplyPolicyMethods = {
  // ---- Who may get supplies ---------------------------------------------------------------------------
  // True for every bot with a Quartermaster, whether he is there or not. An outage changes nothing: only the setting does.
  // Not for a step of a quest that is under way. Work he has given out may be gathered and made, but not bought.
  // With the bot mesh switched off, a bot that has a Quartermaster still waits for him. One that never had any supplies itself.
  // While its saved state can't be read, it does not know that.
  mustAskQm(job = this.activeJob) {
    if (!this.isMeshEnabled || this.settings.str?.("supplyMode", "quartermaster") === "independent" || this.isActiveQuartermasterLeader())
      return false;
    if (!this.isMeshEnabled() && ((!this.assignedQmName() && !this.stateUnread) || this.getMeshRole() === "quartermaster"))
      return false;
    return job?.type !== "native_quest";
  },

  // ---- What this bot asks for --------------------------------------------------------------------------
  // `supplyAsks`: item id -> { qty, at }. Published with the quest needs, taken off once it is in stock.
  askQm(id, qty = 1, why = "") {
    if (typeof id !== "number")
      return false;
    const want = Math.max(1, Math.floor(qty));
    const old = this.supplyAsks.get(id);
    this.supplyAsks.delete(id);
    this.supplyAsks.set(id, { qty: old && Date.now() - old.at < ASK_KEEP_MS ? Math.max(old.qty, want) : want, at: Date.now() });
    if (this.supplyAsks.size > ASK_MAX)
      this.supplyAsks.delete(this.supplyAsks.keys().next().value);
    if (!this.isMeshEnabled() && !this.meshOffWarned) {
      this.meshOffWarned = true;
      this.log("I need things from the Quartermaster, but the bot mesh is switched off in the settings. Switch it on, or choose \"Independent\"", "warn");
    }
    if (!old)
      this.log(`asking the Quartermaster for ${n(want)} x ${itemName(id)}${why ? ` (${why})` : ""}`);
    this.saveState(true);
    this.meshPublishSupplyDigest?.(true);
    return true;
  },

  // Asked not long ago and still without any: plan something that does without.
  isAskPending(id) {
    const ask = this.supplyAsks?.get(id);
    return !!ask && Date.now() - ask.at < ASK_WAIT_MS && !((this.bankStock.get(id) ?? 0) > 0);
  },

  // [[id, qty]] still open, against the stock handed in.
  openSupplyAsks(stock = this.bankStock, now = Date.now()) {
    const open = [];
    for (const [id, ask] of [...(this.supplyAsks ?? [])]) {
      const short = ask.qty - (stock.get(id) ?? 0);
      if (short <= 0 || now - ask.at > ASK_KEEP_MS)
        this.supplyAsks.delete(id);
      else
        open.push([id, short]);
    }
    return open;
  },

  // The shop, pickup, supply or gathering job of a bot that has to ask: ends here, whatever started it (a saved task,
  // a switched setting). Returns true when it did.
  // Shopping is refused even on order, except in a shop that is closed to him (shopOrder.js).
  refuseOwnSupply(job) {
    if (!job || job.training || (job.qmJob && (job.type !== "shop" || job.buyOrder)) || !this.mustAskQm?.(job))
      return false;
    if (typeof job.id === "number" && !job.qmJob)
      this.askQm(job.id, job.qty, job.reason);
    this.activeJob = null;
    this.needsReaudit = true;
    return true;
  },

  // Nothing to train a skill with: the other skills have their turn until something was delivered.
  restSkill(skill, why) {
    (this.skillRests ??= new Map()).set(skill, Date.now() + SKILL_REST_MS);
    this.log(`${skill}: ${why} - training something else until the Quartermaster has been here`);
    this.activeJob = null;
    this.focus = null;
    this.clearLockedTask?.();
    this.needsReaudit = true;
  },

  isSkillResting(skill) {
    return Date.now() < (this.skillRests?.get(skill) ?? 0) || !!this.isSkipped?.(`skill:${skill}`);
  },

  // Fishing gear, an axe or a pickaxe that has to be brought first.
  hasGearFor(source) {
    const owns = (id) => (this.bankStock.get(id) ?? 0) > 0;
    if (source.kind === "fishing")
      return source.gear.every((g) => owns(FISHING_GEAR_IDS[lcName(g)]) || !this.isAskPending(FISHING_GEAR_IDS[lcName(g)]));
    return true;
  },

  restWithoutTool(kind) {
    const skill = kind === "axe" ? "woodcutting" : "mining";
    const worst = (kind === "axe" ? AXES : PICKAXES).filter((t) => Skills.level(skill) >= (t.level ?? 1)).length;
    this.restSkill(skill, worst > 0 ? `no usable ${kind}` : `no ${kind} for this level`);
  },

  // ---- Which Quartermaster -------------------------------------------------------------------------------
  // Without a name in the settings a bot stays with the first one it met. Another account with the same role takes over
  // only when he has been gone for ten minutes (election.js). With a name in the settings it stands in until he is back.
  assignedQmName() {
    return this.getConfiguredQuartermasterName() || this.assignedQm || "";
  },

  noteAssignedQm(name) {
    const norm = normalizeName(name || "");
    if (!norm || this.getConfiguredQuartermasterName() || this.assignedQm || this.stateUnread)
      return;
    this.assignedQm = norm;
    this.log(`${norm} is the Quartermaster from now on. To change him, set the Quartermaster name in the settings`);
    this.saveState(true);
  },

  // A bot that waits for a Quartermaster nobody has seen: a single bot on the default settings, or a name typed wrong.
  // He is not missed when this bot has met him before: then he is only away.
  warnWithoutQm(now = Date.now()) {
    const name = this.getConfiguredQuartermasterName();
    if (this.metQm === name || this.stateUnread)
      return;
    if (!name && this.assignedQm || this.meshElectQuartermaster(now))
      this.metQm = name;
    if (this.metQm === name || !this.mustAskQm(null)) {
      this.noQmSince = 0;
      return;
    }
    this.noQmSince ||= now;
    if (now - this.noQmSince < NO_QM_MS || now - this.noQmWarnedAt < NO_QM_AGAIN_MS)
      return;
    this.noQmWarnedAt = now;
    this.log(`${name ? `the Quartermaster "${name}" has not shown up (is the name right, and is he on this world?)` : "there is no Quartermaster"}. Until there is one I buy and gather no supplies of my own. For a bot on its own set "Who gets the supplies" to "Independent"`, "warn");
  },

  // ---- Quartermaster: is everybody there? ----------------------------------------------------------------
  // At his start he waits for the expected number of bots, then goes on with those who came. Decided once per start.
  fleetReady(now = Date.now()) {
    const m = this.mesh;
    const here = new Set(this.meshSameWorldPeers(now).filter((p) => this.isPeerEligibleForQm(p)).map((p) => p.normName || p.peerId));
    if (m.rosterDone)
      return true;
    m.rosterSince ??= now;
    const expected = Math.max(0, Math.floor(this.settings.num("fleetSize", 29)));
    const wait = Math.max(5, Number(this.settings.str?.("fleetWaitMinutes", "10")) || 10) * 60000;
    if (here.size < expected && now - m.rosterSince < wait) {
      if (now - (m.rosterLogAt ?? 0) > ROSTER_LOG_MS) {
        m.rosterLogAt = now;
        this.log(`mesh qm: ${here.size} of ${expected} bots are here - waiting ${Math.ceil((wait - (now - m.rosterSince)) / 60000)} min more for the others`);
      }
      return false;
    }
    m.rosterDone = true;
    m.rosterMissing = (this.knownFleet ?? []).filter((name) => !here.has(name));
    this.log(here.size >= expected ? `mesh qm: all ${here.size} bots are here`
      : `mesh qm: starting with ${here.size} of ${expected} bots${m.rosterMissing.length ? `, missing: ${m.rosterMissing.join(", ")}` : ""}. Nothing is kept for the missing ones`);
    this.knownFleet = [...new Set([...here, ...(this.knownFleet ?? [])])].slice(0, 60);
    this.saveState(true);
    return true;
  }
};
