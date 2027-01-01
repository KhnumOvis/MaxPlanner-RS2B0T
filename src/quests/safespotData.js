// src/quests/safespotData.js: Pure safespot coordinates, spell/bow tables, and supply selection
import { Skills, Tile } from "@rs2b0t/api";
import { meleeCombatLevel } from "../data/quests.js";

const safeAt = (x, z, level = 0) => new Tile(x, z, level);

// Monsters chase in a straight line and stop at the first obstacle. Every tile below comes from playing that chase, also
// while we are still walking there, through the server's own collision map from all over the monster's range. `via` is the
// tile to walk over first, so that it follows us into the obstacle; null when any way will do. Best tile first.
// `shots` is a sensible number of Fire Strikes with misses, and half the number of arrows; `meleeFrom` is the melee combat level from
// which hitting it is quicker; `maxHits` how often it may reach us before we try the next tile (6). No such tile exists for Count Draynor, the Khazard warlord, Sir Mordred and Alomone;
// Elvarg still breathes fire at us in cover.
const BOTH = ["magic", "ranged"];
export const QUEST_SAFESPOTS = {
  lostcity: [
    { fight: "tree_spirit", npcs: ["Tree spirit"], tiles: [safeAt(2859, 9731), safeAt(2857, 9737)], via: [safeAt(2858, 9733), safeAt(2860, 9730)], styles: ["magic"], minMagic: 13, minRanged: 99, shots: 60, meleeFrom: 127 }
  ],
  priestperil: [
    // He has Magic 40, so only one in five or six Fire Strikes hits him; weaker spells and beginners' arrows run out first.
    { fight: "monk", npcs: ["Monk of Zamorak"], tiles: [safeAt(3413, 3492)], via: [safeAt(3412, 3486)], styles: BOTH, minMagic: 13, minRanged: 30, shots: 45, meleeFrom: 40 }
  ],
  fightarena: [
    { fight: "ogre", npcs: ["Khazard Ogre"], tiles: [safeAt(2605, 3169), safeAt(2595, 3165)], via: [null, safeAt(2597, 3158)], styles: BOTH, minMagic: 13, minRanged: 20, shots: 40, meleeFrom: 75 },
    { fight: "scorpion", npcs: ["Khazard Scorpion"], tiles: [safeAt(2605, 3169), safeAt(2595, 3165)], via: [null, safeAt(2597, 3158)], styles: BOTH, minMagic: 13, minRanged: 20, shots: 25, meleeFrom: 70 },
    { fight: "bouncer", npcs: ["Bouncer"], tiles: [safeAt(2605, 3169), safeAt(2595, 3165)], via: [null, safeAt(2597, 3158)], styles: BOTH, minMagic: 13, minRanged: 30, shots: 90, meleeFrom: 85 }
  ],
  familycrest: [
    { fight: "chronozon", npcs: ["Chronozon"], tiles: [safeAt(3082, 9936), safeAt(3085, 9933), safeAt(3089, 9932)], via: [null, null, null], styles: ["magic"], minMagic: 59, minRanged: 99, shots: 24, meleeFrom: 127 }
  ],
  trollstronghold: [ // Strikes hardly outrun their healing: 600 of them did not kill the General, a sword did in a minute
    { fight: "dad", npcs: ["Dad"], tiles: [safeAt(2899, 3610), safeAt(2899, 3616)], via: [null, null], styles: BOTH, minMagic: 13, minRanged: 30, shots: 60, meleeFrom: 60 },
    { fight: "general_middle", npcs: ["Troll General"], tiles: [safeAt(2826, 10089, 2)], via: [safeAt(2830, 10085, 2)], styles: BOTH, minMagic: 13, minRanged: 30, shots: 70, meleeFrom: 70 },
    { fight: "general_north", npcs: ["Troll General"], tiles: [safeAt(2833, 10108, 2), safeAt(2830, 10097, 2)], via: [null, safeAt(2832, 10102, 2)], styles: BOTH, minMagic: 13, minRanged: 30, shots: 70, meleeFrom: 70 },
    { fight: "general_south", npcs: ["Troll General"], tiles: [safeAt(2826, 10077, 2), safeAt(2825, 10078, 2)], via: [null, null], styles: BOTH, minMagic: 13, minRanged: 30, shots: 70, meleeFrom: 70 },
    { fight: "twig", npcs: ["Twig"], tiles: [safeAt(2830, 10074), safeAt(2831, 10086)], via: [null, null], styles: BOTH, minMagic: 13, minRanged: 30, shots: 45, meleeFrom: 70 }
  ],
  dragonslayer: [
    // Her fire reaches 8 tiles, and every hit after a quiet spell makes her breathe again, so the shield stays on. Measured
    // on the test server: at the first tile, beside the lava pools, she gets stuck at 2856, 9634, wants to bite and forgets
    // to breathe most of the time. Stuck at 2853, 9632 she breathes twice as often. The second is hidden: out to cast and back.
    { fight: "elvarg", npcs: ["Elvarg"], tiles: [safeAt(2856, 9630), safeAt(2857, 9628), safeAt(2847, 9637)], via: [null, null, null], stepOut: [false, true, false], styles: ["magic"], minMagic: 13, shots: 200, meleeFrom: 127 },
    { fight: "elvarg_ranged", npcs: ["Elvarg"], tiles: [safeAt(2856, 9630), safeAt(2847, 9637)], via: [null, null], styles: ["ranged"], minMagic: 99, minRanged: 1, shots: 60, meleeFrom: 127 },
    { fight: "demon", npcs: ["Lesser demon"], tiles: [safeAt(2933, 9655)], via: [safeAt(2936, 9649)], styles: BOTH, minMagic: 13, minRanged: 30, shots: 50, meleeFrom: 80 }
  ],
  witchshouse: [ // the other three forms have no such tile
    { fight: "bear", npcs: ["Witches experiment third form"], tiles: [safeAt(2936, 3459)], via: [null], styles: BOTH, minMagic: 13, minRanged: 30, shots: 45, meleeFrom: 65 }
  ],
  grandtree: [ // the arrows hardly get through his Defence of 152, spells do
    { fight: "demon", npcs: ["Black Demon"], maxHits: 1, tiles: [safeAt(2491, 9865), safeAt(2483, 9871), safeAt(2472, 9865)], via: [null, null, null], styles: ["magic"], minMagic: 13, minRanged: 99, shots: 75, meleeFrom: 127 }
  ],
  biohazard: [
    { fight: "mourner", npcs: ["Mourner"], tiles: [safeAt(2549, 3321, 1)], via: [null], styles: BOTH, minMagic: 5, minRanged: 10, shots: 25, meleeFrom: 35 }
  ]
};

