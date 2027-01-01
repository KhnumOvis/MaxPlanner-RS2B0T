// src/quests/legendsCommon.js: Legends Quest — ids, places, the journal and the small actions every part of it uses.
// Facts from the 289 server scripts (quest_legends: quest_legends, radimus_erkle, radimus_notes, gujuo, ungadulu,
// nezikchened, echned_zekin, viyeldi, legends_boulder, jungle_tree, jungle_forester, bullroarer, legends_journal, the three
// guardians; skill_smithing, skill_magic charge_orb, skill_herblore brew_potion, quest_junglepotion) and the maps 42_52,
// 43_45, 44_45, 45_45, 44_46, 43_145, 37_73 (loc and npc ids, tiles). The sealed pockets of the caves are the client's own
// flood of the collision map (AIOQuester legends), checked against every stand tile used here. Not yet run on a server.
import { ChatDialog, Equipment, Execution, Game, GroundItems, Inventory, Locs, Npcs, Prayer, Skills, Tile, Reachability, Traversal, events } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isWithinTile, localTile, walkNear } from "../core/abiHelpers.js";
import { FOOD_SET, lcName } from "../data/items.js";
import { PROTECT_MELEE, findQuestItem, findQuestLoc, questFightAndLoot, questNoteFailure, questProtect } from "./helpers.js";

export const LEG_NAME = "Legends Quest"; // the quest tab's spelling
export const legTile = (x, z, level = 0) => new Tile(x, z, level);

// ---- Stages: %legendsquest (quest_legends.constant; 4 "swung the bullroarer" is never set by any script) ----
export const LEG_S = {
  STARTED: 1, MAPPED: 2, ROARER: 3, RESCUE: 5, ENTRANCE: 6, SPOKE: 7, ASKED_WATER: 8, FILLED: 10, SUMMONED_FIRE: 11,
  FIRE_DEAD: 12, GERMINATED: 13, POOL_DRY: 14, TALKED_POOL: 15, LOWER: 16, SMELTED: 17, RECESS: 18, BOULDER: 19, DAGGER: 20,
  WATER_DEAD: 22, SACRED: 25, TOTEM: 30, SPAWNED_FINAL: 32, FINAL_DEAD: 35, REPLACED: 40, GIFT: 45, RETURNED: 50,
  TRAIN_4: 70, COMPLETE: 75
};

// ---- Items (289 obj pack) ----
export const LEG_ID = {
  MAP: 714, MAP_DONE: 715, ROARER: 716, SKETCH: 720,
  BOWL: 721, BOWL_BLESSED: 722, BOWL_WATER: 723, BOWL_PURE: 724, BOWL_BLESSED_WATER: 725, BOWL_HOLY: 726, // 726: blessed, sacred water
  REED: 727, BOOK: 730, SEEDS: 735, SEEDS_GERM: 736, SNAKE_MIX: 737, ARDRIGAL_MIX: 738, BRAVERY: 739,
  CHUNK: 741, HUNK: 742, LUMP: 743, HEART: 744, HEART_GLOW: 745, DAGGER: 746, DAGGER_DONE: 747, HOLY_FORCE: 748,
  TOTEM: 749, GIFT: 750, SCRAWLED: [717, 718, 719], TOME: 729, SWAMP_ROCK: 1480,
  MACHETE: 975, PAPYRUS: 970, CHARCOAL: 973, ROPE: 954, LOCKPICK: 1523, ORB: 567, RUNE_AXE: 1359, HAMMER: 2347,
  GOLD_BAR: 2357, CHISEL: 1755, VIAL_WATER: 227, VIAL: 229, SNAKE_WEED: 1526, SNAKE_WEED_UNID: 1525, ARDRIGAL: 1528,
  ARDRIGAL_UNID: 1527, SOUL: 566, MIND: 558, EARTH: 557, LAW: 563, WATER_RUNE: 555, COSMIC: 564, COINS: 995
};
export const LEG_BOWLS = [LEG_ID.BOWL, LEG_ID.BOWL_BLESSED, LEG_ID.BOWL_WATER, LEG_ID.BOWL_PURE, LEG_ID.BOWL_BLESSED_WATER, LEG_ID.BOWL_HOLY];
export const LEG_BLESSED_BOWLS = [LEG_ID.BOWL_BLESSED, LEG_ID.BOWL_BLESSED_WATER, LEG_ID.BOWL_HOLY];
export const LEG_AXES = [1359, 1357, 1355, 1361, 1353, 1349, 1351]; // best first; any one the Woodcutting level wields cuts the band
export const LEG_AXE_LEVEL = { 1359: 41, 1357: 31, 1355: 21, 1361: 11, 1353: 6, 1349: 1, 1351: 1 };
export const LEG_PICKAXES = [1275, 1271, 1273, 1269, 1267, 1265];
export const LEG_PRAYER_POTS = [143, 141, 139, 2434]; // fewest doses first, so the part-drunk ones go first
export const LEG_SECTIONS = [LEG_ID.CHUNK, LEG_ID.HUNK, LEG_ID.LUMP];
// The seven carved rocks of the gem room (legends_gem_data): cut gem, uncut gem, rock tile, crafting level to cut.
export const LEG_GEMS = [
  { cut: 1609, uncut: 1625, rock: legTile(2764, 9309), lvl: 1, name: "opal" },
  { cut: 1611, uncut: 1627, rock: legTile(2771, 9303), lvl: 13, name: "jade" },
  { cut: 1613, uncut: 1629, rock: legTile(2772, 9295), lvl: 16, name: "red topaz" },
  { cut: 1607, uncut: 1623, rock: legTile(2781, 9291), lvl: 20, name: "sapphire" },
  { cut: 1601, uncut: 1617, rock: legTile(2774, 9287), lvl: 43, name: "diamond" },
  { cut: 1603, uncut: 1619, rock: legTile(2767, 9289), lvl: 34, name: "ruby" },
  { cut: 1605, uncut: 1621, rock: legTile(2757, 9297), lvl: 27, name: "emerald" }
];
// The marked wall takes these five in this order only; a rune out of turn burns, does 5 damage and drops to the floor.
export const LEG_WALL_RUNES = [LEG_ID.SOUL, LEG_ID.MIND, LEG_ID.EARTH, LEG_ID.LAW, LEG_ID.LAW];
export const LEG_ORB_CAST = { orb: 1, water: 30, cosmic: 3 }; // Charge Water Orb (Magic 56) on the gate; the gate eats the orb

