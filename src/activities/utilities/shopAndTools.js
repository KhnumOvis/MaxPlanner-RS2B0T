// src/activities/utilities/shopAndTools.js: Skill-Scoped Just-in-Time NPC Shopping, Tool Upgrades & Gold Earning
import { AXES, ChatDialog, Equipment, Execution, Inventory, Npcs, PICKAXES, Shop, Skills } from "@rs2b0t/api";
import { bankCoins, bankCount, bestOwnedToolName, canReachTile, driveChatDialog, findShopStockEntry, hasNonCoinItemsInPack, interactReachable, invCoins, invCount, invCountById, invFree, invFull, invUsed, isWithinTile, localTile, noteAlive, openBlockingDoor, planarDist, safeDepositAllExcept, safeShopBuy, safeWithdrawById, safeWithdrawByName, waitForShopStock, rethrowStop } from "../../core/abiHelpers.js";
import { COINS_ID, itemName, lcName, n } from "../../data/items.js";
import { FISHING_GEAR_EST_COST, FISHING_GEAR_IDS, FISHING_VENDORS, FREE_GROUND_SPAWNS, GATHER_SOURCES, NON_2004_SHOP_NPC_RE, SHOP_OPTIONS, TOOL_TIER_CATALOG, TOOL_VENDORS, TRADING_HUB_TILE } from "../../data/world.js";
import { meshRegionForTile } from "../../mesh/mesh.js";
import { ownAccount, shopEntry } from "../../services/shopEntry.js";

