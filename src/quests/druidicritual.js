// src/quests/druidicritual.js: Phase 1: Native Druidic Ritual
import { Execution, Skills, Tile } from "@rs2b0t/api";
import { invCountById, isWithinTile, localTile, walkNear } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { FALADOR_WEST_BANK } from "../data/world.js";
import { climbTransition, ensureQuestLoadout, openNearbyDoor, questProgress, questSetProgress, sustainQuestHp, talkThrough, useItemOnQuestLoc } from "./helpers.js";

const DR_MEAT_PAIRS = [
  { rawId: 2132, enchId: 522, label: "beef" },
  { rawId: 2134, enchId: 523, label: "rat meat" },
  { rawId: 2136, enchId: 524, label: "bear meat" },
  { rawId: 2138, enchId: 525, label: "chicken" }
];
const DR_ALL_ITEM_IDS = DR_MEAT_PAIRS.flatMap((p) => [p.rawId, p.enchId]);

const DR_KAQEMEEX_TILE = new Tile(2924, 3486, 0);
const DR_SANFEW_GROUND_TILE = new Tile(2899, 3427, 0);
const DR_SANFEW_UPSTAIRS_TILE = new Tile(2899, 3429, 1);
const DR_TAVERLEY_LADDER_TOP = new Tile(2884, 3397, 0);
const DR_TAVERLEY_LADDER_BOT = new Tile(2884, 9798, 0);
const DR_CAULDRON_DOOR_OUTSIDE = new Tile(2888, 9830, 0);
const DR_CAULDRON_TILE = new Tile(2892, 9831, 0);

const drIsInTaverleyDungeon = (tile) => !!tile && tile.z >= 9650 && tile.z <= 9900 && tile.x >= 2810 && tile.x <= 2950;
const drIsInsideCauldronRoom = (tile) => !!tile && tile.z >= 9826 && tile.z <= 9836 && tile.x >= 2889 && tile.x <= 2897;

// Server quest stages (quest_druid.constant): 1 see Sanfew, 2 dip the meats, 3 claim the reward.
const DR_JOURNAL_STAGES = [
  [3, /i should speak to kaqemeex again/],
  [2, /they would need me to place/],
  [1, /i should speak to sanfew/]
];

function drCountHeldEnchanted() {
  return DR_MEAT_PAIRS.filter((p) => invCountById(p.enchId) > 0).length;
}

function drUnenchantedMeatsHeld() {
  return DR_MEAT_PAIRS.filter((p) => invCountById(p.enchId) === 0 && invCountById(p.rawId) > 0);
}

function drResolveStage(bot, job) {
  const status = bot.liveQuestStatusByAioId("druidicritual");
  if (isQuestComplete(status))
    return "complete";

  if (status === "not_started")
    return "talk_kaqemeex_start";

  const progress = questProgress(job, DR_JOURNAL_STAGES, drCountHeldEnchanted() > 0 ? 2 : 1);

  // Stage 3: Sanfew has the enchanted meats -> return to Kaqemeex
  if (progress >= 3)
    return "talk_kaqemeex_finish";
  if (progress < 2)
    return "talk_sanfew_intro";
  if (drCountHeldEnchanted() === 4)
    return "deliver_meats_sanfew";

  // Stage 2: Ensure we hold all remaining meats (raw or enchanted) and dip raw ones in Cauldron of Thunder
  const allAccountedInInv = DR_MEAT_PAIRS.every((p) => invCountById(p.enchId) > 0 || invCountById(p.rawId) > 0);
  if (!allAccountedInInv)
    return "withdraw_meats";

  return "dip_cauldron";
}

async function drEnsureOutOfTaverleyDungeon(bot) {
  const here = localTile();
  if (!drIsInTaverleyDungeon(here))
    return true;
  if (drIsInsideCauldronRoom(here)) {
    const opened = await openNearbyDoor(bot, DR_CAULDRON_DOOR_OUTSIDE, 5, { names: ["Prison door"] });
    if (drIsInsideCauldronRoom(localTile())) {
      if (!opened)
        await walkNear(DR_TAVERLEY_LADDER_BOT, 2, false);
      if (drIsInsideCauldronRoom(localTile()))
        return false;
    }
  }
  return await climbTransition(bot, {
    locNames: ["Ladder"],
    direction: "up",
    anchorTile: DR_TAVERLEY_LADDER_BOT,
    targetCheck: (t) => !!t && !drIsInTaverleyDungeon(t),
    radius: 8,
    label: "Taverley Dungeon ladder up"
  });
}

