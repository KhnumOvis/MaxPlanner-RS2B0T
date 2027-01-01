// src/quests/legends.js: Legends Quest — 4 QP, the Legends' Guild and four lots of 7,650 xp from Radimus Erkle.
// The order of the work, from the 289 server scripts (see legendsCommon.js for the list):
//   0  Radimus Erkle in the guild (the gate guard lets us in) gives the notes; the cupboard by him a machete.
//   1  The Kharazi Jungle mapped in its three thirds (papyrus, charcoal, Crafting 50) -> 2.
//   2  The forester north of the band copies the map for the bull roarer -> 3. 3 The roarer brings Gujuo -> 5 (rescue).
//   5  The mossy rocks in the north-west jungle (Agility 50) -> 6 and the cave. 6 Ungadulu through the flames -> 7.
//   7  Gujuo on pure water -> 8 and the sketch. 8 A golden bowl (two gold bars, Smithing 50), blessed by Gujuo (Prayer
//      42), filled from the jungle pool through a hollow reed -> 10.
//   10 The Book of Binding from the gem room below the trials, then the book at Ungadulu calls Nezikchened -> 11, killed
//      -> 12. 12 Three Yommi seeds from Ungadulu, put in the sacred water -> 13. 13 The pool found fouled -> 14.
//   14 Gujuo on the source -> 15. 15 A bravery potion (snake weed, ardrigal, a vial of water), the trials again, the magic
//      gate (Charge Water Orb), the winch -> 16. 16 Three guardians for the heart crystal -> 17 -> glowing -> recess 18.
//   18 The boulder at the source calls Echned Zekin -> 19, his black dagger -> 20. The dagger to Ungadulu for the Holy
//      Force, down again, the spell on the spirit, Nezikchened the second time -> 22. Sacred water from the spring -> 25.
//   25 The seeds in fertile soil, watered, felled, trimmed and carved with a rune axe; the pole lifted -> 30.
//   30 The pole on an evil totem calls Nezikchened the third time -> 32 -> 35; the pole on it again -> 40, and Gujuo
//      brings the gilded totem -> 45. 45 Totem and finished map to Radimus -> 50; four training sessions in the main hall
//      -> 70, and the quest completes.
// Kharazi has no bank: every leg is packed at the Shilo Village bank (open since Shilo Village), with what Obli's store
// there sells bought on the spot. A leg that finds itself short below ground climbs out for it; nothing aborts while
// below ground or in the jungle.
import { Bank, ChatDialog, Equipment, Execution, Game, Npcs, Shop, Skills } from "@rs2b0t/api";
import { interactAny, invCoins, invCountById, invFree, isWithinTile, localTile, safeShopBuy, waitForShopStock } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { ensureQuestLoadout, findQuestItem, questClearFailure, questCloseWindow, questMainModal, questNoteFailure, questPrepCombatAtBank, questProgress, questSetProgress, questTravel } from "./helpers.js";
import {
  LEG_AT, LEG_AXES, LEG_BLESSED_BOWLS, LEG_BOWLS, LEG_GEMS, LEG_GUARDIANS, LEG_ID, LEG_KEEP, LEG_LOC, LEG_NAME, LEG_NPC, LEG_ORB_CAST, LEG_PICKAXES,
  LEG_PRAYER_POTS, LEG_S, legBanked, legCombine, legDrinkPrayer, legEat, legFight, legFindLoc, legFindNpc, legFlat, legFood,
  legHas, legInJungle, legOwned, legPocket, legPrayerDoses, legPrayerOff, legRoom, legRung, legTalk, legTile, legUseLoc, legWalk, legWorn, legZone
} from "./legendsCommon.js";
import {
  legAtUngadulu, legCaveMove, legChargeHeart, legClimbOut, legEnterOctagram, legFillRecess, legFireDemon, legGemRoom,
  legHeartCrystal, legInOcto, legLeaveOctagram, legPickaxe, legSourceDemon, legSourceWater, legTakeDagger, legUngaduluThroughFlames
} from "./legendsCaves.js";
import {
  LEG_GUJUO_GIFT, LEG_GUJUO_RESCUE, LEG_GUJUO_SOURCE, LEG_GUJUO_WATER, legBlessAnswers, legBraveryPotion, legChopBand,
  legEnterCave, legForester, legGrowTotem, legGujuo, legHasMap, legHasMachete, legMakeBowl, legMapJungle, legReplaceTotem, legUsePool
} from "./legendsJungle.js";

const LEG_AIO = "legends";
const LEG_BANK = LEG_AT.shiloBank;

