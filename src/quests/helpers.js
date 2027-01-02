// src/quests/helpers.js: Phase 0 + Phase 2 Native Quest Runtime Primitives
import { Bank, ChatDialog, Equipment, Execution, Game, GroundItems, Inventory, Locs, Npcs, Prayer, Quests, Reachability, Shop, Skills, Traversal, events, reader } from "@rs2b0t/api";
import { COMBAT_MELEE_SLOTS } from "../data/combat.js";
import { ALL_TELE_JEWELRY_IDS } from "../data/world.js";
import { FOOD_PREF, itemName, lcName } from "../data/items.js";
import { QUEST_CATALOG, normQuest } from "../data/quests.js";
import { chebyshevDist, driveChatDialog, getTileCoords, inReach, interactAny, invCountById, invFree, isKaramjaTile, isWithinTile, localTile, mountainSideOfTile, openBlockingDoor, planarDist, safeDepositAllExcept, safeWithdrawById, walkNear, rethrowStop, settleWithin } from "../core/abiHelpers.js";
import { safespotSupplies } from "./safespotData.js";

// "sword" but not "swordfish": food counted as a weapon is banked and taken out again without end
const QUEST_FORBIDDEN_GEAR_RE = /(sword(?!fish)|scimitar|dagger|mace|battleaxe|warhammer|spear|halberd|whip|\baxe\b|pickaxe|\bbow\b|crossbow|arrow|bolt|dart|knife|staff|wand|platebody|platelegs|plateskirt|chainbody|full helm|med helm|kiteshield|sq shield|shield|d'hide|dragonhide|leather body|leather chaps|studded|vambraces|coif|cowl|glory|power|strength|defence|defender)/i;
const STRIP_MAX_TRIES = 5;
const QUEST_STACKABLE_RE = /\brune$|^coins$|nails$|arrow|bolt|feather|bait|\bseeds?$/i;
const QUEST_RUNE_RE = /\brune\b/i;

export async function readQuestJournal(questName, timeoutMs = 4500) {
  if (!questName)
    return { lines: [], text: "", timedOut: false };
  // Resolve exact tab spelling from Quests.all() (tolerates '&' vs 'and' differences)
  let queryName = questName;
  try {
    const want = normQuest(questName);
    const wantAnd = want.replace(/\s*&\s*/g, " and ");
    const rows = Quests.all();
    const exact = rows.find((q) => {
      const rn = normQuest(q?.name);
      return rn === want || rn.replace(/\s*&\s*/g, " and ") === wantAnd;
    });
    if (exact?.name)
      queryName = exact.name;
  } catch { /* fall back to questName */ }

  const call = await settleWithin(Quests.journal(queryName), Math.max(1000, timeoutMs));
  if (!call.done)
    return { lines: [], text: "", timedOut: true };
  rethrowStop(call.error);
  const lines = Array.isArray(call.value) ? call.value.map((l) => String(l ?? "").trim()).filter(Boolean) : [];
  if (questMainModal() !== -1) { // left open, it holds up the server's timers: drained skills would never come back
    questCloseWindow(null);
    // The server closes at the end of its tick, and with it goes whatever we do in that same tick: a chat just opened, a
    // spell, a step. That stalled three quests, so the next action waits for the tick to pass.
    await Execution.delayTicks(1);
  }
  return { lines, text: lines.join("\n").toLowerCase(), timedOut: false };
}

export function findQuestItem(id, nameRe = null) {
  const items = Inventory.items();
  if (typeof id === "number" && id > 0) {
    const byId = items.find((i) => i && i.id === id);
    if (byId)
      return byId;
  }
  if (nameRe instanceof RegExp)
    return items.find((i) => i && nameRe.test(String(i.name ?? ""))) ?? null;
  if (typeof nameRe === "string" && nameRe)
    return items.find((i) => i && lcName(i.name) === lcName(nameRe)) ?? null;
  return null;
}

// 2004 item/object names put the possessive apostrophe after the s ("Annas' barrel",
// "Criminals' thread"), later revisions before it. Matches either spelling.
export function questPossessiveRe(owner, rest) {
  return new RegExp(`^${owner}(?:'s|s'|s)\\s+${rest}$`, "i");
}

function questLocCoords(loc) {
  return getTileCoords(loc?.tile());
}

// Finds scenery by object id first (optionally pinned to a tile), then by name at that tile.
export function findQuestLoc({ ids = [], tile = null, tolerance = 0, nameRe = null } = {}) {
  const idSet = new Set(ids);
  const near = (l) => !tile || chebyshevDist(questLocCoords(l), tile) <= tolerance;
  const byId = idSet.size > 0
    ? Locs.query().where((l) => !!l && idSet.has(l.id) && near(l)).nearest()
    : null;
  if (byId || !(nameRe instanceof RegExp))
    return byId ?? null;
  return Locs.query().where((l) => !!l && nameRe.test(String(l.name ?? "")) && near(l)).nearest() ?? null;
}

export function questLocDiagnostic(radius = 4) {
  const me = getTileCoords(localTile());
  let rows = [];
  try {
    rows = (Locs.query().within(radius).results()).filter((l) => l && l.name).slice(0, 14).map((l) => {
      const t = questLocCoords(l);
      let reach = "?";
      try { reach = Reachability.canReach(l.tile(), { adjacentOk: true }) ? "yes" : "no"; } catch { /* ignore */ }
      return `${l.id}:${l.name}@${t ? `${t.x},${t.z},${t.level}` : "?"}[${l.actions().filter(Boolean).join("/")}] reach=${reach}`;
    });
  } catch { /* ignore */ }
  return `me=(${me ? `${me.x},${me.z},${me.level}` : "?"}) locs: ${rows.join(" | ") || "none"}`;
}

// Counts consecutive failures of one step in `store` and logs the scenery once, on the third.
export function questNoteFailure(bot, store, key, label = key) {
  const fails = store.stepFails ?? (store.stepFails = {});
  fails[key] = (fails[key] ?? 0) + 1;
  if (fails[key] === 3)
    bot.log(`${label}: failed 3x — ${questLocDiagnostic()}`);
  return fails[key];
}

export function questClearFailure(store, key) {
  if (store.stepFails)
    delete store.stepFails[key];
}

const QUEST_WALK_TRIES = 8, QUEST_WALK_MS = 120000, QUEST_WALK_MEMORY_MS = 600000;

// After a walk to `stand`: is the bot within `radius` of it? If not, and it is no nearer than it has been before, that is a
// failed walk. After so many of them in a row, over two minutes at least (a jammed door is tried again after one), the place goes into
// `data.stuckWalk`, and the quest runner stops the quest. `data`: the job's, as the quest may have been left in the meantime.
export function questWalkedTo(bot, data, stand, radius, label) {
  const there = isWithinTile(stand, radius), here = getTileCoords(localTile());
  if (!data || !here)
    return there;
  const at = getTileCoords(stand), key = `${at.x},${at.z},${at.level}`, walks = data.walkFails ??= {};
  if (there) {
    delete walks[key];
    return true;
  }
  const now = Date.now(), far = planarDist(here, at) + 64 * Math.abs(here.level - at.level);
  const old = walks[key] && now - walks[key].at < QUEST_WALK_MEMORY_MS ? walks[key] : null;
  if (!old || far < old.far)
    walks[key] = { fails: old ? 0 : 1, far, since: now, at: now };
  else if (!Game.inCombat()) {
    Object.assign(old, { fails: old.fails + 1, at: now });
    if (old.fails === 3)
      bot.log(`walk to ${label}: failed 3x — ${questLocDiagnostic()}`);
    if (old.fails >= QUEST_WALK_TRIES && now - old.since >= QUEST_WALK_MS)
      data.stuckWalk = label;
  }
  return false;
}

// Server-stage tracking. `stages` lists [progress, regex] from the last stage to the first; the journal
// repeats every finished step, so each regex must match only the line unique to its stage.
function questJournalProgress(text, stages) {
  const flat = String(text ?? "").toLowerCase().replace(/@\w{3}@/g, "").replace(/[|\s]+/g, " ");
  return stages.find(([, re]) => re.test(flat))?.[0] ?? 0;
}

// Remembers a stage the bot just watched happen; a journal read after this point overrules it.
export function questSetProgress(job, progress) {
  job.data.progress = progress;
  job.data.progressAt = Date.now();
  job.journalDirty = true;
}

// `floor` is the least progress the held items prove, used until the journal has been read.
export function questProgress(job, stages, floor = 1) {
  const fromJournal = questJournalProgress(job.journalText, stages);
  const journalIsNewer = fromJournal > 0 && !job.journalTimeouts && (job.journalAt ?? 0) > (job.data.progressAt ?? 0);
  return journalIsNewer ? fromJournal : Math.max(fromJournal, job.data.progress ?? floor);
}

function countQuestItem(id, nameRe = null) {
  const items = Inventory.items();
  let total = 0;
  for (const i of items) {
    if (!i)
      continue;
    if (typeof id === "number" && id > 0 && i.id === id) {
      total += i.count ?? 1;
      continue;
    }
    if (nameRe instanceof RegExp && nameRe.test(String(i.name ?? ""))) {
      total += i.count ?? 1;
    } else if (typeof nameRe === "string" && nameRe && lcName(i.name) === lcName(nameRe)) {
      total += i.count ?? 1;
    }
  }
  return total;
}

export function questHasAnyGearOrWeapon(allowRunes = false, allowIds = []) {
  return findQuestGearOrWeapon(allowRunes, allowIds) !== null;
}

// The first worn or carried thing that counts as gear, or null.
function findQuestGearOrWeapon(allowRunes, allowIds) {
  const allowSet = new Set(allowIds);
  for (const eq of Equipment.items()) {
    if (eq && !allowSet.has(eq.id))
      return eq;
  }
  for (const item of Inventory.items()) {
    if (!item || allowSet.has(item.id))
      continue;
    const nm = String(item.name ?? "");
    if (!allowRunes && QUEST_RUNE_RE.test(nm))
      return item;
    if (QUEST_FORBIDDEN_GEAR_RE.test(nm))
      return item;
  }
  return null;
}

function questEatIfNeeded(bot, minFraction = null) {
  const frac = minFraction ?? (bot.settings.num("eatBelowPercent", 60) / 100);
  if (Skills.hpFraction() >= frac)
    return null;
  return bot.heldFood();
}

export async function sustainQuestHp(bot, minFraction = null) {
  if (Bank.isOpen() || Shop.isOpen() || ChatDialog.isOpen())
    return false;
  const food = questEatIfNeeded(bot, minFraction);
  if (!food)
    return false;
  bot.status = `quest sustain: eating ${food.name}`;
  await food.interact("Eat");
  await Execution.delayTicks(3);
  return true;
}

export async function openNearbyDoor(bot, aroundTile, radius = 6, opts = {}) {
  const around = aroundTile ?? localTile();
  return await openBlockingDoor(around, {
    bot,
    aroundTile: around,
    radius,
    names: opts.names ?? ["Door", "Large door", "Prison door", "Gate"],
    ops: opts.ops ?? ["Open"],
    verifyTargetReach: false
  });
}

export async function climbTransition(bot, { locNames = ["Staircase", "Ladder", "Stairs"], direction = "up", anchorTile, targetCheck, radius = 8, label = "transition", extraOps = null }) {
  const here = localTile();
  if (here && targetCheck(here))
    return true;
  if (anchorTile && !isWithinTile(anchorTile, radius)) {
    bot.status = `walking to ${label}`;
    await bot.safeWalkNear(anchorTile, Math.min(3, radius), label);
    const afterWalk = localTile();
    if (afterWalk && targetCheck(afterWalk))
      return true;
    if (!isWithinTile(anchorTile, radius + 3))
      return false;
  }

  const nameSet = new Set(locNames.map((nm) => lcName(nm)));
  const dirRe = direction === "down" ? /^climb[- ]?down$/i : /^climb[- ]?up$/i;
  const optRe = direction === "down" ? /down/i : /up/i;

  let loc = Locs.query()
    .where((l) => {
      if (!l || !nameSet.has(lcName(l.name)))
        return false;
      if (Array.isArray(extraOps) && extraOps.length > 0)
        return true;
      try {
        return l.actions().some((a) => dirRe.test(String(a ?? "").trim()));
      } catch {
        return false;
      }
    })
    .withinOf(anchorTile ?? localTile(), radius + 4)
    .nearest();

  let isTwoWay = false;
  if (!loc) {
    loc = Locs.query()
      .where((l) => {
        if (!l || !nameSet.has(lcName(l.name)))
          return false;
        try {
          return l.actions().some((a) => /^(?:climb|open|enter|climb-over)$/i.test(String(a ?? "").trim()));
        } catch {
          return false;
        }
      })
      .withinOf(anchorTile ?? localTile(), radius + 4)
      .nearest();
    isTwoWay = !!loc;
  }

  if (!loc) {
    await openNearbyDoor(bot, anchorTile ?? localTile(), 6);
    return false;
  }

  try {
    const acts = loc.actions();
    if (direction === "down" && acts.some((a) => /^open$/i.test(String(a ?? "").trim())) && !acts.some((a) => dirRe.test(String(a ?? "").trim()))) {
      bot.status = `opening ${loc.name || label}`;
      await interactAny(loc, ["Open"]);
      await Execution.delayTicks(2);
      const reopened = Locs.query()
        .where((l) => l && nameSet.has(lcName(l.name)))
        .withinOf(anchorTile ?? localTile(), radius + 4)
        .nearest();
      if (reopened)
        loc = reopened;
    }
  } catch (err) { rethrowStop(err); }

  try {
    const lt = loc.tile();
    if (lt && !inReach(lt)) {
      await openNearbyDoor(bot, lt, 6);
    }
  } catch (err) { rethrowStop(err); }

  bot.status = `climbing ${direction} (${label})`;
  const ops = Array.isArray(extraOps) && extraOps.length > 0
    ? extraOps
    : (isTwoWay
      ? ["Climb", ...(direction === "down" ? ["Climb-down", "Climb down"] : ["Climb-up", "Climb up"]), "Enter", "Open"]
      : (direction === "down" ? ["Climb-down", "Climb down", "Climb", "Enter"] : ["Climb-up", "Climb up", "Climb"]));
  if (!await interactAny(loc, ops))
    return false;

  await Execution.delayUntil(() => targetCheck(localTile()) || ChatDialog.isOpen(), 5000);
  await driveChatDialog(optRe, {
    maxSteps: 4, requireOpen: true, stopWhen: () => targetCheck(localTile()),
    breakOnMatch: true, breakOnNoMatch: true, waitAfterOptionMs: 4500
  });
  await Execution.delayTicks(1);
  return targetCheck(localTile());
}

export async function talkThrough(bot, npcNames, tile, optionMatchers = [], opts = {}) {
  const names = Array.isArray(npcNames) ? npcNames : [npcNames];
  const radius = opts.radius ?? 8;
  const maxPages = opts.maxPages ?? 36;
  const label = opts.label ?? names[0];

  const findNpc = () => Npcs.query().name(...names).within(Math.max(14, radius + 6)).nearest();
  let npc = findNpc();

  if (!npc || (tile && !isWithinTile(tile, radius))) {
    const here = localTile();
    if (tile && (!here || chebyshevDist(here, tile) > radius || (here.level ?? 0) !== (tile.level ?? 0))) {
      bot.status = `walking to ${label}`;
      await bot.safeWalkNear(tile, Math.min(3, radius), label);
      npc = findNpc();
    }
  }

  if (!npc) {
    if (tile)
      await openNearbyDoor(bot, tile, 6);
    await Execution.delayTicks(2);
    return { talked: false, pages: 0, optionsPicked: [], texts: [] };
  }

  if (!opts.noDoorOpen) {
    try {
      const nt = npc.tile();
      if (nt && !inReach(nt)) {
        await openNearbyDoor(bot, nt, 6);
        await openNearbyDoor(bot, localTile(), 5);
      }
    } catch (err) { rethrowStop(err); }
  }

  bot.status = `talking to ${npc.name || label}`;
  if (!ChatDialog.isOpen()) {
    const clicked = await interactAny(npc, ["Talk-to", "Talk to", "Talk"]);
    if (!clicked) {
      if (!opts.noDoorOpen)
        await openNearbyDoor(bot, tile ?? localTile(), 6);
      return { talked: false, pages: 0, optionsPicked: [], texts: [] };
    }
    await Execution.delayUntil(() => ChatDialog.isOpen(), 5500);
  }

  return await advanceQuestDialog(bot, optionMatchers, { maxPages, label, fallbackFirstOption: opts.fallbackFirstOption });
}

const QUEST_REFUSAL_RE = /^(?:no\b|nope\b|not (?:now|right now|really)\b|sorry\b|i'?m sorry|i'?ll leave|never ?mind)|had enough|no longer want|not interested|can'?t help|won'?t be|sounds boring/i;

export async function advanceQuestDialog(bot, optionMatchers = [], opts = {}) {
  if (!ChatDialog.isOpen())
    return { talked: false, pages: 0, optionsPicked: [], texts: [] };

  const maxPages = opts.maxPages ?? 36;
  const label = opts.label ?? "dialog";
  let pages = 0;
  let idleLoops = 0;
  const optionsPicked = [];
  const texts = [];

  for (let step = 0; step < maxPages; step++) {
    if (bot.hasUrgentQmInterrupt())
      break;
    if (!ChatDialog.isOpen()) {
      await Execution.delayTicks(1);
      if (!ChatDialog.isOpen())
        break;
    }

    try {
      const curTexts = ChatDialog.texts();
      if (curTexts.length > 0) {
        texts.push(curTexts.join(" "));
        bot.noteObservedProgress(`dialogue:${texts.at(-1)}`);
      }
    } catch { /* ignore */ }

    if (ChatDialog.canContinue()) {
      await ChatDialog.continue();
      pages++;
      idleLoops = 0;
      await Execution.delayTicks(1);
      continue;
    }

    const optsList = ChatDialog.options();
    if (optsList.length > 0) {
      let chosen = null;
      for (const matcher of optionMatchers) {
        if (matcher instanceof RegExp) {
          chosen = optsList.find((o) => matcher.test(String(o ?? "").trim()));
        } else if (typeof matcher === "string") {
          const needle = matcher.toLowerCase();
          chosen = optsList.find((o) => String(o ?? "").toLowerCase().includes(needle));
        }
        if (chosen)
          break;
      }
      if (!chosen && opts.fallbackFirstOption)
        chosen = optsList.find((o) => !QUEST_REFUSAL_RE.test(String(o ?? "").trim()));
      if (chosen) {
        optionsPicked.push(chosen);
        await ChatDialog.chooseOption(chosen);
        pages++;
        idleLoops = 0;
        await Execution.delayTicks(2);
        continue;
      }
      bot.log(`native quest dialog [${label}]: unmatched options [${optsList.join(" | ")}]`);
      break;
    }

    idleLoops++;
    if (idleLoops >= 4)
      break;
    await Execution.delayTicks(1);
  }

  return { talked: true, pages, optionsPicked, texts };
}

export async function ensureQuestLoadout(bot, { required = [], optionalFood = 0, bankTile = null, keepIds = [] }) {
  const hasAllRequired = () => required.every((req) => {
    const ids = Array.isArray(req.anyOf) && req.anyOf.length ? req.anyOf : [req.id];
    const total = ids.reduce((s, id) => s + invCountById(id), 0);
    return total >= (req.qty ?? 1);
  });
  const foodNeed = Math.max(0, optionalFood - bot.foodInPack());
  // Stackables take one slot in all, everything else one slot each.
  const freeNeed = required.reduce((s, r) => {
    const ids = Array.isArray(r.anyOf) && r.anyOf.length ? r.anyOf : [r.id];
    const held = ids.reduce((t, id) => t + invCountById(id), 0);
    if (QUEST_STACKABLE_RE.test(itemName(r.id)))
      return s + (held > 0 ? 0 : 1);
    return s + Math.max(0, (r.qty ?? 1) - held);
  }, 0);

  if (hasAllRequired() && (foodNeed <= 0 || bot.foodCount() <= 0 || invFree() === 0))
    return "ready";

  const targetBank = (bankTile && bot.isValid2004BankTile(bankTile)) ? { name: "quest bank", tile: bankTile } : bot.resolveNearestBank(true);
  if (!targetBank)
    return "missing_items";
  if (!isWithinTile(targetBank.tile, 6)) {
    bot.status = `quest prep: walking to ${targetBank.name}`;
    await bot.safeWalkNear(targetBank.tile, 2, targetBank.name);
    return "in_progress";
  }

  if (!await bot.openBankReady()) {
    await Execution.delayTicks(3);
    return "in_progress";
  }

  const keepSet = new Set(keepIds);
  for (const r of required) {
    keepSet.add(r.id);
    for (const alt of r.anyOf ?? [])
      keepSet.add(alt);
  }
  const keepNames = new Set(["Coins"]);
  for (const item of Inventory.items()) {
    if (!item || !item.name)
      continue;
    if (keepSet.has(item.id) || FOOD_PREF.some((f) => lcName(f) === lcName(item.name)))
      keepNames.add(item.name);
  }
  if (invFree() < freeNeed + foodNeed + 2)
    await safeDepositAllExcept([...keepNames]);

  let missingAny = false;
  for (const req of required) {
    if (!await withdrawQuestReq(req))
      missingAny = true;
  }

  await bot.withdrawFood(Math.max(0, optionalFood - bot.foodInPack()));

  await bot.closeBankAndSync();
  if (missingAny)
    return "missing_items";
  return hasAllRequired() ? "ready" : "in_progress";
}

// Withdraws what is still missing of one quest requirement ({ id | anyOf, qty }) from the open bank.
async function withdrawQuestReq(req, countWorn = false) {
  const ids = Array.isArray(req.anyOf) && req.anyOf.length ? req.anyOf : [req.id];
  const wornQty = countWorn ? Equipment.items().filter((i) => i && ids.includes(i.id)).length : 0;
  const deficit = () => Math.max(0, (req.qty ?? 1) - wornQty - ids.reduce((s, id) => s + invCountById(id), 0));
  for (const id of ids) {
    if (deficit() <= 0)
      break;
    const inBank = Bank.items().filter((i) => i && i.id === id).reduce((s, i) => s + (i.count ?? 1), 0);
    if (inBank > 0)
      await safeWithdrawById(id, Math.min(deficit(), inBank));
  }
  return deficit() <= 0;
}

export async function questStripGearAtBank(bot, { bankTile = null, required = [], optionalIds = [], optionalFood = 14, allowRunes = false, allowIds = [], label = "strip gear" }) {
  if (bot.activeJob?.data)
    bot.activeJob.data.fightKit = null; // nothing is worn on purpose from here on
  const safeAllowIds = [
    ...allowIds,
    ...required.flatMap((r) => (Array.isArray(r.anyOf) ? r.anyOf : [r.id])),
    ...optionalIds.flatMap((r) => (Array.isArray(r.anyOf) ? r.anyOf : [r.id]))
  ];
  const hasAllRequired = () => required.every((req) => {
    const ids = Array.isArray(req.anyOf) && req.anyOf.length ? req.anyOf : [req.id];
    return ids.reduce((s, id) => s + invCountById(id), 0) >= (req.qty ?? 1);
  });
  const foodNeed = Math.max(0, optionalFood - bot.foodInPack());

  if (!questHasAnyGearOrWeapon(allowRunes, safeAllowIds) && hasAllRequired() && (foodNeed <= 0 || bot.foodCount() <= 0))
    return "ready";

  const targetBank = (bankTile && bot.isValid2004BankTile(bankTile)) ? { name: "quest bank", tile: bankTile } : bot.resolveNearestBank(true);
  if (!targetBank)
    return "missing_items";
  if (!isWithinTile(targetBank.tile, 6)) {
    bot.status = `${label}: walking to ${targetBank.name}`;
    await bot.safeWalkNear(targetBank.tile, 2, targetBank.name);
    return "in_progress";
  }

  const wornBefore = Equipment.items().filter(Boolean);
  if (wornBefore.length > 0 && invFree() < wornBefore.length) {
    if (await bot.openBankReady()) {
      await safeDepositAllExcept([]);
      await bot.closeBankAndSync();
    }
  }
  for (const eq of Equipment.items().filter(Boolean)) {
    try {
      if (eq.name) {
        await Equipment.unequip(eq.name);
        await Execution.delayTicks(1);
      }
    } catch (err) { rethrowStop(err); }
  }

  if (!await bot.openBankReady()) {
    await Execution.delayTicks(3);
    return "in_progress";
  }

  await safeDepositAllExcept([]);
  await Execution.delayTicks(1);

  let missingAny = false;
  for (const req of required) {
    if (!await withdrawQuestReq(req))
      missingAny = true;
  }

  for (const opt of optionalIds) {
    if (invFree() <= 1)
      break;
    await withdrawQuestReq(opt);
  }

  await bot.withdrawFood(Math.max(0, optionalFood - bot.foodInPack()));

  await bot.closeBankAndSync();
  if (missingAny)
    return "missing_items";
  const gear = findQuestGearOrWeapon(allowRunes, safeAllowIds);
  const data = bot.activeJob?.data;
  if (!gear && hasAllRequired()) {
    if (data)
      data.stripTries = 0;
    return "ready";
  }
  // The pack changes on every round, so the stall guard never sees this loop
  if (data && (data.stripTries = (data.stripTries ?? 0) + 1) >= STRIP_MAX_TRIES) {
    data.stripTries = 0;
    bot.log(`${label}: packed ${STRIP_MAX_TRIES} times without success${gear ? ` - ${gear.name} still counts as gear` : ""} - putting the quest off`);
    return "missing_items";
  }
  return "in_progress";
}

// With `minFood` above 0 nobody leaves for a fight with less food than that, or without a weapon in hand. The answer is then
// "not_ready", and the runner ends the step even when the quest does not pass that on (job.data.fightNotReady).
export async function questPrepCombatAtBank(bot, { bankTile = null, required = [], optionalFood = 16, skipSlots = [], forceEquipIds = [], keepIds = [], minFood = 0, needWeapon = true, safespotQuest = null, label = "quest combat prep" }) {
  const skipSet = new Set(skipSlots);
  const notReady = (yes) => {
    if (bot.activeJob?.data)
      bot.activeJob.data.fightNotReady = yes;
  };
  notReady(false);
  const targetBank = (bankTile && bot.isValid2004BankTile(bankTile)) ? { name: "quest bank", tile: bankTile } : bot.resolveNearestBank(true);
  if (!targetBank)
    return "missing_items";
  if (!isWithinTile(targetBank.tile, 6)) {
    bot.status = `${label}: walking to ${targetBank.name}`;
    await bot.safeWalkNear(targetBank.tile, 2, targetBank.name);
    return "in_progress";
  }

  if (!await bot.openBankReady()) {
    await Execution.delayTicks(3);
    return "in_progress";
  }

  const keepSet = new Set([...keepIds, ...forceEquipIds]);
  for (const r of required) {
    keepSet.add(r.id);
    for (const alt of r.anyOf ?? [])
      keepSet.add(alt);
  }
  const keepNames = new Set();
  for (const item of Inventory.items()) {
    if (!item || !item.name)
      continue;
    if (keepSet.has(item.id) || ALL_TELE_JEWELRY_IDS.has(item.id))
      keepNames.add(item.name);
  }
  await safeDepositAllExcept([...keepNames]);

  const { toWear } = await bot.prepareCombatGearAtBank({ style: "melee", skipSlots: skipSet, allowShop: false });
  for (const fid of forceEquipIds) {
    const worn = Equipment.items().some((i) => i && i.id === fid);
    if (!worn && invCountById(fid) === 0) {
      const inBank = Bank.items().some((i) => i && i.id === fid);
      if (inBank && await safeWithdrawById(fid, 1)) {
        const nm = Inventory.items().find((i) => i && i.id === fid)?.name ?? "";
        toWear.push({ id: fid, name: nm });
      }
    } else if (!worn && invCountById(fid) > 0) {
      const nm = Inventory.items().find((i) => i && i.id === fid)?.name ?? "";
      toWear.push({ id: fid, name: nm });
    }
  }

  let missingAny = false;
  for (const req of required) {
    if (!await withdrawQuestReq(req, true)) {
      missingAny = true;
      bot.log(`${label}: short of item ${req.id} (${req.qty} wanted)`);
    }
  }

  // Runes, or a bow and arrows, for the fights that can be won from a safe spot.
  const supplies = safespotQuest ? safespotSupplies(bot, safespotQuest) : null;
  let gotSupplies = false;
  for (const item of supplies ?? []) {
    if (await withdrawQuestReq(item, true))
      gotSupplies = true;
  }

  // A two-handed weapon needs room for the weapon and the shield it replaces.
  const swapRoom = toWear.some((g) => forceEquipIds.includes(g.id)) ? 2 : 0;
  await bot.withdrawFood(Math.max(0, Math.min(optionalFood - bot.foodInPack(), swapRoom ? invFree() - swapRoom : 28)));

  await bot.closeBankAndSync();
  // Out of runes or arrows after a retreat: stock up first instead of going back in to fight by hand
  const safespotted = minFood > 0 && safespotQuest ? QUEST_CATALOG.find((q) => q.aioId === safespotQuest) : null;
  if (safespotted && ["ammo", "combat"].includes(bot.questFightShortfall(safespotted)?.kind)) {
    notReady(true);
    return "not_ready";
  }
  const data = bot.activeJob?.data;
  if (toWear.length > 0) {
    const left = await bot.wearAndCheck(toWear, label);
    if (left.some((e) => !forceEquipIds.includes(e.id)) && data && (data.wearTries = (data.wearTries ?? 0) + 1) <= 3)
      return "in_progress"; // back into the bank for the next best piece
  }
  if (data)
    data.wearTries = 0;
  if (missingAny)
    return "missing_items";
  // New gear passes through the pack before it is worn and takes the food's slots: a second visit fills them.
  if (data && bot.foodInPack() < minFood && toWear.length > 0 && invFree() > 0 && !data.foodAgain) {
    data.foodAgain = true;
    return "in_progress";
  }
  if (data)
    data.foodAgain = false;
  // A quest that brings its own weapon (Silverlight, Excalibur) skips the slot and names it in forceEquipIds.
  const armed = () => (skipSet.has("weapon")
    ? forceEquipIds.every((fid) => Equipment.items().some((i) => i && i.id === fid))
    : bot.isWearingCombatItem(bot.bestGearFor("weapon")));
  if (bot.foodInPack() < minFood || (minFood > 0 && needWeapon && (!supplies || !gotSupplies) && !armed())) {
    notReady(true);
    bot.log(`${label}: not enough food (${bot.foodInPack()}/${minFood}) or no weapon - not going in like this`);
    return "not_ready";
  }
  if (data && !PARKED_QUESTS.has(bot.activeJob.aioId)) { // what is right now has to be right before the first blow as well: questFitForFight()
    data.fightKit = {
      food: minFood,
      wear: skipSet.has("weapon") ? forceEquipIds.filter((fid) => Equipment.items().some((i) => i?.id === fid)) : [],
      weapon: !skipSet.has("weapon") && COMBAT_MELEE_SLOTS.weapon.some((e) => bot.isWearingCombatItem(e))
    };
  }
  return "ready";
}

// Is the kit this quest left the bank with still there? For the moment before a fight: before the first blow, and before a step
// that brings the monster, such as a coffin or a gate. Only what was there at the bank is asked for, so stages without a weapon
// stay possible. `critical`: items without which the fight cannot be won. `food`: half of the bank's minimum when not given.
// `weapon` false: the fight brings a weapon of its own, or needs none. What is in the pack is put on first.
// `needs`: the food this fight asks for at the bank. It holds without a kit on record too, after a restart for instance, and then
// a weapon has to be there as well. Returns "" or what is missing.
export async function questFightGap(bot, { critical = [], food = null, weapon = true, needs = null } = {}) {
  const kit = bot.activeJob?.data?.fightKit;
  const worn = (id) => Equipment.items().some((i) => i?.id === id);
  const lost = critical.find((id) => !worn(id) && invCountById(id) < 1);
  if (lost !== undefined)
    return `${itemName(lost)} is gone`;
  const need = food ?? Math.ceil((needs ?? kit?.food ?? 0) / 2);
  if (bot.foodInPack() < need)
    return `only ${bot.foodInPack()} food`;
  if (!weapon || (!kit && needs === null))
    return "";
  const own = kit?.wear ?? [];
  const melee = kit ? kit.weapon : true;
  const armed = () => own.every(worn) && (!melee || COMBAT_MELEE_SLOTS.weapon.some((e) => bot.isWearingCombatItem(e)));
  if (armed())
    return "";
  const pack = melee ? COMBAT_MELEE_SLOTS.weapon.find((e) => invCountById(e.id) > 0 && bot.canWearCombatItem(e)) : null;
  const list = [...own.filter((id) => !worn(id) && invCountById(id) > 0).map((id) => ({ id, name: itemName(id) })), ...(pack ? [pack] : [])];
  if (list.length > 0)
    await bot.equipGearList(list, "before the fight");
  return armed() ? "" : "the weapon is gone";
}

const UNFIT_MAX = 6;
const PARKED_QUESTS = new Set(["heroquest", "shieldofarrav"]);
const FIGHT_MEMORY_MS = 6000;

// A fight that is really going on with this very monster, in this job: it was after us, or it took our attack, in the last six
// seconds. `forms`: the ids of one monster that changes its shape in the middle of the fight.
function isFightGoing(bot, target, forms) {
  const on = bot.questFightOn;
  const same = !!on && on.job === bot.activeJob && on.index === target.index
    && (on.id === target.id || (forms.includes(on.id) && forms.includes(target.id)));
  return same && Date.now() - on.at < FIGHT_MEMORY_MS;
}

// Only after a blow or a spell was accepted, or when it is after us. Passing a check is no fight.
export function noteQuestStrike(bot, target) {
  bot.questFightOn = { job: bot.activeJob, index: target.index, id: target.id, at: Date.now() };
}

// What a new fight asks for: nothing against one that is already after us, no food once more in the middle of a fight. "In combat"
// alone says only that somebody was hit in the last six seconds, not by whom.
export async function questMayStrike(bot, target, needs, forms = []) {
  if (target.targetsMe?.()) {
    noteQuestStrike(bot, target);
    return true;
  }
  const going = isFightGoing(bot, target, forms);
  if (!going)
    bot.questFightOn = null;
  const fit = needs === "nothing"
    || await questFitForFight(bot, { ...(typeof needs === "object" ? needs : { needs }), ...(going ? { food: 0 } : {}) });
  if (!fit)
    bot.questFightOn = null;
  return fit;
}

export async function questFitForFight(bot, opts = {}) {
  const gap = await questFightGap(bot, opts);
  const data = bot.activeJob?.data;
  if (gap)
    bot.log(`not starting this fight: ${gap} - back for a new kit`);
  if (data) {
    data.unfit = gap ? (data.unfit ?? 0) + 1 : 0;
    if (data.unfit >= UNFIT_MAX) // a new kit did not help either: the quest waits for supplies
      Object.assign(data, { unfit: 0, fightNotReady: true });
  }
  return !gap;
}

export async function questLootGroundItems(bot, { ids = [], nameRe = null, anchorTile = null, radius = 14 }) {
  const idSet = new Set(ids);
  const gi = GroundItems.query()
    .where((g) => {
      if (!g)
        return false;
      if (idSet.size > 0 && idSet.has(g.id))
        return true;
      if (nameRe instanceof RegExp && nameRe.test(String(g.name ?? "")))
        return true;
      return false;
    })
    .withinOf(anchorTile ?? localTile(), radius)
    .nearest();
  if (!gi)
    return false;
  if (invFree() === 0) {
    const bite = bot.heldFood();
    if (bite) {
      await bite.interact("Eat");
      await Execution.delayTicks(3);
    } else {
      return false;
    }
  }
  const before = invCountById(gi.id);
  bot.status = `looting ${gi.name || gi.id}`;
  await interactAny(gi, ["Take"]);
  await Execution.delayUntil(() => invCountById(gi.id) > before, 4000);
  return invCountById(gi.id) > before;
}

const QUEST_PROTECT_NPC_LEVEL = 60;

export const PROTECT_MELEE = "Protect from Melee";
export const PROTECT_MISSILES = "Protect from Missiles";

// Switches to one protection prayer, or to none; quietly does nothing without the level or the points.
export async function questProtect(wanted) {
  for (const prayer of [PROTECT_MELEE, PROTECT_MISSILES]) {
    const on = prayer === wanted && Prayer.available(prayer);
    if (Prayer.active(prayer) && !on)
      await Prayer.set(prayer, false);
  }
  if (wanted && Prayer.available(wanted) && !Prayer.active(wanted))
    await Prayer.set(wanted, true);
}

export async function questFightAndLoot(bot, { npcNames, npcIds = null, anchorTile, radius = 14, lootIds = [], lootNameRe = null, minFoodHp = 0.55, retreatHp = 0.30, dialogMatchers = [], useMagicSpell = null, safespotTile = null, protect = PROTECT_MELEE, needs = null, forms = [], label = "quest target" }) {
  if (ChatDialog.isOpen()) {
    await advanceQuestDialog(bot, dialogMatchers, { label, fallbackFirstOption: false });
    return "dialog";
  }

  if (await sustainQuestHp(bot, minFoodHp))
    return "fought";

  if (Skills.hpFraction() < retreatHp && !bot.heldFood())
    return "retreat_low_hp";

  if ((lootIds.length > 0 || lootNameRe) && await questLootGroundItems(bot, { ids: lootIds, nameRe: lootNameRe, anchorTile, radius }))
    return "looted";

  if (safespotTile && useMagicSpell && !isWithinTile(safespotTile, 0)) {
    bot.status = `${label}: moving to safespot`;
    await walkNear(safespotTile, 0, false);
    return "fought";
  }

  const names = Array.isArray(npcNames) ? npcNames : [npcNames];
  const wanted = (n) => !npcIds || npcIds.includes(n?.id);
  const near = () => Npcs.query().name(...names).where(wanted).withinOf(anchorTile ?? localTile(), radius);
  // Attack only runs up to a wall, so a target in a closed room needs a walk through its door first.
  // Short legs, because the eating above only happens in between.
  const closest = useMagicSpell ? null : near().nearest();
  if (!closest || Reachability.canReach(closest.tile(), { adjacentOk: true })) {
    bot.questFightWalkLegs = 0;
  } else if (bot.questFightWalkLegs < 15) {
    bot.questFightWalkLegs++;
    bot.status = `walking up to ${label}`;
    await Traversal.walkResilient(closest.tile(), { radius: 1, attempts: 1, timeoutMs: 9000 });
    return "fought";
  }
  if (Game.inCombat() && !useMagicSpell) {
    bot.status = `fighting ${label}`;
    // Only one monster can fight us at a time in most places. When a bystander got to us first the target
    // cannot be hit, so after two tries kill the bystander before going back to the target.
    const foe = near().where((n) => n.targetsMe()).nearest();
    const isTarget = (n) => wanted(n) && names.some((name) => lcName(name) === lcName(n.name));
    const bystander = foe ? null : Npcs.query().where((n) => n.targetsMe() && !isTarget(n)).action("Attack").within(3).nearest();
    if (foe || !bystander)
      bot.questFightMisses = 0;
    let target = foe ?? (bystander && bot.questFightMisses >= 2 ? bystander : near().nearest());
    if (target && !await questMayStrike(bot, target, needs, forms)) {
      if (!bystander)
        return "retreat_low_hp";
      target = bystander; // no new fight like this, but we do defend ourselves
    }
    if (((foe ?? bystander)?.level ?? 0) >= QUEST_PROTECT_NPC_LEVEL)
      await questProtect(protect);
    if (target && Date.now() - bot.questFightClickAt > (foe ? 9000 : 4500)) {
      bot.questFightClickAt = Date.now();
      if (bystander)
        bot.questFightMisses++;
      if (await interactAny(target, ["Attack"]))
        noteQuestStrike(bot, target);
    }
    await Execution.delayTicks(2);
    return "fought";
  }

  // One somebody else is fighting cannot be attacked, so take a free one first.
  const pick = () => near().where((n) => !n.targetsAnotherPlayer()).nearest() ?? near().nearest();
  let target = pick();
  if (!target && anchorTile && !isWithinTile(anchorTile, Math.min(6, radius))) {
    bot.status = `walking to ${label}`;
    await walkNear(anchorTile, 2, false);
    target = pick();
  }
  if (!target)
    return "no_target";
  if ((target.level ?? 0) >= QUEST_PROTECT_NPC_LEVEL)
    await questProtect(protect);

  if (useMagicSpell) {
    bot.status = `casting ${useMagicSpell} on ${target.name || label}`;
    await Game.castOnNpc(useMagicSpell, target);
    await Execution.delayTicks(3);
    return "fought";
  }

  if (!await questMayStrike(bot, target, needs, forms))
    return "retreat_low_hp";
  bot.status = `attacking ${target.name || label}`;
  bot.questFightClickAt = Date.now();
  if (await interactAny(target, ["Attack"]))
    noteQuestStrike(bot, target);
  await Execution.delayUntil(() => Game.inCombat() || ChatDialog.isOpen(), 3500);
  return "fought";
}

export async function useItemOnQuestLoc(bot, itemId, locPredicate, anchorTile, opts = {}) {
  const item = findQuestItem(itemId, opts.itemNameRe ?? null);
  if (!item)
    return false;
  if (anchorTile && !isWithinTile(anchorTile, opts.radius ?? 8)) {
    bot.status = `walking to ${opts.label ?? "quest object"}`;
    await walkNear(anchorTile, 2, false);
    return false;
  }
  const loc = Locs.query().where(locPredicate).withinOf(anchorTile ?? localTile(), opts.searchRadius ?? 12).nearest();
  if (!loc)
    return false;
  const beforeCount = countQuestItem(item.id, opts.itemNameRe ?? null);
  const outId = opts.expectOutId ?? null;
  const beforeOut = outId !== null ? invCountById(outId) : 0;
  bot.status = `using ${item.name || itemId} on ${loc.name || opts.label || "object"}`;
  await item.useOn(loc);
  await Execution.delayUntil(
    () => countQuestItem(item.id, opts.itemNameRe ?? null) < beforeCount || (outId !== null && invCountById(outId) > beforeOut) || ChatDialog.isOpen(),
    opts.timeoutMs ?? 4500
  );
  if (ChatDialog.canContinue())
    await ChatDialog.continue();
  return countQuestItem(item.id, opts.itemNameRe ?? null) < beforeCount || (outId !== null && invCountById(outId) > beforeOut) || !!opts.allowNoConsume;
}

export function questDiagnosticSnapshot(bot, job) {
  const t = getTileCoords(localTile());
  let nearNpcs = [];
  let nearLocs = [];
  try {
    nearNpcs = (Npcs.query().within(10).results())
      .filter((n) => n && n.name)
      .slice(0, 8)
      .map((n) => n.name);
  } catch { /* ignore */ }
  try {
    nearLocs = (Locs.query().within(8).results())
      .filter((l) => l && l.name)
      .slice(0, 8)
      .map((l) => `${l.id}:${l.name}`);
  } catch { /* ignore */ }
  const invSummary = Inventory.items().filter(Boolean).slice(0, 12).map((i) => `${i.id}:${i.name}x${i.count ?? 1}`).join(", ");
  return `quest=${job.aioId} stage=${job.stage} tile=(${t ? `${t.x},${t.z},${t.level}` : "?"}) inv=[${invSummary}] npcs=[${nearNpcs.join(", ")}] locs=[${nearLocs.join(", ")}]`;
}

// Walks to a quest spot anywhere, by boat when the sea or White Wolf Mountain is in the way. True once there.
// `gp` is what the bot must hold before it boards a ship, so it never gets stuck on Karamja.
export async function questTravel(bot, tile, radius, label, gp = 60) {
  if (isWithinTile(tile, radius))
    return true;
  const hop = bot.planTravelRoute?.(tile, { heldOnly: true })?.firstHop;
  if (hop) {
    if (hop.kind === "spell" && await bot.castSpellbookTeleport?.(hop.spellKey))
      return isWithinTile(tile, radius);
    if (hop.kind === "jewelry" && await bot.rubTeleportJewelry?.(hop.familyKey, hop.destKey))
      return isWithinTile(tile, radius);
    if (hop.kind === "tunnel" && await bot.passMountainTunnel?.(hop.side))
      return isWithinTile(tile, radius);
    if (hop.kind === "shortcut") {
      const choice = bot.bestShortcutFor?.(tile);
      if (choice && await bot.tryCrossShortcut?.(choice, tile))
        return isWithinTile(tile, radius);
    }
  }
  const here = localTile();
  if (isKaramjaTile(tile) && !isKaramjaTile(here))
    await bot.stepTravelToKaramja(gp);
  else if (!isKaramjaTile(tile) && !isKaramjaTile(here) && mountainSideOfTile(here) !== mountainSideOfTile(tile))
    await bot.crossMountainViaBoatBridge(mountainSideOfTile(tile));
  else {
    bot.status = `walking to ${label}`;
    await bot.safeWalkNear(tile, Math.min(2, radius), label);
  }
  return isWithinTile(tile, radius);
}

// The client exposes these readers without concrete result types. Missing data
// must not look like a closed modal or a successful quest interaction.
export function questMainModal() {
  const main = typeof reader?.modals === "function" ? reader.modals()?.main : undefined;
  if (!Number.isInteger(main) || main < -1)
    throw new Error("rs2b0t reader.modals() did not provide a main window ID");
  return main;
}

export function questModalTexts() {
  const lines = typeof reader?.mainModalTexts === "function" ? reader.mainModalTexts() : null;
  if (!Array.isArray(lines) || lines.some((line) => typeof line !== "string"))
    throw new Error("rs2b0t reader.mainModalTexts() did not provide text lines");
  return lines;
}

export function questComponentText(id) {
  if (typeof reader?.ifText !== "function")
    throw new Error("rs2b0t reader.ifText is unavailable");
  const text = reader.ifText(id);
  return typeof text === "string" ? text : "";
}

// ClientAdapter returns true for dispatch, not necessarily for quest progress.
function questWindowAction(bot, method, ...args) {
  try {
    const actions = globalThis.rs2b0t?.actions;
    if (typeof actions?.[method] !== "function")
      throw new Error("rs2b0t.actions." + method + " is unavailable");
    return actions[method](...args) === true;
  } catch (err) {
    rethrowStop(err);
    bot?.recordError?.("questWindow:" + method, err);
    return false;
  }
}

export function questPressButton(comId, bot) {
  return Number.isSafeInteger(comId) && comId >= 0 && questWindowAction(bot, "ifButton", comId);
}

export function questCloseWindow(bot) {
  return questWindowAction(bot, "closeModal");
}

// Game messages for the next few ticks, for what the server only says in the chat box.
export async function hmListen(action, until, ticks) {
  const heard = [];
  const off = events.on("chat.message", (e) => heard.push(String(e?.text ?? "")));
  try {
    if (await action() === false)
      return null;
    for (let i = 0; i < ticks && !until(heard); i++)
      await Execution.delayTicks(1);
  } finally {
    off();
  }
  return heard.join(" | ");
}
