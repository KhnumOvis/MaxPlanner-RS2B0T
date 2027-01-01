// src/quests/regicide.js: Regicide — 3 QP, 13,750 Agility xp and 15,000 coins
// Facts from the 289 server scripts (quest_regicide, the Ardougne castle, Rimmington chemist and Underground Pass scripts)
// and their maps. The 49 crossings of the Isafdar forest come from the client's own quest definition and were checked one
// by one against the server's map; its still control law and pitfall notes are the source for the still. Not yet run
// against a server.
import { ChatDialog, Equipment, Execution, Game, Inventory, Locs, Npcs, Reachability, Skills, Tile, reader } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isWithinTile, localTile, walkNear } from "../core/abiHelpers.js";
import { isQuestComplete } from "../data/quests.js";
import { BANKS_2004 } from "../data/world.js";
import { questTravel, climbTransition, findQuestItem, findQuestLoc, hmListen, questClearFailure, questCloseWindow, questFightAndLoot, questLootGroundItems, questMainModal, questNoteFailure, questPrepCombatAtBank, questPressButton, sustainQuestHp } from "./helpers.js";
import { ardBox, ardCrossWall, ardInWest, ardReadDialog, ardSaid, ardTalk, ardUseLoc, ardWear, ardWorn } from "./p2pArdougne.js";
import { upGo, upZone } from "./undergroundpass.js";

const REG_NAME = "Regicide";
const REG_BANK = BANKS_2004.ardougneNorth.tile;

// ---- Stages: the values of %regicide_quest (quest_regicide.constant) ----
const REG_MESSAGE_GIVEN = 1;
const REG_SENT_IN = 2; // Lathas has sent us through the Well of Voyage
const REG_FORESTS = 8; // every "Dense forest" says "You can see no way to get past this" before this stage
const REG_BOMB_STAGE = 11;
const REG_TYRAS_DEAD = 12;
const REG_GATE_SOUTH = 13; // the Arandar gate lets us in from the north from here on (out of the forest it always opens)

// ---- Items (289 obj pack) ----
const REG_SUMMONS = 3206;
const REG_LETTER = 3207; // Iorwerth's message for King Lathas
const REG_PENDANT = 3208;
const REG_SULPHUR = 3209;
const REG_LIMESTONE = 3211;
const REG_QUICKLIME = 3213;
const REG_LIME_DUST = 3214; // Pot of quicklime
const REG_SULPHUR_DUST = 3215;
const REG_BARREL = 3216;
const REG_BOMB = 3218; // sealed, no fuse; same name as the fused one, so always by id
const REG_FUSED = 3219;
const REG_TAR = 3220;
const REG_NAPHTHA = 3221;
const REG_MIX_SULPHUR = 3222;
const REG_MIX_LIME = 3223;
const REG_CLOTH = 3224;
const REG_RAW_RABBIT = 3226;
const REG_RABBIT = 3228; // cooked; not on the food list, so nothing eats it
const REG_BOOK = 3230;
const REG_WOOL = 1759;
const REG_PESTLE = 233;
const REG_POT = 1931;
const REG_COAL = 453;
const REG_ROPE = 954;
const REG_SPADE = 952;
const REG_TINDERBOX = 590;
const REG_BOWS = [841, 839, 843, 845, 849, 847]; // what the Underground Pass bridge shot takes
const REG_ARROW = 882;
const REG_PICKAXES = [1275, 1271, 1273, 1269, 1267, 1265];
const REG_MIXES = [REG_NAPHTHA, REG_MIX_SULPHUR, REG_MIX_LIME];
const REG_QUEST_ITEMS = [REG_SUMMONS, REG_LETTER, REG_PENDANT, REG_SULPHUR, REG_LIMESTONE, REG_QUICKLIME, REG_LIME_DUST, REG_SULPHUR_DUST, REG_BARREL, REG_BOMB,
  REG_FUSED, REG_TAR, REG_NAPHTHA, REG_MIX_SULPHUR, REG_MIX_LIME, REG_CLOTH, REG_RAW_RABBIT, REG_RABBIT, REG_BOOK];
// Tools of the walk through the pass, and what the bridge turns them into (damp cloth, unlit and lit fire arrow).
const REG_PASS_ITEMS = [REG_ROPE, REG_SPADE, REG_TINDERBOX, ...REG_BOWS, REG_ARROW, 1485, 598, 942];
const REG_KEEP = [...REG_QUEST_ITEMS, ...REG_PASS_ITEMS, REG_WOOL, REG_PESTLE, REG_POT, REG_COAL, ...REG_PICKAXES];

// For the walk in: tools still needed are in its kit anyway, and coal left over from the still would take the food's slots.
const REG_WAY_KEEP = [...REG_QUEST_ITEMS, ...REG_PASS_ITEMS];

const regHas = (id) => invCountById(id) > 0;
const regOwns = (bot, id) => regHas(id) || ardWorn(id) || (bot.cachedBankOnly.get(id) ?? 0) > 0;
const regGap = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));

// ---- Where we are. The pass itself is the Underground Pass module's map ----
const regInVoyRoom = ardBox(2000, 2030, 4700, 4725, 1); // behind Iban's door now: the Well of Voyage
const regInVoyTemple = ardBox(2304, 2367, 9600, 9635, 0); // where the well comes out, beside the forest landing
const regInPit = ardBox(2304, 2367, 9636, 9663, 0); // spike pits under the forest's leaf traps
const regInScene = ardBox(2304, 2367, 4544, 4607, 0); // the copy of Tyras's camp the catapult shot is watched from
const regInTir = (t) => !!t && (t.level ?? 0) === 0 && t.x >= 2160 && t.x <= 2390 && t.z >= 3110 && t.z <= (t.x < 2370 ? 3340 : 3334);

function regZone(t = localTile()) {
  if (!t)
    return null;
  if (regInVoyRoom(t))
    return "voyroom";
  if (regInVoyTemple(t))
    return "voytemple";
  if (regInPit(t))
    return "pit";
  if (regInScene(t))
    return "scene";
  if (regInTir(t))
    return "tir";
  const up = upZone(t, 4);
  return up === null ? null : up === "world" ? "world" : "pass";
}

