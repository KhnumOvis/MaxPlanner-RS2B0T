// Walks to and from places behind stairs, ladders and doors that the client does not know, on the server's map.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const DIRS = [[-1, 0, 2], [1, 0, 8], [0, -1, 1], [0, 1, 4], [-1, -1, 19], [1, -1, 137], [-1, 1, 38], [1, 1, 76]];
const T = (t) => ({ x: t.x, z: t.z, level: t.level ?? 0 });
const gap = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
const same = (a, b) => a.x === b.x && a.z === b.z && a.level === b.level;
let me = null, did = [], walks = [], stop = false, climbs = true, slow = false, clock = 1e9;
let w, client, stairs, WAYS, DOORS;
Date.now = () => clock;

// Where the client's own walker gets to: anywhere from Lumbridge, or around in the same cut-off place (the file is checked below)
let main = null;
const planned = (from, to) => cutOffArea(from) === cutOffArea(to) && (!!cutOffArea(to) || main[client.node(to.x, to.z, to.level)] >= 0);
const walk = (t) => {
  const to = T(t);
  clock += 2000;
  walks.push(to);
  if (!planned(me, to))
    return false;
  if (slow && gap(me, to) > 3) {
    const { steps } = w.flood(me, 16000), back = w.flood(to, 16000).steps; // three steps of the way
    const way = [...steps].filter(([k, n]) => n <= 3 && back.has(k)).sort((a, b) => back.get(a[0]) - back.get(b[0]))[0][0].split(",").map(Number);
    me = { x: way[0], z: way[1], level: way[2] };
    return false;
  }
  me = to;
  return true;
};
const beside = (o) => { // as the client wants it: next to the object, with no wall between
  const wide = o.turn & 1 ? o.l : o.w, deep = o.turn & 1 ? o.w : o.l, f = client.flagsAt(client.node(me.x, me.z, me.level));
  if (me.level !== o.level)
    return false;
  if (me.x >= o.x && me.x < o.x + wide && me.z >= o.z && me.z < o.z + deep)
    return true;
  const inX = me.x >= o.x && me.x < o.x + wide, inZ = me.z >= o.z && me.z < o.z + deep;
  return (inX && ((me.z === o.z - 1 && !(f & 1)) || (me.z === o.z + deep && !(f & 4)))) || (inZ && ((me.x === o.x - 1 && !(f & 2)) || (me.x === o.x + wide && !(f & 8))));
};
const query = () => {
  const tests = [];
  let from = me, radius = 52;
  const look = () => [
    ...[...w.doors.values()].map((d) => ({ d, at: w.where(d), ops: [d.open ? "Close" : "Open"], use: () => { me = w.click(d, me); } })),
    ...stairs.map((d) => ({ d, at: d, ops: d.ops, use: (op) => {
      if (!climbs || !beside(d))
        return;
      const way = WAYS.flat().find((e) => e && e[0] === d.id && e[1] === op && e[2] === d.x && e[3] === d.z && e[4] === d.level && e[5][0] === me.x && e[5][1] === me.z);
      assert.ok(way, `${d.id} ${d.x},${d.z} from ${me.x},${me.z}`);
      me = { x: way[6][0], z: way[6][1], level: way[6][2] };
    } }))
  ].filter((o) => o.at.level === from.level && gap(o.at, from) <= radius).map(({ d, at, ops, use }) => ({
    name: d.name, id: d.id, tile: () => new Tile(at.x, at.z, at.level), actions: () => ops,
    interact: async (op) => {
      if (!ops.includes(op))
        return false;
      did.push(d);
      use(op);
      return true;
    }
  })).filter((l) => tests.every((f) => f(l))).sort((a, b) => gap(a.tile(), from) - gap(b.tile(), from));
  const q = { where(f) { tests.push(f); return q; }, withinOf(t, r) { from = T(t); radius = r; return q; }, results: look, nearest: () => look()[0] ?? null };
  return q;
};
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, Tile, NAV_WITH_TELES: {}, reader: {}, ENT_NPC_IDS: new Set(), Locs: { query }, Game: { tile: () => new Tile(me.x, me.z, me.level), inCombat: () => false },
  Execution: { delayTicks: async (n) => { clock += n * 600; }, delayUntil: async (f, ms) => f() || (clock += ms, f()) },
  Reachability: {
    canReach: (t, o) => w.canReach(me, T(t), o), walkable: (t) => w.free(T(t)), probeable: (t) => gap(t, me) <= 50,
    canStep: (a, b) => w.canStep(a.x, a.z, a.level ?? 0, DIRS.find((d) => d[0] === b.x - a.x && d[1] === b.z - a.z))
  },
  Traversal: { walkResilient: async (t) => walk(t), walkTo: async (t) => walk(t) },
  DirectNavigator: { walkTo: async (t) => { if (w.canReach(me, T(t), { maxSteps: 4000 })) me = T(t); return same(me, T(t)); } }, ChatDialog: { isOpen: () => false }
}, { get: (o, k) => k in o ? o[k] : new Proxy(() => {}, { get: () => () => null }) });

