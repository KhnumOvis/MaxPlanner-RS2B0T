// Run with node --test tests/r7-partner.mjs (needs @rs2b0t/api in node_modules). Real module code, simulated clock and mesh.
// Two-bot quests: who pairs with whom, which gang each takes, that waits end, and which hand-over both sides agree on.
import test from "node:test";
import assert from "node:assert/strict";
let now = 1e12;
Date.now = () => now;
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const store = new Map;
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), key: () => null, length: 0 };
globalThis.__rs2b0t = { apiVersion: 1, Tile, Game: { tile: () => ({ x: 3213, z: 3428, level: 0 }) }, Skills: { hpFraction: () => 1 }, reader: {}, events: { on: () => () => {} } };
const { partnerPairs, partnerWaitStage, questPartnerMethods } = await import("../src/activities/quests/questPartner.js");
const { soaJournal, soaTradeItem } = await import("../src/quests/shieldofarrav.js");
const { heroJournal, heroTradeItem } = await import("../src/quests/heroquest.js");

const world = new Map; // name -> heartbeat
function bot(name, w = 1) {
  return {
    ...questPartnerMethods, partnerAds: new Map, mesh: { peerId: "id-" + name, lastBeatAt: 1 }, getMyName: () => name, isMeshEnabled: () => true, log() {},
    meshSameWorldPeers: () => [...world.values()].filter((p) => p.name !== name && p.world === w && now - p.at < 45000),
    beat() { world.set(name, { name, world: w, at: now, partner: this.questPartnerAdsForPresence() }); }
  };
}
test.beforeEach(() => { world.clear(); store.clear(); });

test("two free bots: the lower name is Phoenix, the other Black Arm, and both agree", () => {
  const m = partnerPairs([{ name: "Zed" }, { name: "amy" }]);
  assert.deepEqual(m.get("amy"), { partner: "zed", gang: "phoenix" });
  assert.deepEqual(m.get("zed"), { partner: "amy", gang: "blackarm" });
});
test("a gang the server already holds is kept, the partner takes the other one", () => {
  const m = partnerPairs([{ name: "amy", gang: "blackarm" }, { name: "bob" }]);
  assert.equal(m.get("amy").gang, "blackarm");
  assert.equal(m.get("bob").gang, "phoenix");
});
test("two bots of one gang never pair; a third of the other gang takes one of them", () => {
  assert.equal(partnerPairs([{ name: "a", gang: "phoenix" }, { name: "b", gang: "phoenix" }]).size, 0);
  const m = partnerPairs([{ name: "a", gang: "phoenix" }, { name: "b", gang: "phoenix" }, { name: "c", gang: "blackarm" }]);
  assert.equal(m.get("a").partner, "c");
  assert.equal(m.has("b"), false);
});
test("a pair that named each other stays together when a new bot with a lower name joins", () => {
  const m = partnerPairs([{ name: "bob", with: "cat" }, { name: "cat", with: "bob" }, { name: "abe" }]);
  assert.equal(m.get("bob").partner, "cat");
  assert.equal(m.has("abe"), false);
});
test("a committed bot prefers the other gang over a free bot that comes first", () => {
  const m = partnerPairs([{ name: "a", gang: "phoenix" }, { name: "b" }, { name: "c", gang: "blackarm" }]);
  assert.equal(m.get("a").partner, "c");
});
test("four bots make two pairs, each pair one of each gang", () => {
  const m = partnerPairs(["d", "c", "b", "a"].map((name) => ({ name })));
  assert.equal(m.size, 4);
  for (const [name, { partner, gang }] of m)
    assert.notEqual(gang, m.get(partner).gang, name);
});
test("the wait for a partner shows a new stage every minute and ends after 20 minutes", () => {
  assert.equal(partnerWaitStage(0, 30000), "wait_partner_0");
  assert.equal(partnerWaitStage(0, 61000), "wait_partner_1");
  assert.equal(partnerWaitStage(0, 1200000), "wait_partner_20");
  assert.equal(partnerWaitStage(0, 1200001), null);
  const b = bot("amy");
  const job = { data: {}, questName: "Shield of Arrav" };
  assert.ok(b.questPartnerWait(job, "bob"));
  now += 1200001;
  assert.equal(b.questPartnerWait(job, "bob"), null);
  now -= 1200001;
});
test("pairing over the mesh: both bots find each other, other worlds and stale bots do not count", () => {
  const amy = bot("amy"), bob = bot("bob"), cat = bot("cat", 2);
  for (const b of [amy, bob, cat]) { b.questPartnerAd("shieldofarrav", { gang: null, running: true }); b.beat(); }
  assert.equal(amy.questPartnerFind("shieldofarrav").peer.name, "bob");
  assert.equal(amy.questPartnerFind("shieldofarrav").gang, "phoenix");
  assert.equal(bob.questPartnerFind("shieldofarrav").gang, "blackarm");
  assert.equal(cat.questPartnerFind("shieldofarrav"), null);
  now += 50000; // bob's heartbeat is too old now
  amy.beat();
  assert.equal(amy.questPartnerFind("shieldofarrav"), null);
  now -= 50000;
});
test("the partner is remembered across a restart", () => {
  const amy = bot("amy");
  amy.questPartnerRemember("shieldofarrav", "bob", "phoenix");
  const again = bot("amy");
  assert.equal(again.questPartnerPref("shieldofarrav").with, "bob");
});
test("Shield journal: gang and stage for each side, both joined lines and completion", () => {
  assert.deepEqual([soaJournal("@dre@Reldo@dbl@ says there is a @dre@quest@dbl@ hidden in one of the books in|his library").p, soaJournal("x").gang], [1, null]);
  const p = soaJournal("@str@gave this Report to Straven and he allowed me to join the|@str@Phoenix Gang.|");
  assert.deepEqual([p.p, p.joined, p.gang], [9, "phoenix", "phoenix"]);
  const b = soaJournal("@dbl@I spoke to @dre@Katrine@dbl@ in the @dre@Black Arm Gang Headquarters.|@dbl@She offered to let me join the gang in return for|@dbl@stealing two @dre@Phoenix Crossbows@dbl@");
  assert.deepEqual([b.b, b.gang, b.joined], [2, "blackarm", null]);
  const done = soaJournal("@str@I searched the Black Arm Gang Headquarters and found|@str@half of the Shield of Arrav.|@red@QUEST COMPLETE!");
  assert.deepEqual([done.done, done.joined], [true, "blackarm"]);
});
test("Shield hand-overs: both sides pick the same item and opposite roles", () => {
  const p = { give: [759, 769], need: [765] }, b = { give: [765], need: [759] };
  assert.deepEqual(soaTradeItem(p, b), { id: 759, role: "donor" });
  assert.deepEqual(soaTradeItem(b, p), { id: 759, role: "receiver" });
  assert.deepEqual(soaTradeItem({ give: [759], need: [765] }, { give: [765], need: [] }), { id: 765, role: "receiver" });
  assert.equal(soaTradeItem({ give: [759], need: [] }, { give: [], need: [] }), null);
});
test("Heroes' journal: stages of both gangs, the gang line, and she/he told apart", () => {
  assert.equal(heroJournal("Maybe another player can help me get through this door?").s, 4);
  assert.equal(heroJournal("A Master Thieves Armband - the Black Arm Gang can|help me|").gang, "blackarm");
  assert.equal(heroJournal("she gave me a Master Thieves Armband to prove my skills.").s, 13);
  assert.equal(heroJournal("he gave me a Master Thieves Armband to prove my skills.").s, 6);
  assert.equal(heroJournal("I can move around the hideout, but now I need Grips keys|").s, 11);
  assert.deepEqual(heroTradeItem({ give: [1586, 1577], need: [] }, { need: [1577] }), { id: 1577, role: "donor" });
});

