// Several bots with the real mesh / Quartermaster code trade in one simulated world. Trade rules follow interface_trade/trade.rs2.
// bun phase5-trade.mjs <project> [scenario] [-v]
import { AsyncLocalStorage } from "node:async_hooks";
import { readFileSync, readdirSync } from "node:fs";
const SRC = process.argv[2] + "/src/", only = process.argv[3] && process.argv[3] !== "-v" ? process.argv[3] : null, V = process.argv.includes("-v");
// The bundled snapshot supports offline planner simulations only. It cannot prove
// server tradeability or cover every object definition. The full Content path stays the default.
const pack = {}, rev = {}, O = {};
if (process.env.MP_TRADE_FIXTURE === "1") {
  console.log("Offline object snapshot. Not a server or client test.");
  const rows = JSON.parse(readFileSync(new URL("./phase2-objs.json", import.meta.url)));
  for (const [key, [name, stackable]] of Object.entries(rows)) {
    const id = Number(key);
    const code = /^Cert /i.test(name) ? "cert_" + (id - 1) : key;
    pack[code] = id;
    rev[id] = code;
    O[code] = { name, stackable: stackable ? "yes" : "no" };
  }
} else {
  const C = process.env.CONTENT_ROOT;
  if (!C) throw new Error("Set CONTENT_ROOT to the LostCityRS content directory");
  for (const l of readFileSync(C + "/pack/obj.pack", "utf8").split("\n")) { const [a, b] = l.trim().split("="); if (b) { pack[b] = +a; rev[+a] = b; } }
  { let cur = null; for (const f of readdirSync(C + "/scripts", { recursive: true }).filter((n) => n.endsWith(".obj")).map((n) => C + "/scripts/" + n)) for (const l0 of readFileSync(f, "utf8").split("\n")) { const l = l0.trim(); if (l[0] === "[") O[cur = l.slice(1, l.indexOf("]"))] ??= {}; else if (cur && l.includes("=")) { const i = l.indexOf("="); O[cur][l.slice(0, i)] = l.slice(i + 1); } } }
}
const base = (id) => (rev[id] ?? "").replace(/^cert_/, ""), isNote = (id) => (rev[id] ?? "").startsWith("cert_");
const nameOf = (id) => O[base(id)]?.name ?? "Item" + id, stacks = (id) => isNote(id) || O[base(id)]?.stackable === "yes", tradeable = (id) => O[base(id)]?.tradeable !== "no";
const noteId = (id) => pack["cert_" + base(id)] ?? null;

// ---- virtual clock
let clock = 1e12, seq = 0; const heap = [], als = new AsyncLocalStorage();
Date.now = () => clock;
const at = (ms, fn) => { heap.push({ t: clock + ms, s: seq++, fn }); };
const sleep = (ms) => new Promise((r) => at(ms, r));
globalThis.setInterval = (fn, ms) => { const h = { on: true }, ctx = als.getStore(); const go = () => at(ms, () => { if (!h.on) return; als.run(ctx, fn); go(); }); go(); return h; };
globalThis.clearInterval = (h) => { if (h) h.on = false; };
const realTick = () => new Promise((r) => setImmediate(r));
let R = mulberry(1); function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
Math.random = () => R();

// ---- world
class Tile { constructor(x, z, level = 0) { this.x = x; this.z = z; this.level = level; } }
let P = [], loss = 0, chans = []; const me = () => als.getStore(); const HUB = { x: 2725, z: 3491 };
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
const free = (p) => 28 - p.inv.length;
const add = (inv, id, n, cap = 28) => { if (stacks(id)) { const e = inv.find((i) => i.id === id); if (e) { e.count += n; return n; } if (inv.length >= cap) return 0; inv.push({ id, count: n }); return n; } let k = 0; while (k < n && inv.length < cap) { inv.push({ id, count: 1 }); k++; } return k; };
const del = (inv, id, n) => { let k = 0; for (let i = inv.length - 1; i >= 0 && k < n; i--) if (inv[i].id === id) { const d = Math.min(inv[i].count, n - k); inv[i].count -= d; k += d; if (!inv[i].count) inv.splice(i, 1); } return k; };
const cnt = (inv, id) => inv.filter((i) => i.id === id).reduce((s, i) => s + i.count, 0);
const other = (p) => P.find((q) => q !== p && q.name === p.tr.partner);
const back = (p, lagMs = 0) => { const items = p.tr.offer.splice(0); if (lagMs > 0 && items.length) { (W.inFlight ??= []).push(...items); at(lagMs, () => { for (const i of items) { const k = W.inFlight.indexOf(i); if (k >= 0) W.inFlight.splice(k, 1); add(p.inv, i.id, i.count, 99); } }); return; } for (const i of items) add(p.inv, i.id, i.count, 99); };
function closeTrade(p, backLagMs = 0) { const q = other(p); back(p, backLagMs); p.tr.gap = false; if (q) q.tr.gap = false; p.tr.screen = null; p.tr.partner = null; if (q && q.tr.partner === p.name) { q.tr.partner = null; back(q, backLagMs); q.tr.screen = null; q.mes.push("Other player declined trade."); } }
const space = (from, to) => { let s = free(to); for (const i of from.tr.offer) if (!(stacks(i.id) && cnt(to.inv, i.id) > 0) && --s < 0) return false; return true; };
// How slow the game is: W.lag = milliseconds until the server has a click and until the bot sees an answer, W.jit = how much longer than
// asked a tab in the background sleeps, at most. Without both everything happens at once.
const slowTab = () => (W.jit ? Math.floor(R() * W.jit) : 0);
const step = async (n = 1) => { await sleep(n * 600 + slowTab()); };
const watchScreen = (p) => { let s = p.tr.screen; p.tr.hist = [{ t: 0, s }]; Object.defineProperty(p.tr, "screen", { configurable: true, get: () => s, set: (v) => { if (v !== s) p.tr.hist.push({ t: clock, s: v }); s = v; } }); };
// What the server writes into the chat box reaches the script as well. W.mute: not this time.
const hearMessages = (p) => { p.mes.push = (text) => { Array.prototype.push.call(p.mes, text); if (!W.mute) at(W.lag ?? 0, () => als.run(p, () => { for (const cb of [...p.heard ?? []]) cb({ type: 0, username: null, text }); })); return p.mes.length; }; };
const shownScreen = (p) => { if (!W.lag || !p.tr.hist) return p.tr.screen; for (let i = p.tr.hist.length - 1; i >= 0; i--) if (p.tr.hist[i].t <= clock - W.lag) return p.tr.hist[i].s; return null; };
const netOk = () => me().online;
const snapOffer = (p) => { if (!W.theirOfferLagMs) return; const h = (W.theirHist ??= new Map()); let arr = h.get(p.name); if (!arr) h.set(p.name, arr = []); arr.push({ t: clock, items: p.tr.offer.map(view) }); if (arr.length > 40) arr.shift(); };
const laggedOffer = (q) => { const arr = W.theirHist?.get(q.name); if (!W.theirOfferLagMs || !arr?.length) return q.tr.offer.map(view); const cutoff = clock - W.theirOfferLagMs; let pick = arr[0]; for (const e of arr) { if (e.t <= cutoff) pick = e; else break; } return pick.items.map((x) => ({ ...x })); };
const junk = (n = 1) => [{ id: 1511, count: n, name: "Logs", ops: [], actions: () => [], interact: async () => false }], onConfirm = () => me().tr.screen === "confirm";
const Trade = {
  onOfferScreen: () => shownScreen(me()) === "offer", onConfirmScreen: () => !W.blink?.(me()) && shownScreen(me()) === "confirm", active: () => !W.blink?.(me()) && !!shownScreen(me()),
  partner: () => (W.badConfirm && onConfirm() ? "Are you sure you want to make this trade?" : W.namelessConfirm && onConfirm() ? null : me().tr.label), myOffer: () => (W.badConfirm && onConfirm() ? junk(3) : me().tr.blank ? [] : me().tr.offer.map(view)), theirOffer: () => { if (W.badConfirm && onConfirm()) return junk(); if (me().tr.blank) return []; if (W.wrongLook?.left > 0 && me().name === W.wrongLook.who && me().tr.screen === "offer") { W.wrongLook.left--; return [view({ id: 1511, count: 1 })]; } const q = other(me()); if (!q || q.tr.partner !== me().name) return []; const rows = W.theirOfferLagMs ? laggedOffer(q) : q.tr.offer.map(view); if (W.theirOfferPlaceholders && rows.length) rows.push({ id: -1, count: 0, name: "Absolutely nothing!", ops: [], actions: () => [], interact: async () => false }); return rows; },
  // As in the game: a click takes its time, is handled in the next tick, and closes the window that is open by then.
  request: async (nm) => { (W.asks ??= {})[me().name] = (W.asks[me().name] ?? 0) + 1; if (!W.lag && !W.lateClick) return Trade.ask(nm); const p = me(); const ms = W.lateClick?.(p) ?? W.lag; at(ms + 600 - ((clock + ms) % 600), () => { if (p.tr.screen) { W.lateClosed = (W.lateClosed ?? 0) + 1; closeTrade(p); } else if (p.online) als.run(p, () => Trade.ask(nm, true)); }); await step(); return true; },
  ask: async (nm, now) => { const p = me(), q = P.find((x) => x.name === nm && x.online); if (!now) await step(); if (W.tradeFault?.request?.(p, nm) === false) return false; if (!q || !netOk() || cheb(p.t, q.t) > 14) return false; p.bankOpen = false;
    if (q.tr.screen || q.bankOpen || q.dialog) { p.mes.push(nm + " is busy at the moment."); return true; }
    if (p.tr.screen) return true; p.tr.partner = nm;
    if (q.tr.partner === p.name && p.tr.st === "received") { for (const [a, b] of [[p, q], [q, p]]) { a.tr.screen = "offer"; a.tr.label = "Trading With: " + b.name; a.tr.label = b.name; a.tr.st = "reset"; a.tr.offer = []; snapOffer(a); } W.opened++; } else q.tr.st = "received"; return true; },
  offerAll: async (nm, pick) => { const p = me(); if (p.tr.screen !== "offer") return false; if (W.tradeFault?.offer?.(p, nm, 1e9) === false) return false; const it = p.inv.filter((i) => nameOf(i.id).toLowerCase() === nm.toLowerCase()).find(pick ?? (() => true)); if (!it) return false; await step(); return put(p, it.id, 1e9); },
  offer: async (nm, n, pick) => { const p = me(); if (p.tr.screen !== "offer") return false; if (W.tradeFault?.offer?.(p, nm, n) === false) return false; const it = p.inv.filter((i) => nameOf(i.id).toLowerCase() === nm.toLowerCase()).find(pick ?? (() => true)); if (!it) return false; await step(2); put(p, it.id, n); return Execution.delayUntil(() => Trade.myOffer().reduce((s, o) => s + o.count, 0) >= n, 4000); },
  removeAll: async () => { const p = me(); await step(); back(p); snapOffer(p); touched(p); return true; },
  accept: async () => { const p = me(); const scr = p.tr.screen; const hang = W.tradeFault?.acceptHang?.(p, scr); if (hang) { await sleep(hang); return false; } await step(); if (W.slowAccept?.(p, scr)) return false; if (!p.online || p.tr.screen !== scr || !scr) return true; const q = other(p);
    if (scr === "offer") { p.tr.st = "accept"; if (q?.tr.st === "accept") { if (!space(p, q) || !space(q, p)) { W.noSpace++; closeTrade(p); return true; } for (const x of [p, q]) { if (W.blankMs) x.tr.blank = true; else x.tr.screen = null; x.tr.gap = true; x.tr.st = "none"; } // as in the real client: no window between the two screens
      at(W.blankMs ?? W.gapMs ?? 700 + (W.opened % 3) * 600, () => { if (p.online && q.online && p.tr.gap && q.tr.gap) for (const x of [p, q]) { x.tr.screen = "confirm"; x.tr.confirmAt = clock; x.tr.blank = false; } for (const x of [p, q]) x.tr.gap = false; }); } }
    else { p.tr.st = "confirm"; W.onConfirm?.(p, q); if (p.tr.screen !== "confirm") return true; if (q?.tr.st === "confirm") { for (const [a, b] of [[p, q], [q, p]]) for (const i of a.tr.offer.splice(0)) { if (W.delayInvMs > 0) { (W.inFlight ??= []).push(i); at(W.delayInvMs, () => { const k = W.inFlight.indexOf(i); if (k >= 0) W.inFlight.splice(k, 1); add(b.inv, i.id, i.count, 99); if (b.inv.length > 28) W.bad.push("overfull"); }); } else { add(b.inv, i.id, i.count, 99); if (b.inv.length > 28) W.bad.push("overfull"); } (W.moveTimes ??= []).push(clock-W.t0); W.moves.push([a.name, b.name, i.id, i.count]); } for (const x of [p, q]) { x.tr.screen = null; x.tr.partner = null; x.mes.push("Accepted trade."); } } }
    return true; },
  decline: async () => { await step(); if (me().tr.screen) closeTrade(me()); } };
