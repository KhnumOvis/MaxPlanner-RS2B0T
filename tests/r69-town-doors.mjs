// The bot's own door code walks through every door of five towns on the server's map, where doors open, shut, lock and get in
// each other's way as they do on the server.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const no = () => false;
const DIRS = [[-1, 0, 2], [1, 0, 8], [0, -1, 1], [0, 1, 4], [-1, -1, 19], [1, -1, 137], [-1, 1, 38], [1, 1, 76]];
let w = null, me = null, clicked = [], clock = 1e9;
Date.now = () => clock;

const doorQuery = () => {
  let want = () => true, from = me, radius = 52;
  const gap = (t) => Math.max(Math.abs(t.x - from.x), Math.abs(t.z - from.z));
  const look = () => [...w.doors.values()].filter((d) => d.level === from.level && gap(w.where(d)) <= radius).map((d) => {
    const now = w.where(d), ops = [d.open ? "Close" : "Open"];
    return {
      name: d.name, id: d.id, tile: () => new Tile(now.x, now.z, now.level), actions: () => ops,
      interact: async (op) => {
        if (!ops.includes(op))
          return false;
        me = w.click(d, me);
        clicked.push(d);
        return true;
      }
    };
  }).filter(want);
  const q = {
    where(f) { const before = want; want = (l) => before(l) && f(l); return q; },
    withinOf(t, r) { from = { x: t.x, z: t.z, level: t.level ?? 0 }; radius = r; return q; },
    results: look,
    nearest: () => look().sort((a, b) => gap(a.tile()) - gap(b.tile()))[0] ?? null
  };
  return q;
};
const api = {
  apiVersion: 1, Tile, NAV_WITH_TELES: {}, reader: {}, ENT_NPC_IDS: new Set(), Locs: { query: doorQuery }, Game: { tile: () => new Tile(me.x, me.z, me.level), inCombat: no },
  Execution: { delayTicks: async (n) => { clock += n * 600; }, delayUntil: async (f, ms) => f() || (clock += ms, f()) },
  Reachability: {
    canReach: (t, o) => w.canReach(me, { x: t.x, z: t.z, level: t.level ?? 0 }, o),
    canStep: (a, b) => w.canStep(a.x, a.z, a.level ?? 0, DIRS.find((d) => d[0] === b.x - a.x && d[1] === b.z - a.z)),
    walkable: (t) => w.free({ x: t.x, z: t.z, level: t.level ?? 0 })
  },
  Traversal: {
    walkResilient: async (t) => { // only where no door has to be opened: that is what is looked at here
      const there = { x: t.x, z: t.z, level: t.level ?? 0 }, way = w.flood(me, 16000).steps.has(w.at(there.x, there.z, there.level));
      clock += 2000;
      me = way ? there : me;
      return way;
    }
  },
  ChatDialog: { isOpen: no }
};
globalThis.__rs2b0t = new Proxy(api, { get: (o, k) => k in o ? o[k] : new Proxy(() => {}, { get: () => () => null }) });

const AREAS = {
  "Falador with the White Knights' Castle": [2937, 3309, 3061, 3392],
  "Varrock": [3172, 3376, 3290, 3513],
  "the Tree Gnome Stronghold": [2368, 3392, 2497, 3520],
  "West Ardougne": [2460, 3264, 2557, 3337],
  "East Ardougne": [2558, 3260, 2690, 3345]
};
const ROOT = process.env.CONTENT_ROOT;
test("every door of five towns", { skip: (!ROOT || !existsSync(`${ROOT}/maps`)) && "no CONTENT_ROOT" }, async (t) => {
  const { doorWorld } = await import("../scripts/door-world.mjs");
  const { clearDoorCooldowns, interactReachable } = await import("../src/core/abiHelpers.js");
  let special = "through";
  w = doorWorld(ROOT, () => special);
  const goTo = async (from, to, tries = 6) => {
    w.all(false);
    clearDoorCooldowns();
    me = from;
    clicked = [];
    const target = { name: "target", tile: () => new Tile(to.x, to.z, to.level), valid: () => true, interact: async () => true };
    for (let n = 0; n < tries; n++)
      if (await interactReachable(target, ["Attack"], { bot: { log() {} } }))
        return true;
    return false;
  };
  const say = (d, from, to) => `${d?.name ?? "trip"} ${d?.x},${d?.z} from ${from.x},${from.z},${from.level} to ${to.x},${to.z}: clicked ${clicked.map((c) => `${c.x},${c.z}`).join(" ")}`;

  for (const [name, [x0, z0, x1, z1]] of Object.entries(AREAS)) {
    const doors = [...w.doors.values()].filter((d) => d.x >= x0 && d.x <= x1 && d.z >= z0 && d.z <= z1);
    w.all(false);
    const ways = [];
    for (const d of doors) {
      const sides = w.sides(d).filter(w.free).map((s) => ({ s, ...w.flood(s, 300) }));
      const last = (side, n) => side.tiles.filter((c) => side.steps.get(w.at(c.x, c.z, c.level)) <= n).at(-1);
      for (const a of sides)
        for (const b of sides)
          if (a !== b && !w.canReach(a.s, b.s, { maxSteps: 16000 }))
            ways.push({ d, from: last(a, 5), to: last(b, 3) });
    }

    await t.test(`${name}: both ways through each door`, async () => {
      special = "through";
      assert.ok(ways.length > 20, `${ways.length}`);
      let more = 0;
      for (const { d, from, to } of ways) {
        assert.ok(await goTo(from, to), say(d, from, to));
        more += clicked.length > 1;
      }
      assert.ok(more <= ways.length * 0.06, `${more} of ${ways.length} took more than one click`);
    });

    await t.test(`${name}: a locked door is tried twice, and nothing is opened for nothing`, async () => {
      special = "locked";
      for (const { d, from, to } of ways) {
        const there = await goTo(from, to);
        assert.ok(there || d.kind === "special", say(d, from, to));
        const locked = clicked.filter((c) => c.kind === "special");
        assert.ok(locked.every((c) => locked.filter((e) => e === c).length <= 2), say(d, from, to));
      }
    });

    await t.test(`${name}: from room to room`, async () => {
      special = "through";
      const rooms = ways.map((way) => way.from);
      let trips = 0;
      for (let i = 0; i < rooms.length; i += 3) {
        const from = rooms[i];
        const to = rooms.filter((r) => r.level === from.level && Math.max(Math.abs(r.x - from.x), Math.abs(r.z - from.z)) <= 24)[(i * 7) % 5];
        w.all(false);
        // a longer way round, or one by the stairs, is the walker's work
        if (!to || w.canReach(from, to, { maxSteps: 16000, adjacentOk: true }) || !w.joined(from, to, 32))
          continue;
        trips++;
        assert.ok(await goTo(from, to, 12), say(null, from, to));
      }
      t.diagnostic(`${name}: ${ways.length} ways, ${trips} trips`);
    });
  }
});
