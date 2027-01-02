// The server's map with doors that open and shut, for checks that let the bot's own door code walk through a town
// (tests/r69-town-doors.mjs). What a door does comes from the server's scripts in scripts/doors and general_use/scripts/gates.rs2.
import { loadWorld } from "./world-map.mjs";

const NORTH = 1, EAST = 2, SOUTH = 4, WEST = 8, NE = 16, SE = 32, SW = 64, NW = 128, BLOCKED = 256, GROUND = 512;
const WALL = [[WEST, -1, 0, EAST], [NORTH, 0, 1, SOUTH], [EAST, 1, 0, WEST], [SOUTH, 0, -1, NORTH]];
const CORNER = [[NW, -1, 1, SE], [NE, 1, 1, SW], [SE, 1, -1, NW], [SW, -1, -1, NE]];
// A step and what must not stand on the far tile (the client looks at that one only)
const DIRS = [[-1, 0, EAST], [1, 0, WEST], [0, -1, NORTH], [0, 1, SOUTH], [-1, -1, NE | NORTH | EAST], [1, -1, NW | NORTH | WEST], [-1, 1, SE | SOUTH | EAST], [1, 1, SW | SOUTH | WEST]];
const ACROSS = [[-1, 0], [0, 1], [1, 0], [0, -1]]; // the far side of a wall, by its turn
const ALONG = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // where the other half of a double door stands
const DIAGONAL = 9;
const SHUT = { door_closed: "single", door_left_closed: "left", door_right_closed: "right", gate_main_closed: "gate", gate_outer_closed: "outer" };
const OPENED = { door_opened: "single", door_left_opened: "left", door_right_opened: "right" };

const isDoor = (o) => /door|^gate$/i.test(o.name) && !/trap/i.test(o.name) && o.ops.some((op) => /^(open|close)$/i.test(op));

