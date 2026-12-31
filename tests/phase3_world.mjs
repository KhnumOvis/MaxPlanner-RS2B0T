// In-process model of the 289 server for Phase 3: boats, Luthas, pickpocketing, the ten bars, death, banks.
// Scripts are generators copied line for line from the .rs2 files; every wait advances the clock tick by tick.
export const SRC = process.argv[2] + "/src/";
let clock = 1.7e12;
Date.now = () => clock;
let seed = 7;
Math.random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
class Tile { constructor(x, z, level = 0) { this.x = x; this.z = z; this.level = level; } static from(t) { return new Tile(t.x, t.z, t.level); } }
export const T = (x, z, l = 0) => new Tile(x, z, l);
export const W = {};
export let bot = null;
const cheb = (a, b) => (a.level ?? 0) !== (b.level ?? 0) ? Infinity : Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
const flat = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
export const now = () => clock;

export const NAMES = { 995: "Coins", 771: "Dramen branch", 772: "Dramen staff", 1333: "Rune scimitar", 558: "Mind rune", 554: "Fire rune", 556: "Air rune", 563: "Law rune", 455: "Barcrawl card", 1963: "Banana", 379: "Lobster", 1712: "Amulet of glory(4)", 1710: "Amulet of glory(3)", 1708: "Amulet of glory(2)", 1706: "Amulet of glory(1)", 1704: "Amulet of glory", 2552: "Ring of dueling(8)", 2554: "Ring of dueling(7)", 1511: "Logs", 526: "Bones", 1265: "Bronze pickaxe", 1351: "Bronze axe", 590: "Tinderbox", 2347: "Hammer", 946: "Knife", 1755: "Chisel", 1331: "Adamant scimitar", 1123: "Adamant platebody", 556: "Air rune", 555: "Water rune", 563: "Law rune", 2309: "Bread" };
const COST = { 995: 1, 455: 10, 1963: 2, 379: 150, 1712: 17625, 1710: 17625, 2552: 1275, 1511: 4, 1331: 2560, 1123: 16640, 1265: 1, 1351: 16, 590: 1, 2347: 1, 946: 6, 1755: 1, 2309: 12 };
const STACK = new Set([995, 554, 555, 556, 558, 563]);
export const count = (id) => W.inv.filter((i) => i?.id === id).reduce((s, i) => s + i.count, 0);
const used = () => W.inv.length;
export function add(id, n = 1) {
  const e = STACK.has(id) && W.inv.find((i) => i.id === id);
  if (e) { e.count += n; return; }
  for (let k = 0; k < (STACK.has(id) ? 1 : n); k++) {
    if (used() >= 28) { W.lost.push(id); continue; } // falls to the ground
    W.inv.push({ id, count: STACK.has(id) ? n : 1 });
  }
}
export function del(id, n = 1) {
  while (n > 0) { const e = W.inv.find((i) => i.id === id); if (!e) return; const t = Math.min(n, e.count); e.count -= t; n -= t; if (e.count <= 0) W.inv.splice(W.inv.indexOf(e), 1); }
}
const mes = (t) => { W.mes.push(t); bot.hear(0, "", t); };

// ---- geography ----
const BANKS = { Draynor: T(3093, 3243), "Seers": T(2726, 3492), "Ardougne South": T(2654, 3283), "Ardougne North": T(2616, 3332), Catherby: T(2809, 3441), "Falador West": T(2946, 3368), "Falador East": T(3013, 3355), "Varrock West": T(3185, 3440), "Varrock East": T(3254, 3420), Edgeville: T(3094, 3494), Yanille: T(2612, 3093), "Al Kharid": T(3269, 3167) };
export const land = (t) => {
  if (t.level === 1 && W.ships.some((s) => flat(s, t) < 2)) return "deck";
  if ((t.x >= 2680 && t.x <= 2865 && t.z >= 2880 && t.z <= 3236) || (t.x > 2865 && t.x <= 2962 && t.z >= 2880 && t.z <= 3188)) return "karamja";
  if (t.x >= 2800 && t.x <= 2880 && t.z >= 3325 && t.z <= 3400) return "entrana";
  if (t.z >= 9720 && t.z <= 9790 && t.x >= 2810 && t.x <= 2880) return "dungeon";
  if (t.z >= 9472 && t.z <= 9607 && t.x >= 3136 && t.x <= 3263) return "zanaris";
  if (t.x >= 2800 && t.z >= 3538) return "east";
  return t.x < 2865 ? "west" : "east";
};
const locked = (t) => t.level === 0 && t.x >= 2611 && t.x <= 2616 && t.z >= 3315 && t.z <= 3320; // Ardougne house behind a pick-lock door
const inRoom = (t) => W.walls.find((r) => t.x >= r[0] && t.x <= r[1] && t.z >= r[2] && t.z <= r[3]);
const reach = (t) => land(t) === land(W.me) && flat(t, W.me) < 60 && locked(t) === locked(W.me) && (W.ghostWalls || inRoom(t) === inRoom(W.me));

