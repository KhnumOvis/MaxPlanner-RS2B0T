// src/mesh/quartermaster/ownership.js: Bank + inventory + equipment ownership index & gear-tier checks
import { Bank, Equipment, Inventory } from "@rs2b0t/api";
import { COMBAT_MELEE_SLOTS, COMBAT_RANGED_SLOTS } from "../../data/combat.js";
import { itemName, lcName } from "../../data/items.js";
import { TOOL_TIER_CATALOG } from "../../data/world.js";

// Item equivalence sets so full bank scan never buys duplicates of equivalent items
export var QM_EQUIVALENTS = {
  1079: [1093], // Rune plateskirt satisfies Rune platelegs
  1731: [1704, 1706, 1708, 1710, 1712], // Any Amulet of glory satisfies Amulet of power
  1725: [1731, 1704, 1706, 1708, 1710, 1712], // Power or Glory satisfies Amulet of strength
  1201: [1187], // Dragon sq shield satisfies Rune kiteshield
  179: [2446, 175, 177] // Any Antipoison dose satisfies Family Crest Antipoison(1)
};

export const qmOwnershipMethods = {
  // ---- Full Bank + Inventory + Equipment Ownership Scanner ------------------------------------
  createOwnershipIndex(peerNames = null) {
    const byId = new Map();
    const byName = new Map();
    const addEntry = (id, name, count) => {
      const qty = Math.max(0, Number(count ?? 1) || 0);
      if (qty <= 0)
        return;
      if (typeof id === "number" && id > 0) {
        const normId = this.normalizeItemId({ id, name });
        byId.set(normId, (byId.get(normId) ?? 0) + qty);
        if (id !== normId)
          byId.set(id, (byId.get(id) ?? 0) + qty);
      }
      const nm = lcName(name || peerNames?.get(id) || (typeof id === "number" ? (this.idNames.get(id) ?? itemName(id)) : ""));
      if (nm)
        byName.set(nm, (byName.get(nm) ?? 0) + qty);
    };
    return { byId, byName, addEntry };
  },

  buildFullOwnershipIndex(liveBankItems = null) {
    const { byId, byName, addEntry } = this.createOwnershipIndex();

    if (Array.isArray(liveBankItems)) {
      for (const item of liveBankItems) {
        if (item)
          addEntry(item.id, item.name, item.count ?? 1);
      }
    } else if (Bank.isOpen()) {
      for (const item of Bank.items()) {
        if (item)
          addEntry(item.id, item.name, item.count ?? 1);
      }
    } else {
      for (const [id, qty] of this.cachedBankOnly)
        addEntry(id, this.idNames.get(id) ?? itemName(id), qty);
    }

    for (const item of Inventory.items()) {
      if (item)
        addEntry(item.id, item.name, item.count ?? 1);
    }
    for (const item of Equipment.items()) {
      if (item)
        addEntry(item.id, item.name, item.count ?? 1);
    }
    return { byId, byName };
  },

  ownsExactItem(idx, id, name = "") {
    if ((idx.byId.get(id) ?? 0) > 0)
      return true;
    const nm = lcName(name || this.idNames.get(id) || itemName(id));
    if (nm && (idx.byName.get(nm) ?? 0) > 0)
      return true;
    const eqs = QM_EQUIVALENTS[id];
    if (Array.isArray(eqs)) {
      for (const eqId of eqs) {
        if ((idx.byId.get(eqId) ?? 0) > 0)
          return true;
        const eqNm = lcName(this.idNames.get(eqId) || itemName(eqId));
        if (eqNm && (idx.byName.get(eqNm) ?? 0) > 0)
          return true;
      }
    }
    return false;
  },

  ownsToolTierOrHigher(idx, kind, targetRank) {
    for (const t of TOOL_TIER_CATALOG[kind] ?? []) {
      if (t.rank >= targetRank && this.ownsExactItem(idx, t.id, t.name))
        return true;
    }
    return false;
  },

  qmCanWearEntry(entry, levels, quests) {
    if (!entry)
      return false;
    if (entry.reqQuest) {
      const q = quests ?? {};
      const qk = String(entry.reqQuest).toLowerCase();
      if (qk === "lost city" && !q.lostCity)
        return false;
      if (qk === "dragon slayer" && !q.dragonSlayer)
        return false;
      if (qk === "heroes' quest" && !q.heroesQuest)
        return false;
      if (qk === "legends' quest" && !q.legendsQuest)
        return false;
    }
    if (entry.reqs && typeof entry.reqs === "object") {
      for (const [sk, reqLvl] of Object.entries(entry.reqs)) {
        const have = Math.max(1, Number(levels?.[sk] ?? 1) || 1);
        if (have < reqLvl)
          return false;
      }
      return true;
    }
    if (entry.skill && entry.req) {
      const have = Math.max(1, Number(levels?.[entry.skill] ?? 1) || 1);
      return have >= entry.req;
    }
    return true;
  },

  qmBestOwnedTierInSlot(idx, slot, style = "melee") {
    const list = (style === "ranged" ? COMBAT_RANGED_SLOTS[slot] : COMBAT_MELEE_SLOTS[slot]) ?? [];
    let bestTier = 0;
    for (const e of list) {
      if (e.tier > bestTier && this.ownsExactItem(idx, e.id, e.name))
        bestTier = e.tier;
    }
    return bestTier;
  },

  ownsGearSlotOrHigher(idx, slot, targetTier, style = "melee") {
    return this.qmBestOwnedTierInSlot(idx, slot, style) >= targetTier;
  },

  mergePeerSkillAndQuestTelemetry(cache, peer, dg) {
    const mergedLevels = {};
    for (const src of [cache?.levels, dg?.levels, peer?.levels]) {
      if (!src || typeof src !== "object")
        continue;
      for (const [sk, val] of Object.entries(src)) {
        const num = Number(val);
        if (Number.isFinite(num) && num > (mergedLevels[sk] ?? 0))
          mergedLevels[sk] = num;
      }
    }
    const mergedQuests = {};
    for (const src of [cache?.quests, dg?.quests, peer?.quests]) {
      if (!src || typeof src !== "object")
        continue;
      for (const [k, v] of Object.entries(src)) {
        if (typeof v === "boolean")
          mergedQuests[k] = Boolean(mergedQuests[k] || v);
        else if (typeof v === "number" && Number.isFinite(v))
          mergedQuests[k] = Math.max(mergedQuests[k] ?? 0, v);
      }
    }
    return { levels: mergedLevels, quests: mergedQuests };
  },

  // Build full ownership index directly from another peer's shared bank + inventory + equipment cache!
  buildOwnershipIndexFromPeerCache(cache) {
    const peerNames = new Map(Array.isArray(cache?.names) ? cache.names : []);
    const { byId, byName, addEntry } = this.createOwnershipIndex(peerNames);

    for (const row of cache?.bank ?? []) {
      if (Array.isArray(row))
        addEntry(row[0], peerNames.get(row[0]) || "", row[1]);
    }
    for (const row of cache?.inv ?? []) {
      if (Array.isArray(row))
        addEntry(row[0], row[2] || peerNames.get(row[0]) || "", row[1]);
    }
    for (const row of cache?.equip ?? []) {
      if (Array.isArray(row))
        addEntry(row[0], row[2] || peerNames.get(row[0]) || "", row[1]);
    }
    return { byId, byName };
  }
};
