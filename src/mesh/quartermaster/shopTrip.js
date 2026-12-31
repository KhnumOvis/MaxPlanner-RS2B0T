// src/mesh/quartermaster/shopTrip.js: Which shops to visit, in what order, and what to buy in each: the whole trip at once
import { isKaramjaTile } from "../../core/abiHelpers.js";
import { WHITE_WOLF_DIVIDER_X } from "../../data/items.js";

// Everything is counted in tiles to walk, so that it can be added up. These are estimates, not measurements.
var TRIP_STOP = 90; // one more shop: the way past a bank first (he shops with coins only), and the talking
var TRIP_CROSSING = 350; // tunnel, boats or teleport, on top of the way to and from the docks
var TRIP_GP_PER_TILE = 5; // coins worth one tile
var TRIP_SHORT = 1500; // coming home with none of the pieces still missing of an item; for half of them half of this
var TRIP_WITHOUT = 100000; // an item he could have had, and brings none of: never worth it
var TRIP_DOCKS = { west: { x: 2675, z: 3275 }, east: { x: 3027, z: 3218 } };

export const shopSideOf = (tile) => tile.x < WHITE_WOLF_DIVIDER_X ? "west" : "east";

// Caves lie 6400 tiles further on the map than the place above them.
const surfaceZ = (tile) => tile.z >= 6400 ? tile.z - 6400 : tile.z;
const flat = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(surfaceZ(a) - surfaceZ(b)));

export function tripDistance(a, b) {
  const karamja = [isKaramjaTile(a), isKaramjaTile(b)];
  if (karamja[0] && karamja[1])
    return flat(a, b);
  if (karamja[0] || karamja[1]) { // half way over already
    const land = karamja[0] ? b : a;
    return TRIP_CROSSING / 2 + flat(TRIP_DOCKS[shopSideOf(land)], land);
  }
  const from = shopSideOf(a), to = shopSideOf(b);
  return from === to ? flat(a, b) : flat(a, TRIP_DOCKS[from]) + TRIP_CROSSING + flat(TRIP_DOCKS[to], b);
}

// What `qty` pieces cost: each piece taken makes the next one dearer, up to six times the price. `gone`: taken before.
export function shopCost(shop, qty, gone = 0) {
  const step = (shop.climb ?? 0) / 1000;
  let sum = qty;
  if (step > 0) {
    const steep = Math.max(0, Math.min(qty, Math.ceil(5 / step) - gone)); // pieces before the price stops rising
    sum = steep + step * (steep * gone + steep * (steep - 1) / 2) + (qty - steep) * 6;
  }
  return sum * (shop.approxCost || 10);
}

function tripRoute(stops, start, base) {
  const length = (order) => {
    let sum = 0, at = start;
    for (const s of order) {
      sum += tripDistance(at, s.tile);
      at = s.tile;
    }
    return sum + tripDistance(at, base);
  };
  let order = [], best = length([]);
  for (const stop of stops) {
    const tries = Array.from({ length: order.length + 1 }, (_, i) => [...order.slice(0, i), stop, ...order.slice(i)]);
    const lengths = tries.map(length);
    best = Math.min(...lengths);
    order = tries[lengths.indexOf(best)];
  }
  for (let better = true; better;) { // turn pieces of the way around as long as that makes it shorter
    better = false;
    for (let i = 0; i < order.length - 1; i++) {
      for (let j = i + 1; j < order.length; j++) {
        const turned = [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)];
        const len = length(turned);
        if (len < best - 1e-6) {
          [order, best, better] = [turned, len, true];
        }
      }
    }
  }
  // Often as long the other way around: then the nearer shop first, his time can run out
  const back = [...order].reverse();
  if (order.length > 1 && length(back) <= best + 1e-6 && tripDistance(start, back[0].tile) < tripDistance(start, order[0].tile))
    order = back;
  return { order, tiles: best };
}

// `wants`: [{ id, qty, options: [{ shop, left }] }], `left` being what is on the shelf. A shop is known by its shopKey().
// Returns { stops: [{ key, shop, tile, items: [{ want, shop, qty }] }], score, tiles, gp }, stops in the order to visit them.
export function planShopTrip(wants, start, base) {
  const keys = [...new Set(wants.flatMap((w) => w.options.map((o) => shopKey(o.shop))))];
  const known = new Map();
  const judge = (chosen) => {
    const name = [...chosen].sort().join("|");
    if (known.has(name))
      return known.get(name);
    const stops = new Map(), taken = new Map();
    let gp = 0, missing = 0;
    for (const want of wants) {
      const there = want.options.reduce((sum, o) => sum + o.left, 0);
      const wish = Math.min(want.qty, there);
      let open = wish;
      const options = want.options.filter((o) => chosen.has(shopKey(o.shop))).sort((a, b) => a.shop.approxCost - b.shop.approxCost);
      for (const { shop, left } of options) {
        const key = shopKey(shop), shelf = `${key}:${want.id}`, before = taken.get(shelf) ?? 0;
        const qty = Math.min(open, left - before);
        if (!(qty > 0))
          continue;
        taken.set(shelf, before + qty);
        open -= qty;
        gp += shopCost(shop, qty, before + (Number.isFinite(left) && shop.stock ? Math.max(0, shop.stock - left) : 0));
        if (!stops.has(key))
          stops.set(key, { key, shop, tile: shop.tile, items: [] });
        stops.get(key).items.push({ want, shop, qty });
      }
      if (wish > 0)
        missing += open >= wish ? TRIP_WITHOUT : TRIP_SHORT * open / wish;
    }
    const { order, tiles } = tripRoute([...stops.values()], start, base);
    const trip = { stops: order, tiles, gp, score: tiles + order.length * TRIP_STOP + gp / TRIP_GP_PER_TILE + missing };
    known.set(name, trip);
    return trip;
  };
  // One shop more, less or another one instead, as long as that makes the trip better
  const improve = (chosen) => {
    let trip = judge(chosen);
    for (;;) {
      const used = new Set(trip.stops.map((s) => s.key));
      const others = keys.filter((k) => !used.has(k));
      const without = (key) => [...used].filter((k) => k !== key);
      const tries = [
        ...[...used].map(without),
        ...others.map((k) => [...used, k]),
        ...[...used].flatMap((u) => others.map((k) => [...without(u), k]))
      ];
      let next = trip;
      for (const t of tries) {
        const other = judge(new Set(t));
        if (other.score < next.score - 1e-6)
          next = other;
      }
      if (next === trip)
        return trip;
      trip = next;
    }
  };
  // From two sides: nothing yet, and the nearest shop for each item
  const nearest = new Set(wants.filter((w) => w.options.length > 0).map((w) =>
    shopKey(w.options.reduce((a, b) => tripDistance(start, b.shop.tile) < tripDistance(start, a.shop.tile) ? b : a).shop)));
  const trips = [improve(new Set()), improve(nearest)];
  return trips[0].score <= trips[1].score ? trips[0] : trips[1];
}

// Shopkeepers in different towns can share a name, and one keeper can have goods in two places.
export function shopKey(shop) {
  return shop.shopId ?? `${shop.npc}@${shop.tile?.x},${shop.tile?.z}`;
}
