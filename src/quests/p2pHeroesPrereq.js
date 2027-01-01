// src/quests/p2pHeroesPrereq.js: Phase 4B: Merlin's Crystal [6 QP], Murder Mystery [3 QP], Tree Gnome Village [2 QP] & Fight Arena [2 QP]
import { Bank, ChatDialog, Equipment, Execution, Game, GroundItems, Inventory, Npcs, Reachability, Tile, Locs } from "@rs2b0t/api";
import { interactAny, invCoins, invCountById, invFree, isSameSideOfMountain, isWithinTile, localTile, mountainSideOfTile, safeDepositAllExcept, safeWithdrawById, walkNear } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";

import { crossQuestObstacle } from "./deathplateau.js";
import { advanceQuestDialog, climbTransition, ensureQuestLoadout, findQuestItem, findQuestLoc, openNearbyDoor, questClearFailure, questFightAndLoot, questFitForFight, questNoteFailure, questPossessiveRe, questPrepCombatAtBank, questProgress, questSetProgress, questStripGearAtBank, sustainQuestHp, talkThrough, useItemOnQuestLoc } from "./helpers.js";
import { questSafespotFight } from "./safespot.js";


// ----------------------------------------------------------------------------
// 1. Merlin's Crystal (6 QP!! Direct Heroes' Quest prerequisite!)
// ----------------------------------------------------------------------------
const MC_REPELLENT_ID = 28;
const MC_WAX_ID = 30;
const MC_LIT_CANDLE_ID = 32;
const MC_EXCALIBUR_ID = 35;
const MC_CANDLE_ID = 38;
const MC_BAT_BONES_ID = 530;
const MC_TINDERBOX_ID = 590;
const MC_BUCKET_ID = 1925;
const MC_BREAD_ID = 2309;

const MC_ARTHUR_TILE = new Tile(2763, 3513, 0);
const MC_GAWAIN_TILE = new Tile(2762, 3507, 0);
const MC_LANCELOT_TILE = new Tile(2759, 3514, 1);
const MC_CAMELOT_STAIRS_TILE = new Tile(2751, 3509, 0);
const MC_CRATE_TILE = new Tile(2802, 3442, 0);
const MC_KEEP_STAIRS_F0 = new Tile(2769, 3403, 0);
const MC_KEEP_STAIRS_F1 = new Tile(2769, 3397, 1);
const MC_MORDRED_TILE = new Tile(2769, 3402, 2);
const MC_LADY_LAKE_TILE = new Tile(2924, 3404, 0);
const MC_JEWELLER_TILE = new Tile(3016, 3246, 0);
const MC_CANDLE_MAKER_TILE = new Tile(2801, 3441, 0);
const MC_BEEHIVE_TILE = new Tile(2762, 3443, 0);
const MC_REPELLENT_TILE = new Tile(2807, 3450, 0);
const MC_WORDS_ALTAR_TILE = new Tile(3239, 3608, 0); // level 12 Wilderness; the only altar with the inscription
const MC_SYMBOL_TILE = new Tile(2780, 3515, 0);
const MC_TOWER_LADDER_F0 = new Tile(2769, 3492, 0);
const MC_TOWER_LADDER_F1 = new Tile(2767, 3492, 1);
const MC_CRYSTAL_TILE = new Tile(2767, 3493, 2);

const mcIsInKeep = (t) => !!t && t.x >= 2764 && t.x <= 2784 && t.z >= 3392 && t.z <= 3412;
const mcIsInCrate = (t) => !!t && t.x >= 2776 && t.x <= 2780 && t.z >= 9837 && t.z <= 9841;
const mcHas = (id) => invCountById(id) > 0;
const mcHoldsExcalibur = () => mcHas(MC_EXCALIBUR_ID) || Equipment.contains("Excalibur");

// Server stages (quest_arthur.constant). Finished lines stay in the journal, so the newest one wins.
const MC_JOURNAL_STAGES = [
  [6, /now that merlin is freed/],
  [5, /should free merlin by using excalibur/],
  [4, /to bind thrantax to my will/],
  [3, /way to enter with a delivery by sea/],
  [2, /gawain think this was the work/],
  [1, /should ask the other knights/]
];

// True once on the side of White Wolf Mountain that `tile` is on; otherwise takes one step across.
async function mcOnSideOf(bot, tile) {
  if (isSameSideOfMountain(localTile(), tile))
    return true;
  await bot.crossMountainViaBoatBridge(mountainSideOfTile(tile));
  return false;
}

// Upper floors only matter for Lancelot, Mordred and the crystal; everything else starts on the ground.
async function mcOnGround(bot) {
  if ((localTile()?.level ?? 0) === 0)
    return true;
  await bot.descendUpperFloorIfNeeded(MC_ARTHUR_TILE, true);
  return false;
}

function mcNearBank() {
  return mountainSideOfTile(localTile()) === "west" ? BANKS_2004.catherby.tile : BANKS_2004.faladorWest.tile;
}

async function mcLeaveKeep(bot, job) {
  if ((localTile()?.level ?? 0) > 0) {
    await bot.descendUpperFloorIfNeeded(MC_KEEP_STAIRS_F0, true);
    return;
  }
  await crossQuestObstacle(bot, job, { ids: [71, 72], tile: new Tile(2763, 3401, 0), ops: ["Open"], label: "Keep Le Faye front door" }, new Tile(2764, 3401, 0), (t) => !mcIsInKeep(t));
}

// The boat trip is one long conversation that must run to the end, or we stay in the crate.
async function mcRideCrate(bot) {
  if (!ChatDialog.isOpen()) {
    // After an interrupted ride. Only some of the walls around us can be reached, so try each.
    for (const wall of Locs.query().where((l) => l.id === 65).within(3).results()) {
      await interactAny(wall, ["Climb-out"]);
      if (await Execution.delayUntil(() => ChatDialog.isOpen(), 2500))
        break;
    }
  }
  await advanceQuestDialog(bot, [/^yes\b/i], { label: "Arhein's crate", maxPages: 90 });
  await Execution.delayUntil(() => !mcIsInCrate(localTile()), 3000);
}

async function mcReachMordred(bot, job) {
  if (!mcIsInKeep(localTile())) {
    if (!await mcOnGround(bot) || !await mcOnSideOf(bot, MC_CRATE_TILE))
      return;
    if (!job.data.preppedMordred) {
      job.stage = "prep_mordred";
      const prep = await questPrepCombatAtBank(bot, { bankTile: BANKS_2004.catherby.tile, required: [], optionalFood: 14, minFood: 4, label: "Merlin's Crystal (Sir Mordred)" });
      job.data.preppedMordred = prep === "ready";
      return;
    }
    if (!await questFitForFight(bot, { needs: 4 })) { // no bank in the keep
      job.data.preppedMordred = false;
      return;
    }
    job.stage = "hide_in_crate";
    if (!isWithinTile(MC_CRATE_TILE, 5)) {
      await bot.safeWalkNear(MC_CRATE_TILE, 1, "Catherby crate");
      return;
    }
    const crate = findQuestLoc({ ids: [63], tile: MC_CRATE_TILE, tolerance: 3 });
    if (crate && await interactAny(crate, ["Hide-in"])) {
      await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
      await mcRideCrate(bot);
    }
    if (mcIsInKeep(localTile()))
      questClearFailure(job.data, "crate");
    else
      questNoteFailure(bot, job.data, "crate", "Merlin's Crystal: crate to Keep Le Faye");
    return;
  }

  if (job.data.preppedMordred === false) { // sent back: all the way out, not down one floor and up again
    job.stage = "leave_keep";
    await mcLeaveKeep(bot, job);
    return;
  }
  job.stage = "fight_sir_mordred";
  const level = localTile()?.level ?? 0;
  if (level < 2) {
    await climbTransition(bot, {
      locNames: ["Staircase"], direction: "up", anchorTile: level === 0 ? MC_KEEP_STAIRS_F0 : MC_KEEP_STAIRS_F1,
      targetCheck: (t) => (t?.level ?? 0) > level, radius: 3, label: "Keep Le Faye stairs"
    });
    return;
  }
  const fight = await questFightAndLoot(bot, {
    npcNames: ["Sir Mordred"], npcIds: [247], anchorTile: MC_MORDRED_TILE, radius: 10,
    minFoodHp: 0.60, retreatHp: 0.25, needs: 4, label: "Sir Mordred (lvl 39)"
  });
  if (fight === "retreat_low_hp") {
    job.data.preppedMordred = false;
    await mcLeaveKeep(bot, job);
  }
}

// Morgan Le Faye appears when Mordred is beaten; only the first answer makes her talk.
async function mcAnswerMorgan(bot, job) {
  const res = await advanceQuestDialog(bot, [/tell me how to untrap merlin/i, /ok i will go do all that/i], { label: "Morgan Le Faye" });
  if (res.optionsPicked.some((o) => /untrap merlin/i.test(o)))
    questSetProgress(job, 4);
}

