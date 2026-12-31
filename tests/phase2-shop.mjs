// Runs the real runShopJob in a shop that behaves like the client's Shop.ts and the server's shop.rs2.
// usage: bun phase2-shop.mjs PROJ
import { readFileSync } from "node:fs";
const PROJ = process.argv[2], OBJ = JSON.parse(readFileSync(new URL("./phase2-objs.json", import.meta.url)));
let clock = 1.9e12; Date.now = () => clock; const nm = (id) => OBJ[id][0], st = (id) => !!OBJ[id][1];
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const W = {}; const cnt = (id) => W.inv.get(id) ?? 0, used = () => [...W.inv].reduce((s, [id, n]) => s + (n ? st(id) ? 1 : n : 0), 0), put = (m, id, n) => m.set(id, (m.get(id) ?? 0) + n);
const price = (r) => Math.max(1, Math.floor(Math.max(100, r.sell - Math.max(-5000, Math.min(1000, (r.n - r.base) * r.delta))) * r.cost / 1000));
const buy = (row, n) => { let got = 0; while (row && got < n && row.n > 0 && cnt(995) >= price(row) && (st(row.id) || used() < 28)) { put(W.inv, 995, -price(row)); row.n--; put(W.inv, row.id, 1); got++; } return got; };
const chain = () => { const q = new Proxy({}, { get: (_t, k) => k === "results" ? () => [] : k === "nearest" || k === "first" ? () => null : () => q }); return q; };
const items = () => [...W.inv].filter(([, n]) => n > 0).map(([id, count]) => ({ id, count, name: nm(id) }));
globalThis.__rs2b0t = new Proxy({ apiVersion: 1, Tile, LoopingBot: class { settings = { bool: (_k, d) => d, num: (_k, d) => d, str: (k, d) => (k === "supplyMode" ? "independent" : d) }; log(m) { W.logs.push(m); } on() {} }, defineBot: (x) => x,
  Execution: { noteProgress() {}, delayTicks: async (n) => { clock += 600 * n; }, delayUntil: async (f, ms) => { if (f()) return true; clock += ms; return !!f(); } },
  Skills: { level: () => 40, effective: () => 40, xp: () => 0, hpFraction: () => 1 }, Game: { tile: () => W.me, inCombat: () => false, ingame: () => true, myName: () => "t" },
  Inventory: { items, countById: cnt, free: () => 28 - used(), used, isFull: () => used() >= 28, first: () => null }, Equipment: { items: () => [], contains: () => false }, Trade: { active: () => false }, Bank: { isOpen: () => false },
  Shop: { isOpen: () => W.open, open: async () => (W.open = true), close: async () => { W.open = false; }, stock: () => W.rows.map((r, slot) => ({ name: nm(r.id), count: r.n, slot })), buy: async (name, n) => buy(W.rows.find((r) => nm(r.id).toLowerCase() === name.toLowerCase()), n), buyById: async (id, n) => buy(W.rows.find((r) => r.id === id), n) },
  ChatDialog: { isOpen: () => false }, Quests: { all: () => [], points: () => 0 }, Npcs: { query: chain }, Locs: { query: chain }, GroundItems: { query: chain }, Players: { query: chain }, BANK_LOCATIONS: [], AXES: [], PICKAXES: [], ENT_NPC_IDS: [], WHIRLPOOL_IDS: [], GAS_ROCK_IDS: [] }, { get: (t, k) => t[k] ?? (typeof k === "string" ? (() => null) : undefined), has: () => true });
const { MaxPlanner } = await import(`${PROJ}/src/MaxPlanner.js`); let bad = 0;
async function play(title, wants, coins, rows, { rounds = 6 } = {}) {
  Object.assign(W, { me: new Tile(3205, 3416), inv: new Map([[995, 0]]), logs: [], open: false, rows: rows.map((r) => ({ sell: 1000, delta: 20, base: r.n, ...r })) });
  const bank = new Map([[995, coins]]), bot = new MaxPlanner(); let earned = 0;
  const sync = () => { bot.cachedBankOnly = new Map([...bank].filter(([, n]) => n)); bot.syncLiveStockFromCache(); };
  Object.assign(bot, { canTravelTo: () => true, safeWalkNear: async (t) => { W.me = new Tile(t.x, t.z, t.level); return true; }, meshClaimSpot() {}, saveState() {}, startEarnGoldJob: (gp) => { earned = gp; bot.activeJob = null; }, prepCoinsOnlyAtNearestBank: async (n) => { for (const [id, c] of W.inv) { put(bank, id, c); W.inv.set(id, 0); } n = Math.min(n, bank.get(995)); put(bank, 995, -n); W.inv.set(995, n); sync(); return "ready"; } });
  sync(); let trips = 0; const owned = (id) => (bank.get(id) ?? 0) + cnt(id);
  for (let r = 0; r < rounds; r++) { const need = Object.entries(wants).find(([id, q]) => owned(+id) < q); if (!need) break; const id = +need[0]; if (!bot.startSkillShopJob(id, need[1] - owned(id), "quest")) break; if (!bot.activeJob) break; trips++; for (let i = 0; bot.activeJob && i < 200; i++) await bot.runShopJob(); sync(); }
  const ok = earned || Object.entries(wants).every(([id, q]) => owned(+id) >= q), blocked = bot.sourceFails.size;
  if (!ok || blocked) bad++;
  console.log(`${ok && !blocked ? "PASS" : "FAIL"}  ${title}: ${Object.keys(wants).map((id) => `${owned(+id)}/${wants[id]} of ${id} ${nm(id)}`).join(", ")} in ${trips} trips, ${earned ? `earns ${earned} coins first` : `${(bank.get(995) ?? 0) + cnt(995)} coins left`}, sources blocked ${blocked}`);
}
const gowns = [{ id: 428, n: 3, cost: 5 }, { id: 426, n: 3, cost: 5 }];
await play("both halves of the Priest gown", { 426: 1, 428: 1 }, 500, gowns);
await play("top half when the bottom half is sold out", { 426: 1 }, 500, [{ ...gowns[0], n: 0, base: 3 }, gowns[1]]);
await play("Blurberry special under its other id", { 2028: 1 }, 500, [{ id: 2028, n: 10, cost: 30 }]);
await play("ruby with 1,300 coins", { 1603: 1 }, 1300, [{ id: 1603, n: 1, cost: 1000, sell: 1500 }]);
await play("ruby with 2,000 coins", { 1603: 1 }, 2000, [{ id: 1603, n: 1, cost: 1000, sell: 1500 }]);
await play("300 fire runes", { 554: 300 }, 5000, [{ id: 554, n: 1000, cost: 4, delta: 1 }]);
console.log(bad ? `${bad} failed` : "all passed");
if (bad) process.exitCode = 1;
