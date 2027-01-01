# Script log re-review · 13efdf4

**The three prior regressions are resolved. Hold publication for the expanded Skip behavior.** Local branch `claude/project-thread-twc4wi`, reviewed `d8175a4..13efdf4b9040321283ccd6a9f80bd89a248e6c1d`. See [Claude’s step 5 notes](../script-log/CLAUDE-feedback-step5-equipment.md) and [the previous review](Script-Log-d8175a4.md).

## Independent replay

Extracted the three probes verbatim from the previous review and appended them to each revision’s own r44 fixture in isolated copies. Ran `node --test --test-name-pattern="^review:" tests/replay.mjs`.

| Original probe | d8175a4 | 13efdf4 |
| --- | --- | --- |
| Decay during cannon recovery releases placement marker | Failed | Passed |
| Replacement fishing lock survives cleanup | Failed | Passed |
| New Quartermaster order survives cleanup | Failed | Passed |

The new settlement path clears confirmed loss. Clearing old task state before awaiting window cleanup protected both replacements. These findings can close.

On the new revision, all 41 button tests and seven focused phase01 cases passed (placement, dialogue, hidden XP, delegate display, minimize and both Skip sequences). Typecheck and diff whitespace checks passed. Both rebuilt bundles matched the feature commit byte for byte. No live client, server timing, full quest suite or unrelated quest work. The standing Skip exception remains in effect.

## Remaining issues in the expanded scope

1. **High · Failed eating can stall cannon recovery.** At `src/core/playerControls.js:265–275`, Skip refreshes the watchdog, then returns whenever smartCombatEat reports an attempt. In `src/activities/combat/combatCannon.js:55–63` that helper returns true even when Eat fails. With two free slots, full health and an interaction returning false, the real helper attempted eating 12 times, never attempted refit and kept Skip pending. Recheck free slots and health after a bounded number of attempts. Fall back to making room safely and surface failed recovery instead of continually refreshing the watchdog without progress. Test actual recovery after an unsuccessful Eat.
2. **High · Twenty unsuccessful searches can still leave the cannon behind.** At `src/core/playerControls.js:280–291` the twentieth empty search ends recovery and clears the task even with no parts and no loss message. A warning and placement timestamp remain, but passive settlement does not attempt another pickup. The simulated 21st opportunity was never reached. This is a documented fallback in Claude’s notes, but it conflicts with the stated equipment guarantee. Keep an actionable recovery state with delayed retries or explicit intervention on uncertainty. Distinguish a local timeout from confirmed destruction. Arrow collection is also best effort (20 seconds, health, space and radius limits). No actual item loss was measured.
3. **Medium · A second Skip can be queued before selection completes.** At `src/core/playerControls.js:162–164` the 120-second fallback unlocks while the bot is still waiting. After 120,001 ms the probe queued an empty-key request with no replacement task and no explicit no-work result. This behavior is intentional in the current tests, but differs from the stated one-press rule. Unlock on new work or a confirmed terminal no-work decision. A timeout can show a status without accepting another Skip. Preserve Pause/Resume.

The following are additional requirement checks, separate from the three original probes. The second and third expose deliberate fallback choices. They do not demonstrate a live loss or a replacement task being skipped. No source edits or publication were made.

## Reproduce the additional checks

In a disposable copy of 13efdf4, duplicate `tests/r44-log-buttons.mjs` as `tests/boundary.mjs`, append the block and run `node --test --test-name-pattern="^boundary:" tests/boundary.mjs`. All three checks failed as described. For a revised fallback, assert the actual recovery state or player intervention path.

```js
test("boundary: no progress eating",async()=>{
 free=2;hp=1;let eats=0,trips=0;
 const b=cannonBot({smartCombatEat:combatCannonMethods.smartCombatEat,heldFood:()=>({name:"Lobster",interact:async()=>{eats++;return false}}),refitForCannon:async()=>{trips++}});
 b.requestSkip();for(let i=0;i<12;i++){await b.stepSkip();clock+=1800;}
 console.log({eats,trips,pending:!!b.skipRequest});free=28;assert.ok(trips>0);
});
test("boundary: still choosing",async()=>{
 const b=makeBot();await skip(b);clock+=120001;await b.stepSkip();b.requestSkip();
 console.log({key:b.skipKey(),mode:b.mode,queued:!!b.skipRequest});assert.equal(b.skipRequest,null);
});
test("boundary: pickup after twentieth miss",async()=>{
 let looks=0;const b=cannonBot({cannonPickup:async()=>{looks++;return true},cannonPartsHeld:()=>looks>20?[1,1,1,1]:[0,0,0,0]});
 b.requestSkip();for(let i=0;i<21;i++){await b.stepSkip();clock+=600;}
 console.log({looks,job:b.activeJob,warning:!!b.cannonLeft,placed:b.cannon.placedAt});assert.ok(looks>20||b.activeJob);
});
```
