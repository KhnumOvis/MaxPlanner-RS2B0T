// src/quests/f2pPuzzles.js: Phase 4A: Ernest the Chicken, Black Knights' Fortress & Prince Ali Rescue — 10 QP
import { ChatDialog, Equipment, Execution, Npcs, Tile } from "@rs2b0t/api";
import { interactAny, invCoins, invCountById, invFree, isWithinTile, localTile, safeDepositAllExcept, walkNear } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004, FALADOR_WEST_BANK } from "../data/world.js";
import { advanceQuestDialog, ensureQuestLoadout, findQuestItem, findQuestLoc, questClearFailure, questFightAndLoot, questLootGroundItems, questNoteFailure, questPrepCombatAtBank, questProgress, questSetProgress, sustainQuestHp, talkThrough, questWalkedTo } from "./helpers.js";

// ----------------------------------------------------------------------------
// Shared: areas joined by doors, ladders and levers that must be worked by hand
// ----------------------------------------------------------------------------
const fpzHeld = (id) => invCountById(id) > 0;
const fpzBanked = (bot, id) => (bot.cachedBankOnly.get(id) ?? 0) > 0;
const fpzIn = (t, minX, maxX, minZ, maxZ) => t.x >= minX && t.x <= maxX && t.z >= minZ && t.z <= maxZ;

// An area is { zoneOf(tile), links }. A link is one click that moves the player from zone `from` to
// zone `to`: { from, to, id, tile, stand, op } or, for a locked door, `key` (item id) instead of `op`.
// `options` answers a guard who has something to say first.
function fpzNextLink(area, from, goal) {
  const queue = area.links.filter((l) => l.from === from).map((first) => ({ first, zone: first.to }));
  const seen = new Set([from]);
  for (const { first, zone } of queue) {
    if (zone === goal)
      return first;
    if (seen.has(zone))
      continue;
    seen.add(zone);
    queue.push(...area.links.filter((l) => l.from === zone).map((l) => ({ first, zone: l.to })));
  }
  return null;
}

// Makes one hop toward `goal`; true once there.
async function fpzTravel(bot, job, area, goal, label) {
  const from = area.zoneOf(localTile());
  if (from === goal)
    return true;
  const link = fpzNextLink(area, from, goal);
  if (!link) {
    questNoteFailure(bot, job.data, `route:${from}`, `${label}: no way from ${from} to ${goal}`);
    return false;
  }
  bot.status = `${label}: ${from} -> ${link.to}`;
  if (from === "outside")
    await bot.safeWalkNear(link.stand, 1, label);
  else
    await walkNear(link.stand, 1, false);
  const loc = isWithinTile(link.stand, 2) ? findQuestLoc({ ids: [link.id], tile: link.tile }) : null;
  if (loc) {
    if (link.key)
      await findQuestItem(link.key)?.useOn(loc);
    else
      await interactAny(loc, [link.op]);
    await Execution.delayUntil(() => area.zoneOf(localTile()) !== from || ChatDialog.isOpen(), 6000);
    if (link.options && ChatDialog.isOpen()) {
      await advanceQuestDialog(bot, link.options, { label });
      await Execution.delayUntil(() => area.zoneOf(localTile()) !== from, 4000);
    }
  }
  const key = `link:${link.id}:${from}`;
  if (area.zoneOf(localTile()) === from)
    questNoteFailure(bot, job.data, key, `${label}: ${from} -> ${link.to}`);
  else
    questClearFailure(job.data, key);
  return area.zoneOf(localTile()) === goal;
}

// Talks and returns everything that was said as one string.
async function fpzTalk(bot, name, tile, options, label, radius = 8) {
  const res = await talkThrough(bot, name, tile, options, { label, radius, maxPages: 80 });
  return { ...res, said: res.texts.join(" ") };
}

async function fpzMakeRoom(bot, slots, bankTile, keepIds) {
  if (invFree() >= slots)
    return true;
  if (!isWithinTile(bankTile, 6)) {
    await bot.safeWalkNear(bankTile, 2, "bank (free pack slots)");
    return false;
  }
  if (await bot.openBankReady()) {
    await safeDepositAllExcept(keepIds.map((id) => findQuestItem(id)?.name).filter(Boolean));
    await bot.closeBankAndSync();
  }
  return invFree() >= slots;
}

// ----------------------------------------------------------------------------
// 1. Ernest the Chicken (4 QP) — no required items; every part is found in and around Draynor Manor
// ----------------------------------------------------------------------------
const EC_OIL_CAN_ID = 277;
const EC_GAUGE_ID = 271;
const EC_TUBE_ID = 276;
const EC_KEY_ID = 275;
const EC_SPADE_ID = 952;
const EC_FISH_FOOD_ID = 272;
const EC_POISON_ID = 273;
const EC_POISONED_FOOD_ID = 274;
const EC_ALL_IDS = [EC_OIL_CAN_ID, EC_GAUGE_ID, EC_TUBE_ID, EC_KEY_ID, EC_SPADE_ID, EC_FISH_FOOD_ID, EC_POISON_ID, EC_POISONED_FOOD_ID];

const EC_VERONICA_TILE = new Tile(3110, 3329, 0);
const EC_ODDENSTEIN_F2 = new Tile(3109, 3366, 2);
const EC_FISH_FOOD_F1 = new Tile(3108, 3356, 1);
const EC_POISON_F0 = new Tile(3097, 3366, 0);
const EC_SPADE_F0 = new Tile(3120, 3359, 0);
const EC_TUBE_TILE = new Tile(3111, 3367, 0);
const EC_OIL_CAN_TILE = new Tile(3092, 9755, 0);
const EC_FOUNTAIN = { id: 153, tile: new Tile(3087, 3334, 0), stand: new Tile(3089, 3334, 0) };
const EC_COMPOST = { id: 152, tile: new Tile(3084, 3360, 0), stand: new Tile(3086, 3360, 0) };

function ecZoneOf(t) {
  const level = t?.level ?? 0;
  if (!t)
    return "outside";
  if (fpzIn(t, 3088, 3120, 9743, 9770))
    return "basement";
  if (!fpzIn(t, 3090, 3126, 3354, 3373))
    return "outside";
  if (level > 0)
    return level === 1 ? "floor1" : "floor2";
  if (fpzIn(t, 3108, 3112, 3366, 3368))
    return "closet";
  if (fpzIn(t, 3090, 3096, 3354, 3363))
    return "secret room";
  // The garden reaches in at the west and east corners.
  return fpzIn(t, 3097, 3119, 3354, 3373) || fpzIn(t, 3120, 3126, 3354, 3360) ? "manor" : "outside";
}

