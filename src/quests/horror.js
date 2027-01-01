// src/quests/horror.js: Horror from the Deep — 2 QP, 46,620 Magic, Strength and Ranged xp and a god book casket
// Facts from the 289 server scripts (quest_horror) and the m38_71, m39_56, m39_72, m39_156 maps; some stands from the
// client's own quest definition. Not yet run against a server.
import { ChatDialog, Execution, Game, Npcs, Prayer, Skills, Tile } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isWithinTile, localTile, walkNear } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { BARCRAWL_QUEST } from "./barcrawl.js";
import { PROTECT_MELEE, PROTECT_MISSILES, findQuestItem, hmListen, questClearFailure, questCloseWindow, questMainModal, questNoteFailure, questProtect, questSetProgress, questStripGearAtBank, sustainQuestHp } from "./helpers.js";
import { ardBox, ardPass, ardReadDialog, ardSaid, ardTalk, ardUseLoc, ardWear, ardWorn } from "./p2pArdougne.js";
import { bestSafespotSpell } from "./safespot.js";

const HD_BANK = BANKS_2004.seers.tile;
const HD_ALTAR = new Tile(2694, 3463, 0); // Seers' Village church

// ---- Items ----
const HD_AIR = 556, HD_WATER = 555, HD_EARTH = 557, HD_FIRE = 554, HD_DEATH = 560;
const HD_HAMMER = 2347;
const HD_PLANK = 960;
const HD_NAILS = 1539;
const HD_TAR = 1939;
const HD_GLASS = 1775;
const HD_TINDERBOX = 590;
const HD_KEY = 3848;
const HD_BLADES = [1205, 1277, 1321, 1203, 1279, 1323]; // one stab or slash weapon stays in the wall
const HD_ARROWS = [882, 884, 886, 888, 890, 892];
const HD_BOWS = [[861, 50, 5], [857, 40, 5], [853, 30, 4], [849, 20, 3]]; // bow, Ranged level, best arrow
const HD_POTIONS = [143, 141, 139, 2434];

// Runes for one fight each: about 20 blasts kill either of them. The junior gets Wind Blasts, the mother ten of each kind.
const HD_JUNIOR_RUNES = { [HD_DEATH]: 30, [HD_AIR]: 90 };
const HD_MOTHER_RUNES = { [HD_DEATH]: 40, [HD_AIR]: 130, [HD_WATER]: 30, [HD_EARTH]: 40, [HD_FIRE]: 50 };

// ---- The two dagannoths (npc ids). The mother changes every 30 ticks and only her one weakness hurts her ----
const HD_JUNIOR = [1347]; // 1344 to 1346 only rise out of the water
const HD_MOTHER = [1348, 1349, 1350, 1351, 1352, 1353, 1354, 1355, 1356];
const HD_SPELLS = { 1351: "Wind Blast", 1352: "Water Blast", 1353: "Fire Blast", 1354: "Earth Blast" };
const HD_FORM_RANGED = 1355;
const HD_FORM_MELEE = 1356;
const HD_BLAST_LEVEL = 59;
const HD_FIGHT_FOOD = 18;
const HD_MOTHER_FOOD = 9;

// ---- Places. Each is a pocket of its own, joined by scripted ladders and doors only ----
// An octagon of walls with the doorway tile south of it.
function hdInTower(t) {
  const cut = Math.max(0, 3639 - t.z, t.z - 3642);
  return (t.x === 2509 && t.z === 3636) || (t.z >= 3637 && t.z <= 3644 && t.x >= 2505 + cut && t.x <= 2512 - cut);
}

