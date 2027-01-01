// src/quests/dragonslayer.js: Native Dragon Slayer — driven by the server's own quest stages
import { ChatDialog, Equipment, Execution, Game, Prayer, Skills, Tile } from "@rs2b0t/api";
import { interactAny, invCountById, isWithinTile, localTile, walkNear } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004, FALADOR_WEST_BANK } from "../data/world.js";
import { advanceQuestDialog, climbTransition, ensureQuestLoadout, findQuestItem, findQuestLoc, questClearFailure, questFitForFight, questNoteFailure, questPrepCombatAtBank, questProgress, questSetProgress, sustainQuestHp, talkThrough } from "./helpers.js";
import { bestOneHanded, heldOrWorn, questSafespotFight, shotDamage } from "./safespot.js";

// Stages, ids and tiles checked against the 2004scape 289 content (quest_dragon and the Edgeville,
// Port Sarim, Draynor and Lumbridge NPC scripts, plus the map files).
const DS_COINS_ID = 995;
const DS_UNFIRED_BOWL_ID = 1791;
const DS_MIND_BOMB_ID = 1907;
const DS_LOBSTER_POT_ID = 301;
const DS_SILK_ID = 950;
const DS_PLANK_ID = 960;
const DS_NAILS_ID = 1539;
const DS_HAMMER_ID = 2347;
const DS_SHIELD_ID = 1540; // the anti-dragonbreath shield, named "Dragonfire shield" in this revision
const DS_MAP_MELZAR_ID = 1535;
const DS_MAP_WORMBRAIN_ID = 1536;
const DS_MAP_ORACLE_ID = 1537;
const DS_CRANDOR_MAP_ID = 1538;
const DS_MAZE_KEY_ID = 1542;
const DS_RED_KEY_ID = 1543;
const DS_ORANGE_KEY_ID = 1544;
const DS_YELLOW_KEY_ID = 1545;
const DS_BLUE_KEY_ID = 1546;
const DS_MAGENTA_KEY_ID = 1547;
const DS_GREEN_KEY_ID = 1548;

const DS_MAGIC_DOOR_ITEMS = [DS_UNFIRED_BOWL_ID, DS_MIND_BOMB_ID, DS_LOBSTER_POT_ID, DS_SILK_ID];
const DS_MAP_PARTS = [DS_MAP_MELZAR_ID, DS_MAP_WORMBRAIN_ID, DS_MAP_ORACLE_ID];
const DS_ALL_QUEST_IDS = [
  ...DS_MAGIC_DOOR_ITEMS, DS_PLANK_ID, DS_NAILS_ID, DS_HAMMER_ID, DS_SHIELD_ID, ...DS_MAP_PARTS, DS_CRANDOR_MAP_ID, DS_MAZE_KEY_ID,
  DS_RED_KEY_ID, DS_ORANGE_KEY_ID, DS_YELLOW_KEY_ID, DS_BLUE_KEY_ID, DS_MAGENTA_KEY_ID, DS_GREEN_KEY_ID
];
const DS_WORMBRAIN_PRICE = 10000;
const DS_SHIP_PRICE = 2000;
const DS_BOAT_FARES = 90;

const DS_GUILDMASTER_TILE = new Tile(3190, 3362, 0);
const DS_OZIACH_TILE = new Tile(3068, 3517, 0);
const DS_ORACLE_TILE = new Tile(3014, 3501, 0);
const DS_MINE_TOP = new Tile(3019, 3450, 0);
const DS_MINE_BOTTOM = new Tile(3019, 9850, 0);
const DS_WORMBRAIN_TILE = new Tile(3012, 3186, 0); // the jail corridor; he is talked to through the bars
const DS_PIER_TILE = new Tile(3047, 3204, 0);
const DS_SHIP_NED_TILE = new Tile(3046, 9640, 3);
const DS_NED_DRAYNOR_TILE = new Tile(3098, 3257, 0);
const DS_LUMBRIDGE_STAIRS_F0 = new Tile(3205, 3209, 0);
const DS_DUKE_TILE = new Tile(3210, 3220, 1);
const DS_VOLCANO_TOP = new Tile(2856, 3167, 0);
const DS_ELVARG_TILE = new Tile(2852, 9637, 0);

const dsAt = (id, x, z, level, op, stand = null) => Object.freeze({ id, tile: new Tile(x, z, level), op, stand });
const DS_MAZE_DOOR_IN = dsAt(2595, 2941, 3248, 0, "Open", new Tile(2942, 3248, 0));
const DS_MAZE_DOOR_OUT = dsAt(2595, 2941, 3248, 0, "Open", new Tile(2940, 3248, 0));
const DS_MAZE_EXIT_DOOR = dsAt(2602, 2938, 3252, 0, "Open", new Tile(2938, 3252, 0));
const DS_MAGIC_DOOR = dsAt(2586, 3051, 9840, 0, "Open", new Tile(3050, 9840, 0));
const DS_MAGIC_DOOR_OUT = dsAt(2586, 3051, 9840, 0, "Open", new Tile(3051, 9840, 0));
const DS_MAZE_CHEST = Object.freeze({ closed: 2603, open: 2604, tile: new Tile(2935, 9657, 0), partId: DS_MAP_MELZAR_ID, label: "Melzar's Maze chest" });
const DS_MINE_CHEST = Object.freeze({ closed: 2587, open: 2588, tile: new Tile(3057, 9841, 0), partId: DS_MAP_ORACLE_ID, label: "magic door chest" });
const DS_GANGPLANK_ON = dsAt(2593, 3047, 3205, 0, "Cross");
const DS_GANGPLANK_OFF = dsAt(2594, 3047, 3206, 1, "Cross");
const DS_HOLD_LADDER_DOWN = dsAt(2590, 3049, 3208, 1, "Climb-down");
const DS_HOLD_LADDER_UP = dsAt(2592, 3048, 9640, 1, "Climb-up");
const DS_SHIP_HOLE_ID = 2589;
const DS_ROCK_OPENING = dsAt(2609, 2833, 3255, 0, "Climb-down", new Tile(2834, 3257, 0));
const DS_SECRET_DOOR_NORTH = dsAt(2606, 2836, 9600, 0, "Open", new Tile(2836, 9600, 0));
const DS_SECRET_DOOR_SOUTH = dsAt(2606, 2836, 9600, 0, "Open", new Tile(2836, 9599, 0));
const DS_LAIR_GATE_IN = dsAt(2607, 2847, 9636, 0, "Open", new Tile(2846, 9636, 0));
const DS_LAIR_GATE_OUT = dsAt(2607, 2847, 9636, 0, "Open", new Tile(2847, 9636, 0));
const DS_KARAMJA_ROPE = dsAt(1764, 2856, 9569, 0, "Climb", new Tile(2856, 9567, 0));

