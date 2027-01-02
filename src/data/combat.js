// src/data/combat.js: Full Melee & Ranged/Cannon Combat Gear Ladders

import { BANKS_2004 } from "./world.js";

export var COMBAT_TIERS = [
  { name: "Cows (NW of Lumbridge)", minAvg: 1, maxAvg: 20, maxHit: 1, target: "Cow", anchor: { x: 3168, z: 3329, level: 0 }, radius: 12, bank: BANKS_2004.draynor.tile, food: false, loot: ["Bones"] },
  { name: "Cows (Ardougne)", minAvg: 1, maxAvg: 20, maxHit: 1, target: "Cow", anchor: { x: 2664, z: 3348, level: 0 }, radius: 12, bank: BANKS_2004.ardougneNorth.tile, food: false, loot: ["Bones"] },
  { name: "Barbarian Village", minAvg: 20, maxAvg: 30, maxHit: 3, target: "Barbarian", anchor: { x: 3080, z: 3420, level: 0 }, radius: 14, bank: BANKS_2004.edgeville.tile, food: false, loot: ["Bones", "Coins"] },
  { name: "Falador guards", minAvg: 30, maxAvg: 100, maxHit: 4, target: "Guard", anchor: { x: 2966, z: 3391, level: 0 }, radius: 10, bank: BANKS_2004.faladorWest.tile, food: true, loot: ["Coins", "Bones"] },
  { name: "Ardougne guards", minAvg: 20, maxAvg: 45, maxHit: 4, target: "Guard", anchor: { x: 2661, z: 3306, level: 0 }, radius: 8, bank: BANKS_2004.ardougneSouth.tile, food: true, loot: ["Coins", "Bones"] },
  { name: "Moss giants", minAvg: 45, maxAvg: 100, maxHit: 6, target: "Moss giant", anchor: { x: 2553, z: 3406, level: 0 }, radius: 10, bank: BANKS_2004.ardougneNorth.tile, food: true, loot: ["Big bones", "Bones", "Coins", "Herb", "Law rune", "Nature rune", "Chaos rune", "Death rune", "Cosmic rune", "Uncut sapphire", "Uncut emerald", "Uncut ruby", "Uncut diamond", "Clue scroll"] },
  // Alternative low-traffic melee progression (enabled when levelingRoute === "alternative")
  { name: "Edgeville Monastery Monks", minAvg: 1, maxAvg: 25, maxHit: 1, target: "Monk", anchor: { x: 3052, z: 3490, level: 0 }, radius: 10, bank: BANKS_2004.edgeville.tile, food: false, freeHealNpc: "Monk", route: "alternative", loot: ["Bones"] },
  { name: "Khazard Battlefield Troopers", minAvg: 20, maxAvg: 50, maxHit: 5, target: "Khazard trooper", anchor: { x: 2525, z: 3235, level: 0 }, radius: 12, bank: BANKS_2004.yanille.tile, food: true, route: "alternative", loot: ["Bones", "Coins"] },
  { name: "Zanaris Otherworldly Beings", minAvg: 45, maxAvg: 100, maxHit: 7, target: "Otherworldly being", anchor: { x: 3153, z: 9544, level: 0 }, radius: 12, bank: BANKS_2004.zanaris.tile, prepBank: BANKS_2004.draynor.tile, zanaris: true, reqQuest: "lost city", food: true, route: "alternative", loot: ["Coins", "Herb", "Uncut sapphire", "Uncut emerald", "Uncut ruby", "Uncut diamond", "Chaos rune", "Death rune", "Law rune", "Nature rune", "Rune mace", "Ruby ring"] }
];


// Unified r289 spell & ranged tables (shared across combatCannon, questTraining & safespot).
export var ARROWS = [882, 884, 886, 888, 890, 892];
export var BOWS = [[861, 50, 5], [857, 40, 5], [853, 30, 4], [849, 20, 3], [843, 5, 2], [841, 1, 1]];
export var STAFF_FREE_RUNE = [
  [/^(staff of air|air battlestaff|mystic air staff)$/i, 556],
  [/^(staff of water|water battlestaff|mystic water staff)$/i, 555],
  [/^(staff of earth|earth battlestaff|mystic earth staff)$/i, 557],
  [/^(staff of fire|fire battlestaff|mystic fire staff)$/i, 554]
];