const HD_ZONES = [
  ["copy", ardBox(2432, 2495, 4544, 4607)], // the broken lighthouse of the quest
  ["wall", ardBox(2496, 2559, 4608, 4626, 1)], // basement before the strange wall
  ["ledge", ardBox(2496, 2559, 4627, 4671, 1)], // behind it
  ["cavern", ardBox(2496, 2559, 4608, 4671, 0)],
  ["after", ardBox(2496, 2559, 9984, 10002, 1)], // the same basement once the quest is done
  ["after_ledge", ardBox(2496, 2559, 10003, 10047, 1)],
  ["after_cavern", ardBox(2496, 2559, 9984, 10047, 0)],
  ["real", (t) => !!t && hdInTower(t)]
];
const hdZone = (t = localTile()) => HD_ZONES.find(([, inside]) => inside(t))?.[0] ?? "world";
const hdFloor = () => localTile()?.level ?? 0;
const hdWhere = () => `${hdZone()}${hdFloor()}`;

const HD_LARRISSA = new Tile(2508, 3635, 0);
const HD_DOOR = new Tile(2509, 3635, 0);
const HD_WALL = new Tile(2515, 4626, 1);
const HD_CAVERN = new Tile(2515, 4632, 0);
const HD_PIPE = { loc: { ids: [2287] }, op: "Squeeze-through", label: "outpost pipe", waitMs: 9000 };
const hdInCourse = ardBox(2527, 2556, 3540, 3558, 0);
const HD_JOSSIK = new Tile(2518, 4634, 0);
const HD_GUNNJORN = new Tile(2540, 3548, 0);
const HD_BRIDGE = [
  { side: "west", id: 4615, stand: new Tile(2596, 3608, 0), across: (t) => t.x >= 2598 },
  { side: "east", id: 4616, stand: new Tile(2598, 3608, 0), across: (t) => t.x <= 2596 }
];

const hdHas = (id) => invCountById(id) > 0;
const hdOwned = (bot, id) => invCountById(id) + (bot.cachedBankOnly.get(id) ?? 0);

// ---- Journal (horror_journal.rs2) ----
function hdJournal(job, started) {
  const tagged = String(job.journalText ?? "").toLowerCase().replace(/@(?!str@)[a-z0-9]{3}@/g, "").replace(/[|\s]+/g, " ");
  const text = tagged.replace(/@str@/g, "").replace(/\s+/g, " ");
  const p = !started ? 0
    : /i must defeat these sea monsters/.test(text) ? 5
    : /i must search this place/.test(text) ? 4
    : /i repaired the bridge leading to rellekka/.test(text) ? 2
    : /larrissa is very worried/.test(text) ? 1 : null;
  return {
    p,
    // Done or not, the bridge line has the same words: only the strike-through differs.
    bridge: /@str@ ?i need to repair the bridge/.test(tagged) || p >= 2,
    askedKey: /use the key i got from gunnjorn/.test(text),
    tar: /re-tarred the lighthouse torch/.test(text), glass: /fixed the lighthouse lens/.test(text), light: /relit the lighthouse torch/.test(text)
  };
}

// ---- The kit: everything for the bridge, the lamp, the wall and the junior in one pack ----
const hdBridgeDone = (job, F) => F.bridge || HD_BRIDGE.every(({ side }) => job.data.fixed?.[side]);

function hdLampParts(job, p, F) {
  if (p >= 4)
    return [];
  return [[HD_TAR, F.tar], [HD_GLASS, F.glass], [HD_TINDERBOX, F.light]].filter(([id, done]) => !done && !job.data.lamp?.[id]).map(([id]) => id);
}

function hdTools(bot, job, p, F) {
  const need = hdLampParts(job, p, F).map((id) => ({ id, qty: 1 }));
  if (p <= 1 && !hdBridgeDone(job, F)) {
    const halves = HD_BRIDGE.filter(({ side }) => !job.data.fixed?.[side]).length;
    need.push({ id: HD_HAMMER, qty: 1 }, { id: HD_PLANK, qty: halves }, { id: HD_NAILS, qty: 4 * halves });
  }
  if (p < 4 || job.data.wallShort)
    need.push({ id: HD_BLADES[0], qty: 1, anyOf: HD_BLADES }, { id: HD_ARROWS[0], qty: 1, anyOf: HD_ARROWS });
  if (p <= 1 && hdOwned(bot, HD_KEY) > 0)
    need.push({ id: HD_KEY, qty: 1 });
  return need;
}

