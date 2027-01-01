// src/quests/barcrawl.js: Alfred Grimhand's Barcrawl — ten drinks across the map; opens the Barbarian Outpost gate
import { ChatDialog, Execution, Npcs, Tile } from "@rs2b0t/api";
import { invCoins, invCountById, isKaramjaTile, isWithinTile, localTile, mountainSideOfTile, planarDist, walkNear } from "../core/abiHelpers.js";
import { COINS_ID, n } from "../data/items.js";
import { questCloseWindow, questMainModal, questModalTexts, advanceQuestDialog, ensureQuestLoadout, findQuestItem, sustainQuestHp } from "./helpers.js";

const BC_CARD_ID = 455;
const BC_GUARD_ID = 384;
const BC_GUARD_TILE = new Tile(2544, 3569, 0);

// `line` is the name on the card. The drinks lower combat and skill levels by a few points; two of them hurt a little.
const BC_BARS = [
  { id: 848, line: "blurberry's bar", area: "west", gp: 10, tile: new Tile(2480, 3489, 1), label: "Blurberry's Bar" },
  { id: 738, line: "flying horse", area: "west", gp: 8, tile: new Tile(2575, 3321, 0), label: "Flying Horse Inn (Ardougne)" },
  { id: 739, line: "dragon inn", area: "west", gp: 12, tile: new Tile(2556, 3079, 0), label: "Dragon Inn (Yanille)" },
  { id: 737, line: "foresters arms", area: "west", gp: 18, tile: new Tile(2691, 3493, 0), label: "Foresters' Arms (Seers)" },
  { id: 735, line: "dead man's chest", area: "karamja", gp: 15, tile: new Tile(2796, 3156, 0), label: "Dead Man's Chest (Brimhaven)" },
  { id: 568, line: "karamja spirits", area: "karamja", gp: 7, tile: new Tile(2924, 3143, 0), label: "Karamja Spirits Bar (Musa Point)" },
  { id: 734, line: "rusty anchor", area: "east", gp: 8, tile: new Tile(3045, 3257, 0), label: "Rusty Anchor (Port Sarim)" },
  { id: 736, line: "rising sun", area: "east", gp: 70, tile: new Tile(2957, 3371, 0), label: "Rising Sun (Falador)" },
  { id: 733, line: "bluemoon", area: "east", gp: 50, tile: new Tile(3225, 3399, 0), label: "Blue Moon Inn (Varrock)" },
  { id: 731, line: "jolly boar", area: "east", gp: 10, tile: new Tile(3277, 3487, 0), label: "Jolly Boar Inn (Varrock)" }
];

// Where to go on from each area, so the tour is one loop: west, Karamja, east and back to the guard in the west.
const BC_AREA_ORDER = {
  west: ["west", "karamja", "east"],
  karamja: ["karamja", "east", "west"],
  east: ["east", "karamja", "west"]
};
const BC_FARE = 30;
const BC_LAST_ID = 737; // Seers lies on the way back to the guard, not on the way to the ship

const bcArea = (t) => (isKaramjaTile(t) ? "karamja" : mountainSideOfTile(t));

// Coins for the drinks still to come and the boats in between, with one spare fare.
export function barcrawlCoinsNeeded(remaining = BC_BARS, area = bcArea(localTile()), hasCard = true) {
  const left = new Set(remaining.map((b) => b.area));
  const boats = area === "karamja" ? (left.has("east") ? 3 : 1)
    : area === "east" ? 2 + (hasCard || !left.has("east") ? 0 : 4)
    : left.has("east") ? 4 : left.has("karamja") ? 2 : 0;
  return remaining.reduce((sum, b) => sum + b.gp, 0) + (boats > 0 ? (boats + 1) * BC_FARE : 0);
}

