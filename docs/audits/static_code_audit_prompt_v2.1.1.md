# Static codebase audit and refactoring proposal · v2.1.1

Perform a read-only audit of the specified project. Determine which suspected failures are reachable, which safeguards prevent them, and which questions require evidence beyond source inspection. Lead with the decision and cite the evidence. Recommend the smallest justified changes.

## Select the audit mode

**Use Standard by default** when the user does not specify a mode. State the selected mode, target and revision at the start. Honor the requested scope even when it spans the whole repository. A mode controls review depth and presentation. It never grants permission to write files, run code or expand scope.

| Mode | Typical use | Review depth | Output |
| --- | --- | --- | --- |
| Quick | Triage a specific question | Trace the reported behavior and the dependencies needed to confirm or refute it | One concise findings report |
| Standard (default) | Review a feature, module or pull request | Review the requested surface, affected callers, interfaces, relevant tests and build paths | One combined report with findings, evidence and recommendations |
| Comprehensive | Audit a repository or release | Inventory the full target and address all eleven sections and the structural pass | Six detailed reports |

All modes retain the same safety constraints, evidence standard, severity and confidence scales, and independent review rules. Apply Sections 1–10 to the selected scope. In Quick and Standard, omit irrelevant topics and fold relevant evidence into the single report. In Comprehensive, record why any section is inapplicable. Apply Section 11 in every mode. If evidence is insufficient, state the gap and propose the smallest follow-up. Do not silently broaden an audit.

## Governing rule for report writes

**Draft every report inline unless the user explicitly authorizes filesystem writes for the audit and specifies or approves a destination.** This rule governs every section, template, manifest, handoff and deliverable. All filenames and paths below are suggestions. A mode selection, example path or request to perform an audit alone does not authorize a write.

When authorized, create only the requested Markdown files in the approved location. If permission covers only some outputs, provide the remainder inline. Preserve existing files unless replacement is expressly authorized. If a destination is unclear or a file already exists, provide that material inline and identify the pending decision. Continue the review without waiting for permission to save.

## Audit brief

Use the project owner's scope and the user's instructions. Fill in what is known before starting. Record unknowns explicitly and continue independent work where possible.

| Input | Record |
| --- | --- |
| Primary target | Repository, revision or snapshot, release version, local differences |
| Intended behavior | Requirements, supported environments, invariants and authoritative references |
| Related systems | Client, server, host runtime, dependency, build and deployment repositories with versions and permitted access |
| Boundaries | In-scope features, excluded areas, private material and allowed evidence sources |
| Deliverables | Mode, audience, assigned independent reviewer if any, and any explicit authorization to save reports |

## Hard constraints and isolation

- **Static inspection only.** Do not run the project, import its modules, execute repository scripts, install dependencies, build, launch tests, start services or send live requests to application endpoints. Start with plain-text reads and searches.
- **Check tools before use.** Use a standalone parser only after verifying that it treats project files solely as data. Do not use tools that load project dependencies, plugins, repository configuration or executable hooks, run project code, launch unverified subprocesses, write caches or modify files during inspection. Apply the same checks to commands and helpers invoked indirectly. If you cannot establish that a tool is read-only and free of project execution, fall back to plain-text inspection. Disclose the resulting coverage limits and which conclusions remain uncertain.
- **Preserve repository state.** No edits to source, tests, configuration or generated files. No staging, commits, branch changes, fetches, pulls, pushes, tags, settings changes or other Git mutations. Use existing snapshots or authorized read-only source views. Do not change a checkout to inspect another revision.
- **Protect review material.** Follow the governing rule for report writes. Do not publish, contact reviewers or transfer private information without authorization. Redact credentials and machine-specific paths.
- **Keep verification hypothetical.** Describe future checks only in a fresh, isolated environment outside all working repositories, using copies, synthetic fixtures and no live accounts. Do not create the environment or execute the plan. Obtain separate human approval for setup, testing and implementation.
- Respect excluded areas in every repository. An unresolved external dependency is a coverage gap. Record what would resolve it without expanding scope.

