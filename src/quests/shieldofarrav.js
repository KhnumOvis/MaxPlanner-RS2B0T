// src/quests/shieldofarrav.js: Shield of Arrav — 1 QP and 600 coins, done by two of our own bots, one in each gang
// Facts from the 289 server scripts (quest_blackarmgang with both gangs, reldo, baraek, straven, tramp, katrine,
// weaponsmaster, curator, king_roald) and the m50_52, m50_53, m49_52, m50_152 maps. Not yet run against a server.
// The server keeps two varps (phoenixgang, blackarmgang) that it never sends, so the journal is the only state: a
// joined gang is final, and the started side is kept as well. Pairing and trades: activities/quests/questPartner.js.
// Hand-overs, always one item one way, at Varrock Square: the weapon store key (Phoenix -> Black Arm), the Black Arm
// shield half (Black Arm -> Phoenix), one of the curator's two certificates (Phoenix -> Black Arm).
import { ChatDialog, Execution, Tile } from "@rs2b0t/api";
import { interactAny, invCoins, invCountById, invFree, isWithinTile, localTile } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { ensureQuestLoadout, findQuestItem, findQuestLoc, questCloseWindow, questFightAndLoot, questMainModal, questSetProgress, sustainQuestHp } from "./helpers.js";
import { ardBox, ardMakeRoom, ardPass, ardReadDialog, ardTalk, ardUseLoc } from "./p2pArdougne.js";

const SOA = "shieldofarrav";
const SOA_BANK = BANKS_2004.varrockEast.tile;
export const SOA_MEET = new Tile(3213, 3428, 0); // Varrock Square: open ground, no bank within 8 tiles (no Quartermaster pull)

// ---- Items ----
const SOA_BOOK = 757;
export const SOA_KEY = 759; // weapon store key; Straven hands out a spare when none is held or banked
const SOA_REPORT = 761;
export const SOA_HALF_P = 763; // the chest in the Phoenix hideout
export const SOA_HALF_B = 765; // the cupboard upstairs in the Black Arm hideout
const SOA_CROSSBOW = 767;
export const SOA_CERT = 769;
const SOA_COINS = 995;
const SOA_TRADE_ORDER = [SOA_KEY, SOA_HALF_B, SOA_CERT];

// ---- People and places (spawns and loc positions from the maps) ----
const SOA_RELDO = new Tile(3209, 3495, 0);
const SOA_BOOKCASE = { ids: [2402], stand: new Tile(3213, 3493, 0) };
const SOA_BARAEK = new Tile(3218, 3435, 0);
const SOA_JONNY = new Tile(3223, 3395, 0);
const SOA_TRAMP = new Tile(3208, 3391, 0);
const SOA_KATRINE = new Tile(3186, 3385, 0);
const SOA_CURATOR = new Tile(3255, 3445, 0);
const SOA_KING = new Tile(3222, 3476, 0);
// Phoenix hideout: the cellar ladder 1754 at 3244,3383 goes down, ladder 2405 at 3244,9783 back up; Straven stands by
// the gang door 2397 (3247,9779), which opens by itself for members and teleports through.
const SOA_CELLAR = new Tile(3244, 3382, 0); // its small room opens to the west; 3244,3384 is behind the wall
const SOA_HQ_LADDER = new Tile(3244, 9784, 0);
const SOA_STRAVEN = new Tile(3246, 9780, 0);
const SOA_PDOOR_OUT = new Tile(3247, 9780, 0);
const SOA_PDOOR_IN = new Tile(3247, 9778, 0);
const SOA_CHEST = new Tile(3235, 9762, 0);
// Weapon store: door 2398 at 3251,3385 (the key is used on it from 3251,3386), ladder 1747 at 3252,3384.
const SOA_STORE_OUT = new Tile(3251, 3386, 0);
const SOA_STORE_IN = new Tile(3251, 3384, 0);
const SOA_STORE_UP = new Tile(3251, 3384, 1);
const SOA_CROSSBOWS = new Tile(3244, 3384, 1); // spawns at 3243,3383,1 and 3245,3385,1; the weaponsmaster at 3246,3384,1
// Black Arm hideout: gang door 2399 at 3185,3388 (Katrine's side 3185,3387), stairs 1722 at 3188,3389, cupboard 2400 at 3188,3385,1.
const SOA_BDOOR_OUT = new Tile(3185, 3387, 0);
const SOA_BDOOR_IN = new Tile(3185, 3389, 0);
const SOA_BSTAIRS = new Tile(3188, 3390, 0);
const SOA_CUPBOARD = new Tile(3187, 3385, 1);

