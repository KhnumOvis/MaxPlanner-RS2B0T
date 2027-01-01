// src/services/navigation/roadDangers.js: Monsters beside the roads that a bot walks round while they would attack it
import { getTileCoords } from "../../core/abiHelpers.js";
import { DANGER_ZONES } from "../../data/dangerZones.js";

const WAY_MARGIN = 64; // as far off the straight line as a way is expected to lead
let walkerLevel = 0;

// The bot's combat level. As long as it is not known, no way leads round anything.
export function setWalkerLevel(level) {
  walkerLevel = Number(level) || 0;
}

const inBox = (e, box) => e.x >= box[0] && e.x <= box[1] && e.z >= box[2] && e.z <= box[3];

const touching = (d, o) => o.minX <= d.maxX + 1 && o.maxX >= d.minX - 1 && o.minZ <= d.maxZ + 1 && o.maxZ >= d.minZ - 1;

// The zones to avoid between two places: of monsters that still attack this bot. Not those the walk ends beside, where the detour could
// be a long one, nor those it can't get away from otherwise. With such a
// one goes its whole group, which may shut the place in together. Beside one on the way it holds: a walk may start anew anywhere.
export function dangersOnWay(from, to, level = walkerLevel) {
  const a = getTileCoords(from), b = getTileCoords(to);
  if (!a || !b || !(level > 0))
    return [];
  const [s, e] = [a, b].map((c) => ({ x: c.x, z: c.z >= 6400 ? c.z % 6400 : c.z })); // dungeons lie north of the place above them
  const [x1, x2] = [Math.min(s.x, e.x) - WAY_MARGIN, Math.max(s.x, e.x) + WAY_MARGIN];
  const [z1, z2] = [Math.min(s.z, e.z) - WAY_MARGIN, Math.max(s.z, e.z) + WAY_MARGIN];
  const attacking = DANGER_ZONES.filter((d) => level <= d.upTo);
  const off = new Set(attacking.filter((d) => inBox(e, d.home) || (d.cut && inBox(s, d.cut))));
  for (const d of off)
    attacking.filter((o) => touching(d, o)).forEach((o) => off.add(o));
  return attacking.filter((d) => !off.has(d) && d.maxX >= x1 && d.minX <= x2 && d.maxZ >= z1 && d.minZ <= z2);
}