## Before scanning code · Set the review boundary

Record the baseline and boundaries before reading implementation bodies. Use a scope note in Quick, a coverage section in Standard and a detailed manifest in Comprehensive. Only Comprehensive requires a repository-wide inventory unless the user expressly requests one.

1. Record each snapshot identifier, its source and whether it matches the deployed version. Distinguish committed files from local changes. If the baseline changes during review, identify affected conclusions and suspend those conclusions until reconciled.
2. In Quick, identify the specific question, starting files or symbols and known exclusions. In Standard, list the target files or change set and affected boundaries. In Comprehensive, inventory the primary repository. List directories and all discovered project files, including hidden configuration, entrypoints, fixtures, scripts and documentation. Identify symlinks, submodules and inaccessible paths. Do not follow links outside the authorized boundary.
3. Within the selected inventory, assign each path to full review, limited review, excluded or inaccessible. Explain exclusions such as Git internals, installed dependencies, generated bundles, vendor code and owner-restricted features. Counts by directory suffice for excluded infrastructure. For related repositories, inventory the specific interface and implementation paths needed for the claim and state the limits.
4. In Quick, cite the files and ranges inspected and disclose any sampling. In Standard, reconcile reviewed and pending files against the target list. In Comprehensive, report exact totals by category and reconcile them with discovery. For every mode, read files marked for full review in full. Record newly discovered dependencies and distinguish automated coverage from manual tracing. A search hit or parsed file alone does not establish semantic review.
5. Record coverage in the selected output and record the tools and limits of inspection. If the scope exceeds one session, resume from that record with the same baseline. Never report unfinished coverage as complete.

## Evidence standard

Use the following sequence for each candidate before assigning a final severity.

1. **Define the expected outcome.** Cite the requirement, interface contract, documented behavior or invariant. Mark inferred intent and conflicting sources.
2. **Trace a concrete trigger.** Start at an actual caller or entrypoint. Follow input, state, branches, side effects, dependency behavior and observable result. Record repository, revision, relative path, symbol and line range at each decisive step.
3. **Try to disprove the failure.** Check guards, bounds on real inputs, upstream validation, retries, host cancellation, downstream recovery and tests. Identify precisely what would invalidate the claim. Give the strongest counterevidence the same prominence as supporting evidence.
4. **Decide what the evidence establishes.** Separate the static mechanism, trigger reachability, impact and actual occurrence. Give an example input or state when possible. Do not describe a hypothetical failure as reproduced or a static check as a passing test.
5. **Recommend a proportionate response.** State the smallest change or measurement that would resolve the issue. Include invariants, likely regressions and a future acceptance check. Recommend no change when the evidence warrants it.

## Audit requirements

### 1. Loops, recursion and progress

Inspect while, for and do-while loops, recursion, event subscriptions, polling, async retries and repeated scheduler ticks. For each suspicious site, record the mechanism, entry condition, progress measure, exit condition, cancellation and maximum work. Identify who advances the clock or changes the condition. Check exception paths, stale state, repeated queue replenishment and awaits that can outlive a deadline.

Distinguish intentional long-lived listeners with cleanup, finite searches with strict improvement, loops that depend on external progress and proven nontermination. A missing counter alone is insufficient. Check the real caller's input bounds. Cross-reference Sections 7 and 10.

### 2. Orphaned returns and control-flow exits

Use the correct language, module mode, wrapper and function boundary. Locate orphaned returns or equivalent exits at top level, in bare blocks and in embedded or transformed snippets. Explain loading or execution impact.

Also trace legal early returns, silent catches, swallowed rejections, fallthrough and cleanup paths. Check whether an exit bypasses required work, leaves state inconsistent or reports success without meeting the postcondition. Include callback and test-runner semantics.

### 3. Ambiguous notation and missing definitions

Identify misleading names, unexplained thresholds or units, flags, masks, regular expression captures, implicit state keys, missing symbols and undocumented conventions. Check runtime injection, type-only imports and generated definitions before declaring a symbol missing. For each reported item, supply a clearer name or definition and rationale. Preserve external APIs, persisted keys and protocol values. Avoid blanket renaming of conventional counters or coordinates.

