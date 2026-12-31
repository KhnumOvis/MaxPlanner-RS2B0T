// src/quests/dwarfcannon.js: Phase 8A: Native Dwarf Cannon
// Checked against the 289 server scripts (quest_mcannon) and collision map.
import { ChatDialog, Execution, Locs, Skills, Tile } from "@rs2b0t/api";
import { interactAny, invCountById, isSameSideOfMountain, isWithinTile, localTile, noteAlive, walkNear } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { advanceQuestDialog, climbTransition, ensureQuestLoadout, openNearbyDoor, questProgress, questSetProgress, sustainQuestHp } from "./helpers.js";
import { ardMakeRoom, ardPass, ardSaid, ardTake, ardTalk } from "./p2pArdougne.js";

const DC_COMMANDER = new Tile(2571, 3463, 0);
const DC_NULODION = new Tile(3011, 3453, 0);
const DC_CANNON = new Tile(2577, 3461, 0);
const DC_CANNON_LOC = 5;
const DC_REMAINS = 0;
const DC_TOOLKIT = 1;
const DC_NOTES = 3;
const DC_MOULD = 4;
const DC_RAILING = 14;
const DC_KEEP = [DC_REMAINS, DC_TOOLKIT, DC_NOTES, DC_MOULD, DC_RAILING];
const DC_REMAINS_TILE = new Tile(2567, 3444, 2);
const DC_CRATE = new Tile(2571, 9850, 0);
const DC_CAVE_ENTRANCE = new Tile(2622, 3392, 0);
const DC_MUD_PILE = new Tile(2621, 9796, 0);

const DC_RAILINGS = [
  { id: 15, tile: new Tile(2556, 3475, 0) },
  { id: 16, tile: new Tile(2558, 3472, 0) },
  { id: 17, tile: new Tile(2557, 3464, 0) },
  { id: 18, tile: new Tile(2559, 3462, 0) },
  { id: 19, tile: new Tile(2564, 3460, 0) },
  { id: 20, tile: new Tile(2572, 3460, 0) }
];
const DC_PARTS = ["Pipe", "Barrel", "Axle", "Shaft"];

// Server quest stages (quest_mcannon.constant). 6 and 7 share one text: the first look at the cannon turns 6 into 7.
const DC_STAGES = [
  [10, /gave me an ammo mould and notes/],
  [9, /asked me to find nulodion/],
  [8, /fixed the broken multicannon/],
  [6, /asked me to fix the multicannon/],
  [5, /rescued the dwarf child/],
  [4, /next i need to find the/],
  [3, /sent me to find the goblin base/],
  [2, /check up on his guards|i went to the watchtower/],
  [1, /my first task is to|repaired all the broken railings/]
];

const dcInCave = (t) => !!t && t.z > 6400;

async function dcOnSide(bot, side, tile) {
  if (isSameSideOfMountain(localTile(), tile))
    return true;
  await bot.crossMountainViaBoatBridge(side);
  return false;
}

async function dcLeaveCave(bot, job) {
  if (!dcInCave(localTile()))
    return true;
  await ardPass(bot, job, { loc: { ids: [13], tile: DC_MUD_PILE, tolerance: 2 }, stand: DC_MUD_PILE, op: "Climb-over", label: "mud pile", done: (t) => !dcInCave(t), radius: 1 });
  return false;
}

async function dcLeaveTower(bot) {
  const level = localTile()?.level ?? 0;
  if (level === 0)
    return true;
  await climbTransition(bot, { locNames: ["Ladder"], direction: "down", anchorTile: new Tile(2570, level === 2 ? 3443 : 3441, level), targetCheck: (t) => (t?.level ?? 0) < level, radius: 6, label: "watchtower ladder" });
  return false;
}

async function dcTalkCommander(bot, job, opts = {}) {
  if (!await dcLeaveCave(bot, job) || !await dcLeaveTower(bot) || !await dcOnSide(bot, "west", DC_COMMANDER))
    return null;
  return await ardTalk(bot, job, "Dwarf Commander", DC_COMMANDER, [/^yeah, i'd love to help/i, /^ok, i'll see what i can do/i, /^ok then, just for you/i], { gaps: 1, ...opts });
}

