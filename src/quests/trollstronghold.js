// src/quests/trollstronghold.js: Native Troll Stronghold — driven by the server's own quest stages
import { ChatDialog, Equipment, Execution, Game, Locs, Npcs, Prayer, Skills, Tile, Traversal } from "@rs2b0t/api";
import { interactAny, invCoins, invCountById, invFree, isWithinTile, localTile, planarDist } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { FALADOR_WEST_BANK } from "../data/world.js";
import { burthorpeGoTo, burthorpeZone, crossQuestObstacle } from "./deathplateau.js";
import { PROTECT_MISSILES, advanceQuestDialog, questFitForFight, questPrepCombatAtBank, questProgress, questProtect, questSetProgress, sustainQuestHp, talkThrough } from "./helpers.js";
import { questSafespotFight } from "./safespot.js";

const TS_BOOTS_ID = 3105;
const TS_PRISON_KEY_ID = 3135;
const TS_GODRIC_KEY_ID = 3136; // "Cell key 1", carried by Twig; Berry's key 2 only frees Eadgar
const TS_KEY_IDS = [TS_PRISON_KEY_ID, TS_GODRIC_KEY_ID];
const TS_BOOTS_PRICE = 12;

const TS_DENULTH_TILE = new Tile(2896, 3529, 0);
const TS_DUNSTAN_TILE = new Tile(2919, 3574, 0);
const TS_TENZING_TILE = new Tile(2820, 3556, 0);
const TS_DAD_TILE = new Tile(2911, 3612, 0);
const TS_DAD_ID = 1125;
const TS_ALTAR_ID = 410;
const TS_ALTAR_TILE = new Tile(2925, 3482, 0);
const TS_GENERAL_IDS = [1115, 1116, 1117];
const TS_GENERAL_TILES = [new Tile(2832, 10086, 2), new Tile(2829, 10099, 2), new Tile(2823, 10073, 2)];
const TS_TWIG_TILE = new Tile(2833, 10079, 0);
const TS_TWIG_IDS = [1126, 1128]; // awake, asleep