// ---- clock ----
let nextTick = 0;
export function advance(ms) {
  const end = clock + ms;
  while (nextTick <= end) { clock = nextTick; nextTick += 600; tick(); }
  clock = end;
}
function tick() {
  W.t++;
  if (W.t % 100 === 0 && W.hp < W.maxhp) W.hp++;
  if (W.script && W.delay > 0 && --W.delay === 0) step();
  W.onTick?.();
}
// ---- scripts ----
function start(gen) { W.page = null; W.main = null; W.script = gen; W.delay = 0; step(); }
function step(answer) {
  W.page = null;
  const g = W.script;
  const r = g.next(answer);
  if (W.script !== g) return;
  if (r.done) { W.script = null; return; }
  const v = r.value;
  if (typeof v === "number") W.delay = v; // p_delay(n) resumes after n + 1 ticks
  else W.page = v;
}
const busy = () => W.script && W.delay > 0;
const interrupt = () => { if (busy()) return false; W.script = null; W.page = null; W.main = null; return true; };
export const kill = () => { damage(999); };
function damage(n) {
  W.hp -= n;
  if (W.hp > 0) return;
  W.deaths++; W.script = null; W.page = null; W.delay = 0;
  const all = [...W.inv.map((i) => ({ i, from: "inv" })), ...W.worn.map((id) => ({ i: { id, count: 1 }, from: "worn" }))];
  const keep = [];
  for (let k = 0; k < 3; k++) {
    let best = null;
    for (const a of all) if (a.i.count > 0 && (!best || (COST[a.i.id] ?? 1) > (COST[best.i.id] ?? 1))) best = a;
    if (best) { keep.push(best.i.id); best.i.count--; }
  }
  W.inv = []; W.worn = []; keep.forEach((id) => add(id, 1));
  W.me = T(3222, 3218); W.hp = W.maxhp; W.bankOpen = false; W.stun = 0;
  mes("Oh dear you are dead!");
}
function* sail(to, delay) { yield delay + 1; W.me = to; W.sails.push(`${to.x},${to.z}`); yield { say: "The ship arrives." }; }
function* sailor(to) {
  yield { say: "Do you want to go on a trip?" }; yield { say: "The trip will cost you 30 coins." };
  const o = yield { opts: ["Yes please.", "No, thank you."] };
  yield { say: o };
  if (o !== "Yes please.") return;
  if (count(995) < 30) { yield { say: "Oh dear, I don't actually seem to have enough money." }; return; }
  del(995, 30); W.paid += 30; mes("You pay the 30 coins..."); yield* sail(to, 7);
}
function* customs(npc) {
  yield { say: "Can I help you?" };
  if ((yield { opts: ["Can I journey on this ship?", "Does Karamja have unusual customs then?"] }) !== "Can I journey on this ship?") return;
  yield { say: "Can I journey on this ship?" }; yield { say: "You need to be searched before you can board." };
  const o = yield { opts: ["Why?", "Search away, I have nothing to hide.", "You're not putting your hands on my things!"] };
  yield { say: o };
  if (!/^Search/.test(o)) return;
  yield { say: "Well you've got some odd stuff, but it's all legal." };
  const p = yield { opts: ["Ok.", "Oh, I'll not bother then."] };
  yield { say: p };
  if (p !== "Ok.") return;
  if (count(995) < 30) { yield { say: "Oh dear, I don't actually seem to have enough money." }; return; }
  del(995, 30); W.paid += 30;
  yield* npc.t.x < 2815 ? sail(T(2683, 3268, 1), 7) : sail(T(3032, 3217, 1), 7);
}
function* luthas() {
  const OFF = "Could you offer me employment on your plantation?", ANN = "That customs officer is annoying isn't she?", WHERE = "So where are these bananas going to be delivered to?";
  const fallback = function* (o) { yield { say: o }; yield { say: "..." }; };
  if (!W.employed) {
    yield { say: "Hello I'm Luthas, I run the banana plantation here." };
    const o = yield { opts: [OFF, ANN] };
    yield { say: o };
    if (o === OFF) { yield { say: "Yes, I can sort something out." }; yield { say: "If you could fill it up with bananas, I'll pay you 30 gold." }; W.employed = true; }
    return;
  }
  if (W.crate === 10) {
    yield { say: "I've filled a crate with bananas." }; yield { say: "Well done, here's your payment." };
    mes("Luthas hands you 30 coins."); add(995, 30); W.employed = false; W.crate = 0; W.bananaPay++;
    yield 4;
    const o = yield { opts: ["Will you pay me for another crate full?", "Thank you, I'll be on my way", WHERE, ANN] };
    yield { say: o };
    if (/another crate/.test(o)) { yield { say: "Yes certainly." }; yield { say: "If you go outside you should see the old crate has been loaded." }; W.employed = true; }
    return;
  }
  yield { say: "Have you completed your task yet?" };
  yield* fallback(yield { opts: ["What did I have to do again?", "No, the crate isn't full yet.", WHERE, ANN] });
}
// ---- Barcrawl ----
export const BITS = ["bluemoon", "blurberry", "deadman", "dragoninn", "flyinghorse", "forestersarms", "jollyboar", "karamjaspirits", "risingsun", "rustyanchor"];
const LINES = ["BlueMoon Inn", "Blurberry's Bar", "Dead Man's Chest", "Dragon Inn", "Flying Horse Inn", "Foresters Arms", "Jolly Boar Inn", "Karamja Spirits Bar", "Rising Sun Inn", "Rusty Anchor Inn"];
const allSigned = () => BITS.every((b) => W.signed.has(b));
const DEAL = "I'm doing Alfred Grimhand's Barcrawl.";
function* bar(bit, gp, pages, ticks, dmgPct, after, early = false) {
  yield { say: DEAL };
  for (let i = 0; i < pages; i++) yield { say: "drink talk" };
  if (count(995) < gp) { yield { say: "Sorry, I don't have enough coins." }; return; }
  if (early) W.signed.add(bit);
  del(995, gp); W.drinks.push(bit); mes("The bartender gives you a drink.");
  for (const d of ticks) yield d + 1;
  W.signed.add(bit); mes("The bartender signs your card.");
  if (after) yield 3;
  if (dmgPct) damage(Math.floor(W.maxhp * dmgPct / 100));
  if (after) yield { say: "Thanksh very mush..." };
}
function* risingSun() {
  const o = yield { opts: ["Hi, what ales are you serving?", DEAL] };
  if (o === DEAL) yield* bar("risingsun", 70, 2, [2, 2, 3, 3], 5); else W.wrongMenu++;
}
const BARS = {
  848: [2480, 3490, 1, "Blurberry", () => bar("blurberry", 10, 1, [2, 2], 5, true)],
  738: [2575, 3320, 0, "Bartender", () => bar("flyinghorse", 8, 1, [2, 3, 2], 25)],
  739: [2556, 3078, 0, "Bartender", () => bar("dragoninn", 12, 1, [2, 3, 2])],
  737: [2690, 3493, 0, "Bartender", () => bar("forestersarms", 18, 1, [2, 3, 2])],
  735: [2797, 3155, 0, "Bartender", () => bar("deadman", 15, 1, [2, 3, 2], 0, false, true)],
  568: [2925, 3143, 0, "Zambo", () => bar("karamjaspirits", 7, 1, [2, 2, 2], 0, true)],
  734: [3045, 3257, 0, "Bartender", () => bar("rustyanchor", 8, 3, [2, 2, 2], 0, false, true)],
  736: [2957, 3370, 0, "Barmaid", risingSun],
  733: [3226, 3399, 0, "Bartender", () => bar("bluemoon", 50, 2, [2, 2, 2], 3)],
  731: [3277, 3488, 0, "Bartender", () => bar("jollyboar", 10, 1, [2, 2, 2], 0, true)]
};
const BIT_OF = { 848: "blurberry", 738: "flyinghorse", 739: "dragoninn", 737: "forestersarms", 735: "deadman", 568: "karamjaspirits", 734: "rustyanchor", 736: "risingsun", 733: "bluemoon", 731: "jollyboar" };
function* guard() {
  if (W.crawl === 0) {
    yield { say: "Oi, whaddya want?" };
    let o = yield { opts: ["I want to come through this gate.", "I want some money."] };
    yield { say: o };
    if (!/gate/.test(o)) return;
    yield { say: "Barbarians only. Are you a barbarian?" };
    o = yield { opts: ["Hmm, yep you've got me there.", "Looks can be deceiving, I am in fact a barbarian."] };
    yield { say: o };
    if (!/in fact/.test(o)) return;
    yield { say: "If you're a barbarian you need to be able to drink like one." }; yield { say: "I have the perfect challenge for you..." };
    W.crawl = 1; W.signed.clear(); add(455); W.cards++;
    yield { say: "The guard hands you a Barcrawl card" }; yield { say: "Take that card to each of the bars named on it." }; yield { say: "They'll give you their strongest drink and sign your card." };
    return;
  }
  if (W.crawl === 2) { yield { say: "'Ello friend." }; return; }
  yield { say: "So, how's the Barcrawl coming along?" };
  if (!count(455) && !(W.bank[455] > 0)) {
    yield { say: "I've lost my barcrawl card..." }; yield { say: "What are you like? You're gonna have to start all over now." };
    W.signed.clear(); add(455); W.cards++; yield { say: "The guard hands you a Barcrawl card" };
  } else if (!count(455)) {
    yield { say: "Not too bad, my barcrawl card is in my bank now." }; yield { say: "You need to take it with you when you're going on a barcrawl." };
  } else if (allSigned()) {
    yield { say: "I tink I jusht 'bout done dem all... but I losht count..." };
    W.crawl = 2; del(455, count(455));
    yield { say: "You give the card to the barbarian" }; yield { say: "Yep that seems fine, you can come in now." };
  } else { W.guardMiss = (W.guardMiss ?? 0) + 1; yield { say: "I haven't finished it yet." }; yield { say: "Well come back when you have, you lightweight." }; }
}
function readCard() {
  if (allSigned()) { mes("You are too drunk to be able to read the barcrawl card"); return; }
  W.main = ["@blu@The Official Alfred Grimhand Barcrawl!", ...LINES.map((l, i) => W.signed.has(BITS[i]) ? `@gre@${l} - Completed!` : `@red@${l} - Not Completed...`)];
}
// ---- pickpocketing (pickpocket.rs2 / pickpocket.dbrow) ----
const PP = { Man: [1, 3, 1, 180, 240, 8], Woman: [1, 3, 1, 180, 240, 8], Farmer: [10, 9, 1, 150, 240, 14.5], "Warrior woman": [25, 18, 2, 100, 240, 26], "Al-Kharid warrior": [25, 18, 2, 100, 240, 26], Guard: [40, 30, 2, 50, 240, 46.8], "Knight of Ardougne": [55, 50, 3, 50, 240, 84.3] };
const LV = [0]; { let p = 0; for (let l = 1; l < 99; l++) { p += Math.floor(l + 300 * 2 ** (l / 7)); LV[l] = Math.floor(p / 4); } }
const lvl = (s) => { if (s === "hitpoints") return W.maxhp; const x = W.xp[s] ?? 0; let l = 1; while (l < 99 && x >= LV[l]) l++; return l; };
export const xpFor = (l) => LV[l - 1];
function* pickpocket(name) {
  const [level, gp, hurt, lo, hi, xp] = PP[name];
  if (lvl("thieving") < level) { yield { say: `You need level ${level} thieving.` }; return; }
  if (W.t < W.stun) return;
  W.tries++; mes("You attempt to pick the pocket."); yield 1;
  if (Math.random() * 256 >= lo + (hi - lo) * (lvl("thieving") - 1) / 98 + 1) {
    mes("You fail to pick the man's pocket."); yield 2; damage(hurt); if (W.hp === W.maxhp && W.me.x === 3222) return; mes("You've been stunned!"); W.stun = W.t + 8; return;
  }
  add(995, gp); W.xp.thieving = (W.xp.thieving ?? 0) + xp; W.stolen += gp; mes("You pick the man's pocket.");
}
// ---- Lost City: Entrana, its dungeon and the shed (monk_of_entrana.rs2, cave_monk.rs2, quest_zanaris.rs2, ladders.rs2) ----
const ARMS = /scimitar|platelegs|platebody|chainbody|\baxe\b|staff|sword|bow\b|helm|shield/i;
function* shipmonk() {
  yield { say: "Do you seek passage to holy Entrana?" };
  const o = yield { opts: ["No, not right now.", "Yes, okay, I'm ready to go."] };
  yield { say: o };
  if (!/^Yes/.test(o)) return;
  if ([...W.inv.map((i) => i.id), ...W.worn].some((id) => ARMS.test(NAMES[id] ?? ""))) { W.refused = (W.refused ?? 0) + 1; yield { say: "NO WEAPONS OR ARMOUR are permitted on holy Entrana AT ALL." }; return; }
  yield { say: "All is satisfactory. You may board the boat now." }; yield* sail(T(2834, 3331, 1), 13);
}
function* caveMonk() {
  yield { say: "Be careful going in there!" };
  if (!/^Well/.test(yield { opts: ["I don't think I'm strong enough to enter then.", "Well that is a risk I will have to take."] })) return;
  W.me = T(2822, 9774); W.dives = (W.dives ?? 0) + 1;
}
const lcNpcs = () => !W.lostCity ? [] : [
  { name: "Monk of Entrana", id: 657, t: T(3048, 3235), ops: ["Talk-to"], on: () => start(shipmonk()) },
  { name: "Cave monk", id: 656, t: T(2821, 3374), ops: ["Talk-to"], on: () => start(caveMonk()) },
  ...(W.t < (W.zombieBack ?? 0) ? [] : [{ name: "Zombie", id: 76, t: T(2845, 9761), ops: ["Attack"] }])
];
const lcLocs = () => !W.lostCity ? [] : [
  { name: "Dramen tree", id: 1292, t: T(2860, 9734), ops: ["Chop down"], on: () => { if (count(1351) < 1) return mes("You need an axe."); add(771); mes("You cut a branch from the Dramen tree."); } },
  { name: "Magic door", id: 2407, t: T(2874, 9750), ops: ["Open"], on: () => { W.wild = true; W.me = T(3250, 3772); } },
  { name: "Door", id: 2406, t: T(3201, 3169), ops: ["Open"], on: () => start((function* () { if (W.worn.includes(772)) { yield 2; W.me = T(3220, 9592); } })()) },
  { name: "Ladder", id: 1755, t: T(3222, 9588), ops: ["Climb-up"], on: () => { W.me = T(3201, 3169); } }
];
const lcDrops = () => (W.axes ?? []).map((t) => ({ name: "Bronze axe", id: 1351, t, ops: ["Take"], on: () => { W.axes = []; add(1351); } }));
async function castOn(spell, n) {
  const cost = { 558: 1, 556: 2, 554: 3 };
  if (spell !== "Fire Strike" || Object.entries(cost).some(([id, q]) => count(+id) < q)) return false;
  Object.entries(cost).forEach(([id, q]) => del(+id, q)); W.casts = (W.casts ?? 0) + 1;
  if (W.zombieBite) damage(W.zombieBite);
  if (W.me.z > 9000 && (W.zombieHp = (W.zombieHp ?? 30) - 3) <= 0) { W.zombieHp = 30; W.zombieBack = W.t + 40; if (++W.zombieKills % 2 === 0) W.axes = [n.t]; }
  return true;
}
// ---- entities ----
const NPC = [
  ["Captain Barnaby", 381, 2679, 3275, () => sailor(T(2775, 3234, 1))], ["Captain Tobias", 376, 3028, 3216, () => sailor(T(2956, 3143, 1))], ["Seaman Lorris", 377, 3028, 3221, () => sailor(T(2956, 3143, 1))],
  ["Luthas", 379, 2939, 3154, luthas], ["Barbarian guard", 384, 2544, 3567, guard], ["Barbarian guard", 384, 2544, 3571, guard]
];
const CROWD = [["Man", 3207, 3227], ["Man", 3216, 3219], ["Man", 3221, 3219], ["Man", 3235, 3219], ["Man", 3092, 3510], ["Man", 3097, 3508], ["Man", 3011, 3236], ["Man", 3017, 3238], ["Man", 2690, 3489], ["Man", 2691, 3496], ["Man", 2694, 3497], ["Man", 2614, 3318], ["Woman", 2612, 3316], ["Man", 2621, 3293], ["Woman", 2647, 3357], ["Man", 2803, 3431], ["Farmer", 3227, 3290], ["Farmer", 3233, 3308], ["Farmer", 2645, 3367], ["Farmer", 2646, 3364],
  ["Al-Kharid warrior", 3292, 3169], ["Al-Kharid warrior", 3295, 3168], ["Warrior woman", 2629, 3295], ["Warrior woman", 2632, 3299], ["Guard", 3271, 3428], ["Guard", 3275, 3422], ["Guard", 3211, 3463], ["Guard", 2965, 3384], ["Guard", 2659, 3309], ["Guard", 2663, 3301], ["Knight of Ardougne", 2653, 3300]];
