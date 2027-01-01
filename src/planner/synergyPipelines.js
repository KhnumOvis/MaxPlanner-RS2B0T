// src/planner/synergyPipelines.js: Pure cross-skill production pipeline evaluator (2004scape r289)
// Zero @rs2b0t/api calls so both skillPlanner.js and accountPlan.js can share the exact same logic.
import { COMBAT_MELEE_SLOTS, COMBAT_POTIONS, COMBAT_RANGED_SLOTS, RANGED_MAGIC_CAMP_PROFILES } from "../data/combat.js";
import { isQuestComplete, normQuest } from "../data/quests.js";

const COOKABLE_FISH = [
  { rawId: 383, cookedId: 385, level: 80, label: "Shark" },
  { rawId: 371, cookedId: 373, level: 45, label: "Swordfish" },
  { rawId: 363, cookedId: 365, level: 43, label: "Bass" },
  { rawId: 377, cookedId: 379, level: 40, label: "Lobster" },
  { rawId: 359, cookedId: 361, level: 30, label: "Tuna" },
  { rawId: 331, cookedId: 329, level: 25, label: "Salmon" },
  { rawId: 335, cookedId: 333, level: 15, label: "Trout" },
  { rawId: 317, cookedId: 315, level: 1, label: "Shrimps" }
];

const FLETCH_ALCH_TIERS = [
  { key: "magic", logId: 1513, unstrungId: 70, strungId: 859, cutLvl: 85, label: "Magic longbow" },
  { key: "yew", logId: 1515, unstrungId: 66, strungId: 855, cutLvl: 70, label: "Yew longbow" },
  { key: "maple", logId: 1517, unstrungId: 62, strungId: 851, cutLvl: 55, label: "Maple longbow" }
];

const DHIDE_TIERS = [
  { rawId: 1747, tannedId: 2509, craftLvl: 84, label: "Black d'hide" },
  { rawId: 1749, tannedId: 2507, craftLvl: 77, label: "Red d'hide" },
  { rawId: 1751, tannedId: 2505, craftLvl: 71, label: "Blue d'hide" },
  { rawId: 1753, tannedId: 1745, craftLvl: 63, label: "Green d'hide" }
];

const CANNON_PARTS = [6, 8, 10, 12];

const qty = (stock, id) => (stock instanceof Map ? stock.get(id) : stock?.[id]) ?? 0;
const lvl = (levels, sk) => levels?.[sk] ?? 1;
const questDone = (quests, name) => {
  if (!quests)
    return false;
  const key = normQuest(name);
  return quests instanceof Map ? isQuestComplete(quests.get(key)) : isQuestComplete(quests[key]);
};