const touched = (p) => { p.tr.st = "reset"; const q = other(p); if (q) q.tr.st = "reset"; };
const put = (p, id, n) => { if (!p.online || p.tr.screen !== "offer") return false; if (!tradeable(id)) { p.mes.push("You can't trade this item."); return true; } const k = Math.min(n, cnt(p.inv, id)); del(p.inv, id, k); add(p.tr.offer, id, k); snapOffer(p); touched(p); W.onOffer?.(p); return true; };
const view = (i) => ({ id: i.id, count: i.count, name: nameOf(i.id), ops: [], actions: () => [], interact: async () => { await step(); return false; } });
const nearBank = (p) => BANKS.some((b) => cheb(p.t, b.tile) <= 6) || cheb(p.t, HUB) <= 6 || cheb(p.t, p.home) <= 6;
const Bank = { isOpen: () => me().bankOpen, items: () => [...me().bank].filter(([, n]) => n > 0).map(([id, n]) => ({ ...view({ id, count: n }) })), waitReady: async () => (W.bankFault?.waitReady?.(me()) === false ? false : true), close: async () => { await step(); me().bankOpen = false; }, setNoteMode: async (b) => { if (W.bankFault?.setNoteMode?.(me(), b) === false) return false; me().note = b; return true; },
  depositAllMatching: async (f) => { const p = me(); await step(); if (!p.bankOpen) return; for (const i of [...p.inv]) if (f(view(i))) { const b = isNote(i.id) ? pack[base(i.id)] : i.id; p.bank.set(b, (p.bank.get(b) ?? 0) + i.count); p.inv.splice(p.inv.indexOf(i), 1); } },
  withdrawXById: async (id, n) => { const p = me(); await step(2); if (!p.bankOpen) return false; const cap = W.bankFault?.withdrawShort?.(p, id, n); if (cap === false) return false; const want = typeof cap === "number" ? Math.min(n, cap) : n; const as = p.note && noteId(id) ? noteId(id) : id; const k = add(p.inv, as, Math.min(want, p.bank.get(id) ?? 0)); p.bank.set(id, (p.bank.get(id) ?? 0) - k); return true; }, withdrawById: async () => false };
const Execution = { noteProgress() {}, delay: (ms) => sleep(ms + slowTab()), delayTicks: (n) => sleep(600 * n + slowTab()), delayUntil: async (f, ms) => { const end = clock + ms; while (!f()) { if (clock >= end) return false; await sleep(300 + slowTab()); } return true; } };
const pl = (q) => ({ name: q.name, index: P.indexOf(q), tile: () => q.t });
const Players = { query: () => { let r = P.filter((q) => q !== me() && q.online); const o = { within: (d) => { r = r.filter((q) => cheb(q.t, me().t) <= d); return o; }, name: (n) => { r = r.filter((q) => q.name === n); return o; }, where: (f) => { r = r.filter((q) => f(pl(q))); return o; }, first: () => (r[0] ? pl(r[0]) : null), results: () => r.map(pl), nearest: () => (r[0] ? pl(r[0]) : null) }; return o; } };
const seen = new Set();
globalThis.__rs2b0t = new Proxy({ apiVersion: 1, Tile, Execution, Trade, Bank, Players,
  Banking: { open: async () => { const p = me(); await step(2); if (!nearBank(p) || p.tr.screen || !p.online || p.bankBroken) return false; p.bankOpen = true; return true; } },
  Game: { tile: () => (me().online ? new Tile(me().t.x, me().t.z) : null), ingame: () => me().online, inCombat: () => me().combat, tick: () => 0 },
  Skills: { hpFraction: () => me().hp, level: () => me().level ?? 20, effective: () => 20, xp: () => 5000 },
  Inventory: { items: () => me().inv.map(view), countById: (id) => cnt(me().inv, id), free: () => free(me()), used: () => me().inv.length, isFull: () => free(me()) < 1, count: () => 0 },
  Equipment: { items: () => [], contains: () => false }, Shop: { isOpen: () => false }, ChatDialog: { isOpen: () => me().dialog, canContinue: () => me().dialog === "message", continue: async () => { await step(); me().dialog = false; return true; }, options: () => [], texts: () => [] },
  depositAllExcept: (k) => (i) => !k.some((x) => x.toLowerCase() === i.name.toLowerCase()), withdrawOp: () => null, reader: { tradeConfirmReady: () => !W.neverReady && (!W.confirmReadyDelayMs || clock - (me().tr.confirmAt ?? 0) >= W.confirmReadyDelayMs), tradeConfirmOffers: () => { if (W.badConfirm) return { mine: junk(3), theirs: junk() }; if (W.emptyConfirm) return { mine: [], theirs: [] }; const fmt = (xs) => (W.confirmTextOnly ? xs.map((x) => ({ name: `${x.name} x${x.count}`, count: x.count })) : xs); return { mine: fmt(Trade.myOffer()), theirs: fmt(Trade.theirOffer()) }; } },
  Reachability: { canReach: () => true, canStep: () => true, walkable: () => true, probeable: () => true }, Traversal: { walkResilient: async (d, o) => { for (let i = 0; i < 60 && cheb(me().t, d) > (o?.radius ?? 1); i++) { me().t = { x: me().t.x + Math.sign(d.x - me().t.x), z: me().t.z + Math.sign(d.z - me().t.z) }; await step(); } return true; } },
  Quests: { points: () => me()?.qp ?? 0, isComplete: () => false }, SettingsStore: { onChange: () => () => {} }, LoopingBot: class { constructor() { this.status = ""; } log(m) { me().logs.push(m); } }, defineBot: (x) => x, events: { on(what, cb) { const p = me(); if (what !== "chat.message" || !p) return () => {}; (p.heard ??= new Set()).add(cb); return () => p.heard.delete(cb); } }, ENT_NPC_IDS: [], WHIRLPOOL_IDS: [], GAS_ROCK_IDS: [], BANK_LOCATIONS: [], PICKAXES: [], AXES: [] },
  { get: (t, k) => t[k] ?? (typeof k === "string" ? (...a) => { seen.add(k); return null; } : undefined), has: () => true });
const store = new Map(); globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { if (W?.refuse?.(k)) throw Object.assign(Error("quota"), { name: "QuotaExceededError" }); store.set(k, v); }, removeItem: (k) => store.delete(k), key: (i) => [...store.keys()][i] ?? null, get length() { return store.size; } };
globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
globalThis.rs2b0t = { get world() { return me()?.world ?? 0; } };
globalThis.BroadcastChannel = class { constructor(n) { if (W.noBroadcast) throw new Error("disabled"); this.n = n; this.p = me(); chans.push(this); } postMessage(m) { const from = this.p, d = structuredClone(m); W.pk[d.type] = (W.pk[d.type] ?? 0) + 1; for (const c of chans) if (c !== this && c.n === this.n) { if (R() < loss || W.drop?.(d, c.p)) continue; const j = W.busJitter; const sendOnce = () => { const delay = j ? j.min + Math.floor(R() * (j.max - j.min + 1)) : 20; at(delay, () => als.run(c.p, () => c.onmessage?.({ data: structuredClone(d) }))); }; sendOnce(); if (j && R() < (j.dup ?? 0)) sendOnce(); } void from; } close() { chans = chans.filter((c) => c !== this); } };

let W; const { BANKS_2004_LIST: BANKS } = await import(SRC + "data/world.js"); const sideOf = (t) => (t.x > 2760 && t.x < 2960 && t.z < 3240 && t.z > 2890 ? "karamja" : t.x < 2850 ? "west" : "east"); const factory = (await import(SRC + "MaxPlanner.js")).MaxPlanner;
const mk = (name, o = {}) => ({ name, t: { x: o.x ?? 2745, z: 3480 }, home: { x: o.x ?? 2745, z: 3480 }, inv: (o.inv ?? []).map((i) => ({ ...i })), bank: new Map(Object.entries(o.bank ?? {}).map(([k, v]) => [+k, v])), wants: o.wants ?? {}, tr: { partner: null, st: "none", offer: [], screen: null, label: "" }, online: true, combat: false, hp: 1, mes: [], logs: [], bankOpen: false, work: 0, dialog: false, ...o.extra });
function boot(p) {
  als.run(p, () => { const b = new factory(); p.bot = b; const set = { enableBotMesh: true, quartermasterName: "Boss", ...W.set, ...(p.set ?? {}) };
    b.settings = { bool: (k, d) => (typeof set[k] === "boolean" ? set[k] : d), num: (k, d) => (k === "fleetSize" ? set.fleetSize ?? 0 : typeof set[k] === "number" ? set[k] : d), str: (k, d) => set[k] ?? d, list: (k, d) => d ?? [] };
    b.log = (m) => { p.logs.push(`${Math.round((clock - W.t0) / 1000)}s ${m}`); if (V) console.log(`${String(Math.round((clock - W.t0) / 1000)).padStart(5)} ${p.name}: ${m}`); };
    b.recordError = (k, e) => { W.bad.push(`${p.name} ${k}: ${e.message}`); }; b.getMyName = () => p.name; b.isSkillDisabled = () => true; b.canRunBankSorterForQmSync = () => false; at(1, () => als.run(p, () => { for (const f of p.setup ?? []) f(b); }));
    b.readQuestLog = async () => new Map([["x", "done"]]); b.questMap = new Map([["x", "done"]]); b.buildMeshQuestsSnapshot = () => ({}); b.computeGearNeedsForAccount = () => []; b.pickQuartermasterStandbyJob = () => null; b.suspendTaskForQuartermaster = () => {}; b.currentMeshSpotKey = () => ""; if (!W.realState) b.saveState = () => b.closeAppliedLedger(); else if (W.restart) b.loadState(); else if (p.name === "Boss") { b.fleetStock.set(590, 1); b.fleetStock.set(960, 5); b.saveState(true); } b.disembarkShipIfNeeded = async () => {}; b.descendUpperFloorIfNeeded = async () => {}; b.resolveQmShopSource = () => null; b.isMidQuestStep = () => !!p.quest;
    Object.defineProperty(b, "readyQuestNeeds", { get: () => new Map(b.buildMeshReadyQuestNeeds()), set() {} }); b.buildMeshReadyQuestNeeds = () => Object.entries(p.wants).map(([id, n]) => [+id, n - (p.bank.get(+id) ?? 0) - cnt(p.inv, +id) - (noteId(+id) ? cnt(p.inv, noteId(+id)) : 0)]).filter(([, n]) => n > 0);
    const walk = async (d, r) => { for (let i = 0; i < (p.longStep ?? 25) && cheb(p.t, d) > r; i++) { if (p.stuck) return false; p.t = { x: p.t.x + 2 * Math.sign(d.x - p.t.x) * (Math.abs(d.x - p.t.x) > 1 ? 1 : .5), z: p.t.z + 2 * Math.sign(d.z - p.t.z) * (Math.abs(d.z - p.t.z) > 1 ? 1 : .5) }; await step(); } return cheb(p.t, d) <= r; };
    b.stepTravelToSeersHub = async () => sideOf(p.t) !== "west" ? await b.crossMountainViaBoatBridge("west") : (p.stuck ? (await step(3), "failed") : (await walk(HUB, 3)) ? "arrived" : "in_progress"); b.safeWalkNear = async (d, r) => (p.stuck || W.wall?.(p, d) ? (await step(5), false) : sideOf(p.t) !== sideOf(d) ? (W.bad.push(`${p.name} walked over the mountain`), false) : walk(d, r)); const sameSide = () => BANKS.filter((k) => k.side === sideOf(p.t) && !["gnomeSouth", "grandTree", "zanaris", "canifis", "shiloVillage", "fishingGuild"].includes(k.key)).sort((x, y) => cheb(p.t, x.tile) - cheb(p.t, y.tile))[0] ?? null;
    b.resolveNearestBank = () => sameSide(); b.walkToNearestBank = async () => nearBank(p) || walk((sameSide() ?? { tile: p.home }).tile, 3);
    b.isMountainTunnelOpen = () => !!p.fc; b.crossMountainViaBoatBridge = async (to) => { if (sideOf(p.t) === to) return "arrived"; if (p.fc) { if (p.noTunnel) { await step(5); return "failed"; } const [from, out] = to === "west" ? [{ x: 2876, z: 3482 }, { x: 2820, z: 3486 }] : [{ x: 2820, z: 3486 }, { x: 2893, z: 3462 }]; if (!await walk(from, 2)) return "in_progress"; await step(32); p.tunnel = (p.tunnel ?? 0) + 1; p.t = { ...out }; return "arrived"; } if (W.longBoat) { if (!await walk(to === "west" ? { x: 3029, z: 3217 } : { x: 2683, z: 3271 }, 3)) return "in_progress"; await step(100); } if (p.noBoat) { await step(5); return "failed"; } if (W.fares) { const have = cnt(p.inv, 995), bank = p.bank.get(995) ?? 0; if (have + bank < 60) { p.stranded = 1; await step(5); return "failed"; } const inv = Math.min(60, have); if (inv) del(p.inv, 995, inv); p.bank.set(995, bank - (60 - inv)); W.injected = 1; } await step(100); p.crossed = (p.crossed ?? 0) + 1; p.t = to === "west" ? { x: 2683, z: 3271 } : { x: 3029, z: 3217 }; return "in_progress"; };
    b.stepTravelToKaramja = async () => { if (sideOf(p.t) === "karamja") return "arrived"; await step(60); if (cnt(p.inv, 995) < 30) return "failed"; del(p.inv, 995, 30); W.injected = 1; p.t = { x: 2900, z: 3150 }; return "in_progress"; };
    b.liveQuestStatusByAioId = () => "in_progress"; b.questFightShortfall = () => (p.foodShort && !W.fed?.(p) ? { kind: "food", missing: p.foodShort } : null);
    b.refreshPlanFromLocalState = async () => { b.needsReaudit = false; b.questStatuses = [{ quest: { aioId: "q", name: "Q" }, missingItems: b.buildMeshReadyQuestNeeds().map(([id, qty]) => ({ id, qty })) }]; }; b.isAtTradingHub = () => cheb(p.t, HUB) <= 8; b.captureCurrentTaskState = () => null; }); }
async function life(p) { const b = p.bot; while (p.run) { try { if (!p.online) { await step(5); continue; } await b.meshTick(); if (p.scriptGone) { await step(5); continue; }
      if (b.meshTransfer) await b.runMeshTransferJob(); else if (b.mesh.pendingBankSync) await b.runMeshBankSyncJob(); else if (b.qmSession) await b.runQuartermasterJob(); else if (b.resupply && await b.runResupplyWait()) { p.waited = (p.waited ?? 0) + 1; } else { if (b.tryStartQmJob?.() || b.activeJob?.qmJob) { p.jobs = (p.jobs ?? 0) + 1; const j = b.activeJob; await step(40); if (j?.qmJob && b.activeJob === j) { if (!p.lazy) { const earned = j.type === "pickpocket" ? Math.max(0, (j.targetGp ?? 0) - ((p.bank.get(995) ?? 0) + cnt(p.inv, 995))) : j.qty; if (earned > 0) { p.bank.set(j.type === "pickpocket" ? 995 : j.id, (p.bank.get(j.type === "pickpocket" ? 995 : j.id) ?? 0) + earned); W.injected = 1; } } await b.openBankReady(); await b.closeBankAndSync(); b.activeJob = null; } continue; } if (p.idle && await p.idle(b, p)) continue;  if (Trade.active()) await Trade.decline(); if (b.forceBankAudit && !nearBank(p) && !p.stuck) await b.walkToNearestBank(); if ((b.forceBankAudit || !b.hasAuditedBankOnce) && nearBank(p)) { b.forceBankAudit = false; await b.openBankReady(); await b.closeBankAndSync(); } p.work++; await step(p.longWork ?? 2); } } catch (e) { W.bad.push(`${p.name} THROW ${e.stack.split("\n").slice(0, 3).join(" | ")}`); await step(5); } await sleep(50); } }
