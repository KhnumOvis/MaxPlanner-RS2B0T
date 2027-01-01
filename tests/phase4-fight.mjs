// Fights through the real questSafespotFight(): server maps, chase rules and hit formulas, one call per bot step.
// Usage: bun phase4-fight.mjs PROJ
import * as M from "./phase4-world.mjs";
const PROJ = process.argv[2];
let clock = 1e12; Date.now = () => clock;
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const D = (a, b) => (a.level !== b.level ? Infinity : Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)));
const rnd = (n) => Math.floor(Math.random() * (Math.max(0, n) + 1));
// id: [name, magic attack, ranged attack, defence bonus (average), slot]
const GEAR = { 1115: ["Iron platebody", -30, -10, 18, "body"], 1067: ["Iron platelegs", -21, -7, 10, "legs"], 1153: ["Iron full helm", -6, -2, 6, "helm"], 1191: ["Iron kiteshield", -8, -2, 9, "shield"], 1323: ["Iron scimitar", 0, 0, 0, "weapon"], 853: ["Maple shortbow", 0, 8, 0, "weapon"], 884: ["Iron arrow", 0, 0, 0, "quiver"] };
const NAMES = { 379: "Lobster", 554: "Fire rune", 555: "Water rune", 556: "Air rune", 557: "Earth rune", 558: "Mind rune", 560: "Death rune", 562: "Chaos rune", 2944: "Golden key", 9001: "Mourner key", 9002: "Crest part" };
const SPELLS = { "Fire Strike": [13, 8, { 558: 1, 554: 3, 556: 2 }], "Water Strike": [5, 4, { 558: 1, 555: 1, 556: 1 }], "Wind Strike": [1, 2, { 558: 1, 556: 1 }], "Earth Strike": [9, 6, { 558: 1, 557: 2, 556: 1 }],
  "Fire Blast": [59, 16, { 560: 1, 554: 5, 556: 4 }], "Earth Blast": [53, 15, { 560: 1, 557: 4, 556: 3 }], "Water Blast": [47, 14, { 560: 1, 555: 3, 556: 3 }], "Wind Blast": [41, 13, { 560: 1, 556: 3 }] };
