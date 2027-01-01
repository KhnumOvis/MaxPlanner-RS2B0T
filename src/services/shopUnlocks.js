// src/services/shopUnlocks.js: Notices when a quest, level or quest points open a shop, and has it used right away
import { Quests } from "@rs2b0t/api";
import { isQuestComplete, normQuest } from "../data/quests.js";
import { SHOPS, SHOP_QUESTS } from "../data/shops.js";
import { ownAccount, shopEntry } from "./shopEntry.js";

var SHOP_UNLOCK_CHECK_MS = 5000;
var GATED_SHOPS = Object.entries(SHOPS).filter(([, shop]) => shop.needs);

export const shopUnlockMethods = {
  // Every tick, before the mesh: at once when the quest points changed, else every few seconds.
  noticeShopUnlocks(now = Date.now()) {
    // Until the bank and the quest list were read, levels and quests may still be loading: nothing to compare with.
    if (!this.hasAuditedBankOnce || !(this.questMap?.size > 0))
      return;
    try {
      const watch = this.shopWatch;
      const qp = Quests.points();
      if (qp === watch.qp && now - watch.at < SHOP_UNLOCK_CHECK_MS)
        return;
      watch.qp = qp;
      watch.at = now;
      this.readShopQuests();
      const me = ownAccount(this);
      for (const [key, shop] of GATED_SHOPS) {
        if (watch.open.has(key)) // what is open stays open, also when a level is drained for a moment
          continue;
        const entry = shopEntry(shop, me);
        if (entry.open) {
          watch.open.add(key);
          if (watch.locked.has(key))
            this.onShopUnlocked(shop);
        } else if (entry.known) {
          watch.locked.add(key);
        }
      }
    } catch (err) { this.recordError("shopUnlocks:noticeShopUnlocks", err); }
  },

  // The quest list is otherwise only read with the bank audit. A quest just done would leave its shop locked until then.
  readShopQuests() {
    if (SHOP_QUESTS.every((q) => isQuestComplete(this.questMap.get(q))))
      return;
    for (const row of Quests.all()) {
      const name = normQuest(row.name);
      if (SHOP_QUESTS.includes(name) && isQuestComplete(row.status))
        this.questMap.set(name, row.status);
    }
  },

  onShopUnlocked(shop) {
    this.log(`shop unlocked: ${shop.npc} now sells to us - ${shop.goods.map((g) => g.name).join(", ")}`);
    // The Quartermaster looks again now what the others want, without the break between two rounds for busy bots.
    this.mesh.qmBusyShopAt = 0;
    this.mesh.lastMatchCheckAt = 0;
  }
};
