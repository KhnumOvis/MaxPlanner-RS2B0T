# MaxPlanner contributor guide for Claude and Codex

**Future audits.** Claude and Codex must read and follow [Static Code Audit Prompt v2.1.1](../audits/static_code_audit_prompt_v2.1.1.md) and [the shared audit rules](../../PROJECT_RULES.md) for every audit and audit re-review. Default to **Standard**, read-only, with one inline report. Save reports only with explicit permission and an approved private destination. Development and test instructions below apply outside audits.

**Current as of 31 December 2026.** Read this before older plans, checklists or review requests. The current handoff and the contributor’s latest directions govern the assignment. Earlier references to “owner” sometimes meant the contributor. Use the roles below.

## Who decides and who does the work

- **Repository owner and maintainers** set project boundaries and control integration, releases and deployment.
- **Doughnut** is a contributor. Doughnut relays the owner’s permissions, sets our local priorities, approves material scope changes and decides when to submit work.
- **Claude** implements the assigned change locally, checks the affected paths, records results and hands off the exact commits. Reproduce or challenge review findings on their merits.
- **Codex / GPT** normally performs independent, targeted review. Report severity, evidence, uncertainty and a suggested correction. Review does not authorize edits. Either assistant may take a different role when explicitly assigned.

## What changed

The A–F plan closed after Phase D. E, F and parked work stay closed. The script log is a separate assignment. The current design has one Pause/Resume button, Skip and Minimize/Show log. Back was dropped. The expanded log covers the settings strip and minimizing exposes the entire chat window.

**Standing owner permission for Skip, confirmed by Doughnut on 31 December.** Keep Skip available across tasks, including during quests. Changes and targeted checks directly necessary for Skip to cancel, leave, defer or safely recover a quest are in scope. Preserve this permission across sessions, fixes and re-reviews. A quest being active is no reason to disable Skip or ask again. Keep the button responsive while resolving any necessary cleanup safely.

**Other quest development and general quest testing remain closed.** Do not request a quest campaign, run all quests, revise unrelated quest behavior or restart a phase. A shared import, version bump, old checklist or unrelated failing test does not expand scope. If a separate quest problem appears, record it once and continue the assigned work. Revisit only if the scope changes.

## Verification without approval loops

1. Read the top of [handoff.md](../../handoff.md), check the branch, commit and working tree, and compare to the named baseline. Older “next steps” are history. Avoid modifying another checkout’s work.
2. Match tests to changed behavior. Use offline UI fixtures for layout and click handling. For Skip, include focused interrupted-task and recovery cases, including relevant quest interactions. Use explicit test names for mixed files and check what actually ran. A negative substring filter can match unexpected cases. The phase01 harness takes a project path and a literal name fragment such as `skip in the running bot`.
3. Type-check and rebuild both distributions when relevant. Check the real client only within the agreed scope. Identify simulated results and unverified behavior. Old full-suite recipes such as check-all include unrelated quest work. They are reference material, not prerequisites for every review. If isolation is impossible, document the coverage gap and finish the remaining checks. Do not repeatedly ask for excluded tests.
4. Claude records the base, branch, commits, changed behavior, tests, known failures, limitations and specific review questions in private notes. Codex reviews the diff and affected interactions. After corrections, recheck the fixes and relevant regressions. The baseline audit was a one-time exercise. A new comprehensive audit requires a reason and separate authorization.
5. Stop at the agreed checkpoint. A finding, a test failure or a request for review is not automatic permission to fix unrelated code or publish.

## Git and privacy

Develop locally on a feature branch. Inspect the index before committing. The shared development checkout may contain staged private files. Stage only intended paths and review the actual commit contents. Keep discussions, AI instructions, work logs, review notes, screenshots, local paths and archives private. Keep useful portable project tests with their code.

Only publish when Doughnut explicitly requests it. Follow [the contribution workflow](../plan/Git-Contribution-Workflow.md) and [project rules](../../PROJECT_RULES.md). Check the separate MaxPlanner-RS2B0T-Sanitized checkout and latest upstream base, transfer only reviewed project files, inspect the full outgoing diff and commit history, then push the authorized contribution branch and submit the requested PR. Verify the result. Never push the development branch, push to main, rewrite remote history, merge, enable auto-merge, tag, release, deploy or change settings. A previous one-off issue request grants no standing issue permission.

**Current checkpoint** — See the [current handoff](../../handoff.md). PRs #16 and #17 have merged. Earlier reviews are historical. Keep private records local.