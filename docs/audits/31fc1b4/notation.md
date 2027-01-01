# Names, definitions and literals

MaxPlanner 10.39.1 · sanitized main at 31fc1b449535657bbb00dc45f3ffe996682e3c6f

## Recommendations

Location|Current|Proposed descriptor or definition|Reason
---|---|---|---
src/mesh/meshTransfer.js:146,321,358,374,880,1008|acceptSucceededFor|lastAcceptAttemptStageKey|Set even on timeout, error or false. Throttles another click, does not prove settlement. Check persisted fields before renaming.
src/core/playerControls.js:25–37,103|from, ms, k, v|pausedAtMs, pauseDurationMs, entryKey, entryValue|Separate timestamp from interval and describe map mutation.
src/core/playerControls.js:27|two days before and one after|oldestShiftableTime, latestShiftableTime|Heuristic time window. Keep strict inequalities, document out-of-window values.
src/delegates/builtins.js:300–313|d, fn, 10000|delegate, invokeStep, MODAL_CLOSE_GRACE_MS|Distinguish cleanup grace from the step deadline.
src/core/chatParsers.js:176–182|three ordered patterns|gotYourItem, yourItemReady, readyWithItem|Capture 1 is optional quantity, 2 is item. Preserve priority.
src/mesh/quartermaster/shopTrip.js:64,128|1e-6|IMPROVEMENT_EPSILON|Strict threshold for route length or score, prevents tiny oscillations.
src/mesh/mesh.js:1078|80|INBOUND_BATCH_LIMIT|Maximum packet work per pass, not total queue size.
tests/r32-bank-list.mjs:32–34|>>6, &1|MAP_REGION_SHIFT, BLOCKED_TILE_FLAG|Map region is 64 tiles and low bit is treated as blocked. Confirm external format before edits.
tests/phase5-trade.mjs:117|3e6|MAX_SIM_EVENTS|Independent guard against same-clock events.
tests/phase01.mjs:733–734|300000|SIMULATED_DEATH_DELAY_MS|Five minutes of simulated time, not a harness timeout.

All are Low or Informational. No confirmed missing lexical binding in the scoped static screen after accounting for host, standard library and type globals. Dynamic mixin keys and injected APIs cannot be certified this way. Short local names can be appropriate. The following are triage indexes, not blanket rename requests.

## Short bindings excluding common coordinates and counters

