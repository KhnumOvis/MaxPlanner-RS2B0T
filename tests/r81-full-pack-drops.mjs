// With "Drop items for XP" on, a full pack of logs chopped for the XP is dropped down to the Knife and one plain log, however few
// of them came in turns with a 3-tick batch. Normal planning picks the job: real main loop, planner and job on the small server.
import assert from "node:assert/strict";
import test from "node:test";
import { AXE, KNIFE, LOGS, NAMES, Tile, W, WILLOW, YEW, client, held, pass, settle, world } from "./fixtures/chopping-world.mjs";
const { MaxPlanner } = await import("../src/MaxPlanner.js");
const { SETTINGS } = await import("../src/settings.js");
const { haltWalk } = await import("../src/core/abiHelpers.js");
const { QUEST_CATALOG } = await import("../src/data/quests.js");
const { xpForLevel } = await import("../src/planner/engine.js");
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
const TREES = [[2724, 3474], [2728, 3472], [2720, 3471], [2722, 3478], [2727, 3478]].map(([x, z]) => ({ id: 1, x, z }));
const XP = { [LOGS]: 25, [WILLOW]: 67.5, [YEW]: 175 }, MAX = 13034431;
NAMES[590] = "Tinderbox"; NAMES[1512] = "Logs"; NAMES[1351] = "Bronze axe";

// The axe is worn. Plain trees fall with each log, as they do on the server. The first look at the bank is over.
async function start({ settings = {}, pack = [KNIFE, LOGS], ...o } = {}) {
  world({ moves: true, product: LOGS, chance: 0.6, fell: 1, pack: [KNIFE, LOGS], here: new Tile(2724, 3477), bankAt: new Tile(2725, 3492), trees: TREES.map((t) => ({ ...t })),
    quests: QUEST_CATALOG.map((q) => ({ name: q.name, status: "complete" })), xp: (s) => (s === "woodcutting" ? xpForLevel(o.wood ?? 1) + W.got * XP[W.product] : s === "agility" && o.other ? 3e6 : MAX), ...o });
  W.bank = new Map([[KNIFE, 1], [LOGS, 40]]);
  globalThis.rs2b0t = client();
  const b = new MaxPlanner(), set = { useTickMethods: true, dropItemsForXp: true, questMode: "off", autoSolveClues: false, autoUtilities: false, useTeleports: false, enableBotMesh: false, ...settings };
  const read = (k, d) => set[k] ?? SETTINGS[k]?.default ?? d;
  Object.assign(b, { set, settings: { bool: read, num: read, str: read }, logs: [], banking: [], log(m) { this.logs.push(m); }, recordError(w, e) { throw e; }, loop: b.loop.bind(b), ensureTool: async () => "Rune axe" });
  b.initActivityRegistry(); b.installTickPort(); b.loadState();
  while (!b.activeJob && W.tick < 400) await run(b, 1);
  while (b.turn) await step();
  W.bankOpen = false; W.pack = [...pack]; W.seen.pack = [...pack]; b.ownCatch = null; W.ground = []; W.got = 0; W.batches = []; W.clicks = [];
  W.wire = []; W.target = null; for (const t of W.trees) t.down = 0;
  b.atBank = JSON.stringify([...W.bank]);
  for (const name of ["walkToNearestBank", "openBankReady", "goToOpenBank"]) { const real = b[name]; b[name] = function (...a) { this.banking.push(name); return real.apply(this, a); }; }
  return b;
}
const step = async () => { await pass(); haltWalk(); };
async function run(b, ticks, each) {
  for (let i = 0; i < ticks; i++) {
    if (!b.turn && W.state === "running") { b.turn = true; b.loop().catch((e) => { b.failed = e; }).finally(() => { b.turn = false; }); await settle(); }
    each?.(i); await step();
    if (b.failed) throw b.failed;
  }
}
async function until(b, cond, each) { const end = W.tick + 1500; while (!cond()) { assert.ok(W.tick < end, `${b.status} ${W.pack.length}`); await run(b, 1, each); } }
const noBank = (b, what) => { assert.deepEqual(b.banking, [], what); assert.equal(JSON.stringify([...W.bank]), b.atBank, what); assert.equal(b.jobTripsDone, 0, what); assert.ok(!b.logs.some((l) => /banking/.test(l)), what); };
const told = (b) => b.logs.filter((l) => /^Drop items for XP/.test(l));
const sorted = (a) => [...a].sort((x, y) => x - y);
// The next full pack, and the dropping after it.
async function cycle(b, left = [KNIFE, LOGS], what = "") {
  await until(b, () => W.pack.length === 28); const before = W.ground.length;
  await until(b, () => b.ownCatch && !b.ownCatch.dropping && W.pack.length < 28);
  assert.deepEqual(sorted(W.pack), sorted(left), what); return W.ground.length - before;
}

