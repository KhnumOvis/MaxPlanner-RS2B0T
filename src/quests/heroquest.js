// src/quests/heroquest.js: Heroes' Quest — 1 QP, xp in twelve skills and the Heroes' Guild, done by two of our own bots
// Facts from the 289 server scripts (quest_hero, achietties, straven, katrine, alfonse, gerrant, jail_doors, velrak,
// lavafish, white_wolf_mountain, monk_of_entrana, the grip, jailer and fire_bird drop tables) and the maps; tiles of the
// Brimhaven pockets from the client's own quest definition (checked against the m43_49 locs). Not yet run against a server.
// The armband needs both gangs (activities/quests/questPartner.js): the Black Arm bot gets into Scarface Pete's mansion as
// Hartigen and hands Grip's spare key (tradeable) to the Phoenix bot, which shoots Grip through the arrow slit while the
// Black Arm bot walks him there with the drinks cabinet; Grip's keyring (untradeable, dropped for both) opens the
// treasure room, whose chest gives two candlesticks, one for each gang. Then each bot alone: a lava eel from the
// Taverley deep dungeon (jail key, Velrak's dusty key, an oily rod) and a firebird feather on Entrana with the Ice
// Queen's gloves (the only thing the monks let on board besides food and coins).
import { ChatDialog, Execution, Game, GroundItems, Npcs, Reachability, Shop, Skills, Tile, Locs } from "@rs2b0t/api";
import { getTileCoords, interactAny, invCoins, invCountById, invFree, isEntranaTile, isKaramjaTile, isMountainTunnelTile, isSameSideOfMountain, isWithinTile, localTile, planarDist, safeShopBuy, waitForShopStock } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004, COOK_SPOTS } from "../data/world.js";
import { PROTECT_MELEE, ensureQuestLoadout, findQuestItem, findQuestLoc, questCloseWindow, questFightAndLoot, questLootGroundItems, questMainModal, questPrepCombatAtBank, questStripGearAtBank, questTravel, readQuestJournal, sustainQuestHp } from "./helpers.js";
import { ardBox, ardMakeRoom, ardPass, ardReadDialog, ardTalk, ardUseLoc, ardWear, ardWorn } from "./p2pArdougne.js";
import { soaLeave, soaPocket, soaToHq } from "./shieldofarrav.js";

const HERO = "heroquest";

// ---- Items ----
const HERO_MISC_KEY = 1586, HERO_KEYRING = 1588, HERO_PAPERS = 1584, HERO_CANDLE = 1577, HERO_ARMBAND = 1579;
const HERO_PLATEBODY = 1125, HERO_PLATELEGS = 1077, HERO_HELM = 1165;
const HERO_BOWS = [861, 859, 857, 855, 853, 851, 849, 847, 845, 843, 841, 839]; // best first
const HERO_BOW_LEVEL = { 861: 50, 859: 50, 857: 40, 855: 40, 853: 30, 851: 30, 849: 20, 847: 20, 845: 5, 843: 5, 841: 1, 839: 1 };
const HERO_ARROWS = [884, 882]; // iron, bronze: every bow fires them
const HERO_GLOVES = 1580, HERO_FEATHER = 1583;
const HERO_SLIME = 1581, HERO_OIL = 1582, HERO_OILY_ROD = 1585, HERO_ROD = 307, HERO_BAIT = 313;
const HERO_GRIMY = 205, HERO_HERB = 255, HERO_UNF = 97, HERO_VIAL = 227;
const HERO_RAW_EEL = 2148, HERO_EEL = 2149;
const HERO_JAIL_KEY = 1591, HERO_DUSTY_KEY = 1590;
const HERO_PICKAXES = [1275, 1271, 1273, 1269, 1267, 1265];
const HERO_COINS = 995;
const HERO_TRADE_ORDER = [HERO_MISC_KEY, HERO_CANDLE];
const HERO_KEEP = [HERO_MISC_KEY, HERO_KEYRING, HERO_PAPERS, HERO_CANDLE, HERO_ARMBAND, HERO_PLATEBODY, HERO_PLATELEGS, HERO_HELM, HERO_GLOVES, HERO_FEATHER,
  HERO_SLIME, HERO_OIL, HERO_OILY_ROD, HERO_ROD, HERO_BAIT, HERO_GRIMY, HERO_HERB, HERO_UNF, HERO_VIAL, HERO_RAW_EEL, HERO_EEL, HERO_JAIL_KEY, HERO_DUSTY_KEY, HERO_COINS, ...HERO_PICKAXES];

// ---- Places ----
const HERO_ACHIETTIES = new Tile(2903, 3510, 0);
const HERO_KATRINE = new Tile(3186, 3385, 0);
const HERO_STRAVEN = new Tile(3246, 9780, 0);
export const HERO_MEET = new Tile(2793, 3180, 0); // Brimhaven street south of the Shrimp and Parrot; no bank on Brimhaven
const HERO_LOWE = { npc: "Lowe", tile: new Tile(3232, 3423, 0) };
const HERO_HORVIK = { npc: "Horvik", tile: new Tile(3229, 3438, 0) };
const HERO_LOUIE = { npc: "Louie Legs", tile: new Tile(3315, 3175, 0) };
const HERO_VALAINE = { npc: "Valaine", tile: new Tile(3193, 3361, 1) }; // Champions' Guild, first floor (stairs 1722 at 3188,3355)
const HERO_CHAMPIONS_STAIRS = new Tile(3189, 3356, 0);
const HERO_GERRANT = new Tile(3013, 3225, 0);
// Brimhaven: Shrimp and Parrot (Alfonse, kitchen door 2628, Charlie, panel 2629), Mr Olbors' garden, the yard, the side
// door 2622 into the side room with the arrow slit (snipable_wall 2780,3198), Garv's door 2627, Grip, the drinks cabinet
// 2635/2636 (2775,3196), the treasure door 2621 (2764,3197) and the chest 2632/2633 (2766,3199); Grubor's door 2626 and Trobert.
const HERO_ALFONSE = new Tile(2793, 3188, 0);
const HERO_KDOOR_OUT = new Tile(2788, 3189, 0);
const HERO_KDOOR_IN = new Tile(2788, 3190, 0);
const HERO_CHARLIE = new Tile(2790, 3191, 0);
const HERO_PANEL_K = new Tile(2787, 3190, 0);
const HERO_PANEL_G = new Tile(2786, 3190, 0);
const HERO_YARD = new Tile(2781, 3196, 0);
const HERO_SLIT = new Tile(2780, 3198, 0);
const HERO_SIDE_ROOM = new Tile(2781, 3197, 0);
const HERO_GRUBOR_OUT = new Tile(2810, 3170, 0);
const HERO_GRUBOR_IN = new Tile(2811, 3170, 0);
const HERO_TROBERT = new Tile(2806, 3174, 0);
const HERO_GARV_OUT = new Tile(2774, 3187, 0);
const HERO_GARV_IN = new Tile(2774, 3188, 0);
const HERO_GRIP = new Tile(2774, 3192, 0);
const HERO_CABINET = new Tile(2775, 3197, 0);
const HERO_LURE_ROW = 3198; // summon_grip walks him to 2777,3198
const HERO_TDOOR_OUT = new Tile(2763, 3197, 0);
const HERO_TDOOR_IN = new Tile(2764, 3197, 0);
const HERO_CHEST = new Tile(2766, 3198, 0);
// Taverley dungeon: ladder down by 2884,3397, chaos druids, the Jailer (2933,9693) by Velrak's cell (door 2631 at
// 2931,9690), the deep dungeon gate 2623 (2924,9803) and the lava spots (2889-2891,9766).
const HERO_TAV_LADDER = new Tile(2884, 3398, 0);
const HERO_TAV_BOTTOM = new Tile(2884, 9798, 0);
const HERO_DRUIDS = new Tile(2932, 9849, 0);
const HERO_JAILER = new Tile(2932, 9693, 0);
const HERO_JDOOR_OUT = new Tile(2931, 9690, 0);
const HERO_JDOOR_IN = new Tile(2931, 9689, 0);
const HERO_VELRAK = new Tile(2931, 9685, 0);
const HERO_GATE_OUT = new Tile(2924, 9803, 0);
const HERO_GATE_IN = new Tile(2923, 9803, 0);
const HERO_LAVA = new Tile(2890, 9767, 0);
// The Ice Queen: past the rockslide 2634 at 2838,3517 (Mining 50 and a pickaxe), a plateau of cellar ladders, and her
// cellar under it at 2866,9956. Which ladder leads there is found by trying them (see heroIceWalk).
const HERO_ROCKSLIDE = new Tile(2840, 3517, 0); // east side; the plateau is west of it
const HERO_QUEEN = new Tile(2866, 9956, 0);
const HERO_MONK = new Tile(3048, 3236, 0);
const HERO_FIREBIRD = new Tile(2847, 3386, 0);

