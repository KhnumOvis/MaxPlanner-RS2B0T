// src/activities/combat/pvmCamps.js: Unified Combat Gearing, Skill-Scoped Combat NPC Shopping & Auto Tier Re-Gearing
import { Bank, Equipment, Execution, Game, GroundItems, Inventory, Locs, Npcs, Skills, Tile } from "@rs2b0t/api";
import { bankCount, chebyshevDist, getTileCoords, interactAny, interactReachable, invCount, invCountById, invFree, invFull, isWithinTile, localTile, pickFightTarget, safeDepositAllExcept, safeWithdrawById, rethrowStop } from "../../core/abiHelpers.js";
import { MELEE_SKILLS } from "../../data/combat.js";
import { BONE_LOOT_RE, MAX_XP, isStackableItemId, lcName, n, pickBestLoot } from "../../data/items.js";
import { isQuestComplete } from "../../data/quests.js";
import { BANKS_2004, PVM_CAMPS } from "../../data/world.js";
import { findQuestLoc, questLocDiagnostic } from "../../quests/helpers.js";

function waterfallLegFor(tile) {
  const c = getTileCoords(tile);
  if (!c)
    return "Surface";
  const fg = PVM_CAMPS.firegiant;
  if (c.z > 9000)
    return "InDungeon";
  if (c.x === fg.ledge.x && c.z === fg.ledge.z)
    return "AtLedge";
  if (chebyshevDist(c, fg.postRock) <= 3)
    return "PastRock";
  if (c.x >= fg.throwZone.minX && c.x <= fg.throwZone.maxX && c.z >= fg.throwZone.minZ && c.z <= fg.throwZone.maxZ)
    return "AtLanding";
  if (chebyshevDist(c, fg.washedOut) <= 6)
    return "WashedOut";
  if (chebyshevDist(c, fg.raftStand) <= 5)
    return "AtRaft";
  return "Surface";
}

function inFireGiantEastRoom(tile) {
  const c = getTileCoords(tile);
  // Covers the east room incl. the crate alcove (2589, 9888) and meleeAnchor±radius while staying east of WF_DOOR_A (2568, 9893) and hallway (x<=2570).
  return !!c && c.x >= 2571 && c.x <= 2593 && c.z >= 9878 && c.z <= 9904;
}

function yanilleZoneFor(tile) {
  const c = getTileCoords(tile);
  if (!c || c.x < 2560 || c.x > 2623 || c.z < 9472 || c.z > 9599)
    return "outside";
  if (c.z >= 9536)
    return "pit";
  return c.z >= 9519 ? "north" : "warrior";
}

function inChaosTowerBounds(tile) {
  const c = getTileCoords(tile);
  const b = PVM_CAMPS.chaosdruid.spots["Chaos Druid Tower"].towerBounds;
  return !!c && c.level === 0 && c.x >= b.minX && c.x <= b.maxX && c.z >= b.minZ && c.z <= b.maxZ;
}

