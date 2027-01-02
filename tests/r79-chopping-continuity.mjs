// Hours of woodcutting in the running bot: the real main loop, planner, scheduler, walking and banking on the small server of
// fixtures/chopping-world.mjs. Does it go on without getting stuck, whatever comes in between?
import assert from "node:assert/strict";
import test from "node:test";
import { AXE, KNIFE, LOGS, Tile, W, YEW, abort, client, held, pass, settle, treeRows, world } from "./fixtures/chopping-world.mjs";
const { MaxPlanner } = await import("../src/MaxPlanner.js");
const { SETTINGS } = await import("../src/settings.js");
const { SKILLS } = await import("../src/planner/engine.js");
const { QUEST_CATALOG } = await import("../src/data/quests.js");
const { haltWalk } = await import("../src/core/abiHelpers.js");
const MAX = 13034431, HOUR = 6000;
const BANK = new Tile(2725, 3492);
const stored = new Map();
globalThis.localStorage = { getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, String(v)), removeItem: (k) => stored.delete(k), key: (i) => [...stored.keys()][i] ?? null, get length() { return stored.size; } };

function boot(on, set = {}) {
  globalThis.rs2b0t = client();
  const b = new MaxPlanner(), read = (k, d) => ({ useTickMethods: on, questMode: "off", autoSolveClues: false, autoUtilities: false, useTeleports: false, enableBotMesh: false, ...set })[k] ?? SETTINGS[k]?.default ?? d;
  Object.assign(b, { settings: { bool: read, num: read, str: read }, logs: [], errors: [], log(m) { this.logs.push(m); }, recordError(w, e) { this.errors.push(`${w}: ${e.stack}`); }, loop: b.loop.bind(b), ensureTool: async () => "Rune axe" });
  const qm = b.hasUrgentQmInterrupt.bind(b);
  b.hasUrgentQmInterrupt = () => !!W.urgent || qm();
  W.bot = b;
  b.initActivityRegistry(); b.installTickPort(); b.loadState();
  return b;
}
// Everything is trained but firemaking, which is `short` xp short and so needs yew logs.
function career({ on = true, short = 12e6, other = false, set, ...o } = {}) {
  stored.clear();
  const x = 2708, z = 3462;
  world({ moves: true, product: YEW, chance: 0.15, fell: 0.125, pack: [AXE], here: new Tile(2720, 3485), bankAt: BANK, trees: [[x - 3, z], [x + 4, z + 2], [x, z - 5]].map(([a, b]) => ({ id: 9, x: a, z: b })),
    xp: (s) => (s === "firemaking" ? MAX - short : s === "agility" && other ? 3e6 : MAX), quests: QUEST_CATALOG.map((q) => ({ name: q.name, status: "complete" })), ...o });
  W.bank = new Map([[KNIFE, 1], [LOGS, 40], ...(o.bank ?? [])]);
  return boot(on, set);
}
// What must hold at every tick, and how long nothing was gained.
const watch = () => ({ busy: false, next: 0, lastGain: W.tick, got: W.got, still: 0, batches: 0, worst: "" });
async function live(b, ticks, each, m = watch()) {
  for (let i = 0; i < ticks; i++) {
    if (!m.busy && W.tick >= m.next && W.state === "running") { m.busy = true; b.loop().catch((e) => { m.failed = e; }).finally(() => { m.busy = false; m.next = W.tick + 1; }); await settle(); }
    each?.(i);
    if (b !== W.bot) return m;
    const clicks = W.clicks.length, before = W.batches.length, blocked = W.state !== "running" || !W.ingame || W.fighting || W.dialog || W.urgent || W.bankOpen || !!W.hold;
    await pass();
    haltWalk(); // the client paints
    if (m.failed) throw m.failed;
    if (W.urgent) assert.equal(W.clicks.length, clicks, `a click at ${W.tick} while it should not`);
    if (blocked) assert.equal(W.batches.length, before, `a batch at ${W.tick} while it should not`);
    assert.ok(W.batches.at(-1) !== W.batches.at(-2) || W.batches.length < 2, "two batches in one tick");
    if (!W.bankOpen && W.batches.length > before) assert.deepEqual([held(KNIFE), held(LOGS)], [1, 1], "the kit");
    if (W.got > m.got || blocked) { m.got = W.got; m.lastGain = W.tick; }
    if (W.tick - m.lastGain > m.still) { m.still = W.tick - m.lastGain; m.worst = `${b.mode}/${b.status} at ${W.tick}`; }
  }
  assert.deepEqual(b.errors, []);
  return m;
}
const stock = (id) => (W.bank.get(id) ?? 0) + held(id);

