// Collision world for tests: the server's maps and loc configs through the engine's own route finder (a pure library).
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import rf, { CollisionFlag, CollisionType } from "/home/claude/v34/eng/src/engine/routefinder/index.ts";
const C = "/home/claude/ref/full/C";
const pack = (k) => new Map(readFileSync(`${C}/pack/${k}.pack`, "latin1").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => [Number(l.slice(0, l.indexOf("="))), l.slice(l.indexOf("=") + 1)]));
const walk = (d, ext, out = []) => { for (const f of readdirSync(d)) { const p = `${d}/${f}`; if (statSync(p).isDirectory()) walk(p, ext, out); else if (p.endsWith(ext)) out.push(p); } return out; };
const locNames = pack("loc"), npcNames = pack("npc"), models = new Set(pack("model").values());
function configs(ext) { const m = new Map(); for (const f of walk(`${C}/scripts`, ext)) { let cur = null; for (let l of readFileSync(f, "latin1").split(/\r?\n/)) { l = l.trim(); if (/^\[.+\]$/.test(l)) { cur = []; const k = l.slice(1, -1); if (!m.has(k) || !f.includes("_unpack")) m.set(k, cur); } else if (cur && l.includes("=") && !l.startsWith("//")) cur.push([l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]); } } return m; }
const locCfg = configs(".loc"), npcCfg = configs(".npc");
const locType = new Map();
export function loc(id) {
  if (!locType.has(id)) {
    const c = locCfg.get(locNames.get(id)) ?? []; const g = (k, d) => c.find((e) => e[0] === k)?.[1] ?? d;
    const src = c.filter((e) => e[0].startsWith("model")).map((e) => e[1]);
    const act = g("active", null);
    locType.set(id, { id, debug: locNames.get(id), name: g("name", null), width: +g("width", 1), length: +g("length", 1), blockwalk: g("blockwalk", "yes") !== "no", blockrange: g("blockrange", "yes") !== "no",
      active: act !== null ? act === "yes" : c.some((e) => /^op\d$/.test(e[0])) || src.some((s) => models.has(s)), ops: c.filter((e) => /^op\d$/.test(e[0])).map((e) => e[1]) });
  }
  return locType.get(id);
}
export function npc(id) {
  const c = npcCfg.get(npcNames.get(id)) ?? []; const g = (k, d) => c.find((e) => e[0] === k)?.[1] ?? d; const wander = +g("wanderrange", 5);
  return { id, debug: npcNames.get(id), name: g("name"), level: +g("vislevel", 0), size: +g("size", 1), wander, max: Math.max(wander, +g("maxrange", wander + 2)), hunt: +g("huntrange", 0), huntmode: g("huntmode", null), attackrange: +g("attackrange", 0), hp: +g("hitpoints", 1), attack: +g("attack", 1), strength: +g("strength", 1), defence: +g("defence", 1), magic: +g("magic", 1), ranged: +g("ranged", 1), move: g("moverestrict", "normal"), blockwalk: g("blockwalk", "npc"), params: Object.fromEntries(c.filter((e) => e[0] === "param").map((e) => e[1].split(","))) };
}
export const placedLocs = [], placedNpcs = [];
const loaded = new Set();
export function loadSquare(mx, mz) {
  const key = `${mx}_${mz}`; if (loaded.has(key)) return; loaded.add(key);
  const f = `${C}/maps/m${key}.jm2`; if (!existsSync(f)) return;
  let s = ""; const lands = new Map(), locs = [];
  for (const l of readFileSync(f, "latin1").split(/\r?\n/)) {
    if (l.startsWith("====")) { s = l.replace(/[= ]/g, ""); continue; }
    const m = /^(\d) (\d+) (\d+): ?(.*)$/.exec(l); if (!m) continue;
    const lv = +m[1], x = +m[2], z = +m[3], r = m[4].trim().split(/\s+/);
    if (s === "MAP") { const fl = r.find((t) => /^f\d+$/.test(t)); if (fl) lands.set(`${x},${z},${lv}`, +fl.slice(1)); }
    else if (s === "LOC") locs.push([lv, x, z, +r[0], +(r[1] ?? 10), +(r[2] ?? 0)]);
    else if (s === "NPC") placedNpcs.push({ x: mx * 64 + x, z: mz * 64 + z, level: lv, id: +r[0] });
  }
  const land = (x, z, lv) => lands.get(`${x},${z},${lv}`) ?? 0;
  for (let lv = 0; lv < 4; lv++) for (let x = 0; x < 64; x += 8) for (let z = 0; z < 64; z += 8) rf.allocateIfAbsent(mx * 64 + x, mz * 64 + z, lv);
  for (let lv = 0; lv < 4; lv++) for (let x = 0; x < 64; x++) for (let z = 0; z < 64; z++) {
    if (!(land(x, z, lv) & 1)) continue;
    const actual = (land(x, z, 1) & 2) ? lv - 1 : lv; if (actual >= 0) rf.changeFloor(mx * 64 + x, mz * 64 + z, actual, true);
  }
  for (const [lv, x, z, id, shape, angle] of locs) {
    const actual = (land(x, z, 1) & 2) ? lv - 1 : lv; if (actual < 0) continue;
    const o = { x: mx * 64 + x, z: mz * 64 + z, level: actual, id, shape, angle }; placedLocs.push(o); setLoc(o, true);
  }
}
export function setLoc({ x, z, level, id, shape, angle }, add) {
  const t = loc(id); if (!t.blockwalk) return;
  if (shape <= 3) rf.changeWall(x, z, level, angle, shape, t.blockrange, add);
  else if (shape >= 9 && shape <= 21) (angle & 1) ? rf.changeLoc(x, z, level, t.length, t.width, t.blockrange, add) : rf.changeLoc(x, z, level, t.width, t.length, t.blockrange, add);
  else if (shape === 22 && t.active) rf.changeFloor(x, z, level, add);
}
export const loadAround = (x, z) => { for (let a = (x - 20) >> 6; a <= (x + 20) >> 6; a++) for (let b = (z - 20) >> 6; b <= (z + 20) >> 6; b++) loadSquare(a, b); };
export const unpack = (c) => ({ x: (c >> 14) & 0x3fff, z: c & 0x3fff });
export const free = (x, z, lv) => !rf.isFlagged(x, z, lv, CollisionFlag.WALK_BLOCKED);
const DIRS = [[-1, 0], [1, 0], [0, 1], [0, -1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
const NPC_FLAG = CollisionFlag.BLOCK_NPC_AND_PLAYERS | CollisionFlag.NPC_OCC | CollisionFlag.PLAYER_OCC;
// Every tile walkable from here (closed doors stay closed).
export function flood(from, size = 1, inside = () => true, limit = 6000) {
  const seen = new Set([`${from.x},${from.z}`]), q = [{ x: from.x, z: from.z }];
  for (let i = 0; i < q.length && q.length < limit; i++) for (const [dx, dz] of DIRS) {
    if (size > 1 && dx && dz) continue;
    const n = { x: q[i].x + dx, z: q[i].z + dz }, k = `${n.x},${n.z}`;
    if (!seen.has(k) && inside(n) && rf.canTravel(from.level, q[i].x, q[i].z, dx, dz, size, 0, CollisionType.NORMAL)) { seen.add(k); q.push(n); }
  }
  return q;
}
export function route(from, to) { // tiles the client's walk crosses, or null
  if (from.x === to.x && from.z === to.z) return [];
  const w = [...rf.findPath(from.level, from.x, from.z, to.x, to.z, 1, 1, 1, 0, -1, false, 0, 25, CollisionType.NORMAL)].map(unpack);
  if (!w.length || w.at(-1).x !== to.x || w.at(-1).z !== to.z) return null;
  const out = []; let { x, z } = from;
  for (const p of w) while (x !== p.x || z !== p.z) { x += Math.sign(p.x - x); z += Math.sign(p.z - z); out.push({ x, z }); }
  return out;
}
export const sees = (from, n, size, lv) => rf.hasLineOfSight(lv, from.x, from.z, n.x, n.z, 1, 1, size, size, CollisionFlag.BLOCK_NPC_AND_PLAYERS);
export const reaches = (n, size, p, lv) => rf.reached(lv, n.x, n.z, p.x, p.z, 1, 1, size, 0, -2, 0);
export const gap = (p, n, size) => { const a = (v, s) => (v < s ? s - v : Math.max(0, v - (s + size - 1))); return Math.max(a(p.x, n.x), a(p.z, n.z)); };
// One npc turn with a player to chase: Npc.aiMode + PathingEntity.takeStep. Returns true when it can hit.
export function chaseStep(n, size, p, lv) {
  if (reaches(n, size, p, lv)) return true;
  rf.changePlayerOcc(p.x, p.z, lv, 1, true);
  try {
    let to;
    if (gap(p, n, size) === 0) { const [dx, dz] = DIRS[(Math.random() * 4) | 0]; to = { x: n.x + dx, z: n.z + dz }; }
    else to = unpack(rf.findNaivePath(lv, n.x, n.z, p.x, p.z, size, size, 1, 1, 0, CollisionType.NORMAL)[0]);
    const dx = Math.sign(to.x - n.x), dz = Math.sign(to.z - n.z), can = (a, b) => rf.canTravel(lv, n.x, n.z, a, b, size, NPC_FLAG, CollisionType.NORMAL);
    if (size === 1 && (dx || dz) && can(dx, dz)) { n.x += dx; n.z += dz; } else if (dx && can(dx, 0)) n.x += dx; else if (dz && can(0, dz)) n.z += dz;
  } finally { rf.changePlayerOcc(p.x, p.z, lv, 1, false); }
  return reaches(n, size, p, lv);
}
// Npc.targetWithinMaxRange for opplayer2
export const inRange = (spawn, max, p) => { const a = Math.abs(p.x - spawn.x), b = Math.abs(p.z - spawn.z); return Math.max(a, b) <= max + 1 && !(a === max + 1 && b === max + 1); };
export { rf, CollisionFlag };
