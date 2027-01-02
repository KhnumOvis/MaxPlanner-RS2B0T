// src/data/recipes.js

export var r = (skill, name, level, xp, inputs, extra = {}) => ({
  skill,
  name,
  level,
  xp,
  rate: extra.rate ?? Math.round(xp * 1400),
  inputs: inputs.map(([id, qty]) => ({ id, qty })),
  ...extra
});

var NATURE = 561;

var WATER_VIAL = 227;

var MAGIC_BONUS = { skill: "magic", xp: 53, level: 43 };

function potion(name, level, xp, herb, unf, second) {
  return [
    r("herblore", name, level, xp, [[unf, 1], [second, 1]], { rate: Math.round(xp * 2000), reqQuest: "druidic ritual" }),
    r("herblore", name, level, xp, [[herb, 1], [WATER_VIAL, 1], [second, 1]], { rate: Math.round(xp * 1150), reqQuest: "druidic ritual" })
  ];
}

var identify = (name, level, xp, unid, herb) => r("herblore", `Identify ${name}`, level, xp, [[unid, 1]], { outputs: [{ id: herb, qty: 1 }], rate: Math.round(xp * 3800), reqQuest: "druidic ritual" });

export var RECIPES = [
  // Prayer (burying ~2400 bones/hr)
  r("prayer", "Bury dragon bones", 1, 72, [[536, 1]], { rate: 172000 }),
  r("prayer", "Bury babydragon bones", 1, 30, [[534, 1]], { rate: 72000 }),
  r("prayer", "Bury big bones", 1, 15, [[532, 1]], { rate: 36000 }),
  r("prayer", "Bury bat bones", 1, 5.3, [[530, 1]], { rate: 12700 }),
  r("prayer", "Bury wolf bones", 1, 4.5, [[2859, 1]], { rate: 10800 }),
  r("prayer", "Bury bones", 1, 4.5, [[526, 1]], { rate: 10800 }),

  // Cooking (~1250 items/hr at range)
  r("cooking", "Cook manta ray", 91, 216.3, [[389, 1]], { rate: 270000 }),
  r("cooking", "Cook sea turtle", 82, 211.3, [[395, 1]], { rate: 264000 }),
  r("cooking", "Cook shark", 80, 210, [[383, 1]], { rate: 262000 }),
  r("cooking", "Cook swordfish", 45, 140, [[371, 1]], { rate: 175000 }),
  r("cooking", "Cook bass", 43, 130, [[363, 1]], { rate: 162000 }),
  r("cooking", "Cook lobster", 40, 120, [[377, 1]], { rate: 150000 }),
  r("cooking", "Cook tuna", 30, 100, [[359, 1]], { rate: 125000 }),
  r("cooking", "Cook salmon", 25, 90, [[331, 1]], { rate: 112000 }),
  r("cooking", "Cook pike", 20, 80, [[349, 1]], { rate: 100000 }),
  r("cooking", "Cook cod", 18, 75, [[341, 1]], { rate: 93000 }),
  r("cooking", "Cook trout", 15, 70, [[335, 1]], { rate: 87000 }),
  r("cooking", "Cook mackerel", 10, 60, [[353, 1]], { rate: 75000 }),
  r("cooking", "Cook herring", 5, 50, [[345, 1]], { rate: 62000 }),
  r("cooking", "Cook sardine", 1, 40, [[327, 1]], { rate: 50000 }),
  r("cooking", "Cook anchovies", 1, 30, [[321, 1]], { rate: 37500 }),
  r("cooking", "Cook shrimps", 1, 30, [[317, 1]], { rate: 37500 }),
  r("cooking", "Cook chicken", 1, 30, [[2138, 1]], { rate: 37500 }),
  r("cooking", "Cook beef", 1, 30, [[2132, 1]], { rate: 37500 }),
  // Raw bear and rat meat are quest items (Druidic Ritual) and never cooked.

  // Fletching — Darts (2004 r289 requires The Tourist Trap) & Arrows, Stringing (~2200/hr), Cutting (~1600/hr)
  r("fletching", "Fletch rune darts", 81, 18.8, [[824, 1], [314, 1]], { rate: 450000, stackable: true, reqQuest: "the tourist trap" }),
  r("fletching", "Fletch adamant darts", 67, 15, [[823, 1], [314, 1]], { rate: 360000, stackable: true, reqQuest: "the tourist trap" }),
  r("fletching", "Fletch mithril darts", 52, 11.2, [[822, 1], [314, 1]], { rate: 268000, stackable: true, reqQuest: "the tourist trap" }),
  r("fletching", "Fletch steel darts", 37, 7.5, [[821, 1], [314, 1]], { rate: 180000, stackable: true, reqQuest: "the tourist trap" }),
  r("fletching", "Fletch iron darts", 22, 3.8, [[820, 1], [314, 1]], { rate: 91000, stackable: true, reqQuest: "the tourist trap" }),
  r("fletching", "Fletch bronze darts", 1, 1.8, [[819, 1], [314, 1]], { rate: 43000, stackable: true, reqQuest: "the tourist trap" }),
  r("fletching", "Fletch rune arrows", 75, 12.5, [[53, 1], [44, 1]], { rate: 250000, stackable: true }),
  r("fletching", "Fletch adamant arrows", 60, 10, [[53, 1], [43, 1]], { rate: 200000, stackable: true }),
  r("fletching", "Fletch mithril arrows", 45, 7.5, [[53, 1], [42, 1]], { rate: 150000, stackable: true }),
  r("fletching", "Fletch steel arrows", 30, 5, [[53, 1], [41, 1]], { rate: 100000, stackable: true }),
  r("fletching", "Fletch iron arrows", 15, 2.5, [[53, 1], [40, 1]], { rate: 50000, stackable: true }),
  r("fletching", "Fletch bronze arrows", 1, 1.3, [[53, 1], [39, 1]], { rate: 26000, stackable: true }),
  r("fletching", "Fletch headless arrows", 1, 1, [[52, 1], [314, 1]], { outputs: [{ id: 53, qty: 1 }], rate: 24000, stackable: true }),

  r("fletching", "String magic longbow", 85, 91.5, [[70, 1], [1777, 1]], { rate: 201000 }),
  r("fletching", "String magic shortbow", 80, 83.3, [[72, 1], [1777, 1]], { rate: 183000 }),
  r("fletching", "Cut magic longbow", 85, 91.5, [[1513, 1]], { outputs: [{ id: 70, qty: 1 }], rate: 146000 }),
  r("fletching", "Cut magic shortbow", 80, 83.3, [[1513, 1]], { outputs: [{ id: 72, qty: 1 }], rate: 133000 }),
  r("fletching", "String yew longbow", 70, 75, [[66, 1], [1777, 1]], { rate: 165000 }),
  r("fletching", "String yew shortbow", 65, 67.5, [[68, 1], [1777, 1]], { rate: 148000 }),
  r("fletching", "Cut yew longbow", 70, 75, [[1515, 1]], { outputs: [{ id: 66, qty: 1 }], rate: 120000 }),
  r("fletching", "Cut yew shortbow", 65, 67.5, [[1515, 1]], { outputs: [{ id: 68, qty: 1 }], rate: 108000 }),
  r("fletching", "String maple longbow", 55, 58.2, [[62, 1], [1777, 1]], { rate: 128000 }),
  r("fletching", "String maple shortbow", 50, 50, [[64, 1], [1777, 1]], { rate: 110000 }),
  r("fletching", "Cut maple longbow", 55, 58.3, [[1517, 1]], { outputs: [{ id: 62, qty: 1 }], rate: 93000 }),
  r("fletching", "Cut maple shortbow", 50, 50, [[1517, 1]], { outputs: [{ id: 64, qty: 1 }], rate: 80000 }),
  r("fletching", "String willow longbow", 40, 41.5, [[58, 1], [1777, 1]], { rate: 91000 }),
  r("fletching", "String willow shortbow", 35, 33.3, [[60, 1], [1777, 1]], { rate: 73000 }),
  r("fletching", "Cut willow longbow", 40, 41.5, [[1519, 1]], { outputs: [{ id: 58, qty: 1 }], rate: 66000 }),
  r("fletching", "Cut willow shortbow", 35, 33.3, [[1519, 1]], { outputs: [{ id: 60, qty: 1 }], rate: 53000 }),
  r("fletching", "String oak longbow", 25, 25, [[56, 1], [1777, 1]], { rate: 55000 }),
  r("fletching", "String oak shortbow", 20, 16.5, [[54, 1], [1777, 1]], { rate: 36000 }),
  r("fletching", "Cut oak longbow", 25, 25, [[1521, 1]], { outputs: [{ id: 56, qty: 1 }], rate: 40000 }),
  r("fletching", "Cut oak shortbow", 20, 16.5, [[1521, 1]], { outputs: [{ id: 54, qty: 1 }], rate: 26000 }),
  r("fletching", "String longbow", 10, 10, [[48, 1], [1777, 1]], { rate: 22000 }),
  r("fletching", "String shortbow", 5, 5, [[50, 1], [1777, 1]], { rate: 11000 }),
  r("fletching", "Cut longbow", 10, 10, [[1511, 1]], { outputs: [{ id: 48, qty: 1 }], rate: 16000 }),
  r("fletching", "Cut shortbow", 5, 5, [[1511, 1]], { outputs: [{ id: 50, qty: 1 }], rate: 8000 }),
  r("fletching", "Cut arrow shafts", 1, 5, [[1511, 1]], { outputs: [{ id: 52, qty: 15 }], rate: 8000 }),

  // Firemaking
  r("firemaking", "Burn magic logs", 75, 303.8, [[1513, 1]], { rate: 300000 }),
  r("firemaking", "Burn yew logs", 60, 202.5, [[1515, 1]], { rate: 202000 }),
  r("firemaking", "Burn maple logs", 45, 135, [[1517, 1]], { rate: 135000 }),
  r("firemaking", "Burn willow logs", 30, 90, [[1519, 1]], { rate: 90000 }),
  r("firemaking", "Burn oak logs", 15, 60, [[1521, 1]], { rate: 60000 }),
  r("firemaking", "Burn logs", 1, 40, [[1511, 1]], { rate: 40000 }),

  // Smithing (Superheat Item prioritized bankstanding when Magic 43+ & Nature runes available; falls back to furnace smelting highest-ore-down)
  r("smithing", "Superheat runite bar", 85, 50, [[451, 1], [453, 8], [NATURE, 1]], { outputs: [{ id: 2363, qty: 1 }], bonus: MAGIC_BONUS, rate: 97500, smeltRank: 8, superheat: true }),
  r("smithing", "Superheat adamant bar", 70, 37.5, [[449, 1], [453, 6], [NATURE, 1]], { outputs: [{ id: 2361, qty: 1 }], bonus: MAGIC_BONUS, rate: 73000, smeltRank: 7, superheat: true }),
  r("smithing", "Superheat mithril bar", 50, 30, [[447, 1], [453, 4], [NATURE, 1]], { outputs: [{ id: 2359, qty: 1 }], bonus: MAGIC_BONUS, rate: 58500, smeltRank: 6, superheat: true }),
  r("smithing", "Superheat gold (gauntlets)", 40, 56.2, [[444, 1], [NATURE, 1]], { outputs: [{ id: 2357, qty: 1 }], bonus: MAGIC_BONUS, gauntlets: true, rate: 112000, smeltRank: 5, superheat: true }),
  r("smithing", "Superheat gold", 40, 22.5, [[444, 1], [NATURE, 1]], { outputs: [{ id: 2357, qty: 1 }], bonus: MAGIC_BONUS, rate: 45000, smeltRank: 5, superheat: true }),
  r("smithing", "Superheat steel bar", 30, 17.5, [[440, 1], [453, 2], [NATURE, 1]], { outputs: [{ id: 2353, qty: 1 }], bonus: MAGIC_BONUS, rate: 35000, smeltRank: 4, superheat: true }),
  r("smithing", "Superheat silver bar", 20, 13.7, [[442, 1], [NATURE, 1]], { outputs: [{ id: 2355, qty: 1 }], bonus: MAGIC_BONUS, rate: 27000, smeltRank: 3, superheat: true }),
  r("smithing", "Superheat iron", 15, 12.5, [[440, 1], [NATURE, 1]], { outputs: [{ id: 2351, qty: 1 }], bonus: MAGIC_BONUS, rate: 25000, smeltRank: 2, superheat: true }),
  r("smithing", "Superheat bronze bar", 1, 6.2, [[436, 1], [438, 1], [NATURE, 1]], { outputs: [{ id: 2349, qty: 1 }], bonus: MAGIC_BONUS, rate: 12400, smeltRank: 1, superheat: true }),
  r("smithing", "Smelt runite bar", 85, 50, [[451, 1], [453, 8]], { outputs: [{ id: 2363, qty: 1 }], rate: 30000, smeltRank: 8 }),
  r("smithing", "Smelt adamant bar", 70, 37.5, [[449, 1], [453, 6]], { outputs: [{ id: 2361, qty: 1 }], rate: 26000, smeltRank: 7 }),
  r("smithing", "Smelt mithril bar", 50, 30, [[447, 1], [453, 4]], { outputs: [{ id: 2359, qty: 1 }], rate: 24000, smeltRank: 6 }),
  r("smithing", "Smelt gold (gauntlets)", 40, 56.2, [[444, 1]], { outputs: [{ id: 2357, qty: 1 }], gauntlets: true, rate: 56000, smeltRank: 5 }),
  r("smithing", "Smelt gold", 40, 22.5, [[444, 1]], { outputs: [{ id: 2357, qty: 1 }], rate: 25000, smeltRank: 5 }),
  r("smithing", "Smelt steel bar", 30, 17.5, [[440, 1], [453, 2]], { outputs: [{ id: 2353, qty: 1 }], rate: 17500, smeltRank: 4 }),
  r("smithing", "Smelt silver bar", 20, 13.7, [[442, 1]], { outputs: [{ id: 2355, qty: 1 }], rate: 13700, smeltRank: 3 }),
  r("smithing", "Smelt iron", 15, 12.5, [[440, 1]], { outputs: [{ id: 2351, qty: 1 }], rate: 12500, smeltRank: 2 }),
  r("smithing", "Smelt bronze bar", 1, 6.2, [[436, 1], [438, 1]], { outputs: [{ id: 2349, qty: 1 }], rate: 6200, smeltRank: 1 }),
  r("smithing", "Smith rune bars", 85, 75, [[2363, 1]], { rate: 150000 }),
  r("smithing", "Smith adamant bars", 70, 62.5, [[2361, 1]], { rate: 125000 }),
  r("smithing", "Smith mithril bars", 50, 50, [[2359, 1]], { rate: 100000 }),
  r("smithing", "Smith steel bars", 30, 37.5, [[2353, 1]], { rate: 75000 }),
  r("smithing", "Smith iron bars", 15, 25, [[2351, 1]], { rate: 50000 }),
  r("smithing", "Smith bronze bars", 1, 12.5, [[2349, 1]], { rate: 25000 }),
  r("smithing", "Smelt cannonballs", 35, 25.6, [[2353, 1]], { outputs: [{ id: 2, qty: 4 }], rate: 16500, toolId: 4, reqQuest: "dwarf cannon" }),

  // Magic — Enchant Jewelry (Lvl-5 down to Lvl-1, consumes Cosmic runes 564) + High Alchemy
  r("magic", "Lvl-5 Enchant (Dragonstone amulet)", 68, 78, [[1702, 1], [564, 1]], { outputs: [{ id: 1704, qty: 1 }], rate: 105000, enchantTier: 5 }),
  r("magic", "Lvl-5 Enchant (Dragonstone ring)", 68, 78, [[1645, 1], [564, 1]], { outputs: [{ id: 2572, qty: 1 }], rate: 105000, enchantTier: 5 }),
  r("magic", "Lvl-4 Enchant (Diamond amulet)", 57, 67, [[1700, 1], [564, 1]], { outputs: [{ id: 1731, qty: 1 }], rate: 90000, enchantTier: 4 }),
  r("magic", "Lvl-4 Enchant (Diamond ring)", 57, 67, [[1643, 1], [564, 1]], { outputs: [{ id: 2570, qty: 1 }], rate: 90000, enchantTier: 4 }),
  r("magic", "Lvl-3 Enchant (Ruby amulet)", 49, 59, [[1698, 1], [564, 1]], { outputs: [{ id: 1725, qty: 1 }], rate: 79000, enchantTier: 3 }),
  r("magic", "Lvl-3 Enchant (Ruby ring)", 49, 59, [[1641, 1], [564, 1]], { outputs: [{ id: 2568, qty: 1 }], rate: 79000, enchantTier: 3 }),
  r("magic", "Lvl-2 Enchant (Emerald amulet)", 27, 37, [[1696, 1], [564, 1]], { outputs: [{ id: 1729, qty: 1 }], rate: 50000, enchantTier: 2 }),
  r("magic", "Lvl-2 Enchant (Emerald ring)", 27, 37, [[1639, 1], [564, 1]], { outputs: [{ id: 2552, qty: 1 }], rate: 50000, enchantTier: 2 }),
  r("magic", "Lvl-1 Enchant (Sapphire amulet)", 7, 17.5, [[1694, 1], [564, 1]], { outputs: [{ id: 1727, qty: 1 }], rate: 24000, enchantTier: 1 }),
  r("magic", "Lvl-1 Enchant (Sapphire necklace)", 7, 17.5, [[1656, 1], [564, 1]], { outputs: [{ id: 3853, qty: 1 }], rate: 24000, enchantTier: 1 }),
  r("magic", "Lvl-1 Enchant (Sapphire ring)", 7, 17.5, [[1637, 1], [564, 1]], { outputs: [{ id: 2550, qty: 1 }], rate: 24000, enchantTier: 1 }),
  r("magic", "High alchemy", 55, 65, [[NATURE, 1]], { rate: 78000 }),
  r("magic", "Low alchemy", 21, 31, [[NATURE, 1]], { rate: 37200 }),
  r("magic", "Charge air orb", 66, 76, [[567, 1], [564, 3], [556, 30]], { outputs: [{ id: 573, qty: 1 }], rate: 45000 }),
  r("magic", "Charge fire orb", 63, 73, [[567, 1], [564, 3], [554, 30]], { outputs: [{ id: 569, qty: 1 }], rate: 43000 }),
  r("magic", "Charge earth orb", 60, 70, [[567, 1], [564, 3], [557, 30]], { outputs: [{ id: 575, qty: 1 }], rate: 41000 }),
  r("magic", "Charge water orb", 56, 66, [[567, 1], [564, 3], [555, 30]], { outputs: [{ id: 571, qty: 1 }], rate: 39000 }),

  // Crafting — Gems (fastest; outputs cut gems for Jewelry), Jewelry (all gems + gold), Amulet stringing, D'hide, Leather, Flax
  r("crafting", "Cut dragonstone", 55, 137.5, [[1631, 1]], { outputs: [{ id: 1615, qty: 1 }], rate: 370000 }),
  r("crafting", "Cut diamond", 43, 107.5, [[1617, 1]], { outputs: [{ id: 1601, qty: 1 }], rate: 290000 }),
  r("crafting", "Cut ruby", 34, 85, [[1619, 1]], { outputs: [{ id: 1603, qty: 1 }], rate: 230000 }),
  r("crafting", "Cut emerald", 27, 67.5, [[1621, 1]], { outputs: [{ id: 1605, qty: 1 }], rate: 182000 }),
  r("crafting", "Cut sapphire", 20, 50, [[1623, 1]], { outputs: [{ id: 1607, qty: 1 }], rate: 135000 }),
  r("crafting", "Craft dragonstone amulet", 80, 150, [[2357, 1], [1615, 1]], { outputs: [{ id: 1683, qty: 1 }], rate: 195000, jewelry: true, enchantable: true }),
  r("crafting", "Craft dragonstone ring", 55, 100, [[2357, 1], [1615, 1]], { outputs: [{ id: 1645, qty: 1 }], rate: 130000, jewelry: true, enchantable: true }),
  r("crafting", "Craft diamond amulet", 70, 100, [[2357, 1], [1601, 1]], { outputs: [{ id: 1681, qty: 1 }], rate: 130000, jewelry: true, enchantable: true }),
  r("crafting", "Craft diamond ring", 43, 85, [[2357, 1], [1601, 1]], { outputs: [{ id: 1643, qty: 1 }], rate: 110000, jewelry: true, enchantable: true }),
  r("crafting", "Craft ruby amulet", 50, 85, [[2357, 1], [1603, 1]], { outputs: [{ id: 1679, qty: 1 }], rate: 110000, jewelry: true, enchantable: true }),
  r("crafting", "Craft ruby ring", 34, 70, [[2357, 1], [1603, 1]], { outputs: [{ id: 1641, qty: 1 }], rate: 91000, jewelry: true, enchantable: true }),
  r("crafting", "Craft emerald amulet", 31, 70, [[2357, 1], [1605, 1]], { outputs: [{ id: 1677, qty: 1 }], rate: 91000, jewelry: true, enchantable: true }),
  r("crafting", "Craft emerald ring", 27, 55, [[2357, 1], [1605, 1]], { outputs: [{ id: 1639, qty: 1 }], rate: 71500, jewelry: true, enchantable: true }),
  r("crafting", "Craft sapphire amulet", 24, 65, [[2357, 1], [1607, 1]], { outputs: [{ id: 1675, qty: 1 }], rate: 84500, jewelry: true, enchantable: true }),
  r("crafting", "Craft sapphire necklace", 22, 55, [[2357, 1], [1607, 1]], { outputs: [{ id: 1656, qty: 1 }], rate: 71500, jewelry: true, enchantable: true }),
  r("crafting", "Craft sapphire ring", 20, 40, [[2357, 1], [1607, 1]], { outputs: [{ id: 1637, qty: 1 }], rate: 52000, jewelry: true, enchantable: true }),
  r("crafting", "Craft dragon necklace", 72, 105, [[2357, 1], [1615, 1]], { outputs: [{ id: 1664, qty: 1 }], rate: 120000, jewelry: true, enchantable: false }),
  r("crafting", "Craft diamond necklace", 56, 90, [[2357, 1], [1601, 1]], { outputs: [{ id: 1662, qty: 1 }], rate: 100000, jewelry: true, enchantable: false }),
  r("crafting", "Craft ruby necklace", 40, 75, [[2357, 1], [1603, 1]], { outputs: [{ id: 1660, qty: 1 }], rate: 82000, jewelry: true, enchantable: false }),
  r("crafting", "Craft emerald necklace", 29, 60, [[2357, 1], [1605, 1]], { outputs: [{ id: 1658, qty: 1 }], rate: 65000, jewelry: true, enchantable: false }),
  r("crafting", "Craft gold amulet", 8, 30, [[2357, 1]], { outputs: [{ id: 1673, qty: 1 }], rate: 39000, jewelry: true, enchantable: false }),
  r("crafting", "Craft gold necklace", 6, 25, [[2357, 1]], { outputs: [{ id: 1654, qty: 1 }], rate: 32500, jewelry: true, enchantable: false }),
  r("crafting", "Craft gold ring", 5, 15, [[2357, 1]], { outputs: [{ id: 1635, qty: 1 }], rate: 19500, jewelry: true, enchantable: false }),
  r("crafting", "String dragonstone amulet", 80, 4, [[1683, 1], [1759, 1]], { outputs: [{ id: 1702, qty: 1 }], rate: 14000, stringAmulet: true }),
  r("crafting", "String diamond amulet", 70, 4, [[1681, 1], [1759, 1]], { outputs: [{ id: 1700, qty: 1 }], rate: 14000, stringAmulet: true }),
  r("crafting", "String ruby amulet", 50, 4, [[1679, 1], [1759, 1]], { outputs: [{ id: 1698, qty: 1 }], rate: 14000, stringAmulet: true }),
  r("crafting", "String emerald amulet", 31, 4, [[1677, 1], [1759, 1]], { outputs: [{ id: 1696, qty: 1 }], rate: 14000, stringAmulet: true }),
  r("crafting", "String sapphire amulet", 24, 4, [[1675, 1], [1759, 1]], { outputs: [{ id: 1694, qty: 1 }], rate: 14000, stringAmulet: true }),
  r("crafting", "Cut red topaz", 16, 25, [[1629, 1]], { rate: 67500 }),
  r("crafting", "Cut jade", 13, 20, [[1627, 1]], { rate: 54000 }),
  r("crafting", "Cut opal", 1, 15, [[1625, 1]], { rate: 40500 }),

  r("crafting", "Black dragonhide body", 84, 258, [[2509, 3]], { rate: 380000 }),
  r("crafting", "Black dragonhide chaps", 82, 172, [[2509, 2]], { rate: 260000 }),
  r("crafting", "Black dragonhide vambraces", 79, 86, [[2509, 1]], { rate: 145000 }),
  r("crafting", "Red dragonhide body", 77, 234, [[2507, 3]], { rate: 345000 }),
  r("crafting", "Red dragonhide chaps", 75, 156, [[2507, 2]], { rate: 235000 }),
  r("crafting", "Red dragonhide vambraces", 73, 78, [[2507, 1]], { rate: 132000 }),
  r("crafting", "Blue dragonhide body", 71, 210, [[2505, 3]], { rate: 310000 }),
  r("crafting", "Blue dragonhide chaps", 68, 140, [[2505, 2]], { rate: 210000 }),
  r("crafting", "Blue dragonhide vambraces", 66, 70, [[2505, 1]], { rate: 118000 }),
  r("crafting", "Green dragonhide body", 63, 186, [[1745, 3]], { rate: 275000 }),
  r("crafting", "Green dragonhide chaps", 60, 124, [[1745, 2]], { rate: 185000 }),
  r("crafting", "Green dragonhide vambraces", 57, 62, [[1745, 1]], { rate: 105000 }),

  r("crafting", "Hardleather body", 28, 35, [[1743, 1]], { rate: 62000 }),
  r("crafting", "Leather body", 14, 25, [[1741, 1]], { rate: 44000 }),
  r("crafting", "Leather gloves", 1, 13.8, [[1741, 1]], { rate: 24500 }),
  r("crafting", "Spin flax", 10, 15, [[1779, 1]], { outputs: [{ id: 1777, qty: 1 }], rate: 18000 }),
  r("crafting", "Spin wool", 1, 2.5, [[1737, 1]], { outputs: [{ id: 1759, qty: 1 }], rate: 3500 }),

  // Herblore — all 2004 r289 herbs (11 classic + Toadflax/Snapdragon [Feb 2004] + Lantadyme [2004])
  identify("guam", 3, 2.5, 199, 249),
  identify("marrentill", 5, 3.8, 201, 251),
  identify("tarromin", 11, 5, 203, 253),
  identify("harralander", 20, 6.3, 205, 255),
  identify("ranarr", 25, 7.5, 207, 257),
  identify("toadflax", 30, 8, 3049, 2998),
  identify("irit", 40, 8.8, 209, 259),
  identify("avantoe", 48, 10, 211, 261),
  identify("kwuarm", 54, 11.3, 213, 263),
  identify("snapdragon", 59, 11.8, 3051, 3000),
  identify("cadantine", 65, 12.5, 215, 265),
  identify("lantadyme", 67, 13.1, 2485, 2481),
  identify("dwarf weed", 70, 13.8, 217, 267),
  identify("torstol", 75, 15, 219, 269),
  ...potion("Zamorak brew", 78, 175, 269, 111, 247),
  ...potion("Ranging potion", 72, 162.5, 267, 109, 245),
  ...potion("Super defence", 66, 150, 265, 107, 239),
  ...potion("Super restore", 63, 142.5, 3000, 3004, 223),
  ...potion("Super strength", 55, 125, 263, 105, 225),
  ...potion("Fishing potion", 50, 112.5, 261, 103, 231),
  ...potion("Super attack", 45, 100, 259, 101, 221),
  ...potion("Prayer potion", 38, 87.5, 257, 99, 231),
  ...potion("Agility potion", 34, 80, 2998, 3002, 2152),
  ...potion("Restore potion", 22, 62.5, 255, 97, 223),
  ...potion("Strength potion", 12, 50, 253, 95, 225),
  ...potion("Antipoison", 5, 37.5, 251, 93, 235),
  ...potion("Attack potion", 3, 25, 249, 91, 221),

  // Runecraft (2004 r289 requires Rune Mysteries; Cosmic also requires Lost City)
  r("runecraft", "Law runes", 54, 9.5, [[1436, 1]], { rate: 26000, altarKey: "law", reqQuest: "rune mysteries" }),
  r("runecraft", "Nature runes", 44, 9, [[1436, 1]], { rate: 25000, altarKey: "nature", reqQuest: "rune mysteries" }),
  r("runecraft", "Chaos runes", 35, 8.5, [[1436, 1]], { rate: 20500, altarKey: "chaos", reqQuest: "rune mysteries" }),
  r("runecraft", "Cosmic runes", 27, 8, [[1436, 1]], { rate: 21500, altarKey: "cosmic", reqQuests: ["rune mysteries", "lost city"] }),
  r("runecraft", "Body runes", 20, 7.5, [[1436, 1]], { rate: 19500, altarKey: "body", reqQuest: "rune mysteries" }),
  r("runecraft", "Fire runes", 14, 7, [[1436, 1]], { rate: 23000, altarKey: "fire", reqQuest: "rune mysteries" }),
  r("runecraft", "Earth runes", 9, 6.5, [[1436, 1]], { rate: 18000, altarKey: "earth", reqQuest: "rune mysteries" }),
  r("runecraft", "Water runes", 5, 6, [[1436, 1]], { rate: 16500, altarKey: "water", reqQuest: "rune mysteries" }),
  r("runecraft", "Mind runes", 2, 5.5, [[1436, 1]], { rate: 16000, altarKey: "mind", reqQuest: "rune mysteries" }),
  r("runecraft", "Air runes", 1, 5, [[1436, 1]], { rate: 16000, altarKey: "air", reqQuest: "rune mysteries" })
];

