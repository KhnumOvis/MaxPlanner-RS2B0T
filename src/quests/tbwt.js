// src/quests/tbwt.js: Native Tai Bwo Wannai Trio — Timfraku's three sons, and Lubufu who knows how to catch a Karambwan.
// One Karamja trip carries everything. Order: Lubufu (vessel) → Tiadeche (first catch) → Tamayu (potion, poisoned spear) →
// Tinsay's three meals → crafting manual back to Tiadeche → Timfraku. The game counts what is handed in; what is held decides the rest.
// Stages, ids and tiles from the 289 content (quest_tbwt).
import { ChatDialog, Equipment, Execution, GroundItems, Inventory, Npcs, Shop, Skills, Tile } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isKaramjaTile, isWithinTile, localTile, rethrowStop, safeShopBuy, waitForShopStock } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { advanceQuestDialog, climbTransition, findQuestItem, questClearFailure, questFightAndLoot, questNoteFailure, questPrepCombatAtBank, sustainQuestHp, useItemOnQuestLoc } from "./helpers.js";
import { ardReadDialog, ardTalk, ardWear, ardWorn } from "./p2pArdougne.js";

const TB_NET = 303, TB_KNIFE = 946, TB_PESTLE = 233, TB_TINDERBOX = 590, TB_SEAWEED = 401, TB_BANANA = 1963, TB_RUM = 431;
const TB_FISH = 3150, TB_FISH_PASTE = 3155; // Karambwanji: small bait fish
const TB_KARAMBWAN = 3142, TB_POOR_KARAMBWAN = 3146, TB_POISON = 3153; // the octopus itself; only poorly cooked it is poisonous
const TB_VESSEL = 3157, TB_VESSEL_BAITED = 3159, TB_MANUAL = 3161;
const TB_SLICED = 3162, TB_SPIKED_RUM = 3164, TB_CORPSE = 3166, TB_SKIN = 3167, TB_SANDWICH = 3168;
const TB_BONES = 3125, TB_BURNT_BONES = 3127, TB_PASTY_BONES = 3128, TB_MARINATED_BONES = 3130;
const TB_JUNK = [317, 3148, 3165, 3151]; // raw shrimps, burnt karambwan, unsliced banana rum, cooked karambwanji
const TB_SPEARS = [[1239, 3171], [1241, 3172], [1243, 3173], [1245, 3174], [1247, 3175]]; // bare, Karambwan-poisoned; bronze is too weak
const TB_POTIONS = [3032, 3034, 3036, 3038];
const TB_BOWS = [[853, 30], [851, 30], [849, 20], [847, 20], [843, 5], [845, 5], [841, 1], [839, 1]]; // id, Ranged level
const TB_ARROWS = [884, 882, 886];
const TB_KEEP = [TB_NET, TB_KNIFE, TB_PESTLE, TB_TINDERBOX, TB_SEAWEED, TB_FISH, TB_FISH_PASTE, TB_KARAMBWAN, TB_POOR_KARAMBWAN, TB_POISON, TB_VESSEL, TB_VESSEL_BAITED, TB_MANUAL,
  TB_CORPSE, TB_SKIN, TB_SANDWICH, TB_BONES, TB_BURNT_BONES, TB_PASTY_BONES, TB_MARINATED_BONES, ...TB_SPEARS.flat(), ...TB_POTIONS, 995];

const TB_BANK = BANKS_2004.ardougneNorth.tile;
const tbAt = (x, z, level = 0) => new Tile(x, z, level);
const TB_TIMFRAKU = tbAt(2780, 3087, 1), TB_HUT_LADDER = tbAt(2782, 3088);
const TB_LUBUFU = tbAt(2770, 3169), TB_TIADECHE = tbAt(2912, 3118), TB_TAMAYU = tbAt(2844, 3042), TB_TINSAY = tbAt(2764, 2976);
const TB_LAKE = tbAt(2801, 3010), TB_KARAMBWAN_SPOT = tbAt(2768, 3165), TB_FIRE = tbAt(2789, 3049);
const TB_ZAMBO = tbAt(2925, 3143), TB_BANANAS = tbAt(2916, 3161);
const TB_MONKEYS = tbAt(2833, 3031), TB_JOGRES = tbAt(2916, 3053);

