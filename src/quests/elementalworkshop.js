// src/quests/elementalworkshop.js: Native Elemental Workshop — battered book, water wheel, bellows, furnace, shield
import { Execution, Locs, Npcs, Skills, Tile } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isWithinTile, localTile } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { climbTransition, findQuestItem, findQuestLoc, questFightAndLoot, questLootGroundItems, questPrepCombatAtBank, questProgress, sustainQuestHp, useItemOnQuestLoc } from "./helpers.js";

const EW_BOOK_ID = 2886;
const EW_KEY_ID = 2887;
const EW_BOWL_ID = 2888;
const EW_LAVA_BOWL_ID = 2889;
const EW_ORE_ID = 2892;
const EW_BAR_ID = 2893;
const EW_KNIFE_ID = 946;
const EW_NEEDLE_ID = 1733;
const EW_THREAD_ID = 1734;
const EW_LEATHER_ID = 1741;
const EW_COAL_ID = 453;
const EW_HAMMER_ID = 2347;
const EW_PICKAXES = [[1275, 41], [1271, 31], [1273, 21], [1269, 6], [1267, 1], [1265, 1]]; // id, Mining level
const EW_KEEP_IDS = [EW_BOOK_ID, EW_KEY_ID, EW_BOWL_ID, EW_LAVA_BOWL_ID, EW_ORE_ID, EW_BAR_ID, EW_KNIFE_ID, EW_NEEDLE_ID, EW_THREAD_ID, EW_LEATHER_ID, EW_COAL_ID, EW_HAMMER_ID, ...EW_PICKAXES.map(([id]) => id)];
const EW_ROCK_ELEMENTAL_NPC = 1023; // only the one from the rock drops the ore

const ewAt = (x, z) => new Tile(x, z, 0);
const EW_BOOKCASE_STAND = ewAt(2715, 3481);
const EW_WALL_STAND = ewAt(2709, 3494);
const EW_STAIRS_TOP = ewAt(2709, 3497);
const EW_STAIRS_BOTTOM = ewAt(2716, 9888);
const EW_ROCK_STAND = ewAt(2703, 9904);
const ewInWorkshop = (t) => !!t && t.z >= 9850 && t.z <= 9950 && t.x >= 2685 && t.x <= 2760;

const EW_JOURNAL_STAGES = [
  [3, /found a secret door in the seers village smithy/],
  [2, /cutting open the spine/],
  [1, /found a battered book/]
];

const ewHeld = (id) => invCountById(id) > 0;
const ewDone = (job, re) => re.test(String(job.journalText ?? "").replace(/@\w{3}@/g, "").replace(/[|\s]+/g, " "));

// Clicks an object from a tile beside it and waits for `done`.
async function ewUse(bot, { id, near, op, label, done = null, ticks = 3 }) {
  if (!isWithinTile(near, 3)) {
    bot.status = `Elemental Workshop: walking to ${label}`;
    await bot.safeWalkNear(near, 2, label);
    return false;
  }
  bot.status = `Elemental Workshop: ${label}`;
  const loc = findQuestLoc({ ids: [id], tile: near, tolerance: 5 });
  if (!loc || !await interactAny(loc, [op]))
    return false;
  if (done)
    return await Execution.delayUntil(done, 6000);
  await Execution.delayTicks(ticks);
  return true;
}

async function ewGetBook(bot, job, progress) {
  if (!ewHeld(EW_BOOK_ID)) {
    job.stage = "find_book";
    await ewUse(bot, { id: 3389, near: EW_BOOKCASE_STAND, op: "Search", label: "the bookcase", done: () => ewHeld(EW_BOOK_ID) });
    return;
  }
  const book = findQuestItem(EW_BOOK_ID);
  if (progress < 1) {
    job.stage = "read_book";
    if (await interactAny(book, ["Read"]))
      await Execution.delayTicks(4);
    job.journalDirty = true;
    return;
  }
  job.stage = "cut_book";
  const knife = findQuestItem(EW_KNIFE_ID);
  if (knife && await knife.useOn(book))
    await Execution.delayUntil(() => ewHeld(EW_KEY_ID), 4000);
}

// Both halves of the wall open with the key only. The door swings shut again behind us.
async function ewEnter(bot, job) {
  job.stage = "enter_workshop";
  const here = localTile();
  if (here && (here.level ?? 0) === 0 && here.z >= 3496 && here.z <= 3500 && here.x >= 2706 && here.x <= 2713) {
    await climbTransition(bot, {
      locNames: ["Staircase"], direction: "down", anchorTile: EW_STAIRS_TOP, targetCheck: ewInWorkshop, radius: 5, label: "workshop stairs"
    });
    return;
  }
  if (!isWithinTile(EW_WALL_STAND, 1)) {
    await bot.safeWalkNear(EW_WALL_STAND, 0, "the odd looking wall");
    return;
  }
  const wall = findQuestLoc({ ids: [3391, 3390], tile: EW_WALL_STAND, tolerance: 2 });
  const key = findQuestItem(EW_KEY_ID);
  if (wall && key && await key.useOn(wall))
    await Execution.delayUntil(() => (localTile()?.z ?? 0) >= 3495, 4000);
}

