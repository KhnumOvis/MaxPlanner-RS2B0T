// src/data/quests.js: Phase 0-4 Full 35-Quest Unlock + Self-Sufficient QP Catalog
import { Tile } from "@rs2b0t/api";

export const LC_STRIKES = [{ id: 558, qty: 160 }, { id: 556, qty: 330 }, { id: 554, qty: 490 }];
// Reserve 50 casts for the maze in addition to the boss pack.
export const dsStrikePack = (casts) => [{ id: 558, qty: casts }, { id: 556, qty: casts * 2 }, { id: 554, qty: casts * 3 }];

// Fight fields, worked out from the server's monster stats and checked against played quests:
//   combat        lowest melee combat level with which 95 of 100 tries survive, with iron gear and `food` pieces of food
//   combatNoEscape the same without a teleport out
//   fights        the monsters that must be killed; a safe-spotted Magic or Ranged fight can replace `combat` for these
//   combatSafe    lowest combat level for the rest of the quest, once the fights are safe-spotted
//   gear: false   the danger is only walked past (or no gear is allowed), so a weapon and armour are not asked for
export var QUEST_CATALOG = [
  // ---- Core Unlock Quests (always active when questMode !== "off") ----------------------------
  { name: "Rune Mysteries", aioId: "runemysteries", tier: "unlock", skills: {}, items: [], unlocks: "Runecrafting & Rune Essence mine" },
  {
    name: "Druidic Ritual", aioId: "druidicritual", tier: "unlock", skills: {}, combat: 15, food: 4, gear: false,
    keepItems: true, // the meats stay reserved until it is complete, also once it is started
    items: [{ id: 2132, qty: 1, anyOf: [2132, 522] }, { id: 2134, qty: 1, anyOf: [2134, 523] }, { id: 2136, qty: 1, anyOf: [2136, 524] }, { id: 2138, qty: 1, anyOf: [2138, 525] }],
    unlocks: "Herblore"
  },
  {
    name: "Priest in Peril", aioId: "priestperil", tier: "unlock", skills: {}, combat: 25, combatSafe: 20, fights: ["Temple guardian", "Monk of Zamorak"], food: 8,
    items: [{ id: 1925, qty: 1 }, { id: 1436, qty: 50 }],
    unlocks: "Morytania access"
  },
  {
    name: "Waterfall Quest", aioId: "waterfall", tier: "unlock", skills: {}, combat: 35, food: 12, gear: false,
    items: [{ id: 954, qty: 1 }, { id: 556, qty: 6 }, { id: 555, qty: 6 }, { id: 557, qty: 6 }],
    unlocks: "Waterfall Fire Giants + 13,750 Attack & Strength XP"
  },
  {
    name: "Lost City", aioId: "lostcity", tier: "unlock", skills: { crafting: 31, woodcutting: 36, magic: 13 }, combat: 40, food: 12, gear: false,
    items: [{ id: 946, qty: 1 }, { id: 1351, qty: 1, anyOf: [1351, 1349, 1353, 1361, 1355, 1357, 1359] }, ...LC_STRIKES],
    unlocks: "Zanaris & Dragon weapons"
  },
  {
    name: "Death Plateau", aioId: "deathplateau", tier: "unlock", skills: {}, combat: 35, food: 6, gear: false, coins: 1101,
    items: [{ id: 1905, qty: 1 }, { id: 2064, qty: 1, anyOf: [2064, 2028] }, { id: 2309, qty: 10 }, { id: 333, qty: 10 }, { id: 2351, qty: 1 }],
    unlocks: "Climbing boots & Troll Stronghold prerequisite"
  },
  {
    name: "Troll Stronghold", aioId: "trollstronghold", tier: "unlock", skills: { agility: 15 }, combat: 75, combatSafe: 75, fights: ["Dad", "Troll General", "Twig"], food: 14,
    prereqQuests: ["Death Plateau"], items: [],
    unlocks: "Law talisman & Law altar access"
  },
  {
    name: "Plague City", aioId: "plaguecity", tier: "unlock", skills: {},
    items: [{ id: 2126, qty: 1 }, { id: 952, qty: 1 }, { id: 954, qty: 1 }, { id: 1929, qty: 4 }, { id: 1975, qty: 1 }, { id: 231, qty: 1 }, { id: 1927, qty: 1 }],
    unlocks: "Ardougne Teleport & Biohazard prerequisite"
  },
  {
    name: "Merlin's Crystal", aioId: "merlinscrystal", tier: "unlock", skills: {}, combat: 40, combatSafe: 30, fights: ["Sir Mordred"], food: 8,
    items: [{ id: 2309, qty: 1 }, { id: 590, qty: 1 }, { id: 530, qty: 1 }, { id: 1925, qty: 1 }],
    unlocks: "6 QP + Excalibur + Heroes' Quest prerequisite"
  },
  {
    name: "Family Crest", aioId: "familycrest", tier: "unlock", skills: { mining: 40, smithing: 40, magic: 59, crafting: 40 }, combat: 70, combatSafe: 55, fights: ["Chronozon"], food: 14,
    items: [
      { id: 1603, qty: 2 }, { id: 1592, qty: 1 }, { id: 1597, qty: 1 },
      { id: 315, qty: 1 }, { id: 329, qty: 1 }, { id: 361, qty: 1 }, { id: 365, qty: 1 }, { id: 373, qty: 1 },
      { id: 179, qty: 1, anyOf: [2446, 175, 177, 179] },
      { id: 560, qty: 24 }, { id: 556, qty: 78 }, { id: 555, qty: 24 }, { id: 557, qty: 30 }, { id: 554, qty: 36 }
    ],
    unlocks: "Goldsmith gauntlets (2.5x gold smelting XP)"
  },
  {
    name: "Dragon Slayer", aioId: "dragonslayer", tier: "unlock", skills: { magic: 13 }, combat: 50, combatSafe: 40, fights: ["Zombie", "Skeleton", "Lesser demon", "Elvarg"], food: 16, questPoints: 32, coins: 12090,
    items: [...dsStrikePack(250), { id: 837, qty: 1 }, { id: 877, qty: 250 }, { id: 1791, qty: 1 }, { id: 1907, qty: 1 }, { id: 301, qty: 1 }, { id: 950, qty: 1 }, { id: 960, qty: 3 }, { id: 1539, qty: 12 }, { id: 2347, qty: 1 }],
    unlocks: "Rune platebody & Anti-dragon shield"
  },
  // The server asks 55 points, Shield of Arrav, Lost City, Merlin's Crystal and Dragon Slayer; the skills are what the
  // journal lists and what the eel (Fishing 53 at the lava, Cooking 53 on the range), the oil (Herblore) and the rockslide
  // (Mining 50) ask. Combat is ours: the Ice Queen is level 111 and has the gloves. The armband needs two of our bots of
  // opposite Shield of Arrav gangs (activities/quests/questPartner.js); the Black Arm one buys black armour (Defence 10), the
  // Phoenix one a shortbow and arrows. The firebird is fought without weapon or armour on Entrana.
  {
    name: "Heroes' Quest", aioId: "heroquest", tier: "unlock", skills: { cooking: 53, fishing: 53, herblore: 25, mining: 50 }, combat: 70,
    fights: ["Grip (22, through the arrow slit)", "Jailer (47)", "Chaos druid (13)", "Ice Queen (111)", "Entrana Fire Bird (2)"], food: 16, coins: 7500,
    questPoints: 55, prereqQuests: ["Shield of Arrav", "Merlin's Crystal", "Dragon Slayer", "Lost City", "Druidic Ritual", "Fishing Contest"],
    items: [{ id: 307, qty: 1 }, { id: 313, qty: 30 }, { id: 227, qty: 1 }, { id: 1265, qty: 1, anyOf: [1265, 1267, 1269, 1273, 1271, 1275] }],
    unlocks: "Heroes' Guild Blue Dragon, Dragon battleaxe & Glory recharging"
  },

  // ---- Phase 4A/4B QP Pipeline Quests (auto-activated when QP < 32/55, or always in questMode="all") ---
  { name: "Romeo & Juliet", aioId: "romeojuliet", tier: "qp", skills: {}, items: [], unlocks: "5 QP (Fast F2P QP)" },
  {
    name: "Goblin Diplomacy", aioId: "goblindiplomacy", tier: "qp", skills: {},
    items: [{ id: 288, qty: 3 }, { id: 1767, qty: 1 }, { id: 1769, qty: 1 }],
    unlocks: "5 QP (Fast F2P QP)"
  },
  { name: "Ernest the Chicken", aioId: "ernestchicken", tier: "qp", skills: {}, combat: 10, food: 3, gear: false, items: [], unlocks: "4 QP (Zero-item F2P QP)" },
  {
    name: "Vampire Slayer", aioId: "vampireslayer", tier: "qp", skills: {}, combat: 25, combatSafe: 10, fights: ["Count Draynor"], food: 8,
    items: [{ id: 1917, qty: 1 }, { id: 2347, qty: 1 }],
    unlocks: "3 QP + 4,825 Attack XP"
  },
  // Two of our own bots, one in each gang (activities/quests/questPartner.js): the server lets a member into its own hideout only,
  // so the weapon store key, the Black Arm shield half and one of the two certificates change hands at Varrock Square.
  // Jonny the beard (2) on the Phoenix side; the weaponsmaster (23) guards the crossbows on the Black Arm side.
  {
    name: "Shield of Arrav", aioId: "shieldofarrav", tier: "qp", skills: {}, combat: 20, fights: ["Jonny the beard (2)", "Weaponsmaster (23)"],
    food: 5, coins: 40, items: [],
    unlocks: "1 QP + 600 coins; the gang that Heroes' Quest goes through"
  },
  {
    name: "Black Knights' Fortress", aioId: "blackknightsfortress", tier: "qp", skills: {}, combat: 30, food: 6, questPoints: 12,
    items: [{ id: 1101, qty: 1 }, { id: 1139, qty: 1 }],
    unlocks: "3 QP + 2,500 gp"
  },
  {
    name: "Prince Ali Rescue", aioId: "princealirescue", tier: "qp", skills: {}, combat: 40, food: 8,
    items: [
      { id: 1761, qty: 1 }, { id: 1759, qty: 3 }, { id: 1765, qty: 1 }, { id: 1951, qty: 1 },
      { id: 592, qty: 1 }, { id: 1929, qty: 1 }, { id: 1933, qty: 1 }, { id: 2349, qty: 1 },
      { id: 1013, qty: 1 }, { id: 1917, qty: 3 }, { id: 954, qty: 1 }
    ],
    unlocks: "3 QP + Free Al Kharid gate"
  },
  { name: "Tribal Totem", aioId: "tribaltotem", tier: "qp", skills: { thieving: 21 }, combat: 20, food: 5, gear: false, coins: 130, items: [], unlocks: "1 QP + 17,750 Thieving XP" },
  { name: "Fishing Contest", aioId: "fishingcontest", tier: "qp", skills: { fishing: 10 }, combat: 25, food: 6, gear: false, coins: 80, items: [{ id: 1550, qty: 1 }, { id: 307, qty: 1 }, { id: 952, qty: 1 }], unlocks: "1 QP + 24,370 Fishing XP + tunnel under White Wolf Mountain" },
  { name: "Observatory Quest", aioId: "observatory", tier: "qp", skills: {}, combat: 35, food: 10, items: [{ id: 960, qty: 3 }, { id: 2349, qty: 1 }, { id: 1775, qty: 1 }], unlocks: "2 QP + 22,500 Crafting XP" },
  { name: "Murder Mystery", aioId: "murdermystery", tier: "qp", skills: {}, items: [{ id: 1931, qty: 1 }], unlocks: "3 QP + 1,406 Crafting XP" },
  {
    name: "Biohazard", aioId: "biohazard", tier: "qp", skills: {}, combat: 12, food: 4, gear: false, prereqQuests: ["Plague City"],
    items: [{ id: 426, qty: 1 }, { id: 428, qty: 1 }],
    unlocks: "3 QP + West Ardougne gate"
  },
  {
    name: "Pirate's Treasure", aioId: "piratestreasure", tier: "qp", skills: {}, combat: 5, gear: false, coins: 100,
    items: [{ id: 1005, qty: 1 }, { id: 952, qty: 1 }],
    unlocks: "2 QP (Fast F2P QP)"
  },
  {
    name: "Tree Gnome Village", aioId: "treegnomevillage", tier: "qp", skills: {}, combat: 55, combatSafe: 30, fights: ["Khazard warlord"], food: 14,
    items: [{ id: 1511, qty: 6 }],
    unlocks: "2 QP + Spirit Trees + 11,450 Attack XP"
  },
  // Shut in with all three beasts, combat 70 loses 99 of 100 times in iron and a third in mithril; from 85 mithril is enough.
  { name: "Fight Arena", aioId: "fightarena", tier: "qp", skills: {}, combat: 60, combatNoEscape: 85, combatSafe: 45, fights: ["Khazard Scorpion", "Khazard Ogre", "Bouncer"], food: 16, coins: 10, items: [], unlocks: "2 QP + 12,175 Attack XP + 2,175 Thieving XP" },
  { name: "The Restless Ghost", aioId: "restlessghost", tier: "qp", skills: {}, combat: 7, gear: false, items: [], unlocks: "1 QP + 1,125 Prayer XP" },
  { name: "Cook's Assistant", aioId: "cooksassistant", tier: "qp", skills: {}, items: [], unlocks: "1 QP + 300 Cooking XP" },
  { name: "Sheep Shearer", aioId: "sheepshearer", tier: "qp", skills: {}, items: [], unlocks: "1 QP + 150 Crafting XP" },
  { name: "Imp Catcher", aioId: "impcatcher", tier: "qp", skills: {}, items: [], unlocks: "1 QP + 875 Magic XP" },
  {
    name: "Witch's Potion", aioId: "witchspotion", tier: "qp", skills: {},
    items: [{ id: 221, qty: 1 }, { id: 2146, qty: 1 }],
    unlocks: "1 QP + 325 Magic XP"
  },
  {
    name: "Doric's Quest", aioId: "doricsquest", tier: "qp", skills: { mining: 15 },
    items: [{ id: 434, qty: 6 }, { id: 436, qty: 4 }, { id: 440, qty: 2 }],
    unlocks: "1 QP + 1,300 Mining XP"
  },
  {
    name: "The Knight's Sword", aioId: "knightssword", tier: "qp", skills: { mining: 10 }, combat: 23, food: 8, gear: false,
    items: [{ id: 2325, qty: 1 }, { id: 2351, qty: 2 }],
    unlocks: "1 QP + 12,725 Smithing XP"
  },
  {
    name: "Monk's Friend", aioId: "monksfriend", tier: "qp", skills: {}, combat: 10, food: 3, gear: false,
    items: [{ id: 1937, qty: 1 }, { id: 1511, qty: 1 }],
    unlocks: "1 QP + 2,000 Woodcutting XP"
  },
  {
    name: "Gertrude's Cat", aioId: "gertrudescat", tier: "qp", skills: {}, coins: 100,
    items: [{ id: 1927, qty: 1 }, { id: 327, qty: 1, anyOf: [327, 1552] }],
    unlocks: "1 QP + 1,525 Cooking XP"
  },
  {
    name: "Clock Tower", aioId: "clocktower", tier: "qp", skills: {}, combat: 20, food: 8, gear: false,
    items: [{ id: 1929, qty: 1 }],
    unlocks: "1 QP + 500 coins"
  },
  { name: "Sheep Herder", aioId: "sheepherder", tier: "qp", skills: {}, coins: 100, items: [], unlocks: "4 QP + 3,100 coins" },
  { name: "Dwarf Cannon", aioId: "dwarfcannon", tier: "qp", skills: {}, combat: 20, food: 8, gear: false, coins: 120, items: [], unlocks: "1 QP + 750 Crafting XP + the multicannon" },
  {
    name: "Scorpion Catcher", aioId: "scorpcatcher", tier: "qp", skills: { prayer: 31 }, combat: 50, food: 20, coins: 450, items: [],
    unlocks: "1 QP + 6,625 Strength XP"
  },
  {
    name: "Holy Grail", aioId: "holygrail", tier: "qp", skills: { attack: 20 }, combat: 60, food: 20, coins: 900, prereqQuests: ["Merlin's Crystal"], items: [],
    unlocks: "2 QP + 11,000 Prayer XP + 15,300 Defence XP"
  },
  {
    name: "Digsite Quest", aioId: "digsite", tier: "qp", skills: { agility: 10, herblore: 10, thieving: 25 }, combat: 25, food: 8, gear: false,
    prereqQuests: ["Druidic Ritual"], coins: 100,
    items: [{ id: 1978, qty: 1 }, { id: 229, qty: 1 }, { id: 233, qty: 1 }, { id: 590, qty: 1 }, { id: 1755, qty: 1 }],
    unlocks: "2 QP + 15,300 Mining XP + 2,000 Herblore XP + 2 gold bars"
  },
  {
    name: "Shades of Mortton", aioId: "mortton", tier: "qp", skills: { crafting: 20, herblore: 15, firemaking: 5 }, combat: 55, food: 15,
    prereqQuests: ["Priest in Peril", "Druidic Ritual"], coins: 6000,
    items: [{ id: 590, qty: 1 }, { id: 592, qty: 2 }, { id: 1511, qty: 1 }],
    unlocks: "3 QP + 2,000 Crafting XP + 2,000 Herblore XP"
  },
  { name: "Hazeel Cult", aioId: "hazeelcult", tier: "qp", skills: {}, combat: 12, food: 4, gear: false, items: [], unlocks: "1 QP + 1,500 Thieving XP" },
  {
    name: "Sea Slug", aioId: "seaslug", tier: "qp", skills: { firemaking: 30 },
    items: [{ id: 1941, qty: 1 }],
    unlocks: "1 QP + 7,175 Fishing XP"
  },
  {
    name: "Jungle Potion", aioId: "junglepotion", tier: "qp", skills: { herblore: 3 }, combat: 35, food: 8, gear: false,
    prereqQuests: ["Druidic Ritual"], items: [],
    unlocks: "1 QP + 775 Herblore XP + Shilo Village prerequisite"
  },
  {
    name: "Demon Slayer", aioId: "demonslayer", tier: "qp", skills: {}, combat: 30, food: 8,
    items: [{ id: 526, qty: 25 }, { id: 1925, qty: 1, anyOf: [1929, 1925] }],
    unlocks: "3 QP + Silverlight"
  },
  {
    name: "Witch's House", aioId: "witchshouse", tier: "qp", skills: {}, combat: 45, fights: ["Witches experiment", "Witches experiment second form", "Witches experiment third form", "Witches experiment fourth form"], food: 14,
    items: [{ id: 1059, qty: 1 }, { id: 1985, qty: 1 }],
    unlocks: "4 QP + 6,325 Hitpoints XP"
  },
  {
    name: "Nature Spirit", aioId: "druidspirit", tier: "qp", skills: { crafting: 18, smithing: 20, mining: 20 }, combat: 30, food: 12,
    prereqQuests: ["Priest in Peril", "The Restless Ghost"], items: [{ id: 2961, qty: 1, anyOf: [2961, 2963] }],
    unlocks: "2 QP + 3,000 Crafting, 2,000 Hitpoints and 2,000 Defence XP + Mort Myre"
  },
  {
    name: "Temple of Ikov", aioId: "ikov", tier: "qp", skills: { thieving: 42, ranged: 40 }, combat: 60, fights: ["Fire Warrior (84)", "Lucien (14)"], food: 24,
    items: [{ id: 36, qty: 1, anyOf: [36, 33] }, { id: 590, qty: 1 }, { id: 946, qty: 1 }, { id: 225, qty: 20 }, { id: 857, qty: 1, anyOf: [857, 855, 861, 859] }],
    unlocks: "1 QP + 10,500 Ranged and 8,000 Fletching XP + boots of lightness"
  },
  {
    name: "Tai Bwo Wannai Trio", aioId: "tbwt", tier: "qp", skills: { cooking: 30, firemaking: 30, fishing: 65 }, combat: 50, fights: ["Jogre (53)"], food: 18, coins: 500,
    prereqQuests: ["Jungle Potion"],
    items: [
      { id: 303, qty: 1 }, { id: 946, qty: 1 }, { id: 233, qty: 1 }, { id: 590, qty: 1 }, { id: 401, qty: 1 }, { id: 841, qty: 1, anyOf: [841, 839, 843, 845, 847, 849, 851, 853] },
      { id: 882, qty: 30, anyOf: [882, 884, 886] }, { id: 3034, qty: 2, anyOf: [3034, 3032, 3036] }, { id: 1239, qty: 1, anyOf: [1239, 1241, 1243, 1245, 1247, 3171, 3172, 3173, 3174, 3175] }
    ],
    unlocks: "2 QP + 2,000 gold + 5,000 Cooking and Fishing, 2,500 Attack and Strength XP + Karambwan"
  },
  // Berry is only fought when Troll Stronghold was finished without opening Mad Eadgar's cell. Pineapple chunks may be a
  // pineapple and the knife; the ranarr potion (unf) may be a ranarr weed and a vial of water.
  {
    name: "Eadgar's Ruse", aioId: "eadgar", tier: "qp", skills: { herblore: 31, agility: 15, prayer: 43 }, combat: 65, fights: ["Berry"], food: 10, coins: 100,
    prereqQuests: ["Druidic Ritual", "Troll Stronghold", "Fishing Contest"],
    items: [
      { id: 1511, qty: 2 }, { id: 2138, qty: 5 }, { id: 1947, qty: 10 }, { id: 2116, qty: 1, anyOf: [2116, 2114] }, { id: 2015, qty: 1, anyOf: [2015, 2019, 2021, 2017] },
      { id: 946, qty: 1 }, { id: 590, qty: 1 }, { id: 233, qty: 1 }, { id: 99, qty: 1 }, { id: 2434, qty: 8, anyOf: [2434, 139, 141, 143] }
    ],
    unlocks: "1 QP + 11,000 Herblore xp + Trollheim Teleport"
  },
  // The weapons are handed over from the pack, never worn. Six planks (three for the boatman, three rungs), thirty nails and a
  // hammer mend the bridge; the druid pouch needs five charges for the boatman and is refilled with the blessed sickle.
  {
    name: "In Search of the Myreque", aioId: "myreque", tier: "qp", skills: { agility: 25 }, combat: 70, fights: ["Skeleton Hellhound (97)"], food: 15, coins: 100,
    prereqQuests: ["Nature Spirit"],
    items: [
      { id: 1295, qty: 1 }, { id: 1281, qty: 2 }, { id: 1207, qty: 1 }, { id: 1424, qty: 1 }, { id: 1339, qty: 1 },
      { id: 960, qty: 6 }, { id: 1539, qty: 30 }, { id: 2347, qty: 1 }, { id: 2958, qty: 5 }
    ],
    unlocks: "2 QP + 600 Attack, Defence, Strength, Hitpoints and Crafting xp + the quick route to Mort'ton"
  },
  // No fight but the boss: Treus Dayth (95) throws the room's machinery, so Protect from Missiles and food count more than
  // gear. The Zealot's key is picked from his pocket; a chisel comes from the bank or the crates by the lift.
  {
    name: "Haunted Mine", aioId: "hauntedmine", tier: "qp", skills: { agility: 15, crafting: 35, magic: 35 }, combat: 70, fights: ["Treus Dayth (95)"], food: 20,
    prereqQuests: ["Priest in Peril", "Nature Spirit"], // the gate into Mort Myre stays shut before it
    items: [{ id: 1755, qty: 1 }, { id: 562, qty: 60 }, { id: 556, qty: 200 }, { id: 554, qty: 260 }],
    unlocks: "2 QP + 22,000 Strength xp + Salve shard (the Salve amulet with a ball of wool)"
  },
  // Fossegrimen wants a raw shark, sea turtle or manta ray, and the one shop with a shark in stock is Rufus' in Canifis; the
  // server itself asks for no other quest. 5,000 coins buy Askeladden's promise, the rest the kegs and a beer. Koschei is
  // fought unarmed and three times in a row, which is what the combat level and most of the food are for.
  {
    name: "The Fremennik Trials", aioId: "viking", tier: "qp", skills: { woodcutting: 40, crafting: 40, fletching: 25 }, combat: 65,
    fights: ["The Draugen (69)", "Koschei the deathless"], food: 20, coins: 5400, prereqQuests: ["Priest in Peril"],
    items: [
      { id: 383, qty: 1, anyOf: [383, 395, 389] }, { id: 946, qty: 1 }, { id: 590, qty: 1 }, { id: 1351, qty: 1, anyOf: [1351, 1349, 1353, 1361, 1355, 1357] }
    ],
    unlocks: "3 QP + 28,124 xp in ten skills + Rellekka's shops and the ship to Miscellania"
  },
  // Agility 35 is the outpost pipe on the way to Gunnjorn, behind the barcrawl's gate (its drinks and boats are the coins).
  // Magic and Prayer are what the fights ask, not the server: the mother (100) is hurt by each element in turn, by a weapon
  // or by arrows, never by the same thing for long, and without Protect from Missiles she throws for 24. With Magic 59 she
  // dies in about 155 ticks. The wall keeps a blade, an arrow and one of each elemental rune.
  {
    name: "Horror from the Deep", aioId: "horror", tier: "qp", skills: { agility: 35, magic: 59, prayer: 40 }, combat: 55,
    fights: ["Dagannoth (100)", "Dagannoth mother (100)"], food: 18, gear: false, coins: 450,
    items: [
      { id: 960, qty: 2 }, { id: 1539, qty: 8 }, { id: 2347, qty: 1 }, { id: 1939, qty: 1 }, { id: 1775, qty: 1 }, { id: 590, qty: 1 },
      { id: 1205, qty: 1, anyOf: [1205, 1277, 1321, 1203, 1279, 1323] }, { id: 882, qty: 1, anyOf: [882, 884, 886, 888, 890, 892] },
      { id: 560, qty: 70 }, { id: 556, qty: 221 }, { id: 555, qty: 31 }, { id: 557, qty: 41 }, { id: 554, qty: 51 }
    ],
    unlocks: "2 QP + 46,620 Magic, Strength and Ranged xp + a god book casket (Jossik opens it)"
  },
  // King Vargas sees only members of the Heroes' Guild. The server courts by gender: the Princess takes a bow as her second
  // gift, the Prince a cake (taken from the Ardougne baker's stall when none is banked, so only the bow is asked here). A gold
  // ring proposes; Pirate's Treasure leaves one. The iron bar and a log become the King's pen, and coal mined on the island
  // wins the people's support (Mining 30 and a pickaxe; without them 15 gp flowers, about 128 of them). No fight, no food.
  {
    name: "Throne of Miscellania", aioId: "throne", tier: "qp", skills: { mining: 30 }, gear: false, coins: 100,
    prereqQuests: ["The Fremennik Trials", "Heroes' Quest"],
    items: [
      { id: 2351, qty: 1 }, { id: 1511, qty: 1, anyOf: [1511, 1521, 1519, 1517, 1515, 1513, 2862] },
      { id: 1635, qty: 1, anyOf: [1635, 1637, 1639, 1641, 1643, 2570] },
      { id: 841, qty: 1, anyOf: [841, 839, 843, 845, 849, 847, 853, 851, 857, 855, 861, 859] },
      { id: 1265, qty: 1, anyOf: [1265, 1267, 1269, 1273, 1271, 1275] }
    ],
    unlocks: "1 QP + the Kingdom of Miscellania (Managing Miscellania)"
  },
  // The server asks for Ranged 25 only. Agility is what the ledge asks: at 30 two of three tries end in the rat pit, for five
  // hitpoints and another way round. Thieving 50 opens a shortcut past five bridges. No bank between the cave mouth and the end.
  {
    name: "Underground Pass", aioId: "upass", tier: "qp", skills: { ranged: 25, agility: 30 }, combat: 70,
    fights: ["Sir Jerro (62)", "Sir Carl (62)", "Sir Harry (62)", "Othainian (91)", "Doomion (91)", "Holthion (91)", "Kalrag (89)"],
    food: 15, coins: 100, prereqQuests: ["Biohazard"],
    items: [
      { id: 954, qty: 2 }, { id: 952, qty: 1 }, { id: 1925, qty: 1 }, { id: 590, qty: 1 },
      { id: 841, qty: 1, anyOf: [841, 839, 843, 845, 849, 847] }, { id: 882, qty: 8 }
    ],
    unlocks: "5 QP + 30,000 Agility and Attack XP + Iban's staff"
  },
  // The server asks for Agility 56 (every dense forest) and Crafting 10 (the loom); the limestone rock asks Mining 10. Combat
  // is ours: one of Tyras's men (110, 110 hitpoints) has to die. The forest has no bank, the way in is the Underground Pass
  // end to end (ropes, spade, a bow and arrows for the bridge, as there), and the bomb is half made in the forest and half
  // on the mainland (Ardougne's furnace, Rimmington's still, which burns about seven coal), so the pass is walked twice.
  {
    name: "Regicide", aioId: "regicide", tier: "qp", skills: { agility: 56, crafting: 10, mining: 10 }, combat: 75,
    fights: ["Tyras guard (110)"], food: 12, coins: 100, prereqQuests: ["Underground Pass"],
    items: [
      { id: 954, qty: 6 }, { id: 952, qty: 1 }, { id: 590, qty: 1 }, { id: 841, qty: 1, anyOf: [841, 839, 843, 845, 849, 847] }, { id: 882, qty: 20 },
      { id: 1759, qty: 4 }, { id: 233, qty: 1 }, { id: 1931, qty: 1 }, { id: 453, qty: 14 },
      { id: 1265, qty: 1, anyOf: [1265, 1267, 1269, 1273, 1271, 1275] }
    ],
    unlocks: "3 QP + 13,750 Agility XP + 15,000 coins + Tirannwn (the Arandar pass, the elves' camp)"
  },
  // Toban wants dragon bones. The shaman enclave holds blue dragons (dragonfire) and greater demons between the shamans, so
  // an anti-dragon shield is worn when one is owned. The skavid caves need a lit light: a banked one, else the candle that
  // spawns lit inside the Watchtower. The gold bar pays the east gate when skavid cave 6 cannot be reached past the battlement.
  {
    name: "Watch Tower", aioId: "watchtower", tier: "qp", skills: { magic: 14, mining: 40, herblore: 14, thieving: 15, agility: 25 },
    combat: 70, fights: ["Gorad (68)"], food: 14, coins: 300,
    items: [
      { id: 536, qty: 1 }, { id: 954, qty: 2 }, { id: 560, qty: 1 }, { id: 2357, qty: 1 }, { id: 249, qty: 1, anyOf: [249, 91] }, { id: 227, qty: 1 },
      { id: 530, qty: 1 }, { id: 233, qty: 1 }, { id: 1265, qty: 1, anyOf: [1265, 1267, 1269, 1273, 1271, 1275] }
    ],
    unlocks: "4 QP + 15,300 Magic XP + 5,000 coins + Watchtower Teleport"
  },
  // Karamja has no bank until this quest opens Shilo's, so the whole kit is packed at Ardougne first: spade, a light (or a
  // candle and tinderbox), rope, chisel, bronze bar and hammer for the wire (Smithing 4 at the Tai Bwo Wannai anvil), 3 bones.
  {
    name: "Shilo Village", aioId: "shilo", tier: "qp", skills: { crafting: 20, agility: 32, smithing: 4 }, combat: 75,
    fights: ["Nazastarool (91)", "Nazastarool (68)", "Nazastarool (93)"], food: 20, coins: 120, prereqQuests: ["Jungle Potion"],
    items: [
      { id: 952, qty: 1 }, { id: 954, qty: 1 }, { id: 1755, qty: 1 }, { id: 2347, qty: 1 }, { id: 2349, qty: 1, anyOf: [2349, 1794] },
      { id: 36, qty: 1, anyOf: [36, 33, 32, 594] }, { id: 590, qty: 1 }, { id: 526, qty: 3 }
    ],
    unlocks: "2 QP + 3,875 Crafting XP + Shilo Village (bank, furnace, cart to Brimhaven)"
  },
  // The wax is fetched from the hive near Catherby during the quest. Protect from Melee (Prayer 43) makes the ice trolls and
  // Arrg harmless but for his thrown rocks; without it he wins about every eighth fight at combat 80.
  {
    name: "Troll Romance", aioId: "trollromance", tier: "qp", skills: { agility: 28 }, combat: 80, fights: ["Arrg (113)"], food: 18, coins: 100,
    prereqQuests: ["Troll Stronghold"],
    items: [{ id: 1517, qty: 1, anyOf: [1517, 1515] }, { id: 2351, qty: 1 }, { id: 954, qty: 1 }, { id: 1925, qty: 1, anyOf: [1925, 30] }, { id: 1939, qty: 1 }, { id: 1887, qty: 1 }],
    unlocks: "2 QP + 8,000 Agility and 4,000 Strength XP + a diamond, two rubies and four emeralds, uncut"
  },
  // The Karamjan monkey's bones are hunted on the way to the shipyard. The server asks for no skill, but thieving opens the jail
  // sooner, and Prayer 43 takes the sting out of the archers, the dungeon and half of the demon's blows. The dungeon is walked
  // three times among level 142 skeletons, hence the prayer potions; the second bar and ball of wool are for after a death.
  {
    name: "Monkey Madness", aioId: "monkeymadness", tier: "qp", skills: { prayer: 43, ranged: 50 }, combat: 85, fights: ["Jungle Demon (195)"], food: 24, coins: 120,
    prereqQuests: ["The Grand Tree", "Tree Gnome Village"],
    items: [{ id: 2357, qty: 2 }, { id: 1759, qty: 2 }, { id: 841, qty: 1, anyOf: [841, 843, 849, 853, 857, 861] }, { id: 884, qty: 300, anyOf: [884, 886, 888, 890, 892] }, { id: 2446, qty: 1, anyOf: [2446, 175, 177, 179] }, { id: 2434, qty: 8, anyOf: [2434, 139, 141, 143] }],
    unlocks: "3 QP + 10,000 coins + three diamonds + the Royal Guard training (35,000 and 20,000 combat XP) from Daero"
  },
  // Everything else comes from Shantay's shop and the bank: two desert outfits, waterskins, passes, bronze bars, feathers, a hammer.
  {
    name: "The Tourist Trap", aioId: "touristtrap", tier: "qp", skills: { fletching: 10, smithing: 20 }, combat: 40, fights: ["Mercenary Captain"], food: 8, coins: 600,
    items: [],
    unlocks: "2 QP + 2 x 4,650 xp (Fletching, Agility, Smithing or Thieving) + dart fletching"
  },
  {
    name: "The Grand Tree", aioId: "grandtree", tier: "qp", skills: { agility: 25 }, combat: 80, fights: ["Black Demon (172)"], food: 20, coins: 1060,
    // 60 coins bring the bot back off Karamja after the glider; 1000 more pay Femi if her boxes were ever refused at the gate.
    items: [],
    unlocks: "5 QP + 7,900 Agility, 18,400 Attack and 2,150 Magic XP + gnome gliders and the spirit tree"
  },
  {
    name: "Big Chompy Bird Hunting", aioId: "chompybird", tier: "qp", skills: { fletching: 5, cooking: 30, ranged: 30, crafting: 5 }, combat: 45, fights: ["Wolf (64)"], food: 10, coins: 150,
    // Arrow tips come from the Feldip wolves, shafts from achey trees; Bugs sells the knife and chisel and Fycie 25 feathers only at the first stage.
    items: [{ id: 1351, qty: 1, anyOf: [1351, 1349, 1353, 1361, 1355, 1357, 1359] }, { id: 946, qty: 1 }, { id: 1755, qty: 1 }, { id: 314, qty: 30 }],
    unlocks: "2 QP + 262 Fletching, 1,470 Cooking and 735 Ranged XP + an ogre bow and chompy hunting"
  },
  {
    name: "Elemental Workshop", aioId: "elementalworkshop", tier: "qp", skills: { mining: 20, smithing: 20, crafting: 20 }, combat: 35, fights: ["Earth elemental"], food: 8,
    items: [{ id: 2347, qty: 1 }, { id: 946, qty: 1 }, { id: 1734, qty: 1 }, { id: 453, qty: 4 }, { id: 1265, qty: 1, anyOf: [1267, 1265, 1269, 1273, 1271, 1275] }],
    unlocks: "1 QP + 5,000 Crafting and Smithing XP"
  },
  // The skills are what legends_journal.rs2 lists (all checked again by the scripts that use them: the map Crafting 50,
  // lockpick gate Thieving 50, boulders Mining 52, strength gate Strength 50, the walls and ledges Agility 50, the bowl
  // Smithing 50, Gujuo's blessing Prayer 42, the magic gate a Charge Water Orb at Magic 56, the Yommi tree Herblore 45 and
  // Woodcutting 50). Combat is ours: Nezikchened (187) three times, the Viyeldi guardians (106, 100, 92), all fought with
  // Protect from Melee, which is why prayer potions are asked (the demon takes 90%, 18 points and 75% of the prayer as he
  // comes). Kharazi has no bank: each leg is packed at Shilo's. Two orbs and casts: the magic gate eats one per trip down.
  // The seven cut gems for the gem room are mined at the Shilo gem rocks when none are banked; Obli's store in Shilo sells
  // the papyrus, charcoal, machete, rope, hammer, chisel and vial of water. Soul runes come only from the Magic Guild (66).
  {
    name: "Legends Quest", aioId: "legends", tier: "qp",
    skills: { magic: 66, mining: 52, agility: 50, crafting: 50, smithing: 50, strength: 50, thieving: 50, woodcutting: 50, herblore: 45, prayer: 42 },
    combat: 85, fights: ["Nezikchened (187) three times", "San Tojalon (106)", "Irvig Senay (100)", "Ranalph Devere (92)"], food: 16, coins: 2000,
    questPoints: 107, prereqQuests: ["Heroes' Quest", "Family Crest", "Shilo Village", "Underground Pass", "Waterfall Quest"],
    items: [
      { id: 1359, qty: 1 }, { id: 1523, qty: 1 }, { id: 567, qty: 2 }, { id: 564, qty: 6 }, { id: 555, qty: 60 },
      { id: 566, qty: 1 }, { id: 558, qty: 1 }, { id: 557, qty: 1 }, { id: 563, qty: 2 }, { id: 2357, qty: 6 },
      { id: 1265, qty: 1, anyOf: [1265, 1267, 1269, 1273, 1271, 1275] }, { id: 2434, qty: 4, anyOf: [2434, 139, 141, 143] }
    ],
    unlocks: "4 QP + four lots of 7,650 xp from Radimus (Prayer unless the legendsReward setting names others) + the Legends' Guild"
  }
];