const TB_LESSONS = [["Tamayu", tbAt(2800, 3057)], ["Tinsay", tbAt(2790, 3054)], ["Tiadeche", tbAt(2781, 3057)]];

const tbHas = (...ids) => ids.some((id) => invCountById(id) > 0);
const tbInHunt = (t) => !!t && t.x >= 2496 && t.x <= 2559 && t.z >= 4544 && t.z <= 4607; // the Shaikahan cutscene
const tbOnKaramja = (t) => isKaramjaTile(t) || tbInHunt(t);
const tbBareSpear = () => TB_SPEARS.find(([bare]) => tbHas(bare));
const tbReadySpear = () => TB_SPEARS.find(([, ready]) => tbHas(ready))?.[1] ?? 0;

// Each page part starts with the name and a colon; done lines stay, so the last stage comes first.
const TB_PARTS = {
  tiadeche: [
    [5, /have retrieved crafting instructions/], [4, /must take a karambwan vessel to tinsay/], [3, /has successfully caught/],
    [2, /once he has caught/], [1, /nothing of interest/]
  ],
  tinsay: [
    [7, /marinated in karambwanji paste/], [6, /requires burnt jogre bones/], [5, /given him a seaweed/], [4, /requires a seaweed/],
    [3, /given him sliced banana/], [2, /requires banana/], [1, /nothing of interest/]
  ],
  tamayu: [[4, /has slain the shaikahan/], [3, /difficulty in the hunt/], [2, /once he has slain/], [1, /nothing of interest/]],
  lubufu: [
    [31, /accepted lubufu's offer/], [29, /offered to train me/], [25, /i have given lubufu 20/], [5, /need to give lubufu 20|lubufu has accepted/],
    [4, /offered to help collect bait/], [2, /crochety old fisherman/]
  ]
};

function tbReadJournal(job) {
  const flat = String(job.journalText ?? "").toLowerCase().replace(/@\w{3}@/g, "").replace(/[|\s]+/g, " ");
  if (/quest complete/.test(flat)) // paid, but the last word with Timfraku was cut off
    return { tiadeche: 6, tinsay: 7, tamayu: 4, lubufu: 31, agile: true, armed: true, allDone: true };
  if (!/sons of timfraku/.test(flat))
    return null;
  const starts = Object.keys(TB_PARTS).map((name) => flat.indexOf(`${name}: `)).filter((at) => at >= 0);
  const out = { allDone: /must speak with timfraku/.test(flat) };
  for (const [name, stages] of Object.entries(TB_PARTS)) {
    const start = flat.indexOf(`${name}: `);
    const part = start < 0 ? "" : flat.slice(start, Math.min(flat.length, ...starts.filter((at) => at > start)));
    out[name] = stages.find(([, re]) => re.test(part))?.[0] ?? 0;
    if (name === "tamayu") {
      out.agile = out.tamayu >= 4 || /increased his agility/.test(part);
      out.armed = out.tamayu >= 4 || /karambwan poisoned spear/.test(part);
    }
  }
  return out;
}

async function tbGo(bot, tile, radius, label) {
  const here = localTile();
  if (here?.level === 1 && isWithinTile(tbAt(2782, 3087, 1), 8)) {
    await climbTransition(bot, { locNames: ["Ladder"], direction: "down", anchorTile: tbAt(2782, 3087, 1), targetCheck: (t) => t?.level === 0, label: "Timfraku's ladder" });
    return false;
  }
  if (isWithinTile(tile, radius))
    return true;
  bot.status = `Tai Bwo Wannai Trio: walking to ${label}`;
  await bot.safeWalkNear(tile, Math.min(2, radius), label);
  return isWithinTile(tile, radius);
}

async function tbTalk(bot, job, npc, tile, matchers = [], gaps = 1) {
  if (!await tbGo(bot, tile, 5, npc))
    return "";
  const res = await ardTalk(bot, job, npc, tile, matchers, { label: npc, gaps });
  job.journalDirty = true;
  return res.texts.join(" ");
}

async function tbGive(bot, job, itemId, npc, tile, matchers = []) {
  if (!await tbGo(bot, tile, 5, npc))
    return "";
  const item = findQuestItem(itemId);
  const target = Npcs.query().name(npc).within(12).nearest();
  if (!item || !target || !await item.useOn(target)) {
    questNoteFailure(bot, job.data, `give:${npc}`);
    return "";
  }
  await Execution.delayUntil(() => ChatDialog.isOpen(), 7000);
  const res = await ardReadDialog(bot, job, matchers, { label: npc, gaps: 2 }); // they eat, sketch or fish between two talks
  job.journalDirty = true;
  return res.texts.join(" ");
}

async function tbCombine(bot, job, useId, onId, productId) {
  const use = findQuestItem(useId);
  const on = findQuestItem(onId);
  if (use && on && await use.useOn(on) && await Execution.delayUntil(() => tbHas(productId), 5000))
    questClearFailure(job.data, `make:${productId}`);
  else
    questNoteFailure(bot, job.data, `make:${productId}`);
  return "in_progress";
}

// The permanent jungle fire south of the village; both Brimhaven ranges are behind locked doors.
async function tbCook(bot, job, itemId) {
  if (!await tbGo(bot, TB_FIRE, 3, "the jungle fire"))
    return "in_progress";
  const before = invCountById(itemId);
  const fire = (l) => /^fire$/i.test(String(l.name ?? ""));
  await useItemOnQuestLoc(bot, itemId, fire, TB_FIRE, { label: "the jungle fire" });
  if (!await Execution.delayUntil(() => invCountById(itemId) < before, 6000))
    questNoteFailure(bot, job.data, "the jungle fire");
  return "in_progress";
}

async function tbDropJunk() {
  const junk = findQuestItem(TB_JUNK.find((id) => tbHas(id)) ?? -1);
  if (!junk)
    return false;
  await interactAny(junk, ["Drop"]);
  await Execution.delayTicks(1);
  return true;
}

async function tbFishBait(bot, job, want) {
  job.stage = "fish_karambwanji";
  if (!await tbGo(bot, TB_LAKE, 6, "the Holy Lake"))
    return "in_progress";
  if (invFree() === 0) {
    const bite = bot.heldFood();
    if (bite)
      await bite.interact("Eat");
    else
      job.data.kit = false;
    await Execution.delayTicks(3);
    return "in_progress";
  }
  const spot = Npcs.query().name("Fishing spot").action("Net").within(12).nearest();
  if (!spot || !await interactAny(spot, ["Net"])) {
    questNoteFailure(bot, job.data, "the Karambwanji shoal");
    await Execution.delayTicks(3);
    return "in_progress";
  }
  bot.status = `Tai Bwo Wannai Trio: netting Karambwanji (${invCountById(TB_FISH)}/${want})`;
  const before = invCountById(TB_FISH);
  await Execution.delayUntil(() => invCountById(TB_FISH) >= want || invCountById(TB_FISH) >= before + 3 || invFree() === 0 || ChatDialog.isOpen() || bot.hasUrgentQmInterrupt(), 20000);
  if (ChatDialog.isOpen())
    await advanceQuestDialog(bot, [], { label: "Fishing spot" });
  return "in_progress";
}

// ---- What the bank still has to give, for the parts that are left ----------------------------------------------------
function tbKitNeeds(p, bot = null) {
  const needs = [];
  const add = (id, qty = 1, anyOf = null) => needs.push(anyOf ? { id, qty, anyOf } : { id, qty });
  if (p.tinsay < 7 || p.tiadeche < 3)
    add(TB_NET);
  if (p.tinsay < 3)
    add(TB_KNIFE);
  if (p.tinsay < 7)
    add(TB_TINDERBOX);
  if (p.tinsay < 7 || !p.armed)
    add(TB_PESTLE);
  if (p.tinsay < 5) {
    if (!tbHas(TB_SANDWICH))
      add(TB_SEAWEED);
    if (!tbHas(TB_SANDWICH, TB_SKIN, TB_CORPSE)) {
      const bows = TB_BOWS.filter(([, level]) => Skills.level("ranged") >= level).map(([id]) => id);
      add(bows.at(-2), 1, bows);
      add(882, 30, TB_ARROWS);
    }
  }
  if (!p.armed && !tbReadySpear())
    add(1239, 1, TB_SPEARS.flat());
  if (!p.agile) {
    const has4 = invCountById(3032) > 0 || (bot?.cachedBankOnly?.get(3032) ?? 0) > 0;
    add(has4 ? 3032 : 3034, has4 ? 1 : 2, TB_POTIONS.slice(0, 3)); // at least four doses
  }
  return needs;
}

async function tbPack(bot, job, p) {
  job.stage = "prep_karamja_trip";
  const here = localTile();
  if (tbOnKaramja(here) && here.level === 1 && !await tbGo(bot, TB_HUT_LADDER, 3, "the village"))
    return "in_progress";
  const prep = await questPrepCombatAtBank(bot, { bankTile: TB_BANK, required: [{ id: 995, qty: 300 }, ...tbKitNeeds(p, bot)], optionalFood: 9, minFood: 3, keepIds: TB_KEEP, label: "Tai Bwo Wannai Trio" });
  if (prep === "missing_items")
    return "abort_missing_items";
  if (prep === "not_ready")
    return "abort_not_ready";
  if (prep === "ready")
    job.data.kit = true;
  return "in_progress";
}

// Lost on the way (a death, a full pack): back to the bank for another set.
function tbRepack(bot, job, what) {
  bot.log(`Tai Bwo Wannai Trio: no ${what} in the pack — packing again`);
  job.data.kit = false;
  return "in_progress";
}

// ---- Lubufu --------------------------------------------------------------------------------------------------------
const TB_LUBUFU_MEET = [/whippersnapper/i, /^talk about him/i, /how old are you/i, /help collect the bait/i, /could do with the help/i];

async function tbLubufu(bot, job, stage) {
  if (stage < 5) {
    job.stage = "meet_lubufu";
    const text = await tbTalk(bot, job, "Lubufu", TB_LUBUFU, TB_LUBUFU_MEET);
    if (text && !/holy lake/i.test(text)) // he shoos us off first and will not talk for ten ticks
      await Execution.delayTicks(17);
    return "in_progress";
  }
  if (stage < 25) {
    if (!tbHas(TB_FISH) || (invCountById(TB_FISH) < 20 && invFree() > 0 && !isWithinTile(TB_LUBUFU, 12)))
      return tbHas(TB_NET) ? await tbFishBait(bot, job, 20) : tbRepack(bot, job, "net");
    job.stage = "deliver_karambwanji";
    await tbTalk(bot, job, "Lubufu", TB_LUBUFU);
    return "in_progress";
  }
  job.stage = "become_apprentice"; // three questions, then he offers it himself
  await tbTalk(bot, job, "Lubufu", TB_LUBUFU, [/^yes!/i, /^what is a karambwan/i]);
  return "in_progress";
}

async function tbFetchVessel(bot, job) { // everyone who takes one keeps it; Lubufu replaces it for whoever holds none
  job.stage = "fetch_vessel";
  await tbTalk(bot, job, "Lubufu", TB_LUBUFU, [/lost my karambwan vessel/i, /shark ate it/i]);
  return "in_progress";
}

// ---- Tiadeche and Tinsay's manual ----------------------------------------------------------------------------------
async function tbFirstCatch(bot, job, stage) {
  if (stage < 2) {
    job.stage = "meet_tiadeche";
    await tbTalk(bot, job, "Tiadeche", TB_TIADECHE, [/when will you be finished/i]);
    return "in_progress";
  }
  if (stage === 2) {
    if (!tbHas(TB_VESSEL_BAITED)) {
      if (!tbHas(TB_VESSEL))
        return await tbFetchVessel(bot, job);
      if (!tbHas(TB_FISH))
        return tbHas(TB_NET) ? await tbFishBait(bot, job, 2) : tbRepack(bot, job, "net");
      return await tbCombine(bot, job, TB_FISH, TB_VESSEL, TB_VESSEL_BAITED);
    }
    job.stage = "give_baited_vessel";
    await tbGive(bot, job, TB_VESSEL_BAITED, "Tiadeche", TB_TIADECHE, [/^yes/i]);
    // He tries the vessel for 10 ticks with the chat closed, as long as the read above waits; his first catch is offered after that.
    if (!tbHas(TB_VESSEL_BAITED) && await Execution.delayUntil(() => ChatDialog.isOpen(), 5000))
      await ardReadDialog(bot, job, [/^yes/i], { label: "Tiadeche" });
    return "in_progress";
  }
  job.stage = "ask_tiadeche";
  await tbTalk(bot, job, "Tiadeche", TB_TIADECHE);
  return "in_progress";
}

async function tbManual(bot, job, p) {
  const data = job.data;
  if (!tbHas(TB_MANUAL) && p.tiadeche >= 5 && !data.manualLost) {
    // The journal reads the same before and after the hand-in. He tells which it is, and sends us to Timfraku if all are done.
    job.stage = "finish_tiadeche";
    const text = await tbTalk(bot, job, "Tiadeche", TB_TIADECHE);
    data.manualLost = /another copy/i.test(text);
    return "in_progress";
  }
  if (tbHas(TB_MANUAL)) {
    job.stage = "give_manual";
    data.manualLost = false;
    await tbTalk(bot, job, "Tiadeche", TB_TIADECHE);
    return "in_progress";
  }
  const vessel = [TB_VESSEL, TB_VESSEL_BAITED].find((id) => tbHas(id));
  if (!vessel)
    return await tbFetchVessel(bot, job);
  job.stage = "fetch_manual";
  await tbGive(bot, job, vessel, "Tinsay", TB_TINSAY);
  return "in_progress";
}

// ---- Tamayu --------------------------------------------------------------------------------------------------------
async function tbTamayu(bot, job, p) {
  if (p.tamayu < 2) {
    job.stage = "meet_tamayu";
    await tbTalk(bot, job, "Tamayu", TB_TAMAYU);
    return "in_progress";
  }
  if (p.tamayu >= 3 && !p.agile) {
    const potion = TB_POTIONS.find((id) => tbHas(id));
    if (!potion)
      return tbRepack(bot, job, "agility potion");
    job.stage = "give_agility_potion";
    await tbGive(bot, job, potion, "Tamayu", TB_TAMAYU);
    return "in_progress";
  }
  if (p.tamayu >= 3 && !p.armed) {
    const spear = tbReadySpear();
    if (!spear)
      return await tbPoisonSpear(bot, job);
    job.stage = "give_poisoned_spear";
    await tbGive(bot, job, spear, "Tamayu", TB_TAMAYU);
    return "in_progress";
  }
  job.stage = p.tamayu < 3 ? "watch_hunt" : "last_hunt";
  await tbTalk(bot, job, "Tamayu", TB_TAMAYU, [/when will you succeed/i, /take me on your next hunt/i, /^yes/i], 0);
  if (await Execution.delayUntil(() => tbInHunt(localTile()), 6000))
    await tbSitOutHunt(bot, job);
  return "in_progress";
}

async function tbSitOutHunt(bot, job) {
  bot.status = "Tai Bwo Wannai Trio: watching Tamayu hunt";
  await Execution.delayUntil(() => !tbInHunt(localTile()), 60000);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 4000);
  await ardReadDialog(bot, job, [], { label: "Tamayu" });
  job.journalDirty = true;
}

