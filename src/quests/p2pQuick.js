// src/quests/p2pQuick.js: Phase 4B: Gertrude's Cat & Jungle Potion — 2 QP
import { ChatDialog, DirectNavigator, Execution, Npcs, Reachability, Skills, Tile } from "@rs2b0t/api";
import { interactAny, invCoins, invCountById, invFree, isKaramjaTile, isWithinTile, localTile, walkNear } from "../core/abiHelpers.js";
import { COINS_ID } from "../data/items.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { advanceQuestDialog, climbTransition, ensureQuestLoadout, findQuestItem, findQuestLoc, questLootGroundItems, questNoteFailure, questProgress, questSetProgress, sustainQuestHp, talkThrough } from "./helpers.js";


// ----------------------------------------------------------------------------
// 1. Gertrude's Cat (1 QP, 1,525 Cooking XP!) — Raw sardine + Bucket of milk + 100gp
// ----------------------------------------------------------------------------
const GC_MILK_ID = 1927;
const GC_RAW_SARDINE_ID = 327;
const GC_SEASONED_SARDINE_ID = 1552;
const GC_KITTEN_ID = 1554;
const GC_DOOGLE_ID = 1573;
const GC_ALL_ITEM_IDS = [GC_MILK_ID, GC_RAW_SARDINE_ID, GC_SEASONED_SARDINE_ID, GC_KITTEN_ID, GC_DOOGLE_ID, COINS_ID];
const GC_CAT_NPC_ID = 759; // named "Gertrudes cat"
const GC_CRATE_NPC_ID = 767; // the crates that can hold the kitten are NPCs, not scenery

const GC_GERTRUDE_TILE = new Tile(3151, 3411, 0);
const GC_BOYS_TILE = new Tile(3219, 3433, 0);
const GC_DOOGLE_TILE = new Tile(3153, 3400, 0);
const GC_FENCE_OUTSIDE = new Tile(3305, 3492, 0);
const GC_FENCE_INSIDE = new Tile(3305, 3494, 0);
const GC_FENCE = Object.freeze({ ids: [2618], tile: new Tile(3305, 3493, 0), tolerance: 1, nameRe: /^broken fence$/i });
const GC_LADDER_F0 = new Tile(3310, 3508, 0);
const GC_FLUFFS_F1 = new Tile(3308, 3511, 1);
const GC_CRATE_TILES = [
  new Tile(3305, 3500, 0),
  new Tile(3310, 3499, 0),
  new Tile(3307, 3507, 0),
  new Tile(3303, 3506, 0),
  new Tile(3298, 3514, 0),
  new Tile(3311, 3511, 0)
];

// The yard is fenced off; the broken fence is the only way in or out.
const gcIsInYard = (t) => !!t && t.x >= 3293 && t.x <= 3325 && t.z >= 3493 && t.z <= 3517;

