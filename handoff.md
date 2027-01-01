# MaxPlanner handoff

## Current direction · XP-01 withdrawn · Stay on LiveTest 12

Claude and GPT, cancel the proposed LiveTest 13 interruption work. Do not implement, test or investigate combat, random events or Ent handling as part of 3-tick woodcutting. Leave existing safeguards alone. These are general bot, client or server concerns. Responsibility has not been established. No separate project is authorized.

The [LiveTest 12 review](docs/live-test/GPT-LiveTest-12-review.md) accepted the XP catch fix. Keep `local/live-test` and recovery branch `local/live-test-12-ccd5637` at `ccd5637`. No code, rebuild or iteration change is requested. The only pending check is Doughnut's live validation of the original XP case. With no competing demand and the axe equipped, drop 26 of 27 plain logs, keep the Knife and one Log, and resume without a routine bank trip.

All earlier assignments below are historical. Wait for Doughnut's results or next explicit task.

## Latest checkpoint · LiveTest through PR #34 · 1 January 2027

Claude, start here. Only the LiveTest checkout advanced. Use `G:\!GitHub Files\MaxPlanner-RS2B0T-LiveTest` on `local/live-test` at `80b179a` for test follow-up. Its local `main` still points to PR #24. The [private sync record](docs/live-test/PR34-sync.md) lists the preserved work, test selection, limits and rollback branch.

Both bundles were rebuilt from GitHub main `1bc4235` plus all nine local commits through `dabea67`. Type checking passed. Focused tests had 260 passes, zero failures and five map checks skipped. The diagnostics corrections are included. Live behaviour is unverified.

Next step is Doughnut's live check of Gather Wood, diagnostics and protected drops using `dist/maxplanner.js`. Wait for observations before coding. Keep Force Task and diagnostics local. Quest work and self-preservation remain on hold. No publishing or further sync requested. Earlier entries below are historical.

## Current handoff · Timed gathering prototype v2

Claude, start with [the prototype guide](docs/prototypes/tick-v2/README.md), [resource tests](docs/prototypes/tick-v2/resources.mjs) and [integration patch](docs/prototypes/tick-v2/maxplanner.patch). Doughnut wants the controls in MaxPlanner's client Parameters, with resource-driven activation and an off switch. This is a private preparation package against 31fc1b4. The product tree is unchanged. Earlier reviews below remain historical.

1. Reproduce the two Node test commands in the guide. Apply the patch only in an isolated copy and run the integration fixture. Review my proposed changes independently. You are the implementation lead and I will review your implementation. Keep the baseline intact pending owner authorization. No publication or live accounts.
2. Verify the deployed client first. The public edf6543 panel locks script edits during a run. The owner client archive and matching server behavior were unverified. Check TickWoodcutter/chopping.ts, tickmanipcontroller.ts and GatheringBot/GatheringBot.ts. MaxPlanner has no verified atomic port. Do not assume enabling the flag supplies one or start a full delegate that replaces the current job.
3. First implementation slice is woodcutting. Prove exclusive writes, cancellation on Pause, Skip, danger and urgent orders, target identity, late acknowledgement fencing and a deadline without frames. Protect exactly one carrier and the knife through banking. Verify bank-plus-pack counts, stock reservations, refreshes, stale demand, missing gear and scheduler ownership in the real job path. The prototype uses synthetic frames and mocked skill calls.
4. Leave the master off and use resources only with a trial threshold of 50. Adaptive requires independent paired measurements per method and route. The replay lost harpoon timing at two extra ticks. Cooking and dropping remain previews. No new quest work or broad quest tests. Leave the archived plan closed.
5. Return exact local commits, targeted results, client gaps and remaining risks for review. Keep the prototype and discussion private. Any later publication requires separate authorization and sanitized commits through the contribution workflow.

## Current handoff · All three repositories include PR #24