async function tbPoisonSpear(bot, job) {
  const bare = tbBareSpear();
  if (!bare)
    return tbRepack(bot, job, "spear");
  job.stage = "poison_spear";
  if (tbHas(TB_POISON)) // the spear goes on the paste; the other way round does nothing
    return await tbCombine(bot, job, bare[0], TB_POISON, bare[1]);
  if (tbHas(TB_POOR_KARAMBWAN))
    return tbHas(TB_PESTLE) ? await tbCombine(bot, job, TB_PESTLE, TB_POOR_KARAMBWAN, TB_POISON) : tbRepack(bot, job, "pestle and mortar");
  if (tbHas(TB_KARAMBWAN))
    return await tbCook(bot, job, TB_KARAMBWAN);
  return await tbCatchKarambwan(bot, job);
}

// Tiadeche gives his first catch only once; a burnt one has to be fished again.
async function tbCatchKarambwan(bot, job) {
  if (!job.data.askedCatch) {
    job.stage = "ask_first_catch";
    if (await tbTalk(bot, job, "Tiadeche", TB_TIADECHE))
      job.data.askedCatch = true;
    return "in_progress";
  }
  if (Skills.level("fishing") < 65) {
    bot.log("Tai Bwo Wannai Trio: the Karambwan is gone and catching another needs Fishing 65");
    return "abort_not_ready";
  }
  if (!tbHas(TB_VESSEL_BAITED)) {
    if (!tbHas(TB_VESSEL))
      return await tbFetchVessel(bot, job);
    if (!tbHas(TB_FISH))
      return tbHas(TB_NET) ? await tbFishBait(bot, job, 5) : tbRepack(bot, job, "net");
    return await tbCombine(bot, job, TB_FISH, TB_VESSEL, TB_VESSEL_BAITED);
  }
  job.stage = "fish_karambwan";
  if (!await tbGo(bot, TB_KARAMBWAN_SPOT, 5, "Lubufu's fishing spot"))
    return "in_progress";
  const spot = Npcs.query().name("Fishing spot").action("Fish").within(10).nearest();
  if (spot && await interactAny(spot, ["Fish"]))
    await Execution.delayUntil(() => tbHas(TB_KARAMBWAN) || !tbHas(TB_VESSEL_BAITED), 20000);
  else
    questNoteFailure(bot, job.data, "the Karambwan spot");
  return "in_progress";
}