const EC_AREA = {
  zoneOf: ecZoneOf,
  links: [
    // The front doors only open from outside, so the way out is the back door.
    { from: "outside", to: "manor", id: 134, tile: new Tile(3108, 3353, 0), stand: new Tile(3108, 3353, 0), op: "Open" },
    { from: "manor", to: "outside", id: 136, tile: new Tile(3123, 3360, 0), stand: new Tile(3123, 3360, 0), op: "Open" },
    { from: "manor", to: "floor1", id: 1730, tile: new Tile(3108, 3363, 0), stand: new Tile(3108, 3362, 0), op: "Walk-up" },
    { from: "floor1", to: "manor", id: 1731, tile: new Tile(3108, 3364, 1), stand: new Tile(3108, 3366, 1), op: "Walk-down" },
    { from: "floor1", to: "floor2", id: 1738, tile: new Tile(3104, 3362, 1), stand: new Tile(3105, 3364, 1), op: "Climb-up" },
    { from: "floor2", to: "floor1", id: 1740, tile: new Tile(3105, 3363, 2), stand: new Tile(3105, 3364, 2), op: "Climb-down" },
    { from: "manor", to: "secret room", id: 156, tile: new Tile(3097, 3359, 0), stand: new Tile(3098, 3359, 0), op: "Search" },
    { from: "secret room", to: "manor", id: 160, tile: new Tile(3096, 3357, 0), stand: new Tile(3096, 3357, 0), op: "Pull" },
    { from: "secret room", to: "basement", id: 133, tile: new Tile(3092, 3362, 0), stand: new Tile(3092, 3361, 0), op: "Climb-down" },
    { from: "basement", to: "secret room", id: 132, tile: new Tile(3117, 9754, 0), stand: new Tile(3116, 9754, 0), op: "Climb-up" },
    { from: "manor", to: "closet", id: 131, tile: new Tile(3107, 3367, 0), stand: new Tile(3107, 3367, 0), key: EC_KEY_ID },
    { from: "closet", to: "manor", id: 131, tile: new Tile(3107, 3367, 0), stand: new Tile(3108, 3367, 0), key: EC_KEY_ID }
  ]
};

// Basement puzzle. Rooms are numbered as in the server's door names ("4to5"): 1 2 3 along the north wall
// (east to west), 5 6 below 2 3, then 8 (ladder) and 9 (oil can). Nothing divides 1 from 4 or 7 from 8.
// A lever state is a bit mask, bit 0 = lever A, set = pulled down.
const EC_LEVERS = [
  { name: "A", id: 146, room: 8, tile: new Tile(3108, 9745, 0) },
  { name: "B", id: 147, room: 8, tile: new Tile(3118, 9752, 0) },
  { name: "C", id: 148, room: 1, tile: new Tile(3112, 9760, 0) },
  { name: "D", id: 149, room: 1, tile: new Tile(3108, 9767, 0) },
  { name: "E", id: 150, room: 3, tile: new Tile(3097, 9767, 0) },
  { name: "F", id: 151, room: 3, tile: new Tile(3096, 9765, 0) }
];
// `opens` lists [levers down, levers up] combinations, straight from quest_haunted.rs2.
// The door's tile lies in rooms[0]; `far` is the tile on the other side of it.
const EC_MAZE_DOORS = [
  { id: 137, rooms: [1, 2], tile: new Tile(3105, 9765, 0), far: new Tile(3104, 9765, 0), opens: [["DEF", "AB"]] },
  { id: 138, rooms: [2, 3], tile: new Tile(3100, 9765, 0), far: new Tile(3099, 9765, 0), opens: [["DF", "B"]] },
  { id: 139, rooms: [1, 5], tile: new Tile(3105, 9760, 0), far: new Tile(3104, 9760, 0), opens: [["ABD", ""]] },
  { id: 140, rooms: [5, 6], tile: new Tile(3100, 9760, 0), far: new Tile(3099, 9760, 0), opens: [["D", ""]] },
  { id: 141, rooms: [8, 9], tile: new Tile(3100, 9755, 0), far: new Tile(3099, 9755, 0), opens: [["F", "E"]] },
  { id: 142, rooms: [2, 5], tile: new Tile(3102, 9763, 0), far: new Tile(3102, 9762, 0), opens: [["CDF", "ABE"]] },
  { id: 143, rooms: [3, 6], tile: new Tile(3097, 9763, 0), far: new Tile(3097, 9762, 0), opens: [["D", "BF"]] },
  { id: 144, rooms: [1, 8], tile: new Tile(3108, 9758, 0), far: new Tile(3108, 9757, 0), opens: [["AB", "CDEF"]] },
  { id: 145, rooms: [5, 8], tile: new Tile(3102, 9758, 0), far: new Tile(3102, 9757, 0), opens: [["D", "C"], ["CDF", "ABE"]] }
];
const EC_ALL_LEVER_STATES = Array.from({ length: 64 }, (_, i) => i);
const ecLeverMask = (names) => [...names].reduce((m, n) => m | (1 << "ABCDEF".indexOf(n)), 0);
const ecDoorOpens = (door, state) => door.opens.some(([down, up]) =>
  (state & ecLeverMask(down)) === ecLeverMask(down) && (state & ecLeverMask(up)) === 0);

function ecRoomOf(t) {
  if (t.z <= 9757)
    return t.x <= 3099 ? 9 : 8;
  if (t.x >= 3105)
    return 1;
  return (t.z >= 9763 ? 2 : 5) + (t.x >= 3100 ? 0 : 1);
}

// Shortest list of moves from `room` with the levers at `state` to `goal`; returns the first move.
function ecNextMazeMove(room, state, goal) {
  const seen = new Set([room * 64 + state]);
  const queue = [{ room, state, first: null }];
  for (const node of queue) {
    if (node.room === goal)
      return node.first;
    const next = [
      ...EC_LEVERS.map((lever, bit) => ({ lever, bit })).filter(({ lever }) => lever.room === node.room)
        .map((move) => ({ move, room: node.room, state: node.state ^ (1 << move.bit) })),
      ...EC_MAZE_DOORS.filter((door) => door.rooms.includes(node.room) && ecDoorOpens(door, node.state))
        .map((door) => ({ move: { door }, room: door.rooms[0] === node.room ? door.rooms[1] : door.rooms[0], state: node.state }))
    ];
    for (const n of next) {
      const key = n.room * 64 + n.state;
      if (seen.has(key))
        continue;
      seen.add(key);
      queue.push({ room: n.room, state: n.state, first: node.first ?? n.move });
    }
  }
  return null;
}