export function evaluateCrossSkillPipelines(stockMap, levels = {}, questMap = null, {
  foodTarget = 40,
  cookedFoodCount = 0,
  coins = 0,
  wantCannonballs = false
} = {}) {
  const out = [];

  // 1. Fishing -> Cooking -> Combat/Agility/Thieving Food Buffer
  if (cookedFoodCount < foodTarget) {
    for (const f of COOKABLE_FISH) {
      const raw = qty(stockMap, f.rawId);
      if (raw >= 1 && lvl(levels, "cooking") >= f.level) {
        out.push({
          key: "fish_cook_buffer",
          step: "cook_food_buffer",
          priority: 95,
          skills: ["cooking"],
          inputId: f.rawId,
          outputId: f.cookedId,
          count: Math.min(raw, foodTarget - cookedFoodCount),
          reason: `cook ${f.label} to refill food buffer (${cookedFoodCount}/${foodTarget})`
        });
        break;
      }
    }
  }

  // 2. Crystal Chest -> Dragonstone -> Amulet of Glory -> Fountain of Heroes recharge
  const keysReady = qty(stockMap, 989) + Math.min(qty(stockMap, 985), qty(stockMap, 987));
  if (qty(stockMap, 1704) >= 1 && questDone(questMap, "heroes' quest")) {
    out.push({
      key: "crystal_chest_to_glory",
      step: "recharge_glory",
      priority: 92,
      skills: ["magic", "crafting"],
      inputId: 1704,
      outputId: 1712,
      count: qty(stockMap, 1704),
      reason: `recharge ${qty(stockMap, 1704)} Amulet(s) of glory at Fountain of Heroes`
    });
  } else if (qty(stockMap, 1702) >= 1 && qty(stockMap, 564) >= 1 && lvl(levels, "magic") >= 68) {
    out.push({
      key: "crystal_chest_to_glory",
      step: "enchant_glory",
      priority: 90,
      skills: ["magic"],
      inputId: 1702,
      outputId: 1704,
      count: Math.min(qty(stockMap, 1702), qty(stockMap, 564)),
      reason: "Lvl-5 Enchant dragonstone amulet(s) into Glory"
    });
  } else if (qty(stockMap, 1683) >= 1 && qty(stockMap, 1759) >= 1 && lvl(levels, "crafting") >= 80) {
    out.push({
      key: "crystal_chest_to_glory",
      step: "string_dragonstone_amulet",
      priority: 88,
      skills: ["crafting"],
      inputId: 1683,
      outputId: 1702,
      count: Math.min(qty(stockMap, 1683), qty(stockMap, 1759)),
      reason: "string dragonstone amulet(s) for Lvl-5 Enchant"
    });
  } else if (qty(stockMap, 1615) >= 1 && qty(stockMap, 2357) >= 1 && qty(stockMap, 1595) >= 1 && lvl(levels, "crafting") >= 80) {
    out.push({
      key: "crystal_chest_to_glory",
      step: "craft_dragonstone_amulet",
      priority: 86,
      skills: ["crafting"],
      inputId: 1615,
      outputId: 1683,
      count: Math.min(qty(stockMap, 1615), qty(stockMap, 2357)),
      reason: "craft dragonstone amulet(s) for Glory"
    });
  } else if (qty(stockMap, 1631) >= 1 && lvl(levels, "crafting") >= 55) {
    out.push({
      key: "crystal_chest_to_glory",
      step: "cut_dragonstone",
      priority: 84,
      skills: ["crafting"],
      inputId: 1631,
      outputId: 1615,
      count: qty(stockMap, 1631),
      reason: "cut uncut dragonstone(s) for Glory pipeline"
    });
  } else if (keysReady >= 1) {
    out.push({
      key: "crystal_chest_to_glory",
      step: "crystal_chest",
      priority: 82,
      skills: ["crafting", "magic"],
      inputId: qty(stockMap, 989) > 0 ? 989 : 985,
      outputId: 1631,
      count: keysReady,
      reason: `open ${keysReady} Crystal Chest(s) for dragonstones`
    });
  }

  // 3. Cannonball smelting -> Dwarf Multi-Cannon Ranged training
  const hasCannon = CANNON_PARTS.every((id) => qty(stockMap, id) >= 1);
  if (questDone(questMap, "dwarf cannon") && lvl(levels, "smithing") >= 35 && qty(stockMap, 4) >= 1 && qty(stockMap, 2353) >= 1 && (hasCannon || wantCannonballs)) {
    out.push({
      key: "cannonball_to_ranged",
      step: "smelt_cannonballs",
      priority: 78,
      skills: ["smithing", "ranged"],
      inputId: 2353,
      outputId: 2,
      count: qty(stockMap, 2353) * 4,
      reason: `smelt ${qty(stockMap, 2353)} steel bar(s) into ${qty(stockMap, 2353) * 4} cannonballs`
    });
  }

  // 4. Woodcutting -> Fletching -> High Alch -> GP
  const nats = qty(stockMap, 561);
  for (const t of FLETCH_ALCH_TIERS) {
    if (qty(stockMap, t.strungId) >= 1 && nats >= 1 && lvl(levels, "magic") >= 55) {
      out.push({
        key: "wc_fletch_alch",
        step: "alch_bows",
        priority: 74,
        skills: ["magic"],
        inputId: t.strungId,
        outputId: 995,
        count: Math.min(qty(stockMap, t.strungId), nats),
        reason: `High Alch ${t.label}(s) for Magic XP + GP`
      });
      break;
    }
    if (qty(stockMap, t.unstrungId) >= 1 && qty(stockMap, 1777) >= 1 && lvl(levels, "fletching") >= t.cutLvl) {
      out.push({
        key: "wc_fletch_alch",
        step: "string_bows",
        priority: 72,
        skills: ["fletching", "magic"],
        inputId: t.unstrungId,
        outputId: t.strungId,
        count: Math.min(qty(stockMap, t.unstrungId), qty(stockMap, 1777)),
        reason: `string ${t.label}(s) for High Alch`
      });
      break;
    }
    if (qty(stockMap, t.logId) >= 1 && lvl(levels, "fletching") >= t.cutLvl) {
      out.push({
        key: "wc_fletch_alch",
        step: "cut_bows",
        priority: 70,
        skills: ["fletching", "magic"],
        inputId: t.logId,
        outputId: t.unstrungId,
        count: qty(stockMap, t.logId),
        reason: `cut ${t.label}(s) from banked logs`
      });
      break;
    }
  }

  // 5. Dragons -> Prayer (bones) + Crafting (tan -> bodies) + Alch
  if (qty(stockMap, 536) >= 1) {
    out.push({
      key: "dragon_to_prayer_craft_alch",
      step: "bury_dragon_bones",
      priority: 68,
      skills: ["prayer"],
      inputId: 536,
      outputId: null,
      count: qty(stockMap, 536),
      reason: `bury ${qty(stockMap, 536)} dragon bone(s)`
    });
  }
  for (const d of DHIDE_TIERS) {
    if (qty(stockMap, d.tannedId) >= 3 && lvl(levels, "crafting") >= d.craftLvl) {
      out.push({
        key: "dragon_to_prayer_craft_alch",
        step: "craft_dhide_body",
        priority: 66,
        skills: ["crafting", "magic"],
        inputId: d.tannedId,
        outputId: null,
        count: Math.floor(qty(stockMap, d.tannedId) / 3),
        reason: `craft ${d.label} body/bodies for Crafting + Alch`
      });
      break;
    }
    if (qty(stockMap, d.rawId) >= 1 && coins >= 20 && lvl(levels, "crafting") >= d.craftLvl - 6) {
      out.push({
        key: "dragon_to_prayer_craft_alch",
        step: "tan_dhide",
        priority: 64,
        skills: ["crafting"],
        inputId: d.rawId,
        outputId: d.tannedId,
        count: qty(stockMap, d.rawId),
        reason: `tan ${qty(stockMap, d.rawId)} ${d.label} hide(s)`
      });
      break;
    }
  }

  return out.sort((a, b) => b.priority - a.priority);
}