test("Knife and 27 logs, 26 are dropped and it chops on, cycle after cycle and with any delay", async () => {
  for (const [name, lag] of [["none", () => 0], ["one", () => 1], ["two", () => 2], ["mixed", (n) => n % 3]]) {
    const b = await start({ lag });
    for (let i = 1; i <= 2; i++) { assert.equal(await cycle(b), 26, name); const got = W.got; await until(b, () => W.got > got); }
    noBank(b, name); assert.ok(W.ground.every((id) => id === LOGS)); assert.equal(held(KNIFE), 1);
    assert.equal(b.activeJob.id, LOGS); assert.equal(b.activeJob.training, true); assert.ok(W.batches.length > 10);
  }
});
test("any number of logs from ordinary clicks: 0, 3, 9, 10 or all 26 of 3-tick", async () => {
  for (const timed of [0, 3, 9, 10, 26]) {
    const b = await start({ fell: 0, chance: 1 });
    const fight = () => { W.fighting = W.got >= timed && W.pack.length < 28; }; await until(b, () => W.pack.length === 28, fight); W.fighting = false;
    if (timed < 26) assert.ok(W.clicks.length > 0); assert.equal(await cycle(b), 26, `${timed}`); await run(b, 30); noBank(b, `${timed}`);
  }
});
test("Pause and Resume, with logs that come in meanwhile, and a new plan for the same work", async () => {
  const b = await start({ fell: 0, chance: 1 });
  await until(b, () => W.pack.length >= 8); while (b.turn) await step();
  const before = held(LOGS); W.state = "paused"; W.target = { tree: W.trees[0], op: 3 }; W.here = new Tile(2724, 3473); for (let i = 0; i < 14; i++) await step(); W.state = "running";
  assert.ok(held(LOGS) >= before + 2, "chopped on while paused"); b.needsReaudit = true; const job = b.activeJob; await run(b, 8); assert.notEqual(b.activeJob, job);
  assert.equal(await cycle(b), 26); W.onDrop = () => { if (W.ground.length === 30) W.state = "paused"; };
  await until(b, () => W.ground.length === 30); for (let i = 0; i < 20; i++) await step(); assert.equal(W.ground.length, 30); W.onDrop = null; W.state = "running";
  await until(b, () => !b.ownCatch.dropping); assert.deepEqual(sorted(W.pack), [KNIFE, LOGS]); noBank(b);
});
test("a log that comes between two turns counts when there is XP for it, and one without does not", async () => {
  for (const chopped of [true, false]) {
    const b = await start({ fell: 0, chance: 0.5 }); await until(b, () => W.pack.length === 6); while (b.turn) await step();
    W.pack.push(LOGS, LOGS); W.seen.pack = [...W.pack]; if (chopped) W.got += 2;
    await until(b, () => W.pack.length === 28); await until(b, () => !b.ownCatch.dropping && W.pack.length < 28); assert.equal(held(LOGS), chopped ? 1 : 3); noBank(b);
  }
});
test("another tree: its logs go, and the plain log stays", async () => {
  const b = await start({ wood: 61, product: YEW, fell: 0, trees: [{ id: 9, x: 2708, z: 3462 }], here: new Tile(2710, 3466) });
  for (let i = 0; i < 2; i++) { assert.equal(await cycle(b), 26); await run(b, 20); } noBank(b); assert.ok(W.ground.every((id) => id === YEW));
});
test("only the catch goes: a spare axe, other items, noted logs and logs that were there before stay", async () => {
  const other = [KNIFE, LOGS, AXE, 1351, 590, WILLOW, 1512, 1512];
  let b = await start({ pack: other }); assert.equal(await cycle(b, other), 20); noBank(b);
  b = await start({ pack: [KNIFE, LOGS, LOGS, LOGS, LOGS] }); assert.equal(await cycle(b, [KNIFE, LOGS, LOGS, LOGS, LOGS]), 23); noBank(b);
  b = await start({ pack: [KNIFE, ...Array(21).fill(LOGS)] }); await until(b, () => b.jobTripsDone > 0); assert.equal(W.ground.length, 0); assert.deepEqual(told(b), []);
  b.banking.length = 0; b.logs.length = 0; assert.equal(await cycle(b), 26, "after that trip it drops all"); assert.deepEqual(b.banking, []);
});
test("a request after a few drops, and either switch off: the rest is banked", async () => {
  for (const after of [1, 4, 7, 25]) {
    const b = await start(); W.onDrop = () => { if (W.ground.length === after) b.questReserved.set(LOGS, 1); };
    await until(b, () => W.ground.length === after); await until(b, () => b.jobTripsDone > 0); assert.equal(W.ground.length, after); assert.deepEqual(told(b), []);
  }
  for (const settings of [{ dropItemsForXp: false }, { useTickMethods: false }]) {
    const b = await start({ settings }); await until(b, () => b.jobTripsDone > 0); assert.equal(W.ground.length, 0);
  }
});
test("a fight, an event or an order while it drops: it stops at the next item, and ends the dropping afterwards", async () => {
  for (const [name, begin, end] of [["fight", () => { W.fighting = true; }, () => { W.fighting = false; }], ["event", () => { W.hold = "random event"; }, () => { W.hold = null; }], ["pause", () => { W.state = "paused"; }, () => { W.state = "running"; }]]) {
    const b = await start(); W.onDrop = () => { if (W.ground.length === 12) begin(); }; await until(b, () => W.ground.length === 12); await run(b, 8); assert.equal(W.ground.length, 12, name);
    W.onDrop = null; end(); await until(b, () => !b.ownCatch.dropping); assert.deepEqual(sorted(W.pack), [KNIFE, LOGS], name); noBank(b, name);
  }
});
test("Skip and the rest after unclear answers end it", async () => {
  for (const [name, cause] of [["skip", (b) => { b.requestSkip(); }], ["rest", (b) => { b.timedRun.restUntil = Date.now() + 600000; }]]) {
    const b = await start({ other: true }); W.onDrop = () => { if (W.ground.length === 7) cause(b); }; await until(b, () => W.ground.length === 7); await run(b, 40); assert.equal(W.ground.length, 7, name);
  }
});
test("drops that are refused: a few tries, said in the log, and no endless loop", async () => {
  let b = await start({ sticky: true }); await until(b, () => b.jobTripsDone > 0); assert.equal(W.ground.length, 0);
  assert.equal(told(b).length, 1); assert.match(told(b)[0], /^Drop items for XP: Logs could not be dropped in 3 tries - banking them$/);
  W.sticky = false; b.banking.length = 0; assert.equal(await cycle(b), 26, "with the next pack it tries again"); assert.deepEqual(b.banking, []);
  b = await start(); await until(b, () => W.pack.length === 28); W.sticky = true; await run(b, 6); W.sticky = false; assert.equal(await cycle(b), 26, "one refusal"); noBank(b); assert.deepEqual(told(b), []);
  b = await start(); W.onDrop = () => { if (W.ground.length === 8) W.sticky = true; }; await until(b, () => told(b).length > 0); assert.equal(W.ground.length, 8); assert.match(told(b)[0], /in 3 tries - chopping on until the pack is full$/);
  W.onDrop = null; W.sticky = false; assert.equal(await cycle(b), 26); noBank({ ...b, logs: [] });
});
test("whatever Woodcutting level: normal planning trains on the best logs with 3-tick, and nothing else changes with both switches off", async () => {
  for (const [wood, id, trees, x, z] of [[1, LOGS, 1, 2724, 3474], [31, WILLOW, 2, 2711, 3500], [61, YEW, 9, 2708, 3462]]) for (const settings of [{}, { useTickMethods: false }, { useTickMethods: false, dropItemsForXp: false }]) {
    const b = await start({ settings, wood, product: id, fell: 0, trees: [{ id: trees, x, z }] }); await run(b, 60); assert.equal(b.activeJob.id, id); assert.ok(W.got > 0);
    const on = settings.useTickMethods !== false; assert.equal(W.batches.length > 5, on); assert.ok(on ? W.clicks.length <= 2 : W.clicks.length > 2); assert.equal(!!b.tickPort, on); await run(b, 200); assert.equal(W.ground.length > 0, on);
  }
});
