// src/quests/myreque.js: In Search of the Myreque — 2 QP, 6,000 xp in five skills and the quick route to Mort'ton
// Written from the 289 server scripts (quest_routequest, quest_druidspirit) and the m54_52/53/54/153 maps; not yet run
// against a server.
import { ChatDialog, Equipment, Execution, Locs, Npcs, Skills, Tile } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isWithinTile, localTile, walkNear } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { findQuestItem, findQuestLoc, questClearFailure, questFightAndLoot, questFitForFight, questNoteFailure, questPrepCombatAtBank, questProgress, questSetProgress, sustainQuestHp, questWalkedTo } from "./helpers.js";

// ---- Items (289 obj pack) ---------------------------------------------------------------------------
const MYQ_WEAPONS = [[1295, 1], [1281, 2], [1207, 1], [1424, 1], [1339, 1]]; // steel longsword, swords, dagger, mace, warhammer
const MYQ_WEAPON_IDS = MYQ_WEAPONS.map(([id]) => id);
const MYQ_PLANK = 960;
const MYQ_NAILS = 1539; // steel nails; ten per rung
const MYQ_HAMMER = 2347;
const MYQ_COINS = 995;
const MYQ_POUCH = 2958; // stackable: the stack size is the number of charges
const MYQ_POUCH_EMPTY = 2957;
const MYQ_SICKLE = 2963; // blessed silver sickle, the bloom for the pouch
const MYQ_HARVEST = [2974, 2972, 2970]; // pear (3 charges), stem (2), fungi (1)
const MYQ_KEEP = [...MYQ_WEAPON_IDS, MYQ_PLANK, MYQ_NAILS, MYQ_HAMMER, MYQ_COINS, MYQ_POUCH, MYQ_POUCH_EMPTY, MYQ_SICKLE, ...MYQ_HARVEST];
const MYQ_POUCH_NEED = 5; // the boatman refuses fewer charges
const MYQ_POUCH_GOAL = 18; // every ghast on the way to the boatman spends one, nine on one walk

// ---- NPCs, scenery and tiles (m54_52, m54_53, m54_54, m54_153; route_*.npc spawns) --------------------
const MYQ_VANSTROM = new Tile(3503, 3477, 0); // sits in the Hair of the Dog; "Stranger" once Vanstrom has shown himself
const MYQ_CYREG = new Tile(3522, 3284, 0);
const MYQ_BOAT_MORTTON = { ids: [5051], tile: new Tile(3523, 3284, 0), tolerance: 1 };
const MYQ_BOAT_MORTTON_STAND = new Tile(3522, 3285, 0);
const MYQ_BOAT_HOLLOWS = { ids: [5051], tile: new Tile(3498, 3377, 0), tolerance: 1 };
const MYQ_BOAT_HOLLOWS_STAND = new Tile(3498, 3380, 0); // where the boat lands
const MYQ_TREE_SOUTH = { ids: [5005], tile: new Tile(3502, 3426, 0), tolerance: 0 };
const MYQ_TREE_SOUTH_STAND = new Tile(3502, 3425, 0);
const MYQ_TREE_NORTH = { ids: [5005], tile: new Tile(3502, 3431, 0), tolerance: 0 };
const MYQ_TREE_NORTH_STAND = new Tile(3503, 3432, 0);
const MYQ_RUNG_IDS = [5002, 5003]; // rope bridge, broken rope bridge (for 200 ticks after a step on an unmended rung)
const MYQ_CURPILE = new Tile(3508, 3440, 0);
const MYQ_DOORS = { ids: [5060, 5061], tile: new Tile(3509, 3447, 0), tolerance: 1 };
const MYQ_DOORS_STAND = new Tile(3509, 3446, 0);
const MYQ_UG_DOORS = { ids: [5056, 5057, 5058, 5059], tile: new Tile(3500, 9812, 0), tolerance: 1 };
const MYQ_UG_DOORS_STAND = new Tile(3500, 9811, 0);
const MYQ_STALAGMITE = { ids: [5050], tile: new Tile(3492, 9824, 0), tolerance: 0 };
const MYQ_STALAGMITE_STAND = new Tile(3491, 9824, 0);
const MYQ_CAVE_EXIT = (level) => ({ ids: [5046], tile: new Tile(3505, 9831, level), tolerance: 0 });
const MYQ_CAVE_EXIT_STAND = (level) => new Tile(3505, 9832, level);
const MYQ_WALL = { ids: [5052], tile: new Tile(3480, 9837, 0), tolerance: 0 };
const MYQ_WALL_SOUTH = new Tile(3480, 9836, 0);
const MYQ_WALL_NORTH = new Tile(3480, 9838, 0);
const MYQ_LADDER = { ids: [5054], tile: new Tile(3477, 9846, 0), tolerance: 0 };
const MYQ_LADDER_STAND = new Tile(3477, 9845, 0);
const MYQ_TRAPDOOR = { ids: [5055], tile: new Tile(3494, 3464, 0), tolerance: 1 };
const MYQ_TRAPDOOR_STAND = new Tile(3494, 3465, 0);
const MYQ_VELIAF = (level) => new Tile(3506, 9838, level);
const MYQ_HOUND_SPAWN = new Tile(3506, 9834, 0);
const MYQ_MEMBERS = [ // the hideout before the ambush is the level 3 copy of the cave
  { name: "Sani Piliu", tile: new Tile(3508, 9837, 3) }, { name: "Harold Evans", tile: new Tile(3504, 9837, 3) },
  { name: "Radigad Ponfit", tile: new Tile(3509, 9831, 3) }, { name: "Polmafi Ferdygris", tile: new Tile(3514, 9838, 3) },
  { name: "Ivan Strom", tile: new Tile(3513, 9843, 3) }
];
const MYQ_BLOOM = new Tile(3406, 3390, 0); // Nature Spirit's rotting logs, eight bloomables around one tile
const MYQ_BLOOMED = [[3513, "Pick"], [3511, "Take-cutting"], [3509, "Pick"]];
const MYQ_ALTAR = new Tile(3416, 3488, 0); // Paterdomus

