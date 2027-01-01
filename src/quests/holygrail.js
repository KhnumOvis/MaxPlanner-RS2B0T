// src/quests/holygrail.js: Phase 8B: Native Holy Grail
// Checked against the 289 server scripts (quest_grail, Camelot, Entrana) and collision map.
import { ChatDialog, Equipment, Execution, GroundItems, Locs, Npcs, Reachability, Skills, Tile, Traversal } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isEntranaTile, isKaramjaTile, isWithinTile, localTile } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { advanceQuestDialog, climbTransition, ensureQuestLoadout, findQuestItem, questFightAndLoot, questNoteFailure, questPrepCombatAtBank, questProgress, questProtect, questSetProgress, questStripGearAtBank, sustainQuestHp, talkThrough } from "./helpers.js";
import { ardMakeRoom, ardSaid, ardTalk } from "./p2pArdougne.js";
import { questGoTo } from "./scorpcatcher.js";

const HG_NAPKIN = 15;
const HG_WHISTLE = 16;
const HG_BELL = 17;
const HG_GRAIL = 19;
const HG_EXCALIBUR = 35;
const HG_KEEP = [HG_NAPKIN, HG_WHISTLE, HG_BELL, HG_GRAIL, HG_EXCALIBUR];

const HG_ARTHUR = new Tile(2764, 3515, 0);
const HG_MERLIN = new Tile(2766, 3501, 1);
const HG_MONK = new Tile(3048, 3235, 0);
const HG_PRIEST = new Tile(2851, 3349, 0);
const HG_GALAHAD = new Tile(2612, 3474, 0);
const HG_LADY = new Tile(2924, 3405, 0);
const HG_BANK = BANKS_2004.draynor.tile;
const HG_WHISTLE_STAND = new Tile(3106, 3359, 2);
const HG_HEADS = new Tile(2741, 3235, 0); // the whistle works on 4x4 tiles here
const HG_TITAN_STAND = new Tile(2792, 4722, 0);
const HG_FISHERMAN = new Tile(2802, 4706, 0);
const HG_BELL_TILE = new Tile(2762, 4694, 0);
const HG_RING = new Tile(2763, 4693, 0);
const HG_CASTLE = new Tile(2761, 4692, 0);
const HG_STAIRS = new Tile(2760, 4680, 0);
const HG_KING = new Tile(2767, 4688, 1);
const HG_SACKS = new Tile(2961, 3507, 0);
const HG_GRAIL_STAND = new Tile(2649, 4683, 2);
const HG_COINS = 300;

// Server quest stages (quest_grail.constant).
const HG_STAGES = [
  [9, /used a magic golden feather to track him down/],
  [8, /the fisher king is very sick/],
  [7, /i need to find a weapon that can defeat him/],
  [4, /according to a crone/],
  [3, /merlin suggested two things/],
  [2, /i should start my quest by speaking to merlin/]
];

const hgInBlighted = (t) => !!t && t.x >= 2752 && t.x <= 2815 && t.z >= 4672 && t.z <= 4735;
const hgInRenewed = (t) => !!t && t.x >= 2624 && t.x <= 2687 && t.z >= 4672 && t.z <= 4735;
const hgInRealm = (t) => hgInBlighted(t) || hgInRenewed(t);
// The titan's tile is the only way through. The west edge of his side steps east towards the south.
const hgBeforeTitan = (t) => hgInBlighted(t) && (t.level ?? 0) === 0 && t.z >= 4709
  && t.x >= (t.z >= 4728 ? 2786 : t.z >= 4713 ? 2791 : t.z >= 4712 ? 2794 : t.z >= 4711 ? 2795 : t.z >= 4710 ? 2797 : 2803);
const hgHas = (id) => invCountById(id) > 0;
const hgWearsExcalibur = () => Equipment.items().some((i) => i?.id === HG_EXCALIBUR);
const hgBanked = (bot, id) => (bot.cachedBankOnly.get(id) ?? 0) > 0;

// The realm lies outside the normal map, where the travel rules for the mountain make no sense.
async function hgWalk(bot, tile, radius, label) {
  if (isWithinTile(tile, radius))
    return true;
  bot.status = `Holy Grail: walking to ${label}`;
  await Traversal.walkResilient(tile, { radius, attempts: 2, timeoutMs: 40000 });
  return isWithinTile(tile, radius);
}

