// src/core/abiHelpers.js: Clean v1 ABI Primitives & Shared ChatDialog Driver
import { Bank, ChatDialog, DirectNavigator, ENT_NPC_IDS, Execution, Game, Inventory, Locs, NAV_WITH_TELES, Npcs, Players, Reachability, Shop, Tile, Trade, Traversal, depositAllExcept, isEntNpcId, withdrawOp, Equipment } from "@rs2b0t/api";
import { cleanUsername, escapeRegex, normalizeName, stripChatEffects } from "./chatParsers.js";
import { CUT_OFF_AREAS } from "../data/cutOffAreas.js";
import { ORDINARY_DOOR_IDS } from "../data/doorIds.js";
import { COINS_ID, ITEM_ALIASES, ITEM_NAMES, ITEM_SEARCH_PHRASES, noteOf, WHITE_WOLF_DIVIDER_X } from "../data/items.js";
import { BRIMHAVEN_AGILITY, GNOME_AGILITY } from "../data/world.js";
import { walkLimitMs, walkStops } from "../services/navigation/longWalks.js";
import { dangersOnWay } from "../services/navigation/roadDangers.js";

// Shared multi-page NPC/object dialog driver (replaces ad-hoc continue/options loops across boats, healers, ladders & quests).
export async function driveChatDialog(optionMatcher = null, {
  maxSteps = 8,
  stopWhen = null,
  requireOpen = false,
  breakOnMatch = false,
  breakOnNoMatch = false,
  waitAfterOptionMs = 0,
  stepTicks = 2
} = {}) {
  let sawOpen = ChatDialog.isOpen();
  let steps = 0;
  const matchOption = (opts) => {
    if (!optionMatcher || !Array.isArray(opts) || opts.length === 0)
      return null;
    if (typeof optionMatcher === "function")
      return opts.find((o) => optionMatcher(String(o ?? ""))) ?? null;
    if (optionMatcher instanceof RegExp)
      return opts.find((o) => optionMatcher.test(String(o ?? ""))) ?? null;
    if (Array.isArray(optionMatcher)) {
      for (const m of optionMatcher) {
        const hit = m instanceof RegExp
          ? opts.find((o) => m.test(String(o ?? "")))
          : opts.find((o) => String(o ?? "").toLowerCase().includes(String(m).toLowerCase()));
        if (hit)
          return hit;
      }
    }
    return null;
  };
  for (let s = 0; s < maxSteps; s++) {
    if (stopWhen && stopWhen())
      break;
    if (requireOpen && !ChatDialog.isOpen())
      break;
    if (ChatDialog.isOpen())
      sawOpen = true;
    if (ChatDialog.canContinue()) {
      await ChatDialog.continue();
      steps++;
      await Execution.delayTicks(stepTicks);
      continue;
    }
    const opts = ChatDialog.options();
    const pick = matchOption(opts);
    if (pick) {
      await ChatDialog.chooseOption(pick);
      steps++;
      if (waitAfterOptionMs > 0 && stopWhen)
        await Execution.delayUntil(() => stopWhen(), waitAfterOptionMs);
      if (breakOnMatch)
        break;
      await Execution.delayTicks(stepTicks);
      continue;
    }
    if (breakOnNoMatch)
      break;
    await Execution.delayTicks(stepTicks);
  }
  return { sawOpen, steps };
}

export function stepBracket(lvl, steps) {
  let b = 0;
  for (const s of steps) {
    if (lvl >= s)
      b = s;
  }
  return b;
}

export function getTileCoords(tile) {
  if (!tile)
    return null;
  const x = tile.x ?? tile.worldX;
  const z = tile.z ?? tile.y ?? tile.worldZ;
  const level = tile.level ?? tile.plane ?? 0;
  if (typeof x !== "number" || typeof z !== "number")
    return null;
  return { x, z, level };
}

export function chebyshevDist(a, b) {
  const ca = getTileCoords(a);
  const cb = getTileCoords(b);
  if (!ca || !cb || ca.level !== cb.level)
    return Infinity;
  return Math.max(Math.abs(ca.x - cb.x), Math.abs(ca.z - cb.z));
}

// Plane-tolerant distance for sorting nearest spots/vendors/banks even when player stands on plane 1/2 (e.g. Gnome Stronghold bank or spinning wheel).
export function planarDist(a, b) {
  const ca = getTileCoords(a);
  const cb = getTileCoords(b);
  if (!ca || !cb)
    return Infinity;
  return Math.max(Math.abs(ca.x - cb.x), Math.abs(ca.z - cb.z)) + (ca.level !== cb.level ? 15 : 0);
}

// Safe sequential interaction fallback — avoids the `await (a.interact("X") || a.interact("Y"))` Promise short-circuit trap!
export async function interactAny(entity, ops, onError = null) {
  if (!entity || !Array.isArray(ops))
    return false;
  for (const op of ops) {
    try {
      if (await entity.interact(op))
        return true;
    } catch (err) {
      rethrowStop(err);
      if (typeof onError === "function")
        onError(err, op);
    }
  }
  return false;
}

var WWM_AVOID_ZONES = Object.freeze([
  "white-wolf-mountain",
  { minX: 2838, maxX: 2888, minZ: 3448, maxZ: 3532, level: 0 }
]);

// The Wilderness above ground, by the server's own border. The shortest way from Falador, the Monastery, Ice Mountain or Goblin
// Village to Edgeville cuts through its edge, where other players may attack.
export const WILDERNESS_ZONE = Object.freeze({ minX: 2944, maxX: 3391, minZ: 3520, maxZ: 3967, level: 0 });

export function isWildernessTile(tile) {
  const { minX, maxX, minZ, maxZ } = WILDERNESS_ZONE;
  return isInRect(tile, minX, maxX, minZ, maxZ);
}

// 2004scape r289 wilderness level above ground (1 at z=3520..3527, +1 every 8 tiles north).
export function wildernessLevelOfTile(tile) {
  if (!isWildernessTile(tile))
    return 0;
  const c = getTileCoords(tile);
  return c ? Math.max(1, Math.floor((c.z - 3520) / 8) + 1) : 0;
}

// The zone to walk round, or nothing for a walk that is meant to end in there or has to get out of there.
export function wildernessToAvoid(dest, from = localTile()) {
  return isWildernessTile(dest) || isWildernessTile(from) ? [] : [WILDERNESS_ZONE];
}

var _wwmWalkBlocked = true;

export function setWwmWalkBlocked(blocked) {
  _wwmWalkBlocked = !!blocked;
}

let wolvesAttack = true;

// Whether the wolves up there attack this bot: then no walk may lead over the slopes, only to a place on them.
export function setWolvesAttack(attack) {
  wolvesAttack = !!attack;
}

function isWwmWalkBlocked() {
  return _wwmWalkBlocked;
}

