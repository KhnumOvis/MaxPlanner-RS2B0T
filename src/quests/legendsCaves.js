// src/quests/legendsCaves.js: Legends Quest — the caves under the Kharazi Jungle: Ungadulu's octagram, the trials (bookcase
// crevice, lockpick gate, three boulders, strength gate, jagged wall, rune wall), the gem room and its magic gate, the
// winch, and the Viyeldi caves below (six ledges, the three guardians, the lava furnace, the dragon's eye, the recess, the
// barrier and the source). Every pocket is sealed; each rung of `LEG_LADDER` is crossed by a script, both ways:
//   - the gates and boulders close behind us, so the lockpick, the pickaxe and the strength roll are paid on every trip;
//   - the rune wall stays open once all five runes are in; the magic gate eats an orb and a Charge Water Orb downwards and
//     pulls us through for free upwards; the rope stays tied to the winch (a Search hands it back);
//   - the ledges below the rope roll Agility downwards only, and a fall still lands below (up to 30 damage);
//   - going up, a missing pickaxe or Mining under 52 makes each boulder offer a climb straight back to the outer gate,
//     and Strength under 50 makes the inner gate offer a push through its gap, so nothing down here strands a bot.
import { ChatDialog, Execution, Game, Npcs, Skills } from "@rs2b0t/api";
import { interactAny, isWithinTile } from "../core/abiHelpers.js";
import { findQuestItem, questFitForFight, questNoteFailure, questSetProgress } from "./helpers.js";
import {
  LEG_AT, LEG_GEMS, LEG_GUARDIANS, LEG_ID, LEG_LADDER, LEG_LOC, LEG_NAME, LEG_NPC, LEG_ORB_CAST, LEG_PICKAXES, LEG_S, LEG_SECTIONS,
  LEG_WALL_RUNES, legDrinkPrayer, legDrop, legEat, legFight, legFindLoc, legFindNpc, legHas, legHeld, legListen, legPickUp, legPocket, legRoom,
  legRung, legTalk, legTile, legUseLoc, legWalk, legZone
} from "./legendsCommon.js";

const LEG_YES_PLEASE = [/^yes please!?$/i];
const LEG_STRONG = [/^yes, i'm very strong/i, /^yes, i'll try to push through/i];
const LEG_TIRED = /you run out of steam/i; // one Strength is gone already; reading on takes one or two more
const LEG_LEDGE_YES = [/^yes, i can think of nothing more exciting/i, /^yes, i want to climb over the rocks/i];
const LEG_PICK_LEVEL = { 1275: 41, 1271: 31, 1273: 21, 1269: 6, 1267: 1, 1265: 1 };

export const legPickaxe = () => LEG_PICKAXES.find((id) => legHas(id) && Skills.level("mining") >= LEG_PICK_LEVEL[id]) ?? null;
export const legCanCast = () => legHas(LEG_ID.ORB) && legHeld([LEG_ID.WATER_RUNE]) >= LEG_ORB_CAST.water && legHeld([LEG_ID.COSMIC]) >= LEG_ORB_CAST.cosmic;