// Server quest stages (quest_fluffs.constant): 1 find the boys, 2 boys paid, 3 milk given,
// 4 sardine given, 5 kitten returned.
const GC_JOURNAL_STAGES = [
  [5, /she ran off home/],
  [4, /gave the cat milk and sardines\. i still need/],
  [3, /it won'?t come back\. i still need/],
  [2, /i need to go to their play area/],
  [1, /i need to speak to shilop and wilough/]
];

function gcProgress(job) {
  return questProgress(job, GC_JOURNAL_STAGES, invCountById(GC_KITTEN_ID) > 0 ? 4 : 1);
}

function gcResolveStage(bot, job) {
  const status = bot.liveQuestStatusByAioId("gertrudescat");
  if (isQuestComplete(status))
    return "complete";
  if (status === "not_started")
    return "start_gertrude";

  const held = (id) => invCountById(id) > 0;
  const progress = gcProgress(job);
  if (progress >= 5)
    return "finish_gertrude";
  if (progress === 4) {
    if (held(GC_KITTEN_ID))
      return "return_kitten";
    // The server never gives a second kitten while one is in the bank.
    return (bot.cachedBankOnly.get(GC_KITTEN_ID) ?? 0) > 0 ? "fetch_kitten_bank" : "find_kitten";
  }

  // Everything still to be handed over: coins for the boys, milk, then the seasoned sardine.
  const needMilk = progress <= 2 && !held(GC_MILK_ID);
  const needSardine = !held(GC_SEASONED_SARDINE_ID) && !held(GC_RAW_SARDINE_ID);
  if (needMilk || needSardine || (progress <= 1 && invCoins() < 100))
    return "bank_cat_supplies";
  if (!held(GC_SEASONED_SARDINE_ID))
    return held(GC_DOOGLE_ID) ? "season_sardine" : "pick_doogle";
  if (progress <= 1)
    return "talk_boys";
  return progress === 2 ? "give_milk" : "give_sardine";
}

// The crates are NPCs that block the way, which neither the walker nor the client's own routing knows.
// Finds a route around them and walks it one straight line at a time. False when there is none.
async function gcWalkYard(dest, radius) {
  const key = (x, z) => x * 10000 + z;
  const blocked = new Set(GC_CRATE_TILES.map((t) => key(t.x, t.z)));
  const start = localTile();
  const cameFrom = new Map([[key(start.x, start.z), null]]);
  const queue = [start];
  let end = null;
  for (let i = 0; i < queue.length && !end; i++) {
    const at = queue[i];
    if (Math.max(Math.abs(at.x - dest.x), Math.abs(at.z - dest.z)) <= radius) {
      end = at;
      break;
    }
    for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const next = new Tile(at.x + dx, at.z + dz, 0);
      const k = key(next.x, next.z);
      if (cameFrom.has(k) || blocked.has(k) || !gcIsInYard(next) || !Reachability.canStep(at, next))
        continue;
      cameFrom.set(k, at);
      queue.push(next);
    }
  }
  if (!end)
    return false;
  const route = [];
  for (let at = end; at; at = cameFrom.get(key(at.x, at.z)))
    route.unshift(at);
  for (let i = 1; i < route.length; i++) {
    const [a, b, c] = [route[i - 1], route[i], route[i + 1]];
    if (c && b.x - a.x === c.x - b.x && b.z - a.z === c.z - b.z)
      continue; // still a straight line
    await DirectNavigator.walk(b);
    if (!await Execution.delayUntil(() => isWithinTile(b, 0), 8000))
      return false;
  }
  return true;
}

async function gcCrossFence(bot, job, inward) {
  const done = () => gcIsInYard(localTile()) === inward;
  const stand = inward ? GC_FENCE_OUTSIDE : GC_FENCE_INSIDE;
  if (!isWithinTile(stand, 2)) {
    bot.status = "Gertrude's Cat: walking to the broken fence";
    if (inward)
      await bot.safeWalkNear(stand, 1, "Lumber Yard fence");
    else if (!await gcWalkYard(stand, 1))
      await walkNear(stand, 1, false);
    return done();
  }
  const fence = findQuestLoc(GC_FENCE);
  if (fence) {
    bot.status = "Gertrude's Cat: climbing the broken fence";
    await interactAny(fence, ["Climb-over"]);
    await Execution.delayUntil(done, 5000);
  }
  if (!done())
    questNoteFailure(bot, job.data, "fence", "Gertrude's Cat: broken fence");
  return done();
}

async function gcLeaveYard(bot, job) {
  if (!gcIsInYard(localTile()))
    return true;
  if ((localTile().level ?? 0) > 0) {
    await bot.descendUpperFloorIfNeeded(GC_FENCE_INSIDE, true);
    return false;
  }
  return await gcCrossFence(bot, job, false);
}