async function ewLeave(bot) {
  return await climbTransition(bot, {
    locNames: ["Staircase"], direction: "up", anchorTile: EW_STAIRS_BOTTOM, targetCheck: (t) => !!t && !ewInWorkshop(t), radius: 5, label: "workshop stairs"
  });
}

// The right valve turns only while the left one is shut, and the lever needs both open. A wrong combination resets them,
// so the same three clicks work on the second try whatever state we found.
async function ewStartWater(bot, job) {
  const step = job.data.water ?? 0;
  const [id, near, op, label] = [
    [3404, ewAt(2726, 9907), "Turn", "the eastern water valve"],
    [3405, ewAt(2713, 9907), "Turn", "the western water valve"],
    [3406, ewAt(2722, 9905), "Pull", "the water lever"]
  ][step];
  if (await ewUse(bot, { id, near, op, label })) {
    job.data.water = (step + 1) % 3;
    if (step === 2)
      job.journalDirty = true;
  }
}

async function ewCrate(bot, job, itemId, id, near) {
  const got = await ewUse(bot, { id, near, op: "Search", label: "a crate", done: () => ewHeld(itemId) });
  if (!got && isWithinTile(near, 3))
    job.data[`empty${itemId}`] = (job.data[`empty${itemId}`] ?? 0) + 1; // each crate gives its item once in a lifetime
}

async function ewSmelt(bot, job) {
  if (job.data.pullAir) {
    job.stage = "pump_bellows";
    if (await ewUse(bot, { id: 3409, near: ewAt(2733, 9887), op: "Pull", label: "the bellows lever" }))
      job.data.pullAir = false;
    return;
  }
  job.stage = "smelt_ore";
  if (!isWithinTile(ewAt(2724, 9877), 3)) {
    await bot.safeWalkNear(ewAt(2724, 9877), 2, "the furnace");
    return;
  }
  const furnace = Locs.query().where((l) => l.id === 3413).within(8).nearest();
  const ore = findQuestItem(EW_ORE_ID);
  if (furnace && ore && await ore.useOn(furnace) && !await Execution.delayUntil(() => ewHeld(EW_BAR_ID), 7000))
    job.data.pullAir = true; // not hot enough; the lever also switches the air off, so it is only pulled for this
}

async function ewMine(bot, job) {
  job.stage = "mine_ore";
  if (await questLootGroundItems(bot, { ids: [EW_ORE_ID], anchorTile: localTile(), radius: 14 }))
    return;
  const mine = () => Npcs.query().where((n) => n.id === EW_ROCK_ELEMENTAL_NPC && !n.targetsAnotherPlayer()).within(12).nearest();
  if (mine()) {
    const fight = await questFightAndLoot(bot, {
      npcNames: ["Earth elemental"], npcIds: [EW_ROCK_ELEMENTAL_NPC], anchorTile: localTile(), radius: 12, lootIds: [EW_ORE_ID], minFoodHp: 0.5, retreatHp: 0.35, needs: 4, label: "Earth elemental"
    });
    if (fight === "retreat_low_hp")
      job.data.prepped = false;
    return;
  }
  if (!isWithinTile(EW_ROCK_STAND, 5)) {
    await bot.safeWalkNear(EW_ROCK_STAND, 2, "the elemental rocks");
    return;
  }
  const rock = Locs.query().where((l) => l.id === 3403).within(10).nearest();
  if (rock && await interactAny(rock, ["Mine"]))
    await Execution.delayUntil(() => !!mine(), 6000);
}

