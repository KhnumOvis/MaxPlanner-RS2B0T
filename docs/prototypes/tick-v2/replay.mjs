import { gatherClock } from "./src/core/tickManipulation/timing.js";

export function frame(tick, override = {}) {
  return { tick, ms: tick * 600, safe: true, busy: false, inRange: true,
    freeSlots: 4, canFletch: true, knife: 1, log: 2, newAnim: null, ...override };
}

// No network. A trace supplies observations independently of emitted intents.
export function replay(frames) {
  return {
    version: 1, route: "local", writes: [],
    async drive(target, method, budget, decide) {
      const start = frames[0].ms;
      for (const f of frames) {
        if (f.ms - start >= budget) break;
        const intent = decide(f);
        if (intent?.stop) break;
        if (intent?.ops) this.writes.push([f.tick, intent.ops]);
      }
    }
  };
}

// Isolate scheduling overhead on an uninterrupted target. Each batch gets
// a synthetic new animation after 1 + lag ticks. No loot or XP is generated.
export function simulate(method, lag, ticks = 600) {
  const c = gatherClock();
  let ack = -1, batches = 0, ops = 0, follows = 0, stop = "";
  for (let t = 0; t < ticks; t++) {
    const plan = c.step(frame(t, {newAnim: t === ack ? 1248 : null}), method);
    if (plan?.stop) { stop = plan.stop; break; }
    if (!plan?.ops) continue;
    ops += plan.ops.length;
    if (plan.ops.length === 4) {
      ack = t + 1 + lag[batches++ % lag.length];
    } else follows++;
  }
  return { method, lag, ticks, batches, follows, ops, stop };
}
