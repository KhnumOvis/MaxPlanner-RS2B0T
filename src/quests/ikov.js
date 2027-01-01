// src/quests/ikov.js: Native Temple of Ikov — boots of lightness, two levers, ice arrows, the Fire Warrior, Winelda, and Lucien banished
// for the Guardians of Armadyl. Their side is the safe one: Lucien is level 14, the guardians are not.
// Stages, ids and tiles from the 289 content (quest_ikov).
import { ChatDialog, DirectNavigator, Equipment, Execution, Game, GroundItems, Inventory, Locs, Npcs, Skills, Tile, Traversal } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isWithinTile, localTile } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { advanceQuestDialog, climbTransition, ensureQuestLoadout, findQuestItem, questFightAndLoot, questFitForFight, questNoteFailure, questPrepCombatAtBank, questProgress, questSetProgress, questStripGearAtBank, questTravel, sustainQuestHp, talkThrough } from "./helpers.js";
import { ardWear, ardWorn } from "./p2pArdougne.js";

const IK_LIT_CANDLE = 33, IK_CANDLE = 36, IK_TINDERBOX = 590, IK_KNIFE = 946, IK_ROOT = 225;
const IK_ARROW = 78, IK_LEVER = 83, IK_STAFF = 84, IK_KEY = 85, IK_LUCIEN_PENDANT = 86, IK_ARMADYL_PENDANT = 87, IK_BOOTS = 88, IK_BOOTS_WORN = 89;
const IK_BOWS = [[861, 50], [859, 50], [857, 40], [855, 40]]; // id, Ranged level; nothing weaker fires ice arrows
const IK_KEEP = [IK_ARROW, IK_LEVER, IK_KEY, IK_LUCIEN_PENDANT, IK_ARMADYL_PENDANT, IK_BOOTS, IK_ROOT];
const IK_ARROWS_WANTED = 20;
const IK_ROOTS_WANTED = 20;
const IK_WARRIOR_NPC = 277, IK_LUCIEN_NPC = 272;

const IK_BANK = BANKS_2004.seers.tile;
const ikAt = (x, z) => new Tile(x, z, 0);
const IK_LUCIEN_INN = ikAt(2573, 3321), IK_LUCIEN_HUT = ikAt(3176, 3478);
const IK_LADDER_TOP = ikAt(2677, 3404), IK_ENTRANCE = ikAt(2677, 9806);
const IK_DARK_DOWN = ikAt(2654, 9808), IK_DARK_UP = ikAt(2641, 9763), IK_WEB_STAND = ikAt(2654, 9765);
const IK_BRIDGE = { minX: 2648, maxX: 2650, minZ: 9828, maxZ: 9829, level: 0 }; // stepping on it carries us across, or into the lava
const IK_LEVER_SPAWN = ikAt(2637, 9819), IK_BRACKET = ikAt(2672, 9804);
const IK_SOUTH_GATE = ikAt(2661, 9803), IK_PAST_SOUTH_GATE = ikAt(2661, 9802);
const IK_FEAR_GATE = ikAt(2661, 9814), IK_PAST_FEAR_GATE = ikAt(2661, 9815);
const IK_TRAP_LEVER = ikAt(2665, 9854), IK_PIT_LADDER = ikAt(2682, 9850);
const IK_FIRE_DOOR = ikAt(2646, 9869), IK_WINELDA = ikAt(2656, 9875);
const IK_KEY_SPAWN = ikAt(2628, 9859), IK_WALL_OUT = ikAt(2643, 9892), IK_WALL_IN = ikAt(2643, 9893), IK_GUARDIANS = ikAt(2643, 9897), IK_WOOD_LADDER = ikAt(2659, 9893);
// Six chests; one has arrows, and a new one is drawn after every find. Each opens from one side only.
const IK_CHESTS = [[2710, 9849], [2719, 9839], [2729, 9849], [2739, 9835], [2745, 9822], [2746, 9848]].map(([x, z]) => ikAt(x, z));

