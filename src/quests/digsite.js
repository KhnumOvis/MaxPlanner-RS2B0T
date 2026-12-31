// src/quests/digsite.js: Phase 8B: Native Digsite Quest
// Written from the 289 server scripts (quest_itexam) and collision map; not yet run against a server.
import { ChatDialog, Execution, GroundItems, Inventory, Locs, Npcs, Reachability, Skills, Tile, Traversal } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isWithinTile, localTile, noteAlive } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { advanceQuestDialog, ensureQuestLoadout, findQuestItem, questClearFailure, questNoteFailure, questProgress, questSetProgress, sustainQuestHp } from "./helpers.js";
import { ardBox, ardSaid, ardTake, ardUseLoc } from "./p2pArdougne.js";
import { questGoTo } from "./scorpcatcher.js";

const DG_JAR = 669;
const DG_BRUSH = 670;
const DG_SAMPLE_GREEN = 671;
const DG_SAMPLE_ORANGE = 672;
const DG_SAMPLE_PURPLE = 673;
const DG_TROWEL = 676;
const DG_TRAY = 677;
const DG_TRAY_MUD = 679;
const DG_TALISMAN = 681;
const DG_LETTER = 682;
const DG_STAMPED = 683;
const DG_SCROLL = 696;
const DG_TABLET = 699;
const DG_POWDER = 700;
const DG_NITRATE = 701;
const DG_LIQUID = 702;
const DG_NITRO = 703;
const DG_GROUND_CHARCOAL = 704;
const DG_MIX_1 = 705; // nitrate + nitroglycerin
const DG_MIX_2 = 706; // ... + ground charcoal
const DG_COMPOUND = 707; // ... + arcenia root
const DG_ROOT = 708;
const DG_KEY = 709;
const DG_VIAL = 229;
const DG_PESTLE = 233;
const DG_TINDERBOX = 590;
const DG_ROPE = 954;
const DG_CHARCOAL = 973;
const DG_OPAL = 1609;
const DG_UNCUT_OPAL = 1625;
const DG_CHISEL = 1755;
const DG_TEA = 1978;
const DG_KEEP = [
  DG_JAR, DG_BRUSH, DG_SAMPLE_GREEN, DG_SAMPLE_ORANGE, DG_SAMPLE_PURPLE, DG_TROWEL, DG_TRAY, DG_TRAY_MUD, DG_TALISMAN, DG_LETTER,
  DG_STAMPED, DG_SCROLL, DG_TABLET, DG_POWDER, DG_NITRATE, DG_LIQUID, DG_NITRO, DG_GROUND_CHARCOAL, DG_MIX_1, DG_MIX_2, DG_COMPOUND,
  DG_ROOT, DG_KEY, DG_VIAL, DG_PESTLE, DG_TINDERBOX, DG_ROPE, DG_CHARCOAL, DG_OPAL, DG_UNCUT_OPAL, DG_CHISEL, DG_TEA
];
// What pockets, the river and the dig sites hand out besides the things we want. Only these are ever dropped: the
// chemicals (702, 703, 705-707) explode for up to 65 damage when dropped.
const DG_SPOIL = new Set([
  407, 434, 526, 674, 680, 684, 685, 686, 687, 688, 689, 690, 694, 695, 697, 698, 710, 711, 863, 952, 1059, 1061, 1151, 1237, 1627, 1733, 1925, 1931, 1984, 2313
]);
const DG_ONE_OF = new Set([DG_BRUSH, DG_JAR, DG_UNCUT_OPAL, DG_CHARCOAL]);

const DG_BANK = new Tile(3253, 3420, 0);
const DG_EXAMINER = { id: 618, tile: new Tile(3360, 3343, 0), label: "the Examiner" };
const DG_EXPERT = { id: 619, tile: new Tile(3355, 3334, 0), label: "the archaeological expert" };
const DG_CURATOR = { id: 646, tile: new Tile(3255, 3446, 0), label: "the Curator" };
const DG_GUIDE = { id: 620, tile: new Tile(3376, 3378, 0), label: "the panning guide" };
const DG_WORKMAN = { id: 613, tile: new Tile(3357, 3407, 0), label: "a workman" };
const DG_CAVE_WORKMAN = { id: 614, tile: new Tile(3352, 9822, 0), label: "the workman in the shaft" };
const DG_CAMP = new Tile(3358, 3410, 0);
const DG_TRAY_STAND = new Tile(3370, 3378, 0);
const DG_PAN_STAND = new Tile(3379, 3378, 0);
const DG_BRICK_STAND = new Tile(3379, 9826, 0); // the explosion only starts from this very tile
const DG_TABLET_TILE = new Tile(3374, 9747, 0);

