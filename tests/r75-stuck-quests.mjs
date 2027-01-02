// A quest that cannot get to a place notices it and is stopped, also when the bot keeps moving; slow progress does not count.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
let me = new Tile(100, 100), clock = 1e9, combat = false, walk = () => {}, logs = [];
Date.now = () => clock;
const none = { where: () => none, withinOf: () => none, within: () => none, name: () => none, action: () => none, results: () => [], nearest: () => null, first: () => null };
const any = new Proxy(() => {}, { get: () => () => null });
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, Tile, NAV_WITH_TELES: {}, reader: {}, ENT_NPC_IDS: new Set(), events: { on() {} },
  Game: { tile: () => me, inCombat: () => combat }, Locs: { query: () => none }, Npcs: { query: () => none }, GroundItems: { query: () => none },
  Inventory: { items: () => [] }, Equipment: { items: () => [] }, Skills: { xp: () => 0, level: () => 1, effective: () => 1, hpFraction: () => 1 },
  ChatDialog: { isOpen: () => false }, Bank: { isOpen: () => false, items: () => [] }, Shop: { isOpen: () => false }, Prayer: { active: () => false, points: () => 0, available: () => false },
  Execution: { delayTicks: async (n) => { clock += n * 600; }, delayUntil: async (f, ms) => f() || (clock += ms, f()) },
  Reachability: { canReach: () => false, walkable: () => true, probeable: () => true },
  Traversal: { walkResilient: async (t) => { clock += 20000; walk(t); return false; }, walkTo: async (t) => { clock += 20000; walk(t); return false; } }
}, { get: (o, k) => k in o ? o[k] : any });
const { questWalkedTo } = await import("../src/quests/helpers.js");
const { ardUseLoc } = await import("../src/quests/p2pArdougne.js");
const { nativeQuestMethods } = await import("../src/activities/quests/nativeQuests.js");
const { getNativeQuest } = await import("../src/quests/registry.js");
const bot = { log: (t) => logs.push(t) };
const stand = new Tile(120, 100);
const fresh = () => { me = new Tile(100, 100); clock += 1e7; combat = false; walk = () => {}; logs = []; return {}; };
const tries = (data, n, ms = 20000) => { for (let i = 0; i < n; i++) { clock += ms; questWalkedTo(bot, data, stand, 1, "the door"); } return data.stuckWalk; };

test("eight failed walks in a row, over two minutes, mean stuck", () => {
  assert.equal(tries(fresh(), 7), undefined);
  assert.equal(tries(fresh(), 8), "the door");
  assert.equal(logs.length, 1); // what stands around, once
  assert.equal(tries(fresh(), 20, 600), undefined, "a jammed door gets its second chance first");
});

test("an arrival, getting nearer, a fight and a long pause are no failures", () => {
  let data = fresh();
  tries(data, 7);
  me = stand;
  assert.equal(questWalkedTo(bot, data, stand, 1, "the door"), true);
  me = new Tile(100, 100);
  assert.equal(tries(data, 7), undefined);

  data = fresh();
  for (let i = 0; i < 17; i++) { // a long way in stretches
    me = new Tile(100 + i, 100);
    assert.equal(tries(data, 1), undefined);
  }

  data = fresh();
  combat = true;
  assert.equal(tries(data, 30), undefined);

  data = fresh();
  tries(data, 7);
  clock += 700000;
  assert.equal(tries(data, 1), undefined);
  assert.equal(questWalkedTo(bot, undefined, stand, 1, "the door"), false); // the job is gone
});

test("walking back and forth is noticed, and other counters of the quest stay as they are", async () => {
  const data = fresh(), job = { data };
  let side = 0;
  walk = () => { side ^= 1; me = new Tile(100 + side, 100); };
  for (let i = 0; i < 12; i++) {
    await ardUseLoc(bot, job, { loc: { ids: [1] }, stand, op: "Open", label: "gate" });
    await ardUseLoc(bot, job, { loc: { ids: [1] }, stand: me, op: "Open", label: "lever" });
  }
  assert.equal(data.stuckWalk, "gate");
  assert.equal(data.stepFails?.gate, undefined);
  assert.equal(data.stepFails.lever, 12);
});

test("the runner stops such a quest and pauses it", async () => {
  fresh();
  const def = getNativeQuest("fishingcontest"), real = def.step;
  const runner = {
    ...nativeQuestMethods, log: (t) => logs.push(t), liveQuestStatusByAioId: () => "in_progress", hasUrgentQmInterrupt: () => false, questRetryState: () => "same", noteObservedProgress() {},
    recordError(k, e) { throw e; }, nativeQuestFails: new Map(), nativeQuestHolds: new Map(), questItemsShort: new Set(), questDeaths: new Map(), partnerQuestHolds: new Map(), bankStock: new Map(),
    activeJob: { type: "native_quest", aioId: def.aioId, questName: def.name, stage: "gate", startedAt: clock, lastProgressAt: clock, lastRealSig: "", varpChanges: 0, journalAt: clock, journalText: "", data: {} }
  };
  let side = 0;
  walk = () => { side ^= 1; me = new Tile(100 + side, 100); };
  def.step = async (b, job) => { await ardUseLoc(b, job, { loc: { ids: [1] }, stand, op: "Open", label: "gate" }); return "in_progress"; };
  try {
    let n = 0;
    for (; n < 40 && runner.activeJob; n++) {
      runner.activeJob.journalAt = clock;
      await runner.runNativeQuestJob();
    }
    assert.ok(n >= 8 && n < 15, String(n));
  } finally {
    def.step = real;
  }
  assert.equal(runner.activeJob, null);
  assert.equal(runner.nativeQuestHolds.get(def.aioId).reason, "stuck_walk");
  assert.ok(logs.some((t) => /STUCK on the way to gate/.test(t)), logs.join("\n"));
});

test("no quest step leaves a failed walk uncounted", () => {
  for (const f of readdirSync(new URL("../src/quests/", import.meta.url))) {
    const text = readFileSync(new URL(`../src/quests/${f}`, import.meta.url), "utf8").replace(/\r/g, "");
    assert.deepEqual(text.match(/await walkNear\(([\w.]+),[^\n]*\n\s*if \(!isWithinTile\(\1,[^\n]*\n\s*return[^\n]*/g) ?? [], [], f);
  }
});
