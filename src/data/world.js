// src/data/world.js: Standard + Alternative Low-Traffic Leveling Spots
import { Tile } from "@rs2b0t/api";
import { SHOPS, shopsSelling } from "./shops.js";

export var TRADING_HUB_NAME = "Seers' Village bank";

export var TRADING_HUB_TILE = new Tile(2726, 3492, 0);

export var TRADING_HUB_RADIUS = 10;

// Canonical 2004-era (Lost City r289 / Jan 2005) verified bank registry.
// NOTE: Lumbridge Castle had NO bank in 2004 (roof added Sep 2006; cellar added Mar 2006).
//       Duel Arena had NO bank chest in 2004; Port Phasmatys was Feb 2005.
// The one list: whoever walks to a bank takes the tile from here. tests/r32-bank-list.mjs checks that nothing stands on them.
export var BANKS_2004 = {
  draynor: { key: "draynor", name: "Draynor Village bank", tile: new Tile(3093, 3243, 0), side: "east" },
  alKharid: { key: "alKharid", name: "Al Kharid bank", tile: new Tile(3269, 3167, 0), side: "east" },
  varrockWest: { key: "varrockWest", name: "Varrock West bank", tile: new Tile(3185, 3440, 0), side: "east" },
  varrockEast: { key: "varrockEast", name: "Varrock East bank", tile: new Tile(3254, 3420, 0), side: "east" },
  edgeville: { key: "edgeville", name: "Edgeville bank", tile: new Tile(3094, 3493, 0), side: "east" },
  faladorWest: { key: "faladorWest", name: "Falador West bank", tile: new Tile(2946, 3369, 0), side: "east" },
  faladorEast: { key: "faladorEast", name: "Falador East bank", tile: new Tile(3013, 3355, 0), side: "east" },
  canifis: { key: "canifis", name: "Canifis bank", tile: new Tile(3511, 3480, 0), side: "east", reqQuest: "priest in peril" },
  zanaris: { key: "zanaris", name: "Zanaris bank", tile: new Tile(3152, 9579, 0), side: "zanaris", reqQuest: "lost city" },
  seers: { key: "seers", name: "Seers' Village bank", tile: TRADING_HUB_TILE, side: "west" },
  catherby: { key: "catherby", name: "Catherby bank", tile: new Tile(2809, 3441, 0), side: "west" },
  ardougneNorth: { key: "ardougneNorth", name: "Ardougne North bank", tile: new Tile(2616, 3332, 0), side: "west" },
  ardougneSouth: { key: "ardougneSouth", name: "Ardougne South bank", tile: new Tile(2655, 3283, 0), side: "west" },
  yanille: { key: "yanille", name: "Yanille bank", tile: new Tile(2612, 3093, 0), side: "west" },
  castleWars: { key: "castleWars", name: "Castle Wars bank", tile: new Tile(2443, 3083, 0), side: "west" },
  gnomeSouth: { key: "gnomeSouth", name: "Tree Gnome Stronghold bank", tile: new Tile(2445, 3424, 1), side: "west" },
  grandTree: { key: "grandTree", name: "Grand Tree bank", tile: new Tile(2449, 3482, 1), side: "west" },
  fishingGuild: { key: "fishingGuild", name: "Fishing Guild bank", tile: new Tile(2586, 3420, 0), side: "west", reqSkill: { skill: "fishing", level: 68 } },
  shiloVillage: { key: "shiloVillage", name: "Shilo Village bank", tile: new Tile(2852, 2954, 0), side: "karamja", reqQuest: "shilo village" }
};

export var BANKS_2004_LIST = Object.values(BANKS_2004);

// Bounding boxes for post-2004 / non-existent banks that must NEVER be selected or walked to.
export var NON_2004_BANK_ZONES = [
  { label: "Lumbridge Castle (no bank in 2004)", minX: 3200, maxX: 3226, minZ: 3205, maxZ: 3236 },
  { label: "Duel Arena bank chest (post-2004)", minX: 3370, maxX: 3395, minZ: 3260, maxZ: 3280 },
  { label: "Port Phasmatys (post-r289)", minX: 3670, maxX: 3715, minZ: 3455, maxZ: 3515 },
  { label: "Grand Exchange (post-2004)", minX: 3145, maxX: 3185, minZ: 3470, maxZ: 3510 },
  { label: "Burgh de Rott (post-2004)", minX: 3485, maxX: 3515, minZ: 3200, maxZ: 3235 },
  { label: "Rogues' Den (post-2004)", minX: 3035, maxX: 3060, minZ: 4960, maxZ: 4990 },
  { label: "Warriors' Guild (post-2004)", minX: 2835, maxX: 2875, minZ: 3530, maxZ: 3560 },
  { label: "Pest Control (post-2004)", minX: 2650, maxX: 2680, minZ: 2640, maxZ: 2670 },
  { label: "TzHaar (post-2004)", minX: 2430, maxX: 2460, minZ: 5165, maxZ: 5190 }
];

// Post-2004 shop NPCs (Charter ships, Culinaromancer's Chest, Void Knights, TzHaar, Ali Morrisane, GE) blocked at runtime.
export var NON_2004_SHOP_NPC_RE = /trader crewmember|trader stan|culinaromancer|charter|void knight|tzhaar-hur|ali morrisane|bandit duty free|grand exchange/i;

// Verified tanners from r289 monstermap.html.
export var TANNER_VENDORS = [
  { npc: "Tanner", label: "Al Kharid Tanner", tile: new Tile(3276, 3193, 0), bankTile: BANKS_2004.alKharid.tile, reqSkill: null, reqQuest: null },
  { npc: "Leatherworker", label: "Ranging Guild Leatherworker", tile: new Tile(2678, 3434, 0), bankTile: BANKS_2004.seers.tile, reqSkill: { skill: "ranged", level: 40 }, reqQuest: null },
  { npc: "Sbott", label: "Canifis Tanner (Sbott)", tile: new Tile(3490, 3503, 0), bankTile: BANKS_2004.canifis.tile, reqSkill: null, reqQuest: "priest in peril" }
];

// Rooms upstairs in the Tree Gnome Stronghold that the client knows no stairs to. `foot`: beside the stairs on the ground,
// `up`: their south-west corner, `top`: where they lead. tests/r53-gnome-stronghold.mjs holds them against the server's map.
export var GNOME_UPSTAIRS = [
  { key: "bank", box: [2443, 2448, 3414, 3435], stairs: [
    { foot: new Tile(2446, 3415, 0), up: new Tile(2444, 3414, 0), top: new Tile(2445, 3416, 1) },
    { foot: new Tile(2444, 3434, 0), up: new Tile(2445, 3434, 0), top: new Tile(2445, 3433, 1) }] },
  { key: "wheel", box: [2486, 2491, 3407, 3411], stairs: [
    { foot: new Tile(2490, 3408, 0), up: new Tile(2488, 3407, 0), top: new Tile(2489, 3409, 1) }] }
];

// Verified spinning wheels on both sides of White Wolf Mountain (r289 monstermap.html).
export var SPIN_WHEELS = [
  { label: "Seers' spinning wheel", tile: new Tile(2711, 3471, 1), bankTile: BANKS_2004.seers.tile },
  { label: "Gnome Stronghold wheel", tile: new Tile(2487, 3409, 1), bankTile: BANKS_2004.gnomeSouth.tile, route: "alternative" },
  { label: "Lumbridge Castle wheel", tile: new Tile(3209, 3213, 1), bankTile: BANKS_2004.draynor.tile, preferAlt: true },
  { label: "Barbarian Village wheel", tile: new Tile(3081, 3430, 0), bankTile: BANKS_2004.edgeville.tile, preferAlt: true }
];

// Verified walkable furnace stand tiles on both sides of White Wolf Mountain (r289 / rs2b0t).
export var FURNACE_SPOTS = [
  { label: "East Ardougne furnace", tile: new Tile(2600, 3310, 0), bankTile: BANKS_2004.ardougneNorth.tile, reqQuest: null, preferAlt: true },
  { label: "Shilo Village furnace", tile: new Tile(2857, 2967, 0), bankTile: BANKS_2004.shiloVillage.tile, reqQuest: "shilo village", preferAlt: true },
  { label: "Al Kharid furnace", tile: new Tile(3275, 3185, 0), bankTile: BANKS_2004.alKharid.tile, reqQuest: null },
  { label: "Falador furnace", tile: new Tile(2975, 3368, 0), bankTile: BANKS_2004.faladorWest.tile, reqQuest: null, preferAlt: true }
];

// Verified anvils on both sides of White Wolf Mountain (r289 monstermap.html).
export var ANVIL_SPOTS = [
  { label: "Seers' anvil", tile: new Tile(2709, 3491, 0), bankTile: BANKS_2004.seers.tile },
  { label: "Yanille anvil", tile: new Tile(2613, 3080, 0), bankTile: BANKS_2004.yanille.tile, preferAlt: true },
  { label: "Varrock West anvil", tile: new Tile(3188, 3425, 0), bankTile: BANKS_2004.varrockWest.tile },
  { label: "Varrock East anvil", tile: new Tile(3247, 3404, 0), bankTile: BANKS_2004.varrockEast.tile, preferAlt: true }
];

// Server-verified teleport jewelry (r289 teleports.tsv & items.tsv).
// IDs are ordered lowest-charge-first so partial charges are consumed cleanly before fresh pieces.
export var TELEPORT_JEWELRY = {
  glory: {
    key: "glory",
    label: "Amulet of glory",
    slot: "amulet",
    maxWildy: 30,
    ids: [1706, 1708, 1710, 1712],
    dests: {
      edgeville: { key: "edgeville", label: "Edgeville", tile: new Tile(3087, 3496, 0), optionMatch: ["edgeville"], side: "east", bankTile: BANKS_2004.edgeville.tile },
      karamja: { key: "karamja", label: "Karamja", tile: new Tile(2918, 3176, 0), optionMatch: ["karamja"], side: "karamja", bankTile: null },
      draynor: { key: "draynor", label: "Draynor Village", tile: new Tile(3105, 3251, 0), optionMatch: ["draynor"], side: "east", bankTile: BANKS_2004.draynor.tile },
      al_kharid: { key: "al_kharid", label: "Al Kharid", tile: new Tile(3293, 3163, 0), optionMatch: ["al kharid", "alkharid"], side: "east", bankTile: BANKS_2004.alKharid.tile }
    }
  },
  dueling: {
    key: "dueling",
    label: "Ring of dueling",
    slot: "ring",
    maxWildy: 20,
    ids: [2566, 2564, 2562, 2560, 2558, 2556, 2554, 2552],
    dests: {
      duel_arena: { key: "duel_arena", label: "Al Kharid Duel Arena", tile: new Tile(3315, 3235, 0), optionMatch: ["duel arena", "al kharid"], side: "east", bankTile: BANKS_2004.alKharid.tile },
      castle_wars: { key: "castle_wars", label: "Castle Wars Arena", tile: new Tile(2440, 3090, 0), optionMatch: ["castle wars", "castle"], side: "west", bankTile: BANKS_2004.castleWars.tile }
    }
  },
  games: {
    key: "games",
    label: "Games necklace",
    slot: "amulet",
    maxWildy: 20,
    ids: [3867, 3865, 3863, 3861, 3859, 3857, 3855, 3853],
    dests: {
      burthorpe: { key: "burthorpe", label: "Burthorpe Games Room", tile: new Tile(2207, 4940, 0), surfaceTile: new Tile(2897, 3565, 0), optionMatch: ["burthorpe", "games"], side: "east", bankTile: BANKS_2004.faladorWest.tile }
    }
  }
};

export var ALL_TELE_JEWELRY_IDS = new Set(Object.values(TELEPORT_JEWELRY).flatMap((j) => j.ids));
// r289 teleport.rs2 post_tele_checks: teleporting breaks Karamjan rum (431) and disintegrates Biohazard's plague sample (418).
export var TELEPORT_FRAGILE_ITEM_IDS = new Set([431, 418]);
export var SPELLBOOK_MAX_WILDY = 20;
// Regular staves and battlestaves that supply unlimited elemental runes in r289.
export var ELEMENTAL_STAFF_IDS = {
  1381: [1381, 1397], // Air
  1383: [1383, 1395], // Water
  1385: [1385, 1399], // Earth
  1387: [1387, 1393]  // Fire
};

