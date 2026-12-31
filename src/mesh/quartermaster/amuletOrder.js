// src/mesh/quartermaster/amuletOrder.js: Amulets of power on order. No shop has them, and diamonds only drop: the Quartermaster gathers
// what the bots have and passes it on to one that can craft, string and enchant.
import { Skills } from "@rs2b0t/api";
import { itemName, n } from "../../data/items.js";
import { ENCHANT_SPELLS, RECIPES } from "../../data/recipes.js";

export var AMULET_OF_POWER = 1731;
var UNCUT = 1617, DIAMOND = 1601, GOLD_BAR = 2357, WOOL = 1759, COSMIC = 564, EARTH = 557, EARTH_STAFF = 1385, UNSTRUNG = 1681, STRUNG = 1700;
export var DIAMOND_IDS = [UNCUT, DIAMOND];
export var AMULET_PARTS = new Set([UNCUT, DIAMOND, GOLD_BAR, WOOL, COSMIC, EARTH]);
var EARTH_PER_AMULET = 10;
var ORDER_MAX = 10;
var ORDER_MAX_MS = 14400000;
var CRAFT_LEVEL = 70;
var MAGIC_LEVEL = 57;

export const amuletOrderMethods = {
  // ---- Quartermaster ----------------------------------------------------------------------------------
  // One bot at a time gets the order, for as many as there are diamonds.
  assignAmulets(jobs, need, peers, givers, now = Date.now()) {
    if (!(need > 0))
      return;
    const old = this.mesh.qmJobs ?? {};
    const able = (p) => (p.levels?.crafting ?? 0) >= CRAFT_LEVEL && (p.levels?.magic ?? 0) >= MAGIC_LEVEL && !p.jobNo?.includes(AMULET_OF_POWER);
    const has = (p) => {
      const bank = new Map(this.readPeerBankCache(p.peerId, now)?.bank ?? []);
      return [UNCUT, DIAMOND, UNSTRUNG, STRUNG].reduce((sum, id) => sum + (bank.get(id) ?? 0), 0);
    };
    const pick = peers.find((p) => old[p.peerId]?.make && !jobs[p.peerId] && able(p) && now - old[p.peerId].since < ORDER_MAX_MS)
      ?? peers.filter((p) => able(p) && p.huntFree && !jobs[p.peerId]).sort((a, b) => has(b) - has(a))[0];
    if (!pick)
      return;
    const loose = DIAMOND_IDS.reduce((sum, id) => sum + this.qmSpareBankCount(id, false) + givers.reduce((s, g) => s + (g.peer?.peerId === pick.peerId ? 0 : g.spare.get(id) ?? 0), 0), 0); // its own count is in has()
    const was = old[pick.peerId]?.make ? old[pick.peerId] : null;
    const qty = Math.min(need, ORDER_MAX, has(pick) + loose);
    if (qty > 0)
      jobs[pick.peerId] = { id: AMULET_OF_POWER, qty, since: was?.since ?? now, make: true };
  },

  // What the crafter still lacks for its order. Diamonds only as far as there are any.
  amuletParts(peerId, bank) {
    const order = this.mesh.qmJobs?.[peerId];
    if (!order?.make)
      return [];
    const have = (id) => bank.get(id) ?? 0;
    const strung = Math.min(order.qty, have(STRUNG));
    const toString = Math.min(order.qty - strung, have(UNSTRUNG));
    const toCraft = order.qty - strung - toString;
    const rows = [];
    let gems = toCraft - have(DIAMOND) - have(UNCUT);
    for (const id of DIAMOND_IDS) {
      const part = Math.min(gems, this.fleetHas(id, peerId));
      if (part > 0)
        rows.push([id, part]);
      gems -= Math.max(0, part);
    }
    const lack = (id, qty) => qty > have(id) && rows.push([id, qty - have(id)]);
    lack(GOLD_BAR, toCraft);
    lack(WOOL, toCraft + toString);
    lack(COSMIC, order.qty);
    if (have(EARTH_STAFF) < 1)
      lack(EARTH, order.qty * EARTH_PER_AMULET);
    return rows;
  },

  fleetHas(id, exceptPeerId, now = Date.now()) {
    return this.qmSpareBankCount(id, false) + this.qmGivers(now).reduce((sum, g) => sum + (g.peer.peerId === exceptPeerId ? 0 : g.spare.get(id) ?? 0), 0);
  },

  // ---- The crafter --------------------------------------------------------------------------------------
  amuletOrder() {
    const order = this.isMeshEnabled?.() ? this.myQmJob() : null;
    return order?.make && order.id === AMULET_OF_POWER ? order : null;
  },

  // Ahead of the bot's own jewellery while it has the order: { craftNeed, enchantNeed } or null.
  amuletOrderNeeds(stock) {
    const order = this.amuletOrder();
    if (!order)
      return null;
    const enchantNeed = Math.min(order.qty, stock.get(STRUNG) ?? 0);
    return { craftNeed: Math.max(0, order.qty - (stock.get(STRUNG) ?? 0) - (stock.get(UNSTRUNG) ?? 0)), enchantNeed };
  },

  // The next step there is material for: enchant, string, craft, cut. False when it has to wait for a delivery.
  startAmuletStep(order) {
    const stock = this.usableStockMap();
    // Three starts with nothing changed: something is wrong with this bot, so another one gets the order.
    const sig = [UNCUT, DIAMOND, GOLD_BAR, UNSTRUNG, STRUNG, AMULET_OF_POWER].map((id) => this.bankStock.get(id) ?? 0).join();
    const last = this.mesh.lastAmuletStep;
    this.mesh.lastAmuletStep = { sig, tries: last?.sig === sig ? last.tries : 0 };
    const have = (id) => stock.get(id) ?? 0;
    const spell = ENCHANT_SPELLS.find((s) => s.targets.includes(STRUNG));
    const recipe = (name, skill) => {
      const rc = RECIPES.find((r) => r.name === name);
      const plan = rc && this.trainSteps(rc);
      if (!plan || plan.tools.some((t) => !this.hasToolOrFreeSpawn(t)))
        return false;
      this.focus = { skill, mode: "bank" };
      this.mode = "train";
      this.activeJob = { type: "train", skill, skillGoal: null, recipe: rc, steps: plan.steps, per: plan.per, tools: plan.tools, sets: Math.min(order.qty, this.recipeSetsPerTrip(plan)), trips: 0, stepIdx: 0, stuck: 0 };
      return true;
    };
    let step = "";
    if (have(STRUNG) > 0 && have(COSMIC) > 0 && this.canCastEnchantSpell(spell, stock, Skills.level("magic")) && this.launchFocusMode("enchant", null) === true)
      step = "enchanting";
    else if (have(UNSTRUNG) > 0 && have(WOOL) > 0 && recipe("String diamond amulet", "crafting"))
      step = "stringing";
    else if (have(DIAMOND) > 0 && have(GOLD_BAR) > 0 && this.pickJewelryJob()?.jewel.key === "diamond_amulet" && this.launchFocusMode("jewelry", null) === true)
      step = "crafting";
    else if (have(UNCUT) > 0 && recipe("Cut diamond", "crafting"))
      step = "cutting";
    if (!step)
      return false;
    if (++this.mesh.lastAmuletStep.tries > 3) {
      (this.mesh.qmJobNo ??= new Map()).set(AMULET_OF_POWER, Date.now() + 1800000);
      this.log(`job from the Quartermaster: ${step} the amulets brought nothing three times - leaving it`);
      this.activeJob = null;
      this.focus = null;
      this.mode = "waiting";
      return false;
    }
    this.activeJob.qmJob = true;
    this.log(`job from the Quartermaster: ${n(order.qty)} x ${itemName(order.id)} for the others - ${step}`);
    return true;
  }
};
