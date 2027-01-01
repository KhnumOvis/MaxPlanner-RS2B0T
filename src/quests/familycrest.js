// src/quests/familycrest.js: Native Family Crest — driven by the server's own quest stages
import { ChatDialog, Equipment, Execution, Npcs, Skills, Tile, events } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isSameSideOfMountain, isWithinTile, localTile, walkNear } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { advanceQuestDialog, climbTransition, ensureQuestLoadout, findQuestItem, findQuestLoc, questClearFailure, questFitForFight, questNoteFailure, questPrepCombatAtBank, questProgress, questSetProgress, sustainQuestHp, talkThrough } from "./helpers.js";
import { questSafespotFight } from "./safespot.js";

// Stages, ids and tiles checked against the 2004scape 289 content (quest_crest, gem_trader, mining,
// smelting, jewellery, spell scripts and the map files).
const FC_FISH_IDS = [315, 329, 361, 365, 373]; // shrimps, salmon, tuna, bass, swordfish
const FC_ANTIPOISON_IDS = [179, 177, 175, 2446]; // smallest dose first: the whole vial is handed over
const FC_RUBY_ID = 1603;
const FC_RING_MOULD_ID = 1592;
const FC_NECKLACE_MOULD_ID = 1597;
const FC_PERFECT_ORE_ID = 446;
const FC_PERFECT_BAR_ID = 2365;
const FC_PERFECT_RING_ID = 773;
const FC_PERFECT_NECKLACE_ID = 774;
const FC_GAUNTLETS_STEEL_ID = 778;
const FC_CREST_CALEB_ID = 779;
const FC_CREST_AVAN_ID = 780;
const FC_CREST_JOHNATHON_ID = 781;
const FC_CREST_FULL_ID = 782;
const FC_CREST_PARTS = [FC_CREST_CALEB_ID, FC_CREST_AVAN_ID, FC_CREST_JOHNATHON_ID];
const FC_PICKAXE_IDS = [1265, 1267, 1269, 1271, 1273, 1275];

const FC_DEATH_RUNE_ID = 560;
const FC_AIR_RUNE_ID = 556;
const FC_WATER_RUNE_ID = 555;
const FC_EARTH_RUNE_ID = 557;
const FC_FIRE_RUNE_ID = 554;
const FC_BLASTS = [
  { spell: "Wind Blast", runes: { [FC_AIR_RUNE_ID]: 3, [FC_DEATH_RUNE_ID]: 1 } },
  { spell: "Water Blast", runes: { [FC_WATER_RUNE_ID]: 3, [FC_AIR_RUNE_ID]: 3, [FC_DEATH_RUNE_ID]: 1 } },
  { spell: "Earth Blast", runes: { [FC_EARTH_RUNE_ID]: 4, [FC_AIR_RUNE_ID]: 3, [FC_DEATH_RUNE_ID]: 1 } },
  { spell: "Fire Blast", runes: { [FC_FIRE_RUNE_ID]: 5, [FC_AIR_RUNE_ID]: 4, [FC_DEATH_RUNE_ID]: 1 } }
];

const FC_ALL_QUEST_IDS = [
  ...FC_FISH_IDS, ...FC_ANTIPOISON_IDS, FC_RUBY_ID, FC_RING_MOULD_ID, FC_NECKLACE_MOULD_ID, FC_PERFECT_ORE_ID, FC_PERFECT_BAR_ID,
  FC_PERFECT_RING_ID, FC_PERFECT_NECKLACE_ID, ...FC_CREST_PARTS, FC_CREST_FULL_ID,
  FC_DEATH_RUNE_ID, FC_AIR_RUNE_ID, FC_WATER_RUNE_ID, FC_EARTH_RUNE_ID, FC_FIRE_RUNE_ID
];

const FC_DIMINTHEIS_TILE = new Tile(3279, 3404, 0);
const FC_CALEB_TILE = new Tile(2819, 3452, 0);
const FC_GEM_TRADER_TILE = new Tile(3288, 3211, 0);
const FC_AVAN_TILE = new Tile(3295, 3284, 0);
const FC_AVAN_ID = 663; // simply called "Man", like the Al Kharid townsfolk
const FC_FURNACE_TILE = new Tile(3275, 3185, 0);
const FC_DWARVEN_MINE_TOP = new Tile(3019, 3450, 0);
const FC_DWARVEN_MINE_BOTTOM = new Tile(3019, 9850, 0);
const FC_BOOT_TILE = new Tile(2964, 9811, 0);
const FC_WITCHAVEN_TOP = new Tile(2696, 3283, 0);
const FC_WITCHAVEN_BOTTOM = new Tile(2696, 9683, 0);
const FC_INN_STAIRS_F0 = new Tile(3285, 3497, 0);
const FC_JOHNATHON_TILE = new Tile(3278, 3504, 1);
const FC_EDGE_TRAPDOOR_TOP = new Tile(3097, 3468, 0);
const FC_EDGE_DUNGEON_BOTTOM = new Tile(3097, 9867, 0);
const FC_CHRONOZON_TILE = new Tile(3086, 9935, 0);
const FC_CHRONOZON_GATE = Object.freeze({ ids: [2432, 2433], tile: new Tile(3089, 9945, 0), tolerance: 1 });

