// src/quests/throne.js: Throne of Miscellania — 1 QP, the Kingdom of Miscellania (managing it afterwards is not part of this)
// Written from the 289 server scripts alone (quest_misc, area_miscellania, viking_sailor, stairs.rs2, the map squares 39_60
// and 40_60); the client's AIOQuester has no logic for it. Not yet run against a server.
//
// Peace: King Vargas, Queen Sigrid, King, Sigrid, Prince Brand's awful anthem, Advisor Ghrim's better one, Sigrid's treaty, the
// King, then a giant pen (Derrik makes the nib from an iron bar, any logs make the pen). Then two things before the King names
// us regent: the Princess (a male player) or the Prince (a female player) accepts a ring, and 75% of the people support us.
// Who is courted is the server's choice by gender, not ours; the journal names it from stage 10 on, and the sailors' greeting
// ("brother" / "sister") before that. The people are won by work on the island (+1 approval each): coal needs only Mining 30,
// which Heroes' Quest has long passed, so that is the first choice; maples (Woodcutting 45) and flowers (15 gp) come after.
//
// State: the journal gives the stage. Unlike most quests, quest_misc sends its varps to the client (transmit=yes): misc_quest
// (359) is the stage again, misc_varbit_1 (361) holds approval and affection, misc_varbit_3 (363) the courting flags. They
// are only used when they agree with the journal; without them the courting is steered by what is said, and by Advisor
// Ghrim's hint, which names the courting tier.
import { ChatDialog, DirectNavigator, Equipment, Execution, Locs, Npcs, Reachability, Skills, Tile, reader } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isWithinTile, localTile, planarDist, rethrowStop } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004, CAKE_STALL } from "../data/world.js";
import { climbTransition, ensureQuestLoadout, findQuestItem, findQuestLoc, openNearbyDoor, questClearFailure, questCloseWindow, questMainModal, questNoteFailure, questPressButton } from "./helpers.js";
import { ardBox, ardMakeRoom, ardReadDialog, ardSaid, ardTalk } from "./p2pArdougne.js";

const TOM_BANK = BANKS_2004.seers.tile; // no bank in Rellekka; the one on Etceteria is not used
const TOM_Q = "Throne of Miscellania";

// ---- Items ----
const TOM_COINS = 995;
const TOM_IRON_BAR = 2351;
const TOM_LOGS = [1511, 1521, 1519, 1517, 1515, 1513, 2862]; // the nib takes every log but teak and mahogany
const TOM_RINGS = [1635, 1637, 1639, 1641, 1643, 2570]; // both of them take these; the Prince also dragonstone and wealth
const TOM_BOWS = [841, 839, 843, 845, 849, 847, 853, 851, 857, 855, 861, 859]; // Princess Astrid's second gift
const TOM_CAKES = [1891, 1897, 1893, 1899, 1895, 1901]; // Prince Brand's second gift
const TOM_FLOWERS = [2472, 2460, 2462, 2464, 2466, 2468, 2470, 2474, 2476]; // category flowers; the Flower Girl sells 2472
const TOM_AWFUL = 3894;
const TOM_GOOD = 3895;
const TOM_TREATY = 3896;
const TOM_NIB = 3897;
const TOM_PEN = 3898;
const TOM_PICKAXES = [1275, 1271, 1273, 1269, 1267, 1265];
const TOM_AXES = [1359, 1357, 1355, 1361, 1353, 1349, 1351];
const TOM_PICKAXE_LEVEL = { 1275: 41, 1271: 31, 1273: 21, 1269: 6, 1267: 1, 1265: 1 };
const TOM_AXE_LEVEL = { 1359: 41, 1357: 31, 1355: 21, 1361: 11, 1353: 6, 1349: 1, 1351: 1 };
const TOM_QUEST_ITEMS = [TOM_AWFUL, TOM_GOOD, TOM_TREATY, TOM_NIB, TOM_PEN];

// ---- People (npc ids from the 289 npc pack, tiles from the map squares) ----
const tomNpc = (name, x, z, level, id = null) => ({ name, id, tile: new Tile(x, z, level) });
const TOM_SAILOR_OUT = tomNpc("Sailor", 2629, 3693, 0, 1304); // Rellekka, once the Fremennik Trials are done
const TOM_SAILOR_HOME = tomNpc("Sailor", 2581, 3847, 0, 1385); // Miscellania pier
const TOM_KING = tomNpc("King Vargas", 2501, 3859, 1);
const TOM_GHRIM = tomNpc("Advisor Ghrim", 2499, 3857, 1);
const TOM_SIGRID = tomNpc("Queen Sigrid", 2612, 3877, 1);
const TOM_DERRIK = tomNpc("Derrik", 2551, 3897, 0);
const TOM_FLOWER_GIRL = tomNpc("Flower Girl", 2514, 3866, 0);
const TOM_COAL = new Tile(2527, 3893, 0); // seven coal rocks 2526-2529, 3890-3895; Miner Magnus works the dummy at 2526,3892
const TOM_MAPLES = new Tile(2547, 3868, 0); // ten maples 2541-2555, 3861-3874
const TOM_COAL_IDS = [2096, 2097];
const TOM_MAPLE_IDS = [1307];
const TOM_APPROVAL_GOAL = 96; // ^MISC_APPROVAL_75_PERCENT of 127

// Emote buttons of the controls tab (interface pack): dance com_18, cheer com_23, blow kiss com_45.
const TOM_DANCE = 166;
const TOM_CHEER = 171;
const TOM_BLOW_KISS = 11100;

