// The shadow plan must see the same stock as the live planner: what quests keep back comes off once, not twice.
import assert from "node:assert/strict";
import test from "node:test";

const LOGS = 1511;
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
globalThis.__rs2b0t = {
  apiVersion: 1, Tile, reader: {}, events: { on: () => () => {} },
  Bank: { isOpen: () => false }, Skills: { xp: () => 0 }, Quests: { points: () => 0 }
};

const { auditMethods } = await import("../src/planner/audit.js");
const { SKILLS } = await import("../src/planner/engine.js");
const { QUEST_CATALOG, normQuest } = await import("../src/data/quests.js");

test("shadow plan takes quest-reserved items off the stock only once", async () => {
  // Monk's Friend keeps 1 of the 10 logs and still lacks its jug of water, so it is not ready. 9 logs are left to burn.
  const questMap = new Map(QUEST_CATALOG.map((q) => [normQuest(q.name), q.name === "Monk's Friend" ? "notStarted" : "complete"]));
  const logs = [], errors = [];
  let liveStock = null;
  const bot = {
    ...auditMethods,
    questMap, reported: false, coins: 0, activeBankInfo: { name: "test bank" }, reauditThrash: { sig: "", hits: [] },
    wantedMap: new Map(), questWantedIds: new Set(), extraWanted: new Map(),
    settings: { str: (_, v) => v, bool: (_, v) => v, num: (_, v) => v },
    log: (m) => logs.push(m), recordError: (where, err) => errors.push(`${where}: ${err.message}`),
    syncLiveStockFromCache: () => new Map([[LOGS, 10]]), readQuestLog: async () => questMap,
    shouldPrepQuests: () => true, getQuestMode: () => "all", suppliedQuestIds: () => [],
    focusQuestNeeds() {}, expandSupplyNeeds() {}, spendableCoins: () => 0, ringOfForgingCap: () => 0, lawRuneCap: () => 0,
    getDisabledSkillsSet: () => new Set(SKILLS.filter((s) => s !== "firemaking")),
    buildSkillGamePlans: (_xp, stock) => { liveStock = new Map(stock); return new Map(); }, logSkillGamePlans() {},
    trainSteps: () => ({ kind: "train", tools: [] }), resolveTanner: () => null, hasToolOrFreeSpawn: () => true,
    buildAccountSnapshot: () => ({}), meshPublishSupplyDigest() {}, routeAfterPlanRefresh: async () => {}
  };

  await bot.refreshPlanFromLocalState(true);

  assert.deepEqual(errors, []);
  assert.equal(bot.questReserved.get(LOGS), 1);
  assert.equal(liveStock.get(LOGS), 9);
  const line = logs.find((m) => m.startsWith("[SHADOW PLAN]")) ?? "";
  assert.match(line, /rec=bank:firemaking .*\(\+360 xp/); // 9 logs of 40 xp; 8 logs would be 320
});