// One lever pull or door on the way to room `goal`. The levers look the same up or down, so
// job.data.leverStates holds every state they could be in: only "all up" after coming down the ladder,
// all 64 after a restart in here. Each door that opens or stays shut rules states out.
async function ecMazeStep(bot, job, goal) {
  const room = ecRoomOf(localTile());
  if (room === goal)
    return true;
  const states = job.data.leverStates ?? EC_ALL_LEVER_STATES;
  let move = null;
  for (const state of states) {
    move = ecNextMazeMove(room, state, goal);
    if (move)
      break;
  }
  if (!move) {
    questNoteFailure(bot, job.data, "maze", "Ernest the Chicken basement: no solution");
    job.data.leverStates = EC_ALL_LEVER_STATES;
    return false;
  }

  if (move.lever) {
    bot.status = `Ernest the Chicken: pulling lever ${move.lever.name}`;
    await walkNear(move.lever.tile, 1, false);
    const lever = findQuestLoc({ ids: [move.lever.id], tile: move.lever.tile });
    if (isWithinTile(move.lever.tile, 1) && lever && await interactAny(lever, ["Pull"])) {
      await Execution.delayTicks(4);
      job.data.leverStates = states.map((s) => s ^ (1 << move.bit));
    }
    return false;
  }

  const { door } = move;
  const stand = door.rooms[0] === room ? door.tile : door.far;
  bot.status = `Ernest the Chicken: basement door ${door.rooms.join("-")}`;
  await walkNear(stand, 0, false);
  const loc = findQuestLoc({ ids: [door.id], tile: door.tile });
  if (!questWalkedTo(bot, job.data, stand, 1, `basement door ${door.rooms.join("-")}`) || !loc || !await interactAny(loc, ["Open"]))
    return false;
  await Execution.delayUntil(() => ecRoomOf(localTile()) !== room, 3500);
  const opened = ecRoomOf(localTile()) !== room;
  const fits = (s) => ecDoorOpens(door, s) === opened;
  const left = states.filter(fits);
  job.data.leverStates = left.length > 0 ? left : EC_ALL_LEVER_STATES.filter(fits);
  return ecRoomOf(localTile()) === goal;
}

async function ecTravel(bot, job, goal) {
  const zone = ecZoneOf(localTile());
  if (zone !== "basement")
    job.data.leverStates = [0]; // the levers reset on the ladder and on a teleport out
  else if (goal !== "basement" && !await ecMazeStep(bot, job, 8))
    return false;
  return await fpzTravel(bot, job, EC_AREA, goal, "Ernest the Chicken");
}

async function ecLoot(bot, job, id, zone, tile) {
  if (!await ecTravel(bot, job, zone))
    return;
  await walkNear(tile, 1, false);
  if (!await questLootGroundItems(bot, { ids: [id], anchorTile: tile, radius: 3 }))
    await Execution.delayTicks(3); // someone else has just taken it
}

// Uses an item on the fountain or compost heap (or searches it); returns what the chat boxes said.
async function ecWorkGarden(bot, job, spot, itemId, done) {
  if (!await ecTravel(bot, job, "outside"))
    return null;
  await bot.safeWalkNear(spot.stand, 1, "Draynor Manor garden");
  const loc = isWithinTile(spot.stand, 3) ? findQuestLoc({ ids: [spot.id], tile: spot.tile, tolerance: 1 }) : null;
  if (!loc)
    return null;
  if (itemId)
    await findQuestItem(itemId)?.useOn(loc);
  else
    await interactAny(loc, ["Search"]);
  await Execution.delayUntil(() => done() || ChatDialog.isOpen(), 6000);
  return (await advanceQuestDialog(bot, [], { label: "Draynor Manor garden" })).texts.join(" ");
}

const EC_JOURNAL_STAGES = [
  [2, /to bring dr oddenstein parts/],
  [1, /i need to find ernest/]
];

async function ecTalkOddenstein(bot, job) {
  if (!await ecTravel(bot, job, "floor2"))
    return;
  await walkNear(EC_ODDENSTEIN_F2, 2, false);
  const { said } = await fpzTalk(bot, "Professor Oddenstein", EC_ODDENSTEIN_F2, [
    /looking for a guy called ernest/i,
    /change him back this instant/i
  ], "Professor Oddenstein");
  if (/pressure gauge and a rubber tube|have you found anything yet/i.test(said))
    questSetProgress(job, 2);
  if (/give 'em here/i.test(said)) {
    // The chat box closes while the machine runs, then Ernest talks.
    await Execution.delayUntil(() => ChatDialog.isOpen(), 15000);
    await advanceQuestDialog(bot, [], { label: "Ernest" });
    job.journalDirty = true;
  }
}

export const ERNEST_CHICKEN_QUEST = {
  aioId: "ernestchicken",
  name: "Ernest the Chicken",
  allowCrossWwm: false,
  side: "east",

  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("ernestchicken");
    if (isQuestComplete(status))
      return "complete";

    if (status === "not_started") {
      job.stage = "talk_veronica";
      if (!await ecTravel(bot, job, "outside"))
        return "in_progress";
      const { said } = await fpzTalk(bot, "Veronica", EC_VERONICA_TILE, [/sounds like a quest/i], "Veronica");
      if (/i'll see what i can do/i.test(said)) {
        job.data.fountainPoisoned = false;
        questSetProgress(job, 1);
      }
      return "in_progress";
    }

    const needOil = !fpzHeld(EC_OIL_CAN_ID);
    const needGauge = !fpzHeld(EC_GAUGE_ID);
    const needTube = !fpzHeld(EC_TUBE_ID);
    const haveAll = !needOil && !needGauge && !needTube;
    // Never more than six quest items at once. Clear the pack before going in, or when it is full.
    const wantFree = ecZoneOf(localTile()) === "outside" ? 6 - EC_ALL_IDS.filter(fpzHeld).length : 1;
    if (!haveAll && invFree() < wantFree) {
      job.stage = "clear_pack";
      if (await ecTravel(bot, job, "outside"))
        await fpzMakeRoom(bot, Math.max(wantFree, 1), BANKS_2004.draynor.tile, EC_ALL_IDS);
      return "in_progress";
    }

    if (questProgress(job, EC_JOURNAL_STAGES) < 2) {
      job.stage = "talk_oddenstein_start";
      await ecTalkOddenstein(bot, job);
      return "in_progress";
    }

    if (haveAll) {
      job.stage = "deliver_oddenstein";
      await ecTalkOddenstein(bot, job);
      return "in_progress";
    }

    const banked = [EC_OIL_CAN_ID, EC_GAUGE_ID, EC_TUBE_ID, needTube ? EC_KEY_ID : 0]
      .filter((id) => id && !fpzHeld(id) && fpzBanked(bot, id));
    if (banked.length > 0) {
      job.stage = "fetch_banked_parts";
      if (await ecTravel(bot, job, "outside"))
        await ensureQuestLoadout(bot, { required: banked.map((id) => ({ id, qty: 1 })), bankTile: BANKS_2004.draynor.tile, keepIds: EC_ALL_IDS });
      return "in_progress";
    }

    if (needOil) {
      job.stage = "get_oil_can";
      if (await ecTravel(bot, job, "basement") && await ecMazeStep(bot, job, 9)) {
        await walkNear(EC_OIL_CAN_TILE, 1, false);
        if (!await questLootGroundItems(bot, { ids: [EC_OIL_CAN_ID], anchorTile: EC_OIL_CAN_TILE, radius: 3 }))
          await Execution.delayTicks(3);
      }
      return "in_progress";
    }

    // After a restart the fountain may already be poisoned: searching it to find out costs 1 HP at most.
    const mustPoison = needGauge && job.data.fountainPoisoned === false;
    if (mustPoison && !fpzHeld(EC_POISONED_FOOD_ID)) {
      if (!fpzHeld(EC_FISH_FOOD_ID)) {
        job.stage = "get_fish_food";
        await ecLoot(bot, job, EC_FISH_FOOD_ID, "floor1", EC_FISH_FOOD_F1);
      } else if (!fpzHeld(EC_POISON_ID)) {
        job.stage = "get_poison";
        await ecLoot(bot, job, EC_POISON_ID, "manor", EC_POISON_F0);
      } else {
        job.stage = "poison_fish_food";
        await findQuestItem(EC_POISON_ID).useOn(findQuestItem(EC_FISH_FOOD_ID));
        await Execution.delayUntil(() => fpzHeld(EC_POISONED_FOOD_ID), 3000);
      }
      return "in_progress";
    }
    if (needTube && !fpzHeld(EC_KEY_ID) && !fpzHeld(EC_SPADE_ID)) {
      job.stage = "get_spade";
      await ecLoot(bot, job, EC_SPADE_ID, "manor", EC_SPADE_F0);
      return "in_progress";
    }
    if (mustPoison) {
      job.stage = "poison_fountain";
      await ecWorkGarden(bot, job, EC_FOUNTAIN, EC_POISONED_FOOD_ID, () => !fpzHeld(EC_POISONED_FOOD_ID));
      if (!fpzHeld(EC_POISONED_FOOD_ID)) {
        await Execution.delayTicks(8); // the piranhas take a while to die
        job.data.fountainPoisoned = true;
      }
      return "in_progress";
    }
    if (needGauge) {
      job.stage = "search_fountain";
      const said = await ecWorkGarden(bot, job, EC_FOUNTAIN, null, () => fpzHeld(EC_GAUGE_ID));
      if (/piranhas/i.test(said ?? ""))
        job.data.fountainPoisoned = false;
      return "in_progress";
    }
    if (!fpzHeld(EC_KEY_ID)) {
      job.stage = "dig_compost";
      await ecWorkGarden(bot, job, EC_COMPOST, EC_SPADE_ID, () => fpzHeld(EC_KEY_ID));
      return "in_progress";
    }
    job.stage = "get_rubber_tube";
    await ecLoot(bot, job, EC_TUBE_ID, "closet", EC_TUBE_TILE);
    return "in_progress";
  },

  // The manor's stairs say "Walk-down" and its front doors do not open from inside: walk out here.
  async onFinish(bot, job) {
    for (let i = 0; i < 40 && !await ecTravel(bot, job, "outside"); i++)
      await Execution.delayTicks(1);
  }
};