for (const id of ["shieldofarrav", "heroquest"]) {
  test(id + " requires reciprocal active pings and a common release time", async () => {
    const pair = [bot("amy"), bot("bob")];
    const def = { partnerGang: b => b.heroGangSeen ?? null };
    if (id === "heroquest")
      def.readGang = async b => b.getMyName() === "amy" ? "blackarm" : "phoenix";
    for (const b of pair) {
      b.activeJob = { aioId: id, data: {}, startedAt: now };
      b.questPartnerAd(id, { ready: true, gang: null });
      b.beat();
    }
    const [first, second] = pair;
    assert.equal(await first.questPartnerStart(first.activeJob, def), false);
    first.beat();
    now += 25000;
    assert.equal(await second.questPartnerStart(second.activeJob, def), false);
    second.beat();
    const released = [];
    for (let tick = 0; tick < 30 && released.length < 2; tick++) {
      for (const b of pair) {
        if (!b.activeJob.data.partnerLock && await b.questPartnerStart(b.activeJob, def))
          released.push(now);
        b.beat();
      }
      now += 600;
    }
    assert.equal(released.length, 2);
    assert.ok(released[1] - released[0] <= 600);
    assert.equal(first.activeJob.data.partnerLock, "bob");
    assert.equal(second.activeJob.data.partnerLock, "amy");
    assert.equal(first.partnerAds.get(id).gang, id === "heroquest" ? "blackarm" : "phoenix");
    assert.equal(first.partnerAds.get(id).attempt, second.partnerAds.get(id).attempt);
    assert.equal(first.partnerAds.get(id).at, second.partnerAds.get(id).at);
    const third = bot("cat");
    third.questPartnerAd(id, { ready: true });
    third.beat();
    world.delete("bob");
    assert.equal(first.questPartnerFind(id), null);
    second.beat();
    assert.equal(first.questPartnerFind(id).peer.name, "bob");
  });
}

test("same gang Heroes peers cannot release each other", async () => {
  const pair = [bot("amy"), bot("bob")];
  for (const b of pair) b.activeJob = { aioId: "heroquest", data: {}, startedAt: now };
  for (let t = 0; t < 6; t++) {
    for (const b of pair) {
      assert.equal(await b.questPartnerStart(b.activeJob, { partnerGang: () => "phoenix" }), false);
      b.beat();
    }
    now += 3000;
  }
});
test("a long walk within one step does not make us look gone, and an ended job does", () => {
  const a = bot("amy"), b = bot("bob");
  for (const x of [a, b]) {
    x.activeJob = { aioId: "heroquest", data: {} };
    x.questPartnerAd("heroquest", { gang: x === a ? "phoenix" : "blackarm", running: true, ready: false });
  }
  for (let i = 0; i < 40; i++) { now += 10000; a.beat(); b.beat(); } // nearly seven minutes without a step
  assert.ok(a.questPartnerFind("heroquest", "phoenix"));
  b.activeJob = null;
  for (let i = 0; i < 15; i++) { now += 10000; a.beat(); b.beat(); }
  assert.equal(a.questPartnerFind("heroquest", "phoenix"), null);
});
