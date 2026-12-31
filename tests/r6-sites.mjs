// Run with node --test tests/r6-sites.mjs (needs @rs2b0t/api in node_modules). Real module code, simulated clock and mesh.
import test from "node:test";
import assert from "node:assert/strict";
let here = { x: 3000, z: 3300, level: 0 }, now = 1e12;
Date.now = () => now;
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
globalThis.__rs2b0t = { apiVersion: 1, Tile, Game: { tile: () => here }, Skills: { hpFraction: () => 1 }, reader: {}, events: { on: () => () => {} } };
const { sharedSiteMethods } = await import("../src/mesh/sharedSites.js");
const { meshMethods } = await import("../src/mesh/mesh.js");
const { navigationMethods } = await import("../src/services/navigation/navigation.js");

const SITES = [[3012, 3310, 3], [3227, 3294, 2], [3076, 3498, 2], [3238, 3390, 1], [3246, 3458, 1]].map(([x, z, capacity]) => ({ tile: new Tile(x, z), capacity }));
const ROOM = SITES.reduce((s, x) => s + x.capacity, 0);
const world = new Map; // peerId -> what its heartbeat says
function bot(peerId, { mesh = true, w = 1 } = {}) {
  const b = {
    ...sharedSiteMethods, meshPeersAtSpot: meshMethods.meshPeersAtSpot, meshPeerCountAtSpot: meshMethods.meshPeerCountAtSpot, meshSpotTieBreak: meshMethods.meshSpotTieBreak,
    mesh: { peerId, lastSpotKey: null, spotClaimedAt: 0 }, siteHolds: new Map, activeJob: { type: "native_quest" }, log() {}, getMyName: () => peerId,
    canTravelTo: () => true, isMeshEnabled: () => mesh,
    meshSameWorldPeers: () => [...world.values()].filter((p) => p.peerId !== peerId && p.world === w && now - p.at < 45000),
    beat() { // like buildMeshPresence every 5 s
      const key = this.sharedSiteKey();
      if (key !== this.mesh.lastSpotKey) { this.mesh.lastSpotKey = key; this.mesh.spotClaimedAt = key ? now : 0; }
      if (mesh) world.set(peerId, { peerId, world: w, at: now, spotKey: this.mesh.lastSpotKey, spotClaimedAt: this.mesh.spotClaimedAt });
    },
    meshClaimSpot(key) { if (this.mesh.lastSpotKey !== key) { this.mesh.lastSpotKey = key; this.mesh.spotClaimedAt = now; } this.beat(); },
    step(sites = SITES, opts) { return this.pickSharedSite(this.activeJob, "hunt:Imp", sites, opts); }
  };
  return b;
}
const load = (bots) => { const m = new Map; for (const b of bots) if (b.activeJob.site) m.set(b.activeJob.site.key, (m.get(b.activeJob.site.key) ?? 0) + 1); return m; };
const fits = (bots) => SITES.every((s) => (load(bots).get(`hunt:Imp:${s.tile.x},${s.tile.z},0`) ?? 0) <= s.capacity);
const run = (bots, seconds, blind = 0) => { for (let t = 0; t < seconds; t += 5) { now += 5000; for (const b of bots) b.step(); if (t >= blind) for (const b of bots) b.beat(); } };
test.beforeEach(() => { world.clear(); });

