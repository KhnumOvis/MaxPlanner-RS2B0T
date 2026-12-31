// Monkey Madness: ways past the guards who jail us, and the way home while there is still food. The village is the server's own
// map (mm-village.json: two hex digits per tile for the steps in STEPS, and what Dugopul sees from where he can stand).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
registerHooks({ load(url, context, next) {
  const res = next(url, context);
  return url.endsWith("/src/quests/monkeymadness.js") ? { ...res, source: `${Buffer.from(res.source)}`.replace("await questPrepCombatAtBank(", "await globalThis.prep(") + `\nexport { mkyWalkVillage, mkyTunnel, mkyToVillage, mkyPack, MKY_NODES, MKY_GARKOR, MKY_BRIDGE, MKY_DUNGEON };\n` } : res;
} });

const map = JSON.parse(readFileSync(new URL("./mm-village.json", import.meta.url)));
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
for (const s of map.sight.from)
  s.at = new Tile(...s.at);
const key = (t) => `${t.x},${t.z}`;
const STEPS = ["1,0", "-1,0", "0,1", "0,-1", "1,1", "1,-1", "-1,1", "-1,-1"];
const canStep = (a, b) => {
  const at = (a.x - map.x) * 2;
  const bits = at < 0 ? 0 : parseInt(map.step[a.z - map.z]?.slice(at, at + 2) || "0", 16);
  return (bits >> STEPS.indexOf(`${b.x - a.x},${b.z - a.z}`) & 1) > 0;
};
const looks = (rows, t) => rows[t.z - map.sight.z]?.[t.x - map.sight.x] === "x";
const byElder = (t) => [[2798, 2760], [2801, 2757]].some(([x, z]) => t.x >= x - 1 && t.x <= x + 2 && t.z >= z - 1 && t.z <= z + 2);
const near = (a, b, r) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)) <= r;

let here, trail, stops, spot = null, hp = 1, prayer = 40, energy = 100, food = 16, pack = [], log = [], locs = [], guards = [];
// The shortest way, as the client walks it: straight steps first.
const way = (goal, radius) => {
  const from = new Map([[key(here), null]]), queue = [here];
  for (const at of queue) {
    if (near(at, goal, radius)) {
      const path = [];
      for (let t = at; t !== here; t = from.get(key(t)))
        path.unshift(t);
      return path;
    }
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const next = new Tile(at.x + dx, at.z + dz);
      if (!from.has(key(next)) && canStep(at, next)) {
        from.set(key(next), at);
        queue.push(next);
      }
    }
  }
  return null;
};
let clicked = null, ticks = 0, onTick = () => {};
const go = (goal, radius, steps = 999) => {
  const path = way(goal, radius);
  for (const t of (path ?? []).slice(0, steps)) {
    here = t;
    trail.push(t);
  }
  return !!path;
};
const dugopul = { id: 1429, name: "Dugopul", size: 1, tile: () => spot.at, networkTile: () => spot.at, actions: () => [] };
const query = (rows) => ({ where: (f) => query(rows.filter(f)), name: (...n) => query(rows.filter((r) => n.includes(r.name))), action: (a) => query(rows.filter((r) => r.actions().includes(a))), within: () => query(rows), withinOf: () => query(rows),
  nearest: () => rows[0] ?? null, results: () => rows, exists: () => rows.length > 0 });
