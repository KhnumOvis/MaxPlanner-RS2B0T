// src/quests/f2pQuick.js: 6 fast 1-QP F2P native quests, driven by the server's quest stages
import { ChatDialog, Equipment, Execution, Game, GroundItems, Inventory, Locs, Npcs, Tile } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isAtReachableTile, isWithinTile, localTile, safeDepositAllExcept, safeWithdrawById, walkNear } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004, FALADOR_WEST_BANK } from "../data/world.js";
import { advanceQuestDialog, climbTransition, findQuestItem, findQuestLoc, questClearFailure, questFightAndLoot, questLootGroundItems, questNoteFailure, questProgress, questSetProgress, sustainQuestHp, talkThrough, useItemOnQuestLoc } from "./helpers.js";

const f2pqLevel = () => localTile()?.level ?? 0;
const f2pqInBox = (t, x0, x1, z0, z1) => !!t && (t.level ?? 0) === 0 && t.x >= x0 && t.x <= x1 && t.z >= z0 && t.z <= z1;

// One bank visit per run: fetches the `wanted` items the bank already holds and clears junk when fewer
// than `minFree` slots are open. Skipped when neither is needed. Returns true once the pack is ready.
async function f2pqPreparePack(bot, job, { wanted = [], keepIds = [], minFree = 0, bankTile }) {
  const wantedSig = `${minFree}:${wanted.map((w) => `${w.id}x${w.qty ?? 1}`).join(",")}`;
  if (job.data.packReady === wantedSig)
    return true;
  const fetch = wanted
    .map(({ id, qty = 1 }) => ({ id, take: Math.min(qty - invCountById(id), bot.cachedBankOnly.get(id) ?? 0) }))
    .filter((w) => w.take > 0);
  if (fetch.length === 0 && invFree() >= minFree) {
    job.data.packReady = wantedSig;
    return true;
  }
  job.stage = "prepare_pack";
  if (f2pqLevel() > 0) {
    await bot.descendUpperFloorIfNeeded(bankTile, true);
    return false;
  }
  if (!isWithinTile(bankTile, 6)) {
    bot.status = "quest prep: walking to the bank";
    await bot.safeWalkNear(bankTile, 2, "quest bank");
    return false;
  }
  if (!await bot.openBankReady()) {
    await Execution.delayTicks(3);
    return false;
  }
  if (invFree() < minFree) {
    const keep = new Set([...keepIds, ...wanted.map((w) => w.id)]);
    const names = Inventory.items().filter((i) => i && keep.has(i.id)).map((i) => i.name);
    await safeDepositAllExcept(["Coins", ...names]);
    await Execution.delayTicks(1);
  }
  for (const { id, take } of fetch)
    await safeWithdrawById(id, take);
  await bot.closeBankAndSync();
  if (invFree() >= minFree && wanted.every(({ id, qty = 1 }) => invCountById(id) >= Math.min(qty, invCountById(id) + (bot.cachedBankOnly.get(id) ?? 0))))
    job.data.packReady = wantedSig;
  return false;
}

// Walks to a tile in the same room as an item spawn and takes the item; waits when it has not respawned.
async function f2pqTakeSpawn(bot, id, stand, label) {
  if (!isAtReachableTile(stand, 1)) {
    bot.status = `walking to ${label}`;
    await bot.safeWalkNear(stand, 0, label); // exact: one tile off can be behind a wall or fence
    return;
  }
  if (!await questLootGroundItems(bot, { ids: [id], anchorTile: stand, radius: 4 }))
    await Execution.delayTicks(3);
}

// Climbs one floor from a tile beside the ladder or stairs. The anchor follows the current floor,
// because distances across floors are infinite.
async function f2pqClimbUp(bot, foot, locNames, label) {
  const lvl = f2pqLevel();
  if (lvl === 0 && !isAtReachableTile(foot, 3)) {
    bot.status = `walking to ${label}`;
    await bot.safeWalkNear(foot, 1, label);
    return false;
  }
  return await climbTransition(bot, {
    locNames, direction: "up", anchorTile: new Tile(foot.x, foot.z, lvl),
    targetCheck: (t) => (t?.level ?? 0) > lvl, radius: 10, label
  });
}

// ----------------------------------------------------------------------------
// 1. Cook's Assistant (1 QP) — gathers egg, milk and flour around Lumbridge
// ----------------------------------------------------------------------------
const CA_EGG_ID = 1944;
const CA_MILK_ID = 1927;
const CA_FLOUR_ID = 1933;
const CA_BUCKET_ID = 1925;
const CA_POT_ID = 1931;
const CA_GRAIN_ID = 1947;
const CA_ALL_IDS = [CA_EGG_ID, CA_MILK_ID, CA_FLOUR_ID, CA_BUCKET_ID, CA_POT_ID, CA_GRAIN_ID];
const CA_COW_IDS = [81, 397, 955];

