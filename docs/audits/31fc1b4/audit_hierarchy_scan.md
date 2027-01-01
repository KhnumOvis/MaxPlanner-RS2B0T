# File hierarchy and execution risks

MaxPlanner 10.39.1 · sanitized main at 31fc1b449535657bbb00dc45f3ffe996682e3c6f

Read each attribute locally. Has no Issue means no structural defect identified under the stated preconditions. Can lead to errors includes environment dependencies. Has Errors denotes a specific inconsistent contract or false result. No history sufficient for Has never worked. No runtime certification.

## Launch contracts

Path|Line|Hook|Attribute|Reason
---|---|---|---|---
package.json|9|audit:2004|Can lead to errors|Bun, repository root and src required
package.json|10|build|Can lead to errors|Readable bundle only. Fixed order and parser assumptions
package.json|11|watch|Has Errors|M1 · output lacks the expected source stamp
package.json|12|typecheck|Has no Issue|Installed TypeScript, JS semantic checks disabled
package.json|13|check|Can lead to errors|No minified rebuild or artifact assertion
package.json|14|build:min|Can lead to errors|Bun executable and project root required
package.json|15|build:all|Has no Issue|Both producers chained in order with Bun installed
package.json|18|file dependency|Has no Issue|Local API package present, v1 client needed at runtime
packages/rs2b0t-api/package.json|6–7|main and types|Has no Issue|Both targets present
scripts/check-all.mjs|7–24|discovery and launch|Can lead to errors|Root normalized. Quick skips trade phase only. Quest checks still included. No execution authorized.
scripts/check-all.mjs|27–31|child process|Can lead to errors|No deadline, output buffered and inspected
scripts/build-bundle.mjs|143–158,171–172,180–210|text extraction|Can lead to errors|L1 · format-sensitive patterns, declarations and ordering
tests/r43-zanaris.mjs|91–96|maps, pack and scripts|Can lead to errors|External paths relative to CONTENT_ROOT
tests/r32-bank-list.mjs|29–32|maps and pack|Can lead to errors|Map directory guard does not prove individual files exist
tests/phase5-trade.mjs|20–23|pack/obj.pack and scripts|Can lead to errors|Requires external Content tree
tests/r15-qm-shops.mjs|23–29|scripts and pack/obj.pack|Has Errors|M3 · failed directory read can look like pass
tests/r17-amulet-order.mjs|60–64|scripts/skill_magic/interfaces/magic.if|Has Errors|M3 · catch suppresses read failure

## File register

Path|Attribute|Interpretation
---|---|---
.gitattributes|Has no Issue|No broken local launch reference identified
.gitignore|Has no Issue|No broken local launch reference identified
bun.lock|Has no Issue|No broken local launch reference identified
CHANGELOG.md|Has no Issue|No broken local launch reference identified
package.json|Has Errors|M1 · watch conflicts with artifact contract
packages/rs2b0t-api/index.d.ts|Has no Issue|No broken local launch reference identified
packages/rs2b0t-api/index.js|Can lead to errors|Host API v1 required at module load, lines 3–11
packages/rs2b0t-api/package.json|Has no Issue|No broken local launch reference identified
README.md|Has no Issue|No broken local launch reference identified
scripts/audit-2004.mjs|Can lead to errors|Repo root required for I/O. See M1–M2.
scripts/build-bundle.mjs|Can lead to errors|Repo root required for I/O. See M1–M2.
scripts/build-min.mjs|Can lead to errors|Repo root required for I/O. See M1–M2.
scripts/check-all.mjs|Can lead to errors|M2 · full runner depends on tools, external data, generated outputs and child termination
scripts/source-hash.mjs|Can lead to errors|Repo root required for I/O. See M1–M2.
src/activities/combat/combatCannon.js|Has no Issue|Module under host assumptions. Path check only
src/activities/combat/dropHunt.js|Has no Issue|Module under host assumptions. Path check only
src/activities/combat/fightKit.js|Has no Issue|Module under host assumptions. Path check only
src/activities/combat/pvmCamps.js|Has no Issue|Module under host assumptions. Path check only
src/activities/skills/agility.js|Has no Issue|Module under host assumptions. Path check only
src/activities/skills/bankstanding.js|Has no Issue|Module under host assumptions. Path check only
src/activities/skills/gatheringEconomy.js|Has no Issue|Module under host assumptions. Path check only
src/activities/skills/herblorePipeline.js|Has no Issue|Module under host assumptions. Path check only
src/activities/skills/jewelryMagic.js|Has no Issue|Module under host assumptions. Path check only
src/activities/skills/runecraft.js|Has no Issue|Module under host assumptions. Path check only
src/activities/skills/smithing.js|Has no Issue|Module under host assumptions. Path check only
src/activities/skills/thievingFiremaking.js|Has no Issue|Module under host assumptions. Path check only
src/activities/utilities/lootAndSkilling.js|Has no Issue|Module under host assumptions. Path check only
src/activities/utilities/shopAndTools.js|Has no Issue|Module under host assumptions. Path check only
src/core/abiHelpers.js|Has no Issue|Module under host assumptions. Path check only
src/core/activityRegistry.js|Has no Issue|Module under host assumptions. Path check only
src/core/chatParsers.js|Has no Issue|Module under host assumptions. Path check only
src/core/persistence.js|Has no Issue|Module under host assumptions. Path check only
src/core/playerControls.js|Has no Issue|Module under host assumptions. Path check only
src/core/runtime.js|Has no Issue|Module under host assumptions. Path check only
src/core/scheduler.js|Has no Issue|Module under host assumptions. Path check only
src/core/upkeep.js|Has no Issue|Module under host assumptions. Path check only
src/data/combat.js|Has no Issue|Module under host assumptions. Path check only
src/data/items.js|Has no Issue|Module under host assumptions. Path check only
src/data/recipes.js|Has no Issue|Module under host assumptions. Path check only
src/data/shops.js|Has no Issue|Module under host assumptions. Path check only
src/data/supplies.js|Has no Issue|Module under host assumptions. Path check only
src/data/world.js|Has no Issue|Module under host assumptions. Path check only
src/delegates/builtins.js|Has no Issue|Module under host assumptions. Path check only
src/delegates/pvm.js|Has no Issue|Module under host assumptions. Path check only
src/delegates/skilling.js|Has no Issue|Module under host assumptions. Path check only
src/index.ts|Can lead to errors|Client entry. Requires injected API via shim and bundler type resolution
src/MaxPlanner.js|Has no Issue|Module under host assumptions. Path check only
src/mesh/mesh.js|Has no Issue|Module under host assumptions. Path check only
src/mesh/meshTransfer.js|Has no Issue|Module under host assumptions. Path check only
src/mesh/quartermaster/amuletOrder.js|Has no Issue|Module under host assumptions. Path check only
src/mesh/quartermaster/election.js|Has no Issue|Module under host assumptions. Path check only
src/mesh/quartermaster/gearDemand.js|Has no Issue|Module under host assumptions. Path check only
src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Module under host assumptions. Path check only
src/mesh/quartermaster/ownership.js|Has no Issue|Module under host assumptions. Path check only
src/mesh/quartermaster/procurement.js|Has no Issue|Module under host assumptions. Path check only
src/mesh/quartermaster/qmConstants.js|Has no Issue|Module under host assumptions. Path check only
src/mesh/quartermaster/qmDelivery.js|Has no Issue|Module under host assumptions. Path check only
src/mesh/quartermaster/qmOrders.js|Has no Issue|Module under host assumptions. Path check only
src/mesh/quartermaster/qmProduction.js|Has no Issue|Module under host assumptions. Path check only
src/mesh/quartermaster/qmTrace.js|Has no Issue|Module under host assumptions. Path check only
src/mesh/quartermaster/shopOrder.js|Has no Issue|Module under host assumptions. Path check only
src/mesh/quartermaster/shopTrip.js|Has no Issue|Module under host assumptions. Path check only
src/mesh/quartermaster/stock.js|Has no Issue|Module under host assumptions. Path check only
src/mesh/quartermaster/unlockAdvice.js|Has no Issue|Module under host assumptions. Path check only
src/mesh/sharedSites.js|Has no Issue|Module under host assumptions. Path check only
src/mesh/supplyPolicy.js|Has no Issue|Module under host assumptions. Path check only
src/mesh/tradeLedger.js|Has no Issue|Module under host assumptions. Path check only
src/planner/accountPlan.js|Has no Issue|Module under host assumptions. Path check only
src/planner/audit.js|Has no Issue|Module under host assumptions. Path check only
src/planner/engine.js|Has no Issue|Module under host assumptions. Path check only
src/planner/skillPlanner.js|Has no Issue|Module under host assumptions. Path check only
src/planner/skills/milestones.js|Has no Issue|Module under host assumptions. Path check only
src/planner/skills/preferences.js|Has no Issue|Module under host assumptions. Path check only
src/planner/skills/taskManager.js|Has no Issue|Module under host assumptions. Path check only
src/planner/snapshot.js|Has no Issue|Module under host assumptions. Path check only
src/services/navigation/boatBridge.js|Has no Issue|Module under host assumptions. Path check only
src/services/navigation/mountainTunnel.js|Has no Issue|Module under host assumptions. Path check only
src/services/navigation/navigation.js|Has no Issue|Module under host assumptions. Path check only
src/services/navigation/zanaris.js|Has no Issue|Module under host assumptions. Path check only
src/services/shopEntry.js|Has no Issue|Module under host assumptions. Path check only
src/services/shopUnlocks.js|Has no Issue|Module under host assumptions. Path check only
src/services/unlockPath.js|Has no Issue|Module under host assumptions. Path check only
src/settings.js|Has no Issue|Module under host assumptions. Path check only
src/trading/hub.js|Has no Issue|Module under host assumptions. Path check only
src/types.ts|Has no Issue|Module under host assumptions. Path check only
src/ui/logControls.js|Has no Issue|Module under host assumptions. Path check only
src/ui/overlay.js|Has no Issue|Module under host assumptions. Path check only
tests/fixtures/shop-options.json|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/phase-a.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/phase01.mjs|Can lead to errors|Simulation. Supply root argument via check-all:23–24, phase5 also requires CONTENT_ROOT
tests/phase2-objs.json|Can lead to errors|Simulation. Supply root argument via check-all:23–24, phase5 also requires CONTENT_ROOT
tests/phase2-plan.mjs|Can lead to errors|Simulation. Supply root argument via check-all:23–24, phase5 also requires CONTENT_ROOT
tests/phase2-shop.mjs|Can lead to errors|Simulation. Supply root argument via check-all:23–24, phase5 also requires CONTENT_ROOT
tests/phase2-supply.mjs|Can lead to errors|Simulation. Supply root argument via check-all:23–24, phase5 also requires CONTENT_ROOT
tests/phase3.mjs|Can lead to errors|Simulation. Supply root argument via check-all:23–24, phase5 also requires CONTENT_ROOT
tests/phase3_world.mjs|Can lead to errors|Simulation. Supply root argument via check-all:23–24, phase5 also requires CONTENT_ROOT
tests/phase4-planner.mjs|Can lead to errors|Simulation. Supply root argument via check-all:23–24, phase5 also requires CONTENT_ROOT
tests/phase5-trade.mjs|Can lead to errors|Simulation. Supply root argument via check-all:23–24, phase5 also requires CONTENT_ROOT
tests/phase7.mjs|Can lead to errors|Simulation. Supply root argument via check-all:23–24, phase5 also requires CONTENT_ROOT
tests/r10-qm-stock.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r11-review-a1.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r12-recheck-a1.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r13-recheck2-a1.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r14-fleet-logs.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r15-qm-shops.mjs|Has Errors|M3 · server check may return as passed
tests/r16-drop-hunt.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r17-amulet-order.mjs|Has Errors|M3 · server check may return as passed
tests/r18-mountain.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r19-supply-policy.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r20-trade-ledger.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r21-orders.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r22-readiness.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r23-storage-read.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r24-fight-kit.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r25-gnome-pipe.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r28-wilderness.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r29-delivery-joined.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r31-handoffs.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r32-bank-list.mjs|Can lead to errors|Optional external data. Presence and layout not verified
tests/r33-account-plan.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r34-shadow-plan-stock.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r35-qm-shop-memory.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r36-shop-list.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r37-shop-entry.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r38-shop-unlocks.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r39-guild-shilo-shops.mjs|Can lead to errors|Optional external data. Presence and layout not verified
tests/r4-settlement.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r40-shop-trip.mjs|Can lead to errors|Optional external data. Presence and layout not verified
tests/r41-shop-orders.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r42-unlock-advice.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r43-zanaris.mjs|Can lead to errors|Optional external data. Presence and layout not verified
tests/r44-log-buttons.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r44-open-trades.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r45-dist-current.mjs|Can lead to errors|Repo root required for I/O. See M1–M2.
tests/r46-round-endings.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r47-unclear-trades.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r48-haul.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r49-shop-coins.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r5-navigation.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r50-qm-senders.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r6-sites.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r9-live-fixes.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tests/r9-tunnel.mjs|Has no Issue|Node test under prepared environment. No missing local literal target identified
tsconfig.json|Has no Issue|Bundler resolution, no emit. checkJs disabled at line 11

## Module and path register

