// src/quests/scorpcatcher.js: Phase 8B: Native Scorpion Catcher
// Checked against the 289 server scripts (quest_scorpcatcher, taverley dungeon, monastery) and collision map.
import { Execution, Npcs, Prayer, Reachability, Skills, Tile, Traversal } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isWithinTile, localTile, mountainSideOfTile, noteAlive, wildernessToAvoid } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { BARCRAWL_QUEST } from "./barcrawl.js";
import { climbTransition, ensureQuestLoadout, findQuestItem, questFightAndLoot, questPrepCombatAtBank, questProtect, sustainQuestHp, talkThrough } from "./helpers.js";
import { ardBox, ardMakeRoom, ardPass, ardSaid, ardTalk, ardUseLoc } from "./p2pArdougne.js";

const SC_THORMAC = new Tile(2702, 3405, 3);
const SC_SEER = new Tile(2702, 3475, 0);
const SC_BANK = BANKS_2004.faladorWest.tile;
const SC_DUSTY_KEY = 1590;
const SC_JAIL_KEY = 1591;
export const ANTIPOISON_IDS = [2446, 175, 177, 179];

// All eight cages are called "Scorpion cage"; the id tells what is inside.
const SC_CAGES = { 456: "", 457: "a", 458: "ab", 459: "ac", 460: "b", 461: "bc", 462: "c", 463: "abc" };
const SC_CAGE_IDS = Object.keys(SC_CAGES).map(Number);
const SC_FULL = 463;
const SC_KEEP = [...SC_CAGE_IDS, SC_DUSTY_KEY, SC_JAIL_KEY, ...ANTIPOISON_IDS];
const SC_NPC = { a: 385, b: 386, c: 387 };

const SC_HUT = new Tile(2552, 3571, 0);
const SC_ABBOT = new Tile(3058, 3483, 0);
const SC_LADDER = new Tile(3057, 3484, 0);
const SC_ROBE_ROOM = new Tile(3058, 3487, 1);
const SC_JAIL_DOOR = new Tile(2931, 9690, 0);
const SC_CELL = new Tile(2931, 9689, 0);
const SC_GATE_OUT = new Tile(2924, 9803, 0);
const SC_GATE_IN = new Tile(2923, 9803, 0);
const SC_WALL_OUT = new Tile(2875, 9799, 0);
const SC_WALL_IN = new Tile(2875, 9798, 0);

const scUnderground = (t) => !!t && t.z > 6400;
const scInCell = ardBox(2928, 2934, 9683, 9689, 0);
const scInRoom = ardBox(2874, 2880, 9793, 9798, 0);
// Behind the dusty key gate. The way in from the ladder is a corridor beside it, x 2883 to 2889 north of z 9790; the
// prison lies south of z 9740.
const scInDeep = (t) => !!t && t.z >= 9740 && t.z <= 9815 && (t.z < 9790 ? t.x <= 2925 : t.x <= (t.z >= 9803 && t.z <= 9808 ? 2882 : 2880) || (t.x >= 2890 && t.x <= SC_GATE_IN.x));
const scCage = () => SC_CAGE_IDS.find((id) => invCountById(id) > 0) ?? 0;
const scHas = (key) => (SC_CAGES[scCage()] ?? "").includes(key);

async function scCatch(bot, job, key) {
  const id = SC_NPC[key];
  const cageId = scCage();
  const find = () => Npcs.query().where((n) => n.id === id).within(12).nearest();
  const scorpion = find();
  if (!scorpion) {
    bot.status = "Scorpion Catcher: waiting for the scorpion";
    noteAlive(); // back within a minute when another player took it
    await Execution.delayTicks(5);
    return;
  }
  bot.status = "Scorpion Catcher: catching the scorpion";
  // Tile distance counts through walls: walk unless the scorpion can really be reached from here.
  if (!isWithinTile(scorpion.tile(), 1) || !Reachability.canReach(scorpion.tile(), { adjacentOk: true }))
    await Traversal.walkResilient(scorpion.tile(), { radius: 1, attempts: 1, timeoutMs: 10000 });
  const target = find();
  if (!target)
    return;
  await findQuestItem(cageId)?.useOn(target);
  if (await Execution.delayUntil(() => scCage() !== cageId, 8000)) {
    bot.log(`Scorpion Catcher: caught one (${SC_CAGES[scCage()].length} of 3)`);
    job.data.target = null;
  }
}