const ikBox = (x1, x2, z1, z2) => (t) => !!t && t.x >= x1 && t.x <= x2 && t.z >= z1 && t.z <= z2;
const ikInTemple = ikBox(2624, 2751, 9728, 9919);
const ikInDark = ikBox(2639, 2655, 9759, 9768);
const ikInPit = ikBox(2672, 2686, 9845, 9856);
const ikWestOfBridge = ikBox(2630, 2647, 9815, 9835);
const ikOnLedge = ikBox(2643, 2658, 9871, 9879);
const ikInWarriorRoom = ikBox(2639, 2652, 9856, 9870);
const ikWithGuardians = (t) => ikBox(2633, 2651, 9894, 9919)(t) || ikBox(2642, 2645, 9893, 9893)(t);
const ikFarSide = (t) => ikInTemple(t) && t.z >= 9856 && t.x < 2688 && (t.z >= 9866 || t.x < 2639) && !ikOnLedge(t) && !ikInWarriorRoom(t) && !ikInPit(t);
const ikInCavern = (t) => ikInTemple(t) && !ikInDark(t) && !ikFarSide(t) && (t.z <= 9802 || t.x >= 2688);

const ikInHall = (t) => ikBox(2624, 2687, 9803, 9814)(t); // between the Door of Fear and the south gate

const ikHas = (id) => invCountById(id) > 0;
const ikBanked = (bot, id) => bot.cachedBankOnly.get(id) ?? 0;
const ikWearsBoots = () => ardWorn(IK_BOOTS) || ardWorn(IK_BOOTS_WORN);
const ikOwns = (bot, id) => ikHas(id) || ardWorn(id) || ikBanked(bot, id) > 0;
const ikIsArrow = (i) => /^ice arrows?$/i.test(String(i?.name ?? "")); // a small stack can carry another id
const ikCount = (items) => items.filter(ikIsArrow).reduce((sum, i) => sum + (i.count ?? 1), 0);
const ikArrows = (bot) => ikCount(Inventory.items()) + ikCount(Equipment.items()) + ikBanked(bot, IK_ARROW);
const ikBow = (bot) => IK_BOWS.find(([id, level]) => Skills.level("ranged") >= level && ikOwns(bot, id))?.[0] ?? 0;
const ikLoc = (ids, within = 6) => Locs.query().where((l) => ids.includes(l.id)).within(within).nearest();

// The journal page for stages 20 and 30 is the same; done lines stay, so the last stage comes first.
const IK_JOURNAL_STAGES = [
  [70, /agreed to help the guardians/],
  [60, /winelda teleported me across/],
  [50, /will teleport me across/],
  [40, /killed it using arrows made of ice/],
  [30, /i found a trap on a/],
  [10, /asked me to retrieve the staff/]
];

// Both gates close behind us. `outer` lies outside `inside`, `inner` within it.
async function ikPassGate(bot, ids, outer, inner, inside = ikInHall) {
  const wasIn = inside(localTile());
  const near = wasIn ? inner : outer;
  const through = () => inside(localTile()) !== wasIn;
  bot.status = "Temple of Ikov: passing a gate";
  if (!isWithinTile(near, 1) && !await Traversal.walkResilient(near, { radius: 1, attempts: 1, timeoutMs: 15000, avoidZones: [IK_BRIDGE] }))
    return false;
  const gate = ikLoc(ids, 4);
  if (gate && await interactAny(gate, ["Open"]))
    await Execution.delayUntil(() => through() || ChatDialog.isOpen(), 4000);
  if (!through() && !ChatDialog.isOpen())
    await DirectNavigator.walkTo(wasIn ? outer : inner, 0, 4000);
  return through();
}

// Short legs, so eating happens in between. Never over the lava bridge by accident.
async function ikWalk(bot, tile, radius, label) {
  if (isWithinTile(tile, radius))
    return true;
  const here = localTile();
  if (ikInTemple(here) && ikInTemple(tile) && (ikInHall(here) !== ikInHall(tile) || ikInCavern(here) !== ikInCavern(tile)) && !ikInDark(here) && !ikInDark(tile)) {
    const south = ikInCavern(here) || ikInCavern(tile);
    if (!await ikPassGate(bot, south ? [89, 90] : [94, 95], south ? IK_PAST_SOUTH_GATE : IK_PAST_FEAR_GATE, south ? IK_SOUTH_GATE : IK_FEAR_GATE))
      return false;
  }
  bot.status = `Temple of Ikov: walking to ${label}`;
  await Traversal.walkResilient(tile, { radius, attempts: 1, timeoutMs: 15000, avoidZones: [IK_BRIDGE] });
  return isWithinTile(tile, radius);
}