// Hide tanning definitions (raw hide -> tanned leather + fee + menu/panel matching labels).
export var TAN_RECIPES = [
  { rawId: 1747, outId: 2509, cost: 20, minCraft: 79, label: "Black dragon leather", panelMatch: ["black dragon", "black d", "black"], dialogMatch: ["black dragon", "black"] },
  { rawId: 1749, outId: 2507, cost: 20, minCraft: 73, label: "Red dragon leather", panelMatch: ["red dragon", "red d", "red"], dialogMatch: ["red dragon", "red"] },
  { rawId: 1751, outId: 2505, cost: 20, minCraft: 66, label: "Blue dragon leather", panelMatch: ["blue dragon", "blue d", "blue"], dialogMatch: ["blue dragon", "blue"] },
  { rawId: 1753, outId: 1745, cost: 20, minCraft: 57, label: "Green dragon leather", panelMatch: ["green dragon", "green d", "green"], dialogMatch: ["green dragon", "green"] },
  { rawId: 1739, outId: 1743, cost: 3, minCraft: 28, label: "Hard leather", panelMatch: ["hard leather", "hard"], dialogMatch: ["hard leather", "hard"] },
  { rawId: 1739, outId: 1741, cost: 1, minCraft: 1, label: "Soft leather", panelMatch: ["soft leather", "leather"], dialogMatch: ["soft leather", "soft"] }
];

