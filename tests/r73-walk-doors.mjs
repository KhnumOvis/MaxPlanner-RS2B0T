// A walk that ends at a shut door opens it, steps through and goes on: on the server's map, with a client that opens no door itself.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const DIRS = [[-1, 0, 2], [1, 0, 8], [0, -1, 1], [0, 1, 4], [-1, -1, 19], [1, -1, 137], [-1, 1, 38], [1, 1, 76]];
const T = (t) => ({ x: t.x, z: t.z, level: t.level ?? 0 });
const gap = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
let w = null, me = null, clicked = [], walks = 0, things = [], stop = false, clock = 1e9;
let arrives = () => false; // may the client walk to a place that is further away than the map it has loaded?
Date.now = () => clock;
const query = () => {
  const tests = [];
  let from = me, radius = 52;
  const look = () => [
    ...[...w.doors.values()].map((d) => ({ d, at: w.where(d), ops: [d.open ? "Close" : "Open"] })),
    ...things.map((o) => ({ d: o, at: o, ops: o.ops }))
  ].filter((o) => o.at.level === from.level && gap(o.at, from) <= radius).map(({ d, at, ops }) => ({
    name: d.name, id: d.id, tile: () => new Tile(at.x, at.z, at.level), actions: () => ops,
    interact: async (op) => {
      if (!ops.includes(op))
        return false;
      me = w.click(d, me);
      clicked.push(d);
      return true;
    }
  })).filter((l) => tests.every((f) => f(l)));
  const q = {
    where(f) { tests.push(f); return q; },
    withinOf(t, r) { from = T(t); radius = r; return q; },
    results: look,
    nearest: () => look().sort((a, b) => gap(a.tile(), from) - gap(b.tile(), from))[0] ?? null
  };
  return q;
};
const walk = (t) => { // only where no door has to be opened
  const to = T(t), { steps } = w.flood(me, 16000);
  clock += 2000;
  if (to.level === me.level && gap(me, to) <= 48 ? !steps.has(w.at(to.x, to.z, to.level)) : !arrives(steps))
    return false;
  me = to;
  return true;
};
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, Tile, NAV_WITH_TELES: {}, reader: {}, ENT_NPC_IDS: new Set(), Locs: { query }, Game: { tile: () => new Tile(me.x, me.z, me.level), inCombat: () => false },
  Execution: { delayTicks: async (n) => { clock += n * 600; }, delayUntil: async (f, ms) => f() || (clock += ms, f()) },
  Reachability: {
    canReach: (t, o) => w.canReach(me, T(t), o), walkable: (t) => w.free(T(t)), probeable: (t) => gap(t, me) <= 50,
    canStep: (a, b) => w.canStep(a.x, a.z, a.level ?? 0, DIRS.find((d) => d[0] === b.x - a.x && d[1] === b.z - a.z))
  },
  Traversal: { walkResilient: async (t) => { walks++; return walk(t); }, walkTo: async (t) => { walks++; return walk(t); } },
  DirectNavigator: { walkTo: async (t) => walk(t) }, ChatDialog: { isOpen: () => false }
}, { get: (o, k) => k in o ? o[k] : new Proxy(() => {}, { get: () => () => null }) });

const ROOT = process.env.CONTENT_ROOT;
const opts = { skip: (!ROOT || !existsSync(`${ROOT}/maps`)) && "no CONTENT_ROOT" };
const { ORDINARY_DOOR_IDS } = await import("../src/data/doorIds.js");
const { clearDoorCooldowns, setWalkStop, setWwmWalkBlocked, walkNear } = await import("../src/core/abiHelpers.js");
setWwmWalkBlocked(false);
setWalkStop(() => stop);
const ordinary = new Set(ORDINARY_DOOR_IDS);
const load = async () => { w ??= (await import("../scripts/door-world.mjs")).doorWorld(ROOT, () => "through"); };
const fresh = (x, z, level = 0) => {
  w.all(false);
  clearDoorCooldowns();
  me = { x, z, level }; clicked = []; walks = 0; things = []; stop = false; arrives = () => false;
};
const names = () => clicked.map((d) => `${d.name} ${d.x},${d.z}`).join(" > ");

