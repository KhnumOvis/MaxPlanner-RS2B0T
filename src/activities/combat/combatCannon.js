// src/activities/combat/combatCannon.js: Unified Combat Gearing, Skill-Scoped Combat NPC Shopping, Ranged/Cannon Armor & Auto Tier Re-Gearing
import { Bank, ChatDialog, Equipment, Execution, Game, GroundItems, Inventory, Locs, Npcs, Prayer, Skills, Special, Tile, Trade } from "@rs2b0t/api";
import { bankCount, driveChatDialog, inReach, interactAny, interactReachable, invCoins, invCountById, invFree, invFull, isWithinTile, isZanarisTile, localTile, noteAlive, openBlockingDoor, pickFightTarget, safeDepositAllExcept, safeWithdrawById, safeWithdrawByName, stepBracket, rethrowStop } from "../../core/abiHelpers.js";
import { COMBAT_MAGIC_SLOTS, COMBAT_MELEE_SLOTS, COMBAT_POTIONS, COMBAT_RANGED_SLOTS, COMBAT_TIERS, MARKET_BASELINE, MELEE_SKILLS, STRIKE_SPELLS } from "../../data/combat.js";
import { COINS_ID, TOOL_NAME_RE, isStackableItemId, itemName, lcName, lootEntityKey, n, pickBestLoot } from "../../data/items.js";
import { isQuestComplete, normQuest } from "../../data/quests.js";
import { BANKS_2004, BANKS_2004_LIST, CANNON, CANNON_SPOTS, PRAYER_ALTARS, TRADING_HUB_TILE } from "../../data/world.js";
import { besideUs, shedMetalArmour } from "../../quests/safespot.js";
import { bankWalkTiles } from "../../services/navigation/bankDistance.js";
import { DRAMEN_STAFF_ID } from "../../services/navigation/zanaris.js";

const CANNON_GONE_MS = 1800000; // by then the server has taken it away, 25 minutes after the last part
const CANNON_WARN_MS = 20 * 60 * 1000; // warn at 20 minutes before 25-minute decay
const CANNON_NULODION_TILE = new Tile(3011, 3453, 0);
const SPILL_MS = 120000; // balls on the ground stay for 200 ticks
const SPILL_LOOK_MS = 3000; // how long the balls may take to show
const BONE_IDS = [526, 530, 2859];
const SPOT_DEATHS_MAX = 3; // so many deaths at one training spot
const SPOT_DEATHS_MS = 1800000; // within this time,
const SPOT_BLOCK_MS = 7200000; // and the bot trains somewhere else for so long
const POISON_MS = 990000; // the strongest poison has worn off by then
const CANNON_LOOKS = 20; // then the player is told, and the bot looks less often

const sameTile = (a, b) => a.x === b.x && a.z === b.z && (a.level ?? 0) === (b.level ?? 0);