// Each student explains one answer per exam. For the first exam they want their rock sample back first.
const DG_STUDENTS = [
  { key: "green", id: 615, sample: DG_SAMPLE_GREEN, answers: { 2: /study of earth sciences is/i, 3: /rockpick usage/i, 4: /specimen brush use/i } },
  { key: "purple", id: 617, sample: DG_SAMPLE_PURPLE, answers: { 2: /health and safety points/i, 3: /finds handling/i, 4: /sample preparation/i } },
  { key: "orange", id: 616, sample: DG_SAMPLE_ORANGE, answers: { 2: /eligible people/i, 3: /sample transportation/i, 4: /handling bones/i } }
];
// The right answers; the server only offers one once the student has explained it.
const DG_ANSWERS = [
  /^the study of the earth/i, /^all that have passed/i, /^gloves and boots/i,
  /^samples taken in rough form/i, /^finds must be carefully/i, /^always handle with care/i,
  /^samples cleaned/i, /^brush carefully/i, /^handle bones/i
];
const DG_EXAMINER_LINES = [/^can i take an exam/i, /^i have lost the letter/i, /^yes, i certainly am/i, /^i am ready for the/i, ...DG_ANSWERS];

// Server stages (quest_itexam.constant), last first; the journal keeps the finished lines.
const DG_STAGES = [
  [9, /quest complete/],
  [8, /interesting find in the secret room/],
  [7, /ignite the explosive compound/],
  [6, /move the rocks blocking the way/],
  [5, /letter to a workman near a/],
  [4, /study for my third exam/],
  [3, /study for my second exam/],
  [2, /study for my first exam/],
  [1, /curator of the varrock museum/]
];

const DG_SITE_3 = { stand: new Tile(3353, 3408, 0), minX: 3350, maxX: 3357, minZ: 3404, maxZ: 3412 };
const DG_SITE_TRAINING = { stand: new Tile(3354, 3398, 0), minX: 3352, maxX: 3357, minZ: 3396, maxZ: 3400 };

// The two shafts are copied for the time after the explosion; the winches then lead to the second copy.
const dgInEast = ardBox(3361, 3392, 9820, 9856);
const dgInWest = (t) => ardBox(3344, 3360, 9810, 9830)(t) || ardBox(3344, 3360, 9736, 9768)(t);
const dgInAltar = ardBox(3361, 3392, 9736, 9792);
const dgUnderground = (t) => !!t && t.z > 6400;

const dgHas = (id) => invCountById(id) > 0;
const dgBanked = (bot, id) => (bot.cachedBankOnly.get(id) ?? 0) > 0;

async function dgWalk(bot, tile, radius, label) {
  if (isWithinTile(tile, radius))
    return true;
  if (!dgUnderground(tile))
    return await questGoTo(bot, "east", tile, radius, label);
  bot.status = `walking to ${label}`;
  await Traversal.walkResilient(tile, { radius, attempts: 2, timeoutMs: 15000 });
  return isWithinTile(tile, radius);
}

const dgNpc = (id) => Npcs.query().where((n) => n.id === id).within(16).nearest();

// All students share one name, and so do the workmen: people are found by id here.
async function dgReach(bot, who) {
  let npc = dgNpc(who.id);
  if (!npc) {
    await dgWalk(bot, who.tile, 3, who.label);
    npc = dgNpc(who.id);
  }
  if (npc && !Reachability.canReach(npc.tile(), { adjacentOk: true })) {
    await dgWalk(bot, npc.tile(), 1, who.label);
    npc = dgNpc(who.id);
  }
  return npc;
}

async function dgRead(bot, job, matchers, label, gaps) {
  const res = { talked: false, texts: [], optionsPicked: [] };
  for (let i = 0; i <= gaps; i++) {
    if (!await Execution.delayUntil(() => ChatDialog.isOpen(), i === 0 ? 7000 : 2500))
      break;
    const part = await advanceQuestDialog(bot, matchers, { label, maxPages: 70, fallbackFirstOption: true });
    res.talked = true;
    res.texts.push(...part.texts);
    res.optionsPicked.push(...part.optionsPicked);
  }
  job.journalDirty = true;
  return res;
}