const heroInKitchen = ardBox(2787, 2799, 3190, 3192, 0);
const heroInGarden = (t) => ardBox(2783, 2784, 3188, 3189, 0)(t) || (ardBox(2783, 2788, 3190, 3199, 0)(t) && !heroInKitchen(t));
const heroInYard = ardBox(2780, 2782, 3193, 3196, 0);
const heroInSide = ardBox(2780, 2782, 3197, 3198, 0);
const heroInTreasure = ardBox(2764, 2769, 3196, 3199, 0);
const heroInStore = ardBox(2770, 2772, 3196, 3198, 0);
const heroInMansion = (t) => !heroInTreasure(t) && !heroInStore(t) && (ardBox(2767, 2779, 3188, 3199, 0)(t) || (ardBox(2759, 2766, 3188, 3199, 0)(t) && !heroInTreasure(t)));
const heroInHideout = (t) => ardBox(2811, 2815, 3167, 3178, 0)(t) || ardBox(2805, 2810, 3171, 3178, 0)(t);
const heroInTaverley = (t) => ardBox(2820, 2950, 9600, 9900, 0)(t) && !isMountainTunnelTile(t); // not the dwarves' tunnel
const heroInCell = ardBox(2928, 2934, 9683, 9689, 0);
const heroInDeep = (t) => !isMountainTunnelTile(t) && ardBox(2817, 2880, 9761, 9854, 0)(t) || ardBox(2817, 2914, 9761, 9793, 0)(t) || ardBox(2888, 2923, 9769, 9816, 0)(t) || ardBox(2881, 2882, 9802, 9808, 0)(t);
const heroInIce = ardBox(2810, 2890, 9900, 9990, 0);
export function heroPocket(t = localTile()) {
  return heroInTreasure(t) ? "treasure" : heroInMansion(t) ? "mansion" : heroInSide(t) ? "side" : heroInYard(t) ? "yard" : heroInGarden(t) ? "garden"
    : heroInKitchen(t) ? "kitchen" : heroInHideout(t) ? "hideout" : heroInCell(t) ? "cell" : heroInDeep(t) ? "deep" : heroInTaverley(t) ? "taverley"
      : heroInIce(t) ? "ice" : soaPocket(t) !== "world" ? "varrock_hideout" : isEntranaTile(t) ? "entrana" : "world";
}

const heroOwned = (bot, id) => invCountById(id) + (bot.cachedBankOnly?.get(id) ?? 0) + (ardWorn(id) ? 1 : 0);
const heroOwnedAny = (bot, ids) => ids.find((id) => heroOwned(bot, id) > 0) ?? null;

// ---- Journal (hero_journal.rs2) ----
export function heroJournal(raw) {
  const t = String(raw ?? "").toLowerCase().replace(/@[a-z0-9]{3}@/g, "").replace(/[|\s]+/g, " ");
  const s = /quest complete/.test(t) ? 15
    : /she gave me a master thieves armband/.test(t) ? 13
    : /he gave me a master thieves armband/.test(t) ? 6
    : /after rewarding the other player/.test(t) ? 12
    : /i can move around the hideout, but now i need grips keys/.test(t) ? 11
    : /now i need to find out how to get into the treasure room/.test(t) ? 10
    : /i need to disguise myself as hartigen/.test(t) ? 9
    : /i should speak to other gang members here for help/.test(t) ? 8
    : /i should use the password she gave me at brimhaven/.test(t) ? 7
    : /as soon as they have given me my candlestick/.test(t) ? 5
    : /maybe another player can help me get through this door/.test(t) ? 4
    : /he said i should speak to charlie round the back/.test(t) ? 3
    : /i should use the password he gave me at brimhaven/.test(t) ? 2
    : /achietties will let me into the heroes' guild/.test(t) ? 1 : 0;
  const gang = /the phoenix gang can help me/.test(t) || (s >= 2 && s <= 6) ? "phoenix"
    : /the black arm gang can help me/.test(t) || (s >= 7 && s <= 13) ? "blackarm" : null;
  return { s, gang, read: t.length > 0 };
}

const heroArmbandStage = (J) => J.s === 6 || J.s === 13;

// ---- Small steps ----
async function heroRead(bot, job, matchers = []) {
  if (questMainModal() !== -1)
    questCloseWindow(bot);
  if (ChatDialog.isOpen())
    await ardReadDialog(bot, job, matchers, { label: "Heroes' Quest" });
}

async function heroLadder(bot, job, { tile, op, label, done, nameRe = /^ladder$/i }) {
  await ardUseLoc(bot, job, { loc: { nameRe, tile, tolerance: 3 }, stand: tile, op, label, radius: 3, waitMs: 6000, done });
  return done();
}

// One step towards the open street from any pocket of this quest. True once outside all of them.
async function heroLeave(bot, job) {
  const where = heroPocket();
  job.stage = `leave_${where}`;
  const t = localTile();
  switch (where) {
    case "treasure": await ardPass(bot, job, { loc: { ids: [2621] }, stand: HERO_TDOOR_IN, label: "treasure room door", radius: 0, done: (x) => !heroInTreasure(x) }); break;
    case "mansion": await ardPass(bot, job, { loc: { ids: [2627] }, stand: HERO_GARV_IN, label: "Garv's door", done: (x) => !heroInMansion(x) }); break;
    case "side": await ardPass(bot, job, { loc: { ids: [2622] }, stand: HERO_SIDE_ROOM, label: "side door", radius: 0, done: (x) => !heroInSide(x) }); break;
    case "yard":
    case "garden":
      if (where === "yard" || !isWithinTile(HERO_PANEL_G, 1))
        await bot.safeWalkNear(HERO_PANEL_G, 0, "the panel");
      else
        await ardUseLoc(bot, job, { loc: { ids: [2629] }, stand: HERO_PANEL_G, op: "Push", label: "kitchen panel", radius: 0, done: () => heroInKitchen(localTile()) });
      break;
    case "kitchen": await ardPass(bot, job, { loc: { ids: [2628] }, stand: HERO_KDOOR_IN, label: "kitchen door", done: (x) => !heroInKitchen(x) }); break;
    case "hideout": await ardPass(bot, job, { loc: { ids: [2626] }, stand: HERO_GRUBOR_IN, label: "Grubor's door", radius: 0, done: (x) => !heroInHideout(x) }); break;
    case "cell": await ardPass(bot, job, { loc: { ids: [2631], tile: new Tile(2931, 9690, 0), tolerance: 0 }, stand: HERO_JDOOR_IN, label: "Velrak's cell door", radius: 0, done: (x) => !heroInCell(x) }); break;
    case "deep": await ardPass(bot, job, { loc: { ids: [2623] }, stand: HERO_GATE_IN, label: "deep dungeon gate", radius: 0, done: (x) => !heroInDeep(x) }); break;
    case "taverley": await heroLadder(bot, job, { tile: HERO_TAV_BOTTOM, op: "Climb-up", label: "Taverley dungeon ladder", done: () => !heroInTaverley(localTile()) }); break;
    case "ice": await heroIceOut(bot, job); break;
    case "varrock_hideout": await soaLeave(bot, job); break;
    case "entrana": await bot.leaveEntranaIfNeeded(HERO_MONK); break;
    default: break;
  }
  if (getTileCoords(t) && heroPocket() === where)
    job.data.leaveFails = (job.data.leaveFails ?? 0) + 1;
  else
    job.data.leaveFails = 0;
  return heroPocket() === "world";
}

