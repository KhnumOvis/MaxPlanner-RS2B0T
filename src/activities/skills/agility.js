// src/activities/skills/agility.js: Gnome and Brimhaven agility
import { ChatDialog, Execution, Game, Inventory, Locs, Npcs, Players, Skills, Tile, reader } from "@rs2b0t/api";
import { bankCoins, bankCount, chebyshevDist, driveChatDialog, getTileCoords, interactAny, invCoins, invCountById, invUsed, isBrimhavenArenaTile, isGnomeCourseTile, isKaramjaTile, isWithinTile, localTile, safeDepositAllExcept, safeWithdrawById, safeWithdrawByName, walkNear, rethrowStop } from "../../core/abiHelpers.js";
import { COMBAT_POTIONS } from "../../data/combat.js";
import { MAX_XP, lcName, n } from "../../data/items.js";
import { BARBARIAN_AGILITY, BRIMHAVEN_AGILITY, BRIMHAVEN_OBSTACLE_RULES, GNOME_AGILITY, WILDERNESS_AGILITY } from "../../data/world.js";
import { questWalkedTo } from "../../quests/helpers.js";

// The two gnome pipes. The server locks each for everybody for 13 ticks after someone has gone in, keeps no line, and a refused
// try costs nothing. Skipping one costs the pipe's XP and the lap bonus: 63 XP a minute instead of 109, measured on the bench.
// So a wait pays up to about 35 seconds.
const GNOME_PIPES = [{ x: 2484, z: 3431 }, { x: 2487, z: 3431 }];
const PIPE_LOCK_MS = 7800;
const PIPE_WAIT_MS = 30000;
const PIPE_SKIP_BONUS_MS = 600000;