// Everything this quest carries; a bank trip never deposits it.
export const LEG_KEEP = [
  ...Object.values(LEG_ID).flat(), ...LEG_AXES, ...LEG_PICKAXES, ...LEG_PRAYER_POTS,
  ...LEG_GEMS.map((g) => g.cut), ...LEG_GEMS.map((g) => g.uncut)
];

// ---- Npcs (289 npc pack) ----
export const LEG_NPC = {
  GUARD: [398, 399], RADIMUS: 400, FORESTER: [401, 402], GUJUO: 928, UNGADULU: [929, 930], SAVAGE: 931, NEZIKCHENED: 934,
  VIYELDI: 935, SAN: 936, IRVIG: 937, RANALPH: 938, BOULDER: 939, ECHNED: 940
};
export const LEG_GUARDIANS = [
  { npc: LEG_NPC.SAN, name: "San Tojalon", section: LEG_ID.CHUNK },
  { npc: LEG_NPC.IRVIG, name: "Irvig Senay", section: LEG_ID.HUNK },
  { npc: LEG_NPC.RANALPH, name: "Ranalph Devere", section: LEG_ID.LUMP }
];

// ---- Locs (289 loc pack) ----
export const LEG_LOC = {
  GUILD_GATE: [2391, 2392], CUPBOARD: 2885, CUPBOARD_OPEN: 2886, GUILD_DOOR: [2896, 2897],
  JUNGLE_PLANTS: [2887, 2889, 2890, 2892, 2893], MOSSY: [2900, 2901, 2902], CAVE_EXIT: [2903, 2904],
  FIRE_WALL: [2908, 2909], BOOKCASE: 2911, OUTER_GATE: [2912, 2913], CREVICE_BACK: 2918, BOULDERS: [2919, 2920, 2921],
  INNER_GATE: [2922, 2923], JAGGED_WALL: 2926, MARKED_WALL: 2927, GEM_ROCK: 2928, MAGIC_GATE: 2930,
  WINCH: 2934, WINCH_ROPE: 2935, EVIL_TOTEM: [2936, 2938], SOURCE_POOL: 2941, POOL: 2942, POOL_DRY: 2943, REEDS: 2944,
  YOMMI_SAPLING: 2946, YOMMI_ADULT: 2948, YOMMI_FELLED: 2950, YOMMI_TRIMMED: 2952, YOMMI_TOTEM: 2954, SOIL: 2956,
  CLIMB_ROPE: 2958, DRAGONS_EYE: 2965, FURNACE: 2966, RECESS: 2969, BARRIER: 2971,
  YOMMI_ROTTEN: [2947, 2949, 2951, 2953, 2955], ANVIL: 2783, SNAKE_VINE: 2575, ARDRIGAL_PALM: 2577, GEM_ROCKS_SHILO: 2111
};

// ---- Places ----
export const LEG_AT = {
  guildGate: legTile(2728, 3348), study: legTile(2725, 3368), cupboard: legTile(2724, 3369), hallDoor: legTile(2729, 3372),
  hall: legTile(2726, 3378), altar: legTile(2617, 3309), // East Ardougne church, for the prayer Gujuo's trance spends
  shiloBank: legTile(2852, 2954), obli: legTile(2824, 2959), gemRocks: legTile(2822, 3000), anvil: legTile(2790, 3102),
  snakeVine: legTile(2761, 3015), ardrigalPalm: legTile(2869, 3115),
  villageOut: legTile(2880, 2952), mouth: legTile(2816, 2940), inside: legTile(2816, 2936), forester: legTile(2820, 2941),
  mapWest: legTile(2790, 2910), mapMiddle: legTile(2840, 2910), mapEast: legTile(2900, 2910), roarer: legTile(2820, 2920),
  mossy: legTile(2783, 2936), pool: legTile(2836, 2915), reeds: legTile(2836, 2916),
  caveMouth: legTile(2773, 9341), fireOut: legTile(2786, 9328), fireIn: legTile(2788, 9329), ungadulu: legTile(2792, 9327)
};
export const LEG_SOILS = [legTile(2778, 2916), legTile(2808, 2904), legTile(2831, 2921), legTile(2867, 2923), legTile(2894, 2921), legTile(2911, 2905)];
export const LEG_TOTEMS = [legTile(2793, 2908), legTile(2852, 2917), legTile(2875, 2913), legTile(2918, 2922), legTile(2950, 2901)];

