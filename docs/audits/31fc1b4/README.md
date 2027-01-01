# Static audit and review request

MaxPlanner 10.39.1 · sanitized main at 31fc1b449535657bbb00dc45f3ffe996682e3c6f · private review only

**Review first** — A stalled delegate can prevent the scheduler from regaining control. An unchanging chat prompt can keep three activity paths inside the same step. Both are conditional risks. No live stall was observed or reproduced. The strongest evidence of incorrect results is in the offline checks, where two callbacks can finish successfully without making their advertised assertions.

## Coverage and limits

144/144 in-scope files processed, including 134 program or declaration files. I enumerated paths first, then read the full scoped texts. I used the standalone TypeScript parser and a separate isolated binding screen with module resolution disabled, indexed literal references and loop sites, and manually traced selected risks. This was not a manual proof of every branch. The screen cannot certify host behavior, computed targets, external content, cross-module types or every naming decision. No client or server source was needed to establish the local conditions. No live or simulated runs.

72 dedicated quest-related files and two generated bundles excluded. In mixed files the structural inventory includes all syntax, but quest behavior is outside review. Dependencies and Git internals were inventoried by directory. No project code, package commands, builds, tests, Git writes or sandbox setup. Only private Markdown reports and the requested handoff were written.

- [Manifest and per-file coverage](manifest.md)
- [Loop, callback and return inventory](control_flow.md)
- [Launch hooks, hierarchy and paths](audit_hierarchy_scan.md)
- [Names, constants and definitions](notation.md)
- [Compression candidates](audit_compression_violations.md)
- [Structural options and approval gates](proposals.md)

## Severity and confidence

Critical means demonstrated potential for catastrophic loss or a blocking state with no safe escape under established conditions. High means serious functional failure under a plausible condition. Medium means impaired reliability or misleading verification. Low means maintainability or minor operational friction. Informational records a constraint or option. Confidence applies to the mechanism, not its frequency. **No confirmed Critical finding.** No evidence supports calling any script historically nonfunctional.

ID | Severity | Finding | Evidence
---|---|---|---
H1 | High | Unsettled built-in can block all scheduling | Conditional on client promise
H2 | High | Three dialogue loops can monopolize a task | Conditional on persistent continue state
M1 | Medium | Watch can replace a stamped bundle with an unstamped one | Direct conflict between producer and check
M2 | Medium | Simulation stalls can hold the whole runner | Conditional on lack of progress
M3 | Medium | Two content checks can report success without checking | Direct callback exits
M4 | Medium | Source stamp alone cannot prove the bundle matches the build inputs | Direct coverage gap
L1 | Low | Formatting can silently bypass duplicate detection | Conditional on future source shape
L2 | Low | Shared dependency traversal assumes acyclic data | Conditional, no actual cycle identified
L3 | Low | Ambiguous names and compressed statements | Review candidates only
I1 | Informational | Environment and version constraints | See file register

## H1 · No final state for an unresponsive built-in

In src/delegates/builtins.js:298–314,326,401,504–529 a zero step timeout awaits the operation directly. The session limit is checked between calls. With a timeout, src/core/abiHelpers.js:498–505 sets done only on settlement. After closing modals and waiting another ten seconds, the runner retains the pending step. The bank sort at builtins.js:706–714 requests 20 seconds. src/MaxPlanner.js:378–394 delays two ticks and returns indefinitely while that step is pending. This bypasses src/core/scheduler.js:6–18 including the watchdog and Skip. The default path can also remain inside the original await.

**Preserve exclusive control.** An old delegate may still act. Never clear the guard just to let another job start. Ask whether the host guarantees cancellation or settlement. If it does not, specify a bounded escalation to an explicit stopped state with user guidance, keeping exclusivity until safe teardown. Check late completion, errors and exactly-once cleanup. Persistent nonsettlement is a hypothesis, not evidence of a client defect.

## H2 · Dialogue waits have no progress bound

src/activities/skills/agility.js:170–176 and 727–735, src/activities/utilities/lootAndSkilling.js:904–911. The initial 4.5 or 5 second wait ends before the while loop. Each iteration sends Continue and waits two ticks. If a rejected action leaves canContinue true, neither elapsed time nor unchanged state ends the loop. Tick delays yield to the host but do not return control to the scheduler. The walk interruption hook in src/core/scheduler.js:18–25 does not bound a dialogue.

