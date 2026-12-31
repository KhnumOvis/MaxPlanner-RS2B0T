// src/quests/fremennik.js: The Fremennik Trials — 3 QP, 28,124 xp in ten skills, Rellekka's shops and ships
// Seven votes, one trial each. Facts from the 289 server scripts (quest_viking); tiles and the trade order also from the
// client's own quest definition. Not yet run against a server.
import { ChatDialog, Equipment, Execution, Game, Inventory, Locs, Npcs, Prayer, Skills, Tile } from "@rs2b0t/api";
import { chebyshevDist, getTileCoords, interactAny, invCountById, invFree, isWithinTile, localTile, walkNear } from "../core/abiHelpers.js";
import { FOOD_SET, lcName } from "../data/items.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { PROTECT_MELEE, ensureQuestLoadout, findQuestItem, hmListen, questClearFailure, questCloseWindow, questComponentText, questFightAndLoot, questFitForFight, questMainModal, questNoteFailure, questPrepCombatAtBank, questPressButton, questProtect, questStripGearAtBank, sustainQuestHp } from "./helpers.js";
import { ardBox, ardMakeRoom, ardPass, ardReadDialog, ardSaid, ardTake, ardTalk, ardUseLoc } from "./p2pArdougne.js";

const VK_BANK = BANKS_2004.seers.tile; // Rellekka has none

// ---- Items (viking.obj) ----
const VK_COINS = 995;
const VK_KNIFE = 946;
const VK_TINDERBOX = 590;
const VK_BEER = 1917;
const VK_AXES = [1351, 1349, 1353, 1361, 1355, 1357]; // a rune axe needs Woodcutting 41
const VK_FISH = [383, 395, 389]; // raw shark, sea turtle, manta ray
const VK_UNSTRUNG = 3688;
const VK_LYRE = 3689;
const VK_ENCHANTED = 3690;
const VK_BRANCH = 3692;
const VK_FLEECE = 3693;
const VK_WOOL = 3694;
const VK_ROCK = 3695;
const VK_TALISMAN_FULL = 3696;
const VK_TALISMAN = 3697;
const VK_KEG = 3711;
const VK_LOW_KEG = 3712;
const VK_CRACKER = 3713;
const VK_CRACKER_LIT = 3714;
const VK_LYRE_PARTS = [VK_ENCHANTED, VK_LYRE, VK_WOOL, VK_FLEECE, VK_UNSTRUNG, VK_BRANCH, VK_ROCK];

// ---- Peer's puzzle house, all taken away by its two doors ----
const VK_BUCKETS = [3727, 3726, 3725, 3724, 3723, 3722]; // empty to five fifths
const VK_JUGS = [3732, 3731, 3730, 3729]; // empty to three
const VK_VASE = 3734;
const VK_VASE_WATER = 3735;
const VK_LID = 3737;
const VK_VASE_SEALED = 3740;
const VK_KEY_ICE = 3741;
const VK_HERRING = 3742;
const VK_DISK = 3743;
const VK_DISK_WOOD = 3744;
const VK_HOUSE_KEY = 3745;
const VK_GOOP = 3746;

// ---- People ----
const VK_BRUNDT = ["Brundt the Chieftain", new Tile(2659, 3669, 0)];
const VK_MANNI = ["Manni the Reveller", new Tile(2660, 3673, 0)];
const VK_THORA = ["Thora the Barkeep", new Tile(2662, 3673, 0)];
const VK_OLAF = ["Olaf the Bard", new Tile(2673, 3683, 0)];
const VK_PEER = ["Peer the Seer", new Tile(2634, 3668, 0)];
const VK_SIGLI = ["Sigli the Huntsman", new Tile(2660, 3653, 0)];
const VK_SIGMUND = ["Sigmund The Merchant", new Tile(2641, 3680, 0)];
const VK_SWENSEN = ["Swensen the Navigator", new Tile(2646, 3660, 0)];
const VK_THORVALD = ["Thorvald the Warrior", new Tile(2666, 3693, 0)];
const VK_YRSA = ["Yrsa", new Tile(2625, 3675, 0)];
const VK_SKULGRIMEN = ["Skulgrimen", new Tile(2663, 3694, 0)];
const VK_FISHERMAN = ["Fisherman", new Tile(2641, 3699, 0)];
const VK_SAILOR = ["Sailor", new Tile(2629, 3693, 0)];
const VK_ASKELADDEN = ["Askeladden", new Tile(2658, 3660, 0)];
const VK_LALLI = ["Lalli", new Tile(2770, 3623, 0)];
const VK_SALESMAN = ["Poison salesman", new Tile(2695, 3495, 0)];
const VK_BARTENDER = ["Bartender", new Tile(2690, 3494, 0)];
const VK_WORKMAN = new Tile(2655, 3593, 0);