// ---- Where we are. The jungle: x 2757-3006 south of the dense band; the band rows themselves count as jungle, but for a few tiles
// of open ground north of it. In the east the jungle goes on behind the band. tests/r59-legends-paths.mjs checks it on the map ----
const LEG_OPEN_GROUND = [[2825, 2826], [2845, 2846], [2855, 2858]]; // on z 2939
export const legInJungle = (t) => !!t && (t.level ?? 0) === 0 && (t.x >= 2757 && t.x <= 3006 && t.z >= 2881 && t.z <= 2939
  ? t.z < 2939 || !LEG_OPEN_GROUND.some(([from, to]) => t.x >= from && t.x <= to)
  : t.x >= 2941 && t.x <= 2960 && t.z >= 2940 && t.z <= 2946);
export const legInBand = (t) => legInJungle(t) && t.z >= 2937;
export const legInCaves = (t) => !!t && (t.level ?? 0) === 0 && t.x >= 2752 && t.x <= 2815 && t.z >= 9280 && t.z <= 9343;
export const legInViyeldi = (t) => !!t && (t.level ?? 0) === 0 && t.x >= 2368 && t.x <= 2431 && t.z >= 4672 && t.z <= 4735;

// Behind the fence of the Legends' Guild: the path up from the gate, and the house
export const legInGuild = (t) => !!t && (t.level ?? 0) === 0 && (t.z >= 3364 ? t.x >= 2720 && t.x <= 2737 && t.z <= 3384 : t.z >= 3350 && t.x >= 2726 && t.x <= 2731);
// Shilo Village with its bank and Obli's store. On foot its only way out is the gate in the east
export const legInVillage = (t) => !!t && (t.level ?? 0) === 0 && t.x >= 2820 && t.x <= 2867 && t.z >= 2948 && t.z <= 3006;