// All 8 ore smelting recipes (gold is treated as a first-class option feeding jewelry crafting & magic enchanting).
// Ordered strictly highest ore tier -> lowest ore tier (Rune -> Adamant -> Mithril -> Gold -> Steel -> Silver -> Iron -> Bronze).
export var SMELT_RECIPES = [
  { key: "rune", tier: 8, name: "Runite bar", outId: 2363, level: 85, xp: 50, rate: 30000, primaryOre: 451, coalPerBar: 8, inputs: [{ id: 451, qty: 1 }, { id: 453, qty: 8 }], menuMatch: ["runite", "rune"] },
  { key: "adamant", tier: 7, name: "Adamantite bar", outId: 2361, level: 70, xp: 37.5, rate: 26000, primaryOre: 449, coalPerBar: 6, inputs: [{ id: 449, qty: 1 }, { id: 453, qty: 6 }], menuMatch: ["adamant"] },
  { key: "mithril", tier: 6, name: "Mithril bar", outId: 2359, level: 50, xp: 30, rate: 24000, primaryOre: 447, coalPerBar: 4, inputs: [{ id: 447, qty: 1 }, { id: 453, qty: 4 }], menuMatch: ["mithril"] },
  { key: "gold", tier: 5, name: "Gold bar", outId: 2357, level: 40, xp: 22.5, rate: 25000, gauntletsRate: 56000, primaryOre: 444, coalPerBar: 0, inputs: [{ id: 444, qty: 1 }], menuMatch: ["gold"], equipsGauntlets: true },
  { key: "steel", tier: 4, name: "Steel bar", outId: 2353, level: 30, xp: 17.5, rate: 17500, primaryOre: 440, coalPerBar: 2, inputs: [{ id: 440, qty: 1 }, { id: 453, qty: 2 }], menuMatch: ["steel"] },
  { key: "silver", tier: 3, name: "Silver bar", outId: 2355, level: 20, xp: 13.7, rate: 13700, primaryOre: 442, coalPerBar: 0, inputs: [{ id: 442, qty: 1 }], menuMatch: ["silver"] },
  { key: "iron", tier: 2, name: "Iron bar", outId: 2351, level: 15, xp: 12.5, rate: 12500, primaryOre: 440, coalPerBar: 0, inputs: [{ id: 440, qty: 1 }], menuMatch: ["iron"], equipsForgingRing: true },
  { key: "bronze", tier: 1, name: "Bronze bar", outId: 2349, level: 1, xp: 6.2, rate: 6200, primaryOre: 436, coalPerBar: 0, inputs: [{ id: 436, qty: 1 }, { id: 438, qty: 1 }], menuMatch: ["bronze"] }
];