// Perfect gold mine. Both states of a lever have their own id; the "up" ones are the second of each pair.
const FC_LEVERS = Object.freeze({
  north: { down: 2421, up: 2422, tile: new Tile(2722, 9710, 0), stand: new Tile(2722, 9710, 0) },
  south: { down: 2423, up: 2424, tile: new Tile(2724, 9669, 0), stand: new Tile(2724, 9669, 0) },
  room: { down: 2425, up: 2426, tile: new Tile(2722, 9718, 0), stand: new Tile(2722, 9717, 0) }
});
const FC_MINE_DOORS = Object.freeze({
  northRoom: { id: 2431, tile: new Tile(2723, 9711, 0), main: new Tile(2723, 9710, 0), inside: new Tile(2723, 9711, 0) },    // north down, south up
  southRoomUp: { id: 2427, tile: new Tile(2719, 9671, 0), main: new Tile(2719, 9672, 0), inside: new Tile(2719, 9671, 0) },   // north up, south up
  southRoomDown: { id: 2429, tile: new Tile(2722, 9671, 0), main: new Tile(2722, 9672, 0), inside: new Tile(2722, 9671, 0) }, // north up, south down
  gold: { id: 2430, tile: new Tile(2727, 9690, 0), main: new Tile(2727, 9690, 0), inside: new Tile(2728, 9690, 0) }           // north up, south down, room up
});
// The rocks only give 'perfect' gold while the miner stands within x 2736-2740, z 9684-9693.
const FC_GOLD_TILE = new Tile(2737, 9687, 0);
const FC_GOLD_ROCK_IDS = [2098, 2099];

const fcInBox = (t, x0, x1, z0, z1) => !!t && t.x >= x0 && t.x <= x1 && t.z >= z0 && t.z <= z1;
const fcInDwarvenMine = (t) => fcInBox(t, 2960, 3065, 9700, 9900);
const fcInWitchaven = (t) => fcInBox(t, 2685, 2750, 9650, 9740);
const fcInEdgeDungeon = (t) => fcInBox(t, 3070, 3160, 9820, 9975);
const fcInChronozonLair = (t) => fcInBox(t, 3082, 3092, 9932, 9945);
const fcInPerfectZone = (t) => fcInBox(t, 2736, 2740, 9684, 9693);

function fcMineRoom(t) {
  if (!fcInWitchaven(t))
    return null;
  if (t.z >= 9711)
    return "northRoom";
  if (t.z <= 9671)
    return "southRoom";
  return t.x >= 2728 && t.z >= 9681 && t.z <= 9696 ? "gold" : "main";
}

const fcCount = (bot, id) => invCountById(id) + (bot.cachedBankOnly.get(id) ?? 0);
const fcHas = (bot, id) => fcCount(bot, id) > 0;

// Server stages (quest_crest.constant): 1 told by Dimintheis, 2 Caleb wants fish, 3 his piece handed
// over, 4 told where Avan is, 5 gem trader asked, 6 Avan wants jewellery, 7 Boot asked, 8 Avan's piece
// handed over, 9 Johnathon found poisoned, 10 Johnathon cured.
const FC_JOURNAL_STAGES = [
  [10, /lost his piece of the family crest to a demon/],
  [9, /i found johnathon looking very ill/],
  [8, /final crest piece is with their brother/],
  [7, /boot told me 'perfect gold'/],
  [6, /should find a dwarf named boot/],
  [5, /gem trader told me that avan/],
  [4, /told me his brother avan/],
  [3, /need to find the other two/],
  [2, /will let me have his piece in return/],
  [1, /need to find his son caleb/]
];

function fcProgress(bot, job) {
  const floor = fcHas(bot, FC_CREST_FULL_ID) || fcHas(bot, FC_CREST_JOHNATHON_ID) ? 10
    : fcHas(bot, FC_CREST_AVAN_ID) ? 8
      : fcHas(bot, FC_PERFECT_RING_ID) || fcHas(bot, FC_PERFECT_NECKLACE_ID) || fcHas(bot, FC_PERFECT_BAR_ID) || fcHas(bot, FC_PERFECT_ORE_ID) ? 7
        : fcHas(bot, FC_CREST_CALEB_ID) ? 3 : 1;
  return questProgress(job, FC_JOURNAL_STAGES, floor);
}

// Perfect gold jewellery still to be made for Avan, and the ore and bars at hand for it.
const fcMissingJewelry = (bot) => [FC_PERFECT_RING_ID, FC_PERFECT_NECKLACE_ID].filter((id) => !fcHas(bot, id));
const fcPerfectGold = (bot) => fcCount(bot, FC_PERFECT_ORE_ID) + fcCount(bot, FC_PERFECT_BAR_ID);

function fcResolveStage(bot, job) {
  const status = bot.liveQuestStatusByAioId("familycrest");
  if (isQuestComplete(status))
    return "complete";
  if (status === "not_started")
    return "talk_dimintheis_start";

  const progress = fcProgress(bot, job);
  if (progress >= 10) {
    if (fcHas(bot, FC_CREST_FULL_ID))
      return "return_crest_dimintheis";
    if (!fcHas(bot, FC_CREST_CALEB_ID))
      return "recover_caleb_piece";
    if (!fcHas(bot, FC_CREST_AVAN_ID))
      return "recover_avan_piece";
    return fcHas(bot, FC_CREST_JOHNATHON_ID) ? "combine_crest" : "kill_chronozon";
  }
  if (progress === 9)
    return "cure_johnathon";
  if (progress === 8)
    return "talk_johnathon";
  if (progress === 7) {
    const missing = fcMissingJewelry(bot).length;
    if (missing === 0)
      return "deliver_jewelry_avan";
    return fcPerfectGold(bot) >= missing ? "craft_perfect_jewelry" : "mine_perfect_gold";
  }
  return { 6: "talk_boot", 5: "talk_avan_start", 4: "talk_gem_trader", 3: "ask_caleb_brothers" }[progress] ?? "caleb_fish";
}

