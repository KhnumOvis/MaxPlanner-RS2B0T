// src/core/tickManipulation/clock.js: When to send the next batch of a 3-tick cycle
// The server takes a batch in some tick P and rolls for a log in P+2, so the next batch has to get there in P+3. The answer to
// a batch comes back in the tick it was taken in. From the tick a batch was sent in to the tick of its answer is 1 + lag.
const CYCLE = 3;
const SAMPLES = 6;
const MAX_LAG = 2;
const NO_ANSWER_MS = 1800;
const MAX_MISSES = 3; // batches in a row without an answer
const MAX_REFUSALS = 3; // batches in a row the client did not take
const MAX_UNCLEAR = 5; // batches in a row where the chat box can't tell whether there was one

export function gatherClock() {
  const lags = [];
  let sent = null, due = null, last = null, misses = 0, unclear = 0, refusals = 0;
  let strayReply = false; // a batch for an earlier tree was given up on, its answer may still come

  // The lag seen most often. Of two seen equally often, the one seen last.
  const usualLag = () => {
    let best = 0, votes = 0;
    for (const lag of lags) {
      const count = lags.filter((l) => l === lag).length;
      if (count >= votes) {
        best = lag;
        votes = count;
      }
    }
    return best;
  };

  return {
    usualLag,
    // Enough attempts went wrong in a row: chop the ordinary way for a while.
    failed: () => misses >= MAX_MISSES || unclear >= MAX_UNCLEAR || refusals >= MAX_REFUSALS,
    refusedTooOften: () => refusals >= MAX_REFUSALS,
    // What the client did with the batch of this tick. One it refused was never sent, so no answer is due.
    submitted(accepted) {
      if (accepted) {
        refusals = 0;
        return;
      }
      refusals++;
      strayReply = !!sent?.doubtful;
      sent = null;
    },
    reset() {
      sent = due = last = null;
      misses = unclear = refusals = 0;
      strayReply = false;
    },
    // A batch for the tree before is still out there. It is settled first, and says nothing about the new tree.
    newTarget() {
      if (sent)
        sent.forOther = true;
    },
    // One look per server tick. f.answered: true, false, or null where the chat box can't tell.
    step(f) {
      if (last !== null && f.tick <= last)
        return null;
      const missedTicks = last !== null && f.tick > last + 1;
      last = f.tick;
      if (sent) {
        const lag = f.tick - sent.tick - 1;
        if (sent.forOther) {
          if (lag <= MAX_LAG && !f.answered)
            return null;
          strayReply = !f.answered;
          due = lag <= MAX_LAG ? sent.tick + CYCLE : null;
        } else if (f.answered && sent.doubtful)
          due = sent.tick + CYCLE; // whose answer it is can't be told: it proves nothing
        else if (f.answered) {
          misses = unclear = 0;
          due = sent.tick + CYCLE; // answered, but there is no telling in which tick
          if (!missedTicks && lag <= MAX_LAG) {
            lags.push(lag);
            if (lags.length > SAMPLES)
              lags.shift();
            due = Math.max(sent.tick + CYCLE - 1, f.tick + CYCLE - 1 - usualLag());
          }
        } else if (f.answered === null) {
          due = sent.tick + CYCLE;
          if (++unclear >= MAX_UNCLEAR) {
            sent = due = null;
            return { stop: "unclear answers" };
          }
        } else if (lag > MAX_LAG && f.ms - sent.ms >= NO_ANSWER_MS) {
          sent = due = null;
          misses++;
          return { stop: "no answer" };
        } else
          return null;
        sent = null;
      }
      if (due !== null && f.tick < due)
        return null;
      due = null;
      sent = { tick: f.tick, ms: f.ms, doubtful: strayReply };
      strayReply = false;
      return { send: true };
    }
  };
}
