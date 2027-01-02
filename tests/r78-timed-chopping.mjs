// 3-tick woodcutting, turn by turn: the real bot methods on the small server of fixtures/chopping-world.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import { AXE, KNIFE, LOGS, Tile, WILLOW, W, abort, client, held, pass, pump, serverTick, settle, treeRows, world } from "./fixtures/chopping-world.mjs";
const { MaxPlanner } = await import("../src/MaxPlanner.js");
const { SETTINGS } = await import("../src/settings.js");
const { createTickPort, countNewLines } = await import("../src/core/tickManipulation/clientPort.js");
const { gatherClock } = await import("../src/core/tickManipulation/clock.js");

// The bot with its own plan and job. Only the way to the bank is cut short.
function start({ need = 500, settings = {}, job = {}, banked = {}, ...o } = {}) {
  world(o);
  for (const [id, n] of Object.entries(banked)) W.bank.set(Number(id), n);
  globalThis.rs2b0t = client();
  const b = new MaxPlanner(), read = (k, d) => ({ useTickMethods: true, ...settings })[k] ?? SETTINGS[k]?.default ?? d;
  Object.assign(b, { settings: { bool: read, num: read, str: read }, logs: [], log(m) { this.logs.push(m); }, recordError(w, e) { throw e; }, ensureTool: async () => "Rune axe", loop: null,
    hasUrgentQmInterrupt: () => !!W.urgent, isMeshEnabled: () => false, canTravelTo: () => true, walkToNearestBank: async () => true, openBankReady: async () => (W.bankOpen = true), writeMeshBankCache() {}, saveState() {} });
  b.installTickPort();
  const stock = new Map(W.bank); for (const id of W.pack) stock.set(id, (stock.get(id) ?? 0) + 1);
  b.cachedBankOnly = new Map(W.bank);
  b.reports = [{ need: [{ id: WILLOW, qty: need }] }]; b.wantedMap = new Map([[WILLOW, need]]); b.needsReaudit = false;
  b.captureTickPlan(b.reports, stock);
  b.activeJob = { id: WILLOW, qty: need, tickBulk: true, source: { kind: "woodcutting", treeNames: ["Willow"], tile: new Tile(10, 11), label: "Willows", spotKey: "x" }, ...job };
  W.bot = b;
  return b;
}
// Like the client: the next pass starts one tick after the last one ended.
async function run(b, ticks) {
  let busy = false, next = 0, failed = null;
  for (let i = 0; i < ticks; i++) {
    if (!busy && W.tick >= next && b.activeJob && W.state === "running") { busy = true; b.runGatherJob().catch((e) => { failed = e; }).finally(() => { busy = false; next = W.tick + 1; }); await settle(); }
    await pass();
    if (failed) throw failed;
  }
}
const gaps = () => W.batches.slice(1).map((t, i) => t - W.batches[i]);