const soaInHq = ardBox(3225, 3260, 9750, 9795, 0);
const soaInHqInner = ardBox(3233, 3254, 9761, 9779, 0);
const soaInStoreGround = ardBox(3250, 3252, 3382, 3385, 0);
const soaInStoreUp = ardBox(3240, 3256, 3378, 3392, 1);
const soaInBInner = ardBox(3182, 3189, 3388, 3398, 0);
const soaInBUp = ardBox(3180, 3196, 3380, 3394, 1);
export const soaPocket = (t = localTile()) => (soaInHqInner(t) ? "hq_inner" : soaInHq(t) ? "hq" : soaInStoreGround(t) ? "store" : soaInStoreUp(t) ? "store_up"
  : soaInBInner(t) ? "b_inner" : soaInBUp(t) ? "b_up" : "world");

const soaOwned = (bot, id) => invCountById(id) + (bot.cachedBankOnly?.get(id) ?? 0);

// ---- Journal (blackarmgang_journal.rs2). The Phoenix lines show only below Black Arm membership, and the other way round ----
export function soaJournal(raw) {
  const t = String(raw ?? "").toLowerCase().replace(/@[a-z0-9]{3}@/g, "").replace(/[|\s]+/g, " ");
  const p = /he allowed me to join the phoenix gang/.test(t) ? 9
    : /he offered to let me join the gang in return for killing jonny/.test(t) ? 8
    : /have a hideout in the south-eastern part of varrock/.test(t) ? 4
    : /reldo told me that the fur trader/.test(t) ? 3
    : /should ask reldo in the varrock palace library/.test(t) ? 2
    : /reldo says there is a quest hidden in one of the books/.test(t) ? 1 : 0;
  const b = /she allowed me to join the black arm gang/.test(t) ? 3
    : /she offered to let me join the gang in return for stealing two phoenix crossbows/.test(t) ? 2
    : /directed me to speak to katrine|speak to their leader, katrine/.test(t) ? 1 : 0;
  const done = /quest complete/.test(t);
  const joined = done ? (/searched the phoenix gang headquarters/.test(t) ? "phoenix" : /searched the black arm gang headquarters/.test(t) ? "blackarm" : null)
    : p >= 9 ? "phoenix" : b >= 3 ? "blackarm" : null;
  // Before joining, the side already started is kept (no work thrown away); with both started, the pairing decides.
  const gang = joined ?? (p > 0 && b === 0 ? "phoenix" : b > 0 && p === 0 ? "blackarm" : null);
  return { p, b, done, joined, gang, read: t.length > 0 };
}

// ---- Small steps ----
async function soaRead(bot, job, label) {
  if (questMainModal() !== -1)
    questCloseWindow(bot);
  if (ChatDialog.isOpen())
    await ardReadDialog(bot, job, [], { label });
}

async function soaHop(bot, job, { ids, stand, op, label, done }) {
  await ardUseLoc(bot, job, { loc: { ids }, stand, op, label, radius: 2, waitMs: 6000, done });
  return done();
}

