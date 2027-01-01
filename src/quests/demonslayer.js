// src/quests/demonslayer.js: Native Demon Slayer — three keys for Silverlight, then Delrith and the incantation
import { ChatDialog, Equipment, Execution, Npcs, Tile } from "@rs2b0t/api";
import { invCoins, invCountById, invFree, isWithinTile, localTile, safeDepositAllExcept, safeWithdrawById, walkNear } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { advanceQuestDialog, climbTransition, ensureQuestLoadout, questFightAndLoot, questFitForFight, questLootGroundItems, questPrepCombatAtBank, questProgress, questSetProgress, sustainQuestHp, talkThrough, useItemOnQuestLoc } from "./helpers.js";

const DEM_TRAIBORN_KEY_ID = 2399;
const DEM_ROVIN_KEY_ID = 2400;
const DEM_DRAIN_KEY_ID = 2401;
const DEM_KEY_IDS = [DEM_TRAIBORN_KEY_ID, DEM_ROVIN_KEY_ID, DEM_DRAIN_KEY_ID];
const DEM_SILVERLIGHT_ID = 2402;
const DEM_BONES_ID = 526;
const DEM_BUCKET_ID = 1925;
const DEM_WATER_ID = 1929;
const DEM_COINS_ID = 995;
const DEM_BONES_NEEDED = 25;

const DEM_GYPSY_TILE = new Tile(3203, 3424, 0);
const DEM_PRYSIN_TILE = new Tile(3204, 3472, 0);
const DEM_ROVIN_TILE = new Tile(3204, 3496, 2);
const DEM_TRAIBORN_TILE = new Tile(3112, 3162, 1);
const DEM_SINK_TILE = new Tile(3224, 3493, 0);
const DEM_DRAIN_TILE = new Tile(3225, 3496, 0);
const DEM_MANHOLE_TILE = new Tile(3237, 3458, 0);
const DEM_SEWER_LADDER = new Tile(3237, 9858, 0);
const DEM_SEWER_KEY = new Tile(3225, 9897, 0);
const DEM_CIRCLE_TILE = new Tile(3229, 3371, 0);
const DEM_IN_SEWER = (t) => !!t && t.z > 9000;

const DEM_JOURNAL_STAGES = [
  [3, /now i should go to the stone circle/],
  [2, /needs 3 keys|now i have all 3 keys/],
  [1, /i should ask sir prysin/]
];

const dsHeld = (id) => invCountById(id) > 0;
const dsBanked = (bot, id) => bot.cachedBankOnly.get(id) ?? 0;

// She says the words with pauses in between: "it goes.... Carlem... Aber... ". The menu later shows them in one line.
function dsLearnWords(job, res) {
  const said = res.texts.join(" ").replace(/[|\s]+/g, " ").match(/it goes\.*\s*(.+?)\.\s*have you got that/i)?.[1];
  if (said)
    job.data.words = said.split(/[.\s]+/).filter(Boolean).join(" ");
}

async function dsTalkGypsy(bot, job, starting) {
  const res = await talkThrough(bot, "Gypsy", DEM_GYPSY_TILE, [
    /^ok, here you go/i,
    /^very interesting/i,
    /^who'?s delrith/i,
    /^okay, where is he/i,
    /^what is the magical incantation/i,
    /^okay, thanks/i,
    /press on with it/i
  ], { label: "Gypsy Aris", maxPages: 60 });
  dsLearnWords(job, res);
  if (starting && job.data.words)
    questSetProgress(job, 1);
}

async function dsLeaveSewer(bot) {
  return await climbTransition(bot, {
    locNames: ["Ladder"], direction: "up", anchorTile: DEM_SEWER_LADDER,
    targetCheck: (t) => !!t && !DEM_IN_SEWER(t), radius: 6, label: "Varrock sewer ladder"
  });
}

// Water down the drain washes the key into the sewer, where it lies for a few minutes.
async function dsFetchDrainKey(bot, job) {
  if (DEM_IN_SEWER(localTile())) {
    if (!isWithinTile(DEM_SEWER_KEY, 4)) {
      await bot.safeWalkNear(DEM_SEWER_KEY, 2, "key in the sewer");
      return "in_progress";
    }
    if (!await questLootGroundItems(bot, { ids: [DEM_DRAIN_KEY_ID], anchorTile: DEM_SEWER_KEY, radius: 10 }) && (job.data.keyLooks = (job.data.keyLooks ?? 0) + 1) >= 4)
      job.data.poured = false; // gone: pour again
    if (!dsHeld(DEM_DRAIN_KEY_ID) && !job.data.poured)
      await dsLeaveSewer(bot);
    return "in_progress";
  }
  if (job.data.poured) {
    await climbTransition(bot, {
      locNames: ["Manhole"], direction: "down", anchorTile: DEM_MANHOLE_TILE,
      targetCheck: DEM_IN_SEWER, radius: 5, label: "Varrock manhole"
    });
    return "in_progress";
  }
  if (dsHeld(DEM_WATER_ID)) {
    if (await useItemOnQuestLoc(bot, DEM_WATER_ID, (l) => l.id === 2843, DEM_DRAIN_TILE, { radius: 3, label: "the drain" })) {
      job.data.poured = true;
      job.data.keyLooks = 0;
      await Execution.delayTicks(3);
    }
    return "in_progress";
  }
  if (dsHeld(DEM_BUCKET_ID)) {
    await useItemOnQuestLoc(bot, DEM_BUCKET_ID, (l) => l.id === 874, DEM_SINK_TILE, { radius: 3, label: "the sink" });
    return "in_progress";
  }
  return await dsLoadout(bot, job, [{ id: DEM_WATER_ID, qty: 1, anyOf: [DEM_WATER_ID, DEM_BUCKET_ID] }]);
}

