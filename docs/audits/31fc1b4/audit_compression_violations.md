# Readability and compression

MaxPlanner 10.39.1 · sanitized main at 31fc1b449535657bbb00dc45f3ffe996682e3c6f

Low severity for dense executable statements. Informational for layout and catalog data. These are review candidates. Width alone is not obfuscation. No substantiated intentional concealment or proven dead wrapper. Generated output excluded. Avoid shrinking the source merely to reduce line count.

First review tests/phase01.mjs:90 and tests/phase7.mjs:90. Their compact virtual waits hide the order of predicate, deadline and clock advance. Keep these in that order. In src/mesh/quartermaster/meshQuartermaster.js:871, extract the optional outcome text before rendering the final log. Preserve spacing and omission when no outcome exists. In src/core/chatParsers.js:176–182 keep capture numbering before changing pattern layout. See L1 before formatting imports or mixins.

## 719 non-comment program lines over 200 characters

File|Line|Width|Type|Recommendation
---|---|---|---|---
scripts/check-all.mjs|24|203|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/activities/combat/combatCannon.js|3|274|Long import|Keep named import syntax compatible with ORDER transform
src/activities/combat/combatCannon.js|1444|241|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/activities/combat/dropHunt.js|3|246|Long import|Keep named import syntax compatible with ORDER transform
src/activities/combat/dropHunt.js|35|212|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/activities/combat/dropHunt.js|43|217|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/activities/combat/dropHunt.js|88|218|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/activities/combat/pvmCamps.js|3|216|Long import|Keep named import syntax compatible with ORDER transform
src/activities/combat/pvmCamps.js|361|285|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/activities/skills/agility.js|3|321|Long import|Keep named import syntax compatible with ORDER transform
src/activities/skills/bankstanding.js|3|212|Long import|Keep named import syntax compatible with ORDER transform
src/activities/skills/gatheringEconomy.js|206|223|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/activities/skills/herblorePipeline.js|3|282|Long import|Keep named import syntax compatible with ORDER transform
src/activities/skills/jewelryMagic.js|3|239|Long import|Keep named import syntax compatible with ORDER transform
src/activities/skills/jewelryMagic.js|67|201|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/activities/skills/runecraft.js|3|325|Long import|Keep named import syntax compatible with ORDER transform
src/activities/skills/thievingFiremaking.js|3|213|Long import|Keep named import syntax compatible with ORDER transform
src/activities/utilities/lootAndSkilling.js|3|225|Long import|Keep named import syntax compatible with ORDER transform
src/activities/utilities/shopAndTools.js|3|383|Long import|Keep named import syntax compatible with ORDER transform
src/activities/utilities/shopAndTools.js|5|218|Long import|Keep named import syntax compatible with ORDER transform
src/core/abiHelpers.js|2|216|Long import|Keep named import syntax compatible with ORDER transform
src/core/chatParsers.js|150|234|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/core/chatParsers.js|224|216|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/core/runtime.js|258|254|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/core/runtime.js|285|321|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/core/upkeep.js|4|202|Long import|Keep named import syntax compatible with ORDER transform
src/data/combat.js|8|201|Catalog or literal|Group by record, preserve IDs and order
src/data/combat.js|11|294|Catalog or literal|Group by record, preserve IDs and order
src/data/combat.js|13|237|Catalog or literal|Group by record, preserve IDs and order
src/data/combat.js|14|237|Catalog or literal|Group by record, preserve IDs and order
src/data/combat.js|15|450|Catalog or literal|Group by record, preserve IDs and order
src/data/combat.js|187|1937|Catalog or literal|Group by record, preserve IDs and order
src/data/combat.js|191|348|Catalog or literal|Group by record, preserve IDs and order
src/data/items.js|12|1318|Catalog or literal|Group by record, preserve IDs and order
src/data/items.js|1059|495|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|253|207|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|254|209|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|255|204|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|256|221|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|259|201|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|293|277|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|294|247|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|295|263|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|298|227|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|299|219|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|300|236|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|303|217|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|304|210|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|305|227|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|308|226|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|309|219|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|310|236|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|313|229|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|314|238|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|315|222|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|318|218|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|319|226|Catalog or literal|Group by record, preserve IDs and order
src/data/recipes.js|320|209|Catalog or literal|Group by record, preserve IDs and order
src/data/world.js|117|227|Catalog or literal|Group by record, preserve IDs and order
src/data/world.js|549|218|Catalog or literal|Group by record, preserve IDs and order
src/data/world.js|800|249|Catalog or literal|Group by record, preserve IDs and order
src/data/world.js|1130|218|Catalog or literal|Group by record, preserve IDs and order
src/mesh/mesh.js|3|235|Long import|Keep named import syntax compatible with ORDER transform
src/mesh/mesh.js|1727|269|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/meshTransfer.js|4|266|Long import|Keep named import syntax compatible with ORDER transform
src/mesh/meshTransfer.js|331|223|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/meshTransfer.js|380|218|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/meshTransfer.js|406|209|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/meshTransfer.js|914|237|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/meshTransfer.js|945|291|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/meshTransfer.js|956|271|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/meshTransfer.js|977|208|Several statements|Separate effects in original order
src/mesh/meshTransfer.js|1024|211|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/meshTransfer.js|1056|254|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/meshTransfer.js|1067|250|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/amuletOrder.js|33|216|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/amuletOrder.js|101|219|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/meshQuartermaster.js|4|352|Long import|Keep named import syntax compatible with ORDER transform
src/mesh/quartermaster/meshQuartermaster.js|871|426|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/meshQuartermaster.js|1078|220|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/meshQuartermaster.js|1132|203|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/meshQuartermaster.js|1231|230|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/meshQuartermaster.js|1856|227|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/meshQuartermaster.js|1898|210|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/meshQuartermaster.js|1920|204|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/meshQuartermaster.js|2487|240|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/meshQuartermaster.js|2489|232|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/meshQuartermaster.js|2578|206|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/meshQuartermaster.js|2692|225|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/meshQuartermaster.js|2694|201|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/procurement.js|90|251|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/qmDelivery.js|3|303|Long import|Keep named import syntax compatible with ORDER transform
src/mesh/quartermaster/qmDelivery.js|298|213|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/qmOrders.js|48|236|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/qmProduction.js|178|211|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/qmProduction.js|402|209|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/qmProduction.js|411|201|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/quartermaster/unlockAdvice.js|86|207|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/tradeLedger.js|140|207|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/tradeLedger.js|227|211|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/mesh/tradeLedger.js|234|202|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/planner/audit.js|144|245|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/planner/engine.js|233|260|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/planner/skillPlanner.js|9|238|Long import|Keep named import syntax compatible with ORDER transform
src/planner/skillPlanner.js|1204|443|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/planner/skillPlanner.js|1376|225|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/planner/skillPlanner.js|1559|201|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/services/navigation/boatBridge.js|3|434|Long import|Keep named import syntax compatible with ORDER transform
src/services/navigation/navigation.js|4|524|Long import|Keep named import syntax compatible with ORDER transform
src/services/navigation/navigation.js|8|244|Long import|Keep named import syntax compatible with ORDER transform
src/services/navigation/navigation.js|689|224|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/services/navigation/navigation.js|1054|207|Wide expression|Wrap at operators or arguments, preserve short circuiting
src/trading/hub.js|3|279|Long import|Keep named import syntax compatible with ORDER transform
src/trading/hub.js|1274|232|Several statements|Separate effects in original order
tests/phase01.mjs|17|208|Several statements|Separate effects in original order
tests/phase01.mjs|31|206|Several statements|Separate effects in original order
tests/phase01.mjs|36|394|Several statements|Separate effects in original order
tests/phase01.mjs|40|207|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase01.mjs|66|248|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase01.mjs|71|269|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase01.mjs|72|277|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase01.mjs|73|320|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase01.mjs|74|276|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase01.mjs|75|320|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase01.mjs|86|236|Several statements|Separate effects in original order
tests/phase01.mjs|104|353|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase01.mjs|106|311|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase01.mjs|107|286|Several statements|Separate effects in original order
tests/phase01.mjs|113|285|Several statements|Separate effects in original order
tests/phase01.mjs|119|260|Several statements|Separate effects in original order
tests/phase01.mjs|120|310|Several statements|Separate effects in original order
tests/phase01.mjs|123|327|Several statements|Separate effects in original order
tests/phase01.mjs|132|240|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase01.mjs|133|221|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase01.mjs|146|215|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase01.mjs|411|266|Several statements|Separate effects in original order
tests/phase01.mjs|528|267|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase01.mjs|686|305|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase01.mjs|706|222|Several statements|Separate effects in original order
tests/phase01.mjs|709|238|Several statements|Separate effects in original order
tests/phase01.mjs|711|219|Several statements|Separate effects in original order
tests/phase01.mjs|803|202|Several statements|Separate effects in original order
tests/phase01.mjs|814|276|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase2-plan.mjs|11|233|Several statements|Separate effects in original order
tests/phase2-plan.mjs|15|220|Several statements|Separate effects in original order
tests/phase2-plan.mjs|22|238|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase2-plan.mjs|33|378|Several statements|Separate effects in original order
tests/phase2-plan.mjs|58|202|Several statements|Separate effects in original order
tests/phase2-plan.mjs|59|251|Several statements|Separate effects in original order
tests/phase2-plan.mjs|62|237|Several statements|Separate effects in original order
tests/phase2-plan.mjs|71|419|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase2-plan.mjs|90|209|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase2-plan.mjs|98|351|Several statements|Separate effects in original order
tests/phase2-plan.mjs|100|247|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase2-plan.mjs|101|318|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase2-plan.mjs|108|233|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase2-plan.mjs|109|258|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase2-plan.mjs|115|259|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase2-shop.mjs|9|219|Several statements|Separate effects in original order
tests/phase2-shop.mjs|12|244|Several statements|Separate effects in original order
tests/phase2-shop.mjs|15|235|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase2-shop.mjs|16|352|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase2-shop.mjs|17|385|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase2-shop.mjs|23|443|Several statements|Separate effects in original order
tests/phase2-shop.mjs|25|331|Several statements|Separate effects in original order
tests/phase2-shop.mjs|28|297|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase2-supply.mjs|13|292|Several statements|Separate effects in original order
tests/phase2-supply.mjs|16|216|Several statements|Separate effects in original order
tests/phase2-supply.mjs|22|287|Several statements|Separate effects in original order
tests/phase2-supply.mjs|28|331|Several statements|Separate effects in original order
tests/phase2-supply.mjs|34|262|Several statements|Separate effects in original order
tests/phase2-supply.mjs|35|289|Several statements|Separate effects in original order
tests/phase2-supply.mjs|43|379|Several statements|Separate effects in original order
tests/phase2-supply.mjs|44|805|Several statements|Separate effects in original order
tests/phase2-supply.mjs|45|472|Several statements|Separate effects in original order
tests/phase2-supply.mjs|47|538|Several statements|Separate effects in original order
tests/phase2-supply.mjs|48|610|Several statements|Separate effects in original order
tests/phase2-supply.mjs|49|580|Several statements|Separate effects in original order
tests/phase2-supply.mjs|50|238|Several statements|Separate effects in original order
tests/phase2-supply.mjs|52|210|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase2-supply.mjs|53|249|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase2-supply.mjs|55|695|Several statements|Separate effects in original order
tests/phase2-supply.mjs|57|1014|Several statements|Separate effects in original order
tests/phase2-supply.mjs|59|240|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase2-supply.mjs|67|576|Several statements|Separate effects in original order
tests/phase2-supply.mjs|69|232|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase2-supply.mjs|71|543|Several statements|Separate effects in original order
tests/phase2-supply.mjs|75|328|Several statements|Separate effects in original order
tests/phase2-supply.mjs|78|250|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase2-supply.mjs|91|235|Several statements|Separate effects in original order
tests/phase3.mjs|39|219|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase3.mjs|179|268|Several statements|Separate effects in original order
tests/phase3.mjs|182|212|Several statements|Separate effects in original order
tests/phase3.mjs|189|205|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase3.mjs|190|220|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase3.mjs|244|248|Several statements|Separate effects in original order
tests/phase3.mjs|266|202|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase3_world.mjs|16|678|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase3_world.mjs|35|358|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase3_world.mjs|140|201|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase3_world.mjs|171|208|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase3_world.mjs|205|287|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase3_world.mjs|226|209|Several statements|Separate effects in original order
tests/phase3_world.mjs|256|208|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase3_world.mjs|259|450|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase3_world.mjs|260|308|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase3_world.mjs|264|203|Several statements|Separate effects in original order
tests/phase3_world.mjs|271|276|Several statements|Separate effects in original order
tests/phase3_world.mjs|272|519|Several statements|Separate effects in original order
tests/phase3_world.mjs|273|349|Several statements|Separate effects in original order
tests/phase3_world.mjs|275|210|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase3_world.mjs|276|210|Several statements|Separate effects in original order
tests/phase3_world.mjs|285|582|Several statements|Separate effects in original order
tests/phase3_world.mjs|289|243|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase3_world.mjs|297|253|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase3_world.mjs|298|249|Several statements|Separate effects in original order
tests/phase3_world.mjs|306|245|Several statements|Separate effects in original order
tests/phase3_world.mjs|307|328|Several statements|Separate effects in original order
tests/phase3_world.mjs|308|264|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase3_world.mjs|310|332|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase3_world.mjs|311|217|Several statements|Separate effects in original order
tests/phase3_world.mjs|313|309|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase3_world.mjs|315|414|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase3_world.mjs|319|271|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase3_world.mjs|320|533|Several statements|Separate effects in original order
tests/phase3_world.mjs|324|296|Several statements|Separate effects in original order
tests/phase3_world.mjs|346|667|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase4-planner.mjs|6|212|Several statements|Separate effects in original order
tests/phase4-planner.mjs|7|227|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase4-planner.mjs|8|360|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase4-planner.mjs|9|218|Several statements|Separate effects in original order
tests/phase4-planner.mjs|10|264|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase4-planner.mjs|11|279|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase4-planner.mjs|15|390|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase4-planner.mjs|22|271|Several statements|Separate effects in original order
tests/phase4-planner.mjs|24|281|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase4-planner.mjs|25|270|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase4-planner.mjs|26|318|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase4-planner.mjs|27|577|Several statements|Separate effects in original order
tests/phase4-planner.mjs|33|359|Several statements|Separate effects in original order
tests/phase4-planner.mjs|36|722|Several statements|Separate effects in original order
tests/phase4-planner.mjs|38|242|Several statements|Separate effects in original order
tests/phase4-planner.mjs|39|292|Several statements|Separate effects in original order
tests/phase4-planner.mjs|40|329|Several statements|Separate effects in original order
tests/phase4-planner.mjs|41|293|Several statements|Separate effects in original order
tests/phase4-planner.mjs|42|394|Several statements|Separate effects in original order
tests/phase4-planner.mjs|43|347|Several statements|Separate effects in original order
tests/phase4-planner.mjs|44|208|Several statements|Separate effects in original order
tests/phase4-planner.mjs|45|956|Several statements|Separate effects in original order
tests/phase4-planner.mjs|46|206|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase4-planner.mjs|48|202|Several statements|Separate effects in original order
tests/phase4-planner.mjs|49|283|Several statements|Separate effects in original order
tests/phase4-planner.mjs|50|227|Several statements|Separate effects in original order
tests/phase4-planner.mjs|51|325|Several statements|Separate effects in original order
tests/phase4-planner.mjs|52|682|Several statements|Separate effects in original order
tests/phase4-planner.mjs|53|285|Several statements|Separate effects in original order
tests/phase4-planner.mjs|54|223|Several statements|Separate effects in original order
tests/phase4-planner.mjs|55|486|Several statements|Separate effects in original order
tests/phase4-planner.mjs|56|736|Several statements|Separate effects in original order
tests/phase4-planner.mjs|57|876|Several statements|Separate effects in original order
tests/phase4-planner.mjs|58|497|Several statements|Separate effects in original order
tests/phase4-planner.mjs|61|465|Several statements|Separate effects in original order
tests/phase4-planner.mjs|62|449|Several statements|Separate effects in original order
tests/phase4-planner.mjs|63|534|Several statements|Separate effects in original order
tests/phase4-planner.mjs|66|563|Several statements|Separate effects in original order
tests/phase4-planner.mjs|68|273|Several statements|Separate effects in original order
tests/phase4-planner.mjs|71|391|Several statements|Separate effects in original order
tests/phase4-planner.mjs|72|499|Several statements|Separate effects in original order
tests/phase4-planner.mjs|73|448|Several statements|Separate effects in original order
tests/phase4-planner.mjs|74|410|Several statements|Separate effects in original order
tests/phase5-trade.mjs|23|397|Several statements|Separate effects in original order
tests/phase5-trade.mjs|37|223|Several statements|Separate effects in original order
tests/phase5-trade.mjs|45|300|Several statements|Separate effects in original order
tests/phase5-trade.mjs|46|235|Several statements|Separate effects in original order
tests/phase5-trade.mjs|50|271|Several statements|Separate effects in original order
tests/phase5-trade.mjs|56|246|Several statements|Separate effects in original order
tests/phase5-trade.mjs|60|280|Several statements|Separate effects in original order
tests/phase5-trade.mjs|61|267|Several statements|Separate effects in original order
tests/phase5-trade.mjs|62|355|Several statements|Separate effects in original order
tests/phase5-trade.mjs|65|297|Several statements|Separate effects in original order
tests/phase5-trade.mjs|66|204|Several statements|Separate effects in original order
tests/phase5-trade.mjs|67|444|Several statements|Separate effects in original order
tests/phase5-trade.mjs|71|288|Several statements|Separate effects in original order
tests/phase5-trade.mjs|74|296|Several statements|Separate effects in original order
tests/phase5-trade.mjs|75|274|Several statements|Separate effects in original order
tests/phase5-trade.mjs|76|302|Several statements|Separate effects in original order
tests/phase5-trade.mjs|77|227|Several statements|Separate effects in original order
tests/phase5-trade.mjs|79|414|Several statements|Separate effects in original order
tests/phase5-trade.mjs|86|218|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase5-trade.mjs|87|285|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase5-trade.mjs|88|245|Several statements|Separate effects in original order
tests/phase5-trade.mjs|89|361|Several statements|Separate effects in original order
tests/phase5-trade.mjs|91|243|Several statements|Separate effects in original order
tests/phase5-trade.mjs|93|458|Several statements|Separate effects in original order
tests/phase5-trade.mjs|95|265|Several statements|Separate effects in original order
tests/phase5-trade.mjs|96|421|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase5-trade.mjs|101|254|Several statements|Separate effects in original order
tests/phase5-trade.mjs|102|657|Several statements|Separate effects in original order
tests/phase5-trade.mjs|103|313|Several statements|Separate effects in original order
tests/phase5-trade.mjs|104|339|Several statements|Separate effects in original order
tests/phase5-trade.mjs|105|623|Several statements|Separate effects in original order
tests/phase5-trade.mjs|107|1056|Several statements|Separate effects in original order
tests/phase5-trade.mjs|108|239|Several statements|Separate effects in original order
tests/phase5-trade.mjs|110|302|Several statements|Separate effects in original order
tests/phase5-trade.mjs|112|946|Several statements|Separate effects in original order
tests/phase5-trade.mjs|114|224|Several statements|Separate effects in original order
tests/phase5-trade.mjs|115|357|Several statements|Separate effects in original order
tests/phase5-trade.mjs|117|255|Several statements|Separate effects in original order
tests/phase5-trade.mjs|118|207|Several statements|Separate effects in original order
tests/phase5-trade.mjs|119|249|Several statements|Separate effects in original order
tests/phase5-trade.mjs|131|246|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase5-trade.mjs|135|222|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase5-trade.mjs|137|220|Several statements|Separate effects in original order
tests/phase5-trade.mjs|138|325|Several statements|Separate effects in original order
tests/phase5-trade.mjs|139|331|Several statements|Separate effects in original order
tests/phase5-trade.mjs|142|235|Several statements|Separate effects in original order
tests/phase5-trade.mjs|143|290|Several statements|Separate effects in original order
tests/phase5-trade.mjs|144|374|Several statements|Separate effects in original order
tests/phase5-trade.mjs|145|296|Several statements|Separate effects in original order
tests/phase5-trade.mjs|146|331|Several statements|Separate effects in original order
tests/phase5-trade.mjs|147|349|Several statements|Separate effects in original order
tests/phase5-trade.mjs|149|306|Several statements|Separate effects in original order
tests/phase5-trade.mjs|151|328|Several statements|Separate effects in original order
tests/phase5-trade.mjs|152|277|Several statements|Separate effects in original order
tests/phase5-trade.mjs|153|397|Several statements|Separate effects in original order
tests/phase5-trade.mjs|154|319|Several statements|Separate effects in original order
tests/phase5-trade.mjs|158|302|Several statements|Separate effects in original order
tests/phase5-trade.mjs|159|333|Several statements|Separate effects in original order
tests/phase5-trade.mjs|160|344|Several statements|Separate effects in original order
tests/phase5-trade.mjs|161|433|Several statements|Separate effects in original order
tests/phase5-trade.mjs|162|448|Several statements|Separate effects in original order
tests/phase5-trade.mjs|165|226|Several statements|Separate effects in original order
tests/phase5-trade.mjs|166|443|Several statements|Separate effects in original order
tests/phase5-trade.mjs|167|447|Several statements|Separate effects in original order
tests/phase5-trade.mjs|168|409|Several statements|Separate effects in original order
tests/phase5-trade.mjs|169|212|Several statements|Separate effects in original order
tests/phase5-trade.mjs|170|263|Several statements|Separate effects in original order
tests/phase5-trade.mjs|171|450|Several statements|Separate effects in original order
tests/phase5-trade.mjs|174|277|Several statements|Separate effects in original order
tests/phase5-trade.mjs|175|272|Several statements|Separate effects in original order
tests/phase5-trade.mjs|176|293|Several statements|Separate effects in original order
tests/phase5-trade.mjs|178|222|Several statements|Separate effects in original order
tests/phase5-trade.mjs|179|231|Several statements|Separate effects in original order
tests/phase5-trade.mjs|182|230|Several statements|Separate effects in original order
tests/phase5-trade.mjs|184|248|Several statements|Separate effects in original order
tests/phase5-trade.mjs|186|580|Several statements|Separate effects in original order
tests/phase5-trade.mjs|189|314|Several statements|Separate effects in original order
tests/phase5-trade.mjs|191|213|Several statements|Separate effects in original order
tests/phase5-trade.mjs|192|353|Several statements|Separate effects in original order
tests/phase5-trade.mjs|193|207|Several statements|Separate effects in original order
tests/phase5-trade.mjs|194|267|Several statements|Separate effects in original order
tests/phase5-trade.mjs|195|671|Several statements|Separate effects in original order
tests/phase5-trade.mjs|197|259|Several statements|Separate effects in original order
tests/phase5-trade.mjs|198|559|Several statements|Separate effects in original order
tests/phase5-trade.mjs|199|331|Several statements|Separate effects in original order
tests/phase5-trade.mjs|200|413|Several statements|Separate effects in original order
tests/phase5-trade.mjs|201|309|Several statements|Separate effects in original order
tests/phase5-trade.mjs|203|240|Several statements|Separate effects in original order
tests/phase5-trade.mjs|204|345|Several statements|Separate effects in original order
tests/phase5-trade.mjs|205|256|Several statements|Separate effects in original order
tests/phase5-trade.mjs|206|235|Several statements|Separate effects in original order
tests/phase5-trade.mjs|207|308|Several statements|Separate effects in original order
tests/phase5-trade.mjs|208|865|Several statements|Separate effects in original order
tests/phase5-trade.mjs|210|644|Several statements|Separate effects in original order
tests/phase5-trade.mjs|215|248|Several statements|Separate effects in original order
tests/phase5-trade.mjs|217|396|Several statements|Separate effects in original order
tests/phase5-trade.mjs|218|309|Several statements|Separate effects in original order
tests/phase5-trade.mjs|219|550|Several statements|Separate effects in original order
tests/phase5-trade.mjs|221|334|Several statements|Separate effects in original order
tests/phase5-trade.mjs|222|447|Several statements|Separate effects in original order
tests/phase5-trade.mjs|224|379|Several statements|Separate effects in original order
tests/phase5-trade.mjs|225|429|Several statements|Separate effects in original order
tests/phase5-trade.mjs|226|311|Several statements|Separate effects in original order
tests/phase5-trade.mjs|227|257|Several statements|Separate effects in original order
tests/phase5-trade.mjs|228|616|Several statements|Separate effects in original order
tests/phase5-trade.mjs|229|352|Several statements|Separate effects in original order
tests/phase5-trade.mjs|230|248|Several statements|Separate effects in original order
tests/phase5-trade.mjs|231|323|Several statements|Separate effects in original order
tests/phase5-trade.mjs|232|352|Several statements|Separate effects in original order
tests/phase5-trade.mjs|233|354|Several statements|Separate effects in original order
tests/phase5-trade.mjs|234|243|Several statements|Separate effects in original order
tests/phase5-trade.mjs|235|331|Several statements|Separate effects in original order
tests/phase5-trade.mjs|236|317|Several statements|Separate effects in original order
tests/phase5-trade.mjs|237|207|Several statements|Separate effects in original order
tests/phase5-trade.mjs|271|224|Several statements|Separate effects in original order
tests/phase5-trade.mjs|274|220|Several statements|Separate effects in original order
tests/phase5-trade.mjs|289|220|Several statements|Separate effects in original order
tests/phase5-trade.mjs|294|240|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase5-trade.mjs|301|306|Several statements|Separate effects in original order
tests/phase5-trade.mjs|304|332|Several statements|Separate effects in original order
tests/phase5-trade.mjs|309|222|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase5-trade.mjs|311|202|Several statements|Separate effects in original order
tests/phase5-trade.mjs|312|265|Several statements|Separate effects in original order
tests/phase5-trade.mjs|313|330|Several statements|Separate effects in original order
tests/phase5-trade.mjs|314|303|Several statements|Separate effects in original order
tests/phase5-trade.mjs|315|255|Several statements|Separate effects in original order
tests/phase5-trade.mjs|316|343|Several statements|Separate effects in original order
tests/phase5-trade.mjs|317|488|Several statements|Separate effects in original order
tests/phase5-trade.mjs|318|549|Several statements|Separate effects in original order
tests/phase5-trade.mjs|320|276|Several statements|Separate effects in original order
tests/phase5-trade.mjs|321|245|Several statements|Separate effects in original order
tests/phase5-trade.mjs|323|319|Several statements|Separate effects in original order
tests/phase5-trade.mjs|324|319|Several statements|Separate effects in original order
tests/phase5-trade.mjs|325|258|Several statements|Separate effects in original order
tests/phase5-trade.mjs|326|532|Several statements|Separate effects in original order
tests/phase5-trade.mjs|327|447|Several statements|Separate effects in original order
tests/phase5-trade.mjs|328|482|Several statements|Separate effects in original order
tests/phase5-trade.mjs|331|325|Several statements|Separate effects in original order
tests/phase5-trade.mjs|332|341|Several statements|Separate effects in original order
tests/phase5-trade.mjs|333|329|Several statements|Separate effects in original order
tests/phase5-trade.mjs|334|284|Several statements|Separate effects in original order
tests/phase5-trade.mjs|336|272|Several statements|Separate effects in original order
tests/phase5-trade.mjs|337|392|Several statements|Separate effects in original order
tests/phase5-trade.mjs|338|408|Several statements|Separate effects in original order
tests/phase5-trade.mjs|339|338|Several statements|Separate effects in original order
tests/phase5-trade.mjs|340|309|Several statements|Separate effects in original order
tests/phase7.mjs|17|208|Several statements|Separate effects in original order
tests/phase7.mjs|31|206|Several statements|Separate effects in original order
tests/phase7.mjs|36|227|Several statements|Separate effects in original order
tests/phase7.mjs|40|207|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase7.mjs|66|248|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase7.mjs|71|269|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase7.mjs|72|277|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase7.mjs|73|320|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase7.mjs|74|276|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase7.mjs|75|320|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase7.mjs|86|208|Several statements|Separate effects in original order
tests/phase7.mjs|103|353|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase7.mjs|105|311|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase7.mjs|106|286|Several statements|Separate effects in original order
tests/phase7.mjs|112|285|Several statements|Separate effects in original order
tests/phase7.mjs|118|260|Several statements|Separate effects in original order
tests/phase7.mjs|119|310|Several statements|Separate effects in original order
tests/phase7.mjs|122|327|Several statements|Separate effects in original order
tests/phase7.mjs|131|240|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase7.mjs|132|221|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase7.mjs|145|215|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase7.mjs|187|296|Several statements|Separate effects in original order
tests/phase7.mjs|193|218|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/phase7.mjs|238|212|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r10-qm-stock.mjs|17|210|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r11-review-a1.mjs|17|210|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r11-review-a1.mjs|113|228|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r11-review-a1.mjs|133|208|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r12-recheck-a1.mjs|17|203|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r12-recheck-a1.mjs|43|297|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r12-recheck-a1.mjs|78|210|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r12-recheck-a1.mjs|79|285|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r12-recheck-a1.mjs|83|237|Several statements|Separate effects in original order
tests/r12-recheck-a1.mjs|99|258|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r13-recheck2-a1.mjs|9|226|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r13-recheck2-a1.mjs|15|229|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r13-recheck2-a1.mjs|16|259|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r13-recheck2-a1.mjs|23|213|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r13-recheck2-a1.mjs|24|229|Several statements|Separate effects in original order
tests/r13-recheck2-a1.mjs|26|367|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r14-fleet-logs.mjs|12|219|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r14-fleet-logs.mjs|42|304|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r14-fleet-logs.mjs|61|285|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r14-fleet-logs.mjs|62|224|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r14-fleet-logs.mjs|63|366|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r15-qm-shops.mjs|18|258|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r15-qm-shops.mjs|19|283|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r15-qm-shops.mjs|20|391|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r15-qm-shops.mjs|28|247|Several statements|Separate effects in original order
tests/r15-qm-shops.mjs|87|214|Several statements|Separate effects in original order
tests/r16-drop-hunt.mjs|10|215|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r16-drop-hunt.mjs|44|376|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r16-drop-hunt.mjs|75|234|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r16-drop-hunt.mjs|86|220|Several statements|Separate effects in original order
tests/r16-drop-hunt.mjs|94|241|Several statements|Separate effects in original order
tests/r17-amulet-order.mjs|7|210|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r17-amulet-order.mjs|13|215|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r17-amulet-order.mjs|36|356|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r18-mountain.mjs|10|215|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r18-mountain.mjs|24|223|Several statements|Separate effects in original order
tests/r19-supply-policy.mjs|9|209|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r19-supply-policy.mjs|21|203|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r19-supply-policy.mjs|22|205|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r19-supply-policy.mjs|23|220|Several statements|Separate effects in original order
tests/r19-supply-policy.mjs|32|240|Several statements|Separate effects in original order
tests/r19-supply-policy.mjs|47|208|Several statements|Separate effects in original order
tests/r19-supply-policy.mjs|57|289|Several statements|Separate effects in original order
tests/r19-supply-policy.mjs|59|201|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r19-supply-policy.mjs|60|227|Several statements|Separate effects in original order
tests/r19-supply-policy.mjs|85|201|Several statements|Separate effects in original order
tests/r19-supply-policy.mjs|90|212|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r19-supply-policy.mjs|112|206|Several statements|Separate effects in original order
tests/r19-supply-policy.mjs|119|207|Several statements|Separate effects in original order
tests/r19-supply-policy.mjs|131|207|Several statements|Separate effects in original order
tests/r19-supply-policy.mjs|151|258|Several statements|Separate effects in original order
tests/r19-supply-policy.mjs|154|233|Several statements|Separate effects in original order
tests/r19-supply-policy.mjs|158|229|Several statements|Separate effects in original order
tests/r19-supply-policy.mjs|161|270|Several statements|Separate effects in original order
tests/r20-trade-ledger.mjs|7|253|Several statements|Separate effects in original order
tests/r20-trade-ledger.mjs|9|274|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r20-trade-ledger.mjs|13|225|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r20-trade-ledger.mjs|58|269|Several statements|Separate effects in original order
tests/r20-trade-ledger.mjs|67|217|Several statements|Separate effects in original order
tests/r20-trade-ledger.mjs|68|213|Several statements|Separate effects in original order
tests/r21-orders.mjs|7|221|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r21-orders.mjs|16|213|Several statements|Separate effects in original order
tests/r21-orders.mjs|20|323|Several statements|Separate effects in original order
tests/r21-orders.mjs|41|235|Several statements|Separate effects in original order
tests/r21-orders.mjs|50|223|Several statements|Separate effects in original order
tests/r22-readiness.mjs|6|250|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r22-readiness.mjs|7|219|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r22-readiness.mjs|9|213|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r22-readiness.mjs|10|397|Several statements|Separate effects in original order
tests/r22-readiness.mjs|13|224|Several statements|Separate effects in original order
tests/r22-readiness.mjs|19|251|Several statements|Separate effects in original order
tests/r22-readiness.mjs|20|206|Several statements|Separate effects in original order
tests/r22-readiness.mjs|22|288|Several statements|Separate effects in original order
tests/r22-readiness.mjs|31|201|Several statements|Separate effects in original order
tests/r22-readiness.mjs|33|273|Several statements|Separate effects in original order
tests/r22-readiness.mjs|34|201|Several statements|Separate effects in original order
tests/r22-readiness.mjs|56|211|Several statements|Separate effects in original order
tests/r22-readiness.mjs|62|231|Several statements|Separate effects in original order
tests/r22-readiness.mjs|70|240|Several statements|Separate effects in original order
tests/r22-readiness.mjs|74|213|Several statements|Separate effects in original order
tests/r22-readiness.mjs|75|215|Several statements|Separate effects in original order
tests/r23-storage-read.mjs|7|253|Several statements|Separate effects in original order
tests/r23-storage-read.mjs|9|274|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r23-storage-read.mjs|13|225|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r23-storage-read.mjs|51|202|Several statements|Separate effects in original order
tests/r23-storage-read.mjs|57|202|Several statements|Separate effects in original order
tests/r23-storage-read.mjs|68|217|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r23-storage-read.mjs|70|282|Several statements|Separate effects in original order
tests/r23-storage-read.mjs|76|201|Several statements|Separate effects in original order
tests/r23-storage-read.mjs|79|288|Several statements|Separate effects in original order
tests/r23-storage-read.mjs|80|233|Several statements|Separate effects in original order
tests/r23-storage-read.mjs|90|223|Several statements|Separate effects in original order
tests/r23-storage-read.mjs|99|274|Several statements|Separate effects in original order
tests/r23-storage-read.mjs|101|257|Several statements|Separate effects in original order
tests/r23-storage-read.mjs|104|246|Several statements|Separate effects in original order
tests/r23-storage-read.mjs|134|292|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r23-storage-read.mjs|136|237|Several statements|Separate effects in original order
tests/r23-storage-read.mjs|137|296|Several statements|Separate effects in original order
tests/r23-storage-read.mjs|139|233|Several statements|Separate effects in original order
tests/r23-storage-read.mjs|140|215|Several statements|Separate effects in original order
tests/r23-storage-read.mjs|143|314|Several statements|Separate effects in original order
tests/r23-storage-read.mjs|146|236|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r23-storage-read.mjs|148|289|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r23-storage-read.mjs|152|216|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r23-storage-read.mjs|153|236|Several statements|Separate effects in original order
tests/r23-storage-read.mjs|154|212|Several statements|Separate effects in original order
tests/r24-fight-kit.mjs|8|218|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r24-fight-kit.mjs|9|222|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r24-fight-kit.mjs|10|241|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r24-fight-kit.mjs|12|273|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r24-fight-kit.mjs|15|292|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r24-fight-kit.mjs|16|344|Several statements|Separate effects in original order
tests/r24-fight-kit.mjs|25|257|Several statements|Separate effects in original order
tests/r24-fight-kit.mjs|28|254|Several statements|Separate effects in original order
tests/r24-fight-kit.mjs|37|228|Several statements|Separate effects in original order
tests/r24-fight-kit.mjs|47|223|Several statements|Separate effects in original order
tests/r24-fight-kit.mjs|49|210|Several statements|Separate effects in original order
tests/r24-fight-kit.mjs|54|267|Several statements|Separate effects in original order
tests/r24-fight-kit.mjs|55|212|Several statements|Separate effects in original order
tests/r24-fight-kit.mjs|56|203|Several statements|Separate effects in original order
tests/r24-fight-kit.mjs|59|232|Several statements|Separate effects in original order
tests/r24-fight-kit.mjs|62|233|Several statements|Separate effects in original order
tests/r24-fight-kit.mjs|63|241|Several statements|Separate effects in original order
tests/r24-fight-kit.mjs|68|222|Several statements|Separate effects in original order
tests/r24-fight-kit.mjs|69|208|Several statements|Separate effects in original order
tests/r24-fight-kit.mjs|70|228|Several statements|Separate effects in original order
tests/r24-fight-kit.mjs|77|237|Several statements|Separate effects in original order
tests/r24-fight-kit.mjs|80|466|Several statements|Separate effects in original order
tests/r25-gnome-pipe.mjs|12|239|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r25-gnome-pipe.mjs|13|257|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r25-gnome-pipe.mjs|14|371|Several statements|Separate effects in original order
tests/r25-gnome-pipe.mjs|25|260|Several statements|Separate effects in original order
tests/r25-gnome-pipe.mjs|31|280|Several statements|Separate effects in original order
tests/r25-gnome-pipe.mjs|39|238|Several statements|Separate effects in original order
tests/r25-gnome-pipe.mjs|43|314|Several statements|Separate effects in original order
tests/r25-gnome-pipe.mjs|53|208|Several statements|Separate effects in original order
tests/r25-gnome-pipe.mjs|59|201|Several statements|Separate effects in original order
tests/r25-gnome-pipe.mjs|66|206|Several statements|Separate effects in original order
tests/r25-gnome-pipe.mjs|79|216|Several statements|Separate effects in original order
tests/r25-gnome-pipe.mjs|91|205|Several statements|Separate effects in original order
tests/r28-wilderness.mjs|7|203|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r28-wilderness.mjs|13|201|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r28-wilderness.mjs|21|217|Several statements|Separate effects in original order
tests/r29-delivery-joined.mjs|9|218|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r29-delivery-joined.mjs|11|210|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r29-delivery-joined.mjs|16|253|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r29-delivery-joined.mjs|17|236|Several statements|Separate effects in original order
tests/r29-delivery-joined.mjs|18|333|Several statements|Separate effects in original order
tests/r29-delivery-joined.mjs|21|258|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r29-delivery-joined.mjs|25|203|Several statements|Separate effects in original order
tests/r29-delivery-joined.mjs|29|207|Several statements|Separate effects in original order
tests/r29-delivery-joined.mjs|33|217|Several statements|Separate effects in original order
tests/r29-delivery-joined.mjs|36|204|Several statements|Separate effects in original order
tests/r31-handoffs.mjs|6|204|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r31-handoffs.mjs|7|218|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r31-handoffs.mjs|59|213|Several statements|Separate effects in original order
tests/r31-handoffs.mjs|60|222|Several statements|Separate effects in original order
tests/r31-handoffs.mjs|66|221|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r31-handoffs.mjs|67|235|Several statements|Separate effects in original order
tests/r31-handoffs.mjs|72|201|Several statements|Separate effects in original order
tests/r31-handoffs.mjs|127|207|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r31-handoffs.mjs|146|305|Several statements|Separate effects in original order
tests/r31-handoffs.mjs|150|253|Several statements|Separate effects in original order
tests/r31-handoffs.mjs|153|256|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r32-bank-list.mjs|7|354|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r32-bank-list.mjs|8|201|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r32-bank-list.mjs|13|336|Several statements|Separate effects in original order
tests/r32-bank-list.mjs|19|201|Several statements|Separate effects in original order
tests/r32-bank-list.mjs|24|248|Several statements|Separate effects in original order
tests/r33-account-plan.mjs|98|288|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r33-account-plan.mjs|99|269|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r33-account-plan.mjs|100|257|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r33-account-plan.mjs|101|226|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r35-qm-shop-memory.mjs|26|290|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r35-qm-shop-memory.mjs|101|265|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r39-guild-shilo-shops.mjs|21|209|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r39-guild-shilo-shops.mjs|83|207|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r39-guild-shilo-shops.mjs|86|268|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r40-shop-trip.mjs|116|214|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r41-shop-orders.mjs|11|236|Several statements|Separate effects in original order
tests/r41-shop-orders.mjs|13|315|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r41-shop-orders.mjs|19|246|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r41-shop-orders.mjs|20|246|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r41-shop-orders.mjs|27|246|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r41-shop-orders.mjs|28|262|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r41-shop-orders.mjs|29|240|Several statements|Separate effects in original order
tests/r41-shop-orders.mjs|32|223|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r41-shop-orders.mjs|35|233|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r41-shop-orders.mjs|96|206|Several statements|Separate effects in original order
tests/r41-shop-orders.mjs|122|255|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r41-shop-orders.mjs|162|322|Several statements|Separate effects in original order
tests/r41-shop-orders.mjs|165|264|Several statements|Separate effects in original order
tests/r42-unlock-advice.mjs|14|251|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r42-unlock-advice.mjs|15|247|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r42-unlock-advice.mjs|28|261|Several statements|Separate effects in original order
tests/r42-unlock-advice.mjs|29|239|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r42-unlock-advice.mjs|81|205|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r43-zanaris.mjs|9|333|Several statements|Separate effects in original order
tests/r43-zanaris.mjs|10|223|Several statements|Separate effects in original order
tests/r43-zanaris.mjs|14|219|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r43-zanaris.mjs|16|246|Several statements|Separate effects in original order
tests/r43-zanaris.mjs|17|254|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r43-zanaris.mjs|20|206|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r43-zanaris.mjs|21|206|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r43-zanaris.mjs|27|293|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r43-zanaris.mjs|28|296|Several statements|Separate effects in original order
tests/r43-zanaris.mjs|29|387|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r43-zanaris.mjs|71|295|Several statements|Separate effects in original order
tests/r43-zanaris.mjs|75|249|Several statements|Separate effects in original order
tests/r43-zanaris.mjs|76|375|Several statements|Separate effects in original order
tests/r43-zanaris.mjs|85|217|Several statements|Separate effects in original order
tests/r43-zanaris.mjs|97|210|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|17|343|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|18|205|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|20|264|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r44-log-buttons.mjs|44|225|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|61|228|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|80|221|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|112|603|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|114|230|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|144|261|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|171|302|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|206|254|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r44-log-buttons.mjs|218|242|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|221|226|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|239|203|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|250|232|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|267|218|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r44-log-buttons.mjs|277|208|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|281|216|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|293|205|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|309|222|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|310|222|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|355|213|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|371|222|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|381|245|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|391|304|Several statements|Separate effects in original order
tests/r44-log-buttons.mjs|404|326|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r44-log-buttons.mjs|413|216|Several statements|Separate effects in original order
tests/r44-open-trades.mjs|33|253|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r46-round-endings.mjs|10|225|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r46-round-endings.mjs|19|209|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r46-round-endings.mjs|20|249|Several statements|Separate effects in original order
tests/r46-round-endings.mjs|21|230|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r46-round-endings.mjs|22|259|Several statements|Separate effects in original order
tests/r46-round-endings.mjs|27|265|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r46-round-endings.mjs|32|243|Several statements|Separate effects in original order
tests/r46-round-endings.mjs|61|280|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r46-round-endings.mjs|77|220|Several statements|Separate effects in original order
tests/r46-round-endings.mjs|80|253|Several statements|Separate effects in original order
tests/r47-unclear-trades.mjs|7|253|Several statements|Separate effects in original order
tests/r47-unclear-trades.mjs|9|274|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r47-unclear-trades.mjs|13|225|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r47-unclear-trades.mjs|28|204|Several statements|Separate effects in original order
tests/r47-unclear-trades.mjs|32|203|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r48-haul.mjs|8|207|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r48-haul.mjs|11|214|Several statements|Separate effects in original order
tests/r48-haul.mjs|37|284|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r48-haul.mjs|38|290|Several statements|Separate effects in original order
tests/r48-haul.mjs|39|257|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r48-haul.mjs|40|287|Several statements|Separate effects in original order
tests/r48-haul.mjs|41|306|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r49-shop-coins.mjs|12|209|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r49-shop-coins.mjs|16|235|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r49-shop-coins.mjs|17|234|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r49-shop-coins.mjs|28|318|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r49-shop-coins.mjs|29|271|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r49-shop-coins.mjs|30|271|Several statements|Separate effects in original order
tests/r49-shop-coins.mjs|31|260|Several statements|Separate effects in original order
tests/r49-shop-coins.mjs|34|225|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r49-shop-coins.mjs|38|208|Several statements|Separate effects in original order
tests/r50-qm-senders.mjs|8|221|Several statements|Separate effects in original order
tests/r50-qm-senders.mjs|11|226|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r50-qm-senders.mjs|22|248|Wide expression|Wrap at operators or arguments, preserve short circuiting
tests/r50-qm-senders.mjs|23|265|Several statements|Separate effects in original order
tests/r50-qm-senders.mjs|27|252|Several statements|Separate effects in original order
tests/r6-sites.mjs|74|207|Several statements|Separate effects in original order
tests/r9-live-fixes.mjs|69|225|Several statements|Separate effects in original order
tests/r9-tunnel.mjs|22|204|Several statements|Separate effects in original order