// A railing is fixed when one leaves the pack. One that asks nothing has been fixed before.
async function dcFixRailings(bot, job) {
  const fixed = job.data.fixed ??= [];
  const next = DC_RAILINGS.find((r) => !fixed.includes(r.id));
  if (!next || invCountById(DC_RAILING) === 0) {
    const res = await dcTalkCommander(bot, job); // counts them, or hands out another railing
    if (res?.talked && ardSaid(res, /still be some broken/i) && !next)
      job.data.fixed = [];
    return;
  }
  if (!isWithinTile(next.tile, 2)) {
    bot.status = "Dwarf Cannon: walking to a broken railing";
    await bot.safeWalkNear(next.tile, 1, "broken railing");
    return;
  }
  const railing = Locs.query().where((l) => l.id === next.id).withinOf(next.tile, 2).nearest();
  if (!railing) {
    await Execution.delayTicks(2);
    return;
  }
  bot.status = `Dwarf Cannon: fixing railing ${fixed.length + 1} of 6`;
  const before = invCountById(DC_RAILING);
  const hp = Skills.effective("hitpoints");
  if (!await interactAny(railing, ["Inspect"]))
    return;
  if (!await Execution.delayUntil(() => ChatDialog.options().length > 0, 8000)) {
    if (isWithinTile(next.tile, 2) && (job.data.silent = (job.data.silent ?? 0) + 1) >= 2) {
      job.data.silent = 0;
      fixed.push(next.id);
    }
    return;
  }
  job.data.silent = 0;
  await advanceQuestDialog(bot, [/^try to replace/i], { label: "railing" });
  await Execution.delayUntil(() => invCountById(DC_RAILING) < before || Skills.effective("hitpoints") < hp, 8000);
  if (invCountById(DC_RAILING) < before)
    fixed.push(next.id);
}

async function dcFetchRemains(bot) {
  const level = localTile()?.level ?? 0;
  if (level < 2) {
    if (level === 0 && !isWithinTile(new Tile(2570, 3441, 0), 6)) {
      bot.status = "Dwarf Cannon: walking to the watchtower";
      await bot.safeWalkNear(new Tile(2570, 3440, 0), 2, "Black Guard watchtower");
      return;
    }
    await climbTransition(bot, { locNames: ["Ladder"], direction: "up", anchorTile: new Tile(2570, level === 0 ? 3441 : 3443, level), targetCheck: (t) => (t?.level ?? 0) > level, radius: 6, label: "watchtower ladder" });
    return;
  }
  await ardTake(bot, DC_REMAINS, DC_REMAINS_TILE);
}

async function dcRescueChild(bot, job) {
  if (!dcInCave(localTile())) {
    if (!isWithinTile(DC_CAVE_ENTRANCE, 4)) {
      bot.status = "Dwarf Cannon: walking to the goblin cave";
      await bot.safeWalkNear(DC_CAVE_ENTRANCE, 2, "goblin cave");
      return;
    }
    await ardPass(bot, job, { loc: { ids: [2], tile: DC_CAVE_ENTRANCE, tolerance: 2 }, stand: DC_CAVE_ENTRANCE, op: "Enter", label: "cave entrance", done: dcInCave, radius: 2 });
    return;
  }
  if (!isWithinTile(DC_CRATE, 1)) {
    bot.status = "Dwarf Cannon: walking to the crate";
    await walkNear(DC_CRATE, 1, false);
    return;
  }
  const crate = Locs.query().where((l) => l.id === 1).withinOf(DC_CRATE, 3).nearest();
  if (!crate || !await interactAny(crate, ["Search"]))
    return;
  bot.status = "Dwarf Cannon: untying the child";
  if (!await Execution.delayUntil(() => ChatDialog.isOpen(), 9000)) {
    job.journalDirty = true;
    return; // somebody else just freed him: try again
  }
  const res = await advanceQuestDialog(bot, [], { label: "Dwarf youngster" });
  if (ardSaid(res, /thanks again, brave adventurer/i))
    questSetProgress(job, 5);
  else
    job.journalDirty = true;
}

// Each look finds the fault only now and then, and each repair can fail. A repaired part shows in the Crafting xp.
async function dcRepair(bot, job) {
  if (!isWithinTile(DC_CANNON, 1)) {
    bot.status = "Dwarf Cannon: walking to the broken cannon";
    await bot.safeWalkNear(DC_CANNON, 1, "broken cannon");
    if (!isWithinTile(DC_CANNON, 2))
      await openNearbyDoor(bot, new Tile(2576, 3461, 0), 3);
    return;
  }
  const cannon = Locs.query().where((l) => l.id === DC_CANNON_LOC).withinOf(DC_CANNON, 3).nearest();
  if (!cannon || !await interactAny(cannon, ["Inspect"]))
    return;
  bot.status = "Dwarf Cannon: repairing the cannon";
  if (!await Execution.delayUntil(() => ChatDialog.isOpen() || ChatDialog.options().length > 0, 6000))
    return;
  if (ChatDialog.options().length === 0) {
    const res = await advanceQuestDialog(bot, [], { label: "cannon" });
    if (ardSaid(res, /working order/i))
      questSetProgress(job, 8);
    return;
  }
  const done = job.data.parts ??= [];
  const left = DC_PARTS.filter((p) => !done.includes(p));
  const part = (left.length > 0 ? left : DC_PARTS)[(job.data.partTry = (job.data.partTry ?? -1) + 1) % (left.length || 4)];
  const xp = Skills.xp("crafting");
  await advanceQuestDialog(bot, [new RegExp(`^${part}$`, "i")], { label: "cannon repair" });
  if (await Execution.delayUntil(() => Skills.xp("crafting") > xp, 3500))
    done.push(part);
}

