// src/quests/priestperil.js: Native Priest in Peril — driven by the server's own quest stages
import { ChatDialog, Execution, Tile } from "@rs2b0t/api";
import { interactAny, invCountById, isWithinTile, localTile, safeDepositAllExcept, safeWithdrawById, walkNear } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { advanceQuestDialog, climbTransition, ensureQuestLoadout, findQuestItem, findQuestLoc, questClearFailure, questFightAndLoot, questNoteFailure, questPrepCombatAtBank, questProgress, questSetProgress, sustainQuestHp, talkThrough, useItemOnQuestLoc } from "./helpers.js";
import { questSafespotFight } from "./safespot.js";

const PP_BUCKET_ID = 1925;
const PP_ESSENCE_ID = 1436;
const PP_GOLDEN_KEY_ID = 2944;
const PP_IRON_KEY_ID = 2945;
const PP_MURKY_WATER_ID = 2953;
const PP_BLESSED_WATER_ID = 2954;
const PP_ALL_QUEST_IDS = [PP_BUCKET_ID, PP_ESSENCE_ID, PP_GOLDEN_KEY_ID, PP_IRON_KEY_ID, PP_MURKY_WATER_ID, PP_BLESSED_WATER_ID];
const PP_KEY_MONK_IDS = [1046]; // level 30; the level 17 and 22 monks never drop the golden key
const PP_ESSENCE_LOAD = 27;

const PP_KING_ROALD_TILE = new Tile(3222, 3476, 0);
const PP_TEMPLE_DOOR_TILE = new Tile(3408, 3488, 0);
const PP_TRAPDOOR_TOP = new Tile(3405, 3507, 0);
const PP_TRAPDOOR_BOT = new Tile(3405, 9906, 0);
const PP_GUARDIAN_TILE = new Tile(3405, 9901, 0);
const PP_MONK_GROUND_TILE = new Tile(3412, 3488, 0);
const PP_STAIRS_F0 = new Tile(3415, 3492, 0);
const PP_LADDER_F1 = new Tile(3410, 3485, 1);
const PP_CELL_OUTSIDE_TILE = new Tile(3415, 3489, 2);
const PP_DREZEL_CELL_TILE = new Tile(3417, 3489, 2);
const PP_COFFIN_TILE = new Tile(3413, 3487, 2);
const PP_WELL_TILE = new Tile(3423, 9890, 0);
const PP_DREZEL_BASEMENT_TILE = new Tile(3439, 9896, 0);

const PP_CELL_DOOR = Object.freeze({ ids: [3463], tile: new Tile(3415, 3489, 2), tolerance: 1, nameRe: /^cell door$/i });
const PP_COFFIN_ID = 3480;
// Gate 1 (stairs -> monuments) opens from "find Drezel's key" on; gate 2 (monuments -> Drezel)
// once he is free. Neither takes a key.
const PP_GATE_1 = Object.freeze({ ids: [3444], tile: new Tile(3405, 9895, 0), tolerance: 1, nameRe: /^gate$/i });
const PP_GATE_2 = Object.freeze({ ids: [3445], tile: new Tile(3431, 9897, 0), tolerance: 1, nameRe: /^gate$/i });
const PP_MONUMENTS = [
  { id: 3493, tile: new Tile(3416, 9890, 0) },
  { id: 3494, tile: new Tile(3423, 9895, 0) },
  { id: 3495, tile: new Tile(3428, 9890, 0) },
  { id: 3496, tile: new Tile(3423, 9884, 0) },
  { id: 3497, tile: new Tile(3427, 9894, 0) },
  { id: 3498, tile: new Tile(3427, 9885, 0) },
  { id: 3499, tile: new Tile(3418, 9894, 0) }
];