// Server-verified Standard Spellbook Teleports (r289 / 2004scape) for Game.teleport(name).
// Camelot Teleport lands ~35 tiles east of Seers' Village bank (ideal for cross-mountain travel & QM summons!).
export var SPELLBOOK_TELEPORTS = {
  camelot: {
    key: "camelot",
    label: "Camelot Teleport",
    castNames: ["Camelot", "Camelot Teleport"],
    level: 45,
    side: "west",
    tile: new Tile(2757, 3477, 0),
    bankTile: BANKS_2004.seers.tile,
    runes: [{ id: 563, qty: 1 }, { id: 556, qty: 5, staffId: 1381 }]
  },
  ardougne: {
    key: "ardougne",
    label: "Ardougne Teleport",
    castNames: ["Ardougne", "Ardougne Teleport"],
    level: 51,
    reqQuest: "plague city",
    side: "west",
    tile: new Tile(2662, 3305, 0),
    bankTile: BANKS_2004.ardougneSouth.tile,
    runes: [{ id: 563, qty: 2 }, { id: 555, qty: 2, staffId: 1383 }]
  },
  watchtower: {
    key: "watchtower",
    label: "Watchtower Teleport",
    castNames: ["Watchtower", "Watchtower Teleport"],
    level: 58,
    reqQuest: "watch tower",
    side: "west",
    tile: new Tile(2549, 3113, 2),
    surfaceTile: new Tile(2549, 3113, 0),
    bankTile: BANKS_2004.yanille.tile,
    runes: [{ id: 563, qty: 2 }, { id: 557, qty: 2, staffId: 1385 }]
  },
  trollheim: {
    key: "trollheim",
    label: "Trollheim Teleport",
    castNames: ["Trollheim", "Trollheim Teleport"],
    level: 61,
    reqQuest: "eadgar's ruse",
    side: "east",
    tile: new Tile(2890, 3679, 0),
    bankTile: BANKS_2004.faladorWest.tile,
    runes: [{ id: 563, qty: 2 }, { id: 554, qty: 2, staffId: 1387 }]
  },
  varrock: {
    key: "varrock",
    label: "Varrock Teleport",
    castNames: ["Varrock", "Varrock Teleport"],
    level: 25,
    side: "east",
    tile: new Tile(3212, 3424, 0),
    bankTile: BANKS_2004.varrockWest.tile,
    runes: [{ id: 563, qty: 1 }, { id: 556, qty: 3, staffId: 1381 }, { id: 554, qty: 1, staffId: 1387 }]
  },
  lumbridge: {
    key: "lumbridge",
    label: "Lumbridge Teleport",
    castNames: ["Lumbridge", "Lumbridge Teleport"],
    level: 31,
    side: "east",
    tile: new Tile(3222, 3218, 0),
    bankTile: BANKS_2004.draynor.tile,
    runes: [{ id: 563, qty: 1 }, { id: 556, qty: 3, staffId: 1381 }, { id: 557, qty: 1, staffId: 1385 }]
  },
  falador: {
    key: "falador",
    label: "Falador Teleport",
    castNames: ["Falador", "Falador Teleport"],
    level: 37,
    side: "east",
    tile: new Tile(2965, 3379, 0),
    bankTile: BANKS_2004.faladorWest.tile,
    runes: [{ id: 563, qty: 1 }, { id: 556, qty: 3, staffId: 1381 }, { id: 555, qty: 1, staffId: 1383 }]
  }
};

// Server-verified Runecrafting altars & ruins (r289 runecrafting.json).
export var RC_ALTARS = {
  law: {
    key: "law", label: "Law altar", runeId: 563, talismanId: 1458, level: 54, xp: 9.5, rate: 26000,
    ruinsId: 2459, ruinsTile: new Tile(2857, 3380, 0), altarId: 2485, altarTile: new Tile(2463, 4831, 0),
    entrana: true, monkTile: new Tile(3048, 3235, 0), entranaDock: new Tile(2834, 3335, 0),
    bankTile: BANKS_2004.draynor.tile, bankName: "Draynor bank",
    teleOut: { family: "glory", dest: "draynor" },
    teleBack: [{ family: "glory", dest: "draynor" }, { family: "dueling", dest: "castle_wars" }]
  },
  nature: {
    key: "nature", label: "Nature altar", runeId: 561, talismanId: 1462, level: 44, xp: 9.0, rate: 25000,
    ruinsId: 2460, ruinsTile: new Tile(2868, 3018, 0), altarId: 2486, altarTile: new Tile(2399, 4840, 0),
    karamja: true, shiloBankTile: BANKS_2004.shiloVillage.tile,
    bankTile: BANKS_2004.draynor.tile, bankName: "Draynor / Castle Wars bank",
    teleOut: { family: "glory", dest: "karamja" },
    teleBack: [{ family: "dueling", dest: "castle_wars" }, { family: "glory", dest: "draynor" }, { family: "glory", dest: "edgeville" }]
  },
  cosmic: {
    key: "cosmic", label: "Cosmic altar", runeId: 564, talismanId: 1454, level: 27, xp: 8.0, rate: 21500,
    ruinsId: 2458, ruinsTile: new Tile(3175, 9496, 0), altarId: 2484, altarTile: new Tile(2142, 4833, 0),
    zanaris: true, reqQuest: "lost city", dramenStaffId: 772,
    shedTile: new Tile(3200, 3169, 0), /* west of the door */ zanarisLandingTile: new Tile(3220, 9592, 0),
    bankTile: BANKS_2004.zanaris.tile, bankName: "Zanaris bank",
    prepBankTile: BANKS_2004.draynor.tile, prepBankName: "Draynor bank",
    teleOut: { family: "glory", dest: "draynor" },
    teleBack: []
  },
  chaos: {
    key: "chaos", label: "Chaos altar", runeId: 562, talismanId: 1452, level: 35, xp: 8.5, rate: 20500,
    ruinsId: 2461, ruinsTile: new Tile(3060, 3591, 0), altarId: 2487, altarTile: new Tile(2271, 4842, 0),
    wilderness: true,
    bankTile: BANKS_2004.edgeville.tile, bankName: "Edgeville bank",
    teleOut: { family: "glory", dest: "edgeville" },
    teleBack: [{ family: "glory", dest: "edgeville" }]
  },
  fire: {
    key: "fire", label: "Fire altar", runeId: 554, talismanId: 1442, level: 14, xp: 7.0, rate: 23000,
    ruinsId: 2456, ruinsTile: new Tile(3312, 3254, 0), altarId: 2482, altarTile: new Tile(2584, 4837, 0),
    bankTile: BANKS_2004.alKharid.tile, bankName: "Al Kharid / Castle Wars bank",
    teleOut: { family: "dueling", dest: "duel_arena" },
    teleBack: [{ family: "dueling", dest: "castle_wars" }, { family: "glory", dest: "al_kharid" }]
  },
  body: {
    key: "body", label: "Body altar", runeId: 559, talismanId: 1446, level: 20, xp: 7.5, rate: 19500,
    ruinsId: 2457, ruinsTile: new Tile(3052, 3444, 0), altarId: 2483, altarTile: new Tile(2524, 4831, 0),
    bankTile: BANKS_2004.edgeville.tile, bankName: "Edgeville bank",
    teleOut: { family: "glory", dest: "edgeville" },
    teleBack: [{ family: "glory", dest: "edgeville" }]
  },
  earth: {
    key: "earth", label: "Earth altar", runeId: 557, talismanId: 1440, level: 9, xp: 6.5, rate: 18000,
    ruinsId: 2455, ruinsTile: new Tile(3305, 3473, 0), altarId: 2481, altarTile: new Tile(2657, 4840, 0),
    bankTile: BANKS_2004.varrockEast.tile, bankName: "Varrock East bank",
    teleOut: null,
    teleBack: []
  },
  water: {
    key: "water", label: "Water altar", runeId: 555, talismanId: 1444, level: 5, xp: 6.0, rate: 16500,
    ruinsId: 2454, ruinsTile: new Tile(3184, 3164, 0), altarId: 2480, altarTile: new Tile(2715, 4835, 0),
    bankTile: BANKS_2004.draynor.tile, bankName: "Draynor bank",
    teleOut: { family: "glory", dest: "draynor" },
    teleBack: [{ family: "glory", dest: "draynor" }]
  },
  mind: {
    key: "mind", label: "Mind altar", runeId: 558, talismanId: 1448, level: 2, xp: 5.5, rate: 16000,
    ruinsId: 2453, ruinsTile: new Tile(2981, 3513, 0), altarId: 2479, altarTile: new Tile(2785, 4840, 0),
    bankTile: BANKS_2004.faladorWest.tile, bankName: "Falador West bank",
    teleOut: null,
    teleBack: []
  },
  air: {
    key: "air", label: "Air altar", runeId: 556, talismanId: 1438, level: 1, xp: 5.0, rate: 16000,
    ruinsId: 2452, ruinsTile: new Tile(2984, 3291, 0), altarId: 2478, altarTile: new Tile(2843, 4833, 0),
    bankTile: BANKS_2004.faladorEast.tile, bankName: "Falador East bank",
    teleOut: null,
    teleBack: []
  }
};

// Server-verified talisman drop spots (r289 drops.json + monstermap.html).
// Note: Law talisman (1458) has 0 monster drops in r289 (Troll Stronghold / hub trade).
// Note: Cosmic talisman (1454) drops from Otherworldly beings inside Zanaris / hub trade.
export var TALISMAN_HUNT_SPOTS = {
  1452: [
    { npc: "Chaos druid", tile: new Tile(3110, 9936, 0), radius: 14, bankTile: BANKS_2004.edgeville.tile, minAvg: 18, food: true, label: "Chaos druids (Edgeville Dungeon)" },
    { npc: "Chaos druid", tile: new Tile(2562, 3356, 0), radius: 5, bankTile: BANKS_2004.ardougneNorth.tile, minAvg: 18, food: true, label: "Chaos druids (Ardougne Tower)" }
  ],
  1462: [
    { npc: "Hobgoblin", tile: new Tile(2908, 3287, 0), radius: 12, bankTile: BANKS_2004.faladorEast.tile, minAvg: 18, food: true, label: "Hobgoblins (Crafting Guild)" },
    { npc: "Hobgoblin", tile: new Tile(2446, 3362, 0), radius: 12, bankTile: BANKS_2004.castleWars.tile, minAvg: 22, food: true, label: "Hobgoblins (West Kandarin)" },
    { npc: "Moss giant", tile: new Tile(2555, 3405, 0), radius: 12, bankTile: BANKS_2004.ardougneNorth.tile, minAvg: 35, food: true, label: "Moss giants (Sinclair)" },
    { npc: "White Knight", tile: new Tile(2984, 3340, 0), radius: 10, bankTile: BANKS_2004.faladorEast.tile, minAvg: 28, food: true, label: "White Knights (Falador Castle)" }
  ],
  1442: [
    { npc: "Dark wizard", tile: new Tile(3230, 3369, 0), radius: 10, bankTile: BANKS_2004.varrockEast.tile, minAvg: 10, food: true, label: "Dark wizards (Varrock South)" }
  ],
  1438: [
    { npc: "Goblin", tile: new Tile(3256, 3238, 0), radius: 12, bankTile: BANKS_2004.draynor.tile, minAvg: 1, food: false, label: "Goblins (Lumbridge East)" },
    { npc: "Goblin", tile: new Tile(2464, 3183, 0), radius: 12, bankTile: BANKS_2004.yanille.tile, minAvg: 1, food: false, label: "Goblins (Observatory)" }
  ],
  1446: [
    { npc: "Guard", tile: new Tile(2660, 3308, 0), radius: 10, bankTile: BANKS_2004.ardougneSouth.tile, minAvg: 18, food: true, label: "Guards (Ardougne)" },
    { npc: "Guard", tile: new Tile(2962, 3387, 0), radius: 10, bankTile: BANKS_2004.faladorWest.tile, minAvg: 18, food: true, label: "Guards (Falador)" }
  ],
  1440: [
    { npc: "Man", tile: new Tile(2695, 3492, 0), radius: 10, bankTile: BANKS_2004.seers.tile, minAvg: 1, food: false, label: "Men (Seers' Village)" },
    { npc: "Man", tile: new Tile(3095, 3510, 0), radius: 10, bankTile: BANKS_2004.edgeville.tile, minAvg: 1, food: false, label: "Men (Edgeville)" }
  ],
  1444: [
    { npc: "Dark wizard", tile: new Tile(3230, 3369, 0), radius: 10, bankTile: BANKS_2004.varrockEast.tile, minAvg: 10, food: true, label: "Dark wizards (Varrock South)" },
    { npc: "Wizard", tile: new Tile(3110, 3162, 0), radius: 10, bankTile: BANKS_2004.draynor.tile, minAvg: 10, food: false, label: "Wizards (Wizards' Tower)" }
  ],
  1448: [
    { npc: "Imp", tile: new Tile(2631, 3210, 0), radius: 14, bankTile: BANKS_2004.ardougneSouth.tile, minAvg: 1, food: false, label: "Imps (Ardougne South)" },
    { npc: "Wizard", tile: new Tile(3110, 3162, 0), radius: 10, bankTile: BANKS_2004.draynor.tile, minAvg: 10, food: false, label: "Wizards (Wizards' Tower)" }
  ]
};

