// Force Task: the one resource chosen in the settings is gathered and banked, and nothing else, until Skip. The real main loop,
// planner and jobs run in a small world with trees, rocks, fishing spots, the essence mine and banks.
import assert from "node:assert/strict";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } distanceTo(o) { return gap(this, o); } }
const none = () => null, no = () => false, loose = (o = {}) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : none) });
const gap = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
const TROUT = 335, SALMON = 331, LOBSTER = 377, TUNA = 359, SWORDFISH = 371, SHARK = 383, OAK = 1521, WILLOW = 1519, YEW = 1515, IRON = 440, ESSENCE = 1436;
const AXE = 1351, PICKAXE = 1265, ROD = 309, FEATHER = 314, POT = 301, HARPOON = 311, COINS = 995;
const MINE = { x: 2911, z: 4832 }, inMine = () => W.me.z > 4700;
let W, itemName = String, xpForLevel = () => 0, clock = 1.8e12;
Date.now = () => clock;

const count = (id) => W.pack.filter((i) => i.id === id).reduce((sum, i) => sum + i.count, 0);
function give(id, n = 1) {
  const same = [FEATHER, COINS].includes(id) && W.pack.find((i) => i.id === id);
  if (same) same.count += n;
  else if ([FEATHER, COINS].includes(id)) W.pack.push({ id, count: n });
  else for (let k = 0; k < n && W.pack.length < 28; k++) W.pack.push({ id, count: 1 });
}
const take = (id) => { const i = W.pack.find((x) => x.id === id); if (i && --i.count < 1) W.pack.splice(W.pack.indexOf(i), 1); };
const level = (skill) => { let l = 1; while (l < 99 && xpForLevel(l + 1) <= W.xp(skill)) l++; return l; };
function tick() {
  clock += 600; W.tick++;
  const now = W.doing;
  if (now && W.tick >= now.at && W.pack.length < 28) { now.at = W.tick + 4; if (now.work() === false) W.doing = null; }
  W.onTick?.();
}
const caught = (id, skill, xp) => { give(id); W.got.push(id); W.gain[skill] = (W.gain[skill] ?? 0) + (W.sameLevel ? 0 : xp); };
const any = (ids) => ids[W.got.length % ids.length];

// Everything there is to click on, where the catalog says it is.
const thing = (name, ops, at, use, id = 1) => ({ id, name, ops, at, tile: () => at, actions: () => ops, valid: () => true, distance: () => gap(at, W.me),
  interact: async (op) => { assert.ok(ops.includes(op), `${op} on ${name}`); W.clicks.push(`${op} ${name}${name === "Fishing spot" ? ` (${ops.join("/")})` : ""}`); W.me = new Tile(at.x, at.z - 1); use(op); return true; } });
const work = (f) => () => { W.doing = { at: W.tick + 3, work: f }; };
const tree = (name, at, id, xp, lvl) => thing(name, ["Chop down"], at, work(() => { if (!count(AXE) || level("woodcutting") < lvl) return false; caught(id, "woodcutting", xp); }));
const FISH = { Lure: () => (!count(ROD) || !count(FEATHER) ? null : (take(FEATHER), level("fishing") >= 30 ? any([TROUT, SALMON]) : TROUT)), Cage: () => (count(POT) ? LOBSTER : null) };
const spot = (ops, at) => thing("Fishing spot", ops, at, (op) => work(() => {
  const id = op === "Harpoon" ? (!count(HARPOON) ? null : ops.includes("Net") ? SHARK : level("fishing") >= 50 ? any([TUNA, SWORDFISH]) : TUNA) : FISH[op]?.();
  if (!id) return false;
  caught(id, "fishing", 50);
})());

