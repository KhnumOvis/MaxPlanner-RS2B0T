// Into Zanaris and out again: one step at a time, from the right side of the shed, and what the jobs do without a Dramen staff.
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const no = () => false, STAFF = { id: 772, name: "Dramen staff" }, SCIM = { id: 1333, name: "Rune scimitar" };
let here, pack, worn, bank, equips, doors, opened, lv = 60;
Date.now = () => 1e12;
const flat = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
const query = (list) => { let r = list(); const q = { where: (f) => { r = r.filter(f); return q; }, name: (n) => { r = r.filter((l) => l.name === n); return q; }, action: () => q, within: () => q, withinOf: (t, d) => { r = r.filter((l) => flat(l.t, t) <= d); return q; }, nearest: () => r[0] ?? null, results: () => r }; return q; };
const DOOR = { id: 2406, name: "Door", t: new Tile(3202, 3169), actions: () => ["Open"], interact: async () => { opened.push(here.x); if (here.x < 3202 && worn.includes(STAFF)) here = new Tile(3220, 9592); return true; } };
const OTHER = { ...DOOR, id: 1530, t: new Tile(3199, 3169) };
globalThis.__rs2b0t = {
  apiVersion: 1, Tile, reader: {}, events: { on: () => no }, depositAllExcept: () => no, Trade: { active: no }, ChatDialog: { isOpen: no }, Npcs: {}, Shop: { isOpen: no }, AXES: [], PICKAXES: [],
  Game: { tile: () => here, inCombat: no, ingame: () => true, autoRetaliateOn: () => true }, Skills: { xp: () => 0, level: () => lv, effective: () => lv, hpFraction: () => 1 }, Locs: { query: () => query(() => doors) },
  Inventory: { items: () => pack, countById: (id) => pack.filter((i) => i.id === id).length, free: () => 28 - pack.length, first: (n) => pack.find((i) => i.name === n) }, Quests: { points: () => 0 },
  Equipment: { items: () => worn, contains: (n) => worn.some((i) => i.name === n), equip: async (n) => { const i = pack.find((p) => p.name === n); if (i && equips) { pack = pack.filter((p) => p !== i).concat(worn); worn = [i]; } return true; } },
  Execution: { noteProgress() {}, delayTicks: async () => {}, delayUntil: async (f) => f() }, Bank: { isOpen: () => true, items: () => [...bank].map(([id, count]) => ({ id, count, name: "x" })), close: async () => {}, depositAllMatching: async () => {} }
};
const pick = async (path, key) => Object.values(await import(`../src/${path}`)).find((v) => v?.[key]);
const zan = await pick("services/navigation/zanaris.js", "enterZanaris"), cc = await pick("activities/combat/combatCannon.js", "combatBank"), fk = await pick("activities/combat/fightKit.js", "fightKitGap");
const rc = await pick("activities/skills/runecraft.js", "runRunecraftJob"), nav = await pick("services/navigation/navigation.js", "canTravelTo"), sk = await pick("planner/skillPlanner.js", "canReachAltar");
const { dramenStaffMethods, DRAMEN_STAFF_QUEST, LOST_CITY_QUEST } = await import("../src/quests/lostcity.js");
const { RC_ALTARS } = await import("../src/data/world.js"), { COMBAT_TIERS } = await import("../src/data/combat.js"), { getNativeQuest } = await import("../src/quests/registry.js");
const TIER = COMBAT_TIERS.find((t) => t.zanaris);
const reset = (x = 3200, z = 3169) => { here = new Tile(x, z); pack = []; worn = []; bank = new Map(); equips = true; doors = [OTHER, DOOR]; opened = []; lv = 60; };
const bot = (job = null, o = {}) => ({
  ...sk, ...cc, ...fk, ...rc, ...zan, activeJob: job, logs: [], walks: [], log(m) { this.logs.push(m); }, settings: { num: (k, d) => d, bool: (k, d) => d, str: (k, d) => d }, bankStock: bank, cachedBankOnly: bank, questMap: new Map([["lost city", "complete"], ["rune mysteries", "complete"]]),
  isQuestConfirmedComplete: () => true, async safeWalkNear(t) { this.walks.push(t); if (this.stuck) return false; here = new Tile(t.x, t.z); return true; }, findHeldTeleportItem: () => null, clearLockedTask() {}, checkJobSkillGoal: () => null, isSkillDisabled: no, recordError(w, e) { throw e; },
  walkOffForQm: async () => false, isValid2004BankTile: () => true, canTravelTo: () => true, resolveNearestBank: () => ({ name: "bank", tile: here }), openBankReady: async () => true, closeBankAndSync: async () => {}, syncLiveStockFromCache() {}, prepareCombatGearAtBank: async () => ({ toWear: [] }), withdrawFood: async () => ({ total: 20 }), foodInPack: () => 20, foodCount: () => 60,
  bestGearFor: () => SCIM, isWearingCombatItem: (e) => worn.some((w) => w.id === e.id), ...o
});

