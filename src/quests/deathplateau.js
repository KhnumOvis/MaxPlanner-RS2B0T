// src/quests/deathplateau.js: Native Death Plateau — driven by the server's own quest stages
import { ChatDialog, Execution, GroundItems, Tile } from "@rs2b0t/api";
import { chebyshevDist, interactAny, invCoins, invCountById, invFree, isMountainTunnelTile, isWithinTile, localTile, safeDepositAllExcept, walkNear } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { FALADOR_WEST_BANK } from "../data/world.js";
import { advanceQuestDialog, climbTransition, ensureQuestLoadout, findQuestItem, findQuestLoc, questClearFailure, questNoteFailure, questProgress, questSetProgress, sustainQuestHp, talkThrough, useItemOnQuestLoc } from "./helpers.js";

const DP_ALE_ID = 1905;
const DP_SPECIAL_IDS = [2064, 2028];
const DP_BREAD_ID = 2309;
const DP_TROUT_ID = 333;
const DP_IRON_BAR_ID = 2351;
const DP_COMBINATION_ID = 3102;
const DP_IOU_ID = 3103;
const DP_MAP_ID = 3104;
const DP_BOOTS_ID = 3105;
const DP_SPIKED_ID = 3107;
const DP_CERT_ID = 3114;

// Where each stone ball has to lie (quest_death.rs2, death_place_stone).
const DP_BALL_SLOTS = [
  { id: 3109, name: "red", tile: new Tile(2894, 3563, 0) },
  { id: 3110, name: "blue", tile: new Tile(2894, 3562, 0) },
  { id: 3111, name: "yellow", tile: new Tile(2895, 3562, 0) },
  { id: 3112, name: "purple", tile: new Tile(2895, 3563, 0) },
  { id: 3113, name: "green", tile: new Tile(2895, 3564, 0) }
];
const DP_BALL_IDS = DP_BALL_SLOTS.map((s) => s.id);
const DP_KEEP_IDS = [
  DP_ALE_ID, ...DP_SPECIAL_IDS, DP_BREAD_ID, DP_TROUT_ID, DP_IRON_BAR_ID, DP_COMBINATION_ID, DP_IOU_ID,
  DP_MAP_ID, DP_BOOTS_ID, DP_SPIKED_ID, DP_CERT_ID, ...DP_BALL_IDS
];

const DP_DENULTH_TILE = new Tile(2896, 3529, 0);
const DP_CASTLE_STAIRS_TILE = new Tile(2898, 3565, 0);
const DP_EOHRIC_TILE = new Tile(2902, 3565, 1);
const DP_INN_STAIRS_TILE = new Tile(2914, 3538, 0);
const DP_HAROLD_TILE = new Tile(2905, 3539, 1);
const DP_PUZZLE_TILE = new Tile(2896, 3563, 0);
const DP_DUNSTAN_TILE = new Tile(2919, 3574, 0);
const DP_TENZING_TILE = new Tile(2820, 3556, 0);
const DP_CAVE_MOUTH_TILE = new Tile(2858, 3577, 0);
const DP_SABA_TILE = new Tile(2270, 4758, 0);
const DP_LOOKOUT_TILE = new Tile(2866, 3609, 0); // inside the zone that ends the scouting
const DP_LOOKOUT_BACK_TILE = new Tile(2858, 3609, 0);

// Doors that need a stage or a knock, with the tile to use them from on either side.
const DP_HAROLD_DOOR = { ids: [3747], tile: new Tile(2906, 3543, 1), ops: ["Open"], label: "Harold's door" };
const DP_ROOM_DOOR = { ids: [3743], tile: new Tile(2894, 3566, 0), ops: ["Open"], label: "equipment room door" };
const DP_HUT_FRONT = { ids: [3745], tile: new Tile(2822, 3555, 0), ops: ["Open"], label: "Tenzing's front door" };
const DP_HUT_BACK = { ids: [3746], tile: new Tile(2820, 3557, 0), ops: ["Open"], label: "Tenzing's back door" };
const DP_STILE = { ids: [3730], tile: new Tile(2817, 3562, 0), ops: ["Climb-over"], label: "Tenzing's stile" };