const query = (list) => {
  const tests = [], q = new Proxy({
    name: (...names) => { tests.push((l) => names.some((n) => n.toLowerCase() === l.name.toLowerCase())); return q; },
    action: (a) => { tests.push((l) => l.ops.includes(a)); return q; }, where: (f) => { tests.push(f); return q; },
    within: (r) => { tests.push((l) => gap(l.at, W.me) <= r); return q; }, withinOf: (t, r) => { tests.push((l) => gap(l.at, t) <= r); return q; },
    results: () => list().filter((l) => tests.every((f) => f(l))), nearest: () => q.results().sort((a, b) => gap(a.at, W.me) - gap(b.at, W.me))[0] ?? null
  }, { get: (t, k) => t[k] ?? (() => q) });
  return q;
};
const item = (i) => ({ ...i, name: itemName(i.id), actions: () => ["Drop"], interact: async (op) => { W.clicks.push(`${op} ${itemName(i.id)}`); if (op === "Drop") take(i.id); return true; } });
const idOf = (x) => (typeof x === "number" ? x : [...W.bank.keys()].find((id) => itemName(id).toLowerCase() === String(x).toLowerCase()));
async function withdraw(x, n) {
  const id = idOf(x), k = Math.min(n, W.bank.get(id) ?? 0), before = count(id);
  give(id, k); W.bank.set(id, (W.bank.get(id) ?? 0) - (count(id) - before));
  return count(id) > before;
}
async function walk(to, { radius = 2 } = {}) {
  for (let i = 0; i < 5; i++) tick();
  W.doing = null;
  if (W.closed?.(to) || inMine() !== to.z > 4700) return false;
  W.me = new Tile(to.x, to.z - Math.min(1, radius), to.level ?? 0);
  return true;
}
const stored = new Map();
globalThis.localStorage = { getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, String(v)), removeItem: (k) => stored.delete(k), key: (i) => [...stored.keys()][i] ?? null, get length() { return stored.size; } };
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, Tile, LoopingBot: class { on() {} }, AXES: [], PICKAXES: [], WHIRLPOOL_IDS: [], GAS_ROCK_IDS: [], ENT_NPC_IDS: new Set(), BANK_LOCATIONS: [], nearestUsableBank: none, bankUnlocked: () => true, isEntNpcId: no,
  resolveRockIds: (type) => (type === "iron" ? [2092] : [2096]), spotMatchesMethod: (ops, m) => ops.includes(m.op) && ops.includes(m.pair),
  Execution: { noteProgress() {}, delayTicks: async (n) => { for (let i = 0; i < n; i++) tick(); }, delayUntil: async (f, ms = 6000) => { for (const end = clock + ms; !f();) { if (clock >= end) return false; tick(); } return true; } },
  Game: loose({ tile: () => W.me, tick: () => W.tick, ingame: () => true, sceneReady: () => true, autoRetaliateOn: () => true, inCombat: no, world: () => 1, myName: () => "Tester" }),
  Skills: { xp: (s) => W.xp(s), level, effective: level, hpFraction: () => 1 }, Quests: { all: () => W.quests, points: () => 0 },
  Inventory: loose({ items: () => W.pack.map(item), countById: count, used: () => W.pack.length, free: () => 28 - W.pack.length, isFull: () => W.pack.length >= 28,
    count: (name) => W.pack.filter((i) => itemName(i.id) === name).reduce((s, i) => s + i.count, 0), first: (name) => W.pack.map(item).find((i) => i.name === name) ?? null, contains: (name) => W.pack.some((i) => itemName(i.id) === name) }),
  Equipment: loose({ items: () => [], contains: no }), ChatDialog: loose({ isOpen: no, canContinue: no }), Trade: loose({ active: no }), Shop: loose({ isOpen: no, open: async () => { W.shops++; return false; } }),
  depositAllExcept: (keep) => (name) => !keep.some((k) => k.toLowerCase() === name.toLowerCase()), withdrawOp: none,
  Bank: loose({
    isOpen: () => W.bankOpen, waitReady: async () => W.bankOpen, close: async () => { W.bankOpen = false; return true; }, count: (x) => W.bank.get(idOf(x)) ?? 0,
    items: () => [...W.bank].filter(([, n]) => n > 0).map(([id, n]) => ({ id, name: itemName(id), count: n, ops: [] })),
    depositAllMatching: async (f) => { for (const i of W.pack.filter((x) => f(itemName(x.id)))) { W.bank.set(i.id, (W.bank.get(i.id) ?? 0) + i.count); W.pack.splice(W.pack.indexOf(i), 1); } },
    withdrawXById: withdraw, withdrawById: (id) => withdraw(id, 1), withdrawX: withdraw, withdraw: (x) => withdraw(x, Infinity)
  }),
  Banking: loose({ open: async () => { tick(); return (W.bankOpen = W.banks.some((b) => gap(b, W.me) <= 8)); } }),
  Locs: { query: () => query(() => W.locs) }, Npcs: { query: () => query(() => W.npcs) }, GroundItems: { query: () => query(() => []) }, Players: { query: () => query(() => []) },
  Reachability: { canReach: () => true }, Traversal: loose({ walkTo: walk, walkResilient: walk }), events: { on: () => no }
}, { get: (t, k) => (k in t ? t[k] : loose()) });

