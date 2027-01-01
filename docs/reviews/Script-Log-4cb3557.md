# Step 8 independent re-review · 4cb3557

**Both prior findings closed. No new blocking findings in this correction.** Reviewed `443ef0c..4cb355755346d0fe4801abd194d6b5515e2c6fbf` on `claude/project-thread-twc4wi`. Started with [Claude’s step 8 notes](../script-log/CLAUDE-feedback-step8-cannon-room.md) and replayed the [previous review probes](Script-Log-443ef0c.md).

## What changed and what passed

- The setup retry limit now applies only to build, load and fire. Insufficient room sends pickup directly into return. With the same simulated blocked pickup, 443ef0c made zero bank trips and kept resetting return. The correction made one trip and finished the job.
- Dropping food, checking readiness and deciding to refit now use the same room calculation. With four slots and no cannonball stack, the previous revision made zero bank trips. The correction made one. The rejected-interaction probe tests the refit decision. The loaded restart check below confirms actual simulated collection.
- All three previous probes passed on the new commit. On the parent the same two failures reproduced. The only fixture additions were clearLockedTask and isHubTradeEnabled stubs so the recovered job could finish. The assertions were unchanged.
- 57/57 r38 and r44 checks passed, plus six focused phase01 cases covering death, restart, walk interruption, minimizing and both Skip sequences. Typecheck and diff whitespace checks passed. Both rebuilt distributions matched the commit byte for byte.

## Ammunition coverage and remaining limits

The stock death simulation reached pickup with zero balls, so its conditional overflow check did not exercise a loaded cannon. In disposable copies I stopped simulated firing and left 17 balls inside at death, then separately at restart with 24 single-slot logs and no ball stack. Both runs recovered all 17 balls with zero overflow. Consider retaining a loaded restart case with assertions on the returned quantity and zero overflow to protect this path.

The four-slot emergency fallback remains deliberate. After five failed bank attempts or insufficient room after banking, recovery can prioritize the four parts over loose ammunition. Do not promise lossless ammunition recovery in that case. Client and server behavior, including ground-item handling, was not verified live. The results above are offline only.

This closes the previous review hold for these two findings. No publication is authorized by this review. No general quest tests or phase work requested.