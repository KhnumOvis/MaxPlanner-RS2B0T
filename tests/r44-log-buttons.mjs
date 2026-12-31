// The buttons of the script log: what a click reaches, what a pause leaves alone, and what a skip gives up.
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const no = () => false, empty = () => [];
let clock = 1.8e12, fighting = false, trading = false, declined = 0, here = new Tile(3180, 3440); Date.now = () => clock;
let portal = false, hp = 1, worn = [], ground = [], pack = [], free = 28, balls = 0;
const query = { name: () => query, where: () => query, within: () => query, nearest: () => (portal ? { ops: ["Use"], interact: async () => { here = new Tile(3300, 3400); return true; } } : null) };
const heard = new Map();
globalThis.addEventListener = (t, f, capture) => { assert.equal(capture, true); heard.set(t, f); };
globalThis.removeEventListener = (t) => heard.delete(t);
globalThis.PointerEvent = class { constructor(type, o) { Object.assign(this, o, { type }); } };
const sent = [];
const game = { box: { left: 100, top: 50, width: 765, height: 503 }, getBoundingClientRect: () => game.box, dispatchEvent: (e) => sent.push(e) };
globalThis.document = { getElementById: (id) => (id === "canvas" ? game : null) };
globalThis.__rs2b0t = {
  apiVersion: 1, Tile, reader: {}, events: { on: () => no }, Trade: { active: () => trading, decline: async () => { declined++; trading = false; } }, ChatDialog: { isOpen: no }, Locs: { query: () => query }, Npcs: { query: () => query }, AXES: [], PICKAXES: [], Shop: { isOpen: no }, Prayer: { available: no, active: no, set: async () => {} },
  GroundItems: { query: () => { let f = () => true; const q = { where: (w) => { f = w; return q; }, within: () => q, nearest: () => ground.find(f) ?? null, results: () => ground.filter(f) }; return q; } },
  Game: { tile: () => here, inCombat: () => fighting, ingame: () => true }, Skills: { xp: () => 0, level: () => 1, hpFraction: () => hp }, Bank: { isOpen: no, items: empty },
  Inventory: { items: () => pack, countById: (id) => (id === 2 ? balls : 0), free: () => free }, Equipment: { items: () => worn, contains: no }, Quests: { points: () => 0 }, Execution: { noteProgress() {}, delayTicks: async () => {}, delayUntil: async (f) => f() }
};
let walk = async () => true; globalThis.__rs2b0t.Traversal = { walkResilient: (d) => walk(d), walkTo: (d) => walk(d) }; globalThis.__rs2b0t.Reachability = { canReach: () => true };
const { haltWalk, setWalkStop, walkNear } = await import("../src/core/abiHelpers.js");
const { schedulerMethods } = await import("../src/core/scheduler.js");
const { LogControls } = await import("../src/ui/logControls.js");
const { getNativeQuest } = await import("../src/quests/registry.js");
const { auditMethods } = await import("../src/planner/audit.js");
const { combatCannonMethods } = await import("../src/activities/combat/combatCannon.js");
const { playerControlMethods, shiftTimes } = await import("../src/core/playerControls.js");
const { paintChatOverlay, paintButtonStrip, paintMinimized } = await import("../src/ui/overlay.js");

// One gesture at a place of the 765 x 503 picture. Returns how many of its events the game got.
const click = (x, y, { button = 0, target = game } = {}) => {
  let reached = 0;
  const { left, top, width, height } = game.box;
  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
    let stopped = false;
    heard.get(type)?.({ type, target, button, clientX: left + x * width / 765, clientY: top + y * height / 503, preventDefault() {}, stopImmediatePropagation() { stopped = true; } });
    if (!stopped) reached++;
  }
  return reached;
};
const LOG = { x: 0, y: 338, w: 516, h: 165 }, SKIP = { id: "skip", x: 88, y: 362, w: 48, h: 17 };
const controls = () => { heard.clear(); game.box = { left: 100, top: 50, width: 765, height: 503 }; const got = []; const c = new LogControls((id) => got.push(id)); c.install(); c.publish([LOG], [SKIP]); return { c, got }; };

test("a press is one command and the game sees nothing of it, at any size", () => {
  const { c, got } = controls();
  assert.equal(click(100, 370), 0); assert.deepEqual(got, ["skip"]);
  clock += 100; assert.equal(click(100, 370), 0); assert.deepEqual(got, ["skip"], "double-click");
  clock += 1000; c.publish([LOG], [SKIP]); game.box = { left: 0, top: 0, width: 382.5, height: 251.5 };
  click(100, 370); assert.equal(got.length, 2);
});
test("the log covers the chat settings, everything beside it belongs to the game", () => {
  const { got } = controls();
  assert.equal(click(60, 480), 0); assert.equal(click(300, 200), 5); assert.equal(click(600, 400), 5); assert.equal(click(100, 370, { target: {} }), 5);
  assert.equal(click(100, 370, { button: 2 }), 0); assert.deepEqual(got, []);
});
test("the bot's own clicks always reach the game", () => {
  const { got } = controls(); click(100, 370); assert.deepEqual(got, ["skip"]);
  let stopped = false;
  for (const type of ["pointerdown", "mousedown", "mouseup"]) heard.get(type)({ type, target: game, isTrusted: false, button: 0, clientX: 200, clientY: 420, preventDefault() {}, stopImmediatePropagation() { stopped = true; } });
  assert.equal(stopped, false); assert.deepEqual(got, ["skip"]);
});
test("nothing is held back once the log is gone", () => {
  const { c, got } = controls();
  c.publish([], []); assert.equal(click(100, 370), 5);
  c.publish([LOG], [SKIP]); c.isShown = () => false; assert.equal(click(100, 370), 5, "the client draws no script any more"); c.isShown = () => true;
  c.publish([LOG], [SKIP]); c.remove(); assert.equal(heard.size, 0); assert.equal(c.ready, false); assert.deepEqual(got, []);
});
test("a late redraw leaves no hole in the log", () => {
  const { got } = controls(); clock += 60000;
  assert.equal(click(60, 480), 0); assert.equal(click(100, 370), 0); assert.deepEqual(got, ["skip"]); assert.equal(click(300, 200), 5);
});
test("no page, no buttons", () => {
  const page = globalThis.document; globalThis.document = undefined;
  const c = new LogControls(() => {}); c.install(); globalThis.document = page;
  assert.equal(c.ready, false);
});