// Strike spells for safe-spotted quest fights and the training for them, strongest first.
export var STRIKE_SPELLS = [
  { name: "Fire Strike", level: 13, runes: [[554, 3], [556, 2], [558, 1]] },
  { name: "Earth Strike", level: 9, runes: [[557, 2], [556, 1], [558, 1]] },
  { name: "Water Strike", level: 5, runes: [[555, 1], [556, 1], [558, 1]] },
  { name: "Wind Strike", level: 1, runes: [[556, 1], [558, 1]] }
];

export var BOLT_SPELLS = [
  { name: "Fire Bolt", level: 35, runes: [[562, 1], [554, 4], [556, 3]] },
  { name: "Earth Bolt", level: 29, runes: [[562, 1], [557, 3], [556, 2]] },
  { name: "Water Bolt", level: 23, runes: [[562, 1], [555, 2], [556, 2]] },
  { name: "Wind Bolt", level: 17, runes: [[562, 1], [556, 2]] }
];

export var BLAST_SPELLS = [
  { name: "Fire Blast", level: 59, runes: { 560: 1, 554: 5, 556: 4 } },
  { name: "Earth Blast", level: 53, runes: { 560: 1, 557: 4, 556: 3 } },
  { name: "Water Blast", level: 47, runes: { 560: 1, 555: 3, 556: 3 } },
  { name: "Wind Blast", level: 41, runes: { 560: 1, 556: 3 } }
];

// Shortbows, best first, with the Ranged level each needs.
export var SHORTBOWS = BOWS.map(([id, lvl]) => [id, lvl]);

function cg(id, name, tier, reqs, cost = 0, extra = {}) {
  return { id, name, tier, reqs, cost, ...extra };
}

