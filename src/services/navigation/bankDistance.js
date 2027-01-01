// src/services/navigation/bankDistance.js: How far it is to a bank on foot, from the table made out of the server's map
import { BANK_DISTANCES, BANK_DISTANCE_PIECE, BANK_DISTANCE_STANDS, BANK_DISTANCE_STEP } from "../../data/bankDistances.js";
import { getTileCoords } from "../../core/abiHelpers.js";

const NO_BANK_WAY = 36 * 36 - 1;
// A bank that the table knows no way to comes after all that it does
const UNKNOWN_BANK_WAY = 100000;

// Dungeons lie 6400 tiles north of the place above them
const bankSurfaceZ = (c) => c.z >= 6400 ? c.z % 6400 : c.z;

// One piece of the map: the steps to each bank, as two base-36 digits
const bankRow = (c) => BANK_DISTANCES[`${Math.floor(c.x / BANK_DISTANCE_PIECE)}_${Math.floor(c.z / BANK_DISTANCE_PIECE)}`];
const stepsAt = (row, i) => parseInt(row.slice(i * 2, i * 2 + 2), 36);

// At most about how many tiles it is on foot between two places: over the bank that lies best for both. Null when the table has no
// way between them.
export function walkTilesAtMost(from, to) {
  const a = getTileCoords(from), b = getTileCoords(to);
  const ra = a && bankRow(a), rb = b && bankRow(b);
  if (!ra || !rb)
    return null;
  let best = Infinity;
  for (let i = 0; i < BANK_DISTANCE_STANDS.length; i++) {
    const x = stepsAt(ra, i), y = stepsAt(rb, i);
    if (x !== NO_BANK_WAY && y !== NO_BANK_WAY)
      best = Math.min(best, x + y);
  }
  return best === Infinity ? null : best * BANK_DISTANCE_STEP;
}

// About how many tiles it is on foot from `from` to the bank standing at `bankTile`. Where the table has nothing to say, the
// straight line on the surface counts, behind every bank that there is a known way to.
export function bankWalkTiles(from, bankTile) {
  const a = getTileCoords(from), b = getTileCoords(bankTile);
  if (!a || !b)
    return Infinity;
  const line = Math.hypot(a.x - b.x, bankSurfaceZ(a) - bankSurfaceZ(b));
  // Right there: no table is needed, and a piece of the map is too coarse for it
  if ((a.level ?? 0) === (b.level ?? 0) && Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)) <= 10)
    return line;
  const row = bankRow(a);
  const at = BANK_DISTANCE_STANDS.findIndex((s) => s.level === (b.level ?? 0) && Math.max(Math.abs(s.x - b.x), Math.abs(s.z - b.z)) <= 8);
  const steps = row && at >= 0 ? stepsAt(row, at) : NO_BANK_WAY;
  return steps === NO_BANK_WAY ? UNKNOWN_BANK_WAY + line : steps * BANK_DISTANCE_STEP;
}