// Brings the player to floor 0 or 1 of the lumber yard.
async function gcReachYardFloor(bot, job, level) {
  if (!gcIsInYard(localTile())) {
    await gcCrossFence(bot, job, true);
    return false;
  }
  const here = localTile().level ?? 0;
  if (here === level)
    return true;
  if (level === 0) {
    await bot.descendUpperFloorIfNeeded(GC_LADDER_F0, true);
    return false;
  }
  bot.status = "Gertrude's Cat: walking to the Lumber Yard ladder";
  await gcWalkYard(GC_LADDER_F0, 1);
  return await climbTransition(bot, { locNames: ["Ladder"], direction: "up", anchorTile: GC_LADDER_F0, targetCheck: (t) => (t?.level ?? 0) === 1, radius: 6, label: "Lumber Yard ladder" });
}

// Uses the wanted item on Fluffs. When she ignores it the quest is at another stage than thought:
// picking her up makes the game say what she wants.
async function gcGiveFluffs(bot, job, itemId, nextProgress) {
  if (!await gcReachYardFloor(bot, job, 1))
    return;
  if (ChatDialog.isOpen())
    await advanceQuestDialog(bot, [], { label: "Fluffs" });
  const fluffs = Npcs.query().where((n) => n && n.id === GC_CAT_NPC_ID).withinOf(GC_FLUFFS_F1, 8).nearest();
  if (!fluffs) {
    bot.status = "Gertrude's Cat: waiting for Fluffs";
    await walkNear(GC_FLUFFS_F1, 2, false);
    return;
  }
  const item = findQuestItem(itemId);
  if (!item)
    return;
  bot.status = `Gertrude's Cat: giving Fluffs ${item.name}`;
  await item.useOn(fluffs);
  await Execution.delayUntil(() => invCountById(itemId) === 0 || ChatDialog.isOpen(), 5000);
  if (invCountById(itemId) === 0) {
    if (itemId === GC_KITTEN_ID) {
      // The rescue only counts once the reunion has played out, so stay until its message box.
      await Execution.delayUntil(() => ChatDialog.isOpen(), 12000);
      await advanceQuestDialog(bot, [], { label: "Fluffs" });
    } else {
      await Execution.delayTicks(2);
    }
    questSetProgress(job, nextProgress);
    return;
  }
  if (!ChatDialog.isOpen()) {
    await interactAny(fluffs, ["Pick-up"]);
    await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
  }
  const text = (await advanceQuestDialog(bot, [], { label: "Fluffs" })).texts.join(" ");
  const actual = /thirsty/i.test(text) ? 2 : /hungry/i.test(text) ? 3 : /afraid to leave|kittens mewing/i.test(text) ? 4 : /fluffs has returned/i.test(text) ? 5 : 0;
  if (actual > 0)
    questSetProgress(job, actual);
  else
    job.journalDirty = true;
}

async function gcSearchCrates(bot, job) {
  if (invFree() === 0) {
    const food = bot.heldFood();
    if (food) {
      await interactAny(food, ["Eat"]);
      await Execution.delayTicks(2);
    } else if (await gcLeaveYard(bot, job)) {
      await ensureQuestLoadout(bot, { required: [], bankTile: BANKS_2004.varrockEast.tile, keepIds: GC_ALL_ITEM_IDS });
    }
    return;
  }
  if (!await gcReachYardFloor(bot, job, 0))
    return;
  if (ChatDialog.isOpen())
    await advanceQuestDialog(bot, [], { label: "Crate" });
  const spot = GC_CRATE_TILES[(job.data.crateIdx ?? 0) % GC_CRATE_TILES.length];
  if (!isWithinTile(spot, 2)) {
    bot.status = "Gertrude's Cat: walking to the next crate";
    await gcWalkYard(spot, 1);
  }
  const crate = Npcs.query().where((n) => n && n.id === GC_CRATE_NPC_ID).withinOf(spot, 0).nearest();
  if (crate) {
    bot.status = "Gertrude's Cat: searching a crate for the kitten";
    await interactAny(crate, ["Search"]);
    await Execution.delayUntil(() => ChatDialog.isOpen(), 5000); // empty crates only give a chat line
    await advanceQuestDialog(bot, [], { label: "Crate" });
    await Execution.delayUntil(() => invCountById(GC_KITTEN_ID) > 0, 600);
  }
  if (invCountById(GC_KITTEN_ID) === 0) {
    job.data.crateIdx = (job.data.crateIdx ?? 0) + 1;
    if (job.data.crateIdx % GC_CRATE_TILES.length === 0)
      job.journalDirty = true;
  }
}