// ---- The forest. Isafdar is 38 pockets nobody can walk between; each crossing below joins two of them. A row: loc id,
// loc tile, then the pocket and stand tile on each side. Pits and log balances work one way only (first side to second) ----
const REG_OPS = { 3921: "Step-over", 3922: "Pass", 3925: "Jump", 3931: "Cross", 3932: "Cross", 3933: "Cross", 3937: "Enter", 3938: "Enter", 3939: "Enter", 3944: "Enter", 3945: "Enter", 3998: "Enter", 3999: "Enter" };
const REG_SEAMS = [
  [3922, 2181, 3209, "p9", 2181, 3208, "p10", 2181, 3212],
  [3999, 2187, 3163, "tyras-camp", 2188, 3162, "camp-middle", 2188, 3165],
  [3939, 2187, 3166, "camp-middle", 2188, 3165, "camp-approach", 2188, 3168],
  [3998, 2187, 3169, "camp-approach", 2188, 3168, "catapult", 2188, 3171],
  [3931, 2197, 3237, "elf-camp", 2196, 3237, "p10", 2202, 3237],
  [3922, 2200, 3169, "catapult", 2199, 3169, "p3", 2203, 3169],
  [3931, 2201, 3237, "p10", 2202, 3237, "elf-camp", 2196, 3237],
  [3925, 2209, 3202, "old-camp", 2209, 3201, "p10", 2209, 3205],
  [3925, 2209, 3204, "p10", 2209, 3205, "old-camp", 2209, 3201],
  [3921, 2215, 3154, "p2", 2215, 3156, "old-camp-west", 2215, 3153],
  [3939, 2216, 3161, "p2", 2217, 3160, "p6", 2217, 3163],
  [3938, 2216, 3164, "p6", 2217, 3163, "p7", 2217, 3166],
  [3939, 2216, 3167, "p7", 2217, 3166, "catapult", 2217, 3169],
  [3921, 2220, 3153, "p2", 2220, 3155, "old-camp-west", 2220, 3152],
  [3938, 2227, 3218, "p10", 2226, 3219, "p13", 2229, 3219],
  [3938, 2231, 3248, "elf-camp", 2230, 3249, "p14", 2233, 3249],
  [3937, 2232, 3148, "old-camp-west", 2231, 3149, "p5", 2234, 3149],
  [3939, 2234, 3248, "p14", 2233, 3249, "p12", 2236, 3249],
  [3938, 2235, 3148, "p5", 2234, 3149, "p8", 2237, 3149],
  [3922, 2235, 3181, "old-camp", 2234, 3181, "p4", 2238, 3181],
  [3939, 2236, 3218, "p11", 2235, 3219, "p4", 2238, 3219],
  [3937, 2237, 3248, "p12", 2236, 3249, "p4", 2239, 3249],
  [3939, 2238, 3148, "p8", 2237, 3149, "old-camp", 2240, 3149],
  [3921, 2251, 3168, "p15", 2253, 3168, "old-camp", 2250, 3168],
  [3922, 2257, 3227, "p4", 2256, 3227, "p21", 2260, 3227],
  [3932, 2259, 3250, "p4", 2258, 3250, "p22", 2264, 3250],
  [3932, 2263, 3250, "p22", 2264, 3250, "p4", 2258, 3250],
  [3938, 2266, 3191, "p4", 2265, 3192, "p20", 2268, 3192],
  [3925, 2267, 3202, "p4", 2267, 3201, "isafdar-entry", 2267, 3205],
  [3925, 2267, 3204, "isafdar-entry", 2267, 3205, "p4", 2267, 3201],
  [3939, 2269, 3191, "p20", 2268, 3192, "p19", 2271, 3192],
  [3937, 2272, 3191, "p19", 2271, 3192, "p17", 2274, 3192],
  [3925, 2274, 3173, "old-camp", 2274, 3172, "p17", 2274, 3176],
  [3925, 2274, 3175, "p17", 2274, 3176, "old-camp", 2274, 3172],
  [3922, 2275, 3163, "old-camp", 2274, 3163, "p18", 2278, 3163],
  [3925, 2276, 3262, "p4", 2275, 3262, "quarry", 2279, 3262],
  [3938, 2278, 3223, "isafdar-entry", 2279, 3222, "p24", 2279, 3225],
  [3937, 2278, 3226, "p24", 2279, 3225, "p25", 2279, 3228],
  [3939, 2278, 3229, "p25", 2279, 3228, "p22", 2279, 3231],
  [3925, 2278, 3262, "quarry", 2279, 3262, "p4", 2275, 3262],
  [3921, 2285, 3188, "p16", 2287, 3188, "p17", 2284, 3188],
  [3933, 2290, 3233, "p23", 2290, 3232, "arandar", 2290, 3239],
  [3933, 2290, 3238, "arandar", 2290, 3239, "p23", 2290, 3232],
  [3937, 2302, 3214, "isafdar-entry", 2303, 3213, "p26", 2303, 3216],
  [3938, 2302, 3217, "p26", 2303, 3216, "p27", 2303, 3219],
  [3939, 2302, 3220, "p27", 2303, 3219, "p28", 2303, 3222],
  [3938, 2302, 3223, "p28", 2303, 3222, "p23", 2303, 3225],
  [3945, 2384, 3334, "arandar", 2384, 3333, "ardougne", 2384, 3335],
  [3944, 2386, 3334, "arandar", 2386, 3333, "ardougne", 2386, 3335]
].map(([id, x, z, a, ax, az, b, bx, bz]) => ({
  id, op: REG_OPS[id], at: new Tile(x, z, 0), key: `${id}@${x},${z}`,
  kind: [3925].includes(id) ? "pit" : [3931, 3932, 3933].includes(id) ? "log" : [3944, 3945].includes(id) ? "gate" : [3921, 3922].includes(id) ? "trap" : "forest",
  sides: [{ pocket: a, stand: new Tile(ax, az, 0) }, { pocket: b, stand: new Tile(bx, bz, 0) }]
}));
const REG_OUTSIDE = "ardougne"; // the far side of the Arandar gate

// Bounding boxes of the larger pockets, for a tile from which no crossing is in sight (minX maxX minZ maxZ).
const REG_POCKET_BOXES = Object.entries({
  arandar: [2286, 2390, 3237, 3337], catapult: [2173, 2227, 3166, 3196], "elf-camp": [2164, 2230, 3233, 3288], "isafdar-entry": [2264, 2317, 3203, 3228],
  "old-camp": [2203, 2283, 3114, 3203], "old-camp-west": [2205, 2238, 3116, 3159], p10: [2181, 2226, 3204, 3244], p16: [2275, 2302, 3114, 3197],
  p17: [2272, 2285, 3174, 3194], p22: [2248, 2283, 3229, 3252], p23: [2286, 2307, 3224, 3233], p4: [2227, 2277, 3173, 3273], p9: [2176, 2188, 3198, 3211],
  quarry: [2275, 2331, 3254, 3306], "tyras-camp": [2175, 2202, 3133, 3164]
}).map(([pocket, [minX, maxX, minZ, maxZ]]) => ({ pocket, minX, maxX, minZ, maxZ, area: (maxX - minX + 1) * (maxZ - minZ + 1) })).sort((a, b) => a.area - b.area);

// The pocket we stand in: the side of the nearest crossing whose stand tile the client's collision map can walk to.
function regPocket(here = localTile()) {
  if (!here || !regInTir(here))
    return null;
  const probes = REG_SEAMS.flatMap((s) => s.sides).filter((side) => side.pocket !== REG_OUTSIDE && regGap(side.stand, here) <= 50)
    .sort((a, b) => regGap(a.stand, here) - regGap(b.stand, here));
  let reach;
  try {
    reach = Reachability.routeProbe(here, 12000);
  } catch {
    reach = null;
  }
  for (const side of probes) {
    if (isWithinTile(side.stand, 0) || (reach && reach(side.stand)))
      return side.pocket;
  }
  return REG_POCKET_BOXES.find((b) => here.x >= b.minX && here.x <= b.maxX && here.z >= b.minZ && here.z <= b.maxZ)?.pocket ?? null;
}

function regSeamOpen(seam, from, stage, job) {
  if ((job.data.badSeams?.[seam.key] ?? 0) > Date.now())
    return false;
  if (seam.kind === "forest")
    return stage >= REG_FORESTS && Skills.level("agility") >= 56;
  if (seam.kind === "log")
    return Skills.level("agility") >= 45;
  if (seam.kind === "gate")
    return from !== REG_OUTSIDE || stage >= REG_GATE_SOUTH;
  return true;
}

// First crossing on the shortest chain of crossings from one pocket to another.
function regNextSeam(from, to, stage, job) {
  const first = new Map([[from, null]]);
  const queue = [from];
  while (queue.length > 0) {
    const at = queue.shift();
    if (at === to)
      return first.get(to);
    for (const seam of REG_SEAMS) {
      const [a, b] = seam.sides;
      const here = a.pocket === at ? a : (b.pocket === at && seam.kind !== "pit" && seam.kind !== "log" ? b : null);
      if (!here || !regSeamOpen(seam, at, stage, job))
        continue;
      const there = here === a ? b : a;
      if (first.has(there.pocket))
        continue;
      first.set(there.pocket, first.get(at) ?? { seam, from: here, to: there });
      queue.push(there.pocket);
    }
  }
  return null;
}

const regOnSide = (side) => {
  const here = localTile();
  if (side.pocket === REG_OUTSIDE)
    return !regInTir(here);
  if (side.pocket === "arandar" && side.stand.z === 3333)
    return regInTir(here) && here.z <= 3333 && (isWithinTile(side.stand, 2) || regPocket(here) === side.pocket);
  return isWithinTile(side.stand, 2) || regPocket(here) === side.pocket;
};

// One try at one crossing. Traps roll Agility and may leave us where we stood, in a pit or on the far side.
async function regCross(bot, job, leg) {
  const { seam, from, to } = leg;
  const label = `${seam.op} at ${seam.at.x},${seam.at.z}`;
  job.stage = `cross_${from.pocket}_${to.pocket}`;
  if (await sustainQuestHp(bot, 0.65)) // a pit is 15 damage, the sticks 8, a tripwire poisons
    return;
  if (!isWithinTile(from.stand, 0)) {
    bot.status = `${REG_NAME}: to the ${seam.kind} at ${seam.at.x},${seam.at.z}`;
    await walkNear(from.stand, 0, false);
    if (!isWithinTile(from.stand, 1)) {
      if (questNoteFailure(bot, job.data, `stand ${seam.key}`) >= 4)
        regShun(job, seam);
      return;
    }
  }
  const loc = findQuestLoc({ ids: [seam.id], tile: seam.at, tolerance: 1 });
  if (!loc) {
    if (questNoteFailure(bot, job.data, label) >= 4)
      regShun(job, seam);
    await Execution.delayTicks(2);
    return;
  }
  bot.status = `${REG_NAME}: ${label}`;
  await interactAny(loc, [seam.op]);
  await Execution.delayUntil(() => regOnSide(to) || regZone() === "pit", 9000);
  if (ChatDialog.isOpen())
    await ardReadDialog(bot, job, [], { label }); // the Arandar guard, or a forest that is still shut
  if (regOnSide(to)) {
    questClearFailure(job.data, label);
    return;
  }
  if (questNoteFailure(bot, job.data, label) >= 8) // the sticks pass under half the time even at Agility 56
    regShun(job, seam);
}