const { MaxPlanner } = await import("../src/MaxPlanner.js");
const { SETTINGS } = await import("../src/settings.js");
const { FORCED_TASKS } = await import("../src/core/forcedTasks.js");
const { BANKS_2004, ESSENCE_TELEPORTERS, GATHER_SOURCES } = await import("../src/data/world.js");
const { QUEST_CATALOG } = await import("../src/data/quests.js");
({ itemName } = await import("../src/data/items.js")); ({ xpForLevel } = await import("../src/planner/engine.js"));

// What each choice stands for, written down a second time on purpose.
const TASKS = {
  cut_oaks: { label: "Cut Oaks", skill: "woodcutting", min: 15, gear: [AXE], ids: [OAK], click: /^Chop down Oak$/ },
  cut_willows: { label: "Cut Willows", skill: "woodcutting", min: 30, gear: [AXE], ids: [WILLOW], click: /^Chop down Willow$/ },
  cut_yews: { label: "Cut Yews", skill: "woodcutting", min: 60, gear: [AXE], ids: [YEW], click: /^Chop down Yew$/ },
  mine_essence: { label: "Mine Essence", skill: "mining", min: 1, gear: [PICKAXE], ids: [ESSENCE], click: /^(Teleport (Aubury|Wizard Cromperty)|Mine Rune Essence|Use Portal)$/ },
  mine_iron: { label: "Mine Iron", skill: "mining", min: 15, gear: [PICKAXE], ids: [IRON], click: /^Mine Iron rocks$/ },
  fly_fishing: { label: "Fly Fishing", skill: "fishing", min: 20, gear: [ROD, FEATHER], ids: [TROUT], click: /^Lure Fishing spot \(Lure\/Bait\)$/ },
  cage_fishing: { label: "Cage Fishing", skill: "fishing", min: 40, gear: [POT], ids: [LOBSTER], click: /^Cage Fishing spot \(Cage\/Harpoon\)$/ },
  harpoon_fishing: { label: "Harpoon Fishing", skill: "fishing", min: 35, gear: [HARPOON], ids: [TUNA], click: /^Harpoon Fishing spot \(Cage\/Harpoon\)$/ }
};
const LEVELED = Object.entries(TASKS).filter(([, t]) => t.min > 1);

function places() {
  const locs = [], npcs = [];
  for (const [id, at] of Object.entries(GATHER_SOURCES).flatMap(([id, s]) => (s.altSpots ?? [s]).filter((p) => p.tile).map((p) => [Number(id), p.tile]))) {
    const s = GATHER_SOURCES[id], near = (x, z) => new Tile(at.x + x, at.z + z);
    if (s.kind === "woodcutting") locs.push(tree(s.treeNames[0], near(1, 1), id, 25, s.level), tree("Tree", near(0, 1), 1511, 25, 1));
    if (s.kind === "mining" && id === IRON) locs.push(...[1, 2].map((x) => thing("Iron rocks", ["Mine"], near(x, 1), work(() => { if (!count(PICKAXE)) return false; caught(IRON, "mining", 35); return false; }), 2092)), thing("Coal rocks", ["Mine"], near(0, 1), () => {}, 2096));
    if (s.kind === "fishing" && !s.cookAfterCatch) npcs.push(...(s.action === "Lure" ? [["Lure", "Bait"]] : [["Net", "Bait"], ["Net", "Harpoon"], ["Cage", "Harpoon"]]).map((ops, i) => spot(ops, near(i, 1))));
  }
  locs.push(thing("Rune Essence", ["Mine"], new Tile(MINE.x + 2, MINE.z), work(() => { if (!count(PICKAXE)) return false; caught(ESSENCE, "mining", 5); }), 2491), thing("Portal", ["Use"], new Tile(MINE.x - 4, MINE.z), () => { W.doing = null; W.me = W.cameFrom; }, 2492));
  npcs.push(...ESSENCE_TELEPORTERS.map((t) => thing(t.npc, ["Talk-to", "Teleport"], t.tile, () => { W.cameFrom = t.tile; W.me = new Tile(MINE.x, MINE.z); })));
  return { locs, npcs };
}
const quests = (open = []) => QUEST_CATALOG.map((q) => ({ name: q.name, status: open.includes(q.name.toLowerCase()) ? "not_started" : "complete" }));

