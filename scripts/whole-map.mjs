// What is known about the whole map, for tests/whole-map.mjs: doors, places without a way back, climbs and the tiles the bot's code
// names. scripts/data/whole-map.json holds what was looked at and is fine; the test fails on anything that is not in there.
// After a change that is meant: CONTENT_ROOT=<LostCityRS/Content> node scripts/whole-map.mjs, and look at what it says is new.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { WAYS } from "./build-cut-off-areas.mjs";
import { loadWorld } from "./world-map.mjs";

const FILE = new URL("./data/whole-map.json", import.meta.url);
const SRC = fileURLToPath(new URL("../src", import.meta.url));
const LUMBRIDGE = { x: 3222, z: 3218 };
const key = (t) => `${t.x},${t.z},${t.level ?? 0}`;

// Climbs, ropes, portals and the like whose script has no fixed landing tile: object, how many of it the map has, and what it does.
// None of them is a way for the walker. Those the bot does use are handled where it uses them.
export const NO_FIXED_LANDING = [
  [65, 8, "crate in Merlin's Crystal: the quest code climbs out"],
  [69, 1, "Arhein's ship: refused"],
  [287, 3, "ship ladder: \"I don't trust that ladder\""],
  [1723, 37, "no script for 3060,9776,1"], [1738, 53, "no script for 3202,3472,2"], [1739, 11, "Tutorial Island, no script for 3092,3104,1"], [1740, 54, "no script for 3203,3472,3 and 3093,3105,2"],
  [2068, 3, "fence in a cutscene area"],
  [2288, 2, "Wilderness course pipe: the agility code"],
  [2322, 1, "rope swing, Agility 10: shortcut"], [2323, 1, "rope swing back"], [2324, 2, "rope swing, Agility 10: shortcut"],
  [2334, 1, "stepping stone, can fail: shortcut"],
  [2543, 2, "manhole: the plague quests"],
  [2804, 1, "Gu'Tanoth: guarded, Watchtower quest"], [2834, 2, "Gu'Tanoth battlement: refused"],
  [2849, 6, "raft: Hazeel Cult"],
  [3029, 1, "Tutorial Island"], [3030, 1, "Tutorial Island"],
  [3236, 1, "Underground Pass: blocked pipe"], [3238, 6, "Underground Pass: the quest code"],
  [3610, 25, "pit under the Brimhaven arena: the agility code climbs out"], [3617, 1, "Brimhaven arena: the agility code"],
  [3927, 16, "Regicide pits: the quest code climbs out"], [3980, 1, "Tyras Camp tent: refused"],
  [4147, 1, "Lalli's cave: refused"],
  [4387, 1, "Castle Wars"], [4388, 1, "Castle Wars"], [4389, 1, "Castle Wars"], [4390, 1, "Castle Wars"], [4406, 1, "Castle Wars"],
  [4407, 1, "Castle Wars"], [4408, 1, "Castle Wars"], [4411, 11, "Castle Wars"],
  [4624, 1, "Burthorpe Games Room: navigation.js"], [4627, 1, "Burthorpe Games Room: navigation.js"],
  [4712, 2, "Ape Atoll trapdoor: locked"], [4728, 1, "Ape Atoll: the quest code"], [4735, 1, "Monkey Madness"], [4736, 1, "Monkey Madness"],
  [4737, 1, "Monkey Madness"], [4738, 1, "Monkey Madness"], [4881, 1, "Ape Atoll: the quest code"], [4889, 1, "Ape Atoll: the quest code"],
  [5016, 29, "slope in Troll Romance: does nothing"],
  [5046, 18, "In Search of the Myreque: the quest code"], [5054, 1, "In Search of the Myreque: the quest code"]
];

const sourceFiles = (dir) => readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => e.isDirectory() ? sourceFiles(`${dir}/${e.name}`) : e.name.endsWith(".js") ? [`${dir}/${e.name}`] : []);

