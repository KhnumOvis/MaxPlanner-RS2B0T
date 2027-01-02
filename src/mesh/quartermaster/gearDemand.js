// src/mesh/quartermaster/gearDemand.js: Skill- & quest-aware gear/tool need calculator for fleet planning
import { Bank } from "@rs2b0t/api";
import { COMBAT_MELEE_SLOTS, COMBAT_RANGED_SLOTS } from "../../data/combat.js";
import { itemName } from "../../data/items.js";
import { isQuestComplete } from "../../data/quests.js";
import { TOOL_TIER_CATALOG } from "../../data/world.js";
import { CANNONBALL_ID, CANNON_ASK_BALLS, CANNON_PART_IDS, QM_CORE_TOOLS } from "./qmConstants.js";

// Practical woodcutting axe / mining pickaxe tiers (skipping Black axe in favor of Steel at lvl 6 since Steel is widely stocked)
var QM_PRACTICAL_AXE_RANKS = new Set([7, 6, 5, 3, 2]); // Rune(41), Addy(31), Mith(21), Steel(6), Iron(1)
var QM_PRACTICAL_PICK_RANKS = new Set([6, 5, 4, 3, 2]); // Rune(41), Addy(31), Mith(21), Steel(6), Iron(1)

// Rare/ultra-expensive drop-only Dragon pieces QM does not auto-buy (still recognized as owned if a peer has one!)
// From rune on a bot waits for the real thing and gets nothing weaker in the meantime.
var QM_NO_STAND_IN_TIER = 7;
var QM_SKIP_BUY_GEAR_IDS = new Set([1187, 1149, 1377, 1434]);

