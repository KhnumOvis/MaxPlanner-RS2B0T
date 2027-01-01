// src/services/navigation/longWalks.js: How long a walk may take, and the places it passes on its way
import { Tile } from "@rs2b0t/api";
import { getTileCoords } from "../../core/abiHelpers.js";
import { walkTilesAtMost } from "./bankDistance.js";

// The client gives a walk this long. When it is over and the bot is no nearer in a straight line, the client takes it for stuck
// and walks straight at the goal, back out of every detour. So the time has to do for the whole way.
const WALK_MS_MIN = 60000;
const WALK_MS_DETOUR = 150000; // for what looks near but may lie behind a river or a wall
const WALK_MS_MAX = 10 * 60000;
const WALK_TICK_MS = 600; // a tile without run energy
const WALK_SHORT = 20;

export function walkLimitMs(from, to) {
  const a = getTileCoords(from), b = getTileCoords(to);
  if (!a || !b)
    return WALK_MS_MIN;
  const line = Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
  // Right here a minute does, also when the nearest bank, over which the table measures, is far
  if (line <= WALK_SHORT && (a.level ?? 0) === (b.level ?? 0))
    return WALK_MS_MIN;
  const under = (c) => c.z >= 6400;
  const tiles = walkTilesAtMost(a, b) ?? (under(a) === under(b) ? line * 2 : 0);
  return Math.min(WALK_MS_MAX, Math.max(WALK_MS_DETOUR, Math.round(tiles * WALK_TICK_MS * 1.5) + 60000));
}

// Parts of the world with a single way in: `out` is the tile before it, `in` the one behind it. `from`: the part that leads to it.
// tests/r52-long-walks.mjs holds them against the server's map.
export var WALK_PARTS = [
  { name: "Paterdomus tunnel", boxes: [[3392, 3455, 9856, 9919]], out: new Tile(3405, 3506, 0), in: new Tile(3405, 9906, 0) },
  { name: "Morytania", boxes: [[3418, 3583, 3200, 3583]], from: "Paterdomus tunnel", out: new Tile(3440, 9887, 0), in: new Tile(3423, 3485, 0) },
  { name: "Taverley Dungeon", boxes: [[2816, 2923, 9728, 9855]], out: new Tile(2884, 3398, 0), in: new Tile(2884, 9798, 0) },
  { name: "Yanille dungeon", boxes: [[2560, 2579, 9500, 9535]], out: new Tile(2569, 3121, 0), in: new Tile(2569, 9525, 0) },
  { name: "Varrock sewers", boxes: [[3200, 3290, 9856, 9919]], out: new Tile(3237, 3459, 0), in: new Tile(3237, 9859, 0) }
];

const partChain = (tile) => {
  const c = getTileCoords(tile), chain = [];
  let part = c && WALK_PARTS.find((p) => p.boxes.some(([x1, x2, z1, z2]) => c.x >= x1 && c.x <= x2 && c.z >= z1 && c.z <= z2));
  for (; part; part = WALK_PARTS.find((p) => p.name === part.from))
    chain.unshift(part);
  return chain;
};

// The tiles to walk to one after the other before the goal itself. Each crossing lies between two walks, so that "nearer in a
// straight line" means something again on both sides of it.
export function walkStops(from, to) {
  const a = partChain(from), b = partChain(to);
  let same = 0;
  while (same < a.length && a[same] === b[same])
    same++;
  return [...a.slice(same).reverse().map((p) => p.in), ...b.slice(same).map((p) => p.out)];
}