// Rooms where one monster drops the key to the next door. Every floor also holds decoys: monsters
// with the same name that drop nothing, and doors of the same colour that lead to dead ends.
const DS_MAZE_KEY_ROOMS = Object.freeze({
  hall: { keyId: DS_RED_KEY_ID, npcId: 748, npc: "Giant rat", spawn: new Tile(2930, 3252, 0), door: dsAt(2596, 2926, 3253, 0, "Open", new Tile(2926, 3253, 0)), label: "red key" },
  ghosts: { keyId: DS_ORANGE_KEY_ID, npcId: 749, npc: "Ghost", spawn: new Tile(2929, 3249, 1), door: dsAt(2597, 2931, 3253, 1, "Open", new Tile(2930, 3253, 1)), label: "orange key" },
  skeletons: { keyId: DS_YELLOW_KEY_ID, npcId: 750, npc: "Skeleton", spawn: new Tile(2923, 3251, 2), door: dsAt(2598, 2924, 3249, 2, "Open", new Tile(2924, 3250, 2)), label: "yellow key" },
  zombies: { keyId: DS_BLUE_KEY_ID, npcId: 751, npc: "Zombie", spawn: new Tile(2932, 9642, 0), door: dsAt(2599, 2931, 9643, 0, "Open", new Tile(2931, 9643, 0)), label: "blue key" },
  melzar: { keyId: DS_MAGENTA_KEY_ID, npcId: 753, npc: "Melzar the mad", spawn: new Tile(2929, 9649, 0), door: dsAt(2600, 2929, 9652, 0, "Open", new Tile(2929, 9651, 0)), label: "magenta key" },
  demon: { keyId: DS_GREEN_KEY_ID, npcId: 752, npc: "Lesser demon", spawn: new Tile(2936, 9650, 0), door: dsAt(2601, 2936, 9655, 0, "Open", new Tile(2936, 9655, 0)), label: "green key" }
});
const DS_MAZE_LADDERS = Object.freeze({
  red: dsAt(1747, 2928, 3256, 0, "Climb-up"),
  orange: dsAt(1747, 2934, 3254, 1, "Climb-up"),
  yellow: dsAt(1746, 2940, 3240, 2, "Climb-down"),
  down1: dsAt(1746, 2937, 3240, 1, "Climb-down"),
  down0: dsAt(2605, 2932, 3240, 0, "Climb-down"),
  chest: dsAt(1755, 2939, 9657, 0, "Climb-up")
});

// Server stages (quest_dragon.constant): 1 sent to Oziach, 2 sent to kill Elvarg, 3 ship bought,
// 7 ship repaired, 8 Ned has the map, 9 landed on Crandor. Killing Elvarg completes the quest.
const DS_JOURNAL_STAGES = [
  [9, /all i need to do is kill the dragon/],
  [8, /go to my ship in port sarim and set sail/],
  [7, /i have repaired my ship/],
  [3, /bought a ship in port sarim called/],
  [2, /will sell me rune plate mail/],
  [1, /should speak to oziach/]
];
// Oziach only answers one question per talk; the server unlocks the Oracle, Wormbrain and shield
// options (and hands out the maze key) one by one.
const DS_OZIACH_TOPICS = Object.freeze({
  mazeKey: /where is the first piece of the map/i,
  oracle: /where is the second piece of the map/i,
  goblin: /where is the third piece of the map/i,
  shield: /where can i get an antidragon shield/i
});

const dsHas = (bot, id) => invCountById(id) > 0 || (bot.cachedBankOnly.get(id) ?? 0) > 0;
const dsWearsShield = () => Equipment.items().some((i) => i && i.id === DS_SHIELD_ID);
const dsJournal = (job) => String(job.journalText ?? "").toLowerCase().replace(/@\w{3}@/g, "").replace(/[|\s]+/g, " ");
const dsWallUnlocked = (job) => job.data.wallUnlocked ?? /found the secret passage/.test(dsJournal(job));

const dsInBox = (t, x0, x1, z0, z1) => !!t && t.x >= x0 && t.x <= x1 && t.z >= z0 && t.z <= z1;
const dsInMagicRoom = (t) => dsInBox(t, 3051, 3060, 9836, 9844);
const dsInMine = (t) => dsInBox(t, 2960, 3065, 9700, 9900);
const dsInHold = (t) => dsInBox(t, 3040, 3055, 9630, 9650);
const dsOnDeck = (t) => (t?.level ?? 0) === 1 && dsInBox(t, 3040, 3055, 3200, 3216);
const dsNearDuke = (t) => (t?.level ?? 0) === 1 && dsInBox(t, 3203, 3218, 3205, 3232);

function dsMazeRoom(t) {
  const level = t?.level ?? 0;
  if (dsInBox(t, 2922, 2940, 3238, 3258)) {
    if (level === 2)
      return t.z <= 3249 ? "yellow" : "skeletons";
    if (level === 1)
      return t.z <= 3243 ? "down1" : t.x >= 2931 ? "orange" : "ghosts";
    if ((t.x <= 2925 && t.z >= 3251) || (t.x <= 2929 && t.z >= 3255))
      return "red";
    if (t.x >= 2938 && t.z >= 3251)
      return "exit";
    if ((t.x >= 2932 && t.z <= 3242) || (t.x >= 2938 && t.z <= 3245))
      return "down0";
    return t.x >= 2926 && t.z >= 3243 ? "hall" : null;
  }
  if (level !== 0 || !dsInBox(t, 2924, 2941, 9639, 9657))
    return null;
  if (t.z >= 9656)
    return "chest";
  if (t.x >= 2931 && t.x <= 2933 && t.z <= 9644)
    return "zombies";
  return t.z >= 9652 || t.x >= 2933 ? "demon" : "melzar";
}