export const combatCannonMethods = {
  combatLevel() {
    const base = 0.25 * (Skills.level("defence") + Skills.level("hitpoints") + Math.floor(Skills.level("prayer") / 2));
    const melee = 0.325 * (Skills.level("attack") + Skills.level("strength"));
    const range = 0.325 * Math.floor(Skills.level("ranged") * 1.5);
    const mage = 0.325 * Math.floor(Skills.level("magic") * 1.5);
    return Math.floor(base + Math.max(melee, range, mage));
  },

  // ---- Combat ------------------------------------------------------------------------------
  meleeAvg() {
    return (Skills.level("attack") + Skills.level("strength") + Skills.level("defence")) / 3;
  },

  async tryArmCombatSpecial(contextLabel = "combat") {
    if (!Game.inCombat())
      return false;
    const now = Date.now();
    if (now - (this.combat.lastSpecialArmAt ?? 0) < 2000)
      return false;
    try {
      const weapon = Special.wielded();
      if (!weapon)
        return false;
      // Skip Dragon battleaxe special because it drains Attack/Defence/Ranged/Magic during melee training
      if (/dragon battleaxe/i.test(weapon))
        return false;
      if (Special.cost(weapon) === null)
        return false;
      if (!Special.ready(weapon) || Special.armed())
        return false;
      this.combat.lastSpecialArmAt = now;
      if (await Special.arm()) {
        this.combat.specialsArmed = (this.combat.specialsArmed ?? 0) + 1;
        if (this.combat.lastSpecialWeapon !== weapon) {
          this.combat.lastSpecialWeapon = weapon;
          const pct = Math.round(Special.energy() / 10);
          this.log(`combat special (${contextLabel}): armed ${weapon} (${pct}% energy)`);
        }
        return true;
      }
    } catch (err) { rethrowStop(err); this.recordError("combatCannon:tryArmCombatSpecial", err); }
    return false;
  },

  async smartCombatEat(contextLabel = "combat") {
    const food = this.heldFood();
    if (!food)
      return false;
    this.status = `eating ${food.name} (${contextLabel})`;
    await food.interact("Eat");
    await Execution.delayTicks(3);
    return true;
  },

  // Phase 4: Withdraw 1 best dose of each useful combat potion when spare bank/pack slots allow.
  async withdrawCombatPotions(style = "melee", { poisonous = false, minFreeSlots = 3, usePrayer = false } = {}) {
    const keys = this.settings?.bool && !this.settings.bool("useCombatPotions", true) ? [] : style === "ranged" ? ["ranged"] : (style === "magic" ? [] : ["attack", "strength", "defence"]);
    if (usePrayer && this.settings?.bool?.("usePrayerPotions", false) && typeof Prayer?.max === "function" && Prayer.max() >= 40)
      keys.push("prayer");
    if (poisonous)
      keys.unshift("antipoison"); // a cure, whatever the setting for the others says
    let taken = 0;
    for (const key of keys) {
      if (invFree() < minFreeSlots)
        break;
      const list = COMBAT_POTIONS[key] ?? [];
      if (list.some((id) => invCountById(id) > 0))
        continue;
      const kept = (id) => (key === "antipoison" || key === "prayer") ? (this.questReserved?.get(id) ?? 0) + (this.fleetStock?.get(id) ?? 0) : 0;
      const pick = list.find((id) => bankCount(id) > kept(id));
      if (pick && await safeWithdrawById(pick, 1))
        taken++;
    }
    return taken;
  },

  // Toggle protection prayer in combat (when opted in) and drink prayer potions; clear prayer out of combat.
  async manageCombatPrayer(targetStyle = "melee", { force = false, maxHit = 0 } = {}) {
    if (typeof Prayer?.points !== "function" || typeof Prayer?.set !== "function")
      return false;
    const optedIn = force || !!this.settings?.bool?.("useProtectionPrayers", false);
    if (!optedIn)
      return false;
    if (!Game.inCombat() && !force) {
      await Prayer.clear?.();
      return false;
    }
    if (!force && maxHit > 0 && maxHit < 6 && Skills.hpFraction() > 0.5)
      return false;
    const wanted = targetStyle === "magic" ? "Protect from Magic" : targetStyle === "ranged" ? "Protect from Missiles" : "Protect from Melee";
    if (Prayer.available?.(wanted) && Prayer.points() > 0 && !Prayer.active?.(wanted)) {
      await Prayer.set(wanted, true);
      return true;
    }
    if (this.settings?.bool?.("usePrayerPotions", false) && Prayer.max() > 0 && Prayer.points() <= Math.max(8, Math.floor(Prayer.max() * 0.2))) {
      const pot = Inventory.items().find((i) => i && COMBAT_POTIONS.prayer.includes(i.id));
      if (pot && await interactAny(pot, ["Drink"])) {
        this.status = `drinking ${pot.name}`;
        await Execution.delayTicks(2);
        return true;
      }
    }
    return false;
  },

  // Recharge Prayer at a nearby verified altar when out of combat and below 50% points.
  async rechargePrayerIfNearby(maxDist = 20) {
    if (typeof Prayer?.max !== "function" || Game.inCombat() || Prayer.max() <= 0 || Prayer.points() >= Prayer.max() * 0.5)
      return false;
    const here = localTile();
    if (!here)
      return false;
    const near = PRAYER_ALTARS.find((a) => isWithinTile(a.tile, maxDist));
    if (!near)
      return false;
    const altar = Locs.query().where((l) => l && ((near.altarId && l.id === near.altarId) || near.names.some((nm) => lcName(nm) === lcName(l.name)))).withinOf(near.tile, 6).nearest();
    if (!altar)
      return false;
    this.status = `recharging Prayer at ${near.label}`;
    await interactAny(altar, ["Pray-at", "Pray at", "Pray"]);
    await Execution.delayUntil(() => Prayer.full?.(), 4000);
    return true;
  },

  // Emergency survival retreat: turn on protection prayer if available and fire a held teleport bypassing distance filters.
  async emergencyRetreat(job, reason, { bankTile = null, maxHit = 0 } = {}) {
    try {
      if (typeof Prayer?.available === "function" && Prayer.points() > 0 && (this.settings?.bool?.("useProtectionPrayers", false) || Skills.hpFraction() < 0.35)) {
        if (Prayer.available("Protect from Melee") && !Prayer.active("Protect from Melee"))
          await Prayer.set("Protect from Melee", true);
        else if (Prayer.available("Protect from Missiles") && !Prayer.active("Protect from Missiles"))
          await Prayer.set("Protect from Missiles", true);
      }
      const dest = bankTile ?? this.resolveNearestBank?.()?.tile ?? BANKS_2004.draynor.tile;
      if (typeof this.bestAnyTeleportFor === "function") {
        const tele = this.bestAnyTeleportFor(dest, true, { emergency: true });
        if (tele) {
          const ok = tele.kind === "spell"
            ? await this.castSpellbookTeleport(tele.spellKey)
            : await this.rubTeleportJewelry(tele.familyKey, tele.destKey);
          if (ok) {
            this.log(`EMERGENCY RETREAT (${reason}, maxHit=${maxHit}): teleported via ${tele.kind === "spell" ? tele.spell?.label ?? tele.spellKey : tele.dest?.label ?? tele.destKey}`);
            await Prayer.clear?.();
            return true;
          }
        }
      }
    } catch (err) {
      rethrowStop(err);
      this.recordError?.("combatCannon:emergencyRetreat", err);
    }
    return false;
  },

  // The client hears of poison only in the chat box. It wears off by itself, and a dose ends it at once.
  hearPoison(text, now = Date.now()) {
    if (/^you have been poisoned/i.test(text))
      this.poisonedUntil = now + POISON_MS;
  },

  // Only in fights of its own: elsewhere a dose in the pack may belong to a quest or to another bot.
  async curePoison() {
    if (Date.now() >= (this.poisonedUntil ?? 0) || !["combat", "pvm_camp", "cannon", "talisman_hunt"].includes(this.activeJob?.type) || Bank.isOpen() || Trade.active())
      return false;
    const dose = Inventory.items().find((i) => i && COMBAT_POTIONS.antipoison.includes(i.id));
    if (!dose)
      return false;
    this.status = `poisoned: drinking ${dose.name}`;
    const before = invCountById(dose.id);
    await interactAny(dose, ["Drink"]);
    await Execution.delayUntil(() => invCountById(dose.id) < before, 2400);
    if (invCountById(dose.id) < before) {
      this.poisonedUntil = 0;
      this.log("poisoned: took a dose of antipoison");
    }
    return true;
  },

  // Phase 4: Drink stat-boost potions when effective level is near base (at most +2 above base).
  async maybeDrinkCombatPotions(job = null) {
    if (this.settings?.bool && !this.settings.bool("useCombatPotions", true))
      return false;
    const style = job?.style ?? "melee";
    const eff = (sk) => typeof Skills.effective === "function" ? Skills.effective(sk) : Skills.level(sk);
    const checks = style === "ranged"
      ? [{ key: "ranged", skill: "ranged" }]
      : style === "magic"
        ? []
        : [{ key: "attack", skill: "attack" }, { key: "strength", skill: "strength" }, { key: "defence", skill: "defence" }];
    for (const { key, skill } of checks) {
      const base = Skills.level(skill);
      if (eff(skill) > base + 2)
        continue;
      const ids = COMBAT_POTIONS[key] ?? [];
      const pot = Inventory.items().find((i) => i && ids.includes(i.id));
      if (!pot)
        continue;
      if (await interactAny(pot, ["Drink"])) {
        this.status = `drinking ${pot.name}`;
        await Execution.delayTicks(2);
        return true;
      }
    }
    return false;
  },

  meleeXp() {
    return MELEE_SKILLS.reduce((sum, s) => sum + Skills.xp(s), 0);
  },

  combatTier() {
    const avg = this.meleeAvg();
    const reachable = COMBAT_TIERS.filter((t) => {
      if (t.reqQuest && !isQuestComplete(this.questMap.get(normQuest(t.reqQuest))))
        return false;
      return this.canTravelTo(t.anchor);
    });
    const open = reachable.filter((t) => !this.isFightSpotBlocked(t.name));
    if (!open.length)
      return null;
    const matched = open.filter((t) => avg >= t.minAvg && avg < t.maxAvg);
    if (matched.length || open.length === reachable.length)
      return this.filterSpotsByRoute(matched.length ? matched : open)[0] ?? open[0];
    // Kept away from the spots of this level: the best of the easier ones, never a harder one.
    return this.filterSpotsByRoute(open.filter((t) => avg >= t.minAvg)).sort((a, b) => b.minAvg - a.minAvg)[0] ?? null;
  },

  // Switched off in the settings, or put aside until the Quartermaster has brought something.
  isCombatOff() {
    return this.isSkillDisabled("combat") || !!this.isSkillResting?.("combat");
  },

  combatReady() {
    if (this.isCombatOff())
      return false;
    const tier = this.combatTier();
    if (!tier || !this.canTravelTo(tier.anchor))
      return false;
    return !tier.food || this.foodCount() >= 8;
  },

  canWearCombatItem(entry) {
    if (!entry)
      return false;
    if (entry.reqQuest && !this.isQuestConfirmedComplete(entry.reqQuest))
      return false;
    if (entry.reqs && typeof entry.reqs === "object") {
      for (const [sk, reqLvl] of Object.entries(entry.reqs)) {
        if (Skills.level(sk) < reqLvl)
          return false;
      }
      return true;
    }
    if (entry.skill && entry.req)
      return Skills.level(entry.skill) >= entry.req;
    return true;
  },

  isWearingCombatItem(entry) {
    if (!entry)
      return false;
    const eq = Equipment.items();
    if (eq.some((i) => i && (i.id === entry.id || lcName(i.name) === lcName(entry.name))))
      return true;
    return Equipment.contains(entry.name);
  },

  ownsCombatItem(entry) {
    if (!entry)
      return false;
    if (this.isWearingCombatItem(entry))
      return true;
    if (invCountById(entry.id) > 0 || !!Inventory.first(entry.name))
      return true;
    if (Bank.isOpen())
      return Math.max(bankCount(entry.id), bankCount(entry.name)) > (this.fleetStock?.get(entry.id) ?? 0); // not what is kept for the others
    return (this.bankStock.get(entry.id) ?? 0) > 0;
  },

  combatSlotCandidates(slot, style = "melee") {
    if (style === "magic")
      return COMBAT_MAGIC_SLOTS[slot] ?? [];
    const meleeList = COMBAT_MELEE_SLOTS[slot] ?? [];
    if (style === "ranged") {
      const rangedList = COMBAT_RANGED_SLOTS[slot] ?? [];
      return rangedList.length ? [...rangedList, ...meleeList] : meleeList;
    }
    return meleeList;
  },

  combatGearSlotOrder(style = "melee") {
    if (style === "magic")
      return ["weapon", "body", "legs", "helm", "hands", "amulet"];
    return style === "ranged"
      ? ["weapon", "body", "legs", "hands", "helm", "shield", "amulet"]
      : ["weapon", "body", "legs", "helm", "shield", "amulet"];
  },

  // Best wearable item per gear slot that we own (equipped, in pack, or banked).
  // For style === "ranged" (Cannon / Ranged), prefers best Ranged d'hide/leather per slot and falls back to melee tank armor!
  bestGearFor(slot, style = "melee") {
    const list = this.combatSlotCandidates(slot, style);
    for (const e of list) {
      if (!this.canWearCombatItem(e) || this.isUnwearable?.(e.id))
        continue;
      if (this.ownsCombatItem(e))
        return e;
    }
    return null;
  },

  combatGearBracketSig(style = "melee") {
    const atk = stepBracket(Skills.level("attack"), [1, 5, 10, 20, 30, 40, 60]);
    const def = stepBracket(Skills.level("defence"), [1, 5, 10, 20, 30, 40, 60]);
    const rng = style === "ranged" ? stepBracket(Skills.level("ranged"), [1, 20, 40, 50, 60, 70]) : 0;
    const mag = style === "magic" ? stepBracket(Skills.level("magic"), [1, 20, 40, 50, 60, 70]) : 0;
    return `${style}:${atk}:${def}:${rng}:${mag}`;
  },

  // Skill-scoped just-in-time combat NPC shop planner: only called while actively gearing for a combat task!
  // Finds the single highest-priority strictly better wearable combat upgrade available from a reachable NPC shop right now.
  planCombatShopUpgrade(style = "melee", skipSlots = null, reserve = this.settings.num("coinReserve", 2000)) {
    if (this.mustAskQm?.())
      return null; // he sees what each bot can wear
    const skip = skipSlots instanceof Set ? skipSlots : new Set(skipSlots ?? []);
    const totalCoins = Math.max(this.coins, (Bank.isOpen() ? bankCount(995) : (this.cachedBankOnly.get(995) ?? 0)) + invCoins());
    const spendable = Math.max(0, totalCoins - reserve);
    const shopOrder = ["weapon", "body", "legs", "helm", "shield"];

    for (const slot of shopOrder) {
      if (skip.has(slot))
        continue;
      const owned = this.bestGearFor(slot, style);
      const ownedIsRanged = !!(owned && style === "ranged" && (COMBAT_RANGED_SLOTS[slot] ?? []).some((r) => r.id === owned.id));
      const ownedTier = owned?.tier ?? 0;

      // For ranged body/legs, check ranged shop armor (Studded body/chaps) first unless already wearing higher-tier d'hide
      const searchLists = [];
      if (style === "ranged" && (COMBAT_RANGED_SLOTS[slot]?.length ?? 0) > 0) {
        if (!ownedIsRanged || ownedTier < 5)
          searchLists.push({ list: COMBAT_RANGED_SLOTS[slot], minTier: ownedIsRanged ? ownedTier : 0 });
      }
      if (!ownedIsRanged) {
        searchLists.push({ list: COMBAT_MELEE_SLOTS[slot] ?? [], minTier: ownedTier });
      }

      for (const { list, minTier } of searchLists) {
        for (const cand of list) {
          if (cand.tier <= minTier)
            break;
          if (!this.canWearCombatItem(cand))
            continue;
          if (!this.shopFirst(cand.id))
            continue;
          const shop = this.resolveShopSource(cand.id);
          if (!shop)
            continue;
          const estCost = (shop.approxCost ?? cand.cost ?? 100) + 50;
          // Always allow buying a starter weapon if completely unarmed/holding pickaxe, otherwise respect coinReserve!
          const canAfford = (slot === "weapon" && ownedTier === 0)
            ? totalCoins >= estCost
            : spendable >= estCost;
          if (!canAfford)
            continue;
          return { ...cand, slot, shop, estCost };
        }
      }
    }
    return null;
  },

  hasCombatGearUpgradeAvailable(style = "melee", skipSlots = null) {
    const skip = skipSlots instanceof Set ? skipSlots : new Set(skipSlots ?? []);
    for (const slot of this.combatGearSlotOrder(style)) {
      if (skip.has(slot))
        continue;
      const best = this.bestGearFor(slot, style);
      if (best && !this.isWearingCombatItem(best))
        return true;
    }
    return !!this.planCombatShopUpgrade(style, skip);
  },

  // Unified open-bank combat gearing helper used by combatBank, pvmCampBank, cannonBank & runTalismanHuntJob.
  // 1) Refreshes bank snapshot, 2) checks for skill-scoped NPC shop combat upgrades, 3) withdraws best wearable set per slot.
  async prepareCombatGearAtBank(opts = {}) {
    const style = opts.style ?? "melee";
    const skip = opts.skipSlots instanceof Set ? opts.skipSlots : new Set(opts.skipSlots ?? []);
    const allowShop = opts.allowShop !== false;

    this.captureOpenBankSnapshot();
    if (allowShop) {
      const shopUpgrade = this.planCombatShopUpgrade(style, skip);
      if (shopUpgrade)
        return { toWear: [], shopUpgrade };
    }

    const toWear = [];
    let pickedWeapon = null;
    for (const slot of this.combatGearSlotOrder(style)) {
      if (skip.has(slot))
        continue;
      if (slot === "shield" && pickedWeapon?.twoHanded)
        continue;
      const best = this.bestGearFor(slot, style);
      if (slot === "weapon")
        pickedWeapon = best;
      if (!best || this.isWearingCombatItem(best))
        continue;
      const inPack = invCountById(best.id) > 0 || !!Inventory.first(best.name);
      if (inPack || ((bankCount(best.id) > 0 || bankCount(best.name) > 0) && (await safeWithdrawById(best.id, 1) || await safeWithdrawByName(best.name, 1))))
        toWear.push(best);
    }
    return { toWear, shopUpgrade: null };
  },

  async equipGearList(toWear, contextLabel = "combat") {
    if (!Array.isArray(toWear) || toWear.length === 0)
      return 0;
    let equipped = 0;
    for (const entry of toWear) {
      const nm = typeof entry === "string" ? entry : entry?.name;
      const id = typeof entry === "object" ? entry?.id : null;
      if (!nm)
        continue;
      let ok = false;
      try {
        ok = await Equipment.equip(nm);
      } catch (err) { rethrowStop(err); this.recordError("combatCannon:equipGearList", err); }
      if (!ok) {
        const invItem = Inventory.items().find((i) => i && ((id && i.id === id) || lcName(i.name) === lcName(nm)));
        if (invItem) {
          for (const op of ["Wield", "Wear", "Equip"]) {
            try {
              if (await invItem.interact(op)) {
                ok = true;
                break;
              }
            } catch (err) { rethrowStop(err); this.recordError?.("combatCannon:equipBestCombatLoadout", err); }
          }
        }
      }
      if (ok) {
        const worn = () => this.isWearingCombatItem({ id, name: nm });
        await Execution.delayUntil(worn, 2400); // the click alone proves nothing
        if (!worn())
          continue;
        equipped++;
        this.log(`${contextLabel}: wearing ${nm}`);
      }
    }
    return equipped;
  },

  // Pre-gearing check before launching combat delegates (e.g. JiveDragons) so they never enter wearing a pickaxe or wrong armor!
  async ensureDelegateCombatGear(style = "melee", opts = {}) {
    const skip = opts.skipSlots instanceof Set ? opts.skipSlots : new Set(opts.skipSlots ?? []);
    const forceIds = Array.isArray(opts.forceIds) ? opts.forceIds : [];
    const needWear = this.combatGearSlotOrder(style).some((slot) => {
      if (skip.has(slot))
        return false;
      const best = this.bestGearFor(slot, style);
      return !!(best && !this.isWearingCombatItem(best));
    }) || forceIds.some((id) => {
      const eq = Equipment.items();
      return !eq.some((i) => i && i.id === id) && (this.bankStock.get(id) ?? 0) > 0;
    });
    if (!needWear)
      return true;
    if (!await this.walkToNearestBank())
      return false;
    if (!await this.openBankReady())
      return false;
    await safeDepositAllExcept([]);
    const { toWear } = await this.prepareCombatGearAtBank({ style, skipSlots: skip, allowShop: false });
    for (const id of forceIds) {
      const eq = Equipment.items();
      if (!eq.some((i) => i && i.id === id) && bankCount(id) > 0 && await safeWithdrawById(id, 1))
        toWear.push({ id, name: this.idNames.get(id) ?? Inventory.items().find((i) => i && i.id === id)?.name ?? "" });
    }
    await this.closeBankAndSync();
    const left = await this.wearAndCheck(toWear, opts.label ?? "delegate combat");
    return !left.some((e) => forceIds.includes(e.id) || COMBAT_MELEE_SLOTS.weapon.some((w) => w.id === e.id));
  },

  // Ask the hub (via the shopping list) for the best melee upgrade we can afford. Never more than 40% of our coins.
  requestGear() {
    if (!this.isHubTradeEnabled() || !this.canTravelTo(TRADING_HUB_TILE))
      return;
    let budget = Math.floor(this.spendableCoins() * 0.4);
    let added = 0;
    for (const slot of ["weapon", "body", "legs", "helm", "shield"]) {
      const owned = this.bestGearFor(slot);
      const ownedTier = owned?.tier ?? 0;
      for (const e of COMBAT_MELEE_SLOTS[slot] ?? []) {
        if (e.tier <= ownedTier)
          break;
        if (!this.canWearCombatItem(e))
          continue;
        const price = this.referencePrice(e.id) ?? e.cost * 3;
        if (price > budget)
          continue;
        if (Date.now() - (this.gearAsked.get(e.id) ?? 0) < 3 * 3600000)
          break;
        this.gearAsked.set(e.id, Date.now());
        this.extraWanted.set(e.id, 1);
        budget -= price;
        added++;
        this.log(`gear upgrade wanted: ${e.name} (~${n(price)}gp) to replace ${owned ? owned.name : "nothing"}`);
        break;
      }
    }
    if (added)
      this.needsReaudit = true;
  },

  startCombatTraining(tier, extra = {}) {
    const xp = this.combatXp(extra);
    this.mode = "combat";
    this.activeJob = { type: "combat", phase: "bank", tier, startedAt: Date.now(), tries: 0, walkTries: 0, idle: 0, styleAt: 0, xp0: xp, lastXp: xp, lastXpAt: Date.now(), noXpRounds: 0, ...extra };
  },

  combatXp(job) {
    return !job.style || job.style === "melee" ? this.meleeXp() : Skills.xp(job.style);
  },

  // Runes, or bow and arrows, for Magic and Ranged training. False when they have run out.
  async takeTrainingKit(job) {
    if (!job.style || job.style === "melee")
      return true;
    const kit = this.trainingKit(job.style);
    for (const { id, qty } of kit.items)
      await safeWithdrawById(id, Math.min(qty, Math.max(0, bankCount(id) - (this.fleetStock?.get(id) ?? 0)))); // the rest is for the other bots
    job.spell = kit.spell;
    job.arrowId = job.style === "ranged" ? kit.items[1].id : null;
    job.wear = job.style === "ranged" ? kit.items.map(({ id }) => ({ id, name: itemName(id) })) : [];
    return kit.items.every(({ id }) => invCountById(id) > 0 || Equipment.items().some((i) => i?.id === id));
  },

  async combatBank(job) {
    const tier = job.tier;
    if (await this.walkOffForQm(job))
      return;
    this.status = `banking near ${tier.name}`;
    const usePrepBank = !!(tier.zanaris && tier.prepBank && !isZanarisTile(localTile()));
    const bankCoord = usePrepBank ? tier.prepBank : tier.bank;
    const tierBank = bankCoord ? { name: `${tier.name} bank`, tile: new Tile(bankCoord.x, bankCoord.z, bankCoord.level) } : null;
    const resolvedBank = (tierBank && this.isValid2004BankTile(tierBank.tile, tierBank) && this.canTravelTo(tierBank.tile)) ? tierBank : this.resolveNearestBank();
    this.activeBankInfo = resolvedBank;
    const bankTile = resolvedBank.tile;
    if (!isWithinTile(bankTile, 5)) {
      if (++job.walkTries > 15) {
        this.log(`combat: could not reach ${resolvedBank.name} - resetting combat job`);
        this.noteGivenUp?.("cannot get to the bank");
        this.endCombatJob(job);
        return;
      }
      if (!await this.safeWalkNear(bankTile, 3, resolvedBank.name)) {
        this.noteGivenUp?.("cannot get to the bank", { times: 3 });
        this.endCombatJob(job);
      }
      return;
    }
    if (!await this.openBankReady()) {
      job.tries++;
      return;
    }
    await safeDepositAllExcept([]);
    if (job.questGoal && this.questGoalReached(job.questGoal)) {
      await this.closeBankAndSync();
      this.endCombatJob(job, `ready for ${job.questGoal.quest}`);
      return;
    }
    const style = job.style ?? "melee";
    const ranged = style === "ranged";
    const magic = style === "magic";
    if (magic) {
      await Bank.close();
      await shedMetalArmour({ armour: [] });
      if (!await this.openBankReady()) {
        job.tries++;
        return;
      }
      await safeDepositAllExcept([]);
    }
    const { toWear, shopUpgrade } = magic
      ? await this.prepareCombatGearAtBank({ style: "magic", allowShop: false })
      : await this.prepareCombatGearAtBank({ style: ranged ? "ranged" : "melee", allowShop: style === "melee", skipSlots: ranged ? ["weapon", "shield"] : [] });
    if (shopUpgrade) {
      await Bank.close();
      this.syncLiveStockFromCache();
      if (this.startSkillShopJob(shopUpgrade.id, 1, "combat", `combat ${shopUpgrade.slot} upgrade (${shopUpgrade.name})`))
        return;
    }
    if (tier.food) {
      await this.withdrawCombatPotions(style, { poisonous: !!tier.poisonous, usePrayer: (tier.maxHit ?? 0) >= 6, minFreeSlots: 12 });
      await this.withdrawFood(Math.min(20, Math.max(0, invFree() - 1)), { monsterMaxHit: tier.maxHit ?? 0 });
    }
    if (tier.zanaris && !isZanarisTile(localTile()) && !Equipment.contains("Dramen staff") && invCountById(DRAMEN_STAFF_ID) < 1) {
      job.staffBanked = false;
      if (bankCount(DRAMEN_STAFF_ID) < 1) {
        await this.closeBankAndSync();
        this.endCombatJob(job, "combat: the Dramen staff is gone - training somewhere else than Zanaris");
        return;
      }
      if (!await safeWithdrawById(DRAMEN_STAFF_ID, 1)) {
        job.tries++;
        return;
      }
    }
    const supplied = await this.takeTrainingKit(job);
    await this.closeBankAndSync();
    if (!supplied) {
      this.endCombatJob(job, `combat: out of supplies for ${job.style} training`);
      return;
    }
    const left = await this.wearAndCheck([...toWear, ...(job.wear ?? [])], "combat");
    job.gearBracketSig = this.combatGearBracketSig(style);
    if (left.length > 0 && !job.style && (job.gearTries = (job.gearTries ?? 0) + 1) <= 3)
      return; // back to the bank for the next best
    job.gearTries = 0;
    job.kitSeen = false;
    const gap = this.fightKitGap(job);
    if (gap) {
      if (/food$/.test(gap) && this.foodCount() < 8) {
        this.log(`combat: ${gap} - back to a food run`);
        this.endCombatJob(job);
      } else {
        this.restSkill(this.fightSkill(job), gap);
      }
      return;
    }
    job.phase = "walk";
    job.walkTries = 0;
    job.styleAt = 0;
  },

  // What rests when the gear for this fight can't be had. A camp is chosen for its loot, whatever the style: all fights.
  fightSkill(job) {
    return !job?.style || job.style === "melee" || job.campKey ? "combat" : job.style;
  },

  trainingKitHeld(job) {
    if (job.style === "magic") {
      if (job.spell) {
        const free = typeof this.freeRunesHeld === "function" ? this.freeRunesHeld() : new Set();
        const spell = STRIKE_SPELLS.find((s) => s.name === job.spell);
        if (spell)
          return spell.runes.every(([id, per]) => free.has(id) || invCountById(id) >= per);
      }
      return this.trainingKit("magic").items.every(({ id }) => invCountById(id) > 0);
    }
    return invCountById(job.arrowId) > 0 || Equipment.items().some((i) => i?.id === job.arrowId);
  },

  isLootCoolingDown(g, now = Date.now()) {
    const map = this._lootCooldown;
    if (!map || !g)
      return false;
    const entry = map.get(lootEntityKey(g));
    return !!entry && entry.until > now;
  },

  noteLootUnreachable(g, now = Date.now()) {
    if (!g)
      return;
    const map = this._lootCooldown ??= new Map();
    const key = lootEntityKey(g);
    const prev = map.get(key);
    const fails = (prev && prev.until > 0 && prev.until <= now ? 0 : prev?.fails ?? 0) + 1;
    // Retry once immediately on next tick; after 2 consecutive misses, cool down for 30s.
    map.set(key, { fails, until: fails >= 2 ? now + 30000 : 0 });
  },

  clearLootCooldown(g) {
    if (this._lootCooldown && g)
      this._lootCooldown.delete(lootEntityKey(g));
  },

  combatLoot(job) {
    const allowSet = new Set((job.tier.loot ?? []).map(lcName));
    const items = GroundItems.query()
      .withinOf(job.tier.anchor, job.tier.radius + 2)
      .results();
    return pickBestLoot(items, {
      allowSet,
      ammoId: job.arrowId ?? null,
      questGoal: !!job.questGoal,
      isClue: (id, name) => !!this.isClueLikeItem?.(id, name),
      origin: localTile(),
      skip: (g) => !!this.isLootCoolingDown?.(g)
    });
  },

  combatTarget(job) {
    const t = job.tier;
    const alive = (npc) => npc.valid() && !(npc.health === 0 && npc.snap?.totalHealth > 0);
    return pickFightTarget(() => Npcs.query().name(t.target).withinOf(t.anchor, t.radius), alive);
  },

  async runCombatJob() {
    const job = this.activeJob;
    if (!job)
      return;
    if (job.tries > 8) {
      this.log("combat: could not get going after several tries - resetting combat job");
      this.endCombatJob(job);
      return;
    }
    const tier = job.tier;
    switch (job.phase) {
      case "bank":
        await this.combatBank(job);
        return;
      case "walk": {
        if (tier.zanaris && !isZanarisTile(localTile())) {
          const step = await this.enterZanaris();
          if (step === "no staff")
            job.phase = "bank"; // which ends the job if there is none either
          else if (step === "failed")
            job.tries++;
          return;
        }
        // Re-equip best melee weapon once inside Zanaris after entering with Dramen staff
        if (tier.zanaris && isZanarisTile(localTile()) && Equipment.contains("Dramen staff")) {
          const bestWep = this.bestGearFor("weapon", "melee");
          if (bestWep && invCountById(bestWep.id) > 0) {
            await Equipment.equip(bestWep.name);
            await Execution.delayTicks(1);
          }
        }
        // Who dies loses the staff, so it goes into the bank first. The ladder out does not ask for it.
        if (tier.zanaris && !job.staffBanked && isZanarisTile(localTile()) && invCountById(DRAMEN_STAFF_ID) > 0) {
          job.staffBanked = true;
          job.phase = "bank";
          return;
        }
        this.status = `walking to ${tier.name}`;
        const anchor = new Tile(tier.anchor.x, tier.anchor.z, tier.anchor.level);
        if (!isWithinTile(anchor, tier.radius)) {
          if (++job.walkTries > 15) {
            this.log(`combat: could not reach ${tier.name} - resetting combat job`);
            this.noteGivenUp?.("cannot get there");
            this.endCombatJob(job);
            return;
          }
          if (!await this.safeWalkNear(anchor, 3, tier.name)) {
            this.noteGivenUp?.("cannot get there", { times: 3 });
            this.endCombatJob(job);
          }
          return;
        }
        job.phase = "fight";
        job.idle = 0;
        job.lastXpAt = Date.now();
        return;
      }
      case "fight":
        await this.combatFight(job);
        return;
      default:
        if (job.goalHit)
          this.completeSkillGoal(job.goalHit, "combat");
        this.endCombatJob(job, `combat session over: +${n(this.combatXp(job) - job.xp0)} ${job.style ?? "melee"} xp`);
    }
  },

  async combatFight(job) {
    const tier = job.tier;
    if (await this.turnsBackFromFight(job))
      return;
    const anchor = new Tile(tier.anchor.x, tier.anchor.z, tier.anchor.level);
    const now = Date.now();
    const trainsStyle = !job.questGoal && this.fightSkill(job) !== "combat";
    if (job.questGoal) {
      if (this.questGoalReached(job.questGoal)) {
        this.log(`trained enough for ${job.questGoal.quest}`);
        job.phase = "finish";
        return;
      }
    } else {
      const goalHit = trainsStyle ? this.checkJobSkillGoal(job, job.style, false) : this.checkJobSkillGoal(job, job.meleeStyle || null, true);
      if (goalHit)
        job.goalHit = goalHit;
      if (job.goalHit) {
        job.phase = "finish";
        return;
      }
    }
    const upgradedTier = job.questGoal ? this.questTrainingTier(job.style, job.questGoal.food) : trainsStyle ? this.styleTrainingTier(job.style) : this.combatTier();
    if (upgradedTier && (!trainsStyle || upgradedTier.minAvg > tier.minAvg) && upgradedTier !== tier && (!upgradedTier.food || this.foodCount() >= 8)) {
      this.log(`combat tier upgrade: ${tier.name} -> ${upgradedTier.name} (continuing toward ${this.formatJobGoalTag(job).trim() || "goal"})`);
      job.tier = upgradedTier;
      job.phase = "bank";
      job.walkTries = 0;
      return;
    }
    const melee = !job.style || job.style === "melee";
    if (!Game.inCombat() && melee) {
      const curGearSig = this.combatGearBracketSig("melee");
      if (job.gearBracketSig && curGearSig !== job.gearBracketSig) {
        job.gearBracketSig = curGearSig;
        if (this.hasCombatGearUpgradeAvailable("melee")) {
          this.log("combat: unlocked higher weapon/armor tier — returning to bank to re-gear");
          job.phase = "bank";
          job.walkTries = 0;
          return;
        }
      }
    }
    if (!isWithinTile(anchor, tier.radius + 12)) {
      job.phase = "walk";
      return;
    }

    // XP watch: no melee xp for 3 minutes means something is wrong with this spot.
    const xp = this.combatXp(job);
    if (xp !== job.lastXp) {
      job.lastXp = xp;
      job.lastXpAt = now;
      job.noXpRounds = 0;
    } else if (now - job.lastXpAt > 180000) {
      job.noXpRounds++;
      job.lastXpAt = now;
      this.log(`combat: no xp for 3 min at ${tier.name} (round ${job.noXpRounds})`);
      if (job.noXpRounds >= 3) {
        this.endCombatJob(job, "combat: still no xp - resetting combat job");
        return;
      }
      job.phase = "walk";
      return;
    }

    // HP: dynamic threshold from monster maxHit & poison; emergency teleport out if low & out of food.
    const hp = Skills.hpFraction();
    const maxHit = tier.maxHit ?? 0;
    const eatAt = typeof this.dynamicEatThreshold === "function"
      ? this.dynamicEatThreshold({ maxHit, poison: Date.now() < (this.poisonedUntil ?? 0) })
      : this.settings.num("eatBelowPercent", 60) / 100;
    if (Game.inCombat())
      await this.manageCombatPrayer(tier.attackStyle ?? "melee", { maxHit });
    else if (typeof Prayer?.clear === "function" && this.settings?.bool?.("useProtectionPrayers", false))
      await Prayer.clear();
    if (hp < eatAt) {
      if (await this.smartCombatEat(tier.name))
        return;
      if (tier.food && hp < 0.4) {
        await this.emergencyRetreat(job, tier.name, { bankTile: tier.bank, maxHit });
        this.log("combat: out of food - going to the bank");
        job.phase = "bank";
        job.walkTries = 0;
        return;
      }
      if (!tier.food && tier.freeHealNpc && hp < 0.55 && !Game.inCombat()) {
        const healer = Npcs.query().name(tier.freeHealNpc).action("Talk-to").within(10).nearest();
        if (healer) {
          this.status = `healing at ${tier.freeHealNpc} (${tier.name})`;
          await interactReachable(healer, ["Talk-to"], { bot: this, walkTimeoutMs: 6000 });
          await Execution.delayUntil(() => ChatDialog.isOpen(), 3500);
          await driveChatDialog(/heal|hurt|yes|please/i, { maxSteps: 6, requireOpen: true });
          return;
        }
      }
      if (!tier.food && hp < 0.3 && !Game.inCombat()) {
        this.status = "resting to regain HP";
        await Execution.delayTicks(5);
        return;
      }
    }

    // Keep the combat style right (it resets on login and weapon changes).
    if (melee && now - job.styleAt > 20000) {
      job.styleAt = now;
      try {
        Game.setCombatStyle(this.resolveEffectiveMeleeStyle());
      } catch (err) { this.recordError("combatCannon:combatFight", err); }
    } else if (job.style === "ranged" && now - job.styleAt > 20000) {
      job.styleAt = now;
      try {
        const rapid = Game.combatStyles?.()?.find((s) => /rapid/i.test(s?.label ?? ""));
        if (rapid && typeof Game.setCombatMode === "function")
          Game.setCombatMode(rapid.mode);
      } catch (err) { this.recordError("combatCannon:combatFight:rangedStyle", err); }
    }

    if (!Game.inCombat()) {
      const bones = Inventory.items().find((i) => /^(big )?bones$/i.test(i.name ?? ""));
      if (bones) {
        this.status = `burying ${bones.name}`;
        await bones.interact("Bury");
        await Execution.delayTicks(2);
        return;
      }
      const picked = this.combatLoot(job);
      const loot = picked?.item ?? null;
      const lootScore = picked?.score ?? 0;
      const stackOk = loot && (typeof loot.id === "number"
        ? isStackableItemId(loot.id)
        : /\brune$|\barrow|\bbolt|^coins$/i.test(lcName(loot.name)));
      const mergesStack = !!loot && stackOk && (typeof loot.id === "number" ? invCountById(loot.id) > 0 : Inventory.items().some((i) => lcName(i?.name) === lcName(loot.name)));
      if (loot && (!invFull() || mergesStack)) {
        const before = typeof loot.id === "number" ? invCountById(loot.id) : Inventory.items().length;
        this.status = `picking up ${loot.name}`;
        const ok = await loot.interact("Take");
        await Execution.delayTicks(2);
        const after = typeof loot.id === "number" ? invCountById(loot.id) : Inventory.items().length;
        if (ok && after > before)
          this.clearLootCooldown?.(loot);
        else
          this.noteLootUnreachable?.(loot);
        return;
      }
      if (invFull()) {
        if (loot && lootScore >= 55) {
          const food = typeof this.worstHeldFood === "function" ? this.worstHeldFood() : null;
          if (food) {
            this.status = `eating ${food.name} for loot slot (${loot.name})`;
            await food.interact("Eat");
            await Execution.delayTicks(2);
            return;
          }
        }
        this.log("combat: pack is full - banking");
        job.phase = "bank";
        job.walkTries = 0;
        return;
      }
    }

    if (!melee && !this.trainingKitHeld(job)) {
      this.log(`combat: ${job.style === "magic" ? "runes" : "arrows"} used up - going to the bank`);
      job.phase = "bank";
      job.walkTries = 0;
      return;
    }
    if (job.style === "ranged" && invCountById(job.arrowId) > 0 && !Equipment.items().some((i) => i?.id === job.arrowId)) {
      await this.equipGearList([{ id: job.arrowId, name: itemName(job.arrowId) }], "fight"); // the quiver is empty, but some were picked up
    }
    if (this.leaveFightForQm(job))
      return;
    if (job.style === "magic") {
      const prey = this.combatTarget(job);
      if (prey) {
        if (!await this.readyToStrike(job))
          return;
        if (!prey.targetsMe() && !inReach(prey.tile())) {
          await openBlockingDoor(prey.tile(), { bot: this }); // the next look decides, with the door open or held back
          return;
        }
        this.status = `casting ${job.spell} on ${tier.target}`;
        const xpBefore = Skills.xp("magic");
        await Game.castOnNpc(job.spell, prey);
        await Execution.delayUntil(() => Skills.xp("magic") > xpBefore, 4000);
        await Execution.delayTicks(3);
        return;
      }
    }

    if (Game.inCombat()) {
      if (melee)
        await this.tryArmCombatSpecial(tier.name);
      await this.maybeDrinkCombatPotions(job);
      this.status = `fighting ${tier.target} (${tier.name})`;
      job.idle = 0;
      await Execution.delayTicks(2);
      return;
    }
    const target = this.combatTarget(job);
    if (!target) {
      this.status = `waiting for a ${tier.target} to spawn`;
      if (++job.idle > 30) {
        job.phase = "walk";
        job.idle = 0;
      }
      await Execution.delayTicks(3);
      return;
    }
    if (!await this.readyToStrike(job))
      return;
    this.status = `attacking ${tier.target}`;
    job.idle = 0;
    if (await interactReachable(target, ["Attack"], { bot: this, allowWalk: melee, forceInteract: !melee && target.targetsMe(), walkTimeoutMs: 8000 })) {
      job.doorFails = 0;
      await Execution.delayUntil(() => Game.inCombat() || !target.valid(), 4000);
    } else {
      job.doorFails = (job.doorFails ?? 0) + 1;
      if (job.doorFails >= 4) {
        job.doorFails = 0;
        job.phase = "walk";
      }
      await Execution.delayTicks(2);
    }
  },

  endCombatJob(job, reason) {
    if (reason)
      this.log(reason);
    if (job?.questGoal)
      this.focus = null; // or ordinary melee training would carry on past the level the quest needs
    this.activeJob = null;
    this.clearLockedTask();
    this.needsReaudit = true;
  },

  // ---- Training spots that kill the bot ------------------------------------------------------------------
  // The name under which deaths at the present training spot are counted, or "". Quests and hunts on order count their own.
  fightSpotKey() {
    if (this.delegate)
      return this.delegate.canonicalName === "JiveDragons" ? "JiveDragons" : "";
    const job = this.activeJob;
    if (job?.hunt)
      return "";
    return job?.type === "combat" ? job.tier?.name ?? ""
      : job?.type === "pvm_camp" ? this.campSpotKey(job.campKey, job.subSpot)
        : job?.type === "cannon" ? `cannon: ${job.spot?.label}`
          : job?.type === "talisman_hunt" ? `talismans: ${job.spot?.label}` : "";
  },

  campSpotKey(campKey, subSpot = null) {
    return `camp: ${subSpot || campKey}`;
  },

  isFightSpotBlocked(key) {
    return Date.now() < (this.fightBlocks?.get(key) ?? 0) || !!this.isPlaceAvoided?.(key);
  },

  noteFightSpotDeath(key, now = Date.now()) {
    if (!key)
      return;
    const all = this.combat.spotDeaths ??= new Map();
    const times = [...(all.get(key) ?? []).filter((t) => now - t < SPOT_DEATHS_MS), now];
    all.set(key, times);
    if (times.length < SPOT_DEATHS_MAX)
      return;
    all.delete(key);
    (this.fightBlocks ??= new Map()).set(key, now + SPOT_BLOCK_MS);
    this.log(`died ${times.length} times in ${SPOT_DEATHS_MS / 60000} min at "${key}" - training somewhere else for ${SPOT_BLOCK_MS / 3600000} hours (check gear and food)`, "warn");
    this.saveState?.(true);
  },

  onDeath() {
    const spotKey = this.fightSpotKey(); // before the delegate and the job are gone
    // Cleanly abort any active delegate, mesh transfer, bank sync, Quartermaster session, or open trade on death!
    if (this.delegate) {
      try { this.stopBuiltin("player died"); } catch (err) { this.recordError("combatCannon:onDeath", err); }
    }
    if (this.meshTransfer) {
      const tx = this.meshTransfer;
      if (tx.confirmed)
        this.markLedgerUncertain?.(tx);
      if (tx.peerId)
        this.sendMeshPacket("TX_CANCEL", { to: tx.peerId, txId: tx.txId, reason: "player_died" });
      this.meshTransfer = null;
    }
    if (this.mesh?.pendingBankSync) {
      const sync = this.mesh.pendingBankSync;
      this.mesh.lastHandledSyncId = sync.syncId;
      this.sendMeshPacket("QM_AUDIT_DONE", { to: sync.qmPeerId, syncId: sync.syncId, status: "player_died" });
      this.mesh.pendingBankSync = null;
    }
    if (this.qmSession) {
      const qm = this.qmSession;
      if (qm.pingPending?.peerId)
        this.sendMeshPacket("TX_CANCEL", { to: qm.pingPending.peerId, txId: qm.pingPending.txId, reason: "qm_died" });
      if (qm.enRoutePeer?.peerId)
        this.sendMeshPacket("TX_CANCEL", { to: qm.enRoutePeer.peerId, txId: qm.enRoutePeer.txId, reason: "qm_died" });
      this.clearQmDirective();
      this.qmSession = null;
    }
    try {
      if (Trade.active())
        Promise.resolve(Trade.decline()).catch((err) => this.recordError("combatCannon:onDeath:tradeDecline", err));
    } catch (err) { this.recordError("combatCannon:onDeath", err); }
    const now = Date.now();
    this.combat.deaths = this.combat.deaths.filter((t) => now - t < 30 * 60000);
    this.combat.deaths.push(now);
    this.log(`DIED (${this.combat.deaths.length} in the last 30 min) - re-gearing from the bank`);
    this.poisonedUntil = 0;
    this.noteFightSpotDeath(spotKey, now);
    this.noteQuestDeath();
    if (this.activeJob?.hunt)
      this.noteHuntDeath();
    if (this.activeJob?.type === "pickpocket" && this.activeJob.target)
      this.blockCoinSpot(this.activeJob.target.label, "died there");
    if (this.isCannonOut()) {
      const t = this.cannon.tile;
      this.cannon.trip = { needsFood: true }; // stepCannonReturn takes it from here
      this.log(`the cannon is still out${t ? ` at ${t.x}, ${t.z}` : ""} - food first, then back for it`);
    }
    this.cannon.spill = null;
    this.activeJob = null;
    this.activeDeal = null;
    this.pendingOrder = null;
    this.forceBankAudit = true;
    this.needsReaudit = true;
    this.mode = "audit";
    this.status = "died - checking nearest bank";
  },

  cannonSpotInfo() {
    const raw = String(this.settings.str("cannonSpot", "mossgiants_varrock") ?? "").trim().toLowerCase();
    if (CANNON_SPOTS[raw])
      return { key: raw, ...CANNON_SPOTS[raw] };
    const m = /^(-?\d+)\s*,\s*(-?\d+)(?:\s*,\s*(\d+))?$/.exec(raw);
    if (m)
      return { key: `custom:${m[1]},${m[2]}`, label: `custom ${m[1]},${m[2]}`, tile: new Tile(Number(m[1]), Number(m[2]), Number(m[3] ?? 0)), custom: true, multiway: true };
    return null;
  },

  isCannonSpotAllowed(spot) {
    return !!(spot && (spot.multiway === true || spot.caged === true || spot.custom === true));
  },

  // Everything the cannon needs is in the bank/pack, the quest is done, and the spot is reachable & multi-combat (or caged).
  cannonReady() {
    if (!this.settings.bool("useCannon", false))
      return false;
    const spot = this.cannonSpotInfo();
    if (!isQuestComplete(this.questMap.get("dwarf cannon")) || !spot || !this.isCannonSpotAllowed(spot))
      return false;
    if (spot.reqQuest && !isQuestComplete(this.questMap.get(normQuest(spot.reqQuest))))
      return false;
    if (!this.canTravelTo(spot.tile) || this.isFightSpotBlocked(`cannon: ${spot.label}`))
      return false;
    const have = (id) => this.bankStock.get(id) ?? 0;
    const missingParts = CANNON.parts.filter((p) => have(p.id) < 1);
    const needBalls = have(CANNON.ball.id) < 100;
    if (!this.isCannonOut() && !(this.cannon?.placedAt > 0) && (missingParts.length > 0 || needBalls) && this.mustAskQm?.(null)) {
      for (const p of missingParts) {
        if (!this.isAskPending?.(p.id))
          this.askQm?.(p.id, 1, "cannon set");
      }
      if (needBalls && !this.isAskPending?.(CANNON.ball.id))
        this.askQm?.(CANNON.ball.id, 500, "cannonballs");
    }
    return missingParts.length === 0 && !needBalls;
  },

  onCannonStop() {
    if (this.isCannonOut()) {
      const t = this.cannon.tile;
      this.log(`WARNING: stopping while cannon is placed${t ? ` at ${t.x}, ${t.z}` : ""} — will recall on restart`);
      this.saveState?.(true);
    }
  },

  hearCannon(text, now) {
    const c = this.cannon;
    let m = /you load the cannon with (\d+) cannonballs?/i.exec(text);
    if (m)
      c.msg.load = { n: Number(m[1]), at: now };
    if (/already full of ammo/i.test(text))
      c.msg.full = now;
    if (/cannon is out of ammo/i.test(text))
      c.msg.out = now;
    if (/you place the cannon base/i.test(text))
      c.msg.base = now;
    if (/you add the stand/i.test(text))
      c.msg.stand = now;
    if (/you add the barrels/i.test(text))
      c.msg.barrels = now;
    if (/you add the furnace/i.test(text))
      c.msg.furnace = now;
    if (/you pick up the cannon/i.test(text))
      c.msg.pickup = now;
    if (/cannon has (decayed|been destroyed)/i.test(text))
      c.msg.gone = now;
    if (/(isn't|is not) your cannon|cannot construct more than one|isn't enough space|won't be happy|can't set up a cannon|too dank|not permitted to set up/i.test(text))
      c.msg.refused = { text, at: now };
  },

  cannonPartsHeld() {
    return CANNON.parts.map((p) => invCountById(p.id));
  },

  findCannonLoc(name, near = 6) {
    try {
      let q = Locs.query().name(name).within(near);
      if (this.cannon.tile)
        q = Locs.query().name(name).withinOf(this.cannon.tile, 3);
      return q.nearest();
    } catch {
      return null;
    }
  },

  // Estimated cannonballs left in the cannon, from the last load message and the learned burn rate.
  cannonAmmoLeft() {
    const c = this.cannon;
    if (!c.ammoAt)
      return 0;
    const burn = c.burn ?? CANNON.guessBurnPerSec;
    return Math.max(0, c.ammo - burn * (Date.now() - c.ammoAt) / 1000);
  },

  // Put coins/food aside, take the cannon, balls, optional prayer potions and food out of the bank.
  async cannonBank(job) {
    this.status = "banking for the cannon";
    const prefBank = job.spot?.bank ? { name: `${job.spot.label} bank`, tile: job.spot.bank } : null;
    if (!await this.walkToNearestBank(prefBank))
      return;
    if (!await this.openBankReady())
      return;
    await safeDepositAllExcept([]);
    const { toWear, shopUpgrade } = await this.prepareCombatGearAtBank({ style: "ranged", allowShop: true });
    if (shopUpgrade) {
      await Bank.close();
      this.syncLiveStockFromCache();
      if (this.startSkillShopJob(shopUpgrade.id, 1, "ranged", `ranged/cannon ${shopUpgrade.slot} upgrade (${shopUpgrade.name})`))
        return;
    }
    for (const part of CANNON.parts) {
      if (bankCount(part.name) < 1 || !await safeWithdrawByName(part.name, 1)) {
        this.log(`cannon: ${part.name} is missing - cannon session ended`);
        await this.closeBankAndSync();
        if (isQuestComplete(this.questMap?.get("dwarf cannon")))
          job.phase = "reclaim";
        else
          this.endCannonJob(job);
        return;
      }
    }
    const balls = bankCount(CANNON.ball.name);
    if (balls < 30) {
      this.log("cannon: fewer than 30 cannonballs in the bank - cannon session ended");
      await this.closeBankAndSync();
      this.endCannonJob(job);
      return;
    }
    await safeWithdrawByName(CANNON.ball.name, Math.min(balls, 500));
    if (job.spot?.prayMelee)
      await this.withdrawCombatPotions("ranged", { usePrayer: true, minFreeSlots: 10 });
    await this.withdrawFood(Math.min(12, Math.max(0, invFree() - 1)), { perItemCap: 10, monsterMaxHit: job.spot?.prayMelee ? 8 : 5 });
    await this.closeBankAndSync();
    await this.wearAndCheck(toWear, "cannon"); // the cannon does the fighting: a piece less is no reason to stay
    job.gearBracketSig = this.combatGearBracketSig("ranged");
    if (job.spot?.key)
      this.meshClaimSpot?.(`cannon:${job.spot.key}`);
    this.cannon.tile = null;
    this.cannon.ammo = 0;
    this.cannon.ammoAt = 0;
    this.cannon.warned20 = false;
    job.phase = "walk";
  },

  // Set the cannon up part by part. Returns true when the full cannon stands.
  async cannonBuild(job) {
    const c = this.cannon;
    if (Game.inCombat()) {
      if (job.spot?.prayMelee)
        await this.manageCombatPrayer?.("melee", { force: true });
      else
        return false;
    }
    const held = this.cannonPartsHeld();
    this.status = "setting up the cannon";

    if (held[0] > 0) {
      const base = Inventory.items().find((i) => i.id === CANNON.parts[0].id);
      const here = localTile(); // the cannon stands on this tile, the bot then moves two tiles off
      c.msg.refused = null;
      c.msg.base = 0;
      await base.interact("Set-up");
      await Execution.delayUntil(() => c.msg.base > 0 || c.msg.refused || invCountById(CANNON.parts[0].id) === 0, 7000);
      if (c.msg.refused) {
        this.log(`cannon: cannot set up here (${c.msg.refused.text}) - moving a few tiles`);
        job.tries++;
        if (here && job.tries <= 4)
          await this.safeWalkNear(new Tile(here.x + (job.tries % 2 ? 4 : -4), here.z + (job.tries > 2 ? 4 : -4), here.level ?? 0), 1, "cannon offset");
        return false;
      }
      if (!c.msg.base && invCountById(CANNON.parts[0].id) > 0) {
        job.tries++;
        return false;
      }
      c.placedAt = Date.now();
      c.warned20 = false;
      c.world = typeof Game.world === "function" ? Game.world() : (c.world ?? null);
      c.trip = null;
      c.tile = here ? new Tile(here.x, here.z, here.level ?? 0) : null;
      this.saveState(true); // a restart must not forget it
      return false;
    }

    const steps = [
      { idx: 1, locs: ["Cannon base"], flag: "stand" },
      { idx: 2, locs: ["Cannon stand"], flag: "barrels" },
      { idx: 3, locs: ["Cannon barrels", "Cannon stand", "Cannon base"], flag: "furnace" }
    ];
    for (const step of steps) {
      if (held[step.idx] > 0) {
        const part = Inventory.items().find((i) => i.id === CANNON.parts[step.idx].id);
        let target = null;
        for (const locName of step.locs) {
          target = this.findCannonLoc(locName, 5);
          if (target)
            break;
        }
        if (!target) {
          this.log(`cannon: no '${step.locs[0]}' next to me to add the ${CANNON.parts[step.idx].name} to`);
          job.tries++;
          await Execution.delayTicks(2);
          return false;
        }
        c.msg[step.flag] = 0;
        await part.useOn(target);
        await Execution.delayUntil(() => c.msg[step.flag] > 0 || invCountById(CANNON.parts[step.idx].id) === 0, 5000);
        return false;
      }
    }
    return !!this.findCannonLoc(CANNON.fullLoc, 5);
  },

  async cannonLoad(job) {
    const c = this.cannon;
    const loc = this.findCannonLoc(CANNON.fullLoc, 6);
    const ball = Inventory.items().find((i) => i.id === CANNON.ball.id);
    if (!loc || !ball)
      return false;
    const packBefore = invCountById(CANNON.ball.id);
    const estBefore = this.cannonAmmoLeft();
    c.msg.load = null;
    c.msg.full = 0;
    await ball.useOn(loc);
    await Execution.delayUntil(() => c.msg.load || c.msg.full, 4000);
    const now = Date.now();
    if (c.msg.full) {
      // Full means 30 balls; measure the burn rate from the last full load.
      this.learnBurn(CANNON.maxAmmo, now);
      c.ammo = CANNON.maxAmmo;
      c.ammoAt = now;
      return true;
    }
    if (!c.msg.load)
      return false;
    const nLoaded = c.msg.load.n;
    if (packBefore > nLoaded) {
      // The load filled it to the brim, so what was left before is exactly 30 - nLoaded.
      const left = CANNON.maxAmmo - nLoaded;
      this.learnBurn(left, now);
      c.ammo = CANNON.maxAmmo;
    } else {
      c.ammo = Math.min(CANNON.maxAmmo, estBefore + nLoaded);
    }
    c.ammoAt = now;
    this.log(`cannon loaded +${nLoaded} (about ${Math.round(c.ammo)}/${CANNON.maxAmmo}, ${invCountById(CANNON.ball.id)} left in pack)`);
    return true;
  },

  // Compare what was left against what we expected to learn shots per second.
  learnBurn(leftNow, now) {
    const c = this.cannon;
    if (!c.ammoAt || !c.loadedFull)
      return void (c.loadedFull = true);
    const dt = (now - c.ammoAt) / 1000;
    const fired = c.ammo - leftNow;
    if (dt > 20 && fired >= 0) {
      const rate = fired / dt;
      c.burn = c.burn === null ? rate : c.burn * 0.5 + rate * 0.5;
    }
  },

  async cannonFire() {
    const loc = this.findCannonLoc(CANNON.fullLoc, 6);
    if (!loc)
      return false;
    await loc.interact("Fire");
    await Execution.delayTicks(2);
    return true;
  },

  async cannonPickup(job) {
    const c = this.cannon;
    const loc = this.findCannonLoc(CANNON.fullLoc, 8) ?? this.findCannonLoc("Cannon barrels", 8) ?? this.findCannonLoc("Cannon stand", 8) ?? this.findCannonLoc("Cannon base", 8);
    if (!loc) {
      return true;
    }
    if (!await this.makeCannonRoom())
      return false;
    c.msg.pickup = 0;
    const mayFall = !this.isCannonEmpty() && invCountById(CANNON.ball.id) < 1;
    const before = this.ballPiles();
    await loc.interact("Pick-up");
    await Execution.delayUntil(() => c.msg.pickup > 0 || this.cannonPartsHeld().every((n) => n > 0), 5000);
    if (this.cannonState() === "back") {
      const tile = localTile();
      if (tile && mayFall && invFree() < 1 && invCountById(CANNON.ball.id) < 1) { // they fall where the bot stands
        const now = Date.now();
        c.spill = { tile, before: before.filter((p) => sameTile(p.tile, tile)).map((p) => p.count), lookUntil: now + SPILL_LOOK_MS, until: now + SPILL_MS };
      }
      c.placedAt = 0;
      c.tile = null;
      c.ammo = 0;
      c.ammoAt = 0;
      this.saveState(true);
    }
    return this.cannonPartsHeld().every((n) => n > 0);
  },

  // ---- The cannon always comes back ----
  // Where it is: "back" in the pack, "gone" for good, or still "out".
  cannonState(now = Date.now()) {
    const c = this.cannon;
    if (c.msg?.pickup > c.placedAt || this.cannonPartsHeld().every((n) => n > 0))
      return "back";
    return c.msg?.gone > c.placedAt || now - c.placedAt >= CANNON_GONE_MS ? "gone" : "out";
  },

  // From the saved state: a cannon left standing when the script ended. stepCannonReturn goes back for it.
  recallCannon({ placedAt, tile, world, trip }, now = Date.now()) {
    if (this.cannon.placedAt > 0 || !(placedAt > 0) || placedAt > now || now - placedAt >= CANNON_GONE_MS)
      return;
    this.cannon.placedAt = placedAt;
    if (world != null)
      this.cannon.world = world;
    if (trip && typeof trip === "object")
      this.cannon.trip = { ...trip };
    this.cannon.tile = Number.isFinite(tile?.x) && Number.isFinite(tile?.z) ? new Tile(tile.x, tile.z, tile.level ?? 0) : null;
    this.log(`a cannon was still out when the script ended${this.cannon.tile ? `, at ${tile.x}, ${tile.z}` : ""}${world != null ? ` (world ${world})` : ""}`);
  },

  // By the server's own word, since the last load.
  isCannonEmpty() {
    const c = this.cannon;
    return c.msg?.out > Math.max(c.placedAt, c.ammoAt ?? 0);
  },

  isCannonOut() {
    return (this.cannon?.placedAt ?? 0) > 0 && this.cannonState() === "out";
  },

  // Returns true, and says so once, when there is nothing left to go back for.
  settleCannon() {
    const c = this.cannon;
    if (this.isCannonOut())
      return false;
    if (c.placedAt > 0)
      this.log(this.cannonState() === "back" ? "cannon: it is back in the pack" : "cannon: it decayed or was destroyed - see the Dwarf Cannon engineer (Nulodion) for a replacement");
    this.cannonLeft = null;
    const wasOut = c.placedAt > 0;
    Object.assign(c, { placedAt: 0, tile: null, trip: null, ammo: 0, ammoAt: 0 });
    if (wasOut)
      this.saveState(true);
    return true;
  },

  // ---- Cannonballs that did not fit ----
  ballPiles() {
    return GroundItems.query().where((g) => g.id === CANNON.ball.id).results().map((g) => ({ item: g, tile: g.tile(), count: g.count ?? 1 }));
  },

  // The pile on the spill's own tile that is new or has grown since before the pickup, or null. `count` is what was added.
  spilledBalls({ tile, before }) {
    const old = [...before];
    const fresh = this.ballPiles().filter((p) => {
      const i = sameTile(p.tile, tile) ? old.indexOf(p.count) : -1;
      if (i >= 0)
        old.splice(i, 1);
      return i < 0 && sameTile(p.tile, tile);
    }).sort((a, b) => b.count - a.count)[0];
    return fresh ? { item: fresh.item, count: fresh.count - Math.max(0, ...old.filter((n) => n < fresh.count)) } : null;
  },

  // One item the balls are worth more than. Never gear, tools, quest items, stacks, or anything without a known price.
  spareItem(worth) {
    const price = (i) => (BONE_IDS.includes(i.id) ? 0 : MARKET_BASELINE[i.id] ?? Infinity);
    return Inventory.items().filter((i) => {
      const ops = i.actions() ?? [];
      return i.id !== COINS_ID && !i.noted && (i.count ?? 1) === 1 && ops.includes("Drop") && !ops.some((op) => /^(wear|wield|equip)$/i.test(op ?? ""))
        && !TOOL_NAME_RE.test(lcName(i.name)) && !this.questReserved?.has(i.id) && price(i) < worth;
    }).sort((a, b) => price(a) - price(b))[0] ?? null;
  },

  // The cannon is in the pack, its balls are on the ground. Returns true once they are held or can't be had any more.
  async takeSpilledBalls() {
    const c = this.cannon;
    const spill = c.spill;
    if (!spill)
      return true;
    const over = (text) => {
      if (spill.seen) // otherwise nothing fell
        this.log(text);
      c.spill = this.cannonLeft = null;
      return true;
    };
    const lost = `WARNING: cannonballs left on the ground at ${spill.tile.x}, ${spill.tile.z}`;
    if (Date.now() >= spill.until)
      return over(`${lost} - no room for them in time`);
    if (Skills.hpFraction() < 0.3)
      return over(`${lost} - too dangerous to stay`);
    this.wd.at = Date.now();
    noteAlive();
    this.status = spill.seen ? "picking up the cannonballs" : "looking for cannonballs on the ground";
    if (spill.noRoom)
      this.cannonLeft = { why: "pick up", what: "cannonballs", tile: { x: spill.tile.x, z: spill.tile.z } };
    if (!isWithinTile(spill.tile, 6)) {
      await this.safeWalkNear(spill.tile, 1, "the cannonballs");
      await Execution.delayTicks(1);
      return false;
    }
    if (!this.spilledBalls(spill)) {
      spill.misses = (spill.misses ?? 0) + 1;
      if (spill.seen ? spill.misses >= 3 : Date.now() >= spill.lookUntil)
        return over(`${lost} - they are gone`);
      await Execution.delayTicks(1);
      return false;
    }
    spill.seen = true;
    spill.misses = 0;
    const roomy = await this.makeCannonRoom();
    const pile = this.spilledBalls(spill); // still there? Nothing else is dropped for it otherwise
    if (!pile)
      return false;
    if (!roomy) {
      const free = invFree();
      const spare = spill.noRoom ? null : this.spareItem((MARKET_BASELINE[CANNON.ball.id] ?? 0) * pile.count);
      if (spare) {
        this.log(`cannon: dropping ${spare.name} for ${pile.count} cannonballs`);
        await spare.interact("Drop");
        await Execution.delayUntil(() => invFree() > free, 2400);
      }
      if (invFree() <= free) {
        spill.noRoom = true;
        await this.refitForCannon(spill, spill.tile);
        return false;
      }
    }
    const held = invCountById(CANNON.ball.id);
    await pile.item.interact("Take");
    await Execution.delayUntil(() => invCountById(CANNON.ball.id) > held, 3000);
    const got = invCountById(CANNON.ball.id) - held;
    return got > 0 ? over(`cannon: picked up ${got} cannonballs from the ground`) : false;
  },

  // Whatever ended the cannon's own job - a death, the watchdog - the bot goes back for it before anything else.
  stepCannonReturn() {
    const c = this.cannon;
    if (!(c.placedAt > 0 || c.spill) || (this.settleCannon() && !c.spill) || this.skipTarget())
      return false;
    const tile = c.spill?.tile ?? c.tile ?? this.cannonSpotInfo()?.tile ?? null;
    this.activeJob = { type: "cannon", phase: "return", spot: { label: "the cannon", tile }, startedAt: Date.now(), tries: 0, beforeAudit: true };
    this.mode = "cannon";
    this.status = this.cannon.trip?.needsFood ? "food first, then back for the cannon" : "going back for the cannon";
    return true;
  },

  // The player gets to see it, and the bot goes on trying: the server takes the cannon away in the end.
  cannonTrouble(why, tile) {
    if (this.cannonLeft?.why !== why)
      this.log(`WARNING: can't ${why} the cannon${tile ? ` (${tile.x}, ${tile.z})` : ""} - still trying, please help if you can. The server removes it 25 minutes after placing`);
    this.cannonLeft = { why, tile: tile ? { x: tile.x, z: tile.z } : null };
  },

  // One step on the way back to the cannon. Returns true once it is in the pack or gone for good.
  async recoverCannon(status = "going back for the cannon") {
    const c = this.cannon;
    if (this.settleCannon())
      return this.takeSpilledBalls();
    this.wd.at = Date.now(); // the watchdog would drop the job; what goes wrong here is shown by cannonTrouble
    noteAlive();
    this.status = status;
    const trip = c.trip ??= {};
    const spot = c.tile ?? this.activeJob?.spot?.tile ?? null;
    const hp = Skills.hpFraction();
    if (hp < this.settings.num("eatBelowPercent", 60) / 100 && (trip.badBites ?? 0) < 3) {
      const had = this.foodInPack();
      if (await this.smartCombatEat("cannon")) {
        trip.badBites = this.foodInPack() < had || Skills.hpFraction() > hp ? 0 : (trip.badBites ?? 0) + 1;
        return false;
      }
    }
    if (trip.needsFood || hp < 0.3) { // dying here would cost more than the cannon
      await this.refitForCannon(trip, spot);
      return false;
    }
    if (spot && !isWithinTile(spot, 4)) {
      const from = localTile();
      await this.safeWalkNear(spot, 2, "the cannon");
      await Execution.delayTicks(1);
      trip.badWalks = isWithinTile(from, 3) ? (trip.badWalks ?? 0) + 1 : 0;
      if (trip.badWalks >= 5)
        this.cannonTrouble("reach", spot);
      return false;
    }
    trip.badWalks = 0;
    const nothingThere = await this.cannonPickup(this.activeJob);
    await Execution.delayTicks(1);
    if (this.settleCannon())
      return !c.spill;
    if (!nothingThere && !this.hasCannonRoom()) {
      await this.refitForCannon(trip, spot);
      return false;
    }
    trip.misses = (trip.misses ?? 0) + 1;
    if (trip.misses >= CANNON_LOOKS) {
      this.cannonTrouble(nothingThere ? "find" : "pick up", spot);
      await Execution.delayTicks(10);
    }
    return false;
  },

  // The one rule for the room it needs: four parts, and a slot for the balls that may be in it. The server puts balls that
  // don't fit on the ground, so without a way to a bank (`tight`) the four slots do.
  hasCannonRoom() {
    const c = this.cannon;
    if (c.spill) // the cannon is in the pack, only the balls are missing
      return invFree() > 0 || invCountById(CANNON.ball.id) > 0;
    const slots = this.isCannonEmpty() || c.trip?.tight || invCountById(CANNON.ball.id) > 0 ? 4 : 5;
    return invFree() + this.cannonPartsHeld().filter((n) => n > 0).length >= slots;
  },

  // Food is dropped, never anything else, and only as much as the cannon needs.
  async makeCannonRoom() {
    let dropped = 0;
    while (!this.hasCannonRoom()) {
      const food = this.heldFood();
      const free = invFree();
      if (!food)
        break;
      this.status = `dropping ${food.name} to make room for the cannon`;
      await food.interact("Drop");
      await Execution.delayUntil(() => invFree() > free, 2400);
      if (invFree() <= free)
        break;
      dropped++;
    }
    if (dropped)
      this.log(`cannon: dropped ${dropped} food to make room for it`);
    return this.hasCannonRoom();
  },

  // Something to eat and room in the pack, from the bank with the shortest way to the cannon. Without food it goes on after
  // a while: the cannon does not wait.
  async refitForCannon(trip, spot) {
    if (await this.walkToNearestBank(this.bankOnTheWay(localTile(), spot)) && await this.openBankReady()) {
      await safeDepositAllExcept([...this.keepNamesInPack(), ...CANNON.parts.map((p) => p.name)]);
      await this.withdrawFood(Math.min(10, invFree() - 5));
      await this.closeBankAndSync();
      Object.assign(trip, { needsFood: false, badBites: 0, badTrips: 0 });
      trip.tight = !this.hasCannonRoom(); // no more room to be had
    } else {
      trip.badTrips = (trip.badTrips ?? 0) + 1;
      if (trip.badTrips >= 5 && trip !== this.cannon.spill) {
        this.cannonTrouble("reach", spot);
        trip.needsFood = false;
        trip.tight = true;
      }
    }
    await Execution.delayTicks(5);
  },

  // The usable bank with the shortest way from here over it to there. Null leaves the choice to walkToNearestBank.
  bankOnTheWay(from, to) {
    if (!from || !to)
      return null;
    const way = (b) => bankWalkTiles(from, b.tile) + bankWalkTiles(to, b.tile);
    return BANKS_2004_LIST.filter((b) => this.isBankLocationUsable(b) && this.canTravelTo(b.tile) && !this.isBankRouteHeld(b.tile))
      .sort((a, b) => way(a) - way(b))[0] ?? null;
  },

  endCannonJob(job) {
    try { Game.setAutoRetaliate?.(true); } catch (err) { this.recordError("combatCannon:endCannonJob:autoRetaliate", err); }
    if (!this.settleCannon() || this.cannon.spill) { // never without it, or its balls
      job.phase = "return";
      return;
    }
    this.activeJob = null;
    this.clearLockedTask();
    this.needsReaudit = true;
    this.mode = this.isHubTradeEnabled() ? "listen" : "waiting";
  },

  async runCannonJob() {
    const job = this.activeJob;
    if (!job)
      return;
    const c = this.cannon;
    const rangedGoalHit = this.checkJobSkillGoal(job, "ranged");
    if (rangedGoalHit)
      job.goalHit = rangedGoalHit;
    const sessionOver = !!job.goalHit;

    if (job.tries > 6 && ["build", "load", "fire"].includes(job.phase)) {
      this.log("cannon: could not set it up after several tries - resetting cannon job");
      job.phase = "finish";
    }

    switch (job.phase) {
      case "bank":
        await this.cannonBank(job);
        return;

      case "walk":
        this.status = `walking to ${job.spot.label}`;
        if (!isWithinTile(job.spot.tile, 4)) {
          if (!await this.safeWalkNear(job.spot.tile, 2, job.spot.label)) {
            this.endCannonJob(job);
          }
          return;
        }
        job.phase = "build";
        return;

      case "build": {
        if (await this.cannonBuild(job)) {
          job.phase = "load";
          this.log(`cannon: built at ${c.tile ? `${c.tile.x}, ${c.tile.z}` : "?"}`);
        }
        return;
      }

      case "load":
        if (await this.cannonLoad(job))
          job.phase = "fire";
        else
          job.tries++;
        return;

      case "fire":
        if (await this.cannonFire()) {
          c.xp = Skills.xp("ranged");
          c.xpAt = Date.now();
          job.phase = job.spot?.safeSpot ? "retreat" : "run";
          this.log("cannon: firing");
        } else {
          job.tries++;
        }
        return;

      case "retreat": {
        const safe = job.spot?.safeSpot;
        if (!safe) {
          job.phase = "run";
          return;
        }
        try { Game.setAutoRetaliate?.(false); } catch (err) { this.recordError("combatCannon:retreat:autoRetaliate", err); }
        this.status = "retreating to cannon safe-spot";
        if (!isWithinTile(safe, 0)) {
          await this.safeWalkNear(safe, 0, "cannon safe-spot");
          if (!isWithinTile(safe, 0))
            return;
        }
        job.phase = "run";
        return;
      }

      case "refill": {
        const target = c.tile ?? job.spot?.tile;
        if (job.spot?.prayMelee)
          await this.manageCombatPrayer?.("melee", { force: true });
        this.status = "refilling cannon";
        if (target && !isWithinTile(target, 2)) {
          await this.safeWalkNear(target, 1, "cannon refill");
          return;
        }
        const outNow = c.msg.out > c.ammoAt;
        const left = this.cannonAmmoLeft();
        if (await this.cannonLoad(job) && (outNow || left <= 1))
          await this.cannonFire();
        job.phase = job.spot?.safeSpot ? "retreat" : "run";
        return;
      }

      case "reclaim": {
        this.status = "reclaiming cannon parts from Nulodion";
        const hasAllParts = () => CANNON.parts.every((p) => invCountById(p.id) > 0 || (this.bankStock?.get(p.id) ?? 0) > 0);
        if (hasAllParts()) {
          job.phase = "bank";
          return;
        }
        if (!isWithinTile(CANNON_NULODION_TILE, 8)) {
          if ((job.walkTries = (job.walkTries ?? 0) + 1) > 12 || !await this.safeWalkNear(CANNON_NULODION_TILE, 3, "Nulodion")) {
            this.log("cannon reclaim: could not reach Nulodion - ending cannon job");
            this.endCannonJob(job);
          }
          return;
        }
        const npc = Npcs.query().name("Nulodion").within(10).nearest();
        if (!npc) {
          await openBlockingDoor(new Tile(3015, 3453, 0), { bot: this });
          job.reclaimTries = (job.reclaimTries ?? 0) + 1;
          await Execution.delayTicks(2);
          return;
        }
        if (await interactReachable(npc, ["Talk-to"], { bot: this, walkTimeoutMs: 6000 })) {
          await Execution.delayUntil(() => ChatDialog.isOpen(), 3500);
          await driveChatDialog(/^i've lost my cannon/i, { maxSteps: 8, requireOpen: true });
        }
        if (hasAllParts()) {
          this.log("cannon reclaim: replacement parts received from Nulodion");
          job.phase = "bank";
        } else if ((job.reclaimTries = (job.reclaimTries ?? 0) + 1) > 6) {
          this.log("cannon reclaim: Nulodion did not replace missing parts - ending cannon job");
          this.endCannonJob(job);
        }
        return;
      }

      case "run": {
        if (c.msg.gone && c.msg.gone > c.placedAt) {
          const hasAllParts = CANNON.parts.every((p) => invCountById(p.id) > 0 || (this.bankStock?.get(p.id) ?? 0) > 0);
          const canReclaim = isQuestComplete(this.questMap?.get("dwarf cannon")) && !hasAllParts;
          this.settleCannon();
          if (canReclaim) {
            job.walkTries = 0;
            job.reclaimTries = 0;
            job.phase = "reclaim";
          } else {
            job.phase = "finish";
          }
          return;
        }
        if (!c.warned20 && c.placedAt > 0 && Date.now() - c.placedAt >= (CANNON.warnMs ?? CANNON_WARN_MS)) {
          c.warned20 = true;
          this.log("WARNING: cannon has been placed for 20+ minutes — approaching 25-minute decay limit");
        }
        // On a safe-spot, drop Protect from Melee while no monster stands cardinally beside us; grab high-value drops when safe.
        if (job.spot?.safeSpot) {
          const here = localTile();
          const threatened = here ? Npcs.query().within(2).results().some((npc) => besideUs(here, npc)) : false;
          if (!threatened && Prayer?.clear && this.settings?.bool?.("useProtectionPrayers", false))
            await Prayer.clear();
          if (!threatened && !invFull()) {
            const ground = GroundItems.query().withinOf(job.spot.tile, 6).results();
            const picked = pickBestLoot(ground, {
              allowSet: new Set(),
              isClue: (id, name) => !!this.isClueLikeItem?.(id, name),
              origin: here,
              skip: (g) => !!this.isLootCoolingDown?.(g)
            });
            if (picked && picked.score >= 55) {
              const targetItem = picked.item;
              const before = typeof targetItem.id === "number" ? invCountById(targetItem.id) : 0;
              const lt = typeof targetItem.tile === "function" ? targetItem.tile() : targetItem.tile;
              const dist = here && lt ? Math.max(Math.abs(here.x - lt.x), Math.abs(here.z - lt.z)) : 2;
              this.status = `safe-looting ${targetItem.name}`;
              const ok = await targetItem.interact("Take");
              await Execution.delayTicks(Math.max(2, Math.min(8, Math.ceil(dist))));
              const got = typeof targetItem.id === "number" ? invCountById(targetItem.id) > before : !!ok;
              if (got)
                this.clearLootCooldown?.(targetItem);
              else
                this.noteLootUnreachable?.(targetItem);
              job.phase = "retreat";
              return;
            }
          }
        }
        // HP: eat from the pack; with no food left, fast-pickup if safe enough or emergency-retreat and recall later.
        const hp = Skills.hpFraction();
        const eatAt = this.settings.num("eatBelowPercent", 60) / 100;
        if (hp < eatAt) {
          if (await this.smartCombatEat("cannon"))
            return;
          if (hp < 0.35) {
            this.cannon.trip = { ...(this.cannon.trip ?? {}), needsFood: true };
            this.saveState?.(true);
            await this.emergencyRetreat(job, "cannon", { maxHit: 6 });
            this.log("cannon: critical HP & out of food - emergency retreat, will return for cannon");
            job.phase = "return";
            return;
          }
          await this.manageCombatPrayer("melee", { force: true });
          this.log("cannon: out of food - picking the cannon up");
          job.phase = "pickup";
          job.next = "finish";
          return;
        }
        const left = this.cannonAmmoLeft();
        const balls = invCountById(CANNON.ball.id);
        const outNow = c.msg.out > c.ammoAt;
        this.status = `cannon firing (~${Math.round(left)} balls left, ${balls} in pack)`;

        if (outNow || left <= 8 || Date.now() - c.ammoAt > 90000) {
          if (balls > 0) {
            if (job.spot?.safeSpot) {
              job.phase = "refill";
              return;
            }
            if (await this.cannonLoad(job) && (outNow || left <= 1))
              await this.cannonFire();
            return;
          }
          if (outNow || left < 1) {
            this.log("cannon: out of cannonballs");
            job.phase = "pickup";
            job.next = "finish";
            return;
          }
        }

        // Make sure it is really firing: Ranged XP should keep rising while monsters are around.
        const xp = Skills.xp("ranged");
        if (xp > c.xp) {
          c.xp = xp;
          c.xpAt = Date.now();
          c.noXpRounds = 0;
        } else if (Date.now() - c.xpAt > 60000) {
          c.xpAt = Date.now();
          c.noXpRounds++;
          this.log(`cannon: no Ranged xp for a minute (round ${c.noXpRounds}) - pressing Fire again`);
          await this.cannonFire();
          if (c.noXpRounds >= 5) {
            this.log("cannon: still no xp - nothing in range here. Picking up and skipping this spot");
            job.phase = "pickup";
            job.next = "finish";
          }
          return;
        }

        if (sessionOver || Date.now() - c.placedAt > CANNON.lifeMs) {
          job.phase = "pickup";
          job.next = sessionOver ? "finish" : "build";
          this.log(job.goalHit ? `cannon: reached Ranged ${job.goalHit.reason} - packing up cannon safely` : (sessionOver ? "cannon: session over - packing up" : "cannon: nearing its 25 minute limit - picking up and setting it down again"));
        }
        await Execution.delayTicks(2);
        return;
      }

      case "pickup":
        this.status = "picking up the cannon";
        if (await this.cannonPickup(job)) {
          if (this.isCannonOut() || this.cannon.spill) { // not in sight, or balls on the ground
            job.phase = "return";
            return;
          }
          job.phase = job.next ?? "finish";
          job.next = null;
          if (job.phase === "build")
            job.tries = 0;
        } else if (++job.tries > 6 || !this.hasCannonRoom()) {
          job.phase = "return"; // it makes room, at a bank if need be
        }
        return;

      case "return":
        if (await this.recoverCannon())
          job.phase = "finish";
        return;

      case "finish":
      default:
        if (await this.cannonPickup(job) !== true) {
          job.phase = "return";
          return;
        }
        if (job.goalHit)
          this.completeSkillGoal(job.goalHit, "cannon");
        this.endCannonJob(job);
    }
  }

  // ---- What the bot will do next (for the on-screen panel) ---------------------------------------
};
