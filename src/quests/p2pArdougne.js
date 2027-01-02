// src/quests/p2pArdougne.js: Phase 4B: Plague City, Biohazard, Monk's Friend, Hazeel Cult & Sea Slug — 7 QP
// Stages, ids, tiles and option texts checked against the 2004scape 289 content (quest_elena, quest_biohazard,
// quest_drunkmonk, quest_hazeelcult, quest_seaslug and the Ardougne / fishing platform areas).
import { ChatDialog, Equipment, Execution, Tile } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isSameSideOfMountain, isWithinTile, localTile, safeDepositAllExcept, walkNear } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { advanceQuestDialog, climbTransition, ensureQuestLoadout, findQuestItem, findQuestLoc, questClearFailure, questFightAndLoot, questLootGroundItems, questNoteFailure, questPrepCombatAtBank, questProgress, questSetProgress, sustainQuestHp, talkThrough, questWalkedTo } from "./helpers.js";
import { questSafespotFight } from "./safespot.js";

// ----------------------------------------------------------------------------
// Shared steps for the five Ardougne quests
// ----------------------------------------------------------------------------
const ARD_MAX_PAGES = 90; // the client splits long speeches into several pages
const ARD_NORTH_BANK = BANKS_2004.ardougneNorth.tile;

const ardHas = (id) => invCountById(id) > 0;
export const ardWorn = (id) => Equipment.items().some((i) => i && i.id === id);
const ardOwns = (id) => ardHas(id) || ardWorn(id);
const ardBanked = (bot, id) => (bot.cachedBankOnly.get(id) ?? 0) > 0;
export const ardBox = (minX, maxX, minZ, maxZ, level = null) => (t) => !!t && t.x >= minX && t.x <= maxX && t.z >= minZ && t.z <= maxZ
  && (level === null || (t.level ?? 0) === level);
export const ardSaid = (res, re) => re.test([...res.texts, ...res.optionsPicked].join(" ").replace(/[|\s]+/g, " "));

// Reads an open conversation to its end. `gaps` = how many times the script closes the chat box and reopens it.
export async function ardReadDialog(bot, job, matchers, { label, gaps = 0, done = null, first = null }) {
  const res = first ?? await advanceQuestDialog(bot, matchers, { label, maxPages: ARD_MAX_PAGES });
  for (let i = 0; i < gaps && !(done && done()); i++) {
    if (!ChatDialog.isOpen())
      await Execution.delayUntil(() => ChatDialog.isOpen() || (!!done && done()), 6000);
    if (!ChatDialog.isOpen())
      break;
    const more = await advanceQuestDialog(bot, matchers, { label, maxPages: ARD_MAX_PAGES });
    res.talked = res.talked || more.talked;
    res.texts.push(...more.texts);
    res.optionsPicked.push(...more.optionsPicked);
  }
  job.journalDirty = true;
  return res;
}

export async function ardTalk(bot, job, npc, tile, matchers = [], { label = npc, gaps = 0, done = null, radius = 8 } = {}) {
  const first = await talkThrough(bot, npc, tile, matchers, { label, radius, maxPages: ARD_MAX_PAGES });
  return await ardReadDialog(bot, job, matchers, { label, gaps: first.talked ? gaps : 0, done, first });
}

// Walks up to scenery, clicks it (or uses `itemId` on it), then reads whatever it says until `done`.
export async function ardUseLoc(bot, job, { loc, stand, op = null, itemId = null, matchers = [], label, done = null, gaps = 0, waitMs = 5000, radius = 1 }) {
  const none = { talked: false, texts: [], optionsPicked: [] };
  if (!isWithinTile(stand, radius)) {
    bot.status = `walking to ${label}`;
    await walkNear(stand, radius, false);
    if (!questWalkedTo(bot, job.data, stand, radius + 1, label))
      return none;
  }
  const target = findQuestLoc(loc);
  const item = itemId === null ? null : findQuestItem(itemId);
  if (!target || (itemId !== null && !item)) {
    questNoteFailure(bot, job.data, label);
    return none;
  }
  bot.status = itemId === null ? `${op}: ${label}` : `using ${item.name} on ${label}`;
  if (item)
    await item.useOn(target);
  else if (!await interactAny(target, [op]))
    return none;
  await Execution.delayUntil(() => ChatDialog.isOpen() || (!!done && done()), waitMs);
  const res = await ardReadDialog(bot, job, matchers, { label, gaps, done });
  if (done && !done())
    await Execution.delayUntil(done, waitMs);
  if (!done || done())
    questClearFailure(job.data, label);
  else
    questNoteFailure(bot, job.data, label);
  return res;
}

// Quest doors, gates, stairs and fences: click from `stand` until `passed`.
export async function ardPass(bot, job, spec) {
  if (spec.done(localTile()))
    return true;
  const res = await ardUseLoc(bot, job, { op: "Open", ...spec, done: () => spec.done(localTile()) });
  spec.onText?.(res);
  return spec.done(localTile());
}

// Both halves of the Priest gown share one name, so wear by item id.
export async function ardWear(id) {
  if (ardWorn(id))
    return true;
  const item = findQuestItem(id);
  if (!item)
    return false;
  await interactAny(item, ["Wear", "Wield"]);
  await Execution.delayUntil(() => ardWorn(id), 3000);
  return ardWorn(id);
}

export async function ardTake(bot, id, stand) {
  if (!isWithinTile(stand, 1)) {
    bot.status = "walking to a quest item";
    await bot.safeWalkNear(stand, 1, "quest item");
    return false;
  }
  return await questLootGroundItems(bot, { ids: [id], anchorTile: stand, radius: 8 });
}

// Banks everything but `keepIds` when the pack has too little room for what the quest hands over.
export async function ardMakeRoom(bot, slots, bankTile, keepIds) {
  if (invFree() >= slots)
    return true;
  if (!isWithinTile(bankTile, 6)) {
    bot.status = "quest prep: banking for pack space";
    await bot.safeWalkNear(bankTile, 2, "quest bank");
    return false;
  }
  if (!await bot.openBankReady()) {
    await Execution.delayTicks(3);
    return false;
  }
  const names = keepIds.map((id) => findQuestItem(id)?.name).filter(Boolean);
  await safeDepositAllExcept(["Coins", ...names]);
  await bot.closeBankAndSync();
  return invFree() >= slots;
}

async function ardFetch(bot, ids, bankTile, keepIds) {
  const required = ids.map((r) => (typeof r === "number" ? { id: r, qty: 1 } : r));
  return await ensureQuestLoadout(bot, { required, optionalFood: 0, bankTile, keepIds });
}

// ----------------------------------------------------------------------------
// 1. Plague City (1 QP, unlocks Ardougne Teleport!)
// ----------------------------------------------------------------------------
const PC_ROPE = 954;
const PC_SPADE = 952;
const PC_WATER = 1929;
const PC_BERRIES = 2126;
const PC_MILK = 1927;
const PC_CHOC_DUST = 1975;
const PC_CHOC_MILK = 1977;
const PC_SNAPE_GRASS = 231;
const PC_WARRANT = 1503;
const PC_CURE = 1504;
const PC_MASK = 1506;
const PC_KEY = 1507;
const PC_NOTE = 1508;
const PC_BOOK = 1509;
const PC_PICTURE = 1510;
const PC_KEEP = [PC_ROPE, PC_SPADE, PC_WATER, PC_BERRIES, PC_MILK, PC_CHOC_DUST, PC_CHOC_MILK, PC_SNAPE_GRASS, PC_WARRANT, PC_CURE, PC_MASK, PC_KEY, PC_NOTE, PC_BOOK, PC_PICTURE];

const PC_EDMOND_TILE = new Tile(2568, 3333, 0);
const PC_ALRENA_TILE = new Tile(2573, 3333, 0);
const PC_BACK_ROOM = new Tile(2575, 3334, 0); // picture on the table, cupboard with the spare mask
const PC_MUD_STAND = new Tile(2566, 3331, 0); // plants block the tiles beside the patch
const PC_SEWER_EDMOND = new Tile(2535, 9719, 0);
const PC_PIPE_STAND = new Tile(2530, 9703, 0);
const PC_JETHICK_TILE = new Tile(2540, 3305, 0);
const PC_CLERK_TILE = new Tile(2529, 3317, 0); // Bravek must be within 7 tiles for the clerk to reach him

const pcInSewer = ardBox(2524, 2574, 9700, 9740);
const pcInCell = ardBox(2540, 2542, 9670, 9673);
const pcInBasement = ardBox(2536, 2542, 9669, 9673);
const pcInHouse = ardBox(2532, 2541, 3268, 3271, 0); // the cross door stands on the south edge of z 3272, so that tile is outside
const pcInRehnisons = ardBox(2527, 2533, 3329, 3333);
const pcInBravekRoom = ardBox(2530, 2539, 3312, 3316, 0);
export const ardInWest = ardBox(2430, 2556, 3260, 3334); // West Ardougne, behind the wall

// Through the double gate in the wall between the two halves of Ardougne (opens after Biohazard). `west` is the side to
// end up on. One try per call: walks to the gate, opens it, steps clear of it on the far side.
export async function ardCrossWall(bot, job, west, label = "the wall of West Ardougne") {
  const stand = new Tile(west ? 2559 : 2555, 3300, 0);
  if (!isWithinTile(stand, 1)) {
    bot.status = `walking to ${label}`;
    await bot.safeWalkNear(stand, 1, label);
    if (!isWithinTile(stand, 2))
      return false;
  }
  await ardPass(bot, job, { loc: { ids: [2048, 2049] }, stand, op: "Open", label: "Ardougne wall gate", done: (t) => !!t && (west ? t.x <= 2557 : t.x >= 2558) });
  await walkNear(new Tile(west ? 2554 : 2560, 3300, 0), 1, false);
  return west ? ardInWest(localTile()) : !ardInWest(localTile());
}

const PC_MUD_PATCH = Object.freeze({ ids: [2532, 2531], tile: new Tile(2566, 3332, 0), tolerance: 1, nameRe: /^mud patch$/i });
const PC_MUD_PILE = Object.freeze({ loc: { ids: [2533], nameRe: /^mud pile$/i }, stand: new Tile(2562, 9737, 0), op: "Climb", done: (t) => !pcInSewer(t), label: "sewer mud pile" });
const PC_PIPE = Object.freeze({ ids: [2541], tile: new Tile(2530, 9701, 0), tolerance: 2, nameRe: /^sewer pipe$/i });
const PC_REHNISON_DOOR = Object.freeze({ ids: [2537], tile: new Tile(2531, 3328, 0), tolerance: 1 });
const PC_BRAVEK_DOOR = Object.freeze({ ids: [2528], tile: new Tile(2530, 3314, 0), tolerance: 1 });
const PC_PLAGUE_DOOR = Object.freeze({ ids: [2535], tile: new Tile(2533, 3272, 0), tolerance: 1 }); // the other cross door never opens
const PC_CELL_DOOR = Object.freeze({ ids: [2526], tile: new Tile(2539, 9672, 0), tolerance: 1 });