const W = {};
const inv = (id) => W.inv.find((i) => i.id === id); const count = (id) => W.inv.filter((i) => i.id === id).reduce((s, i) => s + i.n, 0);
const stack = (id) => (id >= 554 && id <= 565) || id === 884;
const add = (id, n = 1) => { if (stack(id) && inv(id)) inv(id).n += n; else if (stack(id)) W.inv.push({ id, n }); else for (let i = 0; i < n && W.inv.length < 28; i++) W.inv.push({ id, n: 1 }); };
const del = (id, n = 1) => { while (n-- > 0) { const e = inv(id); if (!e) return; if (--e.n <= 0) W.inv.splice(W.inv.indexOf(e), 1); } };
const worn = (slot) => W.worn.find((id) => GEAR[id][4] === slot); const bonus = (k) => W.worn.reduce((s, id) => s + GEAR[id][k], 0);
const lv = (s) => W.lv[s] ?? 1;
const eff = (l, b) => (l + 9) * (64 + b); const wins = (a, d) => rnd(a) > rnd(d);
function hurtNpc(n, dmg) { n.aggro = M.inRange(n.spawn, n.t.max, W.me); n.act = Math.max(n.act, W.tick + 2); W.dealt += Math.min(dmg, n.hp); n.hp -= dmg; if (n.hp <= 0 && !n.dead) { n.hp = 0; n.dead = W.tick; } }
function playerTurn() {
  const a = W.act; let steps = 2;
  const go = (to) => { const r = M.route(W.me, to); if (!r || !r.length) return false; for (const p of r.slice(0, steps)) W.me = new Tile(p.x, p.z, W.me.level); return true; };
  if (!a) return; if (a.walk) { if (!go(a.walk) || D(W.me, a.walk) === 0) W.act = null; return; }
  const n = a.npc; if (n.dead || !W.npcs.includes(n)) { W.act = null; return; }
  const ap = a.spell ? 10 : worn("weapon") === 853 ? 7 : 0, L = W.me.level;
  const can = () => (ap ? M.gap(W.me, n, n.t.size) <= ap && M.gap(W.me, n, n.t.size) > 0 && M.sees(W.me, n, n.t.size, L) : M.reaches(n, n.t.size, W.me, L));
  if (!can()) { const f = M.unpack; const w = [...M.rf.findPath(L, W.me.x, W.me.z, n.x, n.z, 1, n.t.size, n.t.size, 0, -2, true, 0, 25, 0)].map(f); if (!w.length) { W.act = null; return; } for (let q = 0; q < steps && w.length && !can(); q++) { const p = w[0]; W.me = new Tile(W.me.x + Math.sign(p.x - W.me.x), W.me.z + Math.sign(p.z - W.me.z), L); if (W.me.x === p.x && W.me.z === p.z) w.shift(); } if (!can()) return; }
  const other = W.npcs.find((o) => o !== n && o.hitAt > W.tick - 8); if (other) { W.busy++; W.act = null; return; } // I'm already under attack
  if (W.tick < W.next) return;
  if (a.spell) {
    const [, max, runes] = SPELLS[a.spell]; W.act = null; if (Object.entries(runes).some(([id, q]) => count(+id) < q)) return;
    for (const [id, q] of Object.entries(runes)) del(+id, q); W.next = W.tick + 5; W.shots++;
    const hit = wins(eff(lv("magic"), bonus(1)), eff(n.t.magic, +(n.t.params.magicdefence ?? 0))); hurtNpc(n, hit ? rnd(max) : 0); if (hit) W.hits++; W.onCast?.(a.spell, hit);
  } else if (ap) {
    if (!worn("quiver")) return; W.next = W.tick + 3; W.shots++; if (--W.arrows <= 0) W.worn = W.worn.filter((i) => i !== 884); if (Math.random() < 0.8) W.ground.push({ id: 884, n: 1, x: n.x, z: n.z });
    const hit = wins((lv("ranged") + 8) * (64 + bonus(2)), eff(n.t.defence, +(n.t.params.rangedefence ?? 0))); hurtNpc(n, hit ? rnd(Math.floor(((lv("ranged") + 8) * 74 + 320) / 640)) : 0); if (hit) W.hits++;
  } else {
    W.next = W.tick + 4; const w = worn("weapon"); hurtNpc(n, wins((lv("attack") + 9) * (64 + (w ? 10 : 0)), eff(n.t.defence, +(n.t.params.slashdefence ?? 0))) ? rnd(Math.floor(((lv("strength") + 11) * (64 + (w ? 9 : 0)) + 320) / 640)) : 0); W.melee++;
  }
}
function tick() {
  W.tick++; clock += 600; if (W.tick % 100 === 0) W.hp = Math.min(lv("hitpoints"), W.hp + 1);
  for (const n of W.npcs) {
    if (n.dead) { if (n.dead + 4 === W.tick) W.onDeath?.(n); continue; }
    if (W.tick % (+n.t.params.regen || 100) === 0) n.hp = Math.min(n.t.hp, n.hp + 1);
    if (n.aggro && !M.inRange(n.spawn, n.t.max, W.me)) n.aggro = false;
    if (!n.aggro) { const g = M.gap(W.me, n, n.t.size); if (n.t.hunt && g <= n.t.hunt && M.sees(W.me, n, n.t.size, W.me.level)) n.aggro = true; else { if (Math.random() < 0.125 && n.t.wander) n.dest = { x: n.spawn.x + rnd(2 * n.t.wander) - n.t.wander, z: n.spawn.z + rnd(2 * n.t.wander) - n.t.wander }; const d = n.dest; if (d) for (const [dx, dz] of [[Math.sign(d.x - n.x), Math.sign(d.z - n.z)], [Math.sign(d.x - n.x), 0], [0, Math.sign(d.z - n.z)]]) if ((dx || dz) && !(n.t.size > 1 && dx && dz) && M.rf.canTravel(W.me.level, n.x, n.z, dx, dz, n.t.size, 0, 0)) { n.x += dx; n.z += dz; break; } } continue; }
    if (M.chaseStep(n, n.t.size, W.me, W.me.level) && W.tick >= n.act && !W.npcs.some((o) => o !== n && !o.dead && o.hitAt > W.tick - 8)) {
      n.act = W.tick + +(n.t.params.attackrate ?? 4); n.hitAt = W.tick; W.taken++;
      if (wins(eff(n.t.attack, +(n.t.params.attackbonus ?? 0)), (lv("defence") + 8) * (64 + bonus(3)))) W.hp -= rnd(Math.floor((eff(n.t.strength, +(n.t.params.strengthbonus ?? 0)) + 320) / 640));
      if (W.retaliate && !W.act) W.act = { npc: n };
    }
  }
  playerTurn(); if (W.hp <= 0) throw Object.assign(Error("DEAD"), { name: "ScriptAborted" });
}
const wrapNpc = (n) => ({ id: n.t.id, name: n.t.name, index: n.index, size: n.t.size, level: n.t.level, health: n.dead ? 0 : n.hp, snap: { totalHealth: n.t.hp }, inCombat: n.aggro, targetsMe: () => n.aggro && !n.dead, targetsAnotherPlayer: () => false, actions: () => ["Attack"], valid: () => W.npcs.includes(n),
  networkTile: () => new Tile(n.x + (n.t.size >> 1), n.z + (n.t.size >> 1), W.me.level), tile: () => new Tile(n.x + (n.t.size >> 1), n.z + (n.t.size >> 1), W.me.level), interact: async (op) => { if (op !== "Attack") return false; W.act = { npc: n }; return true; }, raw: n });
