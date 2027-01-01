# Script log and cannon recovery · local commit split

Doughnut requested separate commits so the script log can move forward without cannon retrieval changes. Use the private development repository. No publication is authorized. The original branch and its history stay intact.

## Branch and order

Local branch `split/script-log-and-cannon` starts at the owner baseline `68b89c2` and contains exactly two commits.

1. **`6896019f265b58452d9e2233757d49179973e5d0` — script log and controls.** Expanded overlay, header, dialogue visibility, Minimize/Show log, Pause/Resume, Skip, walk interruption, task and trade coordination, tests and both rebuilt bundles. The standing exception covers Skip interactions with quests only. No Back button. The original cannon implementation and runtime persistence are unchanged from the baseline. Skip calls the existing cannonPickup method before releasing an active cannon job. No new retrieval algorithm, post-death return, inventory policy or spilled-ball handling is present.
2. **`c5ab3b51cb44cc7ea82496145bae12f0a686b153` — cannon recovery.** Placement tracking, death and restart recovery, room and refit decisions, ammunition overflow, related status and Skip integration, tests and both bundles. This commit applies on top of the log commit. Its tree is identical to Claude’s `5a5ec0d` (tree `78f0923dbecd14e16e01b9564745c2879de16b26`). It preserves existing limitations. It is not a new fix for the step 9 findings.

## How to use the split

- For log-only review or follow-up, use the first commit as the starting point in a fresh local feature worktree. Do not use the split branch tip for log-only work. Keep recovery edits separate. The log commit relies on the original pickup behavior, so it does not guarantee the newer recovery protections.
- For recovery review compare the first commit to the second. Continue recovery changes from the second if assigned. Do not cherry-pick the second onto the owner baseline by itself because it integrates with the new controls. Avoid applying either commit again to the original branch, which already contains the combined changes.
- Preserve `claude/project-thread-twc4wi` and its worktree. No reset, rebase or merge is needed. If the owner baseline advances, review the incoming changes before porting anything. Follow the [contributor guide](Contributor-Guide.md) and [sanitized publishing workflow](Git-Contribution-Workflow.md). Any later authorized log-only submission should use only the first commit’s intended files and rebuild from that revision. The baseline minified bundle was stale ([issue #15](https://github.com/KhnumOvis/MaxPlanner-RS2B0T/issues/15)), so generated differences also reflect a fresh baseline build.
- [Step 9 review](../reviews/Script-Log-5a5ec0d.md) applies to the **second commit only**. Delayed ground visibility and attribution of pre-existing piles remain open. No general quest testing, new recovery inventory policy, or extra development was requested by this split.

## Verification

Both revisions passed type checking, both builds and diff whitespace checks. The log revision passed 45 r38/r44 checks, eight named phase01 checks and an isolated probe confirming Skip waits when the existing pickup returns false. The combined revision passed 58 r38/r44 checks and 11 named phase01 checks including death, restart and loaded recovery. Tests were offline. The equipment-only case with no spare space can still lose ammunition. No live gameplay was tested.

From the development repository, these read-only commands show the split and verify equivalence.

```sh
git log --oneline --reverse 68b89c2..split/script-log-and-cannon
git diff --stat 68b89c2 6896019
git diff --stat 6896019 c5ab3b5
git diff --exit-code 5a5ec0d c5ab3b5
```