async function drEnsureInTaverleyDungeon(bot) {
  const here = localTile();
  if (drIsInTaverleyDungeon(here))
    return true;
  if ((here?.level ?? 0) > 0) {
    await bot.descendUpperFloorIfNeeded(DR_TAVERLEY_LADDER_TOP, true);
    return false;
  }
  return await climbTransition(bot, {
    locNames: ["Ladder"],
    direction: "down",
    anchorTile: DR_TAVERLEY_LADDER_TOP,
    targetCheck: (t) => drIsInTaverleyDungeon(t),
    radius: 8,
    label: "Taverley Dungeon ladder down"
  });
}

async function drEnsureAtSanfewUpstairs(bot) {
  const here = localTile();
  if (drIsInTaverleyDungeon(here)) {
    await drEnsureOutOfTaverleyDungeon(bot);
    return false;
  }
  if (here && (here.level ?? 0) === 1 && isWithinTile(DR_SANFEW_UPSTAIRS_TILE, 10))
    return true;
  if (here && (here.level ?? 0) === 0 && isWithinTile(DR_SANFEW_GROUND_TILE, 10)) {
    return await climbTransition(bot, {
      locNames: ["Staircase", "Stairs"],
      direction: "up",
      anchorTile: DR_SANFEW_GROUND_TILE,
      targetCheck: (t) => !!t && (t.level ?? 0) === 1,
      radius: 8,
      label: "Sanfew's shop staircase"
    });
  }
  bot.status = "Druidic Ritual: walking to Sanfew in Taverley";
  await bot.safeWalkNear(DR_SANFEW_GROUND_TILE, 3, "Taverley Herblore shop");
  return false;
}

