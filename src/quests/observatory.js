// src/quests/observatory.js: Observatory Quest — 2 QP, 22,500 Crafting XP and a gift from the stars
import { ChatDialog, Execution, Npcs, Tile } from "@rs2b0t/api";
import { interactAny, invCountById, isWithinTile, localTile, walkNear } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { questMainModal, advanceQuestDialog, climbTransition, findQuestItem, findQuestLoc, questCloseWindow, questFightAndLoot, questNoteFailure, questPrepCombatAtBank, questProgress, questSetProgress, questTravel, sustainQuestHp, talkThrough, questWalkedTo } from "./helpers.js";

const OB_PLANK_ID = 960;
const OB_BAR_ID = 2349;
const OB_GLASS_ID = 1775;
const OB_KEY_ID = 601;
const OB_MOULD_ID = 602;
const OB_LENS_ID = 603;
const OB_KEEP_IDS = [OB_PLANK_ID, OB_BAR_ID, OB_GLASS_ID, OB_KEY_ID, OB_MOULD_ID, OB_LENS_ID];

const OB_PROFESSOR_TILE = new Tile(2438, 3186, 0);
const OB_LADDER_TILE = new Tile(2444, 3192, 0);
const OB_LANDING_TILE = new Tile(2420, 9459, 0);
const OB_KEY_CHEST_TILE = new Tile(2428, 9418, 0);
const OB_GATE_NORTH = new Tile(2390, 9458, 0);
const OB_GATE_SOUTH = new Tile(2390, 9457, 0);
const OB_SACK_TILE = new Tile(2390, 9454, 0);
const OB_DOME_LADDER_TILE = new Tile(2423, 9440, 0);
const OB_DOME_TILE = new Tile(2440, 3165, 0);
const OB_TELESCOPE_TILE = new Tile(2440, 3159, 0);

// Eight chests stand down there and six hold a poisonous spider, so go by id.
const OB_KEY_CHEST_SHUT = 2197;
const OB_KEY_CHEST_OPEN = 2198;
const OB_GATE_IDS = [2199, 2200];
const OB_SACK = 2212;
const OB_TELESCOPE = 2210;

const OB_JOURNAL_STAGES = [
  [6, /gone ahead to the observatory/],
  [5, /create the lens by using the molten glass/],
  [4, /1 lens mould/],
  [3, /1 molten glass/],
  [2, /1 bronze bar/],
  [1, /3 wooden planks/]
];

const obBelow = (t = localTile()) => !!t && t.z > 9400 && t.z < 9475 && t.x > 2365 && t.x < 2435;
const obInKeep = (t = localTile()) => obBelow(t) && t.x >= 2386 && t.x <= 2392 && t.z >= 9450 && t.z <= 9457;
const obInDome = (t = localTile()) => !!t && t.level === 0 && t.x >= 2430 && t.x <= 2450 && t.z >= 3150 && t.z <= 3170;

async function obGoBelow(bot) {
  if (obBelow())
    return true;
  if (obInDome())
    return await climbTransition(bot, { direction: "down", anchorTile: OB_DOME_TILE, targetCheck: obBelow, label: "observatory ladder" });
  if (!await questTravel(bot, OB_LADDER_TILE, 3, "Observatory reception"))
    return false;
  return await climbTransition(bot, { direction: "down", anchorTile: OB_LADDER_TILE, targetCheck: obBelow, radius: 4, label: "goblin cavern" });
}

