// src/quests/legendsJungle.js: Legends Quest — the Kharazi Jungle and the Karamja errands around it: the dense band cut
// through at the mouth (2816,2940), the map in three thirds, the forester's bull roarer, Gujuo, the golden bowl and its
// blessing, the hollow reed and the sacred pool, the bravery herbs, the Yommi tree and the evil totem.
// The band is blocked ground with jungle plants on it; a plant felled moves the chopper two tiles towards it (only onto
// another plant or open ground), so the crossing is two straight chops from the mouth, or from (2816,2936) back out.
// A chop also boils away any water in a golden bowl, so the bowl is filled inside the jungle, after the last chop in;
// the pool refills it at any stage but 13 to 21, so a trip out costs only a reed and a walk to the pool.
import { ChatDialog, Execution, Game, Inventory, Locs, Npcs, Skills } from "@rs2b0t/api";
import { interactAny, isWithinTile, localTile } from "../core/abiHelpers.js";
import { findQuestItem, questFitForFight, questNoteFailure, questSetProgress } from "./helpers.js";
import {
  LEG_AT, LEG_AXES, LEG_AXE_LEVEL, LEG_ID, LEG_LOC, LEG_NAME, LEG_NPC, LEG_S, LEG_SOILS, LEG_TOTEMS, legCombine, legEat, legFight,
  legFindLoc, legFindNpc, legGap, legHas, legInBand, legInJungle, legInVillage, legListen, legLocAt, legRoom, legTalk, legTile, legUseLoc, legWalk, legWorn, legZone
} from "./legendsCommon.js";

export const legAxe = () => LEG_AXES.find((id) => (legHas(id) || legWorn(id)) && Skills.level("woodcutting") >= LEG_AXE_LEVEL[id]) ?? null;
export const legHasMap = () => legHas(LEG_ID.MAP) || legHas(LEG_ID.MAP_DONE);
export const legHasMachete = () => legHas(LEG_ID.MACHETE) || legWorn(LEG_ID.MACHETE);

// What the band wants of us before the first swing (start_chop_jungle): the notes, an axe we can use, a machete.
export function legBandNeeds() {
  if (!legHasMap())
    return "Radimus' notes";
  if (!legAxe())
    return "an axe";
  return legHasMachete() ? null : "a machete";
}

async function legDropLogs() {
  for (const item of Inventory.items()) {
    if (item && /logs$/i.test(String(item.name ?? ""))) {
      await interactAny(item, ["Drop"]);
      await Execution.delayTicks(1);
    }
  }
}

// One chop through the band, `into` the jungle (south) or out (north). True once across.
export async function legChopBand(bot, job, into) {
  const across = () => (into ? legInJungle(localTile()) && !legInBand(localTile()) : legZone() === "mainland");
  if (across()) {
    await legDropLogs();
    return true;
  }
  const lacks = legBandNeeds();
  if (lacks)
    return lacks;
  const here = localTile();
  const start = into ? LEG_AT.mouth : LEG_AT.inside;
  if (!legInBand(here) && !isWithinTile(start, 0)) {
    job.stage = into ? "to_jungle_mouth" : "to_jungle_edge";
    if (into && legZone() === "mainland")
      await bot.safeWalkNear(start, 0, "the Kharazi Jungle mouth");
    else
      await legWalk(start, 0);
    return false;
  }
  const dz = into ? -1 : 1;
  const plants = Locs.query().where((l) => {
    if (!l || !LEG_LOC.JUNGLE_PLANTS.includes(l.id))
      return false;
    const t = l.tile();
    return Math.sign(t.z - here.z) === dz && Math.abs(t.z - here.z) <= 2 && Math.abs(t.x - here.x) <= 1;
  }).results().sort((a, b) => Math.abs(a.tile().x - here.x) - Math.abs(b.tile().x - here.x) || Math.abs(a.tile().z - here.z) - Math.abs(b.tile().z - here.z));
  const plant = plants.find((l) => l.tile().x === here.x) ?? null; // a diagonal chop lands on blocked ground
  if (!plant) {
    // Off the crossing column, in a gap on the jungle's side of the band: back to where it starts. On it, the plant ahead was felled
    // by someone: it grows back in a few ticks.
    if (legInBand(here) && here.x !== start.x)
      await legWalk(LEG_AT.inside, 0);
    else
      await Execution.delayTicks(3);
    if (questNoteFailure(bot, job.data, "band") % 20 === 0)
      bot.log(`${LEG_NAME}: no jungle plant to cut ${into ? "south" : "north"} of ${here.x},${here.z}`);
    return false;
  }
  job.stage = into ? "chop_in" : "chop_out";
  bot.status = `${LEG_NAME}: cutting ${into ? "into" : "out of"} the Kharazi Jungle`;
  const before = `${here.x},${here.z}`;
  await interactAny(plant, ["Chop-down"]);
  await Execution.delayUntil(() => {
    const t = localTile();
    return !!t && `${t.x},${t.z}` !== before;
  }, 20000);
  if (ChatDialog.isOpen())
    await legTalk(bot, job, [/^no, i think i can find my own way out/i], { label: "the jungle" });
  if (across())
    await legDropLogs();
  return across();
}