test("a lone bot takes the nearest place, mesh on or off", () => {
  for (const mesh of [true, false]) assert.equal(bot("solo", { mesh }).step().site, SITES[0]);
});
for (const count of [3, ROOM]) test(`${count} bots starting one after the other never exceed a place`, () => {
  const bots = Array.from({ length: count }, (_, i) => bot("b" + i));
  for (const b of bots) assert.ok(b.step().site);
  run(bots, 120); assert.ok(fits(bots)); assert.equal([...load(bots).values()].reduce((a, b) => a + b, 0), count);
});
test("ten bots deciding before they hear of each other sort themselves out, and then stay put", () => {
  const bots = Array.from({ length: 10 }, (_, i) => bot("s" + i));
  for (const b of bots) { b.beat = () => {}; b.step(); }                 // nobody hears anybody
  for (const b of bots) b.beat = bot("x").beat && Object.getOwnPropertyDescriptor(bot(b.mesh.peerId), "beat").value;
  run(bots, 180); assert.ok(fits(bots));
  const before = bots.map((b) => b.activeJob.site?.key ?? null).filter(Boolean); run(bots, 120);
  assert.deepEqual(bots.map((b) => b.activeJob.site?.key ?? null).filter(Boolean).sort(), before.sort());
});
test("only the late ones leave a crowded place", () => {
  const bots = Array.from({ length: 5 }, (_, i) => bot("c" + i));
  bots.forEach((b, i) => { now += 1000; b.activeJob.site = { key: "hunt:Imp:3012,3310,0", since: now, seen: now, idleAt: 0 }; b.beat(); });
  run(bots, 60); assert.deepEqual(bots.slice(0, 3).map((b) => b.activeJob.site.key), Array(3).fill("hunt:Imp:3012,3310,0")); assert.ok(fits(bots));
});
test("all places full: the eleventh... bot is told so, and comes in when a claim expires", () => {
  const bots = Array.from({ length: ROOM }, (_, i) => bot("f" + i)); for (const b of bots) b.step();
  const late = bot("late"); assert.deepEqual(late.step(), { site: null, crowded: true });
  now += 46000; assert.ok(late.step().site); // the others went silent
});
test("bots of another world do not count", () => {
  for (let i = 0; i < 5; i++) bot("w" + i, { w: 2 }).step(); assert.equal(bot("me").step().site, SITES[0]);
});
test("a fight or loot keeps the place even when it is crowded", () => {
  const a = bot("a"), one = [{ tile: SITES[0].tile, capacity: 1 }]; a.step(one); now += 1000; const b = bot("b");
  b.activeJob.site = { ...a.activeJob.site, since: now }; b.beat(); now += 30000; a.step(one); a.beat();
  assert.ok(b.step(one, { busy: true }).site); assert.equal(b.step(one).site, null);
});
test("nothing there for a while: next place, then back after the hold", () => {
  const a = bot("a"); a.step(); a.noteSharedSite(a.activeJob, false); now += 91000; a.noteSharedSite(a.activeJob, false);
  assert.equal(a.activeJob.site, null); assert.notEqual(a.step().site, SITES[0]);
  a.releaseSharedSite(a.activeJob); now += 300000; assert.equal(a.step().site, SITES[0]);
  const only = bot("b"); only.step([SITES[0]]); only.siteHolds.set("hunt:Imp:3012,3310,0", now + 1e6); only.releaseSharedSite(only.activeJob); assert.ok(only.step([SITES[0]]).site); // never left without one
});
test("the claim ends with the job, on release, and when nobody renews it", () => {
  const a = bot("a"); a.step(); assert.ok(a.sharedSiteKey()); now += 301000; assert.equal(a.sharedSiteKey(), null);
  a.step(); a.releaseSharedSite(a.activeJob); assert.equal(a.sharedSiteKey(), null); a.step(); a.activeJob = null; assert.equal(a.sharedSiteKey(), null);
});
test("a bank that cannot be walked to is held after three tries and freed on arrival", () => {
  const n = { ...navigationMethods, bankRouteFails: new Map, log() {} }, bank = { name: "x", tile: new Tile(2657, 3284) };
  n.noteBankRoute(bank, false); n.noteBankRoute(bank, false); assert.equal(n.isBankRouteHeld(bank.tile), false);
  n.noteBankRoute(bank, false); assert.equal(n.isBankRouteHeld(bank.tile), true); now += 1800001; assert.equal(n.isBankRouteHeld(bank.tile), false);
  n.noteBankRoute(bank, false); n.noteBankRoute(bank, true); assert.equal(n.bankRouteFails.size, 0);
});
test("the same spot on two floors is two places", () => {
  const floors = [0, 1].map((level) => ({ tile: new Tile(3100, 3100, level), capacity: 1 }));
  const a = bot("a"), b = bot("b"); const one = a.step(floors).site; assert.notEqual(b.step(floors).site, one);
});