// All 6 metal bar anvil-smithing tiers (picks highest bar-count product unlocked at current Smithing level).
export var ANVIL_TIERS = [
  { key: "rune", barId: 2363, baseLvl: 85, rate: 150000, label: "Rune" },
  { key: "adamant", barId: 2361, baseLvl: 70, rate: 125000, label: "Adamant" },
  { key: "mithril", barId: 2359, baseLvl: 50, rate: 100000, label: "Mithril" },
  { key: "steel", barId: 2353, baseLvl: 30, rate: 75000, label: "Steel" },
  { key: "iron", barId: 2351, baseLvl: 15, rate: 50000, label: "Iron" },
  { key: "bronze", barId: 2349, baseLvl: 1, rate: 25000, label: "Bronze" }
];

export var ANVIL_PRODUCTS = [
  { offset: 18, bars: 5, match: ["plate body", "platebody"] },
  { offset: 16, bars: 3, match: ["plate legs", "platelegs"] },
  { offset: 14, bars: 3, match: ["2 hand sword", "2h sword"] },
  { offset: 12, bars: 3, match: ["kite shield", "kiteshield"] },
  { offset: 11, bars: 3, match: ["chain body", "chainbody"] },
  { offset: 10, bars: 3, match: ["battle axe", "battleaxe"] },
  { offset: 7, bars: 2, match: ["full helm"] },
  { offset: 5, bars: 2, match: ["scimitar"] },
  { offset: 4, bars: 1, match: ["sword"] },
  { offset: 3, bars: 1, match: ["medium helm", "med helm"] },
  { offset: 2, bars: 1, match: ["mace"] },
  { offset: 1, bars: 1, match: ["axe"] },
  { offset: 0, bars: 1, match: ["dagger"] }
];