// ---- Tinsay's meals ------------------------------------------------------------------------------------------------
async function tbTinsay(bot, job, p) {
  if (p.tinsay < 2 || p.tinsay === 3 || p.tinsay === 5) {
    job.stage = "talk_tinsay";
    await tbTalk(bot, job, "Tinsay", TB_TINSAY, [], 3);
    return "in_progress";
  }
  const [meal, make] = p.tinsay === 2 ? [TB_SPIKED_RUM, tbMakeRum] : p.tinsay === 4 ? [TB_SANDWICH, tbMakeSandwich] : [TB_MARINATED_BONES, tbMakeBones];
  if (!tbHas(meal))
    return await make(bot, job);
  job.stage = "feed_tinsay";
  await tbGive(bot, job, meal, "Tinsay", TB_TINSAY);
  return "in_progress";
}

async function tbMakeRum(bot, job) {
  if (tbHas(TB_SLICED) && tbHas(TB_RUM))
    return await tbCombine(bot, job, TB_SLICED, TB_RUM, TB_SPIKED_RUM);
  if (!tbHas(TB_SLICED)) {
    if (!tbHas(TB_KNIFE))
      return tbRepack(bot, job, "knife");
    if (tbHas(TB_BANANA))
      return await tbCombine(bot, job, TB_KNIFE, TB_BANANA, TB_SLICED);
    job.stage = "pick_banana";
    if (!await tbGo(bot, TB_BANANAS, 5, "the banana plantation"))
      return "in_progress";
    const tree = bot.findPickableBananaTree(TB_BANANAS);
    if (!tree || !await interactAny(tree, ["Search", "Pick"]) || !await Execution.delayUntil(() => tbHas(TB_BANANA), 6000))
      questNoteFailure(bot, job.data, "a banana tree");
    return "in_progress";
  }
  job.stage = "buy_rum"; // customs would take it at the harbour, so it is used on the island
  if (!await tbGo(bot, TB_ZAMBO, 5, "Zambo's bar"))
    return "in_progress";
  if (!Shop.isOpen()) {
    const zambo = Npcs.query().name("Zambo").within(12).nearest();
    if (zambo && await interactAny(zambo, ["Trade"]))
      await Execution.delayUntil(() => Shop.isOpen(), 4000);
    if (!Shop.isOpen())
      return "in_progress";
  }
  await waitForShopStock(2500);
  await safeShopBuy("Karamjan rum", 1, [TB_RUM]);
  try { await Shop.close(); } catch (err) { rethrowStop(err); bot.recordError("tbwt:zamboShopClose", err); }
  if (!tbHas(TB_RUM) && questNoteFailure(bot, job.data, "Karamjan rum") % 5 === 0)
    return tbRepack(bot, job, "money for rum");
  return "in_progress";
}