test("into Zanaris: put the staff on, stand west of the shed, open its own door", async () => {
  reset(3093, 3243); pack = [STAFF]; const b = bot();
  assert.equal(await b.enterZanaris(), "on the way"); assert.deepEqual(worn, [STAFF]);
  assert.equal(await b.enterZanaris(), "on the way"); assert.ok(here.x < 3202);
  assert.equal(await b.enterZanaris(), "inside"); assert.equal(opened.length, 1); assert.equal(await b.enterZanaris(), "inside"); assert.equal(opened.length, 1);
});
test("from inside the shed the door leads nowhere, so it walks round first", async () => {
  reset(3203, 3169); worn = [STAFF]; const b = bot();
  assert.equal(await b.enterZanaris(), "on the way"); assert.deepEqual(opened, []); assert.equal(await b.enterZanaris(), "inside");
});
test("every step that does not work says so, and nothing is tried without a staff", async () => {
  reset(3093, 3243); assert.equal(await bot().enterZanaris(), "no staff"); bank.set(772, 1); assert.equal(await bot().enterZanaris(), "no staff");
  pack = [STAFF]; equips = false; assert.equal(await bot().enterZanaris(), "failed");
  worn = [STAFF]; assert.equal(await bot(null, { stuck: true }).enterZanaris(), "failed");
  here = new Tile(3200, 3169); doors = [OTHER]; assert.equal(await bot().enterZanaris(), "failed"); assert.deepEqual(opened, []);
});
test("a staff worn, carried or banked opens the way; none does not, and out goes always", () => {
  reset(3093, 3243); const b = bot(null, { ...nav, isQuestCrossWwmAllowed: no, isMountainTunnelOpen: no, coins: 0, syncWwmWalkBlock() {}, ...zan });
  const go = () => [b.canTravelTo(TIER.anchor), b.canReachAltar(RC_ALTARS.cosmic)];
  assert.deepEqual(go(), [false, false]);
  for (const put of [() => { worn = [STAFF]; }, () => { worn = []; pack = [STAFF]; }, () => { pack = []; bank.set(772, 1); }]) { put(); assert.deepEqual(go(), [true, true]); }
  reset(3152, 9579); assert.equal(b.canTravelTo(new Tile(3093, 3243)), true);
});
test("combat: with the staff gone the job ends at the bank, no endless walking", async () => {
  reset(3093, 3243); pack = [SCIM]; const job = { type: "combat", phase: "walk", tier: TIER, tries: 0, walkTries: 0 }, b = bot(job);
  let ticks = 0; while (b.activeJob && ticks++ < 20) await b.runCombatJob();
  assert.equal(b.activeJob, null); assert.ok(ticks <= 3, String(ticks)); assert.match(b.logs.at(-1), /Dramen staff is gone/); assert.equal(b.needsReaudit, true);
});
test("combat: once inside, the weapon comes out and the staff goes to the bank, once", async () => {
  reset(3220, 9592); worn = [STAFF]; pack = [SCIM]; const job = { type: "combat", phase: "walk", tier: TIER, tries: 0, walkTries: 0 }, b = bot(job);
  await b.runCombatJob(); assert.deepEqual(worn, [SCIM]); assert.equal(job.phase, "bank"); assert.deepEqual(pack, [STAFF]);
  job.phase = "walk"; await b.runCombatJob(); assert.notEqual(job.phase, "bank"); // a staff that stays in the pack stops nobody
});
test("cosmic runes: with the staff gone the job ends at once and the bank is counted", async () => {
  reset(3093, 3243); pack = [{ id: 1454, name: "Cosmic talisman" }, { id: 1436, name: "Rune essence" }]; const b = bot({ type: "runecraft", altar: RC_ALTARS.cosmic, fails: 0, trips: 0 });
  await b.runRunecraftJob(); assert.equal(b.activeJob, null); assert.equal(b.forceBankAudit, true); assert.match(b.logs.at(-1), /Dramen staff is gone/);
});
const FULL = [[946, 1], [558, 200], [556, 900], [554, 900], [1454, 1], [2552, 1]];
const plan = (o = {}) => { const b = bot(null, { ...dramenStaffMethods, hasAuditedBankOnce: true, nativeQuestFails: new Map(), isNativeQuestHeld: no, questFightShortfall: () => null, isSpellbookTeleEnabled: no, canCastSpellbookTeleport: no, needsCosmicRestock: () => false, ...o }); return b; };
test("another staff: only when it is lost, something in Zanaris waits, and the kit is there", () => {
  const start = () => { reset(3093, 3243); bank = new Map(FULL); lv = 40; };
  start(); assert.deepEqual(plan().pickDramenStaffPlan(), { aioId: "dramenstaff" }); assert.equal(getNativeQuest("dramenstaff"), DRAMEN_STAFF_QUEST);
  for (const put of [() => bank.set(772, 1), () => { worn = [STAFF]; }, () => bank.delete(1454), () => bank.delete(946), () => bank.delete(2552), () => { lv = 20; }]) { start(); put(); assert.equal(plan().pickDramenStaffPlan(), null, String(put)); }
  for (const o of [{ hasAuditedBankOnce: false }, { questMap: new Map() }, { isSkillDisabled: () => true }, { isNativeQuestHeld: () => true }, { foodCount: () => 9 }, { canTravelTo: no }, { questFightShortfall: () => ({ kind: "food" }) }, { nativeQuestFails: new Map([["dramenstaff", 3]]) }]) { start(); assert.equal(plan(o).pickDramenStaffPlan(), null, Object.keys(o)[0]); }
  start(); lv = 60; assert.equal(plan().pickDramenStaffPlan(), null); assert.ok(plan({ needsCosmicRestock: () => true }).pickDramenStaffPlan()); // from 44 on only for a restock
});
test("another staff: the log says it once, and again after the next loss", () => {
  reset(3093, 3243); bank = new Map(FULL); bank.delete(946); lv = 40; const b = plan();
  b.pickDramenStaffPlan(); b.pickDramenStaffPlan(); assert.deepEqual(b.logs, ["Dramen staff lost: another one from Entrana waits for 1 x Knife"]);
  bank.set(772, 1); b.pickDramenStaffPlan(); bank.delete(772); b.pickDramenStaffPlan(); assert.equal(b.logs.length, 2);
});
test("the one-way dungeon is known as such, to the quest and to the errand", () => {
  for (const q of [LOST_CITY_QUEST, DRAMEN_STAFF_QUEST]) { assert.equal(q.isCommitted(new Tile(2845, 9761)), true); assert.equal(q.isCommitted(new Tile(3093, 3243)), false); assert.equal(q.isCommitted(null), false); }
  assert.equal(LOST_CITY_QUEST.leaveAfterwards, true);
});
const ROOT = process.env.CONTENT_ROOT;
test("the server's own files agree: door on the west wall, a ladder that asks for nothing", { skip: !ROOT && "no CONTENT_ROOT" }, async () => {
  const { readFileSync } = await import("node:fs"), read = (f) => readFileSync(`${ROOT}/${f}`, "utf8");
  assert.match(read("maps/m50_49.jm2"), /^0 2 33: 2406 0\r?$/m); // (3202,3169), on the west side of its tile
  assert.match(read("maps/m50_149.jm2"), /^0 22 52: 1755 10/m); // (3222,9588)
  assert.match(read("pack/loc.pack"), /^2406=zanarisdoor\r?$/m);
  const quest = read("scripts/quests/quest_zanaris/scripts/quest_zanaris.rs2"), door = quest.slice(quest.indexOf("[oploc1,zanarisdoor]"));
  assert.match(door, /if\(\$entering = false\) \{\s+if\(inv_total\(worn, dramen_staff\) > 0/); assert.match(door, /player_teleport_normal\(0_50_149_20_56\)/);
  const ladder = read("scripts/ladders+stairs/scripts/ladders.rs2"); assert.match(ladder, /loc_coord = 0_50_149_22_52\) \{[^\n]*\r?\n\s+~climb_ladder\(0_50_49_1_33, true\)/);
  const tree = quest.slice(quest.indexOf("[oploc1,dramentree]"), quest.indexOf("[opheldu,dramen_branch]")); assert.match(tree, /inv_add\(inv, dramen_branch, 1\)/); assert.doesNotMatch(tree, /zanaris_complete/);
});
