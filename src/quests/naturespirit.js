// src/quests/naturespirit.js: Native Nature Spirit — Filliman's mirror and journal, the three stones, the blessed sickle, three ghasts
// Stages, ids and tiles from the 289 content (quest_druidspirit, area_mausoleum).
import { ChatDialog, Execution, GroundItems, Locs, Npcs, Skills, Tile } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isWithinTile, localTile } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { advanceQuestDialog, findQuestItem, findQuestLoc, questFightAndLoot, questNoteFailure, questPrepCombatAtBank, questProgress, questSetProgress, sustainQuestHp, talkThrough } from "./helpers.js";
import { ardUseLoc, ardWear, ardWorn } from "./p2pArdougne.js";
import { ppEnsureSurface, ppIsPastGate2, ppReachMausoleumDrezel } from "./priestperil.js";

const NS_GHOSTSPEAK = 552;
const NS_POUCH_EMPTY = 2957, NS_POUCH = 2958;
const NS_SICKLE = 2961, NS_BLESSED_SICKLE = 2963;
const NS_BOWL = 2964, NS_MIRROR = 2966, NS_JOURNAL = 2967;
const NS_SPELL = 2968, NS_USED_SPELL = 2969;
const NS_FUNGI = 2970, NS_STEM = 2972, NS_PEAR = 2974;
const NS_HARVEST = [NS_PEAR, NS_STEM, NS_FUNGI];
const NS_KEEP = [NS_GHOSTSPEAK, NS_POUCH_EMPTY, NS_POUCH, NS_SICKLE, NS_BLESSED_SICKLE, NS_MIRROR, NS_JOURNAL, NS_SPELL, NS_USED_SPELL, ...NS_HARVEST];
const NS_BLOOMED = [[3513, "Pick"], [3511, "Take-cutting"], [3509, "Pick"]]; // pear, stem, fungus

const NS_DREZEL_TILE = new Tile(3439, 9896, 0);
const NS_URHNEY_TILE = new Tile(3235, 3154, 0);
const NS_CAMP = new Tile(3440, 3335, 0); // the stone with the faith symbol; the ritual only works from here
const NS_BOWL_TILE = new Tile(3437, 3337, 0);
const NS_BLOOM_TILE = new Tile(3406, 3390, 0); // three logs, three branches and two bushes all around
const NS_POUCH_TILE = new Tile(3443, 9741, 0);
const NS_TRAPDOOR_TILE = new Tile(3423, 3485, 0);
const NS_ALTAR_TILE = new Tile(3416, 3488, 0);
const NS_STONES = {
  nature: { ids: [3527], tile: new Tile(3439, 3336, 0), tolerance: 0 },
  spirit: { ids: [3529], tile: new Tile(3441, 3336, 0), tolerance: 0 }
};

const nsHas = (id) => invCountById(id) > 0;
const nsInGrotto = (t) => !!t && t.x >= 3430 && t.x <= 3455 && t.z >= 9720 && t.z <= 9750;
// Mort Myre reaches west of x 3420 (the server's swamp zone starts at 3392), and the rotting logs at 3406,3390 lie there.
const nsInSwamp = (t) => !!t && (t.level ?? 0) === 0 && t.x >= 3400 && t.x <= 3519 && t.z >= 3328 && t.z <= 3455;
const nsInMorytania = (t) => !!t && t.z < 4000 && (t.x >= 3420 || nsInSwamp(t));
const nsInCamp = (t) => !!t && t.x >= 3434 && t.x <= 3448 && t.z >= 3331 && t.z <= 3344;
const nsHarvest = () => NS_HARVEST.reduce((sum, id) => sum + invCountById(id), 0);