// Tiles of each sealed pocket as "z,xFrom,xTo" runs; only scripted crossings join them.
const LEG_POCKET_RUNS = {
  shamanCave: "9317,2787,2794 9318,2786,2795 9319,2786,2796 9320,2785,2797 9321,2785,2796 9321,2798,2798 9322,2784,2799 9323,2783,2791 9323,2794,2799 9324,2782,2790 9324,2795,2800 9325,2782,2788 9325,2797,2801 9326,2781,2788 9326,2797,2802 9327,2781,2787 9327,2798,2803 9328,2780,2786 9328,2799,2803 9329,2780,2786 9329,2799,2803 9330,2779,2781 9330,2784,2787 9330,2798,2803 9331,2779,2781 9331,2784,2788 9331,2797,2803 9332,2777,2777 9332,2780,2781 9332,2785,2788 9332,2797,2802 9333,2776,2777 9333,2780,2783 9333,2785,2790 9333,2795,2801 9334,2776,2791 9334,2794,2800 9335,2774,2780 9335,2782,2799 9336,2773,2781 9336,2784,2797 9337,2773,2781 9337,2784,2796 9338,2772,2782 9338,2784,2796 9339,2771,2776 9339,2779,2794 9340,2770,2776 9340,2779,2792 9341,2771,2773 9341,2784,2789",
  octagram: "9324,2792,2793 9325,2789,2796 9326,2789,2796 9327,2789,2793 9327,2795,2796 9328,2788,2797 9329,2788,2797 9330,2789,2796 9331,2789,2796 9332,2789,2796 9333,2792,2793",
  crevice: "9332,2809,2810 9333,2809,2810 9334,2809,2810 9335,2805,2805 9335,2808,2810 9336,2803,2803 9336,2805,2810 9337,2802,2811 9338,2801,2810 9339,2800,2808 9339,2810,2810 9340,2799,2802 9340,2805,2809 9341,2800,2800 9341,2808,2808",
  outerGate: "9329,2809,2811 9330,2808,2810 9331,2809,2810",
  boulderOne: "9325,2808,2811 9326,2809,2810",
  boulderTwo: "9321,2808,2810 9322,2809,2810",
  innerGate: "9314,2809,2810 9315,2807,2811 9316,2808,2811 9317,2808,2810 9318,2809,2810",
  trials: "9281,2801,2802 9282,2795,2795 9282,2799,2804 9283,2793,2805 9284,2792,2805 9285,2792,2799 9285,2803,2807 9286,2791,2797 9286,2805,2806 9287,2792,2795 9287,2805,2806 9288,2792,2795 9288,2805,2806 9289,2792,2794 9289,2805,2806 9290,2791,2794 9290,2803,2810 9291,2791,2793 9291,2803,2811 9292,2790,2793 9292,2803,2811 9293,2790,2792 9293,2803,2812 9294,2789,2792 9294,2802,2812 9295,2790,2791 9295,2802,2813 9296,2801,2813 9297,2801,2813 9298,2800,2804 9298,2808,2814 9299,2799,2803 9299,2810,2813 9300,2799,2803 9300,2810,2813 9301,2797,2805 9301,2811,2813 9302,2795,2805 9302,2811,2813 9303,2794,2801 9303,2805,2807 9303,2812,2814 9304,2795,2801 9304,2805,2808 9304,2812,2813 9305,2795,2801 9305,2806,2808 9305,2812,2813 9306,2796,2802 9306,2807,2813 9307,2796,2802 9307,2808,2813 9308,2797,2804 9308,2808,2813 9309,2798,2814 9310,2800,2813 9311,2803,2813 9312,2806,2812 9313,2809,2810",
  wallRoom: "9296,2788,2789 9297,2787,2789 9298,2786,2789 9299,2786,2789 9300,2784,2789 9301,2783,2783 9301,2785,2785 9301,2787,2790 9302,2783,2790 9303,2782,2790 9304,2782,2784 9304,2786,2789 9305,2780,2789 9306,2779,2789 9307,2779,2789 9308,2778,2780 9308,2782,2783 9308,2785,2789 9309,2777,2789 9310,2776,2779 9310,2781,2790 9311,2775,2789 9312,2774,2787 9313,2777,2779",
  gemRoom: "9282,2778,2778 9283,2764,2765 9283,2767,2769 9283,2776,2780 9284,2763,2769 9284,2777,2778 9284,2780,2782 9285,2764,2769 9285,2777,2777 9285,2779,2779 9285,2781,2784 9286,2762,2769 9286,2777,2785 9287,2762,2770 9287,2776,2779 9287,2783,2784 9288,2760,2760 9288,2762,2778 9288,2784,2784 9289,2759,2763 9289,2769,2778 9289,2784,2784 9290,2759,2763 9290,2769,2770 9290,2772,2773 9290,2775,2778 9290,2784,2785 9291,2757,2757 9291,2759,2763 9291,2769,2779 9291,2783,2784 9292,2756,2763 9292,2769,2782 9293,2756,2763 9293,2769,2772 9293,2776,2782 9294,2755,2765 9294,2769,2771 9294,2778,2781 9295,2755,2757 9295,2761,2771 9295,2778,2781 9296,2754,2756 9296,2762,2771 9296,2778,2780 9297,2755,2756 9297,2762,2768 9297,2770,2772 9297,2778,2780 9298,2756,2756 9298,2762,2773 9298,2777,2779 9299,2755,2756 9299,2762,2779 9300,2754,2757 9300,2762,2767 9300,2770,2778 9301,2755,2757 9301,2762,2766 9301,2771,2778 9302,2756,2766 9302,2772,2777 9303,2755,2760 9303,2762,2766 9303,2772,2775 9304,2754,2766 9304,2772,2775 9305,2755,2767 9305,2772,2774 9306,2755,2758 9306,2765,2772 9307,2756,2758 9307,2765,2772 9308,2754,2758 9308,2765,2769 9308,2771,2771 9309,2755,2759 9309,2765,2769 9310,2755,2755 9310,2757,2760 9310,2765,2769 9311,2758,2768 9312,2759,2760 9312,2762,2766",
  winchRoom: "9316,2755,2755 9317,2754,2756 9317,2773,2773 9318,2755,2757 9318,2771,2775 9319,2755,2765 9319,2769,2777 9320,2756,2759 9320,2761,2770 9320,2772,2778 9321,2756,2778 9322,2756,2766 9322,2769,2771 9322,2773,2775 9322,2777,2779 9323,2755,2757 9323,2759,2767 9323,2769,2778 9324,2755,2762 9324,2764,2778 9325,2754,2755 9325,2757,2777 9326,2755,2765 9326,2767,2775 9327,2755,2761 9327,2763,2775 9328,2756,2774 9329,2756,2758 9329,2764,2767 9329,2769,2774 9330,2756,2758 9330,2764,2773 9331,2755,2758 9331,2764,2771 9332,2755,2758 9332,2764,2771 9333,2754,2755 9333,2757,2770 9334,2755,2767 9335,2755,2762 9335,2764,2768 9336,2756,2761 9336,2763,2767 9337,2756,2761 9337,2763,2767 9338,2757,2766 9339,2757,2764 9340,2758,2758 9340,2762,2762",
  viyeldiLedge: "4712,2377,2379 4713,2378,2379 4714,2378,2379 4715,2378,2379 4716,2378,2378 4717,2378,2378",
  descentOne: "4717,2376,2376 4718,2375,2376 4719,2374,2375 4720,2374,2374 4721,2374,2374 4722,2374,2375 4723,2375,2376 4724,2376,2377 4725,2376,2377 4726,2376,2377 4727,2376,2377",
  descentTwo: "4728,2378,2378 4729,2378,2378 4730,2378,2382",
  descentThree: "4726,2385,2386 4727,2384,2387 4728,2382,2384",
  descentFour: "4725,2390,2390 4726,2390,2391 4727,2390,2391 4728,2388,2390 4729,2388,2390 4730,2388,2389",
  descentFive: "4719,2390,2391 4720,2391,2391 4721,2391,2391 4722,2390,2391 4723,2390,2390",
  viyeldiMain: "4691,2420,2421 4692,2418,2423 4693,2416,2426 4694,2411,2414 4694,2416,2427 4695,2410,2428 4696,2409,2428 4697,2408,2417 4697,2419,2429 4698,2407,2413 4698,2415,2418 4698,2420,2429 4699,2407,2408 4699,2410,2411 4699,2413,2419 4699,2421,2430 4700,2406,2415 4700,2417,2419 4700,2421,2429 4701,2405,2406 4701,2409,2411 4701,2414,2429 4702,2404,2406 4702,2408,2419 4702,2421,2424 4702,2427,2429 4703,2384,2384 4703,2403,2409 4703,2411,2413 4703,2415,2419 4703,2421,2424 4703,2427,2430 4704,2382,2386 4704,2401,2409 4704,2411,2429 4705,2380,2388 4705,2399,2407 4705,2410,2429 4706,2374,2374 4706,2378,2390 4706,2398,2418 4706,2420,2428 4707,2372,2391 4707,2398,2405 4707,2407,2428 4708,2370,2391 4708,2398,2399 4708,2401,2405 4708,2408,2410 4708,2412,2428 4709,2369,2374 4709,2382,2392 4709,2398,2405 4709,2408,2419 4709,2422,2429 4710,2370,2370 4710,2373,2374 4710,2382,2394 4710,2398,2408 4710,2410,2419 4710,2422,2429 4711,2370,2370 4711,2373,2374 4711,2382,2385 4711,2388,2393 4711,2395,2395 4711,2398,2416 4711,2418,2430 4712,2370,2374 4712,2382,2385 4712,2390,2397 4712,2399,2429 4713,2369,2374 4713,2382,2387 4713,2391,2395 4713,2397,2398 4713,2400,2429 4714,2370,2374 4714,2382,2384 4714,2387,2388 4714,2392,2393 4714,2396,2399 4714,2401,2407 4714,2409,2415 4714,2417,2424 4714,2427,2428 4715,2370,2374 4715,2382,2384 4715,2388,2389 4715,2392,2393 4715,2396,2409 4715,2412,2424 4715,2427,2428 4716,2370,2373 4716,2382,2385 4716,2389,2390 4716,2393,2409 4716,2412,2419 4716,2422,2428 4717,2369,2372 4717,2382,2386 4717,2390,2390 4717,2393,2395 4717,2397,2397 4717,2399,2409 4717,2411,2419 4717,2422,2429 4718,2370,2371 4718,2381,2388 4718,2393,2394 4718,2397,2415 4718,2417,2430 4719,2370,2371 4719,2380,2388 4719,2393,2395 4719,2397,2429 4720,2370,2371 4720,2379,2388 4720,2393,2398 4720,2400,2401 4720,2403,2429 4721,2370,2371 4721,2379,2388 4721,2393,2397 4721,2400,2429 4722,2369,2371 4722,2380,2388 4722,2393,2394 4722,2396,2413 4722,2415,2424 4722,2427,2430 4723,2370,2371 4723,2380,2388 4723,2393,2396 4723,2399,2407 4723,2409,2423 4723,2427,2429 4724,2370,2371 4724,2380,2388 4724,2393,2396 4724,2399,2404 4724,2407,2412 4724,2414,2422 4724,2426,2429 4725,2370,2372 4725,2380,2382 4725,2393,2404 4725,2407,2421 4725,2425,2428 4726,2369,2372 4726,2381,2381 4726,2393,2399 4726,2401,2401 4726,2403,2421 4726,2424,2425 4727,2370,2373 4727,2393,2403 4727,2405,2421 4728,2370,2373 4728,2393,2406 4728,2408,2410 4728,2412,2421 4729,2370,2373 4729,2393,2403 4729,2405,2407 4729,2409,2412 4729,2414,2421 4730,2370,2374 4730,2385,2385 4730,2393,2401 4730,2404,2414 4730,2417,2421 4731,2369,2374 4731,2384,2386 4731,2392,2404 4731,2406,2409 4731,2411,2415 4731,2417,2418 4731,2421,2421 4732,2370,2375 4732,2382,2398 4732,2402,2411 4732,2413,2419 4732,2421,2423 4733,2370,2384 4733,2388,2396 4733,2404,2408 4733,2412,2413 4733,2415,2416 4733,2420,2428 4734,2371,2371 4734,2375,2382 4734,2390,2390 4734,2394,2394 4734,2406,2406 4734,2422,2422 4734,2426,2426",
  viyeldiSource: "4673,2399,2399 4673,2407,2407 4673,2411,2411 4673,2425,2425 4673,2429,2429 4674,2392,2393 4674,2397,2401 4674,2405,2413 4674,2417,2419 4674,2423,2430 4675,2392,2424 4675,2427,2429 4676,2387,2388 4676,2392,2404 4676,2408,2424 4676,2427,2429 4677,2386,2389 4677,2393,2405 4677,2407,2420 4677,2423,2429 4678,2380,2420 4678,2423,2429 4679,2379,2430 4680,2380,2430 4681,2383,2430 4682,2383,2429 4683,2377,2377 4683,2383,2396 4683,2399,2405 4683,2408,2428 4684,2376,2378 4684,2385,2390 4684,2393,2405 4684,2408,2427 4685,2376,2378 4685,2385,2390 4685,2393,2410 4685,2412,2427 4686,2376,2379 4686,2386,2401 4686,2405,2409 4686,2413,2426 4687,2375,2382 4687,2387,2399 4687,2407,2407 4687,2413,2414 4687,2420,2421 4688,2374,2383 4688,2387,2397 4688,2420,2421 4689,2374,2395 4689,2420,2421 4690,2371,2371 4690,2374,2393 4690,2420,2421 4691,2370,2371 4691,2374,2391 4691,2393,2393 4692,2371,2390 4693,2371,2390 4694,2371,2384 4694,2387,2388 4695,2370,2382 4696,2371,2380 4697,2371,2371 4697,2374,2378 4698,2371,2372 4698,2374,2376 4699,2370,2376 4700,2371,2375 4701,2373,2373"
};
const LEG_POCKETS = Object.entries(LEG_POCKET_RUNS).map(([name, runs]) => ({
  name, runs: runs.split(" ").map((r) => r.split(",").map(Number))
}));

