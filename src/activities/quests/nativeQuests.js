// src/activities/quests/nativeQuests.js: Phase 0: Native Quest Execution Loop
import { QUEST_SAFESPOTS, standDown } from "../../quests/safespot.js";
import { Bank, ChatDialog, Execution, Game, Inventory, Skills } from "@rs2b0t/api";
import { getTileCoords, localTile, rethrowStop } from "../../core/abiHelpers.js";
import { COOKED_MEAT_ID } from "../../data/supplies.js";
import { LC_STRIKES, isQuestComplete, isQuestNotStarted, meleeCombatLevel, registerQuestSafespots } from "../../data/quests.js";
import { SKILLS } from "../../planner/engine.js";
import { getNativeQuest, isNativeQuest } from "../../quests/registry.js";
import { questDiagnosticSnapshot, questProtect, readQuestJournal } from "../../quests/helpers.js";

const QUEST_STALL_TIMEOUT_MS = 180000;
const QUEST_JOURNAL_REFRESH_MS = 20000;

registerQuestSafespots(QUEST_SAFESPOTS);

const QUEST_GEAR_FUND = 400; // buys bronze or iron armour

export const nativeQuestMethods = {
  onNativeQuestVarpChanged() {
    if (this.mode !== "native_quest" || !this.activeJob || this.activeJob.type !== "native_quest")
      return;
    const job = this.activeJob;
    job.journalDirty = true;
    job.varpChanges = (job.varpChanges ?? 0) + 1;
  },

  questRetryState(reason) {
    // Reordering a bank tab is not new stock. Transient failures retry on time alone.
    if (reason !== "missing_items" && reason !== "not_ready")
      return "";
    const stock = [...(this.bankStock ?? [])].filter(([, qty]) => qty > 0).sort(([a], [b]) => a - b);
    const levels = reason === "not_ready" ? SKILLS.map((skill) => Skills.level(skill)) : [];
    return JSON.stringify([stock, levels]);
  },

  holdNativeQuest(aioId, reason) {
    const failures = this.nativeQuestFails.get(aioId) ?? 1;
    const waitMs = Math.min(300000, 30000 * 2 ** Math.min(4, failures - 1));
    this.nativeQuestHolds.set(aioId, {
      reason, retryAt: Date.now() + waitMs, state: this.questRetryState(reason)
    });
  },

  isNativeQuestHeld(aioId) {
    if (this.isSkipped?.(`quest:${aioId}`))
      return true;
    const hold = this.nativeQuestHolds.get(aioId);
    if (!hold)
      return false;
    if (hold.reason === "partner") { // over as soon as our partner is back
      const gang = getNativeQuest(aioId)?.partnerGang?.(this) ?? null;
      this.questPartnerAd(aioId, { gang, ready: true, running: false });
      const ad = this.questPartnerFind(aioId, gang)?.ad;
      if (ad && (ad.running || Date.now() - ad.t <= 20000)) { // an old "ready" may come from a bot busy with something else
        this.nativeQuestHolds.delete(aioId);
        return false;
      }
    }
    if (Date.now() < hold.retryAt && hold.state === this.questRetryState(hold.reason))
      return true;
    this.nativeQuestHolds.delete(aioId);
    return false;
  },

  // ---- Ready for the fight? --------------------------------------------------------------------
  // What a quest with a dangerous fight still lacks: { kind: "combat" | "gear" | "food", ... }, or null.
  // Applies to started quests as well, and to any quest that has already killed us.
  questFightShortfall(quest) {
    const deaths = this.questDeaths.get(quest.aioId);
    if (!quest.combat && !deaths)
      return null;
    const def = getNativeQuest(quest.aioId);
    if (def?.isCommitted?.(localTile()))
      return null; // already in there: fighting on is the only way out
    const escapeTile = def?.escapeBank;
    const canEscape = !escapeTile || !!this.bestAnyTeleportFor(escapeTile, false);
    const wanted = Math.max(
      (canEscape ? quest.combat : (quest.combatNoEscape ?? quest.combat)) ?? 0,
      (deaths?.count ?? 0) >= 2 ? deaths.level + 2 : 0
    );
    const have = meleeCombatLevel((skill) => Skills.level(skill));
    // A weaker account may win the fights from a safe spot, unless that has already killed it twice.
    // Without a way out it needs five levels to spare.
    const safeEnough = canEscape || !quest.combatNoEscape || have >= (quest.combatSafe ?? 0) + 5;
    const style = have < wanted && (deaths?.count ?? 0) < 2 && safeEnough ? this.questFightStyle(quest) : "melee";
    if (style !== "melee") {
      const missing = this.styleKitMissing(this.questFightKit(quest));
      if (missing.length > 0)
        return { kind: "ammo", style, missing, text: this.describeMissing(missing) };
    } else if (have < wanted)
      return { kind: "combat", text: `melee combat ${have}/${wanted}${canEscape ? "" : " (no escape teleport)"}` };
    const armour = ["body", "legs", "helm", "shield"].filter((slot) => !!this.bestGearFor(slot)).length;
    // West of White Wolf Mountain only bodies are sold, so one piece has to do when no shop has another.
    if (style === "melee" && quest.gear !== false && (!this.bestGearFor("weapon") || (armour < 2 && (armour < 1 || this.coins < QUEST_GEAR_FUND || !!this.planMissingQuestGear()))))
      return { kind: "gear", text: `a weapon and two pieces of armour (have ${armour})` };
    const food = Math.min(20, Math.ceil((quest.food ?? (deaths ? 6 : 0)) * (1 + 0.5 * (deaths?.count ?? 0))));
    if (this.foodCount() < food)
      return { kind: "food", missing: food - this.foodCount(), text: `food ${this.foodCount()}/${food}` };
    return null;
  },

  // Gear for the empty slots, out of whatever money there is: a quest beats the coin reserve.
  planMissingQuestGear() {
    const filled = ["weapon", "body", "legs", "helm", "shield"].filter((slot) => !!this.bestGearFor(slot));
    return this.planCombatShopUpgrade("melee", new Set(filled), 100);
  },

  noteQuestDeath() {
    if (this.activeJob?.type !== "native_quest")
      return;
    const { aioId, questName, stage } = this.activeJob;
    const count = (this.questDeaths.get(aioId)?.count ?? 0) + 1;
    this.questDeaths.set(aioId, { count, level: meleeCombatLevel((skill) => Skills.level(skill)) });
    this.log(`died in ${questName} at ${stage} (${count}x) - bringing more food${count >= 2 ? " and two more combat levels" : ""} next time`);
    this.saveState(true);
  },

  // Gets the missing gear or food for a quest that is held back by nothing else.
  planQuestFightPrep(snap) {
    for (const qs of snap.questStatuses ?? []) {
      if (!isNativeQuest(qs.quest?.aioId) || !this.canStartQuestStrict(qs, snap, true) || this.questWaitsForPartner(qs.quest.aioId))
        continue;
      const short = this.questFightShortfall(qs.quest);
      if (short?.kind === "ammo" && this.shopFirst(short.missing[0].id))
        return { quest: qs.quest, short };
      if (short?.kind === "gear") {
        const buy = this.planMissingQuestGear();
        if (buy || (this.coins < QUEST_GEAR_FUND && !this.mustAskQm?.(null)))
          return { quest: qs.quest, short, buy };
      }
      if (short?.kind === "food" && !this.readyQuestNeeds.has(COOKED_MEAT_ID) && !this.isSkillDisabled("fishing") && this.bestSourceFor("fishing"))
        return { quest: qs.quest, short };
    }
    return null;
  },

  startQuestFightPrep({ quest, short, buy }) {
    this.log(`${quest.name} needs ${short.text} first`);
    if (buy)
      return this.startSkillShopJob(buy.id, 1, "combat", `${quest.name} ${buy.slot} (${buy.name})`);
    if (short.kind === "ammo")
      return this.startSkillShopJob(short.missing[0].id, short.missing[0].qty, short.style, `${quest.name} fights`);
    if (short.kind === "gear") {
      this.startEarnGoldJob(QUEST_GEAR_FUND, `armour for ${quest.name}`);
      return !!this.activeJob;
    }
    this.focus = { skill: "fishing", mode: "gather", untilLevel: Math.min(99, Skills.level("fishing") + 3), foodRun: true };
    return this.startTrainJob();
  },

  startNativeQuest(aioId, reason = "") {
    const def = getNativeQuest(aioId);
    if (!def)
      return false;
    const liveStatus = this.liveQuestStatusByAioId(def.aioId);
    if (isQuestComplete(liveStatus)) {
      this.log(`native quest: ${def.name} is already complete — skipping`);
      this.lastQuestReadAt = 0;
      this.needsReaudit = true;
      return false;
    }

    if (aioId === "eadgar" && Skills.level("prayer") < 43)
      return false;
    if (aioId === "lostcity" && isQuestNotStarted(liveStatus) &&
        (Skills.level("magic") < 13 || Skills.effective("magic") < 13 ||
         !LC_STRIKES.every(({ id, qty }) => (this.bankStock.get(id) ?? 0) >= qty)))
      return false;
    const now = Date.now();
    this.activeJob = {
      type: "native_quest",
      aioId: def.aioId,
      questName: def.name,
      partner: !!def.partnerGang,
      reason: reason || def.name,
      phase: "running",
      stage: "init",
      startedAt: now,
      lastProgressAt: now,
      lastRealSig: "",
      varpChanges: 0,
      journalDirty: true,
      journalAt: 0,
      journalTimeouts: 0,
      journalBlockedUntil: 0,
      journalText: "",

      stepFails: 0,
      data: {}
    };
    this.mode = "native_quest";
    this.status = `native quest: ${def.name}`;
    this.log(`starting native quest: ${def.name} (${def.aioId}, status=${liveStatus})`);
    return true;
  },

  async finishNativeQuest(job, completed, reason = "") {
    if (job?.aioId !== "eadgar")
      await questProtect(null);
    if (this.safespot) {
      await standDown(this.safespot);
      this.safespot = null;
    }
    this.questPartnerDrop?.(job?.aioId);
    const def = getNativeQuest(job?.aioId);
    if (def && typeof def.onFinish === "function") {
      try {
        await def.onFinish(this, job, completed);
      } catch (err) {
        rethrowStop(err);
        this.recordError(`nativeQuest:${def.aioId}:onFinish`, err);
      }
    }
    const mins = Math.max(0.1, (Date.now() - (job?.startedAt ?? Date.now())) / 60000).toFixed(1);
    if (completed) {
      this.log(`native quest COMPLETE: ${job.questName} in ${mins} min`);
      this.nativeQuestFails.delete(job.aioId);
      this.nativeQuestHolds.delete(job.aioId);
      this.questItemsShort.delete(job.aioId);
      this.questDeaths.delete(job.aioId);
      this.partnerQuestHolds.delete(job.aioId);
      this.lastQuestReadAt = 0;
      this.forceBankAudit = true;
      if (this.mesh)
        this.mesh.lastMilestoneSig = "";
    } else {
      this.log(`native quest stopped [${job.questName}] (${reason || "aborted"}) after ${mins} min — re-auditing`);
      this.nativeQuestFails.set(job.aioId, (this.nativeQuestFails.get(job.aioId) ?? 0) + 1);
      if (reason === "missing_items") {
        this.forceBankAudit = true;
        this.questItemsShort.add(job.aioId);
      }
      // Deduplicate failed attempts without requiring an inventory change to recover.
      if (reason === "not_ready")
        this.forceBankAudit = true;
      if (reason === "missing_items" || reason === "not_ready" || reason === "step_abort" || reason === "stuck_walk" || this.nativeQuestFails.get(job.aioId) >= 3)
        this.holdNativeQuest(job.aioId, reason);
      if (reason === "missing_prereq")
        this.lastQuestReadAt = 0;
    }
    this.activeJob = null;
    this.mode = "waiting";
    this.needsReaudit = true;
    if (!completed && (reason === "missing_items" || reason === "not_ready"))
      this.startResupplyWait(job.aioId);
  },

  async runNativeQuestJob() {
    const job = this.activeJob;
    if (!job || job.type !== "native_quest") {
      this.mode = "waiting";
      this.needsReaudit = true;
      return;
    }

    const def = getNativeQuest(job.aioId);
    if (!def) {
      await this.finishNativeQuest(job, false, "unregistered_quest");
      return;
    }

    if (this.hasUrgentQmInterrupt()) {
      this.questPartnerDrop?.(job.aioId);
      this.log(`native quest [${def.name}]: yielding immediately for Quartermaster interrupt`);
      this.activeJob = null;
      this.mode = "waiting";
      this.needsReaudit = true;
      return;
    }

    // 1. Check live quest completion before running another step
    const liveStatus = this.liveQuestStatusByAioId(def.aioId);
    if (isQuestComplete(liveStatus)) {
      await this.finishNativeQuest(job, true, "completed");
      return;
    }

    if (def.partnerGang && liveStatus === "unknown") {
      this.lastQuestReadAt = 0;
      await Execution.delayTicks(2);
      return;
    }
    // 2. Refresh quest journal ONLY when quest is already in progress (never hang on not_started quests!)
    const now = Date.now();
    if (isQuestNotStarted(liveStatus)) {
      job.journalDirty = false;
      job.journalAt = now;
    } else {
      const shouldRefreshJournal = (job.journalDirty || (now - job.journalAt >= QUEST_JOURNAL_REFRESH_MS))
        && now >= (job.journalBlockedUntil ?? 0) && !def.noJournalAt?.(localTile())
        && !job.data.ptrade?.windowSeen && !Bank.isOpen() && !ChatDialog.isOpen()
        && (!Game.inCombat() || !job.journalText); // resumed under attack: without a first look at it the quest never moves on
      if (shouldRefreshJournal) {
        let jr = null;
        try {
          jr = await readQuestJournal(def.name, 4500);
        } catch (err) {
          rethrowStop(err);
          this.recordError(`nativeQuest:${def.aioId}:journal`, err);
          jr = { timedOut: true, lines: [], text: "" };
        }
        if (jr.timedOut) {
          job.journalTimeouts = (job.journalTimeouts ?? 0) + 1;
          job.journalAt = Date.now();
          job.journalDirty = false;
          if (job.journalTimeouts >= 2) {
            job.journalBlockedUntil = Date.now() + 60000;
            this.log(`native quest [${def.name}]: Quests.journal timed out (${job.journalTimeouts}x) — continuing via live item/NPC state`);
          }
        } else {
          job.journalTimeouts = 0;
          if (jr.lines.length > 0)
            job.journalText = jr.text;
          job.journalAt = Date.now();
          job.journalDirty = false;
        }
      }
    }

    if (job.aioId !== "eadgar" && !(job.aioId === "scorpcatcher" && def.isCommitted?.(localTile())) && !Game.inCombat())
      await questProtect(null);

    // 3. Execute one state-machine tick of the native quest
    let outcome;
    try {
      if (def.partnerGang && job.data.ptrade && await this.questPartnerPending(job))
        return;
      if (def.partnerGang && isQuestNotStarted(liveStatus) && !job.data.partnerLock &&
          !await this.questPartnerStart(job, def)) {
        if (now - job.startedAt < 300000 && this.questPartnerWait(job, "a matching start ping")) {
          await Execution.delayTicks(1);
          return;
        }
        job.data.partnerWhy = "no matching start ping";
        outcome = "abort_partner";
      } else {
        outcome = await def.step(this, job);
      }
      if (job.data.fightNotReady) { // no weapon or too little food for the fight ahead: get them first
        job.data.fightNotReady = false;
        if (!outcome || outcome === "in_progress")
          outcome = "abort_not_ready";
      }
      job.stepFails = 0;
    } catch (err) {
      rethrowStop(err);
      job.stepFails = (job.stepFails ?? 0) + 1;
      this.recordError(`nativeQuest:${def.aioId}:step`, err);
      if (job.stepFails >= 5) {
        this.log(`native quest error diagnostic: ${questDiagnosticSnapshot(this, job)}`);
        await this.finishNativeQuest(job, false, "repeated_step_error");
        return;
      }
      await Execution.delayTicks(3);
      return;
    }

    if (outcome === "complete" || isQuestComplete(this.liveQuestStatusByAioId(def.aioId))) {
      await this.finishNativeQuest(job, true, "completed");
      return;
    }
    if (outcome === "abort_missing_prereq") {
      await this.finishNativeQuest(job, false, "missing_prereq");
      return;
    }
    if (outcome === "abort_missing_items") {
      await this.finishNativeQuest(job, false, "missing_items");
      return;
    }
    if (outcome === "abort_not_ready") {
      await this.finishNativeQuest(job, false, "not_ready");
      return;
    }
    if (outcome === "abort_crowded") {
      // Every place is taken by our own bots: do something else for two minutes. That is no failure of the quest.
      this.log(`native quest ${def.name}: every place is taken by our own bots - back in 2 min`);
      this.nativeQuestHolds.set(def.aioId, { reason: "crowded", retryAt: Date.now() + 120000, state: this.questRetryState("crowded") });
      this.questPartnerDrop?.(job.aioId);
      if (job.aioId !== "eadgar")
        await questProtect(null);
      this.activeJob = null;
      this.mode = "waiting";
      this.needsReaudit = true;
      return;
    }
    if (outcome === "abort_partner") {
      // Our partner bot did not come in time (or is gone): no failure of the quest, but a pause that grows each time.
      const holds = (this.partnerQuestHolds.get(def.aioId) ?? 0) + 1;
      this.partnerQuestHolds.set(def.aioId, holds);
      const waitMs = holds >= 3 ? 3600000 : 600000;
      this.log(`native quest ${def.name}: held ${waitMs / 60000} min - ${job.data.partnerWhy || "no partner bot"}`);
      this.status = `${def.name} held: ${job.data.partnerWhy || "no partner bot"}`;
      this.nativeQuestHolds.set(def.aioId, { reason: "partner", retryAt: Date.now() + waitMs, state: this.questRetryState("partner") });
      // Stay visible: two bots that both went silent here would never find each other again.
      this.questPartnerAd(def.aioId, { ready: true, running: false, paired: false, tx: null });
      this.activeJob = null;
      this.mode = "waiting";
      this.needsReaudit = true;
      return;
    }
    if (outcome === "abort") {
      this.log(`native quest abort diagnostic: ${questDiagnosticSnapshot(this, job)}`);
      await this.finishNativeQuest(job, false, "step_abort");
      return;
    }

    // 4. A place the quest cannot get to (questWalkedTo). The stall guard below does not see that, as such a bot may keep moving.
    if (job.data.stuckWalk) {
      this.log(`native quest STUCK on the way to ${job.data.stuckWalk}: ${questDiagnosticSnapshot(this, job)}`);
      await this.finishNativeQuest(job, false, "stuck_walk");
      return;
    }

    // 5. Real-progress stall guard (tracks stage, tile, inventory, XP, and varp transitions)
    const c = getTileCoords(localTile());
    const invSig = Inventory.items().filter(Boolean).map((i) => `${i.id}:${i.count ?? 1}`).join(",");
    const xpSum = SKILLS.reduce((s, sk) => s + Skills.xp(sk), 0);
    const realSig = `${job.stage}|${c ? `${c.x},${c.z},${c.level}` : "?"}|${invSig}|${xpSum}|${job.varpChanges}`;
    if (realSig !== job.lastRealSig) {
      job.lastRealSig = realSig;
      job.lastProgressAt = Date.now();
      this.noteObservedProgress(`quest:${def.aioId}:${job.stage}`);
    } else if (Date.now() - job.lastProgressAt >= QUEST_STALL_TIMEOUT_MS) {
      this.log(`native quest STALL (${Math.round(QUEST_STALL_TIMEOUT_MS / 1000)}s): ${questDiagnosticSnapshot(this, job)}`);
      await this.finishNativeQuest(job, false, `stalled_at_${job.stage}`);
      return;
    }

    await Execution.delayTicks(1);
  }
};