const tomExact = (s) => new RegExp(`^${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");

// Each tier asks three questions in random order with a random fourth line. "Hahahaha!" is right for the Princess's
// admirers and wrong for the islands' history, so "What happened next?" has to be tried before it.
const TOM_SPOUSES = {
  astrid: {
    name: "Princess Astrid", tile: new Tile(2502, 3868, 1), stand: new Tile(2502, 3870, 1),
    zone: (t) => !!t && (t.level ?? 0) === 1 && ((t.x >= 2498 && t.x <= 2502 && t.z >= 3866 && t.z <= 3871) || (t.x >= 2503 && t.x <= 2504 && t.z >= 3866 && t.z <= 3869)),
    firstEmote: TOM_DANCE, gift: TOM_BOWS, giftLabel: "a bow",
    answers: ["Archery is a noble art!", "He's been very helpful.", "I'm quite fond of it myself.", "That sounds like a good idea.", "What happened next?",
      "And what a great bard he makes!", "I suppose you don't have much opportunity to.", "It's a lovely little country.", "Hahahaha!"].map(tomExact),
    prompts: [
      [1, /practice archery\? i see you have a bow|all these other admirers|what do you think of advisor ghrim|i will consider accepting to marry you/],
      [2, /so why are you so interested in archery|if you ruled this kingdom|history of these islands|you may call me 'princess'/],
      [3, /what do you think of your brother|go out into battle often|what do you think of miscellania|made it onto the shortlist/]
    ]
  },
  brand: {
    name: "Prince Brand", tile: new Tile(2502, 3852, 1), stand: new Tile(2502, 3850, 1),
    zone: (t) => !!t && (t.level ?? 0) === 1 && ((t.x >= 2498 && t.x <= 2502 && t.z >= 3849 && t.z <= 3854) || (t.x >= 2503 && t.x <= 2504 && t.z >= 3851 && t.z <= 3854)),
    firstEmote: TOM_CHEER, gift: TOM_CAKES, giftLabel: "a cake",
    answers: ["Be still, my heart.", "They don't understand your poetry as I do.", "You will be the greatest bard!", "A much nobler pursuit, to be sure.",
      "How inspiring!", "How poetic.", "That was lovely. I'm touched!", "I wouldn't presume to have the skill...", "I'm glad to hear it."].map(tomExact),
    prompts: [
      [1, /i composed a poem|hordes of admirers|you practice the harp|i will consider accepting to marry you/],
      [2, /if you became ruler of miscellania|i composed a saga|why did you decide to become a bard|you shall call me prince/],
      [3, /i wrote a song about you|ever composed any poems|what do you think of your sister|light at the end of one of them/]
    ]
  }
};

// ---- Where we are ----
const tomOnIslands = ardBox(2490, 2630, 3835, 3910);
const tomMiscCastle = ardBox(2496, 2512, 3842, 3878);
const tomEtcCastle = ardBox(2598, 2622, 3860, 3892);
const tomThroneHall = ardBox(2499, 2510, 3857, 3863, 1);
const tomThroneWest = ardBox(2498, 2504, 3855, 3865, 1); // the part behind the thrones, where the King walks
const tomThroneRoom = (t) => tomThroneHall(t) || tomThroneWest(t);
const tomUpstairs = (t) => !!t && (t.level ?? 0) > 0;
// The first floor of Vargas' castle falls in three parts: the throne room has guarded doors to the south and north halls.
const tomMiscPart = (t) => (tomThroneRoom(t) ? "throne" : t.z < 3857 ? "south" : "north");

// The rooms, alike on both floors but for the middle of Vargas' castle. "out" is everything else.
function tomRoom(t) {
  const { x, z } = t, up = tomUpstairs(t);
  if (x >= 2548 && x <= 2552 && z >= 3894 && z <= 3898)
    return "smithy";
  if (x >= 2498 && x <= 2510 && z >= 3846 && z <= 3874) {
    if (!up && z >= 3873)
      return x === 2505 || x === 2506 ? "pocket" : "out"; // walled in behind the north stairs: the way out is back up
    if (x >= 2509 && (z <= 3856 || z >= 3864))
      return "out";
    if (z <= 3851 && (x >= 2504 || (x === 2503 && z >= 3848 && z <= 3849)))
      return "stairsSouth";
    if (z >= 3869 && (x >= 2504 || (x === 2503 && z >= 3871)))
      return "stairsNorth";
    if (x <= 2504 && z >= 3849 && z <= 3854)
      return "brand";
    if (x <= 2504 && z >= 3866 && z <= 3871)
      return "astrid";
    if (up)
      return tomMiscPart(t);
    if (z >= 3857 && z <= 3863 && x >= 2505 && ((z >= 3858 && z <= 3862) || x === 2507 || x === 2508))
      return "entrance";
    return x <= 2507 && z >= 3852 && z <= 3868 ? "hall" : "out";
  }
  if (x >= 2608 && x <= 2617 && z >= 3864 && z <= 3885) {
    const west = z >= 3872 && z <= 3878 ? 2608 : z === 3871 || z === 3879 ? 2609 : 2610; // the passage bends round the middle
    if (x < west)
      return "out";
    if (x <= west + 1)
      return "etcPassage";
    return z <= 3870 ? "etcStairs" : z <= 3879 ? "sigrid" : "etcNorth";
  }
  return "out";
}

// [floor or null for both, room, its tile at the door, the next room, its tile]
const TOM_DOORS = [
  [0, "out", [2511, 3860], "entrance", [2510, 3860]],
  [0, "entrance", [2505, 3860], "hall", [2504, 3860]],
  [0, "hall", [2506, 3852], "stairsSouth", [2506, 3851]],
  [0, "hall", [2506, 3868], "stairsNorth", [2506, 3869]],
  [0, "hall", [2505, 3853], "brand", [2504, 3853]],
  [0, "hall", [2505, 3867], "astrid", [2504, 3867]],
  [1, "south", [2506, 3852], "stairsSouth", [2506, 3851]],
  [1, "south", [2505, 3853], "brand", [2504, 3853]],
  [1, "north", [2506, 3868], "stairsNorth", [2506, 3869]],
  [1, "north", [2505, 3867], "astrid", [2504, 3867]],
  [0, "out", [2551, 3893], "smithy", [2551, 3894]],
  [0, "out", [2607, 3875], "etcPassage", [2608, 3875]],
  [null, "etcPassage", [2611, 3866], "etcStairs", [2612, 3866]],
  [null, "etcPassage", [2609, 3875], "sigrid", [2610, 3875]],
  [null, "etcPassage", [2611, 3883], "etcNorth", [2612, 3883]],
  [null, "sigrid", [2615, 3871], "etcStairs", [2615, 3870]],
  [null, "sigrid", [2615, 3879], "etcNorth", [2615, 3880]]
];

// The first door on the way to another room of this floor: our side of it and the far side. Null when there is none.
function tomNextDoor(from, to, level) {
  const seen = new Map([[from, null]]);
  for (const room of seen.keys()) {
    for (const [floor, a, atA, b, atB] of TOM_DOORS) {
      if ((floor ?? level) !== level || (a !== room && b !== room))
        continue;
      const next = a === room ? b : a;
      if (!seen.has(next)) {
        const [near, far] = (a === room ? [atA, atB] : [atB, atA]).map(([x, z]) => new Tile(x, z, level));
        seen.set(next, seen.get(room) ?? { near, far });
      }
    }
  }
  return seen.get(to) ?? null;
}

// Near enough, and on the same side of the walls
const tomAt = (tile, radius) => isWithinTile(tile, radius) && (!tomOnIslands(tile) || tomRoom(localTile()) === tomRoom(tile));

const tomHas = (id) => invCountById(id) > 0;
const tomHasAny = (ids) => ids.some(tomHas);
const tomWorn = (ids) => Equipment.items().some((i) => i && ids.includes(i.id));
const tomBanked = (bot, id) => (bot.cachedBankOnly.get(id) ?? 0) > 0;
const tomBankedAny = (bot, ids) => ids.some((id) => tomBanked(bot, id));
const tomKeep = () => [...TOM_QUEST_ITEMS, ...TOM_FLOWERS, TOM_IRON_BAR, ...TOM_LOGS, ...TOM_RINGS, ...TOM_BOWS, ...TOM_CAKES, ...TOM_PICKAXES, ...TOM_AXES];

// ---- Journal (misc_journal.rs2): every finished step stays in the log, so the newest line wins ----
const TOM_STAGES = [
  [90, /gave the king the giant pen/],
  [80, /i gave the king the treaty/],
  [70, /queen sigrid gave me the treaty/],
  [60, /advisor ghrim made a better version/],
  [50, /prince brand composed an anthem/],
  [40, /national anthem\. i talked to queen sigrid/],
  [30, /sovereign nation\. i talked to king vargas/],
  [20, /i talked to queen sigrid\./],
  [10, /offered to become the new ruler/]
];

function tomJournal(job, started) {
  const text = started ? String(job.journalText ?? "").toLowerCase().replace(/@\w{3}@/g, "").replace(/[|\s]+/g, " ") : "";
  return {
    read: !started || text.length > 0,
    stage: TOM_STAGES.find(([, re]) => re.test(text))?.[0] ?? 0,
    married: /agreed to marry me/.test(text),
    // Shown at stage 90 only while approval is below 96 of 127.
    needSupport: /get the support of the population/.test(text),
    spouse: /\bprincess\b/.test(text) ? "astrid" : /\bprince\b/.test(text) ? "brand" : null
  };
}

// The quest's own varps, when the client has them and they agree with the journal; otherwise null.
function tomVarp(id) {
  try {
    const value = typeof reader?.varp === "function" ? reader.varp(id) : null;
    return Number.isFinite(value) ? value : null;
  } catch (err) {
    rethrowStop(err);
    return null;
  }
}

function tomVars(journalStage) {
  const stage = tomVarp(359);
  const b1 = tomVarp(361);
  const b3 = tomVarp(363);
  if (stage === null || b1 === null || b3 === null || stage < journalStage || (journalStage > 0 && stage === 0))
    return null;
  const bit = (n) => ((b3 >>> n) & 1) === 1;
  return {
    stage,
    approval: (b1 >>> 18) & 0x7f,
    affection: (b1 >>> 25) & 0x7f,
    asked: [[bit(16), bit(17), bit(18)], [bit(19), bit(20), bit(21)], [bit(22), bit(23), bit(24)]],
    gave1: bit(25), gave2: bit(26), emote1: bit(27), emote3: bit(28)
  };
}

// ---- Walking: the islands are not in the walker's map of ships, stairs and doors ----
// Stepping stones from the east door of the castle to the pier, the coal, the maples, Etceteria and the villagers. A click on
// a far tile that cannot be reached does nothing here, so we go from stone to stone, by way of the castle door.
const TOM_ROUTES = [
  [[2513, 3850], [2519, 3852], [2520, 3859], [2528, 3859], [2536, 3859], [2543, 3858], [2551, 3858], [2559, 3858], [2564, 3855], [2567, 3850], [2572, 3847], [2578, 3845], [2579, 3845]],
  [[2513, 3850], [2519, 3852], [2520, 3859], [2528, 3859], [2529, 3866], [2530, 3873], [2530, 3881], [2529, 3886], [2528, 3890]],
  [[2513, 3850], [2519, 3852], [2520, 3859], [2528, 3859], [2536, 3859], [2542, 3861], [2547, 3864], [2547, 3865]],
  [[2513, 3850], [2519, 3852], [2520, 3859], [2528, 3859], [2536, 3859], [2542, 3861], [2548, 3863], [2554, 3865], [2560, 3867], [2567, 3868], [2572, 3871], [2575, 3876], [2580, 3879], [2588, 3879], [2596, 3879], [2600, 3875], [2607, 3874]],
  [[2513, 3850], [2519, 3852], [2520, 3859], [2528, 3859], [2536, 3859], [2539, 3864], [2539, 3872], [2539, 3880], [2541, 3886], [2547, 3888], [2550, 3891]],
  [[2513, 3850], [2512, 3857], [2512, 3864]]
].map((route) => route.map(([x, z]) => new Tile(x, z, 0)));

// Some stones further towards `tile`; false when we stand at the end of its route.
async function tomNextStone(tile) {
  const here = localTile();
  const goal = [...TOM_ROUTES].sort((p, q) => planarDist(p.at(-1), tile) - planarDist(q.at(-1), tile))[0];
  let best = null;
  for (const route of [goal, ...TOM_ROUTES]) {
    route.forEach((stone, i) => {
      const d = planarDist(here, stone);
      if (d < (best?.d ?? 30) && (d === 0 || Reachability.canReach(stone)))
        best = { d, route, i };
    });
  }
  if (!best)
    return false;
  // Back along our route to where it meets the goal's, then along that one
  const way = [];
  for (let i = best.i; i >= 0; i--) {
    const on = goal.findIndex((s) => s.x === best.route[i].x && s.z === best.route[i].z);
    if (on >= 0) {
      way.push(...goal.slice(on));
      break;
    }
    way.push(best.route[i]);
  }
  // The furthest in reach. One a step away counts as reached: the walk to it would end before it began.
  const next = way.findLast((stone) => planarDist(here, stone) > 1 && Reachability.canReach(stone));
  return next ? await DirectNavigator.walkTo(next, 1, 9000) : false;
}

async function tomOpenDoor({ near, far }) {
  if (!Reachability.canReach(far)) {
    const door = Locs.query().name("Door", "Large door").action("Open")
      .where((l) => [near, far].some((t) => planarDist(l.tile(), t) === 0)).nearest();
    if (door && await interactAny(door, ["Open"]))
      await Execution.delayUntil(() => Reachability.canReach(far), 9000);
  }
  await DirectNavigator.walkTo(far, 0, 9000);
}

// A click behind a closed door goes nowhere: from room to room, opening the doors on the way one by one.
async function tomWalkInView(tile, radius) {
  const level = localTile().level ?? 0;
  const from = tomRoom(localTile());
  const door = from === tomRoom(tile) ? null : tomNextDoor(from, tomRoom(tile), level);
  const goal = door ? door.near : tile;
  if (from === "out" && level === 0 && !Reachability.canReach(goal, { adjacentOk: true }) && await tomNextStone(goal))
    return;
  if (door)
    await tomOpenDoor(door);
  else
    await DirectNavigator.walkTo(tile, radius, 12000);
}

async function tomWalk(bot, job, tile, radius, label) {
  if (tomAt(tile, radius))
    return true;
  bot.status = `${TOM_Q}: walking to ${label}`;
  const before = localTile();
  const onIsles = tomOnIslands(before);
  if (onIsles && tomRoom(before) === "pocket") {
    await tomClimb(bot, job, before, "up", "Miscellania castle stairs");
    return false;
  }
  if (onIsles) // the islands are missing from the walker's map: walk by what is in view
    await tomWalkInView(tile, radius);
  else
    await bot.safeWalkNear(tile, radius, label);
  if (tomAt(tile, radius + 1)) {
    questClearFailure(job.data, `walk ${label}`);
    return true;
  }
  if (onIsles && planarDist(before, localTile()) > 0)
    return false; // a part of the way
  await openNearbyDoor(bot, localTile(), 4);
  questNoteFailure(bot, job.data, `walk ${label}`, `${TOM_Q}: walk to ${label}`);
  return false;
}

// Reads a chat up to its menu (or its end) without choosing anything.
async function tomReadToMenu(bot) {
  const texts = [];
  for (let i = 0; i < 40 && ChatDialog.isOpen(); i++) {
    try {
      const now = ChatDialog.texts();
      if (now.length)
        texts.push(now.join(" "));
    } catch (err) { rethrowStop(err); }
    if (ChatDialog.options().length > 0)
      break;
    if (!ChatDialog.canContinue()) {
      await Execution.delayTicks(1);
      continue;
    }
    await ChatDialog.continue();
    await Execution.delayTicks(1);
  }
  bot.noteObservedProgress?.(`dialogue:${texts.at(-1) ?? ""}`);
  return texts.join(" ").replace(/[|\s]+/g, " ");
}

// Both longships are free and leave from Talk-to. Their greeting tells the player's gender, which decides who is courted.
async function tomSail(bot, job, outward, F) {
  const sailor = outward ? TOM_SAILOR_OUT : TOM_SAILOR_HOME;
  job.stage = outward ? "sail_to_miscellania" : "sail_to_rellekka";
  if (outward && !await ardMakeRoom(bot, 6, TOM_BANK, tomKeep()))
    return "in_progress";
  if (!await tomWalk(bot, job, sailor.tile, 3, outward ? "the longship in Rellekka" : "the longship on Miscellania"))
    return "in_progress";
  const npc = Npcs.query().where((n) => n.id === sailor.id).within(10).nearest() ?? Npcs.query().name("Sailor").within(6).nearest();
  if (!npc || !await interactAny(npc, ["Talk-to"]) || !await Execution.delayUntil(() => ChatDialog.isOpen(), 6000)) {
    questNoteFailure(bot, job.data, job.stage, `${TOM_Q}: ${job.stage}`);
    return "in_progress";
  }
  const said = await tomReadToMenu(bot);
  const gender = /hello again, (brother|sister)/i.exec(said)?.[1]?.toLowerCase();
  if (gender)
    job.data.spouse = gender === "brother" ? "astrid" : "brand";
  if (!ChatDialog.options().length) {
    // Before the Fremennik Trials are done he only talks of the council.
    return /just a sailor|don't talk to me outerlander/i.test(said) ? "abort_missing_prereq" : "in_progress";
  }
  // A female player courts the Prince, who wants a cake: the stall in Ardougne is the place for one, not the islands.
  if (outward && tomWantsCake(bot, job, F)) {
    await ChatDialog.chooseOption("Actually, no.");
    await ardReadDialog(bot, job, [], { label: "Sailor" });
    return "in_progress";
  }
  await ChatDialog.chooseOption("Let's go!");
  job.data.sailAt = Date.now();
  const arrived = await Execution.delayUntil(() => tomOnIslands(localTile()) === outward, 20000);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 4000);
  await ardReadDialog(bot, job, [], { label: "longship" }); // "The ship arrives at ..."
  if (arrived)
    questClearFailure(job.data, job.stage);
  else
    questNoteFailure(bot, job.data, job.stage, `${TOM_Q}: ${job.stage}`);
  return "in_progress";
}

const TOM_STAIRS = {
  miscUp: new Tile(2506, 3850, 0), // spiral stairs 2505,3848 lead to 2504,3849,1
  miscDownSouth: new Tile(2504, 3849, 1),
  miscDownNorth: new Tile(2507, 3872, 1), // the north-east stairs 2505,3871: they keep the tile, and behind them is the pocket
  etcUp: new Tile(2613, 3866, 0), // spiral stairs 2613,3867 lead to 2615,3867,1
  etcDown: new Tile(2615, 3867, 1)
};

async function tomClimb(bot, job, anchor, direction, label) {
  job.stage = `stairs_${direction}`;
  if (tomOnIslands(localTile()) && !await tomWalk(bot, job, anchor, 0, label))
    return;
  const ok = await climbTransition(bot, {
    locNames: ["Staircase"], direction, anchorTile: anchor, radius: 4, label,
    targetCheck: (t) => !!t && (direction === "up" ? (t.level ?? 0) === 1 : (t.level ?? 0) === 0)
  });
  if (ok)
    questClearFailure(job.data, label);
  else
    questNoteFailure(bot, job.data, label, `${TOM_Q}: ${label}`);
}

async function tomGoDown(bot, job, here) {
  if (tomEtcCastle(here)) {
    await tomClimb(bot, job, TOM_STAIRS.etcDown, "down", "Etceteria castle stairs");
    return;
  }
  const part = tomMiscPart(here);
  if (part === "throne") {
    await tomThroneDoor(bot, job, "south", false);
    return;
  }
  await tomClimb(bot, job, part === "north" ? TOM_STAIRS.miscDownNorth : TOM_STAIRS.miscDownSouth, "down", "Miscellania castle stairs");
}

// The throne room doors open for anyone once the quest is started; before that the guard beside the door must let us in,
// and only a member of the Heroes' Guild. The door script hands over to him only when he stands next to us.
async function tomThroneDoor(bot, job, side, inward) {
  const door = side === "south" ? new Tile(2506, 3857, 1) : new Tile(2506, 3863, 1);
  const outside = side === "south" ? new Tile(2506, 3856, 1) : new Tile(2506, 3864, 1);
  const from = inward ? outside : door;
  const to = inward ? door : outside;
  const label = `throne room door (${side})`;
  job.stage = inward ? `enter_throne_room_${side}` : `leave_throne_room_${side}`;
  if (!isWithinTile(from, 0)) {
    await tomWalk(bot, job, from, 0, label);
    if (!isWithinTile(from, 1))
      return "in_progress";
  }
  const loc = findQuestLoc({ ids: [4672], tile: door, tolerance: 0 });
  if (!loc || !await interactAny(loc, ["Open"])) {
    questNoteFailure(bot, job.data, label, `${TOM_Q}: ${label}`);
    await Execution.delayTicks(2);
    return "in_progress";
  }
  await Execution.delayUntil(() => ChatDialog.isOpen() || !isWithinTile(from, 0), 3000);
  if (ChatDialog.isOpen()) {
    const res = await ardReadDialog(bot, job, [], { label: "door guard" });
    if (ardSaid(res, /if you become a member of the heroes' guild/i))
      return "abort_missing_prereq";
    return "in_progress"; // "Then you may pass": the door opens from now on
  }
  if (isWithinTile(from, 0) && inward && (job.data.stepFails?.[label] ?? 0) >= 2) {
    // The door stayed shut and nobody spoke: the guard has wandered off our side, so talk to him directly.
    const guard = Npcs.query().where((n) => n.id === 1374).within(6).nearest();
    if (guard && await interactAny(guard, ["Talk-to"]) && await Execution.delayUntil(() => ChatDialog.isOpen(), 5000)) {
      const res = await ardReadDialog(bot, job, [], { label: "door guard" });
      return ardSaid(res, /if you become a member of the heroes' guild/i) ? "abort_missing_prereq" : "in_progress";
    }
  }
  bot.status = `${TOM_Q}: through the ${label}`;
  await bot.safeWalkNear(to, 0, label);
  if (tomThroneRoom(localTile()) === inward)
    questClearFailure(job.data, label);
  else
    questNoteFailure(bot, job.data, label, `${TOM_Q}: ${label}`);
  return "in_progress";
}

// One move towards `tile`. True once within `radius`; a returned string is an outcome for the runner.
async function tomTravel(bot, job, tile, radius, label, F) {
  const here = localTile();
  if (!here)
    return false;
  if (tomAt(tile, radius))
    return true;
  const toIsles = tomOnIslands(tile);
  const onIsles = tomOnIslands(here);
  if (toIsles !== onIsles) {
    if (onIsles && tomUpstairs(here)) {
      await tomGoDown(bot, job, here);
      return false;
    }
    const res = await tomSail(bot, job, toIsles, F);
    return res === "in_progress" ? false : res;
  }
  if (!onIsles)
    return await tomWalk(bot, job, tile, radius, label);
  const castleOf = (t) => (tomMiscCastle(t) ? "misc" : tomEtcCastle(t) ? "etc" : null);
  if (tomUpstairs(here) && (!tomUpstairs(tile) || castleOf(here) !== castleOf(tile))) {
    await tomGoDown(bot, job, here);
    return false;
  }
  if (!tomUpstairs(here) && tomUpstairs(tile)) {
    if (castleOf(tile) === "etc")
      await tomClimb(bot, job, TOM_STAIRS.etcUp, "up", "Etceteria castle stairs");
    else
      await tomClimb(bot, job, TOM_STAIRS.miscUp, "up", "Miscellania castle stairs");
    return false;
  }
  if (castleOf(here) === "misc" && tomUpstairs(here)) {
    const from = tomMiscPart(here);
    const to = tomMiscPart(tile);
    if (from !== to) {
      const res = from === "throne" ? await tomThroneDoor(bot, job, to, false) : await tomThroneDoor(bot, job, from, true);
      return res === "in_progress" ? false : res;
    }
  }
  return await tomWalk(bot, job, tile, radius, label);
}

// Someone who wandered through an open door is looked for in the room they are in.
function tomSpot(npc) {
  const here = localTile();
  if (!tomOnIslands(here) || (here.level ?? 0) !== (npc.tile.level ?? 0))
    return npc.tile;
  const seen = Npcs.query().name(npc.name).within(14).nearest()?.tile();
  return seen && tomRoom(seen) !== tomRoom(npc.tile) ? seen : npc.tile;
}

async function tomTalk(bot, job, npc, matchers, F, opts = {}) {
  const spot = tomSpot(npc);
  const there = await tomTravel(bot, job, spot, 3, npc.name, F);
  if (there !== true)
    return typeof there === "string" ? there : null;
  job.data.lastTalk = npc.name;
  return await ardTalk(bot, job, npc.name, spot, matchers, { label: npc.name, gaps: opts.gaps ?? 0 });
}

// Uses the first held item of `ids` on an NPC and says yes to "Is this for me? Really?".
async function tomGive(bot, job, npc, ids, label, F) {
  const item = ids.map((id) => findQuestItem(id)).find(Boolean);
  if (!item)
    return null;
  const there = await tomTravel(bot, job, tomSpot(npc), 3, npc.name, F);
  if (there !== true)
    return typeof there === "string" ? there : null;
  const target = Npcs.query().name(npc.name).within(8).nearest();
  if (!target) {
    questNoteFailure(bot, job.data, label, `${TOM_Q}: ${label}`);
    await Execution.delayTicks(2);
    return null;
  }
  bot.status = `${TOM_Q}: giving ${label}`;
  await item.useOn(target);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
  return await ardReadDialog(bot, job, [/^yes$/i], { label });
}

// Emotes count only inside the bedroom and with the Prince or Princess within ten tiles.
async function tomEmote(bot, job, S, button, label, F) {
  if (!S.zone(localTile())) {
    const there = await tomTravel(bot, job, S.stand, 0, `${S.name}'s room`, F);
    if (typeof there === "string")
      return there;
    if (!S.zone(localTile()))
      return null;
  }
  if (!Npcs.query().name(S.name).within(9).exists()) {
    questNoteFailure(bot, job.data, label, `${TOM_Q}: ${label}`);
    await Execution.delayTicks(2);
    return null;
  }
  bot.status = `${TOM_Q}: ${label}`;
  if (!questPressButton(button, bot)) {
    questNoteFailure(bot, job.data, label, `${TOM_Q}: ${label}`);
    return null;
  }
  await Execution.delayUntil(() => ChatDialog.isOpen(), 4000);
  return await ardReadDialog(bot, job, [], { label });
}

