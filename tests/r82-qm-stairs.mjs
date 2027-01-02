// node --test tests/r82-qm-stairs.mjs
// Offline tests for climbToShop (Scavvo / Champions' Guild staircase 1722 & Helemos 1738).
import test from "node:test";
import assert from "node:assert/strict";

class Tile {
  constructor(x, z, level = 0) {
    this.x = x;
    this.z = z;
    this.level = level;
  }
}

let W;
const reset = (opts = {}) => {
  W = {
    tile: opts.tile ?? new Tile(3189, 3356, 0),
    locs: opts.locs ?? [],
    walkableFn: opts.walkableFn ?? (() => true),
    walkedTo: [],
    interacted: []
  };
};

globalThis.__rs2b0t = {
  apiVersion: 1,
  Tile,
  Game: { tile: () => W.tile, ingame: () => true, inCombat: () => false, tick: () => 1 },
  Reachability: {
    canReach: () => true,
    walkable: (t) => W.walkableFn(t),
    canStep: () => true,
    probeable: () => true
  },
  Traversal: {
    walkResilient: async (t) => { W.tile = new Tile(t.x, t.z, t.level ?? 0); return true; }
  },
  Locs: {
    query: () => {
      let list = W.locs.slice();
      const q = {
        where: (fn) => { list = list.filter(fn); return q; },
        withinOf: (c, r) => {
          list = list.filter((l) => {
            const t = l.tile();
            return Math.max(Math.abs(t.x - c.x), Math.abs(t.z - c.z)) <= r;
          });
          return q;
        },
        within: (r) => {
          list = list.filter((l) => {
            const t = l.tile();
            return Math.max(Math.abs(t.x - W.tile.x), Math.abs(t.z - W.tile.z)) <= r;
          });
          return q;
        },
        results: () => list,
        nearest: () => list[0] ?? null
      };
      return q;
    }
  },
  Execution: { delayTicks: async () => {}, delayUntil: async (fn) => !!fn(), delayMs: async () => {} }
};

const { SHOP_OPTIONS } = await import("../src/data/shops.js");
const { qmProcurementMethods } = await import("../src/mesh/quartermaster/procurement.js");

const scavvo = SHOP_OPTIONS[1079].find((s) => s.npc === "Scavvo");
const makeBot = () => ({
  ...qmProcurementMethods,
  logs: [],
  log(m) { this.logs.push(m); },
  safeWalkNear: async (t) => {
    W.walkedTo.push([t.x, t.z, t.level ?? 0]);
    W.tile = new Tile(t.x, t.z, t.level ?? 0);
    return true;
  }
});

test("climbToShop rotates off side-railing tile onto open foot of Champions' Guild stairs (1722) to reach Scavvo", async () => {
  // Only climbing from the north foot (z === 3358) succeeds; side tile (3189, 3356) fails like the live screenshot!
  const stairs = {
    id: 1722,
    name: "Staircase",
    tile: () => new Tile(3188, 3355, 0),
    actions: () => ["Climb-up"],
    interact: async (op) => {
      W.interacted.push([W.tile.x, W.tile.z, op]);
      if (op === "Climb-up" && W.tile.z === 3358) {
        W.tile = new Tile(3189, 3356, 1);
        return true;
      }
      return true; // mimics client queueing Climb-up without changing floor when blocked by railing
    }
  };
  reset({
    tile: new Tile(3189, 3356, 0),
    locs: [stairs],
    walkableFn: (t) => !(t.x === 3188 && t.z === 3355) // SW corner occupied by staircase
  });
  const bot = makeBot();

  // Attempt 1 from side tile fails & logs diagnostic
  assert.equal(await bot.climbToShop(scavvo), "failed");
  assert.ok(bot.logs.some((l) => /still on floor 0/.test(l)));

  // Attempt 2 rotates to the open foot (3188, 3358, 0) and climbs up to floor 1!
  assert.equal(await bot.climbToShop(scavvo), "on_the_way");
  assert.equal(W.tile.level, 1);
  assert.equal(await bot.climbToShop(scavvo), "there");
});

test("climbToShop walks closer before clicking when >2 tiles away (no clicking from across room)", async () => {
  reset({
    tile: new Tile(3192, 3356, 0), // 3 tiles away from stand (3189, 3356) — previously skipped walking!
    locs: [{
      id: 1722,
      name: "Staircase",
      tile: () => new Tile(3188, 3355, 0),
      actions: () => ["Climb-up"],
      interact: async () => { W.interacted.push([W.tile.x, W.tile.z]); return true; }
    }]
  });
  const bot = makeBot();
  assert.equal(await bot.climbToShop(scavvo), "on_the_way");
  assert.equal(W.walkedTo.length, 1);
  assert.equal(W.interacted.length, 0);
});

test("climbToShop falls back to same-floor action-matching stairs when id differs and ignores wrong floor", async () => {
  reset({
    tile: new Tile(3189, 3356, 0),
    locs: [
      {
        id: 1722,
        name: "Staircase",
        tile: () => new Tile(3188, 3355, 1), // wrong floor — must be ignored!
        actions: () => ["Climb-up"],
        interact: async () => { throw new Error("must not click floor-1 stairs"); }
      },
      {
        id: 9999,
        name: "Staircase",
        tile: () => new Tile(3188, 3355, 0),
        actions: () => ["Walk-up"],
        interact: async (op) => {
          W.interacted.push(op);
          if (op === "Walk-up") {
            W.tile = new Tile(3189, 3356, 1);
            return true;
          }
          return false;
        }
      }
    ]
  });
  const bot = makeBot();
  assert.equal(await bot.climbToShop(scavvo), "on_the_way");
  assert.equal(W.tile.level, 1);
  assert.deepEqual(W.interacted, ["Walk-up"]);
});
