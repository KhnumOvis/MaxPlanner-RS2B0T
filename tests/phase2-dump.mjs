// Dumps the bot's data tables as JSON. usage: bun phase2-dump.mjs PROJ
class Tile { constructor(x, z, level = 0) { this.x = x; this.z = z; this.level = level; } }
globalThis.__rs2b0t = new Proxy({ apiVersion: 1, Tile }, { get: (t, k) => t[k] ?? (typeof k === "string" ? () => null : undefined), has: () => true });
const S = process.argv[2] + "/src/data/";
const [w, i, s, q, r, c] = await Promise.all(["world", "items", "supplies", "quests", "recipes", "combat"].map((f) => import(`${S}${f}.js`)));
const clean = (o) => JSON.parse(JSON.stringify(o, (_k, v) => v instanceof Set ? [...v] : v instanceof Map ? [...v] : v instanceof RegExp ? { re: v.source, fl: v.flags } : v));
console.log(JSON.stringify({ world: clean({ ...w }), items: clean({ ...i }), supplies: clean({ ...s }), quests: clean({ ...q }), recipes: clean({ ...r }), combat: clean({ ...c }) }));
