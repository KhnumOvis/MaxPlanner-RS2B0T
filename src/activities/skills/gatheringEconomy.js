// src/activities/skills/gatheringEconomy.js: Woodcutting, Fishing, Mining & Flax Spinning; Crowd Avoidance Removed
import { ChatDialog, Execution, GAS_ROCK_IDS, Game, Inventory, Locs, Npcs, Skills, WHIRLPOOL_IDS, resolveRockIds, spotMatchesMethod } from "@rs2b0t/api";
import { canReachTile, chebyshevDist, getTileCoords, interactReachable, invCount, invCountById, invFull, invUsed, isWithinTile, localTile, nearbyEntTiles, openBlockingDoor, planarDist, safeDepositAllExcept, toIdSet } from "../../core/abiHelpers.js";
import { WHITE_WOLF_DIVIDER_X, lcName, itemName, n } from "../../data/items.js";
import { isQuestComplete, normQuest } from "../../data/quests.js";
import { FALLBACK_ROCK_IDS, FISHING_GEAR_IDS, GATHER_SKILL, GATHER_SOURCES } from "../../data/world.js";
import { xpForLevel } from "../../planner/engine.js";
import { nodeKeyForTile, pickDelegatedNode } from "../../mesh/sharedSites.js";

const NODE_TRIES = 3;
const NODE_SKIP_MS = 60000;

