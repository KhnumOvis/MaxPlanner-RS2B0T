// A long walk gets the time it needs, and goes by the crossings on its way, so that the client never takes a detour for being stuck
import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { existsSync, readFileSync } from "node:fs";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
let here, calls, answer, reach;
const WITH_TELES = { useTeleportCatalog: true };
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, Tile, NAV_WITH_TELES: WITH_TELES, Game: { tile: () => here }, events: { on: () => () => 0 }, Reachability: { canReach: () => reach },
  Traversal: {
    walkResilient: async (t, o) => { calls.push({ how: "resilient", at: `${t.x},${t.z}`, ...o }); return answer(t, o); },
    walkTo: async (t, o) => { calls.push({ how: "to", at: `${t.x},${t.z}`, ...o }); return answer(t, o); }
  }
}, { get: (o, k) => k in o ? o[k] : new Proxy(() => undefined, { get: () => () => null }) });

const { walkNear, setWalkStop, setWwmWalkBlocked, isSameSideOfMountain, isKaramjaTile } = await import("../src/core/abiHelpers.js");
const { walkLimitMs, walkStops, WALK_PARTS } = await import("../src/services/navigation/longWalks.js");
const { walkTilesAtMost } = await import("../src/services/navigation/bankDistance.js");
const T = (x, z, l) => new Tile(x, z, l), names = (l) => l.map((t) => `${t.x},${t.z}`);
const VARROCK = T(3254, 3420), CANIFIS = T(3511, 3480), GIVEN = { radius: 2 };
const arrive = async (t) => { here = T(t.x, t.z, t.level); return true; };
beforeEach(() => { here = VARROCK; calls = []; reach = true; answer = arrive; setWalkStop(null); setWwmWalkBlocked(true); });

test("the limit grows with the way, from one minute up to ten", () => {
  assert.equal(walkLimitMs(T(3200, 3200), T(3210, 3205)), 60000);
  assert.equal(walkLimitMs(T(3254, 3420), T(3254, 3440)), 60000);
  assert.equal(walkLimitMs(T(3254, 3420), T(3254, 3445)), 150000, "may be behind a river");
  const far = walkLimitMs(VARROCK, T(3093, 3243));
  assert.ok(far > 200 * 600 && far < 10 * 60000, `${far}`);
  assert.ok(walkLimitMs(VARROCK, CANIFIS) > 300 * 600);
  assert.ok(walkLimitMs(T(3253, 3266), T(2852, 2954)) <= 600000);
  assert.equal(walkLimitMs(null, VARROCK), 60000);
  assert.equal(walkLimitMs(VARROCK, null), 60000);
  assert.ok(walkLimitMs(T(40, 40), T(40, 500)) > 460 * 600, "off the table: twice the straight line");
});
test("the stops are the crossings in their order, both ways, and none within one part", () => {
  assert.deepEqual(names(walkStops(VARROCK, CANIFIS)), ["3405,3506", "3440,9887"]);
  assert.deepEqual(names(walkStops(CANIFIS, VARROCK)), ["3423,3485", "3405,9906"]);
  assert.deepEqual(names(walkStops(T(3420, 9890), CANIFIS)), ["3440,9887"]);
  assert.deepEqual(names(walkStops(CANIFIS, T(2906, 9804))), ["3423,3485", "3405,9906", "2884,3398"]);
  for (const [a, b] of [[VARROCK, T(3093, 3243)], [CANIFIS, T(3481, 3278)], [T(2906, 9804), T(2890, 9800)], [null, VARROCK]])
    assert.deepEqual(walkStops(a, b), []);
});
test("walkNear goes by the stops and ends at the goal", async () => {
  assert.equal(await walkNear(CANIFIS, 2), true);
  assert.deepEqual(calls.map((c) => c.at), ["3405,3506", "3440,9887", "3511,3480"]);
  assert.deepEqual(calls.map((c) => c.radius), [3, 3, 2]);
  assert.ok(calls.every((c) => c.attempts === 4 && c.timeoutMs >= 60000 && c.avoidZones.length > 0));
});
test("a stop that is reached already is left out, one that is not reached is no failure", async () => {
  here = T(3406, 3505);
  await walkNear(CANIFIS, 2);
  assert.deepEqual(calls.map((c) => c.at), ["3440,9887", "3511,3480"]);
  here = VARROCK; calls = [];
  answer = async (t) => t.x === 3511 && arrive(t);
  assert.equal(await walkNear(CANIFIS, 2), true);
  assert.deepEqual(calls.map((c) => c.at), ["3405,3506", "3511,3480"]);
  calls = []; here = VARROCK; answer = async () => false;
  assert.equal(await walkNear(CANIFIS, 2), false);
});
test("with teleports the client finds its own way, and a short leg stays a short leg", async () => {
  setWwmWalkBlocked(false);
  await walkNear(CANIFIS, 2, true);
  assert.deepEqual(calls.map((c) => [c.at, c.useTeleportCatalog]), [["3511,3480", true]]);
  here = VARROCK; calls = [];
  await walkNear(CANIFIS, 2, false, 8000);
  assert.deepEqual(calls.map((c) => [c.how, c.at, c.timeoutMs]), [["to", "3511,3480", 8000]]);
});
test("a walk that the player breaks off ends at the stop it was on", async () => {
  let stop = false;
  setWalkStop(() => stop);
  answer = async (t) => { stop = true; return arrive(t); };
  await assert.rejects(walkNear(CANIFIS, 2), { name: "WalkStopped" });
  assert.equal(calls.length, 1);
});
test("an error of the client: once more with the plain options, a stopped script passes on", async () => {
  setWwmWalkBlocked(false);
  answer = async (t, o) => { if (o.useTeleportCatalog) throw new Error("option"); return arrive(t); };
  assert.equal(await walkNear(T(3093, 3243), 2, true), true);
  assert.equal(calls.length, 2);
  here = VARROCK; answer = async () => { throw Object.assign(new Error("x"), { name: "ScriptAborted" }); };
  await assert.rejects(walkNear(T(3093, 3243), 2), { name: "ScriptAborted" });
});