const fcPicked = (res, re) => res.optionsPicked.some((o) => re.test(String(o ?? "")));

// ---- Perfect gold mine ---------------------------------------------------------------------------
// Pulls a lever until it is known to be in the wanted position. The server remembers it per player,
// but the lever model is shared and flips back after five minutes, so only a pull tells the truth.
async function fcSetLever(bot, job, name, wantUp) {
  const levers = job.data.levers ?? (job.data.levers = {});
  if (levers[name] === wantUp)
    return true;
  const lever = FC_LEVERS[name];
  if (!isWithinTile(lever.stand, 1)) {
    bot.status = `Family Crest: walking to the ${name} lever`;
    await walkNear(lever.stand, 1, false);
  }
  const ids = [lever.down, lever.up];
  const before = findQuestLoc({ ids, tile: lever.tile });
  if (before) {
    bot.status = `Family Crest: pulling the ${name} lever`;
    await interactAny(before, ["Pull"]);
    const wasUp = before.id === lever.up;
    const pulled = await Execution.delayUntil(() => {
      const now = findQuestLoc({ ids, tile: lever.tile });
      return !!now && (now.id === lever.up) !== wasUp;
    }, 5000);
    if (pulled) {
      levers[name] = !wasUp;
      questClearFailure(job.data, `${name} lever`);
      await Execution.delayTicks(2);
      return levers[name] === wantUp;
    }
  }
  questNoteFailure(bot, job.data, `${name} lever`, `Family Crest ${name} lever`);
  return false;
}

async function fcPassMineDoor(bot, job, doorName) {
  const door = FC_MINE_DOORS[doorName];
  const from = fcMineRoom(localTile());
  const stand = from === "main" ? door.main : door.inside;
  if (!isWithinTile(stand, 0)) {
    bot.status = "Family Crest: walking to a mine door";
    await walkNear(stand, 0, false);
  }
  const loc = findQuestLoc({ ids: [door.id], tile: door.tile });
  if (loc) {
    bot.status = "Family Crest: opening a mine door";
    await interactAny(loc, ["Open"]);
    await Execution.delayUntil(() => fcMineRoom(localTile()) !== from, 4000);
  }
  const passed = fcMineRoom(localTile()) !== from;
  if (passed) {
    questClearFailure(job.data, "mine doors");
    await Execution.delayTicks(1);
  }
  return passed;
}

// Through the south room's west door (south lever up) or east door (down); the north lever must be up.
async function fcPassSouthRoom(bot, job) {
  const levers = job.data.levers ?? (job.data.levers = {});
  if (typeof levers.south !== "boolean") {
    // A door that opens gives the south lever's position away.
    for (const [doorName, up] of [["southRoomDown", false], ["southRoomUp", true]]) {
      if (await fcPassMineDoor(bot, job, doorName)) {
        levers.south = up;
        return;
      }
    }
  } else if (await fcPassMineDoor(bot, job, levers.south ? "southRoomUp" : "southRoomDown")) {
    return;
  }
  fcForgetLevers(bot, job);
}

function fcForgetLevers(bot, job) {
  questNoteFailure(bot, job.data, "mine doors", "Family Crest mine doors");
  job.data.levers = {};
}

// One step towards the gold room. From all levers down this pulls
// north, south, north, room, north, south — the shortest order (searched in the simulation).
async function fcSolveLevers(bot, job, room) {
  const levers = job.data.levers ?? (job.data.levers = {});
  if (room === "northRoom") {
    if (await fcSetLever(bot, job, "room", true) && !await fcPassMineDoor(bot, job, "northRoom"))
      fcForgetLevers(bot, job);
    return;
  }
  const wantSouthUp = levers.room !== true; // up opens the north room, down opens the gold room
  if (room === "southRoom") {
    if (await fcSetLever(bot, job, "south", wantSouthUp))
      await fcPassSouthRoom(bot, job);
    return;
  }
  if (levers.south !== wantSouthUp) {
    if (await fcSetLever(bot, job, "north", true))
      await fcPassSouthRoom(bot, job);
    return;
  }
  if (await fcSetLever(bot, job, "north", !wantSouthUp) && !await fcPassMineDoor(bot, job, wantSouthUp ? "northRoom" : "gold"))
    fcForgetLevers(bot, job);
}

// Back to the ladder side of the mine. A room can always be left the way it was entered.
async function fcLeaveMineRooms(bot, job, room) {
  if (room === "southRoom")
    await fcPassSouthRoom(bot, job);
  else if (!await fcPassMineDoor(bot, job, room))
    fcForgetLevers(bot, job);
}

