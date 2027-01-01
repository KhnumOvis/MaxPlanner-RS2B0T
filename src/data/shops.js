// src/data/shops.js: The one shop list: where each shop is, who may go in, what it sells and for how much
import { Tile } from "@rs2b0t/api";

// Goods. The price is a little above what one piece costs with a full shelf, so that nobody comes with too few coins. `stock` (a full shelf) and `restock` (game ticks until one more
// piece is there) are those of the server; without them the shelf is not known, which is not the same
// as empty. A `tile` in the last argument is another place to stand for that item.
const item = (id, name, price, extra = {}) => ({ id, name, price, stackable: false, ...extra });
const stack = (id, name, price, extra = {}) => ({ id, name, price, stackable: true, ...extra });
// Few on the shelf and expensive: the Quartermaster alone goes there (`qmOnly`).
const slow = (id, name, price, stock, restock, extra = {}) => ({ id, name, price, stackable: false, qmOnly: true, stock, restock, ...extra });
// Sold there, but nobody has checked the price: only for bots that fetch their own tools, not in SHOP_OPTIONS.
const unpriced = (id, name) => ({ id, name, price: null });

// `area`: the side of White Wolf Mountain, or Karamja. `needs`: what it takes to be let in ({ skill, quest, qp }); left out: open
// to everyone. `visit`: how to get to the keeper and to the goods (stairs, door, talk) where a plain "Trade" does not do.
// `climb`: how much dearer each piece taken makes the next one, in thousandths; left out: always the same price.
// `onlyNearby`: only for bots that are in that area anyway; distances do not count the boat, so others would sail there for a pot.
// Shops that sell the same thing: which comes first here only matters if both are exactly as far away.
// tests/r36-shop-list.mjs checks every entry.
export var SHOPS = {
  candleMaker: {
    npc: "Candle maker", tile: new Tile(2800, 3439, 0), climb: 30, area: "west",
    goods: [
      item(36, "Candle", 3, { stock: 10, restock: 100 })
    ]
  },
  jatix: {
    npc: "Jatix", tile: new Tile(2899, 3427, 0), climb: 30, area: "east",
    goods: [
      item(221, "Eye of newt", 4, { stock: 800, restock: 20 }),
      item(229, "Vial", 2, { stock: 800, restock: 100 }),
      item(233, "Pestle and mortar", 4, { stock: 3, restock: 100 })
    ]
  },
  harry: {
    npc: "Harry", tile: new Tile(2834, 3445, 0), climb: 10, area: "west",
    goods: [
      item(301, "Lobster pot", 25, { stock: 2, restock: 400 }),
      item(303, "Small fishing net", 5, { stock: 5, restock: 100 }),
      item(305, "Big fishing net", 20, { stock: 5, restock: 100 }),
      item(307, "Fishing rod", 6, { stock: 5, restock: 100 }),
      item(311, "Harpoon", 8, { stock: 2, restock: 400 }),
      unpriced(313, "Fishing bait")
    ]
  },
  roachey: {
    npc: "Roachey", tile: new Tile(2596, 3400, 0), climb: 10, area: "west",
    needs: { skill: { skill: "fishing", level: 68 } },
    goods: [
      stack(314, "Feather", 3, { stock: 1500, restock: 1 }),
      unpriced(313, "Fishing bait")
    ]
  },
  gerrant: {
    npc: "Gerrant", tile: new Tile(3013, 3225, 0), climb: 10, area: "east",
    goods: [
      item(301, "Lobster pot", 25, { stock: 2, restock: 400 }),
      item(303, "Small fishing net", 5, { stock: 5, restock: 100 }),
      item(307, "Fishing rod", 6, { stock: 5, restock: 100 }),
      item(309, "Fly fishing rod", 8, { stock: 5, restock: 100 }),
      item(311, "Harpoon", 8, { stock: 2, restock: 400 }),
      stack(314, "Feather", 3, { stock: 1000, restock: 1 }),
      item(327, "Raw sardine", 11, { stock: 200, restock: 1 }),
      unpriced(313, "Fishing bait")
    ]
  },
  rufus: {
    npc: "Rufus", tile: new Tile(3507, 3497, 0), climb: 30, area: "east",
    needs: { quest: "priest in peril" },
    goods: [
      item(383, "Raw shark", 400, { stock: 1, restock: 1000 })
    ]
  },
  thessalia: {
    npc: "Thessalia", tile: new Tile(3205, 3416, 0), climb: 10, area: "east",
    goods: [
      item(426, "Priest gown", 5, { stock: 3, restock: 100 }),
      item(428, "Priest gown", 5, { stock: 3, restock: 100 }),
      item(950, "Silk", 32, { stock: 5, restock: 500 }),
      item(1005, "White apron", 3, { stock: 3, restock: 100 }),
      item(1013, "Pink skirt", 3, { stock: 5, restock: 100 }),
      item(1059, "Leather gloves", 7, { stock: 10, restock: 100, tile: new Tile(3204, 3417, 0) })
    ]
  },
  jiminua: {
    npc: "Jiminua", tile: new Tile(2767, 3122, 0), climb: 20, area: "karamja",
    goods: [
      item(36, "Candle", 4, { stock: 10, restock: 500 }),
      item(229, "Vial", 3, { stock: 10, restock: 500 }),
      item(233, "Pestle and mortar", 6, { stock: 3, restock: 500 }),
      item(1059, "Leather gloves", 10, { stock: 10, restock: 500 })
    ]
  },
  magicStoreOwner: {
    npc: "Magic Store owner", tile: new Tile(2595, 3087, 1), climb: 10, area: "west",
    needs: { skill: { skill: "magic", level: 66 } },
    goods: [
      stack(554, "Fire rune", 6, { stock: 3000, restock: 18 }),
      stack(555, "Water rune", 6, { stock: 3000, restock: 18 }),
      stack(556, "Air rune", 6, { stock: 3000, restock: 18 }),
      stack(557, "Earth rune", 6, { stock: 3000, restock: 18 }),
      stack(560, "Death rune", 30, { stock: 1000, restock: 150 }),
      stack(563, "Law rune", 48, { stock: 1000, restock: 300 }),
      stack(566, "Soul rune", 1300, { stock: 50, restock: 100 })
    ]
  },
  aubury: {
    npc: "Aubury", tile: new Tile(3253, 3402, 0), climb: 10, area: "east",
    goods: [
      stack(554, "Fire rune", 6, { stock: 2000, restock: 10 }),
      stack(555, "Water rune", 6, { stock: 2000, restock: 10 }),
      stack(556, "Air rune", 6, { stock: 2000, restock: 10 }),
      stack(557, "Earth rune", 6, { stock: 2000, restock: 10 }),
      stack(558, "Mind rune", 5, { stock: 1000, restock: 10 }),
      stack(560, "Death rune", 30, { stock: 1000, restock: 150 }),
      stack(562, "Chaos rune", 20, { stock: 1000, restock: 100 })
    ]
  },
  betty: {
    npc: "Betty", tile: new Tile(3012, 3259, 0), climb: 10, area: "east",
    goods: [
      item(221, "Eye of newt", 4, { stock: 300, restock: 10 }),
      stack(554, "Fire rune", 6, { stock: 1000, restock: 10 }),
      stack(555, "Water rune", 6, { stock: 1000, restock: 10 }),
      stack(556, "Air rune", 6, { stock: 1000, restock: 10 }),
      stack(557, "Earth rune", 6, { stock: 1000, restock: 10 }),
      stack(558, "Mind rune", 5, { stock: 1000, restock: 10 }),
      stack(560, "Death rune", 30, { stock: 1000, restock: 150 }),
      stack(562, "Chaos rune", 20, { stock: 1000, restock: 100 })
    ]
  },
  arhein: {
    npc: "Arhein", tile: new Tile(2803, 3430, 0), climb: 30, area: "west",
    goods: [
      item(590, "Tinderbox", 2, { stock: 2, restock: 100 }),
      item(954, "Rope", 23, { stock: 2, restock: 300 }),
      item(1265, "Bronze pickaxe", 20, { stock: 2, restock: 100 }),
      item(1755, "Chisel", 2, { stock: 2, restock: 100 }),
      item(1887, "Cake tin", 13, { stock: 2, restock: 100 }),
      item(1925, "Bucket", 3, { stock: 10, restock: 100 }),
      item(1931, "Pot", 2, { stock: 2, restock: 100 }),
      item(2347, "Hammer", 2, { stock: 5, restock: 100 })
    ]
  },
  aemad: {
    npc: "Aemad", tile: new Tile(2613, 3294, 0), climb: 20, area: "west",
    goods: [
      item(227, "Vial of water", 3, { stock: 500, restock: 30 }),
      item(590, "Tinderbox", 2, { stock: 2, restock: 100 }),
      stack(882, "Bronze arrow", 2, { stock: 500, restock: 10 }),
      item(954, "Rope", 23, { stock: 20, restock: 100 }),
      item(1265, "Bronze pickaxe", 20, { stock: 2, restock: 100 }),
      item(1349, "Iron axe", 72, { stock: 2, restock: 100 }),
      item(1759, "Ball of wool", 3, { stock: 30, restock: 100 })
    ]
  },
  heckelFunch: {
    npc: "Heckel Funch", tile: new Tile(2491, 3488, 1), climb: 10, area: "west",
    goods: [
      item(946, "Knife", 6, { stock: 5, restock: 200, tile: new Tile(2493, 3488, 1) }),
      item(1927, "Bucket of milk", 8, { stock: 5, restock: 100 }),
      item(1973, "Chocolate bar", 12, { stock: 5, restock: 100 }),
      item(1975, "Chocolate dust", 3, { stock: 5, restock: 100, tile: new Tile(2493, 3488, 1) }),
      item(2015, "Vodka", 6, { stock: 5, restock: 100, tile: new Tile(2493, 3488, 1) }),
      item(2114, "Pineapple", 3, { stock: 5, restock: 200, tile: new Tile(2493, 3488, 1) }),
      item(2126, "Dwellberries", 6, { stock: 3, restock: 100 })
    ]
  },
  silkTrader: {
    npc: "Silk trader", tile: new Tile(3300, 3205, 0), area: "east",
    visit: { buyViaDialog: true, dialogOptions: [/3\s*(?:gp|coins)/i, /2\s*(?:gp|coins)/i, /yes|buy|deal|okay/i] },
    goods: [
      item(950, "Silk", 3)
    ]
  },
  ned: {
    npc: "Ned", tile: new Tile(3098, 3257, 0), area: "east",
    visit: { buyViaDialog: true, doorTile: new Tile(3097, 3258, 0), dialogOptions: [/yes,?\s*i would like some rope/i, /okay,?\s*please sell me some rope/i, /sell me some rope/i, /like some rope/i] },
    goods: [
      item(954, "Rope", 15)
    ]
  },
  armourSalesman: {
    npc: "Armour salesman", tile: new Tile(2667, 3436, 0), climb: 10, area: "west",
    needs: { skill: { skill: "ranged", level: 40 } },
    goods: [
      item(1097, "Studded chaps", 870, { stock: 15, restock: 80 }),
      item(1133, "Studded body", 980, { stock: 10, restock: 70 }),
      slow(1169, "Coif", 200, 10, 50)
    ]
  },
  hickton: {
    npc: "Hickton", tile: new Tile(2822, 3442, 0), climb: 10, area: "west",
    goods: [
      item(837, "Crossbow", 100, { stock: 2, restock: 400 }),
      item(841, "Shortbow", 60, { stock: 4, restock: 100 }),
      stack(877, "Bolts", 6, { stock: 200, restock: 10 }),
      stack(882, "Bronze arrow", 2, { stock: 1000, restock: 10 }),
      stack(884, "Iron arrow", 4, { stock: 800, restock: 20 }),
      item(1097, "Studded chaps", 870, { stock: 2, restock: 1000 }),
      item(1133, "Studded body", 980, { stock: 2, restock: 1000 })
    ]
  },
  scavvo: {
    npc: "Scavvo", tile: new Tile(3191, 3352, 1), climb: 20, area: "east",
    needs: { qp: 32 },
    visit: { stairs: { up: 1722, down: 1723, stand: new Tile(3189, 3356, 0) } },
    goods: [
      slow(1079, "Rune platelegs", 64000, 1, 11500),
      slow(1093, "Rune plateskirt", 64000, 1, 12000),
      slow(1113, "Rune chainbody", 50000, 1, 15000),
      slow(1169, "Coif", 200, 2, 1000),
      slow(1303, "Rune longsword", 32000, 1, 14000)
    ]
  },
  zenesha: {
    npc: "Zenesha", tile: new Tile(2653, 3293, 0), climb: 20, area: "west",
    goods: [
      item(1115, "Iron platebody", 650, { stock: 1, restock: 200 }),
      item(1117, "Bronze platebody", 185, { stock: 3, restock: 100 }),
      item(1119, "Steel platebody", 2300, { stock: 1, restock: 400 }),
      item(1121, "Mithril platebody", 6000, { stock: 1, restock: 3000 }),
      item(1125, "Black platebody", 4400, { stock: 1, restock: 3000 })
    ]
  },
  horvik: {
    npc: "Horvik", tile: new Tile(3229, 3438, 0), climb: 20, area: "east",
    goods: [
      item(1067, "Iron platelegs", 325, { stock: 1, restock: 100 }),
      item(1101, "Iron chainbody", 250, { stock: 3, restock: 200 }),
      item(1103, "Bronze chainbody", 75, { stock: 5, restock: 100 }),
      item(1105, "Steel chainbody", 875, { stock: 3, restock: 400 }),
      item(1115, "Iron platebody", 650, { stock: 1, restock: 200 }),
      item(1117, "Bronze platebody", 185, { stock: 3, restock: 100 }),
      item(1119, "Steel platebody", 2300, { stock: 1, restock: 400 }),
      item(1121, "Mithril platebody", 6000, { stock: 1, restock: 3000 }),
      item(1125, "Black platebody", 4400, { stock: 1, restock: 3000 })
    ]
  },
  louieLegs: {
    npc: "Louie Legs", tile: new Tile(3315, 3175, 0), climb: 10, area: "east",
    goods: [
      item(1067, "Iron platelegs", 325, { stock: 3, restock: 400 }),
      item(1069, "Steel platelegs", 1150, { stock: 2, restock: 900 }),
      item(1071, "Mithril platelegs", 3000, { stock: 1, restock: 2000 }),
      item(1073, "Adamant platelegs", 7400, { stock: 1, restock: 13000 }),
      item(1075, "Bronze platelegs", 95, { stock: 5, restock: 100 }),
      item(1077, "Black platelegs", 2200, { stock: 1, restock: 1200 })
    ]
  },
  wayne: {
    npc: "Wayne", tile: new Tile(2970, 3312, 0), climb: 10, area: "east",
    goods: [
      item(1101, "Iron chainbody", 250, { stock: 2, restock: 300 }),
      item(1103, "Bronze chainbody", 75, { stock: 3, restock: 200 }),
      item(1105, "Steel chainbody", 875, { stock: 1, restock: 2000 }),
      item(1107, "Black chainbody", 1650, { stock: 1, restock: 2500 }),
      item(1109, "Mithril chainbody", 2250, { stock: 1, restock: 3500 }),
      item(1111, "Adamant chainbody", 5500, { stock: 1, restock: 9000 })
    ]
  },
  oziach: {
    npc: "Oziach", tile: new Tile(3069, 3517, 0), climb: 30, area: "east",
    needs: { quest: "dragon slayer" },
    visit: { openViaTalkOptions: [/can i buy a rune plate/i] },
    goods: [
      slow(1127, "Rune platebody", 84500, 2, 500)
    ]
  },
  peksa: {
    npc: "Peksa", tile: new Tile(3076, 3428, 0), climb: 10, area: "east",
    goods: [
      item(1139, "Bronze med helm", 24, { stock: 5, restock: 100 }),
      item(1153, "Iron full helm", 180, { stock: 3, restock: 200 }),
      item(1155, "Bronze full helm", 55, { stock: 4, restock: 100 }),
      item(1157, "Steel full helm", 640, { stock: 2, restock: 400 }),
      item(1159, "Mithril full helm", 1650, { stock: 1, restock: 3000 }),
      item(1161, "Adamant full helm", 4050, { stock: 1, restock: 12000 })
    ]
  },
  cassie: {
    npc: "Cassie", tile: new Tile(2974, 3383, 0), climb: 20, area: "east",
    goods: [
      item(1173, "Bronze sq shield", 50, { stock: 3, restock: 100 }),
      item(1175, "Iron sq shield", 170, { stock: 2, restock: 400 }),
      item(1189, "Bronze kiteshield", 80, { stock: 3, restock: 300 })
    ]
  },
  varrockSwords: {
    npc: "Shop keeper", tile: new Tile(3204, 3397, 0), climb: 20, area: "east",
    goods: [
      item(1205, "Bronze dagger", 14, { stock: 10, restock: 100 })
    ]
  },
  nurmof: {
    npc: "Nurmof", tile: new Tile(2998, 9844, 0), climb: 20, area: "east",
    goods: [
      item(1265, "Bronze pickaxe", 5, { stock: 6, restock: 50 }),
      item(1267, "Iron pickaxe", 140, { stock: 5, restock: 100 }),
      item(1269, "Steel pickaxe", 500, { stock: 4, restock: 200 }),
      item(1271, "Adamant pickaxe", 3200, { stock: 2, restock: 500 }),
      item(1273, "Mithril pickaxe", 1300, { stock: 3, restock: 300 }),
      item(1275, "Rune pickaxe", 32000, { stock: 1, restock: 700 })
    ]
  },
  zeke: {
    npc: "Zeke", tile: new Tile(3289, 3189, 0), climb: 20, area: "east",
    goods: [
      item(1321, "Bronze scimitar", 40, { stock: 5, restock: 100 }),
      item(1323, "Iron scimitar", 130, { stock: 3, restock: 200 }),
      item(1325, "Steel scimitar", 460, { stock: 2, restock: 600 }),
      item(1329, "Mithril scimitar", 1200, { stock: 1, restock: 4000 })
    ]
  },
  bob: {
    npc: "Bob", tile: new Tile(3232, 3203, 0), climb: 20, area: "east",
    goods: [
      item(1349, "Iron axe", 60, { stock: 5, restock: 200 }),
      item(1351, "Bronze axe", 20, { stock: 10, restock: 100 }),
      item(1353, "Steel axe", 200, { stock: 3, restock: 400 })
    ]
  },
  gulluck: {
    npc: "Gulluck", tile: new Tile(2468, 3487, 2), climb: 10, area: "west",
    goods: [
      item(841, "Shortbow", 60, { stock: 4, restock: 100 }),
      item(1353, "Steel axe", 220, { stock: 3, restock: 400 }),
      item(1363, "Iron battleaxe", 190, { stock: 5, restock: 100 }),
      item(1365, "Steel battleaxe", 670, { stock: 2, restock: 200 }),
      item(1369, "Mithril battleaxe", 1750, { stock: 1, restock: 3000 }),
      unpriced(1349, "Iron axe")
    ]
  },
  lowe: {
    npc: "Lowe", tile: new Tile(3232, 3423, 0), climb: 10, area: "east",
    goods: [
      item(837, "Crossbow", 100, { stock: 2, restock: 400 }),
      item(841, "Shortbow", 60, { stock: 4, restock: 100 }),
      stack(877, "Bolts", 6, { stock: 1500, restock: 10 }),
      stack(884, "Iron arrow", 4, { stock: 1500, restock: 15 })
    ]
  },
  zaff: {
    npc: "Zaff", tile: new Tile(3203, 3433, 0), area: "east", climb: 20,
    goods: [
      slow(1387, "Staff of fire", 1500, 2, 1000)
    ]
  },
  rommik: {
    npc: "Rommik", tile: new Tile(2946, 3205, 0), climb: 20, area: "east",
    goods: [
      item(1592, "Ring mould", 8, { stock: 4, restock: 100 }),
      item(1595, "Amulet mould", 8, { stock: 2, restock: 100 }),
      item(1597, "Necklace mould", 8, { stock: 2, restock: 100 }),
      item(1733, "Needle", 2, { stock: 3, restock: 100 }),
      stack(1734, "Thread", 2, { stock: 100, restock: 5 }),
      item(1755, "Chisel", 2, { stock: 2, restock: 100 }),
      item(2976, "Sickle mould", 13, { stock: 6, restock: 15 })
    ]
  },
  dommik: {
    npc: "Dommik", tile: new Tile(3322, 3194, 0), climb: 20, area: "east",
    goods: [
      item(1592, "Ring mould", 8, { stock: 4, restock: 100 }),
      item(1595, "Amulet mould", 8, { stock: 2, restock: 100 }),
      item(1597, "Necklace mould", 8, { stock: 2, restock: 100 }),
      item(1733, "Needle", 2, { stock: 3, restock: 100 }),
      stack(1734, "Thread", 2, { stock: 100, restock: 5 }),
      item(1755, "Chisel", 2, { stock: 2, restock: 100 }),
      item(2976, "Sickle mould", 13, { stock: 6, restock: 15 })
    ]
  },
  gemMerchant: {
    npc: "Gem merchant", tile: new Tile(2669, 3303, 0), climb: 30, area: "west",
    goods: [
      item(1603, "Ruby", 1500, { stock: 1, restock: 60000 })
    ]
  },
  barmaid: {
    npc: "Barmaid", tile: new Tile(2956, 3371, 0), area: "east",
    visit: { buyViaDialog: true },
    goods: [
      item(1905, "Asgarnian ale", 3, { dialogOptions: [/asgarnian ale/i] }),
      item(1907, "Wizard's mind bomb", 3, { dialogOptions: [/mind bomb/i] })
    ]
  },
  tostig: {
    npc: "Tostig", tile: new Tile(2907, 3538, 0), climb: 10, area: "east",
    goods: [
      item(1905, "Asgarnian ale", 3, { stock: 12, restock: 10 }),
      item(1907, "Wizard's mind bomb", 3, { stock: 12, restock: 10 })
    ]
  },
  varrockBar: {
    npc: "Bartender", tile: new Tile(3225, 3399, 0), area: "east",
    visit: { buyViaDialog: true, dialogOptions: [/beer please|have a beer|finest ale/i, /^yes please/i] },
    goods: [
      item(1917, "Beer", 2)
    ]
  },
  varrockEastBar: {
    npc: "Bartender", tile: new Tile(3268, 3394, 0), area: "east",
    visit: { buyViaDialog: true, dialogOptions: [/beer please|have a beer|finest ale/i, /^yes please/i] },
    goods: [
      item(1917, "Beer", 2)
    ]
  },
  jollyBoarBar: {
    npc: "Bartender", tile: new Tile(3278, 3488, 0), area: "east",
    visit: { buyViaDialog: true, dialogOptions: [/beer please|have a beer|finest ale/i, /^yes please/i] },
    goods: [
      item(1917, "Beer", 2)
    ]
  },
  portSarimBar: {
    npc: "Bartender", tile: new Tile(3046, 3257, 0), area: "east",
    visit: { buyViaDialog: true, dialogOptions: [/beer please|have a beer|finest ale/i, /^yes please/i] },
    goods: [
      item(1917, "Beer", 2)
    ]
  },
  ardougneBar: {
    npc: "Bartender", tile: new Tile(2574, 3320, 0), area: "west",
    visit: { buyViaDialog: true, dialogOptions: [/beer please|have a beer|finest ale/i, /^yes please/i] },
    goods: [
      item(1917, "Beer", 2)
    ]
  },
  frenita: {
    npc: "Frenita", tile: new Tile(2566, 3098, 0), climb: 10, area: "west",
    goods: [
      item(1931, "Pot", 2, { stock: 8, restock: 100 }),
      item(1933, "Pot of flour", 10, { stock: 8, restock: 100 }),
      item(1973, "Chocolate bar", 12, { stock: 2, restock: 100 }),
      item(2313, "Pie dish", 4, { stock: 5, restock: 200 })
    ]
  },
  lumbridgeStore: {
    npc: "Shop keeper", tile: new Tile(3212, 3246, 0), climb: 30, area: "east",
    goods: [
      item(590, "Tinderbox", 2, { stock: 2, restock: 100 }),
      item(1735, "Shears", 2, { stock: 2, restock: 100 }),
      item(1925, "Bucket", 3, { stock: 2, restock: 100 }),
      item(1931, "Pot", 2, { stock: 3, restock: 100 }),
      item(2347, "Hammer", 2, { stock: 5, restock: 100 })
    ]
  },
  varrockStore: {
    npc: "Shop keeper", tile: new Tile(3215, 3415, 0), climb: 30, area: "east",
    goods: [
      item(590, "Tinderbox", 2, { stock: 2, restock: 100 }),
      item(1925, "Bucket", 3, { stock: 2, restock: 100 }),
      item(2347, "Hammer", 2, { stock: 5, restock: 100 })
    ]
  },
  wydin: {
    npc: "Wydin", tile: new Tile(3014, 3204, 0), climb: 10, area: "east",
    goods: [
      item(1933, "Pot of flour", 10, { stock: 3, restock: 100 }),
      item(1951, "Redberries", 4, { stock: 1, restock: 100 }),
      item(1973, "Chocolate bar", 12, { stock: 1, restock: 100 }),
      item(1985, "Cheese", 5, { stock: 3, restock: 100 })
    ]
  },
  hudo: {
    npc: "Hudo", tile: new Tile(2448, 3509, 1), climb: 10, area: "west",
    goods: [
      item(946, "Knife", 6, { stock: 5, restock: 200 }),
      item(1927, "Bucket of milk", 8, { stock: 5, restock: 100 }),
      item(1933, "Pot of flour", 10, { stock: 5, restock: 200 }),
      item(1975, "Chocolate dust", 3, { stock: 5, restock: 100 }),
      item(1985, "Cheese", 5, { stock: 5, restock: 100 }),
      item(2114, "Pineapple", 2, { stock: 5, restock: 100 })
    ]
  },
  shantay: {
    npc: "Shantay", tile: new Tile(3304, 3123, 0), climb: 10, area: "east",
    goods: [
      item(946, "Knife", 6, { stock: 10, restock: 100 }),
      item(1929, "Bucket of water", 6, { stock: 10, restock: 100 }),
      item(1937, "Jug of water", 2, { stock: 10, restock: 100 }),
      item(2349, "Bronze bar", 10, { stock: 10, restock: 500 }),
      unpriced(314, "Feather")
    ]
  },
  khazardStore: {
    npc: "Shop keeper", tile: new Tile(2655, 3152, 0), climb: 10, area: "west",
    goods: [
      item(1735, "Shears", 2, { stock: 2, restock: 100 }),
      item(1933, "Pot of flour", 14, { stock: 30, restock: 100 }),
      stack(1941, "Swamp paste", 45, { stock: 500, restock: 20 })
    ]
  },
  bolkoy: {
    npc: "Bolkoy", tile: new Tile(2527, 3161, 1), climb: 30, area: "west",
    goods: [
      item(1735, "Shears", 2, { stock: 2, restock: 100 })
    ]
  },
  faladorStore: {
    npc: "Shop keeper", tile: new Tile(2957, 3386, 0), climb: 30, area: "east",
    goods: [
      item(1735, "Shears", 2, { stock: 2, restock: 100 })
    ]
  },
  teaSeller: {
    npc: "Tea seller", tile: new Tile(3271, 3411, 0), climb: 20, area: "east",
    goods: [
      item(1978, "Cup of tea", 10, { stock: 20, restock: 50 })
    ]
  },
  barman: {
    npc: "Barman", tile: new Tile(2482, 3488, 1), climb: 10, area: "west",
    visit: { openViaTalkOptions: [/buy.*drink|see.*menu|what.*sell|cocktail|sure|yes|ok/i] },
    goods: [
      item(2028, "Premade blurb' sp.", 30, { stock: 10, restock: 100, shopItemAliases: ["Premade blurb' sp.", "Premade blurb' sp", "Blurberry special"], shopItemIds: [2028, 2064] }),
      item(2064, "Premade blurb' sp.", 30, { shopItemAliases: ["Premade blurb' sp.", "Premade blurb' sp", "Blurberry special"], shopItemIds: [2028, 2064] })
    ]
  },
  bakerWest: {
    npc: "Baker", tile: new Tile(2654, 3311, 0), climb: 20, area: "west",
    goods: [
      item(2309, "Bread", 14, { stock: 10, restock: 100 })
    ]
  },
  bakerEast: {
    npc: "Baker", tile: new Tile(2669, 3310, 0), climb: 20, area: "west",
    goods: [
      item(2309, "Bread", 14, { stock: 10, restock: 100 })
    ]
  },
  // Heroes' Guild, first floor. The Quartermaster knows the shop, but buys neither by himself (QM_SKIP_BUY_GEAR_IDS).
  helemos: {
    npc: "Helemos", tile: new Tile(2894, 3510, 1), climb: 30, area: "east",
    needs: { quest: "heroes' quest" },
    visit: { stairs: { up: 1738, down: 1740, stand: new Tile(2897, 3513, 0) } },
    goods: [
      slow(1377, "Dragon battleaxe", 200000, 2, 500),
      slow(1434, "Dragon mace", 50000, 2, 500)
    ]
  },
  // Shilo Village. Fernahei also takes in raw trout, pike and salmon, but has none of his own.
  obli: {
    npc: "Obli", tile: new Tile(2824, 2959, 0), climb: 20, area: "karamja", onlyNearby: true,
    needs: { quest: "shilo village" },
    goods: [
      item(590, "Tinderbox", 1, { stock: 2, restock: 500 }),
      item(229, "Vial", 3, { stock: 10, restock: 500 }),
      item(233, "Pestle and mortar", 6, { stock: 3, restock: 500 }),
      item(1931, "Pot", 1, { stock: 3, restock: 500 }),
      item(1351, "Bronze axe", 24, { stock: 3, restock: 500 }),
      item(1265, "Bronze pickaxe", 1, { stock: 2, restock: 500 }),
      item(1349, "Iron axe", 84, { stock: 5, restock: 700 }),
      item(1129, "Leather body", 31, { stock: 12, restock: 500 }),
      item(1059, "Leather gloves", 9, { stock: 10, restock: 500 }),
      item(1061, "Leather boots", 9, { stock: 10, restock: 500 }),
      item(2142, "Cooked meat", 6, { stock: 2, restock: 500 }),
      item(2309, "Bread", 18, { stock: 10, restock: 500 }),
      item(2349, "Bronze bar", 12, { stock: 10, restock: 500 }),
      item(952, "Spade", 4, { stock: 10, restock: 500 }),
      item(36, "Candle", 4, { stock: 10, restock: 500 }),
      item(596, "Torch", 6, { stock: 10, restock: 500 }),
      item(1755, "Chisel", 1, { stock: 10, restock: 500 }),
      item(2347, "Hammer", 1, { stock: 10, restock: 500 }),
      item(970, "Papyrus", 15, { stock: 50, restock: 200 }),
      item(973, "Charcoal", 67, { stock: 50, restock: 200 }),
      item(227, "Vial of water", 3, { stock: 50, restock: 200 }),
      item(975, "Machete", 60, { stock: 50, restock: 200 }),
      item(954, "Rope", 27, { stock: 10, restock: 200 })
    ]
  },
  fernahei: {
    npc: "Fernahei", tile: new Tile(2870, 2972, 0), climb: 20, area: "karamja", onlyNearby: true,
    needs: { quest: "shilo village" },
    goods: [
      item(307, "Fishing rod", 5, { stock: 5, restock: 100 }),
      item(309, "Fly fishing rod", 5, { stock: 5, restock: 100 }),
      stack(313, "Fishing bait", 3, { stock: 200, restock: 1 }),
      stack(314, "Feather", 2, { stock: 800, restock: 1 })
    ]
  }
};

