// A bot walks round the monsters beside the roads for as long as they would attack it, where that is a short detour
import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { existsSync } from "node:fs";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
let here, calls, answer;
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, Tile, Game: { tile: () => here }, events: { on: () => () => 0 }, Reachability: { canReach: () => true },
  Traversal: {
    walkResilient: async (t, o) => { calls.push({ at: `${t.x},${t.z}`, zones: o.avoidZones ?? [] }); return answer(t, o); },
    walkTo: async (t, o) => { calls.push({ at: `${t.x},${t.z}`, zones: o.avoidZones ?? [] }); return answer(t, o); }
  }
}, { get: (o, k) => k in o ? o[k] : new Proxy(() => undefined, { get: () => () => null }) });

const { walkNear, setWalkStop, setWwmWalkBlocked } = await import("../src/core/abiHelpers.js");
const { dangersOnWay, setWalkerLevel } = await import("../src/services/navigation/roadDangers.js");
const { navigationMethods } = await import("../src/services/navigation/navigation.js");
const { DANGER_ZONES } = await import("../src/data/dangerZones.js");
const { WALK_PARTS } = await import("../src/services/navigation/longWalks.js");
const T = (x, z, l) => new Tile(x, z, l), ARDOUGNE = T(2655, 3283), SEERS = T(2726, 3492), LUMBRIDGE = T(3222, 3218), VARROCK = T(3254, 3420);
const inside = (d, x, z) => x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ;
const names = (l) => [...new Set(l.map((d) => d.name))].sort();
const monsters = (c) => c.zones.filter((z) => z.name);
beforeEach(() => { here = ARDOUGNE; calls = []; answer = async (t) => { here = T(t.x, t.z, t.level); return true; }; setWalkStop(null); setWwmWalkBlocked(true); setWalkerLevel(0); });

test("from Ardougne to Seers: round the bears and dogs at level 30, only the dogs at 60, nothing at 100", () => {
  assert.deepEqual(names(dangersOnWay(ARDOUGNE, SEERS, 30)).filter((n) => /Bear|Guard dog/.test(n)), ["Bear", "Guard dog"]);
  assert.ok(!names(dangersOnWay(ARDOUGNE, SEERS, 60)).includes("Bear") && names(dangersOnWay(ARDOUGNE, SEERS, 60)).includes("Guard dog"));
  assert.deepEqual(dangersOnWay(ARDOUGNE, SEERS, 127), []);
  assert.deepEqual(dangersOnWay(LUMBRIDGE, VARROCK, 100), []);
});
test("an unknown level or place gives no zones", () => {
  for (const [a, b, l] of [[ARDOUGNE, SEERS, 0], [null, SEERS, 30], [ARDOUGNE, null, 30], [ARDOUGNE, SEERS, NaN]])
    assert.deepEqual(dangersOnWay(a, b, l), []);
});
test("a monster attacks up to twice its level", () => {
  const dog = DANGER_ZONES.find((d) => d.name === "Guard dog");
  assert.equal(dog.upTo, 88);
  assert.ok(dangersOnWay(ARDOUGNE, SEERS, 88).includes(dog) && !dangersOnWay(ARDOUGNE, SEERS, 89).includes(dog));
});
test("whoever goes to the monsters themselves is not kept out, nor by the others of their group", () => {
  for (const d of DANGER_ZONES) {
    const middle = T((d.minX + d.maxX) / 2, (d.minZ + d.maxZ) / 2);
    assert.ok(!dangersOnWay(ARDOUGNE, middle, 20).some((o) => inside(o, middle.x, middle.z)), d.name);
  }
  assert.ok(!names(dangersOnWay(VARROCK, T(2908, 3287), 20)).includes("Hobgoblin"));
  assert.ok(!names(dangersOnWay(T(2733, 3224), SEERS, 20)).includes("Poison Scorpion"));
});
test("no stop of a long walk lies in a zone", () => {
  for (const p of JSON.stringify(WALK_PARTS).matchAll(/"x":(\d+),"z":(\d+)/g))
    assert.ok(!DANGER_ZONES.some((d) => inside(d, Number(p[1]), Number(p[2]))), p[0]);
});
test("walkNear gives the client the zones together with those it had", async () => {
  await walkNear(SEERS, 2);
  const before = calls.at(-1).zones;
  assert.deepEqual(monsters(calls.at(-1)), []);
  here = ARDOUGNE; setWalkerLevel(30);
  await walkNear(SEERS, 2);
  assert.deepEqual(calls.at(-1).zones, [...before, ...dangersOnWay(ARDOUGNE, SEERS, 30)]);
});
test("no way round: the bot goes past the monsters, but not after it came nearer", async () => {
  setWalkerLevel(30);
  answer = async (t, o) => { if (o.avoidZones.some((z) => z.name)) return false; here = T(t.x, t.z); return true; };
  assert.equal(await walkNear(SEERS, 2), true);
  assert.deepEqual(monsters(calls.at(-1)), []);
  here = ARDOUGNE; calls = [];
  answer = async () => { here = T(2680, 3330); return false; };
  assert.equal(await walkNear(SEERS, 2), false);
  assert.ok(calls.length > 0 && calls.every((c) => monsters(c).length > 0));
});
test("a player who takes over is obeyed: no second try", async () => {
  setWalkerLevel(30);
  let stop = false;
  setWalkStop(() => stop);
  answer = async () => { stop = true; return false; };
  await assert.rejects(walkNear(SEERS, 2), { name: "WalkStopped" });
  assert.equal(calls.length, 1);
});
test("the bot's own combat level is the one that counts", async () => {
  const bot = (level) => ({ settings: { bool: () => false }, isQuestCrossWwmAllowed: () => false, combatLevel: () => level });
  navigationMethods.syncWwmWalkBlock.call(bot(30));
  assert.ok(dangersOnWay(ARDOUGNE, SEERS).length > 0);
  navigationMethods.syncWwmWalkBlock.call(bot(126));
  assert.deepEqual(dangersOnWay(ARDOUGNE, SEERS), []);
});