// The full number of runes when we own them, but no trip to a shop as long as two thirds are left.
function hdRunes(bot, p) {
  const want = {};
  for (const set of p >= 5 ? [HD_MOTHER_RUNES] : [HD_JUNIOR_RUNES, HD_MOTHER_RUNES]) {
    for (const [id, qty] of Object.entries(set))
      want[id] = (want[id] ?? 0) + qty;
  }
  for (const id of [HD_AIR, HD_WATER, HD_EARTH, HD_FIRE])
    want[id] += 1; // the wall keeps one of each
  return Object.entries(want).map(([id, qty]) => ({ id: Number(id), qty: Math.max(Math.ceil(qty * 0.67), Math.min(qty, hdOwned(bot, Number(id)))) }));
}

// For the two forms that spells do not hurt: our best weapon, and a bow with arrows.
function hdWeapons(bot) {
  const blade = bot.bestGearFor("weapon")?.id ?? null;
  const usable = HD_BOWS.filter(([id, level]) => Skills.level("ranged") >= level && (hdOwned(bot, id) > 0 || ardWorn(id)));
  for (const [bow, , best] of usable) {
    const arrow = HD_ARROWS.slice(0, best + 1).findLast((id) => hdOwned(bot, id) >= 15 || ardWorn(id));
    if (arrow)
      return { blade: HD_BLADES.includes(blade) ? null : blade, bow, arrow };
  }
  return { blade: HD_BLADES.includes(blade) ? null : blade, bow: null, arrow: null };
}

const hdHeld = (req) => (req.anyOf ?? [req.id]).reduce((sum, id) => sum + invCountById(id), 0) >= req.qty;

async function hdPack(bot, job, p, F) {
  job.stage = "kit";
  if (Skills.level("magic") < HD_BLAST_LEVEL)
    return "abort_not_ready";
  const { blade, bow, arrow } = hdWeapons(bot);
  const optional = [];
  if (blade)
    optional.push({ id: blade, qty: 1 });
  if (bow)
    optional.push({ id: bow, qty: 1 }, { id: arrow, qty: 40 });
  if (p >= 4) // the wall may still be empty after a restart
    optional.push({ id: HD_BLADES[0], qty: 1, anyOf: HD_BLADES }, { id: HD_ARROWS[0], qty: 1, anyOf: HD_ARROWS }, { id: HD_POTIONS[0], qty: 2, anyOf: HD_POTIONS });
  const required = [...hdTools(bot, job, p, F), ...hdRunes(bot, p)];
  // Metal armour ruins the spells, so nothing is worn but what the fight itself puts on.
  const res = await questStripGearAtBank(bot, { bankTile: HD_BANK, required, optionalIds: optional, optionalFood: p >= 4 ? HD_FIGHT_FOOD : 10, allowRunes: true, label: "lighthouse kit" });
  if (res === "missing_items")
    return "abort_missing_items";
  if (res !== "ready")
    return "in_progress";
  if (bot.foodInPack() < (p >= 4 ? HD_MOTHER_FOOD : 6)) {
    bot.log(`Horror from the Deep: only ${bot.foodInPack()} pieces of food - not going in like this`);
    return "abort_not_ready";
  }
  Object.assign(job.data, { packed: true, retreat: false, prayTries: 0 });
  return "in_progress";
}

async function hdPray(bot, job) {
  job.stage = "altar";
  job.data.prayTries = (job.data.prayTries ?? 0) + 1;
  if (!isWithinTile(HD_ALTAR, 3)) {
    bot.status = "Horror from the Deep: walking to the church in Seers' Village";
    await bot.safeWalkNear(HD_ALTAR, 2, "Seers' Village church");
  }
  await ardUseLoc(bot, job, { loc: { ids: [409] }, stand: HD_ALTAR, radius: 2, op: "Pray-at", label: "church altar", done: () => Prayer.full() });
}

// ---- Ladders and doors: `hdOut` goes one step towards the open air, `hdDown` one towards the cavern ----
async function hdHop(bot, job, { ids, stand, op, label, radius = 1 }) {
  const from = hdWhere();
  return await ardUseLoc(bot, job, { loc: { ids }, stand, op, label, radius, waitMs: 7000, done: () => hdWhere() !== from });
}

