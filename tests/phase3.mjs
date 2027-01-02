import { W, T, SRC, fresh, makeBot, count, add, del, advance, now, kill, land, xpFor, BITS } from "./phase3_world.mjs";
import * as world from "./phase3_world.mjs";
let pass = 0, fail = 0;
const only = process.argv[3];
async function test(name, fn) {
  if (only && !name.includes(only)) return;
  let why;
  try { why = await fn(); } catch (e) { why = "threw " + (e?.stack ?? e).split("\n").slice(0, 3).join(" "); }
  why ? fail++ : pass++;
  console.log(`${why ? "FAIL" : "PASS"} ${name}${why ? " :: " + why : ""}`);
  if (process.env.V) console.log("   " + W.logs.slice(-+process.env.V).join("\n   "));
}
const cheb = world.cheb;
const mins = () => Math.round((now() - W.t0) / 60000);
const B = () => world.bot;
// Repeats one travel call the way a job does.
async function drive(fn, done, { max = 90 } = {}) {
  while (mins() < max) { if (done()) return true; const r = await fn(); advance(600); if (r === "failed") W.failed = (W.failed ?? 0) + 1; }
  return done();
}
// The planner's own order around a quest: watchdog, bank audit, quest, coin job, then pick the next thing.
async function planner(done, { max = 300 } = {}) {
  while (mins() < max) {
    if (done()) return true;
    const b = B();
    await b.watchdogTick(); b.syncWwmWalkBlock();
    if (b.forceBankAudit || !b.hasAuditedBankOnce) { if (await b.goToOpenBank()) { await b.closeBankAndSync(); b.forceBankAudit = false; } advance(600); continue; }
    b.syncLiveStockFromCache(); b.needsReaudit = false;
    if (b.activeJob?.type === "native_quest") await b.runNativeQuestJob();
    else if (b.activeJob?.type === "pickpocket") await b.runEarnGoldJob();
    else { b.activeJob = null; const p = b.pickBarcrawlPlan(); if (!p || !b.startBarcrawl(p)) { W.idle = (W.idle ?? 0) + 1; advance(60000); } }
    advance(600);
  }
  return done();
}
const strong = { attack: xpFor(50), strength: xpFor(50), defence: xpFor(50) };
const crawl = (o) => fresh({ bank: { 995: 1000, 379: 40 }, ...o, xp: { ...strong, thieving: xpFor(30), ...o?.xp } });
const complete = () => W.crawl === 2 && B().barcrawlDone;
const facts = () => `crawl=${W.crawl} signed=${W.signed.size} drinks=${W.drinks.length} cards=${W.cards} coins=${count(995)} at ${W.me.x},${W.me.z} mins=${mins()} status=${B().status} | ${W.logs.slice(-3).join(" / ")}`;

// ---- boats ----
for (const [from, to, tile] of [["west", "east", T(2660, 3290)], ["east", "west", T(3050, 3250)]])
  await test(`boats ${from}->${to}, 60 coins, four menus`, async () => {
    fresh({ me: tile, inv: [[995, 60]] });
    if (!await drive(() => B().crossMountainViaBoatBridge(to), () => land(W.me) === to && W.me.level === 0)) return "did not arrive: " + facts();
    if (W.paid !== 60 || count(995) !== 0) return `paid ${W.paid}`;
  });
await test("boats: return fare is in hand before sailing", async () => {
  fresh({ me: T(2660, 3290), inv: [[995, 30]], bank: { 995: 100 } });
  await drive(() => B().stepTravelToKaramja(30), () => land(W.me) === "karamja" && !W.me.level);
  return count(995) >= 30 ? null : `coins left on Karamja ${count(995)}`;
});
for (const [name, me, dest, side, jewel] of [["glory, going west", T(2915, 3150), T(2616, 3332), "west", 1712], ["ring of dueling, going east", T(2915, 3150), T(3093, 3243), "east", 2552]])
  await test(`Karamja exit with ${name}: no trip to the wrong side`, async () => {
    fresh({ me, inv: [[995, 200], [jewel, 1]] });
    const seen = new Set();
    await drive(() => B().crossMountainViaBoatBridge(side), () => { const l = land(W.me); if (l !== "deck") seen.add(l); return l === side && !W.me.level; }, { max: 60 });
    const wrong = side === "west" ? "east" : "west";
    return land(W.me) !== side ? "never arrived: " + facts() : seen.has(wrong) ? `went to the ${wrong} first (${W.teles.join(", ")}; paid ${W.paid})` : null;
  });