### 4. File hierarchy and execution risks

Map every in-scope script, entrypoint, import or require chain, path reference, build hook and launch hook. Cite the relevant source and target lines. Use a full register in Comprehensive. Include dynamic imports, aliases, working directory assumptions, path case, environment variables, argument order, dependency versions, output destinations, cycles and initialization order. Mark computed targets that cannot be resolved.

Use exactly one readiness attribute for each assessed entry. Keep severity and confidence separate.

| Attribute | Required interpretation |
| --- | --- |
| Has no Issue | No structural problem identified under documented assumptions |
| Can lead to errors | Conditional risk or unresolved execution dependency, with the condition stated |
| Has Errors | A specific failure or contract violation is supported by evidence |
| Has never worked | Historical evidence establishes failure across the relevant lifetime and supported configurations |

If historical evidence is incomplete, use the best supported current attribute and record the gap. Do not assign a clean result to blocked paths. Record them in the coverage record as unassessed.

Report the source location, target, readiness attribute, expected environment, evidence and reason for each assessment. In Comprehensive, include these in the hierarchy register.

### 5. Obfuscation, compression and readability

Inspect dense chains, compressed statements, nested conditionals, encoded literals, redundant wrappers and confusing generated-looking code. Distinguish deliberate obfuscation from ordinary formatting, catalog data and generated output. Treat width as a screening signal. Check evaluation order, laziness, side effects and formatting-sensitive build transforms before suggesting compaction or expansion.

Report locations, category, readability impact and safe alternatives. Separate unconfirmed candidates from actionable findings. In Comprehensive, include these in the compression register.

### 6. Semantic correctness

Trace representative success, failure, partial completion, retry and recovery paths for each in-scope responsibility. Compare what the caller expects with what the callee actually returns, persists, logs or acknowledges. Check invariants across state transitions, including stale data, duplicate events, ordering, ownership, units and cleanup.

Distinguish an attempted action from a confirmed result. For example, a field named “succeeded” may only suppress duplicate requests. Inspect its consumers before alleging lost work. For each suspected violation, show the smallest reachable state sequence that breaks the invariant, or record the missing condition.

### 7. Cross-repository and dependency verification

For every claim that depends on another component, trace both sides of the boundary. Follow the caller through adapters, underlying implementation, transport or server handling where relevant, and the path by which the caller learns the outcome.

Record the contract evidence alongside each relevant finding. Use a table in Comprehensive. Include the claim ID, caller location, provider location and revision, version compatibility, expected behavior, actual behavior in source, counterevidence and outstanding unknowns. Check units, flags, reset conditions, timeouts, cancellation, lifecycle and error propagation. Compare test doubles with actual provider semantics.

Use authoritative version-matched source when available. Distinguish a public snapshot from the deployed build. If access or version matching fails, state which conclusion remains conditional and request only the missing evidence. Do not infer absence of a safeguard from the caller alone.

**Example.** A dialogue loop appears unbounded. Check whether sending Continue sets a client flag, whether the loop predicate reads it, and what clears it. If an ignored press ends the loop, withdraw that trigger. Assess repeated new pages as a separate hypothesis.

### 8. Test integrity and false results

Trace each in-scope test's setup, selection, prerequisites, assertions, cleanup and reported outcome. Identify paths that pass without meaningful verification, including empty fixtures, early returns, caught read failures, unawaited work, disabled checks and assertions that cannot fail. Check whether fixtures actually exercise the claimed path and whether a broken implementation would be detected.

- Distinguish optional data that was never configured from configured data that is missing, unreadable or malformed. State the expected skip, failure or success for each case.
- Verify runner discovery, filtering, exit status, child-process handling and reporting. Check whether a successful aggregate result can conceal skipped or failed work.
- Trace simulated clocks and iteration budgets independently of the code under test. Consider both a loop that resolves without progress and a child that never returns. A timer on a blocked event loop may not fire.
- Describe a negative control for each material testing gap. For example, a deliberately incorrect fixture should fail an assertion in a future isolated check.