async function sim(name, setup, ms, check) {
  if (only && !name.includes(only)) return; heap.length = 0; store.clear(); chans = []; loss = 0; P = []; W = { opened: 0, noSpace: 0, moves: [], bad: [], pk: {}, set: {}, t0: clock, lag: +(process.env.MP_LAG ?? 0), jit: +(process.env.MP_JIT ?? 0) }; R = mulberry(+(process.env.SEED ?? 7));
  setup(); const start = new Map(); const tot = () => { const m = new Map(); for (const p of P) { for (const [id, n] of p.bank) m.set(id, (m.get(id) ?? 0) + n); for (const i of [...p.inv, ...p.tr.offer]) { const id = isNote(i.id) ? pack[base(i.id)] : i.id; m.set(id, (m.get(id) ?? 0) + i.count); } } for (const i of W.inFlight ?? []) { const id = isNote(i.id) ? pack[base(i.id)] : i.id; m.set(id, (m.get(id) ?? 0) + i.count); } return m; }; for (const [k, v] of tot()) start.set(k, v);
  P.forEach((p, i) => { hearMessages(p); watchScreen(p); boot(p); p.run = true; at(i * 100, () => als.run(p, () => { life(p); })); });
  const end = clock + ms; let guard = 0; while (heap.length && clock < end && guard++ < 3e6) { heap.sort((a, b) => a.t - b.t || a.s - b.s); const e = heap.shift(); clock = Math.max(clock, e.t); e.fn(); await realTick(); W.every?.((clock - W.t0) / 1000); }
  P.forEach((p) => { p.run = false; }); const now = tot(); const lost = [...new Set([...start.keys(), ...now.keys()])].filter((k) => (start.get(k) ?? 0) !== (now.get(k) ?? 0)); const extra = W.injected ?? 0;
  if (!extra && lost.length) W.bad.push("items lost/duplicated: " + lost.map((k) => `${nameOf(k)} ${start.get(k)}->${now.get(k)}`)); let msg; try { msg = check(); } catch (e) { msg = e.stack; } const fails = [msg, ...new Set(W.bad)].filter(Boolean);
  if (process.env.MP_PHASE_A && name.startsWith("A/")) {
    const storage = [...store].reduce((n,[k,v])=> n+Buffer.byteLength(k+v),0);
    console.log(JSON.stringify({name, elapsedMs:clock-W.t0,storage,moveTimes:W.moveTimes,moves:W.moves,opened:W.opened,
      polls:W.pk.QM_ASK_FREE??0,pings:W.pk.QM_PING??0, restart:W.restart,cap:W.cap,
      inventory:P.map(p=>[p.name,...[960,590,954].map(id=>has(p,id))]),errors:fails}));
    if (process.env.MP_TRACE_DIR) {
      const {writeFileSync}=await import("node:fs");
      writeFileSync(process.env.MP_TRACE_DIR+"/"+name.slice(2)+".json",JSON.stringify(P.map(p=>p.bot.qmTraceExport?.())));
    }
  }
  if (fails.length) process.exitCode = 1;
  console.log(`${fails.length ? "FAIL" : "PASS"}  ${name}  [trades opened ${W.opened}, moved ${W.moves.length}, no-space closes ${W.noSpace}, pings ${W.pk.QM_PING ?? 0}]${fails.length ? "\n      " + fails.join("\n      ").slice(0, 900) : ""}`); }