// What the ritual still needs in the pack. Bread buys Excalibur, the bucket carries wax for the candle.
function mcNeeds(bot) {
  const banked = (id) => (bot.cachedBankOnly.get(id) ?? 0) > 0;
  const needs = [MC_BAT_BONES_ID];
  if (!mcHas(MC_LIT_CANDLE_ID)) {
    needs.push(MC_TINDERBOX_ID);
    if (!mcHas(MC_CANDLE_ID) && !mcHas(MC_WAX_ID))
      needs.push([MC_LIT_CANDLE_ID, MC_CANDLE_ID, MC_WAX_ID].find(banked) ?? MC_BUCKET_ID);
  }
  if (!mcHoldsExcalibur())
    needs.push(banked(MC_EXCALIBUR_ID) ? MC_EXCALIBUR_ID : MC_BREAD_ID);
  return needs;
}

async function mcGetBlackCandle(bot, job) {
  if (!await mcOnSideOf(bot, MC_CANDLE_MAKER_TILE))
    return;
  if (mcHas(MC_WAX_ID)) {
    // The first talk only strikes the deal; the next one swaps the wax.
    await talkThrough(bot, "Candle maker", MC_CANDLE_MAKER_TILE, [/have you got any black candles/i], { label: "Candle maker" });
    return;
  }
  if (!mcHas(MC_REPELLENT_ID)) {
    if (!isWithinTile(MC_REPELLENT_TILE, 4)) {
      await bot.safeWalkNear(MC_REPELLENT_TILE, 1, "insect repellent");
      return;
    }
    const spray = GroundItems.query().where((g) => !!g && g.id === MC_REPELLENT_ID).withinOf(MC_REPELLENT_TILE, 6).nearest();
    if (spray)
      await interactAny(spray, ["Take"]);
    await Execution.delayUntil(() => mcHas(MC_REPELLENT_ID), 4000);
    return;
  }
  if (!isWithinTile(MC_BEEHIVE_TILE, 6)) {
    await bot.safeWalkNear(MC_BEEHIVE_TILE, 2, "Catherby beehives");
    return;
  }
  await useItemOnQuestLoc(bot, MC_REPELLENT_ID, (l) => !!l && l.id === 68, MC_BEEHIVE_TILE, { label: "beehive", searchRadius: 8, allowNoConsume: true });
  await advanceQuestDialog(bot, [], { label: "beehive" });
  const hive = findQuestLoc({ ids: [68], tile: MC_BEEHIVE_TILE, tolerance: 8 });
  if (hive && await interactAny(hive, ["Take-from"])) {
    await Execution.delayUntil(() => ChatDialog.isOpen(), 4000);
    await advanceQuestDialog(bot, [], { label: "beehive wax" });
  }
}

async function mcReadAltar(bot, job) {
  if (!await mcOnSideOf(bot, MC_WORDS_ALTAR_TILE))
    return;
  if (!isWithinTile(MC_WORDS_ALTAR_TILE, 5)) {
    await bot.safeWalkNear(new Tile(3239, 3607, 0), 1, "Wilderness Chaos altar");
    return;
  }
  const altar = findQuestLoc({ ids: [61], tile: MC_WORDS_ALTAR_TILE, tolerance: 2 });
  if (altar && await interactAny(altar, ["Check"])) {
    await Execution.delayUntil(() => ChatDialog.isOpen(), 5000);
    const said = await advanceQuestDialog(bot, [], { label: "Chaos altar" });
    if (/snarthon candtrick termanto/i.test(said.texts.join(" ")))
      job.data.knowsWords = true;
  }
  job.journalDirty = true;
}

// The Lady of the Lake sets the test; a beggar behind the jeweller's door in Port Sarim is the test.
async function mcGetExcalibur(bot, job) {
  if (!mcHas(MC_BREAD_ID))
    return await ensureQuestLoadout(bot, { required: [{ id: MC_BREAD_ID, qty: 1 }], bankTile: mcNearBank(), keepIds: [MC_LIT_CANDLE_ID, MC_CANDLE_ID, MC_BAT_BONES_ID, MC_TINDERBOX_ID] });
  if (!await mcOnSideOf(bot, MC_LADY_LAKE_TILE))
    return "in_progress";
  if (!job.data.askedLady) {
    const res = await talkThrough(bot, "The Lady of the Lake", MC_LADY_LAKE_TILE, [/i seek the sword excalibur/i], { label: "Lady of the Lake" });
    job.data.askedLady = res.optionsPicked.length > 0;
    // She only offers it while no copy exists, so one must be in the bank.
    if (res.talked && !job.data.askedLady && questNoteFailure(bot, job.data, "lady", "Lady of the Lake") >= 2)
      job.data.packed = false;
    return "in_progress";
  }
  const answers = [/^yes certainly/i, /^yes, here you go/i];
  if (!isWithinTile(MC_JEWELLER_TILE, 4)) {
    await bot.safeWalkNear(MC_JEWELLER_TILE, 1, "Port Sarim jeweller");
    return "in_progress";
  }
  const beggar = Npcs.query().name("Beggar").withinOf(MC_JEWELLER_TILE, 3).nearest();
  if (beggar) {
    await talkThrough(bot, "Beggar", MC_JEWELLER_TILE, answers, { label: "Beggar", noDoorOpen: true });
  } else {
    const door = findQuestLoc({ ids: [59], tile: MC_JEWELLER_TILE, tolerance: 1 });
    if (door)
      await interactAny(door, ["Open"]);
    await Execution.delayUntil(() => ChatDialog.isOpen(), 4000);
    await advanceQuestDialog(bot, answers, { label: "Beggar" });
  }
  if (mcHoldsExcalibur())
    questClearFailure(job.data, "beggar");
  else if (questNoteFailure(bot, job.data, "beggar", "Port Sarim beggar") >= 3)
    job.data.askedLady = false;
  return "in_progress";
}

async function mcSummonThrantax(bot, job) {
  if (!await mcOnSideOf(bot, MC_SYMBOL_TILE))
    return;
  if (!ChatDialog.isOpen()) {
    if (!isWithinTile(MC_SYMBOL_TILE, 1)) {
      await bot.safeWalkNear(MC_SYMBOL_TILE, isWithinTile(MC_SYMBOL_TILE, 8) ? 0 : 1, "magic symbol near Camelot");
      return;
    }
    await interactAny(findQuestItem(MC_BAT_BONES_ID), ["Drop"]);
    await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
  }
  const res = await advanceQuestDialog(bot, [/^snarthon candtrick termanto/i], { label: "Thrantax" });
  const said = res.texts.join(" ");
  if (/the deed is done/i.test(said))
    questSetProgress(job, 5);
  else if (/learn the words of binding/i.test(said))
    job.data.knowsWords = false;
  job.journalDirty = true;
}

// Stage 4: candle, magic words, Excalibur, then the ritual. Combat gear stays in the bank because the
// words are read in the Wilderness.
async function mcPrepareRitual(bot, job) {
  if (!await mcOnGround(bot))
    return "in_progress";
  const needs = mcNeeds(bot);
  if (!job.data.packed || !needs.every((id) => id === MC_EXCALIBUR_ID ? mcHoldsExcalibur() : mcHas(id))) {
    job.stage = "pack_ritual_items";
    const prep = await questStripGearAtBank(bot, {
      bankTile: mcNearBank(), required: needs.map((id) => ({ id, qty: 1 })), optionalFood: 8,
      allowIds: [MC_EXCALIBUR_ID, MC_WAX_ID, MC_CANDLE_ID, MC_LIT_CANDLE_ID], label: "Merlin's Crystal ritual items"
    });
    job.data.packed = prep === "ready";
    return prep;
  }
  if (!mcHas(MC_LIT_CANDLE_ID) && !mcHas(MC_CANDLE_ID)) {
    job.stage = "get_black_candle";
    await mcGetBlackCandle(bot, job);
    return "in_progress";
  }
  if (!mcHas(MC_LIT_CANDLE_ID)) {
    job.stage = "light_candle";
    await findQuestItem(MC_TINDERBOX_ID).useOn(findQuestItem(MC_CANDLE_ID));
    await Execution.delayUntil(() => mcHas(MC_LIT_CANDLE_ID), 3000);
    return "in_progress";
  }
  const journal = String(job.journalText ?? "").replace(/@\w{3}@/g, "");
  if (!job.data.knowsWords && !/chaos altar memorised/i.test(journal)) {
    job.stage = "read_chaos_altar";
    await mcReadAltar(bot, job);
    return "in_progress";
  }
  if (!mcHoldsExcalibur()) {
    job.stage = "get_excalibur";
    return await mcGetExcalibur(bot, job);
  }
  job.stage = "summon_thrantax";
  await mcSummonThrantax(bot, job);
  return "in_progress";
}