// All 2004scape (r289) gold + gem jewelry recipes.
// Enchantable in r289: ALL 5 rings, ALL 5 strung amulets, and Sapphire necklace (Games necklace).
export var JEWELRY_RECIPES = [
  // Tier 5: Dragonstone (Lvl-5 Enchant, Magic 68)
  { key: "dragonstone_amulet", tier: 5, slot: "amulet", name: "Dragonstone amulet", mouldId: 1595, gemId: 1615, craftLvl: 80, xp: 150, outId: 1683, needsString: true, enchantable: true, enchantTier: 5, panelMatch: ["dragonstone amulet", "dragonstoneamulet", "dragon amulet"] },
  { key: "dragonstone_ring", tier: 5, slot: "ring", name: "Dragonstone ring", mouldId: 1592, gemId: 1615, craftLvl: 55, xp: 100, outId: 1645, needsString: false, enchantable: true, enchantTier: 5, panelMatch: ["dragonstone ring", "dragon ring"] },
  { key: "dragonstone_necklace", tier: 5, slot: "necklace", name: "Dragon necklace", mouldId: 1597, gemId: 1615, craftLvl: 72, xp: 105, outId: 1664, needsString: false, enchantable: false, enchantTier: 0, panelMatch: ["dragon necklace", "dragonstone necklace"] },

  // Tier 4: Diamond (Lvl-4 Enchant, Magic 57)
  { key: "diamond_amulet", tier: 4, slot: "amulet", name: "Diamond amulet", mouldId: 1595, gemId: 1601, craftLvl: 70, xp: 100, outId: 1681, needsString: true, enchantable: true, enchantTier: 4, panelMatch: ["diamond amulet"] },
  { key: "diamond_ring", tier: 4, slot: "ring", name: "Diamond ring", mouldId: 1592, gemId: 1601, craftLvl: 43, xp: 85, outId: 1643, needsString: false, enchantable: true, enchantTier: 4, panelMatch: ["diamond ring"] },
  { key: "diamond_necklace", tier: 4, slot: "necklace", name: "Diamond necklace", mouldId: 1597, gemId: 1601, craftLvl: 56, xp: 90, outId: 1662, needsString: false, enchantable: false, enchantTier: 0, panelMatch: ["diamond necklace"] },

  // Tier 3: Ruby (Lvl-3 Enchant, Magic 49)
  { key: "ruby_amulet", tier: 3, slot: "amulet", name: "Ruby amulet", mouldId: 1595, gemId: 1603, craftLvl: 50, xp: 85, outId: 1679, needsString: true, enchantable: true, enchantTier: 3, panelMatch: ["ruby amulet"] },
  { key: "ruby_ring", tier: 3, slot: "ring", name: "Ruby ring", mouldId: 1592, gemId: 1603, craftLvl: 34, xp: 70, outId: 1641, needsString: false, enchantable: true, enchantTier: 3, panelMatch: ["ruby ring"] },
  { key: "ruby_necklace", tier: 3, slot: "necklace", name: "Ruby necklace", mouldId: 1597, gemId: 1603, craftLvl: 40, xp: 75, outId: 1660, needsString: false, enchantable: false, enchantTier: 0, panelMatch: ["ruby necklace"] },

  // Tier 2: Emerald (Lvl-2 Enchant, Magic 27)
  { key: "emerald_amulet", tier: 2, slot: "amulet", name: "Emerald amulet", mouldId: 1595, gemId: 1605, craftLvl: 31, xp: 70, outId: 1677, needsString: true, enchantable: true, enchantTier: 2, panelMatch: ["emerald amulet"] },
  { key: "emerald_ring", tier: 2, slot: "ring", name: "Emerald ring", mouldId: 1592, gemId: 1605, craftLvl: 27, xp: 55, outId: 1639, needsString: false, enchantable: true, enchantTier: 2, panelMatch: ["emerald ring"] },
  { key: "emerald_necklace", tier: 2, slot: "necklace", name: "Emerald necklace", mouldId: 1597, gemId: 1605, craftLvl: 29, xp: 60, outId: 1658, needsString: false, enchantable: false, enchantTier: 0, panelMatch: ["emerald necklace"] },

  // Tier 1: Sapphire (Lvl-1 Enchant, Magic 7 — Ring, Necklace [Games necklace], AND Amulet are ALL enchantable!)
  { key: "sapphire_amulet", tier: 1, slot: "amulet", name: "Sapphire amulet", mouldId: 1595, gemId: 1607, craftLvl: 24, xp: 65, outId: 1675, needsString: true, enchantable: true, enchantTier: 1, panelMatch: ["sapphire amulet"] },
  { key: "sapphire_necklace", tier: 1, slot: "necklace", name: "Sapphire necklace", mouldId: 1597, gemId: 1607, craftLvl: 22, xp: 55, outId: 1656, needsString: false, enchantable: true, enchantTier: 1, panelMatch: ["sapphire necklace"] },
  { key: "sapphire_ring", tier: 1, slot: "ring", name: "Sapphire ring", mouldId: 1592, gemId: 1607, craftLvl: 20, xp: 40, outId: 1637, needsString: false, enchantable: true, enchantTier: 1, panelMatch: ["sapphire ring"] },

  // Tier 0: Plain gold fallback (only used when Gold bars exist and no gems remain)
  { key: "gold_amulet", tier: 0, slot: "amulet", name: "Gold amulet", mouldId: 1595, gemId: null, craftLvl: 8, xp: 30, outId: 1673, needsString: false, enchantable: false, enchantTier: 0, panelMatch: ["gold amulet"] },
  { key: "gold_necklace", tier: 0, slot: "necklace", name: "Gold necklace", mouldId: 1597, gemId: null, craftLvl: 6, xp: 25, outId: 1654, needsString: false, enchantable: false, enchantTier: 0, panelMatch: ["gold necklace"] },
  { key: "gold_ring", tier: 0, slot: "ring", name: "Gold ring", mouldId: 1592, gemId: null, craftLvl: 5, xp: 15, outId: 1635, needsString: false, enchantable: false, enchantTier: 0, panelMatch: ["gold ring"] }
];

