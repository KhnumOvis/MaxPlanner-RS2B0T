// A job that keeps failing ends, its place is left alone for a while, and another place or task comes first.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const none = () => null, loose = (o = {}) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : none) });
const gap = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
const put = (x, z, level = 0) => { me = new Tile(x, z, level); };
let clock = 1e9, me = null, world = [], moves = [], walks = [], canReach = () => true;
Date.now = () => clock;
const step = (ms) => { // `moves`: what the server does with the player in each coming tick
  for (let left = ms; left > 0; left -= 600) {
    clock += Math.min(left, 600);
    moves.shift()?.();
  }
};
const query = () => {
  const tests = [(l) => l.at.level === me.level];
  const q = new Proxy({
    name: (...names) => { tests.push((l) => names.includes(l.name)); return q; },
    action: (a) => { tests.push((l) => l.op === a); return q; },
    where: (f) => { tests.push(f); return q; },
    within: (r) => { tests.push((l) => gap(l.at, me) <= r); return q; },
    withinOf: (t, r) => { tests.push((l) => gap(l.at, t) <= r); return q; },
    results: () => world.filter((l) => tests.every((f) => f(l))),
    nearest: () => q.results().sort((a, b) => gap(a.at, me) - gap(b.at, me))[0] ?? null
  }, { get: (t, k) => t[k] ?? (() => q) });
  return q;
};
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, LoopingBot: class {}, Tile, NAV_WITH_TELES: {}, ENT_NPC_IDS: new Set(), GAS_ROCK_IDS: [], Locs: { query },
  Game: loose({ tile: () => me, ingame: () => true }), ChatDialog: loose({ isOpen: () => false }), Inventory: loose({ items: () => [] }),
  Skills: loose({ level: () => 60, xp: () => 0, hpFraction: () => 1 }),
  Execution: {
    delayTicks: async (n) => step(n * 600), noteProgress() {},
    delayUntil: async (f, ms) => { for (const end = clock + ms; !f();) { if (clock >= end) return false; step(600); } return true; }
  },
  Reachability: { canReach: (t, o) => canReach(t, o), walkable: () => true, probeable: () => true },
  Traversal: loose({ walkResilient: async (t) => { walks.push(t); step(2400); if (canReach(t)) put(t.x, t.z, t.level ?? 0); return canReach(t); } })
}, { get: (t, k) => (k in t ? t[k] : loose()) });
const { MaxPlanner } = await import("../src/MaxPlanner.js");

const { clearDoorCooldowns, isDoorOnCooldown, openBlockingDoor } = await import("../src/core/abiHelpers.js");
const { FURNACE_SPOTS, BRIMHAVEN_AGILITY } = await import("../src/data/world.js");

let logs = [];
const thing = (id, name, op, at, use = () => {}) => ({
  id, name, op, at, tile: () => at, actions: () => [op], valid: () => true, interact: async (o) => (o === op ? (use(), true) : false)
});
function bot(extra = {}) {
  logs = [];
  return Object.assign(new MaxPlanner(), { log: (t) => logs.push(t), settings: { bool: (k, d) => d, num: (k, d) => d, str: (k, d) => d }, canTravelTo: () => true, ...extra });
}
const fresh = (x = 3000, z = 3300, level = 0) => { clock += 1e8; put(x, z, level); moves = []; walks = []; world = []; canReach = () => true; clearDoorCooldowns(); };
const MIN = 60000;

test("a furnace that keeps failing is left for another one, longer each time, and comes back", () => {
  fresh(3275, 3185);
  const b = bot(), first = b.resolveFurnace();
  const fail = () => { b.activeJob = { type: "smelt", furnace: first, fails: 4 }; b.noteGivenUp("failed 4 times"); b.noteGivenUp("again"); };
  fail();
  const second = b.resolveFurnace();
  assert.ok(second && second.label !== first.label);
  clock += 9 * MIN;
  assert.equal(b.resolveFurnace().label, second.label);
  clock += 2 * MIN;
  assert.equal(b.resolveFurnace().label, first.label);
  fail(); // one job counts once, the second job doubles the time
  clock += 19 * MIN;
  assert.equal(b.resolveFurnace().label, second.label);
  clock += 2 * MIN;
  assert.equal(b.resolveFurnace().label, first.label);
  for (const f of FURNACE_SPOTS)
    b.avoidPlace(b.tilePlaceKey(f.tile), "test");
  assert.equal(b.resolveFurnace(), null, "none left: another skill has its turn");
});