async function mcShatterCrystal(bot, job) {
  job.stage = "shatter_crystal";
  if (!mcHoldsExcalibur()) {
    if (!await mcOnGround(bot))
      return "in_progress";
    if ((bot.cachedBankOnly.get(MC_EXCALIBUR_ID) ?? 0) > 0)
      return await ensureQuestLoadout(bot, { required: [{ id: MC_EXCALIBUR_ID, qty: 1 }], bankTile: mcNearBank() });
    return await mcGetExcalibur(bot, job);
  }
  if (!await mcOnSideOf(bot, MC_CRYSTAL_TILE))
    return "in_progress";
  const here = localTile();
  const level = here?.level ?? 0;
  if (level === 1 && here.z > 3496) { // Lancelot's floor does not connect to the tower
    await bot.descendUpperFloorIfNeeded(MC_TOWER_LADDER_F0, true);
    return "in_progress";
  }
  if (level < 2) {
    await climbTransition(bot, {
      locNames: ["Ladder"], direction: "up", anchorTile: level === 0 ? MC_TOWER_LADDER_F0 : MC_TOWER_LADDER_F1,
      targetCheck: (t) => (t?.level ?? 0) > level, radius: 3, label: "Merlin's tower ladder"
    });
    return "in_progress";
  }
  if (!mcHas(MC_EXCALIBUR_ID)) {
    await Equipment.unequip("Excalibur");
    await Execution.delayTicks(1);
    return "in_progress";
  }
  // Hitting the crystal is an item use; it has no option of its own.
  const crystal = findQuestLoc({ ids: [62], tile: MC_CRYSTAL_TILE, tolerance: 2 });
  if (!crystal) {
    await Execution.delayTicks(5); // shattered by someone else, it grows back
    return "in_progress";
  }
  await findQuestItem(MC_EXCALIBUR_ID).useOn(crystal);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 5000);
  const res = await advanceQuestDialog(bot, [], { label: "Merlin" });
  if (/set merlin free|already freed merlin|speak to king arthur/i.test(res.texts.join(" ")))
    questSetProgress(job, 6);
  job.journalDirty = true;
  return "in_progress";
}

export const MERLINS_CRYSTAL_QUEST = {
  aioId: "merlinscrystal",
  name: "Merlin's Crystal",
  allowCrossWwm: true,
  side: "both",

  async step(bot, job) {
    if (await sustainQuestHp(bot, 0.65))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("merlinscrystal");
    if (isQuestComplete(status))
      return "complete";

    const progress = status === "not_started" ? 0 : questProgress(job, MC_JOURNAL_STAGES, mcHoldsExcalibur() ? 4 : 1);
    if (mcIsInCrate(localTile())) {
      job.stage = "ride_crate";
      await mcRideCrate(bot);
      return "in_progress";
    }
    if (mcIsInKeep(localTile())) {
      if (ChatDialog.isOpen()) {
        job.stage = "answer_morgan";
        await mcAnswerMorgan(bot, job);
        return "in_progress";
      }
      if (progress !== 3) {
        job.stage = "leave_keep";
        await mcLeaveKeep(bot, job);
        return "in_progress";
      }
    }

    if (progress === 5) {
      const outcome = await mcShatterCrystal(bot, job);
      return outcome === "missing_items" ? "abort_missing_items" : "in_progress";
    }
    if (progress === 4) {
      const outcome = await mcPrepareRitual(bot, job);
      return outcome === "missing_items" ? "abort_missing_items" : "in_progress";
    }
    if (progress === 3) {
      await mcReachMordred(bot, job);
      return "in_progress";
    }

    // Everything left is a talk in Camelot Castle.
    if (!await mcOnSideOf(bot, MC_ARTHUR_TILE))
      return "in_progress";
    if (progress === 2) {
      job.stage = "talk_lancelot";
      if ((localTile()?.level ?? 0) !== 1) {
        await climbTransition(bot, { locNames: ["Staircase"], direction: "up", anchorTile: MC_CAMELOT_STAIRS_TILE, targetCheck: (t) => (t?.level ?? 0) === 1, radius: 5, label: "Camelot stairs" });
        return "in_progress";
      }
      const res = await talkThrough(bot, "Sir Lancelot", MC_LANCELOT_TILE, [/how to get into morgan le faye/i], { label: "Sir Lancelot" });
      if (res.optionsPicked.length > 0)
        questSetProgress(job, 3);
      return "in_progress";
    }
    if (!await mcOnGround(bot))
      return "in_progress";
    if (progress === 1) {
      job.stage = "talk_gawain";
      // The other question about the crystal gets no answer that helps.
      const res = await talkThrough(bot, "Sir Gawain", MC_GAWAIN_TILE, [/how merlin got trapped/i, /thank you for the information/i, /how to get into morgan le faye/i], { label: "Sir Gawain" });
      if (res.optionsPicked.length > 0)
        questSetProgress(job, 2);
      return "in_progress";
    }
    job.stage = progress === 0 ? "start_arthur" : "finish_arthur";
    await talkThrough(bot, "King Arthur", MC_ARTHUR_TILE, [/want to become a knight of the round table/i], { label: "King Arthur" });
    job.journalDirty = true;
    return "in_progress";
  },

  async onFinish(bot, job) {
    for (let i = 0; i < 5 && mcIsInKeep(localTile()); i++)
      await mcLeaveKeep(bot, job);
  }
};

// ----------------------------------------------------------------------------
// 2. Murder Mystery (3 QP!) — One empty Pot, right north of Seers' Village!
// Item/object ids and tiles checked against the 2004scape 289 content (quest_murder, m42_55).
// ----------------------------------------------------------------------------
const MM_GUARD_TILE = new Tile(2741, 3561, 0);
const MM_CRIME_SCENE = new Tile(2746, 3578, 0);
const MM_LADDER_TILE = new Tile(2737, 3582, 0);
const MM_POISON_SALESMAN = new Tile(2694, 3493, 0);
const MM_AREA = Object.freeze({ minX: 2724, maxX: 2766, minZ: 3548, maxZ: 3596 });
const MM_EMPTY_POT_ID = 1931;
const MM_FLOUR_POT_ID = 1933;
const MM_FLYPAPER_ID = 1811;
const MM_PUNGENT_POT_ID = 1812;
const MM_DAGGER = Object.freeze({ id: 1813, dustId: 1814, printId: 1822 });
const MM_KILLER_PRINT_ID = 1815;
const MM_UNKNOWN_PRINT_ID = 1822;
const MM_THREAD_IDS = Object.freeze({ red: 1808, green: 1809, blue: 1810 });
const MM_ALL_THREAD_IDS = Object.values(MM_THREAD_IDS);
const MM_WINDOW = Object.freeze({ ids: [2666], nameRe: /smashed window/i, stand: new Tile(2747, 3577, 0) });
const MM_SACKS = Object.freeze({ ids: [2663], nameRe: /^sacks$/i, stand: new Tile(2732, 3582, 0) });
const MM_FLOUR_BARREL = Object.freeze({ ids: [2662], nameRe: /barrel of flour/i, stand: new Tile(2735, 3582, 0) });
const MM_SUSPECTS = [
  { name: "Anna", thread: "green", id: 1796, dustId: 1797, printId: 1816, barrelId: 2656, barrel: new Tile(2733, 3575, 0), home: new Tile(2734, 3575, 0), proofId: 2650, proofRe: /compost/i, proof: new Tile(2730, 3572, 0) },
  { name: "Bob", thread: "red", id: 1798, dustId: 1799, printId: 1817, barrelId: 2657, barrel: new Tile(2733, 3578, 0), home: new Tile(2748, 3559, 0), proofId: 2651, proofRe: /bee ?hive/i, proof: new Tile(2730, 3559, 0) },
  { name: "Carol", thread: "red", id: 1800, dustId: 1801, printId: 1818, barrelId: 2658, barrel: new Tile(2733, 3581, 1), home: new Tile(2734, 3581, 1), proofId: 2652, proofRe: /drain/i, proof: new Tile(2736, 3573, 0) },
  { name: "David", thread: "green", id: 1802, dustId: 1803, printId: 1819, barrelId: 2659, barrel: new Tile(2733, 3578, 1), home: new Tile(2739, 3581, 0), proofId: 2653, proofRe: /spider/i, proof: new Tile(2740, 3574, 1) },
  { name: "Elizabeth", thread: "blue", id: 1804, dustId: 1805, printId: 1820, barrelId: 2660, barrel: new Tile(2747, 3581, 1), home: new Tile(2746, 3581, 1), proofId: 2654, proofRe: /fountain/i, proof: new Tile(2747, 3563, 0) },
  { name: "Frank", thread: "blue", id: 1806, dustId: 1807, printId: 1821, barrelId: 2661, barrel: new Tile(2747, 3577, 1), home: new Tile(2742, 3577, 0), proofId: 2655, proofRe: /crest/i, proof: new Tile(2746, 3573, 0) }
];
// Every quest item: silver items, dusted items, threads, flypaper, pot, dagger and prints.
const mmIsEvidenceId = (id) => id >= 1796 && id <= 1822;
// The culprit's spot shows no poison; everyone else's smells of it.
const MM_NO_POISON_RE = /certainly clear nobody|don'?t seem poisoned/i;

const mmHas = (id) => invCountById(id) > 0;
const mmInArea = (t) => !!t && t.x >= MM_AREA.minX && t.x <= MM_AREA.maxX && t.z >= MM_AREA.minZ && t.z <= MM_AREA.maxZ;

async function mmGoToLevel(bot, level) {
  const current = localTile()?.level ?? 0;
  if (current === level)
    return true;
  await climbTransition(bot, {
    locNames: ["Ladder"],
    direction: level > current ? "up" : "down",
    anchorTile: new Tile(MM_LADDER_TILE.x, MM_LADDER_TILE.z, current),
    targetCheck: (t) => (t?.level ?? 0) === level,
    radius: 4,
    label: "Sinclair Mansion ladder"
  });
  return false;
}

