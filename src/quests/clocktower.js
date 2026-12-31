// src/quests/clocktower.js: Phase 8A: Native Clock Tower
// Checked against the 289 server scripts (quest_cog) and collision map.
import { ChatDialog, DirectNavigator, Execution, GroundItems, Locs, Skills, Tile } from "@rs2b0t/api";
import { interactAny, invCountById, isWithinTile, localTile, noteAlive, walkNear } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { advanceQuestDialog, climbTransition, ensureQuestLoadout, findQuestItem, questLootGroundItems, questNoteFailure, sustainQuestHp } from "./helpers.js";
import { ardBox, ardPass, ardSaid, ardTake, ardTalk, ardUseLoc } from "./p2pArdougne.js";

const CT_BANK = BANKS_2004.ardougneSouth.tile;
const CT_KOJO = new Tile(2569, 3249, 0);
const CT_POISON = 24;
const CT_WATER = 1929;
const CT_POISON_SPAWN = new Tile(2564, 9662, 0);
const CT_CELLAR_TOP = new Tile(2566, 3243, 0);
const CT_CELLAR_FOOT = new Tile(2566, 9643, 0);

// All four are named "Cog" and "Clock spindle", so everything goes by id. Black stays in the cellar and comes first;
// white is last, because the rats in front of it have to be poisoned.
const CT_COGS = [
  { colour: "black", id: 21, spindle: 30, stand: new Tile(2571, 9642, 0), spawn: new Tile(2613, 9639, 0) },
  { colour: "red", id: 23, spindle: 29, stand: new Tile(2569, 3243, 0), spawn: new Tile(2583, 9613, 0) },
  { colour: "blue", id: 22, spindle: 32, stand: new Tile(2570, 3240, 1), spawn: new Tile(2574, 9633, 0) },
  { colour: "white", id: 20, spindle: 31, stand: new Tile(2567, 3242, 2), spawn: new Tile(2577, 9655, 0) }
];
const CT_KEEP = [CT_POISON, CT_WATER, 1925, ...CT_COGS.map((c) => c.id)];

const CT_LEVER_SHUT = 33;
const CT_LEVER_OPEN = 35;
const CT_CAGE_GATE = 37;
const CT_RAT_GATE = 39;
const CT_TROUGH = 40;
const CT_SECRET_WALL = 1586;
const CT_LEVER_STAND = new Tile(2591, 9661, 0);
const CT_CAGE_OUTSIDE = new Tile(2596, 9657, 0);
const CT_CAGE_INSIDE = new Tile(2595, 9657, 0);

const ctUnderground = (t) => !!t && t.z > 6400;
const ctInWhiteRoom = ardBox(2574, 2578, 9655, 9658);
const ctInBlueRoom = ardBox(2571, 2575, 9630, 9633);
const ctInCage = ardBox(2579, 2595, 9652, 9660);

const ctPlaced = (job, colour) => new RegExp(`successfully placed the ${colour} cog`).test(String(job.journalText ?? "").toLowerCase())
  || !!job.data.placed?.includes(colour) || /placed all four cogs/.test(String(job.journalText ?? "").toLowerCase());
const ctHeld = () => CT_COGS.find((c) => invCountById(c.id) > 0) ?? null;

async function ctClimb(bot, stand, op, done, label) {
  if (!isWithinTile(stand, 3)) {
    bot.status = `Clock Tower: walking to ${label}`;
    await (ctUnderground(stand) ? walkNear(stand, 1, false) : bot.safeWalkNear(stand, 1, label));
    return done(localTile());
  }
  const ladder = Locs.query().name("Ladder").action(op).withinOf(stand, 3).nearest();
  if (!ladder) {
    await Execution.delayTicks(2);
    return false;
  }
  bot.status = `Clock Tower: ${label}`;
  await interactAny(ladder, [op]);
  await Execution.delayUntil(() => done(localTile()), 7000);
  return done(localTile());
}

// The gate can always be opened from the inside. The walker's map has it shut, so take the last step by hand.
async function ctLeaveCage(bot) {
  if (!isWithinTile(CT_CAGE_INSIDE, 0)) {
    await walkNear(CT_CAGE_INSIDE, 0, false);
    return;
  }
  const gate = Locs.query().where((l) => l.id === CT_CAGE_GATE).withinOf(CT_CAGE_INSIDE, 3).nearest();
  if (gate) {
    bot.status = "Clock Tower: opening the rat cage";
    await interactAny(gate, ["Open"]);
    await Execution.delayTicks(3);
  }
  await DirectNavigator.walkTo(CT_CAGE_OUTSIDE, 0, 5000);
}

// The white and blue cog rooms are sealed; their ladders lead up to the surface.
async function ctToSurface(bot) {
  const here = localTile();
  if (!ctUnderground(here))
    return true;
  const up = (t) => !ctUnderground(t);
  if (ctInWhiteRoom(here))
    return await ctClimb(bot, new Tile(2575, 9656, 0), "Climb-up", up, "ladder out of the white cog room");
  if (ctInBlueRoom(here))
    return await ctClimb(bot, new Tile(2572, 9632, 0), "Climb-up", up, "ladder out of the blue cog room");
  if (ctInCage(here)) {
    await ctLeaveCage(bot);
    return false;
  }
  return await ctClimb(bot, CT_CELLAR_FOOT, "Climb-up", up, "cellar ladder");
}