const TS_JOURNAL_STAGES = [
  [40, /i'?ve rescued godric/],
  [30, /i have found my way into the prison/],
  [20, /i have defeated the troll champion/],
  [10, /i promised denulth that i would rescue/]
];

// Every area on the way is closed off by an obstacle that has to be clicked. `on` leads towards the
// prison, `back` towards Burthorpe.
const TS_ROCKS_SOUTH = { ids: [3748], tile: new Tile(2857, 3612, 0), ops: ["Climb"], label: "rocks above the secret path" };
const TS_CAVE_SOUTH = { ids: [3757], tile: new Tile(2903, 3644, 0), ops: ["Enter"], tolerance: 2, label: "mountain pass cave (south)" };
const TS_ARENA_WEST = { ids: [3782, 3783], tile: new Tile(2897, 3618, 0), ops: ["Open"], label: "troll arena entrance" };
const TS_ARENA_NORTH = { ids: [3785, 3786], tile: new Tile(2916, 3629, 0), ops: ["Open"], label: "troll arena exit" };
const TS_STRONGHOLD_DOOR = { ids: [3771], tile: new Tile(2839, 3689, 0), ops: ["Enter"], tolerance: 2, label: "Troll Stronghold entrance" };
const TS_LINKS = {
  path: { on: [TS_ROCKS_SOUTH, new Tile(2857, 3611, 0)] },
  ledge: {
    on: [{ ids: [3790], tile: new Tile(2859, 3626, 0), ops: ["Climb"], label: "rocks east of the ledge" }, new Tile(2858, 3626, 0)],
    back: [TS_ROCKS_SOUTH, new Tile(2857, 3613, 0)]
  },
  gully: {
    on: [{ ids: [3791], tile: new Tile(2878, 3622, 0), ops: ["Climb"], label: "rocks before the arena" }, new Tile(2877, 3622, 0)],
    back: [{ ids: [3791], tile: new Tile(2860, 3626, 0), ops: ["Climb"], label: "rocks west of the gully" }, new Tile(2861, 3626, 0)]
  },
  approach: {
    on: [TS_ARENA_WEST, new Tile(2896, 3618, 0)],
    back: [{ ids: [3790], tile: new Tile(2879, 3622, 0), ops: ["Climb"], label: "rocks before the arena" }, new Tile(2880, 3622, 0)]
  },
  arena: { on: [TS_ARENA_NORTH, new Tile(2916, 3628, 0)], back: [TS_ARENA_WEST, new Tile(2897, 3618, 0)] },
  arena_north: { on: [TS_CAVE_SOUTH, new Tile(2904, 3643, 0)], back: [TS_ARENA_NORTH, new Tile(2916, 3630, 0)] },
  pass: {
    on: [{ ids: [3758], tile: new Tile(2906, 10036, 0), ops: ["Exit"], tolerance: 2, label: "mountain pass north exit" }, new Tile(2907, 10035, 0)],
    back: [{ ids: [3758], tile: new Tile(2906, 10017, 0), ops: ["Exit"], tolerance: 2, label: "mountain pass south exit" }, new Tile(2907, 10019, 0)]
  },
  trollheim: {
    on: [TS_STRONGHOLD_DOOR, new Tile(2840, 3690, 0)],
    back: [{ ids: [3757], tile: new Tile(2907, 3652, 0), ops: ["Enter"], tolerance: 2, label: "mountain pass cave (north)" }, new Tile(2908, 3654, 0)]
  },
  upper: {
    on: [{ ids: [3789], tile: new Tile(2843, 10108, 2), ops: ["Climb-down"], label: "stronghold stairs (upper floor)" }, new Tile(2842, 10107, 2)],
    back: [{ ids: [3772, 3773, 3774], tile: new Tile(2838, 10090, 2), ops: ["Leave", "Use"], label: "stronghold exit" }, new Tile(2837, 10090, 2)]
  },
  middle: {
    on: [{ ids: [3780, 3781], tile: new Tile(2848, 10107, 1), ops: ["Unlock", "Open"], label: "prison door" }, new Tile(2847, 10107, 1)],
    back: [{ ids: [3788], tile: new Tile(2842, 10108, 1), ops: ["Climb-up"], label: "stronghold stairs (middle floor)" }, new Tile(2841, 10108, 1)]
  },
  prison_stairs: { on: [{ ids: [3789], tile: new Tile(2852, 10107, 1), ops: ["Climb-down"], label: "prison stairs" }, new Tile(2851, 10107, 1)] },
  prison: { back: [{ ids: [3761], tile: new Tile(2823, 10048, 0), ops: ["Open"], tolerance: 2, label: "stronghold back exit" }, new Tile(2824, 10050, 0)] },
  back_door: { on: [{ ids: [3748], tile: new Tile(2833, 3628, 0), ops: ["Climb"], label: "rocks below the back exit" }, new Tile(2833, 3629, 0)] }
};
// These lead the same way whichever direction we are heading.
TS_LINKS.prison_stairs.back = TS_LINKS.prison_stairs.on;
TS_LINKS.back_door.back = TS_LINKS.back_door.on;

// Neighbouring areas meet with no gap: a tile in between would read as Burthorpe while climbing over.
const TS_AREAS = [
  ["ledge", 2833, 2859, 3613, 3628], ["gully", 2860, 2878, 3620, 3627], ["approach", 2879, 2896, 3618, 3623],
  ["arena", 2897, 2924, 3598, 3628], ["arena_north", 2900, 2919, 3629, 3643], ["trollheim", 2830, 2916, 3654, 3725],
  ["back_door", 2822, 2834, 3629, 3646], ["pass", 2890, 2920, 10010, 10045]
];

function tsZone(t) {
  if (!t)
    return "town";
  const level = t.level ?? 0;
  if (t.x >= 2815 && t.x <= 2865 && t.z >= 10040 && t.z <= 10120) {
    if (level === 2)
      return "upper";
    if (level === 1)
      return t.x >= 2848 && t.z >= 10104 ? "prison_stairs" : "middle";
    return "prison";
  }
  const area = level === 0 ? TS_AREAS.find(([, x0, x1, z0, z1]) => t.x >= x0 && t.x <= x1 && t.z >= z0 && t.z <= z1) : null;
  return area ? area[0] : burthorpeZone(t);
}

const tsHas = (id) => invCountById(id) > 0;
const tsWearsBoots = () => Equipment.contains("Climbing boots");
const tsOwnsBoots = (bot) => tsWearsBoots() || tsHas(TS_BOOTS_ID) || (bot.cachedBankOnly.get(TS_BOOTS_ID) ?? 0) > 0;
const tsInTrollLand = (zone) => zone in TS_LINKS && zone !== "path";

function tsProgress(job) {
  return questProgress(job, TS_JOURNAL_STAGES, tsHas(TS_GODRIC_KEY_ID) ? 30 : tsHas(TS_PRISON_KEY_ID) ? 20 : 10);
}

// The way past the thrower trolls, from the pass to the stronghold door. Their rocks take off most of an
// account's hitpoints in one uninterrupted walk, so go in short legs and eat in between.
const TS_THROWER_LEGS = [
  new Tile(2908, 3654, 0), new Tile(2913, 3676, 0), new Tile(2888, 3702, 0), new Tile(2868, 3683, 0),
  new Tile(2858, 3664, 0), new Tile(2857, 3685, 0), new Tile(2840, 3690, 0)
];

// True once the next obstacle is close enough to click.
async function tsPassThrowers(bot, direction) {
  const legs = direction === "on" ? TS_THROWER_LEGS : [...TS_THROWER_LEGS].reverse();
  const here = localTile();
  const at = legs.reduce((best, t, i) => (planarDist(here, t) < planarDist(here, legs[best]) ? i : best), 0);
  if (at === legs.length - 1)
    return true;
  const thrower = Npcs.query().name("Thrower Troll").within(14).nearest();
  await questProtect(thrower ? PROTECT_MISSILES : null);
  bot.status = "Troll Stronghold: running past the thrower trolls";
  await Traversal.walkResilient(legs[at + 1], { radius: 3, attempts: 1, timeoutMs: 8000 });
  return false;
}

async function tsTravel(bot, job, direction) {
  const zone = tsZone(localTile());
  const link = TS_LINKS[zone]?.[direction];
  if (!link)
    return false;
  if (zone === "trollheim" && !await tsPassThrowers(bot, direction))
    return false;
  return await crossQuestObstacle(bot, job, link[0], link[1], (t) => tsZone(t) !== zone);
}

async function tsTeleportOut(bot, dest) {
  const tele = bot.bestAnyTeleportFor(dest, true);
  if (tele?.kind === "spell")
    return await bot.castSpellbookTeleport(tele.spellKey);
  if (tele?.kind === "jewelry")
    return await bot.rubTeleportJewelry(tele.familyKey, tele.destKey);
  return false;
}

// One step back towards Burthorpe; true once on the town side of Tenzing's hut.
async function tsLeave(bot, job, dest) {
  if (tsInTrollLand(tsZone(localTile()))) {
    if (!await tsTeleportOut(bot, dest))
      await tsTravel(bot, job, "back");
    return false;
  }
  return await burthorpeGoTo(bot, job, "town");
}

// Handles dialogue that a fight or door opened by itself; Dad's surrender is the proof that he is beaten.
async function tsAdvanceDialog(bot, job) {
  const res = await advanceQuestDialog(bot, [/i'?ll be going now/i, /accept your challenge/i], { label: "Troll Stronghold" });
  if (/not hurt dad/i.test(res.texts.join(" ")) || res.optionsPicked.some((o) => /going now/i.test(o)))
    questSetProgress(job, 20);
  job.journalDirty = true;
}

async function tsPrepare(bot, job) {
  if (!await tsLeave(bot, job, FALADOR_WEST_BANK))
    return "in_progress";
  const banked = TS_KEY_IDS.filter((id) => !tsHas(id) && (bot.cachedBankOnly.get(id) ?? 0) > 0);
  const prep = await questPrepCombatAtBank(bot, {
    bankTile: FALADOR_WEST_BANK,
    required: banked.map((id) => ({ id, qty: 1 })),
    forceEquipIds: [TS_BOOTS_ID],
    optionalFood: 18,
    minFood: 6,
    keepIds: [TS_BOOTS_ID, ...TS_KEY_IDS],
    safespotQuest: "trollstronghold",
    label: "Troll Stronghold combat prep"
  });
  if (prep !== "ready")
    return prep;
  if (!tsOwnsBoots(bot) && invCoins() < TS_BOOTS_PRICE && !await bot.withdrawCoinsAtNearestBank(TS_BOOTS_PRICE))
    return "missing_items";
  job.data.prepped = true;
  job.data.prayAtAltar = true;
  return "in_progress";
}

// The stone altar outside Taverley is on the way; full prayer decides the fights with Dad and the generals.
export async function tsPray(bot, job) {
  if (Skills.level("prayer") < 40 || Prayer.full()) {
    job.data.prayAtAltar = false;
    return;
  }
  if (!isWithinTile(TS_ALTAR_TILE, 4)) {
    bot.status = "walking to the Taverley altar";
    await bot.safeWalkNear(TS_ALTAR_TILE, 2, "Taverley altar");
  }
  const altar = Locs.query().where((l) => l.id === TS_ALTAR_ID).within(6).nearest();
  if (altar) {
    bot.status = "praying at the Taverley altar";
    await interactAny(altar, ["Pray-at"]);
    await Execution.delayUntil(() => Prayer.full(), 5000);
  }
  job.data.prayAtAltar = !Prayer.full() && (job.data.prayTries = (job.data.prayTries ?? 0) + 1) < 4;
}

async function tsBuyBoots(bot, job) {
  if (invCoins() < TS_BOOTS_PRICE) {
    job.data.prepped = false;
    return;
  }
  if (!ChatDialog.isOpen() && !await burthorpeGoTo(bot, job, "hut"))
    return;
  // The shop menu repeats after a sale, so stop as soon as one pair is in the pack.
  const matchers = [/buy some climbing boots/i, /sounds good/i];
  await talkThrough(bot, "Tenzing", TS_TENZING_TILE, matchers, { label: "Tenzing (climbing boots)", noDoorOpen: true, maxPages: 1 });
  for (let page = 0; page < 20 && ChatDialog.isOpen() && !tsHas(TS_BOOTS_ID); page++)
    await advanceQuestDialog(bot, matchers, { label: "Tenzing (climbing boots)", maxPages: 1 });
  await advanceQuestDialog(bot, [/nothing,? thanks/i], { label: "Tenzing (goodbye)" });
}

// Low on health with nothing left to eat: get out and restock.
async function tsRetreat(bot, job) {
  job.data.prepped = false;
  job.data.retreating = true;
  await tsLeave(bot, job, FALADOR_WEST_BANK);
}

async function tsFightDad(bot, job) {
  if (tsZone(localTile()) !== "arena") {
    if (!await questFitForFight(bot, { needs: 6 })) {
      await tsRetreat(bot, job);
      return;
    }
    await tsTravel(bot, job, "on");
    return;
  }
  const fight = await questSafespotFight(bot, "trollstronghold", "dad", {
    npcNames: ["Dad"], npcIds: [TS_DAD_ID], anchorTile: TS_DAD_TILE, radius: 16,
    minFoodHp: 0.65, retreatHp: 0.30, needs: 0, label: "Dad (lvl 101)"
  });
  if (fight === "retreat_low_hp")
    await tsRetreat(bot, job);
  else if (fight === "no_target")
    await tsTravel(bot, job, "on"); // trying the exit makes the server send Dad
  if (ChatDialog.isOpen())
    await tsAdvanceDialog(bot, job);
}

async function tsGetPrisonKey(bot, job) {
  const spot = (job.data.generalSpot ?? 0) % TS_GENERAL_TILES.length;
  const fight = await questSafespotFight(bot, "trollstronghold", ["general_middle", "general_north", "general_south"][spot], {
    npcNames: ["Troll General"], npcIds: TS_GENERAL_IDS, anchorTile: TS_GENERAL_TILES[spot], radius: 10,
    lootIds: [TS_PRISON_KEY_ID], minFoodHp: 0.65, retreatHp: 0.30, needs: 6, label: "Troll General"
  });
  if (fight === "retreat_low_hp")
    await tsRetreat(bot, job);
  else if (fight === "no_target")
    job.data.generalSpot = spot + 1;
}

async function tsGetGodricKey(bot, job) {
  const twig = Npcs.query().where((n) => !!n && TS_TWIG_IDS.includes(n.id)).withinOf(TS_TWIG_TILE, 14).nearest();
  if (invFree() === 0)
    await bot.heldFood()?.interact("Eat");
  // Only a sleeping Twig can be robbed; a failed attempt wakes him up and he has to be fought.
  if (twig && Skills.level("thieving") >= 30 && !Game.inCombat() && twig.actions().some((a) => /pickpocket/i.test(String(a ?? "")))) {
    bot.status = "Troll Stronghold: pickpocketing Twig";
    await interactAny(twig, ["Pickpocket"]);
    await Execution.delayUntil(() => tsHas(TS_GODRIC_KEY_ID) || Game.inCombat(), 3500);
    return;
  }
  const fight = await questSafespotFight(bot, "trollstronghold", "twig", {
    npcNames: ["Twig"], npcIds: TS_TWIG_IDS, anchorTile: TS_TWIG_TILE, radius: 14,
    lootIds: [TS_GODRIC_KEY_ID], minFoodHp: 0.60, retreatHp: 0.25, needs: 6, label: "Twig (cell key)"
  });
  if (fight === "retreat_low_hp")
    await tsRetreat(bot, job);
}

async function tsFreeGodric(bot, job) {
  const freed = await crossQuestObstacle(bot, job,
    { ids: [3767], tile: new Tile(2832, 10078, 0), ops: ["Unlock"], label: "Godric's cell door" },
    new Tile(2833, 10078, 0), () => !tsHas(TS_GODRIC_KEY_ID));
  if (freed)
    questSetProgress(job, 40);
}

export const TROLL_STRONGHOLD_QUEST = {
  aioId: "trollstronghold",
  name: "Troll Stronghold",
  allowCrossWwm: false,
  side: "east",

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("trollstronghold");
    if (isQuestComplete(status))
      return "complete";
    if (!bot.isQuestConfirmedComplete("death plateau")) {
      bot.log("Troll Stronghold: prerequisite quest Death Plateau is not complete — deferring");
      return "abort_missing_prereq";
    }
    if (await sustainQuestHp(bot, tsZone(localTile()) === "trollheim" ? 0.75 : 0.65))
      return "in_progress";

    if (status === "not_started") {
      job.stage = "talk_denulth_start";
      if (!ChatDialog.isOpen() && !await burthorpeGoTo(bot, job, "town"))
        return "in_progress";
      await talkThrough(bot, "Denulth", TS_DENULTH_TILE, [
        /how goes your fight with the trolls/i,
        /is there anything i can do to help/i,
        /i'?ll get godric back/i
      ], { label: "Denulth (start)" });
      job.journalDirty = true;
      return "in_progress";
    }

    const zone = tsZone(localTile());
    if (ChatDialog.isOpen() && zone !== "hut") {
      await tsAdvanceDialog(bot, job);
      return "in_progress";
    }
    const progress = tsProgress(job);

    if (progress >= 40) {
      job.stage = "tell_dunstan";
      if (!await tsLeave(bot, job, TS_DUNSTAN_TILE))
        return "in_progress";
      if (invFree() === 0)
        await bot.heldFood()?.interact("Eat"); // the reward needs a free slot
      await talkThrough(bot, "Dunstan", TS_DUNSTAN_TILE, [/nothing,? thanks/i], { label: "Dunstan (finish)" });
      job.journalDirty = true;
      return "in_progress";
    }

    const inTrollLand = tsInTrollLand(zone);
    if (inTrollLand && !job.data.retreating)
      job.data.prepped = true; // resumed on the mountain: carry on with what we have
    const outOfFood = !inTrollLand && bot.foodInPack() < 6 && bot.foodCount() > 6;
    if (!job.data.prepped || outOfFood) {
      job.stage = "combat_prep";
      const prep = await tsPrepare(bot, job);
      if (job.data.prepped)
        job.data.retreating = false;
      return prep === "missing_items" ? "abort_missing_items" : "in_progress";
    }

    if (!inTrollLand) {
      if (job.data.prayAtAltar && zone === "town") {
        job.stage = "recharge_prayer";
        await tsPray(bot, job);
        return "in_progress";
      }
      if (!tsOwnsBoots(bot)) {
        job.stage = "buy_climbing_boots";
        await tsBuyBoots(bot, job);
        return "in_progress";
      }
      if (!tsWearsBoots()) {
        job.stage = "wear_climbing_boots";
        if (!tsHas(TS_BOOTS_ID)) {
          job.data.prepped = false; // still in the bank
          return "in_progress";
        }
        await Equipment.equip("Climbing boots");
        await Execution.delayTicks(2);
        return "in_progress";
      }
      job.stage = "climb_to_arena";
      if (await burthorpeGoTo(bot, job, "path"))
        await tsTravel(bot, job, "on");
      return "in_progress";
    }

    if (progress < 20) {
      job.stage = "fight_dad";
      await tsFightDad(bot, job);
    } else if (progress < 30 && zone === "upper" && !tsHas(TS_PRISON_KEY_ID)) {
      job.stage = "kill_troll_general";
      await tsGetPrisonKey(bot, job);
    } else if (progress < 30 && zone === "middle" && !tsHas(TS_PRISON_KEY_ID)) {
      job.stage = "kill_troll_general";
      await tsTravel(bot, job, "back");
    } else if (zone !== "prison") {
      job.stage = "walk_to_prison";
      await tsTravel(bot, job, "on");
      if (zone === "middle" && tsZone(localTile()) === "prison_stairs" && progress < 30)
        questSetProgress(job, 30);
    } else if (!tsHas(TS_GODRIC_KEY_ID)) {
      job.stage = "get_cell_key";
      await tsGetGodricKey(bot, job);
    } else {
      job.stage = "free_godric";
      await tsFreeGodric(bot, job);
    }
    return "in_progress";
  },

  async onFinish(bot, job) {
    for (let i = 0; i < 20 && tsZone(localTile()) !== "town"; i++)
      await tsLeave(bot, job, FALADOR_WEST_BANK);
  }
};