// Harold writes the IOU once he cannot cover a win. He starts with 100 coins and keeps what he wins, so
// betting one coin more than he owns means a single win is enough.
const DP_HAROLD_GOLD = 100;
const DP_MIN_BET = 101;
const DP_MAX_BET = 1000;
const DP_MAX_DICE_FAILURES = 5;

// Two independent server tracks: %death_equiproom (the lost combination) and %death_map (the secret way).
// The journal repeats finished steps, so only text that first appears at a stage counts.
const DP_ROOM_STAGES = [
  [70, /i have found the combination to the equipment room/],
  [60, /iou was written on the back/],
  [55, /he wrote me an iou/],
  [50, /bought the guard a drink/],
  [40, /says to buy the guard a drink/],
  [30, /guard wouldn'?t talk to me/],
  [20, /said that the equipment room guard is staying/],
  [10, /offered to help denulth|another way up death plateau/]
];
const DP_MAP_STAGES = [
  [8, /i have found another way up death plateau/],
  [7, /check that the secret way is safe/],
  [6, /i gave tenzing the ten loaves/],
  [5, /given dunstan the certificate/],
  [4, /denulth gave me a certificate/],
  [3, /dunstan will help me if i get his son/],
  [2, /tenzing will show me a secret way/],
  [1, /saba says that there is a sherpa/]
];

const dpWantedBet = (job) => Math.min(DP_MAX_BET, (job.data.haroldGold ?? DP_HAROLD_GOLD) + 1);
const dpHas = (id) => invCountById(id) > 0;
const dpBanked = (bot, id) => (bot.cachedBankOnly.get(id) ?? 0) > 0;

// Gives one of the two tracks its own progress record on the shared quest job.
function dpTrack(job, key) {
  const data = job.data[key] ?? (job.data[key] = {});
  return {
    data,
    journalText: job.journalText,
    journalAt: job.journalAt,
    journalTimeouts: job.journalTimeouts,
    set journalDirty(value) { job.journalDirty = value; }
  };
}

function dpSetProgress(job, key, progress) {
  questSetProgress(dpTrack(job, key), progress);
}

function dpProgress(bot, job) {
  const owns = (id) => dpHas(id) || dpBanked(bot, id);
  const roomFloor = owns(DP_COMBINATION_ID) ? 60 : owns(DP_IOU_ID) ? 55 : 10;
  const mapFloor = owns(DP_MAP_ID) ? 7 : owns(DP_SPIKED_ID) ? 5 : owns(DP_CERT_ID) ? 4 : owns(DP_BOOTS_ID) ? 2 : 0;
  return {
    room: questProgress(dpTrack(job, "room"), DP_ROOM_STAGES, roomFloor),
    map: questProgress(dpTrack(job, "map"), DP_MAP_STAGES, mapFloor)
  };
}

// Uses one obstacle (door, stile, rocks, cave, stairs) and waits until `arrived` says it was passed.
export async function crossQuestObstacle(bot, job, { ids, tile, ops, label, tolerance = 1 }, stand, arrived) {
  if (arrived(localTile()))
    return true;
  if (stand && !isWithinTile(stand, 2)) {
    bot.status = `walking to ${label}`;
    if (chebyshevDist(localTile(), stand) > 40 && (localTile()?.z ?? 0) < 9000 && (stand.level ?? 0) === 0)
      await bot.safeWalkNear(stand, 1, label);
    else
      await walkNear(stand, 1, false);
    if (!isWithinTile(stand, 6)) {
      questNoteFailure(bot, job.data, label, `could not walk to ${label}`);
      return arrived(localTile());
    }
  }
  const loc = findQuestLoc({ ids, tile, tolerance });
  if (loc) {
    bot.status = `passing ${label}`;
    await interactAny(loc, ops);
    await Execution.delayUntil(() => arrived(localTile()) || ChatDialog.isOpen(), 6000);
    if (ChatDialog.isOpen()) {
      await advanceQuestDialog(bot, [], { label });
      await Execution.delayUntil(() => arrived(localTile()), 5000);
    }
  } else {
    await Execution.delayTicks(2); // someone else may have it open
  }
  if (arrived(localTile())) {
    questClearFailure(job.data, label);
    return true;
  }
  questNoteFailure(bot, job.data, label, `could not pass ${label}`);
  return false;
}

const DP_CHAIN = ["town", "hut", "yard", "path"];

// Areas around Burthorpe that only connect through quest doors. The secret path runs along the west and
// north edge of the troll camp, which itself belongs to the town side.
export function burthorpeZone(t) {
  if (!t)
    return "town";
  const { x, z } = t;
  if (z > 4000)
    return x >= 2250 && x <= 2290 && z >= 4740 && z <= 4775 ? "cave" : "town";
  if ((t.level ?? 0) === 1) {
    if (x >= 2905 && x <= 2907 && z >= 3536 && z <= 3542)
      return "harold";
    if (x >= 2905 && x <= 2915 && z >= 3536 && z <= 3544)
      return "inn";
    return x >= 2891 && x <= 2906 && z >= 3556 && z <= 3572 ? "castle" : "town";
  }
  if (x >= 2891 && x <= 2895 && z >= 3567 && z <= 3571)
    return "room";
  if (x >= 2819 && x <= 2822 && z >= 3554 && z <= 3557)
    return "hut";
  if (x >= 2814 && x <= 2820 && z >= 3552 && z <= 3562)
    return "yard";
  const onPath = (z >= 3563 && z <= 3588 && x >= 2814 && x <= 2820)
    || (z >= 3589 && z <= 3606 && x >= 2814 && x <= 2826 + (z - 3589) * 21 / 17)
    || (z >= 3607 && z <= 3612 && x >= 2840 && x <= 2874);
  return onPath ? "path" : "town";
}

// Takes one step towards "town", "hut" or "path"; true once there.
export async function burthorpeGoTo(bot, job, want) {
  if (isMountainTunnelTile(localTile())) { // the walker finds no way out of the dwarves' tunnel by itself
    await bot.crossMountainViaTunnel("east");
    return false;
  }
  const zone = burthorpeZone(localTile());
  if (zone === want)
    return true;
  const reached = (z) => (t) => burthorpeZone(t) === z;
  if (zone === "cave")
    return await crossQuestObstacle(bot, job, { ids: [3736], tile: new Tile(2268, 4750, 0), tolerance: 2, ops: ["Exit"], label: "Saba's cave exit" }, new Tile(2269, 4752, 0), (t) => burthorpeZone(t) !== "cave") && want === "town";
  if (zone === "harold")
    await crossQuestObstacle(bot, job, DP_HAROLD_DOOR, new Tile(2906, 3542, 1), reached("inn"));
  if (zone === "room")
    await crossQuestObstacle(bot, job, DP_ROOM_DOOR, new Tile(2894, 3567, 0), reached("town"));
  if ((localTile()?.level ?? 0) > 0) {
    await bot.descendUpperFloorIfNeeded(DP_DENULTH_TILE, true);
    return false;
  }
  const at = DP_CHAIN.indexOf(zone);
  if (at < 0)
    return false;
  const outward = DP_CHAIN.indexOf(want) > at;
  if (zone === "town")
    await crossQuestObstacle(bot, job, DP_HUT_FRONT, new Tile(2823, 3555, 0), reached("hut"));
  else if (zone === "hut" && outward)
    await crossQuestObstacle(bot, job, DP_HUT_BACK, new Tile(2820, 3556, 0), reached("yard"));
  else if (zone === "hut")
    await crossQuestObstacle(bot, job, DP_HUT_FRONT, new Tile(2822, 3555, 0), reached("town"));
  else if (zone === "yard" && outward)
    await crossQuestObstacle(bot, job, DP_STILE, new Tile(2817, 3561, 0), reached("path"));
  else if (zone === "yard")
    await crossQuestObstacle(bot, job, DP_HUT_BACK, new Tile(2820, 3558, 0), reached("hut"));
  else
    await crossQuestObstacle(bot, job, DP_STILE, new Tile(2817, 3564, 0), reached("yard"));
  return burthorpeZone(localTile()) === want;
}

// Everything the remaining stages still use up, plus quest items an earlier run left in the bank.
function dpNeeds(bot, job, { room, map }) {
  const needs = [];
  if (map < 6) {
    needs.push({ id: DP_BREAD_ID, qty: 10 }, { id: DP_TROUT_ID, qty: 10 });
    if (!dpHas(DP_SPIKED_ID) && !dpBanked(bot, DP_SPIKED_ID))
      needs.push({ id: DP_IRON_BAR_ID, qty: 1 });
  }
  if (room < 50)
    needs.push({ id: DP_ALE_ID, qty: 1 });
  // The special only makes Harold too drunk to win at dice, so it is optional.
  if (room <= 50 && !job.data.haroldDrunk && !DP_SPECIAL_IDS.some(dpHas)) {
    const banked = DP_SPECIAL_IDS.find((id) => dpBanked(bot, id));
    if (banked)
      needs.push({ id: banked, qty: 1 });
  }
  const recover = [
    [DP_BOOTS_ID, map < 6], [DP_SPIKED_ID, map < 6], [DP_CERT_ID, map === 4],
    [DP_MAP_ID, map >= 6], [DP_IOU_ID, room >= 55], [DP_COMBINATION_ID, room >= 60]
  ];
  for (const [id, wanted] of recover) {
    if (wanted && !dpHas(id) && dpBanked(bot, id))
      needs.push({ id, qty: 1 });
  }
  return needs;
}

async function dpPreparePack(bot, job, needs, coins) {
  const short = needs.reduce((s, n) => s + Math.max(0, n.qty - invCountById(n.id)), 0);
  if (short === 0 && invCoins() >= coins)
    return "ready";
  if (!await burthorpeGoTo(bot, job, "town"))
    return "in_progress";
  if (!isWithinTile(FALADOR_WEST_BANK, 6)) {
    await bot.safeWalkNear(FALADOR_WEST_BANK, 2, "Falador West bank");
    return "in_progress";
  }
  // Later stages hand over boots, a certificate and an IOU on top of the supplies.
  if (invFree() < short + 3) {
    if (!await bot.openBankReady())
      return "in_progress";
    const keep = DP_KEEP_IDS.map((id) => findQuestItem(id)?.name).filter(Boolean);
    await safeDepositAllExcept(["Coins", ...keep]);
    await Execution.delayTicks(1);
  }
  const prep = await ensureQuestLoadout(bot, { required: needs, optionalFood: 0, bankTile: FALADOR_WEST_BANK, keepIds: DP_KEEP_IDS });
  if (prep !== "ready")
    return prep;
  if (invCoins() < coins && !await bot.withdrawCoinsAtNearestBank(DP_MAX_BET + DP_MIN_BET) && !await bot.withdrawCoinsAtNearestBank(DP_MIN_BET))
    return "missing_items";
  return "in_progress";
}

// Harold's dice game uses a number prompt and buttons on the main screen, which the script API has no call
// for, so they are entered through the game canvas the same way public chat is.
function dpGameCanvas() {
  if (typeof document === "undefined")
    return null;
  return document.getElementById("canvas") ?? document.querySelector("canvas");
}

async function dpTypeNumber(value) {
  const canvas = dpGameCanvas();
  if (!canvas)
    return false;
  for (const key of [...String(value), "Enter"]) {
    const code = key === "Enter" ? "Enter" : `Digit${key}`;
    for (const type of ["keydown", "keyup"])
      canvas.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true }));
    await Execution.delay(30);
  }
  return true;
}

