// src/quests/shilo.js: Shilo Village — 2 QP, 3,875 Crafting XP (x10 on the server), the Shilo Village bank, furnace and cart
// Written from the 289 server scripts (quest_zombiequeen, area_karamja trufitus and junglestore) and the maps of regions
// 43_46, 43_48, 44_46, 45_46, 45_48, 43_146, 45_145, 45_146 and 45_148; not yet run against a server. AIOQuester's
// shilo def gave the order of the work (its claim that Jiminua sells a spade, chisel, hammer and bar is wrong in 289).
import { ChatDialog, Equipment, Execution, GroundItems, Inventory, Locs, Npcs, Skills, Tile } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isKaramjaTile, isWithinTile, localTile, safeDepositAllExcept, walkNear } from "../core/abiHelpers.js";
import { COINS_ID, FOOD_SET, lcName } from "../data/items.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { ensureQuestLoadout, findQuestItem, questCloseWindow, questFightAndLoot, questFitForFight, questMainModal, questNoteFailure, questPrepCombatAtBank, questProgress, questSetProgress, questWalkedTo } from "./helpers.js";

// Karamja has no bank until this quest opens Shilo's: everything is packed at Ardougne South, by the Brimhaven ship.
const SV_BANK = BANKS_2004.ardougneSouth.tile;
// After a death the bot stands in Lumbridge, east of the mountain: any bank there will do, the ship leaves from Port Sarim.
const svBank = (bot) => bot.canTravelTo(SV_BANK) ? SV_BANK : (bot.resolveNearestBank(true)?.tile ?? SV_BANK);
const SV_FARE = 60; // the ship there and the ship back

// ---- Items (quest_zombiequeen.obj and the obj pack) ----
const SV_SPADE = 952;
const SV_ROPE = 954;
const SV_CHISEL = 1755;
const SV_HAMMER = 2347;
const SV_TINDERBOX = 590;
const SV_CANDLE = 36;
const SV_LIGHTS = [33, 32, 594]; // only a lit candle, lit black candle or lit torch works on the fissure
const SV_BRONZE_BAR = 2349;
const SV_WIRE = 1794;
const SV_BONES = 526;
const SV_BELT = 625;
const SV_TATTERED = 607; // tells of Bervirius; reading it opens his tomb
const SV_CRUMPLED = 608; // tells of the ward; reading it lets the beads be strung
const SV_ZADIMUS = 610;
const SV_SHARD = 604;
const SV_KEY = 605;
const SV_POMMEL = 623;
const SV_BONE_BEADS = 618;
const SV_DEAD_BEADS = 616;
const SV_CORPSE = 609;
const SV_KEEP = [
  COINS_ID, SV_SPADE, SV_ROPE, SV_CHISEL, SV_HAMMER, SV_TINDERBOX, SV_CANDLE, ...SV_LIGHTS, SV_BRONZE_BAR, SV_WIRE, SV_BONES,
  SV_BELT, SV_TATTERED, SV_CRUMPLED, SV_ZADIMUS, SV_SHARD, SV_KEY, SV_POMMEL, SV_BONE_BEADS, SV_DEAD_BEADS, SV_CORPSE
];

// ---- Npcs ----
const SV_NPC_MOSOL = 500;
const SV_NPC_TRUFITUS = 740;
const SV_NPC_NAZASTAROOL = [507, 508, 509]; // zombie, skeleton, ghost: each one's death summons the next

// ---- Locs ----
const SV_LOC_MOUND = [2217, 2218, 2219]; // mound of earth, the fissure, the fissure with our rope (each lasts 50 ticks)
const SV_LOC_CAVE_IN = 2220;
const SV_LOC_LOOSE_ROCKS = 2222;
const SV_LOC_SACKS = 2223;
const SV_LOC_GALLOWS = 2224;
const SV_LOC_WATERFALL = 2225;
const SV_LOC_CAIRN_ROCKS = 2234;
const SV_LOC_BERV_DOLMEN = 2235;
const SV_LOC_HANDHOLDS = 2236;
const SV_LOC_PALMS = 2237;
const SV_LOC_DOORS_OPEN = [2238, 2239];
const SV_LOC_DOORS_SHUT = [2240, 2241];
const SV_LOC_TOMB_EXIT = [2242, 2243];
const SV_LOC_TOMB_DOOR = [2246, 2247, 2248, 2249, 2250];
const SV_LOC_GATE = [2255, 2256];
const SV_LOC_RASH_ROCKS = 2257;
const SV_LOC_RASH_DOLMEN = 2258;
const SV_LOC_ANVIL = 2783;

// ---- Tiles ----
const SV_MOSOL = new Tile(2883, 2951, 0);
const SV_TRUFITUS = new Tile(2809, 3086, 0);
const SV_SACRED = new Tile(2796, 3088, 0); // the burial works anywhere in 2794-2798 x 3087-3090
const SV_ANVIL = new Tile(2790, 3102, 0);
const SV_MOUND = new Tile(2921, 2998, 0);
const SV_NORTH_CAVE_IN = new Tile(2887, 9374, 0);
const SV_SOUTH_CAVE_IN = new Tile(2887, 9283, 0);
const SV_LOOSE_ROCKS = new Tile(2886, 9317, 0);
const SV_SACKS = new Tile(2938, 9285, 0);
const SV_GALLOWS = new Tile(2933, 9325, 0);
const SV_WATERFALL = new Tile(2939, 9349, 0);
const SV_CAIRN_ROCKS = new Tile(2762, 2989, 0);
const SV_BERV_DOLMEN = new Tile(2765, 9364, 0);
const SV_HANDHOLDS = new Tile(2764, 9376, 0);
const SV_PALMS = new Tile(2914, 3092, 0);
const SV_DOORS = new Tile(2915, 3090, 0);
const SV_TOMB_EXIT = new Tile(2928, 9526, 0);
const SV_GATE_NORTH = new Tile(2929, 9518, 0);
const SV_GATE_SOUTH = new Tile(2929, 9515, 0);
const SV_ROCKS_BOTTOM = new Tile(2928, 9511, 0);
const SV_TOMB_DOOR_OUT = new Tile(2892, 9479, 0);
const SV_TOMB_DOOR_IN = new Tile(2892, 9482, 0);
const SV_RASH_DOLMEN = new Tile(2891, 9487, 0);
const SV_CORPSE_TILE = new Tile(2893, 9487, 0);

