// src/quests/monkeymadness.js: Monkey Madness: 3 QP, 10,000 coins and three diamonds
// Stages, ids, tiles and rules from the 289 content (quest_mm, quest_grandtree's shipyard gate, area_gnome's gliders, maps m42_42 to
// m43_43, m42_142 to m43_143, m45_42, m37_154, m40_70, m41_70). Never run against a server.
import { ChatDialog, DirectNavigator, Equipment, Execution, Game, Locs, Npcs, Prayer, Reachability, Skills, Tile, Traversal, reader } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isWithinTile, localTile, planarDist, rethrowStop, walkNear } from "../core/abiHelpers.js";
import { COINS_ID } from "../data/items.js";
import { isQuestComplete } from "../data/quests.js";
import { erTeleportOut } from "./eadgar.js";
import { hmDialog, hmPicker } from "./hauntedmine.js";
import { PROTECT_MELEE, PROTECT_MISSILES, findQuestItem, findQuestLoc, questCloseWindow, questFightAndLoot, questFitForFight, questLootGroundItems, questMainModal, questNoteFailure, questPrepCombatAtBank, questPressButton, questProtect, questSetProgress, questTravel, sustainQuestHp, questWalkedTo } from "./helpers.js";
import { cornerOf, gapTo, pickBowKit, wearBowKit } from "./safespot.js";
import { ARROWS, BOWS } from "./safespotData.js";
import { walkRouteLeg } from "./trollromance.js";
import { walkLimitMs } from "../services/navigation/longWalks.js";

const MKY_SEAL = 4004;
const MKY_ORDERS = 4005;
const MKY_DENTURES = 4006;
const MKY_BAR = 4007;
const MKY_MOULD = 4020;
const MKY_AMULET = 4021;
const MKY_UNSTRUNG = 4022;
const MKY_TALISMAN = 4023;
const MKY_GREEGREE = 4031; // the Karamjan monkey's: the only one Garkor, Kruk and the zoo accept
const MKY_MONKEY = 4033;
const MKY_SIGIL = 4035;
const MKY_BONES = 3183;
const MKY_GOLD_BAR = 2357;
const MKY_WOOL = 1759;
const MKY_BANANA = 1963;
const MKY_ANTIPOISON = [2446, 175, 177, 179];
const MKY_PRAYER_POTS = [143, 141, 139, 2434]; // the part-drunk ones first
const MKY_KEEP = [MKY_DENTURES, MKY_BAR, MKY_MOULD, MKY_AMULET, MKY_UNSTRUNG, MKY_TALISMAN, MKY_GREEGREE, MKY_MONKEY, MKY_SIGIL, MKY_BONES, MKY_GOLD_BAR, MKY_WOOL, MKY_BANANA, ...MKY_ANTIPOISON, ...MKY_PRAYER_POTS, COINS_ID];

const mkyAt = (x, z, level = 0) => new Tile(x, z, level);
const MKY_NARNODE = mkyAt(2466, 3497);
const MKY_DAERO = mkyAt(2484, 3486, 1);
const MKY_PILOT = mkyAt(2464, 3501, 3);
const MKY_GANDIUS = mkyAt(2971, 2969);
const MKY_GATE_WEST = mkyAt(2944, 3041);
const MKY_GATE_EAST = mkyAt(2946, 3041);
const MKY_CARANOCK = mkyAt(2956, 3024);
const MKY_DOCK = mkyAt(2802, 2707);
const MKY_CRASH_WAYDAR = mkyAt(2897, 2726);
const MKY_CRASH_LUMDO = mkyAt(2891, 2723);
const MKY_RAVINE_INSIDE = mkyAt(2721, 2768);
const MKY_CELL_DOOR = mkyAt(2771, 2795);
const MKY_WAREHOUSE = mkyAt(2764, 2763);
const MKY_GARKOR = mkyAt(2805, 2762);
const MKY_BRIDGE = mkyAt(2803, 2735);
const MKY_CHILD = mkyAt(2743, 2794);
const MKY_GUARD_OUT = mkyAt(2802, 2756);
const MKY_THRONE_STAND = mkyAt(2802, 2762);
const MKY_LADDER_WEST = mkyAt(2713, 2768);
const MKY_KRUK = mkyAt(2726, 2764);
const MKY_DUNGEON_TOP = mkyAt(2764, 2703);
const MKY_MINDER = mkyAt(2607, 3277);
const MKY_GLIDER_WINDOW = 802;
const MKY_GLIDER_KARAMJA = 824;
const MKY_GLIDER_HOME = 825;
const MKY_PUZZLE_WINDOW = 11126;
const MKY_MELEE_GUARDS = ["Skeleton", "Monkey Zombie", "Monkey Guard"];

// ---- Ways ------------------------------------------------------------------------------------------
const mkyLegs = (rows) => rows.map(([x, z]) => mkyAt(x, z));
// From the dungeon ladder to Zooknock, round every spike that can be walked round (three cannot).
const MKY_DUNGEON = mkyLegs([
  [2763, 9102], [2777, 9101], [2783, 9107], [2769, 9110], [2768, 9121], [2782, 9119], [2796, 9118], [2799, 9106], [2808, 9099], [2810, 9111], [2807, 9125],
  [2795, 9129], [2781, 9129], [2767, 9132], [2753, 9132], [2739, 9136], [2725, 9137], [2716, 9133], [2731, 9129], [2737, 9124], [2723, 9119], [2709, 9118],
  [2710, 9113], [2724, 9108], [2738, 9105], [2741, 9098], [2728, 9096], [2711, 9094], [2697, 9095], [2693, 9105], [2693, 9113], [2695, 9123], [2696, 9137], [2707, 9145],
  [2721, 9147], [2735, 9146], [2748, 9143], [2762, 9143], [2776, 9142], [2790, 9141], [2804, 9141], [2804, 9143]
]);
const MKY_TO_RAVINE = mkyLegs([[2802, 2707], [2786, 2712], [2770, 2715], [2754, 2717], [2739, 2720], [2733, 2727], [2731, 2735], [2726, 2743], [2724, 2751], [2723, 2759], [2721, 2764]]);
// Paths through the village that keep out of the posted archers' sight or in the long grass, where they cannot shoot.
// Garkor is reached from the north, round the king's house. South of it stand two elder guards, whose blow always ends in the
// jail, and Dugopul looks over from the graveyard: he calls guards who jail us too. The bridge lies behind him, see mkySneak.
const MKY_VILLAGE = [
  [[2771, 2796], [2768, 2799], [2763, 2798], [2759, 2803], [2754, 2803], [2749, 2803], [2749, 2798], [2752, 2793], [2747, 2790], [2744, 2785], [2739, 2782], [2736, 2778],
    [2736, 2773], [2738, 2768], [2743, 2763], [2746, 2759], [2751, 2759], [2756, 2760], [2761, 2762], [2764, 2763], [2774, 2763], [2784, 2761], [2788, 2764], [2793, 2767], [2799, 2769], [2805, 2768], [2806, 2764], [2805, 2762]],
  [[2749, 2803], [2746, 2801], [2746, 2797], [2743, 2794]],
  [[2759, 2803], [2763, 2804], [2772, 2805], [2777, 2803], [2781, 2798], [2783, 2793], [2784, 2788], [2789, 2786], [2794, 2784], [2799, 2783]],
  [[2784, 2788], [2783, 2782], [2780, 2776], [2776, 2770], [2774, 2763]], // away from the ravine: only its archers knock us out
  [[2736, 2773], [2729, 2775], [2723, 2774], [2721, 2768]],
  [[2723, 2774], [2714, 2775], [2707, 2770], [2700, 2763], [2697, 2755], [2696, 2748], [2704, 2745], [2711, 2746], [2712, 2754], [2713, 2768]]
];
const mkyKey = (x, z) => `${x},${z}`;
const MKY_NODES = new Map(MKY_VILLAGE.flat().map(([x, z]) => [mkyKey(x, z), { tile: mkyAt(x, z), next: new Set() }]));
for (const line of MKY_VILLAGE) {
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [mkyKey(...line[i - 1]), mkyKey(...line[i])];
    MKY_NODES.get(a).next.add(b);
    MKY_NODES.get(b).next.add(a);
  }
}

const mkyIn = (t, x0, x1, z0, z1) => t.x >= x0 && t.x <= x1 && t.z >= z0 && t.z <= z1;

// On the ground of the atoll: the village, the ravine with the beach ("south"), and Kruk's side behind the ravine. The ravine runs
// aslant to the beach. tests/r60-monkey-madness-paths.mjs holds all these borders against the server's map.
function mkySide({ x, z }) {
  if (z <= 2727)
    return z >= 2723 && x >= 2749 && x <= 2765 ? "kruk" : "south";
  const straight = z >= 2747;
  if (z > 2769 || x < (straight ? 2717 : z - 28))
    return "village";
  if (x < (straight ? 2726 : 5473 - z))
    return z <= 2765 ? "south" : "village";
  return x <= (straight ? 2733 : z >= 2741 ? 5483 - z : 2763) ? "kruk" : "village";
}

function mkyZone(t = localTile()) {
  if (!t)
    return "world";
  if (mkyIn(t, 2368, 2431, 9856, 9919) || mkyIn(t, 2560, 2687, 4480, 4543))
    return "hangar";
  if (mkyIn(t, 2560, 2687, 4544, 4607))
    return "cutscene";
  if (mkyIn(t, 2880, 2943, 2688, 2751))
    return "crash";
  if (mkyIn(t, 2688, 2751, 9152, 9215))
    return "arena";
  if (mkyIn(t, 2688, 2815, 9088, 9151))
    return "dungeon";
  if (mkyIn(t, 2752, 2815, 9152, 9215))
    return t.x >= 2777 && t.z >= 9186 ? "crypt" : "cavern";
  if (!mkyIn(t, 2688, 2815, 2688, 2815))
    return "world";
  if ((t.level ?? 0) > 0)
    return mkyIn(t, 2802, 2804, 2727, 2734) ? "bridge" : mkyIn(t, 2708, 2733, 2762, 2770) ? "watchtower" : "upstairs";
  if (mkyIn(t, 2770, 2776, 2793, 2795))
    return "cell";
  if (mkyIn(t, 2800, 2804, 2759, 2766))
    return "palace";
  return mkySide(t);
}

// Behind the shipyard's fence, which is no square: [x from, x to, z from, z to]. The jungle comes up to it on the west and south.
const MKY_YARD = [[2949, 3010, 3060, 3066], [2948, 3010, 3059, 3059], [2947, 3010, 3054, 3058], [2948, 3010, 3052, 3053], [2947, 3010, 3048, 3051],
  [2945, 3010, 3034, 3047], [2946, 3010, 3029, 3033], [2947, 3010, 3023, 3028], [2950, 3010, 3022, 3022], [2950, 2966, 3021, 3021], [2950, 2963, 3020, 3020], [2950, 2961, 3018, 3019], [2955, 2959, 3015, 3017]];
const mkyInYard = (t) => (t.level ?? 0) === 0 && MKY_YARD.some((r) => mkyIn(t, ...r));

const mkyInWarehouse = (t) => (t.level ?? 0) === 0 && mkyIn(t, 2760, 2770, 2764, 2772);
// The server takes this tile outside the bars for one of the cage's, and its minder brings nobody in from there.
const MKY_CAGE_CORNER = mkyAt(2606, 3276);
const mkyAtCorner = (t) => t.x === MKY_CAGE_CORNER.x && t.z === MKY_CAGE_CORNER.z;
const mkyInCage = (t) => !mkyAtCorner(t) && (mkyIn(t, 2598, 2600, 3274, 3278) || mkyIn(t, 2600, 2604, 3276, 3282) || mkyIn(t, 2605, 2606, 3276, 3281));
const mkyAway = (zone) => zone !== "world";
const mkyOnAtoll = (zone) => !["world", "hangar", "crash", "cutscene"].includes(zone);
const mkyHas = (id) => invCountById(id) > 0;
const mkyWorn = (id) => Equipment.items().some((i) => i?.id === id);
const mkyHeld = (id) => mkyHas(id) || mkyWorn(id);
const mkyOwns = (bot, id) => mkyHeld(id) || (bot.cachedBankOnly.get(id) ?? 0) > 0;
const mkyDisguised = () => mkyWorn(MKY_GREEGREE);