const CA_COOK_TILE = new Tile(3208, 3214, 0);
const CA_POT_TILE = new Tile(3210, 3213, 0); // the pot stands on the table beside it
const CA_BUCKET_TILE = new Tile(3226, 3293, 0); // the bucket is on the corner crate
const CA_EGG_TILE = new Tile(3229, 3299, 0);
const CA_COW_TILE = new Tile(3255, 3275, 0);
const CA_WHEAT_TILE = new Tile(3161, 3295, 0);
const CA_MILL_F0 = new Tile(3165, 3305, 0);
const CA_MILL_F2 = new Tile(3166, 3307, 2);
const caInMill = (t) => !!t && t.x >= 3162 && t.x <= 3170 && t.z >= 3302 && t.z <= 3311;

async function caGetFlour(bot, job) {
  const data = job.data;
  const canMill = !data.milled && invCountById(CA_POT_ID) > 0 && (data.hopperFull || invCountById(CA_GRAIN_ID) > 0);
  if (f2pqLevel() > 0 && !canMill) {
    await bot.descendUpperFloorIfNeeded(CA_MILL_F0, true);
    return;
  }
  if (invCountById(CA_POT_ID) === 0) {
    job.stage = "gather_pot";
    await f2pqTakeSpawn(bot, CA_POT_ID, CA_POT_TILE, "Pot in the castle kitchen");
    return;
  }

  if (data.milled) {
    job.stage = "empty_flour_bin";
    if (!isAtReachableTile(CA_MILL_F0, 2)) {
      await bot.safeWalkNear(CA_MILL_F0, 1, "Lumbridge windmill");
      return;
    }
    const bin = Locs.query().name("Flour bin").withinOf(CA_MILL_F0, 6).nearest();
    if (bin) {
      bot.status = "Cook's Assistant: emptying the flour bin";
      await interactAny(bin, ["Empty"]);
      await Execution.delayUntil(() => invCountById(CA_FLOUR_ID) > 0, 4000);
    }
    // An empty bin means the grain never went down: mill again.
    if (invCountById(CA_FLOUR_ID) === 0 && questNoteFailure(bot, data, "flour bin", "Cook's Assistant flour bin") >= 3) {
      questClearFailure(data, "flour bin");
      data.milled = false;
    }
    return;
  }

  if (!data.hopperFull && invCountById(CA_GRAIN_ID) === 0) {
    job.stage = "pick_grain";
    if (!isAtReachableTile(CA_WHEAT_TILE, 6)) {
      bot.status = "Cook's Assistant: walking to wheat field";
      await bot.safeWalkNear(CA_WHEAT_TILE, 2, "wheat field");
      return;
    }
    const wheat = Locs.query().name("Wheat").action("Pick").withinOf(CA_WHEAT_TILE, 8).nearest();
    if (wheat) {
      await interactAny(wheat, ["Pick"]);
      await Execution.delayUntil(() => invCountById(CA_GRAIN_ID) > 0, 4500);
    }
    return;
  }

  job.stage = "mill_grain";
  if (f2pqLevel() < 2) {
    await f2pqClimbUp(bot, CA_MILL_F0, ["Ladder"], "Lumbridge windmill ladder");
    return;
  }
  if (!data.hopperFull) {
    const used = await useItemOnQuestLoc(bot, CA_GRAIN_ID, (l) => l && /^hopper$/i.test(String(l.name ?? "")), CA_MILL_F2, { label: "Hopper", radius: 6 });
    // The server remembers grain left in the hopper by an earlier run and then refuses more.
    if (used || questNoteFailure(bot, data, "hopper", "Cook's Assistant hopper") >= 2) {
      questClearFailure(data, "hopper");
      data.hopperFull = true;
    }
    return;
  }
  const ctrl = Locs.query().name("Hopper controls").action("Operate").withinOf(CA_MILL_F2, 6).nearest();
  if (ctrl && await interactAny(ctrl, ["Operate"])) {
    await Execution.delayTicks(4);
    data.hopperFull = false;
    data.milled = true;
  }
}