// ---- Courting ----
function tomWantsCake(bot, job, F) {
  const spouse = F.spouse ?? job.data.spouse;
  if (spouse !== "brand" || F.married || tomHasAny(TOM_CAKES) || tomBankedAny(bot, TOM_CAKES))
    return false;
  const V = F.V;
  return !V || (Math.floor(V.affection / 10) <= 2 && !V.gave2);
}

async function tomGetCake(bot, job) {
  job.stage = "cake_stall";
  if (Skills.level("thieving") < 5) {
    bot.log(`${TOM_Q}: the Prince wants a cake; none banked and Thieving is below 5 for the Ardougne stall`);
    return "abort_missing_items";
  }
  if (!isWithinTile(CAKE_STALL.stand, 8)) {
    await tomWalk(bot, job, CAKE_STALL.stand, 2, "the Baker's stall in Ardougne");
    return "in_progress";
  }
  const bread = findQuestItem(2309); // the stall gives bread too; chocolate slices count as cake
  if (invFree() < 2) {
    if (bread)
      await interactAny(bread, ["Drop"]);
    else
      await ardMakeRoom(bot, 2, BANKS_2004.ardougneSouth.tile, tomKeep());
    return "in_progress";
  }
  const res = await bot.stockFromStall(bot.stallFoodCount() + 1);
  if (!tomHasAny(TOM_CAKES) && questNoteFailure(bot, job.data, "cake stall", `${TOM_Q}: cake stall (${res})`) > 12)
    return "abort_not_ready";
  return "in_progress";
}