const paper = () => { const t = []; return { t, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, fillRect() {}, measureText: (s) => ({ width: s.length * 6.6 }), fillText: (s, x, y) => t.push([s, x, y]) }; };
const view = { heading: "MaxPlanner v1.2.3", statusLine: "[TRAIN]: x", next: ["a", "b"], xp: ["c"], progress: ["d", "e"], summaryLine: "f", meshHudLine: "g" };
const state = (o = {}) => ({ paused: false, canPause: true, note: "", ...o });
test("the buttons are right under the heading, above the first line", () => {
  const c = paper(), { areas, buttons } = paintChatOverlay(c, view, state());
  assert.deepEqual(areas, [LOG]); assert.deepEqual(buttons.map((b) => b.id), ["pause", "skip", "minimize"]);
  const y = (s) => c.t.find(([x]) => x === s)[2];
  assert.ok(y(view.heading) < y("Pause") && y("Pause") < y(view.statusLine)); assert.equal(y("Pause"), y("Skip"));
  assert.ok(c.t.some(([s]) => s === "Minimize")); assert.ok(!c.t.some(([s]) => /back/i.test(s))); assert.ok(c.t.every(([, , at]) => at < 503));
});
test("one button for pause and resume", () => {
  const labels = (s) => { const c = paper(); const { buttons } = paintChatOverlay(c, view, s); assert.equal(buttons.filter((b) => b.id === "pause").length, 1); return c.t.map(([x]) => x); };
  assert.ok(labels(state()).includes("Pause") && !labels(state()).includes("Resume"));
  assert.ok(labels(state({ paused: true })).includes("Resume") && !labels(state({ paused: true })).includes("Pause"));
});
test("minimized: heading and buttons only, above the game's whole chat window", () => {
  const c = paper(), rects = []; c.fillRect = (...r) => rects.push(r);
  const { areas, buttons } = paintMinimized(c, view.heading, state(), true);
  assert.deepEqual(c.t.map(([s]) => s).filter(Boolean), [view.heading, "Pause", "Skip", "Show log"]); assert.deepEqual(buttons.map((b) => b.id), ["pause", "skip", "minimize"]);
  // The client's chat window with its frame and settings row is 0,338 to 516,503.
  for (const [x, y, w, h] of [...rects, ...areas.map((a) => [a.x, a.y, a.w, a.h])]) assert.ok(y + h <= 338 && y > 280 && x >= 0 && x + w <= 516);
  const title = c.t.find(([s]) => s === view.heading)[2];
  assert.ok(buttons.every((b) => b.y > title && b.y + b.h <= 338));
});
test("with the log at the top the buttons are off the chat and off the game view", () => {
  const c = paper(), { areas, buttons } = paintButtonStrip(c, state());
  assert.deepEqual(areas, []); assert.deepEqual(buttons.map((b) => b.id), ["pause", "skip"]);
  assert.ok(buttons.every((b) => b.y >= 338 && b.y + b.h <= 357));
});

const makeBot = (o = {}) => Object.assign({}, combatCannonMethods, playerControlMethods, {
  logs: [], log(m) { this.logs.push(m); }, activeJob: { type: "train", lastGain: clock - 1000 }, delegate: null, focus: { skill: "fishing", mode: "gather" }, lastActivityId: "train_focus",
  cannonPartsHeld: () => [0, 0, 0, 0], settings: { num: (k, d) => d }, smartCombatEat: async () => false, heldFood: () => null, foodInPack: () => 0, safeWalkNear: async (t) => { here = t; return true; }, skipChoosing: 0, recordError(where, err) { throw err; }, shouldAutoRunQuests: () => true, hasAuditedBankOnce: true, cannonLeft: null, endResupply() {}, wd: { at: clock - 1000, resets: [] }, cannon: {}, mesh: {}, skipped: new Set(), skippedAt: clock, otherTask: null, sealedQuest: null, readyCallouts: [], skipRequest: null, lockedTask: { skill: "fishing" }, suspendedTask: null, saveState() {}, ...o
});
const withRunner = (bot, extra = {}) => { const r = { state: "running", pause() { r.state = "paused"; bot.onPause(); }, resume() { r.state = "running"; bot.onResume(); }, ...extra }; globalThis.rs2b0t = { runner: r }; return r; };
test("a long pause costs the task nothing", () => {
  const bot = makeBot(), job = bot.activeJob, r = withRunner(bot);
  bot.onLogButton("pause"); assert.equal(r.state, "paused"); assert.equal(bot.isPausedByPlayer(), true);
  clock += 3 * 3600000;
  bot.onLogButton("pause"); assert.equal(r.state, "running");
  assert.equal(bot.activeJob, job); assert.equal(clock - job.lastGain, 1000); assert.equal(clock - bot.wd.at, 1000);
  assert.deepEqual(bot.focus, { skill: "fishing", mode: "gather" }); assert.deepEqual(bot.lockedTask, { skill: "fishing" });
});
test("a quest can be paused too, a built-in script keeps its time", () => {
  const data = { waitFrom: clock - 5000, tries: 3 }, bot = makeBot({ activeJob: { type: "native_quest", startedAt: clock - 9000, data } });
  withRunner(bot); bot.togglePause(); clock += 3600000; bot.togglePause();
  assert.equal(clock - bot.activeJob.data.waitFrom, 5000); assert.equal(data.tries, 3);
  const other = makeBot({ activeJob: null, delegate: { startedAt: clock - 60000, bot: {} } });
  withRunner(other); other.togglePause(); clock += 3600000; other.togglePause(); assert.equal(clock - other.delegate.startedAt, 60000);
});
test("only points in time are moved", () => {
  const tile = new Tile(3200, 3200), o = { at: clock - 5, until: clock + 5000, xp: 13034431, big: 2147483647, tile, seen: new Map([["a", clock]]), list: [clock, 7] }; o.self = o;
  shiftTimes(o, clock, 1000);
  assert.deepEqual([o.at, o.until, o.xp, o.big, o.seen.get("a"), o.list], [clock + 995, clock + 6000, 13034431, 2147483647, clock + 1000, [clock + 1000, 7]]); assert.equal(tile.x, 3200);
});
test("the client doesn't log a paused player out", () => {
  const bot = makeBot(); withRunner(bot); heard.clear(); sent.length = 0; bot.installLogControls();
  bot.keepLoggedIn(); assert.equal(sent.length, 0);
  bot.togglePause(); for (let i = 0; i < 300; i++) { clock += 1000; bot.keepLoggedIn(); }
  assert.equal(sent.length, 2); assert.equal(sent[0].type, "pointermove");
  bot.togglePause(); clock += 600000; bot.keepLoggedIn(); assert.equal(sent.length, 2); bot.logControls.remove();
});

