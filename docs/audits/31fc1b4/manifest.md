# Review boundary

MaxPlanner 10.39.1 · sanitized main at 31fc1b449535657bbb00dc45f3ffe996682e3c6f

Inventory first, then text analysis. 71 directories including root, 400 files including internal and installed files. 144 reviewed (134 program and declaration files plus ten supporting files). 46442 newline-split rows including terminal empty rows. Directory enumeration did not follow links. Internal and dependency contents were not read. The 218 project paths are listed individually, with infrastructure files counted by parent below.

Group|Files|Treatment
---|---|---
Git metadata|43|Repository administration, excluded
review|144|Read in full as text. Mixed modules reviewed only for shared behavior, paths and structure.
generated bundle|2|Generated output, assess producers and checks only
quest boundary|72|Inventory only. Dedicated quest modules, metadata, tools and tests including partner scenarios.
installed dependency|139|External library code, excluded

## Project files

Path|Scope|Rows|Loops|Returns|Parser diagnostics
---|---|---|---|---|---
.gitattributes|review|6|–|–|–
.gitignore|review|22|–|–|–
bun.lock|review|21|–|–|–
CHANGELOG.md|review|35|–|–|–
dist/maxplanner.js|generated bundle|–|–|–|–
dist/maxplanner.min.js|generated bundle|–|–|–|–
docs/phase-c/fight-coverage.json|quest boundary|–|–|–|–
package.json|review|24|–|–|–
packages/rs2b0t-api/index.d.ts|review|1409|0|0|0
packages/rs2b0t-api/index.js|review|216|0|0|0
packages/rs2b0t-api/package.json|review|10|–|–|–
README.md|review|35|–|–|–
scripts/audit-2004.mjs|review|138|8|1|0
scripts/build-bundle.mjs|review|224|6|2|0
scripts/build-min.mjs|review|15|0|0|0
scripts/check-all.mjs|review|41|1|0|0
scripts/check-quest-order.mjs|quest boundary|–|–|–|–
scripts/list-quest-fights.mjs|quest boundary|–|–|–|–
scripts/source-hash.mjs|review|14|1|1|0
src/activities/combat/combatCannon.js|review|1485|17|195|0
src/activities/combat/dropHunt.js|review|306|4|39|0
src/activities/combat/fightKit.js|review|133|1|24|0
src/activities/combat/pvmCamps.js|review|940|1|130|0
src/activities/quests/nativeQuests.js|quest boundary|–|–|–|–
src/activities/quests/questPartner.js|quest boundary|–|–|–|–
src/activities/quests/questSupplies.js|quest boundary|–|–|–|–
src/activities/quests/questTraining.js|quest boundary|–|–|–|–
src/activities/skills/agility.js|review|904|15|97|0
src/activities/skills/bankstanding.js|review|583|12|46|0
src/activities/skills/gatheringEconomy.js|review|757|6|70|0
src/activities/skills/herblorePipeline.js|review|715|7|72|0
src/activities/skills/jewelryMagic.js|review|594|7|54|0
src/activities/skills/runecraft.js|review|613|5|57|0
src/activities/skills/smithing.js|review|537|11|37|0
src/activities/skills/thievingFiremaking.js|review|630|7|74|0
src/activities/utilities/lootAndSkilling.js|review|1007|7|104|0
src/activities/utilities/shopAndTools.js|review|1166|9|134|0
src/core/abiHelpers.js|review|864|22|133|0
src/core/activityRegistry.js|review|476|1|45|0
src/core/chatParsers.js|review|295|2|29|0
src/core/persistence.js|review|208|5|31|0
src/core/playerControls.js|review|427|4|44|0
src/core/runtime.js|review|711|15|88|0
src/core/scheduler.js|review|348|0|56|0
src/core/upkeep.js|review|482|12|60|0
src/data/combat.js|review|192|0|1|0
src/data/items.js|review|1069|4|3|0
src/data/questOrder.js|quest boundary|–|–|–|–
src/data/quests.js|quest boundary|–|–|–|–
src/data/recipes.js|review|397|0|2|0
src/data/shops.js|review|617|2|3|0
src/data/supplies.js|review|81|0|0|0
src/data/world.js|review|1196|0|0|0
src/delegates/builtins.js|review|756|10|80|0
src/delegates/pvm.js|review|100|0|13|0
src/delegates/skilling.js|review|62|0|10|0
src/index.ts|review|39|0|0|0
src/MaxPlanner.js|review|497|0|8|0
src/mesh/mesh.js|review|1732|34|213|0
src/mesh/meshTransfer.js|review|1300|17|111|0
src/mesh/quartermaster/amuletOrder.js|review|128|1|14|0
src/mesh/quartermaster/election.js|review|81|1|8|0
src/mesh/quartermaster/gearDemand.js|review|146|3|12|0
src/mesh/quartermaster/meshQuartermaster.js|review|2736|29|202|0
src/mesh/quartermaster/ownership.js|review|183|16|23|0
src/mesh/quartermaster/procurement.js|review|156|1|25|0
src/mesh/quartermaster/qmConstants.js|review|52|0|5|0
src/mesh/quartermaster/qmDelivery.js|review|600|13|82|0
src/mesh/quartermaster/qmOrders.js|review|106|2|10|0
src/mesh/quartermaster/qmProduction.js|review|662|34|76|0
src/mesh/quartermaster/qmTrace.js|review|95|1|5|0
src/mesh/quartermaster/shopOrder.js|review|210|4|25|0
src/mesh/quartermaster/shopTrip.js|review|147|9|11|0
src/mesh/quartermaster/stock.js|review|123|4|11|0
src/mesh/quartermaster/unlockAdvice.js|review|106|3|11|0
src/mesh/sharedSites.js|review|75|0|9|0
src/mesh/supplyPolicy.js|review|151|1|17|0
src/mesh/tradeLedger.js|review|293|4|34|0
src/planner/accountPlan.js|review|535|20|29|0
src/planner/audit.js|review|387|8|15|0
src/planner/engine.js|review|306|20|11|0
src/planner/skillPlanner.js|review|1762|27|214|0
src/planner/skills/milestones.js|review|242|3|38|0
src/planner/skills/preferences.js|review|92|1|17|0
src/planner/skills/taskManager.js|review|218|0|21|0
src/planner/snapshot.js|review|234|5|26|0
src/quests/barcrawl.js|quest boundary|–|–|–|–
src/quests/chompybird.js|quest boundary|–|–|–|–
src/quests/clocktower.js|quest boundary|–|–|–|–
src/quests/deathplateau.js|quest boundary|–|–|–|–
src/quests/demonslayer.js|quest boundary|–|–|–|–
src/quests/digsite.js|quest boundary|–|–|–|–
src/quests/dragonslayer.js|quest boundary|–|–|–|–
src/quests/druidicritual.js|quest boundary|–|–|–|–
src/quests/dwarfcannon.js|quest boundary|–|–|–|–
src/quests/eadgar.js|quest boundary|–|–|–|–
src/quests/elementalworkshop.js|quest boundary|–|–|–|–
src/quests/f2pHighQp.js|quest boundary|–|–|–|–
src/quests/f2pPuzzles.js|quest boundary|–|–|–|–
src/quests/f2pQuick.js|quest boundary|–|–|–|–
src/quests/familycrest.js|quest boundary|–|–|–|–
src/quests/fishingcontest.js|quest boundary|–|–|–|–
src/quests/fremennik.js|quest boundary|–|–|–|–
src/quests/grandtree.js|quest boundary|–|–|–|–
src/quests/hauntedmine.js|quest boundary|–|–|–|–
src/quests/helpers.js|quest boundary|–|–|–|–
src/quests/heroquest.js|quest boundary|–|–|–|–
src/quests/holygrail.js|quest boundary|–|–|–|–
src/quests/horror.js|quest boundary|–|–|–|–
src/quests/ikov.js|quest boundary|–|–|–|–
src/quests/legends.js|quest boundary|–|–|–|–
src/quests/legendsCaves.js|quest boundary|–|–|–|–
src/quests/legendsCommon.js|quest boundary|–|–|–|–
src/quests/legendsJungle.js|quest boundary|–|–|–|–
src/quests/lostcity.js|quest boundary|–|–|–|–
src/quests/monkeymadness.js|quest boundary|–|–|–|–
src/quests/mortton.js|quest boundary|–|–|–|–
src/quests/myreque.js|quest boundary|–|–|–|–
src/quests/naturespirit.js|quest boundary|–|–|–|–
src/quests/observatory.js|quest boundary|–|–|–|–
src/quests/p2pArdougne.js|quest boundary|–|–|–|–
src/quests/p2pHeroesPrereq.js|quest boundary|–|–|–|–
src/quests/p2pQuick.js|quest boundary|–|–|–|–
src/quests/priestperil.js|quest boundary|–|–|–|–
src/quests/regicide.js|quest boundary|–|–|–|–
src/quests/registry.js|quest boundary|–|–|–|–
src/quests/runemysteries.js|quest boundary|–|–|–|–
src/quests/safespot.js|quest boundary|–|–|–|–
src/quests/safespotData.js|quest boundary|–|–|–|–
src/quests/scorpcatcher.js|quest boundary|–|–|–|–
src/quests/sheepherder.js|quest boundary|–|–|–|–
src/quests/shieldofarrav.js|quest boundary|–|–|–|–
src/quests/shilo.js|quest boundary|–|–|–|–
src/quests/tbwt.js|quest boundary|–|–|–|–
src/quests/throne.js|quest boundary|–|–|–|–
src/quests/touristtrap.js|quest boundary|–|–|–|–
src/quests/tribaltotem.js|quest boundary|–|–|–|–
src/quests/trollromance.js|quest boundary|–|–|–|–
src/quests/trollstronghold.js|quest boundary|–|–|–|–
src/quests/undergroundpass.js|quest boundary|–|–|–|–
src/quests/watchtower.js|quest boundary|–|–|–|–
src/quests/waterfall.js|quest boundary|–|–|–|–
src/quests/witchshouse.js|quest boundary|–|–|–|–
src/services/navigation/boatBridge.js|review|1150|10|139|0
src/services/navigation/mountainTunnel.js|review|67|1|10|0
src/services/navigation/navigation.js|review|1201|23|186|0
src/services/navigation/zanaris.js|review|44|0|7|0
src/services/shopEntry.js|review|50|0|5|0
src/services/shopUnlocks.js|review|58|2|3|0
src/services/unlockPath.js|review|67|3|7|0
src/settings.js|review|240|0|0|0
src/trading/hub.js|review|1393|21|133|0
src/types.ts|review|300|0|0|0
src/ui/logControls.js|review|88|2|6|0
src/ui/overlay.js|review|125|0|6|0
tests/fixtures/shop-options.json|review|127|–|–|–
tests/mm-village.json|quest boundary|–|–|–|–
tests/phase-a.mjs|review|203|13|5|0
tests/phase01.mjs|review|837|51|189|0
tests/phase2-objs.json|review|1|–|–|–
tests/phase2-plan.mjs|review|119|7|21|0
tests/phase2-shop.mjs|review|39|4|6|0
tests/phase2-supply.mjs|review|101|8|33|0
tests/phase3.mjs|review|310|16|70|0
tests/phase3_world.mjs|review|362|12|88|0
tests/phase4-planner.mjs|review|77|8|42|0
tests/phase5-trade.mjs|review|365|44|100|0
tests/phase7.mjs|review|242|11|51|0
tests/r10-qm-stock.mjs|review|83|1|0|0
tests/r11-review-a1.mjs|review|139|4|3|0
tests/r12-recheck-a1.mjs|review|127|6|5|0
tests/r13-recheck2-a1.mjs|review|97|1|2|0
tests/r14-fleet-logs.mjs|review|75|9|2|0
tests/r15-qm-shops.mjs|review|103|8|6|0
tests/r16-drop-hunt.mjs|review|99|5|3|0
tests/r17-amulet-order.mjs|review|66|3|8|0
tests/r18-mountain.mjs|review|30|1|1|0
tests/r19-supply-policy.mjs|review|163|5|6|0
tests/r20-trade-ledger.mjs|review|76|1|4|0
tests/r21-orders.mjs|review|61|0|2|0
tests/r22-readiness.mjs|review|78|4|3|0
tests/r23-storage-read.mjs|review|156|18|10|0
tests/r24-fight-kit.mjs|review|83|9|9|0
tests/r25-gnome-pipe.mjs|review|99|14|12|0
tests/r26-quest-fights.mjs|quest boundary|–|–|–|–
tests/r27-quest-shortage.mjs|quest boundary|–|–|–|–
tests/r28-wilderness.mjs|review|26|2|2|0
tests/r29-delivery-joined.mjs|review|38|0|3|0
tests/r30-monkey-madness.mjs|quest boundary|–|–|–|–
tests/r31-handoffs.mjs|review|158|12|9|0
tests/r32-bank-list.mjs|review|37|8|1|0
tests/r33-account-plan.mjs|review|216|7|2|0
tests/r34-shadow-plan-stock.mjs|review|44|0|1|0
tests/r35-qm-shop-memory.mjs|review|110|1|3|0
tests/r36-shop-list.mjs|review|80|6|0|0
tests/r37-shop-entry.mjs|review|99|5|1|0
tests/r38-shop-unlocks.mjs|review|97|2|1|0
tests/r39-guild-shilo-shops.mjs|review|90|5|1|0
tests/r4-settlement.mjs|review|110|1|1|0
tests/r40-shop-trip.mjs|review|185|15|4|0
tests/r41-shop-orders.mjs|review|171|5|5|0
tests/r42-unlock-advice.mjs|review|100|1|1|0
tests/r43-zanaris.mjs|review|99|5|9|0
tests/r44-log-buttons.mjs|review|434|21|25|0
tests/r44-open-trades.mjs|review|113|5|6|0
tests/r45-dist-current.mjs|review|13|1|0|0
tests/r46-round-endings.mjs|review|91|6|8|0
tests/r47-unclear-trades.mjs|review|54|1|6|0
tests/r48-haul.mjs|review|58|2|5|0
tests/r49-shop-coins.mjs|review|82|4|7|0
tests/r5-navigation.mjs|review|123|7|18|0
tests/r50-qm-senders.mjs|review|87|7|4|0
tests/r6-sites.mjs|review|90|11|3|0
tests/r7-partner.mjs|quest boundary|–|–|–|–
tests/r8-quest-safety.mjs|quest boundary|–|–|–|–
tests/r9-live-fixes.mjs|review|202|11|9|0
tests/r9-tunnel.mjs|review|59|3|5|0
tsconfig.json|review|20|–|–|–