async function mmApproach(bot, tile) {
  await walkNear(tile, 2, false);
  if (!Reachability.canReach(tile, { adjacentOk: true }))
    await openNearbyDoor(bot, tile, 6);
}

async function mmUseOn(bot, itemId, target, done) {
  const item = findQuestItem(itemId);
  if (!item || !target)
    return false;
  await item.useOn(target);
  await Execution.delayUntil(() => done() || ChatDialog.isOpen(), 4500);
  await advanceQuestDialog(bot, [], { label: "Murder Mystery message" });
  await Execution.delayTicks(1);
  return done();
}

// Returns the object once standing near it; otherwise climbs/walks towards it and returns null.
async function mmReachLoc(bot, job, { ids, nameRe, stand }, label) {
  if (!await mmGoToLevel(bot, stand.level ?? 0))
    return null;
  await mmApproach(bot, stand);
  const loc = findQuestLoc({ ids, tile: stand, tolerance: 2, nameRe });
  if (!loc)
    questNoteFailure(bot, job.data, label, `Murder Mystery: could not find ${label}`);
  return loc;
}

// Bank everything unrelated and recover any evidence banked by an earlier run
// (the server will not hand out a second copy while one sits in the bank).
async function mmPreparePack(bot, job) {
  const prep = await ensureQuestLoadout(bot, {
    required: [{ id: MM_EMPTY_POT_ID, anyOf: [MM_EMPTY_POT_ID, MM_FLOUR_POT_ID], qty: 1 }],
    optionalFood: 0,
    bankTile: BANKS_2004.seers.tile,
    keepIds: [MM_EMPTY_POT_ID, MM_FLOUR_POT_ID]
  });
  if (prep !== "ready")
    return prep;
  if (!isWithinTile(BANKS_2004.seers.tile, 6)) {
    await bot.safeWalkNear(BANKS_2004.seers.tile, 2, "Seers' Village bank");
    return "in_progress";
  }
  if (!await bot.openBankReady())
    return "in_progress";
  const keep = Inventory.items().filter((i) => i && (i.id === MM_EMPTY_POT_ID || i.id === MM_FLOUR_POT_ID || mmIsEvidenceId(i.id))).map((i) => i.name);
  await safeDepositAllExcept(["Coins", ...keep]);
  await Execution.delayTicks(1);
  for (const id of [...new Set(Bank.items().filter((i) => i && mmIsEvidenceId(i.id)).map((i) => i.id))])
    await safeWithdrawById(id, 1);
  await bot.closeBankAndSync();
  job.data.packReady = true;
  return "in_progress";
}

// One step of: fill pot -> flour the object -> lift the print with flypaper.
async function mmLiftPrint(bot, job, { id, dustId, printId }) {
  if (!mmHas(dustId)) {
    if (!mmHas(MM_FLOUR_POT_ID)) {
      job.stage = "fill_flour";
      const barrel = await mmReachLoc(bot, job, MM_FLOUR_BARREL, "flour barrel");
      if (barrel)
        await mmUseOn(bot, MM_EMPTY_POT_ID, barrel, () => mmHas(MM_FLOUR_POT_ID));
      return;
    }
    job.stage = "dust_item";
    if (!await mmUseOn(bot, MM_FLOUR_POT_ID, findQuestItem(id), () => mmHas(dustId)))
      return;
  }
  job.stage = "lift_print";
  await mmUseOn(bot, MM_FLYPAPER_ID, findQuestItem(dustId), () => mmHas(printId));
}

async function mmSearchBarrel(bot, job, suspect) {
  job.stage = `barrel_${suspect.name.toLowerCase()}`;
  const barrel = await mmReachLoc(bot, job, {
    ids: [suspect.barrelId],
    nameRe: questPossessiveRe(suspect.name, "barrel"),
    stand: suspect.barrel
  }, `${suspect.name}'s barrel`);
  if (barrel && await interactAny(barrel, ["Search"])) {
    await Execution.delayUntil(() => mmHas(suspect.id) || ChatDialog.isOpen(), 6000);
    await advanceQuestDialog(bot, [], { label: `${suspect.name}'s barrel` });
    await Execution.delayUntil(() => mmHas(suspect.id), 1500);
  }
}

// Returns true only if one of the wanted dialogue options was actually chosen.
async function mmAsk(bot, suspect, matchers) {
  if (!await mmGoToLevel(bot, suspect.home.level ?? 0))
    return false;
  const npc = Npcs.query().name(suspect.name).inside(MM_AREA).nearest();
  const res = await talkThrough(bot, suspect.name, npc ? npc.tile() : suspect.home, matchers, { label: `Suspect ${suspect.name}` });
  return res.optionsPicked.some((o) => matchers.some((re) => re.test(o)));
}