async function ikClick(bot, job, ids, ops, stand, label, done) {
  if (!await ikWalk(bot, stand, 1, label))
    return false;
  const loc = ikLoc(ids);
  if (!loc || !await interactAny(loc, ops)) {
    questNoteFailure(bot, job.data, label);
    return false;
  }
  await Execution.delayUntil(() => done() || ChatDialog.isOpen(), 9000);
  if (ChatDialog.isOpen())
    await advanceQuestDialog(bot, [], { label });
  return done();
}

// The bridge holds only someone who weighs nothing: the boots and a nearly empty pack.
async function ikCrossBridge(bot, job, west) {
  const landed = () => ikWestOfBridge(localTile()) === west;
  if (landed())
    return true;
  if (!await ikWearBoots())
    return false;
  if (Game.weight() >= 0) {
    const food = bot.heldFood();
    if (food && Skills.hpFraction() < 1)
      await food.interact("Eat");
    else if (food)
      await interactAny(food, ["Drop"]);
    else
      job.data.light = false; // too heavy without food: pack again
    await Execution.delayTicks(2);
    return false;
  }
  if (!await ikWalk(bot, west ? ikAt(2651, 9828) : ikAt(2647, 9828), 1, "the lava bridge"))
    return false;
  bot.status = "Temple of Ikov: crossing the lava bridge";
  await DirectNavigator.walkTo(west ? ikAt(2650, 9828) : ikAt(2648, 9828), 0, 8000);
  await Execution.delayUntil(landed, 9000);
  return landed();
}

async function ikWearBoots() {
  if (ikWearsBoots())
    return true;
  const boots = findQuestItem(IK_BOOTS);
  if (boots && await interactAny(boots, ["Wear"]))
    await Execution.delayUntil(ikWearsBoots, 3000);
  return ikWearsBoots();
}

// Out of the closed corners: the dark cellar, the trap pit and the far bank of the lava.
async function ikEscapeCorner(bot, job) {
  const here = localTile();
  if (ikInDark(here))
    await ikClick(bot, job, [96], ["Climb-up"], IK_DARK_UP, "the dark stairs", () => !ikInDark(localTile()));
  else if (ikInPit(here))
    await ikClick(bot, job, [101], ["Climb-up"], IK_PIT_LADDER, "the trap pit ladder", () => !ikInPit(localTile()));
  else if (ikWestOfBridge(here))
    await ikCrossBridge(bot, job, false);
  else
    return true;
  return false;
}

async function ikToSurface(bot, job) {
  const here = localTile();
  if (!ikInTemple(here))
    return true;
  if (ikFarSide(here)) { // past the lava the only way out is McGrubor's Wood, with the shiny key
    if (ikWithGuardians(here))
      await ikPushWall(bot, false);
    else if (await ikTakeKey(bot))
      await ikClick(bot, job, [1755], ["Climb-up"], IK_WOOD_LADDER, "the ladder to McGrubor's Wood", () => !ikInTemple(localTile()));
    return false;
  }
  if (!await ikEscapeCorner(bot, job))
    return false;
  if (!await ikWalk(bot, IK_ENTRANCE, 2, "the temple exit"))
    return false;
  await climbTransition(bot, { locNames: ["Ladder"], direction: "up", anchorTile: IK_ENTRANCE, targetCheck: (t) => !!t && !ikInTemple(t), radius: 5, label: "the temple ladder" });
  return !ikInTemple(localTile());
}

async function ikEnter(bot, job) {
  if (ikInTemple(localTile()))
    return true;
  if (!await questTravel(bot, IK_LADDER_TOP, 3, "the Temple of Ikov"))
    return false;
  await climbTransition(bot, { locNames: ["Ladder"], direction: "down", anchorTile: IK_LADDER_TOP, targetCheck: ikInTemple, radius: 5, label: "the temple ladder" });
  return ikInTemple(localTile());
}

const IK_ABORTS = { missing_items: "abort_missing_items", not_ready: "abort_not_ready" };
const ikPrepResult = (prep) => IK_ABORTS[prep] ?? "in_progress";

// Lucien hands out a new pendant when we own none, bank included.
async function ikFetchPendant(bot, job) {
  if (!await ikToSurface(bot, job) || !await questTravel(bot, IK_LUCIEN_INN, 5, "Lucien"))
    return;
  const res = await talkThrough(bot, "Lucien", IK_LUCIEN_INN, [/mighty hero/i, /sounds like a laugh/i], { label: "Lucien", maxPages: 60 });
  if (res.talked)
    job.journalDirty = true;
}

