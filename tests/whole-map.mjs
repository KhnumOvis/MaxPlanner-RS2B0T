// The whole map of the server: the bot's own door code goes both ways through every door, no place is without a way back, and
// every tile the code names can be reached. What is known and fine is in scripts/data/whole-map.json (see scripts/whole-map.mjs).
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const DIRS = [[-1, 0, 2], [1, 0, 8], [0, -1, 1], [0, 1, 4], [-1, -1, 19], [1, -1, 137], [-1, 1, 38], [1, 1, 76]];
const T = (t) => ({ x: t.x, z: t.z, level: t.level ?? 0 });
let w = null, me = null, clock = 1e9;
const realNow = Date.now;
const query = () => {
  const tests = [];
  let from = me, radius = 52;
  const gap = (t) => Math.max(Math.abs(t.x - from.x), Math.abs(t.z - from.z));
  const look = () => [...w.doors.values()].filter((d) => d.level === from.level && gap(w.where(d)) <= radius).map((d) => {
    const at = w.where(d), ops = [d.open ? "Close" : "Open"];
    return { name: d.name, id: d.id, tile: () => new Tile(at.x, at.z, at.level), actions: () => ops, interact: async (op) => ops.includes(op) && (me = w.click(d, me), true) };
  }).filter((l) => tests.every((f) => f(l)));
  const q = {
    where(f) { tests.push(f); return q; }, withinOf(t, r) { from = T(t); radius = r; return q; },
    results: look, nearest: () => look().sort((a, b) => gap(a.tile()) - gap(b.tile()))[0] ?? null
  };
  return q;
};
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, Tile, NAV_WITH_TELES: {}, reader: {}, ENT_NPC_IDS: new Set(), Locs: { query }, Game: { tile: () => new Tile(me.x, me.z, me.level), inCombat: () => false },
  Execution: { delayTicks: async (n) => { clock += n * 600; }, delayUntil: async (f, ms) => f() || (clock += ms, f()) },
  Reachability: {
    canReach: (t, o) => w.canReach(me, T(t), o), walkable: (t) => w.free(T(t)),
    canStep: (a, b) => w.canStep(a.x, a.z, a.level ?? 0, DIRS.find((d) => d[0] === b.x - a.x && d[1] === b.z - a.z))
  },
  Traversal: { walkResilient: async (t) => { // only where no door has to be opened: that is what is looked at here
    const way = w.flood(me, 16000).steps.has(w.at(t.x, t.z, t.level ?? 0));
    clock += 2000;
    me = way ? T(t) : me;
    return way;
  } },
  ChatDialog: { isOpen: () => false }
}, { get: (o, k) => k in o ? o[k] : new Proxy(() => {}, { get: () => () => null }) });

const ROOT = process.env.CONTENT_ROOT;
const TOWNS = [[2937, 3309, 3061, 3392], [3172, 3376, 3290, 3513], [2368, 3392, 2497, 3520], [2460, 3264, 2557, 3337], [2558, 3260, 2690, 3345]]; // r69-town-doors.mjs

// The doors the bot does not get through, `towns`: with those of the five towns; `part` of `of`: that share of them
export async function doorsThatFail(towns = true, part = 1, of = 1) {
  const { doorWorld } = await import("../scripts/door-world.mjs");
  const { ORDINARY_DOOR_IDS } = await import("../src/data/doorIds.js");
  const { clearDoorCooldowns, interactReachable } = await import("../src/core/abiHelpers.js");
  w = doorWorld(ROOT, () => "through");
  Date.now = () => clock;
  const failed = [];
  let ways = 0, openWays = 0;
  for (const [i, d] of [...w.doors.values()].entries()) {
    if (i % of !== part - 1 || !towns && TOWNS.some(([x0, z0, x1, z1]) => d.x >= x0 && d.x <= x1 && d.z >= z0 && d.z <= z1))
      continue;
    let ok = true;
    for (const open of [false, true]) { // an open door can be in the way too
      w.all(open);
      const sides = w.sides(d).filter(w.free).map((s) => ({ s, ...w.flood(s, 300) }));
      const last = (side, n) => side.tiles.filter((c) => side.steps.get(w.at(c.x, c.z, c.level)) <= n).at(-1);
      const trips = sides.flatMap((a) => sides.filter((b) => a !== b && !w.canReach(a.s, b.s, { maxSteps: 16000 })).map((b) => [last(a, 5), last(b, 3)])).slice(0, 8);
      for (const [from, to] of trips) {
        ways++;
        openWays += open;
        w.all(open);
        clearDoorCooldowns();
        me = from;
        const target = { name: "target", tile: () => new Tile(to.x, to.z, to.level), valid: () => true, interact: async () => true };
        let there = false;
        for (let n = 0; n < 6 && !there; n++)
          there = await interactReachable(target, ["Attack"], { bot: { log() {} } });
        ok &&= there;
      }
    }
    if (!ok)
      failed.push(`${d.id}@${d.x},${d.z},${d.level}${ORDINARY_DOOR_IDS.includes(d.id) ? " ordinary" : ""}`);
  }
  Date.now = realNow;
  return { failed, ways, openWays };
}

if (/[\\/]tests[\\/]whole-map\.mjs$/.test(process.argv[1] ?? "")) {
  const opts = { skip: (!ROOT || !existsSync(`${ROOT}/maps`)) && "no CONTENT_ROOT" };
  const { NO_FIXED_LANDING, known, lookAtMap } = await import("../scripts/whole-map.mjs");
  const { CUT_OFF_AREAS } = await import("../src/data/cutOffAreas.js");
  // PART=2/3 in the environment: only that share of the doors, and the rest of the tests with the first share. check-all.mjs runs all.
  const [part, of] = (process.env.PART ?? "1/1").split("/").map(Number);
  const now = opts.skip || part > 1 ? null : lookAtMap(ROOT, CUT_OFF_AREAS);
  const map = { skip: opts.skip || part > 1 && "in the first part" };
  const fine = known();
  const HOW = "If that is meant, run scripts/whole-map.mjs";
  const nothingNew = (name, list, what) => assert.deepEqual(list.filter((k) => !fine[name].includes(k)), [], `${what}. ${HOW}`);

  test("every door of the map outside of the five towns, both ways", opts, async (t) => {
    const { failed, ways, openWays } = await doorsThatFail(false, part, of);
    assert.ok(ways > 1000 / of, String(ways));
    nothingNew("doors", failed, "the bot no longer gets through");
    assert.deepEqual(failed.filter((k) => k.endsWith("ordinary")), []);
    t.diagnostic(`${ways} ways, ${openWays} of them past an open door, ${failed.length} doors with code of their own`);
  });

  test("no place can be walked into and not out of again", map, () => {
    nothingNew("pockets", now.pockets, "no way back from");
    nothingNew("conditional", now.conditional, "the way back needs a quest, a key or a skill from");
  });

  test("every tile the code names can be reached, or is known to need its own code", map, () => {
    const fresh = [...now.tiles].filter(([k]) => !fine.tiles.includes(k)).map(([k, file]) => `${file}: ${k}`);
    assert.deepEqual(fresh, [], `no way there. ${HOW}`);
    assert.ok(now.tiles.size > 400, String(now.tiles.size));
  });

  test("every ladder and stair is known to the client, to the bot, or looked at", map, () => {
    nothingNew("climbs", now.climbs, "nobody knows where these lead");
    for (const [id, count, what] of NO_FIXED_LANDING)
      assert.equal(now.placed.get(id) ?? 0, count, `${id}, ${what}`);
  });
}
