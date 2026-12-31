// src/quests/f2pHighQp.js: 5 High-QP F2P Native Quests — driven by the server's own quest stages
import { ChatDialog, Equipment, Execution, Npcs, Shop, Skills, Tile } from "@rs2b0t/api";
import { interactAny, invCoins, invCountById, invFree, isKaramjaTile, isWithinTile, localTile, safeDepositAllExcept, safeShopBuy, waitForShopStock, walkNear, rethrowStop } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004, FALADOR_WEST_BANK, TOOL_TIER_CATALOG } from "../data/world.js";
import { advanceQuestDialog, climbTransition, ensureQuestLoadout, findQuestItem, findQuestLoc, questClearFailure, questFightAndLoot, questFitForFight, questLootGroundItems, questNoteFailure, questPrepCombatAtBank, questProgress, questSetProgress, sustainQuestHp, talkThrough, useItemOnQuestLoc } from "./helpers.js";

// ----------------------------------------------------------------------------
// Shared by the five quests below
// ----------------------------------------------------------------------------
const HQ_COINS_ID = 995;

const hqHas = (id) => invCountById(id) > 0;
const hqBanked = (bot, id) => (bot.cachedBankOnly.get(id) ?? 0) > 0;
const hqDialogText = (res) => res.texts.join(" ").replace(/[|\s]+/g, " ").toLowerCase();

// Every conversation below differs by quest stage, so its text proves the stage even without the journal.
// `table` lists [regex, progress]; the first match wins.
function hqSyncFromTalk(job, res, table) {
  if (!res.talked)
    return;
  const text = hqDialogText(res);
  const hit = table.find(([re]) => re.test(text));
  if (hit)
    questSetProgress(job, hit[1]);
  else
    job.journalDirty = true;
}

// The cached bank may be out of date on the first try; the visit refreshes it, so only a second miss counts.
async function hqLoadout(bot, job, opts) {
  const prep = await ensureQuestLoadout(bot, { optionalFood: 0, ...opts });
  if (prep !== "missing_items") {
    if (prep === "ready")
      job.data.loadoutMisses = 0;
    return "in_progress";
  }
  job.data.loadoutMisses = (job.data.loadoutMisses ?? 0) + 1;
  return job.data.loadoutMisses >= 2 ? "abort_missing_items" : "in_progress";
}

// True once `slots` are free; otherwise banks everything except `keepIds`.
async function hqMakeRoom(bot, slots, bankTile, keepIds) {
  if (invFree() >= slots)
    return true;
  if (!isWithinTile(bankTile, 6)) {
    await bot.safeWalkNear(bankTile, 2, "quest bank");
    return false;
  }
  if (!await bot.openBankReady()) {
    await Execution.delayTicks(3);
    return false;
  }
  await safeDepositAllExcept(keepIds.map((id) => findQuestItem(id)?.name).filter(Boolean));
  await bot.closeBankAndSync();
  return invFree() >= slots;
}

// Walks to the top of the stairs first, because closed doors can lie between them and the room we are in.
async function hqDescend(bot, stairsTop, dest) {
  const here = localTile();
  if ((here?.level ?? 0) === 0)
    return true;
  if (stairsTop && here.level === stairsTop.level && isWithinTile(stairsTop, 20))
    await walkNear(stairsTop, 2, false);
  await bot.descendUpperFloorIfNeeded(dest, true);
  return (localTile()?.level ?? 0) === 0;
}

// ----------------------------------------------------------------------------
// 1. Romeo & Juliet (5 QP) — no requirements; the cadava berries are ground spawns south-east of Varrock
// ----------------------------------------------------------------------------
const RJ_BERRIES_ID = 753;
const RJ_MESSAGE_ID = 755;
const RJ_POTION_ID = 756;
const RJ_ROMEO_TILE = new Tile(3211, 3422, 0);
const RJ_JULIET_STAIRS_F0 = new Tile(3156, 3435, 0);
const RJ_JULIET_STAIRS_F1 = new Tile(3158, 3434, 1);
const RJ_JULIET_F1 = new Tile(3158, 3426, 1);
const RJ_LAWRENCE_TILE = new Tile(3254, 3478, 0);
const RJ_APOTHECARY_TILE = new Tile(3195, 3404, 0);
const RJ_CADAVA_TILE = new Tile(3271, 3368, 0); // between the three berry spawns

// Server stages (quest_romeojuliet.constant).
const RJ_JOURNAL_STAGES = [
  [60, /have to find romeo and tell him/],
  [50, /should take this cadava potion|should take these cadava berries|have to find some cadava berries/],
  [40, /need to find the apothecary/],
  [30, /should find father lawrence/],
  [20, /should take the message from juliet/],
  [10, /should go and speak to juliet/]
];
const RJ_TALK_STAGES = [
  [/he will reward you for your help|you pass the potion to juliet/, 60],
  [/did you find the apothecary|bring them here when you have them|keep searching for the berries|gives you a cadava potion|have to get a potion made for you|potion is near ready|you have the potion/, 50],
  [/tell him i sent you|have you found the apothecary yet|now i seek the apothecary|did you find the father/, 40],
  [/tell him of our plight|father lawrence must be told|passed on your message/, 30],
  [/juliet gives you a|deliver the message to romeo with all speed/, 20],
  [/saviour of my heart|please find my juliet/, 10]
];

async function rjTalkJuliet(bot, job, label) {
  const here = localTile();
  if ((here?.level ?? 0) !== 1 || !isWithinTile(RJ_JULIET_F1, 14)) {
    await climbTransition(bot, {
      locNames: ["Staircase"], direction: "up", anchorTile: RJ_JULIET_STAIRS_F0,
      targetCheck: (t) => (t?.level ?? 0) === 1, radius: 10, label: "Juliet's house stairs"
    });
    return;
  }
  hqSyncFromTalk(job, await talkThrough(bot, "Juliet", RJ_JULIET_F1, [], { label }), RJ_TALK_STAGES);
}

async function rjTalkDownstairs(bot, job, npc, tile, matchers = []) {
  if (await hqDescend(bot, RJ_JULIET_STAIRS_F1, tile))
    hqSyncFromTalk(job, await talkThrough(bot, npc, tile, matchers, { label: npc }), RJ_TALK_STAGES);
}

