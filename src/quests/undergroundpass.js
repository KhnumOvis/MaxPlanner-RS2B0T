// src/quests/undergroundpass.js: Underground Pass — 5 QP, 30,000 Agility and Attack xp and Iban's staff
// Facts from the 289 server scripts (quest_upass) and its maps; stands and the trick against the traps from the client's own
// quest definition and its pitfall notes. Not yet run against a server.
import { ChatDialog, Equipment, Execution, Game, Inventory, Locs, Npcs, Prayer, Skills, Tile, reader } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isWithinTile, localTile, walkNear } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { PROTECT_MELEE, climbTransition, findQuestItem, findQuestLoc, hmListen, openNearbyDoor, questClearFailure, questCloseWindow, questFightAndLoot, questLootGroundItems, questMainModal, questNoteFailure, questPrepCombatAtBank, questPressButton, questSetProgress, sustainQuestHp } from "./helpers.js";
import { ardBox, ardPass, ardReadDialog, ardSaid, ardTalk, ardUseLoc, ardWear, ardWorn } from "./p2pArdougne.js";

const UP_NAME = "Underground Pass";
const UP_BANK = BANKS_2004.ardougneNorth.tile;

// ---- Items ----
const UP_ROPE = 954;
const UP_SPADE = 952;
const UP_BUCKET = 1925;
const UP_TINDERBOX = 590;
const UP_BOWS = [841, 839, 843, 845, 849, 847]; // normal, oak and willow: anything a Ranged of 25 can draw
const UP_ARROW = 882;
const UP_UNLIT = 598;
const UP_LIT = 942;
const UP_CLOTH = 1485;
const UP_POTIONS = [143, 141, 139, 2434];
const UP_DOLL = 1492;
// Everything the quest hands out: orbs, railing, horn, badges, cat, doll, book, gauntlets, dove, amulets, shadow, brew, ashes.
const UP_QUEST_ITEMS = [1481, 1482, 1483, 1484, UP_CLOTH, UP_UNLIT, UP_LIT, 1486, 1487, 1488, 1489, 1490, 1491, UP_DOLL, 1494, 1495, 1496, 1497, 1498, 1499, 1500, 1501, 1502, 1409];

const upHas = (id) => invCountById(id) > 0;
const upDistance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));

// ---- Areas: pockets nobody can walk between, as rectangles taken from the collision map (minX maxX minZ maxZ) ----
const UP_PLATFORMS = ["main", "house", "kardia", "cat", "demons", "othain", "dove", "disciples", "iban", "plat3", "plat10", "plat11"];
const UP_AREAS = Object.entries({
  // first cavern
  land: "2469 2495 9712 9720, 2467 2495 9716 9720, 2478 2495 9712 9721",
  slide1: "2468 2477 9721 9725",
  slide2: "2460 2466 9721 9726",
  east: "2446 2466 9710 9720, 2446 2459 9718 9726, 2447 2468 9710 9715", // before the bridge
  shelf: "2433 2462 9689 9712, 2431 2445 9686 9726", // behind it
  swing: "2469 2493 9691 9707, 2464 2484 9691 9703",
  hall: "2482 2493 9670 9690",
  grid: "2466 2481 9673 9682",
  pit: "2368 2431 9536 9580",
  orbs: "2386 2455 9664 9685, 2442 2464 9671 9688, 2380 2421 9664 9693, 2410 2432 9665 9698",
  // second cavern
  cells: "2395 2429 9649 9661, 2369 2391 9647 9659, 2369 2374 9640 9659, 2370 2407 9655 9660",
  mudcell: "2392 2394 9650 9654",
  mud: "2375 2393 9643 9646",
  south: "2370 2380 9616 9638, 2370 2388 9620 9630, 2370 2392 9621 9626",
  isle1: "2381 2386 9631 9634",
  isle2: "2388 2394 9628 9636, 2390 2399 9633 9636, 2388 2392 9627 9636",
  mid: "2381 2403 9617 9622, 2393 2399 9617 9632",
  isle3: "2400 2405 9632 9637",
  isle4: "2406 2410 9632 9635",
  lake: "2414 2430 9602 9645, 2404 2430 9612 9631, 2407 2419 9636 9645",
  rail: "2393 2413 9591 9611", // the loose railing and the boulder
  cage: "2368 2388 9591 9611", // what is left of the unicorn
  temple: "2369 2428 9699 9726, 2369 2379 9666 9725, 2369 2413 9689 9726", // the paladins and the well of blood
  // the crevasse below the swamps, and where Iban's temple throws us out
  crev1: "2480 2486 9628 9649",
  crev2: "2467 2478 9628 9647, 2466 2478 9628 9644",
  crev3: "2457 2464 9632 9642, 2461 2466 9638 9647",
  crev4: "2448 2456 9633 9644, 2455 2460 9643 9647",
  crev5: "2449 2454 9646 9651",
  crev6: "2443 2447 9647 9656",
  bottom: "2438 2486 9602 9612",
  // platforms over the great cavern (level 1) and the caves below them
  main: "2164 2174 4671 4734, 2113 2123 4658 4727, 2165 2174 4605 4666, 2113 2118 4566 4635, 2113 2174 4545 4551, 2113 2174 4727 4734, 2171 2175 4546 4613, 2113 2120 4627 4683, 2113 2139 4710 4734, 2113 2120 4545 4565, 2159 2175 4572 4587, 2166 2174 4635 4704, 2113 2127 4688 4734, 2157 2174 4545 4560, 2167 2175 4567 4600, 2158 2174 4716 4734",
  house: "2147 2158 4568 4584, 2150 2167 4553 4564, 2158 2170 4561 4570, 2147 2150 4564 4579",
  kardia: "2151 2157 4565 4567", // inside her house
  cat: "2119 2145 4592 4604, 2139 2146 4565 4603, 2128 2145 4587 4604",
  demons: "2129 2141 4552 4579, 2129 2142 4552 4563",
  othain: "2120 2126 4559 4581",
  dove: "2126 2152 4675 4716, 2126 2165 4666 4684, 2124 2158 4675 4692",
  disciples: "2145 2163 4640 4653",
  iban: "2133 2142 4641 4654", // inside his temple
  plat3: "2148 2167 4601 4624, 2163 2169 4601 4605, 2146 2151 4602 4605",
  plat10: "2159 2162 4628 4636",
  plat11: "2160 2163 4657 4662",
  caves: "2304 2367 9792 9919"
}).map(([name, text]) => ({ name, level: UP_PLATFORMS.includes(name) ? 1 : 0, rects: text.split(", ").map((r) => r.split(" ").map(Number)) }));

const upGap = ([minX, maxX, minZ, maxZ], t) => Math.max(minX - t.x, t.x - maxX, minZ - t.z, t.z - maxZ, 0);

// The area we stand in, "world" outside the pass. `slack` finds the nearest one from a tile that belongs to none.
export function upZone(t = localTile(), slack = 0) {
  if (!t)
    return null;
  const level = t.level ?? 0;
  let best = null;
  let gap = slack + 1;
  for (const area of UP_AREAS) {
    if (area.level !== level)
      continue;
    for (const rect of area.rects) {
      const d = upGap(rect, t);
      if (d < gap)
        [best, gap] = [area.name, d];
    }
  }
  if (best)
    return best;
  const inside = level === 0
    ? (t.x >= 2368 && t.x <= 2499 && t.z >= 9600 && t.z <= 9727) || (t.x >= 2368 && t.x <= 2431 && t.z >= 9536 && t.z < 9600) || (t.x >= 2304 && t.x <= 2367 && t.z >= 9792 && t.z <= 9919)
    : level === 1 && t.x >= 2112 && t.x <= 2175 && t.z >= 4544 && t.z <= 4735;
  return inside ? null : "world";
}