const UNENCHANTED_JEWELRY_IDS = [1637, 1639, 1641, 1643, 1645, 1656, 1694, 1696, 1698, 1700, 1702];
const ALCH_BOW_IDS = [851, 855, 859];
const GLORY_CHARGED_IDS = [1706, 1708, 1710, 1712];
const DUELING_CHARGED_IDS = [2552, 2554, 2556, 2558, 2560, 2562, 2564, 2566];
const GAMES_CHARGED_IDS = [3853, 3855, 3857, 3859, 3861, 3863, 3865, 3867];

const sumIds = (stock, ids) => ids.reduce((s, id) => s + qty(stock, id), 0);

// Phase 3: Dynamic Runecraft demand targets (Law for teleports, Nature for Superheat/Alch, Cosmic for Enchant/Orbs).
export function evaluateRuneDemand(stockMap, levels = {}, questMap = null, {
  lawBase = 50,
  natureBase = 100,
  cosmicBase = 50
} = {}) {
  if (!questDone(questMap, "rune mysteries"))
    return [];
  const rcLvl = lvl(levels, "runecraft");
  const out = [];

  const lawHave = qty(stockMap, 563);
  if (rcLvl >= 54 && lawHave < lawBase) {
    out.push({
      key: "law",
      runeId: 563,
      have: lawHave,
      target: lawBase,
      deficit: lawBase - lawHave,
      priority: 90,
      reason: `restock Law runes for teleport network (${lawHave}/${lawBase})`
    });
  }

  const superheatOre = qty(stockMap, 444) + qty(stockMap, 440);
  const alchBows = sumIds(stockMap, ALCH_BOW_IDS);
  const natureTarget = Math.min(500, Math.max(natureBase, superheatOre + alchBows));
  const natureHave = qty(stockMap, 561);
  if (rcLvl >= 44 && natureHave < natureTarget) {
    out.push({
      key: "nature",
      runeId: 561,
      have: natureHave,
      target: natureTarget,
      deficit: natureTarget - natureHave,
      priority: 85,
      reason: `restock Nature runes for Superheat/Alch (${natureHave}/${natureTarget})`
    });
  }

  const cosmicDemand = sumIds(stockMap, UNENCHANTED_JEWELRY_IDS) + qty(stockMap, 567) * 3;
  const cosmicTarget = Math.min(400, Math.max(cosmicBase, cosmicDemand));
  const cosmicHave = qty(stockMap, 564);
  const hasDramen = qty(stockMap, 772) >= 1;
  if (rcLvl >= 27 && questDone(questMap, "lost city") && hasDramen && cosmicHave < cosmicTarget) {
    out.push({
      key: "cosmic",
      runeId: 564,
      have: cosmicHave,
      target: cosmicTarget,
      deficit: cosmicTarget - cosmicHave,
      priority: 80,
      reason: `restock Cosmic runes for Enchant/Orbs (${cosmicHave}/${cosmicTarget})`
    });
  }

  return out.sort((a, b) => b.priority - a.priority || b.deficit - a.deficit);
}