export const DWARF_CANNON_QUEST = {
  aioId: "dwarfcannon",
  name: "Dwarf Cannon",
  allowCrossWwm: true,
  side: "both",

  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("dwarfcannon");
    if (isQuestComplete(status))
      return "complete";
    const p = status === "not_started" ? 0 : questProgress(job, DC_STAGES, 1);
    const here = localTile();

    // Every failed railing costs up to 3 hitpoints, and giant bats live in the cave.
    if (Skills.hpFraction() < 0.4 && !bot.heldFood()) {
      job.stage = "recover";
      if (!await dcLeaveCave(bot, job) || !await dcLeaveTower(bot))
        return "in_progress";
      if (bot.foodCount() > 0) {
        job.data.packed = false;
      } else {
        bot.status = "Dwarf Cannon: resting";
        noteAlive();
        await Execution.delayTicks(15);
        return "in_progress";
      }
    }

    if (!job.data.packed && p < 6 && !dcInCave(here) && (here?.level ?? 0) === 0) {
      job.stage = "pack";
      if (!await dcOnSide(bot, "west", DC_COMMANDER))
        return "in_progress";
      const bankTile = BANKS_2004.ardougneNorth.tile;
      if (!await ardMakeRoom(bot, 16, bankTile, DC_KEEP))
        return "in_progress";
      const banked = DC_KEEP.filter((id) => (bot.cachedBankOnly.get(id) ?? 0) > 0 && invCountById(id) === 0);
      // The coins pay the boats to Nulodion and back
      const required = [...banked.map((id) => ({ id, qty: 1 })), { id: 995, qty: 120 }];
      const prep = await ensureQuestLoadout(bot, { required, optionalFood: 8, bankTile, keepIds: DC_KEEP });
      if (prep === "in_progress")
        return "in_progress";
      job.data.packed = true;
    }

    if (p === 0) {
      job.stage = "start_commander";
      const res = await dcTalkCommander(bot, job);
      if (res && ardSaid(res, /love to help/i))
        questSetProgress(job, 1);
    } else if (p === 1) {
      job.stage = "fix_railings";
      if (/repaired all the broken railings/i.test(job.journalText ?? ""))
        await dcTalkCommander(bot, job);
      else
        await dcFixRailings(bot, job);
    } else if (p === 2) {
      const held = invCountById(DC_REMAINS) > 0;
      job.stage = held ? "deliver_remains" : "fetch_remains";
      if (held)
        await dcTalkCommander(bot, job);
      else
        await dcFetchRemains(bot);
    } else if (p === 3 || p === 4) {
      job.stage = "rescue_child";
      if (await dcLeaveTower(bot))
        await dcRescueChild(bot, job);
    } else if (p === 5) {
      job.stage = "ask_for_toolkit";
      await dcTalkCommander(bot, job);
    } else if (p === 6) {
      job.stage = "repair_cannon";
      if (invCountById(DC_TOOLKIT) === 0)
        await dcTalkCommander(bot, job);
      else
        await dcRepair(bot, job);
    } else if (p === 8) {
      job.stage = "report_repair";
      await dcTalkCommander(bot, job, { gaps: 3 }); // he goes to look at it in the middle of the talk
    } else if (p >= 10 && [DC_NOTES, DC_MOULD].some((id) => invCountById(id) === 0 && (bot.cachedBankOnly.get(id) ?? 0) > 0)) {
      job.stage = "fetch_mould";
      await ensureQuestLoadout(bot, { required: [DC_NOTES, DC_MOULD].filter((id) => invCountById(id) > 0 || (bot.cachedBankOnly.get(id) ?? 0) > 0).map((id) => ({ id, qty: 1 })), keepIds: DC_KEEP });
    } else if (p === 9 || invCountById(DC_NOTES) === 0 || invCountById(DC_MOULD) === 0) {
      job.stage = "ask_nulodion";
      if (await dcOnSide(bot, "east", DC_NULODION)) {
        const res = await ardTalk(bot, job, "Nulodion", DC_NULODION, []);
        if (!res.talked && isWithinTile(DC_NULODION, 10))
          await openNearbyDoor(bot, new Tile(3015, 3453, 0), 4);
      }
    } else {
      job.stage = "deliver_mould";
      await dcTalkCommander(bot, job);
    }
    return "in_progress";
  },

  async onFinish(bot) {
    const job = { data: {} };
    for (let i = 0; i < 6 && !await dcLeaveCave(bot, job); i++);
  }
};
