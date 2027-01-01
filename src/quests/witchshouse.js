// src/quests/witchshouse.js: Native Witch's House — magnet, mouse, garden patrol, and the experiment with four forms
import { DirectNavigator, Execution, Game, GroundItems, Inventory, Locs, Npcs, Tile } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isWithinTile, localTile, safeDepositAllExcept } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { FALADOR_WEST_BANK } from "../data/world.js";
import { advanceQuestDialog, ensureQuestLoadout, findQuestItem, findQuestLoc, questCloseWindow, questFitForFight, questMainModal, questPrepCombatAtBank, questProgress, questSetProgress, sustainQuestHp, talkThrough } from "./helpers.js";
import { questSafespotFight } from "./safespot.js";

const WH_GLOVES_ID = 1059;
const WH_CHEESE_ID = 1985;
const WH_BALL_ID = 2407;
const WH_DIARY_ID = 2408;
const WH_DOOR_KEY_ID = 2409;
const WH_MAGNET_ID = 2410;
const WH_SHED_KEY_ID = 2411;
const WH_KEEP_IDS = [WH_GLOVES_ID, WH_CHEESE_ID, WH_BALL_ID, WH_DOOR_KEY_ID, WH_MAGNET_ID, WH_SHED_KEY_ID];
const WH_WITCH_NPC = 896;
const WH_MOUSE_NPC = 901;
const WH_BEAR_NPC = 899;
const WH_FORMS = ["Witches experiment", "Witches experiment second form", "Witches experiment third form", "Witches experiment fourth form"];

const whAt = (x, z, level = 0) => new Tile(x, z, level);
const WH_BOY_TILE = whAt(2928, 3455);
const WH_POT_STAND = whAt(2899, 3474);
const WH_CUPBOARD_STAND = whAt(2899, 9873);
const WH_PORCH = whAt(2902, 3466);
const WH_BACK_DOOR_INSIDE = whAt(2901, 3466);
const WH_DIARY_STAND = whAt(2901, 3473, 1);
const WH_GARDEN_ENTRY = whAt(2901, 3465);
const WH_FOUNTAIN_STAND = whAt(2911, 3469);
const WH_SHED_STAND = whAt(2933, 3463);
const WH_SHED_TILE = whAt(2935, 3462);

const whBox = (t, x0, x1, z0, z1) => !!t && (t.level ?? 0) === 0 && t.x >= x0 && t.x <= x1 && t.z >= z0 && t.z <= z1;
const whInGarden = (t) => whBox(t, 2901, 2933, 3460, 3465) || whBox(t, 2912, 2933, 3466, 3466) || whBox(t, 2908, 2912, 3467, 3475);
const whInShed = (t) => whBox(t, 2934, 2937, 3459, 3467);

// The page is the same before and after the diary, so the script remembers the reading itself.
const WH_JOURNAL_STAGES = [
  [6, /now the shapeshifter is dead/],
  [3, /i should avoid the witch/],
  [1, /i should find a way into the garden/]
];

const whHeld = (id) => invCountById(id) > 0;
const whBanked = (bot, id) => (bot.cachedBankOnly.get(id) ?? 0) > 0;
const whSaid = (res) => res.texts.join(" ").replace(/[|\s]+/g, " ");

// ---- The witch in the garden ---------------------------------------------------------------------
// She walks to and fro on z 3463 and catches anyone in sight within three tiles; hedges hide us. A player is safe on the
// tiles below, and crosses the open ones only while she is far enough away for the whole stretch.
const WH_SOUTH_HEDGES = new Set([2903, 2907, 2908, 2909, 2915, 2916, 2917, 2923, 2924, 2925, 2929, 2930, 2931]);
const WH_NORTH_HEDGES = new Set([2912, 2913, 2914, 2919, 2920, 2921, 2926, 2927, 2928, 2932]);
const whSheltered = (t) => t.z >= 3467 || t.x === 2901 || (t.x === 2933 && t.z === 3463)
  || (t.z === 3460 && WH_SOUTH_HEDGES.has(t.x)) || (t.z === 3466 && WH_NORTH_HEDGES.has(t.x));