// "surface" (Crandor), "dungeon" (below it), "lair" (Elvarg), "karamja" (south of the secret door).
function dsCrandorArea(t) {
  if (dsInBox(t, 2814, 2866, 3232, 3312))
    return "surface";
  if (dsInBox(t, 2847, 2863, 9628, 9646))
    return "lair";
  if (dsInBox(t, 2825, 2848, 9600, 9662))
    return "dungeon";
  return dsInBox(t, 2825, 2868, 9545, 9599) ? "karamja" : null;
}

// Uses a door, ladder or gangplank (with a key when keyId is given) and waits for `passed`.
async function dsUseLoc(bot, job, target, passed, label, keyId = 0) {
  if (target.stand && !isWithinTile(target.stand, 0)) {
    bot.status = `Dragon Slayer: walking to ${label}`;
    await walkNear(target.stand, 1, false);
  }
  const loc = findQuestLoc({ ids: [target.id], tile: target.tile });
  if (loc) {
    bot.status = `Dragon Slayer: ${label}`;
    const key = keyId ? findQuestItem(keyId) : null;
    if (key)
      await key.useOn(loc);
    else if (!keyId)
      await interactAny(loc, [target.op]);
    await Execution.delayUntil(() => passed(localTile()), 6000);
  }
  if (passed(localTile())) {
    questClearFailure(job.data, label);
    await Execution.delayTicks(1);
    return true;
  }
  questNoteFailure(bot, job.data, label, `Dragon Slayer ${label}`);
  job.journalDirty = true;
  return false;
}

async function dsTeleportOut(bot) {
  const tele = bot.bestAnyTeleportFor(BANKS_2004.draynor.tile, true);
  if (tele?.kind === "spell")
    return await bot.castSpellbookTeleport(tele.spellKey);
  if (tele?.kind === "jewelry")
    return await bot.rubTeleportJewelry(tele.familyKey, tele.destKey);
  return false;
}

async function dsSearchChest(bot, job, chest) {
  await walkNear(chest.tile, 1, false);
  let open = findQuestLoc({ ids: [chest.open], tile: chest.tile });
  if (!open) {
    const closed = findQuestLoc({ ids: [chest.closed], tile: chest.tile });
    if (closed)
      await interactAny(closed, ["Open"]);
    await Execution.delayUntil(() => !!findQuestLoc({ ids: [chest.open], tile: chest.tile }), 4000);
    open = findQuestLoc({ ids: [chest.open], tile: chest.tile });
  }
  if (open) {
    bot.status = `Dragon Slayer: searching the ${chest.label}`;
    await interactAny(open, ["Search"]);
    await Execution.delayUntil(() => invCountById(chest.partId) > 0 || ChatDialog.isOpen(), 4000);
    await advanceQuestDialog(bot, [], { label: chest.label });
  }
  if (invCountById(chest.partId) > 0)
    questClearFailure(job.data, chest.label);
  else
    questNoteFailure(bot, job.data, chest.label, `Dragon Slayer ${chest.label}`);
  job.journalDirty = true;
}

// One step deeper into Melzar's Maze. The room alone decides what to do, so it resumes anywhere.
async function dsAdvanceMaze(bot, job, room) {
  if (room === "chest") {
    await dsSearchChest(bot, job, DS_MAZE_CHEST);
    return;
  }
  if (DS_MAZE_LADDERS[room]) {
    await dsUseLoc(bot, job, DS_MAZE_LADDERS[room], (t) => dsMazeRoom(t) !== room, `maze ladder (${room})`);
    return;
  }
  if (room === "exit") {
    await dsUseLoc(bot, job, DS_MAZE_EXIT_DOOR, (t) => dsMazeRoom(t) !== "exit", "maze exit door");
    return;
  }
  const keyRoom = DS_MAZE_KEY_ROOMS[room];
  if (invCountById(keyRoom.keyId) > 0) {
    await dsUseLoc(bot, job, keyRoom.door, (t) => dsMazeRoom(t) !== room, `door for the ${keyRoom.label}`, keyRoom.keyId);
    return;
  }
  const fight = await questSafespotFight(bot, "dragonslayer", keyRoom.npcId === 752 ? "demon" : "", {
    npcNames: [keyRoom.npc], npcIds: [keyRoom.npcId], anchorTile: keyRoom.spawn, radius: 14,
    lootIds: [keyRoom.keyId], minFoodHp: 0.6, retreatHp: 0.3, needs: 6, label: `${keyRoom.npc} (${keyRoom.label})`
  });
  if (fight === "retreat_low_hp") {
    Object.assign(job.data, { preppedMaze: false, leavingMaze: true });
  } else if (fight === "no_target") {
    await Execution.delayTicks(3); // killed a moment ago; it respawns within 40-80 ticks
  }
}

async function dsLeaveMaze(bot, job, room) {
  const outside = (t) => dsMazeRoom(t) === null;
  if (room === "chest")
    return await dsUseLoc(bot, job, DS_MAZE_LADDERS.chest, (t) => dsMazeRoom(t) !== "chest", "maze ladder (chest)");
  if (room === "exit")
    return await dsUseLoc(bot, job, DS_MAZE_EXIT_DOOR, (t) => dsMazeRoom(t) !== "exit", "maze exit door");
  if (room === "hall" && invCountById(DS_MAZE_KEY_ID) > 0)
    return await dsUseLoc(bot, job, DS_MAZE_DOOR_OUT, outside, "maze front door (out)", DS_MAZE_KEY_ID);
  // The coloured doors do not open from behind: teleport, or carry on to the exit past the chest.
  if (!await dsTeleportOut(bot))
    await dsAdvanceMaze(bot, job, room);
}

async function dsLeaveCrandor(bot, job, area) {
  if (await dsTeleportOut(bot))
    return;
  if (area === "surface")
    await dsUseLoc(bot, job, DS_ROCK_OPENING, (t) => dsCrandorArea(t) !== "surface", "Crandor rock opening");
  else if (area === "lair")
    await dsUseLoc(bot, job, DS_LAIR_GATE_OUT, (t) => dsCrandorArea(t) !== "lair", "Elvarg's gate (out)");
  else if (area === "karamja")
    await dsUseLoc(bot, job, DS_KARAMJA_ROPE, (t) => dsCrandorArea(t) !== "karamja", "Karamja volcano rope");
  else if (await dsUseLoc(bot, job, DS_SECRET_DOOR_NORTH, (t) => dsCrandorArea(t) === "karamja", "secret door to Karamja"))
    job.data.wallUnlocked = true;
}

