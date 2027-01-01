# Control flow and exits

MaxPlanner 10.39.1 · sanitized main at 31fc1b449535657bbb00dc45f3ffe996682e3c6f

4341 return statements, 0 outside a function-like owner, 0 parser diagnostics. No orphaned return or associated module-load failure identified. Early returns inside test callbacks are legal but can mask a missing assertion (M3). The syntax check does not resolve arbitrary generated source.

## Why selected loops stop

- src/activities/combat/combatCannon.js:1274–1285 breaks without food or a slot increase. Each successful drop increases space under stable inventory. No new recovery change proposed.
- src/activities/utilities/shopAndTools.js:300–370 counts purchases, breaks after repeated failures and checks supplies. src/core/upkeep.js:192–254 and src/activities/skills/thievingFiremaking.js:154–176 check time. A deadline cannot interrupt a pending await.
- src/mesh/quartermaster/shopTrip.js:58–69 and 116–134 require strict improvement over finite routes with stable scores. These are not runaway loops. src/planner/engine.js:236–253 needs a usable recipe, consumes inputs and adds XP. Assumes sane quantities and gains.
- src/mesh/mesh.js:513,525,546–547 pairs heartbeat and storage subscription with cleanup. src/ui/logControls.js:24–35 pairs capture listeners. Host teardown still matters. src/MaxPlanner.js:306–307 depends on host listener ownership.
- src/core/playerControls.js:25–37 visits object identities once. src/mesh/quartermaster/qmProduction.js:532–571 limits recipe recursion by depth. src/services/navigation/navigation.js:403 changes destination to the shed and :662 disables further bridge bank fetch. Assumes valid geography. src/activities/skills/agility.js:435–468 shortens the unvisited list, then follows predecessors assuming a valid shortest-path tree.
- tests/phase-a.mjs:61 assumes backlog falls. src/mesh/mesh.js:1071–1086 splices up to 80 before dispatch. Continuous replenishment would defeat the test drain. tests/phase5-trade.mjs:117 adds a separate event budget. tests/r48-haul.mjs:44 advances its own clock. tests/phase3_world.mjs:306 assumes a finite duration. tests/phase4-planner.mjs:18 relies on the requested target being reachable. No unreachable fixture confirmed.

## Event and timer candidates

Path|Lines|Registration or callback
---|---|---
src/MaxPlanner.js|306|this.on("chat.message", (e) => this.hear(e.type, e.username, e.text))
src/MaxPlanner.js|307|this.on("varp.changed", () => this.onNativeQuestVarpChanged())
src/mesh/mesh.js|481|globalThis.addEventListener("storage", handler)
src/mesh/mesh.js|513|setInterval(() => this.meshBackgroundBeat(), MESH_BACKGROUND_BEAT_MS + 1000)
src/ui/logControls.js|28|globalThis.addEventListener(type, this.hear, true)
tests/phase01.mjs|44|o.on?.(op)
tests/phase3_world.mjs|276|o.on?.(real)
tests/phase7.mjs|44|o.on?.(op)

## 942 iteration sites

This is a syntax index, not a count of bugs. Headers are abbreviated. Callback loops, recursion and across-tick waits require separate review above and in the findings.

