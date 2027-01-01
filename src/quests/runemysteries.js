// src/quests/runemysteries.js: Phase 1: Native Rune Mysteries
import { Tile } from "@rs2b0t/api";
import { invCountById, invFree, isWithinTile, localTile, safeDepositAllExcept } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { climbTransition, ensureQuestLoadout, openNearbyDoor, questProgress, questSetProgress, talkThrough } from "./helpers.js";

const RM_AIR_TALISMAN_ID = 1438;
const RM_RESEARCH_PACKAGE_ID = 290;
const RM_RESEARCH_NOTES_ID = 291;
const RM_ALL_ITEM_IDS = [RM_AIR_TALISMAN_ID, RM_RESEARCH_PACKAGE_ID, RM_RESEARCH_NOTES_ID];

const RM_LUMBRIDGE_SOUTH_STAIRS = new Tile(3205, 3209, 0);
const RM_DUKE_HORACIO_TILE = new Tile(3210, 3220, 1);
const RM_WIZARDS_TOWER_LADDER_TOP = new Tile(3104, 3162, 0);
const RM_WIZARDS_TOWER_LADDER_BOT = new Tile(3104, 9576, 0);
const RM_SEDRIDOR_TILE = new Tile(3104, 9571, 0);
const RM_AUBURY_TILE = new Tile(3253, 3402, 0);

const rmIsInWizardBasement = (tile) => !!tile && tile.z >= 9500 && tile.z <= 9650 && tile.x >= 3085 && tile.x <= 3130;

// Server quest stages (quest_runemysteries.constant): 1 talisman to deliver, 2 talisman given,
// 3 package to deliver, 4 Aubury is reading it, 5 notes to deliver.
const RM_JOURNAL_STAGES = [
  [5, /i should take the notes to sedridor/],
  [4, /i should speak to aubury again/],
  [3, /i should take this research package to aubury/],
  [2, /i should talk to the head wizard again/],
  [1, /i need to find the head wizard/]
];

const rmHeld = (id) => invCountById(id) > 0;

function rmProgress(bot, job) {
  const owned = (id) => rmHeld(id) || (bot.cachedBankOnly.get(id) ?? 0) > 0;
  const floor = owned(RM_RESEARCH_NOTES_ID) ? 5 : owned(RM_RESEARCH_PACKAGE_ID) ? 3 : 1;
  return questProgress(job, RM_JOURNAL_STAGES, floor);
}

function rmResolveStage(bot, job) {
  const status = bot.liveQuestStatusByAioId("runemysteries");
  if (isQuestComplete(status))
    return "complete";
  if (status === "not_started")
    return "talk_duke_start";

  // Each quest item is delivered, fetched from the bank, or asked for again when it is lost.
  const banked = (id) => (bot.cachedBankOnly.get(id) ?? 0) > 0;
  const progress = rmProgress(bot, job);
  if (progress >= 5) {
    if (rmHeld(RM_RESEARCH_NOTES_ID))
      return "deliver_notes_sedridor";
    return banked(RM_RESEARCH_NOTES_ID) ? "fetch_notes_bank" : "talk_aubury_notes";
  }
  if (progress === 4)
    return "talk_aubury_notes";
  if (progress === 3) {
    if (rmHeld(RM_RESEARCH_PACKAGE_ID))
      return "deliver_package_aubury";
    return banked(RM_RESEARCH_PACKAGE_ID) ? "fetch_package_bank" : "reclaim_package_sedridor";
  }
  if (progress === 2)
    return "reclaim_package_sedridor";
  if (rmHeld(RM_AIR_TALISMAN_ID))
    return "deliver_talisman_sedridor";
  return banked(RM_AIR_TALISMAN_ID) ? "fetch_talisman_bank" : "talk_duke_start";
}

async function rmFetchFromBank(bot, job, itemId) {
  if (!await rmEnsureOutOfBasement(bot))
    return;
  const bankTile = bot.resolveNearestBank(true)?.tile ?? BANKS_2004.draynor.tile;
  const res = await ensureQuestLoadout(bot, { required: [{ id: itemId, qty: 1 }], bankTile, keepIds: RM_ALL_ITEM_IDS });
  if (res === "missing_items")
    job.journalDirty = true;
}

// The quest givers hand items over without checking for space, so a full pack would lose them.
async function rmEnsureFreeSlot(bot) {
  if (invFree() > 0)
    return true;
  if (!await rmEnsureOutOfBasement(bot))
    return false;
  const bankTile = bot.resolveNearestBank(true)?.tile ?? BANKS_2004.draynor.tile;
  if (!isWithinTile(bankTile, 6)) {
    bot.status = "Rune Mysteries: banking to free a slot";
    await bot.safeWalkNear(bankTile, 2, "nearest bank");
    return false;
  }
  if (await bot.openBankReady()) {
    await safeDepositAllExcept(["Air talisman", "Research package", "Notes"]);
    await bot.closeBankAndSync();
  }
  return false;
}

async function rmEnsureOutOfBasement(bot) {
  const here = localTile();
  if (!rmIsInWizardBasement(here))
    return true;
  if (!isWithinTile(RM_WIZARDS_TOWER_LADDER_BOT, 8)) {
    await openNearbyDoor(bot, RM_SEDRIDOR_TILE, 6);
    await bot.safeWalkNear(RM_WIZARDS_TOWER_LADDER_BOT, 2, "Wizards' Tower basement ladder");
    return false;
  }
  return await climbTransition(bot, {
    locNames: ["Ladder"],
    direction: "up",
    anchorTile: RM_WIZARDS_TOWER_LADDER_BOT,
    targetCheck: (t) => !!t && !rmIsInWizardBasement(t),
    radius: 8,
    label: "Wizards' Tower basement ladder up"
  });
}