export const AIR = 556, WATER = 555, EARTH = 557, FIRE = 554, MIND = 558, CHAOS = 562;
export const SAFESPOT_SPELLS = [ // strongest first
  { name: "Fire Bolt", level: 35, runes: { [CHAOS]: 1, [FIRE]: 4, [AIR]: 3 } },
  { name: "Earth Bolt", level: 29, runes: { [CHAOS]: 1, [EARTH]: 3, [AIR]: 2 } },
  { name: "Water Bolt", level: 23, runes: { [CHAOS]: 1, [WATER]: 2, [AIR]: 2 } },
  { name: "Wind Bolt", level: 17, runes: { [CHAOS]: 1, [AIR]: 2 } },
  { name: "Fire Strike", level: 13, runes: { [MIND]: 1, [FIRE]: 3, [AIR]: 2 } },
  { name: "Earth Strike", level: 9, runes: { [MIND]: 1, [EARTH]: 2, [AIR]: 1 } },
  { name: "Water Strike", level: 5, runes: { [MIND]: 1, [WATER]: 1, [AIR]: 1 } },
  { name: "Wind Strike", level: 1, runes: { [MIND]: 1, [AIR]: 1 } }
];

// Bow id, Ranged level, best arrow it can fire (index in ARROWS).
export const BOWS = [[861, 50, 5], [857, 40, 5], [853, 30, 4], [849, 20, 3], [843, 5, 2], [841, 1, 1]];
export const ARROWS = [882, 884, 886, 888, 890, 892];

// What to take from the bank for the quest's safe-spot fights: runes for the strongest spell we own enough of, else a bow
// with arrows. Null when hitting is quicker or we own neither.
export function safespotSupplies(bot, aioId) {
  const melee = meleeCombatLevel((s) => Skills.level(s));
  const fights = (QUEST_SAFESPOTS[aioId] ?? []).filter((e) => !e.fight.startsWith("elvarg") && melee < e.meleeFrom);
  if (fights.length === 0)
    return null;
  const own = (id) => bot.bankStock.get(Number(id)) ?? 0;
  const most = Math.max(...fights.map((e) => e.shots));
  const shotsByNpc = new Map();
  for (const e of fights) {
    const npc = e.npcs[0];
    shotsByNpc.set(npc, Math.max(shotsByNpc.get(npc) ?? 0, e.shots));
  }
  const total = [...shotsByNpc.values()].reduce((sum, s) => sum + s, 0);
  const magic = fights.filter((e) => e.styles.includes("magic") && Skills.level("magic") >= e.minMagic);
  const spell = magic.length > 0 && SAFESPOT_SPELLS.find((s) => Skills.level("magic") >= s.level && s.level >= 5
    && Object.entries(s.runes).every(([id, qty]) => own(id) >= qty * most * 0.6));
  if (spell)
    return Object.entries(spell.runes).map(([id, qty]) => ({ id: Number(id), qty: Math.min(own(id), qty * total) }));
  if (!fights.some((e) => e.styles.includes("ranged") && Skills.level("ranged") >= e.minRanged))
    return null;
  for (const [bow, level, bestArrow] of BOWS) {
    if (Skills.level("ranged") < level || own(bow) < 1)
      continue;
    for (let i = bestArrow; i >= 0; i--) {
      if (own(ARROWS[i]) >= most)
        return [{ id: bow, qty: 1 }, { id: ARROWS[i], qty: Math.min(own(ARROWS[i]), total * 2) }];
    }
  }
  return null;
}