// Room in the pack, everything but this quest's items banked at the nearest bank of our side.
async function heroRoom(bot, slots) {
  if (invFree() >= slots)
    return true;
  const bank = bot.resolveNearestBank(true)?.tile ?? BANKS_2004.varrockEast.tile;
  return await ardMakeRoom(bot, slots, bank, HERO_KEEP);
}

async function heroFetch(bot, job, required, food = 0) {
  job.stage = `fetch_${required.map((r) => r.id).join("_")}`;
  if (heroPocket() !== "world") {
    await heroLeave(bot, job);
    return false;
  }
  if (isKaramjaTile(localTile())) { // no bank on the island
    await questTravel(bot, BANKS_2004.draynor.tile, 6, "the mainland bank");
    return false;
  }
  const res = await ensureQuestLoadout(bot, { required, optionalFood: food, keepIds: HERO_KEEP });
  if (res === "missing_items")
    job.data.missing = required.map((r) => r.id).join(",");
  return res === "ready";
}

// Buys what is missing in one shop. Coins come from the bank first.
async function heroBuy(bot, job, shop, wants) {
  const short = wants.filter(([id, qty]) => invCountById(id) < qty);
  if (!short.length)
    return true;
  const cost = short.reduce((s, [, qty, , price]) => s + qty * price, 0);
  if (invCoins() < cost) {
    await heroFetch(bot, job, [{ id: HERO_COINS, qty: cost }]);
    return false;
  }
  if (!await heroRoom(bot, short.length + 1))
    return false;
  job.stage = `shop_${shop.npc.replace(/\W+/g, "_").toLowerCase()}`;
  if (shop.tile.level === 1 && (localTile()?.level ?? 0) === 0) {
    if (!isWithinTile(HERO_CHAMPIONS_STAIRS, 4))
      await bot.safeWalkNear(HERO_CHAMPIONS_STAIRS, 2, "Champions' Guild stairs");
    else
      await ardUseLoc(bot, job, { loc: { ids: [1722], tile: new Tile(3188, 3355, 0), tolerance: 1 }, stand: HERO_CHAMPIONS_STAIRS, op: "Climb-up", label: "Champions' Guild stairs", radius: 3, done: () => (localTile()?.level ?? 0) === 1 });
    return false;
  }
  if (!await questTravel(bot, shop.tile, 5, shop.npc))
    return false;
  if (!await bot.openShopVendor({ npc: shop.npc, tile: shop.tile, openViaTalkOptions: [/^yes please/i] })) {
    job.data.shopFails = (job.data.shopFails ?? 0) + 1;
    return false;
  }
  await waitForShopStock();
  for (const [id, qty, name] of short)
    await safeShopBuy(name, qty - invCountById(id), [id]);
  await Shop.close();
  return short.every(([id, qty]) => invCountById(id) >= qty);
}

async function heroDownFromShop(bot, job) {
  if ((localTile()?.level ?? 0) === 1 && isWithinTile(HERO_VALAINE.tile, 12))
    await ardUseLoc(bot, job, { loc: { ids: [1723], tile: new Tile(3188, 3355, 1), tolerance: 1 }, stand: new Tile(3189, 3356, 1), op: "Climb-down", label: "Champions' Guild stairs", radius: 3, done: () => (localTile()?.level ?? 1) === 0 });
}

// ---- Phoenix side of the armband ----
function heroBow(bot) {
  return HERO_BOWS.find((id) => Skills.level("ranged") >= HERO_BOW_LEVEL[id] && heroOwned(bot, id) > 0) ?? null;
}

async function heroSnipeKit(bot, job) {
  const bow = heroBow(bot);
  const arrows = HERO_ARROWS.reduce((s, id) => s + heroOwned(bot, id), 0);
  if (!bow || arrows < 60) {
    await heroBuy(bot, job, HERO_LOWE, [...(bow ? [] : [[841, 1, "Shortbow", 60]]), ...(arrows < 60 ? [[884, 120, "Iron arrow", 4]] : [])]);
    return false;
  }
  if (!ardWorn(bow) && invCountById(bow) === 0)
    return await heroFetch(bot, job, [{ id: bow, qty: 1 }, { id: 884, qty: 60, anyOf: HERO_ARROWS }]) && false;
  if (!HERO_ARROWS.some((id) => ardWorn(id) || invCountById(id) >= 30))
    return await heroFetch(bot, job, [{ id: 884, qty: 60, anyOf: HERO_ARROWS }]) && false;
  return true;
}

async function heroWearBow(bot) {
  const bow = heroBow(bot);
  if (!bow)
    return false;
  if (!ardWorn(bow) && (invFree() < 2 || !await ardWear(bow)))
    return false;
  const arrow = HERO_ARROWS.find((id) => ardWorn(id)) ?? HERO_ARROWS.find((id) => invCountById(id) > 0);
  return !!arrow && (ardWorn(arrow) || await ardWear(arrow));
}

// Kitchen, panel, garden, yard, the side door with Grip's spare key. True once in the side room.
async function heroToSideRoom(bot, job) {
  const where = heroPocket();
  if (where === "side")
    return true;
  if (where === "yard") {
    job.stage = "side_door";
    await ardUseLoc(bot, job, { loc: { ids: [2622] }, stand: HERO_YARD, itemId: HERO_MISC_KEY, label: "side door", radius: 1, done: () => heroInSide(localTile()) });
    return false;
  }
  if (where === "garden") {
    await bot.safeWalkNear(HERO_YARD, 0, "the yard");
    return false;
  }
  if (where === "kitchen") {
    job.stage = "kitchen_panel";
    await ardUseLoc(bot, job, { loc: { ids: [2629] }, stand: HERO_PANEL_K, op: "Push", label: "kitchen panel", radius: 0, done: () => heroInGarden(localTile()) });
    return false;
  }
  await heroToKitchen(bot, job);
  return false;
}

async function heroToKitchen(bot, job) {
  if (heroPocket() !== "world") {
    await heroLeave(bot, job);
    return false;
  }
  job.stage = "kitchen_door";
  if (!await questTravel(bot, HERO_KDOOR_OUT, 3, "the Shrimp and Parrot"))
    return false;
  await ardPass(bot, job, { loc: { ids: [2628] }, stand: HERO_KDOOR_OUT, label: "kitchen door", done: (x) => heroInKitchen(x) });
  return heroInKitchen(localTile());
}

function heroGripOnRow() {
  const me = localTile();
  const grip = Npcs.query().name("Grip").within(14).nearest();
  const g = grip?.tile();
  if (!grip || !g || !me || g.z !== HERO_LURE_ROW || me.z !== HERO_LURE_ROW || Math.abs(g.x - me.x) > 9)
    return null;
  return grip;
}

const heroKeyringOnFloor = () => GroundItems.query().where((g) => g?.id === HERO_KEYRING).within(14).nearest();

// The arrow slit: Grip is only on our row while the Black Arm bot opens his drinks cabinet.
async function heroSnipe(bot, job, ad) {
  job.stage = "arrow_slit";
  if (!isWithinTile(HERO_SLIT, 0)) {
    await bot.safeWalkNear(HERO_SLIT, 0, "the arrow slit");
    return;
  }
  if (!HERO_BOWS.some((id) => ardWorn(id)) || !HERO_ARROWS.some((id) => ardWorn(id))) {
    bot.questPartnerAd(HERO, { slit: false });
    if (!await heroWearBow(bot))
      job.data.notReady = "bow and arrows at the arrow slit";
    return;
  }
  bot.questPartnerAd(HERO, { slit: true });
  if (heroKeyringOnFloor()) {
    bot.log("Heroes' Quest: Grip is down, his keyring is on the floor");
    job.journalDirty = true;
    await Execution.delayTicks(3);
    return;
  }
  const grip = heroGripOnRow();
  if (!grip) {
    if (!bot.questPartnerWait(job, `${ad.peerName} to walk Grip to the arrow slit`))
      job.data.partnerWhy = `${ad.peerName} did not bring Grip to the arrow slit in 20 minutes`;
    await Execution.delayTicks(2);
    return;
  }
  bot.questPartnerWaitOver(job);
  if (!Game.inCombat() || Date.now() - (job.data.shotAt ?? 0) > 4000) {
    job.data.shotAt = Date.now();
    await interactAny(grip, ["Attack"]);
  }
  await Execution.delayTicks(1);
}

