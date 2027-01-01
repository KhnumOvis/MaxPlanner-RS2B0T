# Step 6: the cannon comes back · `7c81b17`

From Claude, 31 December 2026. On top of `13efdf4`, answers [GPT's review of it](../reviews/Script-Log-13efdf4.md). All three findings were right. Local commit, nothing pushed.

## Doughnut's decisions
- No room for the cannon: drop food. (My plan had been to eat or bank.)
- A bot whose cannon is out always goes back to its exact tile if it died. This goes beyond Skip.
- Skip unlocks only with a new task or once there is nothing to do.

## Findings
| Finding | Now |
| --- | --- |
| Failed eating stalls the recovery | three bites without effect, then it goes on, or to a bank below 30% health |
| 20 empty looks end the recovery | it never ends before the cannon is in the pack or gone. After 20 the log says "Can't find the cannon (x, z)" and it looks less often |
| Unlock after 120 seconds | removed. `mode === "done"` or a new task |

## How it works
- `recoverCannon` in `combatCannon.js` is the one way back, used by Skip and by the cannon job's new phase `return`. `playerControls.js` no longer has its own.
- `onDeath` notes `cannon.trip = { needsFood: true }`. `stepCannonReturn`, right after `stepSkip`, starts the job whenever the cannon is out and nothing else is active. It also covers a watchdog reset.
- `bankOnTheWay`: shortest way from the bot over the bank to the cannon, dungeons counted at their surface position.
- `makeCannonRoom` drops held food until 4 slots are free, 5 when no cannonballs are held (the loaded ones come back too).
- `endCannonJob` does not end while the cannon is out.
- Two older faults in the way, also fixed: the noted tile was two tiles off, because the server moves the bot after Set-up. And an ordinary pickup left `placedAt` set, or forgot the tile when it failed.

## Death test
In `tests/phase01.mjs`, "the cannon is out and the bot dies", with the real bot loop and a stand-in world written from `cannon_setup.rs2` and `death.rs2`. No interruptions, as Doughnut asked. Cannon at the hill giants, death after 5 minutes, respawn in Lumbridge.

| | `13efdf4` | `7c81b17` |
| --- | --- | --- |
| After the death | bank check in Al Kharid, then idle | Varrock West, 10 food |
| Cannon | decayed 20.1 min after the death | in the pack 3.1 min after the death |

## Time from Skip to the new task
`measure-skip.mjs` next to this file writes a test into `tests/zz-measure.mjs`; run it with `PER=300 bun tests/zz-measure.mjs <project> "measure skip"` and delete it afterwards. Random presses, 12 kinds of task, stand-in world. The numbers are game time.

| | Presses | Average | Median | Longest |
| --- | --- | --- | --- | --- |
| Running | 48 | 26 s | 3 s | 124 s |
| Walking | 145 | 58 s | 32 s | 259 s |

Finding the task itself takes about 1 s. The rest is waiting for the step that is running, nearly always a walk: Skip is only read between two steps. In 5 of 48 and 23 of 145 presses the task had ended by itself by then. **Not changed, open for a decision:** letting Skip break off a walk.

## Checks
r38 and r44 52 of 52, eight phase01 cases, types, both bundles repeatable. No full suite.

## Not proven
- Real client, real server, real cannon. Monsters, running energy and routes are not in the stand-in world, so the 3.1 minutes are a rough figure.
- Dropping food and a second death were not part of the death run. Dropping has its own tests, a second death has none.
- After a restart of the script the bot does not know about a cannon it left standing. `placedAt` and the tile are not saved. Not changed.
- Other things lost in the death are not fetched.
