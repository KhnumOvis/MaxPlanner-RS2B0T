// src/services/navigation/navigation.js: Standard Spellbook + Jewelry Teleports, White Wolf Mountain Fence, Upper-Floor Descent, Banking & Live Stock
import { MUSA_POINT_DOCK_TILE } from "./boatBridge.js";
import { shortcutMethods } from "./shortcuts.js";
import { travelPlannerMethods } from "./travelPlanner.js";
import { bankWalkTiles } from "./bankDistance.js";
import { setWalkerLevel } from "./roadDangers.js";
import { BANK_LOCATIONS, Bank, Banking, ChatDialog, Equipment, Execution, Game, Inventory, Locs, Quests, Shop, Skills, Tile, bankUnlocked, nearestBank } from "@rs2b0t/api";
import { bankCount, chebyshevDist, driveChatDialog, getTileCoords, interactAny, invCoins, invCountById, invFree, isAltarPlaneTile, isBrimhavenArenaTile, isCrandorTile, isEntranaTile, isGnomeCourseTile, isGnomeStrongholdTile, isGrandTreeTile, isHeroesBasementTile, isInWhiteWolfPass, isKaramjaTile, isMountainTunnelTile, isSameSideOfMountain, isWithinTile, isZanarisTile, localTile, mountainSideOfTile, openBlockingDoor, planarDist, safeWithdrawById, setWolvesAttack, setWwmWalkBlocked, walkNear, wildernessLevelOfTile, rethrowStop } from "../../core/abiHelpers.js";
import { getNativeQuest } from "../../quests/registry.js";
import { COINS_ID, ITEM_NAMES, itemOfNote, WHITE_WOLF_DIVIDER_X, itemName, lcName } from "../../data/items.js";
import { isQuestComplete, normQuest } from "../../data/quests.js";
import { BANKS_2004, BANKS_2004_LIST, BRIMHAVEN_AGILITY, ELEMENTAL_STAFF_IDS, GNOME_AGILITY, GNOME_UPSTAIRS, HEROES_FOUNTAIN, NON_2004_BANK_ZONES, RC_ALTARS, SPELLBOOK_MAX_WILDY, SPELLBOOK_TELEPORTS, TELEPORT_FRAGILE_ITEM_IDS, TELEPORT_JEWELRY, TRADING_HUB_NAME, TRADING_HUB_RADIUS, TRADING_HUB_TILE } from "../../data/world.js";

var GRAND_TREE_HUB_X = 2466;
var GRAND_TREE_HUB_Z = 3495;
var GNOME_SOUTH_BANK_STAIRS_X = 2445;
var GNOME_SOUTH_BANK_STAIRS_Z = 3434;
var GNOME_GATE_INSIDE_TILE = new Tile(2461, 3385, 0);
var GNOME_GATE_OUTSIDE_TILE = new Tile(2461, 3381, 0);

var LOCKED_BANK_QUESTS = {
  "shilo village": "shilo village",
  "canifis": "priest in peril",
  "zanaris": "lost city",
  "legends": "legends' quest",
  "etceteria": "fremennik trials",
  "miscellania": "fremennik trials"
};

var NON_2004_BANK_NAME_RE = /lumbridge|port phasmatys|grand exchange|duel arena|mage arena|rogues'? den|pest control|burgh de rott|warriors'? guild|tzhaar|mos le|lletya|nardah|soph?anem|dorgesh/i;

var CROSS_WWM_QUEST_IDS = new Set(["familycrest", "heroquest", "merlinscrystal", "biohazard"]);

function hasTeleportedFrom(before) {
  const now = localTile();
  if (!now || !before)
    return false;
  return chebyshevDist(before, now) > 15 || (before.level ?? 0) !== (now.level ?? 0);
}

const gnomeRoomOf = (tile) => {
  const c = getTileCoords(tile);
  return c?.level === 1 ? GNOME_UPSTAIRS.find(({ box: [x1, x2, z1, z2] }) => c.x >= x1 && c.x <= x2 && c.z >= z1 && c.z <= z2) : undefined;
};

const BANK_ROUTE_HOLD_MS = 30 * 60000;
const TELE_MAX_FAILS = 2;
const TELE_COOLDOWN_MS = 5 * 60000;
const tileOfKey = (key) => { const [x, z, level] = key.split(",").map(Number); return { x, z, level }; };

