// Haunted Mine: ladders are taken from the side that leads on, the lift from where it answers, and only what can be reached is picked
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test, { beforeEach } from "node:test";
registerHooks({ load(url, context, next) {
  const res = next(url, context);
  return url.endsWith("/src/quests/hauntedmine.js") ? { ...res, source: `${Buffer.from(res.source)}
export { HM_ZONES, hmZone, hmEdges, hmGoTo, hmPickFungus, hmMine };` } : res;
} });

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const T = (x, z, l) => new Tile(x, z, l), at = (t) => `${t.x},${t.z}`;
const far = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
let here, walks, pack, locs, clicks, reach, onClick, walkTo;
// The walker stops as soon as it is within the radius
const walk = async (t, o = {}) => { walks.push({ to: at(t), ...o }); here = walkTo(t, o.radius ?? 0); return true; };
const query = (rows) => ({ where: (f) => query(rows.filter(f)), within: (d) => query(rows.filter((r) => far(r.tile(), here) <= d)),
  withinOf: (o, d) => query(rows.filter((r) => far(r.tile(), o) <= d)), results: () => rows, exists: () => rows.length > 0,
  nearest: () => rows.reduce((a, b) => !a || far(b.tile(), here) < far(a.tile(), here) ? b : a, null) });
const loc = (id, x, z) => ({ id, name: "", tile: () => T(x, z), actions: () => [], interact: async (op) => { clicks.push({ op, loc: `${x},${z}`, from: at(here) }); onClick(); return true; } });
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, Tile, Game: { tile: () => here, inCombat: () => false, tick: () => 0 }, events: { on: () => () => 0 },
  Skills: { level: () => 60, effective: () => 60, hpFraction: () => 1 },
  Inventory: { items: () => pack, countById: (id) => pack.filter((i) => i.id === id).length, free: () => 9 }, Equipment: { items: () => [] },
  Locs: { query: () => query(locs) }, Npcs: { query: () => query([]) },
  ChatDialog: { isOpen: () => false }, Execution: { delayTicks: async () => {}, delayUntil: async (f) => Boolean(f()) },
  Reachability: { canReach: (t) => reach(t), canStep: () => true, walkable: () => true, probeable: () => true, lineOfSight: () => false },
  Traversal: { walkResilient: walk, walkTo: walk }, DirectNavigator: { walkTo: walk, walk }
}, { get: (o, k) => k in o ? o[k] : new Proxy(() => undefined, { get: () => () => null }) });
const Q = await import("../src/quests/hauntedmine.js");
const bot = { log: () => {}, hasUrgentQmInterrupt: () => false, noteObservedProgress() {}, heldFood: () => null, foodInPack: () => 20, foodCount: () => 20, async safeWalkNear(t) { return walk(t); } };
const job = (data = {}) => ({ data, stage: "" });
const inZone = (name) => { reach = (t) => at(t) === at(Q.HM_ZONES[name].anchor); };
beforeEach(() => {
  walks = []; pack = []; locs = []; clicks = []; onClick = () => {};
  walkTo = (t, r) => T(t.x - r, t.z - r);
});

test("the ladder to the lift is climbed from the side that does not end in the nook", async () => {
  inZone("f");
  locs = [loc(4967, 2732, 4529)];
  here = T(2731, 4529); // beside it, but on the wrong side
  await Q.hmGoTo(bot, job(), "c", 5);
  assert.deepEqual(walks.map((w) => w.to), ["2732,4528"]);
  assert.deepEqual(clicks.map((c) => c.from), ["2732,4528"]);
});
test("in the nook the bot climbs back up at once, with or without the fungus", async () => {
  here = T(2795, 4529);
  reach = (t) => at(t) === at(here);
  locs = [loc(4968, 2796, 4529)];
  for (const target of ["lift", "b", "world"]) {
    clicks = [];
    await Q.hmGoTo(bot, job({ powered: true }), target, 5);
    assert.deepEqual(clicks, [{ op: "Climb-up", loc: "2796,4529", from: "2795,4529" }], target);
  }
  pack = [{ id: 4075 }, { id: 4078 }, { id: 1755 }];
  clicks = [];
  await Q.hmMine(bot, job({ powered: true }), 4);
  assert.equal(clicks[0].op, "Climb-up");
  assert.equal(walks.length, 0);
});
test("the lift up is clicked only from within its 4 tiles", async () => {
  here = T(2745, 4435);
  locs = [loc(4942, 2726, 4456)];
  const j = job();
  for (let i = 0; i < 3 && clicks.length === 0; i++)
    await Q.hmGoTo(bot, j, "world", 11);
  assert.deepEqual(clicks, [{ op: "Go up in", loc: "2726,4456", from: "2725,4452" }]);
  // The walk ends a tile short: no click from there, another walk instead
  clicks = []; walks = [];
  here = T(2724, 4451);
  walkTo = () => T(2724, 4451);
  await Q.hmGoTo(bot, j, "world", 11);
  assert.equal(walks.length, 1);
  assert.equal(clicks.length, 0);
});
test("the bot picks a fungus and cuts a crystal it can get to, not the nearest behind rock or water", async () => {
  here = T(2777, 4505);
  locs = [loc(4932, 2778, 4495), loc(4932, 2782, 4494), loc(4932, 2793, 4494)];
  await Q.hmPickFungus(bot, job());
  assert.deepEqual(clicks.map((c) => c.loc), ["2782,4494"]);
  clicks = [];
  inZone("crystals");
  here = T(2798, 4444);
  pack = [{ id: 1755 }];
  locs = [loc(4928, 2796, 4437), loc(4928, 2796, 4436)];
  await Q.hmMine(bot, job(), 10);
  assert.deepEqual(clicks.map((c) => c.loc), ["2796,4436"]);
});