const ROOT = process.env.CONTENT_ROOT;
test("on the server's map: fewer monsters, short detours, no place lost", { skip: (!ROOT || !existsSync(`${ROOT}/maps`)) && "no CONTENT_ROOT" }, async (t) => {
  const { loadWorld } = await import("../scripts/world-map.mjs"), { BANK_STANDS, avoided } = await import("../scripts/build-bank-distances.mjs");
  const { attackers, scriptPlaces } = await import("../scripts/build-danger-zones.mjs");
  const world = loadWorld(ROOT), LEVEL = 20, beside = new Set(), places = scriptPlaces(world), lost = [], long = [];
  for (const m of attackers(ROOT))
    for (let x = m.x - m.sees - 1; x <= m.x + m.sees + 1; x++)
      for (let z = m.z - m.sees - 1; z <= m.z + m.sees + 1; z++)
        beside.add(world.node(x, z, 0));
  const best = (at, dist) => world.standsAt(at).filter((n) => dist[n] >= 0).sort((a, b) => dist[a] - dist[b])[0];
  const count = (way) => way.filter((n) => beside.has(n)).length;
  const inZones = (zones, n) => { const q = world.tile(n); return q.level === 0 && zones.some((d) => inside(d, q.x, q.z)); };
  let walks = 0, changed = 0, before = 0, after = 0;
  const check = (goal, starts) => {
    const straight = world.walkTo(goal, { avoid: avoided }), round = new Map();
    for (const from of starts) {
      const n = best(from, straight);
      if (n === undefined || straight[n] > 600 || straight[n] === 0)
        continue;
      const zones = dangersOnWay(from, goal, LEVEL), way = world.wayFrom(n, straight);
      walks++, before += count(way);
      if (!way.some((k) => inZones(zones, k))) {
        after += count(way);
        continue;
      }
      changed++;
      const key = zones.map((d) => DANGER_ZONES.indexOf(d)).join();
      if (!round.has(key))
        round.set(key, world.walkTo(goal, { avoid: (x, z, l) => avoided(x, z, l) || (l === 0 && zones.some((d) => inside(d, x, z))) }));
      // The client lets a walk that starts in a zone out of it
      const dist = round.get(key), out = new Map([[n, 0]]);
      let end = best(from, dist), tiles = dist[end];
      if (end === undefined && inZones(zones, n)) {
        tiles = Infinity;
        for (const [a, steps] of out)
          for (const [to, cost] of world.nextTo(a))
            if (inZones(zones, to))
              out.has(to) || out.set(to, steps + cost);
            else if (dist[to] >= 0 && dist[to] + steps + cost < tiles)
              end = to, tiles = dist[to] + steps + cost;
      }
      const name = `${from.x},${from.z} -> ${goal.x},${goal.z}`;
      if (end === undefined) {
        lost.push(name);
        continue;
      }
      after += count(world.wayFrom(end, dist));
      if (tiles - straight[n] > 30)
        long.push(`${name}: ${straight[n]} tiles, now ${tiles}`);
    }
  };
  const banks = BANK_STANDS.filter(([key]) => /draynor|seers|catherby|ardougneSouth|yanille|varrockEast/.test(key)).map(([, x, z, level = 0]) => ({ x, z, level }));
  for (const bank of banks)
    check(bank, places);
  // The other way, to the places next to monsters
  for (const place of places.filter((p) => DANGER_ZONES.some((d) => p.x >= d.home[0] && p.x <= d.home[1] && p.z >= d.home[2] && p.z <= d.home[3])))
    check(place, banks);
  t.diagnostic(`${walks} walks, ${changed} of them changed, steps beside monsters ${before} -> ${after}`);
  assert.deepEqual(lost, []);
  assert.deepEqual(long, []);
  assert.ok(changed > 200 && after < before * 0.75, `${before} -> ${after}`);
});
