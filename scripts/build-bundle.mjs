// Joins the src/ modules into the readable single-file bundle: dist/maxplanner.js
// Run via: node scripts/build-bundle.mjs   (or: bun scripts/build-bundle.mjs)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { sourceHash } from "./source-hash.mjs";

const ORDER = [
  "data/items.js",
  "data/shops.js",
  "data/world.js",
  "data/bankDistances.js",
  "data/shortcutAreas.js",
  "data/dangerZones.js",
  "data/doorIds.js",
  "data/cutOffAreas.js",
  "data/quests.js",
  "services/unlockPath.js",
  "data/questOrder.js",
  "data/recipes.js",
  "data/supplies.js",
  "data/combat.js",
  "settings.js",
  "core/abiHelpers.js",
  "core/chatParsers.js",
  "core/persistence.js",
  "mesh/mesh.js",
  "services/shopEntry.js",
  "services/shopUnlocks.js",
  "services/navigation/bankDistance.js",
  "services/navigation/longWalks.js",
  "services/navigation/roadDangers.js",
  "services/navigation/shortcuts.js",
  "services/navigation/travelPlanner.js",
  "services/navigation/navigation.js",
  "services/navigation/zanaris.js",
  "services/navigation/boatBridge.js",
  "services/navigation/mountainTunnel.js",
  "core/upkeep.js",
  "core/runtime.js",
  "core/giveUp.js",
  "core/activityRegistry.js",
  "ui/logControls.js",
  "core/forcedTasks.js",
  "core/playerControls.js",
  "core/scheduler.js",
  "core/tickManipulation/clock.js",
  "core/tickManipulation/clientPort.js",
  "core/tickManipulation/timedChopping.js",
  "activities/skills/dropCatch.js",
  "ui/overlay.js",
  "ui/qmEtaOverlay.js",
  "planner/engine.js",
  "planner/skills/milestones.js",
  "planner/audit.js",
  "planner/skills/preferences.js",
  "planner/skills/taskManager.js",
  "planner/skillPlanner.js",
  "quests/safespotData.js",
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
  "mesh/sharedSites.js",
  "activities/skills/agility.js",
  "activities/skills/thievingFiremaking.js",
  "activities/combat/combatCannon.js",
  "activities/combat/fightKit.js",
  "activities/skills/gatheringEconomy.js",
  "activities/quests/questSupplies.js",
  "activities/quests/questTraining.js",
  "activities/quests/questPartner.js",
  "activities/utilities/shopAndTools.js",
  "activities/utilities/lootAndSkilling.js",
  "activities/skills/herblorePipeline.js",
  "mesh/quartermaster/qmConstants.js",
  "mesh/quartermaster/amuletOrder.js",
  "mesh/supplyPolicy.js",
  "mesh/tradeLedger.js",
  "mesh/quartermaster/qmOrders.js",
  "activities/combat/dropHunt.js",
  "activities/combat/pvmCamps.js",
  "mesh/quartermaster/qmTrace.js",
  "mesh/meshTransfer.js",
  "mesh/quartermaster/election.js",
  "mesh/quartermaster/gearDemand.js",
  "mesh/quartermaster/ownership.js",
  "mesh/quartermaster/shopTrip.js",
  "mesh/quartermaster/shopOrder.js",
  "mesh/quartermaster/unlockAdvice.js",
  "mesh/quartermaster/procurement.js",
  "mesh/quartermaster/stock.js",
  "mesh/quartermaster/meshQuartermaster.js",
  "mesh/quartermaster/qmDelivery.js",
  "mesh/quartermaster/qmEta.js",
  "mesh/quartermaster/qmProduction.js",
  "activities/quests/nativeQuests.js",
  "MaxPlanner.js"
];

