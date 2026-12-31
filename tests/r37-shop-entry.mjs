// One entry check for shops: the same answer for a bot itself and, from what it shares, for the others.
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const no = () => false;
let levels = {}, points = 0;
globalThis.__rs2b0t = {
  apiVersion: 1, Tile, reader: {}, events: { on: () => no }, Game: { tile: () => new Tile(3180, 3440) },
  Skills: { level: (s) => levels[s] ?? 1 }, Quests: { points: () => points, all: () => [] }
};
const { SHOPS, SHOP_OPTIONS, SHOP_QUESTS } = await import("../src/data/shops.js");
const { FISHING_VENDORS } = await import("../src/data/world.js");
const { normQuest } = await import("../src/data/quests.js");
const { ownAccount, sharedAccount, shopEntry } = await import("../src/services/shopEntry.js");
const { meshMethods } = await import("../src/mesh/mesh.js").then((m) => ({ meshMethods: Object.values(m).find((v) => v?.buildMeshQuestsSnapshot) }));
const { navigationMethods } = await import("../src/services/navigation/navigation.js");
const { qmOwnershipMethods } = await import("../src/mesh/quartermaster/ownership.js").then((m) => ({ qmOwnershipMethods: Object.values(m).find((v) => v?.mergePeerSkillAndQuestTelemetry) }));
const { qmProcurementMethods } = await import("../src/mesh/quartermaster/procurement.js");
const { shopAndToolsMethods } = await import("../src/activities/utilities/shopAndTools.js");

const bot = (done = [], known = true) => ({
  ...meshMethods, ...qmOwnershipMethods, ...qmProcurementMethods, ...shopAndToolsMethods, ...navigationMethods,
  questMap: new Map(known ? [["cook's assistant", "complete"], ...done.map((q) => [q, "complete"])] : []),
  mesh: { peers: new Map(), digests: new Map(), peerId: "me" }, canTravelTo: () => true, isSourceBlocked: no, sortSpots() {}, readPeerBankCache: () => null,
  recordError(_, e) { throw e; }
});
const as = (lv, qp, run) => { levels = lv; points = qp; try { return run(); } finally { levels = {}; points = 0; } };
const own = (shop, { lv = {}, qp = 0, done = [], known = true } = {}) => as(lv, qp, () => shopEntry(shop, ownAccount(bot(done, known))));

test("says open, or what is missing", () => {
  assert.deepEqual(own(SHOPS.lowe), { open: true, known: true, text: "open" });
  assert.deepEqual(own(SHOPS.scavvo, { qp: 31 }), { open: false, known: true, text: "locked: needs 32 quest points" });
  assert.equal(own(SHOPS.scavvo, { qp: 32 }).text, "open");
  assert.equal(own(SHOPS.roachey, { lv: { fishing: 67 } }).text, "locked: needs level 68 fishing");
  assert.equal(own(SHOPS.roachey, { lv: { fishing: 68 } }).open, true);
  assert.equal(own(SHOPS.oziach).text, "locked: needs Dragon Slayer");
  assert.equal(own(SHOPS.oziach, { done: ["dragon slayer"] }).open, true);
  assert.equal(own(SHOPS.rufus).text, "locked: needs Priest in Peril");
  const both = { needs: { skill: { skill: "magic", level: 66 }, quest: "lost city", qp: 5 } };
  assert.equal(own(both).text, "locked: needs level 66 magic and Lost City and 5 quest points");
  assert.equal(own(both, { lv: { magic: 66 }, qp: 5 }).text, "locked: needs Lost City"); // only what is still missing
});

test("not known is not open", () => {
  assert.deepEqual(own(SHOPS.oziach, { known: false }), { open: false, known: false, text: "not known: needs Dragon Slayer" });
  assert.equal(own(SHOPS.scavvo, { qp: undefined }).open, false);
  assert.deepEqual(shopEntry(SHOPS.scavvo, sharedAccount()), { open: false, known: false, text: "not known: needs 32 quest points" });
  assert.equal(shopEntry(SHOPS.lowe, sharedAccount()).open, true);
});

test("a shop and the rows made from it give the same answer", () => {
  for (const [key, shop] of Object.entries(SHOPS)) {
    const rows = [...Object.values(SHOP_OPTIONS).flat(), ...FISHING_VENDORS].filter((r) => r.npc === shop.npc);
    for (const row of rows)
      assert.equal(own(row).text, own(shop).text, `${key}: ${row.shopItem}`);
  }
});

test("another bot gets the answer it would give itself", () => {
  const accounts = [{ lv: {}, qp: 0 }, { lv: { fishing: 68, ranged: 40 }, qp: 31, done: ["priest in peril"] }, { lv: { magic: 66 }, qp: 32, done: ["dragon slayer"] }];
  const boss = bot();
  for (const { lv, qp, done = [] } of accounts) {
    const shared = as(lv, qp, () => ({ levels: bot().buildMeshSkillsSnapshot(), quests: bot(done).buildMeshQuestsSnapshot() }));
    boss.mesh.peers.set("a", JSON.parse(JSON.stringify(shared)));
    for (const [key, shop] of Object.entries(SHOPS))
      assert.deepEqual(boss.peerShopEntry(shop, "a"), own(shop, { lv, qp, done }), key);
  }
  assert.equal(boss.peerShopEntry(SHOPS.oziach, "gone").known, false);
});

test("a bot shares every quest a shop asks for, once it has read its quests", () => {
  assert.deepEqual([...SHOP_QUESTS].sort(), ["dragon slayer", "heroes' quest", "priest in peril", "shilo village"]);
  for (const q of SHOP_QUESTS) {
    assert.equal(normQuest(q), q);
    assert.equal(bot().buildMeshQuestsSnapshot()[q], false);
    assert.equal(bot([q]).buildMeshQuestsSnapshot()[q], true);
    assert.ok(!(q in bot([], false).buildMeshQuestsSnapshot()));
  }
  // An older version only shares its fixed few: that is not a no.
  const boss = bot(); boss.mesh.peers.set("old", { levels: {}, quests: { lostCity: true, qp: 40 } });
  assert.equal(boss.peerShopEntry(SHOPS.rufus, "old").text, "not known: needs Priest in Peril");
  assert.equal(boss.peerShopEntry(SHOPS.scavvo, "old").open, true);
});

test("the shop pickers use it", () => {
  const SHARK = 383, PLATE = 1127, SOUL = 566;
  assert.equal(bot().resolveShopSource(SHARK), null);
  assert.equal(bot(["priest in peril"]).resolveShopSource(SHARK).npc, "Rufus");
  assert.equal(bot().resolveShopSource(SOUL), null);
  assert.equal(as({ magic: 66 }, 0, () => bot().resolveShopSource(SOUL)).npc, "Magic Store owner");
  assert.equal(bot().resolveQmShopSource(PLATE), null);
  assert.equal(bot(["dragon slayer"]).resolveQmShopSource(PLATE).npc, "Oziach");
  FISHING_VENDORS.unshift(FISHING_VENDORS.splice(1, 1)[0]); // Roachey first: only a closed door keeps him from being picked
  const me = bot(); me.canTravelTo = (t) => t.x === FISHING_VENDORS[0].tile.x;
  assert.equal(me.findFishingVendorFor("Feather"), null);
  assert.equal(as({ fishing: 68 }, 0, () => me.findFishingVendorFor("Feather")).npc, "Roachey");
  assert.equal(bot().findToolVendorFor("pickaxe", "Rune pickaxe").npc, "Nurmof");
});