async function fcMineGold(bot, job) {
  const here = localTile();
  const room = fcMineRoom(here);
  if (!room) {
    if (!job.data.preppedMine) {
      // Get the pickaxe before anything else: Nurmof sells them in the Dwarven Mine on the Falador side, so leaving the
      // mine or crossing to Ardougne first would send the bot back and forth without ever buying one.
      if (!bot.bestHeldToolTier("pickaxe", Skills.level("mining"))) {
        if (fcInDwarvenMine(here) || await fcReachSurface(bot, job))
          await bot.ensureTool("pickaxe");
        return;
      }
      if (!await fcReachSurface(bot, job))
        return;
      if (!await fcReachSide(bot, FC_WITCHAVEN_TOP))
        return;
      // Ogres, hobgoblins and level 122 hellhounds: gear and food as well as the pickaxe.
      const prep = await questPrepCombatAtBank(bot, {
        bankTile: BANKS_2004.ardougneSouth.tile, required: [], optionalFood: 16, minFood: 5,
        keepIds: [...FC_PICKAXE_IDS, FC_PERFECT_ORE_ID, FC_PERFECT_BAR_ID], label: "Family Crest (perfect gold mine)"
      });
      job.data.preppedMine = prep === "ready";
      return;
    }
    if (!await fcReachSurface(bot, job) || !await fcReachSide(bot, FC_WITCHAVEN_TOP))
      return;
    await climbTransition(bot, { locNames: ["Ladder"], direction: "down", anchorTile: FC_WITCHAVEN_TOP, targetCheck: fcInWitchaven, radius: 8, label: "Witchaven mine ladder" });
    return;
  }
  if (room !== "gold") {
    await fcSolveLevers(bot, job, room);
    return;
  }
  if (!fcInPerfectZone(here)) {
    bot.status = "Family Crest: walking to the perfect gold rocks";
    await walkNear(FC_GOLD_TILE, 1, false);
    return;
  }
  if (invFree() === 0) {
    const bite = bot.heldFood();
    if (bite)
      await bite.interact("Eat");
    await Execution.delayTicks(3);
    return;
  }
  const rock = findQuestLoc({ ids: FC_GOLD_ROCK_IDS, tile: FC_GOLD_TILE, tolerance: 6 });
  if (!rock) {
    await Execution.delayTicks(3); // mined out for now
    return;
  }
  const before = invCountById(FC_PERFECT_ORE_ID);
  bot.status = `Family Crest: mining 'perfect' gold ore (${before})`;
  await interactAny(rock, ["Mine"]);
  await Execution.delayUntil(() => invCountById(FC_PERFECT_ORE_ID) > before, 9000);
}

// ---- Travel --------------------------------------------------------------------------------------
// True once the player is on a normal ground floor.
async function fcReachSurface(bot, job) {
  const here = localTile();
  const room = fcMineRoom(here);
  if (room && room !== "main") {
    await fcLeaveMineRooms(bot, job, room);
    return false;
  }
  if (fcInChronozonLair(here) && !await fcPassChronozonGate(bot, job, false))
    return false;
  const ladders = [
    [fcInWitchaven, FC_WITCHAVEN_BOTTOM, "Witchaven mine ladder up"],
    [fcInDwarvenMine, FC_DWARVEN_MINE_BOTTOM, "Dwarven Mine ladder up"],
    [fcInEdgeDungeon, FC_EDGE_DUNGEON_BOTTOM, "Edgeville Dungeon ladder up"]
  ];
  const ladder = ladders.find(([inside]) => inside(here));
  if (ladder) {
    const [inside, anchorTile, label] = ladder;
    return await climbTransition(bot, { locNames: ["Ladder"], direction: "up", anchorTile, targetCheck: (t) => !!t && !inside(t), radius: 10, label });
  }
  if ((here?.level ?? 0) > 0)
    return await bot.descendUpperFloorIfNeeded(FC_DIMINTHEIS_TILE, true);
  return true;
}

// Crosses White Wolf Mountain, by boat or on foot (see crossMountainViaBoatBridge).
async function fcReachSide(bot, tile) {
  if (isSameSideOfMountain(localTile(), tile))
    return true;
  await bot.crossMountainViaBoatBridge(isSameSideOfMountain(FC_CALEB_TILE, tile) ? "west" : "east");
  return false;
}

async function fcPassChronozonGate(bot, job, inward) {
  const there = (t) => fcInChronozonLair(t) === inward;
  const target = inward ? new Tile(3089, 9943, 0) : new Tile(3089, 9947, 0);
  await walkNear(target, 1, false);
  if (there(localTile()))
    return true;
  await walkNear(inward ? new Tile(3089, 9946, 0) : new Tile(3089, 9945, 0), 0, false);
  const gate = findQuestLoc(FC_CHRONOZON_GATE);
  if (gate) {
    await interactAny(gate, ["Open"]);
    await Execution.delayUntil(() => there(localTile()), 4000);
  }
  if (!there(localTile()))
    questNoteFailure(bot, job.data, "lair gate", "Family Crest Chronozon gate");
  return there(localTile());
}

async function fcTalk(bot, job, name, tile, matchers, label) {
  if (!await fcReachSurface(bot, job) || !await fcReachSide(bot, tile))
    return { talked: false, optionsPicked: [], texts: [] };
  const res = await talkThrough(bot, name, tile, matchers, { label, maxPages: 60 });
  if (res.talked)
    job.journalDirty = true;
  return res;
}