async function dsMakeRoom(bot) {
  const bank = BANKS_2004.varrockWest.tile;
  if (!isWithinTile(bank, 6)) {
    bot.status = "Demon Slayer: banking for pack space";
    await bot.safeWalkNear(bank, 2, "Varrock West bank");
    return "in_progress";
  }
  if (await bot.openBankReady()) {
    await safeDepositAllExcept(["Key", "Silverlight"]);
    await bot.closeBankAndSync();
  }
  return "in_progress";
}

async function dsLoadout(bot, job, required) {
  const prep = await ensureQuestLoadout(bot, { required, bankTile: BANKS_2004.varrockWest.tile, keepIds: [...DEM_KEY_IDS, DEM_SILVERLIGHT_ID] });
  if (prep !== "missing_items")
    return "in_progress";
  job.data.misses = (job.data.misses ?? 0) + 1;
  return job.data.misses >= 2 ? "abort_missing_items" : "in_progress";
}

// Fills the pack with bones; everything but the keys stays behind.
async function dsFetchBones(bot, job) {
  const bank = BANKS_2004.draynor.tile;
  if (!isWithinTile(bank, 6)) {
    bot.status = "Demon Slayer: walking to the bank for bones";
    await bot.safeWalkNear(bank, 2, "Draynor bank");
    return "in_progress";
  }
  if (!await bot.openBankReady()) {
    await Execution.delayTicks(3);
    return "in_progress";
  }
  await safeDepositAllExcept(["Key", "Bones"]);
  const want = Math.min(DEM_BONES_NEEDED - invCountById(DEM_BONES_ID), invFree());
  if (want > 0)
    await safeWithdrawById(DEM_BONES_ID, want);
  await bot.closeBankAndSync();
  job.data.bonesPacked = true;
  return dsHeld(DEM_BONES_ID) ? "in_progress" : "abort_missing_items";
}

async function dsGetTraibornKey(bot, job) {
  if (!job.data.bonesPacked || !dsHeld(DEM_BONES_ID))
    return await dsFetchBones(bot, job);
  const bones = invCountById(DEM_BONES_ID);
  await talkThrough(bot, "Traiborn", DEM_TRAIBORN_TILE, [
    /need to get a key given/i,
    /got any keys knocking/i,
    /i'?ll get the bones/i
  ], { label: "Traiborn", radius: 4 });
  // He takes them one by one without a word, then does his ritual.
  if (await Execution.delayUntil(() => invCountById(DEM_BONES_ID) < bones, 2400)) {
    for (let i = 0; i < 4 && !dsHeld(DEM_TRAIBORN_KEY_ID); i++) {
      if (!await Execution.delayUntil(() => ChatDialog.isOpen() || dsHeld(DEM_TRAIBORN_KEY_ID), 30000))
        break;
      await advanceQuestDialog(bot, [], { label: "Traiborn" });
    }
  }
  return "in_progress";
}

async function dsKeyHunt(bot, job) {
  const inSewer = DEM_IN_SEWER(localTile());
  if (inSewer && dsHeld(DEM_DRAIN_KEY_ID)) {
    job.stage = "leave_sewer";
    await dsLeaveSewer(bot);
    return "in_progress";
  }
  if (DEM_KEY_IDS.every(dsHeld)) {
    job.stage = "swap_keys";
    await dsTalkPrysin(bot, job);
    return "in_progress";
  }
  if (!dsHeld(DEM_DRAIN_KEY_ID) && !dsBanked(bot, DEM_DRAIN_KEY_ID)) {
    job.stage = "drain_key";
    return await dsFetchDrainKey(bot, job);
  }
  if (!dsHeld(DEM_ROVIN_KEY_ID) && !dsBanked(bot, DEM_ROVIN_KEY_ID)) {
    job.stage = "rovin_key";
    if (invFree() === 0)
      return await dsMakeRoom(bot);
    await talkThrough(bot, "Captain Rovin", DEM_ROVIN_TILE, [/^yes,? i know,? but this is important/i, /demon who wants to invade/i], { label: "Captain Rovin", maxPages: 40 });
    await Execution.delayUntil(() => dsHeld(DEM_ROVIN_KEY_ID), 3600);
    return "in_progress";
  }
  if (!dsHeld(DEM_TRAIBORN_KEY_ID) && !dsBanked(bot, DEM_TRAIBORN_KEY_ID)) {
    job.stage = "traiborn_key";
    return await dsGetTraibornKey(bot, job);
  }
  job.stage = "fetch_keys_bank";
  return await dsLoadout(bot, job, DEM_KEY_IDS.map((id) => ({ id, qty: 1 })));
}