const npcs = () => [
  ...lcNpcs(),
  ...NPC.map(([name, id, x, z, s]) => ({ name, id, t: T(x, z), ops: ["Talk-to"], on: () => start(s()) })),
  ...[[2772, 3225], [2773, 3229], [2953, 3147], [2955, 3146]].map(([x, z]) => { const o = { name: "Customs officer", id: 380, t: T(x, z), ops: ["Talk-to"] }; o.on = () => start(customs(o)); return o; }),
  ...Object.entries(BARS).map(([id, [x, z, l, name, s]]) => ({ name, id: +id, t: T(x, z, l), ops: ["Talk-to"], use: (item) => { if (item === 455 && !W.signed.has(BIT_OF[id])) start(s()); } })),
  ...(W.noTargets ? [] : CROWD).map(([name, x, z], i) => ({ name, id: 1000 + i, t: T(x, z), ops: ["Talk-to", "Attack", "Pickpocket"], on: (op) => op === "Pickpocket" && start(pickpocket(name)) }))
];
const TREES = [[2912, 3160], [2916, 3164], [2922, 3160], [2926, 3164], [2912, 3172], [2925, 3172]];
const locs = () => [
  ...lcLocs(),
  ...W.ships.map((t) => ({ name: "Gangplank", id: 2082, t, ops: ["Cross"], on: () => { W.me = T(t.x, t.z, 0); if (t.x === 3032) W.me = T(3029, 3217); if (t.x === 2683) W.me = T(2683, 3271); if (t.x === 2775) W.me = T(2772, 3234); if (t.x === 2956) W.me = T(2956, 3146); } })),
  { name: "Crate", id: 2072, t: T(2943, 3151), ops: ["Search"], on: () => mes(W.crate === 0 ? "The crate is completely empty." : W.crate === 10 ? "The crate is full of bananas." : `The crate has ${W.crate} banana${W.crate > 1 ? "s" : ""} inside.`), use: (id) => { if (id !== 1963) return; if (!W.employed) return mes("Why would I want to do that?"); if (W.crate === 10) return mes("The crate is already full."); del(1963); W.crate++; start((function* () { yield { say: "You pack a banana into the crate." }; })()); } },
  ...TREES.map(([x, z], i) => ({ name: "Banana Tree", id: 2078 - W.trees[i], t: T(x, z), ops: ["Search"], on: () => { if (W.trees[i] === 0) return mes("There are no bananas left on the tree."); if (used() >= 28) return mes("You don't have enough room in your inventory."); W.trees[i]--; W.treeAt[i] = W.t; add(1963); mes("You pick a banana."); } }))
];
const wrap = (o) => ({ id: o.id, name: o.name, tile: () => o.t, actions: () => o.ops, valid: () => true, inCombat: false, targetsMe: () => false, targetsAnotherPlayer: () => false, t: o.t, ops: o.ops, index: 1,
  interact: async (op) => { const real = o.ops.find((a) => a.toLowerCase() === op.toLowerCase()); if (!real) return false; if (!interrupt()) return true; if (!go(o.t)) return true; o.on?.(real); return true; },
  _use: (id) => { if (!interrupt()) return; if (!go(o.t)) return; o.use ? o.use(id) : mes("Nothing interesting happens."); } });