// Avan shares the name "Man" with every townsman around him, so he is picked by id.
async function fcTalkAvan(bot, job, matchers, label) {
  const silent = { talked: false, optionsPicked: [], texts: [] };
  if (!await fcReachSurface(bot, job) || !await fcReachSide(bot, FC_AVAN_TILE))
    return silent;
  if (!isWithinTile(FC_AVAN_TILE, 6)) {
    bot.status = "walking to Avan (Al Kharid mine)";
    await bot.safeWalkNear(FC_AVAN_TILE, 2, "Avan (Al Kharid mine)");
  }
  const avan = Npcs.query().where((n) => n?.id === FC_AVAN_ID).within(14).nearest();
  if (!avan) {
    if (isWithinTile(FC_AVAN_TILE, 6))
      questNoteFailure(bot, job.data, "avan", "Family Crest: Avan not found");
    return silent;
  }
  bot.status = `talking to ${label}`;
  if (!ChatDialog.isOpen()) {
    await interactAny(avan, ["Talk-to"]);
    await Execution.delayUntil(() => ChatDialog.isOpen(), 5500);
  }
  job.journalDirty = true;
  return await advanceQuestDialog(bot, matchers, { label, maxPages: 60 });
}

async function fcFetch(bot, job, required, bankTile) {
  const keepIds = FC_ALL_QUEST_IDS;
  if (!await fcReachSurface(bot, job) || (bankTile && !await fcReachSide(bot, bankTile)))
    return "in_progress";
  return await ensureQuestLoadout(bot, { required, optionalFood: 0, bankTile, keepIds });
}

// ---- Steps ---------------------------------------------------------------------------------------
async function fcCalebStep(bot, job, progress) {
  if (FC_FISH_IDS.some((id) => invCountById(id) === 0)) {
    // The crossing would strand a half-filled pack, so any bank on this side will do.
    if (!await fcReachSurface(bot, job))
      return "in_progress";
    const prep = await ensureQuestLoadout(bot, { required: FC_FISH_IDS.map((id) => ({ id, qty: 1 })), optionalFood: 0, keepIds: FC_ALL_QUEST_IDS });
    return prep === "missing_items" ? "abort_missing_items" : "in_progress";
  }
  const res = await fcTalk(bot, job, "Caleb", FC_CALEB_TILE, [
    /are you caleb fitzharmon/i,
    /can i have your bit/i,
    /^ok, i will get those/i,
    /what happened to the rest of it/i // only offered next to "your bit" or once his piece is ours
  ], "Caleb (Catherby)");
  if (invCountById(FC_CREST_CALEB_ID) > 0)
    questSetProgress(job, fcPicked(res, /what happened to the rest/i) ? 4 : 3);
  else if (fcPicked(res, /i will get those/i))
    questSetProgress(job, 2);
  else if (res.talked && progress <= 2 && /finishing touches|how are you doing getting the crest/i.test(res.texts.join(" ")))
    questSetProgress(job, fcPicked(res, /what happened to the rest/i) || /how are you doing/i.test(res.texts.join(" ")) ? 4 : 3);
  return "in_progress";
}

async function fcCraftStep(bot, job) {
  const missing = fcMissingJewelry(bot);
  const needRing = missing.includes(FC_PERFECT_RING_ID);
  const gold = invCountById(FC_PERFECT_ORE_ID) + invCountById(FC_PERFECT_BAR_ID);
  const required = [{ id: FC_RUBY_ID, qty: missing.length }];
  if (needRing)
    required.push({ id: FC_RING_MOULD_ID, qty: 1 });
  if (missing.includes(FC_PERFECT_NECKLACE_ID))
    required.push({ id: FC_NECKLACE_MOULD_ID, qty: 1 });
  for (const id of [FC_PERFECT_ORE_ID, FC_PERFECT_BAR_ID]) {
    if (gold < missing.length && fcCount(bot, id) > 0)
      required.push({ id, qty: Math.min(missing.length, fcCount(bot, id)) });
  }
  if (required.some((r) => invCountById(r.id) < r.qty)) {
    const prep = await fcFetch(bot, job, required, BANKS_2004.alKharid.tile);
    return prep === "missing_items" ? "abort_missing_items" : "in_progress";
  }
  if (!await fcReachSurface(bot, job) || !await fcReachSide(bot, FC_FURNACE_TILE))
    return "in_progress";
  if (!isWithinTile(FC_FURNACE_TILE, 3)) {
    await bot.safeWalkNear(FC_FURNACE_TILE, 1, "Al Kharid furnace");
    return "in_progress";
  }
  const furnace = findQuestLoc({ ids: [2781, 2785], tile: FC_FURNACE_TILE, tolerance: 8, nameRe: /^furnace$/i });
  if (!furnace) {
    questNoteFailure(bot, job.data, "furnace", "Family Crest furnace");
    return "in_progress";
  }

  const ore = findQuestItem(FC_PERFECT_ORE_ID);
  if (ore) {
    const before = invCountById(FC_PERFECT_BAR_ID);
    bot.status = "Family Crest: smelting 'perfect' gold ore";
    await ore.useOn(furnace);
    await Execution.delayUntil(() => invCountById(FC_PERFECT_BAR_ID) > before || ChatDialog.isMakeMenu(), 6000);
    if (ChatDialog.isMakeMenu()) {
      await ChatDialog.make("gold");
      await Execution.delayUntil(() => invCountById(FC_PERFECT_BAR_ID) > before, 6000);
    }
    return "in_progress";
  }

  // The panel offers a normal ruby ring or necklace; a perfect gold bar in the pack makes it perfect.
  const outId = needRing ? FC_PERFECT_RING_ID : FC_PERFECT_NECKLACE_ID;
  const product = needRing ? "ruby ring" : "ruby necklace";
  const before = invCountById(outId);
  bot.status = `Family Crest: crafting the 'perfect' ${product}`;
  await findQuestItem(FC_PERFECT_BAR_ID).useOn(furnace);
  await Execution.delayUntil(() => ChatDialog.isMainMakePanel() || ChatDialog.isMakeMenu(), 4500);
  if (ChatDialog.isMainMakePanel())
    await ChatDialog.makeFromPanel(product);
  else if (ChatDialog.isMakeMenu())
    await ChatDialog.makeOne(product);
  await Execution.delayUntil(() => invCountById(outId) > before, 6000);
  if (invCountById(outId) > before)
    questClearFailure(job.data, "jewelry");
  else
    questNoteFailure(bot, job.data, "jewelry", `Family Crest crafting the ${product}`);
  return "in_progress";
}