// Verified Rune Essence mine teleporters on both sides of White Wolf Mountain (r289 monstermap.html).
export var ESSENCE_TELEPORTERS = [
  { npc: "Aubury", tile: new Tile(3253, 3402, 0), bankTile: BANKS_2004.varrockEast.tile, label: "Aubury (Varrock East)" },
  { npc: "Wizard Cromperty", tile: new Tile(2683, 3326, 0), bankTile: BANKS_2004.ardougneSouth.tile, label: "Wizard Cromperty (East Ardougne)" }
];

// Server-verified Agility Courses: Gnome Stronghold (1-39) & Brimhaven Agility Arena (40-99) (r289 telejumps.tsv + monstermap.html).
export var GNOME_AGILITY = {
  label: "Gnome Stronghold Agility Course",
  gateId: 190,
  gateTile: new Tile(2459, 3383, 0),
  startTile: new Tile(2474, 3436, 0),
  bankTile: BANKS_2004.gnomeSouth.tile,
  bounds: { minX: 2465, maxX: 2495, minZ: 3415, maxZ: 3442 },
  stages: [
    { key: "log", name: "Log balance", ids: [2295], action: "Walk-across", locTile: new Tile(2474, 3435, 0), stand: new Tile(2474, 3436, 0), xp: 7.5 },
    { key: "net1", name: "Obstacle net", ids: [2285], action: "Climb-over", locTile: new Tile(2473, 3425, 0), stand: new Tile(2474, 3426, 0), xp: 7.5 },
    { key: "branch1", name: "Tree branch", ids: [2313], action: "Climb", locTile: new Tile(2473, 3422, 1), stand: new Tile(2473, 3423, 1), xp: 5 },
    { key: "rope", name: "Balancing rope", ids: [2312], action: "Walk-on", locTile: new Tile(2478, 3420, 2), stand: new Tile(2477, 3420, 2), xp: 7.5 },
    { key: "branch2", name: "Tree branch", ids: [2314], action: "Climb-down", locTile: new Tile(2486, 3419, 2), stand: new Tile(2485, 3420, 2), xp: 5 },
    { key: "net2", name: "Obstacle net", ids: [2286], action: "Climb-over", locTile: new Tile(2486, 3426, 0), stand: new Tile(2486, 3425, 0), xp: 7.5 },
    { key: "pipe", name: "Obstacle pipe", ids: [154, 4058], action: "Squeeze-through", locTile: new Tile(2484, 3431, 0), stand: new Tile(2484, 3430, 0), xp: 7.5 }
  ]
};

export var BRIMHAVEN_AGILITY = {
  label: "Brimhaven Agility Arena",
  ticketId: 2996,
  entryFee: 200,
  boatFare: 30,
  ardyBankTile: BANKS_2004.ardougneSouth.tile,
  ardyDockTile: new Tile(2679, 3275, 0),
  brimhavenDockTile: new Tile(2772, 3225, 0),
  izzyTile: new Tile(2807, 3190, 0),
  jackieTile: new Tile(2811, 3192, 0),
  entranceLadderId: 3617,
  entranceLadderTile: new Tile(2809, 3194, 0),
  exitLadderId: 3618,
  pitRopeId: 3610,
  exitLadderTile: new Tile(2805, 9590, 3),
  dispenserId: 3581,
  cols: [2761, 2772, 2783, 2794, 2805],
  rows: [9546, 9557, 9568, 9579, 9590],
  bounds: { minX: 2755, maxX: 2812, minZ: 9540, maxZ: 9596 },
  // Redeem tiers ordered highest bonus first (r289 Pirate Jackie the Fruit rewards)
  redeemTiers: [
    { qty: 1000, xp: 320000, match: ["1000", "1,000"] },
    { qty: 100, xp: 28000, match: ["100"] },
    { qty: 25, xp: 6500, match: ["25"] },
    { qty: 10, xp: 2480, match: ["10"] },
    { qty: 1, xp: 240, match: ["1 ticket", "one", "1"] }
  ]
};

// Verified r289 Barbarian Outpost (35+) & Wilderness (52+) Agility Courses (LostCityRS/Content@289).
export var BARBARIAN_AGILITY = {
  label: "Barbarian Outpost Agility Course",
  level: 35,
  pipeId: 2287,
  pipeTile: new Tile(2552, 3560, 0),
  startTile: new Tile(2551, 3554, 0),
  bankTile: BANKS_2004.ardougneNorth.tile,
  bounds: { minX: 2528, maxX: 2556, minZ: 3541, maxZ: 3558 },
  stages: [
    { key: "swing", name: "Ropeswing", ids: [2282], action: "Swing-on", stand: new Tile(2551, 3554, 0), xp: 20 },
    { key: "log", name: "Log balance", ids: [2294], action: "Walk-across", stand: new Tile(2551, 3546, 0), xp: 12.5 },
    { key: "net", name: "Obstacle net", ids: [2284], action: "Climb-over", stand: new Tile(2538, 3546, 0), xp: 7.5 },
    { key: "ledge", name: "Balancing ledge", ids: [2302], action: "Walk-across", stand: new Tile(2536, 3547, 1), xp: 20 },
    { key: "wall", name: "Crumbling wall", ids: [1948], action: "Climb-over", stand: new Tile(2536, 3553, 0), xp: 12.5 }
  ]
};

export var WILDERNESS_AGILITY = {
  label: "Wilderness Agility Course",
  level: 52,
  gateTile: new Tile(2998, 3916, 0),
  gateIds: [2309, 2307, 2308],
  entryMs: 15000, // the ridge behind the gate is 13 tiles at one tile a tick
  entryFall: { minX: 3000, maxX: 3003, minZ: 3919, maxZ: 3927 }, // the wolf pit beside it
  startTile: new Tile(3004, 3937, 0),
  bankTile: BANKS_2004.edgeville.tile,
  bounds: { minX: 2987, maxX: 3009, minZ: 3930, maxZ: 3966 },
  stages: [
    { key: "pipe", name: "Obstacle pipe", ids: [2288], action: "Squeeze-through", stand: new Tile(3004, 3937, 0), xp: 12.5 },
    { key: "swing", name: "Ropeswing", ids: [2283], action: "Swing-on", stand: new Tile(3005, 3953, 0), xp: 20 },
    { key: "stones", name: "Stepping stone", ids: [2311], action: "Jump-from", stand: new Tile(3002, 3960, 0), xp: 20 },
    { key: "log", name: "Log balance", ids: [2297], action: "Walk-across", stand: new Tile(3002, 3945, 0), xp: 20 },
    { key: "rocks", name: "Rocks", ids: [2328], action: "Climb", stand: new Tile(2993, 3937, 0), xp: 0 }
  ]
};

// Verified Brimhaven Agility Arena corridor obstacle rules (r289 agilityarena.rs2 + telejumps.json).
// Darts are heavily penalized because failure drains Agility by 2; planks carry extra weight due to 2/3 broken boards.
export var BRIMHAVEN_OBSTACLE_RULES = [
  { key: "low_wall", ids: [3565], nameRe: /low wall/i, ops: ["Climb-over"], req: 1, cost: 1.0, xp: 8, farm: true },
  { key: "floor_spikes", ids: [3582], nameRe: /floor spikes|spikes/i, ops: ["Cross", "Jump-over"], req: 20, cost: 1.15, xp: 24, farm: true },
  { key: "pressure_pad", ids: [3576], nameRe: /pressure pad/i, ops: ["Cross", "Step-on", "Walk-on"], req: 20, cost: 1.2, xp: 26, farm: true },
  { key: "spinning_blades", ids: [3567, 3568, 3569], nameRe: /spinning blade/i, ops: ["Cross", "Pass"], req: 40, cost: 1.35, xp: 28, farm: true },
  { key: "log_balance", ids: [3553, 3557], nameRe: /log balance/i, ops: ["Walk-on", "Walk-across"], req: 1, cost: 1.55, xp: 12, farm: false },
  { key: "rope_balance", ids: [3551], nameRe: /balancing rope/i, ops: ["Walk-on", "Walk-across"], req: 1, cost: 1.7, xp: 10, farm: false },
  { key: "ledge", ids: [3561], nameRe: /balancing ledge|ledge/i, ops: ["Walk-across", "Walk-on"], req: 1, cost: 1.8, xp: 16, farm: false },
  { key: "rope_swing", ids: [3566], nameRe: /rope swing/i, ops: ["Swing-on"], req: 1, cost: 1.85, xp: 20, farm: false },
  { key: "monkey_bars", ids: [3564], nameRe: /monkey bars/i, ops: ["Swing-across", "Swing across"], req: 1, cost: 1.95, xp: 14, farm: false },
  { key: "hand_holds", ids: [3583], nameRe: /hand ?holds/i, ops: ["Climb-across"], req: 20, cost: 2.0, xp: 22, farm: false },
  { key: "pillar", ids: [3578], nameRe: /^pillar$/i, ops: ["Jump-on"], req: 1, cost: 2.1, xp: 18, farm: false },
  { key: "plank", ids: [3570, 3571, 3572, 3573], nameRe: /^plank$/i, ops: ["Walk-on", "Walk-across"], req: 1, cost: 3.4, xp: 6, farm: false },
  { key: "darts", ids: [3574, 3575], nameRe: /dart/i, ops: ["Cross", "Pass"], req: 40, cost: 8.5, xp: 30, farm: false }
];

// What the shops sell, by item: made from the one shop list in src/data/shops.js.
export { SHOP_OPTIONS } from "./shops.js";

// Free ground spawns verified in r289 itemspawns.json (zero quest requirements).
export var FREE_GROUND_SPAWNS = {
  1785: [
    { name: "Glassblowing pipe", tile: new Tile(2652, 3454, 0), label: "Glassblowing pipe north of Ardougne" }
  ],
  179: [
    { name: "Antipoison(1)", tile: new Tile(2467, 3177, 0), label: "Observatory antipoison spawn" }
  ],
  946: [
    { name: "Knife", tile: new Tile(2704, 3475, 0), label: "Seers' Village knife spawn" },
    { name: "Knife", tile: new Tile(2820, 3450, 0), label: "Catherby knife spawn" },
    { name: "Knife", tile: new Tile(2700, 3407, 0), label: "Knife spawn south of Seers' Village" },
    { name: "Knife", tile: new Tile(3224, 3202, 0), label: "Lumbridge knife spawn" }
  ],
  952: [
    { name: "Spade", tile: new Tile(2574, 3331, 0), label: "East Ardougne spade spawn" },
    { name: "Spade", tile: new Tile(3120, 3359, 0), label: "Draynor Manor spade spawn" },
    { name: "Spade", tile: new Tile(2981, 3369, 0), label: "Falador spade spawn" }
  ],
  1755: [
    { name: "Chisel", tile: new Tile(2683, 3318, 0), label: "East Ardougne chisel spawn" }
  ],
  2347: [
    { name: "Hammer", tile: new Tile(2684, 3318, 0), label: "East Ardougne hammer spawn" }
  ],
  231: [
    { name: "Snape grass", tile: new Tile(2907, 3295, 0), label: "Crafting Guild coast snape grass" },
    { name: "Snape grass", tile: new Tile(2917, 3274, 0), label: "Crafting Guild south snape grass" }
  ],
  1939: [
    { name: "Swamp tar", tile: new Tile(3179, 3190, 0), label: "Lumbridge Swamp tar" },
    { name: "Swamp tar", tile: new Tile(3171, 3191, 0), label: "Lumbridge Swamp tar 2" },
    { name: "Swamp tar", tile: new Tile(3183, 3180, 0), label: "Lumbridge Swamp tar 3" },
    { name: "Swamp tar", tile: new Tile(3173, 3178, 0), label: "Lumbridge Swamp tar 4" }
  ],
  1937: [
    { name: "Jug of water", tile: new Tile(2568, 3102, 0), label: "Yanille jug of water spawn" },
    { name: "Jug of water", tile: new Tile(3302, 3170, 0), label: "Al Kharid jug of water spawn" }
  ],
  1929: [
    { name: "Bucket of water", tile: new Tile(2820, 3452, 0), label: "Catherby bucket of water spawn" },
    { name: "Bucket of water", tile: new Tile(2823, 3449, 0), label: "Catherby bucket of water spawn 2" }
  ],
  1951: [
    { name: "Redberries", tile: new Tile(3271, 3366, 0), label: "Varrock south-east redberry bush" }
  ],
  2126: [
    { name: "Dwellberries", tile: new Tile(2638, 3479, 0), label: "McGrubor's Wood dwellberries" },
    { name: "Dwellberries", tile: new Tile(2667, 3494, 0), label: "McGrubor's Wood dwellberries 2" }
  ],
  2313: [
    { name: "Pie dish", tile: new Tile(2820, 3455, 0), label: "Catherby pie dish spawn" },
    { name: "Pie dish", tile: new Tile(3222, 3494, 0), label: "Varrock Palace pie dish spawn" }
  ],
  401: [
    { name: "Seaweed", tile: new Tile(2708, 3728, 0), label: "Rellekka shore seaweed" },
    { name: "Seaweed", tile: new Tile(2714, 3733, 0), label: "Rellekka shore seaweed 2" },
    { name: "Seaweed", tile: new Tile(2864, 3195, 0), label: "Karamja north shore seaweed" },
    { name: "Seaweed", tile: new Tile(2896, 3119, 0), label: "Karamja east shore seaweed" }
  ],
  1783: [
    { name: "Bucket of sand", tile: new Tile(2461, 3178, 0), label: "Observatory bucket of sand spawn" }
  ],
  960: [
    { name: "Plank", tile: new Tile(2552, 3574, 0), label: "Barbarian Outpost planks" },
    { name: "Plank", tile: new Tile(2554, 3574, 0), label: "Barbarian Outpost planks 2" },
    { name: "Plank", tile: new Tile(2556, 3573, 0), label: "Barbarian Outpost planks 3" },
    { name: "Plank", tile: new Tile(2553, 3575, 0), label: "Barbarian Outpost planks 4" }
  ],
  1059: [
    { name: "Leather gloves", tile: new Tile(3097, 3486, 0), label: "Edgeville leather gloves spawn" }
  ],
  1985: [
    { name: "Cheese", tile: new Tile(3084, 3261, 0), label: "Draynor cheese spawn" }
  ]
};