Prefer a finite page budget and a no-progress outcome that yields to the scheduler without claiming the gate or ladder succeeded. Check whether src/core/abiHelpers.js:8 onward can preserve continuation-only behavior. Do not select options or change access checks. A cap alone will not release an individual host call that never settles.

## M1 · Watch and release outputs collide

package.json:10–15 sends watch output to dist/maxplanner.js. The regular producer adds a source marker at scripts/build-bundle.mjs:213–222. The watch command invokes the bundler directly without that step. tests/r45-dist-current.mjs:6–11 requires the marker. A successful watch write can therefore fail the artifact contract even for unchanged source. Use an isolated development output or the same stamped producer. Keep both release paths stable. No claim about the current checked-in bytes.

## M2 · Test deadlines depend on the code being tested

tests/phase01.mjs:716–719,726–737 bounds the first and last phases but waits for simulated death without an iteration cap. Death requires a clock advance. A bot loop that resolves without advancing time leaves that condition false forever. The same clock dependency appears at :583–588 and tests/r46-round-endings.mjs:6–11,80–89. Compare tests/r48-haul.mjs:44, which advances time independently. tests/phase4-planner.mjs:18 has no exit if the target is unreachable. No current failing fixture established.

scripts/check-all.mjs:27–31 uses synchronous children with no timeout. Add a separate iteration budget with last state and clock diagnostics, plus an outer process deadline for a never-resolving iteration. Avoid changing the simulated clock merely to force a passing result. No full-suite execution proposed.

## M3 · Missing evidence counts as success

tests/r15-qm-shops.mjs:23–29 and tests/r17-amulet-order.mjs:60–65 return normally if CONTENT_ROOT is absent. Even when configured, directory enumeration or reading magic.if can fail and be swallowed. A normal return from these test callbacks reports success with no server assertion. The runner message at scripts/check-all.mjs:13–14 covers trade simulations only. Use explicit skip reporting when unconfigured as in tests/r40-shop-trip.mjs:156. Surface failures when a user intentionally configured an unreadable tree. Keep optional checks offline.

## M4 · Freshness check has a narrower scope than its name

scripts/source-hash.mjs:6–12 covers source JS/TS and the API shim. scripts/build-bundle.mjs:6–141,149–172,210–222 and scripts/build-min.mjs:6–13 also influence output but are outside those inputs. tests/r45-dist-current.mjs:6–11 compares version and marker only. A producer-only change or a changed body with the old marker can evade detection. package.json:13 and scripts/check-all.mjs:18–22 rebuild the readable output only. The latter writes before checking, so it cannot establish that the original readable file was current. Consider comparing both outputs from an isolated reproducible build with untouched originals. Record tool versions and line-ending policy. This is a verification gap, not a finding that either current file is stale.

## L1–L3 and I1

- **L1.** scripts/build-bundle.mjs:182–205 recognizes imports, assignment and method headers by text layout. A missing body match continues silently. A changed indentation, shorthand or mixin form can remove coverage. Validate expected mixins and report unmatched forms before formatting. No duplicate established.
- **L2.** src/services/unlockPath.js:41–47 records completion after descending. A cycle could revisit an active ancestor before either completed list contains it. Only the shared traversal was assessed. No catalog review or quest work. Ask whether an upstream acyclicity guarantee exists before considering any future change.
- **L3.** Start with the misleading acceptSucceededFor state and packed virtual waits in the linked reports. A timeout is not settlement. Avoid blanket renaming or formatting.
- **I1.** packages/rs2b0t-api/index.js:3–11 requires a host ABI or compatible double. tsconfig.json:10–14 does not enable JS semantic checking. The type-only ./types.js export in src/index.ts:7–27 resolves to types.ts under bundler conventions. No missing JS file inferred.

## Audit hand-off summary

All 144 scoped files processed. Six companion reports linked above. Zero project executions, commits or pushes. Claude should independently reproduce or refute H1/H2 by inspection and check the M1–M4 contracts. The user has not authorized changes or sandbox tests. See [approval checklist](proposals.md#approval-checklist).