// Journal lines unique to each stage (quest_elena.constant). It does not separate 3-6 (watering), 20 from
// 21 (book returned) or 24 from 25 (clerk spoken to); those are settled by what doors and people say.
const PC_STAGES = [
  [28, /freed elena from the plague house/],
  [27, /need to get into the plague house and find elena/],
  [26, /need to bring bravek the hangover cure/],
  [24, /need clearance from either the head mourner/],
  [23, /need to get access to the plague house/],
  [22, /milli may have seen elena/],
  [20, /spoken to jethick/],
  [10, /old family friend named jethick/],
  [9, /tied a rope to the sewer grill/],
  [8, /need to find a way out of the sewers/],
  [7, /need to dig a tunnel into/],
  [3, /need to use water to soften/],
  [2, /need to talk to edmond about getting into/],
  [1, /need to get some dwellberries/]
];

function pcProgress(job) {
  const here = localTile();
  const floor = ardHas(PC_WARRANT) || ardHas(PC_KEY) ? 27 : ardHas(PC_NOTE) ? 26 : ardHas(PC_BOOK) ? 20 : ardInWest(here) ? 10 : ardOwns(PC_MASK) ? 2 : 1;
  return Math.max(questProgress(job, PC_STAGES, floor), pcInSewer(here) ? 8 : 0);
}

// What cannot be had inside West Ardougne. Returns item requirements still missing.
function pcMissingKit(bot, job, p) {
  const need = [];
  if (p === 1 && !ardHas(PC_BERRIES))
    need.push(PC_BERRIES);
  if (p <= 8 && !ardHas(PC_ROPE))
    need.push(PC_ROPE);
  if (!ardHas(PC_SPADE))
    need.push(PC_SPADE);
  const water = Math.max(0, 4 - (job.data.watersPoured ?? 0));
  if (p <= 6 && invCountById(PC_WATER) < water && !job.data.waterShort)
    need.push({ id: PC_WATER, qty: water });
  if (p <= 26 && !ardHas(PC_CURE)) {
    if (ardBanked(bot, PC_CURE))
      need.push(PC_CURE);
    else if (ardHas(PC_CHOC_MILK) || ardBanked(bot, PC_CHOC_MILK))
      need.push(PC_CHOC_MILK, PC_SNAPE_GRASS);
    else
      need.push(PC_MILK, PC_CHOC_DUST, PC_SNAPE_GRASS);
  }
  return need.filter((r) => typeof r !== "number" || !ardHas(r));
}

const pcNeedsPicture = (p) => (p < 20 || (p === 20 && !ardHas(PC_BOOK))) && !ardHas(PC_PICTURE);

async function pcMixCure(bot) {
  const milk = findQuestItem(PC_MILK);
  const mixed = findQuestItem(PC_CHOC_MILK);
  const from = findQuestItem(mixed ? PC_SNAPE_GRASS : PC_CHOC_DUST);
  const to = mixed ?? milk;
  if (!from || !to)
    return;
  bot.status = "Plague City: mixing the hangover cure";
  await from.useOn(to);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 3000);
  await advanceQuestDialog(bot, [], { label: "Hangover cure" });
}

// Gear and items gathered on the east side before going down the hole. Returns null once ready.
async function pcPrepare(bot, job, p) {
  if (!await ardMakeRoom(bot, 6, ARD_NORTH_BANK, PC_KEEP)) {
    job.stage = "bank_plague_kit";
    return "in_progress";
  }
  const need = pcMissingKit(bot, job, p);
  if (need.length > 0) {
    job.stage = "bank_plague_kit";
    const got = await ardFetch(bot, need, ARD_NORTH_BANK, PC_KEEP);
    if (got === "missing_items") {
      // Fewer than four buckets still helps: the journal does not say how often the soil was watered.
      const onlyWater = pcMissingKit(bot, job, p).every((r) => r?.id === PC_WATER);
      if (!onlyWater || !ardHas(PC_WATER))
        return "abort_missing_items";
      job.data.waterShort = true;
    }
    return "in_progress";
  }
  if (p <= 26 && !ardHas(PC_CURE)) {
    job.stage = "mix_hangover_cure";
    await pcMixCure(bot);
    return "in_progress";
  }
  if (p >= 2 && !ardOwns(PC_MASK)) {
    job.stage = "replace_gas_mask";
    if (ardBanked(bot, PC_MASK))
      await ardFetch(bot, [PC_MASK], ARD_NORTH_BANK, PC_KEEP);
    else
      await pcSearchMaskCupboard(bot, job);
    return "in_progress";
  }
  if (p >= 2 && pcNeedsPicture(p)) {
    job.stage = "take_elena_picture";
    if (ardBanked(bot, PC_PICTURE))
      await ardFetch(bot, [PC_PICTURE], ARD_NORTH_BANK, PC_KEEP);
    else
      await ardTake(bot, PC_PICTURE, PC_BACK_ROOM);
    return "in_progress";
  }
  if (p === 20 && !ardHas(PC_BOOK) && ardBanked(bot, PC_BOOK)) {
    job.stage = "fetch_book"; // Jethick gives no second copy while one is banked
    await ardFetch(bot, [PC_BOOK], ARD_NORTH_BANK, PC_KEEP);
    return "in_progress";
  }
  return null;
}

async function pcSearchMaskCupboard(bot, job) {
  if (!isWithinTile(PC_BACK_ROOM, 1)) {
    await bot.safeWalkNear(PC_BACK_ROOM, 1, "Alrena's cupboard");
    return;
  }
  const at = { tile: new Tile(2574, 3334, 0), tolerance: 1 };
  const open = findQuestLoc({ ids: [2525], ...at });
  await ardUseLoc(bot, job, {
    loc: { ids: [open ? 2525 : 2524], ...at }, stand: PC_BACK_ROOM, op: open ? "Search" : "Open", label: "Alrena's cupboard",
    done: () => (open ? ardHas(PC_MASK) : !!findQuestLoc({ ids: [2525], ...at }))
  });
}

