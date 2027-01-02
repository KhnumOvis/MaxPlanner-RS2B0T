// src/data/supplies.js: How to make or hunt quest items that no shop, ground spawn or gathering spot provides.
// Checked against the 289 server scripts. `inputs` are used up per round, `tools` are kept, `makes` is the yield per round;
// `extra` is the number of pack slots a round adds, `food` marks a hunt that needs something to eat along.
import { Tile } from "@rs2b0t/api";
import { FIREMAKING_SPOTS } from "./world.js";

const at = (x, z, level = 0) => new Tile(x, z, level);

const WATER = { locs: ["Fountain", "Sink", "Well"], spots: [at(2949, 3382), at(3085, 3503), at(2700, 3473), at(2616, 3326)] };
const RANGES = { locs: ["Range", "Cooking range"], spots: [at(3271, 3180), at(2817, 3443), at(2716, 3477), at(2567, 3103)] };
const FURNACES = { locs: ["Furnace"], spots: [at(3275, 3185), at(2975, 3368), at(2600, 3310)] };
const AGGIE = { kind: "talk", npc: "Aggie", tile: at(3086, 3258), coins: 5 };

export const COOKED_MEAT_ID = 2142;

export const SUPPLY_RECIPES = {
  // ---- Hunting ----
  288: { kind: "kill", npcs: ["Goblin"], food: true, minCombat: 3, spots: [at(3252, 3240), at(3143, 3260), at(3000, 3206), at(2466, 3183), at(2569, 3410)] }, // Goblin mail
  225: { kind: "kill", npcs: ["Hobgoblin"], food: true, minCombat: 35, spots: [at(2909, 3285), at(2447, 3360)] }, // Limpwurt root
  1239: { kind: "kill", npcs: ["Hobgoblin"], food: true, minCombat: 35, spots: [at(2909, 3285), at(2447, 3360)] }, // Iron spear
  2132: { kind: "kill", npcs: ["Cow"], minCombat: 3, spots: [at(3258, 3270), at(3032, 3305), at(2664, 3348)] }, // Raw beef
  2134: { kind: "kill", npcs: ["Giant rat"], minCombat: 5, spots: [at(3197, 3205), at(3265, 3382), at(3206, 3178), at(2518, 3185)] }, // Raw rat meat
  2136: { kind: "kill", npcs: ["Bear"], food: true, minCombat: 25, spots: [at(2964, 3480), at(2698, 3331), at(2484, 3155)] }, // Raw bear meat
  2138: { kind: "kill", npcs: ["Chicken"], minCombat: 3, spots: [at(3231, 3298), at(3024, 3288), at(2688, 3276)] }, // Raw chicken
  526: { kind: "kill", npcs: ["Chicken", "Goblin"], minCombat: 3, spots: [at(3231, 3298), at(3024, 3288), at(2688, 3276)] }, // Bones
  530: { kind: "kill", npcs: ["Giant bat", "Bat"], food: true, minCombat: 30, spots: [at(3384, 3480), at(2588, 3477), at(2755, 3403)] }, // Bat bones

  // ---- Water, milk and wool ----
  1929: { kind: "loc", use: 1925, inputs: [[1925, 1]], ...WATER }, // Bucket of water
  1927: { kind: "npc", use: 1925, inputs: [[1925, 1]], npcs: ["Cow"], spots: [at(3258, 3270), at(3032, 3305), at(2664, 3348)] }, // Bucket of milk
  1737: { kind: "npc", use: 1735, inputs: [], tools: [1735], npcs: ["Sheep"], npcIds: [43], spots: [at(3202, 3266), at(2652, 3366)] }, // Wool
  1759: { kind: "loc", use: 1737, inputs: [[1737, 1]], locs: ["Spinning wheel"], spots: [at(3209, 3213, 1), at(2711, 3471, 1)] }, // Ball of wool

  // ---- Dyes ----
  1957: { kind: "pick", locs: ["Onion"], op: "Pick", spots: [at(2951, 3251)] }, // Onion
  1793: { kind: "talk", npc: "Wyson the gardener", tile: at(3027, 3379), radius: 14, coins: 20, inputs: [], makes: 2, options: [/looking for woad/i, /20 coins/i] },
  1763: { ...AGGIE, inputs: [[1951, 3]], options: [/make dyes for me/i, /to make red dye/i, /make me some red dye/i] },
  1765: { ...AGGIE, inputs: [[1957, 2]], options: [/make dyes for me/i, /to make yellow dye/i, /make me some yellow dye/i] },
  1767: { ...AGGIE, inputs: [[1793, 2]], options: [/make dyes for me/i, /to make blue dye/i, /make me some blue dye/i] },
  1769: { kind: "mix", use: 1763, on: 1765, inputs: [[1763, 1], [1765, 1]] }, // Orange dye

  // ---- Clay ----
  1761: { kind: "mix", use: 1929, on: 434, inputs: [[434, 1], [1929, 1]] }, // Soft clay
  1791: { kind: "loc", use: 1761, inputs: [[1761, 1]], skill: ["crafting", 8], locs: ["Potter's Wheel"], panel: "Bowl", spots: [at(3086, 3410), at(2587, 3326)] }, // Unfired bowl

  // ---- Glass ----
  1781: { kind: "loc", use: 401, inputs: [[401, 1]], ...RANGES }, // Soda ash
  1783: { kind: "loc", use: 1925, inputs: [[1925, 1]], locs: ["Sand pit"], spots: [at(2543, 3105)] }, // Bucket of sand
  1775: { kind: "loc", use: 1783, inputs: [[1783, 1], [1781, 1]], ...FURNACES }, // Molten glass

  567: { kind: "mix", use: 1785, on: 1775, inputs: [[1775, 1]], tools: [1785], skill: ["crafting", 46], choose: /orb/i }, // Unpowered orb

  // ---- Metal ----
  2349: { kind: "loc", use: 436, inputs: [[436, 1], [438, 1]], ...FURNACES }, // Bronze bar
  2351: { kind: "loc", use: 440, inputs: [[440, 1]], waste: 2.5, skill: ["smithing", 15], ...FURNACES }, // Iron bar
  1635: { kind: "loc", use: 2357, inputs: [[2357, 1]], tools: [1592], skill: ["crafting", 5], panel: "gold ring", ...FURNACES }, // Gold ring
  1794: { kind: "loc", use: 2349, inputs: [[2349, 1]], tools: [2347], skill: ["smithing", 4], locs: ["Anvil"], panel: "wire", spots: [at(3188, 3425), at(2709, 3491)] }, // Bronze wire
  2355: { kind: "loc", use: 442, inputs: [[442, 1]], skill: ["smithing", 20], ...FURNACES }, // Silver bar
  2357: { kind: "loc", use: 444, inputs: [[444, 1]], skill: ["smithing", 40], ...FURNACES }, // Gold bar
  2961: { kind: "loc", use: 2355, inputs: [[2355, 1]], tools: [2976], skill: ["crafting", 18], ...FURNACES }, // Silver sickle
  2353: { kind: "loc", use: 440, inputs: [[440, 1], [453, 2]], skill: ["smithing", 30], ...FURNACES }, // Steel bar
  2: { kind: "loc", use: 2353, inputs: [[2353, 1]], tools: [4], makes: 4, skill: ["smithing", 35], reqQuest: "dwarf cannon", ...FURNACES }, // Cannonball
  1539: { kind: "loc", use: 2353, inputs: [[2353, 1]], tools: [2347], makes: 2, skill: ["smithing", 34], locs: ["Anvil"], panel: "nails", spots: [at(3188, 3425), at(2709, 3491)] }, // Nails

  // ---- Arrows (fletching, stackable) ----
  52: { kind: "mix", use: 946, on: 1511, inputs: [[1511, 1]], tools: [946], makes: 15, choose: /arrow shaft/i }, // Arrow shaft
  53: { kind: "mix", use: 314, on: 52, inputs: [[52, 1], [314, 1]], makes: 1 }, // Headless arrow
  882: { kind: "mix", use: 39, on: 53, inputs: [[53, 1], [39, 1]], skill: ["fletching", 1], makes: 1 }, // Bronze arrow
  884: { kind: "mix", use: 40, on: 53, inputs: [[53, 1], [40, 1]], skill: ["fletching", 15], makes: 1 }, // Iron arrow
  886: { kind: "mix", use: 41, on: 53, inputs: [[53, 1], [41, 1]], skill: ["fletching", 30], makes: 1 }, // Steel arrow
  888: { kind: "mix", use: 42, on: 53, inputs: [[53, 1], [42, 1]], skill: ["fletching", 45], makes: 1 }, // Mithril arrow
  890: { kind: "mix", use: 43, on: 53, inputs: [[53, 1], [43, 1]], skill: ["fletching", 60], makes: 1 }, // Adamant arrow
  892: { kind: "mix", use: 44, on: 53, inputs: [[53, 1], [44, 1]], skill: ["fletching", 75], makes: 1 }, // Rune arrow

  // ---- Food ----
  1947: { kind: "pick", locs: ["Wheat"], op: "Pick", spots: [at(3161, 3295), at(2647, 3348)] }, // Grain
  2116: { kind: "mix", use: 946, on: 2114, inputs: [[2114, 1]], tools: [946], choose: /dice|chunk/i }, // Pineapple chunks
  2142: { kind: "loc", use: 2132, inputs: [[2132, 1]], waste: 2, ...RANGES }, // Cooked meat
  2146: { kind: "loc", use: 2142, inputs: [[2142, 1]], ...RANGES }, // Burnt meat: cook it twice
  2307: { kind: "mix", use: 1929, on: 1933, inputs: [[1933, 1], [1929, 1]], extra: 1, choose: /bread dough/i }, // Bread dough
  2309: { kind: "loc", use: 2307, inputs: [[2307, 1]], waste: 1.5, ...RANGES }, // Bread
  1953: { kind: "mix", use: 1929, on: 1933, inputs: [[1933, 1], [1929, 1]], extra: 1, choose: /pastry dough/i }, // Pastry dough
  2315: { kind: "mix", use: 1953, on: 2313, inputs: [[1953, 1], [2313, 1]] }, // Pie shell
  2321: { kind: "mix", use: 1951, on: 2315, inputs: [[1951, 1], [2315, 1]], skill: ["cooking", 10] }, // Uncooked berry pie
  2325: { kind: "loc", use: 2321, inputs: [[2321, 1]], waste: 2, skill: ["cooking", 10], ...RANGES }, // Redberry pie
  1550: { kind: "pick", locs: ["Cupboard"], op: ["Open", "Search"], spots: [at(3097, 3268, 1)] }, // Garlic, from Morgan's cupboard
  1975: { kind: "mix", use: 233, on: 1973, inputs: [[1973, 1]], tools: [233] }, // Chocolate dust
  592: { kind: "burn", spots: FIREMAKING_SPOTS.map((s) => at(s.lanes[0].startX - 3, s.lanes[0].z)), inputs: [[1511, 1]], tools: [590] }, // Ashes

  1436: { kind: "essence" } // Rune essence
};