// Short legs, so that eating happens in between.
async function scDungeonWalk(bot, tile, radius, label) {
  if (isWithinTile(tile, radius))
    return true;
  bot.status = `Scorpion Catcher: walking to ${label}`;
  await Traversal.walkResilient(tile, { radius, attempts: 1, timeoutMs: scUnderground(localTile()) ? 7000 : 60000, avoidZones: wildernessToAvoid(tile) });
  return isWithinTile(tile, radius);
}

const SC_ANTIFIRE = "Protect from Magic";
async function scPray() {
  const here = localTile();
  const dragons = scInDeep(here) && here.x >= 2880;
  if (dragons && Prayer.available(SC_ANTIFIRE)) {
    if (!Prayer.active(SC_ANTIFIRE))
      await Prayer.set(SC_ANTIFIRE, true);
    return;
  }
  if (Prayer.active(SC_ANTIFIRE))
    await Prayer.set(SC_ANTIFIRE, false);
  await questProtect(scInDeep(here) && !scInRoom(here) ? "Protect from Melee" : null);
}

// Poison spiders guard the corridor. A dose also protects for a while, but the last one is kept for the way out.
async function scCure(bot, keepLast) {
  const dose = ANTIPOISON_IDS.map((id) => findQuestItem(id)).find(Boolean);
  if (!dose || (keepLast && dose.id === 179))
    return;
  bot.status = "Scorpion Catcher: drinking antipoison";
  await interactAny(dose, ["Drink"]);
  await Execution.delayTicks(3);
}

async function scFetchDustyKey(bot, job) {
  if (!scInCell(localTile())) {
    if (invCountById(SC_JAIL_KEY) === 0) {
      job.stage = "kill_jailer";
      if (!isWithinTile(SC_JAIL_DOOR, 9)) {
        await scDungeonWalk(bot, SC_JAIL_DOOR, 2, "the prison");
        return "in_progress";
      }
      const fight = await questFightAndLoot(bot, { npcNames: ["Jailer"], anchorTile: SC_JAIL_DOOR, radius: 12, lootIds: [SC_JAIL_KEY], retreatHp: 0.35, needs: 10, label: "Jailer" });
      if (fight === "retreat_low_hp")
        job.data.packed = false;
      else if (fight === "no_target")
        await Execution.delayTicks(4);
      return "in_progress";
    }
    job.stage = "open_cell";
    if (await scDungeonWalk(bot, SC_JAIL_DOOR, 1, "the cell"))
      await ardUseLoc(bot, job, { loc: { ids: [2631], tile: SC_JAIL_DOOR, tolerance: 2 }, stand: SC_JAIL_DOOR, itemId: SC_JAIL_KEY, label: "cell door", done: () => scInCell(localTile()), radius: 0 });
    return "in_progress";
  }
  if (invCountById(SC_DUSTY_KEY) > 0) {
    job.stage = "leave_cell";
    await ardPass(bot, job, { loc: { ids: [2631], tile: SC_CELL, tolerance: 2 }, stand: SC_CELL, op: "Open", label: "cell door", done: (t) => !scInCell(t), radius: 0 });
    return "in_progress";
  }
  job.stage = "talk_velrak";
  if (invFree() === 0) { // he would drop the key
    await interactAny(findQuestItem(SC_JAIL_KEY) ?? bot.heldFood(), ["Drop", "Eat"]);
    await Execution.delayTicks(2);
  }
  await talkThrough(bot, "Velrak the explorer", null, [/good to explore/i, /^yes please/i], { noDoorOpen: true });
  await Execution.delayTicks(2);
  return "in_progress";
}