File|Name|Declaration lines
---|---|---
packages/rs2b0t-api/index.d.ts|a|44, 1319
packages/rs2b0t-api/index.d.ts|b|44, 1319
packages/rs2b0t-api/index.d.ts|n|61, 618, 620, 622, 722
packages/rs2b0t-api/index.d.ts|e|260
packages/rs2b0t-api/index.d.ts|s|524
packages/rs2b0t-api/index.d.ts|w|1281, 1282, 1290, 1291, 1293, 1294
packages/rs2b0t-api/index.d.ts|g|1286
scripts/audit-2004.mjs|r|68
scripts/audit-2004.mjs|t|97
scripts/build-bundle.mjs|_|149
scripts/build-bundle.mjs|m|173
scripts/build-bundle.mjs|s|183, 219
scripts/check-all.mjs|f|16, 16
scripts/check-all.mjs|t|23
scripts/check-all.mjs|r|28
scripts/check-all.mjs|l|30, 36
scripts/source-hash.mjs|f|7, 8
src/activities/combat/combatCannon.js|a|16, 1119, 1130, 1318
src/activities/combat/combatCannon.js|b|16, 1119, 1130, 1316, 1317, 1318
src/activities/combat/combatCannon.js|s|74
src/activities/combat/combatCannon.js|t|79, 86, 489, 780, 792, 1315
src/activities/combat/combatCannon.js|e|162, 336, 348
src/activities/combat/combatCannon.js|r|192
src/activities/combat/combatCannon.js|w|336
src/activities/combat/combatCannon.js|g|484, 1108, 1108
src/activities/combat/combatCannon.js|q|491, 858
src/activities/combat/combatCannon.js|m|810, 829
src/activities/combat/combatCannon.js|p|824, 853, 1052, 1052, 1114, 1295
src/activities/combat/combatCannon.js|c|828, 869, 919, 978, 1015, 1036, 1066, 1083, 1093, 1135, 1196, 1215, 1264, 1336
src/activities/combat/combatCannon.js|n|1047, 1060, 1067, 1120, 1268
src/activities/combat/dropHunt.js|t|30
src/activities/combat/dropHunt.js|p|78, 83, 88, 90
src/activities/combat/dropHunt.js|a|89
src/activities/combat/dropHunt.js|b|89
src/activities/combat/dropHunt.js|m|110
src/activities/combat/dropHunt.js|l|192, 206, 246
src/activities/combat/dropHunt.js|c|293
src/activities/combat/fightKit.js|e|18, 26, 63, 71
src/activities/combat/pvmCamps.js|c|11, 31, 36, 45, 621, 874
src/activities/combat/pvmCamps.js|b|46, 114, 199, 216, 709, 875
src/activities/combat/pvmCamps.js|s|63
src/activities/combat/pvmCamps.js|a|114, 199, 216, 709, 875
src/activities/combat/pvmCamps.js|_|195, 212, 705, 870
src/activities/combat/pvmCamps.js|l|347
src/activities/combat/pvmCamps.js|t|348, 360, 817
src/activities/combat/pvmCamps.js|g|825
src/activities/combat/pvmCamps.js|q|894
src/activities/skills/agility.js|a|43, 281, 419, 436, 895
src/activities/skills/agility.js|c|123, 358, 378, 427
src/activities/skills/agility.js|l|168, 219, 258, 719, 773, 857
src/activities/skills/agility.js|p|259
src/activities/skills/agility.js|t|260
src/activities/skills/agility.js|b|281, 419, 436, 895
src/activities/skills/agility.js|d|366
src/activities/skills/agility.js|r|428
src/activities/skills/agility.js|o|599
src/activities/skills/agility.js|m|599
src/activities/skills/bankstanding.js|p|91, 426, 435, 493
src/activities/skills/bankstanding.js|o|146
src/activities/skills/bankstanding.js|w|146
src/activities/skills/bankstanding.js|g|362
src/activities/skills/gatheringEconomy.js|c|11
src/activities/skills/gatheringEconomy.js|g|25
src/activities/skills/gatheringEconomy.js|a|60, 618
src/activities/skills/gatheringEconomy.js|b|60
src/activities/skills/gatheringEconomy.js|s|61
src/activities/skills/herblorePipeline.js|s|14, 18, 35, 45, 55, 107, 540
src/activities/skills/herblorePipeline.js|a|48, 305
src/activities/skills/herblorePipeline.js|b|48
src/activities/skills/herblorePipeline.js|l|454, 525
src/activities/skills/jewelryMagic.js|p|195
src/activities/skills/jewelryMagic.js|s|241, 427
src/activities/skills/jewelryMagic.js|a|328
src/activities/skills/jewelryMagic.js|b|328
src/activities/skills/jewelryMagic.js|l|485
src/activities/skills/runecraft.js|g|121
src/activities/skills/runecraft.js|q|148
src/activities/skills/runecraft.js|l|208, 329, 598
src/activities/skills/smithing.js|s|52, 209, 295
src/activities/skills/smithing.js|p|135, 398, 497, 503
src/activities/skills/thievingFiremaking.js|t|27, 38, 39, 40, 558
src/activities/skills/thievingFiremaking.js|a|399, 531
src/activities/skills/thievingFiremaking.js|b|399, 531
src/activities/skills/thievingFiremaking.js|c|426
src/activities/skills/thievingFiremaking.js|f|431
src/activities/skills/thievingFiremaking.js|_|527
src/activities/utilities/lootAndSkilling.js|s|22, 111, 390, 645, 756
src/activities/utilities/lootAndSkilling.js|g|252
src/activities/utilities/lootAndSkilling.js|a|253, 383, 518, 777, 934, 949, 981
src/activities/utilities/lootAndSkilling.js|b|253, 383, 518, 777, 934, 981
src/activities/utilities/lootAndSkilling.js|p|652, 845
src/activities/utilities/lootAndSkilling.js|l|901
src/activities/utilities/lootAndSkilling.js|_|929, 976
src/activities/utilities/lootAndSkilling.js|c|933, 980
src/activities/utilities/shopAndTools.js|s|73, 82, 92, 96, 652, 752, 978, 996, 1013, 1039
src/activities/utilities/shopAndTools.js|a|97, 279, 457, 984
src/activities/utilities/shopAndTools.js|b|97, 984
src/activities/utilities/shopAndTools.js|l|275
src/activities/utilities/shopAndTools.js|t|748, 881
src/activities/utilities/shopAndTools.js|v|750, 758, 976
src/activities/utilities/shopAndTools.js|g|989, 995, 996, 1008, 1012, 1013, 1014, 1024, 1028, 1039, 1051, 1078, 1087
src/core/abiHelpers.js|o|23, 25, 29, 30
src/core/abiHelpers.js|m|27
src/core/abiHelpers.js|s|37, 71, 783, 825, 826, 831, 838
src/core/abiHelpers.js|b|70, 89, 98, 186, 610, 615
src/core/abiHelpers.js|a|89, 98, 185
src/core/abiHelpers.js|c|160, 175, 577, 605, 629, 644
src/core/abiHelpers.js|t|219, 550
src/core/abiHelpers.js|p|233, 249
src/core/activityRegistry.js|a|31, 113
src/core/activityRegistry.js|b|113
src/core/chatParsers.js|m|73, 94
src/core/persistence.js|a|115
src/core/persistence.js|b|115
src/core/persistence.js|m|192
src/core/persistence.js|v|196
src/core/persistence.js|h|202
src/core/playerControls.js|g|239
src/core/playerControls.js|c|307
src/core/playerControls.js|q|405
src/core/runtime.js|v|16, 17, 18, 42, 488
src/core/runtime.js|r|19, 22, 24, 26, 30, 31, 33, 35, 36, 37, 38, 444, 451
src/core/runtime.js|s|41, 113, 361, 364, 367, 388, 390, 433, 443, 448, 464, 473
src/core/runtime.js|o|83
src/core/runtime.js|t|132, 247, 394, 504, 595
src/core/runtime.js|f|237
src/core/runtime.js|p|357
src/core/runtime.js|d|368, 572, 605
src/core/runtime.js|m|383
src/core/runtime.js|a|410, 464
src/core/runtime.js|b|410, 464
src/core/runtime.js|w|527
src/core/runtime.js|c|577
src/core/upkeep.js|b|16, 275
src/core/upkeep.js|a|275
src/core/upkeep.js|s|371
src/core/upkeep.js|o|376
src/core/upkeep.js|q|378
src/data/items.js|a|980
src/data/items.js|b|980
src/data/items.js|f|1047
src/data/items.js|n|1063
src/data/recipes.js|r|3
src/data/shops.js|g|614, 614
src/data/supplies.js|s|77
src/delegates/builtins.js|v|35
src/delegates/builtins.js|a|103
src/delegates/builtins.js|d|209, 300, 355, 426, 446, 498, 640, 715
src/delegates/builtins.js|r|269
src/delegates/builtins.js|q|561, 566
src/delegates/builtins.js|m|681, 688
src/delegates/pvm.js|s|19
src/delegates/skilling.js|s|19
src/MaxPlanner.js|e|306
src/MaxPlanner.js|t|308
src/MaxPlanner.js|f|330
src/mesh/mesh.js|c|32
src/mesh/mesh.js|v|56
src/mesh/mesh.js|w|72
src/mesh/mesh.js|a|81, 300, 1647
src/mesh/mesh.js|b|82, 300, 1378, 1391, 1483, 1647
src/mesh/mesh.js|h|87
src/mesh/mesh.js|s|88, 1391
src/mesh/mesh.js|m|135, 521, 1509
src/mesh/mesh.js|q|240, 773, 865, 865, 1035
src/mesh/mesh.js|p|604, 979, 996, 1212, 1332, 1634, 1683, 1700
src/mesh/meshTransfer.js|a|59
src/mesh/meshTransfer.js|b|59, 70, 73, 84, 101, 113, 121, 213, 406, 552, 556, 572, 588, 606, 610, 619, 633, 697, 708, 720, 756, 782, 806, 813, 885, 1145, 1146, 1167, 1223, 1225, 1274
src/mesh/meshTransfer.js|m|527, 543
src/mesh/meshTransfer.js|s|572, 610, 697, 782
src/mesh/quartermaster/amuletOrder.js|p|24, 25, 29, 30
src/mesh/quartermaster/amuletOrder.js|a|30
src/mesh/quartermaster/amuletOrder.js|b|30
src/mesh/quartermaster/amuletOrder.js|s|33, 93
src/mesh/quartermaster/amuletOrder.js|g|33, 67
src/mesh/quartermaster/amuletOrder.js|r|95
src/mesh/quartermaster/amuletOrder.js|t|97
src/mesh/quartermaster/election.js|p|29
src/mesh/quartermaster/election.js|d|51
src/mesh/quartermaster/election.js|a|61
src/mesh/quartermaster/election.js|b|61
src/mesh/quartermaster/gearDemand.js|t|35, 38, 44
src/mesh/quartermaster/gearDemand.js|e|69, 87, 92, 105, 120
src/mesh/quartermaster/gearDemand.js|a|129
src/mesh/quartermaster/gearDemand.js|b|129
src/mesh/quartermaster/meshQuartermaster.js|p|164, 174, 245, 248, 255, 260, 272, 495, 515, 546, 555, 559, 838, 972, 1053, 1108, 1110, 1116, 1700, 1715, 1716, 1722, 1736, 1739, 1743, 1747, 1760, 1779, 2612
src/mesh/quartermaster/meshQuartermaster.js|t|388, 396, 404, 1142, 1149
src/mesh/quartermaster/meshQuartermaster.js|e|413, 424, 1230, 1253, 1326, 1394, 1395, 1412, 1443, 1590, 1591
src/mesh/quartermaster/meshQuartermaster.js|g|548, 566
src/mesh/quartermaster/meshQuartermaster.js|r|603, 842, 1107, 1131, 1395
src/mesh/quartermaster/meshQuartermaster.js|d|604
src/mesh/quartermaster/meshQuartermaster.js|a|740, 780, 797
src/mesh/quartermaster/meshQuartermaster.js|b|740, 780, 797, 1422, 1423, 1424, 1442, 1442, 1455, 1464, 2466, 2467, 2484, 2677, 2678, 2692, 2694, 2713, 2727, 2733
src/mesh/quartermaster/meshQuartermaster.js|n|1107
src/mesh/quartermaster/meshQuartermaster.js|s|1131, 1231, 1380, 1990, 2466, 2467, 2677, 2678, 2727
src/mesh/quartermaster/meshQuartermaster.js|c|1156, 1158, 1164, 1912
src/mesh/quartermaster/meshQuartermaster.js|v|1302
src/mesh/quartermaster/meshQuartermaster.js|o|1722
src/mesh/quartermaster/meshQuartermaster.js|m|2296, 2307
src/mesh/quartermaster/ownership.js|t|87
src/mesh/quartermaster/ownership.js|q|98
src/mesh/quartermaster/ownership.js|e|127
src/mesh/quartermaster/procurement.js|s|22, 90, 119, 150
src/mesh/quartermaster/procurement.js|a|42, 153
src/mesh/quartermaster/procurement.js|b|42, 153
src/mesh/quartermaster/procurement.js|l|100
src/mesh/quartermaster/qmConstants.js|t|51
src/mesh/quartermaster/qmDelivery.js|t|51, 257, 410
src/mesh/quartermaster/qmDelivery.js|a|63, 67, 97, 164, 588
src/mesh/quartermaster/qmDelivery.js|b|64, 67, 67, 68, 70, 85, 86, 86, 87, 97, 99, 100, 100, 101, 102, 103, 103, 163, 164, 588
src/mesh/quartermaster/qmDelivery.js|h|169, 173
src/mesh/quartermaster/qmDelivery.js|e|212, 414, 422
src/mesh/quartermaster/qmDelivery.js|p|214, 230, 240, 256, 304, 380, 434
src/mesh/quartermaster/qmDelivery.js|f|338
src/mesh/quartermaster/qmDelivery.js|c|460
src/mesh/quartermaster/qmDelivery.js|r|502, 578, 585
src/mesh/quartermaster/qmDelivery.js|s|506
src/mesh/quartermaster/qmDelivery.js|m|507, 507
src/mesh/quartermaster/qmDelivery.js|q|565, 565, 567
src/mesh/quartermaster/qmOrders.js|m|26
src/mesh/quartermaster/qmOrders.js|a|27, 28
src/mesh/quartermaster/qmOrders.js|b|27, 28
src/mesh/quartermaster/qmOrders.js|l|45, 45, 78, 79, 82
src/mesh/quartermaster/qmOrders.js|e|66, 90
src/mesh/quartermaster/qmOrders.js|p|67, 95
src/mesh/quartermaster/qmOrders.js|r|80
src/mesh/quartermaster/qmProduction.js|s|97, 239, 239, 375, 402, 594
src/mesh/quartermaster/qmProduction.js|q|130, 130
src/mesh/quartermaster/qmProduction.js|b|168, 169, 207, 214, 239, 239, 261
src/mesh/quartermaster/qmProduction.js|g|192, 197, 207, 214, 375, 402
src/mesh/quartermaster/qmProduction.js|a|207, 214, 261
src/mesh/quartermaster/qmProduction.js|t|260, 269, 280, 365
src/mesh/quartermaster/qmProduction.js|m|358, 443, 495, 526
src/mesh/quartermaster/qmProduction.js|p|394, 397, 401, 404, 411, 418, 444
src/mesh/quartermaster/qmProduction.js|f|411
src/mesh/quartermaster/qmProduction.js|o|421, 427, 489
src/mesh/quartermaster/qmProduction.js|w|469
src/mesh/quartermaster/qmTrace.js|s|14, 30
src/mesh/quartermaster/qmTrace.js|q|32
src/mesh/quartermaster/qmTrace.js|t|33
src/mesh/quartermaster/qmTrace.js|b|40
src/mesh/quartermaster/qmTrace.js|n|42
src/mesh/quartermaster/shopOrder.js|s|22, 24, 129, 173
src/mesh/quartermaster/shopOrder.js|e|25
src/mesh/quartermaster/shopOrder.js|_|25
src/mesh/quartermaster/shopOrder.js|p|35, 55, 64, 66, 74, 81, 87, 90, 101, 107, 109
src/mesh/quartermaster/shopOrder.js|o|91
src/mesh/quartermaster/shopOrder.js|d|101
src/mesh/quartermaster/shopOrder.js|a|108
src/mesh/quartermaster/shopOrder.js|b|108
src/mesh/quartermaster/shopOrder.js|m|171
src/mesh/quartermaster/shopTrip.js|a|17, 19, 92, 138
src/mesh/quartermaster/shopTrip.js|b|17, 19, 92, 138
src/mesh/quartermaster/shopTrip.js|s|45, 117
src/mesh/quartermaster/shopTrip.js|_|53
src/mesh/quartermaster/shopTrip.js|w|80, 137, 137
src/mesh/quartermaster/shopTrip.js|o|80, 89, 92
src/mesh/quartermaster/shopTrip.js|u|123
src/mesh/quartermaster/shopTrip.js|t|126
src/mesh/quartermaster/stock.js|t|76, 78, 81, 83
src/mesh/quartermaster/stock.js|e|90, 93
src/mesh/quartermaster/unlockAdvice.js|p|39, 44, 54
src/mesh/quartermaster/unlockAdvice.js|c|48
src/mesh/quartermaster/unlockAdvice.js|a|49, 72, 74
src/mesh/quartermaster/unlockAdvice.js|b|49, 72, 74
src/mesh/quartermaster/unlockAdvice.js|q|83
src/mesh/quartermaster/unlockAdvice.js|u|97, 102
src/mesh/sharedSites.js|s|15, 16, 17, 18, 24, 25, 31, 32
src/mesh/sharedSites.js|a|33
src/mesh/sharedSites.js|b|33
src/mesh/sharedSites.js|p|44
src/mesh/supplyPolicy.js|g|99
src/mesh/supplyPolicy.js|t|105
src/mesh/supplyPolicy.js|m|128
src/mesh/supplyPolicy.js|p|129, 129
src/mesh/tradeLedger.js|v|24, 32
src/mesh/tradeLedger.js|r|25, 26, 29, 33, 94, 118, 122, 127, 136, 139, 140, 150, 156, 176, 177, 180, 208, 274, 282, 290
src/mesh/tradeLedger.js|b|30, 108, 111, 112, 166, 180, 199
src/mesh/tradeLedger.js|a|180
src/mesh/tradeLedger.js|p|188
src/mesh/tradeLedger.js|s|275, 290
src/planner/accountPlan.js|m|58, 164, 380
src/planner/accountPlan.js|q|78, 412
src/planner/accountPlan.js|l|89
src/planner/accountPlan.js|a|89, 391, 425, 491, 505
src/planner/accountPlan.js|b|89, 391, 425, 491, 505
src/planner/accountPlan.js|s|128, 194, 195, 318, 321, 329, 380, 490
src/planner/accountPlan.js|t|217
src/planner/audit.js|q|22, 38, 38, 48, 99, 105, 113, 222, 360, 366, 367, 373, 373, 375
src/planner/audit.js|m|62, 74
src/planner/audit.js|p|300
src/planner/audit.js|s|300, 315, 351
src/planner/audit.js|t|320
src/planner/engine.js|l|31
src/planner/engine.js|q|53, 229
src/planner/engine.js|a|82
src/planner/engine.js|b|82
src/planner/skillPlanner.js|s|24, 106, 373, 444, 786, 848, 859, 860, 1016, 1018, 1018, 1042, 1184, 1355, 1355, 1373, 1373, 1384, 1384
src/planner/skillPlanner.js|a|32, 421, 423, 504, 544, 633, 659, 1037, 1273, 1401, 1444, 1450, 1649
src/planner/skillPlanner.js|b|32, 421, 423, 504, 544, 1037, 1273, 1401, 1444, 1450, 1649
src/planner/skillPlanner.js|p|228, 388, 437, 1041, 1155
src/planner/skillPlanner.js|e|391, 397, 401, 405, 409, 416, 417
src/planner/skillPlanner.js|t|501, 684, 686, 1138, 1153
src/planner/skillPlanner.js|q|1105
src/planner/skillPlanner.js|f|1170
src/planner/skillPlanner.js|r|1355, 1373, 1384
src/planner/skillPlanner.js|_|1645
src/planner/skills/milestones.js|a|43
src/planner/skills/milestones.js|b|43
src/planner/skills/milestones.js|g|119, 231
src/planner/skills/milestones.js|p|236, 238
src/planner/skills/preferences.js|m|16, 87
src/planner/skills/preferences.js|s|46, 49
src/planner/skills/taskManager.js|f|78
src/planner/skills/taskManager.js|s|133
src/planner/skills/taskManager.js|a|186
src/planner/snapshot.js|s|71, 112, 157
src/planner/snapshot.js|a|196
src/planner/snapshot.js|b|196
src/planner/snapshot.js|c|199
src/services/navigation/boatBridge.js|t|300
src/services/navigation/boatBridge.js|s|343
src/services/navigation/boatBridge.js|a|344, 403, 482, 537, 569, 591, 612, 719, 812
src/services/navigation/boatBridge.js|b|344, 612
src/services/navigation/boatBridge.js|l|399, 422, 428, 457, 459, 719, 775, 807, 823, 825
src/services/navigation/boatBridge.js|e|535
src/services/navigation/boatBridge.js|c|625
src/services/navigation/navigation.js|a|140, 148, 153, 164, 475, 493
src/services/navigation/navigation.js|o|175
src/services/navigation/navigation.js|s|275, 593
src/services/navigation/navigation.js|t|370, 371
src/services/navigation/navigation.js|l|453, 469, 487, 507, 584
src/services/navigation/navigation.js|c|454, 858, 928
src/services/navigation/navigation.js|b|833, 868, 950
src/services/navigation/navigation.js|q|848
src/services/navigation/navigation.js|d|965, 978
src/services/navigation/navigation.js|m|1136, 1142
src/services/navigation/zanaris.js|l|33
src/services/shopEntry.js|c|26
src/services/shopUnlocks.js|q|42
src/services/shopUnlocks.js|g|52
src/services/unlockPath.js|q|5, 18, 22
src/services/unlockPath.js|l|26
src/trading/hub.js|c|165, 408, 452
src/trading/hub.js|o|677, 1059
src/trading/hub.js|v|692
src/trading/hub.js|q|800, 803, 806
src/trading/hub.js|a|801, 963
src/trading/hub.js|b|801, 963
src/trading/hub.js|p|962, 965, 1111
src/trading/hub.js|m|1018
src/ui/logControls.js|r|6, 60
src/ui/logControls.js|p|6
src/ui/logControls.js|e|18, 50
src/ui/logControls.js|b|61
src/ui/overlay.js|b|11, 93, 99
src/ui/overlay.js|h|59, 119
src/ui/overlay.js|a|110
src/ui/overlay.js|w|118
src/ui/overlay.js|l|118
tests/phase-a.mjs|n|19, 57
tests/phase-a.mjs|v|21
tests/phase-a.mjs|q|29, 33, 160
tests/phase-a.mjs|b|37, 47, 58, 79, 100, 117, 128, 159, 177, 186
tests/phase-a.mjs|r|40, 51, 144, 147
tests/phase-a.mjs|_|58, 87, 137
tests/phase-a.mjs|p|62, 79, 107, 128
tests/phase-a.mjs|a|88
tests/phase-a.mjs|l|165, 173
tests/phase-a.mjs|t|183
tests/phase-a.mjs|f|197
tests/phase-a.mjs|m|199
tests/phase01.mjs|T|9
tests/phase01.mjs|l|9, 12, 13, 169, 314, 608
tests/phase01.mjs|a|10, 11, 42, 51, 56, 496, 502
tests/phase01.mjs|b|10, 11, 32, 56, 136, 147, 616, 628, 638, 648, 660, 804
tests/phase01.mjs|p|12
tests/phase01.mjs|W|15
tests/phase01.mjs|v|17
tests/phase01.mjs|s|22, 105, 105, 105, 106, 316, 411, 411
tests/phase01.mjs|n|23, 31, 50, 80, 89, 106, 106, 107, 107, 112, 113, 113, 120, 148, 226, 266, 268, 285, 286, 366, 711, 818, 818
tests/phase01.mjs|e|24, 31, 33, 48, 50, 51, 52, 53, 54, 176, 254
tests/phase01.mjs|t|38, 39, 129, 490, 556, 689, 811, 811, 832
tests/phase01.mjs|r|38, 48, 411, 746, 804, 826
tests/phase01.mjs|o|40, 51, 53, 124, 144, 150, 399, 681, 726
tests/phase01.mjs|q|49, 147, 168, 180, 344, 388, 528
tests/phase01.mjs|d|52, 53, 95, 153, 154, 154, 154
tests/phase01.mjs|f|54, 90, 111
tests/phase01.mjs|m|103, 133, 133, 685
tests/phase01.mjs|c|411, 419, 438, 471, 484
tests/phase01.mjs|w|490
tests/phase2-plan.mjs|S|10
tests/phase2-plan.mjs|v|11, 33
tests/phase2-plan.mjs|p|12
tests/phase2-plan.mjs|l|12, 93
tests/phase2-plan.mjs|q|14, 58, 71, 90, 90, 104
tests/phase2-plan.mjs|d|15, 15, 15
tests/phase2-plan.mjs|m|15
tests/phase2-plan.mjs|n|16, 33, 35, 40, 59, 74
tests/phase2-plan.mjs|f|16
tests/phase2-plan.mjs|s|17, 17, 17, 59, 62
tests/phase2-plan.mjs|t|23, 91, 98
tests/phase2-plan.mjs|B|33
tests/phase2-plan.mjs|r|47
tests/phase2-plan.mjs|c|58
tests/phase2-plan.mjs|g|62
tests/phase2-plan.mjs|b|72
tests/phase2-shop.mjs|W|7
tests/phase2-shop.mjs|s|7
tests/phase2-shop.mjs|m|7, 12
tests/phase2-shop.mjs|n|7, 9, 13, 16, 16, 23
tests/phase2-shop.mjs|r|8, 16, 16, 16, 20, 25
tests/phase2-shop.mjs|q|10
tests/phase2-shop.mjs|d|12, 12, 12
tests/phase2-shop.mjs|f|13
tests/phase2-shop.mjs|t|17, 23
tests/phase2-supply.mjs|a|9, 20, 49, 49
tests/phase2-supply.mjs|b|9, 20, 49
tests/phase2-supply.mjs|W|10
tests/phase2-supply.mjs|s|11, 18, 19, 53
tests/phase2-supply.mjs|n|13, 14, 17, 32, 49, 51, 53, 55
tests/phase2-supply.mjs|e|13, 14, 17, 48, 49, 49, 49, 49, 75
tests/phase2-supply.mjs|f|15, 49, 51, 55
tests/phase2-supply.mjs|q|16, 16, 49
tests/phase2-supply.mjs|o|22, 43, 44, 45, 49, 57
tests/phase2-supply.mjs|t|28, 47, 51, 58, 61, 64, 67, 68, 69, 71
tests/phase2-supply.mjs|g|28, 48, 59
tests/phase2-supply.mjs|d|41, 49, 49, 50, 50, 50, 57
tests/phase2-supply.mjs|p|44, 45, 57
tests/phase2-supply.mjs|r|49, 66
tests/phase2-supply.mjs|m|50, 57, 57
tests/phase3.mjs|e|8
tests/phase3.mjs|B|15
tests/phase3.mjs|r|18, 69
tests/phase3.mjs|b|25, 167, 173, 218, 253
tests/phase3.mjs|p|31, 219, 261
tests/phase3.mjs|o|37, 80, 108, 182, 243
tests/phase3.mjs|l|57, 283, 283
tests/phase3.mjs|t|76, 103, 157, 179
tests/phase3.mjs|q|123, 248
tests/phase3.mjs|f|140, 224
tests/phase3.mjs|s|225
tests/phase3.mjs|m|226
tests/phase3_world.mjs|t|8, 30, 32, 36, 45, 46, 47, 245, 271, 278, 303, 321, 325
tests/phase3_world.mjs|T|9
tests/phase3_world.mjs|l|9, 202, 206, 207, 208
tests/phase3_world.mjs|W|10
tests/phase3_world.mjs|a|12, 13, 85, 276, 285, 285, 329
tests/phase3_world.mjs|b|12, 13, 141, 285, 305, 305, 329
tests/phase3_world.mjs|s|19, 37, 207, 318, 318
tests/phase3_world.mjs|n|21, 29, 77, 246, 285, 306, 310, 310, 311, 319, 319, 320, 320, 320, 348
tests/phase3_world.mjs|e|22, 30, 285, 285, 285, 285, 285, 298
tests/phase3_world.mjs|r|46, 67, 284
tests/phase3_world.mjs|g|66
tests/phase3_world.mjs|v|70
tests/phase3_world.mjs|o|95, 105, 118, 121, 130, 156, 175, 223, 264, 275, 285, 285, 298, 307, 322, 322, 326
tests/phase3_world.mjs|p|109, 206
tests/phase3_world.mjs|d|149, 280, 285, 285, 312, 312, 312, 322, 322, 326
tests/phase3_world.mjs|q|285
tests/phase3_world.mjs|f|285, 306, 309
tests/phase3_world.mjs|m|324
tests/phase4-planner.mjs|W|5
tests/phase4-planner.mjs|s|6, 9, 10, 18, 27, 36, 52, 61, 62, 72
tests/phase4-planner.mjs|q|6
tests/phase4-planner.mjs|l|6, 27
tests/phase4-planner.mjs|o|6, 66
tests/phase4-planner.mjs|f|8, 13, 21, 33
tests/phase4-planner.mjs|v|9, 21
tests/phase4-planner.mjs|t|12, 51, 57
tests/phase4-planner.mjs|I|13
tests/phase4-planner.mjs|n|17, 18, 26, 32, 40
tests/phase4-planner.mjs|b|21, 30, 35, 41, 42, 43, 44, 45, 46, 49, 52, 53, 54, 55, 56, 57, 58, 61, 66, 70, 71, 72, 73, 74
tests/phase4-planner.mjs|m|21, 22
tests/phase4-planner.mjs|e|22, 33
tests/phase4-planner.mjs|d|22, 22, 22
tests/phase4-planner.mjs|r|27, 38, 39, 42, 43, 51
tests/phase4-planner.mjs|p|36, 62, 63
tests/phase4-planner.mjs|a|49
tests/phase4-planner.mjs|c|49
tests/phase5-trade.mjs|V|5
tests/phase5-trade.mjs|O|8
tests/phase5-trade.mjs|C|20
tests/phase5-trade.mjs|l|22, 23, 137, 138, 139, 152, 157, 157, 166, 170, 173, 185, 190, 191, 198, 199, 200, 225, 309, 309, 309, 310, 317, 322, 328
tests/phase5-trade.mjs|f|23, 75, 77, 79, 101, 198, 201, 214
tests/phase5-trade.mjs|n|23, 23, 45, 46, 52, 62, 71, 76, 77, 79, 93, 121, 142, 149, 152, 188, 349
tests/phase5-trade.mjs|r|33, 36, 79, 104, 105, 288, 303, 328
tests/phase5-trade.mjs|h|34, 35, 208, 208
tests/phase5-trade.mjs|R|37
tests/phase5-trade.mjs|a|37, 43, 90, 117
tests/phase5-trade.mjs|t|37, 90, 95, 154, 168, 196, 198, 201
tests/phase5-trade.mjs|P|42
tests/phase5-trade.mjs|b|43, 73, 74, 75, 98, 111, 117, 158, 167, 168, 189, 203, 208, 208, 210, 217, 218, 219, 224, 226, 227, 229, 233, 272, 297, 303, 308, 318, 320, 328, 336, 338
tests/phase5-trade.mjs|p|44, 48, 49, 50, 57, 61, 62, 63, 64, 70, 71, 73, 75, 76, 82, 97, 111, 115, 116, 118, 124, 127, 132, 133, 144, 146, 147, 149, 151, 152, 153, 158, 162, 166, 167, 168, 186, 188, 189, 190, 192, 196, 197, 200, 203, 204, 208, 214, 221, 232, 234, 235, 236, 272, 286, 303, 308, 310, 314, 315, 316, 320, 328, 330, 336, 340, 350, 357
tests/phase5-trade.mjs|e|45, 101, 112, 117, 119
tests/phase5-trade.mjs|d|46, 79, 88, 93, 99, 99, 99, 99, 104, 105, 151, 166, 167, 171, 182, 189, 198, 200, 204, 208, 228, 308, 314, 315, 316, 328, 328, 340
tests/phase5-trade.mjs|s|47, 51, 62, 154, 158, 168, 171, 172, 174, 175, 177, 186, 189, 195, 196, 317
tests/phase5-trade.mjs|q|48, 50, 56, 57, 64, 70, 78, 79, 79, 79, 79, 147, 153, 171, 176, 210, 236, 336, 351
tests/phase5-trade.mjs|o|62, 79, 88, 96, 134, 135, 135, 135, 172, 188
tests/phase5-trade.mjs|m|89, 93, 100, 115, 186
tests/phase5-trade.mjs|v|91, 271, 288
tests/phase5-trade.mjs|c|93, 93
tests/phase5-trade.mjs|W|95
tests/phase5-trade.mjs|A|135
tests/phase5-trade.mjs|B|135
tests/phase5-trade.mjs|D|135
tests/phase5-trade.mjs|_|176, 345
tests/phase5-trade.mjs|g|186
tests/phase5-trade.mjs|w|198
tests/phase7.mjs|T|9
tests/phase7.mjs|l|9, 12, 13, 168
tests/phase7.mjs|a|10, 11, 42, 51, 56, 224
tests/phase7.mjs|b|10, 11, 32, 56, 135, 146, 225
tests/phase7.mjs|p|12, 236
tests/phase7.mjs|W|15
tests/phase7.mjs|v|17
tests/phase7.mjs|s|22, 104, 104, 104, 105, 191
tests/phase7.mjs|n|23, 31, 50, 80, 89, 105, 105, 106, 106, 111, 112, 112, 119, 147
tests/phase7.mjs|e|24, 31, 33, 48, 50, 51, 52, 53, 54, 175
tests/phase7.mjs|t|38, 39, 128
tests/phase7.mjs|r|38, 48
tests/phase7.mjs|o|40, 51, 53, 123, 143, 149, 186, 187
tests/phase7.mjs|q|49, 146, 167, 188, 192
tests/phase7.mjs|d|52, 53, 94, 152, 153, 153, 153
tests/phase7.mjs|f|54, 90, 110
tests/phase7.mjs|m|102, 132, 132
tests/phase7.mjs|c|226, 237
tests/r10-qm-stock.mjs|o|16
tests/r10-qm-stock.mjs|b|20, 26, 35, 40, 68, 77
tests/r10-qm-stock.mjs|p|53
tests/r11-review-a1.mjs|o|16
tests/r11-review-a1.mjs|b|25, 36, 44, 53, 58, 66, 100, 109, 113, 131
tests/r11-review-a1.mjs|_|64
tests/r11-review-a1.mjs|p|81, 82, 83, 85
tests/r11-review-a1.mjs|v|90
tests/r11-review-a1.mjs|c|91
tests/r11-review-a1.mjs|d|113, 113, 131, 131
tests/r11-review-a1.mjs|q|113
tests/r11-review-a1.mjs|e|136
tests/r12-recheck-a1.mjs|d|15, 15
tests/r12-recheck-a1.mjs|o|16, 121
tests/r12-recheck-a1.mjs|v|22
tests/r12-recheck-a1.mjs|c|23
tests/r12-recheck-a1.mjs|b|38, 78, 83, 92, 99, 106, 113, 118
tests/r12-recheck-a1.mjs|q|40, 67, 121
tests/r12-recheck-a1.mjs|p|40, 40, 40, 42, 55, 77, 79, 80
tests/r12-recheck-a1.mjs|r|41, 83
tests/r12-recheck-a1.mjs|n|44
tests/r12-recheck-a1.mjs|h|49, 54, 59, 64, 70
tests/r12-recheck-a1.mjs|a|67
tests/r12-recheck-a1.mjs|g|72
tests/r12-recheck-a1.mjs|t|77
tests/r12-recheck-a1.mjs|s|83
tests/r12-recheck-a1.mjs|f|94
tests/r12-recheck-a1.mjs|l|121
tests/r13-recheck2-a1.mjs|o|15
tests/r13-recheck2-a1.mjs|d|15, 15
tests/r13-recheck2-a1.mjs|b|23, 75, 89
tests/r13-recheck2-a1.mjs|q|24
tests/r13-recheck2-a1.mjs|t|24, 27
tests/r13-recheck2-a1.mjs|p|24
tests/r14-fleet-logs.mjs|m|17, 18, 23
tests/r14-fleet-logs.mjs|v|17, 18
tests/r14-fleet-logs.mjs|n|23, 54
tests/r14-fleet-logs.mjs|q|23
tests/r14-fleet-logs.mjs|s|24, 42
tests/r14-fleet-logs.mjs|r|26, 26, 31, 31, 35, 65
tests/r14-fleet-logs.mjs|b|45, 52, 61
tests/r14-fleet-logs.mjs|p|60, 64
tests/r14-fleet-logs.mjs|t|60
tests/r14-fleet-logs.mjs|d|61, 61
tests/r15-qm-shops.mjs|m|16
tests/r15-qm-shops.mjs|v|16
tests/r15-qm-shops.mjs|o|18
tests/r15-qm-shops.mjs|d|18, 18, 25
tests/r15-qm-shops.mjs|s|21, 21, 56, 58
tests/r15-qm-shops.mjs|C|25
tests/r15-qm-shops.mjs|f|25, 28
tests/r15-qm-shops.mjs|p|25, 28
tests/r15-qm-shops.mjs|l|27, 28, 32, 34
tests/r15-qm-shops.mjs|b|40, 45, 53, 58, 64, 77, 91
tests/r15-qm-shops.mjs|r|56
tests/r15-qm-shops.mjs|c|60
tests/r15-qm-shops.mjs|q|67
tests/r15-qm-shops.mjs|e|67, 95
tests/r15-qm-shops.mjs|n|87
tests/r16-drop-hunt.mjs|s|9
tests/r16-drop-hunt.mjs|m|13
tests/r16-drop-hunt.mjs|v|13
tests/r16-drop-hunt.mjs|o|16, 17, 44, 49, 53, 55
tests/r16-drop-hunt.mjs|b|18, 29, 53, 58, 64, 68, 79, 86, 94
tests/r16-drop-hunt.mjs|_|21
tests/r16-drop-hunt.mjs|t|70
tests/r16-drop-hunt.mjs|r|74
tests/r16-drop-hunt.mjs|l|74
tests/r16-drop-hunt.mjs|a|79
tests/r17-amulet-order.mjs|m|11, 37, 47
tests/r17-amulet-order.mjs|v|11
tests/r17-amulet-order.mjs|o|13, 14, 36, 39
tests/r17-amulet-order.mjs|b|16, 25, 30, 36, 39, 46, 52, 56
tests/r17-amulet-order.mjs|q|47
tests/r17-amulet-order.mjs|c|58
tests/r17-amulet-order.mjs|s|64
tests/r18-mountain.mjs|s|9
tests/r18-mountain.mjs|n|19
tests/r18-mountain.mjs|a|19
tests/r18-mountain.mjs|b|19, 24
tests/r19-supply-policy.mjs|v|10
tests/r19-supply-policy.mjs|o|20, 21, 59, 74, 109, 126
tests/r19-supply-policy.mjs|d|20, 20, 20, 99
tests/r19-supply-policy.mjs|m|23
tests/r19-supply-policy.mjs|b|27, 37, 47, 55, 62, 66, 75, 82, 90, 93, 96, 112, 116, 128, 146, 151, 154
tests/r19-supply-policy.mjs|s|49, 112
tests/r19-supply-policy.mjs|q|74, 131, 137, 140, 157, 161
tests/r19-supply-policy.mjs|p|81, 128
tests/r19-supply-policy.mjs|n|81
tests/r19-supply-policy.mjs|c|98
tests/r19-supply-policy.mjs|t|102
tests/r19-supply-policy.mjs|w|118
tests/r19-supply-policy.mjs|A|131, 137, 157, 161
tests/r19-supply-policy.mjs|B|131, 140
tests/r19-supply-policy.mjs|r|158
tests/r20-trade-ledger.mjs|v|7, 11
tests/r20-trade-ledger.mjs|s|9, 16
tests/r20-trade-ledger.mjs|m|11, 14
tests/r20-trade-ledger.mjs|b|16, 20, 23, 30, 33, 43, 50, 55, 58, 62, 67, 71
tests/r20-trade-ledger.mjs|o|17
tests/r20-trade-ledger.mjs|c|44, 74
tests/r20-trade-ledger.mjs|d|46
tests/r20-trade-ledger.mjs|e|47
tests/r20-trade-ledger.mjs|r|51, 68
tests/r20-trade-ledger.mjs|a|67
tests/r20-trade-ledger.mjs|q|68
tests/r21-orders.mjs|p|8, 23, 55
tests/r21-orders.mjs|v|8
tests/r21-orders.mjs|o|11, 20
tests/r21-orders.mjs|m|11, 20
tests/r21-orders.mjs|b|14, 29, 36, 41, 42, 47, 59
tests/r21-orders.mjs|s|21, 24, 55
tests/r21-orders.mjs|q|36, 47
tests/r22-readiness.mjs|p|8, 62, 69
tests/r22-readiness.mjs|v|8
tests/r22-readiness.mjs|o|10, 57
tests/r22-readiness.mjs|m|10
tests/r22-readiness.mjs|b|13, 18, 22, 24, 31, 37, 41, 44, 56, 62, 69, 74
tests/r22-readiness.mjs|c|34
tests/r22-readiness.mjs|q|41, 73
tests/r22-readiness.mjs|f|41, 73
tests/r22-readiness.mjs|g|41, 41
tests/r22-readiness.mjs|n|41, 42
tests/r22-readiness.mjs|a|41
tests/r22-readiness.mjs|t|62, 69
tests/r23-storage-read.mjs|v|7, 11, 88
tests/r23-storage-read.mjs|s|9, 16
tests/r23-storage-read.mjs|m|11, 14, 90
tests/r23-storage-read.mjs|b|16, 20, 30, 43, 55, 62, 70, 79, 84, 93, 99, 104, 109, 116, 121, 128, 131, 136, 143, 147
tests/r23-storage-read.mjs|o|17, 89, 135, 139, 147, 148
tests/r23-storage-read.mjs|t|34, 35, 36, 47, 47, 52, 110
tests/r23-storage-read.mjs|l|59, 59
tests/r23-storage-read.mjs|c|63, 85, 137
tests/r23-storage-read.mjs|d|64
tests/r23-storage-read.mjs|a|76, 114
tests/r23-storage-read.mjs|p|96
tests/r23-storage-read.mjs|f|100
tests/r23-storage-read.mjs|n|101
tests/r23-storage-read.mjs|e|122
tests/r24-fight-kit.mjs|p|7, 7, 9, 9, 11
tests/r24-fight-kit.mjs|n|9, 10, 25
tests/r24-fight-kit.mjs|w|10, 23, 29, 47, 68
tests/r24-fight-kit.mjs|f|10, 49
tests/r24-fight-kit.mjs|v|11
tests/r24-fight-kit.mjs|o|14, 18, 20, 36, 66, 80
tests/r24-fight-kit.mjs|m|14
tests/r24-fight-kit.mjs|d|14, 14, 14
tests/r24-fight-kit.mjs|e|15, 16, 80
tests/r24-fight-kit.mjs|b|23, 28, 32, 36, 40, 44, 47, 53, 59, 62, 66, 68, 75, 80
tests/r24-fight-kit.mjs|a|25
tests/r24-fight-kit.mjs|l|28
tests/r24-fight-kit.mjs|t|80
tests/r25-gnome-pipe.mjs|W|6
tests/r25-gnome-pipe.mjs|q|9
tests/r25-gnome-pipe.mjs|f|9, 9, 14, 34
tests/r25-gnome-pipe.mjs|e|9, 53
tests/r25-gnome-pipe.mjs|p|13, 13, 13, 24, 24, 31, 37, 46, 57, 59, 62, 63, 63, 66, 69, 72, 75, 78, 83, 83, 86, 96
tests/r25-gnome-pipe.mjs|l|13
tests/r25-gnome-pipe.mjs|d|14, 43
tests/r25-gnome-pipe.mjs|n|14
tests/r25-gnome-pipe.mjs|m|17, 21, 86
tests/r25-gnome-pipe.mjs|v|17
tests/r25-gnome-pipe.mjs|w|32, 57, 59, 62, 66, 69, 72, 75, 78, 82, 94, 96
tests/r25-gnome-pipe.mjs|a|37, 79, 79
tests/r25-gnome-pipe.mjs|b|37, 46, 79, 79, 91
tests/r25-gnome-pipe.mjs|t|86
tests/r25-gnome-pipe.mjs|o|94
tests/r28-wilderness.mjs|o|6, 7, 7, 10
tests/r28-wilderness.mjs|d|7, 7
tests/r28-wilderness.mjs|A|8
tests/r29-delivery-joined.mjs|v|7, 10
tests/r29-delivery-joined.mjs|p|10
tests/r29-delivery-joined.mjs|s|13
tests/r29-delivery-joined.mjs|m|17
tests/r29-delivery-joined.mjs|q|18, 18, 22, 26
tests/r29-delivery-joined.mjs|r|18
tests/r29-delivery-joined.mjs|b|25
tests/r29-delivery-joined.mjs|o|25
tests/r31-handoffs.mjs|p|8, 104, 108, 153
tests/r31-handoffs.mjs|v|8
tests/r31-handoffs.mjs|d|10
tests/r31-handoffs.mjs|m|10, 89, 104
tests/r31-handoffs.mjs|b|15, 18, 23, 30, 34, 37, 44, 47, 58, 66, 89, 91, 130, 134, 138, 141, 146, 153
tests/r31-handoffs.mjs|s|38, 44, 47, 68, 146
tests/r31-handoffs.mjs|r|67
tests/r31-handoffs.mjs|n|68, 70, 104
tests/r31-handoffs.mjs|_|82
tests/r31-handoffs.mjs|t|128, 141
tests/r31-handoffs.mjs|f|128
tests/r31-handoffs.mjs|w|141
tests/r31-handoffs.mjs|a|146
tests/r32-bank-list.mjs|t|7, 9, 10
tests/r32-bank-list.mjs|v|8, 13
tests/r32-bank-list.mjs|a|9, 27
tests/r32-bank-list.mjs|b|9, 10, 13, 19, 27
tests/r32-bank-list.mjs|n|12
tests/r32-bank-list.mjs|e|18, 23
tests/r32-bank-list.mjs|C|29
tests/r32-bank-list.mjs|l|31, 32
tests/r32-bank-list.mjs|h|32
tests/r32-bank-list.mjs|m|33
tests/r33-account-plan.mjs|p|62, 73, 104, 114
tests/r33-account-plan.mjs|c|77, 117, 197
tests/r33-account-plan.mjs|t|105, 139
tests/r33-account-plan.mjs|r|126, 170
tests/r33-account-plan.mjs|q|159, 192
tests/r33-account-plan.mjs|a|173, 187
tests/r33-account-plan.mjs|b|173, 187
tests/r34-shadow-plan-stock.mjs|q|18
tests/r34-shadow-plan-stock.mjs|_|25, 25, 25
tests/r34-shadow-plan-stock.mjs|v|25, 25, 25
tests/r34-shadow-plan-stock.mjs|m|26, 41
tests/r34-shadow-plan-stock.mjs|s|30
tests/r35-qm-shop-memory.mjs|s|11, 12, 14
tests/r35-qm-shop-memory.mjs|f|16
tests/r35-qm-shop-memory.mjs|o|23
tests/r35-qm-shop-memory.mjs|_|24, 24, 33
tests/r35-qm-shop-memory.mjs|d|24, 24
tests/r35-qm-shop-memory.mjs|m|25
tests/r35-qm-shop-memory.mjs|w|26
tests/r35-qm-shop-memory.mjs|e|26
tests/r35-qm-shop-memory.mjs|b|30, 55, 61, 77, 87, 93, 101, 107
tests/r35-qm-shop-memory.mjs|t|36
tests/r36-shop-list.mjs|v|11, 37
tests/r36-shop-list.mjs|t|12
tests/r36-shop-list.mjs|r|21, 24, 25
tests/r36-shop-list.mjs|b|21
tests/r36-shop-list.mjs|m|44
tests/r36-shop-list.mjs|g|66, 67
tests/r36-shop-list.mjs|s|77
tests/r37-shop-entry.mjs|s|9
tests/r37-shop-entry.mjs|m|15, 17
tests/r37-shop-entry.mjs|v|15, 17
tests/r37-shop-entry.mjs|q|23, 73
tests/r37-shop-entry.mjs|_|25
tests/r37-shop-entry.mjs|e|25
tests/r37-shop-entry.mjs|r|53
tests/r37-shop-entry.mjs|t|94
tests/r38-shop-unlocks.mjs|s|12
tests/r38-shop-unlocks.mjs|o|23
tests/r38-shop-unlocks.mjs|m|24
tests/r38-shop-unlocks.mjs|_|24, 83, 83
tests/r38-shop-unlocks.mjs|e|24
tests/r38-shop-unlocks.mjs|b|29, 30, 33, 42, 50, 57, 65, 82
tests/r38-shop-unlocks.mjs|l|29
tests/r38-shop-unlocks.mjs|c|59
tests/r38-shop-unlocks.mjs|d|60, 83, 83
tests/r38-shop-unlocks.mjs|q|68
tests/r39-guild-shilo-shops.mjs|m|17
tests/r39-guild-shilo-shops.mjs|v|17
tests/r39-guild-shilo-shops.mjs|q|22
tests/r39-guild-shilo-shops.mjs|l|23, 69, 76, 78, 85, 85
tests/r39-guild-shilo-shops.mjs|a|23
tests/r39-guild-shilo-shops.mjs|b|23, 57
tests/r39-guild-shilo-shops.mjs|C|63
tests/r39-guild-shilo-shops.mjs|f|64, 64, 67
tests/r39-guild-shilo-shops.mjs|p|67
tests/r4-settlement.mjs|n|7
tests/r4-settlement.mjs|a|13
tests/r4-settlement.mjs|b|13
tests/r4-settlement.mjs|f|35, 44, 52, 70, 78, 92, 101
tests/r4-settlement.mjs|t|35, 67, 68
tests/r40-shop-trip.mjs|s|13, 14, 16, 34, 64, 64, 68, 77, 83, 84, 90, 96, 110, 122, 129, 138
tests/r40-shop-trip.mjs|f|18, 159
tests/r40-shop-trip.mjs|o|25, 33, 62
tests/r40-shop-trip.mjs|_|26, 26, 105
tests/r40-shop-trip.mjs|d|26, 26
tests/r40-shop-trip.mjs|m|27
tests/r40-shop-trip.mjs|w|29, 33, 62
tests/r40-shop-trip.mjs|e|29, 34, 47, 52, 88, 91, 126, 132, 143, 146, 146
tests/r40-shop-trip.mjs|b|32, 44, 105, 110, 115, 122, 129, 142
tests/r40-shop-trip.mjs|l|59, 161, 167, 168, 176, 176
tests/r40-shop-trip.mjs|t|63, 64, 152
tests/r40-shop-trip.mjs|a|65, 81, 105
tests/r40-shop-trip.mjs|c|65, 81
tests/r40-shop-trip.mjs|q|67
tests/r40-shop-trip.mjs|C|157
tests/r40-shop-trip.mjs|p|159
tests/r40-shop-trip.mjs|g|171, 177
tests/r40-shop-trip.mjs|n|172, 175
tests/r41-shop-orders.mjs|s|10, 11, 51, 91, 123
tests/r41-shop-orders.mjs|f|15
tests/r41-shop-orders.mjs|v|17
tests/r41-shop-orders.mjs|o|26, 32, 33, 61, 122, 124
tests/r41-shop-orders.mjs|d|27, 27, 27
tests/r41-shop-orders.mjs|m|29
tests/r41-shop-orders.mjs|w|30
tests/r41-shop-orders.mjs|e|30
tests/r41-shop-orders.mjs|b|35, 49, 72, 86, 96, 105, 111, 128, 137, 146, 154, 162
tests/r41-shop-orders.mjs|p|37, 87, 89, 96, 106
tests/r41-shop-orders.mjs|g|100
tests/r41-shop-orders.mjs|c|147, 165
tests/r42-unlock-advice.mjs|v|12
tests/r42-unlock-advice.mjs|s|20, 33
tests/r42-unlock-advice.mjs|q|23, 33, 38
tests/r42-unlock-advice.mjs|o|26, 27, 33
tests/r42-unlock-advice.mjs|d|28, 28, 28
tests/r42-unlock-advice.mjs|p|28, 31
tests/r42-unlock-advice.mjs|m|28
tests/r42-unlock-advice.mjs|w|28, 97
tests/r42-unlock-advice.mjs|e|28
tests/r42-unlock-advice.mjs|u|61, 82
tests/r42-unlock-advice.mjs|b|80, 87, 97
tests/r43-zanaris.mjs|a|8
tests/r43-zanaris.mjs|b|8, 34, 40, 50, 57, 62, 67, 71, 80
tests/r43-zanaris.mjs|r|9
tests/r43-zanaris.mjs|q|9, 85
tests/r43-zanaris.mjs|f|9, 17, 90
tests/r43-zanaris.mjs|n|9, 15, 16, 16
tests/r43-zanaris.mjs|l|9, 9
tests/r43-zanaris.mjs|t|9, 24, 28
tests/r43-zanaris.mjs|d|9, 27, 27, 27
tests/r43-zanaris.mjs|p|16, 16
tests/r43-zanaris.mjs|v|19
tests/r43-zanaris.mjs|o|26, 71, 76
tests/r43-zanaris.mjs|m|27
tests/r43-zanaris.mjs|w|28, 30
tests/r43-zanaris.mjs|e|28, 30
tests/r44-log-buttons.mjs|t|10, 11, 80, 112, 269
tests/r44-log-buttons.mjs|f|10, 18, 20, 368
tests/r44-log-buttons.mjs|o|12, 82, 110, 131, 186, 218, 247, 402
tests/r44-log-buttons.mjs|e|14
tests/r44-log-buttons.mjs|q|18
tests/r44-log-buttons.mjs|w|18
tests/r44-log-buttons.mjs|d|22, 22, 112
tests/r44-log-buttons.mjs|c|44, 76, 84, 91, 96, 105
tests/r44-log-buttons.mjs|s|80, 80, 86, 91
tests/r44-log-buttons.mjs|b|85, 91, 98, 102, 106, 107, 229
tests/r44-log-buttons.mjs|r|96, 114, 116
tests/r44-log-buttons.mjs|a|100, 144, 207
tests/r44-log-buttons.mjs|m|111
tests/r44-log-buttons.mjs|n|144, 250
tests/r44-log-buttons.mjs|l|232, 240
tests/r44-log-buttons.mjs|T|337, 351
tests/r44-log-buttons.mjs|g|413, 419, 421
tests/r44-open-trades.mjs|T|7
tests/r44-open-trades.mjs|s|10
tests/r44-open-trades.mjs|q|19
tests/r44-open-trades.mjs|n|21
tests/r44-open-trades.mjs|f|21
tests/r44-open-trades.mjs|b|31, 41, 53, 71, 78, 87, 103
tests/r44-open-trades.mjs|m|31
tests/r44-open-trades.mjs|d|32, 32, 32
tests/r44-open-trades.mjs|l|49, 83
tests/r46-round-endings.mjs|t|11, 20, 23
tests/r46-round-endings.mjs|f|11
tests/r46-round-endings.mjs|o|16
tests/r46-round-endings.mjs|b|18, 32, 35, 39, 45, 50, 56, 61, 65, 71, 77, 82, 87
tests/r46-round-endings.mjs|_|19, 19
tests/r46-round-endings.mjs|d|19, 19
tests/r46-round-endings.mjs|m|20
tests/r46-round-endings.mjs|p|20
tests/r46-round-endings.mjs|w|22
tests/r46-round-endings.mjs|e|22, 84
tests/r46-round-endings.mjs|l|67
tests/r46-round-endings.mjs|q|80
tests/r47-unclear-trades.mjs|v|7, 11
tests/r47-unclear-trades.mjs|s|9, 16
tests/r47-unclear-trades.mjs|m|11, 14
tests/r47-unclear-trades.mjs|b|16, 20, 23, 25, 28, 33, 34, 37, 40, 48, 51
tests/r47-unclear-trades.mjs|o|17, 23, 32
tests/r47-unclear-trades.mjs|H|21
tests/r47-unclear-trades.mjs|l|43
tests/r47-unclear-trades.mjs|c|45
tests/r48-haul.mjs|f|11, 12
tests/r48-haul.mjs|t|12, 40
tests/r48-haul.mjs|o|18
tests/r48-haul.mjs|b|37, 44, 47, 51, 55
tests/r48-haul.mjs|_|37, 37
tests/r48-haul.mjs|d|37, 37
tests/r48-haul.mjs|w|38
tests/r48-haul.mjs|e|38
tests/r49-shop-coins.mjs|s|7, 23, 39, 52, 56, 60, 62, 71, 71, 72
tests/r49-shop-coins.mjs|g|9, 12, 13
tests/r49-shop-coins.mjs|t|17, 30
tests/r49-shop-coins.mjs|f|17
tests/r49-shop-coins.mjs|o|24, 26
tests/r49-shop-coins.mjs|b|28, 38, 42, 46, 51, 56, 60, 66, 70, 77
tests/r49-shop-coins.mjs|_|28, 28
tests/r49-shop-coins.mjs|d|28, 28
tests/r49-shop-coins.mjs|m|28
tests/r49-shop-coins.mjs|w|30
tests/r49-shop-coins.mjs|e|30
tests/r49-shop-coins.mjs|l|57
tests/r5-navigation.mjs|_|15, 25, 25
tests/r5-navigation.mjs|f|16
tests/r5-navigation.mjs|e|24
tests/r5-navigation.mjs|v|25, 25
tests/r5-navigation.mjs|b|57, 90, 96, 101
tests/r5-navigation.mjs|q|102
tests/r5-navigation.mjs|t|110
tests/r50-qm-senders.mjs|v|8
tests/r50-qm-senders.mjs|f|12
tests/r50-qm-senders.mjs|o|17, 18, 25, 63, 80
tests/r50-qm-senders.mjs|p|21, 26
tests/r50-qm-senders.mjs|d|22, 22, 22
tests/r50-qm-senders.mjs|_|22, 22
tests/r50-qm-senders.mjs|m|23
tests/r50-qm-senders.mjs|w|23
tests/r50-qm-senders.mjs|e|23
tests/r50-qm-senders.mjs|b|27, 34, 48, 55, 59, 66, 75, 81
tests/r50-qm-senders.mjs|c|76
tests/r50-qm-senders.mjs|r|81
tests/r6-sites.mjs|s|13, 32
tests/r6-sites.mjs|b|16, 31, 33, 33, 41, 42, 46, 47, 49, 50, 54, 55, 58, 66, 88
tests/r6-sites.mjs|p|20
tests/r6-sites.mjs|m|31
tests/r6-sites.mjs|t|33
tests/r6-sites.mjs|_|40, 45, 53, 58
tests/r6-sites.mjs|a|42, 66, 71, 77, 88
tests/r6-sites.mjs|n|81
tests/r9-live-fixes.mjs|n|22, 23, 37
tests/r9-live-fixes.mjs|r|29, 30, 30, 35, 176
tests/r9-live-fixes.mjs|t|30, 36, 170, 193, 193
tests/r9-live-fixes.mjs|a|35
tests/r9-live-fixes.mjs|b|35, 80, 97
tests/r9-live-fixes.mjs|v|42
tests/r9-live-fixes.mjs|s|48
tests/r9-live-fixes.mjs|e|69, 133
tests/r9-live-fixes.mjs|q|174
tests/r9-tunnel.mjs|a|12
tests/r9-tunnel.mjs|b|12, 37, 45
tests/r9-tunnel.mjs|r|12, 13
tests/r9-tunnel.mjs|n|13, 22
tests/r9-tunnel.mjs|l|13, 13
tests/r9-tunnel.mjs|t|13, 14, 21
tests/r9-tunnel.mjs|v|16

