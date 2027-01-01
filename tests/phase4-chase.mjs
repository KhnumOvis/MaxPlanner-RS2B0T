// Plays every safe spot of QUEST_SAFESPOTS against the server's maps, npc stats and chase rules.
// Usage: bun phase4-chase.mjs PROJ [fight]
import * as W from "./phase4-world.mjs";
class Tile { constructor(x, z, level = 0) { this.x = x; this.z = z; this.level = level; } }
globalThis.__rs2b0t = new Proxy({ apiVersion: 1, Tile, defineBot: (x) => x, events: { on() {} }, LoopingBot: class {}, ENT_NPC_IDS: [], WHIRLPOOL_IDS: [], GAS_ROCK_IDS: [], BANK_LOCATIONS: [], PICKAXES: [], AXES: [] }, { get: (t, k) => t[k] ?? (typeof k === "string" ? () => null : undefined), has: () => true });
const { QUEST_SAFESPOTS } = await import(process.argv[2] + "/src/quests/safespot.js");
// npc id, where the server puts it, a tile the bot fights from, and the box it can walk in (null: as far as it goes)
const ARENA = { ids: null, at: { x: 2601, z: 3163, level: 0 } };
export const SCENES = {
  tree_spirit: { ids: [655], spawns: [[2860, 9737]], at: { x: 2860, z: 9733, level: 0 } },
  monk: { ids: [1046], spawns: [[3411, 3489], [3415, 3485]], at: { x: 3412, z: 3488, level: 0 } },
  // their spawn is in the cage; the gate lets them out to the west and shuts behind them
  ogre: { ids: [270], spawns: [[2607, 3165]], out: { x: 2604, z: 3165 }, at: ARENA.at }, scorpion: { ids: [271], spawns: [[2607, 3159]], out: { x: 2604, z: 3159 }, at: ARENA.at }, bouncer: { ids: [269], spawns: [[2607, 3162]], out: { x: 2604, z: 3162 }, at: ARENA.at },
  chronozon: { ids: [667], spawns: [[3087, 9937]], at: { x: 3086, z: 9934, level: 0 } },
  dad: { ids: [1125], spawns: [[2911, 3612], [2912, 3613]], at: { x: 2908, z: 3612, level: 0 } },
  general_middle: { ids: [1115], spawns: [[2831, 10086]], at: { x: 2830, z: 10085, level: 2 } },
  general_south: { ids: [1116], spawns: [[2822, 10073]], at: { x: 2824, z: 10075, level: 2 } },
  general_north: { ids: [1117], spawns: [[2829, 10100]], at: { x: 2832, z: 10102, level: 2 } },
  twig: { ids: [1126], spawns: [[2832, 10079]], at: { x: 2833, z: 10079, level: 0 } },
  demon: { ids: [752], spawns: [[2936, 9650]], at: { x: 2936, z: 9649, level: 0 } },
  mourner: { ids: [370], spawns: [[2551, 3324], [2551, 3327]], at: { x: 2549, z: 3325, level: 1 } }
};
const beside = (p, n, s) => W.gap(p, n, s) <= 1 && (p.x >= n.x && p.x < n.x + s || p.z >= n.z && p.z < n.z + s); // besideUs() in safespot.js
let bad = 0;
for (const entry of Object.values(QUEST_SAFESPOTS).flat()) {
  if (process.argv[3] && entry.fight !== process.argv[3]) continue;
  const s = SCENES[entry.fight], n = W.npc(s.ids[0]), lv = s.at.level;
  W.loadAround(s.at.x, s.at.z);
  const room = W.flood(s.at), size = n.size, roomSet = new Set(room.map((t) => `${t.x},${t.z}`));
  if (process.env.DUMP) dump(entry, s, room, n);
  entry.tiles.forEach((tile, i) => {
    const via = entry.via[i], out = { b: 0, bHit: 0, c: 0, cHit: 0, cSettled: 0, cBlind: 0, cWall: 0, cFar: 0 };
    const why = [];
    if (tile.level !== lv || !roomSet.has(`${tile.x},${tile.z}`)) why.push("NOT REACHABLE from the fight");
    if (via && !roomSet.has(`${via.x},${via.z}`)) why.push("via NOT REACHABLE");
    let range = 0;
    for (const [sx, sz] of s.spawns) {
      const spawn = { x: sx, z: sz, level: lv }; if (W.inRange(spawn, n.max, tile)) range++;
      const homes = W.flood(s.out ? { ...s.out, level: lv } : spawn, size, (t) => Math.max(Math.abs(t.x - sx), Math.abs(t.z - sz)) <= n.wander);
      for (const h of homes) {
        const g = W.gap(tile, h, size);
        if (g > 0 && g <= 10 && W.sees(tile, h, size, lv)) { // stands on the tile, shoots it from there
          out.b++; const m = { ...h }; let hit = false; for (let t = 0; t < 40 && !hit; t++) hit = W.chaseStep(m, size, tile, lv); if (hit) out.bHit++;
        }
        for (const p of room) { // woke it up from p, then walks via -> tile
          if ((p.x + p.z * 3 + h.x + h.z) % 5) continue; // a fifth of all pairs is plenty
          const d = W.gap(p, h, size); if (d < 1 || d > 10 || !W.sees(p, h, size, lv)) continue;
          for (const speed of [1, 2]) {
            const a = via ? W.route({ ...p, level: lv }, via) : []; const b = W.route({ ...(via ?? p), level: lv }, tile); if (!a || !b) continue;
            const path = [...a, ...(via ? ["pause"] : []), ...b]; const m = { ...h }; let me = p, k = 0, hits = 0; out.c++;
            while (k < path.length) { if (W.chaseStep(m, size, me, lv)) hits++; for (let q = 0; q < speed && k < path.length; q++) { const st = path[k++]; if (st === "pause") break; me = st; } }
            let settled = false; for (let t = 0; t < 40; t++) settled = W.chaseStep(m, size, tile, lv);
            if (hits) out.cHit++; if (settled) out.cSettled++;
            else { if (beside(tile, m, size)) out.cWall++; const gg = W.gap(tile, m, size); if (!W.sees(tile, m, size, lv)) out.cBlind++; else if (gg > 7) out.cFar++; }
          }
        }
      }
    }
    if (!range) why.push(`beyond its range (${n.max})`);
    const pct = (a, b) => (b ? (100 * a / b).toFixed(1) + "%" : "-");
    if (out.cSettled / out.c > 0.2 || // safespot.js leads it round again, up to six times
      out.cBlind / out.c > 0.1 || why.length) { bad++; why.push("BAD"); }
    console.log(`${entry.fight} ${tile.x},${tile.z},${tile.level}${via ? ` via ${via.x},${via.z}` : ""}: size ${size}, in range of ${range}/${s.spawns.length} spawns | shot from the tile: it gets to us ${pct(out.bHit, out.b)} of ${out.b} | led there: reached ${pct(out.cSettled, out.c)}, out of sight ${pct(out.cBlind, out.c)}, beyond bow range ${pct(out.cFar, out.c)}, taken for beside us through a wall ${pct(out.cWall, out.c)} of ${out.c} ${why.join("; ")}`);
  });
}
function dump(entry, s, room, n) {
  const xs = room.map((t) => t.x), zs = room.map((t) => t.z), near = (v, c) => Math.max(c - 22, Math.min(c + 22, v)); const set = new Set(room.map((t) => `${t.x},${t.z}`));
  const x0 = near(Math.min(...xs), s.at.x) - 1, x1 = near(Math.max(...xs), s.at.x) + 1, z0 = near(Math.min(...zs), s.at.z) - 1, z1 = near(Math.max(...zs), s.at.z) + 1;
  console.log(`${entry.fight} x ${x0}..${x1}, S spawn, 0-9 spots, v via, o floor, # not reachable`);
  for (let z = z1; z >= z0; z--) { let l = `${z} `; for (let x = x0; x <= x1; x++) { const i = entry.tiles.findIndex((t) => t.x === x && t.z === z), v = entry.via.findIndex((t) => t && t.x === x && t.z === z); l += i >= 0 ? i : v >= 0 ? "v" : s.spawns.some(([a, b]) => a === x && b === z) ? "S" : set.has(`${x},${z}`) ? "o" : W.free(x, z, s.at.level) ? "," : "#"; } console.log(l); }
}
console.log(bad ? `${bad} BAD` : "all spots hold");