async function scLeaveDeep(bot, job) {
  const here = localTile();
  if (scInRoom(here)) {
    job.stage = "leave_secret_room";
    await ardPass(bot, job, { loc: { ids: [2117], tile: SC_WALL_IN, tolerance: 2 }, stand: SC_WALL_IN, op: "Search", label: "secret wall", done: (t) => !scInRoom(t), radius: 0 });
    return;
  }
  job.stage = "leave_dungeon";
  if (!await scDungeonWalk(bot, SC_GATE_IN, 0, "the dungeon gate"))
    return;
  await ardPass(bot, job, { loc: { ids: [2623], tile: SC_GATE_IN, tolerance: 2 }, stand: SC_GATE_IN, op: "Open", label: "dungeon gate", done: (t) => !scInDeep(t), radius: 0 });
  if (!scInDeep(localTile()))
    await scCure(bot, false);
}

async function scTaverley(bot, job) {
  const here = localTile();
  if (scInRoom(here)) {
    job.stage = "catch_a";
    if (!job.data.cured) {
      job.data.cured = true;
      await scCure(bot, true);
    }
    await scCatch(bot, job, "a");
    return "in_progress";
  }
  if (scInDeep(here)) {
    // Out of food half way: turn round while there is some health left.
    if (Skills.hpFraction() < 0.45 && !bot.heldFood() && here.x > 2880) {
      job.data.packed = false;
      await scLeaveDeep(bot, job);
      return "in_progress";
    }
    job.stage = "find_secret_room";
    if (await scDungeonWalk(bot, SC_WALL_OUT, 0, "the two coffins"))
      await ardPass(bot, job, { loc: { ids: [2117], tile: SC_WALL_OUT, tolerance: 2 }, stand: SC_WALL_OUT, op: "Search", label: "secret wall", done: scInRoom, radius: 0 });
    return "in_progress";
  }
  if (!job.data.packed && !scInCell(here)) {
    job.stage = "pack_dungeon";
    if (scUnderground(here)) {
      await bot.safeWalkNear(SC_BANK, 2, "Falador West bank");
      return "in_progress";
    }
    const hasKey = (bot.bankStock.get(SC_DUSTY_KEY) ?? 0) > 0;
    const required = hasKey ? [{ id: SC_DUSTY_KEY, qty: 1 }] : [];
    if (ANTIPOISON_IDS.some((id) => (bot.bankStock.get(id) ?? 0) > 0))
      required.push({ id: 179, qty: 1, anyOf: [...ANTIPOISON_IDS] });
    const prep = await questPrepCombatAtBank(bot, { required, optionalFood: 20, minFood: 10, bankTile: SC_BANK, keepIds: SC_KEEP, label: "Scorpion Catcher" });
    if (prep === "not_ready")
      return "abort_not_ready";
    if (prep !== "in_progress") {
      job.data.packed = true;
      job.data.cured = false;
    }
    return "in_progress";
  }
  if (invCountById(SC_DUSTY_KEY) === 0 || scInCell(here))
    return await scFetchDustyKey(bot, job);
  job.stage = "open_dungeon_gate";
  if (await scDungeonWalk(bot, SC_GATE_OUT, 0, "the dungeon gate"))
    await ardUseLoc(bot, job, { loc: { ids: [2623], tile: SC_GATE_OUT, tolerance: 2 }, stand: SC_GATE_OUT, itemId: SC_DUSTY_KEY, label: "dungeon gate", done: () => scInDeep(localTile()), radius: 0 });
  return "in_progress";
}