await test("glory in the west does not count as the way back", async () => {
  fresh({ me: T(2660, 3290), inv: [[995, 30], [1712, 1]], bank: { 995: 100 }, settings: { allowCrossWhiteWolf: false } });
  B().rubTeleportJewelry = async () => false; // charge used elsewhere: take the ship
  await drive(() => B().stepTravelToKaramja(30), () => land(W.me) === "karamja" && !W.me.level);
  return count(995) >= 30 ? null : `stranded with ${count(995)}gp`;
});
await test("Death Plateau (east) is not taken for the west", async () => {
  fresh({ me: T(2850, 3590), inv: [[995, 100]] });
  const r = await B().crossMountainViaBoatBridge("west");
  if (r === "arrived") return "says it has arrived in the west";
  await drive(() => B().crossMountainViaBoatBridge("west"), () => land(W.me) === "west" && !W.me.level);
  return land(W.me) === "west" ? null : facts();
});
await test("heading for Death Plateau from Falador does not teleport west", async () => {
  fresh({ me: T(3200, 3200), inv: [[563, 5], [556, 20]], xp: { magic: xpFor(60) } });
  const t = B().bestSpellbookTeleportFor(T(2850, 3600), true);
  return t && t.spell.side === "west" ? `picks ${t.spell.label}` : null;
});
// ---- Karamja bananas ----
const bananas = (o) => fresh({ me: T(2915, 3150), ...o });
await test("Karamja, no coins: ten bananas pay the fare", async () => {
  bananas({});
  await drive(() => B().leaveKaramjaIfNeeded(T(3093, 3243)), () => land(W.me) === "east" && !W.me.level);
  return land(W.me) === "east" && W.bananaPay === 1 ? null : facts();
});
await test("Karamja, crate already holds 7", async () => {
  bananas({ crate: 7, employed: true });
  await drive(() => B().leaveKaramjaIfNeeded(T(3093, 3243)), () => land(W.me) === "east" && !W.me.level);
  return land(W.me) === "east" ? null : facts();
});
const TOOLS = [1265, 1351, 590, 2347, 946, 1755];
await test("Karamja, pack of 28 logs, no coins", async () => {
  bananas({ inv: [[1511, 28]] });
  await drive(() => B().leaveKaramjaIfNeeded(T(3093, 3243)), () => land(W.me) === "east" && !W.me.level);
  return land(W.me) === "east" && !W.lost.includes(995) ? null : facts() + ` lost=${W.lost}`;
});
await test("Karamja, pack of 27 lobsters and 5 coins", async () => {
  bananas({ inv: [[995, 5], [379, 27]] });
  await drive(() => B().leaveKaramjaIfNeeded(T(3093, 3243)), () => land(W.me) === "east" && !W.me.level);
  return land(W.me) === "east" ? null : facts();
});
await test("Karamja, full pack: the Barcrawl card is never dropped", async () => {
  bananas({ inv: [[455, 1], ...TOOLS.map((t) => [t, 4]), [1331, 3]] });
  await drive(() => B().leaveKaramjaIfNeeded(T(3093, 3243)), () => land(W.me) === "east" && !W.me.level, { max: 60 });
  return W.dropped.includes("Barcrawl card") ? "dropped the card" : land(W.me) === "east" ? null : facts();
});
// ---- fares by thieving ----
const fareOf = (o, max = 90) => { fresh(o); return drive(() => B().ensureBoatFareCoins(60), () => count(995) >= 60, { max }); };
await test("brand-new account, 10 hitpoints, east: steals the 60gp", async () => {
  for (const seed of [1, 2, 3, 4, 5]) if (!await fareOf({ me: T(3222, 3218), hp: 10, maxhp: 10, seed }) || W.deaths) return `seed ${seed} deaths=${W.deaths} ` + facts();
});
await test("brand-new account, 10 hitpoints, west", async () => {
  for (const seed of [1, 2, 3, 4, 5]) if (!await fareOf({ me: T(2700, 3480), hp: 10, maxhp: 10, seed }) || W.deaths) return `seed ${seed} deaths=${W.deaths} ` + facts();
});
await test("new account next to the locked Ardougne house moves on within 5 min", async () => {
  fresh({ me: T(2616, 3332), hp: 10, maxhp: 10 });
  await drive(() => B().ensureBoatFareCoins(60), () => W.stolen > 0, { max: 40 });
  return W.stolen > 0 && mins() <= 5 ? null : `first coins after ${mins()} min; ${W.logs.slice(-2)}`;
});
await test("fareRequest: nobody to rob -> asked once, retried after 15 min, cleared once paid", async () => {
  fresh({ me: T(3222, 3218), noTargets: true });
  await drive(() => B().ensureBoatFareCoins(60), () => !!B().fareRequest, { max: 60 });
  const q = B().fareRequest;
  if (!q || q.gp !== 60 || q.side !== "east") return "bad request " + JSON.stringify(q);
  const at = mins(); W.noTargets = false;
  await drive(() => B().ensureBoatFareCoins(60), () => W.stolen > 0, { max: 120 });
  if (mins() - at < 15 || mins() - at > 20) return `retried after ${mins() - at} min`;
  await drive(() => B().ensureBoatFareCoins(60), () => count(995) >= 60, { max: 160 });
  await B().ensureBoatFareCoins(60);
  return B().fareRequest === null ? null : "request still open";
});
await test("fareRequest from Karamja does not stop thieving on the mainland", async () => {
  fresh({ me: T(3222, 3218) });
  B().fareRequest = { gp: 30, side: "karamja", at: now() };
  await drive(() => B().ensureBoatFareCoins(60), () => W.stolen > 0, { max: 40 });
  return mins() <= 5 && W.stolen > 0 ? null : `first coins after ${mins()} min`;
});
await test("two deaths at one spot: tries another", async () => {
  fresh({ me: T(3222, 3218), hp: 10, maxhp: 10 });
  const f = () => B().ensureBoatFareCoins(60);
  await drive(f, () => !!B().fareRun?.spot); const first = B().fareRun.spot.label;
  for (let i = 0; i < 2; i++) { await f(); kill(); advance(1200); await f(); }
  await drive(f, () => B().fareRun?.spot && B().fareRun.spot.label !== first, { max: 30 });
  const next = B().fareRun?.spot?.label;
  if (!next || next === first) return `still at ${next}`;
  return await drive(f, () => count(995) >= 60) ? null : facts();
});
await test("death while earning gold blocks that spot and picks another", async () => {
  fresh({ me: T(3222, 3218) });
  B().startEarnGoldJob(200, "test"); const first = B().activeJob.target.label;
  for (let i = 0; i < 5; i++) await B().runEarnGoldJob();
  kill(); if (B().activeJob) return "job kept";
  B().startEarnGoldJob(200, "test");
  return B().activeJob && B().activeJob.target.label !== first ? null : `target ${B().activeJob?.target.label}`;
});
await test("full pack of tools on the mainland, no coins anywhere: still raises the fare", async () => {
  fresh({ me: T(3222, 3218), inv: [...TOOLS.map((t) => [t, 4]), [946, 4]] });
  return await drive(() => B().ensureBoatFareCoins(60), () => count(995) >= 60, { max: 60 }) && !W.dropped.length ? null : facts() + ` lost ${W.lost.length}`;
});
await test("full pack of loot on the mainland is banked, not dropped", async () => {
  fresh({ me: T(3222, 3218), inv: [[1123, 14], [1331, 14]] });
  await drive(() => B().ensureBoatFareCoins(60), () => count(995) >= 60, { max: 60 });
  return W.dropped.length ? `dropped ${W.dropped}` : count(995) >= 60 ? null : facts();
});
await test("resting for hitpoints is not cut short by the watchdog (fare)", async () => {
  fresh({ me: T(3222, 3218), hp: 8, maxhp: 40 });
  const b = B(); b.activeJob = { type: "native_quest", lastProgressAt: now() }; b.mode = "native_quest";
  await drive(async () => { await b.watchdogTick(); return b.ensureBoatFareCoins(60); }, () => W.stolen > 0, { max: 60 });
  return b.wd.resets.length ? `${b.wd.resets.length} watchdog resets` : W.stolen ? null : facts();
});
await test("resting for hitpoints is not cut short by the watchdog (earning gold)", async () => {
  fresh({ me: T(3222, 3218), hp: 4, maxhp: 40, xp: { thieving: 0 } });
  const b = B(); b.startEarnGoldJob(100, "test");
  await drive(async () => { await b.watchdogTick(); if (b.activeJob) await b.runEarnGoldJob(); }, () => W.stolen > 0 || !b.activeJob, { max: 60 });
  return b.wd.resets.length ? `${b.wd.resets.length} watchdog resets` : W.stolen ? null : facts();
});
await test("coin target by level", async () => {
  const want = { 1: "Men", 10: "Farmers", 25: "Warriors", 40: "Guards", 55: "Knights" };
  for (const [l, w] of Object.entries(want)) { fresh({ me: T(2650, 3300), xp: { thieving: xpFor(+l) } }); const t = B().pickCoinTarget({ neededGp: 1000 }); if (!t?.label.includes(w)) return `level ${l}: ${t?.label}`; if (land(t.tile) !== "west") return "wrong side"; }
});
// ---- Barcrawl ----
const all = (x) => async () => { const o = x(); crawl(o); await o?.before?.(); return await planner(complete, o) && W.deaths <= (o?.deaths ?? 0) && W.wrongMenu === 0 && (o?.check?.() ?? true) ? null : facts(); };
await test("Barcrawl west start, 1000gp banked", all(() => ({ me: T(2726, 3492), check: () => W.mountain === 0 && W.drinks.length === 10 && W.cards === 1 })));
await test("Barcrawl east start, crossing off", all(() => ({ me: T(3093, 3243), check: () => W.mountain === 0 && W.drinks.length === 10 })));
// With ITEM_NAMES[995]="Coins" fixed, ensureQuestLoadout keeps the held glory(4): 4 tele charges (120) + 2 boat legs (60) = 180, finishing ~2.3m faster.
await test("Barcrawl with a held glory, crossing off", all(() => ({ me: T(2726, 3492), inv: [[1712, 1]], check: () => W.drinks.length === 10 && W.paid <= 60 && W.paid + W.teles.length * 30 <= 180 })));
await test("Barcrawl, no money: earns it first", all(() => ({ me: T(2726, 3492), bank: { 379: 40 }, max: 600 })));
await test("Barcrawl, level 1 Thieving, no money, east", all(() => ({ me: T(3093, 3243), bank: { 379: 60 }, xp: { thieving: 0 }, max: 900 })));
for (const k of [0, 3, 6, 9, 10])
  await test(`Barcrawl resume with ${k} signed`, all(() => ({ me: T(3093, 3243), inv: [[455, 1]], crawl: 1, signed: new Set(BITS.slice(0, k)), check: () => W.drinks.length === 10 - k && W.cards === 0 })));
