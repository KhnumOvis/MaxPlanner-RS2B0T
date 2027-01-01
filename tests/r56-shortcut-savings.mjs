// An agility shortcut is taken only where the server's map says that it shortens the way
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
globalThis.__rs2b0t = new Proxy({ apiVersion: 1, Tile, Skills: { level: () => 99, effective: () => 99, hpFraction: () => 1 }, Game: { tile: () => null }, events: { on: () => () => 0 } },
  { get: (o, k) => k in o ? o[k] : new Proxy(() => undefined, { get: () => () => null }) });
const { SHORTCUTS_2004, selectShortcutForLeg } = await import("../src/services/navigation/shortcuts.js");
const { SHORTCUT_AREAS } = await import("../src/data/shortcutAreas.js");
const T = (x, z, l) => new Tile(x, z, l), pick = (from, to, o = {}) => selectShortcutForLeg(from, to, { agilityLevel: 99, hasHp: () => true, ...o });
const way = (c) => c && `${c.shortcut.id} ${c.entry.x},${c.entry.z}`;

test("passing by the moss giants' island: nobody swings over, on the way to the island and back they do", () => {
  for (const [a, b] of [[T(2715, 3205), T(2680, 3190)], [T(2729, 3193), T(2644, 3239)], [T(2712, 3215), T(2695, 3180)], [T(2720, 3210), T(2772, 3225)]])
    assert.equal(pick(a, b), null);
  assert.equal(way(pick(T(2712, 3209), T(2698, 3207))), "brimhaven_moss_swing_to 2709,3209");
  assert.equal(way(pick(T(2698, 3207), T(2772, 3225))), "brimhaven_moss_swing_back 2705,3205");
  assert.equal(pick(T(2698, 3207), T(2695, 3205)), null);
});
test("the detours that were measured are gone", () => {
  for (const [a, b] of [[T(2584, 9536), T(2520, 9572)], [T(2602, 3493), T(2633, 3477)], [T(2886, 3053), T(2850, 2989)], [T(3130, 9984), T(3091, 9999)]])
    assert.equal(pick(a, b), null);
});
test("from the coal trucks to Seers' bank and back over the log", () => {
  assert.equal(way(pick(T(2585, 3480), T(2726, 3492))), "coal_trucks_log 2598,3477");
  assert.equal(way(pick(T(2608, 3478), T(2582, 3481))), "coal_trucks_log 2603,3477");
});
test("level, pause and floor still count, and a shortcut without an area is never taken", () => {
  const a = T(2585, 3480), b = T(2726, 3492);
  assert.equal(pick(a, b, { agilityLevel: 19 }), null);
  assert.equal(pick(a, b, { isOnCooldown: () => true }), null);
  assert.equal(pick(a, b, { hasHp: () => false }), null);
  assert.equal(pick(T(a.x, a.z, 1), T(b.x, b.z, 1)), null);
  assert.equal(pick(a, b, { shortcuts: SHORTCUTS_2004.map((s) => ({ ...s, id: "new" })) }), null);
  for (const s of SHORTCUTS_2004)
    assert.ok(SHORTCUT_AREAS[s.id], s.id);
});

const ROOT = process.env.CONTENT_ROOT;
test("on the server's map", { skip: (!ROOT || !existsSync(`${ROOT}/maps`)) && "no CONTENT_ROOT" }, async (t) => {
  const { loadWorld } = await import("../scripts/world-map.mjs"), { ENDS, MIN_SAVING, areasSource, floods, shortcutAreas } = await import("../scripts/build-shortcut-areas.mjs");
  const world = loadWorld(ROOT), flood = floods(world), at = (x, z) => world.node(x, z, 0);
  await t.test("the file is the one the map gives", () => {
    assert.ok(readFileSync(new URL("../src/data/shortcutAreas.js", import.meta.url), "utf8").replace(/\r\n/g, "\n") === areasSource(shortcutAreas(world)), "run scripts/build-shortcut-areas.mjs");
    assert.deepEqual(ENDS, SHORTCUTS_2004.map((s) => [s.id, [s.sideA.x, s.sideA.z], [s.sideB.x, s.sideB.z]]));
  });
  await t.test("every shortcut that is taken saves walking, also for who may use all doors", () => {
    const used = new Map(), bad = [];
    let asked = 0;
    for (const s of SHORTCUTS_2004)
      for (const entry of s.twoWay ? [s.sideA, s.sideB] : [s.sideA])
        for (const all of [false, true]) {
          const toEntry = flood([entry.x, entry.z], { all, outward: false }), exit = entry === s.sideA ? s.sideB : s.sideA, after = flood([exit.x, exit.z], { all });
          for (let dx = -16; dx <= 16; dx += 16)
            for (let dz = -16; dz <= 16; dz += 16) {
              const from = T(entry.x + dx, entry.z + dz);
              if (!world.free(at(from.x, from.z)) || toEntry[at(from.x, from.z)] < 0)
                continue;
              let direct = null;
              for (let x = entry.x - 126; x <= entry.x + 126; x += 7)
                for (let z = entry.z - 126; z <= entry.z + 126; z += 7) {
                  const n = at(x, z);
                  if (n < 0 || !world.free(n) || after[n] < 0)
                    continue;
                  asked++;
                  const c = pick(from, T(x, z));
                  if (c?.shortcut !== s || c.entry !== entry)
                    continue;
                  direct ??= flood([from.x, from.z], { all });
                  used.set(s.id, (used.get(s.id) ?? 0) + 1);
                  const over = toEntry[at(from.x, from.z)] + 5 + after[n];
                  if (direct[n] >= 0 && direct[n] - over < MIN_SAVING)
                    bad.push(`${s.id}: ${from.x},${from.z} -> ${x},${z}: ${direct[n]} tiles, ${over} over the shortcut`);
                }
            }
        }
    t.diagnostic(`${[...used.values()].reduce((a, b) => a + b, 0)} of ${asked} walks over a shortcut, ${bad.length} of them no shorter`);
    assert.deepEqual(bad, []);
    assert.ok(used.get("coal_trucks_log") > 100 && used.get("karamja_log_balance") > 20, JSON.stringify([...used]));
  });
});
