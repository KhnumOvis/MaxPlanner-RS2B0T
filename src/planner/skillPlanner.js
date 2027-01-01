// src/planner/skillPlanner.js: Pure Milestone-or-Level Engine, Zero Session Timers, Task Lock & QM Suspend/Resume
import { Equipment, Skills } from "@rs2b0t/api";
import { isBrimhavenArenaTile, isZanarisTile, localTile, planarDist } from "../core/abiHelpers.js";
import { fmtXp } from "../core/persistence.js";
import { DEFAULT_RATES, MELEE_SKILLS } from "../data/combat.js";
import { COINS_ID, GAUNTLETS, MAX_XP, itemName, lcName, n } from "../data/items.js";
import { isQuestComplete, normQuest } from "../data/quests.js";
import { ANVIL_PRODUCTS, ANVIL_TIERS, ENCHANT_SPELLS, JEWELRY_RECIPES, RECIPES, SMELT_RECIPES, SUPERHEAT_SPELL, TAN_RECIPES } from "../data/recipes.js";
import { ANVIL_SPOTS, BARBARIAN_AGILITY, BRIMHAVEN_AGILITY, COOK_SPOTS, ESSENCE_TELEPORTERS, FURNACE_SPOTS, GATHER_SKILL, GATHER_SOURCES, GNOME_AGILITY, PRAYER_FARM_SPOTS, RC_ALTARS, SPIN_WHEELS, TALISMAN_HUNT_SPOTS, TANNER_VENDORS, TELEPORT_JEWELRY, WILDERNESS_AGILITY } from "../data/world.js";
import { levelForXp, xpForLevel, SKILLS } from "./engine.js";
import { skillGoalMethods } from "./skills/milestones.js";
import { skillPreferenceMethods } from "./skills/preferences.js";
import { taskManagerMethods } from "./skills/taskManager.js";
import { blendObservedRates, computeTelemetryRates, createTelemetryStore, evaluateCrossSkillPipelines, evaluateJewelryReserve, evaluateRuneDemand, findSupersededAlchCandidates, pickRangedMagicCampSpot, planCombatPotionLoadout, recordTelemetrySample, routeMeshSpecialization, shouldPreferRingOfForging } from "./synergyPipelines.js";

var CROSS_SKILL_OUTPUT_IDS = new Set([2357, 1615, 1601, 1603, 1605, 1607, 1637, 1639, 1641, 1643, 1645, 1656, 1675, 1677, 1679, 1681, 1683, 1694, 1696, 1698, 1700, 1702, 1777]);

