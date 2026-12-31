// A trade that is under way is not cut off: no name on the confirm screen, a late confirm screen, the hub's time limit.
// The trades between the bots themselves are in phase5-trade ("open trade").
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const no = () => false, empty = () => [];
let clock, T, pack;
Date.now = () => clock;
const sleep = async (ms) => { clock += ms; };
const count = (id) => pack.filter((i) => i.id === id).reduce((s, i) => s + i.count, 0);
const Trade = {
  active: () => !!T.screen, onOfferScreen: () => T.screen === "offer", onConfirmScreen: () => T.screen === "confirm",
  partner: () => (T.screen === "offer" ? T.name : T.confirmName ?? null), myOffer: () => T.mine, theirOffer: () => T.theirs,
  request: async () => { T.requests++; return true; }, accept: async () => { T.accepts++; T.onAccept?.(); return true; },
  decline: async () => { T.declines++; T.screen = null; }, removeAll: async () => true, offer: async () => true, offerAll: async () => true
};
globalThis.__rs2b0t = { apiVersion: 1, Tile, Trade, reader: {}, events: { on: () => no }, ChatDialog: { isOpen: no, options: empty, canContinue: no }, Shop: { isOpen: no },
  Game: { tile: () => new Tile(2725, 3491), inCombat: no, ingame: () => true }, Skills: { xp: () => 0, level: () => 40, hpFraction: () => 1 }, Locs: {}, Npcs: {},
  Players: { query: () => { const q = { within: () => q, name: () => q, where: () => q, first: () => null, results: empty, nearest: () => null }; return q; } },
  Inventory: { items: () => pack, countById: count, free: () => 20 }, Equipment: { items: empty, contains: no }, Quests: { points: () => 0 }, Bank: { isOpen: no, items: empty },
  Execution: { delayTicks: (n) => sleep(600 * n), delay: sleep, delayUntil: async (f, ms) => { for (const end = clock + ms; !f(); await sleep(300)) if (clock >= end) return false; return true; } } };
const { tradingHubMethods } = await import("../src/trading/hub.js");
const { questPartnerMethods } = await import("../src/activities/quests/questPartner.js");
const { meshTransferMethods } = await import("../src/mesh/meshTransfer.js");
const PLANK = 960, COINS = 995;

function hub() {
  clock = 1e12;
  pack = [{ id: COINS, name: "Coins", count: 400 }];
  T = { screen: "offer", name: "Vendor", mine: [{ id: COINS, name: "Coins", count: 600 }], theirs: [{ id: PLANK, name: "Plank", count: 5 }], accepts: 0, declines: 0, requests: 0 };
  const b = { ...tradingHubMethods, logs: [], log(m) { this.logs.push(m); }, isHubTradeEnabled: () => true, isQuartermasterHubBuying: no, isAtTradingHub: no, afterQuartermasterHubStep: no,
    settings: { num: (k, d) => d, str: (k, d) => d, bool: (k, d) => d }, blacklist: new Set(), tradeStartedAt: clock, tradeLastRequestAt: 0, goldShortfallTarget: 0,
    activeDeal: { side: "buy", isVendor: true, partner: "Vendor", id: PLANK, maxQty: 5, advertisedUnitPrice: null, quotedTotal: 600, quotedQty: 5, itemsFirstSeenAt: clock - 5000, lastObservedQty: 5, fallbackQuotes: [], pre: { coins: 1000, held: 0 } } };
  b.sendVerifiedTradeRequest = async () => { T.requests++; };
  b.fallbackOrExitDeal = (why) => { b.ended = why; b.activeDeal = null; };
  return b;
}
const paid = () => { T.screen = null; T.mine = []; T.theirs = []; pack.push({ id: PLANK, name: "Plank", count: 5 }); };

test("hub: a late confirm screen without a name: nothing asked again, accepted, and counted with the coins from before", async () => {
  const b = hub();
  T.onAccept = () => { T.screen = null; T.back = clock + 8000; T.onAccept = paid; };
  for (let i = 0; i < 60 && b.activeDeal; i++) {
    if (!T.screen && T.back && clock >= T.back) { T.screen = "confirm"; T.back = 0; }
    await b.handleTrade();
  }
  assert.equal(T.requests, 0);
  assert.equal(T.declines, 0);
  assert.ok(b.logs.some((l) => /^bought 5 x Plank from Vendor for 600gp/.test(l)), b.logs.join(" / ") + b.ended);
});

test("hub: the time limit starts again with every change, but a trade that stands still ends after 45 seconds", async () => {
  let b = hub();
  T.theirs = [];
  clock += 40000;
  await b.handleTrade();
  clock += 20000;
  T.theirs = [{ id: PLANK, name: "Plank", count: 5 }];
  await b.handleTrade();
  assert.equal(T.declines, 0);
  b = hub();
  T.theirs = [];
  await b.handleTrade();
  clock += 45001;
  await b.handleTrade();
  assert.equal(T.declines, 1);
  assert.match(b.ended, /timed out/);
});

test("hub: changing the offer for ever is no way round the limit", async () => {
  const b = hub();
  for (let i = 0; i < 60 && b.activeDeal; i++) { T.theirs = [{ id: PLANK, name: "Plank", count: 1 + i % 4 }]; await b.handleTrade(); clock += 10000; }
  assert.equal(T.declines, 1);
  assert.ok(clock - 1e12 < 250000);
});

test("hub: a trade both have confirmed is counted, also when the time is over", async () => {
  const b = hub();
  Object.assign(b.activeDeal, { confirmed: true, agreedQty: 5, agreedCost: 600 });
  paid();
  clock += 60000;
  await b.handleTrade();
  assert.ok(b.logs.some((l) => /^bought 5 x Plank/.test(l)), String(b.ended));
});

test("hub: no name on the first screen, or another name on the second: declined as before", async () => {
  let b = hub();
  T.name = null;
  for (let i = 0; i < 30 && b.activeDeal; i++) await b.handleTrade();
  assert.match(b.ended, /name never appeared/);
  b = hub();
  b.activeDeal.offerAcceptedAt = clock;
  Object.assign(T, { screen: "confirm", confirmName: "Stranger" });
  await b.handleTrade();
  assert.equal(T.declines, 1);
  assert.equal(T.accepts, 0);
});

const partnerTrade = async (agreed) => {
  hub();
  Object.assign(T, { screen: "confirm", mine: [], theirs: [{ id: PLANK, name: "Plank", count: 5 }] });
  const entry = { id: PLANK, qty: 5, actualQty: 5, name: "Plank", itemIds: [PLANK], preHeld: 0 };
  const b = { ...meshTransferMethods, ...questPartnerMethods, log() {}, recordError() {} };
  const tr = { windowSeen: true, bundle: [entry], agreement: agreed ? [entry] : null };
  for (let i = 0; i < 30 && T.screen && !T.accepts; i++) await b.questPartnerWindow(tr, { name: "Vendor" }, { id: PLANK, qty: 5, role: "receiver" });
};
test("quest partners: no name on the confirm screen is fine after an agreed offer, and only then", async () => {
  await partnerTrade(true);
  assert.deepEqual([T.accepts, T.declines], [1, 0]);
  await partnerTrade(false);
  assert.deepEqual([T.accepts, T.declines], [0, 1]);
});