Follow target paths as the next source to trace chains. 1047 rows include repeated paths and fixed build order. No missing ORDER targets, all reviewed src JavaScript files listed. Static traversal found 0 back edges among resolved local imports. Dynamic picks, excluded modules, named export compatibility and runtime injection limit this check. An existing target does not prove its behavior. External server paths are not missing repository files.

Source|Line|Use|Target|Attribute|Evidence
---|---|---|---|---|---
scripts/audit-2004.mjs|4|module|node:fs|Has no Issue|Node built-in
scripts/audit-2004.mjs|5|module|node:path|Has no Issue|Node built-in
scripts/audit-2004.mjs|69|runtime path|src/data/shops.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/audit-2004.mjs|79|runtime path|src/data/recipes.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/audit-2004.mjs|92|runtime path|src/core/abiHelpers.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|3|module|node:fs|Has no Issue|Node built-in
scripts/build-bundle.mjs|4|module|scripts/source-hash.mjs|Has no Issue|Located
scripts/build-bundle.mjs|171|readFileSync|packages/rs2b0t-api/index.js|Can lead to errors|Root-relative operation
scripts/build-bundle.mjs|180|readFileSync|src/MaxPlanner.js|Can lead to errors|Root-relative operation
scripts/build-bundle.mjs|210|readFileSync|src/index.ts|Can lead to errors|Root-relative operation
scripts/build-bundle.mjs|214|writeFileSync|dist/maxplanner.js|Can lead to errors|Root-relative operation
scripts/build-bundle.mjs|7|ORDER|src/data/items.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|7|runtime path|src/data/items.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|8|ORDER|src/data/shops.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|8|runtime path|src/data/shops.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|9|ORDER|src/data/world.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|9|runtime path|src/data/world.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|10|ORDER|src/data/quests.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|10|runtime path|src/data/quests.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|11|ORDER|src/services/unlockPath.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|11|runtime path|src/services/unlockPath.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|12|ORDER|src/data/questOrder.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|12|runtime path|src/data/questOrder.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|13|ORDER|src/data/recipes.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|13|runtime path|src/data/recipes.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|14|ORDER|src/data/supplies.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|14|runtime path|src/data/supplies.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|15|ORDER|src/data/combat.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|15|runtime path|src/data/combat.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|16|ORDER|src/settings.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|16|runtime path|src/settings.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|17|ORDER|src/core/abiHelpers.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|17|runtime path|src/core/abiHelpers.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|18|ORDER|src/core/chatParsers.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|18|runtime path|src/core/chatParsers.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|19|ORDER|src/core/persistence.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|19|runtime path|src/core/persistence.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|20|ORDER|src/mesh/mesh.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|20|runtime path|src/mesh/mesh.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|21|ORDER|src/services/shopEntry.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|21|runtime path|src/services/shopEntry.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|22|ORDER|src/services/shopUnlocks.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|22|runtime path|src/services/shopUnlocks.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|23|ORDER|src/services/navigation/navigation.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|23|runtime path|src/services/navigation/navigation.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|24|ORDER|src/services/navigation/zanaris.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|24|runtime path|src/services/navigation/zanaris.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|25|ORDER|src/services/navigation/boatBridge.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|25|runtime path|src/services/navigation/boatBridge.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|26|ORDER|src/services/navigation/mountainTunnel.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|26|runtime path|src/services/navigation/mountainTunnel.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|27|ORDER|src/core/upkeep.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|27|runtime path|src/core/upkeep.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|28|ORDER|src/core/runtime.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|28|runtime path|src/core/runtime.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|29|ORDER|src/core/activityRegistry.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|29|runtime path|src/core/activityRegistry.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|30|ORDER|src/ui/logControls.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|30|runtime path|src/ui/logControls.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|31|ORDER|src/core/playerControls.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|31|runtime path|src/core/playerControls.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|32|ORDER|src/core/scheduler.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|32|runtime path|src/core/scheduler.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|33|ORDER|src/ui/overlay.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|33|runtime path|src/ui/overlay.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|34|ORDER|src/planner/engine.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|34|runtime path|src/planner/engine.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|35|ORDER|src/planner/accountPlan.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|35|runtime path|src/planner/accountPlan.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|36|ORDER|src/planner/skills/milestones.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|36|runtime path|src/planner/skills/milestones.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|37|ORDER|src/planner/audit.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|37|runtime path|src/planner/audit.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|38|ORDER|src/planner/skills/preferences.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|38|runtime path|src/planner/skills/preferences.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|39|ORDER|src/planner/skills/taskManager.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|39|runtime path|src/planner/skills/taskManager.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|40|ORDER|src/planner/skillPlanner.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|40|runtime path|src/planner/skillPlanner.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|41|ORDER|src/quests/safespotData.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|41|runtime path|src/quests/safespotData.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|42|ORDER|src/quests/helpers.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|42|runtime path|src/quests/helpers.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|43|ORDER|src/quests/safespot.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|43|runtime path|src/quests/safespot.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|44|ORDER|src/quests/runemysteries.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|44|runtime path|src/quests/runemysteries.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|45|ORDER|src/quests/druidicritual.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|45|runtime path|src/quests/druidicritual.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|46|ORDER|src/quests/priestperil.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|46|runtime path|src/quests/priestperil.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|47|ORDER|src/quests/waterfall.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|47|runtime path|src/quests/waterfall.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|48|ORDER|src/quests/lostcity.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|48|runtime path|src/quests/lostcity.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|49|ORDER|src/quests/deathplateau.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|49|runtime path|src/quests/deathplateau.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|50|ORDER|src/quests/trollstronghold.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|50|runtime path|src/quests/trollstronghold.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|51|ORDER|src/quests/familycrest.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|51|runtime path|src/quests/familycrest.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|52|ORDER|src/quests/dragonslayer.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|52|runtime path|src/quests/dragonslayer.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|53|ORDER|src/quests/f2pQuick.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|53|runtime path|src/quests/f2pQuick.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|54|ORDER|src/quests/f2pHighQp.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|54|runtime path|src/quests/f2pHighQp.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|55|ORDER|src/quests/f2pPuzzles.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|55|runtime path|src/quests/f2pPuzzles.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|56|ORDER|src/quests/p2pHeroesPrereq.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|56|runtime path|src/quests/p2pHeroesPrereq.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|57|ORDER|src/quests/p2pArdougne.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|57|runtime path|src/quests/p2pArdougne.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|58|ORDER|src/quests/p2pQuick.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|58|runtime path|src/quests/p2pQuick.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|59|ORDER|src/quests/tribaltotem.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|59|runtime path|src/quests/tribaltotem.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|60|ORDER|src/quests/fishingcontest.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|60|runtime path|src/quests/fishingcontest.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|61|ORDER|src/quests/observatory.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|61|runtime path|src/quests/observatory.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|62|ORDER|src/quests/demonslayer.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|62|runtime path|src/quests/demonslayer.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|63|ORDER|src/quests/witchshouse.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|63|runtime path|src/quests/witchshouse.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|64|ORDER|src/quests/elementalworkshop.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|64|runtime path|src/quests/elementalworkshop.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|65|ORDER|src/quests/naturespirit.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|65|runtime path|src/quests/naturespirit.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|66|ORDER|src/quests/ikov.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|66|runtime path|src/quests/ikov.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|67|ORDER|src/quests/tbwt.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|67|runtime path|src/quests/tbwt.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|68|ORDER|src/quests/barcrawl.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|68|runtime path|src/quests/barcrawl.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|69|ORDER|src/quests/clocktower.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|69|runtime path|src/quests/clocktower.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|70|ORDER|src/quests/sheepherder.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|70|runtime path|src/quests/sheepherder.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|71|ORDER|src/quests/dwarfcannon.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|71|runtime path|src/quests/dwarfcannon.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|72|ORDER|src/quests/scorpcatcher.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|72|runtime path|src/quests/scorpcatcher.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|73|ORDER|src/quests/holygrail.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|73|runtime path|src/quests/holygrail.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|74|ORDER|src/quests/digsite.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|74|runtime path|src/quests/digsite.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|75|ORDER|src/quests/mortton.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|75|runtime path|src/quests/mortton.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|76|ORDER|src/quests/grandtree.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|76|runtime path|src/quests/grandtree.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|77|ORDER|src/quests/chompybird.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|77|runtime path|src/quests/chompybird.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|78|ORDER|src/quests/touristtrap.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|78|runtime path|src/quests/touristtrap.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|79|ORDER|src/quests/eadgar.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|79|runtime path|src/quests/eadgar.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|80|ORDER|src/quests/myreque.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|80|runtime path|src/quests/myreque.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|81|ORDER|src/quests/hauntedmine.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|81|runtime path|src/quests/hauntedmine.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|82|ORDER|src/quests/fremennik.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|82|runtime path|src/quests/fremennik.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|83|ORDER|src/quests/horror.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|83|runtime path|src/quests/horror.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|84|ORDER|src/quests/undergroundpass.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|84|runtime path|src/quests/undergroundpass.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|85|ORDER|src/quests/regicide.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|85|runtime path|src/quests/regicide.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|86|ORDER|src/quests/watchtower.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|86|runtime path|src/quests/watchtower.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|87|ORDER|src/quests/shilo.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|87|runtime path|src/quests/shilo.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|88|ORDER|src/quests/trollromance.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|88|runtime path|src/quests/trollromance.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|89|ORDER|src/quests/monkeymadness.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|89|runtime path|src/quests/monkeymadness.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|90|ORDER|src/quests/throne.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|90|runtime path|src/quests/throne.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|91|ORDER|src/quests/shieldofarrav.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|91|runtime path|src/quests/shieldofarrav.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|92|ORDER|src/quests/heroquest.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|92|runtime path|src/quests/heroquest.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|93|ORDER|src/quests/legendsCommon.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|93|runtime path|src/quests/legendsCommon.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|94|ORDER|src/quests/legendsCaves.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|94|runtime path|src/quests/legendsCaves.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|95|ORDER|src/quests/legendsJungle.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|95|runtime path|src/quests/legendsJungle.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|96|ORDER|src/quests/legends.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|96|runtime path|src/quests/legends.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|97|ORDER|src/quests/registry.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|97|runtime path|src/quests/registry.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|98|ORDER|src/planner/snapshot.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|98|runtime path|src/planner/snapshot.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|99|ORDER|src/delegates/builtins.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|99|runtime path|src/delegates/builtins.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|100|ORDER|src/delegates/pvm.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|100|runtime path|src/delegates/pvm.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|101|ORDER|src/delegates/skilling.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|101|runtime path|src/delegates/skilling.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|102|ORDER|src/trading/hub.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|102|runtime path|src/trading/hub.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|103|ORDER|src/activities/skills/bankstanding.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|103|runtime path|src/activities/skills/bankstanding.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|104|ORDER|src/activities/skills/smithing.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|104|runtime path|src/activities/skills/smithing.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|105|ORDER|src/activities/skills/jewelryMagic.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|105|runtime path|src/activities/skills/jewelryMagic.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|106|ORDER|src/activities/skills/runecraft.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|106|runtime path|src/activities/skills/runecraft.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|107|ORDER|src/activities/skills/agility.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|107|runtime path|src/activities/skills/agility.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|108|ORDER|src/activities/skills/thievingFiremaking.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|108|runtime path|src/activities/skills/thievingFiremaking.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|109|ORDER|src/activities/combat/combatCannon.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|109|runtime path|src/activities/combat/combatCannon.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|110|ORDER|src/activities/combat/fightKit.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|110|runtime path|src/activities/combat/fightKit.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|111|ORDER|src/activities/skills/gatheringEconomy.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|111|runtime path|src/activities/skills/gatheringEconomy.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|112|ORDER|src/activities/quests/questSupplies.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|112|runtime path|src/activities/quests/questSupplies.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|113|ORDER|src/activities/quests/questTraining.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|113|runtime path|src/activities/quests/questTraining.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|114|ORDER|src/mesh/sharedSites.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|114|runtime path|src/mesh/sharedSites.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|115|ORDER|src/activities/quests/questPartner.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|115|runtime path|src/activities/quests/questPartner.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|116|ORDER|src/activities/utilities/shopAndTools.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|116|runtime path|src/activities/utilities/shopAndTools.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|117|ORDER|src/activities/utilities/lootAndSkilling.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|117|runtime path|src/activities/utilities/lootAndSkilling.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|118|ORDER|src/activities/skills/herblorePipeline.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|118|runtime path|src/activities/skills/herblorePipeline.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|119|ORDER|src/mesh/quartermaster/qmConstants.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|119|runtime path|src/mesh/quartermaster/qmConstants.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|120|ORDER|src/mesh/quartermaster/amuletOrder.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|120|runtime path|src/mesh/quartermaster/amuletOrder.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|121|ORDER|src/mesh/supplyPolicy.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|121|runtime path|src/mesh/supplyPolicy.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|122|ORDER|src/mesh/tradeLedger.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|122|runtime path|src/mesh/tradeLedger.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|123|ORDER|src/mesh/quartermaster/qmOrders.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|123|runtime path|src/mesh/quartermaster/qmOrders.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|124|ORDER|src/activities/combat/dropHunt.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|124|runtime path|src/activities/combat/dropHunt.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|125|ORDER|src/activities/combat/pvmCamps.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|125|runtime path|src/activities/combat/pvmCamps.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|126|ORDER|src/mesh/quartermaster/qmTrace.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|126|runtime path|src/mesh/quartermaster/qmTrace.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|127|ORDER|src/mesh/meshTransfer.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|127|runtime path|src/mesh/meshTransfer.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|128|ORDER|src/mesh/quartermaster/election.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|128|runtime path|src/mesh/quartermaster/election.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|129|ORDER|src/mesh/quartermaster/gearDemand.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|129|runtime path|src/mesh/quartermaster/gearDemand.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|130|ORDER|src/mesh/quartermaster/ownership.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|130|runtime path|src/mesh/quartermaster/ownership.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|131|ORDER|src/mesh/quartermaster/shopTrip.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|131|runtime path|src/mesh/quartermaster/shopTrip.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|132|ORDER|src/mesh/quartermaster/shopOrder.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|132|runtime path|src/mesh/quartermaster/shopOrder.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|133|ORDER|src/mesh/quartermaster/unlockAdvice.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|133|runtime path|src/mesh/quartermaster/unlockAdvice.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|134|ORDER|src/mesh/quartermaster/procurement.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|134|runtime path|src/mesh/quartermaster/procurement.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|135|ORDER|src/mesh/quartermaster/stock.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|135|runtime path|src/mesh/quartermaster/stock.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|136|ORDER|src/mesh/quartermaster/meshQuartermaster.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|136|runtime path|src/mesh/quartermaster/meshQuartermaster.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|137|ORDER|src/mesh/quartermaster/qmDelivery.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|137|runtime path|src/mesh/quartermaster/qmDelivery.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|138|ORDER|src/mesh/quartermaster/qmProduction.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|138|runtime path|src/mesh/quartermaster/qmProduction.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-bundle.mjs|139|ORDER|src/activities/quests/nativeQuests.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|139|runtime path|src/activities/quests/nativeQuests.js|Can lead to errors|Target exists, boundary only
scripts/build-bundle.mjs|140|ORDER|src/MaxPlanner.js|Can lead to errors|Fixed list, source read from CWD
scripts/build-bundle.mjs|140|runtime path|src/MaxPlanner.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
scripts/build-min.mjs|2|module|node:child_process|Has no Issue|Node built-in
scripts/build-min.mjs|3|module|node:fs|Has no Issue|Node built-in
scripts/build-min.mjs|4|module|scripts/source-hash.mjs|Has no Issue|Located
scripts/build-min.mjs|6|path|dist/maxplanner.min.js|Can lead to errors|Root-relative operation
scripts/build-min.mjs|8|path|src/index.ts|Can lead to errors|Root-relative operation
scripts/check-all.mjs|3|module|node:child_process|Has no Issue|Node built-in
scripts/check-all.mjs|4|module|node:fs|Has no Issue|Node built-in
scripts/check-all.mjs|5|module|node:url|Has no Issue|Node built-in
scripts/check-all.mjs|18|path|scripts/build-bundle.mjs|Can lead to errors|Root-relative operation
scripts/check-all.mjs|19|path|scripts/audit-2004.mjs|Can lead to errors|Root-relative operation
scripts/check-all.mjs|20|path|scripts/check-quest-order.mjs|Can lead to errors|Target exists, boundary only
scripts/check-all.mjs|22|path|tests/phase-a.mjs|Can lead to errors|Root-relative operation
scripts/check-all.mjs|24|path|tests/phase5-trade.mjs|Can lead to errors|Root-relative operation
scripts/source-hash.mjs|3|module|node:crypto|Has no Issue|Node built-in
scripts/source-hash.mjs|4|module|node:fs|Has no Issue|Node built-in
scripts/source-hash.mjs|10|path|packages/rs2b0t-api/index.js|Can lead to errors|Root-relative operation
src/activities/combat/combatCannon.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/activities/combat/combatCannon.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/activities/combat/combatCannon.js|4|module|src/data/combat.js|Has no Issue|Located
src/activities/combat/combatCannon.js|5|module|src/data/items.js|Has no Issue|Located
src/activities/combat/combatCannon.js|6|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/activities/combat/combatCannon.js|7|module|src/data/world.js|Has no Issue|Located
src/activities/combat/combatCannon.js|8|module|src/services/navigation/zanaris.js|Has no Issue|Located
src/activities/combat/dropHunt.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/activities/combat/dropHunt.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/activities/combat/dropHunt.js|4|module|src/core/abiHelpers.js|Has no Issue|Located
src/activities/combat/dropHunt.js|5|module|src/data/items.js|Has no Issue|Located
src/activities/combat/dropHunt.js|6|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/activities/combat/dropHunt.js|7|module|src/data/world.js|Has no Issue|Located
src/activities/combat/fightKit.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/activities/combat/fightKit.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/activities/combat/fightKit.js|4|module|src/data/combat.js|Has no Issue|Located
src/activities/combat/pvmCamps.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/activities/combat/pvmCamps.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/activities/combat/pvmCamps.js|4|module|src/data/combat.js|Has no Issue|Located
src/activities/combat/pvmCamps.js|5|module|src/data/items.js|Has no Issue|Located
src/activities/combat/pvmCamps.js|6|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/activities/combat/pvmCamps.js|7|module|src/data/world.js|Has no Issue|Located
src/activities/combat/pvmCamps.js|8|module|src/quests/helpers.js|Has no Issue|Target exists, boundary only
src/activities/skills/agility.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/activities/skills/agility.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/activities/skills/agility.js|4|module|src/data/items.js|Has no Issue|Located
src/activities/skills/agility.js|5|module|src/data/world.js|Has no Issue|Located
src/activities/skills/bankstanding.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/activities/skills/bankstanding.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/activities/skills/bankstanding.js|4|module|src/data/items.js|Has no Issue|Located
src/activities/skills/gatheringEconomy.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/activities/skills/gatheringEconomy.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/activities/skills/gatheringEconomy.js|4|module|src/data/items.js|Has no Issue|Located
src/activities/skills/gatheringEconomy.js|5|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/activities/skills/gatheringEconomy.js|6|module|src/data/world.js|Has no Issue|Located
src/activities/skills/gatheringEconomy.js|7|module|src/planner/engine.js|Has no Issue|Located
src/activities/skills/herblorePipeline.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/activities/skills/herblorePipeline.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/activities/skills/herblorePipeline.js|4|module|src/data/items.js|Has no Issue|Located
src/activities/skills/herblorePipeline.js|5|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/activities/skills/herblorePipeline.js|6|module|src/data/world.js|Has no Issue|Located
src/activities/skills/jewelryMagic.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/activities/skills/jewelryMagic.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/activities/skills/jewelryMagic.js|4|module|src/data/items.js|Has no Issue|Located
src/activities/skills/jewelryMagic.js|5|module|src/data/world.js|Has no Issue|Located
src/activities/skills/runecraft.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/activities/skills/runecraft.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/activities/skills/runecraft.js|4|module|src/data/items.js|Has no Issue|Located
src/activities/skills/runecraft.js|5|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/activities/skills/runecraft.js|6|module|src/data/world.js|Has no Issue|Located
src/activities/skills/smithing.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/activities/skills/smithing.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/activities/skills/smithing.js|4|module|src/data/items.js|Has no Issue|Located
src/activities/skills/smithing.js|5|module|src/data/recipes.js|Has no Issue|Located
src/activities/skills/thievingFiremaking.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/activities/skills/thievingFiremaking.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/activities/skills/thievingFiremaking.js|4|module|src/data/items.js|Has no Issue|Located
src/activities/skills/thievingFiremaking.js|5|module|src/data/world.js|Has no Issue|Located
src/activities/utilities/lootAndSkilling.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/activities/utilities/lootAndSkilling.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/activities/utilities/lootAndSkilling.js|4|module|src/data/items.js|Has no Issue|Located
src/activities/utilities/lootAndSkilling.js|5|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/activities/utilities/lootAndSkilling.js|6|module|src/data/world.js|Has no Issue|Located
src/activities/utilities/shopAndTools.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/activities/utilities/shopAndTools.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/activities/utilities/shopAndTools.js|4|module|src/data/items.js|Has no Issue|Located
src/activities/utilities/shopAndTools.js|5|module|src/data/world.js|Has no Issue|Located
src/activities/utilities/shopAndTools.js|6|module|src/mesh/mesh.js|Has no Issue|Located
src/activities/utilities/shopAndTools.js|7|module|src/services/shopEntry.js|Has no Issue|Located
src/core/abiHelpers.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/core/abiHelpers.js|3|module|src/core/chatParsers.js|Has no Issue|Located
src/core/abiHelpers.js|4|module|src/data/items.js|Has no Issue|Located
src/core/abiHelpers.js|5|module|src/data/world.js|Has no Issue|Located
src/core/activityRegistry.js|2|module|src/data/items.js|Has no Issue|Located
src/core/activityRegistry.js|3|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/core/activityRegistry.js|4|module|src/quests/registry.js|Has no Issue|Target exists, boundary only
src/core/playerControls.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/core/playerControls.js|5|module|src/core/abiHelpers.js|Has no Issue|Located
src/core/playerControls.js|6|module|src/quests/helpers.js|Has no Issue|Target exists, boundary only
src/core/playerControls.js|7|module|src/quests/registry.js|Has no Issue|Target exists, boundary only
src/core/playerControls.js|8|module|src/ui/logControls.js|Has no Issue|Located
src/core/runtime.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/core/runtime.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/core/runtime.js|4|module|src/core/persistence.js|Has no Issue|Located
src/core/runtime.js|5|module|src/data/combat.js|Has no Issue|Located
src/core/runtime.js|6|module|src/data/items.js|Has no Issue|Located
src/core/runtime.js|7|module|src/data/world.js|Has no Issue|Located
src/core/runtime.js|8|module|src/planner/engine.js|Has no Issue|Located
src/core/runtime.js|9|module|src/settings.js|Has no Issue|Located
src/core/scheduler.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/core/scheduler.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/core/upkeep.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/core/upkeep.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/core/upkeep.js|4|module|src/data/items.js|Has no Issue|Located
src/core/upkeep.js|5|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/core/upkeep.js|6|module|src/data/recipes.js|Has no Issue|Located
src/core/upkeep.js|7|module|src/data/world.js|Has no Issue|Located
src/data/combat.js|3|module|src/data/world.js|Has no Issue|Located
src/data/shops.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/data/supplies.js|4|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/data/supplies.js|5|module|src/data/world.js|Has no Issue|Located
src/data/world.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/data/world.js|3|module|src/data/shops.js|Has no Issue|Located
src/data/world.js|370|module|src/data/shops.js|Has no Issue|Located
src/delegates/builtins.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/delegates/builtins.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/delegates/builtins.js|4|module|src/data/items.js|Has no Issue|Located
src/delegates/builtins.js|5|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/delegates/builtins.js|6|module|src/quests/registry.js|Has no Issue|Target exists, boundary only
src/delegates/pvm.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/delegates/pvm.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/delegates/pvm.js|4|module|src/data/combat.js|Has no Issue|Located
src/delegates/pvm.js|5|module|src/data/items.js|Has no Issue|Located
src/delegates/pvm.js|6|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/delegates/skilling.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/delegates/skilling.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/delegates/skilling.js|4|module|src/data/items.js|Has no Issue|Located
src/index.ts|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/index.ts|3|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/index.ts|4|module|src/settings.js|Has no Issue|Located
src/index.ts|5|module|src/MaxPlanner.js|Has no Issue|Located
src/index.ts|27|module|src/types.ts|Has no Issue|Type-only export under bundler resolution
src/MaxPlanner.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/MaxPlanner.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/MaxPlanner.js|4|module|src/core/scheduler.js|Has no Issue|Located
src/MaxPlanner.js|5|module|src/ui/overlay.js|Has no Issue|Located
src/MaxPlanner.js|6|module|src/core/playerControls.js|Has no Issue|Located
src/MaxPlanner.js|7|module|src/mesh/mesh.js|Has no Issue|Located
src/MaxPlanner.js|8|module|src/core/chatParsers.js|Has no Issue|Located
src/MaxPlanner.js|9|module|src/data/world.js|Has no Issue|Located
src/MaxPlanner.js|10|module|src/delegates/builtins.js|Has no Issue|Located
src/MaxPlanner.js|11|module|src/delegates/pvm.js|Has no Issue|Located
src/MaxPlanner.js|12|module|src/delegates/skilling.js|Has no Issue|Located
src/MaxPlanner.js|13|module|src/quests/barcrawl.js|Has no Issue|Target exists, boundary only
src/MaxPlanner.js|14|module|src/quests/lostcity.js|Has no Issue|Target exists, boundary only
src/MaxPlanner.js|15|module|src/services/navigation/zanaris.js|Has no Issue|Located
src/MaxPlanner.js|16|module|src/services/navigation/mountainTunnel.js|Has no Issue|Located
src/MaxPlanner.js|17|module|src/planner/snapshot.js|Has no Issue|Located
src/MaxPlanner.js|18|module|src/services/navigation/navigation.js|Has no Issue|Located
src/MaxPlanner.js|19|module|src/services/shopUnlocks.js|Has no Issue|Located
src/MaxPlanner.js|20|module|src/services/navigation/boatBridge.js|Has no Issue|Located
src/MaxPlanner.js|21|module|src/planner/audit.js|Has no Issue|Located
src/MaxPlanner.js|22|module|src/trading/hub.js|Has no Issue|Located
src/MaxPlanner.js|23|module|src/core/upkeep.js|Has no Issue|Located
src/MaxPlanner.js|24|module|src/core/runtime.js|Has no Issue|Located
src/MaxPlanner.js|25|module|src/planner/skillPlanner.js|Has no Issue|Located
src/MaxPlanner.js|26|module|src/activities/skills/bankstanding.js|Has no Issue|Located
src/MaxPlanner.js|27|module|src/activities/skills/smithing.js|Has no Issue|Located
src/MaxPlanner.js|28|module|src/activities/skills/jewelryMagic.js|Has no Issue|Located
src/MaxPlanner.js|29|module|src/activities/skills/runecraft.js|Has no Issue|Located
src/MaxPlanner.js|30|module|src/activities/skills/agility.js|Has no Issue|Located
src/MaxPlanner.js|31|module|src/activities/skills/thievingFiremaking.js|Has no Issue|Located
src/MaxPlanner.js|32|module|src/activities/combat/fightKit.js|Has no Issue|Located
src/MaxPlanner.js|33|module|src/activities/combat/combatCannon.js|Has no Issue|Located
src/MaxPlanner.js|34|module|src/activities/skills/gatheringEconomy.js|Has no Issue|Located
src/MaxPlanner.js|35|module|src/activities/quests/questSupplies.js|Has no Issue|Target exists, boundary only
src/MaxPlanner.js|36|module|src/activities/quests/questTraining.js|Has no Issue|Target exists, boundary only
src/MaxPlanner.js|37|module|src/mesh/sharedSites.js|Has no Issue|Located
src/MaxPlanner.js|38|module|src/activities/quests/questPartner.js|Has no Issue|Target exists, boundary only
src/MaxPlanner.js|39|module|src/activities/utilities/shopAndTools.js|Has no Issue|Located
src/MaxPlanner.js|40|module|src/activities/utilities/lootAndSkilling.js|Has no Issue|Located
src/MaxPlanner.js|41|module|src/activities/skills/herblorePipeline.js|Has no Issue|Located
src/MaxPlanner.js|42|module|src/mesh/quartermaster/amuletOrder.js|Has no Issue|Located
src/MaxPlanner.js|43|module|src/mesh/quartermaster/shopOrder.js|Has no Issue|Located
src/MaxPlanner.js|44|module|src/mesh/quartermaster/unlockAdvice.js|Has no Issue|Located
src/MaxPlanner.js|45|module|src/mesh/quartermaster/qmOrders.js|Has no Issue|Located
src/MaxPlanner.js|46|module|src/mesh/supplyPolicy.js|Has no Issue|Located
src/MaxPlanner.js|47|module|src/mesh/tradeLedger.js|Has no Issue|Located
src/MaxPlanner.js|48|module|src/activities/combat/dropHunt.js|Has no Issue|Located
src/MaxPlanner.js|49|module|src/activities/combat/pvmCamps.js|Has no Issue|Located
src/MaxPlanner.js|50|module|src/mesh/quartermaster/qmTrace.js|Has no Issue|Located
src/MaxPlanner.js|51|module|src/mesh/meshTransfer.js|Has no Issue|Located
src/MaxPlanner.js|52|module|src/mesh/quartermaster/qmDelivery.js|Has no Issue|Located
src/MaxPlanner.js|53|module|src/mesh/quartermaster/qmProduction.js|Has no Issue|Located
src/MaxPlanner.js|54|module|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
src/MaxPlanner.js|55|module|src/activities/quests/nativeQuests.js|Has no Issue|Target exists, boundary only
src/MaxPlanner.js|56|module|src/quests/registry.js|Has no Issue|Target exists, boundary only
src/mesh/mesh.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/mesh/mesh.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/mesh/mesh.js|4|module|src/core/chatParsers.js|Has no Issue|Located
src/mesh/mesh.js|5|module|src/core/persistence.js|Has no Issue|Located
src/mesh/mesh.js|6|module|src/data/items.js|Has no Issue|Located
src/mesh/mesh.js|7|module|src/data/world.js|Has no Issue|Located
src/mesh/mesh.js|8|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/mesh/mesh.js|9|module|src/services/unlockPath.js|Has no Issue|Located
src/mesh/mesh.js|10|module|src/planner/engine.js|Has no Issue|Located
src/mesh/meshTransfer.js|2|module|src/mesh/quartermaster/qmTrace.js|Has no Issue|Located
src/mesh/meshTransfer.js|3|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/mesh/meshTransfer.js|4|module|src/core/abiHelpers.js|Has no Issue|Located
src/mesh/meshTransfer.js|5|module|src/mesh/quartermaster/qmConstants.js|Has no Issue|Located
src/mesh/meshTransfer.js|6|module|src/mesh/quartermaster/qmConstants.js|Has no Issue|Located
src/mesh/meshTransfer.js|7|module|src/core/chatParsers.js|Has no Issue|Located
src/mesh/meshTransfer.js|8|module|src/data/items.js|Has no Issue|Located
src/mesh/quartermaster/amuletOrder.js|3|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/mesh/quartermaster/amuletOrder.js|4|module|src/data/items.js|Has no Issue|Located
src/mesh/quartermaster/amuletOrder.js|5|module|src/data/recipes.js|Has no Issue|Located
src/mesh/quartermaster/election.js|2|module|src/core/chatParsers.js|Has no Issue|Located
src/mesh/quartermaster/election.js|3|module|src/data/items.js|Has no Issue|Located
src/mesh/quartermaster/gearDemand.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/mesh/quartermaster/gearDemand.js|3|module|src/data/combat.js|Has no Issue|Located
src/mesh/quartermaster/gearDemand.js|4|module|src/data/world.js|Has no Issue|Located
src/mesh/quartermaster/gearDemand.js|5|module|src/mesh/quartermaster/qmConstants.js|Has no Issue|Located
src/mesh/quartermaster/meshQuartermaster.js|2|module|src/mesh/quartermaster/qmTrace.js|Has no Issue|Located
src/mesh/quartermaster/meshQuartermaster.js|3|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/mesh/quartermaster/meshQuartermaster.js|4|module|src/core/abiHelpers.js|Has no Issue|Located
src/mesh/quartermaster/meshQuartermaster.js|5|module|src/mesh/quartermaster/amuletOrder.js|Has no Issue|Located
src/mesh/quartermaster/meshQuartermaster.js|6|module|src/core/chatParsers.js|Has no Issue|Located
src/mesh/quartermaster/meshQuartermaster.js|7|module|src/data/combat.js|Has no Issue|Located
src/mesh/quartermaster/meshQuartermaster.js|8|module|src/data/items.js|Has no Issue|Located
src/mesh/quartermaster/meshQuartermaster.js|9|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/mesh/quartermaster/meshQuartermaster.js|10|module|src/mesh/mesh.js|Has no Issue|Located
src/mesh/quartermaster/meshQuartermaster.js|11|module|src/mesh/quartermaster/qmConstants.js|Has no Issue|Located
src/mesh/quartermaster/meshQuartermaster.js|12|module|src/mesh/quartermaster/qmConstants.js|Has no Issue|Located
src/mesh/quartermaster/meshQuartermaster.js|13|module|src/mesh/quartermaster/election.js|Has no Issue|Located
src/mesh/quartermaster/meshQuartermaster.js|14|module|src/mesh/quartermaster/gearDemand.js|Has no Issue|Located
src/mesh/quartermaster/meshQuartermaster.js|15|module|src/mesh/quartermaster/ownership.js|Has no Issue|Located
src/mesh/quartermaster/meshQuartermaster.js|16|module|src/mesh/quartermaster/procurement.js|Has no Issue|Located
src/mesh/quartermaster/meshQuartermaster.js|17|module|src/mesh/quartermaster/shopTrip.js|Has no Issue|Located
src/mesh/quartermaster/meshQuartermaster.js|18|module|src/mesh/quartermaster/stock.js|Has no Issue|Located
src/mesh/quartermaster/meshQuartermaster.js|19|module|src/data/world.js|Has no Issue|Located
src/mesh/quartermaster/ownership.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/mesh/quartermaster/ownership.js|3|module|src/data/combat.js|Has no Issue|Located
src/mesh/quartermaster/ownership.js|4|module|src/data/items.js|Has no Issue|Located
src/mesh/quartermaster/ownership.js|5|module|src/data/world.js|Has no Issue|Located
src/mesh/quartermaster/procurement.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/mesh/quartermaster/procurement.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/mesh/quartermaster/procurement.js|4|module|src/data/items.js|Has no Issue|Located
src/mesh/quartermaster/procurement.js|5|module|src/data/world.js|Has no Issue|Located
src/mesh/quartermaster/procurement.js|6|module|src/services/shopEntry.js|Has no Issue|Located
src/mesh/quartermaster/procurement.js|7|module|src/mesh/quartermaster/qmConstants.js|Has no Issue|Located
src/mesh/quartermaster/procurement.js|8|module|src/mesh/quartermaster/qmTrace.js|Has no Issue|Located
src/mesh/quartermaster/procurement.js|9|module|src/mesh/quartermaster/shopTrip.js|Has no Issue|Located
src/mesh/quartermaster/qmConstants.js|2|module|src/data/items.js|Has no Issue|Located
src/mesh/quartermaster/qmDelivery.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/mesh/quartermaster/qmDelivery.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/mesh/quartermaster/qmDelivery.js|4|module|src/core/chatParsers.js|Has no Issue|Located
src/mesh/quartermaster/qmDelivery.js|5|module|src/mesh/mesh.js|Has no Issue|Located
src/mesh/quartermaster/qmDelivery.js|6|module|src/data/items.js|Has no Issue|Located
src/mesh/quartermaster/qmDelivery.js|7|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/mesh/quartermaster/qmDelivery.js|8|module|src/data/world.js|Has no Issue|Located
src/mesh/quartermaster/qmDelivery.js|9|module|src/services/navigation/boatBridge.js|Has no Issue|Located
src/mesh/quartermaster/qmDelivery.js|10|module|src/services/navigation/mountainTunnel.js|Has no Issue|Located
src/mesh/quartermaster/qmDelivery.js|11|module|src/mesh/quartermaster/qmConstants.js|Has no Issue|Located
src/mesh/quartermaster/qmDelivery.js|12|module|src/mesh/quartermaster/qmConstants.js|Has no Issue|Located
src/mesh/quartermaster/qmOrders.js|2|module|src/core/abiHelpers.js|Has no Issue|Located
src/mesh/quartermaster/qmOrders.js|3|module|src/data/items.js|Has no Issue|Located
src/mesh/quartermaster/qmOrders.js|4|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/mesh/quartermaster/qmProduction.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/mesh/quartermaster/qmProduction.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/mesh/quartermaster/qmProduction.js|4|module|src/mesh/mesh.js|Has no Issue|Located
src/mesh/quartermaster/qmProduction.js|5|module|src/mesh/quartermaster/amuletOrder.js|Has no Issue|Located
src/mesh/quartermaster/qmProduction.js|6|module|src/activities/skills/herblorePipeline.js|Has no Issue|Located
src/mesh/quartermaster/qmProduction.js|7|module|src/core/chatParsers.js|Has no Issue|Located
src/mesh/quartermaster/qmProduction.js|8|module|src/core/persistence.js|Has no Issue|Located
src/mesh/quartermaster/qmProduction.js|9|module|src/mesh/quartermaster/qmConstants.js|Has no Issue|Located
src/mesh/quartermaster/qmProduction.js|10|module|src/data/combat.js|Has no Issue|Located
src/mesh/quartermaster/qmProduction.js|11|module|src/data/items.js|Has no Issue|Located
src/mesh/quartermaster/qmProduction.js|12|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/mesh/quartermaster/qmProduction.js|13|module|src/data/supplies.js|Has no Issue|Located
src/mesh/quartermaster/qmProduction.js|14|module|src/data/world.js|Has no Issue|Located
src/mesh/quartermaster/qmTrace.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/mesh/quartermaster/qmTrace.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/mesh/quartermaster/shopOrder.js|2|module|src/core/abiHelpers.js|Has no Issue|Located
src/mesh/quartermaster/shopOrder.js|3|module|src/data/items.js|Has no Issue|Located
src/mesh/quartermaster/shopOrder.js|4|module|src/data/world.js|Has no Issue|Located
src/mesh/quartermaster/shopOrder.js|5|module|src/services/shopEntry.js|Has no Issue|Located
src/mesh/quartermaster/shopOrder.js|6|module|src/mesh/mesh.js|Has no Issue|Located
src/mesh/quartermaster/shopOrder.js|7|module|src/mesh/quartermaster/shopTrip.js|Has no Issue|Located
src/mesh/quartermaster/shopTrip.js|2|module|src/core/abiHelpers.js|Has no Issue|Located
src/mesh/quartermaster/shopTrip.js|3|module|src/data/items.js|Has no Issue|Located
src/mesh/quartermaster/stock.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/mesh/quartermaster/stock.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/mesh/quartermaster/stock.js|4|module|src/data/combat.js|Has no Issue|Located
src/mesh/quartermaster/stock.js|5|module|src/data/items.js|Has no Issue|Located
src/mesh/quartermaster/stock.js|6|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/mesh/quartermaster/stock.js|7|module|src/data/world.js|Has no Issue|Located
src/mesh/quartermaster/stock.js|8|module|src/mesh/quartermaster/qmConstants.js|Has no Issue|Located
src/mesh/quartermaster/unlockAdvice.js|2|module|src/data/items.js|Has no Issue|Located
src/mesh/quartermaster/unlockAdvice.js|3|module|src/data/supplies.js|Has no Issue|Located
src/mesh/quartermaster/unlockAdvice.js|4|module|src/data/world.js|Has no Issue|Located
src/mesh/quartermaster/unlockAdvice.js|5|module|src/services/shopEntry.js|Has no Issue|Located
src/mesh/quartermaster/unlockAdvice.js|6|module|src/services/unlockPath.js|Has no Issue|Located
src/mesh/quartermaster/unlockAdvice.js|7|module|src/mesh/quartermaster/qmConstants.js|Has no Issue|Located
src/mesh/quartermaster/unlockAdvice.js|8|module|src/mesh/quartermaster/shopTrip.js|Has no Issue|Located
src/mesh/sharedSites.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/mesh/supplyPolicy.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/mesh/supplyPolicy.js|3|module|src/data/world.js|Has no Issue|Located
src/mesh/supplyPolicy.js|4|module|src/data/items.js|Has no Issue|Located
src/mesh/supplyPolicy.js|5|module|src/core/chatParsers.js|Has no Issue|Located
src/mesh/tradeLedger.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/mesh/tradeLedger.js|4|module|src/core/chatParsers.js|Has no Issue|Located
src/mesh/tradeLedger.js|5|module|src/core/persistence.js|Has no Issue|Located
src/mesh/tradeLedger.js|6|module|src/data/items.js|Has no Issue|Located
src/planner/accountPlan.js|4|module|src/data/combat.js|Has no Issue|Located
src/planner/accountPlan.js|5|module|src/data/items.js|Has no Issue|Located
src/planner/accountPlan.js|6|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/planner/accountPlan.js|7|module|src/data/recipes.js|Has no Issue|Located
src/planner/accountPlan.js|8|module|src/planner/engine.js|Has no Issue|Located
src/planner/audit.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/planner/audit.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/planner/audit.js|4|module|src/data/items.js|Has no Issue|Located
src/planner/audit.js|5|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/planner/audit.js|6|module|src/quests/registry.js|Has no Issue|Target exists, boundary only
src/planner/audit.js|7|module|src/planner/accountPlan.js|Has no Issue|Located
src/planner/audit.js|8|module|src/planner/engine.js|Has no Issue|Located
src/planner/audit.js|9|module|src/planner/skills/milestones.js|Has no Issue|Located
src/planner/engine.js|2|module|src/data/items.js|Has no Issue|Located
src/planner/engine.js|3|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/planner/engine.js|4|module|src/data/questOrder.js|Has no Issue|Target exists, boundary only
src/planner/engine.js|5|module|src/data/recipes.js|Has no Issue|Located
src/planner/skillPlanner.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/planner/skillPlanner.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/planner/skillPlanner.js|4|module|src/core/persistence.js|Has no Issue|Located
src/planner/skillPlanner.js|5|module|src/data/combat.js|Has no Issue|Located
src/planner/skillPlanner.js|6|module|src/data/items.js|Has no Issue|Located
src/planner/skillPlanner.js|7|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/planner/skillPlanner.js|8|module|src/data/recipes.js|Has no Issue|Located
src/planner/skillPlanner.js|9|module|src/data/world.js|Has no Issue|Located
src/planner/skillPlanner.js|10|module|src/planner/engine.js|Has no Issue|Located
src/planner/skillPlanner.js|11|module|src/planner/skills/milestones.js|Has no Issue|Located
src/planner/skillPlanner.js|12|module|src/planner/skills/preferences.js|Has no Issue|Located
src/planner/skillPlanner.js|13|module|src/planner/skills/taskManager.js|Has no Issue|Located
src/planner/skills/milestones.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/planner/skills/preferences.js|2|module|src/data/combat.js|Has no Issue|Located
src/planner/skills/taskManager.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/planner/skills/taskManager.js|3|module|src/data/combat.js|Has no Issue|Located
src/planner/skills/taskManager.js|4|module|src/data/items.js|Has no Issue|Located
src/planner/skills/taskManager.js|5|module|src/planner/engine.js|Has no Issue|Located
src/planner/snapshot.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/planner/snapshot.js|3|module|src/core/activityRegistry.js|Has no Issue|Located
src/planner/snapshot.js|4|module|src/core/abiHelpers.js|Has no Issue|Located
src/planner/snapshot.js|5|module|src/data/items.js|Has no Issue|Located
src/planner/snapshot.js|6|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/planner/snapshot.js|7|module|src/quests/registry.js|Has no Issue|Target exists, boundary only
src/planner/snapshot.js|8|module|src/planner/engine.js|Has no Issue|Located
src/services/navigation/boatBridge.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/services/navigation/boatBridge.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/services/navigation/boatBridge.js|4|module|src/data/combat.js|Has no Issue|Located
src/services/navigation/boatBridge.js|5|module|src/data/items.js|Has no Issue|Located
src/services/navigation/boatBridge.js|6|module|src/data/world.js|Has no Issue|Located
src/services/navigation/mountainTunnel.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/services/navigation/mountainTunnel.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/services/navigation/navigation.js|2|module|src/services/navigation/boatBridge.js|Has no Issue|Located
src/services/navigation/navigation.js|3|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/services/navigation/navigation.js|4|module|src/core/abiHelpers.js|Has no Issue|Located
src/services/navigation/navigation.js|5|module|src/quests/registry.js|Has no Issue|Target exists, boundary only
src/services/navigation/navigation.js|6|module|src/data/items.js|Has no Issue|Located
src/services/navigation/navigation.js|7|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/services/navigation/navigation.js|8|module|src/data/world.js|Has no Issue|Located
src/services/navigation/zanaris.js|3|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/services/navigation/zanaris.js|4|module|src/core/abiHelpers.js|Has no Issue|Located
src/services/navigation/zanaris.js|5|module|src/data/world.js|Has no Issue|Located
src/services/shopEntry.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/services/shopEntry.js|3|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/services/shopUnlocks.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/services/shopUnlocks.js|3|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/services/shopUnlocks.js|4|module|src/data/shops.js|Has no Issue|Located
src/services/shopUnlocks.js|5|module|src/services/shopEntry.js|Has no Issue|Located
src/services/unlockPath.js|2|module|src/data/quests.js|Has no Issue|Target exists, boundary only
src/services/unlockPath.js|3|module|src/data/shops.js|Has no Issue|Located
src/trading/hub.js|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
src/trading/hub.js|3|module|src/core/abiHelpers.js|Has no Issue|Located
src/trading/hub.js|4|module|src/core/chatParsers.js|Has no Issue|Located
src/trading/hub.js|5|module|src/data/combat.js|Has no Issue|Located
src/trading/hub.js|6|module|src/data/items.js|Has no Issue|Located
src/trading/hub.js|7|module|src/data/world.js|Has no Issue|Located
src/types.ts|2|module|packages/rs2b0t-api/index.js|Can lead to errors|Local shim requires matching injected ABI or test double
tests/phase-a.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/phase-a.mjs|3|module|node:test|Has no Issue|Node built-in
tests/phase-a.mjs|10|import|src/mesh/mesh.js|Has no Issue|Located
tests/phase-a.mjs|11|import|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/phase-a.mjs|12|import|src/mesh/meshTransfer.js|Has no Issue|Located
tests/phase-a.mjs|13|import|src/mesh/quartermaster/qmTrace.js|Has no Issue|Located
tests/phase-a.mjs|14|import|src/data/quests.js|Has no Issue|Target exists, boundary only
tests/phase-a.mjs|15|import|src/core/persistence.js|Has no Issue|Located
tests/phase-a.mjs|156|import|src/mesh/quartermaster/qmDelivery.js|Has no Issue|Located
tests/phase-a.mjs|157|import|src/activities/quests/nativeQuests.js|Has no Issue|Target exists, boundary only
tests/phase-a.mjs|185|import|src/quests/helpers.js|Has no Issue|Target exists, boundary only
tests/phase-a.mjs|195|import|node:fs|Has no Issue|Node built-in
tests/phase-a.mjs|197|URL|src/quests|Has no Issue|Target exists, boundary only
tests/phase-a.mjs|198|path|src/quests|Has no Issue|Target exists, boundary only
tests/phase01.mjs|2|module|bun|Can lead to errors|Bun runtime required
tests/phase01.mjs|3|module|node:fs|Has no Issue|Node built-in
tests/phase01.mjs|138|runtime path|src/MaxPlanner.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase01.mjs|139|runtime path|src/settings.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase01.mjs|140|runtime path|src/data/world.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase01.mjs|141|runtime path|src/data/quests.js|Can lead to errors|Target exists, boundary only
tests/phase01.mjs|142|runtime path|src/data/items.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase01.mjs|613|runtime path|src/quests/helpers.js|Can lead to errors|Target exists, boundary only
tests/phase2-plan.mjs|4|module|node:fs|Has no Issue|Node built-in
tests/phase2-plan.mjs|6|URL|tests/phase2-objs.json|Has no Issue|Located
tests/phase2-plan.mjs|24|runtime path|src/MaxPlanner.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase2-plan.mjs|25|runtime path|src/data/quests.js|Can lead to errors|Target exists, boundary only
tests/phase2-plan.mjs|26|runtime path|src/data/supplies.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase2-plan.mjs|27|runtime path|src/data/questOrder.js|Can lead to errors|Target exists, boundary only
tests/phase2-plan.mjs|28|runtime path|src/data/items.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase2-shop.mjs|3|module|node:fs|Has no Issue|Node built-in
tests/phase2-shop.mjs|4|URL|tests/phase2-objs.json|Has no Issue|Located
tests/phase2-shop.mjs|18|runtime path|src/MaxPlanner.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase2-supply.mjs|3|module|node:fs|Has no Issue|Node built-in
tests/phase2-supply.mjs|5|URL|tests/phase2-objs.json|Has no Issue|Located
tests/phase2-supply.mjs|62|runtime path|src/MaxPlanner.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase2-supply.mjs|63|runtime path|src/data/supplies.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase3.mjs|1|module|tests/phase3_world.mjs|Has no Issue|Located
tests/phase3.mjs|2|module|tests/phase3_world.mjs|Has no Issue|Located
tests/phase3.mjs|223|import|node:fs|Has no Issue|Node built-in
tests/phase3.mjs|224|runtime path|src/services/navigation/boatBridge.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase3.mjs|224|runtime path|src/activities/skills/thievingFiremaking.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase3.mjs|224|runtime path|src/quests/barcrawl.js|Can lead to errors|Target exists, boundary only
tests/phase3.mjs|224|runtime path|src/services/navigation/navigation.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase3_world.mjs|341|runtime path|src/MaxPlanner.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase3_world.mjs|342|runtime path|src/data/world.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase4-planner.mjs|14|runtime path|src/data/quests.js|Can lead to errors|Target exists, boundary only
tests/phase4-planner.mjs|14|runtime path|src/planner/engine.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase4-planner.mjs|15|runtime path|src/planner/snapshot.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase4-planner.mjs|15|runtime path|src/services/navigation/navigation.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase4-planner.mjs|15|runtime path|src/core/runtime.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase4-planner.mjs|15|runtime path|src/planner/skillPlanner.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase4-planner.mjs|15|runtime path|src/activities/utilities/shopAndTools.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase4-planner.mjs|15|runtime path|src/activities/combat/combatCannon.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase4-planner.mjs|15|runtime path|src/activities/quests/questSupplies.js|Can lead to errors|Target exists, boundary only
tests/phase4-planner.mjs|15|runtime path|src/activities/quests/nativeQuests.js|Can lead to errors|Target exists, boundary only
tests/phase4-planner.mjs|15|runtime path|src/activities/quests/questTraining.js|Can lead to errors|Target exists, boundary only
tests/phase4-planner.mjs|57|runtime path|src/quests/safespot.js|Can lead to errors|Target exists, boundary only
tests/phase4-planner.mjs|65|runtime path|src/mesh/meshTransfer.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase4-planner.mjs|65|runtime path|src/activities/skills/gatheringEconomy.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase5-trade.mjs|3|module|node:async_hooks|Has no Issue|Node built-in
tests/phase5-trade.mjs|4|module|node:fs|Has no Issue|Node built-in
tests/phase5-trade.mjs|11|URL|tests/phase2-objs.json|Has no Issue|Located
tests/phase5-trade.mjs|126|import|node:fs|Has no Issue|Node built-in
tests/phase5-trade.mjs|95|runtime path|src/data/world.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase5-trade.mjs|95|runtime path|src/MaxPlanner.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase5-trade.mjs|187|runtime path|src/MaxPlanner.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase5-trade.mjs|213|runtime path|src/MaxPlanner.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase7.mjs|2|module|bun|Can lead to errors|Bun runtime required
tests/phase7.mjs|3|module|node:fs|Has no Issue|Node built-in
tests/phase7.mjs|137|runtime path|src/MaxPlanner.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase7.mjs|138|runtime path|src/settings.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase7.mjs|139|runtime path|src/data/world.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/phase7.mjs|140|runtime path|src/data/quests.js|Can lead to errors|Target exists, boundary only
tests/phase7.mjs|141|runtime path|src/data/items.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r10-qm-stock.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r10-qm-stock.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r10-qm-stock.mjs|10|import|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/r10-qm-stock.mjs|11|import|src/mesh/quartermaster/qmDelivery.js|Has no Issue|Located
tests/r10-qm-stock.mjs|12|import|src/services/navigation/navigation.js|Has no Issue|Located
tests/r10-qm-stock.mjs|13|import|src/core/abiHelpers.js|Has no Issue|Located
tests/r10-qm-stock.mjs|14|import|src/mesh/meshTransfer.js|Has no Issue|Located
tests/r10-qm-stock.mjs|74|import|src/activities/combat/combatCannon.js|Has no Issue|Located
tests/r11-review-a1.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r11-review-a1.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r11-review-a1.mjs|10|import|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/r11-review-a1.mjs|11|import|src/mesh/quartermaster/qmDelivery.js|Has no Issue|Located
tests/r11-review-a1.mjs|12|import|src/services/navigation/navigation.js|Has no Issue|Located
tests/r11-review-a1.mjs|13|import|src/core/abiHelpers.js|Has no Issue|Located
tests/r11-review-a1.mjs|14|import|src/mesh/meshTransfer.js|Has no Issue|Located
tests/r11-review-a1.mjs|19|import|src/mesh/meshTransfer.js|Has no Issue|Located
tests/r11-review-a1.mjs|20|import|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/r11-review-a1.mjs|21|import|src/core/runtime.js|Has no Issue|Located
tests/r11-review-a1.mjs|22|import|src/data/items.js|Has no Issue|Located
tests/r12-recheck-a1.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r12-recheck-a1.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r12-recheck-a1.mjs|10|import|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/r12-recheck-a1.mjs|11|import|src/mesh/quartermaster/qmDelivery.js|Has no Issue|Located
tests/r12-recheck-a1.mjs|12|import|src/services/navigation/navigation.js|Has no Issue|Located
tests/r12-recheck-a1.mjs|13|import|src/core/runtime.js|Has no Issue|Located
tests/r13-recheck2-a1.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r13-recheck2-a1.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r13-recheck2-a1.mjs|10|import|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/r13-recheck2-a1.mjs|11|import|src/mesh/quartermaster/qmDelivery.js|Has no Issue|Located
tests/r13-recheck2-a1.mjs|12|import|src/services/navigation/navigation.js|Has no Issue|Located
tests/r14-fleet-logs.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r14-fleet-logs.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r14-fleet-logs.mjs|13|import|src/planner/engine.js|Has no Issue|Located
tests/r14-fleet-logs.mjs|14|import|src/data/quests.js|Has no Issue|Target exists, boundary only
tests/r14-fleet-logs.mjs|15|import|src/data/recipes.js|Has no Issue|Located
tests/r14-fleet-logs.mjs|16|import|src/data/items.js|Has no Issue|Located
tests/r14-fleet-logs.mjs|17|import|src/core/upkeep.js|Has no Issue|Located
tests/r14-fleet-logs.mjs|18|import|src/activities/skills/bankstanding.js|Has no Issue|Located
tests/r14-fleet-logs.mjs|19|import|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/r14-fleet-logs.mjs|20|import|src/mesh/quartermaster/qmDelivery.js|Has no Issue|Located
tests/r14-fleet-logs.mjs|21|import|src/services/navigation/navigation.js|Has no Issue|Located
tests/r15-qm-shops.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r15-qm-shops.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r15-qm-shops.mjs|4|module|node:fs|Has no Issue|Node built-in
tests/r15-qm-shops.mjs|11|import|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/r15-qm-shops.mjs|12|import|src/mesh/quartermaster/qmDelivery.js|Has no Issue|Located
tests/r15-qm-shops.mjs|13|import|src/mesh/quartermaster/qmProduction.js|Has no Issue|Located
tests/r15-qm-shops.mjs|14|import|src/services/navigation/navigation.js|Has no Issue|Located
tests/r15-qm-shops.mjs|15|import|src/data/world.js|Has no Issue|Located
tests/r15-qm-shops.mjs|16|import|src/activities/utilities/shopAndTools.js|Has no Issue|Located
tests/r16-drop-hunt.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r16-drop-hunt.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r16-drop-hunt.mjs|11|import|src/activities/combat/dropHunt.js|Has no Issue|Located
tests/r16-drop-hunt.mjs|12|import|src/mesh/quartermaster/qmProduction.js|Has no Issue|Located
tests/r16-drop-hunt.mjs|13|import|src/mesh/mesh.js|Has no Issue|Located
tests/r16-drop-hunt.mjs|14|import|src/data/world.js|Has no Issue|Located
tests/r17-amulet-order.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r17-amulet-order.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r17-amulet-order.mjs|9|import|src/mesh/quartermaster/amuletOrder.js|Has no Issue|Located
tests/r17-amulet-order.mjs|10|import|src/mesh/quartermaster/qmProduction.js|Has no Issue|Located
tests/r17-amulet-order.mjs|11|import|src/planner/skillPlanner.js|Has no Issue|Located
tests/r17-amulet-order.mjs|62|import|src/data/recipes.js|Has no Issue|Located
tests/r17-amulet-order.mjs|62|import|node:fs|Has no Issue|Node built-in
tests/r18-mountain.mjs|2|module|node:test|Has no Issue|Node built-in
tests/r18-mountain.mjs|3|module|node:assert/strict|Has no Issue|Node built-in
tests/r18-mountain.mjs|11|import|src/services/navigation/boatBridge.js|Has no Issue|Located
tests/r18-mountain.mjs|12|import|src/services/navigation/navigation.js|Has no Issue|Located
tests/r19-supply-policy.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r19-supply-policy.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r19-supply-policy.mjs|11|pick|src/mesh/supplyPolicy.js|Has no Issue|Located
tests/r19-supply-policy.mjs|12|pick|src/activities/utilities/shopAndTools.js|Has no Issue|Located
tests/r19-supply-policy.mjs|13|pick|src/activities/quests/questSupplies.js|Has no Issue|Target exists, boundary only
tests/r19-supply-policy.mjs|14|pick|src/mesh/quartermaster/qmProduction.js|Has no Issue|Located
tests/r19-supply-policy.mjs|15|pick|src/mesh/quartermaster/amuletOrder.js|Has no Issue|Located
tests/r19-supply-policy.mjs|16|pick|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/r19-supply-policy.mjs|17|pick|src/mesh/quartermaster/qmDelivery.js|Has no Issue|Located
tests/r19-supply-policy.mjs|18|pick|src/mesh/mesh.js|Has no Issue|Located
tests/r19-supply-policy.mjs|19|pick|src/planner/snapshot.js|Has no Issue|Located
tests/r19-supply-policy.mjs|108|import|src/activities/skills/herblorePipeline.js|Has no Issue|Located
tests/r20-trade-ledger.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r20-trade-ledger.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r20-trade-ledger.mjs|10|import|src/mesh/tradeLedger.js|Has no Issue|Located
tests/r20-trade-ledger.mjs|11|import|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/r21-orders.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r21-orders.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r21-orders.mjs|9|pick|src/mesh/quartermaster/qmOrders.js|Has no Issue|Located
tests/r21-orders.mjs|9|pick|src/mesh/quartermaster/qmDelivery.js|Has no Issue|Located
tests/r22-readiness.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r22-readiness.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r22-readiness.mjs|9|pick|src/mesh/mesh.js|Has no Issue|Located
tests/r22-readiness.mjs|9|pick|src/mesh/quartermaster/qmDelivery.js|Has no Issue|Located
tests/r22-readiness.mjs|9|pick|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/r23-storage-read.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r23-storage-read.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r23-storage-read.mjs|10|import|src/mesh/tradeLedger.js|Has no Issue|Located
tests/r23-storage-read.mjs|11|import|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/r23-storage-read.mjs|88|import|src/core/runtime.js|Has no Issue|Located
tests/r24-fight-kit.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r24-fight-kit.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r24-fight-kit.mjs|12|pick|src/activities/combat/combatCannon.js|Has no Issue|Located
tests/r24-fight-kit.mjs|12|pick|src/activities/combat/fightKit.js|Has no Issue|Located
tests/r24-fight-kit.mjs|12|pick|src/activities/combat/pvmCamps.js|Has no Issue|Located
tests/r24-fight-kit.mjs|12|pick|src/mesh/supplyPolicy.js|Has no Issue|Located
tests/r24-fight-kit.mjs|62|pick|src/delegates/pvm.js|Has no Issue|Located
tests/r24-fight-kit.mjs|80|pick|src/activities/skills/runecraft.js|Has no Issue|Located
tests/r25-gnome-pipe.mjs|3|module|node:assert/strict|Has no Issue|Node built-in
tests/r25-gnome-pipe.mjs|4|module|node:test|Has no Issue|Node built-in
tests/r25-gnome-pipe.mjs|15|import|src/activities/skills/agility.js|Has no Issue|Located
tests/r25-gnome-pipe.mjs|16|import|src/mesh/sharedSites.js|Has no Issue|Located
tests/r25-gnome-pipe.mjs|17|import|src/mesh/mesh.js|Has no Issue|Located
tests/r28-wilderness.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r28-wilderness.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r28-wilderness.mjs|8|import|src/core/abiHelpers.js|Has no Issue|Located
tests/r29-delivery-joined.mjs|3|module|node:assert/strict|Has no Issue|Node built-in
tests/r29-delivery-joined.mjs|4|module|node:test|Has no Issue|Node built-in
tests/r29-delivery-joined.mjs|11|pick|src/mesh/quartermaster/qmOrders.js|Has no Issue|Located
tests/r29-delivery-joined.mjs|11|pick|src/mesh/quartermaster/qmDelivery.js|Has no Issue|Located
tests/r29-delivery-joined.mjs|11|import|src/mesh/tradeLedger.js|Has no Issue|Located
tests/r29-delivery-joined.mjs|12|import|src/planner/engine.js|Has no Issue|Located
tests/r29-delivery-joined.mjs|12|import|src/data/quests.js|Has no Issue|Target exists, boundary only
tests/r31-handoffs.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r31-handoffs.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r31-handoffs.mjs|9|pick|src/mesh/quartermaster/qmDelivery.js|Has no Issue|Located
tests/r31-handoffs.mjs|9|pick|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/r31-handoffs.mjs|13|pick|src/services/navigation/navigation.js|Has no Issue|Located
tests/r31-handoffs.mjs|13|pick|src/mesh/mesh.js|Has no Issue|Located
tests/r31-handoffs.mjs|13|import|src/data/world.js|Has no Issue|Located
tests/r31-handoffs.mjs|64|pick|src/mesh/meshTransfer.js|Has no Issue|Located
tests/r32-bank-list.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r32-bank-list.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r32-bank-list.mjs|4|module|node:fs|Has no Issue|Node built-in
tests/r32-bank-list.mjs|8|import|src/data/world.js|Has no Issue|Located
tests/r32-bank-list.mjs|8|import|src/data/combat.js|Has no Issue|Located
tests/r32-bank-list.mjs|8|import|src/services/navigation/navigation.js|Has no Issue|Located
tests/r33-account-plan.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r33-account-plan.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r33-account-plan.mjs|8|import|src/planner/accountPlan.js|Has no Issue|Located
tests/r33-account-plan.mjs|9|import|src/planner/engine.js|Has no Issue|Located
tests/r33-account-plan.mjs|10|import|src/data/quests.js|Has no Issue|Target exists, boundary only
tests/r33-account-plan.mjs|11|import|src/data/recipes.js|Has no Issue|Located
tests/r33-account-plan.mjs|12|import|src/data/combat.js|Has no Issue|Located
tests/r33-account-plan.mjs|13|import|src/data/items.js|Has no Issue|Located
tests/r34-shadow-plan-stock.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r34-shadow-plan-stock.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r34-shadow-plan-stock.mjs|12|import|src/planner/audit.js|Has no Issue|Located
tests/r34-shadow-plan-stock.mjs|13|import|src/planner/engine.js|Has no Issue|Located
tests/r34-shadow-plan-stock.mjs|14|import|src/data/quests.js|Has no Issue|Target exists, boundary only
tests/r35-qm-shop-memory.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r35-qm-shop-memory.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r35-qm-shop-memory.mjs|18|import|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/r35-qm-shop-memory.mjs|19|import|src/mesh/quartermaster/qmDelivery.js|Has no Issue|Located
tests/r35-qm-shop-memory.mjs|20|import|src/data/world.js|Has no Issue|Located
tests/r36-shop-list.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r36-shop-list.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r36-shop-list.mjs|4|module|node:fs|Has no Issue|Node built-in
tests/r36-shop-list.mjs|7|import|src/data/shops.js|Has no Issue|Located
tests/r36-shop-list.mjs|8|import|src/data/world.js|Has no Issue|Located
tests/r36-shop-list.mjs|9|import|src/mesh/mesh.js|Has no Issue|Located
tests/r36-shop-list.mjs|17|URL|tests/fixtures/shop-options.json|Has no Issue|Located
tests/r37-shop-entry.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r37-shop-entry.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r37-shop-entry.mjs|11|import|src/data/shops.js|Has no Issue|Located
tests/r37-shop-entry.mjs|12|import|src/data/world.js|Has no Issue|Located
tests/r37-shop-entry.mjs|13|import|src/data/quests.js|Has no Issue|Target exists, boundary only
tests/r37-shop-entry.mjs|14|import|src/services/shopEntry.js|Has no Issue|Located
tests/r37-shop-entry.mjs|15|import|src/mesh/mesh.js|Has no Issue|Located
tests/r37-shop-entry.mjs|16|import|src/services/navigation/navigation.js|Has no Issue|Located
tests/r37-shop-entry.mjs|17|import|src/mesh/quartermaster/ownership.js|Has no Issue|Located
tests/r37-shop-entry.mjs|18|import|src/mesh/quartermaster/procurement.js|Has no Issue|Located
tests/r37-shop-entry.mjs|19|import|src/activities/utilities/shopAndTools.js|Has no Issue|Located
tests/r38-shop-unlocks.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r38-shop-unlocks.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r38-shop-unlocks.mjs|16|import|src/services/shopUnlocks.js|Has no Issue|Located
tests/r38-shop-unlocks.mjs|17|import|src/services/navigation/navigation.js|Has no Issue|Located
tests/r38-shop-unlocks.mjs|18|import|src/core/scheduler.js|Has no Issue|Located
tests/r38-shop-unlocks.mjs|19|import|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/r38-shop-unlocks.mjs|20|import|src/data/quests.js|Has no Issue|Target exists, boundary only
tests/r39-guild-shilo-shops.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r39-guild-shilo-shops.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r39-guild-shilo-shops.mjs|4|module|node:fs|Has no Issue|Node built-in
tests/r39-guild-shilo-shops.mjs|12|import|src/data/shops.js|Has no Issue|Located
tests/r39-guild-shilo-shops.mjs|13|import|src/activities/utilities/shopAndTools.js|Has no Issue|Located
tests/r39-guild-shilo-shops.mjs|14|import|src/mesh/quartermaster/procurement.js|Has no Issue|Located
tests/r39-guild-shilo-shops.mjs|15|import|src/mesh/quartermaster/qmProduction.js|Has no Issue|Located
tests/r39-guild-shilo-shops.mjs|16|import|src/mesh/quartermaster/gearDemand.js|Has no Issue|Located
tests/r39-guild-shilo-shops.mjs|17|import|src/mesh/quartermaster/ownership.js|Has no Issue|Located
tests/r4-settlement.mjs|2|module|node:test|Has no Issue|Node built-in
tests/r4-settlement.mjs|3|module|node:assert/strict|Has no Issue|Node built-in
tests/r4-settlement.mjs|12|import|src/mesh/meshTransfer.js|Has no Issue|Located
tests/r40-shop-trip.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r40-shop-trip.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r40-shop-trip.mjs|4|module|node:fs|Has no Issue|Node built-in
tests/r40-shop-trip.mjs|20|import|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/r40-shop-trip.mjs|21|import|src/mesh/quartermaster/qmDelivery.js|Has no Issue|Located
tests/r40-shop-trip.mjs|22|import|src/mesh/quartermaster/shopTrip.js|Has no Issue|Located
tests/r40-shop-trip.mjs|23|import|src/data/shops.js|Has no Issue|Located
tests/r41-shop-orders.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r41-shop-orders.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r41-shop-orders.mjs|23|import|src/data/shops.js|Has no Issue|Located
tests/r41-shop-orders.mjs|19|runtime path|src/mesh/mesh.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r41-shop-orders.mjs|19|runtime path|src/activities/utilities/shopAndTools.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r41-shop-orders.mjs|19|runtime path|src/mesh/quartermaster/procurement.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r41-shop-orders.mjs|19|runtime path|src/mesh/quartermaster/ownership.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r41-shop-orders.mjs|20|runtime path|src/mesh/quartermaster/qmProduction.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r41-shop-orders.mjs|20|runtime path|src/mesh/quartermaster/amuletOrder.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r41-shop-orders.mjs|20|runtime path|src/mesh/quartermaster/meshQuartermaster.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r41-shop-orders.mjs|20|runtime path|src/mesh/quartermaster/qmDelivery.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r41-shop-orders.mjs|21|runtime path|src/mesh/quartermaster/shopOrder.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r41-shop-orders.mjs|21|runtime path|src/mesh/supplyPolicy.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r42-unlock-advice.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r42-unlock-advice.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r42-unlock-advice.mjs|17|import|src/services/unlockPath.js|Has no Issue|Located
tests/r42-unlock-advice.mjs|18|import|src/data/shops.js|Has no Issue|Located
tests/r42-unlock-advice.mjs|14|runtime path|src/mesh/mesh.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r42-unlock-advice.mjs|14|runtime path|src/mesh/quartermaster/procurement.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r42-unlock-advice.mjs|14|runtime path|src/mesh/quartermaster/ownership.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r42-unlock-advice.mjs|14|runtime path|src/mesh/quartermaster/gearDemand.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r42-unlock-advice.mjs|15|runtime path|src/mesh/quartermaster/meshQuartermaster.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r42-unlock-advice.mjs|15|runtime path|src/mesh/quartermaster/qmDelivery.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r42-unlock-advice.mjs|15|runtime path|src/mesh/quartermaster/shopOrder.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r42-unlock-advice.mjs|15|runtime path|src/mesh/quartermaster/unlockAdvice.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r43-zanaris.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r43-zanaris.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r43-zanaris.mjs|22|import|src/quests/lostcity.js|Has no Issue|Target exists, boundary only
tests/r43-zanaris.mjs|23|import|src/data/world.js|Has no Issue|Located
tests/r43-zanaris.mjs|23|import|src/data/combat.js|Has no Issue|Located
tests/r43-zanaris.mjs|23|import|src/quests/registry.js|Has no Issue|Target exists, boundary only
tests/r43-zanaris.mjs|90|import|node:fs|Has no Issue|Node built-in
tests/r43-zanaris.mjs|94|read|scripts/quests/quest_zanaris/scripts/quest_zanaris.rs2|Can lead to errors|Relative to CONTENT_ROOT at lines 88–90
tests/r43-zanaris.mjs|96|read|scripts/ladders+stairs/scripts/ladders.rs2|Can lead to errors|Relative to CONTENT_ROOT at lines 88–90
tests/r43-zanaris.mjs|20|runtime path|src/services/navigation/zanaris.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r43-zanaris.mjs|20|runtime path|src/activities/combat/combatCannon.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r43-zanaris.mjs|20|runtime path|src/activities/combat/fightKit.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r43-zanaris.mjs|21|runtime path|src/activities/skills/runecraft.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r43-zanaris.mjs|21|runtime path|src/services/navigation/navigation.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r43-zanaris.mjs|21|runtime path|src/planner/skillPlanner.js|Can lead to errors|Resolved suffix, depends on supplied root or test helper
tests/r44-log-buttons.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r44-log-buttons.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r44-log-buttons.mjs|23|import|src/core/abiHelpers.js|Has no Issue|Located
tests/r44-log-buttons.mjs|24|import|src/core/scheduler.js|Has no Issue|Located
tests/r44-log-buttons.mjs|25|import|src/ui/logControls.js|Has no Issue|Located
tests/r44-log-buttons.mjs|26|import|src/quests/registry.js|Has no Issue|Target exists, boundary only
tests/r44-log-buttons.mjs|27|import|src/planner/audit.js|Has no Issue|Located
tests/r44-log-buttons.mjs|28|import|src/activities/combat/combatCannon.js|Has no Issue|Located
tests/r44-log-buttons.mjs|29|import|src/core/playerControls.js|Has no Issue|Located
tests/r44-log-buttons.mjs|30|import|src/ui/overlay.js|Has no Issue|Located
tests/r44-open-trades.mjs|3|module|node:assert/strict|Has no Issue|Node built-in
tests/r44-open-trades.mjs|4|module|node:test|Has no Issue|Node built-in
tests/r44-open-trades.mjs|22|import|src/trading/hub.js|Has no Issue|Located
tests/r44-open-trades.mjs|23|import|src/activities/quests/questPartner.js|Has no Issue|Target exists, boundary only
tests/r44-open-trades.mjs|24|import|src/mesh/meshTransfer.js|Has no Issue|Located
tests/r45-dist-current.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r45-dist-current.mjs|3|module|node:fs|Has no Issue|Node built-in
tests/r45-dist-current.mjs|4|module|node:test|Has no Issue|Node built-in
tests/r45-dist-current.mjs|5|module|scripts/source-hash.mjs|Has no Issue|Located
tests/r45-dist-current.mjs|7|path|dist/maxplanner.js|Can lead to errors|Root-relative operation
tests/r45-dist-current.mjs|7|path|dist/maxplanner.min.js|Can lead to errors|Root-relative operation
tests/r46-round-endings.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r46-round-endings.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r46-round-endings.mjs|13|import|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/r46-round-endings.mjs|14|import|src/mesh/quartermaster/qmDelivery.js|Has no Issue|Located
tests/r47-unclear-trades.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r47-unclear-trades.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r47-unclear-trades.mjs|10|import|src/mesh/tradeLedger.js|Has no Issue|Located
tests/r47-unclear-trades.mjs|11|import|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/r48-haul.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r48-haul.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r48-haul.mjs|14|import|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/r48-haul.mjs|15|import|src/mesh/quartermaster/qmDelivery.js|Has no Issue|Located
tests/r48-haul.mjs|16|import|src/core/upkeep.js|Has no Issue|Located
tests/r49-shop-coins.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r49-shop-coins.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r49-shop-coins.mjs|19|import|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/r49-shop-coins.mjs|20|import|src/mesh/quartermaster/qmDelivery.js|Has no Issue|Located
tests/r49-shop-coins.mjs|21|import|src/mesh/quartermaster/shopTrip.js|Has no Issue|Located
tests/r49-shop-coins.mjs|22|import|src/data/shops.js|Has no Issue|Located
tests/r5-navigation.mjs|2|module|node:test|Has no Issue|Node built-in
tests/r5-navigation.mjs|3|module|node:assert/strict|Has no Issue|Node built-in
tests/r5-navigation.mjs|17|import|src/quests/registry.js|Has no Issue|Target exists, boundary only
tests/r5-navigation.mjs|18|import|src/core/abiHelpers.js|Has no Issue|Located
tests/r5-navigation.mjs|19|import|src/quests/helpers.js|Has no Issue|Target exists, boundary only
tests/r5-navigation.mjs|20|import|src/quests/safespot.js|Has no Issue|Target exists, boundary only
tests/r5-navigation.mjs|21|import|src/quests/hauntedmine.js|Has no Issue|Target exists, boundary only
tests/r5-navigation.mjs|22|import|src/planner/audit.js|Has no Issue|Located
tests/r5-navigation.mjs|23|import|src/data/quests.js|Has no Issue|Target exists, boundary only
tests/r5-navigation.mjs|108|import|src/quests/shilo.js|Has no Issue|Target exists, boundary only
tests/r50-qm-senders.mjs|2|module|node:assert/strict|Has no Issue|Node built-in
tests/r50-qm-senders.mjs|3|module|node:test|Has no Issue|Node built-in
tests/r50-qm-senders.mjs|14|import|src/mesh/mesh.js|Has no Issue|Located
tests/r50-qm-senders.mjs|15|import|src/mesh/quartermaster/meshQuartermaster.js|Has no Issue|Located
tests/r6-sites.mjs|2|module|node:test|Has no Issue|Node built-in
tests/r6-sites.mjs|3|module|node:assert/strict|Has no Issue|Node built-in
tests/r6-sites.mjs|8|import|src/mesh/sharedSites.js|Has no Issue|Located
tests/r6-sites.mjs|9|import|src/mesh/mesh.js|Has no Issue|Located
tests/r6-sites.mjs|10|import|src/services/navigation/navigation.js|Has no Issue|Located
tests/r9-live-fixes.mjs|4|module|node:test|Has no Issue|Node built-in
tests/r9-live-fixes.mjs|5|module|node:assert/strict|Has no Issue|Node built-in
tests/r9-live-fixes.mjs|6|module|node:module|Has no Issue|Node built-in
tests/r9-live-fixes.mjs|61|import|src/activities/quests/questPartner.js|Has no Issue|Target exists, boundary only
tests/r9-live-fixes.mjs|62|import|src/mesh/meshTransfer.js|Has no Issue|Located
tests/r9-live-fixes.mjs|63|import|src/data/quests.js|Has no Issue|Target exists, boundary only
tests/r9-live-fixes.mjs|64|import|src/quests/eadgar.js|Has no Issue|Target exists, boundary only
tests/r9-live-fixes.mjs|65|import|src/quests/regicide.js|Has no Issue|Target exists, boundary only
tests/r9-live-fixes.mjs|66|import|src/quests/monkeymadness.js|Has no Issue|Target exists, boundary only
tests/r9-live-fixes.mjs|67|import|src/quests/heroquest.js|Has no Issue|Target exists, boundary only
tests/r9-live-fixes.mjs|68|import|src/quests/hauntedmine.js|Has no Issue|Target exists, boundary only
tests/r9-tunnel.mjs|4|module|node:test|Has no Issue|Node built-in
tests/r9-tunnel.mjs|5|module|node:assert/strict|Has no Issue|Node built-in
tests/r9-tunnel.mjs|24|import|src/services/navigation/mountainTunnel.js|Has no Issue|Located
tests/r9-tunnel.mjs|25|import|src/services/navigation/boatBridge.js|Has no Issue|Located
tests/r9-tunnel.mjs|26|import|src/core/abiHelpers.js|Has no Issue|Located

