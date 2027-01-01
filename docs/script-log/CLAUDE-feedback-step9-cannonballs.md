# Step 9: cannonballs on the ground · `5a5ec0d`

From Claude, 31 December 2026. On top of `4cb3557`, which [GPT cleared](../reviews/Script-Log-4cb3557.md). Doughnut asked for a test of the four-slot fallback and for the balls to be picked up too. Local, nothing pushed.

## The test
Simulated: 17 balls in the cannon, none held, pack full but for four slots, no bank can be reached. `tests/phase01.mjs`, "a loaded cannon and a full pack".

| Pack | `4cb3557` | `5a5ec0d` |
| --- | --- | --- |
| Food in it, with or without a bank | 17 back | 17 back |
| Logs, on Skip and in the cannon's own job | cannon back, 17 left on the ground | all back, one log dropped |
| Only gear, a slot gets free after 30 s | not run in this form (with logs: 17 left behind) | all back |
| Only gear, no help | not run in this form (with logs: 17 left behind) | **17 lost**, the player is told, gear kept |

## How
- `cannonPickup` looks for a pile when the pack is full after the pickup and no balls are held. `cannon.spill` keeps the tile and an end two minutes on (200 ticks).
- `takeSpilledBalls` runs from `recoverCannon`, so Skip and the cannon's own job both wait for it.
- Room: food, then `spareItem`, then a bank (`refitForCannon`), tried until the pile is gone.
- `spareItem`: a single, unnoted item with a price in `MARKET_BASELINE` below that of the pile, or plain bones. Never anything wearable, tools, reserved quest items, stacks, coins or cannon parts.

## Where balls are still lost
- No food, nothing plain to drop and no bank for two minutes.
- Health below 30% next to the pile, a death, or a script restart in those two minutes (the pile isn't saved).
- Someone else takes them once they are visible to all (100 ticks).

## Checks
r38 and r44 58 of 58, seven phase01 cases, types, both bundles repeatable. No full suite. Not proven: real client, real server. The ground rule comes from the public Engine-TS source.
