// Writes src/data/dangerZones.js: monsters beside the roads that a bot walks round while its level is low enough for them to attack.
// Run after a change of the map or the places of the script: CONTENT_ROOT=<LostCityRS/Content> node scripts/build-danger-zones.mjs
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BANK_STANDS, avoided } from "./build-bank-distances.mjs";
import { loadWorld } from "./world-map.mjs";

export const MIN_LEVEL = 20, MAX_DETOUR = 12;
const SAW = 120; // how far apart on foot two edges of a zone are looked at
const AWAY = 12, NOOK = 600; // as many tiles may lie shut in behind a zone

const filesBelow = (dir, ext) => readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => e.isDirectory() ? filesBelow(`${dir}/${e.name}`, ext) : e.name.endsWith(ext) ? [`${dir}/${e.name}`] : []);

// Monsters above ground that attack by themselves, but for the jail guards, whom the client walks round: where they stand, how far they see and how far they stray
export function attackers(root) {
  const kinds = new Map(), out = [];
  for (const f of filesBelow(`${root}/scripts`, ".npc")) {
    let kind = null;
    for (const line of readFileSync(f, "utf8").split(/\r?\n/)) {
      const head = line.match(/^\[(.+)\]$/), pair = line.match(/^(\w+)=(.*)$/);
      if (head)
        kinds.set(head[1], kind = {});
      else if (kind && pair)
        kind[pair[1]] ??= pair[2];
    }
  }
  const names = new Map(readFileSync(`${root}/pack/npc.pack`, "utf8").split(/\r?\n/).filter(Boolean).map((l) => l.split("=")));
  for (const f of readdirSync(`${root}/maps`)) {
    const at = f.match(/^m(\d+)_(\d+)\.jm2$/);
    if (!at || at[2] >= 100)
      continue;
    const part = readFileSync(`${root}/maps/${f}`, "utf8").split(/==== (\w+) ====/), i = part.indexOf("NPC");
    for (const line of i < 0 ? [] : part[i + 1].split(/\r?\n/)) {
      const m = line.match(/^0 (\d+) (\d+): (\d+)/), kind = m && kinds.get(names.get(m[3]));
      if (kind && Number(kind.vislevel) >= MIN_LEVEL && kind.name !== "Jail guard" && /^(cowardly|ranged|constant_|notbusy_|aggressive_(melee|ranged))/.test(kind.huntmode ?? ""))
        out.push({ name: kind.name, level: Number(kind.vislevel), x: at[1] * 64 + Number(m[1]), z: at[2] * 64 + Number(m[2]),
          sees: Number(kind.huntrange ?? 1), strays: Number(kind.wanderrange ?? 5) });
    }
  }
  return out;
}

export const inBox = (b, x, z) => x >= b[0] && x <= b[1] && z >= b[2] && z <= b[3];
const boxOf = (m, r) => [m.x - r, m.x + r, m.z - r, m.z + r];

// One place per 32x32 piece of the map that the script goes to
export function scriptPlaces(world) {
  const places = new Map();
  for (const f of ["world", "shops", "quests", "supplies", "combat"])
    for (const [, x, z, l] of readFileSync(new URL(`../src/data/${f}.js`, import.meta.url), "utf8").matchAll(/\b(?:\w*Tile|\w*[aA]t)\((\d{4}), ?(\d{4,5})(?:, ?(\d))?\)/g))
      if (!places.has(`${x >> 5}_${z >> 5}`))
        places.set(`${x >> 5}_${z >> 5}`, { x: Number(x), z: Number(z), level: Number(l ?? 0) });
  return [...places.values()].filter((p) => world.standsAt(p).length);
}

