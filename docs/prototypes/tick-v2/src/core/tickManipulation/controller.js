import { tickClient } from "./clientAdapter.js";
import { tickEligible } from "./eligibility.js";
import { gatherClock } from "./timing.js";

const gatherSessions = new WeakMap();

export async function tryTickGather(bot, job, target, method, held = () => NaN) {
  const port = tickClient(bot);
  let s = gatherSessions.get(bot);
  if (s?.active) return true;
  if (!port || !tickEligible(bot, job, method, held, port)) return false;
  if (!s || s.route !== port.route || s.method !== method) {
    s = { clock: gatherClock(), route: port.route, method };
    gatherSessions.set(bot, s);
  }
  if (s.cooldown > 0) { s.cooldown--; return false; }
  s.active = true;
  s.clock.resetTarget();
  let progress = false, yielded = false, attempted = false, done = false, frames = 0;
  try {
    await port.drive(target, method, 6000, f => {
      if (done || ++frames > 10 || f.progress || !f.safe || f.busy || bot.activeJob !== job ||
          bot.tickGatherPort !== port || port.route !== s.route ||
          bot.hasUrgentQmInterrupt() || bot.skipRequest || bot.isPausedByPlayer?.() ||
          !tickEligible(bot, job, method, held, port)) {
        yielded = true;
        progress = f.progress === true;
        done = true;
        return { stop: "yield" };
      }
      const intent = s.clock.step(f, method);
      if (intent?.ops) attempted = true;
      if (intent?.stop) done = true;
      return intent;
    });
  } catch (err) {
    if (err?.name === "ScriptAborted" || err?.name === "WalkStopped") throw err;
    // An uncertain write must never be followed by an immediate second click.
    attempted = true;
    s.cooldown = 3;
  } finally {
    done = true;
    s.active = false;
  }
  if (attempted) s.cooldown = Math.max(s.cooldown || 0, progress ? 0 : 3);
  return yielded || attempted || bot.activeJob !== job || bot.hasUrgentQmInterrupt();
}