// Highest-level Enchant Jewelry spells first (r289 Magic spellbook, consumes Cosmic runes 564).
export var ENCHANT_SPELLS = [
  {
    tier: 5, label: "Lvl-5 Enchant", level: 68, xp: 78, rate: 105000,
    spellNames: ["Enchant Lvl-5 Jewelry", "Lvl-5 Enchant", "Enchant Level-5 Jewellery", "Enchant Level 5 Jewellery", "Enchant Dragonstone"],
    runes: [{ id: 564, qty: 1 }, { id: 555, qty: 15, staffId: 1383 }, { id: 557, qty: 15, staffId: 1385 }],
    targets: [1702, 1645]
  },
  {
    tier: 4, label: "Lvl-4 Enchant", level: 57, xp: 67, rate: 90000,
    spellNames: ["Enchant Lvl-4 Jewelry", "Lvl-4 Enchant", "Enchant Level-4 Jewellery", "Enchant Level 4 Jewellery", "Enchant Diamond"],
    runes: [{ id: 564, qty: 1 }, { id: 557, qty: 10, staffId: 1385 }],
    targets: [1700, 1643]
  },
  {
    tier: 3, label: "Lvl-3 Enchant", level: 49, xp: 59, rate: 79000,
    spellNames: ["Enchant Lvl-3 Jewelry", "Lvl-3 Enchant", "Enchant Level-3 Jewellery", "Enchant Level 3 Jewellery", "Enchant Ruby"],
    runes: [{ id: 564, qty: 1 }, { id: 554, qty: 5, staffId: 1387 }],
    targets: [1698, 1641]
  },
  {
    tier: 2, label: "Lvl-2 Enchant", level: 27, xp: 37, rate: 50000,
    spellNames: ["Enchant Lvl-2 Jewelry", "Lvl-2 Enchant", "Enchant Level-2 Jewellery", "Enchant Level 2 Jewellery", "Enchant Emerald"],
    runes: [{ id: 564, qty: 1 }, { id: 556, qty: 3, staffId: 1381 }],
    targets: [1696, 1639]
  },
  {
    tier: 1, label: "Lvl-1 Enchant", level: 7, xp: 17.5, rate: 24000,
    spellNames: ["Enchant Lvl-1 Jewelry", "Lvl-1 Enchant", "Enchant Level-1 Jewellery", "Enchant Level 1 Jewellery", "Enchant Sapphire"],
    runes: [{ id: 564, qty: 1 }, { id: 555, qty: 1, staffId: 1383 }],
    targets: [1694, 1656, 1637]
  }
];