// The quests some shop asks for. Every bot tells the others whether it has done them (buildMeshQuestsSnapshot).
export var SHOP_QUESTS = [...new Set(Object.values(SHOPS).map((shop) => shop.needs?.quest).filter(Boolean))];

// What it takes to be let in, as the tables made from the list have it. Checked by shopEntry() in src/services/shopEntry.js.
function entryFields({ skill, quest, qp } = {}) {
  return { ...(skill && { reqSkill: skill }), ...(quest && { reqQuest: quest }), ...(qp && { reqQp: qp }) };
}

// One shop and one item as the shopping code reads it.
function shopRow(shopId, shop, good) {
  const { id, name, price, stackable, tile = shop.tile, ...extra } = good;
  return {
    shopId, npc: shop.npc, shopItem: name, tile, approxCost: price, stackable, ...(shop.climb && { climb: shop.climb }),
    ...entryFields(shop.needs), ...(shop.onlyNearby && { onlyNearby: true }), ...shop.visit, ...extra
  };
}

// The same list by item: { [item id]: [who sells it] }.
export var SHOP_OPTIONS = {};
for (const [shopId, shop] of Object.entries(SHOPS)) {
  for (const good of shop.goods) {
    if (good.price !== null)
      (SHOP_OPTIONS[good.id] ??= []).push(shopRow(shopId, shop, good));
  }
}

// These shops with only the given items, for bots that fetch their own tools.
export function shopsSelling(shops, ids) {
  return shops.map((shop) => ({
    npc: shop.npc, tile: shop.tile, ...entryFields(shop.needs),
    stocks: shop.goods.filter((g) => ids.includes(g.id)).map((g) => g.name)
  }));
}