// ---- Where we are --------------------------------------------------------------------------------------
const myqBox = (x0, x1, z0, z1) => (t) => !!t && t.x >= x0 && t.x <= x1 && t.z >= z0 && t.z <= z1;
const myqInHideout = myqBox(3502, 3515, 9829, 9846); // any level: 3 before the ambush, 0 after it
const myqInCorridor = (t) => myqBox(3462, 3504, 9795, 9836)(t) && (t.level ?? 0) === 0 && !myqInHideout(t);
const myqInBasement = (t) => myqBox(3468, 3490, 9837, 9850)(t) && (t.level ?? 0) === 0;
const myqOnBridge = (t) => !!t && t.x === 3502 && t.z >= 3427 && t.z <= 3430 && (t.level ?? 0) === 0;
const myqInNorth = (t) => myqBox(3490, 3525, 3431, 3456)(t) && !myqOnBridge(t);
const myqInSouth = (t) => myqBox(3456, 3519, 3328, 3426)(t) && !myqOnBridge(t);

function myqZone(t = localTile()) {
  if (!t)
    return "world";
  if (t.z > 6000) {
    if (myqInHideout(t))
      return (t.level ?? 0) === 1 || (t.level ?? 0) === 2 ? "cutscene" : "hideout"; // the ambush plays in copies on levels 1-2
    if (myqInBasement(t))
      return "basement";
    if (myqInCorridor(t))
      return "corridor";
    return "cutscene";
  }
  if (myqOnBridge(t))
    return "bridge";
  if (myqInNorth(t))
    return "north";
  if (myqInSouth(t))
    return "south";
  return "world";
}

// ---- Journal (routequest_journal.rs2; constants in quest_routequest.constant) ----------------------------
// Each line first appears at its stage and stays, struck through, ever after: newest first.
const MYQ_STAGES = [
  [97, /climbed out of the\s*basement/],
  [95, /find a way up to the\s*surface|climbed up the ladder in the inn basement/],
  [90, /secret\s*wall/],
  [85, /killed the hell hound/],
  [80, /vanstrom killed sani and harold/],
  [70, /tried talking to veliaf but he was still busy/],
  [65, /met veliaf, he seems to be the leader/],
  [60, /entered an underground area/],
  [55, /unlock the door for me now/],
  [52, /came across a guard called/],
  [25, /borrowed the\s*boat\s*and travelled/],
  [20, /loaned me the use of his boat|but i can use his/],
  [15, /persuaded\s*the\s*boatman/],
  [10, /won't take me to the\s*myreque's hideout/],
  [5, /asked me to take some\s*weapons/]
];

