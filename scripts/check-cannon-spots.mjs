// Checks CANNON_SPOTS coordinates, 3x3 clearance, safe-spots, & multiway.csv flags against CONTENT_ROOT map data.
// Cleanly skips locally when CONTENT_ROOT is not set (same convention as whole-map.mjs).
import fs from "node:fs";
import path from "node:path";
import { loadWorld } from "./world-map.mjs";

const contentRoot = process.env.CONTENT_ROOT;
if (!contentRoot || !fs.existsSync(contentRoot)) {
  console.log("SKIP cannon spot map check: CONTENT_ROOT is not set");
  process.exit(0);
}

class Tile {
  constructor(x, z, level = 0) {
    this.x = x;
    this.z = z;
    this.level = level;
  }
}
globalThis.__rs2b0t ??= { apiVersion: 1, Tile, reader: {}, events: { on: () => () => {} } };

const { CANNON_SPOTS } = await import("../src/data/world.js");

const multiFile = path.join(contentRoot, "maps", "multiway.csv");
if (!fs.existsSync(multiFile))
  throw new Error(`Missing ${multiFile}`);
const mwSet = new Set();
for (const line of fs.readFileSync(multiFile, "utf8").split(/\r?\n/)) {
  const m = line.match(/^(\d+_\d+_\d+_\d+_\d+)/);
  if (m)
    mwSet.add(m[1]);
}
const isMultiway = (x, z, lv) => mwSet.has(`${lv}_${x >> 6}_${z >> 6}_${(x & 63) & ~7}_${(z & 63) & ~7}`);
const world = loadWorld(contentRoot);

console.log(`check-cannon-spots: verifying ${Object.keys(CANNON_SPOTS).length} spots against ${contentRoot}`);
for (const [key, spot] of Object.entries(CANNON_SPOTS)) {
  const { x, z } = spot.tile;
  const lv = spot.tile.level ?? 0;
  if (!Number.isInteger(x) || !Number.isInteger(z) || !Number.isInteger(lv))
    throw new Error(`Invalid tile for cannon spot ${key}`);
  const actualMw = isMultiway(x, z, lv);
  if (actualMw !== !!spot.multiway)
    throw new Error(`multiway mismatch for ${key} (${x},${z},${lv}): spot says ${!!spot.multiway}, multiway.csv says ${actualMw}`);
  if (spot.multiway || spot.caged) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (!world.free(world.node(x + dx, z + dz, lv)))
          throw new Error(`3x3 cannon footprint blocked for ${key} at (${x + dx},${z + dz},${lv})`);
      }
    }
  }
  if (spot.safeSpot) {
    const sx = spot.safeSpot.x, sz = spot.safeSpot.z, slv = spot.safeSpot.level ?? 0;
    if (!world.free(world.node(sx, sz, slv)))
      throw new Error(`safeSpot blocked for ${key} at (${sx},${sz},${slv})`);
  }
  const mode = spot.multiway ? "multiway" : spot.caged ? "caged" : "single-way";
  const safe = spot.safeSpot ? `safe=(${spot.safeSpot.x},${spot.safeSpot.z},${spot.safeSpot.level ?? 0})` : "no-safeSpot";
  console.log(`  ok ${key}: (${x},${z},${lv}) [${mode}] ${safe}`);
}
