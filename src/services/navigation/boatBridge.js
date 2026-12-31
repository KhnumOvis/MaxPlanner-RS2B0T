// src/services/navigation/boatBridge.js: Hardened 28/28 Karamja Softlock Recovery + Multi-Candidate Drop & General Store Fallback
import { ChatDialog, Execution, Game, Inventory, Locs, Npcs, Shop, Skills, Tile } from "@rs2b0t/api";
import { bankCoins, canReachTile, driveChatDialog, interactAny, invCoins, invCount, invCountById, invFree, isEntranaTile, isGnomeStrongholdTile, isHeroesBasementTile, isInWhiteWolfPass, isKaramjaTile, isMountainTunnelTile, isSameSideOfMountain, isWithinTile, isZanarisTile, localTile, mountainSideOfTile, planarDist, safeDepositAllExcept, safeWithdrawByName, setWwmWalkBlocked, walkNear, rethrowStop } from "../../core/abiHelpers.js";
import { MARKET_BASELINE } from "../../data/combat.js";
import { COINS_ID, TOOL_NAME_RE, lcName } from "../../data/items.js";
import { ALL_TELE_JEWELRY_IDS, BRIMHAVEN_AGILITY, RC_ALTARS, TRADING_HUB_NAME, TRADING_HUB_TILE } from "../../data/world.js";

var PORT_SARIM_KARAMJA_DOCK_TILE = new Tile(3027, 3218, 0);
export var MUSA_POINT_DOCK_TILE = new Tile(2954, 3146, 0);
var LUTHAS_TILE = new Tile(2938, 3154, 0);
var BANANA_CRATE_TILE = new Tile(2943, 3151, 0);
var KARAMJA_GEN_STORE_TILE = new Tile(2948, 3146, 0);
var BANANA_CRATE_ID = 2072;
// In 2004scape (r289), Karamja banana trees are named "Tree" (not "Banana Tree") with Pickable IDs 2073-2077 and empty ID 2078!
var BANANA_TREE_PICKABLE_IDS = new Set([2073, 2074, 2075, 2076, 2077]);
var BANANA_TREE_EMPTY_ID = 2078;
var BANANA_PLANTATION_TILES = [
  new Tile(2915, 3162, 0),
  new Tile(2925, 3162, 0),
  new Tile(2913, 3172, 0),
  new Tile(2924, 3171, 0)
];
var BANANA_ID = 1963;
var BOAT_FARE_ONE_WAY = 30;
var BOAT_FARE_BRIDGE = 60;
var BOAT_FARE_BRIDGE_BUFFER = 90;
export const WOLF_SAFE_LEVEL = 77;
// Man/Woman spawns, checked against the 289 server.
var BOAT_THIEVE_MEN_SPOTS = {
  east: [
    { label: "Lumbridge Men", tile: new Tile(3220, 3219, 0) },
    { label: "Edgeville Men", tile: new Tile(3097, 3510, 0) },
    { label: "Port Sarim Men", tile: new Tile(3014, 3237, 0) }
  ],
  west: [
    { label: "Seers Men", tile: new Tile(2694, 3494, 0) },
    { label: "Ardougne Men", tile: new Tile(2647, 3357, 0) }, // the house at 2613, 3317 cannot be entered
    { label: "Ardougne South-west Men", tile: new Tile(2621, 3293, 0) },
    { label: "Catherby Men", tile: new Tile(2804, 3430, 0) }
  ]
};
var FARE_NO_TARGET_MS = 60000;
var FARE_NO_GAIN_MS = 4 * 60000;
var FARE_REST_MAX_MS = 25 * 60000;
var FARE_SPOT_DEATHS = 2;
var FARE_RETRY_MS = 15 * 60000;
var FARE_WALK_FAILS = 3;
// Jewelry that leaves Karamja for the given side. Landing on the other side means sailing straight back to Karamja.
var KARAMJA_EXIT_TELES = {
  west: [["dueling", "castle_wars"]],
  east: [["glory", "draynor"], ["glory", "edgeville"], ["dueling", "duel_arena"], ["games", "burthorpe"]]
};
var CRATE_CONTENTS_RE = /crate has (\d+) bananas? inside/i;
var KARAMJA_NO_PROGRESS_MS = 12 * 60000;
var SHIPS = {
  sarim: { sailors: ["Captain Tobias", "Seaman Lorris", "Seaman Thresnor"], dock: PORT_SARIM_KARAMJA_DOCK_TILE, label: "Port Sarim -> Musa Point" },
  ardougne: { sailors: ["Captain Barnaby"], dock: BRIMHAVEN_AGILITY.ardyDockTile, label: "Ardougne -> Brimhaven" }
};

function freshKaramjaFare() {
  return { hired: false, packed: 0, counted: false, crateFull: false, crateFails: 0, luthasFails: 0, treeIdx: 0, treeMisses: 0, loggedTreeDiag: false, loggedCrateDiag: false };
}