// Where bots fetch their own tools, from the shop list.
export var TOOL_VENDORS = {
  axe: shopsSelling([SHOPS.aemad, SHOPS.gulluck, SHOPS.bob], [1349, 1351, 1353]),
  pickaxe: shopsSelling([SHOPS.nurmof, SHOPS.arhein, SHOPS.aemad], [1265, 1267, 1269, 1271, 1273, 1275])
};

// Ordered best-to-worst Woodcutting Axe & Mining Pickaxe upgrade ladders (r289 exact IDs, level reqs & prices).
export var TOOL_TIER_CATALOG = {
  axe: [
    { id: 1359, name: "Rune axe", rank: 7, req: 41, atk: 40, shopCost: 0, hubEst: 18000 },
    { id: 1357, name: "Adamant axe", rank: 6, req: 31, atk: 30, shopCost: 0, hubEst: 4000 },
    { id: 1355, name: "Mithril axe", rank: 5, req: 21, atk: 20, shopCost: 0, hubEst: 1500 },
    { id: 1361, name: "Black axe", rank: 4, req: 6, atk: 10, shopCost: 0, hubEst: 1200 },
    { id: 1353, name: "Steel axe", rank: 3, req: 6, atk: 5, shopCost: 220, hubEst: 500 },
    { id: 1349, name: "Iron axe", rank: 2, req: 1, atk: 1, shopCost: 75, hubEst: 200 },
    { id: 1351, name: "Bronze axe", rank: 1, req: 1, atk: 1, shopCost: 25, hubEst: 60 }
  ],
  pickaxe: [
    { id: 1275, name: "Rune pickaxe", rank: 6, req: 41, atk: 40, shopCost: 32500, hubEst: 32500 },
    { id: 1271, name: "Adamant pickaxe", rank: 5, req: 31, atk: 30, shopCost: 3300, hubEst: 3800 },
    { id: 1273, name: "Mithril pickaxe", rank: 4, req: 21, atk: 20, shopCost: 1350, hubEst: 1800 },
    { id: 1269, name: "Steel pickaxe", rank: 3, req: 6, atk: 5, shopCost: 520, hubEst: 750 },
    { id: 1267, name: "Iron pickaxe", rank: 2, req: 1, atk: 1, shopCost: 150, hubEst: 250 },
    { id: 1265, name: "Bronze pickaxe", rank: 1, req: 1, atk: 1, shopCost: 25, hubEst: 60 }
  ]
};

export var FISHING_GEAR_EST_COST = {
  "small fishing net": 10,
  "big fishing net": 25,
  "fishing rod": 10,
  "fly fishing rod": 10,
  "harpoon": 10,
  "lobster pot": 30,
  "feather": 600,
  "fishing bait": 400
};

export var FISHING_GEAR_IDS = {
  "small fishing net": 303, "big fishing net": 305, "fishing rod": 307, "fly fishing rod": 309,
  "harpoon": 311, "fishing bait": 313, "feather": 314, "lobster pot": 301
};

export var FISHING_VENDORS = shopsSelling([SHOPS.harry, SHOPS.roachey, SHOPS.gerrant, SHOPS.shantay], Object.values(FISHING_GEAR_IDS));

export var GNOME_MAGIC_TREES = {
  bankTile: BANKS_2004.gnomeSouth.tile,
  gateId: 190,
  gateTile: new Tile(2459, 3383, 0),
  stands: [
    { id: "west", label: "west magics (terrorbirds)", tile: new Tile(2372, 3425, 0) },
    { id: "bank", label: "south-bank magics", tile: new Tile(2433, 3410, 0) },
    { id: "east", label: "east magics (agility)", tile: new Tile(2491, 3413, 0) }
  ]
};

