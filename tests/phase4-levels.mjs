// Survival at the catalogue's combat levels: iron gear, hand to hand, the server's hit formulas. bun phase4-levels.mjs PROJ
import { npc } from "./phase4-world.mjs";
globalThis.__rs2b0t = new Proxy({ apiVersion: 1, Tile: class {}, defineBot: (x) => x, LoopingBot: class {}, events: {}, ENT_NPC_IDS: [], WHIRLPOOL_IDS: [], GAS_ROCK_IDS: [], BANK_LOCATIONS: [], PICKAXES: [], AXES: [] }, { get: (t, k) => t[k] ?? (typeof k === "string" ? () => null : undefined), has: () => true });
const { QUEST_CATALOG, meleeCombatLevel } = await import(`${process.argv[2]}/src/data/quests.js`);
const rnd = (n) => Math.floor(Math.random() * (n + 1)), max = (e, b) => Math.floor((e * (64 + b) + 320) / 640);
const DEF = { "^stab_style": 46, "^slash_style": 48, "^crush_style": 36 }; // plate, legs, full helm, kiteshield, scimitar
const FIGHTS = { priestperil: [1047, 1046], vampireslayer: [757], merlinscrystal: [247], treegnomevillage: [477], fightarena: [271, 270, 269] };
const ids = await import("node:fs").then((f) => new Map(f.readFileSync("/home/claude/ref/full/C/pack/npc.pack", "latin1").split("\n").map((l) => l.trim().split("=").reverse())));
Object.assign(FIGHTS, { priestperil: ["priestperilguarddog", "priestperilevilmonk3"], vampireslayer: ["count_draynor"], merlinscrystal: ["sir_mordred"], treegnomevillage: ["khazard_warlord"], fightarena: ["arena_scorpion", "arena_ogre", "arena_bouncer"] });
const KITS = { iron: [10, 9, DEF], "mithril": [21, 20, { "^stab_style": 92, "^slash_style": 92, "^crush_style": 74 }], "adamant + rune scimitar": [45, 44, { "^stab_style": 130, "^slash_style": 130, "^crush_style": 108 }] };
function trial(foes, l, kit, food, heal, flee) { // "won" | "fled" (low, no food, can get out) | "dead"
  const [acc, str, def] = KITS[kit], full = Math.max(10, l); let hp = full;
  for (const f of foes) { const n = npc(Number(ids.get(f))); let foe = n.hp, mine = 0, his = 2;
    for (let t = 0; foe > 0; t++) { if (t && t % 100 === 0) foe = Math.min(n.hp, foe + 1); if (hp < full * 0.65 && food > 0 && t >= mine - 1) { hp = Math.min(full, hp + heal); food--; mine = Math.max(mine, t) + 3; } else if (flee && food === 0 && hp < full * 0.3) return "fled";
      if (t >= mine) { mine = t + 4; if (rnd((l + 9) * (64 + acc)) > rnd((n.defence + 9) * (64 + +(n.params.slashdefence ?? 0)))) foe -= rnd(max(l + 11, str)); }
      if (t >= his) { his = t + +(n.params.attackrate ?? 4); if (rnd((n.attack + 9) * (64 + +(n.params.attackbonus ?? 0))) > rnd((l + 8) * (64 + def[n.params.damagetype]))) hp -= rnd(max(n.strength + 9, +(n.params.strengthbonus ?? 0))); if (hp <= 0) return "dead"; } } }
  return "won"; }
for (const [id, foes] of Object.entries(FIGHTS)) for (const [combat, flee] of [[QUEST_CATALOG.find((x) => x.aioId === id).combat, true], ...(id === "fightarena" ? [[70, false], [85, false]] : [])]) for (const kit of Object.keys(KITS)) {
  const q = QUEST_CATALOG.find((x) => x.aioId === id); let l = 1; while (meleeCombatLevel((s) => (s === "prayer" ? 1 : Math.max(l, s === "hitpoints" ? 10 : 1))) < combat) l++;
  const c = { won: 0, fled: 0, dead: 0 }; for (let r = 0; r < 3000; r++) c[trial(foes, l, kit, q.food, 12, flee)]++;
  console.log(`${id}, combat ${combat}, ${kit}, ${q.food} lobster, ${flee ? "can leave" : "no way out"}: won at once ${(c.won / 30).toFixed(0)}%, left to restock ${(c.fled / 30).toFixed(0)}%, died ${(c.dead / 30).toFixed(1)}%`);
}