// The pocket a cave tile belongs to; a tile off every run (a fall can land between them) takes the nearest run's pocket.
export function legPocket(t = localTile()) {
  if (!t || (!legInCaves(t) && !legInViyeldi(t)))
    return null;
  let best = null;
  let bestGap = 1e9;
  for (const p of LEG_POCKETS) {
    for (const [z, x1, x2] of p.runs) {
      const gap = Math.max(Math.abs(z - t.z), t.x < x1 ? x1 - t.x : t.x > x2 ? t.x - x2 : 0);
      if (gap === 0)
        return p.name;
      if (gap < bestGap) {
        bestGap = gap;
        best = p.name;
      }
    }
  }
  return best;
}

// The world we stand in: "mainland" (any open ground with a walk to a bank), "jungle", "caves" or "viyeldi".
export function legZone(t = localTile()) {
  if (!t)
    return null;
  if (legInCaves(t))
    return "caves";
  if (legInViyeldi(t))
    return "viyeldi";
  if (legInJungle(t))
    return "jungle";
  return "mainland";
}

// The ladder of pockets from the cave mouth to the source; every step between two of them is a scripted crossing.
export const LEG_LADDER = ["shamanCave", "crevice", "outerGate", "boulderOne", "boulderTwo", "innerGate", "trials", "wallRoom", "gemRoom",
  "winchRoom", "viyeldiLedge", "descentOne", "descentTwo", "descentThree", "descentFour", "descentFive", "viyeldiMain", "viyeldiSource"];