async function dsLeaveShip(bot, job) {
  if (dsInHold(localTile()))
    await dsClimbShipLadder(bot, job, DS_HOLD_LADDER_UP, dsOnDeck, "ship hold ladder up");
  else
    await dsClimbShipLadder(bot, job, DS_GANGPLANK_OFF, (t) => !dsOnDeck(t), "ship gangplank (off)");
}

// The ids are unique to this ship and its hold exists on three levels, so no tile is pinned.
async function dsClimbShipLadder(bot, job, target, passed, label) {
  const loc = findQuestLoc({ ids: [target.id] });
  if (loc) {
    bot.status = `Dragon Slayer: ${label}`;
    await interactAny(loc, [target.op]);
    await Execution.delayUntil(() => passed(localTile()), 6000);
  }
  if (passed(localTile()))
    questClearFailure(job.data, label);
  else
    questNoteFailure(bot, job.data, label, `Dragon Slayer ${label}`);
}

// True once the player stands somewhere the normal long-distance travel can start from.
async function dsReachMainland(bot, job) {
  const here = localTile();
  const room = dsMazeRoom(here);
  const area = dsCrandorArea(here);
  if (room)
    await dsLeaveMaze(bot, job, room);
  else if (area)
    await dsLeaveCrandor(bot, job, area);
  else if (dsInHold(here) || dsOnDeck(here))
    await dsLeaveShip(bot, job);
  else if (dsInMagicRoom(here))
    await dsUseLoc(bot, job, DS_MAGIC_DOOR_OUT, (t) => !dsInMagicRoom(t), "magic door (out)");
  else if (dsInMine(here))
    await climbTransition(bot, { locNames: ["Ladder"], direction: "up", anchorTile: DS_MINE_BOTTOM, targetCheck: (t) => !!t && !dsInMine(t), radius: 10, label: "Dwarven Mine ladder up" });
  else if ((here?.level ?? 0) > 0)
    await bot.descendUpperFloorIfNeeded(BANKS_2004.draynor.tile, true);
  else
    return true;
  return false;
}

async function dsFetch(bot, required, bankTile, optionalFood = 0) {
  const prep = await ensureQuestLoadout(bot, { required, optionalFood, bankTile, keepIds: DS_ALL_QUEST_IDS });
  return prep === "missing_items" ? "abort_missing_items" : prep;
}

async function dsAskOziach(bot, job, topic) {
  job.stage = `oziach_${topic}`;
  if (!await dsReachMainland(bot, job))
    return;
  const res = await talkThrough(bot, "Oziach", DS_OZIACH_TILE, [
    /can you sell me some rune plate/i,
    /the guildmaster of the champions/i,
    /how am i meant to prove that/i,
    /a dragon, that sounds like fun/i,
    DS_OZIACH_TOPICS[topic],
    /try and get everything together/i,
    /where can i find this dragon/i
  ], { label: "Oziach", maxPages: 60 });
  if (res.optionsPicked.some((o) => /sounds like fun/i.test(o)))
    questSetProgress(job, 2);
  if (res.optionsPicked.some((o) => DS_OZIACH_TOPICS[topic].test(o))) {
    (job.data.topics ?? (job.data.topics = {}))[topic] = true;
    delete job.data.askTopic;
    job.journalDirty = true;
  }
}

async function dsGetMelzarPiece(bot, job) {
  const room = dsMazeRoom(localTile());
  if (room && room !== "exit") {
    job.stage = `maze_${room}`;
    if (job.data.leavingMaze)
      await dsLeaveMaze(bot, job, room);
    else
      await dsAdvanceMaze(bot, job, room);
    return "in_progress";
  }
  job.data.leavingMaze = false;
  job.stage = "enter_maze";
  if (!await dsReachMainland(bot, job))
    return "in_progress";
  if (!dsHas(bot, DS_MAZE_KEY_ID)) {
    // Oziach replaces a lost key, but not one that still sits in the bank.
    if (!job.data.keyBankChecked) {
      job.data.keyBankChecked = await dsFetch(bot, [{ id: DS_MAZE_KEY_ID, qty: 1 }], BANKS_2004.draynor.tile) === "abort_missing_items";
    } else {
      job.data.keyBankChecked = false;
      job.data.askTopic = "mazeKey";
    }
    return "in_progress";
  }
  if (!job.data.preppedMaze || invCountById(DS_MAZE_KEY_ID) === 0) {
    const prep = await questPrepCombatAtBank(bot, {
      bankTile: BANKS_2004.draynor.tile, required: [{ id: DS_MAZE_KEY_ID, qty: 1 }], optionalFood: 18,
      keepIds: [DS_RED_KEY_ID, DS_ORANGE_KEY_ID, DS_YELLOW_KEY_ID, DS_BLUE_KEY_ID, DS_MAGENTA_KEY_ID, DS_GREEN_KEY_ID],
      minFood: 6, safespotQuest: "dragonslayer", label: "Dragon Slayer (Melzar's Maze)"
    });
    if (prep === "ready")
      job.data.preppedMaze = true;
    return prep === "missing_items" ? "abort_missing_items" : "in_progress";
  }
  if (!isWithinTile(DS_MAZE_DOOR_IN.stand, 4)) {
    await bot.safeWalkNear(DS_MAZE_DOOR_IN.stand, 1, "Melzar's Maze");
    return "in_progress";
  }
  await dsUseLoc(bot, job, DS_MAZE_DOOR_IN, (t) => dsMazeRoom(t) === "hall", "maze front door", DS_MAZE_KEY_ID);
  return "in_progress";
}

