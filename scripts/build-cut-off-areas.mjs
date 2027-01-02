// Writes src/data/cutOffAreas.js: the places behind stairs, ladders and doors that the client's own walker does not know.
// Run after a change of the map or the links: CONTENT_ROOT=<LostCityRS/Content> node scripts/build-cut-off-areas.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadWorld } from "./world-map.mjs";

// The way in and the way out: the object's id, option and tile, where the bot stands for it and where the server's script puts it.
// Left out: what needs a quest, a key or a skill (that is up to the code of the quest), and places with no way back.
const gnome = (up, upStand, upTo, down, downStand, downTo) =>
  [[1742, "Climb-up", ...up, 0, upStand, [...upTo, 1]], [1744, "Climb-down", ...down, 1, downStand, [...downTo, 0]]];
const ladder = (x, z, low, stand, [up, down], [upOp, downOp] = ["Climb-up", "Climb-down"]) =>
  [[up, upOp, x, z, low, stand, [...stand, low + 1]], [down, downOp, x, z, low + 1, stand, [...stand, low]]];
const reverse = ([a, b]) => [b, a];
export const WAYS = [
  // Gnome Stronghold, upstairs
  gnome([2401, 3449], [2401, 3448], [2400, 3450], [2401, 3450], [2400, 3450], [2401, 3451]),
  gnome([2416, 3445], [2416, 3444], [2415, 3446], [2416, 3446], [2415, 3446], [2416, 3447]),
  gnome([2418, 3417], [2418, 3416], [2418, 3416], [2418, 3417], [2418, 3416], [2417, 3417]),
  gnome([2376, 3489], [2376, 3491], [2378, 3489], [2377, 3489], [2378, 3489], [2377, 3488]),
  gnome([2384, 3506], [2384, 3505], [2384, 3505], [2384, 3506], [2384, 3505], [2383, 3506]),
  gnome([2389, 3512], [2389, 3511], [2388, 3513], [2389, 3513], [2389, 3514], [2389, 3514]),
  gnome([2395, 3474], [2395, 3473], [2396, 3476], [2396, 3475], [2396, 3476], [2397, 3475]),
  gnome([2396, 3501], [2396, 3503], [2396, 3500], [2396, 3501], [2396, 3500], [2395, 3501]),
  gnome([2398, 3512], [2398, 3511], [2397, 3513], [2398, 3513], [2398, 3514], [2398, 3514]),
  gnome([2413, 3488], [2413, 3487], [2412, 3489], [2413, 3489], [2412, 3489], [2413, 3490]),
  gnome([2417, 3490], [2417, 3489], [2418, 3492], [2418, 3491], [2418, 3492], [2419, 3491]),
  gnome([2420, 3471], [2420, 3470], [2421, 3473], [2421, 3472], [2421, 3473], [2422, 3472]),
  gnome([2440, 3404], [2440, 3403], [2440, 3403], [2440, 3404], [2440, 3403], [2439, 3404]),
  gnome([2455, 3417], [2455, 3416], [2457, 3417], [2456, 3417], [2457, 3417], [2456, 3416]),
  gnome([2475, 3400], [2475, 3399], [2475, 3399], [2475, 3400], [2475, 3399], [2474, 3400]),
  gnome([2479, 3408], [2479, 3407], [2479, 3407], [2479, 3408], [2479, 3407], [2478, 3408]),
  gnome([2485, 3402], [2485, 3401], [2485, 3401], [2485, 3402], [2485, 3401], [2484, 3402]),
  ladder(2408, 3435, 0, [2408, 3434], [1747, 1746]),
  ladder(2408, 3435, 0, [2407, 3435], [1747, 1746]),
  ladder(2423, 3422, 1, [2422, 3422], [1747, 1746]),
  // Elsewhere
  [[2187, "Climb-down", 2444, 3191, 0, [2444, 3190], [2420, 9459, 0]], [2188, "Climb-up", 2420, 9460, 0, [2420, 9459], [2444, 3192, 0]]], // below the Observatory
  ladder(2527, 3332, 0, [2527, 3331], [2539, 2540], ["Walk-up", "Walk-down"]), // the Rehnisons in West Ardougne
  ladder(2532, 3545, 0, [2532, 3546], [1747, 3205]), // Barbarian Outpost
  [[4568, "Climb-up", 2506, 3640, 0, [2506, 3639], [2505, 3641, 1]], [4569, "Climb-down", 2506, 3640, 1, [2506, 3639], [2506, 3642, 0]]], // lighthouse
  [[1754, "Climb-down", 2566, 3227, 0, [2566, 3226], [2566, 9626, 0]], [1755, "Climb-up", 2566, 9627, 0, [2566, 9626], [2566, 3226, 0]]], // cellar west of the Clock Tower
  [[5097, "Walk-up", 2635, 9514, 0, [2636, 9517], [2636, 9510, 2]], [5098, "Walk-down", 2635, 9511, 2, [2635, 9510], [2636, 9517, 0]]], // Brimhaven Dungeon
  [null, [4189, "Climb-down", 2667, 3694, 1, [2667, 3693], [2667, 3693, 0]]], // Rellekka
  reverse(ladder(2796, 3076, 0, [2796, 3075], [1747, 1746])),
  reverse(ladder(2796, 3076, 0, [2796, 3077], [1747, 1746])),
  reverse(ladder(2848, 3235, 0, [2847, 3235], [1747, 2591])), // the ship at Crandor
  ladder(3013, 3244, 0, [3013, 3245], [60, 1746]), // Port Sarim
  ladder(3059, 3354, 0, [3059, 3353], [1750, 1749]), // Falador
  ladder(3097, 3433, 1, [3098, 3433], [1750, 1749]), // Barbarian Village
  reverse(ladder(3225, 3472, 1, [3225, 3471], [1750, 1749])), // Varrock Palace
  [[4919, "Walk-down", 3452, 3243, 0, [3453, 3247], [2792, 4592, 0]], [4923, "Walk-up", 2790, 4589, 0, [2791, 4592], [3454, 3242, 0]]] // Haunted Mine
];
// Ordinary doors: the tile outside and the one inside, both clear of the open door. All six stand across the corner of a house.
export const DOORS = [
  [[2640, 3415], [2638, 3415]], [[3045, 3348], [3047, 3348]], [[3093, 3274], [3091, 3274]], [[3077, 3416], [3077, 3414]],
  [[3278, 3939], [3280, 3939]], [[3484, 3291], [3484, 3289]]
];