// ---- Boots, levers and the south gate, with next to nothing in the pack ------------------------------------------
async function ikOpenSouthGate(bot, job) {
  const data = job.data;
  if (!data.light) {
    job.stage = "pack_light";
    if (ikInTemple(localTile()) && (ikWearsBoots() || ikHas(IK_BOOTS)) && Game.weight() < 0 && (ikHas(IK_LUCIEN_PENDANT) || ardWorn(IK_LUCIEN_PENDANT))) {
      data.light = true;
      return "in_progress";
    }
    if (!await ikToSurface(bot, job))
      return "in_progress";
    const boots = ikOwns(bot, IK_BOOTS) || ikWearsBoots();
    const lit = ikHas(IK_LIT_CANDLE) || ikBanked(bot, IK_LIT_CANDLE) > 0;
    const candle = lit ? [{ id: IK_LIT_CANDLE, qty: 1 }] : [{ id: IK_CANDLE, qty: 1 }, { id: IK_TINDERBOX, qty: 1 }];
    const prep = await questStripGearAtBank(bot, {
      bankTile: IK_BANK,
      required: boots ? [] : [{ id: IK_KNIFE, qty: 1 }, ...candle],
      optionalIds: [{ id: IK_LUCIEN_PENDANT, qty: 1 }, { id: IK_BOOTS, qty: 1 }, { id: IK_LEVER, qty: 1 }],
      optionalFood: 8, allowIds: [IK_BOOTS_WORN], label: "Temple of Ikov (light)"
    });
    if (prep !== "ready")
      return ikPrepResult(prep);
    data.light = true;
  }
  if (!await ikEnter(bot, job) || !await ardWear(IK_LUCIEN_PENDANT))
    return "in_progress";
  const here = localTile();

  if (!ikWearsBoots() && !ikHas(IK_BOOTS)) {
    job.stage = "fetch_boots";
    if (!ikInDark(here)) {
      if (!ikHas(IK_LIT_CANDLE)) {
        const candle = findQuestItem(IK_CANDLE);
        const box = findQuestItem(IK_TINDERBOX);
        if (candle && box && await box.useOn(candle))
          await Execution.delayUntil(() => ikHas(IK_LIT_CANDLE), 4000);
        else
          data.light = false;
        return "in_progress";
      }
      if (await ikEscapeCorner(bot, job))
        await ikClick(bot, job, [98], ["Climb-down"], IK_DARK_DOWN, "the dark stairs down", () => ikInDark(localTile()));
      return "in_progress";
    }
    if (!await ikWalk(bot, IK_WEB_STAND, 0, "the web") && !isWithinTile(ikAt(2654, 9767), 1))
      return "in_progress";
    const web = ikLoc([733], 3);
    const knife = findQuestItem(IK_KNIFE);
    if (web && knife) {
      await knife.useOn(web); // may need a few tries
      await Execution.delayUntil(() => !ikLoc([733], 3), 4000);
      return "in_progress";
    }
    const boots = GroundItems.query().where((g) => g.id === IK_BOOTS).within(6).nearest();
    if (boots && await interactAny(boots, ["Take"]))
      await Execution.delayUntil(() => ikHas(IK_BOOTS), 6000);
    else
      await Execution.delayTicks(5);
    return "in_progress";
  }
  await ikWearBoots();

  if (data.southGate === undefined && !ikHas(IK_LEVER) && !ikWestOfBridge(here)) { // the client is not told whether the lever was ever pulled
    job.stage = "try_south_gate";
    if (await ikEscapeCorner(bot, job))
      await ikPassSouthGate(bot, job);
    return "in_progress";
  }
  if (!ikHas(IK_LEVER) && !ikLoc([87], 3)) {
    job.stage = "fetch_lever";
    if (!ikWestOfBridge(here)) {
      if (await ikEscapeCorner(bot, job))
        await ikCrossBridge(bot, job, true);
      return "in_progress";
    }
    if (!await ikWalk(bot, IK_LEVER_SPAWN, 1, "the lever"))
      return "in_progress";
    const lever = GroundItems.query().where((g) => g.id === IK_LEVER).within(6).nearest();
    if (lever && await interactAny(lever, ["Take"]))
      await Execution.delayUntil(() => ikHas(IK_LEVER), 6000);
    else
      await Execution.delayTicks(5);
    return "in_progress";
  }
  job.stage = "pull_south_lever";
  if (!await ikEscapeCorner(bot, job) || !await ikWalk(bot, IK_BRACKET, 1, "the lever bracket"))
    return "in_progress";
  const bracket = ikLoc([86], 4);
  const lever = findQuestItem(IK_LEVER);
  if (bracket && lever && await lever.useOn(bracket)) {
    await Execution.delayUntil(() => ChatDialog.isOpen(), 5000);
    await advanceQuestDialog(bot, [], { label: "Lever bracket" });
    await Execution.delayUntil(() => !!ikLoc([87], 4), 3000);
  }
  const mended = ikLoc([87], 4); // stays in place for two minutes
  if (mended && await interactAny(mended, ["Pull"])) {
    await Execution.delayUntil(() => ChatDialog.isOpen(), 7000);
    const res = await advanceQuestDialog(bot, [], { label: "Lever" });
    if (/hidden machinery/i.test(res.texts.join(" ")))
      data.southGate = true;
  }
  return "in_progress";
}

