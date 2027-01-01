// src/mesh/quartermaster/procurement.js: Quartermaster NPC shop selection, shelf tracking & vendor routing
import { Execution, Locs } from "@rs2b0t/api";
import { interactAny, isKaramjaTile, isWithinTile, localTile, planarDist } from "../../core/abiHelpers.js";
import { WHITE_WOLF_DIVIDER_X } from "../../data/items.js";
import { NON_2004_SHOP_NPC_RE, SHOP_OPTIONS, TRADING_HUB_TILE } from "../../data/world.js";
import { ownAccount, sharedAccount, shopEntry } from "../../services/shopEntry.js";
import { QM_QUEST_ANYOF } from "./qmConstants.js";
import { qmTrace } from "./qmTrace.js";
import { planShopTrip, shopCost, shopKey, shopSideOf } from "./shopTrip.js";

var QM_SHELF_MIN_MS = 1800000; // an emptied shelf of a slow shop is not worth another trip before this
// Ordinary shops. Left alone this long, and twice as long each time the shelf is still empty.
var QM_SHELF_WAIT_MS = 600000;
var QM_SHELF_WAIT_MAX_MS = 3600000;
var QM_PACK_PIECES = 28; // no more than that at a time, unless it stacks

export const qmProcurementMethods = {
  // Every shop where he can buy an item now, on both sides of the mountain.
  // `lookAtShelf` false: who sells it at all, also if the shelf is empty just now.
  qmShopCandidates(id, lookAtShelf = true) {
    const me = ownAccount(this);
    return (SHOP_OPTIONS[id] ?? []).filter((s) => {
      if (!s || !s.tile || !s.npc || NON_2004_SHOP_NPC_RE.test(s.npc))
        return false;
      if (isKaramjaTile(s.tile) || this.isSourceBlocked(s, id) || this.qmSession?.shopsOut?.has(shopKey(s)))
        return false;
      if (!shopEntry(s, me).open)
        return false;
      return !lookAtShelf || this.qmShelf(s, id) > 0;
    });
  },

  // The nearest of them, for prices and to know whether he can get it. Where he really goes: planQmShopQueue().
  // Quartermaster-specific cross-mountain shop resolver: considers BOTH West and East NPC shops
  // (e.g. Harry/Arhein/Aemad on West + Nurmof/Bob/Gerrant/Rommik on East), preferring same-side first!
  resolveQmShopSource(id, preferredSide = null, lookAtShelf = true) {
    const eligible = this.qmShopCandidates(id, lookAtShelf);
    const here = localTile() ?? TRADING_HUB_TILE;
    const mySide = preferredSide || (here.x < WHITE_WOLF_DIVIDER_X ? "west" : "east");
    if (!eligible.length)
      return null;
    eligible.sort((a, b) => {
      const aSide = a.tile.x < WHITE_WOLF_DIVIDER_X ? "west" : "east";
      const bSide = b.tile.x < WHITE_WOLF_DIVIDER_X ? "west" : "east";
      const aSame = aSide === mySide ? 0 : 1;
      const bSame = bSide === mySide ? 0 : 1;
      if (aSame !== bSame)
        return aSame - bSame;
      return planarDist(here, a.tile) - planarDist(here, b.tile);
    });
    return eligible[0];
  },

  // Would this shop let another bot in, going by what that bot shares? The same answer as for ourselves: see shopEntry().
  peerShopEntry(shop, peerId) {
    return shopEntry(shop, sharedAccount(this.mergePeerSkillAndQuestTelemetry(
      this.readPeerBankCache(peerId), this.mesh.peers.get(peerId), this.mesh.digests.get(peerId))));
  },

  // Shopkeepers in different towns can share a name.
  qmShelfKey(shop, id) {
    return `${shop.npc}@${shop.tile.x},${shop.tile.z}:${id}`;
  },

  // How many pieces of an item to expect in a shop. Nobody has looked yet: a full shelf. After a visit: what was left, and
  // one more for each `restock`. An emptied shelf is left alone for a while first, and a slow shop until it is full: without
  // this he would run to an empty shelf over and over.
  qmShelf(shop, id, now = Date.now()) {
    const seen = this.mesh.qmShelves?.get(this.qmShelfKey(shop, id));
    if (!shop.stock) // size of the shelf not known
      return !seen || now - seen.at >= seen.wait ? Infinity : seen.left;
    if (seen && !shop.qmOnly)
      return seen.left <= 0 && now - seen.at < seen.wait ? 0 : Math.min(shop.stock, seen.left + Math.floor((now - seen.at) / (shop.restock * 600)));
    if (!seen || now - seen.at >= Math.max(QM_SHELF_MIN_MS, (shop.stock - seen.left) * shop.restock * 600))
      return shop.stock;
    return seen.left;
  },

  // `foundEmpty`: there was nothing when he came, not only after he bought.
  noteQmShelf(shop, id, left, foundEmpty = false) {
    const shelves = this.mesh.qmShelves ??= new Map();
    const key = this.qmShelfKey(shop, id);
    const before = shelves.get(key);
    const wait = foundEmpty && before?.left === 0 ? Math.min(before.wait * 2, QM_SHELF_WAIT_MAX_MS) : QM_SHELF_WAIT_MS;
    shelves.set(key, { left: Math.max(0, Math.min(left, shop.stock ?? Infinity)), at: Date.now(), wait });
  },

  // Where he can buy an item or one that counts as the same: [[id, nearest shop, how many there are in all shops together]].
  qmBuyOptions(id) {
    return [...new Set([id, ...(QM_QUEST_ANYOF[id] ?? [])])].map((opt) => [opt, this.resolveQmShopSource(opt)]).filter(([, shop]) => shop).map(([opt, shop]) => [opt, shop, this.qmShopCandidates(opt).reduce((sum, s) => sum + this.qmShelf(s, opt), 0)]);
  },

  // The walker finds its way through doors, not up to a shop on another floor.
  async climbToShop(shop) {
    const level = localTile()?.level ?? 0;
    if (!shop.stairs || level === shop.tile.level)
      return "there";
    if (!isWithinTile(shop.stairs.stand, 3))
      return await this.safeWalkNear(shop.stairs.stand, 1, `stairs to ${shop.npc}`) ? "on_the_way" : "failed";
    const stairs = Locs.query().where((l) => l.id === shop.stairs.up).within(6).nearest();
    if (!stairs || !await interactAny(stairs, ["Climb-up", "Walk-up"]))
      return "failed";
    await Execution.delayUntil(() => (localTile()?.level ?? level) !== level, 5000);
    return (localTile()?.level ?? level) !== level ? "on_the_way" : "failed";
  },

  // Coins to carry for these rows: [{ id, shop, qty }]. Every piece makes the next one dearer, and what others took before counts as well.
  qmPurseFor(rows) {
    return Math.ceil(rows.reduce((sum, { id, shop, qty }) => {
      const rough = qty * Math.max(10, shop.approxCost || 50) * (qty > 3 ? 1.5 : 1.15);
      const left = this.qmShelf(shop, id);
      const gone = shop.stock && Number.isFinite(left) ? Math.max(0, shop.stock - left) : 0;
      return sum + Math.max(rough, shopCost(shop, shop.stackable ? qty : Math.min(qty, QM_PACK_PIECES), gone) * 1.1);
    }, 0)) + 500;
  },

  // The shop a row of the shopping list is meant for, if it is still worth going there.
  qmEntryShop(entry) {
    return this.qmShopCandidates(entry.id).find((s) => shopKey(s) === entry.shopId) ?? null;
  },

  // He can't get to this shop or get it open: not again this round. What was to come from there is looked for elsewhere.
  leaveQmShopOut(qm, shop) {
    (qm.shopsOut ??= new Set()).add(shopKey(shop));
    qm.shopQueue = this.planQmShopQueue(qm.shopQueue);
  },

  // Puts the shopping list in the order of the best trip and notes on each row where to buy it. An item can be split over
  // several shops. What nobody has now drops out; the bots still want it in the next round.
  planQmShopQueue(queue) {
    const wants = new Map();
    for (const entry of Array.isArray(queue) ? queue : []) {
      if (!entry || !(entry.qty > 0))
        continue;
      const key = `${entry.id}:${entry.forId ?? entry.id}`; // the parts of a split item belong together again
      const same = wants.get(key);
      if (same)
        same.qty += entry.qty;
      else
        wants.set(key, { id: entry.id, qty: entry.qty, entry, options: this.qmShopCandidates(entry.id).map((shop) => ({ shop, left: this.qmShelf(shop, entry.id) })) });
    }
    if (wants.size === 0)
      return [];
    const qm = this.qmSession;
    const here = localTile() ?? TRADING_HUB_TILE;
    const base = qm?.tripBase ?? this.qmBase?.().tile ?? here; // while shopping the nearest bank keeps changing
    if (qm)
      qm.tripBase = base;
    const trip = planShopTrip([...wants.values()], here, base);
    qmTrace(this, "shop_trip", () => ({ stops: trip.stops.map((s) => [s.key, s.items.map((i) => [i.want.id, i.qty])]), tiles: Math.round(trip.tiles), gp: Math.round(trip.gp) }));
    return trip.stops.flatMap((stop) => stop.items
      .map(({ want, shop, qty }) => ({ ...want.entry, qty, shopId: stop.key, vendorNpc: shop.npc, vendorSide: shopSideOf(shop.tile) }))
      .sort((a, b) => (a.estCost ?? 0) - (b.estCost ?? 0)));
  }
};
