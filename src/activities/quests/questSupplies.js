// src/activities/quests/questSupplies.js: Makes or hunts quest items that cannot simply be bought, picked up or gathered
import { ChatDialog, Execution, Game, GroundItems, Inventory, Locs, Npcs, Reachability, Skills } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isSameSideOfMountain, isWithinTile, localTile, planarDist, rethrowStop, safeDepositAllExcept, safeWithdrawById, walkNear } from "../../core/abiHelpers.js";
import { isStackableItemId, itemName, n } from "../../data/items.js";
import { COOKED_MEAT_ID, SUPPLY_RECIPES } from "../../data/supplies.js";
import { ESSENCE_TELEPORTERS, GATHER_SKILL } from "../../data/world.js";
import { questRank } from "../../data/questOrder.js";
import { QUEST_START, meleeCombatLevel, normQuest, normalizeQuestStatus } from "../../data/quests.js";
import { questFightAndLoot, sustainQuestHp, talkThrough } from "../../quests/helpers.js";

const SUPPLY_HOLD_MS = 30 * 60000;
const EASIER_QUEST_WAIT_MS = 60 * 60000;
const HUNTERS_PER_SPOT = 3;
const HUNT_FOOD_MIN = 4;
const MAX_ROUNDS_PER_TRIP = 12;

