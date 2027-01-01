// Monkey Madness: the bot knows which side of a wall, fence or ravine it is on, and goes on where it was after a stop on its way
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import test, { beforeEach } from "node:test";
registerHooks({ load(url, context, next) {
  const res = next(url, context);
  return url.endsWith("/src/quests/monkeymadness.js") ? { ...res, source: `${Buffer.from(res.source)}
export { mkyZone, mkyInYard, mkyInCage, mkyRouteIndex, mkyToAtoll, mkyZoo, mkyTunnel, mkyShipyard, MKY_DUNGEON, MKY_NODES, MKY_DAERO };` } : res;
} });

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const T = (x, z, l) => new Tile(x, z, l), at = (t) => `${t.x},${t.z}`;
let here, walks, pack, worn, npcs, hp, canStep;
const walk = async (t, o = {}) => { walks.push({ to: at(t), ...o }); here = T(t.x, t.z, t.level); return true; };
const query = (rows) => ({ where: (f) => query(rows.filter(f)), name: () => query([]), action: () => query([]), within: () => query(rows), withinOf: () => query(rows), results: () => rows, nearest: () => rows[0] ?? null, exists: () => rows.length > 0 });
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, Tile, Game: { tile: () => here, inCombat: () => false, tick: () => 0 }, events: { on: () => () => 0 },
  Skills: { level: () => 60, effective: () => 60, hpFraction: () => hp }, Prayer: { points: () => 40, available: () => true, active: () => true, set: async () => {} },
  Inventory: { items: () => pack, countById: (id) => pack.filter((i) => i.id === id).length, free: () => 9 }, Equipment: { items: () => worn },
  Locs: { query: () => query([]) }, Npcs: { query: () => query(npcs) },
  ChatDialog: { isOpen: () => false }, Execution: { delayTicks: async () => {}, delayUntil: async (f) => Boolean(f()) },
  Reachability: { canReach: () => true, canStep: (a, b) => canStep(a, b), lineOfSight: () => false },
  Traversal: { walkResilient: walk, walkTo: walk }, DirectNavigator: { walkTo: walk, walk }
}, { get: (o, k) => k in o ? o[k] : new Proxy(() => undefined, { get: () => () => null }) });
const Q = await import("../src/quests/monkeymadness.js");
const { walkLimitMs } = await import("../src/services/navigation/longWalks.js");
const bot = { log: () => {}, hasUrgentQmInterrupt: () => false, noteObservedProgress() {}, heldFood: () => null, foodInPack: () => 20, foodCount: () => 20, cachedBankOnly: new Map(), bestAnyTeleportFor: () => null,
  async safeWalkNear(t) { return walk(t); } };
const job = (data = {}) => ({ data, stage: "" });
beforeEach(() => { here = T(2802, 2707); walks = []; pack = []; worn = []; npcs = []; hp = 1; canStep = () => false; });

test("carrying the monkey from the zoo the bot gets the time the way takes", async () => {
  here = T(2607, 3277);
  pack = [{ id: 4033 }];
  await Q.mkyToAtoll(bot, job());
  assert.equal(walks[0].to, at(Q.MKY_DAERO));
  assert.equal(walks[0].timeoutMs, walkLimitMs(T(2607, 3277), Q.MKY_DAERO));
  assert.ok(walks[0].timeoutMs >= 348 * 600, `${walks[0].timeoutMs} ms for 348 steps at a walk`);
  assert.ok(walks[0].avoidZones.length === 2, "the spirit trees stay left out");
});
test("in the jungle beside the shipyard the bot goes to the gate, inside it to Caranock", async () => {
  for (const [from, to] of [[T(2949, 3005), "2944,3041"], [T(2945, 3011), "2944,3041"], [T(2950, 3040), "2956,3024"]]) {
    here = from; walks = []; pack = [{ id: 4004 }, { id: 3183 }];
    await Q.mkyShipyard(bot, job(), { seenCaranock: false });
    assert.equal(walks[0]?.to, to, at(from));
  }
  here = T(2947, 3007); walks = [];
  await Q.mkyShipyard(bot, job(), { seenCaranock: true });
  assert.equal(walks[0].to, "2971,2969", "on the way back to the glider");
});
test("beside the monkey cage the bot is not inside, and steps away from the corner first", async () => {
  worn = [{ id: 4021 }, { id: 4031 }];
  npcs = [{ id: 1469, tile: () => T(2608, 3279), actions: () => ["Talk-to"], interact: async () => { throw new Error("talked to from the corner"); } },
    { id: 1463, tile: () => T(2605, 3280), actions: () => ["Talk-to"], interact: async () => { throw new Error("talked through the bars"); } }];
  here = T(2606, 3276);
  assert.equal(Q.mkyInCage(here), false);
  await Q.mkyZoo(bot, job());
  assert.deepEqual(walks.map((w) => w.to), ["2607,3277"]);
  assert.equal(Q.mkyInCage(T(2604, 3281)), true);
});

