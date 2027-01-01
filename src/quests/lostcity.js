// src/quests/lostcity.js: Phase 2: Native Lost City
import { ChatDialog, Equipment, Execution, Game, Inventory, Npcs, Skills, Tile } from "@rs2b0t/api";
import { interactAny, invCountById, invFree, isEntranaTile, isWithinTile, localTile, walkNear } from "../core/abiHelpers.js";
import { itemName } from "../data/items.js";
import { LC_STRIKES, dsStrikePack, isQuestComplete } from "../data/quests.js";
import { BANKS_2004, RC_ALTARS, SPELLBOOK_TELEPORTS, TELEPORT_JEWELRY } from "../data/world.js";
import { advanceQuestDialog, climbTransition, ensureQuestLoadout, findQuestLoc, questClearFailure, questFightAndLoot, questFitForFight, questHasAnyGearOrWeapon, questLootGroundItems, questNoteFailure, questProgress, questSetProgress, questStripGearAtBank, sustainQuestHp, talkThrough } from "./helpers.js";
import { questSafespotFight } from "./safespot.js";

const LC_KNIFE_ID = 946;
const LC_DRAMEN_BRANCH_ID = 771;
const LC_DRAMEN_STAFF_ID = 772;
const LC_AXE_IDS = [1351, 1349, 1353, 1361, 1355, 1357, 1359]; // bronze, iron, steel, black, mithril, adamant, rune
const LC_ZOMBIE_AXE_IDS = [1351, 1349]; // the Entrana zombies drop bronze (50/128) and iron (1/128)
const LC_AIR_RUNE_ID = 556;
const LC_FIRE_RUNE_ID = 554;
const LC_MIND_RUNE_ID = 558;

const LC_WARRIOR_TILE = new Tile(3146, 3203, 0);
const LC_SHAMUS_TREE_TILE = new Tile(3139, 3211, 0); // Shamus appears here, just south of his tree
const LC_SHAMUS_TREE = Object.freeze({ ids: [2409], tile: new Tile(3138, 3212, 0), tolerance: 2 });
const LC_MONK_PORT_SARIM = new Tile(3048, 3235, 0);
const LC_CAVE_MONK_TILE = new Tile(2821, 3374, 0);
const LC_ZOMBIE_TILE = new Tile(2845, 9761, 0);
const LC_DRAMEN_TREE_TILE = new Tile(2860, 9733, 0);
const LC_DRAMEN_TREE = Object.freeze({ ids: [1292], tile: new Tile(2860, 9734, 0), tolerance: 3, nameRe: /^dramen tree$/i });
const LC_MAGIC_DOOR = Object.freeze({ ids: [2407], tile: new Tile(2874, 9750, 0), tolerance: 1, nameRe: /^magic door$/i });
const LC_SHED_OUTSIDE_TILE = new Tile(3200, 3169, 0); // the portal only works when walking in from the west
const LC_SHED_DOOR = Object.freeze({ ids: [2406], tile: new Tile(3202, 3169, 0), tolerance: 1 });
const LC_ZANARIS_LADDER_TILE = new Tile(3222, 9589, 0); // ladder back up to the shed

// Teleports that work as a way out of the one-way dungeon. Camelot lands behind White Wolf Mountain.
// Varrock shares both elemental runes with Fire Strike, saving a slot.
const LC_EXIT_SPELLS = ["varrock", "lumbridge", "falador"];

const lcIsInEntranaDungeon = (t) => !!t && t.z >= 9720 && t.z <= 9790 && t.x >= 2810 && t.x <= 2880;
// On this server the shed leads to a cavern under Lumbridge Swamp, not to the later Zanaris map.
const lcIsInZanaris = (t) => !!t && t.z >= 9525 && t.z <= 9600 && t.x >= 3136 && t.x <= 3263;

