// src/quests/touristtrap.js: The Tourist Trap — 2 QP, two picks of 4,650 xp (Agility here), bronze darts unlocked
// Stages, ids, tiles and dialogue from the 289 content (quest_desertrescue, area_desert, area_alkharid/shantay_pass).
import { ChatDialog, Equipment, Execution, Game, GroundItems, Inventory, Locs, Npcs, Reachability, Shop, Skills, Tile } from "@rs2b0t/api";
import { interactAny, invCoins, invCountById, invFree, isWithinTile, localTile, rethrowStop, safeShopBuy, waitForShopStock, walkNear } from "../core/abiHelpers.js";
import { COINS_ID } from "../data/items.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { climbTransition, findQuestItem, findQuestLoc, questCloseWindow, questFightAndLoot, questFitForFight, questHasAnyGearOrWeapon, questMainModal, questNoteFailure, questPrepCombatAtBank, questProgress, questSetProgress, questStripGearAtBank, sustainQuestHp, questWalkedTo } from "./helpers.js";

// ---- Items (desertrescue.obj, 289 obj pack) ------------------------------------------------------
const TRAP_DESERT_IDS = [1833, 1835, 1837]; // shirt, robe, boots
const TRAP_SLAVE_IDS = [1844, 1845, 1846]; // Slaves' shirt, Slave robe, Slave boots
const TRAP_SKIN_IDS = [1823, 1825, 1827, 1829]; // Waterskin(4) .. Waterskin(1)
const TRAP_EMPTY_SKIN = 1831;
const TRAP_METAL_KEY = 1839;
const TRAP_CELL_KEY = 1840;
const TRAP_BARREL = 1841;
const TRAP_ANA = 1842;
const TRAP_DISCLAIMER = 1848;
const TRAP_DART = 1849;
const TRAP_PLANS = 1850;
const TRAP_PINEAPPLE = 1851;
const TRAP_BEDOBIN_KEY = 1852;
const TRAP_TIP = 1853;
const TRAP_PASS = 1854;
const TRAP_ROCK = 1855; // "Rock" from the punishment mine; ore rocks share the name, so count by id
const TRAP_BAR = 2349;
const TRAP_FEATHER = 314;
const TRAP_HAMMER = 2347;
const TRAP_PICKAXE = 1265;
const TRAP_PICKAXE_IDS = [1265, 1267, 1269, 1271, 1273, 1275];
const TRAP_QUEST_IDS = [
  ...TRAP_DESERT_IDS, ...TRAP_SLAVE_IDS, ...TRAP_SKIN_IDS, TRAP_EMPTY_SKIN, TRAP_METAL_KEY, TRAP_CELL_KEY, TRAP_BARREL, TRAP_ANA,
  TRAP_DISCLAIMER, TRAP_DART, TRAP_PLANS, TRAP_PINEAPPLE, TRAP_BEDOBIN_KEY, TRAP_TIP, TRAP_PASS, TRAP_BAR, TRAP_FEATHER, TRAP_HAMMER,
  ...TRAP_PICKAXE_IDS, COINS_ID
];

// Shantay's shop (shantaypass.inv). Prices are the item costs; the estimate below adds a margin.
const TRAP_SHOP = [
  { id: 1833, name: "Desert shirt", cost: 40 }, { id: 1835, name: "Desert robe", cost: 40 }, { id: 1837, name: "Desert boots", cost: 20 },
  { id: 1823, name: "Waterskin(4)", cost: 30 }, { id: TRAP_PASS, name: "Shantay pass", cost: 5 }, { id: TRAP_BAR, name: "Bronze bar", cost: 8 },
  { id: TRAP_FEATHER, name: "Feather", cost: 2 }, { id: TRAP_HAMMER, name: "Hammer", cost: 13 }
];
const TRAP_BRIBE = 100; // the cart driver's price; without it the prison-riot line works too
const TRAP_FOOD = 8;
const TRAP_DART_FEATHERS = 10; // one try at the dart, lost when it fails

// ---- Tiles (m51_47, m51_147, m49_47, m51_48) -------------------------------------------------------
const TRAP_BANK = BANKS_2004.alKharid.tile;
const TRAP_SHANTAY = new Tile(3304, 3123, 0);
const TRAP_PASS_NORTH = new Tile(3302, 3118, 0);
const TRAP_PASS_SOUTH = new Tile(3302, 3114, 0);
const TRAP_IRENA = new Tile(3303, 3113, 0);
const TRAP_CAPTAIN = new Tile(3270, 3029, 0);
const TRAP_GATE_OUT = new Tile(3271, 3029, 0);
const TRAP_GATE_IN = new Tile(3275, 3029, 0);
const TRAP_SLAVE = new Tile(3302, 3016, 0);
const TRAP_MINE_DOOR = new Tile(3301, 3035, 0);
const TRAP_LADDER = new Tile(3290, 3036, 0);
const TRAP_LADDER_TOP = new Tile(3290, 3036, 1);
const TRAP_BOOKCASE = new Tile(3284, 3032, 1);
const TRAP_SIAD_TILE = new Tile(3291, 3032, 1);
const TRAP_CHEST_STAND = new Tile(3292, 3034, 1); // north of the chest, out of the captain's way
const TRAP_DESK = new Tile(3290, 3033, 1);
const TRAP_WINCH = new Tile(3280, 3018, 0);
const TRAP_TOP_BARREL = new Tile(3281, 3017, 0);
const TRAP_CART = new Tile(3286, 3023, 0);
const TRAP_CELL = new Tile(3285, 3034, 0);
const TRAP_AL_SHABIM = new Tile(3171, 3025, 0);
const TRAP_TENT_DOOR = new Tile(3169, 3045, 0);
const TRAP_ANVIL = new Tile(3171, 3048, 0);
const TRAP_MINE_EXIT = new Tile(3278, 9427, 0);
const TRAP_CAVE_OUTER = new Tile(3278, 9415, 0);
const TRAP_CAVE_INNER = new Tile(3286, 9415, 0);
const TRAP_LOWER_CART = new Tile(3302, 9417, 0);
const TRAP_LIFT = new Tile(3292, 9422, 0);
const TRAP_DEEP_CART = new Tile(3319, 9431, 0);
const TRAP_ANA_TILE = new Tile(3302, 9466, 0);
const TRAP_UNDER_CELL = new Tile(3288, 9437, 0);

// ---- Locs (289 loc pack) --------------------------------------------------------------------------
const TRAP_LOC = {
  pass: [4031], gate: [2673, 2674], mineDoor: [2675, 2676], mineExit: [2690, 2691], cave: [2698, 2699],
  ladderUp: [1747], ladderDown: [1746], bookcase: [2678], desk: [2679], chest: [2677], anvil: [2672], tentDoor: [2700],
  emptyBarrel: [2681], fullBarrel: [2680], mineCart: [2684], lift: [2668], winch: [2667], cart: [2682], window: [2683],
  rocks: [2694, 2695, 2696], lastRock: [2697], punishGate: [2685, 2686], punishRock: [2704]
};
const TRAP_CAPTAIN_ID = 830;
const TRAP_SLAVE_IDS_NPC = [825, 826]; // Male slave, Escaping slave
const TRAP_ANA_ID = 822;