async function fcJohnathonStep(bot, job, stage) {
  if (!FC_ANTIPOISON_IDS.some((id) => invCountById(id) > 0)) {
    const prep = await fcFetch(bot, job, [{ id: FC_ANTIPOISON_IDS[0], anyOf: FC_ANTIPOISON_IDS, qty: 1 }], BANKS_2004.varrockEast.tile);
    return prep === "missing_items" ? "abort_missing_items" : "in_progress";
  }
  const here = localTile();
  if ((here?.level ?? 0) !== 1 || !isWithinTile(FC_JOHNATHON_TILE, 20)) {
    if (await fcReachSurface(bot, job) && await fcReachSide(bot, FC_INN_STAIRS_F0))
      await climbTransition(bot, { locNames: ["Staircase"], direction: "up", anchorTile: FC_INN_STAIRS_F0, targetCheck: (t) => (t?.level ?? 0) === 1, radius: 8, label: "Jolly Boar Inn stairs" });
    return "in_progress";
  }
  if (stage === "talk_johnathon") {
    const res = await talkThrough(bot, "Johnathon", FC_JOHNATHON_TILE, [], { label: "Johnathon" });
    if (/poison|spider/i.test(res.texts.join(" ")))
      questSetProgress(job, 9);
    job.journalDirty = true;
    return "in_progress";
  }
  if (!isWithinTile(FC_JOHNATHON_TILE, 4))
    await walkNear(FC_JOHNATHON_TILE, 2, false);
  const johnathon = Npcs.query().name("Johnathon").within(14).nearest();
  const potion = FC_ANTIPOISON_IDS.map((id) => findQuestItem(id)).find(Boolean);
  if (!johnathon || !potion) {
    questNoteFailure(bot, job.data, "johnathon", "Family Crest: Johnathon not found");
    return "in_progress";
  }
  bot.status = "Family Crest: curing Johnathon with antipoison";
  await potion.useOn(johnathon);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
  const res = await advanceQuestDialog(bot, [/i will be on my way now/i, /where can i find chronozon/i], { label: "Johnathon (cure)", maxPages: 60 });
  const said = res.texts.join(" ");
  if (/completely cured me|feeling alright now/i.test(said))
    questSetProgress(job, 10);
  else if (/why would i do that/i.test(said))
    questSetProgress(job, 8); // the server wants him spoken to first
  job.journalDirty = true;
  return "in_progress";
}

// A lost piece is replaced by the brother who gave it, but only when it is not in the bank either.
async function fcRecoverPiece(bot, job, pieceId, talk) {
  const checked = job.data.bankChecked ??= {};
  if (!checked[pieceId]) {
    if (await fcFetch(bot, job, [{ id: pieceId, qty: 1 }], null) === "missing_items")
      checked[pieceId] = true;
    return;
  }
  const res = await talk([/i have lost the (?:piece|fragment) you gave me/i]);
  if (res.talked && invCountById(pieceId) === 0)
    checked[pieceId] = false;
}

async function fcTeleportOut(bot) {
  const tele = bot.bestAnyTeleportFor(BANKS_2004.varrockEast.tile, true);
  if (tele?.kind === "spell")
    return await bot.castSpellbookTeleport(tele.spellKey);
  if (tele?.kind === "jewelry")
    return await bot.rubTeleportJewelry(tele.familyKey, tele.destKey);
  return false;
}

// Runes for six tries at each blast still to land, or fewer (at least one) if that is all we own.
function fcRunesFor(bot, blasts) {
  const need = new Map();
  for (const { runes } of blasts) {
    for (const [id, qty] of Object.entries(runes))
      need.set(Number(id), (need.get(Number(id)) ?? 0) + qty);
  }
  return [...need].map(([id, one]) => ({ id, qty: Math.max(one, Math.min(one * 6, fcCount(bot, id))) }));
}