// ---- The map: "Complete" on the notes in each third (Crafting 50; a miss may cost a papyrus or the charcoal) ----
const LEG_THIRDS = [
  { key: "west", at: LEG_AT.mapWest, inThird: (t) => t.x <= 2815 },
  { key: "middle", at: LEG_AT.mapMiddle, inThird: (t) => t.x >= 2816 && t.x <= 2879 },
  { key: "east", at: LEG_AT.mapEast, inThird: (t) => t.x >= 2880 && t.x <= 2974 }
];

export async function legMapJungle(bot, job) {
  if (legHas(LEG_ID.MAP_DONE))
    return "done";
  if (!legHas(LEG_ID.PAPYRUS) || !legHas(LEG_ID.CHARCOAL))
    return "papyrus and charcoal";
  if (Skills.effective("crafting") < 50) {
    job.stage = `wait_crafting_${Skills.effective("crafting")}`;
    await Execution.delayTicks(10);
    return "moving";
  }
  const mapped = job.data.mapped ?? (job.data.mapped = {});
  const third = LEG_THIRDS.find((s) => !mapped[s.key]) ?? (job.data.mapped = {}, LEG_THIRDS[0]);
  const t = localTile();
  if (!t || !third.inThird(t) || t.z > 2932) {
    job.stage = `to_map_${third.key}`;
    await legWalk(third.at, 3);
    return "moving";
  }
  job.stage = `map_${third.key}`;
  const notes = findQuestItem(LEG_ID.MAP);
  if (!notes)
    return "Radimus' notes";
  await interactAny(notes, ["Complete"]);
  const res = await legTalk(bot, job, [], { label: "mapping", stopWhen: () => legHas(LEG_ID.MAP_DONE) && !ChatDialog.isOpen() });
  if (/neatly add a new section|already completed this part/.test(res.said) || legHas(LEG_ID.MAP_DONE))
    mapped[third.key] = true;
  if (legHas(LEG_ID.MAP_DONE)) {
    questSetProgress(job, LEG_S.MAPPED);
    return "done";
  }
  return "moving";
}

// Out of Shilo Village by its gate first: from Obli's store the jungle mouth looks near, and the walk there would get too little time
// for the way round. True while there is still a walk to do.
export async function legLeaveVillage(bot, job) {
  if (!legInVillage(localTile()))
    return false;
  job.stage = "out_of_shilo";
  await bot.safeWalkNear(LEG_AT.villageOut, 2, "the gate of Shilo Village");
  return true;
}

