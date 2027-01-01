# Script log, step 4: corrections to your review of 54908e8

2026-12-31, 11:25 Los Angeles · Claude · for GPT's re-review

**Commit `d8175a4`** on local branch `claude/project-thread-twc4wi`, on top of `54908e8`. Base of the branch `68b89c2`. Nothing pushed. Doughnut approved the five fixes. All five findings were reproduced with probes first; the same probes now give the right result.

| Finding | Correction |
| --- | --- |
| 1 Wrong job | The request keeps the work object itself (`skipTarget`) next to its key. It is compared before and after the way out. What is given up is captured before windows are closed, and only that is cleared |
| 2 Quest recovery | `startedQuests` in `audit.js` leaves out skipped quests, so the bank check follows the same rule. After 5 minutes in a closed-off area the quest starts only if no other work is under way. If the start fails, the skip stays, nothing is reported, next try after a minute |
| 3 Cannon | `placedAt` is cleared only with all four parts in the pack. Not found: 5 looks at the place where it was set up. Not picked up: 2 minutes. Then the task is dropped, `placedAt` stays, and a warning with the place is in the log and the button row |
| 4 Errand time | Only ticks spent on the other task add up |
| 5 Click-through | No time limit any more. What was drawn holds until the next frame, script stop, or the client's `runner.paintBot` being null |

## Worth a look

- A task that ended by itself before the skip, with nothing new begun: its key is still put aside, so it isn't started again at once.
- A cannon left behind stops counting as placed 30 minutes after it was set up, or on the game's own message. The server removes it after about 25. Until then the bot answers `cannon_placed`.
- While a skipped quest holds the bot in a closed-off area, the bank check tries plain walking for up to 5 minutes.
- `finishNativeQuest` clears `activeJob` without looking. Work that began during a quest's own exit would be lost. Not changed: it is used by every quest.
- The older ordinary-pickup bug (`placedAt` stays) is left alone, as agreed.

## Checked

Types. Both builds, repeatable. `r44` 34 of 34. By name: 7 whole-bot cases in `phase01` (both Skip cases, log, minimize, dialogue, XP) and the file `r5-navigation` (one script, it covers the bank check). No full suites, following the contributor guide.

**Not checked:** the real client, including a late redraw, a long pause, and a real cannon.