export const ELEMENTAL_WORKSHOP_QUEST = {
  aioId: "elementalworkshop",
  name: "Elemental Workshop",
  allowCrossWwm: false,
  side: "west",

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("elementalworkshop");
    if (isQuestComplete(status))
      return "complete";
    if (await sustainQuestHp(bot, 0.5))
      return "in_progress";
    const progress = status === "not_started" ? 0 : questProgress(job, EW_JOURNAL_STAGES, 1);
    const water = ewDone(job, /managed to get the waterwheel/i);
    const bellows = ewDone(job, /bellows in the eastern air area are now fixed/i);
    const lit = ewDone(job, /lit the furnace with lava/i);
    const inside = ewInWorkshop(localTile());
    const banked = (id) => (bot.cachedBankOnly.get(id) ?? 0) > 0;
    const needOre = !ewHeld(EW_ORE_ID) && !ewHeld(EW_BAR_ID) && !banked(EW_BAR_ID);

    if (!job.data.prepped) {
      job.stage = "bank_kit";
      if (inside) {
        await ewLeave(bot);
        return "in_progress";
      }
      const pick = EW_PICKAXES.filter(([, level]) => Skills.level("mining") >= level).map(([id]) => id);
      const crateItem = (id) => (!bellows && banked(id) ? [{ id, qty: 1 }] : []);
      const required = [
        { id: EW_HAMMER_ID, qty: 1 },
        ...(ewHeld(EW_KEY_ID) || banked(EW_KEY_ID) ? [] : [{ id: EW_KNIFE_ID, qty: 1 }]),
        ...(ewHeld(EW_BAR_ID) || banked(EW_BAR_ID) ? [] : [{ id: EW_COAL_ID, qty: 4 }]),
        ...(needOre && !banked(EW_ORE_ID) ? [{ id: pick[0], qty: 1, anyOf: pick }] : []),
        ...(bellows ? [] : [{ id: EW_THREAD_ID, qty: 1 }]),
        ...crateItem(EW_NEEDLE_ID), ...crateItem(EW_LEATHER_ID),
        ...[EW_BOOK_ID, EW_KEY_ID, EW_ORE_ID, EW_BAR_ID, EW_BOWL_ID, EW_LAVA_BOWL_ID].filter((id) => banked(id)).map((id) => ({ id, qty: 1 }))
      ];
      const prep = await questPrepCombatAtBank(bot, { bankTile: BANKS_2004.seers.tile, required, keepIds: EW_KEEP_IDS, optionalFood: 10, minFood: needOre ? 4 : 0, label: "Elemental Workshop" });
      if (prep === "not_ready")
        return "abort_not_ready";
      if (prep === "missing_items" && (job.data.misses = (job.data.misses ?? 0) + 1) >= 2)
        return "abort_missing_items";
      job.data.prepped = prep === "ready";
      return "in_progress";
    }

    if (!inside) {
      if (!ewHeld(EW_BOOK_ID) || progress < 1 || !ewHeld(EW_KEY_ID)) {
        await ewGetBook(bot, job, progress);
        if (ewHeld(EW_BOOK_ID) && progress >= 1 && !ewHeld(EW_KEY_ID) && !ewHeld(EW_KNIFE_ID))
          job.data.prepped = false;
      } else {
        await ewEnter(bot, job);
      }
      return "in_progress";
    }

    if (!job.journalText || progress < 3) { // the machines are only known from the journal
      job.stage = "read_journal";
      job.journalDirty = true;
      await Execution.delayTicks(2);
      return "in_progress";
    }
    if (!water) {
      job.stage = "start_water_wheel";
      await ewStartWater(bot, job);
      return "in_progress";
    }
    if (!bellows) {
      job.stage = "fix_bellows";
      if (!ewHeld(EW_NEEDLE_ID) || !ewHeld(EW_LEATHER_ID)) {
        const [itemId, id, near] = ewHeld(EW_NEEDLE_ID) ? [EW_LEATHER_ID, 3397, ewAt(2723, 9894)] : [EW_NEEDLE_ID, 3395, ewAt(2701, 9887)];
        await ewCrate(bot, job, itemId, id, near);
        return (job.data[`empty${itemId}`] ?? 0) >= 3 ? "abort_missing_items" : "in_progress";
      }
      if (await ewUse(bot, { id: 3410, near: ewAt(2734, 9884), op: "Fix", label: "the bellows", done: () => !ewHeld(EW_LEATHER_ID) }))
        job.journalDirty = true;
      return "in_progress";
    }
    if (!lit) {
      if (ewHeld(EW_LAVA_BOWL_ID)) {
        job.stage = "light_furnace";
        if (await useItemOnQuestLoc(bot, EW_LAVA_BOWL_ID, (l) => l.id === 3413, ewAt(2724, 9877), { radius: 4, label: "the furnace" })) {
          await Execution.delayTicks(5);
          job.journalDirty = true;
        }
      } else if (ewHeld(EW_BOWL_ID)) {
        job.stage = "scoop_lava";
        await useItemOnQuestLoc(bot, EW_BOWL_ID, (l) => l.id === 3414, ewAt(2716, 9873), { radius: 4, label: "the lava trough" });
      } else {
        job.stage = "find_bowl";
        await ewCrate(bot, job, EW_BOWL_ID, 3394, ewAt(2717, 9893));
        if ((job.data[`empty${EW_BOWL_ID}`] ?? 0) >= 3)
          return "abort_missing_items";
      }
      return "in_progress";
    }
    if (ewHeld(EW_BAR_ID)) {
      job.stage = "make_shield";
      await useItemOnQuestLoc(bot, EW_BAR_ID, (l) => l.id === 3402, ewAt(2718, 9889), { radius: 5, label: "the workbench" });
      await Execution.delayTicks(3);
      return "in_progress";
    }
    if (needOre) {
      if (invFree() === 0 && bot.heldFood())
        await interactAny(bot.heldFood(), ["Eat"]);
      await ewMine(bot, job);
      return "in_progress";
    }
    if (invCountById(EW_COAL_ID) < 4) {
      job.data.prepped = false;
      return "in_progress";
    }
    await ewSmelt(bot, job);
    return "in_progress";
  },

  async onFinish(bot) {
    for (let i = 0; i < 6 && ewInWorkshop(localTile()); i++)
      await ewLeave(bot);
  }
};
