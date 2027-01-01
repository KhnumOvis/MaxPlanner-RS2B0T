// Writes src/data/shortcutAreas.js: between which places an agility shortcut of the script is worth taking.
// Run after a change of the map, the links or the list of shortcuts: CONTENT_ROOT=<LostCityRS/Content> node scripts/build-shortcut-areas.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { avoided } from "./build-bank-distances.mjs";
import { loadWorld } from "./world-map.mjs";

export const APPROACH = 24; // as far as a bot goes out of its way to the start of a shortcut
export const MIN_SAVING = 8;
const WINDOW = 160, CROSSING = 5, SMALLEST = 100;

// `id`, one end and the other, as in SHORTCUTS_2004
export const ENDS = [
  ["coal_trucks_log", [2598, 3477], [2603, 3477]], ["brimhaven_moss_swing_to", [2709, 3209], [2704, 3209]], ["brimhaven_moss_swing_back", [2705, 3205], [2709, 3205]],
  ["ogre_island_swing", [2511, 3091], [2511, 3096]], ["edgeville_dungeon_monkeybars", [3120, 9964], [3121, 9969]],
  ["karamja_log_balance", [2906, 3049], [2910, 3049]], ["yanille_dungeon_ledge", [2580, 9520], [2580, 9512]]
];

// The ways without any of the shortcuts. `all`: also those that need a key, a quest or a skill.
export function floods(world) {
  const ends = new Set(ENDS.flatMap(([, a, b]) => [a, b]).map(([x, z]) => world.node(x, z, 0)));
  const skip = (a, b) => ends.has(a) && ends.has(b);
  return ([x, z], { all = false, outward = true } = {}) => world.walkTo({ x, z, level: 0 }, { avoid: avoided, skip, outward, opens: () => all });
}

// Rectangles over the tiles of `set`. Nothing else in them can be walked to (`known`: does a tile lie on any way?).
function cover(world, set, known, smallest = 1) {
  const left = new Set(set), out = [], box = [Infinity, -Infinity, Infinity, -Infinity];
  for (const n of set) {
    const { x, z } = world.tile(n);
    box[0] = Math.min(box[0], x), box[1] = Math.max(box[1], x), box[2] = Math.min(box[2], z), box[3] = Math.max(box[3], z);
  }
  const ok = (x, z) => x >= box[0] && x <= box[1] && z >= box[2] && z <= box[3] && (set.has(world.node(x, z, 0)) || !known(world.node(x, z, 0)));
  for (const n of [...set].sort((a, b) => a - b)) {
    if (!left.has(n))
      continue;
    const { x, z } = world.tile(n), r = [x, x, z, z];
    const side = (at, from, to, upright) => { for (let i = from; i <= to; i++) if (!(upright ? ok(at, i) : ok(i, at))) return false; return true; };
    for (let grown = true; grown;) {
      grown = false;
      if (side(r[1] + 1, r[2], r[3], true)) r[1]++, grown = true;
      if (side(r[3] + 1, r[0], r[1], false)) r[3]++, grown = true;
      if (side(r[0] - 1, r[2], r[3], true)) r[0]--, grown = true;
      if (side(r[2] - 1, r[0], r[1], false)) r[2]--, grown = true;
    }
    let tiles = 0;
    for (let i = r[0]; i <= r[1]; i++)
      for (let j = r[2]; j <= r[3]; j++)
        tiles += set.has(world.node(i, j, 0)), left.delete(world.node(i, j, 0));
    if (tiles >= smallest)
      out.push(r);
  }
  return out;
}

export function shortcutAreas(world) {
  const flood = floods(world), out = {};
  for (const [id, a, b] of ENDS) {
    const fromA = flood(a), fromB = flood(b), only = (here, there) => {
      const set = new Set();
      here.forEach((d, n) => { if (d >= 0 && there[n] < 0 && !world.tile(n).level) set.add(n); });
      return set;
    };
    const allA = flood(a, { all: true }), allB = flood(b, { all: true }), known = (n) => n >= 0 && (allA[n] >= 0 || allB[n] >= 0);
    if (allA[world.node(b[0], b[1], 0)] < 0) {
      // No other way: the smaller side is an area of its own, and only who wants in or out of it needs the shortcut
      const [p, q] = [only(fromA, fromB), only(fromB, fromA)];
      out[id] = { area: cover(world, p.size < q.size ? p : q, known) };
      continue;
    }
    // There is another way, if only for some. Where the crossing saves this much from its very start, it saves MIN_SAVING from every tile up to APPROACH before it.
    const leg = (from, to, d, e, allD, allE) => {
      const back = flood(from, { outward: false }), near = new Set(), goals = new Set();
      d.forEach((way, n) => {
        const t = world.tile(n);
        if (t.level || Math.abs(t.x - from[0]) > WINDOW || Math.abs(t.z - from[1]) > WINDOW)
          return;
        if (back[n] >= 0 && back[n] <= APPROACH)
          near.add(n);
        if (e[n] >= 0 && Math.min(way < 0 ? Infinity : way - e[n], allD[n] - allE[n]) - CROSSING >= MIN_SAVING + 2 * APPROACH)
          goals.add(n);
      });
      return { near: cover(world, near, known), goals: cover(world, goals, known, SMALLEST) };
    };
    out[id] = { legs: { [a.join()]: leg(a, b, fromA, fromB, allA, allB), [b.join()]: leg(b, a, fromB, fromA, allB, allA) } };
  }
  return out;
}

export function areasSource(areas) {
  const list = (r) => `[${r.map((v) => `[${v.join(", ")}]`).join(", ")}]`;
  return `// Made by scripts/build-shortcut-areas.mjs from the server's map, do not edit. Rectangles: x from, x to, z from, z to.
// \`area\`: the shortcut is the only way in or out of it. \`legs\`: there is another way; by the tile the crossing starts on, \`near\` and \`goals\`
// are the places between which it saves at least ${MIN_SAVING} tiles.
export var SHORTCUT_AREAS = {
${Object.entries(areas).map(([id, { area, legs }]) => `  ${id}: ${area ? `{ area: ${list(area)} }`
    : `{ legs: {\n${Object.entries(legs).map(([k, l]) => `    "${k}": { near: ${list(l.near)},\n      goals: ${list(l.goals)} }`).join(",\n")}\n  } }`}`).join(",\n")}
};
`;
}

if (process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("/build-shortcut-areas.mjs")) {
  if (!process.env.CONTENT_ROOT)
    throw new Error("Set CONTENT_ROOT to the folder of LostCityRS/Content");
  const areas = shortcutAreas(loadWorld(process.env.CONTENT_ROOT));
  writeFileSync(fileURLToPath(new URL("../src/data/shortcutAreas.js", import.meta.url)), areasSource(areas));
  console.log(Object.entries(areas).map(([id, a]) => `${id}: ${a.area ? a.area.length : Object.values(a.legs).map((l) => `${l.near.length}+${l.goals.length}`).join(", ")}`).join("\n"));
}