export function isInWhiteWolfPass(tile) {
  const c = getTileCoords(tile);
  if (!c || (c.level ?? 0) !== 0)
    return false;
  // White Wolf Mountain west ramp, summit, and east Taverley ramp (keeps Catherby <=2836 & beach z<=3438, Taverley/Burthorpe >=2890 clear)
  return c.x >= 2838 && c.x <= 2888 && c.z >= 3448 && c.z <= 3532;
}

// The dwarves' tunnel below the mountain
export function isMountainTunnelTile(tile) {
  return isInRect(tile, 2812, 2884, 9850, 9900);
}

const UNDERGROUND_Z = 6400;

export function mountainSideOfTile(tile) {
  const c = getTileCoords(tile);
  if (!c)
    return null;
  // Burthorpe / Death Plateau / Trollheim corridor north of WWM belongs to East (Asgarnia), not West Kandarin
  if (c.x >= 2800 && c.z >= 3538)
    return "east";
  return c.x < WHITE_WOLF_DIVIDER_X ? "west" : "east";
}

export function isSameSideOfMountain(fromTile, toTile) {
  const a = getTileCoords(fromTile);
  const b = getTileCoords(toTile);
  if (!a || !b)
    return true;
  if (isInWhiteWolfPass(b))
    return false;
  if (a.z >= UNDERGROUND_Z && b.z >= UNDERGROUND_Z) // the mountain divides nothing below ground
    return true;
  return mountainSideOfTile(a) === mountainSideOfTile(b);
}

export function getAllNearbyPlayers(radius = 25) {
  return Players.query().within(radius).results();
}

export function toIdSet(val) {
  if (!val)
    return new Set;
  if (val instanceof Set)
    return val;
  return new Set(val);
}

function getAllNearbyNpcs(anchor, radius = 18) {
  return (anchor ? Npcs.query().withinOf(anchor, radius).results() : Npcs.query().within(radius).results());
}

export function nearbyEntTiles(anchor, radius = 18) {
  const entIds = toIdSet(ENT_NPC_IDS);
  const tiles = [];
  for (const npc of getAllNearbyNpcs(anchor, radius)) {
    if (!npc)
      continue;
    if (isEntNpcId(npc.id) || entIds.has(npc.id) || /\bent\b|tree spirit/i.test(npc.name ?? "")) {
      const t = npc.tile();
      if (getTileCoords(t))
        tiles.push(t);
    }
  }
  return tiles;
}

export function findNearbyPlayer(name, radius = 25) {
  const norm = normalizeName(name);
  if (!norm)
    return null;

  const all = getAllNearbyPlayers(radius);
  for (const p of all) {
    const pName = p?.name;
    if (normalizeName(pName) === norm)
      return p;
  }

  const clean = cleanUsername(name);
  const nbsp = clean.replace(/ /g, "\u00a0");
  for (const variant of [clean, nbsp]) {
    try {
      const hit = Players.query().name(variant).within(radius).first();
      if (hit)
        return hit;
    } catch { /* ignore */ }
  }

  return Players.query().within(radius).where((p) => normalizeName(p?.name) === norm).first() ?? null;
}

export function localTile() {
  return Game.tile() ?? null;
}

export function isWithinTile(target, radius) {
  return chebyshevDist(Game.tile(), target) <= radius;
}

export function canReachTile(dest) {
  if (!dest)
    return false;
  if (Reachability.canReach(dest))
    return true;
  if (!Reachability.walkable(dest))
    return !Reachability.probeable(dest) || Boolean(Reachability.canReach(dest, { adjacentOk: true }));
  return false;
}

export function isAtReachableTile(dest, radius = 2) {
  return isWithinTile(dest, radius) && canReachTile(dest);
}

// Shared door/gate opening & reachability-aware interaction helpers.
const DEFAULT_DOOR_NAMES = ["Door", "Large door", "Double door", "Gate", "Prison door", "Cell door", "Curtain", "Fence", "Tree door"];
const DOOR_OPEN_OPS = ["Open", "Push", "Squeeze-through", "Go-through", "Enter"];
const DOOR_FAIL_COOLDOWN_MS = 60000; // doubled each time the same door fails again
const DOOR_FAIL_COOLDOWN_MAX_MS = 480000;
const DOOR_TROUBLE_MEMORY_MS = 1800000;
const DOOR_LOCKED_COOLDOWN_MS = 180000;
const DOOR_FAIL_MEMORY_MS = 180000; // two failures further apart than this have nothing to do with each other
const DOOR_RECLOSE_MS = 20000;
const DOOR_SIDE_PAUSE_MS = 15000;
const DOOR_SEARCH_RADIUS = 48; // about what the client has loaded around the bot
const DOOR_ROUTE_TILES = 8000;
// The client's own search stops after 400 tiles: in open country that is a dozen steps, and everything beyond looks shut off.
const IN_REACH = Object.freeze({ adjacentOk: true, maxSteps: 4000 });
const doorCooldowns = new Map();
const doorTroubles = new Map(); // how often a door was left alone lately, for how long the next time

// Is there a way to the tile, or to the one beside it, without opening a door?
export function inReach(tile) {
  return !!tile && Boolean(Reachability.canReach(tile, IN_REACH));
}

function doorTileKey(tile) {
  const c = getTileCoords(tile);
  return c ? `${c.x},${c.z},${c.level}` : null;
}

export function clearDoorCooldowns() {
  doorCooldowns.clear();
  doorTroubles.clear();
}

export function isDoorOnCooldown(tile, now = Date.now()) {
  const key = doorTileKey(tile);
  if (!key)
    return false;
  const entry = doorCooldowns.get(key);
  if (!entry)
    return false;
  if (entry.until && now < entry.until)
    return true;
  if (entry.until && now >= entry.until)
    doorCooldowns.delete(key);
  return false;
}

export function noteDoorBlocked(tile, cooldownMs = DOOR_LOCKED_COOLDOWN_MS, now = Date.now()) {
  const key = doorTileKey(tile);
  if (!key)
    return;
  const prev = doorCooldowns.get(key);
  doorCooldowns.set(key, { fails: (prev?.fails ?? 0) + 1, until: now + cooldownMs });
}

// For how long a door that failed again is left alone: another way or another task has its turn meanwhile.
function doorPause(key, now) {
  const old = doorTroubles.get(key);
  const times = (old && now - old.at < DOOR_TROUBLE_MEMORY_MS ? old.times : 0) + 1;
  doorTroubles.set(key, { times, at: now });
  return Math.min(DOOR_FAIL_COOLDOWN_MAX_MS, DOOR_FAIL_COOLDOWN_MS * 2 ** (times - 1));
}

