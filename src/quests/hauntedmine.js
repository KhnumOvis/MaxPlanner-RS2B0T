// src/quests/hauntedmine.js: Haunted Mine — 2 QP, 22,000 Strength xp and the Salve shard
// Written from the 289 server scripts (quest_hauntedmine) and the m53_50, m53_150, m42-43_69-71 maps; played
// from start to finish on the local 289 server.
import { ChatDialog, DirectNavigator, Execution, Game, Inventory, Locs, Npcs, Reachability, Skills, Tile, reader } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isWithinTile, localTile, rethrowStop, walkNear } from "../core/abiHelpers.js";
import { dsStrikePack, isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { PROTECT_MISSILES, findQuestItem, findQuestLoc, hmListen, questClearFailure, questCloseWindow, questFightAndLoot, questFitForFight, questMainModal, questNoteFailure, questPrepCombatAtBank, questPressButton, questProgress, questProtect, questSetProgress, sustainQuestHp, questWalkedTo } from "./helpers.js";
import { bestSafespotSpell, shedMetalArmour } from "./safespot.js";

// ---- Items (hauntedmine.obj, 289 obj pack) -----------------------------------------------------------
const HM_LIFT_KEY = 4078; // Zealot's key
const HM_FUNGUS = 4075; // crumbles to ashes on the way out, on a teleport and on death
const HM_CRYSTAL_KEY = 4077; // Crystal-mine key
const HM_SHARD = 4082; // Salve shard
const HM_CHISEL = 1755;
const HM_MAGIC = 13; // spells nearly always hit, as the ghost has no Magic level to resist with
const HM_BOLTS = [{ id: 562, qty: 60 }, { id: 556, qty: 200 }, { id: 554, qty: 260 }]; // Fire Bolt: some 17 casts
const HM_BOLTS_LEAST = [{ id: 562, qty: 25 }, { id: 556, qty: 75 }, { id: 554, qty: 100 }];
const HM_AIR = 556;
const HM_JUNK = [592, 4073]; // ashes of a fungus, a damp tinderbox
const HM_KEEP = [HM_LIFT_KEY, HM_FUNGUS, HM_CRYSTAL_KEY, HM_SHARD, HM_CHISEL];

// ---- NPCs (hauntedmine.npc) -------------------------------------------------------------------------
const HM_ZEALOT = new Tile(3444, 3258, 0);
const HM_BOSS = 1540; // Treus Dayth, attackable
const HM_BOSS_FADED = 1541; // "Ghost" while he moves between his six spots
const HM_BOSS_KEY = 1543; // "Innocent looking key"
const HM_BOSS_KEY_TILE = new Tile(2788, 4455, 0);

// ---- The cart puzzle (hauntedmine_points.rs2) ----------------------------------------------------------
// The points are bits of a server-only varp, set at random by the first look at the panel. The cart reaches
// the far end only with b=1, d=0, a=1, c=0, j=0; with b=1, d=0, a=0 it comes back; anything else sinks it.
// The five levers that matter, in bit order b, d, a, c, j: [lever loc id, tile].
const HM_LEVERS = [[4950, new Tile(2785, 4517, 0)], [4953, new Tile(2786, 4515, 0)], [4951, new Tile(2784, 4517, 0)], [4952, new Tile(2786, 4517, 0)], [4956, new Tile(2769, 4533, 0)]];
const HM_PANEL = { ids: [4949], tile: new Tile(2769, 4522, 0), tolerance: 0 };
const HM_PANEL_STAND = new Tile(2768, 4521, 0);
const HM_PANEL_WINDOW = 11485; // hauntedmine_controls
const HM_PANEL_SEND = 11708; // hauntedmine_controls:com_222
const HM_START_CART = { ids: [4974], tile: new Tile(2778, 4506, 0), tolerance: 0 };
const HM_START_CART_STAND = new Tile(2777, 4505, 0);
const HM_END_CART = { ids: [4974], tile: new Tile(2774, 4537, 0), tolerance: 0 };
const HM_END_CART_STAND = new Tile(2773, 4537, 0);
const HM_FUNGUS_LOCS = [4932, 4933];
// Twelve of the eighteen around there stand in the water where no dry tile touches them, and one of those is often the nearest.
const HM_FUNGUS_DRY = [[2781, 4488], [2782, 4493], [2782, 4494], [2791, 4496], [2793, 4493], [2793, 4494]];
const HM_FUNGUS_TILE = new Tile(2784, 4489, 0);
const HM_VALVE = { ids: [4924], tile: new Tile(2808, 4496, 0), tolerance: 0 };
const HM_VALVE_STAND = new Tile(2807, 4496, 0);
const HM_CHISEL_CRATE = { ids: [4975], tile: new Tile(2800, 4500, 0), tolerance: 0 };
const HM_CHISEL_CRATE_STAND = new Tile(2799, 4499, 0);
const HM_CRYSTALS = [4926, 4927, 4928];
const HM_CRYSTAL_TILE = new Tile(2788, 4429, 0);
const HM_CRYSTALS_WALLED = [[2792, 4423], [2794, 4424], [2796, 4437]]; // nobody gets beside these
const hmIsOneOf = (loc, spots) => spots.some(([x, z]) => loc.tile().x === x && loc.tile().z === z);
const HM_REWARD_DOOR_STAND = new Tile(2772, 4450, 0); // the door only counts when opened from 2772-2773,4449-4450

const hmOutcome = (s) => (!(s & 1) || (s & 2) ? "sink" : !(s & 4) ? "back" : (s & 8) || (s & 16) ? "sink" : "win");
const HM_WIN = 1 | 4;

// ---- Where we are -----------------------------------------------------------------------------------
// The mine is a set of pockets joined only by ladders, cart tunnels, a lift and stairs. Pockets that share a map
// square are told apart by which anchor tile the client can walk to.
const HM_ZONES = {
  out: null,
  ledge: { anchor: new Tile(3441, 3232, 0) }, // behind the cart on the track, with the secondary entrance
  ridge: { anchor: new Tile(3428, 3244, 0) }, // the ridge above, reached only from inside
  p: { anchor: new Tile(3419, 9636, 0) }, // upper tunnels: secondary entrance, first back entrance, ladder down
  q: { anchor: new Tile(3416, 9622, 0) }, // second back entrance and its ladder
  r: { anchor: new Tile(2796, 4588, 0) },
  s: { anchor: new Tile(2796, 4569, 0) },
  e: { anchor: new Tile(2727, 4500, 0) },
  f: { anchor: new Tile(2716, 4518, 0) },
  a: { anchor: new Tile(2782, 4506, 0) }, // fungus, points levers, panel and the start cart
  b: { anchor: new Tile(2775, 4538, 0) }, // the end cart
  c: { anchor: new Tile(2803, 4509, 0) }, // the lift, its valve and the chisel crates
  d: { anchor: new Tile(2765, 4500, 0) },
  nook: { anchor: new Tile(2795, 4529, 0) }, // one walled-in tile beside the ladder up from c: where its top's west side leads
  lift: { anchor: new Tile(2723, 4438, 0) }, // the flooded level the lift drops into
  dark: { anchor: new Tile(2725, 4563, 0) },
  west: { anchor: new Tile(2767, 4453, 0) }, // west stairs up: the crystal-room door
  east: { anchor: new Tile(2806, 4455, 0) }, // east stairs up: the boss door
  boss: { anchor: new Tile(2788, 4454, 0) },
  crystals: { anchor: new Tile(2784, 4435, 0) }
};
const hmRegion = (x0, x1, z0, z1, zones, surface = false) => ({ x0, x1, z0, z1, zones, surface });
const HM_REGIONS = [
  hmRegion(3420, 3450, 3218, 3265, ["ledge", "ridge"], true),
  hmRegion(3392, 3455, 9600, 9663, ["p", "q"]),
  hmRegion(2752, 2815, 4544, 4607, ["r", "s"]),
  hmRegion(2688, 2751, 4480, 4543, ["e", "f"]),
  hmRegion(2752, 2815, 4480, 4543, ["a", "b", "c", "d", "nook"]),
  hmRegion(2688, 2751, 4416, 4479, ["lift"]),
  hmRegion(2688, 2751, 4544, 4607, ["dark"]),
  hmRegion(2752, 2815, 4416, 4479, ["boss", "crystals", "west", "east"])
];

const hmReach = (t) => {
  try {
    return Reachability.canReach(t, { adjacentOk: true });
  } catch (err) {
    rethrowStop(err);
    return false;
  }
};

function hmZone(t = localTile()) {
  if (!t || (t.level ?? 0) !== 0)
    return t ? "world" : "unknown";
  const region = HM_REGIONS.find((r) => t.x >= r.x0 && t.x <= r.x1 && t.z >= r.z0 && t.z <= r.z1);
  if (!region)
    return "world";
  const zones = region.zones;
  if (zones.length === 1)
    return zones[0];
  const hit = zones.find((z) => hmReach(HM_ZONES[z].anchor));
  if (hit)
    return hit;
  if (region.surface)
    return "world"; // the surface box also holds the track in front of the cart
  // On a ladder or stairs tile nothing may read as reachable: take the pocket whose anchor is closest.
  const d = (z) => Math.max(Math.abs(HM_ZONES[z].anchor.x - t.x), Math.abs(HM_ZONES[z].anchor.z - t.z));
  return [...zones].sort((a, b) => d(a) - d(b))[0];
}

const hmInMine = (z) => !["world", "ledge", "ridge", "unknown"].includes(z);

// Each hop: [loc ids, loc tile, op, tile to stand on, condition].
function hmEdges(p, job) {
  // Below stage 8 the stairs need a glowing fungus; 7 and 8 read the same, so at 7 we try once without.
  const lit = invCountById(HM_FUNGUS) > 0 || p >= 8 || job.data.bossFound || (p >= 7 && !job.data.needLight);
  const powered = p >= 5 || job.data.powered;
  const hop = (ids, x, z, op, sx, sz, open = true, exact = false) => ({ ids, tile: new Tile(x, z, 0), op, stand: new Tile(sx, sz, 0), open, exact });
  return {
    world: { ledge: hop([4918], 3445, 3236, "Climb over", 3446, 3236) },
    ledge: { world: hop([4918], 3445, 3236, "Climb over", 3444, 3236), p: hop([4913], 3440, 3232, "Crawl down", 3441, 3232) },
    ridge: { p: hop([4914], 3430, 3233, "Crawl down", 3429, 3233), q: hop([4915], 3429, 3225, "Crawl down", 3428, 3225) },
    p: { ledge: hop([4920], 3437, 9637, "Crawl through", 3436, 9637), ridge: hop([4921], 3404, 9631, "Crawl through", 3405, 9631), r: hop([4965], 3413, 9633, "Climb-down", 3412, 9632) },
    q: { ridge: hop([4922], 3408, 9623, "Crawl through", 3409, 9623), s: hop([4965], 3422, 9625, "Climb-down", 3421, 9624) },
    r: { p: hop([4966], 2773, 4577, "Climb-up", 2772, 4576), f: hop([4969], 2797, 4599, "Climb-down", 2796, 4599) },
    s: { q: hop([4966], 2782, 4569, "Climb-up", 2781, 4569), e: hop([4969], 2798, 4567, "Climb-down", 2797, 4566) },
    e: { s: hop([4970], 2734, 4503, "Climb-up", 2733, 4502), a: hop([4967], 2725, 4486, "Climb-down", 2724, 4485) },
    f: {
      r: hop([4970], 2733, 4535, "Climb-up", 2732, 4534), b: hop([4967], 2710, 4540, "Climb-down", 2709, 4539),
      // A ladder keeps the side it is taken from, and the west side of this one comes down in the nook
      c: hop([4967], 2732, 4529, "Climb-down", 2732, 4528, true, true), d: hop([4967], 2696, 4497, "Climb-down", 2695, 4496)
    },
    a: { e: hop([4968], 2789, 4486, "Climb-up", 2788, 4485) },
    b: { f: hop([4968], 2774, 4540, "Climb-up", 2773, 4539) },
    c: { f: hop([4968], 2796, 4529, "Climb-up", 2796, 4528), lift: hop([4940, 4937, 4938], 2808, 4493, "Go down in", 2806, 4493, powered) },
    nook: { f: hop([4968], 2796, 4529, "Climb-up", 2795, 4529) },
    d: { f: hop([4968], 2760, 4497, "Climb-up", 2759, 4496) },
    lift: {
      c: hop([4942], 2726, 4456, "Go up in", 2725, 4452, true, true), // from more than 4 tiles away the server does nothing
      east: hop([4971], 2746, 4436, "Walk-down", 2745, 4435, lit), west: hop([4971], 2692, 4436, "Walk-down", 2691, 4437, lit)
    },
    dark: { lift: hop([4972], 2731, 4561, "Walk-up", 2730, 4562) },
    east: { lift: hop([4973], 2812, 4452, "Walk-up", 2811, 4453), boss: hop([4962], 2799, 4453, "Open", 2800, 4453) },
    boss: { east: hop([4962], 2799, 4453, "Open", 2798, 4453) },
    west: { lift: hop([4973], 2755, 4452, "Walk-up", 2758, 4454), crystals: hop([4963, 4964], 2773, 4450, "Open", 2772, 4450, invCountById(HM_CRYSTAL_KEY) > 0) },
    crystals: { west: hop([4963, 4964], 2773, 4450, "Open", 2772, 4449) },
    unknown: {}
  };
}

function hmNextHop(from, to, edges) {
  if (from === to)
    return null;
  const prev = new Map([[from, null]]);
  const queue = [from];
  while (queue.length) {
    const z = queue.shift();
    for (const [n, e] of Object.entries(edges[z] ?? {})) {
      if (!e.open || prev.has(n))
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

// One hop towards `target`: true once there.
// A cart runs along x 2727 between z 4491 and 4509 and pushes back whoever is on the tile ahead of it. The walls leave
// alcoves on alternating sides; from each one we go when the cart is behind us or far enough down the track.
const HM_RUNNING_CART = 1545;
const HM_ALCOVES = [new Tile(2728, 4509, 0), new Tile(2728, 4503, 0), new Tile(2726, 4496, 0), new Tile(2726, 4489, 0)];
const HM_CART_CLEAR = {
  south: [(z, d) => d < 0 && z <= 4502, (z) => z >= 4505, (z, d) => (d > 0 && z >= 4498) || z >= 4505],
  north: [null, (z, d) => d < 0 && z <= 4502, (z, d) => d > 0 && z >= 4500, (z, d) => d > 0 && z >= 4498]
};
async function hmPassCart(bot, job, south) {
  const here = localTile();
  if (here.x > 2729 ? !south : here.x < 2726 && south)
    return true;
  const at = HM_ALCOVES.findIndex((t) => isWithinTile(t, 0));
  if (at === (south ? HM_ALCOVES.length - 1 : 0))
    return true;
  bot.status = "Haunted Mine: slipping past the running cart";
  if (at >= 0) {
    const z = Npcs.query().where((n) => n.id === HM_RUNNING_CART).within(24).nearest()?.tile().z;
    const seen = job.data.cartZ;
    job.data.cartZ = z;
    if (z !== undefined && z !== seen)
      job.data.cartDir = Math.sign(z - (seen ?? z));
    const clear = HM_CART_CLEAR[south ? "south" : "north"][at];
    if (z !== undefined && !clear(z, job.data.cartDir ?? 0) && (job.data.cartWaits = (job.data.cartWaits ?? 0) + 1) < 90) {
      await Execution.delayTicks(1);
      return false;
    }
    job.data.cartWaits = 0;
    await walkNear(HM_ALCOVES[at + (south ? 1 : -1)], 0, false);
    return false;
  }
  // Not in an alcove yet: the first one, or on along the track to the next.
  const route = south ? HM_ALCOVES : [...HM_ALCOVES].reverse();
  const next = here.x > 2729 || here.x < 2726 ? route[0] : route.find((t) => (south ? t.z < here.z : t.z > here.z)) ?? route.at(-1);
  await walkNear(next, 0, false);
  return false;
}

// The short track at x 2739, z 4528 to 4531, cuts the ladder to the lift level off from the rest of the floor. The cart rests
// about four ticks at either end, moves a tile a tick and hits what is ahead of it, also on setting off. Southward we follow
// it as it leaves the north end; northward we go as it pulls into the south end. Either way it takes two ticks at a run.
const HM_SHORT_CART = 1548;
const hmShortCartZ = () => Npcs.query().where((n) => n.id === HM_SHORT_CART).within(12).nearest()?.tile().z;
async function hmPassShortCart(bot, job, southward) {
  const here = localTile();
  const onTrack = here.x === 2739 && here.z >= 4528 && here.z <= 4531;
  const south = !onTrack && here.x >= 2730 && here.x <= 2739 && here.z >= 4525 && here.z <= 4530;
  if (!onTrack && south === southward)
    return true;
  const wait = southward ? new Tile(2738, 4532, 0) : new Tile(2738, 4529, 0);
  const off = southward ? new Tile(2738, 4529, 0) : new Tile(2738, 4532, 0);
  if (onTrack && !southward && (hmShortCartZ() ?? 0) >= here.z) { // it is between us and the north end, and comes back
    await DirectNavigator.walk(wait);
    await Execution.delayTicks(2);
    return false;
  }
  if (!onTrack) {
    if (!isWithinTile(wait, 0)) {
      await walkNear(wait, 0, false);
      return false;
    }
    if (Skills.hpFraction() < 0.5 && await sustainQuestHp(bot, 0.7))
      return false;
    // Walking takes four ticks and leaves one to spare. The client turns running back on by itself, at 20 energy by default.
    if (Game.energy() < (Game.runEnabled() ? 8 : 25)) {
      if (Game.energy() > (job.data.cartBreath ?? -1))
        job.lastProgressAt = Date.now();
      job.data.cartBreath = Game.energy();
      await Execution.delayTicks(3);
      return false;
    }
    job.data.cartBreath = -1;
    bot.status = "Haunted Mine: waiting for the cart on the short track";
    // Watched from here for a whole round of 12 ticks: a look per step comes ticks late and meets the cart setting off again.
    let last = hmShortCartZ(), clear = false;
    for (let i = 0; i < 16 && !clear && isWithinTile(wait, 0); i++) {
      await Execution.delayTicks(1);
      const z = hmShortCartZ();
      clear = z < last && (southward ? z === 4530 : z <= 4529);
      last = z;
    }
    if (!clear)
      return false;
  }
  // One click for the whole way: a walk in legs stops on the track.
  await DirectNavigator.walk(off);
  await Execution.delayUntil(() => isWithinTile(off, 0), 3000);
  return false;
}

async function hmGoTo(bot, job, target, p) {
  const zone = hmZone();
  if (zone === target)
    return true;
  if (zone === "unknown") {
    questNoteFailure(bot, job.data, "where am I");
    await Execution.delayTicks(2);
    return false;
  }
  const edges = hmEdges(p, job);
  const next = hmNextHop(zone, target, edges);
  if (!next) {
    questNoteFailure(bot, job.data, `no way from ${zone} to ${target}`);
    await Execution.delayTicks(3);
    return false;
  }
  const edge = edges[zone][next];
  job.stage = `walk_${zone}_to_${next}`;
  if (zone === "dark") { // two flights lead up, whichever we came down
    const stairs = Locs.query().where((l) => l.id === 4972).within(15).nearest();
    if (stairs && await interactAny(stairs, ["Walk-up"]))
      await Execution.delayUntil(() => hmZone() !== "dark", 7000);
    else
      questNoteFailure(bot, job.data, "dark stairs up");
    return hmZone() === target;
  }
  if (zone === "world" && !isWithinTile(edge.stand, 3)) {
    bot.status = "Haunted Mine: walking to the mine cart below the ridge";
    await bot.safeWalkNear(edge.stand, 1, "Haunted Mine entrance");
    return false;
  }
  if (zone === "e" && !await hmPassCart(bot, job, next === "a"))
    return false;
  if (zone === "f" && !await hmPassShortCart(bot, job, next === "c"))
    return false;
  const near = edge.exact ? 0 : 1;
  if (!isWithinTile(edge.stand, near)) {
    bot.status = `Haunted Mine: walking to the ${next} way`;
    await walkNear(edge.stand, near, false);
    if (!questWalkedTo(bot, job.data, edge.stand, edge.exact ? 0 : 4, `${zone}>${next}`))
      return false;
  }
  const loc = findQuestLoc({ ids: edge.ids, tile: edge.tile, tolerance: 2 });
  const label = `${zone}>${next}`;
  if (!loc || !await interactAny(loc, [edge.op])) {
    questNoteFailure(bot, job.data, label);
    await Execution.delayTicks(2);
    return false;
  }
  await Execution.delayUntil(() => hmZone() !== zone || ChatDialog.isOpen(), 7000);
  if (ChatDialog.isOpen())
    job.data.lastSaid = await hmDialog(bot, hmPicker([/^yes\.?$/i]), label);
  if (zone === "c" && /doesn't respond/i.test(job.data.lastSaid ?? "")) {
    job.data.powered = false; // the mischievous ghost turned the valve back
    job.data.lastSaid = "";
  }
  if (hmZone() === zone) {
    questNoteFailure(bot, job.data, label);
    return false;
  }
  questClearFailure(job.data, label);
  if (hmZone() === "dark")
    job.data.needLight = true; // "It's kind of dark down here": no fungus at stage 7 or below
  job.journalDirty = true;
  return hmZone() === target;
}

// ---- Dialogue --------------------------------------------------------------------------------------
export function hmPicker(lines, once = []) {
  const used = new Set();
  return (options) => {
    for (const re of once) {
      const hit = !used.has(re) && options.find((o) => re.test(o));
      if (hit) {
        used.add(re);
        return hit;
      }
    }
    for (const re of lines) {
      const hit = options.find((o) => re.test(o));
      if (hit)
        return hit;
    }
    return null;
  };
}

// Says Saradomin, asks for the quest, then about another way in: that last line is what lets his pocket be picked.
const HM_ZEALOT_TALK = () => hmPicker(
  [/^i follow the path of saradomin/i, /^i come seeking challenges/i, /^what quest is that then/i, /^i must be going now/i],
  [/^is there any other way into the mines/i, /^where is the second entrance/i, /^can you explain the history/i]
);

export async function hmDialog(bot, pick, label) {
  await Execution.delayUntil(() => ChatDialog.isOpen(), 2500);
  const texts = [];
  for (let page = 0; page < 90; page++) {
    if (bot.hasUrgentQmInterrupt())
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
    const options = ChatDialog.options().map((o) => String(o ?? "").trim());
    if (options.length === 0) {
      await Execution.delayTicks(1);
      continue;
    }
    const chosen = pick(options);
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
  return texts.join(" ").replace(/[|\s]+/g, " ");
}

// ---- Small actions ---------------------------------------------------------------------------------
async function hmUseLoc(bot, job, spec, stand, op, label, done, itemId = null, pick = hmPicker([])) {
  if (done())
    return true;
  if (!isWithinTile(stand, 1)) {
    bot.status = `Haunted Mine: walking to ${label}`;
    await walkNear(stand, 1, false);
    if (!questWalkedTo(bot, job.data, stand, 4, label))
      return false;
  }
  const loc = findQuestLoc(spec);
  const item = itemId ? findQuestItem(itemId) : null;
  if (!loc || (itemId && !item)) {
    questNoteFailure(bot, job.data, label);
    await Execution.delayTicks(2);
    return false;
  }
  bot.status = `Haunted Mine: ${op ?? "using an item on"} ${label}`;
  if (item)
    await item.useOn(loc);
  else if (!await interactAny(loc, [op]))
    return false;
  await Execution.delayUntil(() => done() || ChatDialog.isOpen(), 6000);
  if (ChatDialog.isOpen())
    await hmDialog(bot, pick, label);
  await Execution.delayUntil(done, 2500);
  return done();
}

// The fungus, the keys and the shard all need a free slot, and two of them are handed over without a check.
async function hmMakeRoom(bot, slots = 1) {
  if (invFree() >= slots)
    return true;
  const junk = Inventory.items().find((i) => i && HM_JUNK.includes(i.id));
  if (junk) {
    await interactAny(junk, ["Drop"]);
    await Execution.delayTicks(1);
    return false;
  }
  const bite = bot.heldFood();
  if (bite && Skills.hpFraction() < 1) {
    await interactAny(bite, ["Eat"]);
    await Execution.delayTicks(2);
    return false;
  }
  if (bite) {
    await interactAny(bite, ["Drop"]);
    await Execution.delayTicks(1);
    return false;
  }
  return false;
}

const hmHas = (id) => invCountById(id) > 0;
const hmMainModal = () => questMainModal();

// ---- The cart puzzle -------------------------------------------------------------------------------
// The five bits start unknown. Every send is an observation of (start XOR our pulls); the next pulls are the
// ones whose result splits the remaining candidates most evenly. Wins only count with fungus in the cart.
function hmPuzzle(job) {
  const pz = (job.data.puzzle ??= { pulls: 0, seen: [] });
  const candidates = [];
  for (let x = 0; x < 32; x++) {
    if (pz.seen.every(([t, out]) => hmOutcome(x ^ t) === out))
      candidates.push(x);
  }
  if (candidates.length === 0) { // a pull that did not happen, or a message we missed: start over
    pz.seen = [];
    return hmPuzzle(job);
  }
  let best = null;
  for (let t = 0; t < 32; t++) {
    const parts = { sink: 0, back: 0, win: 0 };
    for (const x of candidates)
      parts[hmOutcome(x ^ t)]++;
    const worst = Math.max(parts.sink, parts.back, parts.win);
    const pulls = [0, 1, 2, 3, 4].filter((b) => ((t ^ pz.pulls) >> b) & 1).length;
    const score = worst * 10 - parts.win * 3 + pulls;
    if (!best || score < best.score)
      best = { t, score };
  }
  return { pz, candidates, next: candidates.length === 1 ? (candidates[0] ^ HM_WIN) : best.t };
}

async function hmPullLever(bot, job, bit) {
  const [id, tile] = HM_LEVERS[bit];
  const stand = bit === 4 ? new Tile(2769, 4532, 0) : new Tile(2785, 4516, 0);
  if (!isWithinTile(stand, 1)) {
    bot.status = "Haunted Mine: walking to the points levers";
    await walkNear(stand, 1, false);
    return false;
  }
  const lever = findQuestLoc({ ids: [id], tile, tolerance: 0 });
  if (!lever) {
    questNoteFailure(bot, job.data, `points lever ${bit}`);
    await Execution.delayTicks(2);
    return false;
  }
  bot.status = "Haunted Mine: setting the points";
  // The same message twice running reaches us only once, so a second lever in a row seems not to move, and pulling again turns
  // it back. Our own arm going down says it too.
  let arm = false;
  const heard = await hmListen(async () => {
    if (!await interactAny(lever, ["Pull"]))
      return false;
    arm = await Execution.delayUntil(() => reader.selfAnim() !== -1, 4000);
  }, (h) => arm || h.some((m) => /points creak into place/i.test(m)), 3);
  const pulled = arm || /points creak into place/i.test(heard ?? "");
  if (pulled)
    await Execution.delayUntil(() => reader.selfAnim() === -1, 2400);
  if (!pulled) {
    // Nothing moved: from the exact tile, then from the panel's side and back, before the stall guard gives up on us.
    const misses = job.data.leverMisses = (job.data.leverMisses ?? 0) + 1;
    if (misses % 6 === 5)
      await walkNear(HM_PANEL_STAND, 1, false);
    else if (!isWithinTile(stand, 0))
      await walkNear(stand, 0, false);
    if (misses <= 12)
      job.lastProgressAt = Date.now();
    return false;
  }
  job.data.leverMisses = 0;
  job.data.puzzle.pulls ^= 1 << bit;
  return true;
}

// Opens the panel and sends the cart; the result is told in the chat box once the cart has stopped.
export async function hmSendCart(bot, job) {
  const panelOpen = () => hmMainModal() === HM_PANEL_WINDOW;
  if (!panelOpen()) {
    if (!isWithinTile(HM_PANEL_STAND, 1)) {
      bot.status = "Haunted Mine: walking to the points panel";
      await walkNear(HM_PANEL_STAND, 1, false);
      return null;
    }
    const panel = findQuestLoc(HM_PANEL);
    if (panel && await interactAny(panel, ["Check"]))
      await Execution.delayUntil(panelOpen, 5000);
    if (!panelOpen()) {
      questNoteFailure(bot, job.data, "the points panel");
      return null;
    }
  }
  bot.status = "Haunted Mine: sending the mine cart";
  let dialog = "";
  // A run closes the panel twice and opens it again at the end. An empty cart that gets through is never mentioned.
  let closings = 0, wasOpen = true;
  const heard = await hmListen(() => questPressButton(HM_PANEL_SEND, bot), (h) => {
    if (ChatDialog.isOpen())
      dialog = ChatDialog.texts().join(" ");
    const open = panelOpen();
    closings += Number(wasOpen && !open);
    wasOpen = open;
    return h.some((m) => /seems to have sunk|come right back/i.test(m)) || /anywhere useful/i.test(dialog) || (closings >= 2 && open);
  }, 20);
  if (heard === null) {
    questNoteFailure(bot, job.data, "cart_button", "Haunted Mine: send cart");
    return null;
  }
  if (ChatDialog.isOpen())
    dialog += ` ${await hmDialog(bot, hmPicker([]), "mine cart")}`;
  const stillOpen = panelOpen();
  if (stillOpen)
    questCloseWindow(bot);
  if (/seems to have sunk/i.test(heard))
    return "sink";
  if (/come right back/i.test(heard))
    return "back";
  // An unchanged panel is not an acknowledgement.
  if (closings === 0 && !/anywhere useful/i.test(dialog)) {
    questNoteFailure(bot, job.data, "cart_timeout", "Haunted Mine: panel still open");
    return null;
  }
  return "win";
}

// Fungus into the start cart, the points set, the cart sent to the end. Done when the server says it arrived.
async function hmCartPuzzle(bot, job) {
  job.stage = "cart_puzzle";
  const { pz, candidates, next } = hmPuzzle(job);
  const solved = candidates.length === 1 && pz.pulls === next;
  // The points first, with an empty cart: a sunk cart takes its load with it.
  if (pz.pulls !== next) {
    const bit = [0, 1, 2, 3, 4].find((b) => ((pz.pulls ^ next) >> b) & 1);
    await hmPullLever(bot, job, bit);
    return;
  }
  if (solved && !job.data.cartLoaded) {
    if (!hmHas(HM_FUNGUS)) {
      await hmPickFungus(bot, job);
      return;
    }
    const before = invCountById(HM_FUNGUS);
    await hmUseLoc(bot, job, HM_START_CART, HM_START_CART_STAND, null, "the start cart", () => invCountById(HM_FUNGUS) < before, HM_FUNGUS);
    if (invCountById(HM_FUNGUS) < before)
      job.data.cartLoaded = true;
    else if (questNoteFailure(bot, job.data, "loading the start cart") >= 2)
      job.data.cartLoaded = true; // "There's already a load of fungus in this cart."
    return;
  }
  const out = await hmSendCart(bot, job);
  if (!out)
    return;
  bot.log(`Haunted Mine: points ${pz.pulls.toString(2).padStart(5, "0")} (j c a d b) - the cart ${out === "win" ? "got through" : out === "back" ? "came back" : "sank"}`);
  if (job.data.cartLoaded) {
    job.data.cartLoaded = false;
    if (out === "win") {
      job.data.cartAtEnd = true;
      return;
    }
  }
  pz.seen.push([pz.pulls, out]);
}

async function hmPickFungus(bot, job) {
  job.stage = "pick_fungus";
  if (!await hmMakeRoom(bot, 1))
    return;
  const fungus = Locs.query().where((l) => HM_FUNGUS_LOCS.includes(l.id) && hmIsOneOf(l, HM_FUNGUS_DRY)).withinOf(HM_FUNGUS_TILE, 10).nearest();
  if (!fungus) {
    if (!isWithinTile(HM_FUNGUS_TILE, 3))
      await walkNear(HM_FUNGUS_TILE, 2, false);
    else
      await Execution.delayTicks(2); // picked ones grow back two ticks later
    return;
  }
  bot.status = "Haunted Mine: picking a glowing fungus";
  await interactAny(fungus, ["Pick"]);
  await Execution.delayUntil(() => hmHas(HM_FUNGUS), 6000);
}

// The key unlocks the valve the first time; "Turn" works after that. The lift runs while the water flows, and
// a ghost turns it off 25 ticks after we walk past 2800-2803,4512-4516, so the lift is taken straight after.
async function hmPowerLift(bot, job) {
  job.stage = "valve";
  if (!isWithinTile(HM_VALVE_STAND, 1)) {
    await walkNear(HM_VALVE_STAND, 0, false);
    return;
  }
  const valve = findQuestLoc(HM_VALVE);
  const key = findQuestItem(HM_LIFT_KEY);
  if (!valve) {
    questNoteFailure(bot, job.data, "the water valve");
    return;
  }
  // The way round to the lift is 54 tiles; only running gets there before the ghost has shut the valve again.
  if (!job.data.powered && Game.energy() < 36) {
    bot.status = "Haunted Mine: catching breath before the run to the lift";
    bot.noteObservedProgress(`energy:${Math.floor(Game.energy() / 5)}`);
    if (Game.energy() > (job.data.breath ?? -1)) // resting longer than three minutes is no stall while it still rises
      job.lastProgressAt = Date.now();
    job.data.breath = Game.energy();
    await Execution.delayTicks(10);
    return;
  }
  bot.status = "Haunted Mine: opening the water valve";
  const heard = await hmListen(async () => {
    if (key)
      await key.useOn(valve);
    else
      await interactAny(valve, ["Turn"]);
  }, (h) => h.some((m) => /open the valve|already open|locked in position/i.test(m)), 6);
  if (/open the valve|already open/i.test(heard))
    job.data.powered = true;
  // "locked in position": never unlocked and no key; the step sends us out for the Zealot's.
  job.journalDirty = true;
}

// A chisel from the crates by the lift, when the bank had none ("Would you like a chisel?").
async function hmTakeChisel(bot, job) {
  job.stage = "chisel_crate";
  if (!await hmGoTo(bot, job, "c", 3) || !await hmMakeRoom(bot, 1))
    return;
  await hmUseLoc(bot, job, HM_CHISEL_CRATE, HM_CHISEL_CRATE_STAND, "Search", "the chisel crate", () => hmHas(HM_CHISEL), null, hmPicker([/^yes\.?$/i]));
}

// ---- The boss --------------------------------------------------------------------------------------
// Treus Dayth throws the room's machinery: carts and cranes near their tracks, pickaxes anywhere else (Protect
// from Missiles cuts their top hit from 15 to 10). Past the door nothing reaches us, and further away he vanishes.
// Carts stand parked on the rails between his spots. Neither the client's path nor the server's knows them, and an attack
// clicked from behind one walks into it for good: so the way round them is worked out here.
const HM_BOSS_CART = 1544;
const HM_ROOM_STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function hmRoomPath(isGoal, carts) {
  const from = localTile();
  const key = (t) => t.x * 65536 + t.z;
  const blocked = new Set(carts.map(key));
  const prev = new Map([[key(from), null]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const t = queue[i];
    if (isGoal(t)) {
      const path = [];
      for (let at = t; at; at = prev.get(key(at)))
        path.unshift(at);
      return path;
    }
    for (const [dx, dz] of HM_ROOM_STEPS) {
      const n = new Tile(t.x + dx, t.z + dz, 0);
      // The room only: not out by the door. A corner cut past a cart is refused as well.
      if (n.x > 2798 || prev.has(key(n)) || blocked.has(key(n)) || !Reachability.canStep(t, n))
        continue;
      if (dx && dz && (blocked.has(key({ x: t.x + dx, z: t.z })) || blocked.has(key({ x: t.x, z: t.z + dz }))))
        continue;
      prev.set(key(n), t);
      queue.push(n);
    }
  }
  return null;
}

// How far along the path one click may go: up to where a cart lies in the box it crosses.
function hmClearLeg(path, carts) {
  let [x0, x1, z0, z1] = [path[0].x, path[0].x, path[0].z, path[0].z];
  let leg = 0;
  for (let i = 1; i < path.length; i++) {
    const t = path[i];
    [x0, x1, z0, z1] = [Math.min(x0, t.x), Math.max(x1, t.x), Math.min(z0, t.z), Math.max(z1, t.z)];
    if (carts.some((c) => c.x >= x0 && c.x <= x1 && c.z >= z0 && c.z <= z1))
      break;
    leg = i;
  }
  return Math.max(leg, Math.min(1, path.length - 1));
}

const hmBossCarts = () => Npcs.query().where((n) => n.id === HM_BOSS_CART).within(30).results().map((n) => n.tile());
// Not a nook with a single way out: a cart that rolls in front of it shuts us in until we die.
const hmTwoWays = (t) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => Reachability.canStep(t, new Tile(t.x + dx, t.z + dz, 0))).length > 1;
const isNearTile = (t, at, reach) => Math.max(Math.abs(t.x - at.x), Math.abs(t.z - at.z)) <= reach;
const HM_BOSS_EAT = 0.45; // he hits 15 at most at a time
const HM_BOSS_LAST_HP = 24; // without food we stay down to here: two blows of 10 can fall on the way to the door
async function hmBossFight(bot, job, p) {
  job.stage = "treus_dayth";
  await questProtect(PROTECT_MISSILES);
  const bossNow = () => Npcs.query().where((n) => n.id === HM_BOSS || n.id === HM_BOSS_FADED).within(20).nearest() ?? null;
  const boss = bossNow();
  if (!boss) {
    if (p >= 9 || job.data.bossDead) {
      if (!await hmMakeRoom(bot, 1))
        return;
      await hmTakeKey(bot, job);
      return;
    }
    // Out of sight for a moment is not dead: he is gone for good after twelve ticks.
    // From one end of the room he is also out of sight at the other, and the middle sees all six spots.
    if (job.data.bossFound) {
      if (!isWithinTile(HM_BOSS_KEY_TILE, 3)) {
        // Not with the walker: a cart it does not know of holds it up for a minute, and nobody eats meanwhile.
        const carts = hmBossCarts();
        const path = hmRoomPath((t) => isNearTile(t, HM_BOSS_KEY_TILE, 2), carts);
        if (path && path.length > 1)
          await DirectNavigator.walk(path[hmClearLeg(path, carts)]);
        await Execution.delayTicks(1);
        return;
      }
      if (await Execution.delayUntil(() => bossNow() !== null, 7200))
        return;
    }
    await hmTakeKey(bot, job);
    return;
  }
  job.data.bossFound = true;
  if (await sustainQuestHp(bot, HM_BOSS_EAT))
    return;
  if (Skills.effective("hitpoints") <= HM_BOSS_LAST_HP && !bot.heldFood()) {
    bot.log("Haunted Mine: out of food against Treus Dayth - leaving the room");
    Object.assign(job.data, { retreat: true, prepped: false });
    return;
  }
  // Every other hit sends him to another of six spots, always by way of the middle of the room, so a sword spends most of the
  // fight running: 75 of his 100 hitpoints cost a level 70 bot 19 lobsters. Spells need few steps between the spots and hit
  // nearly always, his Defence of 100 counts for nothing against them. A weapon only once there are no runes.
  const spell = Skills.level("magic") >= HM_MAGIC ? bestSafespotSpell() : null;
  if (spell) {
    const faded = boss.id === HM_BOSS_FADED; // cannot be hit, only kept close, so that we stand ready where he settles
    if (!faded && await shedMetalArmour({ armour: [] }))
      return;
    // Close by, with a clear shot, and there we stay: cast without one and the server walks us towards him first.
    const at = boss.tile();
    const carts = hmBossCarts();
    const deaf = job.data.deafTiles ??= {}; // tiles from which no spell left our hands, with him where he is now
    const spot = (t) => `${t.x},${t.z}>${at.x},${at.z}`;
    const shootFrom = (reach) => hmRoomPath((t) => isNearTile(t, at, reach) && !deaf[spot(t)] && hmTwoWays(t)
      && Reachability.lineOfSight(t, at, 1) && Reachability.lineOfSight(at, t, 1), carts);
    const path = shootFrom(4) ?? shootFrom(9);
    if (!faded && !path) {
      await Execution.delayTicks(1);
      return;
    }
    if (faded || (path && path.length > 1)) {
      if (faded && Skills.level("hitpoints") - Skills.effective("hitpoints") >= 14)
        await bot.heldFood()?.interact("Eat"); // now it costs no spell
      if (path && path.length > 1)
        await DirectNavigator.walk(path[hmClearLeg(path, carts)]);
      await Execution.delayTicks(1);
      return;
    }
    bot.status = `Haunted Mine: ${spell} on Treus Dayth`;
    const from = localTile();
    const probeRune = spell.includes("Blast") ? 560 : spell.includes("Bolt") ? 562 : 558;
    const probeBefore = invCountById(probeRune);
    await Game.castOnNpc(spell, boss);
    await Execution.delayUntil(() => invCountById(probeRune) < probeBefore, 1800);
    const afterBoss = bossNow();
    if (invCountById(probeRune) === probeBefore && afterBoss?.id === HM_BOSS && Skills.hpFraction() > 0) {
      const now = afterBoss.tile();
      if (now.x === at.x && now.z === at.z) // the server sees less than the client does
        deaf[spot(from)] = true;
      return;
    }
    await Execution.delayTicks(3);
    return;
  }
  bot.status = "Haunted Mine: after Treus Dayth";
  const at = boss.tile();
  const faded = boss.id === HM_BOSS_FADED;
  const carts = hmBossCarts();
  // The solid ghost is hit from a tile beside his with no wall between; the faded one is only kept close.
  const goal = faded ? (t) => Math.max(Math.abs(t.x - at.x), Math.abs(t.z - at.z)) <= 2
    : (t) => Math.abs(t.x - at.x) + Math.abs(t.z - at.z) === 1 && Reachability.canStep(t, at);
  const path = hmRoomPath(goal, carts);
  if (!path) { // a cart fills the only gap; they move on with his next throw
    await Execution.delayTicks(1);
    return;
  }
  const leg = hmClearLeg(path, carts);
  if (faded || leg < path.length - 1) {
    if (path.length > 1)
      await DirectNavigator.walk(path[leg]);
    await Execution.delayTicks(1);
    return;
  }
  await interactAny(boss, ["Attack"]);
  // On the way a cart may roll into the gap: look again unless a blow can fall from here.
  await Execution.delayUntil(() => bossNow()?.id !== HM_BOSS || Skills.hpFraction() < HM_BOSS_EAT, path.length > 1 ? 1200 : 3000);
}

async function hmTakeKey(bot, job) {
  const key = Npcs.query().where((n) => n.id === HM_BOSS_KEY).within(20).nearest();
  if (!key) {
    if (!isWithinTile(HM_BOSS_KEY_TILE, 2))
      await walkNear(HM_BOSS_KEY_TILE, 1, false);
    else
      await Execution.delayTicks(3); // taken by us after the fight: it comes back
    return;
  }
  bot.status = "Haunted Mine: taking the innocent looking key";
  if (await interactAny(key, ["Take"]))
    await Execution.delayUntil(() => ChatDialog.isOpen() || hmHas(HM_CRYSTAL_KEY), 8000);
  if (ChatDialog.isOpen())
    await hmDialog(bot, hmPicker([]), "the key");
  job.journalDirty = true;
}

// ---- Bank ------------------------------------------------------------------------------------------
// Only a chisel, and only one the bank has: the crates by the lift hand out more.
// The runes we own for the ghost: Fire Bolt if we can, else Fire Strike, which takes twice as long, else none.
function hmRunes(bot) {
  const enough = (kit) => kit.every((r) => invCountById(r.id) + (bot.cachedBankOnly.get(r.id) ?? 0) >= r.qty);
  if (Skills.level("magic") >= 35 && enough(HM_BOLTS_LEAST))
    return HM_BOLTS;
  return enough(dsStrikePack(50)) ? dsStrikePack(100) : [];
}

function hmNeeds(bot, p) {
  const req = [];
  if (p < 11 && (hmHas(HM_CHISEL) || (bot.cachedBankOnly.get(HM_CHISEL) ?? 0) > 0))
    req.push({ id: HM_CHISEL, qty: 1 });
  if (p < 9 && Skills.level("magic") >= HM_MAGIC) { // from the start: a good run reaches the ghost without another bank trip
    const kit = hmRunes(bot);
    req.push(...kit.map((r) => ({ id: r.id, qty: Math.min(r.qty, invCountById(r.id) + (bot.cachedBankOnly.get(r.id) ?? 0)) })));
  }
  return req;
}

async function hmPrepare(bot, job, p) {
  job.stage = "prepare";
  const fight = p < 9;
  const res = await questPrepCombatAtBank(bot, {
    bankTile: BANKS_2004.canifis.tile, required: hmNeeds(bot, p), optionalFood: fight ? 23 : 12, minFood: fight ? 8 : 3,
    keepIds: HM_KEEP, label: "Haunted Mine",
    // His blows ask nothing of armour, metal spoils our spells, and the slots go to food.
    skipSlots: fight && hmRunes(bot).length ? ["helm", "body", "legs", "shield"] : []
  });
  if (res === "ready") {
    Object.assign(job.data, { prepped: true, retreat: false });
    return "in_progress";
  }
  return { missing_items: "abort_missing_items", not_ready: "abort_not_ready" }[res] ?? "in_progress";
}

// ---- Journal (hauntedmine_journal.rs2) --------------------------------------------------------------
// One text per stage, each repeating the ones before it: newest first. 7 and 8 read the same.
const HM_STAGES = [
  [10, /legendary\s*crystals/],
  [9, /ghost who tried to prevent me from taking it/],
  [7, /use a glowing fungus from the upper levels/],
  [6, /area is\s*flooded/],
  [5, /managed to start the lift/],
  [4, /that looks promising/],
  [3, /via a thin tunnel high/],
  [1, /other than the sealed main entrance/]
];

// ---- The quest ------------------------------------------------------------------------------------
async function hmZealot(bot, job) {
  job.stage = "zealot";
  if (!isWithinTile(HM_ZEALOT, 6)) {
    bot.status = "Haunted Mine: walking to the Zealot";
    await bot.safeWalkNear(HM_ZEALOT, 3, "the Zealot");
    return;
  }
  const zealot = Npcs.query().name("Zealot").within(12).nearest();
  if (!zealot) {
    questNoteFailure(bot, job.data, "the Zealot");
    await Execution.delayTicks(3);
    return;
  }
  bot.status = "Haunted Mine: talking to the Zealot";
  if (await interactAny(zealot, ["Talk-to"]) && await Execution.delayUntil(() => ChatDialog.isOpen(), 8000))
    await hmDialog(bot, HM_ZEALOT_TALK(), "Zealot");
  job.data.askedKey = true;
  job.journalDirty = true;
}

async function hmPickpocket(bot, job) {
  job.stage = "pickpocket_zealot";
  if (!job.data.askedKey)
    return await hmZealot(bot, job);
  if (!await hmMakeRoom(bot, 1))
    return;
  const zealot = Npcs.query().name("Zealot").withinOf(HM_ZEALOT, 12).nearest();
  if (!zealot) {
    await bot.safeWalkNear(HM_ZEALOT, 3, "the Zealot");
    return;
  }
  bot.status = "Haunted Mine: picking the Zealot's pocket";
  await interactAny(zealot, ["Pickpocket"]);
  if (!await Execution.delayUntil(() => hmHas(HM_LIFT_KEY), 5000)) {
    job.data.askedKey = false; // "I doubt he's got much of value on him": he has not mentioned the key yet
    questNoteFailure(bot, job.data, "Zealot's pocket");
  }
}

async function hmMine(bot, job, p) {
  // Stage 10: cut the crystal.
  if (p >= 10) {
    job.stage = "cut_crystal";
    if (!hmHas(HM_CHISEL)) {
      await hmTakeChisel(bot, job);
      return;
    }
    if (!await hmGoTo(bot, job, "crystals", p))
      return;
    if (!await hmMakeRoom(bot, 1))
      return;
    const crystal = Locs.query().where((l) => HM_CRYSTALS.includes(l.id) && !hmIsOneOf(l, HM_CRYSTALS_WALLED)).withinOf(HM_CRYSTAL_TILE, 14).nearest();
    if (crystal && await interactAny(crystal, ["Cut"]))
      await Execution.delayUntil(() => hmHas(HM_SHARD), 6000);
    else if (!isWithinTile(HM_CRYSTAL_TILE, 3))
      await walkNear(HM_CRYSTAL_TILE, 2, false);
    job.journalDirty = true;
    return;
  }
  // Stage 9: the key opens the crystal room (10).
  if (p === 9 || (job.data.bossDead && hmHas(HM_CRYSTAL_KEY))) {
    job.stage = hmHas(HM_CRYSTAL_KEY) ? "crystal_door" : "take_key";
    if (!hmHas(HM_CRYSTAL_KEY)) {
      if (await hmGoTo(bot, job, "boss", 9))
        await hmBossFight(bot, job, 9);
      return;
    }
    if (hmZone() !== "west") {
      await hmGoTo(bot, job, "west", 9);
      return;
    }
    if (!isWithinTile(HM_REWARD_DOOR_STAND, 0)) {
      await walkNear(HM_REWARD_DOOR_STAND, 0, false);
      return;
    }
    if (await hmGoTo(bot, job, "crystals", 9))
      questSetProgress(job, 10);
    return;
  }
  // Stage 7/8: the key in the boss room.
  if (p >= 7 && !job.data.needLight) {
    if (hmZone() !== "boss" && !await questFitForFight(bot, { needs: 4, weapon: !bestSafespotSpell() })) {
      Object.assign(job.data, { retreat: true, prepped: false });
      return;
    }
    if (await hmGoTo(bot, job, "boss", p))
      await hmBossFight(bot, job, p);
    return;
  }
  // Stages 3-6 (and 7 without light): a fungus, carried down by cart and lift.
  const zone = hmZone();
  if (hmHas(HM_FUNGUS) && ["b", "c", "nook", "f", "lift", "east", "boss", "r", "p", "d"].includes(zone)) {
    job.stage = p < 5 ? "lift" : "dark_stairs";
    if (zone === "c" && !hmHas(HM_CHISEL)) {
      await hmTakeChisel(bot, job);
      return;
    }
    if (zone === "c" && p < 5 && !job.data.powered) {
      await hmPowerLift(bot, job);
      return;
    }
    if (await hmGoTo(bot, job, "east", Math.max(p, 5))) {
      job.data.needLight = false;
      questSetProgress(job, 7);
    }
    return;
  }
  // The end cart: known to hold the fungus, or not known and nearer than the puzzle.
  if (job.data.cartAtEnd === true || (job.data.cartAtEnd === undefined && !["a", "e", "s", "q", "ridge"].includes(zone))) {
    job.stage = "end_cart";
    if (!await hmGoTo(bot, job, "b", p))
      return;
    if (!await hmMakeRoom(bot, 1))
      return;
    const took = await hmUseLoc(bot, job, HM_END_CART, HM_END_CART_STAND, "Search", "the end cart", () => hmHas(HM_FUNGUS), null, hmPicker([/^take it/i]));
    job.data.cartAtEnd = took ? undefined : false; // "The cart is empty."
    return;
  }
  // The start cart, the levers and the fungus are reached only by the second back entrance on the ridge.
  if (!await hmGoTo(bot, job, "a", p))
    return;
  await hmCartPuzzle(bot, job);
}

export const HAUNTED_MINE_QUEST = {
  aioId: "hauntedmine",
  name: "Haunted Mine",
  allowCrossWwm: true,
  side: "east",
  // Below the ridge every way out is a ladder, a tunnel or the lift; a death or a teleport is the only quick one.
  isCommitted: (t) => hmInMine(hmZone(t)) || hmZone(t) === "ridge",

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("hauntedmine");
    if (isQuestComplete(status))
      return "complete";
    const started = status !== "not_started";
    if (!started && !bot.isQuestConfirmedComplete("priest in peril")) {
      bot.log("Haunted Mine: Priest in Peril is not complete - deferring");
      return "abort_missing_prereq";
    }
    if (hmMainModal() === HM_PANEL_WINDOW && !job.stage.startsWith("cart"))
      questCloseWindow(bot);
    if (ChatDialog.isOpen()) {
      await hmDialog(bot, hmPicker([/^take it/i, /^yes\.?$/i]), "Haunted Mine");
      job.journalDirty = true;
      return "in_progress";
    }
    if (started && !job.journalText && (job.journalTimeouts ?? 0) < 3) {
      job.stage = "read_journal";
      job.journalDirty = true;
      await Execution.delayTicks(2);
      return "in_progress";
    }
    const zone = hmZone();
    if (await sustainQuestHp(bot, zone === "boss" ? HM_BOSS_EAT : null))
      return "in_progress";
    const floor = hmHas(HM_SHARD) ? 10 : hmHas(HM_CRYSTAL_KEY) ? 9 : 1;
    const p = started ? questProgress(job, HM_STAGES, floor) : 0;

    // Something in the mine on us (possessed pickaxes, skeletal miners, a ghost): deal with it first.
    if (hmInMine(zone) && zone !== "boss" && Game.inCombat()) {
      const foe = Npcs.query().where((n) => n.targetsMe() && n.actions().some((a) => /attack/i.test(String(a ?? "")))).within(6).nearest();
      if (foe) {
        job.stage = "fight_back";
        await questFightAndLoot(bot, { npcNames: [foe.name], npcIds: [foe.id], anchorTile: localTile(), radius: 8, minFoodHp: 0.5, retreatHp: 0.3, needs: "nothing", label: foe.name });
        return "in_progress";
      }
    }

    if (job.data.retreat && zone !== "world") {
      job.stage = "retreat";
      if (zone === "boss" && localTile().x < 2798) { // carts stand in the way that neither the walker nor the server knows of
        const carts = hmBossCarts();
        const path = hmRoomPath((t) => t.x >= 2798, carts);
        if (path && path.length > 1) {
          await DirectNavigator.walk(path[hmClearLeg(path, carts)]);
          await Execution.delayTicks(1);
          return "in_progress";
        }
      }
      await hmGoTo(bot, job, "world", p);
      return "in_progress";
    }
    if (zone === "world") {
      if (job.data.prepped === undefined)
        job.data.prepped = hmNeeds(bot, p).every((r) => invCountById(r.id) >= r.qty) && bot.foodInPack() >= 3
          && (p >= 9 || !!bestSafespotSpell() || bot.isWearingCombatItem(bot.bestGearFor("weapon")));
      const hungry = p >= 5 && p < 9 && bot.foodInPack() < 6 && bot.foodCount() > 0;
      if (!job.data.prepped || job.data.retreat || hungry || hmNeeds(bot, p).some((r) => invCountById(r.id) < r.qty))
        return await hmPrepare(bot, job, p);
    }
    if (p === 0) {
      await hmZealot(bot, job);
      return "in_progress";
    }
    // The key only matters until the lift has run once. Without it, the cart puzzle on the far side may go on.
    if (p < 5 && !hmHas(HM_LIFT_KEY) && !job.data.powered && !["a", "e", "s", "q"].includes(zone)) {
      if (zone !== "world")
        await hmGoTo(bot, job, "world", p);
      else
        await hmPickpocket(bot, job);
      return "in_progress";
    }
    await hmMine(bot, job, p);
    return "in_progress";
  },

  async onFinish(bot, job) {
    await questProtect(null);
    for (let i = 0, out = 0; i < 80 && out < 2; i++) {
      const zone = hmZone();
      out = zone === "world" ? out + 1 : 0; // seen twice: while a new map loads, the ridge reads as open country
      if (zone === "world" || zone === "unknown")
        await Execution.delayTicks(4);
      else
        await hmGoTo(bot, job, "world", 11);
    }
  }
};