## Directories

Directory|Immediate files|Category
---|---|---
.|7|review
.git|7|Git metadata
.git/hooks|14|Git metadata
.git/info|2|Git metadata
.git/logs|1|Git metadata
.git/logs/refs|0|Git metadata
.git/logs/refs/heads|1|Git metadata
.git/logs/refs/heads/baseline|1|Git metadata
.git/logs/refs/heads/claude|1|Git metadata
.git/logs/refs/heads/feat|2|Git metadata
.git/logs/refs/heads/fix|1|Git metadata
.git/logs/refs/remotes|0|Git metadata
.git/logs/refs/remotes/origin|1|Git metadata
.git/objects|0|Git metadata
.git/objects/info|1|Git metadata
.git/objects/pack|4|Git metadata
.git/refs|0|Git metadata
.git/refs/heads|1|Git metadata
.git/refs/heads/baseline|1|Git metadata
.git/refs/heads/claude|1|Git metadata
.git/refs/heads/feat|2|Git metadata
.git/refs/heads/fix|1|Git metadata
.git/refs/remotes|0|Git metadata
.git/refs/remotes/origin|1|Git metadata
.git/refs/tags|0|Git metadata
dist|2|generated bundle
docs|0|review
docs/phase-c|1|review
node_modules|0|installed dependency
node_modules/.bin|4|installed dependency
node_modules/@rs2b0t|0|installed dependency
node_modules/@rs2b0t/api|3|installed dependency
node_modules/typescript|5|installed dependency
node_modules/typescript/bin|2|installed dependency
node_modules/typescript/lib|112|installed dependency
node_modules/typescript/lib/cs|1|installed dependency
node_modules/typescript/lib/de|1|installed dependency
node_modules/typescript/lib/es|1|installed dependency
node_modules/typescript/lib/fr|1|installed dependency
node_modules/typescript/lib/it|1|installed dependency
node_modules/typescript/lib/ja|1|installed dependency
node_modules/typescript/lib/ko|1|installed dependency
node_modules/typescript/lib/pl|1|installed dependency
node_modules/typescript/lib/pt-br|1|installed dependency
node_modules/typescript/lib/ru|1|installed dependency
node_modules/typescript/lib/tr|1|installed dependency
node_modules/typescript/lib/zh-cn|1|installed dependency
node_modules/typescript/lib/zh-tw|1|installed dependency
packages|0|review
packages/rs2b0t-api|3|review
scripts|7|review
src|4|review
src/activities|0|review
src/activities/combat|4|review
src/activities/quests|4|quest boundary
src/activities/skills|8|review
src/activities/utilities|2|review
src/core|8|review
src/data|8|review
src/delegates|3|review
src/mesh|5|review
src/mesh/quartermaster|15|review
src/planner|5|review
src/planner/skills|3|review
src/quests|57|quest boundary
src/services|3|review
src/services/navigation|4|review
src/trading|1|review
src/ui|2|review
tests|61|review
tests/fixtures|1|review
