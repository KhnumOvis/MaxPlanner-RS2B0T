// src/quests/grandtree.js: The Grand Tree — 5 QP, 7,900 Agility, 18,400 Attack and 2,150 Magic XP (x10 on the server)
// Written from the 289 server scripts (quest_grandtree, area_gnome gnome_gate/gnome_glider/hazelmere) and maps; not yet run
// against a server.
import { ChatDialog, Execution, GroundItems, Locs, Npcs, Tile } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isKaramjaTile, isWithinTile, localTile, walkNear } from "../core/abiHelpers.js";
import { COINS_ID } from "../data/items.js";
import { isQuestComplete } from "../data/quests.js";
import { advanceQuestDialog, ensureQuestLoadout, findQuestItem, questFitForFight, questNoteFailure, questPrepCombatAtBank, questProgress, questSetProgress, questTravel, sustainQuestHp, talkThrough } from "./helpers.js";
import { questSafespotFight } from "./safespot.js";
import { ardMakeRoom } from "./p2pArdougne.js";

// quest_grandtree.obj
const GT_BARK = 783;
const GT_BOOK = 784;
const GT_JOURNAL = 785;
const GT_SCROLL = 786;
const GT_ORDER = 787;
const GT_KEY = 788;
// Twigs T, U, Z and O all read "Twigs"; each belongs on its own pillar, west to east.
const GT_TWIGS = [789, 790, 791, 792];
const GT_ROCK = 793;
const GT_PLANS = 794;
const GT_KEEP = [GT_BARK, GT_BOOK, GT_JOURNAL, GT_SCROLL, GT_ORDER, GT_KEY, ...GT_TWIGS, GT_ROCK, GT_PLANS, COINS_ID];

// One ship off Karamja is 30 coins; Femi asks 1000 to sneak us back in, but only after the boxes were refused at the gate.
const GT_FARE = 60;
const GT_FEMI_FEE = 1000;

const GT_NARNODE = new Tile(2466, 3497, 0);
const GT_NARNODE_UNDER = new Tile(2464, 9897, 0);
const GT_HAZELMERE = new Tile(2678, 3086, 1);
const GT_GLOUGH = new Tile(2478, 3463, 1);
const GT_CUPBOARD_STAND = new Tile(2477, 3464, 1);
const GT_CHEST_STAND = new Tile(2482, 3463, 1);
const GT_CLIMB_STAND = new Tile(2484, 3463, 1);
const GT_TRAPDOOR_STAND = new Tile(2487, 3465, 2);
const GT_MIDDLE_LADDER = new Tile(2466, 3495, 2);
const GT_CHARLIE = new Tile(2464, 3495, 3);
const GT_JAIL = new Tile(2464, 3496, 3);
const GT_PILOT = new Tile(2464, 3501, 3);
const GT_SHIPYARD_GATE_WEST = new Tile(2944, 3041, 0);
const GT_SHIPYARD_GATE_EAST = new Tile(2946, 3041, 0);
const GT_CRASH = new Tile(2917, 3058, 0);
const GT_FOREMAN = new Tile(2999, 3043, 0);
const GT_FEMI = new Tile(2459, 3382, 0);
const GT_ANITA_STAIRS = new Tile(2389, 3511, 0);
const GT_ANITA = new Tile(2390, 3514, 1);
const GT_CAVE_LANDING = new Tile(2491, 9864, 0);
const GT_CAVE_LADDER = new Tile(2464, 9896, 0);

// quest_grandtree.loc and the maps
const GT_CUPBOARD_SHUT = 2434;
const GT_CUPBOARD_OPEN = 2435;
const GT_CHEST = 2436;
const GT_PILLARS = [2440, 2441, 2442, 2443];
const GT_PILLAR_TILES = [2485, 2486, 2487, 2488].map((x) => new Tile(x, 3467, 2));
const GT_TRAPDOOR = 2444;
const GT_CLIMB_TREE = 2447;
const GT_DOWN_TREE = 2448;
const GT_LADDER_MIDDLE = 2884;
const GT_CAVE_LADDER_LOC = 1755;
const GT_ROOT_LOCS = [1985, 1986];
const GT_SPIRAL_UP = 1742;
const GT_SPIRAL_DOWN = 1744;
const GT_DEMON_NPC = 677;

// daconia_coords: the King hides the rock under one of these fifteen roots (random_range(1,15)).
const GT_ROOTS = [
  [2456, 9886], [2457, 9881], [2455, 9874], [2443, 9878], [2439, 9881], [2444, 9893], [2452, 9893], [2465, 9891],
  [2468, 9890], [2467, 9896], [2473, 9897], [2481, 9904], [2485, 9885], [2490, 9889], [2467, 9872]
].map(([x, z]) => new Tile(x, z, 0));