// In the open part of the cellar, outside the sealed rooms.
async function ctToCellar(bot) {
  const here = localTile();
  if (ctInWhiteRoom(here) || ctInBlueRoom(here)) {
    await ctToSurface(bot);
    return false;
  }
  if (ctUnderground(here))
    return true;
  if ((here?.level ?? 0) > 0) {
    await bot.descendUpperFloorIfNeeded(CT_CELLAR_TOP, true);
    return false;
  }
  return await ctClimb(bot, CT_CELLAR_TOP, "Climb-down", ctUnderground, "cellar ladder");
}

async function ctWalkCellar(bot, tile, radius, label) {
  if (isWithinTile(tile, radius))
    return true;
  bot.status = `Clock Tower: walking to ${label}`;
  await walkNear(tile, radius, false);
  return isWithinTile(tile, radius);
}

async function ctTakeCog(bot, job, cog) {
  if (cog.colour === "black" && !job.data.cooled && findQuestItem(CT_WATER)) {
    const hot = GroundItems.query().where((g) => g.id === cog.id).withinOf(cog.spawn, 8).nearest();
    if (hot) {
      bot.status = "Clock Tower: cooling the black cog";
      await findQuestItem(CT_WATER).useOn(hot);
      await Execution.delayUntil(() => invCountById(CT_WATER) === 0 || ChatDialog.isOpen(), 6000);
      await advanceQuestDialog(bot, [], { label: "black cog" });
      job.data.cooled = invCountById(CT_WATER) === 0;
    }
    return;
  }
  await questLootGroundItems(bot, { ids: [cog.id], anchorTile: cog.spawn, radius: 8 });
  if (ChatDialog.isOpen()) {
    const res = await advanceQuestDialog(bot, [], { label: `${cog.colour} cog` });
    if (/red hot/i.test(res.texts.join(" ")))
      job.data.needWater = true;
  }
}

async function ctFetchBlue(bot, job, cog) {
  if (!ctInBlueRoom(localTile())) {
    if (await ctToCellar(bot))
      await ardPass(bot, job, { loc: { ids: [CT_SECRET_WALL], tile: new Tile(2576, 9631, 0), tolerance: 3 }, stand: new Tile(2576, 9631, 0), op: "Push", label: "secret wall", done: ctInBlueRoom });
    return;
  }
  await ctTakeCog(bot, job, cog);
}

// Poison the rats at the trough in their cage; dying they loosen the door to the white cog.
async function ctFetchWhite(bot, job, cog) {
  const here = localTile();
  if (ctInWhiteRoom(here)) {
    await ctTakeCog(bot, job, cog);
    return;
  }
  if (!ctInCage(here)) {
    if (!await ctToCellar(bot))
      return;
    if (!job.data.poisoned && invCountById(CT_POISON) === 0) {
      await ardTake(bot, CT_POISON, CT_POISON_SPAWN);
      return;
    }
    const lever = () => Locs.query().where((l) => l.id === CT_LEVER_OPEN).withinOf(CT_LEVER_STAND, 5).nearest();
    if (!isWithinTile(CT_CAGE_OUTSIDE, 8) || !lever()) {
      await ardUseLoc(bot, job, { loc: { ids: [CT_LEVER_SHUT, CT_LEVER_OPEN], tile: CT_LEVER_STAND, tolerance: 4 }, stand: CT_LEVER_STAND, op: "Pull", label: "rat cage lever", done: () => !!lever(), radius: 2 });
      return;
    }
    // The open gate is not on the walker's map: go to it, then one click through.
    if (await ctWalkCellar(bot, CT_CAGE_OUTSIDE, 0, "the rat cage")) {
      await DirectNavigator.walkTo(CT_CAGE_INSIDE, 0, 5000);
      if (!ctInCage(localTile()))
        questNoteFailure(bot, job.data, "rat cage gate");
    }
    return;
  }
  if (invCountById(CT_POISON) > 0) {
    await ardUseLoc(bot, job, { loc: { ids: [CT_TROUGH], tile: new Tile(2586, 9654, 0), tolerance: 6 }, stand: new Tile(2585, 9654, 0), itemId: CT_POISON, label: "food trough", done: () => invCountById(CT_POISON) === 0, radius: 2 });
    if (invCountById(CT_POISON) === 0)
      job.data.poisoned = true;
    return;
  }
  if (await ardPass(bot, job, { loc: { ids: [CT_RAT_GATE], tile: new Tile(2579, 9656, 0), tolerance: 3 }, stand: new Tile(2579, 9656, 0), op: "Go-through", label: "loose cage door", done: ctInWhiteRoom, gaps: 1 }))
    return;
  if ((job.data.stepFails?.["loose cage door"] ?? 0) < 3)
    return;
  job.data.poisoned = false; // still shut: fetch the poison
  await ctLeaveCage(bot);
}