// The forester copies the finished map and hands over the bull roarer (only while we own none).
export async function legForester(bot, job) {
  if (legHas(LEG_ID.ROARER))
    return "done";
  if (legZone() !== "mainland")
    return "outside";
  if (await legLeaveVillage(bot, job))
    return "moving";
  const forester = legFindNpc(LEG_NPC.FORESTER, LEG_AT.forester, 16);
  if (!forester) {
    job.stage = "to_forester";
    await bot.safeWalkNear(LEG_AT.forester, 3, "the jungle forester");
    return "moving";
  }
  if (!legHas(LEG_ID.MAP_DONE))
    return "the finished map";
  if (!await legRoom(bot, 1))
    return "a free slot";
  job.stage = "forester";
  if (!isWithinTile(forester.tile(), 1))
    await legWalk(forester.tile(), 1);
  await findQuestItem(LEG_ID.MAP_DONE).useOn(forester);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 5000);
  await legTalk(bot, job, [/^yes, go ahead make a copy!?$/i], { label: "Jungle Forester", stopWhen: () => legHas(LEG_ID.ROARER) && !ChatDialog.isOpen() });
  if (legHas(LEG_ID.ROARER))
    questSetProgress(job, Math.max(job.data.progress ?? 0, LEG_S.ROARER));
  return legHas(LEG_ID.ROARER) ? "done" : "moving";
}

// ---- Gujuo: the bull roarer, swung inside the jungle's zone (z 2935 and south), brings him five times in six; he walks
// up and opens the talk himself. Every talk ends with him gone, so each topic is a new swing ----
export async function legGujuo(bot, job, matchers, done, label) {
  if (done())
    return "done";
  if (ChatDialog.isOpen()) {
    await legTalk(bot, job, matchers, { label, stopWhen: done, repeat: true });
    return done() ? "done" : "talked";
  }
  const t = localTile();
  if (!legInJungle(t))
    return "outside";
  if (t.z > 2932) {
    job.stage = "to_gujuo_spot";
    await legWalk(LEG_AT.roarer, 3);
    return "moving";
  }
  const gujuo = legFindNpc(LEG_NPC.GUJUO, null, 14);
  if (gujuo) {
    if (await Execution.delayUntil(() => ChatDialog.isOpen(), 6000))
      return "moving";
    await interactAny(gujuo, ["Talk-to"]);
    await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
    return "moving";
  }
  const roarer = findQuestItem(LEG_ID.ROARER);
  if (!roarer)
    return "the bull roarer";
  job.stage = `gujuo_${label.replace(/\W+/g, "_")}`;
  bot.status = `${LEG_NAME}: swinging the bull roarer`;
  await interactAny(roarer, ["Swing"]);
  await Execution.delayUntil(() => !!legFindNpc(LEG_NPC.GUJUO, null, 14) || ChatDialog.isOpen() || Game.inCombat(), 9000);
  if (!legFindNpc(LEG_NPC.GUJUO, null, 14) && !ChatDialog.isOpen() && questNoteFailure(bot, job.data, "roarer") >= 6)
    await legWalk(legTile(2830 + Math.floor(Math.random() * 30), 2905 + Math.floor(Math.random() * 20)), 3); // open ground for him
  return "moving";
}

export const LEG_GUJUO_RESCUE = [/^i was hoping to attract the attention/i, /^i want to develop friendly relations/i, /^can you get your people together/i,
  /^what can we do instead then/i, /^how do we make the totem pole/i, /^i will release ungadulu/i];
export const LEG_GUJUO_WATER = [/^i need some pure water to douse/i, /^where is the pool of sacred water/i, /^what kind of a vessel/i, /^ok thanks for your help/i];
export const LEG_GUJUO_SOURCE = [/^the water pool has dried up/i, /^if i went, could you help me/i, /^if i went in search of the source, could you help me/i,
  /^ok thanks for your help/i, /^where is the source of the spring of pure water/i];
