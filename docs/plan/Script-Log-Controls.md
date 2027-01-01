# MaxPlanner script log — feasibility and implementation brief

31 December 2026 · New local task from the contributor · Claude implements, Codex reviews

Start with the display and dialogue handling. Prototype input separately before enabling commands. This work does not reopen the archived phases. Leave quests, quest selection and progression untouched. No publication requested.

## What the screenshot asks for

Use the whole highlighted bottom-left panel. Green marks its extent. Draw a distinct **MaxPlanner v{version}** heading, then **Back | Pause / Resume | Skip** before any status lines. Use original styling and MaxPlanner data. Keep mode, route, task, progress and useful next actions readable. The reference image supplies layout only.

**Geometry.** In `src/ui/overlay.js` the 479 × 96 inset starts at (17,357). On the 765 × 503 client, try (0,338), 516 × 165 as the outer target, then check against the actual client at normal and scaled sizes. The bottom strip includes real chat controls. Keep the same footprint while moving their visibility/access to a temporary “Show chat” affordance or equivalent. Do not let an opaque area trigger invisible settings. Provide a way back outside the native click targets. Preserve the existing top placement option.

**Rendering.** In `src/MaxPlanner.js:onPaint`, split the existing title into version and status using MAXPLANNER_VERSION. Keep rendering pure, share layout rectangles with hit testing and save/restore clipping. Preserve XP sampling and the delegate’s paint ownership. Check the early delegate return explicitly. Avoid double painting. Preserve the existing full overlay and its status text.

**NPC dialogue.** Hide the entire chat panel and release all its input immediately when ChatDialog.isOpen() is true. This also covers non-NPC chat modals such as make menus. Include continue/options transitions and delay restoration briefly across page gaps. Restore the exact prior bounds, placement, manual visibility and pause state. Never click, advance or alter dialogue. If only the top view is active, leave chat clear. Verify a delegate cannot paint over dialogue before promising coverage there.

## Input feasibility — prove before wiring

MaxPlanner main was checked at `68b89c2`. The owner's client ZIP was unavailable. Static comparison used [public client edf6543](https://github.com/rs2b2t/rs2b0t/tree/edf6543d3556507b4806ee57638a7fc3a9513743). Installed client equivalence and live clicks remain unverified.

- `packages/rs2b0t-api/index.d.ts` exposes onPaint and lifecycle pause hooks, with no documented button input. Client `src/bot/panel/Overlay.ts` clears each frame. `src/bot/api/ui/dialogue/ChatDialog.ts` reads the active chat modal. `src/client/shell/Client.ts` draws the chat frame and bottom controls.
- `public-bot/bot.html` sets pointer-events to none on #overlay. The built-in ClimbingBootsSherpaPaint example attaches to ctx.canvas, so its presence alone does not prove clicks work. `src/client/shell/GameShell.ts` consumes pointer and mouse input on the game canvas. Direct DOM access is outside the documented bot API. Verify the loaded script environment and permitted input path. Avoid global input capture or changing the client.
- Prototype with counters only. Map screen coordinates through the canvas bounding rectangle. One gesture must produce exactly one command and zero game actions. Ignore stale hits, release listeners on stop/restart and disable interception while hidden. If reliable input cannot be demonstrated, keep the display changes, omit inert controls and report the client dependency before enabling full coverage of native controls.

## Proposed task semantics

The scheduler chooses work dynamically. `src/core/runtime.js:upcomingActions` generates descriptions, not a reversible queue. Inspect `src/core/scheduler.js`, `src/planner/snapshot.js` and `src/planner/skills/taskManager.js`. Keep history separate from Quartermaster suspension. Enqueue commands against the current task instance, revalidate at a safe loop boundary and discard stale commands. Never mutate jobs from paint or pointer handlers.

| Control | Proposed behavior |
| --- | --- |
| Back | Retry the previous eligible unfinished task from current game state. Keep a bounded session history of task identities and goals. Recheck prerequisites. Disable with a reason if none is eligible. Never undo game actions. |
| Pause / Resume | Hold ordinary task execution at the next safe boundary. Show pending while an action settles. Preserve progress, safety, connection maintenance and watchdog health. Prevent idle selection or background work from replacing the task. Resume after revalidation. |
| Skip | Leave the current task regardless of partial progress. Release its claims safely, preserve earned progress and exclude it from the next selection. Never mark it completed. If no alternative exists, show that and wait for a new choice or changed eligibility. |

Begin with interruptible non-quest tasks. Disable commands during quest execution, unsafe combat, active trades, committed deliveries, unresolved delegate calls or other unsafe transitions. Do not force cancel an in-flight action. Verify every scheduler path that can start work while paused.

## Evidence for review

Test drawing order, clipping, version changes, scaled hit boxes, dialogue and multi-page gaps, manual hide/restore, repeated starts, click-through and duplicate events. Exercise Back with empty and stale history, Skip at partial progress and with no alternative, pause during a long action, watchdog timing and mandatory safety work. Report unsupported modes. Run targeted offline tests and both builds in an isolated checkout. Record any untested client behavior separately.

Use a clean local feature worktree from the verified owner revision, checking for upstream drift first. The development checkout already contains staged private material. Leave its index intact. Keep notes private and label builds by commit because the existing minified artifact differs from source ([issue #15](https://github.com/KhnumOvis/MaxPlanner-RS2B0T/issues/15)).