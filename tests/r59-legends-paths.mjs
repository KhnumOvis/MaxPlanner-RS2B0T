// Legends' Quest: the bot knows which side of the jungle band, the guild's fence and Shilo's gate it is on, and every walk has a way
import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { existsSync, readFileSync } from "node:fs";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
let here, walks, open;
const walk = async (t) => { walks.push(`${t.x},${t.z}`); here = new Tile(t.x, t.z, t.level); return true; };
const carried = [714, 1359, 975].map((id) => ({ id, name: `item ${id}`, count: 1 })); // notes, rune axe, machete
const nothing = { where: () => nothing, within: () => nothing, withinOf: () => nothing, action: () => nothing, results: () => [], nearest: () => null };
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, Tile, Game: { tile: () => here, inCombat: () => false }, events: { on: () => () => 0 },
  Skills: { level: () => 70, effective: () => 70, hpFraction: () => 1 },
  Inventory: { items: () => carried, countById: (id) => carried.filter((i) => i.id === id).length, freeSlots: () => 20 }, Equipment: { items: () => [] },
  Locs: { query: () => nothing }, Npcs: { query: () => nothing },
  ChatDialog: { isOpen: () => false }, Execution: { delayTicks: async () => {}, delayUntil: async (f) => Boolean(f()) },
  Reachability: { canReach: () => true, canStep: (a, b) => open(b) }, Traversal: { walkResilient: walk, walkTo: walk }
}, { get: (o, k) => k in o ? o[k] : new Proxy(() => undefined, { get: () => () => null }) });

const C = await import("../src/quests/legendsCommon.js");
const { legChopBand, legForester, legLeaveVillage } = await import("../src/quests/legendsJungle.js");
const { walkLimitMs } = await import("../src/services/navigation/longWalks.js");
const { LEG_AT, LEG_GEMS, LEG_SOILS, LEG_TOTEMS, legInBand, legInGuild, legInJungle, legInVillage, legPocket, legStepAside, legZone } = C;
const T = (x, z, l) => new Tile(x, z, l), at = (t) => `${t.x},${t.z}`;
const bot = () => ({ log: () => {}, walked: [], async safeWalkNear(t) { this.walked.push(at(t)); return true; } }), job = () => ({ data: {}, stage: "" });
beforeEach(() => { here = T(2816, 2940); walks = []; open = () => true; });

test("open ground by the foresters is no jungle, the jungle's eastern end is", () => {
  for (const t of [T(2825, 2939), T(2858, 2939), T(2820, 2941), T(2944, 2950)])
    assert.equal(legZone(t), "mainland", at(t));
  for (const t of [T(2816, 2939), T(2950, 2943), T(2945, 2881), T(2790, 2910)])
    assert.equal(legZone(t), "jungle", at(t));
});
test("beside the forester the bot goes to the mouth to cut its way in", async () => {
  here = T(2825, 2939);
  const b = bot();
  assert.equal(await legChopBand(b, job(), true), false);
  assert.deepEqual([b.walked, walks], [[at(LEG_AT.mouth)], []]);
  assert.equal(await legChopBand(b, job(), false), true, "already out");
});
test("in a gap of the band the bot goes back to the crossing", async () => {
  for (const into of [true, false]) {
    here = T(2807, 2937); walks = [];
    await legChopBand(bot(), job(), into);
    assert.deepEqual(walks, [at(LEG_AT.inside)]);
  }
});
test("out of Shilo by the gate first, to the jungle mouth and to the forester", async () => {
  const b = bot();
  here = LEG_AT.obli;
  assert.equal(await legLeaveVillage(b, job()), true);
  assert.equal(await legForester(b, job()), "moving");
  here = T(2880, 2952);
  assert.equal(await legLeaveVillage(b, job()), false);
  await legForester(b, job());
  assert.deepEqual(b.walked, ["2880,2952", "2880,2952", at(LEG_AT.forester)]);
});
test("beside the guild's fence the bot is not in the guild", () => {
  for (const t of [T(2740, 3360), T(2713, 3370), T(2725, 3355), T(2728, 3349), T(2728, 3390), T(2728, 3370, 1)])
    assert.equal(legInGuild(t), false, at(t));
  for (const t of [T(2728, 3350), T(2728, 3363), LEG_AT.study, LEG_AT.cupboard, LEG_AT.hall])
    assert.equal(legInGuild(t), true, at(t));
});
test("the step aside goes to a side that is open", async () => {
  here = T(2786, 9328);
  open = (t) => t.x !== 2787;
  await legStepAside();
  assert.deepEqual(walks, ["2785,9328"]);
  here = T(2786, 9328); walks = []; open = () => false;
  await legStepAside();
  assert.deepEqual(walks, ["2787,9328"]);
});

