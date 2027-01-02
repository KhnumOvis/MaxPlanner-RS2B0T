// A small copy of the server's woodcutting and fletching clock and of the client around it, for r78 to r81.
// The server's part follows cut_logs.rs2 and woodcut.rs2 (LostCity content a922d42). No real client and no real server is involved.
import assert from "node:assert/strict";
class Tile {
  constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); }
  distanceTo(o) { return Math.max(Math.abs(this.x - o.x), Math.abs(this.z - o.z)); }
}
const KNIFE = 946, LOGS = 1511, WILLOW = 1519, AXE = 1359, SHAFTS = 52;
const YEW = 1515;
const NAMES = { [YEW]: "Yew logs", [KNIFE]: "Knife", [LOGS]: "Logs", [WILLOW]: "Willow logs", [AXE]: "Rune axe", [SHAFTS]: "Arrow shaft" };
const LOG_XP = { [LOGS]: 25, [WILLOW]: 67.5, [YEW]: 175 };
const SWING = "You swing your axe at the tree.";
let W;
const random = () => { W.seed = (W.seed * 1103515245 + 12345) % 2147483648; return W.seed / 2147483648; };
const levelFor = (xp) => { let p = 0, l = 1; for (; l < 99; l++) { p += Math.floor(l + 300 * 2 ** (l / 7)); if (Math.floor(p / 4) > xp) break; } return l; };
const held = (id) => W.pack.filter((i) => i === id).length;

function world(o = {}) {
  W = {
    seed: 7, tick: 100, ms: 1e6, chance: 0.25, fell: 0, lag: () => 0, here: new Tile(10, 11), trees: [{ id: 1, x: 10, z: 12 }, { id: 1, x: 20, z: 12 }],
    pack: [AXE, KNIFE, LOGS], bank: new Map(), bankOpen: false, fighting: false, ents: [], state: "running", hold: null, stoppedBy: null,
    delay: 0, target: null, weak: null, anim: -1, chat: [], wire: [], batches: [], calls: [], refuse: null, clicks: [], product: WILLOW, moves: false, tree: "Willow", dialog: false, ingame: true, level: 0, xp: null, bankAt: null, goal: null, waits: [], ears: new Set(), got: 0, ground: [], spots: [], members: true, split: false, ...o
  };
  W.seen = { pack: [...W.pack], trees: W.trees.map((t) => ({ ...t })) };
}
const say = (text) => { W.chat.unshift({ type: 0, username: "", text }); W.chat.length = Math.min(W.chat.length, 100); };
const standing = (t) => W.trees.find((x) => x.x === t.x && x.z === t.z && !x.down);
function roll(tree) {
  if (random() >= W.chance) return;
  if (W.pack.length < 28) { W.pack.push(W.product); W.got++; say(`You get some ${NAMES[W.product].toLowerCase()}.`); if (W.level && random() < W.level) { W.dialog = true; W.target = null; } }
  if (W.target && random() < W.fell) { tree.down = W.tick + 30; W.target = null; }
}
const gap = (from, me) => Math.max(from - me, 0, me - (from + 1)); // trees are 2 x 2
const beside = (t) => gap(t.x, W.here.x) + gap(t.z, W.here.z) === 1;
const stand = (t) => new Tile(Math.min(Math.max(W.here.x, t.x), t.x + 1), W.here.z < t.z + 1 ? t.z - 1 : t.z + 2);
function stepTo(to, radius) { // running, two tiles a tick
  for (let i = 0; i < 2 && Math.max(Math.abs(to.x - W.here.x), Math.abs(to.z - W.here.z)) > radius; i++)
    W.here = new Tile(W.here.x + Math.sign(to.x - W.here.x), W.here.z + Math.sign(to.z - W.here.z));
}
function serverTick() {
  W.tick++;
  const now = W.tick;
  for (const t of W.trees) if (t.down && t.down <= now) t.down = 0;
  const due = W.wire.filter((p) => p.at <= now); W.wire = W.wire.filter((p) => p.at > now);
  for (const p of due) {
    W.goal = null; W.dialog = false; // a click closes what is open and ends a walk
    if (p.batch && W.members && W.pack[p.knife] === KNIFE && W.pack[p.log] === LOGS) {
      W.anim = 1248;
      if (W.delay < now) W.delay = now + 2;
      W.weak = W.split ? { at: W.delay } : null; // the batch closes the menu, and that drops the cutting of the log
    }
    W.target = standing(p.tree) ? { tree: standing(p.tree), op: 1 } : null;
  }
  if (W.weak && W.weak.at <= now) { W.pack[W.pack.indexOf(LOGS)] = SHAFTS; W.weak = null; }
  if (W.goal) stepTo(W.goal, W.goal.radius);
  const t = W.target;
  if (W.moves && t && standing(t.tree) && !beside(t.tree)) { const at = stand(t.tree); stepTo(at, 0); if (!beside(t.tree)) return ears(); }
  if (t && !standing(t.tree)) W.target = null;
  else if (t?.op === 1) {
    if (W.pack.length >= 28) W.target = null;
    else if (W.delay < now) W.delay = now + 3;
    else { say(SWING); if (W.anim !== 1248) W.anim = 867; t.op = 3; if (W.delay === now) roll(t.tree); }
  } else if (t?.op === 3) {
    if (W.pack.length >= 28) W.target = null;
    else if (W.delay < now) W.delay = now + 3;
    else if (W.delay === now) roll(t.tree);
  }
  ears();
}
function ears() {
  if (W.ingame) for (const f of [...W.ears]) f(); // PLAYER_INFO: messages and animations are in, pack and trees are not
  W.seen = { pack: [...W.pack], trees: W.trees.map((x) => ({ ...x })) };
}
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(setImmediate); };
async function pump() {
  if (W.state === "running") for (const w of [...W.waits]) {
    const ok = w.cond?.() ?? W.tick >= w.tick;
    if (ok || W.ms >= (w.until ?? Infinity)) { W.waits.splice(W.waits.indexOf(w), 1); w.done(ok); }
  }
  await settle();
}
const pass = async (ticks = 1) => { for (let i = 0; i < ticks; i++) { W.ms += 600; serverTick(); await pump(); } };
const wait = (w) => new Promise((done, fail) => W.waits.push({ ...w, done, fail }));
const abort = async () => { W.state = "stopping"; for (const w of W.waits.splice(0)) w.fail(Object.assign(new Error("stop"), { name: "ScriptAborted" })); await settle(); };
const send = (p) => W.wire.push({ ...p, at: W.tick + 1 + W.lag(W.batches.length) });