// The ways from those places to the banks. `zones`: boxes to walk round.
export function roads(world, zones = []) {
  const places = scriptPlaces(world), out = [];
  for (const [key, x, z, level = 0] of BANK_STANDS) {
    if (/zanaris|shilo|legends/.test(key))
      continue;
    const dist = world.walkTo({ x, z, level }, { avoid: (a, b, l) => avoided(a, b, l) || (l === 0 && zones.some((box) => inBox(box, a, b) && !inBox(box, x, z))) });
    for (const p of places) {
      const s = world.standsAt(p).filter((n) => dist[n] > 0).sort((a, b) => dist[a] - dist[b])[0];
      if (s !== undefined && dist[s] <= 600)
        out.push({ from: p, to: { x, z, level }, tiles: dist[s], way: world.wayFrom(s, dist) });
    }
  }
  return out;
}

const nextOf = (world, n, nexts) => {
  if (!nexts.has(n))
    nexts.set(n, world.nextTo(n).filter(([to]) => { const t = world.tile(to); return !avoided(t.x, t.z, t.level); }));
  return nexts.get(n);
};

// Steps to the tiles around `start`, up to `limit` of them, without those that `shut` names
function around(world, start, limit, shut, nexts) {
  const dist = new Map([[start, 0]]), queue = [[start]];
  for (let cost = 0; cost < queue.length; cost++)
    for (const n of queue[cost] ?? []) {
      if (dist.get(n) !== cost)
        continue;
      for (const [to, steps] of nextOf(world, n, nexts)) {
        const c = cost + steps;
        if (c > limit || (dist.get(to) ?? Infinity) <= c || shut(to))
          continue;
        dist.set(to, c);
        (queue[c] ??= []).push(to);
      }
    }
  return dist;
}

// All tiles that hang together with `start`, or null when they are more than a nook
function reached(world, start, shut, nexts) {
  const seen = new Set([start]);
  for (const n of seen) {
    for (const [to] of nextOf(world, n, nexts))
      if (!shut(to))
        seen.add(to);
    if (seen.size > NOOK)
      return null;
  }
  return seen;
}

// The dearest way round `box` with all `boxes` shut, for who comes from at least AWAY tiles off it: how many tiles more than straight
// through, Infinity where a place is cut off. `home`: the box with that margin, and with the nooks that are shut in behind it. For a walk
// that ends there the zone does not hold.
export function detour(world, boxes, box, nexts = new Map(), giveUp = Infinity) {
  const shut = (n) => { const t = world.tile(n); return t.level === 0 && boxes.some((b) => inBox(b, t.x, t.z)); };
  const [x1, x2, z1, z2] = box, home = [x1 - AWAY, x2 + AWAY, z1 - AWAY, z2 + AWAY], edge = [], out = [...home], done = new Set();
  for (let x = home[0] - 1; x <= home[1] + 1; x++)
    for (let z = home[2] - 1; z <= home[3] + 1; z++) {
      const n = world.node(x, z, 0);
      if (!inBox(home, x, z) && n >= 0 && world.free(n) && !avoided(x, z, 0) && !shut(n))
        edge.push(n);
    }
  for (const a of edge) {
    const nook = done.has(a) ? null : reached(world, a, shut, nexts);
    for (const n of nook ?? []) {
      const { x, z } = world.tile(n);
      if (!inBox([home[0] - 20, home[1] + 20, home[2] - 20, home[3] + 20], x, z))
        return { worst: Infinity, home: out };
      done.add(n);
      out[0] = Math.min(out[0], x), out[1] = Math.max(out[1], x), out[2] = Math.min(out[2], z), out[3] = Math.max(out[3], z);
    }
  }
  const open = edge.filter((n) => !done.has(n));
  let worst = 0;
  for (let i = 0; i < open.length && worst <= giveUp; i += 3) {
    const through = around(world, open[i], SAW, () => false, nexts), round = around(world, open[i], SAW + MAX_DETOUR, shut, nexts);
    for (const b of open)
      if (through.has(b))
        worst = Math.max(worst, (round.get(b) ?? Infinity) - through.get(b));
  }
  return { worst, home: out };
}