export const COOKS_ASSISTANT_QUEST = {
  aioId: "cooksassistant",
  name: "Cook's Assistant",
  allowCrossWwm: false,
  side: "east",

  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    if (isQuestComplete(bot.liveQuestStatusByAioId("cooksassistant")))
      return "complete";

    const has = (id) => invCountById(id) > 0;
    const owned = (id) => has(id) || (bot.cachedBankOnly.get(id) ?? 0) > 0;
    const goals = [CA_EGG_ID, CA_MILK_ID, CA_FLOUR_ID];
    const wanted = goals.map((id) => ({ id }));
    if (!owned(CA_MILK_ID))
      wanted.push({ id: CA_BUCKET_ID });
    if (!owned(CA_FLOUR_ID))
      wanted.push({ id: CA_POT_ID });
    const missing = goals.filter((id) => !has(id)).length;
    if (!await f2pqPreparePack(bot, job, { wanted, keepIds: CA_ALL_IDS, minFree: missing > 0 ? missing + 1 : 0, bankTile: BANKS_2004.draynor.tile }))
      return "in_progress";

    if (missing > 0 && has(CA_EGG_ID) && has(CA_MILK_ID)) {
      if (f2pqLevel() > 0 && !caInMill(localTile()))
        await bot.descendUpperFloorIfNeeded(CA_COOK_TILE, true);
      else
        await caGetFlour(bot, job);
      return "in_progress";
    }

    if (f2pqLevel() > 0) {
      await bot.descendUpperFloorIfNeeded(CA_COOK_TILE, true);
      return "in_progress";
    }

    if (missing === 0) {
      job.stage = "deliver_cook";
      // The first talk starts the quest when needed, the next one hands everything over.
      const res = await talkThrough(bot, "Cook", CA_COOK_TILE, [/^what's wrong/i, /^yes, i'll help you/i], { label: "Lumbridge Cook" });
      if (res.talked)
        job.journalDirty = true;
      return "in_progress";
    }

    if (!has(CA_EGG_ID)) {
      job.stage = "gather_egg";
      await f2pqTakeSpawn(bot, CA_EGG_ID, CA_EGG_TILE, "Egg in the Lumbridge chicken coop");
      return "in_progress";
    }

    if (!has(CA_BUCKET_ID)) {
      job.stage = "gather_bucket";
      await f2pqTakeSpawn(bot, CA_BUCKET_ID, CA_BUCKET_TILE, "Bucket by the chicken coop");
      return "in_progress";
    }
    job.stage = "gather_milk";
    if (!f2pqInBox(localTile(), 3243, 3264, 3256, 3297)) {
      bot.status = "Cook's Assistant: walking to the cow field";
      await bot.safeWalkNear(CA_COW_TILE, 2, "Lumbridge cow field");
      return "in_progress";
    }
    // There is no dairy cow in this revision: any cow gives milk when the bucket is used on it.
    const cow = Npcs.query().where((n) => n && CA_COW_IDS.includes(n.id)).withinOf(localTile(), 20).nearest();
    const bucket = findQuestItem(CA_BUCKET_ID);
    if (cow && bucket) {
      bot.status = "Cook's Assistant: milking a cow";
      await bucket.useOn(cow);
      await Execution.delayUntil(() => has(CA_MILK_ID), 6000);
    } else {
      await Execution.delayTicks(3);
    }
    return "in_progress";
  }
};

// ----------------------------------------------------------------------------
// 2. Sheep Shearer (1 QP) — shears sheep and spins 20 balls of wool in Lumbridge
// ----------------------------------------------------------------------------
const SS_SHEARS_ID = 1735;
const SS_WOOL_ID = 1737;
const SS_BALL_ID = 1759;
const SS_WOOLLY_SHEEP_ID = 43; // id 42 is the same sheep after shearing
const SS_FRED_TILE = new Tile(3190, 3273, 0);
const SS_SHEARS_TILE = new Tile(3152, 3306, 0); // by the windmill; none spawn in Fred's house
const SS_SHEEP_TILE = new Tile(3202, 3266, 0);
const SS_WHEEL_F1 = new Tile(3209, 3213, 1);
const SS_STAIRS_F0 = new Tile(3205, 3209, 0);

// Fred banks every ball handed over, so a resumed quest may need fewer than 20.
function ssBallsLeft(job, status) {
  if (status === "not_started")
    return 20;
  const m = /need to collect (\d+) more/i.exec(job.journalText || "");
  return m ? Number(m[1]) : job.data.ballsLeft ?? 20;
}