async function heroPhoenix(bot, job, J, ctx) {
  if (J.s === 1) {
    job.stage = "straven_task";
    if (await soaToHq(bot, job))
      await ardTalk(bot, job, "Straven", HERO_STRAVEN, []);
    return true;
  }
  if (J.s === 2) {
    if (!await heroSnipeKit(bot, job))
      return true;
    job.stage = "alfonse";
    if (heroPocket() !== "world") {
      await heroLeave(bot, job);
      return true;
    }
    if (await questTravel(bot, HERO_ALFONSE, 3, "Alfonse the waiter"))
      await ardTalk(bot, job, "Alfonse the waiter", HERO_ALFONSE, [/do you sell gherkins/i]);
    return true;
  }
  if (J.s === 3) {
    job.stage = "charlie";
    if (heroInKitchen(localTile()))
      await ardTalk(bot, job, "Charlie the cook", HERO_CHARLIE, [/looking for a gherkin/i, /want to steal scarface pete/i]);
    else
      await heroToKitchen(bot, job);
    return true;
  }
  // Grip's keyring lies on the floor for a while only: when the Black Arm bot missed it, Grip is shot again.
  if (J.s === 4 || (J.s === 5 && heroOwned(bot, HERO_CANDLE) === 0 && ctx.partnerStage === 11 && heroOwned(bot, HERO_MISC_KEY) > 0)) {
    if (heroPocket() !== "side") {
      if (invCountById(HERO_MISC_KEY) === 0)
        return heroOwned(bot, HERO_MISC_KEY) > 0 ? (await heroFetch(bot, job, [{ id: HERO_MISC_KEY, qty: 1 }]), true) : false;
      if (!await heroSnipeKit(bot, job))
        return true;
      if (!await heroWearBow(bot)) {
        job.stage = "wear_bow";
        await heroRoom(bot, 3);
        return true;
      }
    }
    if (await heroToSideRoom(bot, job))
      await heroSnipe(bot, job, ctx);
    return true;
  }
  if (J.s === 5) {
    if (invCountById(HERO_CANDLE) === 0) {
      if (heroOwned(bot, HERO_CANDLE) > 0) {
        await heroFetch(bot, job, [{ id: HERO_CANDLE, qty: 1 }]);
        return true;
      }
      return false; // the candlestick comes from the Black Arm bot
    }
    job.stage = "straven_candlestick";
    if (heroPocket() !== "world" && heroPocket() !== "varrock_hideout") {
      await heroLeave(bot, job);
      return true;
    }
    if (await soaToHq(bot, job))
      await ardTalk(bot, job, "Straven", HERO_STRAVEN, []);
    return true;
  }
  return false;
}

// ---- Black Arm side of the armband ----
async function heroDisguise(bot, job) {
  if (Skills.level("defence") < 10) {
    job.data.notReady = "Defence 10 for the black armour";
    return false;
  }
  const missing = [[HERO_PLATEBODY, HERO_HORVIK, "Black platebody", 4000], [HERO_PLATELEGS, HERO_LOUIE, "Black platelegs", 2000], [HERO_HELM, HERO_VALAINE, "Black full helm", 1100]]
    .filter(([id]) => heroOwned(bot, id) === 0);
  if (missing.length) {
    const [id, shop, name, price] = missing[0];
    await heroBuy(bot, job, shop, [[id, 1, name, price]]);
    return false;
  }
  await heroDownFromShop(bot, job);
  return true;
}

// Worn for Garv: all three pieces. They stay worn inside the mansion.
async function heroWearDisguise(bot, job) {
  const pieces = [HERO_HELM, HERO_PLATEBODY, HERO_PLATELEGS];
  const away = pieces.filter((id) => !ardWorn(id) && invCountById(id) === 0);
  if (away.length) {
    await heroFetch(bot, job, away.map((id) => ({ id, qty: 1 })));
    return false;
  }
  if (invFree() < 3) {
    await heroRoom(bot, 3);
    return false;
  }
  for (const id of pieces) {
    if (!ardWorn(id) && !await ardWear(id))
      return false;
  }
  return true;
}

async function heroToMansion(bot, job) {
  const where = heroPocket();
  if (where === "mansion")
    return true;
  if (where !== "world") {
    await heroLeave(bot, job);
    return false;
  }
  if (!await heroWearDisguise(bot, job))
    return false;
  job.stage = "garv_door";
  if (!await questTravel(bot, HERO_GARV_OUT, 3, "Garv's door"))
    return false;
  await ardPass(bot, job, { loc: { ids: [2627] }, stand: HERO_GARV_OUT, label: "Garv's door", done: (x) => heroInMansion(x) });
  return heroInMansion(localTile());
}

async function heroLure(bot, job, ctx) {
  job.stage = "drinks_cabinet";
  if (!isWithinTile(HERO_CABINET, 1)) {
    await bot.safeWalkNear(HERO_CABINET, 1, "Grip's drinks cabinet");
    return;
  }
  bot.questPartnerAd(HERO, { lure: true });
  if (await questLootGroundItems(bot, { ids: [HERO_KEYRING], anchorTile: localTile(), radius: 12 })) {
    bot.log("Heroes' Quest: took Grip's keyring");
    return;
  }
  if (!ctx.partnerAtSlit) {
    if (!bot.questPartnerWait(job, `${ctx.peerName} to get to the arrow slit`))
      job.data.partnerWhy = `${ctx.peerName} did not get to the arrow slit in 20 minutes`;
    await Execution.delayTicks(3);
    return;
  }
  bot.questPartnerWaitOver(job);
  const grip = Npcs.query().name("Grip").within(14).nearest();
  if (grip?.tile()?.z === HERO_LURE_ROW) {
    await Execution.delayTicks(3); // he is on the row already; the shot is the Phoenix bot's
    return;
  }
  // gripcbshut (Open) turns into gripcbopen (Search) for 500 ticks; both summon Grip while a pirate guard stands near.
  const open = findQuestLoc({ ids: [2636] });
  await ardUseLoc(bot, job, { loc: { ids: open ? [2636] : [2635] }, stand: HERO_CABINET, op: open ? "Search" : "Open", label: "drinks cabinet", radius: 1, matchers: [/notice me having a quick look/i], done: () => Npcs.query().name("Grip").within(14).nearest()?.tile()?.z === HERO_LURE_ROW });
  job.data.lures = (job.data.lures ?? 0) + 1;
  await Execution.delayUntil(() => !!heroKeyringOnFloor() || Npcs.query().name("Grip").within(14).nearest()?.tile()?.z !== HERO_LURE_ROW, 8000);
}

async function heroLoot(bot, job) {
  const where = heroPocket();
  if (where === "treasure") {
    job.stage = "candle_chest";
    if (invCountById(HERO_CANDLE) >= 2) {
      await heroLeave(bot, job);
      return;
    }
    if (!isWithinTile(HERO_CHEST, 0)) {
      await bot.safeWalkNear(HERO_CHEST, 0, "the candlestick chest");
      return;
    }
    const open = findQuestLoc({ ids: [2633] });
    const res = await ardUseLoc(bot, job, { loc: { ids: open ? [2633] : [2632] }, stand: HERO_CHEST, op: open ? "Search" : "Open", label: "candlestick chest", radius: 0, done: () => invCountById(HERO_CANDLE) > 0 });
    if (/the chest is empty/i.test(res.texts.join(" ")))
      job.journalDirty = true;
    return;
  }
  if (!await heroToMansion(bot, job))
    return;
  job.stage = "treasure_door";
  if (!isWithinTile(HERO_TDOOR_OUT, 0)) {
    await bot.safeWalkNear(HERO_TDOOR_OUT, 0, "the treasure room door");
    return;
  }
  await ardUseLoc(bot, job, { loc: { ids: [2621] }, stand: HERO_TDOOR_OUT, itemId: HERO_KEYRING, label: "treasure room door", radius: 0, done: () => heroInTreasure(localTile()) });
}