// Server stages (quest_druidspirit.constant). Each line is unique to its stage or to the ones after it.
const NS_JOURNAL_STAGES = [
  [105, /should tell filliman that i've killed/],
  [100, /i've killed two ghasts/],
  [95, /i've killed one ghast/],
  [90, /asked me to kill three ghasts/],
  [85, /something about a 'druid pouch'/],
  [80, /collecting 'natures bounty'/],
  [75, /to make the swamp bloom/],
  [70, /silver sickle/],
  [60, /meet him in his grotto/],
  [50, /i collected a mort myre fungi/],
  [45, /i've cast the bloom spell/],
  [40, /i've been blessed at the temple/],
  [35, /but i need to be blessed/],
  [30, /might need my help/],
  [25, /found filliman's journal|to find his journal/],
  [20, /need to convince this poor fellow/],
  [15, /can't really communicate/],
  [5, /need to look for filliman/]
];

// A menu entry to take once; Filliman offers the same list again after every answer.
function nsOnce(re) {
  let used = false;
  const matcher = new RegExp(re);
  matcher.test = (text) => !used && re.test(text) && (used = true);
  return matcher;
}

async function nsDialog(bot, job, topic) {
  const res = await advanceQuestDialog(bot, [...(topic ? [nsOnce(topic)] : []), /^ok,? thanks/i], { label: "Filliman", maxPages: 60 });
  job.journalDirty = true;
  return res;
}

const nsPpJob = (job) => ({ data: job.data.pp ??= {} });

async function nsReachDrezel(bot, job) {
  const here = localTile();
  if (ppIsPastGate2(here))
    return true;
  if (nsInGrotto(here)) {
    await nsLeaveGrotto(bot, job);
    return false;
  }
  if (!nsInMorytania(here))
    return await ppReachMausoleumDrezel(bot, nsPpJob(job));
  if (!isWithinTile(NS_TRAPDOOR_TILE, 3)) {
    bot.status = "Nature Spirit: walking to the mausoleum trapdoor";
    await bot.safeWalkNear(NS_TRAPDOOR_TILE, 1, "mausoleum trapdoor");
    return false;
  }
  const trapdoor = findQuestLoc({ ids: [3433, 3432], tile: NS_TRAPDOOR_TILE, tolerance: 3 });
  if (trapdoor && await interactAny(trapdoor, ["Climb-down", "Open"]))
    await Execution.delayUntil(() => ppIsPastGate2(localTile()), 3000);
  return ppIsPastGate2(localTile());
}

async function nsReachMorytania(bot, job) {
  const here = localTile();
  if (nsInMorytania(here))
    return true;
  if (nsInGrotto(here)) {
    await nsLeaveGrotto(bot, job);
    return false;
  }
  if (!await nsReachDrezel(bot, job))
    return false;
  const barrier = Locs.query().where((l) => l.id === 3443).within(20).nearest();
  bot.status = "Nature Spirit: passing the holy barrier";
  if (barrier && await interactAny(barrier, ["Pass-through"]))
    await Execution.delayUntil(() => nsInMorytania(localTile()) || ChatDialog.isOpen(), 9000);
  if (ChatDialog.isOpen()) { // Drezel has one more thing to say after Priest in Peril before he lets us through
    await advanceQuestDialog(bot, [], { label: "Drezel (barrier)" });
    await talkThrough(bot, "Drezel", NS_DREZEL_TILE, [/^well, i'?m going/i], { label: "Drezel (barrier)", maxPages: 60 });
  }
  return nsInMorytania(localTile());
}

async function nsReachSwamp(bot, job, tile, radius, label) {
  if (isWithinTile(tile, radius))
    return true;
  if (!await nsReachMorytania(bot, job))
    return false;
  bot.status = `Nature Spirit: walking to ${label}`;
  await bot.safeWalkNear(tile, radius, label);
  return isWithinTile(tile, radius);
}

const nsReachCamp = async (bot, job) => nsInCamp(localTile()) || await nsReachSwamp(bot, job, NS_CAMP, 2, "Filliman's camp");

async function nsLeaveGrotto(bot, job) { // the finished grotto is one floor up, so go by the door itself
  const door = Locs.query().where((l) => l.id === 3525 || l.id === 3526).within(20).nearest();
  bot.status = "Nature Spirit: leaving the grotto";
  if (!door || !await interactAny(door, ["Exit"]))
    questNoteFailure(bot, job.data, "the grotto exit");
  await Execution.delayUntil(() => !nsInGrotto(localTile()), 6000);
}

async function nsEnterGrotto(bot, job) {
  if (nsInGrotto(localTile()))
    return true;
  if (!await nsReachCamp(bot, job))
    return false;
  await ardUseLoc(bot, job, { loc: { ids: [3516] }, stand: NS_CAMP, radius: 2, op: "Enter", label: "the grotto door", done: () => nsInGrotto(localTile()) });
  return nsInGrotto(localTile());
}

const nsSpirit = () => Npcs.query().name("Filliman Tarlock").within(8).nearest();

// Knocking at the grotto calls the spirit for a minute and starts his talk.
async function nsCallSpirit(bot, job, topic = null) {
  if (!await nsReachCamp(bot, job))
    return null;
  const spirit = nsSpirit();
  bot.status = "Nature Spirit: talking to Filliman";
  if (spirit) {
    await interactAny(spirit, ["Talk-to"]);
  } else {
    const door = findQuestLoc({ ids: [3516], tile: NS_CAMP, tolerance: 5 });
    if (!door || !await interactAny(door, ["Enter"])) {
      questNoteFailure(bot, job.data, "the grotto door");
      return null;
    }
  }
  await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
  return await nsDialog(bot, job, topic);
}

async function nsShowSpirit(bot, job, itemId) {
  if (!nsSpirit()) {
    await nsCallSpirit(bot, job);
    return;
  }
  const item = findQuestItem(itemId);
  if (item && await item.useOn(nsSpirit()))
    await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
  await nsDialog(bot, job, null);
}

// Whichever form he has now; searching the pool calls him when he has gone.
async function nsTalkInGrotto(bot, job) {
  if (!await nsEnterGrotto(bot, job))
    return;
  const him = Npcs.query().name("Filliman Tarlock", "Nature Spirit").within(14).nearest();
  if (him) {
    await interactAny(him, ["Talk-to"]);
    await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
  } else {
    await ardUseLoc(bot, job, { loc: { ids: [3520] }, stand: new Tile(3442, 9738, 0), radius: 2, op: "Search", matchers: [/^ok,? thanks/i], label: "the grotto pool" });
  }
  // The transformation and the blessing close the chat box and open it again.
  for (let i = 0; i < 4; i++) {
    await nsDialog(bot, job, null);
    if (!await Execution.delayUntil(() => ChatDialog.isOpen(), 7000))
      break;
  }
}

// Swims in food for the ghasts to rot, the amulet to understand the dead, and the sickle once it is asked for.
async function nsPrepare(bot, job, progress) {
  const sickle = progress >= 70 && !nsHas(NS_BLESSED_SICKLE);
  const equipped = ardWorn(NS_GHOSTSPEAK) && (!sickle || nsHas(NS_SICKLE));
  if (equipped && !job.data.retreating && (job.data.prepped || nsInCamp(localTile()) || nsInGrotto(localTile()))) {
    job.data.prepped = true;
    return "ready";
  }
  if (equipped && job.data.prepped && !job.data.retreating)
    return "ready";
  const here = localTile();
  if (nsInGrotto(here)) {
    await nsLeaveGrotto(bot, job);
    return "in_progress";
  }
  const morytania = nsInMorytania(here);
  if (!morytania && !await ppEnsureSurface(bot, nsPpJob(job)))
    return "in_progress";
  const owns = (id) => nsHas(id) || (bot.cachedBankOnly.get(id) ?? 0) > 0;
  if (!ardWorn(NS_GHOSTSPEAK) && !owns(NS_GHOSTSPEAK) && bot.hasAuditedBankOnce) {
    if (morytania) {
      await nsReachDrezel(bot, job);
      return "in_progress"; // the way back west leads through the mausoleum
    }
    await talkThrough(bot, "Father Urhney", NS_URHNEY_TILE, [/lost the amulet/i], { label: "Father Urhney", maxPages: 40 });
    return "in_progress";
  }
  const prep = await questPrepCombatAtBank(bot, {
    bankTile: (morytania ? BANKS_2004.canifis : BANKS_2004.varrockEast).tile,
    required: sickle ? [{ id: NS_SICKLE, qty: 1, anyOf: [NS_BLESSED_SICKLE, NS_SICKLE] }] : [],
    optionalFood: 12, minFood: 4, keepIds: NS_KEEP, skipSlots: ["amulet"], forceEquipIds: [NS_GHOSTSPEAK], label: "Nature Spirit"
  });
  if (prep === "ready") {
    if (!await ardWear(NS_GHOSTSPEAK))
      return "in_progress";
    Object.assign(job.data, { prepped: true, retreating: false });
    return "in_progress";
  }
  return { missing_items: "abort_missing_items", not_ready: "abort_not_ready" }[prep] ?? "in_progress";
}

async function nsPick(bot, onlyFungi = false) {
  if (invFree() === 0) {
    const food = bot.heldFood();
    if (food) {
      await interactAny(food, ["Eat"]);
      await Execution.delayTicks(2);
    } else {
      return false;
    }
  }
  for (const [id, op] of onlyFungi ? NS_BLOOMED.slice(2) : NS_BLOOMED) {
    const loc = Locs.query().where((l) => l.id === id).within(4).nearest();
    if (!loc)
      continue;
    const before = nsHarvest();
    bot.status = `Nature Spirit: picking ${loc.name}`;
    if (await interactAny(loc, [op]))
      await Execution.delayUntil(() => nsHarvest() > before, 5000);
    return true;
  }
  return false;
}

// Casts the bloom from the scroll or the sickle next to the rotting logs. What grows is gone again after 15 seconds.
async function nsBloom(bot, job, itemId, op, onlyFungi) {
  if (await nsPick(bot, onlyFungi))
    return;
  if (!isWithinTile(NS_BLOOM_TILE, 0)) {
    await nsReachSwamp(bot, job, NS_BLOOM_TILE, 0, "the rotting logs");
    return;
  }
  const item = findQuestItem(itemId);
  bot.status = "Nature Spirit: making the swamp bloom";
  if (item && await item.interact(op)) {
    await Execution.delayUntil(() => Locs.query().where((l) => NS_BLOOMED.some(([id]) => id === l.id)).within(2).nearest(), 5000);
    job.journalDirty = true;
  }
}

async function nsRechargePrayer(bot, job) {
  if (nsInMorytania(localTile()) || nsInGrotto(localTile())) {
    await nsReachDrezel(bot, job);
    return;
  }
  if (!await ppEnsureSurface(bot, nsPpJob(job)))
    return;
  if (!isWithinTile(NS_ALTAR_TILE, 3)) {
    await bot.safeWalkNear(NS_ALTAR_TILE, 2, "the temple altar");
    return;
  }
  const altar = Locs.query().name("Altar").within(8).nearest();
  if (altar && await interactAny(altar, ["Pray-at", "Pray"]))
    await Execution.delayUntil(() => Skills.effective("prayer") >= Skills.level("prayer"), 5000);
}

async function nsFillStone(bot, job, key, itemIds) {
  const stone = NS_STONES[key];
  const itemId = itemIds.find(nsHas);
  if (!await nsReachCamp(bot, job))
    return;
  const res = await ardUseLoc(bot, job, itemId
    ? { loc: stone, stand: NS_CAMP, itemId, label: `the ${key} stone`, done: () => !nsHas(itemId) }
    : { loc: stone, stand: NS_CAMP, op: "Search", label: `the ${key} stone` });
  if ((itemId && !nsHas(itemId)) || /complete/i.test(res.texts.join(" ")))
    job.data[key] = "filled";
  else if (!itemId && res.talked)
    job.data[key] = "empty";
}

// At stages 50 and 55 the journal says which stone has taken its item; job.data is lost on a restart.
function nsStonesFromJournal(job) {
  const flat = String(job.journalText ?? "").toLowerCase().replace(/@\w{3}@/g, "").replace(/[|\s]+/g, " ");
  for (const key of ["nature", "spirit"]) {
    if (flat.includes(`absorbed into the ${key} stone`))
      job.data[key] = "filled";
  }
}

async function nsRitual(bot, job) {
  nsStonesFromJournal(job);
  const fungi = nsHas(NS_FUNGI);
  const spell = [NS_USED_SPELL, NS_SPELL].find(nsHas);
  if (job.data.nature !== "filled") {
    if (fungi || job.data.nature !== "empty")
      return await nsFillStone(bot, job, "nature", [NS_FUNGI]);
    if (nsHas(NS_SPELL))
      return await nsBloom(bot, job, NS_SPELL, "Cast", true);
    return void await nsCallSpirit(bot, job, /another bloom scroll/i);
  }
  if (job.data.spirit !== "filled") {
    if (spell || job.data.spirit !== "empty")
      return await nsFillStone(bot, job, "spirit", [NS_USED_SPELL, NS_SPELL]);
    return void await nsCallSpirit(bot, job, /another bloom scroll/i);
  }
  if (!nsSpirit()) {
    await nsCallSpirit(bot, job);
    return;
  }
  if (!isWithinTile(NS_CAMP, 0)) {
    await bot.safeWalkNear(NS_CAMP, 0, "the faith stone");
    return;
  }
  const res = await nsCallSpirit(bot, job, /solved the puzzle/i);
  if (!res?.optionsPicked.some((o) => /solved/i.test(o)))
    return;
  await Execution.delayUntil(() => ChatDialog.isOpen(), 8000);
  const answer = await nsDialog(bot, job, null);
  if (/come through now/i.test([...res.texts, ...answer.texts].join(" "))) // the reply can land in either talk
    questSetProgress(job, 60);
  else
    Object.assign(job.data, { nature: undefined, spirit: undefined }); // ask the stones again
}

// Three things from the bloomed swamp fill the pouch once; also needed for In Search of the Myreque.
export async function nsFillPouch(bot, job, charges) {
  if (invCountById(NS_POUCH) >= charges)
    return true;
  if (!nsHas(NS_POUCH) && !nsHas(NS_POUCH_EMPTY)) {
    job.stage = "replace_pouch";
    if (!await nsEnterGrotto(bot, job))
      return false;
    if (!isWithinTile(NS_POUCH_TILE, 2)) {
      await bot.safeWalkNear(NS_POUCH_TILE, 1, "the empty pouch");
      return false;
    }
    const pouch = GroundItems.query().where((g) => g.id === NS_POUCH_EMPTY).within(5).nearest();
    if (pouch)
      await interactAny(pouch, ["Take"]);
    await Execution.delayUntil(() => nsHas(NS_POUCH_EMPTY), 5000);
    return false;
  }
  if (nsHarvest() >= 3) {
    job.stage = "fill_pouch";
    const before = invCountById(NS_POUCH);
    const pouch = findQuestItem(NS_POUCH_EMPTY) ?? findQuestItem(NS_POUCH);
    if (await pouch.interact("Fill"))
      await Execution.delayUntil(() => invCountById(NS_POUCH) > before || ChatDialog.isOpen(), 4000);
    job.journalDirty = true;
    return false;
  }
  if (Skills.effective("prayer") < 1) {
    job.stage = "recharge_prayer";
    await nsRechargePrayer(bot, job);
    return false;
  }
  job.stage = "bloom_with_sickle";
  await nsBloom(bot, job, NS_BLESSED_SICKLE, "Cast Bloom", false);
  return false;
}

async function nsHuntGhasts(bot, job, progress) {
  const left = progress >= 100 ? 1 : progress >= 95 ? 2 : 3;
  const visible = () => Npcs.query().name("Ghast").action("Attack").within(10).nearest();
  if (!visible() && !await nsFillPouch(bot, job, progress >= 90 ? left : 1))
    return;
  job.stage = `kill_ghasts (${3 - left}/3)`;
  if (visible() || !nsHas(NS_POUCH)) {
    const vis = visible();
    const fight = await questFightAndLoot(bot, { npcNames: ["Ghast"], npcIds: vis ? [vis.id] : null, anchorTile: localTile(), radius: 10, minFoodHp: 0.5, retreatHp: 0.3, needs: 4, label: "Ghast" });
    if (fight === "retreat_low_hp")
      job.data.retreating = true;
    if (!visible())
      job.journalDirty = true;
    return;
  }
  const hidden = Npcs.query().name("Ghast").within(12).nearest();
  if (!hidden) {
    await nsReachSwamp(bot, job, NS_BLOOM_TILE, 4, "the ghasts");
    return;
  }
  bot.status = "Nature Spirit: opening the pouch at a ghast";
  if (await findQuestItem(NS_POUCH).useOn(hidden))
    await Execution.delayUntil(() => !!visible(), 6000);
  job.journalDirty = true;
}

export const NATURE_SPIRIT_QUEST = {
  aioId: "druidspirit",
  name: "Nature Spirit",
  allowCrossWwm: false,
  side: "east",
  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("druidspirit");
    if (isQuestComplete(status)) {
      job.stage = "complete";
      return "complete";
    }
    if (await sustainQuestHp(bot, 0.5))
      return "in_progress";

    const progress = status === "not_started" ? 0 : questProgress(job, NS_JOURNAL_STAGES, 5);
    const prep = await nsPrepare(bot, job, progress);
    if (prep !== "ready") {
      job.stage = "prepare";
      return prep;
    }
    if (progress === 0 || progress === 35) {
      job.stage = progress ? "get_blessed" : "talk_drezel_start";
      if (progress && !nsHas(NS_SPELL)) {
        await nsCallSpirit(bot, job);
        return "in_progress";
      }
      if (!await nsReachDrezel(bot, job))
        return "in_progress";
      const res = await talkThrough(bot, "Drezel", NS_DREZEL_TILE, [/anything else interesting/i, /what is it, i may/i, /go and look for him/i, /^yes,? i'?m sure/i], { label: "Drezel", maxPages: 90 });
      if (progress && res.talked) { // the blessing closes the chat box for a moment
        await Execution.delayUntil(() => ChatDialog.isOpen(), 7000);
        await advanceQuestDialog(bot, [], { label: "Drezel (blessing)" });
      }
      job.journalDirty = true;
    } else if (progress <= 20) {
      job.stage = progress < 20 ? "find_filliman" : "show_mirror";
      if (progress < 20) {
        await nsCallSpirit(bot, job, /amulet of ghost speak/i);
      } else if (nsHas(NS_MIRROR)) {
        await nsShowSpirit(bot, job, NS_MIRROR);
      } else if (await nsReachSwamp(bot, job, NS_BOWL_TILE, 1, "the washing bowl")) {
        const find = (id) => GroundItems.query().where((g) => g.id === id).within(4).nearest();
        const item = find(NS_MIRROR) ?? find(NS_BOWL);
        if (item)
          await interactAny(item, ["Take"]);
        await Execution.delayUntil(() => nsHas(NS_MIRROR) || !!find(NS_MIRROR), 4000);
      }
    } else if (progress === 25) {
      job.stage = "give_journal";
      if (nsHas(NS_JOURNAL))
        await nsShowSpirit(bot, job, NS_JOURNAL);
      else if (await nsReachCamp(bot, job))
        await ardUseLoc(bot, job, { loc: { ids: [3517] }, stand: NS_CAMP, radius: 3, op: "Search", label: "the grotto tree", done: () => nsHas(NS_JOURNAL) });
    } else if (progress === 30) {
      job.stage = "offer_help";
      await nsCallSpirit(bot, job, /how can i help/i);
    } else if (progress <= 45) {
      job.stage = "pick_fungus";
      if (!nsHas(NS_SPELL) && !Locs.query().where((l) => l.id === 3509).within(4).nearest())
        await nsCallSpirit(bot, job);
      else
        await nsBloom(bot, job, NS_SPELL, "Cast", true);
      if (nsHas(NS_FUNGI))
        questSetProgress(job, 50);
    } else if (progress <= 55) {
      job.stage = "ritual";
      await nsRitual(bot, job);
    } else if (progress <= 70 || progress === 105) {
      job.stage = progress === 105 ? "report_ghasts" : "grotto";
      await nsTalkInGrotto(bot, job);
    } else if (!nsHas(NS_BLESSED_SICKLE) && (progress < 90 || !nsHas(NS_POUCH))) {
      job.stage = "bless_sickle";
      if (await nsEnterGrotto(bot, job))
        await ardUseLoc(bot, job, { loc: { ids: [3520] }, stand: new Tile(3442, 9738, 0), radius: 2, itemId: NS_SICKLE, label: "the grotto water", done: () => nsHas(NS_BLESSED_SICKLE) });
    } else {
      await nsHuntGhasts(bot, job, progress);
    }
    return "in_progress";
  },

  async onFinish(bot, job) {
    for (let i = 0; i < 6 && nsInGrotto(localTile()); i++)
      await nsLeaveGrotto(bot, job);
    for (let i = 0; i < 12 && nsInMorytania(localTile()); i++)
      await nsReachDrezel(bot, job);
    for (let i = 0; i < 8 && !await ppEnsureSurface(bot, nsPpJob(job)); i++)
      await Execution.delayTicks(1);
  }
};
