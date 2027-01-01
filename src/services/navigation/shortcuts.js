// src/services/navigation/shortcuts.js: Verified 2004scape (r289) agility shortcuts registry & crossing engine
// Facts verified against LostCityRS/Content@289: scripts/skill_agility/scripts/shortcuts.rs2, configs/shortcuts.loc, pack/loc.pack
import { Execution, Locs, Skills, Tile } from "@rs2b0t/api";
import { interactAny, isWithinTile, localTile, planarDist, rethrowStop, walkNear } from "../../core/abiHelpers.js";
import { SHORTCUT_AREAS } from "../../data/shortcutAreas.js";

const SHORTCUT_MAX_FAILS = 3;
const SHORTCUT_COOLDOWN_MS = 5 * 60 * 1000;

export const SHORTCUTS_2004 = Object.freeze([
  {
    id: "coal_trucks_log",
    label: "Coal Trucks log balance",
    locIds: [2296],
    nameRe: /^log balance$/i,
    actions: ["Walk-across", "Cross"],
    level: 20,
    twoWay: true,
    sideA: new Tile(2598, 3477, 0),
    sideB: new Tile(2603, 3477, 0),
    fallDamageFraction: 0
  },
  {
    id: "brimhaven_moss_swing_to",
    label: "Brimhaven moss giant island ropeswing (to island)",
    locIds: [2322],
    nameRe: /^ropeswing$/i,
    actions: ["Swing-on"],
    level: 10,
    twoWay: false,
    sideA: new Tile(2709, 3209, 0),
    sideB: new Tile(2704, 3209, 0),
    fallDamageFraction: 0
  },
  {
    id: "brimhaven_moss_swing_back",
    label: "Brimhaven moss giant island ropeswing (return)",
    locIds: [2323],
    nameRe: /^ropeswing$/i,
    actions: ["Swing-on"],
    level: 1, // r289 skips level check on tree_ropeswing2 to prevent softlocks
    twoWay: false,
    sideA: new Tile(2705, 3205, 0),
    sideB: new Tile(2709, 3205, 0),
    fallDamageFraction: 0
  },
  {
    id: "ogre_island_swing",
    label: "Feldip ogre island ropeswing",
    locIds: [2324],
    nameRe: /^ropeswing$/i,
    actions: ["Swing-on"],
    level: 10,
    twoWay: false,
    sideA: new Tile(2511, 3091, 0),
    sideB: new Tile(2511, 3096, 0),
    fallDamageFraction: 0
  },
  {
    id: "edgeville_dungeon_monkeybars",
    label: "Edgeville Dungeon monkeybars",
    locIds: [2320],
    nameRe: /^monkeybars$/i,
    actions: ["Swing across", "Swing-across"],
    level: 15,
    twoWay: true,
    sideA: new Tile(3120, 9964, 0),
    sideB: new Tile(3121, 9969, 0),
    fallDamageFraction: 0.16
  },
  {
    id: "karamja_log_balance",
    label: "Karamja rotten log balance",
    locIds: [2332],
    nameRe: /^a wooden log$|^log balance$/i,
    actions: ["Cross"],
    level: 1,
    twoWay: true,
    sideA: new Tile(2906, 3049, 0),
    sideB: new Tile(2910, 3049, 0),
    fallDamageFraction: 0.08
  },
  {
    id: "yanille_dungeon_ledge",
    label: "Yanille Dungeon balancing ledge",
    locIds: [],
    nameRe: /^balancing ledge$/i,
    actions: ["Walk-across"],
    level: 40,
    twoWay: true,
    sideA: new Tile(2580, 9520, 0),
    sideB: new Tile(2580, 9512, 0),
    fallDamageFraction: 0.15
  }
]);

export function effectiveAgilityLevel() {
  try {
    return typeof Skills?.effective === "function" ? Skills.effective("agility") : Skills.level("agility");
  } catch {
    return 1;
  }
}

export function hasHpForShortcut(shortcut) {
  if (!shortcut?.fallDamageFraction || shortcut.fallDamageFraction <= 0)
    return true;
  const maxHp = Math.max(10, Skills.level("hitpoints"));
  const curHp = typeof Skills?.effective === "function"
    ? Skills.effective("hitpoints")
    : Math.round(Skills.hpFraction() * maxHp);
  const worstHit = Math.ceil(maxHp * shortcut.fallDamageFraction) + 3;
  return curHp > worstHit;
}

const isInArea = (rects, t) => rects.some(([x1, x2, z1, z2]) => t.x >= x1 && t.x <= x2 && t.z >= z1 && t.z <= z2);

// Does crossing from `entry` to `exit` shorten the way on foot? By the server's map: in a straight line every river looks like a saving.
export function shortcutSaves(id, entry, exit, from, to) {
  const known = SHORTCUT_AREAS[id];
  if (!known || [entry, exit, from, to].some((t) => (t.level ?? 0) !== 0))
    return false;
  if (known.area)
    return isInArea(known.area, from) === isInArea(known.area, entry) && isInArea(known.area, to) === isInArea(known.area, exit);
  const leg = known.legs[`${entry.x},${entry.z}`];
  return !!leg && isInArea(leg.near, from) && isInArea(leg.goals, to);
}

