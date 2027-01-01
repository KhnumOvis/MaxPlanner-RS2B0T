# Step 10 · Cannon re-check and GitHub submission decision

**Both step 9 findings are closed in offline review. Use two sequential draft PRs, one sanitized commit per part.** This is a decision on scope and order. No publication requested. See [Claude’s notes](../script-log/CLAUDE-feedback-step10-split-and-spill.md), [step 9 probes](Script-Log-5a5ec0d.md) and the [contribution workflow](../plan/Git-Contribution-Workflow.md).

## Review of 3aaf766

Reviewed the correction from c5ab3b5 to 3aaf766dcd3d665044ed28d8bf9e345cb687a194 on feature/cannon-recovery. The three-second observation window and comparison against piles on the pickup tile and floor address the two reports. A pending spill now requires only one free slot or an existing ammunition stack.

- Replayed the prior neighboring-pile probe unchanged. Zero items dropped and zero piles taken.
- Retested a 1,200 ms minimum visibility delay using the phase01 fixture. Ordinary and Skip recovery passed. The committed 2,400 ms case and the empty-then-reloaded case also recovered all 17 balls.
- The cannon tip passed 59 r38/r44 checks and seven focused phase01 cases. The separate log tip passed 45 r38/r44 checks and eight focused phase01 cases. Both passed type checking and whitespace checks. Both readable and minified bundles rebuilt byte-identically for each tip in isolated copies.
- These results are offline. A new or changed pile at the exact same place and time cannot be attributed with certainty. The three-second detection limit, protected full inventory without a safe slot, low health, death, restart and expiry still limit recovery. The no-room gear case expects a warning and zero balls recovered. No live client or server guarantees.

## Draft PR 1 · Script log

**Proposed title:** Expand the script log and add Pause, Skip and Minimize controls

Use feat/script-log targeting main from the separate sanitized checkout when authorized. GitHub main was 68b89c2 at review time and neither proposed remote branch was present. Use only the 19-file change from 68b89c2 to 6896019 (feature/script-log). No recovery implementation or recovery persistence changes. Include the required scheduler and Skip integration, tests and both builds. The baseline minified file was stale (issue #15), so inspect generated differences and rebuild from this revision.

Describe this as an interactive change affecting task execution. Skip uses the original pickup routine for the current cannon job. Death and restart protection require the second part. Ask maintainers to check positioning, chat visibility during dialogue, pause/resume, click routing and interrupting an ordinary walk. Avoid promising full equipment protection. If rollback is needed, maintainers can revert the single log commit before integrating recovery.

## Draft PR 2 · Cannon recovery

**Proposed title:** Recover the cannon after interruption and collect spilled cannonballs

Wait for maintainers to integrate the log into main. Start fix/cannon-recovery from the updated main in the sanitized checkout. Apply only the nine-file difference from 6896019 to 3aaf766 (c5ab3b5 plus 3aaf766) as one sanitized commit. Keep both local commits intact. The tip includes the log in its ancestry. Do not publish the whole tip against the old main or assume that the log commit hash survives a squash. If the log changes, reconcile the shared files and repeat targeted review. If the log is declined, reassess the dependency before proceeding.

Describe room-making and possible item drops explicitly. Include the detection window and recovery limits above. Ask maintainers to check full-pack pickup and death/restart on the installed client. Reverting only the recovery commit should leave the log in place. If both changes must be rolled back, recovery comes first.

## Before either submission

Recheck main, the destination branch and the approved scope. Use the dedicated sanitized checkout only. Inspect history, source, tests, comments and bundles, run the relevant checks again, and keep all local notes private. Share only user-authorized draft PRs. No direct push to main, merge, release or deployment. The original branches and split checkpoints stay local. No further general quest testing is needed.