function regShun(job, seam) {
  (job.data.badSeams ??= {})[seam.key] = Date.now() + 5 * 60000;
  questClearFailure(job.data, `${seam.op} at ${seam.at.x},${seam.at.z}`);
  questClearFailure(job.data, `stand ${seam.key}`);
}

// One crossing or one walk towards `tile` in `pocket`; true once within `radius` of it.
async function regForest(bot, job, stage, tile, pocket, radius = 1) {
  if (regZone() === "pit") {
    await regLeavePit(bot, job);
    return false;
  }
  const here = regPocket();
  if (here === pocket || (!here && isWithinTile(tile, 12))) {
    if (isWithinTile(tile, radius))
      return true;
    bot.status = `${REG_NAME}: walking in the forest (${pocket})`;
    await walkNear(tile, radius, false);
    return isWithinTile(tile, radius);
  }
  if (!here) {
    questNoteFailure(bot, job.data, "forest pocket");
    await walkNear(tile, radius, false); // nothing known in sight: try the walker, then look again
    return false;
  }
  const leg = regNextSeam(here, pocket, stage, job);
  if (!leg) {
    if (questNoteFailure(bot, job.data, `no way ${here} to ${pocket}`) % 10 === 1)
      bot.log(`${REG_NAME}: no crossing chain from ${here} to ${pocket} at stage ${stage}`);
    job.data.badSeams = {};
    await Execution.delayTicks(3);
    return false;
  }
  await regCross(bot, job, leg);
  return false;
}

// A failed leaf jump drops us onto spikes under the forest; the protruding rocks lead back up.
async function regLeavePit(bot, job) {
  job.stage = "spike_pit";
  const rocks = Locs.query().where((l) => !!l && l.id === 3927).within(20).nearest();
  if (!rocks) {
    questNoteFailure(bot, job.data, "pit rocks");
    await Execution.delayTicks(3);
    return;
  }
  await interactAny(rocks, ["Climb"]);
  await Execution.delayUntil(() => regZone() !== "pit", 8000);
}

// ---- Places in the forest: tile and pocket ----
const regSpot = (x, z, pocket) => ({ tile: new Tile(x, z, 0), pocket });
const REG_AT = {
  landing: regSpot(2312, 3216, "isafdar-entry"), // where the Well of Voyage puts us, beside the cave back down
  iorwerth: regSpot(2205, 3252, "elf-camp"),
  loom: regSpot(2196, 3249, "elf-camp"),
  fire: regSpot(2203, 3250, "elf-camp"),
  barrels: regSpot(2205, 3257, "elf-camp"),
  rabbits: regSpot(2185, 3279, "elf-camp"),
  tracker: regSpot(2257, 3149, "old-camp"),
  tracks: regSpot(2240, 3149, "old-camp"),
  tar: regSpot(2263, 3128, "old-camp"),
  sulphur: regSpot(2256, 3127, "old-camp"),
  quarry: regSpot(2323, 3269, "quarry"),
  westCamp: regSpot(2231, 3149, "old-camp-west"), // stepping in here wakes the old camp's guard
  campGate: regSpot(2188, 3171, "catapult"), // the dense forest in front of Tyras's camp
  inCamp: regSpot(2188, 3168, "camp-approach"),
  catapult: regSpot(2183, 3184, "catapult"),
  arandar: regSpot(2384, 3333, "arandar")
};

