# Structural proposals for independent review

MaxPlanner 10.39.1 · 31fc1b4 · options only

Prefer resolving the evidence questions first. No broad file move is justified by this audit. These are independent options, each requiring a separate decision.

## 1. Consolidate continuation-only dialogue handling

Move the common retry policy at src/activities/skills/agility.js:172–175,730–733 and src/activities/utilities/lootAndSkilling.js:906–909 into src/core/abiHelpers.js alongside driveChatDialog. A narrow helper or existing bounded mode should own only page progression. This makes the three handlers yield consistently.

Preserve the public activity methods, the current two-tick cadence, gate and ladder position checks, Brimhaven payment state, stop propagation, and the distinction between exhaustion and arrival. Keep the original general helper defaults, avoid a new dependency back to activities, and preserve named imports and bundle initialization order. No changes to quest handlers.

## 2. Separate delegate lifetime decisions from host actions

First isolate a pure decision function within src/delegates/builtins.js:298–314. Consider src/delegates/stepPolicy.js only if both that function and src/MaxPlanner.js:378–394 need it. One policy would distinguish active, overdue, safely settled and operator intervention. Keep all host calls, modal teardown and runner guards in the existing owner.

Maintain the same pending step identity, one owner for runner interception, no overlapping job, exactly one completion notification, current exception propagation and explicit handling of late settlement. Do not infer cancellation from elapsed time. A new file must be included before consumers in scripts/build-bundle.mjs ORDER and imported normally by source modules. Block implementation until the owner clarifies safe host teardown.

## 3. Consolidate optional server fixture policy

Extract the environment decision from tests/r15-qm-shops.mjs:23–29 and tests/r17-amulet-order.mjs:60–65 into a small tests/fixtures/content-root.mjs helper if more checks adopt it. Leave assertions and file formats local. A two-site inline fix may be sufficient.

No automatic discovery as an r-numbered test, no module-load reads before a skip, no network access, no change to CONTENT_ROOT, preserve platform path support, and distinguish optional absence from a configured read error. Keep the helper outside src and both bundles.

## 4. Separate development output from release verification

Route package.json:11 to a development-only output and keep canonical production paths owned by scripts/build-bundle.mjs and scripts/build-min.mjs. Consider moving the artifact comparison into a read-only pre-build check independent of scripts/check-all.mjs. This prevents the check from overwriting evidence.

Preserve both release filenames, default export, ABI checks, module order, version strings, normalized line endings, Bun version and argument handling. Keep tests/r45-dist-current.mjs usable without Bun for its existing marker check. Do not silently change where live testers find the release.

## Future verification, only after approval

Use a fresh, isolated temporary sandbox outside every repository. Use copied fixtures, no live accounts, no networking, and untouched reference artifacts. Do not use the broad runner or quest scenarios. No sandbox was created.

- H1 — Simulate a step that resolves, rejects, resolves after grace, or stays pending. Verify teardown count and that no second actor starts while the first can still act.
- H2 — Simulate a persistent prompt, a normal multipage gate, and a prompt replaced by options. Verify scheduler return, no unintended choice and no premature payment flag.
- M1/M4/L1 — Compare unchanged source, watch output, producer-only changes and a reformatted synthetic mixin. Keep the reference copy untouched. Check each verification failure explicitly.
- M2 — Use a synthetic stalled clock and a never-settling stub with an external timeout. Require actionable failures.
- M3 — Compare unset, unreadable, malformed and valid synthetic content trees. Expect skip, failure, failure and assertion-backed success.

## Approval checklist

- [ ] Claude records an independent verdict per ID with file and line evidence.
- [ ] Doughnut selects which findings, if any, warrant proposed fixes.
- [ ] Approve each split or consolidation separately before editing.
- [ ] Authorize an isolated sandbox and the specific focused cases before execution.
- [ ] Keep all notes private. No publication or repository integration is part of this audit.
