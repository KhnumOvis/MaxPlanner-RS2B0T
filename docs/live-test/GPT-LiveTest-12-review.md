# LiveTest 12 independent review · 1 January 2027

## Decision and scope

**Approve the XP catch correction. XP-01 is withdrawn from scope by Doughnut. No LiveTest 13 work is assigned.** The earlier request for review is complete. Live testing remains pending.

Standard static review of `ccd56379542f9ab95d5990fcc9cee518da7c1cfd` against LiveTest 11 (`a306610`) on `local/live-test`. Local recovery branch `local/live-test-12-ccd5637` preserves this exact source, tests and both built scripts. Keep it fixed. The reviewed branch is `local/live-test` in `G:\!GitHub Files\MaxPlanner-RS2B0T-LiveTest`.

See [the original reproduction](GPT-XP-drop.md) and Claude's `docs/live-test/CLAUDE-XP-drop.md` in the LiveTest checkout. Source and test paths below refer to that checkout at the reviewed revision.

The original full pack contained a Knife and 27 plain Logs, with the axe equipped. Only three logs had been credited to timed turns. LiveTest 12 tracks retained stock, so ordinary gains during eligible XP training can drop too. A clean run should drop 26, keep the Knife and one plain Log, then resume chopping without unloading at a bank. The previous marker was removed from timedChopping.js without changing the clock. The simulated cause is plausible. The original client run did not trace each log.

## Prioritized findings

### Historical observation only · XP-01 · Temporary interruptions can trigger banking or ordinary chopping

**Medium severity · High confidence in control flow · Confirmed in source · Live impact unverified.** The behaviour predates LiveTest 12.

- `src/core/tickManipulation/timedChopping.js:73–75,85–98` detects combat, a client watchdog hold or an Ent near the last target. Timed chopping can return false when interrupted.
- `src/activities/skills/dropCatch.js:156–180` also returns false when suspended before a drop. This can happen on the next turn of a partially completed drop cycle.
- `src/activities/skills/gatheringEconomy.js:344–359,362–418` interprets false as permission to continue. A full pack triggers a bank trip. With room, the routine can walk, look for a tree or issue an ordinary chop. The existing tree filter excludes nearby Ents but does not resolve combat or client control. Actual client intervention may prevent some actions.
- `tests/r54-drop-for-xp.mjs:146–150,170–178` expects bank trips in full-pack combat and Ent cases. `tests/live-xp-drop.mjs:103–108` checks the drop count during interruption and later recovery. It does not rule out intervening walks and ordinary clicks.

## Scope correction and validation

Doughnut withdrew the proposed interruption changes and associated tests. The observations above describe existing paths only. Combat, random events and Ent handling are outside the XP catch task. General bot, client and server responsibilities have not been verified. Leave existing handling unchanged. The original XP drop result is the only pending live check.

Claude reported ten new XP tests passing, plus related regressions, with three map checks skipped. The fixture substitutes tool acquisition and disables mesh in the primary XP scenario. GPT reviewed the source, test changes and bundle labels statically. Both bundles showed LiveTest 12 and source marker `6917c803e1d140c4`. GPT did not rerun tests or exercise the client. Doughnut's live check remains outstanding.