export const MURDER_MYSTERY_QUEST = {
  aioId: "murdermystery",
  name: "Murder Mystery",
  allowCrossWwm: false,
  side: "west",

  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("murdermystery");
    if (isQuestComplete(status))
      return "complete";

    if (status === "not_started") {
      job.stage = "start_guard";
      const res = await talkThrough(bot, "Guard", MM_GUARD_TILE, [/what'?s going on/i, /sure|^yes\b/i], { label: "Sinclair Guard (start)", fallbackFirstOption: true });
      if (res.talked)
        job.journalDirty = true;
      return "in_progress";
    }

    if (!job.data.packReady) {
      job.stage = "prepare_pack";
      const prep = await mmPreparePack(bot, job);
      return prep === "missing_items" ? "abort_missing_items" : "in_progress";
    }

    const data = job.data;
    // The journal only mentions this once the poison alibi has been disproved server-side.
    if (/indisputable evidence/i.test(String(job.journalText ?? "").replace(/@\w{3}@/g, "")) && !data.handInReset) {
      data.salesman = true;
      data.poisonProven = true;
    }
    const salesmanNext = data.culprit !== undefined && !data.salesman;
    if (!salesmanNext && !mmInArea(localTile())) {
      job.stage = "walk_mansion";
      await bot.safeWalkNear(MM_GUARD_TILE, 3, "Sinclair Mansion");
      return "in_progress";
    }

    // 1. Physical evidence from the study
    const threadId = MM_ALL_THREAD_IDS.find((id) => mmHas(id));
    if (!threadId) {
      job.stage = "take_thread";
      const win = await mmReachLoc(bot, job, MM_WINDOW, "smashed window");
      if (win && await interactAny(win, ["Investigate", "Search"])) {
        await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
        const said = await advanceQuestDialog(bot, [], { label: "Smashed window" });
        await Execution.delayUntil(() => MM_ALL_THREAD_IDS.some((id) => mmHas(id)), 1500);
        // "Already taken" with none in the pack means it is in the bank: go and fetch it.
        if (!MM_ALL_THREAD_IDS.some((id) => mmHas(id)) && /already taken the thread/i.test(said.texts.join(" "))
          && questNoteFailure(bot, data, "thread", "Murder Mystery thread") >= 2) {
          questClearFailure(data, "thread");
          data.packReady = false;
        }
      }
      return "in_progress";
    }
    // Thread colour matches the culprit's clothes, which leaves two suspects.
    const candidates = MM_SUSPECTS.filter((s) => MM_THREAD_IDS[s.thread] === threadId);

    const needDagger = data.culprit === undefined && !mmHas(MM_UNKNOWN_PRINT_ID) && !mmHas(MM_KILLER_PRINT_ID)
      && !mmHas(MM_DAGGER.id) && !mmHas(MM_DAGGER.dustId);
    const wantPot = data.culprit === undefined && !mmHas(MM_PUNGENT_POT_ID) && (data.potTries ?? 0) < 3;
    if (needDagger || wantPot) {
      job.stage = "take_study_evidence";
      const id = needDagger ? MM_DAGGER.id : MM_PUNGENT_POT_ID;
      // The pungent pot is only a clue; the guard never asks for it, so give up on it quietly.
      if (!needDagger)
        data.potTries = (data.potTries ?? 0) + 1;
      if (!await mmGoToLevel(bot, 0))
        return "in_progress";
      await mmApproach(bot, MM_CRIME_SCENE);
      const gi = GroundItems.query().where((g) => g && g.id === id).inside(MM_AREA).nearest();
      if (!gi) {
        await Execution.delayTicks(3);
        return "in_progress";
      }
      await interactAny(gi, ["Take"]);
      await Execution.delayUntil(() => mmHas(id), 5000);
      await advanceQuestDialog(bot, [], { label: "Study evidence" });
      return "in_progress";
    }

    // 2. Fingerprints
    if (mmHas(MM_KILLER_PRINT_ID) && data.culprit === undefined) {
      // A match keeps the culprit's own print in the pack; null = unknown, so both candidates get checked.
      const held = candidates.filter((s) => mmHas(s.printId));
      data.culprit = data.comparing ?? (held.length === 1 ? held[0].name : null);
    }
    if (data.culprit === undefined) {
      if (mmHas(MM_UNKNOWN_PRINT_ID))
        data.stocked = true;
      const paper = invCountById(MM_FLYPAPER_ID);
      const wantPaper = 1 + candidates.length;
      if (paper >= wantPaper)
        data.stocked = true;
      const pendingPrint = mmHas(MM_UNKNOWN_PRINT_ID) && candidates.some((s) => mmHas(s.printId));
      if (!pendingPrint && (paper === 0 || (!data.stocked && paper < wantPaper))) {
        job.stage = "take_flypaper";
        const sacks = await mmReachLoc(bot, job, MM_SACKS, "flypaper sacks");
        if (sacks && await interactAny(sacks, ["Investigate", "Search"])) {
          await Execution.delayUntil(() => ChatDialog.isOpen(), 5000);
          await advanceQuestDialog(bot, [/yes.*useful|^yes\b/i], { label: "Flypaper sacks" });
        }
        return "in_progress";
      }
      if (!mmHas(MM_UNKNOWN_PRINT_ID)) {
        await mmLiftPrint(bot, job, MM_DAGGER);
        return "in_progress";
      }
      const cleared = data.cleared ?? (data.cleared = {});
      const suspect = candidates.find((s) => !cleared[s.name]);
      if (!suspect) {
        data.cleared = {};
        return "in_progress";
      }
      if (mmHas(suspect.printId)) {
        job.stage = `compare_${suspect.name.toLowerCase()}`;
        await mmUseOn(bot, suspect.printId, findQuestItem(MM_UNKNOWN_PRINT_ID), () => mmHas(MM_KILLER_PRINT_ID) || !mmHas(suspect.printId));
        // A match turns the unknown print into the killer's; a miss destroys only the suspect's print.
        if (mmHas(MM_KILLER_PRINT_ID)) {
          data.comparing = suspect.name;
          data.culprit = suspect.name;
        } else if (!mmHas(suspect.printId)) {
          cleared[suspect.name] = true;
        }
      } else if (mmHas(suspect.id) || mmHas(suspect.dustId)) {
        await mmLiftPrint(bot, job, suspect);
      } else {
        await mmSearchBarrel(bot, job, suspect);
      }
      return "in_progress";
    }

    // 3. Poison alibi: salesman -> suspect -> the spot they claim to have used it
    if (!data.salesman) {
      job.stage = "talk_poison_salesman";
      if (!await mmGoToLevel(bot, 0))
        return "in_progress";
      const res = await talkThrough(bot, "Poison Salesman", MM_POISON_SALESMAN, [/who did you sell/i, /murder mystery/i], { label: "Poison salesman" });
      if (res.optionsPicked.some((o) => /who did you sell/i.test(o)))
        data.salesman = true;
      return "in_progress";
    }
    if (!data.poisonProven) {
      const asked = data.asked ?? (data.asked = {});
      const checked = data.checked ?? (data.checked = {});
      const target = candidates.filter((s) => !data.culprit || s.name === data.culprit).find((s) => !checked[s.name]);
      if (!target) {
        // Nobody's story was disproved: ask again from the salesman onwards.
        questNoteFailure(bot, data, "alibi", "Murder Mystery: no false poison story found");
        Object.assign(data, { salesman: false, asked: {}, checked: {}, culprit: null });
      } else if (!asked[target.name]) {
        job.stage = `question_${target.name.toLowerCase()}`;
        if (await mmAsk(bot, target, [/why.*(buy|bought).*poison/i]))
          asked[target.name] = true;
      } else {
        job.stage = `check_alibi_${target.name.toLowerCase()}`;
        const spot = await mmReachLoc(bot, job, { ids: [target.proofId], nameRe: target.proofRe, stand: target.proof }, `${target.name}'s poison claim`);
        if (spot && await interactAny(spot, ["Investigate", "Search"])) {
          await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
          const said = await advanceQuestDialog(bot, [], { label: "Poison claim" });
          if (MM_NO_POISON_RE.test(said.texts.join(" ")))
            data.poisonProven = true;
          else if (said.talked)
            checked[target.name] = true;
          else if (questNoteFailure(bot, data, "alibi_silent", "Murder Mystery poison claim gave no message") >= 3) {
            // Only a chat line, no message box: the suspect has not been questioned server-side.
            questClearFailure(data, "alibi_silent");
            data.asked = {};
          }
          job.journalDirty = true;
        }
      }
      return "in_progress";
    }

    // 4. Hand in. No first-option fallback: that picks "It was an intruder!" forever.
    job.stage = "accuse_guard";
    if (!await mmGoToLevel(bot, 0))
      return "in_progress";
    const res = await talkThrough(bot, "Guard", MM_GUARD_TILE, [/i know who did it/i], { label: "Sinclair Guard (solve)" });
    if (res.talked) {
      job.journalDirty = true;
      await Execution.delayTicks(4);
      if (!isQuestComplete(bot.liveQuestStatusByAioId("murdermystery"))) {
        data.handInFails = (data.handInFails ?? 0) + 1;
        bot.log(`Murder Mystery: hand-in not accepted (${data.handInFails}) — options: ${res.optionsPicked.join(" > ")}`);
        if (data.handInFails >= 3) {
          // Proof is missing server-side: gather the poison evidence again.
          Object.assign(data, { handInFails: 0, handInReset: true, salesman: false, poisonProven: false, asked: {}, checked: {} });
        }
      }
    }
    return "in_progress";
  }
};

// ----------------------------------------------------------------------------
// 3. Tree Gnome Village (2 QP, Spirit Trees + 11,450 Attack XP!) — 6 Logs + Khazard Warlord (lvl 112)
// Stages, ids and tiles checked against the 2004scape 289 content (quest_tree, m39_49, m39_50, m38_51).
// ----------------------------------------------------------------------------
const TGV_LOGS_ID = 1511;
const TGV_ORB_ID = 587;       // the first orb, from the stronghold chest
const TGV_ORBS_ID = 588;      // the other two, from the warlord (also named "Orb of protection")
const TGV_BOLREN_TILE = new Tile(2541, 3170, 0);
const TGV_MONTAI_TILE = new Tile(2523, 3208, 0);
const TGV_ELKOY_TILE = new Tile(2504, 3192, 0);
const TGV_WARLORD_TILE = new Tile(2455, 3300, 0);
const TGV_LADDER_TILE = new Tile(2503, 3252, 0);
const TGV_RAILING = Object.freeze({ ids: [2186], tile: new Tile(2515, 3161, 0), tolerance: 1, nameRe: /^loose railing$/i });
const TGV_BALLISTA = Object.freeze({ ids: [2181], tile: new Tile(2508, 3210, 0), tolerance: 1, nameRe: /^ballista$/i });
const TGV_WALL = Object.freeze({ ids: [2185], tile: new Tile(2509, 3253, 0), tolerance: 1, nameRe: /^crumbled wall$/i });
const TGV_FRONT_DOOR = Object.freeze({ ids: [2184], tile: new Tile(2502, 3250, 0), tolerance: 1, nameRe: /^door$/i });
const TGV_CHEST_TILE = new Tile(2506, 3259, 1);
// Asked in this order: height, x, y. Fixed for everyone, and the ballista never checks the trackers.
const TGV_COORDINATES = ["0004", "0003", "0005"];
const TGV_JOURNAL_STAGES = [
  [8, /should return them now to king bolren/],
  [7, /should retrieve the two remaining orbs/],
  [6, /should return the orb to king bolren/],
  [5, /exposed i should get inside/],
  [4, /need to head into the battlefield/],
  [3, /should speak to montai again/],
  [2, /need to bring montai logs/],
  [1, /north of the maze, can help me get it/]
];

const tgvInVillage = (t) => !!t && t.x >= 2514 && t.x <= 2550 && t.z >= 3161 && t.z <= 3180;
const tgvAtRailing = (t) => !!t && (t.level ?? 0) === 0 && t.z <= 3160 && t.z >= 3157 && Math.abs(t.x - 2515) <= 3;
// Behind the breached wall there is a yard; a door leads from it to the ladder room.
const tgvInLadderRoom = (t) => !!t && (t.level ?? 0) === 0 && t.x >= 2500 && t.x <= 2505 && t.z >= 3251 && t.z <= 3256;
const tgvInYard = (t) => !!t && (t.level ?? 0) === 0 && t.x >= 2500 && t.x <= 2512 && t.z >= 3254 && t.z <= 3259 && !tgvInLadderRoom(t);
const tgvUpstairs = (t) => !!t && (t.level ?? 0) === 1 && t.x >= 2499 && t.x <= 2513 && t.z >= 3250 && t.z <= 3261;

async function tgvEnterLadderRoom(bot) {
  if (!Reachability.canReach(TGV_LADDER_TILE, { adjacentOk: true })) {
    await openNearbyDoor(bot, new Tile(2505, 3256, 0), 1);
    await Execution.delayTicks(1);
  }
  await walkNear(TGV_LADDER_TILE, 1, false);
  return tgvInLadderRoom(localTile());
}

// Leaves the Khazard stronghold; its front door only opens from the inside.
async function tgvLeaveStronghold(bot, job) {
  const here = localTile();
  if (tgvUpstairs(here)) {
    await bot.descendUpperFloorIfNeeded(TGV_BOLREN_TILE, true);
    return false;
  }
  if (tgvInYard(here)) {
    await tgvEnterLadderRoom(bot);
    return false;
  }
  if (!tgvInLadderRoom(here))
    return true;
  await walkNear(new Tile(2502, 3251, 0), 1, false);
  const door = findQuestLoc(TGV_FRONT_DOOR);
  if (door) {
    bot.status = "Tree Gnome Village: leaving the Khazard stronghold";
    await interactAny(door, ["Open"]);
    await Execution.delayUntil(() => !tgvInLadderRoom(localTile()), 5000);
  }
  if (tgvInLadderRoom(localTile()))
    questNoteFailure(bot, job.data, "front door", "Tree Gnome Village stronghold front door");
  return false;
}

// Elkoy walks the player through the maze; the last fence is a loose railing.
async function tgvReachVillage(bot, job) {
  const here = localTile();
  if (tgvInVillage(here))
    return true;
  if (!await tgvLeaveStronghold(bot, job))
    return false;
  if (tgvAtRailing(here)) {
    const railing = findQuestLoc(TGV_RAILING);
    if (railing) {
      bot.status = "Tree Gnome Village: squeezing through the loose railing";
      await interactAny(railing, ["Squeeze-through", "Squeeze through"]);
      await Execution.delayUntil(() => tgvInVillage(localTile()), 5000);
    }
    if (tgvInVillage(localTile()))
      return true;
    questNoteFailure(bot, job.data, "railing", "Tree Gnome Village loose railing");
    return false;
  }
  if ((job.data.stepFails?.elkoy ?? 0) >= 3) {
    await bot.safeWalkNear(TGV_BOLREN_TILE, 3, "King Bolren");
    return tgvInVillage(localTile());
  }
  const res = await talkThrough(bot, "Elkoy", TGV_ELKOY_TILE, [/^yes please/i], { label: "Elkoy (maze guide)" });
  if (!res.optionsPicked.some((o) => /^yes please/i.test(o)) && isWithinTile(TGV_ELKOY_TILE, 10))
    questNoteFailure(bot, job.data, "elkoy", "Tree Gnome Village Elkoy");
  return false;
}

async function tgvTalkBolren(bot, job, matchers, label) {
  if (!await tgvReachVillage(bot, job))
    return null;
  return await talkThrough(bot, "King Bolren", TGV_BOLREN_TILE, matchers, { label, maxPages: 60 });
}

async function tgvFireBallista(bot, job) {
  if (!isWithinTile(TGV_BALLISTA.tile, 4)) {
    await bot.safeWalkNear(TGV_BALLISTA.tile, 2, "Gnome Ballista");
    return;
  }
  const ballista = findQuestLoc(TGV_BALLISTA);
  if (!ballista) {
    questNoteFailure(bot, job.data, "ballista", "Tree Gnome Village ballista");
    return;
  }
  bot.status = "Tree Gnome Village: firing the ballista (height 4, x 3, y 5)";
  await interactAny(ballista, ["Fire"]);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 5000);
  // Three menus with identical options, so the answers go by position, not by text.
  const texts = [];
  let answered = 0;
  for (let i = 0; i < 30; i++) {
    if (ChatDialog.canContinue()) {
      texts.push(ChatDialog.texts().join(" "));
      await ChatDialog.continue();
    } else {
      const options = ChatDialog.options();
      const pick = options.find((o) => String(o ?? "").trim() === TGV_COORDINATES[answered]);
      if (pick) {
        await ChatDialog.chooseOption(pick);
        answered++;
      } else if (options.length > 0) {
        break;
      } else if (!ChatDialog.isOpen()) {
        // The shot flies for a few ticks before the result box appears.
        if (answered < TGV_COORDINATES.length || /rubble|missed the target|already been breached|damaged/i.test(texts.join(" ")))
          break;
        await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
        if (!ChatDialog.isOpen())
          break;
        continue;
      }
    }
    await Execution.delayTicks(2);
  }
  const said = texts.join(" ");
  if (/rubble|already been breached/i.test(said)) {
    questSetProgress(job, 5);
  } else if (/until the gnomes have finished/i.test(said)) {
    questSetProgress(job, 3);
  } else {
    questNoteFailure(bot, job.data, "ballista", "Tree Gnome Village ballista");
    job.journalDirty = true;
  }
}