const ppIsInBasement = (t) => !!t && t.z >= 9850 && t.z <= 9930 && t.x >= 3390 && t.x <= 3460;
const ppIsInTemple = (t) => !!t && t.z >= 3480 && t.z <= 3500 && t.x >= 3409 && t.x <= 3426;
const ppIsInCell = (t) => !!t && (t.level ?? 0) === 2 && t.x >= 3416 && t.x <= 3420 && t.z >= 3483 && t.z <= 3494;
const ppIsBeforeGate1 = (t) => ppIsInBasement(t) && t.x <= 3412 && t.z >= 9895;
export const ppIsPastGate2 = (t) => ppIsInBasement(t) && t.x >= 3432;

// Server quest stages (priestperil.constant): 1 started, 2 kill the dog, 3 dog dead, 4 sent back to the
// temple, 5 find the cell key, 6 cell unlocked, 7 coffin doused, 8 meet downstairs, 10 bring essence.
// The journal repeats every finished step, so only the line that is unique to each stage counts.
const PP_JOURNAL_STAGES = [
  [10, /need to bring drezel/],
  [8, /should head downstairs to the monument/],
  [7, /should speak to drezel again/],
  [6, /still have to do something about that vampire/],
  [5, /need to find the key to his cell/],
  [4, /must return to the temple/],
  [3, /should tell king roald/],
  [2, /has asked me to kill it/],
  [1, /should head there and investigate/]
];

function ppProgress(job) {
  // Held quest items show how far the quest must have got if the journal cannot be read.
  const held = (...ids) => ids.some((id) => invCountById(id) > 0);
  const floor = held(PP_IRON_KEY_ID, PP_MURKY_WATER_ID, PP_BLESSED_WATER_ID) ? 5 : held(PP_GOLDEN_KEY_ID) ? 4 : 1;
  return questProgress(job, PP_JOURNAL_STAGES, floor);
}

function ppResolveStage(bot, job) {
  const status = bot.liveQuestStatusByAioId("priestperil");
  if (isQuestComplete(status))
    return "complete";
  if (status === "not_started")
    return "talk_roald_start";

  const has = (id) => invCountById(id) > 0;
  const banked = (id) => (bot.cachedBankOnly.get(id) ?? 0) > 0;
  const progress = ppProgress(job);

  if (progress >= 10)
    return has(PP_ESSENCE_ID) ? "deliver_essence_drezel" : "withdraw_essence";
  if (progress >= 8)
    return "meet_drezel_mausoleum";
  if (progress === 7)
    return "talk_drezel_post_coffin";

  const hasWater = has(PP_MURKY_WATER_ID) || has(PP_BLESSED_WATER_ID);
  if (progress === 6) {
    if (has(PP_BLESSED_WATER_ID))
      return "pour_blessed_coffin";
    if (has(PP_MURKY_WATER_ID))
      return "bless_water_drezel";
    if (banked(PP_BLESSED_WATER_ID) || banked(PP_MURKY_WATER_ID))
      return "fetch_quest_bank_items";
    return has(PP_BUCKET_ID) ? "fill_well_bucket" : "fetch_bucket";
  }
  if (progress === 5) {
    if (has(PP_IRON_KEY_ID)) {
      if (hasWater)
        return "unlock_drezel";
      return has(PP_BUCKET_ID) ? "fill_well_bucket" : "fetch_bucket";
    }
    if (banked(PP_IRON_KEY_ID))
      return "fetch_quest_bank_items";
    if (has(PP_GOLDEN_KEY_ID))
      return has(PP_BUCKET_ID) || hasWater ? "basement_swap_key_and_well" : "fetch_bucket";
    return banked(PP_GOLDEN_KEY_ID) ? "fetch_quest_bank_items" : "kill_monk_for_key";
  }
  if (progress === 4)
    return "talk_drezel_cell";
  if (progress === 3)
    return "report_roald_post_dog";
  if (progress === 2)
    return "kill_guardian";
  return "knock_temple_door";
}

