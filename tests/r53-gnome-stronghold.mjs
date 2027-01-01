// The Tree Gnome Stronghold: up to the south bank and the spinning wheel and down again, the Grand Tree as backup, fishing from land
import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { existsSync, readFileSync } from "node:fs";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const no = () => false, flat = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
let here, walks, climbs, broken, refuse, locs = [];
// The client: knows its way on every floor, but none up to these rooms
const query = (tests = []) => {
  const and = (f) => query([...tests, f]);
  return {
    name: (n) => and((l) => l.name === n), action: (a) => and((l) => l.actions().includes(a)), where: and,
    within: (r) => and((l) => flat(l.at, here) <= r), withinOf: (t, r) => and((l) => flat(l.at, t) <= r),
    nearest: () => locs.filter((l) => l.at.level === here.level && tests.every((f) => f(l))).sort((a, b) => flat(a.at, here) - flat(b.at, here))[0] ?? null
  };
};
const walkTo = async (t) => {
  walks.push(`${t.x},${t.z},${t.level}`);
  if (refuse(t) || roomOf(t) !== roomOf(here))
    return false;
  here = t;
  return true;
};
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, Tile, BANK_LOCATIONS: [], bankUnlocked: () => true, nearestBank: () => null, Game: { tile: () => here, inCombat: no, ingame: () => true },
  Skills: { level: () => 99, xp: () => 0, hpFraction: () => 1 }, events: { on: () => no }, Locs: { query: () => query() }, Reachability: { canReach: no, walkable: no, probeable: no },
  Execution: { delayUntil: async (f) => f(), delayTicks: async () => {} }, ChatDialog: { isOpen: no, canContinue: no, options: () => [] },
  Traversal: { walkResilient: walkTo, walkTo }
}, { get: (o, k) => k in o ? o[k] : new Proxy(() => undefined, { get: () => () => null }) });

const { navigationMethods } = await import("../src/services/navigation/navigation.js");
const { BANKS_2004, GATHER_SOURCES, GNOME_UPSTAIRS, SPIN_WHEELS } = await import("../src/data/world.js");
const [BANK, WHEEL] = GNOME_UPSTAIRS, SOUTH = BANKS_2004.gnomeSouth, GRAND = BANKS_2004.grandTree;
const SPIN = SPIN_WHEELS.find((w) => /Gnome/.test(w.label)).tile, YEWS = new Tile(2433, 3433), T = (x, z, l) => new Tile(x, z, l);
const roomOf = (t) => t.level === 1 && GNOME_UPSTAIRS.find(({ box: [a, b, c, d] }) => t.x >= a && t.x <= b && t.z >= c && t.z <= d) || null;
for (const { stairs } of GNOME_UPSTAIRS)
  for (const s of stairs) {
    const stair = (at, op, to) => ({ id: 1, name: "Staircase", at, tile: () => at, actions: () => [op], interact: async (o) => {
      if (o !== op || flat(here, at) > 4)
        return false;
      climbs.push(`${op} ${at.x},${at.z}`);
      if (!broken.includes(`${at.x},${at.z}`))
        here = to;
      return true;
    } });
    locs.push(stair(s.up, "Climb-up", s.top), stair(T(s.top.x, s.top.z + (s.top.z > s.up.z ? -1 : 1), 1), "Climb-down", s.foot));
  }
const bot = (o = {}) => ({
  ...navigationMethods, bankRouteFails: new Map(), settings: { bool: (k, v) => k === "useTeleports" ? false : v, num: (_, v) => v, str: (_, v) => v },
  recordError(k, e) { throw e; }, log() {}, syncWwmWalkBlock() {}, disembarkShipIfNeeded: async () => true, leaveCampDungeonIfNeeded: async () => true,
  canTravelTo: () => true, isSpellbookTeleEnabled: no, isMountainTunnelOpen: no, isQuestCrossWwmAllowed: no, isQuestConfirmedComplete: no, isBankLocationUsable: () => true, ...o
});
beforeEach(() => { here = YEWS; walks = []; climbs = []; broken = []; refuse = no; });

