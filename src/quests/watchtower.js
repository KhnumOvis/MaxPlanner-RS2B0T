// src/quests/watchtower.js: Watch Tower — 4 QP, 15,300 Magic XP (x10 on the server), 5,000 coins, Watchtower Teleport
// Written from the 289 server scripts (quest_itwatchtower, area_yanille ogre_trader and the npc/loc configs) and the
// maps of regions 39_46..40_48, 39_147, 40_147 and 45_73; not yet run against a server. AIOQuester's watchtower def
// gave the order of the work and the lessons of its live runs.
import { ChatDialog, Execution, Game, GroundItems, Inventory, Locs, Npcs, Reachability, Skills, Tile } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isWithinTile, localTile, safeDepositAllExcept, walkNear } from "../core/abiHelpers.js";
import { COINS_ID, FOOD_SET, lcName } from "../data/items.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { ensureQuestLoadout, findQuestItem, questCloseWindow, questFightAndLoot, questNoteFailure, questPrepCombatAtBank, questProgress, questSetProgress, questTravel, questWalkedTo } from "./helpers.js";

const WT_BANK = BANKS_2004.yanille.tile;

// ---- Items (quest_itwatchtower.obj and the obj pack). All four crystals read "Crystal", so everything goes by id. ----
const WT_ROPE = 954;
const WT_DEATH_RUNE = 560;
const WT_GOLD_BAR = 2357;
const WT_DRAGON_BONES = 536;
const WT_GUAM = 249;
const WT_GUAM_UNF = 91;
const WT_VIAL_WATER = 227;
const WT_JANGER = 247;
const WT_BAT_BONES = 530;
const WT_GROUND_BONES = 2391;
const WT_PESTLE = 233;
const WT_GUAM_JANGER = 2390;
const WT_OGRE_POTION = 2394;
const WT_MAGIC_POTION = 2395;
const WT_RELIC = 2372;
const WT_PARTS = [2373, 2374, 2375]; // Og, Grew, Toban
const WT_MAP = 2376;
const WT_TOOTH = 2377;
const WT_TOBAN_KEY = 2378;
const WT_ROCK_CAKE = 2379;
const WT_CRYSTALS = [2380, 2381, 2382, 2383]; // Grew, mad skavid, sixth shaman (or the robe), Rock of Dalgroth
const WT_FINGERNAILS = 2384;
const WT_STOLEN_GOLD = 2393;
const WT_SCROLL = 2396;
const WT_ROBE = 2397;
const WT_NIGHTSHADE = 2398;
const WT_LIGHTS = [33, 32, 594]; // category light_source_lit: lit candle, lit black candle, lit torch
const WT_PICKAXES = [1275, 1271, 1273, 1269, 1267, 1265];
const WT_DFS = 1540;
const WT_JUNK = [2385, 2386, 2387, 2388, 2389, 229, 526, 532]; // decoy evidence, a ruined vial, an empty vial, bones
const WT_KEEP = [
  COINS_ID, WT_ROPE, WT_DEATH_RUNE, WT_GOLD_BAR, WT_DRAGON_BONES, WT_GUAM, WT_GUAM_UNF, WT_VIAL_WATER, WT_JANGER, WT_BAT_BONES,
  WT_GROUND_BONES, WT_PESTLE, WT_GUAM_JANGER, WT_OGRE_POTION, WT_MAGIC_POTION, WT_RELIC, ...WT_PARTS, WT_MAP, WT_TOOTH,
  WT_TOBAN_KEY, WT_ROCK_CAKE, ...WT_CRYSTALS, WT_FINGERNAILS, WT_STOLEN_GOLD, WT_SCROLL, WT_ROBE, WT_NIGHTSHADE, ...WT_LIGHTS,
  ...WT_PICKAXES, WT_DFS
];

// ---- Npcs (npc pack) ----
const WT_NPC_OG = 853;
const WT_NPC_GREW = 854;
const WT_NPC_TOBAN = 855;
const WT_NPC_GORAD = 856;
const WT_NPC_GATE_GOLD = 858; // east gate, wants a gold bar
const WT_NPC_GATE_RELIC = 859; // north-west gate, wants the relic
const WT_NPC_BATTLEMENT = 860; // wants a gift from the market
const WT_NPC_CITY_GUARD = 862; // the riddle: a death rune
const WT_NPC_ENCLAVE_GUARD = 870; // both of his own options make him attack; only Nightshade is ever used on him
const WT_NPC_SHAMAN = 871;
const WT_NPC_WIZARD = 872;

// ---- Locs (loc pack, placed per the maps) ----
const WT_LOC_WALL = 2299; // agility 18 wall into the first floor; the only way up before the quest starts
const WT_LOC_TOWER_LADDER = 2833;
const WT_LOC_LADDER_TOP = 1746;
const WT_LOC_WIZ_UP = 2796;
const WT_LOC_WIZ_DOWN = 2797;
const WT_LOC_LEVER = 2794;
const WT_LOC_BUSH = 2799; // the one bush out of dozens that holds the fingernails
const WT_LOC_SWING_IN = 2326; // rope used on it, consumed
const WT_LOC_SWING_OUT = 2324;
const WT_LOC_CHEST = 2790;
const WT_LOC_CAMP_CAVE = 2811;
const WT_LOC_CAMP_LADDER = 2812;
const WT_LOC_GATE_GOLD = [2786, 2787];
const WT_LOC_STALL = 2793;
const WT_LOC_BATTLEMENT = 2832;
const WT_LOC_JUMP_IN = 2830; // on a bridge tile, clicked from level 0
const WT_LOC_JUMP_OUT = 2831;
const WT_LOC_ROCK = 2816;
const WT_LOC_ENCLAVE_OUT = 2813;
const WT_LOC_DARK_ROPE = 2825;
const WT_LOC_HOLE = 2823; // cave 6 -> Yanille

// ---- Tiles ----
const WT_WIZARD = new Tile(2549, 3112, 2);
const WT_WALL_STAND = new Tile(2548, 3120, 0);
const WT_TOWER_LADDER_STAND = new Tile(2544, 3112, 0);
const WT_WIZ_UP_STAND = new Tile(2549, 3112, 1);
const WT_LADDER_TOP_STAND = new Tile(2544, 3112, 1);
const WT_LEVER_STAND = new Tile(2543, 3116, 2);
const WT_MIRROR_LADDER = new Tile(2933, 4712, 2);
const WT_BUSH = new Tile(2544, 3134, 0);
const WT_CANDLE = new Tile(2547, 3114, 0);
const WT_OG = new Tile(2506, 3116, 0);
const WT_SWING_STAND = new Tile(2501, 3087, 0);
const WT_GREW = new Tile(2513, 3084, 0);
const WT_ISLAND_EXIT = new Tile(2511, 3091, 0);
const WT_BERRIES = [[2510, 3090], [2512, 3080], [2516, 3086], [2517, 3082]].map(([x, z]) => new Tile(x, z, 0));
const WT_CAMP_CAVE = new Tile(2499, 2988, 0);
const WT_CAMP_LADDER = new Tile(2575, 3028, 0);
const WT_CHEST_STAND = new Tile(2575, 3032, 0);
const WT_TOBAN = new Tile(2576, 3027, 0);
const WT_GORAD = new Tile(2577, 3021, 0);
const WT_RELIC_GATE_STAND = new Tile(2509, 3062, 0);
const WT_STALL_STAND = new Tile(2506, 3024, 0);
const WT_BATTLEMENT_WEST = new Tile(2506, 3011, 0);
const WT_BATTLEMENT_EAST = new Tile(2508, 3011, 0);
const WT_JUMP_STAND = new Tile(2531, 3026, 0);
const WT_JUMP_BACK_STAND = new Tile(2530, 3029, 0);
const WT_CITY_GUARD = new Tile(2541, 3031, 0);
const WT_GOLD_GATE_OUT = new Tile(2550, 3030, 0);
const WT_GOLD_GATE_IN = new Tile(2549, 3027, 0);
const WT_ENCLAVE_GUARD = new Tile(2507, 3038, 0);
const WT_ENCLAVE_EXIT = new Tile(2598, 9467, 0);
const WT_ROCK_STAND = new Tile(2591, 9450, 0);
const WT_ROBE_TILE = new Tile(2617, 9437, 0);
const WT_SHAMAN_SPOTS = [[2577, 9451], [2582, 9437], [2592, 9436], [2599, 9461], [2606, 9438], [2607, 9451]].map(([x, z]) => new Tile(x, z, 0));
const WT_DARK_ROPE = new Tile(2536, 9426, 0);
const WT_HOLE = new Tile(2530, 9416, 0);

// The six skavid caves: mouth loc, a walkable tile beside it, where the map and a light land us, the way out, who is there.
const WT_CAVES = {
  1: { loc: 2805, stand: new Tile(2561, 3021, 0), landing: new Tile(2498, 9418, 0), exit: 2817, npc: 868, word: "Nod" },
  2: { loc: 2806, stand: new Tile(2522, 3070, 0), landing: new Tile(2532, 9469, 0), exit: 2818, npc: 865, word: "Ig" },
  3: { loc: 2807, stand: new Tile(2539, 3054, 0), landing: new Tile(2518, 9455, 0), exit: 2819, npc: 866, word: "Ar" },
  4: { loc: 2808, stand: new Tile(2552, 3054, 0), landing: new Tile(2498, 9451, 0), exit: 2820, npc: 867, word: "Cur" },
  5: { loc: 2809, stand: new Tile(2552, 3034, 0), landing: new Tile(2504, 9441, 0), exit: 2821, npc: 863, word: null },
  6: { loc: 2810, stand: new Tile(2529, 3013, 0), landing: new Tile(2522, 9411, 0), exit: 2822, npc: 864, word: null }
};
const WT_NIGHTSHADE_SPOTS = { 2: new Tile(2530, 9462, 0), 6: new Tile(2528, 9415, 0) };
const WT_JUMP_TOLL = 20;
const WT_PURSE = 200;
const WT_ENCLAVE_FOOD = 14;