// Opens a door/gate that moves the player through, then waits for `passed`.
async function ppPassDoor(bot, job, door, standTile, passed, label) {
  if (passed(localTile()))
    return true;
  if (!isWithinTile(standTile, 1)) {
    bot.status = `Priest in Peril: walking to ${label}`;
    await walkNear(standTile, 1, false);
    if (passed(localTile()))
      return true;
  }
  const loc = findQuestLoc(door);
  if (loc) {
    bot.status = `Priest in Peril: opening ${label}`;
    await interactAny(loc, ["Open"]);
    await Execution.delayUntil(() => passed(localTile()), 5000);
  }
  if (passed(localTile())) {
    questClearFailure(job.data, label);
    await Execution.delayTicks(1);
    return true;
  }
  questNoteFailure(bot, job.data, label, `Priest in Peril ${label}`);
  job.journalDirty = true;
  return false;
}

async function ppEnterCell(bot, job) {
  return await ppPassDoor(bot, job, PP_CELL_DOOR, PP_CELL_OUTSIDE_TILE, ppIsInCell, "Drezel's cell door");
}

async function ppLeaveCell(bot, job) {
  if (!ppIsInCell(localTile()))
    return true;
  return await ppPassDoor(bot, job, PP_CELL_DOOR, new Tile(3416, 3489, 2), (t) => !ppIsInCell(t), "Drezel's cell door (out)");
}

async function ppPassGate1(bot, job) {
  const passed = await ppPassDoor(bot, job, PP_GATE_1, new Tile(3405, 9895, 0), (t) => ppIsInBasement(t) && !ppIsBeforeGate1(t), "basement gate");
  // "This door is locked shut." means Drezel has not been spoken to through his cell door yet.
  if (!passed && ppProgress(job) === 5 && (job.data.stepFails?.["basement gate"] ?? 0) >= 4) {
    questClearFailure(job.data, "basement gate");
    bot.log("Priest in Peril: basement gate is locked — talking to Drezel first");
    questSetProgress(job, 4);
  }
  return passed;
}

export async function ppEnsureSurface(bot, job) {
  const here = localTile();
  if (ppIsInBasement(here)) {
    if (ppIsPastGate2(here)) {
      await ppPassDoor(bot, job, PP_GATE_2, new Tile(3432, 9897, 0), (t) => !ppIsPastGate2(t), "mausoleum gate (out)");
      return false;
    }
    if (!ppIsBeforeGate1(here)) {
      await ppPassDoor(bot, job, PP_GATE_1, new Tile(3405, 9894, 0), (t) => !ppIsInBasement(t) || ppIsBeforeGate1(t), "basement gate (out)");
      return false;
    }
    return await climbTransition(bot, {
      locNames: ["Ladder"],
      direction: "up",
      anchorTile: PP_TRAPDOOR_BOT,
      targetCheck: (t) => !!t && !ppIsInBasement(t),
      radius: 10,
      label: "Paterdomus basement ladder up"
    });
  }
  if (!await ppLeaveCell(bot, job))
    return false;
  if ((here?.level ?? 0) > 0)
    return await bot.descendUpperFloorIfNeeded(PP_TEMPLE_DOOR_TILE, true);
  return true;
}

async function ppEnsureBasement(bot, job) {
  const here = localTile();
  if (ppIsInBasement(here))
    return true;
  if (!await ppLeaveCell(bot, job))
    return false;
  if ((here?.level ?? 0) > 0) {
    await bot.descendUpperFloorIfNeeded(PP_TRAPDOOR_TOP, true);
    return false;
  }
  return await climbTransition(bot, {
    locNames: ["Trapdoor", "Ladder"],
    direction: "down",
    anchorTile: PP_TRAPDOOR_TOP,
    targetCheck: (t) => ppIsInBasement(t),
    radius: 8,
    label: "Paterdomus temple trapdoor"
  });
}

function ppFindTempleDoor() {
  return findQuestLoc({ ids: [3489, 3490], tile: PP_TEMPLE_DOOR_TILE, tolerance: 2, nameRe: /^large door$/i });
}