test("camps, agility courses and quests: who rests and who does not", () => {
  fresh();
  const b = bot();
  b.activeJob = { type: "pvm_camp", campKey: "rockcrab", subSpot: null };
  b.noteGivenUp("failed 8 times");
  assert.equal(b.isFightSpotBlocked(b.campSpotKey("rockcrab")), true);
  assert.equal(b.isFightSpotBlocked(b.campSpotKey("hillgiant")), false);

  assert.equal(b.pickAgilityCourse(), b.pickAgilityCourse());
  const course = b.pickAgilityCourse();
  b.activeJob = { type: "agility", course };
  b.noteGivenUp("failed 8 times");
  assert.notEqual(b.pickAgilityCourse(), course);

  const before = b.placeTroubles.size;
  b.activeJob = { type: "native_quest", aioId: "cook" };
  b.noteGivenUp("no change");
  assert.equal(b.placeTroubles.size, before);
  assert.equal(b.skipped.size, 0);
});

test("fights that cannot be reached: the third failed walk counts, not the first", () => {
  fresh();
  const b = bot(), tier = { name: "Somewhere" };
  for (let i = 1; i <= 3; i++) {
    b.activeJob = { type: "combat", tier };
    b.noteGivenUp("cannot get there", { times: 3 });
    assert.equal(b.isFightSpotBlocked("Somewhere"), i === 3);
  }
});

test("a job without a place of its own puts the task aside the second time", () => {
  fresh();
  const b = bot();
  const fail = () => { b.focus = { skill: "magic", mode: "enchant" }; b.lastActivityId = "training"; b.skipKey = () => "skill:magic"; b.activeJob = { type: "enchant" }; b.noteGivenUp("failed 4 times"); };
  fail();
  assert.equal(b.isSkipped("skill:magic"), false);
  clock += 31 * MIN;
  fail();
  assert.equal(b.isSkipped("skill:magic"), false, "half an hour apart is no pattern");
  fail();
  assert.equal(b.isSkipped("skill:magic"), true);
  b.skipKey = () => "activity:mesh";
  for (let i = 0; i < 4; i++) {
    b.activeJob = { type: "x" };
    b.noteGivenUp("x");
  }
  assert.equal(b.isSkipped("activity:mesh"), false);
});

test("a way out that never works ends the job, also when the bot runs back and forth", async () => {
  fresh(2564, 3350);
  let side = 0;
  const b = bot({ safeWalkNear: async () => { clock += 20000; side ^= 1; put(2570 + side, 3370); return false; } });
  const job = b.activeJob = { type: "pvm_camp", campKey: "chaosdruid", subSpot: "Chaos Druid Tower" };
  let n = 0;
  while (b.activeJob && n++ < 40)
    await b.jobWalk(job, new Tile(2564, 3356, 0), 2, "the tower door");
  assert.ok(n >= 8 && n < 15, String(n));
  assert.equal(b.needsReaudit, true);
  assert.equal(b.isFightSpotBlocked(b.campSpotKey("chaosdruid", "Chaos Druid Tower")), true);

  const c = b.activeJob = { type: "herb_secondary", def: { name: "Blue dragon scale" } };
  for (n = 0; b.activeJob && n < 40; n++) {
    clock += 5000;
    b.jobTried(c, "gate", n === 5); // it worked once in between
  }
  assert.ok(n >= 14 && n < 25, String(n));
  assert.equal(b.isPlaceAvoided("herb:Blue dragon scale"), true);
  assert.equal(b.jobTried(null, "gate", false), false);

  const d = b.activeJob = { type: "herb_secondary", def: { name: "Snape grass" } };
  for (n = 0; n < 40; n++) {
    clock += n % 4 ? 5000 : 10 * MIN; // four misses on each of ten trips
    b.jobTried(d, "gate", false);
  }
  assert.equal(b.activeJob, d);
});

