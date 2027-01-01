// src/quests/waterfall.js: Native Waterfall Quest — room tiles from the 2004scape 289 map
import { ChatDialog, Equipment, Execution, Inventory, Locs, Skills, Tile } from "@rs2b0t/api";
import { chebyshevDist, interactAny, invCountById, invFree, isWithinTile, localTile, safeDepositAllExcept, walkNear } from "../core/abiHelpers.js";
import { FOOD_PREF, lcName } from "../data/items.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004, PVM_CAMPS } from "../data/world.js";
import { advanceQuestDialog, climbTransition, ensureQuestLoadout, findQuestItem, findQuestLoc, questClearFailure, questCloseWindow, questNoteFailure, questProgress, questSetProgress, questHasAnyGearOrWeapon, questStripGearAtBank, sustainQuestHp, talkThrough, useItemOnQuestLoc } from "./helpers.js";

const WF_BOOK_ID = 292;
const WF_GOLRIE_KEY_ID = 293;
const WF_PEBBLE_ID = 294;
const WF_AMULET_ID = 295;
const WF_URN_ID = 296;
const WF_DUNGEON_KEY_ID = 298;
const WF_ROPE_ID = 954;
const WF_AIR_RUNE_ID = 556;
const WF_WATER_RUNE_ID = 555;
const WF_EARTH_RUNE_ID = 557;
const WF_ALL_QUEST_IDS = [WF_BOOK_ID, WF_GOLRIE_KEY_ID, WF_PEBBLE_ID, WF_AMULET_ID, WF_URN_ID, WF_DUNGEON_KEY_ID, WF_ROPE_ID, WF_AIR_RUNE_ID, WF_WATER_RUNE_ID, WF_EARTH_RUNE_ID];

const WF_ALMERA_TILE = new Tile(2521, 3495, 0);
const WF_HUDON_TILE = new Tile(2512, 3481, 0);
const WF_SWIM_STAND = new Tile(2512, 3476, 0);
const WF_HADLEY_GROUND_TILE = new Tile(2518, 3426, 0);
const WF_BOOKCASE_TILE = new Tile(2520, 3426, 1);
const WF_GNOME_LADDER_TOP = new Tile(2533, 3155, 0);
const WF_GNOME_LADDER_BOT = new Tile(2533, 9555, 0);
const WF_GNOME_CRATE_TILE = new Tile(2548, 9565, 0); // two ordinary crates stand right next to it
const WF_GOLRIE_TILE = new Tile(2515, 9580, 0);
const WF_GOLRIE_DOOR = Object.freeze({ ids: [1991], tile: new Tile(2515, 9575, 0), tolerance: 1, nameRe: /^door$/i });
const WF_GOLRIE_CRATE_ID = 1990;
const WF_BOOKCASE_ID = 1989;
const WF_TOMB_COFFIN_ID = 1993;
const WF_TOMBSTONE_ID = 1992;
const WF_TOMBSTONE_TILE = new Tile(2559, 3445, 0);
const WF_TOMB_LADDER_BOT = new Tile(2557, 9844, 0);
const WF_TOMB_CHEST_TILE = new Tile(2530, 9844, 0);
const WF_TOMB_COFFIN_TILE = new Tile(2542, 9812, 0);
const WF_DUNG_CRATE_TILE = new Tile(2589, 9888, 0);
// Two locked doors lead north to the puzzle room; both take the dungeon key.
const WF_DOOR_ID = 2002;
const WF_DOOR_A = Object.freeze({ tile: new Tile(2568, 9893, 0), stand: new Tile(2568, 9892, 0) });
const WF_DOOR_B = Object.freeze({ tile: new Tile(2566, 9901, 0), stand: new Tile(2566, 9900, 0) });
// The room exists twice. Runes and amulet go into the west copy; the server then moves the player
// to the east copy, whose floor is raised so the chalice can be reached.
const WF_DOOR_RAISED = Object.freeze({ tile: new Tile(2604, 9900, 0), stand: new Tile(2604, 9901, 0) });
const WF_PILLAR_ID = 2004;
const WF_PILLAR_TILES = [
  new Tile(2562, 9910, 0),
  new Tile(2562, 9912, 0),
  new Tile(2562, 9914, 0),
  new Tile(2569, 9914, 0),
  new Tile(2569, 9912, 0),
  new Tile(2569, 9910, 0)
];
const WF_STATUE_GLARIAL = Object.freeze({ id: 2006, tile: new Tile(2565, 9916, 0) });
const WF_CHALICE = Object.freeze({ id: 2014, tile: new Tile(2603, 9910, 0) });
const WF_REWARD_SLOTS = 5;
const WF_BOULDER_DAMAGE = 20;