async function ppKnockTempleDoor(bot, job) {
  if (!isWithinTile(PP_TEMPLE_DOOR_TILE, 5)) {
    bot.status = "Priest in Peril: walking to Paterdomus Temple door";
    await bot.safeWalkNear(PP_TEMPLE_DOOR_TILE, 2, "Paterdomus Temple door");
    return;
  }
  const door = ppFindTempleDoor();
  if (!door) {
    questNoteFailure(bot, job.data, "temple door", "Priest in Peril temple door");
    return;
  }
  bot.status = "Priest in Peril: knocking at Large door";
  if (!await interactAny(door, ["Knock-at", "Knock at", "Knock"]))
    return;
  await Execution.delayUntil(() => ChatDialog.isOpen(), 4500);
  const res = await advanceQuestDialog(bot, [/roald sent me/i, /^sure/i], { label: "Temple door (Knock-at)" });
  job.journalDirty = true;
  if (res.optionsPicked.some((o) => /^sure/i.test(o)) || /kill the horrible dog/i.test(res.texts.join(" ")))
    questSetProgress(job, 2);
  else if (/i killed that dog/i.test(res.texts.join(" ")))
    questSetProgress(job, 3);
  else if (res.talked && res.optionsPicked.length === 0 && /who are you/i.test(res.texts.join(" ")))
    questSetProgress(job, 4); // the "Roald sent me" option is gone once the King has been told
}

async function ppEnterTemple(bot, job) {
  if (ppIsInTemple(localTile()))
    return true;
  if (!isWithinTile(PP_TEMPLE_DOOR_TILE, 6)) {
    bot.status = "Priest in Peril: walking to Paterdomus Temple";
    await bot.safeWalkNear(PP_TEMPLE_DOOR_TILE, 2, "Paterdomus Temple");
    return false;
  }
  const door = ppFindTempleDoor();
  if (door) {
    bot.status = "Priest in Peril: opening Large door";
    await interactAny(door, ["Open"]);
    await Execution.delayUntil(() => ppIsInTemple(localTile()), 4000);
  }
  if (ppIsInTemple(localTile())) {
    questClearFailure(job.data, "temple door");
    return true;
  }
  questNoteFailure(bot, job.data, "temple door", "Priest in Peril temple door");
  job.journalDirty = true;
  return false;
}

async function ppEnsureTempleTopFloor(bot, job) {
  const here = localTile();
  if (here && (here.level ?? 0) === 2 && ppIsInTemple(here))
    return true;
  if (ppIsInBasement(here)) {
    await ppEnsureSurface(bot, job);
    return false;
  }
  if (here && (here.level ?? 0) === 1) {
    return await climbTransition(bot, {
      locNames: ["Ladder"],
      direction: "up",
      anchorTile: PP_LADDER_F1,
      targetCheck: (t) => !!t && (t.level ?? 0) === 2,
      radius: 10,
      label: "Temple floor 1 -> 2 ladder"
    });
  }
  if (!await ppEnterTemple(bot, job))
    return false;
  await climbTransition(bot, {
    locNames: ["Staircase", "Stairs"],
    direction: "up",
    anchorTile: PP_STAIRS_F0,
    targetCheck: (t) => !!t && (t.level ?? 0) === 1,
    radius: 10,
    label: "Temple ground -> floor 1 stairs"
  });
  return false; // still one ladder to go
}

const PP_ABORTS = { missing_items: "abort_missing_items", not_ready: "abort_not_ready" };

// Food and gear for the monks. Returns "ready", "in_progress", "missing_items" or "not_ready".
async function ppPrepCombat(bot, job, label) {
  if (job.data.preppedCombat)
    return "ready";
  if (!await ppEnsureSurface(bot, job))
    return "in_progress";
  const haveWater = invCountById(PP_MURKY_WATER_ID) + invCountById(PP_BLESSED_WATER_ID) > 0;
  const prep = await questPrepCombatAtBank(bot, {
    bankTile: BANKS_2004.varrockEast.tile,
    required: haveWater ? [] : [{ id: PP_BUCKET_ID, qty: 1 }],
    optionalFood: 14,
    minFood: 6,
    keepIds: PP_ALL_QUEST_IDS,
    safespotQuest: "priestperil",
    label
  });
  if (prep === "ready")
    Object.assign(job.data, { preppedCombat: true, retreating: false });
  return prep === "ready" ? "in_progress" : prep;
}

