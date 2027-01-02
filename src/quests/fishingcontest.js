// src/quests/fishingcontest.js: Fishing Contest — 1 QP, 24,370 Fishing XP, and the dwarves' tunnel under White Wolf Mountain
import { ChatDialog, Execution, Locs, Npcs, Tile } from "@rs2b0t/api";
import { interactAny, invCoins, invCountById, isWithinTile, localTile, mountainSideOfTile, walkNear } from "../core/abiHelpers.js";
import { COINS_ID } from "../data/items.js";
import { isQuestComplete } from "../data/quests.js";
import { advanceQuestDialog, ensureQuestLoadout, findQuestItem, findQuestLoc, questNoteFailure, questProgress, questSetProgress, questTravel, sustainQuestHp, talkThrough, questWalkedTo } from "./helpers.js";

const FG_WORM_ID = 25;
const FG_TROPHY_ID = 26;
const FG_PASS_ID = 27;
const FG_ROD_ID = 307;
const FG_SARDINE_ID = 327;
const FG_CARP_ID = 338;
const FG_SPADE_ID = 952;
const FG_GARLIC_ID = 1550;
const FG_KEEP_IDS = [FG_WORM_ID, FG_TROPHY_ID, FG_PASS_ID, FG_ROD_ID, FG_CARP_ID, FG_SPADE_ID, FG_GARLIC_ID, COINS_ID];
const FG_WORMS = 4; // three bites win, one to spare

const FG_DWARF = { west: new Tile(2820, 3486, 0), east: new Tile(2876, 3482, 0) };
const FG_VINES_TILE = new Tile(2632, 3497, 0);
const FG_VINE_IDS = [58, 2989, 2990, 2991, 2992, 2993, 2994];
const FG_GATE_OUT = new Tile(2643, 3442, 0);
const FG_GATE_IN = new Tile(2642, 3442, 0);
const FG_GATE_ID = 47; // the other half (48) has Bonzo ask questions on the way out
const FG_BONZO_TILE = new Tile(2640, 3440, 0);
const FG_PIPE_TILE = new Tile(2638, 3446, 0);
const FG_PIPE_ID = 41;
const FG_PIPE_SPOT_TILE = new Tile(2638, 3444, 0);
const FG_PIPE_SPOT_ID = 234; // the only spot with giant carp

const FG_JOURNAL_STAGES = [
  [4, /i easily won the contest/],
  [3, /next to the pipes/],
  [2, /next to the willow tree/],
  [1, /fishing contest pass/]
];