// ---- Journal ---------------------------------------------------------------------------------------
// Chapters: 1 to the island, 2 the disguise, 3 the king and the plan, 4 the demon is dead. The rest are facts, not stages.
function mkyFacts(job) {
  const raw = String(job.journalText ?? "").toLowerCase().replace(/[|\s]+/g, " ");
  const text = raw.replace(/@\w{3}@/g, "").replace(/\s+/g, " ");
  const has = (re) => re.test(text);
  const got = job.data.given ?? {}; // handed over since the journal was last read
  const chapter = has(/managed to slay/) ? 4 : has(/chapter 3/) ? 3 : has(/chapter 2/) ? 2 : 1;
  return {
    chapter: Math.max(chapter, job.data.progress ?? 1),
    seenCaranock: has(/caranock said that/),
    ordered: has(/handwritten orders/),
    gaveOrders: has(/taken the orders to daero/),
    hangar: has(/underground military glider/),
    reinit: has(/completed reinitialisation/),
    landed: has(/landed our glider/),
    lumdo: has(/lumdo said/) || !!job.data.lumdo, // the journal window shows 49 lines, and his are often beyond them
    garkor: has(/found sergeant ga/) && !job.data.garkorAgain || !!job.data.garkor,
    collecting: has(/collecting items for/),
    amuletMade: has(/monkey amulet i needed/),
    given: {
      bar: (!job.data.recollecting && /@str@ ?- a gold bar/.test(raw)) || !!got[MKY_GOLD_BAR],
      mould: (!job.data.recollecting && /@str@ ?- a monkey amulet mould/.test(raw)) || !!got[MKY_MOULD],
      dentures: (!job.data.recollecting && /@str@ ?- something to do/.test(raw)) || !!got[MKY_DENTURES],
      talisman: (!job.data.recollecting && /@str@ ?- an authentic/.test(raw)) || !!got[MKY_TALISMAN],
      bones: (!job.data.recollecting && /@str@ ?- some kind of/.test(raw)) || !!got[MKY_BONES]
    },
    alliance: has(/wants me to seek audience/) || !!job.data.alliance,
    mission: has(/asked to rescue one/) || !!job.data.mission,
    rescued: has(/i have rescued one/) || !!job.data.rescued,
    sigil: has(/given me a sigil/) || !!job.data.sigil
  };
}

// ---- Dialogue --------------------------------------------------------------------------------------
const MKY_LINES = [
  /^yes\b/i, /leave\.\.\./i, /^who is it/i, /return to previous/i, /lost my copy/i, /return to your kingdom/i, /back to your kingdom/i, /cannot convince/i,
  /lost the monkey amulet/i, /make another monkey/i, /lost the sigil/i, /what should i do now/i, /monkey's uncle/i, /how many bananas/i, /lost that toy/i, /can i borrow it/i, /i promise/i,
  /^i'll be back later/i, /what do we need for the monkey (?:talisman|amulet)/i
];
const MKY_ONCE = [/talk about the journey/i, /talk about the 10th/i, /talk about caranock/i];

async function mkyRead(bot, job, label, lines = MKY_LINES) {
  const said = await hmDialog(bot, hmPicker(lines, MKY_ONCE), label);
  job.journalDirty = true;
  return said;
}

async function mkyTalk(bot, job, id, stand, label, lines = MKY_LINES) {
  const npc = Npcs.query().where((n) => n?.id === id).withinOf(stand, 12).nearest();
  if (!npc || !isWithinTile(stand, 8)) {
    await walkNear(stand, 2, false);
    return null;
  }
  bot.status = `Monkey Madness: talking to ${label}`;
  if (!await interactAny(npc, ["Talk-to"]) || !await Execution.delayUntil(() => ChatDialog.isOpen(), 8000)) {
    questNoteFailure(bot, job.data, `talk_${label}`, `Monkey Madness: ${label}`);
    return null;
  }
  return await mkyRead(bot, job, label, lines);
}

async function mkyGive(bot, job, itemId, npcId, label) {
  const npc = Npcs.query().where((n) => n?.id === npcId).within(12).nearest();
  if (!npc)
    return false;
  bot.status = `Monkey Madness: giving an item to ${label}`;
  await findQuestItem(itemId)?.useOn(npc);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 7000);
  const said = await mkyRead(bot, job, label);
  return !mkyHas(itemId) || /already given/i.test(said);
}

// ---- Small actions ----------------------------------------------------------------------------------
async function mkyLoc(bot, job, ids, tile, op, stand, label, done, itemId = null) {
  if (done())
    return true;
  if (!isWithinTile(stand, 1) || (localTile()?.level ?? 0) !== (stand.level ?? 0)) {
    await walkNear(stand, 1, false);
    if (!questWalkedTo(bot, job.data, stand, 2, label))
      return false;
  }
  const loc = findQuestLoc({ ids, tile, tolerance: 2 });
  bot.status = `Monkey Madness: ${label}`;
  if (loc && itemId !== null)
    await findQuestItem(itemId)?.useOn(loc);
  else if (loc)
    await interactAny(loc, [op]);
  await Execution.delayUntil(() => done() || ChatDialog.isOpen(), 5000);
  if (ChatDialog.isOpen())
    await mkyRead(bot, job, label);
  if (loc && await Execution.delayUntil(done, 6000))
    return true;
  questNoteFailure(bot, job.data, label, `Monkey Madness: ${label}`);
  return false;
}

async function mkyRoom(bot, slots) {
  while (invFree() < slots && bot.heldFood()) {
    await bot.heldFood().interact("Eat");
    await Execution.delayTicks(3);
  }
  return invFree() >= slots;
}

async function mkyWear(id) {
  if (mkyWorn(id))
    return true;
  const item = findQuestItem(id);
  if (!item)
    return false;
  await interactAny(item, ["Wear", "Hold"]);
  if (await Execution.delayUntil(() => mkyWorn(id), 3000))
    return true;
  await Execution.delayTicks(4); // the greegree is refused for ten ticks after a fight
  return false;
}

async function mkyDisguise(on) {
  if (on)
    return (!mkyHeld(MKY_AMULET) || await mkyWear(MKY_AMULET)) && await mkyWear(MKY_GREEGREE);
  if (mkyDisguised() && invFree() > 0) {
    await Equipment.unequip("Monkey greegree");
    await Execution.delayUntil(() => !mkyDisguised(), 3000);
  }
  return !mkyDisguised();
}

// Poison ticks on through food, so one sip as soon as it shows. The client says it only in the chat box, so a dose is
// also taken before the dungeon, whose spikes are poisoned: that makes us immune for the walk.
async function mkySip(bot, job) {
  const dose = MKY_ANTIPOISON.map((id) => findQuestItem(id)).find(Boolean);
  if (!dose || Date.now() - (job.data.sippedAt ?? 0) < 90000)
    return false;
  bot.status = "Monkey Madness: drinking antipoison";
  await interactAny(dose, ["Drink"]);
  job.data.sippedAt = Date.now();
  await Execution.delayTicks(3);
  return true;
}

async function mkyGuard(zone) {
  if (mkyDisguised())
    return;
  const near = (radius, ...names) => !!Npcs.query().name(...names).action("Attack").within(radius).nearest();
  // The five temple guards (167) hit much harder than the archers around them.
  if (zone === "village" && mkyIn(localTile(), 2786, 2815, 2774, 2795))
    await questProtect(PROTECT_MELEE);
  else if (["south", "village", "kruk"].includes(zone) && near(15, "Monkey Archer"))
    await questProtect(PROTECT_MISSILES);
  else if (zone === "dungeon")
    await questProtect(PROTECT_MELEE);
  else if (["cavern", "crypt", "village"].includes(zone) && near(10, ...MKY_MELEE_GUARDS))
    await questProtect(PROTECT_MELEE);
}

// Skeletons (142) follow for sixteen tiles and hit through rune; their blows count for nothing under the prayer, which
// lasts about 215 ticks on 43 points. So it goes on again with a dose as soon as it runs low.
async function mkyDrinkPrayer(bot, below = 9) {
  if (Skills.level("prayer") < 43 || Prayer.points() >= below)
    return false;
  const pot = MKY_PRAYER_POTS.map((id) => findQuestItem(id)).find(Boolean);
  if (!pot)
    return false;
  bot.status = "Monkey Madness: drinking a prayer potion";
  await interactAny(pot, ["Drink"]);
  await Execution.delayTicks(2);
  return true;
}

const MKY_TRAPS = [4882, 4883, 4886];
const mkyOnTrap = () => {
  const here = localTile();
  return !!here && Locs.query().where((l) => MKY_TRAPS.includes(l.id) && l.tile().x === here.x && l.tile().z === here.z).within(1).exists();
};

// The way to `goal` by our own map, with a trap counted as fourteen steps: the client takes the shortest line, spikes and all.
function mkyTrapPath(goal, reach) {
  const traps = new Set(Locs.query().where((l) => MKY_TRAPS.includes(l.id)).within(40).results().map((l) => mkyKey(l.tile().x, l.tile().z)));
  const here = localTile();
  const cost = new Map([[mkyKey(here.x, here.z), 0]]);
  const from = new Map();
  const rings = [[here]]; // buckets by cost
  for (let c = 0; c < rings.length && c < 400; c++) {
    for (const at of rings[c] ?? []) {
      const key = mkyKey(at.x, at.z);
      if (cost.get(key) !== c)
        continue;
      if (isWithinTile(goal, 60) && Math.max(Math.abs(at.x - goal.x), Math.abs(at.z - goal.z)) <= reach && !traps.has(key)) {
        const path = [];
        for (let t = at; t; t = from.get(mkyKey(t.x, t.z)))
          path.unshift(t);
        return { path, traps };
      }
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const next = mkyAt(at.x + dx, at.z + dz);
        const nextKey = mkyKey(next.x, next.z);
        const total = c + (traps.has(nextKey) ? 14 : 1);
        if (total >= (cost.get(nextKey) ?? Infinity) || !Reachability.canStep(at, next))
          continue;
        cost.set(nextKey, total);
        from.set(nextKey, at);
        (rings[total] ??= []).push(next);
      }
    }
  }
  return null;
}

// Walks to `goal` leg by leg; a leg ends before a trap could lie in the box the client may cut through. True once there.
async function mkyTrapWalk(goal, reach) {
  for (let leg = 0; leg < 40; leg++) {
    if (isWithinTile(goal, reach))
      return true;
    const found = mkyZone() === "dungeon" ? mkyTrapPath(goal, reach) : null;
    if (!found || found.path.length < 2)
      return await DirectNavigator.walkTo(goal, reach, 6000);
    const { path, traps } = found;
    const onPath = new Set(path.map((t) => mkyKey(t.x, t.z)));
    let end = 1;
    let [x0, x1, z0, z1] = [path[0].x, path[0].x, path[0].z, path[0].z];
    for (let i = 1; i < path.length && i <= 16; i++) {
      [x0, x1, z0, z1] = [Math.min(x0, path[i].x), Math.max(x1, path[i].x), Math.min(z0, path[i].z), Math.max(z1, path[i].z)];
      let clear = true;
      for (let x = x0; x <= x1 && clear; x++)
        for (let z = z0; z <= z1 && clear; z++)
          clear = !traps.has(mkyKey(x, z)) || onPath.has(mkyKey(x, z));
      if (!clear)
        break;
      if (!traps.has(mkyKey(path[i].x, path[i].z)))
        end = i;
    }
    while (end < path.length - 1 && traps.has(mkyKey(path[end].x, path[end].z)))
      end++;
    const dest = path[end];
    await DirectNavigator.walk(dest);
    // The next click goes out just before we arrive, so that we keep running.
    if (!await Execution.delayUntil(() => isWithinTile(dest, end > 3 ? 1 : 0) || mkyZone() !== "dungeon", 600 * (end + 3)))
      await Execution.delayTicks(1);
    if (Skills.hpFraction() < 0.45)
      return false; // the caller eats
  }
  return isWithinTile(goal, reach);
}

// The stretch of `route` we are on: the first of its tiles that is reached on foot. The tunnels lie side by side, and the nearest
// one as the crow flies may be 270 steps away.
function mkyRouteIndex(here, route) {
  const nodes = new Map(route.map((t, i) => [mkyKey(t.x, t.z), i]));
  const seen = new Set([mkyKey(here.x, here.z)]);
  const queue = [here];
  for (const at of queue) {
    if (nodes.has(mkyKey(at.x, at.z)))
      return nodes.get(mkyKey(at.x, at.z));
    if (queue.length > 1500)
      break;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const next = mkyAt(at.x + dx, at.z + dz);
      if (!seen.has(mkyKey(next.x, next.z)) && Reachability.canStep(at, next)) {
        seen.add(mkyKey(next.x, next.z));
        queue.push(next);
      }
    }
  }
  return route.reduce((best, t, i) => (planarDist(here, t) < planarDist(here, route[best]) ? i : best), 0);
}

