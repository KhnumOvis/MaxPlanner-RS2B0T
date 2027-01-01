// src/quests/sheepherder.js: Phase 8A: Native Sheep Herder
// Checked against the 289 server scripts (quest_sheepherder) and collision map.
import { ChatDialog, DirectNavigator, Execution, GroundItems, Npcs, Reachability, Tile } from "@rs2b0t/api";
import { chebyshevDist, interactAny, invCountById, isWithinTile, localTile, noteAlive, walkNear } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { advanceQuestDialog, ensureQuestLoadout, findQuestItem, questLootGroundItems } from "./helpers.js";
import { ardBox, ardMakeRoom, ardPass, ardSaid, ardTake, ardTalk, ardUseLoc, ardWear, ardWorn } from "./p2pArdougne.js";

const SH_BANK = BANKS_2004.ardougneNorth.tile;
const SH_HALGRIVE = new Tile(2617, 3299, 0);
const SH_ORBON = new Tile(2614, 3306, 0);
const SH_COINS = 995;
const SH_PROD = 278;
const SH_FEED = 279;
const SH_JACKET = 284;
const SH_TROUSERS = 285;
const SH_PROD_SPAWN = new Tile(2604, 3357, 0);
const SH_GATE_LOCS = [166, 167];
const SH_GATE_OUTSIDE = new Tile(2594, 3361, 0);
const SH_GATE_INSIDE = new Tile(2595, 3361, 0);
const SH_FURNACE = 165;
const SH_FURNACE_STAND = new Tile(2604, 3361, 0);

const SH_SHEEP = [
  { n: 1, ordinal: "first", bones: 280, field: new Tile(2610, 3344, 0) },
  { n: 2, ordinal: "second", bones: 281, field: new Tile(2622, 3367, 0) },
  { n: 3, ordinal: "third", bones: 282, field: new Tile(2561, 3389, 0) },
  { n: 4, ordinal: "fourth", bones: 283, field: new Tile(2611, 3391, 0) }
];
const SH_KEEP = [SH_PROD, SH_FEED, SH_JACKET, SH_TROUSERS, ...SH_SHEEP.map((s) => s.bones)];

const shInPen = ardBox(2595, 2609, 3351, 3364, 0);
// Prodding a sheep on these tiles makes it jump over the gate.
const SH_GOAL = { x0: 2592, x1: 2594, z0: 3360, z1: 3363 };
const shInGoal = ardBox(SH_GOAL.x0, SH_GOAL.x1, SH_GOAL.z0, SH_GOAL.z1, 0);

// ---- Herding ---------------------------------------------------------------------------------
// A prod moves the sheep one tile straight away from us. So a push needs a free tile in front of the sheep and one behind it
// for us to stand on. The route is worked out backwards from the gate for every push anew, because the sheep wander.
const SH_DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];
const SH_MARGIN = 24;
const SH_PUSHES_PER_STEP = 40;
const SH_DETOUR = 1000; // cost of a route past a tile where a sheep gets stuck
const SH_ROUNDS_PER_SHEEP = 90;

const shKey = (x, z) => x * 100000 + z;
const shTile = (x, z) => new Tile(x, z, 0);
const shWalkable = (x, z) => Reachability.walkable(shTile(x, z));
const shCanStep = (x, z, [dx, dz]) => Reachability.canStep(shTile(x, z), shTile(x + dx, z + dz));
const shPushable = (x, z, dir) => shWalkable(x + dir[0], z + dir[1]) && shWalkable(x - dir[0], z - dir[1])
  && shCanStep(x, z, dir) && shCanStep(x - dir[0], z - dir[1], dir);

// Distances in pushes from every tile to the gate.
function shSearch(box, skip) {
  const dist = new Map();
  const queue = [];
  for (let x = SH_GOAL.x0; x <= SH_GOAL.x1; x++) {
    for (let z = SH_GOAL.z0; z <= SH_GOAL.z1; z++) {
      if (shWalkable(x, z) && !skip(x, z)) {
        dist.set(shKey(x, z), 0);
        queue.push([x, z]);
      }
    }
  }
  for (let head = 0; head < queue.length; head++) {
    const [x, z] = queue[head];
    for (const dir of SH_DIRS) {
      const px = x - dir[0];
      const pz = z - dir[1];
      if (px < box.x0 || px > box.x1 || pz < box.z0 || pz > box.z1 || dist.has(shKey(px, pz)) || !shPushable(px, pz, dir) || skip(px, pz))
        continue;
      dist.set(shKey(px, pz), dist.get(shKey(x, z)) + 1);
      queue.push([px, pz]);
    }
  }
  return dist;
}