export const ROMEO_JULIET_QUEST = {
  aioId: "romeojuliet",
  name: "Romeo & Juliet",
  allowCrossWwm: false,
  side: "east",

  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("romeojuliet");
    if (isQuestComplete(status))
      return "complete";

    if (status === "not_started") {
      job.stage = "start_romeo";
      await rjTalkDownstairs(bot, job, "Romeo", RJ_ROMEO_TILE, [/yes, i have seen her/i, /yes, i will tell her/i]);
      return "in_progress";
    }

    const floor = hqHas(RJ_POTION_ID) || hqHas(RJ_BERRIES_ID) ? 50 : hqHas(RJ_MESSAGE_ID) ? 20 : 10;
    const progress = questProgress(job, RJ_JOURNAL_STAGES, floor);

    if (progress >= 60) {
      job.stage = "finish_romeo";
      await rjTalkDownstairs(bot, job, "Romeo", RJ_ROMEO_TILE);
      return "in_progress";
    }
    if (progress >= 50) {
      if (hqHas(RJ_POTION_ID)) {
        job.stage = "deliver_potion_juliet";
        await rjTalkJuliet(bot, job, "Juliet (potion)");
        return "in_progress";
      }
      const bankedId = [RJ_POTION_ID, RJ_BERRIES_ID].find((id) => hqBanked(bot, id));
      if (bankedId && !hqHas(RJ_BERRIES_ID)) {
        job.stage = "fetch_banked_item";
        if (await hqDescend(bot, RJ_JULIET_STAIRS_F1, BANKS_2004.varrockWest.tile))
          return await hqLoadout(bot, job, { required: [{ id: bankedId, qty: 1 }], bankTile: BANKS_2004.varrockWest.tile });
        return "in_progress";
      }
      if (hqHas(RJ_BERRIES_ID)) {
        job.stage = "talk_apothecary";
        await rjTalkDownstairs(bot, job, "Apothecary", RJ_APOTHECARY_TILE);
        return "in_progress";
      }
      job.stage = "pick_cadava";
      if (!await hqDescend(bot, RJ_JULIET_STAIRS_F1, RJ_CADAVA_TILE))
        return "in_progress";
      if (!await hqMakeRoom(bot, 1, BANKS_2004.varrockEast.tile, []))
        return "in_progress";
      if (!isWithinTile(RJ_CADAVA_TILE, 14))
        await bot.safeWalkNear(RJ_CADAVA_TILE, 2, "Cadava berries");
      else if (!await questLootGroundItems(bot, { ids: [RJ_BERRIES_ID], anchorTile: RJ_CADAVA_TILE, radius: 14 }))
        await Execution.delayTicks(3);
      return "in_progress";
    }
    if (progress >= 40) {
      job.stage = "ask_apothecary";
      await rjTalkDownstairs(bot, job, "Apothecary", RJ_APOTHECARY_TILE);
      return "in_progress";
    }
    if (progress >= 30) {
      job.stage = "talk_lawrence";
      await rjTalkDownstairs(bot, job, "Father Lawrence", RJ_LAWRENCE_TILE);
      return "in_progress";
    }
    if (progress >= 20) {
      // Romeo takes the message as read, so a lost or banked one does not matter.
      job.stage = "deliver_message_romeo";
      await rjTalkDownstairs(bot, job, "Romeo", RJ_ROMEO_TILE);
      return "in_progress";
    }
    job.stage = "talk_juliet_letter";
    if (await hqMakeRoom(bot, 1, BANKS_2004.varrockWest.tile, []))
      await rjTalkJuliet(bot, job, "Juliet (letter)");
    return "in_progress";
  }
};

// ----------------------------------------------------------------------------
// 2. Goblin Diplomacy (5 QP) — Port Sarim bartender, then orange, blue and plain goblin mail for the generals
// ----------------------------------------------------------------------------
const GD_ORANGE_MAIL_ID = 286;
const GD_BLUE_MAIL_ID = 287;
const GD_PLAIN_MAIL_ID = 288;
const GD_BLUE_DYE_ID = 1767;
const GD_ORANGE_DYE_ID = 1769;
const GD_ALL_IDS = [GD_ORANGE_MAIL_ID, GD_BLUE_MAIL_ID, GD_PLAIN_MAIL_ID, GD_BLUE_DYE_ID, GD_ORANGE_DYE_ID];
const GD_BARTENDER_TILE = new Tile(3045, 3255, 0);
const GD_GENERALS_TILE = new Tile(2957, 3512, 0);

// Server stages (quest_gobdip.constant).
const GD_JOURNAL_STAGES = [
  [5, /should see if they liked/],
  [4, /bring them some of their original brown goblin armour/],
  [3, /bring them some blue goblin armour/],
  [2, /should bring the goblins some orange goblin armour/],
  [1, /should investigate before it turns/]
];
const GD_TALK_STAGES = [
  [/yeah try brown|got some brown goblin armour yet/, 4],
  [/try bringing us blue armour|got some blue goblin armour yet/, 3],
  [/yep orange might be good|got some orange goblin armour yet/, 2],
  [/knock some sense into them/, 1]
];

async function gdDyeMail(dyeId, outId) {
  const dye = findQuestItem(dyeId);
  const mail = findQuestItem(GD_PLAIN_MAIL_ID);
  if (!dye || !mail)
    return;
  await dye.useOn(mail);
  await Execution.delayUntil(() => hqHas(outId), 3000);
}

export const GOBLIN_DIPLOMACY_QUEST = {
  aioId: "goblindiplomacy",
  name: "Goblin Diplomacy",
  allowCrossWwm: false,
  side: "east",

  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("goblindiplomacy");
    if (isQuestComplete(status))
      return "complete";
    if (!await hqDescend(bot, null, GD_GENERALS_TILE))
      return "in_progress";

    // The generals ignore anyone who has not heard the rumour in Port Sarim.
    if (status === "not_started") {
      job.stage = "talk_bartender";
      const res = await talkThrough(bot, "Bartender", GD_BARTENDER_TILE, [/not very busy in here today/i, /any more rumours/i], { label: "Port Sarim bartender" });
      hqSyncFromTalk(job, res, GD_TALK_STAGES);
      return "in_progress";
    }

    // The mail is handed over one colour per conversation, so only what is still owed is needed.
    const progress = questProgress(job, GD_JOURNAL_STAGES, 1);
    const owned = (id) => hqHas(id) || hqBanked(bot, id);
    const dyed = [
      { mail: GD_ORANGE_MAIL_ID, dye: GD_ORANGE_DYE_ID, owed: progress <= 2 },
      { mail: GD_BLUE_MAIL_ID, dye: GD_BLUE_DYE_ID, owed: progress <= 3 }
    ].filter((d) => d.owed);
    const toDye = dyed.filter((d) => !owned(d.mail));
    const required = dyed.map((d) => ({ id: toDye.includes(d) ? d.dye : d.mail, qty: 1 }));
    const plainNeeded = toDye.length + (progress <= 4 ? 1 : 0);
    if (plainNeeded > 0)
      required.push({ id: GD_PLAIN_MAIL_ID, qty: plainNeeded });

    if (required.some((r) => invCountById(r.id) < r.qty)) {
      job.stage = "bank_supplies";
      return await hqLoadout(bot, job, { required, bankTile: FALADOR_WEST_BANK, keepIds: GD_ALL_IDS });
    }
    if (toDye.length > 0) {
      job.stage = "dye_mail";
      await gdDyeMail(toDye[0].dye, toDye[0].mail);
      return "in_progress";
    }

    // Wartface, because Bentnoze has an extra menu while Dragon Slayer is in progress.
    job.stage = "talk_generals";
    const res = await talkThrough(bot, "General Wartface", GD_GENERALS_TILE, [/pick an armour colour/i], { label: "Goblin generals" });
    hqSyncFromTalk(job, res, GD_TALK_STAGES);
    return "in_progress";
  }
};

