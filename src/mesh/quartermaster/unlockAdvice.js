// src/mesh/quartermaster/unlockAdvice.js: Which quest or skill would open a shop for things the bots wait for. Only written to the log.
import { itemName } from "../../data/items.js";
import { SUPPLY_RECIPES } from "../../data/supplies.js";
import { GATHER_SOURCES } from "../../data/world.js";
import { ownAccount, questTitle, sharedAccount, shopEntry } from "../../services/shopEntry.js";
import { unlockPath } from "../../services/unlockPath.js";
import { QM_QUEST_ANYOF } from "./qmConstants.js";
import { shopKey } from "./shopTrip.js";

var ADVICE_EVERY_MS = 600000;
var ADVICE_REPEAT_MS = 7200000; // the same advice again, with the levels of then
var ADVICE_LINES = 3;
var ADVICE_ITEMS = 4;

const several = (count, one) => `${count} ${one}${count === 1 ? "" : "s"}`;

export const unlockAdviceMethods = {
  // What each bot would like to have, whether anybody can get it or not: [{ peerId, ids }]
  fleetWishes(fleet, now = Date.now()) {
    return fleet.map((peer) => {
      const cache = this.readPeerBankCache(peer.peerId, now);
      if (!cache || !Array.isArray(cache.bank))
        return { peerId: peer.peerId, ids: [] };
      const live = this.mergePeerSkillAndQuestTelemetry(cache, peer, this.mesh.digests.get(peer.peerId));
      const gear = this.computeGearNeedsForAccount(this.buildOwnershipIndexFromPeerCache(cache), live.levels, live.quests, { useCombat: cache.useCombat, useRanged: cache.useRanged });
      return { peerId: peer.peerId, ids: [...new Set([...gear, ...(cache.readyQuestNeeds ?? []), ...(cache.next ?? [])].map(([id]) => id).filter((id) => typeof id === "number"))] };
    });
  },

  // The shops closed to the whole fleet that sell an item, or one that counts as the same: [[id, shop]].
  // None if it can be had in some other way.
  closedShopsFor(id, fleet) {
    if (GATHER_SOURCES[id] || SUPPLY_RECIPES[id] || this.qmTotalSpareWithAnyOf(id, false) > 0)
      return [];
    const same = [...new Set([id, ...(QM_QUEST_ANYOF[id] ?? [])])];
    if (same.some((i) => this.resolveQmShopSource(i, null, false)))
      return [];
    const rows = same.flatMap((i) => this.qmLockedShops(i).map((shop) => [i, shop]));
    return rows.some(([, shop]) => fleet.some((p) => this.peerShopEntry(shop, p.peerId).open)) ? [] : rows; // that bot can buy it
  },

  // The bot, or the Quartermaster himself, that has the least to do until this shop lets it in.
  nearestToShop(shop, fleet, now = Date.now()) {
    const accounts = fleet.map((p) => [p.name, {
      ...sharedAccount(this.mergePeerSkillAndQuestTelemetry(this.readPeerBankCache(p.peerId, now), p, this.mesh.digests.get(p.peerId))), combat: p.combatLevel ?? 0
    }]);
    accounts.push([this.getMyName(), { ...ownAccount(this), combat: this.combatLevel() }]);
    return accounts.filter(([, account]) => shopEntry(shop, account).known).map(([name, account]) => ({ name, path: unlockPath(shop, account) })).filter((c) => c.path)
      .sort((a, b) => a.path.effort - b.path.effort || a.name.localeCompare(b.name))[0] ?? null;
  },

  // The best first: most wishes come true, then least to do. [{ shop, name, path, items, bots, wishes }]
  planUnlocks(now = Date.now()) {
    const fleet = this.meshSameWorldPeers(now).filter((p) => this.isPeerEligibleForQm(p));
    const shopsFor = new Map();
    const found = new Map();
    for (const { peerId, ids } of this.fleetWishes(fleet, now)) {
      for (const id of ids) {
        if (!shopsFor.has(id))
          shopsFor.set(id, this.closedShopsFor(id, fleet));
        for (const [sold, shop] of shopsFor.get(id)) {
          const key = shopKey(shop);
          const row = found.get(key) ?? { shop, items: new Map(), bots: new Set(), wishes: new Set() };
          row.items.set(sold, (row.items.get(sold) ?? 0) + 1);
          row.bots.add(peerId);
          row.wishes.add(`${peerId}:${id}`); // legs or skirt: one wish
          found.set(key, row);
        }
      }
    }
    return [...found.values()]
      .map((row) => ({ ...row, items: [...row.items].sort((a, b) => b[1] - a[1]).map(([id]) => id), bots: row.bots.size, wishes: row.wishes.size, ...this.nearestToShop(row.shop, fleet, now) }))
      .filter((row) => row.path)
      .sort((a, b) => b.wishes - a.wishes || a.path.effort - b.path.effort);
  },

  unlockText({ shop, name, path, items, bots }) {
    const todo = [
      ...path.levels.map(([skill, has, needs]) => `${skill} ${needs} (has ${has})`),
      ...(path.combat ? [`combat level ${path.combat[1]} (has ${path.combat[0]})`] : []),
      ...(path.points ? [`${several(path.points[1] - path.points[0], "more quest point")} (${path.points[0]} of ${path.points[1]})`] : []),
      ...path.quests.map(questTitle),
      ...path.unsure.map((q) => `${questTitle(q)} (not known if done)`)
    ];
    const more = items.length - ADVICE_ITEMS;
    return `${name} for ${shop.npc}'s shop - still needs ${todo.join(", ")}. Opens ${items.slice(0, ADVICE_ITEMS).map(itemName).join(", ")}${more > 0 ? ` and ${more} more` : ""} for ${several(bots, "bot")}`;
  },

  // Changes nothing in what any bot does. When the advice is another one than before, or once in a while.
  logUnlockAdvice(now = Date.now()) {
    const seen = this.mesh.unlockAdvice ??= { at: 0, saidAt: 0, sig: "" };
    if (now - seen.at < ADVICE_EVERY_MS)
      return;
    seen.at = now;
    try {
      const best = this.planUnlocks(now).slice(0, ADVICE_LINES);
      const sig = best.map((u) => `${shopKey(u.shop)}:${u.name}`).join();
      if (!sig || (sig === seen.sig && now - seen.saidAt < ADVICE_REPEAT_MS))
        return;
      seen.sig = sig;
      seen.saidAt = now;
      best.forEach((u, i) => this.log(`mesh qm: unlock next${best.length > 1 ? ` (${i + 1} of ${best.length})` : ""}: ${this.unlockText(u)}`));
    } catch (err) { this.recordError("unlockAdvice:logUnlockAdvice", err); }
  }
};