// To Zooknock, or back to the ladder, without a stop: rocks fall every 20 to 30 ticks, so time is what costs health here.
async function mkyTunnel(bot, job, label, back = false) {
  const route = back ? [...MKY_DUNGEON].reverse() : MKY_DUNGEON;
  const here = localTile();
  // The way back is as hard as the way in, and it is made on what is left. A teleport from here saves it when that is little.
  if (back && !mkyHas(MKY_MONKEY) && planarDist(here, MKY_DUNGEON[0]) > 25 && (mkyDoses() < 4 || mkyMeals(bot) < 8) && await erTeleportOut(bot, MKY_NARNODE)) {
    bot.log("Monkey Madness: supplies run low - teleporting out of the dungeon");
    job.data.retreat = true;
    return false;
  }
  const near = mkyRouteIndex(here, route);
  bot.status = `walking to ${label}`;
  for (let i = near === route.length - 1 || planarDist(here, route[near]) > 14 ? near : near + 1; i < route.length; i++) {
    if (!mkyOnTrap()) { // spikes and spring traps strike every tick: whoever stops there to eat dies of it
      if (Skills.hpFraction() < 0.55 && bot.heldFood())
        await sustainQuestHp(bot, 0.55);
      await mkyDrinkPrayer(bot);
    }
    // Before half way the ladder is nearer than Zooknock, and what is left has to last for the way out as well.
    if (!back && i < route.length / 2 && ((mkyMeals(bot) < 6 && mkyFoodAtHome(bot, job)) || (mkyDoses() < 4 && mkyDosesAtHome(bot, job)))) {
      bot.log(`Monkey Madness: turning back in the dungeon with ${mkyMeals(bot)} food and ${mkyDoses()} prayer doses left`);
      Object.assign(job.data, { retreat: true, wentUnseen: true });
      return false;
    }
    await mkyGuard("dungeon");
    bot.status = `walking to ${label}`;
    if (!await mkyTrapWalk(route[i], i === route.length - 1 ? 1 : 3) || mkyZone() !== "dungeon" || bot.hasUrgentQmInterrupt())
      return false;
    bot.noteObservedProgress(`tunnel:${back}:${i}`);
  }
  return isWithinTile(route.at(-1), 2);
}

// Three of the temple guards stand around the trapdoor, two tiles wide each, and nobody walks through them. They stay
// within two tiles of their posts but come for us, so the gap moves: a new way is searched every tick, and while there is
// none we walk up and down in front of them to draw them off.
const MKY_TEMPLE_ENTRY = mkyAt(2799, 2783);
const MKY_TRAPDOOR_STAND = mkyAt(2806, 2785); // it only opens and lets us down from the west
const MKY_TEMPLE_BAITS = [mkyAt(2801, 2780), mkyAt(2801, 2791)];
const mkyInTemple = (t) => (t.level ?? 0) === 0 && mkyIn(t, 2800, 2807, 2778, 2793);
const mkyTempleOpen = (x, z) => mkyIn({ x, z }, 2797, 2808, 2778, 2793)
  && !(x === 2807 && z === 2785 && !findQuestLoc({ ids: [4879], tile: mkyAt(2807, 2785) })); // the trapdoor, once open

// The tiles to walk from `here` to the first one that `done` accepts, or null.
function mkyTemplePath(here, guards, done) {
  const free = (x, z) => mkyTempleOpen(x, z) && !guards.some((g) => x >= g.x && x <= g.x + 1 && z >= g.z && z <= g.z + 1);
  const from = new Map([[mkyKey(here.x, here.z), null]]);
  const queue = [here];
  for (const at of queue) {
    if (done(at)) {
      const path = [];
      for (let t = at; t !== here; t = from.get(mkyKey(t.x, t.z)))
        path.unshift(t);
      return path;
    }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const [x, z] = [at.x + dx, at.z + dz];
      if (from.has(mkyKey(x, z)) || !free(x, z) || (dx && dz && !(free(at.x + dx, at.z) && free(at.x, at.z + dz)))
        || !Reachability.canStep(at, mkyAt(x, z))) // walls, posts and the ladder: the client's own map knows them
        continue;
      from.set(mkyKey(x, z), at);
      queue.push(mkyAt(x, z));
    }
  }
  return null;
}

// Over the upper floor: the ladder in the little room in the east comes down on the very tile west of the trapdoor. The
// temple's own stairs only lead to a closed gallery; the way round starts at the ladder just south of the temple.
const MKY_LOFT_LADDER = mkyAt(2793, 2773); // it is climbed from the west
async function mkyTempleLoft(bot) {
  const up = () => (localTile()?.level ?? 0) === 1;
  bot.status = "Monkey Madness: over the temple's upper floor";
  if (!up()) {
    if (mkyInTemple(localTile()) && !await mkyTempleCross(bot, true))
      return false;
    await mkyGuard("village");
    if (!isWithinTile(MKY_LOFT_LADDER, 0) && !await DirectNavigator.walkTo(MKY_LOFT_LADDER, 0, 15000))
      return false;
    const foot = findQuestLoc({ ids: [4772], tile: mkyAt(2794, 2773), tolerance: 0 });
    if (!foot || !await interactAny(foot, ["Climb-up"]) || !await Execution.delayUntil(up, 5000))
      return false;
    await Execution.delayTicks(1);
  }
  await mkyGuard("village");
  await DirectNavigator.walkTo(mkyAt(2806, 2785, 1), 0, 25000);
  if (!up() || !isWithinTile(mkyAt(2806, 2785, 1), 0))
    return false;
  const ladder = findQuestLoc({ ids: [4778], tile: mkyAt(2805, 2785, 1), tolerance: 0 });
  if (ladder)
    await interactAny(ladder, ["Climb-down"]);
  return await Execution.delayUntil(() => !up() && isWithinTile(MKY_TRAPDOOR_STAND, 0), 5000);
}

// The same way back, from the tile west of the trapdoor. True once outside.
async function mkyTempleLoftOut(bot) {
  const up = () => (localTile()?.level ?? 0) === 1;
  bot.status = "Monkey Madness: out over the temple's upper floor";
  if (!up()) {
    const ladder = findQuestLoc({ ids: [4772], tile: mkyAt(2805, 2785), tolerance: 0 });
    if (!ladder || !await interactAny(ladder, ["Climb-up"]) || !await Execution.delayUntil(up, 4000))
      return false;
    await Execution.delayTicks(1);
  }
  const top = mkyAt(2793, 2773, 1);
  if (!await DirectNavigator.walkTo(top, 0, 25000))
    return false;
  const down = findQuestLoc({ ids: [4778], tile: mkyAt(2794, 2773, 1), tolerance: 0 });
  return !!down && await interactAny(down, ["Climb-down"]) && await Execution.delayUntil(() => !up(), 5000);
}

async function mkyTempleCross(bot, out = false) {
  const done = out ? (t) => t.x <= 2799 : (t) => t.x === MKY_TRAPDOOR_STAND.x && t.z === MKY_TRAPDOOR_STAND.z;
  let bait = 0;
  let shut = 0;
  if (Game.autoRetaliateOn()) // every blow would turn us round to hit back, and we never get a step further
    Game.setAutoRetaliate(false);
  for (let tick = 0; tick < 60; tick++) {
    const here = localTile();
    if (done(here))
      return true;
    if (mkyZone() !== "village" || bot.hasUrgentQmInterrupt())
      return false;
    await mkyGuard("village");
    await mkyDrinkPrayer(bot);
    if (Skills.hpFraction() < 0.55)
      await sustainQuestHp(bot, 0.55);
    bot.status = `Monkey Madness: ${out ? "out of" : "into"} the temple, past its guards`;
    const path = mkyTemplePath(here, Npcs.query().where((n) => n.id === 1460).within(12).results().map((n) => cornerOf(n)), done);
    if (path)
      await DirectNavigator.walk(path[Math.min(1, path.length - 1)]);
    else if (!out && ++shut >= 12)
      return await mkyTempleLoft(bot); // they stand on the last tile and can stay there for minutes
    else if (out && isWithinTile(MKY_TRAPDOOR_STAND, 0) && ++shut >= 4) {
      if (await mkyTempleLoftOut(bot))
        return true;
      shut = 0;
    }
    else {
      if (isWithinTile(MKY_TEMPLE_BAITS[bait], 1))
        bait = 1 - bait;
      await DirectNavigator.walk(MKY_TEMPLE_BAITS[bait]);
    }
    await Execution.delayTicks(1);
  }
  return false;
}

// One leg through the village towards `dest`, node by node. True once there.
async function mkyWalkVillage(bot, dest, label) {
  // The rope comes up beside the sleeping guard, who wakes and calls the others at once: straight to the door and on, without a stop.
  if (mkyInWarehouse(localTile())) {
    const door = findQuestLoc({ ids: [4710], tile: mkyAt(2764, 2764), tolerance: 0 });
    if (door && await interactAny(door, ["Open"]))
      await Execution.delayUntil(() => !mkyInWarehouse(localTile()), 5000);
    else
      await Traversal.walkResilient(mkyAt(2764, 2764), { radius: 0, attempts: 1, timeoutMs: 6000 });
    if (mkyInWarehouse(localTile()) || mkyZone() !== "village")
      return false;
  }
  if (isWithinTile(dest, 1))
    return true;
  if (mkyInTemple(localTile())) {
    await mkyTempleCross(bot, true);
    return false;
  }
  const here = localTile();
  const toBridge = planarDist(dest, MKY_BRIDGE) === 0;
  if (toBridge && mkyNearGraves(here) && mkyZone() === "village")
    return await mkySneak(bot);
  const nodes = [...MKY_NODES];
  const nearest = (t) => nodes.reduce((best, n) => (planarDist(t, n[1].tile) < planarDist(t, best[1].tile) ? n : best))[0];
  const start = nearest(here);
  const goal = toBridge ? mkyKey(2784, 2761) : nearest(dest);
  bot.status = `Monkey Madness: sneaking to ${label}`;
  const go = async (tile, radius) => {
    await Traversal.walkResilient(tile, { radius, attempts: 1, timeoutMs: 9000 });
    return isWithinTile(tile, radius);
  };
  // Beside two nodes at once the other one may count as the nearest: whoever stands at the last one goes on from there.
  const last = MKY_NODES.get(goal).tile;
  if (toBridge && start === goal)
    return await go(last, 0) && false;
  if (start === goal || isWithinTile(last, 1))
    return await go(dest, 1);
  if (planarDist(here, MKY_NODES.get(start).tile) > 3)
    return await go(MKY_NODES.get(start).tile, 1) && false;
  const from = new Map([[goal, null]]);
  const queue = [goal];
  for (const at of queue) {
    for (const n of MKY_NODES.get(at).next) {
      if (!from.has(n)) {
        from.set(n, at);
        queue.push(n);
      }
    }
  }
  // On without a stop: every pause beside the ravine is another volley, and one arrow in twenty ends in the jail.
  for (let step = from.get(start); step; step = from.get(step)) {
    await mkyGuard("village");
    await mkyDrinkPrayer(bot);
    if (Skills.hpFraction() < 0.55 && !await sustainQuestHp(bot, 0.55) && Skills.hpFraction() < 0.5 && bot.heldFood())
      break; // out of food there is nothing to wait for
    bot.status = `Monkey Madness: sneaking to ${label}`;
    if (!await DirectNavigator.walkTo(MKY_NODES.get(step).tile, step === goal ? 1 : 2, 6000) || mkyZone() !== "village")
      break;
  }
  return isWithinTile(dest, 1);
}

// Dugopul roams the graveyard between the village and the bridge. He sees ten tiles far, and eleven ticks after the first look his
// guards are there. He can seldom be passed unseen, but late: we go as far as we can out of his sight, to the tile from which the
// rest is shortest, wait there a little for him to stand better, and run. Planned anew every tick, because he moves. A step in his
// sight counts as much as twelve out of it: from Garkor back round the king's house, if need be.
const MKY_ELDERS = [[2798, 2760], [2801, 2757]]; // the south-west corners of the elder guards, two tiles wide
const mkyByElder = (t) => MKY_ELDERS.some(([x, z]) => mkyIn(t, x - 1, x + 2, z - 1, z + 2));
const mkyNearGraves = (t) => mkyIn(t, 2783, 2811, 2733, 2772);
const mkySees = (dugopul, t) => !!dugopul && planarDist(t, dugopul) <= 10 && Reachability.lineOfSight(dugopul, t);

// Every tile that can be reached from `start` over tiles that `open` accepts: its steps and the one before it.
function mkyFlood(start, open) {
  const seen = new Map([[mkyKey(start.x, start.z), { tile: start, steps: 0, from: null }]]);
  for (const at of seen.values()) { // a Map goes on with what is added on the way
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const next = mkyAt(at.tile.x + dx, at.tile.z + dz);
      const key = mkyKey(next.x, next.z);
      if (!seen.has(key) && mkyNearGraves(next) && !mkyByElder(next) && open(next) && Reachability.canStep(at.tile, next))
        seen.set(key, { tile: next, steps: at.steps + 1, from: at });
    }
  }
  return seen;
}

// The tiles to walk to the bridge, and how many of them lie open: hidden from Dugopul as far as that pays, or straight on once
// he `called`. The tile chosen before, `held`, keeps an edge, so that his every step does not turn us round.
function mkySneakPath(here, dugopul, called, held = null) {
  const rest = mkyFlood(MKY_BRIDGE, () => true);
  const left = (key) => rest.get(key)?.steps ?? Infinity;
  const hidden = mkyFlood(here, (t) => !called && !mkySees(dugopul, t));
  let [best, score] = [null, Infinity];
  for (const [key, at] of hidden) {
    const cost = left(key) * 12 + at.steps - (key === held ? 12 : 0);
    if (cost < score)
      [best, score] = [at, cost];
  }
  if (!best)
    return null;
  const path = [];
  for (let at = best; at.from; at = at.from)
    path.unshift(at.tile);
  const run = rest.get(mkyKey(best.tile.x, best.tile.z));
  for (let at = run.from; at; at = at.from)
    path.push(at.tile);
  return { path, open: run.steps, hold: mkyKey(best.tile.x, best.tile.z) };
}

