// The Quartermaster plans the whole shopping trip: way, stops, price and what is on the shelves, instead of the nearest shop for each item.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";
class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
const no = () => false, empty = () => [], MIN = 60000;
let clock = 1e12, here, open, shelf, pack; Date.now = () => clock;
const SEERS = new Tile(2726, 3492), VARROCK = new Tile(3185, 3440), FALADOR = new Tile(2946, 3370);
const reset = (at = VARROCK) => { here = at; open = false; shelf = []; pack = [{ id: 995, name: "Coins", count: 5e5 }]; };
reset();
globalThis.__rs2b0t = {
  apiVersion: 1, Tile, reader: {}, events: { on: () => no }, Trade: { active: no }, ChatDialog: { isOpen: no }, Locs: {},
  Shop: { isOpen: () => open, close: async () => { open = false; }, stock: () => shelf.map((s) => ({ ...s })),
    buy: async (name, qty) => { const s = shelf.find((x) => x.name === name), got = Math.min(qty, s.count); s.count -= got; pack.push({ id: s.id, name, count: got }); return got; } },
  Game: { tile: () => here, inCombat: no, ingame: () => true }, Skills: { xp: () => 0, level: () => 99, hpFraction: () => 1 },
  Inventory: { items: () => pack, countById: (id) => pack.reduce((s, i) => s + (i.id === id ? i.count : 0), 0), free: () => 20 },
  Equipment: { items: empty, contains: no }, Quests: { points: () => 40 }, Bank: { isOpen: no, items: empty },
  Execution: { delayTicks: async () => {}, delayUntil: async (f) => !!f(), noteProgress() {} }
};
const { meshQuartermasterMethods: qm } = await import("../src/mesh/quartermaster/meshQuartermaster.js");
const { qmDeliveryMethods: dl } = await import("../src/mesh/quartermaster/qmDelivery.js");
const { planShopTrip, shopCost, shopKey, tripDistance } = await import("../src/mesh/quartermaster/shopTrip.js");
const { SHOPS, SHOP_OPTIONS } = await import("../src/data/shops.js");
const ROPE = 954, FIRE = 554, KNIFE = 946, TINDERBOX = 590, HAMMER = 2347, STAFF = 1387, RUNE_PICK = 1275;
const boss = (o = {}) => ({
  ...qm, ...dl, settings: { num: (_, d) => d, bool: (_, d) => d }, mesh: { peers: new Map(), digests: new Map(), peerId: "boss", qmBuyCooldown: new Map() }, qmSession: null,
  cachedBankOnly: new Map([[995, 1e6]]), coins: 1e6, questReserved: new Map(), questStatuses: [], fleetStock: new Map(), idNames: new Map(), logs: [], log(m) { this.logs.push(m); },
  isDesignatedQuartermaster: () => true, isActiveQuartermasterLeader: () => true, isQuestConfirmedComplete: () => true, isSourceBlocked: no, canQuartermasterUseHub: no,
  resolveNearestBank: () => ({ name: "bank", tile: here }), referencePrice: () => 100, recordError(w, e) { throw e; }, ...o
});
const rows = (items) => items.map(([id, qty]) => ({ id, qty, estCost: 100 }));
const wantsOf = (b, items) => items.map(([id, qty]) => ({ id, qty, options: b.qmShopCandidates(id).map((shop) => ({ shop, left: b.qmShelf(shop, id) })) }));
const only = (wants, keys) => wants.map((w) => ({ ...w, options: w.options.filter((o) => keys.includes(shopKey(o.shop))) }));
const total = (queue, id) => queue.reduce((s, e) => s + (e.id === id ? e.qty : 0), 0);
const LISTS = [
  [[TINDERBOX, 2], [HAMMER, 2], [KNIFE, 1]], [[ROPE, 4], [TINDERBOX, 1]], [[KNIFE, 2], [1933, 2], [1985, 1]], [[1735, 1], [1931, 2], [2347, 1], [1755, 1]],
  [[FIRE, 200], [558, 200], [221, 5]], [[1115, 1], [1067, 1], [1153, 1]], [[STAFF, 1], [ROPE, 2], [1265, 1]], [[1733, 1], [1734, 10], [1755, 1], [ROPE, 1]]
];