export const agilityMethods = {
  hasGnomeStageProgressed(xp0, before) {
    if (Skills.xp("agility") > xp0)
      return true;
    const now = getTileCoords(localTile());
    if (!now || !before)
      return false;
    return now.level !== before.level || Math.max(Math.abs(now.x - before.x), Math.abs(now.z - before.z)) >= 2;
  },

  hasReachedBrimhavenOrFell(before, to) {
    const now = getTileCoords(localTile());
    if (!now || !before)
      return false;
    if (now.level === 0)
      return true;
    return Math.max(Math.abs(now.x - to.x), Math.abs(now.z - to.z)) <= 4;
  },

  // ============================================================================
  // Agility Training Engine: Gnome Stronghold (1-39) -> Brimhaven Arena (40-99)
  // ============================================================================
  hearPipeBusy(text) {
    if (/the pipe is being used/i.test(text))
      this.agility.pipeBusyAt = Date.now();
  },

  hearAgility(text) {
    const a = this.agility;
    if (/pay cap'?n izzy|give cap'?n izzy|you have already paid|good luck in the arena/i.test(text)) {
      if (!a.brimhavenPaid) {
        a.brimhavenPaid = true;
        this.saveState(true);
      }
    }
    if (/must pay|need to pay|200 coins/i.test(text)) {
      if (a.brimhavenPaid) {
        a.brimhavenPaid = false;
        this.saveState(true);
      }
    }
    if (/received an agility arena ticket|get a ticket|receive an agility arena ticket/i.test(text)) {
      a.ticketsEarned++;
      a.taggedKey = a.lastHintKey;
    }
    if (/already tagged|tagged this pillar|wait for the arrow|tag the next/i.test(text)) {
      a.taggedKey = a.lastHintKey;
    }
    if (/arrow has moved|new pillar|pillar has changed/i.test(text)) {
      a.taggedKey = null;
    }
  },

  pickAgilityCourse() {
    if (this.isSkillDisabled("agility") || Skills.xp("agility") >= MAX_XP)
      return null;
    const agilLvl = Skills.level("agility");
    const allowWildy = this.settings.bool("allowWilderness", false);
    const isShut = (course) => !!this.isPlaceAvoided?.(`agility:${course}`);
    if (agilLvl >= WILDERNESS_AGILITY.level && allowWildy && !isShut("wilderness") && this.foodCount() >= 8 && this.canTravelTo(WILDERNESS_AGILITY.gateTile))
      return "wilderness";
    const brimLvl = 40;
    const canGnome = !isShut("gnome") && this.canTravelTo(GNOME_AGILITY.gateTile);
    const canBrim = agilLvl >= brimLvl && !isShut("brimhaven")
      && this.coins >= (BRIMHAVEN_AGILITY.entryFee + BRIMHAVEN_AGILITY.boatFare * 2)
      && this.foodCount() >= 8
      && (this.canTravelTo(BRIMHAVEN_AGILITY.izzyTile) || this.canTravelTo(BRIMHAVEN_AGILITY.ardyDockTile));
    if (canBrim)
      return "brimhaven";
    if (agilLvl >= BARBARIAN_AGILITY.level && !isShut("barbarian") && this.barcrawlDone && this.foodCount() >= 6 && this.canTravelTo(BARBARIAN_AGILITY.pipeTile))
      return "barbarian";
    if (canGnome)
      return "gnome";
    return null;
  },

  async runAgilityJob() {
    const job = this.activeJob;
    if (!job)
      return;
    const agilGoalHit = this.checkJobSkillGoal(job, "agility");
    if (agilGoalHit)
      job.goalHit = agilGoalHit;
    const sessionOver = !!job.goalHit;
    const xp = Skills.xp("agility");
    if (xp !== job.lastXp) {
      job.lastXp = xp;
      job.lastXpAt = Date.now();
      job.noXpRounds = 0;
    } else if (Date.now() - job.lastXpAt > 180000 && job.phase !== "bank" && job.phase !== "travel") {
      job.lastXpAt = Date.now();
      job.noXpRounds++;
      this.log(`agility (${job.course}): no XP for 3 min (round ${job.noXpRounds})`);
      if (job.noXpRounds >= 3) {
        this.noteGivenUp?.("no XP for a long time");
        if (job.course === "brimhaven" && isBrimhavenArenaTile(localTile())) {
          job.phase = "exit";
        } else {
          this.activeJob = null;
          this.focus = null;
          this.clearLockedTask();
          this.needsReaudit = true;
          return;
        }
      }
    }

    if (job.course === "wilderness")
      await this.runWildernessAgility(job, sessionOver);
    else if (job.course === "barbarian")
      await this.runBarbarianAgility(job, sessionOver);
    else if (job.course === "brimhaven")
      await this.runBrimhavenAgility(job, sessionOver);
    else
      await this.runGnomeAgility(job, sessionOver);
  },

  detectBarbarianStage(tile) {
    const c = getTileCoords(tile);
    if (!c)
      return 0;
    if (c.level === 1)
      return 3; // Balancing ledge
    if (c.x <= 2539 && c.z <= 3547)
      return 2; // Obstacle net
    if (c.x <= 2545 && c.z >= 3550)
      return 4; // Crumbling wall
    if (c.z <= 3548)
      return 1; // Log balance
    return 0; // Ropeswing
  },

  detectWildernessStage(tile) {
    const c = getTileCoords(tile);
    if (!c)
      return 0;
    if (c.z <= 3938 && c.x <= 2997)
      return 4; // Rocks
    if (c.x <= 3003 && c.z <= 3948 && c.z >= 3941)
      return 3; // Log balance
    if (c.z >= 3958)
      return 2; // Stepping stone
    if (c.z >= 3949)
      return 1; // Ropeswing
    return 0; // Obstacle pipe
  },

  // Phase 4: Drink an Agility potion when carrying one and effective Agility is below target.
  async maybeDrinkAgilityPotion(targetLevel) {
    const eff = typeof Skills.effective === "function" ? Skills.effective("agility") : Skills.level("agility");
    if (!targetLevel || eff >= targetLevel || eff + 3 < targetLevel)
      return false;
    const pot = Inventory.items().find((i) => i && COMBAT_POTIONS.agility.includes(i.id));
    if (!pot)
      return false;
    if (await interactAny(pot, ["Drink"])) {
      this.status = `drinking ${pot.name}`;
      await Execution.delayTicks(2);
      return true;
    }
    return false;
  },

  async runObstacleCourseLoop(job, cfg, stageIdx, sessionOver) {
    const here = localTile();
    if (sessionOver || Skills.xp("agility") >= MAX_XP) {
      if (job.goalHit)
        this.completeSkillGoal(job.goalHit, `${job.course} agility`);
      this.activeJob = null;
      this.focus = null;
      this.needsReaudit = true;
      return;
    }
    if ((job.fails ?? 0) >= 8) {
      this.log(`${job.course} agility: repeated obstacle failures - resetting job`);
      this.noteGivenUp?.(`failed ${job.fails} times`);
      this.activeJob = null;
      this.focus = null;
      this.needsReaudit = true;
      return;
    }
    if (Skills.hpFraction() < 0.55) {
      const food = this.heldFood?.();
      if (food) {
        await interactAny(food, ["Eat"]);
        await Execution.delayTicks(2);
        return;
      }
      if (await this.walkToNearestBank() && await this.openBankReady()) {
        await this.withdrawFood(10, { perItemCap: 8 });
        await this.closeBankAndSync();
      }
      return;
    }
    const b = cfg.bounds;
    const inCourse = !!here && here.x >= b.minX && here.x <= b.maxX && here.z >= b.minZ && here.z <= b.maxZ;
    if (!inCourse) {
      const entry = cfg.pipeTile ?? cfg.gateTile ?? cfg.startTile;
      if (!isWithinTile(entry, 4)) {
        this.status = `walking to ${cfg.label}`;
        if (!await this.safeWalkNear(entry, 2, cfg.label))
          job.fails = (job.fails ?? 0) + 1;
        return;
      }
      const gateIds = cfg.gateIds ?? (cfg.pipeId ? [cfg.pipeId] : []);
      const gate = Locs.query().where((l) => l && gateIds.includes(l.id)).withinOf(entry, 6).nearest();
      if (gate && await interactAny(gate, ["Squeeze-through", "Open"])) {
        const inside = (t, r) => !!t && !!r && t.x >= r.minX && t.x <= r.maxX && t.z >= r.minZ && t.z <= r.maxZ;
        const entered = () => inside(localTile(), b) || inside(localTile(), cfg.entryFall);
        await Execution.delayUntil(entered, cfg.entryMs ?? 6500);
        this.jobTried?.(job, "the way into the course", entered());
        return;
      }
      job.fails = (job.fails ?? 0) + 1;
      return;
    }
    const stage = cfg.stages[stageIdx] ?? cfg.stages[0];
    if (cfg.level)
      await this.maybeDrinkAgilityPotion(cfg.level);
    this.status = `${cfg.label}: ${stage.name}`;
    const loc = Locs.query().where((l) => l && stage.ids.includes(l.id)).withinOf(stage.stand, 8).nearest();
    if (!loc) {
      if (!await walkNear(stage.stand, 1, false))
        job.fails = (job.fails ?? 0) + 1;
      return;
    }
    const xp0 = Skills.xp("agility");
    const before = getTileCoords(here);
    if (await interactAny(loc, [stage.action])) {
      await Execution.delayUntil(() => this.hasGnomeStageProgressed(xp0, before), 8500);
      if (this.hasGnomeStageProgressed(xp0, before)) {
        job.fails = 0;
        if (stageIdx === cfg.stages.length - 1)
          this.agility.laps++;
        return;
      }
    }
    job.fails = (job.fails ?? 0) + 1;
  },

  // The pit under the arena has no ladder. It is 25 closed cells with a climbing rope in the middle of each.
  async climbOutOfBrimhavenPit() {
    const rope = Locs.query().where((l) => l?.id === BRIMHAVEN_AGILITY.pitRopeId).within(12).nearest();
    if (rope && await interactAny(rope, ["Climb"]))
      await Execution.delayUntil(() => (localTile()?.level ?? 0) === 3, 9000);
  },

  async runBarbarianAgility(job, sessionOver) {
    await this.runObstacleCourseLoop(job, BARBARIAN_AGILITY, this.detectBarbarianStage(localTile()), sessionOver);
  },

  async runWildernessAgility(job, sessionOver) {
    await this.runObstacleCourseLoop(job, WILDERNESS_AGILITY, this.detectWildernessStage(localTile()), sessionOver);
  },

  // ---- Gnome Stronghold Agility Course (Lvl 1 -> 39, 7-stage stateless recovery) ----------------
  detectGnomeStage(tile) {
    const c = getTileCoords(tile);
    if (!c)
      return 0;
    if (c.level === 1)
      return 2; // Tree branch up
    if (c.level === 2)
      return c.x <= 2480 ? 3 : 4; // Balancing rope -> Tree branch down
    // Plane 0:
    if (c.x >= 2480 && c.z <= 3426)
      return 5; // Obstacle net 2
    if (c.x >= 2480 && c.z >= 3427 && c.z <= 3434)
      return 6; // Obstacle pipe
    if (c.x <= 2479 && c.z <= 3429)
      return 1; // Obstacle net 1
    return 0; // Log balance (start or post-pipe at z >= 3435)
  },

  async runGnomeAgility(job, sessionOver) {
    const brimLvl = 40;
    const here = localTile();
    const inCourse = isGnomeCourseTile(here);

    // Switch to Brimhaven immediately once threshold level is hit on ground plane!
    if ((sessionOver || Skills.level("agility") >= brimLvl || Skills.xp("agility") >= MAX_XP) && (here?.level ?? 0) === 0) {
      if (job.goalHit)
        this.completeSkillGoal(job.goalHit, "gnome agility");
      else
        this.log(`gnome agility: session complete at lvl ${Skills.level("agility")} (laps=${this.agility.laps})`);
      this.activeJob = null;
      this.focus = null;
      this.needsReaudit = true;
      return;
    }
    if (job.fails >= 8) {
      this.log("gnome agility: repeated obstacle failures - resetting job");
      this.noteGivenUp?.(`failed ${job.fails} times`);
      this.activeJob = null;
      this.focus = null;
      this.needsReaudit = true;
      return;
    }

    // 1. Travel to Gnome Stronghold course (opening Stronghold main gate at 2459, 3383 if outside)
    if (!inCourse) {
      this.status = "walking to Gnome Stronghold Agility Course";
      if (here && here.z < 3384 && chebyshevDist(here, GNOME_AGILITY.gateTile) <= 10) {
        const gate = Locs.query().where((l) => l.id === GNOME_AGILITY.gateId || lcName(l.name) === "gate").withinOf(GNOME_AGILITY.gateTile, 6).nearest();
        if (gate) {
          await gate.interact("Open");
          await Execution.delayUntil(() => (localTile()?.z ?? 0) >= 3384 || ChatDialog.isOpen(), 4500);
          while (ChatDialog.canContinue()) {
            await ChatDialog.continue();
            await Execution.delayTicks(2);
          }
          this.jobTried?.(job, "the Gnome Stronghold gate", (localTile()?.z ?? 0) >= 3384);
          return;
        }
      }
      if (!await this.safeWalkNear(GNOME_AGILITY.startTile, 3, GNOME_AGILITY.label)) {
        job.fails++;
      }
      return;
    }

    // 2. Execute current stage based on exact player coordinates & plane
    job.phase = "lap";
    const stageIdx = this.detectGnomeStage(here);
    const stage = GNOME_AGILITY.stages[stageIdx];
    this.status = `Gnome Agility [${stageIdx + 1}/7]: ${stage.name}`;

    // After finishing the pipe (z >= 3435, x >= 2480), walk west to Log balance start
    if (stageIdx === 0 && (here?.x ?? 0) >= 2480 && (here?.z ?? 0) >= 3435) {
      await walkNear(stage.stand, 1);
      return;
    }

    if (stageIdx !== 6 && job.pipeSince) { // past it, however that happened: the place in line is free
      if (stageIdx === 0 && !job.pipeSkip)
        job.pipeMissed = false;
      job.pipeSince = 0;
      job.pipeLane = null;
      this.meshClaimSpot(null);
    }
    if (job.pipeSkip) { // around the pipe to the start of the next lap
      if (stageIdx !== 0) {
        this.status = "Gnome Agility: pipe too crowded, walking round it";
        if (!await walkNear(GNOME_AGILITY.stages[0].stand, 1))
          job.fails++;
        return;
      }
      job.pipeSkip = false;
    }
    if (stageIdx === 6) {
      await this.takeGnomePipe(job);
      return;
    }

    const loc = Locs.query()
      .where((l) => stage.ids.includes(l.id) || lcName(l.name) === lcName(stage.name))
      .withinOf(stage.locTile, 7)
      .nearest();

    if (!loc) {
      await walkNear(stage.stand, 1);
      job.fails++;
      await Execution.delayTicks(2);
      return;
    }
    const xp0 = Skills.xp("agility");
    const before = getTileCoords(localTile());
    const ok = await loc.interact(stage.action);
    if (!ok) {
      job.fails++;
      await Execution.delayTicks(2);
      return;
    }

    const movedOrXp = () => this.hasGnomeStageProgressed(xp0, before);

    await Execution.delayUntil(movedOrXp, 7500);
    // Let multi-tick obstacle movement finish before issuing next click
    await Execution.delayUntil(() => !Game.animating(), 2000);
    await Execution.delayTicks(1);

    if (movedOrXp()) {
      job.fails = 0;
    } else {
      job.fails++;
    }
  },

  // One of our bots at a time tries at each pipe, in order of arrival; it goes on trying, whoever else is there. The others stay
  // where they are. Too many ahead, or half a minute without luck: round the pipe, and first in line on the next lap.
  async takeGnomePipe(job, now = Date.now()) {
    const key = (lane) => `gnome_pipe:${lane}`;
    const pipeRankInfo = (lane) => {
      if (!this.isMeshEnabled())
        return { rank: 0, reason: "clear" };
      if (typeof this.gnomePipeRank === "function")
        return this.gnomePipeRank(key(lane), job, now);
      return { rank: this.sharedSiteRank(key(lane)), reason: "fifo" };
    };
    // While somebody is inside, the client does not show the entrance at all
    const entrance = (lane) => Locs.query().where((l) => GNOME_AGILITY.stages[6].ids.includes(l.id) && l.tile().x === GNOME_PIPES[lane].x && l.tile().z === GNOME_PIPES[lane].z).nearest();
    const taken = (lane) => !entrance(lane) || Players.query().where((p) => {
      const t = getTileCoords(p?.tile?.());
      return !!t && t.x === GNOME_PIPES[lane].x && t.z >= 3431 && t.z <= 3436;
    }).nearest() != null;
    // Gives the lane to the next one. The half minute goes on until the bot is past the pipe, however often a try breaks off.
    const leave = () => {
      job.pipeLane = null;
      this.meshClaimSpot(null);
    };
    const claim = (lane) => {
      job.pipeLane = lane;
      this.meshClaimSpot(key(lane), job.pipeMissed ? job.pipeSince - PIPE_SKIP_BONUS_MS : job.pipeSince);
    };

    if (Game.animating() && (getTileCoords(localTile())?.z ?? 0) >= 3430) { // still in there
      await Execution.delayTicks(1);
      return;
    }
    const waited = now - (job.pipeSince ||= now);
    if (job.pipeLane == null && waited <= PIPE_WAIT_MS) {
      const here = getTileCoords(localTile());
      const queue = (lane) => (this.isMeshEnabled() ? this.meshPeerCountAtSpot(key(lane)) : 0);
      claim([0, 1].sort((a, b) => queue(a) - queue(b) || taken(a) - taken(b) || Math.abs(here.x - GNOME_PIPES[a].x) - Math.abs(here.x - GNOME_PIPES[b].x))[0]);
      await Execution.delayTicks(1); // claims made at the same moment
      return;
    }
    const rankInfo = job.pipeLane == null ? { rank: 0, reason: "clear" } : pipeRankInfo(job.pipeLane);
    const rank = rankInfo.rank;
    if (waited + rank * PIPE_LOCK_MS > PIPE_WAIT_MS) {
      this.log(`gnome agility: the pipe is too crowded (${Math.round(waited / 1000)}s, ${rank} of ours ahead) - skipping it this lap`);
      job.pipeMissed = true;
      job.pipeSkip = true;
      this.agility.pipeSkips = (this.agility.pipeSkips ?? 0) + 1;
      job.pipeSince = 0;
      leave();
      return;
    }
    const other = 1 - job.pipeLane;
    if (this.isMeshEnabled() ? this.meshPeerCountAtSpot(key(other)) === 0 && (rank > 0 || (taken(job.pipeLane) && !taken(other))) : taken(job.pipeLane) && !taken(other)) {
      claim(other); // nobody of ours is there
      return;
    }
    if (rank > 0) {
      if (rankInfo.reason === "higher_level" && this.mesh)
        this.mesh.pipeYields = (this.mesh.pipeYields ?? 0) + 1;
      const why = rankInfo.reason === "higher_level" ? "higher lvl ahead"
        : rankInfo.reason === "skipped_first" ? "skipped bot ahead"
          : rankInfo.reason === "anti_starve" ? "waiting bot ahead"
            : "in line";
      this.status = `Gnome Agility: waiting for the pipe, ${rank} ahead (${why})`;
      await Execution.delayTicks(1);
      return;
    }

    // Nothing here counts as a failed obstacle: after half a minute the bot goes round the pipe anyway
    const at = GNOME_PIPES[job.pipeLane];
    this.status = "Gnome Agility [7/7]: Obstacle pipe";
    const loc = entrance(job.pipeLane);
    if (!loc) {
      const here = getTileCoords(localTile());
      if (here.x !== at.x || here.z !== at.z - 1)
        await walkNear(new Tile(at.x, at.z - 1, 0), 0);
      await Execution.delayTicks(1);
      return;
    }
    const xp0 = Skills.xp("agility");
    const tryAt = Date.now();
    const paid = () => Skills.xp("agility") > xp0; // comes last, a moment after the bot stands on the far side
    const atEntrance = () => {
      const here = getTileCoords(localTile());
      return here?.x === at.x && here.z === at.z - 1;
    };
    // It crawls at the entrance for nearly two seconds before its tile changes
    const inside = () => paid() || (getTileCoords(localTile())?.z ?? 0) >= at.z || (atEntrance() && Game.animating());
    // The client passes on the same message only once in a row, so standing at the entrance for three ticks says it too
    let there = 0;
    const refused = () => {
      if ((this.agility.pipeBusyAt ?? 0) >= tryAt)
        return true;
      if (!atEntrance())
        return false;
      there ||= Date.now();
      return Date.now() - there >= 1800;
    };
    if (!await loc.interact("Squeeze-through")) {
      await Execution.delayTicks(1);
      return;
    }
    await Execution.delayUntil(() => inside() || refused(), 5000);
    if (!inside())
      return; // walking up to it is no progress
    leave(); // the next one may try as soon as the lock is off
    await Execution.delayUntil(paid, 9000);
    await Execution.delayUntil(() => !Game.animating(), 2000);
    await Execution.delayTicks(1);
    if (paid())
      this.agility.laps++;
    if (paid() || (getTileCoords(localTile())?.z ?? 0) >= 3435) {
      job.fails = 0;
      job.pipeSince = 0;
      job.pipeMissed = false;
    }
  },

  // ---- Brimhaven Agility Arena Helpers (5x5 Platform Graph + Dijkstra + Hint Arrow) -------------
  nearestBrimhavenNode(tile) {
    const c = getTileCoords(tile);
    if (!c)
      return null;
    let bestCol = 0;
    let bestRow = 0;
    let bestDist = Infinity;
    for (let col = 0; col < 5; col++) {
      for (let row = 0; row < 5; row++) {
        const d = Math.max(Math.abs(c.x - BRIMHAVEN_AGILITY.cols[col]), Math.abs(c.z - BRIMHAVEN_AGILITY.rows[row]));
        if (d < bestDist) {
          bestDist = d;
          bestCol = col;
          bestRow = row;
        }
      }
    }
    return { col: bestCol, row: bestRow, key: `${bestCol},${bestRow}`, x: BRIMHAVEN_AGILITY.cols[bestCol], z: BRIMHAVEN_AGILITY.rows[bestRow], level: 3, dist: bestDist };
  },

  readBrimhavenHintNode() {
    const c = getTileCoords(typeof reader?.hintTile === "function" ? reader.hintTile() : null);
    if (!c || !isBrimhavenArenaTile(c))
      return null;
    const node = this.nearestBrimhavenNode(c);
    if (!node || node.dist > 4)
      return null;
    if (node.key !== this.agility.lastHintKey) {
      this.agility.lastHintKey = node.key;
      this.agility.taggedKey = null;
    }
    return node;
  },

  classifyBrimhavenObstacle(loc) {
    if (!loc)
      return null;
    const nm = lcName(loc.name);
    for (const rule of BRIMHAVEN_OBSTACLE_RULES) {
      if (rule.ids.includes(loc.id) || (nm && rule.nameRe.test(nm)))
        return rule;
    }
    return null;
  },

  findCorridorObstacle(fromNode, toNode) {
    const midX = Math.round((fromNode.x + toNode.x) / 2);
    const midZ = Math.round((fromNode.z + toNode.z) / 2);
    const mid = new Tile(midX, midZ, 3);
    const locs = Locs.query().withinOf(mid, 5).results();
    const matched = [];
    for (const loc of locs) {
      const rule = this.classifyBrimhavenObstacle(loc);
      if (!rule)
        continue;
      const lt = loc.tile();
      const dFrom = chebyshevDist(fromNode, lt);
      matched.push({ loc, rule, dFrom });
    }
    if (!matched.length)
      return null;
    // Prefer the end of the obstacle closest to our current platform!
    matched.sort((a, b) => a.dFrom - b.dFrom || a.rule.cost - b.rule.cost);
    return matched[0];
  },

  // An obstacle that did not work three times running is gone round for ten minutes, where there is another way.
  noteBrimhavenEdge(from, to, crossed, now = Date.now()) {
    const all = this.agility.badEdges ??= new Map();
    const key = [from.key, to.key].sort().join("|");
    if (crossed) {
      all.delete(key);
      return;
    }
    const fails = (all.get(key)?.fails ?? 0) + 1;
    all.set(key, { fails, until: fails >= 3 ? now + 600000 : 0 });
    if (fails === 3)
      this.log(`brimhaven agility: the obstacle between ${key.replace("|", " and ")} does not work - going round it`);
  },

  brimhavenDijkstraPath(startNode, targetNode, agilLvl) {
    const dist = new Map;
    const prev = new Map;
    const unvisited = [];
    for (let c = 0; c < 5; c++) {
      for (let r = 0; r < 5; r++) {
        const key = `${c},${r}`;
        dist.set(key, key === startNode.key ? 0 : Infinity);
        unvisited.push({ col: c, row: r, key, x: BRIMHAVEN_AGILITY.cols[c], z: BRIMHAVEN_AGILITY.rows[r], level: 3 });
      }
    }
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (unvisited.length > 0) {
      unvisited.sort((a, b) => dist.get(a.key) - dist.get(b.key));
      const cur = unvisited.shift();
      const curD = dist.get(cur.key);
      if (!Number.isFinite(curD) || cur.key === targetNode.key)
        break;
      for (const [dc, dr] of dirs) {
        const nc = cur.col + dc;
        const nr = cur.row + dr;
        if (nc < 0 || nc > 4 || nr < 0 || nr > 4)
          continue;
        const nKey = `${nc},${nr}`;
        const nNode = { col: nc, row: nr, key: nKey, x: BRIMHAVEN_AGILITY.cols[nc], z: BRIMHAVEN_AGILITY.rows[nr], level: 3 };
        const obs = this.findCorridorObstacle(cur, nNode);
        let weight = 2.4;
        if (obs) {
          if (agilLvl < obs.rule.req)
            continue; // Cannot pass this obstacle at current effective Agility level
          weight = obs.rule.cost;
        }
        if (Date.now() < (this.agility?.badEdges?.get([cur.key, nKey].sort().join("|"))?.until ?? 0))
          weight += 1000; // only when nothing else leads there
        const alt = curD + weight;
        if (alt < dist.get(nKey)) {
          dist.set(nKey, alt);
          prev.set(nKey, { from: cur, to: nNode, obs });
        }
      }
    }
    const path = [];
    let k = targetNode.key;
    while (prev.has(k)) {
      const edge = prev.get(k);
      path.unshift(edge);
      k = edge.from.key;
    }
    return path;
  },

  async crossBrimhavenEdge(edge) {
    const { from, to } = edge;
    const obs = edge.obs ?? this.findCorridorObstacle(from, to);
    if (!obs) {
      const arrived = await walkNear(new Tile(to.x, to.z, 3), 2);
      this.noteBrimhavenEdge(from, to, arrived !== false);
      return true;
    }
    const approachX = from.x + Math.sign(to.x - from.x) * 3;
    const approachZ = from.z + Math.sign(to.z - from.z) * 3;
    const approach = new Tile(approachX, approachZ, 3);
    if (!isWithinTile(approach, 4))
      await walkNear(approach, 2);
    const liveObs = this.findCorridorObstacle(from, to) ?? obs;
    const before = getTileCoords(localTile());
    let clicked = false;
    for (const op of liveObs.rule.ops) {
      try {
        if (await liveObs.loc.interact(op)) {
          clicked = true;
          break;
        }
      } catch (err) { rethrowStop(err); this.recordError("agility:crossBrimhavenEdge", err); }
    }
    if (!clicked) {
      this.noteBrimhavenEdge(from, to, false);
      return false;
    }

    const reachedOrFell = () => this.hasReachedBrimhavenOrFell(before, to);
    await Execution.delayUntil(reachedOrFell, 7000);
    await Execution.delayUntil(() => !Game.animating(), 2000);
    const crossed = reachedOrFell();
    this.noteBrimhavenEdge(from, to, crossed);
    return crossed;
  },

  // One step towards the ladder out of the arena.
  async brimhavenExitLeg() {
    const here = localTile();
    if ((here?.level ?? 0) === 0) {
      this.status = "climbing out of Brimhaven pit floor";
      await this.climbOutOfBrimhavenPit();
      return;
    }
    const curNode = this.nearestBrimhavenNode(here);
    const exitNode = { col: 4, row: 4, key: "4,4", x: 2805, z: 9590, level: 3 };
    if (curNode && curNode.key !== exitNode.key) {
      this.status = "pathing to Brimhaven exit ladder";
      const path = this.brimhavenDijkstraPath(curNode, exitNode, Skills.level("agility"));
      if (path.length > 0) {
        await this.crossBrimhavenEdge(path[0]);
        return;
      }
    }
    const exitLadder = Locs.query()
      .where((l) => l.id === BRIMHAVEN_AGILITY.exitLadderId || lcName(l.name) === "ladder")
      .withinOf(BRIMHAVEN_AGILITY.exitLadderTile, 6)
      .nearest();
    if (exitLadder) {
      await exitLadder.interact("Climb-up");
      await Execution.delayUntil(() => !isBrimhavenArenaTile(localTile()), 5000);
    }
  },

  // A job can end inside the arena: whatever comes next, the bot has to get out first. True once it is outside.
  async leaveBrimhavenArena() {
    for (let leg = 0; leg < 16 && isBrimhavenArenaTile(localTile()); leg++) {
      const food = Skills.hpFraction() < 0.5 ? this.heldFood?.() : null;
      if (food)
        await food.interact("Eat");
      else
        await this.brimhavenExitLeg();
      await Execution.delayTicks(1);
    }
    return !isBrimhavenArenaTile(localTile());
  },

  // ---- Brimhaven Travel (Ardougne Ship <-> Brimhaven Dock or Glory -> Karamja) ------------------
  async sailToBrimhaven() {
    const here = localTile();
    if (isKaramjaTile(here)) {
      // If standing on ship deck (level 1), cross gangplank to dock
      if ((here?.level ?? 0) === 1) {
        const plank = Locs.query().name("Gangplank").within(10).nearest();
        if (plank) {
          await plank.interact("Cross");
          await Execution.delayUntil(() => (localTile()?.level ?? 1) === 0, 5000);
        }
      }
      return isKaramjaTile(localTile()) && (localTile()?.level ?? 0) === 0;
    }

    // Fast path: Amulet of glory -> Karamja
    if (this.settings.bool("useTeleports", true) && this.findHeldTeleportItem("glory")) {
      if (await this.rubTeleportJewelry("glory", "karamja"))
        return true;
    }

    // Ship path: Captain Barnaby at Ardougne South dock (30 gp out + 30 gp return safety check)
    const hasExitTele = this.settings.bool("useTeleports", true)
      && !!this.findHeldTeleportItem("dueling"); // the others land east of the mountain
    const minBoardingGp = hasExitTele ? BRIMHAVEN_AGILITY.boatFare : (BRIMHAVEN_AGILITY.boatFare * 2);
    if (invCoins() < minBoardingGp) {
      this.log(`brimhaven ship guard: only ${invCoins()}gp held (< ${minBoardingGp}gp needed for safe return) — topping up fare first`);
      const fareState = await this.ensureBoatFareCoins(minBoardingGp, true, minBoardingGp + BRIMHAVEN_AGILITY.boatFare);
      if (fareState === "failed") {
        this.activeJob = null; // no way to raise the fare for now: do something else
        this.needsReaudit = true;
      }
      if (fareState !== "ready")
        return false;
    }
    this.status = "traveling to Ardougne dock (Captain Barnaby)";
    if (!isWithinTile(BRIMHAVEN_AGILITY.ardyDockTile, 8)) {
      await this.safeWalkNear(BRIMHAVEN_AGILITY.ardyDockTile, 3, "Ardougne dock");
      return false;
    }
    const cap = Npcs.query().name("Captain Barnaby").within(12).nearest();
    if (!cap)
      return false;
    this.status = "sailing to Brimhaven (30gp)";
    await interactAny(cap, ["Pay-fare", "Talk-to"]);
    await Execution.delayUntil(() => isKaramjaTile(localTile()) || ChatDialog.isOpen(), 5000);
    await driveChatDialog(/yes|brimhaven|okay|pay/i, { maxSteps: 6, stopWhen: () => isKaramjaTile(localTile()) });
    await Execution.delayUntil(() => isKaramjaTile(localTile()), 8000);
    return this.jobTried?.(this.activeJob, "the boat to Brimhaven", isKaramjaTile(localTile())) ?? isKaramjaTile(localTile());
  },

  async sailBackFromBrimhaven() {
    const here = localTile();
    if (!isKaramjaTile(here)) {
      if ((here?.level ?? 0) === 1) {
        const plank = Locs.query().name("Gangplank").within(10).nearest();
        if (plank) {
          await plank.interact("Cross");
          await Execution.delayUntil(() => (localTile()?.level ?? 1) === 0, 5000);
        }
      }
      return !isKaramjaTile(localTile()) && (localTile()?.level ?? 0) === 0;
    }
    // Glories land in the east and the customs talk is a long one: the shared way off the island handles both
    await this.leaveKaramjaIfNeeded(BRIMHAVEN_AGILITY.ardyDockTile);
    return !isKaramjaTile(localTile());
  },

  async redeemBrimhavenTickets() {
    const tix = invCountById(BRIMHAVEN_AGILITY.ticketId);
    if (tix < 1)
      return false;
    if (!isWithinTile(BRIMHAVEN_AGILITY.jackieTile, 8)) {
      await walkNear(BRIMHAVEN_AGILITY.jackieTile, 2);
      return false;
    }
    const jackie = Npcs.query().name("Pirate Jackie the Fruit").within(12).nearest();
    if (!jackie)
      return false;
    this.status = `redeeming ${n(tix)} Brimhaven Agility tickets`;
    const beforeTix = tix;
    await interactAny(jackie, ["Trade", "Talk-to"]);
    await Execution.delayUntil(() => ChatDialog.isMainMakePanel() || ChatDialog.isOpen(), 4500);

    for (const tier of BRIMHAVEN_AGILITY.redeemTiers) {
      if (invCountById(BRIMHAVEN_AGILITY.ticketId) < tier.qty)
        continue;
      if (ChatDialog.isMainMakePanel()) {
        for (const k of tier.match) {
          if (await ChatDialog.makeFromPanel(k)) {
            await Execution.delayTicks(2);
            break;
          }
        }
      } else if (ChatDialog.isOpen()) {
        await driveChatDialog((o) => tier.match.some((m) => lcName(o).includes(m)) || /reward|ticket|experience|agility/i.test(o), { maxSteps: 6, breakOnNoMatch: true });
      }
      if (invCountById(BRIMHAVEN_AGILITY.ticketId) < beforeTix) {
        this.log(`brimhaven: redeemed ${beforeTix - invCountById(BRIMHAVEN_AGILITY.ticketId)} tickets with Pirate Jackie the Fruit!`);
        return true;
      }
    }
    return invCountById(BRIMHAVEN_AGILITY.ticketId) < beforeTix;
  },

  // ---- Brimhaven Agility Arena State Machine (Bank -> Sail -> Pay Izzy -> Tag Pillars -> Redeem) -
  async runBrimhavenAgility(job, sessionOver) {
    const here = localTile();
    const inArena = isBrimhavenArenaTile(here);
    const redeemAt = this.settings.num("brimhavenRedeemAt", 1000);
    const ticketsHeld = invCountById(BRIMHAVEN_AGILITY.ticketId);
    if (job.fails >= 8 && job.phase !== "exit") {
      this.log("brimhaven agility: repeated failures - exiting arena");
      this.noteGivenUp?.(`failed ${job.fails} times`);
      if (inArena) {
        job.givenUp = true; // out, and not back in after the bank
        job.phase = "exit";
        job.fails = 0;
        return;
      }
      this.activeJob = null;
      this.focus = null;
      this.needsReaudit = true;
      return;
    }

    // 1. Banking phase (Ardougne South bank: food + coins + tickets + teleport jewelry)
    if (job.phase === "bank") {
      if (inArena) {
        job.phase = "exit";
        return;
      }
      if (isKaramjaTile(here)) {
        await this.sailBackFromBrimhaven();
        return;
      }
      this.status = "banking for Brimhaven Agility Arena";
      const prefBank = { name: "Ardougne South bank", tile: BRIMHAVEN_AGILITY.ardyBankTile };
      if (!await this.goToOpenBank(prefBank))
        return;

      await safeDepositAllExcept(["Agility arena ticket"]);
      if (bankCount(BRIMHAVEN_AGILITY.ticketId) > 0)
        await safeWithdrawById(BRIMHAVEN_AGILITY.ticketId, bankCount(BRIMHAVEN_AGILITY.ticketId));

      if (this.settings.bool("useTeleports", true)) {
        if (!this.findHeldTeleportItem("glory"))
          await this.withdrawLowestChargeJewelry("glory", false);
        if (!this.findHeldTeleportItem("dueling"))
          await this.withdrawLowestChargeJewelry("dueling", false);
      }

      // Withdraw ONLY the exact required Brimhaven entry fee + boat fare(s) (never excess coins)
      const entryNeed = this.agility.brimhavenPaid ? 0 : BRIMHAVEN_AGILITY.entryFee;
      const boatOutNeed = this.findHeldTeleportItem("glory") ? 0 : BRIMHAVEN_AGILITY.boatFare;
      const boatBackNeed = this.findHeldTeleportItem("dueling") ? 0 : BRIMHAVEN_AGILITY.boatFare;
      const exactNeedCoins = entryNeed + boatOutNeed + boatBackNeed;
      const bufferedCoins = boatBackNeed > 0 ? exactNeedCoins + BRIMHAVEN_AGILITY.boatFare : exactNeedCoins;
      const coinTarget = (bankCoins() + invCoins() >= bufferedCoins) ? bufferedCoins : exactNeedCoins;
      const coinDeficit = Math.max(0, coinTarget - invCoins());
      if (coinDeficit > 0 && bankCoins() > 0)
        await safeWithdrawByName("Coins", Math.min(bankCoins(), coinDeficit));

      const { total: takenFood } = await this.withdrawFood(Math.min(20, Math.max(0, 26 - invUsed())));
      await this.closeBankAndSync();

      if (invCoins() < exactNeedCoins || (takenFood === 0 && this.foodInPack() === 0)) {
        this.log(`brimhaven agility: insufficient coins (${invCoins()}gp) or food (${this.foodInPack()}) - re-auditing`);
        this.activeJob = null;
        this.focus = null;
        this.needsReaudit = true;
        return;
      }
      job.phase = "travel";
      return;
    }

    // 2. Travel to Brimhaven, pay Cap'n Izzy, and climb down into the Arena!
    if (job.phase === "travel") {
      if (inArena) {
        job.phase = "arena";
        return;
      }
      if (!await this.sailToBrimhaven())
        return;

      if (!isWithinTile(BRIMHAVEN_AGILITY.izzyTile, 8)) {
        this.status = "walking to Brimhaven Agility Arena entrance";
        await walkNear(BRIMHAVEN_AGILITY.izzyTile, 3);
        if (!questWalkedTo(this, job.walks ??= {}, BRIMHAVEN_AGILITY.izzyTile, 8, "the arena") && job.walks.stuckWalk)
          this.giveUpJob(job, "cannot get to the arena");
        return;
      }

      // Redeem accumulated tickets before entering if at target cap
      if (ticketsHeld >= redeemAt) {
        await this.redeemBrimhavenTickets();
        return;
      }

      if (!this.agility.brimhavenPaid) {
        const izzy = Npcs.query().name("Cap'n Izzy No-Beard").within(12).nearest();
        if (!izzy) {
          job.fails++;
          await Execution.delayTicks(3);
          return;
        }
        this.status = "paying Cap'n Izzy No-Beard (200gp)";
        await interactAny(izzy, ["Pay-fare", "Talk-to"]);
        await Execution.delayUntil(() => this.agility.brimhavenPaid || ChatDialog.isOpen(), 4000);
        await driveChatDialog(/yes|pay|sure|200|okay/i, { maxSteps: 6, stopWhen: () => this.agility.brimhavenPaid });
        // Even if dialogue closed silently after paying, attempt ladder next tick
        this.agility.brimhavenPaid = true;
        this.saveState(true);
        return;
      }

      this.status = "entering Brimhaven Agility Arena ladder";
      const ladder = Locs.query()
        .where((l) => l.id === BRIMHAVEN_AGILITY.entranceLadderId || lcName(l.name) === "ladder")
        .withinOf(BRIMHAVEN_AGILITY.entranceLadderTile, 6)
        .nearest();
      if (!ladder) {
        await walkNear(BRIMHAVEN_AGILITY.entranceLadderTile, 2);
        job.fails++;
        return;
      }
      await ladder.interact("Climb-down");
      await Execution.delayUntil(() => isBrimhavenArenaTile(localTile()) || ChatDialog.isOpen(), 5000);
      if (ChatDialog.isOpen()) {
        while (ChatDialog.canContinue()) {
          await ChatDialog.continue();
          await Execution.delayTicks(2);
        }
      }
      if (isBrimhavenArenaTile(localTile())) {
        if (!this.agility.brimhavenPaid) {
          this.agility.brimhavenPaid = true;
          this.saveState(true);
        }
        job.phase = "arena";
        job.fails = 0;
      } else {
        this.agility.brimhavenPaid = false;
        this.saveState(true);
        job.fails++;
      }
      return;
    }

    // 3. Exit Arena cleanly -> redeem tickets -> return to mainland if session over
    if (job.phase === "exit") {
      if (inArena) {
        await this.brimhavenExitLeg();
        return;
      }

      // Back on Brimhaven surface: redeem if at cap or finishing session!
      if (ticketsHeld >= redeemAt || (sessionOver && ticketsHeld >= 100) || Skills.xp("agility") >= MAX_XP) {
        await this.redeemBrimhavenTickets();
      }
      if (sessionOver || Skills.xp("agility") >= MAX_XP || job.noXpRounds >= 3 || job.givenUp) {
        await this.sailBackFromBrimhaven();
        if (!isKaramjaTile(localTile())) {
          if (job.goalHit)
            this.completeSkillGoal(job.goalHit, "brimhaven agility");
          this.activeJob = null;
          this.focus = null;
          this.needsReaudit = true;
        }
        return;
      }
      job.phase = "bank";
      return;
    }

    // 4. Inside Brimhaven Agility Arena!
    if (!inArena) {
      job.phase = "travel";
      return;
    }

    // Eat food if HP drops below threshold; exit cleanly if out of food or session/ticket cap reached
    const hp = Skills.hpFraction();
    if (hp < this.settings.num("eatBelowPercent", 60) / 100) {
      const food = this.heldFood();
      if (food) {
        this.status = `eating ${food.name} in Brimhaven Arena`;
        await food.interact("Eat");
        await Execution.delayTicks(3);
        return;
      }
      if (hp < 0.45) {
        this.log("brimhaven agility: low HP & out of food - exiting to restock");
        job.phase = "exit";
        return;
      }
    }

    if (sessionOver || ticketsHeld >= redeemAt || Skills.xp("agility") >= MAX_XP) {
      this.log(`brimhaven agility: exiting (${ticketsHeld >= redeemAt ? `${ticketsHeld} tickets ready to redeem` : (job.goalHit ? `reached ${job.goalHit.reason}` : "99 Agility")})`);
      job.phase = "exit";
      return;
    }

    // Pit floor recovery (level 0 -> climb a rope back up to level 3!)
    if ((here?.level ?? 0) === 0) {
      this.status = "recovering from Brimhaven pit floor";
      await this.climbOutOfBrimhavenPit();
      return;
    }

    const agilLvl = Skills.level("agility");
    const curNode = this.nearestBrimhavenNode(here);
    if (!curNode)
      return;

    const hintNode = this.readBrimhavenHintNode();
    const needTag = !!(hintNode && this.agility.taggedKey !== hintNode.key);

    // 4A. Active pillar needs tagging -> step-by-step Dijkstra!
    if (needTag) {
      if (curNode.key === hintNode.key) {
        this.status = `tagging Brimhaven pillar (${hintNode.key})`;
        const disp = Locs.query()
          .where((l) => l.id === BRIMHAVEN_AGILITY.dispenserId || lcName(l.name) === "ticket dispenser")
          .withinOf(new Tile(hintNode.x, hintNode.z, 3), 6)
          .nearest();
        if (disp) {
          const beforeTix = invCountById(BRIMHAVEN_AGILITY.ticketId);
          await disp.interact("Tag");
          await Execution.delayUntil(
            () => invCountById(BRIMHAVEN_AGILITY.ticketId) > beforeTix || this.agility.taggedKey === hintNode.key,
            4000
          );
          this.agility.taggedKey = hintNode.key;
          return;
        }
      }
      const path = this.brimhavenDijkstraPath(curNode, hintNode, agilLvl);
      if (path.length > 0) {
        const nextEdge = path[0];
        this.status = `Brimhaven: ${curNode.key}->${hintNode.key} via ${nextEdge.obs?.rule?.key ?? "walk"} (${path.length} hops)`;
        await this.crossBrimhavenEdge(nextEdge);
        return;
      }
    }

    // 4B. Pillar already tagged (or no hint exposed) -> farm the highest-XP adjacent safe obstacle!
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const adjEdges = [];
    for (const [dc, dr] of dirs) {
      const nc = curNode.col + dc;
      const nr = curNode.row + dr;
      if (nc < 0 || nc > 4 || nr < 0 || nr > 4)
        continue;
      const nNode = { col: nc, row: nr, key: `${nc},${nr}`, x: BRIMHAVEN_AGILITY.cols[nc], z: BRIMHAVEN_AGILITY.rows[nr], level: 3 };
      const obs = this.findCorridorObstacle(curNode, nNode);
      if (!obs || agilLvl < obs.rule.req || obs.rule.key === "darts" || obs.rule.key === "plank")
        continue;
      adjEdges.push({ from: curNode, to: nNode, obs });
    }
    if (adjEdges.length > 0) {
      adjEdges.sort((a, b) => (b.obs.rule.farm ? 1 : 0) - (a.obs.rule.farm ? 1 : 0) || b.obs.rule.xp - a.obs.rule.xp || a.obs.rule.cost - b.obs.rule.cost);
      const bestFarm = adjEdges[0];
      this.status = `Brimhaven farming ${bestFarm.obs.rule.key} (${bestFarm.obs.rule.xp} xp) while awaiting next pillar`;
      await this.crossBrimhavenEdge(bestFarm);
      return;
    }
    await Execution.delayTicks(3);
  }
};