const wrapObj = (g) => ({ id: g.id, name: NAMES[g.id] ?? GEAR[g.id]?.[0], tile: () => new Tile(g.x, g.z, W.me.level), interact: async (op) => { if (op !== "Take") return false; await walk(new Tile(g.x, g.z, W.me.level), 0, 6000); if (W.me.x === g.x && W.me.z === g.z && W.ground.includes(g)) { for (const o of W.ground.filter((o) => o.id === g.id && o.x === g.x && o.z === g.z)) { add(o.id, o.n); W.ground.splice(W.ground.indexOf(o), 1); if (!stack(g.id)) break; } } return true; } });
const wrapItem = (i) => ({ id: i.id, name: NAMES[i.id] ?? GEAR[i.id]?.[0], count: i.n, actions: () => [], interact: async (op) => { if (op === "Eat" && i.id === 379) { del(379); W.hp = Math.min(lv("hitpoints"), W.hp + 12); W.next = Math.max(W.next, W.tick + 3); W.ate++; return true; } if (GEAR[i.id] && op === (["weapon", "quiver"].includes(GEAR[i.id][4]) ? "Wield" : "Wear")) { const slot = GEAR[i.id][4], out = W.worn.filter((x) => GEAR[x][4] === slot || (i.id === 853 && GEAR[x][4] === "shield") || (slot === "shield" && x === 853)); if (i.id === 884) { W.arrows = (W.worn.includes(884) ? W.arrows : 0) + i.n; W.inv.splice(W.inv.indexOf(i), 1); if (!W.worn.includes(884)) W.worn.push(884); return true; } if (W.inv.length - 1 + out.length > 28) return false; W.inv.splice(W.inv.indexOf(i), 1); W.worn = W.worn.filter((x) => !out.includes(x)); out.forEach((x) => add(x)); W.worn.push(i.id); return true; } return false; } });
function query(all) { let r = all(); const at = (e) => e.tile(); const q = { name: (...n) => { r = r.filter((e) => n.includes(e.name)); return q; }, where: (f) => { r = r.filter(f); return q; }, within: (d) => { r = r.filter((e) => D(W.me, at(e)) <= d); return q; }, withinOf: (o, d) => { r = r.filter((e) => D(o, at(e)) <= d); return q; }, action: () => q, results: () => r, nearest: () => r.sort((a, b) => D(W.me, at(a)) - D(W.me, at(b)))[0] ?? null }; return q; }
async function walk(to, radius, ms) { for (let t = 0; t < ms / 600 && D(W.me, to) > radius; t++) { let dest = to; if (radius) dest = M.flood(W.me).filter((p) => D({ ...p, level: to.level }, to) <= radius).sort((a, b) => D({ ...a, level: 0 }, { ...W.me, level: 0 }) - D({ ...b, level: 0 }, { ...W.me, level: 0 }))[0] ?? to; W.act = { walk: dest }; tick(); } if (W.act?.walk) W.act = null; return D(W.me, to) <= radius; }
const abi = { apiVersion: 1, Tile, defineBot: (x) => x, LoopingBot: class {}, events: { on: () => () => {} }, NAV_WITH_TELES: {}, ENT_NPC_IDS: [], WHIRLPOOL_IDS: [], GAS_ROCK_IDS: [], BANK_LOCATIONS: [], PICKAXES: [], AXES: [],
  Execution: { delayTicks: async (n) => { for (let i = 0; i < n; i++) tick(); }, delayUntil: async (f, ms) => { for (let i = 0; i < ms / 600; i++) { if (f()) return true; tick(); } return !!f(); }, noteProgress() {} },
  ChatDialog: { isOpen: () => false, canContinue: () => false, options: () => [], texts: () => [] }, Bank: { isOpen: () => false, items: () => [] }, Shop: { isOpen: () => false },
  Prayer: { available: () => false, active: () => false, set: async () => {} }, Special: { wielded: () => null },
  Game: { tile: () => W.me, inCombat: () => W.npcs.some((n) => !n.dead && n.hitAt > W.tick - 8) || W.act?.npc && !W.act.spell && W.tick < W.next, autoRetaliateOn: () => W.retaliate, setAutoRetaliate: (v) => (W.retaliate = v, true), combatMode: () => W.mode, setCombatMode: (m) => (W.mode = m, true), castOnNpc: async (s, n) => { W.act = { npc: n.raw, spell: s }; return true; } },
  Skills: { level: lv, effective: lv, xp: () => 0, hpFraction: () => W.hp / lv("hitpoints") },
  Inventory: { items: () => W.inv.map(wrapItem), first: () => null, countById: count, free: () => 28 - W.inv.length, used: () => W.inv.length, isFull: () => W.inv.length >= 28 },
  Equipment: { items: () => W.worn.map((id) => ({ id, name: GEAR[id][0] })), contains: (n) => W.worn.some((id) => GEAR[id][0] === n), equip: async () => false, unequip: async (n) => { const id = W.worn.find((x) => GEAR[x][0] === n); if (!id) return true; if (W.inv.length >= 28) return false; W.worn = W.worn.filter((x) => x !== id); add(id); tick(); return true; } },
  Reachability: { canReach: (t) => M.flood(W.me).some((p) => Math.max(Math.abs(p.x - t.x), Math.abs(p.z - t.z)) <= 1), lineOfSight: (a, b, s = 1) => M.rf.hasLineOfSight(a.level, a.x, a.z, b.x, b.z, 1, 1, s, s, 0), walkable: () => true, probeable: () => true },
  Traversal: { walkResilient: (d, o = {}) => walk(d, o.radius ?? 0, o.timeoutMs ?? 9000) },
  Npcs: { query: () => query(() => W.npcs.map(wrapNpc)) }, GroundItems: { query: () => query(() => W.ground.map(wrapObj)) }, Locs: { query: () => query(() => []) } };