async function ppWithdrawEssence(bot, job) {
  if (!await ppEnsureSurface(bot, job))
    return "in_progress";
  const bank = BANKS_2004.varrockEast.tile;
  if (!isWithinTile(bank, 6)) {
    bot.status = "Priest in Peril: walking to Varrock East bank for essence";
    await bot.safeWalkNear(bank, 2, "Varrock East bank");
    return "in_progress";
  }
  if (!await bot.openBankReady()) {
    await Execution.delayTicks(3);
    return "in_progress";
  }
  // Empty the pack so one load carries as much unnoted essence as possible.
  await safeDepositAllExcept([]);
  const need = Math.min(PP_ESSENCE_LOAD, Math.max(1, job.data.essenceNeeded ?? 50));
  await safeWithdrawById(PP_ESSENCE_ID, need);
  await bot.closeBankAndSync();
  if (invCountById(PP_ESSENCE_ID) > 0) {
    job.data.essenceEmpty = 0;
    return "in_progress";
  }
  job.data.essenceEmpty = (job.data.essenceEmpty ?? 0) + 1;
  return job.data.essenceEmpty >= 2 ? "abort_missing_items" : "in_progress";
}

export async function ppReachMausoleumDrezel(bot, job) {
  if (!await ppEnsureBasement(bot, job))
    return false;
  if (ppIsPastGate2(localTile()))
    return true;
  if (!await ppPassGate1(bot, job))
    return false;
  return await ppPassDoor(bot, job, PP_GATE_2, new Tile(3431, 9897, 0), ppIsPastGate2, "mausoleum gate");
}

