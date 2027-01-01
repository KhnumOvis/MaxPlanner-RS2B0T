# MaxPlanner review instructions

**Future audits.** Claude and Codex must read and follow [Static Code Audit Prompt v2.1.1](docs/audits/static_code_audit_prompt_v2.1.1.md) and [the shared audit rules](PROJECT_RULES.md) for every audit and audit re-review. Default to **Standard**, read-only, with one inline report. Save reports only with explicit permission and an approved private destination. Development and test instructions below apply outside audits.

**31 December 2026 · Current guidance.** Read the [contributor guide](docs/plan/Contributor-Guide.md) and [current handoff](handoff.md) first. The script log and cannon recovery PRs have merged. The owner explicitly authorized log Skip across all tasks, including quest interactions and focused checks needed for Skip. Preserve this standing exception. Other quest work and broad quest tests stay closed. Do not ask repeatedly or run old full-suite recipes. The phased plan stays archived. Review findings are local. No publication requested.

**Commits and pull requests only.** Follow PROJECT_RULES.md and docs/plan/Git-Contribution-Workflow.md. With user authorization, push only sanitized commits from the dedicated checkout to a permitted PR branch. Keep development history, notes and discussions local. Never merge, enable auto-merge, push to main, rewrite remote history, tag, release, deploy or change repository settings. Leave integration and releases to authorized maintainers.

Read PROJECT_RULES.md and the current handoff.md before starting. Compare the handoff with the supplied source. Claude normally implements changes and ChatGPT handles independent review. Keep the baseline read-only until the owner approves fixes.

Use the owner's current rs2b0t-main.zip for client architecture and API verification. If unavailable, report the gap. Check server behavior against matching rev289 server content where available. Record exactly what was verified.

Use targeted reviews after the baseline. Do not create a second handoff with different capitalization. Follow the owner's latest instructions.