async function dsTalkPrysin(bot, job) {
  const res = await talkThrough(bot, "Sir Prysin", DEM_PRYSIN_TILE, [
    /lost silverlight/i,
    /gypsy aris said/i,
    /need to find silverlight/i,
    /unfortunately i'?ve got to deal/i,
    /so give me the keys/i,
    /better go key hunting/i,
    /where does the wizard live/i,
    /still looking/i
  ], { label: "Sir Prysin", maxPages: 60 });
  await Execution.delayUntil(() => dsHeld(DEM_SILVERLIGHT_ID), res.talked && DEM_KEY_IDS.every((id) => !dsHeld(id)) ? 5000 : 600);
  const text = res.texts.join(" ");
  if (dsHeld(DEM_SILVERLIGHT_ID) || /sorted out that demon/i.test(text))
    questSetProgress(job, 3);
  else if (/key hunting|getting the keys/i.test(text))
    questSetProgress(job, 2);
}

async function dsFightDelrith(bot, job) {
  const wearing = Equipment.items().some((i) => i?.id === DEM_SILVERLIGHT_ID);
  if (!job.data.armed) {
    job.stage = "bank_silverlight";
    if (!wearing && !dsHeld(DEM_SILVERLIGHT_ID) && !dsBanked(bot, DEM_SILVERLIGHT_ID)) {
      job.stage = "replace_silverlight";
      await dsTalkPrysin(bot, job);
      return "in_progress";
    }
    const prep = await questPrepCombatAtBank(bot, { bankTile: BANKS_2004.varrockEast.tile, forceEquipIds: [DEM_SILVERLIGHT_ID], skipSlots: ["weapon"], optionalFood: 12, minFood: 4, label: "Demon Slayer" });
    job.data.armed = prep === "ready";
    return "in_progress";
  }
  if (!job.data.words) {
    job.stage = "ask_incantation";
    await dsTalkGypsy(bot, job, false);
    return "in_progress";
  }
  job.stage = "fight_delrith";
  if (Npcs.query().name("Weakened Delrith").within(10).nearest() && !ChatDialog.isOpen()) {
    await Execution.delayTicks(1); // the menu comes by itself
    return "in_progress";
  }
  if (!isWithinTile(DEM_CIRCLE_TILE, 9) && !await questFitForFight(bot, { critical: [DEM_SILVERLIGHT_ID] })) {
    job.data.armed = false;
    return "in_progress";
  }
  const fight = await questFightAndLoot(bot, {
    npcNames: ["Delrith"], anchorTile: DEM_CIRCLE_TILE, radius: 9, minFoodHp: 0.5, retreatHp: 0.35,
    dialogMatchers: [new RegExp(job.data.words, "i")], needs: { needs: 4, critical: [DEM_SILVERLIGHT_ID] }, label: "Delrith"
  });
  if (fight === "dialog") {
    job.journalDirty = true;
  } else if (fight === "retreat_low_hp") {
    job.data.armed = false;
  } else if (fight === "no_target") {
    if (!isWithinTile(DEM_CIRCLE_TILE, 6))
      await bot.safeWalkNear(DEM_CIRCLE_TILE, 2, "stone circle");
    else
      await Execution.delayTicks(3);
  }
  return "in_progress";
}

export const DEMON_SLAYER_QUEST = {
  aioId: "demonslayer",
  name: "Demon Slayer",
  allowCrossWwm: false,
  side: "east",

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("demonslayer");
    if (isQuestComplete(status))
      return "complete";
    if (await sustainQuestHp(bot, 0.5))
      return "in_progress";

    if (status === "not_started") {
      job.stage = "talk_gypsy";
      if (invCoins() < 1)
        return await dsLoadout(bot, job, [{ id: DEM_COINS_ID, qty: 1 }]);
      await dsTalkGypsy(bot, job, true);
      return "in_progress";
    }

    const haveSword = dsHeld(DEM_SILVERLIGHT_ID) || dsBanked(bot, DEM_SILVERLIGHT_ID) > 0 || Equipment.items().some((i) => i?.id === DEM_SILVERLIGHT_ID);
    const progress = questProgress(job, DEM_JOURNAL_STAGES, haveSword ? 3 : DEM_KEY_IDS.some((id) => dsHeld(id)) ? 2 : 1);
    if (progress >= 3)
      return await dsFightDelrith(bot, job);
    if (progress === 2)
      return await dsKeyHunt(bot, job);
    job.stage = "talk_prysin";
    await dsTalkPrysin(bot, job);
    return "in_progress";
  },

  async onFinish(bot) {
    if (DEM_IN_SEWER(localTile()))
      await dsLeaveSewer(bot);
    else if ((localTile()?.level ?? 0) > 0)
      await walkNear(DEM_GYPSY_TILE, 4, false);
  }
};
