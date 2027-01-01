// Writes src/data/bankDistances.js: how far it is on foot from every 32x32 piece of the map to every bank.
// Run after a change of the map, the links or the list of banks: CONTENT_ROOT=<LostCityRS/Content> node scripts/build-bank-distances.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadWorld } from "./world-map.mjs";

export const PIECE = 32, STEP = 4; // distances are kept in steps of 4 tiles
const NONE = 36 * 36 - 1;

// Tiles of BANKS_2004 and of the client's list. `opens`: the condition a bot that may use this bank has met.
export const BANK_STANDS = [
  ["draynor", 3093, 3243], ["alKharid", 3269, 3167], ["varrockWest", 3185, 3440], ["varrockEast", 3254, 3420], ["edgeville", 3094, 3493],
  ["faladorWest", 2946, 3369], ["faladorEast", 3013, 3355], ["canifis", 3511, 3480], ["zanaris", 3152, 9579], ["seers", 2726, 3492],
  ["catherby", 2809, 3441], ["ardougneNorth", 2616, 3332], ["ardougneSouth", 2655, 3283], ["yanille", 2612, 3093], ["castleWars", 2443, 3083],
  ["gnomeSouth", 2445, 3424, 1], ["grandTree", 2449, 3482, 1], ["fishingGuild", 2586, 3420], ["shiloVillage", 2852, 2954, 0, "shilo"],
  ["legendsGuild", 2732, 3378, 2], ["shantayPass", 3308, 3120]
];

const inside = (x, z, a, b, c, d) => x >= a && x <= b && z >= c && z <= d;
const onMountain = (x, z) => inside(x, z, 2828, 2888, 3448, 3538);
const inWilderness = (x, z) => inside(x, z, 2944, 3391, 3520, 3967);
// A walk goes round both, like those of the script
export const avoided = (x, z, level) => level === 0 && (onMountain(x, z) || inWilderness(x, z));

export function measure(world, { avoid = avoided, all = false } = {}) {
  return BANK_STANDS.map(([, x, z, level = 0, gate]) => world.walkTo({ x, z, level }, { avoid, opens: (g) => all || g === gate }));
}

export function bankTable(world, usual = measure(world)) {
  const sealed = measure(world, { avoid: () => false, all: true }), rows = [];
  for (const [ox, oz] of world.squares)
    for (let px = ox; px < ox + 64; px += PIECE)
      for (let pz = oz; pz < oz + 64; pz += PIECE) {
        // From the ground floor; the upper ones count only where there is none. Where only a quest or the Wilderness leads out, that way.
        const row = (maps) => {
          for (let level = 0; level < 4; level++) {
            const found = maps.map((dist) => {
              const all = [];
              for (let x = px; x < px + PIECE; x++)
                for (let z = pz; z < pz + PIECE; z++) {
                  const d = dist[world.node(x, z, level)];
                  if (d >= 0)
                    all.push(d);
                }
              return all.length ? all.sort((a, b) => a - b)[all.length >> 1] : -1;
            });
            if (found.some((d) => d >= 0))
              return found;
          }
          return null;
        };
        const found = row(usual) ?? row(sealed);
        if (found)
          rows.push([`${px / PIECE}_${pz / PIECE}`, found.map((d) => Math.min(NONE, d < 0 ? NONE : Math.round(d / STEP)).toString(36).padStart(2, "0")).join("")]);
      }
  return rows;
}

export function tableSource(rows) {
  return `// Made by scripts/build-bank-distances.mjs from the server's map, do not edit.
// Per ${PIECE}x${PIECE} piece of the map: the way on foot to each bank in steps of ${STEP} tiles, two base-36 digits each, "zz" where there is none.
export var BANK_DISTANCE_PIECE = ${PIECE};
export var BANK_DISTANCE_STEP = ${STEP};
export var BANK_DISTANCE_STANDS = [
${BANK_STANDS.map(([key, x, z, level = 0]) => `  { key: "${key}", x: ${x}, z: ${z}, level: ${level} }`).join(",\n")}
];
export var BANK_DISTANCES = {
${rows.map(([k, v]) => `  "${k}": "${v}"`).join(",\n")}
};
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fileURLToPath(new URL(`file:///${process.argv[1].replace(/\\/g, "/").replace(/^\//, "")}`))) {
  if (!process.env.CONTENT_ROOT)
    throw new Error("Set CONTENT_ROOT to the folder of LostCityRS/Content");
  const rows = bankTable(loadWorld(process.env.CONTENT_ROOT));
  writeFileSync(fileURLToPath(new URL("../src/data/bankDistances.js", import.meta.url)), tableSource(rows));
  console.log(`${rows.length} pieces, ${BANK_STANDS.length} banks`);
}
