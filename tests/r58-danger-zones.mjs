// src/data/dangerZones.js is what scripts/build-danger-zones.mjs makes of the server's map (on its own, because that takes most of a minute)
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";

const ROOT = process.env.CONTENT_ROOT;
test("the danger zones are the ones the map gives", { skip: (!ROOT || !existsSync(`${ROOT}/maps`)) && "no CONTENT_ROOT" }, async () => {
  const { loadWorld } = await import("../scripts/world-map.mjs"), { dangerZones, zonesSource } = await import("../scripts/build-danger-zones.mjs");
  const file = readFileSync(new URL("../src/data/dangerZones.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.ok(file === zonesSource(dangerZones(loadWorld(ROOT), ROOT).zones), "run scripts/build-danger-zones.mjs");
});