function matchingDoorOps(loc, ops) {
  let acts;
  try {
    acts = loc?.actions?.();
  } catch (err) {
    rethrowStop(err);
    return [];
  }
  if (!Array.isArray(acts))
    return [];
  const wanted = new Set(ops.map((op) => normalizeName(op)));
  const out = [];
  for (const raw of acts) {
    const label = String(raw ?? "").trim();
    if (!label || /^close$/i.test(label))
      continue;
    if (wanted.has(normalizeName(label)))
      out.push(label);
  }
  return out;
}

// A Loc keeps the actions it had when it was looked up, so an opened door has to be looked up again.
function isDoorStillShut(door, ops) {
  const key = doorTileKey(door.tile?.());
  const q = Locs.query().where((l) => l && l.name === door.name && doorTileKey(l.tile?.()) === key && matchingDoorOps(l, ops).length > 0);
  return !!q.withinOf(door.tile(), 0).nearest();
}

// A door belongs to the tile on one side of it. From the other side only the tile next to it can be reached.
function canStandAtDoor(doorTile) {
  const c = getTileCoords(doorTile);
  return !!c && [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => Reachability.canReach(new Tile(c.x + dx, c.z + dz, c.level), { maxSteps: IN_REACH.maxSteps }));
}

function doorScore(locTile, here, targetTile, aroundTile) {
  const reachPenalty = canStandAtDoor(locTile) ? 0 : 100;
  let midDist = planarDist(locTile, aroundTile ?? targetTile ?? here);
  if (here && targetTile) {
    const hc = getTileCoords(here);
    const tc = getTileCoords(targetTile);
    const lc = getTileCoords(locTile);
    if (hc && tc && lc && hc.level === lc.level) {
      const mx = (hc.x + tc.x) / 2;
      const mz = (hc.z + tc.z) / 2;
      midDist = Math.hypot(lc.x - mx, lc.z - mz);
    }
  }
  const nearPenalty = here ? planarDist(locTile, here) * 0.15 : 0;
  return reachPenalty + midDist + nearPenalty;
}

// The ways from here that lead through doors. `first(tile)`: the first door on the shortest way there, as { door, close, past },
// or null when there is none or none is needed. `close`: an open door whose leaf blocks the way, as in West Ardougne's terraces.
// `past`: the tile behind the door. `out(tile)`: the same for a far tile, but only for a bot that is shut in. `climb(up)`: to
// the nearest stairs or ladder, unless one can be walked to. `opts.allow(door)`: which doors may be used at all.
function doorRoutes(opts = {}) {
  const here = getTileCoords(localTile());
  if (!here || typeof Reachability.canStep !== "function" || typeof Reachability.walkable !== "function")
    return null;
  const nameSet = new Set((opts.names ?? DEFAULT_DOOR_NAMES).map((nm) => normalizeName(nm)));
  const ops = opts.ops ?? DOOR_OPEN_OPS;
  const now = opts.now ?? Date.now();
  const doors = new Map();
  for (const door of Locs.query().where((l) => l && nameSet.has(normalizeName(l.name)) && (!opts.allow || opts.allow(l))).withinOf(here, DOOR_SEARCH_RADIUS).results() ?? []) {
    const c = getTileCoords(door.tile());
    const shut = matchingDoorOps(door, ops).length > 0;
    if (!c || c.level !== here.level || isDoorOnCooldown(c, now) || (!shut && (opts.ops || !door.actions().some((a) => /^close$/i.test(String(a ?? ""))))))
      continue;
    doors.set(`${c.x},${c.z}`, { door, close: !shut });
  }
  // The client does not say on which side of its tile a door is, so each side that is walled off may be it, until a try has failed
  const doorOn = (tileKey, dx, dz) => {
    const found = doors.get(tileKey);
    if (!found)
      return null;
    const side = `${tileKey},${here.level}:${dx},${dz}`;
    return now < (doorCooldowns.get(side)?.until ?? 0) ? null : { ...found, side };
  };
  const seen = new Map([[`${here.x},${here.z}`, { cost: 0, first: null }]]);
  const queue = [[here]], edge = new Map(); // edge: where the client's map, or this search, ends
  let looked = 0;
  for (let cost = 0; cost < queue.length && looked < DOOR_ROUTE_TILES; cost++) {
    for (const at of queue[cost] ?? []) {
      const key = `${at.x},${at.z}`, mine = seen.get(key);
      if (mine.cost !== cost)
        continue;
      looked++;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const to = new Tile(at.x + dx, at.z + dz, here.level), toKey = `${to.x},${to.z}`;
          if (!dx && !dz)
            continue;
          if (Math.max(Math.abs(to.x - here.x), Math.abs(to.z - here.z)) > DOOR_SEARCH_RADIUS || Reachability.probeable?.(to) === false) {
            edge.set(key, at);
            continue;
          }
          let through = null;
          if (!Reachability.canStep(at, to)) {
            through = dx && dz ? null : doorOn(toKey, -dx, -dz) ?? (Reachability.walkable(to) ? doorOn(key, dx, dz) : null);
            if (!through)
              continue;
          }
          const next = cost + (!through ? 1 : through.close ? 30 : 6);
          if (next < (seen.get(toKey)?.cost ?? Infinity)) {
            seen.set(toKey, { cost: next, first: mine.first ?? (through && { ...through, past: to }) });
            (queue[next] ??= []).push(to);
          }
        }
      }
    }
  }
  const nearest = (list) => list.sort((a, b) => a.cost - b.cost)[0];
  const beside = (c) => [[0, 1], [1, 0], [0, -1], [-1, 0]].map(([dx, dz]) => seen.get(`${c.x + dx},${c.z + dz}`)).filter(Boolean);
  const first = (tile) => {
    const c = getTileCoords(tile);
    return c && c.level === here.level ? (seen.get(`${c.x},${c.z}`) ?? nearest(beside(c)))?.first ?? null : null;
  };
  const out = (tile) => {
    const ends = [...edge].map(([key, at]) => ({ first: seen.get(key).first, cost: seen.get(key).cost + Math.max(Math.abs(at.x - tile.x), Math.abs(at.z - tile.z)) }));
    return looked >= DOOR_ROUTE_TILES || ends.some((e) => !e.first) ? null : nearest(ends)?.first ?? null;
  };
  const climb = (up) => {
    const op = up ? /^(climb|walk)(-?up)?$/i : /^(climb|walk)(-?down)?$/i;
    const ways = [];
    for (const loc of Locs.query().where((l) => l && /ladder|stair/i.test(l.name ?? "") && l.actions().some((a) => op.test(String(a ?? "")))).withinOf(here, DOOR_SEARCH_RADIUS).results() ?? []) {
      const c = getTileCoords(loc.tile());
      if (!c || c.level !== here.level)
        continue;
      for (let i = 0; i < 9; i++) { // stairs are up to three tiles wide and long
        const t = new Tile(c.x + i % 3, c.z + Math.floor(i / 3), here.level);
        if (i && Reachability.walkable(t))
          continue;
        const near = beside(t);
        if (near.some((n) => !n.first) && inReach(t))
          return { found: true, way: null };
        ways.push(...near.filter((n) => n.first));
      }
    }
    return { found: ways.length > 0, way: nearest(ways)?.first ?? null };
  };
  return { first, out, climb };
}