### 9. Build, artifact and validator integrity

Trace each producer from source inputs to output and each validator from its claimed coverage to what it actually inspects. Compare normal, watch, development, minified and release paths where applicable.

- Map shared destinations and overwrite order. Check whether verification regenerates or alters the evidence before inspecting it.
- Compare freshness inputs with the source, producer scripts, configuration, version metadata, generated inputs and toolchain that affect output. Explain the limits of a source marker versus an independent output comparison.
- Compare the complete runtime composition against the validator's inspected set. Include nested spreads, mixins, re-exports, generated registrations and silently skipped patterns. Report actual counts and omissions when measurable. A missed method establishes a coverage gap. A duplicate requires separate evidence.
- Identify the smallest future check that distinguishes a valid artifact from stale output, a producer-only change or an undetected collision. Preserve untouched reference artifacts.

### 10. Runtime resilience and realistic workloads

Trace timeout start and end points, the clock used, the longest uninterrupted step, user cancellation, supervisor behavior, recovery and resource ownership. Check which safeguards run inside an operation and which run only between calls. Distinguish a delayed response from permanent blocking, and a timeout signal from actual cancellation.

Compare the available budget with work per batch, number of batches, tick duration, retries and overhead. Show the calculation, units, assumptions and uncertainty. A predicted duration is an estimate. If timing is decisive, specify measurements before recommending a new limit.

Check whether late completion could overlap a replacement action, double-apply a transaction or release a resource twice. Preserve exclusive control until safe termination is established. Document what a user sees while waiting and whether recovery preserves partial progress.

### 11. Independent validation and reconciliation

Make the selected output self-contained with pinned evidence, assumptions and open questions for an authorized independent reviewer. Include a request for the reviewer to trace the trigger independently, look for contrary evidence, challenge severity and identify omitted contracts. Include significant dismissals as well as proposed fixes.

Record the original assessment, independent verdict, decisive evidence, revised assessment and reason for every change. Distinguish agreement, partial agreement, dispute and unresolved evidence. Preserve both views when the evidence cannot settle a question. If no independent review has occurred, label it pending. A second pass by the original auditor is a self-review.

## Classification and finding format

Use independent fields for severity, confidence and verdict. Rank by demonstrated impact and plausible reachability. Do not assign high severity solely because an extreme outcome can be imagined.

| Severity | Meaning |
| --- | --- |
| Critical | Credible path to catastrophic loss, unrecoverable state or sustained blocking without safe recovery |
| High | Serious functional failure under realistic conditions, with limited recovery |
| Medium | Material reliability, responsiveness or verification problem, including misleading test success |
| Low | Narrow failure condition, limited impact or a maintainability risk |
| Informational | Observation, constraint or optional improvement |

**Confidence** — High when decisive behavior and reachability are supported by matching evidence, Medium when a material condition remains unverified, Low when evidence is indirect or versions are uncertain. State any difference between confidence in the mechanism and confidence in live impact.

**Verdict** — Confirmed, Conditional, Refuted or Unresolved. A confirmed static defect does not imply a witnessed runtime incident. Retain refuted claims in the review record and exclude them from active defect totals.

Use a stable ID for each material finding. Group locations only when they share a cause and remedy. Include the same decisive evidence and counterevidence at every depth.

- **Quick** — Give the assessment, trigger, cited evidence, key safeguard or uncertainty, and next action in one short paragraph per finding.
- **Standard** — Add the expected outcome, impact, proposed remedy, acceptance check and review status. Use compact entries, sharing common context once.
- **Comprehensive** — Use the full template below.