export const legRung = (pocket) => pocket === "octagram" ? 0 : LEG_LADDER.indexOf(pocket);

// ---- Small things ----
export const legHas = (id) => invCountById(id) > 0;
export const legHeld = (ids) => ids.reduce((s, id) => s + invCountById(id), 0);
export const legWorn = (id) => Equipment.items().some((i) => !!i && i.id === id);
export const legBanked = (bot, id) => bot.cachedBankOnly?.get(id) ?? 0;
export const legOwned = (bot, id) => invCountById(id) + legBanked(bot, id) + (legWorn(id) ? 1 : 0);
export const legGap = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
export const legFood = () => Inventory.items().filter((i) => !!i && FOOD_SET.has(lcName(i.name))).length;

export function legPrayerDoses() {
  return Inventory.items().reduce((s, i) => s + (!i ? 0 : i.id === 2434 ? 4 : i.id === 139 ? 3 : i.id === 141 ? 2 : i.id === 143 ? 1 : 0), 0);
}

export function legFlat(text) {
  return String(text ?? "").toLowerCase().replace(/@\w{3}@/g, "").replace(/[|\s]+/g, " ");
}

// Game messages heard while `action` runs and a few ticks after.
export async function legListen(action, until, ticks = 8) {
  const heard = [];
  const off = events.on("chat.message", (e) => heard.push(String(e?.text ?? "").toLowerCase()));
  try {
    await action();
    for (let i = 0; i < ticks && !until(heard.join(" | ")); i++)
      await Execution.delayTicks(1);
  } finally {
    off();
  }
  return heard.join(" | ");
}

export async function legEat(bot, frac) {
  if (ChatDialog.isOpen() || Skills.hpFraction() >= frac)
    return false;
  const food = bot.heldFood();
  if (!food)
    return false;
  bot.status = `${LEG_NAME}: eating ${food.name}`;
  await interactAny(food, ["Eat"]);
  await Execution.delayTicks(2);
  return true;
}

export async function legDrinkPrayer(bot, below) {
  if (ChatDialog.isOpen() || Prayer.points() >= below)
    return false;
  const pot = LEG_PRAYER_POTS.map((id) => findQuestItem(id)).find(Boolean);
  if (!pot)
    return false;
  bot.status = `${LEG_NAME}: drinking ${pot.name}`;
  await interactAny(pot, ["Drink"]);
  await Execution.delayTicks(2);
  return true;
}