test("the watchdog remembers the place as well", async () => {
  fresh(3275, 3185);
  const b = bot({ walkToNearestBank: async () => {}, routeAfterPlanRefresh: async () => {}, stallDetails: () => "" });
  const furnace = b.resolveFurnace();
  b.activeJob = { type: "smelt", furnace };
  await b.resetStalledTask(clock);
  assert.equal(b.activeJob, null);
  assert.notEqual(b.resolveFurnace().label, furnace.label);
});

test("a door that keeps failing is left alone longer each time, until it opens", async () => {
  fresh(3000, 3300);
  const at = new Tile(3001, 3300), target = new Tile(3003, 3300);
  let works = false;
  const door = thing(1530, "Door", "Open", at, () => { if (works) world = []; });
  world = [door];
  canReach = () => world.length === 0;
  const pauseAfter = async () => {
    for (let i = 0; i < 3 && !isDoorOnCooldown(at, clock); i++)
      await openBlockingDoor(target, { bot: bot(), verifyTargetReach: false, waitMs: 1000 });
    const from = clock;
    while (isDoorOnCooldown(at, clock))
      clock += 5000;
    return (clock - from) / MIN;
  };
  const pauses = [];
  for (let i = 0; i < 5; i++)
    pauses.push(Math.round(await pauseAfter()));
  assert.deepEqual(pauses, [1, 2, 4, 8, 8]);
  works = true;
  clock += 20000;
  assert.equal(await openBlockingDoor(target, { bot: bot(), verifyTargetReach: false, waitMs: 1000 }), true);
  world = [door];
  works = false;
  assert.equal(Math.round(await pauseAfter()), 1);
});

const arena = (col, row) => put(BRIMHAVEN_AGILITY.cols[col], BRIMHAVEN_AGILITY.rows[row], 3);
test("a bot without a job leaves the arena before it goes anywhere, round an obstacle that does not work", async () => {
  fresh();
  arena(3, 4);
  const b = bot({ findCorridorObstacle: () => null }), from = { col: 3, row: 4, key: "3,4" }, to = { col: 4, row: 4, key: "4,4" };
  assert.equal(b.brimhavenDijkstraPath(from, to, 60).length, 1);
  for (let i = 0; i < 3; i++)
    b.noteBrimhavenEdge(from, to, false);
  const round = b.brimhavenDijkstraPath(from, to, 60);
  assert.equal(round.length, 3);
  assert.notEqual(round[0].to.key, "4,4");
  b.noteBrimhavenEdge(to, from, true);
  assert.equal(b.brimhavenDijkstraPath(from, to, 60).length, 1);

  arena(0, 0);
  world = [thing(BRIMHAVEN_AGILITY.exitLadderId, "Ladder", "Climb-up", BRIMHAVEN_AGILITY.exitLadderTile, () => put(2809, 3193))];
  assert.equal(await b.leaveBrimhavenArena(), true);
  assert.equal(me.z, 3193);

  arena(0, 0);
  let left = 0;
  const c = bot({ disembarkShipIfNeeded: async () => {}, leaveBrimhavenArena: async () => { left++; return false; } });
  assert.equal(await c.safeWalkNear(new Tile(2600, 3310, 0), 3, "x"), false);
  assert.equal(left, 1);
});

test("after repeated failures in the arena the bot does not go back in after the bank", async () => {
  fresh();
  arena(2, 2);
  let sailed = 0;
  const b = bot({ sailBackFromBrimhaven: async () => { sailed++; put(2680, 3270); return true; } });
  const job = b.activeJob = { type: "agility", course: "brimhaven", phase: "arena", fails: 8, noXpRounds: 0 };
  await b.runBrimhavenAgility(job, false);
  assert.equal(job.phase, "exit");
  put(2809, 3193);
  await b.runBrimhavenAgility(job, false);
  assert.equal(sailed, 1);
  assert.equal(b.activeJob, null);
  assert.equal(b.isPlaceAvoided("agility:brimhaven"), true);
});

test("no camp walk is tried again without being counted", () => {
  const text = readFileSync(new URL("../src/activities/combat/pvmCamps.js", import.meta.url), "utf8").replace(/\r/g, "");
  assert.deepEqual(text.match(/^ *await this\.safeWalkNear\([^\n]*\n *return[^\n]*/gm) ?? [], []);
});
