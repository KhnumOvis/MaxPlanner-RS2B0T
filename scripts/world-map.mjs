// The walkable world, for offline checks: the server's map text (CONTENT_ROOT) and the links in data/nav-links.csv.
import { readFileSync, readdirSync } from "node:fs";

const NORTH = 1, EAST = 2, SOUTH = 4, WEST = 8, NE = 16, SE = 32, SW = 64, NW = 128, BLOCKED = 256, GROUND = 512;
const WALL = [[WEST, -1, 0, EAST], [NORTH, 0, 1, SOUTH], [EAST, 1, 0, WEST], [SOUTH, 0, -1, NORTH]];
const CORNER = [[NW, -1, 1, SE], [NE, 1, 1, SW], [SE, 1, -1, NW], [SW, -1, -1, NE]];
const STEPS = [[0, 1, NORTH], [1, 0, EAST], [0, -1, SOUTH], [-1, 0, WEST], [1, 1, NE, 1, 0], [1, -1, SE, 1, 2], [-1, -1, SW, 3, 2], [-1, 1, NW, 3, 0]];
const SQUARE = 4 * 4096;

const filesBelow = (dir, ext) => readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => e.isDirectory() ? filesBelow(`${dir}/${e.name}`, ext) : e.name.endsWith(ext) ? [`${dir}/${e.name}`] : []);

// What of each object stands in the way, by its number
function readObjects(root) {
  const byName = new Map();
  for (const file of filesBelow(`${root}/scripts`, ".loc")) {
    let cur = null;
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const head = line.match(/^\[(.+)\]$/);
      if (head)
        byName.set(head[1], cur = {});
      else if (cur && line.includes("="))
        cur[line.slice(0, line.indexOf("="))] ??= line.slice(line.indexOf("=") + 1).trim();
    }
  }
  const out = [];
  for (const line of readFileSync(`${root}/pack/loc.pack`, "utf8").split(/\r?\n/)) {
    const at = line.indexOf("="), c = byName.get(line.slice(at + 1));
    if (at > 0 && c)
      out[+line.slice(0, at)] = {
        name: c.name ?? "", kind: line.slice(at + 1), category: c.category ?? "", ops: [1, 2, 3, 4, 5].map((i) => c[`op${i}`]).filter(Boolean),
        w: +(c.width ?? 1), l: +(c.length ?? 1), solid: c.blockwalk !== "no",
        active: c.active ? c.active === "yes" : Object.keys(c).some((k) => /^op\d/.test(k))
      };
  }
  return out;
}