// One step out of whatever hideout pocket we stand in; true once outside all of them.
export async function soaLeave(bot, job) {
  const where = soaPocket();
  job.stage = `leave_${where}`;
  if (where === "hq_inner")
    await ardPass(bot, job, { loc: { ids: [2397] }, stand: SOA_PDOOR_IN, label: "Phoenix gang door", done: (t) => !soaInHqInner(t) });
  else if (where === "hq")
    await soaHop(bot, job, { ids: [2405], stand: SOA_HQ_LADDER, op: "Climb-up", label: "Phoenix hideout ladder", done: () => !soaInHq(localTile()) });
  else if (where === "store_up")
    await soaHop(bot, job, { ids: [1746], stand: SOA_STORE_UP, op: "Climb-down", label: "weapon store ladder", done: () => (localTile()?.level ?? 1) === 0 });
  else if (where === "store")
    await ardPass(bot, job, { loc: { ids: [2398] }, stand: SOA_STORE_IN, label: "weapon store door", done: (t) => !soaInStoreGround(t) });
  else if (where === "b_up")
    await soaHop(bot, job, { ids: [1723], stand: new Tile(3188, 3390, 1), op: "Climb-down", label: "Black Arm stairs", done: () => (localTile()?.level ?? 1) === 0 });
  else if (where === "b_inner")
    await ardPass(bot, job, { loc: { ids: [2399] }, stand: SOA_BDOOR_IN, label: "Black Arm gang door", done: (t) => !soaInBInner(t) });
  return soaPocket() === "world";
}

async function soaTalk(bot, job, npc, tile, matchers = []) {
  if (soaPocket() !== "world" && !(npc === "Straven" && soaInHq(localTile()) && !soaInHqInner(localTile()))) {
    await soaLeave(bot, job);
    return null;
  }
  return await ardTalk(bot, job, npc, tile, matchers);
}

// Down into the Phoenix hideout, on Straven's side of the gang door. True once there.
export async function soaToHq(bot, job) {
  const where = soaPocket();
  if (where === "hq")
    return true;
  if (where !== "world" && where !== "hq_inner") {
    await soaLeave(bot, job);
    return false;
  }
  if (where === "hq_inner") {
    await soaLeave(bot, job);
    return false;
  }
  job.stage = "into_phoenix_hideout";
  return await soaHop(bot, job, { ids: [1754], stand: SOA_CELLAR, op: "Climb-down", label: "cellar ladder", done: () => soaInHq(localTile()) });
}

// The chest and the cupboard are a shut and an open loc; the open one is searched. "The chest is empty" (a half held
// or banked already) ends it as well.
async function soaContainer(bot, job, { shut, open, stand, label, got }) {
  if (!isWithinTile(stand, 1)) {
    await bot.safeWalkNear(stand, 1, label);
    return;
  }
  if (!findQuestLoc({ ids: [open] })) {
    await ardUseLoc(bot, job, { loc: { ids: [shut] }, stand, op: "Open", label, done: () => !!findQuestLoc({ ids: [open] }) });
    return;
  }
  const res = await ardUseLoc(bot, job, { loc: { ids: [open] }, stand, op: "Search", label, done: () => invCountById(got) > 0 });
  if (/is empty|is bare/i.test(res.texts.join(" ")))
    job.journalDirty = true;
}

// Room for what the quest hands over, banking everything else but quest items.
async function soaRoom(bot, slots) {
  return await ardMakeRoom(bot, slots, SOA_BANK, [SOA_KEY, SOA_HALF_P, SOA_HALF_B, SOA_CERT, SOA_CROSSBOW, SOA_REPORT, SOA_COINS]);
}

// Gets an owned item into the pack from the bank.
async function soaFetch(bot, job, ids) {
  job.stage = "fetch_from_bank";
  if (soaPocket() !== "world") {
    await soaLeave(bot, job);
    return false;
  }
  const res = await ensureQuestLoadout(bot, { required: ids.map(([id, qty]) => ({ id, qty })), bankTile: SOA_BANK, keepIds: [SOA_KEY, SOA_HALF_P, SOA_HALF_B, SOA_CERT, SOA_CROSSBOW] });
  return res === "ready";
}