const ROOT = process.env.CONTENT_ROOT;
test("on the server's map", { skip: (!ROOT || !existsSync(`${ROOT}/maps`)) && "no CONTENT_ROOT" }, async (t) => {
  const { loadWorld } = await import("../scripts/world-map.mjs");
  const world = loadWorld(ROOT), shilo = (g) => g === "shilo", N = (p) => world.node(p.x, p.z, p.level ?? 0);
  const toBank = world.walkTo(LEG_AT.shiloBank, { opens: shilo }), toMouth = world.walkTo(LEG_AT.mouth, { opens: shilo });
  const from = (start, shut = () => false) => {
    const seen = new Set([N(start)]);
    for (const n of seen)
      for (const [to] of world.nextTo(n))
        if (!shut(world.tile(n), world.tile(to)))
          seen.add(to);
    return seen;
  };
  const jungle = from(LEG_AT.inside);
  const wrong = (x1, x2, z1, z2, isIn, expected) => {
    const out = [];
    for (let x = x1; x <= x2; x++)
      for (let z = z1; z <= z2; z++) {
        const n = world.node(x, z, 0), want = n >= 0 && world.free(n) ? expected(n) : null;
        if (want !== null && isIn(T(x, z)) !== want)
          out.push(`${x},${z}`);
      }
    return out;
  };
  await t.test("jungle and mainland are told apart on every tile", () =>
    assert.deepEqual(wrong(2740, 3010, 2860, 2960, legInJungle, (n) => jungle.has(n) ? true : toBank[n] >= 0 ? false : null), []));
  await t.test("inside and outside of the guild's fence too", () => {
    const fence = (a, b) => Math.min(a.z, b.z) === 3349 && Math.max(a.z, b.z) === 3350;
    const guild = from(T(2728, 3352), fence), outside = from(T(2728, 3345), fence);
    assert.ok(!outside.has(N(T(2728, 3352))));
    assert.deepEqual(wrong(2690, 2770, 3330, 3410, legInGuild, (n) => guild.has(n) ? true : outside.has(n) ? false : null), []);
  });
  await t.test("inside the village, every way to the jungle leads over its gate", () => {
    const near = [];
    for (let x = 2800; x <= 2900; x++)
      for (let z = 2940; z <= 3020; z++)
        if (legInVillage(T(x, z)) && toMouth[world.node(x, z, 0)] >= 0 && toMouth[world.node(x, z, 0)] <= toMouth[N(LEG_AT.villageOut)])
          near.push(`${x},${z}`);
    assert.deepEqual(near, []);
    assert.ok([LEG_AT.shiloBank, LEG_AT.obli, LEG_AT.gemRocks].every(legInVillage) && !legInVillage(LEG_AT.villageOut));
  });
  await t.test("the walks out of the village and to the jungle have the time they need", () => {
    const out = world.walkTo(LEG_AT.villageOut, { opens: shilo });
    for (const p of [LEG_AT.shiloBank, LEG_AT.obli, LEG_AT.gemRocks])
      assert.ok(out[N(p)] > 0 && walkLimitMs(p, LEG_AT.villageOut) >= out[N(p)] * 600, `${at(p)}: ${out[N(p)]} tiles`);
    assert.ok(walkLimitMs(LEG_AT.villageOut, LEG_AT.mouth) >= toMouth[N(LEG_AT.villageOut)] * 600);
  });
  await t.test("every place in the jungle can be walked to", () => {
    const near = (p, r) => { for (let x = p.x - r; x <= p.x + r; x++) for (let z = p.z - r; z <= p.z + r; z++) if (jungle.has(world.node(x, z, 0))) return true; return false; };
    for (const key of ["mapWest", "mapMiddle", "mapEast", "roarer"])
      assert.ok(near(LEG_AT[key], 2), key);
    for (const p of [LEG_AT.inside, LEG_AT.mossy, LEG_AT.pool, LEG_AT.reeds, ...LEG_SOILS.map((s) => T(s.x - 1, s.z))])
      assert.ok(jungle.has(N(p)), at(p));
    for (const p of LEG_TOTEMS)
      assert.ok(near(p, 2), at(p));
  });
  await t.test("every crossing of the caves is stood at from its own side", () => {
    const text = readFileSync(new URL("../src/quests/legendsCaves.js", import.meta.url), "utf8"), stands = [...text.matchAll(/^  (\w+): \{ stand: legTile\((\d+), (\d+)\)/gm)];
    assert.ok(stands.length >= 30, `${stands.length}`);
    for (const [, pocket, x, z] of stands) {
      assert.equal(legPocket(T(+x, +z)), pocket, `${x},${z}`);
      assert.ok(world.free(world.node(+x, +z, 0)), `${x},${z}`);
    }
    const gems = from(T(2770, 9299));
    for (const { rock } of LEG_GEMS)
      assert.ok([-1, 0, 1].some((dx) => [-1, 0, 1].some((dz) => gems.has(world.node(rock.x + dx, rock.z + dz, 0)))), at(rock));
  });
});
