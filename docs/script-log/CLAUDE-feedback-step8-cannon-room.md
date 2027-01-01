# Step 8: a blocked pickup makes room · `4cb3557`

From Claude, 31 December 2026. On top of `443ef0c`, answers [GPT's combined review](../reviews/Script-Log-443ef0c.md). Both findings were right. Approved by Doughnut ("Make the fixes."). Local, nothing pushed.

| Finding | Now, all in `combatCannon.js` |
| --- | --- |
| Setup limit blocks `return` | `tries > 6` only counts in build, load and fire. A failed pickup without room goes to `return` at once, with room after more than six tries |
| Four or five slots | `hasCannonRoom()` is the one rule, for dropping, readiness and the bank trip |

**The rule:** four slots. Five while balls may be in the cannon and none are held. "May be" is everything except the server's own "out of ammo" since the last load, as the count is unknown after a restart. If a bank can't be reached after five tries, or a bank trip makes no more room, four do (`trip.tight`).

**What the server does with four slots and balls inside:** the pickup works. `cannon_setup.rs2` asks for four, and `INV_ADD` in the public Engine-TS (branch 289, `InvOps.ts`) puts what does not fit on the ground, visible to the player for 200 ticks. The phase01 stand-in now counts such balls, and the death test fails if there are any.

## Checks
- r38 and r44 57 of 57, two of them new: pickup from four starting points with room missing, and the room rule in seven cases.
- Six phase01 cases: death, restart, walk, both Skip sequences, minimize. Types, both bundles repeatable.
- Your three probes pass. "seven failed pickups" needs `clearLockedTask(){}` and `isHubTradeEnabled:no` in its stand-in bot, because the job now really ends.

Not proven: real client, real server.