// ----------------------------------------------------------------------------
// 3. Vampire Slayer (3 QP, 4,825 Attack XP) — Morgan -> Dr Harlow (Jolly Boar Inn) -> Count Draynor (lvl 34)
// ----------------------------------------------------------------------------
const VS_STAKE_ID = 1549;
const VS_GARLIC_ID = 1550;
const VS_BEER_ID = 1917;
const VS_HAMMER_ID = 2347;
const VS_KEEP_IDS = [VS_STAKE_ID, VS_GARLIC_ID, VS_BEER_ID, VS_HAMMER_ID];
const VS_MORGAN_TILE = new Tile(3098, 3268, 0);
const VS_GARLIC_F1 = new Tile(3097, 3268, 1);
const VS_CUPBOARD_IDS = [2612, 2613]; // closed, open
const VS_HARLOW_TILE = new Tile(3277, 3490, 0);
const VS_CRYPT_STAIRS_F0 = new Tile(3115, 3356, 0);
const VS_CRYPT_STAIRS_B1 = new Tile(3077, 9771, 0);
const VS_COFFIN_TILE = new Tile(3078, 9774, 0);
const VS_COFFIN_IDS = [2614]; // closed; the open one only shows a pillow
const VS_BACK_DOOR = Object.freeze({ ids: [136], tile: new Tile(3123, 3360, 0), tolerance: 1, nameRe: /^door$/i });
const vsIsInCrypt = (t) => !!t && t.z >= 9750 && t.z <= 9800 && t.x >= 3060 && t.x <= 3090;
const vsIsInManor = (t) => !!t && (t.level ?? 0) === 0 && ((t.x >= 3097 && t.x <= 3119 && t.z >= 3354 && t.z <= 3374) || (t.x >= 3120 && t.x <= 3126 && t.z >= 3353 && t.z <= 3360));

async function vsUseCryptStairs(bot, down) {
  await climbTransition(bot, {
    locNames: ["Stairs"], extraOps: [down ? "Walk-Down" : "Walk-Up"], direction: down ? "down" : "up",
    anchorTile: down ? VS_CRYPT_STAIRS_F0 : VS_CRYPT_STAIRS_B1,
    targetCheck: (t) => vsIsInCrypt(t) === down, radius: 4, label: "Draynor Manor crypt stairs"
  });
}

// Out of the crypt and the manor, whose front doors only open from outside. True once outside.
async function vsEnsureOutside(bot) {
  if (vsIsInCrypt(localTile())) {
    await vsUseCryptStairs(bot, false);
    return false;
  }
  if (!vsIsInManor(localTile()))
    return true;
  bot.status = "Vampire Slayer: leaving Draynor Manor by the back door";
  await walkNear(VS_BACK_DOOR.tile, 1, false);
  const door = findQuestLoc(VS_BACK_DOOR);
  if (door && await interactAny(door, ["Open"]))
    await Execution.delayTicks(2);
  await walkNear(new Tile(3123, 3362, 0), 1, false);
  return !vsIsInManor(localTile());
}

async function vsGetStake(bot, job) {
  if (!hqHas(VS_BEER_ID)) {
    if (hqBanked(bot, VS_BEER_ID)) {
      job.stage = "fetch_beer";
      return await hqLoadout(bot, job, { required: [{ id: VS_BEER_ID, qty: 1 }], bankTile: BANKS_2004.varrockEast.tile, keepIds: VS_KEEP_IDS });
    }
    if (invCoins() < 2) {
      job.stage = "fetch_beer_money";
      return await hqLoadout(bot, job, { required: [{ id: HQ_COINS_ID, qty: 5 }], bankTile: BANKS_2004.varrockEast.tile, keepIds: VS_KEEP_IDS });
    }
    job.stage = "buy_beer";
    if (await hqMakeRoom(bot, 1, BANKS_2004.varrockEast.tile, [...VS_KEEP_IDS, HQ_COINS_ID]))
      await talkThrough(bot, "Bartender", VS_HARLOW_TILE, [/have a beer please/i], { label: "Jolly Boar bartender" });
    return "in_progress";
  }
  job.stage = "talk_harlow";
  // The first conversation is about Morgan, the second one trades the beer for a stake.
  await talkThrough(bot, "Dr Harlow", VS_HARLOW_TILE, [/morgan needs your help/i, /^ok mate/i], { label: "Dr Harlow" });
  return "in_progress";
}

async function vsGetGarlic(bot) {
  if ((localTile()?.level ?? 0) !== 1 || !isWithinTile(VS_GARLIC_F1, 10)) {
    await climbTransition(bot, {
      locNames: ["Staircase"], direction: "up", anchorTile: VS_MORGAN_TILE,
      targetCheck: (t) => (t?.level ?? 0) === 1, radius: 10, label: "Morgan's stairs"
    });
    return;
  }
  // The first pass opens the cupboard, the next one searches it.
  const cupboard = findQuestLoc({ ids: VS_CUPBOARD_IDS, tile: VS_GARLIC_F1, tolerance: 3 });
  if (cupboard && await interactAny(cupboard, ["Open", "Search"]))
    await Execution.delayUntil(() => hqHas(VS_GARLIC_ID), 3000);
}

