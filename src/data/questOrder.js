// src/data/questOrder.js: The native quests from easiest to hardest for a new account.
import { QUEST_CATALOG, normQuest } from "./quests.js";

// The place in this list is the order. To add a quest, put one line where it belongs: [id, quest points, why here].
// Based on the server's fights, skills, items and points, and on the time each quest took on the test server.
// Prerequisites and quests that provide enough quest points must come earlier (scripts/check-quest-order.mjs checks this).
export const QUEST_ORDER = [
  ["runemysteries", 1, "no items, no fight; opens the essence mine"],
  ["cooksassistant", 1, "no fight; everything lies around Lumbridge"],
  ["romeojuliet", 5, "five points for one walk around Varrock"],
  ["sheepshearer", 1, "no fight; ten minutes in Lumbridge"],
  ["witchspotion", 1, "a rat, burnt meat and a cheap shop item"],
  ["fishingcontest", 1, "first members quest on purpose: Fishing 10, garlic, rod and spade; opens the tunnel under White Wolf Mountain, so later quests never cross the mountain"],
  ["monksfriend", 1, "logs and water; easy start in the west"],
  ["murdermystery", 3, "one pot, no fight, three points"],
  ["sheepherder", 4, "100 coins, no fight; four points and 3,100 coins back"],
  ["doricsquest", 1, "short, but needs Mining 15 and ore"],
  ["restlessghost", 1, "no items; one weak skeleton can be outrun"],
  ["ernestchicken", 4, "no items, four points; Draynor Manor has a few monsters"],
  ["waterfall", 1, "no fight has to be won; 13,750 Attack and Strength xp early"],
  ["goblindiplomacy", 5, "five points; goblin mail and dyes take a while"],
  ["gertrudescat", 1, "milk, sardine and 100 coins"],
  ["hazeelcult", 1, "no items; Alomone is level 13"],
  ["clocktower", 1, "a bucket of water; level 53 ogres near one cog have to be outrun"],
  ["piratestreasure", 2, "Karamja trip and a level 3 gardener"],
  ["tribaltotem", 1, "no items, 130 coins of boat fares; Thieving 21"],
  ["druidicritual", 4, "needs a bear hunt; four points and opens Herblore"],
  ["plaguecity", 1, "many small items, no fight"],
  ["treegnomevillage", 2, "11,450 Attack xp; the warlord hits hard"],
  ["observatory", 2, "planks, glass and a level 42 guard in tight quarters"],
  ["vampireslayer", 3, "Count Draynor is level 34; 4,825 Attack xp"],
  ["demonslayer", 3, "25 bones and three keys; Delrith has 7 hitpoints but dark wizards stand around him"],
  ["shieldofarrav", 1, "two of our own bots, one per gang, trade a key, a shield half and a certificate; a level 23 weaponsmaster"],
  ["blackknightsfortress", 3, "needs 12 points and two bits of armour; run past level 33 knights"],
  ["priestperil", 1, "50 essence and a level 30 fight; combat 25"],
  ["junglepotion", 1, "Herblore 3 and a walk through aggressive jungle"],
  ["seaslug", 1, "short, but needs Firemaking 30"],
  ["dwarfcannon", 1, "no items or fight; two trips across the mountain"],
  ["druidspirit", 2, "needs Priest in Peril and a silver sickle; ghasts are level 30"],
  ["ikov", 1, "Thieving 42, Ranged 40 with a yew bow, twenty limpwurt roots and an ice cavern full of spiders"],
  ["tbwt", 2, "needs Jungle Potion and Fishing 65 in case the one free Karambwan burns; level 53 jogres"],
  ["elementalworkshop", 1, "three skills at 20 and a level 35 elemental"],
  ["chompybird", 2, "Fletching 5, Cooking 30, Ranged 30, Crafting 5; ogre arrows from level 64 wolves and achey trees, a long walk south of Yanille"],
  ["biohazard", 3, "no hard fight, but the longest walk of the easy quests"],
  ["merlinscrystal", 6, "six points; Sir Mordred, combat 40"],
  ["princealirescue", 3, "eleven items and level 26 jail guards; combat 40"],
  ["impcatcher", 1, "easy, but the beads took an hour of imps"],
  ["knightssword", 1, "a pie, iron bars and ice warriors; 12,725 Smithing xp"],
  ["touristtrap", 2, "Fletching 10, Smithing 20, a level 47 captain and a long desert rescue with two cells to break out of"],
  ["deathplateau", 1, "1,101 coins, ten trout and ten bread"],
  ["witchshouse", 4, "four points and 6,325 Hitpoints xp; an experiment with four forms, combat 45"],
  ["digsite", 2, "15,300 Mining xp and no real fight, but Thieving 25, Herblore 10 and Agility 10"],
  ["fightarena", 2, "three fights behind shut doors; combat 60"],
  ["scorpcatcher", 1, "Prayer 31, the Barcrawl and a run past blue dragons and black demons; combat 50"],
  ["mortton", 3, "three points; five level 40 shades and 5,000 coins of building material, a long way from any bank"],
  ["viking", 3, "28,124 xp in ten skills; Woodcutting and Crafting 40, Fletching 25, a raw shark, 5,400 coins, a level 69 ghost and an unarmed fight"],
  ["myreque", 2, "needs Nature Spirit and Agility 25; six steel weapons, a rope bridge to mend and a level 97 hellhound in the hideout"],
  ["hauntedmine", 2, "Agility 15, Crafting 35; a points puzzle for the fungus, a lift and Treus Dayth (95), who cannot be out-fought by armour alone"],
  ["holygrail", 2, "15,300 Defence xp; the level 120 titan falls only to Excalibur; combat 60"],
  ["lostcity", 3, "Crafting 31, Woodcutting 36 and a level 101 spirit without a weapon"],
  ["dragonslayer", 2, "32 points, 12,090 coins, nails and Elvarg"],
  ["watchtower", 4, "five skills (Mining 40, Agility 25), dragon bones, Gorad, the skavid caves and a shaman enclave with blue dragons; combat 70"],
  ["shilo", 2, "needs Jungle Potion, Agility 32, Crafting 20; Ah Za Rhoon, Cairn Isle and three Nazastarools (91, 68, 93) with no bank on Karamja; combat 75"],
  ["upass", 5, "needs Biohazard, Ranged 25; 30,000 Agility and Attack xp; a trapped cave without a bank, three paladins (62), three demons (91) and Kalrag (89); combat 70"],
  ["trollstronghold", 1, "Agility 15, level 71 trolls; combat 75"],
  ["grandtree", 5, "Agility 25, a glider ride to Karamja and back, then a level 172 Black Demon; combat 80"],
  ["eadgar", 1, "Herblore 31; a parrot from the Ardougne zoo, a scarecrow, a troll potion and a storeroom behind three troll patrols"],
  ["trollromance", 2, "Agility 28; a sled ride past level 120 ice trolls for a flower, then Arrg (113) in the arena; combat 80"],
  ["monkeymadness", 3, "a sliding puzzle, jail, a 530-tile dungeon walked twice, a monkey from Ardougne Zoo and a level 195 demon; combat 85"],
  ["familycrest", 1, "Magic 59 and three skills at 40, then Chronozon"],
  ["regicide", 3, "needs Underground Pass, Agility 56, Crafting 10, Mining 10; the pass walked twice, a forest of traps without a bank, a level 110 guard and a still worked by hand; combat 75"],
  ["horror", 2, "46,620 Magic, Strength and Ranged xp; the barcrawl, Agility 35, Magic 59 and Prayer 40 for two level 100 dagannoths, the second with six weaknesses"],
  ["heroquest", 1, "55 points, four quests, skills up to 53; two of our own bots of opposite gangs for the armband, the Ice Queen (111) for the gloves, a lava eel behind two keys in the Taverley dungeon"],
  ["throne", 1, "needs Heroes' Quest and the Fremennik Trials; a free ship, no fight, Mining 30 for the people's support and a gold ring from the bank"],
  ["legends", 4, "107 points, five quests and ten skills at 42 to 56; the Kharazi Jungle with no bank, the trials below it, the Viyeldi caves and Nezikchened (187) three times; combat 85"]
];

const RANKS = new Map(QUEST_ORDER.map(([id], at) => [id, at]));

export const questPointsOf = (aioId) => QUEST_ORDER.find(([id]) => id === aioId)?.[1] ?? 0;

// Place in the order. A quest that is not listed is placed by what it asks for, and never before its prerequisites.
export function questRank(quest) {
  const listed = RANKS.get(quest.aioId);
  if (listed !== undefined)
    return listed;
  const skill = Math.max(0, ...Object.values(quest.skills ?? {}));
  const guess = 12 + Math.max(skill, quest.combat ?? 0, quest.questPoints ?? 0) / 3 + (quest.items?.length ?? 0) / 2;
  const before = (quest.prereqQuests ?? []).map((name) => QUEST_CATALOG.find((q) => normQuest(q.name) === normQuest(name))).filter(Boolean);
  return Math.max(guess, ...before.map((q) => questRank(q) + 0.5));
}