export const qmGearDemandMethods = {
  // Unified skill- & quest-aware gear/tool need calculator shared by self (`buildFleetGearNeeds`) AND Quartermaster fleet planning!
  // Supports Melee (all 6 slots incl. Rune chainbody pre-Dragon Slayer & equivalent fallback detection),
  // Ranged (Studded / Green-Black d'hide / Coif), and shop-fallback sourcing when hub trading is OFF.
  computeGearNeedsForAccount(idx, levels, quests, opts = {}) {
    const lvl = (skill) => Math.max(1, Number(levels?.[skill] ?? 1) || 1);
    const out = [];
    const seen = new Set();
    const canSourceId = typeof opts.canSourceId === "function" ? opts.canSourceId : null;
    const pushNeed = (id, cat, estCost, prio) => {
      if (!id || seen.has(id))
        return;
      seen.add(id);
      out.push({ id, qty: 1, cat, estCost: Math.max(10, Math.round(estCost || 100)), prio });
    };

    // 1. Best unlocked Woodcutting Axe & Mining Pickaxe (with shop/spare fallback when hub buying is OFF!)
    {
      const pickTool = (kind, skillLvl, practicalRanks, prio) => {
        const list = (TOOL_TIER_CATALOG[kind] ?? []).filter((t) => skillLvl >= t.req && practicalRanks.has(t.rank));
        if (!list.length)
          return;
        const ownedBest = (TOOL_TIER_CATALOG[kind] ?? []).find((t) => this.ownsExactItem(idx, t.id, t.name))?.rank ?? 0;
        const top = list[0];
        if (ownedBest >= top.rank)
          return;
        let chosen = top;
        if (!/^Rune /.test(top.name) && canSourceId && !canSourceId(top.id)) {
          const fallback = list.find((t) => t.rank > ownedBest && canSourceId(t.id));
          if (fallback)
            chosen = fallback;
        }
        const est = this.referencePrice(chosen.id) ?? (chosen.shopCost || chosen.hubEst || 500);
        pushNeed(chosen.id, "tool", est, prio);
      };
      pickTool("axe", lvl("woodcutting"), QM_PRACTICAL_AXE_RANKS, 100);
      pickTool("pickaxe", lvl("mining"), QM_PRACTICAL_PICK_RANKS, 98);
    }

    // 2. Core skilling tools (only if completely absent across bank + inv + equip)
    for (const tool of QM_CORE_TOOLS) {
      if (tool.skill && lvl(tool.skill) < tool.req)
        continue;
      if (!this.ownsExactItem(idx, tool.id, tool.name)) {
        pushNeed(tool.id, "tool", this.referencePrice(tool.id) ?? tool.estCost, tool.prio);
      }
    }

    // 3. Melee combat equipment across all 6 slots (using full COMBAT_MELEE_SLOTS + quest unlocks + shop fallback!)
    if (opts.useCombat !== false) {
      const slotPrio = { weapon: 95, amulet: 85, legs: 80, helm: 78, shield: 76, body: 74 };

      for (const slot of ["weapon", "amulet", "legs", "helm", "shield", "body"]) {
        const list = (COMBAT_MELEE_SLOTS[slot] ?? []).filter((e) => {
          if (QM_SKIP_BUY_GEAR_IDS.has(e.id))
            return false;
          if (slot !== "amulet" && e.tier <= 1)
            return false; // Skip Bronze starter items
          if (slot === "amulet" && e.tier > 4)
            return false; // Target Amulet of power (tier 4); owned Glory (tier 5) is better already
          return this.qmCanWearEntry(e, levels, quests);
        });
        if (!list.length)
          continue;

        const ownedTier = this.qmBestOwnedTierInSlot(idx, slot, "melee");
        let top = list[0];
        if (ownedTier >= top.tier)
          continue;
        // A quest just opened something nobody can supply: until somebody can, it gets what it was waiting for before that quest.
        if (top.reqQuest && canSourceId && !canSourceId(top.id))
          top = list.find((e) => e.tier > ownedTier && (!e.reqQuest || canSourceId(e.id))) ?? top;

        let chosen = top;
        if (top.tier < QM_NO_STAND_IN_TIER && canSourceId && !canSourceId(top.id)) {
          // Hub trading off & no bank spare for top tier -> pick highest wearable tier that QM CAN supply from bank spare or NPC shop!
          const fallback = list.find((e) => e.tier > ownedTier && canSourceId(e.id));
          if (fallback)
            chosen = fallback;
        }
        const est = this.referencePrice(chosen.id) ?? (chosen.cost * 2);
        pushNeed(chosen.id, "combat", est, slotPrio[slot] ?? 70);
      }
    }

    // 4. Ranged armor equipment (Studded 20+, Green/Blue/Red/Black d'hide 40-70+, Coif 20+) using live Ranged + Defence levels!
    if (opts.useRanged !== false && lvl("ranged") >= 20) {
      const rangedPrio = { body: 68, legs: 66, hands: 64, helm: 62 };
      for (const slot of ["body", "legs", "hands", "helm"]) {
        const list = (COMBAT_RANGED_SLOTS[slot] ?? []).filter((e) => {
          if (e.tier <= 2)
            return false; // Skip plain Leather/Hardleather; start at Studded (tier 3) / Coif (tier 3)
          return this.qmCanWearEntry(e, levels, quests);
        });
        if (!list.length)
          continue;

        const ownedTier = this.qmBestOwnedTierInSlot(idx, slot, "ranged");
        const top = list[0];
        if (ownedTier >= top.tier)
          continue;

        let chosen = top;
        if (canSourceId && !canSourceId(top.id)) {
          const fallback = list.find((e) => e.tier > ownedTier && canSourceId(e.id));
          if (fallback)
            chosen = fallback;
        }
        const est = this.referencePrice(chosen.id) ?? (chosen.cost * 2);
        pushNeed(chosen.id, "ranged", est, rangedPrio[slot] ?? 62);
      }
    }

    // 5. Dwarf Multicannon set & cannonballs (only when peer opts into useCannon & completed Dwarf Cannon).
    // Skip demanding cannon parts while the peer's cannon is currently placed (still allow cannonball restock!).
    if (opts.useCannon === true && isQuestComplete(quests?.["dwarf cannon"])) {
      if (!opts.cannonOut) {
        for (const partId of CANNON_PART_IDS) {
          if (!this.ownsExactItem(idx, partId, itemName(partId)))
            pushNeed(partId, "combat", this.referencePrice(partId) ?? 187500, 70);
        }
      }
      const ballCount = idx?.byId?.get?.(CANNONBALL_ID) ?? 0;
      if (ballCount < 100 && !seen.has(CANNONBALL_ID)) {
        seen.add(CANNONBALL_ID);
        out.push({ id: CANNONBALL_ID, qty: CANNON_ASK_BALLS, cat: "combat", estCost: Math.max(10, Math.round(this.referencePrice(CANNONBALL_ID) ?? 150)), prio: 68 });
      }
    }

    out.sort((a, b) => b.prio - a.prio || a.estCost - b.estCost);
    return out.slice(0, 22).map((x) => [x.id, x.qty, x.cat, x.estCost]);
  },

  // Compute exact missing tools & combat gear for this bot after scanning ALL of bank + inventory + equipment.
  buildFleetGearNeeds() {
    if (!this.hasAuditedBankOnce && !Bank.isOpen())
      return [];
    const idx = this.buildFullOwnershipIndex();
    const levels = this.buildMeshSkillsSnapshot();
    const quests = this.buildMeshQuestsSnapshot();
    return this.computeGearNeedsForAccount(idx, levels, quests, {
      useCombat: !this.isSkillDisabled("combat"),
      useRanged: !this.isSkillDisabled("ranged"),
      useCannon: !!this.settings?.bool?.("useCannon", false),
      cannonOut: !!this.isCannonOut?.() || (this.cannon?.placedAt ?? 0) > 0
    });
  }
};
