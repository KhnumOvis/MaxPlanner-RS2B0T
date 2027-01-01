// Throne of Miscellania: off the pier, from room to room through the right doors, and never down into the walled-in spot
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test, { beforeEach } from "node:test";
registerHooks({ load(url, context, next) {
  const res = next(url, context);
  return url.endsWith("/src/quests/throne.js") ? { ...res, source: `${Buffer.from(res.source)}
export { tomTravel, tomTalk, tomLeaveIslands, TOM_SPOUSES, TOM_COAL, TOM_MAPLES, TOM_KING, TOM_GHRIM, TOM_SIGRID, TOM_DERRIK, TOM_FLOWER_GIRL, TOM_SAILOR_HOME };` } : res;
} });

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const T = (x, z, l) => new Tile(x, z, l), at = (t) => `${t.x},${t.z},${t.level ?? 0}`;
const far = (a, b) => (a.level ?? 0) !== (b.level ?? 0) ? Infinity : Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
const SIDES = [[-1, 0], [0, 1], [1, 0], [0, -1]]; // by the way a door faces: west, north, east, south
let here, world, locs, people, clicks, talked, open;

const query = (rows) => ({
  name: (...names) => query(rows.filter((r) => names.includes(r.name))), action: (a) => query(rows.filter((r) => r.actions().includes(a))),
  where: (f) => query(rows.filter(f)), within: (d) => query(rows.filter((r) => far(r.tile(), here) <= d)),
  withinOf: (o, d) => query(rows.filter((r) => far(r.tile(), o) <= d)), results: () => rows, exists: () => rows.length > 0,
  nearest: () => rows.reduce((a, b) => !a || far(b.tile(), here) < far(a.tile(), here) ? b : a, null)
});
const walkTo = async (t, radius = 0) => {
  if (far(here, t) <= radius) // as in the client: near enough, whatever stands between
    return true;
  for (const p of world.way(here, (q) => at(q) === at(t)) ?? []) {
    here = p;
    if (far(here, t) <= radius)
      break;
  }
  return far(here, t) <= radius;
};
const loc = (id, name, x, z, level, turn = 0, op = "Open") => {
  const l = { id, name, x, z, level, turn };
  const actions = () => op !== "Open" ? [op].flat() : open.has(l) ? ["Close"] : ["Open"];
  return Object.assign(l, { tile: () => T(x, z, level), actions, interact: async (o) => {
    if (!actions().includes(o))
      return false;
    clicks.push(`${o} ${x},${z},${level}`);
    world.use(l, o);
    return true;
  } });
};
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, Tile, Game: { tile: () => here, inCombat: () => false, tick: () => 0 }, events: { on: () => () => 0 },
  Skills: { level: () => 60, effective: () => 60, hpFraction: () => 1 }, Inventory: { items: () => [], countById: () => 0, free: () => 9 },
  Equipment: { items: () => [] }, Bank: { isOpen: () => false }, Shop: { isOpen: () => false },
  Locs: { query: () => query(locs.filter((l) => l.level === here.level)) }, Npcs: { query: () => query(people.filter((n) => far(n.tile(), here) <= 14)) },
  ChatDialog: { isOpen: () => false, canContinue: () => false, options: () => [], texts: () => [] },
  Execution: { delayTicks: async () => {}, delayUntil: async (f) => Boolean(f()) },
  Reachability: { canReach: (t, o) => world.canReach(t, o), canStep: () => true, lineOfSight: () => false, walkable: () => true, probeable: () => true },
  DirectNavigator: { walkTo, walk: walkTo }, Traversal: { walkTo: async () => false, walkResilient: async () => false }
}, { get: (o, k) => k in o ? o[k] : new Proxy(() => undefined, { get: () => () => null }) });
const Q = await import("../src/quests/throne.js");
const bot = { log: () => {}, hasUrgentQmInterrupt: () => false, noteObservedProgress() {}, safeWalkNear: async (t, r) => far(here, t) <= r };
const F = { V: null, spouse: null };
const person = (npc, tile = npc.tile) => ({ id: npc.id, name: npc.name, tile: () => tile, actions: () => ["Talk-to"], interact: async () => {
  const p = world.way(here, (q) => far(q, tile) === 1 && (q.x === tile.x || q.z === tile.z) && world.step(q, tile));
  here = p?.at(-1) ?? here;
  talked = p ? npc.name : talked;
  return Boolean(p);
} });