// ---- Journal (itwatchtower_journal.rs2). Stages 2 to 5 print one block; the relic held is what tells 3 from 2. ----
const WT_STAGES = [
  [13, /quest complete!/],
  [11, /i have taken the crystals to the watchtower wizard/],
  [10, /he infused it into a magic ogre potion/],
  [9, /i need to get it enchanted|i need to make the potion/],
  [8, /i need to defeat the ogre shamans and find the other crystals/],
  [7, /the other crystals are in the shamans' enclave/],
  [6, /i was given a map by the guard/],
  [5, /some guards gave me a puzzle/],
  [4, /i gave the ogre relic to the north west guard/],
  [2, /now i need to deal with the tribal ogres/],
  [1, /i accepted the challenge of finding the lost crystals/]
];

const wtFlat = (text) => String(text ?? "").toLowerCase().replace(/@\w{3}@/g, "").replace(/[|\s]+/g, " ");

// What the journal shows of %itwatchtower_bits.
function wtFlags(job) {
  const f = wtFlat(job.journalText);
  const has = (s) => f.includes(s);
  const helpedOg = has("i returned og's stolen gold");
  const helpedGrew = has("i knocked out one of gorad's teeth");
  const helpedToban = has("i gave the bones to toban");
  const kills = /kill (\d+) ogre shaman/.exec(f);
  return {
    helpedOg, helpedGrew, helpedToban,
    spokenOg: helpedOg || has("og wants me to") || has("i have og's stolen gold"),
    spokenGrew: helpedGrew || has("grew wants me to give him") || has("i have one of gorad's teeth"),
    spokenToban: helpedToban || has("toban wants the bones") || has("i have the dragon bones; i should give them"),
    marketAsked: has("the north-east guard wants a surprise gift"),
    marketPaid: has("i gave the north-east guard a rock cake") || !!job?.data.marketPaid,
    learning: has("i have been taught a few words"),
    words: { Nod: has("'gor nod' - 'nod'"), Ig: has("'cur bidith' - 'ig'"), Ar: has("'gor cur' - 'ar'"), Cur: has("'bidith tanath' - 'cur'") },
    killsLeft: kills ? Number(kills[1]) : (has("i killed all the ogre shamans") ? 0 : null)
  };
}

// ---- Areas: every pocket is entered and left by a scripted teleport or crossing the walker does not know ----
const wtBox = (x1, x2, z1, z2, level = null) => (t) => !!t && t.x >= x1 && t.x <= x2 && t.z >= z1 && t.z <= z2 && (level === null || (t.level ?? 0) === level);
const wtInMirror = wtBox(2880, 2960, 4670, 4740);
const wtInCaves = wtBox(2496, 2559, 9408, 9471);
const wtInEnclave = wtBox(2560, 2623, 9408, 9471);
const wtInTowerBox = wtBox(2538, 2556, 3105, 3122);
const wtOnIsland = wtBox(2505, 2519, 3079, 3092, 0);
const wtInCamp = wtBox(2565, 2585, 3015, 3040, 0);
const wtInPocket = wtBox(2527, 2545, 3027, 3036, 0); // the city guards, past the chasm
const wtInSouth = wtBox(2508, 2558, 3000, 3027, 0); // past the battlement or the east gate

function wtArea(t = localTile()) {
  if (!t)
    return "unknown";
  if (wtInMirror(t))
    return "mirror";
  if (wtInCaves(t))
    return "caves";
  if (wtInEnclave(t))
    return "enclave";
  if ((t.level ?? 0) > 0 && wtInTowerBox(t))
    return "tower";
  if (wtOnIsland(t))
    return "island";
  if (wtInCamp(t))
    return "camp";
  if (wtInPocket(t))
    return "pocket";
  if (wtInSouth(t))
    return "south";
  return "main";
}

const wtHas = (id) => invCountById(id) > 0;
const wtHasAny = (ids) => ids.some((id) => wtHas(id));
const wtBanked = (bot, id) => (bot.cachedBankOnly.get(id) ?? 0) > 0;
const wtOwns = (bot, id) => wtHas(id) || wtBanked(bot, id);
const wtLevel = () => localTile()?.level ?? 0;
const wtCanReach = (tile) => {
  try {
    return Reachability.canReach(tile, { adjacentOk: true });
  } catch {
    return false;
  }
};

// Every answer this quest may give. Each refusal ("I have come to kill you.", "Die, creature!", "Not if I can help it.",
// "I am an ogre killer...", both enclave guard lines, "A big, ugly creature.") hurts, so nothing outside this list is
// ever picked: the shared driver starts guessing on a menu it has seen three times.
const WT_SAFE = [
  /^what's the matter\?/i, /^so how come the spell doesn't work\?/i, /^can i be of help\?/i,
  /^what do you suggest i do\?/i, /^so what do i do\?/i,
  /^i seek entrance to the city of ogres\./i, /^i could do something for you/i, /^don't eat me; i can help you\./i,
  /^i don't know who you are\./i, /^but i am a friend to ogres/i, /^okay, i'll pay it\./i,
  /^i seek passage into the skavid caves\./i, /^okay, okay, i'm not going to hurt you\./i
];

// ---- Small actions ------------------------------------------------------------------------------------------------
// Reads an open chat to its end, answering only from `matchers` (regex, or (options, saidSoFar) => option) and WT_SAFE.
async function wtDialog(bot, matchers = [], label = "Watch Tower") {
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
    for (const m of [...matchers, ...WT_SAFE]) {
      chosen = typeof m === "function" ? m(options, texts.join(" ")) : options.find((o) => m.test(String(o ?? "").trim()));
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

const wtNpcNear = (id, tile, radius = 14) => Npcs.query().where((n) => !!n && n.id === id).withinOf(tile ?? localTile(), radius).nearest();

// Talk-to (every ogre here has Talk-to as op1) and read the chat. Null when the npc was not there.
async function wtTalk(bot, job, npcId, tile, matchers, label, radius = 12) {
  const npc = wtNpcNear(npcId, tile, radius);
  if (!npc) {
    if (!isWithinTile(tile, 3))
      await walkNear(tile, 2, false);
    else
      questNoteFailure(bot, job.data, `npc${npcId}`, `Watch Tower: ${label}`);
    return null;
  }
  bot.status = `Watch Tower: talking to ${label}`;
  if (!await interactAny(npc, ["Talk-to"]))
    return null;
  if (!await Execution.delayUntil(() => ChatDialog.isOpen(), 9000))
    return "";
  job.journalDirty = true;
  return await wtDialog(bot, matchers, label);
}

async function wtUseOnNpc(bot, job, itemId, npcId, tile, matchers, label, radius = 12) {
  const npc = wtNpcNear(npcId, tile, radius);
  const item = findQuestItem(itemId);
  if (!npc || !item) {
    if (!isWithinTile(tile, 3))
      await walkNear(tile, 2, false);
    return null;
  }
  bot.status = `Watch Tower: using ${item.name} on ${label}`;
  await item.useOn(npc);
  await Execution.delayUntil(() => ChatDialog.isOpen() || !wtHas(itemId), 9000);
  job.journalDirty = true;
  return ChatDialog.isOpen() ? await wtDialog(bot, matchers, label) : "";
}

// Clicks a loc next to `stand` (or uses `itemId` on it) until `done`, reading any chat it opens.
async function wtLoc(bot, job, { ids, stand, op = null, itemId = null, label, done, matchers = [], radius = 1, tolerance = 8, waitMs = 9000 }) {
  if (done())
    return true;
  if (!isWithinTile(stand, radius)) {
    bot.status = `Watch Tower: walking to ${label}`;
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
    questNoteFailure(bot, job.data, `loc${idList[0]}`, `Watch Tower: ${label}`);
    return false;
  }
  bot.status = `Watch Tower: ${label}`;
  if (item)
    await item.useOn(loc);
  else if (!await interactAny(loc, [op]))
    return false;
  await Execution.delayUntil(() => done() || ChatDialog.isOpen(), waitMs);
  if (ChatDialog.isOpen()) {
    await wtDialog(bot, matchers, label);
    await Execution.delayUntil(done, 5000);
  }
  job.journalDirty = true;
  return done();
}

// Real food only: rock cakes hurt, and Nightshade and Jangerberries are quest items that also say "Eat".
function wtFood() {
  return Inventory.items().find((i) => !!i && FOOD_SET.has(lcName(i.name))) ?? null;
}

const wtFoodCount = () => Inventory.items().filter((i) => !!i && FOOD_SET.has(lcName(i.name))).length;

async function wtSustain(bot, frac = null) {
  if (ChatDialog.isOpen())
    return false;
  const want = frac ?? bot.settings.num("eatBelowPercent", 60) / 100;
  if (Skills.hpFraction() >= want)
    return false;
  const food = wtFood();
  if (!food)
    return false;
  bot.status = `Watch Tower: eating ${food.name}`;
  await interactAny(food, ["Eat"]);
  await Execution.delayTicks(3);
  return true;
}

// Room for what comes next. At the bank: everything but the quest's items and food goes in. In a pocket: junk is dropped.
async function wtRoom(bot, slots) {
  if (invFree() >= slots)
    return true;
  if (wtArea() !== "main") {
    for (const id of WT_JUNK) {
      const junk = findQuestItem(id);
      if (junk && invFree() < slots) {
        await interactAny(junk, ["Drop"]);
        await Execution.delayTicks(1);
      }
    }
    for (let i = 0; i < slots + 4 && invFree() < slots; i++) {
      const food = wtFood();
      if (!food || !await interactAny(food, ["Eat"]))
        break;
      await Execution.delayTicks(2);
    }
    if (invFree() < slots)
      bot.log(`Watch Tower: full pack in a pocket (${invFree()}/${slots} free)`);
    return invFree() >= slots;
  }
  if (!isWithinTile(WT_BANK, 6)) {
    bot.status = "Watch Tower: banking for pack space";
    await bot.safeWalkNear(WT_BANK, 2, "Yanille bank");
    return false;
  }
  if (!await bot.openBankReady())
    return false;
  const keep = new Set(["Coins"]);
  for (const item of Inventory.items()) {
    if (item && (WT_KEEP.includes(item.id) || FOOD_SET.has(lcName(item.name))))
      keep.add(item.name);
  }
  await safeDepositAllExcept([...keep]);
  if (invFree() < slots) {
    const noFood = [...keep].filter((n) => !FOOD_SET.has(lcName(n)));
    await safeDepositAllExcept(noFood);
  }
  await bot.closeBankAndSync();
  return invFree() >= slots;
}

// ---- Leaving the pockets ------------------------------------------------------------------------------------------
async function wtLeaveTower(bot, job) {
  const t = localTile();
  if (wtInMirror(t))
    return await wtLoc(bot, job, { ids: WT_LOC_WIZ_DOWN, stand: WT_MIRROR_LADDER, op: "Climb-down", label: "the ladder down from the shield", done: () => !wtInMirror(localTile()) });
  if (t?.level === 2)
    return await wtLoc(bot, job, { ids: WT_LOC_WIZ_DOWN, stand: WT_WIZARD, op: "Climb-down", label: "the wizards' ladder down", done: () => wtLevel() !== 2 });
  if (t?.level === 1)
    return await wtLoc(bot, job, { ids: WT_LOC_LADDER_TOP, stand: WT_LADDER_TOP_STAND, op: "Climb-down", label: "the tower ladder down", tolerance: 3, done: () => wtLevel() === 0 });
  return true;
}

function wtWhichCave(t = localTile()) {
  let best = null;
  let bestD = 1e9;
  for (const [n, c] of Object.entries(WT_CAVES)) {
    const d = Math.max(Math.abs(c.landing.x - t.x), Math.abs(c.landing.z - t.z));
    if (d < bestD) {
      best = Number(n);
      bestD = d;
    }
  }
  return bestD <= 14 ? best : null;
}

async function wtLeaveCave(bot, job) {
  const rope = () => wtLoc(bot, job, { ids: WT_LOC_DARK_ROPE, stand: WT_DARK_ROPE, op: "Climb", label: "the rope out of the dark cave", radius: 2, done: () => !wtInCaves(localTile()) });
  // Without a light we landed in the dark cave, whose only way out is a climbing rope.
  if (!wtHasAny(WT_LIGHTS))
    return await rope();
  const cave = wtWhichCave();
  // Cave 6 has a tunnel up into Yanille, which also skips the walk back past the east gate.
  if (cave === 6 && wtCanReach(WT_HOLE) && await wtLoc(bot, job, { ids: WT_LOC_HOLE, stand: WT_HOLE, op: "Climb-down", label: "the tunnel to Yanille", done: () => !wtInCaves(localTile()) }))
    return true;
  if (cave) {
    const c = WT_CAVES[cave];
    return await wtLoc(bot, job, { ids: c.exit, stand: c.landing, op: "Leave", label: `skavid cave ${cave} exit`, radius: 3, tolerance: 6, done: () => !wtInCaves(localTile()) });
  }
  return await rope();
}

async function wtLeaveEnclave(bot, job) {
  return await wtLoc(bot, job, { ids: WT_LOC_ENCLAVE_OUT, stand: WT_ENCLAVE_EXIT, op: "Enter", label: "the enclave exit", radius: 2, done: () => !wtInEnclave(localTile()) });
}

// Out of the south of the city: back over the battlement when it is our side, else through the paid east gate.
async function wtLeaveSouth(bot, job, F) {
  if ((F.marketPaid || !wtCanReach(WT_GOLD_GATE_IN)) && wtCanReach(WT_BATTLEMENT_EAST)) // the journal may not tell of the payment yet
    return await wtLoc(bot, job, { ids: WT_LOC_BATTLEMENT, stand: WT_BATTLEMENT_EAST, op: "Climb-over", label: "the battlement", done: () => !wtInSouth(localTile()) });
  if (wtCanReach(WT_GOLD_GATE_IN))
    return await wtLoc(bot, job, { ids: WT_LOC_GATE_GOLD, stand: WT_GOLD_GATE_IN, op: "Open", label: "the east gate", tolerance: 3, done: () => !wtInSouth(localTile()) });
  if (wtCanReach(WT_CAVES[6].stand) && wtHas(WT_MAP) && wtHasAny(WT_LIGHTS))
    return await wtLoc(bot, job, { ids: WT_CAVES[6].loc, stand: WT_CAVES[6].stand, op: "Enter", label: "skavid cave 6 (way out by the tunnel)", done: () => wtInCaves(localTile()) });
  await walkNear(WT_BATTLEMENT_EAST, 1, false);
  questNoteFailure(bot, job.data, "south", "Watch Tower: way out of the south of Gu'Tanoth");
  return false;
}

// One step out of whatever pocket we stand in; true once on open ground.
async function wtEscape(bot, job, F) {
  switch (wtArea()) {
    case "main":
      return true;
    case "mirror":
    case "tower":
      await wtLeaveTower(bot, job);
      return false;
    case "caves":
      await wtLeaveCave(bot, job);
      return false;
    case "enclave":
      await wtLeaveEnclave(bot, job);
      return false;
    case "island":
      await wtLoc(bot, job, { ids: WT_LOC_SWING_OUT, stand: WT_ISLAND_EXIT, op: "Swing-on", label: "the rope swing back", done: () => !wtOnIsland(localTile()) });
      return false;
    case "camp":
      await wtLoc(bot, job, { ids: WT_LOC_CAMP_LADDER, stand: WT_CAMP_LADDER, op: "Climb-down", label: "the ladder out of Toban's camp", tolerance: 3, done: () => !wtInCamp(localTile()) });
      return false;
    case "pocket":
      await wtLoc(bot, job, { ids: WT_LOC_JUMP_OUT, stand: WT_JUMP_BACK_STAND, op: "Jump-From", label: "the jump back over the chasm", done: () => !wtInPocket(localTile()) });
      return false;
    case "south":
      await wtLeaveSouth(bot, job, F);
      return false;
    default:
      await Execution.delayTicks(2);
      return false;
  }
}

// Walks to a spot on open ground, first leaving any pocket.
async function wtGo(bot, job, F, tile, radius, label) {
  if (!await wtEscape(bot, job, F))
    return false;
  if (isWithinTile(tile, radius))
    return true;
  return await questTravel(bot, tile, radius, label);
}

// Up to the wizards' floor. Before the quest the tower guard turns us off his ladder, so the Agility wall it is.
async function wtToWizard(bot, job, F, p) {
  const t = localTile();
  if (wtInTowerBox(t) && t.level === 2)
    return true;
  if (wtInTowerBox(t) && t.level === 1) {
    await wtLoc(bot, job, { ids: WT_LOC_WIZ_UP, stand: WT_WIZ_UP_STAND, op: "Climb-up", label: "the ladder to the wizards", done: () => wtLevel() === 2 });
    return false;
  }
  if (p <= 0) {
    if (await wtGo(bot, job, F, WT_WALL_STAND, 1, "the Watchtower wall"))
      await wtLoc(bot, job, { ids: WT_LOC_WALL, stand: WT_WALL_STAND, op: "Climb-up", label: "the Watchtower wall", done: () => wtLevel() === 1 });
    return false;
  }
  if (await wtGo(bot, job, F, WT_TOWER_LADDER_STAND, 1, "the Watchtower"))
    await wtLoc(bot, job, { ids: WT_LOC_TOWER_LADDER, stand: WT_TOWER_LADDER_STAND, op: "Climb-up", label: "the Watchtower ladder", tolerance: 3, done: () => wtLevel() === 1 });
  return false;
}

async function wtWizard(bot, job, F, p, matchers = []) {
  if (!await wtToWizard(bot, job, F, p))
    return null;
  return await wtTalk(bot, job, WT_NPC_WIZARD, WT_WIZARD, matchers, "the Watchtower wizard", 10);
}

async function wtGiveWizard(bot, job, F, p, itemId, matchers = []) {
  if (!await wtToWizard(bot, job, F, p))
    return null;
  return await wtUseOnNpc(bot, job, itemId, WT_NPC_WIZARD, WT_WIZARD, matchers, "the Watchtower wizard", 10);
}

// Fetches from the Yanille bank whatever of `reqs` is banked and not held. False only while still on the way; the
// caller then checks what it holds.
async function wtFetch(bot, job, F, reqs, food = 0) {
  const missing = reqs.filter((r) => (r.anyOf ?? [r.id]).reduce((s, id) => s + invCountById(id), 0) < (r.qty ?? 1));
  const fetchable = missing.filter((r) => (r.anyOf ?? [r.id]).some((id) => wtBanked(bot, id)));
  if (fetchable.length === 0 && food <= 0)
    return true;
  if (!await wtGo(bot, job, F, WT_BANK, 6, "Yanille bank"))
    return false;
  const res = await ensureQuestLoadout(bot, { required: fetchable, optionalFood: food, bankTile: WT_BANK, keepIds: WT_KEEP });
  return res !== "in_progress";
}

// ---- Stage 2: the three tribes ------------------------------------------------------------------------------------
async function wtEnterCamp(bot, job, F) {
  if (wtInCamp(localTile()))
    return true;
  if (await wtGo(bot, job, F, WT_CAMP_CAVE, 2, "the tunnel to Toban's camp"))
    await wtLoc(bot, job, { ids: WT_LOC_CAMP_CAVE, stand: WT_CAMP_CAVE, op: "Enter", label: "the tunnel to Toban's camp", radius: 2, done: () => wtInCamp(localTile()) });
  return false;
}

async function wtToIsland(bot, job, F) {
  if (wtOnIsland(localTile()))
    return true;
  if (!wtHas(WT_ROPE)) {
    if (!await wtFetch(bot, job, F, [{ id: WT_ROPE, qty: 1 }]))
      return false;
    if (!wtHas(WT_ROPE)) {
      job.data.noRope = true;
      return false;
    }
  }
  if (await wtGo(bot, job, F, WT_SWING_STAND, 1, "the rope swing to Grew"))
    await wtLoc(bot, job, { ids: WT_LOC_SWING_IN, stand: WT_SWING_STAND, itemId: WT_ROPE, label: "tying the rope to the tree", radius: 1, done: () => wtOnIsland(localTile()) });
  return false;
}

async function wtPickBerries(bot, job, want) {
  for (const spot of WT_BERRIES) {
    if (invCountById(WT_JANGER) >= want || invFree() === 0)
      return;
    const berry = GroundItems.query().where((g) => !!g && g.id === WT_JANGER).withinOf(spot, 1).nearest();
    if (!berry)
      continue;
    if (!isWithinTile(spot, 1))
      await walkNear(spot, 1, false);
    const before = invCountById(WT_JANGER);
    bot.status = "Watch Tower: picking up jangerberries";
    await interactAny(berry, ["Take"]);
    await Execution.delayUntil(() => invCountById(WT_JANGER) > before, 5000);
  }
}

// Grew is seen twice: he asks for the tooth, then takes it. Berries for the potion on the way.
async function wtGrew(bot, job, F, matchers = []) {
  if (!await wtToIsland(bot, job, F))
    return null;
  if (!await wtRoom(bot, 2))
    return null;
  const said = await wtTalk(bot, job, WT_NPC_GREW, WT_GREW, matchers, "Grew", 10);
  if (said === null)
    return null;
  if (said && /that'll annoy gorad/.test(said))
    job.data.grewDone = true;
  if (said && /knock one of his teeth out/.test(said))
    job.data.grewTask = true;
  if (said && /stupid morsel, i have another|i suppose just this once/.test(said))
    job.data.grewAsked = true;
  if (said && /does it have our tooth/.test(said) && !wtHas(WT_TOOTH))
    job.data.grewWaits = true;
  if (invCountById(WT_JANGER) < 2 && !wtHasAny([WT_GUAM_JANGER, WT_OGRE_POTION, WT_MAGIC_POTION]))
    await wtPickBerries(bot, job, 2);
  return said;
}

async function wtGorad(bot, job) {
  if (!await wtRoom(bot, 1))
    return;
  const res = await questFightAndLoot(bot, {
    npcNames: ["Gorad"], npcIds: [WT_NPC_GORAD], anchorTile: WT_GORAD, radius: 12, minFoodHp: 0.5, retreatHp: 0.3, dialogMatchers: WT_SAFE, needs: 3, label: "Gorad"
  });
  if (res === "retreat_low_hp") {
    bot.log("Watch Tower: out of food against Gorad - back to the bank");
    job.data.kit2 = false;
  }
  if (res === "no_target")
    await walkNear(WT_GORAD, 3, false);
}

async function wtTribes(bot, job, F0) {
  const area = wtArea();
  // The journal lags behind a talk; what the pack holds and what we just watched fill the gap.
  const [part1, part2, part3] = WT_PARTS;
  const F = { ...F0 };
  F.helpedOg = F.helpedOg || wtOwns(bot, part1) || !!job.data.partDone?.[part1];
  F.spokenOg = F.spokenOg || F.helpedOg || wtOwns(bot, WT_TOBAN_KEY) || wtOwns(bot, WT_STOLEN_GOLD);
  F.helpedToban = F.helpedToban || wtOwns(bot, part3) || !!job.data.tobanDone || !!job.data.partDone?.[part3];
  F.spokenToban = F.spokenToban || F.helpedToban || !!job.data.tobanSpoken;
  F.helpedGrew = F.helpedGrew || wtOwns(bot, part2) || !!job.data.grewDone || !!job.data.partDone?.[part2];
  const toothOwned = wtOwns(bot, WT_TOOTH);
  const needTooth = !F.helpedGrew && !toothOwned;
  const needGorad = needTooth && (F.spokenGrew || job.data.grewWaits || job.data.grewTask); // nobody may fight him before Grew asks
  const needToban = !F.helpedToban;
  const needChest = F.spokenOg && !F.helpedOg && !wtHas(WT_STOLEN_GOLD) && wtHas(WT_TOBAN_KEY);

  if (job.data.kit2 === false && area === "camp") { // on the way back to the bank: out of the camp first, whatever it takes
    job.stage = "leave_camp";
    await wtEscape(bot, job, F);
    return "in_progress";
  }
  // One bank trip first: Gorad's fight gear and food, the dragon bones, the rope.
  if (!job.data.kit2 && area === "main" && (needToban || !F.helpedGrew)) {
    job.stage = "tribes_kit";
    const required = [];
    if (needToban && !wtHas(WT_DRAGON_BONES))
      required.push({ id: WT_DRAGON_BONES, qty: 1 });
    if (!F.helpedGrew && !job.data.grewDone && !wtHas(WT_ROPE))
      required.push({ id: WT_ROPE, qty: needTooth && !needGorad ? 2 : 1 });
    if (needTooth) {
      const prep = await questPrepCombatAtBank(bot, { bankTile: WT_BANK, required, optionalFood: 10, keepIds: WT_KEEP, minFood: 3, label: "Watch Tower: Gorad" });
      if (prep === "not_ready")
        return "abort_not_ready";
      if (prep === "missing_items")
        return "abort_missing_items";
      job.data.kit2 = prep === "ready";
      return "in_progress";
    }
    if (!await wtFetch(bot, job, F, required))
      return "in_progress";
    if (required.some((r) => !wtHas(r.id)) && bot.hasAuditedBankOnce)
      return "abort_missing_items";
    job.data.kit2 = true;
    return "in_progress";
  }

  // Og: the key to Toban's chest, and the first part for his gold. A banked key or gold comes out first.
  if (F.spokenOg && !F.helpedOg && !wtHasAny([WT_TOBAN_KEY, WT_STOLEN_GOLD]) && (wtBanked(bot, WT_TOBAN_KEY) || wtBanked(bot, WT_STOLEN_GOLD))) {
    job.stage = "og_bank";
    await wtFetch(bot, job, F, [{ id: WT_STOLEN_GOLD, qty: 1, anyOf: [WT_STOLEN_GOLD, WT_TOBAN_KEY] }]);
    return "in_progress";
  }
  const ogTask = !F.spokenOg || (!F.helpedOg && (wtHas(WT_STOLEN_GOLD) || !wtHas(WT_TOBAN_KEY)));
  const campFirst = area === "camp" && (needChest || needToban || needGorad);
  if (ogTask && !campFirst) {
    job.stage = F.spokenOg ? (wtHas(WT_STOLEN_GOLD) ? "og_gold" : "og_key") : "og";
    if (await wtGo(bot, job, F, WT_OG, 5, "Og") && await wtRoom(bot, 1))
      await wtTalk(bot, job, WT_NPC_OG, WT_OG, wtHas(WT_TOBAN_KEY) ? [] : [/^i have lost the key!/i], "Og");
    return "in_progress";
  }

  // Toban's camp: the chest, Toban (twice: the task, then the bones), Gorad.
  if (needChest || needToban || needGorad) {
    if (!await wtEnterCamp(bot, job, F))
      return "in_progress";
    if (needChest) {
      job.stage = "toban_chest";
      if (await wtRoom(bot, 1))
        await wtLoc(bot, job, { ids: WT_LOC_CHEST, stand: WT_CHEST_STAND, itemId: WT_TOBAN_KEY, label: "Toban's chest", done: () => wtHas(WT_STOLEN_GOLD) });
      return "in_progress";
    }
    if (needToban) {
      if (!wtHas(WT_DRAGON_BONES) && F.spokenToban) {
        if (!wtBanked(bot, WT_DRAGON_BONES) && bot.hasAuditedBankOnce)
          return "abort_missing_items";
        job.data.kit2 = false;
        await wtEscape(bot, job, F);
        return "in_progress";
      }
      job.stage = "toban";
      if (await wtRoom(bot, 1)) {
        const said = await wtTalk(bot, job, WT_NPC_TOBAN, WT_TOBAN, [], "Toban");
        if (said && /toban is glad/.test(said))
          job.data.tobanDone = true;
        if (said && /prove to me your might|did you bring the dragon bone/.test(said))
          job.data.tobanSpoken = true;
      }
      return "in_progress";
    }
    job.stage = "gorad";
    await wtGorad(bot, job);
    return "in_progress";
  }

  // Grew on his island: the task, then the tooth; a relic part and the first crystal.
  if (!F.helpedGrew) {
    job.stage = "grew";
    if (!wtOnIsland(localTile()) && !wtHas(WT_ROPE) && !wtBanked(bot, WT_ROPE) && bot.hasAuditedBankOnce)
      return "abort_missing_items";
    await wtGrew(bot, job, F);
    return "in_progress";
  }
  return null;
}

// Three parts make the relic; the wizard keeps each one he is shown. A part he already has stays in the pack.
async function wtRelic(bot, job, F, p) {
  job.data.partDone ??= {};
  const held = WT_PARTS.find((id) => wtHas(id) && !job.data.partDone[id]);
  if (held) {
    job.stage = "relic_part";
    const said = await wtGiveWizard(bot, job, F, p, held);
    if (said === null)
      return "in_progress";
    if (!wtHas(held) || /already have that part/.test(said))
      job.data.partDone[held] = true;
    if (wtHas(WT_RELIC))
      questSetProgress(job, 3);
    return "in_progress";
  }
  const banked = WT_PARTS.filter((id) => !wtHas(id) && wtBanked(bot, id) && !job.data.partDone[id]);
  if (banked.length > 0) {
    job.stage = "relic_bank";
    await wtFetch(bot, job, F, banked.map((id) => ({ id, qty: 1 })));
    return "in_progress";
  }
  // Every tribe helped, no part left, no relic: each tribe hands out a copy of its part, and the wizard sorts them.
  job.stage = "relic_copies";
  const [og, grew, toban] = WT_PARTS;
  if (!job.data.partDone[og]) {
    if (await wtGo(bot, job, F, WT_OG, 5, "Og") && await wtRoom(bot, 1)) {
      const said = await wtTalk(bot, job, WT_NPC_OG, WT_OG, [/^i have lost the relic part you gave me\./i], "Og");
      if (said !== null && !wtHas(og))
        job.data.partDone[og] = true;
    }
    return "in_progress";
  }
  if (!job.data.partDone[toban]) {
    if (await wtEnterCamp(bot, job, F) && await wtRoom(bot, 1)) {
      const said = await wtTalk(bot, job, WT_NPC_TOBAN, WT_TOBAN, [/^i can't find the relic part you gave me\./i], "Toban");
      if (said !== null && !wtHas(toban))
        job.data.partDone[toban] = true;
    }
    return "in_progress";
  }
  if (!job.data.partDone[grew]) {
    if (!wtOnIsland(localTile()) && !wtOwns(bot, WT_ROPE) && bot.hasAuditedBankOnce)
      return "abort_missing_items";
    const said = await wtGrew(bot, job, F, [/^i've lost the relic part you gave me\./i]);
    if (said !== null && !wtHas(grew))
      job.data.partDone[grew] = true; // Grew offers no copy once the wizard holds his part
    return "in_progress";
  }
  job.data.partDone = {};
  job.data.relicRounds = (job.data.relicRounds ?? 0) + 1;
  if (job.data.relicRounds > 2) {
    bot.log("Watch Tower: three parts handed in twice and still no relic");
    return "abort";
  }
  bot.log("Watch Tower: the wizard has every part but gave no relic - asking him");
  await wtWizard(bot, job, F, p);
  return "in_progress";
}

// ---- Stage 4 and 5: into Gu'Tanoth, the rock cake, the chasm, the riddle ------------------------------------------
async function wtToLowerCity(bot, job, F) {
  const area = wtArea();
  if (area === "south")
    return true;
  if (area !== "main") {
    await wtEscape(bot, job, F);
    return false;
  }
  if (F.marketPaid) {
    if (await wtGo(bot, job, F, WT_BATTLEMENT_WEST, 1, "the battlement"))
      await wtLoc(bot, job, { ids: WT_LOC_BATTLEMENT, stand: WT_BATTLEMENT_WEST, op: "Climb-over", label: "the battlement", done: () => wtInSouth(localTile()) });
    return false;
  }
  if (!wtHas(WT_ROCK_CAKE)) {
    job.stage = "rock_cake";
    if (!await wtGo(bot, job, F, WT_STALL_STAND, 0, "the rock cake stall") || !await wtRoom(bot, 1))
      return false;
    const stall = Locs.query().where((l) => !!l && l.id === WT_LOC_STALL).withinOf(WT_STALL_STAND, 3).nearest();
    if (!stall) {
      await Execution.delayTicks(4); // the counter is empty for 12 ticks after a theft
      return false;
    }
    bot.status = "Watch Tower: stealing a rock cake";
    await interactAny(stall, ["Steal-From"]);
    await Execution.delayUntil(() => wtHas(WT_ROCK_CAKE) || ChatDialog.isOpen(), 5000);
    if (ChatDialog.isOpen()) {
      await wtDialog(bot, [], "Ogre trader");
      questNoteFailure(bot, job.data, "stall", "Watch Tower: rock cake stall (trader too close)");
    }
    return false;
  }
  job.stage = "battlement_guard";
  if (!await wtGo(bot, job, F, WT_BATTLEMENT_WEST, 3, "the battlement guard"))
    return false;
  // The journal window ends after 49 lines, so his own words count too.
  job.data.guardTalks = (job.data.guardTalks ?? 0) + 1;
  const said = F.marketAsked && job.data.guardTalks % 3 !== 0
    ? await wtUseOnNpc(bot, job, WT_ROCK_CAKE, WT_NPC_BATTLEMENT, WT_BATTLEMENT_WEST, [], "the battlement guard", 8)
    : await wtTalk(bot, job, WT_NPC_BATTLEMENT, WT_BATTLEMENT_WEST, [], "the battlement guard", 8);
  if (/this time we will let it go/i.test(said ?? ""))
    job.data.marketPaid = true;
  await Execution.delayUntil(() => wtInSouth(localTile()), 6000);
  return false;
}

// Over the chasm to the city guards: 20 coins each way in.
async function wtToCityGuards(bot, job, F) {
  if (wtInPocket(localTile()))
    return true;
  if (wtArea() === "main" && invCountById(COINS_ID) < 2 * WT_JUMP_TOLL) { // after a death the pack is empty
    const banked = bot.cachedBankOnly.get(COINS_ID) ?? 0;
    if (banked + invCountById(COINS_ID) < 2 * WT_JUMP_TOLL)
      job.data.fightNotReady = true; // no money at all: end here instead of climbing to and fro
    else
      await wtFetch(bot, job, F, [{ id: COINS_ID, qty: Math.min(200, banked + invCountById(COINS_ID)) }]);
    return false;
  }
  if (!await wtToLowerCity(bot, job, F))
    return false;
  if (invCountById(COINS_ID) < WT_JUMP_TOLL) {
    await wtEscape(bot, job, F);
    return false;
  }
  job.stage = "chasm";
  await wtLoc(bot, job, { ids: WT_LOC_JUMP_IN, stand: WT_JUMP_STAND, op: "Jump-From", label: "the chasm jump", tolerance: 3, done: () => wtInPocket(localTile()) });
  return false;
}

// ---- Stage 6: the skavid caves ------------------------------------------------------------------------------------
async function wtCaveKit(bot, job, F, extra = []) {
  const area = wtArea();
  if (!wtHas(WT_MAP)) {
    if (wtBanked(bot, WT_MAP) && area !== "pocket") {
      job.stage = "map_bank";
      await wtFetch(bot, job, F, [{ id: WT_MAP, qty: 1 }]);
      return false;
    }
    job.stage = "map_copy";
    if (await wtToCityGuards(bot, job, F) && await wtRoom(bot, 1))
      await wtTalk(bot, job, WT_NPC_CITY_GUARD, WT_CITY_GUARD, [/^i have lost the map you gave me\./i], "the city guard", 10);
    return false;
  }
  if (!wtHasAny(WT_LIGHTS)) {
    if (area === "caves")
      return true; // in the dark cave: leave by the rope first
    if (WT_LIGHTS.some((id) => wtBanked(bot, id))) {
      job.stage = "light_bank";
      await wtFetch(bot, job, F, [{ id: WT_LIGHTS[0], qty: 1, anyOf: WT_LIGHTS }]);
      return false;
    }
    job.stage = "candle";
    if (await wtGo(bot, job, F, WT_CANDLE, 1, "the candle in the Watchtower") && await wtRoom(bot, 1)) {
      const candle = GroundItems.query().where((g) => !!g && WT_LIGHTS.includes(g.id)).withinOf(WT_CANDLE, 3).nearest();
      if (candle) {
        await interactAny(candle, ["Take"]);
        await Execution.delayUntil(() => wtHasAny(WT_LIGHTS), 5000);
      } else {
        bot.status = "Watch Tower: waiting for the candle to come back";
        await Execution.delayTicks(5);
      }
    }
    return false;
  }
  const more = extra.filter((r) => !wtHas(r.id) && wtBanked(bot, r.id));
  if (more.length > 0 && area === "main") {
    await wtFetch(bot, job, F, more);
    return false;
  }
  return true;
}

async function wtEnterCave(bot, job, F, n) {
  const c = WT_CAVES[n];
  const t = localTile();
  if (wtInCaves(t)) {
    if (wtWhichCave(t) === n && wtHasAny(WT_LIGHTS))
      return true;
    await wtLeaveCave(bot, job);
    return false;
  }
  if (n === 6) {
    await wtToCave6(bot, job, F);
    return false;
  }
  if (await wtGo(bot, job, F, c.stand, 1, `skavid cave ${n}`))
    await wtLoc(bot, job, { ids: c.loc, stand: c.stand, op: "Enter", label: `skavid cave ${n}`, done: () => wtInCaves(localTile()) });
  return false;
}

// Cave 6 lies in the south of the city. Try it from the battlement side; if it cannot be reached from there, the east
// gate takes a gold bar (AIOQuester's live runs found the bar needed although the graph looked joined).
async function wtToCave6(bot, job, F) {
  const c = WT_CAVES[6];
  const area = wtArea();
  if (area === "south") {
    if (wtCanReach(c.stand)) {
      await wtLoc(bot, job, { ids: c.loc, stand: c.stand, op: "Enter", label: "skavid cave 6", done: () => wtInCaves(localTile()) });
      return;
    }
    if (!wtInBehindGate(localTile()))
      job.data.cave6Gate = true;
    await wtLeaveSouth(bot, job, F);
    return;
  }
  if (area !== "main") {
    await wtEscape(bot, job, F);
    return;
  }
  if (!job.data.cave6Gate && F.marketPaid) {
    await wtToLowerCity(bot, job, F);
    return;
  }
  await wtEastGate(bot, job, F);
}

const wtInBehindGate = wtBox(2533, 2558, 3000, 3027, 0);

async function wtEastGate(bot, job, F) {
  job.stage = "east_gate";
  if (!wtHas(WT_GOLD_BAR) && !job.data.goldPaid) {
    if (wtBanked(bot, WT_GOLD_BAR)) {
      await wtFetch(bot, job, F, [{ id: WT_GOLD_BAR, qty: 1 }]);
      return;
    }
    if (job.data.gateTried && bot.hasAuditedBankOnce) {
      job.data.noGoldBar = true;
      return;
    }
  }
  if (!await wtGo(bot, job, F, WT_GOLD_GATE_OUT, 2, "the east gate of Gu'Tanoth"))
    return;
  if (wtHas(WT_GOLD_BAR) && !job.data.goldPaid) {
    // The first offer only makes him ask, and he pushes us down the hill; the second pays.
    await wtUseOnNpc(bot, job, WT_GOLD_BAR, WT_NPC_GATE_GOLD, WT_GOLD_GATE_OUT, [], "the east gate guard", 8);
    if (await Execution.delayUntil(() => wtInSouth(localTile()), 5000))
      job.data.goldPaid = true;
    return;
  }
  job.data.gateTried = true;
  if (await wtLoc(bot, job, { ids: WT_LOC_GATE_GOLD, stand: WT_GOLD_GATE_OUT, op: "Open", label: "the east gate", radius: 2, tolerance: 4, done: () => wtInSouth(localTile()) }))
    job.data.goldPaid = true;
}

// The mad skavid says one of four lines at random; each has one reply.
const WT_MAD_REPLIES = [["ar cur", "Gor."], ["bidith ig", "Cur."], ["cur tanath", "Bidith."], ["gor nod", "Tanath."]];
function wtMadPick(options, said) {
  const s = String(said ?? "").toLowerCase();
  let best = null;
  let at = -1;
  for (const [line, reply] of WT_MAD_REPLIES) {
    const i = s.lastIndexOf(line);
    if (i > at) {
      at = i;
      best = reply;
    }
  }
  return best ? options.find((o) => String(o ?? "").trim() === best) ?? null : null;
}

async function wtTakeNightshade(bot, job, cave, want) {
  const spot = WT_NIGHTSHADE_SPOTS[cave];
  if (!spot || invCountById(WT_NIGHTSHADE) >= want)
    return true;
  if (!await wtRoom(bot, 1))
    return false;
  if (!isWithinTile(spot, 1)) {
    await walkNear(spot, 1, false);
    return false;
  }
  const herb = GroundItems.query().where((g) => !!g && g.id === WT_NIGHTSHADE).withinOf(spot, 2).nearest();
  if (!herb) {
    // One was taken already: wait a little for it to grow back, then make do with what we hold.
    job.data.shadeWaits = (job.data.shadeWaits ?? 0) + 1;
    await Execution.delayTicks(5);
    return wtHas(WT_NIGHTSHADE) && job.data.shadeWaits > 24;
  }
  job.data.shadeWaits = 0;
  const before = invCountById(WT_NIGHTSHADE);
  bot.status = "Watch Tower: picking Nightshade";
  await interactAny(herb, ["Take"]);
  await Execution.delayUntil(() => invCountById(WT_NIGHTSHADE) > before, 5000);
  return invCountById(WT_NIGHTSHADE) >= want;
}

async function wtCaves(bot, job, F) {
  if (!await wtCaveKit(bot, job, F, [{ id: WT_GOLD_BAR, qty: 1 }]))
    return;
  const learning = F.learning || !!job.data.learning;
  const n = !learning ? 5 : ([1, 2, 3, 4].find((i) => !F.words[WT_CAVES[i].word] && !job.data[`word${i}`]) ?? 6);
  job.stage = `skavid_cave_${n}`;
  if (!await wtEnterCave(bot, job, F, n))
    return;
  const c = WT_CAVES[n];
  if (!isWithinTile(c.landing, 8))
    await walkNear(c.landing, 3, false);
  if (n === 5) {
    const said = await wtTalk(bot, job, c.npc, c.landing, [], "the scared skavid", 14);
    if (said && /those will gets you started|how are you doing learning our language/.test(said))
      job.data.learning = true;
  } else if (n <= 4) {
    const said = await wtTalk(bot, job, c.npc, c.landing, [new RegExp(`^${c.word}\\.$`, "i")], "a skavid", 14);
    if (said && /already talked to this skavid|understood you/.test(said))
      job.data[`word${n}`] = true;
  } else {
    await wtRoom(bot, 1);
    await wtTalk(bot, job, c.npc, c.landing, [wtMadPick], "the mad skavid", 14);
    if (wtHas(WT_CRYSTALS[1]))
      questSetProgress(job, 7);
    return;
  }
  job.journalDirty = true;
  await wtLeaveCave(bot, job);
}

// ---- Stage 7 and 10: the shamans' enclave -------------------------------------------------------------------------
async function wtGetNightshade(bot, job, F, want) {
  if (wtInCaves(localTile())) {
    const cave = wtWhichCave();
    if ((cave === 2 || cave === 6) && !await wtTakeNightshade(bot, job, cave, want))
      return false;
    if (wtHas(WT_NIGHTSHADE)) {
      await wtLeaveCave(bot, job);
      return false;
    }
  }
  if (!await wtCaveKit(bot, job, F))
    return false;
  job.stage = "nightshade";
  job.data.shadeWaits = 0;
  await wtEnterCave(bot, job, F, 2);
  return false;
}

async function wtEnclaveKit(bot, job, F, required) {
  const hasReq = (r) => (r.anyOf ?? [r.id]).some((id) => wtHas(id));
  if (job.data.encKit && wtFoodCount() >= 3 && required.every(hasReq))
    return true;
  job.stage = "enclave_kit";
  if (!await wtGo(bot, job, F, WT_BANK, 6, "Yanille bank"))
    return false;
  const prep = await questPrepCombatAtBank(bot, { bankTile: WT_BANK, required, optionalFood: WT_ENCLAVE_FOOD, keepIds: WT_KEEP, forceEquipIds: [WT_DFS], minFood: 6, label: "Watch Tower: enclave" });
  if (prep === "not_ready" || prep === "missing_items")
    return prep;
  job.data.encKit = prep === "ready";
  return job.data.encKit;
}

async function wtEnterEnclave(bot, job, F) {
  job.stage = "enclave_guard";
  if (!await wtGo(bot, job, F, WT_ENCLAVE_GUARD, 3, "the enclave guard"))
    return;
  await wtUseOnNpc(bot, job, WT_NIGHTSHADE, WT_NPC_ENCLAVE_GUARD, WT_ENCLAVE_GUARD, [], "the enclave guard", 8);
  if (await Execution.delayUntil(() => wtInEnclave(localTile()), 8000) && Game.autoRetaliateOn())
    Game.setAutoRetaliate(false); // a swing at a shaman draws a 30 damage blast
}

// Inside: six shamans dissolved with the magic potion (the sixth leaves crystal 3), the rock mined, then out.
async function wtInsideEnclave(bot, job, F) {
  if (Game.autoRetaliateOn())
    Game.setAutoRetaliate(false);
  if (wtFoodCount() === 0 && Skills.hpFraction() < 0.5) {
    job.stage = "enclave_retreat";
    job.data.encKit = false;
    await wtLeaveEnclave(bot, job);
    return;
  }
  const left = job.data.allKilled ? 0 : (F.killsLeft ?? 6);
  if (left > 0) {
    if (!wtHas(WT_MAGIC_POTION)) {
      job.stage = "enclave_no_potion";
      await wtLeaveEnclave(bot, job);
      return;
    }
    if (Skills.level("magic") < 14) {
      bot.log("Watch Tower: Magic 14 is needed to use the potion");
      await wtLeaveEnclave(bot, job);
      return;
    }
    job.stage = `shamans_${left}`;
    if (!await wtRoom(bot, 2))
      return;
    const shaman = Npcs.query().where((n) => !!n && n.id === WT_NPC_SHAMAN).within(16).nearest();
    if (!shaman) {
      const i = (job.data.shamanSpot ?? 0) % WT_SHAMAN_SPOTS.length;
      if (isWithinTile(WT_SHAMAN_SPOTS[i], 3))
        job.data.shamanSpot = i + 1;
      else
        await walkNear(WT_SHAMAN_SPOTS[i], 2, false);
      return;
    }
    const potion = findQuestItem(WT_MAGIC_POTION);
    bot.status = "Watch Tower: dissolving an ogre shaman";
    await potion.useOn(shaman);
    await Execution.delayUntil(() => !wtNpcNear(WT_NPC_SHAMAN, shaman.tile(), 0) || ChatDialog.isOpen(), 9000);
    if (ChatDialog.isOpen()) {
      const said = await wtDialog(bot, [], "Ogre shaman");
      if (/only one more left|thats five/.test(said))
        job.data.fiveDown = true;
    }
    if (wtHas(WT_CRYSTALS[2]) || !wtHas(WT_MAGIC_POTION))
      job.data.allKilled = true; // the sixth shaman leaves crystal 3 and takes the potion
    job.journalDirty = true;
    return;
  }
  if (!wtOwns(bot, WT_CRYSTALS[3])) {
    job.stage = "rock_of_dalgroth";
    if (!wtHasAny(WT_PICKAXES)) {
      await wtLeaveEnclave(bot, job);
      return;
    }
    if (await wtRoom(bot, 1))
      await wtLoc(bot, job, { ids: WT_LOC_ROCK, stand: WT_ROCK_STAND, op: "Mine", label: "the Rock of Dalgroth", radius: 2, tolerance: 4, waitMs: 15000, done: () => wtHas(WT_CRYSTALS[3]) });
    return;
  }
  if (!wtOwns(bot, WT_CRYSTALS[2])) {
    job.stage = "shaman_robe";
    if (!await wtRoom(bot, 2))
      return;
    const robe = findQuestItem(WT_ROBE);
    if (robe) {
      await interactAny(robe, ["Search"]);
      await Execution.delayUntil(() => wtHas(WT_CRYSTALS[2]), 5000);
      if (!wtHas(WT_CRYSTALS[2]))
        questNoteFailure(bot, job.data, "robe", "Watch Tower: shaman robe");
      return;
    }
    if (!isWithinTile(WT_ROBE_TILE, 2)) {
      await walkNear(WT_ROBE_TILE, 1, false);
      return;
    }
    const lying = GroundItems.query().where((g) => !!g && g.id === WT_ROBE).withinOf(WT_ROBE_TILE, 4).nearest();
    if (lying) {
      await interactAny(lying, ["Take"]);
      await Execution.delayUntil(() => wtHas(WT_ROBE), 5000);
    } else {
      await Execution.delayTicks(5);
    }
    return;
  }
  job.stage = "leave_enclave";
  await wtLeaveEnclave(bot, job);
}

// ---- Stage 9: the ogre potion -------------------------------------------------------------------------------------
// Guam into water, jangerberries into that, ground bat bones last; any other order explodes and wastes both.
async function wtCombine(bot, useId, ontoId, outId) {
  const a = findQuestItem(useId);
  const b = findQuestItem(ontoId);
  if (!a || !b)
    return false;
  bot.status = `Watch Tower: mixing ${a.name} into ${b.name}`;
  await a.useOn(b);
  await Execution.delayUntil(() => wtHas(outId), 5000);
  if (ChatDialog.isOpen())
    await wtDialog(bot, [], "Herblore");
  return wtHas(outId);
}

async function wtBrew(bot, job, F, p) {
  if (wtHas(WT_MAGIC_POTION)) {
    questSetProgress(job, 10);
    job.data.allKilled = false;
    return "in_progress";
  }
  if (wtHas(WT_OGRE_POTION)) {
    job.stage = "infuse_potion";
    await wtGiveWizard(bot, job, F, p, WT_OGRE_POTION);
    if (wtHas(WT_MAGIC_POTION)) {
      questSetProgress(job, 10);
      job.data.allKilled = false;
    }
    return "in_progress";
  }
  if (wtBanked(bot, WT_OGRE_POTION) || wtBanked(bot, WT_MAGIC_POTION)) {
    await wtFetch(bot, job, F, [{ id: WT_OGRE_POTION, qty: 1, anyOf: [WT_MAGIC_POTION, WT_OGRE_POTION] }]);
    return "in_progress";
  }
  if (!wtHas(WT_GUAM_JANGER) && wtBanked(bot, WT_GUAM_JANGER)) {
    await wtFetch(bot, job, F, [{ id: WT_GUAM_JANGER, qty: 1 }]);
    return "in_progress";
  }
  if (Skills.level("herblore") < 14)
    return "abort_not_ready";
  job.stage = "brew_potion";
  const midBrew = wtHas(WT_GUAM_JANGER);
  const reqs = [];
  if (!midBrew) {
    reqs.push(wtHas(WT_GUAM_UNF) || wtBanked(bot, WT_GUAM_UNF) ? { id: WT_GUAM_UNF, qty: 1 } : { id: WT_GUAM, qty: 1 });
    if (!wtHas(WT_GUAM_UNF) && !wtBanked(bot, WT_GUAM_UNF))
      reqs.push({ id: WT_VIAL_WATER, qty: 1 });
    reqs.push({ id: WT_JANGER, qty: 1 });
  }
  reqs.push(wtHas(WT_GROUND_BONES) || wtBanked(bot, WT_GROUND_BONES) ? { id: WT_GROUND_BONES, qty: 1 } : { id: WT_BAT_BONES, qty: 1 });
  if (!wtHas(WT_GROUND_BONES) && !wtBanked(bot, WT_GROUND_BONES))
    reqs.push({ id: WT_PESTLE, qty: 1 });
  if (!await wtFetch(bot, job, F, reqs))
    return "in_progress";
  const lacking = reqs.filter((r) => !wtHas(r.id));
  if (lacking.length > 0) {
    // Jangerberries grow on Grew's island; everything else comes from the bank.
    if (lacking.every((r) => r.id === WT_JANGER) && (wtOwns(bot, WT_ROPE) || wtOnIsland(localTile()))) {
      job.stage = "jangerberries";
      if (await wtToIsland(bot, job, F))
        await wtPickBerries(bot, job, 1);
      return "in_progress";
    }
    bot.log(`Watch Tower: still without ${lacking.map((r) => r.id).join(", ")} for the potion`);
    return bot.hasAuditedBankOnce && (job.data.brewMisses = (job.data.brewMisses ?? 0) + 1) >= 3 ? "abort_missing_items" : "in_progress";
  }
  if (!wtHas(WT_GROUND_BONES) && !await wtCombine(bot, WT_PESTLE, WT_BAT_BONES, WT_GROUND_BONES))
    return "in_progress";
  if (!midBrew && !wtHas(WT_GUAM_UNF) && !await wtCombine(bot, WT_GUAM, WT_VIAL_WATER, WT_GUAM_UNF))
    return "in_progress";
  if (!wtHas(WT_GUAM_JANGER) && !await wtCombine(bot, WT_JANGER, WT_GUAM_UNF, WT_GUAM_JANGER))
    return "in_progress";
  await wtCombine(bot, WT_GROUND_BONES, WT_GUAM_JANGER, WT_OGRE_POTION);
  return "in_progress";
}

// ---- Stage 10: lost crystals come back from where they were found --------------------------------------------------
async function wtRecoverCrystal(bot, job, F, p, i) {
  const id = WT_CRYSTALS[i];
  job.stage = `crystal_${i + 1}`;
  if (i === 0) {
    if (!wtOnIsland(localTile()) && !wtOwns(bot, WT_ROPE) && bot.hasAuditedBankOnce)
      return "abort_missing_items";
    await wtGrew(bot, job, F, [/^i've lost the crystal you gave me\./i]);
    return "in_progress";
  }
  if (i === 1) {
    if (!await wtCaveKit(bot, job, F, [{ id: WT_GOLD_BAR, qty: 1 }]))
      return "in_progress";
    if (await wtEnterCave(bot, job, F, 6) && await wtRoom(bot, 1)) {
      await wtTalk(bot, job, WT_CAVES[6].npc, WT_CAVES[6].landing, [/^but i've lost it!/i], "the mad skavid", 14);
      if (wtHas(id))
        await wtLeaveCave(bot, job);
    }
    if (job.data.noGoldBar)
      return "abort_missing_items";
    return "in_progress";
  }
  return null; // 3 and 4 come from inside the enclave
}

export const WATCHTOWER_QUEST = {
  aioId: "watchtower",
  // A restart can skip onFinish after the quest tab already reports completion.
  // Restrict rescue to the copied room and the known landing floors.
  needsTowerExit(t, continuing) {
    return !!t && ((t.level === 2 && Math.abs(t.x - WT_MIRROR_LADDER.x) <= 12
      && Math.abs(t.z - WT_MIRROR_LADDER.z) <= 12)
      || (continuing && wtInTowerBox(t) && (t.level === 1 || t.level === 2)));
  },
  async recoverTowerExit(bot) {
    await wtLeaveTower(bot, { data: {}, journalDirty: false });
  },
  name: "Watch Tower",
  allowCrossWwm: false,
  side: "west",

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("watchtower");
    if (isQuestComplete(status))
      return "complete";
    const started = status !== "not_started";
    let p = started ? questProgress(job, WT_STAGES, 1) : 0;
    if (p === 2 && wtOwns(bot, WT_RELIC))
      p = 3;
    const F = wtFlags(job);
    if (ChatDialog.isOpen()) {
      await wtDialog(bot, [], "Watch Tower");
      job.journalDirty = true;
      return "in_progress";
    }
    if (await wtSustain(bot))
      return "in_progress";
    const area = wtArea();
    if (area !== "enclave" && !Game.inCombat() && !Game.autoRetaliateOn())
      Game.setAutoRetaliate(true);
    // A full pack on open ground: make two slots before anything hands an item over.
    if (area === "main" && invFree() < 2 && p < 13) {
      job.stage = "room";
      await wtRoom(bot, 3);
      return "in_progress";
    }

    // ---- Start and evidence ----
    if (p === 0) {
      job.stage = "start";
      if (Skills.level("agility") < 18)
        return "abort_not_ready";
      const said = await wtWizard(bot, job, F, 0);
      if (said && /i would be happy to/.test(said))
        questSetProgress(job, 1);
      return "in_progress";
    }
    if (p === 1) {
      if (!wtHas(WT_FINGERNAILS)) {
        job.stage = "bush";
        if (await wtGo(bot, job, F, WT_BUSH, 1, "the bush with the fingernails") && await wtRoom(bot, 1))
          await wtLoc(bot, job, { ids: WT_LOC_BUSH, stand: WT_BUSH, op: "Search", label: "the bush by the Watchtower", tolerance: 2, done: () => wtHas(WT_FINGERNAILS) });
        return "in_progress";
      }
      job.stage = "fingernails";
      const said = await wtWizard(bot, job, F, 1);
      if (said && /tribal ogres often dislike/.test(said))
        questSetProgress(job, 2);
      return "in_progress";
    }

    // ---- The tribes and the relic ----
    if (p === 2) {
      const res = await wtTribes(bot, job, F);
      if (res)
        return res;
      return await wtRelic(bot, job, F, p);
    }
    if (p === 3) {
      if (!wtHas(WT_RELIC)) {
        job.stage = "relic";
        if (wtBanked(bot, WT_RELIC))
          await wtFetch(bot, job, F, [{ id: WT_RELIC, qty: 1 }]);
        else
          await wtWizard(bot, job, F, p, [/^i have lost the relic you gave me\./i]);
        return "in_progress";
      }
      job.stage = "relic_gate";
      if (await wtGo(bot, job, F, WT_RELIC_GATE_STAND, 2, "the north-west gate of Gu'Tanoth")) {
        const said = await wtUseOnNpc(bot, job, WT_RELIC, WT_NPC_GATE_RELIC, WT_RELIC_GATE_STAND, [], "the north-west gate guard", 8);
        if ((said && /welcome to gu'tanoth/.test(said)) || (localTile()?.x ?? 9999) <= 2503)
          questSetProgress(job, 4);
      }
      return "in_progress";
    }
    if (p === 4 || p === 5) {
      // The riddle's answer is a death rune; it is taken from stage 4 on, so the riddle itself is never asked.
      if (!wtHas(WT_DEATH_RUNE) || (area !== "pocket" && invCountById(COINS_ID) < 2 * WT_JUMP_TOLL)) {
        job.stage = "city_kit";
        if (area !== "main") {
          await wtEscape(bot, job, F);
          return "in_progress";
        }
        if (!await wtFetch(bot, job, F, [{ id: WT_DEATH_RUNE, qty: 1 }, { id: COINS_ID, qty: WT_PURSE }]))
          return "in_progress";
        if (!wtHas(WT_DEATH_RUNE) || invCountById(COINS_ID) < WT_JUMP_TOLL)
          return bot.hasAuditedBankOnce ? "abort_missing_items" : "in_progress";
      }
      job.stage = "riddle";
      if (!await wtToCityGuards(bot, job, F))
        return "in_progress";
      if (!await wtRoom(bot, 1))
        return "in_progress";
      await wtUseOnNpc(bot, job, WT_DEATH_RUNE, WT_NPC_CITY_GUARD, WT_CITY_GUARD, [], "the city guard", 10);
      if (wtHas(WT_MAP))
        questSetProgress(job, 6);
      return "in_progress";
    }

    // ---- The skavid caves ----
    if (p === 6) {
      if (job.data.noGoldBar)
        return "abort_missing_items";
      if (invCountById(COINS_ID) < WT_JUMP_TOLL && wtBanked(bot, COINS_ID) && area === "main")
        await wtFetch(bot, job, F, [{ id: COINS_ID, qty: WT_PURSE }]);
      await wtCaves(bot, job, F);
      return "in_progress";
    }

    // ---- Into the enclave once (stage 7 -> 8), the wizard, the potion ----
    if (p === 7) {
      if (area === "enclave") {
        questSetProgress(job, 8);
        return "in_progress";
      }
      if (area === "caves" && invCountById(WT_NIGHTSHADE) < 2 && [2, 6].includes(wtWhichCave())) {
        await wtGetNightshade(bot, job, F, 2);
        return "in_progress";
      }
      if (!wtHas(WT_NIGHTSHADE)) {
        await wtGetNightshade(bot, job, F, 1);
        return "in_progress";
      }
      if (area === "caves") {
        await wtLeaveCave(bot, job);
        return "in_progress";
      }
      const kit = await wtEnclaveKit(bot, job, F, []);
      if (kit === "not_ready")
        return "abort_not_ready";
      if (kit === "missing_items")
        return "abort_missing_items";
      if (kit === true)
        await wtEnterEnclave(bot, job, F);
      return "in_progress";
    }
    if (p === 8) {
      job.stage = "ask_wizard";
      const said = await wtWizard(bot, job, F, p);
      if (said && /i suggest a potion/.test(said))
        questSetProgress(job, 9);
      return "in_progress";
    }
    if (p === 9) {
      if (area !== "main" && area !== "tower") {
        await wtEscape(bot, job, F);
        return "in_progress";
      }
      return await wtBrew(bot, job, F, p);
    }

    // ---- Stage 10: shamans, rock, robe; then the crystals to the wizard ----
    if (p === 10) {
      if (area === "enclave") {
        await wtInsideEnclave(bot, job, F);
        return "in_progress";
      }
      job.data.encKit = job.data.encKit && wtFoodCount() >= 3;
      const killsLeft = job.data.allKilled ? 0 : (F.killsLeft ?? 6);
      const needInside = killsLeft > 0 || !wtOwns(bot, WT_CRYSTALS[2]) || !wtOwns(bot, WT_CRYSTALS[3]);
      if (needInside) {
        if (killsLeft > 0 && !wtHas(WT_MAGIC_POTION)) {
          if (area !== "main" && area !== "tower") {
            await wtEscape(bot, job, F);
            return "in_progress";
          }
          return await wtBrew(bot, job, F, p);
        }
        if (!wtHas(WT_NIGHTSHADE)) {
          await wtGetNightshade(bot, job, F, 1);
          return "in_progress";
        }
        if (area !== "main") {
          await wtEscape(bot, job, F);
          return "in_progress";
        }
        const required = [];
        if (killsLeft > 0)
          required.push({ id: WT_MAGIC_POTION, qty: 1 });
        if (!wtOwns(bot, WT_CRYSTALS[3]))
          required.push({ id: WT_PICKAXES[5], qty: 1, anyOf: WT_PICKAXES });
        const kit = await wtEnclaveKit(bot, job, F, required);
        if (kit === "not_ready")
          return "abort_not_ready";
        if (kit === "missing_items")
          return "abort_missing_items";
        if (kit === true)
          await wtEnterEnclave(bot, job, F);
        return "in_progress";
      }
      // All four found: the banked ones come out, the lost ones are fetched again, then the wizard.
      const lost = WT_CRYSTALS.findIndex((id) => !wtOwns(bot, id));
      if (lost >= 0) {
        const res = await wtRecoverCrystal(bot, job, F, p, lost);
        if (res)
          return res;
      }
      if (WT_CRYSTALS.some((id) => !wtHas(id))) {
        job.stage = "crystals_bank";
        await wtFetch(bot, job, F, WT_CRYSTALS.filter((id) => !wtHas(id)).map((id) => ({ id, qty: 1 })));
        return "in_progress";
      }
      job.stage = "crystals_to_wizard";
      const said = await wtWizard(bot, job, F, p);
      if (said && /throw the lever/.test(said))
        questSetProgress(job, 11);
      return "in_progress";
    }

    // ---- Stage 11: the lever, with all four crystals in the pack ----
    if (WT_CRYSTALS.some((id) => !wtHas(id))) {
      job.stage = "crystals_for_lever";
      if (WT_CRYSTALS.some((id) => !wtHas(id) && wtBanked(bot, id))) {
        await wtFetch(bot, job, F, WT_CRYSTALS.filter((id) => !wtHas(id)).map((id) => ({ id, qty: 1 })));
        return "in_progress";
      }
      bot.log("Watch Tower: a crystal is missing at the lever stage - nothing in the quest gives one back now");
      return "abort_missing_items";
    }
    job.stage = "lever";
    if (await wtToWizard(bot, job, F, p) && await wtRoom(bot, 2))
      await wtLoc(bot, job, { ids: WT_LOC_LEVER, stand: WT_LEVER_STAND, op: "Pull", label: "the Watchtower lever", tolerance: 3, waitMs: 12000, done: () => wtInMirror(localTile()) });
    return "in_progress";
  },

  // The lever teleports into a copy of the tower at 2928,4715 that no walker knows; read the scroll and climb out.
  async onFinish(bot) {
    const job = { data: {}, journalDirty: false };
    for (let i = 0; i < 4 && ChatDialog.isOpen(); i++)
      await wtDialog(bot, [], "Watch Tower");
    const scroll = findQuestItem(WT_SCROLL);
    if (scroll) {
      await interactAny(scroll, ["Read"]);
      await Execution.delayTicks(2);
      for (let i = 0; i < 4 && ChatDialog.isOpen(); i++)
        await wtDialog(bot, [], "Spell scroll");
      questCloseWindow(bot);
    }
    for (let i = 0; i < 6 && wtArea() !== "main"; i++) {
      const a = wtArea();
      if (a === "mirror" || a === "tower")
        await wtLeaveTower(bot, job);
      else if (a === "enclave")
        await wtLeaveEnclave(bot, job);
      else if (a === "caves")
        await wtLeaveCave(bot, job);
      else
        break;
    }
    if (!Game.autoRetaliateOn())
      Game.setAutoRetaliate(true);
  }
};