// A bow for the monkeys (they dodge every blow), the blade back for everything else.
async function tbHoldBow(bot, wanted) {
  const isBow = (i) => TB_BOWS.some(([id]) => id === i?.id);
  const held = Equipment.items().some(isBow);
  if (held !== wanted) {
    const other = wanted ? Inventory.items().find(isBow) : Inventory.items().find((i) => /sword(?!fish)|scimitar|mace|battleaxe|warhammer|dagger|halberd/i.test(String(i?.name ?? "")));
    if (!other)
      return !wanted;
    if (wanted && invFree() === 0 && Equipment.items().some((i) => /shield/i.test(String(i?.name ?? "")))) {
      await bot.heldFood()?.interact("Eat");
      await Execution.delayTicks(2);
      if (invFree() === 0)
        return false;
    }
    if (!await ardWear(other.id) || (wanted && !Equipment.items().some(isBow)))
      return false;
  }
  if (!wanted)
    return true;
  const arrows = Inventory.items().find((i) => TB_ARROWS.includes(i?.id));
  if (arrows && !TB_ARROWS.some(ardWorn))
    await ardWear(arrows.id);
  return Equipment.items().some(isBow) && TB_ARROWS.some(ardWorn);
}

async function tbMakeSandwich(bot, job) {
  if (tbHas(TB_SKIN)) {
    await tbHoldBow(bot, false);
    return tbHas(TB_SEAWEED) ? await tbCombine(bot, job, TB_SEAWEED, TB_SKIN, TB_SANDWICH) : tbRepack(bot, job, "seaweed");
  }
  if (tbHas(TB_CORPSE)) {
    job.stage = "skin_monkey";
    await tbGive(bot, job, TB_CORPSE, "Tamayu", TB_TAMAYU);
    return "in_progress";
  }
  if (!await tbHoldBow(bot, true))
    return tbRepack(bot, job, "bow and arrows");
  return await tbHunt(bot, job, "Monkey", TB_MONKEYS, [TB_CORPSE]);
}