// One rung of the ladder, either way: where to stand, what to click, what to answer. `need` says what the crossing
// wants in the pack or in the stats; a level drained below the mark comes back by itself, so that is a wait.
const LEG_DOWN = {
  shamanCave: { stand: legTile(2795, 9338), ids: LEG_LOC.BOOKCASE, op: "Search", answers: LEG_YES_PLEASE, label: "the crevice behind the bookcase" },
  crevice: { stand: legTile(2809, 9333), ids: LEG_LOC.OUTER_GATE, op: "Search", through: legTile(2809, 9331), label: "the lockpick gate",
    need: () => !legHas(LEG_ID.LOCKPICK) ? "lockpick" : Skills.effective("thieving") < 50 ? "wait:thieving" : null },
  outerGate: { stand: legTile(2809, 9329), ids: [LEG_LOC.BOULDERS[0]], op: "Smash-to-bits", label: "the first boulder", need: () => legMineNeed() },
  boulderOne: { stand: legTile(2809, 9325), ids: [LEG_LOC.BOULDERS[1]], op: "Smash-to-bits", label: "the second boulder", need: () => legMineNeed() },
  boulderTwo: { stand: legTile(2809, 9321), ids: [LEG_LOC.BOULDERS[2]], op: "Smash-to-bits", label: "the third boulder", need: () => legMineNeed() },
  innerGate: { stand: legTile(2809, 9315), ids: LEG_LOC.INNER_GATE, op: "Open", answers: LEG_STRONG, through: legTile(2809, 9313), label: "the strength gate", stopSaid: LEG_TIRED,
    need: () => Skills.effective("strength") < 50 ? "wait:strength" : null },
  trials: { stand: legTile(2790, 9295), ids: LEG_LOC.JAGGED_WALL, op: "Jump-over", label: "the jagged wall", need: () => Skills.effective("agility") < 50 ? "wait:agility" : null },
  viyeldiLedge: { stand: legTile(2378, 4717), ids: 2959, op: "Climb-over", answers: LEG_LEDGE_YES, label: "the first rocky ledge", hp: 12 },
  descentOne: { stand: legTile(2377, 4727), ids: 2960, op: "Climb-over", answers: LEG_LEDGE_YES, label: "the second rocky ledge", hp: 12 },
  descentTwo: { stand: legTile(2382, 4730), ids: 2961, op: "Climb-over", answers: LEG_LEDGE_YES, label: "the third rocky ledge", hp: 12 },
  descentThree: { stand: legTile(2386, 4727), ids: 2962, op: "Climb-over", answers: LEG_LEDGE_YES, label: "the first rocks", hp: 32 },
  descentFour: { stand: legTile(2390, 4725), ids: 2963, op: "Climb-over", answers: LEG_LEDGE_YES, label: "the second rocks", hp: 32 },
  descentFive: { stand: legTile(2390, 4719), ids: 2964, op: "Climb-over", answers: LEG_LEDGE_YES, label: "the third rocks", hp: 32 },
  viyeldiMain: { stand: legTile(2421, 4691), ids: LEG_LOC.BARRIER, op: "Walk-through", label: "the shimmering barrier" }
};
const LEG_UP = {
  crevice: { stand: legTile(2800, 9340), ids: LEG_LOC.CREVICE_BACK, op: "Search", answers: LEG_YES_PLEASE, label: "the crevice back into the cave" },
  outerGate: { stand: legTile(2809, 9331), ids: LEG_LOC.OUTER_GATE, op: "Open", through: legTile(2809, 9333), label: "the lockpick gate's lever" },
  boulderOne: { stand: legTile(2809, 9325), ids: [LEG_LOC.BOULDERS[0]], op: "Smash-to-bits", answers: [/^yes, i'll try to climb out/i], label: "the first boulder from below" },
  boulderTwo: { stand: legTile(2809, 9321), ids: [LEG_LOC.BOULDERS[1]], op: "Smash-to-bits", answers: [/^yes, i'll try to climb out/i], label: "the second boulder from below" },
  innerGate: { stand: legTile(2809, 9317), ids: [LEG_LOC.BOULDERS[2]], op: "Smash-to-bits", answers: [/^yes, i'll try to climb out/i], label: "the third boulder from below" },
  trials: { stand: legTile(2809, 9313), ids: LEG_LOC.INNER_GATE, op: "Open", answers: LEG_STRONG, through: legTile(2809, 9315), label: "the strength gate from below", stopSaid: LEG_TIRED },
  wallRoom: { stand: legTile(2789, 9296), ids: LEG_LOC.JAGGED_WALL, op: "Jump-over", label: "the jagged wall from the rune room", need: () => Skills.effective("agility") < 50 ? "wait:agility" : null },
  gemRoom: { stand: legTile(2775, 9303), near: legTile(2776, 9303), ids: LEG_LOC.MARKED_WALL, op: "Use", answers: [/^yes, i'll go through!?$/i], label: "the marked wall out of the gem room" },
  winchRoom: { stand: legTile(2763, 9319), near: legTile(2762, 9317), ids: LEG_LOC.MAGIC_GATE, op: "Open", label: "the magic gate back south" },
  viyeldiLedge: { stand: legTile(2377, 4712), ids: LEG_LOC.CLIMB_ROPE, op: "Climb", label: "the rope up to the winch" },
  descentOne: { stand: legTile(2376, 4717), ids: 2959, op: "Climb-over", label: "the first rocky ledge up" },
  descentTwo: { stand: legTile(2378, 4728), ids: 2960, op: "Climb-over", label: "the second rocky ledge up" },
  descentThree: { stand: legTile(2382, 4728), ids: 2961, op: "Climb-over", label: "the third rocky ledge up" },
  descentFour: { stand: legTile(2388, 4728), ids: 2962, op: "Climb-over", label: "the first rocks up" },
  descentFive: { stand: legTile(2390, 4723), ids: 2963, op: "Climb-over", label: "the second rocks up" },
  viyeldiMain: { stand: legTile(2390, 4717), ids: 2964, op: "Climb-over", label: "the third rocks up" },
  viyeldiSource: { stand: legTile(2421, 4689), ids: LEG_LOC.BARRIER, op: "Walk-through", label: "the shimmering barrier north" }
};

function legMineNeed() {
  if (!legPickaxe())
    return "pickaxe";
  return Skills.effective("mining") < 52 ? "wait:mining" : null;
}

// One try at the crossing out of the pocket we stand in, one rung `dir` (+1 down, -1 up). Returns null after trying, or
// what blocks it: an item name, or "wait:<skill>" for a drained level.
async function legCross(bot, job, pocket, dir) {
  const rung = legRung(pocket);
  const to = LEG_LADDER[rung + dir];
  if (dir > 0 && pocket === "wallRoom")
    return await legRuneWall(bot, job);
  if (dir > 0 && pocket === "gemRoom")
    return await legMagicGate(bot, job);
  if (dir > 0 && pocket === "winchRoom")
    return await legWinch(bot, job);
  const spec = (dir > 0 ? LEG_DOWN : LEG_UP)[pocket];
  if (!spec || !to)
    return "no crossing";
  const blocked = spec.need?.();
  if (blocked)
    return blocked;
  if (spec.hp && Skills.effective("hitpoints") <= spec.hp && await legEat(bot, 0.99))
    return null; // a fall from these rocks takes up to 30
  // Lock, boulders and strength gate are coin flips at 50: a streak of misses is no stall, so every third try counts as a
  // new stage, up to 30 tries.
  const way = `${pocket}_${dir > 0 ? "down" : "up"}`;
  const tries = job.data.crossing === way ? job.data.crossTries + 1 : 0;
  Object.assign(job.data, { crossing: way, crossTries: tries });
  job.stage = `cross_${way}${tries >= 3 ? `_${Math.min(10, Math.floor(tries / 3))}` : ""}`;
  const there = () => {
    const p = legPocket();
    return dir > 0 ? legRung(p) > rung : (p === to || legRung(p) < rung);
  };
  await legUseLoc(bot, job, { ids: spec.ids, near: spec.near ?? spec.stand, tol: 4, stand: spec.stand, radius: 1, op: spec.op, matchers: spec.answers ?? [], done: there, stopSaid: spec.stopSaid ?? null, waitMs: 12000, label: spec.label });
  if (!there() && spec.through) {
    await Execution.delayTicks(2); // the doors swing and move us a tick or two after the last box
    if (!there())
      await legWalk(spec.through, 0);
  }
  if (there()) {
    await legRoom(bot, 0); // the boulders hand out a rock per smash
    await legDropRocks();
    return null;
  }
  if (questNoteFailure(bot, job.data, `cross ${pocket} ${dir}`) % 12 === 0)
    bot.log(`${LEG_NAME}: ${spec.label} has not let us through after 12 tries`);
  return null;
}

async function legDropRocks() {
  if (legHas(LEG_ID.SWAMP_ROCK)) {
    await Execution.delayTicks(3); // the smash still moves us; a drop before it ends is ignored
    await legDrop([LEG_ID.SWAMP_ROCK]);
  }
}

// The rune wall: Use once all five are in; otherwise feed soul, mind, earth, law, law. A rune already in burns and drops
// (5 damage), which also tells us that slot is filled: it is picked back up and the next rune tried.
async function legRuneWall(bot, job) {
  const inGem = () => legPocket() === "gemRoom";
  const stand = legTile(2780, 9306);
  if (!isWithinTile(stand, 1)) {
    await legWalk(stand, 0);
    return null;
  }
  const wall = legFindLoc(LEG_LOC.MARKED_WALL, legTile(2779, 9305), 3);
  if (!wall)
    return "the marked wall";
  if (!job.data.wallFed && !LEG_WALL_RUNES.some(legHas)) {
    job.data.wallFed = true; // nothing to feed: the wall is open, or we are short of runes (the Use says which)
  }
  if (job.data.wallFed) {
    job.stage = "rune_wall_use";
    const heard = await legListen(() => interactAny(wall, ["Use"]), (h) => /no way to use|perhaps you should search/.test(h) || ChatDialog.isOpen() || inGem(), 10);
    if (ChatDialog.isOpen())
      await legTalk(bot, job, [/^yes, i'll go through!?$/i], { label: "marked wall", stopWhen: inGem });
    if (inGem()) {
      job.data.wallOpen = true;
      return null;
    }
    if (/no way to use|perhaps you should search/.test(heard)) {
      if (job.data.wallAllTried || !LEG_WALL_RUNES.some(legHas))
        return "soul, mind, earth and law runes for the marked wall";
      Object.assign(job.data, { wallFed: false, wallNext: 0 });
    }
    return null;
  }
  let next = job.data.wallNext ?? 0;
  while (next < LEG_WALL_RUNES.length && !legHas(LEG_WALL_RUNES[next]))
    next++;
  if (next >= LEG_WALL_RUNES.length) {
    Object.assign(job.data, { wallFed: true, wallAllTried: true });
    return null;
  }
  job.data.wallNext = next;
  const runeId = LEG_WALL_RUNES[next];
  const rune = findQuestItem(runeId);
  if (!rune) {
    job.data.wallNext = next + 1;
    return null;
  }
  job.stage = `rune_wall_${next}`;
  if (await legEat(bot, 0.5))
    return null;
  const before = legHeld([runeId]);
  const heard = await legListen(() => rune.useOn(wall), (h) => /burns red hot|depression/.test(h) || legHeld([runeId]) < before || ChatDialog.isOpen() || inGem(), 10);
  let said = "";
  if (ChatDialog.isOpen())
    said = (await legTalk(bot, job, [/^yes, i'll go through!?$/i], { label: "marked wall", stopWhen: inGem })).said;
  if (/burns red hot/.test(heard)) {
    await legPickUp(bot, [runeId], 3);
    job.data.wallNext = next + 1;
  } else if (/depression/.test(said) || /depression/.test(heard) || legHeld([runeId]) < before || inGem()) {
    job.data.wallNext = next + 1;
  }
  if (inGem())
    Object.assign(job.data, { wallFed: true, wallOpen: true, wallAllTried: false });
  return null;
}

// The magic gate takes a Charge Water Orb cast on it, with the orb in the pack: it eats the orb and the runes and blows us
// into the winch room.
async function legMagicGate(bot, job) {
  if (!legCanCast())
    return "an unpowered orb, 30 water and 3 cosmic runes";
  if (Skills.effective("magic") < 56)
    return "wait:magic";
  const stand = legTile(2763, 9311);
  if (!isWithinTile(stand, 1)) {
    await legWalk(stand, 1);
    return null;
  }
  const gate = legFindLoc(LEG_LOC.MAGIC_GATE, legTile(2762, 9313), 2);
  if (!gate)
    return "the magic gate";
  job.stage = "magic_gate";
  for (const spell of ["Charge Water Orb", "Charge water orb"]) {
    if (await Game.castOnLoc(spell, gate))
      break;
  }
  await Execution.delayUntil(() => legPocket() === "winchRoom" || ChatDialog.isOpen(), 9000);
  if (ChatDialog.isOpen())
    await legTalk(bot, job, [], { label: "magic gate", stopWhen: () => legPocket() === "winchRoom" });
  if (legPocket() !== "winchRoom")
    questNoteFailure(bot, job.data, "magic gate");
  return null;
}

// The winch: the bravery potion first (its bit is what lets us climb), the rope tied once, then Climb-down. A climb with
// the potion's bit unset only says "a terrible fear grips you".
async function legWinch(bot, job) {
  const onLedge = () => legPocket() === "viyeldiLedge";
  const potion = findQuestItem(LEG_ID.BRAVERY);
  if (potion && !job.data.brave) {
    job.stage = "drink_bravery";
    await interactAny(potion, ["Drink"]);
    await legTalk(bot, job, [/^yes, i'll bravely drink/i], { label: "bravery potion", stopWhen: () => !legHas(LEG_ID.BRAVERY) });
    if (!legHas(LEG_ID.BRAVERY))
      job.data.brave = true;
    return null;
  }
  const stand = legTile(2760, 9328);
  if (!isWithinTile(stand, 2)) {
    await legWalk(stand, 1);
    return null;
  }
  const roped = legFindLoc(LEG_LOC.WINCH_ROPE, legTile(2759, 9329), 2);
  if (!roped) {
    const bare = legFindLoc(LEG_LOC.WINCH, legTile(2759, 9329), 2);
    if (!bare)
      return "the winch";
    job.stage = "winch_rope";
    if (!job.data.ropeSearched) {
      job.data.ropeSearched = true; // tied on an earlier trip: Search hands the rope back for 30 ticks
      await interactAny(bare, ["Search"]);
    } else if (legHas(LEG_ID.ROPE)) {
      await findQuestItem(LEG_ID.ROPE).useOn(bare);
    } else {
      job.data.ropeSearched = false;
      return "a rope for the winch";
    }
    await Execution.delayUntil(() => !!legFindLoc(LEG_LOC.WINCH_ROPE, legTile(2759, 9329), 2), 4000);
    return null;
  }
  if (Skills.effective("hitpoints") <= Math.ceil(Skills.level("hitpoints") / 3) + 2 && await legEat(bot, 0.99))
    return null; // a slip costs a third of the base hitpoints
  job.stage = "winch_climb";
  const heard = await legListen(async () => {
    await interactAny(roped, ["Climb-down"]);
    await legTalk(bot, job, [/^yes, i'll shimmy down/i], { label: "winch", stopWhen: onLedge });
  }, (h) => /too scary|terrible fear grips/.test(h) || onLedge(), 12);
  if (onLedge()) {
    job.data.brave = true;
    job.data.ropeSearched = false;
    questSetProgress(job, Math.max(job.data.progress ?? 0, LEG_S.LOWER));
    return null;
  }
  if (/too scary|terrible fear grips/.test(heard)) {
    job.data.brave = false;
    return "a bravery potion";
  }
  return null;
}

// One move toward `target` (a pocket name), from anywhere in the caves. "there" once in it; "moving" while crossing; else
// what blocks the next crossing.
export async function legCaveMove(bot, job, target) {
  const here = legPocket();
  if (!here)
    return "outside";
  if (here === target)
    return "there";
  if (here === "octagram") {
    await legLeaveOctagram(bot, job);
    return "moving";
  }
  const dir = legRung(target) > legRung(here) ? 1 : -1;
  const blocked = await legCross(bot, job, here, dir);
  if (!blocked)
    return "moving";
  if (blocked.startsWith("wait:")) {
    const skill = blocked.slice(5);
    job.stage = `wait_${skill}_${Skills.effective(skill)}`; // a drained level comes back a point a minute
    bot.status = `${LEG_NAME}: waiting for ${skill} to come back (${Skills.effective(skill)})`;
    await legEat(bot, 0.9);
    await Execution.delayTicks(10);
    return "moving";
  }
  return blocked;
}

// ---- The shaman cave and the octagram ----
const legInOcto = () => legPocket() === "octagram";

// Into the octagram: sacred water on the flames before the demon is gone, a touch after. Each splash is one of the bowl's
// ten doses.
export async function legEnterOctagram(bot, job, stage) {
  if (legInOcto())
    return "there";
  if (legPocket() !== "shamanCave")
    return await legCaveMove(bot, job, "shamanCave");
  if (stage < LEG_S.FIRE_DEAD && !legHas(LEG_ID.BOWL_HOLY))
    return "sacred water in the blessed bowl";
  job.stage = "into_octagram";
  await legUseLoc(bot, job, { ids: LEG_LOC.FIRE_WALL, near: legTile(2787, 9328), tol: 1, stand: LEG_AT.fireOut, radius: 0,
    op: stage < LEG_S.FIRE_DEAD ? null : "Touch", itemId: stage < LEG_S.FIRE_DEAD ? LEG_ID.BOWL_HOLY : null, done: legInOcto, waitMs: 6000, label: "the flames of the octagram" });
  return legInOcto() ? "there" : "moving";
}

export async function legLeaveOctagram(bot, job) {
  if (!legInOcto())
    return true;
  const stage = job.data.progress ?? 0;
  const outside = () => legPocket() === "shamanCave";
  job.stage = "out_of_octagram";
  if (stage >= LEG_S.FIRE_DEAD || legHas(LEG_ID.BOWL_HOLY)) {
    await legUseLoc(bot, job, { ids: LEG_LOC.FIRE_WALL, near: legTile(2787, 9328), tol: 1, stand: LEG_AT.fireIn, radius: 0,
      op: legHas(LEG_ID.BOWL_HOLY) ? null : "Touch", itemId: legHas(LEG_ID.BOWL_HOLY) ? LEG_ID.BOWL_HOLY : null, done: outside, waitMs: 6000, label: "the flames, outwards" });
    if (outside())
      return true;
  }
  // No water and the demon still about: the leap (an Agility roll, a burn and a few drained levels, but out).
  if (questNoteFailure(bot, job.data, "octagram out") >= 3) {
    await legUseLoc(bot, job, { ids: LEG_LOC.FIRE_WALL, near: legTile(2787, 9328), tol: 3, stand: null, op: "Investigate",
      matchers: [/^leap out of the flaming octagram/i], done: outside, waitMs: 8000, label: "the leap out of the octagram" });
  }
  return outside();
}

export async function legLeaveCave(bot, job) {
  const out = () => legZone() === "jungle";
  if (legPocket() !== "shamanCave")
    return out();
  job.stage = "cave_exit";
  await legUseLoc(bot, job, { ids: LEG_LOC.CAVE_EXIT, near: legTile(2773, 9342), tol: 2, stand: LEG_AT.caveMouth, radius: 0, op: ["Walk through", "Walk-through"], done: out, waitMs: 8000, label: "the cave entrance" });
  return out();
}

// Up and out of the caves onto the jungle floor, one crossing per call. True once out.
export async function legClimbOut(bot, job) {
  const zone = legZone();
  if (zone !== "caves" && zone !== "viyeldi")
    return true;
  if (await legEat(bot, 0.5))
    return false;
  const here = legPocket();
  if (here === "shamanCave") {
    await legLeaveCave(bot, job);
    return legZone() === "jungle";
  }
  const res = await legCaveMove(bot, job, "shamanCave");
  if (res !== "moving" && res !== "there")
    bot.log(`${LEG_NAME}: on the way out at ${here}: ${res}`);
  return false;
}

// Investigate the flames from outside: Ungadulu answers through them. "Who are you?" unlocks Gujuo's pure-water answer,
// "Where do I get pure water from?" ends the talk with him convulsing.
export async function legUngaduluThroughFlames(bot, job) {
  if (legPocket() !== "shamanCave")
    return await legCaveMove(bot, job, "shamanCave");
  job.stage = "ungadulu_flames";
  const wall = legFindLoc(LEG_LOC.FIRE_WALL, legTile(2788, 9325), 2);
  if (!isWithinTile(legTile(2787, 9325), 1) || !wall) {
    await legWalk(legTile(2787, 9325), 1);
    return "moving";
  }
  await interactAny(wall, ["Investigate"]);
  const res = await legTalk(bot, job, [/^who are you\?/i, /^how can i extinguish the flames/i, /^where do i get pure water from/i], { label: "Ungadulu" });
  if (/where do i get pure water from/.test(res.said)) {
    job.data.askedUngadulu = true;
    questSetProgress(job, Math.max(job.data.progress ?? 0, LEG_S.SPOKE));
  }
  return "moving";
}

// Inside the octagram: a held item on Ungadulu (the book, the black dagger), or a talk for the seeds.
export async function legAtUngadulu(bot, job, { itemId = null, matchers = [], done, label }) {
  if (done())
    return "done";
  if (!legInOcto())
    return await legEnterOctagram(bot, job, job.data.progress ?? 0);
  const shaman = legFindNpc(LEG_NPC.UNGADULU, LEG_AT.ungadulu, 10);
  if (!shaman) {
    await Execution.delayTicks(3);
    return "moving";
  }
  if (!isWithinTile(shaman.tile(), 1)) {
    await legWalk(shaman.tile(), 1);
    return "moving";
  }
  job.stage = `ungadulu_${label.replace(/\W+/g, "_")}`;
  if (itemId !== null) {
    const item = findQuestItem(itemId);
    if (!item)
      return "missing";
    await item.useOn(shaman);
  } else {
    await interactAny(shaman, ["Talk-to"]);
  }
  await Execution.delayUntil(() => done() || ChatDialog.isOpen(), 6000);
  if (ChatDialog.isOpen())
    await legTalk(bot, job, matchers, { label, stopWhen: done });
  return done() ? "done" : "moving";
}

// ---- The gem room: each cut gem on its carved rock; the seventh conjures the Book of Binding in the middle for 500
// ticks. With all seven bits set and no book about, a Search of any rock conjures it again ----
export async function legGemRoom(bot, job) {
  if (legHas(LEG_ID.BOOK))
    return "done";
  if (legPocket() !== "gemRoom")
    return await legCaveMove(bot, job, "gemRoom");
  if (await legPickUp(bot, [LEG_ID.BOOK], 20))
    return legHas(LEG_ID.BOOK) ? "done" : "moving";
  const gem = LEG_GEMS.find((g) => legHas(g.cut) && !(job.data.gemsSpare ?? []).includes(g.cut));
  if (!gem) {
    job.stage = "gem_room_search";
    const rock = legFindLoc(LEG_LOC.GEM_ROCK, LEG_GEMS[0].rock, 1);
    if (!rock) {
      await legWalk(LEG_GEMS[0].rock, 2);
      return "moving";
    }
    await interactAny(rock, ["Search"]);
    await Execution.delayUntil(() => !!ChatDialog.isOpen(), 4000);
    const res = ChatDialog.isOpen() ? await legTalk(bot, job, [], { label: "carved rock" }) : { said: "" };
    await Execution.delayTicks(16); // the conjuring is a 13-tick show
    if (await legPickUp(bot, [LEG_ID.BOOK], 20))
      return "done";
    if (/delicate inscription/.test(res.said) && questNoteFailure(bot, job.data, "gem search") >= 2)
      return "the seven cut gems";
    return "moving";
  }
  job.stage = `gem_${gem.name.replace(/\W+/g, "_")}`;
  const heard = await legListen(async () => {
    await legUseLoc(bot, job, { ids: LEG_LOC.GEM_ROCK, near: gem.rock, tol: 0, stand: gem.rock, radius: 2, itemId: gem.cut,
      done: () => !legHas(gem.cut), waitMs: 6000, label: `the ${gem.name} on its rock` });
  }, (h) => /already placed|starts spinning/.test(h), 4);
  if (legHas(gem.cut) && /already placed/.test(heard)) {
    // Its bit is set and the spare stays in the pack; bank it on the way out.
    job.data.gemsSpare = [...new Set([...(job.data.gemsSpare ?? []), gem.cut])];
  }
  if (!LEG_GEMS.some((g) => legHas(g.cut) && !(job.data.gemsSpare ?? []).includes(g.cut))) {
    await Execution.delayTicks(16);
    await legPickUp(bot, [LEG_ID.BOOK], 20);
  }
  return legHas(LEG_ID.BOOK) ? "done" : "moving";
}

// ---- Viyeldi caves ----
const LEG_SWEEP = [legTile(2410, 4700), legTile(2385, 4710), legTile(2400, 4725), legTile(2420, 4715)];

// The three guardians each give their third of the dragon heart once (none for a third already held or in the furnace);
// every third goes into the lava furnace as it comes, and the third one fuses the heart crystal.
export async function legHeartCrystal(bot, job, placed) {
  if (legHas(LEG_ID.HEART) || legHas(LEG_ID.HEART_GLOW))
    return "done";
  if (legPocket() !== "viyeldiMain")
    return await legCaveMove(bot, job, "viyeldiMain");
  const held = LEG_SECTIONS.find(legHas);
  if (held) {
    if (Skills.effective("crafting") < 50)
      return await legCaveWait(bot, job, "crafting");
    job.stage = "lava_furnace";
    await legUseLoc(bot, job, { ids: LEG_LOC.FURNACE, near: legTile(2426, 4726), tol: 2, stand: legTile(2425, 4725), radius: 2, itemId: held,
      done: () => !legHas(held), waitMs: 6000, label: "the lava furnace" });
    if (!legHas(held))
      job.data.placed = [...new Set([...(job.data.placed ?? []), held])];
    return "moving";
  }
  if (!await legRoom(bot, 1))
    return "a free slot for the crystal";
  // The guardian we fought is gone and left nothing: his third is in the furnace already (or with the heart).
  const tgt = job.data.guardianTarget;
  if (tgt && !ChatDialog.isOpen()) {
    const alive = Npcs.query().where((n) => !!n && n.index === tgt.index && n.id === tgt.id).within(40).nearest();
    if (!alive) {
      job.data.guardianTarget = null;
      if (!legHas(tgt.section))
        job.data.noCrystal = [...new Set([...(job.data.noCrystal ?? []), tgt.id])];
    }
  }
  const owed = LEG_GUARDIANS.filter((g) => !(job.data.placed ?? []).includes(g.section) && !(job.data.noCrystal ?? []).includes(g.npc));
  if (owed.length === 0) {
    if (placed >= 3)
      return "moving"; // the heart is fused: its box is still up
    job.data.noCrystal = []; // all visited and still short: go round again
    return "moving";
  }
  const g = owed.map((o) => ({ o, n: legFindNpc(o.npc, null, 40) })).find((x) => x.n && legPocket(x.n.tile()) === "viyeldiMain");
  if (!g) {
    const i = (job.data.sweep = ((job.data.sweep ?? -1) + 1) % LEG_SWEEP.length);
    job.stage = "guardian_search";
    await legWalk(LEG_SWEEP[i], 3);
    return "moving";
  }
  job.stage = `guardian_${g.o.name.replace(/\W+/g, "_")}`;
  if (!job.data.guardianTarget)
    job.data.guardianTarget = { id: g.o.npc, index: g.n.index, section: g.o.section };
  const res = await legFight(bot, job, [g.o.npc], { won: () => legHas(g.o.section), label: g.o.name, radius: 40 });
  if (res === "retreat")
    return "retreat";
  if (ChatDialog.isOpen())
    await legTalk(bot, job, [], { label: g.o.name, stopWhen: () => legHas(g.o.section) });
  if (legHas(g.o.section))
    job.data.guardianTarget = null;
  return "moving";
}

async function legCaveWait(bot, job, skill) {
  job.stage = `wait_${skill}_${Skills.effective(skill)}`;
  await Execution.delayTicks(10);
  return "moving";
}

export async function legChargeHeart(bot, job) {
  if (legHas(LEG_ID.HEART_GLOW))
    return "done";
  if (legPocket() !== "viyeldiMain")
    return await legCaveMove(bot, job, "viyeldiMain");
  job.stage = "dragons_eye";
  await legUseLoc(bot, job, { ids: LEG_LOC.DRAGONS_EYE, near: legTile(2410, 4715), tol: 1, stand: legTile(2409, 4715), radius: 1, itemId: LEG_ID.HEART,
    done: () => legHas(LEG_ID.HEART_GLOW), waitMs: 6000, label: "the dragon's eye" });
  return legHas(LEG_ID.HEART_GLOW) ? "done" : "moving";
}

export async function legFillRecess(bot, job) {
  if (legPocket() !== "viyeldiMain")
    return await legCaveMove(bot, job, "viyeldiMain");
  job.stage = "recess";
  await legUseLoc(bot, job, { ids: LEG_LOC.RECESS, near: legTile(2422, 4691), tol: 1, stand: legTile(2422, 4692), radius: 1, itemId: LEG_ID.HEART_GLOW,
    done: () => !legHas(LEG_ID.HEART_GLOW), waitMs: 6000, label: "the heart-shaped recess" });
  if (!legHas(LEG_ID.HEART_GLOW))
    questSetProgress(job, LEG_S.RECESS);
  return "moving";
}

const LEG_BOULDER_AT = legTile(2386, 4689);
const LEG_BOULDER_STAND = legTile(2389, 4689); // it moves only when pushed from its east side

// Push the source boulder: before the second demon this calls Echned Zekin; after it the spring flows for 30 ticks.
async function legPushBoulder(bot, job) {
  if (legPocket() !== "viyeldiSource")
    return await legCaveMove(bot, job, "viyeldiSource");
  if (!isWithinTile(LEG_BOULDER_STAND, 0)) {
    await legWalk(LEG_BOULDER_STAND, 0);
    return "moving";
  }
  const boulder = legFindNpc(LEG_NPC.BOULDER, LEG_BOULDER_AT, 3);
  if (!boulder)
    return "the source boulder";
  job.stage = "push_boulder";
  await interactAny(boulder, ["Push"]);
  await Execution.delayUntil(() => ChatDialog.isOpen() || !!legFindLoc(LEG_LOC.SOURCE_POOL, LEG_BOULDER_AT, 3) || !!legFindNpc(LEG_NPC.ECHNED, null, 8), 6000);
  return "pushed";
}

const LEG_ECHNED_YES = [/^er\.\.\. me\?/i, /^yes, i need it for my quest/i, /^what can i do about that\?/i, /^i'll do what i must to get the water/i, /^ok, i'll do it/i];

// Echned Zekin hands over the black dagger (stage 19 to 20).
export async function legTakeDagger(bot, job) {
  if (legHas(LEG_ID.DAGGER) || legHas(LEG_ID.HOLY_FORCE))
    return "done";
  if (!ChatDialog.isOpen() && !legFindNpc(LEG_NPC.ECHNED, null, 8)) {
    const res = await legPushBoulder(bot, job);
    if (res !== "pushed")
      return res;
  }
  job.stage = "echned_dagger";
  if (!ChatDialog.isOpen()) {
    const spirit = legFindNpc(LEG_NPC.ECHNED, null, 8);
    if (spirit)
      await interactAny(spirit, ["Talk-to"]);
  }
  const res = await legTalk(bot, job, LEG_ECHNED_YES, { label: "Echned Zekin", stopWhen: () => legHas(LEG_ID.DAGGER) && !ChatDialog.isOpen() });
  if (legHas(LEG_ID.DAGGER))
    questSetProgress(job, LEG_S.DAGGER);
  else if (res.unknown)
    questNoteFailure(bot, job.data, "echned");
  return legHas(LEG_ID.DAGGER) ? "done" : "moving";
}

// With the Holy Force: push, answer the spirit "I don't have the dagger." (he stays; the goodbye would delete him), cast
// the spell at him and kill what he turns into.
export async function legSourceDemon(bot, job) {
  const demon = legFindNpc(LEG_NPC.NEZIKCHENED, null, 16);
  if (demon) {
    job.data.sawDemon2 = true;
    job.stage = "nezikchened_source";
    const res = await legFight(bot, job, [LEG_NPC.NEZIKCHENED], { won: () => !legFindNpc(LEG_NPC.NEZIKCHENED, null, 16), label: "Nezikchened at the source", radius: 16 });
    return res === "retreat" ? "retreat" : "moving";
  }
  if (job.data.sawDemon2) {
    job.data.sawDemon2 = false;
    job.journalDirty = true;
    await Execution.delayTicks(6); // the stage moves as he crumbles
    return "moving";
  }
  if (!legHas(LEG_ID.HOLY_FORCE))
    return "the Holy Force";
  const spirit = legFindNpc(LEG_NPC.ECHNED, null, 5);
  if (!spirit && !ChatDialog.isOpen()) {
    const res = await legPushBoulder(bot, job);
    return res === "pushed" ? "moving" : res;
  }
  if (ChatDialog.isOpen()) {
    await legTalk(bot, job, [/^i don't have the dagger/i, /^i haven't slayed viyeldi yet/i], { label: "Echned Zekin" });
    return "moving";
  }
  await legDrinkPrayer(bot, Math.min(30, Skills.level("prayer")));
  if (!await questFitForFight(bot, { needs: 0 })) // the prayer carries this fight, not the food
    return "retreat";
  job.stage = "holy_force";
  await interactAny(findQuestItem(LEG_ID.HOLY_FORCE), ["Cast Spell", "Cast spell"]);
  await Execution.delayUntil(() => !!legFindNpc(LEG_NPC.NEZIKCHENED, null, 16), 6000);
  return "moving";
}

// After the second demon the spring flows for 30 ticks per push; the empty blessed bowl is filled in that window.
export async function legSourceWater(bot, job) {
  if (legHas(LEG_ID.BOWL_HOLY))
    return "done";
  if (!legHas(LEG_ID.BOWL_BLESSED))
    return "an empty blessed bowl";
  const pool = legFindLoc(LEG_LOC.SOURCE_POOL, LEG_BOULDER_AT, 3);
  if (!pool) {
    const res = await legPushBoulder(bot, job);
    return res === "pushed" ? "moving" : res;
  }
  job.stage = "source_water";
  await findQuestItem(LEG_ID.BOWL_BLESSED).useOn(pool);
  await Execution.delayUntil(() => legHas(LEG_ID.BOWL_HOLY) || ChatDialog.isOpen(), 6000);
  if (ChatDialog.isOpen())
    await legTalk(bot, job, [], { label: "the source" });
  if (legHas(LEG_ID.BOWL_HOLY))
    questSetProgress(job, LEG_S.SACRED);
  return legHas(LEG_ID.BOWL_HOLY) ? "done" : "moving";
}

// The first demon: the Book of Binding opened at Ungadulu inside the octagram (the prayer drops to a tenth as he comes).
export async function legFireDemon(bot, job) {
  const demon = legFindNpc(LEG_NPC.NEZIKCHENED, null, 16);
  if (demon) {
    job.data.sawDemon1 = true;
    job.stage = "nezikchened_octagram";
    const res = await legFight(bot, job, [LEG_NPC.NEZIKCHENED], { won: () => !legFindNpc(LEG_NPC.NEZIKCHENED, null, 16), label: "Nezikchened in the octagram", radius: 16 });
    return res === "retreat" ? "retreat" : "moving";
  }
  if (job.data.sawDemon1) {
    job.data.sawDemon1 = false;
    job.journalDirty = true;
    await Execution.delayTicks(8);
    return "moving";
  }
  if (!legHas(LEG_ID.BOOK))
    return "the Book of Binding";
  if (!await questFitForFight(bot, { needs: 0 }))
    return "retreat";
  const res = await legAtUngadulu(bot, job, { itemId: LEG_ID.BOOK, done: () => !!legFindNpc(LEG_NPC.NEZIKCHENED, null, 16), label: "Book of Binding" });
  if (res === "done") {
    questSetProgress(job, LEG_S.SUMMONED_FIRE);
    await legDrinkPrayer(bot, Math.min(30, Skills.level("prayer")));
  }
  return res === "done" ? "moving" : res;
}

export const legDemonNear = () => !!Npcs.query().where((n) => !!n && n.id === LEG_NPC.NEZIKCHENED && n.targetsMe()).within(16).nearest();
export const legInTrialsOrBelow = () => {
  const p = legPocket();
  return !!p && p !== "shamanCave" && p !== "octagram";
};
export { legPushBoulder, legInOcto };