function go(t) {
  if (!reach(t) || t.level !== W.me.level) { mes("I can't reach that!"); W.unreach++; return false; }
  const d = cheb(W.me, t); if (d > 1) { W.me = T(t.x, t.z + (land(T(t.x, t.z + 1)) === land(t) && !locked(T(t.x, t.z + 1)) === !locked(t) ? 1 : 0), t.level); advance(d * 300); }
  return true;
}
function query(list) {
  let r = list().map(wrap);
  const q = { name: (...n) => { r = r.filter((e) => n.some((x) => x.toLowerCase() === e.name.toLowerCase())); return q; }, action: (a) => { r = r.filter((e) => e.ops.some((o) => o.toLowerCase() === a.toLowerCase())); return q; }, within: (d) => { r = r.filter((e) => cheb(W.me, e.t) <= d); return q; }, withinOf: (o, d) => { r = r.filter((e) => cheb(o, e.t) <= d && cheb(W.me, e.t) <= 60); return q; }, where: (f) => { r = r.filter((e) => cheb(W.me, e.t) <= 60 && f(e)); return q; }, results: () => r, nearest: () => r.sort((a, b) => cheb(W.me, a.t) - cheb(W.me, b.t))[0] ?? null };
  return q;
}
const item = (i, slot) => ({ id: i.id, count: i.count, slot, name: NAMES[i.id] ?? `Item${i.id}`, noted: false,
  actions: () => [379, 1963, 2309].includes(i.id) ? ["Eat", "Drop"] : i.id === 455 ? ["Read", "Drop"] : [1712, 1710, 1708, 1706, 2552, 2554].includes(i.id) ? ["Rub", "Wear", "Drop"] : [1331, 1123].includes(i.id) ? ["Wield", "Drop"] : ["Drop"],
  interact: async (op) => {
    if (W.bankOpen || !interrupt()) return false;
    if (op === "Eat") { del(i.id); W.eaten++; W.hp = Math.min(W.maxhp, W.hp + (i.id === 379 ? 12 : 2)); advance(1200); return true; }
    if (op === "Drop") { W.inv.splice(W.inv.findIndex((x) => x.id === i.id), 1); W.dropped.push(NAMES[i.id] ?? i.id); return true; }
    if (op === "Read") { readCard(); return true; }
    if (op === "Rub") {
      const ids = i.id >= 2552 ? null : [1704, 1706, 1708, 1710, 1712];
      const spots = ids ? { Edgeville: T(3087, 3496), Karamja: T(2918, 3176), "Draynor Village": T(3105, 3251), "Al Kharid": T(3293, 3163), Nowhere: null } : { "Al Kharid Duel Arena.": T(3315, 3235), "Castle Wars Arena.": T(2440, 3090), Nowhere: null };
      start((function* () { const o = yield { opts: Object.keys(spots) }; if (!spots[o]) return; const e = W.inv.find((x) => x.id === i.id); if (e) e.id = ids ? ids[ids.indexOf(i.id) - 1] : i.id + 2; W.teles.push(o); yield 3; W.me = spots[o]; })());
      return true;
    }
    return false;
  },
  useOn: async (t) => { if (W.bankOpen) return false; if (i.id === 946 && t.id === 771) { del(771); add(772); advance(600); return true; } t._use?.(i.id); return true; } });
