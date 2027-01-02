// src/core/runtime.js: Watchdog In-Place Recovery for Mandatory Peer QM Tasks + Persisted Rotation
import { Bank, ChatDialog, Equipment, Game, Inventory, Shop, Skills, Trade } from "@rs2b0t/api";
import { invCountById, invUsed, localTile, noteAlive, rethrowStop } from "./abiHelpers.js";
import { fmtHours, fmtXp, parseSpot, storeKey, storeReadStrict, storeWrite } from "./persistence.js";
import { DEFAULT_RATES, MELEE_SKILLS } from "../data/combat.js";
import { MAX_XP, itemName, n } from "../data/items.js";
import { BRIMHAVEN_AGILITY, CANNON, CANNON_SPOTS, TRADING_HUB_NAME } from "../data/world.js";
import { SKILLS, levelForXp, xpForLevel } from "../planner/engine.js";
import { SETTINGS } from "../settings.js";

const XP_IDLE_MS = 180000;
const SEEN_PROGRESS_LIMIT = 300;
const CIRCLE_MS = 600000; // so long on the move without getting anywhere
const CIRCLE_MOVES = 20; // looks that found the bot somewhere else: one that stands and waits is not meant
const STATE_RETRY_MS = 30000;
const STATE_WARN_MS = 600000;

const isId = (v) => /^\d+$/.test(String(v)) && Number(v) > 0;
const isAmount = (v) => Number.isSafeInteger(v) && v >= 0;
const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const isPair = (r) => Array.isArray(r) && r.length === 2;
// What decides who gets what. One wrong entry here, and the whole state is left alone.
const STATE_STRICT = {
  fleetStock: (r) => isPair(r) && isId(r[0]) && isAmount(r[1]),
  appliedTx: (id) => typeof id === "string" && !!id,
  supplyAsks: (r) => isPair(r) && isId(r[0]) && isAmount(r[1]?.qty) && isAmount(r[1].at),
  qmJobBook: (j) => isObj(j) && typeof j.name === "string" && isId(j.id) && (j.qty === undefined || isAmount(j.qty)),
  qmJobItems: (r) => isPair(r) && isId(r[0]) && Number.isSafeInteger(r[1]?.own)
};
// Memories that only cost a detour when they are gone: a wrong entry is skipped.
const STATE_LOOSE = {
  priceHistory: (r) => isPair(r) && isId(r[0]) && isObj(r[1]),
  extraWanted: (r) => isPair(r) && isId(r[0]) && isAmount(r[1]),
  knownFleet: (name) => typeof name === "string" && !!name,
  sourceFails: (r) => isPair(r) && isObj(r[1]) && typeof r[1].until === "number" && Number.isFinite(r[1].until),
  collectedQuests: (id) => typeof id === "string",
  questDeaths: (r) => isPair(r) && typeof r[0] === "string",
  huntDeaths: (r) => isPair(r) && typeof r[0] === "string",
  fightBlocks: (r) => isPair(r) && typeof r[0] === "string" && typeof r[1] === "number" && Number.isFinite(r[1]),
  gearAsked: (r) => isPair(r) && isId(r[0]) && typeof r[1] === "number",
  toolUpgradeAsked: (r) => isPair(r) && isId(r[0]) && typeof r[1] === "number"
};

function isSavedState(s) {
  const absent = (v) => v === undefined || v === null; // written by an older version
  return s?.v === 1 && Object.entries(STATE_STRICT).every(([k, ok]) => absent(s[k]) || (Array.isArray(s[k]) && s[k].every(ok)))
    && (absent(s.order) || (isObj(s.order) && isAmount(s.order.rev))) && (absent(s.assignedQm) || typeof s.assignedQm === "string");
}