async function hdOut(bot, job) {
  const zone = hdZone();
  const floor = hdFloor();
  job.stage = `out_${zone}${floor}`;
  if (questMainModal() !== -1)
    questCloseWindow(bot);
  if (zone === "cavern" || zone === "after_cavern") {
    // Climbing makes our dagannoth vanish; until then it is after us.
    await questProtect(Prayer.available(PROTECT_MISSILES) ? PROTECT_MISSILES : null);
    await hdHop(bot, job, { ids: [4413], stand: zone === "cavern" ? HD_CAVERN : new Tile(2515, 10008, 0), op: "Climb", label: "cavern ladder up" });
  } else if (zone === "ledge" || zone === "after_ledge") {
    await hdHop(bot, job, { ids: [4546], stand: new Tile(2513, zone === "ledge" ? 4628 : 10004, 1), op: "Open", label: "strange wall (out)" });
  } else if (zone === "wall" || zone === "after") {
    await hdHop(bot, job, { ids: [4412], stand: new Tile(2519, zone === "wall" ? 4619 : 9995, 1), op: "Climb", label: "basement ladder up" });
  } else if (floor > 0) {
    await hdStairsDown(bot, job);
  } else { // the doorway only lets us out from its own tile; from any other it leads onto it
    const sill = zone === "copy" ? new Tile(2445, 4596, 0) : new Tile(2509, 3636, 0);
    if (!isWithinTile(sill, 0))
      await walkNear(sill, 0, false);
    await hdHop(bot, job, { ids: [4577], stand: sill, op: "Walk-through", label: "lighthouse door (out)" });
  }
}

async function hdStairsDown(bot, job) {
  const quest = hdZone() === "copy";
  const top = hdFloor() === 2;
  await hdHop(bot, job, { ids: [top ? 4570 : 4569], stand: new Tile(quest ? 2442 : 2506, (quest ? 4600 : 3640) + 2, top ? 2 : 1), op: "Climb-down", label: `lighthouse stairs down from ${hdWhere()}`, radius: 2 });
}

async function hdDown(bot, job) {
  const zone = hdZone();
  job.stage = `down_${zone}${hdFloor()}`;
  if (zone === "world")
    await hdDoor(bot, job);
  else if ((zone === "copy" || zone === "real") && hdFloor() === 0)
    await hdHop(bot, job, { ids: [4383], stand: zone === "copy" ? new Tile(2445, 4603, 0) : new Tile(2509, 3643, 0), op: "Climb", label: "basement ladder down" });
  else if (zone === "copy" || (zone === "real" && hdFloor() > 0))
    await hdStairsDown(bot, job);
  else if (zone === "wall")
    await hdStrangeWall(bot, job);
  else if (zone === "ledge")
    await hdHop(bot, job, { ids: [4485], stand: new Tile(2515, 4629, 1), op: "Climb", label: "cavern ladder down" });
  else
    await hdOut(bot, job);
}

async function hdDoor(bot, job) {
  const east = HD_BRIDGE[1];
  if (isWithinTile(east.stand, 6) && !east.across(localTile())) {
    await ardPass(bot, job, { loc: { ids: [east.id] }, stand: east.stand, op: "Cross", label: "bridge (back)", waitMs: 8000, done: (t) => !!t && east.across(t) });
    return "";
  }
  if (!isWithinTile(HD_DOOR, 2)) {
    bot.status = "Horror from the Deep: walking to the lighthouse";
    await bot.safeWalkNear(HD_DOOR, 1, "the lighthouse");
    if (!isWithinTile(HD_DOOR, 2))
      return "";
  }
  let res = null;
  const heard = await hmListen(async () => {
    res = await hdHop(bot, job, { ids: [4577], stand: HD_DOOR, op: "Walk-through", label: "lighthouse door" });
  }, () => true, 1);
  return `${heard} ${(res?.texts ?? []).join(" ")}`;
}