// Server quest stages (quest_zanaris.constant): 1 told of the leprechaun, 2 told of the staff,
// 3 tree spirit dead, 4 branch cut, 5 staff carved.
const LC_JOURNAL_STAGES = [
  [5, /i should enter zanaris by going to the shed/],
  [4, /i should craft the branch/],
  [3, /with the spirit defeated i can cut/],
  [2, /i can find a dramen tree/],
  [1, /leprechaun hiding in a tree nearby who can tell me/]
];

// Never spend the runes that are needed to teleport out afterwards.
function lcTeleportReserve(bot) {
  return bot.findHeldTeleportItem("dueling") ? {} : { [LC_AIR_RUNE_ID]: 3, [LC_FIRE_RUNE_ID]: 1 };
}

// Reserve 60 Fire Strikes for the spirit while collecting the axe.
export function lcCombatSpell(zombie, level, count, reserve) {
  if (level < 13)
    return null;
  const air = count(LC_AIR_RUNE_ID) - (reserve[LC_AIR_RUNE_ID] ?? 0);
  const fire = count(LC_FIRE_RUNE_ID) - (reserve[LC_FIRE_RUNE_ID] ?? 0);
  const strikes = Math.min(count(LC_MIND_RUNE_ID), Math.floor(air / 2), Math.floor(fire / 3));
  return strikes >= (zombie ? 61 : 1) ? "Fire Strike" : null;
}

function lcMagicLevel() {
  return Math.min(Skills.level("magic"), Skills.effective("magic"));
}

// Another staff needs no spell for the Tree spirit, only for the zombies.
const lcStrikes = (job) => job.data.strikes ?? LC_STRIKES;

function lcPacked(job) {
  return lcMagicLevel() >= 13 && lcStrikes(job).every(({ id, qty }) => invCountById(id) >= qty);
}

function lcHasHeldEntranaExitTele(bot) {
  return !!bot.findHeldTeleportItem("dueling")
    || LC_EXIT_SPELLS.some((key) => bot.canCastSpellbookTeleport(SPELLBOOK_TELEPORTS[key], true));
}

// What to withdraw as the way out of the dungeon, or null when the bank has nothing usable.
function lcExitTeleRequirement(bot) {
  const stock = (id) => bot.bankStock.get(id) ?? 0;
  const ringIds = TELEPORT_JEWELRY.dueling.ids;
  if (ringIds.some((id) => stock(id) > 0))
    return [{ id: ringIds[0], anyOf: ringIds, qty: 1 }];
  for (const key of LC_EXIT_SPELLS) {
    const spell = SPELLBOOK_TELEPORTS[key];
    if (bot.canCastSpellbookTeleport(spell, false) && spell.runes.every((r) => stock(r.id) >= r.qty))
      return spell.runes.map((r) => ({ id: r.id, qty: r.qty }));
  }
  return null;
}

// Without any teleport to bring, the magic door in the dungeon is the way out. It leads to level 32 Wilderness.
function lcCanLeaveDungeon(bot) {
  return lcHasHeldEntranaExitTele(bot) || !lcExitTeleRequirement(bot);
}

async function lcLeaveDungeon(bot) {
  if (bot.findHeldTeleportItem("dueling") && await bot.rubTeleportJewelry("dueling", "duel_arena"))
    return true;
  for (const key of [...LC_EXIT_SPELLS, "camelot"]) {
    if (await bot.castSpellbookTeleport(key))
      return true;
  }
  if (lcHasHeldEntranaExitTele(bot))
    return false; // the cast was interrupted; try again next step
  // No teleport left: the only other exit is the magic door, which leads to the deep Wilderness.
  if (!isWithinTile(LC_MAGIC_DOOR.tile, 3)) {
    bot.status = "Lost City: no teleport left, walking to the magic door";
    await walkNear(new Tile(2873, 9750, 0), 1, false);
    return false;
  }
  const door = findQuestLoc(LC_MAGIC_DOOR);
  if (door) {
    bot.log("Lost City: no teleport left — leaving through the magic door into the Wilderness");
    await interactAny(door, ["Open"]);
    await Execution.delayUntil(() => !lcIsInEntranaDungeon(localTile()), 5000);
  }
  return !lcIsInEntranaDungeon(localTile());
}