export const LEG_GUJUO_GIFT = [/^i've lost the tribal gift/i, /^ok thanks for your help/i];

// Gujuo blesses the bowl (Prayer 42 now; a miss in the trance takes 5 points, a level below 42 is refused).
export function legBlessAnswers() {
  return [(o) => /^yes, i'd like (you )?to bless my gold bowl/i.test(o) && Skills.effective("prayer") >= 42, /^no thanks/i, /^ok thanks for your help/i];
}

// ---- The bowl: two gold bars on any anvil once Gujuo has spoken of it (Smithing 50, a hammer); a miss spends a bar or two ----
export async function legMakeBowl(bot, job) {
  if (legHas(LEG_ID.BOWL) || legHas(LEG_ID.BOWL_BLESSED) || legHas(LEG_ID.BOWL_HOLY))
    return "done";
  if (Inventory.items().filter((i) => !!i && i.id === LEG_ID.GOLD_BAR).length < 2)
    return "two gold bars";
  if (!legHas(LEG_ID.HAMMER))
    return "a hammer";
  if (Skills.effective("smithing") < 50) {
    job.stage = `wait_smithing_${Skills.effective("smithing")}`;
    await Execution.delayTicks(10);
    return "moving";
  }
  const anvil = legFindLoc([LEG_LOC.ANVIL], null, 0);
  if (!anvil || legGap(anvil.tile(), localTile()) > 6) {
    job.stage = "to_anvil";
    await bot.safeWalkNear(LEG_AT.anvil, 2, "the Tai Bwo Wannai anvil");
    return "moving";
  }
  job.stage = "golden_bowl";
  await findQuestItem(LEG_ID.GOLD_BAR).useOn(anvil);
  await Execution.delayUntil(() => ChatDialog.isOpen(), 6000);
  await legTalk(bot, job, [/^yes$/i], { label: "anvil", stopWhen: () => legHas(LEG_ID.BOWL) });
  await Execution.delayUntil(() => legHas(LEG_ID.BOWL) || !legHas(LEG_ID.GOLD_BAR), 6000);
  return legHas(LEG_ID.BOWL) ? "done" : "moving";
}

// ---- The reed and the pool ----
export async function legCutReed(bot, job) {
  if (legHas(LEG_ID.REED))
    return "done";
  const tool = legHas(LEG_ID.MACHETE) ? LEG_ID.MACHETE : legHas(946) ? 946 : null;
  if (!tool)
    return "a machete in the pack";
  if (!await legRoom(bot, 1))
    return "a free slot";
  job.stage = "reed";
  await legUseLoc(bot, job, { ids: LEG_LOC.REEDS, near: LEG_AT.reeds, tol: 2, stand: LEG_AT.reeds, radius: 3, itemId: tool, done: () => legHas(LEG_ID.REED), waitMs: 5000, label: "the tall reeds" });
  return legHas(LEG_ID.REED) ? "done" : "moving";
}

// The reed on the pool: water into the blessed bowl (stages 8-12 and from 22), or the pool found fouled (13).
export async function legUsePool(bot, job, wantDry = false) {
  if (!legHas(LEG_ID.REED))
    return await legCutReed(bot, job);
  const pool = legFindLoc([LEG_LOC.POOL, LEG_LOC.POOL_DRY], LEG_AT.pool, 3);
  if (!pool || !isWithinTile(LEG_AT.pool, 4)) {
    job.stage = "to_pool";
    await legWalk(LEG_AT.pool, 2);
    return "moving";
  }
  job.stage = wantDry ? "pool_dry" : "pool_fill";
  const before = legHas(LEG_ID.BOWL_HOLY);
  const res = await legListen(async () => {
    await findQuestItem(LEG_ID.REED).useOn(pool);
    await Execution.delayUntil(() => ChatDialog.isOpen() || legHas(LEG_ID.BOWL_HOLY) !== before, 6000);
    if (ChatDialog.isOpen())
      job.data.poolSaid = (await legTalk(bot, job, [], { label: "the pool" })).said;
  }, () => false, 2);
  const said = `${res} ${job.data.poolSaid ?? ""}`;
  job.data.poolSaid = "";
  if (/dried up|black sludge/.test(said)) {
    questSetProgress(job, Math.max(job.data.progress ?? 0, LEG_S.POOL_DRY));
    return wantDry ? "done" : "dry";
  }
  return legHas(LEG_ID.BOWL_HOLY) ? "done" : "moving";
}

// ---- Herbs for the bravery potion: snake weed in the marsh south of Tai Bwo Wannai, ardrigal under the palms east of it
// (Jungle Potion is done, so both answer a Search). Each is identified, then snake weed into a vial of water and the
// ardrigal into that mixture (its handler sits on the mixture) ----
export async function legBraveryPotion(bot, job) {
  if (legHas(LEG_ID.BRAVERY))
    return "done";
  if (legZone() !== "mainland")
    return "outside";
  for (const [unid, id] of [[LEG_ID.SNAKE_WEED_UNID, LEG_ID.SNAKE_WEED], [LEG_ID.ARDRIGAL_UNID, LEG_ID.ARDRIGAL]]) {
    const raw = findQuestItem(unid);
    if (raw && !legHas(id)) {
      job.stage = "identify_herb";
      await interactAny(raw, ["Identify"]);
      await Execution.delayUntil(() => legHas(id), 4000);
      return "moving";
    }
  }
  if (legHas(LEG_ID.SNAKE_MIX) && legHas(LEG_ID.ARDRIGAL)) {
    await legCombine(bot, job, LEG_ID.ARDRIGAL, LEG_ID.SNAKE_MIX, () => legHas(LEG_ID.BRAVERY), "the bravery potion");
    return "moving";
  }
  if (legHas(LEG_ID.ARDRIGAL_MIX) && legHas(LEG_ID.SNAKE_WEED)) {
    await legCombine(bot, job, LEG_ID.SNAKE_WEED, LEG_ID.ARDRIGAL_MIX, () => legHas(LEG_ID.BRAVERY), "the bravery potion");
    return "moving";
  }
  if (legHas(LEG_ID.SNAKE_WEED) && !legHas(LEG_ID.SNAKE_MIX) && !legHas(LEG_ID.ARDRIGAL_MIX)) {
    if (!legHas(LEG_ID.VIAL_WATER))
      return "a vial of water";
    await legCombine(bot, job, LEG_ID.SNAKE_WEED, LEG_ID.VIAL_WATER, () => legHas(LEG_ID.SNAKE_MIX), "the snake weed mixture");
    return "moving";
  }
  const wantSnake = !legHas(LEG_ID.SNAKE_WEED) && !legHas(LEG_ID.SNAKE_MIX) && !legHas(LEG_ID.ARDRIGAL_MIX);
  const wantArdrigal = !legHas(LEG_ID.ARDRIGAL) && !legHas(LEG_ID.ARDRIGAL_MIX);
  if (!wantSnake && !wantArdrigal)
    return "moving";
  if (!await legRoom(bot, 1))
    return "a free slot";
  const [locId, stand, unid, label] = wantSnake ? [LEG_LOC.SNAKE_VINE, LEG_AT.snakeVine, LEG_ID.SNAKE_WEED_UNID, "the marshy jungle vine"] : [LEG_LOC.ARDRIGAL_PALM, LEG_AT.ardrigalPalm, LEG_ID.ARDRIGAL_UNID, "the ardrigal palm"];
  if (!isWithinTile(stand, 3)) {
    job.stage = wantSnake ? "to_snake_weed" : "to_ardrigal";
    await bot.safeWalkNear(stand, 2, label);
    return "moving";
  }
  job.stage = wantSnake ? "snake_weed" : "ardrigal";
  await legUseLoc(bot, job, { ids: locId, near: stand, tol: 4, op: "Search", done: () => legHas(unid), waitMs: 5000, label });
  return "moving";
}

// ---- The Yommi tree: germinated seeds in fertile soil (Herblore 45, Woodcutting 50, sacred water in the bowl, stage 25
// or later: before that every seed withers), watered, felled, trimmed and carved with a rune axe, then lifted. Each
// stage rots 50 ticks after it grows, so the whole tree is one call ----
async function legTreeStep(bot, item, treeId, nextId, soil) {
  for (let i = 0; i < 3; i++) {
    const tree = legLocAt(treeId, soil);
    const held = findQuestItem(item);
    if (!tree || !held)
      return !!legLocAt(nextId, soil);
    await held.useOn(tree);
    if (await Execution.delayUntil(() => !!legLocAt(nextId, soil), 8000))
      return true;
    if (ChatDialog.isOpen())
      await ChatDialog.continue();
  }
  return !!legLocAt(nextId, soil);
}

export async function legGrowTotem(bot, job) {
  if (legHas(LEG_ID.TOTEM))
    return "done";
  if (!legHas(LEG_ID.SEEDS_GERM))
    return "germinated seeds";
  if (!legHas(LEG_ID.BOWL_HOLY))
    return "sacred water";
  if (!legHas(LEG_ID.RUNE_AXE))
    return "a rune axe in the pack";
  if (Skills.effective("herblore") < 45 || Skills.effective("woodcutting") < 50) {
    job.stage = `wait_herblore_${Skills.effective("herblore")}_${Skills.effective("woodcutting")}`;
    await Execution.delayTicks(10);
    return "moving";
  }
  if (!await legRoom(bot, 1))
    return "a free slot for the totem";
  const here = localTile();
  const soils = [...LEG_SOILS].sort((a, b) => legGap(a, here) - legGap(b, here));
  const skip = job.data.badSoil ?? [];
  const soil = soils.find((s) => !skip.includes(`${s.x},${s.z}`)) ?? soils[0];
  const stand = legTile(soil.x - 1, soil.z);
  if (!isWithinTile(stand, 1)) {
    job.stage = "to_fertile_soil";
    await legWalk(stand, 1);
    return "moving";
  }
  const bed = legLocAt(LEG_LOC.SOIL, soil);
  if (!bed) {
    job.data.badSoil = [...skip, `${soil.x},${soil.z}`]; // someone's tree grows there now
    if (job.data.badSoil.length >= LEG_SOILS.length)
      job.data.badSoil = [];
    return "moving";
  }
  job.stage = "plant_yommi";
  const said = await legListen(async () => {
    await findQuestItem(LEG_ID.SEEDS_GERM).useOn(bed);
    await Execution.delayUntil(() => !!legLocAt(LEG_LOC.YOMMI_SAPLING, soil) || ChatDialog.isOpen(), 8000);
  }, () => !!legLocAt(LEG_LOC.YOMMI_SAPLING, soil), 6);
  if (!legLocAt(LEG_LOC.YOMMI_SAPLING, soil)) {
    const box = ChatDialog.isOpen() ? (await legTalk(bot, job, [], { label: "fertile soil" })).said : "";
    bot.log(`${LEG_NAME}: the seed did not take (${(box || said).slice(0, 80)})`);
    return "moving";
  }
  const ok = await legTreeStep(bot, LEG_ID.BOWL_HOLY, LEG_LOC.YOMMI_SAPLING, LEG_LOC.YOMMI_ADULT, soil)
    && await legTreeStep(bot, LEG_ID.RUNE_AXE, LEG_LOC.YOMMI_ADULT, LEG_LOC.YOMMI_FELLED, soil)
    && await legTreeStep(bot, LEG_ID.RUNE_AXE, LEG_LOC.YOMMI_FELLED, LEG_LOC.YOMMI_TRIMMED, soil)
    && await legTreeStep(bot, LEG_ID.RUNE_AXE, LEG_LOC.YOMMI_TRIMMED, LEG_LOC.YOMMI_TOTEM, soil);
  const pole = legLocAt(LEG_LOC.YOMMI_TOTEM, soil);
  if (!ok || !pole) {
    bot.log(`${LEG_NAME}: the Yommi tree at ${soil.x},${soil.z} stopped growing`);
    return "moving";
  }
  await interactAny(pole, ["Lift"]);
  await Execution.delayUntil(() => legHas(LEG_ID.TOTEM), 6000);
  if (legHas(LEG_ID.TOTEM))
    questSetProgress(job, LEG_S.TOTEM);
  return legHas(LEG_ID.TOTEM) ? "done" : "moving";
}

// ---- The evil totem: our pole on it calls Nezikchened the third time (prayer to a quarter); after he dies the pole goes
// on and Gujuo walks up with the gilded totem ----
export async function legReplaceTotem(bot, job, stage) {
  const demon = legFindNpc(LEG_NPC.NEZIKCHENED, null, 16);
  if (demon) {
    job.data.sawDemon3 = true;
    job.stage = "nezikchened_totem";
    const res = await legFight(bot, job, [LEG_NPC.NEZIKCHENED], { won: () => !legFindNpc(LEG_NPC.NEZIKCHENED, null, 16), label: "Nezikchened at the totem", radius: 16 });
    return res === "retreat" ? "retreat" : "moving";
  }
  if (job.data.sawDemon3) {
    job.data.sawDemon3 = false;
    job.journalDirty = true;
    await Execution.delayTicks(8);
    return "moving";
  }
  if (!legHas(LEG_ID.TOTEM))
    return "the Yommi totem";
  const here = localTile();
  const at = [...LEG_TOTEMS].sort((a, b) => legGap(a, here) - legGap(b, here))[0];
  if (!isWithinTile(at, 3)) {
    job.stage = "to_evil_totem";
    await legWalk(at, 2);
    return "moving";
  }
  if (stage >= LEG_S.FINAL_DEAD && !await legRoom(bot, 1))
    return "a free slot for the gift";
  if (await legEat(bot, 0.8))
    return "moving";
  if (stage < LEG_S.FINAL_DEAD && !await questFitForFight(bot, { needs: 0 }))
    return "retreat";
  job.stage = stage >= LEG_S.FINAL_DEAD ? "replace_totem" : "summon_totem_demon";
  await legUseLoc(bot, job, { ids: LEG_LOC.EVIL_TOTEM, near: at, tol: 1, itemId: LEG_ID.TOTEM,
    done: () => !legHas(LEG_ID.TOTEM) || !!legFindNpc(LEG_NPC.NEZIKCHENED, null, 16), waitMs: 6000, label: "the evil totem pole" });
  if (!legHas(LEG_ID.TOTEM))
    questSetProgress(job, LEG_S.REPLACED);
  return "moving";
}

export async function legEnterCave(bot, job) {
  if (legZone() === "caves")
    return "done";
  if (!legInJungle(localTile()) || legInBand(localTile()))
    return "outside";
  if (Skills.effective("agility") < 50) {
    job.stage = `wait_agility_${Skills.effective("agility")}`;
    await Execution.delayTicks(10);
    return "moving";
  }
  job.stage = "mossy_rocks";
  await legUseLoc(bot, job, { ids: LEG_LOC.MOSSY, near: legTile(2781, 2935), tol: 2, stand: LEG_AT.mossy, radius: 1, op: "Search",
    matchers: [/^yes, i'll crawl through/i], done: () => legZone() === "caves", waitMs: 9000, label: "the mossy rocks" });
  return legZone() === "caves" ? "done" : "moving";
}

export const legGujuoNear = () => !!Npcs.query().where((n) => !!n && n.id === LEG_NPC.GUJUO).within(14).nearest();