// ---- Journal (regicide_journal.rs2). It keeps every earlier line, so the deepest line wins ----
const REG_JOURNAL = [
  [14, /when returning home i met an elf/],
  [13, /has given me a message to carry to king lathas/],
  [12, /the catapult provided a great way/],
  [11, /has given me a book/],
  [10, /i have found the camp of king tyras/],
  [9, /pushing my way through the undergrowth/],
  [8, /i asked the tracker about the tracks/],
  [7, /i have found some tracks leading off/],
  [6, /after proving that i was not a bandit/],
  [5, /has given me his pendant as proof|the tracker didn't trust me/],
  [4, /has offered the help of one of his trackers/],
  [3, /i have met a elvish scout party/],
  [2, /asked me to re-enter the underground pass/],
  [1, /a courier has given me a message/],
  [0, /will send word when i can start|speaking to king lathas in ardougne castle/]
];

function regJournalStage(text) {
  const flat = String(text ?? "").toLowerCase().replace(/@[a-z0-9]{3}@/g, "").replace(/[|\s]+/g, " ");
  return REG_JOURNAL.find(([, re]) => re.test(flat))?.[0] ?? null;
}

// What we watched happen counts until a journal read taken after it says otherwise.
function regSaw(job, stage) {
  if (stage > (job.data.seen ?? -1))
    Object.assign(job.data, { seen: stage, seenAt: Date.now() });
  job.journalDirty = true;
}

function regStage(job, status) {
  if (status === "not_started")
    return 0;
  const read = regJournalStage(job.journalText);
  const seen = job.data.seen ?? -1;
  if (read !== null && (job.journalAt ?? 0) > (job.data.seenAt ?? 0))
    return read;
  const best = Math.max(read ?? -1, seen);
  return best < 0 ? null : best;
}

// ---- Pack room. Nothing out here gives back what a full pack refuses ----
const REG_JUNK = [REG_SUMMONS, REG_BOOK, 229, 2146, 526, 1923, 1917, 1971]; // the scroll, the book, a vial, burnt meat, bones, a bowl; a random event's beer and kebab
const REG_SPARE = [REG_ROPE, 2309]; // the way out needs no rope and the next kit brings its own; Koftik's bread heals little

async function regRoom(bot, job, slots, stage) {
  const junk = [...REG_JUNK, ...(stage >= 6 ? [REG_PENDANT] : [])];
  for (const id of junk) {
    for (let i = 0; i < 3 && invFree() < slots && regHas(id); i++) {
      await interactAny(findQuestItem(id), ["Drop"]);
      await Execution.delayTicks(2);
    }
  }
  for (let i = 0; i < 6 && invFree() < slots && Skills.hpFraction() < 0.95; i++) {
    const food = bot.heldFood();
    if (!food)
      break;
    await food.interact("Eat");
    await Execution.delayTicks(3);
  }
  // In good health nothing gets eaten above, and waiting for a wound is a stall: spare things go, then a piece of food.
  for (const id of REG_SPARE) {
    for (let i = 0; i < 3 && invFree() < slots && regHas(id); i++) {
      await interactAny(findQuestItem(id), ["Drop"]);
      await Execution.delayTicks(2);
    }
  }
  if (invFree() < slots) {
    await bot.heldFood()?.interact("Eat");
    await Execution.delayTicks(3);
  }
  if (invFree() < slots)
    questNoteFailure(bot, job.data, `room for ${slots}`);
  return invFree() >= slots;
}

async function regUse(bot, job, id, onId, made, label) {
  const a = findQuestItem(id);
  const b = findQuestItem(onId);
  if (!a || !b)
    return false;
  bot.status = `${REG_NAME}: ${label}`;
  await a.useOn(b);
  await Execution.delayUntil(() => made() || ChatDialog.isOpen(), 6000);
  if (ChatDialog.isOpen())
    await ardReadDialog(bot, job, [], { label });
  if (!made())
    questNoteFailure(bot, job.data, label);
  return made();
}

// Grinding is declared on the lump (pestle used on it); the other way round is tried after two misses.
async function regGrind(bot, job, lump, dust, label) {
  const tries = job.data.stepFails?.[label] ?? 0;
  const [a, b] = tries % 4 < 2 ? [REG_PESTLE, lump] : [lump, REG_PESTLE];
  return await regUse(bot, job, a, b, () => regHas(dust), label);
}

// ---- Gear. The bridge shot in the pass leaves the bow in our hands ----
async function regArm(bot, job) {
  for (const id of job.data.gear ?? []) {
    if (!ardWorn(id) && regHas(id))
      return await ardWear(id) || questNoteFailure(bot, job.data, `wearing ${id}`) < 3;
  }
  if (!REG_BOWS.some(ardWorn))
    return false;
  const blade = Inventory.items().find((i) => i && ![...REG_BOWS, REG_ARROW, 942, ...REG_PICKAXES].includes(i.id)
    && i.actions().some((a) => /^wield$/i.test(String(a))) && !/shield|defender/i.test(String(i.name)));
  return !!blade && (await ardWear(blade.id) || questNoteFailure(bot, job.data, `wearing ${blade.id}`) < 3);
}

// ---- Kits, packed at the Ardougne North bank. The forest has no bank and one shop, the pass none ----
const REG_FOOD = 12;
const REG_MIN_FOOD = 8;
const REG_COAL_TRIP = 14; // the still burns about seven a run; a gauge blown is a run lost, closing early loses the tar
const REG_COAL_MIN = 8;

const regPassKit = () => [
  { id: REG_ROPE, qty: 3 }, { id: REG_SPADE, qty: 1 }, { id: REG_TINDERBOX, qty: 1 },
  { id: REG_BOWS[0], qty: 1, anyOf: REG_BOWS }, { id: REG_ARROW, qty: 8 }
];

// What the forest still owes the bomb, as tools to bring in.
function regForestKit(chain) {
  const need = [];
  if (!chain.cloth)
    need.push({ id: REG_WOOL, qty: 4 });
  if (!chain.sealed)
    need.push({ id: REG_PESTLE, qty: 1 });
  if (!chain.lime)
    need.push({ id: REG_POT, qty: 1 });
  if (!chain.lime && !chain.limeSource)
    need.push({ id: REG_PICKAXES[5], qty: 1, anyOf: REG_PICKAXES });
  return need;
}

function regKitHeld(kit) {
  return kit.every((req) => (req.anyOf ?? [req.id]).reduce((s, id) => s + invCountById(id) + (ardWorn(id) ? 1 : 0), 0) >= Math.min(req.qty, req.min ?? req.qty));
}

async function regPack(bot, job, kit, food, minFood, label, keepIds) {
  job.stage = `kit_${label.replace(/\W+/g, "_")}`;
  if (!await regToEast(bot, job))
    return "in_progress";
  const pack = () => questPrepCombatAtBank(bot, { bankTile: REG_BANK, required: kit, optionalFood: food, minFood, keepIds, label: `${REG_NAME} ${label}` });
  let res = await pack();
  // New gear passes through the pack before it is worn and takes the food's slots: a second visit fills them.
  if ((res === "ready" || res === "not_ready") && bot.foodInPack() < food && invFree() > 1)
    res = await pack();
  if (res === "missing_items")
    return "abort_missing_items";
  if (res === "not_ready")
    return "abort_not_ready";
  if (res === "ready")
    Object.assign(job.data, { packed: label, gear: Equipment.items().filter(Boolean).map((i) => i.id) });
  return "in_progress";
}

// ---- The bomb. Each link counts as made once anything further down the chain is held; `have` is the pack in the
// forest and pack or bank on the mainland ----
function regChain(have = regHas) {
  const fused = have(REG_FUSED);
  const sealed = fused || have(REG_BOMB);
  const mixed = sealed || REG_MIXES.some(have);
  return {
    fused, sealed,
    cloth: fused || have(REG_CLOTH),
    tar: mixed || have(REG_TAR),
    sulphur: sealed || have(REG_MIX_SULPHUR) || have(REG_SULPHUR_DUST) || have(REG_SULPHUR),
    lime: sealed || have(REG_MIX_LIME) || have(REG_LIME_DUST),
    limeSource: have(REG_LIMESTONE) || have(REG_QUICKLIME)
  };
}

// What still has to come out of the forest before the mainland can finish the bomb.
const regForestOwes = (c) => !c.cloth || !c.tar || !c.sulphur || (!c.lime && !c.limeSource);

// Quest items left in the bank (an abort, a bank audit) go back into the pack with any kit.
const REG_CARRY = [REG_FUSED, REG_BOMB, REG_TAR, ...REG_MIXES, REG_CLOTH, REG_SULPHUR_DUST, REG_SULPHUR, REG_LIME_DUST, REG_QUICKLIME, REG_LIMESTONE, REG_RABBIT, REG_LETTER, REG_PENDANT];
const regBanked = (bot, stage) => REG_CARRY.filter((id) => (id !== REG_PENDANT || stage === 5) && !regHas(id) && (bot.cachedBankOnly.get(id) ?? 0) > 0).map((id) => ({ id, qty: 1 }));

// ---- The way in and out. West Ardougne, the Underground Pass end to end, then Iban's door: at this quest it opens on the
// Well of Voyage. The way out is the Arandar gate, which opens northwards at any stage, but the forest only lets us reach
// it from stage 8; before that the way out is the pass again ----
const REG_CAVE = new Tile(2436, 3315, 0);
const REG_IBAN_STAND = new Tile(2145, 4647, 1);
const REG_PASS_EXIT = new Tile(2495, 9715, 0);
const REG_VOY_DOOR = new Tile(2014, 4711, 1); // the door hop puts us here, inside the well room
const REG_VOY_WELL = new Tile(2010, 4712, 1);
const REG_KOFTIK = new Tile(2012, 4713, 1);
const REG_TEMPLE_WELL = new Tile(2343, 9622, 0);
const REG_TEMPLE_EXIT = new Tile(2314, 9624, 0);
const REG_ARANDAR_NORTH = new Tile(2385, 3336, 0);
const REG_GATE_SEAM = REG_SEAMS.find((s) => s.id === 3945);
const regWestish = (t) => ardInWest(t) || (!!t && (t.level ?? 0) === 0 && t.x >= 2370 && t.x < 2430 && t.z >= 3290 && t.z <= 3400);

// A job for the Underground Pass helpers: their own notes, our stage label. Its progress is past every stage gate.
function regUpJob(job) {
  const data = job.data.up ??= { progress: 99 };
  return {
    data,
    get stage() { return job.stage; },
    set stage(s) { job.stage = `pass_${s}`; },
    get journalDirty() { return job.journalDirty; },
    set journalDirty(v) { job.journalDirty = v; }
  };
}

async function regLeavePass(bot, job) {
  const up = regUpJob(job);
  job.stage = "pass_out";
  if (await upGo(bot, up, "land", REG_PASS_EXIT, 1))
    await ardUseLoc(bot, up, { loc: { ids: [3214] }, stand: REG_PASS_EXIT, op: "Leave", label: "cave exit", waitMs: 6000, done: () => regZone() === "world" });
  if (regZone() === "world")
    up.data.retreat = false;
}

const regLoc = (bot, job, id, stand, op, label, done, radius = 2) => ardUseLoc(bot, job, { loc: { ids: [id] }, stand, radius, op, label, waitMs: 8000, done });

async function regGoIn(bot, job, stage) {
  const zone = regZone();
  if (zone === "voytemple") {
    job.stage = "voyage_temple_out";
    await regLoc(bot, job, 4007, REG_TEMPLE_EXIT, "Exit", "cave exit to Isafdar", () => regZone() === "tir", 3);
  } else if (zone === "voyroom") {
    job.stage = "well_of_voyage";
    if (!job.data.koftik && bot.foodInPack() < REG_FOOD && invFree() >= 3) { // two bread and a stew, once
      job.data.koftik = true;
      await ardTalk(bot, job, "Koftik", REG_KOFTIK, [], { radius: 6 });
      return;
    }
    await regLoc(bot, job, 4004, REG_VOY_WELL, "Climb-down", "Well of Voyage", () => regZone() === "voytemple");
  } else if (zone === "pass") {
    const up = regUpJob(job);
    if (up.data.retreat) { // the pass ate a rope or the spade went missing: out, and pack again
      await regLeavePass(bot, job);
      return;
    }
    if (await upGo(bot, up, "disciples", REG_IBAN_STAND, 0)) {
      job.stage = "iban_door";
      await ardUseLoc(bot, job, { loc: { ids: [3334, 3333], tile: new Tile(2143, 4647, 1), tolerance: 1 }, stand: REG_IBAN_STAND, radius: 0, op: "Open", label: "Iban's temple doors", waitMs: 6000, done: () => regZone() === "voyroom" });
    }
  } else if (zone === "world") {
    if (stage >= REG_GATE_SOUTH) { // the guards know us now: in through Arandar
      if (!isWithinTile(REG_ARANDAR_NORTH, 2)) {
        job.stage = "to_arandar";
        if (!regWestish(localTile()) && !await ardCrossWall(bot, job, true))
          return;
        await bot.safeWalkNear(REG_ARANDAR_NORTH, 1, "the Arandar gate");
        return;
      }
      await regCross(bot, job, { seam: REG_GATE_SEAM, from: { pocket: REG_OUTSIDE, stand: new Tile(2384, 3335, 0) }, to: REG_GATE_SEAM.sides[0] });
      return;
    }
    if (!ardInWest(localTile())) {
      job.stage = "west_ardougne";
      await ardCrossWall(bot, job, true);
      return;
    }
    if (!isWithinTile(REG_CAVE, 3)) {
      job.stage = "to_the_pass";
      await bot.safeWalkNear(REG_CAVE, 2, "the Underground Pass");
      return;
    }
    job.stage = "enter_pass";
    await ardUseLoc(bot, job, { loc: { ids: [3213] }, stand: REG_CAVE, radius: 3, op: "Enter", label: "cave entrance", waitMs: 6000, done: () => regZone() === "pass" });
  }
}

async function regGoOut(bot, job, stage) {
  const zone = regZone();
  const forests = stage >= REG_FORESTS;
  if (zone === "tir") {
    job.stage = forests ? "out_by_arandar" : "out_by_the_well";
    if (forests)
      await regForest(bot, job, stage, REG_ARANDAR_NORTH, REG_OUTSIDE);
    else if (await regForest(bot, job, stage, REG_AT.landing.tile, REG_AT.landing.pocket, 2))
      await regLoc(bot, job, 4006, REG_AT.landing.tile, "Enter", "cave down to the Well of Voyage", () => regZone() === "voytemple", 3);
  } else if (zone === "voytemple") {
    if (forests)
      await regGoIn(bot, job, stage);
    else
      await regLoc(bot, job, 4005, REG_TEMPLE_WELL, "Climb-down", "well back up", () => regZone() === "voyroom");
  } else if (zone === "voyroom") {
    if (forests)
      await regGoIn(bot, job, stage);
    else
      await ardUseLoc(bot, job, { loc: { ids: [3334, 3333], tile: new Tile(2015, 4711, 1), tolerance: 1 }, stand: REG_VOY_DOOR, op: "Open", label: "door back to the pass", waitMs: 6000, done: () => regZone() === "pass" });
  } else if (zone === "pass") {
    await regLeavePass(bot, job);
  } else if (zone === "pit") {
    await regLeavePit(bot, job);
  }
}

// Out of West Ardougne, or from the Arandar side, to the eastern half of the city. False when the wall does not answer.
async function regToEast(bot, job) {
  if (!regWestish(localTile()) || (job.data.wallFails ?? 0) >= 3)
    return true;
  job.stage = "wall_east";
  if (!await ardCrossWall(bot, job, false))
    job.data.wallFails = (job.data.wallFails ?? 0) + 1;
  return false;
}

// ---- Ardougne Castle, upstairs ----
const REG_LATHAS = new Tile(2578, 3293, 1);
const REG_CASTLE_STAIRS = new Tile(2573, 3296, 0);

async function regLathas(bot, job) {
  if (!await regToEast(bot, job))
    return null;
  if ((localTile()?.level ?? 0) !== 1 || !isWithinTile(REG_LATHAS, 12)) {
    if (!isWithinTile(REG_CASTLE_STAIRS, 3)) {
      bot.status = `${REG_NAME}: walking to King Lathas`;
      await bot.safeWalkNear(REG_CASTLE_STAIRS, 2, "Ardougne Castle");
      return null;
    }
    await climbTransition(bot, { locNames: ["Staircase"], direction: "up", anchorTile: REG_CASTLE_STAIRS, targetCheck: (t) => (t?.level ?? 0) === 1, radius: 5, label: "Ardougne Castle stairs" });
    return null;
  }
  return await ardTalk(bot, job, "King Lathas", REG_LATHAS, [], { gaps: 1 });
}

// ---- Stage 0: a messenger brings the summons. The server arms him only at login after Underground Pass, 400 to 1,200
// ticks later, and he walks up to us wherever we are ----
const REG_MESSENGER_WAIT_MS = 14 * 60000;
let regMessengerMissedAt = 0;

async function regMessenger(bot, job) {
  if (regHas(REG_SUMMONS)) {
    regSaw(job, REG_MESSAGE_GIVEN);
    return "in_progress";
  }
  const npc = Npcs.query().where((n) => !!n && n.id === 1210).within(15).nearest();
  if (npc) {
    job.stage = "messenger";
    await ardTalk(bot, job, "Kings messenger", npc.tile(), [], { radius: 15 });
    if (regHas(REG_SUMMONS))
      regSaw(job, REG_MESSAGE_GIVEN);
    return "in_progress";
  }
  if (Date.now() - regMessengerMissedAt < 60 * 60000)
    return "abort_not_ready";
  const waited = Date.now() - (job.data.waitFrom ??= Date.now());
  if (waited > REG_MESSENGER_WAIT_MS) {
    regMessengerMissedAt = Date.now();
    bot.log(`${REG_NAME}: no messenger in ${Math.round(waited / 60000)} min; the server sends him only after a login with Underground Pass done`);
    return "abort_not_ready";
  }
  job.stage = `messenger_wait_${Math.floor(waited / 60000)}`; // a new label each minute: waiting is the step
  if (!isWithinTile(REG_BANK, 10) && !regWestish(localTile())) {
    await bot.safeWalkNear(REG_BANK, 3, "Ardougne North bank");
    return "in_progress";
  }
  await Execution.delayTicks(8);
  return "in_progress";
}

// ---- Stage 13: Arianwyn steps out on the road by the castle (zone 2584-2591, 3296-3303) while the letter is held ----
const REG_ARIANWYN_ZONE = ardBox(2584, 2591, 3296, 3303, 0);
const REG_ARIANWYN_IN = new Tile(2586, 3299, 0);
const REG_ARIANWYN_OUT = new Tile(2580, 3299, 0);

async function regArianwyn(bot, job) {
  if (!await regToEast(bot, job))
    return;
  job.stage = "arianwyn";
  const elf = () => !!Npcs.query().where((n) => !!n && n.id === 1202).within(8).nearest();
  job.data.arianwynJournalAt ??= Date.now();
  if (!elf() && Date.now() - job.data.arianwynJournalAt > 45000 && !ChatDialog.isOpen()) {
    Object.assign(job, { journalBlockedUntil: 0, journalDirty: true });
    job.data.arianwynJournalAt = Date.now();
    return;
  }
  job.journalBlockedUntil = Date.now() + 30000;
  if (elf()) {
    await Execution.delayTicks(2); // her talk is a queue of 16 beats that stops us walking; the dialogue reader does the rest
    return;
  }
  if (REG_ARIANWYN_ZONE(localTile())) {
    if ((job.data.arianwynWait ?? 0) > 0) {
      job.data.arianwynWait--;
      await Execution.delayTicks(5);
    } else {
      await walkNear(REG_ARIANWYN_OUT, 1, false); // the zone fires on entry only: out, and in again
    }
    return;
  }
  job.data.arianwynTries = (job.data.arianwynTries ?? 0) + 1;
  if (job.data.arianwynTries % 5 === 0)
    bot.log(`${REG_NAME}: Arianwyn has not come out after ${job.data.arianwynTries} walks into the zone by the castle`);
  job.data.arianwynWait = 6;
  await bot.safeWalkNear(REG_ARIANWYN_IN, 0, "the road by Ardougne Castle");
}

// ---- In the forest: the people ----
async function regTalk(bot, job, stage, spot, name, label, slots = 0) {
  if (!await regForest(bot, job, stage, spot.tile, spot.pocket, 3))
    return null;
  if (slots > 0 && !await regRoom(bot, job, slots, stage))
    return null;
  job.stage = label;
  return await ardTalk(bot, job, name, spot.tile, [], { gaps: 1, radius: 6 });
}

async function regIorwerth(bot, job, stage) {
  const res = await regTalk(bot, job, stage, REG_AT.iorwerth, "Lord Iorwerth", `iorwerth_${stage}`, 1); // the pendant, the book or the letter
  if (!res)
    return;
  if (ardSaid(res, /one of our trackers by tyras's old camp/i))
    regSaw(job, 4);
  else if (ardSaid(res, /you may find the book useful/i))
    regSaw(job, REG_BOMB_STAGE);
  else if (ardSaid(res, /give him this letter/i))
    regSaw(job, REG_GATE_SOUTH);
}

async function regTracker(bot, job, stage) {
  const res = await regTalk(bot, job, stage, REG_AT.tracker, "Elf Tracker", `tracker_${stage}`);
  if (!res)
    return;
  if (ardSaid(res, /that's lord iorwerth's pendant/i))
    regSaw(job, 6);
  else if (ardSaid(res, /well\.\.\. err\.\.\. no/i))
    regSaw(job, 5);
  else if (ardSaid(res, /now you know what you're looking for/i))
    regSaw(job, REG_FORESTS);
}

// Stage 2: Idris and two elves stage an ambush 20 to 30 ticks after we step into the forest. Idris has to reach the tile
// beside us, so we stand still; a trip down the cave and back sets the timer off again.
async function regScouts(bot, job, stage) {
  job.stage = "scouts";
  if (Date.now() - (job.data.scoutsAt ?? 0) > 60000 && !ChatDialog.isOpen()) { // one look at the journal a minute
    Object.assign(job, { journalBlockedUntil: 0, journalDirty: true });
    job.data.scoutsAt = Date.now();
    return;
  }
  job.journalBlockedUntil = Date.now() + 30000; // the ambush is a timer, and timers wait while a window is open
  if (Npcs.query().where((n) => !!n && [1186, 1187, 1188].includes(n.id)).within(10).nearest()) {
    await Execution.delayTicks(2);
    return;
  }
  if (!job.data.rearm && (job.data.scoutWait = (job.data.scoutWait ?? 0) + 1) <= 14) {
    await Execution.delayTicks(5);
    return;
  }
  job.data.rearm = true;
  if (!await regForest(bot, job, stage, REG_AT.landing.tile, REG_AT.landing.pocket, 2))
    return;
  await regLoc(bot, job, 4006, REG_AT.landing.tile, "Enter", "cave down to the Well of Voyage", () => regZone() === "voytemple", 3);
  if (regZone() === "voytemple") {
    job.data.scoutRounds = (job.data.scoutRounds ?? 0) + 1;
    if (job.data.scoutRounds % 4 === 0)
      bot.log(`${REG_NAME}: the elf scouts have not come in ${job.data.scoutRounds} visits to the forest`);
    Object.assign(job, { journalBlockedUntil: 0, journalDirty: true }); // they may have come already
    Object.assign(job.data, { rearm: false, scoutWait: 0 }); // regGoIn brings us straight back up
  }
}

async function regTracks(bot, job, stage) {
  if (!await regForest(bot, job, stage, REG_AT.tracks.tile, REG_AT.tracks.pocket, 1))
    return;
  job.stage = "tracks";
  const tracks = findQuestLoc({ ids: [3941], tile: new Tile(2240, 3150, 0), tolerance: 1 });
  if (!tracks) {
    questNoteFailure(bot, job.data, "tracks");
    await Execution.delayTicks(3);
    return;
  }
  const heard = await hmListen(() => interactAny(tracks, ["Follow"]), (h) => h.some((m) => /impassable woodland|follow them now/i.test(m)), 8);
  if (/impassable woodland|follow them now/i.test(heard ?? ""))
    regSaw(job, 7);
}

// Stage 8: one of Tyras's men (level 110). Stepping into the old camp's west end wakes one once; the dense forest in front
// of Tyras's camp brings one out on every try.
async function regSoldier(bot, job, stage) {
  const soldier = () => Npcs.query().where((n) => !!n && [1200, 1203].includes(n.id)).within(14).nearest();
  if (soldier() || Game.inCombat()) {
    job.stage = "tyras_guard";
    job.data.fought = true;
    if (!Game.inCombat() && bot.foodInPack() < 3 && Skills.hpFraction() < 0.9) {
      job.data.retreat = true;
      return;
    }
    const res = await questFightAndLoot(bot, { npcNames: ["Tyras guard"], npcIds: [1200, 1203], anchorTile: localTile(), radius: 12, needs: 3, label: "Tyras guard" });
    if (res === "retreat_low_hp")
      job.data.retreat = true;
    return;
  }
  if (job.data.fought) { // gone: dead, or it gave up on us
    job.data.fought = false;
    job.journalDirty = true;
    await Execution.delayTicks(3);
    return;
  }
  if (!job.data.westTried) {
    if (await regForest(bot, job, stage, REG_AT.westCamp.tile, REG_AT.westCamp.pocket, 1)) {
      job.data.westTried = true;
      await Execution.delayUntil(() => !!soldier(), 6000);
    }
    return;
  }
  if (!await regForest(bot, job, stage, REG_AT.campGate.tile, REG_AT.campGate.pocket, 1))
    return;
  job.stage = "draw_the_guard";
  const forest = findQuestLoc({ ids: [3998], tile: new Tile(2187, 3169, 0), tolerance: 1 });
  if (forest && await interactAny(forest, ["Enter"]))
    await Execution.delayUntil(() => !!soldier() || ChatDialog.isOpen(), 6000);
  else
    questNoteFailure(bot, job.data, "camp forest");
}

// ---- The bomb's forest half: cloth from the elves' loom, a barrel of coal tar, sulphur, limestone and a rabbit ----
const REG_FIRES = [2732];
const REG_QUARRY_ROCKS = [4027, 4028, 4029];

async function regGatherOne(bot, job, stage, spot, label, act, slots = 1) {
  if ((slots > 0 && !await regRoom(bot, job, slots, stage)) || !await regForest(bot, job, stage, spot.tile, spot.pocket, 2))
    return;
  job.stage = label;
  await act();
}

async function regRabbit(bot, job, stage) {
  if (regHas(REG_RAW_RABBIT)) {
    await regGatherOne(bot, job, stage, REG_AT.fire, "cook_rabbit", () => ardUseLoc(bot, job, { loc: { ids: REG_FIRES }, stand: REG_AT.fire.tile, radius: 3, itemId: REG_RAW_RABBIT, label: "camp fire", waitMs: 6000, done: () => !regHas(REG_RAW_RABBIT) }), 0);
    return;
  }
  await regGatherOne(bot, job, stage, REG_AT.rabbits, "rabbit", async () => {
    const res = await questFightAndLoot(bot, { npcNames: ["Rabbit"], npcIds: [1192, 1193, 1194], anchorTile: REG_AT.rabbits.tile, radius: 12, lootIds: [REG_RAW_RABBIT], needs: "nothing", label: "rabbit" });
    if (res === "no_target") {
      job.data.rabbitTries = (job.data.rabbitTries ?? 0) + 1;
      await Execution.delayTicks(8); // they respawn on a short timer
    }
  });
}

async function regMine(bot, job, stage) {
  await regGatherOne(bot, job, stage, REG_AT.quarry, "limestone", async () => {
    const rock = Locs.query().where((l) => !!l && REG_QUARRY_ROCKS.includes(l.id) && Reachability.canReach(l.tile(), { adjacentOk: true })).within(12).nearest();
    if (rock && await interactAny(rock, ["Mine"]))
      await Execution.delayUntil(() => regHas(REG_LIMESTONE), 12000);
    if (!regHas(REG_LIMESTONE))
      questNoteFailure(bot, job.data, "limestone");
  });
}

// One step of the forest half. False once nothing more is to be had here.
async function regGather(bot, job, stage) {
  const c = regChain();
  const has4 = invCountById(REG_WOOL) >= 4;
  if (!c.cloth && has4) {
    await regGatherOne(bot, job, stage, REG_AT.loom, "loom", () => ardUseLoc(bot, job, { loc: { ids: [787] }, stand: REG_AT.loom.tile, radius: 2, itemId: REG_WOOL, label: "loom", waitMs: 6000, done: () => regHas(REG_CLOTH) }), 0);
    return true;
  }
  if (!c.tar && !regHas(REG_BARREL)) {
    await regGatherOne(bot, job, stage, REG_AT.barrels, "barrel", () => questLootGroundItems(bot, { ids: [REG_BARREL], anchorTile: REG_AT.barrels.tile, radius: 8 }));
    return true;
  }
  if (!regHas(REG_RABBIT) && (job.data.rabbitTries ?? 0) < 8) { // for later; on the way back in it is fetched anyway
    await regRabbit(bot, job, stage);
    return true;
  }
  if (!c.tar) {
    await regGatherOne(bot, job, stage, REG_AT.tar, "coal_tar", () => ardUseLoc(bot, job, { loc: { ids: [3975], tile: new Tile(2263, 3127, 0), tolerance: 0 }, stand: REG_AT.tar.tile, radius: 0, itemId: REG_BARREL, label: "coal tar", waitMs: 5000, done: () => regHas(REG_TAR) }), 0);
    return true;
  }
  if (!c.sulphur) {
    await regGatherOne(bot, job, stage, REG_AT.sulphur, "sulphur", async () => {
      const rock = Locs.query().where((l) => !!l && [3962, 3963, 3964].includes(l.id) && Reachability.canReach(l.tile(), { adjacentOk: true })).within(10).nearest();
      if (rock && await interactAny(rock, ["Take"]))
        await Execution.delayUntil(() => regHas(REG_SULPHUR), 5000);
      if (!regHas(REG_SULPHUR))
        questNoteFailure(bot, job.data, "sulphur");
    });
    return true;
  }
  if (regHas(REG_SULPHUR) && regHas(REG_PESTLE)) {
    job.stage = "grind_sulphur";
    await regGrind(bot, job, REG_SULPHUR, REG_SULPHUR_DUST, "grinding sulphur");
    return true;
  }
  if (!c.lime && !c.limeSource && REG_PICKAXES.some((id) => regHas(id) || ardWorn(id))) {
    if (Skills.level("mining") < 10) {
      bot.log(`${REG_NAME}: Mining 10 is required to mine limestone`);
      return false;
    }
    await regMine(bot, job, stage);
    return true;
  }
  return false;
}

// Stage 11 with the bomb: the guard at the catapult takes a cooked rabbit and looks away, then the bomb goes over the trees.
// Whether he has one is never shown (a restart forgets it), so without a rabbit the bomb is tried first; "Oi!" means no.
async function regCatapult(bot, job, stage) {
  if (!regHas(REG_RABBIT) && job.data.refused) {
    await regRabbit(bot, job, stage);
    return;
  }
  if (!await regForest(bot, job, stage, REG_AT.catapult.tile, REG_AT.catapult.pocket, 2))
    return;
  if (regHas(REG_RABBIT) && !job.data.fed) { // last, by the catapult: a dense forest in these woods makes him forget it
    job.stage = "feed_guard";
    const guard = Npcs.query().where((n) => !!n && n.id === 1205).within(10).nearest();
    const rabbit = findQuestItem(REG_RABBIT);
    if (!guard || !rabbit) {
      questNoteFailure(bot, job.data, "catapult guard");
      await Execution.delayTicks(3);
      return;
    }
    await rabbit.useOn(guard);
    await Execution.delayUntil(() => !regHas(REG_RABBIT) || ChatDialog.isOpen(), 6000);
    const res = await ardReadDialog(bot, job, [], { label: "catapult guard" });
    job.data.fed = !regHas(REG_RABBIT) || ardSaid(res, /finish eating this rabbit/i);
    if (job.data.fed) { // or we would leave for another rabbit, and the forest on the way makes him forget this one
      job.data.refused = false;
      questClearFailure(job.data, "catapult");
    }
    return;
  }
  job.stage = "catapult";
  const res = await ardUseLoc(bot, job, { loc: { ids: [3976] }, stand: REG_AT.catapult.tile, radius: 2, itemId: REG_FUSED, label: "catapult", waitMs: 8000, done: () => !regHas(REG_FUSED) });
  if (ardSaid(res, /don't mess with that/i) || (regHas(REG_FUSED) && (job.data.stepFails?.catapult ?? 0) >= 3))
    Object.assign(job.data, { fed: false, refused: true }); // he never got one, or a crossing made him forget
  if (!regHas(REG_FUSED)) {
    await Execution.delayUntil(() => regZone() === "tir" && !regInScene(localTile()), 40000); // the tent burns in a copy of the camp
    regSaw(job, REG_TYRAS_DEAD);
  }
}

// ---- The bomb's mainland half: a furnace for the limestone, Rimmington's still for the tar ----
const REG_FURNACE = new Tile(2601, 3310, 0); // East Ardougne; any furnace takes the limestone
const REG_STILL = new Tile(2927, 3211, 0); // in the Rimmington chemist's house
const REG_STILL_ROOT = 4919;
const REG_STILL_TOTAL = 330; // the two varps of this quest the client is sent
const REG_STILL_SETTINGS = 331;
const REG_STILL_DONE = 26; // closing the window at this total swaps the empty barrel for naphtha
const REG_STILL_LABELS = { valveUp: "Turn pressure valve up", valveDown: "Turn pressure valve down", tarUp: "Turn tar valve up", coal: "Click this to add coal." };

// Needles of %regicide_still_settings: pressure bits 0-12, heat 13-25, pressure valve 26-28, tar regulator 29-31.
function regStillView() {
  const settings = Number(reader.varp(REG_STILL_SETTINGS)) | 0;
  const needle = (base, max) => {
    for (let bit = base; bit <= max; bit++) {
      if ((settings >>> bit) & 1)
        return bit - base;
    }
    return -1;
  };
  return { total: Number(reader.varp(REG_STILL_TOTAL)) || 0, heat: needle(13, 25), valve: needle(26, 28), tar: needle(29, 31) };
}

// The control law: valve one step open (-2 a tick) against the tar at full flow (+2) holds the pressure; the total grows
// only with the tar at full flow and the heat needle at 6 to 11. A lump of coal raises the heat; two lumps inside one
// period of the still jump it by three and can blow the gauge, which starts the total from nothing.
function regStillButton(view, sinceCoal, coal) {
  if (view.valve < 1)
    return "valveUp";
  if (view.valve > 1)
    return "valveDown";
  if (view.tar < 2)
    return "tarUp";
  return coal > 0 && view.heat <= 6 && sinceCoal >= 4 ? "coal" : null;
}

// The window has no close-type button, so the client's own closeModal does nothing: only its "Close Window" button shuts it.
// The server hands out the naphtha as it closes.
function regShutStill(bot) {
  const id = typeof reader?.buttonByText === "function" ? reader.buttonByText(REG_STILL_ROOT, "Close") : -1;
  return Number.isSafeInteger(id) && id >= 0 ? questPressButton(id, bot) : questCloseWindow(bot);
}

async function regStill(bot, job) {
  if (typeof reader?.varp !== "function" || typeof reader?.buttonByText !== "function") {
    bot.log(`${REG_NAME}: the client gives no reader.varp or reader.buttonByText - cannot work the still`);
    regShutStill(bot);
    return false;
  }
  job.stage = "still";
  let sinceCoal = 9;
  let best = 0;
  for (let tick = 0; tick < 600 && questMainModal() === REG_STILL_ROOT; tick++) {
    const view = regStillView();
    if (view.total >= REG_STILL_DONE)
      break;
    if (view.total > best)
      best = view.total;
    else if (view.total === 0 && best > 0) {
      bot.log(`${REG_NAME}: the still blew its gauge at ${best}/${REG_STILL_DONE}`);
      best = 0;
    }
    const coal = invCountById(REG_COAL);
    if (coal === 0 && view.heat <= 0 && sinceCoal > 20)
      break; // nothing left to burn: the tar is lost when the window shuts
    const button = regStillButton(view, sinceCoal, coal);
    sinceCoal = button === "coal" ? 0 : sinceCoal + 1;
    if (button) {
      const id = reader.buttonByText(REG_STILL_ROOT, REG_STILL_LABELS[button]);
      if (!Number.isSafeInteger(id) || id < 0) {
        bot.log(`${REG_NAME}: the still has no "${REG_STILL_LABELS[button]}" button`);
        break;
      }
      questPressButton(id, bot);
    }
    if (tick % 20 === 0)
      bot.status = `${REG_NAME}: still ${view.total}/${REG_STILL_DONE}, heat ${view.heat}, ${coal} coal`;
    await Execution.delayTicks(1);
  }
  const done = questMainModal() !== REG_STILL_ROOT || regStillView().total >= REG_STILL_DONE;
  if (questMainModal() === REG_STILL_ROOT) // out of coal too, or we would sit in front of a dead still
    regShutStill(bot);
  await Execution.delayUntil(() => questMainModal() !== REG_STILL_ROOT, 4000);
  await Execution.delayUntil(() => regHas(REG_NAPHTHA), 3000);
  if (!regHas(REG_NAPHTHA) && done)
    questNoteFailure(bot, job.data, "still");
  return regHas(REG_NAPHTHA);
}

async function regToStill(bot, job) {
  if (questMainModal() === REG_STILL_ROOT)
    return await regStill(bot, job);
  job.stage = "to_the_still";
  if (!isWithinTile(REG_STILL, 3)) {
    bot.status = `${REG_NAME}: walking to the Rimmington still`;
    await questTravel(bot, REG_STILL, 2, "the chemist's still in Rimmington"); // by ship, not over White Wolf Mountain
    return false;
  }
  job.journalBlockedUntil = Date.now() + 180000; // a journal read would shut the still, and the tar with it
  await ardUseLoc(bot, job, { loc: { ids: [4026] }, stand: REG_STILL, radius: 3, itemId: REG_TAR, label: "fractionalizing still", waitMs: 6000, done: () => questMainModal() === REG_STILL_ROOT });
  return questMainModal() === REG_STILL_ROOT && await regStill(bot, job);
}

const REG_CHEM_KEEP = [...REG_QUEST_ITEMS, REG_PESTLE, REG_POT, REG_COAL, 995];

async function regMainland(bot, job, stage) {
  if (!await regToEast(bot, job))
    return "in_progress";
  const banked = regBanked(bot, stage);
  if (banked.length > 0)
    return await regPack(bot, job, banked, 4, 0, "bomb parts", REG_CHEM_KEEP);
  if (regHas(REG_BOMB)) {
    job.stage = "fuse";
    await regUse(bot, job, REG_CLOTH, REG_BOMB, () => regHas(REG_FUSED), "the cloth fuse");
    return "in_progress";
  }
  if (regHas(REG_LIMESTONE)) {
    job.stage = "quicklime";
    if (Skills.effective("hitpoints") <= 12 && await sustainQuestHp(bot, 0.99)) // eight damage without gloves
      return "in_progress";
    await ardUseLoc(bot, job, { loc: { ids: [2781, 2785, 3994] }, stand: REG_FURNACE, radius: 3, itemId: REG_LIMESTONE, label: "furnace", waitMs: 8000, done: () => regHas(REG_QUICKLIME) });
    return "in_progress";
  }
  const grind = regHas(REG_QUICKLIME) ? [REG_QUICKLIME, REG_LIME_DUST, "grinding quicklime"] : regHas(REG_SULPHUR) ? [REG_SULPHUR, REG_SULPHUR_DUST, "grinding sulphur"] : null;
  if (grind) {
    const tools = [{ id: REG_PESTLE, qty: 1 }, ...(grind[0] === REG_QUICKLIME ? [{ id: REG_POT, qty: 1 }] : [])]; // the dust burns without a pot
    if (!regKitHeld(tools))
      return await regPack(bot, job, tools, 4, 0, "pestle", REG_CHEM_KEEP);
    job.stage = "grind";
    await regGrind(bot, job, grind[0], grind[1], grind[2]);
    return "in_progress";
  }
  if (regHas(REG_TAR) && questMainModal() !== REG_STILL_ROOT && invCountById(REG_COAL) < REG_COAL_MIN) {
    const ownedCoal = invCountById(REG_COAL) + (bot.cachedBankOnly.get(REG_COAL) ?? 0);
    const coalQty = Math.min(REG_COAL_TRIP, Math.max(REG_COAL_MIN, ownedCoal));
    return await regPack(bot, job, [{ id: REG_COAL, qty: coalQty }, { id: 995, qty: 60 }], 4, 0, "coal", REG_CHEM_KEEP);
  }
  if (regHas(REG_TAR)) {
    await regToStill(bot, job);
    return "in_progress";
  }
  const barrel = [REG_NAPHTHA, REG_MIX_SULPHUR, REG_MIX_LIME].find(regHas);
  const dust = barrel === REG_MIX_SULPHUR ? REG_LIME_DUST : barrel === REG_MIX_LIME ? REG_SULPHUR_DUST : [REG_LIME_DUST, REG_SULPHUR_DUST].find(regHas);
  if (barrel && dust && regHas(dust)) {
    job.stage = "mix";
    await regUse(bot, job, dust, barrel, () => !regHas(dust), "mixing the naphtha");
    return "in_progress";
  }
  questNoteFailure(bot, job.data, "bomb chain");
  job.data.chainLost = true; // something went missing on the way: the forest again
  await Execution.delayTicks(3);
  return "in_progress";
}

// ---- Dispatch ----
async function regInForest(bot, job, stage) {
  const letter = regHas(REG_LETTER);
  if (stage === REG_SENT_IN)
    await regScouts(bot, job, stage);
  else if (stage === 3 || stage === 10 || stage === REG_TYRAS_DEAD || (stage === 5 && !regHas(REG_PENDANT) && !ardWorn(REG_PENDANT)) || (stage >= REG_GATE_SOUTH && !letter))
    await regIorwerth(bot, job, stage);
  else if (stage === 4 || stage === 5 || stage === 7)
    await regTracker(bot, job, stage);
  else if (stage === 6)
    await regTracks(bot, job, stage);
  else if (stage === REG_FORESTS)
    await regSoldier(bot, job, stage);
  else if (stage === 9) {
    if (await regForest(bot, job, stage, REG_AT.inCamp.tile, REG_AT.inCamp.pocket, 0))
      regSaw(job, 10); // stepping into the camp is what counts
  } else if (stage === REG_BOMB_STAGE) {
    if (regHas(REG_FUSED))
      await regCatapult(bot, job, stage);
    else if (!await regGather(bot, job, stage))
      await regGoOut(bot, job, stage); // the rest is done on the mainland
  } else {
    await regGoOut(bot, job, stage);
  }
  return "in_progress";
}

// Out of the forest and the pass, which way do we head?
function regWantsOut(bot, job, stage) {
  if (stage <= REG_MESSAGE_GIVEN || (stage >= REG_GATE_SOUTH && regHas(REG_LETTER)))
    return true;
  if (stage !== REG_BOMB_STAGE)
    return false;
  const c = regChain();
  return !c.fused && !regForestOwes(c);
}

async function regOnMainland(bot, job, stage) {
  if (stage === 0)
    return await regMessenger(bot, job);
  if (stage === REG_MESSAGE_GIVEN) {
    const res = await regLathas(bot, job);
    if (res && ardSaid(res, /kill my brother tyras/i))
      regSaw(job, REG_SENT_IN);
    return "in_progress";
  }
  if (stage >= REG_GATE_SOUTH && regHas(REG_LETTER)) {
    if (stage === REG_GATE_SOUTH)
      await regArianwyn(bot, job);
    else {
      if (invCountById(995) === 0 && invFree() < 1) {
        if (bot.heldFood()) {
          await interactAny(bot.heldFood(), ["Eat"]);
          await Execution.delayTicks(2);
          return "in_progress";
        }
        return await regPack(bot, job, [{ id: REG_LETTER, qty: 1 }], 0, 0, "reward", [REG_LETTER]);
      }
      await regLathas(bot, job);
    }
    return "in_progress";
  }
  const banked = regBanked(bot, stage);
  if (stage >= REG_GATE_SOUTH && banked.some((r) => r.id === REG_LETTER))
    return await regPack(bot, job, banked, 4, 0, "letter", REG_KEEP);
  const owned = regChain((id) => regOwns(bot, id));
  if (stage === REG_BOMB_STAGE && !owned.fused && !regForestOwes(owned) && !job.data.chainLost)
    return await regMainland(bot, job, stage);
  // Into the forest: through the pass, or through Arandar once the guards let us
  job.data.chainLost = false;
  const kit = [
    ...(stage >= REG_GATE_SOUTH ? [] : regPassKit()),
    ...(stage <= REG_BOMB_STAGE && !owned.fused ? regForestKit(owned) : []),
    ...banked
  ];
  if (!regKitHeld(kit) || bot.foodInPack() < REG_MIN_FOOD)
    return await regPack(bot, job, kit, REG_FOOD, REG_MIN_FOOD, "the way in", REG_WAY_KEEP);
  await regGoIn(bot, job, stage);
  return "in_progress";
}

const REG_ANSWERS = [/^i'll take my chances/i];
const regInside = (t) => !!t && ["tir", "voyroom", "voytemple", "pit", "scene", "pass"].includes(regZone(t));

export const REGICIDE_QUEST = {
  aioId: "regicide",
  name: REG_NAME,
  side: "west",
  isCommitted: (t) => regInside(t), // no bank in the pass or the forest, and no plain walk out of either

  async step(bot, job) {
    const status = bot.liveQuestStatusByAioId("regicide");
    if (isQuestComplete(status))
      return "complete";
    const zone = regZone();
    if (zone === null || zone === "scene") { // on a ledge of the pass, or watching the tent burn
      await Execution.delayTicks(3);
      return "in_progress";
    }
    const modal = questMainModal();
    if (modal === REG_STILL_ROOT) {
      await regStill(bot, job);
      return "in_progress";
    }
    if (modal !== -1)
      questCloseWindow(bot); // the summons, Iorwerth's letter, the book
    if (ChatDialog.isOpen()) {
      await ardReadDialog(bot, job, REG_ANSWERS, { label: REG_NAME, gaps: 2 });
      return "in_progress";
    }
    if (await sustainQuestHp(bot, 0.6))
      return "in_progress";
    const stage = regStage(job, status);
    if (stage === null) {
      job.stage = "read_journal";
      job.journalDirty = true;
      await Execution.delayTicks(3);
      return "in_progress";
    }
    if (zone === "pit") {
      await regLeavePit(bot, job);
      return "in_progress";
    }
    if (zone !== "world" && upZone(localTile(), 4) !== "east" && await regArm(bot, job))
      return "in_progress";
    if (job.data.retreat) {
      if (zone !== "world") {
        job.stage = "retreat";
        await regGoOut(bot, job, stage);
        return "in_progress";
      }
      job.data.retreat = false;
      if (questNoteFailure(bot, job.data, "retreat") >= 4)
        return "abort_not_ready";
    }
    if (zone === "tir" && bot.foodInPack() === 0 && Skills.hpFraction() < 0.4 && !Game.inCombat()) {
      bot.log(`${REG_NAME}: no food left in the forest - leaving`);
      job.data.retreat = true;
      return "in_progress";
    }
    if (zone === "world")
      return await regOnMainland(bot, job, stage);
    if (zone === "tir")
      return await regInForest(bot, job, stage);
    if (regWantsOut(bot, job, stage))
      await regGoOut(bot, job, stage);
    else
      await regGoIn(bot, job, stage);
    return "in_progress";
  },

  async onFinish(bot) {
    if (questMainModal() === REG_STILL_ROOT && typeof reader?.varp === "function" && regStillView().total >= REG_STILL_DONE)
      regShutStill(bot); // the naphtha is handed over on closing
  }
};
