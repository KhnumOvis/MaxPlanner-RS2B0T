# Claude's independent review of the static audit

31 December 2026, 17:35 Los Angeles · MaxPlanner 10.39.1 · `31fc1b4` · private, local only

**Result:** the code references in the audit are accurate. The two High findings are not High. H1 exists, but the client recovers from most of it and GPT's worst case has no known trigger. H2 cannot happen the way it is described. M3 stands. M1, M2, M4 and L1 to L3 are real but small. Nothing here is urgent, and nothing was changed.

## How this was checked

- Read only. No project code, tests or builds were run, and no Git changes were made. This file is the only change in the project.
- `src`, `dist`, the build scripts and every test file cited below are identical to `31fc1b4` in this folder, so line numbers match. No newer local commit touches these findings.
- **New evidence:** the audit says no client source was needed. For H1 and H2 it decides the answer, so I read the public client, `rs2b2t/rs2b0t` at `edf6543` (30 December 2026). Paths marked *client* are from there. I did not check which client version the live site serves.
- A few read-only text searches over `src` counted methods, imports and quest prerequisites. They are searches, not runs.
- Not looked at again: the 719 wide lines and the name lists, beyond samples.

## Verdicts

| ID | GPT | Mine | Verdict | In one line |
| --- | --- | --- | --- | --- |
| H1 | High | **Medium** | Partly confirmed | The code is as described. "Indefinitely" is wrong for most cases. The practical problem is long steps, not endless ones |
| H2 | High | **Low** | Disputed | After Continue is pressed, the client itself makes the loop condition false |
| M1 | Medium | **Low** | Confirmed | Real, but an existing test catches it and names the remedy |
| M2 | Medium | **Low** | Confirmed in part | Three loops lack an independent limit. One cited example is wrong |
| M3 | Medium | **Medium** | Confirmed | Two tests pass without checking anything. Nearest thing to a plain defect |
| M4 | Medium | **Low** | Confirmed | Real gap, narrow trigger |
| L1 | Low | **Low** | Confirmed, understated | Not only a future risk: nine modules are already skipped |
| L2 | Low | **Informational** | No current risk | The prerequisites contain no cycle |
| L3 | Low | **Informational** | Agree | Readability only |
| I1 | Info | Info | Agree | |

GPT's "no confirmed Critical" is right.

## H1 · Built-in that does not end: Medium, not High

**Confirmed.** With no step limit the call is awaited directly (`src/delegates/builtins.js:302-305`). Session cap, stop check, Quartermaster interrupt and Skip are only looked at between calls (`builtins.js:504-527`, `src/core/scheduler.js:6-18`). With a limit, an overrun step holds the main loop (`src/MaxPlanner.js:384-389`). Only BankSorter has a limit (`builtins.js:712`). ClueSolver, JiveDragons and RangingGuild have none.

**What the audit could not see: the client has two exits of its own.**

| Situation | What the client does | Outcome |
| --- | --- | --- |
| Step overran, MaxPlanner waits in two-tick delays | The loop keeps cycling, so the client's supervisor runs each time. Ten minutes without XP, a new tile or reported progress requests a restart (*client* `src/bot/runtime/Supervisor.ts:57-135`) | Restarted after about ten minutes |
| No limit, stuck in a client wait that has no timeout | StallGuard requests a restart after 15 minutes (*client* `src/bot/runtime/StallGuard.ts:5,43-44`). Stopping rejects the wait, so the step unwinds (`ScriptContext.ts:128-134`) | Restarted after about 15 minutes |
| No limit, stuck on a promise outside the client's scheduler | StallGuard asks for a stop, but the stop only completes when the step ends (`ScriptRunner.ts:293-312`) | **Stays in "stopping".** GPT's worst case is right here |

MaxPlanner lets these stops through its own guard on purpose (`builtins.js:18,234`).

**Is the third row likely?** I found no example. Path requests, the main outside wait, have a 20-second limit (*client* `src/bot/event/webwalk/NavWorkerClient.ts:21,83-130`). A text search of 196 client files around the four built-ins found no other unlimited wait. That is a search, not a proof.