function shPlan(sheep) {
  const box = { x0: Math.min(sheep.x, SH_GOAL.x0) - SH_MARGIN, x1: Math.max(sheep.x, SH_GOAL.x1) + SH_MARGIN, z0: Math.min(sheep.z, SH_GOAL.z0) - SH_MARGIN, z1: Math.max(sheep.z, SH_GOAL.z1) + SH_MARGIN };
  const traps = new Map();
  const isTrap = (x, z) => {
    const k = shKey(x, z);
    if (!traps.has(k))
      traps.set(k, shWalkable(x, z) && !SH_DIRS.some((d) => shPushable(x, z, d)));
    return traps.get(k);
  };
  const nearTrap = (x, z) => [-1, 0, 1].some((dx) => [-1, 0, 1].some((dz) => isTrap(x + dx, z + dz)));
  const clear = shSearch(box, nearTrap);
  const any = shSearch(box, () => false);
  return (x, z) => clear.get(shKey(x, z)) ?? (any.has(shKey(x, z)) ? any.get(shKey(x, z)) + SH_DETOUR : Infinity);
}

// Legal pushes for a sheep on this tile, best first.
function shPushes(sheep) {
  if (shInGoal(sheep)) {
    const me = localTile();
    return SH_DIRS.filter((d) => shWalkable(sheep.x - d[0], sheep.z - d[1]) && shCanStep(sheep.x - d[0], sheep.z - d[1], d))
      .sort((a, b) => chebyshevDist(shTile(sheep.x - a[0], sheep.z - a[1]), me) - chebyshevDist(shTile(sheep.x - b[0], sheep.z - b[1]), me));
  }
  const cost = shPlan(sheep);
  return SH_DIRS.filter((d) => shPushable(sheep.x, sheep.z, d)).map((d) => ({ d, c: cost(sheep.x + d[0], sheep.z + d[1]) }))
    .filter((p) => p.c < Infinity).sort((a, b) => a.c - b.c).map((p) => p.d);
}

const shCopies = (sheep) => Npcs.query().name(`Diseased sheep ${sheep.n}`).results();
const shPenned = (sheep) => shCopies(sheep).find((npc) => shInPen(npc.networkTile())) ?? null;

// There are three of each kind; take the one with the shortest way home. One in a corner nobody can push it out of doesn't count.
function shPick(sheep) {
  let best = null;
  for (const npc of shCopies(sheep)) {
    const t = npc.networkTile();
    const cost = shInGoal(t) ? 0 : shPlan(t)(t.x, t.z);
    if (cost < (best?.cost ?? Infinity))
      best = { npc, cost };
  }
  return best?.npc ?? null;
}

async function shStandAt(tile) {
  if (isWithinTile(tile, 0))
    return true;
  if (chebyshevDist(localTile(), tile) <= 14)
    await DirectNavigator.walk(tile);
  else
    await walkNear(tile, 0, false);
  await Execution.delayUntil(() => isWithinTile(tile, 0), 7000);
  return isWithinTile(tile, 0);
}