## Numeric bit operations

File|Line|Excerpt
---|---|---
scripts/check-all.mjs|28|1 &lt;&lt; 28
tests/phase5-trade.mjs|37|a + 0x6D2B79F5 \| 0
tests/phase5-trade.mjs|37|a ^ a >>> 15
tests/phase5-trade.mjs|37|a >>> 15
tests/phase5-trade.mjs|37|t ^ t >>> 7
tests/phase5-trade.mjs|37|t >>> 7
tests/phase5-trade.mjs|37|(t ^ t >>> 14) >>> 0
tests/phase5-trade.mjs|37|t ^ t >>> 14
tests/phase5-trade.mjs|37|t >>> 14
tests/r32-bank-list.mjs|32|t.x>>6
tests/r32-bank-list.mjs|32|t.z>>6
tests/r32-bank-list.mjs|33|t.x&63
tests/r32-bank-list.mjs|33|t.z&63
tests/r32-bank-list.mjs|34|+(m[4].match(/f(\d+)/)?.[1]??0)&1
tests/r33-account-plan.mjs|138|(seed + 0x6d2b79f5) \| 0
tests/r33-account-plan.mjs|139|seed ^ (seed >>> 15)
tests/r33-account-plan.mjs|139|seed >>> 15
tests/r33-account-plan.mjs|140|t ^ (t >>> 7)
tests/r33-account-plan.mjs|140|t >>> 7
tests/r33-account-plan.mjs|141|(t ^ (t >>> 14)) >>> 0
tests/r33-account-plan.mjs|141|t ^ (t >>> 14)
tests/r33-account-plan.mjs|141|t >>> 14
tests/r39-guild-shilo-shops.mjs|82|x >> 6
tests/r39-guild-shilo-shops.mjs|82|z >> 6
tests/r39-guild-shilo-shops.mjs|83|x & 63
tests/r39-guild-shilo-shops.mjs|83|z & 63