// Pure selector so shortcut choices are easy to unit-test without mocking Locs/Execution.
export function selectShortcutForLeg(from, to, {
  agilityLevel = effectiveAgilityLevel(),
  maxApproachDist = 24,
  isAllowed = () => true,
  isOnCooldown = () => false,
  hasHp = hasHpForShortcut,
  shortcuts = SHORTCUTS_2004
} = {}) {
  if (!from || !to || (from.level ?? 0) !== (to.level ?? 0))
    return null;
  let best = null;
  for (const shortcut of shortcuts) {
    if (agilityLevel < shortcut.level)
      continue;
    if (!isAllowed(shortcut) || isOnCooldown(shortcut.id) || !hasHp(shortcut))
      continue;
    const legs = shortcut.twoWay
      ? [[shortcut.sideA, shortcut.sideB], [shortcut.sideB, shortcut.sideA]]
      : [[shortcut.sideA, shortcut.sideB]];
    for (const [entry, exit] of legs) {
      if ((entry.level ?? 0) !== (from.level ?? 0))
        continue;
      const entryDist = planarDist(from, entry);
      if (entryDist > maxApproachDist)
        continue;
      if (!shortcutSaves(shortcut.id, entry, exit, from, to))
        continue;
      if (!best || entryDist < best.entryDist)
        best = { shortcut, entry, exit, entryDist };
    }
  }
  return best;
}

export const shortcutMethods = {
  shortcutState() {
    this.shortcutFailures ??= new Map();
    return this.shortcutFailures;
  },

  isShortcutOnCooldown(shortcutId, now = Date.now()) {
    const rec = this.shortcutState().get(shortcutId);
    return !!rec && rec.cooldownUntil > now;
  },

  recordShortcutFailure(shortcutId, now = Date.now()) {
    const map = this.shortcutState();
    const prev = map.get(shortcutId) ?? { fails: 0, cooldownUntil: 0 };
    const fails = prev.fails + 1;
    const cooldownUntil = fails >= SHORTCUT_MAX_FAILS ? now + SHORTCUT_COOLDOWN_MS : 0;
    map.set(shortcutId, { fails: cooldownUntil ? 0 : fails, cooldownUntil });
    if (cooldownUntil)
      this.log?.(`shortcut ${shortcutId}: paused for ${Math.round(SHORTCUT_COOLDOWN_MS / 60000)}m after ${fails} failures`);
  },

  recordShortcutSuccess(shortcutId) {
    this.shortcutState().delete(shortcutId);
    if (this.navTelemetry) {
      this.navTelemetry.shortcutsUsed = (this.navTelemetry.shortcutsUsed ?? 0) + 1;
      this.navTelemetry.lastShortcut = shortcutId;
    }
  },

  bestShortcutFor(destTile, maxApproachDist = 24) {
    if (!destTile || !this.settings?.bool?.("useShortcuts", true))
      return null;
    const here = localTile();
    if (!here)
      return null;
    return selectShortcutForLeg(here, destTile, {
      maxApproachDist,
      isAllowed: (s) => !s.reqQuest || this.isQuestConfirmedComplete?.(s.reqQuest),
      isOnCooldown: (id) => this.isShortcutOnCooldown(id)
    });
  },

  async tryCrossShortcut(choice, destTile = null) {
    if (!choice?.shortcut || !choice.entry || !choice.exit)
      return false;
    const { shortcut, entry, exit } = choice;
    if (!isWithinTile(entry, 1)) {
      this.status = `walking to ${shortcut.label}`;
      await walkNear(entry, 1, false);
      if (!isWithinTile(entry, 2)) {
        this.recordShortcutFailure(shortcut.id);
        return false;
      }
    }
    const loc = Locs.query().where((l) => {
      if (!l)
        return false;
      if (shortcut.locIds.length > 0 && shortcut.locIds.includes(l.id))
        return true;
      return !!shortcut.nameRe && shortcut.nameRe.test(String(l.name ?? ""));
    }).withinOf(entry, 5).nearest();
    if (!loc) {
      this.recordShortcutFailure(shortcut.id);
      return false;
    }
    const beforeExitDist = planarDist(localTile(), exit);
    const crossed = () => {
      const now = localTile();
      return !!now && (planarDist(now, exit) <= 2 || planarDist(now, exit) < beforeExitDist - 2);
    };
    this.status = `crossing ${shortcut.label}`;
    let ok = false;
    try {
      if (await interactAny(loc, shortcut.actions)) {
        await Execution.delayUntil(crossed, 9000);
        ok = crossed();
      }
    } catch (err) {
      rethrowStop(err);
      this.recordError?.("navigation:tryCrossShortcut", err);
    }
    if (!ok) {
      this.recordShortcutFailure(shortcut.id);
      return false;
    }
    this.recordShortcutSuccess(shortcut.id);
    this.log?.(`crossed ${shortcut.label}${destTile ? ` toward (${destTile.x}, ${destTile.z})` : ""}`);
    return true;
  }
};