async function ssDeliver(bot, job, left) {
  const before = invCountById(SS_BALL_ID);
  const res = await talkThrough(bot, "Fred the Farmer", SS_FRED_TILE, [/^i'm looking for a quest/i, /^yes okay/i], { label: "Fred the Farmer" });
  if (!res.talked)
    return;
  job.journalDirty = true;
  const text = res.texts.join(" ");
  if (!/give 'em here/i.test(text))
    return;
  // Fred takes the balls one at a time with the chat box shut, then speaks again to finish.
  // Walking off before that loses the reward dialogue.
  if (!/pay you then|got so far/i.test(text)) {
    for (let i = 0; i < 12 && !bot.hasUrgentQmInterrupt(); i++) {
      bot.status = "Sheep Shearer: handing over balls of wool";
      if (await Execution.delayUntil(() => ChatDialog.isOpen(), 6000))
        break;
    }
    await advanceQuestDialog(bot, [], { label: "Fred the Farmer (payment)" });
  }
  await Execution.delayTicks(2);
  job.data.ballsLeft = Math.max(1, left - (before - invCountById(SS_BALL_ID)));
  job.journalText = ""; // the old count is stale until the journal is read again
}

async function ssSpin(bot) {
  // Using wool on the wheel spins one ball at once, without a menu.
  for (let misses = 0; misses < 2 && invCountById(SS_WOOL_ID) > 0 && !bot.hasUrgentQmInterrupt();) {
    const wool = findQuestItem(SS_WOOL_ID);
    const wheel = Locs.query().name("Spinning wheel").withinOf(SS_WHEEL_F1, 8).nearest();
    if (!wool || !wheel)
      return;
    const before = invCountById(SS_BALL_ID);
    bot.status = `Sheep Shearer: spinning wool (${before} spun)`;
    await wool.useOn(wheel);
    await Execution.delayUntil(() => invCountById(SS_BALL_ID) > before, 3500);
    misses = invCountById(SS_BALL_ID) > before ? 0 : misses + 1;
  }
}

export const SHEEP_SHEARER_QUEST = {
  aioId: "sheepshearer",
  name: "Sheep Shearer",
  allowCrossWwm: false,
  side: "east",

  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("sheepshearer");
    if (isQuestComplete(status))
      return "complete";

    const left = ssBallsLeft(job, status);
    const balls = invCountById(SS_BALL_ID);
    const wool = invCountById(SS_WOOL_ID);
    const banked = (id) => bot.cachedBankOnly.get(id) ?? 0;
    const spun = Math.min(left, balls + banked(SS_BALL_ID));
    const wanted = [{ id: SS_BALL_ID, qty: left }, { id: SS_WOOL_ID, qty: left - spun }];
    if (spun + wool + banked(SS_WOOL_ID) < left)
      wanted.push({ id: SS_SHEARS_ID });
    const minFree = Math.max(0, left - balls - wool) + (invCountById(SS_SHEARS_ID) > 0 ? 0 : 1);
    if (!await f2pqPreparePack(bot, job, { wanted, keepIds: [SS_SHEARS_ID], minFree, bankTile: BANKS_2004.draynor.tile }))
      return "in_progress";

    if (balls < left && balls + wool >= left) {
      job.stage = "spin_wool";
      const lvl = f2pqLevel();
      if (lvl === 0) {
        await f2pqClimbUp(bot, SS_STAIRS_F0, ["Staircase"], "Lumbridge Castle stairs");
        return "in_progress";
      }
      if (lvl > 1 || !isWithinTile(SS_WHEEL_F1, 14)) {
        await bot.descendUpperFloorIfNeeded(lvl > 1 ? SS_WHEEL_F1 : SS_STAIRS_F0, true);
        return "in_progress";
      }
      if (!isAtReachableTile(SS_WHEEL_F1, 2)) {
        await walkNear(SS_WHEEL_F1, 1, false); // opens the spinning room's door
        return "in_progress";
      }
      await ssSpin(bot);
      return "in_progress";
    }

    if (f2pqLevel() > 0) {
      await bot.descendUpperFloorIfNeeded(SS_FRED_TILE, true);
      return "in_progress";
    }

    if (balls >= left) {
      job.stage = "deliver_fred";
      await ssDeliver(bot, job, left);
      return "in_progress";
    }

    const shears = findQuestItem(SS_SHEARS_ID);
    if (!shears) {
      job.stage = "pickup_shears";
      await f2pqTakeSpawn(bot, SS_SHEARS_ID, SS_SHEARS_TILE, "Shears by the windmill");
      return "in_progress";
    }

    job.stage = "shear_sheep";
    if (!f2pqInBox(localTile(), 3193, 3212, 3257, 3276)) {
      bot.status = `Sheep Shearer: walking to sheep pen (${balls + wool}/${left})`;
      await bot.safeWalkNear(SS_SHEEP_TILE, 2, "Lumbridge sheep pen");
      return "in_progress";
    }
    // Sheep have no Shear option in this revision: the shears are used on them, and one in four escapes.
    const sheep = Npcs.query().where((n) => n && n.id === SS_WOOLLY_SHEEP_ID).withinOf(SS_SHEEP_TILE, 13).nearest();
    if (!sheep) {
      await Execution.delayTicks(3);
      return "in_progress";
    }
    bot.status = `Sheep Shearer: shearing sheep (${balls + wool}/${left})`;
    await shears.useOn(sheep);
    await Execution.delayUntil(() => invCountById(SS_WOOL_ID) > wool, 4000);
    if (ChatDialog.isOpen())
      await advanceQuestDialog(bot, [], { label: "Shearing" });
    return "in_progress";
  }
};

// ----------------------------------------------------------------------------
// 3. Doric's Quest (1 QP) — delivers 6 Clay, 4 Copper ore, 2 Iron ore
// ----------------------------------------------------------------------------
const DQ_DORIC_TILE = new Tile(2951, 3451, 0);
const DQ_ORES = [{ id: 434, qty: 6 }, { id: 436, qty: 4 }, { id: 440, qty: 2 }];

export const DORICS_QUEST = {
  aioId: "doricsquest",
  name: "Doric's Quest",
  allowCrossWwm: false,
  side: "east",

  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    if (isQuestComplete(bot.liveQuestStatusByAioId("doricsquest")))
      return "complete";

    const lacking = DQ_ORES.reduce((sum, { id, qty }) => sum + Math.max(0, qty - invCountById(id)), 0);
    if (!await f2pqPreparePack(bot, job, { wanted: DQ_ORES, minFree: lacking, bankTile: FALADOR_WEST_BANK }))
      return "in_progress";
    if (lacking > 0)
      return "abort_missing_items";
    if (f2pqLevel() > 0) {
      await bot.descendUpperFloorIfNeeded(DQ_DORIC_TILE, true);
      return "in_progress";
    }

    job.stage = "talk_doric";
    const res = await talkThrough(bot, "Doric", DQ_DORIC_TILE, [
      /^i wanted to use your anvils/i,
      /^yes, i will get you materials/i
    ], { label: "Doric" });
    if (res.talked)
      job.journalDirty = true;
    return "in_progress";
  }
};

// ----------------------------------------------------------------------------
// 4. Witch's Potion (1 QP) — Hetty in Rimmington (Burnt meat, Eye of newt, Onion, Rat's tail)
// ----------------------------------------------------------------------------
const WP_EYE_ID = 221;
const WP_MEAT_ID = 2146;
const WP_ONION_ID = 1957;
const WP_TAIL_ID = 300;
const WP_RAT_NPC_ID = 47;
const WP_HETTY_TILE = new Tile(2968, 3205, 0);
const WP_CAULDRON = Object.freeze({ ids: [2024], tile: new Tile(2967, 3205, 0), tolerance: 1, nameRe: /^cauldron$/i });
const WP_RAT_TILE = new Tile(2956, 3203, 0); // inside the rats' house, west of Hetty
const WP_ONION_TILE = new Tile(2951, 3251, 0);

// Server stages (quest_hetty.constant): 1 started, 2 ingredients given.
const WP_JOURNAL_STAGES = [
  [2, /should drink from the cauldron/],
  [1, /needs me to bring her the following/]
];

async function wpTalkHetty(bot, job) {
  const res = await talkThrough(bot, "Hetty", WP_HETTY_TILE, [
    /^i am in search of a quest/i,
    /^yes help me become one/i
  ], { label: "Hetty" });
  if (!res.talked)
    return;
  job.journalDirty = true;
  const text = res.texts.join(" ");
  if (/now drink from the cauldron|going to drink the potion/i.test(text))
    questSetProgress(job, 2);
  else if (/go and get them|have you found the things/i.test(text))
    questSetProgress(job, 1);
}

export const WITCHS_POTION_QUEST = {
  aioId: "witchspotion",
  name: "Witch's Potion",
  allowCrossWwm: false,
  side: "east",

  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("witchspotion");
    if (isQuestComplete(status))
      return "complete";

    const started = status !== "not_started";
    const progress = started ? questProgress(job, WP_JOURNAL_STAGES, 0) : 0;
    if (f2pqLevel() > 0) {
      await bot.descendUpperFloorIfNeeded(WP_HETTY_TILE, true);
      return "in_progress";
    }

    if (progress === 2) {
      job.stage = "drink_cauldron";
      if (!isAtReachableTile(WP_HETTY_TILE, 1)) {
        await bot.safeWalkNear(WP_HETTY_TILE, 1, "Hetty's cauldron");
        return "in_progress";
      }
      const cauldron = findQuestLoc(WP_CAULDRON);
      if (!cauldron) {
        questNoteFailure(bot, job.data, "cauldron", "Witch's Potion cauldron");
        return "in_progress";
      }
      bot.status = "Witch's Potion: drinking from cauldron";
      await interactAny(cauldron, ["Drink From"]);
      await Execution.delayUntil(() => ChatDialog.isOpen(), 5000);
      // The quest only completes once this message has been clicked through.
      const res = await advanceQuestDialog(bot, [], { label: "Hetty's cauldron" });
      if (/give it a miss/i.test(res.texts.join(" ")))
        questSetProgress(job, 1);
      job.journalDirty = true;
      await Execution.delayTicks(2);
      return "in_progress";
    }

    // Journal unreadable after a restart: Hetty's greeting tells which stage this is.
    if (started && progress === 0) {
      job.stage = "ask_hetty";
      await wpTalkHetty(bot, job);
      return "in_progress";
    }

    const has = (id) => invCountById(id) > 0;
    // Rats drop no tail while one is in the bank, so a banked tail has to be fetched.
    const wanted = [WP_EYE_ID, WP_MEAT_ID, WP_ONION_ID, WP_TAIL_ID].map((id) => ({ id }));
    if (!await f2pqPreparePack(bot, job, { wanted, minFree: wanted.filter((w) => !has(w.id)).length, bankTile: BANKS_2004.draynor.tile }))
      return "in_progress";
    if (!has(WP_EYE_ID) || !has(WP_MEAT_ID))
      return "abort_missing_items";

    if (!has(WP_ONION_ID)) {
      job.stage = "pick_onion";
      if (!isWithinTile(WP_ONION_TILE, 6)) {
        await bot.safeWalkNear(WP_ONION_TILE, 2, "Rimmington onion patch");
        return "in_progress";
      }
      const onion = Locs.query().name("Onion").action("Pick").withinOf(WP_ONION_TILE, 8).nearest();
      if (onion) {
        await interactAny(onion, ["Pick"]);
        await Execution.delayUntil(() => has(WP_ONION_ID), 4000);
      }
      return "in_progress";
    }

    // Rats only drop their tail once the quest has been started.
    if (started && !has(WP_TAIL_ID)) {
      job.stage = "kill_rat";
      if (!f2pqInBox(localTile(), 2953, 2959, 3202, 3205)) {
        await bot.safeWalkNear(WP_RAT_TILE, 1, "Rimmington rat house");
        return "in_progress";
      }
      await questFightAndLoot(bot, {
        npcNames: ["Rat"], npcIds: [WP_RAT_NPC_ID], anchorTile: WP_RAT_TILE, radius: 5,
        lootIds: [WP_TAIL_ID], minFoodHp: 0.45, retreatHp: 0.20, needs: "nothing", label: "Rat (Rat's tail)"
      });
      return "in_progress";
    }

    job.stage = started ? "deliver_hetty" : "start_hetty";
    await wpTalkHetty(bot, job);
    return "in_progress";
  }
};