const FG_DWARF_OPTIONS = [/just wondering what was down/i, /^why not/i, /if you were my friend/i, /let'?s be friends/i, /how am i meant to do that/i, /alright at fishing/i, /need another competition pass/i];

function fcInGround() {
  const t = localTile();
  return !!t && t.level === 0 && t.x >= 2628 && t.x <= 2642 && t.z >= 3413 && t.z <= 3446;
}

// Through the gate of the competition ground. True when we are on the wanted side.
async function fcGate(bot, job, inward) {
  if (fcInGround() === inward)
    return true;
  if (inward ? !await questTravel(bot, FG_GATE_OUT, 1, "Hemenster gate") : !isWithinTile(FG_GATE_IN, 1)) {
    if (!inward)
      await walkNear(FG_GATE_IN, 0, false);
    return false;
  }
  bot.status = "Fishing Contest: passing the gate";
  const gate = findQuestLoc({ ids: [FG_GATE_ID] });
  if (gate) {
    await interactAny(gate, ["Open"]);
    await Execution.delayUntil(() => fcInGround() === inward || ChatDialog.isOpen(), 6000);
    await advanceQuestDialog(bot, [/compete again another day/i], { label: "Hemenster gate" });
    await Execution.delayUntil(() => fcInGround() === inward, 4000);
  }
  if (fcInGround() !== inward)
    questNoteFailure(bot, job.data, "gate", "Fishing Contest: Hemenster gate");
  return fcInGround() === inward;
}

async function fcTalkDwarf(bot, job, started) {
  if (!await fcGate(bot, job, false))
    return;
  const tile = FG_DWARF[mountainSideOfTile(localTile())] ?? FG_DWARF.west;
  if (!await questTravel(bot, tile, 4, "Mountain Dwarf"))
    return;
  const res = await talkThrough(bot, "Mountain Dwarf", tile, FG_DWARF_OPTIONS, { label: "Mountain Dwarf", radius: 4 });
  if (!started && res.optionsPicked.some((o) => /alright at fishing/i.test(o)))
    questSetProgress(job, 1);
  else if (res.talked)
    job.journalDirty = true;
}

async function fcDigWorms(bot, job) {
  if (!await questTravel(bot, FG_VINES_TILE, 6, "red vines"))
    return;
  const before = invCountById(FG_WORM_ID);
  // Not every vine in the patch can be reached from where we stand, so skip the ones that gave nothing.
  const bad = job.data.badVines ??= [];
  const key = (l) => `${l.tile().x},${l.tile().z}`;
  const vine = Locs.query().where((l) => FG_VINE_IDS.includes(l.id) && !bad.includes(key(l))).withinOf(FG_VINES_TILE, 7).nearest();
  if (!vine) {
    job.data.badVines = [];
    return;
  }
  bot.status = "Fishing Contest: digging for red vine worms";
  await interactAny(vine, ["Check"]);
  if (!await Execution.delayUntil(() => invCountById(FG_WORM_ID) > before, 5000))
    bad.push(key(vine));
}

async function fcTalkBonzo(bot) {
  return await talkThrough(bot, "Bonzo", FG_BONZO_TILE, [/enter the competition/i], { label: "Bonzo" });
}

async function fcStashGarlic(bot, job) {
  if (!isWithinTile(FG_PIPE_TILE, 0)) {
    await walkNear(FG_PIPE_TILE, 0, false);
    if (!questWalkedTo(bot, job.data, FG_PIPE_TILE, 0, "the garlic pipe"))
      return;
  }
  const garlic = findQuestItem(FG_GARLIC_ID);
  const pipe = findQuestLoc({ ids: [FG_PIPE_ID], tile: FG_PIPE_TILE, tolerance: 0 });
  if (!garlic || !pipe)
    return;
  bot.status = "Fishing Contest: hiding garlic in the pipe";
  await garlic.useOn(pipe);
  if (await Execution.delayUntil(() => invCountById(FG_GARLIC_ID) === 0, 6000)) {
    job.data.stashed = true;
    await Execution.delayUntil(() => ChatDialog.isOpen(), 2500);
    await advanceQuestDialog(bot, [], { label: "Pipe" });
    job.journalDirty = true;
  } else {
    questNoteFailure(bot, job.data, "pipe", "Fishing Contest: wall pipe");
  }
}

async function fcFish(bot, job) {
  if (!isWithinTile(FG_PIPE_SPOT_TILE, 3)) {
    await walkNear(FG_PIPE_SPOT_TILE, 1, false);
    return;
  }
  const spot = Npcs.query().where((n) => n.id === FG_PIPE_SPOT_ID).within(10).nearest();
  if (!spot)
    return;
  const before = invCountById(FG_CARP_ID);
  const done = () => invCountById(FG_CARP_ID) > before || invCountById(FG_TROPHY_ID) > 0;
  bot.status = "Fishing Contest: fishing by the pipes";
  await spot.interact("Fish");
  await Execution.delayUntil(() => done() || ChatDialog.isOpen(), 9000);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 1200); // after the third fish Bonzo calls time
  await advanceQuestDialog(bot, [], { label: "Bonzo" });
  if (invCountById(FG_TROPHY_ID) > 0)
    questSetProgress(job, 4);
}