// How far along the path to click. The client takes a way of its own there, so no tile of the box around it may be by an elder
// guard, nor in sight while we are hidden. For the sight alone two tiles are the least: that is what we run in a tick.
function mkyFarthest(here, path, dugopul, called) {
  const last = Math.min(7, path.length - 1);
  let [x0, x1, z0, z1] = [here.x, here.x, here.z, here.z];
  let end = 0;
  for (; end < last; end++) {
    const box = [];
    for (const t of path.slice(0, end + 2))
      [x0, x1, z0, z1] = [Math.min(x0, t.x), Math.max(x1, t.x), Math.min(z0, t.z), Math.max(z1, t.z)];
    for (let x = x0; x <= x1; x++)
      for (let z = z0; z <= z1; z++)
        box.push(mkyAt(x, z));
    if (box.some(mkyByElder) || (!called && end >= 1 && box.some((t) => mkySees(dugopul, t))))
      break;
  }
  return end;
}

// The guards appear within ten tiles and in sight of us. Up on the bridge that is always right beside us, down here seldom. So
// once he has called we only climb when they are there, or never came.
const MKY_CALLED = ["Duke", "Oipuis", "Uyoro", "Ouhai", "Uodai"];
const mkyMayClimb = (since) => since === null || Game.tick() - since > 13
  || Npcs.query().name(...MKY_CALLED).within(14).exists();

async function mkyClimbBridge() {
  const ladder = findQuestLoc({ ids: [4743], tile: mkyAt(2803, 2734), tolerance: 1 });
  if (!ladder || !await interactAny(ladder, ["Climb-up"]))
    return false;
  await Execution.delayUntil(() => mkyZone() !== "village", 5000);
  if (mkyZone() === "bridge")
    await mkyJumpOff();
  return true;
}

async function mkyJumpOff() {
  const plank = findQuestLoc({ ids: [4745], tile: mkyAt(2803, 2727, 2), tolerance: 1 });
  if (!plank || !await interactAny(plank, ["Jump off"]) || !await Execution.delayUntil(() => mkyZone() !== "bridge", 6000))
    await walkNear(mkyAt(2803, 2728, 2), 0, false);
}

// From the edge of the graveyard to the bridge and over it. True when it stands at its foot and could not climb.
async function mkySneak(bot) {
  let since = null; // the tick he first saw us
  let waited = 0;
  let rested = 0;
  let held = null;
  for (let tick = 0; tick < 100; tick++) {
    const here = localTile();
    if (mkyZone() !== "village" || !mkyNearGraves(here) || bot.hasUrgentQmInterrupt())
      return false;
    await mkyGuard("village");
    if (Skills.hpFraction() < 0.45)
      await sustainQuestHp(bot, 0.45);
    bot.status = "Monkey Madness: sneaking past the graveyard";
    const dugopul = Npcs.query().where((n) => n.id === 1429).within(25).nearest()?.tile();
    if (since === null && mkySees(dugopul, here))
      since = Game.tick();
    const called = since !== null;
    const foot = isWithinTile(MKY_BRIDGE, 1);
    if ((foot || planarDist(here, MKY_BRIDGE) <= 7 && called) && mkyMayClimb(since)) {
      bot.status = "Monkey Madness: climbing to the bridge";
      if (await mkyClimbBridge())
        return false;
      if (foot)
        return true;
    }
    if (foot) {
      await Execution.delayTicks(1);
      continue;
    }
    const { path, open, hold } = mkySneakPath(here, dugopul, called, held) ?? {};
    held = hold;
    // At a walk the open stretch takes twice as long as his guards do. Running costs about one point a tick, and the client turns
    // it back on at twenty.
    const breath = Math.ceil((path?.length ?? 0) * 0.6) + 5;
    if (!called && Game.energy() < (Game.runEnabled() ? breath : Math.max(25, breath)) && rested++ < 240) {
      bot.status = "Monkey Madness: catching breath before the graveyard";
      bot.noteObservedProgress(`breath:${Math.floor(Game.energy() / 5)}`);
      tick--;
      await Execution.delayTicks(1);
      continue;
    }
    if (!called && open > 11 && path.length === open && waited++ < 25) {
      bot.status = "Monkey Madness: waiting for Dugopul to turn away";
      await Execution.delayTicks(1);
      continue;
    }
    if (!path?.length)
      return await Traversal.walkResilient(MKY_BRIDGE, { radius: 1, attempts: 1, timeoutMs: 9000 }) && isWithinTile(MKY_BRIDGE, 1);
    await DirectNavigator.walk(path[mkyFarthest(here, path, dugopul, called)]);
    await Execution.delayTicks(1);
  }
  return false;
}

// ---- Jail -------------------------------------------------------------------------------------------
// Two gorillas take turns in the hall;
// a blow only costs a fifth of what health is left and a new start in the cell.
const MKY_CELL_BACK = mkyAt(2771, 2793);
async function mkyLeaveCell(bot, job) {
  job.stage = "jail";
  if (mkyHas(MKY_GREEGREE) && !await mkyDisguise(true))
    return;
  if (Skills.hpFraction() < 0.5 && await sustainQuestHp(bot, 0.7))
    return;
  // At the back: on his rounds he comes to (2771,2796) and strikes whoever is within a tile of him, through the bars.
  if (!isWithinTile(MKY_CELL_BACK, 0)) {
    await walkNear(MKY_CELL_BACK, 0, false);
    return;
  }
  // The only way out leads over (2772,2801), where the one on patrol rests between two looks at the cell. So we go at the
  // change of guard: he leaves that tile westwards, reaches (2767,2801) after eleven ticks, and the other one sets off four
  // ticks later. We pick the lock behind his back and pass south of them both.
  const guards = () => Npcs.query().name("Aberab", "Trefaji").within(14).results().map((n) => n.tile());
  const resting = () => guards().some((t) => t.x === 2772 && t.z >= 2801);
  bot.status = "Monkey Madness: waiting for the jailers to look away";
  if (!mkyDisguised()) {
    if (!await Execution.delayUntil(resting, 30000))
      return;
    await Execution.delayUntil(() => !resting(), 12000);
    if (guards().some((t) => t.x >= 2772))
      return; // back to the cell with him: not yet
  }
  // At low Thieving two or three changes of guard can pass without luck: each try counts as progress, up to a limit, so
  // the stall guard leaves us be but still ends a cell that never opens.
  job.data.lockTries = (job.data.lockTries ?? 0) + 1;
  if (job.data.lockTries <= 15)
    job.lastProgressAt = Date.now();
  const left = Date.now();
  const door = findQuestLoc({ ids: [4799], tile: MKY_CELL_DOOR, tolerance: 0 });
  while (door && mkyZone() === "cell" && Date.now() - left < 4200) {
    if (await interactAny(door, ["Pick-lock"]))
      await Execution.delayUntil(() => mkyZone() !== "cell", 2400);
    else
      await Execution.delayTicks(1);
  }
  if (mkyZone() === "cell")
    return;
  job.data.lockTries = 0;
  bot.status = "Monkey Madness: slipping out of the jail";
  if (!mkyDisguised())
    await Execution.delayUntil(() => guards().every((t) => t.x <= 2767 || (t.x <= 2768 && t.z >= 2801)), 5400);
  await DirectNavigator.walkTo(mkyAt(2763, 2798), 0, 9000);
}

// ---- Travel to and from the atoll ----------------------------------------------------------------------
async function mkyFly(bot, job, button, there, label) {
  if (questMainModal() !== MKY_GLIDER_WINDOW) {
    const pilot = Npcs.query().name("Gnome pilot").within(10).nearest();
    if (!pilot || !await interactAny(pilot, ["Talk-to"]))
      return;
    if (await Execution.delayUntil(() => ChatDialog.isOpen(), 6000))
      await mkyRead(bot, job, "Gnome pilot", [/take me on the glider/i]);
    if (!await Execution.delayUntil(() => questMainModal() === MKY_GLIDER_WINDOW, 4000))
      return;
  }
  bot.status = `Monkey Madness: flying to ${label}`;
  questPressButton(button, bot);
  if (!await Execution.delayUntil(there, 9000))
    questNoteFailure(bot, job.data, `fly_${label}`, "Monkey Madness: the glider");
}

// One step out: Lumdo's boat, Waydar's glider; a teleport when nothing it would spoil is carried. True once back.
async function mkyHome(bot, job) {
  const zone = mkyZone();
  if (!mkyAway(zone))
    return true;
  if (!mkyHas(MKY_MONKEY) && zone !== "cutscene" && zone !== "hangar" && !Game.inCombat() && await erTeleportOut(bot, MKY_NARNODE))
    return !mkyAway(mkyZone());
  await mkyGuard(zone);
  if (zone === "hangar") {
    const pad = Locs.query().where((l) => [4868, 4869, 4870].includes(l.id)).within(30).nearest();
    if (pad && !await interactAny(pad, [pad.actions().find(Boolean)]))
      await walkNear(pad.tile(), 2, false);
    await Execution.delayUntil(() => mkyZone() === "world", 7000);
  } else if (zone === "crash") {
    if (await mkyTalk(bot, job, 1408, MKY_CRASH_WAYDAR, "Waydar") !== null)
      await Execution.delayUntil(() => mkyZone() === "world", 7000);
  } else if (zone === "arena")
    await mkyLeaveArena(bot, job);
  else
    await mkyToDock(bot, job, true);
  return !mkyAway(mkyZone());
}

// From anywhere on the atoll to Lumdo's landing; `sail` also takes his boat.
async function mkyToDock(bot, job, sail = false) {
  const zone = mkyZone();
  await mkyGuard(zone);
  if (zone === "south") {
    if (!sail)
      return true;
    if (!await walkRouteLeg(bot, MKY_TO_RAVINE, "Lumdo's boat", true))
      return false;
    if (await mkyTalk(bot, job, 1419, MKY_DOCK, "Lumdo") !== null)
      await Execution.delayUntil(() => mkyZone() === "crash", 9000);
    return true;
  }
  if (zone === "cell")
    await mkyLeaveCell(bot, job);
  else if (zone === "dungeon") {
    if (await mkyTunnel(bot, job, "the dungeon ladder", true))
      await mkyLoc(bot, job, [4781], mkyAt(2763, 9103), "Climb-up", mkyAt(2763, 9102), "climbing out of the dungeon", () => mkyZone() === "south");
  } else if (zone === "cavern")
    await mkyLoc(bot, job, [4728], mkyAt(2798, 9169), "Climb", mkyAt(2799, 9169), "climbing the warehouse rope", () => mkyZone() === "village");
  else if (zone === "crypt")
    await mkyLoc(bot, job, [4881], mkyAt(2808, 9201), "Climb", mkyAt(2807, 9201), "climbing the temple rope", () => mkyZone() !== "crypt");
  else if (zone === "bridge")
    await mkyJumpOff();
  else if (zone === "palace") {
    if (await mkyTalk(bot, job, 1462, mkyAt(2802, 2760), "Elder Guard") !== null)
      await Execution.delayUntil(() => mkyZone() !== "palace", 5000);
  } else if (zone === "watchtower" || zone === "kruk")
    await mkyCrossTowers(bot, job, "west");
  else if (zone === "upstairs") {
    const ladder = Locs.query().action("Climb-down").within(12).nearest();
    if (ladder)
      await interactAny(ladder, ["Climb-down"]);
    await Execution.delayTicks(5);
  } else if (mkyDisguised()) {
    // As a monkey we may use the front gate.
    if (await mkyWalkVillage(bot, MKY_RAVINE_INSIDE, "the gate"))
      await mkyGate(bot, job, () => mkyZone() === "south");
  } else if (await mkyWalkVillage(bot, MKY_BRIDGE, "the hanging bridge"))
    await mkyLoc(bot, job, [4743], mkyAt(2803, 2734), "Climb-up", MKY_BRIDGE, "climbing to the bridge", () => mkyZone() === "bridge");
  return mkyZone() === "south" && !sail;
}

async function mkyGate(bot, job, done) {
  const gate = Locs.query().where((l) => [4787, 4788].includes(l.id)).within(8).nearest();
  if (gate)
    await interactAny(gate, ["Open"]);
  await Execution.delayUntil(() => ChatDialog.isOpen() || done(), 4000);
  if (ChatDialog.isOpen())
    await mkyRead(bot, job, "the gate");
  if (!await Execution.delayUntil(done, 5000))
    questNoteFailure(bot, job.data, "gate", "Monkey Madness: the village gate");
}

// The spirit trees by the Khazard battlefield and in Tree Gnome Village, which the walker takes for short cuts: they count as
// a teleport and cost the monkey.
const MKY_SPIRIT_TREES = [{ minX: 2551, maxX: 2559, minZ: 3255, maxZ: 3263, level: 0 }, { minX: 2536, maxX: 2548, minZ: 3163, maxZ: 3176, level: 0 }];