async function lcLeaveZanaris(bot) {
  if (!lcIsInZanaris(localTile()))
    return true;
  return await climbTransition(bot, {
    locNames: ["Ladder"],
    direction: "up",
    anchorTile: LC_ZANARIS_LADDER_TILE,
    targetCheck: (t) => !!t && !lcIsInZanaris(t),
    radius: 4,
    label: "Zanaris ladder"
  });
}

// True once the player stands on the mainland, where banks can be reached.
async function lcEnsureMainland(bot) {
  if (lcIsInEntranaDungeon(localTile())) {
    bot.status = "Lost City: leaving Entrana Dungeon";
    await lcLeaveDungeon(bot);
    return false;
  }
  if (isEntranaTile(localTile())) {
    await bot.leaveEntranaIfNeeded(BANKS_2004.draynor.tile);
    return false;
  }
  return await lcLeaveZanaris(bot);
}

const lcHeldAxe = () => Equipment.items().some((i) => i && LC_AXE_IDS.includes(i.id)) || LC_AXE_IDS.some((id) => invCountById(id) > 0);

function lcProgress(job) {
  const has = (id) => invCountById(id) > 0;
  const floor = has(LC_DRAMEN_STAFF_ID) || Equipment.contains("Dramen staff") ? 5 : has(LC_DRAMEN_BRANCH_ID) ? 4 : 1;
  return questProgress(job, LC_JOURNAL_STAGES, floor);
}

function lcResolveStage(bot, job) {
  const status = bot.liveQuestStatusByAioId("lostcity");
  if (isQuestComplete(status))
    return "complete";
  if (status === "not_started")
    return "talk_warrior_start";

  const owned = (id) => invCountById(id) > 0 || (bot.cachedBankOnly.get(id) ?? 0) > 0;
  if (owned(LC_DRAMEN_STAFF_ID) || Equipment.contains("Dramen staff"))
    return "enter_zanaris_shed";
  if (owned(LC_DRAMEN_BRANCH_ID))
    return "carve_dramen_staff";
  // A lost branch or staff means cutting another one, whatever the quest stage.
  return lcProgress(job) >= 2 ? "entrana_dramen_run" : "talk_shamus_tree";
}

// Chops the leprechaun's tree with an axe in hand, then talks to Shamus.
async function lcFindShamus(bot, job) {
  if (ChatDialog.isOpen())
    await advanceQuestDialog(bot, [], { label: "Shamus's tree" }); // "Don't go choppin' down me house, now!"
  const shamusNear = () => Npcs.query().name("Shamus").within(18).nearest();
  if (!shamusNear()) {
    if (!lcHeldAxe()) {
      const prep = await ensureQuestLoadout(bot, {
        required: [{ id: LC_AXE_IDS[0], anyOf: LC_AXE_IDS, qty: 1 }],
        bankTile: BANKS_2004.draynor.tile
      });
      if (prep === "missing_items") {
        bot.log("Lost City: an axe is needed to chop Shamus's tree — none in the bank");
        return "abort_missing_items";
      }
      return "in_progress";
    }
    if (!isWithinTile(LC_SHAMUS_TREE_TILE, 5)) {
      bot.status = "Lost City: walking to Shamus's tree";
      await bot.safeWalkNear(LC_SHAMUS_TREE_TILE, 2, "Shamus's tree");
      return "in_progress";
    }
    const tree = findQuestLoc(LC_SHAMUS_TREE);
    if (!tree) {
      questNoteFailure(bot, job.data, "shamus tree", "Lost City: Shamus's tree");
      return "in_progress";
    }
    bot.status = "Lost City: chopping Shamus's tree";
    await interactAny(tree, ["Chop"]);
    await Execution.delayUntil(() => !!shamusNear() || ChatDialog.isOpen(), 4500);
    return "in_progress";
  }
  const res = await talkThrough(bot, "Shamus", null, [
    /^how does it fit in a shed then/i,
    /^how do i get to zanaris again/i
  ], { label: "Shamus", radius: 14 });
  if (/ship from port sarim|dramen tree on entrana/i.test(res.texts.join(" ")))
    questSetProgress(job, 2);
  else if (res.talked)
    job.journalDirty = true;
  return "in_progress";
}

