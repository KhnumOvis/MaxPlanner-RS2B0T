// src/quests/tribaltotem.js: Tribal Totem — 1 QP, 17,750 Thieving XP, 5 swordfish
import { ChatDialog, Execution, Reachability, Tile } from "@rs2b0t/api";
import { interactAny, invCountById, isWithinTile, localTile, walkNear } from "../core/abiHelpers.js";
import { COINS_ID } from "../data/items.js";
import { isQuestComplete } from "../data/quests.js";
import { questMainModal, questComponentText, advanceQuestDialog, ensureQuestLoadout, findQuestLoc, questCloseWindow, questNoteFailure, questPressButton, questProgress, questSetProgress, questTravel, sustainQuestHp, talkThrough, useItemOnQuestLoc } from "./helpers.js";

const TT_LABEL_ID = 1858;
const TT_TOTEM_ID = 1857;
const TT_KEEP_IDS = [TT_LABEL_ID, TT_TOTEM_ID, COINS_ID];
const TT_COINS = 130; // four boat trips and a bit

const TT_KANGAI_TILE = new Tile(2791, 3182, 0);
const TT_DEPOT_TILE = new Tile(2649, 3271, 0);
const TT_RPDT_TILE = new Tile(2645, 3273, 0);
const TT_CROMPERTY_TILE = new Tile(2682, 3325, 0);
const TT_DOOR_TILE = new Tile(2635, 3323, 0);
const TT_STAIRS_TILE = new Tile(2631, 3325, 0);
const TT_CHEST_TILE = new Tile(2638, 3323, 1);

const TT_MANSION_CRATE = 2707; // carries Handelmort's address label
const TT_BLOCK_CRATE = 2708; // Cromperty's teleport block
const TT_COMBO_DOOR = 2705;
const TT_STAIRS = 2711;
const TT_CHEST_SHUT = 2709;
const TT_CHEST_OPEN = 2710;

// The lock window: four letters, each with a button below (back) and above (on). Component = root + 1 + number.
const TT_LOCK_WINDOW = 716;
const TT_LETTERS = [43, 44, 45, 46].map((n) => TT_LOCK_WINDOW + 1 + n);
const TT_BACK = [47, 49, 51, 53].map((n) => TT_LOCK_WINDOW + 1 + n);
const TT_ON = [48, 50, 52, 54].map((n) => TT_LOCK_WINDOW + 1 + n);
const TT_CONFIRM = TT_LOCK_WINDOW + 1 + 57;
const TT_WORD = "KURT"; // Lord Francis Kurt Handelmort's middle name, from the Ardougne guide book

const TT_JOURNAL_STAGES = [
  [4, /teleported myself inside/],
  [3, /get wizard cromperty to teleport me/],
  [2, /deliver the crate now/],
  [1, /i need to get into lord handelmort/]
];

// Everything behind the porch door. The only way in is Cromperty's teleport.
function ttInMansion() {
  const t = localTile();
  return !!t && t.x >= 2627 && t.x <= 2643 && t.z >= (t.level === 1 ? 3318 : 3320) && t.z <= 3325 && !(t.level === 0 && t.z < 3322 && (t.x === 2629 || t.x === 2630 || (t.x >= 2634 && t.x <= 2636) || t.x >= 2640));
}

const ttLetter = (i) => String(questComponentText(TT_LETTERS[i]) ?? "").trim().toUpperCase().charAt(0);

