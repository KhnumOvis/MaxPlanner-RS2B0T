// Training Phase 6: Mesh specialization routing & measured XP/hr, GP/hr, tiles/sec telemetry loop.
import assert from "node:assert/strict";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
globalThis.__rs2b0t = { apiVersion: 1, Tile, reader: {}, events: { on: () => () => {} } };

const {
  blendObservedRates,
  computeTelemetryRates,
  createTelemetryStore,
  recordTelemetrySample,
  routeMeshSpecialization
} = await import("../src/planner/synergyPipelines.js");
const { buildAccountCache, buildAccountPlan } = await import("../src/planner/accountPlan.js");
const { DEFAULT_RATES } = await import("../src/data/combat.js");
const { xpForLevel } = await import("../src/planner/engine.js");

test("routeMeshSpecialization gates on quests, levels, disabled skills, and prefers idle + bonus quest peers", () => {
  const peers = [
    {
      peerId: "p-noquest",
      levels: { runecraft: 80, herblore: 70, magic: 60 },
      quests: {},
      busy: false
    },
    {
      peerId: "p-busy-rc",
      levels: { runecraft: 55, herblore: 45, magic: 70 },
      quests: { "rune mysteries": true, "druidic ritual": true, lostCity: false, heroesQuest: true },
      busy: true,
      queueLen: 2
    },
    {
      peerId: "p-idle-cosmic",
      levels: { runecraft: 54, herblore: 1, magic: 50 },
      quests: new Map([["rune mysteries", "complete"], ["lost city", "complete"]]),
      busy: false
    },
    {
      peerId: "p-disabled",
      levels: { runecraft: 99 },
      quests: { "rune mysteries": true, lostCity: true },
      disabledSkills: ["runecraft"],
      busy: false
    },
    {
      peerId: "qm",
      role: "quartermaster",
      levels: { runecraft: 99, magic: 99 },
      quests: { "rune mysteries": true, heroesQuest: true },
      busy: false
    }
  ];

  // p-idle-cosmic wins Runecraft via idle + Lost City bonus; p-noquest/p-disabled/qm rejected
  const rc = routeMeshSpecialization(peers, "runecraft");
  assert.equal(rc.peer?.peerId, "p-idle-cosmic");
  assert.ok(!rc.candidates.some((c) => ["p-noquest", "p-disabled", "qm"].includes(c.peer.peerId)));

  // Herblore requires Druidic Ritual + lvl 3 -> only p-busy-rc qualifies
  const herb = routeMeshSpecialization(peers, "herblore");
  assert.equal(herb.peer?.peerId, "p-busy-rc");
  assert.equal(routeMeshSpecialization(peers, "herblore", { allowBusy: false }).peer, null);

  // glory_recharge allows Quartermaster (who holds Heroes' Quest + Magic 99)
  const glory = routeMeshSpecialization(peers, "glory_recharge");
  assert.equal(glory.peer?.peerId, "qm");

  // Unknown role returns null safely
  assert.equal(routeMeshSpecialization(peers, "slayer").peer, null);
});

test("telemetry tracker computes XP/hr, GP/hr, tiles/sec, bounds window, and clamps outliers", () => {
  const store = createTelemetryStore({ maxSamples: 3 });
  assert.equal(recordTelemetrySample(store, "agility", { xpDelta: 100, elapsedMs: 0 }), false);
  assert.equal(recordTelemetrySample(store, "agility", { xpDelta: 100, elapsedMs: -500 }), false);

  // 1800ms = 0.0005 hr; 18 xp = 36,000 xp/hr; 3.6 tiles = 2.0 tiles/sec
  assert.equal(recordTelemetrySample(store, "agility", { xpDelta: 500, gpDelta: 1000, tiles: 100, elapsedMs: 1000 }), true);
  const spike = computeTelemetryRates(store, "agility");
  assert.equal(spike.xpPerHr, 600000); // clamped from 1,800,000
  assert.equal(spike.tilesPerSec, 4);  // clamped from 100

  // Fill window with clean 60s samples (maxSamples = 3 drops the spike after 3 more)
  for (let i = 0; i < 3; i++)
    recordTelemetrySample(store, "agility", { xpDelta: 500, gpDelta: 2000, tiles: 90, elapsedMs: 60000 });
  const clean = computeTelemetryRates(store, "agility");
  assert.equal(clean.samples, 3);
  assert.equal(clean.elapsedMs, 180000);
  assert.equal(clean.xpPerHr, 30000);
  assert.equal(clean.gpPerHr, 120000);
  assert.equal(clean.tilesPerSec, 1.5);
});

test("blendObservedRates updates rates only after minElapsedMs and feeds buildAccountPlan cleanly", () => {
  const store = createTelemetryStore();
  recordTelemetrySample(store, "mining", { xpDelta: 100, elapsedMs: 10000 });
  assert.equal(blendObservedRates(DEFAULT_RATES, store, { alpha: 0.5, minElapsedMs: 60000 }).mining, DEFAULT_RATES.mining);

  // Add 50s more at 60,000 xp/hr total (60s = 1000 xp total)
  recordTelemetrySample(store, "mining", { xpDelta: 900, elapsedMs: 50000 });
  const blended = blendObservedRates(DEFAULT_RATES, store, { alpha: 0.5, minElapsedMs: 60000 });
  assert.equal(blended.mining, Math.round(DEFAULT_RATES.mining * 0.5 + 60000 * 0.5));

  const cache = buildAccountCache({ xp: { mining: xpForLevel(40) }, rates: blended });
  const plan = buildAccountPlan(cache, { milestones: { mining: [41] } });
  assert.ok(plan.candidates.some((c) => c.skill === "mining"));
});