// Rectangles over `set`, tile numbers of `world`. No other free tile lies in them.
function cover(world, set) {
  const left = new Set(set), out = [];
  for (const n of [...set].sort((a, b) => a - b)) {
    if (!left.has(n))
      continue;
    const { x, z, level } = world.tile(n), r = [x, x, z, z];
    const ok = (i, j) => { const m = world.node(i, j, level); return m >= 0 && (set.has(m) || !world.free(m)); };
    const gains = (x0, x1, z0, z1) => {
      let some = false;
      for (let i = x0; i <= x1; i++)
        for (let j = z0; j <= z1; j++) {
          if (!ok(i, j))
            return false;
          some ||= set.has(world.node(i, j, level));
        }
      return some;
    };
    for (let grown = true; grown;) {
      grown = false;
      if (gains(r[1] + 1, r[1] + 1, r[2], r[3])) r[1]++, grown = true;
      if (gains(r[0], r[1], r[3] + 1, r[3] + 1)) r[3]++, grown = true;
      if (gains(r[0] - 1, r[0] - 1, r[2], r[3])) r[0]--, grown = true;
      if (gains(r[0], r[1], r[2] - 1, r[2] - 1)) r[2]--, grown = true;
    }
    for (let i = r[0]; i <= r[1]; i++)
      for (let j = r[2]; j <= r[3]; j++)
        left.delete(world.node(i, j, level));
    out.push([...r, level]);
  }
  return out;
}

export function cutOffAreas(world) {
  const main = world.walkTo({ x: 3222, z: 3218 }, { outward: true, opens: () => true });
  const area = (x, z, level) => {
    const set = new Set();
    world.walkTo({ x, z, level }, { outward: true, opens: () => true }).forEach((d, n) => { if (d >= 0 && main[n] < 0) set.add(n); });
    if (!set.has(world.node(x, z, level)))
      throw new Error(`${x},${z},${level} can be walked to after all`);
    return cover(world, set);
  };
  return [
    ...WAYS.map(([into, out]) => ({ area: area(out[5][0], out[5][1], out[4]), into, out })),
    ...DOORS.map(([outside, inside]) => ({ area: area(...inside, 0), door: [outside, inside] }))
  ];
}

export function areasSource(areas) {
  const way = (w) => w ? `{ id: ${w[0]}, op: "${w[1]}", at: [${w.slice(2, 5).join(", ")}], stand: [${w[5].join(", ")}, ${w[4]}] }` : "null";
  return `// Made by scripts/build-cut-off-areas.mjs from the server's map, do not edit. Places the client cannot plan a walk to or from.
// \`area\`: rectangles, x from, x to, z from, z to, floor. \`into\` and \`out\`: what to climb, with which option, and where to stand for it.
// \`door\`: an ordinary door instead, with the tile outside and the one inside.
export var CUT_OFF_AREAS = [
${areas.map(({ area, into, out, door }) => `  { area: [${area.map((r) => `[${r.join(", ")}]`).join(", ")}],\n    ${door
    ? `door: [${door.map((t) => `[${t.join(", ")}, 0]`).join(", ")}]` : `into: ${way(into)},\n    out: ${way(out)}`} }`).join(",\n")}
];
`;
}

if (process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("/build-cut-off-areas.mjs")) {
  if (!process.env.CONTENT_ROOT)
    throw new Error("Set CONTENT_ROOT to the folder of LostCityRS/Content");
  const areas = cutOffAreas(loadWorld(process.env.CONTENT_ROOT));
  writeFileSync(fileURLToPath(new URL("../src/data/cutOffAreas.js", import.meta.url)), areasSource(areas));
  console.log(areas.map(({ area, out, door }) => `${(out?.slice(2, 5) ?? door[0]).join()}: ${area.length}`).join("  "));
}