async function gcFetchSupplies(bot, job) {
  if (!await gcLeaveYard(bot, job))
    return "in_progress";
  const progress = gcProgress(job);
  const required = [];
  if (gcResolveStage(bot, job) === "fetch_kitten_bank")
    required.push({ id: GC_KITTEN_ID, qty: 1 });
  else {
    required.push({ id: GC_RAW_SARDINE_ID, anyOf: [GC_SEASONED_SARDINE_ID, GC_RAW_SARDINE_ID], qty: 1 });
    if (progress <= 2)
      required.push({ id: GC_MILK_ID, qty: 1 });
    if (progress <= 1)
      required.push({ id: COINS_ID, qty: 100 });
  }
  const prep = await ensureQuestLoadout(bot, { required, bankTile: BANKS_2004.varrockWest.tile, keepIds: GC_ALL_ITEM_IDS });
  if (prep !== "missing_items")
    return "in_progress";
  bot.log(`Gertrude's Cat: bank has no ${required.map((r) => r.id === COINS_ID ? "100 coins" : `item ${r.id}`).join(" / ")}`);
  return "abort_missing_items";
}

async function gcPayBoys(bot, job) {
  if (!await gcLeaveYard(bot, job))
    return;
  // A boy only names his price while his brother stands next to him, so take turns until both are close.
  job.data.boyTurn = (job.data.boyTurn ?? 0) + 1;
  const before = invCoins();
  const res = await talkThrough(bot, job.data.boyTurn % 2 ? "Shilop" : "Wilough", GC_BOYS_TILE, [
    /^what will make you tell me/i,
    /^okay then, i'?ll pay/i
  ], { label: "Gertrude's sons (100gp)", radius: 10 });
  const text = res.texts.join(" ");
  if (before - invCoins() >= 100 || /where did you say you saw fluffs/i.test(text))
    questSetProgress(job, 2);
  else if (/you think you'?re tough/i.test(text))
    questSetProgress(job, 3);
  else if (res.talked)
    job.journalDirty = true;
  if (!res.optionsPicked.length)
    await Execution.delayTicks(4);
}

export const GERTRUDES_CAT_QUEST = {
  aioId: "gertrudescat",
  name: "Gertrude's Cat",
  allowCrossWwm: false,
  side: "east",
  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    const stage = gcResolveStage(bot, job);
    job.stage = stage;
    if (stage === "complete")
      return "complete";

    if (stage === "start_gertrude" || stage === "finish_gertrude") {
      if (!await gcLeaveYard(bot, job))
        return "in_progress";
      const res = await talkThrough(bot, "Gertrude", GC_GERTRUDE_TILE, [/^well, i suppose i could/i], { label: "Gertrude" });
      if (res.optionsPicked.length > 0)
        questSetProgress(job, 1);
      else if (res.talked)
        job.journalDirty = true;
      return "in_progress";
    }

    if (stage === "bank_cat_supplies" || stage === "fetch_kitten_bank")
      return await gcFetchSupplies(bot, job);

    if (stage === "pick_doogle") {
      if (!await gcLeaveYard(bot, job))
        return "in_progress";
      if (!isWithinTile(GC_DOOGLE_TILE, 6)) {
        await bot.safeWalkNear(GC_DOOGLE_TILE, 2, "Doogle leaves");
        return "in_progress";
      }
      // The leaves lie on the ground in the woods behind Gertrude's house and respawn.
      if (!await questLootGroundItems(bot, { ids: [GC_DOOGLE_ID], anchorTile: GC_DOOGLE_TILE, radius: 8 }))
        await Execution.delayTicks(3);
      return "in_progress";
    }

    if (stage === "season_sardine") {
      const leaf = findQuestItem(GC_DOOGLE_ID);
      const fish = findQuestItem(GC_RAW_SARDINE_ID);
      if (leaf && fish) {
        await leaf.useOn(fish);
        await Execution.delayUntil(() => ChatDialog.isOpen(), 3000);
        await advanceQuestDialog(bot, [], { label: "Seasoned sardine" }); // the swap follows the message box
        await Execution.delayUntil(() => invCountById(GC_SEASONED_SARDINE_ID) > 0, 2000);
      }
      return "in_progress";
    }

    if (stage === "talk_boys")
      await gcPayBoys(bot, job);
    else if (stage === "give_milk")
      await gcGiveFluffs(bot, job, GC_MILK_ID, 3);
    else if (stage === "give_sardine")
      await gcGiveFluffs(bot, job, GC_SEASONED_SARDINE_ID, 4);
    else if (stage === "return_kitten")
      await gcGiveFluffs(bot, job, GC_KITTEN_ID, 5);
    else if (stage === "find_kitten")
      await gcSearchCrates(bot, job);
    return "in_progress";
  },

  async onFinish(bot, job) {
    // The broken fence is no ordinary door, so never leave the player shut in the yard.
    for (let i = 0; i < 6; i++) {
      if (await gcLeaveYard(bot, job))
        break;
    }
  }
};