async function ttSolveLock(bot, job) {
  if (questMainModal() !== TT_LOCK_WINDOW) {
    if (!isWithinTile(TT_DOOR_TILE, 1)) {
      await walkNear(TT_DOOR_TILE, 0, false);
      return;
    }
    bot.status = "Tribal Totem: opening the security door";
    const door = findQuestLoc({ ids: [TT_COMBO_DOOR] });
    if (door)
      await interactAny(door, ["Open"]);
    if (!await Execution.delayUntil(() => questMainModal() === TT_LOCK_WINDOW, 5000)) {
      // A previously unlocked door can open directly. A timeout alone proves nothing.
      if (Reachability.canReach(TT_STAIRS_TILE, { adjacentOk: true }))
        job.data.lockOpen = true;
      else
        questNoteFailure(bot, job.data, "lock", "Tribal Totem: security door");
      return;
    }
  }
  bot.status = "Tribal Totem: setting the combination";
  for (let i = 0; i < 4; i++) {
    for (let clicks = 0; clicks < 27 && ttLetter(i) !== TT_WORD[i]; clicks++) {
      const now = ttLetter(i);
      if (!/^[A-Z]$/.test(now))
        return;
      const steps = (TT_WORD.charCodeAt(i) - now.charCodeAt(0) + 26) % 26;
      if (questMainModal() !== TT_LOCK_WINDOW || !questPressButton((steps <= 13 ? TT_ON : TT_BACK)[i], bot))
        return;
      if (!await Execution.delayUntil(() => ttLetter(i) !== now, 3000))
        return;
    }
  }
  if (questMainModal() !== TT_LOCK_WINDOW || TT_LETTERS.map((_, i) => ttLetter(i)).join("") !== TT_WORD
      || !questPressButton(TT_CONFIRM, bot)
      || !await Execution.delayUntil(() => questMainModal() === -1, 4000)) {
    questNoteFailure(bot, job.data, "lock_confirm", "Tribal Totem: lock confirmation");
    return;
  }
  await Execution.delayTicks(1);
  job.data.lockOpen = true;
  job.journalDirty = true;
}

async function ttTakeTotem(bot, job) {
  const upstairs = () => localTile()?.level === 1;
  if (!upstairs()) {
    if (!isWithinTile(TT_STAIRS_TILE, 1)) {
      bot.status = "Tribal Totem: walking to the stairs";
      if (!await walkNear(TT_STAIRS_TILE, 1, false) && questNoteFailure(bot, job.data, "stairs", "Tribal Totem: stairs") % 3 === 0)
        job.data.lockOpen = false; // the lock was not open after all
      return;
    }
    const stairs = findQuestLoc({ ids: [TT_STAIRS] });
    if (!stairs)
      return;
    // Climbing without having found the trap drops us into the sewers.
    if (!job.data.trapFound) {
      bot.status = "Tribal Totem: checking the stairs for traps";
      await interactAny(stairs, ["Investigate"]);
      await Execution.delayUntil(() => ChatDialog.isOpen(), 8000);
      job.data.trapFound = /trap in these stairs/i.test((await advanceQuestDialog(bot, [], { label: "Stairs" })).texts.join(" "));
      return;
    }
    bot.status = "Tribal Totem: climbing the stairs";
    await interactAny(stairs, ["Climb-up"]);
    await Execution.delayUntil(upstairs, 8000);
    return;
  }
  if (!isWithinTile(TT_CHEST_TILE, 2))
    await walkNear(TT_CHEST_TILE, 1, false);
  const open = findQuestLoc({ ids: [TT_CHEST_OPEN] });
  if (!open) {
    const shut = findQuestLoc({ ids: [TT_CHEST_SHUT] });
    if (shut)
      await interactAny(shut, ["Open"]);
    await Execution.delayUntil(() => !!findQuestLoc({ ids: [TT_CHEST_OPEN] }), 5000);
    return;
  }
  bot.status = "Tribal Totem: searching the chest";
  await interactAny(open, ["Search"]);
  await Execution.delayUntil(() => ChatDialog.isOpen() || invCountById(TT_TOTEM_ID) > 0, 5000);
  await advanceQuestDialog(bot, [], { label: "Chest" });
  await Execution.delayUntil(() => invCountById(TT_TOTEM_ID) > 0, 1500);
}