export const VAMPIRE_SLAYER_QUEST = {
  aioId: "vampireslayer",
  name: "Vampire Slayer",
  allowCrossWwm: false,
  side: "east",

  async step(bot, job) {
    if (await sustainQuestHp(bot, 0.60))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("vampireslayer");
    if (isQuestComplete(status))
      return "complete";

    const inCrypt = vsIsInCrypt(localTile());
    const armed = status !== "not_started" && hqHas(VS_STAKE_ID) && hqHas(VS_HAMMER_ID) && !job.data.retreating;
    if (!(armed && (inCrypt || job.data.preppedVampire)) && !await vsEnsureOutside(bot)) {
      job.stage = "leave_manor";
      return "in_progress";
    }

    if (status === "not_started") {
      job.stage = "talk_morgan";
      if (await hqDescend(bot, null, VS_MORGAN_TILE))
        await talkThrough(bot, "Morgan", VS_MORGAN_TILE, [/up for an adventure/i], { label: "Morgan (start)" });
      return "in_progress";
    }

    // Dr Harlow hands over a stake for a beer, and another one whenever it is lost. From here on the items
    // alone decide the next step; the journal adds nothing.
    if (!hqHas(VS_STAKE_ID) && !hqBanked(bot, VS_STAKE_ID)) {
      if (!await hqDescend(bot, null, VS_HARLOW_TILE))
        return "in_progress";
      return await vsGetStake(bot, job);
    }

    if (!inCrypt && !hqHas(VS_GARLIC_ID) && !hqBanked(bot, VS_GARLIC_ID)) {
      job.stage = "get_garlic";
      if (await hqMakeRoom(bot, 1, BANKS_2004.draynor.tile, VS_KEEP_IDS))
        await vsGetGarlic(bot);
      return "in_progress";
    }

    if (!await hqDescend(bot, null, BANKS_2004.draynor.tile))
      return "in_progress";

    if (!armed || !(inCrypt || job.data.preppedVampire)) {
      job.stage = "prep_combat";
      const prep = await questPrepCombatAtBank(bot, {
        bankTile: BANKS_2004.draynor.tile,
        required: [{ id: VS_STAKE_ID, qty: 1 }, { id: VS_HAMMER_ID, qty: 1 }, { id: VS_GARLIC_ID, qty: 1 }],
        optionalFood: 14,
        minFood: 4,
        keepIds: VS_KEEP_IDS,
        label: "Vampire Slayer (Count Draynor)"
      });
      if (prep === "ready")
        Object.assign(job.data, { preppedVampire: true, retreating: false });
      return prep === "missing_items" ? "abort_missing_items" : "in_progress";
    }

    job.stage = "slay_count_draynor";
    if (!inCrypt) {
      await vsUseCryptStairs(bot, true);
      return "in_progress";
    }
    const findCount = () => Npcs.query().name("Count Draynor").within(14).nearest();
    if (!findCount()) {
      if (!await questFitForFight(bot, { needs: 4, critical: [VS_STAKE_ID, VS_HAMMER_ID] })) { // the coffin wakes him
        Object.assign(job.data, { preppedVampire: false, retreating: true });
        return "in_progress";
      }
      const coffin = findQuestLoc({ ids: VS_COFFIN_IDS, tile: VS_COFFIN_TILE, tolerance: 4 });
      if (coffin && await interactAny(coffin, ["Open"]))
        await Execution.delayUntil(() => !!findCount(), 6000);
    }
    const fight = await questFightAndLoot(bot, {
      npcNames: ["Count Draynor"], anchorTile: VS_COFFIN_TILE, radius: 14,
      minFoodHp: 0.60, retreatHp: 0.25, needs: 0, label: "Count Draynor (lvl 34)"
    });
    if (fight === "retreat_low_hp")
      Object.assign(job.data, { preppedVampire: false, retreating: true });
    return "in_progress";
  },

  async onFinish(bot) {
    for (let i = 0; i < 6 && !await vsEnsureOutside(bot); i++)
      await Execution.delayTicks(1);
  }
};

// ----------------------------------------------------------------------------
// 4. Pirate's Treasure (2 QP) — Redbeard Frank -> smuggle Karamjan rum -> Blue Moon Inn chest -> Falador park
// ----------------------------------------------------------------------------
const PT_RUM_ID = 431;
const PT_KEY_ID = 432;
const PT_MESSAGE_ID = 433;
const PT_SPADE_ID = 952;
const PT_APRON_ID = 1005;
const PT_KEEP_IDS = [PT_RUM_ID, PT_KEY_ID, PT_MESSAGE_ID, PT_SPADE_ID, PT_APRON_ID, HQ_COINS_ID];
const PT_FRANK_TILE = new Tile(3053, 3251, 0);
const PT_ZAMBO_TILE = new Tile(2925, 3145, 0);
const PT_LUTHAS_TILE = new Tile(2938, 3154, 0);
const PT_LUTHAS_CRATE_TILE = new Tile(2943, 3150, 0);
const PT_LUTHAS_CRATE_ID = 2072;
const PT_WYDIN_TILE = new Tile(3013, 3206, 0);
const PT_WYDIN_DOOR = Object.freeze({ ids: [2069], tile: new Tile(3012, 3204, 0), tolerance: 1 });
const PT_WYDIN_CRATE = Object.freeze({ ids: [2071], tile: new Tile(3009, 3207, 0), tolerance: 0 });
const PT_BLUEMOON_STAIRS_F0 = new Tile(3227, 3393, 0);
const PT_BLUEMOON_STAIRS_F1 = new Tile(3230, 3394, 1);
const PT_CHEST_F1 = new Tile(3219, 3396, 1);
const PT_CHEST_ID = 2079;
const PT_DIG_TILE = new Tile(2999, 3383, 0);
const PT_OUTWARD_GP = 100; // boat there and the rum; Luthas pays for the boat back
const ptIsInWydinBack = (t) => !!t && (t.level ?? 0) === 0 && t.x >= 3009 && t.x <= 3011 && t.z >= 3204 && t.z <= 3209;
const ptIsInBlueMoonF1 = (t) => !!t && (t.level ?? 0) === 1 && t.x >= 3215 && t.x <= 3235 && t.z >= 3385 && t.z <= 3403;

// 1 needs the rum, 2 rum in Luthas's crate, 3 crate shipped to Wydin (all server stage 1), 4 key received, 5 message read.
const PT_JOURNAL_STAGES = [
  [5, /the note reads/],
  [4, /i have given the rum to redbeard frank/],
  [3, /crate has been shipped to|back room of his shop where the rum is hidden/],
  [2, /i have hidden my rum in the crate/],
  [1, /i have spoken to redbeard frank/]
];

// Wydin's back room door carries the player through, but only employees wearing the apron may enter.
async function ptUseWydinDoor(bot, job, goInside) {
  const passed = () => ptIsInWydinBack(localTile()) === goInside;
  await walkNear(new Tile(goInside ? 3012 : 3011, 3204, 0), 0, false);
  const door = findQuestLoc(PT_WYDIN_DOOR);
  if (door) {
    bot.status = "Pirate's Treasure: using Wydin's back room door";
    await interactAny(door, ["Open"]);
    await Execution.delayUntil(() => passed() || ChatDialog.isOpen(), 5000);
  }
  if (passed()) {
    questClearFailure(job.data, "Wydin's door");
    return;
  }
  const res = await advanceQuestDialog(bot, [], { label: "Wydin (door)" });
  if (/only employees/.test(hqDialogText(res)))
    job.data.hiredWydin = false;
  questNoteFailure(bot, job.data, "Wydin's door", "Pirate's Treasure Wydin's door");
}