## Long regular expressions

File|Line|Excerpt
---|---|---
scripts/audit-2004.mjs|24|/3208\s*,\s*3220\|3382\s*,\s*3269\|2584\s*,\s*3420\|FQ_LUMBRIDGE_BANK/i
scripts/audit-2004.mjs|29|/"Trader Crewmember"\|Cassie.*"Iron kiteshield"\|Cassie.*"Steel kiteshield"\|Cassie.*"Mithril kiteshield"\|Horvik.*"Studded 
scripts/audit-2004.mjs|82|/function potion[\s\S]{0,260}reqQuest:\s*"druidic ritual"/
scripts/audit-2004.mjs|83|/var identify\s*=[\s\S]{0,180}reqQuest:\s*"druidic ritual"/
scripts/audit-2004.mjs|85|/"Cosmic runes".*reqQuests:\s*\["rune mysteries",\s*"lost city"\]/
scripts/audit-2004.mjs|93|/export function isKaramjaTile\(tile\)\s*\{([\s\S]*?)\n\}/
scripts/build-bundle.mjs|159|/^(?:async function\*?\|function\*?\|var\|let\|class)\s+([\w$]+)/gm
scripts/build-bundle.mjs|188|/Object\.assign\(\s*MaxPlanner\.prototype,([\s\S]*?)\);/
src/activities/combat/combatCannon.js|848|/(isn't\|is not) your cannon\|cannot construct more than one\|isn't enough space\|won't be happy\|can't set up a cannon\|too d
src/activities/skills/agility.js|44|/pay cap'?n izzy\|give cap'?n izzy\|you have already paid\|good luck in the arena/i
src/activities/skills/agility.js|56|/received an agility arena ticket\|get a ticket\|receive an agility arena ticket/i
src/activities/skills/agility.js|60|/already tagged\|tagged this pillar\|wait for the arrow\|tag the next/i
src/activities/skills/thievingFiremaking.js|387|/can'?t light a fire\|cannot light a fire\|already a fire/i
src/core/chatParsers.js|38|/^(?:(?:yellow\|red\|green\|cyan\|purple\|white\|flash\d\|glow\d\|wave\d?\|shake\|scroll\|slide):)+/i
src/core/chatParsers.js|43|/^(?:selling\|sell\|wts\|s)\s+(?:(\d[\d,.]*[km]?)\s+)?(.+?)(?:\s*(?:@\|-\|\bfor\b)?\s*(\d[\d,.]*[km]?)\s*(?:gp\|coins)?\s*(ea\|
src/core/chatParsers.js|45|/^(?:buying\|buy\|wtb\|b)\s+(?:(\d[\d,.]*[km]?)\s+)?(.+?)(?:\s*(?:@\|-\|\bfor\b)?\s*(\d[\d,.]*[km]?)\s*(?:gp\|coins)?\s*(ea\|ea
src/core/chatParsers.js|47|/^(?:trading\|prices\|market\|stock\|merch(?:ing)?)\s*:\s*/i
src/core/chatParsers.js|49|/^([a-z][a-z'()\-\s]+?)\s+(\d[\d,.]*[km]?)\s*-\s*(\d[\d,.]*[km]?)$/i
src/core/chatParsers.js|134|/\b(?:don'?t\|do not\|doesn'?t\|not\|can'?t\|cannot\|won'?t)\s+(?:sell\|trade\|carry\|deal in\|stock)\s*(?:any\s+)?['"]?([a-z][a-z
src/core/chatParsers.js|135|/\bunknown item\s*:?\s*['"]?([a-z][a-z0-9'()\-\s]{1,35})?['"]?/i
src/core/chatParsers.js|141|/\bonly\s+have\s+(\d[\d,.]*[km]?)(?:\s+x?\s*['"]?([a-z][a-z0-9'()\-\s]{1,35})['"]?)?/i
src/core/chatParsers.js|150|/\b(?:out of stock\|no stock\|none left\|0 in stock\|i'?m out of\|i am out of\|out of\|don'?t have any\|do not have any\|don'?t h
src/core/chatParsers.js|176|/\b(?:i'?ve\s+)?(?:got\|have)\s+your\s+(?:(\d[\d,.]*[km]?)\s*[x×]?\s+)?([a-z][a-z0-9'()\-\s]{1,40}?)(?=\s*(?:[.,!?]\|\btra
src/core/chatParsers.js|177|/\byour\s+(?:(\d[\d,.]*[km]?)\s*[x×]?\s+)?([a-z][a-z0-9'()\-\s]{1,40}?)\s+(?:is\|are)\s+ready\b/i
src/core/chatParsers.js|178|/\bready\s+with\s+(?:your\s+)?(?:(\d[\d,.]*[km]?)\s*[x×]?\s+)?([a-z][a-z0-9'()\-\s]{1,40}?)(?=\s*(?:[.,!?]\|\btrade\s+me\
src/core/chatParsers.js|224|/\b(\d[\d,.]*[km]?)\s*[x×]\s+([a-z][a-z'()\-\s]{1,40}?)\s*(?:=\|for\|is\|costs?\|:)\s*(\d[\d,.]*[km]?)\s*(?:gp\|coins)?(?:\s*
src/core/chatParsers.js|243|/([a-z][a-z'()\-\s]{1,40}?)\s*[x×]\s*(\d[\d,.]*[km]?)\s*=\s*(\d[\d,.]*[km]?)(?:\s*(?:gp\|coins))?/i
src/core/chatParsers.js|276|/(?:total\|cost\|price\|pay\|for\|=\|be\|is)\s*:?\s*(\d[\d,.]*[km]?)\s*(?:gp\|coins)\b/i
src/core/persistence.js|192|/^\s*(\d{3,5})\s*,\s*(\d{3,5})(?:\s*,\s*(\d{1,2}))?\s*$/
src/data/items.js|1057|/(\baxe$\|pickaxe$\|tinderbox\|hammer\|harpoon\|fishing rod\|fishing net\|lobster pot\|^knife$\|^chisel$\|^needle$)/i
src/data/items.js|1059|/(\baxe\b\|pickaxe\|tinderbox\|hammer\|harpoon\|fishing\|bait\|feather\|knife\|chisel\|needle\|thread\|shears\|staff\|\brune\b\|rune es
src/data/world.js|53|/trader crewmember\|trader stan\|culinaromancer\|charter\|void knight\|tzhaar-hur\|ali morrisane\|bandit duty free\|grand exchan
src/delegates/builtins.js|18|/^(?:stop button\|world switch\|logout\|reload script\|multibox\|stall guard)/i
src/delegates/builtins.js|732|/^(?:done\|finished\|complete\|completed\|sorted\|already sorted)\b/i
src/mesh/quartermaster/qmProduction.js|38|/leather\|hide\|wool\|flax\|clay\|gold bar\|silver bar\|gem\|sapphire\|emerald\|ruby\|diamond\|thread\|needle\|mould/i
src/mesh/quartermaster/qmProduction.js|45|/\b(ore\|coal\|bar\|logs\|essence\|clay\|wool\|flax\|feather\|hide\|leather\|bones)\b\|\brune$/i
src/services/navigation/boatBridge.js|602|/\b(rune\|dragon\|glory\|dueling\|games\|gauntlets\|crystal\|key\|clue\|casket\|cannon\|barcrawl)\b/i
src/services/navigation/navigation.js|26|/lumbridge\|port phasmatys\|grand exchange\|duel arena\|mage arena\|rogues'? den\|pest control\|burgh de rott\|warriors'? guild\|
tests/phase3.mjs|226|/try \{((?:[^{}]\|\{[^{}]*\}\|\{(?:[^{}]\|\{[^{}]*\})*\})*)\} catch(?: \((\w+)\))? \{([^}]*)\}/g
tests/phase3_world.mjs|220|/scimitar\|platelegs\|platebody\|chainbody\|\baxe\b\|staff\|sword\|bow\b\|helm\|shield/i
tests/r41-shop-orders.mjs|52|/Scavvo does not let me in - ok buys 1 x Rune platelegs/
tests/r42-unlock-advice.mjs|90|/unlock next: Alice for Scavvo's shop - still needs 4 more quest points \(28 of 32\)\. Opens Rune plate(legs\|skirt), .*f
tests/r43-zanaris.mjs|95|/if\(\$entering = false\) \{\s+if\(inv_total\(worn, dramen_staff\) > 0/
tests/r43-zanaris.mjs|96|/loc_coord = 0_50_149_22_52\) \{[^\n]*\r?\n\s+~climb_ladder\(0_50_49_1_33, true\)/