// Quests marked `untested` have not been played on the test server yet; only the test bench turns them on.
if (!globalThis.MAXPLANNER_UNTESTED_QUESTS) {
  for (let i = QUEST_CATALOG.length - 1; i >= 0; i--) {
    if (QUEST_CATALOG[i].untested)
      QUEST_CATALOG.splice(i, 1);
  }
}

export function isQuestComplete(status) {
  if (status === true)
    return true;
  const s = String(status ?? "").toLowerCase();
  return s === "complete" || s === "completed" || s === "finished";
}

export function isQuestNotStarted(status) {
  const s = String(status ?? "").toLowerCase().replace(/[\s_-]+/g, "");
  return s === "notstarted";
}

// Normalizes rs2b0t ABI QuestStatus ('notStarted' | 'inProgress' | 'complete' | 'unknown')
// into canonical snake_case ('not_started' | 'in_progress' | 'complete' | 'unknown') for all 34 native quests.
export function normalizeQuestStatus(status) {
  if (isQuestComplete(status))
    return "complete";
  const s = String(status ?? "").toLowerCase().replace(/[\s_-]+/g, "");
  if (s === "notstarted")
    return "not_started";
  if (s === "inprogress" || s === "started")
    return "in_progress";
  return "unknown";
}

// A started quest may already have had its items handed in, so its handler decides what is still needed.
// The full list only applies again once that handler has stopped for missing items (`itemsShort`).
// Skills and items a quest needs at these levels; some fights need more preparation from a weaker account.
export function questRequirements(quest, levelOf) {
  const weak = !!quest.weak && Math.min(levelOf("attack"), levelOf("strength")) < quest.weak.below;
  return {
    skills: { ...quest.skills, ...(weak ? quest.weak.skills : null) },
    items: [...(quest.items ?? []), ...(weak ? quest.weak.items : [])]
  };
}

