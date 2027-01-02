// src/quests/eadgar.js: Eadgar's Ruse — 1 QP, 11,000 Herblore xp and the Trollheim Teleport
// Stages, ids, tiles and dialogue from the 289 content (quest_eadgar, quest_troll, area_taverly/sanfew).
import { ChatDialog, Equipment, Execution, Game, GroundItems, Locs, Npcs, Prayer, Skills, Tile, Traversal } from "@rs2b0t/api";
import { chebyshevDist, interactAny, invCountById, invFree, isWithinTile, localTile, mountainSideOfTile, planarDist, rethrowStop, walkNear } from "../core/abiHelpers.js";
import { COINS_ID } from "../data/items.js";
import { isQuestComplete } from "../data/quests.js";
import { FALADOR_WEST_BANK } from "../data/world.js";
import { burthorpeGoTo, burthorpeZone, crossQuestObstacle } from "./deathplateau.js";
import { tsPray } from "./trollstronghold.js";
import { questMainModal, PROTECT_MISSILES, climbTransition, findQuestItem, findQuestLoc, questCloseWindow, questFightAndLoot, questNoteFailure, questPrepCombatAtBank, questProgress, questProtect, questSetProgress, questTravel, readQuestJournal, sustainQuestHp, questWalkedTo } from "./helpers.js";

// ---- Items (quest_eadgar.obj, quest_troll.obj, 289 obj pack) ---------------------------------------
const ER_GOUTWEED = 3261;
const ER_THISTLE = 3262;
const ER_DRIED = 3263;
const ER_GROUND = 3264;
const ER_POTION = 3265;
const ER_PARROT = 3266;
const ER_ROBE = 3267;
const ER_FAKE_MAN = 3268;
const ER_KEY = 3269;
const ER_ALCO = 3270;
const ER_CELL_KEY = 3137; // Cell key 2, carried by Berry
const ER_BOOTS = 3105;
const ER_LOGS = 1511;
const ER_CHICKEN = 2138;
const ER_GRAIN = 1947;
const ER_PINEAPPLE = 2114;
const ER_CHUNKS = 2116;
const ER_LIQUORS = [2015, 2019, 2021, 2017]; // vodka, gin, brandy, whisky
const ER_KNIFE = 946;
const ER_TINDERBOX = 590;
const ER_PESTLE = 233;
const ER_RANARR_UNF = 99; // shown as "Unfinished potion", like every other unf: go by id
const ER_RANARR = 257;
const ER_VIAL = 227;
const ER_KEEP_IDS = [
  ER_GOUTWEED, ER_THISTLE, ER_DRIED, ER_GROUND, ER_POTION, ER_PARROT, ER_ROBE, ER_FAKE_MAN, ER_KEY, ER_ALCO, ER_CELL_KEY, ER_BOOTS,
  ER_LOGS, ER_CHICKEN, ER_GRAIN, ER_PINEAPPLE, ER_CHUNKS, ...ER_LIQUORS, ER_KNIFE, ER_TINDERBOX, ER_PESTLE, ER_RANARR_UNF, ER_RANARR, ER_VIAL, COINS_ID
];
const ER_BOOTS_PRICE = 12;

// ---- Tiles (m45_57, m44_56, m44_157, m45_157, Taverley, Ardougne) ---------------------------------
const ER_SANFEW_GROUND = new Tile(2899, 3427, 0);
const ER_SANFEW = new Tile(2899, 3429, 1);
const ER_TEGID = new Tile(2913, 3417, 0);
const ER_TENZING = new Tile(2820, 3556, 0);
const ER_BURTHORPE = new Tile(2899, 3544, 0);
const ER_EADGAR = new Tile(2890, 10086, 2);
const ER_BURNTMEAT = new Tile(2844, 10057, 1);
const ER_DRAWERS = new Tile(2853, 10051, 1);
const ER_RACK = new Tile(2828, 10095, 0);
const ER_CELL_STAND = new Tile(2833, 10082, 0);
const ER_BERRY = new Tile(2832, 10083, 0);
const ER_STORE_DOOR_OUT = new Tile(2869, 10084, 0);
const ER_KNOCKOUT = new Tile(2865, 10088, 0); // where a storeroom guard's club drops us
const ER_CRATE = new Tile(2856, 10074, 0);
const ER_THISTLE_STAND = new Tile(2891, 3676, 0);
const ER_THISTLE_SPOTS = [new Tile(2883, 3670, 0), new Tile(2887, 3675, 0), new Tile(2891, 3676, 0), new Tile(2892, 3686, 0), new Tile(2902, 3674, 0)];
const ER_PETE = new Tile(2611, 3285, 0);
const ER_HATCH_STAND = new Tile(2610, 3287, 0);

const ER_LOC = { drawers: [3816], drawersOpen: [3817], rack: [3821], storeDoor: [3810], crate: [3822], hatch: [4043], cellDoor: [3765], fire: [2732] };
const ER_BURNTMEAT_ID = 1151;
const ER_BERRY_IDS = [1129, 1127]; // asleep, awake

// The storeroom crate behind three patrols (m44_157 local coordinates, after AIOQuester's patrol survey).
const ER_STORE_LEGS = [
  { guards: [1142, 1144, 1149], tiles: [[45, 44], [43, 44], [43, 38], [46, 38]] },
  { guards: [1146, 1149], tiles: [[46, 38], [45, 37], [45, 34], [43, 34], [43, 35]] },
  { guards: [1148], tiles: [[43, 35], [43, 34], [42, 34], [42, 28], [41, 28], [40, 27]] }
].map((leg) => ({ guards: leg.guards, tiles: leg.tiles.map(([x, z]) => new Tile(2816 + x, 10048 + z, 0)) }));

