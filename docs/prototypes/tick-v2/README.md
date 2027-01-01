# MaxPlanner timed gathering · prototype v2

An offline proposal for MaxPlanner 10.39.1 at 31fc1b4. The patch adds a script parameter group and a reusable per-bot decision controller. The included client is a replay. No server operations are sent. A compatible client is still required for live timed gathering.

## Parameters

MaxPlanner exports src/settings.js through settingsSchema in src/index.ts. In the public rs2b0t reference edf6543, BotPanel.ts displays a Parameters summary. Use Edit parameters while stopped to configure the script. ParamsModal.ts locks script settings while running. The actual installed build has not been checked.

| Key | Default | Effect |
| --- | --- | --- |
| enableTickManipulation | Off | Master control. Off leaves ordinary gathering in place. |
| tickMode | resources | Resources only, training only, both, or adaptive. |
| tickMinDeficit | 50 | Inclusive minimum outstanding units for resource jobs. This is a trial value. |
| tickWoodcutting | On | Allows the selected tree with Chop down. |
| tickFlyFishing | On | Allows Lure. |
| tickHarpoon | Off | Experimental separate follow-up. |
| tickCooking / tickDropping | Off | Offline inventory previews only. Neither is connected to a live skill. |

Subordinate controls use showIf on the master. Timing correction, cancellation, stock protection and fallback are mandatory. Adaptive allows either eligible job type only when the adapter reports at least three paired runs on this route and method with a higher timed rate. Compare banked units per hour including travel. The prototype has no automatic collector. With no samples use ordinary gathering. None of the values require entering a ping.

## Source layout and decisions

The patch includes all project edits. The src folder mirrors the new modules and proposed settings for standalone testing. Avoid copying it over a newer checkout.

- src/core/tickManipulation/controller.js owns the per-bot session, interrupt handling, ten-frame bound and three-eligible-pass cooldown after uncertain or unproductive writes.
- timing.js keeps six confirmation delays per bot, method and route. A fresh animation 1248 at tick F after a write at S gives F minus S minus one extra ticks. It uses the most frequent observation and breaks ties toward recent samples. No shared fleet estimate.
- eligibility.js snapshots skill report shortages and stock. inventory.js checks the two carrier slots. strategies/ contains woodcutting.js, fishing.js, cooking.js and dropping.js. The last two generate isolated previews only.
- clientAdapter.js checks for the proposed version 1 capability. replay.mjs supplies a fake implementation. The installed script API has no verified tickGatherPort.
- src/planner/audit.js captures the net skill plan alongside its stock snapshot. src/activities/skills/gatheringEconomy.js marks ordinary bulk jobs in pickBestGatherJob and asks the controller after target selection and peer checks. scripts/build-bundle.mjs orders the new modules. The scheduler remains responsible for starting and ending jobs.

Example — a goal of 500 with 40 banked and 10 carried produces a net need of 450. When total stock reaches 450, exactly 50 remain and the timed route still qualifies. At 451 it returns to ordinary gathering. Banking the same items changes no totals. Replanning replaces the snapshot. It never subtracts the full stock twice. The threshold switches methods and does not terminate a job.

Resource mode requires an identified bulk job and matching job quantity, skill shortage and wantedMap entry. A fresh plan is needed after activation. Missing or stale evidence, mixed demand, fleet reservations, urgent orders, prerequisites, food runs, cooked catches and unsupported methods preclude the timed route. Training has separate eligibility. No changes to shopping, quest handling or resource targets.

## Run offline with Node 24

From this directory run

    node --test check.mjs resources.mjs
    node measure.mjs

For the full integration fixture use a disposable clean copy of 31fc1b4. From its root run

    git apply --check /path/to/kit/maxplanner.patch
    git apply /path/to/kit/maxplanner.patch
    node /path/to/kit/integration.mjs .

The integration fixture runs the patched gathering methods using mocked imports and prepared jobs. It does not run the whole scheduler or exercise a real client. The 17 decision checks, 27 gathering cases and two distribution freshness checks passed. Both project bundles built. No full suite or live account tests were run.

## Costs and open work

| Local measurement | Baseline | Prototype |
| --- | ---: | ---: |
| Readable bundle bytes | 3,401,827 | 3,413,870 |
| Minified bundle bytes | 1,803,343 | 1,808,546 |
| One bot, microseconds | 0.147 | 0.459 |
| 30 sequential bots, microseconds per group | 3.647 | 15.591 |

The benchmark compares disabled and enabled helper calls on a four-frame training replay, median of seven samples after two warmups on Windows x64 with Node 24.24.0. It excludes planning snapshots, client work and real waits. See results.txt. The stock copy grows with the number of distinct items per participating bot. The proposed knife and plain log occupy up to two extra slots. A 26-item load falling to 24 implies roughly 8.3% more bank trips for equal output.

Over 600 simulated uninterrupted ticks with immediate next-tick confirmations, 200 four-operation batches cost 800 operations. Harpoon adds 200 follow-ups. The repeating extra delays 0,1,2,0 reduced woodcut and fly batches to 185. Harpoon missed its follow-up on batch three. These counts represent scheduling opportunities, not measured resources, XP or network packets. A real lease ends on progress or interruption.

Before live use, validate client and server revisions, animation IDs, recipe 8889, the precise target and gear, and a single atomic action budget. The port must guarantee exclusive ownership, a real 6-second timeout even with no frames, immediate cancellation, fencing of late results and fresh progress observations. A synchronous frame cannot enforce those guarantees by itself. Existing banking can deposit the knife and carrier. Missing gear selects normal gathering. No automatic buying or restocking is included.

Start with woodcutting. Compare matched time blocks including banking, interruption response, lost carriers and actual banked resources per hour. Stop on duplicate actions, wrong targets, lost items or delayed safety responses. Leave fishing and inventory automation experimental until separately validated.