async function ikPassSouthGate(bot, job) {
  if (!ikInCavern(localTile()) && !ikInHall(localTile()) && !await ikWalk(bot, IK_SOUTH_GATE, 1, "the south gate"))
    return false;
  if (ikInCavern(localTile()) || await ikPassGate(bot, [89, 90], IK_PAST_SOUTH_GATE, IK_SOUTH_GATE)) {
    job.data.southGate = true;
    return true;
  }
  if (ChatDialog.isOpen())
    await advanceQuestDialog(bot, [], { label: "South gate" });
  if (isWithinTile(IK_SOUTH_GATE, 1) && questNoteFailure(bot, job.data, "the south gate") >= 2)
    job.data.southGate = false; // locked: the lever was never pulled
  return false;
}

// ---- Ice arrows ------------------------------------------------------------------------------------------------
async function ikGatherArrows(bot, job) {
  const data = job.data;
  if (Skills.hpFraction() < 0.45 && !bot.heldFood())
    data.armed = false;
  if (!data.armed) {
    job.stage = "prep_ice_cavern";
    if (!await ikToSurface(bot, job))
      return "in_progress";
    const prep = await questPrepCombatAtBank(bot, { bankTile: IK_BANK, optionalFood: 22, minFood: 10, keepIds: IK_KEEP, label: "Temple of Ikov (ice cavern)" });
    if (prep !== "ready")
      return ikPrepResult(prep);
    data.armed = true;
  }
  job.stage = "search_ice_chests";
  if (!await ikEnter(bot, job) || !await ikEscapeCorner(bot, job) || !await ikPassSouthGate(bot, job))
    return "in_progress";
  const stand = IK_CHESTS[(data.chest ?? 0) % IK_CHESTS.length];
  if (!await ikWalk(bot, stand, 0, "an ice chest"))
    return "in_progress";
  const shut = ikLoc([103], 2);
  if (shut && await interactAny(shut, ["Open"]))
    await Execution.delayUntil(() => !!ikLoc([104], 2), 4000);
  const open = ikLoc([104], 2);
  const before = ikCount(Inventory.items());
  if (open && await interactAny(open, ["Search"])) {
    await Execution.delayUntil(() => ikCount(Inventory.items()) > before || ChatDialog.isOpen(), 3000);
    if (ChatDialog.isOpen())
      await advanceQuestDialog(bot, [], { label: "Chest" });
  } else {
    questNoteFailure(bot, data, "an ice chest");
  }
  if (ikCount(Inventory.items()) === before) // after a find the same chest may be drawn again
    data.chest = (data.chest ?? 0) + 1;
  return "in_progress";
}

