// src/quests/mortton.js: Phase 8B: Native Shades of Mort'ton
// Written from the 289 server scripts (quest_mortton, game_mortton) and collision map; not yet run against a server.
import { ChatDialog, Execution, Game, Inventory, Locs, Npcs, Shop, Skills, Tile, reader } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isWithinTile, localTile, noteAlive, safeShopBuy } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { questMainModal, advanceQuestDialog, findQuestItem, questCloseWindow, questFightAndLoot, questNoteFailure, questPrepCombatAtBank, questPressButton, questProgress, questSetProgress, sustainQuestHp } from "./helpers.js";
import { ardBox, ardTake, ardUseLoc } from "./p2pArdougne.js";
import { questGoTo } from "./scorpcatcher.js";

const MT_COINS = 995;
const MT_DIARY = 3395;
const MT_REMAINS = 3396;
const MT_HERB = 203;
const MT_TARROMIN = 253;
const MT_UNFINISHED = 95;
const MT_VIAL = 229;
const MT_WATER = 227;
const MT_ASHES = 592;
const MT_SERUM = [3414, 3412, 3410, 3408]; // one to four doses
const MT_SERUM_PERM = [3419, 3418, 3417, 3416];
const MT_BRICK = 3420;
const MT_PLANK = 960;
const MT_PASTE = 1941;
const MT_OLIVE = [3426, 3424, 3422]; // two to four doses; a pyre log takes two
const MT_SACRED = [3434, 3432, 3430];
const MT_LOGS = 1511;
const MT_PYRE_LOGS = 3438;
const MT_HAMMER = 2347;
const MT_TINDERBOX = 590;
const MT_JUNK = [1533, 2959, 3428, 3436]; // rogue's purse, food a ghast has spoiled, single doses of oil
const MT_KEEP = [
  MT_COINS, MT_DIARY, MT_REMAINS, MT_HERB, MT_TARROMIN, MT_UNFINISHED, MT_VIAL, MT_WATER, MT_ASHES, ...MT_SERUM, ...MT_SERUM_PERM,
  MT_BRICK, MT_PLANK, MT_PASTE, ...MT_OLIVE, ...MT_SACRED, MT_LOGS, MT_PYRE_LOGS, MT_HAMMER, MT_TINDERBOX
];

const MT_SHELF = new Tile(3481, 3279, 0);
const MT_TABLE = new Tile(3482, 3278, 0);
const MT_LAB = new Tile(3481, 3278, 0);
const MT_SINK = new Tile(3495, 3288, 0);
const MT_TOWN = new Tile(3490, 3290, 0);
const MT_TEMPLE = new Tile(3506, 3315, 0); // inside the walls, south of the altar; the only way in is 3506,3314
const MT_ALTAR = new Tile(3506, 3316, 0);
const MT_PYRE = new Tile(3506, 3274, 0);
const MT_RAZMIRE = { name: "Razmire", stand: new Tile(3488, 3295, 0), inside: ardBox(3487, 3490, 3295, 3297, 0) };
const MT_ULSQUIRE = { name: "Ulsquire", stand: new Tile(3495, 3289, 0), inside: ardBox(3495, 3497, 3288, 3291, 0) };
const MT_ALTAR_LIT = 4090;
const MT_ALTAR_UNLIT = 4091;

const mtInTown = ardBox(3456, 3519, 3264, 3327, 0);
const mtInMorytania = (t) => ardBox(3425, 3530, 3264, 3520)(t) || ardBox(3400, 3450, 9870, 9920)(t);