## Computed imports, process calls and filesystem operations

Path|Line|Expression excerpt|Attribute|Dependency
---|---|---|---|---
scripts/audit-2004.mjs|11|readdirSync(dir)|Can lead to errors|Check runtime path, arguments or working directory
scripts/audit-2004.mjs|13|statSync(full)|Can lead to errors|Check runtime path, arguments or working directory
scripts/audit-2004.mjs|50|readFileSync(fp, "utf8")|Can lead to errors|Check runtime path, arguments or working directory
scripts/audit-2004.mjs|69|readFileSync(join(SRC_DIR, "data/shops.js"), "utf8")|Can lead to errors|Check runtime path, arguments or working directory
scripts/audit-2004.mjs|79|readFileSync(join(SRC_DIR, "data/recipes.js"), "utf8")|Can lead to errors|Check runtime path, arguments or working directory
scripts/audit-2004.mjs|92|readFileSync(join(SRC_DIR, "core/abiHelpers.js"), "utf8")|Can lead to errors|Check runtime path, arguments or working directory
scripts/build-bundle.mjs|143|readFileSync("package.json", "utf8")|Can lead to errors|Check runtime path, arguments or working directory
scripts/build-bundle.mjs|147|readFileSync(`src/${file}`, "utf8")|Can lead to errors|Check runtime path, arguments or working directory
scripts/build-bundle.mjs|171|readFileSync("packages/rs2b0t-api/index.js", "utf8")|Can lead to errors|Check runtime path, arguments or working directory
scripts/build-bundle.mjs|180|readFileSync("src/MaxPlanner.js", "utf8")|Can lead to errors|Check runtime path, arguments or working directory
scripts/build-bundle.mjs|196|readFileSync(file, "utf8")|Can lead to errors|Check runtime path, arguments or working directory
scripts/build-bundle.mjs|210|readFileSync("src/index.ts", "utf8")|Can lead to errors|Check runtime path, arguments or working directory
scripts/build-bundle.mjs|213|mkdirSync("dist", { recursive: true })|Can lead to errors|Check runtime path, arguments or working directory
scripts/build-bundle.mjs|214–222|writeFileSync("dist/maxplanner.js", [ `// MaxPlanner v${version} — single-file bundle built from src/ by scripts/build-bundle.mjs`, `// source ${sourceHash()}`,|Can lead to errors|Check runtime path, arguments or working directory
scripts/build-min.mjs|8|spawnSync(bun, ["build", "src/index.ts", "--outfile", OUT, "--format", "esm", "--minify"], { stdio: "inherit" })|Can lead to errors|Check runtime path, arguments or working directory
scripts/build-min.mjs|13|appendFileSync(OUT, `\n// source ${sourceHash()}\n`)|Can lead to errors|Check runtime path, arguments or working directory
scripts/check-all.mjs|9|existsSync(`${root}/node_modules/@rs2b0t/api`)|Can lead to errors|Check runtime path, arguments or working directory
scripts/check-all.mjs|16|readdirSync(`${root}/tests`)|Can lead to errors|Check runtime path, arguments or working directory
scripts/check-all.mjs|28|spawnSync(cmd, args, { cwd: root, encoding: "utf8", env: { ...process.env, ...env }, maxBuffer: 1 &lt;&lt; 28 })|Can lead to errors|Check runtime path, arguments or working directory
scripts/source-hash.mjs|7|readdirSync("src", { recursive: true, withFileTypes: true })|Can lead to errors|Check runtime path, arguments or working directory
scripts/source-hash.mjs|11|readFileSync(file, "utf8")|Can lead to errors|Check runtime path, arguments or working directory
tests/phase-a.mjs|197|readdirSync(new URL("../src/quests/",import.meta.url))|Can lead to errors|Check runtime path, arguments or working directory
tests/phase-a.mjs|198|readFileSync(new URL("../src/quests/"+f,import.meta.url),"utf8")|Can lead to errors|Check runtime path, arguments or working directory
tests/phase01.mjs|138|import(`${PROJ}/src/MaxPlanner.js`)|Can lead to errors|Check runtime path, arguments or working directory
tests/phase01.mjs|139|import(`${PROJ}/src/settings.js`)|Can lead to errors|Check runtime path, arguments or working directory
tests/phase01.mjs|140|import(`${PROJ}/src/data/world.js`)|Can lead to errors|Check runtime path, arguments or working directory
tests/phase01.mjs|141|import(`${PROJ}/src/data/quests.js`)|Can lead to errors|Check runtime path, arguments or working directory
tests/phase01.mjs|142|import(`${PROJ}/src/data/items.js`)|Can lead to errors|Check runtime path, arguments or working directory
tests/phase01.mjs|613|import(`${PROJ}/src/quests/helpers.js`)|Can lead to errors|Check runtime path, arguments or working directory
tests/phase2-plan.mjs|6|readFileSync(new URL("./phase2-objs.json", import.meta.url))|Can lead to errors|Check runtime path, arguments or working directory
tests/phase2-plan.mjs|24|import(`${PROJ}/src/MaxPlanner.js`)|Can lead to errors|Check runtime path, arguments or working directory
tests/phase2-plan.mjs|25|import(`${PROJ}/src/data/quests.js`)|Can lead to errors|Check runtime path, arguments or working directory
tests/phase2-plan.mjs|26|import(`${PROJ}/src/data/supplies.js`)|Can lead to errors|Check runtime path, arguments or working directory
tests/phase2-plan.mjs|27|import(`${PROJ}/src/data/questOrder.js`)|Can lead to errors|Check runtime path, arguments or working directory
tests/phase2-plan.mjs|28|import(`${PROJ}/src/data/items.js`)|Can lead to errors|Check runtime path, arguments or working directory
tests/phase2-shop.mjs|4|readFileSync(new URL("./phase2-objs.json", import.meta.url))|Can lead to errors|Check runtime path, arguments or working directory
tests/phase2-shop.mjs|18|import(`${PROJ}/src/MaxPlanner.js`)|Can lead to errors|Check runtime path, arguments or working directory
tests/phase2-supply.mjs|5|readFileSync(new URL("./phase2-objs.json", import.meta.url))|Can lead to errors|Check runtime path, arguments or working directory
tests/phase2-supply.mjs|62|import(`${PROJ}/src/MaxPlanner.js`)|Can lead to errors|Check runtime path, arguments or working directory
tests/phase2-supply.mjs|63|import(`${PROJ}/src/data/supplies.js`)|Can lead to errors|Check runtime path, arguments or working directory
tests/phase3_world.mjs|341|import(SRC + "MaxPlanner.js")|Can lead to errors|Check runtime path, arguments or working directory
tests/phase3_world.mjs|342|import(SRC + "data/world.js")|Can lead to errors|Check runtime path, arguments or working directory
tests/phase4-planner.mjs|13|import(`${PROJ}/src/${f}`)|Can lead to errors|Check runtime path, arguments or working directory
tests/phase5-trade.mjs|11|readFileSync(new URL("./phase2-objs.json", import.meta.url))|Can lead to errors|Check runtime path, arguments or working directory
tests/phase5-trade.mjs|22|readFileSync(C + "/pack/obj.pack", "utf8")|Can lead to errors|Check runtime path, arguments or working directory
tests/phase5-trade.mjs|23|readdirSync(C + "/scripts", { recursive: true })|Can lead to errors|Check runtime path, arguments or working directory
tests/phase5-trade.mjs|23|readFileSync(f, "utf8")|Can lead to errors|Check runtime path, arguments or working directory
tests/phase5-trade.mjs|95|import(SRC + "data/world.js")|Can lead to errors|Check runtime path, arguments or working directory
tests/phase5-trade.mjs|95|import(SRC + "MaxPlanner.js")|Can lead to errors|Check runtime path, arguments or working directory
tests/phase5-trade.mjs|127|writeFileSync(process.env.MP_TRACE_DIR+"/"+name.slice(2)+".json",JSON.stringify(P.map(p=>p.bot.qmTraceExport?.())))|Can lead to errors|Check runtime path, arguments or working directory
tests/phase5-trade.mjs|187|import(SRC + "MaxPlanner.js")|Can lead to errors|Check runtime path, arguments or working directory
tests/phase5-trade.mjs|213|import(SRC + "MaxPlanner.js")|Can lead to errors|Check runtime path, arguments or working directory
tests/phase7.mjs|137|import(`${PROJ}/src/MaxPlanner.js`)|Can lead to errors|Check runtime path, arguments or working directory
tests/phase7.mjs|138|import(`${PROJ}/src/settings.js`)|Can lead to errors|Check runtime path, arguments or working directory
tests/phase7.mjs|139|import(`${PROJ}/src/data/world.js`)|Can lead to errors|Check runtime path, arguments or working directory
tests/phase7.mjs|140|import(`${PROJ}/src/data/quests.js`)|Can lead to errors|Check runtime path, arguments or working directory
tests/phase7.mjs|141|import(`${PROJ}/src/data/items.js`)|Can lead to errors|Check runtime path, arguments or working directory
tests/r15-qm-shops.mjs|25|readdirSync(d)|Can lead to errors|Check runtime path, arguments or working directory
tests/r15-qm-shops.mjs|25|statSync(p)|Can lead to errors|Check runtime path, arguments or working directory
tests/r15-qm-shops.mjs|27|readFileSync(C+"/pack/obj.pack","utf8")|Can lead to errors|Check runtime path, arguments or working directory
tests/r15-qm-shops.mjs|28|readFileSync(p,"utf8")|Can lead to errors|Check runtime path, arguments or working directory
tests/r17-amulet-order.mjs|63|readFileSync((process.env.CONTENT_ROOT)+"/scripts/skill_magic/interfaces/magic.if","utf8")|Can lead to errors|Check runtime path, arguments or working directory
tests/r19-supply-policy.mjs|10|import(path)|Can lead to errors|Check runtime path, arguments or working directory
tests/r21-orders.mjs|8|import(p)|Can lead to errors|Check runtime path, arguments or working directory
tests/r22-readiness.mjs|8|import(p)|Can lead to errors|Check runtime path, arguments or working directory
tests/r24-fight-kit.mjs|11|import(p)|Can lead to errors|Check runtime path, arguments or working directory
tests/r29-delivery-joined.mjs|10|import(p)|Can lead to errors|Check runtime path, arguments or working directory
tests/r31-handoffs.mjs|8|import(p)|Can lead to errors|Check runtime path, arguments or working directory
tests/r32-bank-list.mjs|30|existsSync(`${C}/maps`)|Can lead to errors|Check runtime path, arguments or working directory
tests/r32-bank-list.mjs|31|readFileSync(`${C}/pack/loc.pack`,"utf8")|Can lead to errors|Check runtime path, arguments or working directory
tests/r32-bank-list.mjs|32|readFileSync(`${C}/maps/m${t.x>>6}_${t.z>>6}.jm2`,"utf8")|Can lead to errors|Check runtime path, arguments or working directory
tests/r36-shop-list.mjs|17|readFileSync(new URL("./fixtures/shop-options.json", import.meta.url), "utf8")|Can lead to errors|Check runtime path, arguments or working directory
tests/r39-guild-shilo-shops.mjs|64|readdirSync(`${C}/scripts`, { recursive: true })|Can lead to errors|Check runtime path, arguments or working directory
tests/r39-guild-shilo-shops.mjs|69|readFileSync(f, "utf8")|Can lead to errors|Check runtime path, arguments or working directory
tests/r39-guild-shilo-shops.mjs|76|readFileSync(`${C}/pack/${kind}.pack`, "utf8")|Can lead to errors|Check runtime path, arguments or working directory
tests/r39-guild-shilo-shops.mjs|83|readFileSync(`${C}/maps/m${mx}_${mz}.jm2`, "utf8")|Can lead to errors|Check runtime path, arguments or working directory
tests/r40-shop-trip.mjs|159|readdirSync(`${C}/scripts`, { recursive: true })|Can lead to errors|Check runtime path, arguments or working directory
tests/r40-shop-trip.mjs|161|readFileSync(`${C}/scripts/${f}`, "utf8")|Can lead to errors|Check runtime path, arguments or working directory
tests/r40-shop-trip.mjs|168|readFileSync(`${C}/pack/obj.pack`, "utf8")|Can lead to errors|Check runtime path, arguments or working directory
tests/r41-shop-orders.mjs|17|import(path)|Can lead to errors|Check runtime path, arguments or working directory
tests/r42-unlock-advice.mjs|12|import(`../src/${path}`)|Can lead to errors|Check runtime path, arguments or working directory
tests/r43-zanaris.mjs|19|import(`../src/${path}`)|Can lead to errors|Check runtime path, arguments or working directory
tests/r43-zanaris.mjs|90|readFileSync(`${ROOT}/${f}`, "utf8")|Can lead to errors|Check runtime path, arguments or working directory
tests/r45-dist-current.mjs|6|readFileSync("package.json", "utf8")|Can lead to errors|Check runtime path, arguments or working directory
tests/r45-dist-current.mjs|9|readFileSync(file, "utf8")|Can lead to errors|Check runtime path, arguments or working directory