const wfIsInGnomeDungeon = (t) => !!t && t.z >= 9540 && t.z <= 9600 && t.x >= 2500 && t.x <= 2565;
const wfIsInGlarialTomb = (t) => !!t && t.z >= 9800 && t.z <= 9855 && t.x >= 2520 && t.x <= 2565;
const wfIsInWaterfallDung = (t) => !!t && t.z >= 9858 && t.z <= 9925 && t.x >= 2560 && t.x <= 2618;
const wfIsBetweenDoors = (t) => !!t && t.z >= 9894 && t.z <= 9901 && t.x >= 2564 && t.x <= 2570;
const wfIsInPuzzleRoom = (t) => !!t && t.z >= 9902 && t.z <= 9920 && t.x >= 2558 && t.x <= 2574;
const wfIsInRaisedRoom = (t) => !!t && t.z >= 9901 && t.z <= 9920 && t.x >= 2596 && t.x <= 2612;

// Golrie's locked end of the cave; the door needs his key from outside but not from inside.
const wfIsWithGolrie = (t) => wfIsInGnomeDungeon(t) && t.x >= 2508 && t.x <= 2520 && t.z >= 9576;
// Three spots in the river that can only be left by getting washed downstream.
const wfIsOnHudonIsland = (t) => !!t && t.x >= 2508 && t.x <= 2518 && t.z >= 3474 && t.z <= 3486;
const wfIsOnRock = (t) => !!t && t.x >= 2510 && t.x <= 2515 && t.z >= 3466 && t.z <= 3470;
const wfIsOnLedge = (t) => !!t && t.x === 2511 && t.z === 3463;