async function fcKillChronozon(bot, job) {
  const landed = job.data.blasts ?? (job.data.blasts = {});
  const todo = FC_BLASTS.filter((b) => !landed[b.spell]);
  const here = localTile();
  const canCast = (b) => Object.entries(b.runes).every(([id, qty]) => invCountById(Number(id)) >= qty);

  if (!job.data.preppedChronozon || !todo.every(canCast)) {
    if (Skills.level("magic") < 59) {
      bot.log("Family Crest: Magic 59 is required for Fire Blast against Chronozon");
      return "abort_not_ready";
    }
    if (job.data.retreating) {
      if (fcInEdgeDungeon(here) && await fcTeleportOut(bot))
        return "in_progress";
      if (!fcInEdgeDungeon(here))
        job.data.retreating = false;
    }
    if (!await fcReachSurface(bot, job) || !await fcReachSide(bot, FC_EDGE_TRAPDOOR_TOP))
      return "in_progress";
    // Metal armour makes the blasts splash. Keep body, legs, helm and shield off for the fight.
    const heavy = /platebody|chainbody|platelegs|plateskirt|kiteshield|sq shield|full helm|med helm/i;
    for (const piece of Equipment.items().filter((i) => i && heavy.test(String(i.name ?? "")))) {
      if (invFree() === 0)
        break;
      await Equipment.unequip(piece.name);
      await Execution.delayTicks(2);
    }
    const prep = await questPrepCombatAtBank(bot, {
      bankTile: BANKS_2004.edgeville.tile, required: fcRunesFor(bot, todo), skipSlots: ["body", "legs", "helm", "shield"], optionalFood: 18, minFood: 6, needWeapon: false, label: "Family Crest (Chronozon)"
    });
    if (prep === "ready")
      Object.assign(job.data, { preppedChronozon: true, retreating: false });
    return prep === "missing_items" ? "abort_missing_items" : "in_progress";
  }
  if (!fcInEdgeDungeon(here)) {
    if (await fcReachSurface(bot, job))
      await climbTransition(bot, { locNames: ["Trapdoor"], direction: "down", anchorTile: FC_EDGE_TRAPDOOR_TOP, targetCheck: fcInEdgeDungeon, radius: 8, label: "Edgeville Dungeon trapdoor" });
    return "in_progress";
  }
  if (!fcInChronozonLair(here)) {
    if (!await questFitForFight(bot, { needs: 6, weapon: false })) {
      Object.assign(job.data, { preppedChronozon: false, retreating: true });
      return "in_progress";
    }
    bot.status = "Family Crest: walking to Chronozon's lair";
    await fcPassChronozonGate(bot, job, true);
    return "in_progress";
  }

  // Each blast has to hit once; a splash does not count and only the game message tells. Dead before
  // all four have hit, he heals completely.
  const spell = todo[0]?.spell ?? null;
  let weakened = false;
  let regenerated = false;
  const listener = (e) => {
    weakened ||= /chronozon weakens/i.test(String(e?.text ?? ""));
    regenerated ||= /chronozon regenerates/i.test(String(e?.text ?? ""));
  };
  const unsubscribe = events.on("chat.message", listener);
  let fight;
  const probeRune = spell === "Fire Blast" || spell === "Earth Blast" || spell === "Water Blast" || spell === "Wind Blast" ? 560 : 558;
  const beforeRune = invCountById(probeRune);
  try {
    fight = await questSafespotFight(bot, "familycrest", "chronozon", {
      npcNames: ["Chronozon"], npcIds: [667], anchorTile: FC_CHRONOZON_TILE, radius: 16, lootIds: [FC_CREST_JOHNATHON_ID],
      minFoodHp: 0.65, retreatHp: 0.35, needs: { needs: 6, weapon: false }, label: `Chronozon (${spell ?? "melee"})`
    }, { spell });
    if (spell && fight === "fought" && invCountById(probeRune) < beforeRune)
      await Execution.delayUntil(() => weakened, 2400);
  } finally {
    unsubscribe();
  }
  if (spell && weakened)
    landed[spell] = true;
  if (regenerated)
    job.data.blasts = {};
  if (fight === "retreat_low_hp")
    Object.assign(job.data, { preppedChronozon: false, retreating: true });
  else if (fight === "no_target")
    await Execution.delayTicks(3);
  return "in_progress";
}

async function fcCombineCrest(bot, job) {
  // Chronozon's poison outlasts the fight and has killed bots on the long walk to Varrock, so take food
  // from the bank beside the dungeon as well.
  const needsFood = bot.foodInPack() === 0 && bot.foodCount() > 0 && Skills.hpFraction() < 0.8;
  if (needsFood || FC_CREST_PARTS.some((id) => invCountById(id) === 0)) {
    if (!await fcReachSurface(bot, job) || !await fcReachSide(bot, BANKS_2004.edgeville.tile))
      return "in_progress";
    const prep = await ensureQuestLoadout(bot, { required: FC_CREST_PARTS.map((id) => ({ id, qty: 1 })), optionalFood: 8, bankTile: BANKS_2004.edgeville.tile, keepIds: FC_ALL_QUEST_IDS });
    return prep === "missing_items" ? "abort_missing_items" : "in_progress";
  }
  bot.status = "Family Crest: assembling the crest";
  await findQuestItem(FC_CREST_CALEB_ID).useOn(findQuestItem(FC_CREST_AVAN_ID));
  await Execution.delayUntil(() => invCountById(FC_CREST_FULL_ID) > 0, 3500);
  return "in_progress";
}