// Food, knife and a way out; no weapon or armour, or the monk refuses. Returns null when ready to sail.
async function lcPrepForEntrana(bot, job) {
  const exitTele = lcExitTeleRequirement(bot);
  const allowIds = [LC_KNIFE_ID, ...TELEPORT_JEWELRY.dueling.ids,
    ...lcStrikes(job).map(r => r.id), ...(exitTele ?? []).map(r => r.id)];
  if (job.data.entranaPrepped && lcPacked(job) && invCountById(LC_KNIFE_ID) > 0 && lcCanLeaveDungeon(bot) && !questHasAnyGearOrWeapon(false, allowIds))
    return null;

  if (!exitTele)
    bot.log("Lost City: no Ring of dueling or teleport runes owned — will leave the dungeon by the magic door (level 32 Wilderness)");
  // The Strike pack includes the few extra air/fire runes needed for the exit.
  const exit = (exitTele ?? []).filter((r) => !lcStrikes(job).some((s) => s.id === r.id));
  const strip = await questStripGearAtBank(bot, {
    bankTile: BANKS_2004.draynor.tile,
    required: [{ id: LC_KNIFE_ID, qty: 1 }, ...lcStrikes(job), ...exit],
    optionalFood: 18,
    allowRunes: false,
    allowIds,
    label: "Lost City (Entrana strip)"
  });
  if (strip === "missing_items")
    return "abort_missing_items";
  if (strip === "ready")
    job.data.entranaPrepped = true;
  return "in_progress";
}