async function ctPlace(bot, job, cog) {
  if (cog.colour === "black") {
    if (!await ctToCellar(bot) || !await ctWalkCellar(bot, cog.stand, 1, "the black spindle"))
      return;
  } else {
    if (!await ctToSurface(bot))
      return;
    const here = localTile();
    if ((here?.level ?? 0) !== cog.stand.level) {
      const up = cog.stand.level > (here?.level ?? 0);
      if ((here?.level ?? 0) === 0 && !isWithinTile(CT_CELLAR_TOP, 7)) {
        bot.status = "Clock Tower: walking back to the tower";
        await bot.safeWalkNear(CT_CELLAR_TOP, 2, "Clock Tower");
        return;
      }
      await climbTransition(bot, { locNames: ["Staircase", "Ladder"], direction: up ? "up" : "down", anchorTile: null, targetCheck: (t) => (t?.level ?? 0) === (here?.level ?? 0) + (up ? 1 : -1), radius: 9, label: "tower stairs" });
      return;
    }
  }
  await ardUseLoc(bot, job, { loc: { ids: [cog.spindle], tile: cog.stand, tolerance: 5 }, stand: cog.stand, itemId: cog.id, label: `${cog.colour} spindle`, done: () => invCountById(cog.id) === 0, radius: 1 });
  if (invCountById(cog.id) === 0)
    (job.data.placed ??= []).push(cog.colour);
  else if ((job.data.stepFails?.[`${cog.colour} spindle`] ?? 0) >= 4) {
    bot.log(`Clock Tower: the ${cog.colour} spindle is taken - dropping the spare cog`);
    await interactAny(findQuestItem(cog.id), ["Drop"]);
    (job.data.placed ??= []).push(cog.colour);
  }
}

export const CLOCK_TOWER_QUEST = {
  aioId: "clocktower",
  name: "Clock Tower",
  allowCrossWwm: false,
  side: "west",

  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("clocktower");
    if (isQuestComplete(status))
      return "complete";

    // The ogres by the red cog hit hard: out of food and hurt, get out and stock up.
    if (Skills.hpFraction() < 0.4 && !bot.heldFood()) {
      job.stage = "recover";
      if (ctUnderground(localTile())) {
        await ctToSurface(bot);
        return "in_progress";
      }
      if (bot.foodCount() > 0) {
        job.data.packed = false;
      } else {
        bot.status = "Clock Tower: resting";
        noteAlive();
        await Execution.delayTicks(15);
        return "in_progress";
      }
    }

    const started = status !== "not_started";
    if (started && !job.journalText)
      job.journalDirty = true;
    const next = CT_COGS.find((c) => !ctPlaced(job, c.colour)) ?? null;
    const held = ctHeld();
    const wantsWater = next?.colour === "black" && !held && !job.data.cooled && (!started || job.data.needWater !== false) && invCountById(CT_WATER) === 0;
    if (!held && next && (!job.data.packed || wantsWater)) {
      job.stage = "pack";
      if (ctUnderground(localTile()) && !await ctToSurface(bot))
        return "in_progress";
      const prep = await ensureQuestLoadout(bot, {
        required: next.colour === "black" ? [{ id: CT_WATER, qty: 1 }] : [], optionalFood: 8, bankTile: CT_BANK, keepIds: CT_KEEP
      });
      if (prep === "missing_items") {
        // Cooled on an earlier try, it can be taken without water.
        if (!started || job.data.needWater)
          return "abort_missing_items";
        job.data.needWater = false;
        job.data.packed = true;
      } else if (prep === "ready") {
        job.data.packed = true;
      }
      return "in_progress";
    }

    if (!started || !next) {
      job.stage = started ? "finish_kojo" : "start_kojo";
      if (!await ctToSurface(bot))
        return "in_progress";
      if ((localTile()?.level ?? 0) > 0) {
        await bot.descendUpperFloorIfNeeded(CT_KOJO, true);
        return "in_progress";
      }
      const res = await ardTalk(bot, job, "Brother Kojo", CT_KOJO, [/^ok old monk/i], { gaps: 1 });
      if (ardSaid(res, /trouble|when you've done|two to go|one left/i))
        job.data.placed = []; // the journal knows which one is missing
      return "in_progress";
    }

    if (held) {
      job.stage = `place_${held.colour}`;
      await ctPlace(bot, job, held);
      return "in_progress";
    }
    job.stage = `fetch_${next.colour}`;
    if (next.colour === "blue")
      await ctFetchBlue(bot, job, next);
    else if (next.colour === "white")
      await ctFetchWhite(bot, job, next);
    else if (await ctToCellar(bot) && await ctWalkCellar(bot, next.spawn, 1, `the ${next.colour} cog`))
      await ctTakeCog(bot, job, next);
    return "in_progress";
  },

  async onFinish(bot) {
    for (let i = 0; i < 8 && !await ctToSurface(bot); i++);
  }
};