export const questSupplyMethods = {
  // True when a shop, a ground spawn or a gathering spot can give us this item now.
  hasDirectSource(id) {
    if (this.resolveGroundSpawn(id) || this.resolveShopSource(id))
      return true;
    const gather = this.resolveGatherSource(id);
    return !!gather && gather.kind !== "flax_spin" && this.canGatherNow(gather);
  },

  canGatherNow(source) {
    return Skills.level(GATHER_SKILL[source.kind]) >= source.level && Skills.level("cooking") >= (source.cookLevel ?? 1);
  },

  // Why a recipe cannot be used at the moment, or "".
  supplyBlocker(id) {
    const recipe = SUPPLY_RECIPES[id];
    if (!recipe)
      return "no known source";
    if (Date.now() < (this.supplyHolds.get(id) ?? 0))
      return "failed recently";
    if (recipe.skill && Skills.level(recipe.skill[0]) < recipe.skill[1])
      return `needs ${recipe.skill[0]} ${recipe.skill[1]}`;
    if (recipe.reqQuest && !this.isQuestConfirmedComplete(recipe.reqQuest))
      return `needs ${recipe.reqQuest}`;
    if (recipe.minCombat && meleeCombatLevel((s) => Skills.level(s)) < recipe.minCombat)
      return `needs combat ${recipe.minCombat}`;
    if (recipe.kind === "essence")
      return this.pickEssenceTeleporter() ? "" : "needs Rune Mysteries";
    if (recipe.kind === "talk")
      return this.canTravelTo(recipe.tile) ? "" : "across the mountain";
    return !recipe.spots || this.pickSupplySpot(recipe) ? "" : "no reachable place";
  },

  pickSupplySpot(recipe) {
    const here = localTile();
    return recipe.spots.filter((t) => this.canTravelTo(t) && Date.now() >= (this.supplyHolds.get(`${t.x},${t.z}`) ?? 0)).sort((a, b) => planarDist(here, a) - planarDist(here, b))[0] ?? null;
  },

  pickEssenceTeleporter() {
    return ESSENCE_TELEPORTERS.find((t) => this.canTravelTo(t.tile) && this.isQuestConfirmedComplete("rune mysteries")) ?? null;
  },

  // Quests that get first pick of the stock.
  suppliedQuestIds() {
    return [...this.collectedQuests, this.prepQuestId].filter(Boolean);
  },

  // Stock that the quests we collected for do not themselves hand in.
  spareStock(id) {
    const ids = this.suppliedQuestIds();
    const claimed = this.questStatuses.filter((qs) => ids.includes(qs.quest.aioId)).reduce((sum, qs) => sum + (qs.reserved?.get(id) ?? 0), 0);
    return Math.max(0, (this.bankStock.get(id) ?? 0) - claimed);
  },

  // How many different things still have to be fetched for these items, or null when one of them is out of reach.
  supplyEffort(items, depth = 0) {
    let steps = 0;
    for (const { id, qty } of items) {
      const recipe = SUPPLY_RECIPES[id];
      if (this.hasDirectSource(id)) {
        steps++;
        continue;
      }
      if (depth > 6 || this.supplyBlocker(id))
        return null;
      // Less than one round of an ingredient counts as missing: a quest must not stay chosen for one coal we cannot add to.
      const parts = [
        ...(recipe.inputs ?? []).filter(([part, per]) => this.spareStock(part) < per).map(([part]) => part),
        ...(recipe.tools ?? []).filter((tool) => (this.bankStock.get(tool) ?? 0) < 1)
      ].map((part) => ({ id: part, qty }));
      const below = this.supplyEffort(parts, depth + 1);
      if (below === null)
        return null;
      steps += below + 1;
    }
    return steps;
  },

  // ---- Which quest next --------------------------------------------------------------------------
  isQuestStartOnOurSide(quest) {
    const start = QUEST_START[normQuest(quest.name)]?.tile;
    const here = localTile();
    return !start || !here || isSameSideOfMountain(here, start);
  },

  // Lower goes first: started quests, then the order of data/questOrder.js. Quests across the mountain give way to
  // the next few on our side only, so neither side is left waiting. Quests that failed go last.
  questTurn(qs) {
    const started = normalizeQuestStatus(qs.rawStatus) === "in_progress";
    const fails = Math.min(3, this.nativeQuestFails.get(qs.quest.aioId) ?? 0);
    return questRank(qs.quest) + fails * 100 - (started && fails === 0 ? 1000 : 0) + (this.isQuestStartOnOurSide(qs.quest) ? 0 : 8);
  },

  // A long or hard quest that happens to be ready waits while we collect for a much easier one, for an hour at most.
  waitsForEasierQuest(qs) {
    const easier = this.questStatuses.find((other) => other.quest.aioId === this.prepQuestId);
    if (!easier || this.questTurn(easier) + 10 > this.questTurn(qs))
      return false;
    // The hour starts when something first waits, not while easier ready quests are still being done.
    if (this.easierQuestWait.id !== this.prepQuestId) {
      this.easierQuestWait = { id: this.prepQuestId, since: Date.now() };
      this.log(`${qs.quest.name} is ready but waits: ${easier.quest.name} is easier and comes first`);
    }
    return Date.now() - this.easierQuestWait.since < EASIER_QUEST_WAIT_MS;
  },

  // The next quests in order, with what each still lacks as of the last audit:
  // { aioId, name, state, reachable, onlyLevels, skills: [{ skill, have, need }], combat: { have, need } | null,
  //   items: [{ id, qty }], coins, qp: { have, need } | null, quests: [names] }.
  // `onlyLevels` marks a quest that training alone would make ready. Unreachable quests come last.
  nextQuests(count = 5) {
    if (this.nextQuestsFor !== this.questStatuses || Date.now() - this.nextQuestsAt > 10000) {
      this.nextQuestsFor = this.questStatuses;
      this.nextQuestsAt = Date.now();
      this.nextQuestsList = this.questStatuses
        .filter((qs) => qs.lacks)
        .map((qs) => {
          const { skills, combat, qp, quests, coins } = qs.lacks;
          const levels = skills.length > 0 || !!combat;
          return {
            aioId: qs.quest.aioId, name: qs.quest.name, state: qs.state, turn: this.questTurn(qs), reachable: this.canGoToQuest(qs),
            onlyLevels: levels && !qp && !quests.length && !coins && !qs.missingItems.length,
            skills, combat, items: qs.missingItems, coins, qp, quests
          };
        })
        .sort((a, b) => b.reachable - a.reachable || a.turn - b.turn);
    }
    return this.nextQuestsList.slice(0, count);
  },

  // Shops for one quest at a time, the next one in the quest order, instead of a bit of everything. A quest with only
  // one thing left to fetch may go a few places ahead. It stays with that quest until it is ready.
  // Quests with something out of reach wait.
  focusQuestNeeds() {
    const stateOf = (id) => this.questStatuses.find((qs) => qs.quest.aioId === id)?.state;
    if (this.prepQuestId && stateOf(this.prepQuestId) === "READY_FOR_AIOQUESTER") {
      this.collectedQuests.push(this.prepQuestId);
      this.prepQuestId = null;
    }
    this.collectedQuests = this.collectedQuests.filter((id) => stateOf(id) === "READY_FOR_AIOQUESTER");
    const wanting = this.questStatuses.filter((qs) => qs.state === "NEEDS_ITEMS" && this.canGoToQuest(qs));
    const open = wanting
      .map((qs) => ({ qs, effort: this.supplyEffort(qs.missingItems) }))
      .filter((c) => c.effort !== null)
      .map((c) => ({ ...c, turn: this.questTurn(c.qs) - (c.effort === 1 ? 6 : 0) }))
      .sort((a, b) => a.turn - b.turn);
    const next = open.find((c) => c.qs.quest.aioId === this.prepQuestId) ?? open[0];
    if (!next) {
      // Nothing can be completed now: pick up what there is for the quests we can get to.
      this.prepQuestId = null;
      this.readyQuestNeeds = new Map;
      for (const { id, qty } of wanting.flatMap((qs) => qs.missingItems))
        this.readyQuestNeeds.set(id, (this.readyQuestNeeds.get(id) ?? 0) + qty);
      this.questWantedIds = new Set(this.readyQuestNeeds.keys());
      return;
    }
    if (next.qs.quest.aioId !== this.prepQuestId)
      this.log(`quest prep: collecting everything for ${next.qs.quest.name} first`);
    this.prepQuestId = next.qs.quest.aioId;
    this.readyQuestNeeds = new Map(next.qs.missingItems.map((item) => [item.id, item.qty]));
    this.questWantedIds = new Set(this.readyQuestNeeds.keys());
  },

  // Adds the ingredients of missing quest items to the shopping list, so the usual jobs fetch them.
  expandSupplyNeeds() {
    this.supplyBlocked = new Map;
    if (this.mustAskQm?.(null))
      return; // he, or the bot he gives the job, sees to the ingredients
    const used = new Map; // spare stock already promised to another ingredient list in this round
    const add = (part, missing, depth) => {
      const total = (this.readyQuestNeeds.get(part) ?? 0) + missing;
      this.readyQuestNeeds.set(part, total);
      this.wantedMap.set(part, Math.max(this.wantedMap.get(part) ?? 0, total));
      this.questWantedIds.add(part);
      expand(part, missing, depth + 1);
    };
    const expand = (id, qty, depth) => {
      if (depth > 6 || qty <= 0 || this.hasDirectSource(id))
        return;
      const why = this.supplyBlocker(id);
      if (why) {
        this.supplyBlocked.set(id, why);
        return;
      }
      const recipe = SUPPLY_RECIPES[id];
      const rounds = Math.ceil(qty / (recipe.makes ?? 1) * (recipe.waste ?? 1));
      const parts = (recipe.inputs ?? []).map(([part, per]) => [part, per * rounds]);
      if (recipe.food && this.foodCount() < HUNT_FOOD_MIN && !this.readyQuestNeeds.has(COOKED_MEAT_ID))
        parts.push([COOKED_MEAT_ID, 8]);
      for (const [part, want] of parts) {
        const covered = Math.min(want, Math.max(0, this.spareStock(part) - (used.get(part) ?? 0)));
        used.set(part, (used.get(part) ?? 0) + covered);
        if (want > covered)
          add(part, want - covered, depth);
      }
      for (const tool of recipe.tools ?? []) {
        if ((this.bankStock.get(tool) ?? 0) < 1 && !this.readyQuestNeeds.has(tool))
          add(tool, 1, depth);
      }
    };
    for (const [id, qty] of [...this.readyQuestNeeds])
      expand(id, qty, 0);
    // Food for a quest fight, when that is all a quest still lacks. Cows cost nothing; fishing gear does.
    const hungry = this.questStatuses.filter((qs) => qs.state === "READY_FOR_AIOQUESTER").map((qs) => this.questFightShortfall(qs.quest)).find((short) => short?.kind === "food");
    if (hungry && !this.readyQuestNeeds.has(COOKED_MEAT_ID) && !this.supplyBlocker(COOKED_MEAT_ID))
      add(COOKED_MEAT_ID, hungry.missing, 0);
    const blocked = [...this.supplyBlocked].map(([id, why]) => `${itemName(id)} (${why})`).join(", ");
    if (blocked !== this.lastSupplyBlocked)
      this.log(blocked ? `quest items we cannot get ourselves yet: ${blocked}` : "every missing quest item now has a source");
    this.lastSupplyBlocked = blocked;
  },

  // The next quest that lacks the coins it asks for. Those come before its items: a quest without them counts as not
  // ready for collecting, and no item or level job would ever earn them.
  planQuestCoins() {
    if (!this.shouldPrepQuests())
      return null;
    const onlyCoins = this.questStatuses.filter((qs) => {
      const l = qs.lacks;
      return l?.coins > this.coins && !l.skills.length && !l.combat && !l.qp && !l.quests.length && this.canGoToQuest(qs);
    });
    const next = onlyCoins.sort((a, b) => this.questTurn(a) - this.questTurn(b))[0];
    return next ? { targetGp: next.lacks.coins, quest: next.quest.name } : null;
  },

  // The next item whose ingredients are all in stock.
  pickSupplyJob() {
    for (const [id, qty] of this.readyQuestNeeds ?? []) {
      if (qty <= 0 || this.hasDirectSource(id) || this.supplyBlocker(id) || this.isQmBringing(id))
        continue;
      const recipe = SUPPLY_RECIPES[id];
      if ((recipe.inputs ?? []).every(([part, per]) => this.spareStock(part) >= per)
        && (recipe.tools ?? []).every((tool) => (this.bankStock.get(tool) ?? 0) > 0)
        && !(recipe.food && this.foodCount() < HUNT_FOOD_MIN))
        return { id, qty };
    }
    return null;
  },

  startSupplyJob({ id, qty }) {
    const recipe = SUPPLY_RECIPES[id];
    if (this.coins < (recipe.coins ?? 0) * 5) {
      this.startEarnGoldJob(200, `pay ${recipe.npc} for ${itemName(id)}`);
      return !!this.activeJob;
    }
    if (recipe.kind === "essence") {
      this.mode = "mine_essence";
      this.activeJob = { type: "mine_essence", teleporter: this.pickEssenceTeleporter(), trips: 0, fails: 0, untilStock: qty + (this.bankStock.get(1436) ?? 0) };
      this.log(`quest prep: mining ${n(qty)} Rune essence`);
      return true;
    }
    this.mode = "supply";
    this.activeJob = { type: "supply", id, qty, recipe, phase: "bank" };
    this.log(`quest prep: ${recipe.kind === "kill" ? `hunting ${recipe.npcs[0]}s for` : "making"} ${n(qty)} x ${itemName(id)}`);
    return true;
  },

  endSupplyJob(job, failure = "") {
    if (failure) {
      this.supplyHolds.set(job.id, Date.now() + SUPPLY_HOLD_MS);
      this.log(`${itemName(job.id)}: ${failure} - trying again in 30 min`);
    }
    this.activeJob = null;
    this.needsReaudit = true;
  },

  async runSupplyJob() {
    const job = this.activeJob;
    if (this.refuseOwnSupply?.(job))
      return;
    const stock = invCountById(job.id);
    if (stock !== job.lastStock) {
      job.lastStock = stock;
      job.lastGain = Date.now();
    }
    // Rare drops take a while; everything else should come steadily.
    if (this.isSourceJobStuck(job) || Date.now() - job.lastGain > (job.recipe.kind === "kill" ? 40 : 10) * 60000) {
      if (job.spot) {
        this.supplyHolds.set(`${job.spot.x},${job.spot.z}`, Date.now() + SUPPLY_HOLD_MS);
        this.log(`${itemName(job.id)}: nothing at ${job.spot.x}, ${job.spot.z} - trying another place`);
        this.endSupplyJob(job);
      } else {
        this.endSupplyJob(job, "stuck");
      }
      return;
    }
    if (await sustainQuestHp(this, 0.5))
      return;
    if (job.phase === "rest") {
      const want = job.recipe.food ? 0.9 : 0.35;
      if (this.heldFood() || Skills.hpFraction() >= want) {
        job.phase = "bank";
      } else {
        this.noteObservedProgress(`resting:${Math.round(Skills.hpFraction() * 20)}`);
        this.status = `resting before hunting ${job.recipe.npcs[0]}s (no food)`;
        job.stillSince = Date.now();
        await Execution.delayTicks(20);
      }
      return;
    }
    if (job.phase === "bank") {
      await this.supplyBank(job);
      return;
    }
    const made = invCountById(job.id);
    const packFull = invFree() === 0 && !job.recipe.inputs?.length;
    if (made >= job.qty || packFull || !this.canStillMake(job)) {
      job.phase = "bank";
      return;
    }
    await this.supplyWork(job, made);
  },

  canStillMake(job) {
    if (job.litAt)
      return true; // the log is burning; its ashes are still to come
    const { inputs = [], coins = 0 } = job.recipe;
    return inputs.every(([part, per]) => invCountById(part) >= per) && invCountById(995) >= coins;
  },

  // Puts away what was made and takes the ingredients for the next round.
  async supplyBank(job) {
    const { recipe } = job;
    this.status = `quest supplies: banking for ${itemName(job.id)}`;
    if (!await this.goToOpenBank())
      return;
    const deposited = invCountById(job.id);
    job.qty -= deposited;
    if (deposited > 0)
      job.lastGain = Date.now();
    await safeDepositAllExcept([]);
    if (job.qty <= 0) {
      await this.closeBankAndSync();
      this.endSupplyJob(job);
      return;
    }
    if (recipe.kind === "kill") {
      if (await this.supplyWeaponShopping(recipe))
        return;
      const { toWear } = await this.prepareCombatGearAtBank({ style: "melee", allowShop: false });
      await this.withdrawFood(8);
      await this.closeBankAndSync();
      if (!this.heldFood() && Skills.hpFraction() < (recipe.food ? 0.9 : 0.35)) {
        job.phase = "rest";
        return;
      }
      await this.equipGearList(toWear, "quest supplies");
      job.phase = "work";
      return;
    }
    // Dough leaves an empty pot and bucket behind, and the server refuses to mix it in a full pack.
    // Stackable inputs (feathers, arrow shafts, arrowtips) share 1 slot regardless of round count.
    const inputs = recipe.inputs ?? [];
    const stackSlots = inputs.filter(([part]) => isStackableItemId(part)).length;
    const perRound = inputs.reduce((sum, [part, per]) => sum + (isStackableItemId(part) ? 0 : per), recipe.extra ?? 0);
    const slots = Math.max(1, 27 - (recipe.tools?.length ?? 0) - stackSlots);
    const rounds = Math.min(perRound > 0 ? MAX_ROUNDS_PER_TRIP : 500, Math.ceil(job.qty / (recipe.makes ?? 1) * (recipe.waste ?? 1)), perRound > 0 ? Math.floor(slots / perRound) : 500);
    for (const tool of recipe.tools ?? [])
      await safeWithdrawById(tool, 1);
    for (const [part, per] of recipe.inputs ?? [])
      await safeWithdrawById(part, Math.min(per * rounds, this.spareStock(part)));
    if (recipe.coins)
      await safeWithdrawById(995, recipe.coins * rounds);
    await this.closeBankAndSync();
    if (!this.canStillMake(job) || (recipe.tools ?? []).some((tool) => invCountById(tool) === 0)) {
      this.endSupplyJob(job); // something ran out; the next audit fetches it
      return;
    }
    job.phase = "work";
  },

  // Buys a weapon for an unarmed bot. True when a shopping trip started.
  async supplyWeaponShopping(recipe) {
    const slots = this.combatGearSlotOrder("melee").filter((slot) => slot !== "weapon");
    const weapon = this.bestGearFor("weapon", "melee") ? null : this.planCombatShopUpgrade("melee", new Set(slots));
    if (!weapon)
      return false;
    await this.closeBankAndSync();
    return this.startSkillShopJob(weapon.id, 1, "combat", `before hunting ${recipe.npcs[0]}s`);
  },

  async supplyGoTo(tile, radius) {
    if (isWithinTile(tile, radius))
      return true;
    await this.safeWalkNear(tile, 2, itemName(this.activeJob.id));
    return isWithinTile(tile, radius);
  },

  async supplyWork(job, made) {
    const { recipe, id } = job;
    const label = itemName(id);
    this.status = `quest supplies: ${label} (${made}/${job.qty})`;
    const changed = () => invCountById(id) > made;
    if (recipe.kind === "kill") {
      const awake = recipe.spots.filter((t) => Date.now() >= (this.supplyHolds.get(`${t.x},${t.z}`) ?? 0));
      const { site, crowded } = this.pickSharedSite(job, `hunt:${recipe.npcs[0]}`, awake.map((tile) => ({ tile, capacity: recipe.capacity ?? HUNTERS_PER_SPOT })), { busy: Game.inCombat() });
      if (!site) {
        this.supplyHolds.set(id, Date.now() + (crowded ? 120000 : SUPPLY_HOLD_MS));
        this.log(`${label}: ${crowded ? "every hunting ground is taken by our own bots" : "no reachable hunting ground"} - doing something else first`);
        this.endSupplyJob(job);
        return;
      }
      job.spot = site.tile;
    } else if (recipe.spots && !job.spot) {
      job.spot = this.pickSupplySpot(recipe);
    }

    if (recipe.kind === "talk") {
      await talkThrough(this, recipe.npc, recipe.tile, recipe.options, { label: recipe.npc, radius: recipe.radius });
      return;
    }
    if (recipe.kind === "mix") {
      await this.supplyUse(job, Inventory.items().findLast((i) => i?.id === recipe.on), changed);
      return;
    }
    if (!await this.supplyGoTo(job.spot, recipe.kind === "burn" ? 4 : 12))
      return;
    if (recipe.kind === "burn") {
      await this.supplyBurn(id, changed);
      return;
    }
    if (recipe.kind === "kill") {
      const fight = await questFightAndLoot(this, { npcNames: recipe.npcs, anchorTile: job.spot, radius: 16, lootIds: [id], minFoodHp: 0.5, retreatHp: 0.35, label });
      this.noteSharedSite(job, fight !== "no_target");
      if (fight === "retreat_low_hp")
        job.phase = "bank";
      else if (fight === "no_target")
        await Execution.delayTicks(5);
    } else if (recipe.kind === "npc") {
      const npc = Npcs.query().name(...recipe.npcs).where((x) => !recipe.npcIds || recipe.npcIds.includes(x.id)).withinOf(job.spot, 16).nearest();
      if (npc)
        await this.supplyUse(job, npc, changed);
      else
        await Execution.delayTicks(4);
    } else {
      const loc = Locs.query().name(...recipe.locs).withinOf(job.spot, 14).nearest();
      if (!loc) {
        await walkNear(job.spot, 2, false);
        await Execution.delayTicks(3);
      } else if (!Reachability.canReach(loc.tile(), { adjacentOk: true })) {
        await this.safeWalkNear(loc.tile(), 1, itemName(id)); // behind a door
      } else if (recipe.kind === "pick") {
        const locId = loc.id;
        await interactAny(loc, [recipe.op].flat()); // a cupboard is opened first, then searched
        const opened = () => Array.isArray(recipe.op) && recipe.op.length > 1
          && Locs.query().name(...recipe.locs).withinOf(job.spot, 14).nearest()?.id !== locId;
        await Execution.delayUntil(() => changed() || opened(), 5000);
      } else {
        await this.supplyUse(job, loc, changed);
      }
    }
  },

  // Uses the ingredient on its target and answers whatever the game asks.
  async supplyUse(job, target, changed) {
    const { recipe } = job;
    const item = Inventory.items().find((i) => i?.id === recipe.use);
    if (!item || !target) {
      await Execution.delayTicks(2);
      return;
    }
    const left = () => invCountById(recipe.use);
    const before = left();
    const done = () => changed() || (!recipe.tools?.includes(recipe.use) && left() < before);
    await item.useOn(target);
    await Execution.delayUntil(() => done() || ChatDialog.isOpen() || ChatDialog.isMakeMenu() || ChatDialog.isMainMakePanel(), 9000);
    try {
      if (ChatDialog.isMainMakePanel() && recipe.panel) {
        await ChatDialog.makeFromPanel(recipe.panel);
      } else if (ChatDialog.isMakeMenu()) {
        const products = ChatDialog.makeProducts();
        await ChatDialog.make(products.find((p) => (recipe.choose ?? new RegExp(recipe.panel ?? itemName(job.id), "i")).test(p)) ?? products[0]);
      } else if (recipe.choose && ChatDialog.options().length > 0) {
        const opt = ChatDialog.options().find((o) => recipe.choose.test(o));
        if (opt)
          await ChatDialog.chooseOption(opt);
      } else if (ChatDialog.canContinue()) {
        await ChatDialog.continue();
      }
    } catch (err) { rethrowStop(err); this.recordError("questSupplies:supplyUse", err); }
    await Execution.delayUntil(done, 7000);
  },

  async supplyBurn(id, changed) {
    const find = () => GroundItems.query().where((g) => g.id === id).within(8).nearest();
    if (!find()) {
      if (!this.activeJob.litAt || Date.now() - this.activeJob.litAt > 150000) {
        this.activeJob.litAt = 0;
        const box = Inventory.items().find((i) => i?.id === 590);
        const log = Inventory.items().find((i) => i?.id === 1511);
        if (!box || !log)
          return;
        const logsBefore = invCountById(1511);
        await box.useOn(log);
        if (await Execution.delayUntil(() => invCountById(1511) < logsBefore, 12000))
          this.activeJob.litAt = Date.now();
        return;
      }
      this.noteObservedProgress(`ashes:${Math.floor(Date.now() / 30000)}`);
      this.activeJob.stillSince = Date.now(); // waiting for the fire to burn down
      await Execution.delayTicks(5);
      return;
    }
    await find().interact("Take");
    if (await Execution.delayUntil(changed, 5000))
      this.activeJob.litAt = 0;
  }
};