// ---- Crossings. A row: areas on the low and the high side, loc id, its tile, the axis, width of the gap ----
const UP_ROCKS = 3309;
const UP_SPAN = 3276;
const UP_HOPS = [];
for (const [low, high, id, x, z, axis, width = 1] of [
  ["slide1", "land", UP_ROCKS, 2478, 9721, "x"],
  ["slide2", "slide1", UP_ROCKS, 2467, 9723, "x"],
  ["east", "slide2", UP_ROCKS, 2460, 9720, "z"],
  ["hall", "swing", UP_ROCKS, 2491, 9691, "z"],
  ["grid", "hall", UP_ROCKS, 2482, 9679, "x"],
  ["south", "isle1", UP_SPAN, 2380, 9634, "x"],
  ["isle1", "isle2", UP_SPAN, 2387, 9631, "x"],
  ["isle2", "mid", UP_SPAN, 2392, 9627, "x"],
  ["mid", "isle3", UP_SPAN, 2399, 9632, "x"],
  ["isle3", "lake", UP_SPAN, 2406, 9637, "x"],
  ["isle3", "isle4", UP_SPAN, 2406, 9632, "x"],
  ["crev2", "crev1", UP_ROCKS, 2479, 9629, "x"],
  ["crev3", "crev2", UP_ROCKS, 2467, 9646, "x"],
  ["crev4", "crev3", UP_ROCKS, 2456, 9633, "x"],
  ["crev5", "crev4", UP_ROCKS, 2455, 9647, "x"],
  ["crev6", "crev5", UP_ROCKS, 2448, 9650, "x"],
  // collapsed bridges of the platforms: a fall costs a quarter of the hitpoints and ends in the caves
  ["othain", "demons", 3255, 2126, 4566, "x", 3],
  ["demons", "cat", 3254, 2142, 4562, "z", 3],
  ["cat", "house", 3255, 2147, 4583, "x", 3],
  ["house", "main", 3255, 2156, 4582, "x", 3],
  ["cat", "plat3", 3255, 2143, 4604, "x", 3],
  ["plat3", "plat10", 3255, 2160, 4625, "z", 3],
  ["plat10", "disciples", 3254, 2161, 4637, "z", 3],
  ["disciples", "plat11", 3255, 2161, 4654, "z", 3],
  ["plat11", "dove", 3254, 2162, 4663, "z", 3],
  ["main", "dove", 3255, 2121, 4686, "x", 3]
]) {
  const level = z < 9000 ? 1 : 0;
  const along = (d) => (axis === "x" ? new Tile(x + d, z, level) : new Tile(x, z + d, level));
  const op = id === UP_ROCKS ? "Climb-over" : "Cross";
  UP_HOPS.push({ from: low, to: high, id, at: along(0), stand: along(-1), op }, { from: high, to: low, id, at: along(0), stand: along(width), op });
}
const upHop = (from, to, id, at, stand, op, more = {}) => {
  const level = at[1] < 9000 ? 1 : 0;
  UP_HOPS.push({ from, to, id, at: new Tile(at[0], at[1], level), stand: new Tile(stand[0], stand[1], level), op, ...more });
};
const UP_PICKS = { waitMs: 3000 }; // a Thieving roll that costs nothing
const upStage = (min, max = 99) => (p) => p >= min && p <= max;

upHop("east", "shelf", 3340, [2443, 9718], [2447, 9721], "Fire-at", { run: (bot, job) => upShootRope(bot, job) });
upHop("shelf", "east", 3241, [2436, 9716], [2436, 9715], "Pull", { waitMs: 9000 });
upHop("shelf", "swing", 2276, [2460, 9699], [2462, 9699], null, { item: UP_ROPE, waitMs: 7000 }); // a slip ends in the crevasse
upHop("swing", "shelf", 2274, [2461, 9692], [2465, 9692], "Swing-on", { waitMs: 7000 });
upHop("grid", "orbs", 3337, [2466, 9672], [2466, 9673], "Pull", { run: (bot, job) => upCrossGrid(bot, job) });
upHop("pit", "grid", 3365, [2395, 9559], [2395, 9559], "Climb", { run: (bot, job) => upLeavePit(bot, job) });
upHop("orbs", "shelf", 3235, [2451, 9689], [2451, 9688], "Squeeze-through", { waitMs: 12000 });
upHop("orbs", "cells", 3264, [2416, 9674], [2415, 9674], "Climb-down", { waitMs: 7000, when: upStage(3) });
upHop("cells", "orbs", 3307, [2423, 9661], [2423, 9660], "Climb");
upHop("cells", "mudcell", 3266, [2393, 9655], [2393, 9655], "Pick-lock", UP_PICKS);
upHop("mudcell", "cells", 3266, [2393, 9655], [2393, 9654], "Pick-lock", UP_PICKS);
upHop("mudcell", "mud", 3216, [2393, 9650], [2393, 9651], null, { item: UP_SPADE });
upHop("mud", "south", 3238, [2374, 9644], [2375, 9644], "Cross", { waitMs: 12000 }); // half the tries end in the rat pit, back in "cells"
upHop("south", "mid", 3268, [2380, 9619], [2380, 9619], "Pick-lock", { ...UP_PICKS, thieving: 50 });
upHop("mid", "south", 3268, [2380, 9619], [2381, 9619], "Pick-lock", { ...UP_PICKS, thieving: 50 });
upHop("mid", "lake", 3268, [2404, 9620], [2403, 9620], "Pick-lock", { ...UP_PICKS, thieving: 50 });
upHop("lake", "mid", 3268, [2404, 9620], [2404, 9620], "Pick-lock", { ...UP_PICKS, thieving: 50 });
upHop("mid", "crev1", 3263, [2397, 9618], [2397, 9619], "Cross", { waitMs: 9000 }); // the swamp drags us down: the only way back out
upHop("crev6", "land", 3265, [2443, 9651], [2444, 9651], "Climb", { waitMs: 7000 });
upHop("lake", "rail", 3237, [2417, 9605], [2419, 9605], "Squeeze-through", { waitMs: 14000, when: upStage(0, 3) });
upHop("lake", "cage", 3237, [2417, 9605], [2419, 9605], "Squeeze-through", { waitMs: 14000, when: upStage(4) });
upHop("rail", "lake", 3237, [2413, 9605], [2412, 9605], "Squeeze-through", { waitMs: 14000, when: upStage(0, 3) });
upHop("cage", "lake", 3237, [2388, 9605], [2387, 9605], "Squeeze-through", { waitMs: 14000, when: upStage(4) });
upHop("rail", "temple", 3219, [2400, 9611], [2400, 9610], "Pass-through");
upHop("cage", "temple", 3219, [2375, 9611], [2375, 9610], "Pass-through");
upHop("temple", "rail", 3218, [2370, 9665], [2370, 9666], "Pass-through", { when: upStage(0, 3) });
upHop("temple", "cage", 3218, [2370, 9665], [2370, 9666], "Pass-through", { when: upStage(4) });
upHop("temple", "main", 3220, [2368, 9717], [2370, 9718], "Open", { waitMs: 6000 });
upHop("main", "temple", 3220, [2174, 4726], [2173, 4726], "Open", { waitMs: 6000 });
upHop("main", "caves", 3222, [2150, 4545], [2150, 4546], "Descend", { lands: new Tile(2336, 9794, 0) }); // to the dwarves
upHop("main", "caves", 3222, [2112, 4729], [2113, 4729], "Descend", { lands: new Tile(2305, 9915, 0) }); // to Kalrag; both ends are one cave
upHop("caves", "main", 3223, [2336, 9793], [2336, 9794], "Ascend");
upHop("caves", "main", 3223, [2304, 9915], [2305, 9915], "Ascend");
upHop("house", "kardia", 3270, [2158, 4566], [2158, 4566], "Open", { waitMs: 7000 }); // hurts unless the witch is busy with her cat
upHop("kardia", "house", 3270, [2158, 4566], [2157, 4566], "Open", { waitMs: 7000 });
upHop("iban", "disciples", 3334, [2143, 4647], [2142, 4647], "Open", { waitMs: 6000 });

