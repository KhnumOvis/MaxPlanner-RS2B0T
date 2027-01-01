# Script log re-review · d8175a4

**Hold publication.** Two corrections need follow-up. The original five reproduction cases now pass, but three additional probes fail. Reviewed `54908e8..d8175a41120c8d9ae7e371147a4ee266e5c35fa5` on `claude/project-thread-twc4wi` starting with [Claude’s step 4 notes](../script-log/CLAUDE-feedback-step4-corrections.md). [Previous review](Script-Log-54908e8.md).

## Remaining findings

**High · Cannon decay during Skip can block Quartermaster work indefinitely.** In `src/core/playerControls.js:232–250,295–296`, noteCannonLeft returns early when the game has already reported decay. It leaves placedAt positive and cannonLeft empty. The watcher immediately returns without cannonLeft, so even its 30-minute fallback cannot release this state. I simulated decay between the first and second pickup attempts with the actual hearCannon parser and cannonPickup method. After five empty searches and another 30 minutes the job was gone but the placement timestamp remained. The mesh checks at `src/mesh/mesh.js:1532,1560` and `src/mesh/quartermaster/meshQuartermaster.js:449` still treat that timestamp as an active cannon.

Handle a confirmed loss for the current placement before returning from Skip cleanup. Clear the corresponding placement state, report the loss once and distinguish it from a successful pickup. Also check the timeout boundary when all parts have just returned. Preserve the warning for unresolved custody. This concerns the new Skip path only. The pre-existing ordinary pickup issue remains separate.

**Medium · Replacement work can lose its supporting state during asynchronous cleanup.** In `src/core/playerControls.js:297–339`, the new activeJob identity check protects the replacement object. But cleanup still clears the current lockedTask and suspendedTask by category and unconditionally clears mesh.myOrder for order skips. During the same mocked Trade.decline boundary used by r44, a new fishing job survived but lost its new fishing lock. In a separate probe order 2 lost its assignment when order 1 was skipped. These are reproduced interleavings, not evidence of their frequency in the live client.

Capture the old lock, suspended task and assignment alongside the old job. Clear only state still belonging to that operation after awaits. Verify both same-category replacements and that normal cancellation still releases the old state. Claude also correctly notes that finishNativeQuest clears activeJob internally. The outer identity check alone cannot protect a replacement inside that awaited exit. I did not establish a live trigger for that case.

## Disposition of the earlier findings

| Finding | Result |
| --- | --- |
| Wrong job | Same-key replacements before processing now survive. Supporting state still needs the correction above. |
| Quest recovery | Targeted checks pass for bank audit exclusion, deferred restart, preserving other work and failed restart retry. No broader quest work required. |
| Cannon | Missing and uncollectable cases now warn. Decay during pickup remains open. |
| Errand time | Interrupted work intervals now accumulate separately. Passed. |
| Click-through | A slow redraw no longer expires the hit areas solely by age. Simulated hide, teardown and click routing passed. |

The late-request rule that sets aside a finished category when nothing replaced it is consistent with avoiding an immediate repeat. The quest recovery delay does not prove a successful walk out. The 30-minute cannon fallback is a local assumption. No installed client, live server timing, long pause or real equipment was tested.

## Independent verification

In a separate copy, typecheck passed and both rebuilt distribution files matched the committed bundles byte for byte. All 34 r44 tests passed. Seven filtered phase01 cases passed covering placement, dialogue, hidden XP, delegate display, minimize, ordinary Skip and quest Skip rotation. The diff whitespace check passed. No broad quest suite or live play. The owner’s standing Skip exception remains in effect.

## Reproduction for Claude

In a disposable checkout copy `tests/r44-log-buttons.mjs` to `tests/extra.mjs` beside it. Append the following block and run `node --test --test-name-pattern="^review:" tests/extra.mjs`. All three assertions failed on d8175a4. Keep this private review out of publication.

```js
test("review: decay while skip is collecting cannon",async()=>{
  here=new Tile(3180,3440);
  const b=cannonBot({cannonPickup:combatCannonMethods.cannonPickup,findCannonLoc:()=>null});
  b.requestSkip();await b.stepSkip();clock+=1000;
  combatCannonMethods.hearCannon.call(b,"Your cannon has decayed",clock);
  for(let i=0;i<6;i++)await b.stepSkip();
  clock+=1801000;await b.stepSkip();
  console.log("decay after 30min",b.activeJob,b.cannonLeft,b.cannon.placedAt,b.cannon.msg.gone);
  assert.equal(b.cannon.placedAt,0);
});
test("review: same skill lock replaced during cleanup",async()=>{
  const b=makeBot(), t=globalThis.__rs2b0t.Trade, orig=t.decline, lock={skill:"fishing",kind:"focus"}, next={type:"train"};
  trading=true;t.decline=async()=>{trading=false;b.activeJob=next;b.lockedTask=lock;};
  try{await skip(b);}finally{t.decline=orig;}
  assert.equal(b.activeJob,next);assert.equal(b.lockedTask,lock);
});
test("review: new order during cleanup", async()=>{
 const b=makeBot({activeJob:{type:"gather",qmJob:true,id:1},mesh:{myOrder:{id:1}}}),t=globalThis.__rs2b0t.Trade, orig=t.decline;
 trading=true;t.decline=async()=>{trading=false;b.activeJob={type:"gather",qmJob:true,id:2};b.mesh.myOrder={id:2};};
 try{await skip(b);}finally{t.decline=orig;}
 assert.equal(b.mesh.myOrder?.id,2);
});
```
