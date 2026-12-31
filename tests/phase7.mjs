// Phase 0/1 checks with the real modules of a project: bun phase01.mjs PROJ [name-filter]
import { plugin } from "bun";
import { readFileSync } from "node:fs";
const [, , PROJ, ONLY] = process.argv;
let clock = 1.8e12;
Date.now = () => clock;

class Tile { constructor(x, z, level = 0) { this.x = x; this.z = z; this.level = level; } }
const T = (x, z, l = 0) => new Tile(x, z, l);
const cheb = (a, b) => (a.level !== b.level ? Infinity : Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)));
const flat = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
const xpFor = (level) => { let p = 0; for (let l = 1; l < level; l++) p += Math.floor(l + 300 * 2 ** (l / 7)); return Math.floor(p / 4); };
const levelOf = (xp) => { let l = 1; while (l < 99 && xp >= xpFor(l + 1)) l++; return l; };

let W;
const mem = new Map;
globalThis.localStorage = { get length() { return mem.size; }, key: (i) => [...mem.keys()][i], getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

let NAMES;
const nameOf = (id) => ({ 995: "Coins", 1905: "Asgarnian ale", 1907: "Wizard's mind bomb", 1917: "Beer", 952: "Spade", 379: "Lobster" }[id] ?? NAMES?.[id] ?? `Item${id}`);
const STACK = (id) => id === 995 || (id >= 554 && id <= 566) || id === 314 || id === 313 || (id >= 877 && id <= 892);
const held = (id) => W.inv.filter((i) => i.id === id).reduce((s, i) => s + i.count, 0);
const add = (id, n) => {
  const e = STACK(id) && W.inv.find((i) => i.id === id);
  if (e) { e.count += n; return n; }
  if (STACK(id)) { if (W.inv.length >= 28) return 0; W.inv.push({ id, count: n }); return n; }
  let got = 0;
  while (got < n && W.inv.length < 28) { W.inv.push({ id, count: 1 }); got++; }
  return got;
};
const del = (id, n) => { while (n > 0) { const e = W.inv.find((i) => i.id === id); if (!e) return; const k = Math.min(n, e.count); e.count -= k; n -= k; if (!e.count) W.inv.splice(W.inv.indexOf(e), 1); } };
const nearBank = () => W.banks.some((b) => cheb(W.me, b) <= 6);
const stop = () => { if (W.stopAt && clock >= W.stopAt) { const e = new Error("stopped"); e.name = "ScriptAborted"; throw e; } };
const advance = (ms) => { clock += ms; W.onTime?.(); stop(); };

const item = (i) => ({ id: i.id, count: i.count, name: nameOf(i.id), actions: () => (i.id === 379 ? ["Eat"] : []), interact: async (op) => { if (op === "Eat") { del(i.id, 1); W.hp = Math.min(1, W.hp + 0.3); } return true; } });
// Rooms: tiles cut off from the outside by a closed door. Walking opens doors, clicking does not.
const roomOf = (t) => W.rooms.findIndex((r) => t.x >= r[0] && t.x <= r[1] && t.z >= r[2] && t.z <= r[3]);
const reach = (t) => t.level === W.me.level && flat(W.me, t) < 60 && roomOf(t) === roomOf(W.me);
const ent = (o) => ({ ...o, tile: () => o.t, networkTile: () => o.t, distance: () => cheb(W.me, o.t), actions: () => o.ops ?? [], valid: () => true, targetsMe: () => false, targetsAnotherPlayer: () => false,
  interact: async (op) => {
    if (!(o.ops ?? []).some((a) => a.toLowerCase() === op.toLowerCase())) return false;
    if (!reach(o.t)) { W.unreach++; return true; }
    o.on?.(op);
    return true;
  } });
const query = (list) => {
  let r = list().filter((e) => e.t.level === W.me.level && cheb(W.me, e.t) <= 15);
  const q = {
    name: (...n) => { r = r.filter((e) => n.some((x) => x.toLowerCase() === String(e.name).toLowerCase())); return q; },
    action: (a) => { r = r.filter((e) => (e.ops ?? []).some((o) => o.toLowerCase() === a.toLowerCase())); return q; },
    within: (d) => { r = r.filter((e) => cheb(W.me, e.t) <= d); return q; },
    withinOf: (o, d) => { r = r.filter((e) => flat(o, e.t) <= d); return q; },
    where: (f) => { r = r.filter((e) => f(ent(e))); return q; },
    results: () => r.map(ent), first: () => q.results()[0] ?? null, exists: () => r.length > 0, count: () => r.length,
    nearest: () => q.results().sort((a, b) => a.distance() - b.distance())[0] ?? null
  };
  return q;
};
// ---- dialogue in the server's order: strings are pages, arrays are menus, functions run at once
const pump = () => { while (typeof W.dlg[0] === "function") W.dlg.shift()(); };
const pay = (price, id) => () => { if (held(995) >= price) { del(995, price); add(id, 1); } };
const menu = (opts) => ({ opts });
const rising = () => [
  "Hi, what ales are you serving?", "Well, you can either have a nice Asgarnian Ale, ...",
  menu([["One Asgarnian Ale, please.", ["One", "That'll be two gold.", pay(2, 1905)]], ["I'll try the Mind Bomb.", ["I'll", "That'll be two gold.", pay(2, 1907)]], ["Can I have a Dwarven Stout?", ["x"]], ["I don't feel like any of those.", ["x"]]])
];
const NPCS = [
  { name: "Barmaid", t: T(2957, 3370), ops: ["Talk-to"], talk: rising },
  { name: "Tostig", t: T(2906, 3537), ops: ["Talk-to", "Trade"], shop: { 1905: 12, 1907: 12 } },
  { name: "Bartender", t: T(2575, 3320), ops: ["Talk-to"], talk: () => ["Would you like to buy a drink?", "What do you serve?", "Beer!", menu([["I'll have a beer then.", ["I'll", "Ok, that'll be two coins.", pay(2, 1917)]], ["I'll not have anything then.", ["x"]]])] },
  { name: "Bartender", t: T(3045, 3257), ops: ["Talk-to"], talk: () => [menu([["Could I buy a beer please?", ["Could", "Sure, that will be 2 gold coins please.", "Ok, here you go.", pay(2, 1917), "You buy a pint of beer!"]], ["Not very busy in here today, is it?", ["x"]]])] },
  { name: "Bartender", t: T(3226, 3399), ops: ["Talk-to"], talk: () => ["What can I do yer for?", menu([["A glass of your finest ale please.", ["A", "No problemo.", pay(2, 1917)]], ["Can you recommend where an adventurer might make his fortune?", ["x"]], ["Do you know where I can get some good equipment?", ["x"]]])] },
  { name: "Bartender", t: T(3277, 3488), ops: ["Talk-to"], talk: () => ["Can I help you?", menu([["I'll have a beer please.", ["I'll", "Ok, that'll be two coins please.", pay(2, 1917)]], ["Any hints where I can go adventuring?", ["x"]], ["Heard any good gossip?", ["x"]]])] },
  { name: "Bartender", t: T(3268, 3393), ops: ["Talk-to"], talk: () => ["Hello.", "Good day to you, brave adventurer. Can I get you a refreshing beer?", menu([["Yes please!", ["Yes please!", "Ok then, that's two gold coins please.", pay(2, 1917), "Cheers!", "Cheers!"]], ["No thanks.", ["x"]], ["How much?", ["x"]]])] },
  { name: "Nurmof", t: T(2998, 9844), ops: ["Talk-to", "Trade"], shop: { 1265: 6, 1267: 5, 1269: 4, 1271: 2, 1273: 3, 1275: 1 } },
  { name: "Gerrant", t: T(3013, 3225), ops: ["Talk-to", "Trade"], shop: { 303: 5, 307: 5, 309: 5, 301: 5, 314: 800, 313: 800 } },
  { name: "Harry", t: T(2834, 3445), ops: ["Talk-to", "Trade"], shop: { 303: 5, 307: 5, 301: 5, 311: 5, 313: 800 } }
];
const npcList = () => W.npcs.map((n) => ({ ...n, on: (op) => {
  if (op === "Trade") W.trades = (W.trades ?? 0) + 1;
  if (op === "Trade" && !n.shut) { W.shop = n; return; }
  if (op === "Talk-to" && n.talk) { W.dlg = n.talk(); pump(); }
} }));
const SPAWNS = [[952, 2574, 3331], [952, 3120, 3359], [952, 2981, 3369]];
const ground = () => SPAWNS.filter(([, x, z]) => !W.taken.has(`${x},${z}`)).map(([id, x, z]) => ({ id, name: nameOf(id), t: T(x, z), ops: ["Take"], on: () => { if (add(id, 1)) W.taken.add(`${x},${z}`); } }));

const Execution = {
  noteProgress() { W.lastAlive = clock; }, delay: async (ms) => advance(ms), delayTicks: async (n) => advance(600 * n),
  delayUntil: async (f, ms) => { const end = clock + (ms || 6000); while (true) { if (f()) return true; if (clock >= end) return false; advance(600); } }
};
const walk = async (dest, { radius = 0 } = {}) => {
  if (W.noWalk?.(dest)) { advance(5000); return false; }
  const d = cheb(W.me, dest) === Infinity ? 100 : flat(W.me, dest);
  if (cheb(W.me, dest) > radius || !reach(dest)) W.me = T(dest.x, dest.z, dest.level ?? 0);
  if (d > 0) W.lastAlive = clock;
  advance(600 * Math.max(1, d / 2));
  return true;
};
const api = {
  apiVersion: 1, Tile, Execution, defineBot: (x) => x, registerScript() {}, events: { on() {}, off() {} }, SettingsStore: { onChange() {}, resolve: () => ({}) },
  LoopingBot: class { log(m) { W.log.push(m); } on() {} settings = null; },
  Game: { tile: () => W.me, ingame: () => true, inCombat: () => W.combat, myName: () => W.name, tick: () => Math.floor(clock / 600), animating: () => false, openSideTab() {}, combatMode: () => 0, setCombatMode() {}, setCombatStyle: () => true, autoRetaliateOn: () => true, setAutoRetaliate() {}, castOnNpc: async () => {}, teleport: async () => false },
  Skills: { xp: (s) => W.xp[s] ?? 0, level: (s) => levelOf(W.xp[s] ?? 0), effective: (s) => levelOf(W.xp[s] ?? 0), hpFraction: () => W.hp },
  Inventory: { items: () => W.inv.map(item), countById: held, free: () => 28 - W.inv.length, used: () => W.inv.length, isFull: () => W.inv.length >= 28, first: (n) => W.inv.map(item).find((i) => i.name === n) ?? null, count: (n) => W.inv.map(item).filter((i) => i.name === n).reduce((s, i) => s + i.count, 0) },
  Equipment: { items: () => W.worn.map((id) => item({ id, count: 1 })), contains: (n) => W.worn.some((id) => nameOf(id) === n), equip: async (n) => { const i = W.inv.find((x) => nameOf(x.id) === n); if (i) { del(i.id, 1); W.worn.push(i.id); } return !!i; }, unequip: async () => true },
  Bank: {
    isOpen: () => W.bankOpen, close: async () => { W.bankOpen = false; return true; }, waitReady: async () => W.bankOpen, setNoteMode: async () => true, snapshotGeneration: () => 0,
    items: () => [...W.bank].filter(([, c]) => c > 0).map(([id, count]) => ({ ...item({ id, count }), ops: ["Withdraw 1", "Withdraw All"] })),
    depositAllMatching: async (f) => { for (const i of [...W.inv]) if (f(item(i))) { W.bank.set(i.id, (W.bank.get(i.id) ?? 0) + i.count); W.inv.splice(W.inv.indexOf(i), 1); } advance(600); },
    withdrawXById: async (id, n) => { const k = add(id, Math.min(n, W.bank.get(id) ?? 0)); W.bank.set(id, (W.bank.get(id) ?? 0) - k); advance(600); return true; },
    withdrawById: async (id) => api.Bank.withdrawXById(id, 1e9), withdrawX: async (n, k) => { const id = [...W.bank.keys()].find((x) => nameOf(x) === n && W.bank.get(x) > 0); return id !== undefined && api.Bank.withdrawXById(id, k); }, withdraw: async (n) => api.Bank.withdrawX(n, 1e9)
  },
  Banking: { open: async () => { advance(1200); if (!nearBank()) return false; W.bankOpen = true; return true; } },
  withdrawOp: () => null, depositAllExcept: (keep) => (i) => !keep.some((k) => k.toLowerCase() === i.name.toLowerCase()),
  Shop: {
    isOpen: () => !!W.shop, close: async () => { W.shop = null; }, stock: () => (W.shop ? Object.entries(W.shop.shop).map(([id, count], slot) => ({ name: nameOf(+id), count, slot })) : []),
    open: async (name) => { for (let i = 0; i < 3 && !W.shop; i++) { const npc = api.Npcs.query().name(name).action("Trade").nearest(); if (!npc) return false; await npc.interact("Trade"); await Execution.delayUntil(() => !!W.shop, 3000); } return !!W.shop; },
    buy: async (name, n) => { const id = +Object.keys(W.shop.shop).find((x) => nameOf(+x) === name); const price = W.price?.[id] ?? 1; const k = Math.min(n, W.shop.shop[id] ?? 0, Math.floor(held(995) / price)); const got = add(id, k); del(995, got * price); W.shop.shop[id] -= got; advance(1200); return got; }
  },
  ChatDialog: {
    isOpen: () => W.dlg.length > 0, canContinue: () => typeof W.dlg[0] === "string", continue: async () => { W.dlg.shift(); pump(); advance(600); return true; }, options: () => W.dlg[0]?.opts?.map(([o]) => o) ?? [], texts: () => (typeof W.dlg[0] === "string" ? [W.dlg[0]] : []), isMakeMenu: () => false, makeProducts: () => [],
    chooseOption: async (o) => { const hit = W.dlg[0].opts.find(([t]) => t.toLowerCase().includes(o.toLowerCase())); W.picked.push(hit[0]); W.dlg = [...hit[1]]; pump(); advance(600); return true; }
  },
  Trade: { active: () => false, myOffer: () => [], theirOffer: () => [], decline: async () => {} }, Prayer: { available: () => false, active: () => false, set: async () => {}, full: () => true },
  Quests: { all: () => W.quests.map(([name, status]) => ({ name, status })), points: () => W.qp, journal: async () => [] },
  Special: { wielded: () => null },
  Reachability: { canReach: (t) => reach(t), walkable: () => true, probeable: () => true, canStep: () => true, lineOfSight: () => true },
  Traversal: { walkResilient: walk, walkTo: walk }, DirectNavigator: { walkTo: walk }, NAV_WITH_TELES: {},
  Npcs: { query: () => query(npcList) }, Locs: { query: () => query(() => []) }, GroundItems: { query: () => query(ground) }, Players: { query: () => query(() => []) },
  BANK_LOCATIONS: [], nearestBank: () => null, nearestUsableBank: () => null, bankUnlocked: () => true, ENT_NPC_IDS: [], isEntNpcId: () => false, WHIRLPOOL_IDS: [], GAS_ROCK_IDS: [], resolveRockIds: () => [], spotMatchesMethod: () => false,
  PICKAXES: ["Rune", "Adamant", "Mithril", "Steel", "Iron", "Bronze"].map((m, i) => ({ name: `${m} pickaxe`, req: [41, 31, 21, 6, 1, 1][i] })), AXES: ["Steel", "Iron", "Bronze"].map((m) => ({ name: `${m} axe`, req: 1 })),
  reader: {}
};
plugin({ name: "abi", setup(b) { b.module("@rs2b0t/api", () => ({ exports: api, loader: "object" })); } });
W = { me: T(3093, 3243), inv: [], worn: [], log: [] };
const { MaxPlanner } = await import(`${PROJ}/src/MaxPlanner.js`);
const { SETTINGS } = await import(`${PROJ}/src/settings.js`);
const { BANKS_2004_LIST, SHOP_OPTIONS, FREE_GROUND_SPAWNS } = await import(`${PROJ}/src/data/world.js`);
const { QUEST_CATALOG, meleeCombatLevel } = await import(`${PROJ}/src/data/quests.js`);
NAMES = (await import(`${PROJ}/src/data/items.js`)).ITEM_NAMES;

const world = (o = {}) => {
  mem.clear();
  W = { name: "Tester", me: T(3093, 3243), inv: [], worn: [], bank: new Map, hp: 1, combat: false, xp: { hitpoints: xpFor(10) }, dlg: [], picked: [], log: [], shop: null, bankOpen: false, taken: new Set, unreach: 0,
    rooms: [[2574, 2577, 3331, 3335]], quests: QUEST_CATALOG.map((q) => [q.name, "complete"]), qp: 60, banks: BANKS_2004_LIST.map((b) => b.tile), set: {}, lastAlive: clock, ...o };
  W.npcs = o.npcs ?? NPCS.map((n) => ({ ...n, shop: n.shop && { ...n.shop } }));
};
const levels = (o) => Object.fromEntries(Object.entries(o).map(([s, l]) => [s, xpFor(l)]));
const makeBot = async () => {
  const bot = new MaxPlanner;
  const get = (k, d) => W.set[k] ?? SETTINGS[k]?.default ?? d;
  bot.settings = { bool: (k, d) => !!get(k, d), num: (k, d) => Number(get(k, d)), str: (k, d) => String(get(k, d)) };
  await bot.onStart();
  return bot;
};
const audited = async (extra = {}) => { // a bot that has read its bank, with nothing scheduled
  const bot = await makeBot();
  bot.cachedBankOnly = new Map(W.bank);
  for (const id of W.bank.keys()) bot.idNames.set(id, nameOf(id));
  bot.hasAuditedBankOnce = true;
  bot.syncLiveStockFromCache();
  bot.reported = true;
  bot.needsReaudit = false;
  return Object.assign(bot, extra);
};
const quest = (id) => QUEST_CATALOG.find((q) => q.aioId === id);
const saw = (re) => W.log.filter((l) => re.test(l)).length;

let pass = 0, fail = 0;
const failed = [];
const test = async (name, fn) => {
  if (ONLY && !name.includes(ONLY)) return;
  let why;
  try { why = await fn(); } catch (e) { why = `threw ${e.stack?.split("\n").slice(0, 4).join(" | ")}`; }
  if (why) { fail++; failed.push(name); console.log(`FAIL ${name}: ${why}`); if (ONLY) console.log(W.log.slice(-40).join("\n")); }
  else { pass++; console.log(`ok   ${name}`); if (process.env.SHOW) console.log(W.log.slice(-40).join("\n")); }
};
const runShop = async (bot, id, qty, shop) => {
  bot.mode = "shop";
  bot.activeJob = { type: "shop", id, qty, bought: 0, shop };
  for (let i = 0; i < 80 && bot.activeJob; i++) await bot.runShopJob();
};

// ---- Phase 7 with the real planner state ---------------------------------------------------------
const boss = (o = {}) => ({ peerId: "q", name: "Boss", normName: "boss", at: clock + 1e9, world: 0, meshRole: "quartermaster", side: "east", tile: { x: 3093, z: 3243 }, qmBusy: "", ...o });
const planned = async (o, set) => { world({ xp: levels({ hitpoints: 30, attack: 30, strength: 30, defence: 30, woodcutting: 40, mining: 40, crafting: 20, cooking: 30, smithing: 40 }), ...o, set: set ?? {} }); const bot = await audited(); await bot.refreshPlanFromLocalState(false); return bot; };
const fresh = QUEST_CATALOG.map((q) => [q.name, "not_started"]);
await test("spare: quest items and coins are kept", async () => {
  const bot = await planned({ quests: fresh, bank: new Map([[995, 40000], [960, 10], [1511, 200], [379, 300]]) });
  const s = new Map(bot.meshSurplus());
  const planks = Math.max(...bot.questStatuses.map((x) => x.quest).flatMap((q) => (q.items ?? []).filter((i) => i.id === 960).map((i) => i.qty)));
  return s.get(995) !== 15000 ? `coins ${s.get(995)}` : (s.get(960) ?? 0) > 10 - planks ? `planks ${s.get(960)}` : s.has(379) ? "gives food away" : !(s.get(1511) > 0 && s.get(1511) <= 150) ? `logs ${s.get(1511)}` : "";
});
await test("spare: with every quest done the planks are free", async () => {
  const bot = await planned({ bank: new Map([[960, 10]]) });
  return bot.meshSurplusOf(960) === 10 ? "" : `${bot.meshSurplusOf(960)}`;
});
await test("spare: the best axe stays, a worse one goes", async () => {
  const bot = await planned({ bank: new Map([[1351, 1], [1355, 1]]) }); // bronze, mithril
  return bot.meshSurplusOf(1355) === 0 && bot.meshSurplusOf(1351) === 1 ? "" : `${bot.meshSurplusOf(1355)}/${bot.meshSurplusOf(1351)}`;
});
await test("a free bot takes the job, gathers and has it to spare", async () => {
  const bot = await planned({ bank: new Map([[995, 30000], [1355, 1]]) });
  bot.meshSameWorldPeers = () => [boss({ qmJobs: { [bot.mesh.peerId]: { id: 1511, qty: 20 } } })];
  bot.isActiveQuartermasterLeader = () => false;
  if (!bot.isFreeForQmJob()) return "not free: " + bot.qmBusyReason();
  if (!bot.tryStartQmJob() || bot.activeJob?.id !== 1511) return "no job";
  if (bot.currentMeshGetting().length) return "reports it as its own need";
  for (let i = 0; i < 3; i++) await bot.runGatherJob();
  if (!bot.activeJob?.qmJob) return "job dropped at once";
  W.bank.set(1511, 20); bot.cachedBankOnly.set(1511, 20); bot.syncLiveStockFromCache();
  await bot.runGatherJob();
  return bot.activeJob ? "does not end" : bot.meshSurplusOf(1511) === 20 ? "" : `spare ${bot.meshSurplusOf(1511)}`;
});
await test("a bot with a quest to do gets no job", async () => {
  const bot = await planned({ quests: fresh, qp: 0, bank: new Map([[995, 30000], [1355, 1]]) });
  bot.meshSameWorldPeers = () => [boss({ qmJobs: { [bot.mesh.peerId]: { id: 1511, qty: 20 } } })];
  bot.isActiveQuartermasterLeader = () => false;
  return bot.tryStartQmJob() ? "sent off" : "";
});
await test("starter kit: only new and poor accounts", async () => {
  world({ quests: fresh, qp: 0 }); let bot = await audited(); await bot.refreshPlanFromLocalState(false);
  const a = bot.meshCoinNeed();
  bot.markStarterKit(); const b = bot.meshCoinNeed();
  world({ quests: fresh, xp: levels({ hitpoints: 40, attack: 40, strength: 40 }) }); bot = await audited(); const c = bot.needsStarterKit();
  return a.gp === 1000 && a.food === 10 && b.gp <= 100 && !c ? "" : JSON.stringify([a, b, c]);
});
await test("the next quests' items are published", async () => {
  const bot = await planned({ quests: fresh, qp: 0 });
  const nx = bot.meshNextNeeds();
  if (!bot.shouldPrepQuests()) return "off"; return nx.length > 0 && nx.every(([id, q]) => id > 0 && q > 0) ? "" : JSON.stringify([nx, bot.nextQuests(4)]).slice(0, 700);
});
await test("the heartbeat and bank list hold it all", async () => {
  const bot = await planned({ quests: fresh, qp: 0, bank: new Map([[995, 40000]]) });
  bot.startBotMesh(); const p = bot.buildMeshPresence(); bot.writeMeshBankCache();
  const c = [...mem.entries()].find(([k]) => k.includes("bankcache"))?.[1]; const cache = c && JSON.parse(c); bot.stopBotMesh();
  return typeof p.jobFree === "boolean" && Array.isArray(p.jobNo) && cache?.spare?.length && Array.isArray(cache.next) && cache.coinNeed ? "" : JSON.stringify([p.jobFree, p.jobNo, cache?.spare, cache?.coinNeed]);
});
console.log(`${PROJ}: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