const ROOT = process.env.CONTENT_ROOT;
test("on the server's map", { skip: (!ROOT || !existsSync(`${ROOT}/maps`)) && "no CONTENT_ROOT" }, async (t) => {
  const { loadWorld } = await import("../scripts/world-map.mjs"), { BANK_STANDS, avoided } = await import("../scripts/build-bank-distances.mjs");
  const world = loadWorld(ROOT), avoid = { avoid: avoided }, flat = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
  const nearer = (a, b) => (a.level === b.level ? 0 : 1e6) + flat(a, b);
  const banks = BANK_STANDS.filter(([key]) => !/zanaris|gnomeSouth|shilo|legends/.test(key)).map(([, x, z, level = 0]) => T(x, z, level));
  const places = new Map();
  for (const f of ["world", "shops", "quests", "supplies", "combat"])
    for (const [, x, z, l] of readFileSync(new URL(`../src/data/${f}.js`, import.meta.url), "utf8").matchAll(/\b(?:\w*Tile|\w*[aA]t)\((\d{4}), ?(\d{4,5})(?:, ?(\d))?\)/g))
      if (!places.has(`${x >> 5}_${z >> 5}`))
        places.set(`${x >> 5}_${z >> 5}`, T(+x, +z, +(l ?? 0)));
  const old = { walks: 0, stuck: 0 }, now = { walks: 0, stuck: 0 }, bad = [], missed = [], short = [];

  // The client's rule: a walk whose time is over has to be nearer in a straight line than ever before. Returns how often it is not.
  const stuck = (way, goal, ticks) => {
    let best = nearer(way[0], goal), n = 0;
    for (let i = ticks; i < way.length - 1; i += ticks) {
      const d = nearer(way[i], goal);
      if (d >= best)
        n++;
      best = Math.min(best, d);
    }
    return n;
  };
  const walk = (from, goal, dist) => {
    const s = world.standsAt(from).filter((n) => dist[n] > 100).sort((a, b) => dist[a] - dist[b])[0];
    if (s === undefined || dist[s] > 900 || !(isKaramjaTile(from) || isKaramjaTile(goal) || isSameSideOfMountain(from, goal)))
      return;
    const way = world.wayFrom(s, dist).map(world.tile), label = `${from.x},${from.z} -> ${goal.x},${goal.z}`;
    old.walks++, now.walks++;
    old.stuck += stuck(way, goal, 100) > 0;
    const most = walkTilesAtMost(from, goal);
    if (most !== null && most < dist[s] * 0.8 - 40)
      short.push(`${label}: ${most} of ${dist[s]}`);
    let at = 0, n = 0;
    for (const stop of walkStops(way[0], goal)) {
      const i = way.findIndex((p, k) => k >= at && p.level === stop.level && flat(p, stop) <= 6);
      if (i < 0) {
        missed.push(`${label}: not by ${stop.x},${stop.z}`);
        break;
      }
      n += stuck(way.slice(at, i + 1), stop, Math.floor(walkLimitMs(way[at], stop) / 600));
      at = i;
    }
    n += stuck(way.slice(at), goal, Math.floor(walkLimitMs(way[at], goal) / 600));
    if (n) {
      now.stuck++;
      bad.push(label);
    }
  };
  const all = [...places.values()].filter((p) => world.standsAt(p).length);
  for (const bank of banks) {
    const dist = world.walkTo(bank, avoid);
    for (const p of all)
      walk(p, bank, dist);
  }
  // And the other way: to every place in one of the parts, and to every third of the others
  all.filter((p, i) => i % 3 === 0 || walkStops(VARROCK, p).length).forEach((p) => {
    const dist = world.walkTo(p, avoid);
    for (const bank of banks)
      walk(bank, p, dist);
  });
  t.diagnostic(`taken for stuck on ${old.stuck} of ${old.walks} walks before, ${now.stuck} now`);
  await t.test("hardly any detour is taken for being stuck any more", () => {
    assert.ok(old.walks > 1500 && old.stuck > 200, `${old.stuck} of ${old.walks}`);
    assert.ok(bad.length <= now.walks * 0.002, bad.join("\n"));
  });
  await t.test("every stop lies on the shortest way", () => assert.deepEqual(missed, []));
  // A piece of the map that a wall or river cuts in two has one value for both halves
  await t.test("the estimate is hardly ever too short", () => assert.ok(short.length <= now.walks * 0.015, short.join("\n")));
  await t.test("the tiles on both sides of a crossing can be stood on", () => {
    for (const p of WALK_PARTS)
      for (const tile of [p.out, p.in])
        assert.ok(world.free(world.node(tile.x, tile.z, tile.level)), `${p.name} ${tile.x},${tile.z}`);
  });
});
