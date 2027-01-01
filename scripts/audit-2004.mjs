#!/usr/bin/env bun
// Automated 2004scape (r289 / Jan 2005) Compliance Audit Gate
// Run via: bun run audit:2004  (or: node scripts/audit-2004.mjs)
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();
const SRC_DIR = join(ROOT, "src");

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory())
      walk(full, out);
    else if (name.endsWith(".js") || name.endsWith(".ts"))
      out.push(full);
  }
  return out;
}

const RULES = [
  {
    tag: "BANK",
    re: /3208\s*,\s*3220|3382\s*,\s*3269|2584\s*,\s*3420|FQ_LUMBRIDGE_BANK/i,
    msg: "Post-2004 or invalid bank coordinate/reference (Lumbridge Castle / Duel Arena / Fishing Guild off-tile)"
  },
  {
    tag: "SHOP",
    re: /"Trader Crewmember"|Cassie.*"Iron kiteshield"|Cassie.*"Steel kiteshield"|Cassie.*"Mithril kiteshield"|Horvik.*"Studded body"|Horvik.*"Studded chaps"|Aemad.*"Jug of water"/i,
    msg: "Post-2004 or 0-stock shop vendor entry"
  },
  {
    tag: "ITEM",
    re: /"Grimy\s|"Potato with butter"|\bgrimyId\b/i,
    msg: "Post-2004 item label or food (use 2004 'Unidentified ...' herb names; no Potato with butter)"
  },
  {
    tag: "EQUIP",
    re: /Equipment\.equip\("Anti-dragon shield"\)/,
    allowIfNear: /equipById\(DS_ANTI_DRAGON_SHIELD_ID\)/,
    msg: "Bare Equipment.equip('Anti-dragon shield') without ID 1540 / 'Dragonfire shield' fallback"
  }
];

const violations = [];
const files = walk(SRC_DIR).sort();

for (const fp of files) {
  const rel = relative(ROOT, fp).replace(/\\/g, "/");
  const txt = readFileSync(fp, "utf8");
  const lines = txt.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    for (const rule of RULES) {
      if (rule.re.test(ln)) {
        if (rule.allowIfNear) {
          const ctx = lines.slice(Math.max(0, i - 6), Math.min(lines.length, i + 4)).join("\n");
          if (rule.allowIfNear.test(ctx))
            continue;
        }
        violations.push(`[${rule.tag}] ${rel}:${i + 1}: ${rule.msg}\n    -> ${ln.trim()}`);
      }
    }
  }
}

// The shop list names the keeper and the goods on different lines, so there the SHOP rule reads one whole shop at a time.
const shopRule = RULES.find((r) => r.tag === "SHOP");
const shopEntries = readFileSync(join(SRC_DIR, "data/shops.js"), "utf8").match(/^  \w+: \{$[\s\S]*?^  \}/gm) ?? [];
if (shopEntries.length < 50)
  violations.push(`[SHOP] Only ${shopEntries.length} shops could be read from src/data/shops.js`);
for (const entry of shopEntries) {
  const ln = entry.replace(/\s+/g, " ");
  if (shopRule.re.test(ln))
    violations.push(`[SHOP] src/data/shops.js: ${shopRule.msg}\n    -> ${ln}`);
}

// Verify 2004 recipe quest gates in src/data/recipes.js
const recipesTxt = readFileSync(join(SRC_DIR, "data/recipes.js"), "utf8");
for (const [label, pat] of [
  ["Dart recipes gated behind The Tourist Trap", /Fletch rune darts.*reqQuest:\s*"the tourist trap"/],
  ["Herblore potion recipes gated behind Druidic Ritual", /function potion[\s\S]{0,260}reqQuest:\s*"druidic ritual"/],
  ["Herblore identify recipes gated behind Druidic Ritual", /var identify\s*=[\s\S]{0,180}reqQuest:\s*"druidic ritual"/],
  ["Runecrafting recipes gated behind Rune Mysteries", /"Nature runes".*reqQuest:\s*"rune mysteries"/],
  ["Cosmic altar gated behind Rune Mysteries + Lost City", /"Cosmic runes".*reqQuests:\s*\["rune mysteries",\s*"lost city"\]/]
]) {
  if (!pat.test(recipesTxt))
    violations.push(`[RECIPE] Missing 2004 quest gate: ${label}`);
}

// Verify 2004 coastal geometry in src/core/abiHelpers.js
const abiTxt = readFileSync(join(SRC_DIR, "core/abiHelpers.js"), "utf8");
const mKar = /export function isKaramjaTile\(tile\)\s*\{([\s\S]*?)\n\}/.exec(abiTxt);
if (!mKar) {
  violations.push("[COAST] Missing isKaramjaTile() in src/core/abiHelpers.js");
} else {
  const isInRect = (t, minX, maxX, minZ, maxZ) => t.x >= minX && t.x <= maxX && t.z >= minZ && t.z <= maxZ;
  const isKaramjaTile = new Function("tile", "isInRect", mKar[1]);
  const MUST_BE_KARAMJA = [
    ["Grand Tree glider landing", { x: 2917, z: 3058 }],
    ["Shipyard gate", { x: 2946, z: 3041 }],
    ["Shipyard foreman", { x: 2999, z: 3043 }],
    ["Musa Point dock", { x: 2954, z: 3146 }],
    ["Brimhaven dock", { x: 2772, z: 3225 }],
    ["Tai Bwo Wannai", { x: 2809, z: 3085 }],
    ["Shilo Village bank", { x: 2852, z: 2954 }],
    ["Nature altar ruins", { x: 2868, z: 3018 }],
    ["Brimhaven Gold rocks", { x: 2733, z: 3224 }]
  ];
  const MUST_NOT_BE_KARAMJA = [
    ["Mainland restart", { x: 3200, z: 3100 }],
    ["East of shipyard", { x: 3011, z: 3043 }],
    ["North of shipyard", { x: 2999, z: 3071 }],
    ["South of shipyard", { x: 2999, z: 3004 }],
    ["Melzar's Maze entrance", { x: 2941, z: 3248 }],
    ["Rommik's Crafting Shop", { x: 2946, z: 3205 }],
    ["Rimmington Chemist", { x: 2933, z: 3210 }],
    ["Rimmington Witch's Potion rats", { x: 2956, z: 3205 }],
    ["Melzar's Maze Yews", { x: 2935, z: 3233 }],
    ["Crandor volcano", { x: 2834, z: 3256 }]
  ];
  for (const [label, pt] of MUST_BE_KARAMJA) {
    if (!isKaramjaTile(pt, isInRect))
      violations.push(`[COAST] ${label} (${pt.x}, ${pt.z}) MUST be classified as Karamja`);
  }
  for (const [label, pt] of MUST_NOT_BE_KARAMJA) {
    if (isKaramjaTile(pt, isInRect))
      violations.push(`[COAST] ${label} (${pt.x}, ${pt.z}) MUST NOT be classified as Karamja`);
  }
}

if (violations.length > 0) {
  console.error(`2004 COMPLIANCE AUDIT FAILED (${violations.length} violation${violations.length === 1 ? "" : "s"}):\n` + violations.join("\n"));
  process.exit(1);
}

console.log(`2004 compliance audit PASSED (${files.length} source files checked, 0 violations, coastline & recipe gates verified).`);