const skip = async (bot) => { bot.onLogButton("skip"); return bot.stepSkip(); };
const spy = (bot, ...names) => { const calls = []; for (const n of names) bot[n] = async (...a) => { calls.push([n, ...a]); if (n === "abortMeshTransfer") bot.meshTransfer = null; if (n === "finishQuartermasterSession") bot.qmSession = null; }; return calls; };
test("skip forgets the task at once, in a fight as well", async () => {
  const bot = makeBot(); fighting = true; assert.equal(await skip(bot), true); fighting = false;
  assert.equal(bot.activeJob, null); assert.equal(bot.focus, null); assert.equal(bot.lockedTask, null); assert.equal(bot.needsReaudit, true); assert.equal(bot.skipRequest, null);
  assert.equal(bot.isSkipped("skill:fishing"), true); assert.equal(bot.isSkipped("skill:mining"), false);
});
test("the skipped task may come back after another task, not after an errand or a false start", () => {
  const bot = makeBot(); bot.skipped.add("skill:fishing");
  const at = (focus, id, ms) => { bot.focus = focus && { skill: focus, mode: "gather" }; bot.lastActivityId = id; bot.noteOtherTask(clock); clock += ms; };
  at("mining", "train_focus", 5000); at("cooking", "train_focus", 600000); assert.equal(bot.isSkipped("skill:fishing"), true, "mining never really started");
  at(null, "shop", 600000); at("cooking", "train_focus", 1000); assert.equal(bot.isSkipped("skill:fishing"), true, "an errand");
  at("smithing", "train_focus", 1000); assert.equal(bot.isSkipped("skill:fishing"), false);
});
test("nothing else left: the older skips open first, the last one only when it is the only one", () => {
  const bot = makeBot({ skipped: new Set(["skill:fishing", "skill:mining"]) });
  assert.equal(bot.releaseSkipped(), true); assert.deepEqual([...bot.skipped], ["skill:mining"]);
  assert.equal(bot.releaseSkipped(), true); assert.equal(bot.skipped.size, 0); assert.equal(bot.releaseSkipped(), false);
});
test("only errands for ten minutes: the skipped task is open again", () => {
  const bot = makeBot({ lastActivityId: "gather", skipped: new Set(["quest:x"]) });
  clock += 599000; bot.noteOtherTask(clock); assert.equal(bot.isSkipped("quest:x"), true); clock += 1000; bot.noteOtherTask(clock); assert.equal(bot.isSkipped("quest:x"), false);
});
test("skipping an errand keeps the training that was set aside for it", async () => {
  const bot = makeBot({ activeJob: { type: "shop" }, lastActivityId: "shop", suspendedTask: { skill: "fishing" } });
  await skip(bot); assert.deepEqual(bot.suspendedTask, { skill: "fishing" }); assert.equal(bot.isSkipped("activity:shop"), true);
});
// The way out of one quest, replaced for a test.
const withExit = async (exit, run) => { const def = getNativeQuest("druidicritual"), had = Object.hasOwn(def, "onFinish"), old = def.onFinish; def.onFinish = exit; try { await run({ type: "native_quest", aioId: "druidicritual" }); } finally { if (had) def.onFinish = old; else delete def.onFinish; } };
test("a quest is left by its own way out, with its data, and is not counted as failed", async () => {
  const seen = [];
  await withExit(async (bot, job, done) => { seen.push(bot.activeJob === job, done); }, async (job) => {
    const bot = makeBot({ activeJob: job, lastActivityId: "native_quest", nativeQuestFails: new Map() }); assert.equal(await skip(bot), true);
    assert.deepEqual(seen, [true, false]); assert.equal(bot.activeJob, null); assert.equal(bot.nativeQuestFails.size, 0);
    assert.equal(bot.isSkipped("quest:druidicritual"), true); assert.equal(bot.isSkipped("quest:runemysteries"), false);
  });
});
test("work that begins on the way out of a quest is kept", async () => {
  const next = { type: "mesh_transfer" };
  await withExit(async (bot) => { bot.activeJob = next; bot.mode = "mesh_transfer"; }, async (job) => {
    const bot = makeBot({ activeJob: job }); await skip(bot); assert.equal(bot.activeJob, next); assert.equal(bot.mode, "mesh_transfer");
  });
});
const stuckBot = (o = {}) => { const starts = []; here = new Tile(2495, 9715); return Object.assign(makeBot({
  startedQuests: auditMethods.startedQuests, questStoodIn: auditMethods.questStoodIn, resumeQuestInPlace: auditMethods.resumeQuestInPlace, questsResumed: new Set(), starts,
  liveQuestStatusByAioId: (id) => (id === "upass" ? "in_progress" : "complete"), startNativeQuest(id) { starts.push(id); this.activeJob = { type: "native_quest", aioId: id }; return true; },
  activeJob: null, focus: null, lastActivityId: "waiting", mode: "waiting", sealedQuest: { aioId: "upass", at: clock }, skipped: new Set(["quest:upass"]), ...o })); };
