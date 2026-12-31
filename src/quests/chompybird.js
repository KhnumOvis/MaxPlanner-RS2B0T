// src/quests/chompybird.js: Big Chompy Bird Hunting — 2 QP, 262 Fletching, 1,470 Cooking and 735 Ranged XP (x10 on the server)
// Written from the 289 server scripts (quest_chompybird, skill_fletching ogre_arrows) and maps; not yet run against a server.
import { ChatDialog, Equipment, Execution, GroundItems, Locs, Npcs, Tile } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isWithinTile, localTile, walkNear } from "../core/abiHelpers.js";
import { COINS_ID } from "../data/items.js";
import { isQuestComplete } from "../data/quests.js";
import { findQuestItem, questFightAndLoot, questFitForFight, questLootGroundItems, questNoteFailure, questPrepCombatAtBank, questProgress, questSetProgress, questTravel, sustainQuestHp } from "./helpers.js";

// quest_chompybird.obj, skill_fletching ogre_arrows.obj and the vegetables
const CHOMPY_ACHEY_LOGS = 2862;
const CHOMPY_SHAFT = 2864;
const CHOMPY_HEADLESS = 2865;
const CHOMPY_WOLF_BONES = 2859;
const CHOMPY_TIPS = 2861;
const CHOMPY_ARROW = 2866;
const CHOMPY_BOW = 2883;
const CHOMPY_BELLOWS = [2871, 2872, 2873, 2874]; // empty, then three, two and one loads of swamp gas
const CHOMPY_TOAD = 2875;
const CHOMPY_RAW = 2876;
const CHOMPY_RUINED = 2880;
const CHOMPY_SEASONED = 2882;
const CHOMPY_FEATHER = 314;
const CHOMPY_KNIFE = 946;
const CHOMPY_CHISEL = 1755;
const CHOMPY_AXES = [1351, 1349, 1353, 1361, 1355, 1357, 1359];
const CHOMPY_FLAVOURS = {
  potato: 1942, onion: 1957, // Rantz
  "equa leaves": 2128, cabbage: 1965, // Bugs
  tomato: 1982, "doogle leaves": 1573 // Fycie
};
const CHOMPY_KEEP = [
  CHOMPY_ACHEY_LOGS, CHOMPY_SHAFT, CHOMPY_HEADLESS, CHOMPY_WOLF_BONES, CHOMPY_TIPS, CHOMPY_ARROW, CHOMPY_BOW, ...CHOMPY_BELLOWS,
  CHOMPY_RAW, CHOMPY_SEASONED, CHOMPY_FEATHER, CHOMPY_KNIFE, CHOMPY_CHISEL, ...CHOMPY_AXES, ...Object.values(CHOMPY_FLAVOURS), COINS_ID
];
// Six go to Rantz; six more see a chompy off (spent ones lie at the bird's feet and are picked up again).
const CHOMPY_HUNT_ARROWS = 6;
const CHOMPY_BOW_PRICE = 550; // Rantz sells a lost bow for 500-550

const CHOMPY_RANTZ = new Tile(2630, 2981, 0);
const CHOMPY_SPIT = new Tile(2630, 2989, 0);
const CHOMPY_CAVE_MOUTH = new Tile(2630, 2997, 0);
const CHOMPY_CAVE_EXIT = new Tile(2647, 9378, 0);
const CHOMPY_BUGS = new Tile(2640, 9391, 0);
const CHOMPY_FYCIE = new Tile(2650, 9393, 0);
const CHOMPY_CHEST = new Tile(2637, 9397, 0);
const CHOMPY_ACHEY = new Tile(2626, 2974, 0);
const CHOMPY_WOLVES = new Tile(2606, 2961, 0);
const CHOMPY_SWAMP = new Tile(2598, 2962, 0); // the one bubble with a standable side; the toads hop around it
const CHOMPY_BUBBLE = new Tile(2598, 2963, 0);
const CHOMPY_BAIT = new Tile(2636, 2966, 0);
const CHOMPY_SOURCES = {
  potato: { loc: 312, tile: new Tile(2641, 2958, 0) },
  cabbage: { loc: 1161, tile: new Tile(2645, 2957, 0) }, // the cabbage loc has no name: by id only
  onion: { loc: 3366, tile: new Tile(2583, 2966, 0) },
  "equa leaves": { obj: 2128, tile: new Tile(2648, 2962, 0) },
  tomato: { obj: 1982, tile: new Tile(2584, 2965, 0) },
  "doogle leaves": { obj: 1573, tile: new Tile(2562, 2972, 0) }
};