// ---- Bridge, key and lamp ----
async function hdBridge(bot, job) {
  const fixed = job.data.fixed ??= {};
  const { side, id, stand } = HD_BRIDGE.find((half) => !fixed[half.side]);
  job.stage = `bridge_${side}`;
  if (!isWithinTile(stand, 1)) {
    const other = HD_BRIDGE.find((half) => half.side !== side);
    if (isWithinTile(other.stand, 4)) { // a jump over the gap, a few hitpoints when it fails
      await ardPass(bot, job, { loc: { ids: [other.id] }, stand: other.stand, op: "Cross", label: "broken bridge", waitMs: 8000, done: (t) => !!t && other.across(t) });
      return;
    }
    bot.status = "Horror from the Deep: walking to the broken bridge";
    await bot.safeWalkNear(stand, 0, "the broken bridge");
    return;
  }
  const before = invCountById(HD_PLANK);
  const res = await ardUseLoc(bot, job, { loc: { ids: [id] }, stand, itemId: HD_PLANK, label: `bridge plank ${side}`, waitMs: 7000, done: () => invCountById(HD_PLANK) < before });
  await ardReadDialog(bot, job, [], { label: "bridge", gaps: 1 });
  if (invCountById(HD_PLANK) < before || ardSaid(res, /already fixed this half/i))
    fixed[side] = true;
}

async function hdGunnjorn(bot, job) {
  job.stage = "gunnjorn";
  if (invFree() === 0)
    await bot.heldFood()?.interact("Eat");
  if (!hdInCourse(localTile())) { // through the gate the barcrawl opened, then the pipe
    const pipe = new Tile(2552, 3561, 0);
    if (!isWithinTile(pipe, 2)) {
      bot.status = "Horror from the Deep: walking to the Barbarian Outpost";
      await bot.safeWalkNear(pipe, 1, "the Barbarian Outpost pipe");
      return;
    }
    await ardPass(bot, job, { ...HD_PIPE, stand: pipe, done: hdInCourse });
    return;
  }
  await ardTalk(bot, job, "Gunnjorn", HD_GUNNJORN);
  if (hdHas(HD_KEY))
    job.data.locked = false;
  else
    questNoteFailure(bot, job.data, "Gunnjorn's key");
}

async function hdLamp(bot, job, p, F) {
  const zone = hdZone();
  if (zone === "world") {
    job.stage = "enter_lighthouse";
    await hdDoor(bot, job);
    return;
  }
  if (zone !== "copy") {
    await hdOut(bot, job);
    return;
  }
  const floor = hdFloor();
  if (floor < 2) {
    job.stage = `up_copy${floor}`;
    await hdHop(bot, job, { ids: [floor === 0 ? 4568 : 4569], stand: new Tile(2443, 4601, floor), op: "Climb-up", label: `lighthouse stairs up from ${floor}`, radius: 2 });
    return;
  }
  const [id] = hdLampParts(job, p, F); // tar first: a dry torch does not light
  job.stage = `lamp_${id ?? "check"}`;
  if (!id) {
    job.data.lamp = {}; // all used and still broken: the journal knows better
    questNoteFailure(bot, job.data, "lighthouse lamp");
    await Execution.delayTicks(3);
    return;
  }
  const before = invCountById(id);
  await ardUseLoc(bot, job, { loc: { ids: [4588] }, stand: new Tile(2443, 4598, 2), itemId: id, radius: 2, label: `lighting mechanism (${id})`, done: () => invCountById(id) < before || hdZone() === "real" });
  (job.data.lamp ??= {})[id] = true;
  if (hdZone() === "real") {
    questSetProgress(job, 4);
    await Execution.delayTicks(2);
  }
}

