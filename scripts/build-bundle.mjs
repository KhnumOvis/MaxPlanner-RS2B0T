// Joins the src/ modules into the readable single-file bundle: dist/maxplanner.js
// Run via: node scripts/build-bundle.mjs   (or: bun scripts/build-bundle.mjs)
import { readFileSync, writeFileSync } from "node:fs";

const ORDER = [
  "data/items.js",
  "data/world.js",
  "data/quests.js",
  "data/questOrder.js",
  "data/recipes.js",
  "data/supplies.js",
  "data/combat.js",
  "settings.js",
  "core/abiHelpers.js",
  "core/chatParsers.js",
  "core/persistence.js",
  "mesh/mesh.js",
  "services/navigation/navigation.js",
  "services/navigation/boatBridge.js",
  "services/navigation/mountainTunnel.js",
  "core/upkeep.js",
  "core/runtime.js",
  "planner/engine.js",
  "planner/audit.js",
  "planner/skillPlanner.js",
  "quests/helpers.js",
  "quests/safespot.js",
  "quests/runemysteries.js",
  "quests/druidicritual.js",
  "quests/priestperil.js",
  "quests/waterfall.js",
  "quests/lostcity.js",
  "quests/deathplateau.js",
  "quests/trollstronghold.js",
  "quests/familycrest.js",
  "quests/dragonslayer.js",
  "quests/f2pQuick.js",
  "quests/f2pHighQp.js",
  "quests/f2pPuzzles.js",
  "quests/p2pHeroesPrereq.js",
  "quests/p2pArdougne.js",
  "quests/p2pQuick.js",
  "quests/tribaltotem.js",
  "quests/fishingcontest.js",
  "quests/observatory.js",
  "quests/demonslayer.js",
  "quests/witchshouse.js",
  "quests/elementalworkshop.js",
  "quests/naturespirit.js",
  "quests/ikov.js",
  "quests/tbwt.js",
  "quests/barcrawl.js",
  "quests/clocktower.js",
  "quests/sheepherder.js",
  "quests/dwarfcannon.js",
  "quests/scorpcatcher.js",
  "quests/holygrail.js",
  "quests/digsite.js",
  "quests/mortton.js",
  "quests/grandtree.js",
  "quests/chompybird.js",
  "quests/touristtrap.js",
  "quests/eadgar.js",
  "quests/myreque.js",
  "quests/hauntedmine.js",
  "quests/fremennik.js",
  "quests/horror.js",
  "quests/undergroundpass.js",
  "quests/regicide.js",
  "quests/watchtower.js",
  "quests/shilo.js",
  "quests/trollromance.js",
  "quests/monkeymadness.js",
  "quests/throne.js",
  "quests/shieldofarrav.js",
  "quests/heroquest.js",
  "quests/legendsCommon.js",
  "quests/legendsCaves.js",
  "quests/legendsJungle.js",
  "quests/legends.js",
  "quests/registry.js",
  "planner/snapshot.js",
  "delegates/builtins.js",
  "delegates/pvm.js",
  "delegates/skilling.js",
  "trading/hub.js",
  "activities/skills/bankstanding.js",
  "activities/skills/smithing.js",
  "activities/skills/jewelryMagic.js",
  "activities/skills/runecraft.js",
  "activities/skills/agility.js",
  "activities/skills/thievingFiremaking.js",
  "activities/combat/combatCannon.js",
  "activities/combat/fightKit.js",
  "activities/skills/gatheringEconomy.js",
  "activities/quests/questSupplies.js",
  "activities/quests/questTraining.js",
  "mesh/sharedSites.js",
  "activities/quests/questPartner.js",
  "activities/utilities/shopAndTools.js",
  "activities/utilities/lootAndSkilling.js",
  "activities/skills/herblorePipeline.js",
  "mesh/quartermaster/amuletOrder.js",
  "mesh/supplyPolicy.js",
  "mesh/tradeLedger.js",
  "mesh/quartermaster/qmOrders.js",
  "activities/combat/dropHunt.js",
  "activities/combat/pvmCamps.js",
  "mesh/quartermaster/qmTrace.js",
  "mesh/meshTransfer.js",
  "mesh/quartermaster/meshQuartermaster.js",
  "mesh/quartermaster/qmDelivery.js",
  "mesh/quartermaster/qmProduction.js",
  "activities/quests/nativeQuests.js",
  "MaxPlanner.js"
];

const version = JSON.parse(readFileSync("package.json", "utf8")).version;
const apiNames = new Set(["defineBot"]); // used by the manifest in index.ts
const seen = new Map();
const sections = ORDER.map((file) => {
  const code = readFileSync(`src/${file}`, "utf8")
    .replace(/^import \{([^}]*)\} from "([^"]+)";\n/gm, (_, names, from) => {
      if (from === "@rs2b0t/api")
        names.split(",").map((x) => x.trim()).filter(Boolean).forEach((x) => apiNames.add(x));
      return "";
    })
    .replace(/^export \{[^}]*\};\n?/gm, "")
    .replace(/^export /gm, "")
    .replace(/^const /gm, "var ");
  if (/^import /m.test(code))
    throw new Error(`${file}: unsupported import form`);
  for (const [, name] of code.matchAll(/^(?:async function\*?|function\*?|var|let|class)\s+([\w$]+)/gm)) {
    if (seen.has(name))
      throw new Error(`top-level name "${name}" is used in both ${seen.get(name)} and ${file}`);
    seen.set(name, file);
  }
  return `// Module: src/${file}\n// ${"=".repeat(76)}\n${code.trim()}\n`;
});
for (const name of apiNames) {
  if (seen.has(name))
    throw new Error(`"${name}" in ${seen.get(name)} hides an API name`);
}

const shim = readFileSync("packages/rs2b0t-api/index.js", "utf8");
const checks = shim.slice(shim.indexOf("const SUPPORTED_API_VERSION"), shim.indexOf("export const {")).replace(/^const /gm, "var ").trim();
const exported = [...shim.slice(shim.indexOf("export const {")).matchAll(/^\s+(\w+),?$/gm)].map((m) => m[1]);
const missing = [...apiNames].filter((x) => !exported.includes(x));
if (missing.length)
  throw new Error(`not exported by @rs2b0t/api: ${missing.join(", ")}`);
const used = exported.filter((x) => apiNames.has(x));

const manifest = readFileSync("src/index.ts", "utf8").match(/export default defineBot\(\{([\s\S]*?)\n\}\);/)[1]
  .replace(" as unknown as SettingsSchema", "");
const rule = `// ${"=".repeat(76)}`;
writeFileSync("dist/maxplanner.js", [
  `// MaxPlanner v${version} — single-file bundle built from src/ by scripts/build-bundle.mjs`,
  `// packages/rs2b0t-api/index.js (used symbols only)\n${checks}\n`,
  `var {\n${used.map((x) => `    ${x}`).join(",\n")}\n} = abi;\n`,
  ...sections.map((s) => `${rule}\n${s}`),
  `${rule}\n// Module: src/index.ts (Bot Manifest Export)\n${rule}\nvar MaxPlanner_default = defineBot({${manifest}\n});\n`,
  "export {\n  MaxPlanner_default as default\n};\n"
].join("\n"));
console.log(`dist/maxplanner.js: ${ORDER.length} modules, ${used.length} API symbols`);