// True once on the atoll. Works from anywhere but needs Daero's hangar to be open to us.
async function mkyToAtoll(bot, job) {
  const zone = mkyZone();
  if (mkyOnAtoll(zone))
    return true;
  if (zone === "world") {
    if (mkyHas(MKY_MONKEY)) { // a teleport would make it vanish, so on foot
      bot.status = "Monkey Madness: carrying the monkey to the Grand Tree";
      if (!isWithinTile(MKY_DAERO, 5))
        await Traversal.walkResilient(MKY_DAERO, { radius: 3, attempts: 3, timeoutMs: walkLimitMs(localTile(), MKY_DAERO), avoidZones: MKY_SPIRIT_TREES });
    } else if (!await questTravel(bot, MKY_DAERO, 5, "Daero", 0))
      return false;
    if (isWithinTile(MKY_DAERO, 6) && await mkyTalk(bot, job, 1407, MKY_DAERO, "Daero") !== null)
      await Execution.delayUntil(() => mkyZone() === "hangar", 7000);
  } else if (zone === "hangar") {
    const waydar = Npcs.query().where((n) => n.id === 1408).within(25).nearest();
    if (waydar && await mkyTalk(bot, job, 1408, waydar.tile(), "Waydar") !== null)
      await Execution.delayUntil(() => mkyZone() === "crash", 7000);
  } else if (zone === "crash") {
    if (await mkyTalk(bot, job, 1419, MKY_CRASH_LUMDO, "Lumdo") !== null)
      await Execution.delayUntil(() => mkyZone() === "south", 9000);
  } else
    await mkyCutscene(bot, job);
  return mkyOnAtoll(mkyZone());
}

// Into the village: as a monkey through the gate, as a human by way of the archers' knock-out and the jail.
async function mkyToVillage(bot, job) {
  const zone = mkyZone();
  if (zone === "village")
    return true;
  if (zone === "cell") {
    await mkyLeaveCell(bot, job);
    return false;
  }
  if (!mkyOnAtoll(zone)) { // back after a death, with chapter 3 under way: still in the hangar or on Crash Island
    await mkyToAtoll(bot, job);
    return false;
  }
  if (zone !== "south") {
    await mkyToDock(bot, job);
    return false;
  }
  if (mkyHeld(MKY_GREEGREE) && !await mkyDisguise(true))
    return false;
  // The archers there take all our health in ten ticks when no prayer stops them.
  await mkyDrinkPrayer(bot, 20);
  await mkyGuard(zone);
  if (!await walkRouteLeg(bot, MKY_TO_RAVINE, "the ravine"))
    return false;
  if (mkyDisguised()) {
    await mkyGate(bot, job, () => mkyZone() === "village");
    return mkyZone() === "village";
  }
  job.stage = "get_jailed";
  bot.status = "Monkey Madness: waiting to be knocked out and locked up";
  await Execution.delayUntil(() => mkyZone() !== "south" || Skills.hpFraction() < 0.55, 15000);
  return false;
}

// ---- Chapter 1 ---------------------------------------------------------------------------------------
// Tiles are 0 to 23 with the hole at 24. Groups are put in place one after another, each by a shortest search over the group's
// tiles and the hole while everything placed earlier stays put.
const MKY_PUZZLE_GROUPS = [[0], [1], [2], [3, 4], [5], [6], [7], [8, 9], [10], [11], [12], [13, 14], [15, 20], [16, 21], [17, 22], [18, 19, 23]];
const mkyNeighbours = (at) => [at % 5 > 0 ? at - 1 : -1, at % 5 < 4 ? at + 1 : -1, at - 5, at + 5].filter((n) => n >= 0 && n < 25);

// `board[slot]` is a tile number, or -1 for the hole. Returns the slots to click.
export function solveMonkeyPuzzle(board) {
  const now = [...board];
  const locked = new Set();
  const clicks = [];
  for (const group of MKY_PUZZLE_GROUPS) {
    const start = [now.indexOf(-1), ...group.map((n) => now.indexOf(n))];
    const seen = new Map([[start.join(), null]]);
    const queue = [start];
    let goal = null;
    for (const state of queue) {
      if (group.every((n, i) => state[i + 1] === n)) {
        goal = state;
        break;
      }
      for (const slot of mkyNeighbours(state[0])) {
        if (locked.has(slot))
          continue;
        const next = state.map((at, i) => (i === 0 ? slot : at === slot ? state[0] : at));
        if (!seen.has(next.join())) {
          seen.set(next.join(), state);
          queue.push(next);
        }
      }
    }
    if (!goal)
      return null;
    const path = [];
    for (let s = goal; seen.get(s.join()); s = seen.get(s.join()))
      path.unshift(s[0]);
    for (const slot of path) {
      now[now.indexOf(-1)] = now[slot];
      now[slot] = -1;
      clicks.push(slot);
    }
    group.forEach((n) => locked.add(n));
  }
  return clicks;
}

function mkyReadBoard() {
  const rows = typeof reader?.puzzleBoard === "function" ? reader.puzzleBoard() : [];
  const board = Array(25).fill(-1);
  for (const { slot, id } of rows)
    board[slot] = (id - 3904) / 2;
  return { rows, ok: rows.length === 24 && new Set(board).size === 25 && board.every((n) => Number.isInteger(n) && n < 24), board };
}

async function mkyPuzzle(bot, job) {
  job.stage = "hangar_puzzle";
  if (questMainModal() !== MKY_PUZZLE_WINDOW) {
    const panel = Locs.query().where((l) => l.id === 4871).within(30).nearest();
    if (!panel || !isWithinTile(panel.tile(), 4)) {
      await walkNear(panel?.tile() ?? mkyAt(2394, 9882), 2, false);
      return;
    }
    await interactAny(panel, [panel.actions().find(Boolean)]);
    if (!await Execution.delayUntil(() => questMainModal() === MKY_PUZZLE_WINDOW && mkyReadBoard().ok, 5000)) {
      if (ChatDialog.isOpen())
        await mkyRead(bot, job, "the puzzle panel");
      if (questMainModal() !== MKY_PUZZLE_WINDOW) // it only answers once Daero has explained it to the end
        Object.assign(job.data, { reinitStarted: false, introAgain: true });
      questNoteFailure(bot, job.data, "panel", "Monkey Madness: the puzzle panel stays shut");
      return;
    }
  }
  bot.status = "Monkey Madness: solving the sliding puzzle";
  // Planned anew after every change that was not ours; a click the server drops shows as an unchanged board.
  for (let misses = 0; misses < 6 && questMainModal() === MKY_PUZZLE_WINDOW;) {
    const { rows, ok, board } = mkyReadBoard();
    const clicks = ok ? solveMonkeyPuzzle(board) : null;
    if (!clicks?.length) {
      misses++;
      await Execution.delayTicks(2);
      continue;
    }
    for (const slot of clicks) {
      const piece = mkyReadBoard().rows.find((r) => r.slot === slot) ?? rows.find((r) => r.slot === slot);
      globalThis.rs2b0t?.input?.heldOp?.(piece.id, slot, piece.comId, 5);
      if (!await Execution.delayUntil(() => questMainModal() !== MKY_PUZZLE_WINDOW || !mkyReadBoard().rows.some((r) => r.slot === slot), 2400)) {
        misses++;
        break;
      }
      bot.noteObservedProgress(`puzzle:${job.data.puzzleClicks ?? 0}`);
      if ((job.data.puzzleClicks = (job.data.puzzleClicks ?? 0) + 1) < 600) // a solution takes some 150 moves
        job.lastProgressAt = Date.now();
      if (questMainModal() !== MKY_PUZZLE_WINDOW || bot.hasUrgentQmInterrupt())
        break;
    }
  }
  if (questMainModal() === MKY_PUZZLE_WINDOW) {
    questCloseWindow(bot);
    questNoteFailure(bot, job.data, "puzzle", "Monkey Madness: the sliding puzzle");
    return;
  }
  await Execution.delayUntil(() => mkyIn(localTile(), 2624, 2687, 4480, 4543), 45000); // the gliders unfold
  job.journalDirty = true;
}

async function mkyShipyard(bot, job, f) {
  const here = localTile();
  const inYard = mkyInYard(here);
  const onKaramja = inYard || mkyIn(here, 2820, 2990, 2950, 3070);
  if (f.seenCaranock) {
    job.stage = "back_from_shipyard";
    if (inYard)
      await mkyYardGate(bot, job, MKY_GATE_EAST, () => !mkyInYard(localTile()));
    else if (onKaramja) {
      if (!isWithinTile(MKY_GANDIUS, 5))
        await walkNear(MKY_GANDIUS, 3, false);
      else
        await mkyFly(bot, job, MKY_GLIDER_HOME, () => isWithinTile(MKY_PILOT, 6), "the Grand Tree");
    } else if (await questTravel(bot, MKY_NARNODE, 5, "King Narnode"))
      await mkyTalk(bot, job, Npcs.query().name("King Narnode Shareen").within(12).nearest()?.id, MKY_NARNODE, "King Narnode");
    return;
  }
  if (!mkyHas(MKY_SEAL) && mkyOwns(bot, MKY_SEAL) && !onKaramja)
    return await mkyPack(bot, job, { given: {} }, "seal"); // he writes no second one while the first lies in the bank
  if (!mkyHas(MKY_SEAL) && !onKaramja) {
    job.stage = "royal_seal";
    if (await questTravel(bot, MKY_NARNODE, 5, "King Narnode"))
      await mkyTalk(bot, job, Npcs.query().name("King Narnode Shareen").within(12).nearest()?.id, MKY_NARNODE, "King Narnode");
    return;
  }
  job.stage = "shipyard";
  if (inYard)
    await mkyTalk(bot, job, 1427, MKY_CARANOCK, "Caranock");
  else if (!onKaramja) {
    if (await questTravel(bot, MKY_PILOT, 4, "the gnome glider", 0))
      await mkyFly(bot, job, MKY_GLIDER_KARAMJA, () => isWithinTile(MKY_GANDIUS, 6), "Karamja");
  } else if (!mkyOwns(bot, MKY_BONES) && here.z < 3010 && await mkyHuntMonkey(bot, job)) {
    job.stage = "monkey_bones";
  } else
    await mkyYardGate(bot, job, MKY_GATE_WEST, () => mkyInYard(localTile()));
}

async function mkyYardGate(bot, job, stand, done) {
  if (!isWithinTile(stand, 1)) {
    bot.status = "Monkey Madness: walking to the shipyard gate";
    await walkNear(stand, 1, false);
    return;
  }
  const gate = Locs.query().name("Gate").withinOf(stand, 3).nearest();
  if (gate)
    await interactAny(gate, ["Open"]);
  await Execution.delayUntil(() => ChatDialog.isOpen() || done(), 5000);
  if (ChatDialog.isOpen())
    await mkyRead(bot, job, "Shipyard worker");
  if (!await Execution.delayUntil(done, 7000))
    questNoteFailure(bot, job.data, "yard_gate", "Monkey Madness: the shipyard gate");
}

// Wild monkeys live between the glider and the shipyard. Their bones make the one greegree this quest needs.
async function mkyHuntMonkey(bot, job) {
  job.data.monkeyTries = (job.data.monkeyTries ?? 0) + 1;
  if (job.data.monkeyTries > 60)
    return false;
  const spot = mkyAt(2950, 2985);
  if (await questLootGroundItems(bot, { ids: [MKY_BONES], radius: 12 }))
    return true;
  if (!Npcs.query().where((n) => n.id === 132).within(14).nearest()) {
    await walkNear(job.data.monkeyTries % 2 ? spot : mkyAt(2953, 2967), 3, false);
    return true;
  }
  await questFightAndLoot(bot, { npcNames: ["Monkey"], npcIds: [132], anchorTile: localTile(), radius: 14, lootIds: [MKY_BONES], needs: "nothing", label: "a Karamjan monkey" });
  return true;
}

async function mkyChapterOne(bot, job, f) {
  const zone = mkyZone();
  if (zone === "cutscene") {
    await mkyCutscene(bot, job);
    return "in_progress";
  }
  if (zone === "crash" || zone === "south") {
    // Waydar's landing, Lumdo's refusal, then Waydar again, who pulls rank.
    job.stage = "crash_island";
    if (zone === "south") {
      job.journalDirty = true;
      await Execution.delayTicks(3);
    } else if (!f.lumdo && f.landed) {
      if (/not take orders from you|direct orders to remain/i.test(await mkyTalk(bot, job, 1419, MKY_CRASH_LUMDO, "Lumdo") ?? ""))
        job.data.lumdo = true;
    } else {
      await mkyTalk(bot, job, 1408, MKY_CRASH_WAYDAR, "Waydar", [/cannot convince/i, /do you recogni/i, /are you sure/i]);
      await Execution.delayUntil(() => mkyZone() === "cutscene", 4000);
    }
    return "in_progress";
  }
  if (!f.ordered) {
    return await mkyShipyard(bot, job, f) ?? "in_progress";
  }
  if (!f.gaveOrders && !mkyHas(MKY_ORDERS) && zone === "world") {
    job.stage = "lost_orders";
    if (await questTravel(bot, MKY_NARNODE, 5, "King Narnode"))
      await mkyTalk(bot, job, Npcs.query().name("King Narnode Shareen").within(12).nearest()?.id, MKY_NARNODE, "King Narnode");
    return "in_progress";
  }
  if (zone === "world") {
    if (job.data.packedFor !== "atoll")
      return await mkyPack(bot, job, f, "atoll");
    job.stage = "daero";
    await mkyToAtoll(bot, job);
    return "in_progress";
  }
  // In the hangar.
  if (f.reinit) {
    job.stage = "waydar";
    const daero = Npcs.query().where((n) => n.id === 1407).within(25).nearest();
    if (!job.data.daeroDone && daero) {
      const said = await mkyTalk(bot, job, 1407, daero.tile(), "Daero");
      job.data.daeroDone = said !== null;
    } else {
      if (job.data.packedFor !== "atoll") {
        await mkyHome(bot, job);
        return "in_progress";
      }
      await mkyToAtoll(bot, job);
      job.data.daeroDone = mkyZone() !== "hangar";
    }
  } else if (!job.data.reinitStarted && (job.data.introAgain || !/cannot go on the mission until/.test(job.journalText ?? ""))) {
    job.stage = "hangar_introduction";
    const daero = Npcs.query().where((n) => n.id === 1407).within(25).nearest();
    job.data.reinitStarted = !!daero && await mkyTalk(bot, job, 1407, daero.tile(), "Daero") !== null;
  } else
    await mkyPuzzle(bot, job);
  return "in_progress";
}

