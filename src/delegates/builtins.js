// src/delegates/builtins.js: Built-in delegates and quest status
import { Bank, Banking, Execution, Inventory, Quests, SettingsStore, Shop, Tile, Trade } from "@rs2b0t/api";
import { invCountById, isInWhiteWolfPass, localTile, safeDepositAllExcept, safeWithdrawById, rethrowStop, settleWithin } from "../core/abiHelpers.js";
import { CLUE_LIKE_IDS, FOOD_PREF, itemName, lcName } from "../data/items.js";
import { QUEST_CATALOG, normQuest, normalizeQuestStatus } from "../data/quests.js";
import { getNativeQuest } from "../quests/registry.js";
import { WOLF_SAFE_LEVEL } from "../services/navigation/boatBridge.js";

const DELEGATE_ALIASES = {
  AIOQuester: ["AIOQuester", "AioQuester", "Quester"],
  ClueSolver: ["ClueSolver", "Clues"],
  BankSorter: ["BankSorter", "SortBank"],
  RangingGuild: ["RangingGuild", "RangeGuild"],
  TickWoodcutter: ["TickWoodcutter", "3TickWoodcutter"],
  JiveDragons: ["JiveDragons", "Dragons"]
};

// Stops that come from the user or the client itself. They end MaxPlanner, not just the built-in that is running.
const CLIENT_STOP_RE = /^(?:stop button|world switch|logout|reload script|multibox|stall guard)/i;

const KNOWN_DELEGATES = Object.keys(DELEGATE_ALIASES).filter((name) => name !== "AIOQuester");

function sanitizeDelegateOverride(key, value, def) {
  if (!def || typeof def !== "object")
    return { ok: true, value };

  switch (def.type) {
    case "boolean": {
      if (typeof value !== "boolean")
        return { ok: false, reason: `expected boolean, got ${typeof value}` };
      return { ok: true, value };
    }
    case "number": {
      if (typeof value !== "number" || !Number.isFinite(value))
        return { ok: false, reason: `expected finite number, got ${String(value)}` };
      let v = value;
      if (typeof def.min === "number")
        v = Math.max(def.min, v);
      if (typeof def.max === "number")
        v = Math.min(def.max, v);
      return { ok: true, value: v, clamped: v !== value };
    }
    case "string": {
      if (typeof value !== "string")
        return { ok: false, reason: `expected string, got ${typeof value}` };
      if (Array.isArray(def.options) && def.options.length > 0 && !def.allowCustomOption) {
        const wanted = value.trim().toLowerCase();
        const match = def.options.find((opt) => typeof opt === "string" && opt.toLowerCase() === wanted);
        if (match === undefined)
          return { ok: false, reason: `option "${value}" not in schema [${def.options.slice(0, 6).join(", ")}${def.options.length > 6 ? ", ..." : ""}]` };
        return { ok: true, value: match };
      }
      return { ok: true, value };
    }
    case "string[]": {
      if (!Array.isArray(value))
        return { ok: false, reason: `expected string[], got ${typeof value}` };
      const clean = value.filter((item) => typeof item === "string" && item.trim().length > 0);
      if (Array.isArray(def.options) && def.options.length > 0 && !def.allowCustomOption) {
        const accepted = [];
        const rejected = [];
        for (const item of clean) {
          const wanted = item.trim().toLowerCase();
          const match = def.options.find((opt) => typeof opt === "string" && opt.toLowerCase() === wanted);
          if (match !== undefined)
            accepted.push(match);
          else
            rejected.push(item);
        }
        if (clean.length > 0 && accepted.length === 0)
          return { ok: false, reason: `none of [${rejected.slice(0, 4).join(", ")}] exist in schema options` };
        return { ok: true, value: accepted, droppedItems: rejected };
      }
      return { ok: true, value: clean };
    }
    case "tile": {
      if (value instanceof Tile)
        return { ok: true, value };
      if (value && typeof value === "object" && typeof value.x === "number" && typeof value.z === "number")
        return { ok: true, value: new Tile(value.x, value.z, typeof value.level === "number" ? value.level : 0) };
      return { ok: false, reason: "expected Tile or {x,z,level}" };
    }
    default:
      return { ok: true, value };
  }
}