async function tgvLootFirstOrb(bot, job) {
  const here = localTile();
  if (tgvUpstairs(here)) {
    await walkNear(TGV_CHEST_TILE, 1, false);
    const chest = findQuestLoc({ tile: TGV_CHEST_TILE, tolerance: 1, nameRe: /chest/i });
    if (!chest) {
      questNoteFailure(bot, job.data, "chest", "Tree Gnome Village chest");
      return;
    }
    bot.status = "Tree Gnome Village: searching the chest for the orb";
    await interactAny(chest, ["Search", "Open"]);
    await Execution.delayUntil(() => invCountById(TGV_ORB_ID) > 0 || ChatDialog.isOpen(), 3000);
    await advanceQuestDialog(bot, [], { label: "Stronghold chest" });
    if (invCountById(TGV_ORB_ID) > 0)
      questSetProgress(job, 6);
    return;
  }
  if (tgvInYard(here)) {
    await tgvEnterLadderRoom(bot);
    return;
  }
  if (tgvInLadderRoom(here)) {
    await climbTransition(bot, { locNames: ["Ladder"], direction: "up", anchorTile: TGV_LADDER_TILE, targetCheck: (t) => (t?.level ?? 0) === 1, radius: 5, label: "Khazard stronghold ladder" });
    return;
  }
  const stand = new Tile(2509, 3252, 0);
  if (!isWithinTile(stand, 1)) {
    await bot.safeWalkNear(stand, 1, "breached stronghold wall");
    return;
  }
  const wall = findQuestLoc(TGV_WALL);
  if (wall) {
    bot.status = "Tree Gnome Village: climbing over the breached wall";
    await interactAny(wall, ["Climb-over", "Climb over"]);
    await Execution.delayUntil(() => tgvInYard(localTile()) || ChatDialog.isOpen(), 4000);
    await advanceQuestDialog(bot, [], { label: "Breached wall" });
    await Execution.delayUntil(() => tgvInYard(localTile()), 6000);
  }
  if (!tgvInYard(localTile())) {
    questNoteFailure(bot, job.data, "wall", "Tree Gnome Village breached wall");
    job.journalDirty = true;
  }
}

export const TREE_GNOME_VILLAGE_QUEST = {
  aioId: "treegnomevillage",
  name: "Tree Gnome Village",
  allowCrossWwm: false,
  side: "west",

  async step(bot, job) {
    if (await sustainQuestHp(bot, 0.65))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("treegnomevillage");
    if (isQuestComplete(status))
      return "complete";

    if (status === "not_started") {
      job.stage = "start_bolren";
      const res = await tgvTalkBolren(bot, job, [/can i help/i, /glad to help/i], "King Bolren (start)");
      if (res?.talked)
        job.journalDirty = true;
      return "in_progress";
    }

    const hasOrb = invCountById(TGV_ORB_ID) > 0;
    const hasOrbs = invCountById(TGV_ORBS_ID) > 0;
    const banked = (id) => (bot.cachedBankOnly.get(id) ?? 0) > 0;
    const progress = questProgress(job, TGV_JOURNAL_STAGES, hasOrb ? 6 : 1);

    // Stage 8: both orbs won. The orbs in the pack are proof enough on their own.
    if (hasOrbs) {
      job.stage = "return_orbs_bolren";
      const res = await tgvTalkBolren(bot, job, [], "King Bolren (finish)");
      if (res?.talked)
        job.journalDirty = true;
      return "in_progress";
    }

    // An orb left in the bank blocks a second copy, so fetch it.
    const missingOrb = progress === 6 && !hasOrb ? TGV_ORB_ID : progress >= 7 ? TGV_ORBS_ID : 0;
    if (missingOrb && banked(missingOrb)) {
      job.stage = "fetch_banked_orb";
      if (await tgvLeaveStronghold(bot, job))
        await ensureQuestLoadout(bot, { required: [{ id: missingOrb, qty: 1 }], optionalFood: 0, bankTile: BANKS_2004.yanille.tile, keepIds: [missingOrb] });
      return "in_progress";
    }

    if (progress >= 7) {
      job.stage = "fight_warlord";
      if (!job.data.preppedWarlord) {
        const prep = await questPrepCombatAtBank(bot, { bankTile: BANKS_2004.yanille.tile, required: [], optionalFood: 18, minFood: 8, keepIds: [TGV_ORBS_ID], label: "Tree Gnome Village (Warlord)" });
        if (prep === "ready")
          job.data.preppedWarlord = true;
        return "in_progress";
      }
      const fight = await questFightAndLoot(bot, {
        npcNames: ["Khazard warlord"], anchorTile: TGV_WARLORD_TILE, radius: 18,
        lootIds: [TGV_ORBS_ID], minFoodHp: 0.65, retreatHp: 0.30, needs: 8, label: "Khazard warlord (lvl 112)"
      });
      if (fight === "retreat_low_hp")
        job.data.preppedWarlord = false;
      return "in_progress";
    }

    if (hasOrb) {
      job.stage = "return_orb1_bolren";
      const res = await tgvTalkBolren(bot, job, [/find the warlord/i], "King Bolren (first orb)");
      if (res?.optionsPicked.some((o) => /find the warlord/i.test(o)))
        questSetProgress(job, 7);
      else if (res?.talked)
        job.journalDirty = true;
      return "in_progress";
    }

    if (progress >= 5) {
      job.stage = "loot_orb1";
      const inside = [tgvUpstairs, tgvInYard, tgvInLadderRoom].some((f) => f(localTile()));
      // Two level 48 commanders guard the orb.
      if (!inside && !job.data.preppedStronghold) {
        const prep = await questPrepCombatAtBank(bot, { bankTile: BANKS_2004.yanille.tile, required: [], optionalFood: 14, minFood: 6, keepIds: [TGV_ORB_ID], label: "Tree Gnome Village (stronghold)" });
        if (prep === "ready")
          job.data.preppedStronghold = true;
        return "in_progress";
      }
      await tgvLootFirstOrb(bot, job);
      return "in_progress";
    }

    if (progress === 4) {
      job.stage = "fire_ballista";
      await tgvFireBallista(bot, job);
      return "in_progress";
    }

    // Stages 1-2 need the six logs in the pack; at stage 3 they have already been handed over.
    if (progress <= 2 && invCountById(TGV_LOGS_ID) < 6) {
      job.stage = "bank_logs";
      const prep = await ensureQuestLoadout(bot, { required: [{ id: TGV_LOGS_ID, qty: 6 }], optionalFood: 6, bankTile: BANKS_2004.yanille.tile, keepIds: [TGV_LOGS_ID] });
      return prep === "missing_items" ? "abort_missing_items" : "in_progress";
    }
    job.stage = progress === 3 ? "accept_tracker_task" : "deliver_logs_montai";
    const logsBefore = invCountById(TGV_LOGS_ID);
    const res = await talkThrough(bot, "Commander Montai", TGV_MONTAI_TILE, [/gather some wood/i, /try my best/i], { label: "Commander Montai" });
    if (res.optionsPicked.some((o) => /try my best/i.test(o)) || /need the coordinates for a direct hit/i.test(res.texts.join(" ").replace(/[|\s]+/g, " ")))
      questSetProgress(job, 4);
    else if (logsBefore - invCountById(TGV_LOGS_ID) >= 6)
      questSetProgress(job, 3);
    else if (res.optionsPicked.some((o) => /gather some wood/i.test(o)))
      questSetProgress(job, 2);
    else if (res.talked)
      job.journalDirty = true;
    return "in_progress";
  }
};

