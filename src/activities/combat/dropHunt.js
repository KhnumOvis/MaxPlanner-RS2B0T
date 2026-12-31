// src/activities/combat/dropHunt.js: fights for the items that no shop sells, on order of the Quartermaster
import { Bank, ChatDialog, Equipment, Execution, Game, Locs, Npcs, Shop, Skills, Tile, Trade } from "@rs2b0t/api";
import { bankCount, driveChatDialog, getTileCoords, interactAny, invCoins, invCountById, isKaramjaTile, isWithinTile, localTile, rethrowStop, safeWithdrawById } from "../../core/abiHelpers.js";
import { COINS_ID, itemName, n } from "../../data/items.js";
import { isQuestComplete } from "../../data/quests.js";
import { DROP_HUNTS, PVM_CAMPS, TOOL_TIER_CATALOG } from "../../data/world.js";

var HUNT_MAX_BOTS = 5; // agreed: the others go on training
var HUNT_MAX_MS = 14400000; // then somebody else may have a turn
var HUNT_START_MS = 1800000;
var HUNT_MAX_DEATHS = 2;
var HUNT_MIN_FOOD = 40; // two trips in the bank
var DUNGEON_FEE = 875;
var TRIP_COINS = DUNGEON_FEE + 90; // the boats there and back too
var HUNT_MIN_COINS = 5000;

// Brimhaven Dungeon as far as the stairs to the upper floor. The vines take an axe and Woodcutting 27 on the way in, nothing on the way out.
var ENTRANCE = new Tile(2744, 3152, 0);
var FIRST_VINES = { id: 5103, inside: new Tile(2689, 9564, 0), outside: new Tile(2691, 9564, 0) };
var SECOND_VINES = { id: 5104, inside: new Tile(2683, 9570, 0), outside: new Tile(2683, 9568, 0) };
var STAIRS_UP = { id: 5094, stand: new Tile(2649, 9591, 0) };
var STAIRS_DOWN = { id: 5096, stand: new Tile(2643, 9594, 2) };
var EXIT = { id: 5084, stand: new Tile(2713, 9564, 0) };

// "hall" behind the entrance, "giants" with the moss giants, "stairs", "upper", another part of the dungeon ("other") or "" outside
export function brimhavenRoom(tile) {
  const c = getTileCoords(tile);
  if (!c || c.x < 2624 || c.x > 2751 || c.z < 9472 || c.z > 9599)
    return "";
  if (c.level === 2)
    return "upper";
  if (c.x >= 2690 && c.z >= 9550)
    return "hall";
  if (c.x >= 2637 && c.x <= 2689 && c.z >= 9570)
    return "stairs";
  if (c.x >= 2648 && c.x <= 2689 && c.z >= 9559)
    return "giants";
  return "other";
}

export function inWaterfallDungeon(tile) {
  const c = getTileCoords(tile);
  return !!c && c.x >= 2556 && c.x <= 2600 && c.z >= 9856 && c.z <= 9920;
}

// Down there on a fight: no deliveries, no rounds, until the next trip to the bank.
export function inHuntingDungeon(bot) {
  const here = localTile();
  return !!brimhavenRoom(here) || (bot.activeJob?.campKey === "firegiant" && inWaterfallDungeon(here));
}

const ORDER_PATIENCE_MS = 600000;