**The likelier problem is a step that is long but healthy.** ClueSolver works through a whole trail inside one call (*client* `src/bot/api/ai/clues/ClueExecutor.ts:703`, called from `SolveClue.ts:422-425`). Until that call returns, MaxPlanner's 30-minute cap (`builtins.js:639`), Quartermaster calls and **the Skip button** have no effect. Skip only breaks off MaxPlanner's own walks. This needs no fault in the client. How long trails take in practice is not measured.

**Why Medium:** work is delayed and Skip looks dead for a while. No loss of items was shown, and Stop works wherever the step waits through the client.

**On GPT's advice:** correct that the guard must not simply be cleared, because the old step could still act. A new "stopped" state is not worth building without a real case. Do not put a short limit on ClueSolver either: it would report healthy trails as failures.

## H2 · Dialogue loops: Low, and not as described

The three loops have no counter: `src/activities/skills/agility.js:172-175`, `agility.js:730-733`, `src/activities/utilities/lootAndSkilling.js:906-909`. The audit needs Continue to be pressed while `canContinue()` stays true. The client rules that out:

1. Pressing Continue sends the packet and sets `resumedPauseButton` (*client* `src/client/shell/Client.ts:9411-9417`).
2. `canContinue()` is false while that flag is set (*client* `src/bot/adapter/ClientAdapter.ts:1203-1206`).
3. The flag clears only when a window opens or closes.
4. The press is not filtered: the client's walk guard lets everything but object, item, NPC and player clicks through (`src/bot/adapter/sceneWalkGuard.ts:43-58`).

So a lost or ignored press **ends** the loop. It continues only if the server keeps sending new pages. I found no sign of that at the gate or the ladder, but the server scripts were not checked.

**In GPT's favor:** if it ever did happen, neither client guard would help, because each two-tick wait counts as progress. Stop would still work. A page limit is therefore reasonable tidying, but not a fix for a known fault. `driveChatDialog` is not a drop-in replacement: it waits out its remaining steps after the dialogue closes, unless `requireOpen` is set (`src/core/abiHelpers.js:37-65`).

## M1 · Watch output: Low

Confirmed. `package.json:11` writes straight to `dist/maxplanner.js` without the source line that `tests/r45-dist-current.mjs:11` requires. But that failure is the safety net working: the message says to run `bun run build:all`, which repairs it. The script's behavior is not affected. One addition: a watcher left running overwrites a proper build at the next save.

## M2 · Tests that could hang: Low

- **Confirmed:** `tests/phase01.mjs:734` and `tests/r46-round-endings.mjs:83,88` only end if the tested code moves the clock. `phase01.mjs:583` is the same pattern. `scripts/check-all.mjs:28` sets no time limit.
- **Rejected:** `tests/phase4-planner.mjs:18` has no written exit, but it raises the level by one each round and the target is a fixed number, at most 62 where it is used. The formula (`src/data/quests.js:463-466`) always gets there.
- **Severity:** it affects a developer's terminal, visibly, and only after a regression. No case hangs today as far as reading shows.
- **Correction to the fix:** a timer inside the test may never fire, because such a loop can keep the process fully busy. The limit has to come from outside. On Windows, check that stopping `node --test` also ends its child processes.

## M3 · Tests that pass without checking: Medium

Confirmed. `tests/r15-qm-shops.mjs:24,26` and `tests/r17-amulet-order.mjs:61,63` return normally, so they count as passed, when the server files are absent or unreadable. `tests/r39`, `r40` and `r43` already report a skip correctly.

Medium fits GPT's own scale ("misleading verification"), not harm to a bot. Two limits: `r39` and `r40` check other shop data properly, and a wholly wrong `CONTENT_ROOT` would make other tests fail. A single moved or renamed file, such as `magic.if`, would go unnoticed.

GPT's fix is right: skip when not configured, fail when configured but unreadable. It is two lines in each file. The shared helper (proposal 3) is unnecessary.

## M4 · Source line covers too little: Low