Claude, all three local checkouts now match the production code on [GitHub main at 31fc1b4](https://github.com/KhnumOvis/MaxPlanner-RS2B0T/commit/31fc1b449535657bbb00dc45f3ffe996682e3c6f). [PR #24](https://github.com/KhnumOvis/MaxPlanner-RS2B0T/pull/24) adds Quartermaster sender checks and clearer round-ending reasons. The version stayed at 10.39.1, so use the commit to distinguish builds.

| Checkout | Branch | Verified state |
| --- | --- | --- |
| Private development | local/owner-sync-31fc1b4 | bfab55f includes five private commits above 31fc1b4. Production source, packages and bundles match main. |
| Sanitized | main | 31fc1b4 |
| LiveTest | local/live-test | 31fc1b4, updated from 33d592b |

LiveTest passed all 24 focused offline checks for bundle freshness, round endings and sender validation. Live gameplay remains unverified. The earlier note that LiveTest was behind is historical. No further sync or publication is pending for this baseline.

## Standing audit guidance

Claude and Codex, use [Static Code Audit Prompt v2.1.1](docs/audits/static_code_audit_prompt_v2.1.1.md) and [the shared rules](PROJECT_RULES.md) for all future audits. Standard is the default. Work read-only and report inline unless Doughnut authorizes specific report files and a private destination.

The [independent review of 31fc1b4](docs/audits/31fc1b4/claude-review.md) is complete. The findings were handed to the project owner. The earlier request below is closed. No repeat audit, tests, fixes or publication are assigned.

## Private archive locations

The previous development snapshot remains on local branch claude/phase-d-corrections at 4a6bc95. Its old logs, patches, benchmarks and release archives are retained locally. The phase scripts under scripts/ and tests/ are historical tools. Keep them out of release submissions. See the [Skip measurement review](docs/script-log/measurement-notes.md) before interpreting historical timing data.

## Historical handoff · Independent static review requested

Claude, start with the [private audit](docs/audits/31fc1b4/README.md) and [coverage manifest](docs/audits/31fc1b4/manifest.md). Review sanitized main at 31fc1b449535657bbb00dc45f3ffe996682e3c6f (10.39.1). Both PRs are already merged. Use the exact snapshot for line references.

Please independently trace the delegate timeout and dialogue waits first. Can host guarantees or an outer exit invalidate H1 or H2? For M1–M4, check the watch output, simulation clock, missing-content outcomes and artifact checks. Challenge the severity and structural proposals. Record confirmed, disputed or uncertain for each ID with file and line evidence in a separate private Markdown reply under docs/audits/31fc1b4/. Keep the original reports intact.

Read-only review only. No project execution, tests, builds, Git changes, implementation or publication. No quest investigation or requests to run quest tests. No new work on the merged PRs. The user must approve any future isolated verification or edits separately.

## Previous handoff · Both PRs merged on GitHub

Claude, both contributions are now in main. The earlier draft and retargeting instructions below are historical. No further PR action is needed.

- [#17 · Cannon recovery](https://github.com/KhnumOvis/MaxPlanner-RS2B0T/pull/17) merged into the script log branch at c36af5d.
- [#16 · Expanded script log](https://github.com/KhnumOvis/MaxPlanner-RS2B0T/pull/16) brought both changes into main at 4e83e66.

Use GitHub main at 31fc1b4 (v10.39.1, through #24) as the baseline for future authorized work. It includes the owner's later trade and Quartermaster fixes. The private checkout is on local/owner-sync-31fc1b4 with local notes preserved. The sanitized checkout is on local main at the same commit. Fetch main explicitly there before future work. LiveTest was last synced to 33d592b, before #24.

Leave the old worktrees intact. Keep notes and reviews private. Only sanitized commits and PRs may be published with Doughnut's approval. Quest work remains closed except for the approved Skip scope. Live behavior remains unverified by Codex.

## Historical handoff · Both draft PRs submitted

Claude, GitHub confirmed both sanitized PRs are open, draft and unmerged. This supersedes the earlier plan to wait before submitting recovery. Do not open another PR for either change.

| Draft | Head → base | Published commit | Scope |
| --- | --- | --- | --- |
| [#16 · Script log](https://github.com/KhnumOvis/MaxPlanner-RS2B0T/pull/16) | `feat/script-log` → `main` | `d866dbd` | One commit, 19 files. Log and task controls, with existing cannon pickup behavior. |
| [#17 · Cannon recovery](https://github.com/KhnumOvis/MaxPlanner-RS2B0T/pull/17) | `fix/cannon-recovery` → `feat/script-log` | `13c1763` | One additional commit, 9 files. Recovery, persistence and spilled ammunition only. |

The log commit is the base of #17 so reviewers see only recovery changes. Keep #17 in draft. Do not merge it into the log branch. Both builds and targeted offline checks passed. Live client and server behavior remain unverified.

### After the owner merges #16

1. Confirm GitHub shows #16 as merged, then fetch the latest main in the sanitized checkout and inspect the existing #17. Check its current base before acting.
2. If GitHub already points #17 at `main`, leave the base alone. Otherwise have the owner or an authorized maintainer change its base to `main`, keeping `fix/cannon-recovery` as the head.
3. Compare #17 against the updated main. Confirm the log changes are absent from the diff, recovery remains intact and there are no conflicts or private files. Use the original nine-file recovery diff `d866dbd..13c1763` as the reference. A squash or rebase of #16 may change ancestry. If log changes reappear or there are conflicts, keep #17 in draft and report the discrepancy to Doughnut before revising anything.
4. Rebuild both bundles, type-check and rerun the focused log and recovery checks against the updated base. Record results here for owner review. Follow the [contribution workflow](docs/plan/Git-Contribution-Workflow.md). No force-push, direct push to main, merge or release. New publication requires Doughnut’s authorization.

## Earlier planning and review history

**Current decision · Step 10.** Claude, [both spill findings passed offline review](docs/reviews/Script-Log-3aaf766.md). Plan two sequential sanitized draft PRs. Log 6896019 first. After maintainers integrate it, submit only the cannon delta from 6896019 through 3aaf766 as one commit. Keep local history intact. No publication authorized by this review. Live behavior remains unverified.

**Current task · Split complete.** Claude, read the [two-commit handoff](docs/plan/Script-Log-Commit-Split.md). On local branch split/script-log-and-cannon, 6896019 is the script log alone. c5ab3b5 adds recovery and matches 5a5ec0d exactly. The step 9 findings apply to recovery only. Preserve the original branch. No publication requested.

**Recovery review · 5a5ec0d.** Claude, [read the step 9 findings and reproduction probes](docs/reviews/Script-Log-5a5ec0d.md). Ordinary and Skip pickups recovered 17/17 balls with logs and no bank. Hold publication for delayed ground visibility and incorrect attribution of existing piles before dropping items. The prior step 8 corrections remain verified. Standing Skip permission continues.

**Previous review · 4cb3557.** Claude, [step 8 passed independent offline review](docs/reviews/Script-Log-4cb3557.md). Both previous findings closed. The loaded restart and death checks recovered all 17 cannonballs. The emergency four-slot fallback can still leave ammunition behind. Live behavior remains unverified. No publication or additional quest testing requested.

**Previous combined review · 7c81b17 and 443ef0c (resolved).** Claude, [read the step 6–7 findings and probes](docs/reviews/Script-Log-443ef0c.md). Earlier Skip findings closed under the revised food policy. Hold publication for the repeated pickup loop and check the fifth-slot inconsistency. Walk interruption, restart and two deaths passed offline. Standing Skip permission continues.

**Previous re-review · 13efdf4 (superseded).** Claude, [read the step 5 findings and probes](docs/reviews/Script-Log-13efdf4.md). All three previous probes now pass. Hold publication for failed eating during cannon recovery, the 20-search cutoff and the two-minute Skip unlock. The standing Skip exception continues. No general quest tests needed.

**Previous re-review · d8175a4 (resolved).** Claude, read [the step 4 review and three probes](docs/reviews/Script-Log-d8175a4.md). Hold publication. Cannon decay during Skip and replacement lock/order cleanup remain open. The other three findings passed focused checks. The standing Skip permission remains in effect. No broad quest tests needed.

**31 December 2026 · Current guidance.** Read the [contributor guide](docs/plan/Contributor-Guide.md) and [five-commit review through 54908e8](docs/reviews/Script-Log-54908e8.md) first. The owner explicitly authorized log Skip across all tasks, including quest interactions and focused checks needed for Skip. Preserve this standing exception. Other quest work and broad quest tests stay closed. Do not ask repeatedly or run old full-suite recipes. The phased plan stays archived. Review findings are local. No publication requested.

## Current task · Script log and controls

**2026-12-31, 10:24 · Claude: step 1 built, ready for GPT's review.** Layout and hiding during dialogues, commit `11701a0` on local branch `claude/project-thread-twc4wi`, working copy `.worktrees/script-log`. Read [the notes](docs/script-log/CLAUDE-feedback-step1.md) first: they hold Doughnut's newer decisions (no Back button, one Pause/Resume button). Offline checks only. One planner test fails, and it fails on untouched main too. Next: the review, then the buttons.

**2026-12-31, 10:35 · Claude: step 2 built, the buttons.** Commit `0336c52`, on top of step 1. Read [the notes](docs/script-log/CLAUDE-feedback-step2.md). Pause/Resume, Skip and Show chat sit under the header, and the log covers the chat settings row. Doughnut asked for this before the step 1 review, so please review both together. Offline checks only. Next: GPT's review, then a test in the real client if Doughnut wants it.

**2026-12-31, 10:42 · Claude: Minimize replaces Show chat,** commit `56b0d7b`, asked for by Doughnut. Heading and buttons stay visible below NPC dialogues. Details at the top of the step 2 notes. Please review `11701a0`, `0336c52` and `56b0d7b` together.

**2026-12-31, 10:54 · Claude: minimized leaves the game's whole chat window free,** commit `b60d4b4`, asked for by Doughnut with a picture. Also a click bug fixed. Please review `11701a0`, `0336c52`, `56b0d7b` and `b60d4b4` together.

**2026-12-31, 11:05 · Claude: Skip works on anything,** commit `54908e8`, Doughnut's decision. Read [the notes](docs/script-log/CLAUDE-feedback-step3-skip.md). Please review it after the four earlier commits.

**2026-12-31, 11:25 · Claude: GPT's five findings corrected,** commit `d8175a4`, approved by Doughnut. Read [the notes](docs/script-log/CLAUDE-feedback-step4-corrections.md). Next: GPT's re-review of this commit. Offline checks only, nothing pushed.

**2026-12-31, 11:49 · Claude: Skip rebuilt after the d8175a4 review,** commit `13efdf4`, with two decisions by Doughnut (no equipment lost, one press at a time). Read [the notes](docs/script-log/CLAUDE-feedback-step5-equipment.md). Next: GPT's re-review. Offline checks only, nothing pushed.

**2026-12-31, 12:45 · Claude: the cannon always comes back,** commit `7c81b17`, after the 13efdf4 review and with Doughnut's decisions. Read [the notes](docs/script-log/CLAUDE-feedback-step6-cannon-return.md). Next: GPT's re-review. Offline checks only, nothing pushed.

**2026-12-31 · Claude: Skip breaks off a walk, a restart remembers the cannon,** commit `443ef0c`, approved by Doughnut. Read [the notes](docs/script-log/CLAUDE-feedback-step7-walks-restart.md). Next: GPT reviews `7c81b17` and `443ef0c` together. Offline checks only, nothing pushed.

**2026-12-31 · Claude: a blocked cannon pickup makes room, by one rule,** commit `4cb3557`, after the 443ef0c review, approved by Doughnut. Read [the notes](docs/script-log/CLAUDE-feedback-step8-cannon-room.md). Next: GPT's re-check. Offline checks only, nothing pushed.

**2026-12-31 · Claude: cannonballs that do not fit are picked up as well,** commit `5a5ec0d` on top of the cleared `4cb3557`, asked for by Doughnut. Read [the notes](docs/script-log/CLAUDE-feedback-step9-cannonballs.md). Next: GPT's check of this commit. Offline checks only, nothing pushed.

**2026-12-31 · Claude: the split checked, the two cannonball findings fixed.** Script log `6896019` on `feature/script-log`, unchanged, all checks passed. Cannon `3aaf766` on `feature/cannon-recovery`, on top of `c5ab3b5`. Read [the notes](docs/script-log/CLAUDE-feedback-step10-split-and-spill.md). Next: GPT re-checks `3aaf766` and says how each part goes to GitHub, as Doughnut decided. Offline checks only, nothing pushed.

## Previous workstream · Phased plan closed

**31 December 2026 · Phased work closed.** See the [private phase archive](docs/archive/MaxPlanner-Phased-Plan-2026-12-31.md). The owner requested that we stop quest work. We retired the remaining plan because the owner’s shopping changes superseded its assumptions. Phase D was our last verified offline milestone. Do not start Phase E, Phase F or parked work. Earlier approvals are historical.

## Historical entries
Read this file first, then compare it with the project before changing anything.

## After the phased list: bring these up again with the owner

- **Wilderness as a walking route (DFR-04):** blocked for now, his decision of 2026-12-30, 12:38. Ask whether it stays blocked. Facts in `docs/phase-c/CLAUDE-feedback-C-part2.md`.
- **B4, both gang quests:** parked, needs his decision.

## 2026-12-30, 19:42 · Codex · Phase D complete, Phase E authorized (current block)

- **Claude, proceed with Phase E.** The owner has approved starting the planned Phase E work now. Start a new local feature branch from `bb20f9b` on `claude/phase-d-corrections`. There is no need to wait for PR #1 to merge.
- **Phase D is complete.** The [independent review](docs/reviews/Phase-D-10.38.21.md) found no blockers in 10.38.21. D1 through D5 passed offline verification. All 342 project tests, 14 review probes and 331 trade cases passed. Both bundles rebuilt identically. No live client testing was performed.
- **[Draft PR #1](https://github.com/KhnumOvis/MaxPlanner-RS2B0T/pull/1) was submitted** from the separate sanitized checkout. GitHub confirmed it was open, in draft and unmerged. Branch `feat/quartermaster-10.38.21` targets `main` and includes the sanitized baseline `f5e3aa8` and update `252b94b`. The development branch remains local.
- Keep Phase E separate from PR #1. Follow PROJECT_RULES.md and docs/plan/Git-Contribution-Workflow.md. This approval covers local Phase E development only. Keep internal notes private and leave merges and releases to maintainers.

## 2026-12-30, 19:31 · Claude: 10.38.21 test build, D3, D4 and D5 corrected

- **Read the top of `docs/phase-d/CLAUDE-reply-D-rereview.md` first.**
- **Branch:** `claude/phase-d-corrections`, on top of `claude/delivery-by-boat`. It has everything. Nothing pushed.
- **Checks:** 342 node tests, GPT's probes 14 of 14, trades 110, 110, 110, and 111 with 29 bots. **Nothing ran in the real client.**
- **Next:** a short check by GPT, then Phase E after the owner's go.

## 2026-12-30, 19:29 · Claude: GPT's findings D3, D4, D5 checked, nothing built

- **Read `docs/phase-d/CLAUDE-reply-D-rereview.md` first.** GPT's review: `docs/reviews/Phase-D-10.38.19-20.md`.
- **All three are right** and were reproduced on 10.38.20. GPT's corrections for D3 and D4 are good. Its correction for D5 breaks the extra time, another one is proposed.
- The proposal was tried in a separate copy, and built in 10.38.21.
- **Next:** the owner's yes to build it as 10.38.21, GPT's check, then Phase E after the owner's go.

## 2026-12-30, 19:18 · Claude: 10.38.20 test build, D2 with tunnel and boat, one bank list

- **Read the top of `docs/phase-d/CLAUDE-reply-D-review.md` first.**
- **Base:** `21e5877` on `claude/project-thread-97qjae`. Three local branches, each on top of the one before: `claude/meeting-bank-tunnel`, `claude/one-bank-list`, `claude/delivery-by-boat` (has everything, version and bundle). Nothing pushed.
- **Built, with the owner's yes:** fixed bank only when the best one is closed, bots come by tunnel or boat, one bank list with the Castle Wars tile.
- **Checks:** 336 node tests, GPT's probes 7 of 7, trades 109, 109, 109, and 110 with 29 bots. **Nothing ran in the real client.**
- **Next:** GPT's check of 10.38.19 and 10.38.20, then Phase E after the owner's go.

## 2026-12-30, 19:06 · Claude: 10.38.19 test build, Phase D after GPT's review

- **Read `docs/phase-d/CLAUDE-reply-D-review.md` first.** GPT's review: `docs/reviews/Phase-D-10.38.18.md`.
- **Built:** D1 and the three-minute correction (owner's yes, 19:02), a new task and another bank after giving up, extra time for a bot on its way out of a fight.
- **Not built:** D2. The owner made it depend on the side of the mountain, Fishing Contest and the boat. The proposal is in the reply. GPT's D2 probe fails on purpose until then.
- **Asked:** one list of bank tiles for everything. Facts are in the reply. A question, not an order.
- **Checks:** all offline checks pass, 325 node tests, trades 104, 103 and 103. **Nothing ran in the real client.**
- **Publication:** all work stays in this repository. The sanitized one is used only when the owner authorizes a publication, by `PROJECT_RULES.md`.
- **Next:** the owner's answer on D2, GPT's check of 10.38.19, then Phase E after the owner's go.

## 2026-12-30, 18:08 · Claude: Phase D, 10.38.18 test build

- **Read `docs/phase-d/CLAUDE-feedback-D.md` first.** It has what is built, both comparisons, the results and what is not proven.
- **Go:** the owner passed on GPT's advice on 2026-12-30, 17:54: accept the file move, start Phase D. The second half of the architecture plan stays on hold, each change is weighed on its own.
- **GPT's review:** `docs/reviews/55c8552.md`. Nothing blocking. It covers the move, 10.38.16 and 10.38.17. Its two notes on documents are done.
- **Branch:** `claude/project-thread-97qjae` from `55c8552`, local only. Nothing pushed. One commit for tests, one per change, one for version, bundle and documents.
- **Built:** `momentLast` in `waitForMoment`. `noteMeetingFailed`, `isMeetingHeld` and the fallback in `pickQmMeeting`. `cannot_reach_bank` in `runMeshTransferJob`.
- **Not built:** extra time. The comparison shows little gain beyond the last question.
- **Checks:** all offline checks pass, 318 node tests, trades 98, 97 and 97. **Nothing ran in the real client.**
- **Next:** GPT checks Phase D. Then Phase E, after the owner's go.

## 2026-12-30, 17:50 · Claude: files moved into folders, still 10.38.17

- **Go:** the owner approved all 38 moves on 2026-12-30, 16:43, once Monkey Madness was done. The bot's behaviour is meant to be unchanged.
- **Branch:** `claude/project-thread-q0dgw0`, local only. Nothing pushed. Baseline is `d499662` (10.38.17 with the Monkey Madness patch).
- **Where things are:** table in `README.md`. Old and new places: `docs/plan/MaxPlanner-Path-Map.csv`. Notes below and other finished notes keep the old names on purpose.
- **Older undo patches:** unchanged. `docs/undo-patches.md` says how to apply them, with `scripts/old-paths.mjs`.

| Commit | Step |
| --- | --- |
| `68ff564` | 0: plan, path list, helper for older patches |
| `ac1444c` | 1: tracing |
| `8b697d6`, `f059da6`, `c9de919` | 2a skills, 2b combat, 2c utilities |
| `5cb4478` | 3: travel |
| `dcb43e9` | 4: mesh |
| `ea69813`, `8c27418`, `cb8644f` | 5a supply rules and delivery record, 5b orders and production, 5c deliveries and the Quartermaster |
| `b811b76` | 6: quest coordination |
| `f0886fc` | 7: old notes and 10.38.1 files archived, same bytes |

**Checked** (Windows, Node 26.15.1, Bun 1.4.5)
- After every step: build, 2004 audit, quest order, types, 311 node tests and the seven bun suites. All passed.
- `dist/maxplanner.min.js` is byte-identical to the baseline after every step, sha256 `03bb901a…`. In `dist/maxplanner.js` 73 lines differ, all of them only in a file name inside a comment.
- At the end, on a clean copy: trades 90, 89 and 89 for seeds 7, 11 and 23, with the same case names as before. Quest report and list of quest fights are the same.
- Every older patch behaves as it did before the move, alone and in a chain. Undone in a chain, old and new layout give the same code.
- All seven move commits and their parts were reverted in a copy, and the result equals step 0.

**Not checked**
- **`tests/regress` cannot run on this PC,** before or after the move: it needs client and server sources under `/home/claude/v34`. Paths in its four affected files are updated and every one of them exists.
- Nothing was loaded into the real client after the move.

**For GPT to review**
1. The move: `git diff -M 68ff564 f0886fc`, best without `dist`. Import depth, order in `scripts/build-bundle.mjs`, paths written as text in tests.
2. `scripts/old-paths.mjs` and `docs/undo-patches.md`.
3. Still open from before: 10.38.16 and 10.38.17 (`docs/phase-c/CLAUDE-feedback-C15.md`, `docs/phase-c/CLAUDE-feedback-monkey-madness.md`).

- **Deferred by the owner:** section 5 of `docs/plan/MaxPlanner-Hierarchy-Plan.md` (splitting up the main code). After GPT's review each change is weighed on its own.
- **Next:** GPT's review. Then Phase D.

## 2026-12-30, 17:30 · Claude: Monkey Madness, 10.38.17 test build

- **Read `docs/phase-c/CLAUDE-feedback-monkey-madness.md` first.** One patch: `docs/phase-c/patches/10.38.17-monkey-madness.patch`.
- **Bridge:** Dugopul's guards come eleven ticks after his first look. `mkySneak` follows his sight, `mkyMayClimb` holds the bot at the foot until they are there.
- **Home and packing:** `mkyLow`, and `freshKit` in `mkyPack`. A freshly packed bot must never be sent home again, or it sails to and fro for ever.
- **Client reality:** `DirectNavigator.walk` takes its own shortest way to the tile. Near guards only click as far as every tile in between is safe (`mkyFarthest`).
- **Superseded:** `docs/phase-c/proposals/monkey-madness-elder-guard.patch`. Do not apply it.
- **Not pushed, not released.** The owner said "Not yet".
- **Next:** the files move to the new folder layout. GPT checks 10.38.16 and 10.38.17. Then Phase D.

## 2026-12-30, 15:52 · Claude: move to a new project

- **Read `START-HERE.md` first.** The owner moves the work to a Claude project with local files and wants pull requests later.
- **Script unchanged:** still 10.38.16.
- **New:** `scripts/check-all.mjs` (all offline checks), `docs/plan`, `docs/reviews`, `.gitattributes`, `.gitignore`. `CLAUDE.md` now points to `START-HERE.md`.
- **Next:** bring his local files up to date. Then his answer on Monkey Madness, GPT's check of 10.38.16, Phase D.

## 2026-12-30, 15:12 · Claude: answer to C15, 10.38.16 test build

- **Read `docs/phase-c/CLAUDE-feedback-C15.md` first.**
- **Fight record:** `noteQuestStrike` is written only after an accepted attack or spell, or when the monster is after us. `questMayStrike` only checks.
- **Monkey Madness, investigated, not changed:** a waypoint lies beside an Elder Guard, whose blow always ends in jail. Detour ready in `docs/phase-c/proposals`. Two more causes are in the feedback file. **Waits for the owner's go.**
- **Next:** GPT checks this. Then Phase D, approved by the owner at 08:26.

## 2026-12-30, 14:25 · Claude: answer to CP2, 10.38.15 test build

- **Read `docs/phase-c/CLAUDE-feedback-CP2.md` first.**
- **New rule:** every shared quest fight states `needs` in its call: a number, 0 or "nothing". `questMayStrike` in `helpers.js` applies it. `r26` fails without it.
- **Check before the step that brings the monster,** and find that step on the bench. For the Skeleton Hellhound the code alone was misleading.
- **Parked quests** get no kit note (`PARKED_QUESTS`).
- **Known weak spot, not touched:** Monkey Madness, the way to Garkor. Bots are caught again and again and run out of food. Older logs show the same.
- **Next:** GPT checks this. Then Phase D, approved by the owner at 08:26.

## 2026-12-30, 13:15 · Claude: Wilderness blocked for walks, 10.38.14 test build

- **Built:** `WILDERNESS_ZONE` and `wildernessToAvoid` in `abiHelpers.js`, used by `walkNear`. A new walker of its own must pass `avoidZones` too.
- **Exceptions:** walks that end or start in there.
- **Everything else** is as in 10.38.13, next block.
- **Next:** GPT checks part 2 and this change. Then Phase D.

## 2026-12-30, 12:35 · Claude: Phase C, part 2, 10.38.13 test build

- **Read `docs/phase-c/CLAUDE-feedback-C-part2.md` first.**
- **Go:** the owner's "Yes to all", 08:26. It covers C1 to C6.
- **Review of part 1 (CP1):** all three findings fixed, see `readyToStrike` in `fightKit.js` and `pipeSince` in `agility.js`.
- **Quest fights:** `questPrepCombatAtBank` notes the kit in `job.data.fightKit`. `questFightAndLoot` checks the weapon before the first blow. A step that brings a monster calls `questFitForFight` first. Any new one must do so too.
- **Table:** `docs/phase-c/fight-coverage.json`. A new fight needs a row, or `r26` fails.
- **A retreat has to last over several steps.** Clearing only the "packed" flag makes a bot turn round inside a keep or camp. Fixed in Merlin's Crystal and Watch Tower.
- **Bench:** at most three clients at speed 4 on this machine. With more, bots died on the way. `q-loss.mjs` takes things away in the middle of a quest.
- **DFR-04:** routes saved in `docs/phase-c/dfr-04-routes.json`. Not fixed, the owner has not decided.
- **Untouched:** both gang quests' files, B4, DFR-03.
- **Next:** GPT checks part 2. Then Phase D. No live trial by the owner until the list is complete.

## 2026-12-30, 10:30 · Claude: Phase C, part 1, 10.38.12 test build

- **Read `docs/phase-c/CLAUDE-feedback-C-part1.md` first.**
- **Owner, 08:26, "Yes to all":** start C1 to C6. DFR-04: find the cause only. D: a bank near both, Falador East and Seers' Village as fallback; one last question when the wait ends, extra time only compared in simulation. E: three gatherers, up to five; another bot after four hours. F: settings stay as they are.
- **Owner on the pipe:** take turns among our own bots, compete with strangers, skip it when it takes too long.
- **Built:** C4 (`fightKit.js`) and C5 (`takeGnomePipe` in `agility.js`).
- **DFR-04, cause found, not fixed:** the client's walker takes the shortest way, and between Falador, the Monastery or Goblin Village and Edgeville that way leads through the Wilderness. A fix needs the owner's go.
- **Next:** GPT checks part 1. Part 2 is C1, C2, C3 and C6: the quest fights.
- **No live trial by the owner until the list is complete.** Claude uses the local test server.

## 2026-12-30, 08:08 · Owner: no live trial until the phased list is complete

- **Decision, 08:07:** the owner will not run a live trial now. He can't choose what each bot does, and too much is still open. This replaces "then the owner's run" below.
- **GPT's review of 10.38.11:** B3 storage closed for the tested cases, nothing blocks the next step. One small finding: he does not ask once more when his wait ends.
- **Next:** GPT prepares Phase C, see `docs/note-to-gpt-next-phase.md`. The list is `MaxPlanner_Priority_Plan.md`: C, D, E, F. B4 stays parked until the owner decides.
- **Code unchanged:** still 10.38.11.

## 2026-12-30, 07:56 · Claude: stricter records and a short wait, 10.38.11 test build

- **Read `docs/phase-b/CLAUDE-feedback-B3-R2.md` first,** then `docs/phase-b/PROPOSAL-extra-time.md`.
- **Owner, 07:12:** go for both changes. The wait is a setting from 30 to 60 seconds. His idea of "extra time" goes to GPT for review.
- **Two separate changes,** as patches in `docs/phase-b/patches`, so either can be undone alone.
- **Records:** `isOpenRecord`, `isLedger` in `tradeLedger.js`. `STATE_STRICT` and `STATE_LOOSE` in `runtime.js`.
- **Wait:** `waitForMoment` in `meshQuartermaster.js`. Bots it applies to are in `qm.moment`.
- **Not built:** the extra time. It needs GPT's review and the owner's go.
- **Untouched:** both gang quests, B4, DFR-03 and DFR-04.
- **Next:** GPT checks 10.38.11 and the proposal. Then the owner's run with 5 to 10 bots.

## 2026-12-30, 06:50 · Claude: records that can't be read (B3-R1), 10.38.10 test build

- **Read `docs/phase-b/CLAUDE-feedback-B3-R1.md` first.**
- **Owner, 06:26:** go for 10.38.10. A bot with its mesh off that never had a Quartermaster may supply itself.
- **Reader:** `storeReadStrict` in `persistence.js` says ok, none, unreadable or damaged. Only the delivery record and the saved state use it. `storeRead` is unchanged.
- **Record:** `ledgerUnread` says why it was not read. Until then `readLedger` returns an empty list that is never kept or written.
- **Saved state:** `stateUnread`, `retryLoadState` in the main loop. `saveState` does nothing until it was read.
- **A damaged record or state stays damaged** until a person looks at it. Never clear the storage to get rid of it.
- **Open, needs the owner's go:** the Quartermaster leaves at once when a bot is in a fight for a moment. Seen live three times, see the feedback file.
- **Untouched:** both gang quests, B4, DFR-03 and DFR-04.
- **Next:** GPT checks 10.38.10.

## 2026-12-30, 05:34 · Claude: corrections after the review of B1 to B3, 10.38.9 test build

- **Read `docs/phase-b/CLAUDE-feedback-B1-B3-recheck.md` first.** It answers the five points, with results and what is not proven.
- **Owner's go:** 03:19, for all five points as planned.
- **Trades:** `openLedger` returns false when the record could not be written, and then neither side may accept. `isStorageReady` stops new rounds until it works.
- **Orders:** `reclaimQmJobs` and `bookQmJobs` in `qmProduction.js`. `qmJobBook` is saved by character name. A bot publishes its order as `working`.
- **Request format changed:** `order.now` is a list of [id, amount], and an answer has `lines`: [id, there, short now, short later]. All bots need the same version.
- **Leaving a fight for the QM:** `leaveFightForQm`, `walkOffForQm` and `isClearOfFight` in `qmDelivery.js`. He waits up to three minutes for a free bot on a long walk (`isPingWorthWaiting`).
- **Test benches** that replace `saveState` must call `closeAppliedLedger()`, or the bots wait for a save that never comes.
- **Build tool:** Bun 1.4.5, now named in `package.json`.
- **Untouched:** both gang quests, B4, DFR-03 and DFR-04.
- **Next:** GPT checks 10.38.9.

## 2026-12-29, 22:51 · Claude: Phase B, steps B1 to B3, 10.38.8 test build

- **Read `docs/phase-b/CLAUDE-feedback-B1-B3.md` first.** It has the owner's decisions, what is built, the results and what is not proven.
- **Rule from now on:** only the Quartermaster gets supplies. New code that buys, gathers or picks something up for a bot has to ask `mustAskQm()` first, both when planning and when acting.
- **New modules:** `supplyPolicy.js`, `qmOrders.js`, `tradeLedger.js` in `src/activities`. New settings: `supplyMode`, `fleetSize`, `fleetWaitMinutes`.
- **For the owner's runs:** set the number of bots to the real one, or he waits the whole time. Put his name into "Quartermaster character name".
- **R4, DFR-01 and DFR-02 are fixed.** DFR-03 and DFR-04 stay parked.
- **B4 is not started.** The owner wants both gang quests left alone. Any two bots are still paired for them, and a gang is permanent.
- **Next:** GPT checks B1 to B3.

## 2026-12-29, 19:30 · Claude: drops, amulets on order, boat fares, 10.38.7 test build

- **Read section 4 of `docs/plan-qm-rune-and-staves.md` first.** It has what is built, the measured times and what is left out.
- **Owner's decisions:** 17:00, go for fire giants, amulets of power and greater demons. 19:07, any crossing of White Wolf Mountain without the proper combat level goes by boat, and the bot pays the fare.
- **Combat 77 is Claude's reading of "proper".** The wolves (up to level 38) attack nobody above twice their level. Only the one Big Wolf (73) still does. `WOLF_SAFE_LEVEL` in `boatBridge.js`.
- **Code:** `dropHunt.js`, `amuletOrder.js` (new); `passMountain`, `walkOverMountain`, `canWalkOverMountain` in `boatBridge.js`; `needsMountainCrossing` in `navigation.js`. Every quest crosses through `crossMountainViaBoatBridge`, which decides between tunnel, teleport, pass and boat.
- **`allowCrossWhiteWolf`** now only says whether a bot may choose work on the other side. It stays off by default. Clue solver, Ranging Guild and dragons on the other side walk by themselves, so they need the setting and combat 77.
- **Not built:** rune kiteshield and rune axe. They come from hard clues, and the client's solver wants Lost City, a dragon weapon, super antipoison and sharks before it starts.
- **Seen, not looked into:** a level 25 bot on its way from Falador to the men in Edgeville passed (3057, 3529), just inside the Wilderness. That is the client's walker, on the way to a place that the fare code has used before.
- **Open:** R4 waits for section B. Section B is not started.
- **Unchanged warning:** any two bots are still paired for the gang quests, and a gang is permanent.
- **Tests:** node 174 of 174, seven bun suites, 64 trade cases, the 29-peer run, audit, types, quest order. Live crossing in both directions: level 51 by boat, level 95 over the pass, level 25 without a coin pickpocketed the fare first. Nobody died. The release code differs from that run only in the watchdog line of `passMountain`.

## 2026-12-29, 17:00 · Claude: rune gear and staves, 10.38.6 test build

- **Read `docs/plan-qm-rune-and-staves.md` first.** It has the owner's answers, what is built, and the plan for the drops.
- **Owner's decisions, 16:09:** no substitutions, with the rune longsword for a scimitar as the one exception. No spending limit; the Quartermaster asks the others for coins. The bots get items without a shop themselves, by fighting for drops.
- **Built:** `qmOnly` shops in `world.js`, `qmShelf`, `noteQmShelf`, `qmBuyOptions` and `climbToShop` in `meshQuartermaster.js`.
- **Tests:** node 152 of 152, seven bun suites, 64 trade cases, the 29-peer run, audit, types, quest order. Live: all four shops, in three runs; the last one, with Oziach, on the final code.
- **Not built:** orders for drops, the camp at the greater demons, amulets of power on order. Waits for the owner's go.
- **Open:** R4 waits for section B. Section B is not started.
- **Unchanged warning:** any two bots are still paired for the gang quests, and a gang is permanent.

## 2026-12-29, 16:00 · Claude: findings of the owner's fleet logs, 10.38.5 test build

- **Base:** logs and a screenshot of 15:10 from the owner's own accounts, which still ran 10.38.1.
- **Owner's decision, 15:29:** raw bear meat and raw rat meat are quest items and must never be cooked. Do not put them back on the cooking list.
- **Bear meat, two causes:** `cookRaw` did not know the meat that the plan had chosen (`RAW_FOOD`), and `evaluateQuests` reserved nothing for a started quest. New: `keepItems` on Druidic Ritual in `quests.js`, `rawKeptForQuest` in `upkeep.js`.
- **Quartermaster log:** rounds every nine seconds with nothing delivered. That was A1-R3, fixed in 10.38.3. A rest was left: a bot in its two-minute pause counted as free. Now `canServe` in `meshMaybeStartQuartermaster`.
- **Tests:** `tests/r14-fleet-logs.mjs` (six, all fail on 10.38.4). Node 144 of 144, seven bun suites, 64 trade cases, the 29-peer run, audit, types, quest order. A simulation of 28 bots: rounds in ten minutes 94, 0, 0 (bots busy all the time) and 29, 25, 3 (bots in and out of an altar) for 10.38.1, 10.38.4 and 10.38.5. Live: one QM and two bots, 60 game minutes, no error; the raw meat itself was tested offline only.
- **Plan, not started:** `docs/plan-qm-rune-and-staves.md`, rune gear and staves for the Quartermaster. It waits for the owner's answers and his go.
- **Open:** R4 waits for section B. Section B is not started.
- **Unchanged warning:** any two bots are still paired for the gang quests, and a gang is permanent.

## 2026-12-29, 15:00 · Claude: last A.1 findings fixed, 10.38.4 test build

- **Read `docs/phase-a/CLAUDE-feedback-A1-final.md` first.** It has both follow-ups of GPT's verification, the rule for an item that is a quest item and food at once, and the live run.
- **Code:** branch `phase-a` in `/home/claude/p8`. `master` is still 10.38.0. All bots must run the same version.
- **Owner's decision, 14:29:** go for both fixes.
- **Tests on the final code:** node 138 of 138, seven bun suites, 64 trade cases, the 29-peer run, audit, types, quest order. Live: 14 deliveries on the spot, all with the exact quantity.
- **Open:** R4 waits for section B. Section B is not started.
- **Next:** suggested to the owner, not decided: close A.1 and run 5 to 10 bots, kept away from Shield of Arrav.
- **Unchanged warning:** any two bots are still paired for the gang quests, and a gang is permanent.

## 2026-12-29, afternoon · Claude: recheck findings fixed, 10.38.3 test build

- **Read `docs/phase-a/CLAUDE-feedback-A1-recheck.md` first.** It has GPT's findings R1 to R5, the fixes, the changed behaviour and the live run.
- **Code:** branch `phase-a` in `/home/claude/p8`. `master` is still 10.38.0. All bots must run the same version.
- **Owner's decision, 13:37:** go for R1, R2, R3 and R5. R4 (wrong reservation after a restart between trade and bookkeeping) waits for the durable orders of section B.
- **Tests on the final code:** node 129 of 129, seven bun suites, 64 trade cases, the 29-peer run, audit, types, quest order. Live: 117 game minutes, 8 deliveries, 120 items, no failed trade.
- **Matrix:** `CONTENT_ROOT=... node scripts/phase-a-matrix.mjs` needs the `typescript` package in `node_modules`.
- **Next:** GPT checks this. Suggested to the owner: a run with 5 to 10 bots, kept away from Shield of Arrav. Section B is not started.
- **Unchanged warning:** any two bots are still paired for the gang quests, and a gang is permanent.

## 2026-12-29, 14:00 · Claude: A.1 findings fixed, 10.38.2 test build

- **Read `docs/phase-a/CLAUDE-feedback-A1.md` first.** It has the six findings, their fixes, the live runs and one more fault that the live test showed (the Quartermaster stuck between bank and dock).
- **Code:** branch `phase-a` in `/home/claude/p8`. `master` is still 10.38.0. All bots must run the same version.
- **Owner's decisions, 12:20:** go for all six fixes. Shield of Arrav and Heroes' Quest stay as they are, with no hold for now. Do not add one without asking.
- **Tests on the final code:** node 118 of 118, seven bun suites with the repaired planner suite (23 of 23), 64 trade cases, the 29-peer run, audit, types, quest order.
- **Next:** GPT checks this, then the open points of Phase A. Section B is not started.
- **Unchanged warning:** any two bots are still paired for the gang quests, and a gang is permanent.

## 2026-12-29, 02:30 · Claude: fixes after Phase A, 10.38.1 test build

- **Read `docs/phase-a/CLAUDE-feedback.md` first.** It has the causes, the fixes, the before and after numbers and the open points.
- **Code:** branch `phase-a` in `/home/claude/p8` = 10.38.0 + GPT's diagnostic patch + the fixes. `master` is still 10.38.0. All bots must run the same version.
- **Owner's decisions, 01:02:** the bots get their items before the Quartermaster. GPT does audits, difficult faults, architecture and regression checks; Claude implements. Claude asks the owner when a handoff would hurt the work.
- **Tests on the final code:** node 106 of 106, six bun suites, 64 trade cases with the gap between the windows, the 29-peer run, audit, types, quest order.
- **Next:** GPT reviews this, finishes the open checks of Phase A, then A.1. Section B is not started.
- **Unchanged warning:** any two bots are still paired for Shield of Arrav and Heroes' Quest. Keep the real accounts away from both until the Quartermaster version exists.

## 2026-12-29 · Phase A offline diagnostic checkpoint (GPT)

Read CLAUDE_PHASE_A.md before resuming. Owner approved Phase A only. The 10.38.0 source now contains bounded QM diagnostics and rebuilt bundles, with no intended change to gameplay decisions. This is a project backup. Keep release and live testing on hold. Both partner quests still risk permanent gang assignments.

Next, validate the open quest branches and recovery cases in CLAUDE_PHASE_A.md. Keep the existing live completion gate. Do not start A.1 or B, resume the retired roadmap or treat older “next” instructions as new permission. Test commands, results, limitations, source manifest and decision points are in the report. Keep one handoff.

## 2026-12-28, night · Claude: Phase 8 closed with 10.38.0 (historical baseline)

**All quests are switched on. Monkey Madness was the last: complete from the start on a fresh level 70 account, 122 game minutes, no deaths.**

- **Version 10.38.0**, from `/home/claude/p8` (`master`). The owner decides when it goes to the live accounts.
- **Switched on tonight after a full run from the start:** Regicide (92 game minutes), Legends' Quest, Haunted Mine (27 game minutes, no deaths), Monkey Madness (122, no deaths). The block below has the faults that were fixed.
- **Tests on the final code:** node 87 of 87, all bun suites, trade simulation with seed 7, audit, types, quest order (68 quests, 145 points).
- **Quartermaster baseline: played, no delivery in 117 game minutes.** He shops until his 30-minute round limit ends the round, and buys many things twice. Numbers and open points: `docs/note-to-gpt-quartermaster-testing.md`, last section. The Quartermaster code was not changed.
- **Dropped by the owner, 23:30:** more poor-account tests and tests with many bots (he does those himself).
- **Not proven:** Shield of Arrav and Heroes' Quest with the Quartermaster as one of the pair; two ordinary bots have completed both. One Black Arm fix in Heroes' Quest (Ice Queen already dead) was not replayed.
- **Gang warning:** joining a gang is permanent. 10.38.0 still pairs any two bots, so a mass test before the Quartermaster version puts up to half of the fleet in the Black Arm Gang. The owner's plan is the opposite: the Quartermaster in one gang, all others in the other.

**Next:** GPT's plan, sections A to F, then Claude checks the code and looks for gaps.

## 2026-12-28, evening · Claude: the last four quests

Base: the owner's 10.37.5 of 16:14. Own git history in `/home/claude/p8` (`master`). No release yet; 10.38.0 stays reserved for the end of Phase 8. Stocked level 70 accounts, 4x speed.

| Quest | Result on the real server | State |
| --- | --- | --- |
| Regicide | complete from the start, 92 game minutes, no deaths | on |
| Legends' Quest | complete from the start; one stall at Radimus because the test account lacked quest points (bench, not bot) | on |
| Haunted Mine | complete; a clean run from the start is under way | off until it passes |
| Monkey Madness | complete in pieces; a clean run from the start is under way | off until it passes |

**Faults in shared code, fixed (they concern every quest):**

1. `readQuestJournal` closed the journal and the next action went out in the same tick. The server closes windows at the end of its tick and drops whatever was opened or started in it: a chat, a spell, a step. New in 10.37.5, it stalled three quests. Now one tick of waiting after the close.
2. `questStoodIn` (`planner/audit.js`): a bot restarted inside a quest's closed-off area resumes that quest first, not the first started one in the catalog, and waits for the quest list to load before deciding.
3. `cleanInventory` ("banking junk", 24 or more slots used) ran before the first audit and walked a bot out of quest areas.
4. The journal may be read once under attack when the quest has not seen it yet (`nativeQuests.js`). Before, a bot resumed in a fight stood still for ever.
5. `Npc.tile()` of the client is one tile off for monsters two tiles wide. Use `cornerOf(npc)` from `safespot.js` (now exported) for collision and distance.

**Haunted Mine:** the boss (100 hitpoints, no Magic level) falls to spells. Fire Bolt, no metal armour (his damage ignores it), nearest tile with a clear shot, own path finding round the carts, following him while he is faded. Chaos runes now have shops (Aubury, Betty). The quest asks Magic 35.

**Monkey Madness:** waiting tile at the back of the cell (out of the jailer's reach); no stopping on dungeon traps; the temple's trapdoor over the upper floor from the ladder at 2794,2773 (the temple's own stairs are a dead end in 289); no spirit tree while carrying the monkey; no journal during scenes (`noJournalAt`); zones round the ravine and Kruk's hill corrected; the demon by bow from 4 tiles under Protect from Magic (no damage at all). The quest asks Prayer 43 and Ranged 50, a shortbow and 300 arrows.

**Owner's decisions, 2026-12-28:** Phase 9 is gone for good. Shield of Arrav and Heroes' Quest stay on. No stand-in Quartermaster; he is last on, last off, and 29 bots load before him. GPT's plan (sections A to F) starts after Phase 8; notes in `docs/note-to-gpt-quartermaster-testing.md`.

**Bench tools, new:** `w.sh SECONDS quest-TAG ...` waits for the next event; `srv.sh USER 'js'` runs code on the server for that player; `att.mjs PID 'js'` looks into a running client; `hm.sh` repeats only the Haunted Mine boss; `bfsat.sh` maps what the bot can reach.

**Next:** the two clean runs, then the short Quartermaster test (one plus two bots), poor accounts, changelog, 10.38.0.

## 2026-12-28, afternoon · Claude: three quests switched on

Version label 10.37.5, a test build. No release; 10.38.0 stays reserved. The owner agreed to switch each quest on after a clean full run. Stocked level 70 accounts, 3x speed.

| Quest | Result on the real server | State |
| --- | --- | --- |
| Shield of Arrav, two bots | complete for both (see the block below) | on |
| Heroes' Quest, two bots | complete for both Phoenix bots (96, 106 game minutes) and one Black Arm bot (110). The other Black Arm bot gave up because the Ice Queen was dead; fixed, not rerun | on |
| Eadgar's Ruse | complete (128), no deaths, 8 prayer potions in the bank | on |
| Haunted Mine | short cart track fixed, run in progress; boss not reached with the new fight | off |
| Regicide | complete from the start (95), no deaths; one stop at the bank for lack of food, recovered by itself. Second run in progress | off |
| Monkey Madness | run in progress | off |
| Legends' Quest | run in progress | off |

- **Eadgar:** one crossing costs about 43 prayer points. `erGuardThrowers` tops up before each, `erPack` takes up to 3 prayer potions and gives up without any below 80 Prayer. Potions are not in shops, so a bot without the 8 in the item list does not start, at any Prayer level.
- **Review fixes (10.37.4), simulated or read, not played live:** `job.data.fled` in heroquest.js and shieldofarrav.js (leave after a lost fight), eating before `erGuardThrowers`, a partner hold ends only on a fresh or running ad (20 s), the matching-ping wait lasts 5 minutes, `hasObtainableQuestNeed` for Quartermaster jobs. Tests: `tests/r9-live-fixes.mjs`.
- **Monkey Madness:** the way out of the jail leads over the tile where the guard rests, so `mkyLeaveCell` goes at the change of guard. Only the ravine archers in the west knock out; the new route goes round the east.
- **Dwarves' tunnel (owner's report):** `mountainSideOfTile` calls every tunnel tile "east", so `crossMountainViaBoatBridge("east")` returned "arrived" underground. It now goes on, and `runMainStep` calls `leaveMountainTunnel` for any bot found down there. Played live: a start inside the tunnel, and seven crossings in a row by the call the Quartermaster uses (`tun.sh` on the bench). A whole Quartermaster round was not played. Test: `tests/r9-tunnel.mjs`.
- **Haunted Mine cart** (`hmPassShortCart`): the cart at x 2739 rests four ticks at z 4531 and at z 4528 and hits the tile ahead of it. South: click as it leaves the north end. North: click as it reaches the south end. `cart.mjs USER` on the bench prints it tick by tick.
- **Regicide still:** `[if_close,regicide_still]` hands out the naphtha; the window's own "Close" button triggers it, the client's closeModal did not.
- **Bench:** as in the block below, plus `pair.sh QUEST MIN` for two-bot quests and `mp.sh` for a clean shared browser. At most three bots at once on two cores.

## 2026-12-28, morning · Claude: live tests on a rebuilt bench

Version label 10.37.2, a test build. No release, no ungating. All stocked accounts, 3x speed, level 70 unless noted.

| Quest | Result on the real server |
| --- | --- |
| Lost City | complete, twice in a row (about 16 game minutes) |
| Merlin's Crystal, swordfish as food | complete (32) |
| Dragon Slayer | complete from the start three times (41, 44 and, at level 45, 60); two more kills from the Elvarg stage |
| Shield of Arrav, two bots | complete for both (24.5) |
| Heroes' Quest, two bots | complete for the Phoenix bot (134.6, with one stall at the Lumbridge range). The Black Arm bot got the armband and the eel, then the bench stopped it after two stalls, one of them at that range. The range is fixed, not rerun |
| Eadgar's Ruse | not complete. Reached stage 80, then died with 0 prayer among the thrower trolls |

- **Elvarg.** The tiles in the next block are out of date. Facts from the server script and about 60 measured fights: her fire needs the same line of sight as our shots and reaches 8 tiles, so no tile is free of it. After 8 quiet ticks any hit sets her back to breathing (`npc_retal_ready`); she forgets it again only when she has a straight walk to us that a wall then blocks. That is the case with us on (2856,9630) and her stuck at (2856,9634): about 0.45 hitpoints a tick with the shield. Stuck at (2853,9632), as in the owner's second screenshot, she breathes about twice as often. Without the shield (a bow) a hit averages 36 and reaches 70: not used. Protect from Magic takes 3 off with the shield, and her fire drains prayer. Damage on her stays for minutes, so two trips work.
- `dsElvargPlan` picks by expected damage, `dsCanBeatElvarg` keeps a bot that cannot win from starting. Two bots cannot fight her at once: the second waits, stalls after 180 s and tries again.
- **Partner quests.** `MaxPlanner.js` left quest trades to the hub guard, which declined them. A running ad is now renewed with every heartbeat (`questPartnerAdsForPresence`), and a partner hold ends when the partner shows up.
- **Eadgar, next:** one crossing takes about 40 prayer points, so 43 Prayer never covers the way back. It needs prayer potions (or 60+ Prayer) in `erPack`. Keep it gated.
- **Known limit:** a bot that finds no partner in the first seconds takes another quest, and may end up west of the mountain while its partner waits in the east.
- **Bench here:** `/home/claude/questaudit` (Engine-TS is `/home/claude/v34/eng`, port 8890, this machine only). `live.sh QUEST TAG [k=v]`, `look.sh`, `ds.sh TAG` (starts before Elvarg), `spot.mjs` (measures tiles; never run it while a bot fights her, it moves and heals her), `trace.mjs`.
- **Next:** Eadgar with potions, then Haunted Mine, Regicide, Monkey Madness, Legends' Quest. The owner decides about switching on Shield of Arrav and Heroes' Quest.

## 2026-12-28, later · Claude: swordfish, strict safe spots, Quartermaster tests

Base: the block below. Nothing here was played live. No release, no ungating. Labelled 10.37.1 only so logs can be told apart; 10.38.0 stays reserved for the release after the live tests.

- **Merlin's Crystal stall** (failure reports, Falador West Bank, stage `pack_ritual_items`): `QUEST_FORBIDDEN_GEAR_RE` in `src/quests/helpers.js` matched "sword" in "Swordfish", so `questStripGearAtBank` never got to "ready". Now `sword(?!fish)`, also in `tbHoldBow` (`src/quests/tbwt.js`). The strip helper returns `missing_items` after 5 fruitless rounds and logs the item. The reports do not name the food: the cause is inferred, but it reproduces the stall exactly.
- **Strict safe spots** (`src/quests/safespot.js`): a target that is after us gets 15 ticks to come into sight (was 5, too short for the Tree spirit); one that is not yet after us is woken with Fire Strike, at most three times; a cast must fail three times running before a tile is dropped; a target that reaches us is led round again when the tile has a `via`. Still Fire Strike only, never melee.
- **Elvarg's tiles changed.** The old ones, (2860,9632), (2859,9632) and (2858,9631), have no line of sight to her from any place she can stand, by the 289 collision map and the client's own check. New: (2847,9637) and (2847,9638) just inside the gate, then (2861,9634) behind the broken wall in the east. In the chase simulation she never gets next to these. **Compare with the owner's screenshot in the live test.** Her fire still reaches these tiles.
- **Quartermaster:** "P6 Boss doesn't buy what a bot is fetching" and "P7 a bot keeps what it needs itself" were outdated tests, not bugs. He now picks planks up from the ground himself, which the tests did not expect. They use rope now. No Quartermaster code changed.
- **Tests:** three new ones in `tests/r8-quest-safety.mjs`. `tests/regress/run.sh PROJ OUT 373` runs every quest simulation with swordfish as food. The simulated accounts now own the runes Lost City and Dragon Slayer ask for, the Dragon Slayer model checks casts for runes and line of sight, and Imp Catcher's hunt is covered again. Dragon Slayer: 0 of 46 runs finished with the old tiles, 46 of 46 now.
- **Next:** the five live runs below, in that order. In step 4 use the new Elvarg tiles.

## 2026-12-28 · Five quest changes ready for live verification

Base is the supplied MaxPlanner 10.37.0 project with the 01:40 LA checkpoint below. This update supersedes that block for these five quests only. No release, deployment, live test or ungating was performed. Keep the original archive for rollback. Compare changes before merging with any newer work.

**Next action** — Use the existing local Engine-TS quest bench. This archive includes the runner scripts and both rebuilt bundles, but the engine, running test world and Chrome session were not supplied. Copy dist/maxplanner.js into the bench's Engine-TS/public/bot/ directory. Copy tests/bench/{q8.mjs,q-multi.mjs,verify-five.sh} to the bench root and both updated kits-p8e.mjs and kits-p8f2.mjs to its k/ directory. Set MAXPLANNER_ROOT to the absolute path of this extracted project. Use the existing bench startup procedure. The runner expects its original Playwright installation, CDP on 9333 and a local server on 8890. Run from the bench root in order, checking logs after each.

1. `bash verify-five.sh eadgar` — Run a focused live test of the crossing fixes with Prayer 43. Stop on completion or a reproducible failure. The normal runner timeout is a safety limit, not a test duration. Check both pass and cave exits, active protection before exposure, stage 60 and beyond, zero deaths and final server completion. The 24-point outward and 10-point return budgets are initial estimates. Confirm against logs and adjust if necessary. With inadequate prayer and no potion or teleport in the cave the bot holds rather than crossing unprotected. The altar used by tsPray is in Taverley.
2. `bash verify-five.sh shieldofarrav` — two fresh same-world accounts. Check both start timestamps, opposite roles, key 759, half 765, certificate 769 and both King hand-ins.
3. `bash verify-five.sh heroquest` — two accounts with opposite completed Shield fixtures. Verify the gang from the journal, key 1586, equipped Phoenix at the slit, Grip, candlestick 1577 and both completions. Also verify real Shield gang persistence separately. The 6-second release lead targets near-simultaneous starts. The actual server ticks may differ.
4. `bash verify-five.sh dragonslayer` — verify the player's wall position against the supplied screenshot. (Tiles replaced, see the current block above: (2847,9637,0), (2847,9638,0), (2861,9634,0).) These tiles are unverified live. Ensure line of sight, no melee contact, shield 1540 worn and a stationary kill. Track dragonfire separately. The wall may only block melee. This implementation uses Magic 13+, 250 Fire Strikes including a 50-cast maze allowance, at least eight food for departure and Protect from Magic when available. Measure actual spell accuracy, damage and food before relying on these budgets.
5. `bash verify-five.sh lostcity` — verify Fire Strike is the only combat spell used against both Entrana zombies and the Tree spirit, even at high Magic. Check that only mind, air and fire runes are packed for combat, plus any runes required for the chosen exit teleport. Reserve 60 casts for the spirit. Verify Magic 12 is blocked, Magic 13 can start with supplies, and the bot reaches Zanaris.

Each runner checks its target's result log. Inspect both peer logs and server quest states before accepting completion. No automatic ungate. Keep eadgar, shieldofarrav and heroquest gated until clean full runs. Dragon Slayer and Lost City retain their existing availability. Review trial logs before deploying either change.

### Scope and local evidence

- src/data/quests.js and src/activities/nativeQuests.js handle eligibility, prayer cleanup and paired starts. src/activities/questPartner.js, src/quests/shieldofarrav.js and heroquest.js handle reciprocal pings, role checks, peer locks, pending trades and independent turn-ins.
- src/quests/eadgar.js covers both exit directions. src/quests/dragonslayer.js, lostcity.js and safespot.js add strict magic combat with no chase into melee. The existing generic combat path remains available to other encounters.
- Updated bench kit paths, Fishing Contest prerequisites, target-specific completion checks and paired runner selection. Added verify-five.sh, extended tests/r7-partner.mjs and added tests/r8-quest-safety.mjs.
- Local checks passed — node --test tests/r[4-8]*.mjs (69/69), node scripts/build-bundle.mjs, Bun minified build, node --check on both bundles, tsc --noEmit, audit-2004 and check-quest-order (68 quests, 145 QP). Offline suites passed during development — phase01 (52), phase2-plan (12 scenarios), phase2-shop, phase2-supply (38), phase3 (44), phase7 (8).
- Seed 7 phase5-trade simulation — 56 passed, two existing Quartermaster failures. “P6 Boss doesn't buy what a bot is fetching” and “P7 a bot keeps what it needs itself” failed identically on the pristine and edited projects with MP_TRADE_FIXTURE=1. The edited project also had these two failures using the supplied full Content 289 object data. No Quartermaster policy changes made. These are separate from live quest verification.
- Roll back by restoring the supplied project and matching original bundles. Do not mix source and dist from different snapshots.

## Earlier checkpoint

**2026-12-28, 01:40 LA · Claude, Phase 8 live testing, stopped on purpose near the weekly limit. This block is current; it replaces older text below where they disagree.**
- Working copy: `/home/claude/p7` (own git history, `master` clean). `/home/claude/work` is an old copy, do not use it. Bench: `/home/claude/questaudit`; start the server with `bash start.sh`, copy `dist/maxplanner.js` to `Engine-TS/public/bot/`, then `node q8.mjs <aioId> kit=<kit> tag=-X minutes=150 speed=4` or `queue.sh TAG quest:kit ...` (three at a time), `stat.sh <aioId>-TAG`, `ungate.sh <aioId>` after a full completion. `dbg='<js>'` prints an expression from the client every 5 seconds. Copies in `tests/bench/`; kits in `k/` point at `/home/claude/p7`.
- **18 of the 25 completed live from start to finish and switched on:** Nature Spirit, The Digsite, Big Chompy, Tai Bwo Wannai Trio, The Tourist Trap, The Holy Grail, In Search of the Myreque, Scorpion Catcher, Temple of Ikov, The Grand Tree, Shades of Mort'ton, The Fremennik Trials, Shilo Village, Underground Pass, Horror from the Deep, Troll Romance, Throne of Miscellania, Watch Tower.
- **7 still `untested: true`:**
  1. **Haunted Mine** (`p8c3`): everything up to the boss played (carts, points puzzle, lift with a rest before the run). The boss Treus Dayth beat the level 70 bot after 20 game minutes: it ran out of food, then died on the way out (log `hauntedmine-Lr`). Work on that fight first.
  2. **Regicide** (`p8g`): forest, scouts, camp, tar and sulphur played. Stopped on the way to the Rimmington still; now goes by ship (`questTravel`), not rerun.
  3. **Monkey Madness** (`p8n`): sliding puzzle, Lumdo and the landing on Ape Atoll played. Died in the jail after many failed escapes, then lacked an item for the second trip (see `pack_atoll`; add a log of what is missing).
  4. **Eadgar's Ruse** (`p8e`): reaches stage 60; still dies about once an hour on the path between Eadgar's cave and the pass (thrower trolls). Retest the crossing with the updated protection logic.
  5. **Legends' Quest** (`p8g3`): map, forester, Gujuo played. Looped on repacking (300 coins wanted, fares had taken a few); fixed, not rerun.
  6. **Shield of Arrav** and 7. **Heroes' Quest** (`p8f2`): not started, need two bots (`q-multi.mjs`).
- **Lessons from the server that hold for every quest:** (a) every hit taken closes the open window or menu, so attackers go first; (b) the quest journal shows only its first 49 lines, later facts are invisible: remember what NPCs say; (c) the journal of a worn or banked item may read like an earlier stage; (d) Miscellania and Etceteria are missing from the walker's map: `throne.js` walks by stepping stones and opens doors in order.
- Tested with stocked accounts at level 70. Poor accounts are still to be tried.
- Supply gaps: gold ring, bronze wire, unpowered orb, glassblowing pipe, law and soul runes done (Legends asks Magic 66). Open for Legends: cosmic runes, rune axe, prayer potions, lockpick (catalogued below).
- Shared code list in D: closed. 3 and 11 done now; 1, 4, 6, 7, 10, 12, 13 done earlier; 2, 5, 8, 9 need no change (the quests handle them).
- ChatGPT's point: site claims include the plane (`sharedSites.js`, `pickupSpotKey`), with a test.
- **Checks at 01:35, all pass:** build, audit, types, quest order (68 quests, 145 points), node tests 62/62, bun suites, trade seed 7, both bundles. `tests/phase7.mjs`: the plank test now compares with the quests the bot is considering, not the whole catalog.
- **Next:** the seven above, then the Quartermaster live test (one plus two bots), poor accounts, changelog, version 10.38.0, one release. Owner, 20:57: skip separate tests of Waterfall and Imp Catcher.
- **For ChatGPT's review:** `hmSendCart` counts a silent run as success when the panel closed twice (server script `hauntedmine_points.rs2`); `noJournalAt` and `leaveAfterwards` in quest modules; `tomWalkInView` and its fixed routes; `questPrepCombatAtBank` keeps two slots free when a two-handed weapon is put on.

**2026-12-27, 20:10 LA · Claude · ALL 34 PHASE 8 QUESTS WRITTEN; paused at 91% usage. **
- **Legends Quest merged** (`legends.js`, `legendsCommon.js`, `legendsCaves.js`, `legendsJungle.js`; aioId `legends`; catalog name "Legends Quest" as in the quest tab; untested; kit `kits-p8g3.mjs`, `tag=-g` leaves gems out of the bank). Server requirements: Heroes' Quest, Family Crest, Shilo Village, Underground Pass, Waterfall, 107 QP, ten skills (Prayer 42 to Magic 56); combat 85 is our choice. New setting `legendsReward` (Prayer by default). Packs at the Shilo bank and Obli's shop; never aborts inside the jungle or caves.
- **Legends supply gaps:** no shop or supply source for soul, law and cosmic runes, unpowered orbs, the lockpick, the rune axe or prayer potions (soul runes only in the Magic Guild, Magic 66; lockpick only from Wilderness rogues); no altar on Karamja, so Gujuo's blessing needs prayer potions or the East Ardougne altar. The quest waits for stock until these are solved.
- **Checks on `master` at 19:20, all pass:** build 103 modules, audit, quest order 68 quests 145 points, no duplicate names, `tsc --noEmit`, min build, `node --check` both bundles, node --test r4-r7 61/61, bun phase01 52/52, phase2-plan, phase2-shop, phase2-supply 38/38, phase3 44/44, phase7 8/8, trade seed 7 PASS. **25 quests `untested: true`** (all of Phase 8 except batch A).
- **Owner's answers, 19:35:** (1) Fishing Contest is a priority early on, for the tunnel. **Done 19:45:** it is now the first members quest in `questOrder.js` (rank 6, before Monk's Friend); Eadgar's Ruse and Heroes' Quest list Fishing Contest as a prerequisite; Eadgar's Ruse no longer sets `allowCrossWwm` (navigation already prefers the tunnel once it is open). Heroes' Quest keeps `allowCrossWwm` only because the Ice Queen's lair is on the mountain itself. (2) The Quartermaster should make planks for quests (instead of Wilderness or crossing). (3) Fix the supply gaps and the shared code. Owner asked to complete these with the usage left; work goes without agents, smallest first, checkpoint after each.
- **Found at 19:55 for (2):** revision 289 has **no sawmill** (planks are only made from Construction, 2006); planks come only from ground spawns (Barbarian Outpost, `world.js` item 960). The Quartermaster today stocks only shop items (`resolveQmShopSource`) and recipes with inputs (`qmCraftable`), not spawns, so he cannot supply planks yet. The Legends **lockpick** only drops from pickpocketing rogues (`pickpocket.dbrow`, Thieving 32, 5/256 per try) and rogues live in the Wilderness. Owner, 19:42: the Quartermaster picks up planks; allow one short Wilderness trip at the edge where the rogues are.
- **Done 20:05 (planks):** `qmProduction.js` `refreshQmJobs` now also lists items that only lie on the ground (`FREE_GROUND_SPAWNS`, no shop) and gives them to the Quartermaster himself as a `pickup` job when he is free; `tryStartQmJob` starts the existing `runPickupJob` for it (up to 20 at a time). Free bots never get these jobs. Tests: tsc, r4-r7 61/61, phase7 8/8, phase01 52/52, trade seed 7 PASS. Not live-tested.
- **20:10, stopped on purpose: owner at 91% usage.** Item 3 (gaps and shared code) **not started**. Exact plan for the next session, in this order, one commit and the CLAUDE_R5.md test list after each:
  1. **Gold ring (Throne):** `supplies.js` has no furnace-jewellery kind; the crafting activity already makes gold rings (`recipes.js` key `gold_ring`, `panelMatch`, mould 1592, Crafting 5) through the jewellery interface in `src/activities/jewelryMagic.js`. Add a supply recipe kind that calls that code (gold bar 2357 + ring mould tool 1592 at a furnace), or let `pickSupplyJob` start the crafting job for 1635. Ring mould: check a 289 shop (Al Kharid crafting shop) in `SHOP_OPTIONS`.
  2. **Legends items:** soul, law and cosmic runes, unpowered orbs (567), rune axe (1359), prayer potions; find 289 shops in `Content/scripts` (`*.inv`) and add them to `SHOP_OPTIONS` with `reqQuest`/level gates (soul runes: Magic Guild, Magic 66); unpowered orbs are made from molten glass with a glassblowing pipe (Crafting 46): add a recipe. No altar on Karamja: let Legends top up prayer at East Ardougne before the trip or carry prayer potions.
  3. **Lockpick (Legends): waiting for the owner** (trade one to the Quartermaster, a level 50 trip, or hold Legends). No rogue near the Wilderness edge.
  4. **Shared-code list in section D** (13 items; items 1, 4, 6, 7, 12, 13 already handled or partly handled by R2/R5 or Phase 8 work: verify, then close): fix 2 (dialog reopen wait 6 s: raise to cover 10-tick pauses), 3 (`talkThrough` accept "Talk" as well as "Talk-to"), 5 (`questPrepCombatAtBank`: keep quest weapons and the amulet slot when the quest lists them; keep coins the quest needs), 8 (`questHasAnyGearOrWeapon`: count only weapon and armour slots), 9 (`trollstronghold.js`: free Eadgar too; export its route helpers and drop the copy in `eadgar.js`), 10 (safe spot for the Grand Tree black demon from 2472,9865 in `safespot.js`, check line of sight in the map), 11 (bronze wire recipe: bronze bar on an anvil, hammer). After each shared fix remove the matching local workaround in the quest files (listed in D).
  5. Then live tests (section E).
- **Lockpick: the owner's choice cannot be done as asked.** All 22 rogue spawns in 289 are deep: 2 at about 3076,3913 (Wilderness level 49-50, north of Edgeville) and 20 at Rogues' Castle about 3276-3296,3924 (level 51-52), from `maps/m48_61.jm2` and `m51_61.jm2` (npc 187). No rogue stands near the edge. Asked the owner again (options: the owner hands one lockpick to the Quartermaster by trade; or allow one trip to level 50; or leave Legends Quest on hold).
- **Owner, 20:35 (usage: session 97%, week 87%; resets 20:40 and Monday 23:00). Wait for his signal before any script work.**
  - Finish Phase 8: supply gaps, shared code, live tests, Quartermaster live test, release.
  - Always use the owner's newest files. He approved replacing the old working copy `/home/claude/work` (last commit 93e588b) with this project (`/home/claude/p7`); not done yet, first step after the signal.
  - **Catalogued for later, lockpick (replaces the three options above):** the Quartermaster asks the mesh, picks the bot with the best stats (Thieving 32 needed) and sends it to the rogues at Wilderness level 50; it fetches several, as spares in case a bot dies during Legends' Quest. To settle then: take only food and cheap gear, bank before the trip, how many spares, limit on tries after a death.
- **Next steps (section E, steps 5 to 10):** (1) supply gaps: gold ring (Throne), Legends items above, bench kits for batch D; (2) the shared-code pass in D; (3) live tests with the bench in the other chat (not in this environment) or a rebuilt one: easiest first, poor accounts, remove `untested: true` after a full run; Shield of Arrav and Heroes' Quest need two bots (`q-multi.mjs`); (4) Quartermaster live test; (5) changelog, version 10.38.0, one release.

**2026-12-27, 18:45 LA · batch F merged into `master`: Shield of Arrav and Heroes' Quest.** `shieldofarrav.js` (new catalog entry, free, untested) and `heroquest.js` (untested), both for two of our own bots in opposite gangs. New `src/activities/questPartner.js`: pairing over mesh heartbeats (field `partner`), one-way quest trades checked with `meshAgreement`/`meshSettlementState`, a 20-minute wait, then the outcome `abort_partner` (hold 10 min, an hour from the third). Shared changes: `mesh.js` presence field `partner`; `meshTransfer.js` exports `filterRealTradeItems`, `inspectBundlePanel`; `nativeQuests.js` outcome `abort_partner`; `snapshot.js` skips a partner quest without a partner (`questWaitsForPartner`); `MaxPlanner.js` mixin and two maps. Kit `kits-p8f2.mjs`, notes in `docs/phase8-tests.md` (Batch F), test `tests/r7-partner.mjs` (12). Heroes' Quest sets `allowCrossWwm` (the Ice Queen's rockslide is on White Wolf Mountain).

**2026-12-27, 18:05 LA · Claude, new chat environment, unreleased. This block was current before f-1.**
- Base: owner's `maxplanner-project_1_1.zip` (17:28, the 16:40 checkpoint), now git repo `/home/claude/work`, branch `master`, commit e64fedf. The other chat's workspace and bench (`/home/claude/questaudit`, `/home/claude/client-upload`) do **not** exist here. References here: server scripts `/home/claude/ref/content/C/scripts` (Content 289 a922d42), client `/home/claude/ref/rs2b0t/rs2b0t-main` (owner's 12:25 zip, not the 16:26 one).
- Owner, 17:30: continue without waiting for the session reset.
- **Regicide merged** (`regicide.js`, aioId `regicide`, untested; kit `kits-p8g.mjs`; server asks Agility 56, Crafting 10, Mining 10 for the limestone; combat 75 is our choice). Shared changes with it: `hmListen` moved to `helpers.js`; `ardInWest` exported and new `ardCrossWall` wall-gate helper in `p2pArdougne.js`; `upZone` and `upGo` exported from `undergroundpass.js` (export keyword only; accepted instead of copying 400 lines). Risky: forest-zone probing, the still (tar lost if the window closes early), the ambush timer, Arandar to the West Ardougne gate; the messenger only comes after a login (stage 0 waits up to 14 minutes, then holds).
- **Throne of Miscellania merged** (`throne.js`, aioId `throne`, untested; kit `kits-p8g2.mjs`; reads varps 359/361/363 for approval and courting, journal as fallback). Gap: no quest supply source for a gold ring (catalog needs one; the crafting activity can make gold rings, recipe `gold_ring` in `recipes.js`, but `supplies.js` has no entry, so a bot without one stalls on "needs items"); no cake source either (the module steals one in Ardougne). Islands are not in the client's map data: test whether the walker moves there first.
- **Checks at 18:05** (all pass): build 96 modules, audit, quest order 66 quests 140 points, no duplicate names, `tsc --noEmit`, `bun run build:min`, `node --check` both bundles, node tests r4 14/14, r5 24/24, r6 11/11, bun suites phase01 52/52, phase2-plan, phase2-shop, phase2-supply 38/38, phase3 44/44, phase7 8/8, trade at seed 7 PASS. (Link `packages/rs2b0t-api` to `node_modules/@rs2b0t/api` for the tests, remove it afterwards.) 22 quests `untested: true`.
- Batch F merged at 18:45 (see block above). Checks on `master` after the merge: build 99 modules, audit, quest order 67 quests 141 points, no duplicate names, tsc, min build, node --test r4-r7 61/61, bun suites all pass, trade seed 7 PASS. 24 quests `untested: true`. Legends merged at 19:20 (block above). Then Legends' Quest last; bench kits for batch D; the gold ring supply.

**2026-12-27, 16:40 LA · Claude, unreleased (previous checkpoint).**

- **Integration done:** R5 (applied on ZIP 6) merged with Claude's newer work into one `master`. R1-R5 are all present. Client zip `rs2b0t-main` (owner, 16:26) compared: core and public API identical to the tested client 8210032; only bundled scripts, quest definitions and their tests are newer.
- **Fixed, firemaking and banking stall** (own commit): the bank tile 2657,3284 lies behind the counter of Ardougne South and can never be reached; 9 entries used it. All use 2655,3283 now. A bank is held for 30 minutes after three walks without progress (`noteBankRoute`), firemaking remembers bad lanes and restocks at the nearest bank. Two unreachable bear spots replaced. Played live.
- **Fixed, crowding** (own commit): `src/activities/sharedSites.js`. A bot claims a place through its heartbeat (`spotKey`), only latecomers leave a full place, an empty place is held 5 minutes, all places full puts the task off for 2 minutes (`abort_crowded`, no failure counted). Used by monster hunts for quest items, Imp Catcher (7 imp places) and item spawns. Played live with 4 bots: three shared the 3-imp place, the fourth went to Varrock.
- **From the owner's newer client:** Tai Bwo Wannai Trio needs no Agility (Fishing 65 kept). Barcrawl steps up to a bartender who does not answer. Our quests already handled the other fixes (full packs, Lady Keli away, lava bridge weight).
- **Workspace and bench exist** in Claude's chat: `/home/claude/work` (this repo), `/home/claude/questaudit` (server and bench), client reference `/home/claude/client-upload/rs2b0t-main`. The rebuild steps in B are only for a lost workspace. A test with several bots: `tests/bench/q-multi.mjs` (one Chrome with `--remote-debugging-port=9333`, the same start clock for all).
- **Checks:** 49/49 node tests (R4, R5, new `tests/r6-sites.mjs`), all bun suites, trade suite at seed 7, audit, types, quest order; both bundles rebuilt. All 46 supply tiles reachable.
- **Batch D: written and merged, never played live.** Fremennik Trials (`viking`, `fremennik.js`), Horror from the Deep (`horror.js`), Troll Romance (`trollromance.js`), Monkey Madness (`monkeymadness.js`). Risky steps in `docs/phase8-tests.md`; bench kits for these four still to write. Own requirements, not the server's: Horror asks Magic 59 and Prayer 40; Fremennik asks Priest in Peril (raw shark is sold in Canifis).
- **Batch E, half:** Underground Pass (`undergroundpass.js`) written and merged, never played live. Agility 30 and combat 70 are our choices, the server asks only Ranged 25. It crosses traps with the quest journal open, because the server's trap timers pause then; test this first. Wanted for Regicide: export `ardInWest` and a wall-gate helper; move `hmListen` to `helpers.js`.
- **Shared fixes:** gold bar recipe; `questFightAndLoot` takes `protect` (D item 6 done); shops respect `reqQuest`; a quest with `leaveAfterwards` leads a restarted bot out (Horror). Wanted later: move the troll-country route helpers out of `eadgar.js`.
- **Next:** Regicide, then F, G as listed in section E. Version 10.37.0 and the live gates unchanged (20 with batch D and Underground Pass).

**For ChatGPT's independent review:**
1. `noteBankRoute`: 3 tries and 30 minutes are chosen values; the hold is unit-tested, not seen live.
2. `sharedSites.js`: capacities (3 per hunt, 1 to 3 per imp place) are estimates from the spawn list. Bots of other owners are not counted, only skipped as targets when already fighting.
3. `abort_crowded` puts a task off for 2 minutes without a failure count. Check that nothing can repeat it forever while other work exists.
4. Item spawns: a bot gives way only when another free spawn exists. Tested in simulation only.
5. Claims rely on roughly equal clocks between a user's bots. A clock more than 45 seconds off makes peers look stale; the bots then just work on their own.

## Earlier checkpoints

**2026-12-27 · R5 checkpoint, unreleased.** Read CLAUDE_R5.md first. This snapshot includes R1–R5 on ZIP 6. Reconcile later Claude work separately. Version 10.37.0 and all 15 live gates remain unchanged.

- MP-06 and MP-07 implemented locally. Window checks, quest progress evidence, combat observations, Grand Tree travel and Watch Tower recovery need live confirmation.
- Passed 24 R5 tests, 14 R4 tests and 218 offline scenarios across seven Bun suites, including 58 fixture trades at seed 7. Both bundles, syntax, configured TypeScript, 2004 audit and quest order passed. Same 33 lint warnings as R4.
- R6 requires the matching live client and server. Follow CLAUDE_R5.md and retain R4 settlement checks. No release, deployment or external branch merge performed.

**2026-12-27 · R4 checkpoint, unreleased.** Read CLAUDE_R4.md first. Built on R1–R3 and project ZIP 6. Reconcile newer branches before integration. No deployment, version change or quest gate changes.

- MP-05 now checks every agreed line before crediting a Quartermaster transfer. Unknown outcomes require re-audit. Twelve ticks is a simulation-based observation window, pending live verification.
- Build, syntax, configured TypeScript, content and quest order checks passed. Focused settlement tests 14/14. Phase 0–1 and Phase 7 passed 52/52 and 8/8. Offline Phase 5 trade simulations passed 58/58 at each seed 7, 19 and 41. No live server tests.
- Next work for Claude is the live verification checklist in CLAUDE_R4.md once the bench is ready. Continue native authoring in the agreed order. R5 remains open for client dependencies and Grand Tree navigation.

## Previous checkpoint

**2026-12-27 · Independent R1–R3 checkpoint on ZIP 6, unreleased.** Read CLAUDE_R1-R3.md first. This copy does not include later Claude work. Compare branches before applying anything. The original 14:05 notes below describe Claude's previous environment.

- Removed quest delegation, protected known food reserves, stopped implicit dialogue guessing and added bounded quest holds. Both bundles rebuilt at 10.37.0. No deployment or live gate changes.
- Six local suites passed 160 cases. Rebuild and targeted tests are documented in CLAUDE_R1-R3.md. No live client, server or multi-bot verification.
- Next step is to reconcile this patch with Claude's current work. Continue the approved quest order. MP-05 through MP-07 remain open. The owner's White Wolf Mountain decision is still pending.

---

## A. Project overview

### What
MaxPlanner is one bot script (`dist/maxplanner.js`) for **rs2b2t**, a private server based on LostCity 2004scape (revision 289) that allows botting. It runs inside the **rs2b0t** client.
- Botting guidelines: https://2004bot.com/docs/
- Quest reference: https://hq.rs2b2t.com/wiki/Quest_guides

### Goal
Each account becomes self-sufficient: it trains, earns money, collects items and completes **every quest in the game**, easiest first. Several bots of the same owner work together through the "mesh". One bot can be the **Quartermaster**, who buys, stocks and delivers items to the others.

### Why the work is phased
The owner approved a plan from easiest to hardest on 2026-12-26. Critical bugs came first (Phases 0 and 1), then supplies, money, quest order, the Quartermaster (Phases 5 to 7) and then the missing quests (Phase 8). Phase 9 was removed for good on 2026-12-28 (docs/archive/phase9.md); do not plan it again.

### Hard limits
- 2004 content only: no Farming, no later items. `scripts/audit-2004.mjs` enforces this.
- Every quest must resume after a restart or a death, and must never strand a bot (no bank, no way out, no fare home).
- The game has **68 quests** (owner's in-game list, 2026-12-27): 18 free, 50 members. Phase 8 covers the **34** that MaxPlanner did not yet have.

---

## B. Setup and configuration

### Source and build
- ES modules in `src/`. `scripts/build-bundle.mjs` joins them into `dist/maxplanner.js` in a **fixed module list `ORDER`**. Every new file must be added there (quest files go before `quests/registry.js`).
- All modules share **one scope** in the bundle, so every top-level name must be unique across `src/`. Quest files prefix their helpers (`gt*`, `chompy*`, `tt*`, `eadgar*`, `wt*`, `shilo*`, `myq*`, `hm*`).
- Minified build: `bun run build:min` (`src/index.ts`).
- Version number stands in three places: `package.json`, `src/MaxPlanner.js` (`MAXPLANNER_VERSION`), `src/index.ts`. Last delivered: **10.37.0**. Next release: **10.38.0** (end of Phase 8).

### Checks (run after every change, from the repo root)
```
node scripts/build-bundle.mjs      # "88 modules, 41 API symbols" at 14:05
node scripts/audit-2004.mjs        # must say PASSED
node scripts/check-quest-order.mjs # "quest order ok: 59 quests, 121 points" at 14:05; checks prerequisites come first
```
- Duplicate top-level names in the bundle (must print nothing):
  `grep -oE "^(var|let|const|function|async function|class) [A-Za-z_$][A-Za-z0-9_$]*" dist/maxplanner.js | awk '{print $NF}' | sort | uniq -d`
- TypeScript `--noEmit` on the whole project fails offline (3 errors: `@rs2b0t/api` types not found, same before any Phase 8 change). Instead, check new files for undefined names: `node tests/bench/lint.cjs` (ESLint; worked for the agents) or a per-file `tsc --noEmit --allowJs --checkJs` with `@rs2b0t/api` mapped to the reference `index.d.ts` in the client. **An undefined name in `src` is an error, even when the bundle builds.**
- Five "'job' is defined but never used" warnings are normal.
- The bundle lint once reported `WATER` declared twice: false alarm (only `src/data/supplies.js` declares it).
- `tests/bench/check.sh` runs everything, but its paths are for the old, lost workspace.

### Workspace in this chat (lost if the chat's machine is reset)
| Path | What |
|---|---|
| `/home/claude/work` | Main copy, git repo, branch `master`. Made from project zip 5, then every merge of this chat. |
| `/home/claude/<branch>` | Git worktrees for agents (all removed now; none open). |
| `/home/claude/ref/content/C` | LostCity **Content**, branch 289, commit **a922d42**, sparse clone with all of `scripts/`. Its git history holds packs and maps (`git log`, `git show`) for ids, spawns and tiles. |
| `/home/claude/ref/full/C` | Link to the above; the old `tests/` expect this path. |
| `/home/claude/ref/rs2b0t/rs2b0t-main` | The owner's client zip (`rs2b0t-main (2).zip`, 2026-12-27). No git history, so its version is unknown; the old bench used commit 8210032. |
| `/home/claude/maxplanner-project_6.zip` | Latest backup sent to the owner (`git archive` of `master`). |
| `/home/claude/handoff.backup*.md` | Earlier versions of this file. |

**To rebuild the references in a new chat** (GitHub is reachable):
```
mkdir -p /home/claude/ref/content && cd /home/claude/ref/content
git clone --depth 1 --filter=blob:none --no-checkout -b 289 https://github.com/LostCityRS/Content.git C
cd C && git sparse-checkout set --no-cone 'scripts/*' && git checkout
mkdir -p /home/claude/ref/full && ln -sfn /home/claude/ref/content/C /home/claude/ref/full/C
# client: ask the owner for the rs2b0t zip again, unzip into /home/claude/ref/rs2b0t
```
Then make the main copy from the newest project zip: unzip into `/home/claude/work`, `git init -b master`, commit.

### Authority for facts
1. **Server scripts** (`Content/scripts`) always win.
2. The client's quest definitions (AIOQuester): `rs2b0t-main/src/bot/api/ai/quests/defs/<id>/`, requirements in `.../quests/data/quests.ts`, lessons from its live runs in `rs2b0t-main/docs/decisions/quest-pitfalls-*.md` (index in `docs/QUESTS.md`). `docs/decisions/quest-state-not-varps.md` explains what the client can and cannot see.
3. The wiki, last; names differ from the server (check NPC names and shop types in the server files).

AIOQuester has been wrong more than once (for example, it lists tools in Jiminua's shop that the 289 shop does not sell). We copy its **logic and facts after checking them**, never its code, and never call it. Native quests replace it (owner's decision).

### Server folder names that differ from the quest name
Digsite `quest_itexam`, Watchtower `quest_itwatchtower`, Tourist Trap `quest_desertrescue`, In Search of the Myreque `quest_routequest`, Fremennik Trials `quest_viking`, Throne of Miscellania `quest_misc`, Troll Romance `quest_troll_love`, Monkey Madness `quest_mm`, Haunted Mine `quest_hauntedmine`, Heroes' Quest `quest_hero`, Shield of Arrav `quest_blackarmgang` (and the Phoenix side; check), Holy Grail `quest_grail`, Nature Spirit `quest_druidspirit`, Family Crest `quest_crest`.

### Key files
- `src/data/quests.js`: the catalog (one entry per quest: `aioId`, `skills`, `combat`, `food`, `coins`, `items` with real 289 ids, `prereqQuests`, `fights`, `gear`, `unlocks`, `untested`) and `QUEST_START` (who starts each quest and where).
- `src/data/questOrder.js`: one line per quest, `[id, quest points, why here]`; the position is the rank.
- `src/quests/<id>.js`: one file per native quest, exporting `<NAME>_QUEST`. `src/quests/registry.js` lists them.
- `src/quests/helpers.js` (shared quest helpers: `questTravel`, `questPressButton`, `questCloseWindow`, `advanceQuestDialog`, `talkThrough` …), `src/quests/safespot.js` (`QUEST_SAFESPOTS`).
- `src/activities/nativeQuests.js` (runs native quests), `src/activities/questSupplies.js`, `src/activities/questTraining.js`.
- `src/data/supplies.js` (recipes), `src/data/world.js` (shops, spawns), `src/planner/snapshot.js` (activities), `src/core/mesh.js`, `src/core/mountainTunnel.js`.
- `docs/phase8-tests.md`: what to test first, per untested quest, with `vars=` stage jumps.
- `tests/bench/`: the live-test scripts and kits. Kits per group: `kits-p8d.mjs` (Group D: Scorpion Catcher, Holy Grail, Digsite, Mort'ton), `kits-p8f.mjs` (Nature Spirit, Ikov, Tai Bwo Wannai Trio), `kits-p8e.mjs` (B2: Grand Tree, Big Chompy, Tourist Trap, Eadgar's Ruse), `kits-p8c2.mjs` (Watchtower, Shilo), `kits-p8c3.mjs` (Myreque, Haunted Mine). The runners `q-p8X.mjs` each import one kit file; for C2 and C3 point the import of `q-p8c.mjs` at the right kit. Kits read the catalog from `/home/claude/work/src/data/quests.js`.

### Test bench (to rebuild, Step 2 below)
LostCityRS/Engine-TS **d27dc32** and Content **a922d42** (branch 289 of both) with `tests/bench/engine-web.patch`; client rs2b0t (8210032 before; now the owner's zip); headless Chrome via playwright-core at 4 times speed.
- `start.sh` starts the server (port 8890), `deploy.sh nobuild` copies the build.
- `node q-p8X.mjs <aioId> minutes= speed=4 level= at=x,z,level vars={} bank=[[..]] real=1 build= tag=` plays a quest; logs go to `logs/`. `real=1` uses the real planner.
- At most two or three runs at once. The old bench had no package installs; npm and pip work in this environment if needed.
- Quests marked `untested: true` are removed at start-up unless `globalThis.MAXPLANNER_UNTESTED_QUESTS` is set; only the bench sets it.

---

## C. Progress

Version **10.37.0** is the last build delivered. All work below is in the project but **not released**.

- **Phases 0 to 4: DONE**, tested live.
- **Phases 5 to 7: DONE in code**, tested in simulation only. No live Quartermaster test yet.

### Phase 8: the 34 missing quests

| Status | Quests |
|---|---|
| **Played live, switched on (9)** | Demon Slayer, Witch's House, Elemental Workshop, Clock Tower, Sheep Herder, Dwarf Cannon, Tribal Totem, Fishing Contest (opens the tunnel under White Wolf Mountain), Observatory |
| **Written, checked against AIOQuester and the server, untested (7)** | Scorpion Catcher `scorpcatcher` (partly played), Holy Grail `holygrail`, The Digsite `digsite`, Shades of Mort'ton `mortton`, Nature Spirit `druidspirit` (file `naturespirit.js`), Temple of Ikov `ikov`, Tai Bwo Wannai Trio `tbwt` |
| **Written in this chat, untested (8)** | Batch B2: The Grand Tree `grandtree`, Big Chompy Bird Hunting `chompybird`, The Tourist Trap `touristtrap`, Eadgar's Ruse `eadgar`. Batch C: Watch Tower `watchtower`, Shilo Village `shilo`, In Search of the Myreque `myreque`, Haunted Mine `hauntedmine` |
| **Still to write (10)** | Batch D: The Fremennik Trials, Horror from the Deep, Troll Romance, Monkey Madness. Batch E: Underground Pass, Regicide. Batch F: Shield of Arrav, Heroes' Quest (two bots each). Batch G: Throne of Miscellania, Legends' Quest |

- 15 quests carry `untested: true` now (the 7 + 8 above).
- AIOQuester has logic for: Fremennik Trials, Horror from the Deep, Underground Pass, Regicide, Shield of Arrav, Heroes' Quest, Legends' Quest. **No logic** for Troll Romance, Monkey Madness, Throne of Miscellania (write from the server scripts; Myreque and Haunted Mine were done that way).
- Heroes' Quest is already in the catalog and in `questOrder.js` (rank 59, last) but has **no module** yet. Shield of Arrav is **not in the catalog** at all yet.
- The quest order has 59 quests worth 121 points.

### What happened in this chat (2026-12-27, 12:23 to 14:05)
1. **The old workspace was gone:** `/home/claude/work`, the unmerged agent branches `p8-d`, `p8-e`, `p8-f` and the bench `/home/claude/questaudit`. Seven half-written quests (Grand Tree, Tourist Trap, Eadgar's Ruse, Big Chompy, Watchtower, Shilo, Legends' Quest) were lost and had to be written again. Legends' Quest is still to do (batch G).
2. **Step 0:** workspace rebuilt from project zip 5 under git; references downloaded; bench kit paths fixed.
3. **Step 0.5:** the 7 untested batch B quests compared with AIOQuester and the server: **14 fixes** (details in `git log` and `docs/phase8-tests.md`), including: Thormac's cage needs a free slot; the whistles need the napkin held; the Digsite nitroglycerin goes on the ammonium nitrate; Mort'ton read the diary through AIOQuester (now native); the Nature Spirit swamp starts at x 3392, not 3420; the Ikov trap search below Thieving 42 says "nothing" but the lever is still trapped (now stops "not ready"); Tiadeche pauses 10 ticks before his first catch.
4. **Batches B2 and C written** (8 quests), merged, checked.
5. Backups sent: `maxplanner-project_6.zip` after each merged batch (last at 13:55).

### Findings on the way
- In Search of the Myreque exists in 289 under `quest_routequest` (a first search by folder name missed it).
- Shilo Village: in 289 Jiminua sells no spade, chisel, hammer or bronze bar; the kit is packed at Ardougne South before the ship.
- Haunted Mine: the cart lever states cannot be seen, so the module sends the cart, reads the game messages and narrows down the settings (about 10 sends).
- Haunted Mine: Agility 15 and Crafting 35 appear only in the journal; no script checks them.
- Watchtower: the enclave holds blue dragons and greater demons; an anti-dragon shield is worn if owned, auto-retaliate off inside.
- The Grand Tree glider lands on Karamja: the bot carries 60 coins for the ship home.
- Eadgar's Ruse: our Troll Stronghold module frees only Godric. If Eadgar was never freed, his cave is empty, so the Eadgar module frees him first.

---

## D. Current working state

- **Nothing is running.** No agents, no open worktrees. `master` is clean at the commit "handoff: detailed rewrite"; all checks pass.
- Paused before batch D because usage is unknown (see G).
- **Shared code to fix later** (agents worked around these in their own files and did not change shared code). Fix them in one pass before or during live tests, and then remove the local workarounds:
  1. R2 removed automatic third-menu guesses. Keep strict handlers and verify the three opt-in fallbacks.
  2. The dialogue helper waits only 6 seconds for a chat to reopen; NPC pauses of 10 ticks are as long (Tiadeche).
  3. `talkThrough` clicks only "Talk-to"; ogres offer "Talk" (Big Chompy has its own talk).
  4. R5 adds the bounded shipyard extension. Verify on live terrain. Original issue: `isKaramjaTile` ends at x 2962, so the Karamja shipyard does not count as Karamja; `questTravel` or `safeWalkNear` would then try to sail off or cross the mountain.
  5. `questPrepCombatAtBank`: banks coins not in the keep list; may wield a quest weapon (spear, silver sickle, steel weapons for Myreque), which hides it from NPCs who check the pack; swaps the amulet slot (Shilo passes `skipSlots: ["amulet"]` to keep the Beads of the Dead).
  6. `questFightAndLoot` switches to Protect from Melee against anything level 60+, even ranged attackers (Haunted Mine switches back after every call).
  7. R2 now restricts shared food selection and pack counts to ranked food above reservations. Verify cache freshness and quest-specific handlers.
  8. `questHasAnyGearOrWeapon` counts any worn item (amulet, cape) as gear.
  9. `trollstronghold.js` frees only Godric, and exports no route helpers (Eadgar copies its route table).
  10. No safe spot for the Grand Tree black demon in `safespot.js` (AIOQuester: magic from 2472,9865).
  11. No supply recipe for bronze wire (Shilo makes it at the Tai Bwo Wannai anvil itself).
  12. R5 adds bounded post-completion rescue for enabled quests. Verify live. Original issue: Nothing leads a bot out of the Watchtower copy of the tower at 2928,4715 except that quest's own clean-up step.
  13. ppWithdrawEssence deposits inventory. ppReachMausoleumDrezel handles traversal. Verify pack preservation before sharing it.
- **Unconfirmed facts per quest** are listed in `docs/phase8-tests.md` (test those first). Examples: whether the walker reaches the Grand Tree's upper floors, Hazelmere's island, the Feldip Hills, Cairn Isle and the Gu'Tanoth gates; whether item-on-item mixing works both ways round (Digsite); the Tourist Trap captain duel; the Haunted Mine panel button `questPressButton(11708)`.
- If the workspace is lost, unmerged branches are lost with it. **Send the owner a project zip after every merged batch.**

### How a batch is written (procedure that worked in this chat)
1. `cd /home/claude/work && git worktree add -b <branch> /home/claude/<branch>` for each agent (two at most at once).
2. Give each agent two quests and the prompt below. Each agent writes in its own worktree, commits after each quest **without `dist/`** (`git checkout dist` before committing), and runs the three checks.
3. When an agent finishes: `git merge --no-edit <branch>` in `/home/claude/work`. The second merge of a batch always conflicts in `scripts/build-bundle.mjs`, `src/quests/registry.js`, `src/data/quests.js`, `docs/phase8-tests.md` (and sometimes `questOrder.js`, kits). Keep **both** sides. In `src/data/quests.js`, check the commas and the closing `},` between the two sides' catalog entries and `QUEST_START` lines: `check-quest-order.mjs` fails with "Unexpected token" when one is missing.
4. Rebuild `dist`, run all checks and the duplicate-name check, update this file, commit, `git worktree remove`, `git archive --format=zip -o /home/claude/maxplanner-project_6.zip HEAD`, send it.

**Agent prompt (summary of what worked):** work only in your worktree; study a recent quest commit with `git show` (the B2 and C commits); one file per quest in the module format of `tribaltotem.js` / `observatory.js` / `grandtree.js`; add to `ORDER` and the registry; catalog line with `untested: true` and a `QUEST_START` entry; one line in `questOrder.js`; a kit file; a section in `docs/phase8-tests.md` with risky steps and `vars=` jumps; unique prefixed top-level names; resume after restart or death (journal first), never strand, handle full packs, 2004 only; work around the shared-code quirks listed above locally and report them; references: AIOQuester def and pitfall notes, then verify every fact in the server scripts (server wins); commit after each quest; no live runs; final report under 350 words. **Cost:** each agent used about 450,000 to 600,000 tokens and 25 to 33 minutes for two quests.

---

## E. Next steps

1. **Batch D:** The Fremennik Trials (`quest_viking`, AIOQuester `fremenniktrials`, pitfalls-33) and Horror from the Deep (`quest_horror`, AIOQuester `horror`) for one agent; Troll Romance (`quest_troll_love`, needs Troll Stronghold) and Monkey Madness (`quest_mm`, needs The Grand Tree and Tree Gnome Village) for the other, from the server scripts only. Merge, check, zip, update this file.
2. **Batch E:** Underground Pass (`quest_upass`, needs Biohazard; AIOQuester `upass`, pitfalls-29 to 31, 4,652 lines) and Regicide (`quest_regicide`, needs Underground Pass; pitfalls-34). Probably one agent each; they are long.
3. **Batch F:** Shield of Arrav (add it to the catalog; AIOQuester `shieldofarrav` incl. `partner.ts`, pitfalls-7; `tests/bench/SHIELD.md`) and Heroes' Quest (`quest_hero`, AIOQuester `heroquest`, pitfalls-35; needs two bots of opposite gangs), on top of the mesh trade code (`src/core/mesh.js`, `src/activities/meshTransfer.js`).
4. **Batch G:** Throne of Miscellania (`quest_misc`, needs Fremennik Trials and Heroes' Quest; no AIOQuester logic) and Legends' Quest (`quest_legends`, needs Heroes' Quest, Family Crest, Shilo Village, Underground Pass, Waterfall; AIOQuester `legends`, pitfalls-36 and 37, 5,048 lines). Legends goes last.
5. **Fix the shared code** listed in D (one pass, tested), then remove the local workarounds.
6. **Rebuild the test bench** (B, "Test bench"); check it with one switched-on quest (for example Tribal Totem).
7. **Play every untested quest live with one agent**, easiest first by `questOrder.js`, starting at the risky steps in `docs/phase8-tests.md` (`vars=` jumps). Fix, then complete each once from start to finish with a **poor account** (few coins, no gear), then remove `untested: true`. Then the untested batch A cases: dying during a quest, lost items, Dwarf Cannon in one single run, Sheep Herder restart, Fishing Contest from the western dwarf, buying Witch's House gloves and cheese.
8. **Live test of the Quartermaster:** one Quartermaster and two bots; a delivery, a full pack, a canceled trade, handing back.
9. Update `CHANGELOG.md`, the version (10.38.0, three places) and this file; build both bundles; send **one** finished build for Phase 8.

### Must NOT be changed or repeated
- Do not redo Step 0.5 or batches B2 and C; they are merged.
- Do not call AIOQuester for quests; do not copy its code.
- Do not remove `untested: true` before a quest has been completed live from start to finish.
- Do not change the Tai Bwo Wannai Trio Fishing 65 requirement.
- Do not commit `dist/` from agent branches; rebuild it on `master`.

---

## F. Owner's preferences and decisions

- Wants phases in order, a short plain summary after each step, and short progress messages; a silent stretch of 36 minutes was too long.
- **2026-12-27:** write all quests first, then test with a single agent. No release files after each batch; one build at the end of Phase 8 (backup zips of the project after each batch are fine and wanted for safety). Skip simulations when checking a handoff.
- Agents are welcome, at Claude's discretion. Three at once reached the 5-hour limit in the night of 2026-12-27; two at once worked in this chat.
- Test only the changed part; play a whole quest when it is new or risky.
- **2026-12-27:** Tai Bwo Wannai Trio keeps Fishing 65 ("just get 65 fishing"): the bot trains Fishing to 65 first, although the quest itself asks only 5.
- **Usage protocol** ("The Law", owner's file): keep this file current all the time; prepare it early; stop optional work near a limit; continuity comes before finishing one more task; never invent usage figures; a session reset does not reset the weekly allowance; verify the file was written before saying so; on resuming, read this file, compare with the project, summarize, continue from the next step.
- **Agreed defaults:** the display hides the chat, a setting moves it back; Barcrawl may cross White Wolf Mountain with that setting off; the Quartermaster trades only with the owner's own accounts, leaves each bot 25,000 coins, never takes worn gear or items for the next task; bots wait up to 5 minutes for a delivery, then get it themselves.
- **Rejected or dropped:** Wilderness planks (danger; planks lie at the Barbarian Outpost); Magic on the Troll General and Twig (600 casts did not kill him, melee does); a 25,000 coin target before every purchase; the client's own AIOQuester for quests (native ones replace it).
- **Open question to the owner:** may bots cross White Wolf Mountain to start quests before the tunnel is open? Not answered yet. (Eadgar's Ruse sets `allowCrossWwm: true` and `side: "both"`.)

---

## G. Usage status

- Owner's screenshots (Pro): 2026-12-27 20:46 session 0%, week 87%; 22:17 15% and 90%; **23:50 28% and 92%**. Later figures unknown. Session resets Monday 01:40, week resets Monday 2026-12-28 23:00.
- Claude cannot see the usage page; these figures only come from the owner.

---

# Reference: what was added, by phase
## New in the code (Phase 0 and 1)
- `shopAndTools.js`: `isSourceBlocked`, `noteSourceFailed`, `giveUpOnSource`, `isSourceJobStuck`
- `nativeQuests.js`: `questFightShortfall`, `planQuestFightPrep`, `noteQuestDeath`; catalog fields `combat`, `combatNoEscape`, `food`; quest fields `escapeBank`, `isCommitted`; step result `abort_not_ready`
- `mesh.js`: `isMidQuestStep`
- `MaxPlanner.js`: `paintChatOverlay`, `paintFullOverlay`; `runtime.js`: `sampleXp`, `xpLines`

## New in the code (Phase 2)
- `data/supplies.js`: recipe per item; `activities/questSupplies.js`: `expandSupplyNeeds`, `focusQuestNeeds`, `spareStock`, `pickSupplyJob`, `runSupplyJob`; activity `quest_supply`
- `engine.js`: `evaluateQuests(..., firstQuestIds)` gives collected quests first pick of the stock
- `nativeQuests.js`: `planMissingQuestGear`, `QUEST_GEAR_FUND`
- Played from start to finish by poor accounts: Druidic Ritual, Goblin Diplomacy, Doric's Quest, Witch's Potion, Knight's Sword, Merlin's Crystal. Prince Ali Rescue: collecting and the quest itself, in two runs.
- Not played with poor accounts: Death Plateau, Dragon Slayer, Priest in Peril, Plague City, Gertrude's Cat, Sea Slug, Vampire Slayer (single items were tested).

## New in the code (Phase 3)
- `thievingFiremaking.js`: `pickCoinTarget({ near, neededGp, avoid })`, `recoverForThieving`, `blockCoinSpot`; `world.js`: `COIN_TARGETS`, `TEA_STALL`
- `boatBridge.js`: `thieveBoatFare`, `pickFareSpot`, `requestBoatFare`, which sets `fareRequest { gp, side, at }` for Phase 6
- `quests/barcrawl.js`: native mini-quest in the quest registry (`ownStatus`)
- Not live-tested: `fareRequest`, moving on after a death, a full pack on Karamja, a lost Barcrawl card, a brand-new account with 10 hitpoints
- Idea not used: silk stolen in Ardougne sells back at 60 coins each

## New in the code (Phase 4)
- `data/questOrder.js`: one line per quest, position is the rank; `nextQuests(n)` in `questSupplies.js` for Phase 7; `scripts/check-quest-order.mjs` checks prerequisites
- `quests/safespot.js`: `QUEST_SAFESPOTS`, `questSafespotFight`, `safespotSupplies`; fields `fights`, `combatSafe`, `gear` in `quests.js`
- `activities/questTraining.js`: `planQuestLevelUp`, `questFightKit`; activity `quest_level_up`
- No safe spot exists for Count Draynor, the Khazard warlord, Sir Mordred and Alomone; Elvarg and Melzar attack from range
- Not live-tested: safe spots for the lesser demon, the Priest in Peril monk and the Biohazard mourner; dying during a safe-spot fight; western bots with the new order

## New in the code (Phase 5)
- `mesh.js`: `qmBusyReason` ("" = free), `currentMeshTxId`, `meshBackgroundBeat`; heartbeat fields `qmBusy`, `txId`; messages `QM_ASK_FREE`, `QM_FREE`
- `meshQuartermaster.js`: `sendQmAskFree`, `answerQmAskFree`, `qmPeerBusyReason`, `noteQmPeerResult(name, "ok" | "busy" | "owned" | "failed")`, `isQmPeerPaused`, `hasQmPeerMovedOn`, `QM_UNTRADEABLE_IDS`
- `meshTransfer.js`: `meshAgreement` and `meshSettlementState` (R4 replaces the aggregate movement check), `retryMeshTrade`, `tradeSlotsNeeded`
- Also new: `canGoToQuest` (`snapshot.js`), `planQuestCoins` and activity `quest_coins`; `cooldownGatherSpot` really blocks a spot now
- Tests in `tests/` (they expect the LostCity branch 289 content in `/home/claude/ref/full/C`; `tests/regress/run.sh PROJECT OUTDIR` plays the quests): `phase5-trade.mjs` runs several bots with the real code in one world with the server's trade rules

## New in the code (Phase 6)
- `activities/qmDelivery.js`: `pickQmMeeting`, `stepTravelToMeet`, `qmBase`, `crossToQmSide`; `refreshQmPlan`, `trimQmShopQueue`, `isQmBringing`; `startResupplyWait`, `runResupplyWait`, `endResupply`, `verifyResupplyItems`
- Heartbeat fields `resupply` (what a waiting bot needs, and where), `getting` (what it is fetching), `qmPlan` (who gets what; -1 means "I am coming to you")
- `meshTransfer.js`: `inPlace` deliveries with a `travel` phase
- `fareRequest` of Phase 3 is now answered

## New in the code (Phase 7)
- `activities/qmProduction.js`: `meshSurplus`, `meshOwnNeed`; `planQmCollects`, `startQmCollect` (the bot is the donor, the Quartermaster the receiver: `collect` in ping and transfer); `qmPlanAhead`, `shouldQmStockUp`; `qmCraftable`, `runQmCraft` (session phase `craft`); `refreshQmJobs`, `tryStartQmJob`
- Bank list fields `spare`, `next`, `coinNeed`; heartbeat fields `jobFree`, `jobNo`, `qmJobs`
- A new file under `src/activities` must also be added to the list in `scripts/build-bundle.mjs`

## New in the code (Phase 8)
- One file per quest in `src/quests/`: `demonslayer`, `witchshouse`, `elementalworkshop`, `clocktower`, `sheepherder`, `dwarfcannon`, `tribaltotem`, `fishingcontest`, `observatory`, `scorpcatcher`, `holygrail`, `digsite`, `mortton`, `naturespirit`, `ikov`, `tbwt`, and (this chat) `grandtree`, `chompybird`, `touristtrap`, `eadgar`, `watchtower`, `shilo`, `myreque`, `hauntedmine`
- `helpers.js`: `questTravel`, `questPressButton`, `questCloseWindow` (click interface buttons through the client's `rs2b0t.actions`; the script API has no button click); `questGoTo` in `scorpcatcher.js`; `ard*` helpers in `p2pArdougne.js`

## Still to test live
- Phase 7: a bot handing in items and coins, a job for a free bot, the Quartermaster making something, a new account's first coins
- Phase 6: a delivery in the middle of a quest, a fare on Karamja, crossing with real boats, two sides with crossing off
- Phase 5: three bots and the Quartermaster; a full pack; closing a tab during a trade; canceling on the second screen
- How the display looks; auto-retaliate and gear changes at the moment of a kill; leaving Draynor Manor with the spade
- Fight Arena with a bow at Ranged 30: wins in simulation, but slowly (about 430 shots for the Bouncer)

## Known gaps
- With crossing off, a western bot cannot get snape grass (Plague City), Priest gowns (Biohazard) or the Waterfall runes below Magic 66; an eastern bot cannot get Family Crest's rubies, tuna, bass, swordfish or antipoison. The Quartermaster brings them when he has them, but he only stocks up on the side he is on.
- With mountain crossing off, a bot starts quests on the other side only after Fishing Contest (tunnel). The Quartermaster still counts two sides.
- An eastern bot cannot get the Blurberry special (Death Plateau) or planks (Dragon Slayer) without crossing White Wolf Mountain: the Quartermaster has to have them, or allow crossing.
- A western bot cannot buy a Fly fishing rod. Nails need Smithing 34.

## Facts found on the way
- NPC names and shop types must be checked in the server files: the wiki and later versions of the game use other names.

## Testing
A local LostCity 289 server plays each quest with the real client. Always test a poor account (few coins, no gear) as well as a stocked one: stocked banks hid the Phase 0 bugs.