const WH_ROUTE = [WH_GARDEN_ENTRY];
for (const [x, z] of [[2901, 3460], [2933, 3460], [2933, 3466], [2912, 3466], [2912, 3467], [2911, 3467], [2911, 3469]]) {
  for (let last = WH_ROUTE.at(-1); last.x !== x || last.z !== z; last = WH_ROUTE.at(-1))
    WH_ROUTE.push(whAt(last.x + Math.sign(x - last.x), last.z + Math.sign(z - last.z)));
}

const whSameTile = (a, b) => !!a && a.x === b.x && a.z === b.z && (a.level ?? 0) === (b.level ?? 0);

// The next stretch on the way: up to the end of this cover, or across the open to the next one.
function whNextLeg(from, goal) {
  let i = WH_ROUTE.findIndex((t) => whSameTile(t, from));
  const end = WH_ROUTE.findIndex((t) => whSameTile(t, goal));
  if (i < 0 || i === end)
    return null;
  const dir = Math.sign(end - i);
  const covered = whSheltered(WH_ROUTE[i]) && whSheltered(WH_ROUTE[i + dir]);
  const leg = [WH_ROUTE[i]];
  do {
    i += dir;
    leg.push(WH_ROUTE[i]);
  } while (i !== end && (covered ? whSheltered(WH_ROUTE[i + dir]) : !whSheltered(WH_ROUTE[i])));
  return leg;
}

const whWitchX = () => {
  const t = Npcs.query().where((n) => n.id === WH_WITCH_NPC).nearest()?.networkTile();
  return t && t.z === 3463 ? t.x : null;
};

// Where she can be while we cross, played ahead tick by tick.
function whLegIsClear(leg, x, direction) {
  let low = x;
  let high = x;
  for (let tick = 0; tick < leg.length + 6; tick++) {
    if (x <= 2904)
      direction = 1;
    if (x >= 2930)
      direction = -1;
    x += direction;
    low = Math.min(low, x);
    high = Math.max(high, x);
  }
  return leg.every((t) => whSheltered(t) || t.x < low - 3 || t.x > high + 3);
}

// One stretch per call. True on the goal.
async function whWalkGarden(bot, goal) {
  const here = localTile();
  if (whSameTile(here, goal))
    return true;
  bot.status = "Witch's House: slipping past the witch";
  let leg = whNextLeg(here, goal);
  if (!leg) { // beside the route: the nearest tile of it
    const near = [...WH_ROUTE].sort((a, b) => Math.hypot(a.x - here.x, a.z - here.z) - Math.hypot(b.x - here.x, b.z - here.z))[0];
    await DirectNavigator.walkTo(near, 0, 6000);
    return false;
  }
  if (!leg.every(whSheltered)) {
    let last = whWitchX();
    let ready = !whSheltered(here); // caught in the open: do not linger
    for (let i = 0; i < 160 && !ready; i++) {
      await Execution.delayTicks(1);
      const x = whWitchX();
      ready = x !== null && last !== null && Math.abs(x - last) === 1 && whLegIsClear(leg, x, x - last);
      last = x;
    }
    if (!ready)
      return false;
  }
  const end = leg.at(-1);
  await DirectNavigator.walk(end);
  await Execution.delayUntil(() => whSameTile(localTile(), end) || !whInGarden(localTile()), (leg.length + 5) * 600);
  return whSameTile(localTile(), goal);
}

// Uses the back door from inside, or walks to the porch first. True in the garden.
async function whEnterGarden(bot) {
  if (whInGarden(localTile()))
    return true;
  if (!whSameTile(localTile(), WH_BACK_DOOR_INSIDE)) {
    await bot.safeWalkNear(WH_BACK_DOOR_INSIDE, 0, "the witch's back door");
    return whInGarden(localTile());
  }
  const door = findQuestLoc({ ids: [2862], tile: WH_GARDEN_ENTRY, tolerance: 2 });
  if (door && await interactAny(door, ["Open"]))
    await Execution.delayUntil(() => whInGarden(localTile()), 4000);
  return whInGarden(localTile());
}

async function whCrossShedDoor(bot, inward, unlocked) {
  const done = () => whInShed(localTile()) === inward;
  if (done())
    return true;
  bot.status = `Witch's House: ${inward ? "entering" : "leaving"} the shed`;
  if (!inward && !isWithinTile(whAt(2934, 3463), 0))
    await DirectNavigator.walkTo(whAt(2934, 3463), 0, 5000);
  const door = findQuestLoc({ ids: [2863], tile: whAt(2934, 3463), tolerance: 2 });
  const key = findQuestItem(WH_SHED_KEY_ID);
  if (door && key)
    await key.useOn(door);
  else if (door && unlocked)
    await interactAny(door, ["Open"]);
  await Execution.delayUntil(done, 4000);
  await advanceQuestDialog(bot);
  return done();
}