// A box round the tiles beside `box` that have no other way out than through the zones, or null
export function shutIn(world, boxes, box, home, nexts = new Map()) {
  const shut = (n) => { const t = world.tile(n); return t.level === 0 && boxes.some((b) => inBox(b, t.x, t.z)); };
  const flood = (closed) => {
    const seen = new Set();
    for (let x = home[0] - 1; x <= home[1] + 1; x++)
      for (let z = home[2] - 1; z <= home[3] + 1; z++) {
        const n = world.node(x, z, 0);
        if (!inBox(home, x, z) && n >= 0 && world.free(n) && !closed(n))
          seen.add(n);
      }
    for (const n of seen)
      for (const [to] of nextOf(world, n, nexts)) {
        const t = world.tile(to);
        if (inBox(home, t.x, t.z) && !closed(to))
          seen.add(to);
      }
    return seen;
  };
  const open = flood(shut), all = flood(() => false);
  let cut = null;
  for (const n of all) {
    const { x, z } = world.tile(n);
    if (open.has(n) || shut(n) || !inBox(home, x, z))
      continue;
    cut ??= [x, x, z, z];
    cut[0] = Math.min(cut[0], x), cut[1] = Math.max(cut[1], x), cut[2] = Math.min(cut[2], z), cut[3] = Math.max(cut[3], z);
  }
  return cut;
}

export function dangerZones(world, root) {
  const passed = new Map();
  for (const { way } of roads(world))
    for (const n of way)
      passed.set(n, (passed.get(n) ?? 0) + 1);
  const near = attackers(root).map((m) => {
    let uses = 0;
    for (let x = m.x - m.sees - 1; x <= m.x + m.sees + 1; x++)
      for (let z = m.z - m.sees - 1; z <= m.z + m.sees + 1; z++)
        uses += passed.get(world.node(x, z, 0)) ?? 0;
    return { ...m, uses };
  }).filter((m) => m.uses > 0 && !avoided(m.x, m.z, 0)).sort((a, b) => b.uses - a.uses || a.x - b.x || a.z - b.z);
  const nexts = new Map(), zones = [], left = [];
  for (const m of near) {
    const boxes = zones.map((o) => o.box);
    let zone = null;
    for (let r = Math.min(m.sees + m.strays, 10); r >= m.sees + 1 && !zone; r--) {
      const box = boxOf(m, r), { worst, home } = detour(world, [...boxes, box], box, nexts, MAX_DETOUR);
      if (worst <= MAX_DETOUR)
        zone = { ...m, box, home, cut: shutIn(world, [...boxes, box], box, home, nexts) };
    }
    if (zone)
      zones.push(zone);
    else
      left.push(m);
  }
  return { zones, left };
}

export function zonesSource(zones) {
  return `// Made by scripts/build-danger-zones.mjs from the server's map, do not edit.
// Monsters beside the roads. They attack up to twice their own level (\`upTo\`). Walking round one group costs at most ${MAX_DETOUR} tiles.
// \`home\` (x from, x to, z from, z to): beside it; for a walk that ends there it does not hold.
// \`cut\`: has no other way out than through it; for a walk that starts there it does not hold.
export var DANGER_ZONES = [
${zones.map(({ name, level, home, cut, box: [minX, maxX, minZ, maxZ] }) => `  { name: "${name}", upTo: ${level * 2}, minX: ${minX}, maxX: ${maxX}, minZ: ${minZ}, maxZ: ${maxZ}, level: 0, home: [${home.join(", ")}]${cut ? `, cut: [${cut.join(", ")}]` : ""} }`).join(",\n")}
];
`;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("/build-danger-zones.mjs")) {
  if (!process.env.CONTENT_ROOT)
    throw new Error("Set CONTENT_ROOT to the folder of LostCityRS/Content");
  const { zones, left } = dangerZones(loadWorld(process.env.CONTENT_ROOT), process.env.CONTENT_ROOT);
  writeFileSync(fileURLToPath(new URL("../src/data/dangerZones.js", import.meta.url)), zonesSource(zones));
  const list = (l) => l.map((m) => `  ${m.name} ${m.level} at ${m.x},${m.z}: passed ${m.uses} times${m.box ? `, ${(m.box[1] - m.box[0]) / 2} tiles wide each way` : ""}`).join("\n");
  console.log(`${zones.length} zones\n${list(zones)}\nno short way round ${left.length}\n${list(left)}`);
}