// ----------------------------------------------------------------------------
// 5. Imp Catcher (1 QP) — Wizard Mizgog (Red, Yellow, Black, White beads; hunts Imps if missing)
// ----------------------------------------------------------------------------
const IC_STAIRS_F0 = new Tile(3105, 3160, 0);
const IC_MIZGOG_F2 = new Tile(3103, 3163, 2);
// Imps per place from the 289 spawn list. They teleport up to 20 tiles.
const IC_IMP_SITES = [
  { tile: new Tile(3012, 3310, 0), capacity: 3, label: "south of Falador" },
  { tile: new Tile(3227, 3294, 0), capacity: 2, label: "north of Lumbridge" },
  { tile: new Tile(3076, 3498, 0), capacity: 2, label: "west of Edgeville" },
  { tile: new Tile(3238, 3390, 0), capacity: 1, label: "south-east Varrock" },
  { tile: new Tile(3246, 3458, 0), capacity: 1, label: "north-east Varrock" },
  { tile: new Tile(2632, 3222, 0), capacity: 4, label: "south of Ardougne" },
  { tile: new Tile(2612, 3126, 0), capacity: 4, label: "north-east of Yanille" }
];
const IC_IMP_RADIUS = 30;
const IC_IMP_NPC_ID = 708;
const IC_BEADS = [1470, 1472, 1474, 1476];