// Comprehensive best-to-worst Melee equipment fallback ladders (r289 verified IDs, skill reqs & quest locks).
export var COMBAT_MELEE_SLOTS = {
  weapon: [
    cg(1305, "Dragon longsword", 8, { attack: 60 }, 100000, { reqQuest: "lost city" }),
    cg(1377, "Dragon battleaxe", 8, { attack: 60 }, 200000, { reqQuest: "heroes' quest" }),
    cg(1434, "Dragon mace", 8, { attack: 60 }, 50000, { reqQuest: "heroes' quest" }),
    cg(1333, "Rune scimitar", 7, { attack: 40 }, 25600),
    cg(1303, "Rune longsword", 7, { attack: 40 }, 32000),
    cg(1289, "Rune sword", 7, { attack: 40 }, 20800),
    cg(1373, "Rune battleaxe", 7, { attack: 40 }, 41600),
    cg(1432, "Rune mace", 7, { attack: 40 }, 14400),
    cg(1331, "Adamant scimitar", 6, { attack: 30 }, 2560),
    cg(1301, "Adamant longsword", 6, { attack: 30 }, 3200),
    cg(1287, "Adamant sword", 6, { attack: 30 }, 2080),
    cg(1371, "Adamant battleaxe", 6, { attack: 30 }, 4160),
    cg(1430, "Adamant mace", 6, { attack: 30 }, 1440),
    cg(1329, "Mithril scimitar", 5, { attack: 20 }, 1040),
    cg(1299, "Mithril longsword", 5, { attack: 20 }, 1300),
    cg(1285, "Mithril sword", 5, { attack: 20 }, 845),
    cg(1369, "Mithril battleaxe", 5, { attack: 20 }, 1690),
    cg(1428, "Mithril mace", 5, { attack: 20 }, 585),
    cg(1327, "Black scimitar", 4, { attack: 10 }, 768),
    cg(1297, "Black longsword", 4, { attack: 10 }, 960),
    cg(1283, "Black sword", 4, { attack: 10 }, 624),
    cg(1367, "Black battleaxe", 4, { attack: 10 }, 1248),
    cg(1426, "Black mace", 4, { attack: 10 }, 432),
    cg(1325, "Steel scimitar", 3, { attack: 5 }, 400),
    cg(1295, "Steel longsword", 3, { attack: 5 }, 500),
    cg(1281, "Steel sword", 3, { attack: 5 }, 325),
    cg(1365, "Steel battleaxe", 3, { attack: 5 }, 650),
    cg(1424, "Steel mace", 3, { attack: 5 }, 225),
    cg(1323, "Iron scimitar", 2, { attack: 1 }, 112),
    cg(1293, "Iron longsword", 2, { attack: 1 }, 140),
    cg(1279, "Iron sword", 2, { attack: 1 }, 91),
    cg(1363, "Iron battleaxe", 2, { attack: 1 }, 182),
    cg(1420, "Iron mace", 2, { attack: 1 }, 63),
    cg(1321, "Bronze scimitar", 1, { attack: 1 }, 32),
    cg(1291, "Bronze longsword", 1, { attack: 1 }, 40),
    cg(1277, "Bronze sword", 1, { attack: 1 }, 26),
    cg(1375, "Bronze battleaxe", 1, { attack: 1 }, 52),
    cg(1422, "Bronze mace", 1, { attack: 1 }, 18)
  ],
  body: [
    cg(1127, "Rune platebody", 7, { defence: 40 }, 65000, { reqQuest: "dragon slayer" }),
    cg(1113, "Rune chainbody", 7, { defence: 40 }, 50000),
    cg(1123, "Adamant platebody", 6, { defence: 30 }, 12800),
    cg(1111, "Adamant chainbody", 6, { defence: 30 }, 4800),
    cg(1121, "Mithril platebody", 5, { defence: 20 }, 5200),
    cg(1109, "Mithril chainbody", 5, { defence: 20 }, 1950),
    cg(1125, "Black platebody", 4, { defence: 10 }, 3840),
    cg(1107, "Black chainbody", 4, { defence: 10 }, 1440),
    cg(1119, "Steel platebody", 3, { defence: 5 }, 2000),
    cg(1105, "Steel chainbody", 3, { defence: 5 }, 750),
    cg(1115, "Iron platebody", 2, { defence: 1 }, 560),
    cg(1101, "Iron chainbody", 2, { defence: 1 }, 210),
    cg(1117, "Bronze platebody", 1, { defence: 1 }, 160),
    cg(1103, "Bronze chainbody", 1, { defence: 1 }, 60)
  ],
  legs: [
    cg(1079, "Rune platelegs", 7, { defence: 40 }, 64000),
    cg(1093, "Rune plateskirt", 7, { defence: 40 }, 64000),
    cg(1073, "Adamant platelegs", 6, { defence: 30 }, 6400),
    cg(1091, "Adamant plateskirt", 6, { defence: 30 }, 6400),
    cg(1071, "Mithril platelegs", 5, { defence: 20 }, 2600),
    cg(1085, "Mithril plateskirt", 5, { defence: 20 }, 2600),
    cg(1077, "Black platelegs", 4, { defence: 10 }, 1920),
    cg(1089, "Black plateskirt", 4, { defence: 10 }, 1920),
    cg(1069, "Steel platelegs", 3, { defence: 5 }, 1000),
    cg(1083, "Steel plateskirt", 3, { defence: 5 }, 1000),
    cg(1067, "Iron platelegs", 2, { defence: 1 }, 280),
    cg(1081, "Iron plateskirt", 2, { defence: 1 }, 280),
    cg(1075, "Bronze platelegs", 1, { defence: 1 }, 80),
    cg(1087, "Bronze plateskirt", 1, { defence: 1 }, 80)
  ],
  helm: [
    cg(1149, "Dragon med helm", 8, { defence: 60 }, 100000),
    cg(1163, "Rune full helm", 7, { defence: 40 }, 35200),
    cg(1147, "Rune med helm", 7, { defence: 40 }, 19200),
    cg(1161, "Adamant full helm", 6, { defence: 30 }, 3520),
    cg(1145, "Adamant med helm", 6, { defence: 30 }, 1920),
    cg(1159, "Mithril full helm", 5, { defence: 20 }, 1430),
    cg(1143, "Mithril med helm", 5, { defence: 20 }, 780),
    cg(1165, "Black full helm", 4, { defence: 10 }, 1056),
    cg(1151, "Black med helm", 4, { defence: 10 }, 576),
    cg(1157, "Steel full helm", 3, { defence: 5 }, 550),
    cg(1141, "Steel med helm", 3, { defence: 5 }, 300),
    cg(1153, "Iron full helm", 2, { defence: 1 }, 154),
    cg(1137, "Iron med helm", 2, { defence: 1 }, 84),
    cg(1155, "Bronze full helm", 1, { defence: 1 }, 44),
    cg(1139, "Bronze med helm", 1, { defence: 1 }, 24)
  ],
  shield: [
    cg(1187, "Dragon sq shield", 8, { defence: 60 }, 500000, { reqQuest: "legends' quest" }),
    cg(1201, "Rune kiteshield", 7, { defence: 40 }, 54400),
    cg(1185, "Rune sq shield", 7, { defence: 40 }, 38400),
    cg(1199, "Adamant kiteshield", 6, { defence: 30 }, 5440),
    cg(1183, "Adamant sq shield", 6, { defence: 30 }, 3840),
    cg(1197, "Mithril kiteshield", 5, { defence: 20 }, 2210),
    cg(1181, "Mithril sq shield", 5, { defence: 20 }, 1560),
    cg(1195, "Black kiteshield", 4, { defence: 10 }, 1632),
    cg(1179, "Black sq shield", 4, { defence: 10 }, 1152),
    cg(1193, "Steel kiteshield", 3, { defence: 5 }, 850),
    cg(1177, "Steel sq shield", 3, { defence: 5 }, 600),
    cg(1191, "Iron kiteshield", 2, { defence: 1 }, 238),
    cg(1175, "Iron sq shield", 2, { defence: 1 }, 168),
    cg(1189, "Bronze kiteshield", 1, { defence: 1 }, 68),
    cg(1173, "Bronze sq shield", 1, { defence: 1 }, 48)
  ],
  amulet: [
    cg(1712, "Amulet of glory(4)", 5, {}, 50000),
    cg(1710, "Amulet of glory(3)", 5, {}, 50000),
    cg(1708, "Amulet of glory(2)", 5, {}, 50000),
    cg(1706, "Amulet of glory(1)", 5, {}, 50000),
    cg(1704, "Amulet of glory", 5, {}, 50000),
    cg(1731, "Amulet of power", 4, {}, 3525),
    cg(1725, "Amulet of strength", 3, {}, 2025),
    cg(1729, "Amulet of defence", 2, {}, 1275)
  ]
};