// The shut doors around a target that are worth a try, the likeliest first.
function shutDoors(targetTile, opts = {}) {
  const here = localTile();
  const around = opts.aroundTile ?? targetTile ?? here;
  if (!around)
    return [];
  const names = opts.names ?? DEFAULT_DOOR_NAMES;
  const ops = opts.ops ?? DOOR_OPEN_OPS;
  const radius = opts.radius ?? 8;
  const nameSet = new Set(names.map((nm) => normalizeName(nm)));
  const now = opts.now ?? Date.now();
  const baseQuery = Locs?.query?.();
  if (!baseQuery || typeof baseQuery.where !== "function")
    return [];
  const q = baseQuery
    .where((l) => {
      if (!l || !nameSet.has(normalizeName(l.name)))
        return false;
      const lt = l.tile?.();
      if (lt && isDoorOnCooldown(lt, now))
        return false;
      return matchingDoorOps(l, ops).length > 0;
    })
    .withinOf(around, radius);
  const candidates = typeof q.results === "function"
    ? (q.results() ?? []).filter(Boolean)
    : [q.nearest()].filter(Boolean);
  return candidates.map((door) => ({ door, score: doorScore(door.tile?.(), here, targetTile, around) }))
    .sort((a, b) => a.score - b.score).map((d) => d.door);
}

// True once the door is open, or has let the player through: many doors here do that and shut again behind them.
export async function openBlockingDoor(targetTile, opts = {}) {
  const here = localTile();
  const now = opts.now ?? Date.now();
  const routes = !opts.way && targetTile && here && doorTileKey(targetTile) !== doorTileKey(here) ? doorRoutes(opts) : null;
  const way = opts.way ?? routes?.first(targetTile) ?? null;
  // No way through any door: another one would be opened for nothing, unless the caller only wants a door near a place opened
  const door = way?.door ?? (routes && opts.verifyTargetReach !== false ? null : shutDoors(targetTile, opts)[0]);
  if (!door)
    return false;
  const ops = way?.close ? ["Close"] : opts.ops ?? DOOR_OPEN_OPS;
  const dt = door.tile?.();
  const matchOps = way?.close ? ops : matchingDoorOps(door, ops);
  if (opts.bot)
    opts.bot.status = `${way?.close ? "closing" : "opening"} ${door.name || "door"}`;
  const wentThrough = () => {
    const at = localTile();
    return !!here && !!at && doorTileKey(at) !== doorTileKey(here) && !Reachability.canReach(here, { maxSteps: IN_REACH.maxSteps });
  };
  const isOpen = () => (targetTile && opts.verifyTargetReach !== false && inReach(targetTile))
    || !isDoorStillShut(door, ops) || wentThrough();
  const clickedAt = Date.now();
  const walkMs = here && dt ? planarDist(here, dt) * 600 : 0; // the walk to the door comes first
  const opened = await interactAny(door, matchOps) && (await Execution.delayUntil(isOpen, opts.waitMs ?? 3500 + walkMs) || isOpen());
  const key = doorTileKey(dt), after = now + Date.now() - clickedAt; // the walk to the door can take longer than a short pause
  if (opened) {
    doorTroubles.delete(key);
    if (key && way?.close)
      doorCooldowns.set(key, { fails: 0, until: after + DOOR_RECLOSE_MS, at: after }); // no opening and closing in turns
    else if (key)
      doorCooldowns.delete(key);
    await Execution.delayTicks(1); // a door that lets the player through is still moving them
    return true;
  }
  if (way)
    doorCooldowns.set(way.side, { fails: 1, until: after + DOOR_SIDE_PAUSE_MS });
  if (key) {
    const prev = doorCooldowns.get(key);
    const fails = (prev && now - (prev.at ?? now) < DOOR_FAIL_MEMORY_MS ? prev.fails : 0) + 1;
    const pause = fails < 2 ? 0 : opts.cooldownMs ?? doorPause(key, now);
    const until = pause && now + pause;
    doorCooldowns.set(key, { fails, until, at: now });
    if (until > 0)
      opts.bot?.log?.(`door blocked: ${door.name || "door"} at (${key}) — cooling down ${Math.round(pause / 1000)}s`);
  }
  return false;
}

// Whom to fight, from `query()`: an attacker first, then a free one in reach. One that is out of reach only when it attacks the
// bot or a door may lead to it; otherwise null, as waiting for the next one is better than running against a wall.
export function pickFightTarget(query, alive) {
  const near = new Map(); // each look for a way is a search over the map, and every query makes new objects
  const reach = (npc) => {
    const key = doorTileKey(npc.tile());
    if (!near.has(key))
      near.set(key, inReach(npc.tile()));
    return near.get(key);
  };
  let routes;
  const behindDoor = (npc) => {
    routes ??= doorRoutes()?.first ?? ((tile) => shutDoors(tile).some((door) => canStandAtDoor(door.tile())));
    return !!routes(npc.tile());
  };
  const free = (npc) => alive(npc) && !npc.inCombat && !npc.targetsAnotherPlayer();
  return query().where((npc) => alive(npc) && npc.targetsMe() && reach(npc)).nearest()
    ?? query().where((npc) => free(npc) && reach(npc)).nearest()
    ?? query().where((npc) => alive(npc) && npc.targetsMe()).nearest()
    ?? query().where((npc) => free(npc) && behindDoor(npc)).nearest();
}

export async function interactReachable(entity, ops, opts = {}) {
  if (!entity)
    return false;
  const opList = Array.isArray(ops) ? ops : [ops];
  const targetTile = entity.tile?.() ?? null;
  const isReachable = () => !targetTile || inReach(targetTile);
  if (opts.checkReach !== false && targetTile && !isReachable()) {
    if (opts.allowOpenDoor !== false) {
      await openBlockingDoor(targetTile, {
        bot: opts.bot,
        names: opts.doorNames,
        ops: opts.doorOps,
        radius: opts.doorRadius ?? 8
      });
    }
    if (!isReachable() && opts.allowWalk !== false) {
      await Traversal.walkResilient(targetTile, {
        radius: opts.walkRadius ?? 1,
        attempts: 1,
        timeoutMs: opts.walkTimeoutMs ?? 8000
      });
    }
    if (!isReachable() && !opts.forceInteract)
      return false;
    if (typeof entity.valid === "function" && !entity.valid())
      return false;
  }
  return await interactAny(entity, opList, opts.onError);
}

// The item and its bank note, if it has one.
export function idsForItem(id) {
  const note = noteOf(id);
  return note ? [id, note] : [id];
}