let BANKS_2004_LIST = [];
const nearBank = () => [...Object.values(BANKS), ...BANKS_2004_LIST.map((b) => b.tile)].some((b) => cheb(W.me, b) <= 8);
const Execution = { noteProgress() {}, delayTicks: async (n) => advance(600 * n), delayUntil: async (f, ms) => { const end = clock + ms; for (;;) { if (f()) return true; if (clock >= end) return false; advance(Math.min(600, end - clock)); } } };
const ChatDialog = { isOpen: () => !!W.page, canContinue: () => !!W.page?.say, continue: async () => { if (W.page?.say) step(); return true; }, options: () => W.page?.opts ?? [], texts: () => W.page?.say ? [W.page.say] : [], isMainMakePanel: () => false, chooseOption: async (o) => { W.picked.push(o); step(o); return true; } };
const Bank = { isOpen: () => W.bankOpen, waitReady: async () => W.bankOpen, close: async () => { W.bankOpen = false; }, items: () => Object.entries(W.bank).filter(([, n]) => n > 0).map(([id, n]) => ({ id: +id, count: n, name: NAMES[id] ?? `Item${id}`, ops: [] })),
  depositAllMatching: async (f) => { for (const i of [...W.inv]) if (f(item(i))) { W.bank[i.id] = (W.bank[i.id] ?? 0) + i.count; W.inv.splice(W.inv.indexOf(i), 1); } advance(600); },
  withdrawXById: async (id, n) => take(id, n), withdrawX: async (name, n) => take(+Object.keys(NAMES).find((k) => NAMES[k] === name), n), withdraw: async (name) => take(+Object.keys(NAMES).find((k) => NAMES[k] === name), 1e9), withdrawById: async (id, op) => take(id, /all/i.test(op) ? 1e9 : parseInt(op.replace(/\D/g, "")) || 1) };