// Open ground without walls, for the tests without the server's map
const plain = (reach = () => true) => ({
  way: (a, done) => {
    const spots = [a];
    for (let r = 1; r < 90; r++)
      for (let i = -r; i <= r; i++)
        for (const [x, z] of [[i, r], [i, -r], [r, i], [-r, i]])
          spots.push(T(a.x + x, a.z + z, a.level));
    const end = spots.find((t) => reach(t) && done(t));
    return end && [a, end];
  },
  step: () => true, canReach: (t) => far(here, t) <= 9 && reach(t), use: () => {}
});
beforeEach(() => { locs = []; people = []; clicks = []; talked = null; open = new Set(); world = plain(); });

test("off the ship the bot walks on, and does not stop on the pier", async () => {
  for (const x of [2578, 2579, 2580]) {
    here = T(x, 3845);
    const job = { data: {}, stage: "" };
    for (let i = 0; i < 4; i++)
      await Q.tomTravel(bot, job, Q.TOM_KING.tile, 3, "King Vargas", F);
    assert.ok(here.x < 2565, `from ${x}: ${at(here)}`);
  }
});
test("through an open door the bot goes into the room, not just near the one it looks for", async () => {
  here = T(2505, 3853, 1);
  for (let i = 0; i < 2; i++)
    await Q.tomTravel(bot, { data: {}, stage: "" }, Q.TOM_SPOUSES.brand.tile, 3, "Prince Brand", F);
  assert.ok(here.x <= 2504, at(here));
});
test("the north stairs are climbed down from the side that leads on, and the spot behind them is left at once", async () => {
  locs = [loc(1743, "Staircase", 2505, 3871, 1, 0, ["Climb", "Climb-up", "Climb-down"])];
  here = T(2506, 3873, 1);
  await Q.tomTravel(bot, { data: {}, stage: "" }, Q.TOM_FLOWER_GIRL.tile, 3, "Flower Girl", F);
  assert.equal(at(here), "2507,3872,1");
  assert.deepEqual(clicks, ["Climb-down 2505,3871,1"]);
  locs = [loc(1742, "Staircase", 2505, 3871, 0, 0, ["Climb-up"]), loc(1512, "Large door", 2506, 3869, 0, 3)];
  for (const leave of [() => Q.tomTravel(bot, { data: {}, stage: "" }, Q.TOM_COAL, 4, "coal", F), () => Q.tomLeaveIslands(bot, { data: {}, stage: "" })]) {
    here = T(2506, 3873);
    clicks = [];
    await leave();
    assert.deepEqual(clicks, ["Climb-up 2505,3871,0"]);
  }
});