globalThis.__rs2b0t = new Proxy(abi, { get: (t, k) => t[k] ?? (typeof k === "string" ? () => null : undefined), has: () => true });
const { questSafespotFight } = await import(`${PROJ}/src/quests/safespot.js`);
const IRON = [1115, 1067, 1153, 1191, 1323];
const lvls = (combat, more = {}) => ({ attack: combat, strength: combat, defence: combat, hitpoints: Math.max(10, combat), prayer: 1, magic: 1, ranged: 1, ...more });
const strikes = (n) => [[558, n], [554, 3 * n], [556, 2 * n]];
const SCENES = {
  "demon, combat 40, Fire Strikes": { quest: "dragonslayer", fight: "demon", npcs: [[752, 2936, 9650]], start: [2934, 9649, 0], anchor: [2936, 9650, 0], lv: lvls(37, { magic: 13 }), items: [[379, 18], ...strikes(50)], drop: 1543, opts: { radius: 14, minFoodHp: 0.6, retreatHp: 0.3 } },
  "demon, combat 40, bow": { quest: "dragonslayer", fight: "demon", npcs: [[752, 2936, 9650]], start: [2934, 9649, 0], anchor: [2936, 9650, 0], lv: lvls(37, { ranged: 30 }), items: [[379, 18], [853, 1], [884, 100]], drop: 1543, opts: { radius: 14, minFoodHp: 0.6, retreatHp: 0.3 } },
  "monk, combat 25, Fire Strikes": { quest: "priestperil", fight: "monk", npcs: [[1046, 3411, 3489], [1046, 3415, 3485]], start: [3410, 3488, 0], anchor: [3412, 3488, 0], lv: lvls(23, { magic: 13 }), items: [[379, 14], ...strikes(45)], drop: 2944, opts: { radius: 12, minFoodHp: 0.55, retreatHp: 0.25 } },
  "mourner, combat 12, Water Strikes": { quest: "biohazard", fight: "mourner", npcs: [[370, 2551, 3324], [370, 2551, 3327]], start: [2547, 3325, 1], anchor: [2550, 3325, 1], lv: lvls(11, { magic: 5 }), items: [[379, 10], [558, 25], [555, 25], [556, 25]], toPack: 9001, opts: { radius: 8, retreatHp: 0.25 } },
  "bouncer, combat 45, Fire Strikes": { quest: "fightarena", fight: "bouncer", npcs: [[269, 2604, 3162]], start: [2601, 3163, 0], anchor: [2601, 3163, 0], lv: lvls(42, { magic: 13 }), items: [[379, 16], ...strikes(155)], gear: [1067, 1191, 1323], ends: true, opts: { radius: 20, minFoodHp: 0.65, retreatHp: 0.25 } },
  "ogre, combat 45, Fire Strikes": { quest: "fightarena", fight: "ogre", npcs: [[270, 2604, 3165]], start: [2601, 3163, 0], anchor: [2601, 3163, 0], lv: lvls(42, { magic: 13 }), items: [[379, 16], ...strikes(155)], gear: [1067, 1191, 1323], ends: true, opts: { radius: 20, minFoodHp: 0.65, retreatHp: 0.25 } },
  "scorpion, combat 45, Fire Strikes": { quest: "fightarena", fight: "scorpion", npcs: [[271, 2604, 3159]], start: [2601, 3163, 0], anchor: [2601, 3163, 0], lv: lvls(42, { magic: 13 }), items: [[379, 16], ...strikes(155)], gear: [1067, 1191, 1323], ends: true, opts: { radius: 20, minFoodHp: 0.65, retreatHp: 0.25 } },
  "bouncer, combat 45, bow": { quest: "fightarena", fight: "bouncer", npcs: [[269, 2604, 3162]], start: [2601, 3163, 0], anchor: [2601, 3163, 0], lv: lvls(42, { ranged: 30 }), items: [[379, 16], [853, 1], [884, 186]], gear: [1067, 1191, 1323], ends: true, opts: { radius: 20, minFoodHp: 0.65, retreatHp: 0.25 } },
  "tree spirit, combat 40, Fire Strikes": { quest: "lostcity", fight: "tree_spirit", npcs: [[655, 2860, 9737]], start: [2860, 9733, 0], anchor: [2860, 9733, 0], lv: lvls(37, { magic: 13 }), items: [[379, 12], ...strikes(160)], gear: [], ends: true, opts: { radius: 14, minFoodHp: 0.6, retreatHp: 0.25 } },
  "chronozon after the four blasts, combat 55": { quest: "familycrest", fight: "chronozon", npcs: [[667, 3087, 9937]], hp: 32, start: [3088, 9941, 0], anchor: [3087, 9937, 0], lv: lvls(52, { magic: 59 }), items: [[379, 15], [560, 18], [556, 60], [554, 30], [555, 18], [557, 24]], gear: [1323, 1153], drop: 9002, opts: { radius: 16, minFoodHp: 0.65, retreatHp: 0.35 } }
};
NAMES[1543] = "Green key";
export const RUNS = Number(process.env.RUNS ?? 60); let fails = 0;
for (const [name, s] of Object.entries(SCENES)) {
  if (process.env.ONLY && !name.startsWith(process.env.ONLY)) continue;
  M.loadAround(s.start[0], s.start[1]); const r = { ok: 0, dead: 0, retreat: 0, time: 0, unsafe: 0, noRetal: 0, noArmour: 0, shots: 0, hits: 0, melee: 0, ate: 0, ticks: 0 };
  for (let run = 0; run < RUNS; run++) {
    for (const k of Object.keys(W)) delete W[k];
    Object.assign(W, { tick: 0, me: new Tile(...s.start), lv: s.lv, hp: s.lv.hitpoints, inv: [], worn: [...(s.gear ?? IRON)], ground: [], act: null, next: 0, retaliate: true, mode: 0, arrows: 0, shots: 0, hits: 0, melee: 0, taken: 0, dealt: 0, ate: 0, busy: 0 });
    for (const [id, n] of s.items) add(id, n);
    let index = 0; const spawn = ([id, x, z]) => { const t = M.npc(id); return { t, index: ++index, x, z, spawn: { x, z }, hp: s.hp ?? t.hp, aggro: false, act: 0, hitAt: -99, dead: 0, from: [id, x, z] }; }; W.npcs = s.npcs.map(spawn);
    let respawn = []; W.onDeath = (n) => { W.npcs = W.npcs.filter((x) => x !== n); W.kills = (W.kills ?? 0) + 1; if (s.drop) W.ground.push({ id: s.drop, n: 1, x: n.x, z: n.z }); if (s.toPack) add(s.toPack); respawn.push([W.tick + 60, n.from]); };
    const worn0 = [...W.worn].sort().join(); const bot = { status: "", log() {}, recordError: (k, e) => { throw e; }, heldFood: () => { const f = inv(379); return f ? wrapItem(f) : null; }, questFightWalkLegs: 0, questFightMisses: 0, questFightClickAt: 0, settings: { num: (_k, d) => d } };
    const won = () => (s.ends ? W.kills > 0 : count(s.drop ?? s.toPack) > 0); let out = "";
    try { while (W.tick < 3000 && !won()) { for (const e of respawn.filter((x) => x[0] <= W.tick)) { respawn = respawn.filter((x) => x !== e); W.npcs.push(spawn(e[1])); } const before = W.tick; if (process.env.TRACE && W.tick > 1500 && W.tick < 1560) console.log(W.tick, W.me.x, W.me.z, W.npcs.map((n) => `${n.x},${n.z},${n.aggro},${n.hp}`).join(' '), bot.status, JSON.stringify(bot.safespot)); const f = await questSafespotFight(bot, s.quest, s.fight, { npcNames: [M.npc(s.npcs[0][0]).name], npcIds: [s.npcs[0][0]], anchorTile: new Tile(...s.anchor), lootIds: s.drop ? [s.drop] : [], label: name, ...s.opts }); if (f === "retreat_low_hp") { out = "retreat"; break; } if (W.tick === before) tick(); } } catch (e) { if (e.message !== "DEAD") throw e; out = "dead"; }
    if (won()) { r.ok++; if (!W.retaliate) r.noRetal++; if (W.worn.filter((i) => i !== 853 && i !== 884).sort().join() !== worn0 && !W.worn.includes(853)) r.noArmour++; } else if (out === "dead") r.dead++; else if (out) r.retreat++; else r.time++;
    for (const k of ["shots", "hits", "melee", "ate"]) r[k] += W[k]; r.ticks += W.tick;
  }
  const avg = (k) => (r[k] / RUNS).toFixed(1); const good = r.ok >= RUNS * 0.95 && !r.noRetal && !r.noArmour && r.hits > 0 ; if (!good) fails++;
  console.log(`${good ? "PASS" : "FAIL"} ${name}: won ${r.ok}/${RUNS}, died ${r.dead}, retreated ${r.retreat}, out of time ${r.time} | shots ${avg("shots")} (hit ${avg("hits")}), melee swings ${avg("melee")}, food ${avg("ate")}, ${avg("ticks")} ticks | left with auto-retaliate off ${r.noRetal}, armour in the pack ${r.noArmour}`);
}
console.log(`${Object.keys(SCENES).length - fails}/${Object.keys(SCENES).length} passed`);
