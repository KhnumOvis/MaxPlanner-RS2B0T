# LiveTest history · 1 January 2027

## What changed

The local test build moved from `dabea67` to `80b179a` on `local/live-test` in `G:\!GitHub Files\MaxPlanner-RS2B0T-LiveTest`. The second parent is GitHub main `1bc4235` at PR #34. The local branch named `main` remained at `31fc1b4` (PR #24). Private development and sanitized sources were not updated. Nothing was published.

| Upstream PRs | Changes incorporated |
| --- | --- |
| #25–27 | Architecture work, bank selection by walking distance and long walks |
| #28–31 | Teleports, shortcuts, Gnome Stronghold access, shortcut savings and safer roads |
| #32 | Training expansion, including ore selection and conditional iron dropping |
| #33–34 | Owner's Legends and Monkey Madness path fixes. Quest development and broad quest testing remain closed. |

## Local changes retained

| Commits | Purpose |
| --- | --- |
| `9b40e2b`, `195c047` | Enough Logs and refused deposit retry, then optional 3-tick woodcutting and protected XP drops |
| `284635d`, `c1f8ada`, `44984ba` | Forced woodcutting, fishing, mining, cooking and quantity targets. Protect forced jobs from Quartermaster reassignment. |
| `b6c4535`, `d7d9ca4`, `d60c5b5` | Banking explanations, diagnostics and forced woodcutting's training-demand exception |
| `dabea67` | Claude's LT-01 and LT-02 corrections for accepted batches and observational reporting. Inclusion and regression results are recorded here. Independent sign-off remains separate. |

## Integration and evidence

Git merged source changes automatically in `scripts/build-bundle.mjs`, `src/MaxPlanner.js`, `src/activities/skills/gatheringEconomy.js` and `src/planner/audit.js`. Only the generated files conflicted. Both were rebuilt in an isolated copy with Bun 1.4.5 and the existing local dependencies. The added and removed lines in the local source, scripts and tests matched the pre-sync changes.

- `bun run build:all` rebuilt `dist/maxplanner.js` and `dist/maxplanner.min.js` with source marker `974ce4928714239b`. Both installed files matched the tested copies byte for byte. The displayed version remains 10.39.1.
- `node node_modules/typescript/bin/tsc --noEmit` and `node --check` on each bundle passed.
- `node --test --test-reporter=spec` ran the 26 selected files below. Of 265 tests, 260 passed, none failed and five skipped because server map data was unavailable through CONTENT_ROOT. No live client run or full quest suite.
- The LiveTest working tree was clean after integration. The local Claude diagnostics note was unchanged. Recovery branch `local/live-test-before-pr34-dabea67` retains the prior build. Preserve it during testing.

<details>
<summary>Selected test files under tests/</summary>

```text
live-diagnostics-review.mjs
live-drop-reason.mjs
live-force-task.mjs
live-tick-diagnostics.mjs
r19-supply-policy.mjs
r33-account-plan.mjs
r44-log-buttons.mjs
r45-dist-current.mjs
r51-bank-distance.mjs
r51-teleports.mjs
r51-timed-chopping.mjs
r52-chopping-continuity.mjs
r52-long-walks.mjs
r52-shortcuts.mjs
r53-gather-enough.mjs
r53-travel-planner.mjs
r54-drop-for-xp.mjs
r54-phase5-integration.mjs
r55-nav-telemetry.mjs
r56-shortcut-savings.mjs
r56-training-phase1.mjs
r57-safer-roads.mjs
r57-synergy-pipelines.mjs
r58-danger-zones.mjs
r58-rc-jewelry-synergy.mjs
r60-mesh-telemetry.mjs
```
</details>

## Next live observations

Use the rebuilt `dist/maxplanner.js`. With Gather Wood selected, check that the bot stays on task. Compare accepted batches, observed answers and logs gained. When a pack fills, capture the drop count or banking explanation. Fixed quantities and protected demand should still bank. If testing fixed iron gathering, check that ore reaches the bank. The new upstream power-mining path is conditional and its live interaction with forced jobs remains unverified.

Doughnut directs live testing, Claude handles implementation and GPT handles independent review. Qwen is paused. Keep this record private.