async function hgBlow(bot, job) {
  const from = localTile();
  bot.status = "Holy Grail: blowing the whistle";
  if (!await findQuestItem(HG_WHISTLE)?.interact("Blow"))
    return false;
  const moved = await Execution.delayUntil(() => hgInRealm(localTile()) !== hgInRealm(from), 8000);
  if (ChatDialog.isOpen())
    await advanceQuestDialog(bot, [], { label: "whistle" });
  if (moved)
    job.data.inCastle = false;
  return moved;
}

// Karamja, on the point the six stone heads look at.
async function hgEnterRealm(bot, job) {
  job.stage = "enter_realm";
  if (!isKaramjaTile(localTile())) {
    await bot.stepTravelToKaramja(60);
    return;
  }
  if (!isWithinTile(HG_HEADS, 1)) {
    bot.status = "Holy Grail: walking to the six heads";
    await bot.safeWalkNear(HG_HEADS, 1, "six heads");
    return;
  }
  if (!await hgBlow(bot, job))
    questNoteFailure(bot, job.data, "whistle");
}

async function hgEntrana(bot, job) {
  if (!isEntranaTile(localTile())) {
    if (!job.data.stripped) {
      job.stage = "strip_for_entrana";
      if (!await questGoTo(bot, "east", HG_BANK, 4, "Draynor bank"))
        return "in_progress";
      const strip = await questStripGearAtBank(bot, { bankTile: HG_BANK, required: [{ id: 995, qty: HG_COINS }], optionalFood: 2, label: "Holy Grail (Entrana strip)" });
      if (strip === "missing_items")
        return "abort_missing_items";
      job.data.stripped = strip === "ready";
      return "in_progress";
    }
    job.stage = "sail_to_entrana";
    if (!isWithinTile(HG_MONK, 8)) {
      await questGoTo(bot, "east", HG_MONK, 3, "Monk of Entrana");
      return "in_progress";
    }
    const res = await talkThrough(bot, "Monk of Entrana", HG_MONK, [/^yes, okay, i'?m ready to go/i], { label: "Monk of Entrana" });
    if (/no weapons or armour are permitted/i.test(res.texts.join(" ")))
      job.data.stripped = false;
    if (res.optionsPicked.length > 0)
      await Execution.delayUntil(() => isEntranaTile(localTile()), 15000);
    await bot.disembarkShipIfNeeded();
    return "in_progress";
  }
  job.stage = "ask_high_priest";
  await bot.disembarkShipIfNeeded();
  if (!isWithinTile(HG_PRIEST, 8)) {
    bot.status = "Holy Grail: walking to the High Priest";
    await bot.safeWalkNear(HG_PRIEST, 3, "High Priest");
    return "in_progress";
  }
  const res = await ardTalk(bot, job, "High Priest", HG_PRIEST, [/i will go searching/i], { gaps: 1 });
  if (ardSaid(res, /where the six heads face/i))
    questSetProgress(job, 4);
  return "in_progress";
}

// Napkin, gear and two whistles: one takes us home, the other is for Sir Percival.
async function hgPrepare(bot, job, whistles, fight = false) {
  if (hgHas(HG_WHISTLE) && invCountById(HG_WHISTLE) >= whistles && job.data.geared)
    return "ready";
  if (!hgHas(HG_NAPKIN) && !hgBanked(bot, HG_NAPKIN)) {
    job.stage = "ask_galahad";
    // His napkin is an inv_add with no room check.
    if (invFree() === 0) {
      if (bot.heldFood())
        await interactAny(bot.heldFood(), ["Eat"]);
      else
        await ardMakeRoom(bot, 1, bot.resolveNearestBank(true)?.tile ?? BANKS_2004.seers.tile, HG_KEEP);
      return "in_progress";
    }
    if (!isWithinTile(HG_GALAHAD, 8)) {
      await questGoTo(bot, "west", HG_GALAHAD, 2, "Galahad");
      return "in_progress";
    }
    await ardTalk(bot, job, "Galahad", HG_GALAHAD, [/item from the realm/i, /lost the holy table napkin/i, /why did you leave/i, /quest to find the holy grail/i, /better be going/i], { gaps: 2 });
    if (!hgHas(HG_NAPKIN) && questNoteFailure(bot, job.data, "napkin", "Holy Grail: Galahad gives no napkin") >= 6)
      return "abort";
    return "in_progress";
  }
  if (!job.data.geared) {
    job.stage = "gear_up";
    if (!hgWearsExcalibur() && !hgHas(HG_EXCALIBUR) && !hgBanked(bot, HG_EXCALIBUR)) {
      job.stage = "buy_excalibur";
      if (invCountById(995) < 500)
        return await ensureQuestLoadout(bot, { required: [{ id: 995, qty: 500 + HG_COINS }], keepIds: HG_KEEP }) === "missing_items" ? "abort_missing_items" : "in_progress";
      if (await questGoTo(bot, "east", HG_LADY, 6, "the Lady of the Lake"))
        await ardTalk(bot, job, "The Lady of the Lake", HG_LADY, [/seek the sword excalibur/i]);
      return "in_progress";
    }
    if (!await questGoTo(bot, "east", HG_BANK, 4, "Draynor bank"))
      return "in_progress";
    const held = invCountById(HG_WHISTLE);
    const required = [{ id: HG_NAPKIN, qty: 1 }, { id: 995, qty: HG_COINS }];
    if (held > 0 || hgBanked(bot, HG_WHISTLE))
      required.push({ id: HG_WHISTLE, qty: Math.min(whistles, held + (bot.cachedBankOnly.get(HG_WHISTLE) ?? 0)) });
    const prep = await questPrepCombatAtBank(bot, { required, bankTile: HG_BANK, forceEquipIds: [HG_EXCALIBUR], skipSlots: ["weapon"], keepIds: HG_KEEP, optionalFood: 20, minFood: fight ? 8 : 0, label: "Holy Grail" });
    if (prep === "in_progress")
      return "in_progress";
    if (fight && bot.foodInPack() < 8)
      return "abort_not_ready";
    if (prep === "missing_items")
      return "abort_missing_items";
    job.data.geared = true;
    return "in_progress";
  }
  job.stage = "fetch_whistles";
  if (!hgHas(HG_NAPKIN)) { // whistledoor drops whistles only for a napkin in the pack, not in the bank
    job.data.geared = false;
    return "in_progress";
  }
  if ((localTile()?.level ?? 0) !== 2 || !isWithinTile(HG_WHISTLE_STAND, 2)) {
    await questGoTo(bot, "east", HG_WHISTLE_STAND, 1, "Draynor Manor, top floor");
    return "in_progress";
  }
  const drop = () => GroundItems.query().where((g) => g.id === HG_WHISTLE).within(8).nearest();
  if (!drop()) {
    const door = Locs.query().where((l) => l.id === 22).within(8).nearest();
    bot.status = "Holy Grail: opening the haunted door";
    if (door)
      await interactAny(door, ["Open"]);
    await Execution.delayUntil(() => !!drop(), 3000);
  }
  if (drop()) {
    if (invFree() === 0)
      await interactAny(bot.heldFood(), ["Eat"]);
    const before = invCountById(HG_WHISTLE);
    await interactAny(drop(), ["Take"]);
    await Execution.delayUntil(() => invCountById(HG_WHISTLE) > before, 5000);
  }
  return "in_progress";
}

async function hgBlightedRealm(bot, job) {
  const here = localTile();
  if (hgBeforeTitan(here)) {
    job.stage = "fight_titan";
    if (!hgWearsExcalibur()) {
      if (hgHas(HG_EXCALIBUR))
        await interactAny(findQuestItem(HG_EXCALIBUR), ["Wield", "Wear"]);
      else if (await hgBlow(bot, job))
        job.data.geared = false;
      await Execution.delayTicks(2);
      return;
    }
    if (!bot.heldFood() && Skills.hpFraction() < 0.45 && !ChatDialog.isOpen()) {
      bot.log("Holy Grail: out of food against the titan - going back for more");
      if (await hgBlow(bot, job))
        job.data.geared = false;
      return;
    }
    if (!isWithinTile(HG_TITAN_STAND, 3) && !await hgWalk(bot, HG_TITAN_STAND, 2, "the Black Knight Titan"))
      return;
    await questFightAndLoot(bot, { npcNames: ["Black Knight Titan"], anchorTile: HG_TITAN_STAND, radius: 8, minFoodHp: 0.6, retreatHp: 0, needs: "nothing", label: "Black Knight Titan" });
    return;
  }
  await questProtect(null);
  if (ChatDialog.isOpen()) {
    await advanceQuestDialog(bot, [], { label: "castle" });
    return;
  }
  if ((here.level ?? 0) > 0) {
    job.stage = "ask_fisher_king";
    if (!isWithinTile(HG_KING, 2) && !Npcs.query().name("The Fisher King").within(4).nearest()) {
      await hgWalk(bot, HG_KING, 1, "the Fisher King");
      return;
    }
    const res = await ardTalk(bot, job, "The Fisher King", null, [/don't look too well/i], { label: "The Fisher King" });
    if (ardSaid(res, /see if i can find him/i))
      questSetProgress(job, 8);
    return;
  }
  // The castle has no open door; only the bell gets us in.
  if (job.data.inCastle ?? (isWithinTile(HG_CASTLE, 12) && Reachability.canReach(HG_CASTLE))) {
    job.stage = "climb_castle";
    if (!await hgWalk(bot, HG_STAIRS, 2, "the castle stairs")) {
      if (questNoteFailure(bot, job.data, "castle stairs") % 4 === 0)
        job.data.inCastle = false;
    } else
      await climbTransition(bot, { locNames: ["Staircase"], direction: "up", anchorTile: null, targetCheck: (t) => (t?.level ?? 0) === 1, radius: 5, label: "castle stairs" });
    return;
  }
  if (!hgHas(HG_BELL)) {
    job.stage = "get_bell";
    const bell = () => GroundItems.query().where((g) => g.id === HG_BELL).within(20).nearest();
    if (!bell() && !job.data.bellDropped) {
      if (await hgWalk(bot, HG_FISHERMAN, 3, "the fisherman")) {
        const res = await ardTalk(bot, job, "Fisherman", null, [/get into the castle/i]);
        job.data.bellDropped = ardSaid(res, /always bells there/i);
      }
      return;
    }
    if (!await hgWalk(bot, HG_BELL_TILE, 2, "the bell"))
      return;
    if (!bell()) {
      job.data.bellDropped = false;
      return;
    }
    if (invFree() === 0)
      await interactAny(bot.heldFood(), ["Eat"]);
    await interactAny(bell(), ["Take"]);
    await Execution.delayUntil(() => hgHas(HG_BELL), 5000);
    return;
  }
  job.stage = "ring_bell";
  if (!await hgWalk(bot, HG_RING, 1, "the castle wall")) {
    if (questNoteFailure(bot, job.data, "castle wall") >= 3)
      job.data.inCastle = true; // no way there: we are inside already
    return;
  }
  if (!Npcs.query().name("Grail Maiden").within(4).nearest()) {
    bot.status = "Holy Grail: waiting for a maiden to come near";
    await Execution.delayTicks(2);
    return;
  }
  bot.status = "Holy Grail: ringing the bell";
  await findQuestItem(HG_BELL)?.interact("Ring");
  if (!await Execution.delayUntil(() => ChatDialog.isOpen(), 4000))
    return;
  const res = await advanceQuestDialog(bot, [], { label: "bell" });
  await Execution.delayTicks(2);
  if (ChatDialog.isOpen())
    await advanceQuestDialog(bot, [], { label: "bell" });
  if (isWithinTile(HG_CASTLE, 0) || /inside the castle/i.test(res.texts.join(" ")))
    job.data.inCastle = true;
}

async function hgPercival(bot, job) {
  job.stage = "free_percival";
  if (!isWithinTile(HG_SACKS, 5)) {
    await questGoTo(bot, "east", HG_SACKS, 1, "Goblin Village sacks");
    return;
  }
  const matchers = [/your father wishes to speak/i, /make you a king/i];
  let res;
  if (Npcs.query().name("Sir Percival").within(6).nearest()) {
    res = await ardTalk(bot, job, "Sir Percival", null, matchers);
  } else {
    const sacks = Locs.query().where((l) => l.id === 23).within(8).nearest();
    if (!sacks || !await interactAny(sacks, ["Open"]))
      return;
    await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
    res = await advanceQuestDialog(bot, matchers, { label: "Sacks" });
    job.journalDirty = true;
  }
  if (ardSaid(res, /i will see you there/i))
    questSetProgress(job, 9);
}

async function hgTakeGrail(bot, job) {
  job.stage = "take_grail";
  // The table stands on top of the east tower: spiral stairs, then a ladder.
  const level = localTile()?.level ?? 0;
  if (level < 2) {
    if (await hgWalk(bot, new Tile(2650, 4683, level), 3, "the Grail tower"))
      await climbTransition(bot, { locNames: [level === 0 ? "Staircase" : "Ladder"], direction: "up", anchorTile: null, targetCheck: (t) => (t?.level ?? 0) > level, radius: 3, label: "Grail tower" });
    return;
  }
  if (!await hgWalk(bot, HG_GRAIL_STAND, 0, "the Grail"))
    return;
  if (invFree() === 0)
    await interactAny(bot.heldFood() ?? findQuestItem(HG_NAPKIN), ["Eat", "Drop"]);
  const grail = GroundItems.query().where((g) => g.id === HG_GRAIL).within(4).nearest();
  if (!grail) {
    await Execution.delayTicks(3);
    return;
  }
  await interactAny(grail, ["Take"]);
  await Execution.delayUntil(() => hgHas(HG_GRAIL) || ChatDialog.isOpen(), 6000);
  if (ChatDialog.isOpen())
    await advanceQuestDialog(bot, [], { label: "Grail" });
}

export const HOLY_GRAIL_QUEST = {
  aioId: "holygrail",
  name: "Holy Grail",
  allowCrossWwm: true,
  side: "both",
  isCommitted: (t) => hgInRealm(t),

  async step(bot, job) {
    if (await sustainQuestHp(bot, 0.6))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("holygrail");
    if (isQuestComplete(status))
      return "complete";
    const here = localTile();
    if (status === "not_started") {
      job.stage = "start_arthur";
      if (await questGoTo(bot, "west", HG_ARTHUR, 6, "King Arthur")) {
        const res = await ardTalk(bot, job, "King Arthur", HG_ARTHUR, [/tell me of this quest/i, /i'd enjoy trying/i]);
        if (ardSaid(res, /speak to merlin/i))
          questSetProgress(job, 2);
      }
      return "in_progress";
    }
    if (!job.journalText && !job.data.progress && (job.journalTimeouts ?? 0) < 3) {
      job.stage = "read_journal";
      job.journalDirty = true;
      await Execution.delayTicks(2);
      return "in_progress";
    }
    const p = questProgress(job, HG_STAGES, hgHas(HG_GRAIL) ? 9 : 2);

    if (hgInRealm(here)) {
      if (p >= 9 && hgInRenewed(here) && !hgHas(HG_GRAIL))
        await hgTakeGrail(bot, job);
      else if (p < 8 && hgInBlighted(here))
        await hgBlightedRealm(bot, job);
      else {
        job.stage = "leave_realm";
        if (!hgHas(HG_WHISTLE)) {
          bot.log("Holy Grail: no whistle left in the realm of the Fisher King");
          return "abort";
        }
        await hgBlow(bot, job);
      }
      return "in_progress";
    }
    if (isEntranaTile(here) && p !== 3) {
      job.stage = "leave_entrana";
      await bot.leaveEntranaIfNeeded(HG_BANK);
      return "in_progress";
    }

    if (p === 2) {
      job.stage = "ask_merlin";
      if ((here?.level ?? 0) !== 1 || !isWithinTile(HG_MERLIN, 3)) {
        await questGoTo(bot, "west", HG_MERLIN, 1, "Merlin's workshop");
        return "in_progress";
      }
      if (!Npcs.query().name("Merlin").within(8).nearest()) {
        const door = Locs.query().where((l) => l.id === 24 || /^door$/i.test(String(l.name))).withinOf(new Tile(2764, 3503, 1), 1).nearest();
        if (door)
          await interactAny(door, ["Open", "Close"]); // opening it brings him in
        await Execution.delayTicks(3);
        return "in_progress";
      }
      const res = await ardTalk(bot, job, "Merlin", null, [/thank you for the advice/i]);
      if (ardSaid(res, /holy island/i))
        questSetProgress(job, 3);
      return "in_progress";
    }
    if (p === 3)
      return await hgEntrana(bot, job);
    if (p < 8) {
      const prep = await hgPrepare(bot, job, 2, true);
      if (prep !== "ready")
        return prep;
      await hgEnterRealm(bot, job);
      return "in_progress";
    }
    if (p === 8) {
      if (invCountById(HG_WHISTLE) < 2) {
        const prep = await hgPrepare(bot, job, 2);
        if (prep !== "ready")
          return prep;
      }
      await hgPercival(bot, job);
      return "in_progress";
    }
    if (hgHas(HG_GRAIL)) {
      job.stage = "deliver_grail";
      if (await questGoTo(bot, "west", HG_ARTHUR, 6, "King Arthur"))
        await ardTalk(bot, job, "King Arthur", HG_ARTHUR, []);
      return "in_progress";
    }
    if (hgBanked(bot, HG_GRAIL)) {
      job.stage = "fetch_grail";
      await ensureQuestLoadout(bot, { required: [{ id: HG_GRAIL, qty: 1 }], keepIds: HG_KEEP });
      return "in_progress";
    }
    if (!hgHas(HG_WHISTLE)) {
      const prep = await hgPrepare(bot, job, 1);
      if (prep !== "ready")
        return prep;
    }
    await hgEnterRealm(bot, job);
    return "in_progress";
  }
};