// ----------------------------------------------------------------------------
// 2. Black Knights' Fortress (3 QP, 12 QP req) — Iron chainbody + Bronze med helm + Cabbage!
// ----------------------------------------------------------------------------
const BKF_CHAINBODY_ID = 1101;
const BKF_MED_HELM_ID = 1139;
const BKF_CABBAGE_ID = 1965; // not 1967, the magic cabbage from Draynor Manor
const BKF_ALL_IDS = [BKF_CHAINBODY_ID, BKF_MED_HELM_ID, BKF_CABBAGE_ID];
const BKF_DISGUISE = [{ id: BKF_CHAINBODY_ID, name: "Iron chainbody" }, { id: BKF_MED_HELM_ID, name: "Bronze med helm" }];
const BKF_AMIK_F2 = new Tile(2959, 3337, 2);
const BKF_CABBAGE_PATCH = new Tile(3052, 3288, 0);
const BKF_CABBAGE_LOC_ID = 1161;
const BKF_GRILL = { ids: [2342], tile: new Tile(3025, 3507, 0) };
const BKF_HOLE = { ids: [2336], tile: new Tile(3031, 3507, 1) };

function bkfZoneOf(t) {
  if (!t)
    return "outside";
  const level = t.level ?? 0;
  if (fpzIn(t, 2950, 2966, 3332, 3345) && level > 0)
    return level === 1 ? "castle floor1" : level === 2 ? "castle floor2" : "outside";
  if (!fpzIn(t, 3008, 3031, 3504, 3519))
    return "outside";
  if (level === 0) {
    if (fpzIn(t, 3015, 3016, 3517, 3519))
      return "secret nook";
    if (fpzIn(t, 3008, 3019, 3515, 3518) || fpzIn(t, 3019, 3019, 3513, 3514))
      return "entrance";
    if (fpzIn(t, 3020, 3030, 3512, 3518))
      return "banquet hall";
    return fpzIn(t, 3021, 3025, 3510, 3510) || fpzIn(t, 3025, 3025, 3506, 3509) ? "grill" : "outside";
  }
  if (level === 1) {
    if (fpzIn(t, 3015, 3016, 3517, 3519))
      return "nook floor1";
    if (fpzIn(t, 3013, 3024, 3513, 3516))
      return "west floor1";
    if (fpzIn(t, 3021, 3025, 3510, 3512) || fpzIn(t, 3025, 3025, 3506, 3509))
      return "guard room";
    if (fpzIn(t, 3026, 3031, 3504, 3509))
      return "hole room";
    if (fpzIn(t, 3021, 3030, 3517, 3518) || fpzIn(t, 3030, 3030, 3510, 3516) || fpzIn(t, 3029, 3029, 3516, 3516))
      return "battlements";
    return fpzIn(t, 3025, 3029, 3511, 3516) ? "east floor1" : "outside";
  }
  return level === 2 && t.x >= 3013 ? (t.x <= 3019 ? "west roof" : "east roof") : "outside";
}

