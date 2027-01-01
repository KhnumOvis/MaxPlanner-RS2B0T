// Settings say what they do: switches that were only in the code are in the menu, a clue that is not started and a Quartermaster
// that never shows up are in the log, and nothing is sold to a trader for next to nothing.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test, { beforeEach } from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const none = new Proxy(() => undefined, { get: () => () => null });
const BOW_STRING = 1777, COINS = 995;
let players, trade;
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, Tile, reader: {}, events: { on: () => () => 0 }, Game: { tile: () => new Tile(2725, 3491), inCombat: () => false, ingame: () => true },
  Skills: { level: () => 40, xp: () => 0 }, Equipment: { items: () => [], contains: () => false },
  Inventory: { items: () => [{ id: BOW_STRING, name: "Bow string", count: 1 }], countById: () => 0, count: () => 0, free: () => 5 },
  Players: { query: () => ({ within: () => ({ results: () => players }) }), all: () => players },
  Trade: {
    active: () => !!trade, decline: async () => { trade = null; }, request: async () => {}, partner: () => trade?.partner, accept: async () => { trade.accepted = true; },
    onOfferScreen: () => !!trade, onConfirmScreen: () => false, myOffer: () => trade?.mine ?? [], theirOffer: () => trade?.theirs ?? []
  },
  Execution: { delayTicks: async () => {}, delayUntil: async (f) => Boolean(f()) }
}, { get: (o, k) => k in o ? o[k] : none });

const { SETTINGS } = await import("../src/settings.js");
const { supplyPolicyMethods } = await import("../src/mesh/supplyPolicy.js");
const meshFile = await import("../src/mesh/mesh.js");
const { qmElectionMethods } = await import("../src/mesh/quartermaster/election.js");
const { delegateMethods } = await import("../src/delegates/builtins.js");
const { tradingHubMethods } = await import("../src/trading/hub.js");
const mesh = Object.values(meshFile).find((v) => v?.isMeshEnabled);

let clock;
beforeEach(() => { clock = 1e12; Date.now = () => clock; trade = null; players = [{ name: "Trader" }]; });
const MIN = 60000;
const settings = (set = {}) => { const get = (key, fallback) => set[key] ?? SETTINGS[key]?.default ?? fallback; return { bool: get, str: get, num: get }; };
const makeBot = (set, more = {}) => ({
  ...mesh, ...qmElectionMethods, ...supplyPolicyMethods, ...delegateMethods, ...tradingHubMethods, settings: settings(set), isHubTradeEnabled: () => !!set?.enableHubTrading, lines: [], log(line) { this.lines.push(line); }, saveState() {}, recordError(_, err) { throw err; },
  mesh: { peerId: "me", peers: new Map() }, cachedBankOnly: new Map(), assignedQm: "", noQmSince: 0, noQmWarnedAt: 0, metQm: null, clueHeldLogged: "", getMyName: () => "Alice", meshSameWorldPeers: () => [],
  lowBidders: new Map(), buyerOffers: new Map(), merchantBots: new Map(), sellerOffers: new Map(), recentVendorQuotes: new Map(), priceHistory: new Map(), priceBook: new Map(), blacklist: new Set(), vendorDoesNotSell: new Set(), ...more
});