// While a trade or Thorvald's trial is open several of them ask what the talk is about first.
const VK_VOTE = [/ask about becoming a fremennik/i, /^yes$/i];
const VK_TRADE = [/ask about the merchant's trial/i, /^yes$/i];

// ---- Where we are ----
const vkInMaze = ardBox(2624, 2687, 9984, 10047, 0);
const vkInArena = ardBox(2624, 2687, 10048, 10111, 2);
const vkOnLoft = ardBox(2660, 2673, 3687, 3698, 1);
const vkInPuzzle = ardBox(2628, 2639, 3659, 3666, 2);
const vkInWestRoom = ardBox(2629, 2633, 3659, 3666, 0);
const vkInEastRoom = ardBox(2634, 2638, 3659, 3666, 0);
const vkInLonghall = ardBox(2655, 2662, 3665, 3681, 0);
const vkOnStage = ardBox(2655, 2662, 3682, 3685, 0);
const vkBackstage = ardBox(2655, 2666, 3682, 3685, 0);
const vkSealed = (t) => [vkInMaze, vkInArena, vkOnLoft, vkInPuzzle, vkInWestRoom, vkInEastRoom].some((area) => area(t));

const vkHas = (id) => invCountById(id) > 0;
const vkBanked = (bot, id) => (bot.cachedBankOnly.get(id) ?? 0) > 0;
const vkKeep = () => [VK_KNIFE, VK_TINDERBOX, VK_BEER, ...VK_AXES, ...VK_FISH, ...VK_LYRE_PARTS, VK_TALISMAN_FULL, VK_TALISMAN, VK_KEG, VK_LOW_KEG, VK_CRACKER, VK_CRACKER_LIT, ...VK_HANDOVER.map(([id]) => id)];
const vkWorn = (ids) => Equipment.items().some((i) => i && ids.includes(i.id));

// ---- Journal (viking_journal.rs2): every trial has its own line; the merchant's also names the last trade asked for ----
const VK_TRIALS = ["navigator", "merchant", "bard", "reveller", "hunter", "warrior", "seer"];
const VK_TRADE_STEPS = [
  [/all askeladden wants is some money/, VK_ASKELADDEN],
  [/reveller is looking for a legendary cocktail/, VK_THORA],
  [/warrior is looking for a champions token/, VK_MANNI],
  [/seer is looking for a warrior/, VK_THORVALD],
  [/navigator is looking for a weather forecast/, VK_PEER],
  [/fisherman is looking for a map/, VK_SWENSEN],
  [/armourer is looking for a rare inedible fish/, VK_FISHERMAN],
  [/hunter is looking for a custom bowstring/, VK_SKULGRIMEN],
  [/chieftan wants a map of new hunting grounds/, VK_SIGLI],
  [/shopkeeper is looking for a tax reduction/, VK_BRUNDT],
  [/bard is looking for some new boots/, VK_YRSA]
];

function vkJournal(job, started) {
  const text = started ? String(job.journalText ?? "").toLowerCase().replace(/@\w{3}@/g, "").replace(/[|\s]+/g, " ") : "";
  const flags = { read: !started || /council/.test(text), text, votes: /i have seven votes/.test(text) ? 7 : 0, open: {}, done: {} };
  for (const trial of VK_TRIALS) {
    flags.done[trial] = text.includes(`i now have the ${trial}'s vote`);
    flags.open[trial] = text.includes(`the ${trial} will vote for me`);
  }
  if (flags.votes < 7 && VK_TRIALS.every((t) => flags.done[t]))
    flags.votes = 7;
  return flags;
}

// ---- Small steps ----
const vkTalk = (bot, job, [name, tile], matchers = [], opts = {}) => ardTalk(bot, job, name, tile, matchers, opts);

async function vkCombine(bot, job, useId, onId, outId, label) {
  const item = findQuestItem(useId);
  const target = findQuestItem(onId);
  if (!item || !target)
    return false;
  bot.status = `Fremennik Trials: ${label}`;
  const before = invCountById(outId);
  await item.useOn(target);
  const made = await Execution.delayUntil(() => invCountById(outId) > before, 6000);
  if (made)
    questClearFailure(job.data, label);
  else
    questNoteFailure(bot, job.data, label);
  return made;
}

// Everything the open trials still need from the bank.
function vkNeeds(bot, job, F) {
  const need = [];
  let coins = 0;
  if (!F.done.merchant && !VK_HANDOVER.some(([id]) => vkHas(id) || vkBanked(bot, id)))
    coins += 5000; // Askeladden's price for the promissory note
  if (!F.done.bard && !vkHas(VK_ENCHANTED)) {
    need.push({ id: VK_FISH[0], qty: 1, anyOf: VK_FISH });
    if (!vkHas(VK_LYRE) && !vkHas(VK_UNSTRUNG)) {
      need.push({ id: VK_KNIFE, qty: 1 });
      if (!vkHas(VK_BRANCH) && !vkWorn(VK_AXES))
        need.push({ id: VK_AXES[0], qty: 1, anyOf: VK_AXES });
    }
  }
  if (!F.done.reveller) {
    if (!vkHas(VK_LOW_KEG) && !vkHas(VK_KEG))
      coins += 260; // the keg and a beer
    else if (vkHas(VK_LOW_KEG) && !vkHas(VK_BEER) && !vkCracker(job))
      coins += 10;
    if (!job.data.placed && (vkHas(VK_LOW_KEG) || !vkHas(VK_KEG)))
      need.push({ id: VK_TINDERBOX, qty: 1 });
  }
  if (coins > 0)
    need.push({ id: VK_COINS, qty: coins });
  return need;
}

const vkHeld = (req) => (req.anyOf ?? [req.id]).reduce((sum, id) => sum + invCountById(id), 0) >= req.qty;

// Lalli and Askeladden count the bank too and give no second one, so a banked quest item has to be fetched.
function vkBankedParts(bot, F) {
  const ids = [];
  if (!F.done.merchant)
    ids.push(...VK_HANDOVER.map(([id]) => id));
  if (!F.done.bard && !vkHas(VK_ENCHANTED) && !vkHas(VK_LYRE))
    ids.push(...VK_LYRE_PARTS);
  if (!F.done.reveller)
    ids.push(VK_KEG, VK_LOW_KEG, VK_CRACKER);
  if (!F.done.hunter)
    ids.push(VK_TALISMAN_FULL, VK_TALISMAN);
  return ids.filter((id) => !vkHas(id) && vkBanked(bot, id)).map((id) => ({ id, qty: 1 }));
}

// ---- Swensen's maze: seven portals in a fixed order; any other one scatters us ----
const vkLeg = (id, x, z, sx, sz, lx, lz) => ({ id, tile: new Tile(x, z, 0), stand: new Tile(sx, sz, 0), land: new Tile(lx, lz, 0) });
const VK_MAZE = [
  vkLeg(4150, 2631, 10002, 2631, 10003, 2642, 10017),
  vkLeg(4151, 2639, 10015, 2640, 10015, 2651, 10004),
  vkLeg(4152, 2656, 10004, 2655, 10004, 2667, 10015),
  vkLeg(4153, 2665, 10018, 2665, 10017, 2630, 10028),
  vkLeg(4154, 2630, 10023, 2630, 10024, 2653, 10035),
  vkLeg(4155, 2656, 10037, 2656, 10036, 2668, 10026),
  vkLeg(4156, 2666, 10029, 2666, 10028, 2665, 10038)
];
const VK_MAZE_ENTRY = new Tile(2631, 10004, 0);

function vkMazeLeg() {
  if (isWithinTile(VK_MAZE_ENTRY, 3))
    return 0;
  const landed = VK_MAZE.findIndex((leg) => isWithinTile(leg.land, 3));
  return landed >= 0 ? landed + 1 : VK_MAZE.findIndex((leg) => isWithinTile(leg.stand, 3));
}

async function vkEscapeRope(bot, job) {
  const rope = Locs.query().name("Escape rope").within(12).nearest();
  if (!rope || !await interactAny(rope, ["Climb-up"])) {
    questNoteFailure(bot, job.data, "escape rope");
    await Execution.delayTicks(3);
    return;
  }
  await Execution.delayUntil(() => !vkInMaze(localTile()), 8000);
  await ardReadDialog(bot, job, [], { label: "Swensen", gaps: 1 });
}

async function vkNavigator(bot, job, F) {
  if (!vkInMaze(localTile())) {
    if (!F.open.navigator) {
      job.stage = "start_navigator";
      await vkTalk(bot, job, VK_SWENSEN, VK_VOTE);
      return;
    }
    job.stage = "maze_ladder";
    await vkWalk(bot, new Tile(2644, 3658, 0), 2, "Swensen's ladder");
    await ardUseLoc(bot, job, { loc: { ids: [4158], tile: new Tile(2644, 3657, 0), tolerance: 1 }, stand: new Tile(2644, 3658, 0), radius: 2, op: "Climb-down", label: "Swensen's ladder", done: () => vkInMaze(localTile()) });
    await Execution.delayTicks(2);
    return;
  }
  const at = vkMazeLeg();
  job.stage = `maze_${at}`;
  if (at < 0) {
    bot.log("Fremennik Trials: scattered in Swensen's maze - out by the rope and in again");
    await vkEscapeRope(bot, job);
    return;
  }
  if (at === VK_MAZE.length) {
    await ardUseLoc(bot, job, { loc: { ids: [4160] }, stand: new Tile(2665, 10038, 0), op: "Climb-up", label: "maze exit", waitMs: 8000, gaps: 1, done: () => !vkInMaze(localTile()) });
    await ardReadDialog(bot, job, [], { label: "Swensen", gaps: 1 }); // the vote comes with this talk
    return;
  }
  const leg = VK_MAZE[at];
  await ardUseLoc(bot, job, { loc: { ids: [leg.id], tile: leg.tile, tolerance: 0 }, stand: leg.stand, op: "Use", label: `maze portal ${at + 1}`, done: () => isWithinTile(leg.land, 3) });
  await Execution.delayTicks(2); // the new part of the maze has to load
}

async function vkWalk(bot, tile, radius, label) {
  if (isWithinTile(tile, radius))
    return true;
  bot.status = `Fremennik Trials: walking to ${label}`;
  await bot.safeWalkNear(tile, radius, label);
  return isWithinTile(tile, radius + 1);
}

// ---- Sigmund's flower: ask down the chain, then trade the goods back up it. What we carry names the next buyer ----
const VK_HANDOVER = [
  [3698, VK_SIGMUND], // exotic flower
  [3699, VK_SAILOR], // ballad
  [3700, VK_OLAF], // boots
  [3708, VK_YRSA], // fiscal statement
  [3701, VK_BRUNDT], // hunter's map
  [3702, VK_SIGLI], // bowstring
  [3703, VK_SKULGRIMEN], // unusual fish
  [3704, VK_FISHERMAN], // sea fishing map
  [3705, VK_SWENSEN], // weather forecast
  [3710, VK_PEER], // Thorvald's contract
  [3706, VK_THORVALD], // champion's token
  [3707, VK_MANNI], // cocktail
  [3709, VK_THORA] // promissory note
];

async function vkMerchant(bot, job, F) {
  if (!F.open.merchant) {
    job.stage = "start_merchant";
    await vkTalk(bot, job, VK_SIGMUND, VK_VOTE);
    return;
  }
  const goods = VK_HANDOVER.find(([id]) => vkHas(id));
  if (goods) {
    job.stage = `trade_${goods[0]}`;
    await vkTalk(bot, job, goods[1], VK_TRADE);
    if (vkHas(goods[0]))
      questNoteFailure(bot, job.data, job.stage);
    return;
  }
  const next = VK_TRADE_STEPS.find(([re]) => re.test(F.text))?.[1];
  if (next) {
    job.stage = `ask_${next[0]}`;
    await vkTalk(bot, job, next, VK_TRADE);
    return;
  }
  // The journal shows the same page before and after the Sailor's request.
  job.stage = job.data.askedSailor ? "ask_olaf" : "ask_sailor";
  const res = await vkTalk(bot, job, job.data.askedSailor ? VK_OLAF : VK_SAILOR, VK_TRADE);
  if (!job.data.askedSailor && ardSaid(res, /love ballad|romantic ballad|terrible bard olaf/i))
    job.data.askedSailor = true;
}

// ---- Olaf's lyre ----
const VK_CROPS = [[1965, 1161, new Tile(2677, 3651, 0), "cabbage"], [1942, 312, new Tile(2677, 3653, 0), "potato"], [1957, 3366, new Tile(2677, 3655, 0), "onion"]];
const VK_POT_STAND = new Tile(2772, 3624, 0);

// Lalli trades the fleece for stone soup: Askeladden's pet rock, a cabbage, a potato and an onion in his pot. What is in the
// pot already cannot be seen; after a restart everything goes in again.
async function vkFleece(bot, job) {
  const pot = job.data.pot ??= {};
  if (!vkHas(VK_ROCK) && !pot[VK_ROCK]) {
    if (!await ardMakeRoom(bot, 5, VK_BANK, vkKeep()))
      return;
    if (!job.data.askedLalli) {
      job.stage = "ask_lalli"; // Askeladden has no rock for us before Lalli has named him; a cooked soup is answered with the fleece
      const res = await vkTalk(bot, job, VK_LALLI, [/other human/i]);
      if (res.talked)
        job.data.askedLalli = ardSaid(res, /askeladden|unless you got tasty food/i);
      return;
    }
    job.stage = "pet_rock";
    const res = await vkTalk(bot, job, VK_ASKELADDEN, VK_VOTE);
    if (res.talked && !vkHas(VK_ROCK)) {
      job.data.askedLalli = false;
      questNoteFailure(bot, job.data, "pet rock");
    }
    return;
  }
  const crop = VK_CROPS.find(([id]) => !vkHas(id) && !pot[id]);
  if (crop) {
    const [id, locId, tile, name] = crop;
    job.stage = `pick_${name}`;
    if (invFree() === 0) {
      await ardMakeRoom(bot, 5, VK_BANK, vkKeep());
      return;
    }
    if (await vkWalk(bot, tile, 3, "the vegetable patch"))
      await ardUseLoc(bot, job, { loc: { ids: [locId], tile, tolerance: 4 }, stand: tile, radius: 3, op: "Pick", label: name, done: () => vkHas(id) });
    return;
  }
  if (!await vkWalk(bot, VK_POT_STAND, 2, "Lalli's pot"))
    return;
  const part = [VK_ROCK, ...VK_CROPS.map(([id]) => id)].find((id) => !pot[id]);
  if (part) {
    job.stage = "stone_soup";
    const before = invCountById(part);
    await ardUseLoc(bot, job, { loc: { ids: [4149] }, stand: VK_POT_STAND, radius: 2, itemId: part, label: "Lalli's stew", gaps: 1, done: () => invCountById(part) < before });
    pot[part] = invCountById(part) < before;
    return;
  }
  job.stage = "golden_fleece";
  const res = await vkTalk(bot, job, VK_LALLI, [/other human/i]);
  if (res.talked && !vkHas(VK_FLEECE)) {
    questNoteFailure(bot, job.data, "golden fleece");
    Object.assign(job.data, { pot: {}, askedLalli: false });
  }
}

async function vkMakeLyre(bot, job) {
  if (vkHas(VK_WOOL) && vkHas(VK_UNSTRUNG)) {
    job.stage = "string_lyre";
    await vkCombine(bot, job, VK_WOOL, VK_UNSTRUNG, VK_LYRE, "stringing the lyre");
    return;
  }
  if (vkHas(VK_FLEECE) && vkHas(VK_UNSTRUNG)) {
    job.stage = "spin_fleece"; // Rellekka's own wheel is for Fremenniks only
    const wheel = new Tile(2711, 3471, 1);
    if (await vkWalk(bot, wheel, 2, "the spinning wheel in Seers' Village"))
      await ardUseLoc(bot, job, { loc: { nameRe: /^spinning wheel$/i }, stand: wheel, radius: 2, itemId: VK_FLEECE, label: "spinning wheel", done: () => vkHas(VK_WOOL) });
    return;
  }
  if (vkHas(VK_UNSTRUNG)) {
    await vkFleece(bot, job);
    return;
  }
  if (vkHas(VK_BRANCH)) {
    job.stage = "carve_lyre";
    await vkCombine(bot, job, VK_KNIFE, VK_BRANCH, VK_UNSTRUNG, "carving the lyre");
    return;
  }
  job.stage = "musical_tree";
  if (!await ardMakeRoom(bot, 1, VK_BANK, vkKeep()))
    return;
  const tree = new Tile(2739, 3637, 0);
  if (await vkWalk(bot, tree, 2, "the swaying tree"))
    await ardUseLoc(bot, job, { loc: { ids: [4142] }, stand: tree, radius: 2, op: "Cut-branch", label: "swaying tree", waitMs: 8000, done: () => vkHas(VK_BRANCH) });
}

async function vkEnchantLyre(bot, job) {
  job.stage = "enchant_lyre";
  const altar = new Tile(2626, 3599, 0);
  const fish = VK_FISH.find(vkHas);
  if (fish && await vkWalk(bot, altar, 1, "Fossegrimen's altar"))
    await ardUseLoc(bot, job, { loc: { ids: [4141] }, stand: altar, itemId: fish, label: "Fossegrimen's altar", done: () => vkHas(VK_ENCHANTED) });
}

async function vkPerform(bot, job) {
  job.stage = "perform";
  if (!vkOnStage(localTile())) {
    const door = new Tile(2667, 3683, 0);
    if (!vkBackstage(localTile())) {
      if (!await vkWalk(bot, door, 1, "the longhall stage"))
        return;
      const passed = await ardPass(bot, job, { loc: { ids: [4148] }, stand: door, label: "backstage door", done: vkBackstage });
      await ardReadDialog(bot, job, [], { label: "Longhall bouncer", gaps: 1 }); // an open chat would stop the walk
      if (!passed)
        return;
    }
    await walkNear(new Tile(2658, 3683, 0), 1, false);
    return;
  }
  const lyre = findQuestItem(VK_ENCHANTED);
  bot.status = "Fremennik Trials: playing on the longhall stage";
  if (!lyre || !await interactAny(lyre, ["Play"]))
    return;
  // Four verses; the vote comes with the last, together with the plain lyre back.
  const played = await Execution.delayUntil(() => !vkHas(VK_ENCHANTED), 40000);
  await ardReadDialog(bot, job, [], { label: "Olaf", gaps: 1 });
  if (!played)
    questNoteFailure(bot, job.data, "performance");
}

// ---- Manni's drinking contest: only won with alcohol-free beer, swapped into his keg while a firecracker goes off ----
async function vkShopForManni(bot, job) {
  if (!await ardMakeRoom(bot, 4, VK_BANK, vkKeep()))
    return;
  if (!vkHas(VK_LOW_KEG)) {
    job.stage = "low_alcohol_keg";
    await vkTalk(bot, job, VK_SALESMAN, [/talk about the fremennik trials/i, /^yes$/i]);
    if (!vkHas(VK_LOW_KEG))
      questNoteFailure(bot, job.data, "low alcohol keg");
    return;
  }
  job.stage = "beer";
  await vkTalk(bot, job, VK_BARTENDER, [/^beer please/i]);
  if (!vkHas(VK_BEER))
    questNoteFailure(bot, job.data, "beer");
}

const vkCracker = (job) => job.data.placed || vkHas(VK_CRACKER) || vkHas(VK_CRACKER_LIT);

async function vkReveller(bot, job) {
  if (vkHas(VK_KEG) && !vkHas(VK_LOW_KEG)) {
    job.stage = "drinking_contest"; // with an unswapped keg this costs the keg and starts the trial over
    const res = await vkTalk(bot, job, VK_MANNI, VK_VOTE, { gaps: 4 });
    if (ardSaid(res, /canna drink another drop/i)) {
      job.data.placed = false;
      questNoteFailure(bot, job.data, "drinking contest");
    }
    return;
  }
  // After a restart with both kegs in hand the firecracker may be in the pipe already; Manni tells.
  const mayBePlaced = vkHas(VK_KEG) && !job.data.caught;
  if (!vkCracker(job) && !mayBePlaced) {
    job.stage = "firecracker";
    if (!await vkWalk(bot, VK_WORKMAN, 4, "the council workman"))
      return;
    const workman = Npcs.query().name("Council workman").within(12).nearest();
    if (workman)
      await findQuestItem(VK_BEER)?.useOn(workman);
    if (await Execution.delayUntil(() => ChatDialog.isOpen(), 6000))
      await ardReadDialog(bot, job, [], { label: "Council workman" });
    else
      questNoteFailure(bot, job.data, "council workman");
    return;
  }
  if (!vkHas(VK_KEG)) {
    job.stage = "take_keg";
    if (await ardMakeRoom(bot, 1, VK_BANK, vkKeep()))
      await ardTake(bot, VK_KEG, new Tile(2660, 3676, 0));
    return;
  }
  if (!job.data.placed && vkCracker(job)) {
    job.stage = "drain_pipe";
    const pipe = new Tile(2664, 3674, 0);
    if (!await vkWalk(bot, pipe, 1, "the longhall drain pipe"))
      return;
    if (!vkHas(VK_CRACKER_LIT)) { // the fuse burns 140 to 200 ticks
      await vkCombine(bot, job, VK_TINDERBOX, VK_CRACKER, VK_CRACKER_LIT, "lighting the firecracker");
      return;
    }
    const res = await ardUseLoc(bot, job, { loc: { ids: [4162] }, stand: pipe, op: "Put-inside", label: "drain pipe", gaps: 1, done: () => !vkHas(VK_CRACKER_LIT) });
    job.data.placed = ardSaid(res, /really loud bang/i);
    return;
  }
  job.stage = "swap_kegs";
  if (!vkInLonghall(localTile())) {
    await vkWalk(bot, new Tile(2660, 3674, 0), 1, "the longhall");
    return;
  }
  await findQuestItem(VK_KEG).useOn(findQuestItem(VK_LOW_KEG));
  await Execution.delayUntil(() => !vkHas(VK_LOW_KEG) || ChatDialog.isOpen(), 6000);
  if (vkHas(VK_LOW_KEG)) {
    const res = await ardReadDialog(bot, job, [], { label: "Manni" });
    if (ardSaid(res, /cheating my test/i))
      Object.assign(job.data, { caught: true, placed: false });
    questNoteFailure(bot, job.data, "keg swap");
  }
}

// ---- Sigli's Draugen: the talisman gives the sign of dx and dz to its hiding place, so both are halved each time ----
const VK_HUNT_BOX = { x0: 2600, x1: 2760, z0: 3540, z1: 3720 };
const VK_HUNT_REOPEN = 12;

function vkReopenBox(job, at) {
  job.data.reopened = (job.data.reopened ?? 0) + 1;
  // It wanders and half the box is sea: look close by first, every second time everywhere again.
  job.data.box = job.data.reopened % 2 === 0 ? { ...VK_HUNT_BOX } : {
    x0: Math.max(VK_HUNT_BOX.x0, at.x - VK_HUNT_REOPEN), x1: Math.min(VK_HUNT_BOX.x1, at.x + VK_HUNT_REOPEN),
    z0: Math.max(VK_HUNT_BOX.z0, at.z - VK_HUNT_REOPEN), z1: Math.min(VK_HUNT_BOX.z1, at.z + VK_HUNT_REOPEN)
  };
}

export function vkNarrowBox(box, at, direction) {
  const next = { ...box };
  if (/east/.test(direction))
    next.x0 = Math.max(box.x0, at.x + 1);
  else if (/west/.test(direction))
    next.x1 = Math.min(box.x1, at.x - 1);
  else
    next.x0 = next.x1 = at.x;
  if (/north/.test(direction))
    next.z0 = Math.max(box.z0, at.z + 1);
  else if (/south/.test(direction))
    next.z1 = Math.min(box.z1, at.z - 1);
  else
    next.z0 = next.z1 = at.z;
  return next.x0 > next.x1 || next.z0 > next.z1 ? null : next;
}

async function vkHunt(bot, job) {
  job.stage = "hunt_draugen";
  const draugen = Npcs.query().name("The Draugen").where((n) => n.targetsMe() || (job.data.surfaced && !n.targetsAnotherPlayer())).within(14).nearest();
  if (draugen) {
    const res = await questFightAndLoot(bot, { npcNames: ["The Draugen"], anchorTile: localTile(), radius: 14, minFoodHp: 0.55, retreatHp: 0.35, needs: 6, label: "the Draugen (69)" });
    if (res === "retreat_low_hp")
      Object.assign(job.data, { hunterReady: false, surfaced: false });
    return "in_progress";
  }
  job.data.surfaced = false;
  const at = getTileCoords(localTile());
  if (!at)
    return "in_progress";
  if (at.x < VK_HUNT_BOX.x0 || at.x > VK_HUNT_BOX.x1 || at.z < VK_HUNT_BOX.z0 || at.z > VK_HUNT_BOX.z1) {
    await vkWalk(bot, new Tile(2670, 3630, 0), 5, "the Rellekka woods");
    return "in_progress";
  }
  const guide = /guides you (north-west|south-west|north-east|south-east|north|south|east|west)/i;
  bot.status = "Fremennik Trials: asking the talisman";
  const heard = await hmListen(() => interactAny(findQuestItem(VK_TALISMAN), ["Locate"]), (h) => h.some((m) => guide.test(m) || /draugen is here/i.test(m)), 6);
  if (/draugen is here/i.test(heard ?? "")) {
    job.data.surfaced = true;
    await Execution.delayTicks(1);
    return "in_progress";
  }
  const direction = guide.exec(heard ?? "")?.[1]?.toLowerCase();
  if (!direction) {
    questNoteFailure(bot, job.data, "hunters' talisman");
    await Execution.delayTicks(3);
    return "in_progress";
  }
  job.data.locates = (job.data.locates ?? 0) + 1;
  if (job.data.locates > 90) {
    job.data.locates = 0;
    return "abort";
  }
  const cut = vkNarrowBox(job.data.box ??= { ...VK_HUNT_BOX }, at, direction);
  const aim = cut && new Tile(Math.round((cut.x0 + cut.x1) / 2), Math.round((cut.z0 + cut.z1) / 2), 0);
  if (!aim || chebyshevDist(at, aim) <= 2) {
    vkReopenBox(job, at);
    return "in_progress";
  }
  job.data.box = cut;
  bot.status = `Fremennik Trials: the talisman points ${direction}`;
  await walkNear(aim, 2, false);
  if (!isWithinTile(aim, 5))
    vkReopenBox(job, getTileCoords(localTile()) ?? at);
  return "in_progress";
}

async function vkHunter(bot, job, F) {
  if (vkHas(VK_TALISMAN_FULL)) {
    job.stage = "draugen_proof";
    await vkTalk(bot, job, VK_SIGLI, VK_VOTE);
    return "in_progress";
  }
  if (!job.data.hunterReady) {
    job.stage = "hunter_kit";
    const res = await questPrepCombatAtBank(bot, { bankTile: VK_BANK, optionalFood: 16, minFood: 6, keepIds: [VK_TALISMAN], label: "Draugen kit" });
    job.data.hunterReady = res === "ready";
    return res === "not_ready" || res === "missing_items" ? "abort_not_ready" : "in_progress";
  }
  if (!F.open.hunter || !vkHas(VK_TALISMAN)) {
    job.stage = "talisman"; // Sigli replaces a lost one
    if (invFree() === 0)
      await bot.heldFood()?.interact("Eat");
    await vkTalk(bot, job, VK_SIGLI, [/what's a draugen/i, ...VK_VOTE]);
    return "in_progress";
  }
  if (!job.data.surfaced && !Game.inCombat() && !await questFitForFight(bot, { needs: 6 })) { // stripped for another trial, or eaten up
    job.data.hunterReady = false;
    return "in_progress";
  }
  return await vkHunt(bot, job);
}

// ---- Thorvald's Koschei: unarmed. Three forms have to be beaten; losing to the fourth (hits of 1, 255 hitpoints) is the pass ----
const VK_KOSCHEI = { 1290: 3, 1291: 5, 1292: 7, 1293: 1 }; // npc id: hardest hit
const VK_LAST_FORM = 1293;
const VK_ARENA_FOOD = 10;

async function vkLeaveArena(bot, job) {
  await questProtect(null);
  const up = new Tile(2672, 10098, 2);
  await ardUseLoc(bot, job, { loc: { ids: [4188] }, stand: up, op: "Climb-up", label: "battleground ladder", waitMs: 8000, done: () => !vkInArena(localTile()) });
}

async function vkKoschei(bot, job) {
  job.stage = "koschei";
  if (ChatDialog.canContinue()) { // he talks between the forms and waits for the answer
    await ChatDialog.continue();
    await Execution.delayTicks(1);
    return;
  }
  // Each bot has its own Koschei and cannot touch another's.
  const all = () => Npcs.query().name("Koschei the deathless").within(20);
  const foe = all().where((n) => n.targetsMe()).nearest() ?? all().where((n) => !n.targetsAnotherPlayer()).nearest();
  if (!foe) {
    await questProtect(null);
    bot.status = "Fremennik Trials: waiting for Koschei";
    await Execution.delayTicks(2); // he comes 20 to 70 ticks after us
    return;
  }
  const last = foe.id === VK_LAST_FORM;
  await questProtect(last ? null : PROTECT_MELEE);
  const maxHp = Skills.level("hitpoints");
  const hp = Math.round(Skills.hpFraction() * maxHp);
  const hardest = VK_KOSCHEI[foe.id] ?? 7;
  if (!last && !Prayer.active(PROTECT_MELEE) && (hp <= hardest * 2 || hp * 2 <= maxHp)) {
    const food = bot.heldFood();
    if (food) {
      await food.interact("Eat");
      job.data.swungAt = 0;
      await Execution.delayTicks(2);
      return;
    }
    if (hp <= hardest * 2) {
      bot.log("Fremennik Trials: out of food against Koschei - up the ladder");
      job.data.koscheiFails = (job.data.koscheiFails ?? 0) + 1;
      await vkLeaveArena(bot, job);
      return;
    }
  }
  if (job.data.swungForm !== foe.id || Date.now() - (job.data.swungAt ?? 0) > 5000) {
    Object.assign(job.data, { swungForm: foe.id, swungAt: Date.now() });
    bot.status = last ? "Fremennik Trials: fighting Koschei to the death" : "Fremennik Trials: fighting Koschei unarmed";
    await interactAny(foe, ["Attack"]);
  }
  await Execution.delayTicks(1);
}

async function vkWarrior(bot, job, F) {
  if (!F.open.warrior) {
    job.stage = "start_warrior";
    await vkTalk(bot, job, VK_THORVALD, VK_VOTE);
    return "in_progress";
  }
  const canProtect = Prayer.available(PROTECT_MELEE);
  if ((job.data.koscheiFails ?? 0) >= 2)
    return "abort_not_ready";
  // Nothing worn, and only food and coins carried: the ladder also refuses runes, logs, axes and clue scrolls.
  const clean = Equipment.items().filter(Boolean).length === 0 && Inventory.items().every((i) => !i || i.id === VK_COINS || FOOD_SET.has(lcName(i.name)));
  if (!clean) {
    job.stage = "warrior_strip";
    if (!await vkWalk(bot, VK_BANK, 2, "the bank in Seers' Village"))
      return "in_progress";
    if (Equipment.items().filter(Boolean).length > 0)
      await questStripGearAtBank(bot, { bankTile: VK_BANK, optionalFood: 0, label: "Koschei" });
    else
      await ardMakeRoom(bot, 28, VK_BANK, []);
    return "in_progress";
  }
  if (bot.foodInPack() < VK_ARENA_FOOD && (bot.foodCount() > bot.foodInPack() || !canProtect)) {
    job.stage = "warrior_food";
    if (bot.foodCount() < VK_ARENA_FOOD && !canProtect)
      return "abort_not_ready";
    await ensureQuestLoadout(bot, { optionalFood: 26, bankTile: VK_BANK });
    return "in_progress";
  }
  if (Skills.hpFraction() < 0.9 && bot.heldFood()) {
    await sustainQuestHp(bot, 0.9);
    return "in_progress";
  }
  job.stage = "warrior_ladder";
  const ladder = new Tile(2667, 3693, 0);
  if (await vkWalk(bot, ladder, 1, "Thorvald's ladder")) {
    const res = await ardUseLoc(bot, job, { loc: { ids: [4187] }, stand: ladder, op: "Climb-down", label: "Thorvald's ladder", waitMs: 8000, done: () => vkInArena(localTile()) });
    if (ardSaid(res, /armour or weaponry/i))
      await vkTalk(bot, job, VK_PEER, [/depositing your equipment/i, /^bank your equipment$/i, /^yes$/i]); // his spell banks everything
  }
  return "in_progress";
}

// ---- Peer's house: a riddle on the lock, then a locked-room puzzle with nothing but what lies in there ----
const VK_LOCK = 10051;
const VK_LOCK_LETTERS = [10095, 10096, 10097, 10098];
const VK_LOCK_BACK = [10099, 10101, 10103, 10105];
const VK_LOCK_ON = [10100, 10102, 10104, 10106];
const VK_LOCK_ENTER = 10109;
const VK_RIDDLES = [
  [/in mage, but not in wizard/i, "MIND"], [/in tar, but not in a swamp/i, "TREE"], [/in the well, but not at sea/i, "LIFE"],
  [/my second in birds, but not in a tree/i, "FIRE"], [/in water, and also in tea/i, "TIME"], [/in wizard, but not in a mage/i, "WIND"]
];
const VK_DOOR = new Tile(2631, 3667, 0);

const vkLetter = (i) => questComponentText(VK_LOCK_LETTERS[i]).trim().toUpperCase();

async function vkSolveLock(bot, job, word) {
  bot.status = `Fremennik Trials: dialling ${word}`;
  for (let i = 0; i < 4; i++) {
    for (let clicks = 0; clicks < 27 && vkLetter(i) !== word[i]; clicks++) {
      const now = vkLetter(i);
      const steps = (word.charCodeAt(i) - now.charCodeAt(0) + 26) % 26;
      if (!/^[A-Z]$/.test(now) || !questPressButton((steps <= 13 ? VK_LOCK_ON : VK_LOCK_BACK)[i], bot))
        return false;
      if (!await Execution.delayUntil(() => vkLetter(i) !== now, 3000))
        return false;
    }
  }
  const heard = await hmListen(() => questPressButton(VK_LOCK_ENTER, bot), (h) => h.some((m) => /solve(?:d)? the riddle/i.test(m)), 6);
  return /you have solved the riddle/i.test(heard ?? "");
}

async function vkEnterHouse(bot, job) {
  if (Inventory.items().some(Boolean) || Equipment.items().some(Boolean)) {
    job.stage = "peer_banks_all";
    const tries = questNoteFailure(bot, job.data, "Peer's banking spell");
    if (tries > 6)
      return "abort";
    await vkTalk(bot, job, VK_PEER, VK_VOTE);
    return "in_progress";
  }
  questClearFailure(job.data, "Peer's banking spell");
  job.stage = "riddle_door";
  if (!await vkWalk(bot, VK_DOOR, 1, "Peer's house"))
    return "in_progress";
  const res = await ardUseLoc(bot, job, {
    loc: { ids: [4165] }, stand: VK_DOOR, op: "Open", matchers: [/^read the riddle$/i], label: "Peer's door",
    done: () => vkInWestRoom(localTile()) || questMainModal() === VK_LOCK
  });
  if (questMainModal() !== VK_LOCK)
    return "in_progress";
  const told = VK_RIDDLES.find(([re]) => ardSaid(res, re))?.[1];
  const tries = job.data.riddleTries = (job.data.riddleTries ?? 0) + 1;
  if (await vkSolveLock(bot, job, told ?? VK_RIDDLES[tries % VK_RIDDLES.length][1]))
    job.data.riddleTries = 0;
  else
    questNoteFailure(bot, job.data, "riddle lock");
  return tries > 14 ? "abort" : "in_progress";
}

const VK_FLOOR = {
  tap: { ids: [4176], stand: new Tile(2630, 3661, 2) },
  drain: { ids: [4175], stand: new Tile(2630, 3662, 2) },
  range: { ids: [4172], stand: new Tile(2630, 3663, 2) },
  cupboard: { ids: [4178, 4177], stand: new Tile(2630, 3661, 2) },
  unicorn: { ids: [4181], stand: new Tile(2632, 3661, 2) },
  bull: { ids: [4182], stand: new Tile(2634, 3661, 2) },
  chest: { ids: [4168, 4167], stand: new Tile(2635, 3661, 2) },
  scales: { ids: [4170], stand: new Tile(2632, 3664, 2) },
  bookcase: { ids: [4171], stand: new Tile(2634, 3664, 2) },
  table: { ids: [4169], stand: new Tile(2638, 3664, 2) }
};

const vkFloorUse = (bot, job, spot, itemId, outId) => ardUseLoc(bot, job, { loc: { ids: spot.ids }, stand: spot.stand, itemId, label: `puzzle: item ${itemId}`, done: () => vkHas(outId) });
const vkFloorClick = (bot, job, spot, op, outId) => ardUseLoc(bot, job, { loc: { ids: spot.ids }, stand: spot.stand, op, label: `puzzle: ${op} for ${outId}`, waitMs: 7000, done: () => vkHas(outId) });

async function vkOpenAndSearch(bot, job, spot, outId) {
  const shut = Locs.query().where((l) => l.id === spot.ids[1]).withinOf(spot.stand, 2).nearest();
  if (!shut) {
    await vkFloorClick(bot, job, { ids: [spot.ids[0]], stand: spot.stand }, "Search", outId);
    return;
  }
  await walkNear(spot.stand, 0, false);
  await interactAny(shut, ["Open"]);
  await Execution.delayUntil(() => Locs.query().where((l) => l.id === spot.ids[0]).withinOf(spot.stand, 2).exists(), 5000);
}

// Down either trapdoor; both stand on blocked tiles and drop us straight below where we stand.
async function vkTrapdoor(bot, job, east) {
  const stand = new Tile(east ? 2636 : 2631, 3664, 2);
  const at = { tile: new Tile(stand.x, 3663, 2), tolerance: 0 };
  if (!isWithinTile(stand, 0))
    await walkNear(stand, 0, false);
  const shut = Locs.query().where((l) => l.id === 4174 && chebyshevDist(l.tile(), at.tile) === 0).nearest();
  if (shut) {
    await interactAny(shut, ["Open"]);
    await Execution.delayTicks(2);
    return;
  }
  await ardUseLoc(bot, job, { loc: { ids: [4173], ...at }, stand, radius: 0, op: "Climb-down", label: "puzzle trapdoor", done: () => !vkInPuzzle(localTile()) });
}

const vkLevel = (ids) => ids.findIndex(vkHas);

// `disks` counts those in the mural already: the heads and the bookcase give nothing for them any more.
async function vkPuzzleFloor(bot, job) {
  const disks = job.data.disks ?? 0;
  const vase = vkHas(VK_VASE) || vkHas(VK_VASE_WATER);
  if (vkHas(VK_HOUSE_KEY)) {
    job.stage = "puzzle_down_with_key";
    await vkTrapdoor(bot, job, true);
  } else if (vkHas(VK_KEY_ICE)) {
    job.stage = "puzzle_melt_key";
    await vkFloorUse(bot, job, VK_FLOOR.range, VK_KEY_ICE, VK_HOUSE_KEY);
  } else if (vkHas(VK_VASE_SEALED)) {
    job.stage = "puzzle_freeze_vase";
    await vkFloorUse(bot, job, VK_FLOOR.table, VK_VASE_SEALED, VK_KEY_ICE);
  } else if (vkHas(VK_VASE_WATER) && vkHas(VK_LID)) {
    job.stage = "puzzle_seal_vase";
    await vkCombine(bot, job, VK_LID, VK_VASE_WATER, VK_VASE_SEALED, "screwing the lid on the vase");
  } else if (vkHas(VK_VASE) && vkHas(VK_LID)) {
    job.stage = "puzzle_fill_vase";
    await vkFloorUse(bot, job, VK_FLOOR.tap, VK_VASE, VK_VASE_WATER);
  } else if (invCountById(VK_DISK) + disks < 2) {
    await vkCollectDisks(bot, job, disks);
  } else if (!vase) {
    await vkMeasureWater(bot, job);
  } else {
    job.stage = "puzzle_to_mural";
    await vkTrapdoor(bot, job, true);
  }
}

async function vkCollectDisks(bot, job, disks) {
  job.stage = "puzzle_disks";
  if (vkHas(VK_GOOP) && vkHas(VK_DISK_WOOD)) {
    await vkCombine(bot, job, VK_GOOP, VK_DISK_WOOD, VK_DISK, "painting the wooden disk");
  } else if (!vkHas(VK_DISK) && disks === 0) {
    const res = await vkFloorClick(bot, job, VK_FLOOR.unicorn, "Study", VK_DISK);
    if (ardSaid(res, /there is a hole in this unicorn/i))
      job.data.disks = 1;
  } else if (!vkHas(VK_DISK_WOOD)) {
    const res = await vkFloorClick(bot, job, VK_FLOOR.bull, "Study", VK_DISK_WOOD);
    if (ardSaid(res, /there is a hole in this bull/i))
      job.data.disks = 2;
  } else if (!vkHas(VK_HERRING)) {
    await vkFloorClick(bot, job, VK_FLOOR.bookcase, "Search", VK_HERRING);
  } else {
    await vkFloorUse(bot, job, VK_FLOOR.range, VK_HERRING, VK_GOOP);
  }
}

// The scales want four fifths of a bucket; there are a five-fifths bucket and a three-fifths jug.
async function vkMeasureWater(bot, job) {
  job.stage = "puzzle_scales";
  if (!job.data.scalesTried) { // open for good once it was balanced
    job.data.scalesTried = true;
    await vkFloorClick(bot, job, VK_FLOOR.scales, "Open", VK_VASE);
    return;
  }
  const jug = vkLevel(VK_JUGS);
  const bucket = vkLevel(VK_BUCKETS);
  if (jug < 0)
    await vkOpenAndSearch(bot, job, VK_FLOOR.chest, VK_JUGS[0]);
  else if (bucket < 0)
    await vkOpenAndSearch(bot, job, VK_FLOOR.cupboard, VK_BUCKETS[0]);
  else if (bucket === 4)
    await vkFloorUse(bot, job, VK_FLOOR.scales, VK_BUCKETS[4], VK_VASE);
  else if (bucket === 5)
    await vkFloorUse(bot, job, VK_FLOOR.drain, VK_BUCKETS[5], VK_BUCKETS[0]);
  else if (jug > 0 && (bucket === 0 || jug === 3))
    await vkCombine(bot, job, VK_JUGS[jug], VK_BUCKETS[bucket], VK_BUCKETS[Math.min(5, bucket + jug)], "pouring the jug into the bucket");
  else
    await vkFloorUse(bot, job, VK_FLOOR.tap, VK_JUGS[jug], VK_JUGS[3]);
}

async function vkMuralRoom(bot, job) {
  const mural = { loc: { ids: [4179] }, stand: new Tile(2635, 3663, 0) };
  if (vkHas(VK_HOUSE_KEY)) {
    job.stage = "puzzle_exit";
    await ardUseLoc(bot, job, { loc: { ids: [4166] }, stand: new Tile(2636, 3666, 0), radius: 0, itemId: VK_HOUSE_KEY, label: "Peer's back door", gaps: 1, done: () => !vkInEastRoom(localTile()) });
    return;
  }
  if (vkHas(VK_DISK) && (job.data.disks ?? 0) < 2) {
    job.stage = "puzzle_mural";
    const before = invCountById(VK_DISK);
    await ardUseLoc(bot, job, { ...mural, itemId: VK_DISK, label: "mural", done: () => invCountById(VK_DISK) < before });
    if (invCountById(VK_DISK) < before)
      job.data.disks = (job.data.disks ?? 0) + 1;
    if (vkHas(VK_LID))
      job.data.disks = 2;
    return;
  }
  if ((job.data.disks ?? 0) >= 2 && !vkHas(VK_LID)) {
    job.stage = "puzzle_lid";
    await ardUseLoc(bot, job, { ...mural, op: "Study", label: "mural lid", done: () => vkHas(VK_LID) });
    if (!vkHas(VK_LID))
      job.data.disks = 0; // one is missing after all: the heads upstairs tell which
    return;
  }
  job.stage = "puzzle_back_up";
  await ardUseLoc(bot, job, { loc: { ids: [4164] }, stand: new Tile(2635, 3663, 0), op: "Climb-up", label: "puzzle ladder", done: () => vkInPuzzle(localTile()) });
}

async function vkSeer(bot, job, F) {
  const here = localTile();
  if (vkInPuzzle(here)) {
    await vkPuzzleFloor(bot, job);
  } else if (vkInEastRoom(here)) {
    await vkMuralRoom(bot, job);
  } else if (vkInWestRoom(here)) {
    job.stage = "puzzle_up";
    await ardUseLoc(bot, job, { loc: { ids: [4163] }, stand: new Tile(2631, 3664, 0), op: "Climb-up", label: "Peer's ladder", done: () => vkInPuzzle(localTile()) });
  } else if (!F.open.seer) {
    job.stage = "start_seer";
    await vkTalk(bot, job, VK_PEER, VK_VOTE);
  } else {
    return await vkEnterHouse(bot, job);
  }
  return "in_progress";
}

// ---- Ways out of the places the walker cannot leave ----
async function vkGetOut(bot, job) {
  const here = localTile();
  job.stage = "way_out";
  if (questMainModal() !== -1)
    questCloseWindow(bot);
  if (vkInMaze(here))
    await vkEscapeRope(bot, job);
  else if (vkInArena(here))
    await vkLeaveArena(bot, job);
  else if (vkOnLoft(here))
    await ardUseLoc(bot, job, { loc: { ids: [4189] }, stand: new Tile(2667, 3693, 1), op: "Climb-down", label: "loft ladder", done: () => !vkOnLoft(localTile()) });
  else if (vkInPuzzle(here))
    await vkTrapdoor(bot, job, false);
  else if (vkInEastRoom(here))
    await ardUseLoc(bot, job, { loc: { ids: [4164] }, stand: new Tile(2635, 3663, 0), op: "Climb-up", label: "puzzle ladder", done: () => vkInPuzzle(localTile()) });
  else if (vkInWestRoom(here)) // costs what was gathered inside
    await ardUseLoc(bot, job, { loc: { ids: [4165] }, stand: new Tile(2631, 3666, 0), radius: 0, op: "Open", label: "Peer's door (out)", gaps: 1, done: () => !vkInWestRoom(localTile()) });
}

export const FREMENNIK_TRIALS_QUEST = {
  aioId: "viking",
  name: "The Fremennik Trials",
  allowCrossWwm: false,
  side: "west",
  isCommitted: (t) => vkSealed(t),
  noJournalAt: (t) => vkInArena(t), // Koschei does not come while a window is open

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("viking");
    if (isQuestComplete(status))
      return "complete";
    const here = localTile();
    if (vkInArena(here)) { // his hits close the journal, and the last form must be allowed to win
      await vkKoschei(bot, job);
      return "in_progress";
    }
    if (questMainModal() !== -1)
      questCloseWindow(bot);
    if (ChatDialog.canContinue()) {
      await ardReadDialog(bot, job, VK_VOTE, { label: "Fremennik Trials" });
      return "in_progress";
    }
    if (vkOnLoft(here)) {
      await vkGetOut(bot, job); // where the honourable death leaves us
      job.journalDirty = true;
      return "in_progress";
    }
    if (await sustainQuestHp(bot))
      return "in_progress";

    const started = status !== "not_started";
    const F = vkJournal(job, started);
    if (!F.read) {
      job.stage = "read_journal";
      job.journalDirty = true;
      await Execution.delayTicks(3);
      return "in_progress";
    }
    if (F.votes === 7) {
      job.stage = "seven_votes";
      if (vkSealed(here))
        await vkGetOut(bot, job);
      else
        await vkTalk(bot, job, VK_BRUNDT, VK_VOTE, { gaps: 2 });
      return "in_progress";
    }
    if (vkInMaze(here)) {
      if (F.done.navigator)
        await vkGetOut(bot, job);
      else
        await vkNavigator(bot, job, F);
      return "in_progress";
    }
    if (vkSealed(here)) {
      if (F.done.seer)
        await vkGetOut(bot, job);
      else
        await vkSeer(bot, job, F);
      return "in_progress";
    }

    // One trip to the bank packs everything the first four trials take.
    const need = [...vkNeeds(bot, job, F), ...vkBankedParts(bot, F)];
    if (!need.every(vkHeld)) {
      job.stage = "kit";
      const res = await ensureQuestLoadout(bot, { required: need, optionalFood: 5, bankTile: VK_BANK, keepIds: vkKeep() });
      return res === "missing_items" ? "abort_missing_items" : "in_progress";
    }
    if (!started) {
      job.stage = "start_brundt";
      await vkTalk(bot, job, VK_BRUNDT, [/do you have any quests/i, /yes, i am interested/i, /i want to become a fremennik/i]);
      return "in_progress";
    }
    if (!F.done.navigator)
      await vkNavigator(bot, job, F);
    else if (!F.done.merchant)
      await vkMerchant(bot, job, F);
    else if (!F.done.reveller && !F.open.reveller) {
      job.stage = "start_reveller";
      await vkTalk(bot, job, VK_MANNI, VK_VOTE);
    } else if (!F.done.bard && !F.open.bard) {
      job.stage = "start_bard";
      await vkTalk(bot, job, VK_OLAF, VK_VOTE);
    } else if (!F.done.bard && !vkHas(VK_ENCHANTED) && !vkHas(VK_LYRE))
      await vkMakeLyre(bot, job);
    else if (!F.done.reveller && (vkHas(VK_LOW_KEG) ? !vkHas(VK_BEER) && !vkCracker(job) && (!vkHas(VK_KEG) || job.data.caught) : !vkHas(VK_KEG)))
      await vkShopForManni(bot, job); // in Seers' Village, where the wool was spun
    else if (!F.done.bard && !vkHas(VK_ENCHANTED))
      await vkEnchantLyre(bot, job);
    else if (!F.done.reveller)
      await vkReveller(bot, job);
    else if (!F.done.bard)
      await vkPerform(bot, job);
    else if (!F.done.hunter)
      return await vkHunter(bot, job, F);
    else if (!F.done.warrior)
      return await vkWarrior(bot, job, F);
    else if (!F.done.seer)
      return await vkSeer(bot, job, F);
    else
      job.journalDirty = true;
    return "in_progress";
  },

  async onFinish(bot, job) {
    for (let i = 0; i < 12 && vkSealed(localTile()); i++)
      await vkGetOut(bot, job);
  }
};