// ---- Journal (eadgar_journal.rs2) -------------------------------------------------------------------
// Each line below first appears at its stage and stays, struck through, ever after: newest first.
const ER_STAGES = [
  [100, /i've unlocked the storeroom/],
  [90, /key to the storeroom is in a/],
  [87, /i got eadgar's fake man/],
  [86, /i fetched the parrot back from the troll prison rack/],
  [85, /i made the troll potion and gave it to mad eadgar/],
  [80, /i gave eadgar everything he needed/],
  [70, /i still need to bring him/],
  [60, /i hid the parrot under the rack/],
  [50, /i got the parrot eadgar wanted/],
  [30, /mad eadgar has a plan/],
  [25, /the troll cook will tell me how to find goutweed/],
  [15, /i should ask the troll cook/],
  [10, /sanfew asked me to find him some goutweed/]
];

// ---- Dialogue ---------------------------------------------------------------------------------------
const ER_SANFEW_TALK = [/^have you any more work for me/i, /^i'll do it\./i, /^actually i don't need to speak to you\./i];
const ER_EADGAR_TALK = [/^i need to find some goutweed\./i, /^okay, i'll be right back\./i, /^more$/i, /^no thanks, eadgar\./i];
const ER_BURNTMEAT_TALK = [/^so, where can i get some goutweed\?/i, /^i'll be going now\./i];
const ER_TEGID_TALK = [/^sanfew won't be happy/i, /^you'll give me those robes right now/i];
const ER_PETE_WHEN = [/^when did you add it\?/i];
const ER_PETE_FEED = [/^what do you feed them\?/i];
const ER_TENZING_TALK = [/buy some climbing boots/i, /sounds good/i];
const ER_DICE = [/^dice the/i];
const ER_SAFE = [...ER_SANFEW_TALK, ...ER_EADGAR_TALK, ...ER_BURNTMEAT_TALK, ...ER_TEGID_TALK];

// ---- Where we are -----------------------------------------------------------------------------------
// Areas off the Burthorpe side, joined only by obstacles. Neighbours meet with no gap (as in trollstronghold.js).
const ER_AREAS = [
  ["ledge", 2833, 2859, 3613, 3628], ["gully", 2860, 2878, 3620, 3627], ["approach", 2879, 2896, 3618, 3623],
  ["arena", 2897, 2924, 3598, 3628], ["arena_north", 2900, 2919, 3629, 3643], ["trollheim", 2830, 2916, 3652, 3725],
  ["back_door", 2822, 2834, 3629, 3646], ["pass", 2890, 2920, 10010, 10045]
];

export function erZone(t = localTile()) {
  if (!t)
    return "burthorpe";
  const level = t.level ?? 0;
  if (t.x >= 2880 && t.x <= 2943 && t.z >= 10048 && t.z <= 10111)
    return level === 2 ? "cave" : "empty_cave"; // the entrance drops anyone into an empty room while Eadgar is locked up
  if (t.x >= 2815 && t.x <= 2870 && t.z >= 10040 && t.z <= 10120) {
    if (level === 2)
      return "upper";
    if (level === 1)
      return t.x >= 2848 && t.z >= 10104 ? "prison_stairs" : "middle";
    return t.x >= 2852 && t.z <= 10095 ? "store" : "prison";
  }
  const area = level === 0 ? ER_AREAS.find(([, x0, x1, z0, z1]) => t.x >= x0 && t.x <= x1 && t.z >= z0 && t.z <= z1) : null;
  if (area)
    return area[0];
  return burthorpeZone(t) === "path" ? "path" : "burthorpe";
}

export const erTrollLand = (zone) => zone !== "burthorpe";

// One obstacle per hop: [loc, the tile to use it from]. The edge from Trollheim into the stronghold is left out on
// purpose: the stronghold is reached by the back door, away from the thrower trolls.
const ER_EDGES = {
  path: { ledge: [{ ids: [3748], tile: new Tile(2857, 3612, 0), ops: ["Climb"], label: "rocks above the secret path" }, new Tile(2857, 3611, 0)] },
  ledge: {
    path: [{ ids: [3748], tile: new Tile(2857, 3612, 0), ops: ["Climb"], label: "rocks above the secret path" }, new Tile(2857, 3613, 0)],
    gully: [{ ids: [3790], tile: new Tile(2859, 3626, 0), ops: ["Climb"], label: "rocks east of the ledge" }, new Tile(2858, 3626, 0)],
    back_door: [{ ids: [3748], tile: new Tile(2833, 3628, 0), ops: ["Climb"], label: "rocks below the back exit" }, new Tile(2833, 3627, 0)]
  },
  gully: {
    ledge: [{ ids: [3791], tile: new Tile(2860, 3626, 0), ops: ["Climb"], label: "rocks west of the gully" }, new Tile(2861, 3626, 0)],
    approach: [{ ids: [3791], tile: new Tile(2878, 3622, 0), ops: ["Climb"], label: "rocks before the arena" }, new Tile(2877, 3622, 0)]
  },
  approach: {
    gully: [{ ids: [3790], tile: new Tile(2879, 3622, 0), ops: ["Climb"], label: "rocks before the arena" }, new Tile(2880, 3622, 0)],
    arena: [{ ids: [3782, 3783], tile: new Tile(2897, 3618, 0), ops: ["Open"], label: "troll arena entrance" }, new Tile(2896, 3618, 0)]
  },
  arena: {
    approach: [{ ids: [3782, 3783], tile: new Tile(2897, 3618, 0), ops: ["Open"], label: "troll arena entrance" }, new Tile(2897, 3618, 0)],
    arena_north: [{ ids: [3785, 3786], tile: new Tile(2916, 3629, 0), ops: ["Open"], label: "troll arena exit" }, new Tile(2916, 3628, 0)]
  },
  arena_north: {
    arena: [{ ids: [3785, 3786], tile: new Tile(2916, 3629, 0), ops: ["Open"], label: "troll arena exit" }, new Tile(2916, 3630, 0)],
    pass: [{ ids: [3757], tile: new Tile(2903, 3644, 0), ops: ["Enter"], tolerance: 2, label: "mountain pass cave (south)" }, new Tile(2904, 3643, 0)]
  },
  pass: {
    arena_north: [{ ids: [3758], tile: new Tile(2906, 10017, 0), ops: ["Exit"], tolerance: 2, label: "mountain pass south exit" }, new Tile(2907, 10019, 0)],
    trollheim: [{ ids: [3758], tile: new Tile(2906, 10036, 0), ops: ["Exit"], tolerance: 2, label: "mountain pass north exit" }, new Tile(2907, 10035, 0)]
  },
  trollheim: {
    pass: [{ ids: [3757], tile: new Tile(2907, 3652, 0), ops: ["Enter"], tolerance: 2, label: "mountain pass cave (north)" }, new Tile(2908, 3654, 0)],
    cave: [{ ids: [3759], tile: new Tile(2892, 3672, 0), ops: ["Enter"], tolerance: 2, label: "Mad Eadgar's cave entrance" }, new Tile(2893, 3671, 0)]
  },
  cave: { trollheim: [{ ids: [3760], tile: new Tile(2892, 10072, 2), ops: ["Exit"], tolerance: 2, label: "Mad Eadgar's cave exit" }, new Tile(2893, 10073, 2)] },
  empty_cave: { trollheim: [{ ids: [3760], tile: new Tile(2892, 10072, 0), ops: ["Exit"], tolerance: 2, label: "cave exit" }, new Tile(2893, 10073, 0)] },
  back_door: {
    ledge: [{ ids: [3748], tile: new Tile(2833, 3628, 0), ops: ["Climb"], label: "rocks below the back exit" }, new Tile(2833, 3629, 0)],
    prison: [{ ids: [3762], tile: new Tile(2827, 3647, 0), ops: ["Open"], tolerance: 2, label: "stronghold secret door" }, new Tile(2827, 3646, 0)]
  },
  prison: {
    back_door: [{ ids: [3761], tile: new Tile(2823, 10048, 0), ops: ["Open"], tolerance: 2, label: "stronghold back exit" }, new Tile(2824, 10050, 0)],
    prison_stairs: [{ ids: [3788], tile: new Tile(2852, 10106, 0), ops: ["Climb-up"], label: "prison stairs" }, new Tile(2851, 10105, 0)]
  },
  prison_stairs: {
    prison: [{ ids: [3789], tile: new Tile(2852, 10107, 1), ops: ["Climb-down"], label: "prison stairs" }, new Tile(2851, 10107, 1)],
    middle: [{ ids: [3780, 3781], tile: new Tile(2848, 10107, 1), ops: ["Unlock", "Open"], label: "prison door" }, new Tile(2849, 10107, 1)]
  },
  middle: {
    prison_stairs: [{ ids: [3780, 3781], tile: new Tile(2848, 10107, 1), ops: ["Unlock", "Open"], label: "prison door" }, new Tile(2847, 10107, 1)],
    store: [{ ids: [3789], tile: new Tile(2852, 10061, 1), ops: ["Climb-down"], label: "storeroom stairs" }, new Tile(2851, 10061, 1)],
    upper: [{ ids: [3788], tile: new Tile(2842, 10108, 1), ops: ["Climb-up"], label: "stronghold stairs (middle floor)" }, new Tile(2841, 10108, 1)]
  },
  store: { middle: [{ ids: [3788], tile: new Tile(2852, 10061, 0), ops: ["Climb-up"], label: "storeroom stairs" }, new Tile(2852, 10063, 0)] },
  upper: { middle: [{ ids: [3789], tile: new Tile(2843, 10108, 2), ops: ["Climb-down"], label: "stronghold stairs (upper floor)" }, new Tile(2842, 10107, 2)] }
};

// The next zone on the shortest way from `from` to `to`.
function erNextHop(from, to) {
  if (from === to)
    return null;
  if (from === "burthorpe")
    return "path";
  const prev = new Map([[from, null]]);
  const queue = [from];
  while (queue.length) {
    const z = queue.shift();
    const next = z === "path" ? { ...ER_EDGES.path, burthorpe: null } : ER_EDGES[z] ?? {};
    for (const n of Object.keys(next)) {
      if (prev.has(n))
        continue;
      prev.set(n, z);
      if (n === to) {
        let hop = n;
        while (prev.get(hop) !== from)
          hop = prev.get(hop);
        return hop;
      }
      queue.push(n);
    }
  }
  return null;
}

// ---- Items held -------------------------------------------------------------------------------------
const erHas = (id) => invCountById(id) > 0;
const erBanked = (bot, id) => bot.cachedBankOnly.get(id) ?? 0;
const erWornBoots = () => Equipment.items().some((i) => i?.id === ER_BOOTS);
const erOwns = (bot, id) => erHas(id) || erBanked(bot, id) > 0 || (id === ER_BOOTS && erWornBoots());
const erLiquor = () => ER_LIQUORS.find(erHas) ?? null;

// ---- Small actions ----------------------------------------------------------------------------------
// Answers only from `matchers`; an unknown menu ends the talk. Returns everything that was said.
export async function erDialog(bot, matchers = ER_SAFE, label = "Eadgar's Ruse", until = null) {
  await Execution.delayUntil(() => ChatDialog.isOpen(), 2500);
  const texts = [];
  for (let page = 0; page < 80; page++) {
    if (bot.hasUrgentQmInterrupt() || until?.())
      break;
    if (!ChatDialog.isOpen()) {
      await Execution.delayTicks(1);
      if (!ChatDialog.isOpen())
        break;
    }
    try {
      const said = ChatDialog.texts().join(" ");
      if (said && texts.at(-1) !== said) {
        texts.push(said);
        bot.noteObservedProgress(`dialogue:${said}`);
      }
    } catch { /* ignore */ }
    if (ChatDialog.canContinue()) {
      await ChatDialog.continue();
      await Execution.delayTicks(1);
      continue;
    }
    const options = ChatDialog.options();
    if (options.length === 0) {
      await Execution.delayTicks(1);
      continue;
    }
    let chosen = null;
    for (const re of matchers) {
      chosen = options.find((o) => re.test(String(o ?? "").trim()));
      if (chosen)
        break;
    }
    if (!chosen) {
      bot.log(`${label}: no planned answer in [${options.join(" | ")}] - stepping away`);
      const t = localTile();
      if (t)
        await walkNear(new Tile(t.x + 1, t.z, t.level ?? 0), 0, false);
      break;
    }
    await ChatDialog.chooseOption(chosen);
    texts.push(chosen);
    await Execution.delayTicks(2);
  }
  return texts.join(" ");
}

async function erTalk(bot, names, tile, matchers, label, radius = 10, until = null) {
  const npc = Npcs.query().name(...[names].flat()).withinOf(tile, radius).nearest();
  if (!npc) {
    if (!isWithinTile(tile, 3))
      await walkNear(tile, 2, false);
    return null;
  }
  bot.status = `Eadgar's Ruse: talking to ${npc.name || label}`;
  if (!await interactAny(npc, ["Talk-to"]))
    return null;
  if (!await Execution.delayUntil(() => ChatDialog.isOpen(), 9000))
    return "";
  return await erDialog(bot, matchers, label, until);
}

async function erUseOnNpc(bot, itemId, ids, tile, label, radius = 10) {
  const npc = Npcs.query().where((n) => !!n && ids.includes(n.id)).withinOf(tile, radius).nearest();
  const item = findQuestItem(itemId);
  if (!npc || !item) {
    if (!isWithinTile(tile, 3))
      await walkNear(tile, 2, false);
    return null;
  }
  await item.useOn(npc);
  await Execution.delayUntil(() => ChatDialog.isOpen() || !erHas(itemId), 8000);
  return ChatDialog.isOpen() ? await erDialog(bot, ER_SAFE, label) : "";
}

async function erLoc(bot, ids, stand, ops, label, tolerance = 4, itemId = null) {
  if (!isWithinTile(stand, 2) || (localTile()?.level ?? 0) !== (stand.level ?? 0)) {
    await walkNear(stand, 1, false);
    if (!questWalkedTo(bot, bot.activeJob?.data, stand, 3, label))
      return null;
  }
  const loc = findQuestLoc({ ids, tile: stand, tolerance });
  if (!loc)
    return null;
  bot.status = `Eadgar's Ruse: ${label}`;
  if (itemId !== null) {
    const item = findQuestItem(itemId);
    if (!item)
      return null;
    await item.useOn(loc);
  } else if (!await interactAny(loc, ops)) {
    return null;
  }
  await Execution.delayUntil(() => ChatDialog.isOpen(), 4000);
  return ChatDialog.isOpen() ? await erDialog(bot, ER_SAFE, label) : "";
}

async function erCombine(fromId, ontoId, productId) {
  const from = findQuestItem(fromId);
  const onto = findQuestItem(ontoId);
  if (!from || !onto)
    return false;
  await from.useOn(onto);
  await Execution.delayUntil(() => erHas(productId) || ChatDialog.isOpen(), 6000);
  if (ChatDialog.canContinue())
    await ChatDialog.continue();
  return await Execution.delayUntil(() => erHas(productId), 3000);
}

// ---- Getting about ----------------------------------------------------------------------------------
export async function erTeleportOut(bot, dest = FALADOR_WEST_BANK) {
  const tele = bot.bestAnyTeleportFor(dest, true);
  if (tele?.kind === "spell")
    return await bot.castSpellbookTeleport(tele.spellKey);
  if (tele?.kind === "jewelry")
    return await bot.rubTeleportJewelry(tele.familyKey, tele.destKey);
  return false;
}

const ER_PRAYER_DOSES = [2434, 139, 141, 143];

// Keep both exits covered before the scene changes, even while NPCs are unloaded.
// Conservative initial budgets for a round trip and a single return leg.
export async function erGuardThrowers(bot, job, zone, hop) {
  if (zone !== "trollheim" && hop !== "trollheim") {
    await questProtect(null);
    return true;
  }
  const minimum = zone === "pass" ? 24 : zone === "trollheim" ? 5 : 10;
  // One crossing takes two minutes and about 43 points: fill up before each, as far as a dose is not wasted.
  const level = Skills.level("prayer");
  const topUp = zone === "trollheim" ? 12 : Math.min(45, level - Math.floor(level / 4) - 6);
  if (Prayer.points() < topUp) {
    const potion = ER_PRAYER_DOSES.map((id) => findQuestItem(id)).find(Boolean);
    if (potion) {
      await interactAny(potion, ["Drink"]);
      await Execution.delayTicks(2);
      return false;
    }
  }
  if (zone !== "trollheim" && Prayer.points() < minimum) {
    job.data.prayAtAltar = true;
    bot.status = "Eadgar's Ruse: insufficient prayer for the crossing";
    if (zone === "pass")
      job.data.returnForPrayer = true;
    // Up here there is no altar. Without a potion or a teleport, waiting changes nothing: cross with what is left and eat.
    if (await erTeleportOut(bot) || zone === "pass" || bot.foodInPack() < 4) {
      await questProtect(null);
      return false;
    }
    if (!job.data.crossUnprotected)
      bot.log(`Eadgar's Ruse: ${Prayer.points()} prayer left and no way to recharge here - crossing on food`);
    job.data.crossUnprotected = true;
  } else if (zone !== "trollheim") {
    job.data.crossUnprotected = false;
  }
  await questProtect(Prayer.points() > 0 ? PROTECT_MISSILES : null);
  if (job.data.crossUnprotected)
    return true;
  if (Prayer.points() > 0 && Prayer.active(PROTECT_MISSILES))
    return true;
  bot.status = "Eadgar's Ruse: waiting for missile protection";
  if (zone === "trollheim" && !await erTeleportOut(bot)) {
    // Escape to the nearer entrance if prayer is lost outdoors.
    const exits = Object.values(ER_EDGES.trollheim);
    const here = localTile();
    const [door, stand] = exits.sort((a, b) => planarDist(here, a[1]) - planarDist(here, b[1]))[0];
    await crossQuestObstacle(bot, job, door, stand, (t) => erZone(t) !== zone);
  }
  return false;
}

// One step towards `target`; true once we stand in it.
export async function erGoZone(bot, job, target) {
  const zone = erZone();
  if (zone === target)
    return true;
  if (!await erGuardThrowers(bot, job, zone, erNextHop(zone, target)))
    return false;
  // Back from the zoo by boat, not over White Wolf Mountain on foot.
  if (zone === "burthorpe" && mountainSideOfTile(localTile()) === "west") {
    await questTravel(bot, ER_BURTHORPE, 8, "Burthorpe");
    return false;
  }
  if (zone === "burthorpe" || (target === "burthorpe" && zone === "path")) {
    await burthorpeGoTo(bot, job, zone === "burthorpe" ? "path" : "town");
    return erZone() === target;
  }
  const hop = erNextHop(zone, target);
  const link = hop ? ER_EDGES[zone]?.[hop] : null;
  if (!link) {
    if (hop === "burthorpe" || target === "burthorpe")
      await burthorpeGoTo(bot, job, "town");
    else
      questNoteFailure(bot, job.data, `route_${zone}_${target}`, `Eadgar's Ruse: no way from ${zone} to ${target}`);
    return erZone() === target;
  }
  // Rocks fly all along the path: short legs, so that the eating at the start of each step gets its turn.
  if (zone === "trollheim" && link[1] && !isWithinTile(link[1], 8)) {
    bot.status = `walking to ${link[0].label}`;
    await Traversal.walkResilient(link[1], { radius: 2, attempts: 1, timeoutMs: 6000 });
    return false;
  }
  await crossQuestObstacle(bot, job, link[0], link[1], (t) => erZone(t) !== zone);
  return erZone() === target;
}

// Walks to a tile in a zone, by way of the obstacles first.
async function erGoTo(bot, job, zone, tile, radius, label) {
  if (erZone() !== zone) {
    await erGoZone(bot, job, zone);
    return false;
  }
  if (isWithinTile(tile, radius) && (localTile()?.level ?? 0) === (tile.level ?? 0))
    return true;
  if (!await erGuardThrowers(bot, job, zone, zone))
    return false;
  bot.status = `Eadgar's Ruse: walking to ${label}`;
  await walkNear(tile, Math.min(2, radius), false);
  return isWithinTile(tile, radius);
}

// Back to Burthorpe: a teleport when one is held, otherwise every obstacle in turn.
async function erLeave(bot, job) {
  if (!erTrollLand(erZone()))
    return true;
  if (!await erTeleportOut(bot))
    await erGoZone(bot, job, "burthorpe");
  return !erTrollLand(erZone());
}

async function erAtSanfew(bot) {
  const here = localTile();
  if (here && (here.level ?? 0) === 1 && isWithinTile(ER_SANFEW, 10))
    return true;
  if (here && (here.level ?? 0) === 0 && isWithinTile(ER_SANFEW_GROUND, 10)) {
    await climbTransition(bot, { locNames: ["Staircase", "Stairs"], direction: "up", anchorTile: ER_SANFEW_GROUND, targetCheck: (t) => (t?.level ?? 0) === 1, radius: 8, label: "Sanfew's staircase" });
    return false;
  }
  if (here && (here.level ?? 0) > 0) {
    await bot.descendUpperFloorIfNeeded(ER_SANFEW_GROUND, true);
    return false;
  }
  await questTravel(bot, ER_SANFEW_GROUND, 3, "Sanfew in Taverley");
  return false;
}

// ---- Packing (at Falador West, like Troll Stronghold) ----------------------------------------------
// What the coming leg uses up or hands over. Quest items only come out of the bank; their givers will not make another.
function erNeeds(bot, job, stage) {
  const needs = [];
  const fromBank = (id) => {
    if (!erHas(id) && erBanked(bot, id) > 0)
      needs.push({ id, qty: 1 });
  };
  if (stage === 30 && !erOwns(bot, ER_PARROT)) {
    if (!erHas(ER_ALCO)) {
      needs.push(erOwns(bot, ER_CHUNKS) || !erOwns(bot, ER_PINEAPPLE) ? { id: ER_CHUNKS, qty: 1 } : { id: ER_PINEAPPLE, qty: 1 });
      if (!erOwns(bot, ER_CHUNKS) && erOwns(bot, ER_PINEAPPLE))
        needs.push({ id: ER_KNIFE, qty: 1 });
      needs.push({ id: ER_LIQUORS[0], anyOf: ER_LIQUORS, qty: 1 });
    }
  }
  if (stage === 30 || stage === 50)
    fromBank(ER_PARROT);
  if (stage === 60 || stage === 70) {
    const left = erScarecrowLeft(job, stage) ?? { logs: 0, chickens: 0, grain: 0, clothes: false };
    if (left.logs > 0)
      needs.push({ id: ER_LOGS, qty: 1 });
    if (left.chickens > 0)
      needs.push({ id: ER_CHICKEN, qty: left.chickens });
    if (left.grain > 0)
      needs.push({ id: ER_GRAIN, qty: left.grain });
    if (left.clothes)
      fromBank(ER_ROBE);
    // Only the robe left: the troll potion kit comes along, as the next stage is the thistle on the same mountain.
    if (stage === 70 && !left.logs && !left.chickens && !left.grain)
      erPotionKit(bot, needs);
  }
  if (stage === 80 && !erHas(ER_POTION)) {
    erPotionKit(bot, needs);
    for (const id of [ER_THISTLE, ER_DRIED, ER_GROUND])
      fromBank(id);
  }
  if (stage === 80)
    fromBank(ER_POTION);
  if (stage === 87)
    fromBank(ER_FAKE_MAN);
  if (stage === 90)
    fromBank(ER_KEY);
  if (!job.data.freed)
    fromBank(ER_CELL_KEY);
  return needs;
}

function erPotionKit(bot, needs) {
  if (!erHas(ER_GROUND) && !erHas(ER_DRIED)) {
    needs.push({ id: ER_TINDERBOX, qty: 1 });
    if (!findQuestLoc({ ids: ER_LOC.fire, tile: localTile(), tolerance: 12 }))
      needs.push({ id: ER_LOGS, qty: 1 });
  }
  if (!erHas(ER_GROUND))
    needs.push({ id: ER_PESTLE, qty: 1 });
  if (erOwns(bot, ER_RANARR_UNF) || !erOwns(bot, ER_RANARR))
    needs.push({ id: ER_RANARR_UNF, qty: 1 });
  else
    needs.push({ id: ER_RANARR, qty: 1 }, { id: ER_VIAL, qty: 1 });
}

const erMissing = (needs) => needs.filter((n) => (n.anyOf ?? [n.id]).reduce((s, id) => s + invCountById(id), 0) < n.qty);

// What the scarecrow still lacks. At stage 70 the journal lists it ("1 sheaf of grain", "10 sheaves of grains"); before
// that, all of it.
function erScarecrowLeft(job, stage) {
  if (stage !== 70)
    return { logs: 1, chickens: 5, grain: 10, clothes: false };
  const flat = String(job.journalText ?? "").toLowerCase().replace(/@\w{3}@/g, "").replace(/[|\s]+/g, " ");
  const at = flat.indexOf("i still need to bring him");
  if (at < 0)
    return null; // the journal has not caught up with the hand-in yet
  const tail = flat.slice(at);
  return {
    logs: /(?:^|\s)logs(?:\s|$)/.test(tail) ? 1 : 0,
    chickens: Number(/(\d+) raw chickens?/.exec(tail)?.[1] ?? 0),
    grain: Number(/(\d+) (?:sheaves of grains|sheaf of grain)/.exec(tail)?.[1] ?? 0),
    clothes: tail.includes("some dirty clothes")
  };
}

function erFoodFor(job, stage) {
  if (!job.data.freed)
    return 16; // Berry is a level 71 troll
  if (stage === 60 || stage === 70)
    return 6; // the scarecrow is sixteen slots of grain and chicken
  return 10;
}

async function erPack(bot, job, stage) {
  job.stage = "pack";
  if (!await erLeave(bot, job))
    return "in_progress";
  if (erZone() === "path" && !await burthorpeGoTo(bot, job, "town"))
    return "in_progress";
  const needs = erNeeds(bot, job, stage);
  for (const n of erMissing(needs)) {
    const have = (n.anyOf ?? [n.id]).reduce((s, id) => s + invCountById(id) + erBanked(bot, id), 0);
    if (have < n.qty) {
      bot.log(`Eadgar's Ruse: short of item ${n.id} (${have}/${n.qty})`);
      return "abort_missing_items";
    }
  }
  // Four crossings a trip without an altar in between: up to three potions, the full ones first.
  const doses = [];
  let vials = 3;
  for (const id of ER_PRAYER_DOSES) {
    const qty = Math.min(vials, invCountById(id) + erBanked(bot, id));
    if (qty > 0)
      doses.push({ id, qty });
    vials -= qty;
  }
  if (!doses.length && Skills.level("prayer") < 80) {
    bot.log("Eadgar's Ruse: no prayer potions left for the thrower trolls");
    return "abort_missing_items";
  }
  const prep = await questPrepCombatAtBank(bot, {
    bankTile: FALADOR_WEST_BANK,
    required: [...needs, ...doses, { id: COINS_ID, qty: Math.min(100, invCountById(COINS_ID) + erBanked(bot, COINS_ID)) }].filter((n) => n.qty > 0),
    forceEquipIds: [ER_BOOTS],
    optionalFood: erFoodFor(job, stage),
    minFood: job.data.freed ? 0 : 6,
    keepIds: ER_KEEP_IDS,
    label: "Eadgar's Ruse prep"
  });
  if (prep === "missing_items")
    return "abort_missing_items";
  if (prep !== "ready")
    return prep === "not_ready" ? "abort_not_ready" : "in_progress";
  job.data.packedFor = stage;
  job.data.prayAtAltar = true; // Protect from Missiles has to last the whole way up and down
  job.data.packedFood = erFoodFor(job, stage);
  return "in_progress";
}

async function erBoots(bot, job) {
  job.stage = "climbing_boots";
  if (erHas(ER_BOOTS)) {
    await Equipment.equip(findQuestItem(ER_BOOTS)?.name ?? "Climbing boots");
    await Execution.delayTicks(2);
    return "in_progress";
  }
  if (erBanked(bot, ER_BOOTS) > 0) {
    job.data.packedFor = null;
    return await erPack(bot, job, -1);
  }
  if (invCountById(COINS_ID) < ER_BOOTS_PRICE) {
    if (!await bot.withdrawCoinsAtNearestBank(ER_BOOTS_PRICE))
      return "abort_missing_items";
    return "in_progress";
  }
  if (erZone() === "burthorpe" && mountainSideOfTile(localTile()) === "west") { // by boat, not over the mountain
    await questTravel(bot, ER_BURTHORPE, 8, "Burthorpe");
    return "in_progress";
  }
  if (!ChatDialog.isOpen() && !await burthorpeGoTo(bot, job, "hut"))
    return "in_progress";
  // His menu comes back after every sale: stop at the first pair.
  const said = await erTalk(bot, "Tenzing", ER_TENZING, ER_TENZING_TALK, "Tenzing (climbing boots)", 6, () => erHas(ER_BOOTS));
  if (said !== null && !erHas(ER_BOOTS))
    questNoteFailure(bot, job.data, "boots", "Eadgar's Ruse: Tenzing's boots");
  return "in_progress";
}

// ---- Steps ------------------------------------------------------------------------------------------
async function erTalkEadgar(bot, job, matchers = ER_EADGAR_TALK) {
  job.stage = `eadgar_${job.data.lastStage ?? ""}`;
  if (!await erGoTo(bot, job, "cave", ER_EADGAR, 4, "Mad Eadgar"))
    return null;
  const said = await erTalk(bot, "Eadgar", ER_EADGAR, matchers, "Eadgar", 10);
  job.journalDirty = true;
  return said;
}

async function erTalkBurntmeat(bot, job, stage) {
  job.stage = stage === 87 ? "fake_man_for_burntmeat" : "talk_burntmeat";
  if (!await erGoTo(bot, job, "middle", ER_BURNTMEAT, 3, "Burntmeat's kitchen"))
    return;
  const said = stage === 87 && erHas(ER_FAKE_MAN)
    ? await erUseOnNpc(bot, ER_FAKE_MAN, [ER_BURNTMEAT_ID], ER_BURNTMEAT, "Burntmeat", 8)
    : await erTalk(bot, "Burntmeat", ER_BURNTMEAT, ER_BURNTMEAT_TALK, "Burntmeat", 8);
  if (said !== null && stage === 87 && erHas(2146))
    questSetProgress(job, 90);
  job.journalDirty = true;
}

// Troll Stronghold can be finished with Mad Eadgar still in his cell, and then his cave is empty.
async function erFreeEadgar(bot, job) {
  job.stage = "free_eadgar";
  if (erHas(ER_CELL_KEY)) {
    if (erZone() !== "prison") {
      await erGoZone(bot, job, "prison");
      return;
    }
    const freed = await crossQuestObstacle(bot, job, { ids: ER_LOC.cellDoor, tile: new Tile(2832, 10082, 0), ops: ["Unlock"], label: "Mad Eadgar's cell door" }, ER_CELL_STAND, () => !erHas(ER_CELL_KEY));
    if (freed) {
      job.data.freed = true;
      bot.log("Eadgar's Ruse: Mad Eadgar is free and on his way home");
    }
    return;
  }
  if (!await erGoTo(bot, job, "prison", ER_BERRY, 6, "Berry"))
    return;
  if (invFree() === 0)
    await bot.heldFood()?.interact("Eat");
  const loot = GroundItems.query().where((g) => !!g && g.id === ER_CELL_KEY).within(14).nearest();
  if (loot) {
    await interactAny(loot, ["Take"]);
    await Execution.delayUntil(() => erHas(ER_CELL_KEY), 4000);
    return;
  }
  const berry = Npcs.query().where((n) => !!n && ER_BERRY_IDS.includes(n.id)).withinOf(ER_BERRY, 14).nearest();
  // Only a sleeping Berry can be robbed; a failed try wakes him up and he has to be fought.
  if (berry && Skills.level("thieving") >= 30 && !Game.inCombat() && berry.actions().some((a) => /pickpocket/i.test(String(a ?? "")))) {
    bot.status = "Eadgar's Ruse: pickpocketing Berry";
    await interactAny(berry, ["Pickpocket"]);
    await Execution.delayUntil(() => erHas(ER_CELL_KEY) || Game.inCombat(), 3500);
    return;
  }
  const fight = await questFightAndLoot(bot, { npcNames: ["Berry"], npcIds: ER_BERRY_IDS, anchorTile: ER_BERRY, radius: 14, lootIds: [ER_CELL_KEY], minFoodHp: 0.6, retreatHp: 0.3, needs: 6, label: "Berry (lvl 71)" });
  if (fight === "retreat_low_hp")
    job.data.retreat = true;
}

async function erReadFreed(job) {
  if (job.data.freed !== undefined)
    return;
  const jr = await readQuestJournal("Troll Stronghold", 4500);
  if (jr.timedOut)
    return;
  job.data.freed = /rescued godric and mad eadgar|rescued mad eadgar/.test(jr.text.replace(/@\w{3}@/g, "").replace(/[|\s]+/g, " "));
}

async function erParrot(bot, job) {
  job.stage = "catch_parrot";
  if (erHas(ER_ALCO)) {
    if (!await questTravel(bot, ER_HATCH_STAND, 2, "the zoo aviary"))
      return;
    await erLoc(bot, ER_LOC.hatch, ER_HATCH_STAND, [], "baiting the aviary hatch", 3, ER_ALCO);
    await Execution.delayUntil(() => erHas(ER_PARROT), 4000);
    return;
  }
  if (!erHas(ER_CHUNKS) && erHas(ER_PINEAPPLE) && erHas(ER_KNIFE)) {
    job.stage = "dice_pineapple";
    await findQuestItem(ER_KNIFE)?.useOn(findQuestItem(ER_PINEAPPLE));
    await Execution.delayUntil(() => ChatDialog.isOpen(), 4000);
    await erDialog(bot, ER_DICE, "pineapple");
    await Execution.delayUntil(() => erHas(ER_CHUNKS), 3000);
    return;
  }
  if (!await questTravel(bot, ER_PETE, 4, "Parroty Pete at the zoo"))
    return;
  // The chunks only take the liquor once Pete has told both stories; neither is visible to us, so ask both each time.
  if (!job.data.peteWhen || !job.data.peteFeed) {
    const which = job.data.peteWhen ? ER_PETE_FEED : ER_PETE_WHEN;
    const said = await erTalk(bot, "Parroty Pete", ER_PETE, which, "Parroty Pete", 8);
    if (said !== null && /vodka/i.test(said))
      job.data.peteWhen = true;
    if (said !== null && /pineapple chunks/i.test(said))
      job.data.peteFeed = true;
    return;
  }
  const liquor = erLiquor();
  if (!liquor || !erHas(ER_CHUNKS)) {
    job.data.packedFor = null;
    return;
  }
  if (!await erCombine(ER_CHUNKS, liquor, ER_ALCO)) {
    job.data.peteWhen = false;
    job.data.peteFeed = false;
  }
}

// Pick a thistle, dry it over a fire we light, grind it, mix it into the ranarr potion.
async function erTrollPotion(bot, job) {
  if (erHas(ER_GROUND)) {
    job.stage = "mix_troll_potion";
    if (!erHas(ER_RANARR_UNF) && erHas(ER_RANARR) && erHas(ER_VIAL)) {
      await erCombine(ER_RANARR, ER_VIAL, ER_RANARR_UNF);
      return;
    }
    if (!await erCombine(ER_RANARR_UNF, ER_GROUND, ER_POTION))
      await erCombine(ER_GROUND, ER_RANARR_UNF, ER_POTION);
    return;
  }
  if (erHas(ER_DRIED)) {
    job.stage = "grind_thistle";
    await erCombine(ER_PESTLE, ER_DRIED, ER_GROUND);
    return;
  }
  if (erHas(ER_THISTLE)) {
    job.stage = "dry_thistle";
    let fire = Locs.query().where((l) => !!l && ER_LOC.fire.includes(l.id)).within(4).nearest();
    if (!fire) {
      if (!erHas(ER_LOGS) || !erHas(ER_TINDERBOX)) {
        job.data.packedFor = null;
        return;
      }
      // A tile that already holds a loc takes no fire; move a step and try again.
      const tries = questNoteFailure(bot, job.data, "fire", "Eadgar's Ruse: lighting a fire");
      if (tries > 1) {
        const t = localTile();
        if (t)
          await walkNear(new Tile(t.x + (tries % 3) - 1, t.z + 1, 0), 0, false);
      }
      await findQuestItem(ER_TINDERBOX).useOn(findQuestItem(ER_LOGS));
      await Execution.delayUntil(() => !!Locs.query().where((l) => !!l && ER_LOC.fire.includes(l.id)).within(3).nearest(), 15000);
      fire = Locs.query().where((l) => !!l && ER_LOC.fire.includes(l.id)).within(4).nearest();
      if (!fire)
        return;
    }
    await findQuestItem(ER_THISTLE).useOn(fire);
    await Execution.delayUntil(() => erHas(ER_DRIED) || ChatDialog.isOpen(), 6000);
    if (ChatDialog.isOpen())
      await erDialog(bot, [/dry|cook/i], "drying the thistle");
    await Execution.delayUntil(() => erHas(ER_DRIED), 3000);
    return;
  }
  job.stage = "pick_thistle";
  if (!await erGoTo(bot, job, "trollheim", ER_THISTLE_STAND, 6, "the troll thistles"))
    return;
  if (invFree() === 0)
    await bot.heldFood()?.interact("Eat");
  const thistle = Npcs.query().name("Thistle").within(16).nearest();
  if (!thistle) {
    const spot = ER_THISTLE_SPOTS[(job.data.thistleSpot = ((job.data.thistleSpot ?? 0) + 1) % ER_THISTLE_SPOTS.length)];
    await walkNear(spot, 2, false);
    return;
  }
  await interactAny(thistle, ["Pick"]);
  await Execution.delayUntil(() => erHas(ER_THISTLE), 6000);
}

// Three patrols cross the way to the crate. Each leg is run only while its guards are clear of every tile on it;
// a club in the head costs up to 6 hitpoints and drops us back at the start.
async function erGoutweed(bot, job) {
  job.stage = "goutweed_crate";
  const here = localTile();
  if (!here)
    return;
  if (isWithinTile(ER_CRATE, 1)) {
    const crate = findQuestLoc({ ids: ER_LOC.crate, tile: ER_CRATE, tolerance: 1 });
    if (crate) {
      if (invFree() === 0)
        await bot.heldFood()?.interact("Eat");
      await interactAny(crate, ["Search"]);
      await Execution.delayUntil(() => erHas(ER_GOUTWEED), 4000);
      if (ChatDialog.canContinue())
        await ChatDialog.continue();
    }
    return;
  }
  if (Math.round(Skills.hpFraction() * Skills.level("hitpoints")) <= 7 && !bot.heldFood()) {
    bot.status = "Eadgar's Ruse: resting before the storeroom run";
    await Execution.delayTicks(10);
    return;
  }
  const at = ER_STORE_LEGS.findIndex((leg) => leg.tiles.slice(0, -1).some((t) => chebyshevDist(here, t) === 0));
  if (at < 0) {
    // Not on a leg yet: walk to the start of the first one.
    await walkNear(ER_STORE_LEGS[0].tiles[0], 0, false);
    return;
  }
  const leg = ER_STORE_LEGS[at];
  const clear = () => leg.guards.every((id) => {
    const g = Npcs.query().where((n) => !!n && n.id === id).within(20).nearest();
    return !g || leg.tiles.every((t) => chebyshevDist(g.tile(), t) > 2);
  });
  bot.status = `Eadgar's Ruse: waiting for the storeroom patrol (leg ${at + 1}/3)`;
  await Execution.delayUntil(clear, 20000);
  await walkNear(leg.tiles.at(-1), 0, false);
}

async function erStoreroom(bot, job) {
  job.stage = "storeroom_door";
  if (!await erGoTo(bot, job, "store", ER_STORE_DOOR_OUT, 1, "the storeroom door"))
    return;
  const said = await erLoc(bot, ER_LOC.storeDoor, ER_STORE_DOOR_OUT, ["Open"], "unlocking the storeroom", 2);
  if (said !== null && await Execution.delayUntil(() => !erHas(ER_KEY), 3000))
    questSetProgress(job, 100);
}

async function erDrawers(bot, job) {
  job.stage = "kitchen_drawers";
  if (!await erGoTo(bot, job, "middle", ER_DRAWERS, 2, "the kitchen drawers"))
    return;
  if (invFree() === 0)
    await bot.heldFood()?.interact("Eat");
  const open = findQuestLoc({ ids: ER_LOC.drawersOpen, tile: ER_DRAWERS, tolerance: 4 });
  if (!open) {
    const shut = findQuestLoc({ ids: ER_LOC.drawers, tile: ER_DRAWERS, tolerance: 4 });
    if (shut)
      await interactAny(shut, ["Open"]);
    await Execution.delayUntil(() => !!findQuestLoc({ ids: ER_LOC.drawersOpen, tile: ER_DRAWERS, tolerance: 4 }), 4000);
    return;
  }
  await interactAny(open, ["Search"]);
  if (!await Execution.delayUntil(() => erHas(ER_KEY), 4000) && questNoteFailure(bot, job.data, "drawers", "Eadgar's Ruse: kitchen drawers") >= 4)
    job.data.packedFor = null; // the key may sit in the bank after all
}

// ---- The quest -----------------------------------------------------------------------------------------
export const EADGARS_RUSE_QUEST = {
  aioId: "eadgar",
  name: "Eadgar's Ruse",
  // Parroty Pete's aviary is in Ardougne; questTravel takes the boats across, and a run that dies or restarts
  // over there must be allowed to come back.
  allowCrossWwm: false, // Fishing Contest comes first, so both sides are reached by the dwarves' tunnel
  side: "both",
  noJournalAt: (t) => !t || erZone(t) === "trollheim",
  isCommitted: (t) => erTrollLand(erZone(t)) && erZone(t) !== "path",

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("eadgar");
    if (isQuestComplete(status))
      return "complete";
    if (Skills.level("prayer") < 43)
      return "abort_not_ready";
    const started = status !== "not_started";
    if (!started) {
      for (const q of ["druidic ritual", "troll stronghold", "death plateau"]) {
        if (!bot.isQuestConfirmedComplete(q)) {
          bot.log(`Eadgar's Ruse: prerequisite quest ${q} is not complete — deferring`);
          return "abort_missing_prereq";
        }
      }
      if (Skills.level("herblore") < 31 || Skills.level("agility") < 15) {
        bot.log("Eadgar's Ruse: needs Herblore 31 and Agility 15");
        return "abort_not_ready";
      }
    }
    if (!localTile())
      return "in_progress";
    const zone = erZone();
    // Food first: without prayer the guard step ends the turn, and nothing after it would eat.
    if (zone === "trollheim" && (await sustainQuestHp(bot, 0.75) || !await erGuardThrowers(bot, job, zone, zone)))
      return "in_progress";
    if (zone !== "trollheim" && Prayer.active(PROTECT_MISSILES))
      await questProtect(null);
    if (job.data.returnForPrayer) {
      if (zone !== "burthorpe") {
        await erLeave(bot, job);
        return "in_progress";
      }
      job.data.returnForPrayer = false;
      job.data.prayTries = 0;
    }
    if (questMainModal() !== -1)
      questCloseWindow(bot);
    if (ChatDialog.isOpen()) {
      await erDialog(bot, ER_SAFE, "Eadgar's Ruse");
      job.journalDirty = true;
      return "in_progress";
    }
    if (await sustainQuestHp(bot, zone === "trollheim" ? 0.75 : null))
      return "in_progress";
    if (zone === "empty_cave" && job.data.freed) {
      bot.log("Eadgar's Ruse: Mad Eadgar's cave is empty - he is still in his cell");
      job.data.freed = false;
    }
    await erReadFreed(job);
    if (job.data.freed === undefined)
      return "in_progress";

    const floor = erHas(ER_GOUTWEED) ? 100 : erHas(ER_KEY) ? 90 : erHas(ER_FAKE_MAN) ? 87 : erHas(ER_POTION) ? 80 : 10;
    const stage = started ? questProgress(job, ER_STAGES, floor) : 0;
    job.data.lastStage = stage;

    // Low on health with nothing to eat: out, and restock.
    if (job.data.retreat || (erTrollLand(zone) && !bot.heldFood() && Skills.hpFraction() < 0.4)) {
      job.stage = "retreat";
      job.data.packedFor = null;
      if (await erLeave(bot, job))
        job.data.retreat = false;
      return "in_progress";
    }

    // Goutweed in hand finishes it, wherever it was picked.
    if (stage >= 100 && erHas(ER_GOUTWEED)) {
      job.stage = "sanfew_finish";
      if (erTrollLand(zone)) {
        await erLeave(bot, job);
        return "in_progress";
      }
      if (await erAtSanfew(bot))
        await erTalk(bot, "Sanfew", ER_SANFEW, ER_SANFEW_TALK, "Sanfew", 8);
      job.journalDirty = true;
      return "in_progress";
    }

    // Off the mountain: boots, and a pack for the leg ahead.
    if (!erTrollLand(zone)) {
      // The rocks above the secret path want them; Sanfew, the zoo and Tegid do not.
      const climbing = !(stage === 0 && job.data.freed) && !(stage === 30 && !erHas(ER_PARROT));
      if (climbing && (!erOwns(bot, ER_BOOTS) || !erWornBoots()))
        return await erBoots(bot, job);
      const missing = erMissing(erNeeds(bot, job, stage));
      const foodLow = bot.foodInPack() < Math.min(erFoodFor(job, stage), climbing ? 6 : 3) && bot.foodCount() > 0;
      if (missing.length > 0 || foodLow || (job.data.packedFor !== stage && (stage !== 0 || !job.data.freed) && stage !== 100))
        return await erPack(bot, job, stage);
      if (climbing && job.data.prayAtAltar && zone === "burthorpe" && mountainSideOfTile(localTile()) !== "west") {
        job.stage = "recharge_prayer";
        await tsPray(bot, job);
        return "in_progress";
      }
    } else if (stage !== 100 && erMissing(erNeeds(bot, job, stage)).length > 0) {
      // Up here without what the next step uses: down to the bank. (The robe has its own trip below.)
      job.stage = "down_for_supplies";
      job.data.packedFor = null;
      await erLeave(bot, job);
      return "in_progress";
    }

    if (!job.data.freed) {
      await erFreeEadgar(bot, job);
      return "in_progress";
    }

    if (stage === 0) {
      job.stage = "sanfew_start";
      if (erTrollLand(zone)) {
        await erLeave(bot, job);
        return "in_progress";
      }
      if (await erAtSanfew(bot)) {
        const said = await erTalk(bot, "Sanfew", ER_SANFEW, ER_SANFEW_TALK, "Sanfew", 8);
        if (said !== null && /thank you, adventurer/i.test(said))
          questSetProgress(job, 10);
        job.journalDirty = true;
      }
      return "in_progress";
    }

    if (stage === 10 || stage === 20 || stage === 25 || stage === 86) {
      await erTalkEadgar(bot, job);
      return "in_progress";
    }
    if (stage === 15 || stage === 87) {
      if (stage === 87 && !erHas(ER_FAKE_MAN)) {
        await erTalkEadgar(bot, job); // "No. I lost it." gets another
        return "in_progress";
      }
      await erTalkBurntmeat(bot, job, stage);
      return "in_progress";
    }
    if (stage === 30) {
      if (!erHas(ER_PARROT)) {
        if (erTrollLand(zone)) {
          await erLeave(bot, job);
          return "in_progress";
        }
        await erParrot(bot, job);
        return "in_progress";
      }
      await erTalkEadgar(bot, job);
      return "in_progress";
    }
    if (stage === 50) {
      job.stage = "hide_parrot";
      if (!erHas(ER_PARROT)) {
        await erTalkEadgar(bot, job); // he caught the one that flew off
        return "in_progress";
      }
      if (!await erGoTo(bot, job, "prison", ER_RACK, 2, "the torture rack"))
        return "in_progress";
      await erLoc(bot, ER_LOC.rack, ER_RACK, [], "hiding the parrot under the rack", 2, ER_PARROT);
      if (!erHas(ER_PARROT))
        questSetProgress(job, 60);
      return "in_progress";
    }
    if (stage === 60 || stage === 70) {
      // Tegid parts with a robe only at stage 70, and only while none is held or banked.
      if (stage === 70 && erScarecrowLeft(job, stage)?.clothes && !erOwns(bot, ER_ROBE)) {
        job.stage = "tegid_robe";
        if (erTrollLand(zone)) {
          await erLeave(bot, job);
          return "in_progress";
        }
        if (await questTravel(bot, ER_TEGID, 4, "Tegid"))
          await erTalk(bot, "Tegid", ER_TEGID, ER_TEGID_TALK, "Tegid", 8);
        return "in_progress";
      }
      const said = await erTalkEadgar(bot, job);
      if (said !== null)
        job.data.packedFor = null; // whatever is still owed is read from the journal next
      return "in_progress";
    }
    if (stage === 80) {
      if (!erHas(ER_POTION)) {
        await erTrollPotion(bot, job);
        return "in_progress";
      }
      await erTalkEadgar(bot, job);
      return "in_progress";
    }
    if (stage === 85) {
      job.stage = "fetch_parrot";
      if (!await erGoTo(bot, job, "prison", ER_RACK, 2, "the torture rack"))
        return "in_progress";
      if (invFree() === 0)
        await bot.heldFood()?.interact("Eat");
      await erLoc(bot, ER_LOC.rack, ER_RACK, ["Search"], "searching the rack", 2);
      if (erHas(ER_PARROT))
        questSetProgress(job, 86);
      return "in_progress";
    }
    if (stage === 90) {
      if (!erHas(ER_KEY)) {
        await erDrawers(bot, job);
        return "in_progress";
      }
      await erStoreroom(bot, job);
      return "in_progress";
    }
    // 100: the door is open for good; the crate is behind the patrols.
    const hereStore = localTile();
    if (erZone() !== "store" || !hereStore || hereStore.x < 2855 || hereStore.x > 2868 || hereStore.z < 10073 || hereStore.z > 10093) {
      job.stage = "to_the_storeroom";
      if (await erGoTo(bot, job, "store", ER_STORE_DOOR_OUT, 1, "the storeroom door"))
        await erLoc(bot, ER_LOC.storeDoor, ER_STORE_DOOR_OUT, ["Open"], "opening the storeroom", 2);
      return "in_progress";
    }
    await erGoutweed(bot, job);
    return "in_progress";
  },

  async onFinish(bot, job) {
    for (let i = 0; i < 20 && erTrollLand(erZone()); i++) {
      try { await erLeave(bot, job); } catch (err) { rethrowStop(err); break; }
    }
    if (localTile() && erZone() !== "trollheim")
      await questProtect(null);
  }
};