export const navigationMethods = {
  ...shortcutMethods,
  ...travelPlannerMethods,
  // ---- Teleport Safety & Cost Model (r289) ------------------------------------------------------
  hasFragileTeleportItem() {
    try {
      return (Inventory.items() ?? []).some((i) => i && TELEPORT_FRAGILE_ITEM_IDS.has(i.id));
    } catch {
      return false;
    }
  },

  hasEquippedElementalStaff(staffId) {
    if (!staffId)
      return false;
    const ids = ELEMENTAL_STAFF_IDS[staffId] ?? [staffId];
    if (Equipment.contains(itemName(staffId)))
      return true;
    try {
      return (Equipment.items() ?? []).some((i) => i && ids.includes(i.id));
    } catch {
      return false;
    }
  },

  // Resource cost expressed in equivalent walking tiles so distance + cost compare on one scale.
  teleportCostPenalty(entry) {
    if (!entry)
      return Infinity;
    if (entry.kind === "jewelry") {
      if (entry.familyKey === "glory")
        return this.isQuestConfirmedComplete("heroes' quest") ? 8 : 18;
      if (entry.familyKey === "dueling")
        return 14;
      if (entry.familyKey === "games")
        return 16;
      return 20;
    }
    const lawQty = (entry.spell?.runes ?? []).find((r) => r.id === 563)?.qty ?? 1;
    return 18 + lawQty * 6;
  },

  // ---- Teleport Circuit Breakers & Telemetry --------------------------------------------------
  teleCircuitState() {
    this.teleCooldowns ??= new Map();
    return this.teleCooldowns;
  },

  isTeleportOnCooldown(key, now = Date.now()) {
    const rec = this.teleCircuitState().get(key);
    return !!rec && rec.cooldownUntil > now;
  },

  recordTeleportFailure(key, now = Date.now()) {
    const map = this.teleCircuitState();
    const prev = map.get(key) ?? { fails: 0, cooldownUntil: 0 };
    const fails = prev.fails + 1;
    const cooldownUntil = fails >= TELE_MAX_FAILS ? now + TELE_COOLDOWN_MS : 0;
    map.set(key, { fails: cooldownUntil ? 0 : fails, cooldownUntil });
    if (this.navTelemetry)
      this.navTelemetry.failedTeleports = (this.navTelemetry.failedTeleports ?? 0) + 1;
    if (cooldownUntil)
      this.log?.(`teleport ${key}: paused for ${Math.round(TELE_COOLDOWN_MS / 60000)}m after ${fails} failures`);
  },

  recordTeleportSuccess(key, before = null, after = localTile()) {
    this.teleCircuitState().delete(key);
    if (!this.navTelemetry)
      return;
    const moved = before && after && isSameSideOfMountain(before, after) && !isKaramjaTile(before) && !isKaramjaTile(after)
      ? planarDist(before, after)
      : 0;
    if (moved > 0 && Number.isFinite(moved))
      this.navTelemetry.tilesSaved = (this.navTelemetry.tilesSaved ?? 0) + Math.round(moved);
  },

  navTelemetrySummary() {
    const t = this.navTelemetry ?? {};
    return `spells=${t.spellTeleports ?? 0} jewelry=${t.jewelryTeleports ?? 0} shortcuts=${t.shortcutsUsed ?? 0} fails=${t.failedTeleports ?? 0} tilesSaved=${t.tilesSaved ?? 0}`;
  },

  // ---- Teleport Jewelry Navigation Engine ------------------------------------------------------
  hasJewelryFamily(familyKey, stockMap = this.bankStock) {
    const fam = TELEPORT_JEWELRY[familyKey];
    if (!fam)
      return false;
    return fam.ids.some((id) => (stockMap.get(id) ?? 0) >= 1);
  },

  findHeldTeleportItem(familyKey) {
    const fam = TELEPORT_JEWELRY[familyKey];
    if (!fam)
      return null;
    const invItems = Inventory.items();
    const eqItems = Equipment.items();
    // Prefer lowest-charge piece first so partial charges are used up cleanly
    for (const id of fam.ids) {
      const invHit = invItems.find((i) => i && i.id === id);
      if (invHit)
        return { item: invHit, where: "inv", id, familyKey };
      const eqHit = eqItems.find((i) => i && i.id === id);
      if (eqHit)
        return { item: eqHit, where: "equip", id, familyKey };
    }
    return null;
  },

  async withdrawLowestChargeJewelry(familyKey, equipIfPossible = false) {
    if (!Bank.isOpen())
      return false;
    const fam = TELEPORT_JEWELRY[familyKey];
    if (!fam)
      return false;
    if (this.findHeldTeleportItem(familyKey))
      return true;
    for (const id of fam.ids) {
      if (bankCount(id) > 0 && await safeWithdrawById(id, 1)) {
        if (equipIfPossible) {
          const nm = Inventory.items().find((i) => i.id === id)?.name;
          if (nm)
            return nm;
        }
        return true;
      }
    }
    return false;
  },

  bestJewelryTeleportFor(destTile, heldOnly = true, stockMap = this.bankStock, opts = {}) {
    if (!destTile || !this.settings.bool("useTeleports", true))
      return null;
    if (this.hasFragileTeleportItem())
      return null;
    const here = localTile();
    if (!here)
      return null;
    const wildyLvl = wildernessLevelOfTile(here);
    const destIsKaramja = isKaramjaTile(destTile);
    const destSide = destIsKaramja ? "karamja" : mountainSideOfTile(destTile);
    const hereIsKaramja = isKaramjaTile(here);
    const hereInAltar = isAltarPlaneTile(here) || isZanarisTile(here) || isHeroesBasementTile(here);
    const sameRegion = !hereInAltar && !isZanarisTile(destTile) && (hereIsKaramja === destIsKaramja) && (destIsKaramja || isSameSideOfMountain(here, destTile));
    const curDist = sameRegion ? planarDist(here, destTile) : Infinity;

    let best = null;
    for (const [familyKey, fam] of Object.entries(TELEPORT_JEWELRY)) {
      if (wildyLvl > (fam.maxWildy ?? 20))
        continue;
      const available = heldOnly ? !!this.findHeldTeleportItem(familyKey) : this.hasJewelryFamily(familyKey, stockMap);
      if (!available)
        continue;
      const penalty = this.teleportCostPenalty({ kind: "jewelry", familyKey });
      for (const [destKey, d] of Object.entries(fam.dests)) {
        if (d.side !== destSide)
          continue;
        if (this.isTeleportOnCooldown(`jewelry:${familyKey}:${destKey}`))
          continue;
        const landTile = d.surfaceTile ?? d.tile;
        const distAfter = planarDist(landTile, destTile);
        const saves = curDist - distAfter;
        const bridges = !sameRegion;
        if (!opts.emergency && !bridges && (curDist < 55 || saves < 35))
          continue;
        const cost = distAfter + penalty;
        if (!best || cost < best.cost)
          best = { familyKey, destKey, dest: d, distAfter, saves, bridges, cost };
      }
    }
    return best;
  },

  async rubTeleportJewelry(familyKey, destKey) {
    const fam = TELEPORT_JEWELRY[familyKey];
    const dest = fam?.dests?.[destKey];
    if (!fam || !dest)
      return false;
    if (this.hasFragileTeleportItem())
      return false;
    if (wildernessLevelOfTile(localTile()) > (fam.maxWildy ?? 20))
      return false;
    if (Bank.isOpen())
      await Bank.close();
    if (Shop.isOpen())
      await Shop.close();
    const held = this.findHeldTeleportItem(familyKey);
    if (!held)
      return false;

    const before = localTile();
    const movedAway = () => hasTeleportedFrom(before);

    const getItemOps = (it) => {
      try {
        return (it?.actions() ?? []).map((a) => String(a ?? "").trim()).filter(Boolean);
      } catch {
        return [];
      }
    };
    let triggered = false;
    if (held.where === "inv") {
      const invOps = getItemOps(held.item);
      const preferred = ["Rub", "Operate"].filter((op) => invOps.length === 0 || invOps.some((a) => a.toLowerCase() === op.toLowerCase()));
      triggered = await interactAny(held.item, preferred.length ? preferred : ["Rub", "Operate"]);
    } else {
      // 2004 r289 worn jewelry has no "Operate" option: only try worn interact if live actions() explicitly expose it!
      const eqOps = getItemOps(held.item);
      const directOps = ["Operate", "Rub"].filter((op) => eqOps.some((a) => a.toLowerCase() === op.toLowerCase()));
      if (directOps.length > 0) {
        triggered = await interactAny(held.item, directOps);
      }
      if (!triggered && invFree() > 0) {
        try {
          if (await Equipment.unequip(held.item.name)) {
            await Execution.delayUntil(() => Inventory.items().some((i) => i && i.id === held.id), 2500);
            const inInv = Inventory.items().find((i) => i && i.id === held.id);
            if (inInv) {
              const invOps = getItemOps(inInv);
              const rubOps = ["Rub", "Operate"].filter((op) => invOps.length === 0 || invOps.some((a) => a.toLowerCase() === op.toLowerCase()));
              triggered = await interactAny(inInv, rubOps.length ? rubOps : ["Rub", "Operate"]);
            }
          }
        } catch (err) { rethrowStop(err); this.recordError("navigation:rubTeleportJewelry", err); }
      }
    }
    if (!triggered) {
      this.recordTeleportFailure(`jewelry:${familyKey}:${destKey}`);
      return false;
    }

    await Execution.delayUntil(() => movedAway() || ChatDialog.isOpen(), 3500);
    await driveChatDialog((o) => dest.optionMatch.some((k) => lcName(o).includes(k)), {
      maxSteps: 4, stopWhen: movedAway, breakOnMatch: true, waitAfterOptionMs: 5000
    });

    if (!movedAway()) {
      this.recordTeleportFailure(`jewelry:${familyKey}:${destKey}`);
      return false;
    }

    this.recordTeleportSuccess(`jewelry:${familyKey}:${destKey}`, before, localTile());
    if (this.navTelemetry)
      this.navTelemetry.jewelryTeleports++;
    this.log(`teleported via ${fam.label} -> ${dest.label}`);

    if (familyKey === "games" && destKey === "burthorpe" && !await this.climbOutOfGamesRoom())
      this.log("still inside the Burthorpe Games Room: the stairs did not lead out");
    return true;
  },

  // The Games Room lies underground and has two floors: one staircase up to its gallery, a second one from there to the surface.
  async climbOutOfGamesRoom() {
    const inside = (t) => !!t && t.z > 4800;
    for (let i = 0; i < 4 && inside(localTile()); i++) {
      const level = localTile().level ?? 0;
      await walkNear(level === 0 ? new Tile(2207, 4938, 0) : new Tile(2205, 4934, 1), 1); // in front of the lowest step
      const stairs = Locs.query().name("Stairs").action("Climb-up").within(8).nearest();
      if (stairs && await interactAny(stairs, ["Climb-up"]))
        await Execution.delayUntil(() => !inside(localTile()) || (localTile().level ?? 0) !== level, 5000);
    }
    return !inside(localTile());
  },

  // ---- Standard Spellbook Teleport Routing Engine (Camelot, Ardougne, Watchtower, Trollheim, Varrock, Falador, Lumbridge) ----
  isSpellbookTeleEnabled() {
    return this.settings.bool("useTeleports", true);
  },

  canCastSpellbookTeleport(spell, heldOnly = true, stockMap = this.bankStock) {
    if (!spell || !this.isSpellbookTeleEnabled())
      return false;
    if (this.hasFragileTeleportItem())
      return false;
    if (wildernessLevelOfTile(localTile()) > SPELLBOOK_MAX_WILDY)
      return false;
    if (this.isTeleportOnCooldown(`spell:${spell.key}`))
      return false;
    if (Skills.level("magic") < spell.level)
      return false;
    if (spell.reqQuest && !this.isQuestConfirmedComplete(spell.reqQuest))
      return false;

    const src = heldOnly ? null : this.usableStockMap(stockMap);
    for (const ru of spell.runes ?? []) {
      if (ru.staffId && this.hasEquippedElementalStaff(ru.staffId))
        continue;
      const have = heldOnly ? invCountById(ru.id) : (src.get(ru.id) ?? 0);
      if (have < ru.qty)
        return false;
    }
    return true;
  },

  bestSpellbookTeleportFor(destTile, heldOnly = true, stockMap = this.bankStock, opts = {}) {
    if (!destTile || !this.isSpellbookTeleEnabled())
      return null;
    if (this.hasFragileTeleportItem())
      return null;
    const here = localTile();
    if (!here)
      return null;
    if (wildernessLevelOfTile(here) > SPELLBOOK_MAX_WILDY)
      return null;
    const destIsKaramja = isKaramjaTile(destTile);
    if (destIsKaramja)
      return null;
    const destSide = mountainSideOfTile(destTile);
    const hereIsKaramja = isKaramjaTile(here);
    const hereInAltar = isAltarPlaneTile(here) || isZanarisTile(here) || isHeroesBasementTile(here);
    const sameRegion = !hereInAltar && !hereIsKaramja && !isZanarisTile(destTile) && isSameSideOfMountain(here, destTile);
    const curDist = sameRegion ? planarDist(here, destTile) : Infinity;
    const isHubDest = planarDist(destTile, TRADING_HUB_TILE) <= 20;

    let best = null;
    for (const spell of Object.values(SPELLBOOK_TELEPORTS)) {
      if (spell.side !== destSide)
        continue;
      if (!this.canCastSpellbookTeleport(spell, heldOnly, stockMap))
        continue;
      const landTile = spell.surfaceTile ?? spell.tile;
      const distAfter = planarDist(landTile, destTile);
      const saves = curDist - distAfter;
      const bridges = !sameRegion;
      const minDist = isHubDest ? 45 : 60;
      const minSave = isHubDest ? 30 : 40;
      if (!opts.emergency && !bridges && (curDist < minDist || saves < minSave))
        continue;
      const cost = distAfter + this.teleportCostPenalty({ kind: "spell", spell });
      if (!best || cost < best.cost)
        best = { kind: "spell", spellKey: spell.key, spell, distAfter, saves, bridges, cost };
    }
    return best;
  },

  async withdrawSpellbookTeleportRunes(spell) {
    if (!Bank.isOpen() || !spell)
      return false;
    const needed = [];
    for (const ru of spell.runes ?? []) {
      if (ru.staffId && this.hasEquippedElementalStaff(ru.staffId))
        continue;
      const deficit = Math.max(0, ru.qty - invCountById(ru.id));
      if (deficit <= 0)
        continue;
      if (this.unreservedBankCount(ru.id) < deficit)
        return false;
      needed.push({ id: ru.id, qty: deficit, needSlot: invCountById(ru.id) === 0 ? 1 : 0 });
    }
    const slotsNeeded = needed.reduce((s, x) => s + x.needSlot, 0);
    if (slotsNeeded > invFree())
      return false;
    for (const item of needed) {
      if (!await safeWithdrawById(item.id, item.qty))
        return false;
    }
    return this.canCastSpellbookTeleport(spell, true);
  },

  async castSpellbookTeleport(spellKey) {
    const spell = SPELLBOOK_TELEPORTS[spellKey];
    if (!spell || !this.canCastSpellbookTeleport(spell, true))
      return false;
    if (Bank.isOpen())
      await Bank.close();
    if (Shop.isOpen())
      await Shop.close();

    const before = localTile();
    const movedAway = () => hasTeleportedFrom(before);

    try { await Game.openSideTab(6); } catch (err) { rethrowStop(err); this.recordError("navigation:castSpellbookTeleport", err); }

    let dispatched = false;
    for (const nm of spell.castNames ?? [spell.label]) {
      try {
        if (await Game.teleport(nm)) {
          dispatched = true;
          break;
        }
      } catch (err) { rethrowStop(err); this.recordError("navigation:castSpellbookTeleport", err); }
    }
    if (!dispatched) {
      this.recordTeleportFailure(`spell:${spell.key}`);
      return false;
    }

    await Execution.delayUntil(() => movedAway(), 5500);
    if (!movedAway()) {
      this.recordTeleportFailure(`spell:${spell.key}`);
      const fails = (this.spellTeleFails.get(spell.key) ?? 0) + 1;
      this.spellTeleFails.set(spell.key, fails);
      if (fails >= 2) {
        this.spellTeleFails.set(spell.key, 0);
        this.log(`spellbook teleport: ${spell.label} did not teleport player (2x)`);
      }
      return false;
    }

    this.spellTeleFails.set(spell.key, 0);
    this.recordTeleportSuccess(`spell:${spell.key}`, before, localTile());
    if (this.navTelemetry) {
      this.navTelemetry.spellTeleports++;
      this.navTelemetry.lastSpellTeleport = spell.label;
    }
    this.log(`teleported via ${spell.label} (Magic ${spell.level})`);
    if (spell.key === "watchtower" && (localTile()?.level ?? 0) > 0) {
      await this.descendUpperFloorIfNeeded(spell.surfaceTile ?? spell.bankTile, true);
    }
    return true;
  },

  // Pick the best available teleport by distance + resource cost (Glory < Dueling < Games < Law-heavy spells).
  bestAnyTeleportFor(destTile, heldOnly = true, opts = {}) {
    const stockMap = this.bankStock;
    const jew = this.bestJewelryTeleportFor(destTile, heldOnly, stockMap, opts);
    const spl = this.bestSpellbookTeleportFor(destTile, heldOnly, stockMap, opts);
    if (!jew && !spl)
      return null;
    if (jew && !spl)
      return { ...jew, kind: "jewelry" };
    if (spl && !jew)
      return spl;
    const jewScore = jew.cost ?? jew.distAfter;
    const splScore = spl.cost ?? spl.distAfter;
    return splScore < jewScore ? spl : { ...jew, kind: "jewelry" };
  },

  // Only active quests that genuinely span both sides of White Wolf Mountain are exempt when allowCrossWhiteWolf is OFF.
  isQuestCrossWwmAllowed() {
    if (this.mode === "native_quest" && this.activeJob?.type === "native_quest") {
      const def = getNativeQuest(this.activeJob.aioId);
      if (!def)
        return false;
      if (def.allowCrossWwm)
        return true;
      // A death sends us to Lumbridge: a quest already under way in the west may cross back to finish.
      const here = localTile();
      return def.side === "west" && !!here && this.liveQuestStatusByAioId(def.aioId) === "in_progress"
        && (isInWhiteWolfPass(here) || !isSameSideOfMountain(here, BANKS_2004.ardougneNorth.tile));
    }
    if (this.mode === "delegate" && this.delegate?.scriptName === "AIOQuester") {
      const qId = String(this.delegate.overrides?.quests?.[0] ?? "").toLowerCase();
      return CROSS_WWM_QUEST_IDS.has(qId);
    }
    return false;
  },

  needsMountainCrossing(from, to) {
    const special = (t) => isKaramjaTile(t) || isCrandorTile(t) || isEntranaTile(t) || isZanarisTile(t) || isHeroesBasementTile(t) || isAltarPlaneTile(t);
    const above = (t) => (getTileCoords(t)?.z ?? 9999) < 6400;
    return !!from && !!to && above(from) && above(to) && !isInWhiteWolfPass(to) && !special(from) && !special(to) && !isSameSideOfMountain(from, to);
  },

  syncWwmWalkBlock() {
    const here = localTile();
    if (here && !isKaramjaTile(here) && !isCrandorTile(here) && !isEntranaTile(here) && !isZanarisTile(here) && !isHeroesBasementTile(here) && !isAltarPlaneTile(here) && !isInWhiteWolfPass(here)) {
      this.lastMainlandSide = mountainSideOfTile(here);
    }
    const allowCross = this.settings.bool("allowCrossWhiteWolf", false) || this.isQuestCrossWwmAllowed();
    setWwmWalkBlocked(!allowCross);
    setWolvesAttack(!this.canWalkOverMountain?.());
    setWalkerLevel(this.combatLevel?.());
    return !allowCross;
  },

  canTravelTo(tile, opts = {}) {
    if (!tile)
      return false;
    const here = localTile();
    if (!here)
      return true;
    const allowCross = this.settings.bool("allowCrossWhiteWolf", false) || !!opts.allowCrossWwm || this.isQuestCrossWwmAllowed();
    const destIsZanaris = isZanarisTile(tile);
    const hereIsZanaris = isZanarisTile(here);
    if (destIsZanaris) {
      if (hereIsZanaris)
        return true;
      const cosmic = RC_ALTARS.cosmic;
      if (!cosmic || !this.isQuestConfirmedComplete(cosmic.reqQuest))
        return false;
      if (!this.hasDramenStaff())
        return false;
      return this.canTravelTo(cosmic.shedTile, opts);
    }
    const destIsKaramja = isKaramjaTile(tile);
    const hereIsKaramja = isKaramjaTile(here);
    if (hereIsZanaris || isHeroesBasementTile(here)) {
      if (allowCross || destIsKaramja || isHeroesBasementTile(tile))
        return true;
      // Both Zanaris (Lumbridge Swamp) and Heroes' Guild basement (Burthorpe) exit onto the East side
      return !isInWhiteWolfPass(tile) && mountainSideOfTile(tile) === "east";
    }
    const availCoins = Math.max(this.coins, invCoins());
    if (destIsKaramja) {
      if (hereIsKaramja)
        return true;
      if (this.settings.bool("useTeleports", true) && this.hasJewelryFamily("glory"))
        return true;
      // Captain Barnaby at Ardougne dock (West) and Port Sarim sailors (East) both sail to Karamja for 30gp each way without crossing WWM
      const roundTripFare = isQuestComplete(this.questMap?.get("shilo village"))
        ? BRIMHAVEN_AGILITY.boatFare
        : BRIMHAVEN_AGILITY.boatFare * 2;
      if ((mountainSideOfTile(here) === "west" || mountainSideOfTile(here) === "east" || allowCross) && availCoins >= roundTripFare)
        return true;
      return false;
    }
    if (isCrandorTile(here) || isCrandorTile(tile)) {
      return isCrandorTile(here) && isCrandorTile(tile);
    }
    if (hereIsKaramja) {
      if (allowCross || opts.allowBoatBridge || !this.lastMainlandSide)
        return true;
      return !isInWhiteWolfPass(tile) && mountainSideOfTile(tile) === this.lastMainlandSide;
    }
    if (allowCross || (this.isMountainTunnelOpen() && !isInWhiteWolfPass(tile)))
      return true;
    // Strict side lock when allowCrossWhiteWolf is OFF (and no cross-WWM quest is active):
    // NEVER allow opposite-side mainland activities, gathering spots, shops, or banks even if teleports are banked.
    return isSameSideOfMountain(here, tile);
  },

  // Descend upper floors (Grand Tree bank floor 1/2, South Gnome Stronghold bank floor 1, or any stuck upper floor)
  // Handles both direct "Climb-down" stairs/ladders AND 2-way Grand Tree "Climb" -> "Climb Down." dialogs!
  async descendUpperFloorIfNeeded(dest = null, forceTry = false) {
    let here = localTile();
    if (!here || (here.level ?? 0) <= 0)
      return true;
    if (isGnomeCourseTile(here) || isBrimhavenArenaTile(here))
      return true;

    const targetLevel = dest ? (dest.level ?? 0) : 0;
    if (!forceTry && dest && targetLevel >= here.level && planarDist(here, dest) <= 22)
      return true;

    const triedKeys = new Set();
    const locKey = (l) => {
      const c = getTileCoords(l?.tile());
      return c ? `${c.x},${c.z},${c.level}` : `${l?.id ?? "?"}`;
    };

    for (let step = 0; step < 5; step++) {
      here = localTile();
      if (!here || (here.level ?? 0) <= targetLevel)
        return true;
      if (isGnomeCourseTile(here) || isBrimhavenArenaTile(here))
        return true;

      const curLvl = here.level ?? 0;

      // 1. Prefer an explicit "Climb-down" ladder/staircase nearby
      let downLoc = Locs.query()
        .where((l) => {
          if (!l || triedKeys.has(locKey(l)))
            return false;
          if (!/ladder|stair/i.test(l.name ?? ""))
            return false;
          try {
            return l.actions().some((a) => /^(?:climb|walk)-?down$/i.test(String(a ?? "").trim())); // manor and castle stairs use "Walk-down"
          } catch {
            return false;
          }
        })
        .within(22)
        .nearest();

      // 2. Fallback to 2-way Grand Tree ladders ("Climb" -> dialog "Climb Down.")
      let isTwoWay = false;
      if (!downLoc) {
        downLoc = Locs.query()
          .where((l) => {
            if (!l || triedKeys.has(locKey(l)))
              return false;
            if (!/ladder|stair/i.test(l.name ?? ""))
              return false;
            try {
              return l.actions().some((a) => /^climb$/i.test(String(a ?? "").trim()));
            } catch {
              return false;
            }
          })
          .within(22)
          .nearest();
        if (downLoc)
          isTwoWay = true;
      }

      // 3. Last-resort name query if actions() wasn't populated
      if (!downLoc) {
        downLoc = Locs.query()
          .where((l) => !!l && !triedKeys.has(locKey(l)) && /ladder|stair/i.test(l.name ?? ""))
          .within(14)
          .nearest();
      }

      // If at the tip of a Grand Tree bank branch or South Gnome bank with no ladder in sight, step toward the hub stairs first
      if (!downLoc) {
        if (isGrandTreeTile(here)) {
          const hub = new Tile(GRAND_TREE_HUB_X, GRAND_TREE_HUB_Z, curLvl);
          if (!isWithinTile(hub, 5)) {
            this.status = `walking to Grand Tree floor ${curLvl} ladder`;
            await walkNear(hub, 4, false);
            continue;
          }
        } else if (here.x >= 2435 && here.x <= 2458 && here.z >= 3412 && here.z <= 3440) {
          const stTile = new Tile(GNOME_SOUTH_BANK_STAIRS_X, GNOME_SOUTH_BANK_STAIRS_Z, curLvl);
          if (!isWithinTile(stTile, 4)) {
            this.status = "walking to Gnome Stronghold bank staircase";
            await walkNear(stTile, 2, false);
            continue;
          }
        }
        return false;
      }
      const key = locKey(downLoc);
      this.status = `climbing down ${downLoc.name || "ladder"} (floor ${curLvl} -> ${curLvl - 1})`;
      this.log(`descending floor ${curLvl} via ${downLoc.name || "ladder"} @ (${key})`);

      const ops = isTwoWay ? ["Climb", "Climb-down", "Climb down"] : ["Climb-down", "Climb down", "Climb", "Walk-down", "Walk-Down"];
      const clicked = await interactAny(downLoc, ops);
      if (!clicked) {
        triedKeys.add(key);
        await Execution.delayTicks(1);
        continue;
      }

      await Execution.delayUntil(() => (localTile()?.level ?? curLvl) !== curLvl || ChatDialog.isOpen(), 4500);

      // Handle 2-way ladder ChatDialog ("Climb Up." / "Climb Down.")
      await driveChatDialog(/down/i, {
        maxSteps: 4, requireOpen: true, stopWhen: () => (localTile()?.level ?? curLvl) < curLvl,
        breakOnMatch: true, breakOnNoMatch: true, waitAfterOptionMs: 4000
      });

      await Execution.delayTicks(1);
      const afterLvl = localTile()?.level ?? curLvl;
      if (afterLvl >= curLvl) {
        triedKeys.add(key);
      } else {
        // Successfully descended a floor — clear triedKeys for the new plane
        triedKeys.clear();
      }
    }
    return (localTile()?.level ?? 1) <= targetLevel;
  },

  // Explicitly cross the Tree Gnome Stronghold main gate (id 190 @ 2459, 3383) when entering OR exiting the Stronghold!
  async crossGnomeStrongholdGateIfNeeded(dest) {
    if (!dest)
      return true;
    const here = localTile();
    if (!here || (here.level ?? 0) !== 0)
      return true;
    const hereIn = isGnomeStrongholdTile(here);
    const destIn = isGnomeStrongholdTile(dest);
    if (hereIn === destIn)
      return true;

    const approachTile = hereIn ? GNOME_GATE_INSIDE_TILE : GNOME_GATE_OUTSIDE_TILE;
    if (!isWithinTile(GNOME_AGILITY.gateTile, 8)) {
      this.status = hereIn ? "walking to Gnome Stronghold gate (exit)" : "walking to Gnome Stronghold gate (enter)";
      await walkNear(approachTile, 3, false);
      if (!isWithinTile(GNOME_AGILITY.gateTile, 10))
        return false;
    }

    const gate = Locs.query()
      .where((l) => l && (l.id === GNOME_AGILITY.gateId || lcName(l.name) === "gate"))
      .withinOf(GNOME_AGILITY.gateTile, 8)
      .nearest();
    if (!gate)
      return false;
    this.status = hereIn ? "exiting Gnome Stronghold gate" : "entering Gnome Stronghold gate";
    this.log(`${hereIn ? "exiting" : "entering"} Tree Gnome Stronghold via gate @ (2459, 3383)`);
    if (await interactAny(gate, ["Open", "Pass-through"])) {
      await Execution.delayUntil(() => isGnomeStrongholdTile(localTile()) === destIn || ChatDialog.isOpen(), 6000);
      for (let s = 0; s < 4 && isGnomeStrongholdTile(localTile()) !== destIn && ChatDialog.isOpen(); s++) {
        if (ChatDialog.canContinue()) {
          await ChatDialog.continue();
          await Execution.delayTicks(2);
        } else {
          break;
        }
      }
      await Execution.delayUntil(() => isGnomeStrongholdTile(localTile()) === destIn, 4000);
    }
    return isGnomeStrongholdTile(localTile()) === destIn;
  },

  // Up into the room of `dest`, by the nearest of its stairs that works.
  async climbGnomeStairsIfNeeded(dest) {
    const room = gnomeRoomOf(dest), inside = () => gnomeRoomOf(localTile()) === room;
    if (!room || inside())
      return true;
    for (const { foot, up } of [...room.stairs].sort((a, b) => planarDist(localTile(), a.foot) - planarDist(localTile(), b.foot))) {
      if (!isWithinTile(foot, 2) && !await walkNear(foot, 1, false) && !isWithinTile(foot, 4))
        continue;
      const stairs = Locs.query().name("Staircase").action("Climb-up").withinOf(up, 2).nearest();
      if (!stairs || !await interactAny(stairs, ["Climb-up"]))
        continue;
      await Execution.delayUntil(inside, 6000);
      if (inside())
        return true;
    }
    return false;
  },

  async safeWalkNear(dest, radius = 2, label = "destination", allowBridgeBankFetch = true) {
    if (!dest)
      return false;
    this.syncWwmWalkBlock();
    const allowCross = this.settings.bool("allowCrossWhiteWolf", false) || this.isQuestCrossWwmAllowed();
    // Always disembark ship decks (plane 1 Gangplank) and descend Gnome Stronghold / Grand Tree upper floors before routing!
    await this.disembarkShipIfNeeded();
    if (isBrimhavenArenaTile(localTile()) && !isBrimhavenArenaTile(dest) && !await this.leaveBrimhavenArena())
      return false;
    const curPos = localTile();
    if (curPos && (curPos.level ?? 0) > 0 && isGnomeStrongholdTile(curPos) && !isGnomeCourseTile(curPos)) {
      // Every one of the rooms has its own stairs: down to the ground, even when the next one is on the same floor
      if (gnomeRoomOf(curPos) !== gnomeRoomOf(dest)) {
        await this.descendUpperFloorIfNeeded(null, true);
      } else if ((dest.level ?? 0) < curPos.level || !isGnomeStrongholdTile(dest) || planarDist(curPos, dest) > 22) {
        await this.descendUpperFloorIfNeeded(dest, false);
      }
    }
    if (!await this.leaveCampDungeonIfNeeded(dest))
      return false;
    // Upstairs in the Champions' Guild, where only the Quartermaster goes: down first.
    if (curPos && (curPos.level ?? 0) > 0 && (dest.level ?? 0) < curPos.level && curPos.x >= 3178 && curPos.x <= 3200 && curPos.z >= 3344 && curPos.z <= 3368)
      await this.descendUpperFloorIfNeeded(dest, true);
    if (isKaramjaTile(localTile()) && !isKaramjaTile(dest)) {
      if (!await this.leaveKaramjaIfNeeded(dest))
        return false;
    }
    if (isEntranaTile(localTile()) && !isEntranaTile(dest)) {
      if (!await this.leaveEntranaIfNeeded(dest))
        return false;
    }
    if (isZanarisTile(localTile()) && !isZanarisTile(dest)) {
      if (!await this.leaveZanarisIfNeeded(dest))
        return false;
    }
    if (isHeroesBasementTile(localTile()) && !isHeroesBasementTile(dest)) {
      if (!await this.leaveHeroesBasementIfNeeded(dest))
        return false;
    }
    if (!this.canTravelTo(dest)) {
      this.log(`blocked route to ${label} (${dest.x}, ${dest.z}) - would cross White Wolf Mountain`);
      return false;
    }
    const useTeles = this.settings.bool("useTeleports", true) || this.isSpellbookTeleEnabled();
    if (useTeles) {
      const tele = this.bestAnyTeleportFor(dest, true);
      if (tele) {
        if (tele.kind === "spell") {
          this.status = `casting ${tele.spell.label} toward ${label}`;
          await this.castSpellbookTeleport(tele.spellKey);
        } else {
          this.status = `teleporting (${tele.dest.label}) toward ${label}`;
          await this.rubTeleportJewelry(tele.familyKey, tele.destKey);
        }
      } else if (allowBridgeBankFetch) {
        // Fetch cross-region teleports from bank, or smart same-side teleports when a nearby bank saves >= 60 tiles net.
        const here = localTile();
        const needBridge = here && (isKaramjaTile(dest) !== isKaramjaTile(here) || (allowCross && !isSameSideOfMountain(here, dest)));
        const inCombat = typeof Game?.inCombat === "function" && Game.inCombat();
        const surface = here && (here.z ?? 0) < 6400 && !isAltarPlaneTile(here) && !isZanarisTile(here) && !isHeroesBasementTile(here) && !isEntranaTile(here);
        const curDist = here ? planarDist(here, dest) : 0;
        const localBank = here ? this.resolveNearestBank(true) : null;
        const bankDist = localBank ? planarDist(here, localBank.tile) : Infinity;
        const bankTele = (needBridge || (surface && !inCombat && invFree() >= 2 && curDist >= 110 && bankDist <= 22 && !isKaramjaTile(here) && !isKaramjaTile(dest)))
          ? this.bestAnyTeleportFor(dest, false)
          : null;
        const netSaves = bankTele ? curDist - (bankTele.distAfter + bankDist) : 0;
        if (bankTele && localBank && (needBridge || netSaves >= 60) && await this.safeWalkNear(localBank.tile, 2, localBank.name, false) && await this.openBankReady()) {
          const ok = bankTele.kind === "spell"
            ? await this.withdrawSpellbookTeleportRunes(bankTele.spell)
            : await this.withdrawLowestChargeJewelry(bankTele.familyKey, false);
          await this.closeBankAndSync();
          if (ok) {
            if (bankTele.kind === "spell")
              await this.castSpellbookTeleport(bankTele.spellKey);
            else
              await this.rubTeleportJewelry(bankTele.familyKey, bankTele.destKey);
          }
        }
      }
    }
    // The dwarves' tunnel is the safe way under the mountain once Fishing Contest is done.
    if (this.isMountainTunnelOpen() && !isKaramjaTile(dest) && !isEntranaTile(dest) && !isZanarisTile(dest)
      && (isMountainTunnelTile(localTile()) || mountainSideOfTile(localTile()) !== mountainSideOfTile(dest))) {
      if (!await this.passMountainTunnel(mountainSideOfTile(dest)) && !allowCross)
        return false;
    }
    // Nobody wanders over the mountain on the way to somewhere else: the boat for the weak, the pass for the strong.
    if (allowCross && this.needsMountainCrossing?.(localTile(), dest) && !await this.passMountain(mountainSideOfTile(dest)))
      return false;
    // HARD WWM FENCE: when allowCrossWhiteWolf is OFF (and no cross-WWM quest is active), NEVER walk across or onto White Wolf Mountain!
    if (!allowCross) {
      const preWalk = localTile();
      if (preWalk && !isKaramjaTile(preWalk) && !isKaramjaTile(dest) && !isCrandorTile(preWalk) && !isCrandorTile(dest) && !isEntranaTile(preWalk) && !isEntranaTile(dest) && !isZanarisTile(preWalk) && !isZanarisTile(dest)) {
        if (!isSameSideOfMountain(preWalk, dest) || isInWhiteWolfPass(dest)) {
          this.log(`WWM guard: blocked foot walk to ${label} (${dest.x}, ${dest.z}) from (${preWalk.x}, ${preWalk.z})`);
          return false;
        }
      }
    }
    if (isGnomeStrongholdTile(localTile()) !== isGnomeStrongholdTile(dest) && (localTile()?.level ?? 0) === 0) {
      await this.crossGnomeStrongholdGateIfNeeded(dest);
    }
    if (!await this.climbGnomeStairsIfNeeded(dest))
      return false;
    if (this.settings.bool("useShortcuts", true) && !(typeof Game?.inCombat === "function" && Game.inCombat())) {
      const sc = this.bestShortcutFor?.(dest);
      if (sc)
        await this.tryCrossShortcut?.(sc, dest);
    }
    const walked = await walkNear(dest, radius, useTeles);
    if (!allowCross && isInWhiteWolfPass(localTile())) {
      await this.retreatFromWhiteWolfMountain();
      return false;
    }
    if (!walked) {
      const stuckPos = localTile();
      if (stuckPos && (stuckPos.level ?? 0) > (dest.level ?? 0) && !isGnomeCourseTile(stuckPos) && !isBrimhavenArenaTile(stuckPos)) {
        if (await this.descendUpperFloorIfNeeded(dest, true)) {
          if (isGnomeStrongholdTile(localTile()) !== isGnomeStrongholdTile(dest))
            await this.crossGnomeStrongholdGateIfNeeded(dest);
          const retry = await walkNear(dest, radius, useTeles);
          if (!allowCross && isInWhiteWolfPass(localTile())) {
            await this.retreatFromWhiteWolfMountain();
            return false;
          }
          return retry;
        }
      }
    }
    return walked;
  },

  // Safely exit Zanaris back to Lumbridge Swamp (or teleport directly toward destTile if held)
  async leaveZanarisIfNeeded(destTile = null) {
    let here = localTile();
    if (!here || !isZanarisTile(here) || (destTile && isZanarisTile(destTile)))
      return true;
    const heldTele = this.bestAnyTeleportFor(destTile ?? RC_ALTARS.cosmic.prepBankTile, true);
    if (heldTele) {
      if (heldTele.kind === "spell" && await this.castSpellbookTeleport(heldTele.spellKey))
        return !isZanarisTile(localTile());
      if (heldTele.kind === "jewelry" && await this.rubTeleportJewelry(heldTele.familyKey, heldTele.destKey))
        return !isZanarisTile(localTile());
    }
    const exitTile = RC_ALTARS.cosmic.zanarisLandingTile;
    if (!isWithinTile(exitTile, 6)) {
      this.status = "walking to the Zanaris exit ladder";
      await walkNear(exitTile, 2, false);
      return !isZanarisTile(localTile());
    }
    // The way out is the ladder at (3222,9588), which comes up in Lumbridge Swamp.
    const exitLoc = Locs.query().name("Ladder").action("Climb-up").withinOf(exitTile, 8).nearest();
    if (!exitLoc) {
      await Execution.delayTicks(3);
      return false;
    }
    this.status = "exiting Zanaris back to Lumbridge Swamp";
    await interactAny(exitLoc, ["Climb-up"]);
    await Execution.delayUntil(() => !isZanarisTile(localTile()), 6000);
    return !isZanarisTile(localTile());
  },

  // Safely climb out of the Heroes' Guild basement back to surface
  async leaveHeroesBasementIfNeeded(destTile = null) {
    let here = localTile();
    if (!here || !isHeroesBasementTile(here) || (destTile && isHeroesBasementTile(destTile)))
      return true;
    const ladTile = HEROES_FOUNTAIN.basementLandingTile;
    if (!isWithinTile(ladTile, 7)) {
      this.status = "walking to Heroes' Guild basement ladder";
      await walkNear(ladTile, 2, false);
      return !isHeroesBasementTile(localTile());
    }
    const ladder = Locs.query().name("Ladder").withinOf(ladTile, 8).nearest();
    if (!ladder) {
      await Execution.delayTicks(3);
      return false;
    }
    this.status = "climbing out of Heroes' Guild basement";
    await interactAny(ladder, ["Climb-up", "Climb up", "Climb"]);
    await Execution.delayUntil(() => !isHeroesBasementTile(localTile()), 5000);
    return !isHeroesBasementTile(localTile());
  },

  // Emergency retreat off White Wolf Mountain whenever allowCrossWhiteWolf is OFF (returns to origin side)!
  async retreatFromWhiteWolfMountain() {
    const here = getTileCoords(localTile());
    if (!here || !isInWhiteWolfPass(here))
      return false;
    const goWest = this.lastMainlandSide ? this.lastMainlandSide === "west" : (here.x < WHITE_WOLF_DIVIDER_X);
    const safeDest = goWest ? new Tile(2809, 3441, 0) : new Tile(2915, 3425, 0);
    const sideLabel = goWest ? "Catherby (west)" : "Taverley (east)";
    this.log(`WWM GUARD: detected on White Wolf Mountain (${here.x}, ${here.z}) with crossing OFF — retreating to ${sideLabel}!`);
    this.status = `WWM guard: retreating to ${sideLabel}`;
    if (Skills.hpFraction() < 0.75) {
      const bite = this.heldFood();
      if (bite) {
        await bite.interact("Eat");
        await Execution.delayTicks(2);
      }
    }
    // Instant escape via any held teleport on our origin side if available!
    const heldTele = this.bestAnyTeleportFor(safeDest, true);
    if (heldTele) {
      if (heldTele.kind === "spell" && await this.castSpellbookTeleport(heldTele.spellKey))
        return true;
      if (heldTele.kind === "jewelry" && await this.rubTeleportJewelry(heldTele.familyKey, heldTele.destKey))
        return true;
    }
    await walkNear(safeDest, 3, false);
    return true;
  },

  isAtTradingHub() {
    return isWithinTile(TRADING_HUB_TILE, TRADING_HUB_RADIUS);
  },

  async walkToTradingHub() {
    if (this.isAtTradingHub()) {
      return true;
    }
    if (!this.canTravelTo(TRADING_HUB_TILE)) {
      this.log(`cannot walk to ${TRADING_HUB_NAME} (White Wolf Mountain crossing is OFF)`);
      return false;
    }
    this.status = `walking to ${TRADING_HUB_NAME}`;
    const ok = await this.safeWalkNear(TRADING_HUB_TILE, 2, TRADING_HUB_NAME);
    if (!ok && !this.isAtTradingHub()) {
      await Execution.delayTicks(5);
      return false;
    }
    return true;
  },

  normalizeBankEntry(entry) {
    if (!entry)
      return null;
    const tile = entry.tile && getTileCoords(entry.tile)
      ? entry.tile
      : (typeof entry.x === "number" && typeof entry.z === "number" ? new Tile(entry.x, entry.z, entry.level ?? entry.plane ?? 0) : null);
    if (!tile)
      return null;
    // The client's list and some jobs name another tile of the same bank
    const known = BANKS_2004_LIST.find((b) => (b.tile.level ?? 0) === (tile.level ?? 0) && chebyshevDist(tile, b.tile) <= 8);
    if (known)
      return { name: known.name, tile: known.tile };
    const name = entry.name ? String(entry.name) : `bank (${tile.x}, ${tile.z})`;
    return { name, tile };
  },

  isQuestConfirmedComplete(questName) {
    const norm = normQuest(questName);
    if (!norm)
      return true;
    if (this.questMap && this.questMap.size > 0)
      return isQuestComplete(this.questMap.get(norm));
    try {
      const rows = Quests.all();
      const hit = rows.find((q) => normQuest(q?.name) === norm);
      return hit ? isQuestComplete(hit.status) : false;
    } catch {
      return false;
    }
  },

  // Runtime 2004 bank validator: rejects post-2004 banks (Lumbridge Castle, Duel Arena chest, Port Phasmatys, GE, etc.)
  // AND checks coordinate-matched quest/skill locks (Fishing Guild 68, Shilo Village, Canifis, Zanaris) even for raw tiles!
  isValid2004BankTile(tile, rawEntry = null) {
    const c = getTileCoords(tile);
    if (!c)
      return false;
    for (const z of NON_2004_BANK_ZONES) {
      if (c.x >= z.minX && c.x <= z.maxX && c.z >= z.minZ && c.z <= z.maxZ)
        return false;
    }
    const nm = lcName(rawEntry?.name ?? rawEntry?.label ?? rawEntry?.title ?? rawEntry?.id);
    if (nm && NON_2004_BANK_NAME_RE.test(nm))
      return false;
    for (const b of BANKS_2004_LIST) {
      if (chebyshevDist(c, b.tile) <= 12) {
        if (b.reqQuest && !this.isQuestConfirmedComplete(b.reqQuest))
          return false;
        if (b.reqSkill && Skills.level(b.reqSkill.skill) < b.reqSkill.level)
          return false;
      }
    }
    return true;
  },

  // Strict 2004 bank unlock check: NEVER pick post-2004, quest-locked, or skill-locked banks unless verified unlocked!
  isBankLocationUsable(rawEntry) {
    if (!rawEntry)
      return false;
    const norm = this.normalizeBankEntry(rawEntry);
    if (norm?.tile && !this.isValid2004BankTile(norm.tile, rawEntry))
      return false;
    try {
      if (!bankUnlocked(rawEntry))
        return false;
    } catch (err) { this.recordError("navigation:isBankLocationUsable", err); }

    const req = rawEntry.requires;
    if (req) {
      if (req.quest && !this.isQuestConfirmedComplete(req.quest))
        return false;
      if (req.skill && typeof req.skill === "string" && typeof req.level === "number") {
        if (Skills.level(req.skill) < req.level)
          return false;
      } else if (req.skill && typeof req.skill === "object" && req.skill.skill) {
        if (Skills.level(req.skill.skill) < (req.skill.level ?? 1))
          return false;
      }
    }
    if (rawEntry.reqQuest && !this.isQuestConfirmedComplete(rawEntry.reqQuest))
      return false;
    if (rawEntry.reqSkill && Skills.level(rawEntry.reqSkill.skill) < rawEntry.reqSkill.level)
      return false;

    const nm = lcName(rawEntry.name ?? rawEntry.label ?? rawEntry.title ?? rawEntry.id);
    if (nm) {
      if (NON_2004_BANK_NAME_RE.test(nm))
        return false;
      for (const [frag, qName] of Object.entries(LOCKED_BANK_QUESTS)) {
        if (nm.includes(frag) && !this.isQuestConfirmedComplete(qName))
          return false;
      }
      if (nm.includes("fishing guild") && Skills.level("fishing") < 68)
        return false;
      if (nm.includes("cooking guild") && Skills.level("cooking") < 32)
        return false;
      if (nm.includes("crafting guild") && Skills.level("crafting") < 40)
        return false;
    }
    return true;
  },

  resolveNearestBank(sameRegionOnly = false) {
    const rawHere = localTile();
    const c = getTileCoords(rawHere);
    // Project upper floors (e.g. Seers' spinning wheel on plane 1) to ground plane 0
    const here = c ? new Tile(c.x, c.z, 0) : null;
    const bankOk = (tile, rawEntry) => {
      if (this.isBankRouteHeld(tile))
        return false;
      if (!this.isValid2004BankTile(tile, rawEntry))
        return false;
      if (!this.isBankLocationUsable(rawEntry))
        return false;
      if (!this.canTravelTo(tile))
        return false;
      if (!sameRegionOnly || !here)
        return true;
      if (isZanarisTile(here) || isZanarisTile(tile))
        return isZanarisTile(here) === isZanarisTile(tile);
      return isKaramjaTile(here) === isKaramjaTile(tile) && (isKaramjaTile(tile) || isSameSideOfMountain(here, tile));
    };

    // Nearest on foot: the client measures in a straight line, through water, walls and the 6400 tiles down to a dungeon.
    let pick = null, bestDist = Infinity;
    for (const entry of BANK_LOCATIONS) {
      const cand = this.normalizeBankEntry(entry);
      if (!cand || !bankOk(cand.tile, entry))
        continue;
      const d = here ? bankWalkTiles(here, cand.tile) : 0;
      if (d < bestDist) {
        bestDist = d;
        pick = cand;
      }
    }
    // Verified 2004 bank registry fallback (guarantees a genuine 2004 bank even if ABI BANK_LOCATIONS lacks one)
    if (!pick) {
      for (const entry of BANKS_2004_LIST) {
        if (!bankOk(entry.tile, entry))
          continue;
        const d = here ? bankWalkTiles(here, entry.tile) : 0;
        if (d < bestDist) {
          bestDist = d;
          pick = { name: entry.name, tile: entry.tile };
        }
      }
    }
    if (!pick && here) {
      try {
        const raw = nearestBank(here);
        const cand = this.normalizeBankEntry(raw);
        if (cand && bankOk(cand.tile, raw))
          pick = cand;
      } catch (err) { this.recordError("navigation:resolveNearestBank", err); }
    }
    if (!pick && !sameRegionOnly) {
      // Safe unlocked 2004 mainland fallback based on which dock/side we are closest to
      if (here && isKaramjaTile(here)) {
        const brimDist = planarDist(here, BRIMHAVEN_AGILITY.brimhavenDockTile);
        const musaDist = planarDist(here, MUSA_POINT_DOCK_TILE);
        pick = brimDist <= musaDist
          ? { name: BANKS_2004.ardougneSouth.name, tile: BANKS_2004.ardougneSouth.tile }
          : { name: BANKS_2004.draynor.name, tile: BANKS_2004.draynor.tile };
      } else if (here && mountainSideOfTile(here) === "east") {
        pick = { name: BANKS_2004.draynor.name, tile: BANKS_2004.draynor.tile };
      } else {
        pick = { name: TRADING_HUB_NAME, tile: TRADING_HUB_TILE };
      }
    }
    if (pick)
      this.activeBankInfo = pick;
    return pick;
  },

  isNearAnyBank(radius = 8) {
    if (this.isAtTradingHub())
      return true;
    const bank = this.resolveNearestBank();
    return !!bank?.tile && isWithinTile(bank.tile, radius);
  },

  // A bank we could not walk to is left alone for a while, whatever job asks for it, and the next nearest is used.
  isBankRouteHeld(tile) {
    const now = Date.now();
    // Some lists name another tile of the same bank
    return [...this.bankRouteFails].some(([key, f]) => now < f.until && planarDist(tile, tileOfKey(key)) <= 8);
  },

  // `tries`: how often this walk has failed, when somebody else has counted (the way to a delivery).
  noteBankRoute(bank, arrived, tries = 1) {
    const key = `${bank.tile.x},${bank.tile.z},${bank.tile.level ?? 0}`;
    if (arrived) {
      for (const other of [...this.bankRouteFails.keys()])
        if (planarDist(bank.tile, tileOfKey(other)) <= 8)
          this.bankRouteFails.delete(other);
      this.banksOutOfReach = 0;
      return;
    }
    const count = (this.bankRouteFails.get(key)?.count ?? 0) + tries;
    const held = count >= 3;
    this.bankRouteFails.set(key, { count: held ? 0 : count, until: held ? Date.now() + BANK_ROUTE_HOLD_MS : 0 });
    if (held)
      this.log(`${bank.name} (${bank.tile.x}, ${bank.tile.z}): no way there after ${count} tries - using another bank for 30 min`);
    // Two banks in a row: the walker cannot leave this place at all. A started quest that knows it leads the way out (planner/audit.js).
    if (held && (this.banksOutOfReach = (this.banksOutOfReach ?? 0) + 1) >= 2 && !this.activeJob?.beforeAudit) {
      this.banksOutOfReach = 0;
      this.forceBankAudit = true;
      this.auditWalkFails = 2;
    }
  },

  async walkToNearestBank(targetBank = null) {
    const requested = targetBank ? this.normalizeBankEntry(targetBank) : null;
    const requestedOk = !!(requested && this.isValid2004BankTile(requested.tile, requested) && this.canTravelTo(requested.tile) && !this.isBankRouteHeld(requested.tile));
    const bank = requestedOk ? requested : this.resolveNearestBank();
    if (requested && !requestedOk && !this.isValid2004BankTile(requested.tile, requested)) {
      this.log(`2004 bank guard: rejected invalid/locked bank "${requested.name}" (${requested.tile.x}, ${requested.tile.z}, ${requested.tile.level ?? 0}) — routing to ${bank?.name ?? "nearest 2004 bank"}`);
    }
    this.activeBankInfo = bank;
    if (isWithinTile(bank.tile, 6)) {
      this.noteBankRoute(bank, true);
      return true;
    }
    this.status = `walking to ${bank.name}`;
    const from = localTile();
    const ok = await this.safeWalkNear(bank.tile, 2, bank.name);
    // Only a walk that got us nowhere counts; a long one may take several legs.
    if (ok || isWithinTile(bank.tile, 6))
      this.noteBankRoute(bank, true);
    else if (gnomeRoomOf(bank.tile)?.stairs.some((s) => isWithinTile(s.foot, 6))) {
      // At the stairs, but not up: no use in trying that again, the Grand Tree has a bank as well
      this.noteBankRoute(bank, false, 3);
      if (!this.isBankRouteHeld(BANKS_2004.grandTree.tile))
        return await this.walkToNearestBank(BANKS_2004.grandTree);
    }
    else if (from && isWithinTile(from, 6))
      this.noteBankRoute(bank, false);
    if (!ok && !isWithinTile(bank.tile, 6)) {
      await Execution.delayTicks(isKaramjaTile(localTile()) ? 1 : 4);
      return false;
    }
    return true;
  },

  normalizeItemId(item) {
    let id = item.id;
    const real = itemOfNote(id);
    if (!ITEM_NAMES[id] && ITEM_NAMES[real]) {
      const nm = item.name ? lcName(item.name) : "";
      if (!nm || nm === lcName(ITEM_NAMES[real]))
        id = real;
    }
    return id;
  },

  captureOpenBankSnapshot(markAudited = true) {
    if (!Bank.isOpen())
      return this.cachedBankOnly;
    const bankMap = new Map;
    for (const item of Bank.items()) {
      if (!item)
        continue;
      const id = this.normalizeItemId(item);
      bankMap.set(id, (bankMap.get(id) ?? 0) + (item.count ?? 1));
      if (item.name)
        this.idNames.set(id, item.name);
    }
    this.cachedBankOnly = bankMap;
    if (this.mesh)
      this.mesh.bankLookAt = Date.now();
    if (markAudited)
      this.hasAuditedBankOnce = true;
    this.syncLiveStockFromCache();
    if (bankMap.size > 0)
      this.settleLedger?.(); // with fresh counts of everything we have
    if (this.hasAuditedBankOnce)
      this.writeMeshBankCache();
    return bankMap;
  },

  syncLiveStockFromCache() {
    const merged = new Map(this.cachedBankOnly);
    const add = (items) => {
      for (const item of items ?? []) {
        if (!item)
          continue;
        const id = this.normalizeItemId(item);
        merged.set(id, (merged.get(id) ?? 0) + (item.count ?? 1));
        if (item.name)
          this.idNames.set(id, item.name);
      }
    };
    add(Inventory.items());
    add(Equipment.items());
    // What the Quartermaster keeps for the others is not there for his own quests and training.
    for (const [id, qty] of this.fleetStock ?? [])
      if (merged.has(id))
        merged.set(id, Math.max(0, merged.get(id) - qty));
    this.bankStock = merged;
    this.coins = merged.get(COINS_ID) ?? 0;
    return merged;
  },

  async openBankReady() {
    const log = (m) => this.log(m);
    if (!Bank.isOpen()) {
      let opened = await Banking.open({ log });
      if (!opened && await openBlockingDoor(localTile(), { bot: this, radius: 6, verifyTargetReach: false }))
        opened = await Banking.open({ log });
      if (!opened)
        return false;
    }
    return await Bank.waitReady(6000, log);
  },

  // Walks to the bank and opens it. When a job is given, a bank that will not open counts as one of its failures.
  async goToOpenBank(bank = null, job = null) {
    const log = (m) => this.log(m);
    if (!await this.walkToNearestBank(bank))
      return false;
    if (!Bank.isOpen()) {
      let opened = await Banking.open({ log });
      if (!opened && await openBlockingDoor(bank?.tile ?? localTile(), { bot: this, radius: 6, verifyTargetReach: false }))
        opened = await Banking.open({ log });
      if (!opened) {
        if (job)
          job.fails++;
        await Execution.delayTicks(4);
        return false;
      }
    }
    if (await Bank.waitReady(6000, log))
      return true;
    if (!job)
      await Execution.delayTicks(4);
    return false;
  },

  async closeBankAndSync() {
    this.captureOpenBankSnapshot(true);
    await Bank.close();
    this.syncLiveStockFromCache();
  },

  // Stock map with consumable quest-reserved items (Family Crest fish/rubies/runes, Druidic Ritual meats, etc.) subtracted.
  usableStockMap(stockMap = this.bankStock) {
    if (!this.questReserved || this.questReserved.size === 0)
      return stockMap;
    const out = new Map(stockMap);
    for (const [id, qty] of this.questReserved) {
      if (qty > 0 && out.has(id))
        out.set(id, Math.max(0, (out.get(id) ?? 0) - qty));
    }
    return out;
  },

  unreservedBankCount(id) {
    if (!Bank.isOpen())
      return 0;
    const reserved = (this.questReserved.get(id) ?? 0) + (this.fleetStock?.get(id) ?? 0);
    return Math.max(0, bankCount(id) - reserved);
  },

  unreservedBankCountByName(name) {
    if (!Bank.isOpen() || !name)
      return 0;
    const needle = lcName(name);
    let total = 0;
    const matchedIds = new Set;
    for (const item of Bank.items()) {
      if (item && lcName(item.name) === needle) {
        total += item.count ?? 1;
        matchedIds.add(this.normalizeItemId(item));
      }
    }
    let reserved = 0;
    for (const id of matchedIds)
      reserved += (this.questReserved.get(id) ?? 0) + (this.fleetStock?.get(id) ?? 0);
    return Math.max(0, total - reserved);
  }
};
