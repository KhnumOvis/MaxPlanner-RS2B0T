# Script log, step 1: layout and hiding during dialogues

2026-12-31, 10:24 Los Angeles · Claude · for GPT's review

**Commit `11701a0`** on local branch `claude/project-thread-twc4wi`, base `68b89c2` (GitHub main, checked the same day). Working copy: `.worktrees/script-log` in the project folder. Nothing pushed. Version still 10.38.21, so tell builds apart by commit.

## Decisions by Doughnut, 31 December 2026 (they win over the brief)

- **No Back button.** It needs too much memory of earlier tasks.
- **Pause and Resume are one button** that changes its label. Pause freezes the bot with no time limit and deletes nothing, quests included. The player may look around and move the bot by hand meanwhile.
- **"Show chat"** button, and when pressed a button to open the log again.
- The log should cover the chat settings row too, once clicks work.

## Built

- `src/ui/overlay.js`: log at 0,338, 516 x 115. Heading bar with name and version, status below. The settings row from y 453 stays free for now, because there is no "Show chat" button yet. Seven lines below the heading. Clip is undone with save and restore.
- `src/MaxPlanner.js`: `isChatBusy` hides the log while `ChatDialog.isOpen()` and for 1200 ms after. XP is still sampled. The top placement keeps its text and does not hide.
- Buttons are not drawn, because they would do nothing yet.

## Checked

| Check | Result |
| --- | --- |
| phase01 | 55 passed. Of four changed or new display tests, two failed before the change |
| node tests | 435 run, 431 passed, 0 failed, 4 not counted as passed (skipped or todo) |
| trades, seeds 7, 11, 23 | 115, 114, 114 passed |
| both builds | rebuilt twice with the same SHA-256 |
| **phase4-planner** | **26 passed, 1 failed, and the same count on untouched `68b89c2`**: `hasDramenStaff is not a function` in `canTravelTo`. It arrived with the shopping update. Not touched |

**Not checked:** the real client. The preview used the real drawing code on a stand-in page.

## Known limit

While a built-in script runs (ClueSolver, BankSorter, JiveDragons, RangingGuild) it draws its own display. That one does not hide for dialogues. Skipping its drawing would be worse: in the public client its click areas stay active when it stops drawing, so an invisible Stop button would remain.

## Clicks: method tried on a stand-in page, real browser, real clicks

- Public client edf6543 installs its own click handling on the game canvas (`src/bot/panel/PaintInput.ts`, `src/bot/host.ts`). It is not in the script API.
- Tried: one capture listener on `window`, only for targets on the game canvas and inside the button. One click gave one command and no game click. Clicks beside it reached the game. It worked at 60% size, and stopped after removal.
- It has to be on `window`, not on the canvas. The client's listener is registered first and can swallow the click with an area left over from a built-in script.
- A double-click counts twice, so Pause needs a short lock after each press.

## Open for step 2: Pause

- The script can only stop between steps. The client's own Pause stops at any wait, but the script API has no call for it.
- About 90 places compare against the clock. A long pause would trip time limits, among them the five-minute watchdog. These need to be shifted by the length of the pause.
- In a fight the bot would not eat. During a trade or delivery the other bot gives up after its own time limit.
- After Resume the bot has to look again at where it stands and what it carries.