upHop("bottom", "land", 3224, [2438, 9607], [2439, 9607], "Enter", { waitMs: 9000, gaps: 4 }); // Koftik leads us out

// First crossing on the shortest way; of two that lead to the same area the better one for `tile`.
function upNextHop(from, to, p, tile = null) {
  const open = (e) => (!e.when || e.when(p)) && Skills.level("thieving") >= (e.thieving ?? 0);
  const first = new Map([[from, null]]);
  const queue = [from];
  while (queue.length > 0) {
    const area = queue.shift();
    if (area === to) {
      const hop = first.get(to);
      const here = localTile();
      const steps = (e) => upDistance(e.stand, here) + (tile && e.lands ? 2 * upDistance(e.lands, tile) : 0);
      return UP_HOPS.filter((e) => e.from === from && e.to === hop?.to && open(e)).sort((a, b) => steps(a) - steps(b))[0] ?? null;
    }
    for (const e of UP_HOPS) {
      if (e.from === area && !first.has(e.to) && open(e)) {
        first.set(e.to, first.get(area) ?? e);
        queue.push(e.to);
      }
    }
  }
  return null;
}

async function upTakeHop(bot, job, e) {
  if (e.run)
    return await e.run(bot, job);
  const label = `${e.from} to ${e.to}`;
  const from = upZone();
  const gone = () => ![null, from].includes(upZone());
  if (from === "orbs") {
    if (await upHush(bot, e.stand, () => findQuestLoc({ ids: [e.id], tile: e.at }), e.op, gone))
      return;
  }
  if (!isWithinTile(e.stand, 0) && (from !== "orbs" || isWithinTile(e.stand, 3))) {
    bot.status = `${UP_NAME}: ${label}`;
    await walkNear(e.stand, 0, false);
  }
  if (!isWithinTile(e.stand, 0)) { // most of these answer only from their own side
    if (questNoteFailure(bot, job.data, `stand ${label}`) % 5 === 0)
      await Execution.delayTicks(5);
    return;
  }
  questClearFailure(job.data, `stand ${label}`);
  await ardUseLoc(bot, job, { loc: { ids: [e.id], tile: e.at }, stand: e.stand, radius: 0, op: e.op, itemId: e.item ?? null, label, gaps: e.gaps ?? 0, waitMs: e.waitMs ?? 5000, done: gone });
  await Execution.delayTicks(2); // the script still moves us
}

// Kamen's hut with the brew barrel, the one ordinary door down here.
const UP_BARREL = new Tile(2326, 9799, 0);
const UP_HUT_DOOR = new Tile(2325, 9801, 0);
const upInHut = ardBox(2324, 2326, 9799, 9800, 0);

// One crossing or one walk towards `tile` in `area`; true once there.
export async function upGo(bot, job, area, tile = null, radius = 1) {
  const here = upZone(localTile(), 4);
  if (upInHut(localTile()) && tile !== UP_BARREL)
    await openNearbyDoor(bot, UP_HUT_DOOR, 1);
  if (here === area) {
    if (!tile || isWithinTile(tile, radius))
      return true;
    bot.status = `${UP_NAME}: walking in ${area}`;
    if (area === "orbs")
      await upHush(bot, tile);
    else
      await walkNear(tile, radius, false);
    return isWithinTile(tile, radius);
  }
  job.stage = `${here}_to_${area}`;
  const hop = upNextHop(here, area, job.data.progress ?? 0, tile);
  if (!hop) {
    questNoteFailure(bot, job.data, `no way from ${here} to ${area}`);
    await Execution.delayTicks(3);
    return false;
  }
  if (hop.item && !upHas(hop.item)) { // used up, or lost in a death: back out for another
    bot.log(`${UP_NAME}: no ${hop.item === UP_ROPE ? "rope" : "spade"} left for ${hop.from} to ${hop.to}`);
    job.data.retreat = true;
    return false;
  }
  await upTakeHop(bot, job, hop);
  return false;
}

// ---- Traps. They are timers of the server, and those stand still while a window is open. So: click something on the far
// side, open the quest journal once the walk has begun, and close it on arrival. A walk of our own would close the window ----
const upJournalButton = () => (reader.questStatuses?.() ?? []).find((q) => String(q?.name ?? "").toLowerCase() === "underground pass")?.comId ?? -1;

async function upWalkHushed(bot, click, done, lost = () => false) {
  const start = localTile();
  if (!await click())
    return false;
  await Execution.delayUntil(() => !isWithinTile(start, 0) || done(), 4800); // the window must not open in the tick of the click
  if (isWithinTile(start, 0))
    return done();
  const button = upJournalButton();
  if (button < 0) {
    bot.log(`${UP_NAME}: could not find quest journal button to hold up traps`);
    return false;
  }
  questPressButton(button, bot);
  let last = localTile();
  for (let i = 0, still = 0; i < 25 && still < 3 && !done() && !lost(); i++) {
    await Execution.delayTicks(2);
    still = isWithinTile(last, 0) ? still + 1 : 0;
    last = localTile();
    if (still === 0 && questMainModal() === -1)
      questPressButton(button, bot);
  }
  return done();
}

// The orb corridor is one tile wide at each of its 15 traps. Only what is loaded can be clicked, so a long walk goes from
// one stepping stone (trap or stone tablet) to the next. `find` is the thing to click at the end.
const UP_STONES = [3234, 3230, 3339, 3297, 3298];

async function upHush(bot, dest, find = () => null, op = null, done = () => false) {
  const spent = new Set();
  const key = (t) => `${t.x},${t.z}`;
  try {
    for (let leg = 0; leg < 14 && !done(); leg++) {
      const here = localTile();
      if (!here || upZone(here, 4) !== "orbs")
        break;
      if (isWithinTile(dest, 1))
        break;
      bot.status = `${UP_NAME}: past the traps to ${dest.x},${dest.z}`;
      const goal = op ? find() : null;
      if (goal && upDistance(here, dest) <= 30 && !spent.has("goal")) {
        spent.add("goal");
        await upWalkHushed(bot, () => interactAny(goal, [op]), () => isWithinTile(dest, 1) || done());
        continue;
      }
      const [stone] = Locs.query().where((l) => !!l && UP_STONES.includes(l.id)).within(40).results()
        .filter((l) => upDistance(l.tile(), dest) + 3 <= upDistance(here, dest) && !spent.has(key(l.tile())))
        .sort((a, b) => upDistance(a.tile(), dest) - upDistance(b.tile(), dest));
      if (!stone)
        break;
      const at = stone.tile();
      spent.add(key(at));
      await upWalkHushed(bot, () => interactAny(stone, [stone.id >= 3297 && stone.id <= 3298 ? "Read" : "Search"]), () => isWithinTile(at, 1));
    }
  } finally {
    questCloseWindow(bot);
  }
  await Execution.delayTicks(2);
  if (ChatDialog.canContinue())
    await ChatDialog.continue(); // what a stepping stone had to say
  if (op)
    await Execution.delayUntil(done, 3000);
  if (!done() && !isWithinTile(dest, 1) && upZone() === "orbs")
    await walkNear(dest, 0, false); // the last tiles, or the traps cost what they cost
  return done();
}

// ---- The spiked grid. Which plates hold differs per player and is never shown; a wrong one is 15 damage and the pit ----
const UP_GRID_EDGE = new Tile(2479, 9679, 0);
const UP_GRID_LEVER = new Tile(2466, 9673, 0);