export const pvmCampMethods = {
  resolveMeleeStyleForCamp() {
    return this.resolveEffectiveMeleeStyle();
  },

  pickNativePvMCampPlan(snap = null) {
    if (this.isCombatOff())
      return null;

    const modePref = String(this.settings.str("pvmMode", "auto") ?? "auto").trim().toLowerCase();
    if (modePref === "native" || modePref === "dragons")
      return null;

    const s = snap ?? this.getSnapshot();
    const meleeOpen = MELEE_SKILLS.some((sk) => (s.xp[sk] ?? 0) < MAX_XP);
    const prayerOpen = (s.xp.prayer ?? 0) < MAX_XP;
    const herbloreOpen = (s.xp.herblore ?? 0) < MAX_XP;
    if (!meleeOpen && !prayerOpen && !herbloreOpen)
      return null;

    const avg = s.meleeAvg;
    const cb = s.combatLevel;
    const food = s.foodCount;
    const minFood = 8;
    const hasWaterfall = isQuestComplete(s.questMap.get("waterfall quest"));
    const hasDruidic = isQuestComplete(s.questMap.get("druidic ritual"));
    const hasGlarial = (s.bankStock.get(295) ?? 0) >= 1 || Equipment.contains("Glarial's amulet");
    const hasRope = (s.bankStock.get(954) ?? 0) >= 1 || invCountById(954) >= 1;
    const meleeStyle = this.resolveMeleeStyleForCamp();

    const isShut = (campKey, subSpot = null) => this.isFightSpotBlocked(this.campSpotKey(campKey, subSpot));

    const buildFireGiant = () => {
      if (isShut("firegiant") || !hasWaterfall || !hasGlarial || !hasRope || avg < 55 || food < Math.max(12, minFood))
        return null;
      if (!this.canTravelTo(PVM_CAMPS.firegiant.raftStand))
        return null;
      return {
        campKey: "firegiant",
        meleeStyle,
        foodWithdraw: Math.min(20, Math.max(12, food)),
        reason: `Waterfall Fire Giants (${meleeStyle}, avg ${avg.toFixed(0)})`
      };
    };

    const buildChaosDruid = () => {
      if (avg < 25 || food < minFood)
        return null;
      const spots = PVM_CAMPS.chaosdruid.spots;
      const eligibleSubSpots = [];
      if (this.isAlternativeRoute() && (s.levels.agility ?? 1) >= 40 && this.canTravelTo(spots["Yanille Dungeon"].bankTile))
        eligibleSubSpots.push("Yanille Dungeon");
      if ((s.levels.thieving ?? 1) >= 46 && this.canTravelTo(spots["Chaos Druid Tower"].field))
        eligibleSubSpots.push("Chaos Druid Tower");
      if (!eligibleSubSpots.includes("Yanille Dungeon") && (s.levels.agility ?? 1) >= 40 && this.canTravelTo(spots["Yanille Dungeon"].bankTile))
        eligibleSubSpots.push("Yanille Dungeon");
      if (this.settings.bool("allowWilderness", false) && this.canTravelTo(spots["Edgeville Dungeon"].bankTile))
        eligibleSubSpots.push("Edgeville Dungeon");
      const safeSubSpots = eligibleSubSpots.filter((name) => !isShut("chaosdruid", name));
      if (!safeSubSpots.length)
        return null;
      let subSpot = safeSubSpots[0];
      if (this.isMeshEnabled() && safeSubSpots.length > 1) {
        const ranked = safeSubSpots.map((name, idx) => {
          const k = `pvm:chaosdruid:${lcName(name)}`;
          return { name, idx, peers: this.meshPeerCountAtSpot(k), tb: this.meshSpotTieBreak(k) };
        });
        ranked.sort((a, b) => a.peers - b.peers || a.tb - b.tb || a.idx - b.idx);
        if (ranked[0].name !== subSpot && ranked[0].peers < this.meshPeerCountAtSpot(`pvm:chaosdruid:${lcName(subSpot)}`)) {
          this.mesh.spotAvoids++;
          this.log(`mesh spread: choosing ${ranked[0].name} for Chaos Druids (avoiding peer at ${subSpot})`);
        }
        subSpot = ranked[0].name;
      }
      return {
        campKey: "chaosdruid",
        subSpot,
        meleeStyle,
        foodWithdraw: Math.min(14, Math.max(8, food)),
        reason: `Chaos Druids @ ${subSpot} (herbs + law/nature runes)`
      };
    };

    const buildRockCrab = () => {
      if (isShut("rockcrab") || avg < 20 || avg >= 75 || !this.canTravelTo(PVM_CAMPS.rockcrab.spots[0]))
        return null;
      return {
        campKey: "rockcrab",
        meleeStyle,
        foodWithdraw: Math.min(16, food),
        reason: `Rellekka Rock Crabs (${meleeStyle}, AFK combat)`
      };
    };

    const buildHillGiant = () => {
      if (isShut("hillgiant") || avg < 25 || food < minFood || !this.canTravelTo(PVM_CAMPS.hillgiant.bankTile))
        return null;
      return {
        campKey: "hillgiant",
        meleeStyle,
        foodWithdraw: Math.min(14, Math.max(8, food)),
        reason: `Edgeville Hill Giants (Big bones + Limpwurt roots, ${meleeStyle})`
      };
    };

    if (modePref === "firegiant") return buildFireGiant();
    if (modePref === "chaosdruid") return buildChaosDruid();
    if (modePref === "rockcrab") return buildRockCrab();
    if (modePref === "hillgiant") return buildHillGiant();

    // Alternative leveling route in Auto PvM mode: let alternative native combat tiers (Monks / Khazard / Zanaris) run first!
    if (this.isAlternativeRoute()) {
      const altTier = this.combatTier();
      if (altTier && altTier.route === "alternative" && this.combatReady())
        return null;
    }

    // Auto mode: match progression & account supply needs
    if (avg >= 58 && hasWaterfall) {
      const fg = buildFireGiant();
      if (fg) return fg;
    }
    const herbCount = [199, 201, 203, 205, 207, 209, 211, 213, 215, 217, 249, 251, 253, 255, 257, 259, 261, 263, 265, 267]
      .reduce((acc, id) => acc + (s.usableStock.get(id) ?? 0), 0);
    if (hasDruidic && herbloreOpen && herbCount < 40 && avg >= 30 && cb >= 35) {
      const cd = buildChaosDruid();
      if (cd) return cd;
    }
    if (avg >= 20 && avg < 65) {
      const rc = buildRockCrab();
      if (rc) return rc;
    }
    if (avg >= 25 && (prayerOpen || herbloreOpen)) {
      const hg = buildHillGiant();
      if (hg) return hg;
    }
    return buildFireGiant() ?? buildChaosDruid() ?? buildRockCrab() ?? buildHillGiant();
  },

  startNativePvMCamp(plan) {
    if (!plan)
      return false;
    const campKey = plan.campKey;
    let spotIdx = 0;
    let spotTile = null;
    if (campKey === "rockcrab") {
      const list = PVM_CAMPS.rockcrab.spots;
      if (this.isMeshEnabled()) {
        const ranked = list.map((_, i) => {
          const k = `pvm:rockcrab:${i}`;
          return { i, peers: this.meshPeerCountAtSpot(k), tb: this.meshSpotTieBreak(k) };
        });
        ranked.sort((a, b) => a.peers - b.peers || a.tb - b.tb || a.i - b.i);
        spotIdx = ranked[0].i;
        if (spotIdx !== 0 && this.meshPeerCountAtSpot("pvm:rockcrab:0") > 0) {
          this.mesh.spotAvoids++;
          this.log(`mesh spread: starting Rock Crabs at spot #${spotIdx + 1} (avoiding peer at spot #1)`);
        }
      }
      spotTile = list[spotIdx];
    } else if (campKey === "chaosdruid") {
      spotTile = PVM_CAMPS.chaosdruid.spots[plan.subSpot].field;
    } else if (campKey === "hillgiant") {
      const list = PVM_CAMPS.hillgiant.spots;
      if (this.isMeshEnabled()) {
        const ranked = list.map((_, i) => {
          const k = `pvm:hillgiant:${i}`;
          return { i, peers: this.meshPeerCountAtSpot(k), tb: this.meshSpotTieBreak(k) };
        });
        ranked.sort((a, b) => a.peers - b.peers || a.tb - b.tb || a.i - b.i);
        spotIdx = ranked[0].i;
        if (spotIdx !== 0 && this.meshPeerCountAtSpot("pvm:hillgiant:0") > 0) {
          this.mesh.spotAvoids++;
          this.log(`mesh spread: starting Hill Giants at spot #${spotIdx + 1}`);
        }
      } else {
        spotIdx = Math.floor(Math.random() * list.length);
      }
      spotTile = list[spotIdx];
    } else if (campKey === "firegiant") {
      spotTile = PVM_CAMPS.firegiant.meleeAnchor;
    }

    this.mode = "pvm_camp";
    this.activeJob = {
      type: "pvm_camp",
      campKey,
      subSpot: plan.subSpot ?? null,
      meleeStyle: plan.meleeStyle,
      foodWithdraw: plan.foodWithdraw,
      spotIdx,
      spotTile,
      phase: "bank",
      failedWakes: 0,
      idle: 0,
      styleAt: 0,
      walkTries: 0,
      fails: 0,
      xp0: this.meleeXp(),
      lastXp: this.meleeXp(),
      lastXpAt: Date.now(),
      noXpRounds: 0,
      startedAt: Date.now(),
      skillGoal: this.computeMeleeStopTarget(plan.meleeStyle),
      reason: plan.reason
    };
    this.meshClaimSpot(this.currentMeshSpotKey());
    const snapTask = this.captureCurrentTaskState();
    if (snapTask)
      this.lockSkillTask(snapTask);
    this.log(`native PvM camp: ${plan.reason}${this.formatJobGoalTag(this.activeJob)}`);
    return true;
  },

  pvmCampBankInfo(job) {
    if (job.campKey === "rockcrab")
      return { name: PVM_CAMPS.rockcrab.bankName, tile: PVM_CAMPS.rockcrab.bankTile };
    if (job.campKey === "chaosdruid") {
      const sp = PVM_CAMPS.chaosdruid.spots[job.subSpot];
      return { name: sp.bankName, tile: sp.bankTile };
    }
    if (job.campKey === "hillgiant")
      return { name: PVM_CAMPS.hillgiant.bankName, tile: PVM_CAMPS.hillgiant.bankTile };
    return { name: PVM_CAMPS[job.campKey].bankName, tile: PVM_CAMPS[job.campKey].bankTile };
  },

  pvmCampLootSet(job) {
    const arr = PVM_CAMPS[job.campKey]?.loot ?? [];
    return new Set(arr.map(lcName));
  },

  async pvmCampExitWaterfall(job = null) {
    const fg = PVM_CAMPS.firegiant;
    const leg = waterfallLegFor(localTile());
    if (leg !== "InDungeon" && leg !== "AtLedge")
      return true;

    // Try fast Camelot / Ardougne / Falador teleport if runes are held
    if (leg === "InDungeon") {
      const magicLvl = Skills.level("magic");
      if (typeof this.bestAnyTeleportFor === "function") {
        const heldTele = this.bestAnyTeleportFor(BANKS_2004.seers.tile, true, { emergency: true });
        if (heldTele) {
          const ok = heldTele.kind === "spell"
            ? await this.castSpellbookTeleport(heldTele.spellKey)
            : await this.rubTeleportJewelry(heldTele.familyKey, heldTele.destKey);
          if (ok && waterfallLegFor(localTile()) !== "InDungeon")
            return true;
        }
      }
      const canCam = magicLvl >= 45 && invCountById(563) >= 1 && (Equipment.contains("Staff of air") || invCountById(556) >= 5);
      if (canCam) {
        this.status = "teleporting to Camelot from Waterfall Dungeon";
        try {
          if (await Game.teleport("Camelot")) {
            await Execution.delayUntil(() => waterfallLegFor(localTile()) !== "InDungeon", 5500);
            if (waterfallLegFor(localTile()) !== "InDungeon")
              return true;
          }
        } catch (err) { rethrowStop(err); this.recordError("pvmCamps:pvmCampExitWaterfall", err); }
      }
    }

    // Free barrel exit: walk to exit door (2575, 9861, 0) -> Open -> Barrel ("Get in") -> washed out at (2527, 3413, 0)
    if (waterfallLegFor(localTile()) === "InDungeon") {
      if (!isWithinTile(fg.exitDoor, 4)) {
        this.status = "walking to Waterfall Dungeon exit door";
        await this.jobWalk(job, fg.exitDoor, 4, "Waterfall exit door");
        return false;
      }
      const door = Locs.query().name("Door").withinOf(fg.exitDoor, 5).nearest();
      if (door) {
        this.status = "exiting Waterfall Dungeon onto ledge";
        await door.interact("Open");
        await Execution.delayUntil(() => waterfallLegFor(localTile()) === "AtLedge", 5000);
      }
      this.jobTried?.(job, "the Waterfall exit door", waterfallLegFor(localTile()) !== "InDungeon");
      return false;
    }

    if (waterfallLegFor(localTile()) === "AtLedge") {
      let barrel = Locs.query().name("Barrel").action("Get in").within(6).nearest();
      for (let i = 0; i < 4 && !barrel; i++) {
        await Execution.delayTicks(1);
        barrel = Locs.query().name("Barrel").action("Get in").within(6).nearest();
      }
      if (barrel) {
        this.status = "riding barrel off Waterfall ledge";
        await barrel.interact("Get in");
        await Execution.delayUntil(() => waterfallLegFor(localTile()) === "WashedOut", 12000);
      }
      return this.jobTried(job, "the Waterfall barrel", waterfallLegFor(localTile()) !== "AtLedge");
    }
    return true;
  },

  async pvmCampEnterWaterfall(job) {
    const fg = PVM_CAMPS.firegiant;
    const noteFail = () => { job.fails = (job.fails ?? 0) + 1; };
    const leg = waterfallLegFor(localTile());
    if (leg === "InDungeon")
      return true;

    if (leg === "AtLedge") {
      if (!Equipment.contains("Glarial's amulet") && invCountById(295) > 0) {
        await Equipment.equip("Glarial's amulet");
        await Execution.delayTicks(2);
      }
      // The ledge doorway is three objects wide and only the middle one (id 2010) opens. The side
      // panels (2011/2012) also list "Open" but have no server script.
      const door = findQuestLoc({ ids: [fg.ledgeDoorId] })
        ?? Locs.query().action("Open").where((l) => {
          const t = l.tile();
          return t.x === fg.ledgeDoor.x && t.z === fg.ledgeDoor.z;
        }).within(5).nearest();
      let clicked = false;
      if (door) {
        this.status = "entering Waterfall Dungeon ledge door";
        clicked = await interactAny(door, ["Open"]);
        await Execution.delayUntil(() => waterfallLegFor(localTile()) !== "AtLedge", 8000);
      }
      if (waterfallLegFor(localTile()) !== "InDungeon") {
        noteFail();
        if (job.fails === 2 || job.fails === 6) {
          const t = door ? getTileCoords(door.tile()) : null;
          this.log(`Waterfall ledge door diagnostic: door=${door ? `${door.id}:${door.name}@${t?.x},${t?.z},${t?.level}` : "not found"} clicked=${clicked} amulet=${Equipment.contains("Glarial's amulet") ? "worn" : invCountById(295) > 0 ? "pack" : "MISSING"} ${questLocDiagnostic(3)}`);
        }
      }
      return waterfallLegFor(localTile()) === "InDungeon";
    }

    if (leg === "PastRock") {
      if (!isWithinTile(fg.treeStand, 0)) {
        this.status = "walking to Waterfall dead tree";
        await this.jobWalk(job, fg.treeStand, 0, "Waterfall dead tree");
        return false;
      }
      const tree = Locs.query().name("Dead tree").within(8).nearest();
      const rope = Inventory.items().find((i) => i && i.id === 954);
      if (tree && rope) {
        this.status = "roping down Waterfall dead tree";
        await rope.useOn(tree);
        await Execution.delayUntil(() => waterfallLegFor(localTile()) === "AtLedge", 12000);
      }
      if (waterfallLegFor(localTile()) === "PastRock")
        noteFail();
      return false;
    }

    if (leg === "AtLanding") {
      const here = getTileCoords(localTile());
      if (!here || here.x !== fg.ropeThrowStand.x || here.z !== fg.ropeThrowStand.z) {
        this.status = "stepping to Waterfall rope-throw stand";
        await this.jobWalk(job, fg.ropeThrowStand, 0, "Waterfall rope stand");
        return false;
      }
      const rock = Locs.query().name("Rock").within(12).nearest();
      const rope = Inventory.items().find((i) => i && i.id === 954);
      if (rock && rope) {
        this.status = "roping across Waterfall rock";
        await rope.useOn(rock);
        await Execution.delayUntil(() => waterfallLegFor(localTile()) === "PastRock", 12000);
      }
      if (waterfallLegFor(localTile()) === "AtLanding")
        noteFail();
      return false;
    }

    if (leg === "AtRaft") {
      const raft = Locs.query().name("Log raft").action("Board").within(8).nearest();
      if (raft) {
        this.status = "boarding Waterfall log raft";
        await raft.interact("Board");
        await Execution.delayUntil(() => waterfallLegFor(localTile()) === "AtLanding", 12000);
      }
      if (waterfallLegFor(localTile()) === "AtRaft")
        noteFail();
      return false;
    }

    this.status = "walking to Waterfall log raft";
    if (!await this.safeWalkNear(fg.raftStand, 2, "Waterfall log raft"))
      noteFail();
    return false;
  },

  async pvmCampExitChaosTower(job = null) {
    if (!inChaosTowerBounds(localTile()))
      return true;
    const insideDoorStand = new Tile(2564, 3356, 0);
    if (!isWithinTile(insideDoorStand, 2)) {
      this.status = "walking to Chaos Druid Tower door (exit)";
      await this.jobWalk(job, insideDoorStand, 2, "Chaos Druid Tower door");
      return false;
    }
    const door = Locs.query().name("Door").withinOf(insideDoorStand, 3).nearest();
    if (door) {
      this.status = "opening Chaos Druid Tower door to exit";
      await door.interact("Open") || await door.interact("Pick Lock");
      await Execution.delayUntil(() => !inChaosTowerBounds(localTile()), 4500);
    }
    return this.jobTried(job, "the Chaos Druid Tower door", !inChaosTowerBounds(localTile()));
  },

  async pvmCampExitYanilleWarrior(job = null) {
    const zone = yanilleZoneFor(localTile());
    if (zone !== "warrior")
      return true;
    const sp = PVM_CAMPS.chaosdruid.spots["Yanille Dungeon"];
    if (!isWithinTile(sp.ledgeSouth, 1)) {
      this.status = "walking to Yanille Balancing ledge (exit)";
      await this.jobWalk(job, sp.ledgeSouth, 1, "Yanille Balancing ledge south");
      return false;
    }
    const ledge = Locs.query().name("Balancing ledge").within(5).nearest();
    if (ledge) {
      this.status = "crossing Yanille Balancing ledge north";
      await ledge.interact("Walk-across");
      await Execution.delayUntil(() => yanilleZoneFor(localTile()) !== "warrior", 10000);
    }
    return this.jobTried(job, "the Yanille Balancing ledge", yanilleZoneFor(localTile()) !== "warrior");
  },

  async pvmCampEnsureSafeExit(job) {
    if (job.campKey.startsWith("brim"))
      return this.jobTried(job, "the way out of Brimhaven Dungeon", await this.leaveCampDungeonIfNeeded());
    if (job.campKey === "firegiant")
      return await this.pvmCampExitWaterfall(job);
    if (job.campKey === "chaosdruid" && job.subSpot === "Chaos Druid Tower")
      return await this.pvmCampExitChaosTower(job);
    if (job.campKey === "chaosdruid" && job.subSpot === "Yanille Dungeon")
      return await this.pvmCampExitYanilleWarrior(job);
    return true;
  },

  async pvmCampBank(job) {
    if (!await this.pvmCampEnsureSafeExit(job))
      return;
    if (await this.walkOffForQm(job))
      return;

    const bankInfo = this.pvmCampBankInfo(job);
    this.status = `banking for ${PVM_CAMPS[job.campKey].label} at ${bankInfo.name}`;
    if (!await this.goToOpenBank(bankInfo, job))
      return;

    if (job.hunt && !this.huntStillWanted(job)) {
      await safeDepositAllExcept([]);
      await this.closeBankAndSync();
      this.log(`no more fighting for ${PVM_CAMPS[job.campKey].label}: the Quartermaster has other plans`);
      this.activeJob = null;
      this.needsReaudit = true;
      return;
    }

    const keep = [];
    if (job.campKey === "firegiant") keep.push("Rope", "Glarial's amulet");
    if (job.campKey === "hillgiant") keep.push("Brass key");
    await safeDepositAllExcept(keep);

    // Equip best owned/buyable melee gear per slot (skipping amulet slot for Fire Giants since Glarial's amulet is required)
    const skipSlots = job.campKey === "firegiant" ? new Set(["amulet"]) : new Set();
    const { toWear, shopUpgrade } = await this.prepareCombatGearAtBank({ style: "melee", skipSlots, allowShop: !job.hunt });
    if (shopUpgrade) {
      await Bank.close();
      this.syncLiveStockFromCache();
      if (this.startSkillShopJob(shopUpgrade.id, 1, "combat", `PvM ${shopUpgrade.slot} upgrade (${shopUpgrade.name})`))
        return;
    }

    if (job.campKey === "firegiant") {
      if (!Equipment.contains("Glarial's amulet")) {
        if (invCountById(295) > 0 || (bankCount(295) > 0 && await safeWithdrawById(295, 1)))
          toWear.push({ id: 295, name: "Glarial's amulet" });
        else {
          await this.closeBankAndSync();
          this.log("native Fire Giants: missing Glarial's amulet in bank");
          this.activeJob = null;
          this.needsReaudit = true;
          return;
        }
      }
      if (invCountById(954) < 1 && !(bankCount(954) > 0 && await safeWithdrawById(954, 1))) {
        await this.closeBankAndSync();
        this.log("native Fire Giants: missing Rope in bank");
        this.activeJob = null;
        this.needsReaudit = true;
        return;
      }
    }

    if (job.campKey === "hillgiant" && invCountById(983) < 1 && bankCount(983) > 0) {
      await safeWithdrawById(983, 1);
    }

    if (job.campKey.startsWith("brim") && !await this.packForBrimhaven()) {
      await this.closeBankAndSync();
      this.log(`${PVM_CAMPS[job.campKey].label}: no axe or not enough coins for the way in`);
      this.activeJob = null;
      this.needsReaudit = true;
      return;
    }

    // Withdraw optional combat potions when pack space leaves room for the full food load
    await this.withdrawCombatPotions?.(job.style ?? "melee", { poisonous: !!PVM_CAMPS[job.campKey]?.spots?.[job.subSpot]?.poisonous, minFreeSlots: (job.foodWithdraw ?? 14) + 3 });
    // Withdraw food (leave 1 spare slot so equipping never fails on swap)
    await this.withdrawFood(Math.min(Math.max(0, (job.foodWithdraw ?? 14) - this.foodInPack()), Math.max(0, invFree() - 1)));

    await this.closeBankAndSync();

    const left = await this.wearAndCheck(toWear, "native PvM");
    job.gearBracketSig = this.combatGearBracketSig("melee");
    if (left.length > 0 && (job.gearTries = (job.gearTries ?? 0) + 1) <= 3)
      return; // back to the bank for the next best
    job.gearTries = 0;
    job.kitSeen = false;
    const gap = job.campKey === "firegiant" && !Equipment.contains("Glarial's amulet") ? "Glarial's amulet is not worn" : this.fightKitGap(job);
    if (gap) {
      if (/food$/.test(gap) && this.foodCount() < this.fightFoodMin(job)) {
        this.log(`native ${PVM_CAMPS[job.campKey].label}: ${gap} — re-auditing`);
        this.activeJob = null;
        this.clearLockedTask();
        this.needsReaudit = true;
      } else {
        this.restSkill("combat", gap);
      }
      return;
    }

    job.phase = "walk";
    job.walkTries = 0;
    job.fails = 0;
    job.failedWakes = 0;
  },

  async runPvMCampJob() {
    const job = this.activeJob;
    if (!job)
      return;
    const now = Date.now();

    if (job.fails >= 8) {
      this.log(`native PvM (${job.campKey}): repeated failures — resetting job`);
      this.noteGivenUp?.(`failed ${job.fails} times`);
      await this.pvmCampEnsureSafeExit(job);
      this.activeJob = null;
      this.clearLockedTask();
      this.needsReaudit = true;
      return;
    }

    if (job.phase === "finish") {
      if (!await this.pvmCampEnsureSafeExit(job))
        return;
      if (job.goalHit)
        this.completeSkillGoal(job.goalHit, `PvM ${job.campKey}`);
      else
        this.clearLockedTask();
      this.log(`native PvM complete (${job.reason}): +${n(this.meleeXp() - job.xp0)} melee xp`);
      this.activeJob = null;
      this.forceBankAudit = true;
      this.needsReaudit = true;
      return;
    }

    if (job.phase === "bank") {
      await this.pvmCampBank(job);
      return;
    }

    // ---- Travel Phase (camp-specific entry mechanics) ----
    if (job.phase === "walk") {
      if (job.campKey === "firegiant") {
        const inside = await this.pvmCampEnterWaterfall(job);
        if (!inside)
          return;
        if (!isWithinTile(job.spotTile, 6)) {
          this.status = "walking to Waterfall Fire Giants room";
          await this.jobWalk(job, job.spotTile, 6, "Fire Giants");
          return;
        }
        job.phase = "fight";
        job.lastXpAt = now;
        return;
      }

      if (job.campKey === "chaosdruid" && job.subSpot === "Chaos Druid Tower") {
        const sp = PVM_CAMPS.chaosdruid.spots["Chaos Druid Tower"];
        const c = getTileCoords(localTile());
        const insideTower = c && c.x >= sp.towerBounds.minX && c.x <= sp.towerBounds.maxX && c.z >= sp.towerBounds.minZ && c.z <= sp.towerBounds.maxZ;
        if (!insideTower) {
          if (!isWithinTile(sp.doorStand, 3)) {
            this.status = "walking to Chaos Druid Tower door";
            if (!await this.safeWalkNear(sp.doorStand, 1, "Chaos Druid Tower"))
              job.fails++;
            return;
          }
          const door = Locs.query().name("Door").withinOf(sp.doorStand, 3).nearest();
          if (door) {
            this.status = "picklocking Chaos Druid Tower door";
            await door.interact("Pick Lock") || await door.interact("Open");
            await Execution.delayTicks(3);
            this.jobTried(job, "the Chaos Druid Tower lock", inChaosTowerBounds(localTile()));
            return;
          }
        }
        job.phase = "fight";
        job.lastXpAt = now;
        return;
      }

      if (job.campKey === "chaosdruid" && job.subSpot === "Yanille Dungeon") {
        const sp = PVM_CAMPS.chaosdruid.spots["Yanille Dungeon"];
        const zone = yanilleZoneFor(localTile());
        if (zone === "pit") {
          this.status = "climbing out of Yanille dungeon pit";
          if (!await this.safeWalkNear(sp.ledgeNorth, 1, "Yanille Balancing ledge"))
            job.fails++;
          return;
        }
        if (zone === "north") {
          if (!isWithinTile(sp.ledgeNorth, 1)) {
            await this.jobWalk(job, sp.ledgeNorth, 1, "Yanille Balancing ledge");
            return;
          }
          const ledge = Locs.query().name("Balancing ledge").within(5).nearest();
          if (ledge) {
            this.status = "crossing Yanille Balancing ledge south";
            await ledge.interact("Walk-across");
            await Execution.delayUntil(() => {
              const z = yanilleZoneFor(localTile());
              return z === "warrior" || z === "pit";
            }, 10000);
            this.jobTried(job, "the Yanille Balancing ledge", yanilleZoneFor(localTile()) !== "north");
            return;
          }
        }
      }

      if (job.campKey.startsWith("brim") && !await this.enterBrimhavenDungeon(job))
        return;

      const radius = job.campKey === "chaosdruid"
        ? PVM_CAMPS.chaosdruid.spots[job.subSpot].radius
        : PVM_CAMPS[job.campKey].radius;
      if (!isWithinTile(job.spotTile, Math.min(radius, 8))) {
        this.status = `walking to ${PVM_CAMPS[job.campKey].label}`;
        if (++job.walkTries > 16 || !await this.safeWalkNear(job.spotTile, 3, PVM_CAMPS[job.campKey].label)) {
          job.fails += 4;
          return;
        }
        return;
      }
      job.phase = "fight";
      job.walkTries = 0;
      job.lastXpAt = now;
      return;
    }

    // ---- Rock Crab Aggro Reset Phase ----
    if (job.phase === "reset_aggro") {
      const rc = PVM_CAMPS.rockcrab;
      this.status = "running south to reset Rock Crab aggro";
      if (!isWithinTile(rc.resetTile, 2)) {
        await this.jobWalk(job, rc.resetTile, 2, "Rock Crab aggro reset");
        return;
      }
      if (Skills.hpFraction() < 0.75 && this.foodInPack() === 0) {
        this.status = "resting HP at Rock Crab reset tile";
        await Execution.delayTicks(6);
        return;
      }
      if (this.isMeshEnabled()) {
        const ranked = rc.spots
          .map((_, i) => {
            const k = `pvm:rockcrab:${i}`;
            return { i, peers: this.meshPeerCountAtSpot(k), same: i === job.spotIdx ? 1 : 0, tb: this.meshSpotTieBreak(k) };
          })
          .sort((a, b) => a.peers - b.peers || a.same - b.same || a.tb - b.tb || a.i - b.i);
        job.spotIdx = ranked[0].i;
      } else {
        job.spotIdx = (job.spotIdx + 1) % rc.spots.length;
      }
      job.spotTile = rc.spots[job.spotIdx];
      this.meshClaimSpot(`pvm:rockcrab:${job.spotIdx}`);
      job.failedWakes = 0;
      job.phase = "walk";
      return;
    }

    // ---- Fight & Loot Phase ----
    if (await this.turnsBackFromFight(job))
      return;
    const campGoalHit = job.hunt ? null : this.checkJobSkillGoal(job, job.meleeStyle || null, true);
    if (campGoalHit) {
      job.goalHit = campGoalHit;
      job.phase = "finish";
      return;
    }

    if (!Game.inCombat()) {
      const curGearSig = this.combatGearBracketSig("melee");
      if (job.gearBracketSig && curGearSig !== job.gearBracketSig) {
        job.gearBracketSig = curGearSig;
        const skipSlots = job.campKey === "firegiant" ? new Set(["amulet"]) : new Set();
        if (this.hasCombatGearUpgradeAvailable("melee", skipSlots)) {
          this.log(`native PvM (${job.campKey}): unlocked higher weapon/armor tier — returning to bank to re-gear`);
          job.phase = "bank";
          return;
        }
      }
    }


    // Chaos Druid Tower Swarm flee protection (Swarm id 411)
    if (job.campKey === "chaosdruid" && job.subSpot === "Chaos Druid Tower") {
      const swarm = Npcs.query().where((npc) => npc && (npc.id === 411 || lcName(npc.name) === "swarm")).within(8).nearest();
      if (swarm) {
        if (!await this.pvmCampExitChaosTower(job))
          return;
        const sp = PVM_CAMPS.chaosdruid.spots["Chaos Druid Tower"];
        this.status = "fleeing Swarm outside Chaos Druid Tower";
        await this.safeWalkNear(sp.swarmFlee, 2, "Swarm flee");
        await Execution.delayTicks(5);
        job.phase = "walk";
        return;
      }
    }

    // XP stall watch (3 minutes no melee XP -> reset aggro or bank/exit)
    const xp = this.meleeXp();
    if (xp !== job.lastXp) {
      job.lastXp = xp;
      job.lastXpAt = now;
      job.noXpRounds = 0;
    } else if (now - job.lastXpAt > 180000) {
      job.lastXpAt = now;
      job.noXpRounds++;
      this.log(`native PvM (${job.campKey}): no melee XP for 3 min (round ${job.noXpRounds})`);
      if (job.campKey === "rockcrab" && job.noXpRounds < 3) {
        job.phase = "reset_aggro";
        return;
      }
      if (job.noXpRounds >= 3) {
        job.phase = "finish";
        return;
      }
      job.phase = "walk";
      return;
    }

    // HP sustain & emergency retreat (dynamic threshold accounts for camp maxHit & poison)
    const hp = Skills.hpFraction();
    const campMaxHit = job.campKey === "brimdemon" ? 17 : job.campKey === "firegiant" || job.campKey === "brimfire" ? 11 : job.campKey === "hillgiant" ? 4 : job.campKey === "chaosdruid" ? 2 : 1;
    const eatAt = typeof this.dynamicEatThreshold === "function"
      ? this.dynamicEatThreshold({ maxHit: campMaxHit, poison: Date.now() < (this.poisonedUntil ?? 0) })
      : this.settings.num("eatBelowPercent", 60) / 100;
    if (hp < eatAt) {
      if (await this.smartCombatEat(PVM_CAMPS[job.campKey].label))
        return;
      if (hp < 0.4) {
        if (job.campKey === "rockcrab") {
          job.phase = "reset_aggro";
          return;
        }
        if (typeof this.emergencyRetreat === "function")
          await this.emergencyRetreat(job, PVM_CAMPS[job.campKey].label, { bankTile: this.pvmCampBankInfo?.(job)?.tile, maxHit: campMaxHit });
        this.log(`native PvM (${job.campKey}): low HP & out of food — banking`);
        job.phase = "bank";
        return;
      }
    }

    // Keep melee combat style enforced (dynamically updates when meleeStyle = "strength_lead")
    if (now - job.styleAt > 20000) {
      job.styleAt = now;
      job.meleeStyle = this.resolveEffectiveMeleeStyle();
      try { Game.setCombatStyle(job.meleeStyle); } catch (err) { this.recordError("pvmCamps:runPvMCampJob", err); }
    }

    // Arm weapon special attack when ready (e.g. Dragon longsword / dagger / Magic shortbow)
    if (Game.inCombat()) {
      await this.tryArmCombatSpecial(PVM_CAMPS[job.campKey].label);
      await this.maybeDrinkCombatPotions?.(job);
    }

    const radius = job.campKey === "chaosdruid"
      ? PVM_CAMPS.chaosdruid.spots[job.subSpot].radius
      : PVM_CAMPS[job.campKey].radius;
    const lootSet = this.pvmCampLootSet(job);

    const roomOk = (ent) => {
      if (job.campKey !== "firegiant")
        return true;
      const t = ent?.tile();
      return inFireGiantEastRoom(t);
    };

    // Loot ground drops between fights (value-priority scored, unreachable cooldown guarded)
    if (!Game.inCombat()) {
      const ground = GroundItems.query()
        .withinOf(job.spotTile, radius + 3)
        .results();
      const picked = pickBestLoot(ground, {
        huntId: job.hunt?.id ?? null,
        allowSet: lootSet,
        isClue: (id, name) => !!this.isClueLikeItem?.(id, name),
        roomOk,
        origin: localTile(),
        skip: (g) => !!this.isLootCoolingDown?.(g)
      });
      const loot = picked?.item ?? null;
      const lootScore = picked?.score ?? 0;

      if (loot) {
        const stackOk = typeof loot.id === "number"
          ? isStackableItemId(loot.id)
          : /\brune$|\barrow|\bbolt|^coins$/i.test(lcName(loot.name));
        const mergesStack = invCount(loot.name) > 0 && stackOk;
        if (!invFull() || mergesStack) {
          const before = typeof loot.id === "number" ? invCountById(loot.id) : invCount(loot.name);
          this.status = `looting ${loot.name} (${PVM_CAMPS[job.campKey].label})`;
          const ok = await loot.interact("Take");
          await Execution.delayTicks(2);
          const after = typeof loot.id === "number" ? invCountById(loot.id) : invCount(loot.name);
          if (ok && after > before)
            this.clearLootCooldown?.(loot);
          else
            this.noteLootUnreachable?.(loot);
          return;
        }
        // Pack full: bury non-hunted bones first, then eat worst food only for valuable drops (score >= 35).
        const bone = Inventory.items().find((i) => i && i.id !== job.hunt?.id && BONE_LOOT_RE.test(i.name ?? ""));
        if (bone && lootScore >= 35) {
          this.status = `burying ${bone.name} for loot slot (${loot.name})`;
          await bone.interact("Bury");
          await Execution.delayTicks(2);
          return;
        }
        if (lootScore >= 35) {
          const food = (typeof this.worstHeldFood === "function" ? this.worstHeldFood() : null) ?? this.heldFood();
          if (food) {
            this.status = `eating ${food.name} for loot slot (${loot.name})`;
            await food.interact("Eat");
            await Execution.delayTicks(2);
            return;
          }
        }
        if (lootScore >= 55 || this.foodInPack() === 0) {
          job.phase = "bank";
          return;
        }
      }

      if (invFull() && this.foodInPack() === 0) {
        job.phase = "bank";
        return;
      }
    }

    if (this.leaveFightForQm(job))
      return;
    if (Game.inCombat()) {
      this.status = `fighting ${job.campKey === "chaosdruid" ? PVM_CAMPS.chaosdruid.spots[job.subSpot].npc : PVM_CAMPS[job.campKey].npc}`;
      job.idle = 0;
      await Execution.delayTicks(2);
      return;
    }

    // Polite Bot Mesh yield out of combat for multi-spot PvM camps (Rock Crabs & Hill Giants)
    if (job.campKey === "rockcrab" || job.campKey === "hillgiant") {
      const curKey = `pvm:${job.campKey}:${job.spotIdx ?? 0}`;
      if (this.meshShouldYieldSpot(curKey)) {
        const list = PVM_CAMPS[job.campKey].spots;
        const peersHere = this.meshPeerCountAtSpot(curKey);
        const alts = list
          .map((_, i) => {
            const k = `pvm:${job.campKey}:${i}`;
            return { i, peers: this.meshPeerCountAtSpot(k), tb: this.meshSpotTieBreak(k) };
          })
          .filter((c) => c.i !== job.spotIdx && c.peers < peersHere)
          .sort((a, b) => a.peers - b.peers || a.tb - b.tb || a.i - b.i);
        if (alts.length > 0) {
          job.spotIdx = alts[0].i;
          job.spotTile = list[job.spotIdx];
          job.phase = "walk";
          job.walkTries = 0;
          this.mesh.spotAvoids++;
          this.mesh.lastYieldAt = Date.now();
          this.meshClaimSpot(`pvm:${job.campKey}:${job.spotIdx}`);
          this.log(`mesh spread: yielding ${PVM_CAMPS[job.campKey].label} spot to peer -> spot #${job.spotIdx + 1}`);
          return;
        }
      }
    }

    const npcName = job.campKey === "chaosdruid"
      ? PVM_CAMPS.chaosdruid.spots[job.subSpot].npc
      : PVM_CAMPS[job.campKey].npc;
    const alive = (npc) => npc.valid() && roomOk(npc) && !(npc.health === 0 && npc.snap?.totalHealth > 0);
    const target = pickFightTarget(() => Npcs.query().name(npcName).withinOf(job.spotTile, radius), alive);

    if (target) {
      if (!await this.readyToStrike(job))
        return;
      this.status = `attacking ${npcName}`;
      job.idle = 0;
      const allowWalk = job.style !== "magic" && job.style !== "ranged";
      if (await interactReachable(target, ["Attack"], { bot: this, allowWalk, forceInteract: !allowWalk && target.targetsMe(), walkTimeoutMs: 8000 })) {
        job.doorFails = 0;
        await Execution.delayUntil(() => Game.inCombat() || !target.valid(), 4000);
        job.failedWakes = 0;
      } else {
        job.doorFails = (job.doorFails ?? 0) + 1;
        if (job.doorFails >= 4) {
          job.doorFails = 0;
          job.phase = "walk";
        }
        await Execution.delayTicks(2);
      }
      return;
    }

    // Rock Crabs special: wake dormant "Rocks" NPCs by walking onto their adjacent tile!
    if (job.campKey === "rockcrab") {
      const rockNpc = Npcs.query().name(PVM_CAMPS.rockcrab.dormantNpc).withinOf(job.spotTile, radius).nearest();
      if (rockNpc) {
        const rt = rockNpc.tile();
        this.status = `waking dormant Rock Crab (${job.failedWakes + 1}/3)`;
        await this.safeWalkNear(rt, 1, "dormant Rock Crab");
        await Execution.delayTicks(3);
        if (!Game.inCombat() && !Npcs.query().name("Rock crab").within(5).nearest()) {
          if (++job.failedWakes >= 3) {
            this.log("native Rock Crabs: area de-aggroed — resetting aggression");
            job.phase = "reset_aggro";
          }
        } else {
          job.failedWakes = 0;
        }
        return;
      }
    }

    this.status = `waiting for ${npcName} spawn`;
    if (++job.idle > 25) {
      job.idle = 0;
      job.phase = job.campKey === "rockcrab" ? "reset_aggro" : "walk";
    }
    await Execution.delayTicks(3);
  }
};
