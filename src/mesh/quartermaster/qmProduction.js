// src/mesh/quartermaster/qmProduction.js: what the fleet can spare, what the Quartermaster stocks up, and who makes it
import { Bank, Game, Shop } from "@rs2b0t/api";
import { idsForItem, invCoins, invFull, localTile } from "../../core/abiHelpers.js";
import { meshRegionForTile } from "../mesh.js";
import { AMULET_OF_POWER, DIAMOND_IDS } from "./amuletOrder.js";
import { groundSecondaryName } from "../../activities/skills/herblorePipeline.js";
import { normalizeName } from "../../core/chatParsers.js";
import { storeRead, storeWrite } from "../../core/persistence.js";
import { CANNONBALL_ID, CANNON_PART_IDS, qmMaxQty } from "./qmConstants.js";
import { COMBAT_MELEE_SLOTS, COMBAT_RANGED_SLOTS } from "../../data/combat.js";
import { COINS_ID, FOOD_SET, itemName, lcName, n } from "../../data/items.js";
import { QUEST_CATALOG } from "../../data/quests.js";
import { SUPPLY_RECIPES } from "../../data/supplies.js";
import { ALL_TELE_JEWELRY_IDS, DROP_HUNTS, FREE_GROUND_SPAWNS, GATHER_SOURCES, SHOP_OPTIONS, TOOL_TIER_CATALOG } from "../../data/world.js";

var BOT_KEEP_COINS = 25000; // agreed: never leave a bot with less
var KEEP_MATERIAL = 50;
var COLLECT_MIN_COINS = 1000;
var COIN_GIFT_MAX = 13000; // Dragon Slayer costs 12,090
var FUND_MAX_BOTS = 3; // cap simultaneous treasury earners so the fleet keeps progressing
var FUND_HYSTERESIS_GP = 20000;
var FUND_PER_BOT_MIN_GP = 5000;
var KIT_COINS = 1000;
var KIT_FOOD = 10;
var KIT_POOR_COINS = 500;
var KIT_MAX_TOTAL_LEVEL = 70;
var STOCK_UP_EVERY_MS = 1200000;
var STOCK_UP_MAX_GP = 10000;
var CRAFT_MAX_MS = 720000;
var RECEIVED_KEEP_MS = 7200000;
var QM_JOB_REFRESH_MS = 60000;
var QM_JOB_REFUSED_MS = 1800000;
var QM_JOB_MAX_MS = 2700000;

// Materials a skill uses up; a bot training that skill keeps all of them.
var SKILL_MATERIALS = {
  smithing: /\b(ore|coal|bar)\b/i,
  firemaking: /\blogs$/i,
  fletching: /\blogs$|bow ?string|feather|flax|arrow/i,
  cooking: /^raw |flour|dough|pie|pizza|cake/i,
  crafting: /leather|hide|wool|flax|clay|gold bar|silver bar|gem|sapphire|emerald|ruby|diamond|thread|needle|mould/i,
  magic: /\brune$|staff/i,
  runecraft: /essence|talisman|tiara/i,
  herblore: /herb|vial|potion|leaf|eye of newt|pestle/i,
  prayer: /bones/i,
  ranged: /arrow|bow|bolt|dart|knife/i
};
var MATERIAL_RE = /\b(ore|coal|bar|logs|essence|clay|wool|flax|feather|hide|leather|bones)\b|\brune$/i;

var sharableIds = null;

// Quest items, their ingredients, gatherable things, tools and gear. Anything else stays where it is.
function sharableItemIds() {
  if (sharableIds)
    return sharableIds;
  sharableIds = new Set();
  for (const quest of QUEST_CATALOG) {
    for (const item of quest.items ?? []) {
      for (const id of [item.id, ...(item.anyOf ?? [])])
        sharableIds.add(id);
    }
  }
  for (const [id, recipe] of Object.entries(SUPPLY_RECIPES)) {
    sharableIds.add(Number(id));
    for (const [part] of recipe.inputs ?? [])
      sharableIds.add(part);
    for (const tool of recipe.tools ?? [])
      sharableIds.add(tool);
  }
  for (const id of Object.keys(GATHER_SOURCES))
    sharableIds.add(Number(id));
  for (const tiers of Object.values(TOOL_TIER_CATALOG)) {
    for (const tool of tiers)
      sharableIds.add(tool.id);
  }
  for (const slots of [COMBAT_MELEE_SLOTS, COMBAT_RANGED_SLOTS]) {
    for (const gear of Object.values(slots).flat())
      sharableIds.add(gear.id);
  }
  for (const id of [...DIAMOND_IDS, ...CANNON_PART_IDS, CANNONBALL_ID])
    sharableIds.add(id);
  for (const id of [COINS_ID, ...ALL_TELE_JEWELRY_IDS])
    sharableIds.delete(id);
  return sharableIds;
}

const QM_JOB_AWAY_MS = 600000;
const QM_JOB_PAUSE = /^(other_delivery|low_hp|in_combat|in_dialogue)$/; // busy for a moment: it keeps its order
const QM_ORDER_GONE_MS = 120000;
const HERB_ORDER_MIN = 14; // fewer the Quartermaster picks up himself

