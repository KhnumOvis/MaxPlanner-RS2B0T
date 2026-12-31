// Which unlock would help the bots most: what is missing on the way to a shop, who is nearest, and that it only writes to the log.
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const no = () => false, empty = () => [], MIN = 60000;
let clock = 1e12, qp = 5, lv = 30; Date.now = () => clock;
globalThis.__rs2b0t = {
  apiVersion: 1, Tile, reader: {}, events: { on: () => no }, Trade: { active: no }, ChatDialog: { isOpen: no }, Locs: {}, Npcs: {}, AXES: [], PICKAXES: [], Shop: { isOpen: no },
  Game: { tile: () => new Tile(3180, 3440), inCombat: no, ingame: () => true }, Skills: { xp: () => 0, level: () => lv, hpFraction: () => 1 }, Bank: { isOpen: no, items: empty },
  Inventory: { items: empty, countById: () => 0, free: () => 28 }, Equipment: { items: empty, contains: no }, Quests: { points: () => qp }, Execution: { noteProgress() {} }
};
const pick = async (path, key) => Object.values(await import(`../src/${path}`)).find((v) => v?.[key]);
const parts = [];
for (const [path, key] of [["mesh/mesh.js", "isMeshEnabled"], ["mesh/quartermaster/procurement.js", "qmShelf"], ["mesh/quartermaster/ownership.js", "mergePeerSkillAndQuestTelemetry"], ["mesh/quartermaster/gearDemand.js", "computeGearNeedsForAccount"],
  ["mesh/quartermaster/meshQuartermaster.js", "meshElectQuartermaster"], ["mesh/quartermaster/qmDelivery.js", "onlineQuartermaster"], ["mesh/quartermaster/shopOrder.js", "qmLockedShops"], ["mesh/quartermaster/unlockAdvice.js", "logUnlockAdvice"]])
  parts.push(await pick(path, key));
const { unlockPath, questChain, SHOP_PATH_QUESTS } = await import("../src/services/unlockPath.js");
const { SHOP_OPTIONS, SHOP_QUESTS } = await import("../src/data/shops.js");
const LEGS = 1079, PLATE = 1127, SHARK = 383, ROPE = 954, SOUL = 566;
const shopOf = (id, npc) => SHOP_OPTIONS[id].find((s) => s.npc === npc);
const SCAVVO = shopOf(LEGS, "Scavvo"), OZIACH = shopOf(PLATE, "Oziach"), RUFUS = shopOf(SHARK, "Rufus"), MAGIC = shopOf(SOUL, "Magic Store owner");
const LEVELS = { magic: 30, ranged: 20, fishing: 40, attack: 30 };
const none = Object.fromEntries(SHOP_PATH_QUESTS.map((q) => [q, false]));
const reset = () => { qp = 5; lv = 30; };
// `wants` are quest items; `gear` what the real gear code would add
const peer = (id, wants = [], o = {}) => ({ peerId: id, name: id, side: "east", combatLevel: 60, wants, levels: { ...LEVELS, ...o.levels }, quests: { ...none, qp: 10, ...o.quests } });
const boss = (peers, o = {}) => Object.assign({}, ...parts, {
  settings: { bool: (k, d) => d, num: (k, d) => d, str: (k, d) => d }, mesh: { peerId: "q", peers: new Map(peers.map((p) => [p.peerId, p])), digests: new Map(), qmBuyCooldown: new Map() }, logs: [], log(m) { this.logs.push(m); }, recordError(w, e) { throw e; },
  cachedBankOnly: new Map([[995, 1e6]]), bankStock: new Map(), questMap: new Map([["cook's assistant", "in progress"]]), isQuestConfirmedComplete: no, isSourceBlocked: no, getMyName: () => "Boss", combatLevel: () => 40, idNames: new Map(),
  isPeerEligibleForQm: () => true, qmTotalSpareWithAnyOf: () => 0, meshSameWorldPeers: () => peers, computeGearNeedsForAccount: empty, buildOwnershipIndexFromPeerCache: () => ({}),
  readPeerBankCache: (id) => { const p = peers.find((x) => x.peerId === id); return p && { bank: [], readyQuestNeeds: p.wants.map((i) => [i, 1]) }; }, ...o
});
const account = (o = {}) => ({ level: (s) => o.levels?.[s] ?? 1, quest: (q) => o.done?.includes(q) || (o.unsure?.includes(q) ? null : false), questPoints: () => o.qp ?? 0, combat: o.combat ?? 100 });

