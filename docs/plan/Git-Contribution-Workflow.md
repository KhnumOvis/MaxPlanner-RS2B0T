# MaxPlanner contribution plan

The user, Claude and Codex may contribute commits and pull requests only. Our workflow ends with a submitted PR and any requested follow-up commits. The user can authorize contributions within that scope. Neither their approval nor a passing review gives us merge or release authority.

## Boundaries

- Never commit or push directly to main or another integration branch. Never merge a PR, enable auto-merge, approve it on behalf of a maintainer, create release tags, publish releases or deploy.
- Authorized maintainers decide whether to accept, merge, tag, release or deploy. No such action is part of our plan.
- Push only the authorized sanitized commits to a permitted contribution branch for a PR. If a permitted branch is unavailable, keep the commits local. Do not rewrite remote history or change repository settings.
- Earlier references to owner approval for merges or releases do not grant this contributor group those permissions.

## Workflow

1. Check for concurrent work. Develop each scoped change on a local feature branch. Keep development discussions and internal reviews private.
2. Review the diff and run relevant tests before making focused commits. Use descriptive messages such as `fix(qm): preserve progress during interrupted travel`.
3. Have the implementer verify the change and the independent reviewer check regressions, risks and rollback options. Resolve findings or document outstanding limitations.
4. When authorized to submit, prepare a clean branch in the dedicated sanitized repository following PROJECT_RULES.md. Verify the destination, files, commit history, reproducible builds and tests. Never push the private development branch.
5. Submit a draft PR for the change with the user's authorization. Multiple related commits can share one PR. Verify the remote commit and provide the PR link.
6. Address requested revisions through additional reviewed, sanitized commits on the PR branch. Leave the final decision and all integration or release actions to authorized maintainers.

## Pull request checklist

Describe the objective, changes, validation results, risks, untested behavior and suggested rollback. Include only project-facing information. Omit internal discussions, agent instructions and private paths.
