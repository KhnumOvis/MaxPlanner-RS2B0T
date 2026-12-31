// src/quests/trollromance.js: Troll Romance: 2 QP, 8,000 Agility and 4,000 Strength xp
// Stages, ids, tiles and dialogue from the 289 content (quest_troll_love, quest_death's Tenzing and Dunstan, maps m43_58 to m43_60, m43_158, m43_159, m44_157).
import { ChatDialog, Equipment, Execution, Game, GroundItems, Inventory, Npcs, Skills, Tile, Traversal } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isWithinTile, localTile, mountainSideOfTile, planarDist, rethrowStop, walkNear } from "../core/abiHelpers.js";
import { COINS_ID } from "../data/items.js";
import { isQuestComplete } from "../data/quests.js";
import { FALADOR_WEST_BANK } from "../data/world.js";
import { burthorpeGoTo, burthorpeZone } from "./deathplateau.js";
import { erDialog, erGoZone, erTeleportOut, erTrollLand, erZone } from "./eadgar.js";
import { PROTECT_MELEE, PROTECT_MISSILES, findQuestItem, findQuestLoc, questFightAndLoot, questFitForFight, questLootGroundItems, questNoteFailure, questPrepCombatAtBank, questProgress, questProtect, questSetProgress, questTravel, sustainQuestHp, useItemOnQuestLoc } from "./helpers.js";
import { tsPray } from "./trollstronghold.js";

const TR_SLED = 4083;
const TR_WAXED_SLED = 4084;
const TR_WAX = 4085;
const TR_FLOWER = 4086;
const TR_LOGS = [1515, 1517]; // yew or maple
const TR_IRON_BAR = 2351;
const TR_ROPE = 954;
const TR_BUCKET = 1925;
const TR_BUCKET_WAX = 30;
const TR_REPELLENT = 28;
const TR_TAR = 1939;
const TR_TIN = 1887;
const TR_BOOTS = 3105;
const TR_BOOTS_PRICE = 12;
const TR_KEEP = [TR_SLED, TR_WAXED_SLED, TR_WAX, TR_FLOWER, ...TR_LOGS, TR_IRON_BAR, TR_ROPE, TR_BUCKET, TR_BUCKET_WAX, TR_REPELLENT, TR_TAR, TR_TIN, TR_BOOTS, COINS_ID];

const TR_BURTHORPE = new Tile(2899, 3544, 0);
const TR_TENZING = new Tile(2820, 3556, 0);
const TR_DUNSTAN = new Tile(2919, 3574, 0);
const TR_UG = new Tile(2828, 10066, 1);
const TR_AGA = new Tile(2828, 10102, 1);
const TR_ARRG = new Tile(2829, 10094, 1);
const TR_ARENA = new Tile(2911, 3612, 0);
const TR_ARRG_ATTACKABLE = 1556;
const TR_REPELLENT_TILE = new Tile(2807, 3450, 0);
const TR_HIVE_TILE = new Tile(2762, 3443, 0);
const TR_FLOWER_TILE = new Tile(2779, 3785, 0);
const TR_REWARD_SLOTS = 7;

const trAt = (x, z) => new Tile(x, z, 0);
const TR_TUNNELS = {
  north: { ids: [5007], tile: trAt(2820, 3743), stand: trAt(2822, 3743), label: "the ice trolls' cave" },
  caveSouth: { ids: [5011], tile: trAt(2802, 10185), stand: trAt(2803, 10187), label: "the tunnel to Trollheim" },
  crevasse: { ids: [5025], tile: trAt(2772, 10233), stand: trAt(2772, 10232), label: "the crevasse" },
  mountain: { ids: [5009], tile: trAt(2779, 3868), stand: trAt(2778, 3867), label: "the tunnel back to the ice cave" },
  lower: { ids: [5012], tile: trAt(2795, 3717), stand: trAt(2795, 3719), label: "the tunnel to the Rellekka cave" },
  rellekka: { ids: [5014], tile: trAt(2771, 10161), stand: trAt(2773, 10162), label: "the tunnel to Rellekka" }
};
const TR_SLOPES = {
  mountain: { ids: [5015], tile: trAt(2772, 3835), stand: trAt(2773, 3836) },
  plateau: { ids: [5015], tile: trAt(2785, 3771), stand: trAt(2786, 3772) }
};