export const IMP_CATCHER_QUEST = {
  aioId: "impcatcher",
  name: "Imp Catcher",
  allowCrossWwm: false,
  side: "east",

  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    if (isQuestComplete(bot.liveQuestStatusByAioId("impcatcher")))
      return "complete";

    const missingBeads = IC_BEADS.filter((id) => invCountById(id) === 0);
    if (!await f2pqPreparePack(bot, job, { wanted: IC_BEADS.map((id) => ({ id })), minFree: missingBeads.length, bankTile: BANKS_2004.draynor.tile }))
      return "in_progress";

    if (missingBeads.length > 0) {
      job.stage = "hunt_imps";
      if (f2pqLevel() > 0) {
        await bot.descendUpperFloorIfNeeded(IC_IMP_SITES[0].tile, true);
        return "in_progress";
      }
      const loot = GroundItems.query().where((g) => missingBeads.includes(g.id)).within(12).nearest();
      const { site, crowded } = bot.pickSharedSite(job, "hunt:Imp", IC_IMP_SITES, { busy: Game.inCombat() || !!loot });
      if (!site)
        return crowded ? "abort_crowded" : "abort_not_ready";
      if (!isWithinTile(site.tile, IC_IMP_RADIUS)) {
        await bot.safeWalkNear(site.tile, 3, `imps ${site.label}`);
        return "in_progress";
      }
      const fight = await questFightAndLoot(bot, {
        npcNames: ["Imp"], npcIds: [IC_IMP_NPC_ID], anchorTile: site.tile, radius: IC_IMP_RADIUS,
        lootIds: missingBeads, minFoodHp: 0.45, retreatHp: 0.20, needs: "nothing", label: `Imps (${4 - missingBeads.length}/4 beads)`
      });
      bot.noteSharedSite(job, fight !== "no_target");
      return "in_progress";
    }

    bot.releaseSharedSite(job);
    job.stage = "talk_mizgog";
    if (f2pqLevel() > 0 && !isWithinTile(new Tile(IC_STAIRS_F0.x, IC_STAIRS_F0.z, f2pqLevel()), 14)) {
      await bot.descendUpperFloorIfNeeded(IC_STAIRS_F0, true);
      return "in_progress";
    }
    if (f2pqLevel() < 2) {
      await f2pqClimbUp(bot, IC_STAIRS_F0, ["Staircase"], "Wizards' Tower stairs");
      return "in_progress";
    }
    const res = await talkThrough(bot, "Wizard Mizgog", IC_MIZGOG_F2, [
      /^give me a quest please/i,
      /^give me a quest!/i
    ], { label: "Wizard Mizgog" });
    if (res.talked)
      job.journalDirty = true;
    return "in_progress";
  },

  async onFinish(bot) {
    if (f2pqLevel() > 0)
      await bot.descendUpperFloorIfNeeded(BANKS_2004.draynor.tile, true);
  }
};