export const PRIEST_IN_PERIL_QUEST = {
  aioId: "priestperil",
  name: "Priest in Peril",
  allowCrossWwm: false,
  side: "east",
  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";

    const stage = ppResolveStage(bot, job);
    job.stage = stage;
    if (stage === "complete")
      return "complete";

    if (stage === "talk_roald_start") {
      if (!await ppEnsureSurface(bot, job))
        return "in_progress";
      const res = await talkThrough(bot, "King Roald", PP_KING_ROALD_TILE, [
        /looking for a quest/i,
        /^sure/i,
        /i'?ll.*check/i,
        /^yes\b/i
      ], { label: "King Roald" });
      if (res.talked)
        job.journalDirty = true;
      return "in_progress";
    }

    if (stage === "knock_temple_door") {
      if (await ppEnsureSurface(bot, job))
        await ppKnockTempleDoor(bot, job);
      return "in_progress";
    }

    if (stage === "kill_guardian") {
      const prep = await ppPrepCombat(bot, job, "Priest in Peril combat prep");
      if (prep !== "ready")
        return PP_ABORTS[prep] ?? "in_progress";
      if (!await ppEnsureBasement(bot, job))
        return "in_progress";

      const fight = await questFightAndLoot(bot, {
        npcNames: ["Temple guardian"],
        anchorTile: PP_GUARDIAN_TILE,
        radius: 14,
        minFoodHp: 0.55,
        retreatHp: 0.25,
        needs: 6, label: "Temple guardian"
      });
      if (fight === "retreat_low_hp") {
        job.data.preppedCombat = false;
        await ppEnsureSurface(bot, job);
      } else if (fight === "no_target") {
        // The journal decides whether the dog counted; the miss count only covers a broken journal.
        job.journalDirty = true;
        job.data.guardianMisses = (job.data.guardianMisses ?? 0) + 1;
        if (job.data.guardianMisses >= 25) {
          job.data.guardianMisses = 0;
          questSetProgress(job, 3);
        }
        await Execution.delayTicks(2);
      } else {
        job.data.guardianMisses = 0;
      }
      return "in_progress";
    }

    if (stage === "report_roald_post_dog") {
      if (!await ppEnsureSurface(bot, job))
        return "in_progress";
      const res = await talkThrough(bot, "King Roald", PP_KING_ROALD_TILE, [/^yes\b/i], { label: "King Roald (report dog)", fallbackFirstOption: true, maxPages: 60 });
      if (/you did what|get back there|beheaded/i.test(res.texts.join(" ")))
        questSetProgress(job, 4);
      else if (res.talked)
        job.journalDirty = true;
      return "in_progress";
    }

    // Drezel has to be spoken to *through the cell door*; only that unlocks the basement gate.
    if (stage === "talk_drezel_cell") {
      const equipped = invCountById(PP_GOLDEN_KEY_ID) + invCountById(PP_IRON_KEY_ID) > 0 || ppIsInTemple(localTile());
      if (!equipped) {
        const prep = await ppPrepCombat(bot, job, "Priest in Peril (temple)");
        if (prep !== "ready")
          return PP_ABORTS[prep] ?? "in_progress";
      }
      if (!await ppEnsureTempleTopFloor(bot, job))
        return "in_progress";
      if (!isWithinTile(PP_CELL_OUTSIDE_TILE, 1)) {
        bot.status = "Priest in Peril: walking to Drezel's cell";
        await walkNear(PP_CELL_OUTSIDE_TILE, 1, false);
      }
      const door = findQuestLoc(PP_CELL_DOOR);
      if (!door) {
        questNoteFailure(bot, job.data, "cell door", "Priest in Peril cell door");
        return "in_progress";
      }
      bot.status = "Priest in Peril: talking to Drezel through the cell door";
      if (!ChatDialog.isOpen()) {
        await interactAny(door, ["Talk-through", "Talk through"]);
        await Execution.delayUntil(() => ChatDialog.isOpen() || ppIsInCell(localTile()), 5000);
        // Once he is free this option just walks through the door.
        if (ppIsInCell(localTile())) {
          questSetProgress(job, 6);
          return "in_progress";
        }
      }
      const res = await advanceQuestDialog(bot, [/tell me anyway/i, /^yes\b/i], { label: "Drezel (cell door)", maxPages: 100 });
      if (res.optionsPicked.some((o) => /^yes\b/i.test(o)) || /any luck in finding the key/i.test(res.texts.join(" ")))
        questSetProgress(job, 5);
      else if (res.talked)
        job.journalDirty = true;
      else
        questNoteFailure(bot, job.data, "cell door", "Priest in Peril cell door");
      return "in_progress";
    }

    if (stage === "fetch_bucket" || stage === "fetch_quest_bank_items") {
      if (!await ppEnsureSurface(bot, job))
        return "in_progress";
      const req = [];
      let water = invCountById(PP_MURKY_WATER_ID) + invCountById(PP_BLESSED_WATER_ID) > 0;
      for (const qid of [PP_BLESSED_WATER_ID, PP_MURKY_WATER_ID, PP_IRON_KEY_ID, PP_GOLDEN_KEY_ID]) {
        if ((bot.cachedBankOnly.get(qid) ?? 0) > 0 && invCountById(qid) === 0) {
          req.push({ id: qid, qty: 1 });
          water = water || qid === PP_BLESSED_WATER_ID || qid === PP_MURKY_WATER_ID;
        }
      }
      if (!water)
        req.push({ id: PP_BUCKET_ID, qty: 1 });
      const prep = await ensureQuestLoadout(bot, {
        required: req,
        optionalFood: 10,
        bankTile: BANKS_2004.varrockEast.tile,
        keepIds: PP_ALL_QUEST_IDS
      });
      return PP_ABORTS[prep] ?? "in_progress";
    }

    if (stage === "kill_monk_for_key") {
      if (job.data.retreating || !ppIsInTemple(localTile())) {
        const prep = await ppPrepCombat(bot, job, "Priest in Peril (Monk of Zamorak)");
        if (prep !== "ready")
          return PP_ABORTS[prep] ?? "in_progress";
      }
      if (!await ppEnsureSurface(bot, job))
        return "in_progress";
      if (!await ppEnterTemple(bot, job))
        return "in_progress";
      const fight = await questSafespotFight(bot, "priestperil", "monk", {
        npcNames: ["Monk of Zamorak"],
        npcIds: PP_KEY_MONK_IDS,
        anchorTile: PP_MONK_GROUND_TILE,
        radius: 12,
        lootIds: [PP_GOLDEN_KEY_ID],
        lootNameRe: /golden key/i,
        minFoodHp: 0.55,
        retreatHp: 0.25,
        needs: 6, label: "Monk of Zamorak (level 30)"
      });
      if (fight === "retreat_low_hp") {
        Object.assign(job.data, { preppedCombat: false, retreating: true });
        await bot.safeWalkNear(BANKS_2004.varrockEast.tile, 2, "Varrock East bank");
      }
      return "in_progress";
    }

    if (stage === "basement_swap_key_and_well" || stage === "fill_well_bucket") {
      if (!await ppEnsureBasement(bot, job))
        return "in_progress";
      if (!await ppPassGate1(bot, job))
        return "in_progress";
      if (stage === "basement_swap_key_and_well") {
        // Which monument holds the iron key is random per player; a wrong one just does nothing.
        // Never use "Take-from": it damages the player.
        const tried = job.data.monumentsTried ?? (job.data.monumentsTried = {});
        const next = PP_MONUMENTS.find((m) => !tried[m.id]);
        if (!next) {
          questNoteFailure(bot, job.data, "monuments", "Priest in Peril: no monument took the golden key");
          job.data.monumentsTried = {};
          job.journalDirty = true;
          return "in_progress";
        }
        await walkNear(next.tile, 2, false);
        const mon = findQuestLoc({ ids: [next.id], tile: next.tile, tolerance: 1 })
          ?? findQuestLoc({ tile: next.tile, tolerance: 1, nameRe: /^monument$/i });
        const gKey = findQuestItem(PP_GOLDEN_KEY_ID, /golden key/i);
        if (!mon || !gKey) {
          if (questNoteFailure(bot, job.data, `monument ${next.id}`, `Priest in Peril monument ${next.id}`) >= 3)
            tried[next.id] = true;
          return "in_progress";
        }
        bot.status = `Priest in Peril: trying the Golden key on monument ${Object.keys(tried).length + 1}/${PP_MONUMENTS.length}`;
        await gKey.useOn(mon);
        await Execution.delayUntil(() => invCountById(PP_IRON_KEY_ID) > 0 || ChatDialog.isOpen(), 3500);
        if (ChatDialog.isOpen())
          await advanceQuestDialog(bot, [], { label: "Monument" });
        if (invCountById(PP_IRON_KEY_ID) === 0)
          tried[next.id] = true;
        return "in_progress";
      }
      await useItemOnQuestLoc(
        bot,
        PP_BUCKET_ID,
        (l) => l && /^well$/i.test(String(l.name ?? "").trim()),
        PP_WELL_TILE,
        { label: "Temple Well", expectOutId: PP_MURKY_WATER_ID, radius: 4, searchRadius: 8 }
      );
      return "in_progress";
    }

    if (stage === "unlock_drezel") {
      if (!await ppEnsureTempleTopFloor(bot, job))
        return "in_progress";
      await useItemOnQuestLoc(
        bot,
        PP_IRON_KEY_ID,
        (l) => l && (l.id === PP_CELL_DOOR.ids[0] || PP_CELL_DOOR.nameRe.test(String(l.name ?? "").trim())),
        PP_CELL_OUTSIDE_TILE,
        { label: "Drezel's cell door", radius: 2, searchRadius: 4 }
      );
      await Execution.delayTicks(1);
      const res = await advanceQuestDialog(bot, [], { label: "Drezel's cell door" });
      if (invCountById(PP_IRON_KEY_ID) === 0)
        questSetProgress(job, 6);
      else if (/trying to lock me back in/i.test(res.texts.join(" ")))
        questSetProgress(job, 6);
      return "in_progress";
    }

    if (stage === "bless_water_drezel" || stage === "talk_drezel_post_coffin") {
      if (!await ppEnsureTempleTopFloor(bot, job))
        return "in_progress";
      // The cell door swings shut behind the player, so step inside before talking.
      if (!await ppEnterCell(bot, job))
        return "in_progress";
      const res = await talkThrough(bot, "Drezel", PP_DREZEL_CELL_TILE, [], { label: "Drezel (cell)", noDoorOpen: true, maxPages: 60 });
      if (stage === "talk_drezel_post_coffin" && /meet you down|i am free at last/i.test(res.texts.join(" ")))
        questSetProgress(job, 8);
      else if (res.talked)
        job.journalDirty = true;
      return "in_progress";
    }

    if (stage === "pour_blessed_coffin") {
      if (!await ppEnsureTempleTopFloor(bot, job))
        return "in_progress";
      if (!await ppLeaveCell(bot, job))
        return "in_progress";
      await useItemOnQuestLoc(
        bot,
        PP_BLESSED_WATER_ID,
        (l) => l && (l.id === PP_COFFIN_ID || /^coffin$/i.test(String(l.name ?? "").trim())),
        PP_COFFIN_TILE,
        { label: "Vampire Coffin", radius: 3, searchRadius: 6 }
      );
      if (invCountById(PP_BLESSED_WATER_ID) === 0)
        questSetProgress(job, 7);
      return "in_progress";
    }

    if (stage === "withdraw_essence")
      return await ppWithdrawEssence(bot, job);

    if (stage === "meet_drezel_mausoleum" || stage === "deliver_essence_drezel") {
      if (!await ppReachMausoleumDrezel(bot, job))
        return "in_progress";
      const before = invCountById(PP_ESSENCE_ID);
      const res = await talkThrough(bot, "Drezel", PP_DREZEL_BASEMENT_TILE, [], { label: "Drezel (mausoleum)", maxPages: 60 });
      if (!res.talked)
        return "in_progress";
      await Execution.delayTicks(2);
      const text = res.texts.join(" ");
      const given = before - invCountById(PP_ESSENCE_ID);
      if (given > 0)
        job.data.essenceNeeded = Math.max(1, (job.data.essenceNeeded ?? 50) - given);
      const left = text.match(/i need (\d+) more/i);
      if (left)
        job.data.essenceNeeded = Math.max(1, Number(left[1]));
      if (given > 0 || left || /around fifty|fifty rune essence/i.test(text))
        questSetProgress(job, 10);
      else
        job.journalDirty = true;
      return "in_progress";
    }

    return "in_progress";
  },

  async onFinish(bot, job, completed) {
    // One more talk after the reward scroll lets the player through the holy barrier into Morytania.
    if (completed && ppIsPastGate2(localTile())) {
      let unlocked = false;
      for (let i = 0; i < 4 && !unlocked; i++) {
        if (ChatDialog.isOpen())
          await advanceQuestDialog(bot, [], { label: "Drezel (reward)" });
        await Execution.delayTicks(3);
        const res = await talkThrough(bot, "Drezel", PP_DREZEL_BASEMENT_TILE, [], { label: "Drezel (holy barrier)", maxPages: 60 });
        unlocked = /pass through that barrier|wolfbane|werewolf trading post/i.test(res.texts.join(" "))
          && !/washed up on the banks/i.test(res.texts.join(" "));
      }
      bot.log(unlocked
        ? "Priest in Peril: Drezel has opened the holy barrier into Morytania"
        : "Priest in Peril: could not confirm the holy barrier talk — speak to Drezel once more by hand");
    }
    for (let i = 0; i < 8; i++) {
      if (await ppEnsureSurface(bot, job))
        break;
    }
  }
};