## 79 nested false branches, including shorter lines

File|Lines|Excerpt|Recommendation
---|---|---|---
src/activities/combat/dropHunt.js|291–292|brimhavenRoom(localTile()) && brimhavenRoom(localTile()) !== "other" ? "brimhaven" : inWaterfallDungeon(localTile()) && |Name decision or use ordered guards. Keep lazy evaluation
src/activities/combat/fightKit.js|34|job.campKey ? CAMP_FOOD[job.campKey] ?? TIER_FOOD : job.tier?.food ? TIER_FOOD : 0|Name decision or use ordered guards. Keep lazy evaluation
src/activities/combat/pvmCamps.js|361|Equipment.contains("Glarial's amulet") ? "worn" : invCountById(295) > 0 ? "pack" : "MISSING"|Name decision or use ordered guards. Keep lazy evaluation
src/activities/skills/bankstanding.js|330–332|step.kind === "cook" ? this.heldCookableRaw(step.a)[0]?.id === step.a : step.kind === "interact" ? invCountById(step.a) |Name decision or use ordered guards. Keep lazy evaluation
src/activities/skills/gatheringEconomy.js|91–93|pref === "gold" ? [444, 440, 453, ...starterOres] : pref === "coal" ? [453, 440, 444, ...starterOres] : [440, 453, 444, |Name decision or use ordered guards. Keep lazy evaluation
src/activities/skills/gatheringEconomy.js|133–135|minePref === "gold" ? [444, 440, 453] : minePref === "coal" ? [453, 440] : [440, 453]|Name decision or use ordered guards. Keep lazy evaluation
src/activities/skills/gatheringEconomy.js|206|!job ? false : job.qmJob ? true : (job.coalResupply ? !coalTargetMet : (this.focus?.foodRun ? !foodRunMet : ((job.traini|Name decision or use ordered guards. Keep lazy evaluation
src/activities/skills/jewelryMagic.js|170|wantSets >= 6 ? "Make 10" : wantSets >= 2 ? "Make 5" : "Make"|Name decision or use ordered guards. Keep lazy evaluation
src/activities/utilities/shopAndTools.js|467|job.buyOrder ? job.gp : shop.stackable ? 50000 : 15000|Name decision or use ordered guards. Keep lazy evaluation
src/core/chatParsers.js|32|match[2]?.toLowerCase() === "k" ? 1000 : match[2] ? 1e6 : 1|Name decision or use ordered guards. Keep lazy evaluation
src/core/playerControls.js|67–70|this.skipRequest ? (paused ? "Skips after Resume" : this.skipRequest.cannon ? trouble \|\| "Getting the cannon back" : "Sk|Name decision or use ordered guards. Keep lazy evaluation
src/core/playerControls.js|67|paused ? "Skips after Resume" : this.skipRequest.cannon ? trouble \|\| "Getting the cannon back" : "Skipping"|Name decision or use ordered guards. Keep lazy evaluation
src/core/runtime.js|194–196|state === "name" ? "saved state: waiting for the character's name" : state === "damaged" ? `STORAGE ERROR: my saved stat|Name decision or use ordered guards. Keep lazy evaluation
src/core/runtime.js|490–492|def.type === "boolean" ? this.settings.bool(key, def.default) : def.type === "number" ? this.settings.num(key, def.defau|Name decision or use ordered guards. Keep lazy evaluation
src/core/runtime.js|699|this.hasShopWork() ? "Buy needed items from NPC shops" : this.focus ? `Train ${this.focus.skill}` : "Pick the next job"|Name decision or use ordered guards. Keep lazy evaluation
src/mesh/mesh.js|1503|ChatDialog.isOpen() ? "in_dialogue" : Game.inCombat() ? "in_combat" : ""|Name decision or use ordered guards. Keep lazy evaluation
src/mesh/meshTransfer.js|127|exact ? "exact" : unchanged ? "unchanged" : "mismatch"|Name decision or use ordered guards. Keep lazy evaluation
src/mesh/meshTransfer.js|851|observedOffer ? "offer" : Trade.onConfirmScreen() ? "confirm" : "closed"|Name decision or use ordered guards. Keep lazy evaluation
src/mesh/quartermaster/meshQuartermaster.js|207|!sameWorld?"world":!ask?"closed":ask.askId!==pkt.askId?"superseded":"unasked"|Name decision or use ordered guards. Keep lazy evaluation
src/mesh/quartermaster/meshQuartermaster.js|962|longFight ? "combat_interrupt" : lowHp ? "low_health" : "session_cap"|Name decision or use ordered guards. Keep lazy evaluation
src/mesh/quartermaster/meshQuartermaster.js|1856|outcome.delivered === 0 && outcome.busy > 0 && outcome.unfilled === 0 ? "all_peers_busy" : outcome.busy + outcome.unfill|Name decision or use ordered guards. Keep lazy evaluation
src/mesh/quartermaster/meshQuartermaster.js|2402–2412|pkt.collect ? this.verifyCollectItems(pkt.items) : inPlace ? this.verifyResupplyItems(pkt.items) : this.hasAuditedBankOn|Name decision or use ordered guards. Keep lazy evaluation
src/mesh/quartermaster/qmDelivery.js|236|this.isQmPeerPaused(p.name) ? 3 : seen?.qmBusy ? 2 : 1|Name decision or use ordered guards. Keep lazy evaluation
src/mesh/quartermaster/qmOrders.js|81|unclear ? "unclear" : missing.length === 0 ? "ready" : missing.some(([id]) => queued.has(id)) ? "shopping" : ready > 0 ?|Name decision or use ordered guards. Keep lazy evaluation
src/mesh/quartermaster/qmProduction.js|558|recipe ? this.supplyBlocker(id) : source ? "level too low" : "no way to make it"|Name decision or use ordered guards. Keep lazy evaluation
src/mesh/quartermaster/qmProduction.js|614|order.hunt \|\| order.make ? this.isFreeForHunt() : this.isActiveQuartermasterLeader() ? order.pickup \|\| this.isFreeForQmS|Name decision or use ordered guards. Keep lazy evaluation
src/mesh/tradeLedger.js|167|moved.every(([d, qty]) => d === qty) ? "traded" : moved.every(([d]) => d === 0) ? "canceled" : "unclear"|Name decision or use ordered guards. Keep lazy evaluation
src/mesh/tradeLedger.js|183|!same ? "conflict" : closed ? theirs.state : this.ledgerPeerCount(theirs, rec.peer)|Name decision or use ordered guards. Keep lazy evaluation
src/mesh/tradeLedger.js|201|moved.every(([d, qty]) => d === qty) ? "traded" : moved.every(([d]) => d === 0) ? "canceled" : "unknown"|Name decision or use ordered guards. Keep lazy evaluation
src/mesh/tradeLedger.js|218|mine === theirs \|\| theirs === "unknown" ? mine : mine === "unclear" && theirs !== "conflict" && theirs !== "unreadable" |Name decision or use ordered guards. Keep lazy evaluation
src/planner/audit.js|231–233|qs.rawStatus === "inProgress" ? "already started - resume it" : start ? `start: ${start.who}, ${start.where}` : "not sta|Name decision or use ordered guards. Keep lazy evaluation
src/planner/skillPlanner.js|748–749|rc.name.includes("arrow shaft") ? "shaft" : rc.name.includes("shortbow") ? "shortbow" : "longbow"|Name decision or use ordered guards. Keep lazy evaluation
src/planner/skillPlanner.js|823–825|rc.name.endsWith("gloves") ? "gloves" : rc.name.endsWith("chaps") ? "chaps" : rc.name.endsWith("vambraces") ? "vamb" : "|Name decision or use ordered guards. Keep lazy evaluation
src/planner/skillPlanner.js|1183–1187|f.mode === "combat" ? MELEE_SKILLS.every((s) => xpOf(s) >= MAX_XP) \|\| this.isCombatOff() : f.mode === "coal_resupply" ? |Name decision or use ordered guards. Keep lazy evaluation
src/planner/skillPlanner.js|1188–1205|f.mode === "combat" ? this.combatReady() : f.mode === "cannon" ? this.cannonReady() : f.mode === "tan" ? !!this.pickTanJ|Name decision or use ordered guards. Keep lazy evaluation
tests/phase01.mjs|36|i.id === 379 ? ["Eat"] : [1155, 1333].includes(i.id) ? ["Wield", "Drop"] : i.id === 2 ? [] : ["Drop"]|Name decision or use ordered guards. Keep lazy evaluation
tests/phase01.mjs|304|bot.needsReaudit ? "the next loop would throw the new job away" : started ? "claims to have started" : ""|Name decision or use ordered guards. Keep lazy evaluation
tests/phase2-plan.mjs|14|k === "results" ? () => [] : (k === "nearest" \|\| k === "first") ? () => null : () => q|Name decision or use ordered guards. Keep lazy evaluation
tests/phase2-shop.mjs|10|k === "results" ? () => [] : k === "nearest" \|\| k === "first" ? () => null : () => q|Name decision or use ordered guards. Keep lazy evaluation
tests/phase2-supply.mjs|22|o === "Bread dough." ? 2307 : o === "Pastry dough." ? 1953 : 0|Name decision or use ordered guards. Keep lazy evaluation
tests/phase2-supply.mjs|44|/red/.test(p) ? [chat("3 lots"), dye("red", 1951, 3, 1763)] : /yellow/.test(p) ? [chat("2 onions"), dye("yellow", 1957, |Name decision or use ordered guards. Keep lazy evaluation
tests/phase3.mjs|59|land(W.me) !== side ? "never arrived: " + facts() : seen.has(wrong) ? `went to the ${wrong} first (${W.teles.join(", ")}|Name decision or use ordered guards. Keep lazy evaluation
tests/phase3.mjs|105|W.dropped.includes("Barcrawl card") ? "dropped the card" : land(W.me) === "east" ? null : facts()|Name decision or use ordered guards. Keep lazy evaluation
tests/phase3.mjs|163|W.dropped.length ? `dropped ${W.dropped}` : count(995) >= 60 ? null : facts()|Name decision or use ordered guards. Keep lazy evaluation
tests/phase3.mjs|169|b.wd.resets.length ? `${b.wd.resets.length} watchdog resets` : W.stolen ? null : facts()|Name decision or use ordered guards. Keep lazy evaluation
tests/phase3.mjs|175|b.wd.resets.length ? `${b.wd.resets.length} watchdog resets` : W.stolen ? null : facts()|Name decision or use ordered guards. Keep lazy evaluation
tests/phase3.mjs|199|!ok ? facts() : W.cards !== 2 ? `cards ${W.cards}` : W.drinks.length !== 10 ? `drinks ${W.drinks.length}` : W.guardMiss |Name decision or use ordered guards. Keep lazy evaluation
tests/phase3_world.mjs|272|W.crate === 0 ? "The crate is completely empty." : W.crate === 10 ? "The crate is full of bananas." : `The crate has ${W|Name decision or use ordered guards. Keep lazy evaluation
tests/phase3_world.mjs|289|[379, 1963, 2309].includes(i.id) ? ["Eat", "Drop"] : i.id === 455 ? ["Read", "Drop"] : [1712, 1710, 1708, 1706, 2552, 25|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|95|t.x > 2760 && t.x &lt; 2960 && t.z &lt; 3240 && t.z > 2890 ? "karamja" : t.x &lt; 2850 ? "west" : "east"|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|105|p.stuck ? (await step(3), "failed") : (await walk(HUB, 3)) ? "arrived" : "in_progress"|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|105|p.stuck \|\| W.wall?.(p, d) ? (await step(5), false) : sideOf(p.t) !== sideOf(d) ? (W.bad.push(`${p.name} walked over the |Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|138|!at ? "never started" : parseInt(at) &lt; 590 \|\| parseInt(at) > 700 ? `started at ${at}` : ""|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|159|W.pulled ? "pulled out of a fight" : waits().length !== 1 ? `${waits().length} waits` : /Delivered: \d+ item\(s\) to 2 b|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|160|W.pulled ? "pulled out of a fight" : !/up to 30 seconds/.test(waits()[0]) ? waits()[0] : /to 1 bot/.test(rounds()[0]) ? |Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|161|W.pulled ? "pulled out of a fight" : waits().length > rounds().length \|\| !waits().length ? `${waits().length} waits in $|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|174|roundEnds("combat_interrupt") ? "round ended by a short fight" : W.done > 120 ? `served after ${W.done} s` : ""|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|178|!roundEnds("bank_not_opening") ? "never gave up" : roundEnds("") > 10 ? `${roundEnds("")} rounds` : ""|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|208|!yes.length ? "never held back" : yes.at(-1)[0] - yes[0][0] > 310 ? "held too long" : W.held.filter((h) => h[0] > yes.at|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|274|back ? all(P[1]) \|\| (W.moves.length !== 2 \|\| kept !== "[]" ? `${W.moves.length} moved, kept ${kept}` : "") : W.moves.len|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|289|back ? all(P[1]) \|\| (W.moves.length !== 2 \|\| kept !== "[]" ? `${W.moves.length} moved, kept ${kept}` : "") : W.moves.len|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|312|W.pulled ? "pulled out of a fight" : /to 2 bot/.test(rounds()[0]) ? "" : rounds()[0]|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|313|W.pulled ? "pulled out of a fight" : /to 2 bot/.test(rounds()[0]) ? "" : rounds()[0]|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|317|W.pulled ? "pulled off a quest" : told !== 1 ? `told ${told} times` : ""|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|318|cnt(P[1].inv, 995) !== 30 ? `Alice has ${cnt(P[1].inv, 995)}` : W.purse &lt; 30 ? `only ${W.purse} left for the way back` :|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|323|W.pulled ? "pulled out of a fight" : extras() !== 1 ? `${extras()} times extra` : /to 2 bot/.test(rounds()[0]) ? "" : ro|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|324|W.pulled ? "pulled out of a fight" : extras() > rounds().length ? "more than once a round" : ""|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|325|W.pulled ? "pulled out of a fight" : extras() ? "extra time for nothing" : ""|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|326|W.pulled ? "pulled out of a fight" : extras() > rounds().length ? "more than once a round" : !W.first \|\| W.first > 10000|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|331|P[1].tunnel \|\| P[1].crossed ? "the bot crossed" : metAt(/Seers\|Catherby/) ? "" : pinged().join(" \| ")|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|332|P[0].crossed ? "he took the boat" : P[1].tunnel !== 1 ? `through the tunnel ${P[1].tunnel ?? 0} times` : ""|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|333|P[1].crossed \|\| P[1].tunnel ? "the bot crossed" : P[0].crossed ? "" : "he did not cross"|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|337|P[1].stranded ? "stranded" : P[1].crossed !== 2 ? `sailed ${P[1].crossed ?? 0} times` : sideOf(P[1].t) !== "east" ? "not|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|338|P[1].stranded ? "stranded" : doneAtS(P[1]) > 900 ? `took ${doneAtS(P[1])}s` : ""|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|339|P[1].crossed \|\| P[1].stranded ? "the bot sailed" : P[1].work &lt; 300 ? `the bot only worked ${P[1].work}` : ""|Name decision or use ordered guards. Keep lazy evaluation
tests/phase5-trade.mjs|340|pinged().length > 8 ? `${pinged().length} calls` : P[0].work &lt; 300 ? `Boss only worked ${P[0].work}` : ""|Name decision or use ordered guards. Keep lazy evaluation
tests/phase7.mjs|193|s.get(995) !== 15000 ? `coins ${s.get(995)}` : (s.get(960) ?? 0) > 10 - planks ? `planks ${s.get(960)}` : s.has(379) ? "|Name decision or use ordered guards. Keep lazy evaluation
tests/phase7.mjs|214|bot.activeJob ? "does not end" : bot.meshSurplusOf(1511) === 20 ? "" : `spare ${bot.meshSurplusOf(1511)}`|Name decision or use ordered guards. Keep lazy evaluation
tests/r4-settlement.mjs|35|t&lt;3?pack(1,10):t&lt;8?pack(3,10,true):pack(3,15,true)|Name decision or use ordered guards. Keep lazy evaluation
