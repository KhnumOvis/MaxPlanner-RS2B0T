// src/core/upkeep.js: Food, HP, coins and pack clean-up
import { Bank, ChatDialog, Execution, Game, Inventory, Locs, Shop, Skills, Trade, Traversal } from "@rs2b0t/api";
import { bankCoins, chebyshevDist, interactAny, invCoins, invCountById, invFree, invFull, invUsed, isWithinTile, localTile, safeDepositAllExcept, safeWithdrawByName } from "./abiHelpers.js";
import { COINS_ID, FOOD_PREF, FOOD_RANK, FOOD_SET, ITEM_NAMES, KEEP_NAME_RE, RAW_COOK_LEVEL, RAW_FOOD, RAW_SET, STALL_FOOD, TOOL_NAME_RE, TRAIN_TOOLS, foodHealOf, noteOf, itemName, lcName } from "../data/items.js";
import { QUEST_CATALOG } from "../data/quests.js";
import { RECIPES } from "../data/recipes.js";
import { bankWalkTiles } from "../services/navigation/bankDistance.js";
import { ALL_TELE_JEWELRY_IDS, CAKE_STALL, COOK_SPOTS, GATHER_SOURCES, SHOP_OPTIONS, isArdougneTarget } from "../data/world.js";

const STARVING_HP = 0.35; // below this his life comes before the delivery

// An Eat action alone is insufficient. Keep the unbanked portion of quest reservations, and of what the Quartermaster
// has for the others. The food of a delivery under way is not his at all.
function usablePackedFood(bot) {
  const starving = Skills.hpFraction() < STARVING_HP;
  const tx = bot.meshTransfer?.role === "donor" ? bot.meshTransfer : null;
  const handingOver = new Set(starving ? [] : (tx?.bundle ?? []).flatMap((b) => b.itemIds ?? [b.id]));
  const forOthers = (id) => starving ? 0 : bot.fleetStock?.get(id) ?? 0;
  const keep = new Map();
  const available = [];
  for (const item of Inventory.items()) {
    const rank = FOOD_RANK.get(lcName(item.name));
    if (rank === undefined || handingOver.has(item.id))
      continue;
    const remaining = keep.get(item.id) ?? Math.max(0,
      (bot.questReserved?.get(item.id) ?? 0) + forOthers(item.id) - (bot.cachedBankOnly?.get(item.id) ?? 0));
    const count = item.count ?? 1;
    keep.set(item.id, Math.max(0, remaining - count));
    if (count > remaining)
      available.push({ item, rank, count: count - remaining });
  }
  return available;
}

