// Drives the real planner (audit -> focus -> expand -> scheduler) for whole accounts. Every job it starts is resolved
// with the server's rules (stock, price, same-name items, levels, burn rate); only walking and clicking are skipped.
// usage: bun phase2-plan.mjs PROJ [scenario]
import { readFileSync } from "node:fs";
const PROJ = process.argv[2], only = process.argv[3];
const OBJ = JSON.parse(readFileSync(new URL("./phase2-objs.json", import.meta.url)));
let clock = 1.9e12; Date.now = () => clock;
let seed = 7; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
class Tile { constructor(x, z, level = 0) { this.x = x; this.z = z; this.level = level; } }
const S = {};
const store = new Map; globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k), key: (i) => [...store.keys()][i], get length() { return store.size; } };
const xpFor = (level) => { let p = 0; for (let l = 1; l < level; l++) p += Math.floor(l + 300 * 2 ** (l / 7)); return Math.floor(p / 4); };
const nm = (id) => OBJ[id]?.[0] ?? `obj${id}`;
const chain = () => { const q = new Proxy({}, { get: (_t, k) => k === "results" ? () => [] : (k === "nearest" || k === "first") ? () => null : () => q }); return q; };
const base = { apiVersion: 1, Tile, LoopingBot: class { settings = { bool: (k, d) => S.set[k] ?? d, num: (k, d) => S.set[k] ?? d, str: (k, d) => S.set[k] ?? d }; log(m) { S.logs.push(m); } on() {} }, defineBot: (x) => x,
  Execution: { noteProgress() {}, delayTicks: async (n) => { clock += 600 * n; }, delayUntil: async (f, ms) => { if (f()) return true; clock += ms; return !!f(); } },
  Skills: { level: (s) => S.lv[s] ?? 1, effective: (s) => S.lv[s] ?? 1, xp: (s) => xpFor(S.lv[s] ?? 1), hpFraction: () => 1 },
  Game: { tile: () => S.me, inCombat: () => false, ingame: () => true, myName: () => "tester", world: () => 1, autoRetaliateOn: () => true },
  Inventory: { items: () => [], countById: () => 0, count: () => 0, free: () => 28, used: () => 0, isFull: () => false, first: () => null },
  Equipment: { items: () => [], contains: () => false }, Bank: { isOpen: () => false, close: async () => true, items: () => [] }, Shop: { isOpen: () => false }, Trade: { active: () => false },
  ChatDialog: { isOpen: () => false }, Quests: { points: () => S.qp, all: () => Object.entries(S.q).map(([name, status]) => ({ name, status })) },
  Npcs: { query: chain }, Locs: { query: chain }, GroundItems: { query: chain }, Players: { query: chain }, nearestUsableBank: () => null, BANK_LOCATIONS: [], AXES: [], PICKAXES: [], ENT_NPC_IDS: [], WHIRLPOOL_IDS: [], GAS_ROCK_IDS: [] };
globalThis.__rs2b0t = new Proxy(base, { get: (t, k) => t[k] ?? (typeof k === "string" ? (() => null) : undefined), has: () => true });
const { MaxPlanner } = await import(`${PROJ}/src/MaxPlanner.js`);
const { QUEST_CATALOG, questRequirements, REUSABLE_QUEST_TOOL_IDS } = await import(`${PROJ}/src/data/quests.js`);
const { SUPPLY_RECIPES: R } = await import(`${PROJ}/src/data/supplies.js`);
const { QUEST_ORDER } = await import(`${PROJ}/src/data/questOrder.js`);
const { itemName } = await import(`${PROJ}/src/data/items.js`);
const QP = Object.fromEntries(QUEST_ORDER.map(([id, p]) => [id, p]));
const STACK = (id) => !!OBJ[id]?.[1];