// Phase 3: Charged teleport jewelry reserve status + automatic Heroes' Guild recharge trigger.
export function evaluateJewelryReserve(stockMap, questMap = null, { targetEach = 1 } = {}) {
  const gloryCharged = sumIds(stockMap, GLORY_CHARGED_IDS);
  const gloryUncharged = qty(stockMap, 1704);
  const duelingCharged = sumIds(stockMap, DUELING_CHARGED_IDS);
  const gamesCharged = sumIds(stockMap, GAMES_CHARGED_IDS);
  const heroesDone = questDone(questMap, "heroes' quest");
  const needGloryRecharge = heroesDone && gloryUncharged >= 1 && (gloryCharged < targetEach || gloryUncharged >= 2);
  return {
    gloryCharged,
    gloryUncharged,
    duelingCharged,
    gamesCharged,
    short: {
      glory: Math.max(0, targetEach - gloryCharged),
      dueling: Math.max(0, targetEach - duelingCharged),
      games: Math.max(0, targetEach - gamesCharged)
    },
    needGloryRecharge
  };
}

// Phase 3: Prefer Ring of Forging (2568) when furnace-smelting iron without Superheat.
export function shouldPreferRingOfForging(stockMap, levels = {}, { superheating = false } = {}) {
  if (superheating)
    return { action: "none", reason: "Superheat Item already smelts iron at 100%" };
  const ironOre = qty(stockMap, 440);
  if (ironOre < 10)
    return { action: "none", reason: "too little iron ore" };
  if (qty(stockMap, 2568) >= 1)
    return { action: "equip", itemId: 2568, reason: "equip Ring of forging for 100% iron smelting" };
  if (qty(stockMap, 1641) >= 1 && qty(stockMap, 564) >= 1 && lvl(levels, "magic") >= 49)
    return { action: "enchant", itemId: 1641, reason: "Lvl-3 Enchant ruby ring into Ring of forging" };
  if (qty(stockMap, 1603) >= 1 && qty(stockMap, 2357) >= 1 && qty(stockMap, 1592) >= 1 && lvl(levels, "crafting") >= 34 && lvl(levels, "magic") >= 49 && qty(stockMap, 564) >= 1)
    return { action: "craft", itemId: 1603, reason: "craft ruby ring for Ring of forging" };
  return { action: "none", reason: "no Ring of forging materials available" };
}