export const delegateMethods = {
  // ---- Hardened Built-In Script Delegator Engine (Phase 1 / v9.3) ------------------------------
  getBuiltinMeta(scriptName) {
    try {
      const reg = globalThis?.rs2b0t?.registry;
      if (!reg)
        return null;
      const aliases = DELEGATE_ALIASES[scriptName] ?? [scriptName];
      if (typeof reg.get === "function") {
        for (const candidate of aliases) {
          const hit = reg.get(candidate);
          if (hit && typeof hit.create === "function")
            return hit;
        }
      }
      if (typeof reg.list === "function") {
        const wantedSet = new Set(aliases.map((a) => String(a).toLowerCase()));
        const list = reg.list() ?? [];
        for (const entry of list) {
          if (entry && typeof entry.create === "function" && wantedSet.has(String(entry.name ?? "").toLowerCase()))
            return entry;
        }
      }
    } catch (err) { this.recordError("builtins:getBuiltinMeta", err); }
    return null;
  },

  logDelegateHealth() {
    const present = [];
    const missing = [];
    for (const name of KNOWN_DELEGATES) {
      if (this.getBuiltinMeta(name))
        present.push(name);
      else
        missing.push(name);
    }
    if (missing.length === 0) {
      this.log(`Delegates ready: ${present.length}/${KNOWN_DELEGATES.length} built-ins verified in rs2b0t.registry`);
    } else {
      this.log(`Delegates ready: ${present.length}/${KNOWN_DELEGATES.length} | Missing (${missing.length}): ${missing.join(", ")} — native fallbacks active`);
    }
  },

  recordDelegateFailure(key) {
    const k = String(key || "delegate");
    const count = (this.delegateFailures.get(k) ?? 0) + 1;
    this.delegateFailures.set(k, count);
    return count;
  },

  clearDelegateFailure(key) {
    if (key)
      this.delegateFailures.delete(String(key));
  },

  buildBuiltinSettingsValidated(meta, overrides = {}, requiredKeys = []) {
    let baseRaw = {};
    const schema = meta?.settingsSchema && typeof meta.settingsSchema === "object" ? meta.settingsSchema : null;
    const hasSchemaKeys = !!(schema && Object.keys(schema).length > 0);
    const warnings = [];
    const droppedKeys = [];

    try {
      if (schema)
        baseRaw = { ...SettingsStore.resolve(meta.name, schema) };
    } catch (err) { this.recordError("builtins:buildBuiltinSettingsValidated", err); }

    if (schema) {
      for (const [k, def] of Object.entries(schema)) {
        if (baseRaw[k] === undefined && def && "default" in def)
          baseRaw[k] = def.default;
      }
    }

    if (overrides && typeof overrides === "object") {
      for (const [k, v] of Object.entries(overrides)) {
        if (v === undefined)
          continue;
        if (hasSchemaKeys) {
          if (!Object.prototype.hasOwnProperty.call(schema, k)) {
            droppedKeys.push(k);
            warnings.push(`unknown setting "${k}" (not in ${meta.name} settingsSchema)`);
            continue;
          }
          const check = sanitizeDelegateOverride(k, v, schema[k]);
          if (!check.ok) {
            droppedKeys.push(k);
            warnings.push(`invalid "${k}": ${check.reason}`);
            continue;
          }
          if (check.droppedItems && check.droppedItems.length > 0)
            warnings.push(`filtered ${check.droppedItems.length} unsupported option(s) from "${k}"`);
          baseRaw[k] = check.value;
        } else {
          baseRaw[k] = v;
        }
      }
    }

    const missingRequired = (Array.isArray(requiredKeys) ? requiredKeys : [])
      .filter((rk) => droppedKeys.includes(rk));

    const bag = {
      bool: (k, fb = false) => (typeof baseRaw[k] === "boolean" ? baseRaw[k] : fb),
      num: (k, fb = 0) => (typeof baseRaw[k] === "number" && Number.isFinite(baseRaw[k]) ? baseRaw[k] : fb),
      str: (k, fb = "") => (typeof baseRaw[k] === "string" ? baseRaw[k] : fb),
      list: (k, fb = []) => (Array.isArray(baseRaw[k]) ? baseRaw[k] : fb),
      tile: (k, fb) => (baseRaw[k] instanceof Tile ? baseRaw[k] : fb),
      raw: () => ({ ...baseRaw })
    };

    return {
      bag,
      warnings,
      criticalDrop: missingRequired.length > 0,
      missingRequired
    };
  },

  // Re-entrancy-safe, ref-counted guard around ScriptRunner.stop/fail ONLY while a delegated
  // built-in runs onStart()/loop(), preventing stale or nested calls from clobbering originals
  // or stopping MaxPlanner itself.
  async withRunnerGuard(d, fn) {
    const runner = globalThis?.rs2b0t?.runner;
    const state = this._runnerGuardState ?? (this._runnerGuardState = {
      depth: 0,
      stack: [],
      runner: null,
      hasOwnStop: false,
      hasOwnFail: false,
      origStop: null,
      origFail: null,
      wrappedStop: null,
      wrappedFail: null
    });

    let entered = false;
    if (runner && typeof runner.stop === "function") {
      try {
        if (state.depth === 0) {
          state.runner = runner;
          state.hasOwnStop = Object.prototype.hasOwnProperty.call(runner, "stop");
          state.hasOwnFail = Object.prototype.hasOwnProperty.call(runner, "fail");
          state.origStop = runner.stop;
          state.origFail = typeof runner.fail === "function" ? runner.fail : null;
          const makeGuardWrapper = (origFn, fallbackReason, markFailed) => (reason = fallbackReason) => {
            const top = state.stack[state.stack.length - 1];
            if (top && !top.finished && !CLIENT_STOP_RE.test(String(reason))) {
              top.finished = true;
              if (markFailed)
                top.failed = true;
              top.finishReason = String(reason || fallbackReason);
              return;
            }
            if (typeof origFn === "function")
              return origFn.call(runner, reason);
          };
          state.wrappedStop = makeGuardWrapper(state.origStop, "finished", false);
          runner.stop = state.wrappedStop;
          if (state.origFail) {
            state.wrappedFail = makeGuardWrapper(state.origFail, "failed", true);
            runner.fail = state.wrappedFail;
          }
        }
        state.stack.push(d);
        state.depth++;
        entered = true;
      } catch (err) {
        this.recordError("builtins:withRunnerGuard", err);
        entered = false;
      }
    }

    try {
      return await fn();
    } finally {
      if (entered) {
        const idx = state.stack.lastIndexOf(d);
        if (idx >= 0)
          state.stack.splice(idx, 1);
        state.depth = Math.max(0, state.depth - 1);
        if (state.depth === 0 && state.runner) {
          const r = state.runner;
          try {
            if (r.stop === state.wrappedStop) {
              if (state.hasOwnStop)
                r.stop = state.origStop;
              else
                delete r.stop;
            }
          } catch (err) { this.recordError("builtins:withRunnerGuard", err); }
          if (state.origFail) {
            try {
              if (r.fail === state.wrappedFail) {
                if (state.hasOwnFail)
                  r.fail = state.origFail;
                else
                  delete r.fail;
              }
            } catch (err) { this.recordError("builtins:withRunnerGuard", err); }
          }
          state.runner = null;
          state.origStop = null;
          state.origFail = null;
          state.wrappedStop = null;
          state.wrappedFail = null;
        }
      }
    }
  },

  // Runs one onStart()/loop() call of a built-in. A call that overruns its time limit cannot be cancelled: its window is
  // closed, and if it still runs 10 seconds later the main loop does nothing until it has ended. The runner guard stays on for just as long.
  async runDelegateStep(d, fn, label) {
    const running = this.withRunnerGuard(d, fn);
    if (!(d.stepTimeoutMs > 0)) {
      await running;
      return;
    }
    const step = await settleWithin(running, d.stepTimeoutMs);
    if (step.error)
      throw step.error;
    if (!step.done) {
      await this.closeLingeringModals(); // most calls give up once their window closes
      if (!await Execution.delayUntil(() => step.done, 10000))
        this.overrunStep = step;
      throw new Error(`${d.scriptName}.${label} timed out after ${Math.round(d.stepTimeoutMs / 1000)}s`);
    }
  },

  async startBuiltin(scriptName, options = {}) {
    // MaxPlanner owns quest progression, including when a native module is missing.
    if (DELEGATE_ALIASES.AIOQuester.some((alias) => lcName(alias) === lcName(scriptName)))
      return false;
    const {
      overrides = {},
      requiredKeys = [],
      reason = "delegated",
      maxMinutes = 60,
      stepTimeoutMs = 0,
      embeddedMode = null,
      keepBankOpenOnFinish = false,
      failureKey = scriptName,
      stopCheck = null,
      onComplete = null
    } = options;

    const meta = this.getBuiltinMeta(scriptName);
    if (!meta || typeof meta.create !== "function") {
      const warnKey = `missing:${scriptName}`;
      if (!this.delegateWarned.has(warnKey)) {
        this.delegateWarned.add(warnKey);
        this.log(`delegate: "${scriptName}" not found in rs2b0t.registry — using native fallback`);
      }
      return false;
    }

    const validated = this.buildBuiltinSettingsValidated(meta, overrides, requiredKeys);
    if (validated.warnings.length > 0) {
      this.log(`delegate [${meta.name}] schema check: ${validated.warnings.join("; ")}`);
    }
    if (validated.criticalDrop) {
      this.recordDelegateFailure(failureKey);
      this.log(`delegate [${meta.name}] aborted start — required setting(s) [${validated.missingRequired.join(", ")}] rejected by schema; falling back`);
      return false;
    }

    this.stopBuiltin("switching delegate");
    const d = {
      scriptName: meta.name || scriptName,
      canonicalName: scriptName,
      reason,
      bot: null,
      startedAt: Date.now(),
      maxMinutes,
      stepTimeoutMs,
      embeddedMode,
      keepBankOpenOnFinish,
      failureKey,
      finished: false,
      failed: false,
      finishReason: "",
      stopCheck,
      onComplete
    };

    try {
      const bot = meta.create(validated.bag);
      if (!bot || typeof bot.loop !== "function") {
        throw new Error(`invalid bot instance returned by ${meta.name}.create() (missing loop())`);
      }
      bot.settings = validated.bag;
      if (typeof bot.bindLog === "function")
        bot.bindLog((msg) => this.log(`[${d.scriptName}] ${msg}`));
      if (typeof bot.bindFinish === "function") {
        bot.bindFinish((why) => {
          if (d.finished || this.delegate !== d)
            return;
          d.finished = true;
          d.finishReason = String(why || "finished");
        });
      }
      d.bot = bot;
      this.delegate = d;
      if (!d.embeddedMode) {
        this.activeJob = null;
        this.pendingOrder = null;
        this.mode = "delegate";
      } else {
        this.mode = d.embeddedMode;
      }
      this.status = `${d.scriptName}: ${reason}`;
      this.log(`=== DELEGATING TO ${d.scriptName} (${reason}) ===`);
      if (typeof bot.onStart === "function")
        await this.runDelegateStep(d, () => bot.onStart(), "onStart()");
      if (d.finished || d.failed) {
        const why = d.finishReason || (d.failed ? "onStart failed" : "finished during onStart");
        await this.finishBuiltinDelegate(d, why, d.failed);
        return !d.failed;
      }
      return true;
    } catch (err) {
      rethrowStop(err);
      const msg = err?.message ?? String(err);
      this.log(`${d.scriptName} failed to start: ${msg} — falling back`);
      this.stopBuiltin("start error");
      await this.closeLingeringModals();
      this.recordDelegateFailure(failureKey);
      return false;
    }
  },

  async closeLingeringModals() {
    try { if (Shop.isOpen()) await Shop.close(); } catch (err) { rethrowStop(err); this.recordError("builtins:closeLingeringModals", err); }
    try { if (Bank.isOpen()) await Bank.close(); } catch (err) { rethrowStop(err); this.recordError("builtins:closeLingeringModals", err); }
    try { if (Trade.active()) await Trade.decline(); } catch (err) { rethrowStop(err); this.recordError("builtins:closeLingeringModals", err); }
  },

  stopBuiltin(reason = "done") {
    const d = this.delegate;
    this.delegate = null;
    if (this.mode === "delegate")
      this.mode = "waiting";
    if (!d?.bot)
      return;
    const bot = d.bot;
    try {
      if (typeof bot.onStop === "function")
        bot.onStop();
    } catch (err) {
      this.log(`${d.scriptName} onStop error (ignored): ${err?.message ?? err}`);
    }
    try {
      if (typeof bot.disposeSubscriptions === "function")
        bot.disposeSubscriptions();
    } catch (err) { this.recordError("builtins:stopBuiltin", err); }
    this.log(`${d.scriptName} stopped (${reason})`);
  },

  async finishBuiltinDelegate(d, why, failed = false) {
    const elapsedMs = Date.now() - d.startedAt;
    const isFailed = Boolean(failed || d.failed);
    const outcome = {
      scriptName: d.scriptName,
      reason: why,
      failed: isFailed
    };
    this.stopBuiltin(why);
    let capturedOpenBank = false;
    if (!isFailed && Bank.isOpen() && !d.keepBankOpenOnFinish) {
      try {
        await this.closeBankAndSync();
        capturedOpenBank = true;
      } catch (err) { rethrowStop(err); this.recordError("builtins:finishBuiltinDelegate", err); }
    }
    if (isFailed)
      await this.closeLingeringModals();

    if (typeof d.onComplete === "function") {
      try {
        d.onComplete(outcome);
      } catch (err) {
        this.log(`${d.scriptName} onComplete error: ${err?.message ?? err}`);
      }
    }

    if (isFailed) {
      const count = this.recordDelegateFailure(d.failureKey);
      this.log(`${d.scriptName} failure #${count} [${d.failureKey}] (${why}) — re-auditing`);
    } else if (elapsedMs >= 5000) {
      this.clearDelegateFailure(d.failureKey);
    }

    this.saveState(true);

    if (d.embeddedMode) {
      this.mode = d.embeddedMode;
      this.status = `${d.scriptName} ${isFailed ? "failed" : "finished"} (${why}) - continuing QM bank sync`;
      return;
    }

    // Skip redundant bank walk if we already captured the open bank on clean finish OR delegate stalled/crashed quickly!
    const skipAudit = capturedOpenBank || (isFailed && elapsedMs < 60000);
    this.forceBankAudit = !skipAudit;
    this.needsReaudit = true;
    this.mode = skipAudit ? "waiting" : "audit";
    this.deadline = 0;
    this.status = `${d.scriptName} ${isFailed ? "failed" : "finished"} (${why}) - ${skipAudit ? "resuming immediately" : "re-auditing"}`;
  },

  async runBuiltinTick() {
    const d = this.delegate;
    if (!d?.bot) {
      this.mode = "waiting";
      this.needsReaudit = true;
      return;
    }
    const timedOut = d.maxMinutes > 0 && Date.now() - d.startedAt >= d.maxMinutes * 60000;
    let customStop = null;
    if (typeof d.stopCheck === "function") {
      try {
        customStop = d.stopCheck(d);
      } catch (err) {
        this.log(`${d.scriptName} stopCheck error (ignored): ${err?.message ?? err}`);
      }
    }
    // Hard WWM fence during ANY built-in delegate: abort & retreat unless running an approved cross-WWM quest!
    const blockedOnWwm = () => (!this.settings.bool("allowCrossWhiteWolf", false) || !this.canWalkOverMountain()) && !this.isQuestCrossWwmAllowed() && isInWhiteWolfPass(localTile());
    if (blockedOnWwm()) {
      this.log(`WWM GUARD: ${d.scriptName} stepped onto White Wolf Mountain while crossing is OFF — aborting delegate & retreating!`);
      await this.finishBuiltinDelegate(d, "blocked: attempted White Wolf Mountain crossing", true);
      await this.retreatFromWhiteWolfMountain();
      return;
    }
    if (!d.embeddedMode && this.hasUrgentQmInterrupt())
      return;
    if (d.finished || timedOut || customStop) {
      const why = d.finished ? (d.finishReason || "finished") : (customStop || `${d.maxMinutes} min session cap reached`);
      await this.finishBuiltinDelegate(d, why, d.failed);
      return;
    }
    try {
      await this.runDelegateStep(d, () => d.bot.loop(), "loop()");
    } catch (err) {
      rethrowStop(err);
      this.log(`${d.scriptName} loop error: ${err?.message ?? err}`);
      await this.finishBuiltinDelegate(d, `loop error: ${err?.message ?? err}`, true);
      return;
    }
    let postStop = null;
    if (typeof d.stopCheck === "function") {
      try {
        postStop = d.stopCheck(d);
      } catch (err) { this.recordError("builtins:runBuiltinTick", err); }
    }
    if (blockedOnWwm()) {
      this.log(`WWM GUARD: ${d.scriptName} stepped onto White Wolf Mountain — aborting delegate & retreating!`);
      await this.finishBuiltinDelegate(d, "blocked: attempted White Wolf Mountain crossing", true);
      await this.retreatFromWhiteWolfMountain();
      return;
    }
    if (d.finished || postStop) {
      const why = d.finished ? (d.finishReason || "finished") : postStop;
      await this.finishBuiltinDelegate(d, why, d.failed);
    }
  },

  // ---- Built-In Delegate Adapters: ClueSolver & BankSorter -------------------------
  liveQuestStatusByAioId(aioId) {
    if (!aioId)
      return "unknown";
    const own = getNativeQuest(aioId)?.ownStatus;
    if (own)
      return own(this); // a mini-quest has no line in the quest tab
    const entry = QUEST_CATALOG.find((q) => q.aioId === aioId);
    const targetNorm = entry ? normQuest(entry.name) : normQuest(aioId);
    const altNorm = targetNorm.replace(/\s*&\s*/g, " and ");
    try {
      const rows = Quests.all();
      const hit = rows.find((q) => {
        const rn = normQuest(q?.name);
        return rn === targetNorm || rn.replace(/\s*&\s*/g, " and ") === altNorm;
      });
      if (hit && hit.status)
        return normalizeQuestStatus(hit.status);
    } catch (err) { this.recordError("builtins:liveQuestStatusByAioId", err); }
    return normalizeQuestStatus(this.questMap?.get(targetNorm) ?? "unknown");
  },

  isClueLikeItem(id, name = "") {
    if (CLUE_LIKE_IDS.has(id))
      return true;
    const nm = lcName(name || this.idNames.get(id) || "");
    return /^clue scroll\b|^casket$/i.test(nm);
  },

  findOwnedClue() {
    for (const item of Inventory.items()) {
      if (!item)
        continue;
      if (this.isClueLikeItem(item.id, item.name))
        return { id: item.id, name: item.name || `clue #${item.id}`, where: "inv" };
    }
    for (const [id, qty] of this.cachedBankOnly) {
      if (qty > 0 && this.isClueLikeItem(id))
        return { id, name: this.idNames.get(id) || `clue #${id}`, where: "bank" };
    }
    return null;
  },

  // The solver walks over White Wolf Mountain by itself: not for bots the wolves attack. Says so once for every clue and reason.
  isClueHeldBack(clue) {
    const why = !this.settings.bool("allowCrossWhiteWolf", false) ? "the setting \"Work on both sides of White Wolf Mountain\" is off"
      : !this.canWalkOverMountain() ? `it needs combat ${WOLF_SAFE_LEVEL} to walk over White Wolf Mountain` : "";
    const key = `${clue.id}:${why}`;
    if (why && this.clueHeldLogged !== key) {
      this.clueHeldLogged = key;
      this.log(`clue #${clue.id} is not started: ${why}`, "warn");
    }
    return !!why;
  },

  bestOwnedFoodName() {
    const usable = this.usableStockMap();
    for (const foodName of FOOD_PREF) {
      const target = lcName(foodName);
      for (const [id, qty] of usable) {
        if (qty > 0 && lcName(this.idNames.get(id) ?? itemName(id)) === target)
          return foodName;
      }
    }
    return "";
  },

  async startClueSolver(clue) {
    if (!clue || !this.settings.bool("autoSolveClues", true))
      return false;
    if (!this.getBuiltinMeta("ClueSolver"))
      return false;

    // ClueSolver operates on a held clue scroll/casket — withdraw it from nearest bank if banked!
    if (clue.where === "bank" && invCountById(clue.id) === 0) {
      this.status = `withdrawing ${clue.name} for ClueSolver`;
      if (!await this.walkToNearestBank())
        return false;
      if (!await this.openBankReady())
        return false;
      await safeDepositAllExcept([]);
      const ok = await safeWithdrawById(clue.id, 1);
      await this.closeBankAndSync();
      if (!ok || invCountById(clue.id) === 0) {
        this.log(`ClueSolver: could not withdraw ${clue.name} (#${clue.id}) — re-auditing`);
        return false;
      }
    }

    const food = this.bestOwnedFoodName();
    return await this.startBuiltin("ClueSolver", {
      overrides: {
        loadout: "",
        food,
        allowClueWilderness: this.settings.bool("allowWilderness", false)
      },
      reason: `${clue.name} (#${clue.id})`,
      maxMinutes: 30,
      stopCheck: (d) => {
        if (Date.now() - d.startedAt < 10000)
          return null;
        const stillHoldingClue = Inventory.items().some((i) => i && this.isClueLikeItem(i.id, i.name));
        if (!stillHoldingClue && d.bot?.status === "waiting for a clue")
          return "clue completed & banked";
        if (/^hard kit/.test(d.bot?.status ?? "")) // it wants a dragon weapon, super antipoison and sharks, and waits for ever
          return `blocked: ${d.bot.status}`;
        return null;
      },
      onComplete: (outcome) => {
        const solved = /solved|completed/i.test(outcome.reason);
        if (!solved) {
          (this.clueNoUntil ??= new Map()).set(clue.id, Date.now() + 6 * 3600000);
          this.log(`ClueSolver: clue #${clue.id} did not complete (${outcome.reason}) — leaving it for six hours`);
        }
      }
    });
  },

  canRunBankSorterForQmSync() {
    if (!this.settings.bool("autoUtilities", true))
      return false;
    if (!this.getBuiltinMeta("BankSorter"))
      return false;
    if (Bank.isOpen() && Bank.items().length < 2)
      return false;
    return true;
  },

  async startBankSorter(opts = {}) {
    // BankSorter runs ONLY right before a Quartermaster bank sync!
    if (!opts || opts.forQmSync !== true)
      return false;
    if (!this.canRunBankSorterForQmSync())
      return false;

    // Ensure bank is open & loaded BEFORE delegating so BankSorter never stalls on "starting"
    // (especially at Bank chests like Shantay Pass).
    if (!Bank.isOpen()) {
      this.status = "opening bank for BankSorter";
      const opened = await Banking.open({ log: (m) => this.log(m) });
      if (!opened || !Bank.isOpen()) {
        this.log("BankSorter: could not pre-open bank — continuing without sort");
        this.saveState(true);
        return false;
      }
    }
    if (!await Bank.waitReady(6000, (m) => this.log(m))) {
      this.log("BankSorter: bank snapshot not ready — closing bank & continuing without sort");
      try { if (Bank.isOpen()) await Bank.close(); } catch (err) { rethrowStop(err); this.recordError("builtins:startBankSorter", err); }
      this.saveState(true);
      return false;
    }
    if (Bank.items().length < 2) {
      try { if (Bank.isOpen()) await Bank.close(); } catch (err) { rethrowStop(err); this.recordError("builtins:startBankSorter", err); }
      return false;
    }

    let lastGen = Bank.snapshotGeneration();
    let lastMoves = 0;
    let lastStatus = "";
    let lastProgressAt = Date.now();

    return await this.startBuiltin("BankSorter", {
      overrides: {
        sortBank: true,
        reportQuestJunk: true,
        dropQuestJunk: false
      },
      reason: opts.reason || "pre-QM bank sync sort",
      maxMinutes: 3,
      stepTimeoutMs: 20000,
      embeddedMode: opts.embeddedMode ?? null,
      keepBankOpenOnFinish: opts.keepBankOpenOnFinish !== false,
      stopCheck: (d) => {
        const now = Date.now();
        const elapsed = now - d.startedAt;
        const status = String(d.bot?.status ?? "").trim().toLowerCase();
        const moves = Number(d.bot?.movesSent ?? d.bot?.moves ?? 0) || 0;
        const gen = Bank.snapshotGeneration();

        if (gen !== lastGen || moves !== lastMoves) {
          lastGen = gen;
          lastMoves = moves;
          lastProgressAt = now;
        }
        if (status && status !== "starting" && status !== lastStatus) {
          lastStatus = status;
          lastProgressAt = now;
        }

        if (/^(?:done|finished|complete|completed|sorted|already sorted)\b/i.test(status))
          return "bank sort complete";

        if ((!status || status === "starting") && moves === 0 && elapsed >= 15000) {
          d.failed = true;
          return "stalled on starting (0 progress after 15s)";
        }

        if (elapsed >= 25000 && now - lastProgressAt >= 25000) {
          d.failed = true;
          return `stalled (${status || "no progress"} for 25s)`;
        }
        return null;
      },
      onComplete: (outcome) => {
        if (!outcome.failed) {
          this.lastBankSortAt = Date.now();
          return 0;
        }
        return 10;
      }
    });
  }
};