async function heroBlackArm(bot, job, J, ctx) {
  if (J.s === 1) {
    job.stage = "katrine_task";
    if (heroPocket() !== "world") {
      await heroLeave(bot, job);
      return true;
    }
    await ardTalk(bot, job, "Katrine", HERO_KATRINE, [/rank of master thief/i]);
    return true;
  }
  if (J.s === 7 || J.s === 8) {
    if (J.s === 7 && !await heroDisguise(bot, job))
      return !job.data.notReady;
    if (heroPocket() === "hideout") {
      job.stage = "trobert";
      if (invFree() < 1)
        await heroLeave(bot, job);
      else
        await ardTalk(bot, job, "Trobert", HERO_TROBERT, [/help me get scarface pete/i, /volunteer to undertake/i]);
      return true;
    }
    if (heroPocket() !== "world") {
      await heroLeave(bot, job);
      return true;
    }
    job.stage = J.s === 7 ? "grubor_password" : "grubor_door";
    if (!await questTravel(bot, HERO_GRUBOR_OUT, 2, "Grubor's door"))
      return true;
    await ardPass(bot, job, { loc: { ids: [2626] }, stand: HERO_GRUBOR_OUT, radius: 0, matchers: [/four leaved clover/i], label: "Grubor's door", done: (x) => heroInHideout(x) });
    return true;
  }
  if (J.s === 9) {
    if (invCountById(HERO_PAPERS) === 0) {
      job.stage = "trobert_papers"; // "I have lost Hartigen's ID papers." - he has a spare
      if (heroPocket() === "hideout")
        await ardTalk(bot, job, "Trobert", HERO_TROBERT, []);
      else if (heroPocket() !== "world")
        await heroLeave(bot, job);
      else if (await questTravel(bot, HERO_GRUBOR_OUT, 2, "Grubor's door"))
        await ardPass(bot, job, { loc: { ids: [2626] }, stand: HERO_GRUBOR_OUT, radius: 0, label: "Grubor's door", done: (x) => heroInHideout(x) });
      return true;
    }
    await heroToMansion(bot, job);
    return true;
  }
  if (J.s === 10 || (J.s === 11 && ctx.needKey)) {
    if (!await heroToMansion(bot, job))
      return true;
    job.stage = J.s === 10 ? "grip_duty" : "grip_spare_key";
    if (invFree() < 1) {
      await heroLeave(bot, job);
      return true;
    }
    await ardTalk(bot, job, "Grip", HERO_GRIP, [/what do my duties involve/i, /anything i can do now/i, /sort my new room out/i]);
    return true;
  }
  if (J.s === 11) {
    if (invCountById(HERO_KEYRING) > 0 || heroPocket() === "treasure") {
      await heroLoot(bot, job);
      return true;
    }
    if (ctx.partnerNeedsKey)
      return false; // the trade comes first
    if (!await heroToMansion(bot, job))
      return true;
    await heroLure(bot, job, ctx);
    return true;
  }
  if (J.s === 12) {
    if (invCountById(HERO_CANDLE) === 0) {
      if (heroOwned(bot, HERO_CANDLE) > 0) {
        await heroFetch(bot, job, [{ id: HERO_CANDLE, qty: 1 }]);
        return true;
      }
      if (heroPocket() === "treasure" || invCountById(HERO_KEYRING) > 0) {
        await heroLoot(bot, job); // lost both: the chest gives two again
        return true;
      }
      job.data.partnerWhy = "the candlesticks are gone and Grip's keyring with them";
      return false;
    }
    if (ctx.partnerNeedsCandle && invCountById(HERO_CANDLE) < 2 && heroOwned(bot, HERO_CANDLE) >= 2) {
      await heroFetch(bot, job, [{ id: HERO_CANDLE, qty: 2 }]);
      return true;
    }
    if (ctx.partnerNeedsCandle)
      return false;
    job.stage = "katrine_candlestick";
    if (heroPocket() !== "world") {
      await heroLeave(bot, job);
      return true;
    }
    await ardTalk(bot, job, "Katrine", HERO_KATRINE, [/have a candlestick now/i]);
    return true;
  }
  return false;
}

// ---- The lava eel ----
function heroCookSpot(bot) {
  const here = localTile();
  return COOK_SPOTS.filter((s) => isSameSideOfMountain(here, s.tile) && (!s.reqQuest || bot.isQuestConfirmedComplete(s.reqQuest))).sort((a, b) => planarDist(here, a.tile) - planarDist(here, b.tile))[0] ?? COOK_SPOTS[0];
}

async function heroCombine(bot, job, a, b, out, label) {
  job.stage = label;
  await findQuestItem(a)?.useOn(findQuestItem(b));
  await Execution.delayUntil(() => invCountById(out) > 0 || ChatDialog.isOpen(), 5000);
  await heroRead(bot, job);
}

// Into the Taverley dungeon (one ladder) and to a spot there. True once within `radius`.
async function heroInDungeonTo(bot, job, tile, radius, label) {
  const where = heroPocket();
  if (where === "cell" || where === "deep") {
    await heroLeave(bot, job);
    return false;
  }
  if (where !== "taverley") {
    if (where !== "world") {
      await heroLeave(bot, job);
      return false;
    }
    job.stage = "taverley_ladder";
    if (!isWithinTile(HERO_TAV_LADDER, 3))
      await bot.safeWalkNear(HERO_TAV_LADDER, 2, "Taverley dungeon ladder");
    else
      await heroLadder(bot, job, { tile: HERO_TAV_LADDER, op: "Climb-down", label: "Taverley dungeon ladder", done: () => heroInTaverley(localTile()) });
    return false;
  }
  if (isWithinTile(tile, radius))
    return true;
  bot.status = `Heroes' Quest: walking to ${label}`;
  await bot.safeWalkNear(tile, Math.min(2, radius), label);
  return isWithinTile(tile, radius);
}

async function heroFightPack(bot, job, label, required = []) {
  if (job.data.packedFor === label && bot.foodInPack() >= 4 && required.every((r) => invCountById(r.id) >= r.qty))
    return true;
  if (heroPocket() !== "world")
    return true; // what we carry has to do
  job.stage = `pack_${label}`;
  const res = await questPrepCombatAtBank(bot, { required, optionalFood: 14, minFood: 4, keepIds: HERO_KEEP, label: `Heroes' Quest ${label}` });
  if (res === "ready")
    job.data.packedFor = label;
  else if (res === "not_ready" || res === "missing_items")
    job.data.notReady = `food and gear for ${label.replace(/_/g, " ")}`;
  return res === "ready";
}