const closed = { isOpen: () => false };
globalThis.MAXPLANNER_UNTESTED_QUESTS = true;
globalThis.__rs2b0t = {
  apiVersion: 1, Tile, events: { on: () => () => {} }, reader: { modals: () => ({ main: -1 }) },
  Inventory: { items: () => pack, countById: (id) => pack.filter((i) => i.id === id).length, free: () => 5 }, Equipment: { items: () => [] },
  Prayer: { points: () => prayer, available: () => true, active: () => false, set: async () => {}, full: () => true },
  Skills: { level: () => 60, effective: () => 60, hpFraction: () => hp, xp: () => 0 },
  Game: { tile: () => here, inCombat: () => false, tick: () => ticks, energy: () => energy, runEnabled: () => energy > 0, autoRetaliateOn: () => false },
  Npcs: { query: () => query([...(spot ? [dugopul] : []), ...guards]) }, Locs: { query: () => query(locs) }, GroundItems: { query: () => query([]) },
  ChatDialog: { ...closed, canContinue: () => false, texts: () => [], options: () => [] }, Shop: closed, Bank: closed,
  Reachability: { canReach: () => true, canStep, lineOfSight: (from, to) => looks(map.sight.from.find((s) => near(s.at, from, 0)).rows, to) },
  Traversal: { walkResilient: async (t, o) => go(t, o?.radius ?? 0) },
  DirectNavigator: { walkTo: async (t, r = 0) => go(t, r), walk: async (t) => { clicked = t; return true; } },
  Execution: { delayTicks: async (n = 1) => { ticks += n; onTick(); if (clicked) go(clicked, 0, 2 * n); stops.push(here); }, delayUntil: async (f) => f() }
};
const { mkyWalkVillage, mkyTunnel, mkyToVillage, mkyPack, MKY_NODES, MKY_GARKOR, MKY_BRIDGE, MKY_DUNGEON, MONKEY_MADNESS_QUEST } = await import("../src/quests/monkeymadness.js");
const bot = { log: (m) => log.push(m), hasUrgentQmInterrupt: () => false, noteObservedProgress() {}, heldFood: () => null, foodInPack: () => food, foodCount: () => food + 100, cachedBankOnly: new Map([[379, 100]]), recordError(k, e) { throw e; },
  liveQuestStatusByAioId: () => "in_progress", bestAnyTeleportFor: () => null, isQuestConfirmedComplete: () => true };
const reset = (at) => { here = new Tile(...at); trail = []; stops = []; clicked = null; spot = null; ticks = 0; onTick = () => {}; hp = 1; prayer = 40; energy = 100; food = 16; pack = []; log = []; locs = []; guards = []; };
// Ticks from the first look to the foot of the bridge. He looks once a tick, at where a runner has got to: two steps on.
const inSight = (s) => {
  const all = stops.length ? stops : trail.filter((_, i) => i % 2);
  const foot = all.findIndex((t) => near(t, MKY_BRIDGE, 1));
  const at = foot < 0 ? all : all.slice(0, foot + 1);
  const first = at.findIndex((t) => looks(s.rows, t));
  return first < 0 ? 0 : at.length - first;
};
const travel = async (dest) => { for (let i = 0; i < 60; i++) if (await mkyWalkVillage(bot, dest, "there")) return true; return false; };