// ---- The strange wall: six slots that keep what they are given; which are filled cannot be seen ----
async function hdStrangeWall(bot, job) {
  job.stage = "strange_wall";
  const slots = job.data.slots ??= {};
  const held = [["air", [HD_AIR]], ["water", [HD_WATER]], ["earth", [HD_EARTH]], ["fire", [HD_FIRE]], ["blade", HD_BLADES], ["arrow", HD_ARROWS]]
    .map(([slot, ids]) => [slot, ids.find(hdHas)]).find(([slot, id]) => !slots[slot] && id);
  if (held) {
    const [slot, id] = held;
    const answered = /you place an? |there is no space to put/i;
    const heard = await hmListen(() => ardUseLoc(bot, job, { loc: { ids: [4543, 4544] }, stand: HD_WALL, itemId: id, matchers: [/^yes$/i], gaps: 1, label: `strange wall: ${slot}` }), (h) => h.some((m) => answered.test(m)), 4);
    if (answered.test(heard ?? "") || questNoteFailure(bot, job.data, `wall slot ${slot}`) >= 3)
      slots[slot] = true;
    return;
  }
  const res = await hmListen(() => ardPass(bot, job, { loc: { ids: [4545] }, stand: new Tile(2516, 4626, 1), op: "Open", label: "strange wall (in)", done: () => hdZone() === "ledge" }), (h) => hdZone() === "ledge" || h.length > 0, 3);
  if (hdZone() === "ledge") {
    questClearFailure(job.data, "strange wall slots");
    job.data.wallShort = false;
    return;
  }
  if (/cannot see any way to move/i.test(res ?? "")) {
    questNoteFailure(bot, job.data, "strange wall slots");
    const full = [HD_BLADES, HD_ARROWS].every((ids) => ids.some(hdHas));
    Object.assign(job.data, { slots: {}, wallShort: true });
    if (!full)
      Object.assign(job.data, { retreat: true, packed: false });
  }
}

// ---- The fights ----
const hdFoe = (ids) => Npcs.query().where((n) => ids.includes(n.id) && !n.targetsAnotherPlayer()).within(25).nearest();
const hdPotion = () => HD_POTIONS.map((id) => findQuestItem(id)).find(Boolean) ?? null;
const hdRunesLeft = (set, share) => Object.entries(set).every(([id, qty]) => invCountById(Number(id)) >= qty * share);

// Without Protect from Missiles she throws spines for up to 24; with it she comes close and bites for 9 at most.
function hdFitForMother(bot) {
  return Prayer.available(PROTECT_MISSILES) && (Prayer.points() >= 34 || !!hdPotion()) && bot.foodInPack() >= HD_MOTHER_FOOD && hdRunesLeft(HD_MOTHER_RUNES, 0.6);
}

async function hdAttack(bot, job, foe, state) {
  const swing = async (label) => {
    if (state.swungAt === foe.id && state.casts < 8) {
      state.casts++;
      return;
    }
    Object.assign(state, { swungAt: foe.id, casts: 0 });
    bot.status = `Dagannoth mother: ${label}`;
    await interactAny(foe, ["Attack"]);
  };
  if (foe.id === HD_FORM_MELEE || foe.id === HD_FORM_RANGED) {
    const { blade, bow, arrow } = state.weapons;
    const tool = foe.id === HD_FORM_MELEE ? blade : bow;
    if (!tool || (!hdHas(tool) && !ardWorn(tool))) {
      bot.status = "Dagannoth mother: waiting for a form we can hurt";
      return;
    }
    if (tool === bow && !ardWorn(arrow))
      await ardWear(arrow);
    if (await ardWear(tool))
      await swing(tool === bow ? "shooting" : "striking");
    return;
  }
  state.swungAt = null;
  const spell = HD_JUNIOR.includes(foe.id) ? bestSafespotSpell(HD_MOTHER_RUNES) ?? "Wind Blast" : HD_SPELLS[foe.id];
  if (!spell || Game.tick() - state.castAt < 5)
    return;
  bot.status = `${foe.name}: ${spell}`;
  if (await Game.castOnNpc(spell, foe)) {
    state.castAt = Game.tick();
    state.refused = 0;
  } else {
    state.refused++;
  }
}