// Every answer this quest asks for, so a talk left open mid-chain can be finished from anywhere.
// The King's translation: "None of the above." twice, then the seal, the rocks and the tree; the specific lines come first.
// The shipyard worker wants Ka-Lu-Min; the foreman asks about Glough's wife, his dinner and his girlfriend; a wrong
// answer to either makes them attack. "OK then" lifts Femi's boxes at the gate, which keeps her cart free later.
const GT_ANSWERS = [
  /you seem worried/i, /i'd be happy to help/i, /^i think so/i,
  /king's seal/i, /gave the man daconia/i, /daconia rocks will kill/i, /^none of the above/i,
  /take me to karamja/i, /^glough sent me/i, /^ka\.$/i, /^lu\.$/i, /^min\.$/i,
  /sadly his wife/i, /worm holes/i, /^anita\.$/i, /^ok then/i, /better get going/i
];

// Server stages (quest_grandtree.constant); the journal keeps every finished step, so the newest line comes first.
const GT_STAGES = [
  [150, /has seen the light/],
  [140, /he should be in these caves somewhere/],
  [130, /investigate what's behind the/],
  [120, /isn't convinced but gave me some/],
  [110, /i should talk to the king and see what he says/],
  [100, /has suggested i ask anita/],
  [90, /i have an invoice that the foreman had/],
  [80, /has told me to use the glider/],
  [70, /i should go speak to him again/],
  [60, /agreed to search glough's house/],
  [50, /said i can speak to charlie/],
  [40, /maybe i should have a chat with/],
  [30, /the king wants me to tell glough/],
  [20, /i then need to give the message/],
  [10, /has asked me to take a sample/]
];

const gtBox = (x1, x2, z1, z2, level = null) => (t) => !!t && t.x >= x1 && t.x <= x2 && t.z >= z1 && t.z <= z2 && (level === null || t.level === level);
const gtInCaves = gtBox(2420, 2500, 9856, 9919);
const gtOnPillars = gtBox(2483, 2490, 3462, 3468, 2);
const gtInCell = (t) => !!t && t.level === 3 && t.x === GT_JAIL.x && t.z === GT_JAIL.z;
const gtInShipyard = gtBox(2945, 3010, 3005, 3070, 0);
const gtOnKaramjaSide = (t) => !!t && (t.level ?? 0) === 0 && isKaramjaTile(t);
const gtInStronghold = gtBox(2365, 2540, 3384, 3540);
const gtAtAnita = gtBox(2386, 2392, 3512, 3516, 1);
const gtHas = (id) => invCountById(id) > 0;
const gtBanked = (bot, id) => (bot.cachedBankOnly.get(id) ?? 0) > 0;

async function gtTalk(bot, job, name, tile, label = name, radius = 8) {
  const res = await talkThrough(bot, name, tile, GT_ANSWERS, { label, radius });
  if (res.talked)
    job.journalDirty = true;
  return res;
}

// Out of the caves by the ladder under the trunk; the trapdoor beside it opens only once the quest is done.
async function gtLeaveCaves(bot) {
  if (!isWithinTile(GT_CAVE_LADDER, 2)) {
    bot.status = "Grand Tree: walking to the cave ladder";
    await walkNear(GT_CAVE_LADDER, 1, false);
    return false;
  }
  const ladder = Locs.query().where((l) => l.id === GT_CAVE_LADDER_LOC).within(5).nearest();
  if (!ladder)
    return false;
  bot.status = "Grand Tree: climbing out of the root caves";
  await interactAny(ladder, ["Climb-up", "Climb up", "Climb"]);
  return await Execution.delayUntil(() => !gtInCaves(localTile()), 6000);
}

// Glough's top floor has no way off but this tree and the trapdoor, and the walker knows neither.
async function gtLeavePillars(bot) {
  const tree = Locs.query().where((l) => l.id === GT_DOWN_TREE).within(8).nearest();
  if (!tree)
    return false;
  bot.status = "Grand Tree: climbing down from Glough's top floor";
  await interactAny(tree, ["Climb-down", "Climb down"]);
  return await Execution.delayUntil(() => !gtOnPillars(localTile()), 6000);
}

// The shipyard is on Karamja but fenced. Leave through its gate before routing to a dock.
async function gtLeaveShipyard(bot) {
  if (!isWithinTile(GT_SHIPYARD_GATE_EAST, 1)) {
    bot.status = "Grand Tree: walking to the shipyard gate";
    await walkNear(GT_SHIPYARD_GATE_EAST, 0, false);
    return false;
  }
  const gate = Locs.query().name("Gate").withinOf(GT_SHIPYARD_GATE_EAST, 2).nearest();
  if (gate)
    await interactAny(gate, ["Open"]);
  return await Execution.delayUntil(() => isWithinTile(GT_SHIPYARD_GATE_WEST, 1) && !gtInShipyard(localTile()), 5000);
}

// Anita's house is one spiral staircase up, which the walker does not know either.
async function gtLeaveAnita(bot) {
  const stairs = Locs.query().where((l) => l.id === GT_SPIRAL_DOWN).within(6).nearest();
  if (!stairs)
    return false;
  bot.status = "Grand Tree: leaving Anita's house";
  await interactAny(stairs, ["Climb-down", "Climb down"]);
  return await Execution.delayUntil(() => !gtAtAnita(localTile()), 6000);
}

// Walks anywhere, first out of the pockets the walker cannot route out of. True once there.
async function gtGo(bot, tile, radius, label) {
  const here = localTile();
  if (gtInCaves(here) && !gtInCaves(tile)) {
    await gtLeaveCaves(bot);
    return false;
  }
  if (gtOnPillars(here) && !gtOnPillars(tile)) {
    await gtLeavePillars(bot);
    return false;
  }
  if (gtAtAnita(here) && !gtAtAnita(tile)) {
    await gtLeaveAnita(bot);
    return false;
  }
  if (gtInShipyard(here) && !gtInShipyard(tile)) {
    await gtLeaveShipyard(bot);
    return false;
  }
  if (isWithinTile(tile, radius))
    return true;
  if (gtOnKaramjaSide(tile)) {
    // Only the glider goes there; a ship would land in Brimhaven, and the walker would sail us off from the shipyard.
    if (!gtOnKaramjaSide(here))
      return false;
    bot.status = `Grand Tree: walking to ${label}`;
    await walkNear(tile, radius, false);
    return isWithinTile(tile, radius);
  }
  if (gtOnKaramjaSide(here) && invCountById(COINS_ID) < 30)
    bot.log("Grand Tree: on Karamja with less than one boat fare");
  return await questTravel(bot, tile, radius, label, GT_FARE);
}

// Room in the pack for what the next talk or search hands over: eat first, else bank everything that is not the quest's.
async function gtRoom(bot, slots) {
  if (invFree() >= slots)
    return true;
  const food = bot.heldFood();
  if (food) {
    await interactAny(food, ["Eat"]);
    await Execution.delayTicks(2);
    return invFree() >= slots;
  }
  const here = localTile();
  if (gtInCaves(here) || gtOnPillars(here) || gtAtAnita(here)) {
    await gtGo(bot, GT_NARNODE, 30, "the Grand Tree");
    return false;
  }
  const bank = bot.resolveNearestBank(true);
  if (!bank)
    return false;
  return await ardMakeRoom(bot, slots, bank.tile, GT_KEEP);
}

// Charlie appears only when the middle ladder is climbed (or on a login in the cell), so always come up that way.
async function gtReachCharlie(bot) {
  const here = localTile();
  if (here?.level === 3 && isWithinTile(GT_CHARLIE, 6) && Npcs.query().name("Charlie").within(8).nearest())
    return true;
  if (here?.level === 3 && isWithinTile(GT_CHARLIE, 6)) {
    // Up here without him: go down a floor and come back by the middle ladder.
    const down = Locs.query().where((l) => l.id === GT_LADDER_MIDDLE || /ladder/i.test(String(l.name ?? ""))).within(6).nearest();
    if (down)
      await interactAny(down, ["Climb-down", "Climb down"]);
    await Execution.delayUntil(() => localTile()?.level !== 3, 5000);
    return false;
  }
  if (!isWithinTile(GT_MIDDLE_LADDER, 2)) {
    await gtGo(bot, GT_MIDDLE_LADDER, 1, "the Grand Tree middle ladder");
    return false;
  }
  const ladder = Locs.query().where((l) => l.id === GT_LADDER_MIDDLE).within(4).nearest();
  if (!ladder)
    return false;
  bot.status = "Grand Tree: climbing the middle ladder to the cells";
  if (!await interactAny(ladder, ["Climb-up", "Climb up"])) {
    await interactAny(ladder, ["Climb"]);
    await Execution.delayUntil(() => ChatDialog.isOpen(), 3000);
    if (ChatDialog.isOpen())
      await advanceQuestDialog(bot, [/^climb up/i], { label: "Ladder" });
  }
  await Execution.delayUntil(() => localTile()?.level === 3, 5000);
  return false;
}

async function gtToPillars(bot) {
  if (gtOnPillars(localTile()))
    return true;
  if (!isWithinTile(GT_CLIMB_STAND, 2)) {
    await gtGo(bot, GT_CLIMB_STAND, 1, "Glough's house");
    return false;
  }
  const tree = Locs.query().where((l) => l.id === GT_CLIMB_TREE).within(4).nearest();
  if (!tree)
    return false;
  bot.status = "Grand Tree: climbing to Glough's top floor";
  await interactAny(tree, ["Climb-up", "Climb up"]);
  await Execution.delayUntil(() => gtOnPillars(localTile()), 6000);
  return gtOnPillars(localTile());
}

// Into the root caves by Glough's trapdoor, which opens from stage 130 on; at 130 his speech and the demon follow.
async function gtDropIn(bot) {
  if (!await gtToPillars(bot))
    return false;
  if (!isWithinTile(GT_TRAPDOOR_STAND, 0))
    await walkNear(GT_TRAPDOOR_STAND, 0, false);
  const trapdoor = Locs.query().where((l) => l.id === GT_TRAPDOOR).within(4).nearest();
  if (!trapdoor)
    return false;
  bot.status = "Grand Tree: opening Glough's trapdoor";
  await interactAny(trapdoor, ["Open"]);
  return await Execution.delayUntil(() => gtInCaves(localTile()), 6000);
}

async function gtPlaceTwigs(bot, job) {
  if (!await gtToPillars(bot))
    return;
  const i = GT_TWIGS.findIndex((id) => gtHas(id));
  const twig = findQuestItem(GT_TWIGS[i]);
  const pillar = Locs.query().where((l) => l.id === GT_PILLARS[i]).within(8).nearest();
  if (!twig || !pillar) {
    questNoteFailure(bot, job.data, "pillar", "Grand Tree: pillar");
    return;
  }
  if (!isWithinTile(new Tile(GT_PILLAR_TILES[i].x, 3466, 2), 0))
    await walkNear(new Tile(GT_PILLAR_TILES[i].x, 3466, 2), 0, false);
  bot.status = `Grand Tree: laying twig ${i + 1} of 4`;
  await twig.useOn(pillar);
  await Execution.delayUntil(() => !gtHas(GT_TWIGS[i]) || ChatDialog.isOpen(), 5000);
  if (ChatDialog.isOpen()) {
    await advanceQuestDialog(bot, [], { label: "Pillar" });
    job.journalDirty = true;
  }
  if (GT_TWIGS.every((id) => !gtHas(id)))
    job.journalDirty = true;
}

// Twigs already lying on their pillars count as neither held nor lost; the King's fresh set replaces any held ones.
function gtTwigsLaid() {
  return GT_PILLAR_TILES.filter((t, i) => GroundItems.query().where((g) => g.id === GT_TWIGS[i]).withinOf(t, 0).nearest()).length;
}

async function gtFightDemon(bot, job) {
  const demon = Npcs.query().where((n) => n.id === GT_DEMON_NPC).within(20).nearest();
  if (!demon) {
    // Just landed: Glough talks first and the demon arrives after; one that wandered off is gone for good.
    job.data.noDemon = (job.data.noDemon ?? 0) + 1;
    if (job.data.noDemon >= 12) {
      job.data.noDemon = 0;
      await gtLeaveCaves(bot); // dropping in again replays the speech and brings a new demon
      return;
    }
    if (!isWithinTile(GT_CAVE_LANDING, 6))
      await walkNear(GT_CAVE_LANDING, 2, false);
    await Execution.delayTicks(2);
    return;
  }
  job.data.noDemon = 0;
  const fight = await questSafespotFight(bot, "grandtree", "demon", {
    npcNames: ["Black Demon"], npcIds: [GT_DEMON_NPC], anchorTile: GT_CAVE_LANDING, radius: 18, minFoodHp: 0.55, retreatHp: 0.35,
    dialogMatchers: GT_ANSWERS, needs: 0, label: "Black Demon"
  });
  if (fight === "retreat_low_hp") {
    // More than 17 tiles away the demon is deleted; out by the ladder, eat and bank, then the trapdoor again.
    bot.log("Grand Tree: out of food against the Black Demon - retreating");
    job.data.kitReady = false;
    job.data.retreat = true;
  }
}

async function gtSearchRoots(bot, job) {
  if (invFree() === 0 && !await gtRoom(bot, 1))
    return;
  const i = (job.data.rootIdx ?? 0) % GT_ROOTS.length;
  const root = GT_ROOTS[i];
  const loc = Locs.query().where((l) => GT_ROOT_LOCS.includes(l.id)).withinOf(root, 1).nearest();
  if (!loc) {
    if (!isWithinTile(root, 3)) {
      bot.status = `Grand Tree: walking to root ${i + 1} of 15`;
      await walkNear(root, 2, false);
      return;
    }
    if (questNoteFailure(bot, job.data, `root${i}`, `Grand Tree: root ${i + 1}`) >= 3)
      job.data.rootIdx = i + 1;
    return;
  }
  bot.status = `Grand Tree: searching root ${i + 1} of 15`;
  await interactAny(loc, ["Search"]);
  await Execution.delayUntil(() => gtHas(GT_ROCK) || ChatDialog.isOpen(), 8000);
  if (ChatDialog.isOpen())
    await advanceQuestDialog(bot, [], { label: "Root" });
  if (!gtHas(GT_ROCK))
    job.data.rootIdx = i + 1;
}

// The glider out (stage 80): coins for the ship home and Femi, two free slots, then the pilot on top of the tree.
async function gtFly(bot, job) {
  const coins = invCountById(COINS_ID);
  const owned = coins + (bot.cachedBankOnly.get(COINS_ID) ?? 0);
  const want = owned >= GT_FARE + GT_FEMI_FEE && !job.data.fareShort ? GT_FARE + GT_FEMI_FEE : GT_FARE;
  if (coins < want || invFree() < 2) {
    job.stage = "pack_fare";
    if (owned < GT_FARE && bot.hasAuditedBankOnce)
      return "abort_missing_items";
    if (invFree() < 2 && !await gtRoom(bot, 2))
      return "in_progress";
    const prep = await ensureQuestLoadout(bot, { required: [{ id: COINS_ID, qty: want }], optionalFood: 4, keepIds: GT_KEEP });
    if (prep === "missing_items") {
      if (invCountById(COINS_ID) < GT_FARE)
        return "abort_missing_items";
      job.data.fareShort = true; // the ship home is there; Femi's fee would only be needed after refused boxes
    }
    return "in_progress";
  }
  job.stage = "glider";
  if (!await gtGo(bot, GT_PILOT, 3, "the gnome glider"))
    return "in_progress";
  await gtTalk(bot, job, "Gnome pilot", GT_PILOT, "Gnome pilot", 4);
  if (!await Execution.delayUntil(() => isWithinTile(GT_CRASH, 12), 6000))
    job.journalDirty = true;
  return "in_progress";
}

async function gtForeman(bot, job) {
  if (!gtInShipyard(localTile())) {
    job.stage = "shipyard_gate";
    if (!isWithinTile(GT_SHIPYARD_GATE_WEST, 1)) {
      await gtGo(bot, GT_SHIPYARD_GATE_WEST, 0, "the shipyard gate");
      return;
    }
    const gate = Locs.query().name("Gate").withinOf(GT_SHIPYARD_GATE_WEST, 2).nearest();
    if (!gate)
      return;
    bot.status = "Grand Tree: asking to be let into the shipyard";
    await interactAny(gate, ["Open"]);
    await Execution.delayUntil(() => ChatDialog.isOpen() || gtInShipyard(localTile()), 6000);
    if (ChatDialog.isOpen())
      await advanceQuestDialog(bot, GT_ANSWERS, { label: "Shipyard worker" });
    await Execution.delayUntil(() => gtInShipyard(localTile()), 6000);
    return;
  }
  job.stage = "foreman";
  // He walks us to his office first, so talk to him wherever he stands now.
  const foreman = Npcs.query().name("Foreman").within(30).nearest();
  if (!foreman) {
    await walkNear(GT_FOREMAN, 4, false);
    return;
  }
  if (invFree() === 0) {
    const food = bot.heldFood();
    if (food)
      await interactAny(food, ["Eat"]);
  }
  await gtTalk(bot, job, "Foreman", foreman.tile(), "Foreman", 30);
  await Execution.delayUntil(() => gtHas(GT_ORDER), 3000);
  // A foreman killed after a wrong answer drops the order.
  if (!gtHas(GT_ORDER) && GroundItems.query().where((g) => g.id === GT_ORDER).within(10).nearest()) {
    const order = GroundItems.query().where((g) => g.id === GT_ORDER).within(10).nearest();
    await interactAny(order, ["Take"]);
  }
}

async function gtAnita(bot, job) {
  if (!gtAtAnita(localTile())) {
    if (!isWithinTile(GT_ANITA_STAIRS, 2)) {
      await gtGo(bot, GT_ANITA_STAIRS, 1, "Anita's house");
      return;
    }
    const stairs = Locs.query().where((l) => l.id === GT_SPIRAL_UP).within(4).nearest();
    if (stairs) {
      await interactAny(stairs, ["Climb-up", "Climb up"]);
      await Execution.delayUntil(() => gtAtAnita(localTile()), 6000);
    }
    return;
  }
  if (!await gtRoom(bot, 1))
    return;
  await gtTalk(bot, job, "Anita", GT_ANITA, "Anita", 5);
}

async function gtOpenChest(bot, job) {
  if (!await gtRoom(bot, 1))
    return;
  if (!isWithinTile(GT_CHEST_STAND, 1)) {
    await gtGo(bot, GT_CHEST_STAND, 1, "Glough's chest");
    return;
  }
  const chest = Locs.query().where((l) => l.id === GT_CHEST).within(4).nearest();
  const key = findQuestItem(GT_KEY);
  if (!chest || !key)
    return;
  bot.status = "Grand Tree: unlocking Glough's chest";
  await key.useOn(chest);
  await Execution.delayUntil(() => gtHas(GT_PLANS) || ChatDialog.isOpen(), 6000);
  if (ChatDialog.isOpen())
    await advanceQuestDialog(bot, [], { label: "Chest" });
  if (gtHas(GT_PLANS))
    questSetProgress(job, 110);
}

async function gtCupboard(bot, job) {
  if (!await gtRoom(bot, 1))
    return;
  if (!isWithinTile(GT_CUPBOARD_STAND, 1)) {
    await gtGo(bot, GT_CUPBOARD_STAND, 1, "Glough's cupboard");
    return;
  }
  const open = Locs.query().where((l) => l.id === GT_CUPBOARD_OPEN).within(4).nearest();
  if (!open) {
    const shut = Locs.query().where((l) => l.id === GT_CUPBOARD_SHUT).within(4).nearest();
    if (shut)
      await interactAny(shut, ["Open"]);
    await Execution.delayUntil(() => !!Locs.query().where((l) => l.id === GT_CUPBOARD_OPEN).within(4).nearest(), 4000);
    return;
  }
  bot.status = "Grand Tree: searching Glough's cupboard";
  await interactAny(open, ["Search"]);
  await Execution.delayUntil(() => gtHas(GT_JOURNAL) || ChatDialog.isOpen(), 5000);
  if (ChatDialog.isOpen())
    await advanceQuestDialog(bot, [], { label: "Cupboard" });
  if (gtHas(GT_JOURNAL))
    questSetProgress(job, 70);
}

export const GRAND_TREE_QUEST = {
  aioId: "grandtree",
  name: "The Grand Tree",
  allowCrossWwm: false,
  side: "west",
  // Behind Glough's trapdoor fighting on, or walking back past the demon, is the only way out.
  isCommitted: (t) => gtInCaves(t) && !!Npcs.query().where((n) => n.id === GT_DEMON_NPC).within(20).nearest(),

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("grandtree");
    if (isQuestComplete(status))
      return "complete";
    // Several talks walk, teleport and pause before speaking again; finish whatever is still open first.
    if (ChatDialog.isOpen()) {
      await advanceQuestDialog(bot, GT_ANSWERS, { label: "The Grand Tree" });
      job.journalDirty = true;
      return "in_progress";
    }
    if (await sustainQuestHp(bot))
      return "in_progress";
    const started = status !== "not_started";
    const p = started ? questProgress(job, GT_STAGES, 10) : 0;
    const here = localTile();

    if (job.data.retreat) {
      job.stage = "retreat";
      if (gtInCaves(here)) {
        await gtLeaveCaves(bot);
        return "in_progress";
      }
      job.data.retreat = false;
    }

    // ---- Start: the King leads us down to the foundations and back up ----
    if (p === 0) {
      job.stage = "start";
      if (!await gtRoom(bot, 2))
        return "in_progress";
      if (gtInCaves(here)) {
        await gtTalk(bot, job, "King Narnode Shareen", GT_NARNODE_UNDER, "King Narnode");
        return "in_progress";
      }
      if (!await gtGo(bot, GT_NARNODE, 6, "King Narnode"))
        return "in_progress";
      const res = await gtTalk(bot, job, "King Narnode Shareen", GT_NARNODE, "King Narnode", 6);
      if (res.optionsPicked.some((o) => /happy to help/i.test(o)))
        questSetProgress(job, 10);
      return "in_progress";
    }

    // Before the demon nothing happens in the caves but the King's opening walk; climb out of them.
    if (p < 130 && gtInCaves(here)) {
      job.stage = "leave_caves";
      await gtLeaveCaves(bot);
      return "in_progress";
    }

    if (p === 10) {
      if (!gtHas(GT_BARK)) {
        job.stage = "new_bark";
        if (!await gtRoom(bot, 2) || !await gtGo(bot, GT_NARNODE, 6, "King Narnode"))
          return "in_progress";
        await gtTalk(bot, job, "King Narnode Shareen", GT_NARNODE, "King Narnode", 6);
        return "in_progress";
      }
      job.stage = "hazelmere";
      if (!await gtGo(bot, GT_HAZELMERE, 6, "Hazelmere"))
        return "in_progress";
      await gtTalk(bot, job, "Hazelmere", GT_HAZELMERE, "Hazelmere", 6);
      if (!gtHas(GT_BARK))
        questSetProgress(job, 20);
      return "in_progress";
    }

    if (p === 20 || p === 40) {
      job.stage = p === 20 ? "translate" : "news_from_glough";
      if (!await gtGo(bot, GT_NARNODE, 6, "King Narnode"))
        return "in_progress";
      await gtTalk(bot, job, "King Narnode Shareen", GT_NARNODE, "King Narnode", 6);
      return "in_progress";
    }

    if (p === 30) {
      job.stage = "tell_glough";
      if (!await gtGo(bot, GT_GLOUGH, 5, "Glough"))
        return "in_progress";
      await gtTalk(bot, job, "Glough", GT_GLOUGH, "Glough", 6);
      return "in_progress";
    }

    if (p === 50) {
      job.stage = "charlie";
      if (!await gtReachCharlie(bot))
        return "in_progress";
      await gtTalk(bot, job, "Charlie", GT_CHARLIE, "Charlie", 6);
      return "in_progress";
    }

    if (p === 60) {
      job.stage = "cupboard";
      if (gtHas(GT_JOURNAL)) {
        questSetProgress(job, 70);
        return "in_progress";
      }
      await gtCupboard(bot, job);
      return "in_progress";
    }

    if (p === 70) {
      // Glough has us jailed; Charlie, then the King, finish the chain. Interrupted in the cell, Charlie picks it up.
      if (gtInCell(here)) {
        job.stage = "jail";
        await gtTalk(bot, job, "Charlie", GT_CHARLIE, "Charlie", 3);
        return "in_progress";
      }
      job.stage = "confront_glough";
      if (!await gtGo(bot, GT_GLOUGH, 5, "Glough"))
        return "in_progress";
      await gtTalk(bot, job, "Glough", GT_GLOUGH, "Glough", 6);
      return "in_progress";
    }

    if (p === 80) {
      if (!here) {
        await Execution.delayTicks(1);
        return "in_progress";
      }
      if (gtOnKaramjaSide(here)) {
        if (!gtHas(GT_ORDER) && invFree() === 0 && !bot.heldFood())
          bot.log("Grand Tree: full pack at the shipyard - the lumber order will be dropped");
        await gtForeman(bot, job);
        return "in_progress";
      }
      return await gtFly(bot, job);
    }

    if (p === 90) {
      // Home with the order: the gate guards turn us away now, Femi's cart takes us in, Charlie gives the next clue.
      if (gtInStronghold(here)) {
        job.stage = "charlie_order";
        if (!await gtReachCharlie(bot))
          return "in_progress";
        await gtTalk(bot, job, "Charlie", GT_CHARLIE, "Charlie", 6);
        return "in_progress";
      }
      job.stage = "femi";
      if (!await gtGo(bot, GT_FEMI, 4, "Femi"))
        return "in_progress";
      await gtTalk(bot, job, "Femi", GT_FEMI, "Femi", 6);
      await Execution.delayUntil(() => gtInStronghold(localTile()), 6000);
      return "in_progress";
    }

    if (p === 100 || (p === 110 && !gtHas(GT_PLANS))) {
      if (!gtHas(GT_KEY)) {
        if (gtBanked(bot, GT_KEY) || (p === 110 && gtBanked(bot, GT_PLANS))) {
          job.stage = "bank_key";
          const required = gtBanked(bot, GT_PLANS) ? [{ id: GT_PLANS, qty: 1 }] : [{ id: GT_KEY, qty: 1 }];
          if (await ensureQuestLoadout(bot, { required, keepIds: GT_KEEP }) === "missing_items")
            return "abort_missing_items";
          return "in_progress";
        }
        job.stage = "anita";
        await gtAnita(bot, job);
        return "in_progress";
      }
      job.stage = "glough_chest";
      await gtOpenChest(bot, job);
      return "in_progress";
    }

    // From here on the demon waits: food and gear come from a bank on the ground, before Glough's tree.
    const inCaves = gtInCaves(here);
    if (p >= 110 && p <= 130 && !inCaves && !job.data.kitReady) {
      job.stage = "demon_kit";
      if (gtOnPillars(here) && bot.foodInPack() >= 8) {
        job.data.kitReady = true; // resumed up here with food enough
        return "in_progress";
      }
      if (gtOnPillars(here) || gtAtAnita(here)) {
        await gtGo(bot, GT_CLIMB_STAND, 30, "Glough's house");
        return "in_progress";
      }
      const prep = await questPrepCombatAtBank(bot, { keepIds: GT_KEEP, optionalFood: 20, minFood: 8, safespotQuest: "grandtree", label: "The Grand Tree" });
      if (prep === "not_ready")
        return "abort_not_ready";
      job.data.kitReady = prep === "ready";
      return "in_progress";
    }
    if (p === 130 && !inCaves && job.data.kitReady && !await questFitForFight(bot, { needs: 8 }))
      job.data.kitReady = false; // came back from a death or a retreat

    if (p === 110) {
      job.stage = "show_plans";
      if (!await gtRoom(bot, 4) || !await gtGo(bot, GT_NARNODE, 6, "King Narnode"))
        return "in_progress";
      await gtTalk(bot, job, "King Narnode Shareen", GT_NARNODE, "King Narnode", 6);
      return "in_progress";
    }

    if (p === 120) {
      if (GT_TWIGS.some((id) => gtHas(id))) {
        job.stage = "twigs";
        await gtPlaceTwigs(bot, job);
        return "in_progress";
      }
      if (gtOnPillars(here) && gtTwigsLaid() === 4) {
        job.journalDirty = true; // all four lie on their pillars; the journal should say 130 by now
        await Execution.delayTicks(3);
        return "in_progress";
      }
      job.stage = "ask_twigs";
      if (!await gtRoom(bot, 4) || !await gtGo(bot, GT_NARNODE, 6, "King Narnode"))
        return "in_progress";
      await gtTalk(bot, job, "King Narnode Shareen", GT_NARNODE, "King Narnode", 6);
      return "in_progress";
    }

    // ---- Root caves: the demon, the King and the Daconia rock ----
    if (p === 150 && !inCaves && !gtHas(GT_ROCK) && gtBanked(bot, GT_ROCK)) {
      job.stage = "bank_rock";
      if (await ensureQuestLoadout(bot, { required: [{ id: GT_ROCK, qty: 1 }], keepIds: GT_KEEP }) === "missing_items")
        return "abort_missing_items";
      return "in_progress";
    }
    if (!inCaves) {
      job.stage = "trapdoor";
      if (await gtDropIn(bot))
        job.data.noDemon = 0;
      return "in_progress";
    }

    if (p === 130) {
      job.stage = "black_demon";
      await gtFightDemon(bot, job);
      return "in_progress";
    }

    if (p === 140 || gtHas(GT_ROCK)) {
      job.stage = p === 140 ? "tell_king" : "give_rock";
      if (!isWithinTile(GT_NARNODE_UNDER, 5)) {
        await walkNear(GT_NARNODE_UNDER, 3, false);
        return "in_progress";
      }
      await gtTalk(bot, job, "King Narnode Shareen", GT_NARNODE_UNDER, "King Narnode", 8);
      return "in_progress";
    }

    // 150: the rock comes only while none is owned, bank included, and only into a free slot.
    if (gtBanked(bot, GT_ROCK)) {
      job.stage = "bank_rock";
      await gtLeaveCaves(bot);
      return "in_progress";
    }
    job.stage = "roots";
    await gtSearchRoots(bot, job);
    return "in_progress";
  },

  async onFinish(bot) {
    for (let i = 0; i < 4 && gtInCaves(localTile()); i++)
      await gtLeaveCaves(bot);
    for (let i = 0; i < 3 && gtOnPillars(localTile()); i++)
      await gtLeavePillars(bot);
    for (let i = 0; i < 3 && gtAtAnita(localTile()); i++)
      await gtLeaveAnita(bot);
    for (let i = 0; i < 6 && gtInShipyard(localTile()); i++)
      await gtLeaveShipyard(bot);
  }
};