// ---- Journal (zombiequeen_journal.rs2). 1-2, 7-9 (until the Bervirius dolmen), 10-11 and 12-14 each print one block. ----
const SV_STAGES = [
  [15, /quest complete!/],
  [12, /i've placed three bones in each of the recesses/],
  [10, /i made a bone key from the bone shard/],
  [9, /i searched the dolmen in bervirius tomb/],
  [7, /i climbed down the rope into some sort of underground cavern/],
  [6, /i attached a rope to the start of the fissure/],
  [5, /i illuminated the fissure/],
  [4, /used a spade to excavate the mound of earth/],
  [3, /i've found a mound of earth in the jungle/],
  [1, /i need to find the location of/]
];

function svFlags(job) {
  const f = String(job.journalText ?? "").toLowerCase().replace(/@\w{3}@/g, "").replace(/[|\s]+/g, " ");
  return {
    readTattered: f.includes("i've read the tattered scroll") || !!job.data.readTattered,
    readCrumpled: f.includes("i read the crumpled scroll") || !!job.data.readCrumpled,
    foundDoor: f.includes("the lock is made out of bone") || !!job.data.foundDoor,
    bonesPlaced: Math.max(job.data.bonesPlaced ?? 0, f.includes("i've placed two bones") ? 2 : (f.includes("i've placed one bone") ? 1 : 0))
  };
}

// ---- Areas ----
const svBox = (x1, x2, z1, z2) => (t) => !!t && t.x >= x1 && t.x <= x2 && t.z >= z1 && t.z <= z2 && (t.level ?? 0) === 0;
const svInNorthCaves = svBox(2880, 2943, 9344, 9407);
const svInSouthCaves = svBox(2880, 2943, 9280, 9343);
const svInBervirius = svBox(2752, 2815, 9344, 9407);
const svInTomb = svBox(2880, 2943, 9472, 9535);
const svInTombEntry = (t) => svInTomb(t) && t.z >= 9516;
const svInTombLedge = (t) => svInTomb(t) && t.z >= 9512 && t.z <= 9515;
const svInDolmenRoom = svBox(2886, 2898, 9481, 9492);
const svOnSacred = svBox(2794, 2798, 3087, 3090);

function svArea(t = localTile()) {
  if (!t)
    return "unknown";
  if (svInNorthCaves(t))
    return "north";
  if (svInSouthCaves(t))
    return "south";
  if (svInBervirius(t))
    return "bervirius";
  if (svInTombEntry(t))
    return "entry";
  if (svInTombLedge(t))
    return "ledge";
  if (svInTomb(t))
    return "inner";
  return isKaramjaTile(t) ? "karamja" : "mainland";
}

const svHas = (id) => invCountById(id) > 0;
const svHasAny = (ids) => ids.some((id) => svHas(id));
const svBanked = (bot, id) => (bot.cachedBankOnly.get(id) ?? 0) > 0;
const svWorn = (id) => Equipment.items().some((i) => !!i && i.id === id);
const svOwns = (bot, id) => svHas(id) || svBanked(bot, id) || svWorn(id);
const svBeadsOwned = (bot) => svOwns(bot, SV_DEAD_BEADS);
const svKeyOrShard = (bot) => svOwns(bot, SV_KEY) || svOwns(bot, SV_SHARD) || svOwns(bot, SV_ZADIMUS);

// Every answer this quest gives; anything else (Mosol's "What danger is there around here?" calls up the undead, the
// drop confirmations destroy quest items) is never picked: the shared driver guesses on a menu it has seen three times.
const SV_SAFE = [
  /^yes, i'm sure and i'll take the wampum belt to trufitus\./i, /^i'll go to see the shaman\./i, /^what can we do\?/i,
  /^rashiliyia\? who is she\?/i, /^why do i need to run\?/i,
  /^yes, i will seriously look for ah za rhoon/i, /^i am going to search for ah za rhoon!/i, /^why was it called ah za rhoon\?/i,
  /^mosol rei said something about a legend\?/i,
  /^yes, i'll give it a go!/i, /^yes, i may find something else on the corpse\./i, /^yes please\.$/i,
  /^yes, i'll follow the path\./i, /^yes, i'll wriggle through\./i, /^yes please, i can think of nothing nicer!/i
];
const SV_LOOSE_ROCKS_YES = /^yes, i'm quite sure\.$/i; // also the drop confirmation, so only offered at the loose rocks

// ---- Small actions ------------------------------------------------------------------------------------------------
async function svDialog(bot, matchers = [], label = "Shilo Village") {
  await Execution.delayUntil(() => ChatDialog.isOpen(), 2500);
  const texts = [];
  for (let page = 0; page < 60; page++) {
    if (bot.hasUrgentQmInterrupt())
      break;
    if (!ChatDialog.isOpen()) {
      await Execution.delayTicks(1);
      if (!ChatDialog.isOpen())
        break;
    }
    try {
      const said = ChatDialog.texts().join(" ");
      if (said && texts.at(-1) !== said) {
        texts.push(said);
        bot.noteObservedProgress(`dialogue:${said}`);
      }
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
    let chosen = null;
    for (const re of [...matchers, ...SV_SAFE]) {
      chosen = options.find((o) => re.test(String(o ?? "").trim()));
      if (chosen)
        break;
    }
    if (!chosen) {
      bot.log(`${label}: no safe answer in [${options.join(" | ")}] - stepping away`);
      const t = localTile();
      if (t)
        await walkNear(new Tile(t.x, t.z + 1, t.level ?? 0), 0, false);
      break;
    }
    await ChatDialog.chooseOption(chosen);
    texts.push(chosen);
    await Execution.delayTicks(2);
  }
  return texts.join(" ").toLowerCase();
}

async function svTalk(bot, job, npcId, tile, matchers, label, { itemId = null, radius = 12 } = {}) {
  const npc = Npcs.query().where((n) => !!n && n.id === npcId).withinOf(tile, radius).nearest();
  const item = itemId === null ? null : findQuestItem(itemId);
  if (!npc || (itemId !== null && !item)) {
    if (!isWithinTile(tile, 3))
      await walkNear(tile, 2, false);
    else
      questNoteFailure(bot, job.data, `npc${npcId}`, `Shilo Village: ${label}`);
    return null;
  }
  bot.status = `Shilo Village: ${item ? `showing ${item.name} to` : "talking to"} ${label}`;
  if (item)
    await item.useOn(npc);
  else if (!await interactAny(npc, ["Talk-to"]))
    return null;
  if (!await Execution.delayUntil(() => ChatDialog.isOpen(), 9000))
    return "";
  job.journalDirty = true;
  return await svDialog(bot, matchers, label);
}

// Clicks a loc beside `stand` (or uses `itemId` on it) until `done`, reading whatever chat it opens.
async function svLoc(bot, job, { ids, stand, op = null, itemId = null, label, done, matchers = [], radius = 1, tolerance = 6, waitMs = 9000 }) {
  if (done())
    return true;
  if (!isWithinTile(stand, radius)) {
    bot.status = `Shilo Village: walking to ${label}`;
    await walkNear(stand, Math.max(0, radius - 1), false);
    if (!questWalkedTo(bot, job.data, stand, radius + 2, label))
      return false;
  }
  const idList = Array.isArray(ids) ? ids : [ids];
  // By x and z only: some locs stand on a bridge tile one level up (the chasm rock) and are clicked from below.
  const loc = Locs.query().where((l) => {
    const t = l?.tile();
    return !!t && idList.includes(l.id) && Math.max(Math.abs(t.x - stand.x), Math.abs(t.z - stand.z)) <= tolerance;
  }).nearest();
  const item = itemId === null ? null : findQuestItem(itemId);
  if (!loc || (itemId !== null && !item)) {
    questNoteFailure(bot, job.data, `loc${idList[0]}`, `Shilo Village: ${label}`);
    return false;
  }
  bot.status = `Shilo Village: ${label}`;
  if (item)
    await item.useOn(loc);
  else if (!await interactAny(loc, [op]))
    return false;
  await Execution.delayUntil(() => done() || ChatDialog.isOpen(), waitMs);
  for (let i = 0; i < 3 && ChatDialog.isOpen() && !done(); i++) {
    await svDialog(bot, matchers, label);
    await Execution.delayUntil(() => done() || ChatDialog.isOpen(), 4000);
  }
  job.journalDirty = true;
  return done();
}

async function svCombine(bot, job, useId, ontoId, outId, label) {
  const a = findQuestItem(useId);
  const b = findQuestItem(ontoId);
  if (!a || !b)
    return "";
  bot.status = `Shilo Village: ${label}`;
  await a.useOn(b);
  await Execution.delayUntil(() => svHas(outId) || ChatDialog.isOpen(), 5000);
  const said = ChatDialog.isOpen() ? await svDialog(bot, [], label) : "";
  await Execution.delayUntil(() => svHas(outId), 2000);
  job.journalDirty = true;
  return said;
}

const svFood = () => Inventory.items().find((i) => !!i && FOOD_SET.has(lcName(i.name))) ?? null;
const svFoodCount = () => Inventory.items().filter((i) => !!i && FOOD_SET.has(lcName(i.name))).length;

async function svEat(bot, frac) {
  if (ChatDialog.isOpen() || Skills.hpFraction() >= frac)
    return false;
  const food = svFood();
  if (!food)
    return false;
  bot.status = `Shilo Village: eating ${food.name}`;
  await interactAny(food, ["Eat"]);
  await Execution.delayTicks(3);
  return true;
}

// A find that a full pack cannot take falls to the floor and is lost, and its spot gives no second one while it lies there.
async function svRoom(bot, slots) {
  if (invFree() >= slots)
    return true;
  const food = svFood();
  if (food) {
    await interactAny(food, ["Eat"]);
    await Execution.delayTicks(2);
    return invFree() >= slots;
  }
  if (svArea() === "mainland") {
    if (!isWithinTile(svBank(bot), 6)) {
      await bot.safeWalkNear(svBank(bot), 2, "the bank");
      return false;
    }
    if (await bot.openBankReady()) {
      const keep = new Set(["Coins"]);
      for (const i of Inventory.items())
        if (i && (SV_KEEP.includes(i.id) || FOOD_SET.has(lcName(i.name))))
          keep.add(i.name);
      await safeDepositAllExcept([...keep]);
      await bot.closeBankAndSync();
    }
    return invFree() >= slots;
  }
  bot.log(`Shilo Village: full pack (${invFree()}/${slots} free) and nothing to drop`);
  return false;
}

// ---- Getting about: Karamja, the caves, Bervirius' tomb, Rashiliyia's tomb -------------------------------------------
async function svLeaveNorthCaves(bot, job) {
  if (Skills.hpFraction() < 0.6 && await svEat(bot, 0.9))
    return false; // a slip on the path costs 30% of the hitpoints
  return await svLoc(bot, job, { ids: SV_LOC_WATERFALL, stand: SV_WATERFALL, op: "Search", label: "the path behind the waterfall", radius: 2, tolerance: 5, done: () => !svInNorthCaves(localTile()) });
}

async function svCrossCaveIn(bot, job) {
  const north = svInNorthCaves(localTile());
  return await svLoc(bot, job, { ids: SV_LOC_CAVE_IN, stand: north ? SV_NORTH_CAVE_IN : SV_SOUTH_CAVE_IN, op: "Search", label: "the cave-in", radius: 1, tolerance: 3, done: () => svInNorthCaves(localTile()) !== north });
}

async function svLeaveBervirius(bot, job) {
  return await svLoc(bot, job, { ids: SV_LOC_HANDHOLDS, stand: SV_HANDHOLDS, op: "Climb", label: "the handholds out of Bervirius' tomb", radius: 1, tolerance: 3, done: () => !svInBervirius(localTile()) });
}

// Rashiliyia's tomb: the skeletal doors, the rocks, the ancient gate, then the exit (locked while the bone key is
// carried, so the key is used on it instead).
async function svLeaveTomb(bot, job) {
  const t = localTile();
  if (svInDolmenRoom(t))
    return await svLoc(bot, job, { ids: SV_LOC_TOMB_DOOR, stand: SV_TOMB_DOOR_IN, op: "Open", label: "the skeletal doors", radius: 2, tolerance: 4, done: () => !svInDolmenRoom(localTile()) });
  const area = svArea(t);
  if (area === "inner")
    return await svLoc(bot, job, { ids: SV_LOC_RASH_ROCKS, stand: SV_ROCKS_BOTTOM, op: "Climb", label: "the rocks up", radius: 2, tolerance: 3, waitMs: 12000, done: () => svArea() !== "inner" });
  if (area === "ledge")
    return await svLoc(bot, job, { ids: SV_LOC_GATE, stand: SV_GATE_SOUTH, op: "Open", label: "the ancient gate", radius: 1, tolerance: 3, done: () => svArea() === "entry" });
  if (area === "entry") {
    if (svHas(SV_KEY))
      return await svLoc(bot, job, { ids: SV_LOC_TOMB_EXIT, stand: SV_TOMB_EXIT, itemId: SV_KEY, label: "the tomb exit", tolerance: 3, done: () => !svInTomb(localTile()) });
    return await svLoc(bot, job, { ids: SV_LOC_TOMB_EXIT, stand: SV_TOMB_EXIT, op: "Open", label: "the tomb exit", tolerance: 3, done: () => !svInTomb(localTile()) });
  }
  return true;
}

// One step out of any underground pocket; true once on the surface (Karamja or the mainland).
async function svEscape(bot, job) {
  switch (svArea()) {
    case "north":
      await svLeaveNorthCaves(bot, job);
      return false;
    case "south":
      await svCrossCaveIn(bot, job);
      return false;
    case "bervirius":
      await svLeaveBervirius(bot, job);
      return false;
    case "entry":
    case "ledge":
    case "inner":
      await svLeaveTomb(bot, job);
      return false;
    case "unknown":
      await Execution.delayTicks(2);
      return false;
    default:
      return true;
  }
}

// To a spot on Karamja's surface: out of any pocket, over the sea with the fare back, then walk.
async function svGoKaramja(bot, job, tile, radius, label) {
  if (!await svEscape(bot, job))
    return false;
  if (isWithinTile(tile, radius))
    return true;
  if (svArea() === "mainland") {
    job.stage = "to_karamja";
    const res = await bot.stepTravelToKaramja(SV_FARE);
    if (res === "failed")
      job.data.noFare = true;
    return false;
  }
  bot.status = `Shilo Village: walking to ${label}`;
  await bot.safeWalkNear(tile, Math.min(2, radius), label);
  return isWithinTile(tile, radius);
}

// Back to the mainland bank, for anything the island cannot give.
async function svToBank(bot, job) {
  if (!await svEscape(bot, job))
    return false;
  if (svArea() === "karamja") {
    job.stage = "leave_karamja";
    await bot.leaveKaramjaIfNeeded(SV_BANK);
    return false;
  }
  return true;
}

async function svIntoCaves(bot, job) {
  if (svInNorthCaves(localTile()) || svInSouthCaves(localTile()))
    return true;
  if (!await svGoKaramja(bot, job, SV_MOUND, 2, "the mound of earth"))
    return false;
  // The mound turns into the roped fissure when searched from stage 6 on, and its search leads straight down.
  await svLoc(bot, job, { ids: SV_LOC_MOUND, stand: SV_MOUND, op: "Search", label: "the fissure", radius: 1, tolerance: 3, waitMs: 12000, done: () => svInNorthCaves(localTile()) });
  return false;
}

async function svIntoSouthCaves(bot, job) {
  if (svInSouthCaves(localTile()))
    return true;
  if (!svInNorthCaves(localTile())) {
    await svIntoCaves(bot, job);
    return false;
  }
  await svCrossCaveIn(bot, job);
  return false;
}

async function svIntoBervirius(bot, job) {
  if (svInBervirius(localTile()))
    return true;
  if (!await svGoKaramja(bot, job, SV_CAIRN_ROCKS, 1, "the rocks on Cairn Isle"))
    return false;
  if (Skills.hpFraction() < 0.5)
    await svEat(bot, 0.8);
  await svLoc(bot, job, { ids: SV_LOC_CAIRN_ROCKS, stand: SV_CAIRN_ROCKS, op: "Search", label: "the well stacked rocks", radius: 1, tolerance: 3, waitMs: 12000, done: () => svInBervirius(localTile()) });
  return false;
}

// The palm trees hide the carved doors again 50 ticks after they are searched.
async function svRevealDoors(bot, job) {
  const doors = () => Locs.query().where((l) => !!l && (SV_LOC_DOORS_SHUT.includes(l.id) || SV_LOC_DOORS_OPEN.includes(l.id))).withinOf(SV_DOORS, 4).nearest();
  if (doors())
    return true;
  if (!await svGoKaramja(bot, job, SV_PALMS, 1, "the palm trees north of Ah Za Rhoon"))
    return false;
  await svLoc(bot, job, { ids: SV_LOC_PALMS, stand: SV_PALMS, op: "Search", label: "the palm trees", radius: 1, tolerance: 4, waitMs: 6000, done: () => !!doors() });
  return !!doors();
}

async function svEnterTomb(bot, job) {
  if (!await svRevealDoors(bot, job))
    return;
  if (!isWithinTile(SV_DOORS, 1)) {
    await walkNear(SV_DOORS, 0, false);
    return;
  }
  const open = Locs.query().where((l) => !!l && SV_LOC_DOORS_OPEN.includes(l.id)).withinOf(SV_DOORS, 4).nearest();
  if (open) {
    await svLoc(bot, job, { ids: SV_LOC_DOORS_OPEN, stand: SV_DOORS, op: "Enter", label: "Rashiliyia's tomb", radius: 1, tolerance: 4, done: () => svInTomb(localTile()) });
    return;
  }
  // From stage 10 on the carved doors open for anyone; the bone key opens them the first time.
  if (svHas(SV_KEY) && !job.data.keyUsed) {
    const opened = await svLoc(bot, job, { ids: SV_LOC_DOORS_SHUT, stand: SV_DOORS, itemId: SV_KEY, label: "the carved doors (bone key)", radius: 1, tolerance: 4, waitMs: 5000, done: () => !!Locs.query().where((l) => !!l && SV_LOC_DOORS_OPEN.includes(l.id)).withinOf(SV_DOORS, 4).nearest() });
    if (opened)
      job.data.keyUsed = true;
    return;
  }
  await svLoc(bot, job, { ids: SV_LOC_DOORS_SHUT, stand: SV_DOORS, op: "Open", label: "the carved doors", radius: 1, tolerance: 4, waitMs: 5000, done: () => !!Locs.query().where((l) => !!l && SV_LOC_DOORS_OPEN.includes(l.id)).withinOf(SV_DOORS, 4).nearest() });
}

// Down to the skeletal doors: the gate (summons Rashiliyia without the beads worn), the rocks (refused without them).
async function svToTombDoors(bot, job) {
  const area = svArea();
  if (area === "inner")
    return true;
  if (!svWorn(SV_DEAD_BEADS)) {
    job.stage = "beads_not_worn";
    await svLeaveTomb(bot, job);
    return false;
  }
  if (area === "entry") {
    await svLoc(bot, job, { ids: SV_LOC_GATE, stand: SV_GATE_NORTH, op: "Open", label: "the ancient gate", radius: 1, tolerance: 3, done: () => svArea() !== "entry" });
    return false;
  }
  if (area === "ledge") {
    await svLoc(bot, job, { ids: SV_LOC_RASH_ROCKS, stand: SV_GATE_SOUTH, op: "Climb", label: "the rocks down", radius: 2, tolerance: 4, waitMs: 12000, done: () => svArea() === "inner" });
    return false;
  }
  await svEnterTomb(bot, job);
  return false;
}

// ---- The kit: everything the rest of the quest needs, packed before the crossing ------------------------------------
function svKit(bot, p, F) {
  const reqs = [];
  const light = svOwns(bot, SV_LIGHTS[0]) || SV_LIGHTS.some((id) => svOwns(bot, id));
  if (p <= 3)
    reqs.push({ id: SV_SPADE, qty: 1 });
  if (p <= 4) {
    if (light)
      reqs.push({ id: SV_LIGHTS[0], qty: 1, anyOf: SV_LIGHTS });
    else
      reqs.push({ id: SV_CANDLE, qty: 1 }, { id: SV_TINDERBOX, qty: 1 });
  }
  if (p <= 5)
    reqs.push({ id: SV_ROPE, qty: 1 });
  const beadsDone = svBeadsOwned(bot);
  if (p < 10 || !beadsDone)
    reqs.push({ id: SV_CHISEL, qty: 1 });
  if (!beadsDone && !svOwns(bot, SV_WIRE))
    reqs.push({ id: SV_BRONZE_BAR, qty: 1 }, { id: SV_HAMMER, qty: 1 });
  else if (!beadsDone)
    reqs.push({ id: SV_WIRE, qty: 1 });
  if (p < 12)
    reqs.push({ id: SV_BONES, qty: Math.max(1, 3 - F.bonesPlaced) });
  if (invCountById(COINS_ID) < SV_FARE)
    reqs.push({ id: COINS_ID, qty: 2 * SV_FARE });
  // The quest's own finds go along when they were banked earlier.
  for (const id of [SV_BELT, SV_TATTERED, SV_CRUMPLED, SV_ZADIMUS, SV_SHARD, SV_KEY, SV_POMMEL, SV_BONE_BEADS, SV_DEAD_BEADS, SV_CORPSE]) {
    if (svBanked(bot, id) && !svHas(id))
      reqs.push({ id, qty: 1 });
  }
  return reqs;
}

const svHeldReq = (r) => (r.anyOf ?? [r.id]).reduce((s, id) => s + invCountById(id), 0) + (r.anyOf ?? [r.id]).filter((id) => svWorn(id)).length >= (r.qty ?? 1);

// ---- The middle of the quest: scrolls, Zadimus, Bervirius, the door, the key and the beads --------------------------
// Every hit taken closes the open window or menu, so whoever is on us goes first.
async function svFightAttacker(bot) {
  const foe = Npcs.query().where((n) => n.targetsMe()).action("Attack").within(8).nearest();
  if (!foe)
    return false;
  const fight = await questFightAndLoot(bot, { npcNames: [foe.name], anchorTile: localTile(), radius: 8, minFoodHp: 0.5, retreatHp: 0.3, needs: "nothing", label: foe.name });
  return fight !== "retreat_low_hp" && fight !== "no_target";
}

export async function svReadScroll(bot, job, id) {
  const scroll = findQuestItem(id);
  if (!scroll || await svFightAttacker(bot))
    return;
  bot.status = `Shilo Village: reading ${scroll.name}`;
  const before = questMainModal();
  const openedBook = () => {
    const current = questMainModal();
    return current >= 0 && current !== before;
  };
  if (!await interactAny(scroll, ["Read"])) {
    questNoteFailure(bot, job.data, `scroll${id}`, bot.status);
    return;
  }
  job.journalDirty = true;
  await Execution.delayUntil(() => ChatDialog.isOpen() || openedBook(), 4000);
  const said = ChatDialog.isOpen() ? await svDialog(bot, [], "Scroll") : "";
  await Execution.delayTicks(2);
  const book = openedBook();
  if (book)
    questCloseWindow(bot);
  if (book || /yes please/.test(said)) {
    if (id === SV_TATTERED)
      job.data.readTattered = true;
    else
      job.data.readCrumpled = true;
  } else {
    questNoteFailure(bot, job.data, `scroll${id}`, bot.status);
  }
}

// In the south cave: the tattered scroll (loose rocks, a ceiling that may fall), the crumpled one (sacks), Zadimus (gallows).
async function svCaveFinds(bot, job, F) {
  const wantTattered = !F.readTattered && !svOwns(bot, SV_TATTERED);
  const wantCrumpled = !F.readCrumpled && !svOwns(bot, SV_CRUMPLED);
  const wantZadimus = !svKeyOrShard(bot);
  if (!wantTattered && !wantCrumpled && !wantZadimus)
    return false;
  if (!await svIntoSouthCaves(bot, job))
    return true;
  if (!await svRoom(bot, 1))
    return true;
  if (Skills.hpFraction() < 0.5)
    await svEat(bot, 0.8);
  if (await svFightAttacker(bot))
    return true;
  if (wantTattered) {
    job.stage = "tattered_scroll";
    await svLoc(bot, job, { ids: SV_LOC_LOOSE_ROCKS, stand: SV_LOOSE_ROCKS, op: "Search", label: "the loose rocks", matchers: [SV_LOOSE_ROCKS_YES], tolerance: 3, done: () => svHas(SV_TATTERED) });
    return true;
  }
  if (wantCrumpled) {
    job.stage = "crumpled_scroll";
    await svLoc(bot, job, { ids: SV_LOC_SACKS, stand: SV_SACKS, op: "Search", label: "the old sacks", tolerance: 3, done: () => svHas(SV_CRUMPLED) });
    return true;
  }
  job.stage = "zadimus";
  await svLoc(bot, job, { ids: SV_LOC_GALLOWS, stand: SV_GALLOWS, op: "Search", label: "the ancient gallows", tolerance: 3, done: () => svHas(SV_ZADIMUS) });
  return true;
}

async function svBuryZadimus(bot, job) {
  job.stage = "bury_zadimus";
  if (!svOnSacred(localTile())) {
    if (await svGoKaramja(bot, job, SV_SACRED, 1, "the sacred ground in Tai Bwo Wannai") && !svOnSacred(localTile()))
      await walkNear(SV_SACRED, 0, false);
    return;
  }
  if (!await svRoom(bot, 1))
    return;
  bot.status = "Shilo Village: burying Zadimus";
  await interactAny(findQuestItem(SV_ZADIMUS), ["Bury"]);
  for (let i = 0; i < 4 && !svHas(SV_SHARD); i++) {
    await Execution.delayUntil(() => ChatDialog.isOpen() || svHas(SV_SHARD), 6000);
    if (ChatDialog.isOpen())
      await svDialog(bot, [], "Zadimus");
  }
  job.journalDirty = true;
}

async function svBerviriusDolmen(bot, job, F) {
  job.stage = "bervirius_dolmen";
  if (!F.readTattered) {
    if (svHas(SV_TATTERED))
      await svReadScroll(bot, job, SV_TATTERED);
    return;
  }
  if (!await svIntoBervirius(bot, job))
    return;
  if (!await svRoom(bot, 3))
    return;
  // Searched once: the pommel (unless one is owned), the crystal and the notes, which mark the dolmen as read.
  if (!isWithinTile(SV_BERV_DOLMEN, 2)) {
    await walkNear(SV_BERV_DOLMEN, 1, false);
    return;
  }
  const dolmen = Locs.query().where((l) => !!l && l.id === SV_LOC_BERV_DOLMEN).withinOf(SV_BERV_DOLMEN, 4).nearest();
  if (!dolmen) {
    questNoteFailure(bot, job.data, "bervdolmen", "Shilo Village: Bervirius' dolmen");
    return;
  }
  bot.status = "Shilo Village: searching Bervirius' dolmen";
  await interactAny(dolmen, ["Search"]);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
  const said = await svDialog(bot, [], "Bervirius' dolmen");
  job.journalDirty = true;
  if (/dolmen is intricately decorated/.test(said))
    questSetProgress(job, Math.max(9, job.data.progress ?? 0));
}

// Bronze wire: Smithing 4 at the Tai Bwo Wannai anvil, with the bar and a hammer.
async function svWire(bot, job) {
  job.stage = "bronze_wire";
  if (!await svGoKaramja(bot, job, SV_ANVIL, 2, "the anvil in Tai Bwo Wannai"))
    return;
  const anvil = Locs.query().where((l) => !!l && l.id === SV_LOC_ANVIL).withinOf(SV_ANVIL, 4).nearest();
  const bar = findQuestItem(SV_BRONZE_BAR);
  if (!anvil || !bar) {
    questNoteFailure(bot, job.data, "anvil", "Shilo Village: anvil");
    return;
  }
  bot.status = "Shilo Village: smithing bronze wire";
  await bar.useOn(anvil);
  await Execution.delayUntil(() => ChatDialog.isMainMakePanel() || ChatDialog.isOpen(), 6000);
  if (ChatDialog.isMainMakePanel())
    await ChatDialog.makeFromPanel("Bronze wire");
  else if (ChatDialog.isOpen())
    await svDialog(bot, [], "Anvil");
  await Execution.delayUntil(() => svHas(SV_WIRE), 8000);
  if (!svHas(SV_WIRE))
    questNoteFailure(bot, job.data, "wire", "Shilo Village: bronze wire");
}

// Pommel -> bone beads (Crafting 15) -> Beads of the Dead with the wire (Crafting 16, the crumpled scroll read).
async function svBeads(bot, job, F) {
  if (svWorn(SV_DEAD_BEADS))
    return false;
  if (svHas(SV_DEAD_BEADS)) {
    job.stage = "wear_beads";
    await interactAny(findQuestItem(SV_DEAD_BEADS), ["Wear"]);
    await Execution.delayUntil(() => svWorn(SV_DEAD_BEADS), 3000);
    return true;
  }
  if (svBanked(bot, SV_DEAD_BEADS))
    return false; // the kit brings them
  if (!svHas(SV_BONE_BEADS)) {
    if (!svHas(SV_POMMEL)) {
      if (svBanked(bot, SV_POMMEL) || svBanked(bot, SV_BONE_BEADS))
        return false;
      await svBerviriusDolmen(bot, job, F);
      return true;
    }
    job.stage = "bone_beads";
    await svCombine(bot, job, SV_CHISEL, SV_POMMEL, SV_BONE_BEADS, "carving the pommel into beads");
    return true;
  }
  if (!svHas(SV_WIRE)) {
    if (svHas(SV_BRONZE_BAR) && svHas(SV_HAMMER)) {
      await svWire(bot, job);
      return true;
    }
    return false; // the kit brings the wire or the bar and hammer
  }
  if (!F.readCrumpled) {
    job.stage = "crumpled_for_beads";
    if (svHas(SV_CRUMPLED)) {
      await svReadScroll(bot, job, SV_CRUMPLED);
      return true;
    }
    return await svCaveFinds(bot, job, { ...F, readTattered: true, readCrumpled: false });
  }
  job.stage = "dead_beads";
  const said = await svCombine(bot, job, SV_WIRE, SV_BONE_BEADS, SV_DEAD_BEADS, "stringing the Beads of the Dead");
  if (/not really sure how this would fit together/.test(said))
    job.data.readCrumpled = false;
  return true;
}

async function svMiddle(bot, job, F, p) {
  const area = svArea();
  // Read each scroll at once: the journal stops showing whether it was read once the Bervirius dolmen is searched.
  if (svHas(SV_TATTERED) && !F.readTattered) {
    job.stage = "read_tattered";
    await svReadScroll(bot, job, SV_TATTERED);
    return "in_progress";
  }
  if (svHas(SV_CRUMPLED) && !F.readCrumpled) {
    job.stage = "read_crumpled";
    await svReadScroll(bot, job, SV_CRUMPLED);
    return "in_progress";
  }
  if (p < 9 && await svCaveFinds(bot, job, F))
    return "in_progress";
  if (svHas(SV_ZADIMUS)) {
    await svBuryZadimus(bot, job);
    return "in_progress";
  }
  if (!svKeyOrShard(bot)) {
    if (await svCaveFinds(bot, job, { ...F, readTattered: true, readCrumpled: true }))
      return "in_progress";
  }
  if (p < 9) {
    await svBerviriusDolmen(bot, job, F);
    return "in_progress";
  }
  if (area === "bervirius" || area === "north" || area === "south") {
    await svEscape(bot, job);
    return "in_progress";
  }
  if (!F.foundDoor) {
    job.stage = "search_doors";
    if (await svRevealDoors(bot, job)) {
      const said = await svLocSay(bot, job);
      if (/made out of bone/.test(said))
        job.data.foundDoor = true;
    }
    return "in_progress";
  }
  if (!svHas(SV_KEY)) {
    if (!svHas(SV_SHARD))
      return svBanked(bot, SV_SHARD) || svBanked(bot, SV_KEY) ? null : "abort";
    job.stage = "bone_key";
    const said = await svCombine(bot, job, SV_CHISEL, SV_SHARD, SV_KEY, "cutting the bone key");
    if (/not quite sure what to make/.test(said))
      job.data.foundDoor = false;
    return "in_progress";
  }
  if (await svBeads(bot, job, F))
    return "in_progress";
  job.stage = "unlock_tomb";
  await svEnterTomb(bot, job);
  if (svInTomb(localTile()))
    questSetProgress(job, 10);
  return "in_progress";
}

// Searches the carved doors (which teaches the bone lock from stage 9 on) and returns what was said.
async function svLocSay(bot, job) {
  if (!isWithinTile(SV_DOORS, 1)) {
    await walkNear(SV_DOORS, 0, false);
    return "";
  }
  const doors = Locs.query().where((l) => !!l && SV_LOC_DOORS_SHUT.includes(l.id)).withinOf(SV_DOORS, 4).nearest();
  if (!doors)
    return "";
  await interactAny(doors, ["Search"]);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 5000);
  const said = await svDialog(bot, [], "Carved doors");
  job.journalDirty = true;
  return said;
}

// ---- Stage 12 and 14: the three Nazastarools, the remains, Bervirius' dolmen ----------------------------------------
async function svDolmenFight(bot, job) {
  const t = localTile();
  if (!svInDolmenRoom(t)) {
    if (Npcs.query().where((n) => !!n && SV_NPC_NAZASTAROOL.includes(n.id)).within(10).nearest()) {
      await svFight(bot, job);
      return;
    }
    job.stage = "tomb_doors";
    await svLoc(bot, job, { ids: SV_LOC_TOMB_DOOR, stand: SV_TOMB_DOOR_OUT, op: "Open", label: "the skeletal doors", radius: 2, tolerance: 4, done: () => svInDolmenRoom(localTile()) });
    return;
  }
  const lying = GroundItems.query().where((g) => !!g && g.id === SV_CORPSE).withinOf(SV_CORPSE_TILE, 4).nearest();
  if (lying && !Npcs.query().where((n) => !!n && SV_NPC_NAZASTAROOL.includes(n.id)).within(10).nearest()) {
    job.stage = "take_remains";
    if (await svRoom(bot, 1)) {
      await interactAny(lying, ["Take"]);
      await Execution.delayUntil(() => svHas(SV_CORPSE) || ChatDialog.isOpen(), 5000);
      if (ChatDialog.isOpen())
        await svDialog(bot, [], "Remains");
    }
    return;
  }
  if (Npcs.query().where((n) => !!n && SV_NPC_NAZASTAROOL.includes(n.id)).within(12).nearest()) {
    await svFight(bot, job);
    return;
  }
  job.stage = "rash_dolmen";
  if (!await svRoom(bot, 1))
    return;
  if (!await questFitForFight(bot, { needs: 8 })) { // every search calls the next form
    Object.assign(job.data, { retreat: true, kitP: -1 });
    return;
  }
  // Searching summons the next form 5 to 8 ticks later, or hands over the remains once the third is dead.
  await svLoc(bot, job, { ids: SV_LOC_RASH_DOLMEN, stand: SV_RASH_DOLMEN, op: "Search", label: "Rashiliyia's dolmen", radius: 1, tolerance: 3, waitMs: 6000, done: () => svHas(SV_CORPSE) || !!Npcs.query().where((n) => !!n && SV_NPC_NAZASTAROOL.includes(n.id)).within(10).nearest() });
  await Execution.delayUntil(() => svHas(SV_CORPSE) || !!Npcs.query().where((n) => !!n && SV_NPC_NAZASTAROOL.includes(n.id)).within(10).nearest(), 6000);
}

async function svFight(bot, job) {
  job.stage = "nazastarool";
  const res = await questFightAndLoot(bot, {
    npcNames: ["Nazastarool"], npcIds: SV_NPC_NAZASTAROOL, anchorTile: SV_RASH_DOLMEN, radius: 12, lootIds: [SV_CORPSE],
    minFoodHp: 0.55, retreatHp: 0.3, dialogMatchers: SV_SAFE, needs: 0, label: "Nazastarool"
  });
  if (res === "retreat_low_hp") {
    bot.log("Shilo Village: out of food against Nazastarool - leaving the tomb");
    job.data.retreat = true;
    job.data.kitP = -1;
  }
}

export const SHILO_QUEST = {
  aioId: "shilo",
  name: "Shilo Village",
  allowCrossWwm: false,
  side: "karamja",
  // Behind the skeletal doors with a Nazastarool up, fighting on is the only way out.
  isCommitted: (t) => svInDolmenRoom(t) && !!Npcs.query().where((n) => !!n && SV_NPC_NAZASTAROOL.includes(n.id)).within(12).nearest(),

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("shilo");
    if (isQuestComplete(status))
      return "complete";
    if (ChatDialog.isOpen()) {
      await svDialog(bot, [], "Shilo Village");
      job.journalDirty = true;
      return "in_progress";
    }
    if (await svEat(bot, bot.settings.num("eatBelowPercent", 60) / 100))
      return "in_progress";
    const started = status !== "not_started";
    const p = started ? questProgress(job, SV_STAGES, 1) : 0;
    const F = svFlags(job);
    const area = svArea();
    if (job.data.noFare && area === "mainland")
      return "abort_missing_items";

    if (job.data.retreat) {
      job.stage = "retreat";
      if (!await svEscape(bot, job))
        return "in_progress";
      job.data.retreat = false;
    }

    // ---- The kit: packed on the mainland for every stage still to come ----
    const kit = svKit(bot, p, F);
    const short = kit.filter((r) => !svHeldReq(r));
    const fightAhead = p >= 10 && !svHas(SV_CORPSE);
    const bossNear = !!Npcs.query().where((n) => !!n && SV_NPC_NAZASTAROOL.includes(n.id)).within(14).nearest();
    const needFood = fightAhead && svFoodCount() < 4 && !bossNear;
    if ((short.length > 0 && !bossNear) || needFood || (area === "mainland" && job.data.kitP !== p)) {
      job.stage = "kit";
      if (!await svToBank(bot, job))
        return "in_progress";
      if (!isWithinTile(svBank(bot), 6)) {
        await bot.safeWalkNear(svBank(bot), 2, "the bank");
        return "in_progress";
      }
      const required = kit.filter((r) => (r.anyOf ?? [r.id]).some((id) => svBanked(bot, id) || invCountById(id) > 0 || svWorn(id)));
      const missing = kit.filter((r) => !required.includes(r));
      if (missing.length > 0 && bot.hasAuditedBankOnce) {
        bot.log(`Shilo Village: the bank lacks ${missing.map((r) => r.id).join(", ")} for the trip`);
        return "abort_missing_items";
      }
      const prep = fightAhead
        ? await questPrepCombatAtBank(bot, { bankTile: svBank(bot), required, optionalFood: 20, keepIds: SV_KEEP, minFood: 8, skipSlots: ["amulet"], label: "Shilo Village: Nazastarool" })
        : await ensureQuestLoadout(bot, { required, optionalFood: 8, bankTile: svBank(bot), keepIds: SV_KEEP });
      if (prep === "not_ready")
        return "abort_not_ready";
      if (prep === "missing_items")
        return "abort_missing_items";
      if (prep === "ready")
        job.data.kitP = p;
      return "in_progress";
    }

    // ---- Start: the belt from Mosol Rei, shown to Trufitus ----
    if (p === 0) {
      if (!svHas(SV_BELT)) {
        job.stage = "mosol_rei";
        if (await svGoKaramja(bot, job, SV_MOSOL, 4, "Mosol Rei") && await svRoom(bot, 1))
          await svTalk(bot, job, SV_NPC_MOSOL, SV_MOSOL, [], "Mosol Rei");
        return "in_progress";
      }
      job.stage = "trufitus";
      if (await svGoKaramja(bot, job, SV_TRUFITUS, 3, "Trufitus")) {
        const said = await svTalk(bot, job, SV_NPC_TRUFITUS, SV_TRUFITUS, [], "Trufitus", { itemId: SV_BELT });
        if (said && /yes, i will seriously look/.test(said))
          questSetProgress(job, 1);
      }
      return "in_progress";
    }

    // ---- The mound: spade, light, rope, then down ----
    if (p >= 1 && p <= 6) {
      if (area !== "karamja" && !svInNorthCaves(localTile())) {
        if (await svEscape(bot, job))
          await svGoKaramja(bot, job, SV_MOUND, 2, "the mound of earth");
        return "in_progress";
      }
      if (p === 6 || svInNorthCaves(localTile())) {
        job.stage = "fissure_down";
        if (Skills.level("agility") < 32)
          return "abort_not_ready";
        if (await svIntoCaves(bot, job))
          questSetProgress(job, 7);
        return "in_progress";
      }
      if (!await svGoKaramja(bot, job, SV_MOUND, 2, "the mound of earth"))
        return "in_progress";
      const at = (ids) => Locs.query().where((l) => !!l && ids.includes(l.id)).withinOf(SV_MOUND, 3).nearest();
      if (p <= 3) {
        job.stage = "dig_mound";
        if (!at([2217])) {
          await svLoc(bot, job, { ids: [2218, 2219], stand: SV_MOUND, op: "Look-at", label: "the filled fissure", tolerance: 3, waitMs: 3000, done: () => !!at([2217]) });
          return "in_progress";
        }
        if (await svLoc(bot, job, { ids: [2217], stand: SV_MOUND, itemId: SV_SPADE, label: "digging the mound", tolerance: 3, waitMs: 9000, done: () => !!at([2218]) }))
          questSetProgress(job, 4);
        return "in_progress";
      }
      // The fissure shows for 50 ticks after the dig, or after the mound is looked at again.
      if (!at([2218])) {
        job.stage = "fissure_show";
        await svLoc(bot, job, { ids: [2217, 2219], stand: SV_MOUND, op: "Look-at", label: "the mound of earth", tolerance: 3, waitMs: 4000, done: () => !!at([2218]) });
        return "in_progress";
      }
      if (p === 4) {
        job.stage = "light_fissure";
        if (!svHasAny(SV_LIGHTS)) {
          if (svHas(SV_CANDLE) && svHas(SV_TINDERBOX)) {
            await svCombine(bot, job, SV_TINDERBOX, SV_CANDLE, SV_LIGHTS[0], "lighting the candle");
            return "in_progress";
          }
          job.data.kitP = -1;
          return "in_progress";
        }
        const light = SV_LIGHTS.find((id) => svHas(id));
        const before = invCountById(light);
        if (await svLoc(bot, job, { ids: [2218], stand: SV_MOUND, itemId: light, label: "dropping the light into the fissure", tolerance: 3, done: () => invCountById(light) < before }))
          questSetProgress(job, 5);
        return "in_progress";
      }
      job.stage = "rope_fissure";
      if (!svHas(SV_ROPE)) {
        job.data.kitP = -1;
        return "in_progress";
      }
      if (await svLoc(bot, job, { ids: [2218], stand: SV_MOUND, itemId: SV_ROPE, label: "tying the rope", tolerance: 3, done: () => !svHas(SV_ROPE) }))
        questSetProgress(job, 6);
      return "in_progress";
    }

    // ---- Ah Za Rhoon to the bone key ----
    if (p >= 7 && p < 10) {
      const res = await svMiddle(bot, job, F, p);
      if (res === null) {
        job.data.kitP = -1;
        return "in_progress";
      }
      if (res === "abort")
        bot.log("Shilo Village: no bone shard, key or Zadimus left and the gallows give none - check the bank");
      return res;
    }

    // ---- Stage 10 and 11: beads on, bones in the door ----
    if (p >= 10 && p < 12) {
      if (!svWorn(SV_DEAD_BEADS) && !svInTomb(localTile())) {
        if (await svBeads(bot, job, F))
          return "in_progress";
        if (!svBeadsOwned(bot) && !svHas(SV_BONE_BEADS) && !svHas(SV_POMMEL)) {
          await svBerviriusDolmen(bot, job, { ...F, readTattered: true });
          return "in_progress";
        }
        job.data.kitP = -1;
        return "in_progress";
      }
      if (!svHas(SV_BONES)) {
        job.stage = "need_bones";
        job.data.kitP = -1;
        await svEscape(bot, job);
        return "in_progress";
      }
      if (!await svToTombDoors(bot, job))
        return "in_progress";
      job.stage = `bone_${F.bonesPlaced + 1}`;
      const before = invCountById(SV_BONES);
      await svLoc(bot, job, { ids: SV_LOC_TOMB_DOOR, stand: SV_TOMB_DOOR_OUT, itemId: SV_BONES, label: "a bone into the skeletal door", radius: 2, tolerance: 4, done: () => invCountById(SV_BONES) < before || svInDolmenRoom(localTile()) });
      if (invCountById(SV_BONES) < before)
        job.data.bonesPlaced = F.bonesPlaced + 1;
      if (svInDolmenRoom(localTile()))
        questSetProgress(job, 12);
      return "in_progress";
    }

    // ---- Stage 12 to 14: the remains, then Bervirius' dolmen ----
    if (svHas(SV_CORPSE)) {
      job.stage = "remains_to_bervirius";
      if (svInTomb(localTile())) {
        await svLeaveTomb(bot, job);
        return "in_progress";
      }
      if (!await svIntoBervirius(bot, job))
        return "in_progress";
      await svLoc(bot, job, { ids: SV_LOC_BERV_DOLMEN, stand: SV_BERV_DOLMEN, itemId: SV_CORPSE, label: "laying the remains on Bervirius' dolmen", radius: 2, tolerance: 4, waitMs: 12000, done: () => !svHas(SV_CORPSE) });
      return "in_progress";
    }
    if (!svInTomb(localTile()) || svArea() !== "inner") {
      if (!svWorn(SV_DEAD_BEADS) && !svInTomb(localTile())) {
        if (await svBeads(bot, job, F))
          return "in_progress";
      }
      job.stage = "back_to_the_tomb";
      await svToTombDoors(bot, job);
      return "in_progress";
    }
    await svDolmenFight(bot, job);
    return "in_progress";
  },

  // Bervirius' tomb is where the quest ends; climb out of it (and anything else underground).
  async onFinish(bot, job) {
    for (let i = 0; i < 4 && ChatDialog.isOpen(); i++)
      await svDialog(bot, [], "Shilo Village");
    for (let i = 0; i < 8 && !["karamja", "mainland", "unknown"].includes(svArea()); i++)
      await svEscape(bot, job);
  }
};
