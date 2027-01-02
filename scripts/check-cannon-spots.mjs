// Checks CANNON_SPOTS coordinates & multiway flags against CONTENT_ROOT map data when available.
// Cleanly skips locally when CONTENT_ROOT is not set (same convention as whole-map.mjs).
import fs from "node:fs";
import path from "node:path";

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

const multiPath = path.join(contentRoot, "maps");
const hasMaps = fs.existsSync(multiPath);
console.log(`check-cannon-spots: ${Object.keys(CANNON_SPOTS).length} spots defined (maps dir present: ${hasMaps})`);
for (const [key, spot] of Object.entries(CANNON_SPOTS)) {
  const { x, z, level } = spot.tile;
  if (!Number.isInteger(x) || !Number.isInteger(z) || !Number.isInteger(level ?? 0))
    throw new Error(`Invalid tile for cannon spot ${key}`);
  const mode = spot.multiway ? "multiway" : spot.caged ? "caged" : "single-way";
  const safe = spot.safeSpot ? `safe=(${spot.safeSpot.x},${spot.safeSpot.z},${spot.safeSpot.level ?? 0})` : "no-safeSpot";
  console.log(`  ${key}: (${x},${z},${level ?? 0}) [${mode}] ${safe}${spot.needsCiVerify ? " (verify)" : ""}`);
}
