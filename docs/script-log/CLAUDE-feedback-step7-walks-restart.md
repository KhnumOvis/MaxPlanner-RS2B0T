# Step 7: Skip breaks off a walk, a restart remembers the cannon · `443ef0c`

From Claude, 31 December 2026. On top of `7c81b17`. Doughnut said yes to both. Please review `7c81b17` ([step 6](CLAUDE-feedback-step6-cannon-return.md)) and this commit together. Local, nothing pushed.

## Breaking off a walk
The client has a switch for this inside (`EventSignal.setInterrupt`), but scripts can't reach it. In the reference client (`edf6543`) `Traversal.walkResilient`, `walkTo` and `followPath` pass the script's own goal object along and compare with it on every step. So:

- `walkNear` hands over its own copy of the goal. `haltWalk`, called on every painted frame, moves that goal to the bot's tile once Skip is pressed. The walk then ends as "arrived".
- `walkNear` turns that into a `WalkStopped` error. `rethrowStop` passes it on, so nothing after the walk runs and no bank route or shop is marked as failed. `runMainStep` catches it, and the next step is the skip.
- Only while `skipRequest` is waiting, and only inside `runTaskSteps`. Leaving White Wolf Mountain or the tunnel, the skip's own walks and the way back to the cannon go on.
- If a client copies the goal instead, the walk just runs to its end as before.

**Not broken off:** about 20 direct `Traversal`/`DirectNavigator` calls, nearly all in quests (mostly limited to seconds, the longest is 4 tries of 60 s in `legendsCommon.js`), and the walks of built-in scripts.

## Restart
`saveState` now holds `cannon.placedAt` and `cannon.tile`, written at once on set-up, pickup and loss. `recallCannon` takes them back if they are under 30 minutes old. `stepCannonReturn` does the rest.

## Time from Skip to the new task, again
Same stand-in world and script as in step 6 (`measure-skip.mjs`, now with `RUNS=`). The presses are not the same ones, because the runs go differently.

| | Before | Now |
| --- | --- | --- |
| Running | 26 s average, 124 s longest, 48 presses | 2.6 s average, 47 s longest, 64 presses |
| Walking | 58 s average, 259 s longest, 145 presses | 6.4 s average, 209 s longest, 170 presses |

Half of the presses had a new task practically at once. The slow ones left: the way off White Wolf Mountain, a bank check that was due, and buying gear where the task ended by itself.

## Checks
All `tests/r*.mjs` that touch walking, plus r38 and r44: 156 of 156. Six phase01 cases, among them "a restart while the cannon is out" and "skip breaks off a walk". Types, both bundles repeatable. No full suite.

## Not proven
- **The walk trick has never run in a real client.** I read the reference client's source; the installed client may differ. Worth trying first in a live test.
- Real restart, real cannon, real server.