// The server keeps the progress to itself; the card is the only place to read it. Returns the bars still to visit,
// or null when nothing opened, which is also what happens once all ten are signed ("too drunk to read").
async function bcReadCard(bot) {
  if (questMainModal() !== -1) {
    questCloseWindow(bot);
    await Execution.delayTicks(1);
  }
  const parse = () => {
    const text = questModalTexts().join(" ").replace(/@[a-z0-9]{3}@/gi, " ").replace(/[|\s]+/g, " ").toLowerCase();
    return !text.includes("barcrawl") ? null : BC_BARS.filter((bar) => {
      const at = text.indexOf(bar.line);
      return at < 0 || text.slice(at, at + bar.line.length + 24).includes("not completed");
    });
  };
  await findQuestItem(BC_CARD_ID)?.interact("Read");
  if (!await Execution.delayUntil(() => questMainModal() !== -1 && parse() !== null, 5000)) {
    if (questMainModal() !== -1) {
      questCloseWindow(bot);
      await Execution.delayTicks(1);
    }
    return null;
  }
  await Execution.delayTicks(2); // an earlier reading may still be on the page
  const res = parse();
  if (questMainModal() !== -1) {
    questCloseWindow(bot);
    await Execution.delayTicks(1);
  }
  return res;
}

async function bcTalkGuard(bot, job) {
  if (!await bcTravel(bot, BC_GUARD_TILE, "Barbarian Outpost guard"))
    return;
  const guard = Npcs.query().where((x) => x.id === BC_GUARD_ID).within(12).nearest();
  bot.status = "Barcrawl: talking to the outpost guard";
  if (!guard || !await guard.interact("Talk-to") || !await Execution.delayUntil(() => ChatDialog.isOpen(), 5500)) {
    await Execution.delayTicks(3);
    return;
  }
  const { texts } = await advanceQuestDialog(bot, [/come through this gate/i, /in fact a barbarian/i], { label: "Barbarian guard" });
  const said = texts.join(" ");
  if (/'ello friend|you give the card|you can come in now/i.test(said)) {
    bot.barcrawlDone = true;
    bot.log("Barcrawl: the outpost gate is open to us");
    bot.saveState(true);
  } else if (/come back when you have/i.test(said)) {
    job.data.remaining = null;
    job.data.silentReads = 0;
  }
}

// True once we stand there.
async function bcTravel(bot, tile, label) {
  if (isWithinTile(tile, 4))
    return true;
  const from = bcArea(localTile());
  const to = bcArea(tile);
  if (to === "karamja" && from !== "karamja")
    await bot.stepTravelToKaramja(2 * BC_FARE);
  else if (from !== "karamja" && from !== to)
    await bot.crossMountainViaBoatBridge(to);
  else {
    bot.status = `Barcrawl: walking to ${label}`;
    await bot.safeWalkNear(tile, 2, label);
  }
  return isWithinTile(tile, 4);
}

function bcNextBar(remaining) {
  const here = localTile();
  if (remaining.some((b) => b.area !== "west"))
    remaining = remaining.filter((b) => b.id !== BC_LAST_ID);
  const area = BC_AREA_ORDER[bcArea(here)].find((a) => remaining.some((b) => b.area === a));
  const inArea = remaining.filter((b) => b.area === area);
  // The western bars are listed in the order from the guard down to the ship.
  return area === "west" ? inArea[0] : inArea.sort((a, b) => planarDist(here, a.tile) - planarDist(here, b.tile))[0];
}

async function bcDrink(bot, job, bar) {
  const seller = Npcs.query().where((x) => x.id === bar.id).within(14).nearest();
  const card = findQuestItem(BC_CARD_ID);
  if (!seller || !card) {
    await Execution.delayTicks(3);
    return;
  }
  bot.status = `Barcrawl: drinking at the ${bar.label}`;
  const before = invCoins();
  // Showing the card skips the ordinary drinks menu everywhere but at the Rising Sun.
  await card.useOn(seller);
  if (!await Execution.delayUntil(() => ChatDialog.isOpen(), 6000)) {
    // Behind his counter or a shut door: go up to him, opening doors, before the next try.
    if (seller.tile())
      await walkNear(seller.tile(), 1, false);
    return;
  }
  await advanceQuestDialog(bot, [/barcrawl/i], { label: bar.label });
  if (!await Execution.delayUntil(() => invCoins() < before, 5000))
    return;
  // The bartender signs a few ticks after the drink.
  for (let i = 0; i < 4; i++) {
    await Execution.delayTicks(6);
    if (ChatDialog.isOpen())
      await advanceQuestDialog(bot, [], { label: bar.label });
    const left = await bcReadCard(bot);
    const lastOne = !left && job.data.remaining.length === 1;
    if (lastOne || (left && !left.some((b) => b.id === bar.id))) {
      job.data.remaining = left ?? [];
      bot.log(`Barcrawl: signed at the ${bar.label}, ${job.data.remaining.length} to go`);
      return;
    }
  }
  job.data.remaining = null;
}