test("the way to a shop includes the quests before the quest", () => {
  assert.deepEqual(questChain("Shilo Village").slice(-2), ["jungle potion", "shilo village"]);
  assert.equal(new Set(SHOP_PATH_QUESTS).size, SHOP_PATH_QUESTS.length);
  assert.ok(SHOP_QUESTS.every((q) => SHOP_PATH_QUESTS.includes(q)) && SHOP_PATH_QUESTS.includes("lost city"));
  const path = unlockPath({ reqQuest: "heroes' quest" }, account({ qp: 40, done: ["dragon slayer", "lost city"] }));
  assert.equal(path.quests.at(-1), "heroes' quest"); assert.ok(path.quests.includes("shield of arrav")); assert.ok(!path.quests.includes("lost city"));
  assert.deepEqual(path.points, [40, 55]); assert.ok(path.levels.some(([s, , needs]) => s === "cooking" && needs === 53));
});
test("only what is missing is named, and nothing at all when the shop is open", () => {
  assert.deepEqual(unlockPath(SCAVVO, account({ qp: 28 })).points, [28, 32]);
  assert.deepEqual(unlockPath(MAGIC, account({ levels: { magic: 60 } })).levels, [["magic", 60, 66]]);
  assert.deepEqual(unlockPath(OZIACH, account({ qp: 32, levels: { magic: 13 }, combat: 45 })).combat, [45, 50]);
  assert.equal(unlockPath(SCAVVO, account({ qp: 32 })).effort, 0);
});
test("what a bot does not say is not made up", () => {
  const path = unlockPath(RUFUS, account({ unsure: ["priest in peril"] })); assert.deepEqual([path.quests, path.unsure], [[], ["priest in peril"]]);
  assert.equal(unlockPath(SCAVVO, { ...account(), questPoints: () => null }), null);
  assert.equal(unlockPath(MAGIC, { ...account(), level: () => null }), null);
});
test("the last levels count for more than the first", () => {
  const effort = (magic) => unlockPath(MAGIC, account({ levels: { magic } })).effort;
  assert.ok(effort(60) < effort(50) && effort(50) - effort(60) > effort(1) - effort(20));
});
test("most wishes first, and the bot that is nearest", () => {
  reset();
  const list = boss([peer("Alice", [LEGS]), peer("Bob", [LEGS, SOUL], { quests: { qp: 28 } }), peer("Cora", [LEGS], { levels: { magic: 64 } })]).planUnlocks(clock);
  assert.deepEqual(list.map((u) => [u.shop.npc, u.name, u.wishes]), [["Scavvo", "Bob", 3], ["Magic Store owner", "Cora", 1]]);
});
test("the Quartermaster himself can be the nearest", () => {
  reset(); qp = 31;
  assert.equal(boss([peer("Alice", [LEGS])]).planUnlocks(clock)[0].name, "Boss");
});
test("no advice for what can be had: he or a bot is let in, it is in stock, or others sell it", () => {
  reset();
  assert.deepEqual(boss([peer("Alice", [LEGS]), peer("Bob", [], { quests: { qp: 32 } })]).planUnlocks(clock), []);
  assert.deepEqual(boss([peer("Alice", [LEGS])], { qmTotalSpareWithAnyOf: () => 1 }).planUnlocks(clock), []);
  assert.deepEqual(boss([peer("Alice", [ROPE])]).planUnlocks(clock), []);
  qp = 32; assert.deepEqual(boss([peer("Alice", [LEGS])]).planUnlocks(clock), []);
  reset(); assert.deepEqual(boss([]).planUnlocks(clock), []);
});
test("legs or skirt are one wish, not two", () => {
  reset(); assert.equal(boss([peer("Alice", [LEGS])]).planUnlocks(clock)[0].wishes, 1);
});
test("gear the bots wear is counted by the real gear code", () => {
  reset();
  const b = boss([peer("Alice", [], { levels: { attack: 45, strength: 45, defence: 45 } })]); delete b.computeGearNeedsForAccount;
  Object.assign(b, { computeGearNeedsForAccount: parts.find((x) => x.computeGearNeedsForAccount).computeGearNeedsForAccount, ownsExactItem: no, qmBestOwnedTierInSlot: () => 0, referencePrice: () => 100 });
  const top = b.planUnlocks(clock).find((u) => u.shop.npc === "Scavvo");
  assert.ok(top.items.includes(LEGS)); assert.ok(top.wishes >= 2);
});
test("the log: readable, once, again when it changes or after two hours", () => {
  reset();
  const peers = [peer("Alice", [LEGS], { quests: { qp: 28 } }), peer("Bob", [LEGS])], b = boss(peers), before = JSON.stringify([...b.cachedBankOnly]);
  b.logUnlockAdvice(clock);
  assert.equal(b.logs.length, 1);
  assert.match(b.logs[0], /unlock next: Alice for Scavvo's shop - still needs 4 more quest points \(28 of 32\)\. Opens Rune plate(legs|skirt), .*for 2 bots$/);
  clock += MIN; b.logUnlockAdvice(clock); clock += 10 * MIN; b.logUnlockAdvice(clock); assert.equal(b.logs.length, 1);
  peers[1].quests.qp = 31; clock += 10 * MIN; b.logUnlockAdvice(clock); assert.equal(b.logs.length, 2); assert.match(b.logs[1], /Bob .* 1 more quest point \(/);
  clock += 121 * MIN; b.logUnlockAdvice(clock); assert.equal(b.logs.length, 3);
  assert.equal(JSON.stringify([...b.cachedBankOnly]), before); assert.equal(b.activeJob, undefined); assert.equal(b.mesh.qmJobs, undefined);
});
test("a mistake in here stops nobody", () => {
  reset(); let noted = ""; const b = boss([], { planUnlocks() { throw new Error("x"); }, recordError(w) { noted = w; } });
  b.logUnlockAdvice(clock); assert.match(noted, /unlockAdvice/);
});