test("switched off, the bot does what it did before and touches nothing of the client", async () => {
  const b = start({ settings: { useTickMethods: false } });
  assert.equal(b.tickPort, null);
  await run(b, 60);
  assert.equal(W.batches.length, 0); assert.ok(W.clicks.length > 0); assert.equal(W.ears.size, 0); assert.equal(b.tickPlan, null);
});
test("a batch every three ticks, through lucky and unlucky rolls and across turns", async () => {
  const b = start({ chance: 0.1, pack: [AXE, KNIFE, LOGS] });
  await run(b, 120);
  assert.ok(W.batches.length >= 30, `${W.batches.length} batches`);
  const late = gaps().filter((g) => g !== 3).length;
  assert.ok(late <= 1, `gaps ${gaps()}`);
  assert.equal(held(KNIFE), 1); assert.equal(held(LOGS), 1); assert.equal(W.ears.size, 0 + (W.waits.length ? 1 : 0));
});
test("more logs than ordinary chopping on the same server, whatever the lag", async () => {
  for (const lag of [0, 1, 2]) for (const chance of [0.05, 0.25, 0.5]) {
    const got = [];
    for (const on of [false, true]) {
      const b = start({ chance, lag: () => lag, settings: { useTickMethods: on }, need: 1e6 });
      for (let i = 0; i < 20; i++) { await run(b, 100); W.pack = W.pack.slice(0, 3); } // no banking in this one
      got.push(W.got);
    }
    console.log(`# lag ${lag}, chance ${chance}: ${got[0]} logs in 2000 ticks, 3-tick ${got[1]}`);
    assert.ok(got[1] > got[0], `lag ${lag} chance ${chance}: ${got}`);
  }
});
test("a lag that changes now and then costs a beat, not the method", async () => {
  const b = start({ chance: 0.1, lag: (n) => [0, 1, 0, 0, 2, 0][n % 6] });
  await run(b, 200);
  assert.ok(W.batches.length > 45, `${W.batches.length}`); assert.ok(!b.logs.some((l) => /no clear answers/.test(l)));
});
test("nothing is sent from the tick on in which the bot is paused, skipped, called away, attacked or stopped", async () => {
  const causes = {
    pause: () => { W.state = "paused"; }, skip: (b) => { b.skipRequest = { at: 0 }; }, order: () => { W.urgent = true; }, otherJob: (b) => { b.activeJob = { source: {} }; },
    fight: () => { W.fighting = true; }, ent: () => { W.ents = [new Tile(10, 12)]; }, randomEvent: () => { W.hold = "random event"; },
    settled: (b) => { b.wantedMap.clear(); }, stale: (b) => { b.needsReaudit = true; }, stop: null
  };
  for (const [name, cause] of Object.entries(causes)) {
    const b = start({ chance: 0 });
    let result; const turn = b.timedChop(b.activeJob, treeRows()[0]).then((r) => { result = r; }, (e) => { result = e.name; });
    await pass(2); assert.equal(W.batches.length, 1, name);
    if (cause) cause(b); else await abort();
    await pass(9); W.state = "running"; await pass(3); await turn;
    assert.equal(W.batches.length, 1, name); assert.equal(W.ears.size, 0, name); assert.equal(result, cause ? true : "ScriptAborted", name);
  }
});
test("a turn ends after 6 s without a single tick, and a tick that comes later sends nothing", async () => {
  const b = start({ chance: 0 });
  let result; const turn = b.timedChop(b.activeJob, treeRows()[0]).then((r) => { result = r; });
  W.ms += 5900; await pump(); assert.equal(result, undefined);
  W.ms += 200; serverTick(); assert.equal(W.batches.length, 0, "past the time, before the client noticed");
  await pump(); await turn; assert.equal(result, false);
  await pass(3); assert.equal(W.batches.length, 0); assert.equal(W.ears.size, 0);
});
test("a tree that falls ends the turn, and the answer to the old tree starts nothing at the new one", async () => {
  const b = start({ chance: 0, lag: () => 2 });
  const first = b.timedChop(b.activeJob, treeRows()[0]);
  await pass(1); assert.equal(W.batches.length, 1);
  W.trees[0].down = W.tick + 50; await pass(2); assert.equal(await first, true);
  W.here = new Tile(20, 11); const at = W.tick;
  const second = b.timedChop(b.activeJob, treeRows()[0]);
  await pass(9); await second;
  assert.ok(W.batches[1] > at); assert.ok(W.batches[2] - W.batches[1] >= 2, `${W.batches}`);
});
test("no click is lost: with nothing sent the ordinary one follows in the same pass", async () => {
  for (const o of [{ here: new Tile(5, 5) }, { pack: [AXE, KNIFE] }, { pack: [AXE, LOGS] }]) {
    const b = start({ chance: 0, ...o });
    await run(b, 14);
    assert.equal(W.batches.length, 0); assert.ok(W.clicks.length >= 1, JSON.stringify(o));
  }
});
test("no answer three times: ordinary chopping for ten minutes", async () => {
  const b = start({ chance: 0.2, members: false });
  await run(b, 60);
  assert.equal(W.batches.length, 3); assert.ok(W.clicks.length > 0); assert.equal(b.logs.filter((l) => /no clear answers/.test(l)).length, 1);
  W.ms += 600000; W.members = true; await run(b, 30); assert.ok(W.batches.length > 6);
});
const REASONS = {
  fight: [() => { W.fighting = true; }, () => { W.fighting = false; }], "a random event": [() => { W.hold = "random event"; }, () => { W.hold = null; }]
};
test("a fight or a random event pauses 3-tick only: the bot chops as without it, and 3-tick comes back", async () => {
  for (const [name, [begin, end]] of Object.entries(REASONS)) for (const after of [0, 1, 2, 3, 7, 11]) {
    const seen = [];
    for (const on of [false, true]) {
      const b = start({ chance: 0, trees: [{ id: 1, x: 10, z: 12 }], settings: { useTickMethods: on } }); if (after) await run(b, after);
      begin(); const batches = W.batches.length, clicks = W.clicks.length; await run(b, 60); assert.equal(W.batches.length, batches, name); seen.push(W.clicks.length - clicks);
      end(); const count = W.batches.length; await run(b, 30); assert.equal(W.batches.length > count, on, name);
    }
    assert.ok(seen[0] >= 4 && Math.abs(seen[1] - seen[0]) <= 1, `${name}, after ${after}: ${seen}`);
  }
});
test("the Quartermaster's call, before the first batch or later: no click of any kind, and chopping comes back afterwards", async () => {
  for (const after of [0, 1, 2, 3, 7, 11]) {
    const b = start({ chance: 0, trees: [{ id: 1, x: 10, z: 12 }] }); if (after) await run(b, after);
    const all = () => W.clicks.length + W.batches.length, had = all();
    W.urgent = true; await run(b, 40); assert.equal(all(), had, `after ${after}`);
    W.urgent = false; const count = W.batches.length; await run(b, 20); assert.ok(W.batches.length > count);
  }
});
test("what comes up during a turn: no late click on the tree that was chosen before it", async () => {
  for (const cause of [() => { W.fighting = true; }, () => { W.hold = "random event"; }, () => { W.ents = [new Tile(10, 12)]; }, () => { W.urgent = true; }]) {
    let b = start({ chance: 0 }), turn = b.doWoodcutting(b.activeJob); await settle(); // without a single tick
    W.ms += 3000; await pump(); cause(); W.ms += 4000; await pump(); await pass(2); await turn; assert.equal(W.clicks.length + W.batches.length, 0);
    b = start({ chance: 0 }); turn = b.doWoodcutting(b.activeJob); await settle(); cause(); await pass(3); await turn; assert.equal(W.clicks.length + W.batches.length, 0);
  }
});
test("Pause, Skip and another job in the first tick of a turn: no click either", async () => {
  for (const cause of [() => { W.state = "paused"; }, (b) => { b.skipRequest = { at: 0 }; }, (b) => { b.activeJob = { source: {} }; }]) {
    const b = start({ chance: 0 }), turn = b.doWoodcutting(b.activeJob); await settle();
    cause(b); await pass(6); assert.equal(W.clicks.length + W.batches.length, 0); W.state = "running"; await pass(8); await turn;
  }
});
// Two trees within reach. The bot changes to the second one right after a batch for the first.
async function swap(answerTo, lag) {
  const b = start({ chance: 0, lag: () => W.slow ?? lag, trees: [{ id: 1, x: 10, z: 12 }, { id: 1, x: 10, z: 9 }] }), [first, second] = treeRows();
  await Promise.all([b.timedChop(b.activeJob, first), pass(12)]);
  while (true) { const before = W.batches.length; if (answerTo !== null) W.slow = answerTo; const t = b.timedChop(b.activeJob, first); while (W.batches.length === before) await pass(); W.ents = [new Tile(10, 13)]; await pass(); await t; break; }
  W.slow = null; W.ents = [];
  return { b, second, at: W.batches.length, sent: W.batches.at(-1) };
}
test("a batch for the old tree that is still out is settled before the new tree, and teaches nothing", async () => {
  for (const lag of [0, 1, 2]) for (const reply of [null, 4, 6, 1e6]) { // in time, late, later, never
    const { b, second, at, sent } = await swap(reply, lag), what = `lag ${lag}, reply ${reply}`;
    assert.equal(b.timedRun.clock.usualLag(), lag, what);
    const t = b.timedChop(b.activeJob, second); await pass(12); await t;
    const now = W.batches.slice(at);
    assert.ok(now[0] - sent >= 3 && now[0] - sent <= 5, `${what}: ${sent} then ${now}`); // not on top of the old one, and no long wait
    assert.ok(now.length >= 2 && now.slice(1).every((x, i) => x - now[i] >= 3), `${what}: ${now}`);
    assert.equal(b.timedRun.clock.usualLag(), lag, what);
    const c = W.batches.length; W.trees[0].down = 1e9; await run(b, 60); const late = W.batches.slice(c);
    assert.ok(late.slice(1).every((x, i) => x - late[i] === 3 || (i < 3 && x - late[i] <= 5 && x - late[i] > 3)), `${what}: ${late}`); assert.ok(!b.logs.some((l) => /no clear/.test(l)));
  }
});
test("a server that goes silent at the change of trees is noticed", async () => {
  for (const reply of [null, 4, 1e6]) {
    const { b, at } = await swap(reply, 1); W.slow = 1e6; W.trees[0].down = 1e9;
    await run(b, 80);
    assert.ok(W.batches.length - at <= 4, `${W.batches.length - at}`); assert.ok(W.clicks.length > 0); assert.equal(b.logs.filter((l) => /no clear/.test(l)).length, 1);
  }
});
test("a chat box that can't tell: five batches, then ordinary chopping, and back later", async () => {
  const b = start({ chance: 0, lag: () => 1e6 }), same = () => { W.chat = Array.from({ length: 100 }, () => ({ type: 0, username: "", text: "You swing your axe at the tree." })); };
  same(); await run(b, 300);
  assert.equal(W.batches.length, 5); assert.ok(W.clicks.length > 10);
  W.chat = []; W.lag = () => 0; W.ms += 600000; await run(b, 60); assert.ok(W.batches.length > 20);
});
// What the bot reports about the tree after each turn, and what the turns themselves said.
function watch(b) {
  const seen = { notes: [], turns: [] }, note = b.noteGatherNode, turn = b.timedChop;
  b.noteGatherNode = function (job, node, worked) { seen.notes.push(W.clicks.length ? "click" : "turn"); return note.call(this, job, node, worked); };
  b.timedChop = async function (...a) { const done = await turn.apply(this, a); seen.turns.push(done); return done; };
  return seen;
}
test("the client refuses the first batch: not counted as work, the ordinary click follows at once, and the next batch works", async () => {
  let b = start({ chance: 0.1, refuse: (n) => n === 0 }); const seen = watch(b);
  await run(b, 3);
  assert.equal(W.batches.length, 0); assert.deepEqual(seen.turns, [false]); assert.deepEqual(seen.notes, ["click"]);
  assert.equal(W.clicks.length, 1); assert.ok(W.clicks[0] - W.calls[0] <= 1, "no waiting for an answer that can't come");
  b = start({ chance: 0.1, refuse: (n) => n === 0 }); await run(b, 110);
  assert.equal(W.clicks.length, 1); assert.ok(W.batches.length > 25, `${W.batches.length}`); assert.ok(gaps().every((g) => g === 3), `${gaps()}`);
  assert.equal(b.isTickResting(), false); assert.ok(!b.logs.some((l) => /as usual/.test(l)));
});
test("a batch goes out and the next is refused: the turn counts, without a click on top", async () => {
  let b = start({ chance: 0, refuse: (n) => n === 1 }); const seen = watch(b);
  await run(b, 5);
  assert.equal(W.batches.length, 1); assert.deepEqual(seen.turns, [true]); assert.deepEqual(seen.notes, ["turn"]);
  b = start({ chance: 0, refuse: (n) => n === 1 }); await run(b, 60);
  assert.equal(W.clicks.length, 0); assert.ok(W.batches.length > 15); assert.ok(W.calls[2] - W.calls[1] <= 3, `${W.calls.slice(0, 4)}`);
});
test("refused three times in a row: ordinary chopping for ten minutes, the log says why, and 3-tick comes back", async () => {
  const b = start({ chance: 0.1, refuse: () => true });
  await run(b, 200);
  assert.equal(W.calls.length, 3); assert.equal(W.batches.length, 0); assert.ok(W.clicks.length > 5); assert.equal(b.isTickResting(), true);
  assert.deepEqual(b.logs.filter((l) => /as usual/.test(l)), ["3-tick woodcutting: the client refused it several times - chopping as usual for 10 min"]);
  W.refuse = null; W.pack = W.pack.slice(0, 3); await run(b, 1100); W.pack = W.pack.slice(0, 3); await run(b, 60);
  assert.ok(W.batches.length > 5, `${W.batches.length}`);
});
test("refusals with accepted batches in between never add up to a rest", async () => {
  const b = start({ chance: 0, refuse: (n) => n % 3 !== 0 });
  await run(b, 300);
  assert.ok(W.calls.length > 20); assert.ok(W.batches.length > 5); assert.equal(b.isTickResting(), false);
});
test("Pause, Skip or another job together with a refusal: no click", async () => {
  for (const cause of [(b) => { W.state = "paused"; b.onPause(); }, (b) => { b.skipRequest = { key: "x" }; }, (b) => { b.activeJob = null; }]) {
    const b = start({ chance: 0 }); W.refuse = () => { cause(b); return true; };
    await run(b, 30);
    assert.equal(W.calls.length, 1); assert.equal(W.batches.length, 0); assert.equal(W.clicks.length, 0);
  }
});
test("an error while sending is no refusal: the batch may be out, so no click and no work counted in that pass", async () => {
  const b = start({ chance: 0, refuse: () => { throw new Error("half sent"); } }), seen = watch(b), errors = [];
  b.recordError = (where) => errors.push(where);
  await run(b, 2);
  assert.deepEqual(errors, ["timedChop"]); assert.deepEqual(seen.turns, [true]); assert.deepEqual(seen.notes, []); assert.equal(W.clicks.length, 0);
  assert.ok(b.logs.some((l) => /ran into an error - chopping as usual/.test(l)));
  await run(b, 30); assert.ok(W.clicks.length > 0); assert.equal(W.calls.length, 1);
});
test("a refused batch leaves the clock as it was before", () => {
  const c = gatherClock(), step = (tick, answered = false) => c.step({ tick, ms: tick * 600, answered });
  assert.ok(step(1).send); c.submitted(true); assert.equal(step(2, true), null); assert.equal(step(3), null);
  assert.ok(step(4).send); c.submitted(false); assert.ok(step(5).send, "due at once, nothing is awaited"); c.submitted(true);
  assert.equal(step(6, true), null); assert.ok(step(8).send); assert.equal(c.usualLag(), 0); assert.equal(c.failed(), false);
});
test("an answer in between wipes the slate clean", () => {
  for (const [bad, most] of [[false, 3], [null, 5]]) {
    const clock = gatherClock(); let tick = 1;
    const batch = (answered) => { while (!clock.step({ tick, ms: tick * 600, answered: false })?.send) tick++; tick += answered === false ? 6 : 1; clock.step({ tick, ms: tick * 600, answered }); tick++; };
    for (let round = 0; round < 3; round++) { for (let i = 1; i < most; i++) batch(bad); assert.equal(clock.failed(), false); batch(true); }
    for (let i = 0; i < most; i++) batch(bad);
    assert.equal(clock.failed(), true, `${bad}`);
  }
});
const nodeAt = (x, z) => `node:${WILLOW}:${x},${z},0`;
const peerAt = (o) => ({ isMeshEnabled: () => true, meshPeersAtSpot: () => [{ peerId: "b", at: Date.now(), ...o }], maybeYieldGatherSpotToPeer: () => false });
test("trees are shared out as before: not the one another bot has claimed, and its own claim is renewed every turn", async () => {
  const b = start({ chance: 0, trees: [{ id: 1, x: 10, z: 12 }, { id: 1, x: 10, z: 9 }] }); b.mesh.peerId = "a"; let picked = 0;
  Object.assign(b, peerAt({ nodeKey: nodeAt(10, 12) })); const real = b.timedChop; b.timedChop = function (job, tree) { picked++; assert.deepEqual([tree.tile().x, tree.tile().z], [10, 9]); return real.call(this, job, tree); };
  await run(b, 60); assert.ok(picked > 5); assert.ok(W.batches.length > 15); assert.equal(W.clicks.length, 0);
  assert.equal(b.mesh.lastNodeKey, nodeAt(10, 9)); assert.ok(Date.now() - b.mesh.nodeClaimedAt <= 5000); assert.equal(b.activeJob.nodeBegun, nodeAt(10, 9));
});
test("a tree it cannot get to: no batch, three tries with the ordinary click, and then another tree", async () => {
  const api = globalThis.__rs2b0t, reach = api.Reachability.canReach; api.Reachability.canReach = (t) => t.z !== 12;
  try {
    const b = start({ chance: 0, trees: [{ id: 1, x: 10, z: 12 }, { id: 1, x: 10, z: 9 }] }); W.noReach = [[10, 12]];
    for (let i = 0; i < 400 && !b.activeJob.nodeSkips; i++) await run(b, 1);
    assert.ok(b.activeJob.nodeSkips[nodeAt(10, 12)] > Date.now()); assert.equal(W.batches.length, 0); assert.ok(b.logs.some((l) => /cannot get to the/.test(l)));
    await run(b, 40); assert.ok(W.batches.length > 5); assert.equal(b.activeJob.nodeBegun, nodeAt(10, 9));
  } finally { api.Reachability.canReach = reach; }
});
test("a turn that was called off before its first batch does not count as work at the tree", async () => {
  const b = start({ chance: 0 }); b.activeJob.nodeFails = { key: nodeAt(10, 12), n: 2 }; const turn = b.doWoodcutting(b.activeJob); await settle(); W.urgent = true; await pass(3); await turn;
  assert.equal(W.batches.length + W.clicks.length, 0); assert.equal(b.activeJob.nodeFails.n, 2); assert.equal(b.activeJob.nodeBegun, undefined);
});
test("the claim on the tree is given back while it drops and while it banks", async () => {
  for (const drop of [true, false]) {
    const b = start({ chance: 1, job: { training: true }, settings: { dropItemsForXp: drop } }); b.wantedMap.clear(); await run(b, 12); assert.ok(b.mesh.lastNodeKey);
    const seen = []; W.onDrop = () => seen.push(b.mesh.lastNodeKey); const bank = b.walkToNearestBank; b.walkToNearestBank = async (...a) => { seen.push(b.mesh.lastNodeKey); return bank(...a); };
    await run(b, 90); assert.ok(seen.length > 0); assert.ok(seen.every((k) => k === null)); assert.equal(W.ground.length > 0, drop); for (let i = 0; i < 20 && !b.mesh.lastNodeKey; i++) await run(b, 1); assert.ok(b.mesh.lastNodeKey);
  }
});
test("bad luck is not a missing answer", async () => {
  const b = start({ chance: 0 }); await run(b, 200);
  assert.ok(W.batches.length > 60); assert.ok(!b.logs.some((l) => /no clear/.test(l))); assert.equal(W.clicks.length, 0);
});
test("one switch for all of it: off by default, and only a clear yes counts", async () => {
  assert.equal(SETTINGS.useTickMethods.default, false); assert.deepEqual(Object.keys(SETTINGS).filter((k) => SETTINGS[k].group === "Training Methods"), ["useTickMethods", "dropItemsForXp"]); assert.deepEqual(SETTINGS.dropItemsForXp.showIf, { key: "useTickMethods", anyOf: ["true"] });
  for (const value of [undefined, null, "true", "false", 1, false, true]) {
    const b = start({ chance: 0, settings: { useTickMethods: value } }), allowed = value === true;
    assert.equal(!!b.tickPort, allowed, `${value}`); await run(b, 30); assert.equal(W.batches.length > 0, allowed, `${value}`); assert.equal(W.clicks.length > 0, !allowed, `${value}`);
  }
  const b = start({ chance: 0 }); await run(b, 10); const count = W.batches.length, read = b.settings.bool; // were it changed in the middle of a run
  b.settings.bool = (k, d) => (k === "useTickMethods" ? false : read(k, d)); await run(b, 30); assert.equal(W.batches.length, count); assert.ok(W.clicks.length > 0);
});
test("should the server cut the one log up after all, chopping goes on the ordinary way", async () => {
  const b = start({ chance: 0.2, split: true });
  await run(b, 60);
  assert.equal(held(LOGS), 0); assert.ok(W.clicks.length > 0);
});
test("at the bank the knife and one plain log stay, the rest goes in, and the count is right", async () => {
  const b = start({ need: 100, pack: [AXE, KNIFE, LOGS, ...Array(25).fill(WILLOW)], banked: { [LOGS]: 5 } });
  W.pack.fill(WILLOW, 3); // the 25 were in the pack when the plan was made
  assert.equal(b.tickDeficit(WILLOW), 100);
  await run(b, 8);
  assert.equal(held(KNIFE), 1); assert.equal(held(LOGS), 1); assert.equal(W.bank.get(WILLOW), 25); assert.equal(W.bank.get(LOGS), 5);
  assert.ok(b.tickDeficit(WILLOW) >= 99 - held(WILLOW));
});
test("the kit comes from the bank on the first trip, unless it is spoken for", async () => {
  const full = [AXE, ...Array(27).fill(WILLOW)], banked = { [KNIFE]: 1, [LOGS]: 9 };
  let b = start({ pack: full, banked, chance: 0 }); await run(b, 8);
  assert.deepEqual([held(KNIFE), held(LOGS), W.bank.get(LOGS)], [1, 1, 8]); assert.ok(W.batches.length > 0);
  for (const change of [(x) => x.questReserved.set(LOGS, 9), (x) => x.fleetStock.set(KNIFE, 1), (x) => x.wantedMap.set(WILLOW, 900), () => W.bank.delete(KNIFE)]) {
    b = start({ pack: full, banked, chance: 0 }); change(b); await run(b, 8);
    assert.deepEqual([held(KNIFE), held(LOGS)], [0, 0]); assert.equal(W.batches.length, 0);
  }
  b = start({ pack: [AXE, KNIFE, ...Array(4).fill(LOGS), ...Array(22).fill(WILLOW)], chance: 0 }); await run(b, 8);
  assert.deepEqual([held(KNIFE), held(LOGS), W.bank.get(LOGS)], [1, 1, 3], "a pile of plain logs is not kept");
  b = start({ need: 40, pack: [AXE, KNIFE, LOGS, ...Array(25).fill(WILLOW)], chance: 0 }); await run(b, 8);
  assert.deepEqual([held(KNIFE), held(LOGS)], [0, 0], "below the limit everything goes in, as before");
});
test("50 missing is enough, 49 is not, and banking changes nothing", () => {
  const b = start({ need: 60 }), job = b.activeJob, add = (n) => { W.pack.push(...Array(n).fill(WILLOW)); W.seen.pack = [...W.pack]; };
  assert.equal(b.wantsTimedChopping(job), true);
  add(10); assert.equal(b.tickDeficit(WILLOW), 50); assert.equal(b.wantsTimedChopping(job), true);
  add(1); assert.equal(b.wantsTimedChopping(job), false);
  W.pack = W.seen.pack = [AXE]; b.cachedBankOnly.set(WILLOW, 11); assert.equal(b.tickDeficit(WILLOW), 49);
  W.bank.set(WILLOW, 3); b.cachedBankOnly = new Map([[WILLOW, 0]]); b.captureTickPlan(b.reports, new Map([[WILLOW, 5]])); assert.equal(b.tickDeficit(WILLOW), 0, "less than was counted");
});
test("only jobs the plan itself asked for", () => {
  const b = start(), job = b.activeJob, yes = () => b.wantsTimedChopping(job);
  assert.equal(yes(), true);
  for (const flag of ["isQuest", "qmJob", "levelUpFor"]) { job[flag] = true; assert.equal(yes(), false, flag); delete job[flag]; }
  for (const m of ["readyQuestNeeds", "fleetStock"]) { b[m] = new Map([[WILLOW, 1]]); assert.equal(yes(), false, m); b[m] = new Map(); }
  b.questWantedIds.add(WILLOW); assert.equal(yes(), false); b.questWantedIds.clear();
  const old = b.reports; b.reports = []; assert.equal(yes(), false, "a new plan"); b.reports = old;
  job.source.kind = "fishing"; assert.equal(yes(), false); job.source.kind = "woodcutting";
  job.tickBulk = false; assert.equal(yes(), false);
  delete job.tickBulk; assert.equal(b.wantsTimedChopping({ ...job, training: true }), true, "for the XP always");
});
test("the planner hands over its own numbers", async () => {
  const b = start({ banked: { [WILLOW]: 40 } });
  b.tickPlan = null; b.questMap = new Map([["x", "complete"]]); b.lastQuestReadAt = Date.now();
  b.routeAfterPlanRefresh = async () => {}; b.getSnapshot = () => ({}); b.readQuestLog = async () => new Map();
  await b.refreshPlanFromLocalState(false);
  assert.equal(b.tickPlan.reports, b.reports); assert.equal(b.tickPlan.stock.get(WILLOW), 40);
  const job = b.pickBestGatherJob();
  assert.ok(job.tickBulk); assert.equal(b.tickDeficit(job.id), job.qty);
});
test("another revision or a client without the parts gets ordinary chopping", () => {
  for (const change of [(c) => { c.protocol.version = 291; }, (c) => { delete c.protocol; }, (c) => { delete c.actions.woodcutBatchRaw; }, (c) => { delete c.host; }, (c) => { delete c.runner; }]) {
    const c = client(); change(c); globalThis.rs2b0t = c; assert.equal(createTickPort(), null);
  }
  globalThis.rs2b0t = undefined; assert.equal(createTickPort(), null);
});
test("new chat lines are counted, and when all 100 are the same it is said so", () => {
  const same = Array(100).fill("a");
  assert.equal(countNewLines(["a"], ["a", "a"]), 1); assert.equal(countNewLines(["a", "a"], ["a", "a"]), 0); assert.equal(countNewLines(same, ["b"]), 1);
  const mixed = [...same.slice(0, 60), "b", ...same.slice(0, 39)];
  assert.equal(countNewLines(mixed, ["a", ...mixed.slice(0, 99)]), 1); assert.equal(countNewLines(mixed, mixed), 0); assert.equal(countNewLines(same, same), null);
  const c = gatherClock(); c.step({ tick: 1, ms: 0, answered: false });
  assert.equal(c.step({ tick: 2, ms: 600, answered: null }), null); assert.equal(c.step({ tick: 3, ms: 1200, answered: null }), null); assert.ok(c.step({ tick: 4, ms: 1800, answered: null }).send); assert.equal(c.usualLag(), 0);
});