async function tbHunt(bot, job, name, anchor, lootIds) {
  job.stage = `hunt_${name.toLowerCase()}`;
  if (!isWithinTile(anchor, 14) && !await tbGo(bot, anchor, 5, `the ${name.toLowerCase()}s`))
    return "in_progress";
  const res = await questFightAndLoot(bot, { npcNames: [name], anchorTile: anchor, radius: 14, lootIds, needs: 3, label: name });
  return res === "retreat_low_hp" ? tbRepack(bot, job, "food") : "in_progress";
}

async function tbMakeBones(bot, job) {
  if (tbHas(TB_PASTY_BONES)) {
    job.stage = "marinate_bones";
    return await tbCook(bot, job, TB_PASTY_BONES);
  }
  if (!tbHas(TB_BURNT_BONES)) {
    const burnt = GroundItems.query().where((g) => g.id === TB_BURNT_BONES).within(8).nearest();
    if (burnt) {
      await interactAny(burnt, ["Take"]);
      await Execution.delayUntil(() => tbHas(TB_BURNT_BONES), 5000);
      return "in_progress";
    }
    if (tbHas(TB_BONES))
      return await tbBurnBones(bot, job);
    await tbHoldBow(bot, false);
    return await tbHunt(bot, job, "Jogre", TB_JOGRES, [TB_BONES]);
  }
  if (tbHas(TB_FISH_PASTE))
    return await tbCombine(bot, job, TB_BURNT_BONES, TB_FISH_PASTE, TB_PASTY_BONES);
  if (!tbHas(TB_PESTLE))
    return tbRepack(bot, job, "pestle and mortar");
  if (tbHas(TB_FISH))
    return await tbCombine(bot, job, TB_PESTLE, TB_FISH, TB_FISH_PASTE);
  return tbHas(TB_NET) ? await tbFishBait(bot, job, 1) : tbRepack(bot, job, "net");
}