export const FISHING_CONTEST_QUEST = {
  aioId: "fishingcontest",
  name: "Fishing Contest",
  allowCrossWwm: true, // there is a dwarf on either side of the mountain; the way to Hemenster goes by boat
  startsAnywhere: true,
  side: "both",
  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("fishingcontest");
    if (isQuestComplete(status))
      return "complete";
    const started = status !== "not_started";
    const progress = started ? questProgress(job, FG_JOURNAL_STAGES, invCountById(FG_TROPHY_ID) > 0 ? 4 : 1) : 0;
    const held = (id) => invCountById(id) > 0;
    const banked = (id) => (bot.cachedBankOnly.get(id) ?? 0) > 0;

    if (progress >= 4) {
      job.stage = held(FG_TROPHY_ID) ? "bring_trophy" : "spare_trophy";
      if (held(FG_TROPHY_ID)) {
        await fcTalkDwarf(bot, job, true);
        return "in_progress";
      }
      if (!fcInGround() && (banked(FG_TROPHY_ID) || (!held(FG_PASS_ID) && banked(FG_PASS_ID)))) {
        await ensureQuestLoadout(bot, { required: [{ id: banked(FG_TROPHY_ID) ? FG_TROPHY_ID : FG_PASS_ID, qty: 1 }], keepIds: FG_KEEP_IDS });
        return "in_progress";
      }
      if (!fcInGround() && !held(FG_PASS_ID))
        await fcTalkDwarf(bot, job, true);
      else if (await fcGate(bot, job, true))
        await fcTalkBonzo(bot);
      return "in_progress";
    }

    // Everything needed at the contest. Once hidden, the garlic stays in the pipe for good.
    const needGarlic = progress <= 2 && !held(FG_GARLIC_ID) && !job.data.stashed && !(progress === 1 && job.data.tryWithoutGarlic);
    const lacking = !held(FG_ROD_ID) || (!held(FG_SPADE_ID) && invCountById(FG_WORM_ID) < 3) || needGarlic || (progress <= 1 && invCoins() < 5);
    if (lacking && fcInGround()) {
      job.stage = "leave_ground";
      await fcGate(bot, job, false);
      return "in_progress";
    }
    if (lacking || (!job.data.packed && !fcInGround())) {
      job.stage = "pack";
      const required = [{ id: FG_ROD_ID, qty: 1 }, { id: FG_SPADE_ID, qty: 1 }];
      if (progress <= 1)
        required.push({ id: COINS_ID, qty: mountainSideOfTile(localTile()) === "west" ? 10 : 80 });
      if (needGarlic || banked(FG_GARLIC_ID))
        required.push({ id: FG_GARLIC_ID, qty: 1 });
      if (banked(FG_PASS_ID))
        required.push({ id: FG_PASS_ID, qty: 1 });
      const prep = await ensureQuestLoadout(bot, { required, optionalFood: 8, keepIds: FG_KEEP_IDS });
      if (prep === "missing_items") {
        // The garlic may be in the pipe already, from before a restart; Bonzo's places show it.
        const onlyGarlic = required.every((r) => r.id === FG_GARLIC_ID || invCountById(r.id) >= r.qty);
        if (progress === 1 && onlyGarlic && !job.data.tryWithoutGarlic) {
          job.data.tryWithoutGarlic = true;
          return "in_progress";
        }
        return "abort_missing_items";
      }
      job.data.packed = prep === "ready";
      return "in_progress";
    }

    if (!fcInGround() && (!started || !held(FG_PASS_ID))) {
      job.stage = started ? "new_pass" : "start_dwarf";
      await fcTalkDwarf(bot, job, started);
      return "in_progress";
    }

    if (invCountById(FG_WORM_ID) < (fcInGround() ? 1 : FG_WORMS)) {
      job.stage = "dig_worms";
      if (await fcGate(bot, job, false))
        await fcDigWorms(bot, job);
      return "in_progress";
    }

    if (!await fcGate(bot, job, true)) {
      job.stage = "enter_ground";
      return "in_progress";
    }
    if (progress <= 2 && held(FG_GARLIC_ID)) {
      job.stage = "hide_garlic";
      await fcStashGarlic(bot, job);
      return "in_progress";
    }
    if (progress === 2) {
      // By the willow with nothing to move the stranger: hand in what we have, or leave and fetch garlic.
      job.stage = "reseat";
      job.data.tryWithoutGarlic = false;
      if (held(FG_SARDINE_ID))
        await fcTalkBonzo(bot);
      else if (!job.data.stashed)
        await fcGate(bot, job, false);
      job.data.stashed = false;
      job.journalDirty = true;
      return "in_progress";
    }
    if (progress === 1) {
      job.stage = "pay_bonzo";
      const text = (await fcTalkBonzo(bot)).texts.join(" ");
      if (/now beside the pipes/i.test(text))
        questSetProgress(job, 3);
      else
        job.journalDirty = true;
      return "in_progress";
    }
    job.stage = "fish_carp";
    await fcFish(bot, job);
    return "in_progress";
  }
};
