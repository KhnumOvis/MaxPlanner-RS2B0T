// Run with node --test tests/r9-tunnel.mjs (needs @rs2b0t/api in node_modules).
// The dwarves' tunnel under White Wolf Mountain. Every tile down there counts as "east", so a bot heading east thought it had
// arrived at the foot of the stairs and stood there for good.
import test from "node:test";
import assert from "node:assert/strict";
let now = 1e12;
Date.now = () => now;
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
let here = new Tile(2820, 9882);
const stairs = [[2820, 3484, 2820, 9886], [2820, 9883, 2820, 3486], [2876, 3480, 2877, 9882], [2876, 9880, 2877, 3482]]
  .map(([x, z, tx, tz]) => ({ name: "Stairs", tile: () => new Tile(x, z), actions: () => ["Climb-down", "Climb-up"], interact: async () => { here = new Tile(tx, tz); return true; } }));
const near = (a, b, r) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)) <= r;
const query = (rows) => ({ name: (n) => query(rows.filter((l) => l.name === n)), withinOf: (t, r) => query(rows.filter((l) => near(l.tile(), t, r))), nearest: () => rows[0] ?? null });
const below = (t) => t.z > 6400;
const store = new Map;
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), key: () => null, length: 0 };
globalThis.__rs2b0t = {
  apiVersion: 1, Tile, events: { on: () => () => {} }, Game: { tile: () => here }, Skills: { hpFraction: () => 1, level: () => 70 },
  Locs: { query: () => query(stairs) }, Reachability: { canReach: () => true },
  // The walker finds no way between the tunnel and the surface.
  Traversal: { walkResilient: async (t) => { if (below(t) !== below(here)) return false; here = new Tile(t.x, t.z); now += 600; return true; } },
  Execution: { noteProgress() {}, delayTicks: async (n) => { now += n * 600; }, delayUntil: async (fn, ms) => { for (const end = now + ms; now <= end; now += 600) if (fn()) return true; return !!fn(); } }
};
const { mountainTunnelMethods } = await import("../src/services/navigation/mountainTunnel.js");
const { boatBridgeMethods } = await import("../src/services/navigation/boatBridge.js");
const { isSameSideOfMountain } = await import("../src/core/abiHelpers.js");
const bot = () => ({ log() {}, ...boatBridgeMethods, ...mountainTunnelMethods, isQuestConfirmedComplete: () => true, disembarkShipIfNeeded: async () => {}, syncWwmWalkBlock() {} });

test("a bot heading east walks on from the foot of the western stairs", async () => {
  here = new Tile(2820, 9886);
  assert.equal(await bot().crossMountainViaBoatBridge("east"), "arrived");
  assert.ok(!below(here) && here.x > 2865, `ended at ${here.x},${here.z}`);
});

test("from one side to the other and back", async () => {
  here = new Tile(2809, 3441);
  const b = bot();
  for (const side of ["east", "west", "east"]) {
    for (let i = 0; i < 4 && await b.crossMountainViaBoatBridge(side) !== "arrived"; i++);
    assert.ok(!below(here) && (here.x > 2865) === (side === "east"), `${side}: ended at ${here.x},${here.z}`);
  }
});

test("an interrupted crossing goes on to the end it was heading for, else to the nearer one", async () => {
  const b = bot();
  here = new Tile(2830, 9870);
  b.tunnelTarget = "east";
  await b.leaveMountainTunnel();
  assert.ok(here.x > 2865 && !below(here));
  here = new Tile(2830, 9870);
  await b.leaveMountainTunnel();
  assert.ok(here.x < 2865 && !below(here));
});

test("the mountain divides nothing below ground", () => {
  assert.equal(isSameSideOfMountain(new Tile(2790, 9340), new Tile(2810, 9340)), true);
  assert.equal(isSameSideOfMountain(new Tile(2809, 3441), new Tile(2893, 3462)), false);
});