async function dsGetOraclePiece(bot, job) {
  const here = localTile();
  if (dsInMagicRoom(here)) {
    job.stage = "magic_door_chest";
    job.data.magicDoorOpen = true;
    await dsSearchChest(bot, job, DS_MINE_CHEST);
    return "in_progress";
  }
  // The rhyme leaves the journal again once the door has taken its items, so without it the Oracle was
  // either never asked or the door is already open for good. Asking her again would close the door.
  const spoke = job.data.oracleSpoke ?? /asked the oracle about the lost map piece/.test(dsJournal(job));
  const ownsItems = DS_MAGIC_DOOR_ITEMS.every((id) => dsHas(bot, id));
  if (!spoke && !job.data.magicDoorOpen && ownsItems) {
    job.stage = "talk_oracle";
    if (!await dsReachMainland(bot, job))
      return "in_progress";
    const res = await talkThrough(bot, "Oracle", DS_ORACLE_TILE, [/i seek a piece of the map/i], { label: "Oracle (Ice Mountain)" });
    if (res.optionsPicked.length > 0)
      job.data.oracleSpoke = true;
    else if (res.talked)
      job.data.askTopic = "oracle";
    return "in_progress";
  }
  job.stage = "magic_door";
  if (spoke && !job.data.magicDoorOpen && DS_MAGIC_DOOR_ITEMS.some((id) => invCountById(id) === 0)) {
    if (!ownsItems)
      return "abort_missing_items";
    if (!await dsReachMainland(bot, job))
      return "in_progress";
    const prep = await dsFetch(bot, DS_MAGIC_DOOR_ITEMS.map((id) => ({ id, qty: 1 })), FALADOR_WEST_BANK, 4);
    return prep === "ready" ? "in_progress" : prep;
  }
  if (!dsInMine(here)) {
    if (!await dsReachMainland(bot, job))
      return "in_progress";
    await climbTransition(bot, { locNames: ["Trapdoor", "Ladder"], direction: "down", anchorTile: DS_MINE_TOP, targetCheck: (t) => dsInMine(t), radius: 8, label: "Dwarven Mine trapdoor" });
    return "in_progress";
  }
  // The four items only have to be in the pack when the door is opened.
  if (await dsUseLoc(bot, job, DS_MAGIC_DOOR, dsInMagicRoom, "magic door")) {
    job.data.magicDoorOpen = true;
  } else if (isWithinTile(DS_MAGIC_DOOR.stand, 1) && (job.data.stepFails?.["magic door"] ?? 0) >= 3) {
    questClearFailure(job.data, "magic door");
    if (!ownsItems)
      return "abort_missing_items";
    Object.assign(job.data, { oracleSpoke: false, magicDoorOpen: false });
  }
  return "in_progress";
}

async function dsBuyWormbrainPiece(bot, job) {
  job.stage = "buy_wormbrain_piece";
  if (!await dsReachMainland(bot, job))
    return "in_progress";
  if (invCountById(DS_COINS_ID) < DS_WORMBRAIN_PRICE) {
    const prep = await dsFetch(bot, [{ id: DS_COINS_ID, qty: DS_WORMBRAIN_PRICE }], BANKS_2004.draynor.tile);
    return prep === "ready" ? "in_progress" : prep;
  }
  const res = await talkThrough(bot, "Wormbrain", DS_WORMBRAIN_TILE, [
    /i believe you've got a piece of map/i,
    /i suppose i could pay you/i,
    /alright then, 10,000 it is/i,
    /thought this was a zoo/i // closes the menu when the map option is missing
  ], { label: "Wormbrain (Port Sarim jail)", radius: 3, noDoorOpen: true });
  if (res.optionsPicked.some((o) => /zoo/i.test(o)))
    job.data.askTopic = "goblin"; // the map option only exists once Oziach has mentioned the goblins
  job.journalDirty = true;
  return "in_progress";
}

async function dsCombineMap(bot, job) {
  job.stage = "combine_map";
  if (DS_MAP_PARTS.some((id) => invCountById(id) === 0)) {
    if (!await dsReachMainland(bot, job))
      return "in_progress";
    const prep = await dsFetch(bot, DS_MAP_PARTS.map((id) => ({ id, qty: 1 })), BANKS_2004.draynor.tile);
    return prep === "ready" ? "in_progress" : prep;
  }
  bot.status = "Dragon Slayer: assembling the Crandor map";
  await findQuestItem(DS_MAP_MELZAR_ID).useOn(findQuestItem(DS_MAP_WORMBRAIN_ID));
  await Execution.delayUntil(() => invCountById(DS_CRANDOR_MAP_ID) > 0, 3500);
  return "in_progress";
}

async function dsBuyShip(bot, job) {
  job.stage = "buy_ship";
  if (!await dsReachMainland(bot, job))
    return "in_progress";
  if (invCountById(DS_COINS_ID) < DS_SHIP_PRICE) {
    const prep = await dsFetch(bot, [{ id: DS_COINS_ID, qty: DS_SHIP_PRICE }], BANKS_2004.draynor.tile);
    return prep === "ready" ? "in_progress" : prep;
  }
  const before = invCountById(DS_COINS_ID);
  const res = await talkThrough(bot, "Klarense", DS_PIER_TILE, [
    /i don't suppose i could buy it/i,
    /yep, sounds good/i,
    /can i board the ship now/i // only offered to the owner
  ], { label: "Klarense (buy the Lady Lumbridge)" });
  if (invCountById(DS_COINS_ID) <= before - DS_SHIP_PRICE || res.optionsPicked.some((o) => /can i board/i.test(o)))
    questSetProgress(job, 3);
  return "in_progress";
}

// Boards the Lady Lumbridge and climbs down. The server picks the hold: level 1 has the hole,
// level 2 is repaired but empty, level 3 has Ned ready to sail.
async function dsEnterHold(bot, job) {
  const here = localTile();
  if (dsInHold(here))
    return true;
  if (dsOnDeck(here)) {
    await dsClimbShipLadder(bot, job, DS_HOLD_LADDER_DOWN, dsInHold, "ship hold ladder down");
    return dsInHold(localTile());
  }
  if (!await dsReachMainland(bot, job))
    return false;
  if (!isWithinTile(DS_PIER_TILE, 3)) {
    await bot.safeWalkNear(DS_PIER_TILE, 1, "the Lady Lumbridge");
    return false;
  }
  await dsClimbShipLadder(bot, job, DS_GANGPLANK_ON, dsOnDeck, "ship gangplank (on)");
  return false;
}