// Someone else's scene plays while our menus are shut; its pages can only be read on.
async function mkyCutscene(bot, job) {
  job.stage = "cutscene";
  bot.status = "Monkey Madness: watching a scene";
  if (ChatDialog.isOpen())
    await mkyRead(bot, job, "scene");
  await Execution.delayTicks(3);
  job.journalDirty = true;
}

// ---- Packing -----------------------------------------------------------------------------------------
function mkyNeeds(bot, f, leg) {
  if (leg === "demon" || leg === "seal")
    return [{ id: leg === "demon" ? MKY_SIGIL : MKY_SEAL, qty: 1 }];
  const needs = [];
  const ifBanked = (id) => {
    if (!mkyHeld(id) && mkyOwns(bot, id))
      needs.push({ id, qty: 1 });
  };
  for (const id of [...((f.chapter ?? 1) === 1 ? [MKY_ORDERS, MKY_SEAL] : []), MKY_AMULET, MKY_UNSTRUNG, MKY_BAR, MKY_MOULD, MKY_DENTURES, MKY_TALISMAN, MKY_GREEGREE, MKY_SIGIL])
    ifBanked(id);
  if (!mkyOwns(bot, MKY_AMULET)) {
    needs.push({ id: MKY_WOOL, qty: 1 });
    if (!mkyOwns(bot, MKY_UNSTRUNG) && !mkyOwns(bot, MKY_BAR) && !f.given.bar)
      needs.push({ id: MKY_GOLD_BAR, qty: 1 });
  }
  if (!mkyOwns(bot, MKY_GREEGREE) && !f.given.bones)
    needs.push({ id: MKY_BONES, qty: 1 });
  return needs;
}

// Only a trip home helps against these: nobody on the atoll hands them out.
const mkyShort = (bot, f) => mkyNeeds(bot, f, "atoll").some((n) => [MKY_GOLD_BAR, MKY_WOOL, MKY_BONES].includes(n.id) && !mkyHas(n.id));

const mkyDoses = () => MKY_PRAYER_POTS.reduce((sum, id, i) => sum + invCountById(id) * (i + 1), 0);

// Food that heals: the bananas are for the monkey child and give next to nothing.
const mkyMeals = (bot) => bot.foodInPack() - invCountById(MKY_BANANA);

// More lies at home. While the bank was not seen since the start we take it to have some, but go only once on that guess.
const mkyFoodAtHome = (bot, job) => bot.cachedBankOnly.size ? bot.foodCount() - bot.foodInPack() >= 8 : !job.data.wentUnseen;
const mkyDosesAtHome = (bot, job) => Skills.level("prayer") >= 43
  && (bot.cachedBankOnly.size ? MKY_PRAYER_POTS.reduce((s, id) => s + (bot.cachedBankOnly.get(id) ?? 0), 0) > 1 : !job.data.wentUnseen);

// Not enough for the next part, while the bank has more: the boat home is five minutes. One way through the dungeon takes about
// five food and eight doses, and without a teleport the way back takes the same. From the beach the dungeon is next. A fresh kit
// goes straight on, however little fitted into the pack beside the quest items: else we would sail to and fro for ever. In the
// village and the cell a trip is only broken off for what the way back needs.
function mkyLow(bot, job, zone) {
  if (zone !== "south")
    return mkyMeals(bot) < 6 && mkyFoodAtHome(bot, job);
  if (job.data.freshKit)
    return false;
  const teleport = !!bot.bestAnyTeleportFor(MKY_NARNODE, true);
  return (mkyMeals(bot) < (teleport ? 10 : 12) && mkyFoodAtHome(bot, job)) || (mkyDoses() < (teleport ? 8 : 12) && mkyDosesAtHome(bot, job));
}

async function mkyPack(bot, job, f, leg) {
  job.stage = `pack_${leg}`;
  const needs = mkyNeeds(bot, f, leg).filter((n) => !mkyWorn(n.id));
  const lacking = needs.find((n) => !mkyOwns(bot, n.id));
  if (lacking) {
    if (lacking.id === MKY_BONES && !job.data.bonesTrip) {
      job.data.monkeyTries = 0;
      job.data.bonesTrip = true;
    }
    if (lacking.id === MKY_BONES && job.data.monkeyTries <= 60) {
      // No shop has them: fly to where the monkeys live.
      job.stage = "monkey_bones";
      if (mkyIn(localTile(), 2820, 2990, 2950, 3070))
        await mkyHuntMonkey(bot, job);
      else if (await questTravel(bot, MKY_PILOT, 4, "the gnome glider", 0))
        await mkyFly(bot, job, MKY_GLIDER_KARAMJA, () => isWithinTile(MKY_GANDIUS, 6), "Karamja");
      return "in_progress";
    }
    bot.log(`Monkey Madness: short of item ${lacking.id}`);
    return "abort_missing_items";
  }
  if (mkyIn(localTile(), 2820, 2990, 2950, 3070)) {
    if (!isWithinTile(MKY_GANDIUS, 5))
      await walkNear(MKY_GANDIUS, 3, false);
    else
      await mkyFly(bot, job, MKY_GLIDER_HOME, () => isWithinTile(MKY_PILOT, 6), "the Grand Tree");
    return "in_progress";
  }
  const coins = Math.min(120, invCountById(COINS_ID) + (bot.cachedBankOnly.get(COINS_ID) ?? 0));
  if (coins > 0)
    needs.push({ id: COINS_ID, qty: coins });
  const cure = MKY_ANTIPOISON.find((id) => mkyHas(id)) ?? MKY_ANTIPOISON.find((id) => mkyOwns(bot, id));
  const owned = (id) => invCountById(id) + (bot.cachedBankOnly.get(id) ?? 0);
  if (cure && leg !== "demon")
    needs.push({ id: cure, qty: Math.min(2, owned(cure)) });
  if (leg === "demon") {
    for (const [bId, level, bestArrow] of BOWS) {
      if (Skills.level("ranged") < level || (owned(bId) <= 0 && !mkyWorn(bId)))
        continue;
      const aId = ARROWS.slice(0, bestArrow + 1).findLast((id) => owned(id) >= 60);
      if (aId) {
        needs.push({ id: bId, qty: 1 }, { id: aId, qty: Math.min(400, owned(aId)) });
        break;
      }
    }
  }
  // Two teleports home, if we own the runes: Camelot, or Varrock below Magic 45.
  if (leg === "atoll" && Skills.level("magic") >= 25) {
    const runes = Skills.level("magic") >= 45 ? [[563, 2], [556, 10]] : [[563, 2], [556, 6], [554, 2]];
    if (runes.every(([id, qty]) => owned(id) >= qty))
      needs.push(...runes.map(([id, qty]) => ({ id, qty })));
  }
  // The dungeon is walked three times on one trip, and the demon hits harder still.
  let pots = leg === "seal" || Skills.level("prayer") < 43 ? 0 : 4;
  for (const id of [...MKY_PRAYER_POTS].reverse()) {
    const qty = Math.min(pots, owned(id));
    if (qty > 0)
      needs.push({ id, qty });
    pots -= qty;
  }
  if (leg !== "seal" && Skills.level("prayer") >= 43 && MKY_PRAYER_POTS.reduce((sum, id) => sum + owned(id), 0) === 0) {
    bot.log("Monkey Madness: no prayer potions left - neither the dungeon nor the demon is survived without");
    return "abort_missing_items";
  }
  const unseen = !bot.cachedBankOnly.size;
  const prep = await questPrepCombatAtBank(bot, {
    required: needs,
    skipSlots: mkyOwns(bot, MKY_AMULET) && leg !== "demon" ? ["amulet"] : [],
    // Part-drunk potions only stay when they are on the list: four full ones are what the dungeon takes there and back.
    keepIds: [...MKY_KEEP.filter((id) => !MKY_PRAYER_POTS.includes(id)), ...((f.chapter ?? 1) === 1 ? [MKY_SEAL, MKY_ORDERS] : [])],
    optionalFood: 16 + bot.foodInPack() - mkyMeals(bot), // the bananas are not for us
    minFood: leg === "demon" ? 10 : leg === "atoll" ? 8 : 0,
    label: `Monkey Madness (${leg})`
  });
  if (prep === "missing_items")
    return "abort_missing_items";
  if (prep === "not_ready")
    return "abort_not_ready";
  if (prep === "ready") {
    if (unseen && bot.cachedBankOnly.size)
      return "in_progress"; // the list was made before the bank had been seen: now with the potions that lie there
    // Off with full health: what is eaten or drunk here is replaced on the next visit to the bank, a step away.
    if (leg !== "seal" && ((mkyFoodAtHome(bot, job) && await sustainQuestHp(bot, 0.85)) || (mkyDosesAtHome(bot, job) && await mkyDrinkPrayer(bot, 20))))
      return "in_progress";
    job.data.packedFor = leg;
    job.data.freshKit = true;
  }
  return "in_progress";
}

// ---- Chapter 2 -----------------------------------------------------------------------------------------
async function mkyCrate(bot, job, id, tile, stand, itemId, label) {
  if (!await mkyRoom(bot, 1))
    return false;
  const before = invCountById(itemId);
  return await mkyLoc(bot, job, [id], tile, "Search", stand, label, () => invCountById(itemId) > before);
}

// Dentures upstairs, mould and bananas in the cave below, which opens under a crate. The sleeping guard wakes when anyone
// comes near it, so the way goes round by the south and east of the room, and out again at a run.
async function mkyWarehouse(bot, job, wants) {
  const zone = mkyZone();
  if (zone === "cavern") {
    if (wants.mould)
      await mkyCrate(bot, job, 4724, mkyAt(2782, 9172), mkyAt(2783, 9171), MKY_MOULD, "searching the mould crate");
    else if (wants.bananas)
      await mkyCrate(bot, job, 4722, mkyAt(2788, 9171), mkyAt(2787, 9170), MKY_BANANA, "taking bananas from a crate");
    else
      await mkyToDock(bot, job);
    return;
  }
  if (!await mkyToVillage(bot, job))
    return;
  if (!mkyInWarehouse(localTile())) {
    if (await mkyWalkVillage(bot, MKY_WAREHOUSE, "the warehouse"))
      await mkyLoc(bot, job, [4710], mkyAt(2764, 2764), "Open", MKY_WAREHOUSE, "opening the warehouse", () => localTile().z >= 2764);
    return;
  }
  // The guard asleep at x 2762 to 2767, z 2767 to 2772 wakes when we step there: along the south wall, then up the east side.
  const inside = localTile();
  if (inside.x < 2768) {
    await DirectNavigator.walkTo(mkyAt(2768, 2766), 0, 6000);
    return;
  }
  if (wants.dentures)
    await mkyCrate(bot, job, 4715, mkyAt(2767, 2769), mkyAt(2768, 2769), MKY_DENTURES, "searching the denture crate");
  else
    await mkyLoc(bot, job, [4714], mkyAt(2769, 2765), "Search", mkyAt(2768, 2766), "lowering ourselves into the hole", () => mkyZone() === "cavern");
}

