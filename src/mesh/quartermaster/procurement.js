// src/mesh/quartermaster/procurement.js: Quartermaster NPC shop selection, shelf tracking & vendor routing
import { Execution, Locs, Tile } from "@rs2b0t/api";
import { interactAny, isKaramjaTile, isWithinTile, localTile, planarDist } from "../../core/abiHelpers.js";
import { WHITE_WOLF_DIVIDER_X, lcName } from "../../data/items.js";
import { NON_2004_SHOP_NPC_RE, SHOP_OPTIONS, TRADING_HUB_TILE } from "../../data/world.js";
import { ownAccount, sharedAccount, shopEntry } from "../../services/shopEntry.js";
import { QM_QUEST_ANYOF } from "./qmConstants.js";

var QM_SHELF_MIN_MS = 1800000; // an emptied shelf of a slow shop is not worth another trip before this
// Ordinary shops: how fast they fill up is not known. Left alone this long, and twice as long each time the shelf is still empty.
var QM_SHELF_WAIT_MS = 600000;
var QM_SHELF_WAIT_MAX_MS = 3600000;

export const qmProcurementMethods = {
  // Quartermaster-specific cross-mountain shop resolver: considers BOTH West and East NPC shops
  // (e.g. Harry/Arhein/Aemad on West + Nurmof/Bob/Gerrant/Rommik on East), preferring same-side first!
  // `lookAtShelf` false: who sells it at all, also if the shelf is empty just now.
  resolveQmShopSource(id, preferredSide = null, lookAtShelf = true) {
    const list = SHOP_OPTIONS[id];
    if (!Array.isArray(list) || list.length === 0)
      return null;
    const here = localTile() ?? TRADING_HUB_TILE;
    const mySide = preferredSide || (here.x < WHITE_WOLF_DIVIDER_X ? "west" : "east");
    const me = ownAccount(this);
    const eligible = list.filter((s) => {
      if (!s || !s.tile || !s.npc || NON_2004_SHOP_NPC_RE.test(s.npc))
        return false;
      if (isKaramjaTile(s.tile) || this.isSourceBlocked(s, id))
        return false;
      if (!shopEntry(s, me).open)
        return false;
      return !lookAtShelf || this.qmShelf(s, id) > 0;
    });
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
  // a full shelf again once there was time for it. Without this he would run to an empty shelf over and over.
  qmShelf(shop, id, now = Date.now()) {
    const seen = this.mesh.qmShelves?.get(this.qmShelfKey(shop, id));
    if (!shop.stock) // size of the shelf not known
      return !seen || now - seen.at >= seen.wait ? Infinity : seen.left;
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

  // Where he can buy an item or one that counts as the same: [[id, shop, how many are there]].
  qmBuyOptions(id) {
    return [...new Set([id, ...(QM_QUEST_ANYOF[id] ?? [])])].map((opt) => [opt, this.resolveQmShopSource(opt)]).filter(([, shop]) => shop).map(([opt, shop]) => [opt, shop, this.qmShelf(shop, opt)]);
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

  // Group & sort Quartermaster NPC shop queue by side (current side first -> single opposite-side sweep), then by vendor!
  sortQmShopQueueByVendor(queue) {
    if (!Array.isArray(queue) || queue.length === 0)
      return [];
    const here = localTile() ?? TRADING_HUB_TILE;
    const mySide = here.x < WHITE_WOLF_DIVIDER_X ? "west" : "east";
    const eastAnchor = new Tile(3027, 3218, 0); // Port Sarim arrival dock for East-side sweep
    const groups = new Map();
    for (const entry of queue) {
      if (!entry || !(entry.qty > 0))
        continue;
      const shop = this.resolveQmShopSource(entry.id, mySide);
      if (!shop)
        continue;
      const side = shop.tile.x < WHITE_WOLF_DIVIDER_X ? "west" : "east";
      const key = `${side}:${lcName(shop.npc)}`;
      let g = groups.get(key);
      if (!g) {
        const anchor = side === mySide ? here : (side === "east" ? eastAnchor : TRADING_HUB_TILE);
        g = { npc: shop.npc, side, sameSide: side === mySide ? 0 : 1, tile: shop.tile, dist: planarDist(anchor, shop.tile), entries: [] };
        groups.set(key, g);
      }
      entry.vendorNpc = shop.npc;
      entry.vendorSide = side;
      g.entries.push(entry);
    }
    const orderedGroups = [...groups.values()].sort((a, b) => a.sameSide - b.sameSide || a.dist - b.dist || a.npc.localeCompare(b.npc));
    const flattened = [];
    for (const g of orderedGroups) {
      g.entries.sort((a, b) => (a.estCost ?? 0) - (b.estCost ?? 0));
      flattened.push(...g.entries);
    }
    return flattened;
  }
};
