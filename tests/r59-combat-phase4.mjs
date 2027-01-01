// Training Phase 4: Combat/agility potions, superseded gear High Alch sink & Ranged/Magic standoff camps.
import assert from "node:assert/strict";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
globalThis.__rs2b0t = { apiVersion: 1, Tile };

const { COMBAT_POTIONS } = await import("../src/data/combat.js");
const {
  findSupersededAlchCandidates,
  pickAgilityBoostPotion,
  pickRangedMagicCampSpot,
  planCombatPotionLoadout
} = await import("../src/planner/synergyPipelines.js");

const quests = new Map([["waterfall quest", "complete"], ["dragon slayer", "complete"], ["lost city", "complete"]]);
const lvls = { attack: 60, strength: 60, defence: 60, ranged: 55, magic: 60, agility: 38 };

test("COMBAT_POTIONS uses verified r289 IDs including strength(4)=113", () => {
  assert.ok(COMBAT_POTIONS.strength.includes(113));
  assert.equal(COMBAT_POTIONS.attack[0], 2436);
  assert.equal(COMBAT_POTIONS.strength[0], 2440);
  assert.equal(COMBAT_POTIONS.defence[0], 2442);
  assert.equal(COMBAT_POTIONS.ranged[0], 2444);
  assert.equal(COMBAT_POTIONS.prayer[0], 2434);
  assert.equal(COMBAT_POTIONS.antipoison[0], 2448);
  assert.deepEqual(COMBAT_POTIONS.agility, [3032, 3034, 3036, 3038]);
});

test("planCombatPotionLoadout prefers super doses, falls back to regular, and respects style/flags", () => {
  const stock = new Map([
    [145, 2], // Super attack(3)
    [113, 3], // Strength(4)
    [133, 1], // Defence(3)
    [2444, 1], // Ranging(4)
    [175, 2], // Antipoison(3)
    [139, 1], // Prayer(3)
    [3032, 1] // Agility(4)
  ]);

  const melee = planCombatPotionLoadout(stock, {
    style: "melee",
    poisonous: true,
    usePrayer: true,
    agilityBoostTarget: 40,
    agilityLevel: 38
  });
  assert.deepEqual(
    melee.map((p) => [p.key, p.itemId]),
    [
      ["attack", 145],
      ["strength", 113],
      ["defence", 133],
      ["antipoison", 175],
      ["prayer", 139],
      ["agility", 3032]
    ]
  );

  const ranged = planCombatPotionLoadout(stock, { style: "ranged" });
  assert.deepEqual(ranged.map((p) => [p.key, p.itemId]), [["ranged", 2444]]);

  const magic = planCombatPotionLoadout(stock, { style: "magic" });
  assert.deepEqual(magic, []);
});

test("pickAgilityBoostPotion only triggers within the +3 boost window", () => {
  const stock = new Map([[3034, 1]]);
  assert.deepEqual(pickAgilityBoostPotion(stock, 38, [35, 40, 52]), { itemId: 3034, target: 40 });
  assert.equal(pickAgilityBoostPotion(stock, 35, [35, 40, 52]), null);
  assert.equal(pickAgilityBoostPotion(stock, 40, [35, 40, 52]), null);
  assert.equal(pickAgilityBoostPotion(new Map(), 38, [35, 40, 52]), null);
});

test("findSupersededAlchCandidates alchs lower-tier duplicates while keeping best, Rune/Dragon, quest-locked, and amulets", () => {
  const stock = new Map([
    [561, 10], // Nature runes
    [1333, 1], // Rune scimitar (best wearable weapon)
    [1331, 2], // Adamant scimitar (superseded -> alch)
    [1329, 1], // Mithril scimitar (superseded -> alch)
    [1305, 1], // Dragon longsword (tier 8 + quest-gated -> never alch)
    [1127, 1], // Rune platebody (best body + quest-gated -> keep)
    [1123, 1], // Adamant platebody (superseded -> alch)
    [1725, 1], // Amulet of strength (amulet slot skipped -> keep)
    [1729, 1], // Amulet of defence (amulet slot skipped -> keep)
    [1712, 1]  // Glory(4) (amulet slot skipped -> keep)
  ]);

  assert.deepEqual(findSupersededAlchCandidates(stock, { ...lvls, magic: 54 }, quests), []);
  assert.deepEqual(findSupersededAlchCandidates(new Map([[1333, 1], [1331, 2]]), lvls, quests), []);

  const cands = findSupersededAlchCandidates(stock, lvls, quests);
  const ids = cands.map((c) => c.id);
  assert.ok(ids.includes(1331));
  assert.ok(ids.includes(1329));
  assert.ok(ids.includes(1123));
  assert.ok(!ids.includes(1333));
  assert.ok(!ids.includes(1305));
  assert.ok(!ids.includes(1127));
  assert.ok(!ids.includes(1725));
  assert.ok(!ids.includes(1729));
  assert.ok(!ids.includes(1712));
});

test("pickRangedMagicCampSpot gates Waterfall Fire Giants on quest and levels", () => {
  assert.equal(pickRangedMagicCampSpot("firegiant", "ranged", { ranged: 49 }, quests), null);
  assert.equal(pickRangedMagicCampSpot("firegiant", "ranged", { ranged: 55 }, new Map()), null);
  assert.deepEqual(
    pickRangedMagicCampSpot("firegiant", "ranged", { ranged: 55 }, quests),
    { campKey: "firegiant", style: "ranged", standoffRange: 7, food: 12 }
  );
  assert.deepEqual(
    pickRangedMagicCampSpot("hillgiant", "magic", { magic: 13 }, new Map()),
    { campKey: "hillgiant", style: "magic", standoffRange: 10, food: 8 }
  );
});