// Talks to somebody, or uses `itemId` on them.
async function dgTalk(bot, job, who, matchers = [], { itemId = null, gaps = 0 } = {}) {
  const npc = await dgReach(bot, who);
  if (!npc || !Reachability.canReach(npc.tile(), { adjacentOk: true })) {
    questNoteFailure(bot, job.data, who.label);
    await Execution.delayTicks(2);
    return { talked: false, texts: [], optionsPicked: [] };
  }
  const item = itemId === null ? null : findQuestItem(itemId);
  bot.status = item ? `giving ${item.name} to ${who.label}` : `talking to ${who.label}`;
  if (item)
    await item.useOn(npc);
  else if (!await interactAny(npc, ["Talk-to"]))
    return { talked: false, texts: [], optionsPicked: [] };
  const res = await dgRead(bot, job, matchers, who.label, gaps);
  if (res.talked)
    questClearFailure(job.data, who.label);
  return res;
}

async function dgDropSpoil(keepFree = 5) {
  const seen = new Set();
  for (const item of Inventory.items()) {
    if (invFree() >= keepFree)
      return;
    const extra = item && DG_ONE_OF.has(item.id) && seen.has(item.id);
    seen.add(item?.id);
    if (item && (extra || DG_SPOIL.has(item.id))) {
      await interactAny(item, ["Drop"]);
      await Execution.delayTicks(1);
    }
  }
}

// "ready" once every id is in the pack; otherwise it banks, or reports what the planner has to buy.
async function dgNeed(bot, ids) {
  if (ids.every(dgHas))
    return "ready";
  return await ensureQuestLoadout(bot, { required: ids.map((id) => ({ id, qty: 1 })), optionalFood: 8, bankTile: DG_BANK, keepIds: DG_KEEP });
}

// One try at a workman's pocket: level 25 Thieving; a failure costs 1 hitpoint and eight ticks.
async function dgPickpocket(bot, job, wanted) {
  job.stage = `pickpocket_${wanted}`;
  if (Skills.effective("hitpoints") <= 5) {
    if (bot.heldFood()) {
      await interactAny(bot.heldFood(), ["Eat"]);
      await Execution.delayTicks(3);
    } else if (bot.foodCount() > 0) {
      await ensureQuestLoadout(bot, { required: [], optionalFood: 8, bankTile: DG_BANK, keepIds: DG_KEEP });
    } else {
      bot.status = "Digsite: resting, no food for more pickpocketing";
      noteAlive();
      await Execution.delayTicks(20);
    }
    return;
  }
  await dgDropSpoil();
  const npc = await dgReach(bot, DG_WORKMAN);
  if (!npc) {
    await Execution.delayTicks(2);
    return;
  }
  const hp = Skills.effective("hitpoints");
  const xp = Skills.xp("thieving");
  bot.status = "Digsite: picking a workman's pocket";
  if (!await interactAny(npc, ["Steal-from"]))
    return;
  await Execution.delayUntil(() => dgHas(wanted) || ChatDialog.isOpen() || Skills.xp("thieving") > xp || Skills.effective("hitpoints") < hp, 5000);
  if (ChatDialog.isOpen())
    await advanceQuestDialog(bot, [], { label: "pocket" });
  if (Skills.effective("hitpoints") < hp)
    await Execution.delayTicks(9);
}