export const BARCRAWL_QUEST = {
  aioId: "barcrawl",
  name: "Alfred Grimhand's Barcrawl",
  allowCrossWwm: true,
  side: "both",
  // Not in the quest tab. "not_started" also keeps the runner from looking for a journal.
  ownStatus: (bot) => (bot.barcrawlDone ? "complete" : "not_started"),

  async step(bot, job) {
    if (bot.barcrawlDone)
      return "complete";
    if (await sustainQuestHp(bot, 0.6))
      return "in_progress";

    const area = bcArea(localTile());
    const held = invCountById(BC_CARD_ID) > 0;
    const banked = !held && (bot.cachedBankOnly.get(BC_CARD_ID) ?? 0) > 0;
    const remaining = job.data.remaining;

    if (held && !remaining) {
      job.stage = "read_card";
      job.data.remaining = await bcReadCard(bot);
      if (!job.data.remaining) {
        job.data.silentReads = (job.data.silentReads ?? 0) + 1;
        if (job.data.silentReads >= 3)
          job.data.remaining = []; // all signed, as far as we can tell; the guard knows
      } else {
        bot.log(`Barcrawl: ${job.data.remaining.length} bars to go`);
      }
      return "in_progress";
    }

    const toDrink = held ? remaining : BC_BARS;
    const next = bcNextBar(toDrink);
    const short = (next && invCoins() < next.gp) || !job.data.packed;
    if (area === "karamja" && next?.area === "karamja" && invCoins() < next.gp) {
      job.stage = "earn_drink_money";
      await bot.ensureBoatFareCoins(next.gp + BC_FARE, false);
      return "in_progress";
    }
    if (area !== "karamja" && (banked || (short && next))) {
      job.stage = "pack";
      const required = [{ id: COINS_ID, qty: barcrawlCoinsNeeded(toDrink, area, held || banked) + (job.data.extraCoins ?? 0) }];
      if (banked)
        required.push({ id: BC_CARD_ID, qty: 1 });
      const prep = await ensureQuestLoadout(bot, { required, optionalFood: 8 + 4 * Math.min(3, bot.questDeaths.get(BARCRAWL_QUEST.aioId)?.count ?? 0), keepIds: [BC_CARD_ID, ...(job.data.keepIds ?? [])] });
      if (prep === "missing_items")
        return "abort_missing_items";
      job.data.packed = prep === "ready";
      return "in_progress";
    }

    if (!held || !next) {
      job.stage = held ? "hand_in_card" : "get_card";
      await bcTalkGuard(bot, job);
      return bot.barcrawlDone ? "complete" : "in_progress";
    }

    job.stage = `bar_${11 - toDrink.length}`;
    if (await bcTravel(bot, next.tile, next.label))
      await bcDrink(bot, job, next);
    return "in_progress";
  }
};

export const barcrawlMethods = {
  // Once per account, when nothing more urgent is waiting. The drinks drain Attack and Defence on the way across Karamja.
  pickBarcrawlPlan() {
    if (!this.settings.bool("autoUtilities", true) || this.barcrawlDone || this.isNativeQuestHeld(BARCRAWL_QUEST.aioId))
      return null;
    if (this.combatLevel() < 40 || this.foodCount() < 4)
      return null;
    if (this.questFightShortfall({ aioId: BARCRAWL_QUEST.aioId, gear: false })) // more food and levels after a death
      return null;
    // A started crawl may cost less than this, but the card has to be in hand to tell.
    const hasCard = (this.bankStock.get(BC_CARD_ID) ?? 0) > 0;
    const need = barcrawlCoinsNeeded(BC_BARS, bcArea(localTile()), hasCard);
    return { fund: this.coins < need ? need : 0 };
  },

  startBarcrawl(plan) {
    if (plan.fund) {
      this.startEarnGoldJob(plan.fund, `drinks and boats for the Barcrawl, ${n(plan.fund)}gp`);
      return !!this.activeJob; // null when there is nobody to rob: let other work go first
    }
    return this.startNativeQuest(BARCRAWL_QUEST.aioId);
  }
};