async function obPassGate(bot, job, inward) {
  const stand = inward ? OB_GATE_NORTH : OB_GATE_SOUTH;
  if (!isWithinTile(stand, 0)) {
    await walkNear(stand, 0, false);
    if (!questWalkedTo(bot, job.data, stand, 0, "the keep gate"))
      return;
  }
  const gate = findQuestLoc({ ids: OB_GATE_IDS, tile: stand, tolerance: 3 });
  if (!gate)
    return;
  bot.status = "Observatory: passing the keep gate";
  const key = inward ? findQuestItem(OB_KEY_ID) : null;
  if (key)
    await key.useOn(gate);
  else
    await interactAny(gate, ["Open"]);
  if (await Execution.delayUntil(() => obInKeep() === inward, 5000))
    await advanceQuestDialog(bot, [], { label: "Keep gate" });
  else if (questNoteFailure(bot, job.data, "gate", "Observatory: keep gate") % 3 === 0)
    job.data.needKey = true;
}

async function obFetchMould(bot, job) {
  if (!await obGoBelow(bot))
    return;
  if (obInKeep()) {
    if (!isWithinTile(OB_SACK_TILE, 0)) {
      await walkNear(OB_SACK_TILE, 0, false);
      return;
    }
    const sack = findQuestLoc({ ids: [OB_SACK], tile: OB_SACK_TILE, tolerance: 2 });
    if (sack) {
      bot.status = "Observatory: searching the sack";
      await interactAny(sack, ["Search"]);
      await Execution.delayUntil(() => invCountById(OB_MOULD_ID) > 0, 5000);
    }
    return;
  }
  // The gate stays unlocked for good after the first time; the key is only needed until then.
  if ((job.data.needKey ??= true) && invCountById(OB_KEY_ID) === 0) {
    if (!isWithinTile(OB_KEY_CHEST_TILE, 1)) {
      bot.status = "Observatory: walking to the key chest";
      await walkNear(OB_KEY_CHEST_TILE, 0, false);
      return;
    }
    const open = findQuestLoc({ ids: [OB_KEY_CHEST_OPEN], tile: OB_KEY_CHEST_TILE, tolerance: 3 });
    const shut = open ? null : findQuestLoc({ ids: [OB_KEY_CHEST_SHUT], tile: OB_KEY_CHEST_TILE, tolerance: 3 });
    if (shut) {
      await interactAny(shut, ["Open"]);
      await Execution.delayUntil(() => !!findQuestLoc({ ids: [OB_KEY_CHEST_OPEN] }), 5000);
    } else if (open) {
      await interactAny(open, ["Search"]);
      await Execution.delayUntil(() => ChatDialog.isOpen() || invCountById(OB_KEY_ID) > 0, 5000);
      await advanceQuestDialog(bot, [], { label: "Key chest" });
      if (!await Execution.delayUntil(() => invCountById(OB_KEY_ID) > 0, 1500) && questNoteFailure(bot, job.data, "key", "Observatory: key chest") >= 3)
        job.data.needKey = false; // no second key: it must be in the bank, or the gate is open
    }
    return;
  }
  if (!isWithinTile(OB_GATE_NORTH, 6)) {
    bot.status = "Observatory: walking to the keep";
    await walkNear(OB_GATE_NORTH, 2, false);
    return;
  }
  // The guard turns on us as soon as the gate moves and would block the narrow way out.
  if (Npcs.query().name("Goblin guard").within(9).nearest()) {
    await questFightAndLoot(bot, { npcNames: ["Goblin guard"], anchorTile: OB_GATE_NORTH, radius: 9, minFoodHp: 0.55, needs: 4, label: "Goblin guard" });
    return;
  }
  await obPassGate(bot, job, true);
}

async function obTelescope(bot, job) {
  if (!obInDome()) {
    if (!await obGoBelow(bot))
      return;
    await climbTransition(bot, { direction: "up", anchorTile: OB_DOME_LADDER_TILE, targetCheck: obInDome, radius: 3, label: "Observatory dome" });
    return;
  }
  if (!isWithinTile(OB_TELESCOPE_TILE, 2)) {
    await walkNear(OB_TELESCOPE_TILE, 1, false);
    return;
  }
  const telescope = findQuestLoc({ ids: [OB_TELESCOPE] });
  if (!telescope)
    return;
  bot.status = "Observatory: looking through the telescope";
  await interactAny(telescope, ["Use"]);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 8000);
  await advanceQuestDialog(bot, [], { label: "Observatory professor" });
  // The stars fill the screen; the professor only goes on once they are closed.
  if (await Execution.delayUntil(() => questMainModal() !== -1, 4000)) {
    questCloseWindow(bot);
    await Execution.delayUntil(() => ChatDialog.isOpen(), 5000);
  }
  await advanceQuestDialog(bot, [/i can see a constellation/i], { label: "Observatory professor" });
  job.journalDirty = true;
}