// Exact check of one trade panel. `ids` are the only items allowed in it.
// qty: total of allowed items; foreign: anything else is in there.
export function inspectPanel(list, ids, baseName = null) {
  let qty = 0;
  let foreign = false;
  for (const item of list ?? []) {
    if (!item)
      continue;
    const count = item.count ?? 1;
    let ok = ids.includes(item.id);
    if (ok && baseName && item.id !== ids[0] && !(item.name && normalizeName(item.name) === normalizeName(baseName)))
      ok = false;
    if (ok && count > 0)
      qty += count;
    else
      foreign = true;
  }
  return { qty, foreign };
}

export function countHeld(ids) {
  let total = 0;
  for (const item of Inventory.items()) {
    if (item && ids.includes(item.id))
      total += item.count ?? 1;
  }
  return total;
}

var PUNCT_KEY_CODES = {
  " ": "Space",
  ".": "Period",
  ",": "Comma",
  ":": "Semicolon",
  ";": "Semicolon",
  "'": "Quote",
  "\"": "Quote",
  "-": "Minus",
  "_": "Minus",
  "=": "Equal",
  "+": "Equal",
  "/": "Slash",
  "?": "Slash",
  "!": "Digit1",
  "@": "Digit2",
  "#": "Digit3",
  "$": "Digit4",
  "%": "Digit5",
  "^": "Digit6",
  "&": "Digit7",
  "*": "Digit8",
  "(": "Digit9",
  ")": "Digit0"
};

function keyCodeFor(key) {
  if (key.length > 1)
    return key;
  if (/^[a-zA-Z]$/.test(key))
    return `Key${key.toUpperCase()}`;
  if (/^[0-9]$/.test(key))
    return `Digit${key}`;
  return PUNCT_KEY_CODES[key] ?? key;
}

// Type a public chat line through the game canvas. The client drops scripted key
// events that have no `code`, so every key (punctuation too) carries one.
export async function sayPublic(text) {
  const line = String(text ?? "").trim().slice(0, 80);
  if (!line || typeof document === "undefined")
    return false;
  const canvas = document.getElementById("canvas") ?? document.querySelector("canvas");
  if (!canvas || Trade.active() || Bank.isOpen() || ChatDialog.isOpen())
    return false;
  const press = async (key, delay = 25) => {
    const code = keyCodeFor(key);
    canvas.dispatchEvent(new KeyboardEvent("keydown", { key, code, bubbles: true, cancelable: true }));
    canvas.dispatchEvent(new KeyboardEvent("keyup", { key, code, bubbles: true, cancelable: true }));
    await Execution.delay(delay);
  };
  try {
    for (let i = 0; i < 30; i++)
      await press("Backspace", 10);
    for (const key of line)
      await press(key, 25);
    await press("Enter", 30);
    return true;
  } catch (err) {
    rethrowStop(err);
    return false;
  }
}

export function invUsed() {
  return Inventory.used();
}

export function invFree() {
  return Inventory.free();
}

export function invFull() {
  return Inventory.isFull();
}

export function invCountById(id) {
  return Inventory.countById(id);
}

function sumMatchingItems(items, nameOrId) {
  const needle = typeof nameOrId === "string" ? nameOrId.toLowerCase() : null;
  let total = 0;
  for (const item of items ?? []) {
    if (!item)
      continue;
    if (needle ? item.name?.toLowerCase() === needle : item.id === nameOrId)
      total += item.count ?? 1;
  }
  return total;
}

function sumCoins(items) {
  let total = 0;
  for (const item of items ?? []) {
    if (!item)
      continue;
    if (item.id === COINS_ID || item.name?.toLowerCase() === "coins")
      total += item.count ?? 1;
  }
  return total;
}

export function invCount(nameOrId) {
  return sumMatchingItems(Inventory.items(), nameOrId);
}

export function invCoins() {
  return sumCoins(Inventory.items());
}

export function bankCount(nameOrId) {
  if (!Bank.isOpen())
    return 0;
  return sumMatchingItems(Bank.items(), nameOrId);
}

export function bankCoins() {
  if (!Bank.isOpen())
    return 0;
  return sumCoins(Bank.items());
}