// Walked in short legs, because eating only happens in between.
const TR_LEGS = {
  north: [trAt(2908, 3654), trAt(2912, 3672), trAt(2912, 3690), trAt(2902, 3700), trAt(2891, 3702), trAt(2880, 3696), trAt(2873, 3697), trAt(2867, 3706), trAt(2855, 3706), trAt(2843, 3708), trAt(2836, 3714), trAt(2836, 3726), trAt(2829, 3738), trAt(2822, 3743)],
  icecave: [trAt(2803, 10187), trAt(2798, 10193), trAt(2790, 10196), trAt(2782, 10202), trAt(2782, 10209), trAt(2790, 10212), trAt(2797, 10216), trAt(2799, 10224), trAt(2793, 10231), trAt(2785, 10231), trAt(2777, 10231), trAt(2772, 10232)],
  mountain: [trAt(2778, 3867), trAt(2780, 3858), trAt(2780, 3846), trAt(2773, 3836)], // between the two wolf packs
  relcave: [trAt(2799, 10134), trAt(2792, 10132), trAt(2785, 10134), trAt(2784, 10142), trAt(2776, 10143), trAt(2770, 10146), trAt(2772, 10154), trAt(2773, 10162)]
};

// Each line first shows at its stage and stays, struck through: newest first.
const TR_STAGES = [
  [40, /i have defeated arrg/],
  [35, /i have given the trollweiss to ug/],
  [30, /i got the trollweiss/],
  [25, /waxed the sled/],
  [22, /dunstan who made a sled for me/],
  [20, /dunstan told me what he needs/],
  [15, /i have spoken to tenzing who told me/],
  [10, /i have spoken to aga and found out/],
  [5, /found out that he is in love/]
];