// The guide wants a cup of tea before anybody may pan; nothing but his greeting tells whether he had it.
async function dgPan(bot, job, wanted) {
  job.stage = `pan_${wanted}`;
  if (!job.data.teaGiven) {
    if (!dgHas(DG_TEA) && (job.data.teaAsked || dgBanked(bot, DG_TEA))) {
      const need = await dgNeed(bot, [DG_TEA]);
      if (need !== "ready")
        return need;
    }
    const res = await dgTalk(bot, job, DG_GUIDE, [/^thank you/i]);
    if (ardSaid(res, /free to pan all you want|here to teach you how to pan/i))
      job.data.teaGiven = true;
    else if (ardSaid(res, /cup of tea/i))
      job.data.teaAsked = true;
    return "in_progress";
  }
  if (ChatDialog.isOpen()) {
    await advanceQuestDialog(bot, [], { label: "panning" });
    return "in_progress";
  }
  await dgDropSpoil();
  const mud = findQuestItem(DG_TRAY_MUD);
  if (mud) {
    await interactAny(mud, ["Search"]);
    await Execution.delayUntil(() => !dgHas(DG_TRAY_MUD) && ChatDialog.isOpen(), 5000);
    await advanceQuestDialog(bot, [], { label: "panning" });
    return "in_progress";
  }
  if (!dgHas(DG_TRAY)) {
    if (dgBanked(bot, DG_TRAY))
      return await dgNeed(bot, [DG_TRAY]);
    if (!await ardTake(bot, DG_TRAY, DG_TRAY_STAND))
      await Execution.delayTicks(3);
    return "in_progress";
  }
  const res = await ardUseLoc(bot, job, { loc: { ids: [2363], tile: DG_PAN_STAND, tolerance: 2 }, stand: DG_PAN_STAND, op: "Look", label: "the panning point", done: () => dgHas(DG_TRAY_MUD), waitMs: 7000 });
  if (ardSaid(res, /can't pan yet/i))
    job.data.teaGiven = false;
  return "in_progress";
}

async function dgDig(bot, job, site, wanted) {
  job.stage = `dig_${wanted}`;
  await dgDropSpoil();
  if (!await dgWalk(bot, site.stand, 1, "the dig site"))
    return;
  const soil = Locs.query().where((l) => {
    const t = l.tile();
    return l.id >= 2376 && l.id <= 2378 && t.x >= site.minX && t.x <= site.maxX && t.z >= site.minZ && t.z <= site.maxZ;
  }).within(4).nearest();
  const trowel = findQuestItem(DG_TROWEL);
  if (!soil || !trowel) {
    questNoteFailure(bot, job.data, "digging");
    await Execution.delayTicks(3);
    return;
  }
  bot.status = "Digsite: digging";
  const xp = Skills.xp("mining");
  await trowel.useOn(soil);
  await Execution.delayUntil(() => Skills.xp("mining") > xp || ChatDialog.isOpen(), 6000);
  if (Skills.xp("mining") === xp) {
    const res = await advanceQuestDialog(bot, [], { label: "digging" }); // a workman says what is missing
    if (questNoteFailure(bot, job.data, "digging") % 5 === 0)
      bot.log(`Digsite: digging refused: ${res.texts.join(" ")}`);
    return;
  }
  questClearFailure(job.data, "digging");
  await Execution.delayUntil(() => dgHas(wanted), 4200); // the find comes six ticks later
  if (ChatDialog.isOpen())
    await advanceQuestDialog(bot, [], { label: "digging" });
}

async function dgTrowel(bot, job) {
  if (dgHas(DG_TROWEL))
    return "ready";
  if (dgBanked(bot, DG_TROWEL))
    return await dgNeed(bot, [DG_TROWEL]);
  await dgTalk(bot, job, DG_EXAMINER, [/^i have lost my trowel/i]);
  return "in_progress";
}

async function dgSearch(bot, job, ids, tile, stand, wanted, label) {
  job.stage = `search_${wanted}`;
  await dgDropSpoil(2);
  await ardUseLoc(bot, job, { loc: { ids, tile, tolerance: 1 }, stand, op: "Search", label, done: () => dgHas(wanted) });
}

// ---------------------------------------------------------------------------
// The three exams
// ---------------------------------------------------------------------------
async function dgStudy(bot, job, p) {
  const known = (job.data.known ??= {})[p] ??= {};
  const ready = /i should talk to the examiner to take my/i.test(String(job.journalText ?? "").replace(/@\w{3}@/g, "").replace(/[|\s]+/g, " "));
  const open = ready && !job.data.failedExam ? [] : DG_STUDENTS.filter((s) => !known[s.key]);
  if (open.length === 0) {
    job.stage = `exam_${p - 1}`;
    if (invFree() < 2)
      await dgDropSpoil(2);
    const res = await dgTalk(bot, job, DG_EXAMINER, DG_EXAMINER_LINES);
    if (ardSaid(res, /you got all the questions correct/i)) {
      questSetProgress(job, p + 1);
      job.data.failedExam = false;
    } else if (ardSaid(res, /questions? correct|none correct|none right|all wrong/i)) {
      job.data.known[p] = {};
      job.data.failedExam = true;
      dgAskAgain(job, p);
    }
    return "in_progress";
  }

  // Once around the camp: whoever has nothing to ask for gives the answer at once.
  const asked = job.data.asked ??= {};
  const next = open.find((s) => !asked[`${p}${s.key}`]) ?? open.find((s) => dgHas(p === 4 ? DG_OPAL : s.sample)) ?? (p === 3 ? open[0] : null);
  if (next) {
    job.stage = `student_${next.key}`;
    const res = await dgTalk(bot, job, { id: next.id, tile: DG_CAMP, label: `the ${next.key} student` });
    if (res.talked)
      asked[`${p}${next.key}`] = true;
    if (ardSaid(res, next.answers[p]))
      known[next.key] = true;
    return "in_progress";
  }
  if (p === 4)
    return open.some((s) => s.key === "purple") && !dgHas(DG_OPAL) ? await dgOpal(bot, job) : dgAskAgain(job, p);
  if (open.some((s) => s.key === "green"))
    await dgPickpocket(bot, job, DG_SAMPLE_GREEN);
  else if (open.some((s) => s.key === "purple"))
    await dgSearch(bot, job, [2358], new Tile(3357, 3372, 0), new Tile(3358, 3372, 0), DG_SAMPLE_PURPLE, "a bush at the edge of the site");
  else
    return await dgPan(bot, job, DG_SAMPLE_ORANGE);
  return "in_progress";
}

function dgAskAgain(job, p) {
  job.data.asked ??= {};
  for (const s of DG_STUDENTS)
    delete job.data.asked[`${p}${s.key}`];
  return "in_progress";
}

async function dgOpal(bot, job) {
  if (dgHas(DG_UNCUT_OPAL)) {
    const need = await dgNeed(bot, [DG_CHISEL]);
    if (need !== "ready")
      return need;
    await dgMix(bot, job, DG_CHISEL, DG_UNCUT_OPAL, DG_OPAL);
    return "in_progress";
  }
  if (dgBanked(bot, DG_OPAL))
    return await dgNeed(bot, [DG_OPAL]);
  return await dgPan(bot, job, DG_UNCUT_OPAL);
}

// `b` is the item whose opheldu handles the mix; after a failed try the other way round is used.
async function dgMix(bot, job, a, b, product) {
  job.stage = `mix_${product}`;
  if ((job.data.stepFails?.[`mix ${product}`] ?? 0) % 2 === 1)
    [a, b] = [b, a];
  bot.status = `Digsite: making ${product}`;
  const itemA = findQuestItem(a);
  const itemB = findQuestItem(b);
  if (!itemA || !itemB)
    return;
  await itemA.useOn(itemB);
  await Execution.delayUntil(() => dgHas(product) || !dgHas(a) || !dgHas(b) || ChatDialog.isOpen(), 6000);
  if (ChatDialog.isOpen())
    await advanceQuestDialog(bot, [], { label: "mixing" });
  await Execution.delayUntil(() => dgHas(product), 3000);
  if (dgHas(product))
    questClearFailure(job.data, `mix ${product}`);
  else
    questNoteFailure(bot, job.data, `mix ${product}`);
}

// ---------------------------------------------------------------------------
// The shafts
// ---------------------------------------------------------------------------
// The first look down a shaft shows whether a rope hangs there already.
async function dgDescend(bot, job, main) {
  const spec = main
    ? { ids: [2351], tile: new Tile(3370, 3428, 0), stand: new Tile(3370, 3427, 0) }
    : { ids: [2350], tile: new Tile(3352, 3417, 0), stand: new Tile(3352, 3418, 0) };
  const key = main ? "needRopeMain" : "needRopeSide";
  job.stage = main ? "winch_main" : "winch_side";
  if (job.data[key] && !dgHas(DG_ROPE)) {
    if (dgBanked(bot, DG_ROPE))
      return await dgNeed(bot, [DG_ROPE]);
    await dgPickpocket(bot, job, DG_ROPE);
    return "in_progress";
  }
  const ropes = invCountById(DG_ROPE);
  const loc = { ids: spec.ids, tile: spec.tile, tolerance: 1 };
  if (job.data[key]) {
    await ardUseLoc(bot, job, { loc, stand: spec.stand, itemId: DG_ROPE, label: "the winch", done: () => invCountById(DG_ROPE) < ropes || dgUnderground(localTile()) });
    if (invCountById(DG_ROPE) < ropes || dgUnderground(localTile()))
      job.data[key] = false;
    return "in_progress";
  }
  const res = await ardUseLoc(bot, job, { loc, stand: spec.stand, op: "Operate", label: "the winch", done: () => dgUnderground(localTile()), waitMs: 6000 });
  if (ardSaid(res, /something to help me get all the way down/i))
    job.data[key] = true;
  return "in_progress";
}

async function dgLeaveShaft(bot, job) {
  const here = localTile();
  if (!dgUnderground(here))
    return true;
  job.stage = "leave_shaft";
  const west = dgInWest(here);
  const top = here.z < 9800 ? (west ? 9753 : 9763) : (west ? 9817 : 9827);
  const rope = new Tile(west ? 3353 : 3370, top, 0);
  if (await dgWalk(bot, rope, 1, "the way up"))
    await ardUseLoc(bot, job, { loc: { ids: [2352, 2353], tile: rope, tolerance: 1 }, stand: rope, op: "Climb-up", label: "the rope up", done: () => !dgUnderground(localTile()) });
  return !dgUnderground(localTile());
}

const DG_KEY_LINES = [/i have been invited/i, /find a chest key/i, /i don't suppose i could use it/i, /^please\?/i, /^aww/i, /^pretty please with sugar/i, /^pretty please/i];

async function dgWestShaft(bot, job, needKey) {
  if (!dgInWest(localTile())) {
    if (dgUnderground(localTile())) {
      await dgLeaveShaft(bot, job);
      return "in_progress";
    }
    await dgDropSpoil(3);
    return await dgDescend(bot, job, false);
  }
  if (needKey) {
    job.stage = "beg_chest_key";
    await dgTalk(bot, job, DG_CAVE_WORKMAN, DG_KEY_LINES);
    return "in_progress";
  }
  job.stage = "arcenia_root";
  const root = GroundItems.query().where((g) => g.id === DG_ROOT).within(24).nearest();
  const tile = root?.tile() ?? new Tile(3351, 9824, 0);
  if (!await dgTakeRoot(bot, tile))
    await Execution.delayTicks(3); // it grows back
  return "in_progress";
}

async function dgTakeRoot(bot, tile) {
  if (!await dgWalk(bot, tile, 1, "an arcenia root"))
    return false;
  const root = GroundItems.query().where((g) => g.id === DG_ROOT).within(3).nearest();
  if (!root)
    return false;
  await interactAny(root, ["Take"]);
  return await Execution.delayUntil(() => dgHas(DG_ROOT), 5000);
}

// Stage 6: four ingredients, and never a drop of them.
async function dgCompound(bot, job) {
  const mixed = dgHas(DG_MIX_1) || dgHas(DG_MIX_2);
  const nitrate = mixed || dgHas(DG_NITRATE);
  const nitro = mixed || dgHas(DG_NITRO);
  if (dgHas(DG_COMPOUND))
    return await dgBlast(bot, job, true);

  // An interrupted run may have left some of it in the bank.
  const chain = [DG_COMPOUND, DG_MIX_2, DG_MIX_1, DG_NITRO, DG_NITRATE, DG_ROOT, DG_KEY, DG_GROUND_CHARCOAL];
  const lost = chain.find((id) => !dgHas(id) && dgBanked(bot, id));
  if (lost !== undefined) {
    if (await dgLeaveShaft(bot, job))
      return await dgNeed(bot, [lost]);
    return "in_progress";
  }

  const needKey = !dgHas(DG_KEY) && !dgHas(DG_POWDER) && !nitrate;
  if (needKey || !dgHas(DG_ROOT))
    return await dgWestShaft(bot, job, needKey);
  if (!await dgLeaveShaft(bot, job))
    return "in_progress";

  const tools = [DG_TINDERBOX];
  if (!nitro && !dgHas(DG_LIQUID))
    tools.push(DG_VIAL);
  if (!dgHas(DG_GROUND_CHARCOAL) && !dgHas(DG_MIX_2))
    tools.push(DG_PESTLE);
  const need = await dgNeed(bot, tools);
  if (need !== "ready")
    return need;

  if (!nitrate) {
    if (dgHas(DG_POWDER)) {
      job.stage = "identify_powder";
      await dgTalk(bot, job, DG_EXPERT, [], { itemId: DG_POWDER });
    } else {
      await dgChest(bot, job);
    }
    return "in_progress";
  }
  if (!nitro) {
    if (dgHas(DG_LIQUID)) {
      job.stage = "identify_liquid";
      await dgTalk(bot, job, DG_EXPERT, [], { itemId: DG_LIQUID });
      return "in_progress";
    }
    return await dgBarrel(bot, job);
  }
  if (!mixed) {
    await dgMix(bot, job, DG_NITRO, DG_NITRATE, DG_MIX_1); // only ammonium nitrate has the opheldu
  } else if (dgHas(DG_MIX_2)) {
    await dgMix(bot, job, DG_ROOT, DG_MIX_2, DG_COMPOUND);
  } else if (dgHas(DG_GROUND_CHARCOAL)) {
    await dgMix(bot, job, DG_GROUND_CHARCOAL, DG_MIX_1, DG_MIX_2);
  } else if (dgHas(DG_CHARCOAL)) {
    await dgMix(bot, job, DG_PESTLE, DG_CHARCOAL, DG_GROUND_CHARCOAL);
  } else {
    if (dgBanked(bot, DG_CHARCOAL))
      return await dgNeed(bot, [DG_CHARCOAL]);
    const trowel = await dgTrowel(bot, job);
    if (trowel !== "ready")
      return trowel;
    await dgDig(bot, job, DG_SITE_TRAINING, DG_CHARCOAL);
  }
  return "in_progress";
}

async function dgChest(bot, job) {
  job.stage = "open_chest";
  const tile = new Tile(3374, 3378, 0);
  const stand = new Tile(3373, 3378, 0);
  const open = () => Locs.query().where((l) => l.id === 2360).withinOf(tile, 1).nearest();
  if (isWithinTile(stand, 3) && open()) {
    await ardUseLoc(bot, job, { loc: { ids: [2360], tile, tolerance: 1 }, stand, op: "Search", label: "the chest", done: () => dgHas(DG_POWDER) });
    return;
  }
  await ardUseLoc(bot, job, { loc: { ids: [2361], tile, tolerance: 1 }, stand, itemId: DG_KEY, label: "the locked chest", done: () => !!open() });
}

async function dgBarrel(bot, job) {
  job.stage = "fill_vial";
  const loc = { ids: [2359], tile: new Tile(3364, 3378, 0), tolerance: 0 };
  const stand = new Tile(3364, 3377, 0);
  if (job.data.barrelOpen === undefined || job.data.barrelOpen) {
    const res = await ardUseLoc(bot, job, { loc, stand, itemId: DG_VIAL, label: "the barrel", done: () => dgHas(DG_LIQUID) });
    if (ardSaid(res, /not open/i))
      job.data.barrelOpen = false;
    return "in_progress";
  }
  const trowel = await dgTrowel(bot, job);
  if (trowel !== "ready")
    return trowel;
  const res = await ardUseLoc(bot, job, { loc, stand, itemId: DG_TROWEL, label: "the barrel lid" });
  if (ardSaid(res, /opened it/i))
    job.data.barrelOpen = true;
  return "in_progress";
}

// Pours the compound over the bricks, or lights it. The blast throws us into the altar cave.
async function dgBlast(bot, job, pour) {
  if (!dgInEast(localTile())) {
    if (dgUnderground(localTile())) {
      await dgLeaveShaft(bot, job);
      return "in_progress";
    }
    const need = await dgNeed(bot, [DG_TINDERBOX]);
    return need === "ready" ? await dgDescend(bot, job, true) : need;
  }
  if (!pour && !dgHas(DG_TINDERBOX)) {
    await dgLeaveShaft(bot, job);
    return "in_progress";
  }
  job.stage = pour ? "pour_compound" : "light_compound";
  if (!isWithinTile(DG_BRICK_STAND, 0)) {
    if (!await dgWalk(bot, DG_BRICK_STAND, 0, "the blocked bricks"))
      questNoteFailure(bot, job.data, "brick stand");
    return "in_progress";
  }
  const loc = { ids: [2362], tile: new Tile(3379, 9825, 0), tolerance: 0 };
  if (pour) {
    await ardUseLoc(bot, job, { loc, stand: DG_BRICK_STAND, itemId: DG_COMPOUND, label: "the bricks", done: () => !dgHas(DG_COMPOUND), radius: 0 });
    if (!dgHas(DG_COMPOUND))
      questSetProgress(job, 7);
    return "in_progress";
  }
  await ardUseLoc(bot, job, { loc, stand: DG_BRICK_STAND, itemId: DG_TINDERBOX, label: "the explosive", done: () => dgInAltar(localTile()), waitMs: 15000, gaps: 1, radius: 0 });
  if (dgInAltar(localTile())) {
    await dgRead(bot, job, [], "explosion", 0);
    questSetProgress(job, 8);
  }
  return "in_progress";
}

async function dgTablet(bot, job) {
  if (dgHas(DG_TABLET)) {
    if (!await dgLeaveShaft(bot, job))
      return "in_progress";
    job.stage = "show_tablet";
    await dgTalk(bot, job, DG_EXPERT, [], { itemId: DG_TABLET, gaps: 1 });
    return "in_progress";
  }
  if (!dgUnderground(localTile()))
    return dgBanked(bot, DG_TABLET) ? await dgNeed(bot, [DG_TABLET]) : await dgDescend(bot, job, true);
  if (!dgInAltar(localTile())) {
    await dgLeaveShaft(bot, job);
    return "in_progress";
  }
  job.stage = "stone_tablet";
  if (await dgWalk(bot, DG_TABLET_TILE, 1, "the altar room")) {
    if (invFree() === 0)
      await dgDropSpoil(1);
    if (!await ardTake(bot, DG_TABLET, DG_TABLET_TILE))
      await Execution.delayTicks(3);
  }
  return "in_progress";
}

// Stage 5: a talisman from the level 3 site buys the letter that opens the shafts.
async function dgImpress(bot, job) {
  if (dgHas(DG_SCROLL)) {
    job.stage = "show_letter";
    await dgTalk(bot, job, DG_WORKMAN, [], { itemId: DG_SCROLL });
    if (!dgHas(DG_SCROLL))
      questSetProgress(job, 6);
    return "in_progress";
  }
  if (dgHas(DG_TALISMAN)) {
    job.stage = "show_talisman";
    await dgTalk(bot, job, DG_EXPERT, [], { itemId: DG_TALISMAN });
    return "in_progress";
  }
  for (const id of [DG_SCROLL, DG_TALISMAN]) {
    if (dgBanked(bot, id))
      return await dgNeed(bot, [id]);
  }
  if (!job.data.askedExpert) {
    job.stage = "ask_expert"; // replaces a lost letter
    const res = await dgTalk(bot, job, DG_EXPERT, [/^i lost the letter/i, /^no thanks/i]);
    job.data.askedExpert = res.talked;
    return "in_progress";
  }
  const trowel = await dgTrowel(bot, job);
  if (trowel !== "ready")
    return trowel;
  for (const id of [DG_JAR, DG_BRUSH]) {
    if (!dgHas(id) && dgBanked(bot, id))
      return await dgNeed(bot, [id]);
  }
  if (!dgHas(DG_JAR))
    await dgSearch(bot, job, [2356], new Tile(3359, 3398, 0), new Tile(3359, 3399, 0), DG_JAR, "the sacks");
  else if (!dgHas(DG_BRUSH))
    await dgPickpocket(bot, job, DG_BRUSH);
  else
    await dgDig(bot, job, DG_SITE_3, DG_TALISMAN);
  return "in_progress";
}

async function dgStep(bot, job, p) {
  if (p === 6)
    return await dgCompound(bot, job);
  if (p === 7)
    return await dgBlast(bot, job, false);
  if (p === 8)
    return await dgTablet(bot, job);
  if (!await dgLeaveShaft(bot, job))
    return "in_progress";
  if (p === 1) {
    const lost = [DG_STAMPED, DG_LETTER].find((id) => !dgHas(id) && dgBanked(bot, id));
    if (!dgHas(DG_STAMPED) && !dgHas(DG_LETTER) && lost !== undefined)
      return await dgNeed(bot, [lost]);
    job.stage = "stamp_letter";
    if (!dgHas(DG_STAMPED) && dgHas(DG_LETTER)) {
      await dgTalk(bot, job, DG_CURATOR);
      return "in_progress";
    }
    // Without a letter he hands out another; the stamped one leads straight into a first exam we cannot pass yet.
    await dgTalk(bot, job, DG_EXAMINER, DG_EXAMINER_LINES);
    return "in_progress";
  }
  if (p === 5)
    return await dgImpress(bot, job);
  return await dgStudy(bot, job, p);
}

export const DIGSITE_QUEST = {
  aioId: "digsite",
  name: "Digsite Quest",
  allowCrossWwm: true,
  side: "east",
  isCommitted: (t) => ardBox(3344, 3392, 9736, 9856)(t),

  async step(bot, job) {
    if (await sustainQuestHp(bot, 0.5))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("digsite");
    if (isQuestComplete(status))
      return "complete";
    if (status === "not_started") {
      job.stage = "start_examiner";
      await dgTalk(bot, job, DG_EXAMINER, DG_EXAMINER_LINES);
      return "in_progress";
    }
    if (!job.journalText && (job.journalTimeouts ?? 0) < 3) {
      job.stage = "read_journal";
      job.journalDirty = true;
      await Execution.delayTicks(2);
      return "in_progress";
    }
    const res = await dgStep(bot, job, questProgress(job, DG_STAGES, 1));
    return res === "missing_items" ? "abort_missing_items" : res === "ready" ? "in_progress" : res;
  }
};