// ---- Journal (desertrescue_journal.rs2) -----------------------------------------------------------
// The journal keeps every finished step struck through, so each pattern is a line only its stage (or a later one) shows.
const TRAP_STAGES = [
  [27, /talk to irena at the shantay pass for my reward/],
  [19, /out of this mine camp!/],
  [18, /find some way of getting ana out/],
  [17, /i am sure ana is down here somewhere/],
  [16, /now i have a pineapple|seem to have misplaced it/],
  [15, /i've made a prototype dart/],
  [14, /made the prototype dart tip/],
  [13, /if i make him a prototype/],
  [12, /stolen the plans/],
  [11, /if i can steal the plans/],
  [10, /my way was blocked by a guard/],
  [9, /head deeper into the mine/],
  [8, /head into the mine and look for ana/],
  [7, /trade my desert robes/],
  [6, /undo the locks on the slave/],
  [5, /look around this desert mining camp/],
  [4, /inside a desert mining camp/],
  [3, /ana must be around here somewhere/],
  [1, /head into the desert and search for ana/]
];

// ---- Dialogue ---------------------------------------------------------------------------------------
const TRAP_IRENA_START = [/^what's the matter\?/i, /^is there a reward if i get her back\?/i, /^okay irena, calm down/i];
const TRAP_CAPTAIN_DUEL = [/^wow! a real captain!/i, /^i'd love to work for a tough guy/i, /^can't i do something for a strong captain/i, /^sorry sir, i don't think i can do that/i, /^it's a funny captain who can't fight/i, /^i've some information for you about al zaba/i];
const TRAP_SLAVE_TALK = [/^i've just arrived\./i, /^oh yes, that sounds interesting\./i, /^what's that then\?/i, /^i can try to undo them for you\./i, /^it's funny you should say that/i, /^yeah,? okay, let's give it a go\./i, /^yeah i'll give it another go\./i, /^yes, i'll trade\./i];
const TRAP_CAVE_GUARD = [/^i'd like to mine in a different area\./i, /^yes sir, you're quite right sir\./i, /^yes sir, we understand each other perfectly\./i];
const TRAP_SHABIM = [/^i've lost the key and the plans!/i, /^i've lost the key!/i, /^i am looking for a pineapple\./i, /^yes, i'm interested\./i, /^yes, i'm very interested\./i, /^yes, i'm kind of curious\./i, /^goodbye!/i];
const TRAP_SIAD = [/^i wanted to have a chat\?/i, /^you seem to have a lot of books!/i, /^so, you're interested in sailing\?/i, /^i could tell by the cut of your jib\./i];
const TRAP_LIFT_TALK = [/^yes please\./i, /^i said you were very gregarious!/i];
const TRAP_DRIVER_PAY = [/^nice cart\./i, /^one wagon wheel says/i, /^'?one good turn deserves another/i, /^fired\.\.\. no, shot perhaps!/i, /^in for a penny/i, /^well, you see, it's like this/i, /^there's ten gold in it for you/i, /^a hundred it is!/i];
const TRAP_DRIVER_RIOT = [...TRAP_DRIVER_PAY.slice(0, 6), /^prison riot in ten minutes/i, /^you can't leave me here, i'll get killed!/i];
const TRAP_REWARD = [/^agility\.?$/i];
// Prompts that come up by themselves: the pass poster, the cell window and the escape rocks, the anvil, the carts.
const TRAP_PROMPTS = [/^yeah, that poster doesn't scare me!/i, /^yes, i'll bend the bar/i, /^yes, i'll give it a try\./i, /^yes, i'd like to try\./i, /^yes, of course\./i, /^yes, i'll get on\./i];
// Everything the module ever answers. Nothing outside it is ever picked: a wrong line here ends in the cell.
const TRAP_SAFE = [...TRAP_PROMPTS, ...TRAP_IRENA_START, ...TRAP_CAPTAIN_DUEL, ...TRAP_SLAVE_TALK, ...TRAP_CAVE_GUARD, ...TRAP_SHABIM, ...TRAP_SIAD, ...TRAP_LIFT_TALK, ...TRAP_REWARD];

// ---- Where we are ---------------------------------------------------------------------------------
// The cells sit inside the camp and mine boxes, so they are tested first. Boxes after AIOQuester's, checked against the
// maps. "jail" covers the cell and the escarpment below its window, down to the last of the four escape rocks.
function trapArea(t = localTile()) {
  if (!t)
    return "unknown";
  const { x, z } = t;
  const level = t.level ?? 0;
  if (level === 0 && ((x >= 3284 && x <= 3286 && z >= 3032 && z <= 3036) || (x >= 3274 && x <= 3283 && z >= 3032 && z <= 3041)))
    return "jail";
  if (x >= 3274 && x <= 3306 && z >= 3011 && z <= 3043)
    return level === 1 ? "campUpper" : "camp";
  if (level === 0 && x >= 3264 && x <= 3327 && z >= 9408 && z <= 9471) {
    if (x <= 3282)
      return "mineEntrance";
    if (x >= 3285 && x <= 3292 && z >= 9429 && z <= 9452)
      return "underJail";
    return x >= 3315 || z >= 9428 ? "mineDeep" : "mineLower";
  }
  if (level === 0 && x >= 3167 && x <= 3176 && z >= 3046 && z <= 3052)
    return "tent";
  if (level === 0 && x >= 3150 && x <= 3200 && z >= 2990 && z <= 3070)
    return "bedabin";
  if (level === 0 && x >= 3100 && x <= 3450 && z >= 2850 && z <= 3116)
    return "desert";
  return "north";
}

const trapInMine = (area) => area === "mineEntrance" || area === "mineLower" || area === "mineDeep" || area === "underJail";
const trapInCamp = (area) => area === "camp" || area === "campUpper" || area === "jail" || trapInMine(area);

// ---- Items held -----------------------------------------------------------------------------------
const trapHas = (id) => invCountById(id) > 0;
const trapWorn = (id) => Equipment.items().some((i) => i?.id === id);
const trapOwn = (id) => trapHas(id) || trapWorn(id);
const trapBanked = (bot, id) => bot.cachedBankOnly.get(id) ?? 0;
const trapCount = (id) => invCountById(id) + (trapWorn(id) ? 1 : 0);
const trapSlaveOwned = () => TRAP_SLAVE_IDS.every(trapOwn);
const trapSlaveWorn = () => TRAP_SLAVE_IDS.every(trapWorn);
const trapDesertWorn = () => TRAP_DESERT_IDS.every(trapWorn);
const trapDrinks = () => TRAP_SKIN_IDS.reduce((s, id, i) => s + invCountById(id) * (4 - i), 0);
const trapSkins = () => TRAP_SKIN_IDS.reduce((s, id) => s + invCountById(id), 0);
const trapPick = () => Inventory.items().find((i) => i && TRAP_PICKAXE_IDS.includes(i.id)) ?? null;

// Worn things the camp guards object to: a weapon that is not a pickaxe, and any helmet, body, legs, shield or gloves.
function trapForbiddenWorn() {
  return Equipment.items().filter((i) => i && !TRAP_DESERT_IDS.includes(i.id) && !TRAP_SLAVE_IDS.includes(i.id) && !TRAP_PICKAXE_IDS.includes(i.id)
    && !/amulet|necklace|ring\b|cape|cloak|boots/i.test(String(i.name ?? "")));
}

// The least progress the held items prove, used until the journal has been read.
function trapFloor() {
  if (trapHas(TRAP_ANA))
    return 19;
  if (trapHas(TRAP_PINEAPPLE))
    return 16;
  if (trapHas(TRAP_DART))
    return 15;
  if (trapHas(TRAP_TIP))
    return 14;
  if (trapHas(TRAP_PLANS))
    return 12;
  if (trapHas(TRAP_BEDOBIN_KEY))
    return 11;
  if (trapSlaveOwned())
    return 8;
  return trapHas(TRAP_METAL_KEY) ? 4 : 1;
}

// ---- Small actions --------------------------------------------------------------------------------
// Answers only from `matchers` and returns everything that was said. The shared driver starts trying lines on a menu
// it has seen three times; here a wrong line ("I could get you some books!", "Good luck!") ends in the cell, so an
// unknown menu ends the talk instead.
async function trapDialog(bot, matchers = TRAP_SAFE, label = "Tourist Trap") {
  await Execution.delayUntil(() => ChatDialog.isOpen(), 2500);
  const texts = [];
  for (let page = 0; page < 80; page++) {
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
    for (const re of matchers) {
      chosen = options.find((o) => re.test(String(o ?? "").trim()));
      if (chosen)
        break;
    }
    if (!chosen) {
      bot.log(`${label}: no safe answer in [${options.join(" | ")}] - stepping away`);
      const t = localTile();
      if (t)
        await walkNear(new Tile(t.x + 1, t.z, t.level ?? 0), 0, false);
      break;
    }
    await ChatDialog.chooseOption(chosen);
    texts.push(chosen);
    await Execution.delayTicks(2);
  }
  return texts.join(" ");
}

async function trapTalk(bot, ids, tile, matchers, label, radius = 10) {
  const npc = Npcs.query().where((n) => !!n && ids.includes(n.id)).withinOf(tile, radius).nearest();
  if (!npc) {
    if (!isWithinTile(tile, 3))
      await walkNear(tile, 2, false);
    return null;
  }
  bot.status = `Tourist Trap: talking to ${npc.name || label}`;
  if (!await interactAny(npc, ["Talk-to"]))
    return null;
  if (!await Execution.delayUntil(() => ChatDialog.isOpen(), 8000))
    return "";
  return await trapDialog(bot, matchers, label);
}

async function trapUseOnNpc(bot, itemId, ids, tile, matchers, label, radius = 10) {
  const npc = Npcs.query().where((n) => !!n && ids.includes(n.id)).withinOf(tile, radius).nearest();
  const item = findQuestItem(itemId);
  if (!npc || !item) {
    if (!isWithinTile(tile, 3))
      await walkNear(tile, 2, false);
    return null;
  }
  bot.status = `Tourist Trap: using ${item.name} on ${npc.name || label}`;
  await item.useOn(npc);
  await Execution.delayUntil(() => ChatDialog.isOpen() || !trapHas(itemId), 8000);
  return ChatDialog.isOpen() ? await trapDialog(bot, matchers, label) : "";
}

// Clicks a quest loc next to `stand` and reads whatever it says. Null when it could not be reached.
async function trapLoc(bot, ids, stand, op, matchers = TRAP_PROMPTS, label = "loc", tolerance = 4) {
  if (!isWithinTile(stand, 2) || (localTile()?.level ?? 0) !== (stand.level ?? 0)) {
    await walkNear(stand, 1, false);
    if (!questWalkedTo(bot, bot.activeJob?.data, stand, 3, label))
      return null;
  }
  const loc = findQuestLoc({ ids, tile: stand, tolerance });
  if (!loc)
    return null;
  bot.status = `Tourist Trap: ${op} ${loc.name || label}`;
  if (!await interactAny(loc, [op]))
    return null;
  await Execution.delayUntil(() => ChatDialog.isOpen(), 5000);
  return ChatDialog.isOpen() ? await trapDialog(bot, matchers, label) : "";
}

async function trapUseOnLoc(bot, itemId, ids, stand, matchers = TRAP_PROMPTS, label = "loc", tolerance = 4) {
  if (!isWithinTile(stand, 2)) {
    await walkNear(stand, 1, false);
    if (!questWalkedTo(bot, bot.activeJob?.data, stand, 3, label))
      return null;
  }
  const loc = findQuestLoc({ ids, tile: stand, tolerance });
  const item = findQuestItem(itemId);
  if (!loc || !item)
    return null;
  bot.status = `Tourist Trap: using ${item.name} on ${loc.name || label}`;
  await item.useOn(loc);
  await Execution.delayUntil(() => ChatDialog.isOpen() || !trapHas(itemId), 6000);
  return ChatDialog.isOpen() ? await trapDialog(bot, matchers, label) : "";
}

async function trapWear(ids) {
  for (const id of ids) {
    const item = trapWorn(id) ? null : findQuestItem(id);
    if (!item)
      continue;
    await interactAny(item, ["Wear", "Wield"]);
    await Execution.delayUntil(() => trapWorn(id), 2500);
  }
}

// Takes the slave clothes off without a desert set to change into, so the gate guard has nothing to notice.
async function trapUnwear(bot, ids) {
  for (const id of ids) {
    const item = Equipment.items().find((i) => i?.id === id);
    if (!item)
      continue;
    if (invFree() === 0)
      await trapFreeSlots(bot, 1, 0);
    try { await Equipment.unequip(item.name); } catch (err) { rethrowStop(err); }
    await Execution.delayTicks(1);
  }
}

// Junk first, then food. Never a key, a disguise, Ana or the coins.
async function trapFreeSlots(bot, slots, progress) {
  const junk = [TRAP_EMPTY_SKIN, TRAP_DISCLAIMER, TRAP_CELL_KEY];
  if (progress >= 14)
    junk.push(TRAP_HAMMER, TRAP_BAR, TRAP_PLANS);
  if (progress >= 15)
    junk.push(TRAP_FEATHER);
  if (progress >= 19)
    junk.push(TRAP_PASS, ...[...TRAP_SKIN_IDS].reverse());
  for (const id of junk) {
    for (let i = 0; i < 28 && invFree() < slots; i++) {
      const item = findQuestItem(id);
      if (!item)
        break;
      await interactAny(item, ["Drop"]);
      await Execution.delayTicks(1);
    }
  }
  for (let i = 0; i < 28 && invFree() < slots; i++) {
    const food = bot.heldFood();
    if (!food)
      break;
    await food.interact("Eat");
    await Execution.delayTicks(3);
  }
  return invFree() >= slots;
}

// ---- Getting about ---------------------------------------------------------------------------------
async function trapCrossSouth(bot) {
  if (!trapHas(TRAP_PASS))
    return false;
  if (!isWithinTile(TRAP_PASS_NORTH, 2)) {
    bot.status = "Tourist Trap: walking to the Shantay Pass";
    await bot.safeWalkNear(TRAP_PASS_NORTH, 1, "Shantay Pass");
    return false;
  }
  const pass = findQuestLoc({ ids: TRAP_LOC.pass, tile: new Tile(3302, 3116, 0), tolerance: 3 });
  if (pass && await interactAny(pass, ["Go-through"])) {
    await Execution.delayUntil(() => ChatDialog.isOpen() || (localTile()?.z ?? 9999) < 3117, 6000);
    if (ChatDialog.isOpen())
      await trapDialog(bot, TRAP_PROMPTS, "Shantay Pass");
  }
  return await Execution.delayUntil(() => (localTile()?.z ?? 9999) < 3117, 6000);
}

// Going north through the pass is free. With Ana in the pack it is also how she gets home.
async function trapCrossNorth(bot) {
  if (!isWithinTile(TRAP_PASS_SOUTH, 2)) {
    bot.status = "Tourist Trap: walking back to the Shantay Pass";
    await walkNear(TRAP_PASS_SOUTH, 1, false);
    return false;
  }
  const pass = findQuestLoc({ ids: TRAP_LOC.pass, tile: new Tile(3302, 3116, 0), tolerance: 3 });
  if (pass && await interactAny(pass, ["Go-through"])) {
    await Execution.delayUntil(() => ChatDialog.isOpen() || (localTile()?.z ?? 0) >= 3117, 6000);
    if (ChatDialog.isOpen())
      await trapDialog(bot, [...TRAP_REWARD, ...TRAP_PROMPTS], "Shantay Pass");
  }
  return (localTile()?.z ?? 0) >= 3117;
}

async function trapClimbDown(bot) {
  return await climbTransition(bot, { locNames: ["Ladder"], direction: "down", anchorTile: TRAP_LADDER_TOP, targetCheck: (t) => (t?.level ?? 0) === 0, radius: 6, label: "camp ladder" });
}

async function trapClimbUp(bot) {
  return await climbTransition(bot, { locNames: ["Ladder"], direction: "up", anchorTile: TRAP_LADDER, targetCheck: (t) => (t?.level ?? 0) === 1, radius: 6, label: "camp ladder" });
}

// The mine doors take only a full slave outfit; the cave guards search anyone without one.
async function trapEnterMine(bot) {
  if (!trapSlaveWorn()) {
    await trapWear(TRAP_SLAVE_IDS);
    return false;
  }
  await trapLoc(bot, TRAP_LOC.mineDoor, TRAP_MINE_DOOR, "Open", TRAP_PROMPTS, "mine doors", 3);
  return await Execution.delayUntil(() => trapInMine(trapArea()), 6000);
}

async function trapLeaveMine(bot, job) {
  const area = trapArea();
  if (area === "mineDeep")
    return await trapRideCart(bot, job, TRAP_DEEP_CART);
  if (area === "mineLower") {
    await trapCave(bot, false);
    return false;
  }
  if (!trapSlaveWorn())
    await trapWear(TRAP_SLAVE_IDS);
  await trapLoc(bot, TRAP_LOC.mineExit, TRAP_MINE_EXIT, "Open", TRAP_PROMPTS, "mine exit", 3);
  return await Execution.delayUntil(() => trapArea() === "camp", 6000);
}

async function trapCave(bot, inward) {
  if (!trapSlaveWorn()) {
    await trapWear(TRAP_SLAVE_IDS);
    return false;
  }
  const stand = inward ? TRAP_CAVE_OUTER : TRAP_CAVE_INNER;
  await trapLoc(bot, TRAP_LOC.cave, stand, "Walk through", TRAP_PROMPTS, "mine cave", 6);
  return await Execution.delayUntil(() => trapArea() === (inward ? "mineLower" : "mineEntrance"), 6000);
}

// Out of the camp by the main gate. It needs the Metal key both ways; a guard nearby stops anyone in slave clothes.
async function trapLeaveCamp(bot, job) {
  const area = trapArea();
  if (area === "campUpper")
    return await trapClimbDown(bot);
  if (trapInMine(area))
    return await trapLeaveMine(bot, job);
  if (!trapHas(TRAP_METAL_KEY))
    return await trapDeskKeys(bot, job);
  if (TRAP_SLAVE_IDS.some(trapWorn)) {
    if (TRAP_DESERT_IDS.every(trapHas))
      await trapWear(TRAP_DESERT_IDS);
    else
      await trapUnwear(bot, TRAP_SLAVE_IDS);
    return false;
  }
  await trapLoc(bot, TRAP_LOC.gate, TRAP_GATE_IN, "Open", TRAP_PROMPTS, "camp gate", 3);
  return await Execution.delayUntil(() => !trapInCamp(trapArea()), 6000);
}

async function trapEnterCamp(bot) {
  if (!trapDesertWorn() && TRAP_DESERT_IDS.every(trapOwn))
    await trapWear(TRAP_DESERT_IDS);
  await trapLoc(bot, TRAP_LOC.gate, TRAP_GATE_OUT, "Open", TRAP_PROMPTS, "camp gate", 3);
  return await Execution.delayUntil(() => trapInCamp(trapArea()), 6000);
}

// Captain Siad's desk hands out the cell key and the gate key to anyone missing them.
async function trapDeskKeys(bot, job) {
  job.stage = "desk_keys";
  if (trapArea() !== "campUpper")
    return await trapClimbUp(bot);
  if (invFree() < 2)
    await trapFreeSlots(bot, 2, trapFloor());
  await trapLoc(bot, TRAP_LOC.desk, TRAP_DESK, "Search", TRAP_PROMPTS, "Captain Siad's desk", 2);
  await Execution.delayUntil(() => trapHas(TRAP_METAL_KEY), 3000);
  return false;
}

// Walks somewhere south of the pass, out of the camp first when that is not where it is.
async function trapGoDesert(bot, job, tile, radius, label) {
  const area = trapArea();
  if (area === "north")
    return false;
  if (trapInCamp(area) && !trapInCamp(trapArea(tile))) {
    await trapLeaveCamp(bot, job);
    return false;
  }
  if (area === "tent" && trapArea(tile) !== "tent") {
    await trapLoc(bot, TRAP_LOC.tentDoor, new Tile(3169, 3046, 0), "Walk-through", TRAP_PROMPTS, "tent door", 2);
    return false;
  }
  if (isWithinTile(tile, radius))
    return true;
  bot.status = `Tourist Trap: walking to ${label}`;
  await walkNear(tile, Math.min(2, radius), false); // never a teleport: it would take Ana's barrel
  return isWithinTile(tile, radius);
}

// ---- The jails -------------------------------------------------------------------------------------
async function trapEscapeCell(bot, job) {
  job.stage = "escape_cell";
  const t = localTile();
  if (t && t.x >= 3284) {
    await trapLoc(bot, TRAP_LOC.window, TRAP_CELL, "Search", [/^yes, i'll bend the bar/i], "cell window", 3);
    return;
  }
  // Each rock is an Agility roll; a slip costs 7 hitpoints, so climb with room for it.
  if (Skills.effective("hitpoints") <= 10 && !bot.heldFood()) {
    bot.status = "Tourist Trap: resting in the cell before the climb";
    await Execution.delayTicks(10);
    return;
  }
  const here = localTile();
  const rock = Locs.query().where((l) => !!l && TRAP_LOC.rocks.includes(l.id) && l.tile().x < (here?.x ?? 0)).within(10).nearest();
  if (rock) {
    await interactAny(rock, ["Climb-to"]);
    await Execution.delayUntil(() => ChatDialog.isOpen(), 3000);
    if (ChatDialog.isOpen())
      await trapDialog(bot, [/^yes, i'll give it a try\./i], "escape rocks");
    await Execution.delayTicks(3);
    return;
  }
  const last = Locs.query().where((l) => !!l && TRAP_LOC.lastRock.includes(l.id)).within(10).nearest();
  if (last) {
    await interactAny(last, ["Climb down"]);
    await Execution.delayTicks(5);
  } else {
    questNoteFailure(bot, job.data, "rocks", "Tourist Trap: escape rocks");
  }
}

// Fifteen rocks from the punishment mine buy the way out. They do not stack.
async function trapEscapeUnderground(bot, job, progress) {
  job.stage = "punishment_mine";
  const rocks = invCountById(TRAP_ROCK);
  if (rocks >= 15) {
    const gate = Locs.query().where((l) => !!l && TRAP_LOC.punishGate.includes(l.id)).within(16).nearest();
    if (gate) {
      await interactAny(gate, ["Open"]);
      await Execution.delayUntil(() => ChatDialog.isOpen(), 5000);
      await trapDialog(bot, TRAP_PROMPTS, "punishment gate");
      await Execution.delayUntil(() => trapArea() !== "underJail", 4000);
    }
    return;
  }
  if (!trapPick() && !TRAP_PICKAXE_IDS.some(trapWorn)) {
    if (invFree() === 0)
      await trapFreeSlots(bot, 1, progress);
    const spawn = GroundItems.query().where((g) => !!g && g.id === TRAP_PICKAXE).within(20).nearest();
    if (spawn) {
      await interactAny(spawn, ["Take"]);
      await Execution.delayUntil(() => !!trapPick(), 5000);
    } else {
      await walkNear(TRAP_UNDER_CELL, 3, false);
    }
    return;
  }
  if (invFree() < 15 - rocks && !await trapFreeSlots(bot, 15 - rocks, Math.max(progress, 15))) {
    bot.log("Tourist Trap: no room for 15 punishment rocks - dropping the desert clothes");
    for (const id of TRAP_DESERT_IDS) {
      const item = findQuestItem(id);
      if (item && invFree() < 15 - rocks)
        await interactAny(item, ["Drop"]);
    }
  }
  const rock = Locs.query().where((l) => !!l && TRAP_LOC.punishRock.includes(l.id) && Reachability.canReach(l.tile(), { adjacentOk: true })).within(20).nearest();
  if (!rock) {
    await walkNear(TRAP_UNDER_CELL, 3, false);
    await Execution.delayTicks(3);
    return;
  }
  bot.status = `Tourist Trap: mining punishment rocks (${rocks}/15)`;
  await interactAny(rock, ["Mine"]);
  await Execution.delayUntil(() => invCountById(TRAP_ROCK) > rocks, 15000);
}

// ---- North of the pass: bank, shop, cross ----------------------------------------------------------
// What the next trip south has to carry. `held` counts the pack and worn things.
function trapKit(bot, progress) {
  const kit = [];
  const want = (id, qty, shop = true) => kit.push({ id, qty, shop });
  const desertSets = progress <= 7 || (progress >= 8 && !trapSlaveOwned()) ? 2 : 1;
  for (const id of TRAP_DESERT_IDS)
    want(id, desertSets);
  want(TRAP_PASS, progress >= 27 ? 1 : 3);
  if (progress < 19)
    want(1823, 3); // Waterskin(4), counted together with part-drunk ones below
  if (progress <= 13)
    want(TRAP_BAR, 3);
  if (progress <= 14)
    want(TRAP_FEATHER, 3 * TRAP_DART_FEATHERS);
  if (progress <= 13)
    want(TRAP_HAMMER, 1);
  // Quest items only come back out of the bank; their givers hand out no second one while one is banked.
  const recover = [
    [TRAP_METAL_KEY, progress >= 4 && progress < 27], [TRAP_BEDOBIN_KEY, progress === 11], [TRAP_PLANS, progress === 12 || progress === 13],
    [TRAP_TIP, progress === 14], [TRAP_DART, progress === 15], [TRAP_PINEAPPLE, progress === 16], ...TRAP_SLAVE_IDS.map((id) => [id, progress >= 8 && progress < 27])
  ];
  for (const [id, wanted] of recover) {
    if (wanted && !trapOwn(id) && trapBanked(bot, id) > 0)
      want(id, 1, false);
  }
  return kit;
}

function trapHeld(id) {
  if (id === 1823)
    return trapSkins();
  return trapCount(id);
}

const trapShort = (kit) => kit.filter((k) => trapHeld(k.id) < k.qty);

// The captain is the one fight. Until his key is ours, or when it is lost with none in the bank, go armed.
function trapNeedsCaptain(bot, progress) {
  if (progress >= 27)
    return false;
  if (progress <= 3)
    return true;
  return progress < 27 && !trapOwn(TRAP_METAL_KEY) && trapBanked(bot, TRAP_METAL_KEY) === 0;
}

const trapArmed = () => trapForbiddenWorn().some((i) => /sword|scimitar|dagger|mace|axe|warhammer|spear|halberd|whip|staff|bow/i.test(String(i.name ?? "")));

async function trapPackNorth(bot, job, progress) {
  job.stage = "pack";
  const kit = trapKit(bot, progress);
  const fight = trapNeedsCaptain(bot, progress);
  if (!job.data.banked) {
    // Both bank helpers put the pack away first, so the list names everything to come back out: what is held now
    // (keys, plans, disguise), topped up from the bank to what the kit wants, and coins for the shop.
    const keep = new Map();
    for (const id of [TRAP_METAL_KEY, TRAP_BEDOBIN_KEY, TRAP_PLANS, TRAP_TIP, TRAP_DART, TRAP_PINEAPPLE, ...TRAP_SLAVE_IDS, ...TRAP_DESERT_IDS, TRAP_BAR, TRAP_FEATHER, TRAP_HAMMER, TRAP_PASS]) {
      if (trapHeld(id) > 0)
        keep.set(id, trapHeld(id));
    }
    for (const k of kit) {
      if (k.id === 1823)
        continue;
      const want = Math.min(k.qty, trapHeld(k.id) + trapBanked(bot, k.id));
      if (want > (keep.get(k.id) ?? 0))
        keep.set(k.id, want);
    }
    const required = [...keep].map(([id, qty]) => ({ id, qty }));
    const skins = Math.min(3, trapSkins() + TRAP_SKIN_IDS.reduce((s, id) => s + trapBanked(bot, id), 0));
    if (skins > 0 && progress < 19)
      required.push({ id: 1823, anyOf: TRAP_SKIN_IDS, qty: skins });
    const coins = trapCoinsWanted(bot, kit, progress);
    const coinsBanked = trapBanked(bot, COINS_ID);
    if (invCoins() + coinsBanked < coins.need) {
      bot.log(`Tourist Trap: needs ${coins.need} coins, has ${invCoins() + coinsBanked}`);
      return "abort_missing_items";
    }
    required.push({ id: COINS_ID, qty: Math.min(coins.want, invCoins() + coinsBanked) });
    const prep = fight
      ? await questPrepCombatAtBank(bot, { bankTile: TRAP_BANK, required, optionalFood: TRAP_FOOD, keepIds: TRAP_QUEST_IDS, minFood: 4, label: "Tourist Trap combat prep" })
      : await questStripGearAtBank(bot, { bankTile: TRAP_BANK, required, optionalFood: TRAP_FOOD, allowRunes: true, allowIds: TRAP_QUEST_IDS, label: "Tourist Trap strip gear" });
    if (prep === "missing_items")
      return "abort_missing_items";
    if (prep === "not_ready")
      return "abort_not_ready";
    job.data.banked = prep === "ready";
    return "in_progress";
  }
  const toBuy = trapShort(kit).filter((k) => k.shop);
  if (toBuy.length > 0 && !job.data.shopped) {
    job.stage = "shop_shantay";
    if (!isWithinTile(TRAP_SHANTAY, 4)) {
      await bot.safeWalkNear(TRAP_SHANTAY, 2, "Shantay");
      return "in_progress";
    }
    if (!Shop.isOpen()) {
      const shantay = Npcs.query().name("Shantay").within(10).nearest();
      if (shantay && await interactAny(shantay, ["Trade"]))
        await Execution.delayUntil(() => Shop.isOpen(), 5000);
      if (!Shop.isOpen()) {
        if (questNoteFailure(bot, job.data, "shop", "Tourist Trap: Shantay's shop") >= 5)
          return "abort";
        return "in_progress";
      }
    }
    await waitForShopStock(2500);
    for (const k of toBuy) {
      const entry = TRAP_SHOP.find((s) => s.id === k.id);
      const short = k.qty - trapHeld(k.id);
      const stacks = k.id === TRAP_PASS || k.id === TRAP_FEATHER;
      // One slot stays free for the keys and plans that the quest hands out on the way.
      const room = stacks ? (trapHas(k.id) || invFree() > 1 ? short : 0) : Math.min(short, invFree() - 1);
      if (entry && room > 0)
        await safeShopBuy(entry.name, room, [entry.id]);
    }
    try { await Shop.close(); } catch (err) { rethrowStop(err); }
    job.data.shopped = true;
    return "in_progress";
  }
  const missing = trapShort(kit).filter((k) => k.id !== 1823 || trapSkins() === 0);
  if (missing.some((k) => TRAP_DESERT_IDS.includes(k.id) && trapHeld(k.id) < 1) || !trapHas(TRAP_PASS)) {
    bot.log(`Tourist Trap: still short of ${missing.map((k) => k.id).join(", ")} after the shop`);
    job.data.banked = false;
    job.data.shopped = false;
    return questNoteFailure(bot, job.data, "kit", "Tourist Trap: kit") >= 3 ? "abort_missing_items" : "in_progress";
  }
  if (!fight && !trapDesertWorn()) {
    await trapWear(TRAP_DESERT_IDS);
    return "in_progress";
  }
  if (fight && !trapArmed()) {
    job.data.banked = false;
    return "in_progress";
  }
  job.stage = "cross_south";
  if (await trapCrossSouth(bot)) {
    job.data.banked = false;
    job.data.shopped = false;
  }
  return "in_progress";
}

function trapCoinsWanted(bot, kit, progress) {
  let shop = 0;
  for (const k of trapShort(kit)) {
    const entry = TRAP_SHOP.find((s) => s.id === k.id);
    const ids = k.id === 1823 ? TRAP_SKIN_IDS : [k.id];
    const banked = ids.reduce((s, id) => s + trapBanked(bot, id), 0);
    if (entry && k.shop)
      shop += Math.ceil(entry.cost * 1.3) * Math.max(0, k.qty - trapHeld(k.id) - banked);
  }
  const bribe = progress < 26 ? TRAP_BRIBE : 0;
  return { need: shop + 10, want: shop + bribe + 60 };
}

// Reasons to walk back north before the next step, or null.
function trapWhyNorth(bot, job, progress) {
  if (trapHas(TRAP_ANA))
    return null;
  if (job.data.retreat)
    return "food, after running low in the fight";
  if (trapNeedsCaptain(bot, progress) && !trapArmed())
    return "a weapon for the Mercenary Captain";
  if (progress >= 4 && progress < 27 && (trapForbiddenWorn().length > 0 || questHasAnyGearOrWeapon(true, TRAP_QUEST_IDS)))
    return "the bank, to leave weapons and armour before the camp";
  const kit = trapKit(bot, progress);
  const short = trapShort(kit);
  if (short.some((k) => !k.shop))
    return "a quest item from the bank";
  if (short.some((k) => TRAP_DESERT_IDS.includes(k.id)) && progress < 27)
    return "desert clothes";
  if ((progress === 12 || progress === 13) && (!trapHas(TRAP_BAR) || !trapHas(TRAP_HAMMER) || invCountById(TRAP_FEATHER) < TRAP_DART_FEATHERS) && !trapHas(TRAP_TIP))
    return "a bronze bar, ten feathers and a hammer";
  if (progress === 14 && invCountById(TRAP_FEATHER) < TRAP_DART_FEATHERS)
    return "ten feathers";
  if (bot.foodInPack() < 2 && Skills.hpFraction() < 0.5 && bot.foodCount() > 0)
    return "food";
  if (progress < 19 && trapDrinks() === 0 && !trapInCamp(trapArea()))
    return "water";
  return null;
}

// ---- The rescue (journal stages 19-26 all read the same) -------------------------------------------
async function trapRideCart(bot, job, stand) {
  if (Skills.effective("hitpoints") <= 4 && !bot.heldFood()) {
    await Execution.delayTicks(10); // a missed squeeze costs 2
    return false;
  }
  const from = trapArea();
  const texts = await trapLoc(bot, TRAP_LOC.mineCart, stand, "Search", [/^yes, of course\./i], "mine cart", 3);
  if (texts === null)
    return false;
  return await Execution.delayUntil(() => trapArea() !== from, 5000);
}

async function trapRescueDeep(bot, job) {
  if (trapHas(TRAP_ANA)) {
    job.stage = "ana_on_deep_cart";
    await trapUseOnLoc(bot, TRAP_ANA, TRAP_LOC.mineCart, TRAP_DEEP_CART, TRAP_PROMPTS, "mine cart", 4);
    if (!trapHas(TRAP_ANA))
      job.data.anaAt = "lower";
    return;
  }
  if (trapHas(TRAP_BARREL) && job.data.anaAt !== "lower") {
    job.stage = "catch_ana";
    const npc = Npcs.query().where((n) => !!n && n.id === TRAP_ANA_ID).within(60).nearest();
    if (!npc) {
      await walkNear(TRAP_ANA_TILE, 3, false);
      return;
    }
    await trapUseOnNpc(bot, TRAP_BARREL, [TRAP_ANA_ID], npc.tile(), TRAP_PROMPTS, "Ana", 6);
    if (trapHas(TRAP_ANA)) {
      // Catching her clears every transport flag on the server, so the probes start afresh too.
      Object.assign(job.data, { anaAt: "pack", recatch: false, lowerEmpty: false, surfaceEmpty: false, cartEmpty: false });
      if ((job.data.progress ?? 0) < 19)
        questSetProgress(job, 19);
    }
    return;
  }
  job.stage = "cart_back_to_lower";
  await trapRideCart(bot, job, TRAP_DEEP_CART);
}

// Searching the barrels by the lower cart hands Ana back when she came down on it; otherwise it only offers an empty barrel.
async function trapProbeLowerBarrel(bot, job, takeEmpty) {
  if (invFree() === 0)
    await trapFreeSlots(bot, 1, 19);
  const before = trapHas(TRAP_ANA);
  const texts = await trapLoc(bot, TRAP_LOC.emptyBarrel, TRAP_LOWER_CART, "Search", takeEmpty ? [/^yeah, cool!/i] : [/^no thanks\./i], "barrel", 4);
  if (texts === null)
    return false;
  await Execution.delayTicks(1);
  return trapHas(TRAP_ANA) && !before;
}

async function trapRescueLower(bot, job, progress) {
  if (trapHas(TRAP_ANA)) {
    job.stage = "ana_on_lift";
    await trapUseOnLoc(bot, TRAP_ANA, TRAP_LOC.lift, TRAP_LIFT, TRAP_LIFT_TALK, "winch bucket", 4);
    if (!trapHas(TRAP_ANA)) {
      job.data.anaAt = "lift";
      job.data.liftEmpty = 0;
    }
    return;
  }
  // The barrels give Ana back only to an empty-handed searcher ("You can only manage one of these at a time").
  if (trapHas(TRAP_BARREL) && job.data.anaAt === "lower") {
    job.stage = "put_barrel_down";
    await interactAny(findQuestItem(TRAP_BARREL), ["Drop"]);
    await Execution.delayTicks(2);
    return;
  }
  if (trapHas(TRAP_BARREL) || progress === 17 || progress === 18 || job.data.recatch) {
    if (!trapHas(TRAP_BARREL)) {
      job.stage = "take_barrel";
      await trapProbeLowerBarrel(bot, job, true);
      return;
    }
    job.stage = "cart_to_ana";
    await trapRideCart(bot, job, TRAP_LOWER_CART);
    return;
  }
  if (job.data.anaAt !== "lift" && !job.data.lowerEmpty) {
    job.stage = "probe_lower_barrel";
    if (await trapProbeLowerBarrel(bot, job, false))
      job.data.anaAt = "pack";
    else
      job.data.lowerEmpty = true;
    return;
  }
  if (job.data.anaAt === "lift" || !job.data.surfaceEmpty) {
    job.stage = "up_to_the_winch";
    await trapCave(bot, false);
    return;
  }
  job.data.recatch = true; // nowhere to be found: catching her again clears every transport flag
}

async function trapRescueSurface(bot, job) {
  if (trapHas(TRAP_ANA)) {
    job.stage = "ana_on_surface_cart";
    await trapUseOnLoc(bot, TRAP_ANA, TRAP_LOC.cart, TRAP_CART, TRAP_PROMPTS, "mine cart", 3);
    if (!trapHas(TRAP_ANA))
      job.data.anaAt = "cart";
    return;
  }
  if (job.data.anaAt === "cart" || job.data.anaAt === "ready") {
    // Search first: with the driver paid it boards for free, and hands Ana over as we jump off.
    job.stage = "board_cart";
    const texts = await trapLoc(bot, TRAP_LOC.cart, TRAP_CART, "Search", [/^yes, i'll get on\./i], "mine cart", 3);
    if (texts !== null && await Execution.delayUntil(() => trapHas(TRAP_ANA) && !trapInCamp(trapArea()), 6000)) {
      job.data.anaAt = "pack";
      return;
    }
    if (texts !== null && /barrel with ana in it on the cart already/i.test(texts)) {
      job.stage = "cart_driver";
      const script = invCoins() >= TRAP_BRIBE ? TRAP_DRIVER_PAY : TRAP_DRIVER_RIOT;
      const said = await trapTalk(bot, [841], TRAP_CART, script, "Mine cart driver", 6);
      if (said !== null && /get in the (?:back of the )?cart|jump in the cart/i.test(said))
        job.data.anaAt = "ready";
      return;
    }
    if (texts !== null) {
      job.data.anaAt = null;
      job.data.cartEmpty = true;
    }
    return;
  }
  if (!job.data.surfaceEmpty) {
    job.stage = "winch";
    if (invFree() === 0)
      await trapFreeSlots(bot, 1, 19);
    const said = await trapLoc(bot, TRAP_LOC.winch, TRAP_WINCH, "Use", TRAP_PROMPTS, "winch", 3);
    if (said === null)
      return;
    await Execution.delayTicks(3);
    if (ChatDialog.isOpen())
      await trapDialog(bot, TRAP_PROMPTS, "winch");
    await trapLoc(bot, TRAP_LOC.fullBarrel, TRAP_TOP_BARREL, "Search", TRAP_PROMPTS, "barrel", 3);
    if (await Execution.delayUntil(() => trapHas(TRAP_ANA), 2500)) {
      job.data.anaAt = "pack";
      return;
    }
    // Not on the lift: she may still sit on the cart, so look there once before starting over.
    if (!job.data.cartEmpty) {
      job.data.anaAt = "cart";
      return;
    }
    job.data.surfaceEmpty = true;
    return;
  }
  job.stage = "back_down_for_ana";
  job.data.recatch = true;
  await trapIntoMine(bot, job);
}

// Ana goes out by cart and lift, never through the cave: the guards there take the barrel.
async function trapRescue(bot, job, progress, area) {
  if (area === "mineDeep")
    return await trapRescueDeep(bot, job);
  if (area === "mineLower")
    return await trapRescueLower(bot, job, progress);
  if (area === "mineEntrance") {
    if (job.data.recatch && !trapHas(TRAP_ANA)) {
      job.stage = "cave_to_lower";
      await trapCave(bot, true);
    } else {
      job.stage = "leave_mine";
      await trapLeaveMine(bot, job);
    }
    return;
  }
  if (area === "campUpper")
    return await trapClimbDown(bot);
  if (area === "camp") {
    if (job.data.recatch && !trapHas(TRAP_ANA)) {
      job.stage = "back_into_mine";
      await trapIntoMine(bot, job);
      return;
    }
    return await trapRescueSurface(bot, job);
  }
  if (trapHas(TRAP_ANA)) {
    job.stage = "ana_to_irena";
    if (await trapGoDesert(bot, job, TRAP_PASS_SOUTH, 2, "the Shantay Pass")) {
      await trapCrossNorth(bot);
      if (!trapHas(TRAP_ANA))
        questSetProgress(job, 27);
    }
    return;
  }
  job.stage = "back_to_camp";
  if (!trapOwn(TRAP_METAL_KEY))
    return;
  if (await trapGoDesert(bot, job, TRAP_GATE_OUT, 2, "the mining camp gate"))
    await trapEnterCamp(bot);
}

// ---- The quest ---------------------------------------------------------------------------------------
async function trapCaptain(bot, job) {
  job.stage = "mercenary_captain";
  const captain = Npcs.query().where((n) => !!n && n.id === TRAP_CAPTAIN_ID).withinOf(TRAP_CAPTAIN, 14).nearest();
  if (Game.inCombat() || captain?.targetsMe()) {
    const fight = await questFightAndLoot(bot, { npcNames: ["Mercenary Captain"], npcIds: [TRAP_CAPTAIN_ID], anchorTile: TRAP_CAPTAIN, radius: 14, lootIds: [TRAP_METAL_KEY], minFoodHp: 0.6, retreatHp: 0.3, dialogMatchers: TRAP_SAFE, needs: 4, label: "Mercenary Captain" });
    if (fight === "retreat_low_hp")
      job.data.retreat = true;
    return;
  }
  if (!captain) {
    await walkNear(TRAP_CAPTAIN, 3, false);
    return;
  }
  if (!await questFitForFight(bot, { needs: 4 })) { // the talk is the challenge
    job.data.retreat = true;
    return;
  }
  // He only fights a challenger: the duel line makes the guards stand back and watch.
  const said = await trapTalk(bot, [TRAP_CAPTAIN_ID], TRAP_CAPTAIN, TRAP_CAPTAIN_DUEL, "Mercenary Captain", 14);
  if (said !== null && /run you through myself|let's get on with it/i.test(said))
    await Execution.delayUntil(() => Game.inCombat(), 4000);
  else if (said !== null && /stranded in the desert|dumped in the middle of the desert/i.test(said))
    bot.log("Tourist Trap: the guards dumped us in the desert - walking back to the captain");
}

async function trapStartIrena(bot, job) {
  job.stage = "start_irena";
  if (!await trapGoDesert(bot, job, TRAP_IRENA, 4, "Irena"))
    return;
  const said = await trapTalk(bot, [835], TRAP_IRENA, TRAP_IRENA_START, "Irena", 8);
  if (said !== null && /red silk scarf/i.test(said))
    questSetProgress(job, 1);
  job.journalDirty = true;
}

async function trapSlave(bot, job) {
  job.stage = "free_the_slave";
  if (!trapDesertWorn() && TRAP_DESERT_IDS.every(trapOwn))
    await trapWear(TRAP_DESERT_IDS);
  const said = await trapTalk(bot, TRAP_SLAVE_IDS_NPC, TRAP_SLAVE, TRAP_SLAVE_TALK, "Male slave", 20);
  if (said !== null && /flea infested robe|sweat soaked shirt/i.test(said))
    questSetProgress(job, 8);
  job.journalDirty = true;
}

async function trapPlans(bot, job) {
  job.stage = "steal_plans";
  if (trapArea() !== "campUpper") {
    await trapClimbUp(bot);
    return;
  }
  if (invFree() === 0)
    await trapFreeSlots(bot, 1, 11);
  // The sailing books open the one line that keeps Captain Siad talking; the chest opens while he rambles.
  if (!job.data.books) {
    if (await trapLoc(bot, TRAP_LOC.bookcase, TRAP_BOOKCASE, "Search", TRAP_PROMPTS, "bookcase", 2) !== null)
      job.data.books = true;
    return;
  }
  if (!job.data.distracted) {
    const said = await trapTalk(bot, [831], TRAP_SIAD_TILE, TRAP_SIAD, "Captain Siad", 6);
    if (said !== null && /salty sea dog|looks quite distracted|looks out of the window/i.test(said))
      job.data.distracted = true;
    else if (said !== null && !/sailing/i.test(said))
      job.data.books = false;
    return;
  }
  job.data.distracted = false;
  await trapLoc(bot, TRAP_LOC.chest, TRAP_CHEST_STAND, "Open", TRAP_SIAD, "chest", 2);
  if (await Execution.delayUntil(() => trapHas(TRAP_PLANS), 3000) && (job.data.progress ?? 0) < 12)
    questSetProgress(job, 12);
}

async function trapShabim(bot, job, progress) {
  job.stage = `al_shabim_${progress}`;
  if (!await trapGoDesert(bot, job, TRAP_AL_SHABIM, 4, "Al Shabim"))
    return;
  if (invFree() === 0)
    await trapFreeSlots(bot, 1, progress);
  const said = await trapTalk(bot, [832], TRAP_AL_SHABIM, TRAP_SHABIM, "Al Shabim", 10);
  if (said === null)
    return;
  if (progress === 15 && trapHas(TRAP_DART) && !/truly fantastic/i.test(said))
    await trapUseOnNpc(bot, TRAP_DART, [832], TRAP_AL_SHABIM, TRAP_SHABIM, "Al Shabim", 10);
  job.journalDirty = true;
}

// Inside the tent: forge the tip (the bar may be wasted), then feather it (ten feathers lost on a slip).
async function trapForge(bot, job, progress) {
  const forging = progress <= 13 && !trapHas(TRAP_TIP);
  if (forging && trapArea() !== "tent") {
    job.stage = "enter_tent";
    if (!await trapGoDesert(bot, job, TRAP_TENT_DOOR, 2, "the Bedabin tent"))
      return;
    await trapUseOnNpc(bot, TRAP_PLANS, [834], TRAP_TENT_DOOR, TRAP_PROMPTS, "Bedabin Nomad Guard", 6);
    if (!await Execution.delayUntil(() => trapArea() === "tent", 4000))
      await trapLoc(bot, TRAP_LOC.tentDoor, new Tile(3169, 3046, 0), "Walk-through", TRAP_PROMPTS, "tent door", 2);
    return;
  }
  if (forging) {
    job.stage = "forge_dart_tip";
    const bars = invCountById(TRAP_BAR);
    await trapUseOnLoc(bot, TRAP_BAR, TRAP_LOC.anvil, TRAP_ANVIL, [/^yes, i'd like to try\./i], "anvil", 3);
    await Execution.delayUntil(() => trapHas(TRAP_TIP) || invCountById(TRAP_BAR) < bars, 12000);
    if (trapHas(TRAP_TIP))
      questSetProgress(job, 14);
    return;
  }
  job.stage = "feather_the_tip";
  const feathers = invCountById(TRAP_FEATHER);
  const tip = findQuestItem(TRAP_TIP);
  const feather = findQuestItem(TRAP_FEATHER);
  if (!tip || !feather || feathers < TRAP_DART_FEATHERS)
    return;
  await feather.useOn(tip);
  await Execution.delayUntil(() => ChatDialog.isOpen() || trapHas(TRAP_DART), 5000);
  if (ChatDialog.isOpen())
    await trapDialog(bot, TRAP_PROMPTS, "prototype dart");
  if (await Execution.delayUntil(() => trapHas(TRAP_DART) || invCountById(TRAP_FEATHER) < feathers, 6000) && trapHas(TRAP_DART))
    questSetProgress(job, 15);
}

async function trapCaveGuard(bot, job, progress) {
  job.stage = progress >= 16 ? "pineapple_for_the_guard" : "talk_cave_guard";
  if (!trapSlaveWorn()) {
    await trapWear(TRAP_SLAVE_IDS);
    return;
  }
  const area = trapArea();
  if (area !== "mineEntrance") {
    if (area === "camp")
      await trapEnterMine(bot);
    else if (trapInMine(area))
      await trapLeaveMine(bot, job);
    return;
  }
  const said = await trapTalk(bot, [829], TRAP_CAVE_OUTER, TRAP_CAVE_GUARD, "cave guard", 8);
  if (said !== null && progress >= 16 && trapHas(TRAP_PINEAPPLE))
    await trapUseOnNpc(bot, TRAP_PINEAPPLE, [829], TRAP_CAVE_OUTER, TRAP_PROMPTS, "cave guard", 8);
  if (!trapHas(TRAP_PINEAPPLE) && progress >= 16)
    questSetProgress(job, 17);
  job.journalDirty = true;
}

// Into the camp with the gate key and the desert clothes on; out of it again for everything west.
async function trapToCamp(bot, job) {
  const area = trapArea();
  if (trapInCamp(area))
    return true;
  if (!trapOwn(TRAP_METAL_KEY))
    return false;
  if (!await trapGoDesert(bot, job, TRAP_GATE_OUT, 2, "the mining camp gate"))
    return false;
  await trapEnterCamp(bot);
  return false;
}

async function trapIntoMine(bot, job) {
  const area = trapArea();
  if (trapInMine(area))
    return true;
  if (area === "campUpper") {
    await trapClimbDown(bot);
    return false;
  }
  if (area !== "camp") {
    await trapToCamp(bot, job);
    return false;
  }
  if (!trapSlaveOwned()) {
    await trapSlave(bot, job); // the slave swaps again for desert clothes
    return false;
  }
  await trapEnterMine(bot);
  return false;
}

export const TOURIST_TRAP_QUEST = {
  aioId: "touristtrap",
  name: "The Tourist Trap",
  allowCrossWwm: false,
  side: "east",

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("touristtrap");
    if (isQuestComplete(status))
      return "complete";
    const started = status !== "not_started";
    if (!started && (Skills.level("fletching") < 10 || Skills.level("smithing") < 20)) {
      bot.log("Tourist Trap: needs Fletching 10 and Smithing 20 for the prototype dart");
      return "abort_not_ready";
    }
    const progress = started ? questProgress(job, TRAP_STAGES, trapFloor()) : 0;
    const area = trapArea();

    if (questMainModal() !== -1)
      questCloseWindow(bot);
    if (ChatDialog.isOpen()) {
      await trapDialog(bot, progress >= 19 ? [...TRAP_SAFE, ...TRAP_REWARD] : TRAP_SAFE, "Tourist Trap");
      job.journalDirty = true;
      return "in_progress";
    }
    if (await sustainQuestHp(bot, area === "jail" ? 0.8 : null))
      return "in_progress";

    // A guard who sees a weapon or armour throws us in the cell, so nothing of the kind is ever worn in there.
    if (trapInCamp(area) && trapForbiddenWorn().length > 0) {
      job.stage = "unwear_gear";
      for (const item of trapForbiddenWorn()) {
        if (invFree() === 0 && !await trapFreeSlots(bot, 1, progress))
          break;
        try { await Equipment.unequip(item.name); } catch (err) { rethrowStop(err); }
        await Execution.delayTicks(1);
      }
      return "in_progress";
    }
    // Capture, a failed lockpick or the wrong word can land us in either cell at any stage: the cell comes first.
    if (area === "jail") {
      await trapEscapeCell(bot, job);
      return "in_progress";
    }
    if (area === "underJail") {
      await trapEscapeUnderground(bot, job, progress);
      return "in_progress";
    }

    if (progress >= 27) {
      job.stage = "reward";
      if (area === "north") {
        if (!trapHas(TRAP_PASS)) {
          const prep = await trapPackNorth(bot, job, progress);
          return prep;
        }
        await trapCrossSouth(bot);
        return "in_progress";
      }
      if (!await trapGoDesert(bot, job, TRAP_IRENA, 4, "Irena"))
        return "in_progress";
      await trapTalk(bot, [835], TRAP_IRENA, [...TRAP_REWARD, ...TRAP_SAFE], "Irena", 10);
      job.journalDirty = true;
      return "in_progress";
    }

    const north = area === "north" ? "here" : trapWhyNorth(bot, job, progress);
    if (north) {
      if (area !== "north") {
        job.stage = "back_north";
        if (!job.data.northWhy) {
          bot.log(`Tourist Trap: going back north for ${north}`);
          job.data.northWhy = north;
        }
        if (await trapGoDesert(bot, job, TRAP_PASS_SOUTH, 2, "the Shantay Pass"))
          await trapCrossNorth(bot);
        return "in_progress";
      }
      job.data.northWhy = null;
      job.data.retreat = false;
      // A run that has just stripped its gear still reads "pack" here until the kit is complete.
      const kitDone = trapShort(trapKit(bot, progress)).length === 0 && trapHas(TRAP_PASS);
      const gearDone = trapNeedsCaptain(bot, progress) ? trapArmed() : !questHasAnyGearOrWeapon(true, TRAP_QUEST_IDS);
      if (!kitDone || !gearDone || bot.foodInPack() < Math.min(4, bot.foodCount()) || job.data.banked)
        return await trapPackNorth(bot, job, progress);
      job.stage = "cross_south";
      if (!trapNeedsCaptain(bot, progress) && !trapDesertWorn())
        await trapWear(TRAP_DESERT_IDS);
      else
        await trapCrossSouth(bot);
      return "in_progress";
    }
    if (progress <= 0) {
      await trapStartIrena(bot, job);
      return "in_progress";
    }
    if (progress <= 3 || trapNeedsCaptain(bot, progress)) {
      if (trapInCamp(area)) {
        await trapLeaveCamp(bot, job);
        return "in_progress";
      }
      await trapCaptain(bot, job);
      return "in_progress";
    }
    // Lost the gate key inside: the desk has another.
    if (trapInCamp(area) && !trapHas(TRAP_METAL_KEY) && progress < 27 && !trapInMine(area)) {
      await trapDeskKeys(bot, job);
      return "in_progress";
    }
    if (progress >= 19) {
      await trapRescue(bot, job, progress, area);
      return "in_progress";
    }
    if (progress <= 7) {
      if (!await trapToCamp(bot, job))
        return "in_progress";
      if (area === "campUpper") {
        await trapClimbDown(bot);
        return "in_progress";
      }
      if (trapInMine(area)) {
        await trapLeaveMine(bot, job);
        return "in_progress";
      }
      await trapSlave(bot, job);
      return "in_progress";
    }
    if (progress === 8 || progress === 9 || progress === 16) {
      if (progress === 16 && !trapHas(TRAP_PINEAPPLE)) {
        await trapShabim(bot, job, progress); // "I am looking for a pineapple." gets another
        return "in_progress";
      }
      if (!await trapIntoMine(bot, job))
        return "in_progress";
      if (progress === 8 && trapInMine(area))
        questSetProgress(job, 9);
      await trapCaveGuard(bot, job, progress);
      return "in_progress";
    }
    if (progress === 10 || (progress === 11 && !trapHas(TRAP_BEDOBIN_KEY))) {
      await trapShabim(bot, job, progress);
      return "in_progress";
    }
    if (progress === 11) {
      if (!await trapToCamp(bot, job))
        return "in_progress";
      if (trapInMine(area)) {
        await trapLeaveMine(bot, job);
        return "in_progress";
      }
      await trapPlans(bot, job);
      return "in_progress";
    }
    if (progress === 12 || (progress === 13 && !trapHas(TRAP_PLANS) && !trapHas(TRAP_TIP))) {
      if (!trapHas(TRAP_PLANS) && trapHas(TRAP_BEDOBIN_KEY)) {
        if (!await trapToCamp(bot, job))
          return "in_progress";
        if (trapInMine(area))
          await trapLeaveMine(bot, job);
        else
          await trapPlans(bot, job); // the captain has a new set drawn up
        return "in_progress";
      }
      if (!trapHas(TRAP_PLANS)) {
        await trapShabim(bot, job, 11); // "I've lost the key and the plans!" gives the key for another set
        return "in_progress";
      }
      await trapShabim(bot, job, progress);
      return "in_progress";
    }
    if (progress === 13 || progress === 14) {
      await trapForge(bot, job, progress);
      return "in_progress";
    }
    if (progress === 15) {
      await trapShabim(bot, job, progress);
      return "in_progress";
    }
    // 17-18: through the cave, a barrel from the lower mine, the cart down to Ana.
    if (!await trapIntoMine(bot, job))
      return "in_progress";
    if (area === "mineEntrance") {
      job.stage = "cave_to_lower";
      await trapCave(bot, true);
      return "in_progress";
    }
    await trapRescue(bot, job, progress, area);
    if (trapHas(TRAP_ANA))
      questSetProgress(job, 19);
    return "in_progress";
  },

  async onFinish(bot) {
    if (ChatDialog.isOpen())
      await trapDialog(bot, [...TRAP_REWARD, ...TRAP_SAFE], "Tourist Trap");
  }
};