// walkNear, except in the caves: its White Wolf Mountain guard takes every tile from x 2800 on above z 3538 for the far
// side of the mountain, which cuts the trials in two and refuses the walk.
export async function legWalk(dest, radius) {
  if (legZone() !== "caves")
    return await walkNear(dest, radius, false);
  return isWithinTile(dest, radius) && Reachability.canReach(dest) || await Traversal.walkResilient(dest, { radius, attempts: 4, timeoutMs: 60000 });
}

// A tile one step aside, to a side that is open, to close a conversation we have no answer for.
export async function legStepAside() {
  const t = localTile();
  if (!t)
    return;
  const sides = [[1, 0], [-1, 0], [0, -1], [0, 1]].map(([dx, dz]) => new Tile(t.x + dx, t.z + dz, t.level ?? 0));
  await legWalk(sides.find((side) => Reachability.canStep(t, side)) ?? sides[0], 0);
}

// Drives the open chat (pages, message boxes, menus). `matchers` are tried in order on every menu; an answer already
// given in this conversation is passed over, so a menu that loops back offers the next topic. A menu with nothing we
// know is left by stepping aside. Returns the lowercase text seen and whether it ended on an unknown menu.
export async function legTalk(bot, job, matchers = [], { label = LEG_NAME, stopWhen = null, maxPages = 60, repeat = false } = {}) {
  await Execution.delayUntil(() => ChatDialog.isOpen() || (stopWhen?.() ?? false), 2500);
  const texts = [];
  const used = new Set();
  let unknown = false;
  let quiet = 0;
  for (let page = 0; page < maxPages; page++) {
    if (stopWhen?.())
      break;
    if (bot.hasUrgentQmInterrupt())
      break;
    if (!ChatDialog.isOpen()) {
      // Pages of one script can be a tick or two apart: only a longer silence ends the talk.
      if (++quiet >= 4)
        break;
      await Execution.delayTicks(1);
      continue;
    }
    quiet = 0;
    try {
      const said = ChatDialog.texts().join(" ");
      if (said && texts.at(-1) !== said) {
        texts.push(said);
        bot.noteObservedProgress(`dialogue:${said}`);
      }
    } catch { /* ignore */ }
    if (ChatDialog.canContinue()) {
      await ChatDialog.continue();
      await Execution.delayTicks(1);
      continue;
    }
    const options = ChatDialog.options();
    if (options.length === 0) {
      await Execution.delayTicks(1);
      continue;
    }
    let chosen = null;
    for (const re of matchers) {
      const hit = (o) => (typeof re === "function" ? re(String(o ?? "").trim()) : re.test(String(o ?? "").trim()));
      chosen = options.find((o) => hit(o) && (repeat || !used.has(String(o))));
      if (chosen)
        break;
    }
    if (!chosen) {
      unknown = true;
      bot.log(`${label}: no answer for [${options.join(" | ")}] - stepping away`);
      await legStepAside();
      break;
    }
    used.add(String(chosen));
    texts.push(String(chosen));
    await ChatDialog.chooseOption(chosen);
    await Execution.delayTicks(2);
  }
  job.journalDirty = true;
  return { said: texts.join(" ").toLowerCase(), unknown };
}

// The loc with one of `ids` nearest to `near` (within `tol`), or nearest to us.
export function legFindLoc(ids, near = null, tol = 8) {
  return findQuestLoc({ ids: Array.isArray(ids) ? ids : [ids], tile: near, tolerance: near ? tol : 0 });
}

export function legFindNpc(ids, near = null, radius = 14) {
  const set = new Set(Array.isArray(ids) ? ids : [ids]);
  const q = Npcs.query().where((n) => !!n && set.has(n.id));
  return (near ? q.withinOf(near, radius) : q.within(radius)).nearest();
}

const legBoxSays = (re) => ChatDialog.isOpen() && re.test(ChatDialog.texts().join(" "));

// Walks to `stand` (when given and further than `radius`), then clicks `op` on the loc or uses `itemId` on it, waits for
// `done` or a chat, and answers the chat with `matchers`. A box that says `stopSaid` is left by stepping aside. True once
// `done` holds.
export async function legUseLoc(bot, job, { ids, near = null, tol = 6, stand = null, radius = 1, op = null, itemId = null, matchers = [], done, stopSaid = null, waitMs = 9000, label }) {
  if (done())
    return true;
  if (stand && !isWithinTile(stand, radius)) {
    bot.status = `${LEG_NAME}: walking to ${label}`;
    await legWalk(stand, Math.max(0, radius - 1));
    if (!isWithinTile(stand, radius + 2)) {
      questNoteFailure(bot, job.data, `stand ${label}`, `${LEG_NAME}: ${label}`);
      return false;
    }
  }
  const loc = legFindLoc(ids, near ?? stand, tol);
  const item = itemId === null ? null : findQuestItem(itemId);
  if (!loc || (itemId !== null && !item)) {
    questNoteFailure(bot, job.data, `loc ${label}`, `${LEG_NAME}: ${label}`);
    await Execution.delayTicks(2);
    return false;
  }
  bot.status = `${LEG_NAME}: ${label}`;
  if (item)
    await item.useOn(loc);
  else if (!await interactAny(loc, Array.isArray(op) ? op : [op]))
    return false;
  await Execution.delayUntil(() => done() || ChatDialog.isOpen(), waitMs);
  for (let i = 0; i < 3 && ChatDialog.isOpen() && !done(); i++) {
    await legTalk(bot, job, matchers, { label, stopWhen: () => done() || !!stopSaid && legBoxSays(stopSaid) });
    if (stopSaid && legBoxSays(stopSaid)) {
      await legStepAside();
      break;
    }
    await Execution.delayUntil(() => done() || ChatDialog.isOpen(), 3000);
  }
  return done();
}