const ROOT = process.env.CONTENT_ROOT;
const opts = { skip: (!ROOT || !existsSync(`${ROOT}/maps`)) && "no CONTENT_ROOT" };
const { CUT_OFF_AREAS } = await import("../src/data/cutOffAreas.js");
const { clearDoorCooldowns, cutOffArea, setWalkStop, setWwmWalkBlocked, walkNear } = await import("../src/core/abiHelpers.js");
setWwmWalkBlocked(false);
setWalkStop(() => stop);
const load = async () => {
  if (w)
    return;
  const { loadWorld } = await import("../scripts/world-map.mjs");
  client = loadWorld(ROOT);
  stairs = loadWorld(ROOT, (o) => /^(ladder|staircase|stairs)$/i.test(o.name)).left;
  main = client.walkTo(LUMBRIDGE, { outward: true, opens: () => true });
  w = (await import("../scripts/door-world.mjs")).doorWorld(ROOT);
  ({ WAYS, DOORS } = await import("../scripts/build-cut-off-areas.mjs"));
};
const fresh = (t) => {
  w.all(false);
  clearDoorCooldowns();
  me = T(t); did = []; walks = []; stop = false; climbs = true; slow = false;
};
// The area's tile that is furthest from the way in
const inner = (a) => {
  const [x, z, level] = a.door?.[1] ?? a.out.stand, from = { x, z, level };
  let best = from, far = 0;
  for (const [x0, x1, z0, z1, l] of a.area)
    for (let i = x0; i <= x1; i++)
      for (let j = z0; j <= z1; j++) {
        const t = { x: i, z: j, level: l };
        if (w.free(t) && gap(t, from) > far)
          far = gap(t, from), best = t;
      }
  return best;
};
const LUMBRIDGE = { x: 3222, z: 3218, level: 0 };

test("the file is what the script makes of the map", opts, async () => {
  await load();
  const { areasSource, cutOffAreas } = await import("../scripts/build-cut-off-areas.mjs");
  assert.ok(readFileSync(new URL("../src/data/cutOffAreas.js", import.meta.url), "utf8").replace(/\r\n/g, "\n") === areasSource(cutOffAreas(client)), "run scripts/build-cut-off-areas.mjs");
});

test("each stair and ladder is there, the bot can use it from its tile, and it leads in or out", opts, async () => {
  await load();
  const areas = CUT_OFF_AREAS.filter((a) => !a.door);
  assert.equal(areas.length, WAYS.length);
  WAYS.forEach((pair, i) => pair.forEach((e, out) => {
    if (!e)
      return;
    const [id, op, x, z, level, stand, to] = e, name = `${id} ${x},${z},${level}`;
    const loc = stairs.find((l) => l.id === id && l.x === x && l.z === z && l.level === level);
    assert.ok(loc?.ops.includes(op), name);
    me = { x: stand[0], z: stand[1], level };
    assert.ok(w.free(me) && beside(loc), name);
    const land = { x: to[0], z: to[1], level: to[2] };
    assert.ok(w.free(land), name);
    assert.equal(cutOffArea(me) === areas[i], !!out, name);
    assert.equal(cutOffArea(land) === areas[i], !out, name);
  }));
});

test("the client cannot plan a walk into any of them, and no place lies in two", opts, async () => {
  await load();
  const seen = new Map();
  for (const a of CUT_OFF_AREAS)
    for (const [x0, x1, z0, z1, l] of a.area)
      for (let i = x0; i <= x1; i++)
        for (let j = z0; j <= z1; j++) {
          const n = client.node(i, j, l);
          if (client.free(n))
            assert.ok(main[n] < 0 && (seen.get(n) ?? a) === a, `${i},${j},${l}`), seen.set(n, a);
        }
});