function start(forceTask, { levels = {}, bank = {}, pack = [], settings = {}, keep = false, at = new Tile(2725, 3491), ...o } = {}) {
  if (!keep) stored.clear();
  const base = (s) => xpForLevel(levels[s] ?? 70), gain = {};
  W = { tick: 1, me: at, pack: pack.map((id) => ({ id, count: 1 })), bank: new Map(Object.entries(bank).map(([id, n]) => [Number(id), n])), bankOpen: false, banks: Object.values(BANKS_2004).map((b) => b.tile), doing: null, got: [], clicks: [], shops: 0,
    gain, xp: (s) => base(s) + (gain[s] ?? 0), quests: quests(), cameFrom: ESSENCE_TELEPORTERS[1].tile, ...places(), ...o };
  const b = new MaxPlanner(), set = { forceTask, questMode: "off", autoSolveClues: false, autoUtilities: false, autoTrain: false, useTeleports: false, enableBotMesh: false, ...settings };
  const read = (k, d) => set[k] ?? SETTINGS[k]?.default ?? d;
  Object.assign(b, { set, settings: { bool: read, num: read, str: read }, logs: [], log(m) { this.logs.push(m); }, recordError(w, e) { throw e; }, loop: b.loop.bind(b) });
  const runner = { state: "running", paintBot: null, pause() { runner.state = "paused"; b.onPause(); }, resume() { runner.state = "running"; b.onResume(); } };
  globalThis.rs2b0t = { runner };
  b.logControls = { ready: true, publish() {}, nudge() {} };
  b.initActivityRegistry(); b.loadState();
  return b;
}
const setup = (task, o = {}) => start(task, { levels: { [TASKS[task].skill]: TASKS[task].min }, bank: Object.fromEntries(TASKS[task].gear.map((id) => [id, id === FEATHER ? 5000 : 1])), ...o });
async function run(b, done, turns = 4000) {
  for (let i = 0; i < turns; i++) {
    if (done(b)) return;
    await b.loop(); tick();
    for (const [id] of W.bank) if (!W.allowed?.has(id)) (W.allowed ??= new Set()).add(id);
  }
  assert.fail(`not done: ${b.mode} / ${b.status}\n${b.logs.slice(-12).join("\n")}`);
}
const turns = async (b, n) => { let i = 0; await run(b, () => i++ >= n, n + 1); };
const banked = (ids) => ids.reduce((sum, id) => sum + (W.bank.get(id) ?? 0), 0);
const only = (task, ids = TASKS[task].ids, click = TASKS[task].click) => {
  assert.deepEqual(W.got.filter((id) => !ids.includes(id)), [], task);
  assert.deepEqual(W.clicks.filter((c) => !click.test(c)), [], task);
};
const idle = (b, why) => { assert.equal(b.mode, "forced_wait", b.status); assert.match(b.status, why); assert.equal(W.got.length + W.clicks.length + W.shops, 0); };
const untouched = (b) => { assert.equal(W.shops, 0); assert.equal(b.supplyAsks.size, 0); assert.ok(!Object.values(TASKS).some((t) => t.gear.some((id) => b.extraWanted.has(id)))); assert.ok(!b.logs.some((l) => /earning GP|asking the Quartermaster/.test(l))); };