// `special(door)`: what a door without a common script does: "locked", or "through" when it lets the player through and shuts
export function doorWorld(root, special = () => "locked") {
  const world = loadWorld(root, isDoor);
  const turned = (d, by) => (d.turn + by) & 3;
  const doors = new Map(); // by home tile
  const at = (x, z, level) => `${x},${z},${level}`;
  for (const d of world.left) {
    const was = OPENED[d.category];
    let home = d;
    if (was === "single")
      home = { ...d, x: d.x + ALONG[d.turn][0], z: d.z + ALONG[d.turn][1], turn: turned(d, 3) };
    else if (was === "left") // the reverse of what opening does to it
      home = { ...d, turn: turned(d, 1), x: d.x - ACROSS[turned(d, 1)][0], z: d.z - ACROSS[turned(d, 1)][1] };
    else if (was === "right")
      home = { ...d, turn: turned(d, 3), x: d.x - ACROSS[turned(d, 3)][0], z: d.z - ACROSS[turned(d, 3)][1] };
    const kind = was ?? SHUT[d.category] ?? "special";
    doors.set(at(home.x, home.z, home.level), { x: home.x, z: home.z, level: home.level, turn: home.turn, shape: d.shape, name: d.name, id: d.id, kind, openOnMap: !!was, open: false, w: d.w, l: d.l });
  }
  const own = new Map(); // what the doors put in the way, by map node
  const mark = (x, z, level, bit) => own.set(world.node(x, z, level), (own.get(world.node(x, z, level)) ?? 0) | bit);
  const where = (d) => {
    if (!d.open)
      return d;
    const far = d.shape === DIAGONAL ? ALONG : ACROSS;
    if (d.kind === "gate" || d.kind === "outer") {
      const main = d.kind === "gate" ? d : doors.get(at(d.x - ALONG[d.turn][0], d.z - ALONG[d.turn][1], d.level)) ?? d, n = d.kind === "gate" ? 1 : 2;
      return { ...d, x: main.x + ACROSS[main.turn][0] * n, z: main.z + ACROSS[main.turn][1] * n, turn: turned(main, 3) };
    }
    return { ...d, x: d.x + far[d.turn][0], z: d.z + far[d.turn][1], turn: turned(d, d.kind === "left" ? 3 : 1) };
  };
  const redraw = () => {
    own.clear();
    for (const door of doors.values()) {
      const d = where(door);
      if (d.shape >= DIAGONAL) {
        for (let i = 0; i < (d.turn & 1 ? d.l : d.w); i++)
          for (let j = 0; j < (d.turn & 1 ? d.w : d.l); j++)
            mark(d.x + i, d.z + j, d.level, BLOCKED);
        continue;
      }
      const [bit, dx, dz, other] = (d.shape === 1 || d.shape === 3 ? CORNER : WALL)[d.turn];
      mark(d.x, d.z, d.level, bit);
      mark(d.x + dx, d.z + dz, d.level, other);
    }
  };
  redraw();
  const flags = (x, z, level) => {
    const n = world.node(x, z, level);
    return n < 0 ? null : world.flagsAt(n) | (own.get(n) ?? 0);
  };
  const enter = (x, z, level, mask) => {
    const f = flags(x, z, level);
    return f !== null && (f & GROUND) !== 0 && (f & (mask | BLOCKED)) === 0;
  };
  const canStep = (x, z, level, [dx, dz, mask]) => enter(x + dx, z + dz, level, mask)
    && (!dx || !dz || (enter(x + dx, z, level, dx < 0 ? EAST : WEST) && enter(x, z + dz, level, dz < 0 ? NORTH : SOUTH)));
  // All tiles in reach with the steps to them, at most `most` looked at, in the client's order
  const flood = (from, most = 400, stop = () => false) => {
    const steps = new Map([[at(from.x, from.z, from.level), 0]]), queue = [from];
    for (let i = 0; i < queue.length; i++) {
      const c = queue[i];
      if (stop(c))
        return { steps, hit: c };
      if (i + 1 > most)
        break;
      for (const dir of DIRS) {
        const key = at(c.x + dir[0], c.z + dir[1], from.level);
        if (!steps.has(key) && canStep(c.x, c.z, from.level, dir)) {
          steps.set(key, steps.get(at(c.x, c.z, from.level)) + 1);
          queue.push({ x: c.x + dir[0], z: c.z + dir[1], level: from.level });
        }
      }
    }
    return { steps, hit: null, tiles: queue };
  };
  // As the client's Reachability.canReach
  const canReach = (from, to, { maxSteps = 400, adjacentOk = false } = {}) => {
    if ((from.level ?? 0) !== (to.level ?? 0))
      return false;
    return !!flood(from, maxSteps, (c) => {
      const dx = to.x - c.x, dz = to.z - c.z;
      if (!dx && !dz)
        return true;
      const side = adjacentOk && Math.abs(dx) + Math.abs(dz) === 1 ? DIRS.find((d) => d[0] === dx && d[1] === dz) : null;
      const f = side && flags(to.x, to.z, to.level ?? 0);
      return !!side && f !== null && (f & side[2]) === 0;
    }).hit;
  };
  const around = (d) => {
    const w = d.turn & 1 ? d.l : d.w, l = d.turn & 1 ? d.w : d.l, out = [];
    for (let i = 0; i < w; i++)
      out.push([i, -1], [i, l]);
    for (let j = 0; j < l; j++)
      out.push([-1, j], [w, j]);
    return out.map(([dx, dz]) => ({ x: d.x + dx, z: d.z + dz, level: d.level }));
  };
  // The two tiles a wall door lies between; for one that fills its tile, those around it
  const sides = (d) => d.shape >= DIAGONAL
    ? around(d)
    : d.shape === 3 ? [{ x: d.x, z: d.z, level: d.level }, { x: d.x + CORNER[d.turn][1], z: d.z + CORNER[d.turn][2], level: d.level }]
      : [{ x: d.x, z: d.z, level: d.level }, { x: d.x + ACROSS[d.turn][0], z: d.z + ACROSS[d.turn][1], level: d.level }];
  const other = (d) => {
    const s = d.kind === "left" ? 1 : d.kind === "right" ? -1 : 0;
    if (s)
      return doors.get(at(d.x + ALONG[d.turn][0] * s, d.z + ALONG[d.turn][1] * s, d.level));
    return d.kind === "gate" || d.kind === "outer" ? [...doors.values()].find((e) => e !== d && /gate|outer/.test(e.kind) && e.level === d.level && Math.abs(e.x - d.x) + Math.abs(e.z - d.z) === 1) : null;
  };
  const set = (d, open) => {
    for (const one of [d, other(d)])
      if (one && one.kind !== "special")
        one.open = open;
    redraw();
  };
  const all = (open) => {
    for (const d of doors.values())
      d.open = open && d.kind !== "special";
    redraw();
  };
  // The bot clicks the door: it walks up to it if there is a way, and the door does its thing. Returns where the bot is then.
  const click = (d, me) => {
    const { steps } = flood(me, 16000), now = where(d);
    const beside = sides(now).filter((t) => steps.has(at(t.x, t.z, t.level))).sort((a, b) => steps.get(at(a.x, a.z, a.level)) - steps.get(at(b.x, b.z, b.level)))[0];
    if (!beside || me.level !== d.level)
      return me;
    if (d.kind !== "special") {
      set(d, !d.open);
      return beside;
    }
    if (special(d) !== "through")
      return beside;
    if (d.shape < DIAGONAL)
      return sides(d).find((t) => t.x !== beside.x || t.z !== beside.z);
    const w = d.turn & 1 ? d.l : d.w, l = d.turn & 1 ? d.w : d.l;
    const dx = beside.x < d.x ? 1 : beside.x >= d.x + w ? -1 : 0, dz = dx ? 0 : beside.z < d.z ? 1 : beside.z >= d.z + l ? -1 : 0;
    for (let n = 1; n < 6; n++)
      if (enter(beside.x + dx * n, beside.z + dz * n, d.level, 0))
        return { x: beside.x + dx * n, z: beside.z + dz * n, level: d.level };
    return beside;
  };
  // Is there a way if no door stood there at all, without going further from `from` than `radius`?
  const joined = (from, to, radius) => {
    own.clear();
    const seen = new Set([at(from.x, from.z, from.level)]), queue = [from];
    for (const c of queue)
      for (const dir of DIRS) {
        const x = c.x + dir[0], z = c.z + dir[1], key = at(x, z, from.level);
        if (!seen.has(key) && Math.max(Math.abs(x - from.x), Math.abs(z - from.z)) <= radius && canStep(c.x, c.z, from.level, dir)) {
          seen.add(key);
          queue.push({ x, z });
        }
      }
    redraw();
    return seen.has(at(to.x, to.z, to.level));
  };
  return { ...world, joined, doors, where, flood, canReach, canStep, sides, all, set, click, at, free: (t) => enter(t.x, t.z, t.level, 0) };
}