function tomFirstHeld(ids) {
  return ids.map((id) => findQuestItem(id)).find(Boolean) ?? null;
}

// The fallback when the varps are missing: which tier the last talk showed, and whether it asked anything new.
function tomReadTalk(job, S, res) {
  const said = [...res.texts, ...res.optionsPicked].join(" ").toLowerCase().replace(/[|\s]+/g, " ");
  const tier = S.prompts.filter(([, re]) => re.test(said)).map(([t]) => t).pop();
  if (tier)
    job.data.tier = Math.max(job.data.tier ?? 0, tier);
  const answered = res.optionsPicked.some((o) => S.answers.some((re) => re.test(String(o).trim())));
  const finished = /more interesting person than i first took you for|more poetry in your soul|growing quite fond of you/.test(said);
  job.data.fell = !answered && !finished && !/willing to give you a chance/.test(said);
  job.data.fells = job.data.fell ? (job.data.fells ?? 0) + 1 : 0;
}

// Advisor Ghrim's hint names the tier: 0 talk, 1 flowers and a dance, 2 bows or cake, 3 the ring.
async function tomAskGhrim(bot, job, F) {
  job.stage = "ask_ghrim";
  const res = await tomTalk(bot, job, TOM_GHRIM, [/^how am i supposed to get the prince(?:ss)? to marry me\?$/i], F);
  if (typeof res === "string" || !res)
    return res ?? "in_progress";
  const said = res.texts.join(" ").toLowerCase();
  const asked = res.optionsPicked.join(" ").toLowerCase();
  if (/\bprincess\b/.test(asked))
    job.data.spouse = "astrid";
  else if (/\bprince\b/.test(asked))
    job.data.spouse = "brand";
  const tier = /good way to start/.test(said) ? 0 : /gift of flowers/.test(said) ? 1 : /collects bows|sweet tooth/.test(said) ? 2 : /engagement ring/.test(said) ? 3 : null;
  if (tier !== null) {
    job.data.tier = tier;
    job.data.fells = 0;
  }
  return "in_progress";
}