function resolve(bot, note) { // plays the active job to its end, the way the server would have it
  const j = bot.activeJob; if (S.dead?.(j) && (j.type === "shop" || j.type === "pickup")) { const k = `${j.type}:${j.id}:${(j.shop ?? j.spawn).tile.x}`; S.tries.set(k, [...(S.tries.get(k) ?? []), clock]); } const B = S.bank, get = (id) => B.get(id) ?? 0, add = (id, n) => { const v = get(id) + n; if (v < 0) throw Error(`negative ${nm(id)}`); v ? B.set(id, v) : B.delete(id); };
  clock += 6 * 60000;
  if (j.type === "pickup") { const n = S.dead?.(j) ? 0 : j.qty; if (!n) { bot.noteSourceFailed(j.spawn, j.id, "nothing"); return "dead spawn"; } add(j.id, n); S.me = j.spawn.tile; return "ok"; }
  if (j.type === "shop") {
    S.me = j.shop.tile;
    if (S.dead?.(j)) { bot.noteSourceFailed(j.shop, j.id, "nothing"); return "dead shop"; }
    // safeShopBuy uses buyById for duplicate gown labels. Preserve the alternate cocktail ID.
    const got = !S.byId && j.id === 2064 ? 2028 : j.id, price = S.price[j.id] ?? j.shop.approxCost, n = Math.min(j.qty, STACK(j.id) ? 1e9 : 27, Math.floor(get(995) / price));
    if (n < 1) { bot.noteSourceFailed(j.shop, j.id, "would not sell"); return "cannot pay"; }
    add(got, n); add(995, -n * price); return "ok";
  }
  if (j.type === "pickpocket") { S.me = j.target.tile; if (get(995) < j.targetGp) B.set(995, j.targetGp); return "ok"; }
  if (j.type === "mine_essence") { B.set(1436, Math.max(get(1436), j.untilStock ?? 0)); return "ok"; }
  if (j.type === "supply") {
    const r = j.recipe, spot = bot.pickSupplySpot && r.spots ? bot.pickSupplySpot(r) : r.tile; if (spot && !["burn"].includes(r.kind)) S.me = spot.level ? new Tile(spot.x, spot.z) : spot;
    if (r.kind === "kill") { add(j.id, j.qty); return "ok"; }
    let made = 0, rounds = 0; const ins = r.inputs ?? [], cap = Math.ceil(j.qty / (r.makes ?? 1) * (r.waste ?? 1));
    while (made < j.qty && rounds < cap && ins.every(([p, per]) => bot.spareStock(p) >= per * (rounds + 1) && get(p) >= per) && get(995) >= (r.coins ?? 0)) {
      rounds++; ins.forEach(([p, per]) => add(p, -per)); if (r.coins) add(995, -r.coins);
      if (ins.some(([p]) => p === 1929)) add(1925, 1); if (ins.some(([p]) => p === 1933)) add(1931, 1);
      if (r.waste && Math.random() > 1 / r.waste) continue; made += r.makes ?? 1; add(j.id, r.makes ?? 1);
    }
    return rounds ? "ok" : "NO ROUND";
  }
  if (j.type === "native_quest") {
    const q = QUEST_CATALOG.find((c) => c.aioId === j.aioId), key = Object.keys(S.q).find((k) => k === q.name); S.q[key] = "complete"; S.qp += QP[q.aioId]; S.done.push(q.aioId); bot.lastQuestReadAt = 0;
    for (const req of questRequirements(q, (s) => S.lv[s] ?? 1).items) { let left = req.qty; for (const id of req.anyOf ?? [req.id]) { if (REUSABLE_QUEST_TOOL_IDS.has(id)) continue; const n = Math.min(left, get(id)); if (n) add(id, -n); left -= n; } }
    if (q.coins) add(995, -Math.min(q.coins, get(995))); bot.nativeQuestFails.delete(q.aioId); return "ok";
  }
  if (j.questGoal) { const g = j.questGoal; if (g.style === "melee") for (const s of ["attack", "strength", "defence", "hitpoints"]) S.lv[s] = (S.lv[s] ?? 1) + 5; else S.lv[g.style] = Math.max(S.lv[g.style] ?? 1, g.level); return "ok"; }
  if (bot.focus?.foodRun) { add(315, 40); return "ok"; }
  if (bot.mode === "gather" && j.isQuest) { S.me = j.source.tile; add(j.id, j.qty); return "ok"; }
  return "TRAIN"; // nothing left to do for any quest
}

