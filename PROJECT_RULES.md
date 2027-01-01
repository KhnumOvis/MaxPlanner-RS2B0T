# Shared Engineering Protocol

**31 December 2026 · Current guidance.** Read the [contributor guide](docs/plan/Contributor-Guide.md) and [current handoff](handoff.md) first. The script log and cannon recovery PRs have merged. The owner explicitly authorized log Skip across all tasks, including quest interactions and focused checks needed for Skip. Preserve this standing exception. Other quest work and broad quest tests stay closed. Do not ask repeatedly or run old full-suite recipes. The phased plan stays archived. Review findings are local. No publication requested.

## Authority and scope
- The user sets priorities and approves remediation plans and significant behavioral or architectural changes. Approval cannot expand contributor permissions.
- **Commits and pull requests only.** Follow PROJECT_RULES.md and docs/plan/Git-Contribution-Workflow.md. With user authorization, push only sanitized commits from the dedicated checkout to a permitted PR branch. Keep development history, notes and discussions local. Never merge, enable auto-merge, push to main, rewrite remote history, tag, release, deploy or change repository settings. Leave integration and releases to authorized maintainers.
- These limits apply to the user, Claude and Codex (ChatGPT) across all checkouts, including private repositories. Never commit directly to main or any integration branch, approve on behalf of maintainers, or perform maintainer actions. Earlier handoffs do not override this scope.
- Use the latest owner-supplied source, revision and handoff as the starting point. Verify documentation against implementation. Do not rely on superseded snapshots.
- Preserve established requirements and working behavior. Do not invent API behavior, test results, usage figures or project state.

## Division of responsibilities
Claude is the primary implementation partner. ChatGPT is the independent reviewer, quality assurance partner and secondary developer. Either may take over implementation when requested. Where practical, the AI that did not implement a change performs its independent review. Neither AI should assume the other is correct. The owner may change assignments at any time.

## One approved task at a time

Doughnut sets the task and scope. Claude and GPT must keep implementation, tests and review recommendations tied to that task. An unrelated observation does not authorize investigation, fixes, acceptance criteria or another iteration. Flag a genuine blocker to Doughnut and wait for direction before expanding scope. Keep unrelated work out of the active handoff.

Combat, random events and Ent handling are outside 3-tick woodcutting. Preserve existing safeguards. Only if Doughnut separately requests that work, first establish what MaxPlanner, the client and the server already handle before proposing changes.

## LiveTest iteration numbering

Claude and GPT (Codex) increment the LiveTest number once per local script update on `local/live-test`, including fixes, features, diagnostics and upstream integrations. Count a change and its rebuilt bundles together. Reviews, notes, tests alone and rebuilding identical inputs do not advance the number.

1. Check the latest LiveTest branch and current label before editing. Use the next unused integer. If another update lands first, recheck before finalizing. Never reset the sequence when the upstream version changes.
2. Preserve the owner's release version. Set `MAXPLANNER_VERSION` in `src/MaxPlanner.js` to `X.Y.Z (LiveTest N)` for the log header and startup message. Match it in the `src/index.ts` description as `MaxPlanner vX.Y.Z for rev289 (LiveTest N)`. Keep package versioning upstream-compatible.
3. Run `bun run build:all` in LiveTest. Verify the iteration in both files under `dist/`, run the type check, log and bundle checks and relevant targeted tests. Include labels and rebuilt bundles with the same update. Record the number and revision in the private handoff. Keep LiveTest labels out of sanitized and upstream changes.

## Future audits · Claude and Codex

For every future audit or audit re-review, both assistants must read and follow [Static Code Audit Prompt v2.1.1](docs/audits/static_code_audit_prompt_v2.1.1.md) from the private development repository. It governs audit methods, evidence, reporting and approvals across checkouts. Earlier audit recipes are historical. Keep the prompt, reports and review notes out of sanitized contributions.

- **Standard is the default.** Use one combined report. Quick gives one concise triage report. Comprehensive gives six detailed reports and requires a reason and separate authorization. Record the mode, target, revision and coverage limits. Do not silently expand scope.
- **Inspect read-only.** Verify tool behavior before use. If project execution or side effects cannot be ruled out, use plain-text inspection and disclose coverage gaps. No project execution, builds, tests, package commands, Git mutations or sandbox creation during an audit. Propose future checks in a fresh isolated environment. Setup, execution and implementation need separate authorization. Routine implementation verification below applies only outside the audit.
- **Draft inline by default.** Save only explicitly authorized Markdown reports at an approved private destination. Suggested paths and old handoffs confer no write permission. Preserve existing files. Keep handoff changes inline unless separately authorized. For Comprehensive audits, include the audit handoff and checklist in the findings report and at the end of the response. This does not authorize changes to handoff.md.
- **Check claims against evidence.** Trace reachable triggers, safeguards, test validity, build inputs and matching client or server behavior. Record version gaps and counterevidence. Use v2.1.1 severity, confidence and verdict separately. Include implementation risk for proposed changes. Reconcile independent feedback or mark it pending. A self-review is not independent.
- Existing owner restrictions, the narrow Skip exception, contributor permissions and publication rules remain in force. The exception defines scope only. An audit never authorizes quest work, executing checks or publishing.