const ROOT = process.env.CONTENT_ROOT;
test("on the server's map", { skip: (!ROOT || !existsSync(`${ROOT}/maps`)) && "no CONTENT_ROOT" }, async (t) => {
  const map = (await import("../scripts/world-map.mjs")).loadWorld(ROOT), N = (p) => map.node(p.x, p.z, p.level ?? 0);
  const DOORS = { 1512: "Large door", 4247: "Door", 4696: "Door", 4672: "Throne Room Door" };
  const STAIRS = { 1738: ["Climb-up"], 1740: ["Climb-down"], 1742: ["Climb-up"], 1743: ["Climb", "Climb-up", "Climb-down"] };
  const all = [39, 40].flatMap((mx) => {
    let part = "";
    return readFileSync(`${ROOT}/maps/m${mx}_60.jm2`, "utf8").split(/\r?\n/).flatMap((line) => {
      if (line.startsWith("===="))
        part = line.split(" ")[1];
      const m = part === "LOC" && /^([01]) (\d+) (\d+): (\d+)(?: \d+)?(?: (\d+))?/.exec(line), id = m && +m[4];
      if (!m || !(DOORS[id] || STAIRS[id]))
        return [];
      return [loc(id, DOORS[id] ?? "Staircase", mx * 64 + +m[2], 3840 + +m[3], +m[1], +(m[5] ?? 0), STAIRS[id] ?? "Open")];
    });
  });
  const doors = all.filter((l) => l.name.endsWith("oor"));
  const edge = (a, b) => a < b ? `${a}:${b}` : `${b}:${a}`;
  // An open door leaves its own edge free and stands across the next one
  let free, shut, steps, near;
  const known = new Map(); // what was worked out, by the doors that stand open
  const swing = () => {
    const key = doors.map((d) => open.has(d) ? 1 : 0).join("");
    if (!known.has(key))
      known.set(key, [new Map(), new Map()]);
    [steps, near] = known.get(key);
    free = new Set(); shut = new Set();
    for (const d of open) {
      const [dx, dz] = SIDES[d.turn], [ex, ez] = SIDES[(d.turn + 1) & 3], b = map.node(d.x + dx, d.z + dz, d.level);
      free.add(edge(N(d), b));
      shut.add(edge(b, map.node(d.x + dx + ex, d.z + dz + ez, d.level)));
    }
  };
  const bare = new Map();
  const flat = (n) => {
    if (!bare.has(n)) {
      const a = map.tile(n);
      bare.set(n, new Set(map.nextTo(n).filter(([m, cost]) => cost === 1 && far(map.tile(m), a) === 1).map(([m]) => m)));
    }
    return bare.get(n);
  };
  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]; // in the client's order
  const next = (n) => {
    if (!steps.has(n)) {
      const { x, z, level } = map.tile(n);
      const side = (x0, z0, dx, dz) => {
        const a = map.node(x0, z0, level), b = map.node(x0 + dx, z0 + dz, level);
        return !shut.has(edge(a, b)) && (flat(a).has(b) || free.has(edge(a, b)));
      };
      steps.set(n, DIRS.filter(([dx, dz]) => dx && dz
        ? flat(n).has(map.node(x + dx, z + dz, level)) && side(x, z, dx, 0) && side(x, z, 0, dz) && side(x + dx, z, 0, dz) && side(x, z + dz, dx, 0)
        : side(x, z, dx, dz)).map(([dx, dz]) => map.node(x + dx, z + dz, level)));
    }
    return steps.get(n);
  };
  const flood = (start, most = Infinity, done = () => false) => {
    const from = new Map([[start, -1]]);
    let i = 0;
    for (const n of from.keys()) {
      if (i++ >= most || done(n))
        break;
      for (const m of next(n))
        if (!from.has(m))
          from.set(m, n);
    }
    return from;
  };
  const tileOf = (n) => { const p = map.tile(n); return T(p.x, p.z, p.level); };
  const CLIENT_REACH = 400;
  // Asked many times from one spot: worked out once, until a door moves
  const around = (n) => {
    if (!near.has(n))
      near.set(n, flood(n, CLIENT_REACH));
    return near.get(n);
  };
  const real = {
    way: (a, done) => {
      let end = -1;
      const from = flood(N(a), Infinity, (n) => done(tileOf(n)) && (end = n, true)), way = [];
      for (let k = end; k !== -1; k = from.get(k))
        way.unshift(tileOf(k));
      return end === -1 ? null : way;
    },
    step: (a, b) => next(N(a)).includes(N(b)),
    canReach: (p, { adjacentOk = false } = {}) => {
      const from = around(N(here));
      return from.has(N(p)) || (adjacentOk && SIDES.some(([dx, dz]) => {
        const n = map.node(p.x + dx, p.z + dz, p.level ?? 0);
        return from.has(n) && (!map.free(N(p)) || next(n).includes(N(p)));
      }));
    },
    use: (l, op) => {
      const [dx, dz] = SIDES[l.turn], size = STAIRS[l.id] && l.id !== 1740 ? 2 : 1;
      const beside = (p) => l.id === 1740 ? at(p) === at(T(l.x + 1, l.z, l.level))
        : STAIRS[l.id] ? (p.x >= l.x && p.x < l.x + size) !== (p.z >= l.z && p.z < l.z + size) && far(p, T(Math.min(Math.max(p.x, l.x), l.x + size - 1), Math.min(Math.max(p.z, l.z), l.z + size - 1), l.level)) === 1
          : at(p) === at(l) || at(p) === at(T(l.x + dx, l.z + dz, l.level));
      const way = real.way(here, beside);
      if (!way)
        return;
      here = way.at(-1);
      if (l.id === 4672) // lets one through and is shut again
        here = at(here) === at(l) ? T(l.x + dx, l.z + dz, 1) : T(l.x, l.z, 1);
      else if (op === "Open") {
        open.add(l);
        swing();
      } else if (l.id === 1742)
        here = T(l.x + [2, 0, -1, 1][l.turn], l.z + [0, -1, 1, 2][l.turn], 1);
      else if (l.id === 1738)
        here = T(2615, 3867, 1);
      else if (l.id === 1740)
        here = T(2614, 3866, 0);
      else
        here = T(here.x, here.z, here.level + (op === "Climb-up" ? 1 : -1));
      assert.ok(map.free(N(here)), `${op} leads into a wall at ${at(here)}`);
    }
  };
  swing();
  const STARTS = { pier: [2580, 3845], yard: [2514, 3866], coal: [2528, 3890], entrance: [2508, 3860], hall: [2503, 3855], "south stairs": [2506, 3850],
    "north stairs": [2507, 3871], "walled-in spot": [2506, 3873], "west room": [2500, 3867], throne: [2501, 3861, 1], Brand: [2502, 3850, 1], Astrid: [2502, 3870, 1],
    "south stairs up": [2504, 3849, 1], "north stairs up": [2507, 3872, 1], smithy: [2551, 3896], Etceteria: [2605, 3875], passage: [2610, 3868],
    "Etceteria stairs": [2614, 3866], "Etceteria stairs up": [2615, 3867, 1], Sigrid: [2612, 3875, 1], "north room": [2613, 3883] };
  // The corners of each room: all doors shut, its furthest tiles
  const starts = Object.entries(STARTS).flatMap(([name, [x, z, l]]) => {
    const room = [...flood(N(T(x, z, l))).keys()].map(tileOf);
    const ends = room.length > 1000 ? [T(x, z, l)] : [...new Set([0, 1, 2, 3].map((k) => room.reduce((a, b) => (b.x * SIDES[k][0] + b.z * SIDES[k][1]) > (a.x * SIDES[k][0] + a.z * SIDES[k][1]) ? b : a)))];
    return ends.map((from) => ({ name, from }));
  });
  const everyone = [Q.TOM_KING, Q.TOM_GHRIM, Q.TOM_SIGRID, Q.TOM_DERRIK, Q.TOM_FLOWER_GIRL, Q.TOM_SAILOR_HOME, Q.TOM_SPOUSES.astrid, Q.TOM_SPOUSES.brand];
  const trip = async (from, { npc, tile, radius }, ajar, seenAt) => {
    world = real; locs = all; here = from; talked = null;
    open = new Set(ajar);
    swing();
    people = everyone.map((n) => person(n, n === npc ? seenAt : n.tile));
    const job = { data: {}, stage: "" };
    for (let i = 0; i < 30; i++) {
      if (npc ? (await Q.tomTalk(bot, job, npc, [], F), talked === npc.name) : await Q.tomTravel(bot, job, tile, radius, "", F) === true)
        return null;
    }
    return at(here);
  };
  const everywhere = async (goals, ajar) => {
    for (const { name, from } of starts)
      for (const goal of goals)
        assert.equal(await trip(from, goal, ajar, goal.at ?? goal.npc?.tile), null, `${name} ${at(from)} to ${goal.npc?.name ?? at(goal.tile)}`);
  };
  const places = [{ tile: Q.TOM_COAL, radius: 4 }, { tile: Q.TOM_MAPLES, radius: 4 }, { tile: Q.TOM_SPOUSES.brand.stand, radius: 0 }, { tile: Q.TOM_SPOUSES.astrid.stand, radius: 0 }];
  const standing = doors.filter((d) => d.id !== 4672);
  await t.test("with every door shut the bot gets to everyone", () => everywhere(everyone.map((npc) => ({ npc })), []));
  await t.test("and to the coal, the maples and the bedrooms", () => everywhere(places, []));
  await t.test("with every door open it does too", () => everywhere([...everyone.filter((n) => n !== Q.TOM_DERRIK).map((npc) => ({ npc })), ...places], standing));
  await t.test("Queen Sigrid is found in the passage and the rooms beside hers", () =>
    everywhere([[2610, 3880], [2609, 3873], [2613, 3882], [2617, 3874]].map(([x, z]) => ({ npc: Q.TOM_SIGRID, at: T(x, z, 1) })), []));
});