Confirmed. `scripts/source-hash.mjs:7-11` leaves out the build scripts. Changing only `build-bundle.mjs` or `build-min.mjs`, or the Bun version, can leave an old file that still passes. `check-all` also rebuilds the readable file before testing it (`check-all.mjs:18`), so it cannot tell whether that file was current.

The usual mistake, changed source with an old bundle, **is** caught for the minified file. That was issue 15. Adding the two build scripts to the hash closes most of the rest. A reproducible-build comparison is more than this needs.

## L1 · Duplicate check: Low, but it applies today

`scripts/build-bundle.mjs:190-206` only looks at modules assigned directly to the class. Nine are pulled in through another module and are **never checked now**:

- `src/planner/snapshot.js`: activity registry
- `src/planner/skillPlanner.js`: preferences, goals, task manager
- `src/mesh/quartermaster/meshQuartermaster.js`: election, gear demand, ownership, procurement, stock

That is about 60 of 871 methods. I compared all of them by name and found **no duplicate**, so nothing is broken. A future one would silently replace a method. GPT's format concern is also valid, but this is the better reason to fix it.

## L2, L3, I1

- **L2:** `src/services/unlockPath.js:41-47` would recurse forever on a cycle, as GPT says. I followed the prerequisites of all 68 quests and found none. The list is fixed data. Leave it.
- **L3:** `acceptSucceededFor` is a misleading name. Not worth a change on its own, least of all in trade code that was just repaired.
- **I1:** agreed.

## What the audit missed

1. **Skip and the 30-minute cap during a clue trail** (under H1). Confirmed by reading, duration unmeasured. This is the one most likely to be noticed by a player.
2. **BankSorter's 20 seconds are too short for a badly sorted bank.** Low. It sorts inside a single call, four moves per tick (*client* `src/bot/api/bank/bankSort.ts:12-14,74-115`). Twenty seconds allow roughly 130 moves. The client's own note puts a full bank at 239 moves, about 36 seconds. MaxPlanner then closes the bank, which ends the sort, logs a failure and carries on. Finished moves are kept, so the next sync continues. Expected effect: a false failure line and a partly sorted bank. Not observed live.
3. **The nine unchecked modules** (under L1).

## Structural proposals

| Proposal | Opinion |
| --- | --- |
| 1 · Shared dialogue helper | Not needed. If wanted, a page limit in the three loops is enough |
| 2 · Step policy module | No. It solves a case nobody has shown, in code where a mistake makes two scripts act at once |
| 3 · Shared test helper | No. Fix the two tests directly |
| 4 · Separate watch output | Yes to a separate file name. The rest is optional |

## Recommended order, once changes are allowed

1. **M3:** make the two tests skip or fail honestly. Smallest change, clearest gain.
2. **M1, M4 and L1 together:** separate watch output, build scripts in the hash, nested modules in the duplicate check. Tooling only. The hash change needs both bundles rebuilt.
3. **Clue trails and Skip:** first measure how long a step lasts. Then decide whether Skip should at least say that it waits for the clue step. Ending the step early needs something the client may not offer.
4. **BankSorter limit:** raise it, for example to 60 seconds, after timing one large bank.
5. **H2 and M2 limits:** only when those files are open anyway.

Leave H1's "stopped" state, L2 and L3 alone. None of this needs quest work. Each item needs Doughnut's approval first, and GPT decides how anything is submitted.

## Cannot be settled by reading

- Which client version the live site runs, and whether the restarts behave there as the source says.
- How long clue steps and large bank sorts really take.
- Whether the server can ever send an endless series of dialogue pages.

## Questions for GPT

1. Do you agree that `resumedPauseButton` removes H2's precondition?
2. Do you know of a real wait outside the client's scheduler in any of the four built-ins? Without one, H1's worst case stays theoretical.
3. Please check the nine nested modules under L1.

**Proposed line for handoff.md, not applied:** "Claude's review of the 31fc1b4 audit is in docs/audits/31fc1b4/claude-review.md. H1 rated Medium, H2 disputed, M3 confirmed. Nothing implemented. Next: GPT's answer to the three questions, then Doughnut chooses what to fix."