test("a quest that is the only way out goes on after five minutes, not before, by the bank check either", async () => {
  const bot = stuckBot(); clock += 299000;
  assert.equal(await bot.stepSkip(), false); assert.equal(bot.resumeQuestInPlace(), false); assert.deepEqual(bot.starts, []); assert.equal(bot.isSkipped("quest:upass"), true);
  clock += 1000; assert.equal(await bot.stepSkip(), true); assert.deepEqual(bot.starts, ["upass"]); assert.equal(bot.isSkipped("quest:upass"), false); assert.equal(bot.sealedQuest, null);
  const open = stuckBot({ skipped: new Set() }); assert.equal(open.resumeQuestInPlace(), true, "one that was not skipped is resumed as before");
  here = new Tile(3180, 3440);
});
test("going back to a quest leaves a new task alone, and is reported only when it worked", async () => {
  const job = { type: "train" }, busy = stuckBot({ activeJob: job }); clock += 301000;
  assert.equal(await busy.stepSkip(), false); assert.equal(busy.activeJob, job); assert.equal(busy.isSkipped("quest:upass"), true); assert.deepEqual(busy.starts, []);
  busy.activeJob = null; assert.equal(await busy.stepSkip(), true, "once that one has ended");
  const no = stuckBot({ startNativeQuest: () => false }); clock += 301000;
  assert.equal(await no.stepSkip(), false); assert.equal(no.isSkipped("quest:upass"), true); assert.deepEqual(no.logs, []); assert.ok(no.sealedQuest);
  const out = stuckBot(); here = new Tile(3180, 3440); clock += 301000; assert.equal(await out.stepSkip(), false); assert.equal(out.sealedQuest, null); assert.deepEqual(out.starts, []);
});
test("work for the other bots is called off and they are told", async () => {
  for (const [o, want] of [[{ meshTransfer: { txId: "t" } }, "abortMeshTransfer"], [{ qmSession: {} }, "finishQuartermasterSession"], [{ mesh: { pendingBankSync: { syncId: "s", qmPeerId: "q" } } }, "sendMeshPacket"], [{ resupply: {} }, "endResupply"]]) {
    const bot = makeBot(o), calls = spy(bot, "abortMeshTransfer", "finishQuartermasterSession", "endResupply"); bot.sendMeshPacket = (...a) => calls.push(["sendMeshPacket", ...a]);
    assert.equal(await skip(bot), true); assert.ok(calls.some(([n]) => n === want), want); assert.equal(bot.mesh.pendingBankSync ?? null, null);
    assert.ok(bot.isSkipped("activity:mesh") || bot.isSkipped("activity:mesh_quartermaster"));
  }
  const bot = makeBot({ activeJob: { type: "gather", id: 440, qmJob: true }, mesh: { myOrder: { id: 440 } } }); await skip(bot);
  assert.ok(bot.mesh.qmJobNo.get(440) > clock); assert.equal(bot.mesh.myOrder, null); assert.equal(bot.activeJob, null);
});
test("an open trade is declined and that item is not ordered again", async () => {
  const bot = makeBot({ activeDeal: { id: 1511 }, readyCallouts: [{ id: 1511 }, { id: 440 }] }); trading = true; declined = 0; await skip(bot);
  assert.equal(declined, 1); assert.equal(bot.activeDeal, null); assert.equal(bot.isSkipped("trade:1511"), true); assert.deepEqual(bot.readyCallouts, [{ id: 440 }]);
});
const cannonBot = (o = {}) => { here = new Tile(3180, 3440); return makeBot({ activeJob: { type: "cannon", phase: "run" }, lastActivityId: "train_focus", cannon: { placedAt: clock, tile: null, msg: {} }, findCannonLoc: () => null, ...o }); };
const ALL = () => [1, 1, 1, 1];
test("the cannon comes back first, however long it takes, and one press is enough", async () => {
  const bot = cannonBot({ cannonPickup: async () => false }); bot.logControls = { ready: true }; bot.onLogButton("skip"); clock += 1000; await bot.stepSkip(); assert.equal(bot.logButtonState().note, "Getting the cannon back");
  for (let i = 0; i < 20; i++) { clock += 60000; assert.equal(await bot.stepSkip(), true); }
  assert.equal(bot.activeJob?.type, "cannon", "20 minutes later"); assert.equal(bot.logButtonState().note, "Can't pick up the cannon"); assert.equal(bot.logButtonState().skipLocked, true);
  assert.equal(clock - bot.wd.at, 0, "the watchdog must not drop it");
  bot.cannonPartsHeld = ALL; await bot.stepSkip();
  assert.equal(bot.activeJob, null); assert.equal(bot.cannon.placedAt, 0); assert.equal(bot.cannonLeft, null); assert.equal(bot.isSkipped("skill:fishing"), true);
});
test("a cannon the server has taken is not waited for, and does not count as placed", async () => {
  for (const gone of [(b) => combatCannonMethods.hearCannon.call(b, "Your cannon has decayed", clock), () => { clock += 1800000; }]) {
    const bot = cannonBot();
    bot.requestSkip(); await bot.stepSkip(); assert.ok(bot.activeJob); clock += 1000; gone(bot); await bot.stepSkip();
    assert.equal(bot.activeJob, null); assert.equal(bot.cannon.placedAt, 0); assert.equal(bot.cannonLeft, null); assert.equal(bot.logs.filter((l) => /decayed/.test(l)).length, 1);
  }
});
test("a cannon that is not to be found: the player is told, the bot stays with it until it is back or gone", async () => {
  const lost = async () => {
    const bot = cannonBot({ findCannonLoc: () => null, cannon: { placedAt: clock, tile: new Tile(3182, 3440), msg: {} } }); bot.logControls = { ready: true };
    bot.requestSkip(); for (let i = 0; i < 100; i++) { await bot.stepSkip(); clock += 600; }
    assert.ok(bot.activeJob); assert.ok(bot.cannon.placedAt > 0); assert.deepEqual(bot.logButtonState(), { paused: false, canPause: false, skipLocked: true, note: "Can't find the cannon (3182, 3440)" });
    assert.equal(bot.logs.filter((l) => /WARNING/.test(l)).length, 1);
    return bot;
  };
  globalThis.rs2b0t = undefined;
  const back = await lost(); back.cannonPartsHeld = ALL; await back.stepSkip(); assert.equal(back.activeJob, null); assert.equal(back.cannon.placedAt, 0); assert.equal(back.cannonLeft, null);
  const gone = await lost(); clock += 1800000; await gone.stepSkip(); assert.equal(gone.activeJob, null); assert.equal(gone.cannon.placedAt, 0); assert.equal(gone.cannonLeft, null);
});
const cannonLoc = (bot, o = {}) => ({ interact: async (op) => { assert.equal(op, "Pick-up"); if (free < 4) return; free -= 4; bot.cannonPartsHeld = ALL; bot.cannon.msg.pickup = clock; }, ...o });
test("no room for the cannon: just enough food is dropped, for a skip and for the cannon's own job", async () => {
  for (const [start, dropped] of [[2, 3], [0, 5], [4, 1], [5, 0]]) for (const own of [false, true]) {
    let n = 0; free = start; clock += 10; const bot = cannonBot({ heldFood: () => ({ name: "Lobster", interact: async (op) => { assert.equal(op, "Drop"); n++; free++; } }), refitForCannon: async () => assert.fail("no bank trip") });
    clock += 10; bot.findCannonLoc = () => cannonLoc(bot);
    if (own) assert.equal(await bot.cannonPickup(bot.activeJob), true); else await skip(bot);
    assert.equal(n, dropped, `from ${start} free`); assert.equal(bot.cannon.placedAt, 0);
  }
  free = 28;
});
test("food that can't be dropped or eaten: to a bank instead, and on to the cannon", async () => {
  for (const [slots, health] of [[2, 1], [28, 0.2]]) {
    let bites = 0, trips = 0; free = slots; hp = health; const food = { name: "Lobster", interact: async (op) => { if (op === "Eat") bites++; return false; } };
    const bot = cannonBot({ smartCombatEat: combatCannonMethods.smartCombatEat, heldFood: () => food, refitForCannon: async () => { trips++; free = 28; hp = 1; } });
    clock += 10; bot.findCannonLoc = () => cannonLoc(bot); bot.requestSkip(); for (let i = 0; i < 12 && bot.activeJob; i++) await bot.stepSkip();
    assert.deepEqual([bites, trips], [health < 1 ? 3 : 0, 1]); assert.equal(bot.activeJob, null);
  }
  free = 28; hp = 1;
});
test("no way to the bank or to the cannon: the player is told, and it goes on trying", async () => {
  const bot = cannonBot({ bankOnTheWay: () => null, walkToNearestBank: async () => false, safeWalkNear: async () => false, cannon: { placedAt: clock, tile: new Tile(3300, 3440), msg: {}, trip: { needsFood: true } } });
  bot.requestSkip(); for (let i = 0; i < 5; i++) await bot.stepSkip();
  assert.equal(bot.cannonLeft.why, "reach"); assert.equal(bot.cannon.trip.needsFood, false); bot.safeWalkNear = async (t) => { here = t; };
  clock += 10; bot.findCannonLoc = () => cannonLoc(bot); for (let i = 0; i < 3; i++) await bot.stepSkip(); assert.equal(bot.activeJob, null); assert.equal(bot.cannonLeft, null); free = 28;
});
test("a failed pickup keeps the place, and the cannon's own job never ends without the cannon", async () => {
  const bot = cannonBot({ clearLockedTask() {}, isHubTradeEnabled: no, checkJobSkillGoal: () => null, cannon: { placedAt: clock, tile: new Tile(3180, 3440), msg: {} } }); clock += 10;
  const { job } = { job: bot.activeJob }; bot.findCannonLoc = () => ({ interact: async () => {} });
  job.phase = "pickup"; await bot.runCannonJob(); assert.ok(bot.cannon.tile); job.phase = "finish"; await bot.runCannonJob(); assert.equal(job.phase, "return");
  bot.findCannonLoc = () => null; job.phase = "pickup"; await bot.runCannonJob(); assert.equal(job.phase, "return"); bot.endCannonJob(job); assert.equal(bot.activeJob, job);
  bot.findCannonLoc = () => cannonLoc(bot); await bot.runCannonJob(); assert.equal(job.phase, "finish"); bot.findCannonLoc = () => null; await bot.runCannonJob(); assert.equal(bot.activeJob, null); free = 28;
});
test("whatever ended the cannon's job, the bot goes back for it first", () => {
  const bot = cannonBot({ activeJob: null, cannon: { placedAt: clock, tile: new Tile(3113, 9838), msg: {} } });
  assert.equal(bot.stepCannonReturn(), true); assert.equal(bot.mode, "cannon"); assert.equal(bot.activeJob.phase, "return"); assert.equal(bot.activeJob.beforeAudit, true); assert.equal(bot.stepCannonReturn(), false);
  const busy = cannonBot({ activeJob: { type: "train" } }); assert.equal(busy.stepCannonReturn(), false); assert.equal(busy.activeJob.type, "train");
  const none = makeBot({ activeJob: null }); assert.equal(none.stepCannonReturn(), false); assert.equal(none.activeJob, null);
  const gone = cannonBot({ activeJob: null }); clock += 1800000; assert.equal(gone.stepCannonReturn(), false); assert.equal(gone.cannon.placedAt, 0);
});
test("no waiting for a cannon that was not set up yet", async () => {
  const bot = cannonBot({ activeJob: { type: "cannon", phase: "bank" }, cannon: { placedAt: 0, msg: {} }, cannonPickup: async () => assert.fail("nothing to pick up") });
  await skip(bot); assert.equal(bot.activeJob, null); assert.equal(bot.cannonLeft, null);
});
test("own arrows are picked up, nothing else is, and not for ever", async () => {
  worn = [{ id: 884, name: "Iron arrow" }]; let taken = 0;
  ground = [{ id: 526, name: "Bones" }, { id: 884, name: "Iron arrow", interact: async () => { taken++; ground = []; } }];
  const bot = makeBot({ activeJob: { type: "combat" } }); bot.requestSkip(); await bot.stepSkip(); assert.equal(taken, 1); assert.ok(bot.activeJob); await bot.stepSkip(); assert.equal(bot.activeJob, null);
  ground = [{ id: 884, name: "Iron arrow", interact: async () => {} }];
  const far = makeBot({ activeJob: { type: "combat" } }); far.requestSkip(); await far.stepSkip(); assert.ok(far.activeJob); clock += 21000; await far.stepSkip(); assert.equal(far.activeJob, null);
  worn = []; ground = [];
});
test("further presses count only once the new task is there", async () => {
  const bot = makeBot(); bot.logControls = { ready: true }; await skip(bot);
  assert.equal(bot.logButtonState().skipLocked, true); assert.equal(bot.logButtonState().note, "Finding a new task");
  bot.onLogButton("skip"); assert.equal(bot.skipRequest, null); await bot.stepSkip(); assert.equal(bot.isSkipLocked(), true);
  bot.activeJob = { type: "train" }; bot.focus = { skill: "mining", mode: "gather" }; await bot.stepSkip(); assert.equal(bot.logButtonState().skipLocked, false);
  bot.activeJob = null; bot.focus = null; assert.equal(bot.isSkipLocked(), false, "that skip is over");
  bot.activeJob = { type: "train" }; bot.focus = { skill: "mining", mode: "gather" }; await skip(bot); assert.equal(bot.isSkipped("skill:mining"), true);
});
test("the button comes back with a new task or no work at all, never by the clock", async () => {
  const done = makeBot(); await skip(done); done.mode = "done"; assert.equal(done.isSkipLocked(), false);
  const late = makeBot(); await skip(late); clock += 3600000; await late.stepSkip(); late.requestSkip(); assert.equal(late.skipRequest, null, "no time limit"); assert.equal(late.isSkipLocked(), true);
  const bot = makeBot(); withRunner(bot); bot.logControls = { ready: true }; await skip(bot); bot.togglePause(); assert.equal(bot.logButtonState().note, "Paused"); bot.togglePause(); assert.equal(bot.isSkipLocked(), true);
  const early = makeBot(); withRunner(early); early.logControls = { ready: true }; early.togglePause(); early.onLogButton("skip"); early.onLogButton("skip"); assert.equal(early.logButtonState().note, "Skips after Resume");
  clock += 600000; early.togglePause(); await early.stepSkip(); assert.equal(early.activeJob, null);
});
test("out of an altar or the essence mine through the portal, then the task is dropped", async () => {
  const bot = makeBot({ activeJob: { type: "runecraft" } }); here = new Tile(2911, 4832); portal = true;
  bot.onLogButton("skip"); assert.equal(await bot.stepSkip(), true); assert.ok(bot.activeJob); assert.equal(here.z, 3400);
  await bot.stepSkip(); assert.equal(bot.activeJob, null); portal = false; here = new Tile(3180, 3440);
});
test("between two tasks a press just chooses again", async () => {
  const bot = makeBot({ activeJob: null, focus: null, lastActivityId: "waiting", mode: "waiting" });
  assert.equal(await skip(bot), true); assert.equal(bot.skipped.size, 0); assert.equal(bot.needsReaudit, true);
});
test("a skip is meant for the task on screen, not for the next one", async () => {
  const bot = makeBot(); bot.requestSkip(); bot.focus = { skill: "mining", mode: "gather" };
  assert.equal(await bot.stepSkip(), false); assert.ok(bot.activeJob); assert.equal(bot.skipRequest, null);
});
test("the same kind of work, but the next piece of it: left alone", async () => {
  const bot = makeBot(), next = { type: "train" }; bot.requestSkip(); bot.activeJob = next;
  assert.equal(await bot.stepSkip(), false); assert.equal(bot.activeJob, next); assert.equal(bot.skipped.size, 0); assert.equal(bot.skipRequest, null);
  const mesh = makeBot({ meshTransfer: { txId: "one" } }), calls = spy(mesh, "abortMeshTransfer"), two = { txId: "two" }; mesh.requestSkip(); mesh.meshTransfer = two;
  await mesh.stepSkip(); assert.deepEqual(calls, []); assert.equal(mesh.meshTransfer, two);
});
test("a task that ended by itself is not simply started again", async () => {
  const bot = makeBot(); bot.requestSkip(); bot.activeJob = null; bot.lastActivityId = "waiting";
  await bot.stepSkip(); assert.equal(bot.isSkipped("skill:fishing"), true); assert.equal(bot.needsReaudit, true);
});
test("what begins while the windows are being closed is left alone", async () => {
  const bot = makeBot(), T = globalThis.__rs2b0t.Trade, old = T.decline, next = { type: "gather" }; trading = true;
  T.decline = async () => { trading = false; bot.activeJob = next; bot.focus = { skill: "mining", mode: "gather" }; };
  await skip(bot); T.decline = old; assert.equal(bot.activeJob, next); assert.equal(bot.focus.skill, "mining"); assert.equal(bot.isSkipped("skill:fishing"), true);
  const mesh = makeBot({ resupply: { at: 1 } }), calls = spy(mesh, "abortMeshTransfer", "endResupply"), tx = { txId: "new" }; trading = true;
  T.decline = async () => { trading = false; mesh.meshTransfer = tx; }; await skip(mesh); T.decline = old;
  assert.equal(mesh.meshTransfer, tx); assert.deepEqual(calls.map(([n]) => n), ["endResupply"]);
});
test("time spent on errands is not work on the other task, parts of it add up", () => {
  const bot = makeBot(); bot.skipped.add("skill:fishing");
  const at = (focus, id, ms) => { bot.focus = focus && { skill: focus, mode: "gather" }; bot.lastActivityId = id; bot.noteOtherTask(clock); clock += ms; };
  at("mining", "train_focus", 1000); at(null, "shop", 65000); at("cooking", "train_focus", 1000); assert.equal(bot.isSkipped("skill:fishing"), true);
  at("cooking", "train_focus", 35000); at(null, "shop", 65000); at("cooking", "train_focus", 26000); at("mining", "train_focus", 1000); assert.equal(bot.isSkipped("skill:fishing"), false);
});
test("a lock or an order that comes while the windows are being closed is kept, the old one is not", async () => {
  const T = globalThis.__rs2b0t.Trade, old = T.decline, lock = { skill: "fishing", kind: "focus" }, next = { type: "train" };
  const bot = makeBot(); trading = true; T.decline = async () => { trading = false; assert.equal(bot.lockedTask, null); bot.activeJob = next; bot.lockedTask = lock; }; await skip(bot);
  assert.equal(bot.activeJob, next); assert.equal(bot.lockedTask, lock);
  const order = makeBot({ activeJob: { type: "gather", qmJob: true, id: 1 }, mesh: { myOrder: { id: 1 } } }); trading = true;
  T.decline = async () => { trading = false; assert.equal(order.mesh.myOrder, null); order.activeJob = { type: "gather", qmJob: true, id: 2 }; order.mesh.myOrder = { id: 2 }; }; await skip(order); T.decline = old;
  assert.equal(order.mesh.myOrder.id, 2); assert.ok(order.mesh.qmJobNo.has(1));
});
test("a walk ends where the bot is once skip is pressed, and only a task's own walk", async () => {
  here = new Tile(3000, 3300); let stop = false, seen = null; const far = new Tile(3200, 3300);
  walk = async (goal) => { seen = goal; for (let i = 0; i < 9; i++) { here = new Tile(here.x + 2, 3300); if (i === 3) stop = true; haltWalk(); if (goal.x === here.x) return true; } return "end"; };
  setWalkStop(() => stop); await assert.rejects(walkNear(far, 2), { name: "WalkStopped" });
  assert.equal(here.x, 3008); assert.equal(far.x, 3200, "the caller's own tile is left alone"); seen = null;
  await assert.rejects(walkNear(far, 2), { name: "WalkStopped" }); assert.equal(seen, null, "no new walk either");
  setWalkStop(null); assert.equal(await walkNear(far, 2), "end"); haltWalk(); assert.equal(seen.x, 3200);
});
test("the main loop: a stopped walk is no error, everything else still is", async () => {
  const steps = { stepMaintenance: no, watchdogTick: no, stepNavigationSafety: no, stepSkip: no, stepCannonReturn: no, isSkipWaiting: () => true };
  walk = async () => true; const run = (f) => schedulerMethods.runMainStep.call({ ...steps, runTaskSteps: f });
  await run(() => walkNear(new Tile(3300, 3300), 2)); assert.equal(await walkNear(new Tile(3300, 3300), 2), true, "off again after the step");
  await assert.rejects(run(async () => { throw new Error("x"); }), /x/);
  const bot = makeBot(); assert.equal(bot.isSkipWaiting(), false); bot.requestSkip(); assert.equal(bot.isSkipWaiting(), true); bot.skipRequest.at = 1; assert.equal(bot.isSkipWaiting(), false, "the skip's own walks go on");
});
test("a saved cannon: only a believable one is remembered", () => {
  const recall = (saved) => { const bot = cannonBot({ cannon: { placedAt: 0, tile: null, msg: {} } }); bot.recallCannon(saved, clock); return bot.cannon; };
  const tile = { x: 3113, z: 9838, level: 0 }; assert.deepEqual({ ...recall({ placedAt: clock - 60000, tile }).tile }, tile);
  for (const bad of [{}, { placedAt: 0, tile }, { placedAt: clock - 1800000, tile }, { placedAt: clock + 5000, tile }]) assert.equal(recall(bad).placedAt, 0);
  assert.equal(recall({ placedAt: clock - 1 }).tile, null);
});
test("a cannon job that can't pick up makes room, however often it has tried before", async () => {
  for (const [phase, tries] of [["pickup", 0], ["pickup", 7], ["return", 7], ["finish", 7]]) {
    let trips = 0; free = 2; const bot = cannonBot({ activeJob: { type: "cannon", phase, tries, next: "finish" }, clearLockedTask() {}, isHubTradeEnabled: no, checkJobSkillGoal: () => null, refitForCannon: async () => { trips++; free = 28; } });
    clock += 10; bot.findCannonLoc = () => (bot.cannon.placedAt ? cannonLoc(bot) : null);
    for (let i = 0; i < 6 && bot.activeJob; i++) await bot.runCannonJob();
    assert.deepEqual([trips, bot.activeJob, bot.cannon.placedAt], [1, null, 0], `${phase} ${tries}`);
  }
  const bot = cannonBot({ activeJob: { type: "cannon", phase: "build", tries: 7 }, checkJobSkillGoal: () => null }); free = 28; bot.findCannonLoc = () => ({ interact: async () => {} });
  await bot.runCannonJob(); assert.equal(bot.activeJob.phase, "return", "the limit still ends a failed set-up");
});
test("one rule for the room: four slots, five while balls may be in the cannon and none are held", async () => {
  const run = async ({ slots, held = 0, out = false, bank = true }) => {
    free = slots; balls = held; let trips = 0; const bot = cannonBot({ bankOnTheWay: () => null, keepNamesInPack: () => [], walkToNearestBank: async () => { trips++; return bank; }, openBankReady: async () => { free = 20; return true; }, withdrawFood: async () => {}, closeBankAndSync: async () => {} });
    clock += 10; if (out) bot.cannon.msg.out = clock; clock += 10; bot.findCannonLoc = () => cannonLoc(bot);
    bot.requestSkip(); for (let i = 0; i < 12 && bot.activeJob; i++, clock += 600) await bot.stepSkip();
    const got = [trips, !bot.activeJob]; free = 28; balls = 0; return got;
  };
  assert.deepEqual(await run({ slots: 5 }), [0, true]); assert.deepEqual(await run({ slots: 4 }), [1, true]);
  assert.deepEqual(await run({ slots: 4, held: 100 }), [0, true]); assert.deepEqual(await run({ slots: 4, out: true }), [0, true]);
  assert.deepEqual(await run({ slots: 3, held: 100 }), [1, true]); assert.deepEqual(await run({ slots: 4, bank: false }), [5, true], "no way to a bank: the cannon matters more than the balls");
  assert.deepEqual((await run({ slots: 3, bank: false }))[1], false);
});
test("room for spilled cannonballs: the cheapest plain item, never gear, tools, quest items, stacks or cannon parts", () => {
  const thing = (id, name, o = {}) => ({ id, name, count: 1, actions: () => ["Drop"], ...o });
  const pick = (list, worth = 7480) => { pack = list; const got = combatCannonMethods.spareItem.call({ questReserved: new Set([1515]) }, worth)?.name ?? null; pack = []; return got; };
  const never = [thing(6, "Cannon base"), thing(1333, "Rune scimitar", { actions: () => ["Wield", "Drop"] }), thing(882, "Bronze arrow", { count: 50 }), thing(1515, "Yew logs"), thing(1359, "Rune axe"), thing(995, "Coins"), thing(1512, "Logs", { noted: true }), thing(9999, "Strange thing"), thing(1631, "Uncut dragonstone")];
  assert.equal(pick(never), null);
  assert.equal(pick([...never, thing(1513, "Magic logs"), thing(1511, "Logs")]), "Logs");
  assert.equal(pick([thing(1511, "Logs")], 200), null, "worth more than the balls");
});
test("only balls that fell from the own cannon count: new or more on the bot's own tile, and nothing is dropped for others", async () => {
  // before: piles that lie there already, [dx, count]; fall: what the pickup adds; late: ms until it shows
  const run = async ({ before = [], fall = 0, late = 0, out = false }) => {
    free = 4; balls = 0; const log = { dropped: 0, taken: 0 }; clock += 600; const bot = cannonBot(); clock += 600; if (out) bot.cannon.msg.out = clock; bot.cannon.trip = { tight: true };
    const pile = (dx, count) => ({ id: 2, count, tile: () => new Tile(here.x + dx, here.z), interact: async function () { log.taken += this.count; balls += this.count; ground = ground.filter((g) => g !== this); } });
    pack = [{ id: 1511, count: 1, name: "Logs", actions: () => ["Drop"], interact: async () => { log.dropped++; free++; } }];
    ground = before.map(([dx, count]) => pile(dx, count)); clock += 600; let shows = 0; const loc = cannonLoc(bot);
    bot.findCannonLoc = () => ({ interact: async (op) => { await loc.interact(op); shows = clock + late; } });
    bot.requestSkip(); const from = clock; let i = 0;
    for (; i < 40 && bot.activeJob; i++, clock += 600) {
      if (fall && shows && clock >= shows) { const own = ground.find((g) => g.tile().x === here.x); if (own) own.count += fall; else ground.push(pile(0, fall)); shows = 0; }
      await bot.stepSkip();
      if (fall && shows && clock >= shows) { const own = ground.find((g) => g.tile().x === here.x); if (own) own.count += fall; else ground.push(pile(0, fall)); shows = 0; }
    }
    const got = [log.dropped, log.taken, !bot.activeJob]; free = 28; balls = 0; pack = []; ground = []; return { got, ms: clock - from };
  };
  assert.deepEqual((await run({ fall: 17 })).got, [1, 17, true], "the usual case");
  assert.deepEqual((await run({ fall: 17, late: 2400 })).got, [1, 17, true], "shown late");
  assert.deepEqual((await run({ before: [[1, 17]] })).got, [0, 0, true], "a neighbour's pile");
  assert.deepEqual((await run({ before: [[0, 17]] })).got, [0, 0, true], "one on the same tile, unchanged");
  assert.deepEqual((await run({ before: [[0, 5]], fall: 17 })).got, [1, 22, true], "one that has grown");
  assert.deepEqual((await run({ before: [[1, 30]], fall: 17 })).got, [1, 17, true], "only the own one of two");
  const none = await run({}); assert.deepEqual(none.got, [0, 0, true]); assert.ok(none.ms <= 4800, `nothing fell: ${none.ms} ms`);
  const empty = await run({ out: true, before: [[1, 17]] }); assert.deepEqual(empty.got, [0, 0, true]); assert.ok(empty.ms <= 1200, `known to be empty: ${empty.ms} ms`);
});