// Back into the house, where the pack is safe. Being caught ends outside as well, without the ball and the key.
async function whLeaveGarden(bot, unlocked) {
  if (whInShed(localTile()) && !await whCrossShedDoor(bot, false, unlocked))
    return false;
  if (!whInGarden(localTile()))
    return true;
  if (!await whWalkGarden(bot, WH_GARDEN_ENTRY))
    return false;
  const door = findQuestLoc({ ids: [2862], tile: WH_GARDEN_ENTRY, tolerance: 2 });
  if (door && await interactAny(door, ["Open"]))
    await Execution.delayUntil(() => !whInGarden(localTile()), 4000);
  return !whInGarden(localTile());
}

// ---- The house -----------------------------------------------------------------------------------
async function whSearch(bot, { ids, tile, stand, ops, gain }) {
  if (!isWithinTile(stand, 2)) {
    await bot.safeWalkNear(stand, 1, "Witch's House");
    return "";
  }
  const loc = findQuestLoc({ ids, tile, tolerance: 1 });
  if (!loc || !await interactAny(loc, ops))
    return "";
  await Execution.delayUntil(() => whHeld(gain), 2500);
  return whSaid(await advanceQuestDialog(bot));
}

async function whOpenBackDoor(bot, job) {
  if (!whHeld(WH_MAGNET_ID)) {
    job.stage = "get_magnet";
    if (whBanked(bot, WH_MAGNET_ID)) // the cupboard gives no second one
      return await whLoadout(bot, job, [{ id: WH_MAGNET_ID, qty: 1 }]);
    if (!isWithinTile(WH_CUPBOARD_STAND, 1)) {
      await bot.safeWalkNear(WH_CUPBOARD_STAND, 1, "the witch's cellar cupboard");
      return "in_progress";
    }
    await whSearch(bot, { ids: [2868, 2869], tile: whAt(2898, 9873), stand: WH_CUPBOARD_STAND, ops: ["Open", "Search"], gain: WH_MAGNET_ID });
    return "in_progress";
  }
  job.stage = "lure_mouse";
  if (!isWithinTile(WH_PORCH, 0)) {
    await bot.safeWalkNear(WH_PORCH, 0, "the back porch");
    return "in_progress";
  }
  const mouse = () => Npcs.query().where((n) => n.id === WH_MOUSE_NPC).within(4).nearest();
  if (!mouse()) {
    const cheese = findQuestItem(WH_CHEESE_ID);
    if (!cheese) {
      job.data.prepped = false;
      return "in_progress";
    }
    const hole = Locs.query().where((l) => l.id === 2870).within(3).nearest();
    if (!hole || !await cheese.useOn(hole))
      await interactAny(cheese, ["Drop"]);
    await Execution.delayUntil(() => !!mouse(), 5000);
    await advanceQuestDialog(bot);
    return "in_progress";
  }
  const m = mouse();
  const magnet = findQuestItem(WH_MAGNET_ID);
  if (!m || !magnet)
    return "in_progress";
  await magnet.useOn(m);
  await Execution.delayUntil(() => !whHeld(WH_MAGNET_ID), 3500);
  const text = whSaid(await advanceQuestDialog(bot));
  if (!whHeld(WH_MAGNET_ID))
    questSetProgress(job, 3);
  else if (/right magnet/i.test(text))
    await interactAny(findQuestItem(WH_MAGNET_ID), ["Drop"]); // left from an earlier try; the cupboard has a new one
  else if (/already unlocked/i.test(text))
    questSetProgress(job, 3);
  return "in_progress";
}