async function mkyZooknock(bot, job, f) {
  job.stage = "zooknock";
  const zone = mkyZone();
  if (zone !== "dungeon") {
    if (!mkyOnAtoll(zone)) {
      await mkyToAtoll(bot, job);
      return;
    }
    if (zone !== "south") {
      await mkyToDock(bot, job);
      return;
    }
    if (mkyDisguised() && !await mkyDisguise(false))
      return;
    if (await mkySip(bot, job))
      return;
    if (!isWithinTile(MKY_DUNGEON_TOP, 2)) {
      await walkNear(MKY_DUNGEON_TOP, 1, false);
      return;
    }
    await mkyLoc(bot, job, [4780], mkyAt(2763, 2703), "Climb-down", MKY_DUNGEON_TOP, "climbing into the dungeon", () => mkyZone() === "dungeon");
    return;
  }
  await mkyGuard(zone);
  if (Skills.hpFraction() < 0.6 && await mkySip(bot, job))
    return;
  if (!await mkyTunnel(bot, job, "Zooknock"))
    return;
  let gave = false;
  for (const [id, done] of [[MKY_DENTURES, f.given.dentures], [MKY_GOLD_BAR, f.given.bar], [MKY_MOULD, f.given.mould], [MKY_BONES, f.given.bones], [MKY_TALISMAN, f.given.talisman]]) {
    const forAmulet = id !== MKY_BONES && id !== MKY_TALISMAN;
    if (!mkyHas(id) || done || !f.collecting && !job.data.recollecting || forAmulet && (mkyHeld(MKY_AMULET) || mkyHeld(MKY_UNSTRUNG) || mkyHas(MKY_BAR)) || !forAmulet && mkyHeld(MKY_GREEGREE))
      continue;
    if (!await mkyGive(bot, job, id, 1425, "Zooknock"))
      return;
    (job.data.given ??= {})[id] = true;
    await Execution.delayUntil(() => mkyHas(MKY_BAR) || mkyHas(MKY_GREEGREE) || ChatDialog.isOpen() || mkyZone() === "cutscene", 4000);
    if (ChatDialog.isOpen())
      await mkyRead(bot, job, "Zooknock");
    gave = true;
  }
  if (gave)
    return;
  // After the first pair he offers another of either; ask only for the one that is gone.
  const lost = mkyHeld(MKY_AMULET) || mkyHeld(MKY_UNSTRUNG) || mkyHas(MKY_BAR) ? /make another monkey/i : /lost the monkey amulet/i;
  const said = await mkyTalk(bot, job, 1425, mkyAt(2804, 9144), "Zooknock", [lost, /^yes\b/i, /^i'll be back later/i, /what do we need/i]);
  if (/slow, as ever/i.test(said ?? "")) // he waits for word from Garkor
    Object.assign(job.data, { garkor: false, garkorAgain: true });
  if (/materials again/i.test(said ?? "")) {
    job.data.recollecting = true;
    job.data.given = {};
  }
}

// Human, with the amulet on: the child sees only its uncle. Its aunt calls the guards when she is in the garden with us.
async function mkyChild(bot, job) {
  job.stage = "monkey_child";
  if (!await mkyToVillage(bot, job))
    return;
  if (!await mkyWear(MKY_AMULET))
    return;
  const aunt = Npcs.query().where((n) => n.id === 1454).within(20).nearest()?.tile();
  const auntNear = !!aunt && mkyIn(aunt, 2736, 2747, 2788, 2799);
  if (auntNear || Date.now() < (job.data.toyAt ?? 0)) {
    bot.status = "Monkey Madness: keeping out of the aunt's sight";
    if (!await mkyWalkVillage(bot, mkyAt(2749, 2803), "the long grass"))
      return;
    await Execution.delayTicks(4);
    return;
  }
  if (!isWithinTile(MKY_CHILD, 5)) {
    await mkyWalkVillage(bot, MKY_CHILD, "the monkey child");
    return;
  }
  if (job.data.needBananas && invCountById(MKY_BANANA) < 5) {
    const tree = Locs.query().where((l) => l.id >= 4749 && l.id <= 4753).within(8).nearest();
    const before = invCountById(MKY_BANANA);
    if (await mkyRoom(bot, 1) && tree && await interactAny(tree, ["Search"]))
      await Execution.delayUntil(() => invCountById(MKY_BANANA) > before, 4000);
    return;
  }
  const said = await mkyTalk(bot, job, 1452, MKY_CHILD, "the monkey child", [/monkey's uncle/i, /how many bananas/i, /lost that toy/i, /can i borrow it/i, /i promise/i]);
  if (/aunty will be so happy|not yet|begins to cry|play with now/i.test(said ?? ""))
    job.data.toyAt = Date.now() + 62000;
  if (/aunty will be so happy/i.test(said ?? ""))
    job.data.fedChild = true;
  job.data.needBananas = /still trying|look like 20|^ok uncle/i.test(said ?? "") && !job.data.fedChild;
}

async function mkyTempleFire(bot, job) {
  job.stage = "temple_fire";
  const zone = mkyZone();
  if (zone === "crypt") {
    await mkyGuard(zone);
    const fire = Locs.query().where((l) => [4765, 4766].includes(l.id)).within(20).results().find((l) => Reachability.canReach(l.tile(), { adjacentOk: true })) ?? null;
    if (!fire) {
      await walkNear(mkyAt(2808, 9194), 1, false);
      questNoteFailure(bot, job.data, "flame", "Monkey Madness: the wall of flame");
      return;
    }
    await findQuestItem(MKY_BAR)?.useOn(fire);
    await Execution.delayUntil(() => mkyHas(MKY_UNSTRUNG) || ChatDialog.isOpen(), 9000);
    return;
  }
  if (zone === "upstairs" && localTile().x >= 2785 && localTile().z >= 2771) {
    if (!await mkyTempleLoft(bot))
      return;
  } else if (!await mkyToVillage(bot, job))
    return;
  if (!mkyInTemple(localTile()) && !await mkyWalkVillage(bot, MKY_TEMPLE_ENTRY, "the temple"))
    return;
  const trapdoor = mkyAt(2807, 2785);
  if (!await mkyTempleCross(bot))
    return;
  const shut = findQuestLoc({ ids: [4879], tile: trapdoor, tolerance: 0 });
  if (shut) {
    await interactAny(shut, ["Open"]);
    await Execution.delayUntil(() => findQuestLoc({ ids: [4880], tile: trapdoor, tolerance: 0 }), 3000);
    return;
  }
  const open = findQuestLoc({ ids: [4880], tile: trapdoor, tolerance: 0 });
  if (open)
    await interactAny(open, ["Climb-down", "Climb down"]);
  await Execution.delayUntil(() => mkyZone() === "crypt", 7000);
}

async function mkyDisguiseChapter(bot, job, f) {
  const amulet = mkyHeld(MKY_AMULET);
  const strung = amulet || mkyHas(MKY_UNSTRUNG);
  if (mkyHas(MKY_UNSTRUNG) && mkyHas(MKY_WOOL) && !amulet) {
    job.stage = "string_amulet";
    await findQuestItem(MKY_UNSTRUNG).useOn(findQuestItem(MKY_WOOL));
    await Execution.delayUntil(() => mkyHas(MKY_AMULET), 4000);
    return;
  }
  // The kit for the bar is gathered on the first visit, whoever is asked first.
  const barReady = strung || mkyHas(MKY_BAR);
  const wants = {
    dentures: !barReady && !mkyHas(MKY_DENTURES) && !f.given.dentures,
    mould: !strung && !mkyHas(MKY_MOULD) && !f.given.mould,
    bananas: !mkyHeld(MKY_GREEGREE) && !mkyHas(MKY_TALISMAN) && !f.given.talisman && !job.data.fedChild && invCountById(MKY_BANANA) < 5
  };
  if (wants.dentures || wants.mould || (mkyZone() === "cavern" && wants.bananas && invFree() + bot.foodInPack() > 5)) {
    job.stage = "warehouse";
    await mkyWarehouse(bot, job, wants);
    return;
  }
  if (!f.garkor) {
    job.stage = "garkor";
    if (await mkyToVillage(bot, job) && await mkyWalkVillage(bot, MKY_GARKOR, "Garkor"))
      // An arrow can cut him short, and the journal names him all the same: only his order to see the mage counts.
      job.data.garkor = /squad mage|outdone himself|karamjan monkey/i.test(await mkyTalk(bot, job, 1411, MKY_GARKOR, "Garkor") ?? "");
    return;
  }
  if (!barReady) {
    await mkyZooknock(bot, job, f);
    return;
  }
  if (!strung) {
    await mkyTempleFire(bot, job);
    return;
  }
  if (!mkyHas(MKY_TALISMAN) && !f.given.talisman) {
    if (mkyZone() === "crypt" || mkyZone() === "cavern")
      await mkyToDock(bot, job);
    else
      await mkyChild(bot, job);
    return;
  }
  await mkyZooknock(bot, job, f);
}

// ---- Chapter 3 -----------------------------------------------------------------------------------------
// Kruk stands on the far side of the ravine, over the hanging bridge between the two watchtowers.
async function mkyCrossTowers(bot, job, side) {
  const zone = mkyZone();
  if (zone === "watchtower") {
    const [ladder, stand] = side === "east" ? [4776, mkyAt(2728, 2766, 2)] : [4777, mkyAt(2714, 2766, 2)];
    await mkyLoc(bot, job, [ladder], side === "east" ? mkyAt(2729, 2766, 2) : mkyAt(2713, 2766, 2), "Climb-down", stand, "climbing down the watchtower", () => mkyZone() !== "watchtower");
  } else if (zone === "kruk")
    await mkyLoc(bot, job, [4774], mkyAt(2729, 2766), "Climb-up", mkyAt(2728, 2766), "climbing the east watchtower", () => mkyZone() === "watchtower");
  else if (await mkyToVillage(bot, job) && await mkyWalkVillage(bot, MKY_LADDER_WEST, "the watchtower"))
    await mkyLoc(bot, job, [4775], mkyAt(2713, 2766), "Climb-up", mkyAt(2713, 2767), "climbing the west watchtower", () => mkyZone() === "watchtower");
}

async function mkyPalace(bot, job) {
  if (mkyZone() === "palace") {
    job.stage = "awowogei";
    const throne = findQuestLoc({ ids: [4771], tile: mkyAt(2802, 2765), tolerance: 1 });
    if (!isWithinTile(MKY_THRONE_STAND, 3))
      await walkNear(MKY_THRONE_STAND, 1, false);
    if (!throne || !await interactAny(throne, ["Talk-to"]) || !await Execution.delayUntil(() => ChatDialog.isOpen(), 6000)) {
      questNoteFailure(bot, job.data, "throne", "Monkey Madness: Awowogei");
      return;
    }
    const said = await mkyRead(bot, job, "Awowogei");
    if (/ardougne|lose my faith|not yet/i.test(said))
      job.data.mission = true;
    if (/well done|pondering/i.test(said))
      job.data.rescued = true;
    return;
  }
  if (job.data.askedGuard && !job.data.kruk) {
    job.stage = "kruk";
    if (mkyZone() !== "kruk") {
      await mkyCrossTowers(bot, job, "east");
      return;
    }
    const said = await mkyTalk(bot, job, 1441, MKY_KRUK, "Kruk") ?? "";
    if (/explor/i.test(said))
      job.data.askedGuard = false; // the door guard has to send us first
    if (/follow me|too busy dealing/i.test(said)) {
      job.data.kruk = true;
      await Execution.delayUntil(() => mkyZone() === "palace", 8000);
    }
    return;
  }
  job.stage = "elder_guard";
  if (["kruk", "watchtower"].includes(mkyZone())) {
    await mkyCrossTowers(bot, job, "west");
    return;
  }
  if (!await mkyToVillage(bot, job) || !await mkyWalkVillage(bot, mkyAt(2801, 2756), "the king's door"))
    return;
  const said = await mkyTalk(bot, job, 1462, MKY_GUARD_OUT, "Elder Guard") ?? "";
  if (/as you wish/i.test(said))
    await Execution.delayUntil(() => mkyZone() === "palace", 6000);
  else if (/kruk/i.test(said))
    job.data.askedGuard = true;
}

async function mkyZoo(bot, job) {
  job.stage = "zoo";
  const here = localTile();
  if (!mkyWorn(MKY_AMULET)) {
    await mkyWear(MKY_AMULET);
    return;
  }
  const inCage = mkyInCage(here);
  if (mkyHas(MKY_MONKEY)) {
    // The minder lets a human out again.
    if (inCage && await mkyRoom(bot, 1) && await mkyDisguise(false))
      await mkyTalk(bot, job, 1469, here, "the Monkey Minder");
    return;
  }
  if (inCage) {
    if (await mkyRoom(bot, 1))
      await mkyTalk(bot, job, 1463, here, "a zoo monkey");
    return;
  }
  if (!await questTravel(bot, MKY_MINDER, 6, "Ardougne Zoo", 60))
    return;
  if (mkyAtCorner(localTile())) {
    await walkNear(MKY_MINDER, 0, false);
    return;
  }
  if (await mkyDisguise(true) && await mkyTalk(bot, job, 1469, MKY_MINDER, "the Monkey Minder") !== null)
    await Execution.delayUntil(() => mkyInCage(localTile()), 6000);
}

async function mkyKingChapter(bot, job, f) {
  const zone = mkyZone();
  // Everything here needs both disguises; a lost one is made again as in chapter two.
  if (!mkyHeld(MKY_AMULET) || !mkyHeld(MKY_GREEGREE)) {
    if (f.sigil && mkyHeld(MKY_SIGIL))
      return await mkyDemon(bot, job);
    if (zone === "world") {
      if (job.data.packedFor !== "atoll")
        return await mkyPack(bot, job, f, "atoll");
      await mkyToAtoll(bot, job);
    } else
      await mkyDisguiseChapter(bot, job, f);
    return "in_progress";
  }
  if (f.sigil && mkyHeld(MKY_SIGIL))
    return await mkyDemon(bot, job);
  if (f.mission && !f.rescued && !mkyHas(MKY_MONKEY)) {
    if (mkyAway(zone))
      await mkyHome(bot, job);
    else
      await mkyZoo(bot, job);
    return "in_progress";
  }
  if (mkyHas(MKY_MONKEY) && zone === "world" && mkyInCage(localTile())) {
    await mkyZoo(bot, job);
    return "in_progress";
  }
  if (!mkyOnAtoll(zone)) {
    if (zone === "world" && !mkyHas(MKY_MONKEY) && job.data.packedFor !== "atoll")
      return await mkyPack(bot, job, f, "atoll");
    await mkyToAtoll(bot, job);
    return "in_progress";
  }
  if (zone === "dungeon" || zone === "cavern" || zone === "crypt" || zone === "bridge" || zone === "upstairs") {
    await mkyToDock(bot, job);
    return "in_progress";
  }
  if (!await mkyDisguise(true))
    return "in_progress";
  if (f.alliance && !f.rescued) {
    await mkyPalace(bot, job);
    return "in_progress";
  }
  job.stage = f.sigil ? "lost_sigil" : "garkor_plan";
  if (f.sigil) { // Garkor has no spare; Waymottin beside Zooknock has
    if (zone !== "dungeon")
      await mkyZooknock(bot, job, f);
    else if (await mkyTunnel(bot, job, "Waymottin"))
      await mkyTalk(bot, job, 1424, mkyAt(2804, 9146), "Waymottin");
    return "in_progress";
  }
  if (zone === "palace" || zone === "kruk" || zone === "watchtower") {
    if (zone === "palace")
      await mkyToDock(bot, job);
    else
      await mkyCrossTowers(bot, job, "west");
    return "in_progress";
  }
  if (await mkyRoom(bot, 1) && await mkyToVillage(bot, job) && await mkyWalkVillage(bot, MKY_GARKOR, "Garkor")) {
    const said = await mkyTalk(bot, job, 1411, MKY_GARKOR, "Garkor") ?? "";
    if (/seek audience/i.test(said))
      job.data.alliance = true;
    if (mkyHas(MKY_SIGIL))
      job.data.sigil = true;
  }
  return "in_progress";
}

// ---- The demon --------------------------------------------------------------------------------------------
const MKY_BOWS = [[861, 50], [857, 40], [853, 30], [849, 20], [843, 5], [841, 1]]; // shortbows, best first, with their Ranged level
const MKY_ARROWS = [892, 890, 888, 886, 884, 882];
const MKY_DEMON_GAP = 4; // tiles; he reaches two

// One step of the fight with the bow. False when he is not to be seen.
async function mkyDemonBow(bot) {
  await questProtect("Protect from Magic");
  const demon = Npcs.query().where((n) => n.id === 1472).within(25).nearest();
  if (!demon || ChatDialog.isOpen())
    return false;
  await wearBowKit();
  if (await sustainQuestHp(bot, 0.5))
    return true;
  const here = localTile();
  bot.status = "Monkey Madness: shooting the Jungle Demon";
  if (gapTo(here, demon) < MKY_DEMON_GAP - 1) {
    // The nearest tile that is far enough and still has him in sight.
    const seen = new Set([mkyKey(here.x, here.z)]);
    const queue = [here];
    for (const at of queue) {
      const gap = gapTo(at, demon);
      if (gap >= MKY_DEMON_GAP && gap <= 6 && Reachability.lineOfSight(at, cornerOf(demon), demon.size ?? 3)) {
        await DirectNavigator.walkTo(at, 0, 4000);
        return true;
      }
      if (queue.length > 400)
        break;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const next = mkyAt(at.x + dx, at.z + dz, here.level ?? 0);
        const key = mkyKey(next.x, next.z);
        if (!seen.has(key) && Reachability.canStep(at, next)) {
          seen.add(key);
          queue.push(next);
        }
      }
    }
  }
  await interactAny(demon, ["Attack"]);
  await Execution.delayUntil(() => gapTo(localTile(), demon) < MKY_DEMON_GAP - 1 || Skills.hpFraction() < 0.5, 2400);
  return true;
}

async function mkyDemon(bot, job) {
  const zone = mkyZone();
  if (zone === "arena") {
    job.stage = "jungle_demon";
    if (Skills.hpFraction() < 0.3 && !bot.heldFood()) {
      await erTeleportOut(bot, MKY_NARNODE);
      job.data.packedFor = null;
    }
    if (await mkyDrinkPrayer(bot))
      return "in_progress";
    // Under Protect from Magic his wave spells do nothing at all, and he only strikes at whoever is within two tiles. So a bow
    // from further off wins without a scratch as long as the prayer lasts; a sword costs a level 70 bot its life.
    if (pickBowKit() && Prayer.points() > 0 && await mkyDemonBow(bot))
      return "in_progress";
    const fight = await questFightAndLoot(bot, { npcNames: ["Jungle Demon"], npcIds: [1472], anchorTile: localTile(), radius: 25, minFoodHp: 0.65, retreatHp: 0.2, protect: "Protect from Magic", needs: 0, label: "Jungle Demon (lvl 195)" });
    if (fight === "no_target") {
      job.journalDirty = true;
      await Execution.delayTicks(3);
    }
    return "in_progress";
  }
  if (mkyAway(zone)) {
    await mkyHome(bot, job);
    return "in_progress";
  }
  if (job.data.packedFor !== "demon")
    return await mkyPack(bot, job, { given: {} }, "demon");
  if (Skills.hpFraction() < 0.95 && bot.foodInPack() > 16 && await sustainQuestHp(bot, 0.95))
    return "in_progress";
  if (Skills.level("prayer") >= 43 && !Prayer.full() && (job.data.prayTries = (job.data.prayTries ?? 0) + 1) <= 6) {
    job.stage = "recharge_prayer";
    const altar = Locs.query().where((l) => l.actions().some((a) => /^pray/i.test(String(a ?? "")))).within(20).nearest();
    if (altar) {
      await interactAny(altar, ["Pray-at", "Pray"]);
      await Execution.delayUntil(() => Prayer.full(), 6000);
      return "in_progress";
    }
  }
  // Worn for ten ticks, the sigil takes us there from wherever we stand.
  job.stage = "wear_sigil";
  if (!mkyWorn(MKY_SIGIL) && !await questFitForFight(bot, { needs: 10 })) { // he waits on the other side
    job.data.packedFor = null;
    return "in_progress";
  }
  if (mkyWorn(MKY_SIGIL)) {
    if (await Execution.delayUntil(() => mkyZone() === "arena", 40000))
      return "in_progress";
    await Equipment.unequip("10th squad sigil");
    questNoteFailure(bot, job.data, "sigil", "Monkey Madness: the sigil did nothing");
    return "in_progress";
  }
  await interactAny(findQuestItem(MKY_SIGIL), ["Wear"]);
  await Execution.delayUntil(() => mkyZone() === "arena", 40000);
  return "in_progress";
}

// Out of the demon's hall: a teleport, else Garkor's word and Zooknock's spell. No door leads back to the atoll.
async function mkyLeaveArena(bot, job) {
  job.stage = "leave_arena";
  if (!Game.inCombat() && await erTeleportOut(bot, MKY_NARNODE))
    return;
  const near = (id) => Npcs.query().where((n) => n.id === id).within(25).nearest();
  const who = job.data.praised ? near(1426) : near(1412);
  if (!who) {
    job.data.praised = !job.data.praised;
    await Execution.delayTicks(4);
    return;
  }
  const said = await mkyTalk(bot, job, who.id, who.tile(), who.name);
  if (/speak to zooknock/i.test(said ?? ""))
    job.data.praised = true;
  if (job.data.praised)
    await Execution.delayUntil(() => mkyZone() !== "arena", 5000);
}

export const MONKEY_MADNESS_QUEST = {
  aioId: "monkeymadness",
  name: "Monkey Madness",
  allowCrossWwm: false,
  side: "west",
  noJournalAt: (t) => mkyZone(t) === "cutscene", // the journal window ends the scene, and only a new login gets us out of it
  isCommitted: (t) => mkyAway(mkyZone(t)) && mkyZone(t) !== "hangar",

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("monkeymadness");
    if (isQuestComplete(status))
      return "complete";
    const started = status !== "not_started";
    if (!started) {
      for (const q of ["the grand tree", "tree gnome village"]) {
        if (!bot.isQuestConfirmedComplete(q)) {
          bot.log(`Monkey Madness: ${q} is not complete - deferring`);
          return "abort_missing_prereq";
        }
      }
    }
    // The chapter titles are windows too; only the puzzle and the glider map are ours.
    const modal = questMainModal();
    if (modal !== -1 && modal !== MKY_PUZZLE_WINDOW && modal !== MKY_GLIDER_WINDOW && mkyZone() !== "cutscene")
      questCloseWindow(bot);
    if (mkyZone() === "cutscene") {
      await mkyCutscene(bot, job);
      return "in_progress";
    }
    if (ChatDialog.isOpen()) {
      await mkyRead(bot, job, "Monkey Madness");
      return "in_progress";
    }
    if (!started) {
      job.stage = "narnode_start";
      if (await mkyRoom(bot, 1) && await questTravel(bot, MKY_NARNODE, 5, "King Narnode"))
        await mkyTalk(bot, job, Npcs.query().name("King Narnode Shareen").within(12).nearest()?.id, MKY_NARNODE, "King Narnode");
      return "in_progress";
    }
    if (!job.journalText) {
      await mkyGuard(mkyZone());
      if (Game.inCombat())
        await sustainQuestHp(bot, 0.6);
      job.journalDirty = true;
      await Execution.delayTicks(2);
      return "in_progress";
    }
    const zone = mkyZone();
    if (await sustainQuestHp(bot, mkyOnAtoll(zone) ? 0.6 : null))
      return "in_progress";
    const f = mkyFacts(job);
    if (f.chapter >= 4) {
      job.stage = "report_to_narnode";
      if (mkyAway(zone))
        await mkyHome(bot, job);
      else if (await mkyRoom(bot, invCountById(995) > 0 ? 3 : 4) && await questTravel(bot, MKY_NARNODE, 5, "King Narnode"))
        await mkyTalk(bot, job, Npcs.query().name("King Narnode Shareen").within(12).nearest()?.id, MKY_NARNODE, "King Narnode");
      return "in_progress";
    }
    if (zone === "arena")
      return await mkyDemon(bot, job);
    // Died, or came back for something: the kit is not in the pack any more.
    const underWay = f.chapter > 1 || f.gaveOrders;
    if (zone === "world" && job.data.packedFor && !mkyHas(MKY_MONKEY) && ((bot.foodInPack() < 5 && bot.foodCount() > bot.foodInPack())
      || (job.data.packedFor === "demon" ? !mkyHeld(MKY_SIGIL) : underWay && mkyShort(bot, f))))
      job.data.packedFor = null;
    if (mkyOnAtoll(zone) && f.chapter === 2 && !job.data.retreat && mkyShort(bot, f)) {
      bot.log("Monkey Madness: part of the kit is missing - going home for it");
      job.data.retreat = true;
    }
    if (["village", "cell", "dungeon"].includes(zone))
      job.data.freshKit = false;
    if (["south", "village", "cell"].includes(zone) && f.chapter === 2 && !job.data.retreat && !mkyHeld(MKY_GREEGREE) && mkyLow(bot, job, zone)) {
      bot.log(`Monkey Madness: going home for food and prayer potions (${mkyMeals(bot)} food, ${mkyDoses()} doses left)`);
      job.data.wentUnseen = true;
      job.data.retreat = true;
    }
    // Out of food and hurt on the atoll: home for more, with whatever has been made so far.
    if (job.data.retreat || (mkyOnAtoll(zone) && !mkyDisguised() && !bot.heldFood() && Skills.hpFraction() < 0.5 && zone !== "cell")) {
      job.stage = "retreat";
      job.data.packedFor = null;
      job.data.retreat = !await mkyHome(bot, job);
      return "in_progress";
    }
    if (f.chapter === 1)
      return await mkyChapterOne(bot, job, f);
    if (f.chapter === 3)
      return await mkyKingChapter(bot, job, f);
    if (!mkyOnAtoll(zone)) {
      if (zone === "world" && job.data.packedFor !== "atoll")
        return await mkyPack(bot, job, f, "atoll");
      job.stage = "to_the_atoll";
      await mkyToAtoll(bot, job);
      return "in_progress";
    }
    if (mkyHas(MKY_GREEGREE))
      questSetProgress(job, 3); // the scene after it is only told in the journal
    else
      await mkyDisguiseChapter(bot, job, f);
    return "in_progress";
  },

  async onFinish(bot, job) {
    await questProtect(null);
    for (let i = 0; i < 80 && mkyAway(mkyZone()); i++) {
      try { await mkyHome(bot, job); } catch (err) { rethrowStop(err); break; }
    }
    await questLootGroundItems(bot, { ids: [1601, COINS_ID], radius: 3 }).catch(rethrowStop);
  }
};