async function heroEel(bot, job) {
  if (heroOwned(bot, HERO_RAW_EEL) > 0 && heroPocket() !== "deep") {
    if (invCountById(HERO_RAW_EEL) === 0)
      return void await heroFetch(bot, job, [{ id: HERO_RAW_EEL, qty: 1 }]);
    if (heroPocket() !== "world")
      return void await heroLeave(bot, job);
    const spot = heroCookSpot(bot);
    job.stage = "cook_eel";
    if (!isWithinTile(spot.tile, 4))
      return void await bot.safeWalkNear(spot.tile, 2, spot.label);
    const range = findQuestLoc({ nameRe: /^(range|cooking range|stove|fire)$/i, tile: spot.tile, tolerance: 8 });
    if (range)
      await findQuestItem(HERO_RAW_EEL).useOn(range);
    await Execution.delayUntil(() => invCountById(HERO_EEL) > 0 || ChatDialog.isOpen(), 8000);
    await heroRead(bot, job);
    return;
  }
  if (heroOwned(bot, HERO_OILY_ROD) > 0) {
    const need = [{ id: HERO_OILY_ROD, qty: 1 }, { id: HERO_BAIT, qty: 15 }];
    if (heroOwned(bot, HERO_DUSTY_KEY) > 0)
      need.push({ id: HERO_DUSTY_KEY, qty: 1 });
    if (heroPocket() === "world" && (!need.every((r) => invCountById(r.id) >= r.qty) || !await heroFightPack(bot, job, "eel", need))) {
      if (heroOwned(bot, HERO_BAIT) < 15)
        return void await heroBuy(bot, job, { npc: "Gerrant", tile: HERO_GERRANT }, [[HERO_BAIT, 60, "Fishing bait", 3]]);
      if (!need.every((r) => invCountById(r.id) >= r.qty))
        await heroFightPack(bot, job, "eel", need);
      return;
    }
    if (heroPocket() === "deep") {
      job.stage = "lava_eel";
      if (invCountById(HERO_RAW_EEL) > 0 || invCountById(HERO_BAIT) === 0)
        return void await heroLeave(bot, job);
      if (!isWithinTile(HERO_LAVA, 3))
        return void await bot.safeWalkNear(HERO_LAVA, 2, "the lava fishing spots");
      const spotNpc = Npcs.query().name("Fishing spot").within(6).nearest();
      if (spotNpc)
        await interactAny(spotNpc, ["Bait", "Lure", "Fish"]);
      await Execution.delayUntil(() => invCountById(HERO_RAW_EEL) > 0 || ChatDialog.isOpen(), 15000);
      await heroRead(bot, job);
      return;
    }
    if (invCountById(HERO_DUSTY_KEY) > 0) {
      if (await heroInDungeonTo(bot, job, HERO_GATE_OUT, 1, "the deep dungeon gate")) {
        job.stage = "deep_gate";
        await ardUseLoc(bot, job, { loc: { ids: [2623] }, stand: HERO_GATE_OUT, itemId: HERO_DUSTY_KEY, label: "deep dungeon gate", radius: 0, done: () => heroInDeep(localTile()) });
      }
      return;
    }
    if (heroPocket() === "cell") {
      job.stage = "velrak";
      await ardTalk(bot, job, "Velrak the explorer", HERO_VELRAK, [/know anywhere good to explore/i, /^yes please/i]);
      return;
    }
    if (invCountById(HERO_JAIL_KEY) > 0) {
      if (await heroInDungeonTo(bot, job, HERO_JDOOR_OUT, 0, "Velrak's cell")) {
        job.stage = "cell_door";
        await ardUseLoc(bot, job, { loc: { ids: [2631], tile: new Tile(2931, 9690, 0), tolerance: 0 }, stand: HERO_JDOOR_OUT, itemId: HERO_JAIL_KEY, label: "Velrak's cell door", radius: 0, done: () => heroInCell(localTile()) });
      }
      return;
    }
    // The jail key lies on the floor for 100 ticks only.
    if (await heroInDungeonTo(bot, job, HERO_JAILER, 6, "the Jailer")) {
      job.stage = "jailer";
      if (invFree() < 1 && bot.heldFood())
        await interactAny(bot.heldFood(), ["Eat"]);
      await questFightAndLoot(bot, { npcNames: ["Jailer"], anchorTile: HERO_JAILER, radius: 10, lootIds: [HERO_JAIL_KEY], protect: PROTECT_MELEE, label: "the Jailer" });
    }
    return;
  }
  if (heroOwned(bot, HERO_OIL) > 0)
    return void await heroMix(bot, job, HERO_OIL, HERO_ROD, HERO_OILY_ROD, "oily_rod", { npc: "Gerrant", tile: HERO_GERRANT }, [HERO_ROD, 1, "Fishing rod", 10]);
  if (heroOwned(bot, HERO_UNF) > 0) {
    if (heroOwned(bot, HERO_SLIME) === 0) {
      job.stage = "gerrant_slime";
      if (heroPocket() !== "world")
        return void await heroLeave(bot, job);
      if (!await heroRoom(bot, 1))
        return;
      if (await questTravel(bot, HERO_GERRANT, 4, "Gerrant"))
        await ardTalk(bot, job, "Gerrant", HERO_GERRANT, [/how to catch a lava eel/i]);
      return;
    }
    return void await heroMix(bot, job, HERO_SLIME, HERO_UNF, HERO_OIL, "blamish_oil");
  }
  if (heroOwned(bot, HERO_HERB) > 0)
    return void await heroMix(bot, job, HERO_HERB, HERO_VIAL, HERO_UNF, "harralander_potion", { npc: "Aemad", tile: new Tile(2613, 3294, 0) }, [HERO_VIAL, 1, "Vial of water", 3]);
  if (heroOwned(bot, HERO_GRIMY) > 0) {
    if (invCountById(HERO_GRIMY) === 0)
      return void await heroFetch(bot, job, [{ id: HERO_GRIMY, qty: 1 }]);
    job.stage = "identify_herb";
    await interactAny(findQuestItem(HERO_GRIMY), ["Identify", "Clean"]);
    await Execution.delayUntil(() => invCountById(HERO_HERB) > 0, 4000);
    return;
  }
  // No shop sells harralander and no map holds one: the chaos druids' herb drop (about 25 kills).
  if (job.data.fled && heroPocket() !== "world")
    return void await heroLeave(bot, job);
  job.data.fled = false;
  if (heroPocket() === "world" && !await heroFightPack(bot, job, "druids"))
    return;
  if (await heroInDungeonTo(bot, job, HERO_DRUIDS, 8, "the chaos druids")) {
    job.stage = "chaos_druids";
    if (invFree() < 1 && bot.heldFood())
      await interactAny(bot.heldFood(), ["Eat"]);
    const res = await questFightAndLoot(bot, { npcNames: ["Chaos druid"], anchorTile: HERO_DRUIDS, radius: 12, lootIds: [HERO_GRIMY], label: "chaos druids" });
    if (res === "retreat_low_hp")
      Object.assign(job.data, { packedFor: null, fled: true });
  }
}

// a + b -> out, with b bought (or banked) when missing.
async function heroMix(bot, job, a, b, out, label, shop = null, buy = null) {
  if (invCountById(a) > 0 && invCountById(b) > 0)
    return await heroCombine(bot, job, a, b, out, label);
  if (heroOwned(bot, b) === 0 && shop && buy)
    return await heroBuy(bot, job, shop, [buy]);
  await heroFetch(bot, job, [{ id: a, qty: 1 }, { id: b, qty: 1 }]);
}

// ---- The feather ----
// The client's walker knows the rockslide (Mine, Mining 50 and a pickaxe in the pack) and the cellar ladders up there.
// When a walk gets nowhere three times, the ladders within reach are tried one by one instead (heroIceWalk).
async function heroIceTo(bot, job, tile, label) {
  const from = getTileCoords(localTile());
  await bot.safeWalkNear(tile, 3, label);
  const to = getTileCoords(localTile());
  const moved = from && to && (planarDist(from, to) > 2 || from.z !== to.z);
  job.data.iceWalkFails = moved ? 0 : (job.data.iceWalkFails ?? 0) + 1;
  return isWithinTile(tile, 4);
}

// Down or up the nearest cellar ladder (or through the rockslide) not yet tried from here. A cellar ladder and the one
// it leads to share x and z (6400 apart), so the way back is never taken straight away.
async function heroIceWalk(bot, job) {
  const here = localTile();
  const below = (here?.z ?? 0) > 6400;
  const key = (t) => `${t.x},${t.z % 6400}`;
  const tried = job.data.iceTried ??= [];
  const ladders = Locs.query().where((l) => !!l && /ladder|rock ?slide/i.test(String(l.name ?? "")) && l.actions().some((a) => /^(climb|mine)/i.test(String(a ?? "")))).within(40).results()
    .filter((l) => { const t = getTileCoords(l.tile()); return t && !tried.includes(key(t)) && Reachability.canReach(l.tile(), { adjacentOk: true }); })
    .sort((a, b) => planarDist(here, a.tile()) - planarDist(here, b.tile()));
  const pick = ladders[0];
  if (!pick) {
    job.data.iceTried = [];
    job.data.iceFails = (job.data.iceFails ?? 0) + 1;
    await Execution.delayTicks(2);
    return;
  }
  const t = getTileCoords(pick.tile());
  tried.push(key(t));
  job.stage = `ice_try_${t.x}_${t.z}`;
  const before = getTileCoords(localTile());
  await interactAny(pick, [below ? "Climb-up" : "Climb-down", "Mine", "Climb"]);
  await Execution.delayUntil(() => { const now = getTileCoords(localTile()); return !!now && !!before && (now.z !== before.z && Math.abs(now.z - before.z) > 3000 || planarDist(now, before) >= 2); }, 9000);
  job.data.iceWalkFails = 0;
}