// Everything but the doors, which need the bot's own code: { pockets, conditional, climbs, tiles }
export function lookAtMap(root, areas) {
  const ids = new Set(NO_FIXED_LANDING.map(([id]) => id)), placed = new Map();
  const climbs = loadWorld(root, (o) => /ladder|stair/i.test(o.name) && o.ops.some((op) => /^(climb|walk)/i.test(op))).left;
  const world = loadWorld(root);
  for (const o of loadWorld(root, (c) => c.ops.length > 0).left)
    if (ids.has(o.id))
      placed.set(o.id, (placed.get(o.id) ?? 0) + 1);

  const any = { opens: () => true };
  const out = world.walkTo(LUMBRIDGE, { ...any, outward: true }), back = world.walkTo(LUMBRIDGE, any);
  const freeOut = world.walkTo(LUMBRIDGE, { outward: true }), freeBack = world.walkTo(LUMBRIDGE);
  // One tile of every connected piece for which `is` holds: the lowest number, so that it stays the same
  const pieces = (is) => {
    const seen = new Set(), found = [];
    for (let n = 0; n < world.size; n++) {
      if (!is(n) || seen.has(n))
        continue;
      const queue = [n];
      seen.add(n);
      for (const c of queue)
        for (const [m] of world.nextTo(c))
          if (is(m) && !seen.has(m))
            seen.add(m), queue.push(m);
      found.push(key(world.tile(n)));
    }
    return found;
  };

  // Ladders and stairs the client has no link for, and that are not in the list of ways either
  const links = new Map();
  for (const line of readFileSync(new URL("./data/nav-links.csv", import.meta.url), "utf8").split(/\r?\n/)) {
    const f = line.split(",").map(Number);
    if (f.length > 6 && f[2] !== f[5] || Math.abs(f[1] - f[4]) > 1000) {
      const at = `${f[0] >> 3},${f[1] >> 3},${f[2]}`;
      links.set(at, [...links.get(at) ?? [], f]);
    }
  }
  const hasLink = (o) => {
    for (let i = (o.x - 4) >> 3; i <= (o.x + 7) >> 3; i++)
      for (let j = (o.z - 4) >> 3; j <= (o.z + 7) >> 3; j++)
        if ((links.get(`${i},${j},${o.level}`) ?? []).some((f) => f[0] >= o.x - 3 && f[0] <= o.x + 5 && f[1] >= o.z - 3 && f[1] <= o.z + 5))
          return true;
    return false;
  };
  const ways = new Set(WAYS.flat().filter(Boolean).map((e) => `${e[2]},${e[3]},${e[4]}`));

  const inArea = (t) => areas.some((a) => a.area.some(([x0, x1, z0, z1, level]) => t.x >= x0 && t.x <= x1 && t.z >= z0 && t.z <= z1 && level === (t.level ?? 0)));
  const tiles = new Map();
  for (const file of sourceFiles(SRC).filter((f) => !/dangerZones|shortcutAreas|bankDistances|cutOffAreas/.test(f)))
    for (const line of readFileSync(file, "utf8").split(/\r?\n/))
      for (const m of line.replace(/(^|\s)\/\/.*$/, "").matchAll(/(?:Tile|\b[aA]t|\bT)\((\d{4}), ?(\d{4,5})(?:, ?(\d))?\)/g)) {
        const t = { x: +m[1], z: +m[2], level: +(m[3] ?? 0) }, near = world.standsAt(t);
        if (!inArea(t) && !near.some((n) => out[n] >= 0 || inArea(world.tile(n))))
          tiles.set(key(t), file.slice(SRC.length + 1).replaceAll("\\", "/"));
      }
  return {
    pockets: pieces((n) => out[n] >= 0 && back[n] < 0),
    conditional: pieces((n) => freeOut[n] >= 0 && back[n] >= 0 && freeBack[n] < 0),
    climbs: climbs.filter((o) => !ids.has(o.id) && !ways.has(key(o)) && !hasLink(o)).map((o) => `${o.id}@${key(o)}`),
    tiles, placed
  };
}

export const known = () => JSON.parse(readFileSync(FILE, "utf8"));

if (process.argv[1]?.replace(/\\/g, "/").endsWith("/whole-map.mjs") && process.argv[1].replace(/\\/g, "/").includes("/scripts/")) {
  if (!process.env.CONTENT_ROOT)
    throw new Error("Set CONTENT_ROOT to the folder of LostCityRS/Content");
  globalThis.__rs2b0t ??= {};
  const { CUT_OFF_AREAS } = await import("../src/data/cutOffAreas.js");
  const { doorsThatFail } = await import("../tests/whole-map.mjs");
  const now = lookAtMap(process.env.CONTENT_ROOT, CUT_OFF_AREAS);
  const lists = { doors: (await doorsThatFail()).failed, pockets: now.pockets, conditional: now.conditional, climbs: now.climbs, tiles: [...now.tiles.keys()] };
  let old = {};
  try {
    old = known();
  } catch { /* the first time */ }
  for (const [name, list] of Object.entries(lists)) {
    lists[name] = list.sort();
    const fresh = list.filter((k) => !old[name]?.includes(k));
    console.log(`${name}: ${list.length}, new: ${old[name] ? fresh.join(" ") || "none" : "all"}`);
  }
  const wrap = (list) => list.reduce((text, k) => {
    const item = JSON.stringify(k);
    return text + (text.length - text.lastIndexOf("\n") + item.length > 150 ? ",\n  " : text ? ", " : "  ") + item;
  }, "");
  writeFileSync(FILE, `{\n${Object.entries(lists).map(([name, list]) => `"${name}": [\n${wrap(list)}\n]`).join(",\n")}\n}\n`);
}