// Flowers come from the Flower Girl, 15 coins each.
async function tomBuyFlowers(bot, job, F) {
  job.stage = "buy_flowers";
  if (invCountById(TOM_COINS) < 15)
    return "abort_missing_items";
  if (invFree() === 0)
    return "in_progress";
  const res = await tomTalk(bot, job, TOM_FLOWER_GIRL, [/^yes, please\.?$/i], F);
  return typeof res === "string" ? res : "in_progress";
}

async function tomCourt(bot, job, F) {
  const S = TOM_SPOUSES[F.spouse];
  const V = F.V;
  const outcome = (r) => (typeof r === "string" ? r : "in_progress");
  if (V) {
    const tier = Math.floor(V.affection / 10);
    const asked = V.asked[Math.min(2, Math.max(0, tier - 1))];
    job.stage = `court_${V.affection}`;
    if (tier === 1 && !V.gave1) {
      if (!tomHasAny(TOM_FLOWERS))
        return await tomBuyFlowers(bot, job, F);
      return outcome(await tomGive(bot, job, S, TOM_FLOWERS, "flowers", F));
    }
    if (tier === 1 && !V.emote1)
      return outcome(await tomEmote(bot, job, S, S.firstEmote, S.firstEmote === TOM_DANCE ? "a dance" : "a cheer", F));
    if (tier === 2 && !V.gave2) {
      if (!tomHasAny(S.gift))
        return "in_progress"; // the loadout fetches it
      return outcome(await tomGive(bot, job, S, S.gift, S.giftLabel, F));
    }
    if (tier === 3 && asked.every(Boolean) && !V.emote3)
      return outcome(await tomEmote(bot, job, S, TOM_BLOW_KISS, "a blown kiss", F));
    if (tier === 3 && asked.every(Boolean))
      return tomHasAny(TOM_RINGS) ? outcome(await tomGive(bot, job, S, TOM_RINGS, "the ring", F)) : "in_progress";
    const res = await tomTalk(bot, job, S, S.answers, F);
    return outcome(res);
  }

  // Without the varps: talk until a talk asks nothing new, then do everything the tier wants.
  if (job.data.tier === undefined || (job.data.fells ?? 0) >= 4)
    return await tomAskGhrim(bot, job, F);
  const tier = job.data.tier;
  job.stage = `court_tier_${tier}_${job.data.fells ?? 0}`;
  if (job.data.fell && tier >= 1) {
    if (tier === 1) {
      if (!job.data.gaveFlowers) {
        if (!tomHasAny(TOM_FLOWERS))
          return await tomBuyFlowers(bot, job, F);
        const res = await tomGive(bot, job, S, TOM_FLOWERS, "flowers", F);
        if (res && typeof res !== "string")
          job.data.gaveFlowers = true; // taken, or "already given": either way done
        return outcome(res);
      }
      const res = await tomEmote(bot, job, S, S.firstEmote, "the first emote", F);
      if (res && typeof res !== "string")
        Object.assign(job.data, { fell: false, gaveFlowers: false });
      return outcome(res);
    }
    if (tier === 2) {
      if (!tomHasAny(S.gift))
        return "in_progress";
      const res = await tomGive(bot, job, S, S.gift, S.giftLabel, F);
      if (res && typeof res !== "string")
        Object.assign(job.data, { fell: false, gave2: ardSaid(res, /thank you! it's lovely|already given me one/i) || job.data.gave2 });
      return outcome(res);
    }
    if (!job.data.kissed) {
      const res = await tomEmote(bot, job, S, TOM_BLOW_KISS, "a blown kiss", F);
      if (res && typeof res !== "string")
        job.data.kissed = true;
      return outcome(res);
    }
    const res = tomHasAny(TOM_RINGS) ? await tomGive(bot, job, S, TOM_RINGS, "the ring", F) : null;
    if (res && typeof res !== "string")
      Object.assign(job.data, { fell: false, kissed: false });
    return outcome(res);
  }
  const res = await tomTalk(bot, job, S, S.answers, F);
  if (res && typeof res !== "string")
    tomReadTalk(job, S, res);
  return outcome(res);
}

// ---- The people's support ----
function tomApprovalMethod(bot) {
  const hasTool = (levels, skill) => {
    const ids = Object.keys(levels).map(Number).filter((id) => Skills.level(skill) >= levels[id]);
    return tomHasAny(ids) || tomWorn(ids) || tomBankedAny(bot, ids);
  };
  if (Skills.level("mining") >= 30 && hasTool(TOM_PICKAXE_LEVEL, "mining"))
    return "coal";
  if (Skills.level("woodcutting") >= 45 && hasTool(TOM_AXE_LEVEL, "woodcutting"))
    return "maple";
  return "flowers";
}

async function tomGather(bot, job, F, anchor, ids, op, label) {
  const there = await tomTravel(bot, job, anchor, 4, label, F);
  if (there !== true)
    return typeof there === "string" ? there : "in_progress";
  if (invFree() === 0) // the skill scripts want one free slot, though nothing is kept; step() makes room
    return "in_progress";
  const spot = Locs.query().where((l) => !!l && ids.includes(l.id)).withinOf(anchor, 8).nearest();
  if (!spot) {
    bot.status = `${TOM_Q}: waiting for ${label}`;
    await Execution.delayTicks(3);
    return "in_progress";
  }
  const before = F.V?.approval ?? -1;
  bot.status = `${TOM_Q}: helping at ${label}`;
  if (!await interactAny(spot, [op])) {
    questNoteFailure(bot, job.data, label, `${TOM_Q}: ${label}`);
    return "in_progress";
  }
  const gone = () => !Locs.query().where((l) => l.id === spot.id).withinOf(spot.tile(), 0).exists();
  await Execution.delayUntil(() => ChatDialog.isOpen() || gone() || (before >= 0 && (tomVars(0)?.approval ?? before) > before), 12000);
  job.data.gathers = (job.data.gathers ?? 0) + 1;
  if (ChatDialog.isOpen())
    await ardReadDialog(bot, job, [], { label });
  return "in_progress";
}

async function tomEarnSupport(bot, job, F) {
  const method = tomApprovalMethod(bot);
  job.stage = `support_${method}_${F.V?.approval ?? job.data.gathers ?? 0}`;
  if (method === "coal")
    return await tomGather(bot, job, F, TOM_COAL, TOM_COAL_IDS, "Mine", "the coal rocks");
  if (method === "maple")
    return await tomGather(bot, job, F, TOM_MAPLES, TOM_MAPLE_IDS, "Chop down", "the maple trees");
  // One flower in two raises the approval; the rest are dropped.
  const extra = tomFirstHeld(TOM_FLOWERS);
  if (extra && invFree() < 4) {
    await interactAny(extra, ["Drop"]);
    return "in_progress";
  }
  return await tomBuyFlowers(bot, job, F);
}

// ---- What the pack must hold for the rest of the quest ----
function tomNeeds(bot, job, F) {
  const need = [];
  const stage = F.stage;
  const V = F.V;
  const tier = V ? Math.floor(V.affection / 10) : (job.data.tier ?? 0);
  if (stage < 90 && !tomHas(TOM_PEN)) {
    if (!tomHas(TOM_NIB))
      need.push({ id: TOM_IRON_BAR, qty: 1 });
    need.push({ id: TOM_LOGS[0], qty: 1, anyOf: TOM_LOGS });
  }
  if (!F.married) {
    need.push({ id: TOM_RINGS[0], qty: 1, anyOf: TOM_RINGS });
    const spouse = F.spouse ?? job.data.spouse ?? "astrid"; // until known: the bow, which the catalogue asks for anyway
    const gift = TOM_SPOUSES[spouse].gift;
    // Without the varps a given gift cannot be seen, so after the first trip it is only taken along when there is one.
    const giftDue = V ? tier <= 2 && !V.gave2 : !job.data.gave2 && (stage < 90 || tomHasAny(gift) || tomBankedAny(bot, gift));
    if (giftDue && (spouse === "astrid" || tomHasAny(gift) || tomBankedAny(bot, gift)))
      need.push({ id: gift[0], qty: 1, anyOf: gift });
    if (tier <= 1 && !(V?.gave1) && !tomHasAny(TOM_FLOWERS))
      need.push({ id: TOM_COINS, qty: 30 });
  }
  if (!F.supported) {
    const method = tomApprovalMethod(bot);
    const usable = (levels, skill) => Object.keys(levels).map(Number).filter((id) => Skills.level(skill) >= levels[id]);
    if (method === "coal" && !tomWorn(TOM_PICKAXES))
      need.push({ id: 1265, qty: 1, anyOf: usable(TOM_PICKAXE_LEVEL, "mining") });
    else if (method === "maple" && !tomWorn(TOM_AXES))
      need.push({ id: 1351, qty: 1, anyOf: usable(TOM_AXE_LEVEL, "woodcutting") });
    else if (method === "flowers") {
      const left = V ? Math.max(0, TOM_APPROVAL_GOAL - V.approval) : 64;
      need.push({ id: TOM_COINS, qty: Math.max(15, Math.min(invCountById(TOM_COINS) + (bot.cachedBankOnly.get(TOM_COINS) ?? 0), 30 * left + 30)) });
    }
  }
  // Quest items that went into the bank: Sigrid makes no second treaty while one is banked.
  const wanted = stage === 70 ? [TOM_TREATY] : stage === 80 ? [TOM_NIB, TOM_PEN] : stage >= 50 && stage <= 60 ? [TOM_GOOD, TOM_AWFUL] : [];
  for (const id of wanted)
    if (!tomHas(id) && tomBanked(bot, id))
      need.push({ id, qty: 1 });
  // Coins are merged: the biggest ask wins.
  const coins = need.filter((r) => r.id === TOM_COINS).reduce((max, r) => Math.max(max, r.qty), 0);
  return [...need.filter((r) => r.id !== TOM_COINS), ...(coins ? [{ id: TOM_COINS, qty: coins }] : [])];
}

const tomHeld = (req) => (req.anyOf ?? [req.id]).reduce((sum, id) => sum + invCountById(id), 0) >= req.qty;

// ---- The peace ----
async function tomPeace(bot, job, F) {
  const outcome = (r) => (typeof r === "string" ? r : "in_progress");
  switch (F.stage) {
    case 0: {
      job.stage = "start_vargas";
      const res = await tomTalk(bot, job, TOM_KING, [/^if i may be so bold/i], F);
      if (res && typeof res !== "string") {
        if (ardSaid(res, /convince my daughter/i))
          job.data.spouse = "astrid";
        else if (ardSaid(res, /convince my son/i))
          job.data.spouse = "brand";
      }
      return outcome(res);
    }
    case 10:
    case 30:
      job.stage = `sigrid_${F.stage}`;
      return outcome(await tomTalk(bot, job, TOM_SIGRID, [], F));
    case 20:
      job.stage = "vargas_20";
      return outcome(await tomTalk(bot, job, TOM_KING, [], F));
    case 40:
      job.stage = "brand_anthem";
      return outcome(await tomTalk(bot, job, TOM_SPOUSES.brand, [], F));
    case 50:
    case 60:
      if (F.stage === 60 && tomHas(TOM_GOOD)) {
        job.stage = "sigrid_anthem";
        return outcome(await tomTalk(bot, job, TOM_SIGRID, [], F));
      }
      if (!tomHas(TOM_AWFUL)) {
        job.stage = "brand_another_anthem"; // he made many, many more
        return outcome(await tomTalk(bot, job, TOM_SPOUSES.brand, [], F));
      }
      job.stage = "ghrim_anthem";
      return outcome(await tomTalk(bot, job, TOM_GHRIM, [/^what am i meant to be doing again\?$/i], F));
    case 70:
      // Without the treaty she makes another ("I'm afraid I lost it").
      job.stage = tomHas(TOM_TREATY) ? "vargas_treaty" : "sigrid_treaty_again";
      return outcome(await tomTalk(bot, job, tomHas(TOM_TREATY) ? TOM_KING : TOM_SIGRID, [], F));
    case 80: {
      if (tomHas(TOM_PEN)) {
        job.stage = "vargas_pen";
        return outcome(await tomTalk(bot, job, TOM_KING, [], F));
      }
      if (tomHas(TOM_NIB)) {
        job.stage = "make_pen"; // the log is used on the nib, not the other way round
        const log = TOM_LOGS.map((id) => findQuestItem(id)).find(Boolean);
        const nib = findQuestItem(TOM_NIB);
        if (!log || !nib)
          return "in_progress";
        await log.useOn(nib);
        if (!await Execution.delayUntil(() => tomHas(TOM_PEN), 5000))
          questNoteFailure(bot, job.data, "giant pen", `${TOM_Q}: giant pen`);
        return "in_progress";
      }
      job.stage = "derrik_nib";
      if (!tomHas(TOM_IRON_BAR))
        return "in_progress";
      return outcome(await tomTalk(bot, job, TOM_DERRIK, [/^i have a slightly strange request/i], F));
    }
    default:
      return "in_progress";
  }
}

// ---- Ways off the islands, for a restart after the quest or a quest that gave up ----
async function tomLeaveIslands(bot, job) {
  const here = localTile();
  if (!tomOnIslands(here))
    return true;
  if (ChatDialog.canContinue())
    await ardReadDialog(bot, job, [], { label: TOM_Q });
  else if (tomUpstairs(here))
    await tomGoDown(bot, job, here);
  else
    await tomSail(bot, job, false, { spouse: null, married: true, V: null });
  return !tomOnIslands(localTile());
}

export const THRONE_QUEST = {
  aioId: "throne",
  name: TOM_Q,
  allowCrossWwm: false,
  side: "west",
  isCommitted: (t) => tomOnIslands(t),
  leaveAfterwards: true, // the walker knows no ship off the islands

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("throne");
    if (isQuestComplete(status))
      return "complete";
    // The longship's window stays up for six ticks and closes by itself.
    if (Date.now() - (job.data.sailAt ?? 0) < 12000 && questMainModal() !== -1) {
      await Execution.delayTicks(2);
      return "in_progress";
    }
    if (questMainModal() !== -1)
      questCloseWindow(bot);
    if (ChatDialog.isOpen()) {
      const spouse = TOM_SPOUSES[job.data.spouse ?? ""];
      await ardReadDialog(bot, job, [...(spouse?.answers ?? []), /^what am i meant to be doing again\?$/i, /^yes$/i], { label: TOM_Q });
      if (ChatDialog.options().length > 0) { // a menu none of our answers fits, left by a restart
        questCloseWindow(bot);
        await Execution.delayTicks(2);
      }
      return "in_progress";
    }

    const started = status !== "not_started";
    const J = tomJournal(job, started);
    if (!J.read) {
      job.stage = "read_journal";
      job.journalDirty = true;
      await Execution.delayTicks(3);
      return "in_progress";
    }
    const V = started ? tomVars(J.stage) : null;
    const stage = Math.max(J.stage, V?.stage ?? 0);
    if (J.spouse)
      job.data.spouse = J.spouse; // the journal outranks the sailors' greeting
    const spouse = job.data.spouse ?? null;
    const married = V ? V.affection >= 40 : J.married;
    const supported = V ? V.approval >= TOM_APPROVAL_GOAL : stage >= 90 && !J.needSupport;
    const F = { stage, spouse, married, supported, V };
    const here = localTile();
    const onIsles = tomOnIslands(here);

    // A full pack on the islands: spare flowers go first, else a trip to the bank, where the loadout makes room.
    if (onIsles && invFree() === 0) {
      const spare = tomFirstHeld(TOM_FLOWERS);
      const flowerDone = married || V?.gave1 || (spouse && (job.data.tier ?? 0) >= 2);
      if (spare && (flowerDone || TOM_FLOWERS.reduce((n, id) => n + invCountById(id), 0) > 1)) {
        await interactAny(spare, ["Drop"]);
        return "in_progress";
      }
      job.stage = "full_pack";
      const res = await tomTravel(bot, job, TOM_BANK, 6, "the bank in Seers' Village", F);
      return typeof res === "string" ? res : "in_progress";
    }

    const need = tomNeeds(bot, job, F);
    if (!onIsles) {
      // Everything for the islands is packed here, in one trip where possible.
      if (tomWantsCake(bot, job, F))
        return await tomGetCake(bot, job);
      if (!need.every(tomHeld) || invFree() < 6) {
        job.stage = "kit";
        const res = await ensureQuestLoadout(bot, { required: need, optionalFood: 0, bankTile: TOM_BANK, keepIds: tomKeep() });
        if (res === "missing_items") {
          bot.log(`${TOM_Q}: missing ${need.filter((r) => !tomHeld(r)).map((r) => r.id).join(", ")}`);
          return "abort_missing_items";
        }
        if (res !== "ready" || (invFree() < 6 && !await ardMakeRoom(bot, 6, TOM_BANK, tomKeep())))
          return "in_progress";
      }
    } else if (need.some((r) => !tomHeld(r) && (r.id !== TOM_COINS || invCountById(TOM_COINS) < 15)) || tomWantsCake(bot, job, F)) {
      // Lost, banked or not yet bought: back to the mainland for it. Coins only count once too few for a flower.
      job.stage = "back_for_items";
      const res = await tomTravel(bot, job, TOM_BANK, 6, "the bank in Seers' Village", F);
      return typeof res === "string" ? res : "in_progress";
    }

    if (stage < 90)
      return await tomPeace(bot, job, F);
    if (!spouse)
      return await tomAskGhrim(bot, job, F); // the option he offers names the Princess or the Prince
    if (!married)
      return await tomCourt(bot, job, F);
    if (!supported)
      return await tomEarnSupport(bot, job, F);
    job.stage = "regent";
    const res = await tomTalk(bot, job, TOM_KING, [], F);
    return typeof res === "string" ? res : "in_progress";
  },

  async onFinish(bot, job) {
    for (let i = 0; i < 16 && tomOnIslands(localTile()); i++) {
      if (await tomLeaveIslands(bot, job))
        break;
    }
  }
};