// Uses one held item on another (the second one carries the server's handler) and reads the boxes that follow.
export async function legCombine(bot, job, useId, ontoId, made, label) {
  const a = findQuestItem(useId);
  const b = findQuestItem(ontoId);
  if (!a || !b || ChatDialog.isOpen())
    return false;
  bot.status = `${LEG_NAME}: ${label}`;
  await a.useOn(b);
  await Execution.delayUntil(() => made() || ChatDialog.isOpen(), 5000);
  if (ChatDialog.isOpen())
    await legTalk(bot, job, [], { label, stopWhen: made });
  await Execution.delayUntil(made, 2000);
  return made();
}

// Drops whatever matches `ids`, up to `count` items (for a slot the next find needs).
export async function legDrop(ids, count = 28) {
  let dropped = 0;
  for (const item of Inventory.items()) {
    if (!item || !ids.includes(item.id) || dropped >= count)
      continue;
    await interactAny(item, ["Drop"]);
    dropped++;
    await Execution.delayTicks(1);
  }
  return dropped;
}

// Room for `slots` more items: drops spent things first (logs from the band, trial rocks, the shaman's notes, empty vials,
// a sketch once a bowl exists), then eats. False if it could not make the room.
export async function legRoom(bot, slots, extraJunk = []) {
  if (invFree() >= slots)
    return true;
  const logs = Inventory.items().filter((i) => !!i && /logs$/i.test(String(i.name ?? ""))).map((i) => i.id);
  const sketch = LEG_BOWLS.some(legHas) ? [LEG_ID.SKETCH] : [];
  await legDrop([...new Set([...logs, LEG_ID.SWAMP_ROCK, ...LEG_ID.SCRAWLED, LEG_ID.TOME, LEG_ID.VIAL, 1980, 526, ...sketch, ...extraJunk])], slots - invFree());
  for (let i = 0; i < 4 && invFree() < slots; i++) {
    const food = bot.heldFood();
    if (!food)
      break;
    await interactAny(food, ["Eat"]);
    await Execution.delayTicks(2);
  }
  return invFree() >= slots;
}

export function legGroundItem(ids, radius = 12) {
  return GroundItems.query().where((g) => !!g && ids.includes(g.id)).within(radius).nearest();
}

export async function legPickUp(bot, ids, radius = 12) {
  const gi = legGroundItem(ids, radius);
  if (!gi || !await legRoom(bot, 1))
    return false;
  const before = legHeld(ids);
  await interactAny(gi, ["Take"]);
  await Execution.delayUntil(() => legHeld(ids) > before, 5000);
  return legHeld(ids) > before;
}

// ---- Fights: one call is one action. Protect from Melee and prayer potions against everything here: Nezikchened only
// casts at range, so a melee fight beside him with the prayer up takes no melee hits. Returns "won", "fighting",
// "retreat" or "none" (nothing there).
export async function legFight(bot, job, npcIds, { won, label, anchor = null, radius = 14, potions = true }) {
  if (won())
    return "won";
  const foe = legFindNpc(npcIds, anchor, radius);
  if (!foe)
    return "none";
  if (potions && await legDrinkPrayer(bot, 12))
    return "fighting";
  if (Prayer.available(PROTECT_MELEE) && !Prayer.active(PROTECT_MELEE) && Prayer.points() > 0)
    await questProtect(PROTECT_MELEE);
  if (await legEat(bot, 0.55))
    return "fighting";
  const protectedNow = Prayer.active(PROTECT_MELEE) && Prayer.points() > 4;
  if (Skills.hpFraction() < 0.35 && !bot.heldFood() && !protectedNow) {
    bot.log(`${LEG_NAME}: ${label} - no food left at ${Math.round(Skills.hpFraction() * 100)}% - retreating`);
    return "retreat";
  }
  const res = await questFightAndLoot(bot, { npcIds: Array.isArray(npcIds) ? npcIds : [npcIds], npcNames: [foe.name ?? ""], anchorTile: anchor ?? foe.tile(), radius, protect: PROTECT_MELEE, needs: 0, label, minFoodHp: 0.55, retreatHp: protectedNow ? 0 : 0.3 });
  if (res === "retreat_low_hp")
    return "retreat";
  return won() ? "won" : "fighting";
}

export async function legPrayerOff() {
  if (!Game.inCombat())
    await questProtect(null);
}

export function legLocAt(id, tile) {
  return Locs.query().where((l) => !!l && l.id === id && legGap(l.tile(), tile) === 0).nearest();
}