export const FAMILY_CREST_QUEST = {
  aioId: "familycrest",
  name: "Family Crest",
  allowCrossWwm: true,
  side: "both",
  async step(bot, job) {
    if (await sustainQuestHp(bot, 0.60))
      return "in_progress";
    if (ChatDialog.canContinue())
      await advanceQuestDialog(bot, [], { label: "Family Crest" });

    const stage = fcResolveStage(bot, job);
    job.stage = stage;
    if (stage === "complete")
      return "complete";

    if (stage === "talk_dimintheis_start") {
      const res = await fcTalk(bot, job, "Dimintheis", FC_DIMINTHEIS_TILE, [/why would a nobleman live/i, /so where is this crest/i, /^ok, i will help you/i], "Dimintheis (start)");
      if (fcPicked(res, /i will help you/i))
        questSetProgress(job, 1);
      return "in_progress";
    }
    if (stage === "caleb_fish")
      return await fcCalebStep(bot, job, fcProgress(bot, job));
    if (stage === "ask_caleb_brothers") {
      // The gem trader's option stays hidden until Caleb has told about his brother.
      const res = await fcTalk(bot, job, "Caleb", FC_CALEB_TILE, [/what happened to the rest of it/i], "Caleb (his brothers)");
      if (fcPicked(res, /what happened to the rest/i) || /find avan again/i.test(res.texts.join(" ")))
        questSetProgress(job, 4);
      return "in_progress";
    }
    if (stage === "talk_gem_trader") {
      const res = await fcTalk(bot, job, "Gem trader", FC_GEM_TRADER_TILE, [/in search of a man named avan/i, /^no thank you/i], "Gem trader (Al Kharid)");
      if (fcPicked(res, /in search of a man named avan/i))
        questSetProgress(job, 5);
      else if (fcPicked(res, /^no thank you/i)) // no journal and no option: already asked, or Caleb was not asked yet
        questSetProgress(job, questNoteFailure(bot, job.data, "gem trader", "Family Crest: gem trader has nothing to tell") % 2 ? 5 : 3);
      return "in_progress";
    }
    if (stage === "talk_avan_start") {
      const res = await fcTalkAvan(bot, job, [/looking for a man named avan/i], "Avan (Al Kharid mine)");
      if (fcPicked(res, /looking for a man named avan/i) || /perfect gold jewelry/i.test(res.texts.join(" ")))
        questSetProgress(job, 6);
      else if (/can't you see i'm busy/i.test(res.texts.join(" ")))
        questSetProgress(job, 4);
      return "in_progress";
    }
    if (stage === "talk_boot") {
      if (!fcInDwarvenMine(localTile())) {
        if (await fcReachSurface(bot, job) && await fcReachSide(bot, FC_DWARVEN_MINE_TOP))
          await climbTransition(bot, { locNames: ["Trapdoor", "Ladder"], direction: "down", anchorTile: FC_DWARVEN_MINE_TOP, targetCheck: fcInDwarvenMine, radius: 8, label: "Dwarven Mine trapdoor" });
        return "in_progress";
      }
      const res = await talkThrough(bot, "Boot", FC_BOOT_TILE, [/very high quality gold/i, /^hello short person/i], { label: "Boot (Dwarven Mine)" });
      if (fcPicked(res, /very high quality gold/i))
        questSetProgress(job, 7);
      job.journalDirty = true;
      return "in_progress";
    }
    if (stage === "mine_perfect_gold") {
      await fcMineGold(bot, job);
      return "in_progress";
    }
    if (stage === "craft_perfect_jewelry")
      return await fcCraftStep(bot, job);
    if (stage === "deliver_jewelry_avan") {
      const jewelry = [FC_PERFECT_RING_ID, FC_PERFECT_NECKLACE_ID].map((id) => ({ id, qty: 1 }));
      if (jewelry.some((r) => invCountById(r.id) === 0)) {
        await fcFetch(bot, job, jewelry, BANKS_2004.alKharid.tile);
        return "in_progress";
      }
      const res = await fcTalkAvan(bot, job, [], "Avan (deliver jewelry)");
      if (res.talked && invCountById(FC_PERFECT_RING_ID) === 0)
        questSetProgress(job, 8);
      return "in_progress";
    }
    if (stage === "talk_johnathon" || stage === "cure_johnathon")
      return await fcJohnathonStep(bot, job, stage);
    if (stage === "recover_caleb_piece") {
      await fcRecoverPiece(bot, job, FC_CREST_CALEB_ID, (matchers) => fcTalk(bot, job, "Caleb", FC_CALEB_TILE, matchers, "Caleb (lost piece)"));
      return "in_progress";
    }
    if (stage === "recover_avan_piece") {
      await fcRecoverPiece(bot, job, FC_CREST_AVAN_ID, (matchers) => fcTalkAvan(bot, job, matchers, "Avan (lost piece)"));
      return "in_progress";
    }
    if (stage === "kill_chronozon")
      return await fcKillChronozon(bot, job);
    if (stage === "combine_crest")
      return await fcCombineCrest(bot, job);

    // return_crest_dimintheis
    if (invCountById(FC_CREST_FULL_ID) === 0) {
      await fcFetch(bot, job, [{ id: FC_CREST_FULL_ID, qty: 1 }], BANKS_2004.varrockEast.tile);
      return "in_progress";
    }
    await fcTalk(bot, job, "Dimintheis", FC_DIMINTHEIS_TILE, [], "Dimintheis (finish)");
    return "in_progress";
  },

  // Ends on the surface; after completion Avan turns the steel gauntlets into goldsmith gauntlets.
  async onFinish(bot, job, completed) {
    if (completed && invCountById(FC_GAUNTLETS_STEEL_ID) > 0)
      bot.log("Family Crest complete — visiting Avan to turn the steel gauntlets into goldsmith gauntlets");
    for (let i = 0; i < 25; i++) {
      if (completed && invCountById(FC_GAUNTLETS_STEEL_ID) > 0)
        await fcTalkAvan(bot, job, [/sounds good, improve them/i], "Avan (goldsmith gauntlets)");
      else if (await fcReachSurface(bot, job))
        return;
      await Execution.delayTicks(1);
    }
  }
};