async function upCrossGrid(bot, job) {
  job.stage = "grid";
  if (Skills.effective("hitpoints") <= 32 && Skills.hpFraction() < 0.9) {
    if (await sustainQuestHp(bot, 0.9))
      return;
    if (Skills.effective("hitpoints") <= 16) {
      bot.status = `${UP_NAME}: too weak for the spikes, resting`;
      await Execution.delayTicks(20);
      return;
    }
  }
  const lever = { ids: [3337] };
  const across = () => localTile()?.x <= 2466 || upZone() === "orbs";
  if (!across()) {
    if ((localTile()?.x ?? 0) > 2476 && !isWithinTile(UP_GRID_EDGE, 1)) {
      await walkNear(UP_GRID_EDGE, 1, false);
      return;
    }
    const loc = findQuestLoc(lever);
    if (!loc) {
      questNoteFailure(bot, job.data, "portcullis lever");
      await Execution.delayTicks(3);
      return;
    }
    bot.status = `${UP_NAME}: crossing the spiked grid`;
    await upWalkHushed(bot, () => interactAny(loc, ["Pull"]), across, () => upZone() === "pit");
    questCloseWindow(bot); // now the lever is pulled, and that carries us through the gate
    await Execution.delayUntil(() => ["orbs", "pit"].includes(upZone()), 9000);
    if (!across()) {
      questNoteFailure(bot, job.data, "spiked grid");
      return;
    }
  }
  if (upZone() !== "orbs")
    await ardPass(bot, job, { loc: lever, stand: UP_GRID_LEVER, op: "Pull", label: "portcullis lever", waitMs: 9000, done: () => upZone() === "orbs" });
}

async function upLeavePit(bot, job) {
  job.stage = "pit";
  await ardPass(bot, job, { loc: { ids: [3365] }, stand: localTile(), op: "Climb", label: "protruding rocks", done: () => upZone() !== "pit" });
}

// ---- The bridge: a lit arrow into its rope. One damp cloth makes one arrow and each shot uses it up ----
const UP_KOFTIK_BRIDGE = new Tile(2447, 9716, 0);
const UP_SHOT_STANDS = [new Tile(2447, 9721, 0), new Tile(2446, 9720, 0), new Tile(2448, 9722, 0), new Tile(2446, 9722, 0)];

async function upRoom(bot, slots) {
  for (let i = 0; i < 6 && invFree() < slots; i++) {
    const food = bot.heldFood();
    if (!food)
      break;
    await food.interact("Eat");
    await Execution.delayTicks(3);
  }
  return invFree() >= slots;
}

async function upUseOn(bot, job, id, onId, done) {
  const a = findQuestItem(id);
  const b = findQuestItem(onId);
  if (!a || !b)
    return false;
  await a.useOn(b);
  await Execution.delayUntil(done, 8000);
  if (!done())
    questNoteFailure(bot, job.data, `item ${id} on ${onId}`);
  return done();
}