test("every setting the code asks for is in the menu, and every one in the menu is used", () => {
  const code = readdirSync("src", { recursive: true }).filter((f) => f.endsWith(".js") && f !== "settings.js").map((f) => readFileSync(`src/${f}`, "utf8")).join("\n");
  const asked = new Set([...code.matchAll(/settings\??\.(?:bool|num|str)(?:\?\.)?\(\s*"(\w+)"/g)].map((m) => m[1]));
  assert.ok(asked.size > 25);
  assert.deepEqual([...asked].filter((key) => !SETTINGS[key]), []);
  assert.deepEqual(Object.keys(SETTINGS).filter((key) => !code.includes(`"${key}"`)), []);
});

test("shortcuts and combat potions stay on until somebody switches them off", () => {
  for (const key of ["useShortcuts", "useCombatPotions"]) {
    assert.equal(SETTINGS[key].type, "boolean");
    assert.equal(SETTINGS[key].default, true);
  }
});

test("a clue that is not started: the log says why, once for each reason", () => {
  const clue = { id: 2677 };
  const set = {};
  const bot = makeBot(set, { strong: false, canWalkOverMountain() { return this.strong; } });
  assert.equal(bot.isClueHeldBack(clue), true);
  bot.isClueHeldBack(clue);
  assert.equal(bot.lines.length, 1);
  assert.match(bot.lines[0], /White Wolf Mountain" is off/);
  set.allowCrossWhiteWolf = true;
  assert.equal(bot.isClueHeldBack(clue), true);
  assert.match(bot.lines[1], /combat 77/);
  bot.strong = true;
  assert.equal(bot.isClueHeldBack(clue), false);
  assert.equal(bot.lines.length, 2);
});

const wait = (bot, minutes) => { for (let i = 0; i < minutes * 6; i++) { clock += 10000; bot.warnWithoutQm(); } };

test("a bot on its own hears after five minutes what to do, and again every half hour", () => {
  const bot = makeBot();
  wait(bot, 4);
  assert.equal(bot.lines.length, 0);
  wait(bot, 2);
  assert.equal(bot.lines.length, 1);
  assert.match(bot.lines[0], /no Quartermaster.*Independent/);
  wait(bot, 29);
  assert.equal(bot.lines.length, 1);
  wait(bot, 2);
  assert.equal(bot.lines.length, 2);
});

test("a name nobody has is in the log as well", () => {
  const bot = makeBot({ quartermasterName: "Bosss" });
  wait(bot, 6);
  assert.match(bot.lines[0], /"bosss" has not shown up/);
});

test("no warning on its own supplies, as Quartermaster, or with one who is only away", () => {
  const boss = { peerId: "q", name: "Boss", normName: "boss", meshRole: "quartermaster", qmEnabled: true };
  let here = [boss];
  const left = makeBot({}, { meshSameWorldPeers: () => here, readPeerBankCache: () => null });
  wait(left, 1);
  here = [];
  const named = makeBot({ quartermasterName: "Boss" }, { meshSameWorldPeers: () => here, readPeerBankCache: () => null });
  here = [boss];
  wait(named, 1);
  here = [];
  const all = [left, named, makeBot({ supplyMode: "independent" }), makeBot({ meshRole: "quartermaster" }), makeBot({}, { assignedQm: "boss" }), makeBot({}, { stateUnread: "name" })];
  for (const bot of all) {
    wait(bot, 40);
    assert.deepEqual(bot.lines.filter((l) => !/is the Quartermaster from now on/.test(l)), []);
  }
});

const hub = { enableHubTrading: true };
const merchant = (name) => [name.toLowerCase(), { name, canSellDirect: true }];

test("the lowest price is half of what the item costs, and a strange quote does not push it to nothing", () => {
  const bot = makeBot(hub, { price: null, cheapestKnown() { return this.price && { unit: this.price }; } });
  const usual = bot.lowestSalePrice(BOW_STRING);
  assert.equal(usual, 170);
  bot.price = 400;
  assert.equal(bot.lowestSalePrice(BOW_STRING), 200);
  bot.price = 1;
  assert.equal(bot.lowestSalePrice(BOW_STRING), 85);
  bot.price = null;
  assert.equal(bot.lowestSalePrice(1), 1, "nothing known about it");
});

test("a trader is asked for the lowest price, and a bid below it is passed over", () => {
  const bot = makeBot(hub, { cheapestKnown: () => null, merchantBots: new Map([merchant("Trader")]) });
  assert.deepEqual(bot.pickHubBuyerForItem(BOW_STRING), { partner: "Trader", minUnitPrice: 170 });
  players.push({ name: "Cheap" }, { name: "Good" });
  bot.buyerOffers.set("a", { id: BOW_STRING, buyer: "Cheap", unitPrice: 5, seenAt: clock });
  assert.equal(bot.pickHubBuyerForItem(BOW_STRING).partner, "Trader");
  bot.buyerOffers.set("b", { id: BOW_STRING, buyer: "Good", unitPrice: 250, seenAt: clock });
  assert.deepEqual(bot.pickHubBuyerForItem(BOW_STRING), { partner: "Good", minUnitPrice: 250 });
});

test("a trader who pays too little gets nothing and is left alone for half an hour; a fair price is accepted", async () => {
  const sell = async (each) => {
    const bot = makeBot(hub, { cheapestKnown: () => null, merchantBots: new Map([merchant("Trader")]), fallbackOrExitDeal() { this.activeDeal = null; } });
    bot.activeDeal = { side: "sell", partner: "Trader", id: BOW_STRING, maxQty: 10, minUnitPrice: bot.pickHubBuyerForItem(BOW_STRING).minUnitPrice };
    bot.tradeStartedAt = clock;
    trade = { partner: "Trader", mine: [{ id: BOW_STRING, name: "Bow string", count: 10 }], theirs: [{ id: COINS, name: "Coins", count: 10 * each }] };
    const open = trade;
    for (let i = 0; i < 60 && bot.activeDeal && !open.accepted; i++) {
      clock += 1000;
      await bot.handleTrade();
    }
    return { bot, accepted: !!open.accepted };
  };
  assert.equal((await sell(170)).accepted, true);
  const { bot, accepted } = await sell(1);
  assert.equal(accepted, false);
  assert.equal(bot.activeDeal, null);
  assert.equal(bot.pickHubBuyerForItem(BOW_STRING), null);
  clock += 31 * MIN;
  assert.equal(bot.pickHubBuyerForItem(BOW_STRING).partner, "Trader");
});
