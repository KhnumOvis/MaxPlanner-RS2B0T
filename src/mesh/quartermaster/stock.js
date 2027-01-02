// src/mesh/quartermaster/stock.js: Fleet stock accounting, personal keep floors & deliverable spare counts
import { Bank, Equipment } from "@rs2b0t/api";
import { bankCount, countHeld, idsForItem, invCountById } from "../../core/abiHelpers.js";
import { COMBAT_MELEE_SLOTS, COMBAT_RANGED_SLOTS } from "../../data/combat.js";
import { COINS_ID, isStackableItemId, itemName } from "../../data/items.js";
import { normalizeQuestStatus } from "../../data/quests.js";
import { TOOL_TIER_CATALOG } from "../../data/world.js";
import { QM_CORE_TOOL_ID_SET, QM_QUEST_ANYOF } from "./qmConstants.js";

// Personal operational floors kept in QM's bank (never blocks items explicitly bought for the fleet via qmSession.boughtCounts!)
var QM_PERSONAL_KEEP_FLOOR = {
  554: 100, // Fire runes (teleport / superheat / alch)
  555: 100, // Water runes (teleport / enchant)
  556: 100, // Air runes (Camelot / Varrock teleport)
  557: 100  // Earth runes (teleport / enchant)
};
var QM_ANTIPOISON_IDS = [179, 177, 175, 2446];

export const qmStockMethods = {
  // Total deliverable QM bank spares across `id` and all QM_QUEST_ANYOF alternates (e.g. mixed Antipoison doses)
  qmTotalSpareWithAnyOf(id, liveOpenBank = false) {
    const alts = QM_QUEST_ANYOF[id];
    if (!Array.isArray(alts) || alts.length === 0)
      return this.qmSpareBankCount(id, liveOpenBank);
    const seen = new Set([id, ...alts]);
    let total = 0;
    for (const candidateId of seen)
      total += this.qmSpareBankCount(candidateId, liveOpenBank);
    return total;
  },

  // After a look into the bank: never count more for the others than there is (eaten, used up, lost in a death).
  trimFleetStock() {
    for (const [id, qty] of this.fleetStock) {
      const held = (this.cachedBankOnly.get(id) ?? 0) + countHeld(idsForItem(id));
      if (held <= 0)
        this.fleetStock.delete(id);
      else if (held < qty)
        this.fleetStock.set(id, held);
    }
  },

  // The others come first: the Quartermaster only holds back what a quest he has already begun needs.
  qmOwnReserve(id) {
    if (!this.isDesignatedQuartermaster())
      return this.questReserved.get(id) ?? 0;
    return (this.questStatuses ?? []).reduce((sum, qs) => sum
      + (normalizeQuestStatus(qs.rawStatus) === "in_progress" ? qs.reserved?.get(id) ?? 0 : 0), 0);
  },

  // How many copies of `id` the Quartermaster can safely hand out from bank:
  // Items bought, made or collected for the fleet (fleetStock, also from earlier rounds) are ALWAYS 100% deliverable,
  // while pre-existing personal gear/tools keep 1 copy for the Quartermaster unless it wears/holds a copy or owns a higher tier.
  qmSpareBankCount(id, liveOpenBank = false) {
    const inBank = (liveOpenBank && Bank.isOpen())
      ? Math.max(0, bankCount(id) - this.qmOwnReserve(id))
      : Math.max(0, (this.cachedBankOnly.get(id) ?? 0) - this.qmOwnReserve(id));
    if (inBank <= 0)
      return 0;
    if (id === COINS_ID)
      return this.qmSpareCoins();
    return Math.max(0, this.qmSpareBeforeHolds(id, inBank, liveOpenBank) - (this.ledgerHeldQty?.(id) ?? 0));
  },

  qmSpareBeforeHolds(id, inBank, liveOpenBank) {
    const fleetBought = (this.qmSession?.boughtCounts ?? this.fleetStock)?.get(id) ?? 0;

    // If QM already holds or wears 1 copy outside the bank, ALL bank copies are spare!
    const nm = this.idNames.get(id) ?? itemName(id);
    if (Equipment.contains(nm) || invCountById(id) > 0)
      return inBank;

    const idx = this.buildFullOwnershipIndex(liveOpenBank && Bank.isOpen() ? Bank.items() : null);
    let personalKeep = 0;

    const axeTier = (TOOL_TIER_CATALOG.axe ?? []).find((t) => t.id === id);
    if (axeTier) {
      const hasBetter = (TOOL_TIER_CATALOG.axe ?? []).some((t) => t.rank > axeTier.rank && this.ownsExactItem(idx, t.id, t.name));
      personalKeep = hasBetter ? 0 : 1;
    } else {
      const pickTier = (TOOL_TIER_CATALOG.pickaxe ?? []).find((t) => t.id === id);
      if (pickTier) {
        const hasBetter = (TOOL_TIER_CATALOG.pickaxe ?? []).some((t) => t.rank > pickTier.rank && this.ownsExactItem(idx, t.id, t.name));
        personalKeep = hasBetter ? 0 : 1;
      } else {
        let matchedGear = false;
        for (const slotMap of [COMBAT_MELEE_SLOTS, COMBAT_RANGED_SLOTS]) {
          for (const slot of Object.keys(slotMap)) {
            if (slot === "ammo")
              continue;
            const list = slotMap[slot] ?? [];
            const hit = list.find((e) => e.id === id);
            if (hit) {
              if (isStackableItemId(id))
                continue;
              matchedGear = true;
              const hasBetter = list.some((e) => e.tier > hit.tier && this.ownsExactItem(idx, e.id, e.name));
              personalKeep = hasBetter ? 0 : 1;
              break;
            }
          }
          if (matchedGear)
            break;
        }
        if (!matchedGear && QM_CORE_TOOL_ID_SET.has(id)) {
          personalKeep = 1;
        } else if (!matchedGear && typeof QM_PERSONAL_KEEP_FLOOR[id] === "number") {
          personalKeep = QM_PERSONAL_KEEP_FLOOR[id];
        } else if (!matchedGear && QM_ANTIPOISON_IDS.includes(id)) {
          // Keep 1 Antipoison across the dose family unless QM holds another dose in bank/pack
          const hasHigherAlt = QM_ANTIPOISON_IDS.some((altId) => {
            if (altId === id)
              return false;
            const altBank = (liveOpenBank && Bank.isOpen())
              ? Math.max(0, bankCount(altId) - this.qmOwnReserve(altId))
              : Math.max(0, (this.cachedBankOnly.get(altId) ?? 0) - this.qmOwnReserve(altId));
            return altBank > 0 || invCountById(altId) > 0;
          });
          personalKeep = hasHigherAlt ? 0 : 1;
        }
      }
    }

    return Math.min(inBank, Math.max(0, inBank - personalKeep, fleetBought));
  }
};