// ---- Dialogue -------------------------------------------------------------------------------------------
// A picker gets the options on screen and names one, or null to walk away from a menu nobody planned for.
// Lines in `once` are taken one time per talk, because these menus come back after every answer.
function myqPicker(lines, once = []) {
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

const MYQ_VANSTROM_TALK = () => myqPicker([/^yes, i'll do it/i, /^perhaps i could help you/i, /^why do they need help/i]);
// Each page of Cyreg's menu has exactly one line that leads to the next; the last gives the boat for six planks.
const MYQ_CYREG_TALK = () => myqPicker([
  /^give wooden planks to cyreg/i, /^yes, i'll pay ten gold/i, /they'll just die without weapons/i, /^resourceful enough to get their own/i,
  /deaths are on your head/i, /^what kind of a man are you/i
]);
const MYQ_MEMBER_TALK = () => myqPicker([/^ok,? thanks/i]);
const MYQ_VELIAF_TALK = () => myqPicker([/^not yet, i'll go do that now/i, /^ok,? thanks/i], [/^how do i get out of here/i]);

// Curpile's three questions are drawn at random from six; each one's five answers are unique to it, so the
// answer is read off the menu itself. The first menu has one line that leads there; the others hurt or end it.
function myqCurpilePick(options) {
  const has = (s) => options.some((o) => o.toLowerCase() === s.toLowerCase());
  const pick = (s) => options.find((o) => o.toLowerCase() === s.toLowerCase()) ?? null;
  if (options.some((o) => /^i've come to help the myreque/i.test(o)))
    return options.find((o) => /^i've come to help the myreque/i.test(o));
  if (has("Ivan Strom"))
    return pick("Ivan Strom"); // the youngest
  if (has("Polmafi Ferdygris"))
    return pick("Polmafi Ferdygris"); // the scholar
  if (has("Harold Evans"))
    return pick("Veliaf Hurtz"); // the leader
  if (has("Santi Peliou"))
    return pick("Sani Piliu"); // the only woman
  if (has("Cyreg Paddlehorn"))
    return pick("Cyreg Paddlehorn"); // the boatman
  if (has("Drakan"))
    return pick("Drakan"); // the ruling family
  return null;
}

async function myqDialog(bot, pick, label) {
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

async function myqTalk(bot, job, names, tile, pick, label, radius = 8) {
  const npc = Npcs.query().name(...names).withinOf(tile, radius).nearest();
  if (!npc) {
    if (!isWithinTile(tile, 3))
      await walkNear(tile, 2, false);
    else
      questNoteFailure(bot, job.data, label);
    return null;
  }
  bot.status = `In Search of the Myreque: talking to ${npc.name || label}`;
  if (!await interactAny(npc, ["Talk-to"]))
    return null;
  if (!await Execution.delayUntil(() => ChatDialog.isOpen(), 9000))
    return "";
  const said = await myqDialog(bot, pick, label);
  job.journalDirty = true;
  return said;
}

// Clicks scenery from `stand` and waits for `done`; reads whatever it says on the way.
async function myqUseLoc(bot, job, spec, stand, ops, label, done, pick = myqPicker([]), waitMs = 8000) {
  if (done())
    return true;
  if (!isWithinTile(stand, 1)) {
    bot.status = `In Search of the Myreque: walking to ${label}`;
    await walkNear(stand, 1, false);
    if (!questWalkedTo(bot, job.data, stand, 3, label))
      return false;
  }
  const loc = findQuestLoc(spec);
  if (!loc) {
    questNoteFailure(bot, job.data, label);
    await Execution.delayTicks(2);
    return false;
  }
  bot.status = `In Search of the Myreque: ${ops[0]} ${label}`;
  if (!await interactAny(loc, ops))
    return false;
  await Execution.delayUntil(() => done() || ChatDialog.isOpen(), waitMs);
  if (ChatDialog.isOpen()) {
    await myqDialog(bot, pick, label);
    await Execution.delayUntil(done, waitMs); // a boat ride takes 13 ticks after the fare
  }
  await Execution.delayUntil(done, 3000);
  if (done()) {
    questClearFailure(job.data, label);
    return true;
  }
  questNoteFailure(bot, job.data, label);
  return false;
}

// ---- Items held -------------------------------------------------------------------------------------------
const myqHas = (id, qty = 1) => invCountById(id) >= qty;
const myqBanked = (bot, id) => bot.cachedBankOnly.get(id) ?? 0;
const myqHarvest = () => MYQ_HARVEST.reduce((s, id) => s + invCountById(id), 0);

// The quest weapons only count in the pack: wielding one hides it from the boatman, Curpile and Veliaf.
async function myqUnwieldQuestWeapons() {
  for (const eq of Equipment.items()) {
    if (eq && MYQ_WEAPON_IDS.includes(eq.id) && eq.name) {
      await Equipment.unequip(eq.name);
      await Execution.delayTicks(1);
      return true;
    }
  }
  return false;
}

function myqNeeds(bot, p) {
  const req = [];
  if (p < 70)
    req.push(...MYQ_WEAPONS.map(([id, qty]) => ({ id, qty })));
  if (p <= 15)
    req.push({ id: MYQ_PLANK, qty: 6 });
  else if (p < 52)
    req.push({ id: MYQ_PLANK, qty: 3 });
  if (p < 52)
    req.push({ id: MYQ_NAILS, qty: 30 }, { id: MYQ_HAMMER, qty: 1 });
  if (p < 97)
    req.push({ id: MYQ_COINS, qty: 50 }); // ten gold a boat ride
  if (p <= 15) {
    const charges = invCountById(MYQ_POUCH) + myqBanked(bot, MYQ_POUCH);
    req.push({ id: MYQ_POUCH, qty: Math.max(1, charges), anyOf: [MYQ_POUCH, MYQ_POUCH_EMPTY] });
    // The sickle's bloom refills it: a must below five charges, and taken along for the top-up when it is banked.
    if (charges < MYQ_POUCH_NEED || (charges < MYQ_POUCH_GOAL && myqBanked(bot, MYQ_SICKLE) > 0))
      req.push({ id: MYQ_SICKLE, qty: 1 });
  }
  return req;
}

const myqMissing = (bot, p) => myqNeeds(bot, p).filter((r) => (r.anyOf ?? [r.id]).reduce((s, id) => s + invCountById(id), 0) < r.qty);

async function myqPrepare(bot, job, p) {
  job.stage = "prepare";
  const fight = p >= 65 && p < 85;
  const res = await questPrepCombatAtBank(bot, {
    bankTile: BANKS_2004.canifis.tile, required: myqNeeds(bot, p), optionalFood: fight ? 20 : 12, minFood: fight ? 8 : 3,
    keepIds: MYQ_KEEP, label: "In Search of the Myreque"
  });
  await myqUnwieldQuestWeapons();
  if (res === "ready") {
    Object.assign(job.data, { prepped: true, retreat: false });
    return "in_progress";
  }
  if (res === "missing_items")
    bot.log(`In Search of the Myreque: missing ${myqMissing(bot, p).map((r) => `${r.qty}x ${r.id}`).join(", ") || "items"}`);
  return { missing_items: "abort_missing_items", not_ready: "abort_not_ready" }[res] ?? "in_progress";
}

// ---- The druid pouch: the boatman wants five charges, and every ghast that attacks on the way spends one --
async function myqFillPouch(bot, job) {
  job.stage = "fill_pouch";
  const pouch = findQuestItem(MYQ_POUCH) ?? findQuestItem(MYQ_POUCH_EMPTY);
  if (!pouch)
    return "need_bank";
  if (myqHarvest() >= 3) {
    const before = invCountById(MYQ_POUCH);
    await interactAny(pouch, ["Fill"]);
    await Execution.delayUntil(() => invCountById(MYQ_POUCH) > before, 4000);
    return "in_progress";
  }
  for (const [id, op] of MYQ_BLOOMED) { // grown things fall back after 25 ticks, so they are picked at once
    const loc = Locs.query().where((l) => l.id === id).within(3).nearest();
    if (!loc)
      continue;
    if (invFree() === 0) {
      const bite = bot.heldFood();
      if (bite)
        await interactAny(bite, ["Eat"]);
      return "in_progress";
    }
    const before = myqHarvest();
    await interactAny(loc, [op]);
    await Execution.delayUntil(() => myqHarvest() > before, 5000);
    return "in_progress";
  }
  if (!myqHas(MYQ_SICKLE))
    return "need_bank";
  if (Skills.effective("prayer") < 1) {
    job.stage = "recharge_prayer";
    if (!isWithinTile(MYQ_ALTAR, 3)) {
      await bot.safeWalkNear(MYQ_ALTAR, 2, "the Paterdomus altar");
      return "in_progress";
    }
    const altar = Locs.query().name("Altar").within(8).nearest();
    if (altar && await interactAny(altar, ["Pray-at", "Pray"]))
      await Execution.delayUntil(() => Skills.effective("prayer") >= Skills.level("prayer"), 5000);
    return "in_progress";
  }
  if (!isWithinTile(MYQ_BLOOM, 0)) {
    bot.status = "In Search of the Myreque: walking to the rotting logs";
    await bot.safeWalkNear(MYQ_BLOOM, 0, "the rotting logs");
    return "in_progress";
  }
  await interactAny(findQuestItem(MYQ_SICKLE), ["Cast Bloom"]);
  await Execution.delayUntil(() => Locs.query().where((l) => MYQ_BLOOMED.some(([id]) => id === l.id)).within(2).exists(), 5000);
  return "in_progress";
}

// ---- Getting about: the zones and the scenery between them ----------------------------------------------
function myqEdges(p) {
  const e = {
    world: { south: p >= 20 && myqHas(MYQ_COINS, 10), basement: p >= 97 },
    south: { world: p >= 25, bridge: true },
    bridge: { south: true, north: true },
    north: { bridge: true, corridor: p >= 55 },
    corridor: { north: true, hideout: Skills.level("agility") >= 25, basement: p >= 90 },
    hideout: { corridor: true },
    basement: { corridor: p >= 90, world: true },
    cutscene: {}
  };
  return e;
}

function myqNextHop(from, to, p) {
  if (from === to)
    return null;
  const edges = myqEdges(p);
  const prev = new Map([[from, null]]);
  const queue = [from];
  while (queue.length) {
    const z = queue.shift();
    for (const [n, open] of Object.entries(edges[z] ?? {})) {
      if (!open || prev.has(n))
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

// One rung at a time. A rung that has never been mended breaks under a step for 200 ticks; mending it takes a
// plank, ten nails and the hammer, and moves us onto it. The rungs' state is server-only, so we try.
async function myqBridgeStep(bot, job, dz) {
  const here = localTile();
  const z = here.z + dz;
  const rung = Locs.query().where((l) => MYQ_RUNG_IDS.includes(l.id) && l.tile().x === 3502 && l.tile().z === z).within(4).nearest();
  if (!rung) {
    questNoteFailure(bot, job.data, `bridge rung ${z}`);
    await Execution.delayTicks(2);
    return "in_progress";
  }
  const moved = () => localTile()?.z === z;
  const canMend = myqHas(MYQ_PLANK) && myqHas(MYQ_NAILS, 10) && myqHas(MYQ_HAMMER);
  const mended = (job.data.rungs ??= {});
  const ops = rung.id === 5003 || (dz > 0 && canMend && !mended[z]) ? ["Repair"] : ["Walk-here"];
  if (ops[0] === "Repair" && !canMend) {
    await Execution.delayTicks(5);
    return "need_bank";
  }
  bot.status = `In Search of the Myreque: ${ops[0] === "Repair" ? "mending" : "crossing"} the rope bridge (${z})`;
  await interactAny(rung, ops);
  await Execution.delayUntil(() => moved() || ChatDialog.isOpen(), 5000);
  if (ChatDialog.isOpen()) // "The bridge looks pretty old..."
    await myqDialog(bot, myqPicker([]), "rope bridge");
  if (moved()) {
    mended[z] = true;
    questClearFailure(job.data, `bridge rung ${z}`);
  } else if (ops[0] === "Repair") {
    mended[z] = true; // "You have already fixed this part of the bridge": walk on next time
  } else {
    mended[z] = false;
  }
  return "in_progress";
}

// One hop towards `target`; "need_bank" when a hop wants something we do not carry.
async function myqGoTo(bot, job, target, p) {
  const zone = myqZone();
  if (zone === target)
    return "here";
  if (zone === "cutscene") {
    job.stage = "cutscene";
    await Execution.delayTicks(3);
    return "in_progress";
  }
  const hop = myqNextHop(zone, target, p);
  if (!hop) {
    if (zone === "world" && target !== "world" && p >= 20 && !myqHas(MYQ_COINS, 10))
      return "need_bank";
    questNoteFailure(bot, job.data, `no way from ${zone} to ${target}`);
    await Execution.delayTicks(3);
    return "in_progress";
  }
  job.stage = `walk_${zone}_to_${hop}`;
  const into = (z) => () => myqZone() === z;
  switch (`${zone}>${hop}`) {
  case "world>south":
    if (!isWithinTile(MYQ_BOAT_MORTTON_STAND, 2)) {
      bot.status = "In Search of the Myreque: walking to Mort'ton";
      await bot.safeWalkNear(MYQ_BOAT_MORTTON_STAND, 1, "Mort'ton boat");
      return "in_progress";
    }
    await myqUseLoc(bot, job, MYQ_BOAT_MORTTON, MYQ_BOAT_MORTTON_STAND, ["Board"], "the swamp boat", into("south"), MYQ_CYREG_TALK(), 15000);
    break;
  case "world>basement":
    if (!isWithinTile(MYQ_TRAPDOOR_STAND, 2)) {
      await bot.safeWalkNear(MYQ_TRAPDOOR_STAND, 1, "the inn trapdoor");
      return "in_progress";
    }
    await myqUseLoc(bot, job, MYQ_TRAPDOOR, MYQ_TRAPDOOR_STAND, ["Open"], "the inn trapdoor", into("basement"));
    break;
  case "south>world":
    await myqUseLoc(bot, job, MYQ_BOAT_HOLLOWS, MYQ_BOAT_HOLLOWS_STAND, ["Board"], "the swamp boat", into("world"), myqPicker([]), 15000);
    break;
  case "south>bridge":
    await myqUseLoc(bot, job, MYQ_TREE_SOUTH, MYQ_TREE_SOUTH_STAND, ["Climb up"], "the tree south of the bridge", into("bridge"));
    break;
  case "bridge>south":
    if (localTile().z > 3427)
      return await myqBridgeStep(bot, job, -1);
    await myqUseLoc(bot, job, MYQ_TREE_SOUTH, localTile(), ["Climb down"], "the tree south of the bridge", into("south"));
    break;
  case "bridge>north":
    if (localTile().z < 3430)
      return await myqBridgeStep(bot, job, 1);
    await myqUseLoc(bot, job, MYQ_TREE_NORTH, localTile(), ["Climb down"], "the tree north of the bridge", into("north"));
    job.journalDirty = true;
    break;
  case "north>bridge":
    await myqUseLoc(bot, job, MYQ_TREE_NORTH, MYQ_TREE_NORTH_STAND, ["Climb up"], "the tree north of the bridge", into("bridge"));
    break;
  case "north>corridor":
    await myqUseLoc(bot, job, MYQ_DOORS, MYQ_DOORS_STAND, ["Open"], "the hideout doors", into("corridor"));
    job.journalDirty = true;
    break;
  case "corridor>north":
    await myqUseLoc(bot, job, MYQ_UG_DOORS, MYQ_UG_DOORS_STAND, ["Open", "Walk-through"], "the wooden doors", into("north"));
    break;
  case "corridor>hideout":
    await myqUseLoc(bot, job, MYQ_STALAGMITE, MYQ_STALAGMITE_STAND, ["Squeeze-past"], "the stalagmite", into("hideout"));
    break;
  case "hideout>corridor": {
    const level = localTile().level ?? 0;
    await myqUseLoc(bot, job, MYQ_CAVE_EXIT(level), MYQ_CAVE_EXIT_STAND(level), ["Enter"], "the cave entrance", into("corridor"));
    break;
  }
  case "corridor>basement":
    await myqUseLoc(bot, job, MYQ_WALL, MYQ_WALL_SOUTH, ["Search"], "the basement wall", into("basement"));
    job.journalDirty = true;
    break;
  case "basement>corridor":
    await myqUseLoc(bot, job, MYQ_WALL, MYQ_WALL_NORTH, ["Search"], "the basement wall", into("corridor"));
    break;
  case "basement>world":
    await myqUseLoc(bot, job, MYQ_LADDER, MYQ_LADDER_STAND, ["Climb-up"], "the basement ladder", into("world"));
    job.journalDirty = true;
    break;
  default:
    questNoteFailure(bot, job.data, `hop ${zone}>${hop}`);
    await Execution.delayTicks(2);
  }
  return "in_progress";
}

// ---- The hideout ------------------------------------------------------------------------------------------
async function myqIntroduce(bot, job) {
  job.stage = "introduce";
  const met = (job.data.met ??= {});
  for (const { name, tile } of MYQ_MEMBERS) {
    if (met[name])
      continue;
    const said = await myqTalk(bot, job, [name], tile, MYQ_MEMBER_TALK(), name, 10);
    if (said)
      met[name] = true;
    else if (said === null && (job.data.stepFails?.[name] ?? 0) >= 3)
      met[name] = true; // gone or out of reach: Veliaf will tell us if anyone is still missing
    return;
  }
  if (!await questFitForFight(bot, { needs: 8 })) { // handing him the weapons starts the ambush, and it ends with the hound on us
    Object.assign(job.data, { retreat: true, prepped: false });
    return;
  }
  const said = await myqTalk(bot, job, ["Veliaf Hurtz"], MYQ_VELIAF(3), MYQ_VELIAF_TALK(), "Veliaf", 10);
  if (said && /introduced yourself to the rest of the gang/i.test(said))
    job.data.met = {}; // someone was missed: go round again
  if (said && /these weapons look great/i.test(said))
    questSetProgress(job, 70);
}

async function myqHound(bot, job) {
  job.stage = "skeleton_hellhound";
  const hound = () => Npcs.query().where((n) => n.id === 1575).within(14).nearest();
  if (!hound()) {
    if (Date.now() - (job.data.houndSeenAt ?? 0) < 6000) {
      await Execution.delayTicks(2);
      return;
    }
    job.journalDirty = true; // dead already: the journal says 85
    // Not there at all: squeezing in again calls a new one, so leave by the cave entrance after a short look.
    if (!job.data.houndLookAt || Date.now() - job.data.houndLookAt < 15000) {
      job.data.houndLookAt ??= Date.now();
      await Execution.delayTicks(3);
      return;
    }
    job.data.houndLookAt = 0;
    if (!await questFitForFight(bot, { needs: 8 })) { // squeezing in calls a new one
      Object.assign(job.data, { retreat: true, prepped: false });
      return;
    }
    await myqGoTo(bot, job, "corridor", 80);
    return;
  }
  job.data.houndSeenAt = Date.now();
  job.data.houndLookAt = 0;
  const res = await questFightAndLoot(bot, {
    npcNames: ["Skeleton Hellhound"], npcIds: [1575], anchorTile: MYQ_HOUND_SPAWN, radius: 14, minFoodHp: 0.55, retreatHp: 0.3, needs: 0, label: "Skeleton Hellhound"
  });
  if (res === "retreat_low_hp")
    Object.assign(job.data, { retreat: true, prepped: false });
}

// ---- The quest -------------------------------------------------------------------------------------------
async function myqStep(bot, job, p) {
  const zone = myqZone();
  if (p === 0 || p >= 97) {
    job.stage = p ? "stranger" : "talk_vanstrom";
    const res = await myqGoTo(bot, job, "world", p);
    if (res !== "here")
      return res;
    if (!isWithinTile(MYQ_VANSTROM, 4)) {
      bot.status = "In Search of the Myreque: walking to the Hair of the Dog";
      await bot.safeWalkNear(MYQ_VANSTROM, 2, "the Hair of the Dog inn");
      return "in_progress";
    }
    await myqTalk(bot, job, ["Vanstrom Klause", "Stranger"], MYQ_VANSTROM, MYQ_VANSTROM_TALK(), "Vanstrom Klause", 6);
    return "in_progress";
  }
  if (p <= 15) {
    // Five charges are a must; topping up before the walk south is worth it while there is prayer.
    const charges = invCountById(MYQ_POUCH);
    if (charges >= MYQ_POUCH_GOAL || (charges >= MYQ_POUCH_NEED && Skills.effective("prayer") < 1))
      job.data.pouchTopped = true;
    if (charges < MYQ_POUCH_NEED || (!job.data.pouchTopped && myqHas(MYQ_SICKLE) && !isWithinTile(MYQ_CYREG, 40)))
      return await myqFillPouch(bot, job);
    job.stage = "talk_cyreg";
    if (zone !== "world")
      return await myqGoTo(bot, job, "world", p);
    if (!isWithinTile(MYQ_CYREG, 5)) {
      bot.status = "In Search of the Myreque: walking to the Mort'ton boatman";
      await bot.safeWalkNear(MYQ_CYREG, 2, "Cyreg Paddlehorn");
      return "in_progress";
    }
    const said = await myqTalk(bot, job, ["Cyreg Paddlehorn"], MYQ_CYREG, MYQ_CYREG_TALK(), "Cyreg Paddlehorn", 8);
    if (said && /you can take the boat/i.test(said))
      questSetProgress(job, 20);
    else if (said && /many charges in that/i.test(said))
      job.data.pouchTopped = false;
    return "in_progress";
  }
  if (p < 52) {
    // Stage 20: the first boat ride (25); 25: the bridge and the tree beyond it (52).
    job.stage = p < 25 ? "boat_to_hollows" : "cross_bridge";
    const res = await myqGoTo(bot, job, "north", p < 25 ? 25 : p);
    if (res === "here")
      job.journalDirty = true;
    return res === "here" ? "in_progress" : res;
  }
  if (p === 52) {
    job.stage = "curpile";
    const res = await myqGoTo(bot, job, "north", p);
    if (res !== "here")
      return res;
    const said = await myqTalk(bot, job, ["Curpile Fyod"], MYQ_CURPILE, myqCurpilePick, "Curpile Fyod", 10);
    if (said && /i believes ya/i.test(said))
      questSetProgress(job, 55);
    else if (said && /get outa here/i.test(said))
      await Execution.delayTicks(8); // knocked out: we wake up in Mort'ton
    return "in_progress";
  }
  // The ambush ends with the hound on us before the journal (not read in combat) says 80.
  if (p >= 65 && p < 85 && Npcs.query().where((n) => n.id === 1575 && n.targetsMe()).within(14).exists()) {
    await myqHound(bot, job);
    return "in_progress";
  }
  if (p < 80 || p === 85) {
    job.stage = p === 55 ? "enter_hideout" : p === 85 ? "veliaf_exit" : p >= 70 ? "veliaf_again" : "hideout";
    const res = await myqGoTo(bot, job, "hideout", p);
    if (res !== "here")
      return res;
    const level = localTile().level ?? 0;
    if (p < 65 || p >= 70) {
      if (p >= 70 && p < 80 && !await questFitForFight(bot, { needs: 8 })) { // this talk ends with the hound on us
        Object.assign(job.data, { retreat: true, prepped: false });
        return "in_progress";
      }
      const said = await myqTalk(bot, job, ["Veliaf Hurtz"], MYQ_VELIAF(level), MYQ_VELIAF_TALK(), "Veliaf", 10);
      if (said && p === 85 && /how do i get out of here/i.test(said))
        questSetProgress(job, 90);
      if (said && p < 65)
        questSetProgress(job, 65);
      if (p >= 70)
        await Execution.delayTicks(4); // the ambush plays out
      return "in_progress";
    }
    await myqIntroduce(bot, job);
    return "in_progress";
  }
  if (p === 80) {
    const res = await myqGoTo(bot, job, "hideout", p);
    if (res !== "here")
      return res;
    await myqHound(bot, job);
    return "in_progress";
  }
  // 90: through the false wall (95); 95: the ladder up into Canifis (97).
  job.stage = p === 90 ? "secret_wall" : "basement_ladder";
  const res = await myqGoTo(bot, job, p === 90 ? "basement" : "world", p);
  if (res === "here")
    job.journalDirty = true;
  return res === "here" ? "in_progress" : res;
}

export const MYREQUE_QUEST = {
  aioId: "myreque",
  name: "In Search of the Myreque",
  allowCrossWwm: true,
  side: "east",
  // Under the swamp and in the Hollows the way out is a boat and a rope bridge; a death there is the only fast exit.
  isCommitted: (t) => myqZone(t) !== "world",

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("myreque");
    if (isQuestComplete(status))
      return "complete";
    const started = status !== "not_started";
    if (!started) {
      if (!bot.isQuestConfirmedComplete("nature spirit")) {
        bot.log("In Search of the Myreque: Nature Spirit is not complete - deferring");
        return "abort_missing_prereq";
      }
      if (Skills.level("agility") < 25) {
        bot.log("In Search of the Myreque: the stalagmite into the hideout needs Agility 25");
        return "abort_not_ready";
      }
    }
    if (ChatDialog.isOpen()) {
      await myqDialog(bot, myqPicker([/^ok,? thanks/i]), "In Search of the Myreque");
      job.journalDirty = true;
      return "in_progress";
    }
    if (started && !job.journalText && (job.journalTimeouts ?? 0) < 3) {
      job.stage = "read_journal";
      job.journalDirty = true;
      await Execution.delayTicks(2);
      return "in_progress";
    }
    if (await sustainQuestHp(bot, myqZone() === "hideout" ? 0.6 : null))
      return "in_progress";
    const p = started ? questProgress(job, MYQ_STAGES, 5) : 0;
    const zone = myqZone();
    if (job.data.prepped === undefined)
      job.data.prepped = myqMissing(bot, p).length === 0 && bot.foodInPack() >= 3;

    // Low with nothing to eat, or back from the dead: out the way we came, then the Canifis bank.
    if (job.data.retreat && zone !== "world") {
      job.stage = "retreat";
      await myqGoTo(bot, job, "world", p);
      return "in_progress";
    }
    if (zone === "world") {
      const short = p > 0 && p < 97 && myqMissing(bot, p).length > 0;
      const hungry = p >= 65 && p < 85 && bot.foodInPack() < 4 && bot.foodCount() > 0;
      if (!job.data.prepped || short || hungry || job.data.retreat)
        return await myqPrepare(bot, job, p);
    } else if (Equipment.items().some((i) => i && MYQ_WEAPON_IDS.includes(i.id)) && p < 70) {
      await myqUnwieldQuestWeapons();
      return "in_progress";
    }
    const res = await myqStep(bot, job, p);
    if (res === "need_bank") {
      Object.assign(job.data, { prepped: false, retreat: zone !== "world" });
      return "in_progress";
    }
    return res;
  },

  async onFinish(bot, job) {
    // Finished in Canifis; a stop half way leaves by the boat or the inn basement.
    for (let i = 0; i < 16 && myqZone() !== "world"; i++) {
      const p = questProgress(job, MYQ_STAGES, 5);
      if (myqZone() === "cutscene")
        await Execution.delayTicks(3);
      else
        await myqGoTo(bot, job, "world", isQuestComplete(bot.liveQuestStatusByAioId("myreque")) ? 105 : p);
    }
  }
};