const pickBestPotion = (stockMap, ids) => ids.find((id) => qty(stockMap, id) >= 1) ?? null;

// Phase 4: Combat & Agility potion loadout planner (picks highest available dose, super over regular).
export function planCombatPotionLoadout(stockMap, {
  style = "melee",
  poisonous = false,
  usePrayer = false,
  agilityBoostTarget = 0,
  agilityLevel = 1
} = {}) {
  const out = [];
  if (style === "melee") {
    for (const key of ["attack", "strength", "defence"]) {
      const id = pickBestPotion(stockMap, COMBAT_POTIONS[key]);
      if (id)
        out.push({ key, itemId: id, qty: 1 });
    }
  } else if (style === "ranged") {
    const id = pickBestPotion(stockMap, COMBAT_POTIONS.ranged);
    if (id)
      out.push({ key: "ranged", itemId: id, qty: 1 });
  }
  if (poisonous) {
    const id = pickBestPotion(stockMap, COMBAT_POTIONS.antipoison);
    if (id)
      out.push({ key: "antipoison", itemId: id, qty: 1 });
  }
  if (usePrayer) {
    const id = pickBestPotion(stockMap, COMBAT_POTIONS.prayer);
    if (id)
      out.push({ key: "prayer", itemId: id, qty: 1 });
  }
  if (agilityBoostTarget > 0 && agilityLevel < agilityBoostTarget && agilityLevel + 3 >= agilityBoostTarget) {
    const id = pickBestPotion(stockMap, COMBAT_POTIONS.agility);
    if (id)
      out.push({ key: "agility", itemId: id, qty: 1 });
  }
  return out;
}

// Phase 4: Should we bring/drink an Agility potion (3032/3034/3036/3038) to reach a course unlock threshold?
export function pickAgilityBoostPotion(stockMap, agilLvl, courseTargets = [35, 40, 52]) {
  const target = courseTargets.find((t) => agilLvl < t && agilLvl + 3 >= t);
  if (!target)
    return null;
  const itemId = pickBestPotion(stockMap, COMBAT_POTIONS.agility);
  return itemId ? { itemId, target } : null;
}

const meetsGearReqs = (entry, levels, questMap) => {
  if (entry.reqQuest && !questDone(questMap, entry.reqQuest))
    return false;
  if (entry.reqs && typeof entry.reqs === "object") {
    for (const [sk, reqLvl] of Object.entries(entry.reqs)) {
      if (lvl(levels, sk) < reqLvl)
        return false;
    }
  }
  return true;
};

// Phase 4: High Alch sink for superseded combat drops (lower-tier duplicate armor/weapons in bank).
// Never alchs quest-locked items, tier >= 7 (Rune/Dragon/Red+Black d'hide), amulets, or the best wearable piece per slot.
export function findSupersededAlchCandidates(stockMap, levels = {}, questMap = null, {
  minValue = 500,
  maxItems = 25
} = {}) {
  if (lvl(levels, "magic") < 55 || qty(stockMap, 561) < 1)
    return [];
  const candidates = [];
  const tables = [
    { style: "melee", slots: COMBAT_MELEE_SLOTS, skipSlots: new Set(["amulet"]) },
    { style: "ranged", slots: COMBAT_RANGED_SLOTS, skipSlots: new Set() }
  ];
  const seen = new Set();
  for (const { style, slots, skipSlots } of tables) {
    for (const [slot, list] of Object.entries(slots)) {
      if (skipSlots.has(slot))
        continue;
      const bestOwned = list.find((e) => qty(stockMap, e.id) >= 1 && meetsGearReqs(e, levels, questMap));
      if (!bestOwned)
        continue;
      for (const e of list) {
        if (seen.has(e.id) || e.id === bestOwned.id)
          continue;
        if (e.tier >= bestOwned.tier || e.tier >= 7 || e.reqQuest)
          continue;
        const count = qty(stockMap, e.id);
        if (count < 1 || (e.cost ?? 0) < minValue)
          continue;
        seen.add(e.id);
        candidates.push({
          id: e.id,
          name: e.name,
          style,
          slot,
          tier: e.tier,
          count,
          estValue: e.cost ?? 0,
          keptName: bestOwned.name
        });
      }
    }
  }
  return candidates
    .sort((a, b) => b.estValue - a.estValue || b.count - a.count)
    .slice(0, maxItems);
}