async function scMonastery(bot, job) {
  const here = localTile();
  if ((here?.level ?? 0) === 1 && isWithinTile(SC_ROBE_ROOM, 20)) {
    job.stage = "catch_c";
    if (isWithinTile(SC_ROBE_ROOM, 5) || await scDungeonWalk(bot, SC_ROBE_ROOM, 2, "the robes"))
      await scCatch(bot, job, "c");
    return;
  }
  if (!job.data.joined) {
    job.stage = "join_monastery";
    // A member only gets the heal / "out the way" menu, so healing ends that talk instead of leaving it open.
    const res = await ardTalk(bot, job, "Abbot Langley", SC_ABBOT, [/further into the monastery/i, /join your order/i, /can you heal me/i]);
    job.data.joined = res.talked;
    return;
  }
  job.stage = "climb_monastery";
  if (!isWithinTile(SC_LADDER, 6)) {
    await bot.safeWalkNear(SC_LADDER, 1, "monastery ladder");
    return;
  }
  const up = (t) => (t?.level ?? 0) === 1;
  await ardPass(bot, job, { loc: { ids: [2641], tile: SC_LADDER, tolerance: 3 }, stand: SC_LADDER, op: "Climb-up", matchers: [/join your order/i], label: "monastery ladder", done: up });
  if (!up(localTile()))
    job.data.joined = false;
}

async function scOutpost(bot, job) {
  if (!bot.barcrawlDone) {
    const crawl = job.data.crawl ??= { type: "native_quest", aioId: "barcrawl", data: { keepIds: SC_CAGE_IDS, extraCoins: 100 } };
    const res = await BARCRAWL_QUEST.step(bot, crawl);
    job.stage = `barcrawl_${crawl.stage}`;
    return res === "complete" ? "in_progress" : res;
  }
  job.stage = "catch_b";
  const cages = SC_CAGE_IDS.filter((id) => (bot.cachedBankOnly.get(id) ?? 0) > 0);
  if (scCage() === 0 && cages.length > 0) {
    await scFetchCage(bot, cages[0]);
    return "in_progress";
  }
  if (!isWithinTile(SC_HUT, 4)) {
    await questGoTo(bot, "west", SC_HUT, 1, "Ivor's hut");
    return "in_progress";
  }
  await scCatch(bot, job, "b");
  return "in_progress";
}

async function scFetchCage(bot, id) {
  await ensureQuestLoadout(bot, { required: [{ id, qty: 1 }], keepIds: SC_KEEP });
}

// One step towards a place on the given side of the mountain, by boat or, for a strong bot, on foot. True once there.
export async function questGoTo(bot, side, tile, radius, label) {
  if (isWithinTile(tile, radius))
    return true;
  const here = localTile();
  if (mountainSideOfTile(here) !== side) {
    await bot.crossMountainViaBoatBridge(side);
    return false;
  }
  bot.status = `walking to ${label}`;
  await bot.safeWalkNear(tile, radius, label);
  return isWithinTile(tile, radius);
}

// Thormac's cage needs a free slot: on a full pack the first one falls to the floor and "lost my cage" hands none over.
async function scThormacRoom(bot) {
  if (invFree() > 0)
    return true;
  const food = bot.heldFood();
  if (food) {
    await interactAny(food, ["Eat"]);
    await Execution.delayTicks(2);
    return invFree() > 0;
  }
  return await ardMakeRoom(bot, 1, bot.resolveNearestBank(true)?.tile ?? BANKS_2004.seers.tile, SC_KEEP);
}