// ---- The journal (legends_journal.rs2): newest line first; every entry stays in it once written. 35 and 40 read the
// same, and 45 shows the gift only while it is owned, so held items settle those ----
const LEG_JOURNAL = [
  [75, /quest complete!/],
  [70, /radimus has given me four training sessions/], [65, /radimus has given me three training sessions/],
  [60, /radimus has given me two training sessions/], [55, /radimus has given me one training session/],
  [50, /radimus asked me to join him inside the legends guild/],
  [45, /i replaced the evil totem with the good one i made/],
  [35, /fought nezikchened and finally defeated him|fought them all and eventually defeated nezikchened/],
  [32, /i have to defeat the demon nezikchened/],
  [30, /i've got a yommi tree totem pole/],
  [25, /i can now try to grow a yommi tree/],
  [22, /i need to collect some sacred water in order to grow|echnid zeikin gave me a dagger|tricked by the demon into killing viyeldi/],
  [20, /the spirit gave me a dagger and said i have to kill viyeldi/],
  [19, /a strange spirit seems to be guarding the sacred water/],
  [18, /glowing dragon heart stone from chunks/],
  [17, /i fixed chunks of crystal into dragon heart shape/],
  [16, /i'm able to access the viyeldi caves/],
  [15, /viyeldi caves might be the source|need to make the bravery potion|find the viyeldi caves and the source/],
  [14, /need to get some more sacred water in order for the yommi tree/],
  [13, /i have some germinated yommi tree seeds/],
  [12, /i used the book of binding to force the demon/],
  [11, /i need to release ungadulu so that i can get some yommi/],
  [10, /ungadulu mentioned that it may help me to get closer/],
  [8, /gujuo mentioned a blessed vessel|now i need some sacred water|now it needs to be blessed/],
  [7, /acting weird and talking a lot of nonsense/],
  [6, /i need to get some yommi tree seeds from ungadulu/],
  [5, /i agreed to help gujuo by releasing a shaman/],
  [3, /which may attract a native/],
  [2, /i have mapped the kharazi jungle for radimus/],
  [1, /asked me to map the kharazi jungle/]
];

function legStage(bot, job, status) {
  if (status === "not_started")
    return 0;
  let p = questProgress(job, LEG_JOURNAL, 1);
  // A pole in the pack at 35 or 40 means the swap is still to do (35); the gift in the pack is 45.
  if (p === 35 && !legHas(LEG_ID.TOTEM) && job.data.progress >= LEG_S.REPLACED)
    p = LEG_S.REPLACED;
  if (p >= LEG_S.FINAL_DEAD && p < LEG_S.GIFT && legHas(LEG_ID.GIFT))
    p = LEG_S.GIFT;
  if (p < LEG_S.RETURNED && /i've placed? (some crystal chunks|a crystal chunk)/.test(legFlat(job.journalText)))
    job.data.placedCount = /i've placed? some crystal chunks/.test(legFlat(job.journalText)) ? 2 : 1;
  return p;
}

// ---- Obli's store in Shilo Village: what the quest uses up and the island sells ----
const LEG_OBLI = { npc: "Obli", tile: LEG_AT.obli };
const LEG_OBLI_STOCK = {
  [LEG_ID.PAPYRUS]: ["Papyrus", 25], [LEG_ID.CHARCOAL]: ["Charcoal", 90], [LEG_ID.VIAL_WATER]: ["Vial of water", 10],
  [LEG_ID.MACHETE]: ["Machete", 60], [LEG_ID.ROPE]: ["Rope", 40], [LEG_ID.HAMMER]: ["Hammer", 20], [LEG_ID.CHISEL]: ["Chisel", 20],
  1265: ["Bronze pickaxe", 10], 1349: ["Iron axe", 80]
};

async function legBuy(bot, job, wants) {
  const short = wants.filter(([id, qty]) => invCountById(id) < qty);
  if (short.length === 0)
    return true;
  const cost = short.reduce((s, [id, qty]) => s + qty * (LEG_OBLI_STOCK[id]?.[1] ?? 50), 50);
  if (invCoins() < cost) {
    job.stage = "coins_for_obli";
    const res = await ensureQuestLoadout(bot, { required: [{ id: LEG_ID.COINS, qty: cost }], bankTile: LEG_BANK, keepIds: LEG_KEEP });
    return res === "missing_items" ? "coins" : false;
  }
  if (!await legRoom(bot, short.length))
    return false;
  if (!isWithinTile(LEG_OBLI.tile, 5)) {
    job.stage = "to_obli";
    await questTravel(bot, LEG_OBLI.tile, 4, "Obli's store", 60);
    return false;
  }
  job.stage = "obli";
  if (!await bot.openShopVendor({ npc: LEG_OBLI.npc, tile: LEG_OBLI.tile })) {
    questNoteFailure(bot, job.data, "obli");
    return false;
  }
  await waitForShopStock();
  for (const [id, qty] of short)
    await safeShopBuy(LEG_OBLI_STOCK[id][0], qty - invCountById(id), [id]);
  await Shop.close();
  const ok = short.every(([id, qty]) => invCountById(id) >= qty);
  if (!ok && questNoteFailure(bot, job.data, "obli_stock") >= 4)
    return "coins";
  if (ok)
    questClearFailure(job.data, "obli_stock");
  return ok;
}

// ---- The kit for the next leg, by stage. Each entry: { id, qty, anyOf?, obli? (buyable at Obli's), gems? } ----
function legBowlOwned(bot) {
  return LEG_BOWLS.some((id) => legOwned(bot, id) > 0);
}

// Stages that call Gujuo with the bull roarer, and whether the roarer has to come from the forester again.
function legRoarerStage(bot, job, stage) {
  return [LEG_S.ROARER, 4, LEG_S.SPOKE, LEG_S.POOL_DRY, LEG_S.REPLACED].includes(stage)
    || (stage === LEG_S.ASKED_WATER && !LEG_BLESSED_BOWLS.some((id) => legOwned(bot, id) > 0))
    || (stage === LEG_S.GIFT && legOwned(bot, LEG_ID.GIFT) === 0)
    || (stage === LEG_S.FINAL_DEAD && legOwned(bot, LEG_ID.TOTEM) === 0 && !job.data.gujuoSaid35);
}

const legRoarerGone = (bot, job, stage) => legRoarerStage(bot, job, stage) && legOwned(bot, LEG_ID.ROARER) === 0;

// The finished map is wanted for the forester (2, or a lost roarer) and for Radimus at the end.
function legNeedDoneMap(bot, job, stage) {
  return stage === LEG_S.MAPPED || legRoarerGone(bot, job, stage) || (stage >= LEG_S.FINAL_DEAD && stage <= LEG_S.GIFT);
}

// Growing a (new) Yommi tree: from 25, or later with the pole lost.
const legGrowing = (bot, stage) => stage >= LEG_S.SACRED && stage < LEG_S.REPLACED && legOwned(bot, LEG_ID.TOTEM) === 0;

function legAxeReq(bot) {
  const usable = LEG_AXES.filter((id) => Skills.level("woodcutting") >= ({ 1359: 41, 1357: 31, 1355: 21, 1361: 11, 1353: 6 }[id] ?? 1));
  const best = usable.find((id) => legOwned(bot, id) > 0) ?? 1349;
  return { id: best, qty: 1, anyOf: [best], obli: best === 1349 };
}

// The bravery potion in the making; a pack for food half way through keeps it.
const LEG_HERB_PARTS = [LEG_ID.SNAKE_WEED, LEG_ID.ARDRIGAL, LEG_ID.VIAL_WATER, LEG_ID.SNAKE_MIX, LEG_ID.ARDRIGAL_MIX];

function legKit(bot, job, stage) {
  const k = [];
  const add = (id, qty = 1, extra = {}) => k.push({ id, qty, ...extra });
  const descents = (stage >= LEG_S.TALKED_POOL && stage < LEG_S.WATER_DEAD);
  add(LEG_ID.COINS, 650);
  const doneMap = legOwned(bot, LEG_ID.MAP_DONE) > 0;
  if ((stage >= LEG_S.STARTED && stage < LEG_S.GIFT) || (stage === LEG_S.GIFT && (!doneMap || legOwned(bot, LEG_ID.GIFT) === 0))) {
    add(doneMap ? LEG_ID.MAP_DONE : LEG_ID.MAP, 1, { anyOf: [LEG_ID.MAP_DONE, LEG_ID.MAP] });
    k.push(legAxeReq(bot));
    add(LEG_ID.MACHETE, 1, { obli: true });
  }
  if (stage === LEG_S.STARTED || (legNeedDoneMap(bot, job, stage) && !doneMap)) {
    add(LEG_ID.PAPYRUS, 5, { obli: true });
    add(LEG_ID.CHARCOAL, 5, { obli: true });
  }
  // 10 to 13 and 30 on end in the jungle at a stage that calls Gujuo, with no bank on the way.
  if ((legRoarerStage(bot, job, stage) || (stage >= LEG_S.FILLED && stage < LEG_S.POOL_DRY) || (stage >= LEG_S.TOTEM && stage < LEG_S.GIFT)) && legOwned(bot, LEG_ID.ROARER) > 0)
    add(LEG_ID.ROARER);
  if ((stage >= LEG_S.ASKED_WATER && stage < LEG_S.SACRED) || legGrowing(bot, stage)) {
    if (!legBowlOwned(bot)) {
      add(LEG_ID.GOLD_BAR, 2);
      add(LEG_ID.HAMMER, 1, { obli: true });
    } else {
      const bowl = [LEG_ID.BOWL_HOLY, LEG_ID.BOWL_BLESSED, LEG_ID.BOWL_BLESSED_WATER, LEG_ID.BOWL, LEG_ID.BOWL_PURE, LEG_ID.BOWL_WATER].find((id) => legOwned(bot, id) > 0);
      add(bowl, 1, { anyOf: LEG_BOWLS });
    }
  }
  // Gujuo's trance fails more often than not and takes 5 prayer each time, below the 42 the next try asks: a dose per
  // failure keeps him at it, without one every miss is a trip to the East Ardougne altar. Only taken when there are any.
  if (stage === LEG_S.ASKED_WATER && !LEG_BLESSED_BOWLS.some((id) => legOwned(bot, id) > 0)) {
    const pots = LEG_PRAYER_POTS.reduce((s, id) => s + legOwned(bot, id), 0);
    const best = [...LEG_PRAYER_POTS].sort((x, y) => legOwned(bot, y) - legOwned(bot, x))[0];
    if (pots > 0)
      add(best, Math.min(2, legOwned(bot, best)), { anyOf: LEG_PRAYER_POTS });
  }
  // The trials for the book: the lockpick, a pickaxe, the wall runes (until the wall is open) and the seven gems.
  const bookLeg = (stage === LEG_S.FILLED || stage === LEG_S.SUMMONED_FIRE) && legOwned(bot, LEG_ID.BOOK) === 0;
  if (bookLeg || descents) {
    add(LEG_ID.LOCKPICK);
    add(LEG_PICKAXES.find((id) => legOwned(bot, id) > 0) ?? 1265, 1, { anyOf: LEG_PICKAXES, obli: !LEG_PICKAXES.some((id) => legOwned(bot, id) > 0) });
  }
  if (bookLeg) {
    if (!job.data.wallOpen) {
      add(LEG_ID.SOUL);
      add(LEG_ID.MIND);
      add(LEG_ID.EARTH);
      add(LEG_ID.LAW, 2);
    }
    for (const g of LEG_GEMS)
      add(g.cut, 1, { gem: g });
  }
  if (descents) {
    // Two trips down past the magic gate (to the dagger, and with the Holy Force), one orb and one cast each.
    const casts = legOwned(bot, LEG_ID.HOLY_FORCE) > 0 ? 1 : 2;
    add(LEG_ID.ORB, casts);
    add(LEG_ID.WATER_RUNE, LEG_ORB_CAST.water * casts);
    add(LEG_ID.COSMIC, LEG_ORB_CAST.cosmic * casts);
    add(LEG_ID.ROPE, 1, { obli: true }); // tied once, but a spare costs one slot and saves a trip
    if (stage === LEG_S.TALKED_POOL && legOwned(bot, LEG_ID.BRAVERY) > 0)
      add(LEG_ID.BRAVERY);
    else if (stage === LEG_S.TALKED_POOL && !job.data.brave && !LEG_HERB_PARTS.some((id) => legOwned(bot, id) > 0))
      add(LEG_ID.VIAL_WATER, 1, { obli: true });
  }
  if ((stage >= LEG_S.FIRE_DEAD && stage < LEG_S.SACRED) || legGrowing(bot, stage)) {
    if (legOwned(bot, LEG_ID.SEEDS_GERM) > 0)
      add(LEG_ID.SEEDS_GERM);
    else if (legOwned(bot, LEG_ID.SEEDS) > 0)
      add(LEG_ID.SEEDS);
  }
  if ((stage >= LEG_S.WATER_DEAD && stage < LEG_S.SACRED) || legGrowing(bot, stage))
    add(LEG_ID.RUNE_AXE);
  if (legOwned(bot, LEG_ID.TOTEM) > 0 && stage < LEG_S.REPLACED)
    add(LEG_ID.TOTEM);
  if (legOwned(bot, LEG_ID.BOOK) > 0 && stage < LEG_S.FIRE_DEAD)
    add(LEG_ID.BOOK);
  for (const id of [LEG_ID.DAGGER, LEG_ID.HOLY_FORCE, LEG_ID.HEART, LEG_ID.HEART_GLOW, LEG_ID.CHUNK, LEG_ID.HUNK, LEG_ID.LUMP, LEG_ID.GIFT, ...(stage === LEG_S.TALKED_POOL ? LEG_HERB_PARTS : [])]) {
    if (legOwned(bot, id) > 0)
      add(id);
  }
  return k;
}

// Fights ahead in this leg: food, prayer potions and armour.
function legFightLeg(bot, stage) {
  return ((stage === LEG_S.FILLED || stage === LEG_S.SUMMONED_FIRE) && legOwned(bot, LEG_ID.BOOK) > 0)
    || (stage >= LEG_S.TALKED_POOL && stage < LEG_S.WATER_DEAD) || (stage >= LEG_S.TOTEM && stage < LEG_S.FINAL_DEAD);
}

// Coins are for fares on the way, so away from the bank a few are enough.
const LEG_PACK_TOOLS = [LEG_ID.RUNE_AXE, LEG_ID.MACHETE, ...LEG_PICKAXES];
const legReqQty = (r) => (r.id === LEG_ID.COINS && !isWithinTile(LEG_BANK, 6) ? 40 : r.qty);
const legReqHeld = (r) => (r.anyOf ?? [r.id]).reduce((s, id) => s + invCountById(id) + (legWorn(id) ? 1 : 0), 0) >= legReqQty(r);

async function legUnequipTools() {
  let moved = false;
  for (const id of LEG_PACK_TOOLS) {
    if (!legWorn(id))
      continue;
    if (invFree() === 0)
      return "full";
    const name = Equipment.items().find((i) => !!i && i.id === id)?.name;
    if (name) {
      await Equipment.unequip(name);
      moved = true;
    }
  }
  return moved ? "moved" : "clear";
}

// The leg's kit in the pack, or one step towards it (bank, Obli's, the gem rocks). "ready", "in_progress", or an abort.
async function legPack(bot, job, stage) {
  const kit = legKit(bot, job, stage);
  const fight = legFightLeg(bot, stage);
  const minFood = fight ? 8 : 0;
  const food = fight ? 16 : 4;
  const short = kit.filter((r) => !legReqHeld(r));
  const wantPots = fight && legPrayerDoses() === 0 && LEG_PRAYER_POTS.some((id) => legBanked(bot, id) > 0);
  const packed = job.data.packedFor === stage && job.data.packedAt > Date.now() - 20 * 60000;
  if (short.length === 0 && legFood() >= minFood && !wantPots && (packed || !fight)) {
    const tools = await legUnequipTools();
    if (tools === "clear")
      return "ready";
    if (tools === "moved")
      return "in_progress";
  }
  // Bought on the island: whatever is short and owned nowhere.
  const buy = short.filter((r) => r.obli && (r.anyOf ?? [r.id]).every((id) => legOwned(bot, id) === 0)).map((r) => [r.id, r.qty]);
  if (buy.length > 0) {
    const res = await legBuy(bot, job, buy);
    if (res === "coins") {
      bot.log(`${LEG_NAME}: not enough coins for Obli's store`);
      return "abort_missing_items";
    }
    return "in_progress";
  }
  // The seven gems: cut ones from the bank, else uncut ones and a chisel, else mined at the rocks north of Shilo.
  const gems = short.filter((r) => r.gem && legOwned(bot, r.id) === 0);
  if (gems.length > 0)
    return await legGems(bot, job, gems.map((r) => r.gem));
  const missing = short.filter((r) => !r.gem && (r.anyOf ?? [r.id]).reduce((s, id) => s + legOwned(bot, id), 0) < r.qty);
  if (missing.length > 0 && bot.hasAuditedBankOnce) {
    bot.log(`${LEG_NAME}: the bank lacks ${missing.map((r) => `${r.qty} x ${r.id}`).join(", ")} for the next leg`);
    return "abort_missing_items";
  }
  if (!isWithinTile(LEG_BANK, 6)) {
    if (job.stage !== "to_shilo_bank")
      bot.log(`${LEG_NAME}: back to the bank, short of ${short.map((r) => `${r.qty} x ${r.id}`).join(", ") || "food or potions"}`);
    job.stage = "to_shilo_bank";
    await questTravel(bot, LEG_BANK, 3, "the Shilo Village bank", 60);
    return "in_progress";
  }
  job.stage = `pack_${stage}`;
  const required = kit.map(({ id, qty, anyOf }) => ({ id, qty, ...(anyOf ? { anyOf } : {}) }));
  // What earlier legs left over goes into the bank: with all of it in the pack a fight leg has no room for its food.
  const keepIds = [...new Set(required.flatMap((q) => [q.id, ...(q.anyOf ?? [])]))];
  if (fight) {
    const pots = LEG_PRAYER_POTS.filter((id) => legBanked(bot, id) > 0 || legHas(id));
    const potCount = Math.min(3, pots.reduce((s, id) => s + legBanked(bot, id) + invCountById(id), 0));
    const res = await questPrepCombatAtBank(bot, { bankTile: LEG_BANK, required: [...required, ...(potCount ? [{ id: pots.at(-1), qty: potCount, anyOf: pots }] : [])],
      optionalFood: food, minFood, keepIds, label: `${LEG_NAME} leg ${stage}` });
    if (res === "missing_items" && kit.every(legReqHeld)) {
      Object.assign(job.data, { packedFor: stage, packedAt: Date.now() }); // only the potions were short
      return "in_progress";
    }
    if (res !== "ready")
      return res === "in_progress" ? "in_progress" : `abort_${res}`;
  } else {
    const res = await ensureQuestLoadout(bot, { required, optionalFood: food, bankTile: LEG_BANK, keepIds });
    if (res === "missing_items")
      return "abort_missing_items";
    if (res !== "ready")
      return "in_progress";
  }
  // The rune axe, machete and pickaxes are used from the pack, not from a hand.
  await legUnequipTools();
  Object.assign(job.data, { packedFor: stage, packedAt: Date.now() });
  return "in_progress";
}

async function legGems(bot, job, gems) {
  const cutNow = gems.find((g) => legHas(g.uncut) && Skills.effective("crafting") >= g.lvl);
  if (cutNow && legHas(LEG_ID.CHISEL)) {
    job.stage = `cut_${cutNow.name.replace(/\W+/g, "_")}`;
    await findQuestItem(LEG_ID.CHISEL).useOn(findQuestItem(cutNow.uncut));
    await Execution.delayUntil(() => legHas(cutNow.cut) || ChatDialog.isOpen(), 4000);
    if (ChatDialog.isOpen() && ChatDialog.isMakeMenu())
      await ChatDialog.makeOne();
    else if (ChatDialog.isOpen())
      await legTalk(bot, job, [], { label: "gem cutting" });
    await Execution.delayUntil(() => legHas(cutNow.cut), 4000);
    return "in_progress";
  }
  const waitCraft = gems.find((g) => legHas(g.uncut) && Skills.effective("crafting") < g.lvl && Skills.level("crafting") >= g.lvl);
  if (waitCraft) {
    job.stage = `wait_crafting_${Skills.effective("crafting")}`;
    await Execution.delayTicks(10);
    return "in_progress";
  }
  const banked = gems.filter((g) => legBanked(bot, g.cut) > 0 || legBanked(bot, g.uncut) > 0);
  if (banked.length > 0 || (!legHas(LEG_ID.CHISEL) && legBanked(bot, LEG_ID.CHISEL) > 0) || (!legPickaxe() && LEG_PICKAXES.some((id) => legBanked(bot, id) > 0))) {
    if (!isWithinTile(LEG_BANK, 6)) {
      await questTravel(bot, LEG_BANK, 3, "the Shilo Village bank", 60);
      return "in_progress";
    }
    const pick = LEG_PICKAXES.find((id) => legOwned(bot, id) > 0);
    const req = [
      ...banked.map((g) => ({ id: legBanked(bot, g.cut) > 0 ? g.cut : g.uncut, qty: 1 })),
      ...(legOwned(bot, LEG_ID.CHISEL) > 0 ? [{ id: LEG_ID.CHISEL, qty: 1 }] : []),
      ...(pick ? [{ id: pick, qty: 1, anyOf: LEG_PICKAXES.filter((id) => legOwned(bot, id) > 0) }] : [])
    ];
    await ensureQuestLoadout(bot, { required: req, bankTile: LEG_BANK, keepIds: LEG_KEEP }); // the bank view is refreshed as it closes
    return "in_progress";
  }
  if (!legHas(LEG_ID.CHISEL) || !legPickaxe()) {
    const res = await legBuy(bot, job, [...(legHas(LEG_ID.CHISEL) ? [] : [[LEG_ID.CHISEL, 1]]), ...(legPickaxe() ? [] : [[1265, 1]])]);
    return res === "coins" ? "abort_missing_items" : "in_progress";
  }
  // Mine the gem rocks north of Shilo until every type is in the pack; spares of a type we hold go on the floor.
  const spare = LEG_GEMS.filter((g) => !gems.includes(g)).map((g) => g.uncut);
  if (invFree() === 0 && !await legRoom(bot, 1, spare))
    return "in_progress";
  if (!isWithinTile(LEG_AT.gemRocks, 6)) {
    job.stage = "to_gem_rocks";
    await questTravel(bot, LEG_AT.gemRocks, 4, "the gem rocks north of Shilo", 60);
    return "in_progress";
  }
  const rock = legFindLoc(LEG_LOC.GEM_ROCKS_SHILO, LEG_AT.gemRocks, 6);
  job.stage = `mine_gems_${gems.length}`;
  if (!rock) {
    await Execution.delayTicks(5); // all mined out: they come back
    return "in_progress";
  }
  const before = LEG_GEMS.reduce((s, g) => s + invCountById(g.uncut), 0);
  await interactAny(rock, ["Mine"]);
  await Execution.delayUntil(() => LEG_GEMS.reduce((s, g) => s + invCountById(g.uncut), 0) > before, 15000);
  for (const g of LEG_GEMS.filter((x) => !gems.includes(x))) {
    const extra = findQuestItem(g.uncut);
    if (extra && invFree() < 3) {
      await interactAny(extra, ["Drop"]);
      await Execution.delayTicks(1);
    }
  }
  return "in_progress";
}

// ---- Getting about: the island, the band, the cave mouth ----
// One step to the open ground of Karamja (or wherever we are on the mainland). True once there.
async function legToOpen(bot, job) {
  const zone = legZone();
  if (zone === "mainland")
    return true;
  if (zone === "caves" || zone === "viyeldi") {
    await legClimbOut(bot, job);
    return false;
  }
  const res = await legChopBand(bot, job, false);
  if (typeof res === "string") {
    bot.log(`${LEG_NAME}: cannot cut out of the jungle without ${res}`);
    await Execution.delayTicks(5);
  }
  return false;
}

// One step into the jungle floor. True once there.
async function legToJungle(bot, job) {
  const zone = legZone();
  if (zone === "jungle" && legInJungle(localTile()) && localTile().z <= 2936)
    return true;
  if (zone === "caves" || zone === "viyeldi") {
    await legClimbOut(bot, job);
    return false;
  }
  if (zone === "mainland" && !isWithinTile(LEG_AT.mouth, 3)) {
    job.stage = "to_jungle_mouth";
    await questTravel(bot, LEG_AT.mouth, 0, "the Kharazi Jungle mouth", 60);
    return false;
  }
  const res = await legChopBand(bot, job, true);
  if (typeof res === "string") {
    job.data.needOut = res;
    return false;
  }
  return res === true;
}

// One step to a cave pocket (or "octagram"). "there", "moving" or what blocks it.
async function legToCave(bot, job, pocket) {
  const zone = legZone();
  if (zone === "mainland" || (zone === "jungle" && localTile().z > 2936)) {
    await legToJungle(bot, job);
    return "moving";
  }
  if (zone === "jungle") {
    const res = await legEnterCave(bot, job);
    return res === "done" ? "moving" : res === "outside" ? "moving" : res;
  }
  if (pocket === "octagram")
    return await legEnterOctagram(bot, job, job.data.progress ?? 0);
  if (legInOcto())
    return (await legLeaveOctagram(bot, job)) ? "moving" : "moving";
  return await legCaveMove(bot, job, pocket);
}

// ---- The guild ----
const legInGuild = (t) => !!t && (t.level ?? 0) === 0 && t.x >= 2712 && t.x <= 2747 && t.z >= 3350 && t.z <= 3395;
const legInHall = (t) => !!t && (t.level ?? 0) === 0 && t.x >= 2722 && t.x <= 2733 && t.z >= 3373 && t.z <= 3384;

async function legToGuild(bot, job, stage) {
  if (legInGuild(localTile()))
    return true;
  if (!legToOpenSync())
    return false;
  if (!isWithinTile(LEG_AT.guildGate, 3)) {
    job.stage = "to_legends_guild";
    await questTravel(bot, LEG_AT.guildGate, 2, "the Legends' Guild gate", 60);
    return false;
  }
  job.stage = "guild_gate";
  const gate = legFindLoc(LEG_LOC.GUILD_GATE, legTile(2728, 3349), 2);
  if (!gate)
    return false;
  await interactAny(gate, ["Open"]);
  await Execution.delayUntil(() => legInGuild(localTile()) || ChatDialog.isOpen(), 6000);
  if (ChatDialog.isOpen()) {
    const res = await legTalk(bot, job, [/^what is this place\?/i, /^can i go on the quest\?/i, /^yes, i'd like to talk to grand vizier erkle/i],
      { label: "Legends Guard", stopWhen: () => legInGuild(localTile()) });
    if (/more quests|quest points/.test(res.said))
      bot.log(`${LEG_NAME}: the guard says we are not eligible yet`);
  }
  if (!legInGuild(localTile()) && stage > 0)
    await legWalk(legTile(2728, 3351), 0);
  return legInGuild(localTile());
}

const legToOpenSync = () => legZone() === "mainland";

async function legRadimus(bot, job, matchers, done, label, itemId = null) {
  const radimus = legFindNpc(LEG_NPC.RADIMUS, LEG_AT.study, 4);
  if (!radimus || !isWithinTile(LEG_AT.study, 3)) {
    job.stage = "to_radimus";
    await legWalk(LEG_AT.study, 1);
    return false;
  }
  job.stage = `radimus_${label}`;
  if (itemId !== null)
    await findQuestItem(itemId).useOn(radimus);
  else
    await interactAny(radimus, ["Talk-to"]);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
  await legTalk(bot, job, matchers, { label: "Radimus Erkle", stopWhen: done });
  return done();
}

async function legStartQuest(bot, job) {
  if (!await legToGuild(bot, job, 0))
    return;
  if (!await legRoom(bot, 1))
    return;
  if (await legRadimus(bot, job, [/^yes actually, what's involved\?/i, /^yes, it sounds great!?$/i], () => legHas(LEG_ID.MAP), "start"))
    questSetProgress(job, LEG_S.STARTED);
}

// Radimus' cupboard holds a machete for anyone without one (not while a machete is banked).
async function legCupboard(bot, job) {
  if (!isWithinTile(LEG_AT.cupboard, 1)) {
    await legWalk(LEG_AT.cupboard, 0);
    return;
  }
  const open = legFindLoc(LEG_LOC.CUPBOARD_OPEN, LEG_AT.cupboard, 2);
  if (!open) {
    const shut = legFindLoc(LEG_LOC.CUPBOARD, LEG_AT.cupboard, 2);
    if (shut)
      await interactAny(shut, ["Open"]);
    await Execution.delayTicks(2);
    return;
  }
  job.stage = "cupboard";
  await interactAny(open, ["Search"]);
  await Execution.delayUntil(() => legHas(LEG_ID.MACHETE) || ChatDialog.isOpen(), 5000);
  if (ChatDialog.isOpen())
    await legTalk(bot, job, [], { label: "cupboard" });
}

// A copy of the notes, 30 coins (only while no notes of either kind are owned; it restarts the mapping).
async function legLostNotes(bot, job) {
  if (!await legToGuild(bot, job, 1))
    return;
  if (invCoins() < 30 || !await legRoom(bot, 1))
    return;
  await legRadimus(bot, job, [/^terrible, i lost my map/i, /^yes, i'll pay for it/i], () => legHas(LEG_ID.MAP), "notes");
  if (ChatDialog.isOpen())
    await legTalk(bot, job, [], { label: "Radimus Erkle" });
}

async function legHandIn(bot, job) {
  if (!await legToGuild(bot, job, LEG_S.GIFT))
    return;
  if (await legRadimus(bot, job, [], () => !legHas(LEG_ID.GIFT), "hand_in", null))
    questSetProgress(job, LEG_S.RETURNED);
}

// Four sessions of 7,650 xp: setting `legendsReward` (a skill, or a comma list one per session), Prayer by default.
const LEG_TRAIN_SKILLS = ["Attack", "Defence", "Strength", "Hitpoints", "Prayer", "Magic", "Woodcutting", "Crafting", "Smithing", "Herblore", "Agility", "Thieving"];

function legRewardFor(bot, session) {
  const raw = String(bot.settings.str?.("legendsReward", "Prayer") ?? "Prayer").split(",").map((s) => s.trim()).filter(Boolean);
  const pick = raw[Math.min(session, raw.length - 1)] ?? "Prayer";
  return LEG_TRAIN_SKILLS.find((s) => s.toLowerCase() === pick.toLowerCase()) ?? "Prayer";
}

async function legTraining(bot, job, stage) {
  if (!await legToGuild(bot, job, stage))
    return;
  if (!legInHall(localTile())) {
    if (!isWithinTile(LEG_AT.hallDoor, 1)) {
      await legWalk(LEG_AT.hallDoor, 0);
      return;
    }
    const door = legFindLoc(LEG_LOC.GUILD_DOOR, legTile(2728, 3373), 2);
    if (door)
      await interactAny(door, ["Open"]);
    await Execution.delayUntil(() => legInHall(localTile()), 4000);
    if (!legInHall(localTile()))
      await legWalk(legTile(2728, 3375), 0);
    return;
  }
  const radimus = legFindNpc(LEG_NPC.RADIMUS, LEG_AT.hall, 8);
  if (!radimus) {
    await legWalk(LEG_AT.hall, 2);
    return;
  }
  job.stage = `training_${stage}`;
  await interactAny(radimus, ["Talk-to"]);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
  let session = Math.max(0, Math.floor((stage - LEG_S.RETURNED) / 5));
  const skillPick = (o) => o === `* ${legRewardFor(bot, session)} *`;
  const res = await legTalk(bot, job, [/^yes, i'll train now/i, (o) => { if (skillPick(o)) { session++; return true; } return false; }, /go to skill menu/i],
    { label: "Radimus Erkle", repeat: true, maxPages: 80 });
  if (/receive some training/.test(res.said))
    questSetProgress(job, Math.min(LEG_S.TRAIN_4, LEG_S.RETURNED + session * 5));
}

// ---- The step ----
const LEG_SAFE_ANSWERS = [/^no, i think i can find my own way out/i, /^no thanks, i'll wait/i];

async function legDefend(bot, job) {
  if (legZone() === "mainland" || !Game.inCombat())
    return false;
  // Gujuo and the shaman face us to talk, which reads as "after us": only something with an Attack option is a foe.
  const foe = Npcs.query().where((n) => !!n && n.targetsMe() && n.id !== LEG_NPC.NEZIKCHENED && !LEG_NPC.UNGADULU.includes(n.id))
    .action("Attack").within(3).nearest();
  if (!foe)
    return false;
  job.stage = `defend_${String(foe.name ?? foe.id).replace(/\W+/g, "_")}`;
  const res = await legFight(bot, job, [foe.id], { won: () => !foe.valid?.() || !foe.targetsMe(), label: foe.name ?? "attacker", radius: 6,
    potions: LEG_GUARDIANS.some((g) => g.npc === foe.id) }); // wolves and death wings are not worth the demon's potions
  if (res === "retreat")
    job.data.retreat = true;
  return true;
}

// Without the bull roarer nobody comes: out for it, from the bank or the forester.
function legWantRoarer(job, res) {
  if (res === "the bull roarer")
    job.data.needOut = res;
}

async function legLeg(bot, job, stage) {
  const zone = legZone();
  const has = legHas;

  // 0: the guild.
  if (stage === 0) {
    if (zone !== "mainland")
      return void await legToOpen(bot, job);
    await legStartQuest(bot, job);
    return;
  }
  const needDone = legNeedDoneMap(bot, job, stage);
  // Lost notes: a copy from Radimus (only while neither kind is owned anywhere).
  if ((stage < LEG_S.GIFT || needDone) && !legHasMap() && legOwned(bot, LEG_ID.MAP) + legOwned(bot, LEG_ID.MAP_DONE) === 0) {
    if (zone !== "mainland")
      return void await legToOpen(bot, job);
    await legLostNotes(bot, job);
    return;
  }
  if (stage === LEG_S.STARTED && !legHasMachete() && legOwned(bot, LEG_ID.MACHETE) === 0 && legInGuild(localTile())) {
    await legCupboard(bot, job);
    return;
  }
  // Every leg starts on open ground with its kit.
  if (zone === "mainland") {
    const res = await legPack(bot, job, stage);
    if (res !== "ready")
      return res;
  }

  // 1: map (and again whenever the finished one is lost but wanted). 2: the forester. 3-4: Gujuo, the rescue.
  if (stage === LEG_S.STARTED || (needDone && legOwned(bot, LEG_ID.MAP_DONE) === 0)) {
    if (!await legToJungle(bot, job))
      return;
    const res = await legMapJungle(bot, job);
    if (res !== "moving" && res !== "done")
      job.data.needOut = res;
    return;
  }
  if (stage === LEG_S.MAPPED || legRoarerGone(bot, job, stage)) {
    if (!await legToOpen(bot, job))
      return;
    await legForester(bot, job);
    return;
  }
  if (stage === LEG_S.ROARER || stage === 4) {
    if (!await legToJungle(bot, job))
      return;
    const res = await legGujuo(bot, job, LEG_GUJUO_RESCUE, () => (job.data.progress ?? 0) >= LEG_S.RESCUE, "rescue");
    if (res === "talked")
      questSetProgress(job, LEG_S.RESCUE); // the journal says for sure
    legWantRoarer(job, res);
    return;
  }
  // 5-6: into the cave and Ungadulu through the flames.
  if (stage === LEG_S.RESCUE || stage === LEG_S.ENTRANCE || (stage === LEG_S.SPOKE && job.data.redoUngadulu)) {
    const res = await legToCave(bot, job, "shamanCave");
    if (res === "there") {
      await legUngaduluThroughFlames(bot, job);
      job.data.redoUngadulu = false;
    }
    return;
  }
  // 7: Gujuo on pure water (the sketch).
  if (stage === LEG_S.SPOKE) {
    if (!await legToJungle(bot, job))
      return;
    const res = await legGujuo(bot, job, LEG_GUJUO_WATER, () => has(LEG_ID.SKETCH) && !ChatDialog.isOpen(), "water");
    legWantRoarer(job, res);
    if (res === "talked" && !has(LEG_ID.SKETCH))
      job.data.redoUngadulu = questNoteFailure(bot, job.data, "gujuo water") >= 2;
    return;
  }
  // 8: the bowl, its blessing, the water.
  if (stage === LEG_S.ASKED_WATER) {
    if (!LEG_BOWLS.some(has)) {
      if (!await legToOpen(bot, job))
        return;
      const res = await legMakeBowl(bot, job);
      if (res !== "moving" && res !== "done") {
        bot.log(`${LEG_NAME}: the bowl needs ${res}`);
        job.data.packedFor = -1;
      }
      return;
    }
    if (!LEG_BLESSED_BOWLS.some(has)) {
      if (Skills.effective("prayer") < 42 && !LEG_PRAYER_POTS.some(has))
        return await legPray(bot, job);
      if (!await legToJungle(bot, job))
        return;
      if (await legDrinkPrayer(bot, 42))
        return;
      legWantRoarer(job, await legGujuo(bot, job, legBlessAnswers(), () => LEG_BLESSED_BOWLS.some(has), "blessing"));
      return;
    }
    if (!await legToJungle(bot, job))
      return;
    if (has(LEG_ID.BOWL_BLESSED_WATER))
      return void await interactAny(findQuestItem(LEG_ID.BOWL_BLESSED_WATER), ["Empty"]);
    if (await legUsePool(bot, job) === "done")
      questSetProgress(job, LEG_S.FILLED);
    return;
  }
  // 10-11: the book from the gem room, the water, the first demon.
  if (stage === LEG_S.FILLED || stage === LEG_S.SUMMONED_FIRE) {
    if (!has(LEG_ID.BOOK)) {
      // The bowl was filled in the jungle with the last leg's pack: fetch this one's before the crawl into the caves.
      if (zone === "jungle" && !legHas(LEG_ID.LOCKPICK))
        return void (job.data.needOut = "the kit for the gem room");
      const res = await legToCave(bot, job, "gemRoom");
      if (res === "there") {
        const got = await legGemRoom(bot, job);
        if (got !== "moving" && got !== "done")
          job.data.needOut = got;
      } else if (res !== "moving") {
        job.data.needOut = res;
      }
      return;
    }
    // Book in hand: out for food first if short, then water in the bowl inside the jungle, then the octagram.
    if (zone !== "mainland" && legFood() < 6 && !legFindNpc(LEG_NPC.NEZIKCHENED, null, 16) && (zone === "jungle" || legPocket() !== "octagram")) {
      job.data.needOut = "food for the demon";
      return;
    }
    if (!has(LEG_ID.BOWL_HOLY) && !legInOcto() && !legFindNpc(LEG_NPC.NEZIKCHENED, null, 16)) {
      if (zone === "caves") {
        const pocket = legPocket();
        if (pocket !== "shamanCave")
          return void await legCaveMove(bot, job, "shamanCave");
      }
      if (!await legToJungle(bot, job))
        return;
      if (has(LEG_ID.BOWL_BLESSED_WATER))
        return void await interactAny(findQuestItem(LEG_ID.BOWL_BLESSED_WATER), ["Empty"]);
      await legUsePool(bot, job);
      return;
    }
    const where = await legToCave(bot, job, "octagram");
    if (where !== "there" && where !== "moving" && !legFindNpc(LEG_NPC.NEZIKCHENED, null, 16)) {
      job.data.needOut = where;
      return;
    }
    if (where === "there" || legFindNpc(LEG_NPC.NEZIKCHENED, null, 16)) {
      const res = await legFireDemon(bot, job);
      if (res === "retreat")
        job.data.retreat = true;
    }
    return;
  }
  // 12: the seeds, and into the sacred water with them.
  if (stage === LEG_S.FIRE_DEAD) {
    if (!has(LEG_ID.SEEDS) && !has(LEG_ID.SEEDS_GERM)) {
      if (legOwned(bot, LEG_ID.SEEDS) + legOwned(bot, LEG_ID.SEEDS_GERM) > 0 && zone !== "mainland")
        return void (job.data.needOut = "the seeds in the bank");
      const res = await legToCave(bot, job, "octagram");
      if (res === "there")
        await legAtUngadulu(bot, job, { matchers: [/^i need to collect some yommi tree seeds/i, /^i need more yommi tree seeds/i, /^ok, thanks/i], done: () => has(LEG_ID.SEEDS), label: "seeds" });
      return;
    }
    if (has(LEG_ID.SEEDS_GERM))
      return void questSetProgress(job, LEG_S.GERMINATED);
    if (!has(LEG_ID.BOWL_HOLY)) {
      if (!await legToJungle(bot, job))
        return;
      if (has(LEG_ID.BOWL_BLESSED_WATER))
        return void await interactAny(findQuestItem(LEG_ID.BOWL_BLESSED_WATER), ["Empty"]);
      if (!LEG_BLESSED_BOWLS.some(has))
        return void (job.data.needOut = "a blessed golden bowl");
      await legUsePool(bot, job);
      return;
    }
    if (ChatDialog.isOpen())
      return void await legTalk(bot, job, [], { label: LEG_NAME });
    if (await legCombine(bot, job, LEG_ID.SEEDS, LEG_ID.BOWL_HOLY, () => has(LEG_ID.SEEDS_GERM), "germinating the Yommi seeds"))
      questSetProgress(job, LEG_S.GERMINATED);
    return;
  }
  // 13: the pool is found fouled. 14: Gujuo on the source.
  if (stage === LEG_S.GERMINATED) {
    if (!await legToJungle(bot, job))
      return;
    await legUsePool(bot, job, true);
    return;
  }
  if (stage === LEG_S.POOL_DRY) {
    if (!await legToJungle(bot, job))
      return;
    legWantRoarer(job, await legGujuo(bot, job, LEG_GUJUO_SOURCE, () => (job.data.progress ?? 0) >= LEG_S.TALKED_POOL, "source"));
    return;
  }
  // 15: the bravery potion on the mainland, then down to the winch.
  if (stage === LEG_S.TALKED_POOL) {
    if (!has(LEG_ID.BRAVERY) && !job.data.brave && zone !== "caves" && zone !== "viyeldi") {
      if (!await legToOpen(bot, job))
        return;
      const res = await legBraveryPotion(bot, job);
      if (res === "a vial of water")
        await legBuy(bot, job, [[LEG_ID.VIAL_WATER, 1]]);
      else if (res !== "moving" && res !== "done" && questNoteFailure(bot, job.data, "bravery") % 10 === 1)
        bot.log(`${LEG_NAME}: the bravery potion needs ${res}`);
      return;
    }
    return await legDown(bot, job, "viyeldiLedge");
  }
  // 16-19: the heart crystal, the recess, the barrier, Echned's dagger.
  if (stage === LEG_S.LOWER || stage === LEG_S.SMELTED) {
    if (zone !== "viyeldi")
      return await legDown(bot, job, "viyeldiMain");
    if (!has(LEG_ID.HEART) && !has(LEG_ID.HEART_GLOW)) {
      if (stage === LEG_S.SMELTED) {
        // All three thirds are in the furnace: a Search hands the fused heart over again.
        await legUseLoc(bot, job, { ids: LEG_LOC.FURNACE, near: legTile(2426, 4726), tol: 2, stand: legTile(2425, 4725), radius: 2, op: "Search", done: () => has(LEG_ID.HEART), label: "the lava furnace" });
        return;
      }
      const res = await legHeartCrystal(bot, job, job.data.placedCount ?? 0);
      if (res === "retreat")
        job.data.retreat = true;
      else if (res !== "moving" && res !== "done")
        job.data.needOut = res;
      return;
    }
    if (has(LEG_ID.HEART)) {
      await legChargeHeart(bot, job);
      return;
    }
    await legFillRecess(bot, job);
    return;
  }
  if (stage === LEG_S.RECESS || stage === LEG_S.BOULDER || (stage === LEG_S.DAGGER && !has(LEG_ID.DAGGER) && !has(LEG_ID.HOLY_FORCE) && legOwned(bot, LEG_ID.HOLY_FORCE) === 0)) {
    if (zone !== "viyeldi")
      return await legDown(bot, job, "viyeldiSource");
    const res = legPocket() === "viyeldiSource" ? await legTakeDagger(bot, job) : await legCaveMove(bot, job, "viyeldiSource");
    if (res !== "moving" && res !== "done" && res !== "there")
      job.data.needOut = res;
    return;
  }
  // 20: the dagger to Ungadulu for the Holy Force; with it, the second demon at the source.
  if (stage === LEG_S.DAGGER) {
    if (has(LEG_ID.DAGGER) && !has(LEG_ID.HOLY_FORCE)) {
      const res = await legToCave(bot, job, "octagram");
      if (res === "there")
        await legAtUngadulu(bot, job, { itemId: LEG_ID.DAGGER, done: () => has(LEG_ID.HOLY_FORCE), label: "Holy Force" });
      else if (res !== "moving")
        job.data.needOut = res;
      return;
    }
    if (zone !== "viyeldi" && !has(LEG_ID.HOLY_FORCE) && legOwned(bot, LEG_ID.HOLY_FORCE) > 0)
      return void (job.data.needOut = "the Holy Force in the bank");
    if (zone !== "viyeldi")
      return await legDown(bot, job, "viyeldiSource");
    if (legPocket() !== "viyeldiSource")
      return void await legCaveMove(bot, job, "viyeldiSource");
    const res = await legSourceDemon(bot, job);
    if (res === "retreat")
      job.data.retreat = true;
    return;
  }
  // 22: sacred water, at the spring right there or later from the jungle pool.
  if (stage === LEG_S.WATER_DEAD) {
    if (zone === "viyeldi" && legPocket() === "viyeldiSource" && has(LEG_ID.BOWL_BLESSED)) {
      await legSourceWater(bot, job);
      return;
    }
    if (!await legToJungle(bot, job))
      return;
    if (has(LEG_ID.BOWL_BLESSED_WATER))
      return void await interactAny(findQuestItem(LEG_ID.BOWL_BLESSED_WATER), ["Empty"]);
    if (await legUsePool(bot, job) === "done")
      questSetProgress(job, LEG_S.SACRED);
    return;
  }
  // 25 (and 30-35 with the pole lost): the Yommi totem.
  const poleLost = stage >= LEG_S.TOTEM && stage <= LEG_S.FINAL_DEAD && !has(LEG_ID.TOTEM) && legOwned(bot, LEG_ID.TOTEM) === 0 && !legFindNpc(LEG_NPC.NEZIKCHENED, null, 16);
  if (stage === LEG_S.SACRED || (poleLost && (stage < LEG_S.FINAL_DEAD || job.data.gujuoSaid35)))
    return await legTotemTree(bot, job, stage);
  if (stage >= LEG_S.TOTEM && stage <= LEG_S.FINAL_DEAD && !has(LEG_ID.TOTEM) && legOwned(bot, LEG_ID.TOTEM) > 0 && zone !== "mainland")
    return void (job.data.needOut = "the Yommi totem in the bank");
  // 30-35: the evil totem and the third demon.
  if (stage >= LEG_S.TOTEM && stage <= LEG_S.FINAL_DEAD) {
    if (poleLost && stage === LEG_S.FINAL_DEAD && !job.data.gujuoSaid35) {
      // 35 and 40 read alike: Gujuo has the gift at 40 and only small talk at 35.
      if (!await legToJungle(bot, job))
        return;
      const res = await legGujuo(bot, job, LEG_GUJUO_GIFT, () => has(LEG_ID.GIFT), "gift");
      if (has(LEG_ID.GIFT))
        questSetProgress(job, LEG_S.GIFT);
      else if (res === "talked")
        job.data.gujuoSaid35 = true;
      legWantRoarer(job, res);
      return;
    }
    // The pole is carved with what the source left of the pack: restock before the demon is called, not half way through.
    const potsBanked = LEG_PRAYER_POTS.some((id) => legBanked(bot, id) > 0);
    if (zone === "jungle" && stage < LEG_S.FINAL_DEAD && !job.data.sawDemon3 && !legFindNpc(LEG_NPC.NEZIKCHENED, null, 16)
      && (legFood() < 6 || (potsBanked && legPrayerDoses() === 0)))
      return void (job.data.needOut = "food and potions for the last demon");
    if (!await legToJungle(bot, job))
      return;
    const res = await legReplaceTotem(bot, job, stage);
    if (res === "retreat")
      job.data.retreat = true;
    return;
  }
  // 40: Gujuo walks up with the gilded totem (or the roarer calls him).
  if (stage === LEG_S.REPLACED) {
    if (!await legToJungle(bot, job))
      return;
    if (!await legRoom(bot, 1))
      return;
    const res = await legGujuo(bot, job, LEG_GUJUO_GIFT, () => has(LEG_ID.GIFT), "gift");
    if (has(LEG_ID.GIFT))
      questSetProgress(job, LEG_S.GIFT);
    legWantRoarer(job, res);
    return;
  }
  // 45: the gift and the finished map to Radimus.
  if (stage === LEG_S.GIFT) {
    if (!has(LEG_ID.GIFT) && legOwned(bot, LEG_ID.GIFT) === 0) {
      if (!await legToJungle(bot, job))
        return;
      legWantRoarer(job, await legGujuo(bot, job, LEG_GUJUO_GIFT, () => has(LEG_ID.GIFT), "gift again"));
      return;
    }
    if (!await legToOpen(bot, job))
      return;
    if (!has(LEG_ID.GIFT) || !has(LEG_ID.MAP_DONE)) {
      const res = await ensureQuestLoadout(bot, { required: [{ id: LEG_ID.GIFT, qty: 1 }, { id: LEG_ID.MAP_DONE, qty: 1 }], bankTile: LEG_BANK, keepIds: LEG_KEEP });
      return res === "missing_items" ? "abort_missing_items" : undefined;
    }
    await legHandIn(bot, job);
    return;
  }
  // 50-70: four training sessions in the main hall; at 70 Radimus completes the quest.
  if (stage >= LEG_S.RETURNED) {
    if (!await legToOpen(bot, job))
      return;
    await legTraining(bot, job, stage);
  }
}

// 25: germinated seeds (raw ones into a full bowl first; none at all from Ungadulu), sacred water, the tree.
async function legTotemTree(bot, job, stage) {
  const has = legHas;
  const zone = legZone();
  if (!has(LEG_ID.SEEDS_GERM)) {
    if (has(LEG_ID.SEEDS)) {
      if (!has(LEG_ID.BOWL_HOLY)) {
        if (!await legToJungle(bot, job))
          return;
        return void await legUsePool(bot, job);
      }
      await legCombine(bot, job, LEG_ID.SEEDS, LEG_ID.BOWL_HOLY, () => has(LEG_ID.SEEDS_GERM), "germinating the Yommi seeds");
      return;
    }
    if (legOwned(bot, LEG_ID.SEEDS) + legOwned(bot, LEG_ID.SEEDS_GERM) > 0) {
      if (zone !== "mainland")
        job.data.needOut = "the seeds in the bank";
      return;
    }
    const res = await legToCave(bot, job, "octagram");
    if (res === "there")
      await legAtUngadulu(bot, job, { matchers: [/^i need more yommi tree seeds/i, /^i need to collect some yommi tree seeds/i], done: () => has(LEG_ID.SEEDS), label: "more seeds" });
    return;
  }
  if (!await legToJungle(bot, job))
    return;
  if (!has(LEG_ID.BOWL_HOLY)) {
    if (has(LEG_ID.BOWL_BLESSED_WATER))
      return void await interactAny(findQuestItem(LEG_ID.BOWL_BLESSED_WATER), ["Empty"]);
    return void await legUsePool(bot, job);
  }
  const res = await legGrowTotem(bot, job);
  if (res !== "moving" && res !== "done")
    job.data.needOut = res;
  if (res === "done")
    job.data.gujuoSaid35 = false;
  void stage;
}

// Down to a pocket below the winch, through the trials and the magic gate.
async function legDown(bot, job, pocket) {
  const p = legPocket();
  if (legFood() < 6 && legZone() !== "mainland" && (!p || legRung(p) <= legRung("winchRoom")) && !legFindNpc(LEG_NPC.NEZIKCHENED, null, 16)) {
    job.data.needOut = "food before the Viyeldi caves";
    return;
  }
  const res = await legToCave(bot, job, pocket);
  if (res !== "there" && res !== "moving")
    job.data.needOut = res;
}

// The prayer the blessing spends, back at an altar on the mainland when no potion is left.
async function legPray(bot, job) {
  if (!await legToOpen(bot, job))
    return;
  if (!isWithinTile(LEG_AT.altar, 3)) {
    job.stage = "to_altar";
    await questTravel(bot, LEG_AT.altar, 2, "the East Ardougne church altar", 60);
    return;
  }
  const altar = legFindLoc(409, LEG_AT.altar, 3);
  if (altar) {
    job.stage = "altar";
    await interactAny(altar, ["Pray-at", "Pray"]);
    await Execution.delayUntil(() => Skills.effective("prayer") >= Skills.level("prayer"), 6000);
  }
}

export const LEGENDS_QUEST = {
  aioId: LEG_AIO,
  name: LEG_NAME,
  side: "west",
  allowCrossWwm: false,
  // The jungle has no bank and no walk out, the caves only scripted crossings.
  isCommitted: (t) => { const z = legZone(t); return z === "jungle" || z === "caves" || z === "viyeldi"; },
  leaveAfterwards: true,

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId(LEG_AIO);
    if (isQuestComplete(status))
      return "complete";
    const zone = legZone();
    if (!zone || Bank.isOpen()) {
      if (Bank.isOpen())
        await bot.closeBankAndSync();
      await Execution.delayTicks(2);
      return "in_progress";
    }
    // The journal scroll stays open after it is read, and behind an open window the server runs no timers: a drained
    // level would never come back while we stand and wait for it.
    if (questMainModal() !== -1) {
      questCloseWindow(bot);
      await Execution.delayTicks(1);
    }
    const stage = legStage(bot, job, status);
    job.data.progress = Math.max(job.data.progress ?? 0, stage);
    if (ChatDialog.isOpen()) {
      const gujuo = legFindNpc(LEG_NPC.GUJUO, null, 6);
      const answers = !gujuo ? LEG_SAFE_ANSWERS
        : stage <= 4 ? LEG_GUJUO_RESCUE : stage === LEG_S.SPOKE ? LEG_GUJUO_WATER : stage === LEG_S.ASKED_WATER ? legBlessAnswers()
          : stage === LEG_S.POOL_DRY ? LEG_GUJUO_SOURCE : LEG_GUJUO_GIFT;
      await legTalk(bot, job, answers, { label: LEG_NAME, repeat: !!gujuo });
      return "in_progress";
    }
    if (await legEat(bot, bot.settings.num("eatBelowPercent", 60) / 100))
      return "in_progress";
    if (await legDefend(bot, job))
      return "in_progress";
    if (!Game.inCombat())
      await legPrayerOff();

    // Out of food below ground, a retreat from a fight, or a leg that found itself short: up and out first.
    const starving = zone !== "mainland" && legFood() === 0 && Skills.hpFraction() < 0.5 && !legFindNpc(LEG_NPC.NEZIKCHENED, null, 16);
    if (job.data.retreat || job.data.needOut || starving) {
      if (zone !== "mainland") {
        job.stage = `out_${String(job.data.needOut ?? (job.data.retreat ? "retreat" : "food")).replace(/\W+/g, "_").slice(0, 30)}`;
        await legToOpen(bot, job);
        return "in_progress";
      }
      if (job.data.needOut)
        bot.log(`${LEG_NAME}: out of the jungle for ${job.data.needOut}`);
      const retreats = job.data.retreat ? questNoteFailure(bot, job.data, "retreat") : 0;
      Object.assign(job.data, { retreat: false, needOut: null, packedFor: -1, wallFed: false, wallAllTried: false });
      if (retreats >= 4)
        return "abort_not_ready";
    }
    const res = await legLeg(bot, job, stage);
    await Execution.delayTicks(1); // a leg that only decided something still yields a tick
    if (typeof res === "string" && res.startsWith("abort")) {
      if (legZone() !== "mainland") {
        job.data.needOut = res;
        return "in_progress";
      }
      return res;
    }
    return "in_progress";
  },

  // Leads a bot out of the caves and the jungle once the quest is done (a restart down there finds no walk out).
  async onFinish(bot, job, completed) {
    await legPrayerOff();
    if (!completed && !isQuestComplete(bot.liveQuestStatusByAioId(LEG_AIO)))
      return;
    for (let i = 0; i < 120 && legZone() !== "mainland"; i++) {
      if (ChatDialog.isOpen()) {
        await legTalk(bot, job, LEG_SAFE_ANSWERS, { label: LEG_NAME });
        continue;
      }
      await legEat(bot, 0.5);
      await legToOpen(bot, job);
    }
  }
};