// Ordinary points in time, and then some within each step of a trip to the bank.
const on = (re) => (b) => re.test(b.status) && !W.bankOpen;
const PHASES = [() => W.bankOpen, on(/^walking to Seers/), on(/^walking to Yews/), on(/^chopping/)];
async function goTo(moment, b) {
  const m = await live(b, 1500 + moment * 61), phase = PHASES[moment % 4];
  for (let i = 0; i < 4000 && !(phase(b) && b.mode === "gather"); i++) await live(b, 1, null, m);
  await live(b, moment % 4 ? moment % 5 : moment % 3, null, m); // the bank is open for a few ticks only
  return m;
}
test("six hours, undisturbed: trip after trip without a stop, and more logs than without", async () => {
  const got = [], trips = [], still = [];
  for (const on of [false, true]) {
    const b = career({ on });
    const m = await live(b, 6 * HOUR);
    got.push(W.got); trips.push(b.jobTripsDone); still.push(m.still);
    assert.equal(b.mode, "gather", b.status); assert.equal(b.logs.filter((l) => /WATCHDOG:|THRASH|no clear answers/.test(l)).length, 0, b.logs.join("\n"));
    assert.equal(stock(YEW), W.got, "every log is there"); assert.equal(stock(LOGS), 40); assert.equal(stock(KNIFE), 1);
  }
  console.log(`# ${got[0]} logs without, ${got[1]} with (+${Math.round(got[1] / got[0] * 100 - 100)}%), ${trips} trips, longest time without a log ${still} ticks`);
  assert.ok(got[1] > got[0] * 1.1, `${got}`);
});
test("six hours with everything that comes in between", async () => {
  for (const lag of [() => 0, (n) => [0, 1, 0, 0, 2, 1, 0][n % 7]]) {
    const res = [];
    for (const on of [false, true]) {
      const b = career({ on, lag, level: 0.02 });
      const at = (i, every, off, f) => { if (i % every === off) f(); };
      let paused = 0;
      const m = await live(b, 6 * HOUR, (i) => {
        at(i, 701, 300, () => { W.fighting = true; W.target = null; }); at(i, 701, 312, () => { W.fighting = false; }); at(i, 1700, 800, () => { W.fighting = true; W.target = null; }); at(i, 1700, 980, () => { W.fighting = false; });
        at(i, 977, 500, () => { rs2b0t.runner.pause(); paused++; }); at(i, 977, 560, () => { rs2b0t.runner.resume(); });
        at(i, 1499, 900, () => { W.ingame = false; W.target = null; W.goal = null; }); at(i, 1499, 925, () => { W.ingame = true; });
        at(i, 613, 100, () => { W.urgent = true; }); at(i, 613, 110, () => { W.urgent = false; });
        at(i, 1201, 700, () => { W.hold = "random event"; W.target = null; }); at(i, 1201, 720, () => { W.hold = null; });
        at(i, 433, 50, () => { W.ents = treeRows().slice(0, 1).map((t) => t.tile()); }); at(i, 433, 90, () => { W.ents = []; });
        at(i, 2503, 1000, () => { for (const t of W.trees) t.down = W.tick + 60; });
      });
      res.push(W.got);
      assert.ok(paused > 30); assert.equal(b.mode, "gather", b.status); assert.equal(b.logs.filter((l) => /WATCHDOG:|THRASH/.test(l)).length, 0, b.logs.join("\n"));
      assert.equal(stock(YEW), W.got); assert.equal(stock(LOGS), 40); assert.equal(stock(KNIFE), 1);
      assert.ok(W.ears.size <= 1);
      console.log(`# ${on ? "3-tick  " : "ordinary"} ${W.got} logs, ${W.batches.length} batches, longest time without a log ${m.still} ticks (${m.worst})`);
      if (on) { const last = W.batches.at(-1); assert.ok(W.tick - last < 400, "still 3-tick at the end"); }
    }
    assert.ok(res[1] > res[0], `${res}`);
  }
});
test("Skip at any moment: the task ends, nothing more is sent for it, and a new one begins", async () => {
  const seen = new Map(), next = new Map(), add = (map, k) => map.set(k, (map.get(k) ?? 0) + 1);
  for (const other of [true, false]) for (let moment = 0; moment < 40; moment++) {
    const b = career({ level: 0.02, other });
    const m = await goTo(moment, b);
    const job = b.activeJob, doing = W.bankOpen ? "bank open" : b.status.replace(/ ?[(].*| trip.*/, ""); add(seen, doing);
    b.logControls = { ready: true, publish() {} }; b.onLogButton("skip");
    const sent = W.batches.length; let late = 0;
    for (let i = 0; i < 40 && b.activeJob === job; i++) { await live(b, 1, null, m); late = i + 1; }
    assert.notEqual(b.activeJob, job, doing); assert.equal(W.batches.length, sent, doing); assert.ok(late <= 14, `${doing}: ${late} ticks`);
    assert.ok(b.logs.some((l) => /skipped by the player/.test(l)), doing);
    for (let i = 0; i < 60 && !b.activeJob; i++) await live(b, 1, null, m);
    assert.equal(b.skipRequest, null); assert.ok(b.activeJob, b.status);
    add(next, `${other ? "with other work" : "nothing else to do"}: ${b.activeJob.type ?? b.mode}`);
    if (!other) { const at = W.batches.length, got = W.got; await live(b, 600, null, m); assert.ok(W.got > got); assert.ok(W.batches.length > at, "3-tick again"); }
  }
  console.log("# skipped while:", [...seen].map(([k, n]) => `${k} ${n}`).join(", "), "| then:", [...next].map(([k, n]) => `${k} ${n}`).join(", "));
});
test("Pause at any moment: nothing is sent, and after Resume the same job goes on", async () => {
  for (let moment = 0; moment < 60; moment++) {
    const b = career();
    const m = await goTo(moment, b);
    const job = b.activeJob, got = W.got;
    rs2b0t.runner.pause(); const sent = W.batches.length;
    await live(b, 500, null, m); assert.equal(W.batches.length, sent);
    rs2b0t.runner.resume(); await live(b, 300, null, m);
    assert.equal(b.activeJob, job); assert.ok(W.got > got); assert.ok(W.batches.length > sent);
  }
});
test("Stop and start again at any moment: the new run carries on, with the kit", async () => {
  for (let moment = 0; moment < 30; moment++) {
    const b = career(); await goTo(moment, b);
    b.onStop(); await abort(); W.state = "running"; W.bankOpen = false; W.target = null; W.goal = null;
    assert.equal(W.ears.size, 0);
    const c = boot(true), got = W.got, sent = W.batches.length; await live(c, 2500);
    assert.ok(W.got > got); assert.ok(W.batches.length > sent, c.status); assert.equal(stock(LOGS), 40); assert.equal(stock(YEW), W.got);
  }
});
test("when enough is there: the logs are banked and the other task begins, without the kit in the way", async () => {
  for (const on of [false, true]) {
    const b = career({ on, short: 40000, other: true }); // about 190 yew logs
    const m = watch(); let need = 0;
    for (let i = 0; i < 3 * HOUR && b.activeJob?.type !== "agility"; i++) { await live(b, 1, null, m); need ||= b.wantedMap.get(YEW) ?? 0; }
    console.log(`# ${on ? "3-tick  " : "ordinary"} needed ${need}, got ${W.got} in ${W.tick - 100} ticks; then ${b.mode}/${b.activeJob?.type}`);
    assert.equal(need, 190); assert.equal(W.batches.length > 0, on); assert.equal(b.activeJob?.type, "agility");
    assert.equal(W.got, 190); assert.equal(W.bank.get(YEW), 190); assert.deepEqual([held(KNIFE), held(LOGS)], [0, 0]);
  }
});