export const SCORPION_CATCHER_QUEST = {
  aioId: "scorpcatcher",
  name: "Scorpion Catcher",
  allowCrossWwm: true,
  side: "both",
  isCommitted: (t) => scInDeep(t),

  async step(bot, job) {
    if (await sustainQuestHp(bot, 0.6))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("scorpcatcher");
    if (isQuestComplete(status))
      return "complete";
    await scPray();

    const here = localTile();
    const started = status !== "not_started";
    if (started && !job.journalText && (job.journalTimeouts ?? 0) < 3) {
      job.stage = "read_journal";
      job.journalDirty = true;
      await Execution.delayTicks(2);
      return "in_progress";
    }
    if (!started) {
      job.stage = "start_thormac";
      if (!await scThormacRoom(bot))
        return "in_progress";
      if (!isWithinTile(SC_THORMAC, 8) || (here?.level ?? 0) !== 3) {
        await questGoTo(bot, "west", SC_THORMAC, 2, "Thormac");
        return "in_progress";
      }
      await ardTalk(bot, job, "Thormac", SC_THORMAC, [/need assistance with/i, /go about catching/i, /^ok, i will do it/i], { gaps: 1 });
      return "in_progress";
    }

    // Finish what we are in the middle of, whatever is in the pack.
    if (job.data.target === "b" && !bot.barcrawlDone)
      return await scOutpost(bot, job);
    if (scInDeep(here) && (scCage() === 0 || scHas("a"))) {
      await scLeaveDeep(bot, job);
      return "in_progress";
    }
    if ((here?.level ?? 0) === 1 && isWithinTile(SC_ROBE_ROOM, 20) && scHas("c")) {
      job.stage = "leave_monastery";
      await climbTransition(bot, { locNames: ["Ladder"], direction: "down", anchorTile: new Tile(3057, 3484, 1), targetCheck: (t) => (t?.level ?? 0) === 0, radius: 3, label: "monastery ladder" });
      return "in_progress";
    }

    if (scCage() === 0) {
      const banked = SC_CAGE_IDS.filter((id) => (bot.cachedBankOnly.get(id) ?? 0) > 0);
      job.stage = "get_cage";
      if (banked.length > 0)
        await scFetchCage(bot, banked.at(-1));
      else if (!await scThormacRoom(bot))
        return "in_progress";
      else if (!isWithinTile(SC_THORMAC, 8) || (here?.level ?? 0) !== 3)
        await questGoTo(bot, "west", SC_THORMAC, 2, "Thormac");
      else
        await ardTalk(bot, job, "Thormac", SC_THORMAC, [/lost my cage/i], {});
      return "in_progress";
    }
    if (scCage() === SC_FULL) {
      job.stage = "finish_thormac";
      if (!isWithinTile(SC_THORMAC, 8) || (here?.level ?? 0) !== 3)
        await questGoTo(bot, "west", SC_THORMAC, 2, "Thormac");
      else
        await ardTalk(bot, job, "Thormac", SC_THORMAC, []);
      return "in_progress";
    }

    // Only the secret wall needs the seer's word; the other two can be caught at any time.
    const hinted = job.data.hinted || /the first kharid scorpion/.test(String(job.journalText ?? "").replace(/@\w{3}@/g, "").replace(/[|\s]+/g, " "));
    if (!hinted) {
      job.stage = "ask_seer";
      if (!isWithinTile(SC_SEER, 10)) {
        await questGoTo(bot, "west", SC_SEER, 2, "the Seer");
        return "in_progress";
      }
      const res = await ardTalk(bot, job, "Seer", SC_SEER, [/locate some scorpions/i, /where did you say/i], { gaps: 1 });
      job.data.hinted = ardSaid(res, /two coffins|find that scorpion/i);
      return "in_progress";
    }

    const order = mountainSideOfTile(here) === "west" ? ["b", "c", "a"] : ["c", "a", "b"];
    if (!job.data.target || scHas(job.data.target))
      job.data.target = scInDeep(here) || scUnderground(here) ? "a" : order.find((key) => !scHas(key));
    if (job.data.target === "b")
      return await scOutpost(bot, job);
    if (mountainSideOfTile(here) !== "east") {
      job.stage = "go_east";
      await questGoTo(bot, "east", SC_BANK, 3, "Falador");
      return "in_progress";
    }
    if (job.data.target === "c") {
      await scMonastery(bot, job);
      return "in_progress";
    }
    return await scTaverley(bot, job);
  }
};