await test("Barcrawl resume, card in the bank", all(() => ({ me: T(2726, 3492), bank: { 995: 1000, 379: 40, 455: 1 }, crawl: 1, signed: new Set(BITS.slice(0, 5)), check: () => W.drinks.length === 5 && W.cards === 0 })));
await test("Barcrawl restart at every bar", async () => {
  crawl({ me: T(2726, 3492) }); let seen = 0;
  const ok = await planner(() => { if (W.drinks.length > seen && W.drinks.length < 10) { seen = W.drinks.length; makeBot(); } return complete(); }, { max: 500 });
  return ok && W.drinks.length === 10 ? null : facts();
});
await test("Barcrawl, card lost mid-job: starts over without a wasted tour", async () => {
  crawl({ me: T(2726, 3492) }); let lost = false;
  const ok = await planner(() => { if (!lost && B().activeJob?.data?.remaining?.length === 2) { lost = true; del(455); W.drinks = []; W.dist = 0; } return complete(); }, { max: 600 });
  return !ok ? facts() : W.cards !== 2 ? `cards ${W.cards}` : W.drinks.length !== 10 ? `drinks ${W.drinks.length}` : W.guardMiss ? `went to the guard ${W.guardMiss}x with bars still open` : null;
});
await test("Barcrawl, death on Karamja: comes back and finishes", async () => {
  crawl({ me: T(2726, 3492), bank: { 995: 3000, 379: 80 } }); let died = false;
  const ok = await planner(() => { if (!died && land(W.me) === "karamja" && W.signed.size >= 5) { died = true; kill(); } return complete(); }, { max: 600 });
  return ok ? null : facts();
});
await test("Barcrawl after a death waits for more food", async () => {
  crawl({ me: T(2726, 3492), bank: { 995: 3000, 379: 5 } });
  if (!B().pickBarcrawlPlan()) return "should start with 5 food";
  B().questDeaths.set("barcrawl", { count: 1, level: 40 });
  return B().pickBarcrawlPlan() ? "starts again at once with the same 5 food" : null;
});
await test("Barcrawl needs combat 40 and food", async () => {
  crawl({ xp: { attack: 0, strength: 0, defence: 0 } }); if (B().pickBarcrawlPlan()) return "started at low combat";
  crawl({ bank: { 995: 1000 } }); if (B().pickBarcrawlPlan()) return "started without food";
  crawl({ settings: { autoUtilities: false } }); return B().pickBarcrawlPlan() ? "ignores the setting" : null;
});
await test("Barcrawl, no money and nobody to rob: does not claim to have started", async () => {
  crawl({ bank: { 379: 40 } }); const b = B(); const real = b.pickCoinTarget; b.pickCoinTarget = () => null;
  const p = b.pickBarcrawlPlan(); return p && b.startBarcrawl(p) && !b.activeJob ? "reports started without a job" : null;
});
await test("Barcrawl started on Karamja without a coin", all(() => ({ me: T(2915, 3150), inv: [[455, 1], [379, 8]], bank: { 379: 20 }, crawl: 1, signed: new Set(BITS.slice(0, 4)), max: 700 })));
await test("stop signal passes through every wait", async () => {
  const src = (await import("node:fs")).readFileSync;
  for (const f of ["services/navigation/boatBridge.js", "activities/skills/thievingFiremaking.js", "quests/barcrawl.js", "services/navigation/navigation.js"]) {
    const s = src(SRC + f, "utf8");
    for (const m of s.matchAll(/try \{((?:[^{}]|\{[^{}]*\}|\{(?:[^{}]|\{[^{}]*\})*\})*)\} catch(?: \((\w+)\))? \{([^}]*)\}/g))
      if (/await/.test(m[1]) && !/rethrowStop/.test(m[3])) return `${f}: ${m[0].slice(0, 90)}`;
  }
});
if (process.env.AGILITY) await test("agility.js: Brimhaven way back by ship", async () => {
  fresh({ me: T(2780, 3215), inv: [[995, 60]] });
  await drive(() => B().sailBackFromBrimhaven(), () => land(W.me) === "west" && !W.me.level, { max: 30 });
  return land(W.me) === "west" ? null : `still at ${W.me.x},${W.me.z} after 30 min, options picked ${W.picked.length}`;
});
if (process.env.AGILITY) await test("agility.js: Brimhaven way back with a glory", async () => {
  fresh({ me: T(2780, 3215), inv: [[995, 60], [1712, 1]] });
  await drive(() => B().sailBackFromBrimhaven(), () => land(W.me) !== "karamja" && !W.me.level, { max: 30 });
  return land(W.me) === "west" ? null : `ends up in the ${land(W.me)}`;
});