// ----------------------------------------------------------------------------
// 4. Fight Arena (2 QP, 12,175 Attack XP + 2,175 Thieving XP!)
// ----------------------------------------------------------------------------
const FA_HELMET_ID = 74;
const FA_ARMOUR_ID = 75;
const FA_KEYS_ID = 76;
const FA_BREW_ID = 77;
const FA_BREW_PRICE = 5;

const FA_SERVIL_TILE = new Tile(2565, 3199, 0);
const FA_CHEST_TILE = new Tile(2613, 3189, 0);
const FA_BAR_TILE = new Tile(2566, 3141, 0);
const FA_ARENA_CENTER = new Tile(2594, 3161, 0);
const FA_ARENA_RADIUS = 12; // stops short of the cages at x 2607+, where the bosses wait out of reach
const FA_DRUNK_GUARD = { id: 254, tile: new Tile(2614, 3141, 0) };
const FA_JEREMY_ARENA = { id: 266, tile: new Tile(2602, 3155, 0) };
const FA_HENGRAD = { id: 263, tile: new Tile(2599, 3143, 0) };

// The two doors into the prison: from outside a guard opens them for anyone in Khazard armour.
const FA_WEST_DOOR = { spec: { ids: [81], tile: new Tile(2585, 3141, 0), ops: ["Open"], tolerance: 0, label: "prison west door" }, inside: new Tile(2585, 3141, 0), outside: new Tile(2584, 3141, 0) };
const FA_NORTH_DOOR = { spec: { ids: [81], tile: new Tile(2617, 3171, 0), ops: ["Open"], tolerance: 0, label: "prison north door" }, inside: new Tile(2617, 3171, 0), outside: new Tile(2617, 3172, 0) };
const FA_ARENA_DOOR = { ids: [82], tile: new Tile(2606, 3152, 0), ops: ["Open"], label: "arena door" };
const FA_JEREMY_DOOR = { ids: [80], tile: new Tile(2617, 3167, 0) };

function faZone(t) {
  if (!t || (t.level ?? 0) !== 0)
    return "out";
  const { x, z } = t;
  const inside = (x0, x1, z0, z1) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
  if (inside(2583, 2606, 3153, 3169) || inside(2604, 2605, 3152, 3152) || inside(2584, 2604, 3170, 3170))
    return "arena";
  if (inside(2597, 2601, 3142, 3144))
    return "cell";
  if (inside(2585, 2603, 3139, 3144) || inside(2604, 2619, 3141, 3144) || inside(2606, 2619, 3145, 3151)
    || inside(2616, 2619, 3139, 3140) || inside(2607, 2607, 3152, 3152) || inside(2616, 2617, 3152, 3154) || inside(2614, 2619, 3155, 3171))
    return "prison";
  return "out";
}