test("up to the south bank by the nearest stairs", async () => {
  assert.equal(await bot().walkToNearestBank(SOUTH), true);
  assert.deepEqual([climbs, `${here.x},${here.z},${here.level}`], [["Climb-up 2445,3434"], "2445,3424,1"]);
  here = T(2441, 3405); climbs = [];
  assert.equal(await bot().safeWalkNear(SOUTH.tile, 2), true);
  assert.deepEqual(climbs, ["Climb-up 2444,3414"]);
});
test("the first stairs do not work: the others", async () => {
  broken = ["2445,3434"];
  assert.equal(await bot().walkToNearestBank(SOUTH), true);
  assert.deepEqual(climbs, ["Climb-up 2445,3434", "Climb-up 2444,3414"]);
});
test("up to the wheel, from there to the bank and back to the trees: always over the ground", async () => {
  const b = bot();
  assert.equal(await b.safeWalkNear(SPIN, 2), true);
  assert.equal(roomOf(here), WHEEL);
  assert.equal(await b.walkToNearestBank(SOUTH), true);
  assert.equal(roomOf(here), BANK);
  assert.equal(await b.safeWalkNear(YEWS, 2), true);
  assert.equal(here.level, 0);
  assert.deepEqual(climbs.map((c) => c.split(" ")[0]), ["Climb-up", "Climb-down", "Climb-up", "Climb-down"]);
});
test("inside the room nobody takes the stairs", async () => {
  here = T(2446, 3430, 1);
  assert.equal(await bot().walkToNearestBank(SOUTH), true);
  assert.deepEqual(climbs, []);
});
test("no stairs work: at once to the Grand Tree, and there again the next time", async () => {
  broken = ["2445,3434", "2444,3414"];
  const b = bot();
  assert.equal(await b.walkToNearestBank(SOUTH), true);
  assert.deepEqual([here.x, here.z], [GRAND.tile.x, GRAND.tile.z]);
  here = YEWS; climbs = [];
  assert.equal(await b.walkToNearestBank(SOUTH), true);
  assert.deepEqual([here.x, here.z, climbs], [GRAND.tile.x, GRAND.tile.z, []]);
});
test("both banks out of reach: no endless loop", async () => {
  broken = ["2445,3434", "2444,3414"];
  refuse = (t) => t.level === 1;
  assert.equal(await bot().walkToNearestBank(SOUTH), false);
});
test("a walk that ends far from the stairs says nothing against the bank", async () => {
  here = T(2386, 3428);
  refuse = () => true;
  const b = bot();
  assert.equal(await b.walkToNearestBank(SOUTH), false);
  assert.equal(b.isBankRouteHeld(SOUTH.tile), false);
  assert.deepEqual(climbs, []);
});

const ROOT = process.env.CONTENT_ROOT, file = (p) => readFileSync(`${ROOT}/${p}`, "utf8");
test("on the server's map", { skip: (!ROOT || !existsSync(`${ROOT}/maps`)) && "no CONTENT_ROOT" }, async (t) => {
  const { loadWorld } = await import("../scripts/world-map.mjs"), world = loadWorld(ROOT), at = (x, z, l = 0) => world.node(x, z, l);
  const bank = world.walkTo(SOUTH.tile, {}), wheel = world.walkTo(SPIN, {}), fromGate = world.walkTo({ x: 2461, z: 3385, level: 0 }, {});
  await t.test("the stairs stand there and lead where the script thinks", () => {
    const UP = { 0: [2, 0], 1: [0, -1], 2: [-1, 1], 3: [1, 2] }; // spiralstairs_wooden in stairs.rs2, by the way they are turned
    for (const { stairs } of GNOME_UPSTAIRS)
      for (const { foot, up, top } of stairs) {
        const line = file(`maps/m${up.x >> 6}_${up.z >> 6}.jm2`).match(new RegExp(`^0 ${up.x & 63} ${up.z & 63}: 1742 10 ?(\\d?)\\r?$`, "m"));
        assert.ok(line, `no stairs at ${up.x},${up.z}`);
        const [dx, dz] = UP[+line[1]];
        assert.deepEqual([top.x, top.z], [up.x + dx, up.z + dz]);
        assert.ok(world.free(at(foot.x, foot.z)) && world.free(at(top.x, top.z, 1)) && fromGate[at(foot.x, foot.z)] >= 0);
        assert.ok(flat(foot, up) <= 2);
      }
  });
  await t.test("every stairs of a room reach its goal, and its box is the whole room", () => {
    for (const [room, dist] of [[BANK, bank], [WHEEL, wheel]]) {
      for (const { top } of room.stairs)
        assert.ok(dist[at(top.x, top.z, 1)] >= 0 && dist[at(top.x, top.z, 1)] < 15);
      for (let x = room.box[0] - 3; x <= room.box[1] + 3; x++)
        for (let z = room.box[2] - 3; z <= room.box[3] + 3; z++)
          if (world.free(at(x, z, 1)) && dist[at(x, z, 1)] >= 0 && dist[at(x, z, 1)] < 30)
            assert.equal(roomOf(T(x, z, 1)), room, `${x},${z}`);
    }
  });
  await t.test("the fishing spot is on land, in reach and amid the fish", () => {
    const spots = [335, 331].flatMap((id) => GATHER_SOURCES[id].altSpots).concat(Object.values(GATHER_SOURCES).flatMap((s) => s.altSpots ?? []))
      .filter((s) => /fishing|salmon/i.test(s.label) && /Gnome/.test(s.label));
    assert.ok(spots.length >= 3);
    for (const { tile } of spots) {
      assert.ok(world.free(at(tile.x, tile.z)) && fromGate[at(tile.x, tile.z)] >= 0, `${tile.x},${tile.z}`);
      assert.ok(flat(tile, { x: 2389, z: 3423 }) <= 2 && flat(tile, { x: 2391, z: 3421 }) <= 2);
    }
  });
});