async function pcEastSide(bot, job, p) {
  if (p === 28) {
    job.stage = "finish_edmond";
    if (!await ardMakeRoom(bot, 1, ARD_NORTH_BANK, PC_KEEP))
      return "in_progress";
    await ardTalk(bot, job, "Edmond", PC_EDMOND_TILE);
    return "in_progress";
  }
  if (p === 0) {
    job.stage = "start_edmond";
    const res = await ardTalk(bot, job, "Edmond", PC_EDMOND_TILE, [/can i help find her/i, /what's happened to her/i]);
    if (ardSaid(res, /can i help find her/i))
      questSetProgress(job, 1);
    return "in_progress";
  }
  const prep = await pcPrepare(bot, job, p);
  if (prep)
    return prep;

  if (p === 1) {
    job.stage = "talk_alrena_mask";
    const res = await ardTalk(bot, job, "Alrena", PC_ALRENA_TILE, [], { gaps: 2 });
    if (ardOwns(PC_MASK) || ardSaid(res, /how's that tunnel/i))
      questSetProgress(job, 2);
    return "in_progress";
  }
  if (p === 2) {
    job.stage = "talk_edmond_digging"; // the soil takes no water before this talk
    const res = await ardTalk(bot, job, "Edmond", PC_EDMOND_TILE);
    if (ardSaid(res, /now for the digging|soil is rock hard/i))
      questSetProgress(job, 3);
    return "in_progress";
  }
  const watering = p <= 6 && ardHas(PC_WATER); // out of water: the spade tells whether that was enough
  job.stage = watering ? "soften_mud" : "dig_sewer";
  if (!isWithinTile(PC_MUD_STAND, 1)) {
    await bot.safeWalkNear(PC_MUD_STAND, 1, "Edmond's garden");
    return "in_progress";
  }
  if (watering) {
    const before = invCountById(PC_WATER);
    const res = await ardUseLoc(bot, job, { loc: PC_MUD_PATCH, stand: PC_MUD_STAND, itemId: PC_WATER, label: "mud patch (water)" });
    if (invCountById(PC_WATER) < before)
      job.data.watersPoured = (job.data.watersPoured ?? 0) + 1;
    if (ardSaid(res, /now soft enough|soft enough already/i))
      questSetProgress(job, 7);
    else if (ardSaid(res, /no reason to do that/i))
      questSetProgress(job, 2);
    return "in_progress";
  }
  await ardWear(PC_MASK);
  const res = await ardUseLoc(bot, job, { loc: PC_MUD_PATCH, stand: PC_MUD_STAND, itemId: PC_SPADE, label: "mud patch (dig)", gaps: 1, done: () => pcInSewer(localTile()) });
  await ardReadDialog(bot, job, [], { label: "Falling into the sewer" });
  if (pcInSewer(localTile()) && p < 8)
    questSetProgress(job, 8);
  else if (ardSaid(res, /ground is rather hard/i)) {
    if (job.data.dryDig && !ardHas(PC_WATER))
      return "abort_missing_items";
    Object.assign(job.data, { dryDig: true, waterShort: false, watersPoured: 0 });
    questSetProgress(job, 3);
  }
  else if (ardSaid(res, /filled in/i))
    return "abort";
  return "in_progress";
}

async function pcSewer(bot, job, p) {
  // Back up for anything West Ardougne does not have.
  const lacking = p < 28 && ((p === 8 && !ardHas(PC_ROPE)) || (p <= 26 && !ardHas(PC_CURE)) || pcNeedsPicture(p) || !ardOwns(PC_MASK));
  if (p === 28 || lacking) {
    job.stage = p === 28 ? "leave_sewer" : "sewer_back_for_items";
    await ardPass(bot, job, PC_MUD_PILE);
    return "in_progress";
  }
  if (p === 8) {
    job.stage = "tie_rope_to_grill";
    const res = await ardUseLoc(bot, job, { loc: PC_PIPE, stand: PC_PIPE_STAND, itemId: PC_ROPE, label: "sewer pipe (rope)" });
    if (ardSaid(res, /you tie the end of the rope/i))
      questSetProgress(job, 9);
    return "in_progress";
  }
  if (p === 9) {
    job.stage = "pull_grill_edmond";
    await walkNear(PC_SEWER_EDMOND, 3, false);
    const res = await ardTalk(bot, job, "Edmond", PC_SEWER_EDMOND);
    if (ardSaid(res, /that's done the job|have you found elena/i))
      questSetProgress(job, 10);
    else if (ardSaid(res, /iron grill blocking/i))
      questSetProgress(job, 8);
    return "in_progress";
  }
  job.stage = "climb_sewer_pipe";
  if (!await ardWear(PC_MASK))
    return "in_progress";
  const passed = await ardPass(bot, job, {
    loc: PC_PIPE, stand: PC_PIPE_STAND, op: "Search", label: "sewer pipe", waitMs: 8000, done: (t) => ardInWest(t),
    onText: (r) => ardSaid(r, /can't pull it off alone/i) && questSetProgress(job, 9)
  });
  if (passed)
    await Execution.delayTicks(1);
  return "in_progress";
}

async function pcBasement(bot, job, p) {
  if (p === 28 && pcInCell(localTile())) {
    job.stage = "leave_cell";
    await ardPass(bot, job, { loc: PC_CELL_DOOR, stand: new Tile(2540, 9672, 0), label: "Elena's cell door (out)", done: (t) => !pcInCell(t) });
    return "in_progress";
  }
  if (p === 27 && (ardHas(PC_KEY) || pcInCell(localTile()))) {
    job.stage = "free_elena";
    if (!await ardPass(bot, job, { loc: PC_CELL_DOOR, stand: new Tile(2539, 9672, 0), label: "Elena's cell door", gaps: 1, done: (t) => pcInCell(t) }))
      return "in_progress";
    const res = await ardTalk(bot, job, "Elena", new Tile(2541, 9672, 0));
    if (ardSaid(res, /go and see my father/i))
      questSetProgress(job, 28);
    return "in_progress";
  }
  job.stage = "leave_basement";
  await ardPass(bot, job, { loc: { ids: [2523], nameRe: /^spooky stairs$/i }, stand: new Tile(2537, 9670, 0), op: "Walk-Up", label: "plague house stairs (up)", done: (t) => !pcInBasement(t) });
  return "in_progress";
}

async function pcHouse(bot, job, p) {
  if (p !== 27) {
    job.stage = "leave_plague_house";
    await ardPass(bot, job, { loc: PC_PLAGUE_DOOR, stand: new Tile(2533, 3271, 0), label: "plague house door (out)", done: (t) => !pcInHouse(t) });
    return "in_progress";
  }
  if (!ardHas(PC_KEY)) {
    job.stage = "find_cell_key";
    await ardUseLoc(bot, job, { loc: { ids: [2530], nameRe: /^barrel$/i }, stand: new Tile(2535, 3268, 0), op: "Search", label: "plague house barrel", done: () => ardHas(PC_KEY) });
    return "in_progress";
  }
  job.stage = "enter_basement";
  await ardPass(bot, job, { loc: { ids: [2522], nameRe: /^spooky stairs$/i }, stand: new Tile(2536, 3271, 0), op: "Walk-Down", label: "plague house stairs", done: (t) => pcInBasement(t) });
  return "in_progress";
}

async function pcRehnisons(bot, job, p) {
  const level = localTile()?.level ?? 0;
  if (p <= 21 && level === 0) {
    job.stage = "talk_rehnisons";
    const res = await ardTalk(bot, job, ["Ted Rehnison", "Martha Rehnison"], new Tile(2531, 3331, 0), [], { label: "Rehnisons" });
    if (ardSaid(res, /milli is upstairs/i))
      questSetProgress(job, 22);
    else if (ardSaid(res, /any luck with finding/i))
      questSetProgress(job, 23);
    return "in_progress";
  }
  if (p === 22 && level === 0) {
    job.stage = "rehnison_stairs_up";
    await ardPass(bot, job, { loc: { ids: [2539], nameRe: /^stairs$/i }, stand: new Tile(2528, 3331, 0), op: "Walk-up", label: "Rehnison stairs", done: (t) => (t?.level ?? 0) === 1 });
    return "in_progress";
  }
  if (p === 22) {
    job.stage = "talk_milli";
    const res = await ardTalk(bot, job, "Milli Rehnison", new Tile(2531, 3330, 1));
    if (ardSaid(res, /which building|have you found elena yet/i))
      questSetProgress(job, 23);
    return "in_progress";
  }
  job.stage = "leave_rehnisons";
  if (level > 0)
    await ardPass(bot, job, { loc: { ids: [2540], nameRe: /^stairs$/i }, stand: new Tile(2527, 3331, 1), op: "Walk-down", label: "Rehnison stairs (down)", done: (t) => (t?.level ?? 0) === 0 });
  else
    await ardPass(bot, job, { loc: PC_REHNISON_DOOR, stand: new Tile(2531, 3329, 0), label: "Rehnison door (out)", done: (t) => !pcInRehnisons(t) });
  return "in_progress";
}

async function pcBravekRoom(bot, job, p) {
  if ((p === 24 && job.data.clerkDone) || (p === 26 && ardHas(PC_CURE)) || (p === 27 && !ardHas(PC_WARRANT))) {
    job.stage = "talk_bravek";
    const res = await ardTalk(bot, job, "Bravek", new Tile(2536, 3314, 0), [/do you know what is in the cure/i, /this is really important/i, /they won't listen to me/i]);
    if (ardHas(PC_WARRANT) || ardSaid(res, /that's much better|thanks again for the hangover cure/i))
      questSetProgress(job, 27);
    else if (ardSaid(res, /tatty piece of paper|trudi's hangover cures/i))
      questSetProgress(job, 26);
    return "in_progress";
  }
  job.stage = "leave_bravek";
  await ardPass(bot, job, { loc: PC_BRAVEK_DOOR, stand: new Tile(2530, 3314, 0), label: "Bravek's door (out)", done: (t) => !pcInBravekRoom(t) });
  return "in_progress";
}

async function pcLeaveWest(bot, job, stage) {
  job.stage = stage;
  const manhole = { tile: new Tile(2529, 3303, 0), tolerance: 1 };
  const open = findQuestLoc({ ids: [2544], ...manhole });
  await ardUseLoc(bot, job, {
    loc: { ids: [open ? 2544 : 2543], ...manhole }, stand: new Tile(2529, 3304, 0), op: open ? "Climb-down" : "Open", label: "West Ardougne manhole",
    done: () => (open ? pcInSewer(localTile()) : !!findQuestLoc({ ids: [2544], ...manhole }))
  });
  return "in_progress";
}

async function pcWestStreets(bot, job, p) {
  if ((localTile()?.level ?? 0) > 0) {
    await bot.descendUpperFloorIfNeeded(PC_JETHICK_TILE, true);
    return "in_progress";
  }
  if (p === 28)
    return await pcLeaveWest(bot, job, "leave_west_ardougne");

  if (p < 20 || (p === 20 && job.data.needBook && !ardHas(PC_BOOK))) {
    if (!ardHas(PC_PICTURE) || (p === 20 && ardBanked(bot, PC_BOOK)))
      return await pcLeaveWest(bot, job, "back_for_picture");
    job.stage = "talk_jethick";
    await walkNear(PC_JETHICK_TILE, 3, false);
    const res = await ardTalk(bot, job, "Jethick", PC_JETHICK_TILE, [/looking for a woman from east ardougne/i]);
    if (ardSaid(res, /i recognise her/i) || ardHas(PC_BOOK)) {
      job.data.needBook = false;
      questSetProgress(job, 20);
    }
    return "in_progress";
  }
  if (p <= 22) {
    job.stage = "return_book_rehnisons"; // once the book is back the door just opens
    await ardPass(bot, job, {
      loc: PC_REHNISON_DOOR, stand: new Tile(2531, 3327, 0), label: "Rehnison door", gaps: 1, done: (t) => pcInRehnisons(t),
      onText: (r) => { job.data.needBook = ardSaid(r, /we don't want any/i) && !ardSaid(r, /come in then/i); }
    });
    return "in_progress";
  }
  if (p === 23) {
    job.stage = "try_plague_house";
    const res = await ardUseLoc(bot, job, { loc: PC_PLAGUE_DOOR, stand: new Tile(2533, 3273, 0), op: "Open", label: "plague house door", matchers: [/i think a kidnap victim is in here/i, /i want to check anyway/i] });
    if (ardSaid(res, /apply to the head mourner/i))
      questSetProgress(job, 24);
    return "in_progress";
  }
  if (p === 24 && !job.data.clerkDone) {
    job.stage = "talk_clerk";
    if (!isWithinTile(PC_CLERK_TILE, 1))
      await walkNear(PC_CLERK_TILE, 0, false);
    const res = await ardTalk(bot, job, "Clerk", PC_CLERK_TILE, [/need permission to enter a plague house/i, /this is urgent though/i]);
    job.data.clerkDone = ardSaid(res, /suppose they can come in|will see you now/i);
    return "in_progress";
  }
  if (p === 26 && !ardHas(PC_CURE))
    return await pcLeaveWest(bot, job, "back_for_hangover_cure");
  if (p < 27 || !ardHas(PC_WARRANT)) {
    job.stage = "enter_bravek_office";
    await ardPass(bot, job, {
      loc: PC_BRAVEK_DOOR, stand: new Tile(2529, 3314, 0), label: "Bravek's door", done: (t) => pcInBravekRoom(t),
      onText: (r) => { if (ardSaid(r, /go away, i'm busy/i)) job.data.clerkDone = false; }
    });
    return "in_progress";
  }
  job.stage = "enter_plague_house";
  await ardPass(bot, job, { loc: PC_PLAGUE_DOOR, stand: new Tile(2533, 3273, 0), label: "plague house door", gaps: 1, done: (t) => pcInHouse(t) });
  return "in_progress";
}

export const PLAGUE_CITY_QUEST = {
  aioId: "plaguecity",
  name: "Plague City",
  allowCrossWwm: false,
  side: "west",

  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("plaguecity");
    if (isQuestComplete(status))
      return "complete";

    const p = status === "not_started" ? 0 : pcProgress(job);
    const here = localTile();
    if (pcInSewer(here))
      return await pcSewer(bot, job, p);
    if (pcInBasement(here))
      return await pcBasement(bot, job, p);
    if (pcInHouse(here))
      return await pcHouse(bot, job, p);
    if (pcInRehnisons(here))
      return await pcRehnisons(bot, job, p);
    if (pcInBravekRoom(here))
      return await pcBravekRoom(bot, job, p);
    if (ardInWest(here))
      return await pcWestStreets(bot, job, p);
    return await pcEastSide(bot, job, p);
  }
};

// ----------------------------------------------------------------------------
// 2. Biohazard (3 QP, unlocks West Ardougne gate!) — Prereq: Plague City
// ----------------------------------------------------------------------------
const BH_ETHENEA = 415;
const BH_HONEY = 416;
const BH_BROLINE = 417;
const BH_SAMPLE = 418;
const BH_TOUCH_PAPER = 419;
const BH_DISTILLATOR = 420;
const BH_BIRD_FEED = 422;
const BH_MOURNER_KEY = 423;
const BH_PIGEONS = 424;
const BH_EMPTY_CAGE = 425;
const BH_GOWN_TOP = 426;
const BH_GOWN_SKIRT = 428;
const BH_DOCTOR_GOWN = 430;
const BH_APPLES = 1984;
const BH_KEEP = [BH_ETHENEA, BH_HONEY, BH_BROLINE, BH_SAMPLE, BH_TOUCH_PAPER, BH_DISTILLATOR, BH_BIRD_FEED, BH_MOURNER_KEY, BH_PIGEONS, BH_GOWN_TOP, BH_GOWN_SKIRT, BH_DOCTOR_GOWN, BH_APPLES];
// Each errand boy only keeps one of the vials safe; any other vial is drunk, sold or painted with.
const BH_ERRANDS = [
  { npc: "Chancy", id: BH_HONEY, give: /vial of liquid honey/i, inn: new Tile(3270, 3391, 0) },
  { npc: "DeVinci", id: BH_ETHENEA, give: /vial of ethenea/i, inn: new Tile(3274, 3390, 0) },
  { npc: "Hops", id: BH_BROLINE, give: /vial of sulphuric broline/i, inn: new Tile(3268, 3389, 0) }
];
const BH_ELENA_TILE = new Tile(2592, 3336, 0);
const BH_JERICO_TILE = new Tile(2612, 3324, 0);
const BH_OMART_TILE = new Tile(2559, 3267, 0);
const BH_KILRON_TILE = new Tile(2556, 3267, 0);
const BH_TOWER_STAND = new Tile(2562, 3300, 0); // also inside the zone where the pigeons fly
const BH_CHEMIST_TILE = new Tile(2934, 3209, 0);
const BH_ERRAND_TILE = new Tile(2933, 3218, 0);
const BH_LATHAS_F1 = new Tile(2578, 3293, 1);

const bhInElenas = ardBox(2590, 2592, 3334, 3338);
const bhInYard = ardBox(2542, 2555, 3328, 3333, 0);
const bhInHqGround = ardBox(2542, 2555, 3321, 3327, 0);
const bhInHqLanding = ardBox(2542, 2546, 3321, 3327, 1);
const bhInHqStore = ardBox(2552, 2554, 3325, 3326, 1);
const bhInHqUpstairs = ardBox(2547, 2555, 3321, 3327, 1); // sick mourners; the crate store is behind a gate in here
const bhInQuarter = ardBox(3264, 3290, 3374, 3408); // south-east Varrock, behind the searching guard
const bhInGuidors = ardBox(3283, 3286, 3380, 3383, 0);

const BH_FENCE = Object.freeze({ ids: [2068], tile: new Tile(2541, 3331, 0), tolerance: 1 });
const BH_HQ_DOOR = Object.freeze({ ids: [2036], tile: new Tile(2551, 3320, 0), tolerance: 1 });
const BH_HQ_DOOR_UP = Object.freeze({ ids: [2034], tile: new Tile(2547, 3325, 1), tolerance: 1 });
const BH_STORE_GATE = Object.freeze({ ids: [2058, 2060], tile: new Tile(2551, 3326, 1), tolerance: 1 });
const BH_GUIDOR_DOOR = Object.freeze({ ids: [2032], tile: new Tile(3282, 3382, 0), tolerance: 1 });
const BH_VARROCK_GATE = Object.freeze({ ids: [2050, 2051], tile: new Tile(3264, 3405, 0), tolerance: 1 });
const BH_ELENA_DOOR = Object.freeze({ ids: [2054], tile: new Tile(2592, 3339, 0), tolerance: 1 });

// Journal lines unique to each stage (quest_biohazard.constant).
const BH_STAGES = [
  [15, /need to confront the king/],
  [14, /apparently there is no plague/],
  [12, /must smuggle the items/],
  [10, /asked me to take the following items/],
  [7, /managed to find elena's distillator/],
  [6, /unkindly poisoned the mourners/],
  [5, /somewhere in this city is elena's distillator/],
  [4, /surrounded by flapping pigeons/],
  [3, /chucked some birdfeed/],
  [2, /will be able to get me over the wall/],
  [1, /need to talk to jerico/]
];

function bhProgress(job) {
  const held = (...ids) => ids.some((id) => ardHas(id));
  const floor = held(BH_TOUCH_PAPER) ? 12 : held(BH_SAMPLE) ? 10 : held(BH_DISTILLATOR) ? 7 : ardOwns(BH_DOCTOR_GOWN) || held(BH_MOURNER_KEY) ? 6 : held(BH_EMPTY_CAGE) ? 4 : held(BH_BIRD_FEED) ? 2 : 1;
  return questProgress(job, BH_STAGES, floor);
}

// Gets onto the right side of White Wolf Mountain. True once there.
async function bhOnSide(bot, side, tile) {
  if (isSameSideOfMountain(localTile(), tile))
    return true;
  await bot.crossMountainViaBoatBridge(side);
  return false;
}

async function bhTalkElena(bot, job, matchers = [], opts = {}) {
  if (!bhInElenas(localTile())) {
    if (!isWithinTile(new Tile(2592, 3340, 0), 3)) {
      await bot.safeWalkNear(new Tile(2592, 3340, 0), 1, "Elena's house");
      return null;
    }
    await ardPass(bot, job, { loc: BH_ELENA_DOOR, stand: new Tile(2592, 3339, 0), label: "Elena's front door", done: (t) => bhInElenas(t) });
    if (!bhInElenas(localTile()))
      return null;
  }
  return await ardTalk(bot, job, "Elena", BH_ELENA_TILE, matchers, opts);
}

// Walks out of whatever closed-off place the last step ended in. True once in the open.
async function bhLeaveRooms(bot, job) {
  const here = localTile();
  const way = bhInHqStore(here) ? { loc: BH_STORE_GATE, stand: new Tile(2552, 3326, 1), label: "store gate (out)", done: (t) => !bhInHqStore(t) }
    : bhInHqUpstairs(here) ? { loc: BH_HQ_DOOR_UP, stand: new Tile(2547, 3325, 1), label: "upstairs door (out)", done: (t) => !bhInHqUpstairs(t) }
      : bhInHqLanding(here) ? { loc: { ids: [1740], tile: new Tile(2543, 3325, 1), tolerance: 1 }, stand: new Tile(2544, 3325, 1), op: "Climb-down", label: "mourner HQ stairs (down)", done: (t) => (t?.level ?? 0) === 0 }
        : bhInHqGround(here) ? { loc: BH_HQ_DOOR, stand: new Tile(2551, 3321, 0), label: "mourner HQ door (out)", done: (t) => !bhInHqGround(t) }
          : bhInYard(here) ? { loc: BH_FENCE, stand: new Tile(2542, 3331, 0), op: "Climb-over", label: "mourner HQ fence (out)", done: (t) => !bhInYard(t) }
            : bhInGuidors(here) ? { loc: BH_GUIDOR_DOOR, stand: new Tile(3283, 3382, 0), label: "Guidor's door (out)", done: (t) => !bhInGuidors(t) }
              : bhInElenas(here) ? { loc: BH_ELENA_DOOR, stand: new Tile(2592, 3338, 0), label: "Elena's front door (out)", done: (t) => !bhInElenas(t) }
                : null;
  if (!way)
    return true;
  if (way.loc === BH_HQ_DOOR) {
    // The open stair-room door swings across the gap between the table and the chairs: step through, then shut it.
    if (here.x < 2547) {
      bot.status = "leaving the stair room";
      await walkNear(new Tile(2547, 3326, 0), 0, false);
      return false;
    }
    const door = findQuestLoc({ ids: [1531], tile: new Tile(2547, 3325, 0), tolerance: 1 });
    if (door) {
      bot.status = "closing the stair-room door";
      if (await interactAny(door, ["Close"])) {
        await Execution.delayTicks(3);
        return false;
      }
    }
  }
  await ardPass(bot, job, way);
  return false;
}

async function bhLeaveWest(bot, job) {
  if (!await bhLeaveRooms(bot, job))
    return;
  await walkNear(BH_KILRON_TILE, 2, false);
  await ardTalk(bot, job, "Kilron", BH_KILRON_TILE, [/^yes i do/i], { gaps: 1, done: () => !ardInWest(localTile()) });
}

async function bhPassVarrockGate(bot, job, inward) {
  const stand = new Tile(inward ? 3263 : 3264, 3405, 0);
  if (!isWithinTile(stand, 2)) {
    await bot.safeWalkNear(stand, 1, "south-east Varrock gate");
    if (!isWithinTile(stand, 2))
      return;
  }
  // The guard searches everyone on the way in, with pauses, and takes any vial he finds.
  await ardPass(bot, job, { loc: BH_VARROCK_GATE, stand, label: "Varrock gate", gaps: 3, waitMs: 9000, done: (t) => bhInQuarter(t) === inward });
}

async function bhGetFeedAndPigeons(bot, job, p) {
  if (!ardHas(BH_PIGEONS) && !await ardMakeRoom(bot, 3, ARD_NORTH_BANK, BH_KEEP))
    return false;
  if (p === 2 && !ardHas(BH_BIRD_FEED)) {
    job.stage = "get_bird_feed";
    if (ardBanked(bot, BH_BIRD_FEED)) {
      await ardFetch(bot, [BH_BIRD_FEED], ARD_NORTH_BANK, BH_KEEP);
      return false;
    }
    const stand = new Tile(2611, 3325, 0);
    if (!isWithinTile(stand, 1)) {
      await bot.safeWalkNear(stand, 1, "Jerico's cupboard");
      return false;
    }
    const at = { tile: new Tile(2611, 3326, 0), tolerance: 1 };
    const open = findQuestLoc({ ids: [2057], ...at });
    await ardUseLoc(bot, job, {
      loc: { ids: [open ? 2057 : 2056], ...at }, stand, op: open ? "Search" : "Open", label: "Jerico's cupboard",
      done: () => (open ? ardHas(BH_BIRD_FEED) : !!findQuestLoc({ ids: [2057], ...at }))
    });
    return false;
  }
  if (!ardHas(BH_PIGEONS)) {
    job.stage = "take_pigeons";
    await ardTake(bot, BH_PIGEONS, new Tile(2619, 3324, 0));
    return false;
  }
  if (!isWithinTile(BH_TOWER_STAND, 1)) {
    await bot.safeWalkNear(BH_TOWER_STAND, 1, "watchtower");
    return false;
  }
  return true;
}

async function bhDistractTower(bot, job, p) {
  if (!await bhGetFeedAndPigeons(bot, job, p))
    return "in_progress";
  if (p === 2) {
    job.stage = "throw_bird_feed";
    await ardUseLoc(bot, job, { loc: { ids: [2067], nameRe: /^watchtower$/i }, stand: BH_TOWER_STAND, itemId: BH_BIRD_FEED, label: "watchtower", done: () => !ardHas(BH_BIRD_FEED) });
    if (!ardHas(BH_BIRD_FEED)) {
      await Execution.delayTicks(4); // the stage moves on two ticks after the feed is gone
      questSetProgress(job, 3);
    }
    return "in_progress";
  }
  job.stage = "release_pigeons";
  await interactAny(findQuestItem(BH_PIGEONS), ["Open"]);
  await Execution.delayUntil(() => !ardHas(BH_PIGEONS), 4000);
  if (!ardHas(BH_PIGEONS)) {
    await Execution.delayTicks(5);
    questSetProgress(job, 4);
  } else if (questNoteFailure(bot, job.data, "pigeons") >= 3) {
    questClearFailure(job.data, "pigeons");
    questSetProgress(job, 2); // "The pigeons don't want to leave" without feed on the tower
  }
  return "in_progress";
}

async function bhCrossWall(bot, job) {
  if (!job.data.prepped) {
    job.stage = "prep_mourner_fight";
    const prep = await questPrepCombatAtBank(bot, { bankTile: ARD_NORTH_BANK, required: [], forceEquipIds: ardBanked(bot, BH_DOCTOR_GOWN) ? [BH_DOCTOR_GOWN] : [], optionalFood: 10, minFood: 2, keepIds: BH_KEEP, safespotQuest: "biohazard", label: "Biohazard (mourner HQ)" });
    if (prep === "ready")
      job.data.prepped = true;
    return "in_progress";
  }
  job.stage = "cross_wall_omart";
  const res = await ardTalk(bot, job, "Omart", BH_OMART_TILE, [/^ok, lets do it/i], { gaps: 4, done: () => ardInWest(localTile()) });
  await Execution.delayUntil(() => ardInWest(localTile()), 5000);
  if (ardInWest(localTile()) && bhProgress(job) < 5)
    questSetProgress(job, 5);
  else if (ardSaid(res, /distract the guards in the tower/i))
    questSetProgress(job, 2);
  return "in_progress";
}

async function bhPoisonStew(bot, job) {
  job.stage = "poison_mourner_stew";
  const here = localTile();
  if (!ardHas(BH_APPLES)) {
    if (!await bhLeaveRooms(bot, job))
      return "in_progress";
    const apples = new Tile(2535, 3333, 0);
    if (!isWithinTile(apples, 1))
      await walkNear(apples, 1, false);
    await questLootGroundItems(bot, { ids: [BH_APPLES], anchorTile: apples, radius: 6 });
    return "in_progress";
  }
  if (!bhInYard(here)) {
    await ardPass(bot, job, { loc: BH_FENCE, stand: new Tile(2541, 3331, 0), op: "Climb-over", label: "mourner HQ fence", done: (t) => bhInYard(t) });
    return "in_progress";
  }
  const before = invCountById(BH_APPLES);
  await ardUseLoc(bot, job, { loc: { ids: [2043], nameRe: /^cauldron$/i }, stand: new Tile(2543, 3331, 0), itemId: BH_APPLES, label: "mourners' cauldron", done: () => invCountById(BH_APPLES) < before });
  if (invCountById(BH_APPLES) < before) {
    await Execution.delayTicks(6);
    questSetProgress(job, 6);
  }
  return "in_progress";
}

async function bhStealDistillator(bot, job) {
  const here = localTile();
  if (bhInYard(here)) {
    await bhLeaveRooms(bot, job);
    return "in_progress";
  }
  const indoors = bhInHqGround(here) || (here?.level ?? 0) > 0;
  if (!ardOwns(BH_DOCTOR_GOWN) && !indoors) {
    job.stage = "get_doctor_gown";
    if (ardBanked(bot, BH_DOCTOR_GOWN)) {
      job.data.prepped = false; // the nurse has no second gown while one is banked
      await bhLeaveWest(bot, job);
      return "in_progress";
    }
    const at = { tile: new Tile(2517, 3276, 0), tolerance: 1 };
    const open = findQuestLoc({ ids: [2063], ...at });
    await ardUseLoc(bot, job, {
      loc: { ids: [open ? 2063 : 2062], ...at }, stand: new Tile(2518, 3275, 0), op: open ? "Search" : "Open", label: "nurse's cupboard",
      done: () => (open ? ardHas(BH_DOCTOR_GOWN) : !!findQuestLoc({ ids: [2063], ...at }))
    });
    return "in_progress";
  }
  if (!ardWorn(BH_DOCTOR_GOWN))
    await ardWear(BH_DOCTOR_GOWN);

  if (bhInHqStore(here)) {
    job.stage = "search_distillator_crate";
    await ardUseLoc(bot, job, { loc: { ids: [2064], nameRe: /^crate$/i }, stand: new Tile(2554, 3326, 1), op: "Search", label: "distillator crate", done: () => ardHas(BH_DISTILLATOR) });
    if (ardHas(BH_DISTILLATOR))
      questSetProgress(job, 7);
    return "in_progress";
  }
  if (bhInHqUpstairs(here)) {
    if (ardHas(BH_MOURNER_KEY)) {
      job.stage = "open_store_gate";
      await ardPass(bot, job, { loc: BH_STORE_GATE, stand: new Tile(2551, 3326, 1), label: "store gate", done: (t) => bhInHqStore(t) });
      return "in_progress";
    }
    job.stage = "kill_sick_mourner"; // the key drops into the pack, not on the floor
    const fight = await questSafespotFight(bot, "biohazard", "mourner", { npcNames: ["Mourner"], npcIds: [370], anchorTile: new Tile(2550, 3325, 1), radius: 8, retreatHp: 0.25, needs: 2, label: "sick mourner" });
    if (fight === "retreat_low_hp")
      job.data.retreat = true;
    return "in_progress";
  }
  if (bhInHqLanding(here)) {
    job.stage = "mourner_hq_upstairs_door";
    await ardPass(bot, job, { loc: BH_HQ_DOOR_UP, stand: new Tile(2546, 3325, 1), label: "upstairs door", done: (t) => bhInHqUpstairs(t) });
    return "in_progress";
  }
  if (bhInHqGround(here)) {
    job.stage = "mourner_hq_stairs";
    await ardPass(bot, job, { loc: { ids: [1738], tile: new Tile(2542, 3324, 0), tolerance: 1 }, stand: new Tile(2544, 3324, 0), op: "Climb-up", label: "mourner HQ stairs", done: (t) => (t?.level ?? 0) === 1 });
    return "in_progress";
  }
  job.stage = "enter_mourner_hq";
  await ardPass(bot, job, { loc: BH_HQ_DOOR, stand: new Tile(2551, 3319, 0), label: "mourner HQ door", gaps: 1, done: (t) => bhInHqGround(t) });
  return "in_progress";
}

// Stages 4-7: over the wall, poison the stew, steal the distillator and get back out.
async function bhWestArdougne(bot, job, p) {
  if (!ardInWest(localTile())) {
    if (p === 7 && ardHas(BH_DISTILLATOR)) {
      job.stage = "return_distillator_elena";
      if (!await ardMakeRoom(bot, 5, ARD_NORTH_BANK, BH_KEEP))
        return "in_progress";
      const res = await bhTalkElena(bot, job, [], { gaps: 4 });
      if (res && ardHas(BH_SAMPLE) && !ardHas(BH_DISTILLATOR))
        questSetProgress(job, 10);
      return "in_progress";
    }
    if (p === 7 && ardBanked(bot, BH_DISTILLATOR)) {
      job.stage = "fetch_distillator";
      await ardFetch(bot, [BH_DISTILLATOR], ARD_NORTH_BANK, BH_KEEP);
      return "in_progress";
    }
    if (!await bhLeaveRooms(bot, job))
      return "in_progress";
    return await bhCrossWall(bot, job);
  }
  if (job.data.retreat) {
    job.stage = "retreat_mourner_hq";
    job.data.prepped = false;
    await bhLeaveWest(bot, job);
    if (!ardInWest(localTile()))
      job.data.retreat = false;
    return "in_progress";
  }
  if (ardHas(BH_DISTILLATOR) || (p === 7 && ardBanked(bot, BH_DISTILLATOR))) {
    job.stage = "leave_west_ardougne";
    await bhLeaveWest(bot, job);
    return "in_progress";
  }
  return p <= 5 ? await bhPoisonStew(bot, job) : await bhStealDistillator(bot, job);
}

// Elena hands out whatever is not in the pack, so this also replaces vials the errand boys lost.
async function bhReplaceItems(bot, job) {
  job.stage = "replace_items_elena";
  if (!await bhOnSide(bot, "west", BH_ELENA_TILE) || !await ardMakeRoom(bot, 5, ARD_NORTH_BANK, BH_KEEP))
    return "in_progress";
  const res = await bhTalkElena(bot, job, [/lost some of the stuff/i]);
  if (res && ardHas(BH_SAMPLE) && BH_ERRANDS.every((e) => ardHas(e.id)))
    Object.assign(job.data, { handed: {}, asked: {}, vialsLost: false });
  return "in_progress";
}

// Stage 10: touch paper from the chemist. Stage 12: vials via the errand boys, then Guidor.
async function bhSmuggle(bot, job, p) {
  const here = localTile();
  const handed = job.data.handed ?? (job.data.handed = {});
  const asked = job.data.asked ?? (job.data.asked = {});
  if (bhInElenas(here) && ardHas(BH_SAMPLE)) {
    await bhLeaveRooms(bot, job);
    return "in_progress";
  }
  if (bhInQuarter(here))
    return await bhGuidorQuarter(bot, job, p, asked);

  const stored = [BH_SAMPLE, BH_TOUCH_PAPER, ...BH_ERRANDS.map((e) => e.id)].filter((id) => !ardHas(id) && ardBanked(bot, id));
  if (stored.length > 0) {
    job.stage = "fetch_smuggle_items";
    await ardFetch(bot, stored, isSameSideOfMountain(here, ARD_NORTH_BANK) ? ARD_NORTH_BANK : BANKS_2004.varrockEast.tile, BH_KEEP);
    return "in_progress";
  }
  if (!ardHas(BH_SAMPLE) || job.data.vialsLost || (p === 10 && BH_ERRANDS.some((e) => !ardHas(e.id))))
    return await bhReplaceItems(bot, job);

  // Guidor's wife only lets a priest in. Fetch both halves before the long walk east.
  const gowns = [BH_GOWN_TOP, BH_GOWN_SKIRT].filter((id) => !ardOwns(id));
  if (gowns.length > 0) {
    job.stage = "fetch_priest_gown";
    const west = isSameSideOfMountain(here, ARD_NORTH_BANK);
    const got = await ardFetch(bot, gowns, west ? ARD_NORTH_BANK : BANKS_2004.varrockEast.tile, BH_KEEP);
    return got === "missing_items" ? "abort_missing_items" : "in_progress";
  }
  if (!await bhOnSide(bot, "east", BH_CHEMIST_TILE)) {
    job.stage = "travel_to_rimmington";
    return "in_progress";
  }
  if (p === 10 || !ardHas(BH_TOUCH_PAPER)) {
    job.stage = "talk_chemist"; // his first option hands the sample over to be destroyed
    await ardTalk(bot, job, "Chemist", BH_CHEMIST_TILE, [/i'm elena's friend/i, /for a guy called guidor/i]);
    if (ardHas(BH_TOUCH_PAPER) && p === 10)
      questSetProgress(job, 12);
    return "in_progress";
  }
  const errand = BH_ERRANDS.find((e) => ardHas(e.id) && !handed[e.id]);
  if (errand) {
    job.stage = "give_vials_errand_boys";
    const res = await ardTalk(bot, job, errand.npc, BH_ERRAND_TILE, [errand.give], { radius: 5 });
    if (!ardHas(errand.id) || ardSaid(res, /got your vial|it's you again|better get going/i))
      handed[errand.id] = true;
    return "in_progress";
  }
  job.stage = "enter_guidor_quarter";
  await bhPassVarrockGate(bot, job, true);
  return "in_progress";
}

async function bhGuidorQuarter(bot, job, p, asked) {
  if (p === 10 || !ardHas(BH_SAMPLE) || !ardHas(BH_TOUCH_PAPER) || job.data.vialsLost || [BH_GOWN_TOP, BH_GOWN_SKIRT].some((id) => !ardOwns(id))) {
    job.stage = "leave_guidor_quarter";
    if (await bhLeaveRooms(bot, job))
      await bhPassVarrockGate(bot, job, false);
    return "in_progress";
  }
  const missing = BH_ERRANDS.filter((e) => !ardHas(e.id));
  if (missing.length > 0) {
    job.stage = "collect_varrock_vials";
    if (!await bhLeaveRooms(bot, job))
      return "in_progress";
    const errand = missing.find((e) => (asked[e.id] ?? 0) < 3);
    if (!errand) {
      job.data.vialsLost = true;
      return "in_progress";
    }
    const near = isWithinTile(errand.inn, 8);
    const res = await ardTalk(bot, job, errand.npc, errand.inn, [], { gaps: 1 });
    if (!ardHas(errand.id) && near)
      asked[errand.id] = (asked[errand.id] ?? 0) + (res.talked ? 3 : 1);
    return "in_progress";
  }
  job.stage = "talk_guidor";
  if (!await ardWear(BH_GOWN_TOP) || !await ardWear(BH_GOWN_SKIRT))
    return "in_progress";
  if (!bhInGuidors(localTile())) {
    await ardPass(bot, job, { loc: BH_GUIDOR_DOOR, stand: new Tile(3282, 3382, 0), label: "Guidor's door", gaps: 1, done: (t) => bhInGuidors(t) });
    return "in_progress";
  }
  const res = await ardTalk(bot, job, "Guidor", new Tile(3285, 3381, 0), [/ask your assistance/i, /sent by your old pupil/i, /what does that mean exactly/i]);
  if (!ardHas(BH_SAMPLE) || ardSaid(res, /there is no plague|why they would lie/i))
    questSetProgress(job, 14);
  return "in_progress";
}

export const BIOHAZARD_QUEST = {
  aioId: "biohazard",
  name: "Biohazard",
  allowCrossWwm: true,
  side: "both",

  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("biohazard");
    if (isQuestComplete(status))
      return "complete";

    const p = status === "not_started" ? 0 : bhProgress(job);
    if (p >= 10 && p < 14)
      return await bhSmuggle(bot, job, p);

    if (p >= 14) {
      job.stage = p === 14 ? "report_elena" : "finish_lathas";
      if (bhInQuarter(localTile())) {
        if (await bhLeaveRooms(bot, job))
          await bhPassVarrockGate(bot, job, false);
        return "in_progress";
      }
      if (!await bhOnSide(bot, "west", BH_ELENA_TILE))
        return "in_progress";
      if (p === 14) {
        const res = await bhTalkElena(bot, job);
        if (res && ardSaid(res, /go right to the top|must go see king lathas/i))
          questSetProgress(job, 15);
        return "in_progress";
      }
      if (!await bhLeaveRooms(bot, job))
        return "in_progress";
      if ((localTile()?.level ?? 0) !== 1) {
        await climbTransition(bot, { locNames: ["Staircase"], direction: "up", anchorTile: new Tile(2573, 3296, 0), targetCheck: (t) => (t?.level ?? 0) === 1, radius: 5, label: "Ardougne Castle stairs" });
        return "in_progress";
      }
      await ardTalk(bot, job, "King Lathas", BH_LATHAS_F1, [/^i don't understand/i]);
      return "in_progress";
    }

    if (!await bhOnSide(bot, "west", BH_ELENA_TILE))
      return "in_progress";
    if (p === 0) {
      job.stage = "start_elena";
      const res = await bhTalkElena(bot, job, [/try to retrieve it for you/i]);
      if (res && ardSaid(res, /try to retrieve it for you/i))
        questSetProgress(job, 1);
      return "in_progress";
    }
    if (p >= 4)
      return await bhWestArdougne(bot, job, p);
    if (!await bhLeaveRooms(bot, job))
      return "in_progress";
    if (p === 1) {
      job.stage = "talk_jerico";
      const res = await ardTalk(bot, job, "Jerico", BH_JERICO_TILE, [/i can't think of anything/i]);
      if (ardSaid(res, /omart is waiting|distract the watch tower/i))
        questSetProgress(job, 2);
      return "in_progress";
    }
    return await bhDistractTower(bot, job, p);
  }
};

// ----------------------------------------------------------------------------
// 3. Monk's Friend (1 QP, 2,000 Woodcutting XP!) — Jug of water + Logs + Child's blanket
// ----------------------------------------------------------------------------
const MF_BLANKET = 90;
const MF_JUG_OF_WATER = 1937;
const MF_LOGS = 1511;
const MF_KEEP = [MF_BLANKET, MF_JUG_OF_WATER, MF_LOGS];
const MF_BANK = BANKS_2004.ardougneSouth.tile;
const MF_OMAD_TILE = new Tile(2605, 3210, 0);
const MF_CEDRIC_TILE = new Tile(2614, 3258, 0);
const MF_STONE_RING = new Tile(2561, 3222, 0);
const mfIsInCave = ardBox(2550, 2590, 9595, 9640);

// Journal lines unique to each stage (quest_drunkmonk.constant). 50 and 60 share one text, and Cedric sorts them out.
const MF_STAGES = [
  [70, /should tell brother omad/],
  [50, /he needs some wood for his cart/],
  [40, /need to take him a jug of water/],
  [30, /agreed to find brother cedric/],
  [20, /and gave back the blanket/],
  [10, /need to find a secret cave/]
];

export const MONKS_FRIEND_QUEST = {
  aioId: "monksfriend",
  name: "Monk's Friend",
  allowCrossWwm: false,
  side: "west",

  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("monksfriend");
    if (isQuestComplete(status))
      return "complete";
    const p = status === "not_started" ? 0 : questProgress(job, MF_STAGES, 10);

    if (mfIsInCave(localTile()) && (p !== 10 || ardHas(MF_BLANKET))) {
      job.stage = "leave_thieves_cave";
      const exit = new Tile(2561, 9621, 0);
      await ardPass(bot, job, { loc: { ids: [1755], tile: new Tile(2561, 9622, 0), tolerance: 0 }, stand: exit, op: "Climb-up", label: "thieves' cave ladder (up)", done: (t) => !mfIsInCave(t) });
      return "in_progress";
    }

    if (p === 0) {
      job.stage = "start_omad";
      const res = await ardTalk(bot, job, "Brother Omad", MF_OMAD_TILE, [/why can't you sleep/i, /can i help at all/i]);
      if (ardSaid(res, /can i help at all/i))
        questSetProgress(job, 10);
      return "in_progress";
    }

    if (p === 10 && ardHas(MF_BLANKET)) {
      job.stage = "return_blanket";
      const res = await ardTalk(bot, job, "Brother Omad", MF_OMAD_TILE);
      if (!ardHas(MF_BLANKET) || ardSaid(res, /off to bed/i))
        questSetProgress(job, 20);
      return "in_progress";
    }

    if (p === 10) {
      job.stage = "get_blanket";
      if (mfIsInCave(localTile())) {
        await ardTake(bot, MF_BLANKET, new Tile(2569, 9604, 0)); // it lies on a table
        return "in_progress";
      }
      if (ardBanked(bot, MF_BLANKET)) {
        await ardFetch(bot, [MF_BLANKET], MF_BANK, MF_KEEP);
        return "in_progress";
      }
      if (!job.data.fed) { // level 14 and 26 thieves guard the blanket
        job.data.fed = await ensureQuestLoadout(bot, { required: [], optionalFood: 6, bankTile: MF_BANK, keepIds: MF_KEEP }) !== "in_progress";
        return "in_progress";
      }
      if (!await ardMakeRoom(bot, 1, MF_BANK, MF_KEEP))
        return "in_progress";
      // The ladder only appears after standing within two tiles of the middle of the stones.
      if (!isWithinTile(MF_STONE_RING, 1)) {
        await bot.safeWalkNear(MF_STONE_RING, 1, "ring of stones");
        return "in_progress";
      }
      const ladder = { ids: [1765], tile: MF_STONE_RING, tolerance: 0 };
      await Execution.delayUntil(() => !!findQuestLoc(ladder), 3000);
      await ardPass(bot, job, { loc: ladder, stand: MF_STONE_RING, op: "Climb-down", label: "thieves' cave ladder", done: (t) => mfIsInCave(t) });
      return "in_progress";
    }

    if (p === 20) {
      job.stage = "ask_about_cedric"; // Cedric is just a drunk monk until Omad sends us
      const res = await ardTalk(bot, job, "Brother Omad", MF_OMAD_TILE, [/who's brother cedric/i, /where should i look/i]);
      if (ardSaid(res, /i'll go and find him|have you found brother cedric/i))
        questSetProgress(job, 30);
      return "in_progress";
    }

    if (p === 70) {
      job.stage = "finish_omad";
      if (!await ardMakeRoom(bot, 1, MF_BANK, MF_KEEP))
        return "in_progress";
      const res = await ardTalk(bot, job, "Brother Omad", MF_OMAD_TILE);
      if (ardSaid(res, /let's party/i)) // dancing first, reward after
        await Execution.delayUntil(() => isQuestComplete(bot.liveQuestStatusByAioId("monksfriend")), 25000);
      return "in_progress";
    }

    job.stage = p <= 40 ? "sober_up_cedric" : "fix_cedric_cart";
    const need = p <= 40 ? [MF_JUG_OF_WATER, MF_LOGS] : [MF_LOGS];
    if (!need.every(ardHas)) {
      const prep = await ardFetch(bot, need, MF_BANK, MF_KEEP);
      return prep === "missing_items" ? "abort_missing_items" : "in_progress";
    }
    const res = await ardTalk(bot, job, "Brother Cedric", MF_CEDRIC_TILE, [/^yes, i'd be happy to/i]);
    if (ardSaid(res, /tell him i'll be there soon|could you tell omad/i))
      questSetProgress(job, 70);
    else if (ardSaid(res, /that's better|just need some wood|get some wood/i))
      questSetProgress(job, 50);
    else if (ardSaid(res, /find me a jug of water|need a jug of water/i))
      questSetProgress(job, 40);
    return "in_progress";
  }
};

// ----------------------------------------------------------------------------
// 4. Hazeel Cult (1 QP, 1,500 Thieving XP!) — Zero required items; aligns with Ceril Carnillean!
// ----------------------------------------------------------------------------
const HC_ARMOUR = 2405;
const HC_CERIL_TILE = new Tile(2566, 3272, 0);
const HC_CERIL_F1 = new Tile(2573, 3268, 1); // he only takes the armour, and listens to proof, upstairs
const HC_CLIVET_TILE = new Tile(2567, 9682, 0);
// The count only works in this order, and each valve must be set the way listed here.
const HC_VALVES = [
  { id: 2844, tile: new Tile(2562, 3247, 0), op: "Turn-right" },
  { id: 2845, tile: new Tile(2572, 3263, 0), op: "Turn-right" },
  { id: 2846, tile: new Tile(2585, 3245, 0), op: "Turn-left" },
  { id: 2847, tile: new Tile(2597, 3263, 0), op: "Turn-right" },
  { id: 2848, tile: new Tile(2609, 3243, 0), op: "Turn-right" }
];
const HC_ALOMONE_TILE = new Tile(2608, 9671, 0);
const hcIsAtEntrance = ardBox(2563, 2573, 9678, 9687);
const hcIsInHideout = ardBox(2599, 2614, 9664, 9695);
const hcIsUnderground = (t) => hcIsInHideout(t) || ardBox(2555, 2625, 9674, 9735)(t);
const hcIsUpstairs = ardBox(2560, 2580, 3264, 3280, 1);

// Journal lines unique to each stage (quest_hazeelcult.constant), siding with Ceril.
const HC_STAGES = [
  [7, /have to find some evidence linking/],
  [6, /should return ceril's armour/],
  [4, /jumped onto a raft/],
  [3, /obviously, i refused/],
  [2, /cult who were responsible live in a cave/]
];
const HC_EVIL_RE = /clivet told me the truth|having decided to assist the cult/;

async function hcLeaveUnderground(bot, job) {
  const here = localTile();
  if (!hcIsUnderground(here))
    return true;
  if (hcIsAtEntrance(here)) {
    await ardPass(bot, job, { loc: { ids: [2853], nameRe: /^stairs$/i }, stand: new Tile(2570, 9682, 0), op: "Climb-up", label: "Hazeel cave stairs", done: (t) => !hcIsUnderground(t) });
    return false;
  }
  // Every raft away from the entrance drifts back to it.
  const at = hcIsInHideout(here) ? new Tile(2606, 9692, 0) : here;
  await ardUseLoc(bot, job, { loc: { ids: [2849], nameRe: /^raft$/i }, stand: at, op: "Board", label: "raft (back)", done: () => hcIsAtEntrance(localTile()) });
  return false;
}

async function hcEnterCave(bot, job) {
  if (hcIsUnderground(localTile()))
    return true;
  const stand = new Tile(2587, 3237, 0);
  if (!isWithinTile(stand, 2)) {
    await bot.safeWalkNear(stand, 1, "Hazeel cave entrance");
    return false;
  }
  return await ardPass(bot, job, { loc: { ids: [2852], nameRe: /^cave entrance$/i }, stand, radius: 2, op: "Enter", label: "Hazeel cave entrance", done: (t) => hcIsUnderground(t) });
}

async function hcGoUpstairs(bot, job) {
  if (!await hcLeaveUnderground(bot, job))
    return false;
  if (hcIsUpstairs(localTile()))
    return true;
  return await climbTransition(bot, { locNames: ["Staircase"], direction: "up", anchorTile: new Tile(2568, 3271, 0), targetCheck: (t) => hcIsUpstairs(t), radius: 4, label: "Carnillean stairs" });
}

async function hcFightAlomone(bot, job) {
  const here = localTile();
  if (!hcIsInHideout(here) && !job.data.prepped) {
    job.stage = "prep_alomone_fight";
    if (!await hcLeaveUnderground(bot, job))
      return "in_progress";
    const prep = await questPrepCombatAtBank(bot, { bankTile: ARD_NORTH_BANK, required: [], optionalFood: 10, minFood: 2, keepIds: [HC_ARMOUR], label: "Hazeel Cult (Alomone)" });
    if (prep === "ready")
      job.data.prepped = true;
    return "in_progress";
  }

  const turned = job.data.valvesTurned ?? 0;
  if (!hcIsInHideout(here) && turned < HC_VALVES.length) {
    job.stage = `turn_valve_${turned + 1}`;
    if (!await hcLeaveUnderground(bot, job))
      return "in_progress";
    const valve = HC_VALVES[turned];
    if (!isWithinTile(valve.tile, 2)) {
      await bot.safeWalkNear(valve.tile, 1, `Sewer valve ${turned + 1}/5`);
      return "in_progress";
    }
    const res = await ardUseLoc(bot, job, { loc: { ids: [valve.id], tile: valve.tile, tolerance: 1 }, stand: valve.tile, radius: 2, op: valve.op, label: `sewer valve ${turned + 1}` });
    if (ardSaid(res, valve.op === "Turn-left" ? /valve to the left/i : /valve to the right/i))
      job.data.valvesTurned = turned + 1;
    return "in_progress";
  }

  if (!hcIsInHideout(here)) {
    job.stage = "raft_to_hideout";
    if (!await hcEnterCave(bot, job))
      return "in_progress";
    if (hcIsAtEntrance(localTile())) {
      await ardUseLoc(bot, job, { loc: { ids: [2849], tile: new Tile(2567, 9679, 0), tolerance: 1 }, stand: new Tile(2567, 9680, 0), op: "Board", label: "sewer raft", done: () => !hcIsAtEntrance(localTile()) });
      if (hcIsInHideout(localTile()))
        return "in_progress";
    }
    job.data.valvesTurned = 0; // short trip or no trip: a valve is set the wrong way
    return "in_progress";
  }

  job.stage = "defeat_alomone";
  const fight = await questFightAndLoot(bot, { npcNames: ["Alomone"], npcIds: [891], anchorTile: HC_ALOMONE_TILE, radius: 14, lootIds: [HC_ARMOUR], retreatHp: 0.25, needs: 2, label: "Alomone" });
  if (ardHas(HC_ARMOUR))
    questSetProgress(job, 6);
  else if (fight === "retreat_low_hp") {
    job.data.prepped = false;
    await hcLeaveUnderground(bot, job);
  }
  return "in_progress";
}

export const HAZEEL_CULT_QUEST = {
  aioId: "hazeelcult",
  name: "Hazeel Cult",
  allowCrossWwm: false,
  side: "west",

  async step(bot, job) {
    if (await sustainQuestHp(bot, 0.55))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("hazeelcult");
    if (isQuestComplete(status))
      return "complete";
    if (HC_EVIL_RE.test(String(job.journalText ?? "").replace(/@\w{3}@/g, "").replace(/[|\s]+/g, " "))) {
      bot.log("Hazeel Cult: this character joined the cult by hand; only Ceril's side is supported");
      return "abort";
    }
    const p = status === "not_started" ? 0 : questProgress(job, HC_STAGES, ardOwns(HC_ARMOUR) ? 6 : 2);

    if (p === 0) {
      job.stage = "start_ceril";
      const res = await ardTalk(bot, job, "Ceril Carnillean", HC_CERIL_TILE, [/what's wrong/i, /i'd be happy to help/i]);
      if (ardSaid(res, /i'd be happy to help/i))
        questSetProgress(job, 2);
      return "in_progress";
    }

    if (p <= 3) {
      job.stage = "talk_clivet";
      if (!await hcEnterCave(bot, job))
        return "in_progress";
      if (!hcIsAtEntrance(localTile())) {
        await hcLeaveUnderground(bot, job);
        return "in_progress";
      }
      const res = await ardTalk(bot, job, "Clivet", HC_CLIVET_TILE, [/what do you mean/i, /i'd never help you/i]);
      if (ardSaid(res, /then you are a fool|not you again/i))
        questSetProgress(job, 4);
      return "in_progress";
    }

    if (p === 4 && !ardHas(HC_ARMOUR))
      return await hcFightAlomone(bot, job);

    if (p < 7) {
      if (!ardOwns(HC_ARMOUR)) {
        if (!ardBanked(bot, HC_ARMOUR))
          return await hcFightAlomone(bot, job); // Alomone drops another set once ours is gone
        job.stage = "fetch_armour";
        if (await hcLeaveUnderground(bot, job))
          await ardFetch(bot, [HC_ARMOUR], ARD_NORTH_BANK, [HC_ARMOUR]);
        return "in_progress";
      }
      job.stage = "return_armour_ceril";
      if (!await hcGoUpstairs(bot, job))
        return "in_progress";
      const res = await ardTalk(bot, job, "Ceril Carnillean", HC_CERIL_F1);
      if (!ardOwns(HC_ARMOUR) || ardSaid(res, /i owe you nothing/i))
        questSetProgress(job, 7);
      return "in_progress";
    }

    // Ceril sides with the butler until the poison and amulet turn up in the upstairs cupboard.
    job.stage = "search_butler_cupboard";
    if (!await hcGoUpstairs(bot, job))
      return "in_progress";
    const at = { tile: new Tile(2573, 3267, 1), tolerance: 1 };
    const open = findQuestLoc({ ids: [2851], ...at });
    await ardUseLoc(bot, job, {
      loc: { ids: [open ? 2851 : 2850], ...at }, stand: HC_CERIL_F1, op: open ? "Search" : "Open", label: "butler's cupboard",
      done: () => (open ? isQuestComplete(bot.liveQuestStatusByAioId("hazeelcult")) : !!findQuestLoc({ ids: [2851], ...at }))
    });
    return "in_progress";
  }
};

// ----------------------------------------------------------------------------
// 5. Sea Slug (1 QP, 30 Firemaking, 7,175 Fishing XP!)
// ----------------------------------------------------------------------------
const SS_PASTE = 1941;
const SS_LIT_TORCH = 594;
const SS_UNLIT_TORCH = 596;
const SS_DAMP_STICKS = 1467;
const SS_DRY_STICKS = 1468;
const SS_GLASS = 1469;
const SS_KEEP = [SS_PASTE, SS_LIT_TORCH, SS_UNLIT_TORCH, SS_DAMP_STICKS, SS_DRY_STICKS, SS_GLASS];
const SS_BANK = BANKS_2004.ardougneSouth.tile;
const SS_CAROLINE_TILE = new Tile(2717, 3303, 0);
const SS_HOLGART_TILE = new Tile(2719, 3305, 0);
const SS_PLATFORM_HOLGART = new Tile(2782, 3275, 0);
const SS_ISLAND_HOLGART = new Tile(2799, 3321, 0);
const SS_KENT_TILE = new Tile(2794, 3321, 0);
const SS_BAILEY_TILE = new Tile(2764, 3276, 0);
const ssIsOnPlatform = ardBox(2755, 2800, 3262, 3300);
const ssIsOnIsland = ardBox(2786, 2806, 3312, 3332);

// Journal lines unique to each stage (quest_seaslug.constant). It does not separate 4 from 5 (Holgart's
// answer does) or 8 from 9 (panel kicked or not).
const SS_STAGES = [
  [11, /used the crane to lower kennith/],
  [10, /can't get downstairs without some help/],
  [8, /created an opening to let/],
  [7, /won't go near the sea slugs/],
  [6, /kent has asked me to help/],
  [4, /found kennith, he's hiding/],
  [3, /gave holgart the swamp paste/],
  [2, /his boat is broken|need to take the swamp paste/],
  [1, /need to talk to holgart/]
];

async function ssShore(bot, job, p) {
  if (p === 11) {
    job.stage = "finish_caroline";
    if (await ardMakeRoom(bot, 1, SS_BANK, SS_KEEP))
      await ardTalk(bot, job, "Caroline", SS_CAROLINE_TILE);
    return "in_progress";
  }
  if (p <= 2 && !ardHas(SS_PASTE)) {
    job.stage = "bank_swamp_paste";
    const prep = await ardFetch(bot, [SS_PASTE], SS_BANK, SS_KEEP);
    return prep === "missing_items" ? "abort_missing_items" : "in_progress";
  }
  if (p >= 7 && !ardHas(SS_LIT_TORCH) && !ardHas(SS_UNLIT_TORCH)) {
    const stored = [SS_UNLIT_TORCH, SS_LIT_TORCH].find((id) => ardBanked(bot, id));
    if (stored) {
      job.stage = "fetch_torch";
      await ardFetch(bot, [stored], SS_BANK, SS_KEEP);
      return "in_progress";
    }
  }
  job.stage = "sail_holgart";
  if (!await ardMakeRoom(bot, 4, SS_BANK, SS_KEEP))
    return "in_progress";
  const hadPaste = ardHas(SS_PASTE);
  const res = await ardTalk(bot, job, "Holgart", SS_HOLGART_TILE, [/^okay, lets do it/i, /will you take me there/i], { gaps: 1 });
  await Execution.delayUntil(() => ssIsOnPlatform(localTile()) || ssIsOnIsland(localTile()), 4000);
  if (p <= 2 && ((hadPaste && !ardHas(SS_PASTE)) || ardSaid(res, /strange goings on/i)))
    questSetProgress(job, 3);
  else if (p === 1 && ardSaid(res, /isn't sea worthy/i))
    questSetProgress(job, 2);
  return "in_progress";
}

async function ssIsland(bot, job, p) {
  if (p <= 5) {
    job.stage = "talk_kent";
    await walkNear(SS_KENT_TILE, 2, false);
    const res = await ardTalk(bot, job, "Kent", SS_KENT_TILE, [], { gaps: 2 });
    if (ardSaid(res, /send help for me later|must get back to shore/i))
      questSetProgress(job, 6);
    return "in_progress";
  }
  job.stage = "leave_kent_island";
  await walkNear(SS_ISLAND_HOLGART, 2, false);
  const res = await ardTalk(bot, job, "Holgart", SS_ISLAND_HOLGART, [], { gaps: 1 });
  if (ardSaid(res, /see if me old matey/i))
    questSetProgress(job, 5);
  await Execution.delayUntil(() => ssIsOnPlatform(localTile()), 4000);
  return "in_progress";
}

// From Kent on, the fishermen club anyone climbing up without a lit torch.
async function ssLightTorch(bot, job, p) {
  if (!ardHas(SS_UNLIT_TORCH) && !ardHas(SS_LIT_TORCH)) {
    job.stage = "get_torch_bailey";
    await walkNear(SS_BAILEY_TILE, 2, false);
    await ardTalk(bot, job, "Bailey", SS_BAILEY_TILE);
    // Bailey has no spare once Kennith is waiting for the crane.
    if (p === 10 && !ardHas(SS_UNLIT_TORCH) && questNoteFailure(bot, job.data, "torch") >= 5)
      return "abort_missing_items";
    return "in_progress";
  }
  job.stage = "make_lit_torch";
  const dry = findQuestItem(SS_DRY_STICKS);
  if (dry) {
    const hadLit = ardHas(SS_LIT_TORCH);
    await interactAny(dry, ["Rub-together"]); // a Firemaking roll; the sticks survive a miss
    await Execution.delayUntil(() => ardHas(SS_LIT_TORCH), 1500);
    if (ardHas(SS_LIT_TORCH) && !hadLit && p === 6)
      questSetProgress(job, 7);
    return "in_progress";
  }
  if (!ardHas(SS_DAMP_STICKS)) {
    await ardTake(bot, SS_DAMP_STICKS, new Tile(2784, 3289, 0));
    return "in_progress";
  }
  if (!ardHas(SS_GLASS)) {
    await ardTake(bot, SS_GLASS, new Tile(2765, 3278, 0));
    return "in_progress";
  }
  await findQuestItem(SS_GLASS).useOn(findQuestItem(SS_DAMP_STICKS));
  await Execution.delayUntil(() => ardHas(SS_DRY_STICKS), 3500);
  return "in_progress";
}

async function ssDeck(bot, job, p) {
  if (p >= 11 || p === 4 || p === 5) {
    job.stage = p < 11 ? "sail_kent" : "sail_back_to_shore";
    const res = await ardTalk(bot, job, "Holgart", SS_PLATFORM_HOLGART, [/^okay, let'?s go back/i], { gaps: 1 });
    await Execution.delayUntil(() => !ssIsOnPlatform(localTile()), 4000);
    if (p === 11 && ardSaid(res, /had enough of this place/i))
      questSetProgress(job, 10); // the crane had not picked Kennith up after all
    return "in_progress";
  }
  if (p === 6 || (p >= 7 && !ardHas(SS_LIT_TORCH)))
    return await ssLightTorch(bot, job, p);
  job.stage = "platform_ladder_up";
  await ardPass(bot, job, { loc: { ids: [2517], tile: new Tile(2784, 3286, 0), tolerance: 1 }, stand: new Tile(2784, 3285, 0), op: "Climb-up", label: "platform ladder", done: (t) => (t?.level ?? 0) === 1 });
  return "in_progress";
}

// Kennith is walled in by crates, so he can only be shouted to.
async function ssShoutToKennith(bot, job) {
  return await ardUseLoc(bot, job, { loc: { ids: [2519], tile: new Tile(2764, 3287, 1), tolerance: 1 }, stand: new Tile(2764, 3286, 1), op: "Shout-across", label: "Kennith's crates" });
}

async function ssUpperDeck(bot, job, p) {
  if (p === 3 || p === 7) {
    job.stage = p === 3 ? "talk_kennith_1" : "talk_kennith_escape";
    const res = await ssShoutToKennith(bot, job);
    if (ardSaid(res, /try and find your father|i want to see daddy/i))
      questSetProgress(job, 4);
    else if (ardSaid(res, /figure another way to get you out/i))
      questSetProgress(job, 8);
    return "in_progress";
  }
  if (p === 8) {
    if (!job.data.panelKicked) {
      job.stage = "kick_loose_panel";
      await ardUseLoc(bot, job, { loc: { ids: [2518], tile: new Tile(2765, 3288, 1), tolerance: 1 }, stand: new Tile(2766, 3288, 1), op: "Kick", label: "loose panel", waitMs: 4500 });
      job.data.panelKicked = isWithinTile(new Tile(2766, 3288, 1), 2);
      return "in_progress";
    }
    job.stage = "talk_kennith_panel";
    const res = await ssShoutToKennith(bot, job);
    if (ardSaid(res, /i've made an opening in the wall/i))
      questSetProgress(job, 10);
    else
      job.data.panelKicked = false; // he says nothing until the panel is really gone
    return "in_progress";
  }
  if (p === 10) {
    job.stage = "rescue_kennith_crane"; // only works from the north side
    const stand = new Tile(2770, 3290, 1);
    const crane = { ids: [2520], tile: new Tile(2768, 3286, 1), tolerance: 3 };
    if (isWithinTile(stand, 0) && findQuestLoc(crane)) {
      await ardUseLoc(bot, job, { loc: crane, stand, radius: 0, op: "Rotate", label: "crane", waitMs: 4500 });
      questSetProgress(job, 11); // the journal, or Holgart on the way back, corrects this if he is still up here
    } else {
      await walkNear(stand, 0, false);
    }
    return "in_progress";
  }
  job.stage = "platform_ladder_down";
  await ardPass(bot, job, { loc: { ids: [1746], tile: new Tile(2784, 3286, 1), tolerance: 1 }, stand: new Tile(2784, 3285, 1), op: "Climb-down", label: "platform ladder (down)", done: (t) => (t?.level ?? 0) === 0 });
  return "in_progress";
}

export const SEA_SLUG_QUEST = {
  aioId: "seaslug",
  name: "Sea Slug",
  allowCrossWwm: false,
  side: "west",

  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("seaslug");
    if (isQuestComplete(status))
      return "complete";
    if (status === "not_started") {
      job.stage = "start_caroline";
      const res = await ardTalk(bot, job, "Caroline", SS_CAROLINE_TILE, [/i suppose so, how do i get there/i]);
      if (ardSaid(res, /i suppose so, how do i get there/i))
        questSetProgress(job, 1);
      return "in_progress";
    }

    const here = localTile();
    const floor = ssIsOnIsland(here) ? 5 : ssIsOnPlatform(here) ? 3 : 1;
    const p = Math.max(questProgress(job, SS_STAGES, floor), floor);
    if (ssIsOnIsland(here))
      return await ssIsland(bot, job, p);
    if (!ssIsOnPlatform(here))
      return await ssShore(bot, job, p);
    return (here?.level ?? 0) > 0 ? await ssUpperDeck(bot, job, p) : await ssDeck(bot, job, p);
  }
};