// Superheat Item spell definition (Magic 43, 53 Magic XP + full Smithing smelting XP, 100% Iron success, bankstanding).
export var SUPERHEAT_SPELL = {
  label: "Superheat Item",
  level: 43,
  spellNames: ["Superheat Item", "Superheat item", "Superheat"],
  runes: [{ id: 561, qty: 1 }, { id: 554, qty: 4, staffId: 1387 }]
};

export var METHODS = {
  prayer: [[1, ["Bury dragon bones"]]],
  cooking: [[15, ["Cook trout"]], [40, ["Cook lobster"]], [80, ["Cook shark"]]],
  fletching: [[55, ["Cut maple longbow", "String maple longbow"]], [70, ["Cut yew longbow", "String yew longbow"]]],
  firemaking: [[1, ["Burn logs"]], [15, ["Burn oak logs"]], [30, ["Burn willow logs"]], [45, ["Burn maple logs"]], [60, ["Burn yew logs"]]],
  smithing: [[15, ["Smelt iron"]], [40, ["Superheat gold (gauntlets)"]]],
  magic: [[55, ["High alchemy"]]],
  crafting: [[14, ["Leather body"]], [63, ["Green dragonhide body"]], [84, ["Black dragonhide body"]]],
  herblore: [
    [3, ["Attack potion"]],
    [12, ["Strength potion"]],
    [38, ["Prayer potion"]],
    [45, ["Super attack"]],
    [55, ["Super strength"]],
    [63, ["Super restore"]],
    [72, ["Ranging potion"]]
  ],
  runecraft: [[1, ["Air runes"]], [14, ["Fire runes"]], [44, ["Nature runes"]]]
};

export function method(name) {
  const matches = RECIPES.filter((recipe) => recipe.name === name);
  return matches[matches.length - 1];
}

export var ASSUMES = {
  smithing: "gold sized for goldsmith gauntlets (Family Crest), Superheat (Magic 43) and a staff of fire",
  magic: "alchemy sized for a staff of fire, after the Superheat XP from Smithing",
  herblore: "needs Druidic Ritual"
};

export var lossFor = (account, skill) => skill === "cooking" ? 1 - account.burn : 1;