async function shHerd(bot, job, sheep) {
  let npc = shPick(sheep);
  if (!npc || chebyshevDist(npc.networkTile(), localTile()) > 14) {
    const goal = npc?.networkTile() ?? sheep.field;
    bot.status = `Sheep Herder: walking to the ${sheep.ordinal} sheep`;
    if (npc || !isWithinTile(sheep.field, 5))
      await bot.safeWalkNear(goal, 4, "diseased sheep");
    else
      await Execution.delayTicks(5); // gone from its field: it comes back
    return;
  }
  const { index } = npc;
  let refused = 0;
  for (let push = 0; push < SH_PUSHES_PER_STEP && !bot.hasUrgentQmInterrupt(); push++) {
    npc = shCopies(sheep).find((s) => s.index === index);
    if (!npc)
      return;
    const at = npc.networkTile();
    if (shInPen(at))
      return;
    const cost = shInGoal(at) ? 0 : shPlan(at)(at.x, at.z);
    bot.status = `Sheep Herder: herding the ${sheep.ordinal} sheep (${job.data.pushes = (job.data.pushes ?? 0) + 1})`;
    if (cost < (job.data.bestSheepCost ?? Infinity)) {
      job.data.bestSheepCost = cost;
      noteAlive();
      bot.noteObservedProgress(`sheep:${at.x},${at.z}`);
    }
    const dirs = shPushes(at);
    if (dirs.length === 0 || refused >= 8) {
      await Execution.delayTicks(4); // stuck in a corner: wait until it wanders off
      return;
    }
    const dir = dirs[Math.min(refused, dirs.length - 1)];
    if (!await shStandAt(shTile(at.x - dir[0], at.z - dir[1]))) {
      refused++;
      continue;
    }
    const now = shCopies(sheep).find((s) => s.index === index)?.networkTile();
    if (!now || now.x !== at.x || now.z !== at.z)
      continue; // it moved meanwhile
    await interactAny(npc, ["Prod"]);
    const moved = () => {
      const t = shCopies(sheep).find((s) => s.index === index)?.networkTile();
      return !t || t.x !== at.x || t.z !== at.z;
    };
    await Execution.delayUntil(() => moved() || ChatDialog.isOpen(), 3500);
    if (ChatDialog.isOpen())
      await advanceQuestDialog(bot, [], { label: "diseased sheep" });
    refused = moved() ? 0 : refused + 1;
  }
}

// ---- Enclosure -------------------------------------------------------------------------------
async function shGate(bot, job, inward) {
  return await ardPass(bot, job, {
    loc: { ids: SH_GATE_LOCS, tile: SH_GATE_INSIDE, tolerance: 4 }, stand: inward ? SH_GATE_OUTSIDE : SH_GATE_INSIDE, label: "enclosure gate",
    done: (t) => shInPen(t) === inward, gaps: 0
  });
}

async function shKill(bot, job, sheep) {
  if (!await shGate(bot, job, true))
    return;
  const npc = shPenned(sheep);
  if (!npc) {
    if (!await questLootGroundItems(bot, { ids: [sheep.bones], anchorTile: SH_FURNACE_STAND, radius: 14 }))
      await Execution.delayTicks(2);
    return;
  }
  bot.status = `Sheep Herder: poisoning the ${sheep.ordinal} sheep`;
  await findQuestItem(SH_FEED).useOn(npc);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
  await advanceQuestDialog(bot, [], { label: "poisoned feed" });
  await Execution.delayUntil(() => shBonesOnFloor(sheep), 6000);
}

const shBonesOnFloor = (sheep) => !!GroundItems.query().where((g) => g.id === sheep.bones).within(14).nearest();

async function shBurn(bot, job, sheep) {
  if (!await shGate(bot, job, true))
    return;
  await ardUseLoc(bot, job, { loc: { ids: [SH_FURNACE], tile: SH_FURNACE_STAND, tolerance: 4 }, stand: SH_FURNACE_STAND, itemId: sheep.bones, label: "incinerator", done: () => invCountById(sheep.bones) === 0, radius: 1 });
  if (invCountById(sheep.bones) > 0)
    return;
  await Execution.delayTicks(5); // it counts three ticks after the bones are gone
  job.journalDirty = true;
}

const shBurnt = (job, sheep) => {
  const text = String(job.journalText ?? "").toLowerCase().replace(/[|\s]+/g, " ");
  return text.includes(`killed the ${sheep.ordinal} sheep and incinerated its bones`) || /i should return to councillor|incinerate their bones/.test(text);
};