export const boatBridgeMethods = {
  // If stranded on a ship upper deck (plane 1) next to a Gangplank, cross it immediately!
  async disembarkShipIfNeeded() {
    const here = localTile();
    if (!here || (here.level ?? 0) !== 1)
      return false;
    const plank = Locs.query().name("Gangplank").within(14).nearest();
    if (!plank)
      return false;
    this.status = "crossing Gangplank to disembark ship";
    this.log(`disembarking ship via Gangplank @ (${here.x}, ${here.z}, ${here.level})`);
    if (await interactAny(plank, ["Cross", "Walk-across"])) {
      await Execution.delayUntil(() => (localTile()?.level ?? 1) === 0, 5000);
      await Execution.delayTicks(1);
      return (localTile()?.level ?? 1) === 0;
    }
    return false;
  },

  // Safely sail or teleport off Karamja when heading to a mainland destination
  async leaveKaramjaIfNeeded(destTile) {
    let here = localTile();
    if (!here || !isKaramjaTile(here) || (destTile && isKaramjaTile(destTile)))
      return true;

    await this.disembarkShipIfNeeded();
    here = localTile();
    if (!here || !isKaramjaTile(here))
      return true;

    // 1a. Prefer held Standard Spellbook teleport (e.g., Camelot / Varrock / Falador / Lumbridge) off Karamja!
    const heldSpell = this.bestSpellbookTeleportFor(destTile ?? TRADING_HUB_TILE, true);
    if (heldSpell && await this.castSpellbookTeleport(heldSpell.spellKey))
      return true;

    // 1b. Prefer held teleport jewelry to leave Karamja immediately
    if (this.settings.bool("useTeleports", true)) {
      for (const [fam, dKey] of KARAMJA_EXIT_TELES[mountainSideOfTile(destTile) ?? "east"]) {
        if (this.findHeldTeleportItem(fam) && await this.rubTeleportJewelry(fam, dKey))
          return true;
      }
    }

    // 2. Ship departure via Customs officer (30gp):
    //    West destination ALWAYS uses Brimhaven -> Ardougne; East destination ALWAYS uses Musa Point -> Port Sarim!
    if (invCoins() < BOAT_FARE_ONE_WAY) {
      const fareState = await this.ensureBoatFareCoins(BOAT_FARE_ONE_WAY, false);
      if (fareState !== "ready")
        return false;
    }
    if (Skills.hpFraction() < 0.65) {
      const bite = this.heldFood();
      if (bite) {
        await bite.interact("Eat");
        await Execution.delayTicks(2);
      }
    }
    const wantWest = destTile ? mountainSideOfTile(destTile) === "west" : (planarDist(here, BRIMHAVEN_AGILITY.brimhavenDockTile) <= planarDist(here, MUSA_POINT_DOCK_TILE));
    const useBrimhaven = !!wantWest;
    const dockTile = useBrimhaven ? BRIMHAVEN_AGILITY.brimhavenDockTile : MUSA_POINT_DOCK_TILE;
    const dockLabel = useBrimhaven ? "Brimhaven dock" : "Musa Point dock";

    if (!isWithinTile(dockTile, 8)) {
      this.status = `walking across Karamja to ${dockLabel}`;
      await walkNear(dockTile, 3);
      return false;
    }
    const officer = Npcs.query().name("Customs officer").within(12).nearest();
    if (!officer) {
      await Execution.delayTicks(3);
      return false;
    }
    this.status = `sailing off Karamja via ${dockLabel} (${BOAT_FARE_ONE_WAY}gp)`;
    await interactAny(officer, ["Talk-to"]);
    await Execution.delayUntil(() => !isKaramjaTile(localTile()) || ChatDialog.isOpen(), 5000);
    // Being searched takes nine pages, more than the ten steps this used to allow with a slow page in between.
    await driveChatDialog([/journey on this ship/i, /search away/i, /^ok\b/i], { maxSteps: 24, stopWhen: () => !isKaramjaTile(localTile()) });
    await Execution.delayUntil(() => !isKaramjaTile(localTile()), 8000);
    await this.disembarkShipIfNeeded();
    return !isKaramjaTile(localTile());
  },

  // Gather boat fare (30gp one-way, or 60gp minimum w/ 90gp buffer for 2-leg bridge):
  // Withdraw from nearest same-side bank first (freeing a slot if pack is 28/28), else Luthas on Karamja or Men/Women on mainland!
  // Returns "ready" | "in_progress" | "failed"
  async ensureBoatFareCoins(neededGp = BOAT_FARE_BRIDGE, allowBankWithdraw = true, preferredBufferGp = neededGp) {
    const targetBuffer = Math.max(neededGp, preferredBufferGp);
    const here = localTile();
    if (!here)
      return "in_progress";
    const onKaramja = isKaramjaTile(here);

    // Ready immediately if we already hold at least neededGp AND either we already meet the buffer or bank can't top us up
    const cachedBankGp = this.cachedBankOnly.get(COINS_ID) ?? 0;
    const canTopUpBuffer = allowBankWithdraw && !onKaramja && targetBuffer > neededGp
      && (!this.hasAuditedBankOnce || (cachedBankGp + invCoins() >= targetBuffer));
    if (invCoins() >= targetBuffer || (invCoins() >= neededGp && !canTopUpBuffer)) {
      this.fareRequest = null;
      this.fareRun = null;
      return "ready";
    }

    // 1. Try nearest same-region bank if bank has enough GP (withdraw full 60-90gp buffer + up to 4 cooked food)
    // or at least part of it: ten coins save three or four pickpockets.
    const bankMightHaveIt = !this.hasAuditedBankOnce || cachedBankGp >= Math.min(10, neededGp - invCoins());
    if (allowBankWithdraw && !onKaramja && bankMightHaveIt) {
      const localBank = this.resolveNearestBank(true);
      if (localBank) {
        if (!isWithinTile(localBank.tile, 6)) {
          this.status = `boat fare: walking to ${localBank.name} for ${targetBuffer}gp`;
          await walkNear(localBank.tile, 2, this.settings.bool("useTeleports", true));
          return "in_progress";
        }
        if (!await this.openBankReady()) {
          await Execution.delayTicks(3);
          return "in_progress";
        }

        // Guarantee at least 1 free inventory slot for Coins when pack is 28/28 with 0gp held
        if (invFree() === 0 && invCoins() === 0) {
          await safeDepositAllExcept(this.keepNamesInPack(true));
          if (invFree() === 0 && invCoins() === 0)
            await safeDepositAllExcept(["Coins"]);
        }

        const inBank = bankCoins();
        const goalGp = (inBank + invCoins() >= targetBuffer) ? targetBuffer : neededGp;
        const deficit = Math.max(0, goalGp - invCoins());
        if (deficit > 0 && inBank > 0) {
          await safeWithdrawByName("Coins", Math.min(deficit, inBank));
          // Verify withdrawal actually reached neededGp; retry once if bank hiccuped
          if (invCoins() < neededGp && bankCoins() > 0) {
            const retryDeficit = Math.max(0, goalGp - invCoins());
            if (retryDeficit > 0)
              await safeWithdrawByName("Coins", Math.min(retryDeficit, bankCoins()));
          }
        }

        // Take up to 4 cooked food if available so low-level accounts cross northern Karamja safely
        await this.withdrawFood(Math.max(0, 4 - this.foodInPack()));
        await this.closeBankAndSync();
        if (invCoins() >= neededGp) {
          this.log(`boat fare: holding ${invCoins()}gp (min ${neededGp}gp, buffer ${targetBuffer}gp) after ${localBank.name}`);
          return "ready";
        }
      }
    }

    // 2. Stranded on Karamja without 30gp -> Musa Point has NO pickpocketable Men!
    //    Use Luthas's Banana Crate job (10 bananas = 30gp, classic anti-softlock) with Karamja General Store fallback.
    if (onKaramja) {
      return await this.earnKaramjaBoatFare(neededGp);
    }

    // 3. The bank cannot pay for it: pickpocket the rest.
    return await this.thieveBoatFare(neededGp);
  },

  // Pickpockets the missing coins on the mainland. Leaves a place that has nobody to rob, brings nothing in or has
  // killed us twice; when every place has failed it asks for the fare (`fareRequest`) and pauses for 15 minutes.
  // Returns "ready" | "in_progress" | "failed"
  async thieveBoatFare(neededGp) {
    const now = Date.now();
    const here = localTile();
    const side = mountainSideOfTile(here);
    if (this.fareRequest?.side === side && now - this.fareRequest.at < FARE_RETRY_MS) {
      this.status = `boat fare: nothing worked, next try in ${Math.ceil((FARE_RETRY_MS - (now - this.fareRequest.at)) / 60000)} min`;
      await Execution.delayTicks(5);
      return "failed";
    }
    if (!this.fareRun || this.fareRun.side !== side || now - this.fareRun.lastTick > 600000)
      this.fareRun = { side, spot: null, tried: new Set, coins: invCoins(), restSince: 0, walkFails: 0 };
    const run = this.fareRun;
    run.lastTick = now;

    if (Skills.hpFraction() < 0.55) {
      const bite = this.heldFood();
      if (bite) {
        await bite.interact("Eat");
        await Execution.delayTicks(3);
        return "in_progress";
      }
      run.restSince ||= now;
    }
    if (run.restSince) {
      if (Skills.hpFraction() >= 0.8) {
        run.restSince = 0;
      } else if (!Game.inCombat()) {
        if (this.foodCount() > 0 && !run.fetchedFood && this.resolveNearestBank(true)) {
          await this.fetchFareFood(run);
          return "in_progress";
        }
        if (now - run.restSince > FARE_REST_MAX_MS)
          return this.requestBoatFare(neededGp, side, "too weak and no food");
        this.status = `boat fare: resting before pickpocketing (${invCoins()}/${neededGp}gp)`;
        run.gainAt = run.seenAt = now;
        // Standing still on purpose: keep the watchdog and the quest stall timer from ending the job.
        this.wd.at = now;
        this.noteObservedProgress(`fare-rest:${Skills.effective?.("hitpoints") ?? Math.round(Skills.hpFraction() * 100)}`);
        if (this.activeJob?.lastProgressAt)
          this.activeJob.lastProgressAt = now;
        await Execution.delayTicks(5);
        return "in_progress";
      }
    }
    // Stolen coins need a slot: a bank is kinder than eating or dropping something.
    if (invFree() === 0 && invCoins() === 0 && !run.bankedPack && this.resolveNearestBank(true)) {
      this.status = "boat fare: banking the full pack";
      if (await this.goToOpenBank()) {
        run.bankedPack = true;
        await safeDepositAllExcept(this.keepNamesInPack(true));
        if (invFree() === 0)
          await safeDepositAllExcept(["Coins"]);
        await this.closeBankAndSync();
      } else if (++run.walkFails >= FARE_WALK_FAILS) {
        run.bankedPack = true;
        run.walkFails = 0;
      }
      return "in_progress";
    }
    if (invFree() === 0 && invCoins() === 0 && await this.freeEmergencyBoatFareSlot("boat fare pickpocket", false))
      return "in_progress";

    if (!run.spot) {
      run.spot = this.pickFareSpot(run, neededGp, side);
      if (!run.spot)
        return this.requestBoatFare(neededGp, side, `no luck at ${[...run.tried].join(", ")}`);
      Object.assign(run, { since: now, gainAt: now, seenAt: now, coins: invCoins(), walkFails: 0 });
      this.log(`boat fare: pickpocketing ${run.spot.label} for ${neededGp - invCoins()}gp`);
    }
    const spot = run.spot;
    if (invCoins() !== run.coins) {
      if (invCoins() > run.coins)
        run.gainAt = now;
      run.coins = invCoins();
    }
    if (this.combat.deaths.filter((t) => t > run.since).length >= FARE_SPOT_DEATHS)
      return this.leaveFareSpot(run, "died there twice");

    if (!isWithinTile(spot.tile, 10)) {
      this.status = `boat fare (${invCoins()}/${neededGp}gp): walking to ${spot.label}`;
      // A walk that ends where it began: a locked house or a gate we cannot pay for.
      run.walkFails = await walkNear(spot.tile, 3) || planarDist(here, localTile()) > 3 ? 0 : run.walkFails + 1;
      if (run.walkFails >= FARE_WALK_FAILS || (now - run.since > 10 * 60000 && now - run.gainAt > 10 * 60000))
        return this.leaveFareSpot(run, "could not get there");
      if (isWithinTile(spot.tile, 10))
        run.gainAt = run.seenAt = Date.now();
      return "in_progress";
    }
    if (now - run.gainAt > FARE_NO_GAIN_MS)
      return this.leaveFareSpot(run, "no coins in 4 minutes");
    const target = Npcs.query().name(...spot.npcs).action("Pickpocket").withinOf(spot.tile, 16).nearest();
    if (!target) {
      this.status = `boat fare (${invCoins()}/${neededGp}gp): looking for someone at ${spot.label}`;
      await Execution.delayTicks(3);
      return now - run.seenAt > FARE_NO_TARGET_MS ? this.leaveFareSpot(run, "nobody there") : "in_progress";
    }
    run.seenAt = now;
    if (!canReachTile(target.tile())) {
      this.status = `boat fare: walking up to ${target.name}`;
      await walkNear(target.tile(), 1);
      return "in_progress";
    }
    this.status = `boat fare: pickpocketing ${target.name} (${invCoins()}/${neededGp}gp)`;
    const beforeGp = invCoins();
    if (await interactAny(target, ["Pickpocket"]))
      await Execution.delayUntil(() => invCoins() > beforeGp || Game.inCombat(), 2200);
    else
      await Execution.delayTicks(2);
    return invCoins() >= neededGp ? "ready" : "in_progress";
  },

  // The best target for this account, else the nearest Men and Women we have not given up on.
  pickFareSpot(run, neededGp, side) {
    const here = localTile();
    const best = this.pickCoinTarget({ near: here, neededGp: neededGp - invCoins(), avoid: [...run.tried] });
    if (best && mountainSideOfTile(best.tile) === side)
      return { npcs: best.npcs, tile: best.tile, label: best.label };
    const next = BOAT_THIEVE_MEN_SPOTS[side]
      .filter((s) => !run.tried.has(s.label))
      .sort((a, b) => planarDist(here, a.tile) - planarDist(here, b.tile))[0];
    return next ? { npcs: ["Man", "Woman"], ...next } : null;
  },

  leaveFareSpot(run, why) {
    this.log(`boat fare: leaving ${run.spot.label} - ${why}`);
    run.tried.add(run.spot.label);
    run.spot = null;
    return "in_progress";
  },

  async fetchFareFood(run) {
    this.status = "boat fare: fetching food from the bank";
    if (!await this.goToOpenBank())
      return;
    run.fetchedFood = true;
    await this.withdrawFood(6);
    await this.closeBankAndSync();
  },

  // Nothing worked: leaves a note for the Quartermaster and stops trying for a while.
  requestBoatFare(neededGp, side, why) {
    this.fareRequest = { gp: neededGp - invCoins(), had: invCoins(), side, at: Date.now() };
    this.fareRun = null;
    this.log(`boat fare: cannot raise ${neededGp}gp on the ${side} side (${why}) - asking for it, next try in 15 min`);
    return "failed";
  },

  hearKaramjaFare(text) {
    const kf = this.karamjaFare;
    if (!kf || !text)
      return;
    const inside = CRATE_CONTENTS_RE.exec(text)?.[1];
    if (inside) {
      kf.packed = Number(inside);
      kf.counted = true;
    }
    if (/crate is completely empty|no bananas to cover it/i.test(text)) {
      kf.packed = 0;
      kf.counted = true;
    }
    if (/crate is (?:already )?full/i.test(text)) {
      kf.crateFull = true;
      kf.packed = 10;
      kf.counted = true;
    }
    if (/why would i want to do that/i.test(text))
      kf.hired = false; // the crate only takes bananas from someone Luthas employs
    if (/luthas hands you/i.test(text))
      Object.assign(kf, freshKaramjaFare(), { counted: true });
  },

  // Find a pickable banana tree in Musa Point plantation:
  // Supports both "Pick" and "Search" (2004scape r289 Banana Tree IDs 2073-2077; skips empty ID 2078).
  findPickableBananaTree(originTile) {
    const isBananaTreeCandidate = (l, requireReachable) => {
      if (!l || l.id === BANANA_TREE_EMPTY_ID)
        return false;
      const acts = l.actions();
      const hasHarvestOp = acts.some((a) => /^(?:pick|search)\b/i.test(String(a ?? "").trim()));
      const nm = String(l.name ?? "").trim();
      const idMatch = BANANA_TREE_PICKABLE_IDS.has(l.id);
      const nameMatch = /banana/i.test(nm) || (hasHarvestOp && /^tree$/i.test(nm));
      if (!idMatch && !nameMatch)
        return false;
      if (acts.length > 0 && !hasHarvestOp)
        return false;
      if (requireReachable) {
        const lt = l.tile();
        if (lt && !canReachTile(lt))
          return false;
      }
      return true;
    };

    for (const reqReach of [true, false]) {
      if (originTile) {
        try {
          const hit = Locs.query().withinOf(originTile, 16).where((l) => isBananaTreeCandidate(l, reqReach)).nearest();
          if (hit)
            return hit;
        } catch (err) { this.recordError("boatBridge:findPickableBananaTree", err); }
      }
      try {
        const hit = Locs.query().within(22).where((l) => isBananaTreeCandidate(l, reqReach)).nearest();
        if (hit)
          return hit;
      } catch (err) { this.recordError("boatBridge:findPickableBananaTree", err); }
    }
    return null;
  },

  // Pick up to `wantTotal` bananas from Musa Point plantation trees (re-queries loc on each pick because ID changes 2073->2074->...->2078!)
  async pickKaramjaBananasStep(kf, neededGp, wantTotal, progressTag = "") {
    const countBananas = () => Math.max(invCountById(BANANA_ID), invCount("Banana"));
    const idx = (kf.treeIdx ?? 0) % BANANA_PLANTATION_TILES.length;
    const plantTile = BANANA_PLANTATION_TILES[idx];

    if (!isWithinTile(plantTile, 5)) {
      this.status = `Karamja fare (${invCoins()}/${neededGp}gp): walking to plantation spot ${idx + 1}/${BANANA_PLANTATION_TILES.length}`;
      await walkNear(plantTile, 2);
      return "in_progress";
    }

    let tree = this.findPickableBananaTree(plantTile);
    if (!tree) {
      kf.treeMisses = (kf.treeMisses ?? 0) + 1;
      kf.treeIdx = (idx + 1) % BANANA_PLANTATION_TILES.length;
      this.status = `Karamja fare (${invCoins()}/${neededGp}gp): no pickable banana tree at spot ${idx + 1} (miss ${kf.treeMisses})`;
      if (!kf.loggedTreeDiag) {
        kf.loggedTreeDiag = true;
        try {
          const sample = (Locs.query().within(12).results())
            .filter((l) => l && l.name)
            .slice(0, 12)
            .map((l) => `${l.id}:${l.name}[${l.actions().join("/")}]`)
            .join(", ");
          this.log(`Karamja fare diag @ (${localTile()?.x},${localTile()?.z}): nearby locs = ${sample || "none"}`);
        } catch (err) { this.recordError("boatBridge:pickKaramjaBananasStep", err); }
      }
      if (kf.treeMisses >= 6) {
        kf.treeMisses = 0;
      }
      await Execution.delayTicks(2);
      return "in_progress";
    }

    kf.treeMisses = 0;
    let pickedAny = false;
    for (let k = 0; k < 5 && countBananas() < wantTotal && invFree() > 0; k++) {
      // Re-query the tree after each pick because picking decrements its object ID (2073 -> 2074 -> 2075 -> 2076 -> 2077 -> 2078)!
      if (k > 0) {
        tree = this.findPickableBananaTree(plantTile);
        if (!tree)
          break;
      }
      let ops = [];
      try {
        ops = tree.actions().filter((a) => /^(?:pick|search)\b/i.test(String(a ?? "").trim()));
      } catch (err) { this.recordError("boatBridge:pickKaramjaBananasStep", err); }
      if (ops.length === 0)
        ops = ["Pick", "Search", "Pick-banana", "Pick banana"];

      const before = countBananas();
      this.status = `Karamja fare (${invCoins()}/${neededGp}gp): picking bananas (${before}/${wantTotal}${progressTag})`;
      if (!await interactAny(tree, ops))
        break;
      await Execution.delayUntil(() => countBananas() > before, 2500);
      if (countBananas() <= before)
        break;
      pickedAny = true;
      await Execution.delayTicks(1);
    }

    if (!pickedAny) {
      kf.treeIdx = (idx + 1) % BANANA_PLANTATION_TILES.length;
      kf.treeMisses = (kf.treeMisses ?? 0) + 1;
    }
    return "in_progress";
  },

  // Tiered anti-softlock slot opener when pack is 28/28 and cannot pick bananas or receive boat-fare Coins!
  // Priority: 1) Eat food -> 2) Bury cheap bones -> 3) Equip into empty slot -> 4) Drop junk -> 5) Drop cheapest single gatherable -> 6) Last-resort cheapest single non-coin item.
  async freeEmergencyBoatFareSlot(contextLabel = "Karamja fare", allowEatBanana = false) {
    if (invFree() > 0)
      return false;
    try { if (Shop.isOpen()) await Shop.close(); } catch (err) { rethrowStop(err); this.recordError("boatBridge:freeEmergencyBoatFareSlot", err); }
    try { if (ChatDialog.canContinue()) await ChatDialog.continue(); } catch (err) { rethrowStop(err); this.recordError("boatBridge:freeEmergencyBoatFareSlot", err); }

    const beforeFree = invFree();
    const items = Inventory.items().filter(Boolean);
    if (!items.length)
      return false;

    const getOps = (item) => {
      try {
        return item.actions();
      } catch {
        return [];
      }
    };

    // Tier 1: Eat ANY edible food (heldFood first, then any item exposing an "Eat" op)
    const eatTried = this._boatFareEatTried ?? (this._boatFareEatTried = new Set());
    const eatCandidates = [];
    const bite = this.heldFood();
    if (bite && (allowEatBanana || bite.id !== BANANA_ID))
      eatCandidates.push(bite);
    for (const item of items) {
      if (!item || item.id === COINS_ID || (!allowEatBanana && item.id === BANANA_ID))
        continue;
      if (eatCandidates.some((e) => e.slot === item.slot))
        continue;
      if (getOps(item).some((a) => /^eat$/i.test(String(a ?? "").trim())))
        eatCandidates.push(item);
    }
    for (const foodItem of eatCandidates) {
      if (eatTried.has(foodItem.id))
        continue;
      this.status = `${contextLabel}: eating ${foodItem.name} to free inventory slot`;
      this.log(`${contextLabel}: pack 28/28 — eating ${foodItem.name} to free a slot`);
      await foodItem.interact("Eat");
      await Execution.delayUntil(() => invFree() > beforeFree, 2500);
      if (invFree() > beforeFree)
        return true;
      eatTried.add(foodItem.id);
    }

    // Tier 2: Bury cheap non-dragon bones (Bones, Wolf bones, Bat bones) for free Prayer XP + slot
    const cheapBone = items.find((i) => i.id === 526 || i.id === 2859 || i.id === 530);
    if (cheapBone) {
      this.status = `${contextLabel}: burying ${cheapBone.name} to free inventory slot`;
      this.log(`${contextLabel}: pack 28/28 — burying ${cheapBone.name} to free a slot`);
      await interactAny(cheapBone, ["Bury"]);
      await Execution.delayUntil(() => invFree() > beforeFree, 2500);
      if (invFree() > beforeFree)
        return true;
    }

    // Tier 3: Equip a wearable/wieldable item ONLY if it actually increases free inventory slots (empty equipment slot)
    const triedEquip = this._boatFareEquipTried ?? (this._boatFareEquipTried = new Set());
    for (const item of items) {
      if (item.id === COINS_ID || triedEquip.has(item.id))
        continue;
      const ops = getOps(item);
      const wearOp = ops.find((a) => /^(?:wear|wield)$/i.test(String(a ?? "").trim()));
      if (!wearOp)
        continue;
      triedEquip.add(item.id);
      this.status = `${contextLabel}: equipping ${item.name} to free inventory slot`;
      if (await item.interact(wearOp)) {
        await Execution.delayUntil(() => invFree() > beforeFree, 2000);
        if (invFree() > beforeFree) {
          this.log(`${contextLabel}: pack 28/28 — equipped ${item.name} into open slot`);
          return true;
        }
      }
    }

    const dropFailed = this._boatFareDropFailed ?? (this._boatFareDropFailed = new Set());
    // Build droppable candidates (never Coins; skip Bananas unless allowEatBanana is true; skip already-failed IDs)
    const droppable = items.filter((i) => {
      if (i.id === COINS_ID || dropFailed.has(i.id))
        return false;
      if (!allowEatBanana && i.id === BANANA_ID)
        return false;
      const ops = getOps(i);
      return ops.length === 0 || ops.some((a) => /^(?:drop|release)$/i.test(String(a ?? "").trim()));
    });

    const isProtectedValuable = (item) => {
      const nm = lcName(item.name);
      if (ALL_TELE_JEWELRY_IDS.has(item.id))
        return true;
      if (TOOL_NAME_RE.test(nm))
        return true;
      if (this.questReserved?.has(item.id))
        return true;
      if (/\b(rune|dragon|glory|dueling|games|gauntlets|crystal|key|clue|casket|cannon|barcrawl)\b/i.test(nm))
        return true;
      return false;
    };

    const estVal = (item) => {
      const unit = MARKET_BASELINE[item.id] ?? 100;
      return unit * (item.count ?? 1);
    };

    const sortCheapest = (list) => [...list].sort((a, b) => {
      const dupDiff = (invCountById(b.id) > 1 ? 1 : 0) - (invCountById(a.id) > 1 ? 1 : 0);
      const valDiff = estVal(a) - estVal(b);
      return valDiff !== 0 ? valDiff : dupDiff;
    });

    // Build strictly safe candidate queue: NEVER drop teleport jewelry, tools, quest items, noted items, or stacks > 1!
    const tiered = [
      ...sortCheapest(droppable.filter((i) => !i.noted && (i.count ?? 1) === 1 && this.isJunkItem(i) && !isProtectedValuable(i))),
      ...sortCheapest(droppable.filter((i) => !i.noted && (i.count ?? 1) === 1 && !isProtectedValuable(i)))
    ];
    const seenIds = new Set();
    const queue = [];
    for (const c of tiered) {
      if (!seenIds.has(c.id)) {
        seenIds.add(c.id);
        queue.push(c);
      }
    }

    for (const victim of queue.slice(0, 6)) {
      this.status = `${contextLabel}: dropping 1 ${victim.name || victim.id} to break 28/28 softlock`;
      this.log(`${contextLabel}: pack 28/28 — dropping ${victim.name || victim.id} (qty ${victim.count ?? 1}) to free a slot`);
      if (await interactAny(victim, ["Drop", "Release"])) {
        await Execution.delayUntil(() => invFree() > beforeFree || ChatDialog.isOpen(), 2200);
        if (invFree() > beforeFree)
          return true;
      }
      dropFailed.add(victim.id);
    }

    // Tier 7 (Karamja emergency fallback): If every drop failed on Karamja, sell 1 cheapest non-protected item at the Musa Point General Store!
    if (isKaramjaTile(localTile())) {
      if (!this._boatFareLoggedPackDiag) {
        this._boatFareLoggedPackDiag = true;
        const summary = items.slice(0, 12).map((i) => `${i.id}:${i.name}[${getOps(i).join("/")}]`).join(", ");
        this.log(`${contextLabel} 28/28 diag: all drop candidates failed — pack sample: ${summary}`);
      }
      const sellTarget = sortCheapest(items.filter((i) => i.id !== COINS_ID && !i.noted && !isProtectedValuable(i) && (i.count ?? 1) === 1))[0] ?? null;
      if (sellTarget) {
        if (!isWithinTile(KARAMJA_GEN_STORE_TILE, 6)) {
          this.status = `${contextLabel}: walking to Karamja General Store to clear 28/28 pack`;
          await walkNear(KARAMJA_GEN_STORE_TILE, 2);
          return true;
        }
        const keeper = Npcs.query().name("Shop keeper", "Shop assistant").withinOf(KARAMJA_GEN_STORE_TILE, 10).nearest();
        if (keeper && (Shop.isOpen() || await Shop.open(keeper.name))) {
          const sold = await Shop.sell(sellTarget.name, 1);
          try { await Shop.close(); } catch (err) { rethrowStop(err); this.recordError("boatBridge:freeEmergencyBoatFareSlot", err); }
          if (sold > 0 || invFree() > beforeFree) {
            this.log(`${contextLabel}: sold 1x ${sellTarget.name} at Karamja General Store to break 28/28 softlock (${invCoins()}gp held)`);
            return true;
          }
        }
      }
    }
    return false;
  },

  // Karamja boat-fare recovery: ALWAYS complete Luthas's Banana Crate job (10 bananas packed into crate -> 30gp)!
  async earnKaramjaBoatFare(neededGp = BOAT_FARE_ONE_WAY) {
    if (invCoins() >= neededGp)
      return "ready";
    const kf = this.karamjaFare ?? (this.karamjaFare = freshKaramjaFare());
    const countBananas = () => Math.max(invCountById(BANANA_ID), invCount("Banana"));
    const sig = `${invCoins()}|${countBananas()}|${kf.packed}|${kf.hired}`;
    if (sig !== kf.sig || Date.now() - (kf.lastTick ?? 0) > 600000)
      Object.assign(kf, { sig, sigAt: Date.now() });
    kf.lastTick = Date.now();
    if (Date.now() - kf.sigAt > KARAMJA_NO_PROGRESS_MS) {
      this.log(`Karamja fare: no progress for 12 min (hired=${kf.hired}, packed=${kf.packed}) - asking for the fare and starting over`);
      this.fareRequest = { gp: neededGp - invCoins(), had: invCoins(), side: "karamja", at: Date.now() };
      this.karamjaFare = null;
      return "failed";
    }
    if (Skills.hpFraction() < 0.5) {
      const bite = this.heldFood();
      if (bite) {
        this.status = `Karamja fare: eating ${bite.name}`;
        await bite.interact("Eat");
        await Execution.delayTicks(3);
        return "in_progress";
      }
    }
    if (invFree() > 0) {
      this._boatFareDropFailed?.clear();
      this._boatFareEatTried?.clear();
      this._boatFareLoggedPackDiag = false;
    }

    // Anti-softlock for 28/28 full inventory on Karamja:
    // Need >= 1 free slot to pick bananas (when holding 0) OR to receive Luthas's 30gp payout (when holding 0gp at Step A)!
    const needSlotForLuthas = !kf.hired || kf.crateFull || (kf.packed ?? 0) >= 10;
    if (invFree() === 0 && (countBananas() === 0 || (invCoins() === 0 && needSlotForLuthas))) {
      if (await this.freeEmergencyBoatFareSlot("Karamja fare", countBananas() > 0 && needSlotForLuthas))
        return "in_progress";
    }

    // Step A: Talk to Luthas to get hired OR collect 30gp once crate has 10 bananas!
    if (!kf.hired || kf.crateFull || (kf.packed ?? 0) >= 10) {
      if (!isWithinTile(LUTHAS_TILE, 7)) {
        this.status = `Karamja fare (${invCoins()}/${neededGp}gp): walking to Luthas`;
        await walkNear(LUTHAS_TILE, 2);
        return "in_progress";
      }
      // Open Luthas's hut door if closed between us and Luthas
      const luthasDoor = Locs.query()
        .where((l) => l && /^door$/i.test(String(l.name ?? "").trim()) && l.actions().some((a) => /^open$/i.test(String(a ?? "").trim())))
        .withinOf(LUTHAS_TILE, 5)
        .nearest();
      if (luthasDoor) {
        try { await interactAny(luthasDoor, ["Open"]); await Execution.delayTicks(1); } catch (err) { rethrowStop(err); this.recordError("boatBridge:earnKaramjaBoatFare", err); }
      }
      const luthas = Npcs.query().name("Luthas").within(14).nearest();
      if (!luthas) {
        this.status = `Karamja fare (${invCoins()}/${neededGp}gp): waiting for Luthas`;
        await Execution.delayTicks(3);
        return "in_progress";
      }
      const beforeGp = invCoins();
      this.status = kf.crateFull || (kf.packed ?? 0) >= 10
        ? `Karamja fare: collecting 30gp from Luthas (${invCoins()}/${neededGp}gp)`
        : `Karamja fare: asking Luthas for banana crate job (${invCoins()}/${neededGp}gp)`;
      await interactAny(luthas, ["Talk-to"]);
      await Execution.delayUntil(() => ChatDialog.isOpen() || invCoins() > beforeGp, 4500);
      const { sawOpen: sawDialog } = await driveChatDialog(/employ|plantation|work|job|filled|crate|yes|banana/i, {
        maxSteps: 12, requireOpen: true, breakOnNoMatch: true
      });
      if (invCoins() > beforeGp) {
        this.log(`Karamja fare: Luthas paid ${invCoins() - beforeGp}gp (now ${invCoins()}/${neededGp}gp)`);
        Object.assign(kf, freshKaramjaFare(), { counted: true }); // a new, empty crate
        this.fareRequest = null;
        return invCoins() >= neededGp ? "ready" : "in_progress";
      }
      // Only mark hired if we actually spoke to Luthas (prevents picking bananas without getting hired!)
      if (!kf.hired) {
        if (sawDialog) {
          kf.hired = true;
          kf.luthasFails = 0;
        } else {
          kf.luthasFails = (kf.luthasFails ?? 0) + 1;
          if (kf.luthasFails >= 2) {
            this.log(`Karamja fare: Luthas dialog did not open (${kf.luthasFails}x) — stepping right onto Luthas's tile`);
            await walkNear(LUTHAS_TILE, 1);
            kf.luthasFails = 0;
          }
        }
      } else if (kf.crateFull || (kf.packed ?? 0) >= 10) {
        kf.crateFull = false;
        kf.packed = 0;
        kf.counted = false; // he says it is not full: look inside
        kf.luthasFails = 0;
      }
      return "in_progress";
    }

    // Step A2: see what is in the crate already; an earlier visit may have left bananas in it.
    if (!kf.counted) {
      if (!isWithinTile(BANANA_CRATE_TILE, 4)) {
        this.status = "Karamja fare: checking the banana crate";
        await walkNear(BANANA_CRATE_TILE, 1);
        return "in_progress";
      }
      const box = Locs.query().withinOf(BANANA_CRATE_TILE, 4).where((l) => l.id === BANANA_CRATE_ID).nearest();
      if (box)
        await interactAny(box, ["Search"]);
      if (!await Execution.delayUntil(() => kf.counted, 4000) && ++kf.crateFails >= 3)
        Object.assign(kf, { counted: true, crateFails: 0 });
      else if (kf.counted && kf.packed > 0)
        this.log(`Karamja fare: the crate already holds ${kf.packed} bananas`);
      return "in_progress";
    }

    // Step B: Pick bananas from the plantation west of Luthas's hut (never sell to General Store!)
    const bananasHeld = countBananas();
    const stillNeedToPack = Math.max(1, 10 - (kf.packed ?? 0));
    const targetPick = Math.min(stillNeedToPack, bananasHeld + invFree());
    if (bananasHeld < targetPick && invFree() > 0) {
      return await this.pickKaramjaBananasStep(kf, neededGp, targetPick, `, packed ${kf.packed}/10`);
    }

    if (bananasHeld <= 0) {
      if (invFree() === 0 && await this.freeEmergencyBoatFareSlot("Karamja fare", false))
        return "in_progress";
      this.status = `Karamja fare (${invCoins()}/${neededGp}gp): heading back to banana trees`;
      await Execution.delayTicks(2);
      return "in_progress";
    }

    // Step C: Pack bananas into Luthas's Shipping Crate (ID 2072 / action "Fill") at (2943, 3151, 0)
    if (!isWithinTile(BANANA_CRATE_TILE, 5)) {
      this.status = `Karamja fare (${invCoins()}/${neededGp}gp): walking to Luthas's banana crate`;
      await walkNear(BANANA_CRATE_TILE, 2);
      return "in_progress";
    }
    const isLuthasCrate = (l) => {
      if (!l)
        return false;
      if (l.id === BANANA_CRATE_ID)
        return true;
      return lcName(l.name) === "crate" && l.actions().some((a) => /^fill\b/i.test(String(a ?? "").trim()));
    };
    const crate = Locs.query()
      .withinOf(BANANA_CRATE_TILE, 10)
      .where(isLuthasCrate)
      .nearest();
    if (!crate) {
      if (!kf.loggedCrateDiag) {
        kf.loggedCrateDiag = true;
        try {
          const sample = (Locs.query().within(10).results())
            .filter((l) => l && /crate|box/i.test(String(l.name ?? "")))
            .slice(0, 10)
            .map((l) => `${l.id}:${l.name}[${l.actions().join("/")}]`)
            .join(", ");
          this.log(`Karamja crate diag @ (${localTile()?.x},${localTile()?.z}): ${sample || "no crates nearby"}`);
        } catch (err) { this.recordError("boatBridge:earnKaramjaBoatFare", err); }
      }
      this.status = `Karamja fare (${invCoins()}/${neededGp}gp): searching for Luthas's banana crate`;
      await walkNear(BANANA_CRATE_TILE, 1);
      await Execution.delayTicks(2);
      return "in_progress";
    }
    let totalPackedThisTurn = 0;
    for (let k = 0; k < 10 && countBananas() > 0 && !kf.crateFull && (kf.packed ?? 0) < 10; k++) {
      this.status = `Karamja fare (${invCoins()}/${neededGp}gp): packing bananas into crate (${kf.packed}/10)`;
      const beforeB = countBananas();
      // The crate only has "Search"; packing is using a banana on it.
      const banItem = Inventory.items().find((i) => i.id === BANANA_ID);
      if (banItem && await banItem.useOn(crate))
        await Execution.delayUntil(() => countBananas() < beforeB || kf.crateFull || !kf.hired, 2500);
      const delta = Math.max(0, beforeB - countBananas());
      if (delta > 0) {
        totalPackedThisTurn += delta;
        kf.packed = Math.min(10, (kf.packed ?? 0) + delta);
        kf.crateFails = 0;
        await Execution.delayTicks(1);
      } else {
        break;
      }
    }
    if (ChatDialog.canContinue())
      await ChatDialog.continue(); // "You pack a banana" would swallow the first talk to Luthas
    if (totalPackedThisTurn === 0 && !kf.crateFull) {
      kf.crateFails = (kf.crateFails ?? 0) + 1;
      // If packing fails twice, re-confirm employment with Luthas instead of getting stuck!
      if (kf.crateFails >= 2) {
        kf.hired = false;
        kf.crateFails = 0;
      }
    }
    return invCoins() >= neededGp ? "ready" : "in_progress";
  },

  // Pays the 30gp and boards the ship to Karamja. "arrived" once ashore there.
  async boardKaramjaShip(ship, minGp) {
    if (!isWithinTile(ship.dock, 8)) {
      this.status = `walking to the dock (${ship.label})`;
      await walkNear(ship.dock, 3, this.settings.bool("useTeleports", true));
      return "in_progress";
    }
    if (invCoins() < minGp)
      return "in_progress"; // spent on the way: the caller tops it up again
    const sailor = Npcs.query().name(...ship.sailors).within(14).nearest();
    if (!sailor) {
      await Execution.delayTicks(3);
      return "in_progress";
    }
    this.status = `sailing ${ship.label} (${BOAT_FARE_ONE_WAY}gp, holding ${invCoins()}gp)`;
    await interactAny(sailor, ["Talk-to"]);
    await Execution.delayUntil(() => isKaramjaTile(localTile()) || ChatDialog.isOpen(), 5000);
    await driveChatDialog([/^yes please/i], { maxSteps: 12, stopWhen: () => isKaramjaTile(localTile()) });
    await Execution.delayUntil(() => isKaramjaTile(localTile()), 8000);
    await this.disembarkShipIfNeeded();
    return isKaramjaTile(localTile()) ? "arrived" : "in_progress";
  },

  // Cross safely between East and West of White Wolf Mountain via boats (Port Sarim <-> Musa Point <-> Brimhaven <-> Ardougne)
  // Uses held/banked teleport jewelry if available; otherwise funds 60gp fare (bank or thieving Men) and sails!
  // Returns "arrived" | "in_progress" | "failed"
  async crossMountainViaBoatBridge(targetSide) {
    await this.disembarkShipIfNeeded();
    let here = localTile();
    if (!here)
      return "in_progress";

    if (isEntranaTile(here)) {
      await this.leaveEntranaIfNeeded(new Tile(3048, 3235, 0));
      return "in_progress";
    }
    if (isZanarisTile(here)) {
      await this.leaveZanarisIfNeeded(targetSide === "west" ? TRADING_HUB_TILE : new Tile(3093, 3243, 0));
      return "in_progress";
    }
    if (isHeroesBasementTile(here)) {
      await this.leaveHeroesBasementIfNeeded(null);
      return "in_progress";
    }

    if (isMountainTunnelTile(here)) // every tile down there counts as east, so a bot heading east thought it had arrived
      return await this.crossMountainViaTunnel(targetSide);

    const onKaramja = isKaramjaTile(here);
    const curSide = onKaramja ? "karamja" : mountainSideOfTile(here);
    if (curSide === targetSide)
      return "arrived";
    if (!onKaramja && this.isMountainTunnelOpen())
      return await this.crossMountainViaTunnel(targetSide);

    if (Skills.hpFraction() < 0.65) {
      const bite = this.heldFood();
      if (bite) {
        await bite.interact("Eat");
        await Execution.delayTicks(2);
      }
    }

    const sampleDest = targetSide === "west" ? TRADING_HUB_TILE : new Tile(3093, 3243, 0);

    // 1. Fast path: Standard Spellbook (Camelot/Ardougne for west, Varrock/Falador/Lumbridge for east) OR teleport jewelry!
    const heldTele = this.bestAnyTeleportFor(sampleDest, true);
    if (heldTele) {
      if (heldTele.kind === "spell") {
        this.status = `casting ${heldTele.spell.label} to ${targetSide} side`;
        if (await this.castSpellbookTeleport(heldTele.spellKey))
          return "in_progress";
      } else {
        this.status = `teleporting (${heldTele.dest.label}) to ${targetSide} side`;
        if (await this.rubTeleportJewelry(heldTele.familyKey, heldTele.destKey))
          return "in_progress";
      }
    } else if (!onKaramja) {
      const bankTele = this.bestAnyTeleportFor(sampleDest, false);
      const localBank = this.resolveNearestBank(true);
      if (bankTele && localBank) {
        const teleLabel = bankTele.kind === "spell" ? bankTele.spell.label : bankTele.dest.label;
        if (!isWithinTile(localBank.tile, 6)) {
          this.status = `fetching ${teleLabel} at ${localBank.name}`;
          await walkNear(localBank.tile, 2, true);
          return "in_progress";
        }
        if (await this.openBankReady()) {
          const ok = bankTele.kind === "spell"
            ? await this.withdrawSpellbookTeleportRunes(bankTele.spell)
            : await this.withdrawLowestChargeJewelry(bankTele.familyKey, false);
          await this.closeBankAndSync();
          if (ok) {
            const fired = bankTele.kind === "spell"
              ? await this.castSpellbookTeleport(bankTele.spellKey)
              : await this.rubTeleportJewelry(bankTele.familyKey, bankTele.destKey);
            if (fired)
              return "in_progress";
          }
        }
      }
    }

    // 2. Currently on Karamja -> sail Brimhaven -> Ardougne (for west) or Musa Point -> Port Sarim (for east)
    if (onKaramja) {
      const fareState = await this.ensureBoatFareCoins(BOAT_FARE_ONE_WAY, false);
      if (fareState !== "ready")
        return fareState;
      await this.leaveKaramjaIfNeeded(sampleDest);
      return "in_progress";
    }

    // Strong enough for the wolves: over the mountain, free of charge.
    if (this.canWalkOverMountain())
      return await this.walkOverMountain(targetSide);

    // 3. On opposite mainland side -> guarantee 60gp minimum (90gp buffer when bank has it) BEFORE boarding any ship to Karamja!
    const fareState = await this.ensureBoatFareCoins(BOAT_FARE_BRIDGE, true, BOAT_FARE_BRIDGE_BUFFER);
    if (fareState !== "ready")
      return fareState;

    // Never board with less than both legs: the second one has to be paid on Karamja.
    await this.boardKaramjaShip(curSide === "east" ? SHIPS.sarim : SHIPS.ardougne, BOAT_FARE_BRIDGE);
    return "in_progress";
  },

  // White wolves (level 38) leave anyone above twice their level alone. Only the one Big Wolf at the top still bites.
  canWalkOverMountain() {
    return typeof this.combatLevel === "function" && this.combatLevel() >= WOLF_SAFE_LEVEL;
  },

  async walkOverMountain(targetSide) {
    this.status = `walking over White Wolf Mountain to the ${targetSide} side`;
    this.wolfWalkUntil = Date.now() + 240000; // no retreat meanwhile
    setWwmWalkBlocked(false);
    try {
      await walkNear(targetSide === "west" ? new Tile(2809, 3441, 0) : new Tile(2915, 3425, 0), 3, false);
      if (isInWhiteWolfPass(localTile()) || mountainSideOfTile(localTile()) !== targetSide)
        return "in_progress";
      this.lastMainlandSide = targetSide;
      this.wolfWalkUntil = 0;
      return "arrived";
    } finally {
      this.syncWwmWalkBlock();
    }
  },

  // The whole crossing for a walk that needs the other side. True once there.
  async passMountain(targetSide) {
    if (this.passingMountain) // the bridge walks to banks and docks itself
      return false;
    this.passingMountain = true;
    const until = Date.now() + 900000;
    try {
      for (let leg = 0, fails = 0; leg < 60 && fails < 3 && Date.now() < until; leg++) {
        const state = await this.crossMountainViaBoatBridge(targetSide);
        if (this.wd) // minutes on the way are not a standstill
          this.wd.at = Date.now();
        if (state === "arrived")
          return true;
        if (state === "failed")
          fails++;
        await Execution.delayTicks(1);
      }
      return false;
    } finally {
      this.passingMountain = false;
    }
  },

  // Step-wise travel to Seers' Village bank with optional Port Sarim->Karamja->Brimhaven->Ardougne boat bridge!
  // Uses explicit arrivalRadius (default 5 tiles so bank-opening checks within 6 tiles NEVER deadlock at 7-10 tiles!).
  // Returns "arrived" | "in_progress" | "failed"
  async stepTravelToSeersHub(allowBoatBridge = true, arrivalRadius = 5) {
    if (isWithinTile(TRADING_HUB_TILE, arrivalRadius))
      return "arrived";
    await this.disembarkShipIfNeeded();
    if (isGnomeStrongholdTile(localTile()) && (localTile()?.level ?? 0) > 0)
      await this.descendUpperFloorIfNeeded(TRADING_HUB_TILE, false);
    const here = localTile();
    if (!here)
      return "in_progress";

    // Fast path for Seers' QM summons & hub travel from ANYWHERE (even far west like Yanille/Ardougne/Gnome):
    // If carrying Camelot Teleport runes, cast Camelot Teleport immediately (~35 tiles from Seers' bank)!
    if (planarDist(here, TRADING_HUB_TILE) > 45 && !isEntranaTile(here)) {
      const camTele = this.bestSpellbookTeleportFor(TRADING_HUB_TILE, true);
      if (camTele && camTele.spellKey === "camelot") {
        this.status = `casting Camelot Teleport -> ${TRADING_HUB_NAME}`;
        if (await this.castSpellbookTeleport("camelot"))
          return "in_progress";
      }
    }

    const needWestBridge = isKaramjaTile(here) || isEntranaTile(here) || isZanarisTile(here) || isHeroesBasementTile(here)
      || !isSameSideOfMountain(here, TRADING_HUB_TILE);

    if (needWestBridge) {
      if (!allowBoatBridge && !this.canTravelTo(TRADING_HUB_TILE))
        return "failed";
      const bridgeState = await this.crossMountainViaBoatBridge("west");
      if (bridgeState !== "arrived")
        return bridgeState;
    }

    this.status = `walking to ${TRADING_HUB_NAME}`;
    const ok = await this.safeWalkNear(TRADING_HUB_TILE, Math.min(2, arrivalRadius), TRADING_HUB_NAME);
    if (isWithinTile(TRADING_HUB_TILE, arrivalRadius))
      return "arrived";
    return ok ? "in_progress" : "failed";
  },

  // Step-wise travel directly onto Karamja from EITHER East (Port Sarim -> Musa Point) or West (Ardougne -> Brimhaven)!
  // Returns "arrived" | "in_progress" | "failed"
  async stepTravelToKaramja(minCarryGp = BOAT_FARE_ONE_WAY) {
    await this.disembarkShipIfNeeded();
    const here = localTile();
    if (!here)
      return "in_progress";
    if (isKaramjaTile(here))
      return "arrived";

    if (isEntranaTile(here)) {
      await this.leaveEntranaIfNeeded(PORT_SARIM_KARAMJA_DOCK_TILE);
      return "in_progress";
    }
    if (isZanarisTile(here)) {
      await this.leaveZanarisIfNeeded(PORT_SARIM_KARAMJA_DOCK_TILE);
      return "in_progress";
    }
    if (isHeroesBasementTile(here)) {
      await this.leaveHeroesBasementIfNeeded(null);
      return "in_progress";
    }
    if (isGnomeStrongholdTile(here) && (here.level ?? 0) > 0) {
      await this.descendUpperFloorIfNeeded(BRIMHAVEN_AGILITY.ardyDockTile, false);
      return "in_progress";
    }

    // 1. Fast path: Rub held Amulet of Glory -> Karamja (when carrying enough GP for destination needs)
    const needGp = Math.max(BOAT_FARE_ONE_WAY, minCarryGp);
    if (this.settings.bool("useTeleports", true) && invCoins() >= Math.max(0, minCarryGp - BOAT_FARE_ONE_WAY) && this.findHeldTeleportItem("glory")) {
      this.status = "teleporting via Amulet of glory -> Karamja";
      if (await this.rubTeleportJewelry("glory", "karamja"))
        return isKaramjaTile(localTile()) ? "arrived" : "in_progress";
    }

    // 2. The fare there, and the fare back unless we carry a teleport to the side we came from.
    const side = mountainSideOfTile(here);
    const canLeave = this.settings.bool("useTeleports", true) && KARAMJA_EXIT_TELES[side].some(([family]) => !!this.findHeldTeleportItem(family));
    const boardGp = canLeave ? needGp : Math.max(needGp, BOAT_FARE_BRIDGE);
    const fareState = await this.ensureBoatFareCoins(boardGp, true, Math.max(needGp, BOAT_FARE_BRIDGE));
    if (fareState !== "ready")
      return fareState;
    return await this.boardKaramjaShip(side === "west" ? SHIPS.ardougne : SHIPS.sarim, boardGp);
  },

  // Safely sail off Entrana via Monk of Entrana (free) when heading back to mainland
  async leaveEntranaIfNeeded(destTile) {
    let here = localTile();
    if (!here || !isEntranaTile(here) || (destTile && isEntranaTile(destTile)))
      return true;
    await this.disembarkShipIfNeeded();
    here = localTile();
    if (!here || !isEntranaTile(here))
      return true;
    const dock = RC_ALTARS.law.entranaDock;
    if (!isWithinTile(dock, 8)) {
      this.status = "walking to Entrana dock";
      await walkNear(dock, 3);
      return false;
    }
    const monk = Npcs.query().name("Monk of Entrana").within(12).nearest();
    if (!monk)
      return false;
    this.status = "sailing from Entrana to Port Sarim";
    await interactAny(monk, ["Take-boat", "Talk-to"]);
    await Execution.delayUntil(() => !isEntranaTile(localTile()) || ChatDialog.isOpen(), 5000);
    await driveChatDialog(/yes|sarim|port|leave|ok/i, { maxSteps: 6, stopWhen: () => !isEntranaTile(localTile()) });
    await Execution.delayUntil(() => !isEntranaTile(localTile()), 8000);
    await this.disembarkShipIfNeeded();
    return !isEntranaTile(localTile());
  }
};
