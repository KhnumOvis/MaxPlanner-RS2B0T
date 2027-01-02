// src/core/giveUp.js: what happens when a job keeps failing: its place is left alone for a while, and another one or another task comes first
import { getTileCoords } from "./abiHelpers.js";
import { FORCED_TASK_KEY } from "./forcedTasks.js";
import { questWalkedTo } from "../quests/helpers.js";

const PLACE_REST_MS = 600000, PLACE_REST_MAX_MS = 3600000; // doubled each time the place fails again
const PLACE_MEMORY_MS = 7200000; // after so long without trouble it starts from the beginning
const GIVE_UP_MEMORY_MS = 1800000;
const JOB_TRIES = 8, JOB_TRIES_MS = 60000, JOB_TRIES_MEMORY_MS = 180000;

export const giveUpMethods = {
  isPlaceAvoided(key) {
    return Date.now() < (this.placeTroubles?.get(key)?.until ?? 0);
  },

  // For a furnace, an altar, somebody to pickpocket: whatever has a tile of its own.
  tilePlaceKey(tile) {
    const c = getTileCoords(tile);
    return c ? `at:${c.x},${c.z},${c.level}` : "";
  },

  avoidPlace(key, why, now = Date.now()) {
    const all = this.placeTroubles ??= new Map();
    const old = all.get(key);
    const times = (old && now - old.until < PLACE_MEMORY_MS ? old.times : 0) + 1;
    const rest = Math.min(PLACE_REST_MAX_MS, PLACE_REST_MS * 2 ** (times - 1));
    all.set(key, { times, until: now + rest });
    this.log(`${why} - choosing another place or task for ${rest / 60000} min`, "warn");
  },

  // The place the job is bound to, as the code that chooses a place asks for it. "" when there is none to choose from.
  jobPlaceKey(job) {
    if (!job || job.hunt)
      return "";
    if (job.type === "agility")
      return `agility:${job.course}`;
    if (job.type === "herb_secondary")
      return `herb:${job.def?.name}`;
    const spot = job.furnace ?? job.anvil ?? job.tanner ?? job.wheel ?? job.teleporter ?? job.target;
    if (spot?.tile || job.altar)
      return this.tilePlaceKey(spot?.tile ?? job.altar.ruinsTile);
    return job === this.activeJob ? this.fightSpotKey?.() ?? "" : "";
  },

  // To be called before the job is dropped. `times`: so many of these within half an hour are needed. A job without a place of
  // its own puts the whole task aside the second time, as the Skip button does. Quests and the Quartermaster's work have their own rules.
  noteGivenUp(why, { times = 1, now = Date.now() } = {}) {
    const job = this.activeJob;
    if (!job || job.troubleNoted || job.type === "native_quest" || this.qmSession || this.meshTransfer)
      return;
    const place = this.jobPlaceKey(job);
    const key = place || (job.qmJob ? "" : this.skipKey?.() ?? "");
    if (!key || (!place && !/^(skill|activity):(?!mesh)/.test(key)))
      return;
    const need = place ? times : Math.max(2, times);
    job.troubleNoted = true; // one job counts once, however long its way out takes
    const all = this.givenUp ??= new Map();
    const at = [...(all.get(key) ?? []).filter((t) => now - t < GIVE_UP_MEMORY_MS), now];
    all.set(key, at);
    if (at.length < need)
      return;
    all.delete(key);
    if (place)
      this.avoidPlace(place, `${place.replace(/^at:[\d,]+$/, job.type.replaceAll("_", " "))}: ${why}`, now);
    else if (key === FORCED_TASK_KEY)
      this.restForcedTask(why, now);
    else {
      this.log(`${key.slice(key.indexOf(":") + 1).replaceAll("_", " ")}: ${why}, ${at.length} times - doing something else first`, "warn");
      this.markSkipped(key, now);
    }
  },

  giveUpJob(job, why) {
    if (!job || this.activeJob !== job)
      return;
    this.noteGivenUp(why);
    this.activeJob = null;
    this.focus = null;
    this.clearLockedTask?.();
    this.needsReaudit = true;
  },

  // One walk of a job. Like the quests: eight in a row that bring the bot no nearer, over two minutes at least, and the job ends.
  // Without a job it is an ordinary walk.
  async jobWalk(job, tile, radius, label) {
    const walked = await this.safeWalkNear(tile, radius, label);
    if (!job)
      return walked;
    const walks = job.walks ??= {};
    if (questWalkedTo(this, walks, tile, radius, label))
      return true;
    if (walks.stuckWalk)
      this.giveUpJob(job, `cannot get to ${label}`);
    return false;
  },

  // The same for a click, on a door or a boatman for example, that should have changed something.
  jobTried(job, label, worked, now = Date.now()) {
    if (!job)
      return worked;
    const tries = job.clicks ??= {};
    if (worked) {
      delete tries[label];
      return true;
    }
    const old = tries[label];
    const t = old && now - old.at < JOB_TRIES_MEMORY_MS ? old : tries[label] = { n: 0, since: now }; // not added up over several trips
    t.at = now;
    if (++t.n >= JOB_TRIES && now - t.since >= JOB_TRIES_MS)
      this.giveUpJob(job, `${label} does not work`);
    return false;
  }
};