export const OBSERVATORY_QUEST = {
  aioId: "observatory",
  name: "Observatory Quest",
  allowCrossWwm: false,
  side: "west",
  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("observatory");
    if (isQuestComplete(status))
      return "complete";
    const started = status !== "not_started";
    const progress = started ? questProgress(job, OB_JOURNAL_STAGES) : 0;
    const held = (id) => invCountById(id);

    if (progress === 6) {
      job.stage = "telescope";
      await obTelescope(bot, job);
      return "in_progress";
    }

    // What the professor still has to get from us.
    const need = [];
    if (progress <= 1)
      need.push({ id: OB_PLANK_ID, qty: 3 });
    if (progress <= 2)
      need.push({ id: OB_BAR_ID, qty: 1 });
    if (progress <= 3 || (progress === 5 && !held(OB_LENS_ID)))
      need.push({ id: OB_GLASS_ID, qty: 1 });
    for (const id of [OB_MOULD_ID, OB_LENS_ID, OB_KEY_ID]) {
      if ((bot.cachedBankOnly.get(id) ?? 0) > 0 && !held(id))
        need.push({ id, qty: 1 });
    }
    if (!obBelow() && (need.some((r) => held(r.id) < r.qty) || !job.data.packed)) {
      job.stage = "pack";
      const prep = await questPrepCombatAtBank(bot, { required: need, optionalFood: 10, minFood: (progress < 5 || (!held(OB_MOULD_ID) && !held(OB_LENS_ID))) ? 4 : 0, keepIds: OB_KEEP_IDS, label: "Observatory Quest" });
      if (prep === "missing_items")
        return "abort_missing_items";
      job.data.packed = prep === "ready";
      return "in_progress";
    }

    if ((progress === 4 || progress === 5) && !held(OB_MOULD_ID) && !held(OB_LENS_ID)) {
      job.stage = "fetch_mould";
      await obFetchMould(bot, job);
      return "in_progress";
    }
    if (progress === 5 && !held(OB_LENS_ID) && held(OB_GLASS_ID)) {
      job.stage = "make_lens";
      await findQuestItem(OB_GLASS_ID)?.useOn(findQuestItem(OB_MOULD_ID));
      await Execution.delayUntil(() => held(OB_LENS_ID) > 0, 4000);
      await advanceQuestDialog(bot, [], { label: "Lens" });
      return "in_progress";
    }
    if (obInKeep()) {
      job.stage = "leave_keep";
      await obPassGate(bot, job, false);
      return "in_progress";
    }
    if (obBelow()) {
      job.stage = "leave_cavern";
      await climbTransition(bot, { direction: "up", anchorTile: OB_LANDING_TILE, targetCheck: (t) => !obBelow(t), radius: 3, label: "cavern ladder" });
      return "in_progress";
    }

    job.stage = started ? `hand_over_${progress}` : "start_professor";
    if (!await questTravel(bot, OB_PROFESSOR_TILE, 6, "Observatory professor"))
      return "in_progress";
    const res = await talkThrough(bot, "Observatory professor", OB_PROFESSOR_TILE, [/look through that telescope/i, /sounds interesting/i], { label: "Observatory professor", radius: 6 });
    if (!started && res.optionsPicked.length > 1)
      questSetProgress(job, 1);
    else if (res.talked)
      job.journalDirty = true;
    await Execution.delayTicks(2);
    return "in_progress";
  }
};