// Best-to-worst Ranged / Cannon gear ladders (falls back per slot to COMBAT_MELEE_SLOTS when not owned!).
export var COMBAT_RANGED_SLOTS = {
  weapon: [
    cg(861, "Magic shortbow", 7, { ranged: 50 }, 1600, { twoHanded: true }),
    cg(857, "Yew shortbow", 6, { ranged: 40 }, 800, { twoHanded: true }),
    cg(853, "Maple shortbow", 5, { ranged: 30 }, 400, { twoHanded: true }),
    cg(849, "Willow shortbow", 4, { ranged: 20 }, 200, { twoHanded: true }),
    cg(843, "Oak shortbow", 2, { ranged: 5 }, 100, { twoHanded: true }),
    cg(841, "Shortbow", 1, {}, 50, { twoHanded: true }),
    cg(868, "Rune knife", 6, { ranged: 40 }, 250),
    cg(867, "Adamant knife", 5, { ranged: 30 }, 100),
    cg(837, "Crossbow", 1, {}, 70)
  ],
  ammo: [
    cg(892, "Rune arrow", 6, { ranged: 40 }, 400),
    cg(890, "Adamant arrow", 5, { ranged: 30 }, 80),
    cg(888, "Mithril arrow", 4, { ranged: 20 }, 32),
    cg(886, "Steel arrow", 3, { ranged: 5 }, 12),
    cg(884, "Iron arrow", 2, {}, 3),
    cg(882, "Bronze arrow", 1, {}, 1)
  ],
  body: [
    cg(2503, "Black dragonhide body", 8, { ranged: 70, defence: 40 }, 13480),
    cg(2501, "Red dragonhide body", 7, { ranged: 60, defence: 40 }, 11230),
    cg(2499, "Blue dragonhide body", 6, { ranged: 50, defence: 40 }, 9360),
    cg(1135, "Dragonhide body", 5, { ranged: 40, defence: 40 }, 7800, { reqQuest: "dragon slayer" }),
    cg(1133, "Studded body", 3, { ranged: 20, defence: 20 }, 850),
    cg(1131, "Hardleather body", 2, { defence: 10 }, 170),
    cg(1129, "Leather body", 1, {}, 21)
  ],
  legs: [
    cg(2497, "Black dragonhide chaps", 8, { ranged: 70 }, 6400),
    cg(2495, "Red dragonhide chaps", 7, { ranged: 60 }, 5200),
    cg(2493, "Blue dragonhide chaps", 6, { ranged: 50 }, 4400),
    cg(1099, "Dragonhide chaps", 5, { ranged: 40 }, 3900),
    cg(1097, "Studded chaps", 3, { ranged: 20 }, 750),
    cg(1095, "Leather chaps", 1, {}, 20)
  ],
  hands: [
    cg(2491, "Black dragonhide vambraces", 8, { ranged: 70 }, 4320),
    cg(2489, "Red dragonhide vambraces", 7, { ranged: 60 }, 3600),
    cg(2487, "Blue dragonhide vambraces", 6, { ranged: 50 }, 3000),
    cg(1065, "Dragonhide vambraces", 5, { ranged: 40 }, 2500),
    cg(1063, "Leather vambraces", 2, {}, 18),
    cg(1059, "Leather gloves", 1, {}, 6)
  ],
  helm: [
    cg(1169, "Coif", 3, { ranged: 20 }, 200),
    cg(1167, "Leather cowl", 1, {}, 24)
  ]
};

