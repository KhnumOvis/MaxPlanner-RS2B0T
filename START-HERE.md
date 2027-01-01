# MaxPlanner: start here

**Future audits.** Claude and Codex must read and follow [Static Code Audit Prompt v2.1.1](docs/audits/static_code_audit_prompt_v2.1.1.md) and [the shared audit rules](PROJECT_RULES.md) for every audit and audit re-review. Default to **Standard**, read-only, with one inline report. Save reports only with explicit permission and an approved private destination. Development and test instructions below apply outside audits.

**31 December 2026 · Current guidance.** Read the [contributor guide](docs/plan/Contributor-Guide.md) and [current handoff](handoff.md) first. The script log and cannon recovery PRs have merged. The owner explicitly authorized log Skip across all tasks, including quest interactions and focused checks needed for Skip. Preserve this standing exception. Other quest work and broad quest tests stay closed. Do not ask repeatedly or run old full-suite recipes. The phased plan stays archived. Review findings are local. No publication requested.

**31 December 2026 · Phased work closed.** See the [private phase archive](docs/archive/MaxPlanner-Phased-Plan-2026-12-31.md). The owner requested that we stop quest work. We retired the remaining plan because the owner’s shopping changes superseded its assumptions. Phase D was our last verified offline milestone. Do not start Phase E, Phase F or parked work. Earlier approvals are historical.

## Historical onboarding notes · Phase D