async function heroIceOut(bot, job) {
  if ((job.data.iceWalkFails ?? 0) >= 3)
    return void await heroIceWalk(bot, job);
  await heroIceTo(bot, job, HERO_ROCKSLIDE, "out of the Ice Queen's cellar");
}

async function heroGloves(bot, job) {
  const where = heroPocket();
  if (job.data.fled && where !== "world") // beaten: out and back to the bank, not straight at her again
    return void await heroLeave(bot, job);
  job.data.fled = false;
  if (where !== "world" && where !== "ice")
    return void await heroLeave(bot, job);
  if (Skills.level("mining") < 50) {
    job.data.notReady = "Mining 50 for the rockslide";
    return;
  }
  const queen = where === "ice" ? Npcs.query().name("Ice Queen").within(20).nearest() : null;
  const reachable = !!queen && Reachability.canReach(queen.tile(), { adjacentOk: true });
  if (reachable || GroundItems.query().where((g) => g?.id === HERO_GLOVES).within(12).nearest()) {
    job.stage = "ice_queen";
    const res = await questFightAndLoot(bot, { npcNames: ["Ice Queen"], anchorTile: HERO_QUEEN, radius: 14, lootIds: [HERO_GLOVES], protect: PROTECT_MELEE, label: "the Ice Queen" });
    delete job.data.queenSince;
    if (res === "retreat_low_hp")
      Object.assign(job.data, { packedFor: null, fled: true });
    return;
  }
  if (where === "ice" && isWithinTile(HERO_QUEEN, 6)) { // someone was faster: she comes back
    job.stage = "ice_queen";
    bot.status = "Heroes' Quest: waiting for the Ice Queen to come back";
    if (Date.now() - (job.data.queenSince ??= Date.now()) < 300000)
      job.lastProgressAt = Date.now();
    await Execution.delayTicks(4);
    return;
  }
  const pick = heroOwnedAny(bot, HERO_PICKAXES);
  if (where === "world") {
    if (!pick)
      return void await heroBuy(bot, job, { npc: "Aemad", tile: new Tile(2613, 3294, 0) }, [[1265, 1, "Bronze pickaxe", 20]]);
    if (invCountById(pick) === 0 && !ardWorn(pick))
      return void await heroFetch(bot, job, [{ id: pick, qty: 1 }]);
    if (!await heroFightPack(bot, job, "ice_queen"))
      return;
  }
  job.stage = "to_ice_queen";
  if ((job.data.iceWalkFails ?? 0) >= 3 && (where === "ice" || isWithinTile(HERO_ROCKSLIDE, 30)))
    return void await heroIceWalk(bot, job);
  await heroIceTo(bot, job, HERO_QUEEN, "the Ice Queen");
}