File|Lines|Enclosing function|Header|Mechanism
---|---|---|---|---
scripts/audit-2004.mjs|11–17|walk|for (const name of readdirSync(dir)) |Iterable or property set
scripts/audit-2004.mjs|48–65||for (const fp of files) |Iterable or property set
scripts/audit-2004.mjs|52–64||for (let i = 0; i &lt; lines.length; i++) |Counter or condition
scripts/audit-2004.mjs|54–63||for (const rule of RULES) |Iterable or property set
scripts/audit-2004.mjs|72–76||for (const entry of shopEntries) |Iterable or property set
scripts/audit-2004.mjs|80–89||for (const [label, pat] of [ ["Dart recipes gated behind The Tourist Trap", /F|Iterable or property set
scripts/audit-2004.mjs|122–125||for (const [label, pt] of MUST_BE_KARAMJA) |Iterable or property set
scripts/audit-2004.mjs|126–129||for (const [label, pt] of MUST_NOT_BE_KARAMJA) |Iterable or property set
scripts/build-bundle.mjs|159–163|&lt;callback>|for (const [, name] of code.matchAll(/^(?:async function\*?\|function\*?\|var\|le|Iterable or property set
scripts/build-bundle.mjs|166–169||for (const name of apiNames) |Iterable or property set
scripts/build-bundle.mjs|182–187||for (const [, names, rel] of maxPlannerSrc.matchAll(/^import \|Iterable or property set
scripts/build-bundle.mjs|183–186||for (const rawName of names.split(",").map((s) => s.trim())) |Iterable or property set
scripts/build-bundle.mjs|192–207||for (const [, mix] of assignMatch[1].matchAll(/(\w+Methods)/g)) |Iterable or property set
scripts/build-bundle.mjs|199–206||for (const ln of bodyMatch[1].split("\n")) |Iterable or property set
scripts/check-all.mjs|27–38||for (const [name, cmd, args, env = |Iterable or property set
scripts/source-hash.mjs|10–11|sourceHash|for (const file of [...files, "packages/rs2b0t-api/index.js"]) hash.update(`$|Iterable or property set
src/activities/combat/combatCannon.js|111–114|canWearCombatItem|for (const [sk, reqLvl] of Object.entries(entry.reqs)) |Iterable or property set
src/activities/combat/combatCannon.js|162–167|bestGearFor|for (const e of list) |Iterable or property set
src/activities/combat/combatCannon.js|188–226|planCombatShopUpgrade|for (const slot of shopOrder) |Iterable or property set
src/activities/combat/combatCannon.js|205–225|planCombatShopUpgrade|for (const |Iterable or property set
src/activities/combat/combatCannon.js|206–224|planCombatShopUpgrade|for (const cand of list) |Iterable or property set
src/activities/combat/combatCannon.js|232–238|hasCombatGearUpgradeAvailable|for (const slot of this.combatGearSlotOrder(style)) |Iterable or property set
src/activities/combat/combatCannon.js|257–266|prepareCombatGearAtBank|for (const slot of this.combatGearSlotOrder(style)) |Iterable or property set
src/activities/combat/combatCannon.js|274–304|equipGearList|for (const entry of toWear) |Iterable or property set
src/activities/combat/combatCannon.js|286–293|equipGearList|for (const op of ["Wield", "Wear", "Equip"]) |Iterable or property set
src/activities/combat/combatCannon.js|329–333|ensureDelegateCombatGear|for (const id of forceIds) |Iterable or property set
src/activities/combat/combatCannon.js|345–365|requestGear|for (const slot of ["weapon", "body", "legs", "helm", "shield"]) |Iterable or property set
src/activities/combat/combatCannon.js|348–364|requestGear|for (const e of COMBAT_MELEE_SLOTS[slot] ?? []) |Iterable or property set
src/activities/combat/combatCannon.js|385–386|takeTrainingKit|for (const |Iterable or property set
src/activities/combat/combatCannon.js|891–898|cannonBank|for (const part of CANNON.parts) |Iterable or property set
src/activities/combat/combatCannon.js|953–973|cannonBuild|for (const step of steps) |Iterable or property set
src/activities/combat/combatCannon.js|957–961|cannonBuild|for (const locName of step.locs) |Iterable or property set
src/activities/combat/combatCannon.js|1274–1285|makeCannonRoom|while (!this.hasCannonRoom()) |State or exit dependent
src/activities/combat/dropHunt.js|78–81|assignQmHunts|for (const p of peers) |Iterable or property set
src/activities/combat/dropHunt.js|83–87|assignQmHunts|for (const p of peers) |Iterable or property set
src/activities/combat/dropHunt.js|90–96|assignQmHunts|for (const p of peers) |Iterable or property set
src/activities/combat/dropHunt.js|296–302|leaveCampDungeonIfNeeded|for (let leg = 0; leg &lt; 16 && inside(); leg++) |Counter or condition
src/activities/combat/fightKit.js|26–29|wearAndCheck|for (const e of left) |Iterable or property set
src/activities/combat/pvmCamps.js|318–321|pvmCampExitWaterfall|for (let i = 0; i &lt; 4 && !barrel; i++) |Counter or condition
src/activities/skills/agility.js|172–175|runGnomeAgility|while (ChatDialog.canContinue()) |State or exit dependent
src/activities/skills/agility.js|364–373|nearestBrimhavenNode|for (let col = 0; col &lt; 5; col++) |Counter or condition
src/activities/skills/agility.js|365–372|nearestBrimhavenNode|for (let row = 0; row &lt; 5; row++) |Counter or condition
src/activities/skills/agility.js|395–398|classifyBrimhavenObstacle|for (const rule of BRIMHAVEN_OBSTACLE_RULES) |Iterable or property set
src/activities/skills/agility.js|408–415|findCorridorObstacle|for (const loc of locs) |Iterable or property set
src/activities/skills/agility.js|427–433|brimhavenDijkstraPath|for (let c = 0; c &lt; 5; c++) |Counter or condition
src/activities/skills/agility.js|428–432|brimhavenDijkstraPath|for (let r = 0; r &lt; 5; r++) |Counter or condition
src/activities/skills/agility.js|435–461|brimhavenDijkstraPath|while (unvisited.length > 0) |State or exit dependent
src/activities/skills/agility.js|441–460|brimhavenDijkstraPath|for (const [dc, dr] of dirs) |Iterable or property set
src/activities/skills/agility.js|464–468|brimhavenDijkstraPath|while (prev.has(k)) |State or exit dependent
src/activities/skills/agility.js|487–494|crossBrimhavenEdge|for (const op of liveObs.rule.ops) |Iterable or property set
src/activities/skills/agility.js|588–605|redeemBrimhavenTickets|for (const tier of BRIMHAVEN_AGILITY.redeemTiers) |Iterable or property set
src/activities/skills/agility.js|592–597|redeemBrimhavenTickets|for (const k of tier.match) |Iterable or property set
src/activities/skills/agility.js|730–733|runBrimhavenAgility|while (ChatDialog.canContinue()) |State or exit dependent
src/activities/skills/agility.js|883–893|runBrimhavenAgility|for (const [dc, dr] of dirs) |Iterable or property set
src/activities/skills/bankstanding.js|78–86|trySelectTanPanelOrMenu|for (const key of tan.panelMatch) |Iterable or property set
src/activities/skills/bankstanding.js|90–98|trySelectTanPanelOrMenu|for (const key of tan.panelMatch) |Iterable or property set
src/activities/skills/bankstanding.js|111–118|runTanJob|for (const op of ["Trade", "Tan", "Talk-to"]) |Iterable or property set
src/activities/skills/bankstanding.js|135–154|runTanJob|for (let step = 0; step &lt; 8 && invCountById(tan.rawId) === before; step++) |Counter or condition
src/activities/skills/bankstanding.js|219–234|waitSpin|for (let guard = 0, idle = 0; guard &lt; 200 && idle &lt; 8 && mark > 0 && Game.inga|Counter or condition
src/activities/skills/bankstanding.js|266–290|runBankSpinJob|for (let step = 0; step &lt; 28 && invCountById(rawId) > 0 && Game.ingame(); step|Counter or condition
src/activities/skills/bankstanding.js|359–374|tryPickupGroundTool|for (let attempt = 0; attempt &lt; 6 && invCountById(id) &lt;= before; attempt++) |Counter or condition
src/activities/skills/bankstanding.js|389–422|trainRestock|for (const id of job.tools) |Iterable or property set
src/activities/skills/bankstanding.js|426–429|trainRestock|for (const p of job.per) |Iterable or property set
src/activities/skills/bankstanding.js|435–442|trainRestock|for (const p of job.per) |Iterable or property set
src/activities/skills/bankstanding.js|527–544|trainBatch|for (let guard = 0; guard &lt; 300 && idle &lt; 6; guard++) |Counter or condition
src/activities/skills/bankstanding.js|549–573|trainBatch|for (let burst = 0; burst &lt; 27 && Game.ingame(); burst++) |Counter or condition
src/activities/skills/gatheringEconomy.js|95–100|bestSourceFor|for (const id of mineOrder) |Iterable or property set
src/activities/skills/gatheringEconomy.js|104–113|bestSourceFor|for (const idStr of Object.keys(GATHER_SOURCES)) |Iterable or property set
src/activities/skills/gatheringEconomy.js|119–130|pickBestGatherJob|for (const [id, qty] of this.readyQuestNeeds ?? []) |Iterable or property set
src/activities/skills/gatheringEconomy.js|138–163|pickBestGatherJob|for (const id of priorityOrder) |Iterable or property set
src/activities/skills/gatheringEconomy.js|447–462|waitForFlaxSpin|for (let guard = 0, idle = 0; guard &lt; 200 && idle &lt; 8 && mark > 0 && Game.inga|Counter or condition
src/activities/skills/gatheringEconomy.js|491–515|doFlaxSpin|for (let step = 0; step &lt; 28 && invCount("Flax") > 0 && Game.ingame(); step++)|Counter or condition
src/activities/skills/herblorePipeline.js|68–92|pickNativeHerbVialsPlan|for (const pair of HERBLORE_DELEGATE_PAIRS) |Iterable or property set
src/activities/skills/herblorePipeline.js|114–160|pickNativeHerbSecondaryPlan|for (const pair of HERBLORE_DELEGATE_PAIRS) |Iterable or property set
src/activities/skills/herblorePipeline.js|256–259|runHerbSecondaryJob|for (const src of sources) |Iterable or property set
src/activities/skills/herblorePipeline.js|325–328|runHerbSecondaryJob|for (const bar of bars) |Iterable or property set
src/activities/skills/herblorePipeline.js|546–562|pickNativePotionMakerPlan|for (const pair of HERBLORE_DELEGATE_PAIRS) |Iterable or property set
src/activities/skills/herblorePipeline.js|595–598|mixPotionPairsTick|for (let i = 0; i &lt; pairs; i++) |Counter or condition
src/activities/skills/herblorePipeline.js|672–689|runPotionMakerJob|for (const cand of HERBLORE_DELEGATE_PAIRS) |Iterable or property set
src/activities/skills/jewelryMagic.js|172–177|runJewelryJob|for (const k of cur.panelMatch) |Iterable or property set
src/activities/skills/jewelryMagic.js|179–184|runJewelryJob|for (const k of cur.panelMatch) |Iterable or property set
src/activities/skills/jewelryMagic.js|203–221|runJewelryJob|for (let guard = 0, idle = 0; guard &lt; 240 && idle &lt; (craftedInBatch > 0 ? 8 : |Counter or condition
src/activities/skills/jewelryMagic.js|242–249|castEnchantOnItem|for (const nm of names) |Iterable or property set
src/activities/skills/jewelryMagic.js|317–324|runEnchantJob|for (const ru of curSpell.runes) |Iterable or property set
src/activities/skills/jewelryMagic.js|340–345|runEnchantJob|for (const ru of curSpell.runes) |Iterable or property set
src/activities/skills/jewelryMagic.js|364–371|runEnchantJob|for (const ru of curSpell.runes) |Iterable or property set
src/activities/skills/runecraft.js|283–288|stripCombatGearForEntrana|for (const item of unsafe) |Iterable or property set
src/activities/skills/runecraft.js|357–363|runRunecraftJob|for (const tb of altar.teleBack ?? []) |Iterable or property set
src/activities/skills/runecraft.js|384–387|runRunecraftJob|for (const tb of altar.teleBack ?? []) |Iterable or property set
src/activities/skills/runecraft.js|488–497|runRunecraftJob|for (const tb of curAltar.teleBack ?? []) |Iterable or property set
src/activities/skills/runecraft.js|529–532|runRunecraftJob|for (const eqName of equipAfterClose) |Iterable or property set
src/activities/skills/smithing.js|54–55|runSmeltJob|for (const inp of smelt.inputs) sets = Math.min(sets, Math.floor(this.unreserv|Counter or condition
src/activities/skills/smithing.js|76–82|runSmeltJob|for (const inp of smelt.inputs) |Iterable or property set
src/activities/skills/smithing.js|140–143|runSmeltJob|for (const k of smelt.menuMatch) |Iterable or property set
src/activities/skills/smithing.js|148–165|runSmeltJob|for (let guard = 0, idle = 0; guard &lt; 240 && idle &lt; 14 && mark > 0 && Game.ing|Counter or condition
src/activities/skills/smithing.js|169–192|runSmeltJob|for (let step = 0; step &lt; 28 && Game.ingame(); step++) |Counter or condition
src/activities/skills/smithing.js|210–217|castSuperheatOnItem|for (const nm of names) |Iterable or property set
src/activities/skills/smithing.js|297–298|runSuperheatJob|for (const inp of curSmelt.inputs) sets = Math.min(sets, Math.floor(this.unres|Counter or condition
src/activities/skills/smithing.js|318–324|runSuperheatJob|for (const inp of curSmelt.inputs) |Iterable or property set
src/activities/skills/smithing.js|326–329|runSuperheatJob|for (const eqName of equipAfterClose) |Iterable or property set
src/activities/skills/smithing.js|490–495|runAnvilJob|for (const k of product.match) |Iterable or property set
src/activities/skills/smithing.js|510–525|runAnvilJob|for (let guard = 0, idle = 0; guard &lt; 240 && idle &lt; 8 && mark >= product.bars |Counter or condition
src/activities/skills/thievingFiremaking.js|62–78|pickCoinTarget|for (const target of COIN_TARGETS) |Iterable or property set
src/activities/skills/thievingFiremaking.js|69–77|pickCoinTarget|for (const spot of target.spots) |Iterable or property set
src/activities/skills/thievingFiremaking.js|154–176|stockFromTeaStall|while (Date.now() &lt; deadline && held() &lt; fillTo && !invFull()) |State or exit dependent
src/activities/skills/thievingFiremaking.js|325–329|runThievingJob|for (const op of target.ops) |Iterable or property set
src/activities/skills/thievingFiremaking.js|418–421|pickFiremakingJob|for (const lg of FIREMAKING_LOGS) |Iterable or property set
src/activities/skills/thievingFiremaking.js|553–567|runFiremakingJob|for (let attempt = 0; attempt &lt; job.spot.lanes.length; attempt++) |Counter or condition
src/activities/skills/thievingFiremaking.js|557–564|runFiremakingJob|for (let x = cand.startX; x >= cand.minX; x -= 1) |Counter or condition
src/activities/utilities/lootAndSkilling.js|66–69|runCasketsJob|for (const casket of caskets) |Iterable or property set
src/activities/utilities/lootAndSkilling.js|189–192|runCrystalChestJob|for (let i = 0; i &lt; pairs; i++) |Counter or condition
src/activities/utilities/lootAndSkilling.js|376–382|findAlchableFodder|for (const entry of ALCH_FODDER_CATALOG) |Iterable or property set
src/activities/utilities/lootAndSkilling.js|452–460|findHeldAlchTarget|for (const entry of ALCH_FODDER_CATALOG) |Iterable or property set
src/activities/utilities/lootAndSkilling.js|521–528|runAlchJob|for (const entry of richest) |Iterable or property set
src/activities/utilities/lootAndSkilling.js|849–864|runGnomeMagicJob|for (let guard = 0, idle = 0; guard &lt; 240 && idle &lt; 8 && mark > 0 && Game.inga|Counter or condition
src/activities/utilities/lootAndSkilling.js|906–909|runGnomeMagicJob|while (ChatDialog.canContinue()) |State or exit dependent
src/activities/utilities/shopAndTools.js|155–158|hasShopWork|for (const [id, qty] of this.readyQuestNeeds ?? []) |Iterable or property set
src/activities/utilities/shopAndTools.js|300–370|buyFromDialogVendor|while (bought &lt; maxBuy) |State or exit dependent
src/activities/utilities/shopAndTools.js|718–724|bestHeldToolTier|for (const item of [...Inventory.items(), ...Equipment.items()]) |Iterable or property set
src/activities/utilities/shopAndTools.js|725–730|bestHeldToolTier|for (const tier of catalog) |Iterable or property set
src/activities/utilities/shopAndTools.js|736–741|bestCachedBankToolTier|for (const tier of catalog) |Iterable or property set
src/activities/utilities/shopAndTools.js|792–823|planToolUpgrade|for (const tier of quickJob ? [...catalog].reverse() : catalog) |Iterable or property set
src/activities/utilities/shopAndTools.js|1008–1011|ensureFishingGear|for (const g of gearList) |Iterable or property set
src/activities/utilities/shopAndTools.js|1028–1029|ensureFishingGear|for (const g of stillMissing) this.askQm(FISHING_GEAR_IDS[lcName(g)], /feather|Counter or condition
src/activities/utilities/shopAndTools.js|1078–1081|ensureFishingGear|for (const g of stillMissing) |Iterable or property set
src/core/abiHelpers.js|27–33|matchOption|for (const m of optionMatcher) |Iterable or property set
src/core/abiHelpers.js|37–65|driveChatDialog|for (let s = 0; s &lt; maxSteps; s++) |Counter or condition
src/core/abiHelpers.js|71–74|stepBracket|for (const s of steps) |Iterable or property set
src/core/abiHelpers.js|110–119|interactAny|for (const op of ops) |Iterable or property set
src/core/abiHelpers.js|215–223|nearbyEntTiles|for (const npc of getAllNearbyNpcs(anchor, radius)) |Iterable or property set
src/core/abiHelpers.js|233–237|findNearbyPlayer|for (const p of all) |Iterable or property set
src/core/abiHelpers.js|241–247|findNearbyPlayer|for (const variant of [clean, nbsp]) |Iterable or property set
src/core/abiHelpers.js|285–296|inspectPanel|for (const item of list ?? []) |Iterable or property set
src/core/abiHelpers.js|302–305|countHeld|for (const item of Inventory.items()) |Iterable or property set
src/core/abiHelpers.js|361–362|sayPublic|for (let i = 0; i &lt; 30; i++) await press("Backspace", 10);|Counter or condition
src/core/abiHelpers.js|363–364|sayPublic|for (const key of line) await press(key, 25);|Counter or condition
src/core/abiHelpers.js|392–397|sumMatchingItems|for (const item of items ?? []) |Iterable or property set
src/core/abiHelpers.js|403–408|sumCoins|for (const item of items ?? []) |Iterable or property set
src/core/abiHelpers.js|448–452|resolveItemIdFromAd|for (const [idStr, name] of Object.entries(ITEM_NAMES)) |Iterable or property set
src/core/abiHelpers.js|473–483|findItemMentionedInText|for (const [phrase, id] of ITEM_SEARCH_PHRASES) |Iterable or property set
src/core/abiHelpers.js|659–665|safeDepositAllExcept|for (let pass = 0; pass &lt; 3; pass++) |Counter or condition
src/core/abiHelpers.js|775–776|countNow|for (const id of new Set(ids)) byIds += invCountById(id);|Counter or condition
src/core/abiHelpers.js|785–786|safeShopBuy|for (const id of new Set(ids)) got \|\|= Number(await Shop.buyById(id, qty)) \|\| |Counter or condition
src/core/abiHelpers.js|818–822|findShopStockEntry|for (const alias of shop.shopItemAliases) |Iterable or property set
src/core/abiHelpers.js|824–829|findShopStockEntry|for (const cand of candidates) |Iterable or property set
src/core/abiHelpers.js|837–841|findShopStockEntry|for (const nc of normCands) |Iterable or property set
src/core/abiHelpers.js|854–861|bestOwnedToolName|for (const tier of tierList) |Iterable or property set
src/core/activityRegistry.js|382–390|canRun|for (const [id, qty, shop] of shopEntries) |Iterable or property set
src/core/chatParsers.js|69–85|parseMarketChat|for (const part of body.split(/[,;\|]/)) |Counter or condition
src/core/chatParsers.js|90–121|parseMarketChat|for (const seg of text.split(/[,;\|]/)) |Counter or condition
src/core/persistence.js|45–49|reapStaleMeshStorage|for (let i = 0; i &lt; ls.length; i++) |Counter or condition
src/core/persistence.js|50–86|reapStaleMeshStorage|for (const k of keys) |Iterable or property set
src/core/persistence.js|94–114|collectBankCacheEntries|for (let i = 0; i &lt; ls.length; i++) |Counter or condition
src/core/persistence.js|152–162|storeWrite|for (let i = 0; i &lt; limit; i++) |Counter or condition
src/core/persistence.js|182–186|storeKeysWithPrefix|for (let i = 0; i &lt; ls.length; i++) |Counter or condition
src/core/playerControls.js|32–33|shiftTimes|for (const [k, v] of value) value.set(k, shiftTimes(v, from, ms, seen));|Counter or condition
src/core/playerControls.js|35–39|shiftTimes|for (const [k, v] of Object.entries(value)) |Iterable or property set
src/core/playerControls.js|102–103|onResume|for (const own of [this.activeJob, this.wd, this.resupply, this.fareRun, this.|Iterable or property set
src/core/playerControls.js|106–108|onResume|for (const at of ["at", "leftAt"]) if (this.skipRequest?.[at]) this.skipReques|Counter or condition
src/core/runtime.js|204–209|loadState|for (const [k, ok] of Object.entries(STATE_LOOSE)) |Iterable or property set
src/core/runtime.js|210–211|loadState|for (const [id, p] of s.priceHistory ?? []) this.priceHistory.set(Number(id), |Counter or condition
src/core/runtime.js|212–213|loadState|for (const [id, qty] of s.extraWanted ?? []) this.extraWanted.set(Number(id), |Counter or condition
src/core/runtime.js|214–215|loadState|for (const [id, qty] of s.fleetStock ?? []) this.fleetStock.set(Number(id), qt|Counter or condition
src/core/runtime.js|233–234|loadState|for (const [id, t] of s.gearAsked ?? []) this.gearAsked.set(Number(id), t);|Counter or condition
src/core/runtime.js|235–236|loadState|for (const [id, t] of s.toolUpgradeAsked ?? []) this.toolUpgradeAsked.set(Numb|Counter or condition
src/core/runtime.js|361–362|trackProgress|for (const s of SKILLS) cur[s] = Skills.xp(s);|Counter or condition
src/core/runtime.js|367–373|trackProgress|for (const s of SKILLS) |Iterable or property set
src/core/runtime.js|390–400|sampleXp|for (const s of SKILLS) |Iterable or property set
src/core/runtime.js|433–439|progressInfo|for (const s of SKILLS) |Iterable or property set
src/core/runtime.js|448–457|progressInfo|for (const s of SKILLS) |Iterable or property set
src/core/runtime.js|487–499|logSettingsSummary|for (const [key, def] of Object.entries(SETTINGS)) |Iterable or property set
src/core/runtime.js|500–501|logSettingsSummary|for (let i = 0; i &lt; parts.length; i += 6) this.log(`$|Counter or condition
src/core/runtime.js|504–507|logSettingsSummary|for (const token of limits.split(",").map((t) => t.trim()).filter(Boolean)) |Iterable or property set
src/core/runtime.js|527–528|logSettingsSummary|for (const w of warns) this.log(`SETTINGS WARNING: $|Iterable or property set
src/core/upkeep.js|20–30|usablePackedFood|for (const item of Inventory.items()) |Iterable or property set
src/core/upkeep.js|79–85|keepNamesInPack|for (const item of Inventory.items()) |Iterable or property set
src/core/upkeep.js|91–94|heldFood|for (const food of usablePackedFood(this)) |Iterable or property set
src/core/upkeep.js|175–178|stallFoodCount|for (const item of Inventory.items()) |Iterable or property set
src/core/upkeep.js|192–254|stockFromStall|while (Date.now() &lt; deadline) |State or exit dependent
src/core/upkeep.js|304–319|cookRaw|for (let guard = 0; guard &lt; 200 && idle &lt; 8 && mark > keep; guard++) |Counter or condition
src/core/upkeep.js|323–344|cookRaw|for (let step = 0; step &lt; 28 && invCountById(item.id) > keep && Game.ingame();|Counter or condition
src/core/upkeep.js|374–377|isJunkItem|for (const rc of RECIPES) |Iterable or property set
src/core/upkeep.js|378–379|isJunkItem|for (const q of QUEST_CATALOG) [...q.items, ...(q.weak?.items ?? [])].forEach(|Counter or condition
src/core/upkeep.js|437–449|withdrawFood|for (const name of FOOD_PREF) |Iterable or property set
src/core/upkeep.js|451–463|withdrawFood|for (const name of RAW_FOOD) |Iterable or property set
src/core/upkeep.js|475–478|foodCount|for (const [id, qty] of this.usableStockMap()) |Iterable or property set
src/data/items.js|976–977|&lt;callback>|for (const [idStr, name] of Object.entries(ITEM_NAMES)) pairs.push([name.toLow|Counter or condition
src/data/items.js|978–979|&lt;callback>|for (const [alias, id] of Object.entries(ITEM_ALIASES)) pairs.push([alias.toLo|Counter or condition
src/data/items.js|1007–1010||for (const [first, last] of NOTE_RUNS) |Iterable or property set
src/data/items.js|1008–1009||for (let id = first; id &lt;= last; id += 2) NOTE_OF.set(id, id + 1);|Counter or condition
src/data/shops.js|603–608||for (const [shopId, shop] of Object.entries(SHOPS)) |Iterable or property set
src/data/shops.js|604–607||for (const good of shop.goods) |Iterable or property set
src/delegates/builtins.js|61–68|sanitizeDelegateOverride|for (const item of clean) |Iterable or property set
src/delegates/builtins.js|96–100|getBuiltinMeta|for (const candidate of aliases) |Iterable or property set
src/delegates/builtins.js|105–108|getBuiltinMeta|for (const entry of list) |Iterable or property set
src/delegates/builtins.js|117–122|logDelegateHealth|for (const name of KNOWN_DELEGATES) |Iterable or property set
src/delegates/builtins.js|155–158|buildBuiltinSettingsValidated|for (const [k, def] of Object.entries(schema)) |Iterable or property set
src/delegates/builtins.js|162–183|buildBuiltinSettingsValidated|for (const [k, v] of Object.entries(overrides)) |Iterable or property set
src/delegates/builtins.js|584–589|findOwnedClue|for (const item of Inventory.items()) |Iterable or property set
src/delegates/builtins.js|590–593|findOwnedClue|for (const [id, qty] of this.cachedBankOnly) |Iterable or property set
src/delegates/builtins.js|599–605|bestOwnedFoodName|for (const foodName of FOOD_PREF) |Iterable or property set
src/delegates/builtins.js|601–604|bestOwnedFoodName|for (const [id, qty] of usable) |Iterable or property set
src/mesh/mesh.js|70–76|detectMeshWorld|for (const fn of probes) |Iterable or property set
src/mesh/mesh.js|89–92|meshHashJitter|for (let i = 0; i &lt; s.length; i++) |Counter or condition
src/mesh/mesh.js|222–223|buildMeshSkillsSnapshot|for (const sk of SKILLS) levels[sk] = Math.max(1, Number(Skills.level(sk) ?? 1|Counter or condition
src/mesh/mesh.js|235–238|buildMeshQuestsSnapshot|for (const st of this.questMap.values()) |Iterable or property set
src/mesh/mesh.js|268–271|buildMeshReadyQuestNeeds|for (const item of liveBankItems) |Iterable or property set
src/mesh/mesh.js|273–276|buildMeshReadyQuestNeeds|for (const item of Bank.items()) |Iterable or property set
src/mesh/mesh.js|278–279|buildMeshReadyQuestNeeds|for (const [id, qty] of this.cachedBankOnly) addItem(id, qty);|Counter or condition
src/mesh/mesh.js|281–284|buildMeshReadyQuestNeeds|for (const item of Inventory.items()) |Iterable or property set
src/mesh/mesh.js|285–288|buildMeshReadyQuestNeeds|for (const item of Equipment.items()) |Iterable or property set
src/mesh/mesh.js|302–303|buildMeshReadyQuestNeeds|for (const |Iterable or property set
src/mesh/mesh.js|305–306|buildMeshReadyQuestNeeds|for (const [id, qty] of this.mustAskQm?.(null) ? this.openSupplyAsks(stock) : |Iterable or property set
src/mesh/mesh.js|308–312|buildMeshReadyQuestNeeds|for (const [id, qty] of readyQuestNeeds.entries()) |Iterable or property set
src/mesh/mesh.js|456–457|handler|for (const pkt of list) this.enqueueMeshPacket(pkt);|Counter or condition
src/mesh/mesh.js|606–607|sendMeshPacket|while (ring.length > MESH_OUTBOX_MAX) ring.shift();|State or exit dependent
src/mesh/mesh.js|630–635|writeMeshBankCache|for (const [id, nm] of this.idNames) |Iterable or property set
src/mesh/mesh.js|804–821|syncPeersFromMeshStorage|for (const key of storeKeysWithPrefix(prefix)) |Iterable or property set
src/mesh/mesh.js|825–841|syncPeersFromMeshStorage|for (const key of storeKeysWithPrefix(outboxPrefix)) |Iterable or property set
src/mesh/mesh.js|839–840|syncPeersFromMeshStorage|for (const pkt of list) this.enqueueMeshPacket(pkt);|Counter or condition
src/mesh/mesh.js|850–860|syncPeersFromMeshStorage|for (const key of storeKeysWithPrefix(bankCachePrefix)) |Iterable or property set
src/mesh/mesh.js|869–870|refreshMeshPeer|for (const beat of beats) this.upsertMeshPeer(beat, true);|Counter or condition
src/mesh/mesh.js|892–895|upsertMeshPeer|for (const [pid, old] of this.mesh.peers) |Iterable or property set
src/mesh/mesh.js|905–914|pruneMeshPeers|for (const [pid, peer] of this.mesh.peers) |Iterable or property set
src/mesh/mesh.js|915–918|pruneMeshPeers|for (const [pid, dg] of this.mesh.digests) |Iterable or property set
src/mesh/mesh.js|919–922|pruneMeshPeers|for (const [targetId, item] of this.mesh.pendingSnapshots) |Iterable or property set
src/mesh/mesh.js|924–927|pruneMeshPeers|for (const [k, ts] of this.mesh.recentInboundKeys) |Iterable or property set
src/mesh/mesh.js|930–933|pruneMeshPeers|for (const [k, ts] of this.mesh.recentPacketIds) |Iterable or property set
src/mesh/mesh.js|941–951|meshActivePeers|for (const peer of this.mesh.peers.values()) |Iterable or property set
src/mesh/mesh.js|979–982|meshHasShareableIntel|for (const p of this.priceBook.values()) |Iterable or property set
src/mesh/mesh.js|1011–1017|flushPendingSnapshots|for (const [targetId, item] of this.mesh.pendingSnapshots) |Iterable or property set
src/mesh/mesh.js|1079–1081|drainMeshInboundQueue|for (const pkt of batch) |Iterable or property set
src/mesh/mesh.js|1212–1215|meshSendIntelSnapshot|for (const p of this.priceBook.values()) |Iterable or property set
src/mesh/mesh.js|1332–1344|handleMeshPacket|for (const p of pkt.prices ?? []) |Iterable or property set
src/mesh/mesh.js|1345–1350|handleMeshPacket|for (const rk of pkt.rejects ?? []) |Iterable or property set
src/mesh/mesh.js|1700–1704|meshHudLine|for (const p of swPeers) |Iterable or property set
src/mesh/meshTransfer.js|37–47|filterRealTradeItems|for (const item of panelItems ?? []) |Iterable or property set
src/mesh/meshTransfer.js|67–81|inspectBundlePanel|for (const item of filterRealTradeItems(panelItems)) |Iterable or property set
src/mesh/meshTransfer.js|84–91|inspectBundlePanel|for (const b of bundle) |Iterable or property set
src/mesh/meshTransfer.js|101–112|meshAgreement|for (const b of bundle) |Iterable or property set
src/mesh/meshTransfer.js|106–110|meshAgreement|for (const id of b.itemIds) |Iterable or property set
src/mesh/meshTransfer.js|121–126|meshSettlementState|for (const b of tx.agreement) |Iterable or property set
src/mesh/meshTransfer.js|213–214|abortMeshTransfer|for (const b of tx.bundle) this.noteQmOwned(tx.peerId, b.id, b.qty);|Counter or condition
src/mesh/meshTransfer.js|552–553|runMeshTransferJob|for (const b of tx.bundle) b.preHeld = countHeld(b.itemIds);|Counter or condition
src/mesh/meshTransfer.js|588–599|runMeshTransferJob|for (const b of verified) |Iterable or property set
src/mesh/meshTransfer.js|606–607|runMeshTransferJob|for (const b of tx.bundle) b.preHeld = countHeld(b.itemIds);|Counter or condition
src/mesh/meshTransfer.js|633–681|runMeshTransferJob|for (const b of tx.bundle) |Iterable or property set
src/mesh/meshTransfer.js|720–721|runMeshTransferJob|for (const b of tx.bundle) b.preHeld = countHeld(b.itemIds);|Counter or condition
src/mesh/meshTransfer.js|756–757|runMeshTransferJob|for (const b of tx.bundle) b.preHeld = countHeld(b.itemIds);|Counter or condition
src/mesh/meshTransfer.js|1090–1106|finishMeshTransfer|for (let tick = 1; tick &lt;= MESH_TX_SETTLE_TICKS; tick++) |Counter or condition
src/mesh/meshTransfer.js|1167–1178|creditMeshTransfer|for (const b of bundle) |Iterable or property set
src/mesh/meshTransfer.js|1251–1264|creditMeshTransfer|for (let attempt = 0; attempt &lt; 3 && !bankedAfterTrade; attempt++) |Counter or condition
src/mesh/meshTransfer.js|1274–1277|creditMeshTransfer|for (const b of bundle) |Iterable or property set
src/mesh/quartermaster/amuletOrder.js|51–56|amuletParts|for (const id of DIAMOND_IDS) |Iterable or property set
src/mesh/quartermaster/election.js|29–46|meshElectQuartermaster|for (const p of swPeers) |Iterable or property set
src/mesh/quartermaster/gearDemand.js|56–62|computeGearNeedsForAccount|for (const tool of QM_CORE_TOOLS) |Iterable or property set
src/mesh/quartermaster/gearDemand.js|68–98|computeGearNeedsForAccount|for (const slot of ["weapon", "amulet", "legs", "helm", "shield", "body"]) |Iterable or property set
src/mesh/quartermaster/gearDemand.js|104–126|computeGearNeedsForAccount|for (const slot of ["body", "legs", "hands", "helm"]) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|272–277|waitForMoment|for (const p of peers) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|342–447|verifyNeededGearAgainstLiveBank|for (const entry of manifestItems ?? []) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|357–362|verifyNeededGearAgainstLiveBank|for (const [baseIdStr, alts] of Object.entries(QM_QUEST_ANYOF)) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|412–420|verifyNeededGearAgainstLiveBank|for (const slot of Object.keys(COMBAT_MELEE_SLOTS)) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|423–431|verifyNeededGearAgainstLiveBank|for (const slot of Object.keys(COMBAT_RANGED_SLOTS)) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|625–628|forgetQmOwned|for (const [id, no] of owned ?? []) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|644–775|collectFleetGearDemand|for (const peer of this.meshSameWorldPeers(now)) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|700–715|collectFleetGearDemand|for (const row of rawQuestRows) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|718–729|collectFleetGearDemand|for (const row of gearRows) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|732–736|collectFleetGearDemand|for (const [id, qty] of this.mesh.qmJobs?.[peer.peerId]?.make ? this.amuletPar|Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|738–739|collectFleetGearDemand|for (const it of giftItems) peerItemMap.set(it.id, it);|Counter or condition
src/mesh/quartermaster/meshQuartermaster.js|759–766|collectFleetGearDemand|for (const it of items) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|972–980|runQuartermasterJob|for (const p of this.meshSameWorldPeers(now)) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|1052–1067|runQuartermasterJob|for (const pid of [...sync.pendingPeers]) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|1147–1151|&lt;callback>|for (const [, shop, there] of this.qmBuyOptions(id)) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|1171–1216|runQuartermasterJob|for (const req of demand.totals) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|1185–1192|runQuartermasterJob|for (const [id, s, there] of slow) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|1277–1299|runQuartermasterJob|for (const offer of this.sellerOffers.values()) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|1379–1383|runQuartermasterJob|for (const entry of qm.shopQueue) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|1455–1456|runQuartermasterJob|for (const b of vendorBatch) this.noteQmShelf(b.shop, b.entry.id, 0);|Counter or condition
src/mesh/quartermaster/meshQuartermaster.js|1479–1506|runQuartermasterJob|for (const |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|1529–1587|runQuartermasterJob|for (const |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|1707–1712|runQuartermasterJob|for (const [peerId, at] of qm.busyAt) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|1722–1729|runQuartermasterJob|for (const p of open.filter((o) => across && o.side === qm.crossTo)) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|1760–1774|runQuartermasterJob|for (const p of open) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|1779–1831|runQuartermasterJob|for (const p of open) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|1786–1787|&lt;callback>|for (let need = Math.max(1, it.qty \|\| 1); need > 0 && dealt.get(it.id)?.length|Counter or condition
src/mesh/quartermaster/meshQuartermaster.js|1790–1805|runQuartermasterJob|for (const [sendId, part] of parts) |Iterable or property set
src/mesh/quartermaster/meshQuartermaster.js|1986–2012|pickQuartermasterStandbyJob|for (const sk of ["fletching", "herblore", "crafting", "prayer"]) |Iterable or property set
src/mesh/quartermaster/ownership.js|42–45|buildFullOwnershipIndex|for (const item of liveBankItems) |Iterable or property set
src/mesh/quartermaster/ownership.js|47–50|buildFullOwnershipIndex|for (const item of Bank.items()) |Iterable or property set
src/mesh/quartermaster/ownership.js|52–53|buildFullOwnershipIndex|for (const [id, qty] of this.cachedBankOnly) addEntry(id, this.idNames.get(id)|Counter or condition
src/mesh/quartermaster/ownership.js|56–59|buildFullOwnershipIndex|for (const item of Inventory.items()) |Iterable or property set
src/mesh/quartermaster/ownership.js|60–63|buildFullOwnershipIndex|for (const item of Equipment.items()) |Iterable or property set
src/mesh/quartermaster/ownership.js|75–81|ownsExactItem|for (const eqId of eqs) |Iterable or property set
src/mesh/quartermaster/ownership.js|87–90|ownsToolTierOrHigher|for (const t of TOOL_TIER_CATALOG[kind] ?? []) |Iterable or property set
src/mesh/quartermaster/ownership.js|110–114|qmCanWearEntry|for (const [sk, reqLvl] of Object.entries(entry.reqs)) |Iterable or property set
src/mesh/quartermaster/ownership.js|127–130|qmBestOwnedTierInSlot|for (const e of list) |Iterable or property set
src/mesh/quartermaster/ownership.js|140–148|mergePeerSkillAndQuestTelemetry|for (const src of [cache?.levels, dg?.levels, peer?.levels]) |Iterable or property set
src/mesh/quartermaster/ownership.js|143–147|mergePeerSkillAndQuestTelemetry|for (const [sk, val] of Object.entries(src)) |Iterable or property set
src/mesh/quartermaster/ownership.js|150–159|mergePeerSkillAndQuestTelemetry|for (const src of [cache?.quests, dg?.quests, peer?.quests]) |Iterable or property set
src/mesh/quartermaster/ownership.js|153–158|mergePeerSkillAndQuestTelemetry|for (const [k, v] of Object.entries(src)) |Iterable or property set
src/mesh/quartermaster/ownership.js|168–171|buildOwnershipIndexFromPeerCache|for (const row of cache?.bank ?? []) |Iterable or property set
src/mesh/quartermaster/ownership.js|172–175|buildOwnershipIndexFromPeerCache|for (const row of cache?.inv ?? []) |Iterable or property set
src/mesh/quartermaster/ownership.js|176–179|buildOwnershipIndexFromPeerCache|for (const row of cache?.equip ?? []) |Iterable or property set
src/mesh/quartermaster/procurement.js|132–141|planQmShopQueue|for (const entry of Array.isArray(queue) ? queue : []) |Iterable or property set
src/mesh/quartermaster/qmDelivery.js|114–115|noteMeetingFailed|for (const who of his ? ["", normalizeName(peerName)] : [normalizeName(peerNam|Iterable or property set
src/mesh/quartermaster/qmDelivery.js|214–222|refreshQmPlan|for (const p of peers) |Iterable or property set
src/mesh/quartermaster/qmDelivery.js|242–251|deal|for (const it of rows) |Iterable or property set
src/mesh/quartermaster/qmDelivery.js|244–250|deal|for (const id of new Set([it.id, ...(QM_QUEST_ANYOF[it.id] ?? [])])) |Iterable or property set
src/mesh/quartermaster/qmDelivery.js|258–263|qmShareOut|for (const group of groups) |Iterable or property set
src/mesh/quartermaster/qmDelivery.js|259–260|qmShareOut|for (const [p] of group) deal(p, p.items.filter((it) => it.now > 0).map((it) =|Iterable or property set
src/mesh/quartermaster/qmDelivery.js|261–262|qmShareOut|for (const [p] of group) deal(p, p.items.filter((it) => it.qty > (it.now ?? 0)|Iterable or property set
src/mesh/quartermaster/qmDelivery.js|411–421|trimQmShopQueue|for (const entry of qm.shopQueue) |Iterable or property set
src/mesh/quartermaster/qmDelivery.js|509–515|runResupplyWait|for (const |Iterable or property set
src/mesh/quartermaster/qmDelivery.js|565–572|verifyResupplyItems|for (const same of [(q, id) => q.id === id, (q, id) => !!QM_QUEST_ANYOF[q.id]?|Iterable or property set
src/mesh/quartermaster/qmDelivery.js|566–571|verifyResupplyItems|for (const row of rows) |Iterable or property set
src/mesh/quartermaster/qmDelivery.js|567–570|verifyResupplyItems|for (const q of quest) |Iterable or property set
src/mesh/quartermaster/qmDelivery.js|574–577|verifyResupplyItems|for (const row of rows) |Iterable or property set
src/mesh/quartermaster/qmOrders.js|67–83|noteQmAcks|for (const p of peers) |Iterable or property set
src/mesh/quartermaster/qmOrders.js|95–102|qmStepReady|for (const p of this.collectFleetGearDemand(now, true).peers) |Iterable or property set
src/mesh/quartermaster/qmProduction.js|54–59|sharableItemIds|for (const quest of QUEST_CATALOG) |Iterable or property set
src/mesh/quartermaster/qmProduction.js|55–58|sharableItemIds|for (const item of quest.items ?? []) |Iterable or property set
src/mesh/quartermaster/qmProduction.js|56–57|sharableItemIds|for (const id of [item.id, ...(item.anyOf ?? [])]) sharableIds.add(id);|Counter or condition
src/mesh/quartermaster/qmProduction.js|60–66|sharableItemIds|for (const [id, recipe] of Object.entries(SUPPLY_RECIPES)) |Iterable or property set
src/mesh/quartermaster/qmProduction.js|62–63|sharableItemIds|for (const [part] of recipe.inputs ?? []) sharableIds.add(part);|Counter or condition
src/mesh/quartermaster/qmProduction.js|64–65|sharableItemIds|for (const tool of recipe.tools ?? []) sharableIds.add(tool);|Counter or condition
src/mesh/quartermaster/qmProduction.js|67–68|sharableItemIds|for (const id of Object.keys(GATHER_SOURCES)) sharableIds.add(Number(id));|Counter or condition
src/mesh/quartermaster/qmProduction.js|69–72|sharableItemIds|for (const tiers of Object.values(TOOL_TIER_CATALOG)) |Iterable or property set
src/mesh/quartermaster/qmProduction.js|70–71|sharableItemIds|for (const tool of tiers) sharableIds.add(tool.id);|Counter or condition
src/mesh/quartermaster/qmProduction.js|73–76|sharableItemIds|for (const slots of [COMBAT_MELEE_SLOTS, COMBAT_RANGED_SLOTS]) |Iterable or property set
src/mesh/quartermaster/qmProduction.js|74–75|sharableItemIds|for (const gear of Object.values(slots).flat()) sharableIds.add(gear.id);|Counter or condition
src/mesh/quartermaster/qmProduction.js|77–78|sharableItemIds|for (const id of DIAMOND_IDS) sharableIds.add(id);|Counter or condition
src/mesh/quartermaster/qmProduction.js|79–80|sharableItemIds|for (const id of [COINS_ID, ...ALL_TELE_JEWELRY_IDS]) sharableIds.delete(id);|Counter or condition
src/mesh/quartermaster/qmProduction.js|100–104|meshOwnNeed|for (const qs of this.questStatuses) |Iterable or property set
src/mesh/quartermaster/qmProduction.js|148–149|noteQmReceived|for (const id of ids) got.set(id, until);|Counter or condition
src/mesh/quartermaster/qmProduction.js|177–185|qmGivers|for (const peer of this.meshSameWorldPeers(now)) |Iterable or property set
src/mesh/quartermaster/qmProduction.js|192–195|planQmCollects|for (const g of givers) |Iterable or property set
src/mesh/quartermaster/qmProduction.js|193–194|planQmCollects|for (const [id] of this.readPeerBankCache(g.peer.peerId, now)?.readyQuestNeeds|Counter or condition
src/mesh/quartermaster/qmProduction.js|205–212|planQmCollects|for (const [id, qty] of short) |Iterable or property set
src/mesh/quartermaster/qmProduction.js|207–211|planQmCollects|for (const g of [...givers].sort((a, b) => (b.spare.get(id) ?? 0) - (a.spare.g|Iterable or property set
src/mesh/quartermaster/qmProduction.js|214–218|planQmCollects|for (const g of [...givers].sort((a, b) => (b.spare.get(COINS_ID) ?? 0) - (a.s|Iterable or property set
src/mesh/quartermaster/qmProduction.js|249–257|qmPlanAhead|for (const peer of this.meshSameWorldPeers(now)) |Iterable or property set
src/mesh/quartermaster/qmProduction.js|253–256|qmPlanAhead|for (const [id, qty] of this.readPeerBankCache(peer.peerId, now)?.next ?? []) |Iterable or property set
src/mesh/quartermaster/qmProduction.js|280–291|qmStockUpList|for (const t of this.qmPlanAhead(now)) |Iterable or property set
src/mesh/quartermaster/qmProduction.js|365–366|refreshQmJobs|for (const t of [...demand.totals, ...this.qmPlanAhead(now)]) wanted.set(t.id,|Iterable or property set
src/mesh/quartermaster/qmProduction.js|374–387|refreshQmJobs|for (const [id, qty] of wanted) |Iterable or property set
src/mesh/quartermaster/qmProduction.js|389–392|refreshQmJobs|for (const job of away.filter((j) => !j.hunt)) |Iterable or property set
src/mesh/quartermaster/qmProduction.js|406–410|refreshQmJobs|for (const id of this.assignPurchases?.(jobs, demand, fleet, away, now) ?? [])|Iterable or property set
src/mesh/quartermaster/qmProduction.js|411–417|refreshQmJobs|for (const p of [...workers, ...fleet.filter((f) => !workers.includes(f) && (f|Iterable or property set
src/mesh/quartermaster/qmProduction.js|418–424|refreshQmJobs|for (const p of workers) |Iterable or property set
src/mesh/quartermaster/qmProduction.js|449–456|reclaimQmJobs|for (const [peerId, name] of fleet) |Iterable or property set
src/mesh/quartermaster/qmProduction.js|458–466|reclaimQmJobs|for (const [name, job] of book) |Iterable or property set
src/mesh/quartermaster/qmProduction.js|468–472|reclaimQmJobs|for (const [peerId, , p] of fleet) |Iterable or property set
src/mesh/quartermaster/qmProduction.js|569–584|startOrderStep|for (const [part, need] of parts) |Iterable or property set
src/mesh/quartermaster/qmTrace.js|67–70|qmTrace|while (s.size > QM_TRACE_LIMIT \|\| s.history.length > 500) |State or exit dependent
src/mesh/quartermaster/shopOrder.js|42–48|qmPurchaseFor|for (let pieces = qty; pieces > 0; pieces = Math.floor(pieces / 2)) |Counter or condition
src/mesh/quartermaster/shopOrder.js|74–78|assignPurchases|for (const p of fleet) |Iterable or property set
src/mesh/quartermaster/shopOrder.js|79–118|assignPurchases|for (const want of demand.totals) |Iterable or property set
src/mesh/quartermaster/shopOrder.js|102–117|assignPurchases|for (const shop of shops) |Iterable or property set
src/mesh/quartermaster/shopTrip.js|45–48|length|for (const s of order) |Iterable or property set
src/mesh/quartermaster/shopTrip.js|52–57|tripRoute|for (const stop of stops) |Iterable or property set
src/mesh/quartermaster/shopTrip.js|58–69|tripRoute|for (let better = true; better;) |State or exit dependent
src/mesh/quartermaster/shopTrip.js|60–68|tripRoute|for (let i = 0; i &lt; order.length - 1; i++) |Counter or condition
src/mesh/quartermaster/shopTrip.js|61–67|tripRoute|for (let j = i + 1; j &lt; order.length; j++) |Counter or condition
src/mesh/quartermaster/shopTrip.js|88–107|judge|for (const want of wants) |Iterable or property set
src/mesh/quartermaster/shopTrip.js|93–104|judge|for (const |Iterable or property set
src/mesh/quartermaster/shopTrip.js|116–134|improve|for (;;) |State or exit dependent
src/mesh/quartermaster/shopTrip.js|126–130|improve|for (const t of tries) |Iterable or property set
src/mesh/quartermaster/stock.js|27–28|qmTotalSpareWithAnyOf|for (const candidateId of seen) total += this.qmSpareBankCount(candidateId, li|Counter or condition
src/mesh/quartermaster/stock.js|34–40|trimFleetStock|for (const [id, qty] of this.fleetStock) |Iterable or property set
src/mesh/quartermaster/stock.js|87–100|qmSpareBeforeHolds|for (const slotMap of [COMBAT_MELEE_SLOTS, COMBAT_RANGED_SLOTS]) |Iterable or property set
src/mesh/quartermaster/stock.js|88–97|qmSpareBeforeHolds|for (const slot of Object.keys(slotMap)) |Iterable or property set
src/mesh/quartermaster/unlockAdvice.js|57–70|planUnlocks|for (const |Iterable or property set
src/mesh/quartermaster/unlockAdvice.js|58–69|planUnlocks|for (const id of ids) |Iterable or property set
src/mesh/quartermaster/unlockAdvice.js|61–68|planUnlocks|for (const [sold, shop] of shopsFor.get(id)) |Iterable or property set
src/mesh/supplyPolicy.js|58–64|openSupplyAsks|for (const [id, ask] of [...(this.supplyAsks ?? [])]) |Iterable or property set
src/mesh/tradeLedger.js|156–157|closeAppliedLedger|for (const rec of this.ledger?.open.filter((r) => r.applied) ?? []) this.close|Counter or condition
src/mesh/tradeLedger.js|195–200|ledgerPeerCount|for (const [id, qty] of theirs.items) |Iterable or property set
src/mesh/tradeLedger.js|211–248|settleLedger|for (const rec of open) |Iterable or property set
src/mesh/tradeLedger.js|253–267|bookLedger|for (const [id, qty] of rec.items) |Iterable or property set
src/planner/accountPlan.js|40–45|toStockMap|for (const row of source) |Iterable or property set
src/planner/accountPlan.js|47–51|toStockMap|for (const [k, v] of Object.entries(source)) |Iterable or property set
src/planner/accountPlan.js|58–63|mergeStockMaps|for (const m of maps) |Iterable or property set
src/planner/accountPlan.js|59–62|mergeStockMaps|for (const [id, qty] of toStockMap(m)) |Iterable or property set
src/planner/accountPlan.js|65–68|mergeStockMaps|for (const [id, qty] of toStockMap(subtract)) |Iterable or property set
src/planner/accountPlan.js|85–88|nextBreakpointFor|for (const lvl of extraLevels) |Iterable or property set
src/planner/accountPlan.js|180–190|computeBankPlansPure|for (const qs of cache.questStatuses) |Iterable or property set
src/planner/accountPlan.js|183–189|computeBankPlansPure|for (const [sk, reqLvl] of Object.entries(qs.quest?.skills ?? |Iterable or property set
src/planner/accountPlan.js|199–334|computeBankPlansPure|for (const skill of skillOrder) |Iterable or property set
src/planner/accountPlan.js|212–239|computeBankPlansPure|for (const rawId of PLAN_RAW_HIDE_ORDER) |Iterable or property set
src/planner/accountPlan.js|242–314|computeBankPlansPure|for (let guard = 0; guard &lt; 80 && simXp &lt; MAX_XP; guard++) |Counter or condition
src/planner/accountPlan.js|246–270|computeBankPlansPure|for (const rc of skillRecipes) |Iterable or property set
src/planner/accountPlan.js|287–288|computeBankPlansPure|for (const inp of best.inputs) stock.set(inp.id, has(inp.id) - inp.qty * count|Counter or condition
src/planner/accountPlan.js|289–294|computeBankPlansPure|for (const out of best.outputs ?? []) |Iterable or property set
src/planner/accountPlan.js|361–390|collectQuestSkillTargets|for (const qs of cache.questStatuses) |Iterable or property set
src/planner/accountPlan.js|367–377|collectQuestSkillTargets|for (const [sk, reqLvl] of Object.entries(qs.quest.skills ?? |Iterable or property set
src/planner/accountPlan.js|412–421|buildAccountPlan|for (const q of readyQuests) |Iterable or property set
src/planner/accountPlan.js|424–440|buildAccountPlan|for (const qt of questSkillTargets) |Iterable or property set
src/planner/accountPlan.js|443–463|buildAccountPlan|for (const [skill, bp] of bankPlans) |Iterable or property set
src/planner/accountPlan.js|468–486|buildAccountPlan|for (const sk of openGather) |Iterable or property set
src/planner/audit.js|165–168|refreshPlanFromLocalState|for (const [id, qty] of questNeeds.entries()) |Iterable or property set
src/planner/audit.js|170–175|refreshPlanFromLocalState|for (const [id, qty] of readyQuestNeeds.entries()) |Iterable or property set
src/planner/audit.js|211–216|refreshPlanFromLocalState|for (const [id, qty] of this.extraWanted) |Iterable or property set
src/planner/audit.js|223–242|refreshPlanFromLocalState|for (const qs of questStatuses) |Iterable or property set
src/planner/audit.js|244–256|refreshPlanFromLocalState|for (const row of reports) |Iterable or property set
src/planner/audit.js|247–251|refreshPlanFromLocalState|for (const item of row.need) |Iterable or property set
src/planner/audit.js|253–254|refreshPlanFromLocalState|for (const note of row.notes) this.log(` $|Iterable or property set
src/planner/audit.js|358–365|readQuestLog|for (let attempt = 0; attempt &lt; 4; attempt++) |Counter or condition
src/planner/engine.js|31–32|xpForLevel|for (let l = 1; l &lt; level; l++) points += Math.floor(l + 300 * 2 ** (l / 7));|Counter or condition
src/planner/engine.js|38–39|levelForXp|while (level &lt; 99 && xp >= xpForLevel(level + 1)) level++;|State or exit dependent
src/planner/engine.js|53–58|evaluateQuests|for (const q of QUEST_CATALOG) |Iterable or property set
src/planner/engine.js|67–78|keepHeld|for (const req of quest.keepItems && prepQuestsEnabled ? quest.items : []) |Iterable or property set
src/planner/engine.js|69–77|keepHeld|for (const id of req.anyOf ?? [req.id]) |Iterable or property set
src/planner/engine.js|83–176|evaluateQuests|for (const quest of catalog) |Iterable or property set
src/planner/engine.js|108–113|evaluateQuests|for (const prereq of quest.prereqQuests ?? []) |Iterable or property set
src/planner/engine.js|122–128|evaluateQuests|for (const [skill, reqLvl] of Object.entries(required.skills)) |Iterable or property set
src/planner/engine.js|138–165|evaluateQuests|for (const req of needsKit ? required.items : []) |Iterable or property set
src/planner/engine.js|141–156|evaluateQuests|for (const altId of idsToCheck) |Iterable or property set
src/planner/engine.js|218–221|plan|for (const tan of TAN_RECIPES) |Iterable or property set
src/planner/engine.js|236–253|consume|while (xp[skill] &lt; MAX_XP) |State or exit dependent
src/planner/engine.js|238–240|consume|for (const recipe of recipes) if (usable(recipe) && (!best \|\| (recipe.rate ?? |Iterable or property set
src/planner/engine.js|246–247|consume|for (const input of best.inputs) stock.set(input.id, has(input.id) - input.qty|Counter or condition
src/planner/engine.js|248–249|consume|for (const output of best.outputs ?? []) stock.set(output.id, has(output.id) +|Counter or condition
src/planner/engine.js|255–256|plan|for (const skill of new Set(RECIPES.map((recipe) => recipe.skill))) consume(sk|Counter or condition
src/planner/engine.js|262–296|plan|for (const [skill, ladder] of Object.entries(METHODS)) |Iterable or property set
src/planner/engine.js|274–295|plan|for (let i = 0; i &lt; ladder.length; i++) |Counter or condition
src/planner/engine.js|282–290|plan|for (const input of steps.flatMap((step) => step.inputs)) |Iterable or property set
src/planner/engine.js|291–293|plan|for (const step of steps) if (step.bonus) projected[step.bonus.skill] += step.|Counter or condition
src/planner/skillPlanner.js|47–62|canCastEnchantSpell|for (const ru of spell.runes) |Iterable or property set
src/planner/skillPlanner.js|115–146|pickSuperheatJob|for (const sm of SMELT_RECIPES) |Iterable or property set
src/planner/skillPlanner.js|175–211|pickSmeltJob|for (const sm of SMELT_RECIPES) |Iterable or property set
src/planner/skillPlanner.js|222–232|pickAnvilJob|for (const tier of ANVIL_TIERS) |Iterable or property set
src/planner/skillPlanner.js|362–382|pickJewelryJob|for (const j of JEWELRY_RECIPES) |Iterable or property set
src/planner/skillPlanner.js|388–394|pickJewelryJob|for (const p of prioQueue) |Iterable or property set
src/planner/skillPlanner.js|437–447|pickEnchantJob|for (const p of prioQueue) |Iterable or property set
src/planner/skillPlanner.js|448–454|pickEnchantJob|for (const spell of ENCHANT_SPELLS) |Iterable or property set
src/planner/skillPlanner.js|632–638|pickRunecraftPlan|for (const key of levelingOrder) |Iterable or property set
src/planner/skillPlanner.js|659–665|pickRunecraftPlan|for (const a of huntOrder) |Iterable or property set
src/planner/skillPlanner.js|846–853|buildSkillGamePlans|for (const qs of this.questStatuses) |Iterable or property set
src/planner/skillPlanner.js|848–851|buildSkillGamePlans|for (const s of Object.keys(qs.quest.skills ?? |Iterable or property set
src/planner/skillPlanner.js|865–1031|buildSkillGamePlans|for (const skill of bankSkills) |Iterable or property set
src/planner/skillPlanner.js|881–909|buildSkillGamePlans|for (const rawId of rawHideOrder) |Iterable or property set
src/planner/skillPlanner.js|913–1012|buildSkillGamePlans|for (let guard = 0; guard &lt; 80 && simXp &lt; MAX_XP; guard++) |Counter or condition
src/planner/skillPlanner.js|917–951|buildSkillGamePlans|for (const rc of skillRecipes) |Iterable or property set
src/planner/skillPlanner.js|968–969|buildSkillGamePlans|for (const inp of best.inputs) stock.set(inp.id, has(inp.id) - inp.qty * count|Counter or condition
src/planner/skillPlanner.js|970–971|buildSkillGamePlans|for (const out of best.outputs ?? []) stock.set(out.id, has(out.id) + out.qty |Counter or condition
src/planner/skillPlanner.js|988–991|buildSkillGamePlans|for (const out of best.outputs ?? []) |Iterable or property set
src/planner/skillPlanner.js|1041–1051|logSkillGamePlans|for (const p of ordered) |Iterable or property set
src/planner/skillPlanner.js|1046–1050|logSkillGamePlans|for (let i = 0; i &lt; Math.min(4, p.steps.length); i++) |Counter or condition
src/planner/skillPlanner.js|1066–1076|pickTanJob|for (const rawId of rawHideOrder) |Iterable or property set
src/planner/skillPlanner.js|1091–1096|hasExecutableBankPlan|for (const skill of this.skillPlans.keys()) |Iterable or property set
src/planner/skillPlanner.js|1117–1162|pickTrainRecipe|for (const rc of RECIPES) |Iterable or property set
src/planner/skillPlanner.js|1226–1271|selectNextFocusPass|for (const row of open) |Iterable or property set
src/planner/skillPlanner.js|1431–1438|selectNextFocusPass|for (const qs of this.questStatuses) |Iterable or property set
src/planner/skillPlanner.js|1433–1436|selectNextFocusPass|for (const [sk, reqLvl] of Object.entries(qs.quest.skills ?? |Iterable or property set
src/planner/skills/milestones.js|38–41|nextMilestoneForSkill|for (const qs of this.questStatuses ?? []) |Iterable or property set
src/planner/skills/milestones.js|118–124|computeMeleeStopTarget|for (const sk of tracked) |Iterable or property set
src/planner/skills/milestones.js|139–148|checkSkillGoalReached|for (const [sk, sub] of Object.entries(goal.targets)) |Iterable or property set
src/planner/skills/preferences.js|56–72|getDisabledSkillsSet|for (const part of raw.split(",")) |Iterable or property set
src/planner/snapshot.js|76–80|canStartQuestStrict|for (const [skill, reqLvl] of Object.entries(qs.quest.skills ?? |Iterable or property set
src/planner/snapshot.js|85–90|canStartQuestStrict|for (const req of needsKit ? questRequirements(qs.quest, (skill) => s.levels?.|Iterable or property set
src/planner/snapshot.js|114–147|tryStartPriorityQuestOrPrep|for (const actId of priorityIds) |Iterable or property set
src/planner/snapshot.js|180–194|scheduleNextActivity|for (const act of this.activities) |Iterable or property set
src/planner/snapshot.js|198–214|scheduleNextActivity|for (let i = 0; i &lt; candidates.length; i++) |Counter or condition
src/services/navigation/boatBridge.js|101–104|leaveKaramjaIfNeeded|for (const [fam, dKey] of KARAMJA_EXIT_TELES[mountainSideOfTile(destTile) ?? "|Iterable or property set
src/services/navigation/boatBridge.js|419–432|findPickableBananaTree|for (const reqReach of [true, false]) |Iterable or property set
src/services/navigation/boatBridge.js|473–496|pickKaramjaBananasStep|for (let k = 0; k &lt; 5 && countBananas() &lt; wantTotal && invFree() > 0; k++) |Counter or condition
src/services/navigation/boatBridge.js|532–539|freeEmergencyBoatFareSlot|for (const item of items) |Iterable or property set
src/services/navigation/boatBridge.js|540–550|freeEmergencyBoatFareSlot|for (const foodItem of eatCandidates) |Iterable or property set
src/services/navigation/boatBridge.js|565–581|freeEmergencyBoatFareSlot|for (const item of items) |Iterable or property set
src/services/navigation/boatBridge.js|625–630|freeEmergencyBoatFareSlot|for (const c of tiered) |Iterable or property set
src/services/navigation/boatBridge.js|632–641|freeEmergencyBoatFareSlot|for (const victim of queue.slice(0, 6)) |Iterable or property set
src/services/navigation/boatBridge.js|836–852|earnKaramjaBoatFare|for (let k = 0; k &lt; 10 && countBananas() > 0 && !kf.crateFull && (kf.packed ??|Counter or condition
src/services/navigation/boatBridge.js|1020–1029|passMountain|for (let leg = 0, fails = 0; leg &lt; 60 && fails &lt; 3 && Date.now() &lt; until; leg+|Counter or condition
src/services/navigation/mountainTunnel.js|57–63|passMountainTunnel|for (let leg = 0, fails = 0; leg &lt; 6 && fails &lt; 2; leg++) |Counter or condition
src/services/navigation/navigation.js|56–63|findHeldTeleportItem|for (const id of fam.ids) |Iterable or property set
src/services/navigation/navigation.js|75–84|withdrawLowestChargeJewelry|for (const id of fam.ids) |Iterable or property set
src/services/navigation/navigation.js|102–118|bestJewelryTeleportFor|for (const [familyKey, fam] of Object.entries(TELEPORT_JEWELRY)) |Iterable or property set
src/services/navigation/navigation.js|106–117|bestJewelryTeleportFor|for (const [destKey, d] of Object.entries(fam.dests)) |Iterable or property set
src/services/navigation/navigation.js|215–221|canCastSpellbookTeleport|for (const ru of spell.runes ?? []) |Iterable or property set
src/services/navigation/navigation.js|242–257|bestSpellbookTeleportFor|for (const spell of Object.values(SPELLBOOK_TELEPORTS)) |Iterable or property set
src/services/navigation/navigation.js|265–274|withdrawSpellbookTeleportRunes|for (const ru of spell.runes ?? []) |Iterable or property set
src/services/navigation/navigation.js|278–281|withdrawSpellbookTeleportRunes|for (const item of needed) |Iterable or property set
src/services/navigation/navigation.js|300–307|castSpellbookTeleport|for (const nm of spell.castNames ?? [spell.label]) |Iterable or property set
src/services/navigation/navigation.js|458–559|descendUpperFloorIfNeeded|for (let step = 0; step &lt; 5; step++) |Counter or condition
src/services/navigation/navigation.js|593–600|crossGnomeStrongholdGateIfNeeded|for (let s = 0; s &lt; 4 && isGnomeStrongholdTile(localTile()) !== destIn && Chat|Counter or condition
src/services/navigation/navigation.js|861–864|isValid2004BankTile|for (const z of NON_2004_BANK_ZONES) |Iterable or property set
src/services/navigation/navigation.js|868–875|isValid2004BankTile|for (const b of BANKS_2004_LIST) |Iterable or property set
src/services/navigation/navigation.js|912–915|isBankLocationUsable|for (const [frag, qName] of Object.entries(LOCKED_BANK_QUESTS)) |Iterable or property set
src/services/navigation/navigation.js|961–970|resolveNearestBank|for (const entry of BANK_LOCATIONS) |Iterable or property set
src/services/navigation/navigation.js|975–983|resolveNearestBank|for (const entry of BANKS_2004_LIST) |Iterable or property set
src/services/navigation/navigation.js|1030–1032|noteBankRoute|for (const other of [...this.bankRouteFails.keys()]) if (planarDist(bank.tile,|Iterable or property set
src/services/navigation/navigation.js|1091–1098|captureOpenBankSnapshot|for (const item of Bank.items()) |Iterable or property set
src/services/navigation/navigation.js|1115–1122|add|for (const item of items ?? []) |Iterable or property set
src/services/navigation/navigation.js|1127–1129|syncLiveStockFromCache|for (const [id, qty] of this.fleetStock ?? []) if (merged.has(id)) merged.set(|Counter or condition
src/services/navigation/navigation.js|1169–1172|usableStockMap|for (const [id, qty] of this.questReserved) |Iterable or property set
src/services/navigation/navigation.js|1189–1194|unreservedBankCountByName|for (const item of Bank.items()) |Iterable or property set
src/services/navigation/navigation.js|1196–1197|unreservedBankCountByName|for (const id of matchedIds) reserved += (this.questReserved.get(id) ?? 0) + (|Counter or condition
src/services/shopUnlocks.js|25–36|noticeShopUnlocks|for (const [key, shop] of GATED_SHOPS) |Iterable or property set
src/services/shopUnlocks.js|44–48|readShopQuests|for (const row of Quests.all()) |Iterable or property set
src/services/unlockPath.js|26–27|xpFor|for (let l = 1; l &lt; level; l++) sum += Math.floor(l + 300 * 2 ** (l / 7));|Counter or condition
src/services/unlockPath.js|45–46|walk|for (const before of quest?.prereqQuests ?? []) walk(before);|Counter or condition
src/services/unlockPath.js|50–51|walk|for (const [skill, needs] of Object.entries(quest?.skills ?? |Iterable or property set
src/trading/hub.js|14–27|seedConfiguredVendors|for (const part of String(raw).split(",")) |Iterable or property set
src/trading/hub.js|33–39|hasHubTradeWork|for (const [id, qty] of this.wantedMap.entries()) |Iterable or property set
src/trading/hub.js|56–61|nearbyVendors|for (const bot of this.merchantBots.values()) |Iterable or property set
src/trading/hub.js|78–90|sendVerifiedTradeRequest|for (const name of new Set([cleanName, rawName \|\| cleanName])) |Iterable or property set
src/trading/hub.js|102–105|myCoinsNow|for (const item of Trade.myOffer()) |Iterable or property set
src/trading/hub.js|113–123|safeOfferCoins|for (const [label, fn] of attempts) |Iterable or property set
src/trading/hub.js|153–156|scanHubChat|for (const [k, v] of this.sellerOffers.entries()) |Iterable or property set
src/trading/hub.js|157–160|scanHubChat|for (const [k, v] of this.buyerOffers.entries()) |Iterable or property set
src/trading/hub.js|161–164|scanHubChat|for (const [k, v] of this.recentVendorQuotes.entries()) |Iterable or property set
src/trading/hub.js|170–184|scanHubChat|for (let i = this.recentChat.length - 1; i >= 0; i--) |Counter or condition
src/trading/hub.js|192–202|speakOrder|for (let attempt = 1; attempt &lt;= 2; attempt++) |Counter or condition
src/trading/hub.js|230–234|addHeardLine|for (const old of this.heard) |Iterable or property set
src/trading/hub.js|255–258|hear|for (const [k, ts] of this.recentMsgDedupe) |Iterable or property set
src/trading/hub.js|526–562|hear|for (const offer of offers) |Iterable or property set
src/trading/hub.js|578–594|popNextReadyCallout|while (this.readyCallouts.length > 0) |State or exit dependent
src/trading/hub.js|624–661|pickDirectPlayerSeller|for (const offer of this.sellerOffers.values()) |Iterable or property set
src/trading/hub.js|689–718|pickNextHubOrder|for (const [id, needed] of candidates) |Iterable or property set
src/trading/hub.js|894–903|pickHubBuyerForItem|for (const offer of this.buyerOffers.values()) |Iterable or property set
src/trading/hub.js|907–913|pickHubBuyerForItem|for (const bot of this.merchantBots.values()) |Iterable or property set
src/trading/hub.js|948–957|cheapestKnown|for (const [key, p] of this.priceBook) |Iterable or property set
src/trading/hub.js|1017–1021|unitCapFor|for (const part of raw.split(",")) |Iterable or property set
src/ui/logControls.js|27–28|install|for (const type of HEARD) globalThis.addEventListener(type, this.hear, true);|Counter or condition
src/ui/logControls.js|34–35|remove|for (const type of HEARD) globalThis.removeEventListener(type, this.hear, true|Counter or condition
tests/phase-a.mjs|36–44|&lt;callback>|for(const [start,end,age,expected] of [[10,39.6,30.01,true],[54.9,59.1,5,false|Iterable or property set
tests/phase-a.mjs|50|&lt;callback>|for(let i=0;i&lt;800;i++)qmTrace(b,"abort",()=>(|Counter or condition
tests/phase-a.mjs|57–76|&lt;callback>|for(const n of [2,29]) for(const mode of ["burst","stagger","idlePause"])|Iterable or property set
tests/phase-a.mjs|57–76|&lt;callback>|for(const mode of ["burst","stagger","idlePause"])|Iterable or property set
tests/phase-a.mjs|61|drain|while(b.mesh.inboundQueue.length)|State or exit dependent
tests/phase-a.mjs|62–68|&lt;callback>|for(const p of peers)|Iterable or property set
tests/phase-a.mjs|65|&lt;callback>|for(let j=0;j&lt;4;j++)p.sendMeshPacket("QM_FREE",|Counter or condition
tests/phase-a.mjs|81|&lt;callback>|for(let j=0;j&lt;40;j++)p.sendMeshPacket("QM_FREE",|Counter or condition
tests/phase-a.mjs|88|&lt;callback>|for(const a of fleet)|Iterable or property set
tests/phase-a.mjs|118–125|&lt;callback>|for(const id of [1925,1931,954,1917,1935,1929,1937,1592,1595,1597,2349,1265])|Iterable or property set
tests/phase-a.mjs|147–151|&lt;callback>|for(const r of rows)|Iterable or property set
tests/phase-a.mjs|197–200|&lt;callback>|for(const f of readdirSync(new URL("../src/quests/",import.meta.url)))|Iterable or property set
tests/phase-a.mjs|199|&lt;callback>|for(const m of src.matchAll(/await questPrepCombatAtBank\(bot, \|Iterable or property set
tests/phase01.mjs|12|xpFor|for (let l = 1; l &lt; level; l++) p += Math.floor(l + 300 * 2 ** (l / 7));|Counter or condition
tests/phase01.mjs|13|levelOf|while (l &lt; 99 && xp >= xpFor(l + 1)) l++;|State or exit dependent
tests/phase01.mjs|28|add|while (got &lt; n && W.inv.length &lt; 28) |State or exit dependent
tests/phase01.mjs|31|del|while (n > 0) |State or exit dependent
tests/phase01.mjs|61|pump|while (typeof W.dlg[0] === "function") W.dlg.shift()();|State or exit dependent
tests/phase01.mjs|90|delayUntil|while (true) |State or exit dependent
tests/phase01.mjs|111|depositAllMatching|for (const i of [...W.inv]) if (f(item(i))) |Iterable or property set
tests/phase01.mjs|119|open|for (let i = 0; i &lt; 3 && !W.shop; i++) |Counter or condition
tests/phase01.mjs|161|audited|for (const id of W.bank.keys()) bot.idNames.set(id, nameOf(id));|Counter or condition
tests/phase01.mjs|184|runShop|for (let i = 0; i &lt; 80 && bot.activeJob; i++) await bot.runShopJob();|Counter or condition
tests/phase01.mjs|188–196||for (const id of [1905, 1907, 1917]) for (const shop of SHOP_OPTIONS[id]) awai|Iterable or property set
tests/phase01.mjs|189–196||for (const shop of SHOP_OPTIONS[id]) await test(`buy $|Iterable or property set
tests/phase01.mjs|197–204||for (const spawn of FREE_GROUND_SPAWNS[952]) await test(`pick up spade at $|Iterable or property set
tests/phase01.mjs|202|&lt;callback>|for (let i = 0; i &lt; 40 && bot.activeJob; i++) await bot.runPickupJob();|Counter or condition
tests/phase01.mjs|209|&lt;callback>|for (let i = 0; i &lt; 40 && bot.activeJob; i++) await bot.runPickupJob();|Counter or condition
tests/phase01.mjs|216–219|&lt;callback>|for (let i = 0; i &lt; 60 && !W.bank.get(952); i++) |Counter or condition
tests/phase01.mjs|254|&lt;callback>|for (let i = 0; i &lt; 50 && bot.activeJob; i++) await bot.runShopJob();|Counter or condition
tests/phase01.mjs|262|&lt;callback>|for (let i = 0; i &lt; 150; i++) await bot.ensureTool("pickaxe");|Counter or condition
tests/phase01.mjs|273|&lt;callback>|for (let i = 0; i &lt; 20 && !held(1275) && !W.worn.includes(1275); i++) await bo|Counter or condition
tests/phase01.mjs|282|&lt;callback>|for (; i &lt; 40 && bot.findFishingVendorFor("Lobster pot"); i++) await bot.ensur|Counter or condition
tests/phase01.mjs|292|&lt;callback>|for (let i = 0; i &lt; 10 && !ok; i++) ok = await bot.ensureFishingGear(["Lobster|Counter or condition
tests/phase01.mjs|317–323||for (const [id, l, want] of [["priestperil", 10, "combat"], ["priestperil", 45|Iterable or property set
tests/phase01.mjs|418|&lt;callback>|for (let i = 0; i &lt; 90; i++) |Counter or condition
tests/phase01.mjs|462|&lt;callback>|for (let i = 0; i &lt; 5; i++) |Counter or condition
tests/phase01.mjs|513–522|&lt;callback>|for (let round = 0; round &lt; 3; round++) |Counter or condition
tests/phase01.mjs|514|&lt;callback>|for (let i = 0; i &lt; 40 && !bot.skipKey(); i++) await bot.loop();|Counter or condition
tests/phase01.mjs|520|&lt;callback>|for (let i = 0; i &lt; 40 && bot.skipKey() === key; i++) await bot.loop();|Counter or condition
tests/phase01.mjs|532–541|&lt;callback>|for (let round = 0; round &lt; 5; round++) |Counter or condition
tests/phase01.mjs|533|&lt;callback>|for (let i = 0; i &lt; 4000 && !bot.skipKey().startsWith("quest:"); i++) await bo|Counter or condition
tests/phase01.mjs|539|&lt;callback>|for (let i = 0; i &lt; 40 && bot.skipKey() === key; i++) await bot.loop();|Counter or condition
tests/phase01.mjs|553|&lt;callback>|for (let i = 0; i &lt; 60; i++) |Counter or condition
tests/phase01.mjs|565|&lt;callback>|for (let i = 0; i &lt; 100; i++) |Counter or condition
tests/phase01.mjs|583–588|&lt;callback>|while (clock &lt; until && held(need) + (W.bank.get(need) ?? 0) &lt; 1) |State or exit dependent
tests/phase01.mjs|607|&lt;callback>|for (let i = 0; i &lt; 60; i++) await bot.loop();|Counter or condition
tests/phase01.mjs|621–622|&lt;callback>|for (const name of ["AIOQuester", "AioQuester", "Quester", " questER "]) if (a|Iterable or property set
tests/phase01.mjs|650|&lt;callback>|for (let i = 0; i &lt; 5; i++) await advanceQuestDialog(b, [/^Missing$/], |Counter or condition
tests/phase01.mjs|693|&lt;callback>|for (; left > 0; left -= 10) |Counter or condition
tests/phase01.mjs|701|on|for (const id of PARTS.slice(0, can.stage)) add(id, 1);|Counter or condition
tests/phase01.mjs|717|&lt;callback>|while (can.firing && can.balls && clock - can.firing >= 1200) |State or exit dependent
tests/phase01.mjs|730|cannonDeath|for (let i = 0; i &lt; 300 && !can.firing; i++) await bot.loop();|Counter or condition
tests/phase01.mjs|734|cannonDeath|while (!can.deaths) await bot.loop();|State or exit dependent
tests/phase01.mjs|737–741|cannonDeath|for (let i = 0; i &lt; 20000 && !can.back && !can.decayed; i++) |Counter or condition
tests/phase01.mjs|748|&lt;callback>|for (const [m, l, x, z, f] of r.seen.slice(0, 60)) console.log(` +$|Iterable or property set
tests/phase01.mjs|760|&lt;callback>|for (let i = 0; i &lt; 300 && !can.firing; i++) await bot.loop();|Counter or condition
tests/phase01.mjs|766|&lt;callback>|for (let i = 0; i &lt; 200 && !can.back; i++) await bot.loop();|Counter or condition
tests/phase01.mjs|777–782|&lt;callback>|for (let i = 0; i &lt; 100; i++) |Counter or condition
tests/phase01.mjs|786|&lt;callback>|for (let i = 0; i &lt; 400 && !pressed; i++) await bot.loop();|Counter or condition
tests/phase01.mjs|789|&lt;callback>|for (let i = 0; i &lt; 5 && !bot.isSkipped(key); i++) await bot.loop();|Counter or condition
tests/phase01.mjs|801|&lt;callback>|for (let i = 0; i &lt; 300 && !can.firing; i++) await bot.loop();|Counter or condition
tests/phase01.mjs|808–812|&lt;callback>|for (let i = 0; i &lt; 400 && (can.stage \|\| bot.cannon.spill \|\| bot.activeJob ===|Counter or condition
tests/phase01.mjs|820–833|&lt;callback>|for (const [name, o, balls] of [ ["food to drop", |Iterable or property set
tests/phase2-plan.mjs|12|xpFor|for (let l = 1; l &lt; level; l++) p += Math.floor(l + 300 * 2 ** (l / 7));|Counter or condition
tests/phase2-plan.mjs|50–54|resolve|while (made &lt; j.qty && rounds &lt; cap && ins.every(([p, per]) => bot.spareStock(|State or exit dependent
tests/phase2-plan.mjs|59|resolve|for (const req of questRequirements(q, (s) => S.lv[s] ?? 1).items) |Iterable or property set
tests/phase2-plan.mjs|59|resolve|for (const id of req.anyOf ?? [req.id]) |Iterable or property set
tests/phase2-plan.mjs|62|resolve|for (const s of ["attack", "strength", "defence", "hitpoints"]) S.lv[s] = (S.l|Counter or condition
tests/phase2-plan.mjs|75–88|play|for (; n &lt; maxSteps; n++) |Counter or condition
tests/phase2-plan.mjs|98|play|for (const x of trail) t.at(-1)?.[0] === x ? t.at(-1)[1]++ : t.push([x, 1]);|Counter or condition
tests/phase2-shop.mjs|9|buy|while (row && got &lt; n && row.n > 0 && cnt(995) >= price(row) && (st(row.id) \|\||State or exit dependent
tests/phase2-shop.mjs|23|prepCoinsOnlyAtNearestBank|for (const [id, c] of W.inv) |Iterable or property set
tests/phase2-shop.mjs|25|play|for (let r = 0; r &lt; rounds; r++) |Counter or condition
tests/phase2-shop.mjs|25|play|for (let i = 0; bot.activeJob && i &lt; 200; i++) await bot.runShopJob();|Counter or condition
tests/phase2-supply.mjs|13|add|for (; n > 0; n--) |Counter or condition
tests/phase2-supply.mjs|14|del|for (; n > 0; n--) |Counter or condition
tests/phase2-supply.mjs|16|run|for (const q of W.queue.filter((q) => q.at &lt;= clock)) |Iterable or property set
tests/phase2-supply.mjs|17|tick|for (let i = 0; i &lt; n; i++) |Counter or condition
tests/phase2-supply.mjs|51|delayUntil|for (let t = 0; t &lt; ms; t += 600) |Counter or condition
tests/phase2-supply.mjs|55|depositAllMatching|for (const i of [...W.inv]) if (f(|Iterable or property set
tests/phase2-supply.mjs|75|play|for (; used &lt; jobs; used++) |Counter or condition
tests/phase2-supply.mjs|75|play|while (bot.activeJob && steps++ &lt; 20000 && clock - t0 &lt; 5 * 3600000) |State or exit dependent
tests/phase3.mjs|18|drive|while (mins() &lt; max) |State or exit dependent
tests/phase3.mjs|23–33|planner|while (mins() &lt; max) |State or exit dependent
tests/phase3.mjs|42–47||for (const [from, to, tile] of [["west", "east", T(2660, 3290)], ["east", "wes|Iterable or property set
tests/phase3.mjs|53–60||for (const [name, me, dest, side, jewel] of [["glory, going west", T(2915, 315|Iterable or property set
tests/phase3.mjs|110|&lt;callback>|for (const seed of [1, 2, 3, 4, 5]) if (!await fareOf(|Iterable or property set
tests/phase3.mjs|113|&lt;callback>|for (const seed of [1, 2, 3, 4, 5]) if (!await fareOf(|Iterable or property set
tests/phase3.mjs|142|&lt;callback>|for (let i = 0; i &lt; 2; i++) |Counter or condition
tests/phase3.mjs|151|&lt;callback>|for (let i = 0; i &lt; 5; i++) await B().runEarnGoldJob();|Counter or condition
tests/phase3.mjs|179|&lt;callback>|for (const [l, w] of Object.entries(want)) |Iterable or property set
tests/phase3.mjs|188–189||for (const k of [0, 3, 6, 9, 10]) await test(`Barcrawl resume with $|Iterable or property set
tests/phase3.mjs|224–228|&lt;callback>|for (const f of ["services/navigation/boatBridge.js", "activities/skills/thiev|Iterable or property set
tests/phase3.mjs|226–227|&lt;callback>|for (const m of s.matchAll(/try \|Iterable or property set
tests/phase3.mjs|248|wake|for (const q of ["lost city", "rune mysteries"]) B().questMap.set(q, "complete|Counter or condition
tests/phase3.mjs|252–263|errand|while (mins() &lt; max && !done()) |State or exit dependent
tests/phase3.mjs|279–284|&lt;callback>|for (const [bank, says] of [[|Iterable or property set
tests/phase3.mjs|300|&lt;callback>|while ((step = await B().enterZanaris()) !== "inside" && tries++ &lt; 12) if (ste|State or exit dependent
tests/phase3_world.mjs|24–27|add|for (let k = 0; k &lt; (STACK.has(id) ? 1 : n); k++) |Counter or condition
tests/phase3_world.mjs|30|del|while (n > 0) |State or exit dependent
tests/phase3_world.mjs|53|advance|while (nextTick &lt;= end) |State or exit dependent
tests/phase3_world.mjs|83–87|damage|for (let k = 0; k &lt; 3; k++) |Counter or condition
tests/phase3_world.mjs|85|damage|for (const a of all) if (a.i.count > 0 && (!best \|\| (COST[a.i.id] ?? 1) > (COS|Counter or condition
tests/phase3_world.mjs|145|bar|for (let i = 0; i &lt; pages; i++) yield |Counter or condition
tests/phase3_world.mjs|149|bar|for (const d of ticks) yield d + 1;|Counter or condition
tests/phase3_world.mjs|206||for (let l = 1; l &lt; 99; l++) |Counter or condition
tests/phase3_world.mjs|207|lvl|while (l &lt; 99 && x >= LV[l]) l++;|State or exit dependent
tests/phase3_world.mjs|306|delayUntil|for (;;) |State or exit dependent
tests/phase3_world.mjs|309|depositAllMatching|for (const i of [...W.inv]) if (f(item(i))) |Iterable or property set
tests/phase3_world.mjs|357|makeBot|for (const id of Object.keys(W.bank)) bot.idNames.set(+id, NAMES[id] ?? `Item$|Iterable or property set
tests/phase4-planner.mjs|18|forCombat|for (let n = 1; ; n++) if (meleeCombatLevel((s) => combat(n)[s] ?? 1) >= want)|State or exit dependent
tests/phase4-planner.mjs|36|trainUntilReady|for (let i = 0; i &lt; max; i++) |Counter or condition
tests/phase4-planner.mjs|36|trainUntilReady|while (!b.questGoalReached(p)) |State or exit dependent
tests/phase4-planner.mjs|36|trainUntilReady|for (const k of ["attack", "strength", "defence", "hitpoints"]) W.lv[k]++;|Counter or condition
tests/phase4-planner.mjs|47–48||for (const id of ["treegnomevillage", "biohazard", "merlinscrystal"]) await te|Iterable or property set
tests/phase4-planner.mjs|59–63||for (const [side, home] of [["west", WEST], ["east", EAST]]) await test(`a str|Iterable or property set
tests/phase4-planner.mjs|62|&lt;callback>|for (let i = 0; i &lt; 60; i++) |Counter or condition
tests/phase4-planner.mjs|62|&lt;callback>|for (const p of next.quest.prereqQuests ?? []) if (b.questMap.get(normQuest(p)|Iterable or property set
tests/phase5-trade.mjs|12–18||for (const [key, [name, stackable]] of Object.entries(rows)) |Iterable or property set
tests/phase5-trade.mjs|22||for (const l of readFileSync(C + "/pack/obj.pack", "utf8").split("\n")) |Iterable or property set
tests/phase5-trade.mjs|23||for (const f of readdirSync(C + "/scripts", |Iterable or property set
tests/phase5-trade.mjs|23||for (const l0 of readFileSync(f, "utf8").split("\n")) |Iterable or property set
tests/phase5-trade.mjs|45|add|while (k &lt; n && inv.length &lt; cap) |State or exit dependent
tests/phase5-trade.mjs|46|del|for (let i = inv.length - 1; i >= 0 && k &lt; n; i--) if (inv[i].id === id) |Counter or condition
tests/phase5-trade.mjs|49|back|for (const i of p.tr.offer.splice(0)) add(p.inv, i.id, i.count, 99);|Counter or condition
tests/phase5-trade.mjs|51|space|for (const i of from.tr.offer) if (!(stacks(i.id) && cnt(to.inv, i.id) > 0) &&|Counter or condition
tests/phase5-trade.mjs|60|request|for (const [a, b] of [[p, q], [q, p]]) |Iterable or property set
tests/phase5-trade.mjs|65|accept|for (const x of [p, q]) |Iterable or property set
tests/phase5-trade.mjs|66|&lt;callback>|for (const x of [p, q]) x.tr.screen = "confirm";|Counter or condition
tests/phase5-trade.mjs|66|&lt;callback>|for (const x of [p, q]) x.tr.gap = false;|Counter or condition
tests/phase5-trade.mjs|67|accept|for (const [a, b] of [[p, q], [q, p]]) for (const i of a.tr.offer.splice(0)) |Iterable or property set
tests/phase5-trade.mjs|67|accept|for (const i of a.tr.offer.splice(0)) |Iterable or property set
tests/phase5-trade.mjs|67|accept|for (const x of [p, q]) |Iterable or property set
tests/phase5-trade.mjs|75|depositAllMatching|for (const i of [...p.inv]) if (f(view(i))) |Iterable or property set
tests/phase5-trade.mjs|77|delayUntil|while (!f()) |State or exit dependent
tests/phase5-trade.mjs|88|walkResilient|for (let i = 0; i &lt; 60 && cheb(me().t, d) > (o?.radius ?? 1); i++) |Counter or condition
tests/phase5-trade.mjs|93|postMessage|for (const c of chans) if (c !== this && c.n === this.n) |Iterable or property set
tests/phase5-trade.mjs|101|&lt;callback>|for (const f of p.setup ?? []) f(b);|Counter or condition
tests/phase5-trade.mjs|104|walk|for (let i = 0; i &lt; (p.longStep ?? 25) && cheb(p.t, d) > r; i++) |Counter or condition
tests/phase5-trade.mjs|111–112|life|while (p.run) |State or exit dependent
tests/phase5-trade.mjs|115|tot|for (const p of P) |Iterable or property set
tests/phase5-trade.mjs|115|tot|for (const [id, n] of p.bank) m.set(id, (m.get(id) ?? 0) + n);|Counter or condition
tests/phase5-trade.mjs|115|tot|for (const i of [...p.inv, ...p.tr.offer]) |Iterable or property set
tests/phase5-trade.mjs|115|sim|for (const [k, v] of tot()) start.set(k, v);|Counter or condition
tests/phase5-trade.mjs|117|sim|while (heap.length && clock &lt; end && guard++ &lt; 3e6) |State or exit dependent
tests/phase5-trade.mjs|144|&lt;callback>|while (free(p)) p.inv.push(|State or exit dependent
tests/phase5-trade.mjs|145|&lt;callback>|while (free(P[1])) P[1].inv.push(|State or exit dependent
tests/phase5-trade.mjs|147||for (const who of ["Boss", "Alice"]) await sim(`$|Iterable or property set
tests/phase5-trade.mjs|151|&lt;callback>|for (const p of P) if (p.bot.meshTransfer) p.bot.meshTransfer.arrivedAt = cloc|Counter or condition
tests/phase5-trade.mjs|171|&lt;callback>|for (const x of [...store.keys()]) if (x.includes(":outbox:")) store.set(x, JS|Iterable or property set
tests/phase5-trade.mjs|185||for (const l of [0.2, 0.5]) await sim(`$|Iterable or property set
tests/phase5-trade.mjs|208|plan|for (const k of [...store.keys()]) if (/qm_directive\|outbox/.test(k)) store.de|Counter or condition
tests/phase5-trade.mjs|223–224||for (const [who, coins] of [["rich", 120000], ["poor", 5000]]) await sim(`P7 a|Iterable or property set
tests/phase5-trade.mjs|229|&lt;callback>|for (const [part, per] of j.recipe.inputs) me0.bank.set(part, me0.bank.get(par|Counter or condition
tests/phase5-trade.mjs|268–275||for (const who of ["Boss", "Alice", ""]) for (const back of [0, 600]) |Iterable or property set
tests/phase5-trade.mjs|268–275||for (const back of [0, 600]) |Iterable or property set
tests/phase5-trade.mjs|280–290||for (const who of ["Boss", "Alice", ""]) for (const back of [0, 600]) |Iterable or property set
tests/phase5-trade.mjs|280–290||for (const back of [0, 600]) |Iterable or property set
tests/phase5-trade.mjs|284|&lt;callback>|for (const k of keys) localStorage.setItem(k, JSON.stringify(|Iterable or property set
tests/phase5-trade.mjs|288|&lt;callback>|for (const k of keys) |Iterable or property set
tests/phase5-trade.mjs|294–304||for (const [who, method, after] of [[0, "finishMeshTransfer", false], [0, "cre|Iterable or property set
tests/phase5-trade.mjs|350–354|&lt;callback>|for(const p of P)|Iterable or property set
tests/phase7.mjs|12|xpFor|for (let l = 1; l &lt; level; l++) p += Math.floor(l + 300 * 2 ** (l / 7));|Counter or condition
tests/phase7.mjs|13|levelOf|while (l &lt; 99 && xp >= xpFor(l + 1)) l++;|State or exit dependent
tests/phase7.mjs|28|add|while (got &lt; n && W.inv.length &lt; 28) |State or exit dependent
tests/phase7.mjs|31|del|while (n > 0) |State or exit dependent
tests/phase7.mjs|61|pump|while (typeof W.dlg[0] === "function") W.dlg.shift()();|State or exit dependent
tests/phase7.mjs|90|delayUntil|while (true) |State or exit dependent
tests/phase7.mjs|110|depositAllMatching|for (const i of [...W.inv]) if (f(item(i))) |Iterable or property set
tests/phase7.mjs|118|open|for (let i = 0; i &lt; 3 && !W.shop; i++) |Counter or condition
tests/phase7.mjs|160|audited|for (const id of W.bank.keys()) bot.idNames.set(id, nameOf(id));|Counter or condition
tests/phase7.mjs|182|runShop|for (let i = 0; i &lt; 80 && bot.activeJob; i++) await bot.runShopJob();|Counter or condition
tests/phase7.mjs|210|&lt;callback>|for (let i = 0; i &lt; 3; i++) await bot.runGatherJob();|Counter or condition
tests/r10-qm-stock.mjs|47|&lt;callback>|for(const id of [313,884,877,866,1939])assert.deepEqual([isMeshTransferStackab|Counter or condition
tests/r11-review-a1.mjs|69|&lt;callback>|for(const id of names)b.mesh.peers.set(id,|Iterable or property set
tests/r11-review-a1.mjs|85|&lt;callback>|for(const p of bots)stay+=await p.runQmHold()?1:0;|Counter or condition
tests/r11-review-a1.mjs|92|&lt;callback>|for(const k of ["extraWanted","sourceFails","questDeaths","gearAsked","toolUpg|Counter or condition
tests/r11-review-a1.mjs|106|&lt;callback>|for(const id of [589,669,2958,884,313,1939])assert.deepEqual(idsForItem(id),[i|Counter or condition
tests/r12-recheck-a1.mjs|24|&lt;callback>|for(const k of ["extraWanted","sourceFails","questDeaths","gearAsked","toolUpg|Counter or condition
tests/r12-recheck-a1.mjs|42|handout|for(const p of peers)b.mesh.peers.set(p.peerId,|Iterable or property set
tests/r12-recheck-a1.mjs|44|run|for(let i=0;i&lt;n&&!pings.length&&!end;i++)|Counter or condition
tests/r12-recheck-a1.mjs|77|starter|for(const p of peers)for(const it of p.items)|Iterable or property set
tests/r12-recheck-a1.mjs|77|starter|for(const it of p.items)|Iterable or property set
tests/r12-recheck-a1.mjs|80|starter|for(const p of peers)b.mesh.peers.set(p.peerId,|Iterable or property set
tests/r13-recheck2-a1.mjs|28|onTheSpot|for(let i=0;i&lt;4&&!pings.length;i++)|Counter or condition
tests/r14-fleet-logs.mjs|26|&lt;callback>|for(const r of RECIPES.filter(r=>r.skill==="cooking"))assert.ok(!r.inputs.some|Counter or condition
tests/r14-fleet-logs.mjs|31|&lt;callback>|for(const r of RECIPES.filter(r=>r.skill==="cooking"))assert.ok(RAW_SET.has(lc|Iterable or property set
tests/r14-fleet-logs.mjs|34–38|&lt;callback>|for(const st of ["not_started","in_progress","unknown",null])|Iterable or property set
tests/r14-fleet-logs.mjs|36|&lt;callback>|for(const id of MEATS)|Iterable or property set
tests/r14-fleet-logs.mjs|45|&lt;callback>|for(let i=0;i&lt;9;i++)await b.cookRaw();|Counter or condition
tests/r14-fleet-logs.mjs|54|&lt;callback>|while(b.activeJob&&n++&lt;20)await b.runTrainJob();|State or exit dependent
tests/r14-fleet-logs.mjs|60|boss|for(const p of peers)for(const it of p.items)|Iterable or property set
tests/r14-fleet-logs.mjs|60|boss|for(const it of p.items)|Iterable or property set
tests/r14-fleet-logs.mjs|64|boss|for(const p of peers)b.mesh.peers.set(p.peerId,|Iterable or property set
tests/r15-qm-shops.mjs|28|blocks|for(const p of all.filter(f=>f.endsWith(ext)))|Iterable or property set
tests/r15-qm-shops.mjs|28|blocks|for(const l of readFileSync(p,"utf8").split(/\r?\n/))|Iterable or property set
tests/r15-qm-shops.mjs|31–34|&lt;callback>|for(const [id,s] of slow)|Iterable or property set
tests/r15-qm-shops.mjs|39|&lt;callback>|for(const [id] of slow)assert.equal(bot.resolveShopSource(id),null);|Counter or condition
tests/r15-qm-shops.mjs|58|&lt;callback>|for(const [id,npc] of [[LEGS,"Scavvo"],[SKIRT,"Scavvo"]])b.noteQmShelf(SHOP_OP|Counter or condition
tests/r15-qm-shops.mjs|87|&lt;callback>|for(const src of [none,some])|Iterable or property set
tests/r15-qm-shops.mjs|87|&lt;callback>|for(const id of [SCIM,CHAIN,LEGS,1163,1201,1359])assert.ok(n.includes(id),Stri|Counter or condition
tests/r15-qm-shops.mjs|87|&lt;callback>|for(const id of [1331,1111,1161,1073])assert.ok(!n.includes(id));|Counter or condition
tests/r16-drop-hunt.mjs|24|&lt;callback>|for(const camp of all)assert.ok(list.filter(j=>j.hunt===camp).length&lt;=PVM_CAMP|Counter or condition
tests/r16-drop-hunt.mjs|26|&lt;callback>|for(const j of list)assert.ok(DROP_HUNTS[j.id].includes(j.hunt));|Counter or condition
tests/r16-drop-hunt.mjs|49|&lt;callback>|for(const o of [|Iterable or property set
tests/r16-drop-hunt.mjs|55|&lt;callback>|for(const o of [|Iterable or property set
tests/r16-drop-hunt.mjs|70|&lt;callback>|for(const t of [new Tile(2700,9564),new Tile(2660,9562),new Tile(2660,9585),ne|Iterable or property set
tests/r17-amulet-order.mjs|56|&lt;callback>|for(let i=0;i&lt;3;i++)assert.equal(b.startAmuletStep(|Counter or condition
tests/r17-amulet-order.mjs|58|&lt;callback>|for(let i=0;i&lt;6;i++)|Counter or condition
tests/r17-amulet-order.mjs|64|&lt;callback>|for(const s of ENCHANT_SPELLS)assert.ok(page.includes("action="+s.spellNames[0|Iterable or property set
tests/r18-mountain.mjs|15|&lt;callback>|for(const [level,ok] of [[3,false],[76,false],[77,true],[126,true]])assert.equ|Iterable or property set
tests/r19-supply-policy.mjs|46–52|&lt;callback>|for(const mode of ["quartermaster","independent"])|Iterable or property set
tests/r19-supply-policy.mjs|50|&lt;callback>|for(const id of ["pickup","shop","quest_supply","gather"])assert.equal(!!b.act|Iterable or property set
tests/r19-supply-policy.mjs|69|&lt;callback>|for(let i=0;i&lt;9;i++)assert.equal(b.tryStartQmJob(),false);|Counter or condition
tests/r19-supply-policy.mjs|112–113|&lt;callback>|for(const [unf,sec] of [[99,231],[97,223]])|Iterable or property set
tests/r19-supply-policy.mjs|161|&lt;callback>|for(const [busy,who] of [["other_delivery","a"],["low_hp","a"],["mid_quest","b|Iterable or property set
tests/r20-trade-ledger.mjs|61–64|&lt;callback>|for(const wrong of [|Iterable or property set
tests/r22-readiness.mjs|13|&lt;callback>|for(const dt of [0,59999,1,3600000])|Iterable or property set
tests/r22-readiness.mjs|42|&lt;callback>|for(const n of on)Object.assign(n,|Iterable or property set
tests/r22-readiness.mjs|45|&lt;callback>|for(const k of ["leaveFightForQm","breakForQuartermaster","isClearOfFight"])b[|Counter or condition
tests/r22-readiness.mjs|74|&lt;callback>|for(const k of ["breakForQuartermaster","isClearOfFight"])b[k]=dl[k];|Counter or condition
tests/r23-storage-read.mjs|23–38||for(const mode of ["normal","throw once","bad JSON","bad shape"])|Iterable or property set
tests/r23-storage-read.mjs|39–49||for(const fault of [false,true])test(fault?"peer read failed":"peer conflict c|Iterable or property set
tests/r23-storage-read.mjs|68–71|&lt;callback>|for(const [name,role] of [["Boss","donor"],["Alice","receiver"]])for(const bad|Iterable or property set
tests/r23-storage-read.mjs|68–71|&lt;callback>|for(const bad of ["|Iterable or property set
tests/r23-storage-read.mjs|70|&lt;callback>|for(let i=0;i&lt;3;i++)|Counter or condition
tests/r23-storage-read.mjs|74–81|&lt;callback>|for(const role of ["donor","receiver"])for(const mode of ["throws","|Iterable or property set
tests/r23-storage-read.mjs|74–81|&lt;callback>|for(const mode of ["throws","|Iterable or property set
tests/r23-storage-read.mjs|79|&lt;callback>|for(let i=0;i&lt;3;i++)|Counter or condition
tests/r23-storage-read.mjs|89|bot|for(const k of ["priceHistory","extraWanted","fleetStock","gearAsked","toolUpg|Iterable or property set
tests/r23-storage-read.mjs|99|&lt;callback>|for(const bad of ["|Iterable or property set
tests/r23-storage-read.mjs|99|&lt;callback>|for(let i=0;i&lt;3;i++)|Counter or condition
tests/r23-storage-read.mjs|120–125||for(const row of [null,[960]])test("malformed saved fleetStock row "+JSON.stri|Iterable or property set
tests/r23-storage-read.mjs|126–130||for (const state of ["traded","canceled"])test("valid peer result "+state,()=>|Iterable or property set
tests/r23-storage-read.mjs|135–138|&lt;callback>|for(const o of bad)|Iterable or property set
tests/r23-storage-read.mjs|136–137|&lt;callback>|for(let i=0;i&lt;2;i++)|Counter or condition
tests/r23-storage-read.mjs|139|&lt;callback>|for(const o of [|Iterable or property set
tests/r23-storage-read.mjs|143|&lt;callback>|for(const agreement of [[],[|Iterable or property set
tests/r23-storage-read.mjs|148–151|&lt;callback>|for(const o of [|Iterable or property set
tests/r24-fight-kit.mjs|28–29|&lt;callback>|for(const [make,run] of [[camp,"pvmCampBank"],[train,"combatBank"]])|Iterable or property set
tests/r24-fight-kit.mjs|32–33|&lt;callback>|for(const [make,run] of [[camp,"pvmCampBank"],[train,"combatBank"]])|Iterable or property set
tests/r24-fight-kit.mjs|32|&lt;callback>|for(let i=0;i&lt;6&&b.activeJob;i++)await b[run](j);|Counter or condition
tests/r24-fight-kit.mjs|49–50|&lt;callback>|for(const f of [()=>|Iterable or property set
tests/r24-fight-kit.mjs|50|&lt;callback>|for(let i=0;i&lt;3;i++)|Counter or condition
tests/r24-fight-kit.mjs|59|&lt;callback>|for(let i=0;i&lt;5&&b.activeJob;i++)await b.pvmCampBank(j);|Counter or condition
tests/r24-fight-kit.mjs|63|&lt;callback>|for(let i=0;i&lt;3;i++)assert.equal(await b.startJiveDragons(|Counter or condition
tests/r24-fight-kit.mjs|70|&lt;callback>|for(let i=0;i&lt;3;i++)assert.equal(await b.readyToStrike(j),false);|Counter or condition
tests/r24-fight-kit.mjs|80|run|for(let i=0;i&lt;5&&b.activeJob&&j.phase==="bank";i++)await b.runTalismanHuntJob(|Counter or condition
tests/r25-gnome-pipe.mjs|14|walkResilient|while(me.x!==d.x\|\|me.z!==d.z)|State or exit dependent
tests/r25-gnome-pipe.mjs|14|delayTicks|for(let i=0;i&lt;n;i++)await nextTick();|Counter or condition
tests/r25-gnome-pipe.mjs|14|delayUntil|while(!f()&&tick&lt;end)await nextTick();|State or exit dependent
tests/r25-gnome-pipe.mjs|21–26|world|for(let i=0;i&lt;bots;i++)|Counter or condition
tests/r25-gnome-pipe.mjs|27|world|for(let i=0;i&lt;strangers;i++)all.push(|Counter or condition
tests/r25-gnome-pipe.mjs|33–55|run|for(;ticks-->0;tick++)|Counter or condition
tests/r25-gnome-pipe.mjs|34|run|for(const f of w.later.splice(0))f();|Counter or condition
tests/r25-gnome-pipe.mjs|37–44|run|for(const p of [...w.all].sort((a,b)=>a.own-b.own))|Iterable or property set
tests/r25-gnome-pipe.mjs|46–54|run|for(const p of w.all.filter(b=>b.own&&!b.gone))|Iterable or property set
tests/r25-gnome-pipe.mjs|59|&lt;callback>|for(const mesh of [true,false])|Iterable or property set
tests/r25-gnome-pipe.mjs|72|&lt;callback>|for(const p of own(w))|Iterable or property set
tests/r25-gnome-pipe.mjs|75|&lt;callback>|for(const p of own(w))assert.ok(p.laps>=10,JSON.stringify([p.id,p.laps,p.skips|Counter or condition
tests/r25-gnome-pipe.mjs|83|&lt;callback>|for(const p of own(w).slice(0,2))p.gone=tick;|Counter or condition
tests/r25-gnome-pipe.mjs|83|&lt;callback>|for(const p of own(w).slice(2))assert.ok(p.laps>=3&&p.skips&lt;=2,JSON.stringify(|Counter or condition
tests/r28-wilderness.mjs|13|&lt;callback>|for(const [x,z,inside] of [[3094,3519,false],[3094,3520,true],[2943,3525,false|Iterable or property set
tests/r28-wilderness.mjs|16–18|&lt;callback>|for(const blocked of [true,false])|Iterable or property set
tests/r31-handoffs.mjs|27|&lt;callback>|for(let i=0;i&lt;12;i++)b.noteMeetingFailed("Alice",b.pickQmMeeting(west).tile);|Counter or condition
tests/r31-handoffs.mjs|37|&lt;callback>|for(const id of ["a","b"])b.mesh.peers.set(id,|Iterable or property set
tests/r31-handoffs.mjs|39|&lt;callback>|for(const id of ["a","b"])b.mesh.peers.get(id).at=clock+60000;|Counter or condition
tests/r31-handoffs.mjs|51|&lt;callback>|for(let i=0;i&lt;5;i++)assert.equal(b.go(5,true),true);|Counter or condition
tests/r31-handoffs.mjs|68|walk|for(const s of steps)|Iterable or property set
tests/r31-handoffs.mjs|104|plan|for(let i=0;i&lt;n;i++)|Counter or condition
tests/r31-handoffs.mjs|117|&lt;callback>|for(const coins of [119,0,undefined])assert.equal(meet(CATHERBY,|Iterable or property set
tests/r31-handoffs.mjs|130–131|&lt;callback>|for(const his of [true,false])|Iterable or property set
tests/r31-handoffs.mjs|134|&lt;callback>|for(const k of LIST.filter(k=>k.side==="west"))b.noteMeetingFailed("Alice",k.t|Counter or condition
tests/r31-handoffs.mjs|142|&lt;callback>|for(let i=0;i&lt;3;i++)w.noteBankRoute(up,false);|Counter or condition
tests/r31-handoffs.mjs|146|signAfter|for(const a of answers)|Iterable or property set
tests/r31-handoffs.mjs|154|&lt;callback>|for(const wait of [0,59000,1000,1000])|Iterable or property set
tests/r32-bank-list.mjs|13|look|for(const [k,x] of Object.entries(v))|Iterable or property set
tests/r32-bank-list.mjs|14|&lt;callback>|for(const [m,o] of [["world",world],["combat",combat]])for(const [k,v] of Obje|Iterable or property set
tests/r32-bank-list.mjs|14|&lt;callback>|for(const [k,v] of Object.entries(o))look(v,`$|Iterable or property set
tests/r32-bank-list.mjs|19|&lt;callback>|for(const b of LIST)|Iterable or property set
tests/r32-bank-list.mjs|27|&lt;callback>|for(const a of LIST)for(const b of LIST)if(a!==b&&lv(a.tile)===lv(b.tile))asse|Iterable or property set
tests/r32-bank-list.mjs|27|&lt;callback>|for(const b of LIST)if(a!==b&&lv(a.tile)===lv(b.tile))assert.ok(dist(a.tile,b.|Iterable or property set
tests/r32-bank-list.mjs|32–34|&lt;callback>|for(const |Iterable or property set
tests/r32-bank-list.mjs|32–34|&lt;callback>|for(const l of readFileSync(`$|Iterable or property set
tests/r33-account-plan.mjs|146–214|&lt;callback>|for (let i = 0; i &lt; 250; i++) |Counter or condition
tests/r33-account-plan.mjs|153–156|&lt;callback>|for (let j = 0; j &lt; stacks; j++) |Counter or condition
tests/r33-account-plan.mjs|159–167|&lt;callback>|for (const q of QUEST_CATALOG) |Iterable or property set
tests/r33-account-plan.mjs|191–196|&lt;callback>|for (const qt of p1.questSkillTargets) |Iterable or property set
tests/r33-account-plan.mjs|197–209|&lt;callback>|for (const c of p1.candidates) |Iterable or property set
tests/r33-account-plan.mjs|210–213|&lt;callback>|for (const bp of p1.bankPlans.values()) |Iterable or property set
tests/r33-account-plan.mjs|211–212|&lt;callback>|for (const st of bp.steps) assert.equal(st.executable, true);|Counter or condition
tests/r35-qm-shop-memory.mjs|67–71|&lt;callback>|for (const wait of [20, 40, 60, 60]) |Iterable or property set
tests/r36-shop-list.mjs|20–27|&lt;callback>|for (const [id, rows] of Object.entries(before)) |Iterable or property set
tests/r36-shop-list.mjs|23–24|&lt;callback>|for (const row of rows) assert.deepEqual(asBefore(kept.find((r) => place(r) ==|Iterable or property set
tests/r36-shop-list.mjs|58–72|&lt;callback>|for (const [key, shop] of Object.entries(SHOPS)) |Iterable or property set
tests/r36-shop-list.mjs|63–64|&lt;callback>|for (const need of Object.keys(shop.needs ?? |Iterable or property set
tests/r36-shop-list.mjs|67–71|&lt;callback>|for (const g of shop.goods) |Iterable or property set
tests/r36-shop-list.mjs|77–78|&lt;callback>|for (const s of HERBLORE_SECONDARY_SOURCES.filter((x) => x.shopNpc)) assert.ok|Iterable or property set
tests/r37-shop-entry.mjs|52–56|&lt;callback>|for (const [key, shop] of Object.entries(SHOPS)) |Iterable or property set
tests/r37-shop-entry.mjs|54–55|&lt;callback>|for (const row of rows) assert.equal(own(row).text, own(shop).text, `$|Iterable or property set
tests/r37-shop-entry.mjs|62–67|&lt;callback>|for (const |Iterable or property set
tests/r37-shop-entry.mjs|65–66|&lt;callback>|for (const [key, shop] of Object.entries(SHOPS)) assert.deepEqual(boss.peerSho|Iterable or property set
tests/r37-shop-entry.mjs|73–78|&lt;callback>|for (const q of SHOP_QUESTS) |Iterable or property set
tests/r38-shop-unlocks.mjs|66|&lt;callback>|for (let i = 0; i &lt; 8; i++) look(b, 600);|Counter or condition
tests/r38-shop-unlocks.mjs|68|&lt;callback>|for (const q of ["Dragon Slayer", "Priest in Peril", "Heroes' Quest", "Shilo V|Counter or condition
tests/r39-guild-shilo-shops.mjs|35–40|&lt;callback>|for (here of [new Tile(2950, 3210), new Tile(3185, 3440), new Tile(2655, 3283)|Iterable or property set
tests/r39-guild-shilo-shops.mjs|36–40|&lt;callback>|for (const [id, rows] of Object.entries(SHOP_OPTIONS)) |Iterable or property set
tests/r39-guild-shilo-shops.mjs|67–73|blocks|for (const f of files.filter((p) => p.endsWith(ext) && (own === no \|\| !p.inclu|Iterable or property set
tests/r39-guild-shilo-shops.mjs|69–72|blocks|for (const l of readFileSync(f, "utf8").split(/\r?\n/).map((x) => x.trim())) |Iterable or property set
tests/r39-guild-shilo-shops.mjs|79–88|&lt;callback>|for (const key of NEW) |Iterable or property set
tests/r4-settlement.mjs|61–76||for (const [label,role,observe] of [ ["donor partial","donor",()=>pack(1,15)],|Iterable or property set
tests/r40-shop-trip.mjs|41–55|&lt;callback>|for (const at of [SEERS, VARROCK, FALADOR]) |Iterable or property set
tests/r40-shop-trip.mjs|42–54|&lt;callback>|for (const list of LISTS) |Iterable or property set
tests/r40-shop-trip.mjs|45–46|&lt;callback>|for (const [id] of list) assert.ok(total(queue, id) > 0, `item $|Iterable or property set
tests/r40-shop-trip.mjs|47–51|&lt;callback>|for (const e of queue) |Iterable or property set
tests/r40-shop-trip.mjs|58–71|&lt;callback>|for (const at of [SEERS, VARROCK, FALADOR]) |Iterable or property set
tests/r40-shop-trip.mjs|59–70|&lt;callback>|for (const list of LISTS.map((l) => l.slice(0, 2))) |Iterable or property set
tests/r40-shop-trip.mjs|65–69|&lt;callback>|for (const a of keys) for (const c of keys) |Iterable or property set
tests/r40-shop-trip.mjs|65–69|&lt;callback>|for (const c of keys) |Iterable or property set
tests/r40-shop-trip.mjs|106–107|&lt;callback>|for (const [climb, qty, gone] of [[10, 1000, 0], [30, 200, 50], [20, 5, 400]])|Iterable or property set
tests/r40-shop-trip.mjs|130–131|&lt;callback>|for (let i = 0; i &lt; 3; i++) await b.runQuartermasterJob();|Counter or condition
tests/r40-shop-trip.mjs|141–149|&lt;callback>|for (const list of LISTS) |Iterable or property set
tests/r40-shop-trip.mjs|147–148|&lt;callback>|for (const [id] of list) assert.equal(total(again, id), total(rest, id));|Counter or condition
tests/r40-shop-trip.mjs|159–164|blocks|for (const f of readdirSync(`$|Iterable or property set
tests/r40-shop-trip.mjs|161–163|blocks|for (const l of readFileSync(`$|Iterable or property set
tests/r40-shop-trip.mjs|170–182|&lt;callback>|for (const [key, shop] of Object.entries(SHOPS)) |Iterable or property set
tests/r41-shop-orders.mjs|11|buy|for (let i = 0; i &lt; got; i++) pack.push(|Counter or condition
tests/r41-shop-orders.mjs|19–22||for (const [path, key] of [["mesh/mesh.js", "isMeshEnabled"], ["activities/uti|Iterable or property set
tests/r41-shop-orders.mjs|61–62|&lt;callback>|for (const o of [|Iterable or property set
tests/r41-shop-orders.mjs|148|&lt;callback>|for (let i = 0; i &lt; 3; i++) |Counter or condition
tests/r41-shop-orders.mjs|153–158|&lt;callback>|for (const own of [0, 1]) |Iterable or property set
tests/r42-unlock-advice.mjs|14–16||for (const [path, key] of [["mesh/mesh.js", "isMeshEnabled"], ["mesh/quarterma|Iterable or property set
tests/r43-zanaris.mjs|53|&lt;callback>|for (const put of [() => |Iterable or property set
tests/r43-zanaris.mjs|58|&lt;callback>|while (b.activeJob && ticks++ &lt; 20) await b.runCombatJob();|State or exit dependent
tests/r43-zanaris.mjs|75|&lt;callback>|for (const put of [() => bank.set(772, 1), () => |Iterable or property set
tests/r43-zanaris.mjs|76|&lt;callback>|for (const o of [|Iterable or property set
tests/r43-zanaris.mjs|85|&lt;callback>|for (const q of [LOST_CITY_QUEST, DRAMEN_STAFF_QUEST]) |Iterable or property set
tests/r44-log-buttons.mjs|36–40|click|for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click|Iterable or property set
tests/r44-log-buttons.mjs|61|&lt;callback>|for (const type of ["pointerdown", "mousedown", "mouseup"]) heard.get(type)(|Iterable or property set
tests/r44-log-buttons.mjs|100|&lt;callback>|for (const [x, y, w, h] of [...rects, ...areas.map((a) => [a.x, a.y, a.w, a.h]|Iterable or property set
tests/r44-log-buttons.mjs|138|&lt;callback>|for (let i = 0; i &lt; 300; i++) |Counter or condition
tests/r44-log-buttons.mjs|144|spy|for (const n of names) bot[n] = async (...a) => |Iterable or property set
tests/r44-log-buttons.mjs|206–210|&lt;callback>|for (const [o, want] of [[|Iterable or property set
tests/r44-log-buttons.mjs|222|&lt;callback>|for (let i = 0; i &lt; 20; i++) |Counter or condition
tests/r44-log-buttons.mjs|229–233|&lt;callback>|for (const gone of [(b) => combatCannonMethods.hearCannon.call(b, "Your cannon|Iterable or property set
tests/r44-log-buttons.mjs|238|lost|for (let i = 0; i &lt; 100; i++) |Counter or condition
tests/r44-log-buttons.mjs|249–254|&lt;callback>|for (const [start, dropped] of [[2, 3], [0, 5], [4, 1], [5, 0]]) for (const ow|Iterable or property set
tests/r44-log-buttons.mjs|249–254|&lt;callback>|for (const own of [false, true]) |Iterable or property set
tests/r44-log-buttons.mjs|258–263|&lt;callback>|for (const [slots, health] of [[2, 1], [28, 0.2]]) |Iterable or property set
tests/r44-log-buttons.mjs|261|&lt;callback>|for (let i = 0; i &lt; 12 && bot.activeJob; i++) await bot.stepSkip();|Counter or condition
tests/r44-log-buttons.mjs|268|&lt;callback>|for (let i = 0; i &lt; 5; i++) await bot.stepSkip();|Counter or condition
tests/r44-log-buttons.mjs|270|&lt;callback>|for (let i = 0; i &lt; 3; i++) await bot.stepSkip();|Counter or condition
tests/r44-log-buttons.mjs|360|&lt;callback>|for (let i = 0; i &lt; 9; i++) |Counter or condition
tests/r44-log-buttons.mjs|376|&lt;callback>|for (const bad of [|Iterable or property set
tests/r44-log-buttons.mjs|380–385|&lt;callback>|for (const [phase, tries] of [["pickup", 0], ["pickup", 7], ["return", 7], ["f|Iterable or property set
tests/r44-log-buttons.mjs|383|&lt;callback>|for (let i = 0; i &lt; 6 && bot.activeJob; i++) await bot.runCannonJob();|Counter or condition
tests/r44-log-buttons.mjs|393|run|for (let i = 0; i &lt; 12 && bot.activeJob; i++, clock += 600) await bot.stepSkip|Counter or condition
tests/r44-log-buttons.mjs|418–422|run|for (; i &lt; 40 && bot.activeJob; i++, clock += 600) |Counter or condition
tests/r44-open-trades.mjs|21|delayUntil|for (const end = clock + ms; !f(); await sleep(300)) if (clock >= end) return |Counter or condition
tests/r44-open-trades.mjs|43–46|&lt;callback>|for (let i = 0; i &lt; 60 && b.activeDeal; i++) |Counter or condition
tests/r44-open-trades.mjs|72|&lt;callback>|for (let i = 0; i &lt; 60 && b.activeDeal; i++) |Counter or condition
tests/r44-open-trades.mjs|89|&lt;callback>|for (let i = 0; i &lt; 30 && b.activeDeal; i++) await b.handleTrade();|Counter or condition
tests/r44-open-trades.mjs|105|partnerTrade|for (let i = 0; i &lt; 30 && T.screen && !T.accepts; i++) await b.questPartnerWin|Counter or condition
tests/r45-dist-current.mjs|7–12||for (const file of ["dist/maxplanner.js", "dist/maxplanner.min.js"]) test(`$|Iterable or property set
tests/r46-round-endings.mjs|32|run|for (const end = clock + ms; clock &lt; end && b.qmSession; clock += step) await |Counter or condition
tests/r46-round-endings.mjs|46|&lt;callback>|for (let i = 0; i &lt; 4; i++) |Counter or condition
tests/r46-round-endings.mjs|57|&lt;callback>|for (; clock - from &lt; 20 * MIN && b.qmSession; clock += 600) await b.runQuarte|Counter or condition
tests/r46-round-endings.mjs|64–69||for (const phase of ["audit_hub", "sync_banks"]) test(`a bank that stays shut |Iterable or property set
tests/r46-round-endings.mjs|83|&lt;callback>|while (b.qmSession.phase === "buy_hub" && clock - from &lt; 30 * MIN) await b.run|State or exit dependent
tests/r46-round-endings.mjs|88|&lt;callback>|while (b.qmSession.phase === "buy_hub" && clock - from &lt; 30 * MIN) await b.run|State or exit dependent
tests/r47-unclear-trades.mjs|32–33|&lt;callback>|for(const o of [|Iterable or property set
tests/r48-haul.mjs|44|run|while (b.qmSession && clock - from &lt; 30 * MIN) |State or exit dependent
tests/r48-haul.mjs|45–53||for (const phase of ["buy_shop", "distribute"]) |Iterable or property set
tests/r49-shop-coins.mjs|14|buy|while (g && got &lt; qty && g.count > 0 && (purse?.count ?? 0) >= priceOf(g)) |State or exit dependent
tests/r49-shop-coins.mjs|38|run|for (let i = 0; i &lt; 200 && b.qmSession.phase === "buy_shop" && b.qmSession.sho|Counter or condition
tests/r49-shop-coins.mjs|52–53|&lt;callback>|for (const shop of Object.values(SHOP_OPTIONS).flat().filter((s) => s.npc && s|Iterable or property set
tests/r49-shop-coins.mjs|52–53|&lt;callback>|for (const qty of [1, 3, 4, 28]) assert.ok(b.qmPurseFor([|Iterable or property set
tests/r5-navigation.mjs|34|&lt;callback>|for(const [x,z] of [[2917,3058],[2944,3041],[2946,3041],[2999,3043],[3010,3070|Iterable or property set
tests/r5-navigation.mjs|35|&lt;callback>|for(const [x,z] of [[3200,3100],[2999,3071],[3011,3043],[2999,3004],[2946,3205|Iterable or property set
tests/r5-navigation.mjs|59–61|&lt;callback>|for(const [key,fn] of [["modals",questMainModal],["ifText",questComponentText]|Iterable or property set
tests/r5-navigation.mjs|68–72||for(const mode of ["rejected","unchanged","closed"]) test("Tribal Totem confir|Iterable or property set
tests/r5-navigation.mjs|73–82||for(const [mode,out] of [["rejected",null],["unchanged",null],["sink","sink"],|Iterable or property set
tests/r5-navigation.mjs|97|&lt;callback>|for(let i=0;i&lt;8;i++) await auditMethods.auditAtNearestBank.call(b);|Counter or condition
tests/r5-navigation.mjs|109–122||for (const outcome of ["rejected","silent","existing modal","new book"]) |Iterable or property set
tests/r50-qm-senders.mjs|30|&lt;callback>|for (const cfg of ["boss", ""]) assert.equal(bot([presence("q", "Boss")], |Iterable or property set
tests/r50-qm-senders.mjs|33–38|&lt;callback>|for (const cfg of ["boss", ""]) |Iterable or property set
tests/r50-qm-senders.mjs|47–52|&lt;callback>|for (const cfg of ["boss", ""]) for (const how of ["storage", "queue"]) |Iterable or property set
tests/r50-qm-senders.mjs|47–52|&lt;callback>|for (const how of ["storage", "queue"]) |Iterable or property set
tests/r50-qm-senders.mjs|63|&lt;callback>|for (const o of [|Iterable or property set
tests/r50-qm-senders.mjs|74–77|&lt;callback>|for (const [id, yes] of [["q", true], ["x", false]]) for (const pkt of [from(i|Iterable or property set
tests/r50-qm-senders.mjs|74–77|&lt;callback>|for (const pkt of [from(id), sync(id)]) |Iterable or property set
tests/r6-sites.mjs|31|load|for (const b of bots) if (b.activeJob.site) m.set(b.activeJob.site.key, (m.get|Counter or condition
tests/r6-sites.mjs|33|run|for (let t = 0; t &lt; seconds; t += 5) |Counter or condition
tests/r6-sites.mjs|33|run|for (const b of bots) b.step();|Counter or condition
tests/r6-sites.mjs|33|run|for (const b of bots) b.beat();|Counter or condition
tests/r6-sites.mjs|37|&lt;callback>|for (const mesh of [true, false]) assert.equal(bot("solo", |Iterable or property set
tests/r6-sites.mjs|39–43||for (const count of [3, ROOM]) test(`$|Iterable or property set
tests/r6-sites.mjs|41|&lt;callback>|for (const b of bots) assert.ok(b.step().site);|Counter or condition
tests/r6-sites.mjs|46|&lt;callback>|for (const b of bots) |Iterable or property set
tests/r6-sites.mjs|47|&lt;callback>|for (const b of bots) b.beat = bot("x").beat && Object.getOwnPropertyDescripto|Counter or condition
tests/r6-sites.mjs|58|&lt;callback>|for (const b of bots) b.step();|Counter or condition
tests/r6-sites.mjs|63|&lt;callback>|for (let i = 0; i &lt; 5; i++) bot("w" + i, |Counter or condition
tests/r9-live-fixes.mjs|23|give|for (let i = 0; i &lt; n; i++) pack.push(item(id));|Counter or condition
tests/r9-live-fixes.mjs|37|tick|for (let i = 0; i &lt; n; i++) |Counter or condition
tests/r9-live-fixes.mjs|55|delayUntil|for (const end = now + ms; now &lt;= end; await tick()) if (fn()) return true;|Counter or condition
tests/r9-live-fixes.mjs|100–103|&lt;callback>|while (now - start &lt; 19 * 60000) |State or exit dependent
tests/r9-live-fixes.mjs|104–105|&lt;callback>|while (now - start &lt; 24 * 60000) await b.questPartnerTrade(job, "shieldofarrav|State or exit dependent
tests/r9-live-fixes.mjs|113–116|&lt;callback>|while (now - start &lt; 4 * 60000) |State or exit dependent
tests/r9-live-fixes.mjs|117–118|&lt;callback>|while (now - start &lt; 9 * 60000) await heroGloves(base, job);|State or exit dependent
tests/r9-live-fixes.mjs|166–167|&lt;callback>|for (let i = 0; i &lt; 3 && !fired; i++) await regCatapult(base, job, 11);|Counter or condition
tests/r9-live-fixes.mjs|176–177|&lt;callback>|for (const need of regPassKit().filter((r) => used.has(r.id))) assert.ok((item|Iterable or property set
tests/r9-live-fixes.mjs|185–187|go|for (let i = 0; i &lt; 80; i++) if (await mkyWalkVillage(base, garkor, "Garkor"))|Counter or condition
tests/r9-live-fixes.mjs|190–191|&lt;callback>|for (const [key, node] of MKY_NODES) assert.ok(await go(node.tile), `stuck fro|Iterable or property set
tests/r9-tunnel.mjs|22|delayUntil|for (const end = now + ms; now &lt;= end; now += 600) if (fn()) return true;|Counter or condition
tests/r9-tunnel.mjs|38–41|&lt;callback>|for (const side of ["east", "west", "east"]) |Iterable or property set
tests/r9-tunnel.mjs|39|&lt;callback>|for (let i = 0; i &lt; 4 && await b.crossMountainViaBoatBridge(side) !== "arrived|Counter or condition