export const DRUIDIC_RITUAL_QUEST = {
  aioId: "druidicritual",
  name: "Druidic Ritual",
  allowCrossWwm: false,
  side: "east",
  async step(bot, job) {
    // Always eat cooked food if low HP (never cook quest raw meats!)
    if (await sustainQuestHp(bot))
      return "in_progress";

    const stage = drResolveStage(bot, job);
    job.stage = stage;

    if (stage === "complete")
      return "complete";

    // Low HP safety retreat inside Taverley Dungeon if out of food
    if (drIsInTaverleyDungeon(localTile()) && Skills.hpFraction() < 0.35 && !bot.heldFood()) {
      bot.log("Druidic Ritual: low HP in Taverley Dungeon with no food — retreating to surface");
      job.data.retreating = true;
    }
    if (job.data.retreating) {
      if (drIsInTaverleyDungeon(localTile())) {
        await drEnsureOutOfTaverleyDungeon(bot);
        return "in_progress";
      }
      if (!bot.heldFood() && Skills.hpFraction() < 0.65) {
        if (!isWithinTile(FALADOR_WEST_BANK, 6))
          await bot.safeWalkNear(FALADOR_WEST_BANK, 2, "Falador West bank");
        else if (await bot.openBankReady()) {
          await bot.withdrawFood(10);
          await bot.closeBankAndSync();
          if (bot.heldFood() || Skills.hpFraction() >= 0.65)
            job.data.retreating = false;
        }
        return "in_progress";
      }
      job.data.retreating = false;
    }

    if (stage === "talk_kaqemeex_start") {
      if (!await drEnsureOutOfTaverleyDungeon(bot))
        return "in_progress";
      if ((localTile()?.level ?? 0) > 0) {
        await bot.descendUpperFloorIfNeeded(DR_KAQEMEEX_TILE, true);
        return "in_progress";
      }
      const res = await talkThrough(bot, "Kaqemeex", DR_KAQEMEEX_TILE, [
        /^i'?m in search of a quest/i,
        /^ok, i will try and help/i
      ], { label: "Kaqemeex" });
      if (res.optionsPicked.some((o) => /try and help/i.test(o)))
        questSetProgress(job, 1);
      else if (res.talked)
        job.journalDirty = true;
      return "in_progress";
    }

    if (stage === "talk_sanfew_intro" || stage === "deliver_meats_sanfew") {
      if (!await drEnsureAtSanfewUpstairs(bot))
        return "in_progress";
      const res = await talkThrough(bot, "Sanfew", DR_SANFEW_UPSTAIRS_TILE, [
        /^i'?ve been sent to help purify/i,
        /^ok, i'?ll do that then/i,
        /^i'?ll get on with it/i,
        /^actually i don'?t need to speak/i
      ], { label: "Sanfew" });
      // What he says tells the quest stage even when the journal cannot be read.
      const text = res.texts.join(" ");
      if (/go and talk to kaqemeex/i.test(text) || res.optionsPicked.some((o) => /^actually/i.test(o)))
        questSetProgress(job, 3);
      else if (/cauldron of thunder|did you bring me the required ingredients/i.test(text))
        questSetProgress(job, 2);
      else if (res.talked)
        job.journalDirty = true;
      return "in_progress";
    }

    if (stage === "withdraw_meats") {
      if (!await drEnsureOutOfTaverleyDungeon(bot))
        return "in_progress";
      if ((localTile()?.level ?? 0) > 0) {
        await bot.descendUpperFloorIfNeeded(FALADOR_WEST_BANK, true);
        return "in_progress";
      }
      const required = DR_MEAT_PAIRS.map((p) => ({ id: p.rawId, anyOf: [p.enchId, p.rawId], qty: 1 }));
      const prep = await ensureQuestLoadout(bot, {
        required,
        optionalFood: 6,
        bankTile: FALADOR_WEST_BANK,
        keepIds: DR_ALL_ITEM_IDS
      });
      if (prep === "missing_items") {
        bot.log("Druidic Ritual: missing required raw/enchanted meats in bank & inventory — aborting for re-audit");
        return "abort_missing_items";
      }
      return "in_progress";
    }

    if (stage === "dip_cauldron") {
      if (!await drEnsureInTaverleyDungeon(bot))
        return "in_progress";

      const remaining = drUnenchantedMeatsHeld();
      if (remaining.length === 0)
        return "in_progress";

      // Walk north to the Cauldron of Thunder prison room
      if (!drIsInsideCauldronRoom(localTile())) {
        if (!isWithinTile(DR_CAULDRON_DOOR_OUTSIDE, 4)) {
          bot.status = "Druidic Ritual: walking to Cauldron of Thunder room";
          await walkNear(DR_CAULDRON_DOOR_OUTSIDE, 2, false);
          return "in_progress";
        }
        // The first two opens only wake the two suits of armour (level 19); the third lets the player in.
        await openNearbyDoor(bot, DR_CAULDRON_DOOR_OUTSIDE, 3, { names: ["Prison door"] });
        return "in_progress";
      }

      // Dip each remaining raw meat into the Cauldron of Thunder
      for (const pair of remaining) {
        if (bot.hasUrgentQmInterrupt())
          return "in_progress";
        if (await sustainQuestHp(bot))
          return "in_progress";
        const dipped = await useItemOnQuestLoc(
          bot,
          pair.rawId,
          (l) => l && /cauldron of thunder|cauldron/i.test(String(l.name ?? "")),
          DR_CAULDRON_TILE,
          { label: "Cauldron of Thunder", expectOutId: pair.enchId, radius: 6, searchRadius: 10 }
        );
        if (dipped) {
          bot.log(`Druidic Ritual: dipped raw ${pair.label} -> enchanted (${drCountHeldEnchanted()}/4)`);
          await Execution.delayTicks(1);
        } else {
          break;
        }
      }
      return "in_progress";
    }

    if (stage === "talk_kaqemeex_finish") {
      if (!await drEnsureOutOfTaverleyDungeon(bot))
        return "in_progress";
      if ((localTile()?.level ?? 0) > 0) {
        await bot.descendUpperFloorIfNeeded(DR_KAQEMEEX_TILE, true);
        return "in_progress";
      }
      const res = await talkThrough(bot, "Kaqemeex", DR_KAQEMEEX_TILE, [], { label: "Kaqemeex (finish)" });
      if (/speak to my fellow druid sanfew/i.test(res.texts.join(" ")))
        questSetProgress(job, 2);
      else if (res.talked)
        job.journalDirty = true;
      return "in_progress";
    }

    return "in_progress";
  },

  async onFinish(bot) {
    for (let i = 0; i < 6; i++) {
      if (await drEnsureOutOfTaverleyDungeon(bot))
        break;
    }
    if ((localTile()?.level ?? 0) > 0)
      await bot.descendUpperFloorIfNeeded(DR_KAQEMEEX_TILE, true);
  }
};