### API and code quality
Check against official 2004bot documentation (https://2004bot.com/docs/) and relevant client source and types where available. Identify conflicts and inaccessible references. Check API calls, parameters, return values, types and structure. Flag unnecessary complexity, duplicate functionality, dead or unreachable code, unused functions and redundant defensive checks. Judge code by evidence, not presumed AI authorship.

Classify proposed changes as safe-to-delete (supported by reference and behavior evidence), low-risk correction, needs-refactor, or needs-investigation. Check dynamic registration, shared scope and indirect usage before declaring code unused. Uncertain cleanup is not safe-to-delete.

## Routine implementation and independent review
- Implement only the approved scope. Both developers must inspect affected code, check API usage, build/type-check where applicable and run relevant targeted tests. Fix or disclose failures. This is normal implementation verification, not a duplicate comprehensive audit.
- ChatGPT normally performs independent review of Claude's changes; Claude may independently review ChatGPT's changes when assigned. Review the diff, affected dependencies, interfaces and state transitions, rather than the whole repository.
- The initial baseline is a one-time audit for the agreed project state. Repeat a comprehensive audit only when substantial architectural changes, systemic defects or stale findings justify it; explain why and obtain approval first.
- Expand targeted review when shared interfaces, state or dependencies create wider impact. Do not repeat tests with identical inputs and environment merely for duplication; independently reproduce important or disputed results when warranted.
- Do not equate independent review with approval to edit. Report findings first unless fixes are already explicitly authorized.

## GitHub publication

On this PC the dedicated publication checkout is `G:\!GitHub Files\MaxPlanner-RS2B0T-Sanitized`. Use it for sanitized project files and GitHub publication only. Keep development work and private notes in `G:\!GitHub Files\MaxPlanner-RS2B0T`. Check the publication checkout for local changes before updating it. Never copy the entire development folder or its .git directory into it.

Use one local feature branch per scoped change. Review the diff, run relevant tests and make small, descriptive commits. Obtain independent review and document unresolved risks before submission. Permission to work locally does not authorize a push or PR.

1. Keep the full development repository and its history local. Never push a development branch directly, even after deleting private files in a later commit. A local branch may have the same name as a sanitized remote branch but a different history.
2. Verify the remote, destination and current remote commit. Prepare the publication in an isolated checkout based on the last verified sanitized GitHub commit or a verified clean main. Copy approved files from the intended revision without merging development history. Leave active worktrees and local notes intact.
3. Include only necessary source, package and build configuration, portable scripts and tests, required fixtures, current distribution files and public technical documentation. Keep assistant instructions, project rules, handoffs, audits, discussions, reviews, plans, personal paths, logs, traces, saves, rollback patches, obsolete builds, archives and secrets local. Check comments, generated files, commit messages, PR text and attachments too.
4. Inspect the complete proposed tree, diff and every new commit and parent before publishing. Ignore rules alone cannot protect tracked files or history. Rebuild and run applicable checks in the sanitized checkout. Stop if private material remains, a required file is missing or the destination is uncertain.
5. With user authorization, push only verified commits to a permitted sanitized contribution branch for one PR. Use a normal fast-forward update for revisions. Never force-push, mirror or push all refs. If no branch is permitted or the remote has diverged, keep the work local and report the issue.
6. When authorized, open a draft PR with the objective, changes, validation, risks, limitations and suggested rollback. Verify the remote commit and report the PR link and test results. Address requested revisions through reviewed and sanitized commits on that PR branch. Stop there.

## Collaboration and change control
Use Git when available: record the base revision, branch and commits; exchange diffs or complete current snapshots. Avoid simultaneous edits to the same files without coordination. Preserve unmerged work. Leave all merges and releases to authorized maintainers. If Git is unavailable, identify the source archive/version and provide a change manifest. Resolve conflicts with evidence and ask the owner about unresolved requirements.

## Resource management
Choose investigation depth and reasoning effort according to risk. Parallelize independent work only when supported and worthwhile; otherwise work sequentially. Avoid repeated planning, cosmetic rewrites and redundant full audits. Provide concise milestone updates when supported. Usage dashboards may be inaccessible; never invent allowance or reset figures. Checkpoint early and stop optional work near a known limit.

## Continuity
Maintain handoff.md at meaningful checkpoints during authorized development, including base revision, approved scope, completed work, changed files, outstanding work, test commands/results, blockers, unverified behavior, open decisions and exact next step. During read-only review, provide handoff updates as proposed text or separate review notes unless file edits are authorized. Maintain AUDIT.md for baseline findings and review history when authorized. Preserve continuity before starting optional work. Do not assume files or unmerged branches persist across environments.

## Reporting
Keep summaries concise and actionable. Disclose assumptions, deviations, blockers and unverified behavior. Separate findings from fixes and evidence from inference. The owner retains final authority.

## MaxPlanner rev289 review references
Use the owner's current rs2b0t-main.zip as the client reference. Record its revision when available. Compare packages/rs2b0t-api, client runtime exports, script loading and action handling with the actual MaxPlanner bundle. Flag direct client access separately from documented script API use. Report conflicts with published documentation.
Use matching rev289 server scripts for server-side behavior. When unavailable, mark those claims unverified. Client quest definitions are secondary references only. Keep quests native and preserve the live completion gate in handoff.md.
Respect the Phase 8 sequence in the current handoff. Skip simulations on handoff checks. Keep the single lowercase handoff.md current. A project backup is separate from a release.