export const dropHuntMethods = {
  usableAxe() {
    return (TOOL_TIER_CATALOG.axe ?? []).find((t) => Skills.level("woodcutting") >= t.req && ((this.bankStock.get(t.id) ?? 0) > 0 || Equipment.contains(t.name))) ?? null;
  },

  // The camps this bot is fit for now, published to the Quartermaster.
  huntCamps() {
    if (!this.hasAuditedBankOnce || this.isSkillDisabled("combat") || this.isSkillResting?.("combat") || this.foodCount() < HUNT_MIN_FOOD || (this.cachedBankOnly.get(COINS_ID) ?? 0) + invCoins() < HUNT_MIN_COINS)
      return [];
    const avg = this.meleeAvg();
    const alive = (camp) => (this.huntDeaths?.get(camp) ?? 0) < HUNT_MAX_DEATHS;
    const armed = ["weapon", "body", "legs", "helm"].every((slot) => !!this.bestGearFor(slot));
    if (!armed || Skills.level("hitpoints") < 55)
      return [];
    const camps = [];
    if (avg >= 55 && alive("firegiant") && isQuestComplete(this.questMap.get("waterfall quest")) && ((this.bankStock.get(295) ?? 0) > 0 || Equipment.contains("Glarial's amulet")) && (this.bankStock.get(954) ?? 0) > 0)
      camps.push("firegiant");
    if (Skills.level("woodcutting") >= 27 && this.usableAxe()) {
      if (avg >= 55 && alive("brimfire"))
        camps.push("brimfire");
      if (avg >= 60 && alive("brimdemon"))
        camps.push("brimdemon");
    }
    return camps;
  },

  // Not in the middle of a quest or an errand for one. The planner asks for a hunt only when no quest of his own can go on, so
  // quests that are ready but held back do not count here; they would keep most bots from ever helping.
  isFreeForHunt() {
    const job = this.activeJob;
    return !this.qmSession && !this.resupply && !this.meshTransfer && !this.hasFareRequest() && this.hasAuditedBankOnce && !this.isMidQuestStep()
      && !["native_quest", "supply", "mesh_transfer"].includes(job?.type) && !(job?.isQuest && !job.qmJob) && this.delegate?.canonicalName !== "AIOQuester";
  },

  // ---- Quartermaster: who fights for what -----------------------------------------------------------
  // At most five bots, the most wanted item for its hunters first. Whoever is at it stays at it. He goes himself only when
  // nobody else can and nothing lies ready for a bot.
  assignQmHunts(jobs, needs, peers, now = Date.now()) {
    const old = this.mesh.qmJobs ?? {};
    const atCamp = new Map();
    const forItem = new Map();
    let total = 0;
    const give = (peerId, id, camp, since) => {
      jobs[peerId] = { id, qty: needs.get(id), since, hunt: camp };
      atCamp.set(camp, (atCamp.get(camp) ?? 0) + 1);
      forItem.set(id, (forItem.get(id) ?? 0) + 1);
      total++;
    };
    // Half an hour and still not on its way: the place goes to another bot for a while.
    const late = this.mesh.qmHuntLate ??= new Map();
    for (const p of peers) {
      if (old[p.peerId]?.hunt && p.hunting !== old[p.peerId].hunt && now - old[p.peerId].since > HUNT_START_MS)
        late.set(p.peerId, now + 2 * HUNT_START_MS);
    }
    const room = (camp) => (atCamp.get(camp) ?? 0) < PVM_CAMPS[camp].hunters;
    for (const p of peers) {
      const was = old[p.peerId];
      if (!jobs[p.peerId] && was?.hunt && p.hunting === was.hunt && needs.has(was.id) && !p.jobNo?.includes(was.id) && now - was.since < HUNT_MAX_MS && total < HUNT_MAX_BOTS)
        give(p.peerId, was.id, was.hunt, was.since);
    }
    const open = (p) => [...needs.keys()].filter((id) => !p.jobNo?.includes(id)).flatMap((id) => (DROP_HUNTS[id] ?? []).filter((camp) => p.hunts?.includes(camp) && room(camp)).slice(0, 1).map((camp) => ({ id, camp })))
      .sort((a, b) => needs.get(b.id) / ((forItem.get(b.id) ?? 0) + 1) - needs.get(a.id) / ((forItem.get(a.id) ?? 0) + 1))[0];
    for (const p of peers) {
      if (total >= HUNT_MAX_BOTS)
        break;
      const pick = !jobs[p.peerId] && p.huntFree && !(late.get(p.peerId) > now) ? open(p) : null;
      if (pick)
        give(p.peerId, pick.id, pick.camp, old[p.peerId]?.hunt === pick.camp ? old[p.peerId].since : now);
    }
    const me = this.mesh.peerId;
    if (total === 0 && !jobs[me] && !this.mesh.qmOwed?.length && this.isFreeForHunt()) {
      const self = { hunts: this.huntCamps(), jobNo: [...(this.mesh.qmJobNo ?? new Map())].filter(([, until]) => until > now).map(([id]) => id) };
      const pick = open(self);
      if (pick)
        give(me, pick.id, pick.camp, old[me]?.hunt === pick.camp ? old[me].since : now);
    }
  },

  // An order counts from the next visit to a bank on. A long training task would keep it waiting for hours otherwise; that
  // task is set aside and goes on afterwards.
  // The other orders the same way. Training that never comes near a bank gives way after ten minutes.
  switchToHunt(now = Date.now()) {
    const m = this.mesh;
    const order = this.activeJob?.hunt ? null : this.myQmJob();
    if (!order || order.pickup)
      return false;
    const fight = !!(order.hunt || order.make);
    if (order.hunt ? !this.isFreeForHunt() : this.activeJob?.qmJob || !(this.activeJob || this.delegate) || now < (m.orderSwitchAt ?? 0) || !(fight ? this.isFreeForHunt() : this.isFreeForQmJob()))
      return false;
    if (Bank.isOpen() || Shop.isOpen() || Trade.active() || ChatDialog.isOpen() || Game.inCombat())
      return false;
    if (m.orderSeen?.id !== order.id)
      m.orderSeen = { id: order.id, at: now };
    if (!this.isNearAnyBank(8) && (order.hunt || now - m.orderSeen.at < ORDER_PATIENCE_MS))
      return false;
    if (!order.hunt) {
      m.orderSwitchAt = now + ORDER_PATIENCE_MS; // not again at once when it cannot start
      if (order.qty - this.meshSurplusOf(order.id) <= 0)
        return false; // lies ready to be handed in
    }
    const why = order.hunt ? "a fight for the others" : "work for the others";
    this.suspendTaskForQuartermaster(why);
    if (this.delegate)
      this.stopBuiltin(why);
    return this.tryStartQmJob();
  },

  // ---- The hunter -------------------------------------------------------------------------------------
  startHunt(order) {
    const camp = PVM_CAMPS[order.hunt];
    if (!camp || !this.huntCamps().includes(order.hunt))
      return false;
    this.mode = "pvm_camp";
    const meleeStyle = this.resolveMeleeStyleForCamp();
    this.activeJob = {
      type: "pvm_camp", campKey: order.hunt, subSpot: null, meleeStyle, foodWithdraw: 18, spotIdx: 0, spotTile: camp.meleeAnchor, phase: "bank",
      failedWakes: 0, idle: 0, styleAt: 0, walkTries: 0, fails: 0, xp0: this.meleeXp(), lastXp: this.meleeXp(), lastXpAt: Date.now(), noXpRounds: 0,
      startedAt: Date.now(), skillGoal: null, reason: `${itemName(order.id)} at the ${camp.label}`, qmJob: true, hunt: { id: order.id, camp: order.hunt }
    };
    this.meshClaimSpot(this.currentMeshSpotKey());
    this.log(`job from the Quartermaster: fighting for ${n(order.qty)} x ${itemName(order.id)} at the ${camp.label}`);
    return true;
  },

  huntStillWanted(job) {
    const order = this.myQmJob();
    return !!order && order.hunt === job.hunt.camp && order.id === job.hunt.id;
  },

  noteHuntDeath() {
    const camp = this.activeJob?.hunt?.camp;
    if (!camp)
      return;
    const count = ((this.huntDeaths ??= new Map()).get(camp) ?? 0) + 1;
    this.huntDeaths.set(camp, count);
    this.log(`died at the ${PVM_CAMPS[camp].label} (${count}x)${count >= HUNT_MAX_DEATHS ? " - no more fighting there for the others" : ""}`);
    this.saveState(true);
  },

  // Before the food: the axe for the vines, coins for the door and the boats, runes for a quick way out.
  async packForBrimhaven() {
    const axe = this.usableAxe();
    if (!axe)
      return false;
    if (!Equipment.contains(axe.name) && invCountById(axe.id) < 1 && !(bankCount(axe.id) > 0 && await safeWithdrawById(axe.id, 1)))
      return false;
    if (invCoins() < TRIP_COINS && !await safeWithdrawById(COINS_ID, TRIP_COINS - invCoins()))
      return false;
    if (Skills.level("magic") >= 45 && this.unreservedBankCount(563) > 0 && this.unreservedBankCount(556) >= 5) {
      if (invCountById(563) < 1)
        await safeWithdrawById(563, 1);
      if (invCountById(556) < 5)
        await safeWithdrawById(556, 5);
    }
    return true;
  },

  async brimhavenVines(vines, inward) {
    const stand = inward ? vines.outside : vines.inside;
    if (!isWithinTile(stand, 0)) {
      this.status = "walking to the vines";
      return await this.safeWalkNear(stand, 0, "vines");
    }
    const room = brimhavenRoom(localTile());
    const loc = Locs.query().where((l) => l.id === vines.id).within(4).nearest();
    this.status = "chopping through the vines";
    if (loc && await interactAny(loc, ["Chop-down", "Chop down"]))
      await Execution.delayUntil(() => brimhavenRoom(localTile()) !== room || Game.inCombat(), 12000);
    else
      await Execution.delayTicks(3); // grown back in a moment
    return true;
  },

  async useDungeonLoc({ id, stand }, ops, done, label) {
    if (!isWithinTile(stand, 3)) {
      this.status = `walking to the ${label}`;
      return await this.safeWalkNear(stand, 1, label);
    }
    const loc = Locs.query().where((l) => l.id === id).within(6).nearest();
    if (!loc || !await interactAny(loc, ops))
      return false;
    await Execution.delayUntil(done, 8000);
    return true;
  },

  // One leg of the way in. True once upstairs.
  async enterBrimhavenDungeon(job) {
    const room = brimhavenRoom(localTile());
    if (room === "upper")
      return true;
    const leg = async () => {
      if (room === "stairs")
        return await this.useDungeonLoc(STAIRS_UP, ["Walk-up", "Climb-up"], () => brimhavenRoom(localTile()) === "upper", "stairs");
      if (room === "giants")
        return await this.brimhavenVines(SECOND_VINES, true);
      if (room === "hall")
        return await this.brimhavenVines(FIRST_VINES, true);
      if (room === "other") {
        await this.leaveBrimhavenLeg();
        return false;
      }
      if (!isKaramjaTile(localTile()))
        return await this.stepTravelToKaramja(DUNGEON_FEE + 60) !== "failed";
      if (!isWithinTile(ENTRANCE, 3)) {
        this.status = "walking to Brimhaven Dungeon";
        return await this.safeWalkNear(ENTRANCE, 1, "Brimhaven Dungeon");
      }
      if (!job.paid) {
        const keeper = Npcs.query().name("Saniboch").within(10).nearest();
        const before = invCoins();
        this.status = "paying Saniboch";
        if (!keeper || before < DUNGEON_FEE || !await interactAny(keeper, ["Pay"]))
          return false;
        await Execution.delayUntil(() => ChatDialog.isOpen(), 4000);
        await driveChatDialog(null, { maxSteps: 10, requireOpen: true });
        job.paid = true; // paid now or on an earlier try; if not, the door says so
        return true;
      }
      const door = Locs.query().where((l) => l.id === 5083).within(6).nearest();
      this.status = "entering Brimhaven Dungeon";
      if (door && await interactAny(door, ["Enter"]))
        await Execution.delayUntil(() => !!brimhavenRoom(localTile()) || ChatDialog.isOpen(), 6000);
      if (brimhavenRoom(localTile()))
        job.paid = false; // for the next trip
      else if (ChatDialog.isOpen()) {
        await driveChatDialog(null, { maxSteps: 4, requireOpen: true });
        job.paid = false;
        return false;
      }
      return true;
    };
    if (!await leg())
      job.fails = (job.fails ?? 0) + 1;
    else
      job.fails = 0;
    return false;
  },

  // One leg of the way out.
  async leaveBrimhavenLeg() {
    if (Skills.level("magic") >= 45 && invCountById(563) > 0 && (invCountById(556) >= 5 || Equipment.contains("Staff of air"))) {
      this.status = "teleporting out of Brimhaven Dungeon";
      try {
        if (await Game.teleport("Camelot")) {
          await Execution.delayUntil(() => !brimhavenRoom(localTile()), 5500);
          if (!brimhavenRoom(localTile()))
            return;
        }
      } catch (err) { rethrowStop(err); this.recordError("dropHunt:leaveBrimhavenLeg", err); }
    }
    const room = brimhavenRoom(localTile());
    if (room === "upper")
      await this.useDungeonLoc(STAIRS_DOWN, ["Walk-down", "Climb-down"], () => brimhavenRoom(localTile()) !== "upper", "stairs down");
    else if (room === "stairs")
      await this.brimhavenVines(SECOND_VINES, false);
    else if (room === "giants")
      await this.brimhavenVines(FIRST_VINES, false);
    else if (room === "hall")
      await this.useDungeonLoc(EXIT, ["leave", "Leave"], () => !brimhavenRoom(localTile()), "exit");
  },

  // A bot in one of the two hunting dungeons with something to do elsewhere: the walker does not know the way out.
  async leaveCampDungeonIfNeeded(dest = null) {
    const inside = () => (brimhavenRoom(localTile()) && brimhavenRoom(localTile()) !== "other" ? "brimhaven"
      : inWaterfallDungeon(localTile()) && isQuestComplete(this.questMap?.get("waterfall quest")) ? "waterfall" : "");
    const c = getTileCoords(dest);
    if (!inside() || (c && c.z >= 6400))
      return true;
    for (let leg = 0; leg < 16 && inside(); leg++) {
      if (inside() === "brimhaven")
        await this.leaveBrimhavenLeg();
      else
        await this.pvmCampExitWaterfall();
      await Execution.delayTicks(1);
    }
    return !inside();
  }
};