const version = JSON.parse(readFileSync("package.json", "utf8")).version;
const apiNames = new Set(["defineBot"]); // used by the manifest in index.ts
const seen = new Map();
const listed = new Set(ORDER);
const sections = ORDER.map((file) => {
  const code = readFileSync(`src/${file}`, "utf8")
    .replace(/\r\n/g, "\n")
    .replace(/^import \{([^}]*)\} from "([^"]+)";\n/gm, (_, names, from) => {
      if (from === "@rs2b0t/api")
        names.split(",").map((x) => x.trim()).filter(Boolean).forEach((x) => apiNames.add(x));
      else if (!listed.has(new URL(from, `file:///${file}`).pathname.slice(1)))
        throw new Error(`${file} imports ${from}, which is missing from ORDER`); // its names would be undefined in the bundle
      return "";
    })
    .replace(/^export \{[\s\S]*?\}(?:\s*from\s*"[^"]+")?;\n?/gm, "")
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

// Verify no two mixins assigned to MaxPlanner.prototype silently overwrite the same method name.
const maxPlannerSrc = readFileSync("src/MaxPlanner.js", "utf8").replace(/\r\n/g, "\n");
const mixinFiles = new Map();
for (const [, names, rel] of maxPlannerSrc.matchAll(/^import \{([^}]+)\} from "(\.[^"]+)";/gm)) {
  for (const rawName of names.split(",").map((s) => s.trim())) {
    if (rawName.endsWith("Methods"))
      mixinFiles.set(rawName, `src/${rel.slice(2)}`);
  }
}
const assignMatch = maxPlannerSrc.match(/Object\.assign\(\s*MaxPlanner\.prototype,([\s\S]*?)\);/);
if (assignMatch) {
  const methodOwners = new Map();
  const skipNames = new Set(["if", "for", "while", "switch", "catch", "return", "function"]);
  for (const [, mix] of assignMatch[1].matchAll(/(\w+Methods)/g)) {
    const file = mixinFiles.get(mix);
    if (!file)
      throw new Error(`mixin "${mix}" assigned to MaxPlanner.prototype has no matching import in src/MaxPlanner.js`);
    const bodyMatch = readFileSync(file, "utf8").replace(/\r\n/g, "\n").match(new RegExp(`export const ${mix} = \\{([\\s\\S]*?)\\n\\};`));
    if (!bodyMatch)
      continue;
    for (const ln of bodyMatch[1].split("\n")) {
      const mm = /^  (?:async\s+)?([a-zA-Z_$][\w$]*)\s*\(/.exec(ln);
      if (!mm || skipNames.has(mm[1]))
        continue;
      if (methodOwners.has(mm[1]))
        throw new Error(`prototype method "${mm[1]}" is defined in both ${methodOwners.get(mm[1])} and ${mix} (${file})`);
      methodOwners.set(mm[1], `${mix} (${file})`);
    }
  }
}

const manifest = readFileSync("src/index.ts", "utf8").replace(/\r\n/g, "\n").match(/export default defineBot\(\{([\s\S]*?)\n\}\);/)[1]
  .replace(" as unknown as SettingsSchema", "");
const rule = `// ${"=".repeat(76)}`;
mkdirSync("dist", { recursive: true });
writeFileSync("dist/maxplanner.js", [
  `// MaxPlanner v${version} — single-file bundle built from src/ by scripts/build-bundle.mjs`,
  `// source ${sourceHash()}`,
  `// packages/rs2b0t-api/index.js (used symbols only)\n${checks}\n`,
  `var {\n${used.map((x) => `    ${x}`).join(",\n")}\n} = abi;\n`,
  ...sections.map((s) => `${rule}\n${s}`),
  `${rule}\n// Module: src/index.ts (Bot Manifest Export)\n${rule}\nvar MaxPlanner_default = defineBot({${manifest}\n});\n`,
  "export {\n  MaxPlanner_default as default\n};\n"
].join("\n"));
console.log(`dist/maxplanner.js: ${ORDER.length} modules, ${used.length} API symbols`);