test("the way to Garkor from the jail and the warehouse touches no elder guard and is out of Dugopul's sight", async () => {
  for (const at of [[2771, 2796], [2764, 2763], [2784, 2761]]) {
    reset(at);
    assert.ok(await travel(MKY_GARKOR), `stuck from ${at}`);
    assert.deepEqual(trail.filter(byElder).map(key), [], "beside an elder guard");
    assert.deepEqual(trail.filter((t) => looks(map.sight.any, t)).map(key), [], "in Dugopul's sight");
  }
});
test("every path between two village nodes can be walked and stays away from the elder guards", async () => {
  for (const [from, node] of MKY_NODES)
    for (const to of node.next) {
      if (![node.tile, MKY_NODES.get(to).tile].every((t) => t.x >= map.x + 8 && t.z <= 2800))
        continue; // beyond the map kept for this test
      reset([node.tile.x, node.tile.z]);
      assert.ok(go(MKY_NODES.get(to).tile, 0), `${from} to ${to}`);
      assert.deepEqual(trail.filter(byElder).map(key), [], `${from} to ${to}`);
    }
});
test("to the bridge from the west, wherever Dugopul stands: never by an elder guard, and at most seven ticks in his sight", async () => {
  for (const s of map.sight.from) {
    reset([2774, 2763]);
    spot = s;
    assert.ok(await travel(MKY_BRIDGE), `stuck, Dugopul at ${key(s.at)}: ${trail.slice(-60).map(key).join(" ")}`);
    assert.deepEqual(trail.filter(byElder).map(key), [], "beside an elder guard");
    assert.ok(inSight(s) <= 7, `${inSight(s)} ticks, Dugopul at ${key(s.at)}: ${trail.map(key).join(" ")}`);
  }
});
test("from Garkor to the bridge, wherever Dugopul stands: round the king's house rather than long in his sight", async () => {
  for (const s of map.sight.from) {
    reset([2805, 2762]);
    spot = s;
    assert.ok(await travel(MKY_BRIDGE), `stuck, Dugopul at ${key(s.at)}`);
    assert.ok(ticks < 80, `${ticks} ticks`);
    assert.deepEqual(trail.filter(byElder).map(key), [], "beside an elder guard");
    assert.ok(inSight(s) <= 7, `${inSight(s)} ticks, Dugopul at ${key(s.at)}: ${trail.map(key).join(" ")}`);
  }
});
test("without run energy: rests out of Dugopul's sight before the run, but not for ever", async () => {
  for (const [at, back] of [[[2784, 2761], 0.2], [[2784, 2761], 0]]) {
    reset(at);
    spot = map.sight.from[1];
    energy = 0;
    onTick = () => { if (energy < 10) assert.equal(back ? trail.length : 0, 0, "left without breath"); energy += back; };
    assert.ok(await travel(MKY_BRIDGE), "never left");
    assert.ok(ticks > 30 && ticks < 330, `${ticks} ticks`);
  }
});
test("before a long run past Dugopul: waits out of his sight, goes when he has moved, and does not wait for ever", async () => {
  const bad = map.sight.from[1], good = map.sight.from[2]; // 13 steps in sight and none
  for (const moves of [true, false]) {
    reset([2791, 2748]);
    spot = bad;
    onTick = () => { if (ticks < 9) assert.equal(trail.length, 0, "left too early"); if (moves && ticks === 9) spot = good; };
    assert.ok(await travel(MKY_BRIDGE), "never left");
    assert.ok(inSight(spot) <= (moves ? 0 : 7), `${inSight(spot)} ticks in sight`);
    assert.ok(ticks < 60, `${ticks} ticks`);
  }
});
test("home for more: from village and cell with five food left, from the beach with nine or too few prayer doses; bananas do not count", async () => {
  // a teleport shows that the way home was taken
  const step = async (at, left, atHome = 100, pots = 4, tele = true, data = {}) => {
    reset(at);
    food = left;
    pack = [{ id: 1759 }, ...Array(pots).fill({ id: 2434 }), ...Array(5).fill({ id: 1963 })];
    let home = 0;
    const job = { data: { packedFor: "atoll", given: { 2357: true, 3183: true }, ...data }, journalText: "chapter 2 some kind of", progress: 2 };
    const b = { ...bot, foodInPack: () => food + 5, foodCount: () => food + 5 + atHome, cachedBankOnly: new Map([[379, 100], [2434, 4]]), bestAnyTeleportFor: () => tele ? { kind: "spell", spellKey: "camelot" } : null, castSpellbookTeleport: async () => { home++; return true; } };
    await MONKEY_MADNESS_QUEST.step(b, job).catch((e) => log.push(String(e)));
    return home > 0 || !!job.data.retreat;
  };
  assert.equal(await step([2774, 2763], 5), true, "village, 5");
  assert.equal(await step([2771, 2793], 5), true, "cell, 5");
  assert.equal(await step([2774, 2763], 5, 0), false, "village, nothing at home");
  assert.equal(await step([2774, 2763], 6), false, "village, 6");
  assert.equal(await step([2802, 2707], 9), true, "beach, 9");
  assert.equal(await step([2802, 2707], 11), false, "beach, 11 and a teleport");
  assert.equal(await step([2802, 2707], 11, 100, 4, false), true, "beach, 11 and the way back on foot");
  assert.equal(await step([2802, 2707], 16), false, "beach, all there");
  assert.equal(await step([2802, 2707], 16, 100, 2, true), false, "beach, two potions and a teleport");
  assert.equal(await step([2802, 2707], 16, 100, 2, false), true, "beach, two potions and the way back on foot");
  assert.equal(await step([2802, 2707], 9, 100, 2, false, { freshKit: true }), false, "beach, straight from the bank with a full pack");
  assert.equal(await step([2774, 2763], 5, 100, 4, true, { freshKit: true }), true, "village, long since left the bank");
});
test("in the dungeon: back from the first half with five left, on from the second", async () => {
  for (const [i, turns] of [[4, true], [30, false]]) {
    reset([MKY_DUNGEON[i].x, MKY_DUNGEON[i].z]);
    food = 5;
    pack = Array(4).fill({ id: 2434 });
    const job = { data: {} };
    await mkyTunnel(bot, job, "Zooknock");
    assert.equal(!!job.data.retreat, turns, `node ${i}`);
  }
});
test("with the bank not seen yet the bot goes home on a guess only once", async () => {
  for (const [went, turns] of [[false, true], [true, false]]) {
    reset([MKY_DUNGEON[4].x, MKY_DUNGEON[4].z]);
    food = 5;
    pack = Array(4).fill({ id: 2434 });
    const job = { data: { wentUnseen: went } };
    await mkyTunnel({ ...bot, cachedBankOnly: new Map() }, job, "Zooknock");
    assert.equal(!!job.data.retreat, turns);
  }
});
test("on the way to the archers of the ravine prayer comes back first", async () => {
  for (const [points, drinks] of [[0, 1], [40, 0]]) {
    reset([2802, 2707]);
    prayer = points;
    let drunk = 0;
    pack = [{ id: 2434, interact: async () => { drunk++; prayer = 43; return true; } }];
    await mkyToVillage(bot, { data: {} });
    assert.equal(drunk, drinks, `${points} points`);
  }
});
test("packing at home: off with full health and prayer and full potions, bananas not taken for food, and a second list once the bank was seen", async () => {
  let asked;
  const home = new Map([[379, 100], [2434, 4], [1759, 5], [2357, 5]]);
  const eaten = [];
  const pack5 = () => [...Array(5).fill({ id: 1963 }), { id: 2434 }, { id: 139, interact: async () => { eaten.push("dose"); prayer = 43; return true; } }];
  globalThis.prep = async (b, o) => { asked = o; b.cachedBankOnly = home; return "ready"; };
  const run = async (b) => { const job = { data: {} }; await mkyPack({ ...bot, foodInPack: () => food + 5, foodCount: () => food + 105, ...b }, job, { chapter: 2, given: { bones: true, bar: true, talisman: true } }, "atoll"); return job.data; };
  reset([2445, 3425]);
  pack = [...pack5(), { id: 1759 }, { id: 2357 }];
  const owned = { cachedBankOnly: home, heldFood: () => ({ id: 379, name: "Lobster", interact: async () => { eaten.push("food"); hp = 1; return true; } }) };
  assert.equal((await run({ ...owned, cachedBankOnly: new Map() })).freshKit, undefined, "packed by a list from before the bank was seen");
  assert.equal((await run(owned)).freshKit, true);
  assert.equal(asked.optionalFood, 21, "sixteen beside the bananas");
  assert.ok(!asked.keepIds.includes(139) && !asked.keepIds.includes(2434), "part-drunk potions keep the slots of full ones");
  prayer = 5;
  assert.equal((await run(owned)).freshKit, undefined, "off without prayer");
  assert.equal((await run(owned)).freshKit, true);
  assert.deepEqual(eaten, ["dose"]);
  hp = 0.6;
  assert.equal((await run(owned)).freshKit, undefined, "off with 60% health");
});
test("once Dugopul has called, up the bridge only when his guards stand below or never came; unseen at once", async () => {
  for (const [from, come, after] of [[1, 9, 9], [1, null, 14], [2, null, 0]]) {
    reset([2791, 2748]);
    spot = map.sight.from[from];
    let seen = null, up = null;
    onTick = () => {
      if (seen === null && looks(spot.rows, here))
        seen = ticks;
      if (come && seen !== null && ticks - seen >= come)
        guards = [{ id: 1, name: "Uodai", tile: () => new Tile(2795, 2742), actions: () => ["Attack"] }];
    };
    locs = [{ id: 4743, name: "Ladder", tile: () => new Tile(2803, 2734), actions: () => ["Climb-up"], interact: async () => { up ??= ticks; here = new Tile(2803, 2733, 2); clicked = null; return true; } }];
    await travel(MKY_BRIDGE);
    assert.ok(up !== null, "never climbed");
    if (after)
      assert.ok(up - seen >= after - 1 && up - seen <= after + 3, `up ${up - seen} ticks after the call, guards after ${come}`);
    else
      assert.ok(up < 25, `unseen, but waited: ${up}`);
  }
});
test("as a monkey to the king's door from every tile around Garkor", async () => {
  const door = new Tile(2801, 2756);
  for (const at of [[2805, 2762], [2805, 2763], [2806, 2763], [2806, 2764], [2805, 2768], [2774, 2763]]) {
    reset(at);
    let there = false;
    for (let i = 0; i < 12 && !there; i++)
      there = await mkyWalkVillage(bot, door, "the king's door");
    assert.ok(there, `stuck from ${at} at ${key(here)}`);
  }
});
test("just west of the graveyard: up to its edge and then past Dugopul, not straight through", async () => {
  for (const at of [[2780, 2762], [2781, 2763]]) {
    reset(at);
    spot = map.sight.from[1];
    assert.ok(await travel(MKY_BRIDGE));
    assert.deepEqual(trail.filter(byElder).map(key), [], "beside an elder guard");
    assert.ok(inSight(spot) <= 7, `${inSight(spot)} ticks in sight`);
  }
});