// One action per tick in the order prayer, potion, food, blow. Runs up to a minute before the runner gets a look in, because
// the runner drops the prayer between two steps. Returns "gone", "retreat" or "fighting".
async function hdFight(bot, job) {
  const state = { castAt: -9, casts: 0, swungAt: null, refused: 0, weapons: hdWeapons(bot) };
  Game.setAutoRetaliate(false); // hitting back would throw away the next spell
  for (let i = 0; i < 100; i++) {
    if (hdZone() !== "cavern")
      return "gone";
    if (ChatDialog.canContinue()) {
      await ChatDialog.continue();
      await Execution.delayTicks(1);
      continue;
    }
    const mother = hdFoe(HD_MOTHER);
    const foe = mother ?? hdFoe(HD_JUNIOR);
    if (!foe)
      return "gone";
    if (mother && !job.data.facingMother) {
      job.data.facingMother = true; // she comes the moment the junior dies
      questSetProgress(job, 5);
      if (!hdFitForMother(bot)) {
        bot.log("Horror from the Deep: the junior is dead - out for fresh food and prayer before the mother");
        return "retreat";
      }
    }
    const prayer = mother ? PROTECT_MISSILES : PROTECT_MELEE;
    await questProtect(Prayer.available(prayer) ? prayer : null);
    const guarded = Prayer.active(prayer);
    if (mother && Prayer.points() < 8 && hdPotion()) {
      await interactAny(hdPotion(), ["Drink"]);
      state.swungAt = null;
      await Execution.delayTicks(1);
      continue;
    }
    const maxHp = Skills.level("hitpoints");
    const hp = Math.round(Skills.hpFraction() * maxHp);
    const hardest = mother ? (guarded ? 9 : 24) : guarded ? 0 : 9;
    if (hp <= Math.max(hardest + 4, maxHp * 0.5)) {
      const food = bot.heldFood();
      if (food) {
        await interactAny(food, ["Eat"]);
        state.swungAt = null;
        await Execution.delayTicks(1);
        continue;
      }
      if (hp <= hardest * 2)
        return "retreat";
    }
    if (mother && !guarded && bot.foodInPack() < 6)
      return "retreat";
    await hdAttack(bot, job, foe, state);
    if (state.refused >= 5) {
      bot.log("Horror from the Deep: the spells do not work - out of runes?");
      return "retreat";
    }
    await Execution.delayTicks(1);
  }
  bot.noteObservedProgress(`dagannoth:${Date.now()}`);
  return "fighting";
}

async function hdCavern(bot, job, p) {
  if (hdFoe([...HD_MOTHER, ...HD_JUNIOR])) {
    job.stage = "dagannoth";
    const res = await hdFight(bot, job);
    job.journalDirty = true;
    if (res === "retreat")
      Object.assign(job.data, { retreat: true, packed: false });
    return;
  }
  const fit = p >= 5 ? hdFitForMother(bot) : bot.foodInPack() >= 5 && hdRunesLeft(HD_JUNIOR_RUNES, 0.6);
  if (!fit) {
    Object.assign(job.data, { retreat: true, packed: false });
    return;
  }
  if (Skills.hpFraction() < 0.85 && bot.heldFood()) {
    await sustainQuestHp(bot, 0.85);
    return;
  }
  job.stage = "jossik"; // his talk calls up the junior, and after its death the mother
  job.data.facingMother = false;
  await ardTalk(bot, job, "Jossik", HD_JOSSIK);
  await Execution.delayUntil(() => !!hdFoe([...HD_MOTHER, ...HD_JUNIOR]), 6000);
}

