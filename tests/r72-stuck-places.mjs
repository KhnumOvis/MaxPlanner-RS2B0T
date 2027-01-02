// Three places a bot could not get out of: the pit under the Brimhaven arena, the Burthorpe Games Room and the ridge in front
// of the Wilderness course. What the ropes, stairs and ridge do is taken from the server's scripts.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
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
const { WILDERNESS_AGILITY } = await import("../src/data/world.js");

const thing = (id, name, op, at, use) => ({
  id, name, op, at, tile: () => at, actions: () => [op], valid: () => true, interact: async (o) => (o === op ? (use(), true) : false)
});
function bot(extra = {}) {
  return Object.assign(new MaxPlanner(), { log() {}, settings: { bool: (k, d) => d, num: (k, d) => d, str: (k, d) => d }, ...extra });
}
const fresh = (x, z, level = 0) => { put(x, z, level); moves = []; walks = []; world = []; canReach = () => true; };

const ROOT = process.env.CONTENT_ROOT;
test("from every tile of the pit under the Brimhaven arena the bot climbs out", { skip: (!ROOT || !existsSync(`${ROOT}/maps`)) && "no CONTENT_ROOT" }, async () => {
  const { doorWorld } = await import("../scripts/door-world.mjs");
  const w = doorWorld(ROOT), b = bot(), asked = (t) => ({ x: t.x, z: t.z, level: t.level ?? 0 });
  const ropes = [...readFileSync(`${ROOT}/maps/m43_149.jm2`, "utf8").matchAll(/^0 (\d+) (\d+): 3610\b/gm)].map((m) => new Tile(43 * 64 + +m[1], 149 * 64 + +m[2]));
  ropes.push(...[...readFileSync(`${ROOT}/maps/m43_150.jm2`, "utf8").matchAll(/^0 (\d+) (\d+): 3610\b/gm)].map((m) => new Tile(43 * 64 + +m[1], 150 * 64 + +m[2])));
  assert.equal(ropes.length, 25);
  let tiles = 0;
  for (let x = 2755; x <= 2812; x++)
    for (let z = 9540; z <= 9596; z++) {
      if (!w.free({ x, z, level: 0 }))
        continue;
      tiles++;
      fresh(x, z);
      canReach = (t, o) => w.canReach(asked(me), asked(t), o);
      world = ropes.map((at) => thing(3610, "Climbing rope", "Climb", at, () => {
        if (canReach(at, { adjacentOk: true })) // a rope in the next cell: "I can't reach that!"
          moves = [none, none, () => put(at.x, at.z, 3)];
      }));
      await b.climbOutOfBrimhavenPit();
      assert.equal(me.level, 3, `still in the pit at ${x},${z}`);
    }
  assert.ok(tiles > 1100, String(tiles));
});

test("the places to stand in front of both staircases can be walked to", { skip: (!ROOT || !existsSync(`${ROOT}/maps`)) && "no CONTENT_ROOT" }, async () => {
  const { doorWorld } = await import("../scripts/door-world.mjs");
  const w = doorWorld(ROOT), from = { x: 2207, z: 4940, level: 0 }, up = { x: 2207, z: 4934, level: 1 };
  assert.ok(w.canReach(from, { x: 2207, z: 4938, level: 0 }, { maxSteps: 4000 }));
  assert.ok(w.canReach(up, { x: 2205, z: 4934, level: 1 }, { maxSteps: 4000 }));
});

test("both places of the arena code that deal with the pit use the rope", async () => {
  for (const phase of ["arena", "exit"]) {
    fresh(2783, 9565);
    world = [thing(3610, "Climbing rope", "Climb", new Tile(2784, 9568), () => { moves = [none, () => put(2784, 9568, 3)]; })];
    const b = bot({ activeJob: { kind: "agility", phase, fails: 0, noXpRounds: 0 }, heldFood: () => null, foodCount: () => 10 });
    await b.runBrimhavenAgility(b.activeJob, false);
    assert.equal(me.level, 3, phase);
  }
});

test("the way out of the Games Room takes both staircases", async () => {
  const room = () => [
    thing(4622, "Stairs", "Climb-up", new Tile(2207, 4935, 0), () => { if (me.z >= 4938) moves = [none, () => put(2207, 4934, 1)]; }),
    thing(4620, "Stairs", "Climb-down", new Tile(2207, 4935, 1), () => { moves = [none, () => put(2207, 4938, 0)]; }),
    thing(4627, "Stairs", "Climb-up", new Tile(2205, 4935, 1), () => { if (me.z <= 4934) moves = [none, () => put(2899, 3564, 0)]; })
  ];
  for (const from of [[2207, 4940, 0], [2207, 4934, 1]]) {
    fresh(...from);
    world = room();
    assert.equal(await bot().climbOutOfGamesRoom(), true);
    assert.deepEqual([me.x, me.z, me.level], [2899, 3564, 0]);
  }
  fresh(2207, 4940); // stairs that do nothing: it ends, and says so
  world = [thing(4622, "Stairs", "Climb-up", new Tile(2207, 4935, 0), none)];
  assert.equal(await bot().climbOutOfGamesRoom(), false);
  assert.ok(walks.length <= 4);
  fresh(3200, 3200);
  assert.equal(await bot().climbOutOfGamesRoom(), true);
  assert.equal(walks.length, 0);
});

test("the ridge is crossed in one go, and a fall ends the wait", async () => {
  for (const falls of [false, true]) {
    fresh(2998, 3916);
    const north = (n) => Array.from({ length: n }, () => () => put(me.x, me.z + 1));
    world = [thing(2309, "Door", "Open", new Tile(2998, 3917), () => {
      moves = [none, ...north(1), none, ...north(7), ...(falls ? [none, () => put(me.x + 3, me.z - 1)] : [...north(6), () => put(me.x, me.z + 1)])];
    })];
    const b = bot({ foodCount: () => 10 }), from = clock, job = { kind: "agility", fails: 0 };
    await b.runObstacleCourseLoop(job, WILDERNESS_AGILITY, 0, false);
    const secs = (clock - from) / 1000;
    if (falls) {
      assert.deepEqual([me.x, me.z], [3001, 3923]);
      assert.ok(secs < 9, `${secs} s`);
    } else
      assert.ok(me.z >= WILDERNESS_AGILITY.bounds.minZ, `still on the ridge at ${me.z}`);
    assert.equal(walks.length, 0);
    assert.equal(job.fails, 0);
  }
});
