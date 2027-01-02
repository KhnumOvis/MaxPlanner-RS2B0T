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
const STACK = (id) => id === 995 || id === 2 || (id >= 554 && id <= 566) || id === 314 || id === 313 || (id >= 877 && id <= 892);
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

const item = (i) => ({ id: i.id, count: i.count, name: nameOf(i.id), actions: () => (i.id === 379 ? ["Eat"] : [1155, 1333].includes(i.id) ? ["Wield", "Drop"] : i.id === 2 ? [] : ["Drop"]), useOn: async (loc) => W.onItem?.(i, "use", loc) ?? true, interact: async (op) => { if (W.onItem?.(i, op)) return true; if (op === "Eat") { del(i.id, 1); W.hp = Math.min(1, W.hp + 0.3); } return true; } });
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
const ground = () => [...W.ground?.() ?? [], ...SPAWNS.filter(([, x, z]) => !W.taken.has(`${x},${z}`)).map(([id, x, z]) => ({ id, name: nameOf(id), t: T(x, z), ops: ["Take"], on: () => { if (add(id, 1)) W.taken.add(`${x},${z}`); } }))];

const Execution = {
  noteProgress() { W.lastAlive = clock; }, delay: async (ms) => advance(ms), delayTicks: async (n) => advance(600 * n),
  delayUntil: async (f, ms) => { const end = clock + (ms || 6000); while (true) { if (f()) return true; if (clock >= end) return false; advance(600); } }
};
const walk = async (dest, { radius = 0 } = {}) => {
  if (W.walk) return W.walk(dest, radius);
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
  Npcs: { query: () => query(npcList) }, Locs: { query: () => query(() => W.locs?.() ?? []) }, GroundItems: { query: () => query(ground) }, Players: { query: () => query(() => []) },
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
  const get = (k, d) => W.set[k] ?? (k === "supplyMode" ? "independent" : undefined) ?? SETTINGS[k]?.default ?? d;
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
const closedTunnel = () => QUEST_CATALOG.map((q) => [q.name, q.aioId === "fishingcontest" ? "notStarted" : "complete"]);
const runShop = async (bot, id, qty, shop) => {
  bot.mode = "shop";
  bot.activeJob = { type: "shop", id, qty, bought: 0, shop };
  for (let i = 0; i < 80 && bot.activeJob; i++) await bot.runShopJob();
};

// ---- Phase 0: sellers and spawns ---------------------------------------------------------------
for (const id of [1905, 1907, 1917])
  for (const shop of SHOP_OPTIONS[id])
    await test(`buy ${nameOf(id)} from ${shop.npc} ${shop.tile.x},${shop.tile.z}`, async () => {
      world({ quests: closedTunnel(), bank: new Map([[995, 600000]]), me: T(shop.tile.x + 40, shop.tile.z) });
      const bot = await audited();
      await runShop(bot, id, 3, shop);
      const got = held(id) + (W.bank.get(id) ?? 0);
      return got === 3 ? "" : `got ${got}, picked ${W.picked}`;
    });
for (const spawn of FREE_GROUND_SPAWNS[952])
  await test(`pick up spade at ${spawn.label}`, async () => {
    world({ me: T(spawn.tile.x - 40, spawn.tile.z) });
    const bot = await audited();
    bot.activeJob = { type: "pickup", id: 952, qty: 1, spawn, fails: 0 };
    for (let i = 0; i < 40 && bot.activeJob; i++) await bot.runPickupJob();
    return W.bank.get(952) === 1 ? "" : "no spade";
  });
await test("spade from Edmond's doorstep, 6 tiles off behind a door", async () => {
  world({ me: T(2568, 3333) });
  const bot = await audited();
  bot.activeJob = { type: "pickup", id: 952, qty: 1, spawn: FREE_GROUND_SPAWNS[952][0], fails: 0 };
  for (let i = 0; i < 40 && bot.activeJob; i++) await bot.runPickupJob();
  return W.bank.get(952) === 1 ? "" : `no spade, ${W.unreach} clicks through the wall, blocked=${bot.sourceFails.size}`;
});
await test("pickup with a pack full of cooked food", async () => {
  world({ me: T(2615, 3332), inv: Array.from({ length: 28 }, () => ({ id: 379, count: 1 })) });
  const bot = await audited();
  const spawn = FREE_GROUND_SPAWNS[952][0];
  for (let i = 0; i < 60 && !W.bank.get(952); i++) {
    bot.activeJob ??= { type: "pickup", id: 952, qty: 1, spawn, fails: 0 }; // what the planner does after every re-audit
    await bot.runPickupJob();
  }
  return W.bank.get(952) === 1 ? "" : "never makes room";
});

// ---- Phase 0: failed sources ---------------------------------------------------------------------
await test("a dead shop is left alone, the next is used, also after a restart", async () => {
  world({ bank: new Map([[995, 5000]]), me: T(2950, 3380) });
  W.npcs = W.npcs.filter((n) => n.name !== "Barmaid");
  let bot = await audited();
  const first = SHOP_OPTIONS[1905][0];
  await runShop(bot, 1905, 1, first);
  if (!bot.isSourceBlocked(first, 1905)) return "not blocked";
  if (bot.resolveShopSource(1905)?.npc !== "Tostig") return "next seller not picked";
  bot = await makeBot();
  if (!bot.isSourceBlocked(first, 1905)) return "forgotten after a restart";
  clock += 21 * 60000;
  if (bot.isSourceBlocked(first, 1905)) return "still blocked after 20 min";
  bot.noteSourceFailed(first, 1905, "x");
  clock += 21 * 60000;
  return bot.isSourceBlocked(first, 1905) ? "" : "second hold is not longer";
});
await test("a shop job that stands still for 3 minutes is given up", async () => {
  world({ bank: new Map([[995, 5000]]) });
  const bot = await audited();
  bot.activeJob = { type: "shop", id: 1905, qty: 1, bought: 0, shop: SHOP_OPTIONS[1905][0] };
  bot.isSourceJobStuck(bot.activeJob);
  clock += 181000;
  await bot.runShopJob();
  return !bot.activeJob && bot.sourceFails.size === 1 ? "" : "still going";
});
await test("stop signal passes through a shop job", async () => {
  world({ bank: new Map([[995, 5000]]) });
  const bot = await audited();
  bot.activeJob = { type: "shop", id: 1905, qty: 27, bought: 0, shop: SHOP_OPTIONS[1905][1] };
  W.stopAt = clock + 9000;
  try { for (let i = 0; i < 50 && bot.activeJob; i++) await bot.runShopJob(); } catch (e) { return e.name === "ScriptAborted" ? "" : e.message; }
  return "swallowed";
});
const toolCase = (label, change) => test(`tool shop: ${label}`, async () => {
  world({ me: T(2998, 9840), bank: new Map([[995, 100000]]), inv: [{ id: 1267, count: 1 }], xp: levels({ hitpoints: 30, mining: 45 }) });
  change();
  const bot = await audited();
  bot.activeJob = { type: "gather" };
  for (let i = 0; i < 150; i++) await bot.ensureTool("pickaxe");
  if (!W.trades) return "test never tried the shop";
  return W.trades <= 40 ? "" : `${W.trades} visits in ${150} calls`;
});
await toolCase("rune pickaxe sold out", () => { W.npcs.find((n) => n.name === "Nurmof").shop[1275] = 0; });
await toolCase("costs more than expected", () => { W.price = { 1275: 99999 }; });
await toolCase("shop never opens", () => { W.npcs.find((n) => n.name === "Nurmof").shut = true; });
await test("tool shop: buys the rune pickaxe when it is there", async () => {
  world({ me: T(2998, 9840), bank: new Map([[995, 100000]]), inv: [{ id: 1267, count: 1 }], xp: levels({ hitpoints: 30, mining: 45 }), price: { 1275: 32000 } });
  const bot = await audited();
  bot.activeJob = { type: "gather" };
  for (let i = 0; i < 20 && !held(1275) && !W.worn.includes(1275); i++) await bot.ensureTool("pickaxe");
  return held(1275) + (W.worn.includes(1275) ? 1 : 0) === 1 && bot.sourceFails.size === 0 ? "" : `not bought, blocked=${bot.sourceFails.size}`;
});
const fishCase = (label, change) => test(`fishing shop: ${label}`, async () => {
  world({ me: T(3013, 3230), bank: new Map([[995, 5000]]), xp: levels({ hitpoints: 30, fishing: 45 }) });
  change();
  const bot = await audited();
  bot.activeJob = { type: "gather" };
  let i = 0;
  for (; i < 40 && bot.findFishingVendorFor("Lobster pot"); i++) await bot.ensureFishingGear(["Lobster pot"]);
  return i < 40 ? "" : "keeps going back";
});
await fishCase("lobster pots sold out", () => { W.npcs.find((n) => n.name === "Gerrant").shop[301] = 0; });
await fishCase("shop never opens", () => { W.npcs.find((n) => n.name === "Gerrant").shut = true; });
await test("fishing shop: buys the pot when it is there", async () => {
  world({ me: T(3013, 3230), bank: new Map([[995, 5000]]), xp: levels({ hitpoints: 30, fishing: 45 }) });
  const bot = await audited();
  bot.activeJob = { type: "gather" };
  let ok = false;
  for (let i = 0; i < 10 && !ok; i++) ok = await bot.ensureFishingGear(["Lobster pot"]);
  return ok && held(301) === 1 && bot.sourceFails.size === 0 ? "" : "no pot";
});

// ---- Phase 0: nothing left to earn coins with ----------------------------------------------------
await test("no pickpocket target left: another job starts and is kept", async () => {
  world();
  const bot = await audited();
  bot.pickCoinTarget = () => null;
  const started = bot.startEarnGoldJob(500, "test");
  bot.mode = "combat";
  bot.activeJob = { type: "combat" };
  return bot.needsReaudit ? "the next loop would throw the new job away" : started ? "claims to have started" : "";
});
await test("no pickpocket target left: gear for a quest does not claim to have started", async () => {
  world();
  const bot = await audited();
  bot.pickCoinTarget = () => null;
  return bot.startQuestFightPrep({ quest: quest("fightarena"), short: { kind: "gear", text: "gear" } }) ? "reports a job that does not exist" : "";
});

// ---- Phase 0: ready for the fight ------------------------------------------------------------------
const melee = (l, extra = {}) => levels({ attack: l, strength: l, defence: l, hitpoints: l, prayer: 1, ...extra });
const armed = () => [[1333, 1], [1127, 1], [1079, 1], [1163, 1], [1201, 1], [379, 100], [995, 5000]];
const cb = () => meleeCombatLevel((s) => api.Skills.level(s));
for (const [id, l, want] of [["priestperil", 10, "combat"], ["priestperil", 45, null], ["fightarena", 40, "combat"], ["trollstronghold", 50, "combat"], ["trollstronghold", 70, null]])
  await test(`${id} at level ${l}: ${want ?? "ready"}`, async () => {
    world({ xp: melee(l), bank: new Map(armed()) });
    const bot = await audited();
    const short = bot.questFightShortfall(quest(id));
    return (short?.kind ?? null) === want ? "" : `combat ${cb()}: ${JSON.stringify(short)}`;
  });
await test("no weapon, no armour, no food are each noticed", async () => {
  world({ xp: melee(45), bank: new Map([[995, 5000]]) });
  const bot = await audited();
  if (bot.questFightShortfall(quest("priestperil"))?.kind !== "gear") return "gear";
  W.bank = new Map(armed().filter(([id]) => id !== 379));
  bot.cachedBankOnly = new Map(W.bank);
  bot.syncLiveStockFromCache();
  return bot.questFightShortfall(quest("priestperil"))?.kind === "food" ? "" : "food";
});
await test("Fight Arena, combat 60-69, no teleport out, Magic and runes for the safe spot", async () => {
  world({ xp: melee(54, { magic: 20 }), bank: new Map([...armed(), [554, 2000], [555, 2000], [556, 2000], [557, 2000], [558, 2000]]) });
  const bot = await audited();
  bot.bestAnyTeleportFor = () => null;
  if (cb() < 60 || cb() >= 70) return `test levels wrong: ${cb()}`;
  const short = bot.questFightShortfall(quest("fightarena"));
  return short ? `a weaker account may start, this one may not: ${short.text}` : "";
});
await test("death: more food, then two levels, kept over a restart, cleared when done", async () => {
  world({ xp: melee(60), bank: new Map(armed().map(([id, c]) => [id, id === 379 ? 14 : c])) });
  let bot = await audited();
  const q = quest("vampireslayer");
  if (bot.questFightShortfall(q)) return "not ready to begin with";
  const die = () => { bot.startNativeQuest("vampireslayer"); bot.hear(0, null, "Oh dear you are dead!"); clock += 5000; };
  W.quests.find(([n]) => n === "Vampire Slayer")[1] = "inProgress";
  die();
  if (bot.activeJob || !bot.forceBankAudit) return "job goes on after the death";
  W.bank.set(379, 9); bot.cachedBankOnly = new Map(W.bank); bot.syncLiveStockFromCache();
  if (bot.questFightShortfall(q)?.kind !== "food") return "food not raised";
  W.bank.set(379, 100); bot.cachedBankOnly = new Map(W.bank); bot.syncLiveStockFromCache();
  if (bot.questFightShortfall(q)) return "still held";
  die();
  if (bot.questFightShortfall(q)?.kind !== "combat") return "no extra levels after two";
  bot = await makeBot();
  if (bot.questDeaths.get("vampireslayer")?.count !== 2) return "forgotten";
  await bot.finishNativeQuest({ aioId: "vampireslayer", questName: "x", startedAt: clock }, true);
  return bot.questDeaths.size ? "not cleared" : "";
});

await test("death: the quest really carries more food, other jobs do not", async () => {
  world({ xp: melee(60), bank: new Map(armed()) });
  const bot = await audited();
  W.bankOpen = true;
  const take = async (n) => { W.inv = []; await bot.withdrawFood(n); return held(379); };
  bot.activeJob = { type: "native_quest", aioId: "fightarena" };
  if (await take(14) !== 14) return "without a death";
  bot.questDeaths.set("fightarena", { count: 1, level: 60 });
  const one = await take(14), big = await take(20), none = await take(0);
  bot.activeJob = { type: "combat" };
  const other = await take(14);
  return one === 21 && big === 23 && none === 0 && other === 14 ? "" : `${one}/${big}/${none}/${other}`;
});
await test("spade and ale stay on our side of the mountain", async () => {
  world({ quests: closedTunnel(), me: T(2725, 3490) });
  const bot = await audited();
  if (bot.resolveGroundSpawn(952)?.tile.x !== 2574 || bot.resolveShopSource(1905)) return "west";
  bot.noteSourceFailed(FREE_GROUND_SPAWNS[952][0], 952, "x");
  if (bot.resolveGroundSpawn(952)) return "west bot sent across";
  W.me = T(3093, 3243);
  if (bot.resolveGroundSpawn(952)?.tile.x !== 3120 || !bot.resolveShopSource(1905)) return "east";
  W.me = T(2725, 3490); W.set.allowCrossWhiteWolf = true;
  return bot.resolveShopSource(1905) ? "" : "crossing allowed";
});

await test("Fishing Contest opens the tunnel for western shopping", async () => {
  world({ me: T(2725, 3490), quests: QUEST_CATALOG.map(q => [q.name, "complete"]) });
  const bot = await audited();
  if (!bot.isMountainTunnelOpen() || !bot.resolveShopSource(1905)) return "tunnel route unavailable";
});

// ---- Phase 0: safe stopping points -----------------------------------------------------------------
await test("isMidQuestStep", async () => {
  world();
  const bot = await audited();
  if (bot.isMidQuestStep()) return "without a quest";
  bot.activeJob = { type: "native_quest" };
  const at = (me, o = {}) => { Object.assign(W, { me, combat: false, dlg: [] }, o); return bot.isMidQuestStep(); };
  if (at(T(3093, 3243))) return "at a bank";
  if (!at(T(3093, 3243), { combat: true })) return "fighting at a bank";
  if (!at(T(3093, 3243), { dlg: ["x"] })) return "talking at a bank";
  if (!at(T(3200, 9800))) return "in a dungeon";
  if (!bot.canAcceptQmSyncReason() || bot.canAcceptQmPreempt("a")) return "Quartermaster not refused";
  bot.activeJob = { type: "combat" };
  return at(T(3200, 9800)) ? "ordinary job" : "";
});

// ---- Phase 1 ------------------------------------------------------------------------------------------
const canvas = () => {
  const c = { rects: [], text: [], measureText: (s) => ({ width: s.length * 6.6 }), fillRect: (...r) => c.rects.push(r), fillText: (s, x, y) => c.text.push([s, x, y]), beginPath() {}, rect() {}, clip() {}, save() { c.depth++; }, restore() { c.depth--; }, depth: 0 };
  return c;
};
await test("display over the chat window, setting moves it", async () => {
  world({ xp: melee(40) });
  const bot = await audited();
  bot.status = "x".repeat(200);
  for (let i = 0; i < 90; i++) { W.xp.strength += 10; W.xp.hitpoints += 3; clock += 2000; bot.onPaint(canvas()); }
  const c = canvas();
  bot.onPaint(c);
  if (String(c.rects[0]) !== "0,338,516,115") return `box ${c.rects[0]}`;
  if (c.text.some(([s, x, y]) => x < 0 || x + s.length * 6.6 > 516 || y > 453 || y < 338)) return "text outside the box";
  if (c.depth !== 0) return "clip not undone";
  if (!/^MaxPlanner v\d+\.\d+\.\d+$/.test(c.text[0][0])) return `heading ${c.text[0][0]}`;
  if (!/^\[.*\]: x+…$/.test(c.text[1][0])) return `status ${c.text[1][0]}`;
  if (c.text.filter(([s]) => s.includes("MaxPlanner v")).length !== 1) return "version shown twice";
  if (new Set(c.text.map(([, , y]) => y)).size !== c.text.length) return "lines on top of each other";
  if (!c.text.some(([s]) => /^Strength 40: 18k xp\/h \| \+\S+ xp \| level 41 in/.test(s))) return `no xp line: ${c.text.map(([s]) => s).join(" / ")}`;
  W.set.overlayPosition = "top";
  const top = canvas();
  bot.onPaint(top);
  if (!/^MaxPlanner v\S+ \[.*\]: x+$/.test(top.text[0][0])) return `top title ${top.text[0][0]}`;
  return top.rects[0][1] < 60 ? "" : "setting ignored";
});
await test("display steps aside for a dialogue and comes back to the same place", async () => {
  world({ xp: melee(40) });
  const bot = await audited();
  const paint = () => { const c = canvas(); bot.onPaint(c); return c; };
  const before = JSON.stringify(paint().rects);
  W.dlg = ["Hello.", "Bye."];
  if (paint().rects.length) return "covers the dialogue";
  W.dlg = [];
  clock += 600;
  if (paint().rects.length) return "back between two pages";
  W.dlg = ["Bye."];
  clock += 5000;
  if (paint().rects.length) return "covers the second page";
  W.dlg = [];
  clock += 1199;
  if (paint().rects.length) return "back too early";
  clock += 1;
  if (JSON.stringify(paint().rects) !== before) return "not back in the same place";
  W.dlg = ["Hello."];
  W.set.overlayPosition = "top";
  return paint().rects.length ? "" : "top display hidden too";
});
await test("xp is still counted while the display is hidden", async () => {
  world({ xp: melee(40) });
  const bot = await audited();
  bot.onPaint(canvas());
  W.dlg = ["Hello."];
  for (let i = 0; i < 5; i++) { W.xp.attack += 10; clock += 2000; bot.onPaint(canvas()); }
  return bot.xpMeter.skills.get("attack")?.gained === 50 ? "" : "xp lost";
});
await test("the log is shown while a built-in script runs, and its own display is not", async () => {
  world({ xp: melee(40) });
  const bot = await audited();
  let own = 0;
  bot.mode = "delegate";
  bot.delegate = { scriptName: "X", bot: { onPaint: () => own++ } };
  const c = canvas();
  bot.onPaint(c);
  return own === 0 && /^MaxPlanner v/.test(c.text[0]?.[0]) ? "" : "wrong display";
});
const withPage = async (run) => {
  const saved = [globalThis.document, globalThis.addEventListener, globalThis.removeEventListener, globalThis.rs2b0t];
  let bot;
  globalThis.document = { getElementById: () => ({ getBoundingClientRect: () => ({ left: 0, top: 0, width: 765, height: 503 }), dispatchEvent() {} }) };
  globalThis.addEventListener = globalThis.removeEventListener = () => {};
  const runner = { state: "running", pause() { this.state = "paused"; bot.onPause(); }, resume() { this.state = "running"; bot.onResume(); } };
  globalThis.rs2b0t = { runner };
  try {
    bot = await audited();
    return await run(bot, () => { const c = canvas(); bot.onPaint(c); return c.text.map(([t]) => t); });
  } finally { [globalThis.document, globalThis.addEventListener, globalThis.removeEventListener, globalThis.rs2b0t] = saved; }
};
await test("minimize, show log, and the way out of a pause during a dialogue", async () => {
  world({ xp: melee(40) });
  return withPage(async (bot, paint) => {
    const has = (...want) => { const t = paint(); return want.every((w) => (w[0] === "-" ? !t.includes(w.slice(1)) : t.includes(w))); };
    if (!has("Pause", "Skip", "Minimize", "-Back")) return "log: " + paint().join("/");
    bot.onLogButton("minimize");
    const small = () => has("Show log", "Pause", "Skip", "-Minimize") && paint().filter(Boolean).length === 4 && paint()[0].startsWith("MaxPlanner v");
    if (!small()) return "minimized: " + paint().join("/");
    W.dlg = ["Hello."];
    if (!small() || bot.logControls.areas.some((a) => a.y + a.h > 338)) return "minimized in a dialogue: " + paint().join("/");
    W.dlg = []; clock += 1300; bot.onLogButton("minimize");
    if (!has("Minimize", "Pause") || paint().length < 6) return "log again: " + paint().join("/");
    W.dlg = ["Hello."];
    if (paint().length || bot.logControls.buttons.length || bot.logControls.areas.length) return "covers the dialogue";
    bot.onLogButton("pause");
    if (!has("Resume", "-Show log", "-Minimize") || bot.logControls.areas.some((a) => a.y + a.h > 338)) return "paused in a dialogue: " + paint().join("/");
    bot.onLogButton("pause");
    if (paint().length) return "still there after resume";
    W.dlg = []; clock += 1300; bot.onLogButton("pause");
    return has("Resume", "Paused", "-Pause") ? "" : "paused: " + paint().join("/");
  });
});
await test("skip in the running bot: another task, and the skipped one stays away", async () => {
  world({ xp: { ...melee(30), fishing: xpFor(20), mining: xpFor(20), woodcutting: xpFor(20) }, bank: new Map([[995, 20000], [303, 1], [1265, 1], [1351, 1], [590, 1], [379, 50]]) });
  return withPage(async (bot) => {
    const seen = [];
    for (let round = 0; round < 3; round++) {
      for (let i = 0; i < 40 && !bot.skipKey(); i++) await bot.loop();
      const key = bot.skipKey();
      if (!key) return `no task: ${bot.mode} ${bot.status}`;
      if (seen.includes(key)) return `${key} is back`;
      seen.push(key);
      bot.onLogButton("skip");
      for (let i = 0; i < 40 && bot.skipKey() === key; i++) await bot.loop();
      if (!bot.isSkipped(key)) return `${key} not skipped`;
    }
    console.log("  skipped in turn:", seen.join(", "));
  });
});
await test("skip in the running bot: quests in turn, and back to them when nothing else is left", async () => {
  const open = ["runemysteries", "restlessghost", "sheepshearer"];
  world({ xp: melee(40), set: { questMode: "all", autoTrain: false, autoUtilities: false, autoSolveClues: false }, quests: QUEST_CATALOG.map((q) => [q.name, open.includes(q.aioId) ? "notStarted" : "complete"]), bank: new Map([[995, 20000], [1759, 20], [379, 50]]) });
  return withPage(async (bot) => {
    bot.needsReaudit = true;
    const seen = [], all = [];
    for (let round = 0; round < 5; round++) {
      for (let i = 0; i < 4000 && !bot.skipKey().startsWith("quest:"); i++) await bot.loop();
      const key = bot.skipKey();
      if (!key.startsWith("quest:")) return `round ${round}: no quest, ${bot.mode} ${bot.status} after ${all.join(", ")}`;
      if (key === all.at(-1)) return `${key} straight back after ${all.join(", ")}`;
      all.push(key);
      bot.onLogButton("skip");
      for (let i = 0; i < 40 && bot.skipKey() === key; i++) await bot.loop();
      if (bot.nativeQuestFails.size) return "counted as a failure";
    }
    console.log("  skipped in turn:", all.join(", "));
    return new Set(all.slice(0, 3)).size === 3 ? "" : all.join(", ");
  });
});
await test("xp meter: idle time, quest rewards and login do not count", async () => {
  world({ xp: {} });
  const bot = await audited();
  bot.sampleXp();
  W.xp = melee(40);
  clock += 2000; bot.sampleXp();
  if (bot.xpMeter.skills.size) return "login counted";
  for (let i = 0; i < 60; i++) { W.xp.attack += 10; clock += 2000; bot.sampleXp(); }
  clock += 3600000; W.xp.attack += 10; bot.sampleXp();
  W.xp.attack += 6000; clock += 2000; bot.sampleXp();
  const t = bot.xpMeter.skills.get("attack");
  if (t.gained !== 610 || t.ms > 130000) return JSON.stringify(t);
  clock += 200000;
  return bot.xpLines().length ? "still shown when idle" : "";
});
await test("time to level", async () => {
  world({ xp: { hitpoints: xpFor(10), fishing: xpFor(40) } });
  const bot = await audited();
  bot.sampleXp();
  for (let i = 0; i < 100; i++) { W.xp.fishing += 40; clock += 4000; bot.sampleXp(); }
  const left = xpFor(41) - W.xp.fishing;
  const line = bot.xpLines()[0];
  return left < 0 || new RegExp(`level 41 in ${Math.round(left / 36000 * 60)}m`).test(line) ? "" : line;
});

// ---- Whole loop: the failure reports ---------------------------------------------------------------------
// The planner itself chooses, with the real main loop, from the state in each report.
const playReport = (label, me, need, coins) => test(`report: ${label}`, async () => {
  world({ me, bank: new Map([[995, coins]]), inv: [{ id: 995, count: 103 }] });
  const bot = await audited();
  bot.readyQuestNeeds = new Map([[need, 1]]);
  bot.wantedMap = new Map([[need, 1]]);
  bot.questWantedIds = new Set([need]);
  let worst = 0;
  const until = clock + 30 * 60000;
  await bot.scheduleNextActivity(bot.getSnapshot(true), { includeDelegates: false });
  const kind = bot.activeJob?.type;
  while (clock < until && held(need) + (W.bank.get(need) ?? 0) < 1) {
    if (!bot.activeJob) await bot.scheduleNextActivity(bot.getSnapshot(true), { includeDelegates: false });
    bot.needsReaudit = false;
    await bot.loop();
    worst = Math.max(worst, clock - W.lastAlive);
  }
  if (!held(need) && !W.bank.get(need)) return `not got after 30 min (${kind})`;
  return worst < 600000 ? "" : `stood still for ${worst / 60000} min`;
});
await playReport("Doughfight3 ale at (2956,3371)", T(2956, 3371), 1905, 609315);
await playReport("Doughbrawler ale at (2906,3537)", T(2906, 3537), 1905, 623899);
await playReport("Doughfight2 ale at (2906,3537)", T(2906, 3537), 1905, 601245);
await playReport("Doughfight1 spade at (2565,3330)", T(2565, 3330), 952, 618915);

// ---- Whole loop: does training for a quest ever end? -------------------------------------------------------
const loopCase = (label, setup) => test(`training loop: ${label}`, async () => {
  world({ xp: melee(54), bank: new Map([...armed(), [1917, 1], [2347, 1]]), set: { questMode: "all", autoUtilities: false } });
  const id = setup.id;
  W.quests.find(([n]) => n === quest(id).name)[1] = "notStarted";
  const bot = await audited();
  bot.bestAnyTeleportFor = () => null;
  if (setup.deaths) bot.questDeaths.set(id, { count: setup.deaths, level: cb() });
  bot.needsReaudit = true;
  const trips = () => saw(/^training for /);
  for (let i = 0; i < 60; i++) await bot.loop();
  return trips() <= 2 ? "" : `started the same finished training ${trips()} times: ${W.log.find((l) => /^training for /.test(l))}`;
});
await loopCase("Fight Arena at combat 60-69 without a teleport", { id: "fightarena" });
await loopCase("Vampire Slayer after two deaths", { id: "vampireslayer", deaths: 2 });

const { advanceQuestDialog, sustainQuestHp } = await import(`${PROJ}/src/quests/helpers.js`);
await test("native only: registry and direct aliases", async () => {
  world();
  const b = await audited();
  if (b.activityById.has("aio_quester") || !b.activityById.has("native_quest") || !b.activityById.has("clue_solver"))
    return "unexpected activities";
  const lookedUp = [];
  b.getBuiltinMeta = (name) => { lookedUp.push(name); return null; };
  for (const name of ["AIOQuester", "AioQuester", "Quester", " questER "])
    if (await b.startBuiltin(name)) return "quest delegate started";
  await b.startBuiltin("ClueSolver");
  if (lookedUp.join() !== "ClueSolver") return "unexpected registry access";
});
await test("no healing from a harmful or unknown Eat option", async () => {
  world({ hp: 0.2 });
  const b = await audited();
  const old = api.Inventory.items;
  try {
    api.Inventory.items = () => ["Rock cake", "Nightshade", "Jangerberries", "Raw lobster", "Unknown"].map((name, id) =>
      ({ name, id, actions: () => ["Eat"], interact: () => { throw Error("unsafe Eat"); } }));
    if (b.foodInPack() || await sustainQuestHp(b)) return "unsafe food selected";
  } finally { api.Inventory.items = old; }
});
await test("reserved food: spare, last portion and bank coverage", async () => {
  world({ hp: 0.2 });
  const b = await audited();
  add(379, 2);
  b.questReserved.set(379, 1);
  if (b.foodInPack() !== 1 || !await sustainQuestHp(b)) return "spare unusable";
  if (b.heldFood() || b.foodInPack() || held(379) !== 1) return "last portion at risk";
  b.cachedBankOnly.set(379, 1);
  if (!b.heldFood() || b.foodInPack() !== 1) return "banked reserve ignored";
});
await test("dialogue: repeated unmatched menu stays untouched, known match works", async () => {
  world();
  const b = await audited();
  W.dlg = [menu([["Pay now", []], ["Later", []]])];
  for (let i = 0; i < 5; i++) await advanceQuestDialog(b, [/^Missing$/], { fallbackFirstOption: false });
  if (W.picked.length) return "guessed";
  await advanceQuestDialog(b, [/^Later$/]);
  if (W.picked.join() !== "Later") return "known option missed";
  W.dlg = [menu([["No", []], ["Never mind", []]])];
  await advanceQuestDialog(b, [], { fallbackFirstOption: true });
  if (W.picked.length !== 1) return "picked a refusal";
});
await test("quest holds: readiness, reordered stock, supply and timed recovery", async () => {
  world();
  const b = await audited();
  b.bankStock = new Map([[995, 20], [379, 1]]);
  b.holdNativeQuest("q", "not_ready");
  if (!b.isNativeQuestHeld("q")) return "no initial hold";
  W.xp.attack = xpFor(30);
  if (b.isNativeQuestHeld("q")) return "training ignored";
  b.holdNativeQuest("q", "missing_items");
  b.bankStock = new Map([...b.bankStock].reverse());
  if (!b.isNativeQuestHeld("q")) return "reordering broke hold";
  b.bankStock.set(379, 2);
  if (b.isNativeQuestHeld("q")) return "delivery ignored";
  b.nativeQuestFails.set("q", 12);
  b.holdNativeQuest("q", "step_abort");
  advance(299999);
  if (!b.isNativeQuestHeld("q")) return "retry too early";
  advance(1);
  if (b.isNativeQuestHeld("q")) return "still held after five minutes";
});
// ---- The cannon, by the server's own rules (cannon_setup.rs2, death.rs2) ----
// Set-up at the bot's tile, then the bot stands two tiles off. 2500 ticks after the last part it decays. A death keeps the
// three dearest things, the respawn is in Lumbridge, and the cannon stays where it is.
const cannonWorld = (o = {}) => {
  const NAMES = ["Cannon base", "Cannon stand", "Cannon barrels", "Dwarf MultiCannon"], PARTS = [6, 8, 10, 12];
  const can = { stage: 0, at: null, until: 0, balls: 0, firing: 0, deaths: 0, back: 0, trail: [] };
  let bot;
  const say = (m) => bot.hear(0, "", m);
  world({ xp: Object.fromEntries(["attack", "strength", "defence", "hitpoints", "prayer", "magic", "woodcutting", "fishing", "mining", "smithing", "crafting", "fletching", "cooking", "firemaking", "herblore", "agility", "thieving", "runecraft", "ranged"].map((k) => [k, xpFor(k === "ranged" ? 60 : 99)])),
    // Use explicit custom tile (3113,9838) because named `hillgiants` is gated off as single-way combat.
    set: { useCannon: true, cannonSpot: "3113,9838", questMode: "off", autoUtilities: false, autoSolveClues: false }, me: T(3094, 3493),
    bank: new Map([[6, 1], [8, 1], [10, 1], [12, 1], [2, 900], [379, 200], [995, 500], [861, 1], [884, 2000]]), ...o });
  const flatOut = (t) => T(t.x, t.z > 6400 ? t.z - 6400 : t.z);
  W.walk = async (dest, radius) => { // 0.6 seconds a tile, in short legs so that things can happen on the way
    let left = flat(flatOut(W.me), flatOut(dest));
    const deaths = can.deaths;
    for (; left > 0; left -= 10) { advance(600 * Math.min(10, left)); W.lastAlive = clock; if (can.deaths !== deaths) return false; }
    if (cheb(W.me, dest) > radius) W.me = T(dest.x + (dest.x === can.at?.x + 1 ? 2 : 0), dest.z, dest.level);
    can.trail.push([clock, W.me.x, W.me.z]);
    return true;
  };
  W.locs = () => (can.stage ? [{ name: NAMES[can.stage - 1], t: can.at, ops: can.stage === 4 ? ["Fire", "Pick-up"] : ["Pick-up"], on: (op) => {
    if (op === "Fire") { if (can.balls) can.firing = clock; else say("Your cannon is out of ammo!"); return; }
    if (28 - W.inv.length < can.stage) return say(`You need ${can.stage} free inventory spaces to pick that up.`);
    for (const id of PARTS.slice(0, can.stage)) add(id, 1);
    if (can.balls && (can.lost = can.balls - add(2, can.balls))) Object.assign(can, { pile: W.me, pileFrom: clock + (can.late ?? 0), pileUntil: clock + 120000 });
    Object.assign(can, { stage: 0, balls: 0, firing: 0, back: clock });
    say("You pick up the cannon,");
  } }] : []);
  W.ground = () => (can.lost && clock >= can.pileFrom && clock < can.pileUntil ? [{ id: 2, count: can.lost, name: "Cannonball", t: can.pile, ops: ["Take"], on: () => { can.lost -= add(2, can.lost); } }] : []); // 200 ticks
  W.onItem = (i, op, loc) => {
    if (op === "Drop") { del(i.id, 1); W.dropped = (W.dropped ?? 0) + 1; return true; }
    if (op === "Set-up") { del(6, 1); Object.assign(can, { stage: 1, at: T(W.me.x - 1, W.me.z - 1), centre: W.me, until: clock + 1500000 }); W.me = T(W.me.x + 2, W.me.z + 1); say("You place the cannon base on the ground."); return true; }
    if (op !== "use" || !loc) return false;
    if (i.id === 2) { const n = Math.min(30 - can.balls, held(2)); if (n) { del(2, n); can.balls += n; say(`You load the cannon with ${n} cannonballs.`); } else say("The cannon is already full of ammo."); return true; }
    if (i.id === PARTS[can.stage]) { del(i.id, 1); can.stage++; can.until = clock + 1500000; say(["", "", "You add the stand.", "You add the barrels.", "You add the furnace."][can.stage]); }
    return true;
  };
  W.onTime = () => {
    if (can.stage && clock >= can.until) { can.stage = 0; can.decayed = clock; say("Your cannon has decayed!"); }
    while (can.firing && can.balls && clock - can.firing >= 1200) { can.firing += 1200; can.balls--; W.xp.ranged += 30; }
    if (can.dieAt && clock >= can.dieAt) {
      can.dieAt = 0; can.deaths++; can.diedAt = clock;
      W.inv = []; W.worn = W.worn.slice(0, 3); W.me = T(3222, 3218); W.hp = 1; W.bankOpen = false;
      say("Oh dear you are dead!");
    }
  };
  return { can, start: async (boot = audited) => (bot = await boot()) };
};
const cannonDeath = async (o) => { // sets the cannon up, dies five minutes into it, and looks on until the cannon is back or gone
  const { can, start } = cannonWorld(o);
  const bot = await start();
  bot.needsReaudit = true;
  for (let i = 0; i < 300 && !can.firing; i++) await bot.loop();
  if (!can.firing) return { why: `never fired: ${bot.mode} ${bot.status}` };
  const centre = can.centre, seen = [];
  can.dieAt = clock + 300000;
  while (!can.deaths) await bot.loop();
  can.trail.length = 0;
  const min = () => ((clock - can.diedAt) / 60000).toFixed(1);
  for (let i = 0; i < 20000 && !can.back && !can.decayed; i++) {
    const line = `${bot.mode}: ${bot.status}`;
    if (line !== seen.at(-1)?.[1]) seen.push([min(), line, W.me.x, W.me.z, held(379)]);
    await bot.loop();
  }
  const after = min();
  return { bot, can, centre, seen, after, food: held(379) };
};
await test("the cannon is out and the bot dies: food from a bank on the way, then the cannon", async () => {
  const r = await cannonDeath();
  if (r.why) return r.why;
  if (process.env.SHOW) { console.log(`  cannon at ${r.centre.x},${r.centre.z}`); for (const [m, l, x, z, f] of r.seen.slice(0, 60)) console.log(`  +${m} min at ${x},${z} food ${f} | ${l}`); }
  if (!r.can.back) return `the cannon decayed ${r.after} min after the death, the bot was at ${W.me.x},${W.me.z}: ${r.bot.mode} ${r.bot.status}`;
  console.log(`  cannon back ${r.after} min after the death, ${r.food} food left`);
  const stop = r.can.trail[0];
  // Edgeville: its trapdoor is the way down for a bot without the key to the hut above the giants
  if (stop[1] !== 3094 || stop[2] !== 3493) return `first stop ${stop[1]},${stop[2]}`;
  if (r.can.lost) return `${r.can.lost} cannonballs on the ground`;
  return [6, 8, 10, 12].every((id) => held(id) + (W.bank.get(id) ?? 0) === 1) ? "" : "parts missing";
});
await test("a restart while the cannon is out: straight back to it", async () => {
  const { can, start } = cannonWorld();
  let bot = await start();
  bot.needsReaudit = true;
  for (let i = 0; i < 300 && !can.firing; i++) await bot.loop();
  if (!can.firing) return "never fired";
  const centre = can.centre;
  advance(5000); W.me = T(3185, 3440); W.inv = []; // no last save, and away from it
  bot = await start(makeBot);
  if (bot.cannon.tile?.x !== centre.x || bot.cannon.tile?.z !== centre.z) return `remembers ${JSON.stringify(bot.cannon.tile)}`;
  for (let i = 0; i < 200 && !can.back; i++) await bot.loop();
  if (!can.back) return `not fetched: ${bot.mode} ${bot.status}`;
  await bot.loop();
  return (await start(makeBot)).cannon.placedAt === 0 ? "" : "still counted as out after the pickup";
});
await test("skip breaks off a walk, and nothing is held against the place", async () => {
  world({ me: T(3093, 3243), xp: { ...melee(30), fishing: xpFor(20), mining: xpFor(20), woodcutting: xpFor(20) }, bank: new Map([[995, 20000], [303, 1], [1265, 1], [1351, 1], [590, 1], [379, 50]]) });
  return withPage(async (bot, paint) => {
    let pressed = 0, legs = 0;
    W.walk = async (dest) => { // reads its goal on every step, as the client does
      if (flat(W.me, dest) < 20 && !pressed) { W.me = T(dest.x, dest.z, dest.level); return true; }
      for (let i = 0; i < 100; i++) {
        advance(600); W.lastAlive = clock; legs++;
        if (!pressed && bot.skipKey()) { pressed = clock; bot.onLogButton("skip"); }
        paint();
        if (dest.x === W.me.x && dest.z === W.me.z) return true;
      }
      W.me = T(dest.x, dest.z, dest.level);
      return true;
    };
    for (let i = 0; i < 400 && !pressed; i++) await bot.loop();
    if (!pressed) return `no walk: ${bot.mode} ${bot.status}`;
    const key = bot.skipRequest?.key, blocked = bot.sourceFails.size, walked = legs;
    for (let i = 0; i < 5 && !bot.isSkipped(key); i++) await bot.loop();
    if (!bot.isSkipped(key)) return `${key} goes on`;
    if (clock - pressed > 5000) return `${clock - pressed} ms`;
    if (bot.sourceFails.size !== blocked || bot.errorTelemetrySummary().total) return "counted as a failure";
    return walked === legs ? "" : "walked on";
  });
});
const loadedPickup = async ({ pack, bank = true, helpAt = 0, skip = true, late = 0, ranDry = false }) => { // 17 balls in the cannon, none held
  const { can, start } = cannonWorld();
  return withPage(async (bot, paint) => {
    await start(async () => bot);
    bot.needsReaudit = true;
    for (let i = 0; i < 300 && !can.firing; i++) await bot.loop();
    if (!can.firing) return "never fired";
    can.firing = 0; can.balls = 17; can.late = late; if (ranDry) Object.assign(bot.cannon.msg, { out: bot.cannon.placedAt + 1 }), bot.cannon.ammoAt = clock; W.inv = pack.map((id) => ({ id, count: 1 }));
    if (!bank) { const walk = W.walk; W.walk = async (dest, r) => (W.banks.some((b) => flat(b, dest) < 8) ? (advance(5000), false) : walk(dest, r)); }
    const from = clock, notes = new Set();
    if (skip) bot.onLogButton("skip"); else bot.activeJob.phase = "pickup";
    const job = bot.activeJob;
    for (let i = 0; i < 400 && (can.stage || bot.cannon.spill || bot.activeJob === job); i++) {
      if (helpAt && can.back && clock - can.back > helpAt) W.inv.splice(W.inv.findIndex((x) => x.id === 1631), 1), helpAt = 0;
      await bot.loop();
      paint().filter((t) => /^(Can't|Getting)/.test(t)).forEach((t) => notes.add(t));
    }
    const got = held(2) + (W.bank.get(2) ?? 0) - 400;
    if (process.env.SHOW) console.log(`  cannon ${can.stage ? "still out" : "back"} after ${((can.back - from) / 1000).toFixed(0)} s, balls held ${held(2)}, on the ground ${can.lost ?? 0}, over after ${((clock - from) / 1000).toFixed(0)} s, notes: ${[...notes].join(" / ")}`);
    return { can, balls: held(2), notes: [...notes], got };
  });
};
const LOG = 1511, FOOD = 379, GEM = 1631, gear = (n) => Array(n).fill(1333), logs = (n) => Array(n).fill(LOG);
await test("a loaded cannon and a full pack: the balls come back as well", async () => {
  for (const [name, o, balls] of [
    ["food to drop", { pack: [...logs(20), ...Array(8).fill(FOOD)] }, 17], ["the same without a bank", { pack: [...logs(20), ...Array(8).fill(FOOD)], bank: false }, 17],
    ["four slots, no bank, logs in the pack", { pack: logs(24), bank: false }, 17], ["the same in the cannon's own job", { pack: logs(24), bank: false, skip: false }, 17],
    ["the balls show late", { pack: logs(24), bank: false, late: 2400 }, 17], ["it ran dry once and was filled again", { pack: logs(24), bank: false, ranDry: true }, 17],
    ["four slots, no bank, only gear", { pack: gear(24), bank: false }, 0], ["only gear, room is made later", { pack: [...gear(23), GEM], bank: false, helpAt: 30000 }, 17]]) {
    if (process.env.SHOW) console.log("  " + name);
    const r = await loadedPickup(o);
    if (typeof r === "string") return `${name}: ${r}`;
    if (r.can.stage) return `${name}: the cannon is still out`;
    if (r.balls !== balls && !process.env.SHOW) return `${name}: ${r.balls} balls, ${r.can.lost} on the ground`;
    const kept = W.inv.filter((x) => x.id === 1333).length + (W.bank.get(1333) ?? 0);
    if (kept < o.pack.filter((id) => id === 1333).length) return `${name}: gear was dropped`;
    if (!balls && !r.notes.some((t) => /cannonballs/.test(t))) return `${name}: the player is not told`;
  }
});
console.log(`${PROJ}: ${pass} passed, ${fail} failed${fail ? ` (${failed.join("; ")})` : ""}`);
process.exit(fail ? 1 : 0);