// "Roll Dice!" and the later "Continue..." share one spot: x 258, y 247 of the main screen (death_dice.if),
// which starts at (4, 4) on the 765x503 client canvas.
async function dpClickDiceButton() {
  const canvas = dpGameCanvas();
  if (!canvas)
    return false;
  const box = canvas.getBoundingClientRect();
  const at = {
    clientX: box.left + 262 * box.width / 765,
    clientY: box.top + 251 * box.height / 503,
    button: 0, bubbles: true, cancelable: true
  };
  canvas.dispatchEvent(new MouseEvent("mousemove", at));
  await Execution.delayTicks(1); // the client works out what is under the pointer on its next frame
  canvas.dispatchEvent(new MouseEvent("mousedown", { ...at, buttons: 1 }));
  await Execution.delay(60);
  canvas.dispatchEvent(new MouseEvent("mouseup", at));
  return true;
}

async function dpPlayDice(bot, job) {
  const coinsBefore = invCoins();
  bot.status = "Death Plateau: gambling with Harold";
  await Execution.delayTicks(1);
  if (!await dpTypeNumber(Math.min(dpWantedBet(job), coinsBefore)))
    return false;
  await Execution.delayUntil(() => ChatDialog.isOpen(), 4000);
  if (!ChatDialog.isOpen())
    return false;
  await advanceQuestDialog(bot, [], { label: "Harold (dice)" });
  await Execution.delayTicks(6); // Harold rolls first
  for (let i = 0; i < 12 && !ChatDialog.isOpen(); i++) {
    await dpClickDiceButton();
    await Execution.delayTicks(2);
  }
  await advanceQuestDialog(bot, [], { label: "Harold (winnings)" });
  await Execution.delayTicks(1);
  const lost = coinsBefore - invCoins();
  job.data.haroldGold = Math.max(0, (job.data.haroldGold ?? DP_HAROLD_GOLD) + lost);
  return dpHas(DP_IOU_ID) || lost !== 0;
}