export var GATHER_SOURCES = {
  1511: {
    kind: "woodcutting", level: 1, treeNames: ["Tree"], tile: new Tile(2724, 3474, 0), bankTile: TRADING_HUB_TILE, label: "Trees (Seers)",
    altSpots: [
      { tile: new Tile(2724, 3474, 0), bankTile: TRADING_HUB_TILE, label: "Trees (Seers)" },
      { tile: new Tile(2441, 3419, 0), bankTile: BANKS_2004.gnomeSouth.tile, label: "Trees (Gnome Stronghold)", route: "alternative" },
      { tile: new Tile(2574, 3102, 0), bankTile: BANKS_2004.yanille.tile, label: "Trees (Yanille)", route: "alternative" },
      { tile: new Tile(3166, 3417, 0), bankTile: BANKS_2004.varrockWest.tile, label: "Trees (Varrock West)" },
      { tile: new Tile(3098, 3242, 0), bankTile: BANKS_2004.draynor.tile, label: "Trees (Draynor)" },
      { tile: new Tile(2960, 3238, 0), bankTile: BANKS_2004.faladorEast.tile, label: "Trees (Rimmington)", route: "alternative" }
    ]
  },
  1521: {
    kind: "woodcutting", level: 15, treeNames: ["Oak"], tile: new Tile(2721, 3483, 0), bankTile: TRADING_HUB_TILE, label: "Oaks (Seers)",
    altSpots: [
      { tile: new Tile(2721, 3483, 0), bankTile: TRADING_HUB_TILE, label: "Oaks (Seers)" },
      { tile: new Tile(2439, 3427, 0), bankTile: BANKS_2004.gnomeSouth.tile, label: "Oaks (Gnome Stronghold)", route: "alternative" },
      { tile: new Tile(2582, 3104, 0), bankTile: BANKS_2004.yanille.tile, label: "Oaks (Yanille)", route: "alternative" },
      { tile: new Tile(3105, 3245, 0), bankTile: BANKS_2004.draynor.tile, label: "Oaks (Draynor)" },
      { tile: new Tile(3275, 3432, 0), bankTile: BANKS_2004.varrockEast.tile, label: "Oaks (Varrock East)" },
      { tile: new Tile(2976, 3290, 0), bankTile: BANKS_2004.faladorWest.tile, label: "Oaks (South Falador)", preferAlt: true }
    ]
  },
  1519: {
    kind: "woodcutting", level: 30, treeNames: ["Willow"], tile: new Tile(2711, 3500, 0), bankTile: TRADING_HUB_TILE, label: "Willows (Seers)",
    altSpots: [
      { tile: new Tile(2711, 3500, 0), bankTile: TRADING_HUB_TILE, label: "Willows (Seers)" },
      { tile: new Tile(2386, 3428, 0), bankTile: BANKS_2004.gnomeSouth.tile, label: "Willows (Gnome Stronghold)", route: "alternative" },
      { tile: new Tile(3087, 3234, 0), bankTile: BANKS_2004.draynor.tile, label: "Willows (Draynor)" },
      { tile: new Tile(3233, 3241, 0), bankTile: BANKS_2004.draynor.tile, label: "Willows (Lumbridge Castle)" },
      { tile: new Tile(3221, 3290, 0), bankTile: BANKS_2004.draynor.tile, label: "Willows (Lumbridge Farmer)" },
      { tile: new Tile(2971, 3194, 0), bankTile: BANKS_2004.faladorEast.tile, label: "Willows (Rimmington)", route: "alternative" }
    ]
  },
  1517: {
    kind: "woodcutting", level: 45, treeNames: ["Maple tree"], tile: new Tile(2728, 3501, 0), bankTile: TRADING_HUB_TILE, label: "Maples (Seers)",
    altSpots: [
      { tile: new Tile(2728, 3501, 0), bankTile: TRADING_HUB_TILE, label: "Maples (Seers)" },
      { tile: new Tile(2731, 3555, 0), bankTile: TRADING_HUB_TILE, label: "Maples (Sinclair Mansion)", route: "alternative" }
    ]
  },
  1515: {
    kind: "woodcutting", level: 60, treeNames: ["Yew"], tile: new Tile(2708, 3462, 0), bankTile: TRADING_HUB_TILE, label: "Yews (Seers Cemetery)",
    altSpots: [
      { tile: new Tile(2708, 3462, 0), bankTile: TRADING_HUB_TILE, label: "Yews (Seers Cemetery)" },
      { tile: new Tile(2433, 3433, 0), bankTile: BANKS_2004.gnomeSouth.tile, label: "Yews (Gnome Stronghold)", route: "alternative" },
      { tile: new Tile(2935, 3233, 0), bankTile: BANKS_2004.faladorEast.tile, label: "Yews (Melzar's Maze)", route: "alternative" },
      { tile: new Tile(3087, 3470, 0), bankTile: BANKS_2004.edgeville.tile, label: "Yews (Edgeville)" },
      { tile: new Tile(3214, 3502, 0), bankTile: BANKS_2004.varrockWest.tile, label: "Yews (Varrock Palace)" }
    ]
  },
  1777: {
    kind: "flax_spin", level: 10, skill: "crafting", flaxTile: new Tile(2742, 3444, 0), wheelTile: new Tile(2711, 3471, 1), bankTile: TRADING_HUB_TILE, label: "Flax -> Bow string (Seers)",
    altSpots: [
      { tile: new Tile(2742, 3444, 0), flaxTile: new Tile(2742, 3444, 0), wheelTile: new Tile(2711, 3471, 1), bankTile: TRADING_HUB_TILE, label: "Flax -> Bow string (Seers)" },
      { tile: new Tile(2480, 3395, 0), flaxTile: new Tile(2480, 3395, 0), wheelTile: new Tile(2487, 3409, 1), bankTile: BANKS_2004.gnomeSouth.tile, label: "Flax -> Bow string (Gnome Stronghold)", route: "alternative" }
    ]
  },
  335: {
    kind: "fishing", level: 20, action: "Lure", pairAction: "Bait", spotNames: ["Fishing spot"], gear: ["Fly fishing rod", "Feather"],
    tile: new Tile(2716, 3532, 0), bankTile: TRADING_HUB_TILE, label: "Fly fishing (Seers' North River)",
    altSpots: [
      { tile: new Tile(2716, 3532, 0), bankTile: TRADING_HUB_TILE, label: "Fly fishing (Seers' North River)" },
      { tile: new Tile(2390, 3423, 0), bankTile: BANKS_2004.grandTree.tile, label: "Fly fishing (Gnome Stronghold)", preferAlt: true },
      { tile: new Tile(3104, 3430, 0), bankTile: BANKS_2004.edgeville.tile, label: "Fly fishing (Barbarian Village)" },
      { tile: new Tile(3241, 3246, 0), bankTile: BANKS_2004.draynor.tile, label: "Fly fishing (Lumbridge River)", route: "alternative" },
      { tile: new Tile(2841, 2970, 0), bankTile: BANKS_2004.shiloVillage.tile, reqQuest: "shilo village", label: "Fly fishing (Shilo Village)", preferAlt: true }
    ]
  },
  331: {
    kind: "fishing", level: 30, action: "Lure", pairAction: "Bait", spotNames: ["Fishing spot"], gear: ["Fly fishing rod", "Feather"],
    tile: new Tile(2716, 3532, 0), bankTile: TRADING_HUB_TILE, label: "Fly fishing (Seers' North River)",
    altSpots: [
      { tile: new Tile(2716, 3532, 0), bankTile: TRADING_HUB_TILE, label: "Fly fishing (Seers' North River)" },
      { tile: new Tile(2390, 3423, 0), bankTile: BANKS_2004.grandTree.tile, label: "Fly fishing (Gnome Stronghold)", preferAlt: true },
      { tile: new Tile(3104, 3430, 0), bankTile: BANKS_2004.edgeville.tile, label: "Fly fishing (Barbarian Village)" },
      { tile: new Tile(3241, 3246, 0), bankTile: BANKS_2004.draynor.tile, label: "Fly fishing (Lumbridge River)", route: "alternative" },
      { tile: new Tile(2841, 2970, 0), bankTile: BANKS_2004.shiloVillage.tile, reqQuest: "shilo village", label: "Fly fishing (Shilo Village)", preferAlt: true }
    ]
  },
  317: {
    kind: "fishing", level: 1, action: "Net", pairAction: "Bait", spotNames: ["Fishing spot"], gear: ["Small fishing net"],
    tile: new Tile(2836, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Shrimps (Catherby)",
    altSpots: [
      { tile: new Tile(2836, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Shrimps (Catherby)" },
      { tile: new Tile(2639, 3697, 0), bankTile: TRADING_HUB_TILE, label: "Shrimps (Rellekka Docks)", route: "alternative" },
      { tile: new Tile(3086, 3231, 0), bankTile: BANKS_2004.draynor.tile, label: "Shrimps (Draynor)" },
      { tile: new Tile(3267, 3148, 0), bankTile: BANKS_2004.alKharid.tile, label: "Shrimps (Al Kharid)" }
    ]
  },
  315: {
    kind: "fishing", level: 1, cookLevel: 1, cookAfterCatch: true, rawId: 317,
    action: "Net", pairAction: "Bait", spotNames: ["Fishing spot"], gear: ["Small fishing net"],
    tile: new Tile(2836, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Shrimps -> Cook (Catherby)",
    altSpots: [
      { tile: new Tile(2836, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Shrimps -> Cook (Catherby)" },
      { tile: new Tile(2639, 3697, 0), bankTile: TRADING_HUB_TILE, label: "Shrimps -> Cook (Rellekka Docks)", route: "alternative" },
      { tile: new Tile(3086, 3231, 0), bankTile: BANKS_2004.draynor.tile, label: "Shrimps -> Cook (Draynor)" },
      { tile: new Tile(3267, 3148, 0), bankTile: BANKS_2004.alKharid.tile, label: "Shrimps -> Cook (Al Kharid)" }
    ]
  },
  333: {
    kind: "fishing", level: 20, cookLevel: 15, cookAfterCatch: true, rawId: 335,
    action: "Lure", pairAction: "Bait", spotNames: ["Fishing spot"], gear: ["Fly fishing rod", "Feather"],
    tile: new Tile(2716, 3532, 0), bankTile: TRADING_HUB_TILE, label: "Trout -> Cook (Seers' North River)",
    altSpots: [
      { tile: new Tile(2716, 3532, 0), bankTile: TRADING_HUB_TILE, label: "Trout -> Cook (Seers' North River)" },
      { tile: new Tile(3104, 3430, 0), bankTile: BANKS_2004.edgeville.tile, label: "Trout -> Cook (Barbarian Village)" },
      { tile: new Tile(3241, 3246, 0), bankTile: BANKS_2004.draynor.tile, label: "Trout -> Cook (Lumbridge River)", route: "alternative" }
    ]
  },
  329: {
    kind: "fishing", level: 30, cookLevel: 25, cookAfterCatch: true, rawId: 331,
    action: "Lure", pairAction: "Bait", spotNames: ["Fishing spot"], gear: ["Fly fishing rod", "Feather"],
    tile: new Tile(2716, 3532, 0), bankTile: TRADING_HUB_TILE, label: "Salmon -> Cook (Seers' North River)",
    altSpots: [
      { tile: new Tile(2716, 3532, 0), bankTile: TRADING_HUB_TILE, label: "Salmon -> Cook (Seers' North River)" },
      { tile: new Tile(2390, 3423, 0), bankTile: BANKS_2004.grandTree.tile, label: "Salmon -> Cook (Gnome Stronghold)", preferAlt: true },
      { tile: new Tile(3104, 3430, 0), bankTile: BANKS_2004.edgeville.tile, label: "Salmon -> Cook (Barbarian Village)" },
      { tile: new Tile(3241, 3246, 0), bankTile: BANKS_2004.draynor.tile, label: "Salmon -> Cook (Lumbridge River)", route: "alternative" }
    ]
  },
  359: {
    kind: "fishing", level: 35, action: "Harpoon", pairAction: "Cage", spotNames: ["Fishing spot"], gear: ["Harpoon"],
    tile: new Tile(2845, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Tuna (Catherby)",
    altSpots: [
      { tile: new Tile(2845, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Tuna (Catherby)" },
      { tile: new Tile(2604, 3420, 0), bankTile: BANKS_2004.fishingGuild.tile, reqSkill: { skill: "fishing", level: 68 }, label: "Tuna (Fishing Guild)", preferAlt: true },
      { tile: new Tile(2639, 3697, 0), bankTile: TRADING_HUB_TILE, label: "Tuna (Rellekka Docks)", route: "alternative" }
    ]
  },
  361: {
    kind: "fishing", level: 35, cookLevel: 30, cookAfterCatch: true, rawId: 359, action: "Harpoon", pairAction: "Cage", spotNames: ["Fishing spot"], gear: ["Harpoon"],
    tile: new Tile(2845, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Tuna -> Cook (Catherby)",
    altSpots: [
      { tile: new Tile(2845, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Tuna -> Cook (Catherby)" },
      { tile: new Tile(2604, 3420, 0), bankTile: BANKS_2004.fishingGuild.tile, reqSkill: { skill: "fishing", level: 68 }, label: "Tuna -> Cook (Fishing Guild)", preferAlt: true }
    ]
  },
  363: {
    kind: "fishing", level: 46, action: "Net", pairAction: "Harpoon", spotNames: ["Fishing spot"], gear: ["Big fishing net"],
    tile: new Tile(2845, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Bass (Catherby)",
    altSpots: [
      { tile: new Tile(2845, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Bass (Catherby)" },
      { tile: new Tile(2604, 3420, 0), bankTile: BANKS_2004.fishingGuild.tile, reqSkill: { skill: "fishing", level: 68 }, label: "Bass (Fishing Guild)", preferAlt: true },
      { tile: new Tile(2639, 3697, 0), bankTile: TRADING_HUB_TILE, label: "Bass (Rellekka Docks)", route: "alternative" }
    ]
  },
  365: {
    kind: "fishing", level: 46, cookLevel: 43, cookAfterCatch: true, rawId: 363, action: "Net", pairAction: "Harpoon", spotNames: ["Fishing spot"], gear: ["Big fishing net"],
    tile: new Tile(2845, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Bass -> Cook (Catherby)",
    altSpots: [
      { tile: new Tile(2845, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Bass -> Cook (Catherby)" },
      { tile: new Tile(2604, 3420, 0), bankTile: BANKS_2004.fishingGuild.tile, reqSkill: { skill: "fishing", level: 68 }, label: "Bass -> Cook (Fishing Guild)", preferAlt: true }
    ]
  },
  377: {
    kind: "fishing", level: 40, action: "Cage", pairAction: "Harpoon", spotNames: ["Fishing spot"], gear: ["Lobster pot"],
    tile: new Tile(2845, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Lobsters (Catherby)",
    altSpots: [
      { tile: new Tile(2845, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Lobsters (Catherby)" },
      { tile: new Tile(2604, 3420, 0), bankTile: BANKS_2004.fishingGuild.tile, reqSkill: { skill: "fishing", level: 68 }, label: "Lobsters (Fishing Guild)", preferAlt: true },
      { tile: new Tile(2639, 3697, 0), bankTile: TRADING_HUB_TILE, label: "Lobsters (Rellekka Docks)", route: "alternative" }
    ]
  },
  371: {
    kind: "fishing", level: 50, action: "Harpoon", pairAction: "Cage", spotNames: ["Fishing spot"], gear: ["Harpoon"],
    tile: new Tile(2845, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Swordfish (Catherby)",
    altSpots: [
      { tile: new Tile(2845, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Swordfish (Catherby)" },
      { tile: new Tile(2604, 3420, 0), bankTile: BANKS_2004.fishingGuild.tile, reqSkill: { skill: "fishing", level: 68 }, label: "Swordfish (Fishing Guild)", preferAlt: true },
      { tile: new Tile(2639, 3697, 0), bankTile: TRADING_HUB_TILE, label: "Swordfish (Rellekka Docks)", route: "alternative" }
    ]
  },
  373: {
    kind: "fishing", level: 50, cookLevel: 45, cookAfterCatch: true, rawId: 371, action: "Harpoon", pairAction: "Cage", spotNames: ["Fishing spot"], gear: ["Harpoon"],
    tile: new Tile(2845, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Swordfish -> Cook (Catherby)",
    altSpots: [
      { tile: new Tile(2845, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Swordfish -> Cook (Catherby)" },
      { tile: new Tile(2604, 3420, 0), bankTile: BANKS_2004.fishingGuild.tile, reqSkill: { skill: "fishing", level: 68 }, label: "Swordfish -> Cook (Fishing Guild)", preferAlt: true }
    ]
  },
  379: {
    kind: "fishing", level: 40, cookLevel: 40, cookAfterCatch: true, rawId: 377, action: "Cage", pairAction: "Harpoon", spotNames: ["Fishing spot"], gear: ["Lobster pot"],
    tile: new Tile(2845, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Lobsters -> Cook (Catherby)",
    altSpots: [
      { tile: new Tile(2845, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Lobsters -> Cook (Catherby)" },
      { tile: new Tile(2604, 3420, 0), bankTile: BANKS_2004.fishingGuild.tile, reqSkill: { skill: "fishing", level: 68 }, label: "Lobsters -> Cook (Fishing Guild)", preferAlt: true }
    ]
  },
  385: {
    kind: "fishing", level: 76, cookLevel: 80, cookAfterCatch: true, rawId: 383, action: "Harpoon", pairAction: "Net", spotNames: ["Fishing spot"], gear: ["Harpoon"],
    tile: new Tile(2845, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Sharks -> Cook (Catherby)",
    altSpots: [
      { tile: new Tile(2845, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Sharks -> Cook (Catherby)" },
      { tile: new Tile(2604, 3420, 0), bankTile: BANKS_2004.fishingGuild.tile, reqSkill: { skill: "fishing", level: 68 }, label: "Sharks -> Cook (Fishing Guild)", preferAlt: true }
    ]
  },
  1513: {
    kind: "woodcutting", level: 75, treeNames: ["Magic tree"],
    tile: GNOME_MAGIC_TREES.stands[1].tile,
    bankTile: GNOME_MAGIC_TREES.bankTile,
    label: "Magic trees (Gnome Stronghold)",
    altSpots: GNOME_MAGIC_TREES.stands.map((s) => ({
      tile: s.tile, bankTile: GNOME_MAGIC_TREES.bankTile, label: `Magic trees (Gnome ${s.label})`
    }))
  },
  383: {
    kind: "fishing", level: 76, action: "Harpoon", pairAction: "Net", spotNames: ["Fishing spot"], gear: ["Harpoon"],
    tile: new Tile(2845, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Sharks (Catherby)",
    altSpots: [
      { tile: new Tile(2845, 3431, 0), bankTile: BANKS_2004.catherby.tile, label: "Sharks (Catherby)" },
      { tile: new Tile(2604, 3420, 0), bankTile: BANKS_2004.fishingGuild.tile, reqSkill: { skill: "fishing", level: 68 }, label: "Sharks (Fishing Guild)", preferAlt: true },
      { tile: new Tile(2639, 3697, 0), bankTile: TRADING_HUB_TILE, label: "Sharks (Rellekka Docks)", route: "alternative" }
    ]
  },
  434: {
    kind: "mining", level: 1, rockType: "clay", tile: new Tile(2630, 3143, 0), bankTile: BANKS_2004.yanille.tile, label: "Clay (Fight Arena Mine)",
    altSpots: [
      { tile: new Tile(2630, 3143, 0), bankTile: BANKS_2004.yanille.tile, label: "Clay (Fight Arena Mine)" },
      { tile: new Tile(3181, 3373, 0), bankTile: BANKS_2004.varrockWest.tile, label: "Clay (Varrock West Mine)" },
      { tile: new Tile(2986, 3240, 0), bankTile: BANKS_2004.faladorEast.tile, label: "Clay (Rimmington Mine)" }
    ]
  },
  442: {
    kind: "mining", level: 20, rockType: "silver", tile: new Tile(3177, 3367, 0), bankTile: BANKS_2004.varrockWest.tile, label: "Silver ore (Varrock West Mine)",
    altSpots: [
      { tile: new Tile(3177, 3367, 0), bankTile: BANKS_2004.varrockWest.tile, label: "Silver ore (Varrock West Mine)" },
      { tile: new Tile(3294, 3301, 0), bankTile: BANKS_2004.alKharid.tile, minCombat: 29, label: "Silver ore (Al Kharid Mine)" }
    ]
  },
  436: {
    kind: "mining", level: 1, rockType: "copper", tile: new Tile(2631, 3146, 0), bankTile: BANKS_2004.yanille.tile, label: "Copper ore (Fight Arena Mine)",
    altSpots: [
      { tile: new Tile(2631, 3146, 0), bankTile: BANKS_2004.yanille.tile, label: "Copper ore (Fight Arena Mine)", preferAlt: true },
      { tile: new Tile(3285, 3366, 0), bankTile: BANKS_2004.varrockEast.tile, label: "Copper ore (Varrock East Mine)" },
      { tile: new Tile(2978, 3247, 0), bankTile: BANKS_2004.faladorEast.tile, label: "Copper ore (Rimmington Mine)" },
      { tile: new Tile(3299, 3313, 0), bankTile: BANKS_2004.alKharid.tile, minCombat: 29, label: "Copper ore (Al Kharid Mine)" }
    ]
  },
  438: {
    kind: "mining", level: 1, rockType: "tin", tile: new Tile(2631, 3146, 0), bankTile: BANKS_2004.yanille.tile, label: "Tin ore (Fight Arena Mine)",
    altSpots: [
      { tile: new Tile(2631, 3146, 0), bankTile: BANKS_2004.yanille.tile, label: "Tin ore (Fight Arena Mine)", preferAlt: true },
      { tile: new Tile(3285, 3366, 0), bankTile: BANKS_2004.varrockEast.tile, label: "Tin ore (Varrock East Mine)" },
      { tile: new Tile(2984, 3238, 0), bankTile: BANKS_2004.faladorEast.tile, label: "Tin ore (Rimmington Mine)" },
      { tile: new Tile(3299, 3313, 0), bankTile: BANKS_2004.alKharid.tile, minCombat: 29, label: "Tin ore (Al Kharid Mine)" }
    ]
  },
  440: {
    kind: "mining", level: 15, rockType: "iron", tile: new Tile(2712, 3330, 0), bankTile: BANKS_2004.ardougneSouth.tile, label: "Iron ore (Ardougne East)",
    altSpots: [
      { tile: new Tile(2712, 3330, 0), bankTile: BANKS_2004.ardougneSouth.tile, label: "Iron ore (Ardougne East)" },
      { tile: new Tile(2694, 3331, 0), bankTile: BANKS_2004.ardougneSouth.tile, label: "Iron ore (Legends Guild West)" },
      { tile: new Tile(2631, 3146, 0), bankTile: BANKS_2004.yanille.tile, label: "Iron ore (Fight Arena Mine)", preferAlt: true },
      { tile: new Tile(2597, 3233, 0), bankTile: BANKS_2004.ardougneSouth.tile, label: "Iron ore (Ardougne Monastery)", preferAlt: true },
      { tile: new Tile(3175, 3367, 0), bankTile: BANKS_2004.varrockWest.tile, label: "Iron ore (Varrock South-West Mine)", route: "alternative" },
      { tile: new Tile(3285, 3366, 0), bankTile: BANKS_2004.varrockEast.tile, label: "Iron ore (Varrock East Mine)" },
      { tile: new Tile(2978, 3247, 0), bankTile: BANKS_2004.faladorEast.tile, label: "Iron ore (Rimmington Mine)", preferAlt: true },
      { tile: new Tile(3299, 3299, 0), bankTile: BANKS_2004.alKharid.tile, minCombat: 29, label: "Iron ore (Al Kharid Mine)" },
      { tile: new Tile(3040, 9775, 0), bankTile: BANKS_2004.faladorEast.tile, minCombat: 65, label: "Iron ore (Dwarven Mine)" }
    ]
  },
  453: {
    kind: "mining", level: 30, rockType: "coal",
    tile: new Tile(2701, 3332, 0), bankTile: BANKS_2004.ardougneSouth.tile, label: "Coal (Ardougne East)",
    altSpots: [
      { tile: new Tile(2701, 3332, 0), bankTile: BANKS_2004.ardougneSouth.tile, label: "Coal (Ardougne East)" },
      { tile: new Tile(2597, 3233, 0), bankTile: BANKS_2004.ardougneSouth.tile, label: "Coal (Ardougne Monastery)", preferAlt: true },
      { tile: new Tile(2582, 3481, 0), bankTile: TRADING_HUB_TILE, minCombat: 55, label: "Coal (Coal Trucks)", preferAlt: true },
      { tile: new Tile(3235, 3163, 0), bankTile: BANKS_2004.draynor.tile, label: "Coal (Lumbridge Swamp)", route: "alternative" },
      { tile: new Tile(3086, 3431, 0), bankTile: BANKS_2004.edgeville.tile, label: "Coal (Barbarian Village)" },
      { tile: new Tile(3025, 9735, 0), bankTile: BANKS_2004.faladorEast.tile, reqSkill: { skill: "mining", level: 60 }, label: "Coal (Mining Guild)" },
      { tile: new Tile(3041, 9762, 0), bankTile: BANKS_2004.faladorEast.tile, minCombat: 65, label: "Coal (Dwarven Mine)" }
    ]
  },
  444: {
    kind: "mining", level: 40, rockType: "gold",
    tile: new Tile(2976, 3234, 0), bankTile: BANKS_2004.faladorEast.tile, label: "Gold ore (Rimmington)",
    altSpots: [
      { tile: new Tile(2976, 3234, 0), bankTile: BANKS_2004.faladorEast.tile, label: "Gold ore (Rimmington)" },
      { tile: new Tile(3294, 3288, 0), bankTile: BANKS_2004.alKharid.tile, minCombat: 29, label: "Gold ore (Al Kharid Mine)" },
      { tile: new Tile(2733, 3224, 0), bankTile: BANKS_2004.ardougneSouth.tile, label: "Gold ore (North Brimhaven)", preferAlt: true }
    ]
  },
  447: {
    kind: "mining", level: 55, rockType: "mithril",
    tile: new Tile(3040, 9736, 0), bankTile: BANKS_2004.faladorEast.tile, reqSkill: { skill: "mining", level: 60 }, label: "Mithril ore (Mining Guild)",
    altSpots: [
      { tile: new Tile(3040, 9736, 0), bankTile: BANKS_2004.faladorEast.tile, reqSkill: { skill: "mining", level: 60 }, label: "Mithril ore (Mining Guild)", preferAlt: true },
      { tile: new Tile(3034, 9768, 0), bankTile: BANKS_2004.faladorEast.tile, minCombat: 65, label: "Mithril ore (Dwarven Mine)" },
      { tile: new Tile(3302, 3304, 0), bankTile: BANKS_2004.alKharid.tile, minCombat: 29, label: "Mithril ore (Al Kharid Mine)" },
      { tile: new Tile(3229, 3148, 0), bankTile: BANKS_2004.draynor.tile, label: "Mithril ore (Lumbridge Swamp)" }
    ]
  },
  449: {
    kind: "mining", level: 70, rockType: "adamant",
    tile: new Tile(3043, 9740, 0), bankTile: BANKS_2004.faladorEast.tile, reqSkill: { skill: "mining", level: 60 }, label: "Adamantite ore (Mining Guild)",
    altSpots: [
      { tile: new Tile(3043, 9740, 0), bankTile: BANKS_2004.faladorEast.tile, reqSkill: { skill: "mining", level: 60 }, label: "Adamantite ore (Mining Guild)", preferAlt: true },
      { tile: new Tile(3299, 3315, 0), bankTile: BANKS_2004.alKharid.tile, minCombat: 29, label: "Adamantite ore (Al Kharid Mine)" },
      { tile: new Tile(3229, 3146, 0), bankTile: BANKS_2004.draynor.tile, label: "Adamantite ore (Lumbridge Swamp)" }
    ]
  },
  451: {
    kind: "mining", level: 85, rockType: "runite",
    tile: new Tile(2936, 9884, 0), bankTile: BANKS_2004.faladorWest.tile, reqQuest: "heroes' quest", label: "Runite ore (Heroes' Guild)",
    altSpots: [
      { tile: new Tile(2936, 9884, 0), bankTile: BANKS_2004.faladorWest.tile, reqQuest: "heroes' quest", label: "Runite ore (Heroes' Guild)" }
    ]
  }
};

export var GATHER_SKILL = { woodcutting: "woodcutting", fishing: "fishing", mining: "mining", flax_spin: "crafting" };

// Who to pickpocket for coins. Odds and damage are the server's: the chance runs from odds[0] to odds[1] out of 256
// between Thieving 1 and 99, and a failed try costs `hurt` hitpoints and 8 ticks.
export var COIN_TARGETS = [
  { level: 1, npcs: ["Man", "Woman"], gp: 3, hurt: 1, odds: [180, 240], spots: [
    { tile: new Tile(3220, 3219, 0), label: "Lumbridge Men" },
    { tile: new Tile(3092, 3510, 0), label: "Edgeville Men" },
    { tile: new Tile(3293, 3205, 0), label: "Al Kharid Men" },
    { tile: new Tile(2690, 3490, 0), label: "Seers Men" },
    { tile: new Tile(2621, 3293, 0), label: "Ardougne Men" }
  ] },
  { level: 10, npcs: ["Farmer"], gp: 9, hurt: 1, odds: [150, 240], spots: [
    { tile: new Tile(3230, 3298, 0), label: "Lumbridge Farmers" },
    { tile: new Tile(2647, 3364, 0), label: "Ardougne Farmers" }
  ] },
  { level: 25, npcs: ["Warrior woman", "Al-Kharid warrior"], gp: 18, hurt: 2, odds: [100, 240], spots: [
    { tile: new Tile(3293, 3171, 0), label: "Al Kharid Warriors" },
    { tile: new Tile(2631, 3297, 0), label: "Ardougne Warriors" }
  ] },
  { level: 40, npcs: ["Guard"], gp: 30, hurt: 2, odds: [50, 240], spots: [
    { tile: new Tile(3271, 3428, 0), label: "Varrock East Guards" },
    { tile: new Tile(3211, 3463, 0), label: "Varrock Palace Guards" },
    { tile: new Tile(2963, 3385, 0), label: "Falador Guards" },
    { tile: new Tile(2658, 3306, 0), label: "Ardougne Guards" }
  ] },
  { level: 55, npcs: ["Knight of Ardougne"], gp: 50, hurt: 3, odds: [50, 240], spots: [
    { tile: new Tile(2654, 3303, 0), label: "Ardougne Knights" }
  ] },
  { level: 70, npcs: ["Paladin"], gp: 80, hurt: 3, odds: [30, 140], spots: [
    { tile: new Tile(2578, 3293, 1), label: "Ardougne Castle Paladins" }
  ] },
  { level: 80, npcs: ["Hero"], gp: 200, hurt: 4, odds: [20, 110], spots: [
    { tile: new Tile(2654, 3308, 0), label: "Ardougne Heroes" }
  ] }
];

// Free drinks east of White Wolf Mountain: a cup of tea heals 3 and the stall refills after 16 ticks.
export var TEA_STALL = { stand: new Tile(3268, 3412, 0), tile: new Tile(3269, 3410, 0), teaId: 1978, emptyCupId: 1980 };

// Side-aware Thieving training ladder (1 -> 99):
//   West side: Men (1-4) -> Ardougne Baker's stall (5-24, banks free food) -> Warriors (25-39) -> Guards (40-54) -> Knights (55-69) -> Paladins (70-79) -> Heroes (80-99)
//   East side: Men (1-4) -> Varrock Tea stall (5-24) -> Al Kharid Warriors (25-39) -> Falador Guards (40-54)
export var THIEVING_TRAINING_LADDER = [
  { level: 80, nextLvl: 99, kind: "pickpocket", npc: "Hero", tile: new Tile(2654, 3308, 0), bankTile: BANKS_2004.ardougneSouth.tile, food: true, hurt: 4, label: "Ardougne Heroes" },
  { level: 70, nextLvl: 80, kind: "pickpocket", npc: "Paladin", tile: new Tile(2578, 3293, 1), bankTile: BANKS_2004.ardougneSouth.tile, food: true, hurt: 3, label: "Ardougne Castle Paladins" },
  { level: 55, nextLvl: 70, kind: "pickpocket", npc: "Knight of Ardougne", tile: new Tile(2654, 3308, 0), bankTile: BANKS_2004.ardougneSouth.tile, food: true, hurt: 3, label: "Ardougne Knights" },
  { level: 40, nextLvl: 55, kind: "pickpocket", npc: "Guard", tile: new Tile(2656, 3305, 0), bankTile: BANKS_2004.ardougneSouth.tile, food: true, hurt: 2, label: "Ardougne Guards" },
  { level: 40, nextLvl: 55, kind: "pickpocket", npc: "Guard", tile: new Tile(2962, 3387, 0), bankTile: BANKS_2004.faladorWest.tile, food: true, hurt: 2, label: "Falador Guards" },
  { level: 25, nextLvl: 40, kind: "pickpocket", npc: "Warrior woman", tile: new Tile(2631, 3297, 0), bankTile: BANKS_2004.ardougneSouth.tile, food: true, hurt: 2, label: "Ardougne Warriors" },
  { level: 25, nextLvl: 40, kind: "pickpocket", npc: "Al-Kharid warrior", tile: new Tile(3293, 3174, 0), bankTile: BANKS_2004.alKharid.tile, food: true, hurt: 2, label: "Al Kharid Warriors" },
  { level: 5, nextLvl: 25, kind: "cake_stall", tile: new Tile(2667, 3310, 0), bankTile: BANKS_2004.ardougneSouth.tile, food: false, hurt: 1, label: "Ardougne Baker's stall" },
  { level: 5, nextLvl: 25, kind: "tea_stall", stallName: "Tea stall", ops: ["Steal-from", "Steal from"], stand: new Tile(3268, 3412, 0), tile: new Tile(3269, 3412, 0), bankTile: BANKS_2004.varrockEast.tile, food: false, hurt: 1, label: "Varrock Tea stall" },
  { level: 1, nextLvl: 5, kind: "pickpocket", npc: "Man", tile: new Tile(2713, 3480, 0), bankTile: TRADING_HUB_TILE, food: false, hurt: 1, label: "Seers Men" },
  { level: 1, nextLvl: 5, kind: "pickpocket", npc: "Man", tile: new Tile(3222, 3218, 0), bankTile: BANKS_2004.draynor.tile, food: false, hurt: 1, label: "Lumbridge Men" }
];

// Open east-to-west Firemaking lanes right next to banks on both sides of White Wolf Mountain.
// Lighting a fire in 2004scape automatically steps 1 tile west, so lanes start at startX and burn down to minX.
export var FIREMAKING_SPOTS = [
  {
    label: "Seers' Village lanes",
    bankTile: BANKS_2004.seers.tile,
    lanes: [
      { startX: 2730, minX: 2704, z: 3485 },
      { startX: 2730, minX: 2704, z: 3484 },
      { startX: 2730, minX: 2704, z: 3483 }
    ]
  },
  {
    label: "Ardougne South lanes",
    bankTile: BANKS_2004.ardougneSouth.tile,
    lanes: [
      { startX: 2660, minX: 2640, z: 3293 },
      { startX: 2660, minX: 2640, z: 3292 }
    ]
  },
  {
    label: "Varrock West lanes",
    bankTile: BANKS_2004.varrockWest.tile,
    lanes: [
      { startX: 3203, minX: 3176, z: 3429 },
      { startX: 3203, minX: 3176, z: 3428 }
    ]
  },
  {
    label: "Varrock East lanes",
    bankTile: BANKS_2004.varrockEast.tile,
    lanes: [
      { startX: 3266, minX: 3242, z: 3428 },
      { startX: 3266, minX: 3242, z: 3429 }
    ]
  },
  {
    label: "Falador East lanes",
    bankTile: BANKS_2004.faladorEast.tile,
    preferAlt: true,
    lanes: [
      { startX: 3026, minX: 3002, z: 3360 },
      { startX: 3026, minX: 3002, z: 3361 }
    ]
  },
  {
    label: "Yanille Main Road lanes",
    bankTile: BANKS_2004.yanille.tile,
    route: "alternative",
    lanes: [
      { startX: 2612, minX: 2585, z: 3097 },
      { startX: 2612, minX: 2585, z: 3098 }
    ]
  },
  {
    label: "Castle Wars Courtyard lanes",
    bankTile: BANKS_2004.castleWars.tile,
    route: "alternative",
    lanes: [
      { startX: 2444, minX: 2428, z: 3089 },
      { startX: 2444, minX: 2428, z: 3090 }
    ]
  }
];

export var FIREMAKING_LOGS = [
  { id: 1513, name: "Magic logs", level: 75, xp: 303.8, rate: 300000 },
  { id: 1515, name: "Yew logs", level: 60, xp: 202.5, rate: 202000 },
  { id: 1517, name: "Maple logs", level: 45, xp: 135, rate: 135000 },
  { id: 1519, name: "Willow logs", level: 30, xp: 90, rate: 90000 },
  { id: 1521, name: "Oak logs", level: 15, xp: 60, rate: 60000 },
  { id: 1511, name: "Logs", level: 1, xp: 40, rate: 40000 }
];

// Tools the combine-style training methods need (the bank must hold them).
// Dwarf Multi-Cannon (names, options and messages taken from the server's own scripts).
export var CANNON = {
  parts: [
    { id: 6, name: "Cannon base" },
    { id: 8, name: "Cannon stand" },
    { id: 10, name: "Cannon barrels" },
    { id: 12, name: "Cannon furnace" }
  ],
  ball: { id: 2, name: "Cannonball" },
  fullLoc: "Dwarf MultiCannon",
  maxAmmo: 30,
  // The server removes a placed cannon 2500 ticks (about 25 min) after it is set up and does not refund it,
  // so the bot picks it up and sets it down again well before that.
  lifeMs: 18 * 60 * 1000,
  warnMs: 20 * 60 * 1000,
  guessBurnPerSec: 0.5
};

// Verified r289 cannon spot metadata. Candidate coords marked needsCiVerify should be confirmed against map_multiway & collision in CI.
export var CANNON_SPOTS = {
  ogres_camp: {
    label: "Caged ogres (King Lathas' Training Camp)",
    tile: new Tile(2525, 3409, 0),
    safeSpot: new Tile(2525, 3408, 0),
    multiway: false,
    caged: true,
    reqQuest: "biohazard",
    bank: BANKS_2004.ardougneNorth.tile,
    dangerType: "none",
    prayMelee: false,
    needsCiVerify: true
  },
  dagannoth_lighthouse: {
    label: "Dagannoths (Lighthouse Basement)",
    tile: new Tile(2515, 10007, 0),
    safeSpot: new Tile(2512, 10004, 0),
    multiway: true,
    caged: false,
    reqQuest: "horror",
    bank: BANKS_2004.seers.tile,
    dangerType: "aggressive_ranged_melee",
    prayMelee: true,
    needsCiVerify: true
  },
  mossgiants_varrock: {
    label: "Moss giants (Varrock Sewers)",
    tile: new Tile(3165, 9879, 0),
    safeSpot: new Tile(3161, 9877, 0),
    multiway: true,
    caged: false,
    bank: BANKS_2004.varrockEast.tile,
    dangerType: "aggressive_melee",
    prayMelee: true,
    needsCiVerify: true
  },
  icegiants_wwm: {
    label: "Ice giants (Ice Queen's Lair)",
    tile: new Tile(2862, 9956, 0),
    safeSpot: new Tile(2858, 9954, 0),
    multiway: true,
    caged: false,
    reqQuest: "heroes' quest",
    bank: BANKS_2004.catherby.tile,
    dangerType: "aggressive_melee",
    prayMelee: true,
    needsCiVerify: true
  },
  kalphite_lair: {
    label: "Kalphite Lair outer tunnels",
    tile: new Tile(3484, 9510, 2),
    safeSpot: new Tile(3480, 9512, 2),
    multiway: true,
    caged: false,
    bank: BANKS_2004.alKharid.tile,
    dangerType: "aggressive_melee",
    prayMelee: true,
    needsCiVerify: true
  },
  // Legacy aliases retained for existing configs; single-way unless verified multiway in CI.
  hillgiants: {
    label: "Hill giants (Edgeville Dungeon)",
    tile: new Tile(3113, 9838, 0),
    multiway: false,
    caged: false,
    bank: BANKS_2004.varrockWest.tile,
    dangerType: "melee",
    prayMelee: false,
    needsCiVerify: true
  },
  mossgiants: {
    label: "Moss giants (Sinclair area)",
    tile: new Tile(2553, 3406, 0),
    multiway: false,
    caged: false,
    bank: BANKS_2004.ardougneNorth.tile,
    dangerType: "melee",
    prayMelee: false,
    needsCiVerify: true
  }
};

// Server-verified rock object IDs from r289 monstermap.html (fallback if ABI resolveRockIds is unavailable)
export var FALLBACK_ROCK_IDS = {
  clay: [2108, 2109],
  copper: [2090, 2091],
  tin: [2094, 2095],
  iron: [2092, 2093],
  silver: [2100, 2101],
  coal: [2096, 2097, 4676],
  gold: [2098, 2099],
  mithril: [2102, 2103],
  adamant: [2104, 2105],
  runite: [2106, 2107]
};

// Ranges to cook at (approximate; the nearest range/fire object is searched around each).
export var COOK_SPOTS = [
  { label: "Seers' Village range", tile: new Tile(2716, 3476, 0) },
  { label: "Catherby range", tile: new Tile(2818, 3444, 0) },
  { label: "Al Kharid range", tile: new Tile(3271, 3179, 0) },
  { label: "Grand Tree 1st-Floor range", tile: new Tile(2446, 3505, 1), bankTile: BANKS_2004.grandTree.tile, route: "alternative" },
  { label: "Yanille range", tile: new Tile(2574, 3096, 0), bankTile: BANKS_2004.yanille.tile, route: "alternative" },
  { label: "Lumbridge Castle kitchen", tile: new Tile(3212, 3215, 0), bankTile: BANKS_2004.draynor.tile, route: "alternative", reqQuest: "Cook's Assistant" } // the cook stops anyone else
];

// East Ardougne Baker's stall: free cake, bread and chocolate slices (Thieving 5).
export var CAKE_STALL = {
  stall: new Tile(2667, 3310, 0),
  stand: new Tile(2668, 3312, 0),
  standAlt: new Tile(2669, 3310, 0),
  flee: new Tile(2655, 3298, 0),
  name: "Baker's stall",
  op: "Steal from"
};

export var isArdougneTarget = (target) => !!target?.tile && target.tile.x >= 2570 && target.tile.x <= 2680 && target.tile.z >= 3285 && target.tile.z <= 3370;

// Verified Falador West bank, Fountain, Taverley Crystal Chest & Gnome Stronghold Magic Trees (r289)
export var FALADOR_WEST_BANK = new Tile(2946, 3369, 0);

export var FALADOR_FOUNTAIN = new Tile(2949, 3381, 0);

// Verified Heroes' Guild basement Fountain of Heroes for batch Amulet of Glory recharging (1704 -> 1712)
export var HEROES_FOUNTAIN = {
  label: "Fountain of Heroes",
  fountainId: 2638,
  guildDoorTile: new Tile(2902, 3510, 0),
  ladderDownTile: new Tile(2892, 3507, 0),
  basementLandingTile: new Tile(2892, 9907, 0),
  fountainTile: new Tile(2918, 9895, 0),
  bankTile: FALADOR_WEST_BANK,
  bankName: "Falador West bank",
  unchargedId: 1704
};

export var CRYSTAL_CHEST = {
  stand: new Tile(2914, 3451, 0),
  bankTile: FALADOR_WEST_BANK,
  name: "Closed chest",
  keysPerTrip: 7,
  junk: ["Raw swordfish", "Body rune", "Spinach roll", "Adamant sq shield"],
  rewardOrder: [
    "uncut dragonstone", "half of a key", "tooth half of a key", "loop half of a key",
    "rune bar", "diamond", "ruby", "rune platelegs", "rune plateskirt",
    "coins", "iron ore", "coal", "air rune", "water rune", "earth rune", "fire rune",
    "mind rune", "chaos rune", "death rune", "cosmic rune", "nature rune", "law rune"
  ]
};

// Verified prayer altars (reused from repo quests/data) for out-of-combat Prayer recharge.
export var PRAYER_ALTARS = [
  { label: "Edgeville Monastery altar", tile: new Tile(3052, 3490, 0), names: ["Altar"] },
  { label: "Burthorpe Chaos Temple altar", tile: new Tile(2925, 3482, 0), altarId: 410, names: ["Altar"] },
  { label: "Seers' Village church altar", tile: new Tile(2694, 3463, 0), names: ["Altar"] }
];

// Verified Herblore secondary sources (r289 herbloreSecondarySources.ts)
export var HERBLORE_SECONDARY_SOURCES = [
  {
    id: "red_spiders_eggs_varrock_sewers", name: "Red spiders' eggs", itemId: 223, mode: "loot",
    anchor: new Tile(3183, 9884, 0), searchRadius: 14,
    bankTile: BANKS_2004.varrockEast.tile, bankName: "Varrock East bank",
    takeFood: true, needShield: false
  },
  {
    id: "red_spiders_eggs", name: "Red spiders' eggs", itemId: 223, mode: "loot",
    anchor: new Tile(3120, 9952, 0), searchRadius: 14,
    bankTile: BANKS_2004.edgeville.tile, bankName: "Edgeville bank",
    takeFood: true, needShield: false, wilderness: true
  },
  {
    id: "snape_grass", name: "Snape grass", itemId: 231, mode: "loot",
    anchor: new Tile(2908, 3294, 0), searchRadius: 16,
    bankTile: BANKS_2004.faladorEast.tile, bankName: "Falador East bank",
    takeFood: true, needShield: false
  },
  {
    id: "eye_of_newt", name: "Eye of newt", itemId: 221, mode: "buy",
    anchor: new Tile(3012, 3259, 0), searchRadius: 6,
    bankTile: BANKS_2004.draynor.tile, bankName: "Draynor bank",
    takeFood: false, needShield: false, shopNpc: "Betty", shopStand: new Tile(3012, 3259, 0)
  },
  {
    id: "eye_of_newt_taverley", name: "Eye of newt", itemId: 221, mode: "buy",
    anchor: new Tile(2899, 3427, 0), searchRadius: 6,
    bankTile: BANKS_2004.faladorWest.tile, bankName: "Falador West bank",
    takeFood: false, needShield: false, shopNpc: "Jatix", shopStand: new Tile(2899, 3427, 0)
  },
  {
    id: "chocolate_dust_grand_tree", name: "Chocolate dust", itemId: 1975, mode: "buy_grind",
    anchor: new Tile(2491, 3488, 1), searchRadius: 6,
    bankTile: BANKS_2004.grandTree.tile, bankName: "Grand Tree bank",
    takeFood: false, needShield: false,
    shopNpc: "Heckel Funch", shopStand: new Tile(2491, 3488, 1),
    toolName: "Pestle and mortar", toolId: 233, grindFromName: "Chocolate bar", grindFromId: 1973
  },
  {
    id: "chocolate_dust_yanille", name: "Chocolate dust", itemId: 1975, mode: "buy_grind",
    anchor: new Tile(2566, 3098, 0), searchRadius: 6,
    bankTile: BANKS_2004.yanille.tile, bankName: "Yanille bank",
    takeFood: false, needShield: false,
    shopNpc: "Frenita", shopStand: new Tile(2566, 3098, 0),
    toolName: "Pestle and mortar", toolId: 233, grindFromName: "Chocolate bar", grindFromId: 1973
  },
  {
    id: "chocolate_dust", name: "Chocolate dust", itemId: 1975, mode: "buy_grind",
    anchor: new Tile(3014, 3204, 0), searchRadius: 6,
    bankTile: BANKS_2004.draynor.tile, bankName: "Draynor bank",
    takeFood: false, needShield: false,
    shopNpc: "Wydin", shopStand: new Tile(3014, 3204, 0),
    toolName: "Pestle and mortar", toolId: 233, grindFromName: "Chocolate bar", grindFromId: 1973
  },
  {
    id: "white_berries", name: "White berries", itemId: 239, mode: "loot",
    anchor: new Tile(3216, 3812, 0), searchRadius: 12,
    bankTile: BANKS_2004.edgeville.tile, bankName: "Edgeville bank",
    takeFood: true, needShield: true, wilderness: true
  },
  {
    id: "toads_legs", name: "Toad's legs", itemId: 2152, mode: "loot_process",
    anchor: new Tile(2415, 3514, 0), searchRadius: 18,
    bankTile: BANKS_2004.grandTree.tile, bankName: "Grand Tree bank",
    takeFood: false, needShield: false, sourceName: "Swamp toad", sourceId: 2150
  },
  {
    id: "blue_dragon_scale", name: "Blue dragon scale", itemId: 243, mode: "loot",
    anchor: new Tile(2906, 9804, 0), searchRadius: 9,
    bankTile: BANKS_2004.faladorWest.tile, bankName: "Falador West bank",
    takeFood: true, needShield: true, keyName: "Dusty key", keyId: 1590,
    gate: { locId: 2623, op: "Open", outside: new Tile(2924, 9803, 0), inside: new Tile(2923, 9803, 0) }
  },
  {
    id: "dragon_scale_dust", name: "Dragon scale dust", itemId: 241, mode: "bank_grind",
    searchRadius: 6, takeFood: false, needShield: false,
    toolName: "Pestle and mortar", toolId: 233, grindFromName: "Blue dragon scale", grindFromId: 243
  },
  {
    id: "unicorn_horn_dust", name: "Unicorn horn dust", itemId: 235, mode: "bank_grind",
    searchRadius: 6, takeFood: false, needShield: false,
    toolName: "Pestle and mortar", toolId: 233, grindFromName: "Unicorn horn", grindFromId: 237
  }
];

// Verified PvM Camp definitions (r289 RockCrab, ChaosDruidKiller, HillGiant, FireGiant)
export var PVM_CAMPS = {
  rockcrab: {
    key: "rockcrab",
    label: "Rellekka Rock Crabs",
    npc: "Rock crab",
    dormantNpc: "Rocks",
    spots: [
      new Tile(2704, 3726, 0),
      new Tile(2701, 3719, 0),
      new Tile(2717, 3720, 0),
      new Tile(2710, 3717, 0),
      new Tile(2713, 3727, 0)
    ],
    resetTile: new Tile(2712, 3688, 0),
    bankTile: BANKS_2004.seers.tile,
    bankName: "Seers' Village bank",
    radius: 15,
    loot: ["half of a key", "tooth half of a key", "loop half of a key", "casket", "clue scroll", "uncut sapphire", "uncut emerald", "uncut ruby", "uncut diamond", "coins"]
  },
  chaosdruid: {
    key: "chaosdruid",
    label: "Chaos Druids",
    spots: {
      "Chaos Druid Tower": {
        npc: "Chaos druid",
        field: new Tile(2562, 3356, 0),
        radius: 5,
        bankTile: BANKS_2004.ardougneNorth.tile,
        bankName: "Ardougne West bank",
        towerBounds: { minX: 2560, maxX: 2564, minZ: 3352, maxZ: 3360 },
        doorStand: new Tile(2565, 3356, 0),
        swarmFlee: new Tile(2576, 3356, 0)
      },
      "Yanille Dungeon": {
        npc: "Chaos druid warrior",
        poisonous: true, // who slips off the ledge lands among poison spiders
        field: new Tile(2580, 9501, 0),
        radius: 9,
        bankTile: BANKS_2004.yanille.tile,
        bankName: "Yanille bank",
        ledgeNorth: new Tile(2580, 9520, 0),
        ledgeSouth: new Tile(2580, 9512, 0)
      },
      "Edgeville Dungeon": {
        npc: "Chaos druid",
        poisonous: true, // poison spiders live in the same dungeon
        field: new Tile(3110, 9936, 0),
        radius: 14,
        bankTile: BANKS_2004.edgeville.tile,
        bankName: "Edgeville bank"
      }
    },
    loot: ["herb", "law rune", "nature rune", "mithril bolts", "uncut sapphire", "uncut emerald", "uncut ruby", "uncut diamond", "half of a key", "casket", "clue scroll"]
  },
  hillgiant: {
    key: "hillgiant",
    label: "Edgeville Hill Giants",
    npc: "Giant",
    spots: [
      new Tile(3110, 9832, 0),
      new Tile(3117, 9835, 0),
      new Tile(3103, 9836, 0),
      new Tile(3113, 9841, 0),
      new Tile(3120, 9843, 0)
    ],
    bankTile: BANKS_2004.varrockWest.tile,
    bankName: "Varrock West bank",
    radius: 14,
    loot: ["big bones", "limpwurt root", "herb", "law rune", "nature rune", "cosmic rune", "chaos rune", "death rune", "uncut sapphire", "uncut emerald", "uncut ruby", "uncut diamond", "half of a key", "casket", "clue scroll"]
  },
  firegiant: {
    key: "firegiant",
    label: "Waterfall Fire Giants",
    npc: "Fire giant",
    meleeAnchor: new Tile(2575, 9893, 0),
    radius: 11,
    bankTile: BANKS_2004.ardougneNorth.tile,
    bankName: "Ardougne West bank",
    raftStand: new Tile(2510, 3493, 0),
    ropeThrowStand: new Tile(2512, 3477, 0),
    throwZone: { minX: 2510, maxX: 2514, minZ: 3476, maxZ: 3481 },
    postRock: new Tile(2513, 3468, 0),
    treeStand: new Tile(2512, 3466, 0),
    ledge: new Tile(2511, 3463, 0),
    ledgeDoor: new Tile(2511, 3464, 0),
    ledgeDoorId: 2010,
    washedOut: new Tile(2527, 3413, 0),
    exitDoor: new Tile(2575, 9861, 0),
    loot: [
      "rune scimitar", "rune battleaxe", "rune 2h sword", "rune sq shield", "rune kiteshield", "rune arrow", "dragon med helm", "dragon spear", "rune spear", "shield left half",
      "fire battlestaff", "mithril sq shield", "steel axe", "blood rune", "chaos rune", "fire rune", "law rune", "nature rune", "death rune",
      "herb", "big bones", "coins", "half of a key", "tooth half of a key", "loop half of a key",
      "uncut sapphire", "uncut emerald", "uncut ruby", "uncut diamond", "uncut dragonstone", "casket", "clue scroll"
    ],
    hunters: 2
  },
  // Upstairs in Brimhaven Dungeon (activities/combat/dropHunt.js): seven greater demons, eight fire giants and some wild dogs.
  brimdemon: {
    key: "brimdemon",
    label: "Brimhaven greater demons",
    npc: "Greater demon",
    meleeAnchor: new Tile(2636, 9492, 2),
    radius: 19,
    bankTile: BANKS_2004.ardougneSouth.tile,
    bankName: "Ardougne East bank",
    loot: [
      "rune full helm", "rune kiteshield", "rune 2h sword", "rune sq shield", "rune spear", "dragon med helm", "dragon spear", "shield left half",
      "adamant platelegs", "mithril kiteshield", "fire rune", "chaos rune", "death rune", "nature rune", "coins", "gold bar", "herb",
      "half of a key", "tooth half of a key", "loop half of a key", "uncut sapphire", "uncut emerald", "uncut ruby", "uncut diamond", "uncut dragonstone", "casket", "clue scroll"
    ],
    hunters: 3
  },
  brimfire: {
    key: "brimfire",
    label: "Brimhaven fire giants",
    npc: "Fire giant",
    meleeAnchor: new Tile(2636, 9563, 2),
    radius: 22,
    bankTile: BANKS_2004.ardougneSouth.tile,
    bankName: "Ardougne East bank",
    loot: [
      "rune scimitar", "rune battleaxe", "rune 2h sword", "rune sq shield", "rune kiteshield", "rune arrow", "dragon med helm", "dragon spear", "rune spear", "shield left half",
      "fire battlestaff", "blood rune", "chaos rune", "fire rune", "law rune", "nature rune", "death rune",
      "herb", "coins", "half of a key", "tooth half of a key", "loop half of a key",
      "uncut sapphire", "uncut emerald", "uncut ruby", "uncut diamond", "uncut dragonstone", "casket", "clue scroll"
    ],
    hunters: 3
  }
};

// Items without a shop that a bot can fight for, best camp first. One in 128 kills each.
export var DROP_HUNTS = {
  1333: ["firegiant", "brimfire"], // rune scimitar
  1163: ["brimdemon"] // rune full helm
};
