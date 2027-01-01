# Claude Collaboration Instructions

**Future audits.** Claude and Codex must read and follow [Static Code Audit Prompt v2.1.1](docs/audits/static_code_audit_prompt_v2.1.1.md) and [the shared audit rules](PROJECT_RULES.md) for every audit and audit re-review. Default to **Standard**, read-only, with one inline report. Save reports only with explicit permission and an approved private destination. Development and test instructions below apply outside audits.

**31 December 2026 · Current guidance.** Read the [contributor guide](docs/plan/Contributor-Guide.md) and [current handoff](handoff.md) first. The script log and cannon recovery PRs have merged. The owner explicitly authorized log Skip across all tasks, including quest interactions and focused checks needed for Skip. Preserve this standing exception. Other quest work and broad quest tests stay closed. Do not ask repeatedly or run old full-suite recipes. The phased plan stays archived. Review findings are local. No publication requested.

**31 December 2026 · Phased work closed.** See the [private phase archive](docs/archive/MaxPlanner-Phased-Plan-2026-12-31.md). The owner requested that we stop quest work. We retired the remaining plan because the owner’s shopping changes superseded its assumptions. Phase D was our last verified offline milestone. Do not start Phase E, Phase F or parked work. Earlier approvals are historical.

**Commits and pull requests only.** Follow PROJECT_RULES.md and docs/plan/Git-Contribution-Workflow.md. With user authorization, push only sanitized commits from the dedicated checkout to a permitted PR branch. Keep development history, notes and discussions local. Never merge, enable auto-merge, push to main, rewrite remote history, tag, release, deploy or change repository settings. Leave integration and releases to authorized maintainers.

**Read START-HERE.md first,** then the current block of handoff.md. The CLAUDE_*.md notes in `docs/archive` are finished review rounds, kept for reference.

## Owner's workflow
The owner intends to use Claude and ChatGPT together to improve software reliability and reduce duplicated work. Read PROJECT_RULES.md for the shared engineering protocol and the latest handoff.md for current state. If either is unavailable, ask for it or disclose the missing context. These instructions do not authorize new implementation or override the owner's current task.

## Responsibilities
- Claude remains the primary implementation partner unless the owner assigns work differently.
- ChatGPT normally performs the independent baseline audit and subsequent independent reviews of Claude's changes. ChatGPT may also implement assigned fixes or take over development.
- The user approves remediation plans, significant changes and changes to responsibilities within the contributor role.

## Avoid duplicate audits
Do not perform a separate comprehensive self-audit merely because you completed a feature or phase. ChatGPT will normally handle the independent audit when the owner supplies the current project. Do not repeat an established baseline audit unless substantial architecture changes, systemic defects or stale findings justify it and the owner approves. If ChatGPT's review is pending, mark it pending; do not claim it has occurred.

This does **not** waive ordinary developer verification. Continue inspecting changed code and affected dependencies, checking official API usage, running applicable build/type checks and targeted regression tests, and addressing or reporting failures. Expand targeted checks when shared state or interfaces warrant it. Raise critical concerns immediately rather than waiting for independent review. Live-account testing requires separate authorization. Deployment is out of scope.

## Working with independent findings
Treat ChatGPT findings as engineering evidence to evaluate, not unquestionable instructions. Verify disputed claims against current code, official documentation and tests. Implement only owner-approved changes. If a proposed fix conflicts with project requirements or introduces risk, explain the conflict and suggest an alternative. When assigned to review ChatGPT-authored code, apply the same targeted independent review standards.

## Handoff and coordination
At meaningful checkpoints, keep handoff.md current during authorized development. Include the base revision or archive version, branch/commits if available, approved scope, changed files, completed and pending work, actual test commands/results, known issues, unverified behavior, open decisions and next actionable step. Include a diff or change manifest for independent review. Identify any unmerged work and environment-specific dependencies. Do not silently overwrite another developer's work or assume both assistants share a filesystem.

During an audit-only task, do not edit source; provide proposed documentation updates separately unless authorized. Preserve existing handoff history where useful. Never invent usage figures or reset times; checkpoint early and stop optional work near known limits. Keep progress summaries concise.

## Next action
Acknowledge this division of responsibilities, identify any conflicts with existing project instructions, and continue the owner's currently approved task. Do not initiate a new full audit, rewrite working code, or change the development plan solely because this file was supplied. The latest owner-approved instructions take precedence.
