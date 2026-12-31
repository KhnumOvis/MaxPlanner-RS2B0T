// Plays runSupplyJob for every recipe against the server's rules (dough needs a free slot, ovens burn, dialogs, panels).
// usage: bun phase2-supply.mjs PROJ
import { readFileSync } from "node:fs";
const PROJ = process.argv[2];
const OBJ = JSON.parse(readFileSync(new URL("./phase2-objs.json", import.meta.url)));
let clock = 1.9e12; Date.now = () => clock; let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; Math.random = rnd;
class Tile { constructor(x, z, level = 0) { this.x = x; this.z = z; this.level = level; } }
const nm = (id) => OBJ[id]?.[0] ?? `obj${id}`, stack = (id) => !!OBJ[id]?.[1];
const cheb = (a, b) => (a.level ?? 0) !== (b.level ?? 0) ? 999 : Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
const W = {};
const cnt = (id) => W.inv.filter((i) => i.id === id).reduce((s, i) => s + i.count, 0);
const free = () => 28 - W.inv.length;
const add = (id, n = 1) => { if (stack(id)) { const e = W.inv.find((i) => i.id === id); if (e) { e.count += n; return; } W.inv.push({ id, count: n }); } else for (; n > 0; n--) { if (!free()) { W.ground.push({ id, t: { ...W.me } }); W.spilled++; continue; } W.inv.push({ id, count: 1 }); } };
const del = (id, n = 1) => { for (; n > 0; n--) { const e = W.inv.find((i) => i.id === id); if (!e) throw Error("missing " + nm(id)); if (--e.count <= 0) W.inv.splice(W.inv.indexOf(e), 1); } };
const later = (ticks, f) => W.queue.push({ at: clock + ticks * 600, f });
const run = () => { for (const q of W.queue.filter((q) => q.at <= clock)) { W.queue.splice(W.queue.indexOf(q), 1); q.f(); } if (W.dieAt && clock > W.dieAt) { W.dieAt = 0; W.inv = []; W.me = new Tile(3222, 3222); } };
const tick = (n) => { for (let i = 0; i < n; i++) { clock += 600; run(); } if (W.stopAt && clock > W.stopAt) { const e = new Error("script stopped"); e.name = "ScriptAborted"; throw e; } };
const lvl = (s) => W.lv[s] ?? 1;
const roll = (lo, hi, s) => rnd() * 256 < lo + (hi - lo) * (lvl(s) - 1) / 98;
function useOnItem(a, b) {
  const is = (x, y) => (a === x && b === y) || (a === y && b === x);
  if (is(1929, 1933)) { if (!free()) return; W.dlg = [{ options: ["Bread dough.", "Pastry dough.", "Pizza dough.", "Pitta dough."], pick: (o) => { W.dlg = []; del(1933); del(1929); add(1931); add(1925); add(o === "Bread dough." ? 2307 : o === "Pastry dough." ? 1953 : 0); } }]; return; }
  if (is(1929, 434)) { del(434); del(1929); add(1925); add(1761); return; }
  if (is(1953, 2313)) { del(1953); del(2313); add(2315); return; }
  if (is(1951, 2315)) { if (lvl("cooking") < 10) return; del(1951); del(2315); add(2321); return; }
  if (is(233, 1973)) { del(1973); add(1975); return; }
  if (is(1763, 1765)) { del(1763); del(1765); add(1769); return; }
  if (is(590, 1511)) { del(1511); W.lit++; const t = { ...W.me }; later(5 + Math.floor(rnd() * 8), () => { W.me = new Tile(W.me.x - 1, W.me.z); later(100 + Math.floor(rnd() * 100), () => { const g = { id: 592, t }; W.ground.push(g); later(100, () => { const i = W.ground.indexOf(g); if (i >= 0) W.ground.splice(i, 1); }); }); }); }
}
const COOK = { 2132: [2142, 2146, 128, 512], 2307: [2309, 2311, 118, 492], 2321: [2325, 2329, 98, 452] };
function useOnLoc(id, name) {
  const n = name.toLowerCase();
  if (/fountain|sink|^well$/.test(n)) { if (id === 1925) { del(1925); add(1929); } }
  else if (/range/.test(n)) { if (id === 2142) later(3, () => { if (cnt(2142)) { del(2142); add(2146); } }); else if (COOK[id]) later(3, () => { if (!cnt(id)) return; const [ok, burnt, lo, hi] = COOK[id]; del(id); add(roll(lo, hi, "cooking") ? ok : burnt); }); }
  else if (n === "furnace") later(3, () => { if (id === 436 && cnt(436) && cnt(438)) { del(436); del(438); add(2349); } else if (id === 440 && cnt(440)) { if (cnt(453) >= 2 && lvl("smithing") >= 30) { del(440); del(453, 2); add(2353); } else { del(440); if (rnd() < 0.5) add(2351); } } });
  else if (n === "spinning wheel") { if (id === 1737) later(2, () => { if (cnt(1737)) { del(1737); add(1759); } }); }
  else if (n === "potter's wheel") { if (id === 1761) W.menu = ["Pot", "Pie dish", "Bowl"]; }
  else if (n === "anvil") { if (id === 2353 && cnt(2347)) W.panel = ["Steel dagger", "Nails", "Studs"]; }
}
const chat = (text, then) => ({ text, then });
const next = () => { const d = W.dlg.shift(); d?.then?.(); };
function talk(name) {
  const dye = (label, have, need, out) => ({ options: [`Okay, make me some ${label} dye please.`, "I don't think I have all the ingredients yet.", "I can do without dye at that price."], pick: (o) => { W.dlg = o.startsWith("Okay") && cnt(have) >= need && cnt(995) >= 5 ? [chat("Okay", () => { del(995, 5); del(have, need); add(out); }), chat("You hand...")] : [chat("no")]; } });
  if (name === "Aggie") W.dlg = [chat("What can I help you with?"), { options: ["What could you make for me?", "Cool, do you turn people into frogs?", "You mad old witch, you can't help me.", "Can you make dyes for me please?"], pick: (o) => { if (o.startsWith("You mad")) { del(995, 5); W.dlg = [chat("fine")]; return; } W.dlg = /dyes for me/.test(o) ? [chat("What sort?"), { options: ["What do you need to make red dye?", "What do you need to make yellow dye?", "What do you need to make blue dye?", "No thanks, I am happy the colour I am."], pick: (p) => { W.dlg = /red/.test(p) ? [chat("3 lots"), dye("red", 1951, 3, 1763)] : /yellow/.test(p) ? [chat("2 onions"), dye("yellow", 1957, 2, 1765)] : /blue/.test(p) ? [chat("2 woad"), dye("blue", 1793, 2, 1767)] : [chat("bye")]; } }] : [chat("hm")]; } }];
  else W.dlg = [chat("I'm the gardener"), { options: ["I'm looking for woad leaves.", "Not right now, thanks."], pick: (o) => { W.dlg = /woad/.test(o) ? [chat("How much?"), { options: ["How about 5 coins?", "How about 10 coins?", "How about 15 coins?", "How about 20 coins?"], pick: (p) => { W.dlg = /20/.test(p) ? [chat("more than fair"), chat("have two", () => { if (cnt(995) >= 20) { del(995, 20); add(1793, 2); } })] : [chat("too little")]; } }] : [chat("bye")]; } }];
}
const itemOf = (i) => ({ id: i.id, count: i.count, name: nm(i.id), actions: () => [], interact: async () => true, useOn: async (t) => { tick(1); W.menu = W.panel = null; if (t.kind === "loc") { W.me = new Tile(t.t.x, t.t.z, t.t.level); useOnLoc(i.id, t.name); } else if (t.kind === "npc") { W.me = new Tile(t.t.x, t.t.z); if (t.name === "Cow" && i.id === 1925) { del(1925); add(1927); } if (t.id === 43 && i.id === 1735 && rnd() > 0.25) { add(1737); W.dlg = [chat("You get some wool.")]; } } else useOnItem(i.id, t.id); return true; } });
const ent = (e) => ({ ...e, targetsAnotherPlayer: () => false, tile: () => new Tile(e.t.x, e.t.z, e.t.level), actions: () => e.ops ?? [], interact: async (op) => { tick(1); if (e.kind === "ground") { const g = W.ground.find((x) => x.id === e.id && cheb(x.t, e.t) === 0); if (g && free()) { W.ground.splice(W.ground.indexOf(g), 1); add(g.id); } return true; } if (!(e.ops ?? []).includes(op)) return false; if (op === "Talk-to") talk(e.name); if (op === "Pick") add(1957); if (op === "Attack") later(20, () => W.drops.forEach(([id, p]) => rnd() < p && W.ground.push({ id, t: { ...W.me } }))); return true; } });
const query = (list) => { let r = list().map(ent); const q = { name: (...n) => { r = r.filter((e) => n.some((x) => x.toLowerCase() === e.name.toLowerCase())); return q; }, where: (f) => { r = r.filter(f); return q; }, within: (d) => { r = r.filter((e) => cheb(W.me, e.t) <= d); return q; }, withinOf: (o, d) => { r = r.filter((e) => cheb(o, e.t) <= d); return q; }, action: (a) => { r = r.filter((e) => e.ops?.includes(a)); return q; }, results: () => r, nearest: () => [...r].sort((a, b) => cheb(W.me, a.t) - cheb(W.me, b.t))[0] ?? null, first: () => r[0] ?? null }; return q; };
const base = { apiVersion: 1, Tile, LoopingBot: class { settings = { bool: (k, d) => W.set?.[k] ?? d, num: (_k, d) => d, str: (k, d) => (k === "supplyMode" ? "independent" : d) }; log(m) { W.logs.push(m); } on() {} }, defineBot: (x) => x,
  Execution: { noteProgress() {}, delayTicks: async (n) => tick(n), delayUntil: async (f, ms) => { for (let t = 0; t < ms; t += 600) { if (f()) return true; tick(1); } return !!f(); } },
  Skills: { level: lvl, effective: lvl, xp: () => 0, hpFraction: () => 1 }, Game: { tile: () => W.me, inCombat: () => false, ingame: () => true, myName: () => "t", world: () => 1, autoRetaliateOn: () => true },
  Inventory: { items: () => W.inv.map(itemOf), countById: cnt, count: (n) => W.inv.filter((i) => nm(i.id).toLowerCase() === n.toLowerCase()).reduce((s, i) => s + i.count, 0), free, used: () => 28 - free(), isFull: () => !free(), first: () => null },
  Equipment: { items: () => [], contains: () => false }, Trade: { active: () => false }, Shop: { isOpen: () => false }, Prayer: { active: () => false, available: () => false },
  Bank: { isOpen: () => W.bankOpen, close: async () => { W.bankOpen = false; return true; }, waitReady: async () => true, items: () => [...W.bank].filter(([, n]) => n > 0).map(([id, count]) => ({ id, count, name: nm(id), ops: [] })), depositAllMatching: async (f) => { tick(2); for (const i of [...W.inv]) if (f({ id: i.id, name: nm(i.id) })) { W.bank.set(i.id, (W.bank.get(i.id) ?? 0) + i.count); W.inv.splice(W.inv.indexOf(i), 1); } }, withdrawXById: async (id, n) => { tick(1); n = Math.min(n, W.bank.get(id) ?? 0, stack(id) ? 1e9 : free()); if (n > 0) { add(id, n); W.bank.set(id, W.bank.get(id) - n); } }, withdrawById: async () => {}, withdrawX: async () => {}, withdraw: async () => {} },
  depositAllExcept: (keep) => (i) => !keep.some((k) => k.toLowerCase() === i.name.toLowerCase()), withdrawOp: () => null,
  ChatDialog: { isOpen: () => W.dlg.length > 0 || !!W.menu, canContinue: () => typeof W.dlg[0]?.text === "string", continue: async () => { tick(1); next(); return true; }, options: () => W.dlg[0]?.options ?? [], texts: () => [], chooseOption: async (o) => { tick(1); const d = W.dlg[0], hit = d?.options?.find((x) => x.toLowerCase().includes(String(o ?? "").toLowerCase())); if (!hit) return false; d.pick(hit); return true; }, isMakeMenu: () => !!W.menu, makeProducts: () => W.menu ?? [], make: async (p) => { const m = W.menu; W.menu = null; if (m?.includes(p) && p === "Bowl" && lvl("crafting") >= 8) { const go = (k) => later(2, () => { if (cnt(1761) && k) { del(1761); add(1791); go(k - 1); } }); go(10); } return true; }, isMainMakePanel: () => !!W.panel, makeFromPanel: async (m) => { const hit = W.panel?.find((x) => x.toLowerCase().includes(m.toLowerCase())); W.panel = null; if (hit === "Nails" && lvl("smithing") >= 34) later(4, () => { if (cnt(2353)) { del(2353); add(1539, 2); } }); return !!hit; } },
  Reachability: { canReach: () => true, walkable: () => true, probeable: () => true }, Traversal: { walkResilient: async (t) => { W.me = new Tile(t.x, t.z, t.level); tick(3); return true; } },
  Npcs: { query: () => query(() => W.npcs) }, Locs: { query: () => query(() => W.locs) }, GroundItems: { query: () => query(() => W.ground.map((g) => ({ ...g, kind: "ground", name: nm(g.id) }))) }, Players: { query: () => query(() => []) },
  Quests: { points: () => 0, all: () => [] }, nearestUsableBank: () => null, BANK_LOCATIONS: [], AXES: [], PICKAXES: [], ENT_NPC_IDS: [], WHIRLPOOL_IDS: [], GAS_ROCK_IDS: [] };
