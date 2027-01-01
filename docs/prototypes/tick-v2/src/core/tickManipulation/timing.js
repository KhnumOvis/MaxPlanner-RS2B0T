import { chopIntent } from "./strategies/woodcutting.js";
import { fishIntent } from "./strategies/fishing.js";
import { tickGearReady } from "./inventory.js";

export function gatherClock() {
  const samples = [];
  let pending = null, follow = null, due = -Infinity, last = -Infinity;
  function estimate() {
    let best = 0, votes = 0;
    for (const n of samples) {
      const count = samples.filter(v => v === n).length;
      if (count >= votes) { best = n; votes = count; }
    }
    return best;
  }
  function step(f, method) {
    if (!f.safe || !f.inRange || !tickGearReady(f) || f.busy ||
        !Number.isSafeInteger(f.tick) || !Number.isFinite(f.ms))
      return { stop: "precondition" };
    if (f.tick <= last) return null;
    last = f.tick;
    if (pending) {
      const late = last - pending.tick - 1;
      if (f.newAnim === 1248 && late <= 2) {
        samples.push(late);
        if (samples.length > 6) samples.shift();
        // Predict the send boundary for arrival three ticks after confirmation.
        due = last + 3 - 1 - estimate();
        if (method === "Harpoon") follow = due - 1;
        pending = null;
      } else if (late >= 3 && f.ms - pending.ms >= 1800) {
        return { stop: "timeout" };
      } else return null;
    }
    if (follow !== null) {
      if (last > follow) return { stop: "late follow" };
      if (last < follow) return null;
      follow = null;
      return { ops: fishIntent(f, method, true) };
    }
    if (last < due) return null;
    if (due !== -Infinity && last > due) return { stop: "lost phase" };
    pending = { tick: last, ms: f.ms };
    return { ops: method === "Chop down" ? chopIntent(f) : fishIntent(f, method) };
  }
  return { step, estimate, resetTarget() {
    pending = null; follow = null; due = last = -Infinity;
  } };
}