const WF_JOURNAL_STAGES = [
  [8, /worked out how to raise the floor/],
  [6, /floating out of reach/],
  [5, /inside the tomb i found glarial's amulet and used it to enter/],
  [4, /managed to enter the tomb of glarial/],
  [3, /mentions glarial's tomb and a pebble/],
  [2, /convinced there is treasure here somewhere/],
  [1, /her son was missing so i offered to help find him/]
];

function wfHasAmulet(bot) {
  return invCountById(WF_AMULET_ID) > 0 || Equipment.contains("Glarial's amulet") || (bot.cachedBankOnly.get(WF_AMULET_ID) ?? 0) > 0;
}
function wfHasUrn(bot) {
  return invCountById(WF_URN_ID) > 0 || (bot.cachedBankOnly.get(WF_URN_ID) ?? 0) > 0;
}
function wfHasPebble(bot) {
  return invCountById(WF_PEBBLE_ID) > 0 || (bot.cachedBankOnly.get(WF_PEBBLE_ID) ?? 0) > 0;
}

function wfResolveStage(bot, job) {
  const status = bot.liveQuestStatusByAioId("waterfall");
  if (isQuestComplete(status))
    return "complete";
  if (status === "not_started")
    return "talk_almera";

  const hasAmulet = wfHasAmulet(bot);
  const hasUrn = wfHasUrn(bot);
  const hasPebble = wfHasPebble(bot);
  const progress = questProgress(job, WF_JOURNAL_STAGES, hasPebble || hasUrn ? 3 : 1);

  // The amulet is used up on the statue, so inside the dungeon the urn alone is enough.
  if (hasUrn && (hasAmulet || wfIsInWaterfallDung(localTile())))
    return "final_waterfall_run";
  // Amulet and urn both come from the tomb, and only the pebble opens it.
  if (progress >= 3)
    return hasPebble ? "raid_glarial_tomb" : "get_pebble_golrie";
  return progress === 2 ? "get_book_hadley" : "board_raft_hudon";
}

// Returns true once the player is on dry land again.
async function wfLeaveRiver(bot, job) {
  const stuck = (t) => wfIsOnHudonIsland(t) || wfIsOnRock(t) || wfIsOnLedge(t);
  const here = localTile();
  if (!stuck(here))
    return true;
  const [name, op] = wfIsOnHudonIsland(here) ? ["Rock", "Swim to"] : wfIsOnRock(here) ? ["Dead tree", "Climb"] : ["Barrel", "Get in"];
  // The rock can only be reached from the south end of the island; from anywhere else the server says "I can't reach that!".
  if (wfIsOnHudonIsland(here) && !isWithinTile(WF_SWIM_STAND, 0))
    await walkNear(WF_SWIM_STAND, 0, false);
  const loc = Locs.query().name(name).action(op).within(14).nearest();
  if (loc) {
    bot.status = `Waterfall Quest: leaving the river (${op.toLowerCase()} ${name.toLowerCase()})`;
    await interactAny(loc, [op]);
    await Execution.delayUntil(() => !stuck(localTile()), 15000);
    await Execution.delayTicks(3);
  }
  if (stuck(localTile())) {
    questNoteFailure(bot, job.data, "river", "Waterfall river exit");
    return false;
  }
  questClearFailure(job.data, "river");
  return true;
}

async function wfPassGolrieDoor(bot, job, inward) {
  const arrived = () => wfIsWithGolrie(localTile()) === inward;
  if (arrived())
    return true;
  const stand = new Tile(2515, inward ? 9575 : 9576, 0);
  if (!isWithinTile(stand, 1)) {
    bot.status = "Waterfall Quest: walking to Golrie's door";
    await walkNear(stand, 1, false);
  }
  const door = findQuestLoc(WF_GOLRIE_DOOR);
  const key = findQuestItem(WF_GOLRIE_KEY_ID);
  if (door && !arrived()) {
    bot.status = inward ? "Waterfall Quest: unlocking Golrie's door" : "Waterfall Quest: leaving Golrie";
    // Clicking the locked door only makes Golrie complain; the key has to be used on it.
    if (inward && key)
      await key.useOn(door);
    else if (!inward)
      await interactAny(door, ["Open"]);
    await Execution.delayUntil(() => arrived() || ChatDialog.isOpen(), 7000);
    if (ChatDialog.isOpen())
      await advanceQuestDialog(bot, [], { label: "Golrie's door" });
  }
  if (arrived()) {
    questClearFailure(job.data, "golrie door");
    await Execution.delayTicks(1);
    return true;
  }
  questNoteFailure(bot, job.data, "golrie door", "Waterfall Golrie's door");
  return false;
}

// Tools, logs, clue scrolls and the like also keep the tomb shut, so carry nothing but food.
async function wfPackReadyForTomb(bot) {
  const allowed = new Set([WF_PEBBLE_ID, WF_AMULET_ID, WF_URN_ID]);
  const edible = (i) => FOOD_PREF.some((f) => lcName(f) === lcName(i.name));
  const stray = () => Inventory.items().some((i) => i && !allowed.has(i.id) && !edible(i));
  if (!questHasAnyGearOrWeapon(false, [...allowed]) && invCountById(WF_PEBBLE_ID) > 0 && !stray())
    return "ready";
  const bank = BANKS_2004.ardougneNorth.tile;
  if (!questHasAnyGearOrWeapon(false, [...allowed]) && invCountById(WF_PEBBLE_ID) > 0) {
    if (!isWithinTile(bank, 6)) {
      bot.status = "Waterfall Quest: banking spare items before the tomb";
      await bot.safeWalkNear(bank, 2, "Ardougne bank");
      return "in_progress";
    }
    if (await bot.openBankReady()) {
      await safeDepositAllExcept(Inventory.items().filter((i) => i && (allowed.has(i.id) || edible(i))).map((i) => i.name));
      await bot.closeBankAndSync();
    }
    return "in_progress";
  }
  const strip = await questStripGearAtBank(bot, {
    bankTile: bank,
    required: [{ id: WF_PEBBLE_ID, qty: 1 }],
    optionalFood: 14,
    allowRunes: false,
    allowIds: [...allowed],
    label: "Waterfall (Glarial's Tomb strip)"
  });
  return strip === "missing_items" ? strip : "in_progress";
}

async function wfUseDungeonKey(bot, job, door, passed, label) {
  if (!isWithinTile(door.stand, 1)) {
    bot.status = `Waterfall Quest: walking to ${label}`;
    await walkNear(door.stand, 1, false);
    if (passed(localTile()))
      return;
  }
  const loc = findQuestLoc({ ids: [WF_DOOR_ID], tile: door.tile, tolerance: 1, nameRe: /^door$/i });
  const key = findQuestItem(WF_DUNGEON_KEY_ID);
  if (loc && key) {
    bot.status = `Waterfall Quest: unlocking ${label}`;
    await key.useOn(loc);
    await Execution.delayUntil(() => passed(localTile()), 6000);
  }
  if (passed(localTile())) {
    questClearFailure(job.data, label);
    await Execution.delayTicks(2);
  } else {
    questNoteFailure(bot, job.data, label, `Waterfall ${label}`);
  }
}

// West room: one rune per call, then the amulet. Never touches a door from in here.
async function wfSolvePuzzleRoom(bot, job) {
  const done = job.data.donePillars ?? (job.data.donePillars = {});
  for (let idx = 0; idx < WF_PILLAR_TILES.length; idx++) {
    const pt = WF_PILLAR_TILES[idx];
    for (const rId of [WF_AIR_RUNE_ID, WF_WATER_RUNE_ID, WF_EARTH_RUNE_ID]) {
      const key = `${idx}:${rId}`;
      if (done[key])
        continue;
      if (invCountById(rId) === 0) {
        // Out of this rune: it can only be missing because an earlier run already placed it.
        done[key] = "assumed";
        continue;
      }
      if (!isWithinTile(pt, 2)) {
        bot.status = `Waterfall Quest: walking to pillar ${idx + 1}`;
        await walkNear(pt, 1, false);
      }
      const placed = await useItemOnQuestLoc(
        bot,
        rId,
        (l) => l && (l.id === WF_PILLAR_ID || /^pillar$/i.test(String(l.name ?? "").trim())) && chebyshevDist(l.tile(), pt) === 0,
        pt,
        { label: `Pillar ${idx + 1}`, radius: 4, searchRadius: 2 }
      );
      if (placed) {
        done[key] = "placed";
      } else if (isWithinTile(pt, 2)) {
        // The rune stays in the pack when the server says it is already there.
        const tries = job.data.pillarTries ?? (job.data.pillarTries = {});
        tries[key] = (tries[key] ?? 0) + 1;
        if (tries[key] >= 2) {
          done[key] = "assumed";
          delete tries[key];
        }
      }
      return "in_progress";
    }
  }

  // An incomplete set drops a boulder for 20 damage, so never risk it on low hitpoints.
  if (Object.values(done).includes("assumed") && Skills.effective("hitpoints") <= WF_BOULDER_DAMAGE + 2) {
    const food = bot.heldFood();
    if (food && Skills.hpFraction() < 1) {
      bot.status = `Waterfall Quest: eating ${food.name} before using the amulet`;
      await food.interact("Eat");
      await Execution.delayTicks(3);
      return "in_progress";
    }
    bot.log("Waterfall Quest: not sure every rune is placed and hitpoints are too low to risk the boulder (20 damage) — stopping");
    return "abort";
  }

  if (invCountById(WF_AMULET_ID) === 0) {
    if (Equipment.contains("Glarial's amulet")) {
      await Equipment.unequip("Glarial's amulet");
      await Execution.delayTicks(2);
      return "in_progress";
    }
    bot.log("Waterfall Quest: in the puzzle room without Glarial's amulet — stopping");
    return "abort";
  }

  const statue = WF_STATUE_GLARIAL;
  await walkNear(statue.tile, 2, false);
  const loc = findQuestLoc({ ids: [statue.id], tile: statue.tile, tolerance: 1, nameRe: /statue of glarial/i });
  const amulet = findQuestItem(WF_AMULET_ID);
  if (loc && amulet) {
    bot.status = "Waterfall Quest: placing the amulet on the Statue of Glarial";
    await amulet.useOn(loc);
    await Execution.delayUntil(() => wfIsInRaisedRoom(localTile()), 9000);
  }
  if (wfIsInRaisedRoom(localTile())) {
    await Execution.delayTicks(2);
    return "in_progress";
  }
  if (questNoteFailure(bot, job.data, "statue", "Waterfall Statue of Glarial") >= 3)
    return "abort";
  // Boulder: at least one rune is missing, so try every pillar again.
  job.data.donePillars = {};
  return "in_progress";
}

// East room: the server refuses the treasure unless five slots are free.
async function wfTakeTreasure(bot, job) {
  if (invFree() < WF_REWARD_SLOTS) {
    const spare = [WF_AIR_RUNE_ID, WF_WATER_RUNE_ID, WF_EARTH_RUNE_ID, WF_ROPE_ID].map((id) => findQuestItem(id)).find(Boolean);
    const food = bot.heldFood();
    if (!food && !spare) {
      bot.log("Waterfall Quest: the treasure needs 5 free inventory slots and nothing is safe to drop — stopping");
      return "abort";
    }
    bot.status = "Waterfall Quest: freeing 5 slots for the treasure";
    await interactAny(food ?? spare, [food ? "Eat" : "Drop"]);
    await Execution.delayTicks(3);
    return "in_progress";
  }
  await walkNear(WF_CHALICE.tile, 2, false);
  const chalice = findQuestLoc({ ids: [WF_CHALICE.id], tile: WF_CHALICE.tile, tolerance: 1, nameRe: /chalice/i });
  const urn = findQuestItem(WF_URN_ID);
  if (chalice && urn) {
    bot.status = "Waterfall Quest: pouring Glarial's ashes into the chalice";
    await urn.useOn(chalice);
    await Execution.delayUntil(() => invCountById(WF_URN_ID) === 0, 8000);
  }
  if (invCountById(WF_URN_ID) > 0 && questNoteFailure(bot, job.data, "chalice", "Waterfall chalice") >= 6)
    return "abort";
  job.journalDirty = true;
  await Execution.delayTicks(4);
  return "in_progress";
}

// Gets back out to the giants: both rooms open from the inside, the south door needs the key either way.
async function wfLeaveLockedRooms(bot, job) {
  const inRooms = (t) => wfIsInRaisedRoom(t) || wfIsInPuzzleRoom(t);
  for (let i = 0; i < 6; i++) {
    const here = localTile();
    if (inRooms(here)) {
      const door = wfIsInRaisedRoom(here) ? WF_DOOR_RAISED : { tile: WF_DOOR_B.tile, stand: new Tile(2566, 9902, 0) };
      await walkNear(door.stand, 1, false);
      const loc = findQuestLoc({ ids: [WF_DOOR_ID], tile: door.tile, tolerance: 1, nameRe: /^door$/i });
      if (loc) {
        await interactAny(loc, ["Open"]);
        await Execution.delayUntil(() => !inRooms(localTile()), 6000);
      }
    } else if (wfIsBetweenDoors(here)) {
      await wfUseDungeonKey(bot, job, { tile: WF_DOOR_A.tile, stand: new Tile(2568, 9894, 0) }, (t) => !wfIsBetweenDoors(t), "south key door (out)");
    } else {
      return;
    }
    await Execution.delayTicks(1);
  }
}

async function wfExitSubAreas(bot, job) {
  const here = localTile();
  if (wfIsInGnomeDungeon(here)) {
    if (!await wfPassGolrieDoor(bot, job, false))
      return false;
    return await climbTransition(bot, {
      locNames: ["Ladder"],
      direction: "up",
      anchorTile: WF_GNOME_LADDER_BOT,
      targetCheck: (t) => !!t && !wfIsInGnomeDungeon(t),
      radius: 10,
      label: "Tree Gnome dungeon ladder up"
    });
  }
  if (wfIsInGlarialTomb(here)) {
    return await climbTransition(bot, {
      locNames: ["Ladder"],
      direction: "up",
      anchorTile: WF_TOMB_LADDER_BOT,
      targetCheck: (t) => !!t && !wfIsInGlarialTomb(t),
      radius: 10,
      label: "Glarial's Tomb ladder up"
    });
  }
  if ((here?.level ?? 0) > 0)
    return await bot.descendUpperFloorIfNeeded(WF_HADLEY_GROUND_TILE, true);
  return true;
}

export const WATERFALL_QUEST = {
  aioId: "waterfall",
  name: "Waterfall Quest",
  allowCrossWwm: false,
  side: "west",
  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";

    const stage = wfResolveStage(bot, job);
    job.stage = stage;
    if (stage === "complete")
      return "complete";

    if (stage === "talk_almera") {
      if (!await wfLeaveRiver(bot, job) || !await wfExitSubAreas(bot, job))
        return "in_progress";
      const res = await talkThrough(bot, "Almera", WF_ALMERA_TILE, [/how can i help/i], { label: "Almera" });
      if (res.talked)
        job.journalDirty = true;
      return "in_progress";
    }

    if (stage === "board_raft_hudon") {
      const fg = PVM_CAMPS.firegiant;
      if (wfIsOnHudonIsland(localTile())) {
        // Landing usually starts this talk by itself.
        const res = await talkThrough(bot, "Hudon", WF_HUDON_TILE, [], { label: "Hudon", noDoorOpen: true });
        if (/fine alone|so you're still here/i.test(res.texts.join(" ")))
          questSetProgress(job, 2);
        else if (res.talked)
          job.journalDirty = true;
        else
          questNoteFailure(bot, job.data, "hudon", "Waterfall Hudon");
        return "in_progress";
      }
      if (!await wfLeaveRiver(bot, job) || !await wfExitSubAreas(bot, job))
        return "in_progress";
      if (!isWithinTile(fg.raftStand, 4)) {
        bot.status = "Waterfall Quest: walking to Almera's log raft";
        await bot.safeWalkNear(fg.raftStand, 2, "Waterfall log raft");
        return "in_progress";
      }
      const raft = Locs.query().name("Log raft").action("Board").within(8).nearest();
      if (raft) {
        bot.status = "Waterfall Quest: boarding log raft to Hudon";
        await raft.interact("Board");
        await Execution.delayUntil(() => wfIsOnHudonIsland(localTile()), 10000);
        await Execution.delayUntil(() => ChatDialog.isOpen(), 4000);
      }
      if (!wfIsOnHudonIsland(localTile()))
        questNoteFailure(bot, job.data, "raft", "Waterfall log raft");
      return "in_progress";
    }

    // Every later stage starts on dry land.
    if (stage !== "final_waterfall_run" && !await wfLeaveRiver(bot, job))
      return "in_progress";

    if (stage === "get_book_hadley") {
      const book = findQuestItem(WF_BOOK_ID, /book on baxtorian/i);
      if (book) {
        bot.status = "Waterfall Quest: reading Book on Baxtorian";
        // Opening the book is what counts; it is a full-screen page, not a chat box.
        if (await interactAny(book, ["Read"])) {
          await Execution.delayTicks(3);
          questCloseWindow(bot);
          await Execution.delayTicks(1);
          questSetProgress(job, 3);
        }
        return "in_progress";
      }
      const here = localTile();
      if (!here || (here.level ?? 0) !== 1 || !isWithinTile(WF_BOOKCASE_TILE, 12)) {
        if (here && (here.level ?? 0) === 0 && isWithinTile(WF_HADLEY_GROUND_TILE, 10)) {
          await climbTransition(bot, {
            locNames: ["Staircase", "Stairs"],
            direction: "up",
            anchorTile: WF_HADLEY_GROUND_TILE,
            targetCheck: (t) => !!t && (t.level ?? 0) === 1,
            radius: 10,
            label: "Hadley's staircase"
          });
          return "in_progress";
        }
        if (!await wfExitSubAreas(bot, job))
          return "in_progress";
        bot.status = "Waterfall Quest: walking to Hadley's house";
        await bot.safeWalkNear(WF_HADLEY_GROUND_TILE, 2, "Hadley's house");
        return "in_progress";
      }
      await walkNear(WF_BOOKCASE_TILE, 2, false);
      const bookcase = findQuestLoc({ ids: [WF_BOOKCASE_ID] });
      if (bookcase) {
        bot.status = "Waterfall Quest: searching Bookcase for Book on Baxtorian";
        await interactAny(bookcase, ["Search"]);
        await Execution.delayUntil(() => !!findQuestItem(WF_BOOK_ID, /book on baxtorian/i), 5000);
      }
      if (!findQuestItem(WF_BOOK_ID, /book on baxtorian/i)) {
        questNoteFailure(bot, job.data, "bookcase", "Waterfall bookcase");
        job.journalDirty = true;
      }
      return "in_progress";
    }

    if (stage === "get_pebble_golrie") {
      const here = localTile();
      if (!wfIsInGnomeDungeon(here)) {
        if (!await wfExitSubAreas(bot, job))
          return "in_progress";
        await climbTransition(bot, {
          locNames: ["Ladder"],
          direction: "down",
          anchorTile: WF_GNOME_LADDER_TOP,
          targetCheck: (t) => wfIsInGnomeDungeon(t),
          radius: 8,
          label: "Tree Gnome Village dungeon ladder"
        });
        return "in_progress";
      }
      if (!wfIsWithGolrie(here)) {
        if (invCountById(WF_GOLRIE_KEY_ID) > 0) {
          await wfPassGolrieDoor(bot, job, true);
          return "in_progress";
        }
        if (!isWithinTile(WF_GNOME_CRATE_TILE, 3)) {
          bot.status = "Waterfall Quest: walking to crate for Golrie's key";
          await walkNear(WF_GNOME_CRATE_TILE, 2, false);
        }
        const crate = findQuestLoc({ ids: [WF_GOLRIE_CRATE_ID] });
        if (crate) {
          bot.status = "Waterfall Quest: searching crate for key";
          await interactAny(crate, ["Search"]);
          await Execution.delayUntil(() => invCountById(WF_GOLRIE_KEY_ID) > 0, 4500);
        }
        if (invCountById(WF_GOLRIE_KEY_ID) === 0)
          questNoteFailure(bot, job.data, "golrie crate", "Waterfall Golrie's crate");
        return "in_progress";
      }
      if (invFree() === 0 && invCountById(WF_GOLRIE_KEY_ID) === 0) {
        const food = bot.heldFood();
        if (food) {
          await food.interact("Eat");
          await Execution.delayTicks(3);
        }
      }
      // The talk closes twice while the player rummages through the junk, so keep picking it up again.
      await talkThrough(bot, "Golrie", WF_GOLRIE_TILE, [], { label: "Golrie", noDoorOpen: true });
      for (let i = 0; i < 4 && !ChatDialog.isOpen() && (i === 0 || invCountById(WF_PEBBLE_ID) === 0); i++) {
        await Execution.delayUntil(() => ChatDialog.isOpen(), 4500);
        await advanceQuestDialog(bot, [], { label: "Golrie" });
      }
      if (invCountById(WF_PEBBLE_ID) === 0)
        questNoteFailure(bot, job.data, "golrie", "Waterfall Golrie");
      job.journalDirty = true;
      return "in_progress";
    }

    if (stage === "raid_glarial_tomb") {
      const here = localTile();
      if (!wfIsInGlarialTomb(here)) {
        if (!await wfExitSubAreas(bot, job))
          return "in_progress";
        const pack = await wfPackReadyForTomb(bot);
        if (pack !== "ready")
          return pack === "missing_items" ? "abort_missing_items" : "in_progress";
        if (!isWithinTile(WF_TOMBSTONE_TILE, 5)) {
          bot.status = "Waterfall Quest: walking to Glarial's tombstone";
          await bot.safeWalkNear(WF_TOMBSTONE_TILE, 2, "Glarial's tombstone");
          return "in_progress";
        }
        const stone = findQuestLoc({ ids: [WF_TOMBSTONE_ID] });
        const pebble = findQuestItem(WF_PEBBLE_ID);
        if (stone && pebble) {
          bot.status = "Waterfall Quest: placing the pebble in Glarial's tombstone";
          await pebble.useOn(stone);
          await Execution.delayUntil(() => wfIsInGlarialTomb(localTile()), 9000);
        }
        if (!wfIsInGlarialTomb(localTile()) && questNoteFailure(bot, job.data, "tombstone", "Waterfall tombstone (an item in the pack may be keeping it shut)") >= 6)
          return "abort";
        return "in_progress";
      }

      if (invCountById(WF_AMULET_ID) === 0) {
        if (!isWithinTile(WF_TOMB_CHEST_TILE, 4)) {
          bot.status = "Waterfall Quest: running to Glarial's chest";
          await walkNear(WF_TOMB_CHEST_TILE, 2, false);
          return "in_progress";
        }
        const chest = findQuestLoc({ tile: WF_TOMB_CHEST_TILE, tolerance: 1, nameRe: /chest/i });
        if (chest) {
          // Opening swaps in an "Open chest" that has to be searched.
          await interactAny(chest, ["Search", "Open"]);
          await Execution.delayUntil(() => invCountById(WF_AMULET_ID) > 0, 2500);
        }
        return "in_progress";
      }
      if (invCountById(WF_URN_ID) === 0) {
        if (!isWithinTile(WF_TOMB_COFFIN_TILE, 4)) {
          bot.status = "Waterfall Quest: running to Glarial's coffin";
          await walkNear(WF_TOMB_COFFIN_TILE, 2, false);
          return "in_progress";
        }
        const coffin = findQuestLoc({ ids: [WF_TOMB_COFFIN_ID] });
        if (coffin) {
          await interactAny(coffin, ["Search"]);
          await Execution.delayUntil(() => invCountById(WF_URN_ID) > 0, 4500);
        }
        if (invCountById(WF_URN_ID) === 0)
          questNoteFailure(bot, job.data, "coffin", "Waterfall Glarial's coffin");
        return "in_progress";
      }
      await wfExitSubAreas(bot, job);
      return "in_progress";
    }

    if (stage === "final_waterfall_run") {
      const here = localTile();
      if (wfIsInGlarialTomb(here) || wfIsInGnomeDungeon(here)) {
        await wfExitSubAreas(bot, job);
        return "in_progress";
      }

      if (!wfIsInWaterfallDung(here)) {
        const haveAmuletReady = Equipment.contains("Glarial's amulet") || invCountById(WF_AMULET_ID) > 0;
        // Once the floor has been raised the runes are spent for good.
        const runesNeeded = questProgress(job, WF_JOURNAL_STAGES) >= 8 ? 0 : 6;
        const needBank = !haveAmuletReady
          || invCountById(WF_URN_ID) === 0
          || invCountById(WF_ROPE_ID) === 0
          || invCountById(WF_AIR_RUNE_ID) < runesNeeded
          || invCountById(WF_WATER_RUNE_ID) < runesNeeded
          || invCountById(WF_EARTH_RUNE_ID) < runesNeeded;
        if (needBank) {
          if (!await wfLeaveRiver(bot, job))
            return "in_progress";
          const prep = await ensureQuestLoadout(bot, {
            required: [
              { id: WF_AMULET_ID, qty: haveAmuletReady ? 0 : 1 },
              { id: WF_URN_ID, qty: 1 },
              { id: WF_ROPE_ID, qty: 1 },
              { id: WF_AIR_RUNE_ID, qty: runesNeeded },
              { id: WF_WATER_RUNE_ID, qty: runesNeeded },
              { id: WF_EARTH_RUNE_ID, qty: runesNeeded }
            ].filter((r) => r.qty > 0),
            optionalFood: 14,
            bankTile: BANKS_2004.ardougneNorth.tile,
            keepIds: WF_ALL_QUEST_IDS
          });
          if (prep === "missing_items")
            return "abort_missing_items";
          return "in_progress";
        }
        if (!Equipment.contains("Glarial's amulet") && invCountById(WF_AMULET_ID) > 0) {
          await Equipment.equip("Glarial's amulet");
          await Execution.delayTicks(2);
        }
        const enter = job.data.enter ?? (job.data.enter = { campKey: "firegiant", fails: 0 });
        if (await bot.pvmCampEnterWaterfall(enter)) {
          enter.fails = 0;
        } else if (enter.fails >= 8) {
          bot.log("Waterfall Quest: could not get into the dungeon after 8 failed steps — stopping");
          return "abort";
        }
        return "in_progress";
      }

      if (wfIsInRaisedRoom(here))
        return await wfTakeTreasure(bot, job);
      if (wfIsInPuzzleRoom(here))
        return await wfSolvePuzzleRoom(bot, job);

      if (invCountById(WF_DUNGEON_KEY_ID) === 0) {
        if (!isWithinTile(WF_DUNG_CRATE_TILE, 5)) {
          bot.status = "Waterfall Quest: running to east room crate for key";
          await walkNear(WF_DUNG_CRATE_TILE, 2, false);
          return "in_progress";
        }
        const crate = Locs.query().name("Crate", "Boxes").withinOf(WF_DUNG_CRATE_TILE, 8).nearest();
        if (crate) {
          await interactAny(crate, ["Search"]);
          await Execution.delayUntil(() => invCountById(WF_DUNGEON_KEY_ID) > 0, 3500);
        }
        return "in_progress";
      }

      if (wfIsBetweenDoors(here))
        await wfUseDungeonKey(bot, job, WF_DOOR_B, (t) => wfIsInPuzzleRoom(t) || wfIsInRaisedRoom(t), "puzzle room door");
      else
        await wfUseDungeonKey(bot, job, WF_DOOR_A, (t) => wfIsBetweenDoors(t) || wfIsInPuzzleRoom(t), "south key door");
      return "in_progress";
    }

    return "in_progress";
  },

  async onFinish(bot, job) {
    if (wfIsInWaterfallDung(localTile())) {
      await wfLeaveLockedRooms(bot, job);
      for (let i = 0; i < 6; i++) {
        if (await bot.pvmCampExitWaterfall())
          break;
      }
    }
    await wfExitSubAreas(bot, job);
  }
};