const BKF_AREA = {
  zoneOf: bkfZoneOf,
  links: [
    { from: "outside", to: "castle floor1", id: 1738, tile: new Tile(2954, 3338, 0), stand: new Tile(2956, 3338, 0), op: "Climb-up" },
    { from: "castle floor1", to: "outside", id: 1740, tile: new Tile(2955, 3338, 1), stand: new Tile(2956, 3338, 1), op: "Climb-down" },
    { from: "castle floor1", to: "castle floor2", id: 1738, tile: new Tile(2960, 3338, 1), stand: new Tile(2959, 3338, 1), op: "Climb-up" },
    { from: "castle floor2", to: "castle floor1", id: 1740, tile: new Tile(2960, 3339, 2), stand: new Tile(2959, 3339, 2), op: "Climb-down" },
    { from: "outside", to: "entrance", id: 2337, tile: new Tile(3016, 3514, 0), stand: new Tile(3016, 3514, 0), op: "Open" },
    { from: "entrance", to: "outside", id: 2337, tile: new Tile(3016, 3514, 0), stand: new Tile(3016, 3515, 0), op: "Open" },
    // The banquet sets its knights on the player, but it is the only way to the hole.
    { from: "entrance", to: "banquet hall", id: 2338, tile: new Tile(3020, 3515, 0), stand: new Tile(3019, 3515, 0), op: "Open", options: [/i'm going in anyway/i] },
    { from: "banquet hall", to: "entrance", id: 2338, tile: new Tile(3020, 3515, 0), stand: new Tile(3020, 3515, 0), op: "Open" },
    { from: "entrance", to: "secret nook", id: 2341, tile: new Tile(3016, 3517, 0), stand: new Tile(3016, 3516, 0), op: "Push" },
    { from: "secret nook", to: "entrance", id: 2341, tile: new Tile(3016, 3517, 0), stand: new Tile(3016, 3517, 0), op: "Push" },
    { from: "secret nook", to: "nook floor1", id: 1750, tile: new Tile(3015, 3519, 0), stand: new Tile(3015, 3518, 0), op: "Climb-up" },
    { from: "nook floor1", to: "secret nook", id: 1749, tile: new Tile(3015, 3519, 1), stand: new Tile(3015, 3518, 1), op: "Climb-down" },
    { from: "nook floor1", to: "west roof", id: 1750, tile: new Tile(3016, 3519, 1), stand: new Tile(3016, 3518, 1), op: "Climb-up" },
    { from: "west roof", to: "nook floor1", id: 1749, tile: new Tile(3016, 3519, 2), stand: new Tile(3016, 3518, 2), op: "Climb-down" },
    { from: "west roof", to: "west floor1", id: 1746, tile: new Tile(3017, 3516, 2), stand: new Tile(3017, 3515, 2), op: "Climb-down" },
    { from: "west floor1", to: "west roof", id: 1747, tile: new Tile(3017, 3516, 1), stand: new Tile(3017, 3515, 1), op: "Climb-up" },
    { from: "west floor1", to: "east roof", id: 1750, tile: new Tile(3023, 3513, 1), stand: new Tile(3023, 3514, 1), op: "Climb-up" },
    { from: "east roof", to: "west floor1", id: 1749, tile: new Tile(3023, 3513, 2), stand: new Tile(3023, 3514, 2), op: "Climb-down" },
    { from: "east roof", to: "east floor1", id: 1749, tile: new Tile(3025, 3513, 2), stand: new Tile(3025, 3514, 2), op: "Climb-down" },
    { from: "east floor1", to: "east roof", id: 1750, tile: new Tile(3025, 3513, 1), stand: new Tile(3025, 3514, 1), op: "Climb-up" },
    { from: "east floor1", to: "guard room", id: 2339, tile: new Tile(3025, 3511, 1), stand: new Tile(3026, 3511, 1), op: "Open" },
    { from: "guard room", to: "east floor1", id: 2339, tile: new Tile(3025, 3511, 1), stand: new Tile(3025, 3511, 1), op: "Open" },
    { from: "guard room", to: "grill", id: 1746, tile: new Tile(3021, 3510, 1), stand: new Tile(3022, 3510, 1), op: "Climb-down" },
    { from: "grill", to: "guard room", id: 1747, tile: new Tile(3021, 3510, 0), stand: new Tile(3022, 3510, 0), op: "Climb-up" },
    { from: "banquet hall", to: "battlements", id: 1750, tile: new Tile(3022, 3518, 0), stand: new Tile(3022, 3517, 0), op: "Climb-up" },
    { from: "battlements", to: "banquet hall", id: 1749, tile: new Tile(3022, 3518, 1), stand: new Tile(3022, 3517, 1), op: "Climb-down" },
    { from: "battlements", to: "hole room", id: 2341, tile: new Tile(3030, 3510, 1), stand: new Tile(3030, 3510, 1), op: "Push" },
    { from: "hole room", to: "battlements", id: 2341, tile: new Tile(3030, 3510, 1), stand: new Tile(3030, 3509, 1), op: "Push" }
  ]
};
const bkfTravel = (bot, job, goal) => fpzTravel(bot, job, BKF_AREA, goal, "Black Knights' Fortress");

const BKF_JOURNAL_STAGES = [
  [3, /now that i have sabotaged the witch's potion/],
  [2, /i eavesdropped on a witch/],
  [1, /investigate the black knight's fortress which is located/]
];

async function bkfTalkAmik(bot, job, label) {
  if (!await bkfTravel(bot, job, "castle floor2"))
    return "";
  const { said } = await fpzTalk(bot, "Sir Amik Varze", BKF_AMIK_F2, [/^i seek a quest/i, /laugh in the face of danger/i], label);
  job.journalDirty = true;
  return said;
}

// Puts the uniform on and gets a cabbage; "ready" once both are in hand.
async function bkfPrepare(bot, job) {
  if (!await bkfTravel(bot, job, "outside"))
    return "in_progress";
  const missing = BKF_DISGUISE.filter(({ id, name }) => !Equipment.contains(name) && !fpzHeld(id));
  const required = missing.map(({ id }) => ({ id, qty: 1 }));
  if (!fpzHeld(BKF_CABBAGE_ID) && fpzBanked(bot, BKF_CABBAGE_ID))
    required.push({ id: BKF_CABBAGE_ID, qty: 1 });
  if (required.length > 0 || (bot.foodInPack() < 6 && bot.foodCount() >= 6)) {
    const prep = await ensureQuestLoadout(bot, { required, optionalFood: 10, bankTile: FALADOR_WEST_BANK, keepIds: BKF_ALL_IDS });
    if (prep !== "ready")
      return prep;
  }
  for (const { name } of BKF_DISGUISE) {
    if (!Equipment.contains(name)) {
      await Equipment.equip(name);
      await Execution.delayTicks(2);
    }
  }
  if (!BKF_DISGUISE.every(({ name }) => Equipment.contains(name)))
    return "in_progress";
  if (fpzHeld(BKF_CABBAGE_ID))
    return "ready";
  if (!await fpzMakeRoom(bot, 1, FALADOR_WEST_BANK, BKF_ALL_IDS))
    return "in_progress";
  await bot.safeWalkNear(BKF_CABBAGE_PATCH, 2, "cabbage field");
  const cabbage = isWithinTile(BKF_CABBAGE_PATCH, 8) ? findQuestLoc({ ids: [BKF_CABBAGE_LOC_ID], tile: BKF_CABBAGE_PATCH, tolerance: 8 }) : null;
  if (cabbage && await interactAny(cabbage, ["Pick"]))
    await Execution.delayUntil(() => fpzHeld(BKF_CABBAGE_ID), 5000);
  return "in_progress";
}

export const BLACK_KNIGHTS_FORTRESS_QUEST = {
  aioId: "blackknightsfortress",
  name: "Black Knight's Fortress", // as spelt in the quest tab, or the journal cannot be opened
  allowCrossWwm: false,
  side: "east",

  async step(bot, job) {
    if (await sustainQuestHp(bot, 0.65))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("blackknightsfortress");
    if (isQuestComplete(status))
      return "complete";

    if (status === "not_started") {
      job.stage = "start_amik";
      const said = await bkfTalkAmik(bot, job, "Sir Amik Varze (start)");
      if (/unexperienced quester/i.test(said)) {
        bot.log("Black Knights' Fortress: Sir Amik wants 12 quest points first");
        return "abort_missing_prereq";
      }
      if (/ok, i'll give it a try/i.test(said))
        questSetProgress(job, 1);
      return "in_progress";
    }

    const progress = questProgress(job, BKF_JOURNAL_STAGES);
    if (progress >= 3) {
      job.stage = "finish_amik";
      await bkfTalkAmik(bot, job, "Sir Amik Varze (finish)");
      return "in_progress";
    }

    // Inside at stage 1 the cabbage can wait; it is only needed at the hole.
    const zone = bkfZoneOf(localTile());
    const inFortress = zone !== "outside" && !zone.startsWith("castle");
    if (!inFortress || (progress === 2 && !fpzHeld(BKF_CABBAGE_ID))) {
      job.stage = "prep_disguise";
      const prep = await bkfPrepare(bot, job);
      if (prep === "missing_items")
        return "abort_missing_items";
      if (prep !== "ready")
        return "in_progress";
    }

    if (progress === 1) {
      job.stage = "listen_grill";
      if (!await bkfTravel(bot, job, "grill"))
        return "in_progress";
      await walkNear(BKF_GRILL.tile, 1, false);
      const grill = findQuestLoc(BKF_GRILL);
      if (!grill || !await interactAny(grill, ["Listen-at"]))
        return "in_progress";
      await Execution.delayUntil(() => ChatDialog.isOpen(), 4000);
      const { talked, texts } = await advanceQuestDialog(bot, [], { label: "Fortress grill" });
      job.journalDirty = true;
      if (/yes mithreth/i.test(texts.join(" "))) {
        questSetProgress(job, 2);
      } else if (!talked && questNoteFailure(bot, job.data, "grill", "Fortress grill") >= 2) {
        // Nothing to hear any more: the talk was overheard before a restart.
        job.data.grillSilent = true;
        questSetProgress(job, 2);
      }
      return "in_progress";
    }

    job.stage = "sabotage_cauldron";
    if (!await bkfTravel(bot, job, "hole room"))
      return "in_progress";
    await walkNear(BKF_HOLE.tile, 1, false);
    const hole = findQuestLoc(BKF_HOLE);
    const cabbage = findQuestItem(BKF_CABBAGE_ID);
    if (!hole || !cabbage)
      return "in_progress";
    bot.status = "Black Knights' Fortress: dropping the cabbage down the hole";
    await cabbage.useOn(hole);
    // The cabbage falls, froths and bubbles for some eight seconds before the quest moves on.
    await Execution.delayUntil(() => ChatDialog.isOpen(), 12000);
    const said = (await advanceQuestDialog(bot, [], { label: "Fortress hole" })).texts.join(" ");
    job.journalDirty = true;
    if (/successfully sabotaged/i.test(said))
      questSetProgress(job, 3);
    else if (/why would i want to do that/i.test(said))
      questSetProgress(job, job.data.grillSilent ? 3 : 1);
    return "in_progress";
  },

  // Never leave the player among the knights, whatever ended the quest.
  async onFinish(bot, job) {
    for (let i = 0; i < 24 && !await bkfTravel(bot, job, "outside"); i++)
      await Execution.delayTicks(1);
  }
};

// ----------------------------------------------------------------------------
// 3. Prince Ali Rescue (3 QP, free Al Kharid gate!) — Full Disguise + Key Imprint + Rescue!
// ----------------------------------------------------------------------------
const PAR_KEY_ID = 2418;
const PAR_BLONDE_WIG_ID = 2419;
const PAR_PLAIN_WIG_ID = 2421;
const PAR_KEY_PRINT_ID = 2423;
const PAR_PASTE_ID = 2424;
const PAR_SKIRT_ID = 1013;
const PAR_ROPE_ID = 954;
const PAR_BEER_ID = 1917;
const PAR_SOFT_CLAY_ID = 1761;
const PAR_WOOL_ID = 1759;
const PAR_YELLOW_DYE_ID = 1765;
const PAR_BRONZE_BAR_ID = 2349;
const PAR_COINS_ID = 995;
const PAR_PASTE_MATS = [
  { id: 1951, qty: 1 }, { id: 592, qty: 1 }, { id: 1933, qty: 1 }, // redberries, ashes, flour
  { id: 1929, qty: 1, anyOf: [1929, 1937] } // bucket or jug of water
];
const PAR_ALL_IDS = [
  PAR_KEY_ID, PAR_BLONDE_WIG_ID, PAR_PLAIN_WIG_ID, PAR_KEY_PRINT_ID, PAR_PASTE_ID, PAR_SKIRT_ID, PAR_ROPE_ID, PAR_BEER_ID,
  PAR_SOFT_CLAY_ID, PAR_WOOL_ID, PAR_YELLOW_DYE_ID, PAR_BRONZE_BAR_ID, 1951, 592, 1933, 1929, 1937
];
const PAR_ROPE_PRICE = 15; // also what Leela charges for a lost key

const PAR_HASSAN_TILE = new Tile(3301, 3163, 0);
const PAR_OSMAN_TILE = new Tile(3286, 3180, 0);
const PAR_NED_TILE = new Tile(3098, 3257, 0);
const PAR_AGGIE_TILE = new Tile(3086, 3258, 0);
const PAR_LEELA_TILE = new Tile(3113, 3262, 0);
const PAR_JAIL_TILE = new Tile(3126, 3245, 0);
const PAR_PRINCE_TILE = new Tile(3123, 3242, 0);

const PAR_AREA = {
  zoneOf: (t) => (t && (t.level ?? 0) === 0 && fpzIn(t, 3121, 3125, 3240, 3243) ? "cell" : "outside"),
  links: [
    { from: "outside", to: "cell", id: 2881, tile: new Tile(3123, 3243, 0), stand: new Tile(3123, 3244, 0), key: PAR_KEY_ID },
    { from: "cell", to: "outside", id: 2881, tile: new Tile(3123, 3243, 0), stand: new Tile(3123, 3243, 0), op: "Open" }
  ]
};
const parTravel = (bot, job, goal) => fpzTravel(bot, job, PAR_AREA, goal, "Prince Ali Rescue");

// Server stages: 10 started, 20 briefed by Osman, 30 kit shown to Leela, 40 guard drunk, 50 Keli tied up, 100 prince freed.
const PAR_JOURNAL_STAGES = [
  [100, /should return to hassan/],
  [50, /i can now free prince ali/],
  [40, /last thing i need to do is deal with lady keli/],
  [30, /before i can free prince ali/],
  [20, /to do this i should/],
  [10, /should go and speak to osman/]
];

const parKeli = () => Npcs.query().name("Lady Keli").withinOf(PAR_JAIL_TILE, 12).nearest();

// The spare key is tracked by a server flag the journal does not show, so job.data.keyState keeps what
// the bot has seen: "none" (needs an imprint), "made" (waiting at Leela), undefined after a restart.
async function parTalkLeela(bot, job) {
  const { said } = await fpzTalk(bot, "Leela", PAR_LEELA_TILE, [/go and get the rest of the escape equipment/i, /hoped to get him drunk/i], "Leela");
  if (/haven't got 15 coins/i.test(said))
    job.data.keyCoins = true;
  if (fpzHeld(PAR_KEY_ID))
    job.data.keyCoins = false;
  else if (/employment is known to me/i.test(said))
    job.data.keyState = "none";

  if (/forever owe you/i.test(said))
    questSetProgress(job, 100);
  else if (/carry on, get in and rescue/i.test(said))
    questSetProgress(job, 50);
  else if (/guard is now harmless/i.test(said))
    questSetProgress(job, 40);
  else if (/you have all the basic equipment/i.test(said))
    questSetProgress(job, 30);
}

async function parTalkOsman(bot, job) {
  // "Better go find some things" must come first: the two questions lead back to each other for ever.
  const { said } = await fpzTalk(bot, "Osman", PAR_OSMAN_TILE, [
    /better go find some things/i,
    /first thing i must do/i,
    /try to find the other items/i
  ], "Osman");
  if (/don't forget to find leela/i.test(said)) {
    job.data.keyState = "none";
    questSetProgress(job, 20);
  } else if (/pick the key up from leela|may collect it from leela/i.test(said)) {
    job.data.keyState = "made";
  } else if (/on his way home with leela/i.test(said)) {
    questSetProgress(job, 100);
  } else if (/well on the way with the rescue/i.test(said)) {
    questSetProgress(job, 30); // or later: Leela tells which
  } else if (/what i still need to get/i.test(said)) {
    questSetProgress(job, 20);
    if (fpzHeld(PAR_KEY_PRINT_ID) && fpzHeld(PAR_BRONZE_BAR_ID))
      job.data.keyState = "made"; // he only turns an imprint down when a key exists already
  }
}

// Everything the rest of the quest still needs, given what is held, banked or already used up.
function parKit(bot, job, progress) {
  const own = (id) => fpzHeld(id) || fpzBanked(bot, id);
  const one = (id) => ({ id, qty: 1 });
  const kit = [one(PAR_SKIRT_ID)];
  if (own(PAR_BLONDE_WIG_ID))
    kit.push(one(PAR_BLONDE_WIG_ID));
  else
    kit.push(own(PAR_PLAIN_WIG_ID) ? one(PAR_PLAIN_WIG_ID) : { id: PAR_WOOL_ID, qty: 3 }, one(PAR_YELLOW_DYE_ID));
  if (own(PAR_PASTE_ID))
    kit.push(one(PAR_PASTE_ID));
  else
    kit.push(...PAR_PASTE_MATS);
  if (own(PAR_KEY_ID))
    kit.push(one(PAR_KEY_ID));
  else if (progress === 20 && job.data.keyState !== "made" && own(PAR_KEY_PRINT_ID))
    kit.push(one(PAR_KEY_PRINT_ID), one(PAR_BRONZE_BAR_ID));
  else if (progress === 20 && job.data.keyState === "none")
    kit.push(one(PAR_SOFT_CLAY_ID), one(PAR_BRONZE_BAR_ID));
  if (progress < 50 || job.data.keliBack)
    kit.push(one(PAR_ROPE_ID));
  if (progress < 40)
    kit.push({ id: PAR_BEER_ID, qty: 3 });
  return kit;
}

// Collects and makes the kit; "ready" once skirt, wig, paste and key are held.
async function parGetKit(bot, job, progress) {
  if (job.data.keyCoins && invCoins() < PAR_ROPE_PRICE) {
    job.stage = "bank_key_coins";
    const prep = await ensureQuestLoadout(bot, { required: [{ id: PAR_COINS_ID, qty: 30 }], bankTile: BANKS_2004.draynor.tile, keepIds: PAR_ALL_IDS });
    return prep === "ready" ? "in_progress" : prep;
  }
  const haveKey = fpzHeld(PAR_KEY_ID) || fpzBanked(bot, PAR_KEY_ID);
  const havePrint = fpzHeld(PAR_KEY_PRINT_ID) || fpzBanked(bot, PAR_KEY_PRINT_ID);
  if (progress === 20 && !job.data.keyState && !haveKey && !havePrint) {
    job.stage = "ask_leela_about_key";
    await parTalkLeela(bot, job);
    return "in_progress";
  }

  const kit = parKit(bot, job, progress);
  const heldQty = (r) => (r.anyOf ?? [r.id]).reduce((s, id) => s + invCountById(id), 0);
  const missing = kit.filter((r) => heldQty(r) < r.qty);
  if (missing.some((r) => r.id === PAR_ROPE_ID) && !fpzBanked(bot, PAR_ROPE_ID) && invCoins() >= PAR_ROPE_PRICE && invFree() > 0) {
    job.stage = "buy_rope";
    await fpzTalk(bot, "Ned", PAR_NED_TILE, [/i would like some rope/i, /please sell me some rope/i], "Ned (rope)");
    return "in_progress";
  }
  if (missing.length > 0) {
    job.stage = "bank_rescue_kit";
    const totalCoins = invCoins() + (bot.cachedBankOnly.get(PAR_COINS_ID) ?? 0);
    const needRopeFromNed = missing.some((r) => r.id === PAR_ROPE_ID) && !fpzBanked(bot, PAR_ROPE_ID) && totalCoins >= PAR_ROPE_PRICE;
    const bankKit = needRopeFromNed ? kit.filter((r) => r.id !== PAR_ROPE_ID) : [...kit];
    // Coins for the Al Kharid toll gate and a new rope, if there are any. Gearing up banks all that is not in the kit.
    if (totalCoins >= 40)
      bankKit.push({ id: PAR_COINS_ID, qty: 40 });
    else if (needRopeFromNed)
      bankKit.push({ id: PAR_COINS_ID, qty: PAR_ROPE_PRICE });
    // The jail guards attack anyone below combat 53, so come dressed and fed.
    const prep = await questPrepCombatAtBank(bot, { required: bankKit, bankTile: BANKS_2004.draynor.tile, keepIds: PAR_ALL_IDS, optionalFood: needRopeFromNed ? 9 : 10, minFood: 2, label: "Prince Ali Rescue" });
    if (prep !== "ready")
      return prep;
    if (needRopeFromNed)
      return "in_progress";
  }

  if (!fpzHeld(PAR_BLONDE_WIG_ID)) {
    if (fpzHeld(PAR_PLAIN_WIG_ID)) {
      job.stage = "dye_wig";
      await findQuestItem(PAR_YELLOW_DYE_ID).useOn(findQuestItem(PAR_PLAIN_WIG_ID));
      await Execution.delayUntil(() => fpzHeld(PAR_BLONDE_WIG_ID), 3000);
      return "in_progress";
    }
    job.stage = "make_wig_ned";
    const { said } = await fpzTalk(bot, "Ned", PAR_NED_TILE, [/make other things from wool/i, /some sort of wig/i, /please, make me a wig/i], "Ned (wig)");
    if (!fpzHeld(PAR_PLAIN_WIG_ID) && /hello there lad/i.test(said)) {
      bot.log("Prince Ali Rescue: Ned makes no wigs while he is hired for Dragon Slayer — sail to Crandor first");
      return "blocked";
    }
    return "in_progress";
  }
  if (!fpzHeld(PAR_PASTE_ID)) {
    job.stage = "make_paste_aggie";
    await fpzTalk(bot, "Aggie", PAR_AGGIE_TILE, [/way to make skin paste/i, /mix me some skin paste/i], "Aggie (skin paste)");
    return "in_progress";
  }
  if (!fpzHeld(PAR_KEY_ID)) {
    if (progress === 20 && job.data.keyState !== "made" && fpzHeld(PAR_KEY_PRINT_ID)) {
      job.stage = "cast_key_osman";
      await parTalkOsman(bot, job);
    } else if (progress === 20 && job.data.keyState === "none") {
      job.stage = "imprint_lady_keli";
      await fpzTalk(bot, "Lady Keli", PAR_JAIL_TILE, [
        /you are famous in runescape/i,
        /what is your latest plan/i,
        /will not try to get him out/i,
        /could i see the key/i,
        /could i touch the key/i
      ], "Lady Keli (key imprint)", 5);
    } else {
      job.stage = "get_key_leela";
      await parTalkLeela(bot, job);
    }
    return "in_progress";
  }
  return "ready";
}

async function parTieKeli(bot, job, keli) {
  bot.status = "Prince Ali Rescue: tying up Lady Keli";
  await findQuestItem(PAR_ROPE_ID)?.useOn(keli);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 5000);
  // The rope and the stage only change once this box is clicked away.
  const { texts } = await advanceQuestDialog(bot, [], { label: "Lady Keli (rope)" });
  if (/you overpower keli/i.test(texts.join(" "))) {
    await Execution.delayTicks(2);
    job.data.keliBack = false;
    questSetProgress(job, 50);
  } else {
    questNoteFailure(bot, job.data, "tie_keli", "Lady Keli (rope)");
    job.journalDirty = true;
  }
}

export const PRINCE_ALI_RESCUE_QUEST = {
  aioId: "princealirescue",
  name: "Prince Ali Rescue",
  allowCrossWwm: false,
  side: "east",

  async step(bot, job) {
    if (await sustainQuestHp(bot, 0.60))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("princealirescue");
    if (isQuestComplete(status))
      return "complete";

    // A guard's blows break off every talk at the jail, so deal with him first.
    if (Npcs.query().name("Jail guard").where((n) => n.targetsMe()).within(6).nearest()) {
      job.stage = "fight_jail_guard";
      const fight = await questFightAndLoot(bot, { npcNames: ["Jail guard"], anchorTile: PAR_JAIL_TILE, radius: 12, minFoodHp: 0.6, needs: "nothing", label: "Jail guard" });
      if (fight === "retreat_low_hp")
        await bot.safeWalkNear(BANKS_2004.draynor.tile, 2, "Draynor bank");
      return "in_progress";
    }

    const inCell = PAR_AREA.zoneOf(localTile()) === "cell";
    if (status === "not_started") {
      job.stage = "start_hassan";
      const { said } = await fpzTalk(bot, "Hassan", PAR_HASSAN_TILE, [/^can i help you/i], "Hassan (start)");
      if (/see the spymaster, osman/i.test(said))
        questSetProgress(job, 10);
      return "in_progress";
    }

    // Wig, paste, imprint and key can only be had from stage 20 on.
    const kitHeld = [PAR_KEY_ID, PAR_BLONDE_WIG_ID, PAR_PLAIN_WIG_ID, PAR_KEY_PRINT_ID, PAR_PASTE_ID].some((id) => fpzHeld(id) || fpzBanked(bot, id));
    const progress = questProgress(job, PAR_JOURNAL_STAGES, kitHeld ? 20 : 10);

    if (progress >= 100) {
      job.stage = "finish_hassan";
      if (await parTravel(bot, job, "outside")) {
        await fpzTalk(bot, "Hassan", PAR_HASSAN_TILE, [], "Hassan (finish)");
        job.journalDirty = true;
      }
      return "in_progress";
    }
    if (progress < 20) {
      job.stage = "talk_osman_plan";
      await parTalkOsman(bot, job);
      return "in_progress";
    }

    const disguiseHeld = [PAR_KEY_ID, PAR_BLONDE_WIG_ID, PAR_PASTE_ID, PAR_SKIRT_ID].every(fpzHeld);
    if (inCell && !(progress === 50 && disguiseHeld)) {
      await parTravel(bot, job, "outside");
      return "in_progress";
    }
    if (!inCell) {
      const prep = await parGetKit(bot, job, progress);
      if (prep === "missing_items")
        return "abort_missing_items";
      if (prep === "blocked")
        return "abort_missing_prereq";
      if (prep !== "ready")
        return "in_progress";
    }

    if (progress === 20) {
      job.stage = "show_kit_leela";
      await parTalkLeela(bot, job);
      return "in_progress";
    }

    if (progress === 30) {
      job.stage = "get_joe_drunk";
      const { said } = await fpzTalk(bot, "Joe", PAR_JAIL_TILE, [/have some beer here/i], "Joe (3 beers)", 5);
      if (/guard is drunk|i am shober/i.test(said)) {
        questSetProgress(job, 40);
      } else if (said) {
        // Without a journal Osman cannot tell stage 30 from later ones; Leela can.
        job.journalDirty = true;
        await parTalkLeela(bot, job);
      }
      return "in_progress";
    }

    if (inCell) {
      job.stage = "free_prince_ali";
      const { said } = await fpzTalk(bot, "Prince Ali", PAR_PRINCE_TILE, [], "Prince Ali (rescue)");
      if (/take this disguise/i.test(said) && !fpzHeld(PAR_KEY_ID))
        questSetProgress(job, 100);
      else if (!said)
        await Execution.delayTicks(5); // just freed by someone else: he comes back
      return "in_progress";
    }

    if (!isWithinTile(PAR_JAIL_TILE, 4)) {
      await bot.safeWalkNear(PAR_JAIL_TILE, 1, "Draynor jail");
      return "in_progress";
    }
    const keli = parKeli();
    if (progress === 40) {
      job.stage = "tie_lady_keli";
      if (keli)
        await parTieKeli(bot, job, keli);
      else
        await Execution.delayTicks(5); // someone else has just tied her up
      return "in_progress";
    }

    // She is back a minute after being tied up, and the cell stays shut while she is there.
    job.stage = "enter_cell";
    if (!keli)
      await parTravel(bot, job, "cell");
    else if (fpzHeld(PAR_ROPE_ID))
      await parTieKeli(bot, job, keli);
    else
      job.data.keliBack = true;
    return "in_progress";
  },

  async onFinish(bot, job) {
    for (let i = 0; i < 5 && !await parTravel(bot, job, "outside"); i++)
      await Execution.delayTicks(1);
  }
};