const TR_UG_TALK = [/^awww, you poor troll/i, /^don't worry now, i'll see what i can do/i];
const TR_AGA_TALK = [/^so\.\.\. how's your/i, /got to go/i];
const TR_ARRG_TALK = [/^i am here to kill you/i, /^i've got to go/i];
const TR_TENZING_TALK = [/^do you know where i can find trollweiss/i, /^what would i need to make such a sled/i, /^nothing, thanks/i];
const TR_BOOTS_TALK = [/buy some climbing boots/i, /sounds good/i];
const TR_DUNSTAN_TALK = [/^i need a sled/i, /^yes\.$/i, /^i've lost my sled/i, /^can you make me another sled/i, /^see you/i, /^what else do i need/i, /^nothing, thanks/i, /^where can i get wax from/i];
const TR_SAFE = [...TR_UG_TALK, ...TR_AGA_TALK, ...TR_ARRG_TALK, ...TR_TENZING_TALK, ...TR_DUNSTAN_TALK];

const trHas = (id) => invCountById(id) > 0;
const trWorn = (id) => Equipment.items().some((i) => i?.id === id);
const trOwns = (bot, id) => trHas(id) || trWorn(id) || (bot.cachedBankOnly.get(id) ?? 0) > 0;
const trHeld = (id) => trHas(id) || trWorn(id);

// The snow and the two caves; everything else belongs to eadgar.js's map of troll country.
const TR_AREAS = [
  ["icecave", 2766, 2812, 10180, 10240], ["relcave", 2762, 2808, 10125, 10168], ["mountain", 2752, 2815, 3836, 3875],
  ["sliding", 2766, 2790, 3802, 3835], ["plateau", 2772, 2815, 3768, 3801], ["lower", 2780, 2815, 3712, 3767], ["north", 2818, 2850, 3700, 3748]
];

function trZone(t = localTile()) {
  const area = t && (t.level ?? 0) === 0 ? TR_AREAS.find(([, x0, x1, z0, z1]) => t.x >= x0 && t.x <= x1 && t.z >= z0 && t.z <= z1) : null;
  return area ? area[0] : erZone(t);
}

const trInSnow = (zone) => TR_AREAS.some(([name]) => name === zone);
const trAway = (zone) => trInSnow(zone) || erTrollLand(zone);

// One leg along a route; true at its end. `back` walks it the other way.
export async function walkRouteLeg(bot, legs, label, back = false) {
  const route = back ? [...legs].reverse() : legs;
  const here = localTile();
  const near = route.reduce((best, t, i) => (planarDist(here, t) < planarDist(here, route[best]) ? i : best), 0);
  if (near === route.length - 1 && isWithinTile(route[near], 2))
    return true;
  const next = near === route.length - 1 || planarDist(here, route[near]) > 8 ? near : near + 1;
  bot.status = `walking to ${label}`;
  await Traversal.walkResilient(route[next], { radius: next === route.length - 1 ? 1 : 3, attempts: 1, timeoutMs: 9000 });
  return isWithinTile(route.at(-1), 2);
}

async function trGuard(zone) {
  if (zone === "trollheim" || zone === "north")
    await questProtect(Npcs.query().name("Thrower Troll").within(14).nearest() ? PROTECT_MISSILES : null);
  else if (["icecave", "relcave", "mountain"].includes(zone))
    await questProtect(Npcs.query().name("Ice Troll", "Ice wolf", "Mountain Troll").action("Attack").within(9).nearest() ? PROTECT_MELEE : null);
}

async function trEnter(bot, job, tunnel, want) {
  if (!isWithinTile(tunnel.stand, 2)) {
    await walkNear(tunnel.stand, 1, false);
    return false;
  }
  const loc = findQuestLoc({ ids: tunnel.ids, tile: tunnel.tile, tolerance: 1 });
  bot.status = `Troll Romance: entering ${tunnel.label}`;
  if (loc && await interactAny(loc, ["Enter"]) && await Execution.delayUntil(() => trZone() === want, 6000))
    return true;
  questNoteFailure(bot, job.data, tunnel.label, `Troll Romance: ${tunnel.label}`);
  return false;
}

// ---- The way there and back ------------------------------------------------------------------------
async function trRideSled(bot, job, zone) {
  const slope = TR_SLOPES[zone];
  if (zone === "mountain" ? !await walkRouteLeg(bot, TR_LEGS.mountain, "the slope") : !isWithinTile(slope.stand, 1)) {
    if (zone === "plateau")
      await walkNear(slope.stand, 1, false);
    return;
  }
  if (!trWorn(TR_WAXED_SLED)) {
    // It takes both hands: weapon and shield go into the pack.
    if (invFree() < 2 && await bot.heldFood()?.interact("Eat")) {
      await Execution.delayTicks(3);
      return;
    }
    const wolf = Npcs.query().where((n) => n.targetsMe()).action("Attack").within(6).nearest();
    if (wolf) {
      await questFightAndLoot(bot, { npcNames: [wolf.name], npcIds: [wolf.id], anchorTile: localTile(), radius: 8, minFoodHp: 0.6, retreatHp: 0.2, needs: "nothing", label: wolf.name });
      return;
    }
    await interactAny(findQuestItem(TR_WAXED_SLED), ["Ride"]);
    if (!await Execution.delayUntil(() => trWorn(TR_WAXED_SLED), 3000))
      await Execution.delayTicks(4); // refused for ten ticks after a fight
    return;
  }
  const loc = findQuestLoc({ ids: slope.ids, tile: slope.tile, tolerance: 1 });
  bot.status = "Troll Romance: riding the sled";
  const down = zone === "mountain" ? (t) => !!t && trZone(t) === "plateau" && t.z === 3794 : (t) => !!t && trZone(t) === "lower" && t.z <= 3720;
  if (loc && await interactAny(loc, ["Slide"]) && await Execution.delayUntil(() => trZone() !== zone || down(localTile()), 6000))
    await Execution.delayUntil(() => down(localTile()) || !trWorn(TR_WAXED_SLED) || ChatDialog.isOpen(), 45000);
  else
    questNoteFailure(bot, job.data, `slide_${zone}`, "Troll Romance: the slope");
}

// One step out of the snow and off the mountain. True once back among people.
async function trLeave(bot, job) {
  const zone = trZone();
  if (!trAway(zone))
    return true;
  if (!Game.inCombat() && await erTeleportOut(bot))
    return !trAway(trZone());
  await trGuard(zone);
  if (zone === "plateau") {
    if (!trHeld(TR_WAXED_SLED) && !await questLootGroundItems(bot, { ids: [TR_WAXED_SLED], radius: 20 })) {
      questNoteFailure(bot, job.data, "stuck", "Troll Romance: on the plateau without a sled or a teleport");
      await Execution.delayTicks(10);
      return false;
    }
    await trRideSled(bot, job, "plateau");
  } else if (zone === "mountain")
    await trEnter(bot, job, TR_TUNNELS.mountain, "icecave");
  else if (zone === "icecave") {
    if (await walkRouteLeg(bot, TR_LEGS.icecave, "Trollheim", true))
      await trEnter(bot, job, TR_TUNNELS.caveSouth, "north");
  } else if (zone === "north")
    await walkRouteLeg(bot, TR_LEGS.north, "the mountain pass", true);
  else if (zone === "lower")
    await trEnter(bot, job, TR_TUNNELS.lower, "relcave");
  else if (zone === "relcave") {
    if (await walkRouteLeg(bot, TR_LEGS.relcave, "Rellekka"))
      await trEnter(bot, job, TR_TUNNELS.rellekka, "burthorpe");
  } else if (zone === "sliding")
    await Execution.delayTicks(3);
  else if (zone === "trollheim" && !isWithinTile(TR_LEGS.north[0], 6))
    await walkRouteLeg(bot, TR_LEGS.north, "the mountain pass", true);
  else
    await erGoZone(bot, job, "burthorpe");
  return !trAway(trZone());
}

// Up to the slope with the waxed sled, down to the plateau, and a flower.
async function trFetchFlower(bot, job) {
  const zone = trZone();
  job.stage = `flower_${zone}`;
  await trGuard(zone);
  if (zone === "plateau") {
    if (invFree() === 0) {
      await bot.heldFood()?.interact("Eat");
      await Execution.delayTicks(3);
      return;
    }
    // One ride in 250 ends against a rock, and the sled lies beside us.
    if (!trHeld(TR_WAXED_SLED) && await questLootGroundItems(bot, { ids: [TR_WAXED_SLED], radius: 20 }))
      return;
    if (!isWithinTile(TR_FLOWER_TILE, 3)) {
      await walkNear(TR_FLOWER_TILE, 2, false);
      return;
    }
    const flower = findQuestLoc({ ids: [5006], tile: TR_FLOWER_TILE, tolerance: 6 });
    if (flower && await interactAny(flower, ["Pick"]) && await Execution.delayUntil(() => trHas(TR_FLOWER), 6000))
      questSetProgress(job, 30);
    else
      questNoteFailure(bot, job.data, "flower", "Troll Romance: the rare flowers");
  } else if (zone === "mountain")
    await trRideSled(bot, job, "mountain");
  else if (zone === "icecave") {
    if (await walkRouteLeg(bot, TR_LEGS.icecave, "the crevasse"))
      await trEnter(bot, job, TR_TUNNELS.crevasse, "mountain");
  } else if (zone === "north" || zone === "trollheim") {
    if (await walkRouteLeg(bot, TR_LEGS.north, "the ice trolls' cave"))
      await trEnter(bot, job, TR_TUNNELS.north, "icecave");
  } else if (zone === "sliding")
    await Execution.delayTicks(3);
  else if (zone === "lower" || zone === "relcave")
    await trLeave(bot, job); // nothing leads up again from here
  else
    await erGoZone(bot, job, "trollheim");
}

// ---- Packing ---------------------------------------------------------------------------------------
const trWantsFlower = (stage) => (stage === 25 || stage === 30) && !trHas(TR_FLOWER);

// What the stage uses up. Dunstan makes another sled for the same materials whenever one is lost.
function trNeeds(bot, stage) {
  if (stage < 10 || stage >= 35)
    return [];
  if (stage === 30 && trOwns(bot, TR_FLOWER))
    return [{ id: TR_FLOWER, qty: 1 }];
  if (trOwns(bot, TR_WAXED_SLED) && stage >= 22)
    return trWorn(TR_WAXED_SLED) ? [] : [{ id: TR_WAXED_SLED, qty: 1 }];
  const needs = trOwns(bot, TR_SLED) && stage >= 22
    ? [{ id: TR_SLED, qty: 1 }]
    : [{ id: TR_LOGS[0], anyOf: TR_LOGS, qty: 1 }, { id: TR_IRON_BAR, qty: 1 }, { id: TR_ROPE, qty: 1 }];
  if (trOwns(bot, TR_WAX))
    needs.push({ id: TR_WAX, qty: 1 });
  else
    needs.push({ id: TR_BUCKET_WAX, anyOf: [TR_BUCKET_WAX, TR_BUCKET], qty: 1 }, { id: TR_TAR, qty: 1 }, { id: TR_TIN, qty: 1 });
  return needs;
}

const trCount = (need) => (need.anyOf ?? [need.id]).reduce((sum, id) => sum + invCountById(id), 0);
const trLeg = (stage) => (stage < 10 ? "ask" : stage < 35 ? (trHas(TR_FLOWER) ? "deliver" : "sled") : stage < 40 ? "arrg" : "reward");
const trFood = (stage) => (stage < 10 || stage >= 40 ? 10 : 16);

async function trPack(bot, job, stage) {
  job.stage = "pack";
  if (burthorpeZone(localTile()) !== "town" && !await burthorpeGoTo(bot, job, "town"))
    return "in_progress";
  const needs = trNeeds(bot, stage);
  for (const need of needs) {
    if (trCount(need) + (need.anyOf ?? [need.id]).reduce((sum, id) => sum + (bot.cachedBankOnly.get(id) ?? 0), 0) < need.qty) {
      bot.log(`Troll Romance: short of item ${need.id}`);
      return "abort_missing_items";
    }
  }
  const coins = Math.min(100, invCountById(COINS_ID) + (bot.cachedBankOnly.get(COINS_ID) ?? 0));
  const prep = await questPrepCombatAtBank(bot, {
    bankTile: FALADOR_WEST_BANK,
    required: [...needs, { id: COINS_ID, qty: coins }].filter((need) => need.qty > 0),
    forceEquipIds: [TR_BOOTS],
    optionalFood: trFood(stage),
    minFood: 6,
    keepIds: TR_KEEP,
    label: "Troll Romance prep"
  });
  if (prep === "missing_items")
    return "abort_missing_items";
  if (prep === "not_ready")
    return "abort_not_ready";
  if (prep === "ready") {
    job.data.packedFor = trLeg(stage);
    job.data.prayAtAltar = stage >= 10;
    job.data.prayTries = 0;
  }
  return "in_progress";
}

async function trBoots(bot, job) {
  job.stage = "climbing_boots";
  if (trHas(TR_BOOTS)) {
    await interactAny(findQuestItem(TR_BOOTS), ["Wear", "Wield"]);
    await Execution.delayTicks(2);
    return "in_progress";
  }
  if (trOwns(bot, TR_BOOTS)) {
    job.data.packedFor = null;
    return "in_progress";
  }
  if (invCountById(COINS_ID) < TR_BOOTS_PRICE)
    return await bot.withdrawCoinsAtNearestBank(TR_BOOTS_PRICE) ? "in_progress" : "abort_missing_items";
  if (await trTalkInHut(bot, job, TR_BOOTS_TALK, () => trHas(TR_BOOTS)) !== null && !trHas(TR_BOOTS))
    questNoteFailure(bot, job.data, "boots", "Troll Romance: Tenzing's boots");
  return "in_progress";
}

// The wax comes from the hive west of Catherby; the bees leave for one spray of the repellent that lies in the village.
async function trBeeswax(bot, job) {
  job.stage = "beeswax";
  if (!trHas(TR_REPELLENT)) {
    if (await questTravel(bot, TR_REPELLENT_TILE, 3, "the insect repellent"))
      if (!await questLootGroundItems(bot, { ids: [TR_REPELLENT], anchorTile: TR_REPELLENT_TILE, radius: 6 }))
        await Execution.delayTicks(5);
    return;
  }
  if (!await questTravel(bot, TR_HIVE_TILE, 5, "the beehives"))
    return;
  await useItemOnQuestLoc(bot, TR_REPELLENT, (l) => l?.id === 68, TR_HIVE_TILE, { label: "beehive", searchRadius: 8, allowNoConsume: true });
  await erDialog(bot, [], "beehive");
  const hive = findQuestLoc({ ids: [68], tile: TR_HIVE_TILE, tolerance: 8 });
  if (hive && await interactAny(hive, ["Take-from"]))
    await erDialog(bot, [], "beehive");
  if (!trHas(TR_BUCKET_WAX))
    questNoteFailure(bot, job.data, "hive", "Troll Romance: the beehive");
}

// ---- Talking ---------------------------------------------------------------------------------------
async function trTalk(bot, job, name, tile, matchers, until = null) {
  const npc = Npcs.query().name(name).action("Talk-to").withinOf(tile, 10).nearest();
  if (!npc || !isWithinTile(tile, 6)) {
    await walkNear(tile, 2, false);
    return null;
  }
  bot.status = `Troll Romance: talking to ${name}`;
  if (!await interactAny(npc, ["Talk-to"]) || !await Execution.delayUntil(() => ChatDialog.isOpen(), 9000)) {
    questNoteFailure(bot, job.data, `talk_${name}`, `Troll Romance: ${name}`);
    await walkNear(tile, 1, false); // a door may be in the way
    return null;
  }
  job.journalDirty = true;
  return await erDialog(bot, matchers, name, until);
}

async function trTalkInHut(bot, job, matchers, until = null) {
  if (!await burthorpeGoTo(bot, job, "hut"))
    return null;
  return await trTalk(bot, job, "Tenzing", TR_TENZING, matchers, until);
}

async function trTalkTroll(bot, job, name, tile, matchers) {
  if (erZone() !== "middle") {
    await erGoZone(bot, job, "middle");
    return null;
  }
  return await trTalk(bot, job, name, tile, matchers);
}

async function trCombine(bot, job, fromId, ontoId, productId) {
  await findQuestItem(fromId)?.useOn(findQuestItem(ontoId));
  if (await Execution.delayUntil(() => trHas(productId), 5000))
    return true;
  questNoteFailure(bot, job.data, `make_${productId}`, "Troll Romance: waxing the sled");
  return false;
}

async function trMakeSled(bot, job, stage) {
  if (!trHas(TR_SLED)) {
    job.stage = "dunstan_sled";
    if (!await questTravel(bot, TR_DUNSTAN, 4, "Dunstan"))
      return;
    if (await trTalk(bot, job, "Dunstan", TR_DUNSTAN, TR_DUNSTAN_TALK) !== null && trHas(TR_SLED) && stage < 22)
      questSetProgress(job, 22);
    return;
  }
  job.stage = "wax_sled";
  // The server only knows these two the one way round: tar on the wax, sled on the sled wax.
  if (!trHas(TR_WAX))
    await trCombine(bot, job, TR_TAR, TR_BUCKET_WAX, TR_WAX);
  else if (await trCombine(bot, job, TR_SLED, TR_WAX, TR_WAXED_SLED) && stage < 25)
    questSetProgress(job, 25);
}

// Arrg takes the fight to the arena, where another Arrg can be attacked for five minutes.
async function trFightArrg(bot, job) {
  job.stage = "fight_arrg";
  if (erZone() === "arena") {
    if (Npcs.query().where((n) => n.id === TR_ARRG_ATTACKABLE).within(20).nearest()) {
      job.data.met = true;
      const fight = await questFightAndLoot(bot, { npcNames: ["Arrg"], npcIds: [TR_ARRG_ATTACKABLE], anchorTile: TR_ARENA, radius: 20, minFoodHp: 0.6, retreatHp: 0.35, needs: 0, label: "Arrg (lvl 113)" });
      if (fight === "retreat_low_hp")
        job.data.retreat = true;
      return;
    }
    if (job.data.met) {
      job.data.met = false;
      job.journalDirty = true; // dead or gone: the journal knows
      await Execution.delayTicks(3);
      return;
    }
  }
  if (Skills.hpFraction() < 0.8 && await sustainQuestHp(bot, 0.8))
    return;
  if (!await questFitForFight(bot, { needs: 6 })) { // the talk ends in the arena
    job.data.retreat = true;
    return;
  }
  if (await trTalkTroll(bot, job, "Arrg", TR_ARRG, TR_ARRG_TALK) !== null)
    await Execution.delayUntil(() => erZone() === "arena", 5000);
}

// The sled went into the hands that held these.
async function trRearm(bot, zone) {
  if (trWorn(TR_WAXED_SLED) || ["mountain", "plateau", "sliding", "lower"].includes(zone))
    return false;
  for (const slot of ["weapon", "shield"]) {
    const best = bot.bestGearFor(slot);
    const item = best && !bot.isWearingCombatItem(best) ? Inventory.items().find((i) => i?.id === best.id) : null;
    if (item && !Equipment.items().some((i) => i?.id === best.id)) {
      await interactAny(item, ["Wield", "Wear"]);
      await Execution.delayTicks(1);
      return true;
    }
  }
  return false;
}

export const TROLL_ROMANCE_QUEST = {
  aioId: "trollromance",
  name: "Troll Romance",
  allowCrossWwm: true, // the sled ends near Rellekka, west of the mountain
  side: "east",
  isCommitted: (t) => trAway(trZone(t)) && trZone(t) !== "path",

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("trollromance");
    if (isQuestComplete(status))
      return "complete";
    const started = status !== "not_started";
    if (!started && !bot.isQuestConfirmedComplete("troll stronghold")) {
      bot.log("Troll Romance: Troll Stronghold is not complete - deferring");
      return "abort_missing_prereq";
    }
    if (Skills.level("agility") < 28) {
      bot.log("Troll Romance: the slopes need Agility 28");
      return "abort_not_ready";
    }
    if (ChatDialog.isOpen()) {
      await erDialog(bot, TR_SAFE, "Troll Romance");
      job.journalDirty = true;
      return "in_progress";
    }
    if (started && !job.journalText && (job.journalTimeouts ?? 0) < 3 && !Game.inCombat()) {
      job.journalDirty = true;
      await Execution.delayTicks(2);
      return "in_progress";
    }
    const zone = trZone();
    if (await sustainQuestHp(bot, trAway(zone) ? 0.7 : null))
      return "in_progress";
    const floor = trHas(TR_FLOWER) ? 30 : trHeld(TR_WAXED_SLED) ? 25 : trHas(TR_SLED) ? 22 : 5;
    const stage = started ? questProgress(job, TR_STAGES, floor) : 0;

    // Downhill is also the way out, so only what lies before the slope is worth turning back from.
    const past = ["mountain", "sliding", "plateau", "lower", "relcave"].includes(zone);
    if (job.data.retreat || (trAway(zone) && zone !== "path" && !past && !bot.heldFood() && Skills.hpFraction() < 0.45)) {
      job.stage = "retreat";
      job.data.packedFor = null;
      job.data.retreat = !await trLeave(bot, job);
      return "in_progress";
    }
    if (await trRearm(bot, zone))
      return "in_progress";

    if (zone === "burthorpe" || zone === "path") {
      // Out of the Rellekka tunnel, or after a death elsewhere.
      if (mountainSideOfTile(localTile()) === "west" && !(trHas(TR_BUCKET) && !trHas(TR_BUCKET_WAX) && trNeeds(bot, stage).some((need) => need.id === TR_BUCKET_WAX))) {
        job.stage = "back_to_burthorpe";
        await questTravel(bot, TR_BURTHORPE, 8, "Burthorpe");
        return "in_progress";
      }
      const missing = trNeeds(bot, stage).some((need) => trCount(need) < need.qty);
      if (job.data.packedFor === undefined && !missing && bot.foodInPack() >= 8)
        job.data.packedFor = trLeg(stage); // resumed with the kit in hand
      if (job.data.packedFor !== trLeg(stage) || missing || (bot.foodInPack() < 5 && bot.foodCount() > bot.foodInPack()))
        return await trPack(bot, job, stage);
      if (!trWorn(TR_BOOTS))
        return await trBoots(bot, job);
      if (job.data.prayAtAltar && zone === "burthorpe") {
        job.stage = "recharge_prayer";
        await tsPray(bot, job);
        return "in_progress";
      }
    } else if (trNeeds(bot, stage).some((need) => trCount(need) < need.qty)) {
      job.stage = "down_for_supplies";
      job.data.packedFor = null;
      await trLeave(bot, job);
      return "in_progress";
    }

    if (stage < 5) {
      job.stage = "ug_start";
      await trTalkTroll(bot, job, "Ug", TR_UG, TR_UG_TALK);
    } else if (stage === 5) {
      job.stage = "aga";
      await trTalkTroll(bot, job, "Aga", TR_AGA, TR_AGA_TALK);
    } else if (stage < 25 || (trWantsFlower(stage) && !trHeld(TR_WAXED_SLED))) {
      if (trAway(zone) && zone !== "path")
        await trLeave(bot, job);
      else if (trHas(TR_BUCKET) && !trHas(TR_BUCKET_WAX) && !trHas(TR_WAX))
        await trBeeswax(bot, job);
      else if (stage === 10) {
        job.stage = "tenzing";
        await trTalkInHut(bot, job, TR_TENZING_TALK);
      } else
        await trMakeSled(bot, job, stage);
    } else if (trWantsFlower(stage))
      await trFetchFlower(bot, job);
    else if (stage === 30) {
      job.stage = "flower_for_ug";
      if (trInSnow(zone))
        await trLeave(bot, job);
      else if (await trTalkTroll(bot, job, "Ug", TR_UG, TR_UG_TALK) !== null && !trHas(TR_FLOWER))
        questSetProgress(job, 35);
    } else if (stage === 35)
      await trFightArrg(bot, job);
    else {
      job.stage = "reward";
      if (erZone() === "middle" && invFree() < TR_REWARD_SLOTS && bot.heldFood()) {
        await bot.heldFood().interact("Eat");
        await Execution.delayTicks(3);
      } else
        await trTalkTroll(bot, job, "Ug", TR_UG, TR_UG_TALK);
    }
    return "in_progress";
  },

  async onFinish(bot, job) {
    // Gems that did not fit lie at our feet.
    for (let i = 0; i < 7 && GroundItems.query().where((g) => [1617, 1619, 1621].includes(g.id)).within(2).nearest() && invFree() > 0; i++)
      await questLootGroundItems(bot, { ids: [1617, 1619, 1621], radius: 2 });
    await questProtect(null);
    for (let i = 0; i < 40 && trAway(trZone()); i++) {
      try { await trLeave(bot, job); } catch (err) { rethrowStop(err); break; }
    }
  }
};
