// src/mesh/quartermaster/shopOrder.js: Shopping on order. Where the Quartermaster is not let in, a bot that is buys for the fleet.
import { invCoins, isKaramjaTile } from "../../core/abiHelpers.js";
import { COINS_ID, itemName, n } from "../../data/items.js";
import { NON_2004_SHOP_NPC_RE, SHOP_OPTIONS } from "../../data/world.js";
import { ownAccount, shopEntry } from "../../services/shopEntry.js";
import { meshRegionForTile } from "../mesh.js";
import { shopCost, shopKey } from "./shopTrip.js";

var BUY_ORDER_KEEP_COINS = 25000; // a bot is never left with less of its own; what is missing the Quartermaster brings first
var BUY_ORDER_MARGIN_GP = 300; // tolls, and a price that is a little higher than expected
var BUY_ORDER_MAX_MS = 3600000;
var BUY_ORDER_PIECES = 27; // one pack
var BUY_ORDER_PAUSE = /^(other_delivery|low_hp|in_combat|in_dialogue)$/;

// What the whole purchase may cost
const buyOrderGp = (shop, qty) => Math.ceil(shopCost(shop, qty) * 1.1) + BUY_ORDER_MARGIN_GP;

export const shopOrderMethods = {
  // ---- Quartermaster ----------------------------------------------------------------------------------
  // Shops that sell an item and are closed to him, if no shop that has it lets him in. Not known yet is not closed.
  qmLockedShops(id) {
    const rows = (SHOP_OPTIONS[id] ?? []).filter((s) => s.npc && s.tile && !s.onlyNearby && !NON_2004_SHOP_NPC_RE.test(s.npc) && !isKaramjaTile(s.tile));
    const me = ownAccount(this);
    const entries = rows.map((s) => shopEntry(s, me));
    return entries.some((e) => e.open) ? [] : rows.filter((_, i) => entries[i].known);
  },

  // Coins he still has to bring for an order. The bank count the bot shares can be a minute old.
  qmOrderCoinsMissing(order, peer) {
    return Math.max(0, order.coins - (peer.bankCoins ?? 0));
  },

  // What he can give out for orders, less what he has promised already.
  qmOrderFunds(jobs, fleet) {
    const promised = fleet.reduce((sum, p) => sum + (jobs[p.peerId]?.buy ? this.qmOrderCoinsMissing(jobs[p.peerId], p) : 0), 0);
    return this.qmSpareCoins() - this.settings.num("meshQuartermasterReserveGp", 25000) - promised;
  },

  // The order for this bot, or null if neither he nor the bot can pay it.
  qmPurchaseFor(peer, shop, id, qty, funds) {
    const has = peer.bankCoins ?? 0;
    for (let pieces = qty; pieces > 0; pieces = Math.floor(pieces / 2)) {
      const gp = buyOrderGp(shop, pieces);
      const order = { id, qty: pieces, buy: shopKey(shop), gp, coins: gp + Math.min(BUY_ORDER_KEEP_COINS, has) };
      const missing = this.qmOrderCoinsMissing(order, peer);
      if (missing === 0 || missing <= funds)
        return order;
    }
    return null;
  },

  // Free bots on the side of the shop that are let in. One on an older version does not know these orders.
  qmBuyers(shop, id, fleet) {
    const side = meshRegionForTile(shop.tile);
    return fleet.filter((p) => p.buysOnOrder && p.side === side && !p.jobNo?.includes(id)
      && (p.jobFree || this.mesh.qmJobs?.[p.peerId]?.id === id) && this.peerShopEntry(shop, p.peerId).open);
  },

  // Could he have it bought? Then a bot can ask for it, as if he bought it himself.
  canQmOrderPurchase(id, now = Date.now()) {
    const shops = this.qmLockedShops(id);
    if (shops.length === 0)
      return false;
    const fleet = this.meshSameWorldPeers(now).filter((p) => this.isPeerEligibleForQm(p));
    const funds = this.qmOrderFunds({}, fleet);
    return shops.some((shop) => this.qmBuyers(shop, id, fleet).some((p) =>
      this.mesh.qmJobs?.[p.peerId]?.id === id || this.qmPurchaseFor(p, shop, id, 1, funds)));
  },

  // Puts the purchases among the jobs of this round. Returns the items somebody is buying.
  assignPurchases(jobs, demand, fleet, away, now = Date.now()) {
    const old = this.mesh.qmJobs ?? {};
    const buying = new Set(away.filter((j) => j.buy).map((j) => j.id));
    for (const p of fleet) {
      const order = old[p.peerId];
      if (order?.buy)
        this.noteQmPurchase(order, p, now);
    }
    for (const want of demand.totals) {
      const { id } = want;
      const busy = buying.has(id) || [...away, ...fleet.map((p) => old[p.peerId])].some((j) => j?.id === id && !j.buy); // somebody gathers or hunts it
      const shops = busy ? [] : this.qmLockedShops(id);
      if (shops.length === 0)
        continue;
      // What any bot has lying about counts, wherever it is: these things are too dear to buy twice.
      const need = want.totalQty - this.qmTotalSpareWithAnyOf(id, false)
        - fleet.reduce((sum, p) => sum + (new Map(this.readPeerBankCache(p.peerId, now)?.spare ?? []).get(id) ?? 0), 0);
      if (need <= 0)
        continue;
      const goesOn = fleet.find((p) => {
        const o = old[p.peerId];
        return o?.buy && o.id === id && !jobs[p.peerId] && !p.jobNo?.includes(id) && (o.got ?? 0) < o.qty && now - o.since < BUY_ORDER_MAX_MS
          && (p.jobFree || p.working?.id === id || BUY_ORDER_PAUSE.test(p.qmBusy ?? ""));
      });
      if (goesOn) {
        jobs[goesOn.peerId] = old[goesOn.peerId];
        buying.add(id);
        continue;
      }
      const funds = this.qmOrderFunds(jobs, fleet);
      const wants = (p) => demand.peers.find((d) => d.peerId === p.peerId)?.items.find((it) => it.id === id)?.qty ?? 0;
      for (const shop of shops) {
        const qty = Math.min(need, this.qmShelf(shop, id), shop.stackable ? Infinity : BUY_ORDER_PIECES);
        if (!(qty > 0))
          continue;
        // Best one that wants it itself, then one that has no other order, then the richest
        const picks = this.qmBuyers(shop, id, fleet).filter((p) => !jobs[p.peerId] && p.jobFree)
          .sort((a, b) => Number(wants(b) > 0) - Number(wants(a) > 0) || Number(!!old[a.peerId]) - Number(!!old[b.peerId]) || (b.bankCoins ?? 0) - (a.bankCoins ?? 0));
        const [buyer, order] = picks.map((p) => [p, this.qmPurchaseFor(p, shop, id, qty, funds)]).find(([, o]) => o) ?? [];
        if (!buyer)
          continue;
        jobs[buyer.peerId] = { ...order, own: Math.min(order.qty, wants(buyer)), had: this.qmPeerHas(buyer.peerId, id, now), since: now };
        buying.add(id);
        const missing = this.qmOrderCoinsMissing(order, buyer);
        this.log(`mesh qm: ${shop.npc} does not let me in - ${buyer.name} buys ${n(order.qty)} x ${itemName(id)}${missing > 0 ? `, I bring ${n(missing)}gp for it` : ""}`);
        break;
      }
    }
    return buying;
  },

  qmPeerHas(peerId, id, now = Date.now()) {
    const cache = this.readPeerBankCache(peerId, now);
    return [...(cache?.bank ?? []), ...(cache?.inv ?? []), ...(cache?.equip ?? [])].reduce((sum, [i, qty]) => sum + (i === id ? qty : 0), 0);
  },

  // Keeps the shelf up to date: what the bot has bought is gone, and a bot that gave up most likely found it empty.
  noteQmPurchase(order, peer, now = Date.now()) {
    const shop = (SHOP_OPTIONS[order.id] ?? []).find((s) => shopKey(s) === order.buy);
    if (!shop)
      return;
    const got = Math.max(order.got ?? 0, this.qmPeerHas(peer.peerId, order.id, now) - (order.had ?? 0));
    if (got > (order.got ?? 0)) {
      this.noteQmShelf(shop, order.id, this.qmShelf(shop, order.id) - (got - (order.got ?? 0)));
      order.got = got;
      const bought = this.mesh.qmBought ??= new Map(); // he goes to fetch it, also from the other side
      bought.set(peer.peerId, (bought.get(peer.peerId) ?? new Set()).add(order.id));
    }
    if (peer.jobNo?.includes(order.id))
      this.noteQmShelf(shop, order.id, 0, true);
  },

  // Of what a bot across the mountain can spare, the things it bought on order. None while he can't get there.
  boughtAcross(peer, spare) {
    const ids = this.mesh.qmBought?.get(peer.peerId);
    return ids && this.mesh.qmNoCross?.side !== peer.side ? spare.filter(([id]) => ids.has(id)) : [];
  },

  // ---- The bot that buys ---------------------------------------------------------------------------------
  myBuyOrder() {
    const order = this.myQmJob?.();
    return order?.buy ? order : null;
  },

  // Its own coins stay: it sets out once it has them and the price of what is still to buy.
  buyCoinsMissing(order = this.myBuyOrder()) {
    if (!order)
      return 0;
    const left = Math.max(0, order.qty - this.boughtOnOrder(order));
    const target = left > 0 ? order.coins - order.gp + Math.ceil(order.gp * left / order.qty) : 0;
    return Math.max(0, target - (this.cachedBankOnly.get(COINS_ID) ?? 0) - invCoins());
  },

  boughtOnOrder(order) {
    const start = this.mesh.buyStart;
    return start?.id === order.id && start.since === order.since ? Math.max(0, (this.bankStock.get(order.id) ?? 0) - start.had) : 0;
  },

  // Returns "started", "waiting" (for the coins), "done" or why not.
  startBuyOrder(order) {
    const m = this.mesh;
    const { id } = order;
    const shop = (SHOP_OPTIONS[id] ?? []).find((s) => shopKey(s) === order.buy);
    if (!shop)
      return "I don't know that shop";
    const entry = shopEntry(shop, ownAccount(this));
    if (!entry.open)
      return `${shop.npc} is ${entry.text}`;
    if (!this.canTravelTo(shop.tile))
      return "the shop is on the other side of the mountain";
    if (this.isSourceBlocked(shop, id))
      return `${shop.npc} had none, or I could not get there`;
    if (m.buyStart?.id !== id || m.buyStart.since !== order.since) {
      m.buyStart = { id, since: order.since, had: this.bankStock.get(id) ?? 0, tries: 0 };
      // Everything it buys is for the others, except what it asked for itself
      const inBank = this.cachedBankOnly.get(id) ?? 0;
      (m.qmJobItems ??= new Map()).set(id, { own: inBank - this.meshSurplusOf(id) + (order.own ?? 0) });
    }
    const qty = order.qty - this.boughtOnOrder(order);
    if (qty <= 0)
      return "done";
    const missing = this.buyCoinsMissing(order);
    if (missing > 0) {
      if (!m.buyStart.asked) {
        m.buyStart.asked = true;
        this.log(`job from the Quartermaster: ${n(order.qty)} x ${itemName(id)} from ${shop.npc} - waiting for ${n(missing)}gp from him`);
        this.meshPublishSupplyDigest?.(true); // he reads there what is missing
      }
      return "waiting";
    }
    if (++m.buyStart.tries > 3)
      return "three tries brought nothing";
    this.mode = "shop";
    this.jobTripsDone = 0;
    this.activeJob = { type: "shop", id, qty, bought: 0, shop, reason: "for the Quartermaster", qmJob: true, buyOrder: order.buy, gp: Math.ceil(order.gp * qty / order.qty) };
    this.meshClaimSpot(`shop:${order.buy}:${id}`);
    return "started";
  }
};