async function upShootRope(bot, job) {
  job.stage = "burning_rope";
  if (!ardWorn(UP_LIT)) {
    if (upHas(UP_LIT)) {
      await ardWear(UP_LIT);
    } else if (upHas(UP_UNLIT)) {
      if (!upHas(UP_TINDERBOX))
        job.data.retreat = true;
      else
        await upUseOn(bot, job, UP_TINDERBOX, UP_UNLIT, () => upHas(UP_LIT));
    } else if (!upHas(UP_ARROW)) {
      job.data.retreat = true;
    } else if (!await upRoom(bot, 3)) {
      questNoteFailure(bot, job.data, "pack space for the arrow");
    } else if (upHas(UP_CLOTH)) {
      await upUseOn(bot, job, UP_CLOTH, UP_ARROW, () => upHas(UP_UNLIT));
    } else if (await upGo(bot, job, "east", UP_KOFTIK_BRIDGE, 2)) {
      await ardTalk(bot, job, "Koftik", UP_KOFTIK_BRIDGE, [/^not to worry/i], { done: () => upHas(UP_CLOTH) });
    }
    return;
  }
  if (!UP_BOWS.some(ardWorn)) {
    const bow = UP_BOWS.find(upHas);
    if (!bow)
      job.data.retreat = true;
    else if (await upRoom(bot, 1))
      await ardWear(bow);
    return;
  }
  const at = job.data.shotStand ?? 0;
  const stand = UP_SHOT_STANDS[at % UP_SHOT_STANDS.length];
  if (!isWithinTile(stand, 0))
    await walkNear(stand, 0, false);
  const rope = findQuestLoc({ ids: [3340] });
  const heard = isWithinTile(stand, 0) && rope
    ? await hmListen(() => interactAny(rope, ["Fire-at"]), (h) => h.some((m) => /impales|just misses|clear shot|can't reach/i.test(m)), 8) : "";
  if (/impales/i.test(heard ?? "")) {
    await Execution.delayUntil(() => upZone() === "shelf", 25000); // along the bank and over the bridge
    return;
  }
  if (!/just misses/i.test(heard ?? "")) {
    job.data.shotStand = at + 1;
    questNoteFailure(bot, job.data, "bridge rope");
  }
}

// ---- Fight gear: the bow took the place of weapon and shield ----
async function upArm(bot, job) {
  const wanted = job.data.gear ?? ["weapon", "shield"].map((slot) => bot.bestGearFor(slot)?.id).filter(Boolean);
  for (const id of wanted) {
    if (!ardWorn(id) && upHas(id))
      return await ardWear(id) || questNoteFailure(bot, job.data, `wearing ${id}`) < 3;
  }
  if (!UP_BOWS.some(ardWorn))
    return false;
  // After a restart the list is gone and our best weapon may be in the bank: any blade in the pack beats the empty bow.
  const blade = Inventory.items().find((i) => i && ![...UP_BOWS, UP_ARROW, UP_LIT].includes(i.id) && i.actions().some((a) => /^wield$/i.test(String(a))) && !/shield|defender/i.test(String(i.name)));
  return !!blade && (await ardWear(blade.id) || questNoteFailure(bot, job.data, `wearing ${blade.id}`) < 3);
}

// ---- Journal (upass_journal.rs2). Struck-through lines are all that tells stage 3 from stage 4 ----
function upJournal(job, started) {
  const tagged = String(job.journalText ?? "").toLowerCase().replace(/@(?!str@)[a-z0-9]{3}@/g, "").replace(/[|\s]+/g, " ");
  const text = tagged.replace(/@str@/g, "").replace(/\s+/g, " ");
  const p = !started ? 0
    : /doll into the well of the damned/.test(text) ? 9
    : /after distracting the witch/.test(text) ? 7
    : /the group leader said/.test(text) ? 6
    : /pass through the double doors/.test(text) ? 5
    : /@str@ ?something is watching me/.test(tagged) ? 4
    : /something is watching me/.test(text) ? 3
    : /managed to cross the bridge/.test(text) ? 2
    : /i have met koftik/.test(text) ? 1
    : /asked me to meet a tracker/.test(text) ? 0 : null;
  return {
    p, started,
    ashes: /burned iban's tomb/.test(text), blood: /smear some of its fluids/.test(text),
    shadow: /now has iban's shadow/.test(text), dove: /with iban's conscience/.test(text)
  };
}

// ---- Outside: kit, King Lathas, Koftik and the cave ----
const UP_LATHAS = new Tile(2578, 3293, 1);
const UP_CAVE = new Tile(2436, 3315, 0); // Koftik's own tile, beside the entrance
const upInWest = ardBox(2430, 2556, 3260, 3334, 0);
const UP_FOOD = 15;
const UP_MIN_FOOD = 9;

function upKit(p, F) {
  const need = [{ id: UP_ROPE, qty: 2 }, { id: UP_SPADE, qty: 1 }, { id: UP_TINDERBOX, qty: 1 }, { id: UP_BOWS[0], qty: 1, anyOf: UP_BOWS }, { id: UP_ARROW, qty: 8 }];
  if (p <= 7 && !F.ashes)
    need.push({ id: UP_BUCKET, qty: 1 });
  return need;
}

async function upPack(bot, job, p, F) {
  job.stage = "kit";
  const required = upKit(p, F);
  const owned = (id) => invCountById(id) + (bot.cachedBankOnly.get(id) ?? 0);
  for (const id of [UP_DOLL, ...UP_POTIONS.filter((potion) => owned(potion) > 0).slice(-1)]) {
    if (owned(id) > 0)
      required.push({ id, qty: 1 });
  }
  const res = await questPrepCombatAtBank(bot, { bankTile: UP_BANK, required, optionalFood: UP_FOOD, minFood: UP_MIN_FOOD, keepIds: UP_QUEST_ITEMS, label: `${UP_NAME} kit` });
  if (res === "missing_items")
    return "abort_missing_items";
  if (res === "not_ready")
    return "abort_not_ready";
  if (res === "ready")
    Object.assign(job.data, { packed: true, gear: Equipment.items().filter(Boolean).map((i) => i.id) });
  return "in_progress";
}

async function upCrossWall(bot, job, west) {
  const stand = new Tile(west ? 2559 : 2555, 3300, 0);
  if (!isWithinTile(stand, 1)) {
    bot.status = `${UP_NAME}: walking to the wall of West Ardougne`;
    await bot.safeWalkNear(stand, 1, "the wall of West Ardougne");
    if (!isWithinTile(stand, 2))
      return;
  }
  await ardPass(bot, job, { loc: { ids: [2048, 2049] }, stand, op: "Open", label: "Ardougne wall gate", done: (t) => !!t && (west ? t.x <= 2557 : t.x >= 2558) });
  await walkNear(new Tile(west ? 2554 : 2560, 3300, 0), 1, false);
}

async function upEnter(bot, job) {
  if (!upInWest(localTile())) {
    job.stage = "west_ardougne";
    await upCrossWall(bot, job, true);
    return;
  }
  if (!isWithinTile(UP_CAVE, 3)) {
    job.stage = "walk_to_cave";
    bot.status = `${UP_NAME}: walking to the cave`;
    await bot.safeWalkNear(UP_CAVE, 2, "the underground pass");
    return;
  }
  job.stage = "enter_cave"; // the first try starts Koftik's talk instead
  await ardUseLoc(bot, job, { loc: { ids: [3213] }, stand: UP_CAVE, radius: 3, op: "Enter", matchers: [/^i'll take my chances/i], label: "cave entrance", waitMs: 5000, done: () => upZone() !== "world" });
}

// ---- First cavern: four orbs into the furnace, then down the well. Which orbs are burnt is never shown: an orb gone from
// its place counts as burnt, and the well tells us when that was wrong ----
const UP_ORBS = [
  { id: 1484, tile: new Tile(2416, 9698, 0) },
  { id: 1481, tile: new Tile(2382, 9668, 0), trap: true },
  { id: 1482, tile: new Tile(2386, 9677, 0) },
  { id: 1483, tile: new Tile(2385, 9685, 0) }
];
const UP_FURNACE = new Tile(2453, 9681, 0);
const UP_WELL = new Tile(2415, 9674, 0);

async function upTakeOrb(bot, job, orb) {
  job.stage = `orb_${orb.id}`;
  if (!await upRoom(bot, 1) || !await upGo(bot, job, "orbs", orb.tile))
    return;
  const fails = `orb ${orb.id}`;
  if (orb.trap) {
    const heard = await hmListen(() => ardUseLoc(bot, job, { loc: { ids: [3339], tile: orb.tile }, stand: orb.tile, op: "Search", matchers: [/^yes, i'll give it a go/i], label: "hanging log trap", done: () => upHas(orb.id) }), (h) => upHas(orb.id) || h.some((m) => /resetting|activating/i.test(m)), 4);
    if (/resetting/i.test(heard ?? "") || questNoteFailure(bot, job.data, fails) >= 12)
      job.data.orbs[orb.id] = true;
  } else if (!await questLootGroundItems(bot, { ids: [orb.id], anchorTile: orb.tile, radius: 3 }) && isWithinTile(orb.tile, 3) && questNoteFailure(bot, job.data, fails) >= 6) {
    job.data.orbs[orb.id] = true;
  }
  if (upHas(orb.id))
    questClearFailure(job.data, fails);
}

async function upOrbs(bot, job) {
  const settled = job.data.orbs ??= {};
  if (upZone(localTile(), 4) !== "orbs") {
    await upGo(bot, job, "orbs");
    return;
  }
  const next = UP_ORBS.find(({ id }) => !settled[id] && !upHas(id));
  if (next) {
    await upTakeOrb(bot, job, next);
    return;
  }
  const lit = UP_ORBS.find(({ id }) => upHas(id));
  if (lit) {
    job.stage = "burn_orbs";
    if (await upGo(bot, job, "orbs", UP_FURNACE)) {
      await ardUseLoc(bot, job, { loc: { ids: [3294] }, stand: UP_FURNACE, itemId: lit.id, label: "furnace", waitMs: 6000, done: () => !upHas(lit.id) });
      if (!upHas(lit.id))
        settled[lit.id] = true;
    }
    return;
  }
  job.stage = "first_well";
  if (!await upGo(bot, job, "orbs", UP_WELL))
    return;
  const heard = await hmListen(() => ardUseLoc(bot, job, { loc: { ids: [3264] }, stand: UP_WELL, op: "Climb-down", label: "first well", waitMs: 6000, done: () => upZone() === "cells" }), () => true, 0);
  if (upZone() === "cells")
    questSetProgress(job, 3);
  else if (/blast you out|positive force/i.test(heard ?? ""))
    job.data.orbs = {};
}

// ---- Second cavern: a loose railing levers the boulder onto the unicorn ----
const UP_RAILING = 1486;
const UP_HORN = 1487;
const UP_RAILING_STAND = new Tile(2397, 9606, 0);
const UP_BOULDER_STAND = new Tile(2398, 9596, 0);
const UP_CAGE_STAND = new Tile(2374, 9604, 0);

async function upUnicorn(bot, job) {
  if (!upHas(UP_RAILING)) {
    if (!await upGo(bot, job, "rail", UP_RAILING_STAND, 0))
      return;
    job.stage = "loose_railing";
    if (await upRoom(bot, 1))
      await ardUseLoc(bot, job, { loc: { ids: [3267], tile: new Tile(2397, 9605, 0) }, stand: UP_RAILING_STAND, radius: 0, op: "Search", label: "loose railing", done: () => upHas(UP_RAILING) });
    return;
  }
  if (!await upGo(bot, job, "rail", UP_BOULDER_STAND, 2))
    return;
  job.stage = "boulder";
  const boulder = Npcs.query().where((n) => n.id === 986).within(15).nearest();
  if (boulder) {
    await findQuestItem(UP_RAILING)?.useOn(boulder);
    await Execution.delayUntil(() => upZone() === "cage", 8000);
    await ardReadDialog(bot, job, [], { label: "boulder", gaps: 1 });
  }
  if (upZone() === "cage")
    questSetProgress(job, 4);
  else if (questNoteFailure(bot, job.data, "boulder") % 4 === 0)
    await upTakeHop(bot, job, UP_HOPS.find((e) => e.from === "rail" && e.to === "temple")); // done already? the way back tells
}

// ---- The three paladins and the well of blood: three badges and the horn open the temple doors ----
const UP_PALADINS = [
  { id: 988, badge: 1488, name: "Sir Jerro", tile: new Tile(2424, 9720, 0) },
  { id: 989, badge: 1489, name: "Sir Carl", tile: new Tile(2422, 9718, 0) },
  { id: 990, badge: 1490, name: "Sir Harry", tile: new Tile(2426, 9718, 0) }
];
const UP_BLOOD_WELL = new Tile(2372, 9718, 0);

// Enough to eat for a fight? If not, we leave for the bank.
function upFit(bot, job, food) {
  if (bot.foodInPack() >= food || (bot.foodInPack() > 0 && Skills.hpFraction() > 0.8))
    return true;
  bot.log(`${UP_NAME}: ${bot.foodInPack()} pieces of food left - going back for more`);
  job.data.retreat = true;
  return false;
}

async function upFight(bot, job, { names, ids, tile, loot = [], label, food = 3 }) {
  if (!Game.inCombat() && !upFit(bot, job, food))
    return;
  const potion = UP_POTIONS.map((id) => findQuestItem(id)).find(Boolean);
  if (potion && Prayer.available(PROTECT_MELEE) && Prayer.points() < 10) {
    await interactAny(potion, ["Drink"]);
    await Execution.delayTicks(2);
  }
  const res = await questFightAndLoot(bot, { npcNames: names, npcIds: ids, anchorTile: tile, radius: 14, lootIds: loot, needs: 0, label });
  if (res === "retreat_low_hp")
    job.data.retreat = true;
  else if (res === "no_target")
    await Execution.delayTicks(5);
}

async function upPaladins(bot, job) {
  const fed = job.data.fed ??= {};
  const zone = upZone(localTile(), 4);
  const doors = UP_HOPS.find((e) => e.from === "temple" && e.to === "main");
  // What the well has eaten is not shown either, so after a restart we first try the doors.
  if (zone === "temple" && !job.data.doorTried) {
    job.data.doorTried = true;
    await upTakeHop(bot, job, doors);
    return;
  }
  if (!upHas(UP_HORN) && !fed[UP_HORN]) {
    if (!await upGo(bot, job, "cage", UP_CAGE_STAND))
      return;
    job.stage = "unicorn_horn";
    if (await upRoom(bot, 1))
      await ardUseLoc(bot, job, { loc: { ids: [3308] }, stand: UP_CAGE_STAND, op: "Search", label: "smashed cage", done: () => upHas(UP_HORN) });
    return;
  }
  if (zone !== "temple") {
    await upGo(bot, job, "temple");
    return;
  }
  if (!job.data.jerroAsked && !Game.inCombat()) { // he has food and two potions for a guest
    if (!await upGo(bot, job, "temple", UP_PALADINS[0].tile, 4))
      return;
    job.stage = "sir_jerro";
    job.data.jerroAsked = true;
    if (invFree() >= 5)
      await ardTalk(bot, job, "Sir Jerro", UP_PALADINS[0].tile, [], { gaps: 1 });
    return;
  }
  const owed = UP_PALADINS.find(({ badge }) => !fed[badge] && !upHas(badge));
  if (owed) {
    job.stage = `paladin_${owed.id}`;
    await upFight(bot, job, { names: [owed.name], ids: [owed.id], tile: owed.tile, loot: [owed.badge], label: owed.name });
    return;
  }
  const gift = [UP_HORN, ...UP_PALADINS.map(({ badge }) => badge)].find(upHas);
  if (gift) {
    job.stage = "well_of_blood";
    if (await upGo(bot, job, "temple", UP_BLOOD_WELL)) {
      await ardUseLoc(bot, job, { loc: { ids: [3305] }, stand: UP_BLOOD_WELL, itemId: gift, label: "well of blood", waitMs: 6000, done: () => !upHas(gift) });
      if (!upHas(gift))
        fed[gift] = true;
    }
    return;
  }
  job.stage = "temple_doors";
  await upTakeHop(bot, job, doors);
  if (upZone() === "temple" && questNoteFailure(bot, job.data, "temple doors") >= 3) {
    questClearFailure(job.data, "temple doors");
    job.data.fed = {};
  }
}

// ---- Great cavern: Nilhoof, then the cat that keeps Kardia busy while we rob her chest ----
const UP_CAT = 1491;
const UP_NILHOOF = new Tile(2315, 9806, 0);
const UP_KLANK = new Tile(2323, 9804, 0);
const UP_WITCH_DOOR = new Tile(2158, 4566, 1);
const UP_CHEST = new Tile(2157, 4565, 1);
const UP_CAT_TILE = new Tile(2131, 4602, 1);

async function upNilhoof(bot, job, done = null) {
  if (!await upGo(bot, job, "caves", UP_NILHOOF, 4))
    return null;
  job.stage = "nilhoof";
  return await ardTalk(bot, job, "Nilhoof", UP_NILHOOF, [], { gaps: 2, done });
}

async function upKardia(bot, job) {
  const seen = job.data;
  const zone = upZone(localTile(), 4);
  if (zone === "kardia" || seen.catGiven) {
    if (zone !== "kardia" && (seen.stepFails?.["house to kardia"] ?? 0) >= 3) { // she is still at the door
      Object.assign(seen, { catGiven: false, knocked: false });
      questClearFailure(seen, "house to kardia");
      return;
    }
    if (!await upRoom(bot, 4)) {
      questNoteFailure(bot, seen, "pack space for the doll");
      job.data.retreat = true;
      return;
    }
    if (!await upGo(bot, job, "kardia", UP_CHEST))
      return;
    job.stage = "kardia_chest";
    const shut = findQuestLoc({ ids: [3272] });
    const res = await ardUseLoc(bot, job, { loc: { ids: [shut ? 3272 : 3273] }, stand: UP_CHEST, op: shut ? "Open" : "Search", label: "Kardia's chest", gaps: 3, waitMs: 6000, done: () => upHas(UP_DOLL) });
    if (upHas(UP_DOLL) || ardSaid(res, /doll's gone/i))
      questSetProgress(job, 7);
    return;
  }
  if (!upHas(UP_CAT) && seen.knocked) {
    if (!await upRoom(bot, 1) || !await upGo(bot, job, "cat", UP_CAT_TILE, 8))
      return;
    job.stage = "catch_cat";
    const cat = Npcs.query().where((n) => n.id === 993).within(20).nearest();
    if (cat && await interactAny(cat, ["Pick-up"]))
      await Execution.delayUntil(() => upHas(UP_CAT), 9000);
    if (!upHas(UP_CAT)) {
      questNoteFailure(bot, seen, "Kardia's cat");
      await Execution.delayTicks(3);
    }
    return;
  }
  // With the cat we leave it at the door; without, the knock tells whether an earlier visit already did.
  if (!await upGo(bot, job, "house", UP_WITCH_DOOR))
    return;
  job.stage = "knock";
  const heard = await hmListen(() => ardUseLoc(bot, job, { loc: { ids: [3270] }, stand: UP_WITCH_DOOR, op: "Knock", label: "Kardia's door", waitMs: 2000 }), (h) => h.some((m) => /takes the cat inside|talking to her cat/i.test(m)), 14);
  if (/takes the cat inside|talking to her cat/i.test(heard ?? ""))
    seen.catGiven = true;
  seen.knocked = true;
}

// ---- The doll wants Iban's ashes, blood, shadow and conscience ----
const UP_DOVE = 1496;
const UP_SHADOW = 1500;
const UP_BREW = 1501;
const UP_ASHES = 1502;
const UP_DEMONS = [
  { id: 1000, name: "Holthion", amulet: 1499, area: "demons", tile: new Tile(2132, 4554, 1) },
  { id: 999, name: "Doomion", amulet: 1498, area: "demons", tile: new Tile(2134, 4565, 1) },
  { id: 998, name: "Othainian", amulet: 1497, area: "othain", tile: new Tile(2122, 4562, 1) }
];
const UP_TOMB = new Tile(2356, 9799, 0);
const UP_KALRAG = new Tile(2356, 9911, 0);
const UP_DOVE_CAGE = new Tile(2134, 4701, 1);
const UP_SEALED_CHEST = new Tile(2136, 4577, 1);

async function upBurnTomb(bot, job) {
  if (!upHas(UP_TINDERBOX)) {
    if (await upRoom(bot, 2) && await upGo(bot, job, "caves", UP_KLANK, 4))
      await ardTalk(bot, job, "Klank", UP_KLANK, [/^what happened to them/i, /^take care klank/i], { gaps: 1 });
    return;
  }
  if (!upHas(UP_BREW) && !job.data.poured) {
    if (!upHas(UP_BUCKET)) {
      job.data.retreat = true;
      return;
    }
    if (!upInHut(localTile())) {
      if (await upGo(bot, job, "caves", UP_HUT_DOOR, 0)) {
        await openNearbyDoor(bot, UP_HUT_DOOR, 1);
        await walkNear(UP_BARREL, 0, false);
      }
      return;
    }
    job.stage = "dwarf_brew";
    await ardUseLoc(bot, job, { loc: { ids: [3344] }, stand: UP_BARREL, radius: 0, itemId: UP_BUCKET, label: "brew barrel", done: () => upHas(UP_BREW) });
    return;
  }
  if (!await upGo(bot, job, "caves", UP_TOMB))
    return;
  job.stage = "iban_tomb";
  const tomb = { loc: { ids: [3353, 3354] }, stand: UP_TOMB, label: "Iban's tomb", waitMs: 8000 };
  if (upHas(UP_BREW)) {
    await ardUseLoc(bot, job, { ...tomb, itemId: UP_BREW, done: () => !upHas(UP_BREW) });
    job.data.poured = !upHas(UP_BREW);
    return;
  }
  const heard = await hmListen(() => ardUseLoc(bot, job, { ...tomb, itemId: UP_TINDERBOX, done: () => upHas(UP_ASHES) }), () => true, 0);
  if (/will not light/i.test(heard ?? ""))
    job.data.poured = false;
}

async function upFetchShadow(bot, job) {
  const demon = UP_DEMONS.find(({ amulet }) => !upHas(amulet));
  if (demon) {
    if (Game.inCombat() || await upGo(bot, job, demon.area, demon.tile, 8)) {
      job.stage = `demon_${demon.id}`;
      await upFight(bot, job, { names: [demon.name], ids: [demon.id], tile: demon.tile, loot: [demon.amulet], label: demon.name, food: 4 });
    }
    return;
  }
  if (!await upGo(bot, job, "demons", UP_SEALED_CHEST))
    return;
  job.stage = "sealed_chest";
  await ardUseLoc(bot, job, { loc: { ids: [3274] }, stand: UP_SEALED_CHEST, op: "Open", label: "sealed chest", waitMs: 7000, done: () => upHas(UP_SHADOW) });
}

async function upFetchBlood(bot, job) {
  if (!Game.inCombat() && !await upGo(bot, job, "caves", UP_KALRAG, 8))
    return;
  job.stage = "kalrag"; // her blood goes onto the doll by itself
  if (!job.data.kalragDone) {
    const heard = await hmListen(
      () => upFight(bot, job, { names: ["Kalrag"], ids: [997], tile: UP_KALRAG, label: "Kalrag", food: 4 }),
      (h) => h.some((m) => /splatter.*doll|blood.*doll|smeared.*blood/i.test(m)),
      4
    );
    if (/splatter.*doll|blood.*doll|smeared.*blood/i.test(heard ?? "")) {
      job.data.kalragDone = true;
      job.journalDirty = true;
    }
  }
  if (!Npcs.query().where((n) => n.id === 997).within(20).nearest()) {
    // Retreat out of spider aggro when Kalrag is gone so the journal can refresh out of combat.
    if (Game.inCombat() && !job.data.kalragDone) {
      await walkNear(UP_KLANK, 4, false);
      return;
    }
    await Execution.delayTicks(5);
    job.journalDirty = true;
  }
}

async function upFetchDove(bot, job) {
  if (Skills.effective("hitpoints") <= 15) {
    if (!await sustainQuestHp(bot, 0.9))
      await Execution.delayTicks(20);
    return;
  }
  if (!await upRoom(bot, 1) || !await upGo(bot, job, "dove", UP_DOVE_CAGE))
    return;
  job.stage = "dove_cage";
  await ardUseLoc(bot, job, { loc: { ids: [3351] }, stand: UP_DOVE_CAGE, op: "Search", label: "cage with the dove", waitMs: 8000, done: () => upHas(UP_DOVE) });
}

const UP_ELEMENTS = [
  { key: "shadow", item: UP_SHADOW, fetch: upFetchShadow },
  { key: "ashes", item: UP_ASHES, fetch: upBurnTomb },
  { key: "blood", item: null, fetch: upFetchBlood },
  { key: "dove", item: UP_DOVE, fetch: upFetchDove }
];

const upMissing = (job, F) => UP_ELEMENTS.filter(({ key }) => !F[key] && !job.data.onDoll?.[key]);

async function upDoll(bot, job, F) {
  if (!upHas(UP_DOLL)) { // Nilhoof finds it, however we lost it
    if (await upRoom(bot, 2))
      await upNilhoof(bot, job, () => upHas(UP_DOLL));
    return;
  }
  const onDoll = job.data.onDoll ??= {};
  const open = upMissing(job, F);
  if (open.length === 0) {
    await upTemple(bot, job);
    return;
  }
  const ready = open.find(({ item }) => item && upHas(item));
  if (ready) {
    job.stage = `rub_${ready.key}`;
    if (await upUseOn(bot, job, ready.item, UP_DOLL, () => !upHas(ready.item))) {
      onDoll[ready.key] = true;
      job.journalDirty = true;
    }
    return;
  }
  const inCaves = upZone() === "caves"; // tomb and spider in one visit
  const next = (inCaves && open.find(({ key }) => key === "ashes" || key === "blood")) || open[0];
  await next.fetch(bot, job);
}

// ---- The temple. It lets in who wears the two robes of Zamorak and nothing else; his disciples drop them ----
const UP_ROBES = [1035, 1033];
const UP_DISCIPLES = new Tile(2153, 4646, 1);
const UP_TEMPLE_DOOR = new Tile(2145, 4647, 1);
const UP_SPENT = [UP_ROPE, UP_SPADE, UP_BUCKET, UP_ARROW, UP_UNLIT, UP_LIT, UP_CLOTH, ...UP_BOWS, 1494, 1495, 229]; // of no use from here on
const upRobed = () => UP_ROBES.every((id) => upHas(id) || ardWorn(id));

async function upFreeSlots(bot, slots) {
  for (const id of UP_SPENT) {
    for (let i = 0; i < 4 && invFree() < slots && upHas(id); i++) {
      await interactAny(findQuestItem(id), ["Drop"]);
      await Execution.delayTicks(2);
    }
  }
  return await upRoom(bot, slots);
}

async function upUndress(bot, job) {
  const [extra] = Equipment.items().filter((i) => i && !UP_ROBES.includes(i.id));
  if (extra) {
    if (!await upFreeSlots(bot, 1) || !await Equipment.unequip(extra.name))
      questNoteFailure(bot, job.data, `taking off ${extra.name}`);
    await Execution.delayTicks(1);
    return false;
  }
  for (const id of UP_ROBES) {
    if (!await ardWear(id))
      return false;
  }
  return true;
}

const UP_IBAN_SAFE = new Tile(2142, 4647, 1);
async function upTemple(bot, job) {
  if (upZone() === "iban") {
    job.stage = "throw_doll";
    const well = findQuestLoc({ ids: [3359] });
    const doll = findQuestItem(UP_DOLL);
    if (!well || !doll) {
      questNoteFailure(bot, job.data, "Iban's well");
      await Execution.delayTicks(3);
      return;
    }
    bot.status = `${UP_NAME}: throwing the doll into the well`;
    // His bolts hit 5 to 10 and knock us back towards the door; they do not reach the tiles just inside it.
    if (Skills.hpFraction() < 0.6 && bot.heldFood()) {
      if ((localTile()?.x ?? Infinity) < UP_IBAN_SAFE.x)
        await walkNear(UP_IBAN_SAFE, 0, false);
      await bot.heldFood()?.interact("Eat");
      await Execution.delayTicks(3);
      return;
    }
    const heard = await hmListen(() => doll.useOn(well), (h) => h.some((m) => /throw the doll|already dead|still incomplete/i.test(m)), 4) ?? "";
    if (/throw the doll/i.test(heard) && await Execution.delayUntil(() => upZone() === "bottom", 20000)) {
      questSetProgress(job, 9);
    } else if (/still incomplete/i.test(heard)) {
      job.data.onDoll = {};
      job.journalDirty = true;
    } else if (/already dead/i.test(heard)) {
      await Execution.delayTicks(5); // somebody else has just killed him: he comes back
    }
    return;
  }
  if (!upRobed()) {
    if (!await upFreeSlots(bot, 2))
      return;
    if (Game.inCombat() || await upGo(bot, job, "disciples", UP_DISCIPLES, 8)) {
      job.stage = "robes";
      await upFight(bot, job, { names: ["Iban disciple"], ids: [1002], tile: UP_DISCIPLES, loot: UP_ROBES.filter((id) => !upHas(id) && !ardWorn(id)), label: "Iban disciple", food: 1 });
    }
    return;
  }
  if (!await upGo(bot, job, "disciples", UP_TEMPLE_DOOR, 0) || !await upUndress(bot, job))
    return;
  job.stage = "iban_doors";
  await ardUseLoc(bot, job, { loc: { ids: [3334, 3333] }, stand: UP_TEMPLE_DOOR, op: "Open", label: "Iban's temple doors", waitMs: 6000, done: () => upZone() === "iban" });
}

const UP_EXIT = new Tile(2495, 9715, 0);

async function upLeave(bot, job) {
  if (await upGo(bot, job, "land", UP_EXIT, 1))
    await ardUseLoc(bot, job, { loc: { ids: [3214] }, stand: UP_EXIT, op: "Leave", label: "cave exit", waitMs: 6000, done: () => upZone() === "world" });
}

async function upLathas(bot, job) {
  if (upInWest(localTile())) {
    await upCrossWall(bot, job, false);
    return;
  }
  if ((localTile()?.level ?? 0) !== 1 || !isWithinTile(UP_LATHAS, 12)) {
    const stairs = new Tile(2573, 3296, 0);
    if (!isWithinTile(stairs, 3)) {
      bot.status = `${UP_NAME}: walking to King Lathas`;
      await bot.safeWalkNear(stairs, 2, "Ardougne Castle");
      return;
    }
    await climbTransition(bot, { locNames: ["Staircase"], direction: "up", anchorTile: stairs, targetCheck: (t) => (t?.level ?? 0) === 1, radius: 5, label: "Ardougne Castle stairs" });
    return;
  }
  await ardTalk(bot, job, "King Lathas", UP_LATHAS, [], { gaps: 1 });
}

const upReady = (bot, job, p, F) => job.data.packed && bot.foodInPack() >= UP_MIN_FOOD
  && upKit(p, F).every((req) => (req.anyOf ?? [req.id]).some((id) => upHas(id) || ardWorn(id)));

async function upOutside(bot, job, p, F) {
  if (job.data.retreat) {
    Object.assign(job.data, { retreat: false, packed: false });
    if (questNoteFailure(bot, job.data, "retreat") >= 4)
      return "abort_not_ready";
  }
  if ((p === 0 && !F.started) || p >= 9) {
    job.stage = p === 0 ? "start_lathas" : "report_lathas";
    await upLathas(bot, job);
    return "in_progress";
  }
  if (!upReady(bot, job, p, F)) {
    if (upInWest(localTile())) {
      await upCrossWall(bot, job, false);
      return "in_progress";
    }
    return await upPack(bot, job, p, F);
  }
  await upEnter(bot, job);
  return "in_progress";
}

const UP_SECOND = ["cells", "mudcell", "mud", "south", "isle1", "isle2", "mid", "isle3", "isle4", "lake", "rail", "cage"];
const upInPass = (t = localTile()) => upZone(t) !== "world";

export const UNDERGROUND_PASS_QUEST = {
  aioId: "upass",
  name: UP_NAME,
  side: "west",
  isCommitted: (t) => !!t && upInPass(t),
  leaveAfterwards: true, // no way in or out but scripted crossings

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("upass");
    if (isQuestComplete(status))
      return "complete";
    const zone = upZone(localTile(), 4);
    if (zone === null) { // on a ledge or a bridge: the script moves us on
      await Execution.delayTicks(3);
      return "in_progress";
    }
    if (await sustainQuestHp(bot, 0.6))
      return "in_progress";
    const F = upJournal(job, status !== "not_started");
    if (F.p === null && !job.data.progress && (job.journalTimeouts ?? 0) < 3) {
      job.stage = "read_journal";
      job.journalDirty = true;
      await Execution.delayTicks(3);
      return "in_progress";
    }
    const p = Math.max(F.p ?? 0, job.data.progress ?? 0);
    job.data.progress = p;

    if (questMainModal() !== -1)
      questCloseWindow(bot);
    if (ChatDialog.canContinue()) {
      await ardReadDialog(bot, job, [], { label: UP_NAME });
      return "in_progress";
    }
    if (zone === "world")
      return await upOutside(bot, job, p, F);
    const robesOn = p >= 7 && p < 9 && upMissing(job, F).length === 0 && upRobed();
    if (zone !== "east" && !robesOn && await upArm(bot, job))
      return "in_progress";
    if (job.data.retreat || p >= 9) {
      await upLeave(bot, job);
      return "in_progress";
    }
    if (p <= 1) {
      if (await upGo(bot, job, "shelf"))
        questSetProgress(job, 2);
      return "in_progress";
    }
    if (UP_PLATFORMS.includes(zone) && p < 5) {
      questSetProgress(job, 5);
      return "in_progress";
    }
    if (p < 3 && UP_SECOND.includes(zone)) {
      questSetProgress(job, 3);
      return "in_progress";
    }
    if (p === 3 && zone === "cage") { // it opens with the unicorn's death
      questSetProgress(job, 4);
      return "in_progress";
    }
    if (p === 2)
      await upOrbs(bot, job);
    else if (p === 3)
      await upUnicorn(bot, job);
    else if (p <= 4)
      await upPaladins(bot, job);
    else if (p === 5) {
      const res = await upNilhoof(bot, job);
      if (res && ardSaid(res, /seek out the witch|find the witch kardia/i))
        questSetProgress(job, 6);
    } else if (p === 6)
      await upKardia(bot, job);
    else
      await upDoll(bot, job, F);
    return "in_progress";
  },

  async onFinish(bot, job) {
    job.data.progress = 9;
    for (let i = 0; i < 60 && upInPass(); i++) {
      if (ChatDialog.canContinue())
        await ardReadDialog(bot, job, [], { label: UP_NAME });
      await upLeave(bot, job);
    }
  }
};