performance.now = () => W.ms;
Date.now = () => 1.8e12 + W.ms;
const item = (id, slot) => ({ id, slot, name: NAMES[id], count: 1, comId: 3214, actions: () => [], interact: async (op) => { if (op === "Drop" && !W.sticky && W.pack.includes(id)) { W.pack.splice(W.pack.indexOf(id), 1); W.ground.push(id); W.target = null; W.onDrop?.(); } return true; } });
const none = () => null, no = () => false;
const query = (rows) => { let r = rows; const q = { name: () => q, action: () => q, within: () => q, withinOf: () => q, where: (f) => { r = r.filter(f); return q; }, results: () => r, nearest: () => (W.moves ? [...r].sort((a, b) => a.tile().distanceTo(W.here) - b.tile().distanceTo(W.here)) : r)[0] ?? null }; return q; };
const treeRows = () => W.seen.trees.filter((t) => !t.down).map((t) => ({ id: t.id, tile: () => new Tile(t.x, t.z), actions: () => ["Chop down"], interact: async () => { W.clicks.push(W.tick); send({ tree: t }); return true; } }));
async function walk(goal, { radius = 2 } = {}) { // the bot may move the goal while it walks
  const before = W.tick; W.target = null; goal.radius = radius; W.goal = goal;
  await wait({ cond: () => W.goal !== goal || W.here.distanceTo(goal) <= radius, until: W.ms + 240000, tick: before });
  const there = W.here.distanceTo(goal) <= radius; W.goal = null;
  return there;
}
const loose = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : none) });
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, Tile, AXES: [], WHIRLPOOL_IDS: [], GAS_ROCK_IDS: [], PICKAXES: [], ENT_NPC_IDS: [], BANK_LOCATIONS: [], nearestUsableBank: none, bankUnlocked: () => true, LoopingBot: class { log() {} on() {} }, isEntNpcId: (id) => id === 444,
  events: { on: () => no }, Execution: { delayTicks: (n) => wait({ tick: W.tick + n }), delayUntil: (cond, ms = 6000) => wait({ cond, until: W.ms + ms }), noteProgress() {} },
  Game: loose({ tile: () => W.here, tick: () => W.tick, ingame: () => W.ingame, sceneReady: () => W.ingame, autoRetaliateOn: () => true, world: () => 1, inCombat: () => W.fighting, myName: () => "tester" }),
  Skills: { xp: (s) => W.xp?.(s) ?? Math.floor(W.got * (LOG_XP[W.product] ?? 67.5)), level: (s) => (W.xp ? levelFor(W.xp(s)) : 60), effective: () => 60, hpFraction: () => 1 }, Quests: { all: () => W.quests ?? [], points: () => 0 },
  Inventory: loose({ items: () => W.seen.pack.map(item), countById: (id) => W.seen.pack.filter((i) => i === id).length, used: () => W.seen.pack.length, free: () => 28 - W.seen.pack.length, isFull: () => W.seen.pack.length >= 28, count: (n) => W.seen.pack.filter((i) => NAMES[i] === n).length }),
  Equipment: loose({ items: () => [], contains: no }), Trade: loose({ active: no }), Shop: loose({ isOpen: no }), ChatDialog: loose({ isOpen: () => W.dialog, canContinue: no }),
  depositAllExcept: (keep) => (name) => !keep.some((k) => k.toLowerCase() === name.toLowerCase()), withdrawOp: none,
  Bank: loose({
    waitReady: async () => W.bankOpen, isOpen: () => W.bankOpen, close: async () => { W.bankOpen = false; return true; }, items: () => [...W.bank].filter(([, n]) => n > 0).map(([id, count]) => ({ id, name: NAMES[id], count, ops: [] })),
    count: (x) => W.bank.get(Number(x)) ?? [...W.bank].find(([id]) => NAMES[id] === x)?.[1] ?? 0,
    depositAllMatching: async (f) => { for (const id of W.pack.filter((i) => f(NAMES[i]))) W.bank.set(id, (W.bank.get(id) ?? 0) + 1); W.pack = W.pack.filter((i) => !f(NAMES[i])); W.seen.pack = [...W.pack]; },
    withdrawXById: async (id, n) => take(id, n), withdrawById: async (id) => take(id, 1), withdrawX: async (name, n) => take(Number(Object.keys(NAMES).find((k) => NAMES[k] === name)), n)
  }),
  Npcs: { query: () => query([...W.ents.map((t) => ({ id: 444, name: "Ent", tile: () => t })), ...W.spots]) }, Players: { query: () => query([]) }, GroundItems: { query: () => query([]) }, Locs: { query: () => query(W.rocks ?? treeRows()) },
  Reachability: { canReach: () => true }, Traversal: loose({ walkTo: walk, walkResilient: walk }), Banking: loose({ open: async () => { await wait({ tick: W.tick + 2 }); return (W.bankOpen = !!W.bankAt && W.here.distanceTo(W.bankAt) <= 6); } }), RunManager: loose({}), SettingsStore: loose({})
}, { get: (t, k) => (k in t ? t[k] : loose({})) });
function take(id, n) { const k = Math.min(n, W.bank.get(id) ?? 0); W.bank.set(id, (W.bank.get(id) ?? 0) - k); for (let i = 0; i < k; i++) W.pack.push(id); W.seen.pack = [...W.pack]; return k > 0; }
const client = () => ({
  protocol: { version: 289 }, runner: { pause() { W.state = "paused"; W.bot.onPause(); }, resume() { W.state = "running"; W.bot.onResume(); }, get state() { return W.state; }, ctx: { get watchdogHold() { return W.hold; } } },
  host: { addTickListener: (f) => { W.ears.add(f); return () => W.ears.delete(f); } },
  reader: {
    selfAnim: () => W.anim, chat: (n) => W.chat.slice(0, n), inventory: () => W.seen.pack.map(item), modals: () => ({ main: -1, side: -1, chat: W.dialog ? 1 : -1 }), locReachable: (x, z) => !(W.noReach ?? []).some(([a, b]) => a === x && b === z),
    locs: () => W.seen.trees.filter((t) => !t.down).map((t) => ({ id: t.id, width: 2, ops: ["Chop down", null], tile: { x: t.x, z: t.z, level: 0 } }))
  },
  actions: { flushOut: () => false, woodcutBatchRaw(knife, log, loc, op, make) { assert.deepEqual([knife.id, log.id, op, make], [KNIFE, LOGS, "Chop down", 8889]); W.calls.push(W.tick); if (W.refuse?.(W.calls.length - 1)) return false; W.batches.push(W.tick); send({ batch: true, knife: knife.slot, log: log.slot, tree: loc }); return true; } }
});
export { AXE, KNIFE, LOGS, NAMES, SHAFTS, Tile, WILLOW, W, YEW, abort, beside, client, held, pass, pump, random, send, serverTick, settle, treeRows, wait, world };