async function dpTalkHarold(bot, job, room) {
  if (burthorpeZone(localTile()) !== "harold" && !ChatDialog.isOpen()) {
    const zone = burthorpeZone(localTile());
    if (zone === "inn") {
      await crossQuestObstacle(bot, job, DP_HAROLD_DOOR, new Tile(2906, 3543, 1), (t) => burthorpeZone(t) === "harold");
      return "in_progress";
    }
    if (!await burthorpeGoTo(bot, job, "town"))
      return "in_progress";
    await climbTransition(bot, {
      locNames: ["Staircase"], direction: "up", anchorTile: DP_INN_STAIRS_TILE,
      targetCheck: (t) => burthorpeZone(t) === "inn", radius: 6, label: "Toad and Chicken stairs"
    });
    return "in_progress";
  }

  const heldAle = invCountById(DP_ALE_ID);
  const specials = () => DP_SPECIAL_IDS.reduce((s, id) => s + invCountById(id), 0);
  const heldSpecials = specials();
  const offerDrink = room === 40 || (room === 50 && heldSpecials > 0 && !job.data.haroldDrunk);
  const res = await talkThrough(bot, "Harold", DP_HAROLD_TILE, [
    room <= 20 ? /guard that was on duty/i : offerDrink ? /buy you a drink/i : /like to gamble/i
  ], { label: "Harold", noDoorOpen: true });
  const said = res.texts.join(" ");
  if (room <= 20 && /don'?t want to talk about it/i.test(said))
    dpSetProgress(job, "room", 30);
  if (room === 40 && heldAle > invCountById(DP_ALE_ID))
    dpSetProgress(job, "room", 50);
  if (heldSpecials > specials() || /had enough/i.test(said))
    job.data.haroldDrunk = true;
  if (dpHas(DP_COMBINATION_ID))
    job.data.lostCombination = false;
  if (/place your bet|how much do you want to offer/i.test(said)) {
    if (await dpPlayDice(bot, job)) {
      questClearFailure(job.data, "dice");
    } else if (questNoteFailure(bot, job.data, "dice", "Harold's dice game") >= DP_MAX_DICE_FAILURES) {
      bot.log(`Death Plateau: could not operate Harold's dice game. Play it by hand (bet more than ${DP_HAROLD_GOLD} coins until he writes an IOU), then restart the quest.`);
      return "abort";
    }
  }
  if (dpHas(DP_IOU_ID) && room < 55)
    dpSetProgress(job, "room", 55);
  else if (/run out of money|not anymore/i.test(said))
    job.journalDirty = true;
  return "in_progress";
}

const dpBallAt = (slot) => GroundItems.query()
  .where((g) => !!g && DP_BALL_IDS.includes(g.id)).withinOf(slot.tile, 0).nearest();

// Fills the stone mechanism one ball at a time; the ground itself shows what is already in place.
async function dpSolvePuzzle(bot, job) {
  if (!await burthorpeGoTo(bot, job, "town"))
    return;
  if (!isWithinTile(DP_PUZZLE_TILE, 4)) {
    await bot.safeWalkNear(DP_PUZZLE_TILE, 1, "Burthorpe Castle stone mechanism");
    return;
  }
  const take = async (ball, label) => {
    const before = invCountById(ball.id);
    bot.status = `Death Plateau: taking the ${label}`;
    await interactAny(ball, ["Take"]);
    await Execution.delayUntil(() => invCountById(ball.id) > before, 4000);
  };
  for (const slot of DP_BALL_SLOTS) {
    const there = dpBallAt(slot);
    if (there?.id === slot.id)
      continue;
    if (there) {
      await take(there, "misplaced stone ball");
      return;
    }
    if (!dpHas(slot.id)) {
      const spare = GroundItems.query()
        .where((g) => !!g && g.id === slot.id).withinOf(DP_PUZZLE_TILE, 12).nearest();
      if (spare)
        await take(spare, `${slot.name} stone ball`);
      else
        await Execution.delayTicks(4); // respawns after a few seconds
      return;
    }
    await useItemOnQuestLoc(bot, slot.id, (l) => !!l && (l.id === 3676 || l.id === 3677), slot.tile,
      { label: "stone mechanism", radius: 4, searchRadius: 0 });
    job.journalDirty = true;
    return;
  }
  // The server only announces the unlocking in the chat log, so the door itself is the proof.
  if (await crossQuestObstacle(bot, job, DP_ROOM_DOOR, new Tile(2894, 3565, 0), (t) => burthorpeZone(t) === "room")) {
    dpSetProgress(job, "room", 70);
    return;
  }
  // It only checks the order when a ball is put down after the combination was read: lift one and redo it.
  const ball = dpBallAt(DP_BALL_SLOTS[4]);
  if (ball)
    await take(ball, "green stone ball");
}

async function dpTalkTenzing(bot, job, map) {
  if (!ChatDialog.isOpen() && !await burthorpeGoTo(bot, job, "hut"))
    return;
  const res = await talkThrough(bot, "Tenzing", DP_TENZING_TILE, [/ok,? i'?ll get those/i, /nothing, thanks/i], { label: "Tenzing", noDoorOpen: true });
  if (dpHas(DP_MAP_ID)) {
    job.data.lostMap = false;
    if (map < 7)
      dpSetProgress(job, "map", 7);
  } else if (map === 1 && dpHas(DP_BOOTS_ID)) {
    dpSetProgress(job, "map", 2);
  } else if (res.talked) {
    job.journalDirty = true;
  }
}

async function dpTalkDenulth(bot, job, map) {
  if (!ChatDialog.isOpen() && !await burthorpeGoTo(bot, job, "town"))
    return;
  const res = await talkThrough(bot, "Denulth", DP_DENULTH_TILE, [
    /do you have any quests for me/i,
    /no but perhaps i could try/i,
    /that'?s all,? thanks/i
  ], { label: "Denulth" });
  const said = res.texts.join(" ");
  if (map === 3 && dpHas(DP_CERT_ID))
    dpSetProgress(job, "map", 4);
  job.data.lostMap = /don'?t have the map on me/i.test(said);
  job.data.lostCombination = /don'?t have the combination on me/i.test(said);
  if (res.talked)
    job.journalDirty = true;
}

async function dpTalkDunstan(bot, job, map) {
  if (!ChatDialog.isOpen() && !await burthorpeGoTo(bot, job, "town"))
    return;
  const res = await talkThrough(bot, "Dunstan", DP_DUNSTAN_TILE, [/nothing,? thanks/i], { label: "Dunstan" });
  const said = res.texts.join(" ");
  if (map === 2 && /bring an iron bar for the spikes|get my son signed up/i.test(said))
    dpSetProgress(job, "map", 3);
  else if (map === 4 && /keep my end of the bargain|got the spiked boots/i.test(said))
    dpSetProgress(job, "map", 5);
  else if (res.talked)
    job.journalDirty = true;
}

async function dpTalkSaba(bot, job) {
  const inCave = () => burthorpeZone(localTile()) === "cave";
  if (!inCave()) {
    if (!await burthorpeGoTo(bot, job, "town"))
      return;
    await crossQuestObstacle(bot, job, { ids: [3735], tile: new Tile(2857, 3578, 0), tolerance: 2, ops: ["Enter"], label: "Saba's cave" }, DP_CAVE_MOUTH_TILE, (t) => burthorpeZone(t) === "cave");
    return;
  }
  const res = await talkThrough(bot, "Saba", DP_SABA_TILE, [/another way up death plateau/i], { label: "Saba", noDoorOpen: true });
  if (/nettlesome sherpa|where did you say this sherpa/i.test(res.texts.join(" ")))
    dpSetProgress(job, "map", 1);
  else if (/working on it/i.test(res.texts.join(" ")))
    dpSetProgress(job, "map", 2); // Tenzing has already been met
}

async function dpScoutPath(bot, job) {
  if (ChatDialog.isOpen()) {
    const res = await advanceQuestDialog(bot, [], { label: "secret path" });
    if (/i can see death plateau/i.test(res.texts.join(" ")))
      dpSetProgress(job, "map", 8);
    return;
  }
  if (!await burthorpeGoTo(bot, job, "path"))
    return;
  bot.status = "Death Plateau: checking the secret path";
  // The trigger fires on entering the zone, so step out first if we already stand in it.
  const target = isWithinTile(DP_LOOKOUT_TILE, 3) ? DP_LOOKOUT_BACK_TILE : DP_LOOKOUT_TILE;
  await walkNear(target, 0, false);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 2500);
  job.journalDirty = true;
}

async function dpReadIou(bot, job, room) {
  bot.status = "Death Plateau: reading Harold's IOU";
  await interactAny(findQuestItem(DP_IOU_ID), ["Read"]);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 3500);
  await advanceQuestDialog(bot, [], { label: "IOU" });
  await Execution.delayUntil(() => dpHas(DP_COMBINATION_ID), 1500);
  if (dpHas(DP_COMBINATION_ID) && room < 60)
    dpSetProgress(job, "room", 60);
}

// The secret way comes first: every step of it is plain dialogue. Harold's dice game comes last.
function dpNextStage({ room, map }, job) {
  if (map === 0)
    return "talk_saba";
  if (map === 1)
    return "talk_tenzing";
  if (map === 2)
    return "talk_dunstan";
  if (map === 3 || (map === 4 && !dpHas(DP_CERT_ID)))
    return "get_certificate";
  if (map === 4)
    return "give_certificate";
  if (map === 5 && !dpHas(DP_SPIKED_ID))
    return dpHas(DP_BOOTS_ID) ? "spike_boots" : "replace_climbing_boots";
  if (map === 5)
    return "deliver_supplies";
  if (map === 6)
    return "get_secret_map";
  if (map === 7)
    return "scout_secret_path";
  if (room < 20)
    return "talk_eohric";
  if (room === 20)
    return "talk_harold";
  if (room === 30)
    return "report_eohric";
  if (dpHas(DP_IOU_ID))
    return "read_iou";
  if (room < 55)
    return "drink_and_dice";
  if (room < 60 || (!dpHas(DP_COMBINATION_ID) && (room < 70 || job.data.lostCombination)))
    return "reclaim_iou";
  if (room < 70)
    return "solve_ball_puzzle";
  return job.data.lostMap && !dpHas(DP_MAP_ID) ? "replace_secret_map" : "finish_denulth";
}

export const DEATH_PLATEAU_QUEST = {
  aioId: "deathplateau",
  name: "Death Plateau",
  allowCrossWwm: false,
  side: "east",

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("deathplateau");
    if (isQuestComplete(status))
      return "complete";
    if (status === "not_started") {
      job.stage = "talk_denulth_start";
      await dpTalkDenulth(bot, job, 0);
      return "in_progress";
    }

    const progress = dpProgress(bot, job);
    // Bread and trout are quest supplies until Tenzing has them, so never eat before that.
    if (progress.map >= 6 && await sustainQuestHp(bot))
      return "in_progress";

    if (!ChatDialog.isOpen()) {
      const prep = await dpPreparePack(bot, job, dpNeeds(bot, job, progress), progress.room < 55 ? DP_MIN_BET : 0);
      if (prep !== "ready") {
        job.stage = "prepare_pack";
        return prep === "missing_items" ? "abort_missing_items" : "in_progress";
      }
    }

    const stage = dpNextStage(progress, job);
    job.stage = stage;
    if (stage === "talk_saba") {
      await dpTalkSaba(bot, job);
    } else if (stage === "talk_dunstan" || stage === "give_certificate" || stage === "spike_boots") {
      await dpTalkDunstan(bot, job, progress.map);
    } else if (stage === "get_certificate" || stage === "finish_denulth") {
      await dpTalkDenulth(bot, job, progress.map);
    } else if (["talk_tenzing", "replace_climbing_boots", "deliver_supplies", "get_secret_map", "replace_secret_map"].includes(stage)) {
      await dpTalkTenzing(bot, job, progress.map);
    } else if (stage === "scout_secret_path") {
      await dpScoutPath(bot, job);
    } else if (stage === "talk_eohric" || stage === "report_eohric") {
      if (burthorpeZone(localTile()) !== "castle") {
        if (!await burthorpeGoTo(bot, job, "town"))
          return "in_progress";
        await climbTransition(bot, {
          locNames: ["Stairs"], direction: "up", anchorTile: DP_CASTLE_STAIRS_TILE,
          targetCheck: (t) => burthorpeZone(t) === "castle", radius: 6, label: "Burthorpe Castle stairs"
        });
        return "in_progress";
      }
      const res = await talkThrough(bot, "Eohric", DP_EOHRIC_TILE, [/looking for the guard/i, /where is the guard/i], { label: "Eohric" });
      const said = res.texts.join(" ");
      if (/staying at the/i.test(said))
        dpSetProgress(job, "room", 20);
      else if (/open up after a drink|harold had a weakness/i.test(said))
        dpSetProgress(job, "room", 40);
    } else if (stage === "talk_harold" || stage === "drink_and_dice" || stage === "reclaim_iou") {
      return await dpTalkHarold(bot, job, progress.room);
    } else if (stage === "read_iou") {
      await dpReadIou(bot, job, progress.room);
    } else {
      await dpSolvePuzzle(bot, job);
    }
    return "in_progress";
  },

  // Never leave the character behind a quest door, in the cave or upstairs.
  async onFinish(bot, job) {
    for (let i = 0; i < 6 && burthorpeZone(localTile()) !== "town"; i++)
      await burthorpeGoTo(bot, job, "town");
  }
};
