// Phase A. Per-instance volatile evidence only. Never used to make a game decision.
import { Inventory } from "@rs2b0t/api";
import { localTile, rethrowStop } from "../../core/abiHelpers.js";

const qmTraces = new WeakMap();
const QM_TRACE_LIMIT = 262144;
function traceState(bot) {
  if (!qmTraces.has(bot))
    qmTraces.set(bot, { history: [], attempts: [], size: 0, dropped: 0, errors: 0, last: new WeakMap(), screens: new WeakMap(), progress: new WeakMap(), echo: false });
  return qmTraces.get(bot);
}

export function qmTraceExport(bot) {
  const s = traceState(bot);
  return { schema: 1, history: s.history.map(x => JSON.parse(x.line)), attempts: s.attempts.map(x => JSON.parse(x)),
    historyBytesUpperBound: s.size, dropped: s.dropped, errors: s.errors };
}

export function exposeQmTrace(bot) {
  try {
    globalThis.maxPlannerQmDiagnostics = Object.freeze({
      exportJSON: () => JSON.stringify(qmTraceExport(bot)),
      consoleSummary: enabled => { traceState(bot).echo = enabled === true; }
    });
  } catch (err) { rethrowStop(err); }
}

// Data providers are lazy so diagnostics cannot break a transaction on an unavailable reader.
export function qmTrace(bot, event, data = () => ({}), tx = bot.meshTransfer) {
  const s = traceState(bot);
  try {
    const now = Date.now(), q = bot.qmSession, job = bot.activeJob;
    const t = localTile();
    const record = { at: now, event, actor: bot.mesh?.peerId, world: bot.mesh?.world ?? null,
      tile: t ? [t.x,t.z,t.level ?? 0] : null, quest: job?.aioId, stage: job?.stage,
      orderRevision: tx?.revision ?? null, round: q?.startedAt, phase: q?.phase, tx: tx?.txId, peer: tx?.peerId,
      direction: tx?.role, retry: tx?.tradeRetries ?? 0, ...data() };
    if (tx && ["accept","retry","abort","settling","verified","uncertain","credit_error"].includes(event)) {
      const pack = Inventory.items();
      record.items = (tx.agreement ?? tx.bundle ?? []).map(b => ({
        id: b.id, ids: b.itemIds, amount: b.actualQty ?? b.qty, before: b.preHeld,
        now: pack.reduce((n,i) => n + (i && (b.itemIds ?? [b.id]).includes(i.id) ? i.count ?? 1 : 0), 0)
      }));
    }
    if (tx && typeof tx === "object") {
      if (!s.progress.has(tx)) s.progress.set(tx, { start: now, accepts: 0 });
      const progress = s.progress.get(tx);
      if (event === "screen") progress[record.screen] = true;
      if (event === "accept") {
        progress.accepts++;
        progress[record.screen + "Result"] = record.result;
      }
      if (event === "server")
        progress.server = record.result;
      if (event === "sample") {
        if (progress.sample === record.state && record.tick !== 12) return;
        progress.sample = record.state;
      }
    }
    let line = JSON.stringify(record);
    if (line.length > 12000) {
      line = JSON.stringify({ at: now, event, round: q?.startedAt, tx: tx?.txId, truncated: true });
      s.dropped++;
    }
    // Exact UTF-8 length for ASCII traces, conservative upper bound otherwise.
    const bytes = (line.length + 1) * (/[^\x00-\x7f]/.test(line) ? 3 : 1);
    s.history.push({ line, bytes });
    s.size += bytes;
    while (s.size > QM_TRACE_LIMIT || s.history.length > 500) {
      s.size -= s.history.shift().bytes;
      s.dropped++;
    }
    if (["retry","abort","verified","credit_error","round_end","stop"].includes(event)) {
      const brief = { at: now, event, tx: String(tx?.txId ?? "").slice(0,96),
        reason: String(record.reason ?? event).slice(0,96), round: record.round };
      if (event !== "round_end" && (tx || event !== "stop")) {
        const summary = JSON.stringify({ ...brief, ...s.progress.get(tx), peer:record.peer,
          direction:record.direction, retry:record.retry,
          items:record.items?.map(i=>[i.id,i.amount,i.before,i.now]) });
        s.attempts.push(summary.length <= 1800 ? summary : JSON.stringify({...brief,truncated:true}));
        if (s.attempts.length > 50) s.attempts.shift();
        s.progress.delete(tx);
        s.screens.delete(tx);
      }
      if (s.echo) console.info("[MaxPlanner QM]", JSON.stringify(brief));
    }
  } catch (err) { rethrowStop(err); s.errors++; }
}

export function qmTraceChange(bot, subject, key, event, data) {
  if (!subject) return;
  const last = event === "screen" ? traceState(bot).screens : traceState(bot).last;
  if (last.get(subject) === key) return;
  last.set(subject, key);
  qmTrace(bot, event, data);
}