test("the setting: normal planning by default, then the eight tasks in order, each with the catalog's level, tools and catch", () => {
  const { options, optionLabels, default: first } = SETTINGS.forceTask;
  assert.equal(first, "normal"); assert.equal(optionLabels.normal, "Normal planning");
  assert.deepEqual(options, ["normal", ...Object.keys(TASKS)]); assert.deepEqual(Object.keys(FORCED_TASKS), Object.keys(TASKS));
  assert.deepEqual(options.slice(1).map((o) => optionLabels[o]), Object.values(TASKS).map((t) => t.label)); assert.equal(Object.keys(optionLabels).length, 9);
  const row = (id) => { const s = GATHER_SOURCES[id]; return [itemName(id), s.level, s.treeNames?.[0] ?? s.rockType ?? `${s.action}/${s.pairAction}`, ...(s.gear ?? [])]; };
  assert.deepEqual([OAK, WILLOW, YEW, IRON, TROUT, SALMON, LOBSTER, TUNA, SWORDFISH, SHARK].map(row), [
    ["Oak logs", 15, "Oak"], ["Willow logs", 30, "Willow"], ["Yew logs", 60, "Yew"], ["Iron ore", 15, "iron"],
    ["Raw trout", 20, "Lure/Bait", "Fly fishing rod", "Feather"], ["Raw salmon", 30, "Lure/Bait", "Fly fishing rod", "Feather"], ["Raw lobster", 40, "Cage/Harpoon", "Lobster pot"],
    ["Raw tuna", 35, "Harpoon/Cage", "Harpoon"], ["Raw swordfish", 50, "Harpoon/Cage", "Harpoon"], ["Raw shark", 76, "Harpoon/Net", "Harpoon"]]);
  assert.equal(itemName(ESSENCE), "Rune essence"); assert.ok(Object.values(FORCED_TASKS).every((t) => !(t.ids ?? []).some((id) => GATHER_SOURCES[id].cookAfterCatch)));
});
test("nothing chosen, or a value that is not on the list: planning is the same as without the setting", async () => {
  const seen = [];
  for (const value of [undefined, "normal", "", "logs", "woodcutting", "Cut Oaks", "toString", null, 3]) {
    const b = start(value, { bank: { [AXE]: 1, [PICKAXE]: 1 }, settings: { autoTrain: true, supplyMode: "independent" } });
    assert.equal(b.forcedTask(), null); await turns(b, 60);
    assert.ok(!b.activeJob?.forcedTask); assert.ok(!b.logs.some((l) => /Force Task:/.test(l)));
    seen.push(JSON.stringify([b.mode, b.activeJob?.id, b.activeJob?.type, b.focus, W.clicks.length, W.got]));
  }
  assert.equal(new Set(seen).size, 1, seen.join("\n"));
});
test("all eight, at their lowest level: fetched tools, the right clicks, the right catch, and load after load in the bank", async () => {
  for (const [task, t] of Object.entries(TASKS)) {
    const b = setup(task, { settings: { miningPreference: "coal", powermineIron: true } });
    await run(b, () => banked(t.ids) >= 60);
    only(task); assert.equal(b.activeJob?.forcedTask ?? task, task); untouched(b);
    assert.equal(banked(t.ids) + t.ids.reduce((s, id) => s + count(id), 0), W.got.length, "every one is there");
    assert.ok(b.logs.some((l) => l.startsWith(`Force Task: ${t.label}, at `)));
    assert.equal(b.logs.filter((l) => /^Force Task/.test(l)).length, 1, "said once, not after every trip");
  }
});
test("one level short: it says so, waits and does nothing else, and begins when the level is there", async () => {
  for (const [task, t] of LEVELED) {
    const b = setup(task, { levels: { [t.skill]: t.min - 1 }, settings: { autoTrain: true } });
    await turns(b, 200);
    idle(b, new RegExp(`^Force Task: ${t.label}, waiting - needs ${t.skill} ${t.min} for ${itemName(t.ids.at(-1))}, you have ${t.min - 1}$`));
    assert.equal(b.logs.filter((l) => /^Force Task/.test(l)).length, 1); assert.equal(b.logs.filter((l) => /Cached Bank Scan/.test(l)).length, 0, "no new plan without a reason"); assert.ok(!b.logs.some((l) => /WATCHDOG/.test(l)));
    W.gain[t.skill] = xpForLevel(t.min) - xpForLevel(t.min - 1); await run(b, () => W.got.length > 5); only(task);
  }
});
test("fly fishing brings trout and, from 30 on, salmon; the harpoon tuna, then swordfish, then sharks, and never a cage or a net", async () => {
  for (const [task, lvl, ids, click] of [["fly_fishing", 29, [TROUT]], ["fly_fishing", 30, [TROUT, SALMON]], ["fly_fishing", 99, [TROUT, SALMON]], ["harpoon_fishing", 49, [TUNA]], ["harpoon_fishing", 50, [TUNA, SWORDFISH]],
    ["harpoon_fishing", 75, [TUNA, SWORDFISH]], ["harpoon_fishing", 76, [SHARK], /^Harpoon Fishing spot \(Net\/Harpoon\)$/], ["harpoon_fishing", 99, [SHARK], /^Harpoon Fishing spot \(Net\/Harpoon\)$/]]) {
    const b = setup(task, { levels: { fishing: lvl }, sameLevel: true }); await run(b, () => banked(ids) >= 50);
    only(task, ids, click); assert.deepEqual([...new Set(W.got)].sort(), [...ids].sort(), `${task} ${lvl}`);
  }
});
test("levels gained and new plans on the way change nothing", async () => {
  for (const [task, t] of Object.entries(TASKS)) {
    const b = setup(task); await run(b, () => W.got.length > 3);
    for (const lvl of [45, 62, 99]) {
      W.gain[t.skill] = xpForLevel(lvl); b.needsReaudit = true; const had = W.got.length; await run(b, () => W.got.length > had + 30);
      assert.equal(b.forcedTask(), task); assert.ok(W.clicks.every((c) => t.click.test(c) || (task === "harpoon_fishing" && /^Harpoon /.test(c))), task);
    }
  }
});
test("no tool, the wrong one or no feathers: it waits with the name of what is missing, and buys, earns and asks for nothing", async () => {
  const other = { axe: [PICKAXE, 1359], pickaxe: [AXE], rod: [307, FEATHER], feathers: [ROD], pot: [HARPOON, 303], harpoon: [POT, 305] };
  for (const [task, kind, why] of [["cut_oaks", "axe", /an axe/], ["mine_iron", "pickaxe", /a pickaxe/], ["mine_essence", "pickaxe", /a pickaxe/], ["fly_fishing", "rod", /needs Fly fishing rod,/], ["fly_fishing", "feathers", /needs Feather,/], ["cage_fishing", "pot", /needs Lobster pot,/], ["harpoon_fishing", "harpoon", /needs Harpoon,/]])
    for (const [coins, supplyMode] of [[500000, "independent"], [0, "quartermaster"]]) {
      const b = setup(task, { bank: { [COINS]: coins, ...Object.fromEntries(other[kind].map((id) => [id, 5])) }, settings: { supplyMode, enableHubTrading: true, autoTrain: true } });
      await turns(b, 150); idle(b, why); untouched(b);
      give(TASKS[task].gear[0]); if (task === "fly_fishing") give(FEATHER, 100); await run(b, () => W.got.length > 3); only(task);
    }
});
test("a tool the bank does not hand over after all: three looks, then it waits", async () => {
  for (const task of ["cut_oaks", "mine_iron", "mine_essence", "cage_fishing"]) {
    const b = setup(task); const gone = TASKS[task].gear[0];
    await run(b, () => b.activeJob?.forcedTask && b.mode !== "forced_wait"); W.bank.delete(gone); for (const i of W.pack.filter((x) => x.id === gone)) W.pack.splice(W.pack.indexOf(i), 1);
    const got = W.got.length; await run(b, () => b.mode === "forced_wait"); assert.equal(W.got.length, got); untouched(b); assert.equal(b.forcedTask(), task);
  }
});
test("the feathers run out: what was caught is there, it waits, and goes on with new ones", async () => {
  const b = setup("fly_fishing", { bank: { [ROD]: 1, [FEATHER]: 40 } }); await run(b, () => b.mode === "forced_wait");
  assert.equal(W.got.length, 40); assert.match(b.status, /needs Feather/); only("fly_fishing"); untouched(b);
  await turns(b, 100); assert.equal(W.got.length, 40); give(FEATHER, 30); await run(b, () => W.got.length === 70);
});
test("no spot can be reached: each is tried, then it waits, and goes on when the way is open", async () => {
  for (const [task, t] of LEVELED) {
    const spots = GATHER_SOURCES[t.ids[0]].altSpots.map((s) => s.tile), b = setup(task, { bank: {}, pack: t.gear, at: new Tile(2615, 3290) }); W.closed = (to) => spots.some((s) => gap(s, to) <= 3) && !W.banks.some((x) => gap(x, to) <= 3);
    await run(b, () => b.mode === "forced_wait"); assert.match(b.status, /no place for it within reach/); assert.equal(W.got.length, 0); await turns(b, 50); assert.equal(b.forcedTask(), task); assert.equal(W.got.length, 0);
    W.closed = null; clock += 86400000; if (task === "fly_fishing") give(FEATHER, 500); await run(b, () => W.got.length > 3); only(task);
  }
});
test("Skip ends it for the run, at work, on the way and while it waits", async () => {
  for (const [task, t] of Object.entries(TASKS)) for (const when of [() => W.got.length > 2, () => W.bankOpen || banked(t.ids) > 0, () => b.mode === "forced_wait"]) {
    var b = setup(task); if (/forced_wait/.test(when)) W.bank.clear();
    await run(b, when); assert.equal(b.skipKey(), "activity:forced_task");
    b.onLogButton("skip"); await run(b, () => !b.skipRequest); W.doing = null; const got = W.got.length; assert.equal(b.forcedTask(), null); assert.ok(!b.activeJob?.forcedTask); assert.ok(!inMine());
    b.needsReaudit = true; await turns(b, 80); assert.ok(!b.activeJob?.forcedTask); assert.equal(W.got.length, got); assert.equal(b.isSkipLocked(), false);
  }
});
test("Skip at the moment of a new plan counts as well, and normal planning picks its own task afterwards", async () => {
  const b = setup("cut_oaks", { levels: {}, bank: { [AXE]: 1, [PICKAXE]: 1 }, settings: { autoTrain: true, supplyMode: "independent" } }); await run(b, () => W.got.length > 2);
  b.onLogButton("skip"); b.activeJob = null; b.needsReaudit = true; await run(b, () => !b.skipRequest); assert.equal(b.forcedTask(), null);
  await run(b, () => b.activeJob && b.focus); assert.ok(!b.activeJob.forcedTask); assert.ok(b.activeJob);
});
test("Pause keeps it, however long", async () => {
  for (const [task, t] of Object.entries(TASKS)) {
    const b = setup(task); await run(b, () => W.got.length > 2); const job = b.activeJob;
    b.onLogButton("pause"); clock += 3 * 3600000; W.doing = null; b.onLogButton("pause"); await turns(b, 1);
    assert.equal(b.activeJob, job); await run(b, () => banked(t.ids) > 20); only(task); assert.equal(b.forcedTask(), task);
  }
});
test("what normal planning was at is kept, and nothing of the forced task is saved", async () => {
  for (const task of Object.keys(TASKS)) {
    const b = setup(task), focus = { skill: "agility", mode: "agility" }; b.focus = { ...focus }; await run(b, () => W.got.length > 30);
    b.suspendTaskForQuartermaster("test"); b.saveState(true); assert.deepEqual(b.focus, focus); assert.ok(![...stored.values()].some((v) => v.includes("forced")));
    const again = start("normal", { keep: true }); assert.deepEqual(again.focus, focus); assert.equal(again.suspendedTask.skill, "agility"); await turns(again, 40); assert.ok(!again.activeJob?.forcedTask); assert.equal(W.got.length, 0);
  }
});
test("essence: on past the ten trips of a normal job, from either side of the mountain", async () => {
  for (const [at, npc] of [[[2725, 3491], "Wizard Cromperty"], [[3253, 3420], "Aubury"]]) {
    const b = setup("mine_essence", { at: new Tile(...at) }); b.focus = { skill: "agility", mode: "agility" }; await run(b, () => banked([ESSENCE]) >= 27 * 23, 20000);
    only("mine_essence"); assert.ok(W.clicks.filter((c) => c.startsWith("Teleport")).every((c) => c === `Teleport ${npc}`)); assert.equal(b.focus.skill, "agility"); assert.ok(!b.logs.some((l) => /resetting job/.test(l)));
  }
});
test("essence without the quest or without a teleporter that works: it waits, and its place has the usual rest", async () => {
  let b = setup("mine_essence", { quests: quests(["rune mysteries"]) }); await turns(b, 100); idle(b, /needs the quest Rune Mysteries/);
  b = setup("mine_essence"); const npcs = W.npcs; W.npcs = []; await run(b, () => b.mode === "forced_wait"); assert.match(b.status, /no way to the Rune essence mine/); assert.ok(b.placeTroubles.size > 0); assert.equal(b.focus, null); await turns(b, 60); assert.equal(W.got.length, 0);
  W.npcs = npcs; clock += 3600000; await run(b, () => W.got.length > 3); only("mine_essence");
});
test("essence: in the mine without a job for it, the bot comes out through the portal first", async () => {
  const b = setup("mine_essence"); await run(b, () => W.got.length > 2); b.holdForcedTask("test"); await turns(b, 3); assert.ok(!inMine());
  await run(b, () => inMine()); b.set.forceTask = "normal"; await turns(b, 3); assert.ok(!inMine()); assert.ok(!b.activeJob?.forcedTask);
});
test("another choice in the middle of a run is taken up", async () => {
  const b = setup("cut_oaks", { bank: { [AXE]: 1, [POT]: 1 }, levels: {} }); await run(b, () => W.got.length > 2); b.set.forceTask = "cage_fishing"; await run(b, () => W.got.includes(LOBSTER)); assert.equal(b.activeJob.forcedTask, "cage_fishing");
});
test("it keeps failing or walks in circles: a rest of ten minutes, and then the same task again", async () => {
  for (const fail of [(b) => b.giveUpTask(b.skipKey(), "going in circles"), (b) => { for (let i = 0; i < 2; i++) { b.activeJob.troubleNoted = false; b.noteGivenUp("no change for minutes"); } b.waitForNewTask(); }]) {
    const b = setup("cut_oaks"); await run(b, () => W.got.length > 2); await fail(b); W.doing = null; const got = W.got.length, at = clock; assert.equal(b.skipped.size, 0);
    await turns(b, 20); assert.equal(b.mode, "forced_wait"); assert.equal(b.forcedTask(), "cut_oaks"); assert.equal(W.got.length, got); await run(b, () => W.got.length > got); assert.ok(clock - at >= 600000); only("cut_oaks");
  }
});
test("with a Quartermaster: deliveries come first, his orders go to others, and without the choice they come here again", async () => {
  const fleet = (task) => {
    const b = setup("cut_oaks", { settings: { enableBotMesh: true } }); b.set.forceTask = task; b.mesh.peerId = "peer"; const qm = { qmJobs: { peer: { id: ESSENCE, qty: 10 } } };
    return Object.assign(b, { hasAuditedBankOnce: true, onlineQuartermaster: () => qm, isActiveQuartermasterLeader: no, holdForQuartermaster: no, qmBusyReason: () => "", hasFareRequest: no, hasObtainableQuestNeed: no, isNearAnyBank: () => true, meshSurplusOf: () => 0, meshOwnNeed: () => 0, meshClaimSpot() {},
      startOrderStep() { this.mode = "mine_essence"; this.activeJob = { type: "mine_essence", qmJob: true }; return "started"; } });
  };
  for (const task of Object.keys(TASKS)) {
    const b = fleet(task); await b.scheduleNextActivity({}); const job = b.activeJob; assert.equal(job.forcedTask, task); assert.equal(b.isFreeForQmJob(), false); assert.equal(b.isFreeForHunt(), false); assert.equal(b.switchToHunt(), false); assert.equal(b.activeJob, job);
  }
  let b = fleet("normal"); assert.equal(b.tryStartQmJob(), true); b = fleet("cut_oaks"); b.forcedTaskReleased = true; assert.equal(b.tryStartQmJob(), true);
  b = fleet("cut_oaks"); b.holdForQuartermaster = () => { b.qmHold = { at: 1 }; return true; }; await b.scheduleNextActivity({}); assert.ok(!b.activeJob); assert.equal(b.skipKey(), "activity:mesh");
});