// ---- The Fire Warrior ----------------------------------------------------------------------------------------------
async function ikFightWarrior(bot, job) {
  const data = job.data;
  if (Skills.hpFraction() < 0.4 && !bot.heldFood())
    Object.assign(data, { bowKit: false, noRoots: true }); // more room for food next time
  if (!data.bowKit) {
    job.stage = "prep_fire_warrior";
    if (!await ikToSurface(bot, job))
      return "in_progress";
    const bow = ikBow(bot);
    if (!bow)
      return "abort_missing_items";
    const roots = !data.noRoots && ikBanked(bot, IK_ROOT) + invCountById(IK_ROOT) >= IK_ROOTS_WANTED;
    const prep = await questPrepCombatAtBank(bot, {
      bankTile: IK_BANK, skipSlots: ["weapon", "shield", "amulet"], forceEquipIds: [bow, IK_LUCIEN_PENDANT], keepIds: IK_KEEP,
      required: [{ id: IK_ARROW, qty: Math.max(1, Math.min(60, ikArrows(bot) - ikCount(Equipment.items()))) }, ...(roots ? [{ id: IK_ROOT, qty: IK_ROOTS_WANTED }] : [])],
      optionalFood: roots ? 6 : 20, label: "Temple of Ikov (Fire Warrior)"
    });
    if (prep !== "ready")
      return ikPrepResult(prep);
    if (!ardWorn(bow) || !ardWorn(IK_LUCIEN_PENDANT) || bot.foodInPack() < 5) {
      if (bot.foodInPack() < 5 && data.secondPack) { // the first round leaves room for changing weapons
        if (roots) {
          Object.assign(data, { noRoots: true, secondPack: false });
          return "in_progress";
        }
        return "abort_not_ready";
      }
      data.secondPack = true;
      await ardWear(bow);
      await ardWear(IK_LUCIEN_PENDANT);
      return "in_progress";
    }
    data.bowKit = true;
  }
  if (!await ikEnter(bot, job) || !await ikEscapeCorner(bot, job))
    return "in_progress";

  if (!data.trapLever) {
    job.stage = "disarm_trap_lever";
    if (!await ikWalk(bot, IK_TRAP_LEVER, 1, "the trapped lever"))
      return "in_progress";
    const lever = ikLoc([91], 4);
    if (!lever || !await interactAny(lever, ["Search for traps"]))
      return "in_progress";
    await Execution.delayUntil(() => ChatDialog.isOpen(), 5000);
    const res = await advanceQuestDialog(bot, [], { label: "Trapped lever" });
    const found = res.texts.join(" ");
    if (/find nothing/i.test(found)) { // Thieving under 42: the trap stays armed, and every pull drops us down the shaft for 20 hitpoints
      bot.log(`Temple of Ikov: the trapped lever needs Thieving 42 (now ${Skills.effective("thieving")})`);
      return "abort_not_ready";
    }
    if (!/disable the trap/i.test(found))
      return "in_progress";
    const pull = ikLoc([91], 4);
    if (pull && await interactAny(pull, ["Pull"])) {
      await Execution.delayTicks(5);
      data.trapLever = !ikInPit(localTile());
      job.journalDirty = true;
    }
    return "in_progress";
  }

  job.stage = "fight_fire_warrior";
  const warrior = () => Npcs.query().where((n) => n.id === IK_WARRIOR_NPC).action("Attack").within(15).nearest();
  if (ikCount(Equipment.items()) === 0) {
    const arrows = Inventory.items().find(ikIsArrow);
    if (arrows) {
      await interactAny(arrows, ["Wield"]);
      await Execution.delayUntil(() => ikCount(Equipment.items()) > 0, 3000);
    } else {
      const spent = GroundItems.query().where(ikIsArrow).within(12).nearest();
      if (spent) {
        await interactAny(spent, ["Take"]);
        await Execution.delayUntil(() => ikCount(Inventory.items()) > 0, 5000);
      } else {
        Object.assign(data, { bowKit: false, armed: false }); // all broken; the arrow count sends us back to the chests
        bot.needsReaudit = true;
        data.outOfArrows = true;
      }
    }
    return "in_progress";
  }
  if (Game.combatMode() !== 1)
    Game.setCombatMode(1); // rapid
  const foe = warrior();
  if (!foe) {
    if (data.warriorSeen) { // dead, or gone after ten minutes
      data.warriorSeen = false;
      job.journalDirty = true;
      const spent = GroundItems.query().where(ikIsArrow).within(12).nearest();
      if (spent)
        await interactAny(spent, ["Take"]);
      await Execution.delayTicks(4);
      return "in_progress";
    }
    if (!await ikWalk(bot, IK_FIRE_DOOR, 1, "the Fire Warrior's door")) {
      if (questNoteFailure(bot, data, "the way to the Fire Warrior") % 12 === 0)
        data.trapLever = false; // shut: the lever was searched but never pulled
      return "in_progress";
    }
    if (!await questFitForFight(bot, { food: 3 })) { // he is there as soon as the door opens
      data.bowKit = false;
      return "in_progress";
    }
    const door = ikLoc([93], 4);
    if (door && await interactAny(door, ["Open"]))
      await Execution.delayUntil(() => !!warrior() || !ikInWarriorRoom(localTile()), 12000);
    return "in_progress";
  }
  data.warriorSeen = true;
  bot.status = "Temple of Ikov: shooting the Fire Warrior";
  if (!Game.inCombat() || Date.now() - (data.shotAt ?? 0) > 6000) {
    data.shotAt = Date.now();
    await interactAny(foe, ["Attack"]);
  }
  await Execution.delayTicks(2);
  return "in_progress";
}