// Once read, being caught costs only the shed key and no longer locks the back door again.
async function whReadDiary(bot, job) {
  const diary = findQuestItem(WH_DIARY_ID);
  if (diary) {
    await interactAny(diary, ["Read"]);
    await Execution.delayTicks(3);
    if (questMainModal() !== -1) {
      questCloseWindow(bot);
      await Execution.delayTicks(1);
    }
    job.data.diaryRead = true;
    await interactAny(diary, ["Drop"]);
    return;
  }
  if (!isWithinTile(WH_DIARY_STAND, 1)) {
    await bot.safeWalkNear(WH_DIARY_STAND, 1, "the witch's bedroom");
    return;
  }
  const book = GroundItems.query().where((g) => g.id === WH_DIARY_ID).within(6).nearest();
  if (book && await interactAny(book, ["Take"]))
    await Execution.delayUntil(() => whHeld(WH_DIARY_ID), 4000);
  else
    await Execution.delayTicks(3);
  if (!whHeld(WH_DIARY_ID) && (job.data.diaryTries = (job.data.diaryTries ?? 0) + 1) >= 12)
    job.data.diaryRead = true; // someone else keeps taking it: go without
}

// ---- The shed ------------------------------------------------------------------------------------
async function whFight(bot, job) {
  if (!whInShed(localTile())) {
    job.stage = "enter_shed";
    if (!await whWalkGarden(bot, WH_SHED_STAND))
      return;
    if (await questFitForFight(bot, { needs: 8 })) // four forms in a row wait in there
      await whCrossShedDoor(bot, true, false);
    else
      job.data.retreating = true;
    return;
  }
  job.stage = "fight_experiment";
  const form = Npcs.query().where((n) => WH_FORMS.includes(String(n.name ?? ""))).within(10).nearest();
  if (!form) {
    // Between two forms there is a tick without any. Touching the ball calls it back after a pause.
    if (await Execution.delayUntil(() => Npcs.query().where((n) => WH_FORMS.includes(String(n.name ?? ""))).within(10).nearest(), 3000))
      return;
    const ball = GroundItems.query().where((g) => g.id === WH_BALL_ID).within(8).nearest();
    if (ball && await interactAny(ball, ["Take"]))
      await Execution.delayUntil(() => whHeld(WH_BALL_ID), 3000);
    if (whHeld(WH_BALL_ID))
      questSetProgress(job, 6);
    else
      job.journalDirty = true;
    return;
  }
  const fight = await questSafespotFight(bot, "witchshouse", form.id === WH_BEAR_NPC ? "bear" : "melee", {
    npcNames: WH_FORMS, anchorTile: WH_SHED_TILE, radius: 8, minFoodHp: 0.5, retreatHp: 0.35, needs: 0, label: String(form.name)
  });
  if (fight === "retreat_low_hp")
    job.data.retreating = true;
}

async function whMakeRoom(bot) {
  if (!isWithinTile(FALADOR_WEST_BANK, 6)) {
    bot.status = "Witch's House: banking for pack space";
    await bot.safeWalkNear(FALADOR_WEST_BANK, 2, "Falador West bank");
    return "in_progress";
  }
  if (await bot.openBankReady()) {
    const keepNames = [...new Set(Inventory.items().filter((i) => i && WH_KEEP_IDS.includes(i.id)).map((i) => i.name))];
    await safeDepositAllExcept(keepNames);
    await bot.closeBankAndSync();
  }
  return "in_progress";
}

async function whLoadout(bot, job, required) {
  const prep = await ensureQuestLoadout(bot, { required, bankTile: FALADOR_WEST_BANK, keepIds: WH_KEEP_IDS });
  if (prep !== "missing_items")
    return "in_progress";
  job.data.misses = (job.data.misses ?? 0) + 1;
  return job.data.misses >= 2 ? "abort_missing_items" : "in_progress";
}