globalThis.__rs2b0t = new Proxy(base, { get: (t, k) => t[k] ?? (typeof k === "string" ? (() => null) : undefined), has: () => true });
const { MaxPlanner } = await import(`${PROJ}/src/MaxPlanner.js`);
const { SUPPLY_RECIPES: R } = await import(`${PROJ}/src/data/supplies.js`);
let pass = 0, fail = 0; const say = (ok, t) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${t}`); };
async function play(title, id, qty, { stock = null, lv = {}, maxMin = 25, dead = 0, stopAt = 0, jobs = 1, check } = {}) {
  const r = R[id], here = r.spots?.[0] ?? r.tile ?? new Tile(3093, 3243);
  seed = 11; Object.assign(W, { me: new Tile(here.x, here.z, here.level), inv: [], bank: new Map(stock ?? [...(r.inputs ?? []).map(([p, per]) => [p, per * Math.ceil(qty / (r.makes ?? 1) * (r.waste ?? 1)) + 2]), ...(r.tools ?? []).map((t) => [t, 1]), [995, 2000], [315, 50]]), lv: { hitpoints: 40, attack: 40, strength: 40, defence: 40, cooking: 40, crafting: 40, smithing: 40, ...lv }, dlg: [], menu: null, panel: null, queue: [], ground: [], logs: [], spilled: 0, lit: 0, bankOpen: false, drops: r.kind === "kill" ? [[id, id === 288 ? 0.08 : 1]] : [], dieAt: 0, stopAt: 0 });
  W.locs = (r.spots ?? []).flatMap((t) => (r.locs ?? []).map((name) => ({ kind: "loc", id: 1, name, t, ops: r.op ? [r.op] : [] })));
  W.npcs = [...(r.spots ?? []).flatMap((t) => (r.npcs ?? []).map((name) => ({ kind: "npc", id: r.npcIds?.[0] ?? 1, name, t, ops: ["Attack"] }))), ...(r.npc ? [{ kind: "npc", id: 1, name: r.npc, t: r.tile, ops: ["Talk-to"] }] : [])];
  const bot = new MaxPlanner(); bot.initActivityRegistry();
  Object.assign(bot, { goToOpenBank: async () => { tick(30); W.bankOpen = true; return true; }, closeBankAndSync: async () => { W.bankOpen = false; bot.cachedBankOnly = new Map([...W.bank].filter(([, n]) => n)); bot.syncLiveStockFromCache(); }, safeWalkNear: async (t) => { if (dead && W.me.z === 3222) { tick(2); return false; } tick(20); W.me = new Tile(t.x, t.z, t.level); return true; }, prepareCombatGearAtBank: async () => ({ toWear: [] }), equipGearList: async () => {}, supplyWeaponShopping: async () => false, heldFood: () => null });
  bot.cachedBankOnly = new Map(W.bank); bot.syncLiveStockFromCache();
  const t0 = clock; W.stopAt = stopAt ? clock + stopAt : 0; W.dieAt = dead ? clock + dead : 0;
  let steps = 0, used = 0, threw = "";
  try { for (; used < jobs; used++) { const need = qty - cnt(id) - (W.bank.get(id) ?? 0); if (need <= 0) break; bot.startSupplyJob({ id, qty: need }); while (bot.activeJob && steps++ < 20000 && clock - t0 < 5 * 3600000) { tick(1); await bot.runSupplyJob(); } if (bot.supplyHolds.size) break; } } catch (e) { threw = e.message; }
  const have = cnt(id) + (W.bank.get(id) ?? 0), mins = (clock - t0) / 60000;
  const ok = check ? check({ have, mins, threw, bot }) : have >= qty && mins <= maxMin && !bot.supplyHolds.size && !W.spilled && !bot.activeJob && !threw;
  say(ok, `${title}: ${have}/${qty} ${nm(id)} in ${mins.toFixed(1)} min, holds ${bot.supplyHolds.size}, spilled ${W.spilled}, job ${bot.activeJob?.phase ?? "ended"}${threw ? `, threw ${threw}` : ""}${ok ? "" : ` | ${W.logs.slice(-2).join(" | ")}`}`);
}
await play("ten bread for Death Plateau, dough", 2307, 15);
await play("ten bread, oven", 2309, 10, { jobs: 4 });
await play("ten bread, oven, Cooking 1", 2309, 10, { lv: { cooking: 1 }, jobs: 4, stock: [[2307, 60]] });
await play("pastry dough", 1953, 2);
await play("pie shell", 2315, 2);
await play("berry pie", 2321, 2);
await play("redberry pie", 2325, 1, { jobs: 6, stock: [[2321, 9]] });
await play("redberry pie, Cooking 10", 2325, 1, { jobs: 8, lv: { cooking: 10 }, stock: [[2321, 9]] });
await play("cooked meat, Cooking 1", 2142, 8, { lv: { cooking: 1 }, jobs: 4, stock: [[2132, 40]] });
await play("burnt meat", 2146, 1);
await play("water", 1929, 4); await play("fifteen water", 1929, 15); await play("milk", 1927, 1); await play("wool", 1737, 3); await play("balls of wool", 1759, 3);
await play("onions", 1957, 2); await play("woad", 1793, 2); await play("red dye", 1763, 1); await play("yellow dye", 1765, 1); await play("yellow dye twice", 1765, 2); await play("blue dye", 1767, 1); await play("orange dye", 1769, 1);
await play("soft clay", 1761, 1); await play("six soft clay", 1761, 13); await play("unfired bowl", 1791, 1);
await play("bronze bar", 2349, 1); await play("iron bars", 2351, 2, { jobs: 6, stock: [[440, 20]] }); await play("steel bars", 2353, 6); await play("nails", 1539, 12);
await play("chocolate dust", 1975, 1); await play("ashes", 592, 1); await play("three ashes", 592, 3, { jobs: 4 });
await play("goblin mail", 288, 3, { maxMin: 120 }); await play("bear meat", 2136, 1); await play("bat bones", 530, 1);
await play("dies on the hunt, the way back is shut", 2136, 1, { dead: 30000, check: ({ mins, bot }) => !bot.activeJob && mins < 15 });
await play("stop signal while baking", 2309, 10, { stopAt: 40000, check: ({ threw }) => threw === "script stopped" });
await play("stop signal while mixing", 2307, 10, { stopAt: 30000, check: ({ threw }) => threw === "script stopped" });
console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