// The bones fall to the ground, catch after a few rolls while we stand still, burn for up to a minute and are left as burnt bones.
async function tbBurnBones(bot, job) {
  job.stage = "burn_bones";
  if (!tbHas(TB_TINDERBOX))
    return tbRepack(bot, job, "tinderbox");
  const fails = job.data.stepFails?.["burning bones"] ?? 0;
  const spot = tbAt(TB_FIRE.x + 2 + fails % 4, TB_FIRE.z - 4 - fails % 3); // away from the jogres, near the fire that is needed next
  if (!isWithinTile(spot, fails % 2) && !await tbGo(bot, spot, 1, "a clear spot"))
    return "in_progress";
  const held = invCountById(TB_BONES); // only one set is dropped and lit at a time
  if (!await findQuestItem(TB_BONES).useOn(findQuestItem(TB_TINDERBOX)))
    return "in_progress";
  if (!await Execution.delayUntil(() => invCountById(TB_BONES) < held, 4000)) {
    questNoteFailure(bot, job.data, "burning bones"); // no fire allowed on this tile: the next try takes another
    return "in_progress";
  }
  bot.status = "Tai Bwo Wannai Trio: burning the Jogre bones";
  const lying = (id) => GroundItems.query().where((g) => g.id === id).within(4).nearest();
  if (!await Execution.delayUntil(() => !!lying(TB_BURNT_BONES), 90000)) {
    questNoteFailure(bot, job.data, "burning bones");
    const bones = lying(TB_BONES);
    if (bones)
      await interactAny(bones, ["Take"]);
  }
  return "in_progress";
}