async function dsRepairShip(bot, job, onRepaired) {
  job.stage = "repair_ship";
  if (dsInHold(localTile()) && localTile().level >= 2) {
    onRepaired();
    return "in_progress";
  }
  const mats = [{ id: DS_PLANK_ID, qty: 3 }, { id: DS_NAILS_ID, qty: 12 }, { id: DS_HAMMER_ID, qty: 1 }];
  const inHold = dsInHold(localTile());
  const canPatch = invCountById(DS_PLANK_ID) > 0 && invCountById(DS_NAILS_ID) >= 4 && invCountById(DS_HAMMER_ID) > 0;
  if (inHold ? !canPatch : mats.some((m) => invCountById(m.id) < m.qty)) {
    if (!await dsReachMainland(bot, job))
      return "in_progress";
    const prep = await dsFetch(bot, mats, BANKS_2004.draynor.tile);
    return prep === "ready" ? "in_progress" : prep;
  }
  if (!await dsEnterHold(bot, job) || localTile().level >= 2)
    return "in_progress";
  const hole = findQuestLoc({ ids: [DS_SHIP_HOLE_ID] });
  const planks = invCountById(DS_PLANK_ID);
  if (hole) {
    // "Repair" only explains what is needed: the plank has to be used on the hole.
    bot.status = `Dragon Slayer: patching the ship's hull (${planks} planks left)`;
    await findQuestItem(DS_PLANK_ID).useOn(hole);
    await Execution.delayUntil(() => invCountById(DS_PLANK_ID) < planks || ChatDialog.isOpen(), 5000);
    await advanceQuestDialog(bot, [], { label: "Ship repair" });
  }
  if (invCountById(DS_PLANK_ID) < planks)
    questClearFailure(job.data, "hull");
  else
    questNoteFailure(bot, job.data, "hull", "Dragon Slayer ship hull");
  return "in_progress";
}

async function dsHireNed(bot, job) {
  job.stage = "hire_ned";
  if (!dsHas(bot, DS_CRANDOR_MAP_ID) || !await dsReachMainland(bot, job))
    return "in_progress";
  if (invCountById(DS_CRANDOR_MAP_ID) === 0) {
    const prep = await dsFetch(bot, [{ id: DS_CRANDOR_MAP_ID, qty: 1 }], BANKS_2004.draynor.tile);
    return prep === "ready" ? "in_progress" : prep;
  }
  // The first talk hires him, the second hands over the map.
  await talkThrough(bot, "Ned", DS_NED_DRAYNOR_TILE, [/take me to (?:the island of )?crandor/i], { label: "Ned (Draynor)", maxPages: 60 });
  if (invCountById(DS_CRANDOR_MAP_ID) === 0)
    questSetProgress(job, 8);
  return "in_progress";
}

async function dsGetShield(bot, job) {
  job.stage = "get_dragonfire_shield";
  if (!dsNearDuke(localTile())) {
    if (await dsReachMainland(bot, job))
      await climbTransition(bot, { locNames: ["Staircase"], direction: "up", anchorTile: DS_LUMBRIDGE_STAIRS_F0, targetCheck: (t) => (t?.level ?? 0) === 1, radius: 10, label: "Lumbridge Castle stairs" });
    return "in_progress";
  }
  const res = await talkThrough(bot, "Duke Horacio", DS_DUKE_TILE, [/i seek a shield/i, /where can i find money/i], { label: "Duke Horacio (shield)" });
  if (res.optionsPicked.some((o) => /money/i.test(o)))
    job.data.askTopic = "shield"; // only offered once Oziach has named the Duke
  job.journalDirty = true;
  return "in_progress";
}

// Gear, shield and food. A death or an empty pack undoes it.
// Her Magic and Ranged defence, (70 + 9) x (bonus + 64), and 120 hitpoints. Her fire costs about 0.45 hitpoints per tick with
// the shield on, wherever she can be hit (measured on the test server), so only a quick kill saves food.
const DS_ELVARG_MAGIC_DEF = 79 * 94;
const DS_ELVARG_RANGED_DEF = 79 * 84;
const DS_FIRE_PER_TICK = 0.45;
const DS_ELVARG_FOOD = 22;
const DS_FIRE_STAVES = [1387, 1393, 1401]; // staff, battlestaff and mystic staff of fire

// How to fight her with what `count` says we have: { kit } for a ranged weapon beside the shield or { spell }, or null.
function dsElvargPlan(count, { shots = 1 } = {}) {
  const magic = Math.min(Skills.level("magic"), Skills.effective("magic"));
  const plans = [];
  const ranged = bestOneHanded(count, DS_ELVARG_RANGED_DEF, shots);
  if (ranged)
    plans.push({ kit: ranged.kit, damage: ranged.damage });
  // The shield costs 12 Magic attack. A staff of fire gives 10 and the fire runes. Between five and six ticks a cast.
  const staff = DS_FIRE_STAVES.find((id) => count(id) > 0) ?? 0;
  const spell = (name, hit) => plans.push({ spell: name, staff, damage: shotDamage(magic, staff ? -2 : -12, hit, 5.4, DS_ELVARG_MAGIC_DEF) });
  if (magic >= 35 && count(562) >= shots && count(556) >= shots * 3 && (staff || count(554) >= shots * 4))
    spell("Fire Bolt", 12);
  if (magic >= 13 && count(558) >= shots && count(556) >= shots * 2 && (staff || count(554) >= shots * 3))
    spell("Fire Strike", 8);
  return plans.sort((a, b) => b.damage - a.damage)[0] ?? null;
}

// Bolts left in the quiver after a retreat count, whatever the bank says.
const dsOwned = (bot) => (id) => Math.max(bot.bankStock.get(id) ?? 0, (bot.cachedBankOnly.get(id) ?? 0) + heldOrWorn(id));

// True when one load of food lasts for more than half of her: she hardly heals while we restock, so two trips do it.
function dsCanBeatElvarg(bot, plan) {
  const hitpoints = Skills.level("hitpoints") * 0.65 + DS_ELVARG_FOOD * 12;
  if (plan && hitpoints / DS_FIRE_PER_TICK * plan.damage >= 66)
    return true;
  bot.log(`Dragon Slayer: ${plan ? (plan.kit?.name ?? plan.spell) + " is too weak against Elvarg at this level" : "nothing to shoot Elvarg with"} - needs a crossbow and bolts, knives, or runes and a staff of fire`);
  return false;
}

function dsPlanPack(plan, loose) {
  const upTo = (id, qty) => ({ id, qty: Math.min(loose(id), qty) });
  if (plan.kit)
    return plan.kit.weapon === plan.kit.ammo ? [upTo(plan.kit.ammo, 200)] : [{ id: plan.kit.weapon, qty: 1 }, upTo(plan.kit.ammo, 200)];
  const bolt = plan.spell === "Fire Bolt";
  return [upTo(bolt ? 562 : 558, 200), upTo(556, bolt ? 600 : 400), plan.staff ? { id: plan.staff, qty: 1 } : upTo(554, bolt ? 800 : 600)];
}