export function resolveItemIdFromAd(rawItem, preferredId = null) {
  if (!rawItem)
    return null;
  const clean = rawItem.trim().toLowerCase().replace(/^['"]+|['"]+$/g, "");
  const singular = clean.replace(/s$/, "");

  if (preferredId !== null && ITEM_NAMES[preferredId]) {
    const pref = ITEM_NAMES[preferredId].toLowerCase();
    if (pref === clean || pref === singular || pref.replace(/s$/, "") === singular)
      return preferredId;
  }

  if (ITEM_ALIASES[clean] !== undefined)
    return ITEM_ALIASES[clean];
  if (ITEM_ALIASES[singular] !== undefined)
    return ITEM_ALIASES[singular];
  for (const [idStr, name] of Object.entries(ITEM_NAMES)) {
    const lower = name.toLowerCase();
    if (lower === clean || lower === singular || lower.replace(/s$/, "") === singular)
      return Number(idStr);
  }
  return null;
}

var _itemMentionReCache = new Map();

export function findItemMentionedInText(rawText, preferredId = null) {
  const lower = stripChatEffects(rawText).toLowerCase();
  if (!lower)
    return null;
  if (preferredId !== null && ITEM_NAMES[preferredId]) {
    const pref = ITEM_NAMES[preferredId].toLowerCase();
    const key = `pref:${pref}`;
    let re = _itemMentionReCache.get(key);
    if (!re) {
      re = new RegExp(`(?:^|[^a-z])${escapeRegex(pref)}(?:s)?(?:[^a-z]|$)`, "i");
      _itemMentionReCache.set(key, re);
    }
    if (re.test(lower))
      return preferredId;
  }
  for (const [phrase, id] of ITEM_SEARCH_PHRASES) {
    if (phrase.length < 3)
      continue;
    let re = _itemMentionReCache.get(phrase);
    if (!re) {
      re = new RegExp(`(?:^|[^a-z])${escapeRegex(phrase)}(?:[^a-z]|$)`, "i");
      _itemMentionReCache.set(phrase, re);
    }
    if (re.test(lower))
      return id;
  }
  return null;
}

// The client stops a script by rejecting its pending waits with ScriptAborted. Every catch around a wait passes that on.
export function rethrowStop(err) {
  if (err?.name === "ScriptAborted" || err?.name === "WalkStopped")
    throw err;
}

// Between the two screens of a trade no window is open, and a tab in the background can take many seconds to show the second one.
export var TRADE_SCREEN_GAP_MS = 12000;

// Waits for a client call without letting it run past timeoutMs. The call itself cannot be cancelled, so `done` tells the
// caller whether it is still running and flips to true whenever it does end.
export async function settleWithin(promise, timeoutMs) {
  const call = { done: false, value: undefined, error: null };
  Promise.resolve(promise).then(
    (value) => { call.value = value; call.done = true; },
    (err) => { call.error = err ?? new Error("unknown error"); call.done = true; }
  );
  await Execution.delayUntil(() => call.done, timeoutMs);
  return call;
}

// Tells the client's stuck-bot watchdog that the bot is working or waiting on purpose. The docs allow this only after
// checking that it is true: calling it on every loop turns the watchdog off. Jobs use noteObservedProgress() instead.
export function noteAlive() {
  Execution.noteProgress();
}

// ---- Breaking off a walk ----
// The client has no call to end a walk. It looks at the goal object on every step, though, so moving the goal to where the bot
// stands ends it there. A client that copies the goal just walks on to the end, as before.
let walkGoal = null;
let walkStop = null;

// While `wanted` returns true, walkNear ends with a WalkStopped error, which passes every rethrowStop. Null: no walk is stopped.
export function setWalkStop(wanted) {
  walkStop = wanted;
}

// Called on every frame, as the bot keeps moving until its walk has noticed.
export function haltWalk() {
  const here = walkGoal && walkStop?.() ? localTile() : null;
  if (here)
    Object.assign(walkGoal, { x: here.x, z: here.z, level: here.level ?? 0 });
}

function throwIfWalkStopped() {
  if (walkStop?.())
    throw Object.assign(new Error("walk stopped by the player"), { name: "WalkStopped" });
}

// legMs: only a stretch of the way, so that the bot can listen in between
export async function walkNear(dest, radius = 2, useTeles = false, legMs = 0) {
  if (!dest)
    return false;
  throwIfWalkStopped();
  if (isWithinTile(dest, radius) && canReachTile(dest))
    return true;
  const blockWwm = isWwmWalkBlocked();
  const here = localTile();
  const hereInPass = isInWhiteWolfPass(here);
  if (blockWwm) {
    if (isInWhiteWolfPass(dest))
      return false;
    const isSpecial = (t) => isKaramjaTile(t) || isCrandorTile(t) || isEntranaTile(t) || isZanarisTile(t) || isHeroesBasementTile(t) || isAltarPlaneTile(t);
    if (here && !hereInPass && !isSpecial(here) && !isSpecial(dest) && !isSameSideOfMountain(here, dest))
      return false;
  }
  const avoidWolves = !blockWwm && wolvesAttack && !hereInPass && !isInWhiteWolfPass(dest);
  const zones = [...(avoidWolves || (blockWwm && !hereInPass) ? WWM_AVOID_ZONES : []), ...wildernessToAvoid(dest, here)];
  // Never pass NAV_WITH_TELES into Traversal when WWM is locked — safeWalkNear handles approved same-side teleports explicitly.
  const teleOpts = !blockWwm && useTeles ? NAV_WITH_TELES : {};
  const goal = new Tile(dest.x, dest.z, dest.level ?? 0);
  const from = cutOffArea(here);
  // Something solid at the edge of the bot's own area may not be counted as part of it: no reason to leave
  const beside = from?.out && !Reachability.walkable(goal) && Reachability.canReach(goal, IN_REACH);
  const to = cutOffArea(goal) ?? (beside ? from : null);
  if (from !== to && (from ? from.door ?? from.out : to.door ?? to.into)) {
    // One of the two is a place the client knows no way to. Each crossing changes the area, so this ends.
    const { stand, cross } = cutOffWay(from, to, zones);
    const walked = await walkNear(stand, 0, useTeles, legMs);
    const atStand = isWithinTile(stand, 1) && canReachTile(stand);
    if (atStand)
      await stepTo(stand);
    if (atStand && await cross())
      return await walkNear(goal, radius, useTeles, legMs);
    if (legMs > 0 && !atStand)
      return walked; // on its way there
    if (!from)
      return false;
  }
  const walkRound = async (avoidZones) => {
    const avoidOpts = avoidZones.length > 0 ? { avoidZones } : {};
    // A stop that is not reached is no failure: the walk to the goal itself goes on from wherever that is. With teleports the
    // client may know a way that passes none of them.
    for (const stop of legMs > 0 || teleOpts === NAV_WITH_TELES ? [] : walkStops(localTile(), goal)) {
      if (!isWithinTile(stop, WALK_STOP_RADIUS) && !await walkLeg(stop, WALK_STOP_RADIUS, avoidOpts))
        break;
    }
    return await walkLeg(goal, radius, { ...avoidOpts, ...teleOpts }, avoidOpts, legMs);
  };
  const dangers = dangersOnWay(here, goal);
  let walked = await walkRound([...zones, ...dangers]);
  // Not a step nearer: rather past the monsters than not at all
  if (!walked && dangers.length > 0 && here && isWithinTile(here, 6))
    walked = await walkRound(zones);
  // The client also says yes when it only came as near as it could. A stretch that ran out of time is no failure, though.
  if (isAtReachableTile(goal, radius) || (legMs > 0 && doorTileKey(here) !== doorTileKey(localTile())))
    return walked;
  return await passBlockingDoor(goal, [...zones, ...dangers]) ? await walkRound([...zones, ...dangers]) : walked;
}

// The place behind stairs or a door unknown to the client that the tile is in, or null
export function cutOffArea(tile) {
  const c = getTileCoords(tile);
  return c ? CUT_OFF_AREAS.find((a) => a.area.some(([x0, x1, z0, z1, level]) => level === c.level && c.x >= x0 && c.x <= x1 && c.z >= z0 && c.z <= z1)) ?? null : null;
}

// How to leave `from`, or else how to enter `to`: where to stand first, and what to do there. `cross` tells whether it worked.
function cutOffWay(from, to, avoidZones) {
  const area = from ?? to;
  const crossed = () => (cutOffArea(localTile()) === area) !== !!from;
  if (area.door) {
    const [stand, past] = (from ? [...area.door].reverse() : area.door).map(([x, z, level]) => new Tile(x, z, level));
    const step = async () => {
      if (!Reachability.canReach(past, { maxSteps: IN_REACH.maxSteps }))
        await passBlockingDoor(past, avoidZones);
      await stepTo(past); // also through one that stands open, as the client plans no way there
      return crossed();
    };
    return { stand, cross: step };
  }
  const { id, op, at: [x, z, level], stand } = from ? area.out : area.into;
  const climb = async () => {
    const loc = Locs.query().where((l) => l?.id === id).withinOf(new Tile(x, z, level), 2).nearest();
    if (!loc || !await interactAny(loc, [op]))
      return false;
    await Execution.delayUntil(crossed, 6000);
    throwIfWalkStopped();
    if (!crossed())
      return false;
    await Execution.delayTicks(1);
    return true;
  };
  return { stand: new Tile(...stand), cross: climb };
}

const ordinaryDoors = new Set(ORDINARY_DOOR_IDS);

// The client walks through the doors it knows, as they stood when its map was made. One that somebody has shut since, or that it
// does not know, ends the walk. Opens it and steps through, as the client may still not plan a way across it.
async function passBlockingDoor(goal, avoidZones) {
  const here = getTileCoords(localTile());
  if (!here)
    return false;
  const level = goal.level ?? 0;
  const avoided = (t) => avoidZones.some((a) => typeof a === "object" && (a.level ?? t.level) === t.level && isInRect(t, a.minX, a.maxX, a.minZ, a.maxZ));
  const routes = doorRoutes({ allow: (door) => ordinaryDoors.has(door.id) && !avoided(getTileCoords(door.tile())) });
  if (!routes)
    return false;
  const near = level === here.level && planarDist(here, goal) <= DOOR_SEARCH_RADIUS;
  const stairs = near || (level === here.level && level === 0) ? null : routes.climb(level > here.level);
  const way = near ? routes.first(goal) : stairs?.found ? stairs.way : routes.out(goal);
  if (!way || !await openBlockingDoor(goal, { way }))
    return false;
  throwIfWalkStopped();
  await stepTo(way.past);
  return true;
}

// The last steps to a tile close by, straight over the map that is loaded
async function stepTo(tile) {
  if (!isWithinTile(tile, 0) && Reachability.canReach(tile, { maxSteps: IN_REACH.maxSteps }))
    await DirectNavigator.walkTo(tile, 0, 3000);
  throwIfWalkStopped();
}

const WALK_STOP_RADIUS = 3;

// One walk of the client. `plain`: what to try when it does not take the options.
async function walkLeg(tile, radius, opts, plain = opts, legMs = 0) {
  const goal = new Tile(tile.x, tile.z, tile.level ?? 0);
  const resilient = (o) => Traversal.walkResilient(goal, { radius, attempts: 4, timeoutMs: walkLimitMs(localTile(), goal), ...o });
  walkGoal = goal;
  let walked;
  try {
    walked = legMs > 0 ? await Traversal.walkTo(goal, { radius, timeoutMs: legMs, ...plain }) : await resilient(opts);
  } catch (err) {
    rethrowStop(err);
    walked = await resilient(plain);
  } finally {
    if (walkGoal === goal)
      walkGoal = null;
  }
  throwIfWalkStopped(); // a stopped walk looks like an arrival
  return walked;
}

function isInRect(tile, minX, maxX, minZ, maxZ) {
  const c = getTileCoords(tile);
  return !!c && c.x >= minX && c.x <= maxX && c.z >= minZ && c.z <= maxZ;
}

export function isKaramjaTile(tile) {
  // Split along the authentic 2004 coastline so mainland Rimmington (2930..2965, 3200..3250),
  // Melzar's Maze (2925..2945, 3240..3255), and Crandor (2814..2875, 3238..3312) are NEVER misclassified as Karamja!
  return isInRect(tile, 2680, 2865, 2880, 3236) || isInRect(tile, 2865, 2962, 2880, 3188)
    || isInRect(tile, 2963, 3010, 3005, 3070); // east end of the Grand Tree shipyard only
}

export function isCrandorTile(tile) {
  return isInRect(tile, 2814, 2875, 3238, 3312);
}

export function isEntranaTile(tile) {
  return isInRect(tile, 2800, 2880, 3325, 3400);
}

export function isZanarisTile(tile) {
  return isInRect(tile, 3136, 3263, 9472, 9607);
}

export function isHeroesBasementTile(tile) {
  return isInRect(tile, 2880, 2945, 9880, 9925);
}

export function isAltarPlaneTile(tile) {
  const c = getTileCoords(tile);
  return !!c && c.z >= 4700 && c.z <= 5000;
}

export function isBrimhavenArenaTile(tile) {
  const b = BRIMHAVEN_AGILITY.bounds;
  return isInRect(tile, b.minX, b.maxX, b.minZ, b.maxZ);
}

export function isGnomeCourseTile(tile) {
  const b = GNOME_AGILITY.bounds;
  return isInRect(tile, b.minX, b.maxX, b.minZ, b.maxZ);
}

export function isGnomeStrongholdTile(tile) {
  return isInRect(tile, 2365, 2505, 3384, 3535);
}

export function isGrandTreeTile(tile) {
  return isInRect(tile, 2430, 2500, 3465, 3525);
}

// "hall" behind the entrance, "giants" with the moss giants, "stairs", "upper", another part of the dungeon ("other") or "" outside
export function brimhavenRoom(tile) {
  const c = getTileCoords(tile);
  if (!c || c.x < 2624 || c.x > 2751 || c.z < 9472 || c.z > 9599)
    return "";
  if (c.level === 2)
    return "upper";
  if (c.x >= 2690 && c.z >= 9550)
    return "hall";
  if (c.x >= 2637 && c.x <= 2689 && c.z >= 9570)
    return "stairs";
  if (c.x >= 2648 && c.x <= 2689 && c.z >= 9559)
    return "giants";
  return "other";
}

export function inWaterfallDungeon(tile) {
  const c = getTileCoords(tile);
  return !!c && c.x >= 2556 && c.x <= 2600 && c.z >= 9856 && c.z <= 9920;
}

// Down there on a fight: no deliveries, no rounds, until the next trip to the bank.
export function inHuntingDungeon(bot) {
  const here = localTile();
  return !!brimhavenRoom(here) || (bot.activeJob?.campKey === "firegiant" && inWaterfallDungeon(here));
}

// Bank.depositAllMatching does the depositing; the ABI's depositAllExcept only builds the filter for it.
export async function safeDepositAllExcept(keepNames = []) {
  if (!Bank.isOpen())
    return false;
  const keep = new Set(keepNames.map((k) => String(k).toLowerCase()));
  for (let pass = 0; pass < 3; pass++) {
    await Bank.depositAllMatching(depositAllExcept(keepNames));
    await Execution.delayTicks(1);
    const left = Inventory.items().filter((i) => i.name && !keep.has(i.name.toLowerCase()));
    if (left.length === 0)
      return true;
  }
  return false;
}

// Withdraws up to qty and confirms the pack really gained it.
export async function safeWithdrawByName(name, qty) {
  if (!Bank.isOpen() || !name || qty <= 0)
    return false;
  const wanted = String(name).toLowerCase();
  const exact = Bank.items().find((i) => i.name?.toLowerCase() === wanted);
  if (!exact)
    return false;
  const held = () => (Inventory.items())
    .filter((i) => i.name?.toLowerCase() === wanted)
    .reduce((sum, i) => sum + (i.count ?? 1), 0);
  const before = held();
  const available = exact.count ?? 1;
  const want = Math.min(qty, available);
  const allOp = withdrawOp(exact.ops ?? [], "all");
  if (want >= available && want > 10) {
    try {
      await Bank.withdraw(exact.name, allOp ?? "Withdraw-All");
      await Execution.delayUntil(() => held() > before, 3000);
      if (held() > before)
        return true;
    } catch (err) { rethrowStop(err); }
  }
  try {
    await Bank.withdrawX(exact.name, want);
    await Execution.delayUntil(() => held() > before, 3000);
    if (held() > before)
      return true;
  } catch (err) { rethrowStop(err); }
  if (want === 1 || want === 5 || want === 10) {
    const fixedOp = withdrawOp(exact.ops ?? [], String(want));
    if (fixedOp) {
      try {
        await Bank.withdraw(exact.name, fixedOp);
        await Execution.delayUntil(() => held() > before, 3000);
      } catch (err) { rethrowStop(err); }
    }
  }
  return held() > before;
}

// Withdraws up to qty matching by exact item ID first so 2004 server names
// ("Maple longbow", "Dragon leather", "Herb", "Unfinished potion", "Nails", etc.) always work.
export async function safeWithdrawById(id, qty) {
  if (!Bank.isOpen() || id === undefined || id === null || qty <= 0)
    return false;
  const bankItems = Bank.items();
  const exact = bankItems.find((i) => i && i.id === id);
  if (!exact)
    return false;
  const before = invCountById(id);
  const available = exact.count ?? 1;
  const want = Math.min(qty, available);
  const sameNameSlots = bankItems.filter((i) => i && i.name?.toLowerCase() === exact.name?.toLowerCase());

  // Exact ID-based withdrawal first so same-name 2004 items (unid herbs, unf potions, d'hide tiers, bows) never collide.
  const allOp = withdrawOp(exact.ops ?? [], "all");
  if (want >= available && want > 10 && allOp) {
    try {
      await Bank.withdrawById(id, allOp);
      await Execution.delayUntil(() => invCountById(id) > before, 3000);
      if (invCountById(id) > before)
        return true;
    } catch (err) { rethrowStop(err); }
  }
  try {
    await Bank.withdrawXById(id, want);
    await Execution.delayUntil(() => invCountById(id) > before, 3000);
    if (invCountById(id) > before)
      return true;
  } catch (err) { rethrowStop(err); }
  if (want === 1 || want === 5 || want === 10) {
    const fixedOp = withdrawOp(exact.ops ?? [], String(want));
    if (fixedOp) {
      try {
        await Bank.withdrawById(id, fixedOp);
        await Execution.delayUntil(() => invCountById(id) > before, 3000);
        if (invCountById(id) > before)
          return true;
      } catch (err) { rethrowStop(err); }
    }
  }

  // Name-based fallback ONLY when this slot is the unique or first bank entry with exact.name.
  if (sameNameSlots.length === 1 || sameNameSlots[0]?.id === id) {
    try {
      if (want >= available && want > 10 && allOp)
        await Bank.withdraw(exact.name, allOp);
      else
        await Bank.withdrawX(exact.name, want);
    } catch (err) { rethrowStop(err); }
    await Execution.delayUntil(() => invCountById(id) > before, 3000);
  }
  return invCountById(id) > before;
}

// Shop.buy(name, count) clicks the right buy option itself and returns how many it bought.
export async function safeShopBuy(itemNameStr, qty, matchIds = null) {
  if (!Shop.isOpen() || !itemNameStr || qty <= 0)
    return 0;
  const ids = Array.isArray(matchIds) ? matchIds.filter((x) => typeof x === "number" && x > 0) : [];
  const countNow = () => {
    const byName = invCount(itemNameStr);
    if (!ids.length)
      return byName;
    let byIds = 0;
    for (const id of new Set(ids))
      byIds += invCountById(id);
    return Math.max(byName, byIds);
  };
  const before = countNow();
  let got = 0;
  try {
    // Two items can share a name (both halves of the Priest gown), and buying by name always takes the first.
    const sameName = Shop.stock().filter((s) => s?.name?.toLowerCase() === String(itemNameStr).toLowerCase()).length;
    if (sameName > 1 && ids.length) {
      for (const id of new Set(ids))
        got ||= Number(await Shop.buyById(id, qty)) || 0;
    } else {
      got = Number(await Shop.buy(itemNameStr, qty)) || 0;
    }
  } catch (err) {
    rethrowStop(err);
  }
  await Execution.delayUntil(() => countNow() > before, 2500);
  return Math.max(got, countNow() - before);
}

export function hasNonCoinItemsInPack() {
  return Inventory.items().some((i) => i && i.id !== COINS_ID && i.name?.toLowerCase() !== "coins");
}

export async function waitForShopStock(timeoutMs = 2500) {
  if (!Shop.isOpen())
    return [];
  const hasStock = () => Shop.stock().length > 0;
  if (!hasStock())
    await Execution.delayUntil(() => !Shop.isOpen() || hasStock(), timeoutMs);
  if (!Shop.isOpen())
    return [];
  return Shop.stock();
}

export function findShopStockEntry(stockList, itemNameStr, shop = null) {
  const list = stockList ?? [];
  const candidates = [];
  if (itemNameStr)
    candidates.push(String(itemNameStr).toLowerCase().trim());
  if (Array.isArray(shop?.shopItemAliases)) {
    for (const alias of shop.shopItemAliases) {
      const norm = String(alias ?? "").toLowerCase().trim();
      if (norm && !candidates.includes(norm))
        candidates.push(norm);
    }
  }
  for (const cand of candidates) {
    const named = list.filter((s) => s?.name?.toLowerCase().trim() === cand);
    const exact = named.find((s) => s.count > 0) ?? named[0];
    if (exact)
      return exact;
  }
  if (Array.isArray(shop?.shopItemIds) && shop.shopItemIds.length > 0) {
    const idHit = list.find((s) => typeof s?.id === "number" && shop.shopItemIds.includes(s.id));
    if (idHit)
      return idHit;
  }
  const stripPunct = (str) => String(str ?? "").toLowerCase().replace(/['.]/g, "").replace(/\s+/g, " ").trim();
  const normCands = candidates.map(stripPunct).filter(Boolean);
  for (const nc of normCands) {
    const fuzzy = list.find((s) => stripPunct(s?.name) === nc);
    if (fuzzy)
      return fuzzy;
  }
  return null;
}

export function bestOwnedToolName(tierList, skillLevel) {
  const heldNames = new Set([
    ...Inventory.items().map((i) => i.name?.toLowerCase()),
    ...Equipment.items().map((i) => i.name?.toLowerCase())
  ]);
  if (!Array.isArray(tierList))
    return null;
  let best = null;
  let bestReq = -1;
  for (const tier of tierList) {
    const name = typeof tier === "string" ? tier : tier?.name;
    const req = typeof tier === "object" ? (tier.level ?? tier.req ?? 1) : 1;
    if (name && heldNames.has(name.toLowerCase()) && req <= skillLevel && req >= bestReq) {
      best = name;
      bestReq = req;
    }
  }
  return best;
}
