// src/planner/audit.js: Skill-Scoped NPC Shopping & Ready-Quest-Only Quest Prep
import { Bank, Banking, Execution, Quests, Skills } from "@rs2b0t/api";
import { brimhavenRoom, inWaterfallDungeon, invUsed, localTile, safeDepositAllExcept, rethrowStop } from "../core/abiHelpers.js";
import { GAUNTLETS, MAX_XP, itemName, n } from "../data/items.js";
import { QUEST_CATALOG, QUEST_START, isQuestComplete, normQuest } from "../data/quests.js";
import { getNativeQuest } from "../quests/registry.js";
import { buildAccountCache, buildAccountPlan, evaluatePromotionReadiness } from "./accountPlan.js";
import { SKILLS, evaluateQuests, levelForXp, plan } from "./engine.js";
import { SKILL_MILESTONES } from "./skills/milestones.js";

export const auditMethods = {
  // --------------------------------------------------------------------------
  // Initial Bank Audit (nearest usable bank) + Inventory-First Plan Refresh
  // --------------------------------------------------------------------------
  async auditAtNearestBank() {
    await this.disembarkShipIfNeeded();
    if (brimhavenRoom(localTile()) || inWaterfallDungeon(localTile()))
      await this.leaveCampDungeonIfNeeded();
    const here = localTile();
    const tower = getNativeQuest("watchtower");
    if (tower?.needsTowerExit(here, this.towerExitAttempts > 0) && this.shouldAutoRunQuests()
        && QUEST_CATALOG.some((q) => q.aioId === "watchtower")
        && isQuestComplete(this.liveQuestStatusByAioId("watchtower"))) {
      // Never trap the bank audit in an infinite ladder retry loop.
      if ((this.towerExitAttempts ?? 0) < 6) {
        this.towerExitAttempts = (this.towerExitAttempts ?? 0) + 1;
        await tower.recoverTowerExit(this);
        return;
      }
      if (this.towerExitAttempts === 6) {
        this.log("Watch Tower: ladder recovery exhausted, returning to normal bank routing");
        this.towerExitAttempts++;
      }
    } else {
      this.towerExitAttempts = 0;
    }
    // Restarted inside a finished quest that the walker cannot leave: let the quest lead the way out.
    const inside = QUEST_CATALOG.map((q) => getNativeQuest(q.aioId)).find((q) => q?.leaveAfterwards && here && q.isCommitted(here));
    if (inside && this.auditWalkFails < 2 && isQuestComplete(this.liveQuestStatusByAioId(inside.aioId))) {
      this.auditWalkFails++;
      await inside.onFinish(this, { type: "native_quest", aioId: inside.aioId, data: {} });
      return;
    }
    // Right after a login every quest still reads "not started". Without this wait a bot that comes up inside a quest area
    // spends minutes looking for the way to a bank, among whatever attacks it there.
    if (!this.questLogAwaited) {
      this.questLogAwaited = true;
      if (here && QUEST_CATALOG.some((q) => getNativeQuest(q.aioId)?.isCommitted?.(here)))
        await Execution.delayUntil(() => !!this.questStoodIn(), 8000);
    }
    const offSurface = !!here && ((here.level ?? 0) > 0 || here.z >= 6400);
    if ((offSurface || this.auditWalkFails >= 2 || this.questStoodIn()) && this.resumeQuestInPlace())
      return;
    const bank = this.resolveNearestBank();
    if (!await this.walkToNearestBank(bank)) {
      this.auditWalkFails++;
      return;
    }
    this.auditWalkFails = 0;
    this.questsResumed.clear();
    this.status = `auditing bank & quests at ${bank.name}`;
    if (!Bank.isOpen() && !await Banking.open({ log: (m) => this.log(m) })) {
      this.auditFails = (this.auditFails ?? 0) + 1;
      await Execution.delayTicks(5);
      if (this.auditFails >= 5) {
        this.log(`audit: could not open ${bank.name} after ${this.auditFails} tries — refreshing from local state and retrying bank audit in 60s`);
        this.auditFails = 0;
        this.forceBankAudit = false;
        this.auditBankRetryAt = Date.now() + 60000;
        await this.refreshPlanFromLocalState(false);
      }
      return;
    }
    if (!await Bank.waitReady(6000, (m) => this.log(m))) {
      this.auditFails = (this.auditFails ?? 0) + 1;
      try { if (Bank.isOpen()) await Bank.close(); } catch (err) { rethrowStop(err); this.recordError("audit:auditAtNearestBank", err); }
      await Execution.delayTicks(4);
      return;
    }

    await safeDepositAllExcept(this.keepNamesInPack());
    this.captureOpenBankSnapshot(false);
    if (!await Bank.close()) {
      await Execution.delayTicks(3);
      return;
    }

    this.auditFails = 0;
    this.auditBankRetryAt = 0;
    this.hasAuditedBankOnce = true;
    this.forceBankAudit = false;
    // Publish bank/inv/equip snapshot right away so mesh peers see the initial bank even if plan refresh aborts.
    // writeMeshBankCache() preserves any existing order when questMap has not been read yet.
    this.writeMeshBankCache?.();
    await this.refreshPlanFromLocalState(true);
  },

  startedQuests() {
    return QUEST_CATALOG.filter((q) => getNativeQuest(q.aioId) && !this.isSkipped?.(`quest:${q.aioId}`) && this.liveQuestStatusByAioId(q.aioId) === "in_progress");
  },

  // With several quests started, only the one whose closed-off area we stand in knows the way on.
  questStoodIn() {
    const here = localTile();
    return here ? this.startedQuests().find((q) => !this.questsResumed.has(q.aioId) && getNativeQuest(q.aioId).isCommitted?.(here)) ?? null : null;
  },

  // Started or left in the middle of a quest, often somewhere with no plain walk to a bank.
  // The quest's own steps know the way out, so hand over to it and do the bank scan later.
  resumeQuestInPlace() {
    if (!this.shouldAutoRunQuests())
      return false;
    const quest = this.questStoodIn() ?? this.startedQuests().find((q) => !this.questsResumed.has(q.aioId));
    if (!quest) {
      this.questsResumed.clear(); // all had a go: try the walk again before another round
      this.auditWalkFails = 0;
      return false;
    }
    this.questsResumed.add(quest.aioId);
    if (!this.startNativeQuest(quest.aioId, "resuming where we stand"))
      return false;
    this.activeJob.beforeAudit = true;
    return true;
  },

  async refreshPlanFromLocalState(fromBankAudit = false) {
    if (Bank.isOpen())
      await Bank.close();
    const rawStock = this.syncLiveStockFromCache();

    const xp = Object.fromEntries(SKILLS.map((skill) => [skill, Skills.xp(skill)]));
    if (fromBankAudit || this.questMap.size === 0 || Date.now() - this.lastQuestReadAt > 120000) {
      this.questMap = await this.readQuestLog();
      this.lastQuestReadAt = Date.now();
    }

    const prepQuests = this.shouldPrepQuests();
    let currentQp = null;
    try {
      const qpVal = Quests.points();
      if (typeof qpVal === "number" && Number.isFinite(qpVal))
        currentQp = qpVal;
    } catch (err) { this.recordError("audit:refreshPlanFromLocalState", err); }
    const { questStatuses, readyForAIOQuester, questNeeds, readyQuestNeeds, questReserved, remainingStock } = evaluateQuests(xp, rawStock, this.questMap, prepQuests, currentQp, this.getQuestMode(), this.questItemsShort, this.suppliedQuestIds());
    this.questStatuses = questStatuses;
    // Keep the legacy property for consumers, but only advertise runnable native modules.
    this.readyForAIOQuester = questStatuses
      .filter((qs) => qs.state === "READY_FOR_AIOQUESTER" && getNativeQuest(qs.quest.aioId))
      .map((qs) => qs.quest.name);
    this.questReserved = questReserved;

    const reports = plan({
      xp,
      stock: remainingStock,
      gauntlets: rawStock.has(GAUNTLETS),
      burn: 0.05,
      questMap: this.questMap
    });
    this.reports = reports;

    this.wantedMap.clear();
    this.readyQuestNeeds = new Map;
    this.questWantedIds.clear();

    for (const [id, qty] of questNeeds.entries()) {
      if (qty > 0)
        this.wantedMap.set(id, (this.wantedMap.get(id) ?? 0) + qty);
    }
    // Only quests that ALREADY meet all skill & QP requirements (state === "NEEDS_ITEMS") trigger urgent NPC shopping / pickups!
    for (const [id, qty] of readyQuestNeeds.entries()) {
      if (qty > 0) {
        this.readyQuestNeeds.set(id, qty);
        this.questWantedIds.add(id);
      }
    }
    if (prepQuests) { // with quests off nothing is collected for them, and the jobs for it would end and start again for ever
      this.focusQuestNeeds();
      this.expandSupplyNeeds();
    }

    // Ring of Forging (2568) requirement tracking for hub trading (never added to questWantedIds / NPC pre-buying).
    if (this.ringOfForgingCap() > 0 && (xp.smithing ?? 0) < MAX_XP && (rawStock.get(2568) ?? 0) < 1) {
      const hasIronOrReady = (rawStock.get(440) ?? 0) > 0 || levelForXp(xp.smithing ?? 0) >= 15;
      if (hasIronOrReady) {
        const rofMissing = [];
        const addRofNeed = (id, qty) => {
          const cur = rawStock.get(id) ?? 0;
          if (cur < qty) {
            const need = qty - cur;
            this.wantedMap.set(id, Math.max(this.wantedMap.get(id) ?? 0, need));
            rofMissing.push(`${need} x ${itemName(id)}`);
          }
        };
        if ((rawStock.get(1641) ?? 0) < 1) {
          addRofNeed(1592, 1);
          if ((rawStock.get(2357) ?? 0) < 1 && (rawStock.get(444) ?? 0) < 1)
            addRofNeed(444, 1);
          if ((rawStock.get(1603) ?? 0) < 1 && (rawStock.get(1619) ?? 0) < 1)
            addRofNeed(1603, 1);
          if ((rawStock.get(1619) ?? 0) >= 1 && (rawStock.get(1603) ?? 0) < 1)
            addRofNeed(1755, 1);
        }
        addRofNeed(564, 1);
        if ((rawStock.get(1387) ?? 0) < 1)
          addRofNeed(554, 5);
        if (rofMissing.length > 0 && (!this.reported || fromBankAudit))
          this.log(`Ring of forging prep needs: ${rofMissing.join(", ")} (Craft 34 + Magic 49)`);
      }
    }

    for (const [id, qty] of this.extraWanted) {
      if ((rawStock.get(id) ?? 0) >= qty)
        this.extraWanted.delete(id);
      else
        this.wantedMap.set(id, Math.max(this.wantedMap.get(id) ?? 0, qty - (rawStock.get(id) ?? 0)));
    }

    const firstReport = !this.reported;
    const sourceLabel = fromBankAudit ? `Bank Audit @ ${this.activeBankInfo.name}` : "Inventory + Cached Bank Scan";
    this.log(`--- MaxPlanner ${sourceLabel} | Coins: ${n(this.coins)}gp (spendable: ${n(this.spendableCoins())}gp) ---`);

    const doneQuests = questStatuses.filter((q) => q.state === "COMPLETE").length;
    for (const qs of questStatuses) {
      if (qs.state === "COMPLETE")
        continue;
      if (qs.state === "UNVERIFIED") {
        if (fromBankAudit || firstReport)
          this.log(`quest UNVERIFIED (log unreadable, nothing planned): ${qs.quest.name}`);
      } else if (qs.state === "READY_FOR_AIOQUESTER") {
        const start = QUEST_START[normQuest(qs.quest.name)];
        const where = qs.rawStatus === "inProgress"
          ? "already started - resume it"
          : start ? `start: ${start.who}, ${start.where}` : "not started";
        this.log(`quest requirements met: ${qs.quest.name} (${where}) -> ${qs.quest.unlocks}`);
      } else if (qs.state === "NEEDS_ITEMS") {
        const list = qs.missingItems.map((i) => `${n(i.qty)} x ${itemName(i.id)}`).join(", ");
        this.log(`quest NEEDS ITEMS: ${qs.quest.name} -> ${list}`);
      } else if (firstReport) {
        const list = qs.missingSkills.join(", ");
        this.log(`quest NEEDS SKILLS: ${qs.quest.name} -> ${list}`);
      }
    }

    for (const row of reports) {
      if (firstReport || (fromBankAudit && row.need.length > 0))
        this.log(`${row.skill} ${levelForXp(row.xp)}: bank+pack worth ${n(row.banked)} xp, short ${n(row.short)}`);
      for (const item of row.need) {
        this.wantedMap.set(item.id, (this.wantedMap.get(item.id) ?? 0) + item.qty);
        if (firstReport)
          this.log(`  need ${n(item.qty)} x ${itemName(item.id)}`);
      }
      if (firstReport) {
        for (const note of row.notes)
          this.log(`  ${note}`);
      }
    }

    // Build per-skill cached-bank Game Plans (fastest XP first, chaining tanning/spinning/cutting/identifying)
    this.skillPlans = this.buildSkillGamePlans(xp, remainingStock, rawStock.has(GAUNTLETS));
    if (firstReport || fromBankAudit)
      this.logSkillGamePlans();

    // Shadow comparison (logging only): evaluate pure buildAccountPlan() without changing live selection.
    if (firstReport || fromBankAudit) {
      try {
        const shadowCache = buildAccountCache({
          rev: this.order?.rev ?? 0,
          capturedAt: Date.now(),
          xp,
          stock: remainingStock, // quest reservations are already off; passing questReserved too would take them off twice
          questMap: this.questMap,
          qp: currentQp,
          questStatuses,
          readyQuestNeeds: this.readyQuestNeeds,
          hasGauntlets: rawStock.has(GAUNTLETS),
          disabledSkills: [...this.getDisabledSkillsSet()]
        });
        const shadowPlan = buildAccountPlan(shadowCache, {
          milestones: SKILL_MILESTONES,
          questMode: this.getQuestMode(),
          bankPlanPriority: this.settings.str("bankPlanPriority", "normal"),
          ringOfForgingCap: this.ringOfForgingCap(),
          lawRuneCap: this.lawRuneCap(),
          canExecuteRecipe: (rc) => {
            const tp = this.trainSteps?.(rc);
            return !!tp && (tp.kind === "bank_spin" ? !!this.resolveSpinWheel?.() : tp.tools.every((tid) => this.hasToolOrFreeSpawn(tid)));
          },
          canTan: () => !!this.resolveTanner() && this.hasToolOrFreeSpawn(1733) && ((remainingStock.get(1734) ?? 0) > 0 || this.hasToolOrFreeSpawn(1734))
        });
        if (shadowPlan.recommended) {
          const rec = shadowPlan.recommended;
          const stop = shadowPlan.stopCondition;
          const cmp = evaluatePromotionReadiness(shadowPlan, this.focus);
          const stats = (this.shadowStats ??= { compared: 0, agreed: 0 });
          if (this.focus) {
            stats.compared++;
            if (cmp.agree)
              stats.agreed++;
          }
          const pct = stats.compared > 0 ? `, agree=${Math.round((stats.agreed / stats.compared) * 100)}% (${stats.agreed}/${stats.compared})` : "";
          this.log(`[SHADOW PLAN] rec=${rec.key} (score=${rec.score}) — ${rec.reason}${stop ? ` [stop: ${stop.kind}:${stop.target}]` : ""} [${cmp.deltaKind}${pct}]`);
        }
      } catch (err) { this.recordError("audit:shadowAccountPlan", err); }
    }

    const maxed = reports.filter((row) => row.xp >= MAX_XP).length;
    const covered = reports.filter((row) => row.short === 0).length - maxed;
    const activePlanCount = [...this.skillPlans.values()].filter((p) => p.steps.some((s) => s.executable)).length;
    this.summary = [
      `99s: ${maxed}/${SKILLS.length} | Banked: ${covered} | Ready Plans: ${activePlanCount} | Coins: ${n(this.coins)}gp`,
      `Quests: ${doneQuests}/${QUEST_CATALOG.length} done | Requirements met: ${readyForAIOQuester.length}`,
      `Needs: ${this.wantedMap.size} items (${this.questWantedIds.size} quest/tool priority)`
    ];

    this.summaryLine = `Coins ${n(this.coins)} | Quests ${doneQuests}/${QUEST_CATALOG.length} | 99s ${maxed}/${SKILLS.length} | Needs ${this.wantedMap.size} items`;
    this.reported = true;
    this.needsReaudit = false;

    // Rapid Re-Audit Throttle: pace rapid zero-progress re-audits with a short tick delay (no cooldowns).
    if (!fromBankAudit) {
      const nowMs = Date.now();
      const tCur = localTile();
      const progSig = `${SKILLS.reduce((s, k) => s + (xp[k] ?? 0), 0)}|${invUsed()}|${tCur ? `${tCur.x},${tCur.z},${tCur.level ?? 0}` : ""}`;
      if (this.reauditThrash.sig !== progSig) {
        this.reauditThrash.sig = progSig;
        this.reauditThrash.hits = [nowMs];
      } else {
        this.reauditThrash.hits = this.reauditThrash.hits.filter((t) => nowMs - t < 20000);
        this.reauditThrash.hits.push(nowMs);
        if (this.reauditThrash.hits.length >= 4) {
          this.log(`THRASH GUARD: ${this.reauditThrash.hits.length} rapid re-audits in 20s with no progress (${this.stallDetails()}) — retrying after short delay`);
          this.reauditThrash.hits = [];
          await Execution.delayTicks(5);
        }
      }
    } else {
      this.reauditThrash.hits = [];
    }

    // Build single authoritative AccountSnapshot for the unified Activity Registry scheduler
    this.snapshot = this.buildAccountSnapshot({
      xp,
      rawStock,
      qp: currentQp,
      questStatuses,
      readyForAIOQuester: this.readyForAIOQuester
    });

    if (fromBankAudit)
      this.meshPublishSupplyDigest(true);

    await this.routeAfterPlanRefresh(this.snapshot);
  },

  async routeAfterPlanRefresh(snap = null) {
    this.activeJob = null;
    this.pendingOrder = null;
    this.jobTripsDone = 0;
    const s = snap ?? this.getSnapshot(true);
    await this.scheduleNextActivity(s, { includeDelegates: true, skipAtHubListen: false });
  },

  // Read the quest tab and make sure it is real before anything is planned from it.
  async readQuestLog() {
    let rows = [];
    for (let attempt = 0; attempt < 4; attempt++) {
      rows = Quests.all();
      const readable = rows.filter((q) => q.status !== "unknown").length;
      if (rows.length > 0 && readable > 0)
        break;
      this.log(`quest log not readable yet (rows=${rows.length}, readable=${readable}) - retrying`);
      await Execution.delayTicks(4);
    }
    const map = new Map(rows.map((q) => [normQuest(q.name), q.status]));
    const count = (status) => rows.filter((q) => q.status === status).length;
    let qp = "?";
    try {
      qp = String(Quests.points());
    } catch (err) { this.recordError("audit:readQuestLog", err); }
    this.log(`quest log: ${rows.length} quests (${count("complete")} complete, ${count("inProgress")} in progress, ${count("notStarted")} not started, ${count("unknown")} unreadable) | ${qp} QP`);
    const unreadable = QUEST_CATALOG.filter((q) => (map.get(normQuest(q.name)) ?? "unknown") === "unknown").map((q) => q.name);
    if (unreadable.length)
      this.log(`quest log check: not found or unreadable: ${unreadable.join(", ")} (rows seen: ${rows.slice(0, 6).map((q) => q.name).join(" | ")}...)`);
    return map;
  },

  // --------------------------------------------------------------------------
  // Self-Sufficiency Planner
  // --------------------------------------------------------------------------
  async chooseNextSelfSufficientJob() {
    const snap = this.getSnapshot(true);
    await this.scheduleNextActivity(snap, { includeDelegates: false, skipAtHubListen: true });
  }
};