export const WITCHS_HOUSE_QUEST = {
  aioId: "witchshouse",
  name: "Witch's House",
  allowCrossWwm: false,
  side: "east",

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("witchshouse");
    if (isQuestComplete(status))
      return "complete";
    if (await sustainQuestHp(bot, 0.5))
      return "in_progress";
    const progress = status === "not_started" ? 0 : questProgress(job, WH_JOURNAL_STAGES, whHeld(WH_BALL_ID) ? 6 : 1);

    // Out of food in the shed: leave, rest at the bank and start over.
    if (job.data.retreating) {
      job.stage = "retreat";
      if (!await whLeaveGarden(bot, progress >= 6))
        return "in_progress";
      job.data.retreating = false;
      job.data.prepped = false;
    }

    if (progress >= 6 && whHeld(WH_BALL_ID)) {
      job.stage = "return_ball";
      if (await whLeaveGarden(bot, true))
        await talkThrough(bot, "Boy", WH_BOY_TILE, [], { label: "Boy" });
      return "in_progress";
    }

    if (progress < 6 && !job.data.prepped && !whInShed(localTile())) {
      job.stage = "bank_kit";
      if (whInGarden(localTile())) {
        await whLeaveGarden(bot, false);
        return "in_progress";
      }
      const prep = await questPrepCombatAtBank(bot, {
        bankTile: FALADOR_WEST_BANK, keepIds: WH_KEEP_IDS, forceEquipIds: progress < 3 ? [WH_GLOVES_ID] : [],
        required: progress < 3 ? [{ id: WH_GLOVES_ID, qty: 1 }, { id: WH_CHEESE_ID, qty: Math.max(1, Math.min(2, invCountById(WH_CHEESE_ID) + (bot.cachedBankOnly.get(WH_CHEESE_ID) ?? 0))) }] : [],
        optionalFood: 16, minFood: 8, safespotQuest: "witchshouse", label: "Witch's House"
      });
      if (prep === "not_ready")
        return "abort_not_ready";
      if (prep === "missing_items" && (job.data.misses = (job.data.misses ?? 0) + 1) >= 2)
        return "abort_missing_items";
      job.data.prepped = prep === "ready";
      return "in_progress";
    }

    if (progress === 0) {
      job.stage = "talk_boy";
      const res = await talkThrough(bot, "Boy", WH_BOY_TILE, [/^what'?s the matter/i, /^ok, i'?ll see/i], { label: "Boy" });
      if (/thanks (mister|lady)/i.test(whSaid(res)))
        questSetProgress(job, 1);
      return "in_progress";
    }

    const inside = whInGarden(localTile()) || whInShed(localTile());
    if (!inside && !whHeld(WH_DOOR_KEY_ID)) {
      job.stage = "get_door_key";
      if (invFree() === 0)
        return await whMakeRoom(bot);
      await whSearch(bot, { ids: [2867], tile: whAt(2900, 3474), stand: WH_POT_STAND, ops: ["Look-under", "Look under"], gain: WH_DOOR_KEY_ID });
      return "in_progress";
    }
    if (progress < 3)
      return await whOpenBackDoor(bot, job);

    if (progress < 6 && !inside && !job.data.diaryRead) {
      job.stage = "read_diary";
      await whReadDiary(bot, job);
      return "in_progress";
    }
    if (!inside) {
      job.stage = "enter_garden";
      if (progress < 6 && !whHeld(WH_SHED_KEY_ID) && whBanked(bot, WH_SHED_KEY_ID))
        return await whLoadout(bot, job, [{ id: WH_SHED_KEY_ID, qty: 1 }]);
      await whEnterGarden(bot);
      return "in_progress";
    }

    if (progress >= 6) {
      job.stage = "take_ball";
      if (!whInShed(localTile())) {
        if (await whWalkGarden(bot, WH_SHED_STAND))
          await whCrossShedDoor(bot, true, true);
        return "in_progress";
      }
      if (invFree() === 0) {
        const drop = bot.heldFood() ?? Inventory.items().find((i) => i && !WH_KEEP_IDS.includes(i.id));
        if (drop)
          await interactAny(drop, ["Eat", "Drop"]);
      }
      const ball = GroundItems.query().where((g) => g.id === WH_BALL_ID).within(8).nearest();
      if (ball && await interactAny(ball, ["Take"]))
        await Execution.delayUntil(() => whHeld(WH_BALL_ID), 4000);
      else
        await Execution.delayTicks(3); // it comes back after a while
      return "in_progress";
    }

    if (!whHeld(WH_SHED_KEY_ID) && !whInShed(localTile())) {
      job.stage = "get_shed_key";
      if (await whWalkGarden(bot, WH_FOUNTAIN_STAND)) {
        const text = await whSearch(bot, { ids: [2864], tile: whAt(2909, 3470), stand: WH_FOUNTAIN_STAND, ops: ["Check"], gain: WH_SHED_KEY_ID });
        if (!whHeld(WH_SHED_KEY_ID) && !text)
          await Execution.delayTicks(2);
      }
      return "in_progress";
    }
    await whFight(bot, job);
    return "in_progress";
  },

  async onFinish(bot, job, completed) {
    if (!Game.autoRetaliateOn())
      Game.setAutoRetaliate(true);
    for (let i = 0; i < 12 && !completed && (whInShed(localTile()) || whInGarden(localTile())); i++)
      await whLeaveGarden(bot, false);
  }
};
