// src/core/playerControls.js: What the player does with the buttons of the script log: pause, resume, skip, minimize
import { Bank, Equipment, Execution, GroundItems, Locs, Npcs, Shop, Skills, Tile, Trade } from "@rs2b0t/api";
import {
  interactAny, invCountById, invFree, isAltarPlaneTile, isBrimhavenArenaTile, isGnomeCourseTile, localTile, rethrowStop, walkNear
} from "./abiHelpers.js";
import { questProtect } from "../quests/helpers.js";
import { getNativeQuest } from "../quests/registry.js";
import { LogControls } from "../ui/logControls.js";
import { FORCED_TASK_KEY } from "./forcedTasks.js";

const SKIP_LEAVE_MS = 120000; // for the way out of an arena, then the task is dropped where the bot stands
const REAL_WORK_MS = 60000; // a task that ends sooner than this never really started
const NO_WORK_MS = 600000; // only errands and false starts since the skip: what is left can't be done
const SEALED_MS = 300000;
const SEALED_AGAIN_MS = 60000;
const AMMO_MS = 20000;
const ORDER_REFUSED_MS = 1800000; // as in qmProduction.js
const NUDGE_EVERY_MS = 120000;
const DAY_MS = 86400000;
const TRAINING = ["", "train_focus", "bank_plan_train", "waiting", "done"]; // the skill says more than the name of the activity
const ERRANDS = ["activity:shop", "activity:pickup", "activity:gather", "activity:quest_supply", "activity:quest_coins", "activity:hub_listen", "activity:mesh", "activity:mesh_quartermaster"];

const clientRunner = () => globalThis.rs2b0t?.runner;

// Moves every point in time in a job's own data by `ms`. Clock values are far larger than any other number in there.
export function shiftTimes(value, from, ms, seen = new Set()) {
  if (typeof value === "number")
    return value > from - 2 * DAY_MS && value < from + DAY_MS ? value + ms : value;
  if (!value || typeof value !== "object" || seen.has(value))
    return value;
  seen.add(value);
  if (value instanceof Map) {
    for (const [k, v] of value)
      value.set(k, shiftTimes(v, from, ms, seen));
  } else if (Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype) {
    for (const [k, v] of Object.entries(value)) {
      const moved = shiftTimes(v, from, ms, seen);
      if (moved !== v)
        value[k] = moved;
    }
  }
  return value;
}