export const qmProductionMethods = {
  // ---- What this bot can spare ----------------------------------------------------------------------
  // How many of an item this bot still needs itself: planned purchases, the quests it has yet to do, and whatever the
  // skill it is training uses up. Worn gear and the best tool are never counted as spare (qmSpareBankCount).
  meshOwnNeed(id, name) {
    if (this.readyQuestNeeds?.has(id) || Date.now() < (this.mesh.qmReceived?.get(id) ?? 0))
      return Infinity; // still short of it, or only just got it: things must not travel back and forth
    const skills = [this.focus?.skill, this.lockedTask?.skill, this.suspendedTask?.skill, this.activeJob?.skill].filter(Boolean);
    if (skills.some((s) => (s === "combat" ? /arrow|bolt|\brune$/i : SKILL_MATERIALS[s])?.test(name)))
      return Infinity;
    let quests = 0;
    for (const qs of this.questStatuses) {
      if (qs.state === "COMPLETE")
        continue;
      quests += (qs.quest.items ?? []).find((item) => item.id === id || item.anyOf?.includes(id))?.qty ?? 0;
    }
    return Math.max(this.wantedMap.get(id) ?? 0, quests) + (MATERIAL_RE.test(name) ? KEEP_MATERIAL : 0);
  },

  meshSurplusOf(id) {
    if (id === COINS_ID) {
      const inBank = this.cachedBankOnly.get(COINS_ID) ?? 0;
      const job = this.mesh.qmJobItems?.get(COINS_ID);
      if (job && inBank > job.own)
        return inBank - job.own; // earned explicitly on a QM treasury fund job
      return Math.max(0, inBank - BOT_KEEP_COINS - Math.max(0, this.goldShortfallTarget || 0) - (this.myBuyOrder?.()?.gp ?? 0));
    }
    const name = lcName(this.idNames.get(id) ?? itemName(id));
    const inBank = this.cachedBankOnly.get(id) ?? 0;
    const job = this.mesh.qmJobItems?.get(id);
    if (job && inBank > job.own)
      return inBank - job.own; // gathered for the others, whatever we could use ourselves
    const isFood = FOOD_SET.has(name);
    if (isFood) {
      if (!this.settings?.bool?.("qmShareSurplusFood", false))
        return 0;
      const keepMin = Math.max(0, Number(this.settings?.num?.("qmFoodKeepMin", 100) ?? 100) || 0);
      return Math.max(0, Math.min(this.qmSpareBankCount(id, false), inBank - Math.max(keepMin, this.meshOwnNeed(id, name))));
    }
    if (!sharableItemIds().has(id) || (DIAMOND_IDS.includes(id) && this.amuletOrder()))
      return 0;
    return Math.max(0, Math.min(this.qmSpareBankCount(id, false), inBank - this.meshOwnNeed(id, name)));
  },

  // [[id, qty]], published with the bank list.
  meshSurplus() {
    if (!this.hasAuditedBankOnce)
      return [];
    return [...this.cachedBankOnly.keys()].map((id) => [id, this.meshSurplusOf(id)]).filter(([, qty]) => qty > 0).slice(0, 150);
  },

  // The quests after the present one and what they still lack.
  meshNextNeeds() {
    return this.shouldPrepQuests() ? this.nextQuests(20).filter((q) => q.reachable && q.items.length > 0).slice(0, 4).flatMap((q) => q.items.map((i) => [i.id, i.qty])).slice(0, 60) : [];
  },

  kitStoreKey() {
    return `maxplanner:kit:${normalizeName(this.getMyName())}`;
  },

  // A brand-new account without money gets coins and food once; tools and gear come with the normal deliveries.
  needsStarterKit() {
    if (!this.hasAuditedBankOnce || (this.cachedBankOnly.get(COINS_ID) ?? 0) + invCoins() >= KIT_POOR_COINS)
      return false;
    const total = Object.values(this.buildMeshSkillsSnapshot()).reduce((sum, level) => sum + (Number(level) || 0), 0);
    return total <= KIT_MAX_TOTAL_LEVEL && !storeRead(this.kitStoreKey());
  },

  noteQmReceived(ids) {
    const until = Date.now() + RECEIVED_KEEP_MS;
    const got = this.mesh.qmReceived ??= new Map();
    for (const id of ids)
      got.set(id, until);
  },

  markStarterKit() {
    storeWrite(this.kitStoreKey(), { at: Date.now() });
  },

  // Coins this bot could use from richer ones: { gp, food }.
  meshCoinNeed() {
    const kit = this.needsStarterKit();
    const target = Math.min(COIN_GIFT_MAX, this.planQuestCoins()?.targetGp ?? 0);
    const reqGp = Math.max(0, Number(this.coinRequestGp) || 0);
    const have = (this.cachedBankOnly.get(COINS_ID) ?? 0) + invCoins();
    return { gp: Math.max(0, target - have, kit ? KIT_COINS - have : 0, this.buyCoinsMissing?.() ?? 0, reqGp > 0 ? reqGp - have : 0), food: kit && this.foodCount() < KIT_FOOD ? KIT_FOOD - this.foodCount() : 0 };
  },

  // ---- Handing back ----------------------------------------------------------------------------------
  verifyCollectItems(items) {
    return items
      .map(([id, qty, nm]) => ({ id, qty: Math.min(Math.max(1, Number(qty) || 1), this.meshSurplusOf(id)), name: nm || itemName(id) }))
      .filter((b) => b.qty > 0)
      .map((b) => ({ ...b, actualQty: b.qty, itemIds: idsForItem(b.id), noted: false, preHeld: 0 }));
  },

  // Free bots on our side that can spare something, and those across the mountain with what they bought on order:
  // [{ peer, spare: Map }]
  qmGivers(now = Date.now()) {
    const side = meshRegionForTile(localTile());
    const out = [];
    for (const peer of this.meshSameWorldPeers(now)) {
      if (!this.isPeerEligibleForQm(peer) || peer.qmBusy || (peer.side !== side && !this.mesh.qmBought?.has(peer.peerId)) || this.isQmPeerPaused(peer.name, now) || this.qmSession?.collectedFrom.has(peer.peerId))
        continue;
      const cache = this.readPeerBankCache(peer.peerId, now);
      const rows = Array.isArray(cache?.spare) ? cache.spare : [];
      const spare = new Map(peer.side === side ? rows : this.boughtAcross(peer, rows));
      if (spare.size > 0)
        out.push({ peer, spare });
    }
    return out;
  },

  // Who hands in what, so that nothing is bought which another bot has lying about. `short` is [[id, qty]].
  planQmCollects(short, coinsShort, now = Date.now()) {
    const givers = this.qmGivers(now);
    for (const g of givers) {
      for (const [id] of this.readPeerBankCache(g.peer.peerId, now)?.readyQuestNeeds ?? [])
        g.spare.delete(id);
    }
    const byPeer = new Map();
    const take = (g, id, qty) => {
      const list = byPeer.get(g.peer.peerId) ?? { peerId: g.peer.peerId, name: g.peer.name, side: g.peer.side, tile: g.peer.tile, items: [] };
      if (list.items.length >= 18)
        return false;
      list.items.push([id, qty, id === COINS_ID ? "Coins" : itemName(id)]);
      byPeer.set(g.peer.peerId, list);
      return true;
    };
    for (const [id, qty] of short) {
      let left = qty;
      for (const g of [...givers].sort((a, b) => (b.spare.get(id) ?? 0) - (a.spare.get(id) ?? 0))) {
        const part = Math.min(left, g.spare.get(id) ?? 0);
        if (part > 0 && take(g, id, part))
          left -= part;
      }
    }
    let left = coinsShort;
    for (const g of [...givers].sort((a, b) => (b.spare.get(COINS_ID) ?? 0) - (a.spare.get(COINS_ID) ?? 0))) {
      const part = Math.min(left, g.spare.get(COINS_ID) ?? 0);
      if (part >= COLLECT_MIN_COINS && take(g, COINS_ID, part))
        left -= part;
    }
    return [...byPeer.values()];
  },

  // The bot has its things in hand: take our side of the trade.
  startQmCollect(pkt, sameWorld) {
    const qm = this.qmSession;
    if (!sameWorld || !qm || !Array.isArray(pkt.items) || pkt.items.length === 0)
      return false;
    // Fast-path promotion if TX_READY overtakes QM_ACCEPT (matches handleQmReady!).
    const fromPing = !qm.enRoutePeer && qm.pingPending?.collect && qm.pingPending.txId === pkt.txId && qm.pingPending.peerId === pkt.from;
    const ep = fromPing ? qm.pingPending : qm.enRoutePeer;
    if (!ep?.collect || ep.txId !== pkt.txId || ep.peerId !== pkt.from)
      return false;
    const asked = new Map(ep.items.map(([id, qty]) => [id, qty]));
    const bundle = pkt.items
      .filter((row) => Array.isArray(row) && asked.has(row[0]) && Number.isSafeInteger(row[1]) && row[1] > 0)
      .map(([id, qty, nm]) => {
        const clamped = Math.min(qty, asked.get(id));
        return { id, qty: clamped, actualQty: clamped, name: nm || itemName(id), itemIds: idsForItem(id), noted: false, preHeld: 0 };
      });
    if (bundle.length === 0)
      return false;
    if (fromPing) {
      qm.pingPending = null;
      this.clearQmDirective?.();
    } else {
      qm.enRoutePeer = null;
    }
    qm.standbyJob = null;
    this.activeJob = { type: "mesh_transfer", txId: ep.txId };
    this.mode = "mesh_transfer";
    this.meshTransfer = {
      txId: ep.txId, rev: ep.rev ?? pkt.rev ?? 0, isQmBundle: true, collect: true, oneByOne: false, oneByOneMore: 0, role: "receiver", phase: "prep_bank", peerId: ep.peerId, peerName: ep.peerName,
      itemId: bundle[0]?.id, itemName: `${bundle.length} item(s) handed in`, itemIds: bundle[0]?.itemIds ?? [], category: "tool",
      qty: bundle.reduce((s, b) => s + b.qty, 0), actualQty: bundle.reduce((s, b) => s + b.qty, 0), bundle, noted: false,
      bankName: ep.meet.name, bankTile: ep.meet.tile, peerReady: true, peerFreeSlots: 28, startedAt: Date.now(), arrivedAt: 0, lastRequestAt: 0, confirmed: false, preHeld: 0
    };
    return true;
  },

  // ---- Stocking up -----------------------------------------------------------------------------------
  // What the fleet will need for its next quests and the Quartermaster does not have yet: [{ id, totalQty, cat, estCost }]
  qmPlanAhead(now = Date.now()) {
    const totals = new Map();
    for (const peer of this.meshSameWorldPeers(now)) {
      if (!this.isPeerEligibleForQm(peer))
        continue;
      const getting = new Set(peer.getting ?? []);
      for (const [id, qty] of this.readPeerBankCache(peer.peerId, now)?.next ?? []) {
        if (typeof id === "number" && qty > 0 && !getting.has(id) && !this.isQmUntradeable(id))
          totals.set(id, (totals.get(id) ?? 0) + Math.min(qmMaxQty(id), qty));
      }
    }
    return [...totals]
      .map(([id, qty]) => ({ id, totalQty: qty, cat: "quest", estCost: Math.max(2, this.resolveQmShopSource(id)?.approxCost ?? this.referencePrice(id) ?? 100) }))
      .filter((t) => t.totalQty > this.qmTotalSpareWithAnyOf(t.id, false))
      .sort((a, b) => a.estCost - b.estCost);
  },

  // A shopping round for later, when nobody needs anything now. Never while the Quartermaster is on a quest of his own.
  shouldQmStockUp(budget, now = Date.now()) {
    if (now - (this.mesh.qmStockUpAt ?? this.mesh.startedAt ?? now) < STOCK_UP_EVERY_MS || budget < 1000 || this.activeJob?.type === "native_quest")
      return false;
    const side = meshRegionForTile(localTile());
    return this.qmPlanAhead(now).some((t) => {
      const shop = this.resolveQmShopSource(t.id);
      return (shop && meshRegionForTile(shop.tile) === side && t.estCost <= budget / 4) || this.qmCraftable(t.id, 1) > 0;
    });
  },

  // Stocks up on this side of the mountain only, for a quarter of the free coins at most.
  qmStockUpList(budget, now = Date.now()) {
    let left = Math.min(STOCK_UP_MAX_GP, budget / 4);
    const side = meshRegionForTile(localTile());
    const out = [];
    for (const t of this.qmPlanAhead(now)) {
      const shop = this.resolveQmShopSource(t.id);
      if (shop && meshRegionForTile(shop.tile) !== side)
        continue;
      const need = t.totalQty - this.qmTotalSpareWithAnyOf(t.id, false);
      const qty = shop ? Math.min(need, Math.floor(left / t.estCost)) : need;
      if (qty <= 0)
        continue;
      if (shop)
        left -= qty * t.estCost;
      out.push({ ...t, totalQty: qty + this.qmTotalSpareWithAnyOf(t.id, false) });
    }
    return out;
  },

  // ---- Craft before buying ------------------------------------------------------------------------------
  // How many of an item the Quartermaster can make now from what he has.
  qmCraftable(id, qty) {
    const recipe = SUPPLY_RECIPES[id];
    if (!recipe?.inputs?.length || ["kill", "essence"].includes(recipe.kind) || this.supplyBlocker(id) || this.coins < (recipe.coins ?? 0) * qty)
      return 0;
    if ((recipe.tools ?? []).some((tool) => (this.bankStock.get(tool) ?? 0) < 1))
      return 0;
    const rounds = Math.min(...recipe.inputs.map(([part, per]) => Math.floor(this.qmSpareBankCount(part, false) / per)));
    return Math.min(qty, Math.floor((rounds * (recipe.makes ?? 1)) / (recipe.waste ?? 1)));
  },

  // One tick of the making phase. Returns true while busy.
  async runQmCraft(qm, now = Date.now()) {
    const cur = qm.crafting;
    if (cur) {
      const over = this.activeJob?.type !== "supply";
      if (!over && now - cur.at < CRAFT_MAX_MS) {
        await this.runSupplyJob();
        if (this.qmSession === qm)
          this.mode = "mesh_quartermaster";
        return true;
      }
      const made = Math.max(0, (this.bankStock.get(cur.id) ?? 0) - cur.had);
      if (made > 0)
        qm.boughtCounts.set(cur.id, (qm.boughtCounts.get(cur.id) ?? 0) + made);
      this.log(`mesh qm: made ${made} x ${itemName(cur.id)}`);
      qm.crafting = null;
      this.activeJob = { type: "mesh_quartermaster" };
      this.needsReaudit = false;
      qm.packClearTries = 0;
      return true;
    }
    const next = qm.craftQueue.shift();
    if (!next)
      return false;
    if (Bank.isOpen())
      await this.closeBankAndSync();
    const had = this.bankStock.get(next.id) ?? 0;
    if (this.startSupplyJob(next) && this.activeJob?.type === "supply") {
      qm.crafting = { id: next.id, had, at: now };
      this.log(`mesh qm: making ${next.qty} x ${itemName(next.id)} instead of buying it`);
    } else {
      this.activeJob = { type: "mesh_quartermaster" };
    }
    this.mode = "mesh_quartermaster";
    return true;
  },

  // ---- Jobs for free bots ----------------------------------------------------------------------------------
  // Free: nothing to do for a quest, now or next. Only these are asked to gather for others.
  isFreeForQmJob() {
    if (this.forcedTask?.())
      return false;
    if (this.qmBusyReason() || this.resupply || this.hasFareRequest() || !this.hasAuditedBankOnce)
      return false;
    if (["native_quest", "supply", "mesh_transfer"].includes(this.activeJob?.type) || this.delegate?.canonicalName === "AIOQuester")
      return !!this.activeJob?.qmJob;
    // Ready quests don't count: they come before his orders anyway, and many are ready but cannot start (quests off, no partner).
    return !this.hasObtainableQuestNeed();
  },

  // Shares out what nobody can buy, spare or make, one job per free bot; the Quartermaster takes one himself if he
  // has nothing better to do.
  refreshQmJobs(now = Date.now()) {
    const m = this.mesh;
    if (now - (m.qmJobsAt ?? 0) < QM_JOB_REFRESH_MS || !this.hasAuditedBankOnce || this.stateUnread)
      return;
    m.qmJobsAt = now;
    const wanted = new Map();
    const demand = this.collectFleetGearDemand(now, false, true);
    this.noteQmOwed(demand.peers);
    for (const t of [...demand.totals, ...this.qmPlanAhead(now)])
      wanted.set(t.id, Math.max(wanted.get(t.id) ?? 0, t.totalQty));
    const givers = this.qmGivers(now);
    const budget = Math.max(0, (this.cachedBankOnly.get(COINS_ID) ?? 0) - this.settings.num("meshQuartermasterReserveGp", 25000));
    const away = this.reclaimQmJobs(now); // orders of bots that are not back yet
    const begun = (id) => [...Object.values(m.qmJobs), ...away].some((j) => j.id === id && !j.pickup);
    const open = new Map();
    const spawnOnly = new Map();
    const hunts = new Map();
    for (const [id, qty] of wanted) {
      const need = qty - this.qmTotalSpareWithAnyOf(id, false) - givers.reduce((s, g) => s + (g.spare.get(id) ?? 0), 0);
      const shop = this.resolveQmShopSource(id, null, false); // an empty shelf is no reason to send a bot out
      if (need > 0 && (need >= HERB_ORDER_MIN || begun(id)) && !shop && groundSecondaryName(id)) {
        open.set(id, need); // Herblore ingredients in numbers: a bot collects them
        continue;
      }
      if (need > 0 && DROP_HUNTS[id])
        hunts.set(id, need);
      if (need > 0 && (GATHER_SOURCES[id] || SUPPLY_RECIPES[id]) && !(shop && shop.approxCost * need <= budget) && this.qmCraftable(id, need) < need)
        open.set(id, need);
      else if (need > 0 && FREE_GROUND_SPAWNS[id] && !shop)
        spawnOnly.set(id, need); // planks and the like: only lying around, so the Quartermaster picks them up himself
    }
    const jobs = {};
    for (const job of away.filter((j) => !j.hunt)) {
      open.delete(job.id);
      spawnOnly.delete(job.id);
    }
    const old = m.qmJobs;
    const workers = this.meshSameWorldPeers(now).filter((p) => this.isPeerEligibleForQm(p) && p.jobFree);
    if (this.isFreeForQmSelfJob())
      workers.push({ peerId: m.peerId, jobNo: [...(m.qmJobNo ?? new Map())].filter(([, until]) => until > now).map(([id]) => id) });
    const give = (p, id) => {
      jobs[p.peerId] = { id, qty: open.get(id), since: old[p.peerId]?.id === id ? old[p.peerId].since : now };
      open.delete(id);
    };
    const fleet = this.meshSameWorldPeers(now).filter((p) => this.isPeerEligibleForQm(p));
    const amulets = away.some((j) => j.make) ? 0 : (wanted.get(AMULET_OF_POWER) ?? 0) - this.qmTotalSpareWithAnyOf(AMULET_OF_POWER, false) - givers.reduce((s, g) => s + (g.spare.get(AMULET_OF_POWER) ?? 0), 0);
    // The bot at the amulets keeps its order: nobody else has the material. A new one is chosen from those left over.
    this.assignAmulets(jobs, amulets, fleet.filter((p) => old[p.peerId]?.make), givers, now);
    // Before the gathering: only a few bots are let into those shops
    for (const id of this.assignPurchases?.(jobs, demand, fleet, away, now) ?? []) {
      hunts.delete(id);
      open.delete(id);
      spawnOnly.delete(id);
    }
    for (const p of [...workers, ...fleet.filter((f) => !workers.includes(f) && (f.working ? f.working.id === old[f.peerId]?.id : QM_JOB_PAUSE.test(f.qmBusy ?? "")))]) { // whoever is at it stays at it
      if (jobs[p.peerId])
        continue;
      const id = old[p.peerId]?.id;
      if (open.has(id) && !p.jobNo?.includes(id) && now - old[p.peerId].since < QM_JOB_MAX_MS)
        give(p, id);
    }
    for (const p of workers) {
      if (jobs[p.peerId])
        continue;
      const id = [...open.keys()].find((o) => !p.jobNo?.includes(o));
      if (id !== undefined)
        give(p, id);
    }
    // Ground spawns go to the Quartermaster alone.
    if (!jobs[m.peerId]) {
      const id = [...spawnOnly.keys()].find((o) => !((m.qmJobNo?.get(o) ?? 0) > now));
      if (id !== undefined)
        jobs[m.peerId] = { id, qty: spawnOnly.get(id), since: old[m.peerId]?.id === id ? old[m.peerId].since : now, pickup: true };
    }
    if (!Object.values(jobs).some((j) => j.make))
      this.assignAmulets(jobs, amulets, fleet, givers, now);
    this.assignQmHunts(jobs, hunts, fleet, now);
    this.assignFundJobs(jobs, workers, old, now);
    m.qmJobs = jobs;
    this.bookQmJobs(jobs, away);
  },

  // Treasury deficit with hysteresis: starts below `qmTreasuryTargetGp`, stops once `target + FUND_HYSTERESIS_GP` is banked.
  // Excludes coins already queued for collection so targets don't inflate mid-handoff.
  qmTreasuryDeficit() {
    const target = Math.max(0, this.settings?.num?.("qmTreasuryTargetGp", 0) ?? 0);
    if (target <= 0) {
      this.mesh.qmFunding = false;
      return 0;
    }
    const have = this.cachedBankOnly.get(COINS_ID) ?? 0;
    const queued = (this.qmSession?.collectQueue ?? []).reduce((sum, c) => sum + (c.items ?? []).filter(([id]) => id === COINS_ID).reduce((s, [, q]) => s + q, 0), 0);
    const effective = have + queued;
    if (have < target)
      this.mesh.qmFunding = true;
    else if (have >= target + FUND_HYSTERESIS_GP)
      this.mesh.qmFunding = false;
    return this.mesh.qmFunding ? Math.max(0, target - effective) : 0;
  },

  // Assign capped Ardougne-first thieving jobs when the QM treasury is below `qmTreasuryTargetGp`.
  assignFundJobs(jobs, workers, old, now) {
    const deficit = this.qmTreasuryDeficit();
    if (deficit <= 0)
      return;
    const activeFund = Object.values(jobs).filter((j) => j.fund).length;
    const slots = Math.max(0, FUND_MAX_BOTS - activeFund);
    if (slots <= 0)
      return;
    const peerWorkers = workers.filter((p) => p.peerId !== this.mesh.peerId && !jobs[p.peerId] && !p.jobNo?.includes(COINS_ID));
    const thievOf = (p) => Number(p.skills?.thieving ?? p.thieving ?? 1);
    peerWorkers.sort((a, b) => {
      const sticky = (old[b.peerId]?.fund ? 1 : 0) - (old[a.peerId]?.fund ? 1 : 0);
      if (sticky) return sticky;
      const west = (b.side === "west" ? 1 : 0) - (a.side === "west" ? 1 : 0);
      if (west) return west;
      return thievOf(b) - thievOf(a);
    });
    const pick = peerWorkers.slice(0, slots);
    if (!pick.length)
      return;
    const share = Math.max(FUND_PER_BOT_MIN_GP, Math.ceil(deficit / pick.length));
    for (const p of pick) {
      jobs[p.peerId] = {
        id: COINS_ID,
        qty: share,
        since: old[p.peerId]?.fund ? old[p.peerId].since : now,
        fund: true,
        ardougne: p.side === "west"
      };
    }
  },

  // ---- Orders outlive a restart --------------------------------------------------------------------------
  // `qmJobBook`: [{ name, id, qty, since, ... }], saved. Who has which order goes by the character's name, since a restarted bot
  // has a new mesh id. A bot that is at an order nobody has on record keeps it. Sets mesh.qmJobs for the ids of now and returns
  // the orders of bots that are away: for ten minutes nobody else gets them.
  reclaimQmJobs(now = Date.now()) {
    const m = this.mesh;
    const fleet = this.meshSameWorldPeers(now).map((p) => [p.peerId, p.normName || normalizeName(p.name), p]);
    fleet.push([m.peerId, normalizeName(this.getMyName()), null]);
    const book = new Map((this.qmJobBook ?? []).map(({ name, ...job }) => [name, job]));
    const held = {};
    const here = new Set();
    for (const [peerId, name] of fleet) {
      here.add(name);
      const job = m.qmJobs?.[peerId] ?? book.get(name);
      if (job) {
        held[peerId] = { ...job };
        delete held[peerId].goneAt;
      }
    }
    const away = [];
    for (const [name, job] of book) {
      if (here.has(name) || !name)
        continue;
      job.goneAt ??= now;
      if (now - job.goneAt < QM_JOB_AWAY_MS)
        away.push({ name, ...job });
      else
        this.log(`mesh qm: ${name} has been away for ten minutes - its order (${itemName(job.id)}) goes to another bot`);
    }
    const taken = (id) => Object.values(held).some((j) => j.id === id) || away.some((j) => j.id === id);
    for (const [peerId, , p] of fleet) {
      const w = p?.working;
      if (!held[peerId] && w && typeof w.id === "number" && (w.hunt || !taken(w.id)))
        held[peerId] = { ...w };
    }
    m.qmJobs = held;
    return away;
  },

  bookQmJobs(jobs, away) {
    const nameOf = (peerId) => (peerId === this.mesh.peerId ? normalizeName(this.getMyName()) : this.mesh.peers.get(peerId)?.normName || normalizeName(this.mesh.peers.get(peerId)?.name ?? ""));
    const book = [...Object.entries(jobs).map(([peerId, job]) => ({ name: nameOf(peerId), ...job })).filter((j) => j.name), ...away];
    const sig = JSON.stringify(book);
    if (sig === JSON.stringify(this.qmJobBook ?? []))
      return;
    this.qmJobBook = book;
    this.saveState(true);
  },

  // Published while at an order: he reads from it who is at what when his own list is gone.
  currentQmWork() {
    const o = this.mesh.myOrder;
    return o && this.activeJob?.qmJob ? o : null;
  },

  // The order was given to another bot, or nobody needs it any more: stop, and hand in what there is.
  dropStaleQmJob(now = Date.now()) {
    const m = this.mesh;
    const work = this.activeJob?.hunt ? null : this.currentQmWork(); // a fight for a drop looks after that itself
    const jobs = work && !this.isActiveQuartermasterLeader() ? this.onlineQuartermaster()?.qmJobs : null;
    if (!jobs || jobs[m.peerId]?.id === work.id || invFull()) {
      m.orderGoneAt = 0;
      return false;
    }
    m.orderGoneAt ||= now;
    if (now - m.orderGoneAt < QM_ORDER_GONE_MS || Bank.isOpen() || Shop.isOpen() || Game.inCombat())
      return false;
    m.orderGoneAt = 0;
    this.log(`job from the Quartermaster: ${itemName(work.id)} is not mine any more - stopping`);
    m.myOrder = null;
    this.activeJob = null;
    this.forceBankAudit = true;
    this.needsReaudit = true;
    return true;
  },

  // A need nothing can supply (prayer potions) must not keep a bot from helping for ever.
  hasObtainableQuestNeed() {
    if (this.mustAskQm?.(null))
      return false; // it cannot get anything itself, so it is free to work for him
    return [...(this.readyQuestNeeds?.keys() ?? [])].some((id) => this.hasDirectSource(id) || !this.supplyBlocker(id));
  },

  isFreeForQmSelfJob() {
    return !this.qmSession && !this.isMidQuestStep() && this.activeJob?.type !== "native_quest" && this.readyForAIOQuester.length === 0 && !this.hasObtainableQuestNeed();
  },

  myQmJob() {
    if (this.forcedTask?.())
      return null;
    const m = this.mesh;
    const job = this.isActiveQuartermasterLeader() ? m.qmJobs?.[m.peerId] : this.onlineQuartermaster()?.qmJobs?.[m.peerId];
    return job && typeof job.id === "number" && job.qty > 0 && (m.qmJobNo?.get(job.id) ?? 0) < Date.now() ? job : null;
  },

  // What an order has brought so far, ingredients included: any change is progress.
  orderStock(id, depth = 0) {
    const parts = depth > 5 ? [] : (SUPPLY_RECIPES[id]?.inputs ?? []).map(([part]) => this.orderStock(part, depth + 1));
    return [this.bankStock.get(id) ?? 0, ...parts].join();
  },

  // Gathers or makes `qty` of an item for him, ingredients first; what only a shop has is asked for.
  // Returns "started", "waiting" or why not.
  startOrderStep(id, qty, order, depth = 0) {
    const source = this.resolveGatherSource(id);
    if (source && this.canGatherNow(source)) {
      this.mode = "gather";
      this.jobTripsDone = 0;
      this.activeJob = { id, qty, source, isQuest: true, qmJob: true };
      this.meshClaimSpot(source.spotKey ?? this.gatherSpotKey(id, source.tile ?? source.flaxTile));
      return "started";
    }
    if (order.pickup && this.isActiveQuartermasterLeader() && this.resolveGroundSpawn(id)) {
      const spawn = this.resolveGroundSpawn(id);
      this.mode = "pickup";
      this.activeJob = { type: "pickup", id, qty: Math.min(qty, 20), spawn, fails: 0, qmJob: true };
      this.meshClaimSpot(this.pickupSpotKey(id, spawn));
      return "started";
    }
    if (depth === 0 && groundSecondaryName(id))
      return this.startHerbOrder(id, qty) || "started";
    const recipe = SUPPLY_RECIPES[id];
    const why = recipe ? this.supplyBlocker(id) : source ? "level too low" : "no way to make it";
    if (why || depth > 5)
      return why || "too many steps";
    if (this.coins < (recipe.coins ?? 0) * 5)
      return "too few coins";
    const rounds = Math.ceil(qty / (recipe.makes ?? 1) * (recipe.waste ?? 1));
    const parts = [
      ...(recipe.inputs ?? []).filter(([part, per]) => this.spareStock(part) < per).map(([part, per]) => [part, per * rounds]),
      ...(recipe.tools ?? []).filter((tool) => !(this.bankStock.get(tool) > 0)).map((tool) => [tool, 1])
    ];
    let waiting = false;
    for (const [part, need] of parts) {
      if (GATHER_SOURCES[part] || SUPPLY_RECIPES[part]) {
        const state = this.startOrderStep(part, need, {}, depth + 1);
        if (state === "started")
          return state;
        if (state === "waiting") {
          waiting = true;
          continue;
        }
      }
      if (!this.mustAskQm?.(null) || !this.isPurchasable(part))
        return `no ${itemName(part)}`;
      if (!this.isAskPending(part))
        this.askQm(part, need, `to make ${itemName(id)} for him`);
      waiting = true;
    }
    if (waiting)
      return "waiting";
    if (!this.startSupplyJob({ id, qty }))
      return "could not start";
    this.activeJob.qmJob = true;
    return "started";
  },

  isPurchasable(id) {
    return !!SHOP_OPTIONS[id]?.some((s) => !s.onlyNearby) || (FREE_GROUND_SPAWNS[id]?.length ?? 0) > 0;
  },

  // Things that only lie around are his to fetch, and the bots wait for them: before his own quests, three trips at a time.
  tryStartQmPickup() {
    if (!this.isMeshEnabled() || !this.isActiveQuartermasterLeader() || !this.myQmJob()?.pickup || this.isMidQuestStep())
      return false;
    if ((this.mesh.qmPickupRun ?? 0) >= 3) {
      this.mesh.qmPickupRun = 0;
      return false;
    }
    this.mesh.qmPickupRun = (this.mesh.qmPickupRun ?? 0) + 1;
    return this.tryStartQmJob();
  },

  // Called after our own quests have had their turn and before training goes on.
  tryStartQmJob() {
    if (!this.isMeshEnabled())
      return false;
    const order = this.myQmJob();
    if (!order || !(order.hunt || order.make ? this.isFreeForHunt() : this.isActiveQuartermasterLeader() ? order.pickup || this.isFreeForQmSelfJob() : this.isFreeForQmJob()))
      return false;
    const { id } = order;
    const refuse = (why) => {
      (this.mesh.qmJobNo ??= new Map()).set(id, Date.now() + QM_JOB_REFUSED_MS);
      this.log(`job from the Quartermaster: can't get ${itemName(id)} (${why})`);
      return false;
    };
    if (order.buy) {
      this.mesh.myOrder = order;
      const state = this.startBuyOrder(order);
      if (state === "started")
        this.log(`job from the Quartermaster: buying ${n(this.activeJob.qty)} x ${itemName(id)} from ${this.activeJob.shop.npc}, he is not let in there`);
      return state === "started" || (!["waiting", "done"].includes(state) && refuse(state));
    }
    if (order.fund) {
      const inBank = this.cachedBankOnly.get(COINS_ID) ?? 0;
      const mine = this.mesh.qmJobItems ??= new Map();
      if (!mine.has(COINS_ID))
        mine.set(COINS_ID, { own: Math.max(0, inBank - this.meshSurplusOf(COINS_ID)) });
      const own = mine.get(COINS_ID).own;
      const earned = Math.max(0, inBank - own);
      const remaining = Math.max(0, (order.qty ?? FUND_PER_BOT_MIN_GP) - earned);
      if (remaining <= 0)
        return false; // ready to hand in to QM
      const since = this.mesh.myOrder?.fund ? this.mesh.myOrder.since : order.since ?? Date.now();
      this.mesh.myOrder = { ...order, since };
      this.startEarnGoldJob(own + Math.max(FUND_PER_BOT_MIN_GP, order.qty ?? 0), "QM treasury fund", {
        forcePickpocket: true,
        preferArdougne: !!order.ardougne,
        fundJob: true
      });
      return !!this.activeJob;
    }
    if (!(this.mustAskQm?.(null) && (this.readyQuestNeeds?.has(id) || this.supplyAsks?.has(id))) && this.meshOwnNeed(id, lcName(this.idNames.get(id) ?? itemName(id))) === Infinity)
      return refuse("I use it up myself");
    const qty = order.qty - this.meshSurplusOf(id);
    if (qty <= 0)
      return false; // lies ready to be handed in
    const since = this.mesh.myOrder?.id === id ? this.mesh.myOrder.since : order.since ?? Date.now();
    this.mesh.myOrder = { ...order, since };
    if (order.make)
      return this.startAmuletStep(order); // or it waits for the material
    const last = order.hunt ? null : this.mesh.lastQmJob; // a drop may take many trips
    const had = this.orderStock(id);
    if (last?.id === id && last.had === had && ++last.tries > 2) {
      this.mesh.lastQmJob = null;
      return refuse("three tries brought nothing");
    }
    if (!order.hunt && (last?.id !== id || last.had !== had))
      this.mesh.lastQmJob = { id, had, tries: 1 };
    const mine = this.mesh.qmJobItems ??= new Map();
    if (!mine.has(id))
      mine.set(id, { own: (this.cachedBankOnly.get(id) ?? 0) - this.meshSurplusOf(id) });
    if (order.hunt)
      return this.startHunt(order) || refuse("not fit for that fight");
    const state = this.startOrderStep(id, qty, order);
    if (state === "waiting") {
      this.mesh.lastQmJob = null;
      return false; // an ingredient is on its way
    }
    if (state !== "started")
      return refuse(state);
    this.log(`job from the Quartermaster: ${n(qty)} x ${itemName(id)} for the other bots`);
    return true;
  }
};