// Phase 4: Pick a Ranged or Magic safe-standoff PvM camp profile matching current levels & quests.
export function pickRangedMagicCampSpot(campKey, style = "ranged", levels = {}, questMap = null) {
  const keys = campKey ? [campKey] : Object.keys(RANGED_MAGIC_CAMP_PROFILES);
  for (const k of keys) {
    const p = RANGED_MAGIC_CAMP_PROFILES[k];
    if (!p || !p.styles.includes(style))
      continue;
    if (p.reqQuest && !questDone(questMap, p.reqQuest))
      continue;
    if (style === "ranged" && lvl(levels, "ranged") < p.minRanged)
      continue;
    if (style === "magic" && lvl(levels, "magic") < p.minMagic)
      continue;
    return {
      campKey: p.campKey,
      style,
      standoffRange: style === "magic" ? p.magicRange : p.rangedRange,
      food: p.food
    };
  }
  return null;
}

// Phase 6: Mesh-wide specialization routing & measured XP/hr, GP/hr, tiles/sec telemetry loop.
export var SPECIALIZATION_ROLES = {
  runecraft: { skill: "runecraft", minLevel: 27, reqQuests: ["rune mysteries"], bonusQuest: "lost city" },
  herblore: { skill: "herblore", minLevel: 3, reqQuests: ["druidic ritual"] },
  crafting: { skill: "crafting", minLevel: 20, reqQuests: [] },
  smithing: { skill: "smithing", minLevel: 30, reqQuests: [] },
  cooking: { skill: "cooking", minLevel: 30, reqQuests: [] },
  combat: { skill: "strength", minLevel: 30, reqQuests: [] },
  glory_recharge: { skill: "magic", minLevel: 1, reqQuests: ["heroes' quest"] }
};

const QUEST_FLAG_ALIASES = {
  "lost city": "lostCity",
  "dragon slayer": "dragonSlayer",
  "heroes' quest": "heroesQuest",
  "legends' quest": "legendsQuest",
  "waterfall quest": "waterfall"
};

function peerHasQuest(peer, questName) {
  const q = peer?.quests;
  if (!q)
    return false;
  const key = normQuest(questName);
  if (q instanceof Map)
    return isQuestComplete(q.get(key));
  if (key in q)
    return q[key] === true || isQuestComplete(q[key]);
  const alias = QUEST_FLAG_ALIASES[key];
  return alias ? Boolean(q[alias]) : false;
}

function peerSkillDisabled(peer, skill) {
  const d = peer?.disabledSkills;
  if (!d)
    return false;
  if (d instanceof Set)
    return d.has(skill);
  return Array.isArray(d) && d.includes(skill);
}

export function routeMeshSpecialization(peers, taskKey, {
  minLevelOverride = null,
  excludePeerId = null,
  allowBusy = true
} = {}) {
  const spec = SPECIALIZATION_ROLES[taskKey];
  if (!spec || !Array.isArray(peers))
    return { role: taskKey, peer: null, candidates: [] };
  const minLvl = minLevelOverride ?? spec.minLevel;
  const eligible = [];
  for (const p of peers) {
    if (!p || (excludePeerId && p.peerId === excludePeerId))
      continue;
    if (p.role === "quartermaster" && taskKey !== "glory_recharge")
      continue;
    if (p.online === false || p.stale === true)
      continue;
    if (!allowBusy && p.busy)
      continue;
    if (peerSkillDisabled(p, spec.skill))
      continue;
    const skLvl = Number(p.levels?.[spec.skill] ?? p.skills?.[spec.skill] ?? 1) || 1;
    if (skLvl < minLvl)
      continue;
    if ((spec.reqQuests ?? []).some((qn) => !peerHasQuest(p, qn)))
      continue;
    const bonusQuest = spec.bonusQuest && peerHasQuest(p, spec.bonusQuest) ? 20 : 0;
    const idleBonus = p.busy ? 0 : 15;
    const queuePenalty = Math.min(25, (Number(p.queueLen ?? 0) || 0) * 5);
    const score = skLvl + bonusQuest + idleBonus - queuePenalty;
    eligible.push({ peer: p, skill: spec.skill, level: skLvl, score });
  }
  eligible.sort((a, b) => b.score - a.score || b.level - a.level || String(a.peer.peerId ?? "").localeCompare(String(b.peer.peerId ?? "")));
  return {
    role: taskKey,
    peer: eligible[0]?.peer ?? null,
    candidates: eligible
  };
}