async function dsPrepElvarg(bot, job) {
  if (!dsElvargPlan(heldOrWorn))
    job.data.preppedElvarg = false;
  const fed = bot.foodInPack() >= 8;
  if (job.data.preppedElvarg && dsWearsShield() && fed)
    return "ready";
  job.stage = "prep_elvarg";
  if (!await dsReachMainland(bot, job))
    return "in_progress";
  if (job.data.preppedElvarg && fed && invCountById(DS_SHIELD_ID) > 0) {
    await Equipment.equip(findQuestItem(DS_SHIELD_ID).name);
    await Execution.delayTicks(2);
    if (!dsWearsShield() && questNoteFailure(bot, job.data, "shield", "Dragon Slayer: wearing the dragonfire shield") >= 4) {
      questClearFailure(job.data, "shield");
      job.data.preppedElvarg = false;
    }
    return "in_progress";
  }
  const loose = (id) => (bot.cachedBankOnly.get(id) ?? 0) + invCountById(id);
  const plan = dsElvargPlan(dsOwned(bot), { shots: 80 });
  if (!plan)
    return "abort_missing_items";
  if (!dsCanBeatElvarg(bot, plan))
    return "abort_not_ready";
  // The way home without a teleport is the boat from Karamja.
  const coins = invCountById(DS_COINS_ID) + (bot.cachedBankOnly.get(DS_COINS_ID) ?? 0);
  const prep = await questPrepCombatAtBank(bot, {
    bankTile: BANKS_2004.draynor.tile,
    required: [...dsPlanPack(plan, loose).filter((r) => r.qty > 0), ...(coins >= 30 ? [{ id: DS_COINS_ID, qty: Math.min(coins, DS_BOAT_FARES) }] : [])],
    skipSlots: plan.spell || plan.kit ? ["shield", "weapon", "body", "legs", "helm"] : ["shield"],
    forceEquipIds: [DS_SHIELD_ID], optionalFood: DS_ELVARG_FOOD, label: "Dragon Slayer (Elvarg)"
  });
  if (prep === "ready") {
    if (bot.foodInPack() < 8)
      return "abort_missing_items";
    job.data.preppedElvarg = true;
  }
  return prep === "missing_items" ? "abort_missing_items" : "in_progress";
}

async function dsHireNedAgain(bot, job) {
  job.stage = "hire_ned_again";
  if (!await dsReachMainland(bot, job))
    return;
  const res = await talkThrough(bot, "Ned", DS_NED_DRAYNOR_TILE, [/can you take me to crandor again/i], { label: "Ned (Draynor, second trip)" });
  if (res.optionsPicked.length > 0)
    job.data.shipState = "sail";
}

async function dsSailToCrandor(bot, job, progress) {
  // After a landing the ship is wrecked: it needs new planks, and Ned has to be asked again.
  if (progress >= 9) {
    const state = job.data.shipState ?? (/ship will need some repairs/.test(dsJournal(job)) ? "repair" : null);
    if (state === "repair")
      return await dsRepairShip(bot, job, () => { job.data.shipState = "hire"; });
    if (state === "hire") {
      await dsHireNedAgain(bot, job);
      return "in_progress";
    }
  }
  const prep = await dsPrepElvarg(bot, job);
  if (prep !== "ready")
    return prep;
  job.stage = "sail_to_crandor";
  if (!await dsEnterHold(bot, job))
    return "in_progress";
  if (localTile().level !== 3) {
    if (progress >= 9)
      job.data.shipState = localTile().level === 2 ? "hire" : "repair";
    else
      questSetProgress(job, localTile().level === 2 ? 7 : 3);
    return "in_progress";
  }
  await talkThrough(bot, "Ned", DS_SHIP_NED_TILE, [/^yep lets go/i], { label: "Ned (set sail)" });
  await Execution.delayUntil(() => dsCrandorArea(localTile()) === "surface", 12000);
  if (dsCrandorArea(localTile()) === "surface") {
    delete job.data.shipState;
    questSetProgress(job, 9);
  }
  return "in_progress";
}

async function dsReturnViaKaramja(bot, job) {
  const prep = await dsPrepElvarg(bot, job);
  if (prep !== "ready")
    return prep;
  job.stage = "return_via_karamja";
  if (!await dsReachMainland(bot, job) || await bot.stepTravelToKaramja(30) !== "arrived")
    return "in_progress";
  await climbTransition(bot, { locNames: ["Rocks"], direction: "down", anchorTile: DS_VOLCANO_TOP, targetCheck: (t) => dsCrandorArea(t) === "karamja", radius: 6, label: "Karamja volcano" });
  return "in_progress";
}