test("the list of ordinary doors holds exactly those with a common door script", opts, () => {
  const files = (dir, end) => readdirSync(dir).flatMap((f) => statSync(`${dir}/${f}`).isDirectory() ? files(`${dir}/${f}`, end) : f.endsWith(end) ? [`${dir}/${f}`] : []);
  const members = ["membergatel", "membergater", "memberfencegate_l", "memberfencegate_r"]; // common too, but for members
  const own = new Set(files(`${ROOT}/scripts`, ".rs2").flatMap((f) => [...readFileSync(f, "utf8").matchAll(/^\[(?:op|ap)loc\d,([^\]_][^\]]*)\]/gm)].map((m) => m[1])));
  const ids = new Map(readFileSync(`${ROOT}/pack/loc.pack`, "utf8").split(/\r?\n/).map((l) => l.split("=")).map(([id, kind]) => [kind, +id]));
  const want = files(`${ROOT}/scripts`, ".loc").flatMap((f) => readFileSync(f, "utf8").split(/^\[/m).slice(1))
    .filter((text) => /^category=(door|door_left|door_right|gate_main|gate_outer)_(closed|opened|open)\r?$/m.test(text) && /^name=/m.test(text))
    .map((text) => text.slice(0, text.indexOf("]"))).filter((kind) => !own.has(kind) || members.includes(kind)).map((kind) => ids.get(kind));
  assert.deepEqual([...ORDINARY_DOOR_IDS].sort((a, b) => a - b), want.sort((a, b) => a - b));
});

// PART=1/6 in the environment: that share of all doors, for a run over the whole map
const [part, of] = (process.env.PART ?? "1/24").split("/").map(Number);
test("walks from one side of a door to the other, all over the map", opts, async () => {
  await load();
  const doors = [...w.doors.values()].filter((d) => ordinary.has(d.id)).filter((d, i) => i % of === part - 1);
  let ways = 0;
  for (const d of doors) {
    fresh(d.x, d.z, d.level);
    const sides = w.sides(d).filter(w.free).map((s) => ({ s, ...w.flood(s, 300) }));
    const last = (side, n) => side.tiles.filter((c) => side.steps.get(w.at(c.x, c.z, c.level)) <= n).at(-1);
    for (const a of sides)
      for (const b of sides) {
        if (a === b || w.canReach(a.s, b.s, { maxSteps: 16000 }))
          continue;
        const from = last(a, 5), to = last(b, 3);
        fresh(from.x, from.z, from.level);
        ways++;
        let there = false;
        for (let i = 0; i < 6 && !there; i++) { // each walk opens one door, and a way may have more
          const before = clicked.length;
          there = await walkNear(new Tile(to.x, to.z, to.level), 0);
          assert.ok(clicked.length <= before + 1);
        }
        assert.ok(there, `${d.name} ${d.x},${d.z},${d.level} from ${from.x},${from.z} to ${to.x},${to.z}: ${names()}`);
        assert.ok(clicked.every((c) => ordinary.has(c.id)), names());
      }
  }
  assert.ok(ways > doors.length, `${ways} ways, ${doors.length} doors`);
});

test("a bot shut in a house gets out for a walk to another town, and opens nothing when it is not", opts, async () => {
  await load();
  const far = new Tile(3093, 3493);
  const outside = (steps) => [...steps.keys()].some((k) => gap(me, { x: +k.split(",")[0], z: +k.split(",")[1] }) >= 45);
  // Both sides of some Varrock doors: indoors and out on the street
  const seen = { in: 0, out: 0 };
  const spots = [...w.doors.values()].filter((d) => ordinary.has(d.id) && !d.level && d.x >= 3180 && d.x <= 3260 && d.z >= 3385 && d.z <= 3440).flatMap((d) => w.sides(d));
  for (const { x, z } of spots) {
    fresh(x, z);
    if (!w.free(me))
      continue;
    arrives = outside;
    const free = outside(w.flood(me, 16000).steps);
    seen[free ? "out" : "in"]++;
    let there = false;
    for (let i = 0; i < 5 && !there; i++)
      there = await walkNear(far, 2);
    assert.ok(there, `${x},${z}: ${names()}`);
    assert.equal(clicked.length === 0, free, names());
  }
  assert.ok(seen.in > 10 && seen.out > 10, JSON.stringify(seen));
  fresh(3212, 3424); // Varrock square: the walk fails for another reason
  assert.equal(await walkNear(far, 2), false);
  assert.equal(clicked.length, 0, names());
});

test("upstairs, the door between the bot and the stairs is opened", opts, async () => {
  await load();
  const stairs = { id: 1, name: "Staircase", ops: ["Climb-down"], x: 2566, z: 3322, level: 1 };
  const atStairs = () => w.canReach(me, stairs, { adjacentOk: true, maxSteps: 4000 });
  let shut = 0;
  for (const d of [...w.doors.values()].filter((e) => e.level === 1 && gap(e, stairs) < 8))
    for (const side of w.sides(d).filter(w.free)) {
      fresh(side.x, side.z, 1);
      things = [stairs];
      const free = atStairs();
      shut += !free;
      arrives = atStairs;
      let there = false;
      for (let i = 0; i < 5 && !there; i++)
        there = await walkNear(new Tile(2662, 3305), 2);
      assert.ok(there, `${side.x},${side.z}: ${names()}`);
      assert.equal(clicked.length === 0, free, names());
    }
  assert.ok(shut > 0);
});