// ----------------------------------------------------------------------------
// 6. The Restless Ghost (1 QP) — no required items, 1,125 Prayer XP
// ----------------------------------------------------------------------------
const RG_AMULET_ID = 552;
const RG_SKULL_ID = 553;
const RG_AMULET_NAME = "Ghostspeak amulet";
const RG_COFFIN_SHUT_ID = 2145;
const RG_COFFIN_OPEN_ID = 2146;
const RG_AERECK_TILE = new Tile(3243, 3206, 0);
const RG_URHNEY_TILE = new Tile(3235, 3154, 0);
const RG_CRYPT_TILE = new Tile(3248, 3194, 0);
const RG_COFFIN_TILE = new Tile(3249, 3192, 0);
const RG_TOWER_LADDER_TOP = new Tile(3104, 3162, 0);
const RG_TOWER_LADDER_BOT = new Tile(3104, 9576, 0);
const RG_SKULL_TILE = new Tile(3120, 9567, 0); // lies on the floor; there is no altar to search
const rgIsInBasement = (t) => !!t && t.z >= 9540 && t.z <= 9600 && t.x >= 3090 && t.x <= 3140;
const rgIsInCrypt = (t) => f2pqInBox(t, 3247, 3252, 3190, 3195);

// Server stages (quest_priest.constant): 1 started, 2 has the amulet, 3 ghost spoken to, 4 skull taken.
const RG_JOURNAL_STAGES = [
  [4, /should take the skull back/],
  [3, /should go and search the wizard/],
  [2, /should talk to the ghost/],
  [1, /should find father urhney/]
];

const rgFindCoffin = (id) => findQuestLoc({ ids: [id], tile: RG_COFFIN_TILE, tolerance: 1 });

async function rgTalkUrhney(bot, job) {
  job.stage = "talk_urhney";
  const res = await talkThrough(bot, "Father Urhney", RG_URHNEY_TILE, [
    /^father aereck sent me/i,
    /^he's got a ghost haunting/i,
    /^i've lost the amulet/i
  ], { label: "Father Urhney" });
  if (!res.talked)
    return;
  job.journalDirty = true;
  if (invCountById(RG_AMULET_ID) > 0 && /take this amulet/i.test(res.texts.join(" ")))
    questSetProgress(job, 2);
}

async function rgTalkGhost(bot, job) {
  job.stage = "talk_ghost";
  if (!Equipment.contains(RG_AMULET_NAME)) {
    await Equipment.equip(RG_AMULET_NAME);
    await Execution.delayTicks(2);
    return;
  }
  const findGhost = () => Npcs.query().name("Restless ghost").within(8).nearest();
  if (!findGhost()) {
    // Opening the coffin raises the ghost for a minute; searching the open coffin raises it again.
    const coffin = rgFindCoffin(RG_COFFIN_OPEN_ID) ?? rgFindCoffin(RG_COFFIN_SHUT_ID);
    if (!coffin) {
      questNoteFailure(bot, job.data, "coffin", "The Restless Ghost coffin");
      return;
    }
    await interactAny(coffin, coffin.id === RG_COFFIN_OPEN_ID ? ["Search"] : ["Open"]);
    await Execution.delayUntil(() => !!findGhost(), 4000);
    await advanceQuestDialog(bot, [], { label: "Ghost's coffin" });
    return;
  }
  const res = await talkThrough(bot, "Restless ghost", RG_CRYPT_TILE, [/^yep, now tell me/i], { label: "Restless ghost" });
  if (!res.talked)
    return;
  job.journalDirty = true;
  const text = res.texts.join(" ");
  if (/i have found it/i.test(text))
    questSetProgress(job, 4);
  else if (/dull being a ghost|doing finding my skull/i.test(text))
    questSetProgress(job, 3);
}