function take(id, n) { n = Math.min(n, W.bank[id] ?? 0, STACK.has(id) ? 1e9 : 28 - used()); if (n > 0 && (STACK.has(id) ? count(id) || used() < 28 : true)) { add(id, n); W.bank[id] -= n; } advance(600); return true; }
const settings = () => ({ bool: (k, d) => W.settings[k] ?? d, num: (k, d) => W.settings[k] ?? d, str: (k, d) => W.settings[k] ?? d });
const abi = new Proxy({ apiVersion: 1, Tile, Execution, ChatDialog, Bank, depositAllExcept: (k) => (i) => !k.some((x) => x.toLowerCase() === i.name.toLowerCase()), withdrawOp: () => null, BANK_LOCATIONS: [], bankUnlocked: () => true, nearestUsableBank: () => null, nearestBank: () => null, NAV_WITH_TELES: {},
  Banking: { open: async () => { if (!interrupt() || !nearBank()) { advance(3000); return false; } W.bankOpen = true; advance(1200); return true; } },
  Game: { tile: () => W.me, inCombat: () => false, autoRetaliateOn: () => true, ingame: () => true, tick: () => W.t, myName: () => "tester", teleport: async (nm) => W.spells?.(nm) ?? false, castOnNpc: castOn, setAutoRetaliate() {}, openSideTab: async () => {} }, Shop: { isOpen: () => false, open: async () => false, close: async () => {} }, Trade: { active: () => false, myOffer: () => [], theirOffer: () => [] },
  Quests: { all: () => [], status: () => "unknown" }, Prayer: { active: () => [], isActive: () => false, set: async () => true, points: () => 1 },
  reader: { modals: () => ({ main: W.main ? 5 : -1, chat: W.page ? 6 : -1 }), mainModalTexts: () => W.main ?? [] },
  Skills: { hpFraction: () => W.hp / W.maxhp, effective: (s) => s === "hitpoints" ? W.hp : lvl(s), level: lvl, xp: (s) => W.xp[s] ?? 0 },
  Inventory: { items: () => W.inv.map(item), first: (n) => W.inv.map(item).find((i) => i.name.toLowerCase() === n.toLowerCase()) ?? null, contains: (n) => W.inv.some((i) => NAMES[i.id] === n), countById: count, free: () => 28 - used(), used, isFull: () => used() >= 28 },
  Equipment: { items: () => W.worn.map((id) => ({ id, name: NAMES[id], actions: () => [] })), contains: (n) => W.worn.some((id) => NAMES[id] === n), equip: async (n) => { const id = W.lostCity && W.inv.map((i) => i.id).find((x) => NAMES[x] === n); if (!id) return false; del(id); W.worn.forEach((x) => add(x)); W.worn = [id]; advance(600); return true; }, unequip: async (n) => { const id = W.worn.find((x) => NAMES[x] === n); if (!id || used() >= 28) return false; W.worn = W.worn.filter((x) => x !== id); add(id); return true; } },
  Reachability: { canReach: (t) => reach(t), walkable: () => true, probeable: () => true },
  Traversal: { walkResilient: async (d, o) => walk(d, o), walkTo: async (d, o) => walk(d, o) },
  Npcs: { query: () => query(npcs) }, Players: { query: () => query(() => []) }, Locs: { query: () => query(locs) }, GroundItems: { query: () => query(lcDrops) },
  defineBot: (x) => x, events: { on() {} }, LoopingBot: class { constructor() { this.settings = settings(); } on() {} log(m) { W.logs.push(`${Math.round((clock - W.t0) / 60000)}m ${m}`); } }, ENT_NPC_IDS: [], WHIRLPOOL_IDS: [], GAS_ROCK_IDS: [], PICKAXES: [], AXES: [], isEntNpcId: () => false },
  { get: (t, k) => t[k] ?? (typeof k === "string" ? () => null : undefined), has: () => true });