test("walks out of every area and into it", opts, async () => {
  await load();
  let ins = 0;
  for (const a of CUT_OFF_AREAS) {
    const spot = inner(a), name = JSON.stringify(a.door ?? a.out), outside = a.door?.[0] ?? a.out.stand;
    // The goal: a place on the other side that the client can plan to from there
    const landing = a.door ? { x: outside[0], z: outside[1], level: 0 } : (([x, z, level]) => ({ x, z, level }))(WAYS[CUT_OFF_AREAS.indexOf(a)][1][6]);
    fresh(spot);
    assert.equal(await walkNear(new Tile(landing.x, landing.z, landing.level), 1), true, `out ${name}`);
    assert.ok(gap(me, landing) <= 1 && me.level === landing.level && cutOffArea(me) !== a, name);
    assert.equal(did.length, 1, name);
    if (!a.door && !a.into)
      continue;
    fresh(me);
    assert.equal(await walkNear(new Tile(spot.x, spot.z, spot.level), 1), true, `in ${name}`);
    assert.ok(gap(me, spot) <= 1 && me.level === spot.level, name);
    assert.equal(did.length, 1, name);
    ins++;
  }
  assert.ok(ins >= CUT_OFF_AREAS.length - 1);
});

test("from one upper floor to another, and through a door that already stands open", opts, async () => {
  await load();
  fresh({ x: 2421, z: 3473, level: 1 });
  assert.equal(await walkNear(new Tile(2388, 3513, 1), 1), true);
  assert.deepEqual(did.map((d) => d.id), [1744, 1742]);
  const sides = CUT_OFF_AREAS.filter((a) => a.door).map((a) => a.door.map(([x, z, level]) => ({ x, z, level })));
  for (const [from, to] of sides.flatMap(([out, into]) => [[out, into], [into, out]])) {
    fresh(from);
    w.all(true);
    assert.equal(await walkNear(new Tile(to.x, to.z), 0), true, JSON.stringify(from));
    assert.equal(did.length, 0, JSON.stringify(from));
  }
});

test("a climb that fails is no arrival, a timed stretch goes on next time, and a player's stop ends it", opts, async () => {
  await load();
  const goal = new Tile(2421, 3473, 1), below = { x: 2420, z: 3460, level: 0 };
  fresh(below);
  climbs = false;
  assert.equal(await walkNear(goal, 1), false);
  assert.equal(did.length, 1);

  fresh(below);
  slow = true;
  for (let i = 0; i < 30 && !did.length; i++)
    await walkNear(goal, 1, false, 5000);
  assert.ok(cutOffArea(me) && did.length === 1, JSON.stringify(me));

  fresh(below);
  const real = stairs;
  stairs = stairs.map((s) => ({ ...s, get ops() { if (gap(me, s) < 2 && s.id === 1742) stop = true; return s.ops; } }));
  await assert.rejects(walkNear(goal, 1), { name: "WalkStopped" });
  stairs = real;
});

test("a walk outside of them is as before", opts, async () => {
  await load();
  fresh(LUMBRIDGE);
  assert.equal(await walkNear(new Tile(3212, 3424), 1), true);
  assert.equal(did.length, 0);
  assert.ok(same(walks.at(-1), { x: 3212, z: 3424, level: 0 }));
});

test("a solid object at the edge of the bot's own area is no reason to leave it", opts, async () => {
  await load();
  let edge = 0;
  for (const a of CUT_OFF_AREAS.filter((o) => o.out)) {
    const [x, z, level] = a.out.at;
    fresh({ x: a.out.stand[0], z: a.out.stand[1], level });
    if (cutOffArea({ x, z, level }) || !w.canReach(me, { x, z, level }, { adjacentOk: true, maxSteps: 4000 })) // in it, or in the middle of wide stairs
      continue;
    edge++;
    await walkNear(new Tile(x, z, level), 0);
    assert.equal(did.length, 0, `${x},${z},${level}`);
    assert.equal(cutOffArea(me), a, `${x},${z},${level}`);
  }
  assert.ok(edge > 10, String(edge));
});