// ---- Phoenix side ----
async function soaPhoenixSolo(bot, job, J, ctx) {
  if (J.p === 0) {
    job.stage = "reldo_start";
    await soaTalk(bot, job, "Reldo", SOA_RELDO, [/^i'?m in search of a quest/i]);
    return true;
  }
  if (J.p === 1) {
    if (!findQuestItem(SOA_BOOK)) {
      job.stage = "bookcase";
      if (!await soaRoom(bot, 1))
        return true;
      await ardUseLoc(bot, job, { loc: { ids: SOA_BOOKCASE.ids }, stand: SOA_BOOKCASE.stand, op: "Check", label: "palace bookcase", done: () => !!findQuestItem(SOA_BOOK) });
      return true;
    }
    job.stage = "read_book";
    await interactAny(findQuestItem(SOA_BOOK), ["Read"]);
    await Execution.delayUntil(() => questMainModal() !== -1, 4000);
    questCloseWindow(bot);
    questSetProgress(job, 2);
    return true;
  }
  if (J.p === 2) {
    job.stage = "reldo_book";
    await soaTalk(bot, job, "Reldo", SOA_RELDO, []);
    return true;
  }
  if (J.p === 3) {
    if (invCoins() < 20) {
      await soaFetch(bot, job, [[SOA_COINS, 20]]);
      return true;
    }
    job.stage = "baraek";
    await soaTalk(bot, job, "Baraek", SOA_BARAEK, [/where i can find the phoenix gang/i, /^okay\. have 20 gold coins/i]);
    return true;
  }
  if (J.p === 4 || (J.p === 8 && findQuestItem(SOA_REPORT))) {
    job.stage = J.p === 4 ? "straven_join" : "straven_report";
    if (!await soaToHq(bot, job))
      return true;
    await ardTalk(bot, job, "Straven", SOA_STRAVEN, [/^i know who you are/i, /^i'?d like to offer you my services/i]);
    return true;
  }
  if (J.p === 8) {
    job.stage = "jonny";
    if (soaPocket() !== "world") {
      await soaLeave(bot, job);
      return true;
    }
    if (invFree() < 1 && !await soaRoom(bot, 1))
      return true;
    await questFightAndLoot(bot, { npcNames: ["Jonny the beard"], anchorTile: SOA_JONNY, radius: 10, lootIds: [SOA_REPORT], label: "Jonny the beard" });
    return true;
  }
  // Joined: our half from the chest, the other half from the Black Arm bot, the curator, the King.
  const halves = soaOwned(bot, SOA_HALF_P) > 0 && soaOwned(bot, SOA_HALF_B) > 0;
  if (soaOwned(bot, SOA_CERT) === 0 && soaOwned(bot, SOA_HALF_P) === 0) {
    job.stage = "phoenix_chest";
    if (soaPocket() === "world" && !await soaRoom(bot, 1))
      return true;
    if (!soaInHqInner(localTile())) {
      if (await soaToHq(bot, job))
        await ardPass(bot, job, { loc: { ids: [2397] }, stand: SOA_PDOOR_OUT, label: "Phoenix gang door", done: (t) => soaInHqInner(t) });
      return true;
    }
    await soaContainer(bot, job, { shut: 2403, open: 2404, stand: SOA_CHEST, label: "Phoenix chest", got: SOA_HALF_P });
    return true;
  }
  if (halves) {
    if (invCountById(SOA_HALF_P) === 0 || invCountById(SOA_HALF_B) === 0) {
      await soaFetch(bot, job, [[SOA_HALF_P, 1], [SOA_HALF_B, 1]]);
      return true;
    }
    job.stage = "curator";
    await soaTalk(bot, job, "Curator", SOA_CURATOR, []);
    return true;
  }
  // Two certificates wait for the Black Arm bot; one is ours.
  if (soaOwned(bot, SOA_CERT) === 1 || (soaOwned(bot, SOA_CERT) >= 2 && ctx.partnerHasCert)) {
    return await soaKing(bot, job);
  }
  return false; // the rest needs the partner
}

// ---- Black Arm side ----
async function soaBlackArmSolo(bot, job, J, ctx) {
  if (J.b === 0) {
    job.stage = "tramp";
    await soaTalk(bot, job, "Tramp", SOA_TRAMP, [/anything down this alleyway/i, /would let me join/i]);
    return true;
  }
  if (J.b === 1) {
    job.stage = "katrine_task";
    await soaTalk(bot, job, "Katrine", SOA_KATRINE, [/heard you'?re the black arm gang/i, /rather not reveal my sources/i, /become a member of your gang/i, /give me a try/i, /^ok, no problem/i]);
    return true;
  }
  if (J.b === 2) {
    if (invCountById(SOA_CROSSBOW) >= 2) {
      job.stage = "katrine_crossbows";
      await soaTalk(bot, job, "Katrine", SOA_KATRINE, []);
      return true;
    }
    const where = soaPocket();
    if (where === "store_up") {
      job.stage = "crossbows";
      // He stops a thief within ten tiles, so he goes first; the two crossbows lie on the floor and come back.
      const res = await questFightAndLoot(bot, { npcNames: ["Weaponsmaster"], anchorTile: SOA_CROSSBOWS, radius: 8, label: "Weaponsmaster" });
      if (res === "retreat_low_hp")
        job.data.fled = true;
      if (res === "no_target" && invFree() > 0)
        await questFightAndLoot(bot, { npcNames: ["Weaponsmaster"], anchorTile: SOA_CROSSBOWS, radius: 8, lootIds: [SOA_CROSSBOW], label: "the crossbows" });
      return true;
    }
    if (where === "store") {
      await soaHop(bot, job, { ids: [1747], stand: SOA_STORE_IN, op: "Climb-up", label: "weapon store ladder", done: () => soaInStoreUp(localTile()) });
      return true;
    }
    if (soaOwned(bot, SOA_KEY) === 0)
      return false; // the key comes from the Phoenix bot
    if (!findQuestItem(SOA_KEY) || invFree() < 2) {
      if (!findQuestItem(SOA_KEY))
        await soaFetch(bot, job, [[SOA_KEY, 1]]);
      else
        await soaRoom(bot, 2);
      return true;
    }
    if (where !== "world") {
      await soaLeave(bot, job);
      return true;
    }
    job.stage = "weapon_store";
    await ardUseLoc(bot, job, { loc: { ids: [2398] }, stand: SOA_STORE_OUT, itemId: SOA_KEY, label: "weapon store door", radius: 1, done: () => soaInStoreGround(localTile()) });
    return true;
  }
  // Joined: the cupboard half goes to the Phoenix bot, a certificate comes back.
  if (soaOwned(bot, SOA_CERT) > 0)
    return await soaKing(bot, job);
  if (soaOwned(bot, SOA_HALF_B) === 0 && !ctx.partnerHasHalf) {
    job.stage = "black_arm_cupboard";
    const where = soaPocket();
    if (where === "b_up") {
      await soaContainer(bot, job, { shut: 2400, open: 2401, stand: SOA_CUPBOARD, label: "Black Arm cupboard", got: SOA_HALF_B });
      return true;
    }
    if (where === "b_inner") {
      await soaHop(bot, job, { ids: [1722], stand: SOA_BSTAIRS, op: "Climb-up", label: "Black Arm stairs", done: () => soaInBUp(localTile()) });
      return true;
    }
    if (where !== "world") {
      await soaLeave(bot, job);
      return true;
    }
    if (!await soaRoom(bot, 1))
      return true;
    await ardPass(bot, job, { loc: { ids: [2399] }, stand: SOA_BDOOR_OUT, label: "Black Arm gang door", done: (t) => soaInBInner(t) });
    return true;
  }
  return false;
}

async function soaKing(bot, job) {
  if (!findQuestItem(SOA_CERT)) {
    await soaFetch(bot, job, [[SOA_CERT, 1]]);
    return true;
  }
  job.stage = "king_roald";
  await soaTalk(bot, job, "King Roald", SOA_KING, []);
  job.journalDirty = true;
  return true;
}

// ---- What we hold for the partner and what we want from it ----
function soaHas(bot) {
  return Object.fromEntries([SOA_KEY, SOA_HALF_P, SOA_HALF_B, SOA_CERT].map((id) => [id, soaOwned(bot, id)]).filter(([, n]) => n > 0));
}

function soaWants(bot, J, gang, partnerAd) {
  const has = soaHas(bot);
  const theirs = partnerAd?.has ?? {};
  const need = [], give = [];
  if (gang === "phoenix") {
    if (J.p >= 9)
      give.push(SOA_KEY); // held, banked, or a spare from Straven
    if (J.p >= 9 && !has[SOA_HALF_B] && !has[SOA_CERT])
      need.push(SOA_HALF_B);
    if ((has[SOA_CERT] ?? 0) >= 2)
      give.push(SOA_CERT);
  } else {
    if (J.b === 2 && !has[SOA_KEY] && invCountById(SOA_CROSSBOW) < 2)
      need.push(SOA_KEY);
    if (J.b >= 3 && has[SOA_HALF_B])
      give.push(SOA_HALF_B);
    if (J.b >= 3 && !has[SOA_CERT] && !has[SOA_HALF_B] && (theirs[SOA_HALF_B] || (theirs[SOA_CERT] ?? 0) >= 2))
      need.push(SOA_CERT);
  }
  return { need, give, has };
}

// The hand-over both bots agree on: the first item in a fixed order that one gives and the other needs.
export function soaTradeItem(mine, theirs) {
  for (const id of SOA_TRADE_ORDER) {
    if (mine.give.includes(id) && theirs?.need?.includes(id))
      return { id, role: "donor" };
    if (mine.need.includes(id) && theirs?.give?.includes(id))
      return { id, role: "receiver" };
  }
  return null;
}

async function soaHandOver(bot, job, found, item) {
  job.stage = `trade_${item.role}_${item.id}`;
  if (item.role === "donor" && !findQuestItem(item.id)) {
    if (item.id === SOA_KEY && soaOwned(bot, SOA_KEY) === 0) {
      job.stage = "straven_spare_key"; // "You really need to be more careful..."
      if (await soaToHq(bot, job))
        await ardTalk(bot, job, "Straven", SOA_STRAVEN, []);
      return;
    }
    await soaFetch(bot, job, [[item.id, 1]]);
    return;
  }
  if (soaPocket() !== "world") {
    await soaLeave(bot, job);
    return;
  }
  if (item.role === "receiver" && invFree() < 1 && !await soaRoom(bot, 1))
    return;
  const res = await bot.questPartnerTrade(job, SOA, found.peer, { role: item.role, id: item.id, qty: 1, rendezvous: SOA_MEET });
  if (res === "no_room")
    await soaRoom(bot, 1);
  if (res === "done" || res === "mismatch")
    job.journalDirty = true;
  if (res === "failed")
    job.data.tradeFails = (job.data.tradeFails ?? 0) + 1;
}

export const SHIELD_OF_ARRAV_QUEST = {
  aioId: SOA,
  name: "Shield of Arrav",
  side: "east",
  isCommitted: (t) => soaPocket(t) !== "world",

  // For the planner (activities/quests/questPartner.js): our gang as last read, so a waiting bot pairs the right way.
  partnerGang: (bot) => bot.soaGangSeen ?? null,
  partnerDone: (bot) => soaOwned(bot, SOA_CERT) === 1,

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId(SOA);
    if (isQuestComplete(status))
      return "complete";
    const started = status !== "not_started";
    if (started && !job.journalText) {
      job.stage = "read_journal";
      job.journalDirty = true;
      await Execution.delayTicks(3);
      return "in_progress";
    }
    const J = started ? soaJournal(job.journalText) : { p: 0, b: 0, done: false, joined: null, gang: null, read: true };
    if (J.done) {
      job.journalDirty = true;
      return "in_progress";
    }
    if (questMainModal() !== -1 || ChatDialog.isOpen()) {
      await soaRead(bot, job, "Shield of Arrav");
      return "in_progress";
    }
    if (await sustainQuestHp(bot))
      return "in_progress";
    if (job.data.fled) { // beaten by the Weaponsmaster: out of his store, then new food and gear before the next try
      if (soaPocket() !== "world") {
        await soaLeave(bot, job);
        return "in_progress";
      }
      return "abort_not_ready";
    }

    // Once the two certificates have been divided either peer can finish alone.
    if (soaOwned(bot, SOA_CERT) === 1) {
      await soaKing(bot, job);
      return "in_progress";
    }

    // ---- Partner: the pairing decides the gang until the server has one ----
    const found = bot.questPartnerFind(SOA, J.gang);
    if (!found && bot.questPartnerGone(job)) {
      await Execution.delayTicks(5);
      return "in_progress";
    }
    if (!found) {
      job.data.partnerWhy = J.gang ? `no partner bot of the other gang (we are ${J.gang === "phoenix" ? "Phoenix" : "Black Arm"})` : "no partner bot in the mesh";
      return "abort_partner";
    }
    job.data.partnerSeenAt = Date.now();
    const gang = J.gang ?? found.gang;
    bot.soaGangSeen = J.gang ?? bot.soaGangSeen ?? null;
    bot.questPartnerRemember(SOA, found.peer.name, gang);
    const wants = soaWants(bot, J, gang, found.ad);
    bot.questPartnerAd(SOA, { gang, with: found.peer.name, stage: gang === "phoenix" ? J.p : J.b, need: wants.need, give: wants.give, has: wants.has, running: true });
    if ((job.data.tradeFails ?? 0) >= 3) {
      job.data.partnerWhy = `three trades with ${found.peer.name} failed`;
      return "abort_partner";
    }

    const item = soaTradeItem(wants, found.ad);
    if (item) {
      bot.questPartnerWaitOver(job);
      await soaHandOver(bot, job, found, item);
      return "in_progress";
    }
    bot.questPartnerAd(SOA, { tx: null });
    const ctx = { partnerHasHalf: !!found.ad?.has?.[SOA_HALF_B], partnerHasCert: !!found.ad?.has?.[SOA_CERT] };
    const worked = gang === "phoenix" ? await soaPhoenixSolo(bot, job, J, ctx) : await soaBlackArmSolo(bot, job, J, ctx);
    if (worked) {
      bot.questPartnerWaitOver(job);
      return "in_progress";
    }
    // Nothing to do alone: wait for the partner where the hand-overs happen, but not for ever.
    if (soaPocket() !== "world") {
      await soaLeave(bot, job);
      return "in_progress";
    }
    if (!bot.questPartnerWait(job, `${found.peer.name} (${gang === "phoenix" ? "the Black Arm half or a certificate taker" : "the weapon store key or a certificate"})`)) {
      job.data.partnerWhy = `${found.peer.name} did not come within 20 minutes`;
      return "abort_partner";
    }
    if (!isWithinTile(SOA_MEET, 4))
      await bot.safeWalkNear(SOA_MEET, 2, "meeting point");
    else
      await Execution.delayTicks(5);
    return "in_progress";
  },

  async onFinish(bot, job) {
    for (let i = 0; i < 8 && soaPocket() !== "world"; i++)
      await soaLeave(bot, job);
  }
};