// `leaveOut(object)`: objects that are not put on the map but listed in `left`, for a check that moves them (doors)
export function loadWorld(root, leaveOut = () => false) {
  const objects = readObjects(root), squares = new Map(), origin = [];
  for (const file of readdirSync(`${root}/maps`)) {
    const m = file.match(/^m(\d+)_(\d+)\.jm2$/);
    if (m) {
      squares.set(+m[1] * 256 + +m[2], origin.length);
      origin.push([+m[1] * 64, +m[2] * 64, file]);
    }
  }
  const flags = new Uint16Array(origin.length * SQUARE);
  const node = (x, z, level = 0) => {
    const s = squares.get((x >> 6) * 256 + (z >> 6));
    return s === undefined ? -1 : s * SQUARE + level * 4096 + (x & 63) * 64 + (z & 63);
  };
  const tile = (n) => {
    const [x, z] = origin[Math.floor(n / SQUARE)];
    return { x: x + ((n >> 6) & 63), z: z + (n & 63), level: (n % SQUARE) >> 12 };
  };
  const mark = (x, z, level, bit) => {
    const n = node(x, z, level);
    if (n >= 0)
      flags[n] |= bit;
  };
  const wall = (x, z, level, [bit, dx, dz, other]) => {
    mark(x, z, level, bit);
    mark(x + dx, z + dz, level, other);
  };

  const placed = [], left = [];
  origin.forEach(([ox, oz, file], s) => {
    const land = new Uint8Array(SQUARE), base = s * SQUARE;
    let part = "";
    for (const line of readFileSync(`${root}/maps/${file}`, "utf8").split(/\r?\n/)) {
      if (line.startsWith("====")) {
        part = line.split(" ")[1];
        continue;
      }
      const m = (part === "MAP" || part === "LOC") && line.match(/^(\d) (\d+) (\d+): (.*)$/);
      if (!m)
        continue;
      const i = +m[1] * 4096 + +m[2] * 64 + +m[3];
      if (part === "MAP") {
        flags[base + i] |= GROUND;
        land[i] = +(m[4].match(/\bf(\d+)/)?.[1] ?? 0);
      } else
        placed.push([ox + +m[2], oz + +m[3], +m[1], land, +m[2] * 64 + +m[3], ...m[4].split(" ").map(Number)]);
    }
    for (let i = 0; i < SQUARE; i++) {
      if (i < 4096)
        flags[base + i] |= GROUND;
      const on = land[4096 + (i & 4095)] & 2 ? i - 4096 : i; // under a bridge everything is one floor lower
      if (land[i] & 1 && on >= 0)
        flags[base + on] |= BLOCKED;
    }
  });
  for (const [x, z, floor, land, at, id, shape = 10, turn = 0] of placed) {
    const level = land[4096 + at] & 2 ? floor - 1 : floor, o = objects[id];
    if (level >= 0 && o && leaveOut(o)) {
      left.push({ x, z, level, id, shape, turn, ...o });
      continue;
    }
    if (level < 0 || !o?.solid)
      continue;
    if (shape === 0 || shape === 2)
      wall(x, z, level, WALL[turn]);
    if (shape === 2)
      wall(x, z, level, WALL[(turn + 1) & 3]);
    if (shape === 1 || shape === 3)
      wall(x, z, level, CORNER[turn]);
    if (shape >= 9 && shape <= 21) {
      const [w, l] = turn & 1 ? [o.l, o.w] : [o.w, o.l];
      for (let i = 0; i < w; i++)
        for (let j = 0; j < l; j++)
          mark(x + i, z + j, level, BLOCKED);
    }
    if (shape === 22 && o.active)
      mark(x, z, level, BLOCKED);
  }

  const free = (n) => n >= 0 && (flags[n] & (BLOCKED | GROUND)) === GROUND;
  const straight = (x, z, level, d) => {
    const n = node(x, z, level);
    return n >= 0 && !(flags[n] & STEPS[d][2]) && free(node(x + STEPS[d][0], z + STEPS[d][1], level));
  };
  const canStep = (x, z, level, d) => {
    if (d < 4)
      return straight(x, z, level, d);
    const [dx, dz, bit, a, b] = STEPS[d], n = node(x, z, level);
    return n >= 0 && !(flags[n] & bit) && free(node(x + dx, z + dz, level)) && straight(x, z, level, a) && straight(x, z, level, b)
      && straight(x + dx, z, level, b) && straight(x, z + dz, level, a);
  };
  const into = new Map(), outOf = new Map(); // links by the tile they lead to, and by the one they start from
  for (const line of readFileSync(new URL("./data/nav-links.csv", import.meta.url), "utf8").split(/\r?\n/)) {
    if (!line || line.startsWith("#"))
      continue;
    const f = line.split(","), [a, b, c, x, z, l, cost] = f.map(Number), from = node(a, b, c), to = node(x, z, l);
    if (from < 0 || to < 0)
      continue;
    if (!into.has(to))
      into.set(to, []);
    into.get(to).push({ from, cost, gate: f[7] ?? "" });
    if (!outOf.has(from))
      outOf.set(from, []);
    outOf.get(from).push({ to, cost, gate: f[7] ?? "" });
  }

  // The tile itself, or those right beside it when something stands on it
  const standsAt = ({ x, z, level = 0 }) => {
    if (free(node(x, z, level)))
      return [node(x, z, level)];
    for (let r = 1; r <= 2; r++) {
      const found = [];
      for (let i = -r; i <= r; i++)
        for (let j = -r; j <= r; j++)
          if (free(node(x + i, z + j, level)))
            found.push(node(x + i, z + j, level));
      if (found.length)
        return found;
    }
    return [];
  };

  // Worked out once per tile: from which of the eight sides it can be stepped on
  const entries = new Uint16Array(flags.length);
  const entriesOf = (n, x, z, level) => {
    if (!entries[n]) {
      let mask = 256;
      for (let d = 0; d < 8; d++)
        if (free(node(x - STEPS[d][0], z - STEPS[d][1], level)) && canStep(x - STEPS[d][0], z - STEPS[d][1], level, d))
          mask |= 1 << d;
      entries[n] = mask;
    }
    return entries[n];
  };

  // Steps from every tile to `goal`, -1 where there is no way. `opens(gate)`: may a link with this condition be used?
  // `skip(from, to)`: links to leave out. `outward`: the steps from `goal` to every tile instead.
  const walkTo = (goal, { avoid = () => false, opens = () => false, skip = () => false, outward = false } = {}) => {
    const dist = new Int32Array(flags.length).fill(-1), queue = [];
    const reach = (n, cost) => {
      if (dist[n] >= 0 && dist[n] <= cost)
        return;
      if (cost && dist[n] < 0) {
        const t = tile(n);
        if (avoid(t.x, t.z, t.level))
          return;
      }
      dist[n] = cost;
      (queue[cost] ??= []).push(n);
    };
    for (const n of standsAt(goal))
      reach(n, 0);
    for (let cost = 0; cost < queue.length; cost++) {
      for (const n of queue[cost] ?? []) {
        if (dist[n] !== cost)
          continue;
        const { x, z, level } = tile(n), mask = outward ? 0 : entriesOf(n, x, z, level), lx = n >> 6 & 63, lz = n & 63;
        const inner = lx > 0 && lx < 63 && lz > 0 && lz < 63;
        for (let d = 0; d < 8; d++)
          if (mask & 1 << d)
            reach(inner ? n - STEPS[d][0] * 64 - STEPS[d][1] : node(x - STEPS[d][0], z - STEPS[d][1], level), cost + 1);
        for (let d = 0; outward && d < 8; d++)
          if (canStep(x, z, level, d))
            reach(node(x + STEPS[d][0], z + STEPS[d][1], level), cost + 1);
        for (const link of (outward ? outOf : into).get(n) ?? [])
          if ((!link.gate || opens(link.gate)) && !(outward ? skip(n, link.to) : skip(link.from, n)))
            reach(outward ? link.to : link.from, cost + link.cost);
      }
      queue[cost] = undefined;
    }
    return dist;
  };
  // The tiles of the way from tile `n` to the goal that `dist` was made for. `opens` as given to walkTo.
  const wayFrom = (n, dist, opens = () => false) => {
    const way = [n];
    while (dist[n] > 0) {
      const { x, z, level } = tile(n), left = dist[n];
      const link = (outOf.get(n) ?? []).find((o) => dist[o.to] >= 0 && dist[o.to] === left - o.cost && (!o.gate || opens(o.gate)));
      let next = link?.to ?? -1;
      for (let d = 0; d < 8 && next < 0; d++) {
        const to = node(x + STEPS[d][0], z + STEPS[d][1], level);
        if (to >= 0 && dist[to] === left - 1 && canStep(x, z, level, d))
          next = to;
      }
      if (next < 0)
        break;
      way.push(n = next);
    }
    return way;
  };
  // Where a bot can go from tile `n`: [tile, steps] each, without the links that have a condition
  const nextTo = (n) => {
    const { x, z, level } = tile(n), out = [];
    for (let d = 0; d < 8; d++)
      if (canStep(x, z, level, d))
        out.push([node(x + STEPS[d][0], z + STEPS[d][1], level), 1]);
    for (const link of outOf.get(n) ?? [])
      if (!link.gate)
        out.push([link.to, link.cost]);
    return out;
  };
  return { squares: origin, node, tile, free, standsAt, walkTo, wayFrom, nextTo, left, flagsAt: (n) => flags[n], size: flags.length };
}