// ---- Winelda's lava and the guardians --------------------------------------------------------------------------------
async function ikTalkWinelda(bot, job, progress) {
  const data = job.data;
  const nearHer = ikOnLedge(localTile()) || ikInWarriorRoom(localTile());
  const enough = invCountById(IK_ROOT) >= IK_ROOTS_WANTED;
  if (progress < 60 && !enough && !(progress === 40 && nearHer)) {
    job.stage = "pack_limpwurt_roots";
    if (!await ikToSurface(bot, job))
      return "in_progress";
    const prep = await ensureQuestLoadout(bot, {
      bankTile: IK_BANK, keepIds: [IK_LUCIEN_PENDANT], optionalFood: 5,
      required: [{ id: IK_ROOT, qty: IK_ROOTS_WANTED }, ...(ardWorn(IK_LUCIEN_PENDANT) ? [] : [{ id: IK_LUCIEN_PENDANT, qty: 1 }])]
    });
    if (prep !== "ready")
      return ikPrepResult(prep);
  }
  job.stage = "talk_winelda";
  if (!ikOnLedge(localTile())) {
    if (!ardWorn(IK_LUCIEN_PENDANT) && !await ardWear(IK_LUCIEN_PENDANT)) {
      if (await ikToSurface(bot, job)) {
        const prep = await ensureQuestLoadout(bot, { bankTile: IK_BANK, keepIds: IK_KEEP, optionalFood: 6, required: [{ id: IK_LUCIEN_PENDANT, qty: 1 }] });
        return prep === "ready" ? "in_progress" : ikPrepResult(prep);
      }
      return "in_progress";
    }
    if (!await ikEnter(bot, job) || !await ikEscapeCorner(bot, job))
      return "in_progress";
    if (ikInWarriorRoom(localTile()) && ikLoc([93], 8) && !await ikPassGate(bot, [93], IK_WINELDA, IK_FIRE_DOOR, ikInWarriorRoom))
      return "in_progress";
    if (!await ikWalk(bot, IK_WINELDA, 3, "Winelda"))
      return "in_progress";
  }
  const res = await talkThrough(bot, "Winelda", IK_WINELDA, [/^yes i do/i], { label: "Winelda", maxPages: 40, radius: 6, noDoorOpen: true });
  job.journalDirty = true;
  const text = res.texts.join(" ");
  if (/then we shows them some magic/i.test(text))
    questSetProgress(job, 50);
  if (/hold on tight|certainly/i.test(text)) {
    questSetProgress(job, 60);
    await Execution.delayUntil(() => ikFarSide(localTile()), 12000);
    data.ferried = true;
  }
  return "in_progress";
}

async function ikTakeKey(bot) {
  if (ikHas(IK_KEY))
    return true;
  if (!await ikWalk(bot, IK_KEY_SPAWN, 1, "the shiny key"))
    return false;
  const key = GroundItems.query().where((g) => g.id === IK_KEY).within(6).nearest();
  if (key && await interactAny(key, ["Take"]))
    await Execution.delayUntil(() => ikHas(IK_KEY), 5000);
  else
    await Execution.delayTicks(4);
  return ikHas(IK_KEY);
}

async function ikPushWall(bot, inward) {
  const through = () => ikWithGuardians(localTile()) === inward;
  if (through())
    return true;
  if (!await ikWalk(bot, inward ? IK_WALL_OUT : IK_WALL_IN, 0, "the secret wall"))
    return false;
  const wall = ikLoc([1586], 3);
  if (wall && await interactAny(wall, ["Push"]))
    await Execution.delayUntil(through, 5000);
  if (!through())
    await DirectNavigator.walkTo(inward ? IK_WALL_IN : IK_WALL_OUT, 0, 5000);
  return through();
}