async function ptDigTreasure(bot, job) {
  job.stage = "dig_falador_park";
  if (!await hqDescend(bot, ptIsInBlueMoonF1(localTile()) ? PT_BLUEMOON_STAIRS_F1 : null, PT_DIG_TILE))
    return "in_progress";
  if (!hqHas(PT_SPADE_ID))
    return await hqLoadout(bot, job, { required: [{ id: PT_SPADE_ID, qty: 1 }], bankTile: FALADOR_WEST_BANK, keepIds: PT_KEEP_IDS });
  if (!await hqMakeRoom(bot, 3, FALADOR_WEST_BANK, PT_KEEP_IDS))
    return "in_progress";
  if (!isWithinTile(PT_DIG_TILE, 0)) {
    await bot.safeWalkNear(PT_DIG_TILE, 0, "Falador park X");
    return "in_progress";
  }
  // A gardener within 10 tiles stops the dig and attacks, so he has to go first.
  if (Npcs.query().name("Gardener").within(10).nearest()) {
    await questFightAndLoot(bot, { npcNames: ["Gardener"], anchorTile: PT_DIG_TILE, radius: 11, needs: "nothing", label: "Gardener (lvl 3)" });
    return "in_progress";
  }
  bot.status = "Pirate's Treasure: digging";
  await interactAny(findQuestItem(PT_SPADE_ID), ["Dig"]);
  await Execution.delayTicks(8);
  job.journalDirty = true;
  return "in_progress";
}

async function ptOpenChest(bot, job) {
  if (hqHas(PT_MESSAGE_ID)) {
    job.stage = "read_message"; // the server only accepts the dig once it has been read
    if (await interactAny(findQuestItem(PT_MESSAGE_ID), ["Read"])) {
      await Execution.delayTicks(3);
      questSetProgress(job, 5);
    }
    return "in_progress";
  }
  if (!hqHas(PT_KEY_ID)) {
    if (!await hqDescend(bot, ptIsInBlueMoonF1(localTile()) ? PT_BLUEMOON_STAIRS_F1 : null, PT_FRANK_TILE))
      return "in_progress";
    const bankedId = [PT_MESSAGE_ID, PT_KEY_ID].find((id) => hqBanked(bot, id));
    if (bankedId) {
      job.stage = "fetch_banked_item";
      return await hqLoadout(bot, job, { required: [{ id: bankedId, qty: 1 }], bankTile: BANKS_2004.varrockWest.tile, keepIds: PT_KEEP_IDS });
    }
    job.stage = "replace_lost_key";
    if (!await hqMakeRoom(bot, 1, BANKS_2004.draynor.tile, PT_KEEP_IDS))
      return "in_progress";
    const res = await talkThrough(bot, "Redbeard Frank", PT_FRANK_TILE, [/anything for trade/i], { label: "Redbeard Frank (lost key)" });
    // He only keeps the key back once the message has been read.
    if (res.optionsPicked.length > 0 && !hqHas(PT_KEY_ID))
      questSetProgress(job, 5);
    return "in_progress";
  }
  job.stage = "open_bluemoon_chest";
  if (!ptIsInBlueMoonF1(localTile())) {
    await climbTransition(bot, {
      locNames: ["Staircase"], direction: "up", anchorTile: PT_BLUEMOON_STAIRS_F0,
      targetCheck: ptIsInBlueMoonF1, radius: 10, label: "Blue Moon Inn stairs"
    });
    return "in_progress";
  }
  if (await walkNear(PT_CHEST_F1, 0, false))
    await useItemOnQuestLoc(bot, PT_KEY_ID, (l) => l?.id === PT_CHEST_ID, PT_CHEST_F1, { label: "pirate chest", expectOutId: PT_MESSAGE_ID, timeoutMs: 9000 });
  return "in_progress";
}