async function rgTakeSkull(bot, job) {
  job.stage = "get_skull";
  if (!rgIsInBasement(localTile())) {
    await climbTransition(bot, {
      locNames: ["Ladder"], direction: "down", anchorTile: RG_TOWER_LADDER_TOP,
      targetCheck: rgIsInBasement, radius: 8, label: "Wizards' Tower basement ladder"
    });
    return;
  }
  if (!isAtReachableTile(RG_SKULL_TILE, 1)) {
    bot.status = "The Restless Ghost: walking to the skull";
    await walkNear(RG_SKULL_TILE, 1, false);
    return;
  }
  // Taking it wakes a level 13 skeleton, so leave straight away afterwards.
  if (await questLootGroundItems(bot, { ids: [RG_SKULL_ID], anchorTile: RG_SKULL_TILE, radius: 3 })) {
    questSetProgress(job, 4);
    return;
  }
  const res = await advanceQuestDialog(bot, [], { label: "Ghost's skull" });
  if (/no reason to take it/i.test(res.texts.join(" ")))
    questSetProgress(job, 2);
  else
    await Execution.delayTicks(3);
}

async function rgReturnSkull(bot, job) {
  job.stage = "return_skull";
  if (!rgFindCoffin(RG_COFFIN_OPEN_ID)) {
    const shut = rgFindCoffin(RG_COFFIN_SHUT_ID);
    if (shut) {
      await interactAny(shut, ["Open"]);
      await Execution.delayUntil(() => !!rgFindCoffin(RG_COFFIN_OPEN_ID), 4000);
    } else {
      questNoteFailure(bot, job.data, "coffin", "The Restless Ghost coffin");
    }
    return;
  }
  await useItemOnQuestLoc(bot, RG_SKULL_ID, (l) => l && l.id === RG_COFFIN_OPEN_ID, RG_CRYPT_TILE, { label: "Ghost's coffin", radius: 6 });
  await advanceQuestDialog(bot, [], { label: "Ghost's coffin" });
  await Execution.delayTicks(2);
  job.journalDirty = true;
}

export const RESTLESS_GHOST_QUEST = {
  aioId: "restlessghost",
  name: "The Restless Ghost",
  allowCrossWwm: false,
  side: "east",

  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("restlessghost");
    if (isQuestComplete(status))
      return "complete";

    const has = (id) => invCountById(id) > 0;
    const owned = (id) => has(id) || (bot.cachedBankOnly.get(id) ?? 0) > 0;
    const hasAmulet = has(RG_AMULET_ID) || Equipment.contains(RG_AMULET_NAME);
    let progress = 0;
    if (status !== "not_started")
      progress = owned(RG_SKULL_ID) ? 4 : questProgress(job, RG_JOURNAL_STAGES, hasAmulet || owned(RG_AMULET_ID) ? 2 : 1);

    if (progress >= 3 && !owned(RG_SKULL_ID)) {
      // A pack without room would wake the skeleton and still leave the skull behind.
      if (rgIsInBasement(localTile()) ? invFree() > 0 : await f2pqPreparePack(bot, job, { minFree: 1, bankTile: BANKS_2004.draynor.tile })) {
        if (f2pqLevel() > 0)
          await bot.descendUpperFloorIfNeeded(RG_TOWER_LADDER_TOP, true);
        else
          await rgTakeSkull(bot, job);
        return "in_progress";
      }
      if (!rgIsInBasement(localTile()))
        return "in_progress";
      job.data.packReady = false;
    }

    if (rgIsInBasement(localTile())) {
      job.stage = "leave_basement";
      await climbTransition(bot, {
        locNames: ["Ladder"], direction: "up", anchorTile: RG_TOWER_LADDER_BOT,
        targetCheck: (t) => !!t && !rgIsInBasement(t), radius: 10, label: "Wizards' Tower basement ladder"
      });
      return "in_progress";
    }

    // Father Urhney replaces a lost amulet, but not one that is sitting in the bank.
    const wanted = progress === 4 ? [{ id: RG_SKULL_ID }] : hasAmulet ? [] : [{ id: RG_AMULET_ID }];
    if (!await f2pqPreparePack(bot, job, { wanted, keepIds: [RG_AMULET_ID], minFree: wanted.some((w) => !has(w.id)) ? 1 : 0, bankTile: BANKS_2004.draynor.tile }))
      return "in_progress";
    if (f2pqLevel() > 0) {
      await bot.descendUpperFloorIfNeeded(RG_AERECK_TILE, true);
      return "in_progress";
    }

    if (progress === 0) {
      job.stage = "talk_aereck";
      const res = await talkThrough(bot, "Father Aereck", RG_AERECK_TILE, [/^i'm looking for a quest/i], { label: "Father Aereck" });
      if (res.talked)
        job.journalDirty = true;
      return "in_progress";
    }
    if (progress < 4 && !hasAmulet) {
      await rgTalkUrhney(bot, job);
      return "in_progress";
    }
    if (!rgIsInCrypt(localTile())) {
      job.stage = "walk_crypt";
      await bot.safeWalkNear(RG_CRYPT_TILE, 1, "Lumbridge graveyard crypt");
      return "in_progress";
    }
    if (progress === 4)
      await rgReturnSkull(bot, job);
    else
      await rgTalkGhost(bot, job);
    return "in_progress";
  }
};