export function meleeCombatLevel(levelOf) {
  const base = (levelOf("defence") + levelOf("hitpoints") + Math.floor(levelOf("prayer") / 2)) / 4;
  return Math.floor(base + (levelOf("attack") + levelOf("strength")) * 0.325);
}

var questSafespots = {};

export function registerQuestSafespots(table) {
  questSafespots = table;
}

// Level and number of shots needed to win every fight of a quest from a safe spot in this style, or null.
export function questStylePlan(quest, style) {
  const spots = questSafespots[quest.aioId];
  if (!spots || !quest.fights?.length)
    return null;
  let level = 1;
  let shots = 0;
  for (const npc of quest.fights) {
    const spot = spots.find((e) => e.npcs.includes(npc) && e.styles.includes(style));
    if (!spot)
      return null;
    level = Math.max(level, (style === "magic" ? spot.minMagic : spot.minRanged) ?? 1);
    shots += spot.shots ?? 100;
  }
  return { style, level, shots };
}

// Styles this account can already use to win the quest's fights from safe spots.
export function questSafeStyles(quest, levelOf) {
  if (meleeCombatLevel(levelOf) < (quest.combatSafe ?? 0))
    return [];
  return ["magic", "ranged"].map((style) => questStylePlan(quest, style)).filter((plan) => plan && levelOf(plan.style) >= plan.level);
}