async function ptRetrieveRum(bot, job) {
  job.stage = "retrieve_rum_wydin";
  if (isKaramjaTile(localTile())) {
    await bot.leaveKaramjaIfNeeded(PT_WYDIN_TILE);
    return "in_progress";
  }
  if (!Equipment.contains("White apron")) {
    if (!hqHas(PT_APRON_ID))
      return await hqLoadout(bot, job, { required: [{ id: PT_APRON_ID, qty: 1 }], bankTile: BANKS_2004.draynor.tile, keepIds: PT_KEEP_IDS });
    await Equipment.equip("White apron");
    await Execution.delayUntil(() => Equipment.contains("White apron"), 2500);
    return "in_progress";
  }
  if (ptIsInWydinBack(localTile())) {
    const crate = findQuestLoc(PT_WYDIN_CRATE);
    if (!crate || !await interactAny(crate, ["Search"]))
      return "in_progress";
    await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
    const res = await advanceQuestDialog(bot, [/^no\b/i], { label: "Wydin's crate" });
    // The banana offer comes after the rum, so without rum the crate is still on Karamja.
    if (res.optionsPicked.length > 0 && !hqHas(PT_RUM_ID)) {
      bot.log("Pirate's Treasure: no rum in Wydin's crate — it has not been shipped yet");
      job.data.rumNotShipped = true;
    }
    return "in_progress";
  }
  if (!await hqMakeRoom(bot, 1, BANKS_2004.draynor.tile, PT_KEEP_IDS))
    return "in_progress";
  if (!job.data.hiredWydin) {
    const res = await talkThrough(bot, "Wydin", PT_WYDIN_TILE, [/can i get a job here/i, /complete mess/i], { label: "Wydin" });
    if (/you're hired|tidy round the back now/.test(hqDialogText(res)))
      job.data.hiredWydin = true;
    return "in_progress";
  }
  if (!isWithinTile(PT_WYDIN_TILE, 6))
    await walkNear(PT_WYDIN_TILE, 2, false);
  await ptUseWydinDoor(bot, job, true);
  return "in_progress";
}

async function ptBuyRum(bot) {
  if (!isWithinTile(PT_ZAMBO_TILE, 6)) {
    await walkNear(PT_ZAMBO_TILE, 2, false);
    return;
  }
  bot.status = "Pirate's Treasure: buying Karamjan rum from Zambo";
  if (!Shop.isOpen()) {
    const zambo = Npcs.query().name("Zambo").withinOf(PT_ZAMBO_TILE, 10).nearest();
    if (zambo && await interactAny(zambo, ["Trade"]))
      await Execution.delayUntil(() => Shop.isOpen(), 3500);
  }
  if (!Shop.isOpen())
    return;
  await waitForShopStock(2500);
  await safeShopBuy("Karamjan rum", 1, [PT_RUM_ID]);
  try { await Shop.close(); } catch (err) { rethrowStop(err); bot.recordError("piratesTreasure:zamboShopClose", err); }
  await Execution.delayTicks(2);
}

// The customs officers confiscate rum, so it leaves Karamja in a crate of Luthas's bananas.
async function ptShipRum(bot, job, progress) {
  // Someone Wydin already employs reads "the rum is hidden in his back room" while it is still in this crate.
  const rumPacked = () => {
    questClearFailure(job.data, "stash rum");
    job.data.rumNotShipped = true;
    questSetProgress(job, 2);
  };

  if (!isKaramjaTile(localTile())) {
    job.stage = "sail_to_karamja";
    if (progress < 2 && invCoins() < PT_OUTWARD_GP)
      return await hqLoadout(bot, job, { required: [{ id: HQ_COINS_ID, qty: PT_OUTWARD_GP }], bankTile: BANKS_2004.draynor.tile, keepIds: PT_KEEP_IDS });
    if (!await hqMakeRoom(bot, 4, BANKS_2004.draynor.tile, PT_KEEP_IDS))
      return "in_progress";
    return await bot.stepTravelToKaramja(30) === "failed" ? "abort" : "in_progress";
  }

  if (progress >= 2) {
    job.stage = "ship_banana_crate";
    // The boat fare job picks ten bananas, packs them and collects Luthas's 30gp, which ships the crate.
    if (await bot.earnKaramjaBoatFare(invCoins() + 30) === "ready") {
      job.data.rumNotShipped = false;
      questSetProgress(job, 3);
    }
    return "in_progress";
  }
  if (!hqHas(PT_RUM_ID)) {
    job.stage = "buy_karamja_rum";
    if (invCoins() < 40)
      await bot.earnKaramjaBoatFare(40);
    else
      await ptBuyRum(bot);
    return "in_progress";
  }
  if (!job.data.hiredLuthas) {
    job.stage = "get_hired_luthas";
    const res = await talkThrough(bot, "Luthas", PT_LUTHAS_TILE, [/offer me employment/i, /another crate full/i, /what did i have to do again/i], { label: "Luthas" });
    if (/fill it up with bananas|another empty crate/.test(hqDialogText(res)))
      job.data.hiredLuthas = true;
    return "in_progress";
  }
  job.stage = "stash_rum";
  if (await useItemOnQuestLoc(bot, PT_RUM_ID, (l) => l?.id === PT_LUTHAS_CRATE_ID, PT_LUTHAS_CRATE_TILE, { label: "Luthas's crate", radius: 5 })) {
    bot.karamjaFare = null; // its banana count belongs to an earlier crate
    rumPacked();
  } else if (isWithinTile(PT_LUTHAS_CRATE_TILE, 5) && questNoteFailure(bot, job.data, "stash rum", "Pirate's Treasure rum crate") >= 3) {
    // Refused while employed: an earlier bottle is already in this crate or at Wydin's. Shipping covers both.
    rumPacked();
  }
  return "in_progress";
}

export const PIRATES_TREASURE_QUEST = {
  aioId: "piratestreasure",
  name: "Pirate's Treasure",
  allowCrossWwm: false,
  side: "east",

  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("piratestreasure");
    if (isQuestComplete(status))
      return "complete";

    const hasRum = hqHas(PT_RUM_ID);
    const progress = status === "not_started" ? 0
      : questProgress(job, PT_JOURNAL_STAGES, hqHas(PT_KEY_ID) || hqHas(PT_MESSAGE_ID) ? 4 : 1);

    if (ptIsInWydinBack(localTile()) && (hasRum || progress !== 3 || job.data.rumNotShipped)) {
      job.stage = "leave_wydin_back_room";
      await ptUseWydinDoor(bot, job, false);
      return "in_progress";
    }
    if (progress === 0) {
      job.stage = "start_frank";
      if (!await hqDescend(bot, null, PT_FRANK_TILE))
        return "in_progress";
      const res = await talkThrough(bot, "Redbeard Frank", PT_FRANK_TILE, [/in search of treasure/i], { label: "Redbeard Frank (start)" });
      if (res.talked)
        job.journalDirty = true;
      return "in_progress";
    }
    if (progress >= 5)
      return await ptDigTreasure(bot, job);
    if (progress === 4)
      return await ptOpenChest(bot, job);

    if (!await hqDescend(bot, null, PT_FRANK_TILE))
      return "in_progress";

    // Rum on the mainland has already been smuggled.
    if (!isKaramjaTile(localTile()) && (hasRum || hqBanked(bot, PT_RUM_ID))) {
      job.stage = "deliver_rum_frank";
      if (!hasRum)
        return await hqLoadout(bot, job, { required: [{ id: PT_RUM_ID, qty: 1 }], bankTile: BANKS_2004.draynor.tile, keepIds: PT_KEEP_IDS });
      // On foot: a teleport breaks the bottle.
      if (!isWithinTile(PT_FRANK_TILE, 8)) {
        await walkNear(PT_FRANK_TILE, 3, false);
        return "in_progress";
      }
      const res = await talkThrough(bot, "Redbeard Frank", PT_FRANK_TILE, [/thanks, i'll go and get it/i], { label: "Redbeard Frank (rum)" });
      if (hqHas(PT_KEY_ID))
        questSetProgress(job, 4);
      else if (res.talked)
        job.journalDirty = true;
      return "in_progress";
    }
    if (progress === 3 && !job.data.rumNotShipped)
      return await ptRetrieveRum(bot, job);
    return await ptShipRum(bot, job, progress);
  }
};

// ----------------------------------------------------------------------------
// 5. The Knight's Sword (1 QP, 12,725 Smithing XP) — Squire -> Reldo -> Thurgo -> portrait -> blurite sword
// ----------------------------------------------------------------------------
const KS_PORTRAIT_ID = 666;
const KS_SWORD_ID = 667;
const KS_BLURITE_ID = 668;
const KS_PIE_ID = 2325;
const KS_IRON_BAR_ID = 2351;
const KS_PICKAXE_IDS = TOOL_TIER_CATALOG.pickaxe.map((t) => t.id);
const KS_KEEP_IDS = [KS_PORTRAIT_ID, KS_SWORD_ID, KS_BLURITE_ID, KS_PIE_ID, KS_IRON_BAR_ID, ...KS_PICKAXE_IDS];
const KS_SQUIRE_TILE = new Tile(2977, 3343, 0);
const KS_RELDO_TILE = new Tile(3209, 3492, 0);
const KS_THURGO_TILE = new Tile(3000, 3144, 0);
const KS_ICE_LADDER_TOP = new Tile(3008, 3150, 0);
const KS_ICE_LADDER_BOT = new Tile(3008, 9550, 0);
const KS_BLURITE_TILE = new Tile(3050, 9567, 0);
const KS_BLURITE_ROCK_ID = 2110;
// Sir Vyvin's room: ladder to floor 1 of the east wing, staircase to floor 2, then a door.
const KS_LADDER_F0 = new Tile(2994, 3340, 0);
const KS_LADDER_F1 = new Tile(2994, 3340, 1);
const KS_STAIRS_F1 = new Tile(2984, 3340, 1);
const KS_STAIRS_F2 = new Tile(2984, 3340, 2);
const KS_CUPBOARD_STAND = new Tile(2984, 3335, 2);
const KS_CUPBOARD_TILE = new Tile(2984, 3336, 2);
const KS_CUPBOARD_SHUT_ID = 2271;
const KS_CUPBOARD_OPEN_ID = 2272;
const ksIsInIceDung = (t) => !!t && t.z >= 9530 && t.z <= 9610 && t.x >= 2980 && t.x <= 3070;
const ksIsInEastWing = (t) => !!t && (t.level === 1 || t.level === 2) && t.x >= 2980 && t.x <= 2998 && t.z >= 3331 && t.z <= 3350;

// Server stages (quest_squire.constant).
const KS_JOURNAL_STAGES = [
  [6, /to make a replica sword he will need|should return it to the squire/],
  [5, /told me about a portrait/],
  [4, /needs a picture of the sword before he can help/],
  [3, /he will help me now i have gained his trust/],
  [2, /reldo couldn't give me much information/],
  [1, /suggests i speak to reldo/]
];
const KS_TALK_STAGES = [
  [/need to get me some stuff|finding those sword materials|dwarf who will make the sword/, 6],
  [/small portrait of sir vyvin's father|didn't get the picture yet|take it to the dwarf now/, 5],
  [/ask his squire and see if i can find one|got a picture of the sword for me yet/, 4],
  [/that was good pie|i hope he will help me now/, 3],
  [/really like redberry pie|no, i don't do that anymore/, 2],
  [/best place to start should be with reldo|doesn't appear to be interested|looking for imcando dwarves/, 1]
];

async function ksClimbLadder(bot, direction, anchorTile, locNames, level, label) {
  await climbTransition(bot, { locNames, direction, anchorTile, targetCheck: (t) => (t?.level ?? 0) === level, radius: 2, label });
}

// To street level from the ice dungeon, the castle or any other upper floor. True once there.
async function ksEnsureGround(bot, dest) {
  const here = localTile();
  if (ksIsInIceDung(here)) {
    await climbTransition(bot, { locNames: ["Ladder"], direction: "up", anchorTile: KS_ICE_LADDER_BOT, targetCheck: (t) => !ksIsInIceDung(t), radius: 4, label: "Asgarnian Ice Dungeon ladder" });
    return false;
  }
  if (!ksIsInEastWing(here))
    return await hqDescend(bot, null, dest);
  if (here.level === 2)
    await ksClimbLadder(bot, "down", KS_STAIRS_F2, ["Staircase"], 1, "White Knights' Castle stairs");
  else
    await ksClimbLadder(bot, "down", KS_LADDER_F1, ["Ladder"], 0, "White Knights' Castle ladder");
  return false;
}

async function ksTalk(bot, job, npc, tile, matchers = []) {
  if (!await ksEnsureGround(bot, tile))
    return;
  hqSyncFromTalk(job, await talkThrough(bot, npc, tile, matchers, { label: npc }), KS_TALK_STAGES);
}

async function ksStealPortrait(bot, job) {
  const here = localTile();
  if (!ksIsInEastWing(here)) {
    if (await ksEnsureGround(bot, KS_LADDER_F0) && await hqMakeRoom(bot, 1, BANKS_2004.faladorEast.tile, KS_KEEP_IDS))
      await ksClimbLadder(bot, "up", KS_LADDER_F0, ["Ladder"], 1, "White Knights' Castle ladder");
    return;
  }
  if (here.level === 1) {
    await ksClimbLadder(bot, "up", KS_STAIRS_F1, ["Staircase"], 2, "White Knights' Castle stairs");
    return;
  }
  if (!await walkNear(KS_CUPBOARD_STAND, 0, false)) {
    questNoteFailure(bot, job.data, "Vyvin's room", "Knight's Sword Sir Vyvin's room");
    return;
  }
  // He stops the search while he stands next to us; he wanders, so just wait.
  if (Npcs.query().name("Sir Vyvin").within(1).nearest()) {
    bot.status = "Knight's Sword: waiting for Sir Vyvin to walk away from his cupboard";
    await Execution.delayTicks(2);
    return;
  }
  const cupboard = (id) => findQuestLoc({ ids: [id], tile: KS_CUPBOARD_TILE, tolerance: 1 });
  const shut = cupboard(KS_CUPBOARD_SHUT_ID);
  if (shut) {
    bot.status = "Knight's Sword: opening Sir Vyvin's cupboard";
    await interactAny(shut, ["Open"]);
    await Execution.delayUntil(() => !!cupboard(KS_CUPBOARD_OPEN_ID), 3000);
    return;
  }
  const open = cupboard(KS_CUPBOARD_OPEN_ID);
  if (!open || !await interactAny(open, ["Search"]))
    return;
  await Execution.delayUntil(() => ChatDialog.isOpen() || hqHas(KS_PORTRAIT_ID), 3500);
  const res = await advanceQuestDialog(bot, [], { label: "Sir Vyvin's cupboard" });
  // "Junk" means the Squire has not mentioned the portrait yet (or that it is in the bank).
  if (/load of junk/.test(hqDialogText(res)) && !hqHas(KS_PORTRAIT_ID))
    questSetProgress(job, 4);
}

function ksHoldsPickaxe() {
  const level = Skills.level("mining");
  return TOOL_TIER_CATALOG.pickaxe.some((t) => level >= t.req && (hqHas(t.id) || Equipment.contains(t.name)));
}

async function ksMineBlurite(bot, job) {
  job.stage = "mine_blurite";
  if (!ksIsInIceDung(localTile())) {
    if (!await ksEnsureGround(bot, KS_ICE_LADDER_TOP))
      return "in_progress";
    if (!ksHoldsPickaxe()) {
      await bot.ensureTool("pickaxe");
      return "in_progress";
    }
    if (!job.data.preppedIce) {
      if (!await hqMakeRoom(bot, 1, FALADOR_WEST_BANK, KS_KEEP_IDS))
        return "in_progress";
      const prep = await ensureQuestLoadout(bot, { required: [{ id: KS_IRON_BAR_ID, qty: 2 }], optionalFood: 14, bankTile: FALADOR_WEST_BANK, keepIds: KS_KEEP_IDS });
      if (prep === "ready")
        job.data.preppedIce = true;
      return prep === "missing_items" ? "abort_missing_items" : "in_progress";
    }
    await climbTransition(bot, { locNames: ["Ladder"], direction: "down", anchorTile: KS_ICE_LADDER_TOP, targetCheck: ksIsInIceDung, radius: 4, label: "Asgarnian Ice Dungeon ladder" });
    return "in_progress";
  }
  // Level 53 ice giants guard the rock.
  const outOfFood = Skills.hpFraction() < 0.35 && !bot.heldFood();
  if (outOfFood || !ksHoldsPickaxe()) {
    job.data.preppedIce = false;
    await ksEnsureGround(bot, KS_ICE_LADDER_TOP);
    return "in_progress";
  }
  if (invFree() === 0) {
    const bite = bot.heldFood();
    if (bite) {
      await bite.interact("Eat");
      await Execution.delayTicks(3);
    }
  }
  if (!isWithinTile(KS_BLURITE_TILE, 8)) {
    await walkNear(KS_BLURITE_TILE, 2, false);
    return "in_progress";
  }
  // By id: the ordinary rocks here are called "Rocks" too.
  const rock = findQuestLoc({ ids: [KS_BLURITE_ROCK_ID] });
  if (rock) {
    bot.status = "Knight's Sword: mining blurite";
    await interactAny(rock, ["Mine"]);
    await Execution.delayUntil(() => hqHas(KS_BLURITE_ID) || Skills.hpFraction() < 0.5, 9000);
  } else {
    await Execution.delayTicks(3);
  }
  return "in_progress";
}

// Stage 6: Thurgo needs one blurite ore and two iron bars, the Squire needs the sword in the pack.
async function ksMakeSword(bot, job) {
  if (hqHas(KS_SWORD_ID)) {
    job.stage = "deliver_squire";
    await ksTalk(bot, job, "Squire", KS_SQUIRE_TILE);
    return "in_progress";
  }
  if (Equipment.contains("Blurite sword")) {
    job.stage = "unequip_sword";
    if (await hqMakeRoom(bot, 1, BANKS_2004.faladorEast.tile, KS_KEEP_IDS))
      await Equipment.unequip("Blurite sword");
    return "in_progress";
  }
  if (hqBanked(bot, KS_SWORD_ID)) {
    job.stage = "fetch_banked_sword";
    if (!await ksEnsureGround(bot, FALADOR_WEST_BANK))
      return "in_progress";
    return await hqLoadout(bot, job, { required: [{ id: KS_SWORD_ID, qty: 1 }], bankTile: FALADOR_WEST_BANK, keepIds: KS_KEEP_IDS });
  }
  if (!hqHas(KS_BLURITE_ID) && !hqBanked(bot, KS_BLURITE_ID))
    return await ksMineBlurite(bot, job);
  if (!hqHas(KS_BLURITE_ID) || invCountById(KS_IRON_BAR_ID) < 2) {
    job.stage = "fetch_sword_materials";
    if (!await ksEnsureGround(bot, FALADOR_WEST_BANK))
      return "in_progress";
    return await hqLoadout(bot, job, { required: [{ id: KS_BLURITE_ID, qty: 1 }, { id: KS_IRON_BAR_ID, qty: 2 }], bankTile: FALADOR_WEST_BANK, keepIds: KS_KEEP_IDS });
  }
  job.stage = "thurgo_forge_sword";
  await ksTalk(bot, job, "Thurgo", KS_THURGO_TILE);
  return "in_progress";
}

export const KNIGHTS_SWORD_QUEST = {
  aioId: "knightssword",
  name: "The Knight's Sword",
  allowCrossWwm: false,
  side: "east",

  async step(bot, job) {
    if (await sustainQuestHp(bot, 0.65))
      return "in_progress";
    const status = bot.liveQuestStatusByAioId("knightssword");
    if (isQuestComplete(status))
      return "complete";

    if (status === "not_started") {
      job.stage = "start_squire";
      await ksTalk(bot, job, "Squire", KS_SQUIRE_TILE, [/how is life as a squire/i, /i can make a new sword/i, /would these dwarves make another/i, /give it a go/i]);
      return "in_progress";
    }

    const floor = hqHas(KS_SWORD_ID) || hqHas(KS_BLURITE_ID) ? 6 : hqHas(KS_PORTRAIT_ID) ? 5 : 1;
    const progress = questProgress(job, KS_JOURNAL_STAGES, floor);

    if (progress >= 6)
      return await ksMakeSword(bot, job);

    if (progress === 5) {
      if (hqHas(KS_PORTRAIT_ID)) {
        job.stage = "deliver_portrait_thurgo";
        await ksTalk(bot, job, "Thurgo", KS_THURGO_TILE);
      } else if (hqBanked(bot, KS_PORTRAIT_ID)) {
        // The cupboard stays empty while a portrait is in the bank.
        job.stage = "fetch_banked_portrait";
        if (await ksEnsureGround(bot, FALADOR_WEST_BANK))
          return await hqLoadout(bot, job, { required: [{ id: KS_PORTRAIT_ID, qty: 1 }], bankTile: FALADOR_WEST_BANK, keepIds: KS_KEEP_IDS });
      } else {
        job.stage = "steal_portrait";
        await ksStealPortrait(bot, job);
      }
      return "in_progress";
    }

    if (progress === 4) {
      // The cupboard only gives the portrait up after the Squire has mentioned it.
      job.stage = "ask_squire_picture";
      await ksTalk(bot, job, "Squire", KS_SQUIRE_TILE);
      return "in_progress";
    }
    if (progress === 3) {
      job.stage = "ask_thurgo_sword";
      await ksTalk(bot, job, "Thurgo", KS_THURGO_TILE);
      return "in_progress";
    }
    if (progress === 2) {
      if (!hqHas(KS_PIE_ID)) {
        job.stage = "bank_pie";
        if (!await ksEnsureGround(bot, FALADOR_WEST_BANK))
          return "in_progress";
        return await hqLoadout(bot, job, { required: [{ id: KS_PIE_ID, qty: 1 }], bankTile: FALADOR_WEST_BANK, keepIds: KS_KEEP_IDS });
      }
      job.stage = "give_thurgo_pie";
      await ksTalk(bot, job, "Thurgo", KS_THURGO_TILE, [/redberry pie/i]);
      return "in_progress";
    }

    job.stage = "talk_reldo";
    if (!await ksEnsureGround(bot, KS_RELDO_TILE))
      return "in_progress";
    const res = await talkThrough(bot, "Reldo", KS_RELDO_TILE, [/imcando dwarves/i, /what do you do/i], { label: "Reldo (Varrock Library)" });
    if (res.optionsPicked.some((o) => /what do you do/i.test(o)))
      questSetProgress(job, 2); // he only drops the Imcando option once he has answered it
    else
      hqSyncFromTalk(job, res, KS_TALK_STAGES);
    return "in_progress";
  }
};