async function lcSailToEntrana(bot) {
  if (!isWithinTile(LC_MONK_PORT_SARIM, 8)) {
    bot.status = "Lost City: walking to Port Sarim Monk of Entrana";
    await bot.safeWalkNear(LC_MONK_PORT_SARIM, 3, "Port Sarim Monk of Entrana");
    return "in_progress";
  }
  const res = await talkThrough(bot, "Monk of Entrana", LC_MONK_PORT_SARIM, [/^yes, okay, i'?m ready to go/i], { label: "Monk of Entrana" });
  if (/no weapons or armour are permitted/i.test(res.texts.join(" "))) {
    bot.log(`Lost City: the monk refused to sail with: ${[...Inventory.items(), ...Equipment.items()].filter(Boolean).map((i) => i.name).join(", ")}`);
    return "abort";
  }
  if (res.optionsPicked.length > 0)
    await Execution.delayUntil(() => isEntranaTile(localTile()), 15000); // the crossing alone takes 8 seconds
  await bot.disembarkShipIfNeeded();
  return "in_progress";
}

async function lcEnterEntranaDungeon(bot, job) {
  await bot.disembarkShipIfNeeded();
  // After a restart on the island nothing guarantees a way back out of the one-way dungeon.
  if (!lcPacked(job) || !lcCanLeaveDungeon(bot)) {
    bot.status = "Lost City: missing spell supplies or exit, going back for one";
    await bot.leaveEntranaIfNeeded(BANKS_2004.draynor.tile);
    return;
  }
  if (!isWithinTile(LC_CAVE_MONK_TILE, 6)) {
    bot.status = "Lost City: walking to Entrana Dungeon Cave monk";
    await walkNear(LC_CAVE_MONK_TILE, 2, false);
    return;
  }
  // The ladder starts the same conversation as the Cave monk beside it.
  const res = await talkThrough(bot, "Cave monk", LC_CAVE_MONK_TILE, [/risk i will have to take/i], { label: "Cave monk" });
  if (res.optionsPicked.length > 0)
    await Execution.delayUntil(() => lcIsInEntranaDungeon(localTile()), 5000);
  if (lcIsInEntranaDungeon(localTile()))
    questClearFailure(job.data, "cave monk");
  else
    questNoteFailure(bot, job.data, "cave monk", "Lost City: Cave monk");
}

async function lcRetreat(bot, job, why) {
  job.data.retreats = (job.data.retreats ?? 0) + 1;
  bot.log(`Lost City: ${why} — leaving to restock`);
  job.data.entranaPrepped = false;
  await lcLeaveDungeon(bot);
}

async function lcCutDramenBranch(bot, job) {
  if (ChatDialog.isOpen()) {
    const res = await advanceQuestDialog(bot, [], { label: "Dramen tree" });
    if (/tree spirit defeated/i.test(res.texts.join(" ")))
      questSetProgress(job, 3);
    return;
  }
  const spirit = Npcs.query().name("Tree spirit").where((n) => !n.targetsAnotherPlayer()).within(16).nearest();
  const checkingKill = !!job.data.spiritCheckAt && Date.now() - job.data.spiritCheckAt < 10000;
  if (lcProgress(job) < 3 && !spirit && job.data.spiritSeen && !checkingKill) {
    job.data.spiritSeen = false;
    job.data.spiritCheckAt = Date.now();
    job.journalDirty = true;
    await Execution.delayTicks(3);
    return;
  }
  const spell = lcCombatSpell(!lcHeldAxe() && lcProgress(job) < 3, lcMagicLevel(), invCountById, lcTeleportReserve(bot));
  if (!spell && (!lcHeldAxe() || (lcProgress(job) < 3 && !checkingKill))) {
    await lcRetreat(bot, job, "spell supplies exhausted");
    return;
  }
  if (Game.autoRetaliateOn())
    Game.setAutoRetaliate(false);
  if (!lcHeldAxe()) {
    if (await questLootGroundItems(bot, { ids: LC_ZOMBIE_AXE_IDS, anchorTile: LC_ZOMBIE_TILE, radius: 14 }))
      return;
    const fight = await questFightAndLoot(bot, {
      npcNames: ["Zombie"], npcIds: [76],
      anchorTile: LC_ZOMBIE_TILE,
      radius: 14,
      lootIds: LC_ZOMBIE_AXE_IDS,
      useMagicSpell: spell,
      minFoodHp: 0.55,
      retreatHp: 0.25,
      needs: "nothing", label: "Entrana Zombie (for an axe)"
    });
    if (fight === "retreat_low_hp")
      await lcRetreat(bot, job, "against the zombies");
    return;
  }

  const spiritNear = () => Npcs.query().name("Tree spirit").within(16).nearest();
  if (lcProgress(job) < 3 && spirit) {
    job.data.spiritSeen = true;
    const fight = await questSafespotFight(bot, "lostcity", "tree_spirit", {
      npcNames: ["Tree spirit"],
      anchorTile: LC_DRAMEN_TREE_TILE,
      radius: 14,
      minFoodHp: 0.60,
      retreatHp: 0.25,
      needs: "nothing", label: "Tree spirit (lvl 101)"
    }, { spell, strict: true });
    if (fight === "retreat_low_hp")
      await lcRetreat(bot, job, "against the Tree spirit");
    else if (!spiritNear()) {
      job.data.spiritCheckAt = Date.now();
      job.journalDirty = true;
    }
    return;
  }
  if (lcProgress(job) < 3 && checkingKill) {
    await Execution.delayTicks(2);
    return;
  }

  if (!isWithinTile(LC_DRAMEN_TREE_TILE, 5)) {
    bot.status = "Lost City: walking to Dramen tree";
    await walkNear(LC_DRAMEN_TREE_TILE, 2, false);
    return;
  }
  const bite = invFree() === 0 ? bot.heldFood() : null;
  if (bite) {
    await bite.interact("Eat"); // the branch needs a free slot
    await Execution.delayTicks(3);
  }
  const dramenTree = findQuestLoc(LC_DRAMEN_TREE);
  if (!dramenTree) {
    questNoteFailure(bot, job.data, "dramen tree", "Lost City: Dramen tree");
    return;
  }
  if (lcProgress(job) < 3 && !await questFitForFight(bot, { food: 3, weapon: false })) { // the first cut calls the Tree spirit
    await lcRetreat(bot, job, "too little food for the Tree spirit");
    return;
  }
  const beforeBranch = invCountById(LC_DRAMEN_BRANCH_ID);
  bot.status = "Lost City: chopping Dramen tree";
  await interactAny(dramenTree, ["Chop down"]);
  await Execution.delayUntil(() => invCountById(LC_DRAMEN_BRANCH_ID) > beforeBranch || !!spiritNear() || ChatDialog.isOpen(), 6000);
  if (invCountById(LC_DRAMEN_BRANCH_ID) > beforeBranch)
    questSetProgress(job, 4);
  else if (/ominous aura/i.test(ChatDialog.texts().join(" ")))
    questSetProgress(job, 1); // Shamus has not explained the staff yet
}

// To the Dramen tree and back with a branch.
async function lcEntranaRun(bot, job) {
  if (lcIsInEntranaDungeon(localTile())) {
    await lcCutDramenBranch(bot, job);
    return "in_progress";
  }
  if (isEntranaTile(localTile())) {
    await lcEnterEntranaDungeon(bot, job);
    return "in_progress";
  }
  if (!await lcLeaveZanaris(bot))
    return "in_progress";
  return await lcPrepForEntrana(bot, job) ?? await lcSailToEntrana(bot);
}

async function lcCarveStaff(bot, job) {
  const knife = Inventory.items().find((i) => i && i.id === LC_KNIFE_ID);
  const branch = Inventory.items().find((i) => i && i.id === LC_DRAMEN_BRANCH_ID);
  if (knife && branch) {
    bot.status = "Lost City: carving Dramen staff";
    await knife.useOn(branch);
    await Execution.delayUntil(() => invCountById(LC_DRAMEN_STAFF_ID) > 0, 4000);
    if (invCountById(LC_DRAMEN_STAFF_ID) > 0)
      questSetProgress(job, 5);
    return "in_progress";
  }
  if (!await lcEnsureMainland(bot))
    return "in_progress";
  const prep = await ensureQuestLoadout(bot, {
    required: [{ id: LC_KNIFE_ID, qty: 1 }, { id: LC_DRAMEN_BRANCH_ID, qty: 1 }],
    bankTile: BANKS_2004.draynor.tile
  });
  return prep === "missing_items" ? "abort_missing_items" : "in_progress";
}

async function lcFinish(bot) {
  if (bot.safespot?.key === "lostcity:tree_spirit")
    bot.safespot = null;
  if (!Game.autoRetaliateOn())
    Game.setAutoRetaliate(true);
  for (let i = 0; i < 6; i++) {
    if (lcIsInEntranaDungeon(localTile()) ? await lcLeaveDungeon(bot) : await lcLeaveZanaris(bot))
      break;
  }
}

export const LOST_CITY_QUEST = {
  aioId: "lostcity",
  name: "Lost City",
  allowCrossWwm: false,
  side: "east",
  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";

    const stage = lcResolveStage(bot, job);
    job.stage = stage;
    if (stage === "complete")
      return "complete";

    if (stage === "talk_warrior_start") {
      if (lcMagicLevel() < 13)
        return "abort_not_ready";
      if (!LC_STRIKES.every(({ id, qty }) => (bot.bankStock.get(id) ?? 0) >= qty))
        return "abort_missing_items";
      const res = await talkThrough(bot, "Warrior", LC_WARRIOR_TILE, [
        /^what are you camped here for/i,
        /^who'?s zanaris/i,
        /^if it'?s hidden how are you planning/i,
        /^looks like you don'?t know either/i
      ], { label: "Warrior (Lumbridge Swamp)" });
      if (res.optionsPicked.some((o) => /don'?t know either/i.test(o)))
        questSetProgress(job, 1);
      else if (res.talked)
        job.journalDirty = true;
      return "in_progress";
    }

    if (stage === "talk_shamus_tree") {
      if (!await lcEnsureMainland(bot))
        return "in_progress";
      return await lcFindShamus(bot, job);
    }

    if (stage === "entrana_dramen_run") {
      if (!lcIsInEntranaDungeon(localTile()) && !isEntranaTile(localTile()) && lcMagicLevel() < 13)
        return "abort_not_ready";
      return await lcEntranaRun(bot, job);
    }

    if (stage === "carve_dramen_staff") {
      return await lcCarveStaff(bot, job);
    }

    if (stage === "enter_zanaris_shed") {
      if (!await lcEnsureMainland(bot))
        return "in_progress";
      if (!Equipment.contains("Dramen staff")) {
        if (invCountById(LC_DRAMEN_STAFF_ID) === 0) {
          const prep = await ensureQuestLoadout(bot, { required: [{ id: LC_DRAMEN_STAFF_ID, qty: 1 }], bankTile: BANKS_2004.draynor.tile });
          return prep === "missing_items" ? "abort_missing_items" : "in_progress";
        }
        await Equipment.equip("Dramen staff");
        await Execution.delayTicks(2);
        return "in_progress";
      }
      if (!isWithinTile(LC_SHED_OUTSIDE_TILE, 1)) {
        bot.status = "Lost City: walking to Lumbridge Swamp Zanaris shed";
        await bot.safeWalkNear(LC_SHED_OUTSIDE_TILE, 1, "Zanaris shed");
        return "in_progress";
      }
      const door = findQuestLoc(LC_SHED_DOOR);
      if (door) {
        bot.status = "Lost City: entering the Zanaris shed";
        await interactAny(door, ["Open"]);
        await Execution.delayUntil(() => lcIsInZanaris(localTile()), 6000);
      }
      if (!lcIsInZanaris(localTile()))
        questNoteFailure(bot, job.data, "shed door", "Lost City: Zanaris shed door");
      job.journalDirty = true;
      return "in_progress";
    }

    return "in_progress";
  },

  // Nobody walks out of the dungeon: also after a restart in there, for whoever came for another staff.
  isCommitted: (t) => lcIsInEntranaDungeon(t),
  leaveAfterwards: true,
  onFinish: lcFinish
};

// ---- Another Dramen staff ------------------------------------------------------------------------------
// It is not traded and is the first thing lost at death. The tree gives another branch for the asking: the Tree spirit does
// not come back, but the axe still comes from the zombies, because the monk lets nobody on board with one.
const LC_NEW_STAFF_CASTS = 90;
const LC_NEW_STAFF_FOOD = 10;
const LC_NEW_STAFF_TRIES = 3;
const LC_NEW_STAFF_STRIKES = dsStrikePack(LC_NEW_STAFF_CASTS).map(({ id, qty }) => ({ id, qty: id === LC_MIND_RUNE_ID ? qty : qty + 10 })); // 10 for the teleport out

export const DRAMEN_STAFF_QUEST = {
  aioId: "dramenstaff",
  name: "another Dramen staff",
  allowCrossWwm: false,
  side: "east",
  isCommitted: (t) => lcIsInEntranaDungeon(t),
  // Not in the quest tab. "not_started" also keeps the runner from looking for a journal.
  ownStatus: (bot) => (bot.hasDramenStaff() && !lcIsInEntranaDungeon(localTile()) && !isEntranaTile(localTile()) ? "complete" : "not_started"),

  async step(bot, job) {
    if (await sustainQuestHp(bot))
      return "in_progress";
    job.data.progress ??= 3; // the Tree spirit is dead
    job.data.strikes ??= LC_NEW_STAFF_STRIKES;
    if (bot.hasDramenStaff()) {
      job.stage = "back_with_the_staff";
      return await lcEnsureMainland(bot) ? "complete" : "in_progress";
    }
    if (invCountById(LC_DRAMEN_BRANCH_ID) > 0 || (bot.cachedBankOnly.get(LC_DRAMEN_BRANCH_ID) ?? 0) > 0) {
      job.stage = "carve_dramen_staff";
      return await lcCarveStaff(bot, job);
    }
    job.stage = "entrana_dramen_run";
    if (job.data.retreats > 0 && !lcIsInEntranaDungeon(localTile()))
      return "abort_not_ready"; // the next try starts from the bank
    return await lcEntranaRun(bot, job);
  },

  onFinish: lcFinish
};

export const dramenStaffMethods = {
  // Is there anything to do in Zanaris that waits for a staff? So far that is the cosmic altar.
  wantsZanaris() {
    const altar = RC_ALTARS.cosmic;
    const level = Skills.level("runecraft");
    return !this.isSkillDisabled("runecraft") && this.hasRuneMysteries() && level >= altar.level
      && (this.bankStock.get(altar.talismanId) ?? 0) > 0 && (level < RC_ALTARS.nature.level || this.needsCosmicRestock());
  },

  // What it still lacks for the trip, as text, or "".
  dramenStaffShortfall() {
    const stock = (id) => this.bankStock.get(id) ?? 0;
    const missing = (rows) => rows.filter(({ id, qty }) => stock(id) < qty).map(({ id, qty }) => `${qty} x ${itemName(id)}`);
    if (stock(LC_DRAMEN_BRANCH_ID) > 0)
      return missing([{ id: LC_KNIFE_ID, qty: 1 }]).join(", ");
    const short = missing([{ id: LC_KNIFE_ID, qty: 1 }, ...LC_NEW_STAFF_STRIKES]);
    if (!lcExitTeleRequirement(this)) // without one the only way out is the deep Wilderness
      short.push("a Ring of dueling or runes to teleport out");
    if (this.foodCount() < LC_NEW_STAFF_FOOD)
      short.push(`${LC_NEW_STAFF_FOOD} food`);
    return short.join(", ");
  },

  pickDramenStaffPlan() {
    if (!this.settings.bool("autoUtilities", true) || !this.hasAuditedBankOnce || !this.hasLostCity())
      return null;
    if (this.hasDramenStaff())
      this.dramenStaffSaid = ""; // the next loss is news again
    if (this.hasDramenStaff() || !this.wantsZanaris())
      return null;
    const say = (text) => {
      if (this.dramenStaffSaid !== text)
        this.log(`Dramen staff lost: ${text}`);
      this.dramenStaffSaid = text;
      return null;
    };
    const { aioId } = DRAMEN_STAFF_QUEST;
    if ((this.nativeQuestFails.get(aioId) ?? 0) >= LC_NEW_STAFF_TRIES)
      return say(`${LC_NEW_STAFF_TRIES} tries for another one failed - doing without Zanaris`);
    if (this.isNativeQuestHeld(aioId) || lcMagicLevel() < 13 || Skills.level("woodcutting") < 36 || Skills.level("crafting") < 31)
      return null;
    const short = this.dramenStaffShortfall();
    if (short)
      return say(`another one from Entrana waits for ${short}`);
    if (this.questFightShortfall({ aioId, gear: false }) || !this.canTravelTo(LC_MONK_PORT_SARIM)) // more food and levels after a death
      return null;
    say("getting another one from Entrana");
    return { aioId };
  }
};