```markdown
### [Stable ID] · [Specific observable issue]

- **Assessment** — [Severity, confidence, verdict and reason]
- **Expected behavior** — [Contract or invariant and source]
- **Trigger and path** — [Inputs, caller, state changes, outcome]
- **Evidence** — [Repository, revision, file, lines and symbol for each decisive step]
- **Safeguards and counterevidence** — [What prevents, limits or disproves the failure]
- **Impact and limits** — [Affected users, recovery, false-positive risk and remaining unknowns]
- **Recommendation** — [Smallest change, measurement or no action, with rationale]
- **Future acceptance check** — [Isolated scenario, expected result and negative control]
- **Independent review** — [Verdict, evidence, disagreement and final disposition]
```

## Structural pass · Split, merge or retain

In Quick, address structure only if it directly explains the issue. In Standard, evaluate affected boundaries. In Comprehensive, complete a dedicated structural pass. Where applicable, identify responsibilities that could benefit from extraction or consolidation. Compare each proposal with keeping the current layout or applying a local correction. If independent review is pending, label proposals provisional.

For every proposed change, state target files, responsibilities, expected value, risks and required invariants. Include public interfaces, exports, registration order, working directories, shared state, side effects, build discovery, test discovery and compatibility. Explain how a future isolated check would detect regressions. Retain the existing structure when the benefit is speculative.

## Reports and approval

Deliver the selected output inline under the governing rule. If saving is explicitly authorized, use the approved destination and filenames.

### Quick · One concise report

Lead with the answer. Include the scope note, findings or reason none were confirmed, material limitations and the next decision. Close with one line covering independent review status, actions taken and any approval needed. No separate inventory, review packet or checklist is required.

### Standard · One combined report

Use these headings in one response or one authorized Markdown file.

1. **Decision and scope** — State the conclusion, baseline, reviewed paths, exclusions and gaps.
2. **Prioritized findings** — Give compact entries with evidence, safeguards and acceptance checks. Separate confirmed issues from open questions.
3. **Recommendations** — Group related fixes, identify any structural implications and state what should remain unchanged.
4. **Review and handoff** — Summarize independent verdicts, changed conclusions, actual actions, pending decisions and the next step.

### Comprehensive · Six reports

Use six labeled inline sections when writes are not authorized. The suggested paths below are relative to the approved report root if saving is authorized. Link related records by stable ID.

- `audits/manifest.md` — baselines, inventory, exclusions, counts and remaining coverage.
- `audits/findings.md` — decision summary, prioritized findings, evidence and separate measurement questions.
- `audits/audit_hierarchy_scan.md` — execution paths and readiness register from Section 4.
- `audits/audit_compression_violations.md` — readability and compression register from Section 5.
- `audits/verification.md` — dependency contracts, test and artifact coverage, reviewer verdicts and unresolved claims.
- `audits/proposals.md` — structural options, preserved invariants and unexecuted verification plans.

## Final checks for every mode

Before delivery, reconcile counts and IDs, verify citations against the recorded snapshots, check report links and remove sensitive details. State what was actually read, written and executed. Do not claim that checks passed when they were only proposed.

### Comprehensive handoff and approval checklist

For Comprehensive audits, include the following handoff and approval checklist in the findings report and at the very end of the overall response, even when the reports are saved to files. For inline delivery, place the findings report last so one closing block serves both purposes. Keep saved and inline summaries consistent. This block belongs to the six-report set and needs no separate file. Quick and Standard use their shorter closing instructions above. Replace placeholders with actual results. Use “none” where appropriate.

```markdown
### Audit handoff summary

- **Baselines** — [Primary and related revisions, deployment match]
- **Coverage** — [X of Y fully reviewed, limited, excluded, blocked and pending counts]
- **Reports** — [Inline headings or authorized file links]
- **Project execution and Git state** — [Actual actions, report writes and any deviations]
- **Top confirmed issues** — [IDs, severity, location and impact]
- **Conditional or disputed issues** — [Missing evidence and next measurement]
- **Independent review** — [Status, changed conclusions and remaining disagreements]
- **Resume from** — [Next file or unresolved decision]

### Human approval checklist

- [ ] Select findings for action and any additional reports needed.
- [ ] Approve or decline each structural proposal.
- [ ] Authorize specific isolated environment setup and verification cases.
- [ ] Authorize implementation separately after reviewing the evidence.
```