export const gatheringEconomyMethods = {
  // The tree or rock to work on: shared out between our bots at the spot, without those it lately failed to get to.
  // `finish`: stays with the one it began, as a tree gives many logs.
  pickGatherNode(job, nodes, finish = false, now = Date.now()) {
    const keyOf = (node) => nodeKeyForTile(node.tile?.(), job.id);
    const list = nodes.filter((node) => node && !((job.nodeSkips?.[keyOf(node)] ?? 0) > now));
    const begun = finish && job.nodeBegun ? list.find((node) => keyOf(node) === job.nodeBegun) : null;
    if (begun || !list.length)
      return begun ?? null;
    const peers = this.isMeshEnabled() ? (this.meshPeersAtSpot?.(job.source.spotKey ?? this.gatherSpotKey(job.id, job.source.tile)) ?? []) : [];
    const pick = pickDelegatedNode(list, peers, this.mesh?.peerId, localTile(), { nodeId: job.id });
    if (pick.delegated && this.mesh)
      this.mesh.nodeAvoids = (this.mesh.nodeAvoids ?? 0) + 1;
    return pick.node;
  },

  // Three tries in a row at the same one without getting to it: it is left alone for a minute, for another or for later.
  noteGatherNode(job, node, worked, now = Date.now()) {
    const key = nodeKeyForTile(node.tile?.(), job.id);
    job.nodeBegun = worked ? key : null;
    job.nodeFails = worked ? null : { key, n: (job.nodeFails?.key === key ? job.nodeFails.n : 0) + 1 };
    if (!key || worked || job.nodeFails.n < NODE_TRIES)
      return;
    job.nodeSkips = { ...job.nodeSkips, [key]: now + NODE_SKIP_MS };
    job.nodeFails = null;
    this.meshClaimNode?.(null);
    this.log(`gathering: cannot get to the ${node.name ?? "node"} at ${key.split(":").pop()} - leaving it for a minute`);
  },

  gatherSpotKey(id, tile) {
    const c = getTileCoords(tile);
    return c ? `${id}:${c.x},${c.z},${c.level}` : `${id}:unknown`;
  },

  cooldownGatherSpot(id, tile, label = "", reason = "unreachable") {
    this.noteSourceFailed({ name: label || "gather spot", label, tile }, id, reason);
  },

  // Resolve a GATHER_SOURCES entry onto the nearest reachable alternate spot.
  resolveGatherSource(id, excludeSpotKey = null) {
    const base = GATHER_SOURCES[id];
    if (!base)
      return null;
    // No spot is any use without the gear: Fly fishing rods, for one, are only sold east of White Wolf Mountain.
    if (base.kind === "fishing" && !this.mustAskQm?.(null) && base.gear.some((g) => !(this.bankStock.get(FISHING_GEAR_IDS[lcName(g)]) > 0) && !this.findFishingVendorFor(g)))
      return null;
    if (this.mustAskQm?.(null) && !this.hasGearFor(base))
      return null;
    const myCb = this.combatLevel();
    const spotAllowed = (sp) => {
      const tile = sp.tile ?? sp.flaxTile;
      if (!tile || !this.canTravelTo(tile))
        return false;
      const key = this.gatherSpotKey(id, tile);
      if (this.isSourceBlocked({ name: sp.label || "gather spot", tile }, id))
        return false;
      if (excludeSpotKey && key === excludeSpotKey)
        return false;
      if (sp.reqSkill && Skills.level(sp.reqSkill.skill) < sp.reqSkill.level)
        return false;
      if (sp.reqQuest && !isQuestComplete(this.questMap.get(normQuest(sp.reqQuest))))
        return false;
      if (sp.minCombat && myCb < sp.minCombat)
        return false;
      return true;
    };

    if (!Array.isArray(base.altSpots) || base.altSpots.length === 0) {
      if (!spotAllowed(base))
        return null;
      const tile = base.tile ?? base.flaxTile;
      return { ...base, spotKey: this.gatherSpotKey(id, tile) };
    }
    const here = localTile();
    const eligible = base.altSpots.filter(spotAllowed);
    if (!eligible.length)
      return null;
    const pool = this.filterSpotsByRoute(eligible);
    const spread = this.isMeshEnabled();
    const nearestByDist = [...pool].sort((a, b) => planarDist(here, a.tile) - planarDist(here, b.tile))[0];
    this.sortSpots(pool, here, (s) => this.gatherSpotKey(id, s.tile), !!excludeSpotKey);
    const chosen = pool[0];
    const chosenKey = this.gatherSpotKey(id, chosen.tile);
    if (spread && nearestByDist && chosen.label !== nearestByDist.label) {
      const peersAtNearest = this.meshPeerCountAtSpot(this.gatherSpotKey(id, nearestByDist.tile));
      if (peersAtNearest > 0) {
        this.mesh.spotAvoids++;
        this.log(`mesh spread: picked ${chosen.label} (${peersAtNearest} peer${peersAtNearest === 1 ? "" : "s"} already at ${nearestByDist.label})`);
      }
    }
    const bankTile = chosen.bankTile !== undefined ? chosen.bankTile : (chosen.tile.x < WHITE_WOLF_DIVIDER_X ? base.bankTile : null);
    return {
      ...base,
      tile: chosen.tile,
      flaxTile: chosen.flaxTile ?? base.flaxTile,
      wheelTile: chosen.wheelTile ?? base.wheelTile,
      bankTile,
      label: chosen.label,
      spotKey: chosenKey
    };
  },

  // Best source we can use right now for a gather skill on our side of White Wolf Mountain.
  bestSourceFor(skill) {
    if (skill === "mining") {
      const pref = this.getMiningPreference();
      const haveCopper = this.bankStock.get(436) ?? 0;
      const haveTin = this.bankStock.get(438) ?? 0;
      // Below lvl 15, balance Copper (436) and Tin (438) 1:1 to feed Bronze bar smelting; at 15+ honor miningPreference.
      const starterOres = haveCopper <= haveTin ? [436, 438] : [438, 436];
      const mineOrder = pref === "high" ? [451, 449, 447, 453, 444, 440, ...starterOres]
        : pref === "gold" ? [444, 447, 449, 440, 453, ...starterOres]
        : pref === "coal" ? [453, 447, 449, 440, 444, ...starterOres]
        : [440, 453, 444, 447, 449, 451, ...starterOres];
      const mineLvl = Skills.level("mining");
      for (const id of mineOrder) {
        const src = this.resolveGatherSource(id);
        if (!src || src.level > mineLvl)
          continue;
        return { id, source: src };
      }
      return null;
    }
    let best = null;
    for (const idStr of Object.keys(GATHER_SOURCES)) {
      const id = Number(idStr);
      const src = this.resolveGatherSource(id);
      if (!src || src.kind === "flax_spin" || src.cookAfterCatch || GATHER_SKILL[src.kind] !== skill)
        continue;
      if (src.level > Skills.level(skill))
        continue;
      if (!best || src.level > best.source.level)
        best = { id, source: src };
    }
    return best;
  },

  pickBestGatherJob() {
    // 1. Ready-quest gather items FIRST (quests that already meet all skill & QP requirements)
    for (const [id, qty] of this.readyQuestNeeds ?? []) {
      if (qty <= 0)
        continue;
      const src = this.resolveGatherSource(id);
      if (!src)
        continue;
      const skill = GATHER_SKILL[src.kind];
      const have = Skills.level(skill);
      const cookReq = src.cookAfterCatch ? (src.cookLevel ?? 1) : 0;
      if (have >= src.level && (cookReq <= 0 || Skills.level("cooking") >= cookReq))
        return { id, qty, source: src, isQuest: true };
    }
    // 2. General bulk supplies (respects miningPreference: iron default; gold mined only when selected)
    const minePref = this.getMiningPreference();
    const mineTail = minePref === "gold" ? [444, 440, 453]
      : minePref === "coal" ? [453, 440]
      : [440, 453];
    const priorityOrder = [315, 329, 361, 365, 373, 1515, 1517, 1777, 1519, 1521, 1511, 383, 371, 377, 363, 359, 331, 335, 317, ...mineTail];
    let blocked = null;
    for (const id of priorityOrder) {
      const qty = this.wantedMap.get(id) ?? 0;
      const src = this.resolveGatherSource(id);
      if (qty <= 0 || !src)
        continue;
      const skill = GATHER_SKILL[src.kind];
      const have = Skills.level(skill);
      const cookReq = src.cookAfterCatch ? (src.cookLevel ?? 1) : 0;
      if (have >= src.level) {
        if (cookReq > 0 && Skills.level("cooking") < cookReq) {
          // Can catch this quest fish, but Cooking level is too low to cook it yet — skip so we don't fish 10 uncookable trips.
          continue;
        }
        return { id, qty, source: src, tickBulk: true };
      }

      // Level too low. If hub trading is ON and the market sells it at a fair price, let the hub buy it; otherwise train up to it.
      if (this.isHubTradeEnabled()) {
        const known = this.cheapestKnown(id);
        if (known && known.unit <= this.unitCapFor(id) && known.unit <= this.spendableCoins())
          continue;
      }
      const gap = xpForLevel(src.level) - Skills.xp(skill);
      if (!blocked || gap < blocked.gap)
        blocked = { id, qty, src, skill, have, gap };
    }
    if (!blocked)
      return null;
    const trainer = this.bestSourceFor(blocked.skill);
    if (!trainer) {
      this.log(`${itemName(blocked.id)} needs ${blocked.skill} ${blocked.src.level} (have ${blocked.have}) and nothing reachable trains it yet - buy it instead`);
      return null;
    }
    return {
      id: trainer.id,
      qty: blocked.qty,
      source: trainer.source,
      training: true,
      levelUpFor: blocked.id,
      levelUpSkill: blocked.skill,
      levelUpTarget: blocked.src.level,
      note: `${blocked.skill} ${blocked.have}/${blocked.src.level} for ${itemName(blocked.id)} (${n(blocked.gap)} xp to go)`
    };
  },

  // ---- Food and inventory upkeep ----------------------------------------------------------------,

  // --------------------------------------------------------------------------
  // Gathering Utility Runner
  // --------------------------------------------------------------------------
  async runGatherJob() {
    const job = this.activeJob;
    if (job?.isQuest && this.refuseOwnSupply?.(job))
      return;
    const totalCoalNow = (this.cachedBankOnly.get(453) ?? 0) + invCountById(453);
    const coalTargetMet = !!(job?.coalResupply && invCountById(453) === 0 && totalCoalNow >= (job.coalTarget ?? 28));
    const foodRunMet = !!(!job?.forcedTask && this.focus?.foodRun && this.foodCount() >= 40);
    const gatherSkill = job?.source ? GATHER_SKILL[job.source.kind] : null;
    const trainGatherGoalHit = (job?.training && !job.forcedTask && !job.coalResupply && !job.levelUpFor && !this.focus?.foodRun && gatherSkill)
      ? this.checkJobSkillGoal(job, gatherSkill)
      : null;
    if (trainGatherGoalHit) {
      this.completeSkillGoal(trainGatherGoalHit, `gather:${gatherSkill}`);
      this.needsReaudit = true;
      this.activeJob = null;
      return;
    }
    const levelUpMet = !!(job?.levelUpFor && job?.levelUpSkill && job?.levelUpTarget && Skills.level(job.levelUpSkill) >= job.levelUpTarget);
    const stillNeeded = !job ? false : (job.qmJob || job.forcedTask) ? true : (job.coalResupply ? !coalTargetMet : (this.focus?.foodRun ? !foodRunMet : ((job.training || job.levelUpFor) ? !levelUpMet : (this.wantedMap.get(job.id) ?? 0) > 0)));
    // The plan counts only when it is made, so the job itself has to see when it has what it was started for.
    if (job?.isQuest || (job?.qty > 0 && !job.training)) {
      const held = invCountById(job.id);
      job.target ??= (this.cachedBankOnly.get(job.id) ?? 0) + held + job.qty;
      if ((this.cachedBankOnly.get(job.id) ?? 0) + held >= job.target) {
        this.meshClaimNode?.(null); // done here: the tree or rock is free for the others
        this.status = `banking ${itemName(job.id)}${job.isQuest ? " for a quest" : ""}`;
        if (held > 0 && !await this.goToOpenBank())
          return;
        if (held > 0) {
          await safeDepositAllExcept([]);
          await this.closeBankAndSync();
        }
        // Still in the pack: the bank did not take it. Nothing more is gathered meanwhile, as the target is reached.
        if (!job.isQuest && invCountById(job.id) > 0) {
          job.bankFails = (job.bankFails ?? 0) + 1;
          if (job.bankFails < 5) {
            await Execution.delayTicks(4);
            return;
          }
          this.log(`gathering: the bank did not take the ${itemName(job.id)} in ${job.bankFails} tries - going on with them in the pack`);
        }
        this.needsReaudit = true;
        this.activeJob = null;
        return;
      }
    }
    if (!job || !stillNeeded) {
      if (job?.coalResupply) {
        const nextMode = this.pickSuperheatJob() ? "superheat" : "smelt";
        this.log(`coal resupply complete (${n(totalCoalNow)} Coal in bank) - returning to ${nextMode} ${job.forSmelt ?? "bars"}`);
        this.focus = { skill: "smithing", mode: nextMode };
      } else if (foodRunMet) {
        this.log(`food run complete (${this.foodCount()} cooked food stocked)`);
        this.focus = null;
      }
      this.needsReaudit = true;
      this.activeJob = null;
      return;
    }

    const { source } = job;
    if (!this.canTravelTo(source.tile ?? source.flaxTile)) {
      this.log(`stopping gather job ${source.label} - across White Wolf Mountain`);
      this.needsReaudit = true;
      this.activeJob = null;
      return;
    }

    if (source.kind === "woodcutting") {
      this.startCatchTurn(job);
      await this.doWoodcutting(job);
      this.endCatchTurn(job);
    } else if (source.kind === "flax_spin")
      await this.doFlaxSpin(job, false);
    else if (source.kind === "fishing")
      await this.doFishing(job);
    else if (source.kind === "mining")
      await this.doMining(job);
    else {
      this.needsReaudit = true;
      this.activeJob = null;
    }
  },

  // Polite Bot Mesh peer-spot yield (only active when meshAvoidPeerSpots is enabled)
  maybeYieldGatherSpotToPeer(job) {
    if (!job || !job.source || !this.isMeshEnabled())
      return false;
    const spotTile = job.source.tile ?? job.source.flaxTile;
    const spotKey = job.source.spotKey ?? this.gatherSpotKey(job.id, spotTile);
    if (!this.meshShouldYieldSpot(spotKey))
      return false;
    const peersHereCount = this.meshPeerCountAtSpot(spotKey);
    const alt = this.resolveGatherSource(job.id, spotKey);
    if (alt && this.meshPeerCountAtSpot(alt.spotKey) < peersHereCount) {
      const now = Date.now();
      this.mesh.spotAvoids++;
      this.mesh.lastYieldAt = now;
      this.log(`mesh spread: yielding ${job.source.label} to peer -> moving to ${alt.label}`);
      job.source = alt;
      this.meshClaimSpot(alt.spotKey);
      this.status = `spreading to ${alt.label} (mesh)`;
      return true;
    }
    return false;
  },

  async doWoodcutting(job) {
    const { source } = job;
    const axe = await this.ensureTool("axe");
    if (!axe) {
      if (this.mode === "earn_gold" || this.needsReaudit || this.toolTransitActive)
        return;
      if (job.forcedTask)
        return this.missForcedGear(job, "an axe you can use");
      job.toolFails = (job.toolFails ?? 0) + 1;
      if (this.mustAskQm?.(null)) {
        if (job.toolFails >= 3)
          this.restWithoutTool("axe");
        else
          await Execution.delayTicks(4);
      } else if (this.coins < 500) {
        this.startEarnGoldJob(600, "buy woodcutting axe");
      } else if (job.toolFails >= 3) {
        this.log(`woodcutting: no usable axe available after ${job.toolFails} checks - re-auditing`);
        this.activeJob = null;
        this.needsReaudit = true;
      } else {
        await Execution.delayTicks(4);
      }
      return;
    }
    job.toolFails = 0;

    if (await this.dropCatch(job))
      return;
    if (invFull()) {
      this.meshClaimNode?.(null);
      this.status = `banking logs (trip ${this.jobTripsDone + 1})`;
      const bankDest = source.bankTile ? { name: `${source.label} bank`, tile: source.bankTile } : null;
      if (await this.walkToNearestBank(bankDest) && await this.openBankReady()) {
        const timed = this.wantsTimedChopping(job); // asked before the deposit, which the stock count does not know of yet
        await safeDepositAllExcept(timed ? [axe, ...this.tickKitNames()] : [axe]);
        if (timed)
          await this.packTickKit();
        await this.closeBankAndSync();
        this.jobTripsDone++;
      }
      return;
    }

    if (!isWithinTile(source.tile, 10)) {
      this.status = `walking to ${source.label}`;
      const walked = await this.safeWalkNear(source.tile, 3, source.label);
      if (!walked && !isWithinTile(source.tile, 10)) {
        job.walkFails = (job.walkFails ?? 0) + 1;
        await Execution.delayTicks(4);
        if (job.walkFails >= 3) {
          this.log(`woodcutting: could not reach ${source.label} after ${job.walkFails} walks — resetting job`);
          this.cooldownGatherSpot(job.id, source.tile, source.label, "unreachable");
          this.activeJob = null;
          this.needsReaudit = true;
        }
      } else {
        job.walkFails = 0;
      }
      return;
    }
    job.walkFails = 0;

    const findSafeTree = () => {
      const entTiles = nearbyEntTiles(source.tile, 18);
      const q = Locs.query()
        .name(...source.treeNames)
        .action("Chop down")
        .withinOf(source.tile, 14)
        .where((loc) => {
          if (!entTiles.length)
            return true;
          const lt = loc.tile();
          return !entTiles.some((et) => chebyshevDist(et, lt) <= 1);
        });
      return this.pickGatherNode(job, typeof q.results === "function" ? q.results() ?? [] : [q.nearest()], true);
    };

    if (this.maybeYieldGatherSpotToPeer(job))
      return;

    this.status = `chopping ${source.label}`;
    const tree = findSafeTree();

    if (!tree) {
      this.meshClaimNode?.(null);
      await Execution.delayTicks(3);
      return;
    }
    this.meshClaimNode?.(nodeKeyForTile(tree.tile?.(), job.id));
    if (await this.timedChop(job, tree))
      return;

    const beforeXp = Skills.xp("woodcutting");
    const beforeUsed = invUsed();
    this.noteGatherNode(job, tree, await interactReachable(tree, ["Chop down"], { bot: this, walkTimeoutMs: 6000 }));
    await Execution.delayUntil(() => invUsed() > beforeUsed || Skills.xp("woodcutting") > beforeXp || invFull(), 6500);
  },

  async doFlaxSpin(job, sellToHubBot = false) {
    const { source } = job;
    const haveFlax = invCount("Flax");
    const haveBs = invCount("Bow string");
    const myLevel = getTileCoords(localTile())?.level ?? 0;

    const spinBankDest = (!sellToHubBot && source.bankTile)
      ? { name: `${source.label} bank`, tile: source.bankTile }
      : null;
    const walkToSpinBank = async () => spinBankDest
      ? await this.walkToNearestBank(spinBankDest)
      : await this.walkToTradingHub();

    // 1. Pack full with zero flax and zero bow strings -> clear clutter at paired bank first
    if (haveFlax === 0 && haveBs === 0 && invFull()) {
      this.status = `clearing pack for ${source.label}`;
      if (await walkToSpinBank() && await this.openBankReady()) {
        await safeDepositAllExcept([]);
        await this.closeBankAndSync();
      }
      return;
    }

    // 2. Finished spinning -> bank at paired bank (or Seers' Village hub when hub-selling)
    if (haveFlax === 0 && haveBs > 0) {
      if (!await walkToSpinBank())
        return;

      if (sellToHubBot && this.settings.bool("enableHubTrading", false)) {
        const buyer = this.pickHubBuyerForItem(1777);
        if (buyer) {
          job.noBuyerTrips = 0;
          this.activeDeal = {
            side: "sell",
            isVendor: true,
            partner: buyer.partner,
            id: 1777,
            maxQty: haveBs,
            minUnitPrice: buyer.minUnitPrice,
            quotedTotal: null,
            quotedQty: null,
            itemsFirstSeenAt: 0,
            lastObservedQty: 0,
            fallbackQuotes: [],
            agreedQty: 0,
            agreedCost: 0,
            aborted: false
          };
          this.tradeStartedAt = Date.now();
          this.tradeLastRequestAt = 0;
          this.mode = "sell_trade";
          return;
        }
        job.noBuyerTrips = (job.noBuyerTrips ?? 0) + 1;
      }

      this.status = `banking bow strings (${source.label}, trip ${this.jobTripsDone + 1})`;
      if (await this.openBankReady()) {
        await safeDepositAllExcept([]);
        await this.closeBankAndSync();
        this.jobTripsDone++;
        if (sellToHubBot && (job.noBuyerTrips ?? 0) >= 2) {
          this.log("no Bow string buyer at Seers' bank - switching gold earning to pickpocketing");
          this.startEarnGoldJob(job.targetGp, "no bow string buyer at hub");
        }
      }
      return;
    }

    // 3. Spin upstairs ONLY when we actually have flax
    if (haveFlax > 0 && (invFull() || myLevel === 1)) {
      this.status = `spinning flax (${source.label})`;
      if (!isWithinTile(source.wheelTile, 5)) {
        await this.safeWalkNear(source.wheelTile, 2, `${source.label} wheel`);
        return;
      }
      const waitForFlaxSpin = async () => {
        let mark = invCount("Flax");
        for (let guard = 0, idle = 0; guard < 200 && idle < 8 && mark > 0 && Game.ingame(); guard++) {
          if (this.hasUrgentQmInterrupt())
            break;
          if (ChatDialog.canContinue()) {
            await ChatDialog.continue();
            break;
          }
          await Execution.delayTicks(1);
          const nowFlax = invCount("Flax");
          if (nowFlax < mark) {
            mark = nowFlax;
            idle = 0;
          } else {
            idle++;
          }
        }
      };
      if (ChatDialog.isMakeMenu()) {
        await ChatDialog.makeX("Bow string", 28) || await ChatDialog.make("Bow string");
        await waitForFlaxSpin();
        return;
      }
      if (ChatDialog.isMainMakePanel()) {
        await ChatDialog.makeFromPanelMax("Bow string") || await ChatDialog.makeFromPanel("Bow string");
        await waitForFlaxSpin();
        return;
      }
      const wheel = Locs.query().name("Spinning wheel").within(6).nearest();
      if (wheel) {
        const wt = wheel.tile?.();
        if (wt && !canReachTile(wt))
          await openBlockingDoor(wt, { bot: this, radius: 6 });
        const flax = Inventory.first("Flax");
        if (flax && typeof flax.useOn === "function")
          await flax.useOn(wheel);
        else
          await interactReachable(wheel, ["Spin"], { bot: this, walkTimeoutMs: 6000 });
        await Execution.delayUntil(() => ChatDialog.isMakeMenu() || ChatDialog.isMainMakePanel() || ChatDialog.canContinue() || invCount("Flax") < haveFlax, 4000);
        if (ChatDialog.isMakeMenu()) {
          await ChatDialog.makeX("Bow string", 28) || await ChatDialog.make("Bow string");
          await waitForFlaxSpin();
        } else if (ChatDialog.isMainMakePanel()) {
          await ChatDialog.makeFromPanelMax("Bow string") || await ChatDialog.makeFromPanel("Bow string");
          await waitForFlaxSpin();
        } else if (invCount("Flax") < haveFlax) {
          // 2004 r289 Spinning wheel has no Spin-X menu: immediately loop 1-by-1 through the pack!
          let misses = 0;
          for (let step = 0; step < 28 && invCount("Flax") > 0 && Game.ingame(); step++) {
            if (this.hasUrgentQmInterrupt())
              break;
            if (ChatDialog.canContinue()) {
              await ChatDialog.continue();
              await Execution.delayTicks(1);
            }
            const nextFlax = Inventory.first("Flax");
            const curWheel = Locs.query().name("Spinning wheel").within(6).nearest();
            if (!nextFlax || !curWheel)
              break;
            const stepBefore = invCount("Flax");
            if (typeof nextFlax.useOn === "function")
              await nextFlax.useOn(curWheel);
            else
              await curWheel.interact("Spin");
            await Execution.delayUntil(() => invCount("Flax") < stepBefore || ChatDialog.isMakeMenu() || ChatDialog.isMainMakePanel() || ChatDialog.canContinue(), 4000);
            if (ChatDialog.isMakeMenu() || ChatDialog.isMainMakePanel())
              break;
            if (invCount("Flax") < stepBefore) {
              misses = 0;
            } else if (++misses >= 2) {
              break;
            }
          }
        }
      }
      return;
    }

    // 4. Pick flax at resolved flax field
    this.status = `picking flax (${source.label})`;
    if (!isWithinTile(source.flaxTile, 10)) {
      await this.safeWalkNear(source.flaxTile, 3, `${source.label} field`);
      return;
    }
    const flaxLoc = Locs.query().name("Flax").action("Pick").within(10).nearest();
    if (!flaxLoc) {
      await Execution.delayTicks(3);
      return;
    }
    const before = invUsed();
    await interactReachable(flaxLoc, ["Pick"], { bot: this, walkTimeoutMs: 6000 });
    await Execution.delayUntil(() => invUsed() > before || invFull(), 3000);
  },

  async doFishing(job) {
    const { source } = job;
    if (!await this.ensureFishingGear(source.gear)) {
      if (this.mode === "earn_gold" || this.needsReaudit || this.toolTransitActive)
        return;
      if (job.forcedTask)
        return this.missForcedGear(job, source.gear.filter((name) => invCount(name) === 0).join(" and "));
      job.toolFails = (job.toolFails ?? 0) + 1;
      if (job.toolFails >= 3) {
        this.log(`fishing: missing gear for ${source.label} after ${job.toolFails} checks - re-auditing`);
        this.activeJob = null;
        this.needsReaudit = true;
      } else {
        await Execution.delayTicks(4);
      }
      return;
    }
    job.toolFails = 0;

    const wantCooked = !!source.cookAfterCatch && (!source.cookLevel || Skills.level("cooking") >= source.cookLevel);
    const heldCookedTarget = wantCooked ? invCountById(job.id) : 0;
    const heldRawTarget = wantCooked && source.rawId ? invCountById(source.rawId) : 0;
    const rawCatchGoal = wantCooked ? Math.min(12, Math.max(3, (job.qty ?? 1) * 3)) : 28;
    const readyToCookQuestFish = wantCooked && heldCookedTarget < (job.qty ?? 1) && heldRawTarget >= rawCatchGoal;
    const readyToBankQuestFish = wantCooked && heldCookedTarget >= (job.qty ?? 1);

    if (invFull() || readyToCookQuestFish || readyToBankQuestFish) {
      // On combat food runs OR Family Crest cooked quest fish, cook cookable raw fish at the range closest to the bank BEFORE banking!
      const prefRaw = wantCooked ? source.rawId : null;
      if (!job.forcedTask && (this.focus?.foodRun || wantCooked) && !readyToBankQuestFish && this.heldCookableRaw(prefRaw).length > 0) {
        const cooked = await this.cookRaw(prefRaw, source.bankTile);
        if (cooked && this.heldCookableRaw(prefRaw).length > 0 && (!wantCooked || invCountById(job.id) < (job.qty ?? 1)))
          return;
      }
      this.status = `banking fish (trip ${this.jobTripsDone + 1})`;
      const fishBankDest = source.bankTile ? { name: `${source.label} bank`, tile: source.bankTile } : null;
      if (await this.walkToNearestBank(fishBankDest) && await this.openBankReady()) {
        await safeDepositAllExcept([...source.gear]);
        await this.closeBankAndSync();
        this.jobTripsDone++;
        if (readyToBankQuestFish) {
          this.log(`cooked quest fish banked: ${itemName(job.id)}`);
          this.activeJob = null;
          this.needsReaudit = true;
        }
      }
      return;
    }

    if (!isWithinTile(source.tile, 12)) {
      this.status = `walking to ${source.label}`;
      const walked = await this.safeWalkNear(source.tile, 3, source.label);
      if (!walked && !isWithinTile(source.tile, 12)) {
        job.walkFails = (job.walkFails ?? 0) + 1;
        await Execution.delayTicks(4);
        if (job.walkFails >= 3) {
          this.log(`fishing: could not reach ${source.label} after ${job.walkFails} walks — resetting job`);
          this.cooldownGatherSpot(job.id, source.tile, source.label, "unreachable");
          this.activeJob = null;
          this.needsReaudit = true;
        }
      } else {
        job.walkFails = 0;
      }
      return;
    }
    job.walkFails = 0;

    if (ChatDialog.canContinue()) {
      await ChatDialog.continue();
      await Execution.delayTicks(1);
    }

    const whirlSet = toIdSet(WHIRLPOOL_IDS);
    const matchesFishingSpot = (npc) => {
      if (!npc || whirlSet.has(npc.id))
        return false;
      if (!source.pairAction)
        return true;
      const acts = npc.actions();
      try {
        return Boolean(spotMatchesMethod(acts, { op: source.action, pair: source.pairAction }));
      } catch (err) { this.recordError("gatheringEconomy:doFishing", err); }
      const normActs = acts.map((a) => lcName(a));
      return normActs.includes(lcName(source.action)) && normActs.includes(lcName(source.pairAction));
    };
    const findSafeSpot = () => Npcs.query()
      .name(...source.spotNames)
      .action(source.action)
      .withinOf(source.tile, 22)
      .where(matchesFishingSpot)
      .nearest();

    if (this.maybeYieldGatherSpotToPeer(job))
      return;

    this.status = `fishing ${source.label}`;
    const spot = findSafeSpot();

    if (!spot) {
      await Execution.delayTicks(4);
      return;
    }

    const beforeXp = Skills.xp("fishing");
    const beforeUsed = invUsed();
    await spot.interact(source.action);
    await Execution.delayUntil(() => invUsed() > beforeUsed || Skills.xp("fishing") > beforeXp || invFull() || ChatDialog.canContinue(), 8000);
    if (ChatDialog.canContinue())
      await ChatDialog.continue();
  },

  async doMining(job) {
    const { source } = job;
    const pick = await this.ensureTool("pickaxe");
    if (!pick) {
      if (this.mode === "earn_gold" || this.needsReaudit || this.toolTransitActive)
        return;
      if (job.forcedTask)
        return this.missForcedGear(job, "a pickaxe you can use");
      job.toolFails = (job.toolFails ?? 0) + 1;
      if (this.mustAskQm?.(null)) {
        if (job.toolFails >= 3)
          this.restWithoutTool("pickaxe");
        else
          await Execution.delayTicks(4);
      } else if (this.coins < 500) {
        this.startEarnGoldJob(600, "buy mining pickaxe");
      } else if (job.toolFails >= 3) {
        this.log(`mining: no usable pickaxe available after ${job.toolFails} checks - re-auditing`);
        this.activeJob = null;
        this.needsReaudit = true;
      } else {
        await Execution.delayTicks(4);
      }
      return;
    }
    job.toolFails = 0;

    const coalBankedPlusHeld = (this.cachedBankOnly.get(453) ?? 0) + invCountById(453);
    const coalDoneToBank = !!(job.coalResupply && invCountById(453) > 0 && coalBankedPlusHeld >= (job.coalTarget ?? 28));
    if (invFull() || coalDoneToBank) {
      const powermineIron = (job.powermine || this.settings?.bool?.("powermineIron", false)) && job.id === 440 && job.training && !job.forcedTask && !job.isQuest && !job.coalResupply;
      if (powermineIron) {
        this.status = "powermining: dropping iron ore";
        for (const it of Inventory.items().filter((i) => i && i.id === 440)) {
          await it.interact("Drop");
          await Execution.delayTicks(1);
        }
        return;
      }
      this.meshClaimNode?.(null);
      this.status = `banking ore (trip ${this.jobTripsDone + 1})`;
      const mineBankDest = source.bankTile ? { name: `${source.label} bank`, tile: source.bankTile } : null;
      if (await this.walkToNearestBank(mineBankDest) && await this.openBankReady()) {
        await safeDepositAllExcept([pick]);
        await this.closeBankAndSync();
        this.jobTripsDone++;
        if (job.training && !job.coalResupply && (job.id === 436 || job.id === 438)) {
          const nextMine = this.bestSourceFor("mining");
          if (nextMine && nextMine.id !== job.id) {
            this.log(`mining starter pivot: ${itemName(job.id)} -> ${itemName(nextMine.id)} (${nextMine.source.label})`);
            job.id = nextMine.id;
            job.source = nextMine.source;
            this.meshClaimSpot(nextMine.source.spotKey ?? this.gatherSpotKey(nextMine.id, nextMine.source.tile));
          }
        }
      }
      return;
    }

    if (!isWithinTile(source.tile, 10)) {
      this.status = `walking to ${source.label}`;
      const walked = await this.safeWalkNear(source.tile, 3, source.label);
      if (!walked && !isWithinTile(source.tile, 10)) {
        job.walkFails = (job.walkFails ?? 0) + 1;
        await Execution.delayTicks(4);
        if (job.walkFails >= 3) {
          this.log(`mining: could not reach ${source.label} after ${job.walkFails} walks — resetting job`);
          this.cooldownGatherSpot(job.id, source.tile, source.label, "unreachable");
          this.activeJob = null;
          this.needsReaudit = true;
        }
      } else {
        job.walkFails = 0;
      }
      return;
    }
    job.walkFails = 0;

    this.status = `mining ${source.label}`;
    let rockSet = null;
    try {
      const parsed = toIdSet(resolveRockIds(source.rockType));
      if (parsed.size > 0)
        rockSet = parsed;
    } catch { /* unknown rock type: use the fallback ids below */ }
    if (!rockSet || rockSet.size === 0) {
      const fb = FALLBACK_ROCK_IDS[lcName(source.rockType)];
      if (fb)
        rockSet = new Set(fb);
    }
    const gasSet = toIdSet(GAS_ROCK_IDS);

    const findSafeRock = () => {
      const q = Locs.query()
        .action("Mine")
        .withinOf(source.tile, 12)
        .where((loc) => !gasSet.has(loc.id) && (!rockSet || rockSet.size === 0 || rockSet.has(loc.id)));
      return this.pickGatherNode(job, typeof q.results === "function" ? q.results() ?? [] : [q.nearest()]);
    };

    if (this.maybeYieldGatherSpotToPeer(job))
      return;

    const rock = findSafeRock();

    if (!rock) {
      this.meshClaimNode?.(null);
      job.noRockSince ||= Date.now();
      if (Date.now() - job.noRockSince > 180000) {
        this.cooldownGatherSpot(job.id, source.tile, source.label, "no rocks for 3 minutes");
        this.activeJob = null;
        this.needsReaudit = true;
        return;
      }
      await Execution.delayTicks(3);
      return;
    }
    this.meshClaimNode?.(nodeKeyForTile(rock.tile?.(), job.id));

    const beforeXp = Skills.xp("mining");
    const beforeUsed = invUsed();
    const mining = await interactReachable(rock, ["Mine"], { bot: this, walkTimeoutMs: 6000 });
    this.noteGatherNode(job, rock, mining);
    job.noRockSince = mining ? 0 : job.noRockSince || Date.now(); // one it cannot get to is as good as none
    await Execution.delayUntil(() => invUsed() > beforeUsed || Skills.xp("mining") > beforeXp || invFull(), 6500);
  }
};