export const skillPlannerMethods = {
  ...skillPreferenceMethods,
  ...skillGoalMethods,
  ...taskManagerMethods,

  resolveClosestSpot(spots) {
    const here = localTile();
    const eligible = spots.filter((s) =>
      this.canTravelTo(s.tile)
      && (!s.reqSkill || Skills.level(s.reqSkill.skill) >= s.reqSkill.level)
      && (!s.reqQuest || isQuestComplete(this.questMap.get(normQuest(s.reqQuest))))
    );
    if (!eligible.length)
      return null;
    const routed = this.filterSpotsByRoute(eligible);
    routed.sort((a, b) => planarDist(here, a.tile) - planarDist(here, b.tile));
    return routed[0];
  },

  resolveTanner() { return this.resolveClosestSpot(TANNER_VENDORS); },
  resolveSpinWheel() { return this.resolveClosestSpot(SPIN_WHEELS); },
  resolveFurnace() { return this.resolveClosestSpot(FURNACE_SPOTS); },
  resolveAnvil() { return this.resolveClosestSpot(ANVIL_SPOTS); },

  canCastEnchantSpell(spell, stockMap = this.usableStockMap(), magicLvl = Skills.level("magic")) {
    if (!spell || magicLvl < spell.level)
      return false;
    // Note: for Lvl-5 Enchant (Water + Earth), only 1 staff can be equipped at once!
    const staffable = spell.runes.filter((ru) => !!ru.staffId);
    let usedStaff = false;
    for (const ru of spell.runes) {
      const haveRunes = (stockMap.get(ru.id) ?? 0) >= ru.qty;
      if (ru.staffId && !usedStaff && (stockMap.get(ru.staffId) ?? 0) >= 1) {
        if (!haveRunes || staffable.length === 1) {
          usedStaff = true;
          continue;
        }
      }
      if (!haveRunes) {
        if (ru.staffId && !usedStaff && (stockMap.get(ru.staffId) ?? 0) >= 1) {
          usedStaff = true;
          continue;
        }
        return false;
      }
    }
    return true;
  },

  // Check whether we can go mine Coal right now (Mining 30+, autoGather + autoMineCoal ON, reachable Coal spot).
  canMineCoalNow() {
    if (this.isSkillDisabled("mining"))
      return null;
    if (Skills.level("mining") < 30)
      return null;
    return this.resolveGatherSource(453);
  },

  // ---- Smithing: Superheat Item Planner (Prioritized Bankstanding Smithing + Magic XP) ---------
  canCastSuperheat(stockMap = this.usableStockMap(), magicLvl = Skills.level("magic")) {
    if (magicLvl < SUPERHEAT_SPELL.level)
      return false;
    if ((stockMap.get(561) ?? 0) < 1)
      return false;
    const hasFireStaff = (this.bankStock.get(1387) ?? 0) >= 1 || Equipment.contains("Staff of fire");
    if (!hasFireStaff && (stockMap.get(554) ?? 0) < 4)
      return false;
    return true;
  },

  pickSuperheatJob() {
    const stockMap = this.usableStockMap();
    const smithLvl = Skills.level("smithing");
    const magicLvl = Skills.level("magic");
    if (!this.canCastSuperheat(stockMap, magicLvl))
      return null;
    const hasGauntlets = (this.bankStock.get(GAUNTLETS) ?? 0) >= 1 || Equipment.contains("Goldsmith gauntlets") || Equipment.contains("Goldsmith gauntlet");
    const hasAnyGems = [1615, 1601, 1603, 1605, 1607, 1631, 1617, 1619, 1621, 1623].some((id) => (stockMap.get(id) ?? 0) > 0);
    const hasAnyMould = [1592, 1595, 1597].some((id) => (stockMap.get(id) ?? 0) > 0);
    const haveCoal = stockMap.get(453) ?? 0;
    const haveIron = stockMap.get(440) ?? 0;
    if (haveIron <= 0)
      this.steelRunActive = false;

    const coalSource = this.canMineCoalNow();
    const maxBatchTrips = 10;

    // If Goldsmith gauntlets are owned and Gold ore is in bank, prioritize Superheating Gold first (112k Smithing + 106k Magic XP/hr)!
    if (hasGauntlets && smithLvl >= 40 && (stockMap.get(444) ?? 0) >= 1) {
      const goldSm = SMELT_RECIPES.find((s) => s.key === "gold");
      if (goldSm) {
        let score = 112000;
        if (hasAnyGems || hasAnyMould)
          score += 20000;
        return { smelt: goldSm, score, needCoal: false, superheat: true };
      }
    }

    for (const sm of SMELT_RECIPES) {
      if (sm.level > smithLvl)
        continue;
      const havePrimary = stockMap.get(sm.primaryOre) ?? 0;
      if (havePrimary < 1)
        continue;

      const hasAllInputs = sm.inputs.every((inp) => (stockMap.get(inp.id) ?? 0) >= inp.qty);
      let score = (sm.equipsGauntlets && hasGauntlets) ? 112000 : Math.round(sm.xp * 1950);
      if (sm.key === "gold" && (hasAnyGems || hasAnyMould))
        score += 20000;

      if (hasAllInputs)
        return { smelt: sm, score, needCoal: false, superheat: true };

      if (sm.coalPerBar > 0 && haveCoal < sm.coalPerBar) {
        if (sm.key === "steel") {
          const shouldMineForSteel = this.steelRunActive;
          if (shouldMineForSteel && coalSource) {
            const totalCoalNeeded = havePrimary * sm.coalPerBar;
            const coalTarget = Math.min(totalCoalNeeded, haveCoal + 27 * maxBatchTrips);
            return { smelt: sm, score, needCoal: true, coalSource, coalTarget, coalDeficit: totalCoalNeeded - haveCoal, superheat: true };
          }
          continue;
        }
        if (coalSource) {
          const totalCoalNeeded = havePrimary * sm.coalPerBar;
          const coalTarget = Math.min(totalCoalNeeded, haveCoal + 27 * maxBatchTrips);
          return { smelt: sm, score, needCoal: true, coalSource, coalTarget, coalDeficit: totalCoalNeeded - haveCoal, superheat: true };
        }
      }
    }
    return null;
  },

  // Pick the highest-tier ore smelting job working strictly top-down:
  // Runite -> Adamantite -> Mithril -> Gold -> Steel (Iron + Coal) -> Silver -> Iron (Iron-only) -> Bronze.
  // Iron & Steel rule:
  //   - If Iron ore AND Coal (>= 2) are in bank -> make Steel bars (and remember we are in a Steel run).
  //   - If Coal runs out for a coal-requiring ore (Rune/Addy/Mithril) or mid-Steel run -> mine more Coal!
  //   - If only Iron ore is in bank (no Coal, not mid-Steel run, alwaysMineCoalForIron OFF) -> make Iron bars.
  pickSmeltJob() {
    const stockMap = this.usableStockMap();
    const smithLvl = Skills.level("smithing");
    const furnace = this.resolveFurnace();
    if (!furnace)
      return null;

    const hasGauntlets = (stockMap.get(GAUNTLETS) ?? 0) >= 1;
    const hasAnyGems = [1615, 1601, 1603, 1605, 1607, 1631, 1617, 1619, 1621, 1623].some((id) => (stockMap.get(id) ?? 0) > 0);
    const hasAnyMould = [1592, 1595, 1597].some((id) => (stockMap.get(id) ?? 0) > 0);
    const hasCosmics = (stockMap.get(564) ?? 0) > 0;
    const haveCoal = stockMap.get(453) ?? 0;
    const haveIron = stockMap.get(440) ?? 0;
    if (haveIron <= 0)
      this.steelRunActive = false;

    const coalSource = this.canMineCoalNow();
    const maxBatchTrips = 10;

    for (const sm of SMELT_RECIPES) {
      if (sm.level > smithLvl)
        continue;
      const havePrimary = stockMap.get(sm.primaryOre) ?? 0;
      if (havePrimary < 1)
        continue;

      const hasAllInputs = sm.inputs.every((inp) => (stockMap.get(inp.id) ?? 0) >= inp.qty);
      let score = (sm.equipsGauntlets && hasGauntlets) ? (sm.gauntletsRate ?? sm.rate) : sm.rate;
      if (sm.key === "gold" && (hasAnyGems || hasAnyMould))
        score += hasCosmics ? 28000 : 14000;

      if (hasAllInputs) {
        return { smelt: sm, furnace, score, needCoal: false };
      }

      // Out of Coal for a coal-consuming ore!
      if (sm.coalPerBar > 0 && haveCoal < sm.coalPerBar) {
        if (sm.key === "steel") {
          // Iron & Steel rule: only mine Coal for Steel if we were mid-Steel run (ran out of Coal) OR alwaysMineCoalForIron is ON.
          // If the bank only has Iron (0 Coal from the start), fall through cleanly to Iron bars!
          const shouldMineForSteel = this.steelRunActive;
          if (shouldMineForSteel && coalSource) {
            const totalCoalNeeded = havePrimary * sm.coalPerBar;
            const coalTarget = Math.min(totalCoalNeeded, haveCoal + 27 * maxBatchTrips);
            return { smelt: sm, furnace, score, needCoal: true, coalSource, coalTarget, coalDeficit: totalCoalNeeded - haveCoal };
          }
          continue;
        }
        // Higher mandatory-coal ores (Runite, Adamantite, Mithril): mine more Coal to finish highest ore first!
        if (coalSource) {
          const totalCoalNeeded = havePrimary * sm.coalPerBar;
          const coalTarget = Math.min(totalCoalNeeded, haveCoal + 27 * maxBatchTrips);
          return { smelt: sm, furnace, score, needCoal: true, coalSource, coalTarget, coalDeficit: totalCoalNeeded - haveCoal };
        }
      }
    }
    return null;
  },

  // Pick the best anvil-smithing job for any metal bars cached in bank (never touches Gold bars 2357).
  pickAnvilJob() {
    const stockMap = this.usableStockMap();
    const smithLvl = Skills.level("smithing");
    const anvil = this.resolveAnvil();
    if (!anvil || !this.hasToolOrFreeSpawn(2347))
      return null;
    for (const tier of ANVIL_TIERS) {
      if (smithLvl < tier.baseLvl)
        continue;
      const bars = stockMap.get(tier.barId) ?? 0;
      if (bars < 1)
        continue;
      const product = ANVIL_PRODUCTS.find((p) => smithLvl >= tier.baseLvl + p.offset && bars >= p.bars)
        ?? ANVIL_PRODUCTS[ANVIL_PRODUCTS.length - 1];
      if (bars >= product.bars)
        return { tier, product, anvil };
    }
    return null;
  },

  ringOfForgingCap() {
    return 5;
  },

  ringOfForgingSlotsLeft(stockMap = this.bankStock) {
    return Math.max(0, this.ringOfForgingCap() - (stockMap.get(2568) ?? 0));
  },

  rubyRingSlotsLeft(stockMap = this.bankStock) {
    return Math.max(0, this.ringOfForgingCap() - ((stockMap.get(2568) ?? 0) + (stockMap.get(1641) ?? 0)));
  },

  countJewelryFamilyStock(familyKey, stockMap = this.bankStock) {
    const fam = TELEPORT_JEWELRY[familyKey];
    if (!fam)
      return 0;
    return fam.ids.reduce((sum, id) => sum + (stockMap.get(id) ?? 0), 0);
  },

  totalGloriesOwned(stockMap = this.bankStock) {
    return (stockMap.get(1704) ?? 0) + this.countJewelryFamilyStock("glory", stockMap);
  },

  // Below 80 Crafting, hard-cap Dragonstone ring (Ring of Wealth) at 1 so extra Dragonstones are saved for Amulets of Glory!
  dragonstoneRingSlotsLeft(stockMap = this.bankStock, craftLvl = Skills.level("crafting")) {
    if (craftLvl >= 80)
      return Infinity;
    return Math.max(0, 1 - ((stockMap.get(2572) ?? 0) + (stockMap.get(1645) ?? 0)));
  },

  // Rev 289 Solo Enchanted Jewelry Priority Targets (Duelling -> RoF -> Games -> Recoil -> RoL -> Glory -> RoW -> Power -> Strength).
  jewelryPriorityQueue(stockMap = this.bankStock, craftLvl = Skills.level("crafting")) {
    const duelingCharged = this.countJewelryFamilyStock("dueling", stockMap);
    const gamesCharged = this.countJewelryFamilyStock("games", stockMap);
    const glories = this.totalGloriesOwned(stockMap);
    const rofOwned = stockMap.get(2568) ?? 0;
    const recoilOwned = stockMap.get(2550) ?? 0;
    const rolOwned = stockMap.get(2570) ?? 0;
    const rowOwned = stockMap.get(2572) ?? 0;
    const powerOwned = stockMap.get(1731) ?? 0;
    const strOwned = stockMap.get(1725) ?? 0;
    const order = this.amuletOrderNeeds(stockMap);

    return [
      ...(order ? [{ key: "diamond_amulet", targetId: 1700, tier: 4, label: "Amulets of power for the others", ...order }] : []),
      // #1 Solo Utility: Ring of Duelling (stock 15 charged)
      {
        key: "emerald_ring", targetId: 1639, tier: 2, label: "Ring of dueling",
        craftNeed: Math.max(0, 15 - (duelingCharged + (stockMap.get(1639) ?? 0))),
        enchantNeed: Math.max(0, 15 - duelingCharged)
      },
      // Urgent first Ring of Forging (up to hard cap 5 later in queue)
      {
        key: "ruby_ring", targetId: 1641, tier: 3, label: "Ring of forging (first)",
        craftNeed: rofOwned < 1 && (stockMap.get(1641) ?? 0) < 1 ? Math.min(1, this.rubyRingSlotsLeft(stockMap)) : 0,
        enchantNeed: rofOwned < 1 ? Math.min(1, this.ringOfForgingSlotsLeft(stockMap)) : 0
      },
      // Games Necklace (stock 5 charged for Burthorpe/Taverley/Troll travel)
      {
        key: "sapphire_necklace", targetId: 1656, tier: 1, label: "Games necklace",
        craftNeed: Math.max(0, 5 - (gamesCharged + (stockMap.get(1656) ?? 0))),
        enchantNeed: Math.max(0, 5 - gamesCharged)
      },
      // Ring of Recoil (stock 3 for quest bosses)
      {
        key: "sapphire_ring", targetId: 1637, tier: 1, label: "Ring of recoil",
        craftNeed: Math.max(0, 3 - (recoilOwned + (stockMap.get(1637) ?? 0))),
        enchantNeed: Math.max(0, 3 - recoilOwned)
      },
      // Ring of Forging stock up to 5
      {
        key: "ruby_ring", targetId: 1641, tier: 3, label: "Ring of forging",
        craftNeed: this.rubyRingSlotsLeft(stockMap),
        enchantNeed: this.ringOfForgingSlotsLeft(stockMap)
      },
      // Ring of Life (stock 2 for safety)
      {
        key: "diamond_ring", targetId: 1643, tier: 4, label: "Ring of life",
        craftNeed: Math.max(0, 2 - (rolOwned + (stockMap.get(1643) ?? 0))),
        enchantNeed: Math.max(0, 2 - rolOwned)
      },
      // Amulet of Glory (stock 6 at Crafting 80+)
      {
        key: "dragonstone_amulet", targetId: 1702, tier: 5, label: "Amulet of glory",
        craftNeed: craftLvl >= 80 ? Math.max(0, 6 - (glories + (stockMap.get(1683) ?? 0) + (stockMap.get(1702) ?? 0))) : 0,
        enchantNeed: Math.max(0, 6 - glories)
      },
      // Ring of Wealth (1 from first Dragonstone below 80 Crafting, or 1 after first Glory at 80+)
      {
        key: "dragonstone_ring", targetId: 1645, tier: 5, label: "Ring of wealth",
        craftNeed: (craftLvl < 80 || glories >= 1) ? Math.max(0, 1 - (rowOwned + (stockMap.get(1645) ?? 0))) : 0,
        enchantNeed: Math.max(0, 1 - rowOwned)
      },
      // Amulet of Power (1 if no Power or Glory owned)
      {
        key: "diamond_amulet", targetId: 1700, tier: 4, label: "Amulet of power",
        craftNeed: (glories < 1 && powerOwned < 1 && (stockMap.get(1681) ?? 0) < 1 && (stockMap.get(1700) ?? 0) < 1) ? 1 : 0,
        enchantNeed: (glories < 1 && powerOwned < 1) ? 1 : 0
      },
      // Amulet of Strength (1 if no Strength, Power, or Glory owned)
      {
        key: "ruby_amulet", targetId: 1698, tier: 3, label: "Amulet of strength",
        craftNeed: (glories < 1 && powerOwned < 1 && strOwned < 1 && (stockMap.get(1679) ?? 0) < 1 && (stockMap.get(1698) ?? 0) < 1) ? 1 : 0,
        enchantNeed: (glories < 1 && powerOwned < 1 && strOwned < 1) ? 1 : 0
      }
    ];
  },

  // Pick the highest-priority Rev 289 utility jewelry to craft first, then fall back to highest-tier enchantable XP!
  pickJewelryJob() {
    const stockMap = this.usableStockMap();
    const craftLvl = Skills.level("crafting");
    const magicLvl = Skills.level("magic");
    const furnace = this.resolveFurnace();
    if (!furnace)
      return null;
    const goldBars = stockMap.get(2357) ?? 0;
    if (goldBars < 1)
      return null;

    const cosmics = stockMap.get(564) ?? 0;
    const canString = (stockMap.get(1759) ?? 0) > 0 || (stockMap.get(1737) ?? 0) > 0 || this.shopFirst(1759);
    const rubyRingRoom = this.rubyRingSlotsLeft(stockMap);
    const dstoneRingRoom = this.dragonstoneRingSlotsLeft(stockMap, craftLvl);

    const eligible = [];
    for (const j of JEWELRY_RECIPES) {
      if (j.craftLvl > craftLvl)
        continue;
      if (j.key === "ruby_ring" && rubyRingRoom <= 0)
        continue;
      if (j.key === "dragonstone_ring" && dstoneRingRoom <= 0)
        continue;
      if (!this.hasToolOrFreeSpawn(j.mouldId))
        continue;
      if (j.gemId !== null && (stockMap.get(j.gemId) ?? 0) < 1)
        continue;
      const spell = j.enchantTier > 0 ? ENCHANT_SPELLS.find((s) => s.tier === j.enchantTier) : null;
      const magicReady = !!(j.enchantable && spell && cosmics > 0 && this.canCastEnchantSpell(spell, stockMap, magicLvl));
      const amuletReady = !j.needsString || canString;
      eligible.push({
        jewel: j,
        magicReady: magicReady && amuletReady,
        enchantReady: j.enchantable && amuletReady,
        mixCount: this.jewelryMixCounts[j.key] ?? 0
      });
    }
    if (!eligible.length)
      return null;

    // 0. Rev 289 Enchanted Jewelry Priority Queue: stock essential teleports, rings & amulets BEFORE general XP mixing!
    const prioQueue = this.jewelryPriorityQueue(stockMap, craftLvl);
    for (const p of prioQueue) {
      if (p.craftNeed <= 0)
        continue;
      const hit = eligible.find((e) => e.jewel.key === p.key && (!e.jewel.needsString || canString));
      if (hit)
        return { jewel: hit.jewel, furnace, priorityCap: p.craftNeed, priorityReason: p.label };
    }

    // 1. Prefer gemmed jewelry over plain gold when gems are available.
    const gemmed = eligible.filter((e) => e.jewel.gemId !== null);
    let pool = gemmed.length ? gemmed : eligible;

    // 2. Prioritize jewelry that can be enchanted (and among those, ones our Magic level + Cosmics can enchant right now!).
    const magicPool = pool.filter((e) => e.magicReady);
    if (magicPool.length) {
      pool = magicPool;
    } else {
      const enchPool = pool.filter((e) => e.enchantReady);
      if (enchPool.length)
        pool = enchPool;
      else {
        const anyEnch = pool.filter((e) => e.jewel.enchantable);
        if (anyEnch.length)
          pool = anyEnch;
      }
    }

    // 3. Always craft from the highest gem tier available in the prioritized pool!
    const topTier = Math.max(...pool.map((e) => e.jewel.tier));
    const topTierPool = pool.filter((e) => e.jewel.tier === topTier);

    // 4. Within the top gem tier, rotate a MIX of jewelry (least-crafted piece first) when mixJewelry is ON.
    if (topTierPool.length > 1) {
      topTierPool.sort((a, b) => a.mixCount - b.mixCount || b.jewel.xp - a.jewel.xp);
    } else {
      topTierPool.sort((a, b) => b.jewel.xp - a.jewel.xp);
    }
    return { jewel: topTierPool[0].jewel, furnace, priorityCap: null, priorityReason: null };
  },

  // Pick priority Rev 289 enchanted jewelry first (Duelling, RoF, Games, Recoil, RoL, Glory, RoW, Power, Strength),
  // then fall back to the highest-level Enchant Jewelry spell we can cast for Magic XP!
  pickEnchantJob() {
    const stockMap = this.usableStockMap();
    const magicLvl = Skills.level("magic");
    if ((stockMap.get(564) ?? 0) < 1)
      return null;
    const rofRoom = this.ringOfForgingSlotsLeft(stockMap);
    const prioQueue = this.jewelryPriorityQueue(stockMap, Skills.level("crafting"));
    for (const p of prioQueue) {
      if (p.enchantNeed <= 0)
        continue;
      if (p.targetId === 1641 && rofRoom <= 0)
        continue;
      if ((stockMap.get(p.targetId) ?? 0) < 1)
        continue;
      const spell = ENCHANT_SPELLS.find((s) => s.tier === p.tier);
      if (spell && this.canCastEnchantSpell(spell, stockMap, magicLvl))
        return { spell, targetId: p.targetId, priorityCap: p.enchantNeed, priorityReason: p.label };
    }
    for (const spell of ENCHANT_SPELLS) {
      if (!this.canCastEnchantSpell(spell, stockMap, magicLvl))
        continue;
      const targetId = spell.targets.find((tid) => (tid !== 1641 || rofRoom > 0) && (stockMap.get(tid) ?? 0) >= 1);
      if (targetId !== undefined)
        return { spell, targetId, priorityCap: null, priorityReason: null };
    }
    return null;
  },

  // ---- Runecrafting Planner (Cosmic Restock + Law & Nature Priority + Talisman Gathering + Essence) ----
  hasRuneMysteries() {
    return isQuestComplete(this.questMap.get("rune mysteries"));
  },

  hasLostCity() {
    return isQuestComplete(this.questMap.get("lost city"));
  },

  cosmicRuneFloor() {
    return 500;
  },

  // True when gems, unstrung amulets, or enchantable jewelry are waiting on Cosmic runes (564)
  hasPendingEnchantWork(stockMap = this.usableStockMap()) {
    const unenchantedIds = [1637, 1656, 1694, 1639, 1696, 1641, 1698, 1643, 1700, 1645, 1702, 1675, 1677, 1679, 1681, 1683];
    if (unenchantedIds.some((id) => (stockMap.get(id) ?? 0) >= 1))
      return true;
    const hasGold = (stockMap.get(2357) ?? 0) >= 1 || (stockMap.get(444) ?? 0) >= 1;
    if (hasGold) {
      const gemIds = [1607, 1605, 1603, 1601, 1615, 1623, 1621, 1619, 1617, 1631];
      if (gemIds.some((id) => (stockMap.get(id) ?? 0) >= 1))
        return true;
    }
    return false;
  },

  needsCosmicRestock(stockMap = this.usableStockMap()) {
    const haveCosmics = this.bankStock.get(564) ?? 0;
    return haveCosmics < this.cosmicRuneFloor() && this.hasPendingEnchantWork(stockMap);
  },

  cosmicEssenceNeededToFloor() {
    const stockMap = this.bankStock;
    const deficit = Math.max(0, this.cosmicRuneFloor() - (stockMap.get(564) ?? 0));
    if (deficit <= 0)
      return 0;
    const perEss = Skills.level("runecraft") >= 59 ? 2 : 1;
    return Math.ceil(deficit / perEss);
  },

  // Cross-skill production pipelines (Fishing->Cook, Crystal Chest->Glory, Cannonballs->Ranged, WC->Fletch->Alch, Dragons->Prayer/Craft).
  crossSkillPipelines(stockMap = this.usableStockMap(), opts = {}) {
    const levels = Object.fromEntries(SKILLS.map((sk) => [sk, Skills.level(sk)]));
    return evaluateCrossSkillPipelines(stockMap, levels, this.questMap, {
      cookedFoodCount: this.foodCount?.() ?? 0,
      coins: this.coins ?? 0,
      ...opts
    });
  },

  pickCrossSkillPipeline(stockMap = this.usableStockMap(), opts = {}) {
    return this.crossSkillPipelines(stockMap, opts)[0] ?? null;
  },

  // Dynamic Runecraft demand targets (Law -> teleports, Nature -> Superheat/Alch, Cosmic -> Enchant/Orbs).
  runeDemandTargets(stockMap = this.usableStockMap(), opts = {}) {
    const levels = Object.fromEntries(SKILLS.map((sk) => [sk, Skills.level(sk)]));
    return evaluateRuneDemand(stockMap, levels, this.questMap, opts);
  },

  pickDemandRunecraftAltar(stockMap = this.usableStockMap(), opts = {}) {
    const top = this.runeDemandTargets(stockMap, opts)[0];
    return top ? (RC_ALTARS[top.key] ?? null) : null;
  },

  jewelryReserveStatus(stockMap = this.usableStockMap(), opts = {}) {
    return evaluateJewelryReserve(stockMap, this.questMap, opts);
  },

  shouldPreferRingOfForging(stockMap = this.usableStockMap(), opts = {}) {
    const levels = Object.fromEntries(SKILLS.map((sk) => [sk, Skills.level(sk)]));
    return shouldPreferRingOfForging(stockMap, levels, opts);
  },

  // Phase 4: Combat/agility potion loadout, superseded gear High Alch sink & Ranged/Magic standoff camps.
  combatPotionLoadout(stockMap = this.usableStockMap(), opts = {}) {
    return planCombatPotionLoadout(stockMap, {
      agilityLevel: Skills.level("agility"),
      ...opts
    });
  },

  supersededAlchCandidates(stockMap = this.usableStockMap(), opts = {}) {
    const levels = Object.fromEntries(SKILLS.map((sk) => [sk, Skills.level(sk)]));
    return findSupersededAlchCandidates(stockMap, levels, this.questMap, opts);
  },

  pickRangedMagicCamp(campKey = null, style = "ranged") {
    const levels = Object.fromEntries(SKILLS.map((sk) => [sk, Skills.level(sk)]));
    return pickRangedMagicCampSpot(campKey, style, levels, this.questMap);
  },

  // Phase 6: Mesh specialization routing & measured XP/hr, GP/hr, tiles/sec telemetry.
  routeSpecialistPeer(taskKey, opts = {}) {
    const peers = this.mesh?.peers ? [...this.mesh.peers.values()] : [];
    return routeMeshSpecialization(peers, taskKey, { excludePeerId: this.mesh?.peerId ?? null, ...opts });
  },

  recordSkillTelemetry(bucket, sample) {
    this.telemetryStore ??= createTelemetryStore();
    return recordTelemetrySample(this.telemetryStore, bucket, sample);
  },

  observedTelemetryRates(bucket) {
    return computeTelemetryRates(this.telemetryStore, bucket);
  },

  blendedAccountRates(baseRates = DEFAULT_RATES, opts = {}) {
    return blendObservedRates(baseRates, this.telemetryStore, opts);
  },

  // Mid-game Magic bridge: High Alchemy (55+) -> Low Alchemy (21-54) when Nature runes are available.
  resolveMagicAlchSpell(magicLvl = Skills.level("magic")) {
    if (magicLvl >= 55)
      return "High alchemy";
    if (magicLvl >= 21)
      return "Low alchemy";
    return null;
  },

  // Prayer bone-farming fallback when bank holds too few bones to train Prayer directly.
  pickPrayerBoneFarmPlan() {
    if (this.isSkillDisabled("prayer") || this.isCombatOff?.())
      return null;
    const boneIds = [536, 534, 532, 530, 2859, 526];
    const haveBones = boneIds.reduce((sum, id) => sum + (this.bankStock?.get(id) ?? 0), 0);
    if (haveBones >= 5)
      return null;
    const avg = this.meleeAvg?.() ?? 1;
    const food = this.foodCount?.() ?? 0;
    for (const sp of PRAYER_FARM_SPOTS) {
      if (avg < sp.minAvg)
        continue;
      if (sp.food && food < 8)
        continue;
      if (!this.canTravelTo?.(sp.tile))
        continue;
      return sp;
    }
    return null;
  },

  agilityCourseLabel(course) {
    if (course === "wilderness")
      return WILDERNESS_AGILITY.label;
    if (course === "brimhaven")
      return BRIMHAVEN_AGILITY.label;
    if (course === "barbarian")
      return BARBARIAN_AGILITY.label;
    return GNOME_AGILITY.label;
  },

  resolveEssenceTeleporter() {
    const here = localTile();
    const eligible = ESSENCE_TELEPORTERS.filter((t) => this.canTravelTo(t.tile));
    if (!eligible.length)
      return null;
    const costOf = (t) => this.planTravelRoute?.(t.tile, { heldOnly: false })?.totalCost ?? planarDist(here, t.tile);
    eligible.sort((a, b) => costOf(a) - costOf(b));
    return eligible[0];
  },

  canReachAltar(altar) {
    if (!altar)
      return false;
    if (altar.entrana)
      return this.canTravelTo(altar.monkTile);
    if (altar.zanaris) {
      if (!this.hasLostCity())
        return false;
      if (!this.hasDramenStaff())
        return false;
      return isZanarisTile(localTile()) || this.canTravelTo(altar.shedTile);
    }
    return this.canTravelTo(altar.ruinsTile);
  },

  resolveTalismanHuntSpot(talismanId) {
    if (this.isCombatOff())
      return null;
    const spots = TALISMAN_HUNT_SPOTS[talismanId];
    if (!Array.isArray(spots) || !spots.length)
      return null;
    const avg = this.meleeAvg();
    const minFood = 8;
    const haveFood = this.foodCount();
    const here = localTile();
    const eligible = spots.filter((sp) => {
      if (!this.canTravelTo(sp.tile) || this.isFightSpotBlocked(`talismans: ${sp.label}`))
        return false;
      if (avg < sp.minAvg)
        return false;
      if (sp.food && haveFood < minFood)
        return false;
      return true;
    });
    if (!eligible.length)
      return null;
    eligible.sort((a, b) => planarDist(here, a.tile) - planarDist(here, b.tile));
    return eligible[0];
  },

  lawRuneCap() {
    return 10000;
  },

  lawRunesLeftToCap() {
    const stockMap = this.bankStock;
    return Math.max(0, this.lawRuneCap() - (stockMap.get(563) ?? 0));
  },

  pickRunecraftPlan() {
    const stockMap = this.usableStockMap();
    if (this.isSkillDisabled("runecraft") || Skills.xp("runecraft") >= MAX_XP)
      return null;
    if (!this.hasRuneMysteries())
      return null;

    const rcLvl = Skills.level("runecraft");
    const prio = this.settings.str("rcPriority", "law_nature").toLowerCase();
    const hasTal = (id) => (this.bankStock.get(id) ?? 0) >= 1;
    const essence = stockMap.get(1436) ?? 0;

    // 0. Self-sufficient Cosmic Rune Restock (Zanaris Altar, lvl 27+, double at 59):
    // When banked Cosmics < 500 and gems/jewelry are waiting to be enchanted, craft Cosmics first!
    const cosmicAltar = RC_ALTARS.cosmic;
    const canCraftCosmic = !!(cosmicAltar && rcLvl >= cosmicAltar.level && hasTal(cosmicAltar.talismanId) && this.canReachAltar(cosmicAltar));

    // 1. Check Law (54+, capped at maxLawRunes = 10,000) and Nature (44+ -> 99)!
    // Once maxLawRunes are banked, solely focus on Nature runes all the way to 99 Runecrafting!
    const lawAltar = RC_ALTARS.law;
    const natAltar = RC_ALTARS.nature;
    const lawLeft = this.lawRunesLeftToCap();
    const lawNeeded = lawLeft > 0;
    if (!lawNeeded && !this.loggedLawCapHit && this.lawRuneCap() > 0) {
      this.loggedLawCapHit = true;
      this.log(`Runecrafting: Law rune cap reached (${n(this.bankStock.get(563) ?? 0)}/${n(this.lawRuneCap())}) — focusing solely on Nature runes till 99!`);
    }

    const canCraftLaw = lawNeeded && rcLvl >= lawAltar.level && hasTal(lawAltar.talismanId) && this.canReachAltar(lawAltar);
    const canCraftNat = rcLvl >= natAltar.level && hasTal(natAltar.talismanId) && this.canReachAltar(natAltar);

    if (lawNeeded && rcLvl >= lawAltar.level && !hasTal(lawAltar.talismanId)) {
      if (!this.loggedLawQuestHint) {
        this.loggedLawQuestHint = true;
        this.log("Runecrafting: Law talisman (1458) has 0 monster drops in r289 — complete Troll Stronghold or enable hub trade; prioritizing Nature runes meantime.");
      }
      if (this.settings.bool("enableHubTrading", false))
        this.extraWanted.set(1458, 1);
    }

    let chosenAltar = null;
    if (canCraftCosmic && this.needsCosmicRestock(stockMap)) {
      chosenAltar = cosmicAltar;
    } else if (!lawNeeded) {
      // Law cap reached -> solely Nature runes from 44 to 99!
      if (canCraftNat)
        chosenAltar = natAltar;
    } else if (canCraftLaw && canCraftNat) {
      if (prio === "alternate")
        chosenAltar = (this.rcRunCounts.law ?? 0) <= (this.rcRunCounts.nature ?? 0) ? lawAltar : natAltar;
      else if (prio === "nature_first")
        chosenAltar = natAltar;
      else
        chosenAltar = lawAltar;
    } else if (canCraftLaw && prio !== "nature_first") {
      chosenAltar = lawAltar;
    } else if (canCraftNat) {
      chosenAltar = natAltar;
    } else if (canCraftLaw) {
      chosenAltar = lawAltar;
    }

    // 2. If RC >= 44 and missing Nature talisman (1462), hunt Nature talisman before falling back to lower altars!
    if (!chosenAltar && rcLvl >= natAltar.level && !hasTal(natAltar.talismanId) && this.canReachAltar(natAltar)) {
      const natSpot = this.resolveTalismanHuntSpot(natAltar.talismanId);
      if (natSpot)
        return { kind: "talisman_hunt", talismanId: natAltar.talismanId, altar: natAltar, spot: natSpot };
    }

    // 3. Leveling altars to reach 44/54 RC: Fire (14+, fast w/ Ring of dueling) -> Body (20+) -> Earth (9+) -> Water (5+) -> Mind (2+) -> Air (1+)
    if (!chosenAltar) {
      const hasDueling = this.settings.bool("useTeleports", true) && this.hasJewelryFamily("dueling");
      const levelingOrder = hasDueling
        ? ["cosmic", "fire", "body", "earth", "water", "mind", "air"]
        : ["cosmic", "body", "fire", "earth", "water", "mind", "air"];
      for (const key of levelingOrder) {
        const a = RC_ALTARS[key];
        if (rcLvl >= a.level && hasTal(a.talismanId) && this.canReachAltar(a)) {
          chosenAltar = a;
          break;
        }
      }
    }

    // 4. Still no usable talisman -> gather a starter/leveling talisman!
    if (!chosenAltar) {
      const huntOrder = [];
      if (rcLvl >= 44 && this.canReachAltar(natAltar))
        huntOrder.push(natAltar);
      if (rcLvl >= 14 && this.canReachAltar(RC_ALTARS.fire))
        huntOrder.push(RC_ALTARS.fire);
      if (rcLvl >= 20 && this.canReachAltar(RC_ALTARS.body))
        huntOrder.push(RC_ALTARS.body);
      if (rcLvl >= 9 && this.canReachAltar(RC_ALTARS.earth))
        huntOrder.push(RC_ALTARS.earth);
      if (rcLvl >= 5 && this.canReachAltar(RC_ALTARS.water))
        huntOrder.push(RC_ALTARS.water);
      if (rcLvl >= 2 && this.canReachAltar(RC_ALTARS.mind))
        huntOrder.push(RC_ALTARS.mind);
      if (this.canReachAltar(RC_ALTARS.air))
        huntOrder.push(RC_ALTARS.air);

      for (const a of huntOrder) {
        if (hasTal(a.talismanId))
          continue;
        const spot = this.resolveTalismanHuntSpot(a.talismanId);
        if (spot)
          return { kind: "talisman_hunt", talismanId: a.talismanId, altar: a, spot };
      }
      return null;
    }

    // 5. We have a ready altar! If bank has < 26 Rune essence, mine more Rune essence first.
    if (essence < 26) {
      const teleporter = this.resolveEssenceTeleporter();
      if (teleporter)
        return { kind: "mine_essence", teleporter, altar: chosenAltar };
      if (essence < 1)
        return null;
    }

    return { kind: "runecraft", altar: chosenAltar };
  },

  pickTanOptionForHide(rawId, craftLvl) {
    if (rawId === 1739) {
      // Hard leather (lvl 28, 35xp) beats Soft leather (lvl 14, 25xp) once Crafting >= 28
      return TAN_RECIPES.find((t) => t.rawId === 1739 && (craftLvl >= 28 ? t.outId === 1743 : t.outId === 1741)) ?? null;
    }
    return TAN_RECIPES.find((t) => t.rawId === rawId && craftLvl >= t.minCraft) ?? null;
  },

  hasToolOrFreeSpawn(id) {
    if ((this.bankStock.get(id) ?? 0) >= 1)
      return true;
    if (this.mustAskQm?.() && (this.resolveGroundSpawn(id) || this.resolveShopSource(id)))
      return !this.isAskPending(id);
    if (id !== 1734 && !!this.resolveGroundSpawn(id))
      return true;
    return this.canBuySkillSupplyNow(id, id === 1734 ? 50 : 1);
  },

  // How to make XP from materials in the bank. Returns null for skills this script does not automate.
  trainSteps(rc) {
    const id = (i) => rc.inputs[i]?.id;
    if (rc.skill === "prayer")
      return { steps: [{ kind: "interact", op: "Bury", a: id(0), watch: id(0) }], per: [{ id: id(0), qty: 1 }], tools: [] };
    if (rc.skill === "firemaking") {
      if (this.isSkillDisabled("firemaking"))
        return null;
      const spot = this.resolveFiremakingSpot();
      if (!spot)
        return null;
      return { kind: "firemaking", spot, steps: [], per: [{ id: id(0), qty: 1 }], tools: [590] };
    }
    if (rc.skill === "cooking") {
      const hasRange = COOK_SPOTS.some((sp) => this.canTravelTo(sp.tile));
      if (!hasRange)
        return null;
      return { steps: [{ kind: "cook", a: id(0), watch: id(0) }], per: [{ id: id(0), qty: 1 }], tools: [] };
    }
    if (rc.skill === "herblore") {
      if (rc.name.startsWith("Identify"))
        return { steps: [{ kind: "interact", op: "Identify", a: id(0), watch: id(0) }], per: [{ id: id(0), qty: 1 }], tools: [] };
      if (rc.inputs.length === 2)
        return { steps: [{ kind: "use", a: id(0), b: id(1), watch: id(1), single: true }], per: [{ id: id(0), qty: 1 }, { id: id(1), qty: 1 }], tools: [] };
      if (rc.inputs.length === 3) {
        const sibling = RECIPES.find((x) => x.name === rc.name && x.inputs.length === 2);
        if (!sibling)
          return null;
        const unf = sibling.inputs[0].id;
        return {
          steps: [
            { kind: "use", a: id(0), b: id(1), watch: id(1), single: true },
            { kind: "use", a: unf, b: id(2), watch: id(2), single: true }
          ],
          per: [{ id: id(0), qty: 1 }, { id: id(1), qty: 1 }, { id: id(2), qty: 1 }],
          tools: []
        };
      }
      return null;
    }
    if (rc.skill === "fletching") {
      if (rc.stackable) {
        return {
          steps: [{ kind: "use", a: id(0), b: id(1), watch: id(0), stackable: true }],
          per: [{ id: id(0), qty: 1, stackable: true }, { id: id(1), qty: 1, stackable: true }],
          tools: []
        };
      }
      if (rc.name.startsWith("Cut")) {
        const menu = rc.name.includes("arrow shaft") ? "shaft"
          : rc.name.includes("shortbow") ? "shortbow" : "longbow";
        return { steps: [{ kind: "use", a: 946, b: id(0), watch: id(0), menu }], per: [{ id: id(0), qty: 1 }], tools: [946] };
      }
      if (rc.name.startsWith("String"))
        return { steps: [{ kind: "use", a: id(1), b: id(0), watch: id(0), single: true }], per: [{ id: id(0), qty: 1 }, { id: id(1), qty: 1 }], tools: [] };
      return null;
    }
    if (rc.skill === "smithing") {
      if (rc.superheat) {
        if (!this.canCastSuperheat())
          return null;
        return { kind: "superheat", steps: [], per: rc.inputs, tools: [] };
      }
      if (rc.name.startsWith("Smelt ") && !rc.bonus) {
        const furnace = this.resolveFurnace();
        if (!furnace)
          return null;
        return { kind: "smelt", furnace, steps: [], per: rc.inputs, tools: [] };
      }
      if (rc.name.startsWith("Smith ")) {
        const anvil = this.resolveAnvil();
        if (!anvil)
          return null;
        return { kind: "anvil", anvil, steps: [], per: rc.inputs, tools: [2347] };
      }
      return null;
    }
    if (rc.skill === "runecraft" && rc.altarKey) {
      const rcPlan = this.pickRunecraftPlan();
      if (!rcPlan || rcPlan.kind !== "runecraft" || rcPlan.altar.key !== rc.altarKey)
        return null;
      return { kind: "runecraft", altar: rcPlan.altar, steps: [], per: rc.inputs, tools: [rcPlan.altar.talismanId] };
    }
    if (rc.skill === "magic") {
      if (rc.enchantTier) {
        if (id(0) === 1641 && this.ringOfForgingSlotsLeft() <= 0)
          return null;
        const spell = ENCHANT_SPELLS.find((s) => s.tier === rc.enchantTier);
        if (!spell || !this.canCastEnchantSpell(spell))
          return null;
        return { kind: "enchant", spell, targetId: id(0), steps: [], per: rc.inputs, tools: [] };
      }
      return null;
    }
    if (rc.skill === "crafting") {
      if (rc.name.startsWith("Cut "))
        return { steps: [{ kind: "use", a: 1755, b: id(0), watch: id(0), single: true }], per: [{ id: id(0), qty: 1 }], tools: [1755] };
      if (rc.stringAmulet)
        return { steps: [{ kind: "use", a: id(1), b: id(0), watch: id(0), single: true }], per: [{ id: id(0), qty: 1 }, { id: id(1), qty: 1 }], tools: [] };
      if (rc.jewelry) {
        const furnace = this.resolveFurnace();
        const j = JEWELRY_RECIPES.find((x) => x.outId === rc.outputs?.[0]?.id);
        if (!furnace || !j || !this.hasToolOrFreeSpawn(j.mouldId))
          return null;
        if (j.key === "ruby_ring" && this.rubyRingSlotsLeft() <= 0)
          return null;
        if (j.key === "dragonstone_ring" && this.dragonstoneRingSlotsLeft() <= 0)
          return null;
        return { kind: "jewelry", jewel: j, furnace, steps: [], per: rc.inputs, tools: [j.mouldId] };
      }
      if (rc.name === "Spin flax" || rc.name === "Spin wool") {
        const wheel = this.resolveSpinWheel();
        if (!wheel)
          return null;
        return { kind: "bank_spin", rawId: id(0), outId: rc.outputs[0].id, wheel, steps: [], per: [{ id: id(0), qty: 1 }], tools: [] };
      }
      if (rc.name === "Hardleather body") {
        return {
          steps: [{ kind: "use", a: 1733, b: id(0), watch: id(0), menu: "body" }],
          per: [{ id: id(0), qty: 1 }],
          tools: [1733, 1734]
        };
      }
      if (/body$|gloves$|chaps$|vambraces$/.test(rc.name)) {
        const keyword = rc.name.endsWith("gloves") ? "gloves"
          : rc.name.endsWith("chaps") ? "chaps"
          : rc.name.endsWith("vambraces") ? "vamb" : "body";
        const usePanel = id(0) === 1741;
        return {
          steps: [{ kind: "use", a: 1733, b: id(0), watch: id(0), menu: keyword, panelName: usePanel ? (keyword === "gloves" ? "Leather gloves" : "Leather body") : null }],
          per: [{ id: id(0), qty: rc.inputs[0].qty }],
          tools: [1733, 1734]
        };
      }
      return null;
    }
    return null;
  },

  // Build an ordered, level-progressive Game Plan for EVERY skill from the cached bank + live pack.
  // Ranks recipes by fastest XP/hr first so every bank item is used for maximum XP velocity.
  buildSkillGamePlans(xpBySkill, stockSource, hasGauntlets) {
    const plans = new Map;
    const burnFactor = 0.95;
    const tanner = this.resolveTanner();
    const spinWheel = this.resolveSpinWheel();
    const questSkillsNeeded = new Set;
    for (const qs of this.questStatuses) {
      if (qs.state === "NEEDS_SKILLS") {
        for (const s of Object.keys(qs.quest.skills ?? {})) {
          if (levelForXp(xpBySkill[s] ?? 0) < qs.quest.skills[s])
            questSkillsNeeded.add(s);
        }
      }
    }

    // Order skills so cross-skill chains propagate accurately: Smithing (Gold bars) -> Crafting (Cut gems + Jewelry + Amulets) -> Magic (Enchant Jewelry)
    const rawSkillSet = [...new Set(RECIPES.map((rc) => rc.skill))];
    const preferredOrder = ["prayer", "cooking", "smithing", "crafting", "magic", "fletching", "firemaking", "herblore", "runecraft"];
    const bankSkills = [
      ...preferredOrder.filter((s) => rawSkillSet.includes(s)),
      ...rawSkillSet.filter((s) => !preferredOrder.includes(s))
    ];
    // Keep a cross-skill stock copy so Gold bars (Smithing) -> Jewelry (Crafting) -> Enchanting (Magic) chains cleanly
    const globalStock = new Map(stockSource);

    for (const skill of bankSkills) {
      const startXp = xpBySkill[skill] ?? 0;
      const startLevel = levelForXp(startXp);
      if (startXp >= MAX_XP)
        continue;

      const stock = new Map(globalStock);
      const has = (id) => stock.get(id) ?? 0;
      let simXp = startXp;
      let simCoins = has(COINS_ID);
      const steps = [];
      const skillRecipes = RECIPES.filter((rc) => rc.skill === skill);

      // Step A (Crafting only): check raw hides in bank and schedule tanning steps before crafting leather
      if (skill === "crafting") {
        const rawHideOrder = [1747, 1749, 1751, 1753, 1739];
        for (const rawId of rawHideOrder) {
          const rawQty = has(rawId);
          if (rawQty <= 0)
            continue;
          const tanOpt = this.pickTanOptionForHide(rawId, levelForXp(simXp));
          if (!tanOpt)
            continue;
          const maxAfford = tanOpt.cost > 0 ? Math.floor(simCoins / tanOpt.cost) : rawQty;
          const tanQty = Math.min(rawQty, maxAfford);
          if (tanQty <= 0)
            continue;
          const totalFee = tanQty * tanOpt.cost;
          stock.set(rawId, rawQty - tanQty);
          stock.set(tanOpt.outId, has(tanOpt.outId) + tanQty);
          simCoins -= totalFee;
          const estMins = Math.max(0.5, (tanQty / 1200) * 60);
          steps.push({
            actionKind: "tan",
            recipeName: `Tan ${itemName(rawId)} -> ${tanOpt.label}`,
            tan: tanOpt,
            tanner,
            count: tanQty,
            xpGain: 0,
            xpPerHr: 120000,
            estMinutes: estMins,
            needsCoins: totalFee,
            executable: !!tanner && this.hasToolOrFreeSpawn(1733) && (has(1734) > 0 || this.hasToolOrFreeSpawn(1734))
          });
        }
      }

      // Step B: Greedily consume all usable items in fastest-XP/hr order (unlocking higher tiers as simXp rises)
      for (let guard = 0; guard < 80 && simXp < MAX_XP; guard++) {
        const curLvl = levelForXp(simXp);
        let best = null;
        const rofCap = this.ringOfForgingCap();
        for (const rc of skillRecipes) {
          if (rc.level > curLvl)
            continue;
          if (!this.recipeQuestsMet(rc))
            continue;
          if (rc.gauntlets && !hasGauntlets)
            continue;
          if (rc.bonus && levelForXp(xpBySkill[rc.bonus.skill] ?? 0) < rc.bonus.level)
            continue;
          if (rc.outputs?.[0]?.id === 1641 && (has(2568) + has(1641)) >= rofCap)
            continue;
          if (rc.outputs?.[0]?.id === 2568 && has(2568) >= rofCap)
            continue;
          if (rc.altarKey === "law" && has(563) >= this.lawRuneCap())
            continue;
          if (rc.altarKey === "cosmic" && !this.canReachAltar(RC_ALTARS.cosmic))
            continue;
          if (rc.superheat && !this.canCastSuperheat(stock, levelForXp(xpBySkill.magic ?? 0)))
            continue;
          if (!rc.inputs.every((inp) => has(inp.id) >= inp.qty))
            continue;
          const rate = rc.rate ?? rc.xp * 1400;
          if (skill === "smithing" && rc.smeltRank && best?.smeltRank) {
            const rcSh = !!rc.superheat;
            const bestSh = !!best.superheat;
            if (rcSh !== bestSh) {
              if (rcSh)
                best = rc;
            } else if (rc.smeltRank > best.smeltRank || (rc.smeltRank === best.smeltRank && rate > (best.rate ?? 0))) {
              best = rc;
            }
          } else if (!best || rate > (best.rate ?? best.xp * 1400) || (rate === (best.rate ?? best.xp * 1400) && rc.xp > best.xp)) {
            best = rc;
          }
        }
        if (!best)
          break;

        const eachXp = best.xp * (skill === "cooking" ? burnFactor : 1);
        const toNext = curLvl < 99 ? xpForLevel(curLvl + 1) - simXp : MAX_XP - simXp;
        let maxSets = Math.min(...best.inputs.map((inp) => Math.floor(has(inp.id) / inp.qty)));
        if (best.outputs?.[0]?.id === 1641)
          maxSets = Math.min(maxSets, Math.max(0, rofCap - (has(2568) + has(1641))));
        if (best.outputs?.[0]?.id === 2568)
          maxSets = Math.min(maxSets, Math.max(0, rofCap - has(2568)));
        if (best.altarKey === "law")
          maxSets = Math.min(maxSets, Math.max(0, this.lawRuneCap() - has(563)));
        const count = Math.min(maxSets, Math.max(1, Math.ceil(Math.min(toNext, MAX_XP - simXp) / eachXp)));
        if (count <= 0)
          break;

        for (const inp of best.inputs)
          stock.set(inp.id, has(inp.id) - inp.qty * count);
        for (const out of best.outputs ?? [])
          stock.set(out.id, has(out.id) + out.qty * count);

        const gained = eachXp * count;
        simXp += gained;
        const tPlan = this.trainSteps(best);
        const specialKind = tPlan?.kind ?? "train";
        const isBankSpin = specialKind === "bank_spin";
        const hasTools = tPlan
          ? tPlan.tools.every((tid) => this.hasToolOrFreeSpawn(tid))
          : false;
        const executable = !!tPlan && (isBankSpin ? !!spinWheel : hasTools);
        const rate = best.rate ?? eachXp * 1400;
        const estMins = rate > 0 ? (gained / rate) * 60 : 0;

        // Propagate key cross-skill intermediate outputs (Gold bars, Cut gems, Enchantable jewelry, Strung amulets)
        // only when this producer step is actually executable.
        if (executable) {
          for (const out of best.outputs ?? []) {
            if (CROSS_SKILL_OUTPUT_IDS.has(out.id))
              globalStock.set(out.id, (globalStock.get(out.id) ?? 0) + out.qty * count);
          }
        }

        // Merge consecutive identical recipe steps in the plan
        const prev = steps[steps.length - 1];
        if (prev && prev.recipeName === best.name && prev.actionKind === specialKind) {
          prev.count += count;
          prev.xpGain += gained;
          prev.estMinutes += estMins;
        } else {
          steps.push({
            actionKind: specialKind,
            recipeName: best.name,
            recipe: best,
            count,
            xpGain: gained,
            xpPerHr: rate,
            estMinutes: estMins,
            executable
          });
        }
      }

      if (steps.length > 0) {
        const bankedXp = Math.floor(simXp - startXp);
        const estMinutes = steps.reduce((s, st) => s + st.estMinutes, 0);
        const avgXpPerHr = estMinutes > 0 ? Math.round((bankedXp / estMinutes) * 60) : 0;
        const bestExecRate = Math.max(0, ...steps.filter((s) => s.executable).map((s) => s.xpPerHr));
        plans.set(skill, {
          skill,
          startLevel,
          endLevel: levelForXp(simXp),
          bankedXp,
          estMinutes,
          avgXpPerHr,
          bestExecRate,
          questPriority: questSkillsNeeded.has(skill),
          steps
        });
      }
    }
    return plans;
  },

  logSkillGamePlans() {
    const ordered = [...this.skillPlans.values()]
      .sort((a, b) => (b.questPriority ? 1 : 0) - (a.questPriority ? 1 : 0) || b.bestExecRate - a.bestExecRate || b.bankedXp - a.bankedXp);
    if (!ordered.length)
      return;
    this.log(`=== Cached-Bank Game Plans (${ordered.length} skills, fastest XP/hr first) ===`);
    for (const p of ordered) {
      const execCount = p.steps.filter((s) => s.executable).length;
      const minsLabel = p.estMinutes < 60 ? `${Math.max(1, Math.round(p.estMinutes))}m` : `${(p.estMinutes / 60).toFixed(1)}h`;
      const tag = p.questPriority ? " [QUEST REQ]" : "";
      this.log(`PLAN [${p.skill}]${tag} lvl ${p.startLevel}->${p.endLevel} (+${n(p.bankedXp)} xp, ~${minsLabel}, ${fmtXp(p.avgXpPerHr)}/hr, ${execCount}/${p.steps.length} auto):`);
      for (let i = 0; i < Math.min(4, p.steps.length); i++) {
        const st = p.steps[i];
        const xpStr = st.xpGain > 0 ? `+${n(st.xpGain)} xp, ~${fmtXp(st.xpPerHr)}/hr` : `fee ${n(st.needsCoins ?? 0)}gp`;
        this.log(`  ${i + 1}. ${st.recipeName} x${n(st.count)} (${xpStr}) [${st.executable ? "AUTO" : "PLAN"}]`);
      }
    }
  },

  // Pick the best immediately executable Crafting tan job from cached bank hides.
  pickTanJob() {
    const tanner = this.resolveTanner();
    if (!tanner)
      return null;
    const craftLvl = Skills.level("crafting");
    const hasNeedle = this.hasToolOrFreeSpawn(1733);
    const hasThread = this.hasToolOrFreeSpawn(1734);
    if (!hasNeedle || !hasThread)
      return null;
    const usable = this.usableStockMap();
    const rawHideOrder = [1747, 1749, 1751, 1753, 1739];
    for (const rawId of rawHideOrder) {
      const qty = usable.get(rawId) ?? 0;
      if (qty <= 0)
        continue;
      const tan = this.pickTanOptionForHide(rawId, craftLvl);
      if (!tan)
        continue;
      if (this.coins < tan.cost)
        continue;
      return { tan, tanner, qty };
    }
    return null;
  },

  hasExecutableBankPlan() {
    if (Skills.xp("magic") < MAX_XP && this.pickEnchantJob())
      return true;
    if (Skills.xp("smithing") < MAX_XP && (this.pickSuperheatJob() || this.pickAnvilJob() || this.pickSmeltJob()))
      return true;
    if (Skills.xp("crafting") < MAX_XP && (this.pickJewelryJob() || this.pickTanJob()))
      return true;
    if (Skills.xp("runecraft") < MAX_XP && this.pickRunecraftPlan()?.kind === "runecraft")
      return true;
    if (Skills.xp("firemaking") < MAX_XP && this.pickFiremakingJob())
      return true;
    for (const skill of this.skillPlans.keys()) {
      if (Skills.xp(skill) >= MAX_XP)
        continue;
      if (this.pickTrainRecipe(skill))
        return true;
    }
    return false;
  },

  recipeQuestsMet(rc) {
    if (!rc)
      return false;
    if (rc.reqQuest && !this.isQuestConfirmedComplete(rc.reqQuest))
      return false;
    if (Array.isArray(rc.reqQuests) && rc.reqQuests.some((q) => !this.isQuestConfirmedComplete(q)))
      return false;
    return true;
  },

  // Best method for a skill we can run from what the bank holds right now (ranked by fastest XP/hr).
  pickTrainRecipe(skill) {
    const lvl = levelForXp(Skills.xp(skill));
    const preferBankedXp = this.isBankedXpPriority();
    const hasGauntlets = (this.bankStock.get(GAUNTLETS) ?? 0) >= 1;
    const usable = this.usableStockMap();
    let best = null;
    for (const rc of RECIPES) {
      if (rc.skill !== skill || rc.level > lvl || (rc.bonus && !rc.superheat))
        continue;
      if (!this.recipeQuestsMet(rc))
        continue;
      if (rc.gauntlets && !hasGauntlets)
        continue;
      if (!rc.inputs.every((input) => (usable.get(input.id) ?? 0) >= input.qty))
        continue;
      const stepPlan = this.trainSteps(rc);
      if (!stepPlan)
        continue;
      if (stepPlan.kind === "bank_spin") {
        if (!stepPlan.wheel)
          continue;
      } else if (stepPlan.kind === "superheat") {
        if (!this.canCastSuperheat())
          continue;
      } else if (stepPlan.kind === "smelt" || stepPlan.kind === "jewelry") {
        if (!stepPlan.furnace)
          continue;
        if (stepPlan.tools.some((t) => !this.hasToolOrFreeSpawn(t)))
          continue;
      } else if (stepPlan.kind === "anvil") {
        if (!stepPlan.anvil || !this.hasToolOrFreeSpawn(2347))
          continue;
      } else if (stepPlan.kind === "enchant") {
        if (!stepPlan.spell)
          continue;
      } else if (stepPlan.kind === "runecraft") {
        if (!stepPlan.altar)
          continue;
      } else if (stepPlan.kind === "firemaking") {
        if (!stepPlan.spot || !this.hasToolOrFreeSpawn(590))
          continue;
      } else {
        if (stepPlan.tools.some((t) => !this.hasToolOrFreeSpawn(t)))
          continue;
        if (stepPlan.per.some((p) => p.id === 1734 && !this.hasToolOrFreeSpawn(1734)))
          continue;
      }
      const score = preferBankedXp ? rc.xp : (rc.rate ?? rc.xp * 1400);
      const bestScore = best ? (preferBankedXp ? best.rc.xp : (best.rc.rate ?? best.rc.xp * 1400)) : -1;
      if (!best || score > bestScore || (score === bestScore && rc.xp > best.rc.xp))
        best = { rc, plan: stepPlan };
    }
    return best;
  },

  // Choose (and then keep) one skill to work on using the per-skill Cached-Bank Game Plans.
  ensureFocus() {
    const xpOf = (skill) => Skills.xp(skill);
    if (this.focus) {
      const f = this.focus;
      if (f.foodRun || f.mode === "coal_resupply" || f.mode === "tan") {
        if (f.skillGoal)
          delete f.skillGoal;
      } else if (f.skillGoal && !this.isSkillGoalValidFor(f.skillGoal, f.skill, f.mode === "combat")) {
        this.log(`focus goal mismatch healed: ${f.skill} (${f.mode}) had stale goal for ${f.skillGoal.skill ?? "combat"} — recomputing`);
        delete f.skillGoal;
        this.attachFocusGoal(f);
      }
      const goalHit = this.checkSkillGoalReached(f.skillGoal);
      if (goalHit) {
        this.completeSkillGoal(goalHit, f.mode);
      } else {
      const finished = f.mode === "combat"
        ? MELEE_SKILLS.every((s) => xpOf(s) >= MAX_XP) || this.isCombatOff()
        : f.mode === "coal_resupply"
          ? xpOf("smithing") >= MAX_XP || this.isSkillDisabled("smithing")
          : xpOf(f.skill) >= MAX_XP || this.isSkillDisabled(f.skill) || (f.foodRun && f.untilLevel && Skills.level(f.skill) >= f.untilLevel);
      const stillRunnable = f.mode === "combat" ? this.combatReady()
        : f.mode === "cannon" ? this.cannonReady()
        : f.mode === "fight" ? this.canTrainStyle(f.skill)
        : f.mode === "tan" ? !!this.pickTanJob()
        : f.mode === "superheat" ? (!!this.pickSuperheatJob() && !this.pickSuperheatJob().needCoal)
        : f.mode === "smelt" ? (!!this.pickSmeltJob() && !this.pickSmeltJob().needCoal && !this.pickSuperheatJob())
        : f.mode === "coal_resupply" ? (!!(this.pickSuperheatJob()?.needCoal || this.pickSmeltJob()?.needCoal))
        : f.mode === "anvil" ? !!this.pickAnvilJob()
        : f.mode === "jewelry" ? !!this.pickJewelryJob()
        : f.mode === "enchant" ? !!this.pickEnchantJob()
        : f.mode === "runecraft" ? (this.pickRunecraftPlan()?.kind === "runecraft")
        : f.mode === "talisman_hunt" ? (this.pickRunecraftPlan()?.kind === "talisman_hunt")
        : f.mode === "mine_essence" ? (this.pickRunecraftPlan()?.kind === "mine_essence")
        : f.mode === "agility" ? !!this.pickAgilityCourse()
        : f.mode === "thieving" ? !!this.pickThievingTarget()
        : f.mode === "firemaking" ? !!this.pickFiremakingJob()
        : f.mode === "bank_spin" ? !!this.pickTrainRecipe(f.skill)
        : f.mode === "bank" ? (!!this.pickTrainRecipe(f.skill) || (f.skill === "crafting" && (!!this.pickTanJob() || !!this.pickJewelryJob())) || (f.skill === "smithing" && (!!this.pickSuperheatJob() || !!this.pickAnvilJob() || !!this.pickSmeltJob())) || (f.skill === "magic" && !!this.pickEnchantJob()) || (f.skill === "runecraft" && this.pickRunecraftPlan()?.kind === "runecraft") || (f.skill === "firemaking" && !!this.pickFiremakingJob()))
        : !!this.bestSourceFor(f.skill);
      if (finished || !stillRunnable) {
        this.log(`focus finished: ${f.skill} at ${Skills.level(f.skill)} (${n(xpOf(f.skill))} xp)${stillRunnable ? "" : " - nothing left to train it with"}`);
        this.focus = null;
      } else {
        return f;
      }
      }
    }

    const open = this.reports.filter((row) => xpOf(row.skill) < MAX_XP && !this.isSkillDisabled(row.skill));

    const pickedFocus = this.selectNextFocusPass(open);
    return pickedFocus ? this.attachFocusGoal(pickedFocus) : null;
  },

  selectNextFocusPass(open) {
    const preferBankedXp = this.isBankedXpPriority();

    // Rank all skills with executable cached-bank Game Plans (quest requirements first, then Normal XP/hr or Banked XP).
    const bankCandidates = [];
    for (const row of open) {
      const sp = this.skillPlans.get(row.skill);
      const canTan = row.skill === "crafting" && !!this.pickTanJob();
      const canJewelry = row.skill === "crafting" ? this.pickJewelryJob() : null;
      const canSuperheat = row.skill === "smithing" ? this.pickSuperheatJob() : null;
      const canSmelt = row.skill === "smithing" ? this.pickSmeltJob() : null;
      const canAnvil = row.skill === "smithing" ? this.pickAnvilJob() : null;
      const canEnchant = row.skill === "magic" ? this.pickEnchantJob() : null;
      const rcPlan = row.skill === "runecraft" ? this.pickRunecraftPlan() : null;
      const canRunecraft = rcPlan?.kind === "runecraft" ? rcPlan : null;
      const canFiremaking = row.skill === "firemaking" ? this.pickFiremakingJob() : null;
      const trainChoice = this.pickTrainRecipe(row.skill);
      if (!canTan && !canJewelry && !canSuperheat && !canSmelt && !canAnvil && !canEnchant && !canRunecraft && !canFiremaking && !trainChoice)
        continue;
      let execRate = trainChoice ? (trainChoice.rc.rate ?? trainChoice.rc.xp * 1400) : (sp?.avgXpPerHr || 60000);
      if (canEnchant)
        execRate = Math.max(execRate, canEnchant.spell.rate);
      if (canSuperheat)
        execRate = Math.max(execRate, canSuperheat.score + 60000);
      if (canAnvil)
        execRate = Math.max(execRate, canAnvil.tier.rate);
      if (canSmelt)
        execRate = Math.max(execRate, canSmelt.score);
      if (canJewelry)
        execRate = Math.max(execRate, canJewelry.jewel.xp * 1300);
      if (canRunecraft)
        execRate = Math.max(execRate, canRunecraft.altar.rate);
      if (canFiremaking)
        execRate = Math.max(execRate, canFiremaking.log.rate);
      bankCandidates.push({
        row,
        sp,
        canTan,
        canJewelry,
        canSuperheat,
        canSmelt,
        canAnvil,
        canEnchant,
        canRunecraft,
        canFiremaking,
        trainChoice,
        questPriority: !!sp?.questPriority,
        execRate,
        bankedXp: sp?.bankedXp ?? row.banked
      });
    }

    bankCandidates.sort((a, b) =>
      (b.questPriority ? 1 : 0) - (a.questPriority ? 1 : 0)
      || (preferBankedXp ? (b.bankedXp - a.bankedXp) : (b.execRate - a.execRate))
      || (b.bankedXp - a.bankedXp)
    );

    if (bankCandidates.length) {
      const pick = bankCandidates[0];
      const sp = pick.sp;
      const planSummary = sp ? ` (plan lvl ${sp.startLevel}->${sp.endLevel}, +${n(sp.bankedXp)} xp, ~${fmtXp(sp.avgXpPerHr)}/hr)` : "";
      if (pick.row.skill === "magic" && pick.canEnchant) {
        this.focus = { skill: "magic", mode: "enchant" };
        this.log(`TRAINING FOCUS: magic ${Skills.level("magic")} - ${pick.canEnchant.spell.label} on ${itemName(pick.canEnchant.targetId)}${planSummary}`);
        return this.focus;
      }
      if (pick.row.skill === "runecraft" && pick.canRunecraft) {
        this.focus = { skill: "runecraft", mode: "runecraft" };
        this.log(`TRAINING FOCUS: runecraft ${Skills.level("runecraft")} - ${pick.canRunecraft.altar.label}${planSummary}`);
        return this.focus;
      }
      if (pick.row.skill === "firemaking" && pick.canFiremaking) {
        this.focus = { skill: "firemaking", mode: "firemaking" };
        this.log(`TRAINING FOCUS: firemaking ${Skills.level("firemaking")} - burning ${pick.canFiremaking.log.name} at ${pick.canFiremaking.spot.label}${planSummary}`);
        return this.focus;
      }
      if (pick.row.skill === "smithing") {
        // Prioritize Superheat Item (bankstanding Smithing + 53 Magic XP) ahead of furnace smelting & anvil smithing!
        if (pick.canSuperheat) {
          if (pick.canSuperheat.needCoal) {
            this.focus = { skill: "mining", mode: "coal_resupply", forSmelt: pick.canSuperheat.smelt.name };
            this.log(`TRAINING FOCUS: mining Coal to Superheat ${pick.canSuperheat.smelt.name} (need ${n(pick.canSuperheat.coalDeficit)} more coal at ${pick.canSuperheat.coalSource.label})`);
            return this.focus;
          }
          this.focus = { skill: "smithing", mode: "superheat" };
          this.log(`TRAINING FOCUS: smithing ${Skills.level("smithing")} - Superheat Item on ${pick.canSuperheat.smelt.name} (+53 Magic XP/cast)${planSummary}`);
          return this.focus;
        }
        // Fallback: Highest-ore-down furnace smelting (incl. Gold -> Jewelry & Coal resupply) then anvil
        const preferSmelt = pick.canSmelt && (!pick.canAnvil || pick.canSmelt.smelt.tier >= 5 || pick.canSmelt.needCoal || pick.canSmelt.score >= pick.canAnvil.tier.rate);
        if (preferSmelt) {
          if (pick.canSmelt.needCoal) {
            this.focus = { skill: "mining", mode: "coal_resupply", forSmelt: pick.canSmelt.smelt.name };
            this.log(`TRAINING FOCUS: mining Coal for ${pick.canSmelt.smelt.name} (need ${n(pick.canSmelt.coalDeficit)} more coal at ${pick.canSmelt.coalSource.label})`);
            return this.focus;
          }
          this.focus = { skill: "smithing", mode: "smelt" };
          this.log(`TRAINING FOCUS: smithing ${Skills.level("smithing")} - smelting ${pick.canSmelt.smelt.name}${planSummary}`);
          return this.focus;
        }
        if (pick.canAnvil) {
          this.focus = { skill: "smithing", mode: "anvil" };
          this.log(`TRAINING FOCUS: smithing ${Skills.level("smithing")} - smithing ${pick.canAnvil.tier.label} bars${planSummary}`);
          return this.focus;
        }
      }
      if (pick.row.skill === "crafting") {
        // Cut uncut gems first (fastest XP + produces cut gems for jewelry), then jewelry/stringing/dhide/tanning
        const isCutGem = pick.trainChoice?.rc?.name?.startsWith("Cut ");
        const isStringAmulet = !!pick.trainChoice?.rc?.stringAmulet;
        if (!isCutGem && !isStringAmulet && pick.canJewelry && (!pick.trainChoice || pick.trainChoice.plan?.kind === "jewelry" || (pick.trainChoice.rc.rate ?? 0) <= pick.canJewelry.jewel.xp * 1350)) {
          this.focus = { skill: "crafting", mode: "jewelry" };
          this.log(`TRAINING FOCUS: crafting ${Skills.level("crafting")} - crafting ${pick.canJewelry.jewel.name} (mixed enchantable priority)${planSummary}`);
          return this.focus;
        }
        if (pick.canTan && (!pick.trainChoice || (pick.trainChoice.rc.rate ?? 0) < 60000)) {
          this.focus = { skill: "crafting", mode: "tan" };
          this.log(`TRAINING FOCUS: crafting ${Skills.level("crafting")} - tanning cached hides first${planSummary}`);
          return this.focus;
        }
      }
      if (pick.trainChoice?.plan?.kind === "bank_spin") {
        this.focus = { skill: pick.row.skill, mode: "bank_spin" };
        this.log(`TRAINING FOCUS: ${pick.row.skill} ${Skills.level(pick.row.skill)} - spinning cached bank flax/wool${planSummary}`);
        return this.focus;
      }
      this.focus = { skill: pick.row.skill, mode: "bank" };
      this.log(`TRAINING FOCUS: ${pick.row.skill} ${Skills.level(pick.row.skill)} - executing bank Game Plan${planSummary}`);
      return this.focus;
    }

    const rcPlanReady = open.some((row) => row.skill === "runecraft") ? this.pickRunecraftPlan() : null;
    if (rcPlanReady && (rcPlanReady.kind === "talisman_hunt" || rcPlanReady.kind === "mine_essence" || rcPlanReady.kind === "runecraft")) {
      const lowestGatherLvl = Math.min(99, ...["woodcutting", "fishing", "mining"].filter((s) => open.some((r) => r.skill === s)).map((s) => Skills.level(s)));
      const rcLvl = Skills.level("runecraft");
      if (rcPlanReady.kind === "runecraft" || rcLvl <= lowestGatherLvl + 10) {
        this.focus = { skill: "runecraft", mode: rcPlanReady.kind };
        if (rcPlanReady.kind === "talisman_hunt")
          this.log(`TRAINING FOCUS: runecraft ${rcLvl} - hunting ${itemName(rcPlanReady.talismanId)} at ${rcPlanReady.spot.label}`);
        else if (rcPlanReady.kind === "mine_essence")
          this.log(`TRAINING FOCUS: runecraft ${rcLvl} - mining Rune essence via ${rcPlanReady.teleporter.label} for ${rcPlanReady.altar.label}`);
        else
          this.log(`TRAINING FOCUS: runecraft ${rcLvl} - crafting at ${rcPlanReady.altar.label}`);
        return this.focus;
      }
    }

    const agilCourse = open.some((row) => row.skill === "agility") ? this.pickAgilityCourse() : null;
    if (agilCourse) {
      const agilLvl = Skills.level("agility");
      const needForQuest = this.shouldPrepQuests() && this.questStatuses.some((qs) => qs.state === "NEEDS_SKILLS" && (qs.quest.skills?.agility ?? 0) > agilLvl);
      const lowestGatherLvl = Math.min(99, ...["woodcutting", "fishing", "mining"].filter((s) => open.some((r) => r.skill === s)).map((s) => Skills.level(s)));
      if (needForQuest || agilLvl <= lowestGatherLvl + 5) {
        this.focus = this.attachFocusGoal({ skill: "agility", mode: "agility", course: agilCourse });
        this.log(`TRAINING FOCUS: agility ${agilLvl}${this.formatFocusGoalTag(this.focus)} at ${this.agilityCourseLabel(agilCourse)}${needForQuest ? " (Troll Stronghold unlock)" : ""}`);
        return this.focus;
      }
    }

    const thievTarget = open.some((row) => row.skill === "thieving") ? this.pickThievingTarget() : null;
    if (thievTarget) {
      const thievLvl = Skills.level("thieving");
      const lowestGatherLvl = Math.min(99, ...["woodcutting", "fishing", "mining"].filter((s) => open.some((r) => r.skill === s)).map((s) => Skills.level(s)));
      if (thievLvl <= lowestGatherLvl + 5) {
        const untilLevel = thievTarget.nextLvl ?? 99;
        this.focus = { skill: "thieving", mode: "thieving", untilLevel };
        this.log(`TRAINING FOCUS: thieving ${thievLvl} -> ${untilLevel} at ${thievTarget.label}`);
        return this.focus;
      }
    }

    if (open.some((row) => row.skill === "ranged") && this.cannonReady()) {
      this.focus = { skill: "ranged", mode: "cannon" };
      this.log(`TRAINING FOCUS: ranged ${Skills.level("ranged")} with the Dwarf Multi-Cannon at ${this.cannonSpotInfo()?.label}`);
      return this.focus;
    }

    const gatherable = ["woodcutting", "fishing", "mining"]
      .filter((skill) => open.some((row) => row.skill === skill) && this.bestSourceFor(skill))
      .sort((a, b) => Skills.level(a) - Skills.level(b));

    // Melee: fight when it is the weakest area (or the only thing left); fish for food first when the tier needs it.
    const meleeOpen = open.some((row) => MELEE_SKILLS.includes(row.skill));
    if (meleeOpen && !this.isCombatOff()) {
      const tier = this.combatTier();
      const lowestGather = gatherable.length ? Skills.level(gatherable[0]) : 99;
      const wantCombat = this.meleeAvg() <= lowestGather + 10;
      const style = this.pickStyleToTrain(open, lowestGather, !!tier && wantCombat);
      if (style)
        return this.focusOnStyle(style);
      if (tier && wantCombat) {
        if (this.isHubTradeEnabled() && this.settings.bool("buyGear", false))
          this.requestGear();
        if (this.combatReady()) {
          const avg = this.meleeAvg();
          this.focus = this.attachFocusGoal({ skill: "strength", mode: "combat" });
          this.log(`TRAINING FOCUS: melee (avg ${avg.toFixed(1)})${this.formatFocusGoalTag(this.focus)} at ${tier.name}, style ${this.settings.str("meleeStyle", "minimum")}`);
          return this.focus;
        }
        if (tier.food && this.bestSourceFor("fishing") && open.some((row) => row.skill === "fishing")) {
          const lvl = Skills.level("fishing");
          this.focus = { skill: "fishing", mode: "gather", untilLevel: Math.min(99, lvl + 3), foodRun: true };
          this.log(`TRAINING FOCUS: fishing ${lvl} - food run (${this.foodCount()} food, ${tier.name} needs 8)`);
          return this.focus;
        }
      }
    }
    if (gatherable.length) {
      // Boost gather skills required by incomplete unlock quests (e.g. Family Crest Mining 40, Lost City Woodcutting 36)
      // or Ring of Forging (Mining 40 for Gold ore).
      const questGatherNeed = new Map;
      if (this.shouldPrepQuests()) {
        for (const qs of this.questStatuses) {
          if (qs.state === "NEEDS_SKILLS") {
            for (const [sk, reqLvl] of Object.entries(qs.quest.skills ?? {})) {
              if (gatherable.includes(sk) && Skills.level(sk) < reqLvl)
                questGatherNeed.set(sk, Math.max(questGatherNeed.get(sk) ?? 0, reqLvl));
            }
          }
        }
      }
      if (this.getMiningPreference() === "gold" && this.ringOfForgingCap() > 0 && (this.bankStock.get(2568) ?? 0) < 1 && gatherable.includes("mining") && Skills.level("mining") < 40)
        questGatherNeed.set("mining", Math.max(questGatherNeed.get("mining") ?? 0, 40));

      const skill = questGatherNeed.size > 0
        ? [...questGatherNeed.keys()].sort((a, b) => Skills.level(a) - Skills.level(b))[0]
        : gatherable[0];
      const lvl = Skills.level(skill);
      const next = questGatherNeed.get(skill) ?? Object.values(GATHER_SOURCES)
        .filter((src) => GATHER_SKILL[src.kind] === skill && src.kind !== "flax_spin" && !src.cookAfterCatch && src.level > lvl)
        .map((src) => src.level)
        .sort((a, b) => a - b)[0];
      this.focus = this.attachFocusGoal({ skill, mode: "gather", untilLevel: next ?? 99 });
      this.log(`TRAINING FOCUS: ${skill} ${lvl}${this.formatFocusGoalTag(this.focus)} by gathering${questGatherNeed.has(skill) ? " (unlock milestone)" : ""}`);
      return this.focus;
    }
    return null;
  },

  focusOnStyle(style) {
    this.focus = this.attachFocusGoal({ skill: style, mode: "fight" });
    this.log(`TRAINING FOCUS: ${style} ${Skills.level(style)}${this.formatFocusGoalTag(this.focus)} with ${style === "magic" ? "strike spells" : "bow and arrows"}`);
    return this.focus;
  },

  launchFocusMode(mode, focus) {
    const startCoalResupply = (pick, labelPrefix = "") => {
      this.focus = { skill: "mining", mode: "coal_resupply", forSmelt: pick.smelt.name };
      this.mode = "gather";
      this.jobTripsDone = 0;
      this.activeJob = {
        id: 453,
        qty: pick.coalDeficit,
        source: pick.coalSource,
        training: true,
        coalResupply: true,
        coalTarget: pick.coalTarget,
        forSmelt: pick.smelt.name
      };
      this.meshClaimSpot(pick.coalSource.spotKey ?? this.gatherSpotKey(453, pick.coalSource.tile));
      this.log(`coal resupply: mining up to ${n(pick.coalTarget)} total Coal at ${pick.coalSource.label} for ${labelPrefix}${pick.smelt.name}`);
      return true;
    };

    const launchers = {
      tan: () => {
        const tanPick = this.pickTanJob();
        if (!tanPick) return false;
        this.focus = { skill: "crafting", mode: "tan" };
        this.mode = "tan";
        this.activeJob = { type: "tan", tan: tanPick.tan, tanner: tanPick.tanner, trips: 0, fails: 0 };
        this.log(`tanning session: ${itemName(tanPick.tan.rawId)} -> ${tanPick.tan.label} at ${tanPick.tanner.label} (${n(tanPick.qty)} cached)`);
        return true;
      },
      bank_spin: () => {
        const choice = this.pickTrainRecipe(focus.skill);
        if (!choice || choice.plan?.kind !== "bank_spin") return false;
        this.focus = this.attachFocusGoal({ skill: focus.skill, mode: "bank_spin" }, focus?.skillGoal);
        this.mode = "bank_spin";
        this.activeJob = {
          type: "bank_spin",
          skill: focus.skill,
          recipe: choice.rc,
          rawId: choice.plan.rawId,
          outId: choice.plan.outId,
          wheel: choice.plan.wheel,
          trips: 0,
          fails: 0
        };
        this.log(`bank-spin session: ${choice.rc.name} at ${choice.plan.wheel.label}`);
        return true;
      },
      coal_resupply: () => {
        const smPick = this.pickSuperheatJob()?.needCoal ? this.pickSuperheatJob() : this.pickSmeltJob();
        if (!smPick || !smPick.needCoal || !smPick.coalSource) return false;
        return startCoalResupply(smPick);
      },
      superheat: () => {
        const shPick = this.pickSuperheatJob();
        if (!shPick) return false;
        if (shPick.needCoal && shPick.coalSource)
          return startCoalResupply(shPick, "Superheat ");
        if (shPick.smelt.key === "steel")
          this.steelRunActive = true;
        this.focus = this.attachFocusGoal({ skill: "smithing", mode: "superheat" }, focus?.skillGoal);
        this.mode = "superheat";
        this.activeJob = { type: "superheat", smelt: shPick.smelt, trips: 0, fails: 0 };
        this.log(`superheat session: ${shPick.smelt.name} right at bank (Smithing + Magic)`);
        return true;
      },
      smelt: () => {
        const smPick = this.pickSmeltJob();
        if (!smPick) return false;
        if (smPick.needCoal && smPick.coalSource)
          return startCoalResupply(smPick);
        if (smPick.smelt.key === "steel")
          this.steelRunActive = true;
        this.focus = this.attachFocusGoal({ skill: "smithing", mode: "smelt" }, focus?.skillGoal);
        this.mode = "smelt";
        this.activeJob = { type: "smelt", smelt: smPick.smelt, furnace: smPick.furnace, trips: 0, fails: 0 };
        this.log(`smelting session: ${smPick.smelt.name} at ${smPick.furnace.label}`);
        return true;
      },
      anvil: () => {
        const anPick = this.pickAnvilJob();
        if (!anPick) return false;
        this.focus = this.attachFocusGoal({ skill: "smithing", mode: "anvil" }, focus?.skillGoal);
        this.mode = "anvil";
        this.activeJob = { type: "anvil", tier: anPick.tier, product: anPick.product, anvil: anPick.anvil, trips: 0, fails: 0 };
        this.log(`anvil session: ${anPick.tier.label} bars at ${anPick.anvil.label}`);
        return true;
      },
      jewelry: () => {
        const jPick = this.pickJewelryJob();
        if (!jPick) return false;
        this.focus = this.attachFocusGoal({ skill: "crafting", mode: "jewelry" }, focus?.skillGoal);
        this.mode = "jewelry";
        this.activeJob = { type: "jewelry", jewel: jPick.jewel, furnace: jPick.furnace, priorityCap: jPick.priorityCap ?? null, priorityReason: jPick.priorityReason ?? null, trips: 0, fails: 0 };
        this.log(`jewelry session: ${jPick.jewel.name}${jPick.priorityReason ? ` [priority: ${jPick.priorityReason}]` : (jPick.jewel.enchantable ? " (enchantable)" : "")} at ${jPick.furnace.label}`);
        return true;
      },
      enchant: () => {
        const enPick = this.pickEnchantJob();
        if (!enPick) return false;
        this.focus = this.attachFocusGoal({ skill: "magic", mode: "enchant" }, focus?.skillGoal);
        this.mode = "enchant";
        this.activeJob = { type: "enchant", spell: enPick.spell, targetId: enPick.targetId, priorityCap: enPick.priorityCap ?? null, priorityReason: enPick.priorityReason ?? null, trips: 0, fails: 0 };
        this.log(`enchant session: ${enPick.spell.label} on ${itemName(enPick.targetId)}${enPick.priorityReason ? ` [priority: ${enPick.priorityReason}]` : ""}`);
        return true;
      },
      runecraft: () => {
        const rcPlan = this.pickRunecraftPlan();
        if (!rcPlan) return false;
        if (rcPlan.kind === "talisman_hunt") {
          this.focus = { skill: "runecraft", mode: "talisman_hunt" };
          this.mode = "talisman_hunt";
          this.activeJob = {
            type: "talisman_hunt",
            talismanId: rcPlan.talismanId,
            altar: rcPlan.altar,
            spot: rcPlan.spot,
            phase: "bank",
            startedAt: Date.now(),
            tries: 0,
            walkTries: 0,
            idle: 0,
            styleAt: 0
          };
          this.log(`talisman hunt: farming ${itemName(rcPlan.talismanId)} from ${rcPlan.spot.label}`);
          return true;
        }
        if (rcPlan.kind === "mine_essence") {
          this.focus = { skill: "runecraft", mode: "mine_essence" };
          this.mode = "mine_essence";
          this.activeJob = {
            type: "mine_essence",
            teleporter: rcPlan.teleporter,
            altar: rcPlan.altar,
            trips: 0,
            fails: 0
          };
          this.log(`essence mining: mining Rune essence via ${rcPlan.teleporter.label} for ${rcPlan.altar.label}`);
          return true;
        }
        this.focus = this.attachFocusGoal({ skill: "runecraft", mode: "runecraft" }, focus?.skillGoal);
        this.mode = "runecraft";
        this.activeJob = { type: "runecraft", altar: rcPlan.altar, trips: 0, fails: 0 };
        this.log(`runecraft session: ${rcPlan.altar.label} (${itemName(rcPlan.altar.runeId)})`);
        return true;
      },
      agility: () => {
        const course = this.pickAgilityCourse();
        if (!course) return false;
        this.mode = "agility";
        this.activeJob = {
          type: "agility",
          course,
          phase: course === "brimhaven" ? (isBrimhavenArenaTile(localTile()) ? "arena" : "bank") : "walk",
          startedAt: Date.now(),
          fails: 0,
          lastXp: Skills.xp("agility"),
          lastXpAt: Date.now(),
          noXpRounds: 0
        };
        this.log(`agility: ${this.agilityCourseLabel(course)} (lvl ${Skills.level("agility")}${this.formatFocusGoalTag(this.focus)})`);
        return true;
      },
      thieving: () => {
        const target = this.pickThievingTarget();
        if (!target) return false;
        this.mode = "thieving";
        this.activeJob = {
          type: "thieving",
          target,
          startedAt: Date.now(),
          fails: 0,
          lastXp: Skills.xp("thieving"),
          lastXpAt: Date.now(),
          noXpRounds: 0
        };
        this.meshClaimSpot(this.currentMeshSpotKey());
        this.log(`thieving: ${target.label} (lvl ${Skills.level("thieving")}${this.formatFocusGoalTag(this.focus)})`);
        return true;
      },
      firemaking: () => {
        const fmPick = this.pickFiremakingJob();
        if (!fmPick) return false;
        this.focus = this.attachFocusGoal({ skill: "firemaking", mode: "firemaking" }, focus?.skillGoal);
        this.mode = "firemaking";
        let fmLaneIdx = this.firemaking.laneIdx % fmPick.spot.lanes.length;
        if (this.isMeshEnabled() && fmPick.spot.lanes.length > 1) {
          const ranked = fmPick.spot.lanes
            .map((_, i) => {
              const k = `fm:${lcName(fmPick.spot.label)}:${i}`;
              return { i, peers: this.meshPeerCountAtSpot(k), tb: this.meshSpotTieBreak(k) };
            })
            .sort((a, b) => a.peers - b.peers || a.tb - b.tb || a.i - b.i);
          if (ranked[0].i !== fmLaneIdx && ranked[0].peers < this.meshPeerCountAtSpot(`fm:${lcName(fmPick.spot.label)}:${fmLaneIdx}`)) {
            this.mesh.spotAvoids++;
            this.log(`mesh spread: choosing Firemaking lane #${ranked[0].i + 1} at ${fmPick.spot.label}`);
          }
          fmLaneIdx = ranked[0].i;
        }
        this.activeJob = {
          type: "firemaking",
          log: fmPick.log,
          spot: fmPick.spot,
          laneIdx: fmLaneIdx,
          trips: 0,
          fails: 0
        };
        this.meshClaimSpot(`fm:${lcName(fmPick.spot.label)}:${fmLaneIdx}`);
        this.log(`firemaking session: burning ${fmPick.log.name} at ${fmPick.spot.label}`);
        return true;
      },
      cannon: () => {
        const spot = this.cannonSpotInfo();
        if (!spot) return false;
        this.mode = "cannon";
        this.activeJob = { type: "cannon", phase: "bank", spot, startedAt: Date.now(), tries: 0 };
        this.cannon.noXpRounds = 0;
        this.log(`cannon: ${spot.label}${this.formatFocusGoalTag(this.focus)}`);
        return true;
      },
      combat: () => {
        const tier = this.combatTier();
        if (!tier) return false;
        this.startCombatTraining(tier);
        this.log(`combat: ${tier.name}${this.formatFocusGoalTag(this.focus)}`);
        return true;
      },
      fight: () => this.startStyleTraining(focus.skill),
      gather: () => {
        const trainer = this.bestSourceFor(focus.skill);
        if (!trainer) return false;
        this.mode = "gather";
        this.jobTripsDone = 0;
        this.activeJob = { id: trainer.id, qty: 2700, source: trainer.source, training: true };
        this.meshClaimSpot(trainer.source.spotKey ?? this.gatherSpotKey(trainer.id, trainer.source.tile ?? trainer.source.flaxTile));
        this.log(`training ${focus.skill} ${Skills.level(focus.skill)}${this.formatFocusGoalTag(this.focus)} at ${trainer.source.label}`);
        return true;
      }
    };
    launchers.talisman_hunt = launchers.runecraft;
    launchers.mine_essence = launchers.runecraft;

    const fn = launchers[mode];
    return fn ? fn() : null;
  },

  startTrainJob() {
    const focus = this.ensureFocus();
    if (!focus)
      return false;

    if (focus.mode !== "bank") {
      const launched = this.launchFocusMode(focus.mode, focus);
      if (launched === true) {
        const snapTask = this.captureCurrentTaskState();
        if (snapTask)
          this.lockSkillTask(snapTask);
        return true;
      }
      if (launched === false) {
        this.focus = null;
        return false;
      }
    }

    // If Crafting has raw hides and no high-speed tanned leather left, pivot into tanning automatically.
    if (focus.skill === "crafting" && !this.pickTrainRecipe("crafting")) {
      if (this.launchFocusMode("tan", focus) === true)
        return true;
    }

    const choice = this.pickTrainRecipe(focus.skill);
    if (!choice) {
      this.focus = null;
      return false;
    }
    if (choice.plan?.kind && choice.plan.kind !== "train") {
      const launched = this.launchFocusMode(choice.plan.kind, focus);
      if (launched === true)
        return true;
      this.focus = null;
      return false;
    }
    const { rc, plan: recipePlan } = choice;
    const sets = this.recipeSetsPerTrip(recipePlan);
    this.mode = "train";
    this.activeJob = {
      type: "train",
      skill: focus.skill,
      skillGoal: focus.skillGoal ?? this.computeSkillStopTarget(focus.skill),
      recipe: rc,
      steps: recipePlan.steps,
      per: recipePlan.per,
      tools: recipePlan.tools,
      sets,
      trips: 0,
      stepIdx: 0,
      stuck: 0
    };
    const snapTask = this.captureCurrentTaskState();
    if (snapTask)
      this.lockSkillTask(snapTask);
    this.log(`training ${focus.skill} ${Skills.level(focus.skill)}${this.formatFocusGoalTag(this.focus)}: ${rc.name} (${rc.xp} xp, ~${fmtXp(rc.rate ?? rc.xp * 1400)}/hr), ${sets} per trip`);
    return true;
  }
};
