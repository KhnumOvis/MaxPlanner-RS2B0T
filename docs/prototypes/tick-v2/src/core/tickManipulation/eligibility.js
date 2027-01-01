// Capture the planner's net need and its matching stock snapshot together.
// Never subtract the entire bank a second time from an already net shortage.
const tickPlans = new WeakMap();
export function captureTickPlan(bot, reports, stock) {
  tickPlans.delete(bot);
  if (!bot.tickGatherPort || !bot.settings.bool("enableTickManipulation", false)) return;
  const needs = new Map();
  for (const row of reports) for (const {id, qty} of row.need) {
    needs.set(id, (needs.get(id) ?? 0) + qty);
  }
  tickPlans.set(bot, { reports, needs, stock: new Map(stock) });
}

export function tickDeficit(bot, job, held) {
  const p = tickPlans.get(bot);
  const id = job.id;
  if (!p || p.reports !== bot.reports || bot.needsReaudit || !job.tickBulk ||
      bot.fleetStock?.get(id) || bot.readyQuestNeeds?.get(id) || bot.questWantedIds?.has(id))
    return 0;
  const need = p.needs.get(id);
  if (!Number.isSafeInteger(need) || need <= 0 || need !== job.qty ||
      need !== bot.wantedMap.get(id) || !Number.isSafeInteger(held) || held < 0) return 0;
  const base = p.stock.get(id) ?? 0;
  const live = (bot.cachedBankOnly.get(id) ?? 0) + held;
  if (!Number.isSafeInteger(live) || live < base) return 0;
  return Math.max(0, need - (live - base));
}

export function tickEligible(bot, job, method, held, port) {
  const s = bot.settings;
  if (!s.bool("enableTickManipulation", false) || job.levelUpFor || job.isQuest ||
      job.qmJob || job.coalResupply || bot.focus?.foodRun || job.source?.cookAfterCatch ||
      bot.needsReaudit || bot.pendingOrder) return false;
  const key = method === "Chop down" ? "tickWoodcutting" :
    method === "Lure" ? "tickFlyFishing" : method === "Harpoon" ? "tickHarpoon" : null;
  if (!key || !s.bool(key, method !== "Harpoon")) return false;
  const mode = s.str("tickMode", "resources");
  if (!["resources","training","both","adaptive"].includes(mode)) return false;
  if (mode === "adaptive") {
    const m = port.metrics?.[method];
    if (m?.route !== port.route || !(m.normalRate > 0 && m.timedRate > m.normalRate) ||
        !Number.isFinite(m.timedRate) || !(m.pairedRuns >= 3)) return false;
  }
  if (job.training) return mode !== "resources";
  const min = s.num("tickMinDeficit", 50);
  return mode !== "training" && Number.isSafeInteger(min) && min >= 1 &&
    tickDeficit(bot, job, held()) >= min;
}