const MAX_XP_PER_HR = 600000;
const MAX_TILES_PER_SEC = 4;

export function createTelemetryStore({ maxSamples = 20 } = {}) {
  return {
    maxSamples: Math.max(1, Number(maxSamples) || 20),
    buckets: new Map()
  };
}

export function recordTelemetrySample(store, bucket, { xpDelta = 0, gpDelta = 0, tiles = 0, elapsedMs = 0 } = {}) {
  if (!store?.buckets || !bucket || !(elapsedMs > 0))
    return false;
  const hrs = elapsedMs / 3600000;
  const secs = elapsedMs / 1000;
  const safeXp = Math.max(0, Number(xpDelta) || 0);
  const safeGp = Number.isFinite(Number(gpDelta)) ? Number(gpDelta) : 0;
  const safeTiles = Math.max(0, Number(tiles) || 0);
  // Clamp extreme single-tick spikes so telemetry cannot poison planner rate estimates.
  const clampedXp = Math.min(safeXp, MAX_XP_PER_HR * hrs);
  const clampedTiles = Math.min(safeTiles, MAX_TILES_PER_SEC * secs);
  let list = store.buckets.get(bucket);
  if (!list) {
    list = [];
    store.buckets.set(bucket, list);
  }
  list.push({ xpDelta: clampedXp, gpDelta: safeGp, tiles: clampedTiles, elapsedMs });
  if (list.length > store.maxSamples)
    list.splice(0, list.length - store.maxSamples);
  return true;
}

export function computeTelemetryRates(store, bucket) {
  const list = store?.buckets?.get(bucket);
  if (!list || list.length === 0)
    return { samples: 0, elapsedMs: 0, xpPerHr: 0, gpPerHr: 0, tilesPerSec: 0 };
  let xp = 0;
  let gp = 0;
  let tiles = 0;
  let elapsedMs = 0;
  for (const s of list) {
    xp += s.xpDelta;
    gp += s.gpDelta;
    tiles += s.tiles;
    elapsedMs += s.elapsedMs;
  }
  if (!(elapsedMs > 0))
    return { samples: list.length, elapsedMs: 0, xpPerHr: 0, gpPerHr: 0, tilesPerSec: 0 };
  const hrs = elapsedMs / 3600000;
  const secs = elapsedMs / 1000;
  return {
    samples: list.length,
    elapsedMs,
    xpPerHr: Math.round(xp / hrs),
    gpPerHr: Math.round(gp / hrs),
    tilesPerSec: Number((tiles / secs).toFixed(2))
  };
}

export function blendObservedRates(baseRates = {}, store = null, { alpha = 0.35, minElapsedMs = 60000 } = {}) {
  const out = { ...baseRates };
  if (!store?.buckets)
    return out;
  const weight = Math.max(0, Math.min(1, Number(alpha) || 0));
  for (const bucket of store.buckets.keys()) {
    const stats = computeTelemetryRates(store, bucket);
    if (stats.elapsedMs < minElapsedMs || stats.xpPerHr <= 0)
      continue;
    const base = Number(out[bucket] ?? 0) || 0;
    out[bucket] = base > 0
      ? Math.round(base * (1 - weight) + stats.xpPerHr * weight)
      : stats.xpPerHr;
  }
  return out;
}