async function ikJoinGuardians(bot, job) {
  if (!ikFarSide(localTile()))
    return await ikTalkWinelda(bot, job, 60);
  job.stage = "join_guardians";
  if (!ikWithGuardians(localTile()) && !await ikTakeKey(bot))
    return "in_progress";
  if (ardWorn(IK_LUCIEN_PENDANT)) { // they attack whoever wears it
    if (invFree() === 0) {
      await bot.heldFood()?.interact("Eat");
      await Execution.delayTicks(2);
      if (invFree() === 0)
        return "in_progress";
    }
    await Equipment.unequip("Pendant of lucien");
    await Execution.delayUntil(() => !ardWorn(IK_LUCIEN_PENDANT), 3000);
    return "in_progress";
  }
  const staff = findQuestItem(IK_STAFF);
  if (staff) {
    await interactAny(staff, ["Drop"]);
    await Execution.delayTicks(2);
    return "in_progress";
  }
  if (!await ikPushWall(bot, true) || !await ikWalk(bot, IK_GUARDIANS, 4, "the guardians"))
    return "in_progress";
  const res = await talkThrough(bot, "Guardian of Armadyl", IK_GUARDIANS, [/i seek the staff/i, /grand reward/i, /yearly bath/i, /^ok! i'?ll help/i], { label: "Guardian of Armadyl", maxPages: 60, radius: 10, noDoorOpen: true });
  job.journalDirty = true;
  if (res.optionsPicked.some((o) => /i'?ll help/i.test(o)))
    questSetProgress(job, 70);
  return "in_progress";
}

async function ikKillLucien(bot, job) {
  if (!ikOwns(bot, IK_ARMADYL_PENDANT)) // a guardian replaces a lost one
    return await ikJoinGuardians(bot, job);
  if (!await ikToSurface(bot, job)) {
    job.stage = "leave_temple";
    return "in_progress";
  }
  if (!job.data.lucienKit) {
    job.stage = "prep_lucien";
    const prep = await questPrepCombatAtBank(bot, { optionalFood: 8, minFood: 3, skipSlots: ["amulet"], forceEquipIds: [IK_ARMADYL_PENDANT], keepIds: [IK_ARMADYL_PENDANT, 995], label: "Temple of Ikov (Lucien)" });
    if (prep !== "ready")
      return ikPrepResult(prep);
    job.data.lucienKit = true;
  }
  if (!await ardWear(IK_ARMADYL_PENDANT))
    return "in_progress";
  job.stage = "kill_lucien";
  if (!await questTravel(bot, IK_LUCIEN_HUT, 8, "Lucien's house"))
    return "in_progress";
  const fight = await questFightAndLoot(bot, { npcNames: ["Lucien"], npcIds: [IK_LUCIEN_NPC], anchorTile: IK_LUCIEN_HUT, radius: 12, needs: 3, label: "Lucien" });
  if (fight === "dialog")
    job.journalDirty = true;
  else if (fight === "retreat_low_hp")
    job.data.lucienKit = false;
  return "in_progress";
}

export const TEMPLE_OF_IKOV_QUEST = {
  aioId: "ikov",
  name: "Temple of Ikov",
  allowCrossWwm: true, // Lucien moves from Ardougne to a house north-west of Varrock
  side: "west",
  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("ikov");
    if (isQuestComplete(status)) {
      job.stage = "complete";
      return "complete";
    }
    if (await sustainQuestHp(bot, 0.6))
      return "in_progress";
    if (status === "not_started") {
      job.stage = "talk_lucien";
      await ikFetchPendant(bot, job);
      return "in_progress";
    }
    const progress = questProgress(job, IK_JOURNAL_STAGES, ikOwns(bot, IK_ARMADYL_PENDANT) ? 70 : 10);
    if (progress >= 70)
      return await ikKillLucien(bot, job);
    if (!bot.hasAuditedBankOnce || ikOwns(bot, IK_LUCIEN_PENDANT) || ikFarSide(localTile())) {
      if (progress >= 60)
        return await ikJoinGuardians(bot, job);
      if (progress >= 40)
        return await ikTalkWinelda(bot, job, progress);
      // A fight already going on is finished with whatever arrows are left.
      if (job.data.outOfArrows && ikArrows(bot) >= IK_ARROWS_WANTED)
        job.data.outOfArrows = false;
      if (!job.data.outOfArrows && (job.data.bowKit || ikArrows(bot) >= IK_ARROWS_WANTED))
        return await ikFightWarrior(bot, job);
      return job.data.southGate ? await ikGatherArrows(bot, job) : await ikOpenSouthGate(bot, job);
    }
    job.stage = "replace_pendant";
    await ikFetchPendant(bot, job);
    return "in_progress";
  },

  async onFinish(bot, job) {
    for (let i = 0; i < 40 && ikInTemple(localTile()); i++) {
      await sustainQuestHp(bot, 0.5);
      if (await ikToSurface(bot, job))
        break;
    }
  }
};