export const upkeepMethods = {
  async withdrawCoinsAtBank(amountNeeded, useHub = false) {
    if (invCoins() >= amountNeeded)
      return true;
    const walked = useHub ? await this.walkToTradingHub() : await this.walkToNearestBank();
    if (!walked)
      return false;
    if (!await this.openBankReady())
      return false;

    const heldGp = invCoins();
    const needMore = Math.max(0, amountNeeded - heldGp);
    const inBank = bankCoins();
    if (needMore > inBank) {
      await this.closeBankAndSync();
      return false;
    }
    if (needMore > 0)
      await safeWithdrawByName("Coins", needMore);
    await this.closeBankAndSync();
    return invCoins() >= amountNeeded;
  },

  async withdrawCoinsAtNearestBank(amountNeeded) {
    return await this.withdrawCoinsAtBank(amountNeeded, false);
  },

  async prepCoinsOnlyAtNearestBank(targetCoins) {
    if (!await this.walkToNearestBank())
      return "walking";
    if (!await this.openBankReady())
      return "retry";

    await safeDepositAllExcept([]);
    const want = Math.max(0, Math.floor(targetCoins ?? 0));
    const inBank = bankCoins();
    if (want > 0 && inBank > 0)
      await safeWithdrawByName("Coins", Math.min(want, inBank));
    await this.closeBankAndSync();
    return "ready";
  },

  // Tools, teleport jewelry and cooked food stay in the pack between audits; Coins are banked unless explicitly kept for active hub trading.
  keepNamesInPack(includeCoins = false) {
    const names = new Set(includeCoins ? ["Coins"] : []);
    for (const item of Inventory.items()) {
      const nm = lcName(item.name);
      if (!nm)
        continue;
      if (TOOL_NAME_RE.test(nm) || FOOD_SET.has(nm) || ALL_TELE_JEWELRY_IDS.has(item.id))
        names.add(item.name);
    }
    return [...names];
  },

  heldFood() {
    let best = null;
    for (const food of usablePackedFood(this)) {
      if (!best || food.rank < best.rank)
        best = food;
    }
    return best?.item ?? null;
  },

  // Lowest-healing usable food in pack — used when freeing a pack slot so high-tier food is never wasted.
  worstHeldFood() {
    let worst = null;
    for (const food of usablePackedFood(this)) {
      if (!worst || food.rank > worst.rank)
        worst = food;
    }
    return worst?.item ?? null;
  },

  // Dynamic eat threshold (fraction of max HP) accounting for monster max hit, simultaneous attackers,
  // poison ticks (max 6 in r289), active protection prayer, and anti-overheal cap.
  dynamicEatThreshold({ maxHit = 0, heal = null, poison = false, protectedHit = false, multiCount = 1 } = {}) {
    const maxHp = Math.max(10, Skills.level("hitpoints"));
    const userPct = (this.settings?.num?.("eatBelowPercent", 60) ?? 60) / 100;
    if (!(maxHit > 0))
      return userPct;
    const attackers = Math.max(1, Math.min(3, multiCount));
    const effMax = protectedHit ? Math.ceil(maxHit * 0.25) : maxHit;
    const poisonBuf = poison ? 6 : 0;
    const comboSafetyHp = effMax * Math.min(2, attackers) + Math.ceil(effMax * 0.5) + poisonBuf;
    const healAmt = heal ?? foodHealOf(this.heldFood()?.name)?.heal ?? 10;
    const efficientCapHp = Math.max(1, maxHp - healAmt);
    const baseHp = Math.min(Math.round(maxHp * userPct), efficientCapHp);
    const eatAtHp = Math.min(maxHp - 1, Math.max(comboSafetyHp, Math.min(baseHp, maxHp - Math.max(1, Math.floor(healAmt * 0.5)))));
    return Math.max(0.25, Math.min(0.92, eatAtHp / maxHp));
  },

  heldRaw() {
    return Inventory.items().filter((i) => RAW_SET.has(lcName(i.name)));
  },

  // Raw food in the pack that a quest wants, as far as the bank does not hold it already.
  rawKeptForQuest(id) {
    return Math.max(0, (this.questReserved?.get(id) ?? 0) - (this.cachedBankOnly?.get(id) ?? 0));
  },

  heldCookableRaw(preferredRawId = null) {
    const cookLvl = Skills.level("cooking");
    const cookable = this.heldRaw().filter((i) => cookLvl >= (RAW_COOK_LEVEL[i.id] ?? 1) && invCountById(i.id) > this.rawKeptForQuest(i.id));
    if (preferredRawId !== null) {
      const pref = cookable.filter((i) => i.id === preferredRawId);
      if (pref.length)
        return pref;
    }
    return cookable;
  },

  // Eat when low; only walk to a bank/range when actively taking damage or critically low, with a 5-min empty-bank cooldown.
  async sustain(mustRecover = false, allowBankFetch = mustRecover) {
    if (Trade.active() || Bank.isOpen() || Shop.isOpen() || ChatDialog.isOpen())
      return false;
    const threshold = this.settings.num("eatBelowPercent", 60) / 100;
    const hp = Skills.hpFraction();
    if (hp >= threshold)
      return false;

    const food = this.heldFood();
    if (food) {
      this.status = `eating ${food.name}`;
      await food.interact("Eat");
      await Execution.delayTicks(3);
      return true;
    }

    // Never pull safe skilling/shopping tasks off-site unless critically low HP or explicitly required
    const criticalHp = hp < 0.35;
    if (!mustRecover && !allowBankFetch && !criticalHp)
      return false;

    if (this.heldRaw().length > 0 && await this.cookRaw())
      return true;

    // Thieving in Ardougne: the Baker's stall is right there, so refill from it instead of walking to a bank.
    if (this.onArdougneJob() && Skills.level("thieving") >= 5) {
      const result = await this.stockFromStall(10);
      this.log(`Baker's stall restock: ${result} (${this.stallFoodCount()} food)`);
      if (this.stallFoodCount() > 0)
        return true;
    }

    // Nothing in the pack: restock from the nearest usable bank on our side of the mountain.
    this.status = "fetching food from the nearest bank";
    if (!await this.walkToNearestBank())
      return true;
    if (!await this.openBankReady())
      return true;

    const { taken } = await this.withdrawFood(14, { perItemCap: 8, allowRawFallback: true });
    await this.closeBankAndSync();
    if (taken.length) {
      this.log(`took food from the bank: ${taken.join(", ")}`);
      return true;
    }
    this.log("no food found in bank");
    if (mustRecover) {
      this.status = "no food anywhere - regenerating HP";
      await Execution.delayTicks(10);
      return true;
    }
    return false;
  },

  stallFoodCount() {
    let total = 0;
    for (const item of Inventory.items()) {
      if (STALL_FOOD.has(lcName(item.name)))
        total += item.count ?? 1;
    }
    return total;
  },

  onArdougneJob() {
    return (this.activeJob?.type === "pickpocket" || this.activeJob?.type === "thieving") && isArdougneTarget(this.activeJob.target);
  },

  // Steal cake/bread/chocolate slices at the Ardougne Baker's stall until `fillTo` are held.
  async stockFromStall(fillTo) {
    if (Skills.level("thieving") < 5)
      return "needs thieving 5";
    const deadline = Date.now() + 90000;
    let refusals = 0;
    while (Date.now() < deadline) {
      if (this.hasUrgentQmInterrupt())
        return "preempted by QM";
      if (Trade.active())
        return "aborted";
      if (Game.inCombat()) {
        await this.fleeStall();
        return "caught by a guard";
      }
      if (this.stallFoodCount() >= fillTo)
        return "stocked";
      if (invFull())
        return this.stallFoodCount() > 0 ? "stocked" : "full_junk";
      if (Game.tick() < this.stallLockoutUntil) {
        this.status = "waiting out the stall lockout";
        await Execution.delayTicks(2);
        continue;
      }

      const stand = this.stallStandAlt ? CAKE_STALL.standAlt : CAKE_STALL.stand;
      const here = localTile();
      if (!here || chebyshevDist(here, CAKE_STALL.stall) > 2) {
        this.status = "walking to the Baker's stall";
        await Traversal.walkTo(stand, { radius: 0, timeoutMs: 15000 });
        const now = localTile();
        if (!now || chebyshevDist(now, CAKE_STALL.stall) > 2) {
          await Execution.delayTicks(2);
          continue;
        }
      }

      const stall = Locs.query().name(CAKE_STALL.name).action(CAKE_STALL.op).withinOf(CAKE_STALL.stall, 3).nearest();
      if (!stall) {
        this.status = "stall is empty - waiting for restock";
        await Execution.delayTicks(3);
        continue;
      }
      this.status = `stealing cake (${this.stallFoodCount()}/${fillTo})`;
      this.stallLockout = false;
      const before = this.stallFoodCount();
      if (!await stall.interact(CAKE_STALL.op)) {
        refusals++;
        await Execution.delayTicks(1);
      } else {
        await Execution.delayUntil(() => this.stallFoodCount() > before || Game.inCombat() || this.stallLockout, 2400);
        if (this.stallFoodCount() > before) {
          refusals = 0;
          continue;
        }
        if (Game.inCombat()) {
          await this.fleeStall();
          return "caught by a guard";
        }
        if (this.stallLockout) {
          this.stallLockoutUntil = Game.tick() + 10;
          continue;
        }
        refusals++;
      }
      if (refusals >= 3) {
        this.stallStandAlt = !this.stallStandAlt;
        this.log("stall refused 3 steals - swapping stands");
        refusals = 0;
      }
    }
    return "ran out of time";
  },

  async fleeStall() {
    this.log("caught stealing - leaving the market until the guard drops us");
    await Traversal.walkTo(CAKE_STALL.flee, { radius: 1, timeoutMs: 15000 });
    const deadline = Date.now() + 20000;
    while (Game.inCombat() && Date.now() < deadline) {
      if (Skills.hpFraction() <= 0.6) {
        const food = this.heldFood?.();
        if (food) {
          await interactAny(food, ["Eat"]);
          await Execution.delayTicks(2);
          continue;
        }
      }
      await Execution.delayTicks(1);
    }
    this.stallLockoutUntil = Game.tick() + 10;
  },

  // Cook raw food in the pack at the range closest on foot to the bank in use (`bankTile`, else the bank nearest to us),
  // respecting Cooking level & preferred item ID.
  async cookRaw(preferredRawId = null, bankTile = null) {
    const raw = this.heldCookableRaw(preferredRawId);
    if (!raw.length)
      return false;
    const item = raw[0];
    this.status = `cooking ${item.name ?? "raw food"}`;
    const bank = bankTile ?? this.resolveNearestBank()?.tile ?? localTile();
    const eligible = COOK_SPOTS.filter((sp) => this.canTravelTo(sp.tile) && (!sp.reqQuest || this.isQuestConfirmedComplete(sp.reqQuest)));
    const spots = this.filterSpotsByRoute(eligible)
      .sort((a, b) => bankWalkTiles(a.tile, bank) - bankWalkTiles(b.tile, bank));
    if (!spots.length) {
      this.log("no reachable cooking range on this side right now");
      return false;
    }
    const spot = spots[0];
    if (!isWithinTile(spot.tile, 12)) {
      return await this.safeWalkNear(spot.tile, 3, spot.label);
    }
    const range = Locs.query().name("Range", "Cooking range", "Fire").withinOf(spot.tile, 14).nearest();
    if (!range) {
      this.log(`${spot.label}: no range found near ${spot.tile.x}, ${spot.tile.z}`);
      return true;
    }
    const before = invCountById(item.id);
    const keep = this.rawKeptForQuest(item.id);
    const freshRaw = Inventory.items().find((i) => i && i.id === item.id) ?? item;
    await freshRaw.useOn(range);
    await Execution.delayUntil(() => ChatDialog.isMakeMenu() || ChatDialog.canContinue() || invCountById(item.id) < before, 4000);
    let openedMenu = false;
    if (ChatDialog.isMakeMenu()) {
      openedMenu = true;
      const first = ChatDialog.makeProducts()[0];
      if (first)
        await ChatDialog.makeX(first, Math.min(28, before - keep)) || await ChatDialog.make(first);
    }
    if (openedMenu) {
      let idle = 0;
      let mark = invCountById(item.id);
      for (let guard = 0; guard < 200 && idle < 8 && mark > keep; guard++) {
        if (this.hasUrgentQmInterrupt())
          break;
        if (ChatDialog.canContinue()) {
          await ChatDialog.continue();
          break;
        }
        await Execution.delayTicks(1);
        const now = invCountById(item.id);
        if (now < mark) {
          mark = now;
          idle = 0;
        } else {
          idle++;
        }
      }
    } else if (invCountById(item.id) < before) {
      // 2004 r289 has no Cook-X menu: immediately loop 1-by-1 without 8-tick idle stalls!
      let misses = 0;
      for (let step = 0; step < 28 && invCountById(item.id) > keep && Game.ingame(); step++) {
        if (this.hasUrgentQmInterrupt())
          break;
        if (ChatDialog.canContinue()) {
          await ChatDialog.continue();
          await Execution.delayTicks(1);
        }
        const nextRaw = Inventory.items().find((i) => i && i.id === item.id);
        const curRange = Locs.query().name("Range", "Cooking range", "Fire").withinOf(spot.tile, 14).nearest();
        if (!nextRaw || !curRange)
          break;
        const stepBefore = invCountById(item.id);
        await nextRaw.useOn(curRange);
        await Execution.delayUntil(() => invCountById(item.id) < stepBefore || ChatDialog.isMakeMenu() || ChatDialog.canContinue(), 4000);
        if (ChatDialog.isMakeMenu())
          break;
        if (invCountById(item.id) < stepBefore) {
          misses = 0;
        } else if (++misses >= 2) {
          break;
        }
      }
    }
    return true;
  },

  isJunkItem(item) {
    if (!item || item.id === COINS_ID)
      return false;
    if (!this._keepIds) {
      const keep = new Set([COINS_ID]);
      const add = (id) => {
        if (id === undefined || id === null)
          return;
        keep.add(id);
        keep.add(id + 1); // often the note; a neighbour kept by mistake does no harm here
        if (noteOf(id))
          keep.add(noteOf(id));
      };
      Object.keys(ITEM_NAMES).forEach((id) => add(Number(id)));
      Object.keys(SHOP_OPTIONS).filter((id) => SHOP_OPTIONS[id].some((s) => !s.onlyNearby)).forEach((id) => add(Number(id)));
      Object.keys(GATHER_SOURCES).forEach((id) => add(Number(id)));
      Object.keys(TRAIN_TOOLS).forEach((id) => add(Number(id)));
      for (const rc of RECIPES) {
        rc.inputs.forEach((i) => add(i.id));
        (rc.outputs ?? []).forEach((o) => add(o.id));
      }
      for (const q of QUEST_CATALOG)
        [...q.items, ...(q.weak?.items ?? [])].forEach((i) => add(i.id));
      this._keepIds = keep;
    }
    const name = lcName(item.name);
    if (this._keepIds.has(item.id) || this.wantedMap.has(item.id) || this.wantedMap.has(item.id - 1) || this.isClueLikeItem(item.id, item.name))
      return false;
    if (FOOD_SET.has(name) || RAW_SET.has(name) || KEEP_NAME_RE.test(name))
      return false;
    try {
      if (item.actions().includes("Eat"))
        return false;
    } catch (err) { this.recordError("upkeep:isJunkItem", err); }
    return true;
  },

  junkInPack() {
    return Inventory.items().filter((i) => this.isJunkItem(i));
  },

  // Bank anything the plan has no use for (random-event gifts, burnt food, loot).
  async cleanInventory() {
    if (Date.now() - this.lastJunkCheck < 15000)
      return false;
    this.lastJunkCheck = Date.now();
    const junk = this.junkInPack();
    if (!junk.length)
      return false;
    if (!this.isNearAnyBank(8) && invUsed() < 24)
      return false;
    // Just started, or inside the closed-off area of a started quest: that quest leads the way out, not an errand to a bank.
    if (!this.isNearAnyBank(8) && (!this.hasAuditedBankOnce || this.questStoodIn()))
      return false;
    if (Trade.active() || Shop.isOpen() || ChatDialog.isOpen())
      return false;
    this.status = `banking junk (${junk.map((j) => j.name).slice(0, 3).join(", ")})`;
    if (!await this.walkToNearestBank())
      return true;
    if (!await this.openBankReady())
      return true;
    const names = [...new Set(junk.map((j) => j.name).filter(Boolean))];
    await Bank.depositAllMatching((name) => names.includes(name));
    await Execution.delayTicks(1);
    await this.closeBankAndSync();
    this.log(`banked junk: ${names.join(", ")}`);
    return true;
  },

  // ---- Dwarf Multi-Cannon ------------------------------------------------------------------------

  async withdrawFood(maxCount, { perItemCap = Infinity, allowRawFallback = false, minHeal = 0, maxHeal = Infinity, monsterMaxHit = 0, combatLevel = 0 } = {}) {
    // After a death in this quest half as much again for each one, with room left for quest items.
    const deaths = this.activeJob?.type === "native_quest" ? this.questDeaths.get(this.activeJob.aioId)?.count ?? 0 : 0;
    const wanted = Math.max(maxCount ?? 0, Math.min((maxCount ?? 0) * (1 + 0.5 * deaths), invFree() - 5));
    let remaining = Math.min(Math.max(0, Math.floor(wanted)), invFree());
    let total = 0;
    const taken = [];
    if (!Bank.isOpen() || remaining <= 0)
      return { total, taken };
    let order = FOOD_PREF;
    const tiered = minHeal > 0 || maxHeal < Infinity || monsterMaxHit > 0 || combatLevel > 0;
    if (tiered) {
      const maxHp = Math.max(10, Skills.level("hitpoints"));
      const targetHeal = minHeal > 0
        ? minHeal
        : monsterMaxHit > 0
          ? Math.max(3, Math.min(Math.ceil(maxHp * 0.25), Math.ceil(monsterMaxHit * 1.5)))
          : combatLevel >= 75 ? 14 : combatLevel >= 45 ? 12 : combatLevel >= 25 ? 7 : combatLevel > 0 ? 3 : 0;
      const inRange = (nm) => {
        const h = foodHealOf(nm)?.heal ?? 0;
        return h >= targetHeal && h <= maxHeal;
      };
      const above = FOOD_PREF.filter(inRange).sort((a, b) => (foodHealOf(a)?.heal ?? 0) - (foodHealOf(b)?.heal ?? 0));
      const higher = FOOD_PREF.filter((nm) => (foodHealOf(nm)?.heal ?? 0) > maxHeal).sort((a, b) => (foodHealOf(a)?.heal ?? 0) - (foodHealOf(b)?.heal ?? 0));
      const lower = FOOD_PREF.filter((nm) => (foodHealOf(nm)?.heal ?? 0) < targetHeal);
      order = [...above, ...higher, ...lower];
    }
    for (const name of order) {
      if (remaining <= 0 || invFree() <= 0)
        break;
      const have = this.unreservedBankCountByName(name);
      if (have <= 0)
        continue;
      const qty = Math.min(have, remaining, perItemCap, invFree());
      if (qty > 0 && await safeWithdrawByName(name, qty)) {
        remaining -= qty;
        total += qty;
        taken.push(`${qty} ${name}`);
      }
    }
    if (allowRawFallback && total === 0 && remaining > 0) {
      const cookLvl = Skills.level("cooking");
      for (const name of RAW_FOOD) {
        if (remaining <= 0 || invFree() <= 0)
          break;
        const rawId = Object.keys(ITEM_NAMES).find((k) => lcName(ITEM_NAMES[k]) === lcName(name));
        if (rawId && cookLvl < (RAW_COOK_LEVEL[rawId] ?? 1))
          continue;
        const have = this.unreservedBankCountByName(name);
        if (have <= 0)
          continue;
        const qty = Math.min(have, remaining, invFree());
        if (qty > 0 && await safeWithdrawByName(name, qty)) {
          remaining -= qty;
          total += qty;
          taken.push(`${qty} ${name}`);
        }
      }
    }
    return { total, taken };
  },

  foodInPack() {
    return usablePackedFood(this).reduce((sum, food) => sum + food.count, 0);
  },

  // Cooked food meeting minimum per-bite heal (excludes quest-reserved and fleetStock).
  effectiveFoodCount(minHeal = 1) {
    let total = 0;
    for (const [id, qty] of this.usableStockMap()) {
      const nm = lcName(this.idNames.get(id) ?? itemName(id));
      const avail = qty - (this.fleetStock?.get(id) ?? 0);
      if (avail > 0 && FOOD_SET.has(nm) && (foodHealOf(nm)?.heal ?? 0) >= minHeal)
        total += avail;
    }
    return total;
  },

  // Cooked food in the bank and pack (excludes quest-reserved and fleetStock; raw fish is not counted).
  foodCount() {
    let total = 0;
    for (const [id, qty] of this.usableStockMap()) {
      const avail = qty - (this.fleetStock?.get(id) ?? 0);
      if (avail > 0 && FOOD_SET.has(lcName(this.idNames.get(id) ?? itemName(id))))
        total += avail;
    }
    return total;
  }
};