function walk(d, o = {}) {
  if (!interrupt()) { advance(600); return false; }
  W.bankOpen = false;
  const a = land(W.me), b = land(d);
  const mountain = new Set([a, b]).size === 2 && [a, b].every((x) => x === "east" || x === "west");
  if ((a !== b && !(mountain && !o.avoidZones)) || locked(d) !== locked(W.me)) { W.badWalk.push(`${W.me.x},${W.me.z}->${d.x},${d.z}`); advance(6000); return false; }
  if (mountain) W.mountain++;
  const from = W.me, dist = flat(from, d); W.dist += dist;
  advance(dist * 400);
  if (W.me === from) W.me = T(d.x, d.z, d.level);
  return W.me.x === d.x && W.me.z === d.z;
}
globalThis.__rs2b0t = abi;
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };

const { MaxPlanner } = await import(SRC + "MaxPlanner.js");
({ BANKS_2004_LIST } = await import(SRC + "data/world.js"));
export function fresh(init = {}) {
  Object.keys(W).forEach((k) => delete W[k]);
  clock += 1e8; nextTick = clock; seed = init.seed ?? 7;
  Object.assign(W, { t: 0, t0: clock, me: T(2700, 3480), inv: [], bank: {}, worn: [], hp: 50, maxhp: 50, xp: {}, settings: { allowCrossWhiteWolf: false, enableMesh: false }, ships: [T(2683, 3268, 1), T(2775, 3234, 1), T(2956, 3143, 1), T(3032, 3217, 1)], walls: [], trees: [5, 5, 5, 5, 5, 5], treeAt: {}, crawl: 0, signed: new Set(), drinks: [], cards: 0, crate: 0, employed: false, bananaPay: 0, paid: 0, sails: [], teles: [], picked: [], mes: [], logs: [], lost: [], dropped: [], badWalk: [], eaten: 0, stun: 0, tries: 0, stolen: 0, deaths: 0, unreach: 0, mountain: 0, dist: 0, wrongMenu: 0, main: null, page: null, script: null, delay: 0, bankOpen: false }, init);
  const { inv = [] } = init; W.inv = []; inv.forEach(([id, n]) => add(id, n));
  W.onTick = () => { W.trees.forEach((n, i) => { if (n < 5 && W.t - (W.treeAt[i] ?? 0) > 500) W.trees[i] = 5; }); init.onTick?.(); };
  makeBot(); return bot;
}
export function makeBot({ audited = true } = {}) {
  bot = new MaxPlanner(); W.bots = (W.bots ?? 0) + 1;
  bot.saveState = () => {}; bot.writeMeshBankCache = () => {}; bot.hasUrgentQmInterrupt = () => false;
  bot.descendUpperFloorIfNeeded = async () => { if (W.me.level) W.me = T(W.me.x, W.me.z, 0); return true; };
  bot.crossGnomeStrongholdGateIfNeeded = async () => true;
  if (audited) { bot.hasAuditedBankOnce = true; bot.cachedBankOnly = new Map(Object.entries(W.bank).map(([k, v]) => [+k, v])); }
  for (const id of Object.keys(W.bank)) bot.idNames.set(+id, NAMES[id] ?? `Item${id}`); // the first audit reads them
  bot.syncLiveStockFromCache(); bot.syncWwmWalkBlock();
  return bot;
}
export { cheb, flat, BANKS };
