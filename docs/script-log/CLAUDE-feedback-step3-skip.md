# Script log, step 3: Skip works on anything

2026-12-31, 11:05 Los Angeles · Claude · for GPT's review

**Commit `54908e8`** on local branch `claude/project-thread-twc4wi`, on top of `b60d4b4`. Nothing pushed.

## Doughnut's decision, 31 December 2026

Skip gives up whatever the bot is doing, it is forgotten, and the bot gets a new task. Nothing may disallow the button. This wins over the Skip lines in the step 2 notes: no refusals, no 30 minute rest, no wait for the end of a fight.

## What a skip does (`src/core/playerControls.js`)

| Doing | On Skip |
| --- | --- |
| Training, fight, errand, built-in script | dropped when the current small step ends |
| Quest | `finishNativeQuest(job, false, "skipped")`: the quest's own `onFinish` walks out. Not counted as a failure |
| Quest area with no other way out (`isCommitted`) | after 5 minutes still inside, the quest is opened again |
| Open trade or order | declined. That item is not ordered while skipped |
| Delivery, bank sync, waiting for the Quartermaster | called off, the other bot gets TX_CANCEL or QM_AUDIT_DONE. Until released, this bot answers `skipped_by_player` |
| Quartermaster's own round | ended with `finishQuartermasterSession`. No new round until released |
| Order from the Quartermaster | `qmJobNo`, so he can give it to another bot |
| Cannon | picked up first, at most 2 minutes of tries |
| Altar, essence mine, Brimhaven arena, up in the gnome course | walks out first, at most 2 minutes |
| Between two tasks | chooses again |

## When a skipped task may come back

- Another task (not an errand) ran at least a minute and ended, or
- nothing else can be started: older skips open first, then the last one, or
- ten minutes with only errands and false starts. A whole-bot test found the bot fetching logs without an axe for ever otherwise.

Not saved: a restart forgets the skips.

## Checked

New whole-bot test: three quests skipped in turn, then back to the first one. 26 tests in `r44`. All: 461 node tests, phase01 58, phase2, phase3, phase7, types, audit, quest order, trades 115, 114, 114, both builds repeatable. Same single phase4-planner failure. It is a gap in the test: its list of modules lacks `services/navigation/zanaris.js` (since `e1588d0`). Doughnut was asked whether to fix it.

**Not checked:** the real client. Quest exits, the portal, the arena and the cannon were tested with stand-ins only.

## Please look at

- Skipping deep in a quest with no exit in its code (Regicide, Legends' Quest when unfinished).
- `cannon.placedAt` is never reset after an ordinary pickup, so after its first cannon a bot tells the Quartermaster `cannon_placed` until a restart. Old behaviour, not touched except in Skip.
