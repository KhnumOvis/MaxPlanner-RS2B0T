// src/core/forcedTasks.js: Force Task - one resource the player chose in the settings, gathered until Skip or the end of the run
import { Execution, Skills } from "@rs2b0t/api";
import { itemName, lcName } from "../data/items.js";
import { FISHING_GEAR_IDS, GATHER_SOURCES } from "../data/world.js";
import { SETTINGS } from "../settings.js";
import { invCount, isAltarPlaneTile, localTile, noteAlive } from "./abiHelpers.js";

export const FORCED_TASK_KEY = "activity:forced_task"; // for Skip, whatever the bot does for it at the moment
const FORCED_RETRY_MS = 60000; // a level, gear or a way there may have come in meanwhile
const FORCED_REST_MS = 600000;
const FORCED_GEAR_TRIES = 3;

// `ids`: what may be caught, the best first. The labels are in settings.js.
export var FORCED_TASKS = {
  cut_oaks: { ids: [1521], skill: "woodcutting", tool: "axe" },
  cut_willows: { ids: [1519], skill: "woodcutting", tool: "axe" },
  cut_yews: { ids: [1515], skill: "woodcutting", tool: "axe" },
  mine_essence: { essence: true, tool: "pickaxe" },
  mine_iron: { ids: [440], skill: "mining", tool: "pickaxe" },
  fly_fishing: { ids: [331, 335], skill: "fishing" },
  cage_fishing: { ids: [377], skill: "fishing" },
  harpoon_fishing: { ids: [383, 371, 359], skill: "fishing" }
};

export const forcedTaskMethods = {
  // The player's choice, or null for normal planning: also after Skip, and for a value that is not on the list.
  forcedTask() {
    const task = this.forcedTaskReleased ? "" : this.settings?.str?.("forceTask", "normal");
    return Object.hasOwn(FORCED_TASKS, task) ? task : null;
  },

  // { job } to start now, or { wait } with what is missing. Nothing else is ever done in its place.
  planForcedTask(task, now = Date.now()) {
    const { ids, skill, tool, essence } = FORCED_TASKS[task];
    const rest = this.forcedTaskRest;
    if (rest?.task === task && now < rest.until)
      return { wait: `${rest.why}, trying again later` };
    const open = essence ? [] : ids.filter((id) => Skills.level(skill) >= GATHER_SOURCES[id].level);
    if (!essence && !open.length) {
      const first = ids.at(-1);
      return { wait: `needs ${skill} ${GATHER_SOURCES[first].level} for ${itemName(first)}, you have ${Skills.level(skill)}` };
    }
    if (tool && !this.ownsToolFor(tool))
      return { wait: `needs ${tool === "axe" ? "an axe" : "a pickaxe"} you can use, in the pack or in the bank` };
    const missing = essence ? [] : (GATHER_SOURCES[open[0]].gear ?? []).filter((name) => !(invCount(name) > 0 || (this.bankStock.get(FISHING_GEAR_IDS[lcName(name)]) ?? 0) > 0));
    if (missing.length)
      return { wait: `needs ${missing.join(" and ")}, in the pack or in the bank` };
    if (essence) {
      if (!this.hasRuneMysteries())
        return { wait: "needs the quest Rune Mysteries" };
      const teleporter = this.resolveEssenceTeleporter();
      return teleporter ? { job: { type: "mine_essence", teleporter, trips: 0, fails: 0 } } : { wait: "no way to the Rune essence mine right now" };
    }
    for (const id of open) {
      const source = this.resolveGatherSource(id);
      if (source)
        return { job: { id, source, training: true } };
    }
    return { wait: "no place for it within reach right now" };
  },

  ownsToolFor(kind) {
    const level = Skills.level(kind === "axe" ? "woodcutting" : "mining");
    return !!(this.bestHeldToolTier(kind, level) ?? this.bestCachedBankToolTier(kind, level));
  },

  // Called by the planner each time it looks for a task, so the choice outlasts bank trips, levels and deliveries.
  startForcedTask(task) {
    const { job, wait } = this.planForcedTask(task);
    this.lastActivityId = "forced_task";
    this.jobTripsDone = 0;
    if (!job) {
      this.holdForcedTask(wait, task);
      return;
    }
    this.mode = job.type ?? "gather";
    this.activeJob = { ...job, forcedTask: task };
    if (job.source)
      this.meshClaimSpot(job.source.spotKey);
    this.sayForcedTask(task, `at ${(job.source ?? job.teleporter).label}`);
  },

  // Nothing to be done for it now: the bot says why and looks again in a minute.
  holdForcedTask(why, task = this.activeJob?.forcedTask) {
    this.meshClaimNode?.(null);
    this.mode = "forced_wait";
    this.activeJob = { type: "forced_wait", forcedTask: task, why, until: Date.now() + FORCED_RETRY_MS };
    this.sayForcedTask(task, `waiting - ${why}`);
  },

  sayForcedTask(task, text) {
    this.status = `Force Task: ${SETTINGS.forceTask.optionLabels[task]}, ${text}`;
    if (this.status !== this.forcedTaskSaid)
      this.log(`${this.status}. Skip goes back to normal planning`);
    this.forcedTaskSaid = this.status;
  },

  // The bank had no tool or gear after all. Nothing is bought, and nobody is asked for it.
  async missForcedGear(job, what) {
    job.toolFails = (job.toolFails ?? 0) + 1;
    if (job.toolFails < FORCED_GEAR_TRIES)
      await Execution.delayTicks(4);
    else
      this.holdForcedTask(`needs ${what}, in the pack or in the bank`);
  },

  // It kept failing. Another task would take a turn here, but the player wants this one.
  restForcedTask(why, now = Date.now()) {
    this.forcedTaskRest = { task: this.forcedTask(), until: now + FORCED_REST_MS, why };
    this.log(`Force Task: ${why} - trying again in ${FORCED_REST_MS / 60000} min`, "warn");
  },

  releaseForcedTask() {
    this.forcedTaskReleased = true;
    this.log("Force Task is off until the script is started again - planning as usual");
  },

  // True when the turn was for it.
  async stepForcedTask() {
    const job = this.activeJob;
    if (!job?.forcedTask)
      return false;
    const waiting = job.type === "forced_wait", changed = job.forcedTask !== this.forcedTask();
    if ((waiting || changed) && isAltarPlaneTile(localTile())) {
      await this.leaveByPortal("leaving the Rune essence mine");
      return true;
    }
    if (changed) { // in the settings
      this.waitForNewTask();
      return true;
    }
    if (!waiting) {
      await this.activityByMode.get(this.mode).tick();
      return true;
    }
    if (Date.now() >= job.until) { // a new plan only when there is something to do: each one fills the log
      const { job: ready, wait } = this.planForcedTask(job.forcedTask);
      if (ready)
        this.needsReaudit = true;
      else
        this.holdForcedTask(wait);
    }
    this.wd.at = Date.now();
    this.wd.loop = null;
    noteAlive();
    await Execution.delayTicks(5);
    return true;
  }
};