export const runtimeMethods = {
  // ---- Throttled Error Telemetry ------------------------------------------------------------
  recordError(tag, err) {
    const et = this.errorTelemetry;
    if (!et)
      return;
    const key = String(tag || "unknown");
    const msg = String(err?.message ?? err ?? "unknown error").replace(/\s+/g, " ").trim().slice(0, 140);
    const nextCount = (et.counts.get(key) ?? 0) + 1;
    et.counts.set(key, nextCount);
    et.total++;
    et.recent.push({ at: Date.now(), tag: key, msg, count: nextCount });
    if (et.recent.length > 25)
      et.recent.shift();
    if (nextCount === 1 || nextCount % 10 === 0) {
      this.log(`error[${key}] (#${nextCount}): ${msg}`);
    }
  },

  errorTelemetrySummary() {
    const et = this.errorTelemetry;
    if (!et)
      return { total: 0, byTag: {}, recent: [] };
    return {
      total: et.total,
      byTag: Object.fromEntries(et.counts),
      recent: et.recent.slice(-10)
    };
  },

  // The client's watchdog only sees xp and tile changes. Reports pack, worn gear, trade and dialogue changes to it, and
  // only when the bot reaches a state it has not seen lately, so repeating the same few steps does not count as progress.
  noteObservedProgress(extra = "") {
    const sig = extra || [
      Inventory.items().map((i) => `${i.id}x${i.count}`).sort().join(","),
      Equipment.items().map((i) => i.id).sort().join(","),
      Trade.active() ? [Trade.myOffer(), Trade.theirOffer()].map((o) => o.map((i) => `${i.id}x${i.count}`).join(",")).join("/") : ""
    ].join("|");
    if (this.seenProgress.has(sig))
      return;
    this.seenProgress.add(sig);
    if (this.seenProgress.size > SEEN_PROGRESS_LIMIT)
      this.seenProgress.delete(this.seenProgress.values().next().value);
    noteAlive();
  },

  // ---- Watchdog ----------------------------------------------------------------------------
  // If nothing about the character changes for a few minutes while a job is running, drop the job and start over.
  async watchdogTick() {
    const mins = 5;
    const now = Date.now();
    const wd = this.wd;
    if (now - wd.checkedAt < 5000)
      return false;
    wd.checkedAt = now;
    const qmWaiting = (this.mode === "mesh_quartermaster" && (
      this.qmSession?.phase === "sync_banks"
      || this.qmSession?.phase === "standby"
      || (this.qmSession?.phase === "distribute" && !!this.qmSession?.pingPending)
    )) || (this.mode === "mesh_transfer" && !!this.meshTransfer?.isQmBundle && this.meshTransfer.phase === "rendezvous");
    if (qmWaiting)
      noteAlive(); // standing by for other bots on purpose; each of these phases has its own time limit
    const waiting = !!this.activityByMode.get(this.mode)?.watchdogWaiting || qmWaiting || Trade.active() || !!this.activeDeal || !!this.pendingOrder || !Game.ingame();
    const tile = localTile();
    // Track ONLY real in-game progress (total XP + world tile + inventory count) so bank open/close or mode ping-pong cannot fool the watchdog!
    const sig = [
      SKILLS.reduce((s, k) => s + Skills.xp(k), 0),
      invUsed(),
      tile ? `${tile.x},${tile.z},${tile.level ?? 0}` : ""
    ].join("|");
    if (this.goesInCircles(waiting, now))
      return await this.breakCircle();
    if (waiting || sig !== wd.sig) {
      wd.sig = sig;
      wd.at = now;
      wd.warned = false;
      return false;
    }
    const elapsed = now - wd.at;
    if (!wd.warned && elapsed >= Math.min(120000, Math.floor(mins * 30000))) {
      wd.warned = true;
      this.log(`WATCHDOG WARNING (${Math.round(elapsed / 1000)}s no progress): ${this.stallDetails()}`);
    }
    if (elapsed < mins * 60000)
      return false;
    this.log(`WATCHDOG: no change for ${mins} min`);

    return await this.resetStalledTask(now);
  },

  async resetStalledTask(now) {
    const wd = this.wd;
    wd.at = now;
    wd.resets = wd.resets.filter((t) => now - t < 20 * 60000);
    wd.resets.push(now);
    this.log(`WATCHDOG: starting over (reset ${wd.resets.length} in 20 min) — ${this.stallDetails()}`);
    try {
      if (Bank.isOpen())
        await Bank.close();
      if (ChatDialog.canContinue())
        await ChatDialog.continue();
    } catch (err) { rethrowStop(err); this.recordError("runtime:watchdogTick", err); }
    if (wd.resets.length >= 2 && (this.focus || this.lockedTask)) {
      this.log("WATCHDOG: repeated stalls — clearing current focus/task and re-evaluating");
      this.focus = null;
      this.lockedTask = null;
      this.suspendedTask = null;
    }
    // Mandatory Peer QM Task Lock: watchdog performs IN-PLACE unstuck recovery instead of aborting QM handoff or bank sync!
    if ((this.meshTransfer?.isQmBundle && this.meshTransfer.role === "receiver") || this.mesh.pendingBankSync) {
      this.log("WATCHDOG: peer is in a mandatory Quartermaster task — running in-place unstuck recovery instead of aborting");
      try { if (Shop.isOpen()) await Shop.close(); } catch (err) { rethrowStop(err); this.recordError("runtime:watchdogTick", err); }
      try { if (Trade.active()) await Trade.decline(); } catch (err) { rethrowStop(err); this.recordError("runtime:watchdogTick", err); }
      await this.disembarkShipIfNeeded();
      await this.descendUpperFloorIfNeeded(null, true);
      if (this.meshTransfer) {
        this.meshTransfer.walkFails = 0;
        this.meshTransfer.bankFails = 0;
        this.mode = "mesh_transfer";
      }
      if (this.mesh.pendingBankSync) {
        this.mesh.pendingBankSync.fails = 0;
        this.mode = "mesh_bank_sync";
      }
      return true;
    }
    this.noteGivenUp?.("no change for minutes");
    if (this.meshTransfer)
      await this.abortMeshTransfer("watchdog_reset", true);
    if (this.qmSession)
      await this.finishQuartermasterSession("watchdog_reset");
    this.activeJob = null;
    this.pendingOrder = null;
    this.toolTransitActive = false;
    this.forceBankAudit = wd.resets.length < 2;
    this.needsReaudit = true;
    if (!this.forceBankAudit)
      await this.routeAfterPlanRefresh();
    if (wd.resets.length >= 3) {
      this.log("WATCHDOG: repeated stalls - walking to the nearest bank");
      await this.walkToNearestBank();
    }
    return true;
  },

  // Walking to and fro is no progress. What counts since the last of it: xp, more of an item than before, a quest's next step,
  // or ground not walked on yet. Eating, paying a fare and moving things in and out of the bank do not.
  goesInCircles(waiting, now = Date.now()) {
    const xp = SKILLS.reduce((sum, k) => sum + Skills.xp(k), 0);
    let loop = this.wd.loop;
    if (!loop || waiting || xp !== loop.xp)
      loop = this.wd.loop = { xp, at: now, moves: 0, tile: "", most: new Map(), ground: new Set() };
    const have = new Map(this.cachedBankOnly ?? []);
    for (const i of [...Inventory.items(), ...Equipment.items()])
      if (i)
        have.set(i.id, (have.get(i.id) ?? 0) + Math.max(1, i.count ?? 1));
    let news = false;
    for (const [id, qty] of have) {
      if (qty > (loop.most.get(id) ?? 0)) {
        loop.most.set(id, qty);
        news = true;
      }
    }
    if (news)
      loop.ground.clear();
    const tile = localTile();
    const job = this.activeJob;
    for (const mark of [tile && `${tile.x >> 3},${tile.z >> 3},${tile.level ?? 0}`, job?.type === "native_quest" && `${job.aioId}:${job.stage}`]) {
      if (mark && !loop.ground.has(mark)) {
        loop.ground.add(mark);
        news = true;
      }
    }
    if (news) {
      loop.at = now;
      loop.moves = 0;
    }
    const at = tile ? `${tile.x},${tile.z},${tile.level ?? 0}` : "";
    if (at !== loop.tile)
      loop.moves++;
    loop.tile = at;
    return now - loop.at >= CIRCLE_MS && loop.moves >= CIRCLE_MOVES;
  },

  // The task is put aside as if the player had pressed Skip: something else comes first. A delivery goes on, from the start.
  async breakCircle() {
    this.log(`WATCHDOG: ${CIRCLE_MS / 60000} min of walking about without xp, items or a quest step - ${this.stallDetails()}`, "warn");
    this.wd.loop = null;
    const key = this.skipKey();
    if (key && !key.startsWith("activity:mesh")) {
      if (this.jobPlaceKey?.(this.activeJob))
        this.noteGivenUp("walking about without getting anywhere"); // the task comes back later, but not at this place
      await this.giveUpTask(key, "going in circles");
      return true;
    }
    return await this.resetStalledTask(Date.now());
  },

  // ---- Saved state -------------------------------------------------------------------------
  // Until it was read, stateUnread says why ("name", "unreadable", "damaged"), and nothing is written over it.
  loadState(now = Date.now()) {
    const name = this.getMyName();
    const { state, value: s } = name ? storeReadStrict(storeKey(name), isSavedState) : { state: "name" };
    const before = this.stateUnread;
    this.stateUnread = state === "ok" || state === "none" ? "" : state;
    this.stateRetryAt = now + STATE_RETRY_MS;
    if (this.stateUnread) {
      if (before !== state || now - (this.stateWarnedAt ?? 0) > STATE_WARN_MS) {
        this.stateWarnedAt = now;
        this.log(state === "name" ? "saved state: waiting for the character's name"
          : state === "damaged" ? `STORAGE ERROR: my saved state is damaged (${storeKey(name)}). I leave it as it is, save nothing and trade with nobody until somebody has looked at it`
            : "STORAGE ERROR: my saved state can't be read right now. I save nothing and trade with nobody until it can", "warn");
      }
      return;
    }
    if (state === "none") {
      this.log("saved state: none found - starting fresh");
      return;
    }
    for (const [k, ok] of Object.entries(STATE_LOOSE)) {
      const all = Array.isArray(s[k]) ? s[k] : [];
      s[k] = all.filter(ok);
      if (s[k].length < all.length)
        this.log(`saved state: ${all.length - s[k].length} wrong entries in ${k} skipped`);
    }
    for (const [id, p] of s.priceHistory ?? [])
      this.priceHistory.set(Number(id), p);
    for (const [id, qty] of s.extraWanted ?? [])
      this.extraWanted.set(Number(id), qty);
    for (const [id, qty] of s.fleetStock ?? [])
      this.fleetStock.set(Number(id), qty);
    this.supplyAsks = new Map(s.supplyAsks ?? []);
    this.appliedTx = s.appliedTx ?? [];
    this.order = s.order ?? this.order;
    this.qmJobBook = s.qmJobBook ?? [];
    if (s.qmJobItems)
      this.mesh.qmJobItems = new Map(s.qmJobItems);
    this.assignedQm = s.assignedQm ?? "";
    this.knownFleet = s.knownFleet ?? [];
    if (typeof s.lastBankSortAt === "number" && s.lastBankSortAt > 0)
      this.lastBankSortAt = s.lastBankSortAt;
    if (s.barcrawlDone === true)
      this.barcrawlDone = true;
    this.sourceFails = new Map(s.sourceFails ?? []);
    this.prepQuestId = s.prepQuestId ?? null;
    this.collectedQuests = s.collectedQuests ?? [];
    this.questDeaths = new Map(s.questDeaths ?? []);
    this.huntDeaths = new Map(s.huntDeaths ?? []);
    this.fightBlocks = new Map(s.fightBlocks ?? []);
    for (const [id, t] of s.gearAsked ?? [])
      this.gearAsked.set(Number(id), t);
    for (const [id, t] of s.toolUpgradeAsked ?? [])
      this.toolUpgradeAsked.set(Number(id), t);
    const sanitizeFocus = (f) => {
      if (!f || typeof f !== "object")
        return null;
      if (f.foodRun || f.mode === "coal_resupply" || f.mode === "tan") {
        delete f.skillGoal;
      } else if (f.skillGoal && !this.isSkillGoalValidFor(f.skillGoal, f.skill, f.mode === "combat")) {
        delete f.skillGoal;
      }
      return f;
    };
    const sanitizeTask = (t) => {
      if (!t || typeof t !== "object")
        return null;
      if (t.focus)
        sanitizeFocus(t.focus);
      const tSkill = t.focus?.skill ?? t.skill;
      const tMelee = (t.focus?.mode ?? t.mode) === "combat" || t.skill === "combat";
      if (t.skillGoal && !this.isSkillGoalValidFor(t.skillGoal, tSkill, tMelee))
        return null;
      return t;
    };
    if (s.focus && ["bank", "tan", "bank_spin", "smelt", "superheat", "coal_resupply", "anvil", "jewelry", "enchant", "runecraft", "talisman_hunt", "mine_essence", "agility", "thieving", "firemaking", "gather", "combat", "cannon", "fight"].includes(s.focus.mode))
      this.focus = sanitizeFocus({ ...s.focus });
    if (s.lockedTask && typeof s.lockedTask === "object")
      this.lockedTask = sanitizeTask({ ...s.lockedTask });
    if (s.suspendedTask && typeof s.suspendedTask === "object")
      this.suspendedTask = sanitizeTask({ ...s.suspendedTask });
    if (s.cannon) {
      this.cannon.burn = s.cannon.burn ?? this.cannon.burn;
      if (s.cannon.world != null)
        this.cannon.world = s.cannon.world;
      this.recallCannon(s.cannon, now);
    }
    if (s.agility) {
      this.agility.brimhavenPaid = !!s.agility.brimhavenPaid;
      this.agility.laps = s.agility.laps ?? 0;
      this.agility.ticketsEarned = s.agility.ticketsEarned ?? 0;
    }
    if (s.thieving) {
      this.thieving.pickpockets = s.thieving.pickpockets ?? 0;
      this.thieving.stallSteals = s.thieving.stallSteals ?? 0;
    }
    if (s.firemaking)
      this.firemaking.burned = s.firemaking.burned ?? 0;
    this.jewelryMixCounts = s.jewelryMixCounts && typeof s.jewelryMixCounts === "object" ? { ...s.jewelryMixCounts } : {};
    this.steelRunActive = !!s.steelRunActive;
    this.rcRunCounts = s.rcRunCounts && typeof s.rcRunCounts === "object" ? { law: s.rcRunCounts.law ?? 0, nature: s.rcRunCounts.nature ?? 0 } : { law: 0, nature: 0 };
    this.prog.gain = s.prog?.gain ?? {};
    this.prog.ms = s.prog?.ms ?? {};
    const age = Math.round((now - (s.savedAt ?? now)) / 60000);
    this.log(`saved state restored (${age} min old): focus ${this.focus ? `${this.focus.skill}/${this.focus.mode}` : "none"}, shopping list ${this.extraWanted.size} extra items, ${this.priceHistory.size} prices, RC Law:${this.rcRunCounts.law}/Nat:${this.rcRunCounts.nature}, brimhavenPaid=${this.agility.brimhavenPaid}`);
  },

  // Called in the main loop. True while the Quartermaster has to wait: without it he does not know what belongs to the others.
  retryLoadState(now = Date.now()) {
    if (!this.stateUnread)
      return false;
    if (this.stateUnread === "name" || now >= this.stateRetryAt)
      this.loadState(now);
    return !!this.stateUnread && this.isDesignatedQuartermaster();
  },

  saveState(force) {
    if (this.stateUnread)
      return;
    const now = Date.now();
    // A refused save is tried again after five seconds, urgent or not, however fresh the last good one is.
    if (this.prog.saveFailedAt ? now - this.prog.saveFailedAt < 5000 : !force && now - this.prog.savedAt < 30000)
      return;
    const name = this.getMyName();
    if (!name)
      return;
    const saved = storeWrite(storeKey(name), {
      v: 1, savedAt: now,
      focus: this.focus,
      lockedTask: this.lockedTask,
      suspendedTask: this.suspendedTask,
      extraWanted: [...this.extraWanted],
      fleetStock: [...this.fleetStock],
      supplyAsks: [...this.supplyAsks ?? []],
      appliedTx: this.appliedTx ?? [],
      order: this.order,
      qmJobBook: this.qmJobBook,
      qmJobItems: [...this.mesh?.qmJobItems ?? []],
      assignedQm: this.assignedQm,
      knownFleet: this.knownFleet,
      lastBankSortAt: this.lastBankSortAt,
      barcrawlDone: this.barcrawlDone,
      sourceFails: [...this.sourceFails].filter(([, f]) => now - f.until < 86400000),
      prepQuestId: this.prepQuestId,
      collectedQuests: this.collectedQuests,
      questDeaths: [...this.questDeaths],
      huntDeaths: [...this.huntDeaths ?? []],
      fightBlocks: [...this.fightBlocks ?? []].filter(([, until]) => now < until),
      gearAsked: [...this.gearAsked],
      toolUpgradeAsked: [...this.toolUpgradeAsked],
      priceHistory: [...this.priceHistory].filter(([, p]) => now - p.at < 14 * 86400000),
      cannon: { burn: this.cannon.burn, placedAt: this.cannon.placedAt, world: this.cannon.world ?? null, tile: this.cannon.tile && { x: this.cannon.tile.x, z: this.cannon.tile.z, level: this.cannon.tile.level ?? 0 } },
      agility: { brimhavenPaid: !!this.agility.brimhavenPaid, laps: this.agility.laps, ticketsEarned: this.agility.ticketsEarned },
      thieving: { pickpockets: this.thieving.pickpockets, stallSteals: this.thieving.stallSteals },
      firemaking: { burned: this.firemaking.burned },
      jewelryMixCounts: this.jewelryMixCounts,
      steelRunActive: this.steelRunActive,
      rcRunCounts: this.rcRunCounts,
      prog: { gain: this.prog.gain, ms: this.prog.ms }
    });
    if (saved) {
      if (this.prog.saveFailedAt)
        this.log("state saved again");
      this.prog.savedAt = now;
      this.prog.saveFailedAt = 0;
      this.closeAppliedLedger?.();
      return;
    }
    if (!this.prog.saveFailedAt)
      this.log("WARNING: the browser storage refused to save my state - trying again", "warn");
    this.prog.saveFailedAt = now;
  },

  // ---- Progress ----------------------------------------------------------------------------
  // Track real xp/hour per skill (only the time a skill was actually gaining xp counts).
  trackProgress() {
    const now = Date.now();
    const p = this.prog;
    if (now - p.lastAt < 20000 || !Game.ingame())
      return;
    const cur = {};
    for (const s of SKILLS)
      cur[s] = Skills.xp(s);
    if (p.startTotal === null)
      p.startTotal = SKILLS.reduce((sum, s) => sum + cur[s], 0);
    if (p.last) {
      const dt = Math.min(now - p.lastAt, 60000);
      for (const s of SKILLS) {
        const d = cur[s] - p.last[s];
        if (d > 0 && d < 5000) {
          p.gain[s] = (p.gain[s] ?? 0) + d;
          p.ms[s] = (p.ms[s] ?? 0) + dt;
        }
      }
    }
    p.last = cur;
    p.lastAt = now;
  },

  // ---- XP/hour on the display ------------------------------------------------------------------
  // Runs with the drawing, so it keeps counting during long actions. The clock of a skill only runs while
  // it is being trained: a gap of more than three minutes between gains does not count.
  sampleXp() {
    const m = this.xpMeter;
    const now = Date.now();
    if (now - m.at < 1000 || !Game.ingame())
      return;
    m.at = now;
    const cur = Object.fromEntries(SKILLS.map((s) => [s, Skills.xp(s)]));
    if (m.last?.hitpoints > 0) {
      for (const s of SKILLS) {
        const gain = cur[s] - m.last[s];
        if (gain <= 0 || gain >= 5000)
          continue; // the big jumps are quest rewards or the login
        const t = m.skills.get(s) ?? { gained: 0, ms: 0, lastAt: now };
        t.gained += gain;
        if (now - t.lastAt <= XP_IDLE_MS)
          t.ms += now - t.lastAt;
        t.lastAt = now;
        m.skills.set(s, t);
      }
    }
    m.last = cur;
  },

  // One line for each of the two skills gaining the most right now; nothing before the first xp.
  xpLines() {
    const now = Date.now();
    return [...this.xpMeter.skills]
      .filter(([, t]) => now - t.lastAt <= XP_IDLE_MS)
      .sort((a, b) => b[1].gained - a[1].gained)
      .slice(0, 2)
      .map(([skill, t]) => {
        const xp = Skills.xp(skill);
        const level = levelForXp(xp);
        const rate = t.ms >= 30000 ? t.gained / t.ms * 3600000 : 0;
        const toNext = level < 99 ? xpForLevel(level + 1) - xp : 0;
        const eta = level >= 99 ? "maxed" : `level ${level + 1} in ${rate > 0 ? fmtHours(toNext / rate) : "..."}`;
        return `${skill[0].toUpperCase()}${skill.slice(1)} ${level}: ${rate > 0 ? `${fmtXp(rate)} xp/h` : "measuring"} | +${fmtXp(t.gained)} xp | ${eta}`;
      });
  },

  skillRate(skill) {
    const ms = this.prog.ms[skill] ?? 0;
    if (ms > 10 * 60000)
      return { rate: (this.prog.gain[skill] ?? 0) / ms * 3600000, measured: true };
    return { rate: DEFAULT_RATES[skill] ?? 0, measured: false };
  },

  progressInfo() {
    const rem = {};
    let totalRem = 0;
    let maxed = 0;
    for (const s of SKILLS) {
      const left = Math.max(0, MAX_XP - Skills.xp(s));
      rem[s] = left;
      totalRem += left;
      if (left === 0)
        maxed++;
    }
    // Melee stats level together (style "minimum"), so they cost the slowest one's time, not the sum.
    let hours = 0;
    const unsupported = [];
    const meleeHours = Math.max(0, ...MELEE_SKILLS.map((s) => {
      const r = this.skillRate(s).rate;
      return rem[s] > 0 && r > 0 ? rem[s] / r : 0;
    }));
    hours += meleeHours;
    for (const s of SKILLS) {
      if (MELEE_SKILLS.includes(s) || rem[s] === 0)
        continue;
      const r = this.skillRate(s).rate;
      const supported = r > 0 && (s !== "ranged" || this.settings.bool("useCannon", false));
      if (!supported)
        unsupported.push(s);
      else
        hours += rem[s] / r;
    }
    return { rem, totalRem, maxed, hours, unsupported };
  },

  nextSkillName() {
    if (this.focus)
      return this.focus.mode === "combat" ? "melee" : this.focus.skill;
    const open = SKILLS.filter((s) => Skills.xp(s) < MAX_XP && DEFAULT_RATES[s]).sort((a, b) => Skills.level(a) - Skills.level(b));
    return open[0] ?? "none";
  },

  progressLines() {
    if (!this.reported)
      return [];
    const info = this.progressInfo();
    const sessionH = (Date.now() - this.prog.startedAt) / 3600000;
    const gained = this.prog.startTotal === null ? 0 : SKILLS.reduce((s, k) => s + Skills.xp(k), 0) - this.prog.startTotal;
    const rate = sessionH > 0.05 ? gained / sessionH : 0;
    const eta = info.hours > 0 ? `ETA ~${fmtHours(info.hours)}` : "ETA -";
    const cont = info.unsupported.length ? ` (+${info.unsupported.length} skills with no loop)` : "";
    return [
      `Max: ${info.maxed}/${SKILLS.length} at 99 | ${fmtXp(info.totalRem)} xp to go | ${eta}${cont} | session ${fmtXp(rate)}/h`,
      `Training: ${this.focus ? `${this.focus.mode === "combat" ? "melee" : this.focus.skill} (${this.focus.mode}${this.formatFocusGoalTag(this.focus)})` : "-"} | next skill: ${this.nextSkillName()}`
    ];
  },

  // Printed once at startup so a wrong setting is obvious in the log.
  logSettingsSummary() {
    const parts = [];
    const warns = [];
    for (const [key, def] of Object.entries(SETTINGS)) {
      let v;
      try {
        v = def.type === "boolean" ? this.settings.bool(key, def.default)
          : def.type === "number" ? this.settings.num(key, def.default)
          : this.settings.str(key, String(def.default ?? ""));
      } catch {
        continue;
      }
      parts.push(`${key}=${v === "" ? '""' : v}${v !== def.default ? "*" : ""}`);
      if (def.type === "number" && (v < (def.min ?? -Infinity) || v > (def.max ?? Infinity)))
        warns.push(`${key}=${v} is outside ${def.min ?? "-"}..${def.max ?? "-"}`);
    }
    for (let i = 0; i < parts.length; i += 6)
      this.log(`${i === 0 ? "settings (* = changed from default): " : "  "}${parts.slice(i, i + 6).join(", ")}`);

    const limits = this.settings.str("priceLimits", "");
    for (const token of limits.split(",").map((t) => t.trim()).filter(Boolean)) {
      if (!/^[\w' ()-]+:\s*\d+(\.\d+)?\s*[kKmM]?$/.test(token))
        warns.push(`priceLimits entry "${token}" is not "item name:price" and will be ignored`);
    }
    if (this.settings.bool("useCannon", false)) {
      const spot = this.settings.str("cannonSpot", "mossgiants_varrock");
      if (!CANNON_SPOTS[spot.toLowerCase()] && !parseSpot(spot))
        warns.push(`cannonSpot "${spot}" is not a known spot (${Object.keys(CANNON_SPOTS).join(", ")}) or x,z[,level]`);
    }
    if (!["minimum", "strength_lead", "attack", "strength", "defence", "defense", "controlled"].includes(this.settings.str("meleeStyle", "minimum").toLowerCase()))
      warns.push(`meleeStyle "${this.settings.str("meleeStyle", "minimum")}" is not one of minimum, strength_lead, attack, strength, defence, controlled`);
    const routeRaw = String(this.settings.str("levelingRoute", "normal") ?? "normal").trim().toLowerCase();
    if (!["normal", "alternative", "alt", "alterative"].includes(routeRaw))
      warns.push(`levelingRoute "${routeRaw}" is not normal or alternative — defaulting to normal`);
    const mRole = this.settings.str("meshRole", "peer").trim().toLowerCase();
    if (!["peer", "quartermaster", "qm"].includes(mRole))
      warns.push(`meshRole "${mRole}" is not peer or quartermaster — defaulting to peer`);
    if (this.settings.num("eatBelowPercent", 60) < 30)
      warns.push("eatBelowPercent under 30 is risky against giants");
    if (!this.settings.bool("autoTrain", true))
      warns.push("autoTrain is OFF: the script will only shop, gather and trade, and will not train skills");
    if (!this.isSkillDisabled("combat") && this.settings.bool("autoTrain", true))
      warns.push("combat fights need cooked food in the bank from level 20 on (fishing runs fill it)");
    for (const w of warns)
      this.log(`SETTINGS WARNING: ${w}`);
    this.log(`hub trading: ${this.isHubTradeEnabled() ? `ON (${TRADING_HUB_NAME})` : "OFF (self-sufficient only; will not trade/chat with players or hub bots)"}`);
    if (warns.length === 0)
      this.log("settings check: no problems found");
  },

  upcomingActions() {
    const j = this.activeJob;
    const secs = (ms) => `${Math.max(0, Math.round(ms / 1000))}s`;
    if (this.mode === "mesh_bank_sync" && this.mesh.pendingBankSync) {
      const sync = this.mesh.pendingBankSync;
      const resumeNote = this.suspendedTask ? `will resume ${this.suspendedTask.label}` : "then resuming plan";
      return [
        sync.sorting
          ? `Mesh Fleet Sync: running BankSorter before bank sync for ${sync.qmName}`
          : `Mesh Fleet Sync: checking nearest bank for ${sync.qmName}`,
        `Sort -> refresh bank cache once (${resumeNote})`
      ];
    }
    if (this.mode === "mesh_quartermaster" && this.qmSession) {
      const qm = this.qmSession;
      return [
        `Fleet Quartermaster [${qm.phase}]: bought ${qm.itemsBought} | delivered ${qm.itemsDelivered} to ${qm.peersDelivered} bot(s)`,
        qm.phase === "sync_banks" && qm.syncState
          ? `One-time fleet bank sync: ${qm.syncState.donePeers.size}/${qm.syncState.totalPeers} peers refreshed`
          : (qm.enRoutePeer
            ? `Standby (${qm.standbyJob?.label ?? "ready"}) while ${qm.enRoutePeer.peerName} travels to ${qm.enRoutePeer.meet?.name || "the meeting place"}`
            : (qm.pingPending
              ? `Pinging ${qm.pingPending.peerName} to Seers' Village bank`
              : "Bulk shopping by vendor -> West-first distribution at Seers' Village bank"))
      ];
    }
    if (this.mode === "mesh_transfer" && this.meshTransfer) {
      const tx = this.meshTransfer;
      const resumeNote = tx.role === "receiver" && this.suspendedTask ? `then resuming ${this.suspendedTask.label}` : "then re-auditing";
      return [
        `QM Transfer [${tx.role}/${tx.phase}]: ${n(tx.actualQty || tx.qty)} x ${tx.itemName} w/ ${tx.peerName}`,
        `Meeting at ${tx.bankName}, ${resumeNote}`
      ];
    }
    if (this.mode === "native_quest" && j && j.type === "native_quest") {
      return [`Native Quest [${j.questName}]: ${j.stage}`, "Journal-tracked resume; bank & re-audit on completion"];
    }
    if (this.mode === "delegate" && this.delegate) {
      const d = this.delegate;
      const left = d.maxMinutes > 0 ? ` (~${Math.max(0, Math.round((d.startedAt + d.maxMinutes * 60000 - Date.now()) / 60000))}m cap)` : "";
      return [`Running built-in ${d.scriptName}: ${d.reason}${left}`, "Bank & re-audit automatically when finished"];
    }
    if (this.mode === "cannon" && j) {
      const c = this.cannon;
      const left = Math.round(this.cannonAmmoLeft());
      const mins = Math.max(0, Math.round((CANNON.lifeMs - (Date.now() - c.placedAt)) / 60000));
      switch (j.phase) {
        case "bank": return [`Nearest bank (${this.activeBankInfo?.name ?? "auto"}): take cannon and food`, `Walk to ${j.spot.label}`];
        case "walk": return [`Walk to ${j.spot.label}`, "Set up the cannon part by part"];
        case "build": return ["Set up / add the next cannon part", "Load cannonballs"];
        case "load": return ["Load cannonballs", "Press Fire"];
        case "fire": return ["Press Fire and check Ranged xp", "Watch ammo and HP"];
        case "run": return [
          left <= 8 ? `Reload now (~${left} left)` : `Check ammo again (~${left}/${CANNON.maxAmmo} left, ${invCountById(CANNON.ball.id)} in pack)`,
          `Pick up and re-place the cannon in ~${mins} min`
        ];
        case "return": return c.trip?.needsFood ? ["Take food from a bank on the way", "Go back for the cannon"] : ["Go back for the cannon", "Pick it up"];
        default: return ["Pick up the cannon", "Bank and re-audit"];
      }
    }
    if (this.mode === "combat" && j) {
      const t = j.tier;
      const goalStr = this.formatJobGoalTag(j) || " -> next milestone";
      switch (j.phase) {
        case "bank": return [`Bank near ${t.name}: wear best gear, take food`, `Walk to ${t.name}${goalStr}`];
        case "walk": return [`Walk to ${t.name}`, `Fight ${t.target} (${this.fightSkill(j) === "combat" ? this.settings.str("meleeStyle", "minimum") : j.style})${goalStr}`];
        case "fight": return [`Fight ${t.target}, eat below ${this.settings.num("eatBelowPercent", 60)}% HP (${this.foodInPack()} food)`, `Goal${goalStr} (restocks food automatically)`];
        default: return ["Finishing combat goal", "Re-auditing"];
      }
    }
    if (this.activeDeal) {
      const d = this.activeDeal;
      return [`${d.side === "sell" ? "Sell" : "Buy"} ${itemName(d.id)} with ${d.partner}`, "Check both trade screens, then bank it"];
    }
    if (this.pendingOrder)
      return [`Pick the cheapest quote for ${itemName(this.pendingOrder.id)}`, "Trade with that vendor"];
    if (!this.hasAuditedBankOnce || this.forceBankAudit)
      return [`Open nearest usable bank (${this.activeBankInfo?.name ?? "auto"})`, "Read bank, stats and quest log"];
    if (this.needsReaudit || !this.reported)
      return ["Scan live inventory + cached bank", "Pick the next action immediately"];
    if (j?.forcedTask)
      return [j.why ? `Force Task waits: ${j.why}` : `Force Task at ${(j.source ?? j.teleporter).label}, trip ${(j.trips ?? this.jobTripsDone) + 1}`, "Skip goes back to normal planning"];
    const goalStr = this.formatJobGoalTag(j);
    if (this.mode === "tan" && j?.tan) {
      return [`Tan ${itemName(j.tan.rawId)} -> ${j.tan.label} at ${j.tanner.label}`, `Trip ${j.trips + 1} (until hides finished)`];
    }
    if (this.mode === "bank_spin" && j?.wheel) {
      return [`Spin cached ${itemName(j.rawId)} -> ${itemName(j.outId)} at ${j.wheel.label}`, `Trip ${j.trips + 1}${goalStr}`];
    }
    if (this.mode === "smelt" && j?.smelt) {
      return [`Smelt ${j.smelt.name} at ${j.furnace.label}`, `Trip ${j.trips + 1}${goalStr}`];
    }
    if (this.mode === "superheat" && j?.smelt) {
      return [`Superheat ${j.smelt.name} at bank (Smithing + 53 Magic XP)`, `Trip ${j.trips + 1}${goalStr}`];
    }
    if (this.mode === "anvil" && j?.tier) {
      return [`Smith ${j.tier.label} bars at ${j.anvil.label}`, `Trip ${j.trips + 1}${goalStr}`];
    }
    if (this.mode === "jewelry" && j?.jewel) {
      return [`Craft ${j.jewel.name}${j.jewel.enchantable ? " [ENCHANTABLE]" : ""} at ${j.furnace.label}`, `Mix trip ${j.trips + 1}${goalStr}`];
    }
    if (this.mode === "enchant" && j?.spell) {
      return [`Cast ${j.spell.label} on ${itemName(j.targetId)} (uses Cosmic runes)`, `Trip ${j.trips + 1}${goalStr}`];
    }
    if (this.mode === "runecraft" && j?.altar) {
      const laws = this.bankStock.get(563) ?? 0;
      const cap = this.lawRuneCap();
      const lawTag = laws >= cap ? `Laws:${n(laws)} (CAP->Nat)` : `Laws:${n(laws)}/${n(cap)}`;
      return [`Runecraft ${itemName(j.altar.runeId)} at ${j.altar.label}`, `Trip ${j.trips + 1}${goalStr} | ${lawTag}`];
    }
    if (this.mode === "talisman_hunt" && j?.spot) {
      return [`Hunt ${itemName(j.talismanId)} from ${j.spot.label}`, "Loot talisman, bank it, and start Runecrafting"];
    }
    if (this.mode === "mine_essence" && j?.teleporter) {
      return [`Mine Rune essence via ${j.teleporter.label}`, `Trip ${j.trips + 1}/10, then craft runes`];
    }
    if (this.mode === "agility" && j) {
      if (j.course === "brimhaven") {
        const tix = invCountById(BRIMHAVEN_AGILITY.ticketId);
        const cap = this.settings.num("brimhavenRedeemAt", 1000);
        return [`Brimhaven Agility Arena (${j.phase}) | Tickets: ${n(tix)}/${n(cap)}`, `Food: ${this.foodInPack()}${goalStr} | Pillar: ${this.agility.lastHintKey ?? "scanning"}`];
      }
      return [`Gnome Stronghold Agility (${j.phase}) | Laps: ${this.agility.laps}`, `Goal${goalStr || " -> Brimhaven at lvl 40"}`];
    }
    if (this.mode === "thieving" && j?.target) {
      return [`Thieving: ${j.target.label} (lvl ${Skills.level("thieving")})`, `Food: ${this.foodInPack()}${goalStr}`];
    }
    if (this.mode === "caskets" && j)
      return [`Native Caskets: opened ${n(j.opened)} ordinary caskets`, "Bank loot & repeat until bank is empty"];
    if (this.mode === "crystal_chest" && j)
      return [j.phase === "combine" ? `Native Crystal Keys: combined ${n(j.combined)} pairs` : `Native Crystal Chest: opened ${n(j.opened)} at Taverley`, "Bank rewards at Falador West"];
    if (this.mode === "glory_recharge" && j)
      return [`Fountain of Heroes: recharged ${n(j.recharged)} Amulet(s) of glory`, "Batch-recharge 1704 -> 1712 & bank"];
    if (this.mode === "alch" && j)
      return [`Native ${j.spell} Alch: ${j.targetItem?.name ?? "fodder"} (${n(j.castsDone)} casts)`, `5-tick noted alch${goalStr}`];
    if (this.mode === "vial_filler" && j)
      return [`Native Vial Filler: filled ${n(j.filled)} vials at Falador fountain`, `Trip ${j.trips + 1} (until empty vials done)`];
    if (this.mode === "herb_secondary" && j?.def)
      return [`Native Herblore Secondaries: ${j.def.name} (${n(j.gathered)}/${n(j.targetCollect)})`, `Bank at ${j.def.bankName ?? "nearest bank"} & continue`];
    if (this.mode === "potion_maker" && j?.pair)
      return [`Native Potion Maker: ${j.pair.herbName} + ${j.pair.secName} (${n(j.mixed)} mixed)`, `5-per-tick batches${goalStr}`];
    if (this.mode === "pvm_camp" && j) {
      return [`Native PvM [${j.campKey}/${j.phase}]: ${j.reason}`, `Food: ${this.foodInPack()}${goalStr}`];
    }
    if (this.mode === "gnome_magic" && j)
      return [`Native Gnome Magic Trees (WC ${Skills.level("woodcutting")}${j.fletchLogs ? " + fletch" : ""})`, `Trip ${j.trips + 1}${goalStr} at Gnome Stronghold`];
    if (this.mode === "firemaking" && j?.log) {
      return [`Firemaking: burn ${j.log.name} at ${j.spot.label}`, `Trip ${j.trips + 1}${goalStr} | Burned: ${n(this.firemaking.burned)}`];
    }
    if (j?.type === "train") {
      const step = j.steps?.[j.stepIdx];
      const sp = this.skillPlans.get(j.skill);
      const planTag = sp ? ` (plan ${sp.startLevel}->${sp.endLevel})` : "";
      return [step ? `${j.recipe.name}${planTag}: ${step.kind === "interact" ? step.op : "combine"}` : "Train", `Trip ${j.trips + 1}${goalStr}`];
    }
    if (this.mode === "pickup" && j?.spawn)
      return [`Pick up free ${j.spawn.name} at ${j.spawn.label}`, "Bank it and re-audit"];
    if (this.mode === "shop" && j?.shop)
      return [`Buy ${j.shop.shopItem} from ${j.shop.npc}`, "Bank it and re-audit"];
    if (this.mode === "gather" && j?.source) {
      if (j.coalResupply)
        return [`Mine Coal at ${j.source.label} for ${j.forSmelt ?? "smelting"}`, `Target ${n(j.coalTarget ?? 0)} Coal, then resume smelting`];
      return [`Gather at ${j.source.label}`, `Trip ${this.jobTripsDone + 1}${goalStr}`];
    }
    if (this.mode === "earn_gold" && j)
      return [j.type === "flax_sell" ? "Spin bow strings and sell them" : `Pickpocket ${j.target?.label ?? ""}`, `Stop at ${n(j.targetGp ?? 0)}gp and re-audit`];
    if (this.mode === "listen") {
      const first = this.hasShopWork() ? "Buy needed items from NPC shops" : this.focus ? `Train ${this.focus.skill}` : "Pick the next job";
      if (!this.settings.bool("enableHubTrading", false))
        return ["Skip Seers' listen (hub trading off)", first];
      return [`Listen to chat for ${secs(this.deadline - Date.now())}`, first];
    }
    return ["Re-check the bank and plan", this.focus ? `Train ${this.focus.skill}` : "Wait for supplies"];
  }

  // ---- Training: one focus skill at a time -------------------------------------------------------

  // ---- Cached-Bank Game Plan Engine & Hide Tanning / Spinning / Training -------------------------
};