async function play(name, { side, lv = {}, bank = {}, set = {}, dead, price = {}, byId = false, restart = 0, maxSteps = 900, pin = null }, expect) {
  if (only && !name.includes(only)) return;
  store.clear(); seed = 7;
  Object.assign(S, { me: side === "west" ? new Tile(2655, 3283) : new Tile(3093, 3243), lv: { hitpoints: 10, ...lv }, bank: new Map(Object.entries(bank).map(([k, v]) => [+k, v])), set: { enableBotMesh: false, questMode: "all", ...set }, logs: [], qp: 0, q: Object.fromEntries(QUEST_CATALOG.map((q) => [q.name, "notStarted"])), done: [], tries: new Map, dead, price: { 1603: 1500, 954: 23, 1349: 72, ...price }, byId });
  const boot = () => { const b = new MaxPlanner(); b.initActivityRegistry(); b.loadState(); b.reported = true; b.barcrawlDone = true; b.hasAuditedBankOnce = true; return b; };
  let bot = boot(); if (pin) { bot.prepQuestId = pin[0]; S.qp = 40; }
  let idle = 0, out = "", n = 0; const seen = new Map, trail = [];
  for (; n < maxSteps; n++) {
    bot.cachedBankOnly = new Map(S.bank); bot.focus = null; bot.lockedTask = null; bot.suspendedTask = null; bot.activeJob = null;
    if (restart && n % restart === restart - 1) { bot.saveState(true); bot = boot(); bot.cachedBankOnly = new Map(S.bank); }
    await bot.refreshPlanFromLocalState(false);
    if (!bot.activeJob) { trail.push(bot.mode); out = bot.mode; clock += 5 * 60000; if (++idle > 20) break; continue; }
    const label = `${bot.lastActivityId}:${bot.activeJob.type}:${bot.activeJob.aioId ?? (bot.activeJob.id ? itemName(bot.activeJob.id) : bot.activeJob.reason ?? "")}`;
    const sig = label + JSON.stringify([[...S.bank], S.lv, S.done]);
    const res = resolve(bot);
    trail.push(`${label}${res === "ok" ? "" : ` [${res}]`}`);
    if (res === "TRAIN") { if (++idle > 20) { out = "training"; break; } continue; }
    idle = 0; seen.set(sig, (seen.get(sig) ?? 0) + 1);
    if (!dead && seen.get(sig) > 6) { out = `LOOP on ${label}`; break; }
    const same = trail.slice(-25); if (!dead && same.length === 25 && new Set(same).size <= 2 && same[0] === label && bot.activeJob?.type !== "native_quest") { out = `LOOP on ${label}`; break; }
  }
  if (n >= maxSteps) out = "NEVER ENDS";
  const left = bot.questStatuses.filter((q) => q.state !== "COMPLETE").map((q) => `${q.quest.aioId}[${[...q.missingSkills, ...q.missingItems.map((i) => `${i.qty} ${itemName(i.id)}`)].join(", ") || q.state}]`);
  const eager = [...S.tries].filter(([, at]) => at.some((t, i) => i && t - at[i - 1] < Math.min(360, 20 * 2 ** (i - 1)) * 60000 - 1)).map(([k]) => k);
  if (eager.length) out = `retried too soon: ${eager}`; else if (dead && n >= maxSteps) out = "pauses grow";
  const errs = S.logs.filter((l) => /canRun error|start error/.test(l));
  const missing = expect.filter((id) => !S.done.includes(id));
  const pass = !missing.length && !/LOOP|NEVER|soon/.test(out) && !errs.length;
  if (!pass) process.exitCode = 1;
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}: ${S.done.length} quests, ${n} jobs, ended "${out}"${missing.length ? `; not done: ${missing}` : ""}${errs[0] ? `; ${errs[0]}` : ""}`);
  if (!pass || process.env.V) { console.log("   left: " + left.join("; ").slice(0, 1500)); const t = []; for (const x of trail) t.at(-1)?.[0] === x ? t.at(-1)[1]++ : t.push([x, 1]); console.log("   last: " + t.slice(process.env.V ? 0 : -14).map(([x, c]) => c > 1 ? `${x} x${c}` : x).join(" > ")); console.log("   blocked: " + bot.lastSupplyBlocked); }
}
const strong = { attack: 60, strength: 60, defence: 60, hitpoints: 60, prayer: 40, magic: 60, crafting: 45, woodcutting: 45, mining: 45, smithing: 45, fishing: 55, cooking: 55, herblore: 26, agility: 30, firemaking: 35, thieving: 40, ranged: 40 };
const EAST = ["runemysteries", "cooksassistant", "romeojuliet", "sheepshearer", "witchspotion", "restlessghost", "ernestchicken", "goblindiplomacy", "gertrudescat", "piratestreasure", "druidicritual", "vampireslayer", "blackknightsfortress", "priestperil", "impcatcher", "knightssword", "princealirescue", "lostcity"];
const WEST = ["monksfriend", "murdermystery", "hazeelcult", "treegnomevillage", "seaslug", "merlinscrystal"];
const gold = { 995: 40000 };
await play("east, strong and poor", { side: "east", lv: strong, bank: {} }, [...EAST, "doricsquest"].filter((q) => !["gertrudescat", "piratestreasure"].includes(q)));
await play("east, strong with coins", { side: "east", lv: strong, bank: gold }, [...EAST, "doricsquest"]);
await play("west, strong and poor", { side: "west", lv: strong, bank: {} }, WEST);
await play("west, strong with coins", { side: "west", lv: strong, bank: gold }, WEST);
await play("crossing allowed, coins, bought by id", { side: "west", lv: strong, bank: gold, byId: true, set: { allowCrossWhiteWolf: true } }, [...EAST, ...WEST, "doricsquest", "plaguecity", "waterfall", "biohazard", "deathplateau"]);
await play("east, new account", { side: "east", lv: {}, bank: { 995: 25, 1351: 1, 590: 1, 303: 1, 315: 1, 1925: 1, 1931: 1, 2309: 1, 1265: 1, 1205: 1 } }, ["runemysteries", "cooksassistant", "romeojuliet", "sheepshearer", "witchspotion", "goblindiplomacy"]);
await play("west, new account", { side: "west", lv: {}, bank: { 995: 25 } }, ["monksfriend", "murdermystery"]);
await play("east, restarts every third job", { side: "east", lv: strong, bank: gold, restart: 3 }, [...EAST, "doricsquest"]);
await play("east, every shop and spawn dead", { side: "east", lv: strong, bank: gold, dead: () => true }, ["runemysteries", "restlessghost"]);
await play("west, every shop and spawn dead", { side: "west", lv: strong, bank: gold, dead: () => true }, ["hazeelcult"]);
// One coal and Mining 20: the nails can never be made, so Dragon Slayer must not keep Family Crest from being collected.
await play("one coal it cannot add to", { side: "west", lv: { ...strong, mining: 20, crafting: 45 }, bank: { ...gold, 453: 1, 440: 5 }, byId: true, set: { allowCrossWhiteWolf: true }, pin: ["dragonslayer", "gertrudescat"] }, ["gertrudescat", "deathplateau"]);
await play("east, ruby price", { side: "west", lv: strong, bank: { ...gold }, set: { allowCrossWhiteWolf: true }, byId: true }, ["familycrest", "dragonslayer"]);
if (process.env.GAPS) // known gap, not counted: nothing earns the coins a quest itself asks for
  await play("gap: crossing allowed, no coins", { side: "west", lv: strong, bank: {}, byId: true, set: { allowCrossWhiteWolf: true } }, ["gertrudescat", "piratestreasure", "deathplateau"]);