// ---- Zanaris: in by the shed, out by the ladder, and another Dramen staff from Entrana ----
const KIT = { 946: 1, 558: 300, 556: 900, 554: 900, 563: 5, 379: 60, 1454: 1 };
const lost = (o = {}) => {
  fresh({ me: T(3093, 3243), lostCity: true, zombieKills: 0, spells: (nm) => { if (!/^Varrock/.test(nm)) return false; del(556, 3); del(554, 1); del(563, 1); W.teles.push(nm); W.me = T(3212, 3424); return true; }, ...o, bank: { ...KIT, ...o.bank },
    xp: { ...strong, magic: xpFor(45), woodcutting: xpFor(40), crafting: xpFor(40), runecraft: xpFor(30), ...o.xp } });
  wake();
};
const wake = () => { for (const q of ["lost city", "rune mysteries"]) B().questMap.set(q, "complete"); };
const staffs = () => count(772) + (W.bank[772] ?? 0) + W.worn.filter((id) => id === 772).length;
// The planner's own order, with this errand as the only work.
async function errand(done, { max = 240, onStep } = {}) {
  while (mins() < max && !done()) {
    const b = B(); onStep?.();
    if (W.deaths > (W.deathsSeen ?? 0)) { W.deathsSeen = W.deaths; b.onDeath(); }
    if (b.forceBankAudit || !b.hasAuditedBankOnce) {
      if (land(W.me) === "dungeon") { await b.auditAtNearestBank(); advance(600); continue; }
      if (await b.goToOpenBank()) { await b.closeBankAndSync(); b.forceBankAudit = false; b.hasAuditedBankOnce = true; } advance(600); continue;
    }
    b.syncLiveStockFromCache(); b.needsReaudit = false;
    if (b.activeJob?.type === "native_quest") await b.runNativeQuestJob();
    else { const p = b.pickDramenStaffPlan(); if (!p || !b.startNativeQuest(p.aioId)) { W.idle = (W.idle ?? 0) + 1; advance(60000); } }
    advance(600);
  }
  return done();
}
const lcFacts = () => `staffs=${staffs()} dives=${W.dives} casts=${W.casts} deaths=${W.deaths} refused=${W.refused} wild=${W.wild} at ${W.me.x},${W.me.z} mins=${mins()} ${W.logs.slice(-5).join(" / ")}`;
await test("Zanaris: a bot without its staff gets another one from Entrana, alive and home again", async () => {
  lost();
  if (!await errand(() => staffs() > 0 && land(W.me) === "east" && !B().activeJob)) return "none: " + lcFacts();
  if (W.deaths || W.wild || W.refused || W.dives !== 1) return "not in one clean trip: " + lcFacts();
  const again = B().pickDramenStaffPlan();
  return staffs() === 1 && !again && W.casts < 90 ? null : `again=${!!again} ` + lcFacts();
});
await test("Zanaris: weapon and armour stay at home on that trip", async () => {
  lost({ worn: [1333], inv: [[1351, 1]] });
  return await errand(() => staffs() > 0 && !B().activeJob) && !W.refused ? null : lcFacts();
});
await test("Zanaris: no staff run without a way out, food or runes; the log says so once", async () => {
  for (const [bank, says] of [[{ 563: 0 }, /teleport out/], [{ 379: 3 }, /10 food/], [{ 558: 20 }, /90 x Mind rune/], [{ 946: 0 }, /1 x Knife/]]) {
    lost({ bank });
    await errand(() => false, { max: 20 });
    if (W.dives || W.sails.length || B().activeJob) return "went anyway: " + lcFacts();
    if (W.logs.filter((l) => says.test(l)).length !== 1) return `said ${says} ${W.logs.filter((l) => says.test(l)).length}x: ` + W.logs.slice(-4).join(" / ");
  }
  return null;
});
await test("Zanaris: dying in the dungeon every time ends after a few tries", async () => {
  lost({ zombieBite: 60, bank: { 946: 20, 558: 3000, 556: 9000, 554: 9000, 563: 50, 379: 600 } });
  await errand(() => false, { max: 600 });
  return W.deaths >= 1 && W.deaths <= 3 && !B().activeJob && land(W.me) === "east" ? null : lcFacts();
});
await test("Zanaris: started again inside the dungeon, it finds its way out", async () => {
  lost({ me: T(2845, 9761), inv: [[556, 20], [554, 20], [563, 1]] });
  world.makeBot({ audited: false }); wake();
  return await errand(() => land(W.me) === "east", { max: 30 }) && !W.wild ? null : lcFacts();
});
await test("Zanaris: in by the shed from the west, and out again without the staff", async () => {
  lost({ me: T(3093, 3243), inv: [[772, 1]] });
  let step, tries = 0;
  while ((step = await B().enterZanaris()) !== "inside" && tries++ < 12) if (step === "failed") return "a step failed: " + lcFacts();
  if (land(W.me) !== "zanaris") return "not in: " + lcFacts();
  W.worn = []; W.inv = [];
  B().syncLiveStockFromCache();
  await drive(() => B().safeWalkNear(T(3093, 3243), 2, "Draynor"), () => land(W.me) === "east" && cheb(W.me, T(3093, 3243)) <= 3, { max: 30 });
  if (cheb(W.me, T(3093, 3243)) > 3) return "not out: " + lcFacts();
  return await B().enterZanaris() === "no staff" && !B().canTravelTo(T(3152, 9579)) ? null : "wants back in without a staff";
});
console.log(`TOTAL pass=${pass} fail=${fail}`);
if (fail) process.exitCode = 1;