export const HORROR_QUEST = {
  aioId: "horror",
  name: "Horror from the Deep",
  allowCrossWwm: true, // the barcrawl
  side: "both",
  isCommitted: (t) => hdZone(t) !== "world",
  leaveAfterwards: true, // no walkable way out of the lighthouse cellar

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("horror");
    if (isQuestComplete(status))
      return "complete";
    const zone = hdZone();
    const started = status !== "not_started";
    const F = hdJournal(job, started);
    if (F.p === null && !job.data.progress && zone !== "cavern" && (job.journalTimeouts ?? 0) < 3) {
      job.stage = "read_journal";
      job.journalDirty = true;
      await Execution.delayTicks(3);
      return "in_progress";
    }
    const p = Math.max(F.p ?? 0, job.data.progress ?? 0);

    if (zone === "cavern" && !job.data.retreat) {
      await hdCavern(bot, job, p);
      return "in_progress";
    }
    if (questMainModal() !== -1)
      questCloseWindow(bot);
    if (ChatDialog.canContinue()) {
      await ardReadDialog(bot, job, [], { label: "Horror from the Deep" });
      return "in_progress";
    }
    if (await sustainQuestHp(bot))
      return "in_progress";

    if (zone === "world") {
      job.data.retreat = false;
      if (!Game.autoRetaliateOn())
        Game.setAutoRetaliate(true);
      if (hdHas(HD_KEY) && hdInCourse(localTile())) {
        job.stage = "leave_course";
        await ardPass(bot, job, { ...HD_PIPE, stand: new Tile(2552, 3558, 0), done: (t) => !hdInCourse(t) });
        return "in_progress";
      }
      // Gunnjorn stands behind the outpost gate, which opens for the ten signatures only.
      if (p <= 1 && !bot.barcrawlDone && !F.askedKey && hdOwned(bot, HD_KEY) === 0) {
        const crawl = job.data.crawl ??= { type: "native_quest", aioId: "barcrawl", data: {} };
        const res = await BARCRAWL_QUEST.step(bot, crawl);
        job.stage = `barcrawl_${crawl.stage}`;
        return res === "complete" ? "in_progress" : res;
      }
      const spent = p >= 4 && (bot.foodInPack() < HD_MOTHER_FOOD || !hdRunesLeft(HD_MOTHER_RUNES, 0.6)); // a death, for one
      if (!job.data.packed || spent || !hdTools(bot, job, p, F).every(hdHeld)) {
        job.data.packed = false;
        return await hdPack(bot, job, p, F);
      }
      if (p >= 4 && Prayer.points() < Prayer.max() * 0.9 && (job.data.prayTries ?? 0) < 4) {
        await hdPray(bot, job);
        return "in_progress";
      }
    } else if (job.data.retreat) {
      await hdOut(bot, job);
      return "in_progress";
    }

    if (p >= 4) {
      await hdDown(bot, job);
      return "in_progress";
    }
    if (p === 2) {
      if (!hdLampParts(job, p, F).every(hdHas))
        Object.assign(job.data, { retreat: zone !== "world", packed: false });
      else
        await hdLamp(bot, job, p, F);
      return "in_progress";
    }
    if (zone !== "world") {
      job.journalDirty = true; // we are in, so the journal is behind
      questSetProgress(job, 2);
      return "in_progress";
    }
    if (p === 0) {
      job.stage = "start_larrissa";
      await ardTalk(bot, job, "Larrissa", HD_LARRISSA, [/^with what/i, /^but how can i help/i, /^okay, i'll help/i, /^i'll see what i can do/i]);
      return "in_progress";
    }
    if (!hdBridgeDone(job, F)) {
      await hdBridge(bot, job);
      return "in_progress";
    }
    // Asked for the key but holding none: it may be in the door already, so try that first.
    if (!hdHas(HD_KEY) && (!F.askedKey || job.data.locked)) {
      await hdGunnjorn(bot, job);
      return "in_progress";
    }
    job.stage = "unlock_lighthouse";
    const said = await hdDoor(bot, job);
    if (/locked securely shut/i.test(said))
      job.data.locked = true;
    else if (/fix the bridge/i.test(said))
      job.data.fixed = {};
    return "in_progress";
  },

  async onFinish(bot, job) {
    if (hdZone() !== "world")
      Game.setAutoRetaliate(false); // the cavern below the finished quest is full of dagannoths
    for (let i = 0; i < 24 && hdZone() !== "world"; i++) {
      if (ChatDialog.canContinue())
        await ardReadDialog(bot, job, [], { label: "Jossik" });
      await hdOut(bot, job);
    }
    await questProtect(null);
    Game.setAutoRetaliate(true);
  }
};