test("doors with a key, quest or toll stay shut, and a player's stop ends it", opts, async () => {
  await load();
  // With ordinary doors open, what is left in the way is special
  const sidesOf = (d) => w.sides(d).filter(w.free);
  let special = 0;
  for (const d of [...w.doors.values()].filter((e) => e.kind === "special" && !e.level && e.z < 3520)) {
    w.all(false);
    const [a, b] = sidesOf(d);
    if (!a || !b || w.canReach(a, b, { maxSteps: 16000 }))
      continue;
    fresh(a.x, a.z, a.level);
    await walkNear(new Tile(b.x, b.z, b.level), 0);
    assert.ok(clicked.every((c) => ordinary.has(c.id)), names());
    special++;
  }
  assert.ok(special > 50, String(special));

  const shop = [...w.doors.values()].find((d) => d.x === 3231 && d.z === 3432);
  const [c, e] = sidesOf(shop).sort((p, q) => w.flood(p, 16000).steps.size - w.flood(q, 16000).steps.size);
  fresh(c.x, c.z);
  stop = false;
  const click = w.click;
  w.click = (...args) => { stop = true; return click(...args); }; // the player presses stop while the door opens
  try {
    await assert.rejects(walkNear(new Tile(e.x, e.z), 0), { name: "WalkStopped" });
  } finally {
    w.click = click;
  }
  assert.equal(walks, 1);
});

test("a timed stretch that got somewhere is not taken for a shut door", opts, async () => {
  await load();
  const d = [...w.doors.values()].find((o) => o.x === 3231 && o.z === 3432), [a, b] = w.sides(d).filter(w.free);
  const real = globalThis.__rs2b0t.Traversal.walkTo;
  for (const moves of [true, false]) {
    fresh(a.x, a.z);
    const on = w.flood(me, 300).tiles.at(-1);
    globalThis.__rs2b0t.Traversal.walkTo = async () => { if (moves && !clicked.length) me = on; return false; };
    await walkNear(new Tile(b.x, b.z), 0, false, 5000);
    assert.equal(clicked.length, moves ? 0 : 1);
  }
  globalThis.__rs2b0t.Traversal.walkTo = real;
});

test("no door in the Wilderness for a walk that has no business there", async () => {
  const real = w;
  // A walled room of 5 by 5 tiles with one door, in its north wall; the goal lies outside to the south
  const room = (z0) => {
    const door = { id: 1530, name: "Door", x: 3100, z: z0 + 4, level: 0, open: false }, at = (x, z) => `${x},${z},0`;
    const inside = (x, z) => Math.abs(x - 3100) <= 2 && z >= z0 && z <= z0 + 4;
    const canStep = (x, z, level, [dx, dz]) => inside(x, z) === inside(x + dx, z + dz)
      || (door.open && !dx && x === door.x && Math.min(z, z + dz) === door.z);
    const flood = (from) => {
      const steps = new Map([[at(from.x, from.z), 0]]), queue = [from];
      for (const c of queue)
        for (const dir of DIRS) {
          const to = { x: c.x + dir[0], z: c.z + dir[1], level: 0 };
          if (gap(to, door) < 60 && !steps.has(at(to.x, to.z)) && canStep(c.x, c.z, 0, dir)) {
            steps.set(at(to.x, to.z), steps.get(at(c.x, c.z)) + 1);
            queue.push(to);
          }
        }
      return { steps };
    };
    return {
      at, flood, canStep, doors: new Map([["d", door]]), where: () => door, free: () => true, all: () => { door.open = false; },
      canReach: (from, to) => flood(from).steps.has(at(to.x, to.z)), click: () => { door.open = true; return { x: door.x, z: door.z, level: 0 }; }
    };
  };
  for (const [z0, goalZ, clicks] of [[3400, 3390, 1], [3516, 3510, 0], [3516, 3530, 1]]) { // the last one is going into it
    w = room(z0);
    fresh(3100, z0 + 1);
    const there = await walkNear(new Tile(3100, goalZ), 1);
    assert.equal(clicked.length, clicks, `${z0} to ${goalZ}`);
    assert.equal(there, clicks === 1);
  }
  w = real;
});