async function dsSlayElvarg(bot, job, progress) {
  const area = dsCrandorArea(localTile());
  if (area && job.data.elvargAuto === undefined)
    job.data.elvargAuto = Game.autoRetaliateOn();
  if (area !== "lair" && job.data.firePrayer) {
    await Prayer.set("Protect from Magic", false);
    job.data.firePrayer = false;
  }
  if (!area) {
    job.data.retreating = false;
    if (!dsHas(bot, DS_SHIELD_ID) && !dsWearsShield())
      return await dsGetShield(bot, job);
    return progress >= 9 && dsWallUnlocked(job)
      ? await dsReturnViaKaramja(bot, job)
      : await dsSailToCrandor(bot, job, progress);
  }
  if (!dsWearsShield() && invCountById(DS_SHIELD_ID) > 0)
    await Equipment.equip(findQuestItem(DS_SHIELD_ID).name);
  // Never face her fire without the shield.
  if (job.data.retreating || !dsWearsShield() || !dsElvargPlan(heldOrWorn)) {
    job.data.retreating = true;
    job.data.preppedElvarg = false;
    job.stage = "leave_crandor";
    await dsLeaveCrandor(bot, job, area);
    return "in_progress";
  }
  if (area === "surface") {
    job.stage = "enter_crandor_dungeon";
    await dsUseLoc(bot, job, DS_ROCK_OPENING, (t) => dsCrandorArea(t) !== "surface", "Crandor rock opening");
  } else if (area === "karamja") {
    job.stage = "secret_door";
    const passed = await dsUseLoc(bot, job, DS_SECRET_DOOR_SOUTH, (t) => dsCrandorArea(t) === "dungeon", "secret door to Crandor");
    if (!passed && (job.data.stepFails?.["secret door to Crandor"] ?? 0) >= 4)
      Object.assign(job.data, { wallUnlocked: false, retreating: true });
  } else if (area === "dungeon" && !dsWallUnlocked(job)) {
    // Going through once from this side opens the Karamja route for good, so a retreat costs no ship.
    job.stage = "unlock_secret_door";
    if (await dsUseLoc(bot, job, DS_SECRET_DOOR_NORTH, (t) => dsCrandorArea(t) === "karamja", "secret door to Karamja"))
      job.data.wallUnlocked = true;
  } else if (area === "dungeon") {
    if (Game.autoRetaliateOn())
      Game.setAutoRetaliate(false);
    job.stage = "enter_lair";
    if (!await questFitForFight(bot, { critical: [DS_SHIELD_ID], food: 4, weapon: false })) { // she attacks at once
      Object.assign(job.data, { retreating: true, preppedElvarg: false });
      return "in_progress";
    }
    await dsUseLoc(bot, job, DS_LAIR_GATE_IN, (t) => dsCrandorArea(t) === "lair", "Elvarg's gate");
  } else {
    job.stage = "fight_elvarg";
    // The wall may stop melee while her ranged fire still lands.
    if (Prayer.available("Protect from Magic") && !Prayer.active("Protect from Magic"))
      job.data.firePrayer = await Prayer.set("Protect from Magic", true);
    const plan = dsElvargPlan(heldOrWorn);
    const fight = await questSafespotFight(bot, "dragonslayer", plan.kit ? "elvarg_ranged" : "elvarg", {
      npcNames: ["Elvarg"], npcIds: [742], anchorTile: DS_ELVARG_TILE, radius: 16, minFoodHp: 0.65, retreatHp: 0.35, label: "Elvarg (lvl 83)"
    }, plan.kit ? { oneHanded: plan.kit, strict: true } : { spell: plan.spell, staff: plan.staff, strict: true });
    if (fight === "retreat_low_hp")
      Object.assign(job.data, { retreating: true, preppedElvarg: false });
    else if (fight === "no_target")
      await Execution.delayTicks(3); // the quest completes by itself on the kill; otherwise she respawns
  }
  return "in_progress";
}

export const DRAGON_SLAYER_QUEST = {
  aioId: "dragonslayer",
  name: "Dragon Slayer",
  allowCrossWwm: false,
  side: "east",

  async step(bot, job) {
    if (await sustainQuestHp(bot, 0.65))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("dragonslayer");
    if (isQuestComplete(status))
      return "complete";
    if (ChatDialog.canContinue())
      await advanceQuestDialog(bot, [], { label: "Dragon Slayer" });

    if (status === "not_started") {
      job.stage = "talk_guildmaster";
      // The ship costs 12,000 coins: do not begin what cannot be finished.
      if (!dsCanBeatElvarg(bot, dsElvargPlan(dsOwned(bot), { shots: 80 })))
        return "abort_not_ready";
      if (!await dsReachMainland(bot, job))
        return "in_progress";
      const res = await talkThrough(bot, "Guild master", DS_GUILDMASTER_TILE, [/rune plate mail body/i], { label: "Guildmaster (start)" });
      if (res.optionsPicked.length > 0)
        questSetProgress(job, 1);
      return "in_progress";
    }

    // What the held items or the player's position prove when the journal cannot be read.
    const hasMap = dsHas(bot, DS_CRANDOR_MAP_ID);
    const onCrandor = ["surface", "dungeon", "lair"].includes(dsCrandorArea(localTile()));
    const hasClue = hasMap || [DS_MAZE_KEY_ID, ...DS_MAP_PARTS].some((id) => dsHas(bot, id));
    const progress = questProgress(job, DS_JOURNAL_STAGES, onCrandor ? 9 : hasClue ? 2 : 1);

    if (onCrandor && progress === 9 && job.data.progress !== 9)
      questSetProgress(job, 9); // still true after leaving the island

    // An NPC refused because Oziach has not explained his part (or the maze key is gone).
    if (job.data.askTopic) {
      await dsAskOziach(bot, job, job.data.askTopic);
      return "in_progress";
    }
    if (progress >= 8)
      return await dsSlayElvarg(bot, job, progress);
    const instructed = /need to find a map to crandor/.test(dsJournal(job));
    const topic = instructed ? null : Object.keys(DS_OZIACH_TOPICS).find((k) => !job.data.topics?.[k]);
    if (topic && !dsMazeRoom(localTile())) {
      await dsAskOziach(bot, job, topic);
      return "in_progress";
    }

    if (!hasMap) {
      if (!dsHas(bot, DS_MAP_MELZAR_ID))
        return await dsGetMelzarPiece(bot, job);
      if (!dsHas(bot, DS_MAP_ORACLE_ID))
        return await dsGetOraclePiece(bot, job);
      if (!dsHas(bot, DS_MAP_WORMBRAIN_ID))
        return await dsBuyWormbrainPiece(bot, job);
      return await dsCombineMap(bot, job);
    }
    if (progress < 3)
      return await dsBuyShip(bot, job);
    if (progress < 7)
      return await dsRepairShip(bot, job, () => questSetProgress(job, 7));
    return await dsHireNed(bot, job);
  },

  // Killing Elvarg leaves the player inside the Crandor dungeon.
  async onFinish(bot, job) {
    if (job.data.firePrayer)
      await Prayer.set("Protect from Magic", false);
    if (job.data.elvargAuto && !Game.autoRetaliateOn())
      Game.setAutoRetaliate(true);
    if (bot.safespot?.key?.startsWith("dragonslayer:elvarg"))
      bot.safespot = null;
    for (let i = 0; i < 12 && dsCrandorArea(localTile()); i++)
      await dsReachMainland(bot, job);
    if (dsMazeRoom(localTile()) || dsInHold(localTile()) || dsOnDeck(localTile()) || dsInMine(localTile())) {
      for (let i = 0; i < 6 && !await dsReachMainland(bot, job); i++)
        await Execution.delayTicks(1);
    }
  }
};