// How strong an account should be before it starts a quest with a dangerous fight.
export function questCombatShort(quest, levelOf) {
  if (!quest.combat)
    return null;
  const have = meleeCombatLevel(levelOf);
  return have < quest.combat && questSafeStyles(quest, levelOf).length === 0 ? `melee combat ${have}/${quest.combat}` : null;
}

export function questNeedsFullKit(quest, status, itemsShort = null) {
  return normalizeQuestStatus(status) !== "in_progress" || !!itemsShort?.has(quest.aioId);
}

// The quest tab spells these differently from the catalogue; without this they read as "unknown" and never start.
var QUEST_TAB_ALIASES = {
  "black knight's fortress": "black knights' fortress",
  "rune mysteries quest": "rune mysteries",
  "hero's quest": "heroes' quest",
  "sea slug quest": "sea slug"
};

export var normQuest = (name) => {
  const key = String(name ?? "").replace(/@\w+@/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  return QUEST_TAB_ALIASES[key] ?? key;
};

// Quest start locations (used for side-of-mountain gating and HUD/log summaries).
export var QUEST_START = {
  "rune mysteries": { who: "Duke Horacio", where: "Lumbridge Castle, first floor", tile: new Tile(3212, 3220, 1) },
  "druidic ritual": { who: "Kaqemeex", where: "Taverley stone circle", tile: new Tile(2924, 3486, 0) },
  "priest in peril": { who: "King Roald", where: "Varrock Palace", tile: new Tile(3222, 3476, 0) },
  "lost city": { who: "the adventurers in Lumbridge Swamp", where: "Lumbridge Swamp", tile: new Tile(3145, 3202, 0) },
  "dragon slayer": { who: "the Guildmaster", where: "Champions' Guild", tile: new Tile(3191, 3359, 0) },
  "family crest": { who: "Dimintheis", where: "south Varrock", tile: new Tile(3279, 3404, 0) },
  "death plateau": { who: "Denulth", where: "Burthorpe", tile: new Tile(2896, 3528, 0) },
  "troll stronghold": { who: "Denulth", where: "Burthorpe", tile: new Tile(2896, 3528, 0) },
  "waterfall quest": { who: "Almera", where: "Baxtorian Falls", tile: new Tile(2521, 3495, 0) },
  "shield of arrav": { who: "Reldo (Phoenix Gang) or the Tramp (Black Arm Gang), one bot each", where: "Varrock Palace library / the alley by the Blue Moon Inn", tile: new Tile(3209, 3495, 0) },
  "heroes' quest": { who: "Achietties", where: "Burthorpe Heroes' Guild", tile: new Tile(2904, 3511, 0) },
  "romeo & juliet": { who: "Romeo", where: "Varrock Square", tile: new Tile(3211, 3422, 0) },
  "goblin diplomacy": { who: "General Bentnoze", where: "Goblin Village", tile: new Tile(2957, 3512, 0) },
  "ernest the chicken": { who: "Veronica", where: "Draynor Manor", tile: new Tile(3110, 3329, 0) },
  "vampire slayer": { who: "Morgan", where: "Draynor Village", tile: new Tile(3098, 3268, 0) },
  "black knights' fortress": { who: "Sir Amik Varze", where: "White Knights' Castle F2", tile: new Tile(2959, 3338, 2) },
  "prince ali rescue": { who: "Hassan", where: "Al Kharid Palace", tile: new Tile(3298, 3163, 0) },
  "pirate's treasure": { who: "Redbeard Frank", where: "Port Sarim", tile: new Tile(3053, 3251, 0) },
  "the restless ghost": { who: "Father Aereck", where: "Lumbridge Church", tile: new Tile(3243, 3206, 0) },
  "cook's assistant": { who: "Cook", where: "Lumbridge Castle Kitchen", tile: new Tile(3207, 3214, 0) },
  "sheep shearer": { who: "Fred the Farmer", where: "Lumbridge Farm", tile: new Tile(3189, 3272, 0) },
  "imp catcher": { who: "Wizard Mizgog", where: "Wizards' Tower F2", tile: new Tile(3103, 3163, 2) },
  "witch's potion": { who: "Hetty", where: "Rimmington", tile: new Tile(2968, 3205, 0) },
  "doric's quest": { who: "Doric", where: "North of Falador", tile: new Tile(2951, 3451, 0) },
  "the knight's sword": { who: "Squire", where: "Falador Castle", tile: new Tile(2977, 3343, 0) },
  "merlin's crystal": { who: "King Arthur", where: "Camelot Castle", tile: new Tile(2763, 3513, 0) },
  "murder mystery": { who: "Guard", where: "Sinclair Mansion", tile: new Tile(2741, 3561, 0) },
  "plague city": { who: "Edmond", where: "East Ardougne", tile: new Tile(2568, 3333, 0) },
  "biohazard": { who: "Elena", where: "East Ardougne", tile: new Tile(2592, 3336, 0) },
  "tree gnome village": { who: "King Bolren", where: "Tree Gnome Village", tile: new Tile(2541, 3170, 0) },
  "tribal totem": { who: "Kangai Mau", where: "Brimhaven", tile: new Tile(2791, 3182, 0) },
  "fishing contest": { who: "Mountain Dwarf", where: "White Wolf Mountain tunnel", tile: new Tile(2820, 3486, 0) },
  "observatory quest": { who: "Observatory professor", where: "Observatory reception", tile: new Tile(2438, 3186, 0) },
  "fight arena": { who: "Lady Servil", where: "Fight Arena", tile: new Tile(2565, 3199, 0) },
  "monk's friend": { who: "Brother Omad", where: "Ardougne Monastery", tile: new Tile(2606, 3211, 0) },
  "gertrude's cat": { who: "Gertrude", where: "West of Varrock", tile: new Tile(3151, 3413, 0) },
  "hazeel cult": { who: "Ceril Carnillean", where: "Carnillean Mansion", tile: new Tile(2569, 3275, 0) },
  "clock tower": { who: "Brother Kojo", where: "Clock Tower, south of Ardougne", tile: new Tile(2569, 3249, 0) },
  "sheep herder": { who: "Councillor Halgrive", where: "East Ardougne, near the zoo", tile: new Tile(2617, 3299, 0) },
  "dwarf cannon": { who: "Dwarf Commander", where: "north-west of the Fishing Guild", tile: new Tile(2571, 3463, 0) },
  "scorpion catcher": { who: "Thormac", where: "Sorcerers' Tower, top floor", tile: new Tile(2702, 3405, 3) },
  "digsite quest": { who: "Examiner", where: "Exam Centre south of the digsite", tile: new Tile(3360, 3343, 0) },
  "shades of mortton": { who: "Herbi Flax's diary", where: "Mort'ton", tile: new Tile(3481, 3278, 0) },
  "holy grail": { who: "King Arthur", where: "Camelot Castle", tile: new Tile(2764, 3515, 0) },
  "sea slug": { who: "Caroline", where: "Witchaven", tile: new Tile(2717, 3303, 0) },
  "demon slayer": { who: "Gypsy Aris", where: "Varrock Square", tile: new Tile(3203, 3424, 0) },
  "witch's house": { who: "the boy", where: "north of Taverley", tile: new Tile(2928, 3455, 0) },
  "tai bwo wannai trio": { who: "Timfraku", where: "his hut in Tai Bwo Wannai on Karamja", tile: new Tile(2780, 3087, 1) },
  "temple of ikov": { who: "Lucien", where: "the Flying Horse Inn in Ardougne", tile: new Tile(2573, 3321, 0) },
  "nature spirit": { who: "Drezel", where: "the mausoleum under Paterdomus", tile: new Tile(3405, 3507, 0) },
  "elemental workshop": { who: "the bookcase", where: "Seers' Village", tile: new Tile(2715, 3481, 0) },
  "the grand tree": { who: "King Narnode Shareen", where: "the Grand Tree, Gnome Stronghold", tile: new Tile(2466, 3497, 0) },
  "big chompy bird hunting": { who: "Rantz", where: "east of Gu'Tanoth in the Feldip Hills", tile: new Tile(2630, 2981, 0) },
  "jungle potion": { who: "Trufitus", where: "Tai Bwo Wannai", tile: new Tile(2809, 3085, 0) },
  "the tourist trap": { who: "Irena", where: "just south of the Shantay Pass", tile: new Tile(3303, 3113, 0) },
  "eadgar's ruse": { who: "Sanfew", where: "upstairs in the Taverley herblore shop", tile: new Tile(2899, 3429, 1) },
  "in search of the myreque": { who: "Vanstrom Klause", where: "the Hair of the Dog inn, Canifis", tile: new Tile(3503, 3477, 0) },
  "haunted mine": { who: "the Zealot", where: "outside the mines south-west of Mort'ton", tile: new Tile(3444, 3258, 0) },
  "the fremennik trials": { who: "Brundt the Chieftain", where: "the longhall in Rellekka", tile: new Tile(2659, 3669, 0) },
  "underground pass": { who: "King Lathas", where: "upstairs in Ardougne Castle", tile: new Tile(2578, 3293, 1) },
  "throne of miscellania": { who: "King Vargas", where: "Miscellania castle, first floor, by the ship from the Sailor in Rellekka", tile: new Tile(2501, 3859, 1) },
  "regicide": { who: "the King's messenger, then King Lathas", where: "the messenger finds us after a login with Underground Pass done; Lathas is upstairs in Ardougne Castle", tile: new Tile(2578, 3293, 1) },
  "horror from the deep": { who: "Larrissa", where: "the lighthouse north of the Barbarian Outpost", tile: new Tile(2508, 3635, 0) },
  "shilo village": { who: "Mosol Rei", where: "outside Shilo Village in southern Karamja", tile: new Tile(2883, 2951, 0) },
  "monkey madness": { who: "King Narnode Shareen", where: "the Grand Tree, Gnome Stronghold", tile: new Tile(2466, 3497, 0) },
  "troll romance": { who: "Ug", where: "the middle floor of the Troll Stronghold", tile: new Tile(2828, 10066, 1) },
  "legends quest": { who: "Radimus Erkle", where: "his study in the Legends' Guild north of Ardougne; the gate guard lets us in", tile: new Tile(2725, 3368, 0) },
  "watch tower": { who: "the Watchtower wizard", where: "the top floor of the Yanille Watchtower", tile: new Tile(2549, 3112, 2) }
};

// Reusable tools, moulds and staves are NOT destroyed by skilling so they are never locked out of bank plans.
export var REUSABLE_QUEST_TOOL_IDS = new Set([1349, 1351, 1353, 1355, 1357, 1359, 1361, 1265, 1267, 1269, 1271, 1273, 1275, 233, 301, 303, 307, 590, 946, 952, 1005, 1101, 1139, 1387, 1592, 1595, 1597, 1733, 1735, 1755, 1785, 2347]);