const CHOMPY_CAVE_ENTRANCE = 3379;
const CHOMPY_CAVE_EXITS = [3380, 3381];
const CHOMPY_CHEST_SHUT = 3377;
const CHOMPY_CHEST_OPEN = 3378;
const CHOMPY_SPIT_EMPTY = 3375; // six spits share the name; only the empty one takes a chompy
const CHOMPY_SWAMP_BUBBLES = 684;
const CHOMPY_ACHEY_TREE = 2023;
const CHOMPY_WOLF_NPC = 95;

// Every answer the ogres want. "How do we make the chompys come?" moves the quest on once; its menu repeats, so it is
// asked once per talk and "Ok, thanks." ends it.
const CHOMPY_ANSWERS = [
  /i'll make (?:you some|the)/i, /10 bright pretties/i, /50 bright pretties/i, /come on, let me have a go/i,
  /i'm actually quite strong/i, /yes, i'll buy the bow/i, /^ok,? thanks/i
];
const CHOMPY_TOADIES = /how do we make the chompys come/i;

// Server stages (quest_chompybird.constant). 15/20, 30/35 and 40/45 read alike; each pair wants the same next step.
const CHOMPY_STAGES = [
  [60, /i've cooked the chompy/],
  [55, /has asked me to cook the chompy/],
  [50, /i've killed a chompy bird/],
  [45, /has lent me an ogre bow/],
  [40, /doesn't seem to be a very good shot/],
  [30, /i dropped a fatsy toady on the spot/],
  [25, /i managed to trap some 'fatsy toadies'/],
  [15, /rantz told me 'fatsy toadies' grow fat on swamp gas/],
  [10, /it turned out that 'stabbers' are a kind of/],
  [5, /i agreed to get rants some/]
];

const chompyBox = (x1, x2, z1, z2) => (t) => !!t && t.level === 0 && t.x >= x1 && t.x <= x2 && t.z >= z1 && t.z <= z2;
const chompyInCave = chompyBox(2620, 2690, 9340, 9410);
const chompyInBaitZone = chompyBox(2631, 2639, 2962, 2971);
const CHOMPY_WAY_OUT = new Tile(2612, 3092, 0); // Yanille bank
const chompyInFeldip = (t) => chompyBox(2490, 2690, 2900, 3010)(t) || chompyInCave(t);
const chompyHas = (id) => invCountById(id) > 0;
const chompyWorn = (id) => Equipment.items().some((i) => i && i.id === id);
const chompyOwned = (bot, id) => invCountById(id) + (bot.cachedBankOnly.get(id) ?? 0) + (chompyWorn(id) ? 1 : 0);
const chompyArrows = () => invCountById(CHOMPY_ARROW) + Equipment.items().filter((i) => i && i.id === CHOMPY_ARROW).reduce((s, i) => s + (i.count ?? 1), 0);
const chompyBellows = () => CHOMPY_BELLOWS.find((id) => chompyHas(id)) ?? null;
const chompyFlat = (texts) => texts.join(" ").toLowerCase().replace(/@\w{3}@/g, "").replace(/[|\s]+/g, " ");

// The three seasonings, read from what Rantz, Bugs and Fycie say and from the spit's reminder; kept in job.data.
function chompyLearnFlavours(job, text) {
  const f = job.data.flavours ?? (job.data.flavours = {});
  const rantz = /(?:wants|wanted) (potato|onion)/.exec(text);
  const bugs = /(?:to have|wanted) (equa leaves|cabbage)/.exec(text);
  const fycie = /(?:wants|wanted) (tomato|doogle leaves)/.exec(text);
  if (rantz)
    f.rantz = rantz[1];
  if (bugs)
    f.bugs = bugs[1];
  if (fycie)
    f.fycie = fycie[1];
}

// Talks through a chain; `once` answers are each given one time, `CHOMPY_ANSWERS` after that. Returns what was said.
async function chompyDialog(bot, job, once = []) {
  const left = [...once];
  const texts = [];
  await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
  for (let i = 0, idle = 0; i < 80 && idle < 6; i++) {
    if (!ChatDialog.isOpen()) {
      idle++;
      await Execution.delayTicks(1);
      continue;
    }
    idle = 0;
    try {
      const shown = ChatDialog.texts();
      if (shown.length > 0 && texts.at(-1) !== shown.join(" "))
        texts.push(shown.join(" "));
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
    let pick = null;
    const at = left.findIndex((re) => options.some((o) => re.test(String(o))));
    if (at >= 0) {
      const re = left.splice(at, 1)[0];
      pick = options.find((o) => re.test(String(o)));
    }
    for (const re of CHOMPY_ANSWERS) {
      if (!pick)
        pick = options.find((o) => re.test(String(o)));
    }
    if (!pick) {
      bot.log(`Big Chompy: no answer for [${options.join(" | ")}]`);
      break;
    }
    await ChatDialog.chooseOption(pick);
    await Execution.delayTicks(2);
  }
  const said = chompyFlat(texts);
  chompyLearnFlavours(job, said);
  job.journalDirty = true;
  return said;
}

// The cave behind Rantz is entered and left by scripted teleports the walker does not know.
async function chompyCaveHop(bot, inward) {
  const stand = inward ? CHOMPY_CAVE_MOUTH : CHOMPY_CAVE_EXIT;
  if (!isWithinTile(stand, 3)) {
    bot.status = inward ? "Big Chompy: walking to Rantz's cave" : "Big Chompy: walking out of the cave";
    if (inward)
      await chompyWalk(bot, stand, 1, "Rantz's cave");
    else
      await walkNear(stand, 1, false);
    return false;
  }
  const ids = inward ? [CHOMPY_CAVE_ENTRANCE] : CHOMPY_CAVE_EXITS;
  const loc = Locs.query().where((l) => ids.includes(l.id)).within(6).nearest();
  if (!loc)
    return false;
  await interactAny(loc, inward ? ["Enter"] : ["Walk through", "Walk-through"]);
  return await Execution.delayUntil(() => chompyInCave(localTile()) === inward, 6000);
}

// Walks to a spot, in or out of the cave first. True once there.
async function chompyWalk(bot, tile, radius, label) {
  const here = localTile();
  if (chompyInCave(here) !== chompyInCave(tile)) {
    await chompyCaveHop(bot, chompyInCave(tile));
    return false;
  }
  if (isWithinTile(tile, radius))
    return true;
  if (chompyInCave(here)) {
    await walkNear(tile, radius, false);
    return isWithinTile(tile, radius);
  }
  return await questTravel(bot, tile, radius, label);
}

// The ogres only "Talk"; the shared talk helper asks for "Talk-to".
async function chompyTalk(bot, job, name, tile, once = []) {
  if (!await chompyWalk(bot, tile, 4, name))
    return null;
  const npc = Npcs.query().name(name).within(12).nearest();
  if (!npc) {
    questNoteFailure(bot, job.data, name, `Big Chompy: ${name}`);
    await Execution.delayTicks(2);
    return null;
  }
  bot.status = `Big Chompy: talking to ${name}`;
  if (!await interactAny(npc, ["Talk", "Talk-to"]))
    return null;
  return await chompyDialog(bot, job, once);
}

async function chompyUse(bot, useId, onId, outId, label) {
  const a = findQuestItem(useId);
  const b = findQuestItem(onId);
  if (!a || !b)
    return false;
  bot.status = `Big Chompy: ${label}`;
  const before = invCountById(outId);
  await a.useOn(b);
  await Execution.delayUntil(() => invCountById(outId) > before || ChatDialog.isOpen(), 4000);
  if (ChatDialog.isOpen())
    await chompyDialog(bot, { data: {} });
  return invCountById(outId) > before;
}

async function chompyChop(bot, job) {
  if (!await chompyWalk(bot, CHOMPY_ACHEY, 8, "the achey trees"))
    return;
  const tree = Locs.query().where((l) => l.id === CHOMPY_ACHEY_TREE).within(14).nearest();
  if (!tree) {
    questNoteFailure(bot, job.data, "achey", "Big Chompy: achey tree");
    return;
  }
  bot.status = "Big Chompy: chopping an achey tree";
  const before = invCountById(CHOMPY_ACHEY_LOGS);
  await interactAny(tree, ["Chop", "Chop down"]);
  await Execution.delayUntil(() => invCountById(CHOMPY_ACHEY_LOGS) > before, 30000);
}

const CHOMPY_WOLF_FOOD = 4;

async function chompyWolf(bot, job) {
  // They come at us by themselves, so this is the place to look, not beside them.
  if (!Npcs.query().where((n) => n.targetsMe()).within(8).nearest() && !await questFitForFight(bot, { needs: CHOMPY_WOLF_FOOD })) {
    job.data.retreat = true;
    return;
  }
  if (!await chompyWalk(bot, CHOMPY_WOLVES, 10, "the Feldip wolves"))
    return;
  const fight = await questFightAndLoot(bot, {
    npcNames: ["Wolf"], npcIds: [CHOMPY_WOLF_NPC], anchorTile: CHOMPY_WOLVES, radius: 14, lootIds: [CHOMPY_WOLF_BONES],
    minFoodHp: 0.55, retreatHp: 0.3, needs: CHOMPY_WOLF_FOOD, label: "Wolf"
  });
  if (fight === "retreat_low_hp")
    job.data.retreat = true;
}

// Makes ogre arrows until `target` are held or worn. True when there are enough; "abort" when they cannot be made.
async function chompyFletch(bot, job, p, target) {
  if (chompyArrows() >= target)
    return true;
  const n = (id) => invCountById(id);
  if (!chompyHas(CHOMPY_KNIFE) || !chompyHas(CHOMPY_CHISEL)) {
    // Bugs sells both for 10 coins, but only while the quest is at its first stage.
    if (p !== 5)
      return "abort";
    job.stage = "buy_tools";
    await chompyTalk(bot, job, "Bugs", CHOMPY_BUGS);
    return false;
  }
  if (invFree() < 2) {
    const food = bot.heldFood();
    if (food)
      await interactAny(food, ["Eat"]);
    else
      return "abort";
    return false;
  }
  if (n(CHOMPY_HEADLESS) > 0 && n(CHOMPY_TIPS) > 0) {
    job.stage = "arrowheads";
    await chompyUse(bot, CHOMPY_TIPS, CHOMPY_HEADLESS, CHOMPY_ARROW, "fitting wolfbone tips");
    return false;
  }
  if (n(CHOMPY_HEADLESS) > 0) {
    job.stage = n(CHOMPY_WOLF_BONES) > 0 ? "arrowtips" : "wolf_bones";
    if (n(CHOMPY_WOLF_BONES) > 0)
      await chompyUse(bot, CHOMPY_CHISEL, CHOMPY_WOLF_BONES, CHOMPY_TIPS, "chiselling wolf bones");
    else
      await chompyWolf(bot, job);
    return false;
  }
  const still = target - chompyArrows();
  if (n(CHOMPY_SHAFT) > 0 && n(CHOMPY_FEATHER) >= 4 && (n(CHOMPY_SHAFT) >= Math.min(6, still) || n(CHOMPY_ACHEY_LOGS) === 0)) {
    job.stage = "feathers";
    await chompyUse(bot, CHOMPY_FEATHER, CHOMPY_SHAFT, CHOMPY_HEADLESS, "feathering ogre shafts");
    return false;
  }
  if (n(CHOMPY_SHAFT) < Math.min(6, still)) {
    job.stage = n(CHOMPY_ACHEY_LOGS) > 0 ? "shafts" : "achey_logs";
    if (n(CHOMPY_ACHEY_LOGS) > 0)
      await chompyUse(bot, CHOMPY_ACHEY_LOGS, CHOMPY_KNIFE, CHOMPY_SHAFT, "cutting ogre arrow shafts");
    else if (CHOMPY_AXES.some((id) => chompyHas(id) || chompyWorn(id)))
      await chompyChop(bot, job);
    else
      return "abort";
    return false;
  }
  // Shafts but too few feathers: Fycie sells 25 for 50 coins, once, while the quest is at its first stage.
  if (p === 5 && !job.data.fycie && invCountById(COINS_ID) >= 50) {
    job.stage = "buy_feathers";
    const before = n(CHOMPY_FEATHER);
    await chompyTalk(bot, job, "Fycie", CHOMPY_FYCIE);
    if (n(CHOMPY_FEATHER) > before || questNoteFailure(bot, job.data, "fycie") >= 3)
      job.data.fycie = true;
    return false;
  }
  return "abort";
}

async function chompyGetBellows(bot, job) {
  if (!await chompyWalk(bot, CHOMPY_CHEST, 2, "the ogre chest"))
    return;
  const open = Locs.query().where((l) => l.id === CHOMPY_CHEST_OPEN).within(6).nearest();
  if (open) {
    if (invFree() === 0 && bot.heldFood())
      await interactAny(bot.heldFood(), ["Eat"]);
    bot.status = "Big Chompy: searching the ogre chest";
    await interactAny(open, ["Search"]);
    await Execution.delayUntil(() => chompyBellows() !== null || ChatDialog.isOpen(), 5000);
    if (ChatDialog.isOpen())
      await chompyDialog(bot, job);
    // "You search but find nothing": a pair is owned already, so it must be in the bank.
    if (chompyBellows() === null && questNoteFailure(bot, job.data, "chest", "Big Chompy: ogre chest") >= 2)
      job.data.bellowsBanked = true;
    return;
  }
  const shut = Locs.query().where((l) => l.id === CHOMPY_CHEST_SHUT).within(6).nearest();
  if (!shut)
    return;
  // Lifting the rock is a Strength roll; a miss only costs a point of Strength, so try again.
  bot.status = "Big Chompy: lifting the rock off the ogre chest";
  await interactAny(shut, ["Unlock"]);
  await Execution.delayUntil(() => !!Locs.query().where((l) => l.id === CHOMPY_CHEST_OPEN).within(6).nearest(), 4000);
}

// Bellows full of swamp gas, then up to three toads blown up with them.
async function chompyCatchToads(bot, job) {
  if (!await chompyWalk(bot, CHOMPY_SWAMP, 2, "the swamp"))
    return;
  if (invFree() === 0) {
    const food = bot.heldFood();
    if (food)
      await interactAny(food, ["Eat"]);
    return;
  }
  const bellows = chompyBellows();
  if (bellows === CHOMPY_BELLOWS[0]) {
    const bubbles = Locs.query().where((l) => l.id === CHOMPY_SWAMP_BUBBLES).withinOf(CHOMPY_BUBBLE, 1).nearest();
    if (!bubbles)
      return;
    bot.status = "Big Chompy: filling the bellows with swamp gas";
    await findQuestItem(bellows)?.useOn(bubbles);
    await Execution.delayUntil(() => chompyHas(CHOMPY_BELLOWS[1]), 6000);
    return;
  }
  const toads = Npcs.query().name("Swamp toad").within(12).results();
  const toad = toads[(job.data.toadPick = (job.data.toadPick ?? 0) + 1) % Math.max(1, toads.length)];
  if (!toad) {
    await Execution.delayTicks(3);
    return;
  }
  bot.status = "Big Chompy: inflating a swamp toad";
  const before = invCountById(CHOMPY_TOAD);
  await findQuestItem(bellows)?.useOn(toad);
  await Execution.delayUntil(() => invCountById(CHOMPY_TOAD) > before, 8000);
}

// One bloated toad down in the clearing Rantz points at; "Drop" is the placing op.
async function chompyBait(bot) {
  if (Npcs.query().name("Bloated Toad").withinOf(CHOMPY_BAIT, 8).nearest())
    return true;
  if (!chompyInBaitZone(localTile())) {
    await chompyWalk(bot, CHOMPY_BAIT, 1, "the bait clearing");
    return false;
  }
  const toad = findQuestItem(CHOMPY_TOAD);
  if (!toad)
    return false;
  bot.status = "Big Chompy: placing a bloated toad";
  await interactAny(toad, ["Drop"]);
  await Execution.delayTicks(2);
  return true;
}

async function chompyArm(bot) {
  if (invFree() === 0 && !chompyWorn(CHOMPY_BOW) && bot.heldFood())
    await interactAny(bot.heldFood(), ["Eat"]); // the weapon and shield come off into the pack
  for (const id of [CHOMPY_BOW, CHOMPY_ARROW]) {
    if (!chompyWorn(id) && chompyHas(id)) {
      await interactAny(findQuestItem(id), ["Wield", "Wear", "Equip"]);
      await Execution.delayTicks(1);
    }
  }
  return chompyWorn(CHOMPY_BOW) && chompyWorn(CHOMPY_ARROW);
}

// Bait, shoot from range (the bird runs from anyone within two tiles), pluck it, take the carcass.
async function chompyHunt(bot, job) {
  const carcass = GroundItems.query().where((g) => g.id === CHOMPY_RAW).within(12).nearest();
  if (carcass) {
    await questLootGroundItems(bot, { ids: [CHOMPY_RAW], radius: 12 });
    return;
  }
  const dead = Npcs.query().name("Chompy bird").action("Pluck").within(16).nearest();
  if (dead) {
    bot.status = "Big Chompy: plucking the chompy";
    await interactAny(dead, ["Pluck"]);
    await Execution.delayUntil(() => !!GroundItems.query().where((g) => g.id === CHOMPY_RAW).within(12).nearest(), 6000);
    return;
  }
  if (!chompyWorn(CHOMPY_ARROW) && !chompyHas(CHOMPY_ARROW)) {
    if (!await questLootGroundItems(bot, { ids: [CHOMPY_ARROW], radius: 14 }))
      job.data.arrowsShort = true;
    return;
  }
  if (!await chompyArm(bot))
    return;
  const bird = Npcs.query().name("Chompy bird").action("Attack").within(16).nearest();
  if (bird) {
    bot.status = "Big Chompy: shooting the chompy";
    await interactAny(bird, ["Attack"]);
    await Execution.delayTicks(3);
    return;
  }
  if (!chompyHas(CHOMPY_TOAD) && !Npcs.query().name("Bloated Toad").withinOf(CHOMPY_BAIT, 8).nearest()) {
    job.stage = "toads";
    await chompyCatchToads(bot, job);
    return;
  }
  // Spent arrows lie where the last bird stood.
  if (await questLootGroundItems(bot, { ids: [CHOMPY_ARROW], radius: 12 }))
    return;
  if (await chompyBait(bot))
    await Execution.delayTicks(3);
}

async function chompyGather(bot, job, name) {
  const src = CHOMPY_SOURCES[name];
  if (!await chompyWalk(bot, src.tile, 3, name))
    return;
  if (invFree() === 0 && bot.heldFood())
    await interactAny(bot.heldFood(), ["Eat"]);
  if (src.obj) {
    if (!await questLootGroundItems(bot, { ids: [src.obj], anchorTile: src.tile, radius: 6 }))
      await Execution.delayTicks(5); // taken by someone else: it comes back
    return;
  }
  const patch = Locs.query().where((l) => l.id === src.loc).withinOf(src.tile, 6).nearest();
  if (!patch) {
    questNoteFailure(bot, job.data, name, `Big Chompy: ${name}`);
    return;
  }
  bot.status = `Big Chompy: picking ${name}`;
  await interactAny(patch, ["Pick"]);
  await Execution.delayUntil(() => chompyHas(CHOMPY_FLAVOURS[name]), 6000);
}

async function chompyCook(bot, job) {
  if (!await chompyWalk(bot, CHOMPY_SPIT, 2, "the spit-roast"))
    return;
  const spit = Locs.query().where((l) => l.id === CHOMPY_SPIT_EMPTY).within(6).nearest();
  const raw = findQuestItem(CHOMPY_RAW);
  if (!spit || !raw) {
    await Execution.delayTicks(3); // the spit is busy for a few ticks after each roast
    return;
  }
  bot.status = "Big Chompy: roasting the chompy";
  await raw.useOn(spit);
  await Execution.delayUntil(() => chompyHas(CHOMPY_SEASONED) || chompyHas(CHOMPY_RUINED) || ChatDialog.isOpen(), 10000);
  if (ChatDialog.isOpen()) {
    const said = await chompyDialog(bot, job);
    const f = job.data.flavours ?? {};
    if (/find what bugs wants/.test(said))
      delete f.bugs;
    if (/find what fycie wants/.test(said))
      delete f.fycie;
  }
  if (chompyHas(CHOMPY_SEASONED))
    questSetProgress(job, 60);
  if (chompyHas(CHOMPY_RUINED)) {
    bot.log("Big Chompy: the chompy burnt - hunting another one");
    await interactAny(findQuestItem(CHOMPY_RUINED), ["Drop"]);
  }
}

// What the bank trip before the walk south has to bring for the stage the quest is at.
function chompyKit(bot, p) {
  const need = [];
  const owned = (id) => chompyOwned(bot, id);
  const axe = CHOMPY_AXES.filter((id) => owned(id) > 0);
  const wantArrows = (p < 10 ? 6 : 0) + (p < 55 || !chompyHas(CHOMPY_RAW) ? CHOMPY_HUNT_ARROWS : 0);
  if (p < 50 || !chompyHas(CHOMPY_RAW)) {
    if (owned(CHOMPY_ARROW) > 0)
      need.push({ id: CHOMPY_ARROW, qty: Math.min(owned(CHOMPY_ARROW), wantArrows + 6) });
    if (owned(CHOMPY_ARROW) < wantArrows) {
      if (axe.length > 0)
        need.push({ id: axe[0], qty: 1, anyOf: axe });
      for (const id of [CHOMPY_KNIFE, CHOMPY_CHISEL, CHOMPY_SHAFT, CHOMPY_HEADLESS, CHOMPY_TIPS, CHOMPY_WOLF_BONES, CHOMPY_ACHEY_LOGS]) {
        if (owned(id) > 0)
          need.push({ id, qty: Math.min(owned(id), id === CHOMPY_KNIFE || id === CHOMPY_CHISEL ? 1 : 30) });
      }
      if (owned(CHOMPY_FEATHER) > 0)
        need.push({ id: CHOMPY_FEATHER, qty: Math.min(owned(CHOMPY_FEATHER), 4 * wantArrows) });
    }
  }
  if (p >= 15) {
    const bellows = CHOMPY_BELLOWS.filter((id) => (bot.cachedBankOnly.get(id) ?? 0) > 0);
    if (bellows.length > 0 && chompyBellows() === null)
      need.push({ id: bellows[0], qty: 1, anyOf: CHOMPY_BELLOWS });
  }
  if (p >= 45 && owned(CHOMPY_BOW) > 0)
    need.push({ id: CHOMPY_BOW, qty: 1 });
  const coins = p < 10 ? 100 : (p >= 45 && owned(CHOMPY_BOW) === 0 ? CHOMPY_BOW_PRICE : 0);
  if (coins > 0)
    need.push({ id: COINS_ID, qty: coins });
  return need;
}

export const BIG_CHOMPY_QUEST = {
  aioId: "chompybird",
  name: "Big Chompy Bird Hunting",
  allowCrossWwm: false,
  side: "west",

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("chompybird");
    if (isQuestComplete(status))
      return "complete";
    if (ChatDialog.isOpen()) {
      await chompyDialog(bot, job);
      return "in_progress";
    }
    if (await sustainQuestHp(bot))
      return "in_progress";
    const started = status !== "not_started";
    let p = started ? questProgress(job, CHOMPY_STAGES, 5) : 0;
    // The journal mentions the lent bow only while it lies in the pack, not when it is wielded or banked.
    if (p === 40 && (chompyOwned(bot, CHOMPY_BOW) > 0 || chompyWorn(CHOMPY_BOW)))
      p = 45;
    const here = localTile();

    // Food, gear for the wolves and the arrow kit come from a bank before the walk south; again after a death.
    if (chompyInFeldip(here)) {
      job.data.packed = false;
      if (job.data.retreat) { // all the way out: down here nothing else brings food or a weapon
        job.stage = "retreat";
        await chompyWalk(bot, CHOMPY_WAY_OUT, 6, "Yanille bank");
        return "in_progress";
      }
    } else if (!job.data.packed) {
      job.stage = "pack";
      const required = chompyKit(bot, p);
      if (p < 10 && !required.some((r) => CHOMPY_AXES.includes(r.id)) && chompyOwned(bot, CHOMPY_ARROW) < 6)
        return "abort_missing_items"; // an achey tree gives nothing without an axe
      // Arrows still to be made mean wolf bones, and those mean a fight.
      const wolves = p < 10 || chompyOwned(bot, CHOMPY_ARROW) < CHOMPY_HUNT_ARROWS;
      const prep = await questPrepCombatAtBank(bot, { required, keepIds: CHOMPY_KEEP, optionalFood: 12, minFood: wolves ? CHOMPY_WOLF_FOOD : 0, needWeapon: wolves, label: "Big Chompy Bird Hunting" });
      if (prep === "not_ready")
        return "abort_not_ready";
      if (prep === "missing_items" && (job.data.misses = (job.data.misses ?? 0) + 1) >= 2)
        return "abort_missing_items";
      job.data.packed = prep === "ready";
      if (job.data.packed)
        job.data.retreat = false;
      return "in_progress";
    }

    if (p === 0) {
      job.stage = "start";
      const said = await chompyTalk(bot, job, "Rantz", CHOMPY_RANTZ);
      if (said && /sticksies from achey tree/.test(said))
        questSetProgress(job, 5);
      return "in_progress";
    }

    if (p === 5) {
      // Six home-made arrows for Rantz, six to hunt with; the made-them-yourself flag comes from fitting the tips.
      const made = await chompyFletch(bot, job, p, 6 + CHOMPY_HUNT_ARROWS);
      if (made === "abort" && chompyArrows() < 6) {
        bot.log("Big Chompy: cannot make the six ogre arrows (tools, axe or feathers missing)");
        return "abort_missing_items";
      }
      if (made === false)
        return "in_progress";
      job.stage = "give_arrows";
      const said = await chompyTalk(bot, job, "Rantz", CHOMPY_RANTZ, [CHOMPY_TOADIES]);
      if (said && /rantz takes six ogre arrows/.test(said))
        questSetProgress(job, said.includes("swamp gas") ? 15 : 10);
      return "in_progress";
    }

    if (p === 10) {
      job.stage = "ask_toadies";
      await chompyTalk(bot, job, "Rantz", CHOMPY_RANTZ, [CHOMPY_TOADIES]);
      return "in_progress";
    }

    // A chompy to roast is shot from stage 45 on, and again after a burnt or lost one.
    const holdsChompy = chompyHas(CHOMPY_RAW) || chompyHas(CHOMPY_SEASONED);
    const hunting = p === 45 || (p >= 50 && !holdsChompy);
    // 15 and 20: bellows from the chest in the cave, gas from the swamp, a fat toad shown to Rantz.
    if (p === 15 || p === 25 || p === 30 || hunting) {
      if (chompyBellows() === null && !chompyHas(CHOMPY_TOAD)) {
        job.stage = "bellows";
        if (job.data.bellowsBanked) {
          job.data.packed = false;
          job.data.bellowsBanked = false;
          await chompyWalk(bot, CHOMPY_WAY_OUT, 6, "Yanille bank"); // banking happens on the way out
          return "in_progress";
        }
        await chompyGetBellows(bot, job);
        return "in_progress";
      }
    }

    if (p === 15) {
      if (!chompyHas(CHOMPY_TOAD)) {
        job.stage = "toads";
        await chompyCatchToads(bot, job);
        return "in_progress";
      }
      job.stage = "show_toad";
      await chompyTalk(bot, job, "Rantz", CHOMPY_RANTZ);
      return "in_progress";
    }

    if (p === 25 || p === 30) {
      // The bait in the clearing; Rantz shoots at the chompy and misses (stage 40) while we stand within 20 tiles of him.
      job.stage = "bait_for_rantz";
      if (!chompyHas(CHOMPY_TOAD) && !Npcs.query().name("Bloated Toad").withinOf(CHOMPY_BAIT, 8).nearest()) {
        await chompyCatchToads(bot, job);
        return "in_progress";
      }
      if (await chompyBait(bot)) {
        await Execution.delayTicks(5);
        if ((job.data.waits = (job.data.waits ?? 0) + 1) % 4 === 0)
          job.journalDirty = true;
      }
      return "in_progress";
    }

    if (p === 40 || (p === 45 && !chompyHas(CHOMPY_BOW) && !chompyWorn(CHOMPY_BOW))) {
      if ((bot.cachedBankOnly.get(CHOMPY_BOW) ?? 0) > 0) {
        // Rantz hands out no bow while one is banked.
        job.stage = "bank_bow";
        job.data.packed = false;
        await chompyWalk(bot, new Tile(2612, 3092, 0), 6, "Yanille bank");
        return "in_progress";
      }
      job.stage = "borrow_bow";
      // 45 without the bow reads like 40 in the journal; two talks without a bow mean he wants to sell one.
      if ((p === 45 || (job.data.bowTalks ?? 0) >= 2) && invCountById(COINS_ID) < CHOMPY_BOW_PRICE) {
        if (chompyOwned(bot, COINS_ID) < CHOMPY_BOW_PRICE)
          return "abort_missing_items";
        job.data.packed = false;
        await chompyWalk(bot, new Tile(2612, 3092, 0), 6, "Yanille bank");
        return "in_progress";
      }
      if (await chompyTalk(bot, job, "Rantz", CHOMPY_RANTZ) !== null && !chompyHas(CHOMPY_BOW))
        job.data.bowTalks = (job.data.bowTalks ?? 0) + 1;
      return "in_progress";
    }

    if (hunting) {
      job.stage = "hunt";
      if (chompyArrows() < 1 && (job.data.arrowsShort || !GroundItems.query().where((g) => g.id === CHOMPY_ARROW).within(14).nearest())) {
        const made = await chompyFletch(bot, job, p, CHOMPY_HUNT_ARROWS);
        if (made === "abort")
          return "abort_missing_items";
        if (made === false)
          return "in_progress";
        job.data.arrowsShort = false;
      }
      await chompyHunt(bot, job);
      return "in_progress";
    }

    if (p === 50) {
      job.stage = "show_chompy";
      await chompyTalk(bot, job, "Rantz", CHOMPY_RANTZ);
      return "in_progress";
    }

    if (p === 55 || (p === 60 && !chompyHas(CHOMPY_SEASONED))) {
      const f = job.data.flavours ?? {};
      if (!f.rantz) {
        job.stage = "ask_rantz";
        await chompyTalk(bot, job, "Rantz", CHOMPY_RANTZ);
        return "in_progress";
      }
      // Asking the children is what rolls their wishes, so a wish is known only once they have been asked.
      if (!f.bugs) {
        job.stage = "ask_bugs";
        await chompyTalk(bot, job, "Bugs", CHOMPY_BUGS);
        return "in_progress";
      }
      if (!f.fycie) {
        job.stage = "ask_fycie";
        await chompyTalk(bot, job, "Fycie", CHOMPY_FYCIE);
        return "in_progress";
      }
      const missing = [f.rantz, f.bugs, f.fycie].find((name) => !chompyHas(CHOMPY_FLAVOURS[name]));
      if (missing) {
        job.stage = `gather_${missing.replace(" ", "_")}`;
        await chompyGather(bot, job, missing);
        return "in_progress";
      }
      job.stage = "roast";
      await chompyCook(bot, job);
      return "in_progress";
    }

    job.stage = "hand_over";
    await chompyTalk(bot, job, "Rantz", CHOMPY_RANTZ);
    return "in_progress";
  },

  async onFinish(bot) {
    for (let i = 0; i < 4 && chompyInCave(localTile()); i++)
      await chompyCaveHop(bot, false);
  }
};