// Best-to-worst Magic gear ladders (verified r289 IDs — no Mystic robes in 2004 r289!).
export var COMBAT_MAGIC_SLOTS = {
  weapon: [
    cg(1405, "Mystic air staff", 6, { magic: 40, attack: 40 }, 42500),
    cg(1403, "Mystic water staff", 6, { magic: 40, attack: 40 }, 42500),
    cg(1407, "Mystic earth staff", 6, { magic: 40, attack: 40 }, 42500),
    cg(1401, "Mystic fire staff", 6, { magic: 40, attack: 40 }, 42500),
    cg(1397, "Air battlestaff", 5, { magic: 30, attack: 30 }, 15500),
    cg(1395, "Water battlestaff", 5, { magic: 30, attack: 30 }, 15500),
    cg(1399, "Earth battlestaff", 5, { magic: 30, attack: 30 }, 15500),
    cg(1393, "Fire battlestaff", 5, { magic: 30, attack: 30 }, 15500),
    cg(1381, "Staff of air", 3, {}, 1500),
    cg(1383, "Staff of water", 3, {}, 1500),
    cg(1385, "Staff of earth", 3, {}, 1500),
    cg(1387, "Staff of fire", 3, {}, 1500),
    cg(1389, "Magic staff", 2, {}, 200),
    cg(1379, "Staff", 1, {}, 15)
  ],
  body: [
    cg(3387, "Splitbark body", 6, { magic: 40, defence: 40 }, 40000),
    cg(577, "Wizards robe", 2, {}, 15),
    cg(581, "Black robe", 2, {}, 15)
  ],
  legs: [
    cg(3389, "Splitbark legs", 6, { magic: 40, defence: 40 }, 30000),
    cg(1011, "Blue skirt", 2, {}, 2)
  ],
  helm: [
    cg(3385, "Splitbark helm", 6, { magic: 40, defence: 40 }, 10000),
    cg(579, "Wizards hat", 2, {}, 2),
    cg(1017, "Wizards hat", 2, {}, 2)
  ],
  hands: [
    cg(3391, "Splitbark gauntlets", 6, { magic: 40, defence: 40 }, 5000)
  ],
  amulet: [
    cg(1727, "Amulet of magic", 3, {}, 900),
    cg(1712, "Amulet of glory(4)", 5, {}, 50000),
    cg(1710, "Amulet of glory(3)", 5, {}, 50000),
    cg(1708, "Amulet of glory(2)", 5, {}, 50000),
    cg(1706, "Amulet of glory(1)", 5, {}, 50000),
    cg(1704, "Amulet of glory", 5, {}, 50000)
  ]
};