test("everything the shops have comes along, never more than is on the shelf", () => {
  for (const at of [SEERS, VARROCK, FALADOR]) {
    for (const list of LISTS) {
      reset(at);
      const b = boss(), queue = b.planQmShopQueue(rows(list));
      for (const [id] of list)
        assert.ok(total(queue, id) > 0, `item ${id}`);
      for (const e of queue) {
        const shop = b.qmEntryShop(e);
        assert.equal(shop.npc, e.vendorNpc);
        assert.ok(e.qty <= b.qmShelf(shop, e.id));
      }
      const keys = queue.map((e) => e.shopId);
      assert.equal(keys.filter((k, i) => k !== keys[i - 1]).length, new Set(keys).size); // no shop twice
    }
  }
});
test("no small list has a better set of shops than the one he picks", () => {
  for (const at of [SEERS, VARROCK, FALADOR]) {
    for (const list of LISTS.map((l) => l.slice(0, 2))) {
      reset(at);
      const wants = wantsOf(boss(), list), trip = planShopTrip(wants, at, at);
      const keys = [...new Set(wants.flatMap((w) => w.options.map((o) => shopKey(o.shop))))];
      const cost = (t) => t.tiles + t.stops.length * 90 + t.gp / 5;
      const got = (t) => list.map(([id]) => t.stops.flatMap((s) => s.items).reduce((s, i) => s + (i.want.id === id ? i.qty : 0), 0));
      for (const a of keys) for (const c of keys) {
        const other = planShopTrip(only(wants, [a, c]), at, at);
        if (got(other).every((q, i) => q >= got(trip)[i]))
          assert.ok(cost(trip) <= cost(other) + 1e-6, `${list}: ${trip.stops.map((s) => s.key)} against ${a}, ${c}`);
      }
    }
  }
});
test("one shop with everything is better than the nearest one for each item", () => {
  const near = (id, x) => ({ shopId: `near${x}`, npc: `near${x}`, tile: new Tile(3185 + x, 3440), approxCost: 5 });
  const all = { shopId: "all", npc: "all", tile: new Tile(3185, 3480), approxCost: 5 };
  const wants = [[1, -30], [2, 30]].map(([id, x]) => ({ id, qty: 1, options: [{ shop: near(id, x), left: 5 }, { shop: all, left: 5 }] }));
  assert.deepEqual(planShopTrip(wants, VARROCK, VARROCK).stops.map((s) => s.key), ["all"]);
});
test("two shops when one does not have enough, and the cheaper one when both are as far", () => {
  const shop = (shopId, x, approxCost) => ({ shopId, npc: shopId, tile: new Tile(3185 + x, 3440), approxCost });
  const want = (qty, a, c) => [{ id: 1, qty, options: [{ shop: a, left: 2 }, { shop: c, left: 9 }] }];
  const trip = planShopTrip(want(10, shop("a", 20, 5), shop("c", 30, 5)), VARROCK, VARROCK);
  assert.deepEqual(trip.stops.map((s) => [s.key, s.items[0].qty]).sort(), [["a", 2], ["c", 8]]);
  assert.deepEqual(planShopTrip(want(1, shop("a", 20, 5000), shop("c", 20, 400)), VARROCK, VARROCK).stops.map((s) => s.key), ["c"]);
});
test("the shops of one side come together, and he crosses the mountain only when he has to", () => {
  reset(SEERS);
  const sides = boss().planQmShopQueue(rows([[STAFF, 1], [RUNE_PICK, 1], [36, 1], [TINDERBOX, 1]])).map((e) => e.vendorSide);
  assert.ok(sides.includes("east"));
  assert.ok(sides.filter((s, i) => i > 0 && s !== sides[i - 1]).length <= 2);
  assert.ok(boss().planQmShopQueue(rows([[TINDERBOX, 1], [HAMMER, 1]])).every((e) => e.vendorSide === "west"));
});
test("there and back the same way: the nearer shop first", () => {
  const shop = (shopId, x) => ({ shopId, npc: shopId, tile: new Tile(3185 + x, 3440), approxCost: 5 });
  const wants = [[1, shop("far", 90)], [2, shop("near", 20)]].map(([id, s]) => ({ id, qty: 1, options: [{ shop: s, left: 5 }] }));
  assert.deepEqual(planShopTrip(wants, VARROCK, VARROCK).stops.map((s) => s.key), ["near", "far"]);
});
test("a cave is as far as the ground above it", () => {
  assert.equal(tripDistance(new Tile(2998, 9844), new Tile(2998, 3444)), 0);
  assert.ok(tripDistance(SEERS, VARROCK) > tripDistance(VARROCK, FALADOR) + 350);
});
test("each piece makes the next one dearer, up to six times the price", () => {
  assert.equal(shopCost({ approxCost: 100, climb: 10 }, 3), 303);
  assert.equal(shopCost({ approxCost: 100 }, 3), 300);
  const slow = (climb, qty, gone) => Array.from({ length: qty }, (_, i) => Math.min(6, 1 + climb / 1000 * (gone + i))).reduce((a, b) => a + b, 0);
  for (const [climb, qty, gone] of [[10, 1000, 0], [30, 200, 50], [20, 5, 400]])
    assert.ok(Math.abs(shopCost({ approxCost: 1, climb }, qty, gone) - slow(climb, qty, gone)) < 1e-6);
});
test("an ordinary shelf fills up piece by piece", () => {
  reset(); const b = boss(), shop = SHOP_OPTIONS[ROPE].find((s) => s.shopId === "aemad"); // 20 ropes, one a minute
  b.noteQmShelf(shop, ROPE, 5); assert.equal(b.qmShelf(shop, ROPE), 5);
  clock += 3 * MIN; assert.equal(b.qmShelf(shop, ROPE), 8);
  clock += 60 * MIN; assert.equal(b.qmShelf(shop, ROPE), 20);
});
const shopping = (b, items) => {
  b.qmSession = { phase: "buy_shop", startedAt: clock, capFrom: 0, shopMs: 0, shopTickAt: 0, itemsBought: 0, boughtCounts: new Map(), busyAt: new Map(), servicedPeers: new Set(), sentAt: new Map(), shopQueue: [] };
  b.qmSession.shopQueue = b.planQmShopQueue(rows(items));
  return b.qmSession;
};
const quiet = { trimQmShopQueue() {}, qmWaitingPeer: no, qmStepReady: no, prepCoinsOnlyAtNearestBank: async () => "ready" };
test("what a shop turns out not to have is looked for in the next one", async () => {
  reset(); const b = boss(quiet), s = shopping(b, [[FIRE, 100]]), first = s.shopQueue[0].shopId;
  here = SHOP_OPTIONS[FIRE].find((x) => x.shopId === first).tile; open = true; shelf = [{ id: FIRE, name: "Fire rune", count: 30, price: 4 }];
  await b.runQuartermasterJob();
  assert.equal(s.itemsBought, 30);
  assert.equal(total(s.shopQueue, FIRE), 70); assert.ok(s.shopQueue.every((e) => e.shopId !== first));
});
test("a shop he can't get to is left out for this round only, not its goods", async () => {
  reset(); const b = boss({ ...quiet, safeWalkNear: async () => false }), s = shopping(b, [[FIRE, 100]]), first = s.shopQueue[0].shopId;
  for (let i = 0; i < 3; i++)
    await b.runQuartermasterJob();
  assert.equal(total(s.shopQueue, FIRE), 100); assert.ok(s.shopQueue.every((e) => e.shopId !== first));
  b.qmSession = null; assert.ok(b.qmShopCandidates(FIRE).some((x) => x.shopId === first));
});
test("two keepers with one name are two shops", () => {
  const twins = Object.entries(SHOPS).filter(([, s]) => s.npc === "Bartender").map(([k]) => k);
  assert.ok(twins.length > 1);
  assert.equal(new Set(Object.values(SHOP_OPTIONS).flat().filter((s) => s.npc === "Bartender").map(shopKey)).size, twins.length);
});
test("planning again after a stop does not turn the plan around", () => {
  for (const list of LISTS) {
    reset(); const b = boss(); b.qmSession = {};
    const plan = b.planQmShopQueue(rows(list)), first = plan[0].shopId, rest = plan.filter((e) => e.shopId !== first);
    here = b.qmEntryShop(plan[0]).tile;
    const again = b.planQmShopQueue(rest);
    assert.ok(new Set(again.map((e) => e.shopId)).size <= new Set(rest.map((e) => e.shopId)).size);
    for (const [id] of list)
      assert.equal(total(again, id), total(rest, id));
  }
});
test("a long list is planned at once", () => {
  reset(); const list = Object.keys(SHOP_OPTIONS).slice(0, 40).map((id) => [Number(id), 3]), t = performance.now();
  assert.ok(boss().planQmShopQueue(rows(list)).length > 20);
  assert.ok(performance.now() - t < 3000);
});
test("shelves, prices and how they climb are those of the server", { skip: !process.env.CONTENT_ROOT }, () => {
  const C = process.env.CONTENT_ROOT, blocks = (ext) => {
    const out = {};
    for (const f of readdirSync(`${C}/scripts`, { recursive: true }).filter((p) => p.endsWith(ext))) {
      let cur;
      for (const l of readFileSync(`${C}/scripts/${f}`, "utf8").split(/\r?\n/).map((x) => x.trim())) {
        if (l[0] === "[") cur = out[l.slice(1, l.indexOf("]"))] ??= []; else cur?.push(l);
      }
    }
    return out;
  };
  const get = (lines, key) => lines.find((l) => l.startsWith(key))?.slice(key.length), inv = blocks(".inv"), obj = blocks(".obj"), npc = Object.values(blocks(".npc"));
  const names = new Map(readFileSync(`${C}/pack/obj.pack`, "utf8").trim().split(/\r?\n/).map((l) => [Number(l.split("=")[0]), l.split("=")[1]]));
  let checked = 0;
  for (const [key, shop] of Object.entries(SHOPS)) {
    const goods = shop.goods.filter((g) => g.stock !== undefined);
    const keepers = npc.filter((n) => get(n, "name=")?.toLowerCase() === shop.npc.toLowerCase() && get(n, "param=owned_shop,"));
    if (goods.length === 0 || keepers.length === 0)
      continue;
    const fits = keepers.some((n) => {
      const rowsOf = (inv[get(n, "param=owned_shop,")] ?? []).filter((l) => /^stock\d+=/.test(l)).map((l) => l.split("=")[1]);
      return Number(get(n, "param=shop_delta,")) === shop.climb && goods.every((g) => rowsOf.includes(`${names.get(g.id)},${g.stock},${g.restock}`)
        && g.price >= Math.floor(Number(get(obj[names.get(g.id)], "cost=") ?? 1) * Number(get(n, "param=shop_sell_multiplier,") ?? 1000) / 1000));
    });
    assert.ok(fits, key);
    checked += goods.length;
  }
  assert.ok(checked > 200, `${checked}`);
});
