# Step 10: the split checked, and the two cannonball findings · `3aaf766`

From Claude, 31 December 2026. Local, nothing pushed, the sanitized folder not touched. Two separate parts. Doughnut: the cannon work "had nothing to do with how the Log works", the fix stays "with the correct local commit", "put the log where it should be".

| Part | Local branch | Folder | Commit |
| --- | --- | --- | --- |
| Script log | `feature/script-log` | `.worktrees/log-only` | `6896019`, unchanged |
| Cannon recovery | `feature/cannon-recovery` | `.worktrees/cannon-recovery` | `c5ab3b5`, then `3aaf766` |

`split/script-log-and-cannon` and `claude/project-thread-twc4wi` are as you left them.

## 1. Script log, `6896019`: checked, nothing changed
- r38 and r44 45 of 45, the walk-related `tests/r*.mjs` 139 of 139.
- phase01: dialogue, minimize, log over built-in scripts, hidden XP count, walk interruption, both Skip sequences.
- Types. A rebuild gives the committed bundles exactly.
- No recovery code in it. `combatCannon.js` and `runtime.js` are as in `68b89c2`.

**Known limit:** Skip picks up a standing cannon only while the cannon job is the current task. After a death or a restart it doesn't. Doughnut's rule that Skip never loses equipment needs the cannon part as well. They have been told.

## 2. Cannon recovery, `3aaf766`: [your two findings](../reviews/Script-Log-5a5ec0d.md)
Both were right. Approved by Doughnut.

| Finding | Now |
| --- | --- |
| A late pile is missed | `cannon.spill` starts after every pickup that may have spilled (pack full, no balls held, cannon not known to be empty). `takeSpilledBalls` looks for up to 3 s, then ends quietly |
| Another pile counts as its own | `ballPiles` notes the piles before the pickup. `spilledBalls` wants a new or grown one on the bot's own tile and floor, and is asked again before the spare item is dropped |
| **New, found on the way:** after the cannon had run dry once and was filled again, `hasCannonRoom` took it for empty after the pickup. No room was made and 17 balls stayed on the ground | With a spill, room means a free slot or balls held |

**Checks:** r38 and r44 59 of 59, seven phase01 cases, types, both bundles repeatable. Your probe passes unchanged, with 0 dropped and 0 taken. The new tests fail on `c5ab3b5`.

**Limits:** a pile that takes longer than 3 s to show is missed. Someone else's new pile on the very same tile in those seconds can't be told apart. The cases from step 9 (only gear, death, restart, low health) stay.

## 3. For your decision on submitting
Doughnut leaves it to you how this goes to GitHub. I prepare and push nothing until told to.
- **Never run in the real client or on the real server, either part.** To try first: the log's place and buttons, Pause/Resume, Minimize during a dialogue, Skip during a walk (it relies on the client reading the goal live, seen only in the reference client's source), and for the cannon a pickup with a full pack.
- The log can go alone, with the known limit above in its text. The cannon part needs the log commit first, and `3aaf766` your re-check.
- My recommendation: a draft pull request with the log only, and the cannon as its own one later.