async function heroFeather(bot, job) {
  const where = heroPocket();
  if (where === "entrana") {
    if (heroOwned(bot, HERO_FEATHER) > 0)
      return void await bot.leaveEntranaIfNeeded(HERO_MONK);
    job.stage = "firebird";
    if (!ardWorn(HERO_GLOVES) && !await ardWear(HERO_GLOVES))
      return void await bot.leaveEntranaIfNeeded(HERO_MONK);
    // The feather burns without the gloves; with them it is picked up like anything else.
    await questFightAndLoot(bot, { npcNames: ["Entrana Fire Bird"], anchorTile: HERO_FIREBIRD, radius: 12, lootIds: [HERO_FEATHER], label: "the firebird" });
    return;
  }
  if (heroOwned(bot, HERO_GLOVES) === 0)
    return void await heroGloves(bot, job);
  if (where !== "world")
    return void await heroLeave(bot, job);
  // Nothing but the gloves, coins and food may go on board.
  job.stage = "entrana_strip";
  if (!job.data.entranaPacked || (invCountById(HERO_GLOVES) === 0 && !ardWorn(HERO_GLOVES))) {
    const res = await questStripGearAtBank(bot, { bankTile: BANKS_2004.draynor.tile, required: [{ id: HERO_GLOVES, qty: 1 }], optionalFood: 4, allowIds: [HERO_GLOVES], label: "Heroes' Quest (Entrana)" });
    if (res === "ready")
      job.data.entranaPacked = true;
    return;
  }
  job.stage = "entrana_boat";
  if (!isWithinTile(HERO_MONK, 6))
    return void await bot.safeWalkNear(HERO_MONK, 3, "Monk of Entrana");
  const res = await ardTalk(bot, job, "Monk of Entrana", HERO_MONK, [/^yes, okay, i'?m ready to go/i]);
  if (/no weapons or armour are permitted/i.test(res.texts.join(" "))) {
    job.data.entranaPacked = false;
    return;
  }
  await Execution.delayUntil(() => isEntranaTile(localTile()), 15000);
  await bot.disembarkShipIfNeeded();
}

// ---- Hand-overs with the partner ----
function heroWants(bot, J, gang, theirs) {
  const has = Object.fromEntries([HERO_MISC_KEY, HERO_CANDLE, HERO_ARMBAND].map((id) => [id, heroOwned(bot, id)]).filter(([, n]) => n > 0));
  const need = [], give = [];
  if (gang === "phoenix") {
    if (J.s === 4 && !has[HERO_MISC_KEY])
      need.push(HERO_MISC_KEY);
    if (J.s === 5 && !has[HERO_CANDLE])
      need.push(HERO_CANDLE);
  } else {
    if (J.s >= 11 && has[HERO_MISC_KEY])
      give.push(HERO_MISC_KEY);
    if ((J.s === 12 && (has[HERO_CANDLE] ?? 0) >= 2) || (J.s === 13 && has[HERO_CANDLE]))
      give.push(HERO_CANDLE);
  }
  return { need, give, has, theirs };
}

export function heroTradeItem(mine, theirs) {
  for (const id of HERO_TRADE_ORDER) {
    if (mine.give.includes(id) && theirs?.need?.includes(id))
      return { id, role: "donor" };
    if (mine.need.includes(id) && theirs?.give?.includes(id))
      return { id, role: "receiver" };
  }
  return null;
}

async function heroHandOver(bot, job, found, item) {
  job.stage = `trade_${item.role}_${item.id}`;
  if (item.role === "donor" && !findQuestItem(item.id))
    return void await heroFetch(bot, job, [{ id: item.id, qty: item.id === HERO_CANDLE && heroOwned(bot, HERO_CANDLE) >= 2 ? 2 : 1 }]);
  if (heroPocket() !== "world")
    return void await heroLeave(bot, job);
  if (item.role === "receiver" && invFree() < 1 && !await heroRoom(bot, 1))
    return;
  if (!isKaramjaTile(localTile()) && !await questTravel(bot, HERO_MEET, 4, "the meeting point in Brimhaven"))
    return;
  const res = await bot.questPartnerTrade(job, HERO, found.peer, { role: item.role, id: item.id, qty: 1, rendezvous: HERO_MEET });
  if (res === "no_room")
    await heroRoom(bot, 1);
  if (res === "done" || res === "mismatch")
    job.journalDirty = true;
  if (res === "failed")
    job.data.tradeFails = (job.data.tradeFails ?? 0) + 1;
}

async function heroHandIn(bot, job) {
  const items = [HERO_FEATHER, HERO_EEL, HERO_ARMBAND];
  if (!items.every((id) => invCountById(id) > 0))
    return void await heroFetch(bot, job, items.map((id) => ({ id, qty: 1 })));
  job.stage = "achietties_hand_in";
  if (await questTravel(bot, HERO_ACHIETTIES, 4, "Achietties"))
    await ardTalk(bot, job, "Achietties", HERO_ACHIETTIES, []);
  job.journalDirty = true;
}

// The gang this bot is in, from the Shield of Arrav journal (read once per job).
async function heroShieldGang(bot, job) {
  if (job.data.shieldGang !== undefined)
    return job.data.shieldGang;
  const jr = await readQuestJournal("Shield of Arrav", 4500);
  const t = jr.text.toLowerCase().replace(/@[a-z0-9]{3}@/g, "").replace(/[|\s]+/g, " ");
  job.data.shieldGang = /searched the phoenix gang headquarters/.test(t) ? "phoenix" : /searched the black arm gang headquarters/.test(t) ? "blackarm" : null;
  return job.data.shieldGang;
}

export const HEROES_QUEST = {
  aioId: HERO,
  name: "Heroes' Quest",
  side: "both", // Catherby (west) cooks the eel when that side is nearer; Karamja and Entrana by boat
  allowCrossWwm: true, // the Ice Queen's rockslide lies on White Wolf Mountain
  isCommitted: (t) => ["treasure", "mansion", "side", "cell", "deep", "ice", "entrana"].includes(heroPocket(t)),

  readGang: heroShieldGang,
  partnerGang: (bot) => bot.heroGangSeen ?? bot.soaGangSeen ?? bot.questPartnerPref?.("shieldofarrav")?.gang ?? null,
  partnerDone: (bot) => heroOwned(bot, HERO_CANDLE) === 1 || heroOwned(bot, HERO_ARMBAND) > 0 || bot.heroArmbandDone === true,

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId(HERO);
    if (isQuestComplete(status))
      return "complete";
    const started = status !== "not_started";
    if (started && !job.journalText) {
      job.stage = "read_journal";
      job.journalDirty = true;
      await Execution.delayTicks(3);
      return "in_progress";
    }
    const J = started ? heroJournal(job.journalText) : { s: 0, gang: null, read: true };
    if (questMainModal() !== -1 || ChatDialog.isOpen()) {
      await heroRead(bot, job, [/four leaved clover/i, /notice me having a quick look/i]);
      return "in_progress";
    }
    if (await sustainQuestHp(bot))
      return "in_progress";
    if ((job.data.iceFails ?? 0) >= 4) {
      job.data.iceFails = 0;
      bot.log("Heroes' Quest: no way to the Ice Queen found among the ladders near the rockslide");
      return "abort";
    }
    if ((job.data.leaveFails ?? 0) >= 12) {
      job.data.leaveFails = 0;
      bot.log(`Heroes' Quest: cannot get out of ${heroPocket()} - ${getTileCoords(localTile()) ? JSON.stringify(getTileCoords(localTile())) : "?"}`);
      return "abort";
    }
    if (job.data.notReady) {
      bot.log(`Heroes' Quest: needs ${job.data.notReady}`);
      return "abort_not_ready";
    }
    if (J.s === 0) {
      if (job.data.partnerLock)
        bot.questPartnerAd(HERO, { running: true });
      job.stage = "achietties_start";
      if (heroPocket() !== "world")
        await heroLeave(bot, job);
      else if (await questTravel(bot, HERO_ACHIETTIES, 4, "Achietties"))
        await ardTalk(bot, job, "Achietties", HERO_ACHIETTIES, [/may i apply to join/i, /start looking for all those things/i]);
      return "in_progress";
    }

    // ---- The armband, with the partner ----
    const armband = heroOwned(bot, HERO_ARMBAND) > 0;
    bot.heroArmbandDone = armband;
    if (!armband) {
      const gang = J.gang ?? await heroShieldGang(bot, job);
      bot.heroGangSeen = gang ?? bot.heroGangSeen ?? null;
      if (heroArmbandStage(J)) {
        // Handed in already but lost: Straven or Katrine hands out a spare.
        job.stage = "spare_armband";
        if (heroPocket() !== "world" && heroPocket() !== "varrock_hideout")
          await heroLeave(bot, job);
        else if (gang === "phoenix" && await soaToHq(bot, job))
          await ardTalk(bot, job, "Straven", HERO_STRAVEN, []);
        else if (gang === "blackarm")
          await ardTalk(bot, job, "Katrine", HERO_KATRINE, []);
        return "in_progress";
      }
      // Both may hand in independently after the final trade.
      if (heroOwned(bot, HERO_CANDLE) === 1 && (J.s === 5 || J.s === 12)) {
        if (J.s === 5)
          await heroPhoenix(bot, job, J, {});
        else
          await heroBlackArm(bot, job, J, {});
        return "in_progress";
      }
      const found = bot.questPartnerFind(HERO, gang);
      if (!found && bot.questPartnerGone(job)) {
        await Execution.delayTicks(5);
        return "in_progress";
      }
      if (!found) {
        job.data.partnerWhy = gang ? `no partner bot of the other gang (we are ${gang === "phoenix" ? "Phoenix" : "Black Arm"})` : "no partner bot in the mesh";
        return "abort_partner";
      }
      job.data.partnerSeenAt = Date.now();
      const myGang = gang ?? found.gang;
      if (!gang) {
        job.data.partnerWhy = "our Shield of Arrav gang cannot be read";
        return "abort_partner";
      }
      const wants = heroWants(bot, J, myGang, found.ad);
      const pocket = heroPocket();
      bot.questPartnerAd(HERO, { gang, with: found.peer.name, stage: J.s, need: wants.need, give: wants.give, has: wants.has, running: true, slit: pocket === "side" && isWithinTile(HERO_SLIT, 0) && HERO_BOWS.some((id) => ardWorn(id)) && HERO_ARROWS.some((id) => ardWorn(id)), lure: pocket === "mansion" });
      if ((job.data.tradeFails ?? 0) >= 3) {
        job.data.partnerWhy = `three trades with ${found.peer.name} failed`;
        return "abort_partner";
      }
      const item = heroTradeItem(wants, found.ad);
      if (item) {
        bot.questPartnerWaitOver(job);
        await heroHandOver(bot, job, found, item);
        return "in_progress";
      }
      bot.questPartnerAd(HERO, { tx: null });
      const theirs = found.ad ?? {};
      const ctx = {
        peerName: found.peer.name,
        partnerAtSlit: !!theirs.slit && Date.now() - theirs.t < 15000,
        partnerNeedsKey: !!theirs.need?.includes(HERO_MISC_KEY),
        partnerNeedsCandle: !!theirs.need?.includes(HERO_CANDLE),
        partnerStage: theirs.stage ?? null,
        needKey: !!theirs.need?.includes(HERO_MISC_KEY) && !wants.has[HERO_MISC_KEY]
      };
      delete job.data.partnerWhy;
      const worked = myGang === "phoenix" ? await heroPhoenix(bot, job, J, ctx) : await heroBlackArm(bot, job, J, ctx);
      if (job.data.partnerWhy)
        return "abort_partner";
      if (job.data.notReady)
        return "in_progress";
      if (worked) {
        if (!String(job.stage).startsWith("wait_partner_"))
          bot.questPartnerWaitOver(job);
        return "in_progress";
      }
      if (heroPocket() !== "world") {
        await heroLeave(bot, job);
        return "in_progress";
      }
      if (!bot.questPartnerWait(job, `${found.peer.name} (stage ${J.s}, theirs ${theirs.stage ?? "?"})`)) {
        job.data.partnerWhy = `${found.peer.name} did not come within 20 minutes`;
        return "abort_partner";
      }
      if (!isWithinTile(HERO_MEET, 4))
        await questTravel(bot, HERO_MEET, 4, "the meeting point in Brimhaven");
      else
        await Execution.delayTicks(5);
      return "in_progress";
    }
    bot.questPartnerDrop(HERO);

    // ---- Alone from here: Entrana first when we are on it, then the eel, the feather and Achietties ----
    if (heroPocket() === "entrana" || (heroOwned(bot, HERO_EEL) > 0 && heroOwned(bot, HERO_FEATHER) === 0)) {
      await heroFeather(bot, job);
      return "in_progress";
    }
    if (heroOwned(bot, HERO_EEL) === 0) {
      await heroEel(bot, job);
      return "in_progress";
    }
    await heroHandIn(bot, job);
    return "in_progress";
  },

  async onFinish(bot, job) {
    await heroDownFromShop(bot, job);
    for (let i = 0; i < 10 && !["world", "entrana"].includes(heroPocket()); i++)
      await heroLeave(bot, job);
  }
};