export const TRIBAL_TOTEM_QUEST = {
  aioId: "tribaltotem",
  name: "Tribal Totem",
  allowCrossWwm: true,
  side: "both",
  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("tribaltotem");
    if (isQuestComplete(status))
      return "complete";
    const started = status !== "not_started";
    const progress = started ? questProgress(job, TT_JOURNAL_STAGES) : 0;
    const held = (id) => invCountById(id) > 0;

    if (questMainModal() !== -1 && questMainModal() !== TT_LOCK_WINDOW)
      questCloseWindow(bot);

    const banked = (bot.cachedBankOnly.get(TT_TOTEM_ID) ?? 0) > 0; // the chest gives no second one
    if (!job.data.packed && !held(TT_TOTEM_ID) && !ttInMansion() && (banked || !isWithinTile(TT_KANGAI_TILE, 60))) {
      job.stage = "pack";
      const required = [{ id: COINS_ID, qty: progress <= 0 ? TT_COINS : 70 }];
      if (banked)
        required.push({ id: TT_TOTEM_ID, qty: 1 });
      const prep = await ensureQuestLoadout(bot, { required, optionalFood: 5, keepIds: TT_KEEP_IDS });
      if (prep === "missing_items")
        return "abort_missing_items";
      job.data.packed = prep === "ready";
      return "in_progress";
    }

    if (!started || held(TT_TOTEM_ID)) {
      job.stage = started ? "return_totem" : "start_kangai";
      if (!await questTravel(bot, TT_KANGAI_TILE, 8, "Kangai Mau"))
        return "in_progress";
      const res = await talkThrough(bot, "Kangai Mau", TT_KANGAI_TILE, [/^ok, i will get it back/i, /in search of adventure/i, /tell me of this mission/i], { label: "Kangai Mau" });
      if (!started && res.optionsPicked.some((o) => /get it back/i.test(o)))
        questSetProgress(job, 1);
      else if (res.talked)
        job.journalDirty = true;
      return "in_progress";
    }

    if (progress <= 1) {
      job.stage = held(TT_LABEL_ID) ? "swap_label" : "peel_label";
      if (!await questTravel(bot, TT_DEPOT_TILE, 3, "RPDT depot"))
        return "in_progress";
      if (held(TT_LABEL_ID)) {
        if (await useItemOnQuestLoc(bot, TT_LABEL_ID, (l) => l.id === TT_BLOCK_CRATE, TT_DEPOT_TILE, { label: "crate" })) {
          await advanceQuestDialog(bot, [], { label: "Crate" });
          await Execution.delayTicks(2);
          job.journalDirty = true;
          if (!held(TT_LABEL_ID))
            questSetProgress(job, 2);
        }
        return "in_progress";
      }
      const crate = findQuestLoc({ ids: [TT_MANSION_CRATE] });
      if (crate) {
        bot.status = "Tribal Totem: peeling the address label off";
        await interactAny(crate, ["Investigate"]);
        await Execution.delayUntil(() => ChatDialog.isOpen(), 5000);
        await advanceQuestDialog(bot, [], { label: "Crate" });
        await Execution.delayUntil(() => held(TT_LABEL_ID), 2000);
      }
      return "in_progress";
    }

    if (progress === 2) {
      job.stage = "talk_rpdt";
      if (!await questTravel(bot, TT_RPDT_TILE, 5, "RPDT employee"))
        return "in_progress";
      const res = await talkThrough(bot, "RPDT employee", TT_RPDT_TILE, [/when are you going to deliver/i], { label: "RPDT employee" });
      if (res.optionsPicked.length > 0)
        questSetProgress(job, 3);
      else if (res.talked)
        job.journalDirty = true;
      return "in_progress";
    }

    if (!ttInMansion()) {
      job.stage = "teleport_mansion";
      if (!await questTravel(bot, TT_CROMPERTY_TILE, 6, "Wizard Cromperty"))
        return "in_progress";
      await talkThrough(bot, "Wizard Cromperty", TT_CROMPERTY_TILE, [/what have you invented/i, /can i be teleported/i, /teleport me!/i], { label: "Wizard Cromperty" });
      if (await Execution.delayUntil(ttInMansion, 6000))
        questSetProgress(job, 4);
      return "in_progress";
    }

    const lockOpen = job.data.lockOpen ?? /worked out the combination/i.test(job.journalText ?? "");
    if (localTile()?.level !== 1 && !lockOpen) {
      job.stage = "combination_lock";
      await ttSolveLock(bot, job);
      return "in_progress";
    }
    job.stage = "take_totem";
    await ttTakeTotem(bot, job);
    return "in_progress";
  }
};