export var MARKET_BASELINE = {"2": 440, "6": 650000, "42": 55, "52": 25, "66": 320, "115": 450, "139": 5000, "145": 1250, "157": 4050, "163": 1200, "169": 9250, "227": 210, "231": 1250, "239": 1500, "241": 1950, "249": 400, "251": 80, "255": 2250, "257": 5500, "259": 3600, "261": 5000, "265": 2600, "314": 20, "335": 40, "361": 125, "383": 1050, "385": 1000, "440": 328, "444": 1150, "447": 500, "449": 950, "453": 550, "536": 3000, "554": 25, "555": 25, "556": 37, "558": 24, "560": 310, "561": 355, "562": 188, "563": 368, "564": 230, "565": 925, "577": 5000, "592": 180, "660": 9000, "807": 40, "855": 640, "859": 1400, "863": 55, "882": 18, "886": 45, "888": 82, "892": 360, "985": 170000, "987": 110000, "989": 10000, "1033": 10000, "1035": 8000, "1050": 220000000, "1055": 240000000, "1079": 45000, "1127": 42000, "1249": 350000, "1289": 11250, "1333": 25000, "1359": 17000, "1436": 192, "1452": 10000, "1511": 245, "1513": 1400, "1515": 500, "1519": 70, "1603": 2500, "1617": 3100, "1619": 2200, "1621": 4100, "1623": 1000, "1631": 245000, "1712": 256250, "1725": 4000, "1739": 400, "1741": 650, "1743": 605, "1751": 2700, "1753": 2300, "1777": 340, "1779": 310, "1891": 165, "1897": 777, "1975": 600, "2351": 403, "2357": 360, "2363": 10000, "2434": 6000, "2454": 3525, "2481": 3900, "2491": 6000, "2552": 5450, "2572": 280000, "2583": 100000, "2597": 100000, "2619": 40000, "2635": 190000, "2643": 750000, "2651": 250000, "2653": 325000, "2655": 275000, "2667": 125000, "2669": 250000, "2671": 250000, "2970": 900, "3010": 1387, "3018": 3500, "3053": 400000, "3122": 160000, "3387": 400000, "3751": 55000, "3753": 55000, "3829": 10000, "3830": 12500, "3831": 485000, "3832": 275000, "3833": 456250, "3834": 490000, "3835": 20000, "3837": 30000, "3838": 20000, "1000002": 16500, "1000003": 25000, "1000004": 30000, "1000050": 650000}; // median hub prices, snapshot 2026-08-26 from markets.lostcity.rs; only used to size budgets

export var MELEE_SKILLS = ["attack", "strength", "defence", "hitpoints"];

// Verified 2004scape r289 potion dose ladders (best-to-worst: 4-dose -> 1-dose, super -> regular).
// Note: regular Strength(4) is id 113 (`strength4`) in r289 obj.pack.
export var COMBAT_POTIONS = {
  attack: [2436, 145, 147, 149, 2428, 121, 123, 125],
  strength: [2440, 157, 159, 161, 113, 115, 117, 119],
  defence: [2442, 163, 165, 167, 2432, 133, 135, 137],
  ranged: [2444, 169, 171, 173],
  prayer: [2434, 139, 141, 143],
  antipoison: [2448, 181, 183, 185, 2446, 175, 177, 179],
  agility: [3032, 3034, 3036, 3038]
};

export var DEFAULT_RATES = { attack: 30000, strength: 30000, defence: 30000, hitpoints: 12000, ranged: 60000, woodcutting: 30000, fishing: 25000, cooking: 120000, mining: 20000, smithing: 35000, magic: 60000, prayer: 50000, herblore: 40000, fletching: 60000, crafting: 45000, runecraft: 22000, agility: 35000, firemaking: 110000, thieving: 70000 };