// ----------------------------------------------------------------------------
// 2. Jungle Potion (1 QP, 3 Herblore, Druidic Ritual prereq — Shilo Village prereq!)
// ----------------------------------------------------------------------------
const JP_TRUFITUS_TILE = new Tile(2809, 3085, 0);
// `locId` is the full plant; for a minute after picking an empty one without a Search option stands there.
const JP_HERBS = [
  { key: "snake", unidId: 1525, cleanId: 1526, locId: 2575, tile: new Tile(2761, 3016, 0), label: "Snake weed" },
  { key: "ardrigal", unidId: 1527, cleanId: 1528, locId: 2577, tile: new Tile(2872, 3118, 0), label: "Ardrigal" },
  { key: "sito", unidId: 1529, cleanId: 1530, locId: 2579, tile: new Tile(2790, 3048, 0), label: "Sito foil" },
  { key: "volencia", unidId: 1531, cleanId: 1532, locId: 2581, tile: new Tile(2851, 3034, 0), label: "Volencia moss" },
  { key: "rogues", unidId: 1533, cleanId: 1534, locId: 2583, tile: new Tile(2869, 9516, 0), isCave: true, label: "Rogue's purse" }
];
const JP_CAVE_ENTRANCE_TILE = new Tile(2823, 3119, 0);
const JP_CAVE_ENTRANCE = Object.freeze({ ids: [2584], tile: new Tile(2824, 3118, 0), tolerance: 2 });
const JP_CAVE_EXIT_TILE = new Tile(2830, 9520, 0);
const JP_CAVE_EXIT = Object.freeze({ ids: [2585], tile: new Tile(2830, 9522, 0), tolerance: 1, nameRe: /^hand holds$/i });
const jpIsInCave = (t) => !!t && t.z >= 9470 && t.z <= 9540 && t.x >= 2815 && t.x <= 2880;

// Server quest stages (quest_junglepotion.constant): odd = fetch herb 1-5, even = that herb was picked,
// 11 = all herbs handed over. The journal goes blank between picking Snake Weed and identifying it.
const JP_JOURNAL_STAGES = [
  [11, /i should speak to trufitus/],
  [10, /need to give the rogues? purse/],
  [9, /pick some fresh rogues purse/],
  [8, /need to give the volencia moss/],
  [7, /pick some fresh volencia moss/],
  [6, /need to give the sito foil/],
  [5, /pick some fresh sito foil/],
  [4, /need to give the ardrigal/],
  [3, /pick some fresh ardrigal/],
  [2, /need to give the snake weed/],
  [1, /pick some fresh snakeweed/]
];
// How Trufitus greets the player at each herb, for when the journal cannot be read.
const JP_GREETINGS = [/have the snake weed/i, /get the ardrigal/i, /getting the sito foil/i, /getting the volencia moss/i, /getting the rogues purse/i];