const ROOT = process.env.CONTENT_ROOT;
test("on the server's map", { skip: (!ROOT || !existsSync(`${ROOT}/maps`)) && "no CONTENT_ROOT" }, async (t) => {
  const world = (await import("../scripts/world-map.mjs")).loadWorld(ROOT), N = (p) => world.node(p.x, p.z, p.level ?? 0);
  const next = (n) => {
    const a = world.tile(n);
    return world.nextTo(n).filter(([m, cost]) => cost === 1 && world.tile(m).level === a.level && far(world.tile(m), a) === 1).map(([m]) => m);
  };
  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
  // In the client's order, and like there only so far
  const ground = (start, most = Infinity) => {
    const seen = new Set([N(start)]);
    let i = 0;
    for (const n of seen) {
      if (i++ >= most)
        break;
      const a = world.tile(n), beside = new Map(next(n).map((m) => [`${world.tile(m).x - a.x},${world.tile(m).z - a.z}`, m]));
      for (const d of DIRS)
        if (beside.has(`${d}`))
          seen.add(beside.get(`${d}`));
    }
    return [...seen].slice(0, most).map(world.tile);
  };
  const CLIENT_REACH = 401;
  const zoneAt = (p) => {
    here = p;
    const near = ground(p, CLIENT_REACH);
    reach = (a) => near.some((q) => Math.abs(q.x - a.x) + Math.abs(q.z - a.z) <= 1);
    return Q.hmZone();
  };
  const pockets = Object.fromEntries(Object.entries(Q.HM_ZONES).filter(([, z]) => z).map(([name, z]) => [name, ground(z.anchor)]));
  const inPocket = (name, p) => pockets[name].some((q) => at(q) === at(p));
  const sides = (x, z) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => T(x + dx, z + dz));
  const rows = (mx, mz, ids) => {
    let part = "";
    return readFileSync(`${ROOT}/maps/m${mx}_${mz}.jm2`, "utf8").split(/\r?\n/).flatMap((line) => {
      if (line.startsWith("===="))
        part = line.split(" ")[1];
      const m = part === "LOC" && /^0 (\d+) (\d+): (\d+)/.exec(line);
      return m && ids.includes(+m[3]) ? [loc(+m[3], mx * 64 + +m[1], mz * 64 + +m[2])] : [];
    });
  };
  await t.test("the bot knows its pocket on every tile of the mine", () => {
    for (const [name, tiles] of Object.entries(pockets))
      assert.deepEqual(tiles.filter((p) => zoneAt(p) !== name).map(at), [], name);
  });
  await t.test("every ladder, taken from where the bot may stand, leads to the pocket it is meant to", () => {
    const TO = { 4965: [43, 71], 4966: [53, 150], 4969: [42, 70], 4970: [43, 71], 4967: [43, 70], 4968: [42, 70] };
    let ladders = 0;
    reach = () => false;
    for (const [from, hops] of Object.entries(Q.hmEdges(11, job())))
      for (const [to, e] of Object.entries(hops)) {
        if (from === "world" || to === "world")
          continue;
        const own = pockets[from];
        assert.ok(own && inPocket(from, e.stand), `${from} to ${to}: ${at(e.stand)}`);
        const square = TO[e.ids[0]];
        if (!square)
          continue;
        ladders++;
        // From the stand the client goes to a side of the ladder that is no step further than another
        const steps = (p) => e.exact ? far(p, e.stand) : 0;
        const beside = sides(e.tile.x, e.tile.z).filter((p) => inPocket(from, p));
        const nearest = Math.min(...beside.map(steps));
        for (const p of beside.filter((q) => steps(q) === nearest))
          assert.ok(inPocket(to, T(square[0] * 64 + p.x % 64, square[1] * 64 + p.z % 64)), `${from} to ${to} from ${at(p)}`);
      }
    assert.ok(ladders >= 14, `${ladders} ladders`);
  });
  await t.test("the lift up answers wherever the bot clicks it", () => {
    const e = Q.hmEdges(11, job()).lift.c;
    for (const p of pockets.lift.filter((q) => far(q, e.stand) <= (e.exact ? 0 : 1)))
      assert.ok(far(p, e.tile) <= 4, at(p));
  });
  await t.test("whatever fungus or crystal is chosen can be got at", async () => {
    const beside = (name) => clicks.every((c) => sides(...c.loc.split(",").map(Number)).some((p) => inPocket(name, p)));
    locs = rows(43, 70, [4932, 4933]);
    for (const p of pockets.a) {
      here = p; clicks = [];
      await Q.hmPickFungus(bot, job());
      assert.ok(clicks.length === 1 && beside("a"), `fungus ${clicks[0]?.loc} from ${at(p)}`);
    }
    locs = rows(43, 69, [4926, 4927, 4928]);
    pack = [{ id: 1755 }];
    inZone("crystals");
    for (const p of pockets.crystals) {
      here = p; clicks = [];
      await Q.hmMine(bot, job(), 10);
      assert.ok(clicks.length === 1 && beside("crystals"), `crystal ${clicks[0]?.loc} from ${at(p)}`);
    }
  });
});