// Server stages (quest_arena.constant): 2 armour found, 3 guard wants a brew, 5 keys, 6 ogre let loose,
// 8 ogre dead, 9 jailed, 10 scorpion dead, 11 Bouncer dead, 12 Servils freed, 13 General Khazard killed too.
const FA_JOURNAL_STAGES = [
  [12, /should go and tell lady servil the good news/],
  [12, /wants to kill me himself/],
  [10, /after i'?d defeated the scorpion/],
  [9, /going to have to fight in the arena/],
  [8, /should talk to jeremy in the fight arena/],
  [6, /need to protect jeremy and his father/],
  [5, /now i'?ve got the keys/],
  [3, /really likes khali brew/],
  [2, /luckily i found some khazard armour/],
  [1, /should go to the fight arena and try to find her family/]
];
// Lines that are only spoken right after the server has moved on to that stage.
const FA_DIALOG_STAGES = [
  [12, /pleasure of killing you myself/],
  [9, /take him to the cells|seems to have taken a liking to you/],
  [10, /bring on bouncer/],
  [8, /you saved my life and my son'?s/],
  [5, /take the keysch|take my spare set/],
  [3, /too much khali brew and i'?ll fall asleep/]
];
const FA_BOSSES = { 6: ["Khazard Ogre", 270, "ogre"], 9: ["Khazard Scorpion", 271, "scorpion"], 10: ["Bouncer", 269, "bouncer"] };

const faHas = (id) => invCountById(id) > 0;

function faNoteDialog(job, res) {
  if (!res.talked)
    return;
  const said = res.texts.join(" ").replace(/[|\s]+/g, " ").toLowerCase();
  const seen = FA_DIALOG_STAGES.filter(([, re]) => re.test(said)).map(([stage]) => stage);
  if (seen.length > 0)
    questSetProgress(job, Math.max(...seen));
  job.journalDirty = true;
}

// Talks to one exact NPC: there are several kinds of "Khazard Guard" and two of "Jeremy Servil".
async function faTalk(bot, job, { id, tile }, matchers, label) {
  if (!ChatDialog.isOpen()) {
    if (!isWithinTile(tile, 4))
      await walkNear(tile, 1, false);
    const npc = Npcs.query().where((n) => !!n && n.id === id).withinOf(tile, 10).nearest();
    if (!npc) {
      questNoteFailure(bot, job.data, label, `Fight Arena: could not find ${label}`);
      await Execution.delayTicks(3);
      return;
    }
    bot.status = `Fight Arena: talking to ${label}`;
    await interactAny(npc, ["Talk-to"]);
    await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
  }
  faNoteDialog(job, await advanceQuestDialog(bot, matchers, { label }));
}

async function faEnterPrison(bot, job) {
  await crossQuestObstacle(bot, job, FA_WEST_DOOR.spec, FA_WEST_DOOR.outside, (t) => faZone(t) !== "out");
}

// One step out of the arena or prison; true once outside.
async function faLeave(bot, job, door) {
  const zone = faZone(localTile());
  if (zone === "out")
    return true;
  if (zone === "arena")
    await crossQuestObstacle(bot, job, FA_ARENA_DOOR, new Tile(2605, 3153, 0), (t) => faZone(t) !== "arena");
  else
    await crossQuestObstacle(bot, job, door.spec, door.inside, (t) => faZone(t) === "out");
  return false;
}

async function faPrepare(bot, job, progress = 0) {
  if (!await faLeave(bot, job, FA_WEST_DOOR))
    return "in_progress";
  const needBrewCoins = progress < 5 && !faHas(FA_BREW_ID) && !faHas(FA_KEYS_ID);
  const required = needBrewCoins ? [{ id: 995, qty: FA_BREW_PRICE }] : [];
  // Helmet and body slots stay free for the disguise.
  const prep = await questPrepCombatAtBank(bot, {
    bankTile: BANKS_2004.yanille.tile, required, skipSlots: ["helm", "body"],
    optionalFood: 16, minFood: 12, keepIds: [FA_HELMET_ID, FA_ARMOUR_ID, FA_KEYS_ID, FA_BREW_ID, ...(needBrewCoins ? [995] : [])], safespotQuest: "fightarena", label: "Fight Arena (Bouncer prep)"
  });
  if (prep !== "ready")
    return prep;
  await faBringEscape(bot);
  job.data.prepped = true;
  return "in_progress";
}

// The arena doors stay shut during the fights, so a teleport is the only way out alive when food runs low.
async function faBringEscape(bot) {
  const home = BANKS_2004.yanille.tile;
  if (bot.bestAnyTeleportFor(home, true))
    return;
  const tele = bot.bestAnyTeleportFor(home, false);
  if (!tele || !await bot.openBankReady())
    return;
  if (tele.kind === "spell")
    await bot.withdrawSpellbookTeleportRunes(tele.spell);
  else
    await bot.withdrawLowestChargeJewelry(tele.familyKey, false);
  await bot.closeBankAndSync();
}

// True while wearing both pieces; otherwise fetches or puts on what is missing.
async function faWearDisguise(bot, job) {
  for (const [id, name] of [[FA_HELMET_ID, "Khazard helmet"], [FA_ARMOUR_ID, "Khazard armour"]]) {
    if (!Equipment.contains(name) && faHas(id)) {
      await Equipment.equip(name);
      await Execution.delayTicks(2);
    }
  }
  if (Equipment.contains("Khazard helmet") && Equipment.contains("Khazard armour"))
    return true;
  job.stage = "get_khazard_armour";
  if (!await faLeave(bot, job, FA_NORTH_DOOR))
    return false;
  if (!isWithinTile(FA_CHEST_TILE, 4)) {
    await bot.safeWalkNear(FA_CHEST_TILE, 1, "Khazard armour chest");
    return false;
  }
  while (invFree() < 2 && bot.heldFood()) {
    await bot.heldFood().interact("Eat");
    await Execution.delayTicks(3);
  }
  const open = findQuestLoc({ ids: [76], tile: FA_CHEST_TILE, tolerance: 1 });
  if (!open) {
    const shut = findQuestLoc({ ids: [75], tile: FA_CHEST_TILE, tolerance: 1 });
    if (shut)
      await interactAny(shut, ["Open"]);
    await Execution.delayTicks(2);
    return false;
  }
  await interactAny(open, ["Search"]);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 4000);
  await advanceQuestDialog(bot, [], { label: "Khazard armour chest" });
  if (faHas(FA_ARMOUR_ID) || faHas(FA_HELMET_ID))
    questSetProgress(job, Math.max(job.data.progress ?? 0, 2));
  job.journalDirty = true;
  return false;
}

async function faFreeJeremy(bot, job) {
  if (!isWithinTile(FA_JEREMY_DOOR.tile, 3)) {
    await walkNear(new Tile(2617, 3167, 0), 1, false);
    return;
  }
  const door = findQuestLoc(FA_JEREMY_DOOR);
  if (!door)
    return;
  bot.status = "Fight Arena: unlocking Jeremy's cell";
  await findQuestItem(FA_KEYS_ID).useOn(door);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
  const res = await advanceQuestDialog(bot, [], { label: "Jeremy" });
  // He leads us to the arena by himself; that walk takes a while.
  if (/better hurry/i.test(res.texts.join(" "))) {
    questSetProgress(job, 6);
    await Execution.delayUntil(() => ChatDialog.isOpen() || faZone(localTile()) === "arena", 20000);
  }
}

async function faFightInArena(bot, job, progress) {
  const boss = FA_BOSSES[progress];
  if (boss) {
    const fight = await questSafespotFight(bot, "fightarena", boss[2], {
      npcNames: [boss[0]], npcIds: [boss[1]], anchorTile: FA_ARENA_CENTER, radius: FA_ARENA_RADIUS,
      minFoodHp: 0.65, retreatHp: 0.25, needs: 0, label: `Fight Arena (${boss[0]})`
    });
    if (fight === "retreat_low_hp") {
      // The doors stay shut during the fights, so only a teleport gets us out to restock.
      const tele = bot.bestAnyTeleportFor(BANKS_2004.yanille.tile, true);
      if (tele?.kind === "spell")
        await bot.castSpellbookTeleport(tele.spellKey);
      else if (tele?.kind === "jewelry")
        await bot.rubTeleportJewelry(tele.familyKey, tele.destKey);
      job.data.prepped = false;
    }
    if (fight !== "no_target" || Game.inCombat())
      return;
  }
  // Jeremy moves things along: he has the next beast released, or ends the talk with Khazard.
  await faTalk(bot, job, FA_JEREMY_ARENA, [], "Jeremy in the arena");
}

export const FIGHT_ARENA_QUEST = {
  aioId: "fightarena",
  name: "Fight Arena",
  allowCrossWwm: false,
  side: "west",
  escapeBank: BANKS_2004.yanille.tile,
  isCommitted: (tile) => !!tile && ["arena", "cell"].includes(faZone(tile)),

  async step(bot, job) {
    if (await sustainQuestHp(bot, 0.65))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("fightarena");
    if (isQuestComplete(status))
      return "complete";

    if (status === "not_started") {
      job.stage = "start_servil";
      await talkThrough(bot, "Lady Servil", FA_SERVIL_TILE, [/can i help you/i], { label: "Lady Servil (start)" });
      job.journalDirty = true;
      return "in_progress";
    }

    const zone = faZone(localTile());
    if (ChatDialog.isOpen()) {
      faNoteDialog(job, await advanceQuestDialog(bot, [], { label: "Fight Arena" }));
      return "in_progress";
    }
    const progress = questProgress(job, FA_JOURNAL_STAGES, faHas(FA_KEYS_ID) ? 5 : faHas(FA_BREW_ID) ? 3 : 1);

    if (progress >= 12) {
      job.stage = "finish_servil";
      if (!await faLeave(bot, job, FA_NORTH_DOOR))
        return "in_progress";
      await talkThrough(bot, "Lady Servil", FA_SERVIL_TILE, [], { label: "Lady Servil (finish)" });
      job.journalDirty = true;
      return "in_progress";
    }
    if (zone === "arena") {
      job.stage = "arena_fights";
      await faFightInArena(bot, job, progress);
      return "in_progress";
    }
    if (zone === "cell") {
      job.stage = "talk_hengrad";
      await faTalk(bot, job, FA_HENGRAD, [], "Hengrad");
      await Execution.delayUntil(() => ChatDialog.isOpen() || faZone(localTile()) === "arena", 20000);
      return "in_progress";
    }

    const outOfFood = zone === "out" && bot.foodInPack() < 6 && bot.foodCount() > 6;
    if ((!job.data.prepped && zone === "out") || outOfFood) {
      job.stage = "prep_arena_combat";
      const prep = await faPrepare(bot, job, progress);
      return { missing_items: "abort_missing_items", not_ready: "abort_not_ready" }[prep] ?? "in_progress";
    }

    // Once jailed, the guard at the door sends us straight back into the arena, disguise or not.
    if (progress >= 9) {
      job.stage = "return_to_arena";
      if (zone === "prison")
        await Execution.delayTicks(5); // normally the guards are still walking us to the cell
      if (faZone(localTile()) === "prison")
        await faLeave(bot, job, FA_WEST_DOOR);
      else if (faZone(localTile()) === "out")
        await faEnterPrison(bot, job);
      return "in_progress";
    }

    if (!await faWearDisguise(bot, job))
      return "in_progress";
    if (progress === 3 && !faHas(FA_BREW_ID)) {
      job.stage = "buy_khali_brew";
      if (invCoins() < FA_BREW_PRICE) {
        job.data.prepped = false;
        await faLeave(bot, job, FA_WEST_DOOR);
        return "in_progress";
      }
      if (await faLeave(bot, job, FA_WEST_DOOR))
        await talkThrough(bot, "Khazard barman", FA_BAR_TILE, [/khali brew please/i], { label: "Khazard barman" });
      return "in_progress";
    }
    if (zone === "out") {
      job.stage = "enter_prison";
      await faEnterPrison(bot, job);
    } else if (progress < 5 || (progress === 5 && !faHas(FA_KEYS_ID))) {
      job.stage = "talk_drunk_guard";
      await faTalk(bot, job, FA_DRUNK_GUARD, [], "bored Khazard guard");
    } else if (progress === 5) {
      job.stage = "free_jeremy";
      if (await questFitForFight(bot, { needs: 12 })) // he leads us straight into the arena
        await faFreeJeremy(bot, job);
      else if (await faLeave(bot, job, FA_WEST_DOOR))
        job.data.prepped = false;
    } else {
      job.stage = "enter_arena";
      if (!await questFitForFight(bot, { needs: 12 })) {
        if (await faLeave(bot, job, FA_WEST_DOOR))
          job.data.prepped = false;
        return "in_progress";
      }
      await crossQuestObstacle(bot, job, FA_ARENA_DOOR, new Tile(2607, 3151, 0), (t) => faZone(t) === "arena");
      job.journalDirty = true; // Khazard may have had us jailed on the way in
    }
    return "in_progress";
  },

  async onFinish(bot, job) {
    for (let i = 0; i < 4 && faZone(localTile()) !== "out"; i++)
      await faLeave(bot, job, FA_NORTH_DOOR);
  }
};