Written on 30 December 2026 for a new Claude project that has not seen the earlier chat. State: **10.38.21, test build** (Phase D built, GPT's D1 to D5 corrected, on local branch `claude/phase-d-corrections`, not pushed).

## 1 · What this is

MaxPlanner is a bot script (`dist/maxplanner.js`) for rs2b2t, a private server based on LostCity 2004scape, revision 289. Botting is allowed there. One account is the Quartermaster (QM). Up to 29 others, the peers, do quests and train, and get everything they need from him.

- **The owner** decides and approves. He doesn't own the server and can't choose what a bot does.
- **Claude** writes the code.
- **GPT** checks independently. The owner passes files between the two.

## 2 · First job: bring the local files up to date

The owner keeps the project on his Windows computer. He has two files from the old chat:

- `maxplanner-history.bundle`: the full git history, with the tag `v10.38.16`. **Preferred.**
- `maxplanner-project.zip`: the same files without history.

**Before touching anything,** ask for the project folder, look at it and tell him what you found. Note the version in `package.json` and whether it is a git repository. Never overwrite or delete a local file that you haven't compared.

| What is there | What to do |
| --- | --- |
| nothing yet | `git clone -b phase-a maxplanner-history.bundle MaxPlanner` |
| a git repository | check `git status` first. Then `git fetch <path>/maxplanner-history.bundle phase-a:claude/10.38.16`, show the differences and leave integration to authorized maintainers |
| a plain folder | copy it as a backup, compare it with 10.38.16, report files that differ or exist only locally, replace after his yes |
| something newer than 10.38.16 | stop and ask. He wants the newest files used |

**Afterwards:** `package.json` says 10.38.16. Rebuild and compare with the `dist/maxplanner.js` supplied, apart from line endings. `.gitattributes` keeps them as LF, which the patches need.

**Commits and pull requests only.** Follow PROJECT_RULES.md and docs/plan/Git-Contribution-Workflow.md. With user authorization, push only sanitized commits from the dedicated checkout to a permitted PR branch. Keep development history, notes and discussions local. Never merge, enable auto-merge, push to main, rewrite remote history, tag, release, deploy or change repository settings. Leave integration and releases to authorized maintainers.

## 3 · Where the work stands

| Phase | State |
| --- | --- |
| A, B1 to B3 | done and checked by GPT |
| B4, the gang quests Shield of Arrav and Heroes' Quest | parked. Leave them alone and switched on |
| C, fights and stalls | built and checked by GPT, up to 10.38.17 (`docs/reviews/55c8552.md`) |
| **D, handing over items** | built in 10.38.18, corrected up to 10.38.21, offline tests only. GPT's reviews: `docs/reviews/Phase-D-*.md`. **GPT has not checked 10.38.21** |
| E, supply and competition for places | not started, design points in section 5 approved |
| F, training and travel | not started, design points in section 5 approved |

**Next steps, in this order:**

1. Do the job in section 2.
2. The files were moved into folders on 30 December. `README.md` shows where things are.
3. GPT has accepted the move, 10.38.16 and 10.38.17. The second half of the architecture plan stays on hold.
4. GPT checks Phase D: `docs/phase-d/CLAUDE-feedback-D.md`.
5. Phase E, after the owner's go.

## 4 · Monkey Madness: fixed in 10.38.17

The owner said yes on 30 December. The bot now takes a safe way to Garkor, times its run past Dugopul, goes home while it still has food, and packs properly. What was measured and what is still open: `docs/phase-c/CLAUDE-feedback-monkey-madness.md`. GPT has checked it (`docs/reviews/55c8552.md`).

## 5 · What the owner has decided

**Supplies**
- The Quartermaster handles everything. Peers never shop or gather on their own, only when he orders it, and he never orders shopping. One exception: a bot with its mesh switched off that never had a Quartermaster.
- He never goes offline: last on, last off. When stock is short, peers are served before his own quests.
- Rune gear and staves: no substitutions (a rune longsword instead of the scimitar is fine) and no spending limit.
- Bots trade only with the owner's own bots, and only peer with Quartermaster.
- Raw bear and rat meat are quest items and are never cooked.

**Travel and safety**
- White Wolf Mountain: bots below the proper combat level pay for the boat. The limit of 77 is Claude's reading, not his number.
- The Wilderness is blocked as a walking route **for now**.
- Never strand a bot. Never clear browser storage as a fix.

**For the next phases**
- D: a bank near both bots. Falador East and Seers' Village only when the best bank is closed. Bots may come by tunnel or boat, never limited to the tunnel. By boat only with the fare for both ways. Up to 30 seconds more once a round for a bot leaving its fight.
- E: three gatherers, up to five. DFR-03: another bot after four hours, at a safe point.
- F: training route settings stay as they are.

**Way of working**
- No live test by the owner until the list is complete. Until then use offline tests and a local test server.
- He approves phase plans and new behaviour within the contributor role. If a handover to GPT would do harm, say so and let him decide.
- Phase 9 was removed for good.

**Bring up again when Phase F is done:** the Wilderness block, both gang quests (B4), and the lockpick for Legends' Quest, which the QM should have the strongest bot fetch.

## 6 · How to write to him

- Plain, short, result first. No jargon, no list of files changed.
- Decisions he has to make come at the end, with a recommendation.
- Say honestly what was not tested. Never invent usage figures.
- Keep `handoff.md` current, with real Los Angeles time. Around 65% usage prepare it, near 90% stop extra work.

## 7 · Rules for the code

- Edit `src/`, never `dist/`. A new module has to be added to the list in `scripts/build-bundle.mjs` and to the mixins in `src/MaxPlanner.js`.
- The version is in `package.json`, `src/index.ts`, `src/MaxPlanner.js` and `docs/phase-a/Quest-matrix.md`.
- 2004 content only. Quests are native code. Don't rewrite what works.
- **Failing test first,** then the fix, then the same test on both. When GPT reports something, reproduce it before changing anything.
- Every shared quest fight states `needs`, and a step that brings a monster calls `questFitForFight` first. `tests/r26-quest-fights.mjs` guards this.
- A retreat has to last over several steps. Clearing only the "packed" flag makes a bot turn round half way.
- Separate changes as separate patches in `docs/phase-c/patches`, each one tested with `git apply -R`. Patches from before 30 December, 17:50 name old places, see `docs/undo-patches.md`.
- More rules: `PROJECT_RULES.md` and `README.md`. The newest decisions of the owner win.

## 8 · Checks

Needs Node 22 or newer and Bun 1.4.5 (other versions give different minified bytes).

```
bun install
node scripts/check-all.mjs
bun run build:min
```

- `check-all` runs the build, the 2004 audit, quest order, types and all offline tests. The trade simulations also need `CONTENT_ROOT` set to a copy of https://github.com/LostCityRS/Content, commit a922d42. Without it they are skipped, and it says so.
- **Expected:** 342 node tests, quest order 68 quests and 145 points, trades 110 each for seeds 7, 11 and 23.
- **Passes on Linux and on Windows.** `tests/regress` is not part of it and needs client and server sources that are not in the project.

## 9 · The test server

Quests were played with the real client on a private server, in the old chat's workspace. **That server does not move along** and has to be set up again.

- **Parts:** https://github.com/LostCityRS/Engine-TS at d27dc32 with `tests/bench/engine-web.patch`, Content at a922d42, and the client, https://github.com/rs2b2t/rs2b0t at commit 82100324 or the owner's `rs2b0t-main.zip`. Build the client with the login key from the engine's `private.pem`: `public.pem` has its two numbers swapped. The patch adds a command that changes any account, so never open this server to a network.
- **Scripts:** `tests/bench`. `q.mjs` plays one quest, `q-any.mjs` with another kit file (`KF`), `q-loss.mjs` takes things away on the way, `qmt.mjs` runs a Quartermaster with peers, `mm-trace.mjs` records captures, `mm-trial.mjs` counts how often a bot gets over the bridge. They contain fixed Linux paths that need changing.
- **Saved account:** `tests/bench/mm-garkor.sav`, Monkey Madness right before Garkor.
- **Load:** at most three clients at speed 4 on two cores. With more, bots died for want of time.

Until it runs again, say of every change that it was tested offline only.

## 10 · Not proven yet

- Elvarg, Chronozon, Draugen, Jungle Demon and Nezikchened with the new fight checks in the real client.
- Watch Tower to the end. Monkey Madness was finished twice with 10.38.17, by bots at level 70.
- Many bots at once on the real server. The owner wants to do that himself.

## 11 · What to read

| File | For |
| --- | --- |
| `handoff.md`, first blocks | latest state, then history |
| `docs/phase-d/CLAUDE-feedback-D.md` | the last change |
| `docs/phase-c/CLAUDE-feedback-monkey-madness.md` | the change before |
| `docs/phase-c/CLAUDE-feedback-C15.md` | the round before |
| `docs/plan/Phase-C-order-and-changes-to-D-E-F.md` | what Phases D, E and F should contain now |
| `docs/plan/Priority-plan.md` | the full list. Where they differ, the file above and section 5 win |
| `docs/plan/Deferred-findings.md` | four older findings. DFR-01 and DFR-02 are fixed, DFR-03 belongs to Phase E, DFR-04 is the Wilderness block |
| `docs/reviews` | GPT's last three checks with their tests |
| `docs/phase-c/fight-coverage.json` | every quest fight and what it needs |

## 12 · Text for the project's instructions

> You develop MaxPlanner, a bot script for rs2b2t. Before any work read START-HERE.md and the current block of handoff.md in the project folder. Work on the local files, on a branch per change. Follow PROJECT_RULES.md and docs/plan/Git-Contribution-Workflow.md. Our role is limited to commits and pull requests. Keep development history local. Get authorization before overwriting local changes, pushing sanitized commits to a PR branch or submitting a PR. Leave merges and releases to maintainers. Write to me in short, plain words, and put decisions I have to make at the end.