async function rmEnsureInBasement(bot) {
  const here = localTile();
  if (rmIsInWizardBasement(here))
    return true;
  if ((here?.level ?? 0) > 0) {
    await bot.descendUpperFloorIfNeeded(RM_WIZARDS_TOWER_LADDER_TOP, true);
    return false;
  }
  return await climbTransition(bot, {
    locNames: ["Ladder"],
    direction: "down",
    anchorTile: RM_WIZARDS_TOWER_LADDER_TOP,
    targetCheck: (t) => rmIsInWizardBasement(t),
    radius: 8,
    label: "Wizards' Tower basement ladder down"
  });
}

async function rmEnsureOnLumbridgeFirstFloor(bot) {
  const here = localTile();
  if (here && (here.level ?? 0) === 1 && isWithinTile(RM_DUKE_HORACIO_TILE, 14))
    return true;
  if (rmIsInWizardBasement(here)) {
    await rmEnsureOutOfBasement(bot);
    return false;
  }
  if (here && (here.level ?? 0) === 0 && isWithinTile(RM_LUMBRIDGE_SOUTH_STAIRS, 10)) {
    return await climbTransition(bot, {
      locNames: ["Staircase", "Stairs"],
      direction: "up",
      anchorTile: RM_LUMBRIDGE_SOUTH_STAIRS,
      targetCheck: (t) => !!t && (t.level ?? 0) === 1,
      radius: 8,
      label: "Lumbridge Castle staircase"
    });
  }
  bot.status = "Rune Mysteries: walking to Lumbridge Castle";
  await bot.safeWalkNear(RM_LUMBRIDGE_SOUTH_STAIRS, 3, "Lumbridge Castle stairs");
  return false;
}

export const RUNE_MYSTERIES_QUEST = {
  aioId: "runemysteries",
  name: "Rune Mysteries",
  allowCrossWwm: false,
  side: "east",
  async step(bot, job) {
    const stage = rmResolveStage(bot, job);
    job.stage = stage;

    if (stage === "complete")
      return "complete";

    if (stage === "fetch_talisman_bank" || stage === "fetch_package_bank" || stage === "fetch_notes_bank") {
      const itemId = stage === "fetch_talisman_bank" ? RM_AIR_TALISMAN_ID : stage === "fetch_package_bank" ? RM_RESEARCH_PACKAGE_ID : RM_RESEARCH_NOTES_ID;
      await rmFetchFromBank(bot, job, itemId);
      return "in_progress";
    }

    if (!await rmEnsureFreeSlot(bot))
      return "in_progress";

    if (stage === "talk_duke_start") {
      if (!await rmEnsureOnLumbridgeFirstFloor(bot))
        return "in_progress";
      const res = await talkThrough(bot, "Duke Horacio", RM_DUKE_HORACIO_TILE, [
        /^have you any quests for me/i,
        /^sure, no problem/i
      ], { label: "Duke Horacio" });
      if (rmHeld(RM_AIR_TALISMAN_ID))
        questSetProgress(job, 1);
      else if (res.talked)
        job.journalDirty = true;
      return "in_progress";
    }

    if (stage === "deliver_talisman_sedridor" || stage === "reclaim_package_sedridor" || stage === "deliver_notes_sedridor") {
      if (!await rmEnsureInBasement(bot))
        return "in_progress";
      const hadTalisman = rmHeld(RM_AIR_TALISMAN_ID);
      // The last conversation is over thirty pages long.
      const res = await talkThrough(bot, "Sedridor", RM_SEDRIDOR_TILE, [
        /^i'?m looking for the head wizard/i,
        /^ok, here you are/i,
        /^yes, certainly/i
      ], { label: "Sedridor", maxPages: 80 });
      const text = res.texts.join(" ");
      if (stage === "deliver_notes_sedridor")
        job.journalDirty = true;
      else if (rmHeld(RM_RESEARCH_PACKAGE_ID) || /have you delivered the research notes.*not yet/i.test(text))
        questSetProgress(job, 3);
      else if (/speak to him again then/i.test(text))
        questSetProgress(job, 4);
      else if (/speak to aubury once more|get them from the bank/i.test(text))
        questSetProgress(job, 5);
      else if (hadTalisman && !rmHeld(RM_AIR_TALISMAN_ID))
        questSetProgress(job, 2);
      else if (res.talked)
        job.journalDirty = true;
      return "in_progress";
    }

    if (stage === "deliver_package_aubury" || stage === "talk_aubury_notes") {
      if (!await rmEnsureOutOfBasement(bot))
        return "in_progress";
      const hadPackage = rmHeld(RM_RESEARCH_PACKAGE_ID);
      const res = await talkThrough(bot, "Aubury", RM_AUBURY_TILE, [
        /^i have been sent here with a package/i,
        /^oh, it'?s a rune shop/i // never open his shop
      ], { label: "Aubury" });
      if (rmHeld(RM_RESEARCH_NOTES_ID))
        questSetProgress(job, 5);
      else if (hadPackage && !rmHeld(RM_RESEARCH_PACKAGE_ID))
        questSetProgress(job, 4);
      else if (res.talked)
        job.journalDirty = true;
      return "in_progress";
    }

    return "in_progress";
  },

  async onFinish(bot) {
    // Climb back up to the surface of Wizards' Tower so MaxPlanner resumes cleanly on ground plane
    for (let i = 0; i < 4; i++) {
      if (await rmEnsureOutOfBasement(bot))
        break;
    }
  }
};