const has = (p, id) => (p.bank.get(id) ?? 0) + cnt(p.inv, id) + (noteId(id) ? cnt(p.inv, noteId(id)) : 0);
const all = (...ps) => ps.map((p) => Object.entries(p.wants).filter(([id, n]) => has(p, +id) < n).map(([id, n]) => `${p.name} has ${has(p, +id)}/${n} ${nameOf(+id)}`)).flat().join(", ");
const boss = (o = {}) => mk("Boss", { x: 2729, bank: { 995: 20000, 960: 200, 1436: 500, 1925: 40, 590: 9, 1755: 9, 954: 9, 556: 5000, ...o.bank }, ...o });
const A = (o = {}) => mk("Alice", { wants: { 960: 5, 590: 1 }, ...o }), B = (o = {}) => mk("Bob", { x: 2600, wants: { 1436: 50, 1755: 1 }, ...o }), D = (o = {}) => mk("Dora", { x: 2650, wants: { 954: 1, 1925: 3 }, ...o });
const MIN = 60000;
// The game as it is with many tabs: answers come late, clicks arrive when the window has changed, tabs sleep too long.
if (process.env.MP_SLOW) {
  const gaveUp = () => { const l = P.flatMap((p) => p.logs).filter((x) => /canceled \(/.test(x)); return l.length ? `gave up: ${l[0]}` : ""; };
  const closed = () => (W.lateClosed ? `${W.lateClosed} window(s) closed by a late click` : "");
  for (const [lag, jit] of [[100, 0], [300, 600], [600, 1200], [1000, 600], [1500, 1200], [2000, 600]]) {
    const slow = (o = {}) => { Object.assign(W, { lag, jit }, o); }, sec = `${lag} ms, tabs ${jit} ms`;
    await sim(`slow ${sec}: a round for three`, () => { slow(); P = [boss(), A(), B(), D()]; }, 8 * MIN, () => all(...P.slice(1)) || gaveUp() || closed());
    await sim(`slow ${sec}: one thing at a time`, () => { slow(); W.set = { qmTradeOneByOne: true }; P = [boss(), A(), D()]; }, 8 * MIN, () => all(P[1], P[2]) || gaveUp() || closed());
    await sim(`slow ${sec}: handing in`, () => { slow(); P = [boss({ bank: { 960: 0 } }), A({ wants: { 960: 5 } }), D({ wants: {}, bank: { 960: 30 } })]; }, 15 * MIN, () => all(P[1]) || gaveUp() || closed());
    await sim(`slow ${sec}: canceled once at the last click, things back late`, () => { slow(); P = [boss(), A()]; let n = 0; W.onConfirm = (p) => { if (!n++) closeTrade(p, 1500); }; }, 6 * MIN, () => all(P[1]) || gaveUp() || (W.opened > 3 ? `${W.opened} trades` : ""));
    for (const who of [0, 1]) await sim(`slow ${sec}: ${who ? "Alice" : "Boss"} is hit for half a minute`, () => { slow(); P = [boss(), A()]; let t0 = 0, last = 0; W.every = () => { const p = P[who]; if (!t0 && p.tr.screen) t0 = clock; p.combat = !!t0 && clock - t0 < 30000; if (p.combat && clock - last > 3000) { last = clock; if (p.tr.screen) closeTrade(p); } }; }, 6 * MIN, () => all(P[1]) || gaveUp());
  }
  // A box that stays open for a minute left both bots asking in step, each closing what the other had opened.
  for (let k = 0; k < 6; k++) await sim(`slow: Alice can't trade for a minute, start ${k}`, () => { W.lag = 100; P = [boss(), A({ x: 2700 + k * 5 })]; P[0].t.x += k; let t0 = 0; W.every = () => { const p = P[1]; if (!t0 && p.bot?.meshTransfer?.phase === "rendezvous") t0 = clock; p.dialog = !!t0 && clock - t0 < 60000; }; }, 3 * MIN, () => all(P[1]) || gaveUp() || closed());
  process.exit(process.exitCode ?? 0);
}

await sim("start: everybody is there at once", () => { W.set = { fleetSize: 2 }; P = [boss(), A(), B()]; }, 8 * MIN, () => all(P[1], P[2]) || (P[0].logs.some((l) => /all 2 bots are here/.test(l)) ? "" : "no roll call"));
// Who the Quartermaster is: a bot keeps to its own, but not for good when he is gone and another one does the work.
for (const [what, cfg, assigned] of [["an older Quartermaster", "", "oldboss"], ["a wrong name in the settings", "Bos5", ""]]) await sim(`trust: a bot with ${what}`, () => { W.set = { fleetSize: 2 }; P = [boss(), A({ extra: { set: { quartermasterName: cfg }, setup: [(b) => { b.assignedQm = assigned; }] } }), D()]; }, 40 * MIN, () => all(P[1], P[2]));
await sim("trust: takes what it has already, as he sends it", () => { W.set = { fleetSize: 1 }; P = [boss(), A()]; W.injected = 1; let d = 0; W.every = () => { const p = P[1]; if (!d && p.bot?.meshTransfer) { d = 1; p.bank.set(960, 5); p.bank.set(590, 1); } }; }, 20 * MIN, () => (P.some((p) => p.logs.some((l) => /canceled/.test(l))) ? "canceled" : has(P[1], 960) !== 10 || has(P[1], 590) !== 2 ? `planks ${has(P[1], 960)}, tinderboxes ${has(P[1], 590)}` : ""));
// After every trade, finished or given up, what both bots share is what they really have, before the next one is called.
const listWrong = (p) => { const e = JSON.parse([...store].find(([k, v]) => k.includes(":bankcache:") && JSON.parse(v).name === p.name)?.[1] ?? "null"); if (!e) return "no list";
  const sum = new Map(); for (const [id, q] of [...e.bank, ...e.inv]) sum.set(id, (sum.get(id) ?? 0) + q);
  return [960, 590, 1511].filter((id) => (sum.get(id) ?? 0) !== has(p, id)).map((id) => `${p.name} shares ${sum.get(id) ?? 0} x ${nameOf(id)}, has ${has(p, id)}`).join(", "); };
const counted = () => { const bad = []; let sent = 0; W.every = () => { const qm = P[0].bot, ping = qm?.qmSession?.pingPending; if (W.ended && clock - W.ended > 20000 && !P[0].bot?.meshTransfer && !P.some((p) => p.tr.screen)) { for (const p of W.who) bad.push(listWrong(p)); W.ended = 0; }
    if (ping && ping.txId !== sent) { sent = ping.txId; if (W.who && P.every((p) => !p.bot?.meshTransfer)) for (const p of W.who) bad.push(listWrong(p)); } const open = P.filter((p) => p.tr.screen); if (open.length === 2) { W.who = open; W.ended = 0; } else if (W.who && !W.ended && !open.length) W.ended = clock; }; return () => [...new Set(bad.filter(Boolean))].join("; "); };
let wrong;
await sim("lists: right after every delivery, before the next", () => { P = [boss(), A(), D()]; wrong = counted(); }, 10 * MIN, () => all(P[1], P[2]) || wrong());
await sim("lists: right after a trade that was given up", () => { P = [boss(), A()]; wrong = counted(); W.onConfirm = (p) => closeTrade(p); }, 25 * MIN, () => (W.moves.length ? "moved" : wrong() || (W.pk.TX_COUNTED >= 2 ? "" : "not counted")));
await sim("lists: a lost word about the count does not hold him up", () => { P = [boss(), A(), D()]; W.drop = (d) => d.type === "TX_COUNTED"; }, 10 * MIN, () => all(P[1], P[2]));
// The second screen only gets accepted. Whatever the client makes of it, one trade per delivery is enough and nobody gives up.
const second = () => all(...P.slice(1)) || (P.some((p) => p.logs.some((l) => /canceled \(|ended without items/.test(l))) ? "gave up: " + P.flatMap((p) => p.logs).find((l) => /canceled \(|ended without items/.test(l)) : W.opened > P.length - 1 ? `${W.opened} trades` : "");
for (const mute of [false, true]) {
  const how = mute ? ", no message from the server" : "";
  await sim(`second screen: other things, another name${how}`, () => { W.badConfirm = true; W.mute = mute; P = [boss(), A(), D()]; }, 8 * MIN, second);
  await sim(`second screen: never ready${how}`, () => { W.neverReady = true; W.mute = mute; P = [boss(), A(), D()]; }, 8 * MIN, second);
  await sim(`second screen: gone for a moment${how}`, () => { W.mute = mute; W.blink = (p) => p.tr.screen === "confirm" && clock - p.tr.confirmAt > 300 && clock - p.tr.confirmAt < 2000; W.slowAccept = (p, scr) => scr === "confirm" && clock - p.tr.confirmAt < 4000; P = [boss(), A()]; }, 8 * MIN, second);
  await sim(`second screen: the record can't be saved${how}`, () => { W.mute = mute; W.refuse = (k) => k.includes(":ledger:") && P.some((p) => p.tr.screen === "confirm"); P = [boss(), A()]; }, 8 * MIN, second);
  await sim(`second screen: first screen goes blank before it${how}`, () => { W.mute = mute; W.blankMs = 1500; P = [boss(), A(), D()]; }, 8 * MIN, second);
  await sim(`second screen: one of them takes two minutes to accept${how}`, () => { W.mute = mute; W.slowAccept = (p, scr) => scr === "confirm" && p.name === "Alice" && clock - p.tr.confirmAt < 120000; P = [boss(), A()]; }, 8 * MIN, second);
}
for (const times of [3, 8, 15]) await sim(`second screen: closed from outside ${times} times, he keeps the things and trades again`, () => { let n = 0; W.onConfirm = (p) => { if (n++ < times) closeTrade(p); }; P = [boss(), A()]; W.every = () => { if (W.opened > 1 && !W.moves.length && P[0].bot?.meshTransfer?.role === "donor" && P[0].bankOpen) W.banked = 1; }; }, 10 * MIN, () => all(P[1]) || (W.banked ? "he banked the things in between" : "") || (W.opened !== times + 1 ? `${W.opened} trades` : ""));
// Small hiccups: a trade window that shows something wrong is looked at again, and a closed one is opened again at the same meeting.
for (const who of ["Alice", "Boss"]) for (const left of [1, 3, 8]) await sim(`hiccup: ${who} sees something wrong in ${left} look(s)`, () => { P = [boss(), A()]; W.wrongLook = { who, left }; }, 2 * MIN, () => all(P[1]) || (P.some((p) => p.logs.some((l) => /canceled \(/.test(l))) ? "gave up" : "") || (W.opened !== 1 ? `${W.opened} trades` : ""));
// A click meant for a request that comes in when the window has just opened closes it. Both asking in step never got anywhere.
for (let k = 0; k < 4; k++) await sim(`busy: clicks come in late; only one asks, start ${k}`, () => { W.lateClick = (p) => (p.name === "Alice" ? 100 + k * 150 : 100); P = [boss(), A({ x: 2700 + k * 4 })]; let t0 = 0; W.every = () => { const p = P[1]; if (!t0 && p.bot?.meshTransfer?.phase === "rendezvous") t0 = clock; p.dialog = !!t0 && clock - t0 < 20000 + k * 300; }; }, 3 * MIN, () => all(P[1]) || (W.opened > 1 ? `${W.opened} trades` : W.asks.Alice > 2 ? `Alice asked ${W.asks.Alice} times` : ""));
for (const who of [0, 1]) {
  const meeting = (f) => { let t0 = 0; W.every = () => { const p = P[who]; if (!t0 && P[1].bot?.meshTransfer?.phase === "rendezvous") t0 = clock; if (t0) f(p, clock - t0); }; };
  const name = who ? "Alice" : "Boss", quick = () => all(P[1]) || (P.some((p) => p.logs.some((l) => /canceled \(/.test(l))) ? "gave up" : "");
  await sim(`busy: ${name} has a message box open`, () => { P = [boss(), A()]; let d = 0; meeting((p) => { if (!d++) p.dialog = "message"; }); }, 2 * MIN, quick);
  await sim(`busy: ${name} is hit for 90 seconds at the bank`, () => { P = [boss(), A()]; let last = 0; meeting((p, t) => { p.combat = t < 90000; if (p.combat && clock - last > 3000) { last = clock; if (p.tr.screen) closeTrade(p); } }); }, 4 * MIN, quick);
  await sim(`busy: ${name} has little health left`, () => { P = [boss(), A()]; meeting((p) => { p.hp = 0.2; }); }, 2 * MIN, quick);
}
await sim("trust: what he offers never looks like the list, taken all the same", () => { P = [boss(), A()]; W.wrongLook = { who: "Alice", left: 1e9 }; }, 20 * MIN, () => all(P[1]) || (W.opened > 1 ? `${W.opened} trades` : ""));
await sim("start: one is missing, he waits ten minutes", () => { W.set = { fleetSize: 3 }; P = [boss(), A(), B()]; }, 25 * MIN, () => { const at = P[0].logs.find((l) => /starting with 2 of 3/.test(l)); return all(P[1], P[2]) || (!at ? "never started" : parseInt(at) < 590 || parseInt(at) > 700 ? `started at ${at}` : ""); });
await sim("start: five minutes, chosen in the settings", () => { W.set = { fleetSize: 3, fleetWaitMinutes: "5" }; P = [boss(), A(), B()]; }, 15 * MIN, () => { const at = P[0].logs.find((l) => /starting with 2 of 3/.test(l)); return all(P[1], P[2]) || (!at || parseInt(at) < 290 || parseInt(at) > 400 ? `started at ${at}` : ""); });
await sim("three bots, one round", () => { P = [boss(), A(), B(), D()]; }, 15 * MIN, () => all(P[1], P[2], P[3]) || (W.moves.length > 6 ? "too many trades" : ""));
await sim("one item per trade", () => { W.set = { qmTradeOneByOne: true }; P = [boss(), A(), D()]; }, 20 * MIN, () => all(P[1], P[2]));
await sim("eight bots at once", () => { P = [boss(), ...["Alice", "Bob", "Cora", "Dora", "Eve", "Finn", "Gus", "Hal"].map((n, i) => mk(n, { x: 2600 + 18 * i, wants: { 960: 2 + i, 1436: 10 } }))]; }, 45 * MIN, () => all(...P.slice(1)));
await sim("full pack of odds and ends", () => { P = [boss(), A({ inv: Array.from({ length: 28 }, () => ({ id: 1511, count: 1 })) }), B({ inv: Array.from({ length: 28 }, () => ({ id: 440, count: 1 })) })]; }, 15 * MIN, () => all(P[1], P[2]) || (W.noSpace ? "server refused for space" : ""));
await sim("pack fills up while waiting", () => { P = [boss(), B({ x: 2745 })]; W.injected = 1; let done = 0; W.every = () => { const p = P[1]; if (done < 2 && p.bot?.meshTransfer?.phase === "rendezvous" && !p.tr.screen) { while (free(p)) p.inv.push({ id: 1511, count: 1 }); done++; } }; }, 15 * MIN, () => all(P[1]) || (W.noSpace > 1 ? "kept trying with a full pack" : ""));
await sim("pack fills up on the offer screen", () => { P = [boss(), B({ x: 2745 })]; W.injected = 1; let done = 0; W.onOffer = () => { if (!done++) while (free(P[1])) P[1].inv.push({ id: 1511, count: 1 }); }; }, 15 * MIN, () => all(P[1]) || (W.noSpace > 1 ? "kept trying with a full pack" : ""));
await sim("receiver logs out on the offer screen", () => { P = [boss(), A(), D()]; let done = 0; W.onOffer = () => { if (!done++) at(500, () => { const p = P.find((x) => x.tr.screen && x.name !== "Boss"); if (p) { closeTrade(p); p.online = false; at(20000, () => { p.online = true; }); } }); }; }, 25 * MIN, () => all(P[1], P[2]));
for (const who of ["Boss", "Alice"]) await sim(`${who} logs out on the confirm screen`, () => { P = [boss(), A(), D()]; let done = 0; W.onConfirm = (p) => { const q = P.find((x) => x.name === who); if (!done && q.tr.screen) { done = 1; closeTrade(q); q.online = false; at(30000, () => { q.online = true; }); } }; }, 30 * MIN, () => all(P[1], P[2]));
// The server names the partner on the first screen only (trade.rs2 sets trademain:otherplayer and nothing of the kind on tradeconfirm).
await sim("open trade: no partner name on the confirm screen", () => { W.namelessConfirm = true; let n = 0; W.slowAccept = (p, scr) => scr === "confirm" && p.name === "Alice" && n++ < 2; P = [boss(), A()]; }, 15 * MIN, () => all(P[1]) || (W.opened > 1 ? `needed ${W.opened} trades for one delivery` : ""));
await sim("open trade: confirm screen comes late", () => { W.gapMs = 9000; P = [boss(), A()]; }, 15 * MIN, () => all(P[1]) || (W.opened > 1 ? `needed ${W.opened} trades for one delivery` : ""));
await sim("open trade: waiting time runs out on the offer screen", () => { P = [boss(), A()]; let d = 0; W.onOffer = () => { if (!d++) for (const p of P) if (p.bot.meshTransfer) p.bot.meshTransfer.arrivedAt = clock - 299000; }; }, 15 * MIN, () => all(P[1]) || (W.opened > 1 ? `needed ${W.opened} trades for one delivery` : ""));
await sim("trade canceled three times on confirm", () => { P = [boss(), A()]; let n = 0; W.onConfirm = (p) => { if (n++ < 3) closeTrade(p); }; }, 20 * MIN, () => all(P[1]) || (P[0].logs.some((l) => /COMPLETE \[donor\]/.test(l)) && W.moves.length === 0 ? "false success" : ""));
await sim("trade always canceled: gives up, goes back to work", () => { P = [boss(), A(), D()]; W.onConfirm = (p, q) => { if (p.name === "Alice" || q?.name === "Alice") closeTrade(p); }; }, 60 * MIN, () => all(P[2]) || (P[1].work < 700 ? `Alice only worked ${P[1].work}` : "") || (P[0].work < 500 ? `Boss only worked ${P[0].work}` : "") || (W.pk.QM_PING > 40 ? "ping storm " + W.pk.QM_PING : ""));
await sim("busy with a quest, free later", () => { P = [boss(), A({ extra: { quest: true } }), D()]; let t = 0; W.every = (s) => { if (s < 600 && P[1].bot?.meshTransfer) t = 1; if (s > 600) P[1].quest = false; }; W.wasPulled = () => t; }, 30 * MIN, () => (W.wasPulled() ? "pulled off a quest" : "") || all(P[1], P[2]));
// He waits for a bot that is only fighting, once a round and no longer than set (10.38.11)
if (process.env.MP_PHASE_A) {
  const waits = () => P[0].logs.filter((l) => /waiting up to/.test(l)), rounds = () => P[0].logs.filter((l) => /QUARTERMASTER FINISHED/.test(l));
  const fightFor = (sec) => { let from = 0; W.every = (s) => { const b = P[0].bot, p = P[1]; p.combat = true; if (b?.qmSession?.momentUntil) from ||= s; if (from && s - from > sec) p.combat = false; if (p.combat && p.bot?.meshTransfer) W.pulled = 1; if (from && s - from > sec) W.every = () => 0; }; };
  await sim("C/fight ends after 20 seconds: served in the same round", () => { P = [boss(), A(), D()]; W.pulled = 0; fightFor(20); }, 30 * MIN, () => all(P[1], P[2]) || (W.pulled ? "pulled out of a fight" : waits().length !== 1 ? `${waits().length} waits` : /Delivered: \d+ item\(s\) to 2 bot/.test(rounds()[0]) ? "" : rounds()[0]));
  await sim("C/fight ends after 45 seconds, set to 30: next round", () => { W.set = { qmFightWaitSeconds: "30" }; P = [boss(), A(), D()]; W.pulled = 0; fightFor(45); }, 30 * MIN, () => all(P[1], P[2]) || (W.pulled ? "pulled out of a fight" : !/up to 30 seconds/.test(waits()[0]) ? waits()[0] : /to 1 bot/.test(rounds()[0]) ? "" : rounds()[0]));
  await sim("C/fight without end: once a round, then other work", () => { P = [boss(), A(), D()]; W.pulled = 0; W.every = () => { P[1].combat = true; if (P[1].bot?.meshTransfer) W.pulled = 1; }; }, 40 * MIN, () => all(P[2]) || (W.pulled ? "pulled out of a fight" : waits().length > rounds().length || !waits().length ? `${waits().length} waits in ${rounds().length} rounds` : P[0].work < 600 ? `Boss only worked ${P[0].work}` : ""));
  await sim("C/silent while he waits: he goes on", () => { P = [boss(), A(), D()]; let gone = 0; W.every = () => { const p = P[1]; p.combat = true; if (!gone && P[0].bot?.qmSession?.momentUntil) { gone = 1; p.online = false; p.run = false; als.run(p, () => { p.bot.mesh.bc.close(); globalThis.clearInterval(p.bot.mesh.beatTimer); }); } }; }, 20 * MIN, () => all(P[2]) || (waits().length !== 1 || !rounds().length ? `${waits().length} waits` : ""));
  await sim("C/busy with a quest: no wait", () => { P = [boss(), A({ extra: { quest: true } }), D()]; }, 20 * MIN, () => all(P[2]) || (waits().length ? "waited" : ""));
}
await sim("always busy: Boss does other work", () => { P = [boss(), A({ extra: { quest: true } })]; }, 40 * MIN, () => (P[0].work < 800 ? `Boss only worked ${P[0].work}` : "") || (W.pk.QM_PING > 0 ? "pinged a busy bot" : ""));
await sim("bot dies away: tab closed on the way", () => { P = [boss(), A({ x: 2500 }), D()]; let d = 0; W.every = () => { const p = P[1]; if (!d && p.bot?.meshTransfer) { d = 1; p.online = false; p.run = false; als.run(p, () => { p.bot.mesh.bc.close(); globalThis.clearInterval(p.bot.mesh.beatTimer); }); } }; }, 30 * MIN, () => all(P[2]) || (P[2].logs.some((l) => /COMPLETE/.test(l) && +l.split("s")[0] < 200) ? "" : "Dora waited too long"));
await sim("Boss closes his tab: bots carry on", () => { P = [boss(), A(), D()]; let d = 0; W.every = () => { const p = P[1]; if (!d && p.bot?.meshTransfer?.phase === "rendezvous") { d = 1; const b = P[0]; if (b.tr.screen) closeTrade(b); b.online = false; b.run = false; als.run(b, () => { b.bot.mesh.bc.close(); globalThis.clearInterval(b.bot.mesh.beatTimer); }); } }; }, 25 * MIN, () => (P[1].work < 300 ? `Alice only worked ${P[1].work}` : ""));
await sim("Boss alive but stuck: bot leaves after 5 minutes", () => { P = [boss(), A()]; let t = 0, at0 = 0; W.every = (s) => { const b = P[0], p = P[1]; b.dialog = !!b.bot?.meshTransfer; if (p.bot?.meshTransfer?.phase === "rendezvous") at0 ||= s; else if (at0 && !t) t = s - at0; }; W.waited = () => t; }, 40 * MIN, () => (!W.waited() || W.waited() > 330 || W.waited() < 200 ? `waited ${W.waited()}s` : ""));
await sim("bot can't reach Seers", () => { P = [boss(), A({ x: 2500, extra: { stuck: true } }), D()]; P[1].stuck = true; }, 60 * MIN, () => all(P[2]) || (P[1].work < 300 ? `Alice only worked ${P[1].work}` : ""));
await sim("very long walk without a loop step", () => { P = [boss(), A({ x: 2100, extra: { longStep: 400 } })]; P[1].longStep = 400; }, 25 * MIN, () => all(P[1]) || (P[0].logs.some((l) => /did not arrive|offline/.test(l)) ? "Boss gave up on a walking bot" : ""));
await sim("cancel message lost", () => { P = [boss(), A(), D()]; let k = 0; W.drop = (d) => d.type === "TX_CANCEL" || d.type === "BYE"; W.onOffer = () => { if (!k++) { P[0].combat = true; at(4000, () => { P[0].combat = false; }); } }; W.every = (s) => { for (const x of [...store.keys()]) if (x.includes(":outbox:")) store.set(x, JSON.stringify(JSON.parse(store.get(x)).filter((q) => q.type !== "TX_CANCEL"))); }; }, 30 * MIN, () => all(P[1], P[2]));
const lone = (o) => { W.set = { fleetSize: 1 }; P = [boss(o), A({ x: 2520 })]; W.every = (s) => { W.tick?.(s, P[0].bot?.qmSession); if (!W.done && !all(P[1])) W.done = s; }; };
const roundEnds = (why) => P[0].logs.filter((l) => l.includes("FINISHED (" + why)).length;
await sim("round: hit for three seconds every minute, same round", () => { lone(); W.tick = (s) => { P[0].combat = s % 60 < 3; }; }, 20 * MIN, () => all(P[1]) || (roundEnds("combat_interrupt") ? "round ended by a short fight" : W.done > 120 ? `served after ${W.done} s` : ""));
await sim("round: fight of twenty seconds while handing over", () => { lone(); let from = 0; W.tick = (s) => { if (P[0].bot?.meshTransfer) from ||= s; P[0].combat = from > 0 && s - from < 20; }; }, 20 * MIN, () => all(P[1]) || (W.pk.TX_CANCEL ? "delivery canceled" : ""));
await sim("round: time is up with the bot on its way", () => { lone(); let k = 0; W.tick = (_, q) => { if (!k && q?.enRoutePeer && q.phase === "standby") { k = 1; q.startedAt = q.capFrom = Date.now() - 1799000; } }; }, 20 * MIN, () => all(P[1]) || (W.pk.TX_CANCEL ? "delivery canceled" : ""));
await sim("round: no bank opens for him for two minutes", () => { lone(); W.tick = (s) => { P[0].bankBroken = s < 120; }; }, 30 * MIN, () => all(P[1]));
await sim("round: no bank ever opens for him, no storm", () => { lone(); P[0].bankBroken = true; }, 30 * MIN, () => (!roundEnds("bank_not_opening") ? "never gave up" : roundEnds("") > 10 ? `${roundEnds("")} rounds` : ""));
await sim("unclear trade from before: her bank list shows nothing arrived, so she is served", () => { lone(); const old = { txId: "old", world: 0, rev: 0, collect: false, at: clock - 600000, items: [[960, 5]], state: "uncertain" };
  localStorage.setItem("maxplanner:ledger:boss", JSON.stringify({ v: 1, done: [], open: [{ ...old, role: "donor", peer: "alice", before: [[960, 203]] }] }));
  localStorage.setItem("maxplanner:ledger:alice", JSON.stringify({ v: 1, done: [], open: [{ ...old, role: "receiver", peer: "boss", before: [[960, 0]] }] })); }, 20 * MIN, () => all(P[1]));
await sim("random event fight at the bank", () => { P = [boss(), A()]; let d = 0; W.onOffer = () => { if (!d++) { P[0].combat = true; closeTrade(P[0]); at(15000, () => { P[0].combat = false; }); } }; }, 30 * MIN, () => all(P[1]));
await sim("confirm screen shows no items", () => { W.emptyConfirm = true; P = [boss(), A()]; }, 15 * MIN, () => all(P[1]));
await sim("needs an untradeable item too", () => { P = [boss({ bank: { 522: 3, 960: 20 } }), A({ wants: { 522: 1, 960: 5 } })]; }, 20 * MIN, () => (has(P[1], 960) < 5 ? "no planks" : "") || (P[0].work < 300 ? `Boss only worked ${P[0].work}` : ""));
for (const l of [0.2, 0.5]) await sim(`${l * 100}% of messages lost`, () => { loss = l; P = [boss(), A(), B(), D()]; }, 45 * MIN, () => all(P[1], P[2], P[3]));
await sim("stranger pushes trades", () => { P = [boss(), A(), mk("Stranger", {})]; P[2].home = HUB; P[2].t = { ...HUB }; let last = 0; W.every = (s) => { if (s - last > 15) { last = s; const p = P[1]; if (!p.tr.screen && p.bot?.meshTransfer?.phase === "rendezvous") { const g = P[2]; g.tr = { partner: "Alice", st: "reset", offer: [], screen: "offer", label: "Alice" }; p.tr = { partner: "Stranger", st: "reset", offer: [], screen: "offer", label: "Stranger" }; } } }; }, 25 * MIN, () => (W.moves.some((m) => m.includes("Stranger")) ? "traded with a stranger" : "") || all(P[1]));
if (process.argv[2] && (await import(SRC + "MaxPlanner.js")).MaxPlanner.prototype.pickQmMeeting) {
const E0 = (n, o = {}) => mk(n, { x: 3080, extra: {}, ...o }), at6 = (p, x, z) => { p.t = { x, z }; return p; };
const short = (p, s = 40) => { let d = 0; p.idle = async (b) => { if (!d && clock - W.t0 > s * 1000 ) { d = 1; b.nativeQuestHolds.set("q", null); if (!b.hasAuditedBankOnce) { b.hasAuditedBankOnce = true; b.syncLiveStockFromCache(); } p.asked = b.startResupplyWait("q"); return true; } return false; }; return p; };
const doneAt = (p) => { const l = p.logs.find((x) => /COMPLETE \[receiver\]/.test(x)); return l ? parseInt(l) : 0; };
await sim("P6 meets at the bank near both, not Seers", () => { P = [at6(boss(), 2655, 3283), at6(A(), 2612, 3100)]; }, 15 * MIN, () => all(P[1]) || (P[1].logs.some((l) => /Seers/.test(l)) ? "went to Seers" : ""));
await sim("P6 serves both sides, crosses once", () => { P = [boss(), A(), D(), at6(E0("Eve", { wants: { 960: 4 } }), 3080, 3250), at6(E0("Finn", { wants: { 1925: 2 } }), 3180, 3430)]; }, 40 * MIN, () => all(...P.slice(1)) || (P[0].crossed !== 1 ? `Boss crossed ${P[0].crossed}x` : "") || (P.slice(1).some((p) => p.crossed) ? "a bot had to cross" : ""));
await sim("P6 Boss starts in the east", () => { P = [at6(boss(), 3093, 3243), at6(E0("Eve", { wants: { 960: 4 } }), 3180, 3430)]; }, 20 * MIN, () => all(P[1]) || (P[0].crossed ? "crossed for nothing" : ""));
await sim("P6 no boat: gives up on the other side", () => { P = [boss({ extra: { noBoat: true } }), A(), at6(E0("Eve", { wants: { 960: 4 } }), 3080, 3250)]; P[0].noBoat = true; }, 40 * MIN, () => all(P[1]) || (P[0].work < 300 ? `Boss only worked ${P[0].work}` : ""));
await sim("P6 brings quest items to a waiting bot", () => { P = [boss(), short(at6(A({ wants: { 960: 5, 590: 1 } }), 2700, 3400), 400)]; P[1].idle0 = 1; P[1].quest = true; P[1].wantsLater = P[1].wants; P[1].wants = {}; W.every = (s) => { if (s > 390) { P[1].wants = P[1].wantsLater; P[1].quest = false; } }; }, 20 * MIN, () => (!P[1].asked ? "never asked" : "") || (cnt(P[1].inv, 960) < 5 || cnt(P[1].inv, 590) < 1 ? "items not in the pack: " + JSON.stringify(P[1].inv) : "") || (cheb(P[1].t, { x: 2700, z: 3400 }) > 6 ? "bot left its place" : "") || (P[1].bot.nativeQuestHolds.size ? "quest still held" : "") || (doneAt(P[1]) > 400 + 300 ? "took " + doneAt(P[1]) : ""));
const later = (p, s = 390) => { p.later = p.wants; p.wants = {}; p.quest = true; W.every = (t) => { if (t > s) { p.wants = p.later; p.quest = false; } }; return p; };
await sim("P6 brings food", () => { P = [boss({ bank: { 379: 200 } }), short(at6(A({ wants: {} }), 2700, 3400), 300)]; P[1].foodShort = 8; W.fed = (p) => cnt(p.inv, 379) >= 8; }, 20 * MIN, () => (cnt(P[1].inv, 379) !== 8 ? "food " + cnt(P[1].inv, 379) : ""));
await sim("P6 wait on the spot, tight pack", () => { P = [boss(), short(at6(A({ wants: { 960: 5 }, inv: Array.from({ length: 25 }, () => ({ id: 1511, count: 1 })) }), 2700, 3400), 400)]; const w = P[1]; const keep = w.inv.map((i) => ({ ...i })); later(w); const f = W.every; let d = 0; W.injected = 1; W.every = (t) => { f(t); if (!d && t > 380 && !w.tr.screen) { d = 1; w.inv = keep; } }; }, 20 * MIN, () => (!P[1].logs.some((l) => /received 3 item/.test(l)) || has(P[1], 960) !== 5 ? "planks " + has(P[1], 960) : "") || (W.noSpace ? "server refused" : ""));
await sim("P6 Boss has none of it: bot goes itself soon", () => { P = [boss(), short(at6(later(A({ wants: { 1987: 5 } })), 2700, 3400), 400)]; }, 20 * MIN, () => (!P[1].asked ? "never asked" : "") || (P[1].waited > 80 ? `waited ${P[1].waited}` : "") || (!P[1].logs.some((l) => /can't bring it/.test(l)) ? "no reason logged" : ""));
await sim("P6 Boss can't get there: bot goes itself", () => { P = [boss(), short(at6(later(A()), 2700, 3400), 400)]; W.wall = (p, d) => p.name === "Boss" && cheb(d, { x: 2700, z: 3400 }) < 8; }, 30 * MIN, () => (P[1].work < 300 ? `Alice only worked ${P[1].work}` : "") || (P[0].work < 300 ? `Boss only worked ${P[0].work}` : "") || (!P[1].logs.some((l) => /getting it myself/.test(l)) ? "no reason logged" : ""));
await sim("P6 attacked while waiting", () => { P = [boss(), short(at6(later(A()), 2600, 3250), 400)]; const f = W.every; W.every = (t) => { f(t); if (P[1].bot?.meshTransfer) P[1].combat = true; if (t > 700) P[1].combat = false; }; }, 30 * MIN, () => (P[1].work < 300 ? `Alice only worked ${P[1].work}` : ""));
await sim("P6 Boss across the mountain: no waiting", () => { P = [at6(boss(), 3093, 3243), short(at6(later(A()), 2700, 3400), 400)]; }, 12 * MIN, () => (P[1].asked ? "waited for him" : ""));
const fare = (p, gp, side) => { p.idle = async (b) => { if (!p.asked && (b.hasAuditedBankOnce || p.quest) && clock - W.t0 > 60000) { p.asked = 1; b.fareRequest = { gp, had: cnt(p.inv, 995), side, at: clock }; } return false; }; return p; };
await sim("P6 always unreachable with a fare request: no ping storm", () => { P = [boss(), fare(at6(A({ wants: {} }), 2630, 3300), 60, "west")]; W.wall = (p, d) => p.name === "Boss" && cheb(d, { x: 2630, z: 3300 }) < 8; }, 20 * MIN, () => (W.pk.QM_PING > 6 ? "pings " + W.pk.QM_PING : "") || (P[0].work < 200 ? "Boss worked " + P[0].work : ""));
await sim("P6 boat fare on the mainland", () => { P = [boss(), fare(at6(A({ wants: {} }), 2630, 3300), 60, "west")]; }, 20 * MIN, () => (cnt(P[1].inv, 995) !== 60 ? "coins " + cnt(P[1].inv, 995) : "") || (P[1].bot.fareRequest ? "request still open" : ""));
await sim("P6 boat fare in the middle of a quest", () => { P = [boss(), fare(at6(A({ wants: {}, extra: { quest: true } }), 2630, 3300), 60, "west")]; }, 20 * MIN, () => (cnt(P[1].inv, 995) !== 60 ? "coins " + cnt(P[1].inv, 995) : ""));
await sim("P6 boat fare on Karamja", () => { P = [boss(), fare(mk("Alice", { x: 2900, wants: {} }), 30, "karamja")]; P[1].t = { x: 2900, z: 3150 }; P[1].home = { x: 2900, z: 3150 }; }, 30 * MIN, () => (cnt(P[1].inv, 995) !== 30 ? "coins " + cnt(P[1].inv, 995) : "") || (P[0].work < 200 ? "Boss stuck" : ""));
await sim("P6 bots don't buy what is on its way, and buy it after 5 minutes", () => { W.set = { supplyMode: "independent" }; P = [boss(), A()]; W.held = []; P[1].idle = async (b, p) => { W.held.push([(clock - W.t0) / 1000, b.isQmBringing(960), has(p, 960) >= 5]); return false; }; W.drop = (d) => /QM_PING|TX_|QM_READY|QM_ACCEPT/.test(d.type); const plan = () => { for (const k of [...store.keys()]) if (/qm_directive|outbox/.test(k)) store.delete(k); const b = P[0].bot; if (b?.qmSession) b.qmSession.servicedPeers.clear(); if (b?.qmSession?.pingPending) b.qmSession.pingPending.expiresAt = clock + 40000; }; W.every = plan; }, 12 * MIN, () => { const yes = W.held.filter((h) => h[1]); return !yes.length ? "never held back" : yes.at(-1)[0] - yes[0][0] > 310 ? "held too long" : W.held.filter((h) => h[0] > yes.at(-1)[0] + 5).length < 20 ? "never let go" : ""; });
// Rope: planks lie on the ground, so the Quartermaster picks those up himself.
await sim("P6 Boss doesn't buy what a bot is fetching", () => { P = [boss({ bank: { 954: 0 } }), A({ wants: { 954: 5 } })]; }, 5 * MIN, () => als.run(P[0], () => { const b = P[0].bot; b.resolveQmShopSource = () => ({ npc: "X", tile: HUB, approxCost: 1 }); const peer = [...b.mesh.peers.values()][0]; peer.at = clock; const q = { shopQueue: [{ id: 954, qty: 5 }], hubQueue: [], servicedPeers: new Set() }; b.qmSession = q; b.trimQmShopQueue(q); const before = q.shopQueue[0]?.qty; q.trimmedAt = 0; peer.getting = [954]; b.trimQmShopQueue(q); return before === 5 && !q.shopQueue.length ? "" : `before ${before}, after ${q.shopQueue.length}`; }));
await sim("P6 20% of messages lost, both sides", () => { loss = 0.2; P = [boss(), A(), B(), at6(E0("Eve", { wants: { 960: 4 } }), 3080, 3250)]; }, 45 * MIN, () => all(P[1], P[2], P[3]));
}
if ((await import(SRC + "MaxPlanner.js")).MaxPlanner.prototype.planQmCollects) {
const set7 = (p, f) => { (p.setup ??= []).push(f); return p; }; const rich = { 995: 40000 };
await sim("P7 a bot hands in what another needs", () => { P = [boss({ bank: { 960: 0 } }), A({ wants: { 960: 5 } }), D({ wants: {}, bank: { 960: 30 } })]; }, 25 * MIN, () => all(P[1]) || (has(P[2], 960) !== 25 ? "Dora has " + has(P[2], 960) : ""));
// Rope: planks lie on the ground, so the Quartermaster picks those up himself.
await sim("P7 a bot keeps what it needs itself", () => { P = [boss({ bank: { 954: 0 } }), A({ wants: { 954: 5 } }), set7(D({ wants: {}, bank: { 954: 30 } }), (b) => { b.wantedMap.set(954, 28); })]; }, 25 * MIN, () => (has(P[2], 954) !== 28 ? "Dora has " + has(P[2], 954) : "") || (has(P[1], 954) !== 2 ? "Alice has " + has(P[1], 954) : "") || (P[0].work < 300 ? "Boss worked " + P[0].work : ""));
await sim("P7 materials of the skill in training stay", () => { P = [boss({ bank: { 440: 0 } }), A({ wants: { 440: 5 } }), set7(D({ wants: {}, bank: { 440: 500 } }), (b) => { b.focus = { skill: "smithing", mode: "smelt" }; })]; }, 15 * MIN, () => (has(P[2], 440) !== 500 ? "Dora has " + has(P[2], 440) : ""));
await sim("P7 rich bot shares coins, keeps 25,000", () => { P = [set7(boss({ bank: { 960: 0, 995: 1000 } }), (b) => { b.qmShopCandidates = (id) => [b.resolveQmShopSource(id)].filter(Boolean); b.resolveQmShopSource = (id) => (id === 960 ? { npc: "Shopman", shopItem: "Plank", tile: HUB, approxCost: 10000 } : null); }), A({ wants: { 960: 5 } }), D({ wants: {}, bank: { 995: 60000 } })]; W.injected = 0; }, 8 * MIN, () => (has(P[2], 995) !== 25000 ? "Dora has " + has(P[2], 995) : "") || (has(P[0], 995) !== 36000 ? "Boss has " + has(P[0], 995) : ""));
// Soul runes are only sold in Yanille, from Magic 66: Alice is let in, the Quartermaster is not. He brings the coins, she buys and hands in, he delivers.
const buysFor = (p, price = 1300) => { p.lazy = true; let done = null; W.every = () => { const j = p.bot?.activeJob; if (j?.buyOrder && j !== done) { done = j; W.injected = 1; W.paid = (W.paid ?? 0) + j.qty * price; p.bank.set(995, p.bank.get(995) - j.qty * price); p.bank.set(j.id, (p.bank.get(j.id) ?? 0) + j.qty); } }; return p; };
await sim("P7 a bot buys where the Quartermaster is not let in", () => { P = [boss({ bank: { 995: 60000 } }), buysFor(A({ wants: {}, bank: { 995: 5000 }, extra: { level: 80 } })), D({ wants: { 566: 10 } })]; }, 40 * MIN, () => all(P[2]) || (W.paid !== 13000 ? "paid " + W.paid : "") || (has(P[1], 995) < 5000 ? "Alice has " + has(P[1], 995) : "") || (has(P[0], 995) + has(P[1], 995) !== 52000 ? "coins " + (has(P[0], 995) + has(P[1], 995)) : ""));
await sim("P7 a bot buys where the Quartermaster is not let in, slow: bought and paid once", () => { Object.assign(W, { lag: 300, jit: 300 }); P = [boss({ bank: { 995: 60000 } }), buysFor(A({ wants: {}, bank: { 995: 5000 }, extra: { level: 80 } })), D({ wants: { 566: 10 } })]; }, 40 * MIN, () => all(P[2]) || (W.paid !== 13000 ? "paid " + W.paid : "") || (has(P[1], 995) < 5000 ? "Alice has " + has(P[1], 995) : "") || (has(P[0], 995) + has(P[1], 995) !== 52000 ? "coins " + (has(P[0], 995) + has(P[1], 995)) : ""));
for (const [who, coins] of [["rich", 120000], ["poor", 5000]])
  await sim(`P7 a ${who} bot buys across the mountain, he fetches it`, () => { P = [boss({ bank: { 995: 150000 } }), set7(buysFor(mk("Eve", { x: 3185, wants: {}, bank: { 995: coins }, extra: { qp: 40 } }), 64000), (b) => { b.buildMeshQuestsSnapshot = () => ({ qp: 40 }); }), D({ wants: { 1079: 1 } })]; }, 90 * MIN, () => all(P[2]) || (W.paid !== 64000 ? "paid " + W.paid : ""));
await sim("P7 nobody buys when nobody is let in", () => { P = [boss({ bank: { 995: 60000 } }), buysFor(A({ wants: {}, bank: { 995: 5000 } })), D({ wants: { 566: 10 } })]; }, 20 * MIN, () => (W.paid ? "paid " + W.paid : "") || (has(P[1], 995) !== 5000 ? "Alice has " + has(P[1], 995) : "") || (P[0].logs.filter((l) => /unlock next: .* for Magic Store owner.*magic 66/.test(l)).length !== 1 ? "no advice, or more than once" : ""));
await sim("P7 coins for a quest", () => { P = [boss({ bank: rich }), set7(A({ wants: {}, bank: { 995: 101 } }), (b) => { b.planQuestCoins = () => (has(P[1], 995) < 1101 ? { targetGp: 1101, quest: "Death Plateau" } : null); })]; }, 15 * MIN, () => (has(P[1], 995) !== 1101 ? "Alice has " + has(P[1], 995) : ""));
await sim("P7 no coins when the Quartermaster is poor", () => { P = [boss(), set7(A({ wants: {}, bank: { 995: 101 } }), (b) => { b.planQuestCoins = () => ({ targetGp: 1101, quest: "x" }); })]; }, 15 * MIN, () => (has(P[1], 995) !== 101 ? "got coins" : ""));
await sim("P7 starter kit, once", () => { P = [boss({ bank: { ...rich, 379: 100 } }), A({ wants: {}, extra: { level: 1 } })]; let d = 0; W.injected = 1; W.every = () => { if (!d && has(P[1], 995) >= 1000 && !P[1].bot.meshTransfer && !P[1].bankOpen) { d = 1; W.kit = [has(P[1], 995), has(P[1], 379)]; P[1].bank.set(995, 0); P[1].bank.set(379, 0); P[1].inv = []; als.run(P[1], () => { P[1].bot.cachedBankOnly = new Map(); P[1].bot.syncLiveStockFromCache(); P[1].bot.meshPublishSupplyDigest(true); }); } }; }, 30 * MIN, () => (String(W.kit) !== "1000,10" ? "kit " + W.kit : "") || (has(P[1], 995) ? "second kit" : ""));
const craft = (b) => { b.runSupplyJob = async function () { const j = this.activeJob, me0 = P[0]; await step(20); for (const [part, per] of j.recipe.inputs) me0.bank.set(part, me0.bank.get(part) - per * j.qty); me0.bank.set(j.id, (me0.bank.get(j.id) ?? 0) + j.qty); await this.openBankReady(); await this.closeBankAndSync(); this.endSupplyJob(j); }; };
await sim("P7 makes it instead of buying", () => { W.injected = 1; P = [set7(boss({ bank: { 434: 10, 1929: 10 } }), craft), A({ wants: { 1761: 4 } })]; }, 15 * MIN, () => all(P[1]) || (P[0].bank.get(434) !== 6 ? "clay " + P[0].bank.get(434) : ""));
await sim("P7 free bot gathers, the one on a quest does not", () => { P = [boss(), A({ wants: { 1511: 6 } }), D({ wants: {} }), mk("Eve", { x: 2660, wants: {}, extra: { quest: true } })]; }, 40 * MIN, () => all(P[1]) || (P[3].jobs ? "Eve was sent" : "") || (!(P[1].jobs || P[2].jobs) && !P[0].jobs ? "nobody worked" : ""));
await sim("P7 job that brings nothing is dropped", () => { P = [boss({ extra: { lazy: true } }), A({ wants: { 1511: 6 }, extra: { lazy: true } }), D({ wants: {}, extra: { lazy: true } })]; P.forEach((p) => { p.lazy = true; }); }, 30 * MIN, () => (P[2].jobs > 8 ? "kept trying " + P[2].jobs : "") || (P[2].work < 200 ? "Dora worked " + P[2].work : ""));
await sim("P7 stocks up for later quests", () => { W.injected = 1; P = [set7(boss({ bank: { ...rich, 434: 10, 1929: 10 } }), craft), set7(A({ wants: {} }), (b) => { b.meshNextNeeds = () => [[1761, 3]]; })]; }, 35 * MIN, () => ((P[0].bank.get(1761) ?? 0) !== 3 ? "made " + P[0].bank.get(1761) : "") || (P[0].work < 500 ? "Boss worked " + P[0].work : ""));
await sim("P7 handing in: canceled twice", () => { P = [boss({ bank: { 960: 0 } }), A({ wants: { 960: 5 } }), D({ wants: {}, bank: { 960: 30 } })]; let k = 0; W.onConfirm = (p) => { if (k++ < 2) closeTrade(p); }; }, 25 * MIN, () => all(P[1]));
await sim("P7 handing in: giver logs off", () => { P = [boss({ bank: { 960: 0 } }), A({ wants: { 960: 5 } }), D({ wants: {}, bank: { 960: 30 } })]; let k = 0; W.onConfirm = () => { const p = P[2]; if (!k++ && p.tr.screen) { closeTrade(p); p.online = false; at(30000, () => { p.online = true; }); } }; }, 30 * MIN, () => all(P[1]));
await sim("P7 giver always cancels: no storm", () => { P = [boss({ bank: { 960: 0 } }), A({ wants: { 960: 5 } }), D({ wants: {}, bank: { 960: 30 } })]; W.onConfirm = (p, q) => closeTrade(p); }, 60 * MIN, () => (W.pk.QM_PING > 14 ? "pings " + W.pk.QM_PING : "") || (P[0].work < 650 ? "Boss worked " + P[0].work : ""));
await sim("P7 20% of messages lost", () => { loss = 0.2; P = [boss({ bank: { 1436: 500, 1755: 9 } }), A({ wants: { 960: 5 } }), D({ wants: {}, bank: { 960: 30 } }), B()]; }, 35 * MIN, () => all(P[1], P[3]));
}
if (V) console.log("unmocked:", [...seen].join(" "));

// Extra Phase A cases use the existing virtual clock and mock inventory.
if (process.env.MP_PHASE_A) {
  await sim("A/single",()=>{P=[boss(),A({wants:{960:1}})]},10*MIN,()=>all(P[1]));
  await sim("A/bundle",()=>{P=[boss(),A()]},10*MIN,()=>all(P[1]));
  await sim("A/return",()=>{P=[boss({bank:{960:0}}),A({wants:{960:5}}),D({wants:{},bank:{960:30}})]},20*MIN,
    ()=>all(P[1]) || (!W.moves.some(([a,b])=>a==="Dora" && b==="Boss")?"no return":""));
  await sim("A/quest",()=>{P=[boss(),A({extra:{quest:true}}),D({extra:{quest:true}})]},10*MIN,
    ()=>W.opened || !W.pk.QM_ASK_FREE ? "unexpected trade or missing poll":"");
  await sim("A/reopen",()=>{
    P=[boss(),A()];
    W.every=()=>{
      if(W.restart || P[1].bot?.meshTransfer?.phase!=="rendezvous") return;
      const old=P[0];
      if(old.tr.screen) return;
      W.restart=clock-W.t0;
      old.online=old.run=false;
      old.bot.mesh.bc.close();clearInterval(old.bot.mesh.beatTimer);
      at(90000,()=>{
        const next={...old,run:true,online:true,bankOpen:false,logs:[]};
        P[0]=next; boot(next); als.run(next,()=>{life(next);});
      });
    };
  },25*MIN,()=>!W.restart?"no restart":all(P[1]));
}
// The storage refuses the delivery record of one bot or of both: the trade that is under way still goes through, once.
if (process.env.MP_PHASE_A) {
  const set = localStorage.setItem;
  for (const who of ["Boss", "Alice", ""]) for (const back of [0, 600]) {
    await sim(`B/record refused for ${who || "both"}${back ? ", works again" : ""}`, () => {
      W.realState = true; P = [boss(), A({ bank: { 995: 100 } })];
      localStorage.setItem = (k, v) => { if (k.startsWith("maxplanner:ledger:" + who.toLowerCase()) && !(back && clock - W.t0 > back * 1000)) throw Object.assign(Error("quota"), { name: "QuotaExceededError" }); set(k, v); };
    }, 45 * MIN, () => { localStorage.setItem = set; const b = P[0].bot, kept = JSON.stringify([...b.fleetStock]), logs = P.flatMap((p) => p.logs).join();
      if (!/STORAGE ERROR/.test(logs)) return "no error shown";
      return all(P[1]) || (W.moves.length !== 2 || kept !== "[]" ? `${W.moves.length} moved, kept ${kept}` : ""); });
  }
}
// B3-R1: the record is there, but can't be read. No trade until it can, and what was in it is still there.
if (process.env.MP_PHASE_A) {
  const get = localStorage.getItem, OLD = { txId: "old", peer: "zed", world: 0, rev: 0, collect: false, at: clock, items: [[1755, 1]], before: [[1755, 1]] };
  for (const who of ["Boss", "Alice", ""]) for (const back of [0, 600]) {
    const keys = ["Boss", "Alice"].filter((x) => !who || x === who).map((x) => "maxplanner:ledger:" + x.toLowerCase());
    await sim(`B/record unreadable for ${who || "both"}${back ? ", readable again" : ""}`, () => {
      W.realState = true; P = [boss(), A({ bank: { 995: 100 } })];
      for (const k of keys) localStorage.setItem(k, JSON.stringify({ v: 1, open: [{ ...OLD, role: k.endsWith("boss") ? "donor" : "receiver", state: "uncertain" }], done: [] }));
      localStorage.getItem = (k) => { if (keys.includes(k) && !(back && clock - W.t0 > back * 1000)) throw Error("read failed"); return get.call(localStorage, k); };
    }, 45 * MIN, () => { localStorage.getItem = get; const kept = JSON.stringify([...P[0].bot.fleetStock]), logs = P.flatMap((p) => p.logs).join();
      if (!/STORAGE ERROR/.test(logs)) return "no error shown";
      for (const k of keys) { const v = JSON.parse(localStorage.getItem(k)); if (![...v.open, ...v.done].some((r) => r.txId === "old")) return "old record lost in " + k; }
      return back ? all(P[1]) || (W.moves.length !== 2 || kept !== "[]" ? `${W.moves.length} moved, kept ${kept}` : "") : W.moves.length || kept !== "[[590,1],[960,5]]" ? `${W.moves.length} moved, kept ${kept}` : ""; });
  }
}
// R4: a bot is closed around the moment the trade goes through. Afterwards the record, the stock marks and the bank agree.
if (process.env.MP_PHASE_A) {
  for (const [who, method, after] of [[0, "finishMeshTransfer", false], [0, "creditMeshTransfer", false], [0, "creditMeshTransfer", true], [1, "finishMeshTransfer", false], [1, "creditMeshTransfer", false], [1, "creditMeshTransfer", true]])
    await sim(`B/${who ? "bot" : "Boss"} closed ${after ? "after" : "before"} ${method}`, () => {
      W.realState = true; P = [boss(), A({ bank: { 995: 100 } })]; const old = P[who];
      (old.setup ??= []).push((b) => { const real = b[method].bind(b); b[method] = async (...args) => {
        if (W.restart) return await real(...args);
        if (after) await real(...args);
        W.restart = clock - W.t0; old.online = old.run = false; b.mesh.bc.close(); clearInterval(b.mesh.beatTimer); closeTrade(old);
        at(90000, () => { const next = { ...old, setup: [], run: true, online: true, bankOpen: false, logs: [] }; P[who] = next; boot(next); als.run(next, () => { life(next); }); at(60000, () => als.run(next, () => { next.bankOpen = true; next.bot.captureOpenBankSnapshot(); next.bankOpen = false; })); });
        return new Promise(() => {}); }; });
    }, 45 * MIN, () => { const b = P[0].bot, open = P.flatMap((p) => p.bot.readLedger().open.map((r) => `${p.name}: ${r.state}`)); const got = P[0].bank.get(960) + "/" + P[0].bank.get(590);
      return !W.restart ? "no restart" : all(P[1]) || (W.moves.length !== 2 ? `${W.moves.length} items moved` : "") || (open.length ? "still open " + open : "") || (b.fleetStock.get(960) || b.fleetStock.get(590) ? "still kept for the others: " + JSON.stringify([...b.fleetStock]) : "") || (got !== "195/8" ? "bank " + got : ""); });
}
// Phase D: one last question when his wait ends, and another bank when one can't be reached
if (process.env.MP_PHASE_A) {
  const ARDY = { x: 2655, z: 3283 }, SEERS = { x: 2726, z: 3492 }, FALLY = { x: 3013, z: 3355 }, near = (d, b) => cheb(d, b) < 8, put = (p, x, z) => { p.t = { x, z }; return p; };
  const rounds = () => P[0].logs.filter((l) => /QUARTERMASTER FINISHED/.test(l)), metAt = (re) => P[0].logs.some((l) => /pinged Alice/.test(l) && re.test(l)), pinged = () => P[0].logs.filter((l) => /pinged Alice/.test(l));
  const doneAtS = (p) => parseInt(p.logs.find((l) => /COMPLETE \[receiver\]/.test(l)) ?? "0");
  const until = (ms) => { const end = P[0].bot?.qmSession?.momentUntil; if (end) W.end ??= end; P[1].combat = !(W.end && clock >= W.end - ms); if (P[1].combat && P[1].bot?.meshTransfer) W.pulled = 1; };
  await sim("D/free in the last second of his wait: served in the same round", () => { P = [boss(), A(), D()]; W.every = () => until(700); }, 30 * MIN, () => all(P[1], P[2]) || (W.pulled ? "pulled out of a fight" : /to 2 bot/.test(rounds()[0]) ? "" : rounds()[0]));
  await sim("D/free while he serves another: asked once more, same round", () => { P = [boss(), A(), D({ x: 2500 })]; W.every = () => { until(-20000); P[2].combat = !(W.end && clock >= W.end - 40000); }; }, 30 * MIN, () => all(P[1], P[2]) || (W.pulled ? "pulled out of a fight" : /to 2 bot/.test(rounds()[0]) ? "" : rounds()[0]));
  await sim("D/no way for the Boss to that bank: next time at another one", () => { P = [boss(), put(A(), 2612, 3100)]; W.wall = (p, d) => p.name === "Boss" && near(d, ARDY); }, 40 * MIN, () => all(P[1]) || ((pinged().length > 1 && !/Ardougne South/.test(pinged().at(-1))) ? "" : pinged().join(" | ")));
  await sim("D/no way for the bot to that bank: next time at the other one", () => { P = [boss(), put(A(), 2612, 3100)]; W.wall = (p, d) => p.name === "Alice" && near(d, ARDY); }, 60 * MIN, () => all(P[1]) || (metAt(/Seers/) ? "" : pinged().join(" | ")));
  await sim("D/in the east the other bank is Falador East", () => { P = [put(boss(), 3093, 3243), put(A(), 3254, 3420)]; const bad = { x: 3185, z: 3440 }, bad2 = { x: 3093, z: 3243 }; W.wall = (p, d) => p.name === "Alice" && (near(d, bad) || near(d, bad2)); }, 60 * MIN, () => all(P[1]) || (metAt(/Falador East/) ? "" : pinged().join(" | ")));
  await sim("D/told once that his things are there, though a fifth of the messages is lost, and served after the quest", () => { loss = 0.2; P = [boss(), A({ extra: { quest: true } })]; W.every = (s) => { if (s < 600 && P[1].bot?.meshTransfer) W.pulled = 1; P[1].quest = s < 600; }; }, 30 * MIN, () => { const told = P[1].logs.filter((l) => /Quartermaster has everything/.test(l)).length; return all(P[1]) || (W.pulled ? "pulled off a quest" : told !== 1 ? `told ${told} times` : ""); });
  await sim("D/fare to Karamja: he keeps enough for the way back", () => { P = [boss(), mk("Alice", { x: 2900, wants: {} })]; P[1].home = put(P[1], 2900, 3150).t; P[1].setup = [(b) => { b.fareRequest = { gp: 30, had: 0, side: "karamja", at: clock }; b.hasAuditedBankOnce = true; }]; W.every = () => { if (sideOf(P[0].t) === "karamja" && !P[0].tr.screen && !P[0].tr.gap) W.purse = cnt(P[0].inv, 995); }; }, 30 * MIN, () => (cnt(P[1].inv, 995) !== 30 ? `Alice has ${cnt(P[1].inv, 995)}` : W.purse < 30 ? `only ${W.purse} left for the way back` : ""));
  // The bot as it is in training: bound to its last opponent, then on its way out. `sign` false: a fight it has no way out of.
  const training = (p, on, sign = true) => { const b = p.bot; if (!b || b.meshTransfer) return; if (on) { b.mode = "combat"; b.activeJob ??= { type: "combat" }; b.activeJob.qmFoe = sign ? 7 : null; } else if (b.mode === "combat") { b.mode = "waiting"; b.activeJob = null; } };
  const fightUntil = (ms, sign) => { const end = P[0].bot?.qmSession?.momentUntil; if (end) W.end ??= end; const on = !(W.end && clock >= W.end + ms); P[1].combat = on; training(P[1], on, sign); if (on && P[1].bot?.meshTransfer) W.pulled = 1; };
  const extras = () => P[0].logs.filter((l) => /more seconds for/.test(l)).length;
  await sim("D/on its way out when the time is up: gets extra time, same round", () => { P = [boss(), A(), D()]; W.every = () => fightUntil(20000); }, 30 * MIN, () => all(P[1], P[2]) || (W.pulled ? "pulled out of a fight" : extras() !== 1 ? `${extras()} times extra` : /to 2 bot/.test(rounds()[0]) ? "" : rounds()[0]));
  await sim("D/on its way out, a fifth of the messages is lost: served, nobody pulled out of a fight", () => { loss = 0.2; P = [boss(), A(), D()]; W.every = () => fightUntil(20000); }, 30 * MIN, () => all(P[1], P[2]) || (W.pulled ? "pulled out of a fight" : extras() > rounds().length ? "more than once a round" : ""));
  await sim("D/still fighting without a way out: no extra time", () => { P = [boss(), A(), D()]; W.every = () => fightUntil(20000, false); }, 30 * MIN, () => all(P[1], P[2]) || (W.pulled ? "pulled out of a fight" : extras() ? "extra time for nothing" : ""));
  await sim("D/says it is coming and never does: thirty seconds once, then he goes on", () => { P = [boss(), A(), D()]; W.every = () => { fightUntil(1e9); W.wait ??= 0; if (/^QM: (waiting for|asking) Alice/.test(P[0].bot?.status ?? "")) { W.wait += clock - (W.seen ?? clock); } W.seen = clock; if (!W.first && rounds().length) W.first = W.wait; }; }, 20 * MIN, () => all(P[2]) || (W.pulled ? "pulled out of a fight" : extras() > rounds().length ? "more than once a round" : !W.first || W.first > 100000 ? `waited ${W.first}` : ""));
  await sim("D/somebody needs him during the extra time: served at once", () => { P = [boss(), A(), D({ wants: {} })]; W.every = () => { fightUntil(1e9); if (W.end && clock > W.end + 6000 && !P[2].wants[954]) { P[2].wants = { 954: 1 }; W.asked = clock - W.t0; als.run(P[2], () => P[2].bot.meshPublishSupplyDigest(true)); } }; }, 20 * MIN, () => all(P[2]) || (doneAtS(P[2]) - W.asked / 1000 > 120 ? `took ${doneAtS(P[2]) - W.asked / 1000}s` : ""));
  await sim("D/every failed walk takes four minutes: the bot gives up in time", () => { P = [boss(), put(A(), 2612, 3100)]; W.wall = (p, d) => p.name === "Alice" && near(d, ARDY); P[1].setup = [(b) => { const real = b.safeWalkNear; b.safeWalkNear = async (d, r) => { if (W.wall(P[1], d)) { await step(400); return false; } return real(d, r); }; }]; }, 60 * MIN, () => all(P[1]) || (P[1].logs.some((l) => /cannot_reach_bank/.test(l) && parseInt(l) < 600) ? "" : "held up too long"));
  // Fishing Contest and the tunnel
  const FALW = { x: 2946, z: 3369 }, over = (p, fc, at) => { p.fc = fc; return put(p, at.x, at.z); };
  await sim("D/tunnel: he has it, the bot by Seers' stays on its side and they meet near its end", () => { W.longBoat = 1; P = [over(boss(), 1, FALW), over(A(), 0, { x: 2745, z: 3480 })]; }, 30 * MIN, () => all(P[1]) || (P[1].tunnel || P[1].crossed ? "the bot crossed" : metAt(/Seers|Catherby/) ? "" : pinged().join(" | ")));
  await sim("D/tunnel: only the bot has it, and he would need the boat: the bot comes over", () => { W.longBoat = 1; P = [over(boss(), 0, { x: 2809, z: 3441 }), over(A(), 1, { x: 2900, z: 3440 })]; }, 30 * MIN, () => all(P[1]) || (P[0].crossed ? "he took the boat" : P[1].tunnel !== 1 ? `through the tunnel ${P[1].tunnel ?? 0} times` : ""));
  await sim("D/tunnel: neither has it, both can sail: he crosses once, the bot doesn't sail twice", () => { W.longBoat = 1; P = [over(boss(), 0, { x: 2809, z: 3441 }), over(A(), 0, { x: 2900, z: 3440 })]; }, 30 * MIN, () => all(P[1]) || (P[1].crossed || P[1].tunnel ? "the bot crossed" : P[0].crossed ? "" : "he did not cross"));
  await sim("D/tunnel: the bot does not get through: next time he comes to its side", () => { W.longBoat = 1; P = [over(boss(), 0, { x: 2809, z: 3441 }), over(A(), 1, { x: 2900, z: 3440 })]; P[1].noTunnel = 1; }, 60 * MIN, () => all(P[1]) || (P[0].crossed ? "" : "he did not cross"));
  // By boat: he can't get over, the bot can. It pays both ways and gets home again
  const sailor = (gp) => { const p = over(A(), 0, { x: 3029, z: 3230 }); p.home = { ...p.t }; p.bank.set(995, gp); p.idle = async (b, q) => { if (sideOf(q.t) === sideOf(q.home)) return false; await b.crossMountainViaBoatBridge(sideOf(q.home)); return true; }; return p; };
  await sim("D/boat: he can't cross, the bot has the fare for both ways: it sails, gets its things and sails home", () => { W.longBoat = W.fares = 1; P = [over(boss(), 0, { x: 2700, z: 3300 }), sailor(500)]; P[0].noBoat = 1; }, 60 * MIN, () => all(P[1]) || (P[1].stranded ? "stranded" : P[1].crossed !== 2 ? `sailed ${P[1].crossed ?? 0} times` : sideOf(P[1].t) !== "east" ? "not home" : ""));
  await sim("D/boat: he can't cross and one bank on his side is held: they meet at another one there", () => { W.longBoat = W.fares = 1; P = [over(boss(), 0, { x: 2700, z: 3300 }), sailor(500)]; P[0].noBoat = 1; P[0].setup = [(b) => b.noteMeetingFailed("Alice", { x: 2726, z: 3492 }, true)]; }, 60 * MIN, () => all(P[1]) || (P[1].stranded ? "stranded" : doneAtS(P[1]) > 900 ? `took ${doneAtS(P[1])}s` : ""));
  await sim("D/boat: he can't cross and the bot has the fare for one way only: it stays at work", () => { W.longBoat = W.fares = 1; P = [over(boss(), 0, { x: 2700, z: 3300 }), sailor(100)]; P[0].noBoat = 1; }, 40 * MIN, () => (P[1].crossed || P[1].stranded ? "the bot sailed" : P[1].work < 300 ? `the bot only worked ${P[1].work}` : ""));
  await sim("D/both usual banks closed to the bot: he does not go on for ever", () => { P = [boss(), put(A(), 2612, 3100), D()]; W.wall = (p, d) => p.name === "Alice"; }, 60 * MIN, () => all(P[2]) || (pinged().length > 8 ? `${pinged().length} calls` : P[0].work < 300 ? `Boss only worked ${P[0].work}` : ""));
}
// Fault-injection scenarios: async inventory/offer lag, confirm combat after openLedger,
// degraded transport, client Trade/Bank API glitches, and multi-world QM isolation.
if (process.env.MP_PHASE_A) {
  await sim("F/delayed inventory arrival after confirm", () => {
    W.realState = true; W.delayInvMs = 3000; P = [boss(), A({ bank: { 995: 100 } })];
  }, 25 * MIN, () => {
    const open = P.flatMap((p) => p.bot.readLedger().open.map((r) => `${p.name}:${r.state}`));
    return all(P[1]) || (W.moves.length !== 2 ? `${W.moves.length} moves` : "") || (open.length ? "open " + open : "");
  });
  for (const ms of [900, 2400, 5000]) await sim(`F/donor items return ${ms} ms late on confirm cancel`, () => {
    W.realState = true; P = [boss(), A({ bank: { 995: 100 } })]; let n = 0;
    W.onConfirm = (p) => { if (n++ < 1) closeTrade(p, ms); };
  }, 2 * MIN, () => all(P[1]) || (P.some((p) => p.logs.some((l) => /canceled \(/.test(l))) ? "gave up" : "") || (W.opened !== 2 ? `${W.opened} trades` : "")
    || (P[0].bot.readLedger().open.length ? "open record" : ""));
  await sim("F/theirOffer lag with partial snapshot and placeholders", () => {
    W.theirOfferLagMs = 1800; W.theirOfferPlaceholders = true; P = [boss(), A()];
  }, 20 * MIN, () => all(P[1]) || (W.moves.length !== 2 ? `${W.moves.length} moves` : ""));
  await sim("F/confirm screen combat after openLedger, canceled", () => {
    W.realState = true; P = [boss(), A({ bank: { 995: 100 } })]; let fired = 0;
    W.onConfirm = (p) => {
      if (!fired && P[0].bot.readLedger().open.some((r) => r.state === "confirming")) {
        fired = 1; P[0].combat = true; closeTrade(p);
        at(12000, () => { P[0].combat = false; });
      }
    };
  }, 30 * MIN, () => {
    const b = P[0].bot, open = P.flatMap((p) => p.bot.readLedger().open.map((r) => `${p.name}:${r.state}`));
    return all(P[1]) || (open.length ? "open " + open : "") || (b.fleetStock.get(960) || b.fleetStock.get(590) ? "kept " + JSON.stringify([...b.fleetStock]) : "");
  });
  await sim("F/confirm screen combat after openLedger, executed", () => {
    W.realState = true; P = [boss(), A({ bank: { 995: 100 } })]; let fired = 0;
    W.onConfirm = () => {
      if (!fired && P[0].bot.readLedger().open.some((r) => r.state === "confirming")) {
        fired = 1; P[0].combat = true;
        at(12000, () => { P[0].combat = false; });
      }
    };
  }, 30 * MIN, () => {
    const b = P[0].bot, open = P.flatMap((p) => p.bot.readLedger().open.map((r) => `${p.name}:${r.state}`));
    return all(P[1]) || (W.moves.length !== 2 ? `${W.moves.length} moves` : "") || (open.length ? "open " + open : "") || (b.fleetStock.get(960) || b.fleetStock.get(590) ? "kept " + JSON.stringify([...b.fleetStock]) : "");
  });
  await sim("F/BroadcastChannel unavailable with localStorage fallback", () => {
    W.noBroadcast = true; P = [boss(), A(), B()];
  }, 30 * MIN, () => all(P[1], P[2]) || (P.some((p) => p.bot.mesh.transport !== "localStorage-bus") ? "did not fall back" : ""));
  await sim("F/jittered, reordered and duplicated mesh packets", () => {
    W.busJitter = { min: 20, max: 6000, dup: 0.25 }; P = [boss(), A(), B()];
  }, 30 * MIN, () => all(P[1], P[2]) || (W.pk.QM_PING > 20 ? "ping storm " + W.pk.QM_PING : ""));
  await sim("F/confirm screen not ready then text-only rows", () => {
    W.confirmReadyDelayMs = 2400; W.confirmTextOnly = true; P = [boss(), A()];
  }, 20 * MIN, () => all(P[1]) || (W.opened > 1 ? `opened ${W.opened} trades` : ""));
  await sim("F/Trade API glitches: request false, offer false, accept hang", () => {
    let req = 0, off = 0, acc = 0;
    W.tradeFault = {
      request: () => (req++ < 1 ? false : true),
      offer: () => (off++ < 1 ? false : true),
      acceptHang: (p, scr) => (scr === "offer" && p.name === "Boss" && acc++ < 1 ? 7000 : 0)
    };
    P = [boss(), A()];
  }, 20 * MIN, () => all(P[1]) || (W.moves.length !== 2 ? `${W.moves.length} moves` : ""));
  await sim("F/Bank glitches: waitReady false, setNoteMode fails, short withdraw", () => {
    let wr = 0, wd = 0;
    W.bankFault = {
      waitReady: () => (wr++ < 1 ? false : true),
      setNoteMode: () => false,
      withdrawShort: (_, id, n) => (id === 960 && wd++ < 1 ? Math.max(1, n - 3) : n)
    };
    P = [boss(), A()];
  }, 25 * MIN, () => all(P[1]));
  await sim("F/multi-world isolation with competing QMs", () => {
    const wOf = (nm) => (nm === "Boss" || nm === "Alice" ? 1 : 2);
    P = [
      boss({ extra: { world: 1, set: { quartermasterName: "Boss" } } }),
      A({ extra: { world: 1, set: { quartermasterName: "Boss" } } }),
      mk("Boss2", { x: 2729, bank: { 995: 20000, 960: 200, 590: 9, 1755: 9 }, extra: { world: 2, set: { quartermasterName: "Boss2" } } }),
      mk("Bob", { x: 2650, wants: { 1755: 1, 960: 3 }, extra: { world: 2, set: { quartermasterName: "Boss2" } } })
    ];
    return void wOf;
  }, 25 * MIN, () => {
    const wOf = (nm) => (nm === "Boss" || nm === "Alice" ? 1 : 2);
    const cross = W.moves.find(([a, b]) => wOf(a) !== wOf(b));
    return (cross ? `cross-world trade ${cross.join("->")}` : "") || all(P[1], P[3]);
  });
  // Phase 5: end-to-end QM treasury < 100k -> Ardougne thieving fund jobs -> coin hand-in -> RC gold request fulfilled.
  await sim("T/QM under 100k dispatches Ardougne earners and reaches 100k", () => {
    W.set = { qmTreasuryTargetGp: 100000 };
    const earner = (n, x, th) => mk(n, { x, wants: {}, bank: { 995: 1000 }, extra: { setup: [(b) => { b.pickCoinTarget = () => ({ npcs: ["Knight of Ardougne"], tile: { x: 2654, z: 3303 }, label: "Ardougne Knights", gp: 50, level: th, hurt: 3, ticks: 100 }); }] } });
    P = [
      boss({ bank: { 995: 20000 } }),
      earner("Alice", 2654, 55),
      earner("Bob", 2660, 70),
      earner("Cora", 2650, 80),
      mk("Eve", { x: 2654, wants: {}, bank: { 995: 1000 }, extra: { quest: true } })
    ];
  }, 30 * MIN, () => {
    if (P[4].jobs) return "mid-quest Eve was dispatched a fund job";
    if (has(P[0], 995) < 100000) return `Boss only has ${has(P[0], 995)}gp`;
    if (!P.slice(1, 4).some((p) => p.logs.some((l) => /Ardougne/.test(l)))) return "no worker picked Ardougne";
    if (P.slice(1, 4).some((p) => has(p, 995) < 1000)) return "earner dropped below own 1,000gp baseline";
    return "";
  });
  await sim("T/RC bot requests 100k gp, QM funds treasury via Ardougne then delivers", () => {
    W.set = { qmTreasuryTargetGp: 130000 };
    const earner = (n, x) => mk(n, { x, wants: {}, bank: { 995: 500 }, extra: { setup: [(b) => { b.pickCoinTarget = () => ({ npcs: ["Hero"], tile: { x: 2654, z: 3308 }, label: "Ardougne Heroes", gp: 200, level: 80, hurt: 4, ticks: 100 }); }] } });
    P = [
      boss({ bank: { 995: 40000 } }),
      mk("Alice", { x: 2654, wants: {}, bank: { 995: 500 }, extra: { setup: [(b) => { b.coinRequestGp = 100000; b.isFreeForQmJob = () => false; }] } }),
      earner("Bob", 2660),
      earner("Cora", 2650),
      earner("Dora", 2645)
    ];
    W.every = () => {
      if (!W.delivered && has(P[1], 995) >= 100000) {
        W.delivered = 1;
        W.set.qmTreasuryTargetGp = 0; // stop treasury refilling after the RC request is fulfilled
        for (const p of P) p.run = false;
      }
    };
  }, 30 * MIN, () => {
    if (!P.slice(2).some((p) => p.jobs > 0)) return "no earners worked";
    if (has(P[1], 995) < 100000) return `Alice only has ${has(P[1], 995)}gp (Boss has ${has(P[0], 995)}gp)`;
    if (W.opened > 8) return `too many trades (${W.opened})`;
    return "";
  });
  // Phase 6: bulk combat/skilling commodity deliveries (noted essence/logs, cannon set + balls, opt-in surplus food).
  await sim("B/bulk rune essence (1000) & logs (600) delivered noted in one trip", () => {
    P = [
      boss({ bank: { 1436: 1000, 1511: 600 } }),
      mk("Alice", { wants: { 1436: 1000, 1511: 600 } })
    ];
  }, 20 * MIN, () => {
    if (has(P[1], 1436) < 1000) return `Alice got ${has(P[1], 1436)}/1000 rune essence`;
    if (has(P[1], 1511) < 600) return `Alice got ${has(P[1], 1511)}/600 logs`;
    if (W.opened > 3) return `too many trades (${W.opened})`;
    return "";
  });
  await sim("B/cannon set (6,8,10,12) & 500 cannonballs (2) delivered", () => {
    P = [
      boss({ bank: { 6: 1, 8: 1, 10: 1, 12: 1, 2: 500 } }),
      mk("Alice", { wants: { 6: 1, 8: 1, 10: 1, 12: 1, 2: 500 } })
    ];
  }, 20 * MIN, () => {
    for (const id of [6, 8, 10, 12]) {
      if (has(P[1], id) < 1) return `Alice missing cannon part ${id}`;
    }
    if (has(P[1], 2) < 500) return `Alice got ${has(P[1], 2)}/500 cannonballs`;
    return "";
  });
  await sim("B/opt-in surplus cooked food (379 Lobster) collected and delivered", () => {
    W.set = { qmShareSurplusFood: true, qmFoodKeepMin: 100 };
    P = [
      boss({ bank: {} }),
      mk("Alice", { wants: { 379: 200 } }),
      mk("Bob", { bank: { 379: 350 } })
    ];
  }, 25 * MIN, () => {
    if (has(P[1], 379) < 200) return `Alice got ${has(P[1], 379)}/200 Lobsters`;
    if (has(P[2], 379) < 100) return `Bob dropped below qmFoodKeepMin (has ${has(P[2], 379)})`;
    return "";
  });
}
if(process.env.MP_PHASE_A_FLEET){
  let peak=0,oldest=0,bytes=0,first=0,summary;
  await sim("fleet29",()=>{
    P=[boss(),...Array.from({length:29},(_,i)=>mk("Peer"+String.fromCharCode(65+Math.floor(i/26),65+i%26),{wants:{960:1}}))];
    W.every=(sec)=>{
      if(sec<first)return;
      first=sec+0.5;
      bytes=Math.max(bytes,[...store].reduce((n,[k,v])=>n+Buffer.byteLength(k+v),0));
      for(const p of P){
        const q=p.bot.mesh.inboundQueue;
        peak=Math.max(peak,q.length);
        oldest=Math.max(oldest,clock-(q[0]?.at??clock));
      }
    };
  },30*MIN,()=>{
    summary={peak,oldest,bytes,served:P.slice(1).filter(p=>has(p,960)>0).length,opened:W.opened,
      firstMove:W.moveTimes?.[0],lastMove:W.moveTimes?.at(-1),errors:W.bad.length,
      retained: P[0].bot.qmTraceExport?.().history.length,dropped:P[0].bot.qmTraceExport?.().dropped};
    return all(...P.slice(1));
  });
  console.log(JSON.stringify(summary));
}
process.exit(process.exitCode ?? 0);