async function tbTimfraku(bot, job, matchers) {
  if (localTile()?.level !== 1) {
    if (await tbGo(bot, TB_HUT_LADDER, 5, "Timfraku's hut"))
      await climbTransition(bot, { locNames: ["Ladder"], direction: "up", anchorTile: TB_HUT_LADDER, targetCheck: (t) => t?.level === 1, label: "Timfraku's ladder" });
    return "in_progress";
  }
  await ardTalk(bot, job, "Timfraku", TB_TIMFRAKU, matchers, { label: "Timfraku", gaps: 2 });
  job.journalDirty = true;
  return "in_progress";
}

export const TAI_BWO_WANNAI_TRIO_QUEST = {
  aioId: "tbwt",
  name: "Tai Bwo Wannai Trio",
  allowCrossWwm: false,
  side: "karamja",

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("tbwt");
    if (isQuestComplete(status)) {
      job.stage = "complete";
      return "complete";
    }
    if (tbInHunt(localTile())) {
      await tbSitOutHunt(bot, job);
      return "in_progress";
    }
    if (await sustainQuestHp(bot, 0.6) || await tbDropJunk())
      return "in_progress";

    const p = status === "not_started" ? { tiadeche: 0, tinsay: 0, tamayu: 0, lubufu: 0 } : tbReadJournal(job) ?? job.data.last;
    if (!p) { // the page did not load; guessing here would send us back to the first brother
      job.journalDirty = true;
      questNoteFailure(bot, job.data, "the quest journal");
      await Execution.delayTicks(3);
      return "in_progress";
    }
    job.data.last = p;
    if (!job.data.kit && !p.allDone) {
      const held = tbOnKaramja(localTile()) && bot.foodInPack() > 0 && tbKitNeeds(p, bot).every((n) => (n.anyOf ?? [n.id]).reduce((s, id) => s + invCountById(id) + (ardWorn(id) ? 1 : 0), 0) >= n.qty);
      if (!held)
        return await tbPack(bot, job, p);
      job.data.kit = true; // restarted in the middle of the trip
    }
    if (!tbOnKaramja(localTile())) {
      job.stage = "travel_karamja";
      return await bot.stepTravelToKaramja(60) === "failed" ? "abort_missing_items" : "in_progress";
    }

    if (status === "not_started") {
      job.stage = "start_timfraku";
      return await tbTimfraku(bot, job, [/roving adventurer/i, /trufitus sent me/i, /gratitude is all i deserve/i, /^yes/i]);
    }
    if (p.allDone) {
      job.stage = "claim_reward";
      return await tbTimfraku(bot, job, [/nothing really/i]);
    }
    if (p.lubufu < 31)
      return await tbLubufu(bot, job, p.lubufu);
    if (p.tiadeche < 4)
      return await tbFirstCatch(bot, job, p.tiadeche);
    if (p.tamayu < 4) // before Tinsay: he skins the monkey only after the kill
      return await tbTamayu(bot, job, p);
    if (p.tinsay < 7)
      return await tbTinsay(bot, job, p);
    return await tbManual(bot, job, p); // last, because his thanks also count the brothers
  },

  // Each son gives his lesson only when asked, back in the village.
  async onFinish(bot, job) {
    if (!isKaramjaTile(localTile()) || !isQuestComplete(bot.liveQuestStatusByAioId("tbwt")))
      return;
    for (const [name, tile] of TB_LESSONS) {
      for (let i = 0; i < 6; i++) {
        await sustainQuestHp(bot, 0.5);
        if (await tbTalk(bot, job, name, tile, [/^no\.?$/i]))
          break;
      }
    }
  }
};