export const SHEEP_HERDER_QUEST = {
  aioId: "sheepherder",
  name: "Sheep Herder",
  allowCrossWwm: false,
  side: "west",

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("sheepherder");
    if (isQuestComplete(status))
      return "complete";
    const { data } = job;
    const text = String(job.journalText ?? "").toLowerCase().replace(/[|\s]+/g, " ");
    const started = status !== "not_started";
    if (started && !text && !job.journalTimeouts) {
      job.journalDirty = true;
      await Execution.delayTicks(2);
      return "in_progress";
    }

    // Put on or fetch whatever we already own
    const owned = SH_KEEP.slice(0, 4).filter((id) => (bot.cachedBankOnly.get(id) ?? 0) > 0 && invCountById(id) === 0 && !ardWorn(id));
    const inside = shInPen(localTile());
    if (!data.packed && !inside) {
      job.stage = "pack";
      if (!await ardMakeRoom(bot, 8, SH_BANK, SH_KEEP))
        return "in_progress";
      const required = owned.map((id) => ({ id, qty: 1 }));
      if (!started || /need to get some protective clothing/.test(text))
        required.push({ id: SH_COINS, qty: 100 });
      if (required.length > 0) {
        const prep = await ensureQuestLoadout(bot, { required, bankTile: SH_BANK, keepIds: SH_KEEP });
        if (prep === "missing_items")
          return "abort_missing_items";
        if (prep !== "ready")
          return "in_progress";
      }
      data.packed = true;
    }

    const next = started ? SH_SHEEP.find((s) => !shBurnt(job, s)) : SH_SHEEP[0];
    if (!started || !next) {
      job.stage = started ? "finish_halgrive" : "start_halgrive";
      if (inside && !await shGate(bot, job, false))
        return "in_progress";
      await ardTalk(bot, job, "Councillor Halgrive", SH_HALGRIVE, [/^what's wrong/i, /^i can do that for you/i], { gaps: 1 });
      return "in_progress";
    }

    // The suit: Doctor Orbon sells another when it is lost
    for (const id of [SH_JACKET, SH_TROUSERS]) {
      if (ardWorn(id) || await ardWear(id))
        continue;
      job.stage = "buy_suit";
      if (invCountById(id) > 0)
        return "in_progress";
      if (inside && !await shGate(bot, job, false))
        return "in_progress";
      if (invCountById(SH_COINS) < 100) {
        const prep = await ensureQuestLoadout(bot, { required: [{ id: SH_COINS, qty: 100 }], bankTile: SH_BANK, keepIds: SH_KEEP });
        return prep === "missing_items" ? "abort_missing_items" : "in_progress";
      }
      const res = await ardTalk(bot, job, "Doctor Orbon", SH_ORBON, [/^ok, i'll take it/i]);
      if (ardSaid(res, /notice you do not|protective suit/i))
        job.journalDirty = true;
      return "in_progress";
    }

    if (invCountById(next.bones) > 0) {
      job.stage = `burn_${next.n}`;
      await shBurn(bot, job, next);
      return "in_progress";
    }

    if (!ardWorn(SH_PROD)) {
      job.stage = "get_prod";
      if (invCountById(SH_PROD) > 0) {
        await interactAny(findQuestItem(SH_PROD), ["Wield", "Wear", "Equip"]);
        await Execution.delayUntil(() => ardWorn(SH_PROD), 3000);
      } else if (await shGate(bot, job, true)) {
        await ardTake(bot, SH_PROD, SH_PROD_SPAWN);
      }
      return "in_progress";
    }

    if (invCountById(SH_FEED) === 0) {
      job.stage = "more_feed";
      if (!inside || await shGate(bot, job, false))
        await ardTalk(bot, job, "Councillor Halgrive", SH_HALGRIVE, [], { gaps: 1 });
      return "in_progress";
    }

    if (shPenned(next) || (inside && shBonesOnFloor(next))) {
      job.stage = `kill_${next.n}`;
      data.herdingSince = 0;
      await shKill(bot, job, next);
      return "in_progress";
    }

    job.stage = `herd_${next.n}`;
    if (inside && !await shGate(bot, job, false))
      return "in_progress";
    // Some sheep run off again and again. After enough rounds start over later instead of going on for ever.
    if (data.herding !== next.n) {
      data.herding = next.n;
      data.herdTries = 0;
      data.pushes = 0;
      data.bestSheepCost = Infinity;
    }
    if (++data.herdTries > SH_ROUNDS_PER_SHEEP) {
      bot.log(`Sheep Herder: the ${next.ordinal} sheep is still not in the pen after ${data.pushes} pushes`);
      return "abort";
    }
    await shHerd(bot, job, next);
    return "in_progress";
  }
};