// Server stages (quest_mortton.constant). The journal keeps finished lines, so the latest text comes first.
const MT_STAGES = [
  [80, /shades spirit was released/],
  [75, /need to put the shade remains on the funeral pyre/],
  [70, /used sacred oil on logs/],
  [65, /when all of the temple walls were rebuilt/],
  [60, /i helped rebuild the temple/],
  [55, /i've started rebuilding the temple/],
  [50, /quite interested in 'flaemtaer temple'/],
  [47, /investigate around here a little more/],
  [45, /i've killed five shades and showed/],
  [40, /i've killed all five shades/],
  [35, /i've killed four shades/],
  [30, /i've killed three shades/],
  [25, /i've killed two shades/],
  [20, /i've killed one shade/],
  [15, /i have to kill five shades/],
  [10, /i made serum 207/],
  [5, /town of mort'ton/]
];

const mtHas = (id) => invCountById(id) > 0;
const mtFirst = (ids) => ids.find(mtHas);
const mtBankQty = (bot, id) => bot.cachedBankOnly.get(id) ?? 0;
const mtDosesHeld = () => [MT_SERUM, MT_SERUM_PERM].flatMap((ids) => ids.map((id, i) => invCountById(id) * (i + 1))).reduce((a, b) => a + b, 0);
// The three meters of the temple are sent to the client: repaired, material, sanctity (0-100).
const mtMeter = (varp) => {
  const value = typeof reader?.varp === "function" ? reader.varp(varp) : null;
  if (!Number.isFinite(value))
    throw new Error("Mort'ton needs a numeric rs2b0t reader.varp result for " + varp);
  return value;
};
const mtRepaired = () => mtMeter(343);
const mtMaterial = () => mtMeter(344);
const mtSanctity = () => mtMeter(345);

// One dose per talk still ahead: Razmire twice, Ulsquire for the remains and the temple, Ulsquire at the end. The
// spare one is for a shopping trip after Razmire has changed back.
function mtDosesNeeded(p) {
  return 1 + (p < 15 ? 1 : 0) + (p < 45 ? 1 : 0) + (p < 50 ? 1 : 0) + (p < 60 ? 1 : 0);
}

const mtVialsShort = (p) => Math.max(0, Math.ceil((mtDosesNeeded(p) - mtDosesHeld()) / 3));

// Menus here lead back to themselves: every line of the script is said once, then "Ok, thanks".
async function mtDialog(job, script) {
  const open = [...script];
  const texts = [];
  await Execution.delayUntil(() => ChatDialog.isOpen() || Shop.isOpen(), 8000);
  for (let i = 0; i < 90 && !Shop.isOpen(); i++) {
    if (!ChatDialog.isOpen()) {
      await Execution.delayTicks(2);
      if (!ChatDialog.isOpen())
        break;
    }
    if (ChatDialog.canContinue()) {
      texts.push(ChatDialog.texts().join(" "));
      await ChatDialog.continue();
      await Execution.delayTicks(1);
      continue;
    }
    const options = ChatDialog.options();
    if (options.length === 0) {
      await Execution.delayTicks(1);
      continue;
    }
    const at = open.findIndex((re) => options.some((o) => re.test(o)));
    const line = at >= 0 ? open.splice(at, 1)[0] : /^(ok,? thanks|sorry, not right now)/i;
    await ChatDialog.chooseOption(options.find((o) => line.test(o)) ?? options.at(-1));
    await Execution.delayTicks(2);
  }
  job.journalDirty = true;
  return texts.join(" ").replace(/[|\s]+/g, " ");
}

const mtVillager = (who) => Npcs.query().where((n) => String(n.name ?? "").includes(who.name)).within(8).nearest();
const mtIsCured = (npc) => !String(npc?.name ?? "").startsWith("Afflicted");

async function mtEnter(bot, job, who) {
  if (who.inside(localTile()))
    return true;
  bot.status = `Mort'ton: walking to ${who.name}`;
  await bot.safeWalkNear(who.stand, 0, `${who.name}'s house`);
  if (who.inside(localTile()))
    return true;
  questNoteFailure(bot, job.data, `${who.name}'s house`);
  return false;
}

// Talks to a villager; a dose of serum brings him to his senses for 200 ticks and starts the talk by itself.
async function mtVisit(bot, job, who, script) {
  if (!await mtEnter(bot, job, who))
    return "";
  const npc = mtVillager(who);
  if (!npc) {
    await Execution.delayTicks(3);
    return "";
  }
  const serum = findQuestItem(mtFirst(MT_SERUM_PERM) ?? mtFirst(MT_SERUM) ?? -1);
  const forever = (job.data.forever ??= {});
  if (serum && !mtIsCured(npc) && !forever[who.name]) {
    bot.status = `Mort'ton: serum for ${who.name}`;
    const perm = MT_SERUM_PERM.includes(serum.id);
    await serum.useOn(npc);
    const said = await mtDialog(job, script);
    if (perm && said)
      forever[who.name] = true;
    return said;
  }
  bot.status = `Mort'ton: talking to ${who.name}`;
  if (!await interactAny(npc, ["Talk-to"]))
    return "";
  const said = await mtDialog(job, script);
  if (/doesn't make any sense/i.test(said))
    forever[who.name] = false;
  return said;
}

const MT_COUNTERS = {
  general: { op: "Trade-General-Store", script: [/open a store/i, /general store/i] },
  builders: { op: "Trade-Builders-Store", script: [/running out of building/i, /open a store/i, /building store/i] }
};

async function mtShop(bot, job, counter, wants) {
  const { op, script } = MT_COUNTERS[counter];
  job.stage = `shop_${counter}`;
  if (!await mtEnter(bot, job, MT_RAZMIRE))
    return;
  const npc = mtVillager(MT_RAZMIRE);
  if (npc && mtIsCured(npc)) {
    await interactAny(npc, [op]);
    await Execution.delayUntil(() => Shop.isOpen() || ChatDialog.isOpen(), 6000);
  }
  if (!Shop.isOpen())
    await mtVisit(bot, job, MT_RAZMIRE, script);
  if (!await Execution.delayUntil(() => Shop.isOpen(), 3000)) {
    questNoteFailure(bot, job.data, `Razmire's ${counter} store`);
    return;
  }
  for (const want of wants) {
    const short = want.qty - invCountById(want.id);
    if (short > 0)
      await safeShopBuy(want.name, short, [want.id]);
  }
  await Shop.close();
}

async function mtDropJunk(p) {
  for (const item of Inventory.items()) {
    const spare = item && item.id === MT_REMAINS && p >= 47 && invCountById(MT_REMAINS) > 2;
    if (item && (spare || MT_JUNK.includes(item.id) || (item.id === MT_DIARY && p >= 10))) {
      await interactAny(item, ["Drop"]);
      await Execution.delayTicks(1);
      return true;
    }
  }
  return false;
}

async function mtCombine(bot, job, a, b, done, label) {
  job.stage = label;
  bot.status = `Mort'ton: ${label.replace(/_/g, " ")}`;
  await findQuestItem(a).useOn(findQuestItem(b));
  if (!await Execution.delayUntil(done, 6000))
    questNoteFailure(bot, job.data, label);
  job.journalDirty = true;
}

// Serum 207: tarromin into a vial of water, then ashes. The smashed table hands out two tarromin, once.
async function mtBrew(bot, job) {
  const doses = mtDosesHeld();
  if (mtHas(MT_UNFINISHED)) {
    if (!mtHas(MT_ASHES))
      return "need_bank";
    await mtCombine(bot, job, MT_ASHES, MT_UNFINISHED, () => mtDosesHeld() > doses, "mix_serum");
    return "in_progress";
  }
  if (mtHas(MT_TARROMIN)) {
    if (mtHas(MT_WATER)) {
      await mtCombine(bot, job, MT_TARROMIN, MT_WATER, () => mtHas(MT_UNFINISHED), "mix_tarromin");
    } else if (mtHas(MT_VIAL)) {
      job.stage = "fill_vial";
      if (await mtEnter(bot, job, MT_ULSQUIRE)) // the sink can only be reached from inside his house
        await ardUseLoc(bot, job, { loc: { ids: [4063], tile: MT_SINK, tolerance: 1 }, stand: new Tile(3496, 3289, 0), itemId: MT_VIAL, label: "the sink", done: () => mtHas(MT_WATER) });
    } else {
      job.stage = "take_vial";
      if (!await ardTake(bot, MT_VIAL, MT_LAB))
        await Execution.delayTicks(3); // two vials lie here and grow back
    }
    return "in_progress";
  }
  const herb = findQuestItem(MT_HERB);
  if (herb) {
    job.stage = "identify_tarromin";
    await interactAny(herb, ["Identify"]);
    await Execution.delayUntil(() => mtHas(MT_TARROMIN), 4000);
    return "in_progress";
  }
  if (job.data.tableEmpty) {
    if (mtDosesHeld() > 0)
      return "enough"; // go on with what is left
    if (mtBankQty(bot, MT_TARROMIN) + mtBankQty(bot, MT_HERB) + mtBankQty(bot, MT_UNFINISHED) > 0)
      return "need_bank";
    bot.log("Shades of Mort'ton: no serum and no tarromin left - needs one tarromin in the bank to go on");
    return "abort_not_ready";
  }
  job.stage = "search_table";
  if (invFree() < 3) {
    const bite = bot.heldFood();
    if (!bite)
      return "need_bank";
    await interactAny(bite, ["Eat"]);
    await Execution.delayTicks(3);
    return "in_progress";
  }
  await ardUseLoc(bot, job, { loc: { ids: [4064], tile: MT_TABLE, tolerance: 0 }, stand: MT_LAB, op: "Search", label: "the smashed table", done: () => mtHas(MT_HERB) });
  if (isWithinTile(MT_LAB, 1) && !mtHas(MT_HERB))
    job.data.tableEmpty = (job.data.tableTries = (job.data.tableTries ?? 0) + 1) >= 2;
  return "in_progress";
}

// Gear, food and what only the world outside sells. Everything of the quest that is in the bank comes along.
async function mtPrepare(bot, job, p) {
  job.stage = "prep_bank";
  const required = [{ id: MT_TINDERBOX, qty: 1 }];
  if (p < 65)
    required.push({ id: MT_COINS, qty: p < 60 ? 5500 : 1500 });
  const inHand = (id) => invCountById(id) + mtBankQty(bot, id);
  const bankDoses = [MT_SERUM, MT_SERUM_PERM].flatMap((ids) => ids.map((id, i) => mtBankQty(bot, id) * (i + 1))).reduce((a, b) => a + b, 0);
  const vials = Math.max(0, Math.ceil((mtDosesNeeded(p) - mtDosesHeld() - bankDoses) / 3));
  if (vials > 0)
    required.push({ id: MT_ASHES, qty: vials });
  if (p < 80 && inHand(MT_PYRE_LOGS) === 0)
    required.push({ id: MT_LOGS, qty: 1 });
  for (const id of [...MT_SERUM, ...MT_SERUM_PERM, MT_UNFINISHED, MT_TARROMIN, MT_HERB, MT_WATER, MT_PYRE_LOGS, MT_HAMMER, ...MT_OLIVE, ...MT_SACRED, MT_DIARY]) {
    const useful = id === MT_DIARY ? p < 5 : [MT_UNFINISHED, MT_TARROMIN, MT_HERB, MT_WATER].includes(id) ? vials > 0 : true;
    if (useful && mtBankQty(bot, id) > 0)
      required.push({ id, qty: Math.min(2, inHand(id)) });
  }
  if (mtBankQty(bot, MT_REMAINS) > 0)
    required.push({ id: MT_REMAINS, qty: Math.min(p < 45 ? 5 : 2, inHand(MT_REMAINS)) });
  const res = await questPrepCombatAtBank(bot, { required, optionalFood: 10, minFood: p >= 80 ? 0 : 5, keepIds: MT_KEEP, label: "Shades of Mort'ton" });
  if (res === "ready") {
    job.data.prepped = true;
    return "in_progress";
  }
  return res === "missing_items" ? "abort_missing_items" : res === "not_ready" ? "abort_not_ready" : "in_progress";
}

async function mtHunt(bot, job, anchor = MT_TOWN) {
  job.stage = "hunt_shade";
  const res = await questFightAndLoot(bot, { npcNames: ["Loar Shadow", "Loar Shade"], npcIds: [1240, 1241], anchorTile: anchor, radius: 16, lootIds: [MT_REMAINS], minFoodHp: 0.55, retreatHp: 0.35, needs: 5, forms: [1240, 1241], label: "Loar Shade" });
  if (res === "retreat_low_hp")
    job.data.prepped = false; // Canifis has a bank
  if (res === "looted" || res === "no_target")
    job.journalDirty = true;
  if (res === "no_target") {
    if (!isWithinTile(anchor, 6))
      await bot.safeWalkNear(anchor, 3, "Mort'ton");
    await Execution.delayTicks(3);
  }
}

// ---------------------------------------------------------------------------
// The temple
// ---------------------------------------------------------------------------
const mtSets = () => Math.min(invCountById(MT_PLANK), invCountById(MT_BRICK), Math.floor(invCountById(MT_PASTE) / 5));
const mtAltar = (id) => Locs.query().where((l) => l.id === id).withinOf(MT_ALTAR, 1).nearest();
const mtWall = (op) => Locs.query().where((l) => l.id >= 4068 && l.id <= 4089 && l.actions().includes(op)).withinOf(MT_ALTAR, 3).nearest();

// Buys what the next leg needs; true when there was something to buy.
async function mtStock(bot, job, { building, oil }) {
  const general = [];
  if (building && !mtHas(MT_HAMMER))
    general.push({ id: MT_HAMMER, name: "Hammer", qty: 1 });
  if (oil && mtFirst([...MT_OLIVE, ...MT_SACRED]) === undefined)
    general.push({ id: 3424, name: "Olive oil(3)", qty: 1 });
  if (general.length > 0) {
    if (invFree() < general.length) {
      if (!await mtMakeRoom(bot))
        job.data.needBank = true;
    } else {
      await mtShop(bot, job, "general", general);
    }
    return true;
  }
  if (!building || mtSets() > 0 || (mtMaterial() > 5 && !job.data.dry))
    return false;
  const sets = Math.min(5, Math.floor((invFree() - 1) / 2));
  if (sets < 2) {
    if (!await mtMakeRoom(bot))
      job.data.needBank = true;
    return true;
  }
  await mtShop(bot, job, "builders", [
    { id: MT_PASTE, name: "Swamp paste", qty: sets * 5 },
    { id: MT_PLANK, name: "Plank", qty: sets },
    { id: MT_BRICK, name: "Limestone brick", qty: sets }
  ]);
  if (mtSets() > 0)
    job.data.dry = false;
  return true;
}

async function mtMakeRoom(bot) {
  const bite = bot.heldFood() ?? findQuestItem(MT_VIAL) ?? findQuestItem(MT_WATER);
  if (!bite) {
    await Execution.delayTicks(3);
    return false;
  }
  await interactAny(bite, ["Eat", "Drop"]);
  await Execution.delayTicks(3);
  return true;
}

// Every success adds sanctity and lifts a wall one level. One click keeps the server building until something interrupts it.
async function mtBuild(bot, job) {
  job.stage = "build_temple";
  if (!isWithinTile(MT_TEMPLE, 2)) {
    bot.status = "Mort'ton: walking to the temple";
    await bot.safeWalkNear(MT_TEMPLE, 1, "the temple");
    return;
  }
  if (Game.inCombat() && Npcs.query().where((n) => n.id === 1241).within(2).nearest()) {
    await mtHunt(bot, job, MT_TEMPLE);
    return;
  }
  // The last build tick on a finished temple moves the quest on, which only the journal shows.
  if (mtRepaired() >= 100 && Date.now() - (job.data.templeLook ?? 0) > 20000) {
    job.data.templeLook = Date.now();
    job.journalDirty = true;
  }
  const repair = mtWall("Repair");
  const wall = repair ?? mtWall("Reinforce");
  if (!wall) {
    questNoteFailure(bot, job.data, "temple walls");
    await Execution.delayTicks(3);
    return;
  }
  bot.status = `Mort'ton: building the temple (${mtRepaired()}%, material ${mtMaterial()}%, sanctity ${mtSanctity()}%)`;
  const hp = Skills.effective("hitpoints");
  const { x, z } = wall.tile();
  const id = wall.id;
  if (!await interactAny(wall, [repair ? "Repair" : "Reinforce"]))
    return;
  const changed = () => !Locs.query().where((l) => l.id === id && l.tile().x === x && l.tile().z === z).withinOf(MT_ALTAR, 3).nearest();
  const progressed = await Execution.delayUntil(() => ChatDialog.isOpen() || Skills.effective("hitpoints") < hp - 5 || (repair && changed()), 9000);
  if (progressed)
    noteAlive();
  if (ChatDialog.isOpen()) {
    const said = await mtDialog(job, []);
    if (/resource pool|resources needed/i.test(said))
      job.data.dry = true;
  }
}

// The altar can be lit for 99 ticks after a build tick on a finished temple, and then burns for 99.
async function mtSanctify(bot, job) {
  if (mtSets() === 0 && mtMaterial() <= 5)
    job.data.dry = true;
  // Even a finished temple needs one build tick before the altar can be lit, so there is always material to have.
  const lit = isWithinTile(MT_ALTAR, 8) ? mtAltar(MT_ALTAR_LIT) : null;
  if (!lit && await mtStock(bot, job, { building: true, oil: true }))
    return;
  if (!isWithinTile(MT_TEMPLE, 1)) {
    bot.status = "Mort'ton: walking to the temple";
    await bot.safeWalkNear(MT_TEMPLE, 1, "the temple");
    return;
  }
  if (lit) {
    job.stage = "sanctify";
    const oil = findQuestItem(mtFirst(MT_OLIVE) ?? -1);
    // The oil moves the quest on, so it goes first; then the serum, which cures for good.
    if (oil && mtFirst(MT_SACRED) === undefined) {
      await oil.useOn(lit);
      await Execution.delayUntil(() => mtFirst(MT_SACRED) !== undefined || ChatDialog.isOpen(), 5000);
      if (mtFirst(MT_SACRED) !== undefined)
        questSetProgress(job, 65);
    }
    await mtSanctifySerum(bot, job);
    return;
  }
  const cold = mtAltar(MT_ALTAR_UNLIT);
  const enough = mtSanctity() >= 25 || (mtSanctity() >= 10 && job.data.dry);
  if (!cold || !enough) {
    await mtBuild(bot, job);
    return;
  }
  job.stage = "light_altar";
  bot.status = "Mort'ton: lighting the fire altar";
  await interactAny(cold, ["Light"]);
  await Execution.delayUntil(() => !!mtAltar(MT_ALTAR_LIT) || ChatDialog.isOpen(), 12000);
  if (ChatDialog.isOpen())
    await mtDialog(job, []);
}

async function mtSanctifySerum(bot, job) {
  const serum = findQuestItem(mtFirst(MT_SERUM) ?? -1);
  const lit = mtAltar(MT_ALTAR_LIT);
  if (!serum || !lit || mtFirst(MT_SERUM_PERM) !== undefined || mtSanctity() < 21)
    return;
  bot.status = "Mort'ton: sanctifying the serum";
  await serum.useOn(lit);
  await Execution.delayUntil(() => mtFirst(MT_SERUM_PERM) !== undefined || ChatDialog.isOpen(), 5000);
  if (ChatDialog.isOpen())
    await mtDialog(job, []);
}

// Logs, remains and fire each have to follow within 49 ticks, or the pyre is cleared.
async function mtCremate(bot, job) {
  if (!mtHas(MT_TINDERBOX))
    return "need_bank";
  if (!mtHas(MT_REMAINS)) {
    await mtHunt(bot, job);
    return "in_progress";
  }
  if (!mtHas(MT_PYRE_LOGS)) {
    const oil = mtFirst(MT_SACRED);
    if (oil === undefined) {
      await mtSanctify(bot, job);
      return "in_progress";
    }
    if (!mtHas(MT_LOGS))
      return "need_bank";
    await mtCombine(bot, job, oil, MT_LOGS, () => mtHas(MT_PYRE_LOGS), "pyre_logs");
    return "in_progress";
  }
  job.stage = "cremate";
  if (!isWithinTile(MT_PYRE, 4)) {
    bot.status = "Mort'ton: walking to a funeral pyre";
    await bot.safeWalkNear(MT_PYRE, 2, "a funeral pyre");
    return "in_progress";
  }
  const pyre = Locs.query().where((l) => l.id === 4093).withinOf(MT_PYRE, 6).nearest();
  if (!pyre) {
    await Execution.delayTicks(5);
    return "in_progress";
  }
  const { x, z } = pyre.tile();
  const at = (id) => Locs.query().where((l) => l.id === id && l.tile().x === x && l.tile().z === z).within(12).nearest();
  bot.status = "Mort'ton: cremating a shade";
  await findQuestItem(MT_PYRE_LOGS).useOn(pyre);
  if (!await Execution.delayUntil(() => !!at(4094), 8000))
    return "in_progress";
  const loaded = at(4094);
  if (!loaded)
    return "in_progress";
  await findQuestItem(MT_REMAINS).useOn(loaded);
  if (!await Execution.delayUntil(() => !!at(4100), 6000))
    return "in_progress";
  const ready = at(4100);
  if (!ready)
    return "in_progress";
  const xp = Skills.xp("firemaking");
  await interactAny(ready, ["Light"]);
  if (await Execution.delayUntil(() => Skills.xp("firemaking") > xp, 25000))
    questSetProgress(job, 80);
  job.journalDirty = true;
  return "in_progress";
}

// Only the last page of the diary starts the quest (serum_book page 12). Read opens an objbox first, and the book
// only after that is continued; then the forward arrow (book:com_86) is pressed once per page.
const MT_BOOK_WINDOW = 837;
const MT_BOOK_NEXT = 841;

async function mtStart(bot, job) {
  if (!mtInTown(localTile())) {
    await questGoTo(bot, "east", MT_LAB, 2, "Mort'ton");
    return "in_progress";
  }
  if (!mtHas(MT_DIARY)) {
    job.stage = "take_diary";
    await ardUseLoc(bot, job, { loc: { ids: [4062], tile: MT_SHELF, tolerance: 1 }, stand: MT_LAB, op: "Search", label: "the shelf", done: () => mtHas(MT_DIARY) });
    return "in_progress";
  }
  job.stage = "read_diary";
  const bookOpen = () => questMainModal() === MT_BOOK_WINDOW;
  if (!bookOpen()) {
    if (!ChatDialog.isOpen()) {
      bot.status = "Mort'ton: reading Herbi Flax's diary";
      await interactAny(findQuestItem(MT_DIARY), ["Read"]);
      await Execution.delayUntil(() => ChatDialog.isOpen() || bookOpen(), 5000);
    }
    if (ChatDialog.isOpen())
      await advanceQuestDialog(bot, [], { label: "diary" });
    if (!await Execution.delayUntil(bookOpen, 4000))
      questNoteFailure(bot, job.data, "diary");
    return "in_progress";
  }
  for (let i = 0; i < 14 && bookOpen() && bot.liveQuestStatusByAioId("mortton") === "not_started"; i++) {
    if (!questPressButton(MT_BOOK_NEXT, bot)) {
      questNoteFailure(bot, job.data, "diary_button", "Mort'ton: diary page");
      return "in_progress";
    }
    await Execution.delayTicks(1);
  }
  await Execution.delayUntil(() => bot.liveQuestStatusByAioId("mortton") !== "not_started", 3000);
  questCloseWindow(bot);
  job.journalDirty = true;
  return "in_progress";
}

async function mtStep(bot, job, p) {
  if (p >= 10 && await mtDropJunk(p))
    return "in_progress";
  if (mtVialsShort(p) > 0) {
    const res = await mtBrew(bot, job);
    if (res !== "enough")
      return res;
  }
  if (p < 15) {
    job.stage = "talk_razmire";
    if (/that's what i wanted to hear/i.test(await mtVisit(bot, job, MT_RAZMIRE, [/all these shadow creatures/i, /dispatch those dark/i])))
      questSetProgress(job, 15);
    return "in_progress";
  }
  if (p < 40 || (p === 40 && invCountById(MT_REMAINS) < 5)) {
    await mtHunt(bot, job);
    return "in_progress";
  }
  if (p === 40) {
    job.stage = "show_razmire";
    if (/experiment on these/i.test(await mtVisit(bot, job, MT_RAZMIRE, [])))
      questSetProgress(job, 45);
    return "in_progress";
  }
  if (p === 45 && !mtHas(MT_REMAINS)) {
    await mtHunt(bot, job);
    return "in_progress";
  }
  // Razmire stays himself for two minutes after the handover, so the first load is bought at once.
  if (p < 60 && await mtStock(bot, job, { building: true, oil: true })) {
    if (job.data.needBank) {
      job.data.needBank = false;
      return "need_bank";
    }
    return "in_progress";
  }
  if (p < 50) {
    job.stage = "talk_ulsquire";
    const said = await mtVisit(bot, job, MT_ULSQUIRE, [/about that temple/i]);
    if (/that would be interesting/i.test(said))
      questSetProgress(job, 47);
    else if (/ancient pagan temple/i.test(said))
      questSetProgress(job, 50);
    return "in_progress";
  }
  if (p < 60) {
    await mtBuild(bot, job);
    return "in_progress";
  }
  if (p === 60) {
    await mtSanctify(bot, job);
    if (job.data.needBank) {
      job.data.needBank = false;
      return "need_bank";
    }
    return "in_progress";
  }
  if (p < 80)
    return await mtCremate(bot, job);
  job.stage = "report_ulsquire";
  await mtVisit(bot, job, MT_ULSQUIRE, []);
  return "in_progress";
}

export const MORTTON_QUEST = {
  aioId: "mortton",
  name: "Shades of Mortton",
  allowCrossWwm: true,
  side: "east",
  isCommitted: (t) => mtInTown(t),

  async step(bot, job) {
    if (await sustainQuestHp(bot, 0.55))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("mortton");
    if (isQuestComplete(status))
      return "complete";
    const started = status !== "not_started";
    if (started && !job.journalText && (job.journalTimeouts ?? 0) < 3) {
      job.stage = "read_journal";
      job.journalDirty = true;
      await Execution.delayTicks(2);
      return "in_progress";
    }
    const p = started ? questProgress(job, MT_STAGES, 5) : 0;

    const here = localTile();
    if (job.data.prepped === undefined && mtInTown(here))
      job.data.prepped = mtHas(MT_TINDERBOX) && bot.foodInPack() >= 2;
    if (job.data.prepped && !mtHas(MT_TINDERBOX) && !mtInMorytania(here))
      job.data.prepped = false; // back from the dead
    if (!job.data.prepped)
      return await mtPrepare(bot, job, p);
    if (!started)
      return await mtStart(bot, job);
    if (!mtInTown(here)) {
      job.stage = "walk_mortton";
      await questGoTo(bot, "east", MT_TOWN, 6, "Mort'ton");
      return "in_progress";
    }
    const res = await mtStep(bot, job, p);
    if (res !== "need_bank")
      return res;
    Object.assign(job.data, { prepped: false, needBank: false });
    return "in_progress";
  }
};