export const shopAndToolsMethods = {
  // ---- Sources that let us down ---------------------------------------------------------------
  // A shop or ground spawn that gave nothing is left alone for a while (20 minutes, doubling up to 6 hours),
  // so the next one is tried instead. Saved with the state, because a stuck bot gets restarted.
  sourceKey(source, id) {
    return `${id}@${source.npc ?? source.name}:${source.tile.x},${source.tile.z}`;
  },

  isSourceBlocked(source, id) {
    return Date.now() < (this.sourceFails.get(this.sourceKey(source, id))?.until ?? 0);
  },

  noteSourceFailed(source, id, why) {
    const key = this.sourceKey(source, id);
    const fails = (this.sourceFails.get(key)?.fails ?? 0) + 1;
    const mins = Math.min(360, 20 * 2 ** (fails - 1));
    this.sourceFails.set(key, { fails, until: Date.now() + mins * 60000 });
    this.log(`${itemName(id)} from ${source.label ?? source.npc}: ${why} - trying elsewhere for ${mins} min`);
    this.saveState(true);
  },

  noteSourceWorked(source, id) {
    const key = this.sourceKey(source, id);
    this.sourceFails.delete(key);
    if (this.vendorTries.key === key)
      this.vendorTries.count = 0;
  },

  // Tools and fishing gear are bought in passing by jobs that start over after a few failures, so the bot itself counts
  // the tries at a shop that cannot be reached or does not open. The third in a row makes it a failed source.
  noteVendorTry(vendor, id, why) {
    const key = this.sourceKey(vendor, id);
    const count = this.vendorTries.key === key ? this.vendorTries.count + 1 : 1;
    this.vendorTries = { key, count: count % 3 };
    if (count >= 3)
      this.noteSourceFailed(vendor, id, why);
  },

  // True when a shop or pickup job has stood still with an unchanged pack for three minutes.
  isSourceJobStuck(job) {
    const at = localTile();
    const sig = `${at?.x},${at?.z},${at?.level}|${Inventory.items().map((i) => `${i.id}:${i.count}`).join()}`;
    if (sig !== job.stillSig) {
      job.stillSig = sig;
      job.stillSince = Date.now();
    }
    return Date.now() - job.stillSince > 180000;
  },

  async giveUpOnSource(job, source, why) {
    if (Shop.isOpen())
      await Shop.close();
    this.noteSourceFailed(source, job.id, why);
    this.needsReaudit = true;
    this.activeJob = null;
  },

  // Pick the nearest reachable NPC shop on our side of White Wolf Mountain that lets us in.
  resolveShopSource(id) {
    const list = SHOP_OPTIONS[id];
    if (!Array.isArray(list) || list.length === 0)
      return null;
    const here = localTile();
    const me = ownAccount(this);
    const eligible = list.filter((s) => {
      if (!s || !s.npc || s.qmOnly || NON_2004_SHOP_NPC_RE.test(s.npc))
        return false;
      if (s.onlyNearby && meshRegionForTile(here) !== meshRegionForTile(s.tile))
        return false;
      return this.canTravelTo(s.tile) && !this.isSourceBlocked(s, id) && shopEntry(s, me).open;
    });
    if (!eligible.length)
      return null;
    this.sortSpots(eligible, here, (s) => `shop:${lcName(s.npc)}:${id}`);
    return eligible[0];
  },

  // Pick the nearest reachable free ground spawn for a tool ID on our side of White Wolf Mountain.
  resolveGroundSpawn(id) {
    const list = FREE_GROUND_SPAWNS[id];
    if (!Array.isArray(list) || list.length === 0)
      return null;
    const here = localTile();
    const eligible = list.filter((s) => this.canTravelTo(s.tile) && !this.isSourceBlocked(s, id));
    if (!eligible.length)
      return null;
    // One item lies on a spawn at a time, so go where none of our bots is waiting already.
    const taken = (s) => Number(this.meshPeerCountAtSpot(this.pickupSpotKey(id, s)) > 0);
    eligible.sort((a, b) => taken(a) - taken(b) || planarDist(here, a.tile) - planarDist(here, b.tile));
    return eligible[0];
  },

  pickupSpotKey(id, spawn) {
    return `pickup:${id}:${spawn.tile.x},${spawn.tile.z},${spawn.tile.level ?? 0}`;
  },

  // True when an NPC shop should supply this item (shop enabled, reachable vendor, not recently empty/blocked).
  shopFirst(id) {
    return !!this.resolveShopSource(id) && !(this.mustAskQm?.() && this.isAskPending(id));
  },

  canBuySkillSupplyNow(id, qty = 1) {
    if (!this.shopFirst(id))
      return false;
    const shop = this.resolveShopSource(id);
    if (!shop)
      return false;
    if (this.mustAskQm?.())
      return true; // he pays
    const unitCost = Math.max(1, shop.approxCost ?? 5);
    const minBatch = shop.stackable ? Math.min(Math.max(1, qty), 50) : Math.min(Math.max(1, qty), 14);
    const minCoins = Math.max(unitCost + 15, Math.min(250, minBatch * unitCost + 25));
    return this.coins >= minCoins;
  },

  startSkillShopJob(id, qty, skill, reason = "") {
    if (this.mustAskQm?.()) {
      this.askQm(id, qty, reason || skill);
      return false;
    }
    const shop = this.shopFirst(id) ? this.resolveShopSource(id) : null;
    if (!shop)
      return false;
    const wantQty = Math.max(1, Math.floor(qty || 1));
    const unitCost = Math.max(1, shop.approxCost ?? 5);
    const tripQty = shop.stackable ? Math.min(wantQty, 1000) : Math.min(wantQty, 27);
    const estCost = tripQty * unitCost + 50;
    if (this.coins < estCost) {
      const targetGp = estCost + 100;
      this.log(`skill shop (${skill}): need ~${n(estCost)}gp for ${n(wantQty)} x ${itemName(id)} — earning GP first`);
      this.startEarnGoldJob(targetGp, reason || `buy ${itemName(id)} for ${skill}`);
      return !!this.activeJob;
    }
    this.mode = "shop";
    this.jobTripsDone = 0;
    this.activeJob = { type: "shop", id, qty: wantQty, bought: 0, shop, reason };
    this.meshClaimSpot(`shop:${lcName(shop.npc)}:${id}`);
    this.log(`skill shop (${skill}): buying ${n(wantQty)} x ${itemName(id)} from ${shop.npc}${reason ? ` (${reason})` : ""}`);
    return true;
  },

  // Only ready quests (meeting all skill & QP requirements) trigger global NPC shop work;
  // skill-specific tools & consumables (Herblore, Crafting, Firemaking, Smithing, etc.) are bought just-in-time by that skill!
  hasShopWork() {
    if (this.mustAskQm?.(null))
      return false;
    for (const [id, qty] of this.readyQuestNeeds ?? []) {
      if (qty > 0 && this.shopFirst(id))
        return true;
    }
    return false;
  },

  startEarnGoldJob(targetGp, reason, opts = {}) {
    this.mode = "earn_gold";
    this.jobTripsDone = 0;

    if (!opts.forcePickpocket) {
      const craftLvl = Skills.level("crafting");
      const bsBuyer = this.settings.bool("enableHubTrading", false) && craftLvl >= 10 ? this.pickHubBuyerForItem(1777) : null;
      if (bsBuyer) {
        this.activeJob = {
          type: "flax_sell",
          targetGp,
          itemId: 1777,
          source: GATHER_SOURCES[1777]
        };
        this.log(`self-sufficiency: spinning Bow strings & selling to hub bots (e.g. ${bsBuyer.partner}) up to ${n(targetGp)}gp (${reason})`);
        return;
      }
    }

    const target = this.pickCoinTarget({ neededGp: Math.max(1, targetGp - this.coins), preferArdougne: !!opts.preferArdougne });
    if (!target) {
      // No re-audit here: it would throw away whatever job the planner starts instead, over and over.
      this.log(`cannot earn ${n(targetGp)}gp (${reason}): no pickpocket target within reach`);
      this.activeJob = null;
      return;
    }
    this.activeJob = {
      type: "pickpocket",
      targetGp,
      reason,
      target,
      level: Skills.level("thieving"),
      gp: -1,
      gainAt: Date.now(),
      qmJob: !!opts.fundJob,
      preferArdougne: !!opts.preferArdougne
    };
    this.log(`self-sufficiency: earning GP up to ${n(targetGp)}gp (${reason}) via ${target.label}`);
  },

  // --------------------------------------------------------------------------
  // Free Ground Spawn Pickup Runner (Antipoison, Knife, Chisel, Hammer)
  // --------------------------------------------------------------------------
  async runPickupJob() {
    const job = this.activeJob;
    if (this.refuseOwnSupply?.(job))
      return;
    if (!job || !job.spawn) {
      this.activeJob = null;
      this.needsReaudit = true;
      return;
    }
    const { id, qty, spawn } = job;
    const heldNow = invCountById(id);
    if (heldNow === 0 && this.meshShouldYieldSpot(this.pickupSpotKey(id, spawn))) {
      const other = this.resolveGroundSpawn(id);
      if (other && this.meshPeerCountAtSpot(this.pickupSpotKey(id, other)) === 0) {
        this.mesh.lastYieldAt = Date.now();
        job.spawn = other;
        this.meshClaimSpot(this.pickupSpotKey(id, other));
        return;
      }
    }
    if (this.isSourceJobStuck(job)) {
      await this.giveUpOnSource(job, spawn, "stuck");
      return;
    }

    // The audit leaves food in the pack, and a pack full of it would end this job before it began, every time.
    if (heldNow === 0 && invFull()) {
      this.status = `making room for ${spawn.name}`;
      if (await this.goToOpenBank()) {
        await safeDepositAllExcept([]);
        await this.closeBankAndSync();
      }
      return;
    }

    if (heldNow >= qty || invFull() || (job.fails ?? 0) >= 4) {
      if (heldNow > 0) {
        this.status = `banking ${spawn.name}`;
        if (await this.walkToNearestBank() && await this.openBankReady()) {
          await safeDepositAllExcept(this.keepNamesInPack());
          await this.closeBankAndSync();
        } else {
          return;
        }
      }
      if ((job.fails ?? 0) >= 4 && heldNow === 0)
        this.noteSourceFailed(spawn, id, "nothing to pick up");
      this.activeJob = null;
      this.needsReaudit = true;
      return;
    }

    // Close by but behind a wall or a shut door: only walking opens doors.
    if (isWithinTile(spawn.tile, 6) && !canReachTile(spawn.tile))
      await this.safeWalkNear(spawn.tile, 2, spawn.label);
    const ok = await this.tryPickupGroundTool(id, spawn);
    if (!ok)
      job.fails = (job.fails ?? 0) + 1;
    else {
      job.fails = 0;
      this.noteSourceWorked(spawn, id);
    }
  },

  // Purchase items from dialogue-only NPCs (e.g. Ned selling Rope for 15gp in Draynor Village).
  // Reused by both solo runShopJob() and Quartermaster bulk shopping in meshQuartermaster.js.
  async buyFromDialogVendor(shop, itemId, wantQty = 1) {
    if (!shop || !shop.npc || !(wantQty > 0))
      return { bought: 0, reason: "invalid" };
    if (Shop.isOpen())
      await Shop.close();

    const unitCost = Math.max(1, shop.approxCost || 15);
    const doorAnchor = shop.doorTile ?? shop.tile;
    const matchers = Array.isArray(shop.dialogOptions) && shop.dialogOptions.length > 0
      ? shop.dialogOptions
      : [/^yes\b/i, /buy|sell|okay/i];

    const openVendorDoorIfClosed = async () => {
      if (!doorAnchor)
        return false;
      return await openBlockingDoor(doorAnchor, {
        bot: this,
        aroundTile: doorAnchor,
        radius: 6,
        verifyTargetReach: false
      });
    };

    const countHeldTarget = () => Math.max(invCountById(itemId), invCount(shop.shopItem));
    const maxBuy = shop.stackable ? Math.min(wantQty, 28) : Math.min(wantQty, invFree());
    let bought = 0;
    let fails = 0;

    while (bought < maxBuy) {
      if (!this.qmSession && this.hasUrgentQmInterrupt())
        break;
      if (!shop.stackable && invFree() < 1)
        break;
      if (invCoins() < unitCost)
        break;

      // Clear any leftover dialog before initiating a fresh purchase
      if (ChatDialog.isOpen()) {
        await driveChatDialog(null, { maxSteps: 4, requireOpen: true, breakOnNoMatch: true, stepTicks: 1 });
      }

      let npc = Npcs.query().name(shop.npc).withinOf(shop.tile, 12).nearest()
        ?? Npcs.query().name(shop.npc).within(12).nearest();
      if (!npc) {
        await openVendorDoorIfClosed();
        await this.safeWalkNear(shop.tile, 2, shop.npc);
        fails++;
        if (fails >= 3)
          break;
        await Execution.delayTicks(2);
        continue;
      }

      const npcTile = npc.tile();
      if (npcTile && !canReachTile(npcTile)) {
        await openVendorDoorIfClosed();
      }

      const before = countHeldTarget();
      this.status = `buying ${shop.shopItem} from ${shop.npc} (${bought}/${maxBuy})`;
      const talked = await interactReachable(npc, ["Talk-to"], { bot: this, walkTimeoutMs: 6000 });
      if (!talked) {
        await openVendorDoorIfClosed();
        fails++;
        if (fails >= 3)
          break;
        await Execution.delayTicks(2);
        continue;
      }

      await Execution.delayUntil(() => ChatDialog.isOpen() || countHeldTarget() > before, 4500);
      if (ChatDialog.isOpen()) {
        await driveChatDialog(matchers, {
          maxSteps: 14,
          stopWhen: () => countHeldTarget() > before,
          requireOpen: false,
          stepTicks: 2
        });
      }
      if (countHeldTarget() <= before)
        await Execution.delayUntil(() => countHeldTarget() > before, 2000);

      // Flush trailing "There you go..." continue page so next purchase starts cleanly
      if (ChatDialog.isOpen()) {
        await driveChatDialog(null, { maxSteps: 4, requireOpen: true, breakOnNoMatch: true, stepTicks: 1 });
      }

      const delta = Math.max(0, countHeldTarget() - before);
      if (delta > 0) {
        bought += delta;
        fails = 0;
        noteAlive();
      } else {
        await openVendorDoorIfClosed();
        fails++;
        if (fails >= 2)
          break;
      }
    }

    return { bought, fails };
  },

  async openShopVendor(shop) {
    if (!shop || !shop.npc)
      return false;
    if (Shop.isOpen())
      return true;
    try {
      if (await Shop.open(shop.npc))
        return true;
    } catch (err) { rethrowStop(err); this.recordError("shopAndTools:openShopVendor", err); }
    if (Shop.isOpen())
      return true;

    const npc = Npcs.query().name(shop.npc).withinOf(shop.tile, 12).nearest()
      ?? Npcs.query().name(shop.npc).within(12).nearest();
    if (!npc)
      return false;

    if (await interactReachable(npc, ["Trade", "Trade-with"], { bot: this, walkTimeoutMs: 6000 })) {
      await Execution.delayUntil(() => Shop.isOpen(), 3000);
      if (Shop.isOpen())
        return true;
    }

    if (Array.isArray(shop.openViaTalkOptions) && shop.openViaTalkOptions.length > 0) {
      if (await interactReachable(npc, ["Talk-to"], { bot: this, walkTimeoutMs: 6000 })) {
        await Execution.delayUntil(() => Shop.isOpen() || ChatDialog.isOpen(), 3500);
        if (ChatDialog.isOpen() && !Shop.isOpen()) {
          await driveChatDialog(shop.openViaTalkOptions, {
            maxSteps: 10,
            requireOpen: true,
            stopWhen: () => Shop.isOpen(),
            waitAfterOptionMs: 3000,
            stepTicks: 2
          });
        }
      }
    }
    return Shop.isOpen();
  },

  // --------------------------------------------------------------------------
  // Shop Utility Runner
  // --------------------------------------------------------------------------
  async runShopJob() {
    const job = this.activeJob;
    if (this.refuseOwnSupply?.(job)) {
      if (Shop.isOpen())
        await Shop.close();
      return;
    }
    if (!job) {
      if (Shop.isOpen())
        await Shop.close();
      this.needsReaudit = true;
      this.activeJob = null;
      return;
    }

    const { shop } = job;
    // For the Quartermaster it does not earn the coins first: he brings them, or somebody else goes.
    const earnFirst = (gp, why) => {
      if (!job.buyOrder)
        return this.startEarnGoldJob(gp, why);
      this.needsReaudit = true;
      this.activeJob = null;
    };
    if (!this.canTravelTo(shop.tile)) {
      if (Shop.isOpen())
        await Shop.close();
      this.log(`skipping shop ${shop.npc} (${shop.shopItem}) - across White Wolf Mountain`);
      this.needsReaudit = true;
      this.activeJob = null;
      return;
    }
    if (this.isSourceJobStuck(job)) {
      await this.giveUpOnSource(job, shop, "stuck");
      return;
    }
    const remainingNeed = Math.max(0, job.qty - (job.bought ?? 0));
    const shopMatchIds = [job.id, ...(shop.shopItemIds ?? [])].filter((x) => typeof x === "number" && x > 0);
    const holdingShopItem = Math.max(
      invCount(shop.shopItem),
      ...(shop.shopItemAliases ?? []).map((a) => invCount(a)),
      shopMatchIds.reduce((sum, sid) => sum + invCountById(sid), 0)
    );
    const estUnitCost = Math.max(1, job.lastUnitPrice ?? shop.approxCost);
    const nearShop = isWithinTile(shop.tile, 15);
    const tollBuffer = !nearShop && shop.tile.x >= 3267 && shop.tile.x <= 3350 ? 15 : 0;
    const tripQtyEst = shop.stackable ? Math.min(remainingNeed, 1000) : Math.min(remainingNeed, 27);
    const tripCoinTarget = Math.min(
      this.coins,
      Math.max(tripQtyEst * estUnitCost + tollBuffer + 100, estUnitCost + tollBuffer),
      job.buyOrder ? job.gp : shop.stackable ? 50000 : 15000
    );

    // Step 1: Before walking to any shop, bank everything and withdraw ONLY the coins required for this trip.
    if (!job.preppedAtBank) {
      const hasOtherItems = hasNonCoinItemsInPack();
      const bankedCoinsEst = Math.max(0, this.cachedBankOnly.get(COINS_ID) ?? 0);
      const needsCoinsAdjust = invCoins() < estUnitCost + tollBuffer
        || (invCoins() < tripCoinTarget && bankedCoinsEst > 0)
        || invCoins() > tripCoinTarget + 500;
      if (hasOtherItems || needsCoinsAdjust) {
        if (Shop.isOpen())
          await Shop.close();
        this.status = `depositing inventory before shopping (${shop.npc})`;
        const res = await this.prepCoinsOnlyAtNearestBank(tripCoinTarget);
        if (res !== "ready") {
          if (res === "retry") {
            job.bankFails = (job.bankFails ?? 0) + 1;
            await Execution.delayTicks(4);
            if (job.bankFails >= 4) {
              this.log(`shop: failed to bank for ${shop.shopItem} ${job.bankFails} times — resetting job`);
              this.needsReaudit = true;
              this.activeJob = null;
            }
          }
          return;
        }
        job.bankFails = 0;
        if (invCoins() < estUnitCost + tollBuffer) {
          const totalGpNow = (this.cachedBankOnly.get(COINS_ID) ?? 0) + invCoins();
          const wantGp = estUnitCost * Math.min(remainingNeed, shop.stackable ? 250 : 27) + tollBuffer + 100;
          if (totalGpNow >= wantGp) {
            job.bankFails = (job.bankFails ?? 0) + 1;
            this.log(`shop: bank holds ${n(totalGpNow)}gp but coin withdrawal for ${shop.shopItem} gave ${n(invCoins())}gp (${job.bankFails}/3)`);
            await Execution.delayTicks(4);
            if (job.bankFails >= 3) {
              this.needsReaudit = true;
              this.activeJob = null;
            }
            return;
          }
          this.log(`not enough coins for ${shop.shopItem} (${n(invCoins())}gp held, need ~${n(estUnitCost + tollBuffer)}gp)`);
          earnFirst(wantGp, `buy ${shop.shopItem} from ${shop.npc}`);
          return;
        }
      }
      job.preppedAtBank = true;
    }

    // Step 2: Bank purchased items or restock coins when target is met, sold out, pack cannot accept more, or coins run low.
    const packBlocked = invFull() && (!shop.stackable || holdingShopItem === 0);
    const outOfCoins = invCoins() < estUnitCost + tollBuffer;
    if (job.outOfStockDone || remainingNeed === 0 || packBlocked || outOfCoins) {
      if (Shop.isOpen())
        await Shop.close();
      // Stackable shop items only take 1 inventory slot — skip extra bank trip once done!
      if (shop.stackable && (job.outOfStockDone || remainingNeed === 0) && invUsed() < 24) {
        this.syncLiveStockFromCache();
        this.needsReaudit = true;
        this.activeJob = null;
        return;
      }
      if (holdingShopItem > 0 || hasNonCoinItemsInPack() || ((job.outOfStockDone || remainingNeed === 0) && invCoins() > 0)) {
        const finishingShop = job.outOfStockDone || remainingNeed === 0;
        this.status = `banking ${shop.shopItem}`;
        const res = await this.prepCoinsOnlyAtNearestBank(finishingShop ? 0 : tripCoinTarget);
        if (res !== "ready") {
          if (res === "retry") {
            job.bankFails = (job.bankFails ?? 0) + 1;
            await Execution.delayTicks(4);
            if (job.bankFails >= 4) {
              this.needsReaudit = true;
              this.activeJob = null;
            }
          }
          return;
        }
        job.bankFails = 0;
        this.jobTripsDone++;
        if (job.outOfStockDone || remainingNeed === 0) {
          this.needsReaudit = true;
          this.activeJob = null;
          return;
        }
        if (invCoins() < estUnitCost + tollBuffer) {
          this.needsReaudit = true;
          this.activeJob = null;
        }
        return;
      }
      if (job.outOfStockDone || remainingNeed === 0) {
        this.needsReaudit = true;
        this.activeJob = null;
        return;
      }
      if (!await this.withdrawCoinsAtNearestBank(Math.max(tripCoinTarget, estUnitCost + tollBuffer))) {
        await Execution.delayTicks(4);
        this.needsReaudit = true;
        this.activeJob = null;
        return;
      }
    }

    // Step 3: Walk to shop and open it.
    this.status = `buying ${shop.shopItem} from ${shop.npc}`;
    if (shop.stairs) {
      const climb = await this.climbToShop(shop);
      if (climb === "failed" && (job.climbFails = (job.climbFails ?? 0) + 1) >= 5)
        await this.giveUpOnSource(job, shop, "could not get upstairs");
      if (climb !== "there")
        return;
    }
    if (!isWithinTile(shop.tile, 6)) {
      if (await this.safeWalkNear(shop.tile, 3, shop.npc))
        job.walkFails = 0;
      else if ((job.walkFails = (job.walkFails ?? 0) + 1) >= 4)
        await this.giveUpOnSource(job, shop, "could not get there");
      return;
    }
    if (shop.buyViaDialog) {
      const affordable = Math.floor(invCoins() / Math.max(1, estUnitCost));
      const freeSlots = Math.max(0, 28 - invUsed());
      const buyAmt = shop.stackable
        ? Math.min(remainingNeed, affordable, 28)
        : Math.min(freeSlots, remainingNeed, affordable);
      if (buyAmt <= 0) {
        if (affordable <= 0) {
          this.log(`cannot afford ${shop.shopItem} from ${shop.npc} at ${n(estUnitCost)}gp each (carrying ${n(invCoins())}gp)`);
          const wantGp = estUnitCost * Math.min(remainingNeed, 27) + 100;
          earnFirst(wantGp, `buy ${shop.shopItem} from ${shop.npc} (${n(estUnitCost)}ea)`);
        }
        return;
      }
      const res = await this.buyFromDialogVendor(shop, job.id, buyAmt);
      const gained = res.bought ?? 0;
      job.bought = (job.bought ?? 0) + gained;
      if (gained > 0) {
        job.buyFails = 0;
        this.noteSourceWorked(shop, job.id);
        this.log(`bought ${n(gained)} x ${shop.shopItem} via dialogue from ${shop.npc} (${n(job.bought)}/${n(job.qty)})`);
      } else {
        job.buyFails = (job.buyFails ?? 0) + 1;
        this.log(`buying ${shop.shopItem} via dialogue from ${shop.npc} gave nothing (${job.buyFails}/3; coins ${n(invCoins())})`);
        if (job.buyFails >= 3) {
          await this.giveUpOnSource(job, shop, "would not sell");
        }
      }
      return;
    }

    if (!Shop.isOpen() && !await this.openShopVendor(shop)) {
      job.openFails = (job.openFails ?? 0) + 1;
      if (job.openFails >= 6) {
        await this.giveUpOnSource(job, shop, "shop would not open");
        return;
      }
      this.log(`${shop.npc} not tradeable yet (${job.openFails}/6) - moving closer`);
      await this.safeWalkNear(shop.tile, 1, shop.npc);
      await Execution.delayTicks(3);
      return;
    }
    job.openFails = 0;

    // Step 4: Wait for Shop.stock() to populate before deciding anything.
    const stockList = await waitForShopStock(2500);
    if (!Shop.isOpen())
      return;
    if (stockList.length === 0) {
      job.emptyStockRetries = (job.emptyStockRetries ?? 0) + 1;
      if (job.emptyStockRetries < 3) {
        this.log(`${shop.npc} shop stock not loaded yet (${job.emptyStockRetries}/3) - waiting`);
        await Execution.delayTicks(2);
        return;
      }
      await this.giveUpOnSource(job, shop, "shop is empty");
      return;
    }

    const stockEntry = findShopStockEntry(stockList, shop.shopItem, shop);
    if (!stockEntry || stockEntry.count <= 0) {
      job.emptyStockRetries = (job.emptyStockRetries ?? 0) + 1;
      if (job.emptyStockRetries < 2) {
        await Execution.delayTicks(2);
        return;
      }
      const seenNames = stockList.map((s) => `${s.name}(${s.count})`).slice(0, 10).join(", ");
      await this.giveUpOnSource(job, shop, stockEntry ? "out of stock" : `not listed (saw: ${seenNames || "none"})`);
      return;
    }
    job.emptyStockRetries = 0;

    // Step 5: Compute exact buy amount using live shop price when exposed.
    const livePrice = Number(stockEntry.price ?? stockEntry.cost ?? stockEntry.value ?? shop.approxCost);
    const unitPrice = Number.isFinite(livePrice) && livePrice > 0 ? livePrice : shop.approxCost;
    job.lastUnitPrice = unitPrice;

    const affordable = Math.floor(invCoins() / Math.max(1, unitPrice));
    const freeSlots = Math.max(0, 28 - invUsed());
    const buyAmt = shop.stackable
      ? Math.min(stockEntry.count, remainingNeed, affordable, 100)
      : Math.min(stockEntry.count, freeSlots, remainingNeed, affordable);

    if (buyAmt <= 0) {
      await Shop.close();
      if (affordable <= 0) {
        this.log(`cannot afford ${shop.shopItem} at ${n(unitPrice)}gp each (carrying ${n(invCoins())}gp)`);
        const wantGp = unitPrice * Math.min(remainingNeed, shop.stackable ? 100 : 27) + 100;
        earnFirst(wantGp, `buy ${shop.shopItem} from ${shop.npc} (${n(unitPrice)}ea)`);
        return;
      }
      // Pack is full (e.g. non-stackable), let next tick bank and return
      return;
    }

    const buyItemName = stockEntry.name || shop.shopItem;
    const gained = await safeShopBuy(buyItemName, buyAmt, shopMatchIds);
    job.bought = (job.bought ?? 0) + gained;
    if (gained > 0) {
      job.buyFails = 0;
      this.noteSourceWorked(shop, job.id);
      this.log(`bought ${n(gained)} x ${buyItemName} from ${shop.npc} (${n(job.bought)}/${n(job.qty)})`);
    } else {
      job.buyFails = (job.buyFails ?? 0) + 1;
      this.log(`buying ${buyItemName} from ${shop.npc} gave nothing (${job.buyFails}/3; coins ${n(invCoins())}, stock ${stockEntry.count}, price ${unitPrice})`);
      if (job.buyFails >= 3) {
        await this.giveUpOnSource(job, shop, "would not sell");
        return;
      }
    }

    // For stackable items: STAY in the shop and keep buying until target met, out of stock, or out of coins.
    const updatedRemaining = Math.max(0, job.qty - (job.bought ?? 0));
    const updatedStock = findShopStockEntry(Shop.stock(), shop.shopItem, shop);
    const outOfStock = !updatedStock || updatedStock.count <= 0;
    const doneBuying = updatedRemaining <= 0 || outOfStock || invCoins() < unitPrice;
    const fullNonStack = !shop.stackable && invFull();

    if (outOfStock && updatedRemaining > 0) {
      this.log(`bought out ${shop.npc}'s ${shop.shopItem} (${n(updatedRemaining)} remaining)`);
      job.outOfStockDone = true;
    }
    if (doneBuying || fullNonStack) {
      await Shop.close();
    }
  },

  // ---- Automatic Tool Upgrade Engine (Bank -> NPC Shop -> Hub Trade -> Earn GP) ----------------
  bestHeldToolTier(kind, skillLvl) {
    const catalog = TOOL_TIER_CATALOG[kind] ?? [];
    const heldIds = new Set();
    const heldNames = new Set();
    for (const item of [...Inventory.items(), ...Equipment.items()]) {
      if (!item)
        continue;
      heldIds.add(item.id);
      if (item.name)
        heldNames.add(lcName(item.name));
    }
    for (const tier of catalog) {
      if (skillLvl < tier.req)
        continue;
      if (heldIds.has(tier.id) || heldNames.has(lcName(tier.name)))
        return tier;
    }
    return null;
  },

  bestCachedBankToolTier(kind, skillLvl) {
    const catalog = TOOL_TIER_CATALOG[kind] ?? [];
    for (const tier of catalog) {
      if (skillLvl < tier.req)
        continue;
      if ((this.cachedBankOnly.get(tier.id) ?? 0) > 0)
        return tier;
    }
    return null;
  },

  findToolVendorFor(kind, toolName) {
    const here = localTile();
    const needle = lcName(toolName);
    const tierId = (TOOL_TIER_CATALOG[kind] ?? []).find((t) => lcName(t.name) === needle)?.id ?? null;
    const me = ownAccount(this);
    const eligible = (TOOL_VENDORS[kind] ?? []).filter((v) =>
      this.canTravelTo(v.tile)
      && v.stocks.some((s) => lcName(s) === needle)
      && !this.isSourceBlocked(v, tierId)
      && shopEntry(v, me).open
    );
    if (!eligible.length)
      return null;
    this.sortSpots(eligible, here, tierId === null ? null : (v) => `shop:${lcName(v.npc)}:${tierId}`);
    return eligible[0];
  },

  planToolUpgrade(kind) {
    const isAxe = kind === "axe";
    const skillLvl = Skills.level(isAxe ? "woodcutting" : "mining");
    const catalog = TOOL_TIER_CATALOG[kind] ?? [];
    const held = this.bestHeldToolTier(kind, skillLvl);
    const banked = this.bestCachedBankToolTier(kind, skillLvl);
    const currentBestRank = Math.max(held?.rank ?? 0, banked?.rank ?? 0);
    // A handful of ore or logs for a quest does not justify saving up for a better tool.
    const quickJob = !!(this.activeJob?.isQuest || this.activeJob?.untilStock);

    // 1. If a strictly better unlocked tool is already in our cached bank -> go grab it from bank!
    if (banked && banked.rank > (held?.rank ?? 0) && !(quickJob && held))
      return { action: "bank", tier: banked, held };

    if (this.activeJob?.forcedTask)
      return null; // it works with what the player has

    if (this.settings.str && this.mustAskQm?.(this.activeJob?.type === "native_quest" ? this.activeJob : null))
      return null; // better ones come from the Quartermaster, who sees what each bot can use

    // 2. On a quick job any tool will do.
    if (held && quickJob)
      return null;

    // 3. Scan strictly better unlocked tiers from highest -> lowest:
    //    Prefer reachable NPC shop first (Nurmof sells up to Rune pickaxe 32k; Bob sells up to Steel axe),
    //    then Seers' hub trading (for Mithril/Adamant/Rune axe or West-side pickaxes when autoTrade is ON).
    const now = Date.now();
    const autoShop = true;
    const autoTrade = this.settings.bool("enableHubTrading", false) && this.canTravelTo(TRADING_HUB_TILE);
    const autoEarn = true;
    const reserve = this.settings.num("coinReserve", 2000);

    for (const tier of quickJob ? [...catalog].reverse() : catalog) {
      if (skillLvl < tier.req)
        continue;
      if (tier.rank <= currentBestRank)
        break;

      // 3A. Reachable NPC shop sells this exact tier!
      const vendor = autoShop ? this.findToolVendorFor(kind, tier.name) : null;
      if (vendor) {
        const toll = vendor.tile.x >= 3267 && vendor.tile.x <= 3350 ? 20 : 0;
        const cost = Math.max(20, tier.shopCost) + toll;
        if (this.coins >= cost)
          return { action: "shop", tier, vendor, cost, held };
        if (autoEarn)
          return { action: "earn_gold", tier, targetGp: cost + 100, via: vendor.npc, held };
        continue;
      }

      // 3B. Hub trading can supply higher tiers (e.g. Mithril/Adamant/Rune axe, or West-side pickaxes)
      if (autoTrade) {
        if (now - (this.toolUpgradeAsked.get(tier.id) ?? 0) < 900000)
          continue;
        const estCost = this.referencePrice(tier.id) ?? tier.hubEst;
        if (estCost > this.dealCap() || estCost > this.unitCapFor(tier.id))
          continue;
        const needTotalGp = estCost + reserve;
        if (this.coins >= needTotalGp)
          return { action: "hub", tier, cost: estCost, held };
        if (autoEarn)
          return { action: "earn_gold", tier, targetGp: needTotalGp + 1000, via: "Seers' hub", held };
      }
    }

    return null;
  },

  async tryEquipToolIfWieldable(tier) {
    if (!tier || Equipment.contains(tier.name))
      return;
    if (Skills.level("attack") < (tier.atk ?? 1))
      return;
    if (!Inventory.first(tier.name))
      return;
    try {
      if (await Equipment.equip(tier.name))
        this.log(`tool upgrade: equipped ${tier.name}`);
    } catch (err) { rethrowStop(err); this.recordError("shopAndTools:tryEquipToolIfWieldable", err); }
  },

  async ensureTool(kind) {
    const isAxe = kind === "axe";
    const skillLvl = Skills.level(isAxe ? "woodcutting" : "mining");
    const tiers = isAxe ? AXES : PICKAXES;
    const held = this.bestHeldToolTier(kind, skillLvl);
    const upgrade = this.planToolUpgrade(kind);

    // Already holding best available tool and no upgrade planned -> equip if wieldable & return!
    if (!upgrade && held) {
      await this.tryEquipToolIfWieldable(held);
      return held.name;
    }

    // 1. Need GP to buy the upgraded tool -> earn GP automatically first!
    if (upgrade?.action === "earn_gold") {
      this.log(`tool upgrade: need ${n(upgrade.targetGp)}gp (have ${n(this.coins)}gp) to buy ${upgrade.tier.name} from ${upgrade.via} — earning GP first`);
      this.startEarnGoldJob(upgrade.targetGp, `buy ${upgrade.tier.name} upgrade`);
      return null;
    }

    // 2. Hub-only upgrade (e.g. Mithril/Adamant/Rune axe when autoTrade is ON) -> queue in extraWanted & trigger hub purchase!
    if (upgrade?.action === "hub") {
      this.toolUpgradeAsked.set(upgrade.tier.id, Date.now());
      this.extraWanted.set(upgrade.tier.id, 1);
      this.log(`tool upgrade: queueing ${upgrade.tier.name} (~${n(upgrade.cost)}gp) for Seers' hub purchase`);
      this.activeJob = null;
      this.needsReaudit = true;
      return null;
    }

    this.toolTransitActive = false;
    // 3. Upgrade is already in bank (or we hold no tool at all) -> withdraw best usable tool from bank!
    if (upgrade?.action === "bank" || (!held && !upgrade)) {
      this.status = upgrade ? `upgrading ${kind} to ${upgrade.tier.name} from bank` : `fetching ${kind} from nearest bank`;
      if (!await this.walkToNearestBank()) {
        this.toolTransitActive = true;
        return null;
      }
      if (await this.openBankReady()) {
        const catalog = TOOL_TIER_CATALOG[kind] ?? [];
        const liveBestBank = catalog.find((t) => skillLvl >= t.req && (Math.max(bankCount(t.id), bankCount(t.name)) > (this.fleetStock?.get(t.id) ?? 0))) ?? null;
        if (liveBestBank) {
          await safeDepositAllExcept([]);
          const ok = await safeWithdrawById(liveBestBank.id, 1) || await safeWithdrawByName(liveBestBank.name, 1);
          await this.closeBankAndSync();
          if (ok) {
            this.log(`tool upgrade: withdrew ${liveBestBank.name} from bank`);
            await this.tryEquipToolIfWieldable(liveBestBank);
            return liveBestBank.name;
          }
          this.log(`tool upgrade: could not withdraw ${liveBestBank.name} from bank`);
          return held ? held.name : null;
        }
        // Snapshot updated -> re-check if bank lacked it
        await this.closeBankAndSync();
        return held ? held.name : bestOwnedToolName(tiers, skillLvl);
      }
      return null;
    }

    // 4. Buy the upgraded tool from the reachable NPC shop (Bob, Aemad, Arhein, Nurmof)!
    if (upgrade?.action === "shop") {
      const { tier, vendor, cost } = upgrade;
      const needWithdraw = cost + 50;
      if (invCoins() < cost || invFree() < 1) {
        this.status = `banking coins to buy ${tier.name} (${n(cost)}gp)`;
        const res = await this.prepCoinsOnlyAtNearestBank(needWithdraw);
        if (res !== "ready") {
          if (res === "walking")
            this.toolTransitActive = true;
          else
            await Execution.delayTicks(4);
          return null;
        }
        if (invCoins() < cost) {
          const totalGpNow = (this.cachedBankOnly.get(COINS_ID) ?? 0) + invCoins();
          if (totalGpNow < cost + 100) {
            this.log(`tool upgrade: only ${n(totalGpNow)}gp total for ${tier.name} (${n(cost)}gp) — earning GP first`);
            this.startEarnGoldJob(cost + 100, `buy ${tier.name} from ${vendor.npc}`);
            return null;
          }
          this.log(`tool upgrade: coin withdrawal for ${tier.name} left ${n(invCoins())}gp (bank+pack ${n(totalGpNow)}gp) — pausing upgrade 10 min`);
          return held ? held.name : null;
        }
      }

      this.status = `buying ${tier.name} from ${vendor.npc}`;
      if (!isWithinTile(vendor.tile, 6)) {
        if (await this.safeWalkNear(vendor.tile, 2, vendor.npc))
          this.toolTransitActive = true;
        else {
          this.noteVendorTry(vendor, tier.id, "could not get there");
          await Execution.delayTicks(4);
        }
        return null;
      }
      if (!Shop.isOpen() && !await Shop.open(vendor.npc)) {
        this.noteVendorTry(vendor, tier.id, "shop would not open");
        await Execution.delayTicks(4);
        return null;
      }

      const stock = await waitForShopStock(2500);
      if (!Shop.isOpen() || stock.length === 0) {
        this.noteVendorTry(vendor, tier.id, "shop is empty");
        await Execution.delayTicks(2);
        return null;
      }

      const entry = findShopStockEntry(stock, tier.name);
      if (entry && entry.count > 0) {
        const bought = await safeShopBuy(tier.name, 1);
        await Shop.close();
        if (bought > 0 || invCount(tier.name) > 0) {
          this.log(`tool upgrade: bought ${tier.name} from ${vendor.npc}!`);
          this.noteSourceWorked(vendor, tier.id);
          this.syncLiveStockFromCache();
          await this.tryEquipToolIfWieldable(tier);
          return tier.name;
        }
        this.noteSourceFailed(vendor, tier.id, "would not sell");
      } else {
        await Shop.close();
        this.noteSourceFailed(vendor, tier.id, "out of stock");
      }
      return held ? held.name : bestOwnedToolName(tiers, skillLvl);
    }

    return held ? held.name : bestOwnedToolName(tiers, skillLvl);
  },

  findFishingVendorFor(itemNameStr) {
    const here = localTile();
    const needle = lcName(itemNameStr);
    const me = ownAccount(this);
    const eligible = FISHING_VENDORS.filter((v) =>
      this.canTravelTo(v.tile)
      && v.stocks.some((s) => lcName(s) === needle)
      && !this.isSourceBlocked(v, FISHING_GEAR_IDS[needle])
      && shopEntry(v, me).open
    );
    if (!eligible.length)
      return null;
    eligible.sort((a, b) => planarDist(here, a.tile) - planarDist(here, b.tile));
    return eligible[0];
  },

  async ensureFishingGear(gearList) {
    const missing = gearList.filter((g) => invCount(g) === 0);
    if (missing.length === 0)
      return true;

    const asks = !!this.mustAskQm?.(this.activeJob?.type === "native_quest" ? this.activeJob : null);
    const autoShop = !asks && !this.activeJob?.forcedTask;
    const canBuyAny = autoShop && missing.some((g) => !!this.findFishingVendorFor(g));
    const estCostInitial = missing.reduce((s, g) => s + (FISHING_GEAR_EST_COST[lcName(g)] ?? 50), 0);
    const alreadyReadyToShop = canBuyAny && invCoins() >= Math.max(20, estCostInitial) && invFree() >= missing.length;

    this.toolTransitActive = false;
    if (!alreadyReadyToShop) {
      this.status = "fetching fishing gear from nearest bank";
      if (!await this.walkToNearestBank()) {
        this.toolTransitActive = true;
        return false;
      }
      if (await this.openBankReady()) {
        await safeDepositAllExcept([...gearList, "Coins"]);
        for (const g of gearList) {
          if (invCount(g) === 0 && bankCount(g) > 0)
            await safeWithdrawByName(g, g === "Feather" ? 500 : 1);
        }
        const stillMissingBank = gearList.filter((g) => invCount(g) === 0);
        const estCostBank = stillMissingBank.reduce((s, g) => s + (FISHING_GEAR_EST_COST[lcName(g)] ?? 50), 0);
        const canBuyMissing = autoShop && stillMissingBank.some((g) => !!this.findFishingVendorFor(g));
        if (stillMissingBank.length > 0 && canBuyMissing && invCoins() < estCostBank + 100 && bankCoins() > 0)
          await safeWithdrawByName("Coins", Math.min(bankCoins(), (estCostBank + 100) - invCoins()));
        await this.closeBankAndSync();
      } else {
        await Execution.delayTicks(4);
        return false;
      }
    }

    const stillMissing = gearList.filter((g) => invCount(g) === 0);
    if (stillMissing.length === 0)
      return true;
    if (this.activeJob?.forcedTask)
      return false; // it waits instead of asking for it
    if (asks) {
      for (const g of stillMissing)
        this.askQm(FISHING_GEAR_IDS[lcName(g)], /feather|bait/i.test(g) ? 200 : 1, "fishing");
      this.activeJob = null;
      this.focus = null;
      this.clearLockedTask?.();
      this.needsReaudit = true;
      return false;
    }
    if (!autoShop || !canBuyAny)
      return false;

    const estCost = stillMissing.reduce((s, g) => s + (FISHING_GEAR_EST_COST[lcName(g)] ?? 50), 0);
    if (invCoins() < Math.max(20, estCost)) {
      const totalGpNow = (this.cachedBankOnly.get(COINS_ID) ?? 0) + invCoins();
      const targetGp = estCost + 100;
      if (totalGpNow < targetGp) {
        this.log(`fishing gear: need ~${n(estCost)}gp for ${stillMissing.join(", ")} (have ${n(totalGpNow)}gp total) — earning GP first`);
        this.startEarnGoldJob(targetGp, `buy fishing gear (${stillMissing.join(", ")})`);
      }
      return false;
    }

    // Pick the nearest verified fishing vendor that actually stocks the first missing piece.
    const nextItem = stillMissing.find((g) => !!this.findFishingVendorFor(g));
    const vendor = nextItem ? this.findFishingVendorFor(nextItem) : null;
    if (!vendor) {
      this.log(`fishing: no reachable shop on this side stocks ${stillMissing.join(", ")}`);
      return false;
    }

    const nextId = FISHING_GEAR_IDS[lcName(nextItem)];
    this.status = `buying fishing gear from ${vendor.npc}`;
    if (!isWithinTile(vendor.tile, 6)) {
      if (await this.safeWalkNear(vendor.tile, 2, vendor.npc))
        this.toolTransitActive = true;
      else
        this.noteVendorTry(vendor, nextId, "could not get there");
      return false;
    }
    if (!Shop.isOpen() && !await Shop.open(vendor.npc)) {
      this.noteVendorTry(vendor, nextId, "shop would not open");
      await Execution.delayTicks(4);
      return false;
    }
    const vendorStock = await waitForShopStock(2500);
    if (!Shop.isOpen() || vendorStock.length === 0) {
      this.noteVendorTry(vendor, nextId, "shop is empty");
      await Execution.delayTicks(2);
      return false;
    }
    for (const g of stillMissing) {
      if (findShopStockEntry(vendorStock, g)?.count > 0)
        await safeShopBuy(g, g === "Feather" ? 200 : 1);
    }
    await Shop.close();
    if (invCount(nextItem) > 0)
      this.noteSourceWorked(vendor, nextId);
    else
      this.noteSourceFailed(vendor, nextId, "sold out or too expensive");
    return gearList.every((g) => invCount(g) > 0);
  },

  // --------------------------------------------------------------------------
  // Self-Sufficient Gold Earning (Sell to Hub Bots OR Pickpocket)
  // --------------------------------------------------------------------------
  async runEarnGoldJob() {
    const job = this.activeJob;
    if (!job) {
      this.needsReaudit = true;
      return;
    }

    // Never double-count inventory coins (this.coins already sums cachedBankOnly + inv + equip)
    const totalGp = (this.cachedBankOnly.get(COINS_ID) ?? 0) + invCoins();
    if (totalGp >= job.targetGp) {
      // On QM treasury fund jobs, bank earned coins first so cachedBankOnly immediately exposes surplus for collection!
      if (job.qmJob && invCoins() > 0) {
        this.status = `banking ${n(invCoins())}gp for Quartermaster`;
        if (await this.goToOpenBank()) {
          await safeDepositAllExcept([]);
          await this.closeBankAndSync();
        }
        return;
      }
      this.log(`gold target reached (${n(totalGp)}gp >= ${n(job.targetGp)}gp); scanning inventory for next action`);
      this.goldShortfallTarget = 0;
      this.needsReaudit = true;
      this.activeJob = null;
      return;
    }

    if (job.type === "flax_sell") {
      await this.doFlaxSpin(job, true);
      return;
    }

    const now = Date.now();
    if (totalGp > job.gp) {
      job.gp = totalGp;
      job.gainAt = now;
    }
    const level = Skills.level("thieving");
    const stale = now - job.gainAt > 20 * 60000 || job.misses >= 60 || job.walkFails >= 3;
    if (stale)
      this.blockCoinSpot(job.target.label, job.walkFails >= 3 ? "cannot get there" : "nothing gained");
    if (stale || level !== job.level) {
      const next = this.pickCoinTarget({ neededGp: job.targetGp - totalGp, preferArdougne: !!job.preferArdougne });
      if (!next) {
        this.log(`no pickpocket target left for ${job.reason}`);
        this.activeJob = null;
        this.needsReaudit = true;
        return;
      }
      if (next.label !== job.target.label)
        this.log(`earning GP: ${job.target.label} -> ${next.label} (Thieving ${level})`);
      Object.assign(job, { target: next, level, misses: 0, walkFails: 0, gainAt: stale ? now : job.gainAt });
    }

    if (now < this.thieving.stunnedUntil) {
      this.status = "pickpocket stunned";
      await Execution.delayUntil(() => Date.now() >= this.thieving.stunnedUntil, 5000);
      return;
    }
    const { target } = job;
    if (await this.recoverForThieving(job, target.hurt))
      return;

    if (!isWithinTile(target.tile, 22)) {
      this.status = `walking to ${target.label} for GP`;
      if (await this.safeWalkNear(target.tile, 3, target.label))
        job.walkFails = 0;
      else
        job.walkFails = (job.walkFails ?? 0) + 1;
      return;
    }
    this.status = `pickpocketing ${target.label} (${n(totalGp)}/${n(job.targetGp)}gp)`;
    if (await this.pickpocketOnce(target.npcs, target.tile, { job })) {
      job.misses = invCoins() + (this.cachedBankOnly.get(COINS_ID) ?? 0) > totalGp || Date.now() < this.thieving.stunnedUntil ? 0 : (job.misses ?? 0) + 1;
      return;
    }
    // Nobody we can walk to: they may be behind a wall from here, so go to the middle of the spot and look again.
    job.misses = (job.misses ?? 0) + 1;
    if (!isWithinTile(target.tile, 2))
      await this.safeWalkNear(target.tile, 1, target.label);
    await Execution.delayTicks(3);
  }
};