const ROOT = process.env.CONTENT_ROOT;
test("on the server's map", { skip: (!ROOT || !existsSync(`${ROOT}/maps`)) && "no CONTENT_ROOT" }, async (t) => {
  const world = (await import("../scripts/world-map.mjs")).loadWorld(ROOT), N = (p) => world.node(p.x, p.z, p.level ?? 0);
  const next = (n) => world.nextTo(n).filter(([, cost]) => cost === 1).map(([m]) => m);
  const ground = (start, near = () => true) => {
    const seen = new Set([N(start)]);
    for (const n of seen)
      for (const m of next(n))
        if (!seen.has(m) && near(world.tile(m)))
          seen.add(m);
    return [...seen].map(world.tile);
  };
  const way = (a, b) => {
    const from = new Map([[N(a), -1]]), goal = N(b);
    for (const n of from.keys()) {
      if (n === goal)
        break;
      for (const m of next(n))
        if (!from.has(m))
          from.set(m, n);
    }
    assert.ok(from.has(goal), `no way from ${at(a)} to ${at(b)}`);
    const path = [];
    for (let n = goal; n !== -1; n = from.get(n))
      path.unshift(world.tile(n));
    return path;
  };
  await t.test("every tile of the atoll belongs to the part it is joined to", () => {
    for (const [start, ...zones] of [[T(2771, 2796), "village", "palace"], [T(2802, 2707), "south"], [T(2726, 2764), "kruk"], [T(2771, 2795), "cell"],
      [T(2763, 9102), "dungeon"], [T(2799, 9169), "cavern"], [T(2770, 9200), "cavern"], [T(2807, 9201), "crypt"]]) {
      const tiles = ground(start);
      assert.ok(tiles.length > 20);
      assert.deepEqual(tiles.filter((p) => !zones.includes(Q.mkyZone(p))).map((p) => `${at(p)} ${Q.mkyZone(p)}`), [], zones[0]);
    }
  });
  await t.test("the shipyard ends at its fence, the cage at its bars", () => {
    const near = (p) => p.x > 2900 && p.x < 3020 && p.z > 2950 && p.z < 3080;
    assert.deepEqual(ground(T(2956, 3024), near).filter((p) => !Q.mkyInYard(p)).map(at), []);
    assert.deepEqual(ground(T(2944, 3041), near).filter(Q.mkyInYard).map(at), []);
    assert.deepEqual(ground(T(2604, 3281)).filter((p) => !Q.mkyInCage(p)).map(at), []);
    assert.deepEqual(ground(T(2607, 3277), (p) => p.x > 2590 && p.x < 2615 && p.z > 3265 && p.z < 3290).filter(Q.mkyInCage).map(at), []);
  });
  await t.test("no village path runs into a dead end and back", () => {
    for (const [from, node] of Q.MKY_NODES)
      for (const to of node.next) {
        const goal = Q.MKY_NODES.get(to).tile, steps = way(node.tile, goal).length - 1;
        assert.ok(steps <= 16, `${from} to ${to}: ${steps} steps`);
      }
  });
  await t.test("stopped anywhere in the dungeon, the bot goes on along the stretch it is on", async () => {
    canStep = (a, b) => next(N(a)).includes(N(b));
    for (const route of [Q.MKY_DUNGEON, [...Q.MKY_DUNGEON].reverse()])
      for (let i = 0; i + 1 < route.length; i++)
        for (const p of way(route[i], route[i + 1])) {
          const index = Q.mkyRouteIndex(p, route);
          assert.ok(index === i || index === i + 1, `at ${at(p)} between ${i} and ${i + 1}: ${index}`);
        }
    here = T(2746, 9136);
    hp = 0.4; // hurt: it stops again after the first walk
    await Q.mkyTunnel(bot, job(), "the ladder", true);
    const first = T(...walks[0].to.split(",").map(Number)), ladder = Q.MKY_DUNGEON[0];
    assert.ok(way(first, ladder).length < way(T(2746, 9136), ladder).length, `walked off to ${walks[0].to}`);
  });
});