export const playerControlMethods = {
  installLogControls() {
    this.logControls ??= new LogControls((id) => this.onLogButton(id), () => clientRunner()?.paintBot !== null);
    this.logControls.install();
  },

  onLogButton(id) {
    if (id === "minimize")
      this.logMinimized = !this.logMinimized;
    else if (id === "pause")
      this.togglePause();
    else if (id === "skip")
      this.requestSkip();
  },

  // What the button row shows, or null where buttons can't work.
  logButtonState() {
    if (!this.logControls?.ready)
      return null;
    const paused = this.isPausedByPlayer();
    const locked = this.isSkipLocked();
    const lost = this.cannonLeft;
    const trouble = lost ? `Can't ${lost.why} the ${lost.what ?? "cannon"}${lost.tile ? ` (${lost.tile.x}, ${lost.tile.z})` : ""}` : "";
    const note = this.skipRequest ? (paused ? "Skips after Resume" : this.skipRequest.cannon ? trouble || "Getting the cannon back" : "Skipping")
      : paused ? "Paused"
      : locked ? "Finding a new task"
      : trouble;
    return { paused, canPause: typeof clientRunner()?.pause === "function", skipLocked: locked, note };
  },

  // ---- Pause ---------------------------------------------------------------------------------------------
  // The client's own pause: it holds the script in the middle of whatever it is waiting for, and goes on from there.
  isPausedByPlayer() {
    return clientRunner()?.state === "paused";
  },

  togglePause() {
    const runner = clientRunner();
    if (runner?.state === "paused")
      runner.resume();
    else if (runner?.state === "running")
      runner.pause();
  },

  // Both are called by the client, whichever button was used.
  onPause() {
    this.pausedAt = Date.now();
    this.nudgedAt = this.pausedAt;
    this.log("paused by the player - the task is kept");
  },

  onResume() {
    if (!this.pausedAt)
      return;
    const from = this.pausedAt;
    const ms = Date.now() - from;
    this.pausedAt = 0;
    // The task's own time limits stood still. Deliveries and trades keep theirs: the other bot did not wait.
    for (const own of [this.activeJob, this.wd, this.resupply, this.fareRun, this.sealedQuest, this.otherTask])
      shiftTimes(own, from, ms);
    if (this.delegate)
      this.delegate.startedAt += ms;
    for (const at of ["at", "leftAt"])
      if (this.skipRequest?.[at])
        this.skipRequest[at] += ms;
    this.skippedAt += ms;
    this.snapshot = null; // the player may have moved the bot or its things
    this.log(`resumed after ${Math.round(ms / 1000)}s - going on with the same task`);
  },

  keepLoggedIn(now = Date.now()) {
    if (!this.pausedAt || now - this.nudgedAt < NUDGE_EVERY_MS)
      return;
    this.nudgedAt = now;
    this.logControls?.nudge();
  },

  // ---- Skip ----------------------------------------------------------------------------------------------
  // The button always works: the task on screen is given up and the bot chooses a different one. What was skipped may come
  // back once another task was really worked on, or when there is nothing else to do.

  // What the bot is at, or "" between two tasks. Work for the other bots and trades go before the job below them.
  skipKey() {
    const job = this.activeJob;
    if (this.qmSession)
      return "activity:mesh_quartermaster";
    if (this.meshTransfer || this.mesh?.pendingBankSync || this.resupply || this.qmHold)
      return "activity:mesh";
    const trade = this.activeDeal ?? this.pendingOrder;
    if (trade)
      return `trade:${trade.id}`;
    if (job?.type === "native_quest")
      return `quest:${job.aioId}`;
    if (job?.qmJob)
      return `order:${this.mesh?.myOrder?.id ?? job.id}`;
    if (job ? job.forcedTask : !this.delegate && this.forcedTask?.())
      return FORCED_TASK_KEY;
    const id = this.lastActivityId || "";
    if (!job && !this.delegate)
      return this.mode === "listen" ? "activity:hub_listen" : "";
    if (TRAINING.includes(id))
      return this.focus ? `skill:${this.focus.mode === "combat" ? "combat" : this.focus.skill}` : `activity:${job?.type ?? this.mode}`;
    return `activity:${id}`;
  },

  // The very piece of work behind that key: the next one may have the same key. A forced task stays the same one.
  skipTarget() {
    return this.qmSession ?? this.meshTransfer ?? this.mesh?.pendingBankSync ?? this.resupply ?? this.qmHold
      ?? this.activeDeal ?? this.pendingOrder ?? (this.skipKey() === FORCED_TASK_KEY ? FORCED_TASK_KEY : this.activeJob ?? this.delegate ?? null);
  },

  requestSkip() {
    if (!this.isSkipLocked())
      this.skipRequest = { key: this.skipKey(), target: this.skipTarget(), at: 0 };
  },

  // Pressed, and not yet taken up by stepSkip.
  isSkipWaiting() {
    return !!this.skipRequest && !this.skipRequest.at;
  },

  // One press counts until the bot has its new task, or has found out that there is none ("done"). No time limit.
  isSkipLocked() {
    return !!this.skipRequest
      || (this.skipChoosing > 0 && !this.skipKey() && this.mode !== "done");
  },

  // The task ended by itself before the skip got to it. Its successor is not touched.
  skipCameLate({ key }) {
    this.skipRequest = null;
    if (key === FORCED_TASK_KEY)
      this.releaseForcedTask();
    else if (!this.skipTarget() && /^(skill|activity):/.test(key) && !ERRANDS.includes(key)) {
      this.markSkipped(key); // nothing new yet: at least not the same again
      this.skipChoosing = Date.now();
      this.needsReaudit = true;
    } else
      this.log("skip: that task was already over - press Skip again for the new one");
  },

  markSkipped(key, now = Date.now()) {
    this.skipped.delete(key);
    this.skipped.add(key); // the newest is last
    this.otherTask = null;
    this.skippedAt = now;
  },

  async leaveByPortal(status) {
    this.status = status;
    const portal = Locs.query().name("Portal").within(28).nearest() ?? Npcs.query().name("Portal").within(28).nearest();
    if (portal) {
      await interactAny(portal, ["Use", "Exit", "Enter"]);
      await Execution.delayUntil(() => !isAltarPlaneTile(localTile()), 6000);
    } else {
      await walkNear(localTile().x < 2300 ? new Tile(2162, 4833, 0) : new Tile(2911, 4832, 0), 3); // cosmic altar, essence mine
      await Execution.delayTicks(1);
    }
  },

  // Where only the task itself knows the way out. Returns true while on the way.
  async leaveToSkip() {
    const here = localTile();
    const job = this.activeJob;
    if (isAltarPlaneTile(here)) {
      await this.leaveByPortal("leaving through the portal to skip this task");
      return true;
    }
    if (job?.type === "agility" && isBrimhavenArenaTile(here)) {
      job.phase = "exit";
      await this.runAgilityJob();
      return true;
    }
    if (job?.type === "agility" && isGnomeCourseTile(here) && here.level > 0) {
      await this.runAgilityJob(); // up in a tree: the course is the way down
      return true;
    }
    return false;
  },

  // ---- Nothing is left behind ----
  // What the task has put out into the world comes back first, however long the skip has to wait for it. Returns true while
  // on it.
  async secureEquipment(wish) {
    const job = this.activeJob;
    wish.cannon ??= this.isCannonOut() || !!this.cannon?.spill;
    if (wish.cannon && !await this.recoverCannon("getting the cannon back to skip this task"))
      return true;
    wish.cannon = false;
    const ammo = Date.now() - wish.at < AMMO_MS && Skills.hpFraction() >= 0.5 ? this.looseAmmo(job) : null;
    if (!ammo)
      return false;
    this.status = `picking up ${ammo.name} to skip this task`;
    await ammo.interact("Take");
    await Execution.delayTicks(2);
    return true;
  },

  // Own arrows around the bot, after a fight at range.
  looseAmmo(job) {
    if (job?.type !== "combat" && job?.type !== "pvm_camp")
      return null;
    const worn = Equipment.items().find((i) => /arrow|bolt/i.test(i?.name ?? ""))?.id;
    const ids = [job.arrowId, worn].filter(Boolean);
    return ids.length ? GroundItems.query().where((g) => ids.includes(g.id) && (invFree() > 0 || invCountById(g.id) > 0)).within(8).nearest() ?? null : null;
  },

  // Work for the other bots: they are told, so nobody waits for this one.
  async dropMeshWork({ transfer, session, sync, resupply, hold }) {
    const why = "skipped by the player";
    if (transfer && this.meshTransfer === transfer)
      await this.abortMeshTransfer(why, true);
    if (session && this.qmSession === session)
      await this.finishQuartermasterSession(why);
    if (sync && this.mesh.pendingBankSync === sync) {
      this.mesh.lastHandledSyncId = sync.syncId;
      this.sendMeshPacket("QM_AUDIT_DONE", { to: sync.qmPeerId, syncId: sync.syncId, status: "skipped_by_player" });
      this.mesh.pendingBankSync = null;
    }
    if (resupply && this.resupply === resupply)
      this.endResupply(why);
    if (this.qmHold === hold)
      this.qmHold = null;
  },

  async stepSkip(now = Date.now()) {
    this.noteOtherTask(now);
    if (this.skipChoosing && !this.isSkipLocked())
      this.skipChoosing = 0;
    const wish = this.skipRequest;
    if (!wish)
      return this.returnToSealedQuest(now);
    const over = () => wish.key !== this.skipKey() || wish.target !== this.skipTarget();
    if (!wish.at && over()) {
      this.skipCameLate(wish);
      return false;
    }
    wish.at ||= now;
    if (await this.secureEquipment(wish))
      return true;
    wish.leftAt ||= Date.now();
    if (!over() && Date.now() - wish.leftAt < SKIP_LEAVE_MS && await this.leaveToSkip())
      return true;
    if (over()) // it may have ended on the way
      this.skipCameLate(wish);
    else
      await this.giveUpTask(wish.key);
    return true;
  },

  // First the task is forgotten, then its windows are closed: what begins meanwhile is not part of it any more.
  async giveUpTask(key, why = "skipped by the player") {
    const { activeJob: job, delegate } = this;
    const work = { transfer: this.meshTransfer, session: this.qmSession, sync: this.mesh?.pendingBankSync, resupply: this.resupply, hold: this.qmHold };
    const name = key ? key.slice(key.indexOf(":") + 1).replaceAll("_", " ") : "";
    const id = Number(key.slice(key.indexOf(":") + 1));
    const isQuest = key.startsWith("quest:");
    if (key) {
      this.log(`${why}: ${name}`);
      if (key !== FORCED_TASK_KEY)
        this.markSkipped(key);
      else if (this.skipRequest)
        this.releaseForcedTask();
      else
        this.restForcedTask(why);
    }
    const own = (task) => task && (key === `activity:${task.activityId}` || key === `skill:${task.skill}`);
    if (own(this.suspendedTask))
      this.suspendedTask = null;
    if (own(this.lockedTask))
      this.lockedTask = null;
    this.activeDeal = null;
    this.pendingOrder = null;
    if (key.startsWith("order:")) {
      (this.mesh.qmJobNo ??= new Map()).set(id, Date.now() + ORDER_REFUSED_MS); // he gives it to another bot
      this.mesh.myOrder = null;
    } else if (key.startsWith("trade:"))
      this.readyCallouts = this.readyCallouts.filter((c) => c.id !== id);
    if (!isQuest) // a quest needs its own data on the way out
      this.waitForNewTask();
    this.status = `skipping ${name}`;
    try {
      if (Trade.active())
        await Trade.decline();
      if (Bank.isOpen())
        await this.closeBankAndSync();
      if (Shop.isOpen())
        await Shop.close();
      if (delegate && this.delegate === delegate)
        await this.finishBuiltinDelegate(delegate, why);
      if (key === "activity:mesh" || key === "activity:mesh_quartermaster")
        await this.dropMeshWork(work);
      if (isQuest) {
        await this.leaveQuest(job);
        this.sealedQuest = { aioId: job.aioId, at: Date.now() };
        if (this.activeJob === job)
          this.activeJob = null;
      }
    } finally {
      this.skipRequest = null;
      this.skipChoosing = Date.now();
    }
    if (!this.skipTarget()) {
      this.waitForNewTask();
      this.status = name ? `skipped ${name}` : "choosing a task";
    }
    this.saveState(true);
  },

  waitForNewTask() {
    this.activeJob = null;
    this.focus = null;
    this.toolTransitActive = false;
    this.mode = "waiting";
    this.deadline = 0;
    this.needsReaudit = true;
  },

  // Every quest knows its own way out. Nothing went wrong, so this is not finishNativeQuest, which counts failures.
  async leaveQuest(job) {
    if (job.aioId !== "eadgar")
      await questProtect(null);
    this.questPartnerDrop?.(job.aioId);
    try {
      await getNativeQuest(job.aioId)?.onFinish?.(this, job, false);
    } catch (err) {
      rethrowStop(err);
      this.recordError(`skip:${job.aioId}:onFinish`, err);
    }
  },

  isSkipped(key) {
    return this.skipped.has(key);
  },

  // Another task ended after real work: what was skipped may be chosen again. Errands on the way do not count.
  noteOtherTask(now) {
    const other = this.otherTask;
    if (this.skipped.size === 0)
      return;
    const key = this.skipKey();
    if (other) { // the time since the last look went into what was seen then, errands in between don't count
      other.ms += other.last ? now - other.last : 0;
      other.last = key === other.key ? now : 0;
    }
    const worked = !!other && other.ms >= REAL_WORK_MS;
    if (!worked && now - this.skippedAt >= NO_WORK_MS) {
      this.skippedAt = now;
      this.releaseSkipped();
      return;
    }
    if (!/^(skill|quest|activity):/.test(key) || ERRANDS.includes(key) || key === other?.key || this.isSkipped(key))
      return;
    if (worked)
      this.skipped.clear();
    this.otherTask = { key, ms: 0, last: now };
  },

  // Nothing else to do: the tasks skipped earlier come back first, then the last one. False when none was skipped.
  releaseSkipped() {
    if (this.skipped.size === 0)
      return false;
    const last = [...this.skipped].pop();
    const several = this.skipped.size > 1;
    this.skipped.clear();
    if (several)
      this.skipped.add(last);
    this.log(several ? "nothing else to do - the tasks skipped earlier are open again" : "nothing else to do - going back to the skipped task");
    this.needsReaudit = true;
    return true;
  },

  // A few quest areas have no way out but the quest itself. Rather than standing there for ever, it goes on. The bank check
  // keeps to the same rule: a skipped quest is not resumed (audit.js).
  returnToSealedQuest(now) {
    const q = this.sealedQuest;
    if (!q)
      return false;
    const key = `quest:${q.aioId}`;
    if (!this.isSkipped(key) || !getNativeQuest(q.aioId)?.isCommitted?.(localTile())) { // open again anyway, or got out
      this.sealedQuest = null;
      return false;
    }
    if (now - q.at < SEALED_MS || this.skipTarget() || !this.shouldAutoRunQuests())
      return false;
    this.skipped.delete(key);
    if (!this.startNativeQuest(q.aioId, "no other way out of here")) {
      this.skipped.add(key);
      q.at = now - SEALED_MS + SEALED_AGAIN_MS;
      return false;
    }
    this.sealedQuest = null;
    this.activeJob.beforeAudit = !this.hasAuditedBankOnce || !!this.forceBankAudit;
    this.log(`no way out of here without the skipped quest (${q.aioId}) - going on with it`);
    return true;
  }
};