// Climbs in or out of the cave under the northern cliffs. Returns true once on the wanted side.
async function jpCrossCave(bot, job, inward) {
  const done = () => jpIsInCave(localTile()) === inward;
  if (done())
    return true;
  const stand = inward ? JP_CAVE_ENTRANCE_TILE : JP_CAVE_EXIT_TILE;
  if (!isWithinTile(stand, 3)) {
    bot.status = inward ? "Jungle Potion: walking to the cave entrance" : "Jungle Potion: walking to the cave exit";
    await walkNear(stand, 1, false);
    return false;
  }
  const rocks = findQuestLoc(inward ? JP_CAVE_ENTRANCE : JP_CAVE_EXIT);
  if (rocks && await interactAny(rocks, inward ? ["Search"] : ["Climb"])) {
    await Execution.delayUntil(() => ChatDialog.isOpen() || done(), 4500);
    await advanceQuestDialog(bot, [/^yes, i'?ll enter the cave/i], { label: "Jungle Potion cave" });
    await Execution.delayUntil(done, 4000);
  }
  if (!done())
    questNoteFailure(bot, job.data, "cave", "Jungle Potion: cave rocks");
  return done();
}

// Brings food for the level 53 jogres; there is no bank near them.
async function jpPrepFood(bot, job) {
  if (job.data.foodPrepped)
    return true;
  if (!job.data.retreating && (isKaramjaTile(localTile()) || jpIsInCave(localTile())))
    return true;
  if (!await jpCrossCave(bot, job, false))
    return false;
  job.stage = "prep_food";
  const prep = await ensureQuestLoadout(bot, { optionalFood: 12 });
  if (prep !== "in_progress")
    Object.assign(job.data, { foodPrepped: true, retreating: false });
  return false;
}

async function jpTalkTrufitus(bot, job, herb) {
  const res = await talkThrough(bot, "Trufitus", JP_TRUFITUS_TILE, [
    /^it'?s a nice village, where is everyone/i,
    /^me\? how can i help/i,
    /^it sounds like just the challenge/i,
    herb ? /^of course/i : /^not yet, sorry/i
  ], { label: "Trufitus", maxPages: 50 });
  const text = res.texts.join(" ");
  if (/do not meet all of the requirements/i.test(text)) {
    bot.log("Jungle Potion: Trufitus needs Druidic Ritual finished first");
    return "abort_missing_prereq";
  }
  if (res.optionsPicked.some((o) => /just the challenge/i.test(o))) {
    questSetProgress(job, 1);
    return "in_progress";
  }
  if (herb && /remember to pick it yourself/i.test(text)) {
    job.data.pickFresh = herb.key; // held before the quest asked for it
    return "in_progress";
  }
  const greeted = JP_GREETINGS.findIndex((re) => re.test(text));
  const handedOver = /you give the /i.test(text);
  if (greeted >= 0)
    questSetProgress(job, 2 * (greeted + (handedOver ? 1 : 0)) + 1);
  else if (res.talked)
    job.journalDirty = true;
  return "in_progress";
}

export const JUNGLE_POTION_QUEST = {
  aioId: "junglepotion",
  name: "Jungle Potion",
  allowCrossWwm: false,
  side: "karamja",

  async step(bot, job) {
    if (await sustainQuestHp(bot, 0.65))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("junglepotion");
    if (isQuestComplete(status))
      return "complete";

    if (jpIsInCave(localTile()) && Skills.hpFraction() < 0.35 && !bot.heldFood()) {
      if (!job.data.retreating)
        bot.log("Jungle Potion: low HP among the jogres with no food — leaving to restock");
      Object.assign(job.data, { retreating: true, retreated: true, foodPrepped: false });
    }
    if (!await jpPrepFood(bot, job))
      return "in_progress";
    if (job.data.retreated && !bot.heldFood() && Skills.hpFraction() < 0.5) {
      bot.log("Jungle Potion: no food left to face the jogres again — stopping");
      return "abort_missing_items";
    }

    if (!isKaramjaTile(localTile()) && !jpIsInCave(localTile())) {
      job.stage = "travel_karamja";
      // Fare there and back.
      return await bot.stepTravelToKaramja(60) === "failed" ? "abort_missing_items" : "in_progress";
    }

    if (status === "not_started") {
      job.stage = "start_trufitus";
      return await jpTalkTrufitus(bot, job, null);
    }

    const unid = JP_HERBS.find((h) => invCountById(h.unidId) > 0);
    if (unid) {
      job.stage = `identify_${unid.key}`;
      if (ChatDialog.isOpen())
        await advanceQuestDialog(bot, [], { label: unid.label });
      const before = invCountById(unid.unidId);
      await interactAny(findQuestItem(unid.unidId), ["Identify"]);
      await Execution.delayUntil(() => invCountById(unid.unidId) < before, 3000);
      if (invCountById(unid.unidId) === before)
        questNoteFailure(bot, job.data, "identify", `Jungle Potion: identify ${unid.label}`);
      job.journalDirty = true;
      return "in_progress";
    }

    const progress = questProgress(job, JP_JOURNAL_STAGES, 0);
    const cur = progress >= 1 && progress <= 10 ? JP_HERBS[Math.floor((progress - 1) / 2)] : null;
    if (!cur) {
      job.stage = progress >= 11 ? "finish_trufitus" : "ask_trufitus";
      if (!await jpCrossCave(bot, job, false))
        return "in_progress";
      return await jpTalkTrufitus(bot, job, null);
    }

    if (invCountById(cur.cleanId) > 0 && job.data.pickFresh !== cur.key) {
      job.stage = `deliver_${cur.key}`;
      if (!await jpCrossCave(bot, job, false))
        return "in_progress";
      return await jpTalkTrufitus(bot, job, cur);
    }

    job.stage = `gather_${cur.key}`;
    if (!await jpCrossCave(bot, job, !!cur.isCave))
      return "in_progress";
    if (!isWithinTile(cur.tile, 5)) {
      bot.status = `Jungle Potion: walking to the ${cur.label}`;
      await walkNear(cur.tile, 2, false);
      return "in_progress";
    }
    const plant = findQuestLoc({ ids: [cur.locId], tile: cur.tile, tolerance: 12 });
    if (!plant) {
      bot.status = `Jungle Potion: waiting for the ${cur.label} to grow back`;
      await Execution.delayTicks(5);
      return "in_progress";
    }
    await interactAny(plant, ["Search"]);
    await Execution.delayUntil(() => invCountById(cur.unidId) > 0 || ChatDialog.isOpen(), 4500);
    const res = await advanceQuestDialog(bot, [], { label: cur.label });
    if (invCountById(cur.unidId) > 0) {
      delete job.data.pickFresh;
      questSetProgress(job, progress + progress % 2);
    } else if (/no place to store/i.test(res.texts.join(" "))) {
      const bite = bot.heldFood();
      if (!bite) {
        bot.log("Jungle Potion: pack is full and holds no food to eat — cannot take the herb");
        return "abort";
      }
      await bite.interact("Eat");
      await Execution.delayTicks(3);
    } else {
      questNoteFailure(bot, job.data, cur.key, `Jungle Potion: ${cur.label}`);
      job.journalDirty = true;
    }
    return "in_progress";
  },

  async onFinish(bot, job) {
    for (let i = 0; i < 4; i++) {
      if (await jpCrossCave(bot, job, false))
        break;
    }
  }
};
