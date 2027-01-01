# MaxPlanner phased plan archive

**Closed 31 December 2026 · Private development record · No active assignments**

We ended this workstream after Phase D. The project owner requested that we stop quest work. We also retired the remaining plan because the owner’s ongoing changes overtook its assumptions. For example, Phase E excluded peer shopping. At the owner sync (`68b89c2`), the Quartermaster could already delegate purchases to eligible peers. Applying the old plan could undo that behavior.

Earlier approvals, checklists and proposed next steps are historical. This archive supersedes the December 30 instruction to start Phase E. Any future contribution would need a new scope agreed with the owner and a fresh review of the source.

## Phase record

| Phase | Priority | Status at closure | Scope and outcome |
| --- | --- | --- | --- |
| A | P0 | Offline baseline recorded | Documented quest requirements, trade scenarios and memory observations. Follow-up fixes reached 10.38.1. |
| A.1 | P0 | Review completed | Mapped Quartermaster duties and reviewed supply handling. Follow-up work through 10.38.7 included equipment, orders and boat fares. |
| B | P0 | B1–B3 completed, B4 parked | Connected step-specific supply requests to the Quartermaster and tightened trade records and interruption safeguards through 10.38.11. Both gang quests stayed outside the completed scope. |
| C | P0 | Core work reviewed | Covered combat readiness, missing supplies, training gear and pipe queues. Follow-up fixes reached 10.38.17. Wilderness walking remained blocked at that checkpoint. |
| D | P1 | Offline review completed | Verified delivery timing, safe meeting banks, crossings, floor-specific holds and departure replies through 10.38.21. |
| E | P1 | Retired after authorization | No completed Phase E milestone recorded. Proposals covered replenishment with three to five workers, crafting before purchases, scarce resource claims and staggered starts. Four-hour worker rotation remained separate. |
| F | P3 | Retired at planning stage | Proposed comparing Normal and Alternative routes, extending teleport checks and measuring excess waits while preserving user preferences. |

The separate [file reorganization](../plan/MaxPlanner-Path-Map.csv) covered 38 moves at 10.38.17. The proposed larger module splits stayed on hold. Parked items closed with this plan without becoming follow-up assignments.

## Last verified checkpoint

- Claude implemented the changes. Codex independently reviewed them. The [final Phase D review](../reviews/Phase-D-10.38.21.md) recorded 342 project tests, 14 review probes and 331 trade cases passing offline. Both bundles reproduced exactly at that checkpoint. No live client validation was performed.
- Development build `bb20f9b` and review record `4a6bc95` remain in local history. The sanitized build `252b94b` was submitted in [PR #1](https://github.com/KhnumOvis/MaxPlanner-RS2B0T/pull/1). These results apply to that build only.
- The later owner snapshot also displayed 10.38.21. [Issue #15](https://github.com/KhnumOvis/MaxPlanner-RS2B0T/issues/15) records the differing distribution files. Commit IDs distinguish the snapshots.

## Historical source documents

The original plan and later amendments follow verbatim. Their instructions expired when this workstream closed. See also [deferred findings](../plan/Deferred-findings.md) and the [handoff history](../../handoff.md).

### Priority-plan.md

~~~~markdown
# MaxPlanner | Trade reliability, quest safety and fleet coordination

**Planning draft · 28 December 2026 · No implementation authorized**

Wait for the owner’s updated project, bundle and handoff before editing. Use this as the replacement work order once the owner approves it. The letters below give execution order without continuing the retired numbering. The owner’s test findings set the priorities. Earlier code supplies leads, and the precise causes of recurring trade failures remain unconfirmed.

| Order | Priority | Outcome required before advancing |
|---|---|---|
| A | P0 | Reproduce failures offline, measure memory and document every quest’s requirements |
| A.1 | P0 | Map QM responsibilities and propose small, testable changes |
| B | P0 | Connect quest steps to QM requests, protect active quests and verify QM-only trades |
| C | P0 | Verify quest and training combat supplies and recover stalled pipe queues |
| D | P1 | Deliver promptly and regroup safely on either side of the mountain |
| E | P1 | Replenish stock and spread peers across tasks and resources |
| F | P3 | Expand route choices and tune action pacing after reliability is measured |

## Standing rules

- QM means Quartermaster. Use QM consistently in new documentation, logs and code. Preserve existing public names, saved settings, packet fields and storage keys unless a compatible migration is tested.
- Target rev289 and the owner’s supplied client. Earlier files use `rs2b0t` and `@rs2b0t/api`. Treat `rs2b2t` in the notes as a likely spelling discrepancy and verify the actual server identifier on intake. Follow the project’s code style. Preserve quest gates, travel limits, item reserves and owner-only trading.
- A peer may trade only with its designated QM. A QM may trade with its authorized peers. No direct peer trades, even when no QM is assigned. Peers may share observations. If Phase A requires QM-only orders, peer messages cannot assign work or change shared orders.
- While a QM is selected or assigned, peers rely on it for supplies. A missed heartbeat, timeout, unreachable bank or shortage does not clear assignment. Only a confirmed unassigned state restores independent sourcing. QM-directed gathering is allowed. Keep survival actions and required quest interactions available.
- No fleet-wide pause by default. No release, live-account testing or activation of gated quests under this planning request.

## A · Establish the baseline and audit quest requirements

1. Confirm that the next archive, standalone bundle, current handoff and supplied client belong together. Check that retired instructions, scheduled work, configuration and indirect calls are gone. Distinguish old scheduling from working functions reused below. Report any remaining references separately.
2. Capture one failed transfer in each direction where evidence exists. Record transaction ID, assigned QM, world, roles, quest state, readiness, intended items, both trade screens, inventory changes by tick and the final retry or cancellation. If evidence is incomplete, reproduce in simulation and label assumptions.
3. Measure retained state under normal load and the configured fleet maximum. Identify what lives in memory, browser storage or files. Measure serialized bytes, peak queue depth, oldest entry, expiry, cleanup after restart, dropped requests and duplicate handling. Compare staggered requests with a bounded pause of consenting idle peers. Escalate a proposed global halt to the owner only if measurements demonstrate a need.

### Quest requirements and missing supplies

Build a matrix for every quest in the updated catalog, including gated quests. Record each stage where requirements change. Mark noncombat stages explicitly and distinguish server requirements from planner safety choices. Start with reported failures and high-risk fights.

| Record for each stage | Questions to answer |
|---|---|
| Entry and progression | Which prerequisites, journal evidence and triggers start the stage? What confirms completion? |
| Required loadout | Which items, weapons, protective gear, ammunition, runes, food and potions are mandatory? In what quantities and slots? Which substitutes or restrictions apply? |
| Combat and recovery | How dangerous is the encounter? When should the peer retreat, restock or resume after death, disconnect or interruption? |
| Supply ownership | What is equipped, carried, banked, reserved or in transit? What may the QM supply? Which quest items must the peer obtain itself? |
| Evidence | Which rev289 definition, quest handler, test or observation supports the rule? Flag unknowns and record the last safe resupply point. |

For each reported shortage, trace one example from stage selection through requirement calculation, peer publication, QM receipt, reservation, delivery, withdrawal, equipment and final combat entry. Identify the first point where expected and actual quantities diverge. Capture a failing test where possible. Preserve uncertainty when a live trace is missing.

Earlier code defaulted to `optionalFood = 16` and `minFood = 0` in `questPrepCombatAtBank()`. Check each caller and any alternate path into a fight. A desired quantity does not enforce a minimum. Verify legitimate zero-food or equipment-restricted encounters individually before changing defaults.

### Decision before Phase B · QM-only orders

If memory limits or concurrent writes cause active orders to be overwritten, split across inconsistent records or lost, require **QM-only orders** while a QM is assigned. Record the observed failure, the load that triggered it and whether centralized control resolves it. Measure memory fragmentation separately from conflicting records. Centralizing orders alone cannot prevent storage exhaustion or total data loss.

- Only the designated QM may issue, change, cancel or reassign orders and write the authoritative order record. This includes gathering, node assignments, queues and dispatch. Peers may report status, acknowledge completion or decline unsafe work. Local survival and quest protections always take precedence.
- Give each order a unique ID and increasing revision. Reject stale or duplicate instructions. Limit retained history and protect unresolved records from eviction. If storage fills, pause new dispatch and alert the owner before overwriting active work.
- Keep a verified recovery copy separate from working memory. If the QM disconnects, peers pause new assignments and retain their last confirmed progress. On restart or reassignment, reconcile outstanding orders with peer acknowledgments before dispatch resumes. If recovery fails, flag the gap and hold uncertain work for review.

**Recovery test.** At maximum fleet size, simulate simultaneous updates, full storage, delayed messages, QM restart and loss of the primary record. Verify that every accepted order is accounted for exactly once, stale orders cannot replace newer ones and peers never accept commands from one another in this mode.

**Pass when** the team can distinguish an unavailable peer, an interrupted audit, an expired request and an ambiguous trade. Preserve a reproducible baseline for the next phases.

## A.1 · Review the script from the QM’s perspective

Complete the matrix and the memory assessment before proposing structural changes. Trace a peer’s missing item through the current modules. Identify who owns each decision, which state changes hands, and where two paths can duplicate, drop or overwrite work.

| Responsibility | Decision to isolate |
|---|---|
| Coordination | Which request goes next and when should it wait? |
| Inventory | What stock remains after reservations and pending deliveries? |
| Quest integration | What does this peer need for its confirmed stage? |
| Production | Can the QM craft, buy, gather or assign the shortage? |
| Dispatch | Who can safely collect or deliver it, and where? |
| Trading | Did the agreed items change hands exactly once? |
| Memory | Which records must survive expiry, restart or reassignment? |
| Communication | Which requests, acknowledgments and updates are still current? |

Reuse existing functions where responsibilities are already clear. Split only logic with demonstrated overlap, conflicting writes or untestable branches. For each proposed change, identify its current files, input, output, state owner, dependency, regression test and rollback. Separate behavior-preserving moves from bug fixes. Avoid requiring eight new modules.

**Pass when** every catalog quest is accounted for, the team can explain a successful and a failed supply request end to end, and each proposed change can be tested and reverted independently. Flag any unresolved ownership or memory risks before Phase B.

## B · Connect quest steps to QM supply and protect trades

### Quest-step communication

1. The peer reports the quest ID, confirmed stage, upcoming objective, required quantities, missing quantities, urgency and safe handoff point. Include a request ID and revision. Update only when relevant state changes to limit memory use.
2. The QM acknowledges the current revision, reserves available stock once and reports outstanding shortages, the next action and an estimated pickup time when known. Distinguish acknowledgment from readiness to collect.
3. The peer waits safely or performs permitted work that preserves quest progress. A supply request grants no permission to interrupt a quest. Under QM-only orders, peers report needs and the designated QM issues assignments.
4. Once the bundle is ready, follow Phase D’s notification and staging rules. Recheck the current quest stage before handoff. The peer confirms receipt, verifies its actual loadout under Phase C and reports readiness or a remaining shortfall.
5. On stage change, death, completion or cancellation, supersede stale requests and release unused reservations. Reconcile any transfer already in progress before releasing its stock. On reconnect, resume from the latest acknowledged revision without duplicating fulfillment.

**Test the exchange** with a repeated request, two peers competing for the last item, partial fulfillment, a stale ready message after a stage change and a QM restart during handoff. Require accurate reservations and no progression from a delivery acknowledgment alone.

### Trade and interruption safeguards

1. **Readiness first.** Extend the existing “are you free?” exchange to startup sync, scheduled audits, recovery scans and dispatch. Require a fresh answer matching the request. Recheck immediately before acting. Defer on timeout, combat, dialogue, low health or active quest work, including beside a bank. Queue one deferred audit per peer. A quest-requested fare delivery must never authorize an unrelated audit.
2. **Enforce roles at every entry point.** Check initiation, incoming requests, both acceptance screens, retries and partner quests. Shield of Arrav and Heroes’ Quest previously used direct partner exchanges. Keep their coordination intact. Hold before an irreversible step if completion requires a forbidden trade. Verify whether the QM can legally serve as the required partner for each role and item before proposing a route. Never assume an intermediary can transfer quest items.
3. **Complete valid trades both ways.** Match the assigned party, world, current transaction, agreed quantities and item forms. Accept every valid exchange when ready. Recheck after an offer changes. Count delivery once after consistent inventory evidence. On uncertain settlement, retain the pending record and reconcile at the next safe opportunity before retrying. Never duplicate a withdrawal or silently drop a request.
4. **Enforce dependency during recovery.** Review every timeout, cancellation, shop, pickup and planner fallback. Keep the request pending with a visible reason, bounded retries and an alert for prolonged outages. Allow safe unrelated work. Reconcile outstanding transactions before reassignment or independent sourcing.

**Pass when** simulations cover both directions, a full pack, changed or partial offers, stale replies, wrong party, peer-only attempts, disconnects, duplicate messages, delayed updates and restart after confirmation. Require zero unauthorized trades, double credits, forced quest audits or independent sourcing under assignment. Track valid requests that never finish as failures.

## C · Verify quest and training combat readiness and prevent stalls

- **Quest combat.** Apply Phase A’s stage rules before the last safe departure and again before starting a fight. Verify equipped slots, usable supplies, minimum quantities, protected quest items and return or escape resources. Respect forced loadouts and prohibited gear. If combat starts automatically, check before the triggering dialogue, crossing or interaction.
- **Recovery.** On a shortfall, hold at a safe point or retreat if necessary. Report the exact deficit through Phase B, preserving progress. After death, gear loss, restart or a revised objective, rebuild requirements from the current journal and inventory before re-entry.
- **Quest acceptance tests.** Cover a complete kit, one missing mandatory item, failed equip, bank-only stock, depleted ammunition, an allowed substitute and a restricted fight. Require every supported encounter to respect its own minimums without trapping legitimate exceptions.

- **Combat readiness.** Before entering training, withdraw and equip the required gear. Verify actual slots, weapon compatibility, ammunition or runes, food and reserved quest items. On a failed equip or missing item, stay safe and request supplies under the current assignment rules.
- **Gnome Agility Course pipe.** Queue by world, obstacle and plane. Peers signal arrival and release after confirmed exit. Expire abandoned turns, recover after a failed crossing and allow solo use. A nearby uncoordinated player must not freeze the queue.

**Pass when** missing gear never starts combat and simultaneous arrivals, failed crossings, logout and restart all allow waiting peers to progress without repeated clicks or starvation.

## D · Make handoffs prompt and safe

- Send one pickup-ready notification as soon as the complete requested quest or milestone bundle is verified and reserved. Acknowledge, deduplicate and retry missed notifications. A busy peer can acknowledge receipt of the message while deferring travel. Recheck stock and readiness on collection.
- Establish exactly two fixed staging points for audits and deliveries divided by White Wolf Mountain. First test **Falador East bank** for the east and **Seers’ Village bank** for the west. These are candidates from the earlier bank list. Validate bank access, approach paths, nearby hazards and escape routes with fresh and established accounts before fixing the coordinates.
- Keep the peer on its accessible side. Never force a crossing to satisfy an audit. Defer island, locked-route or unsafe cases until a permitted route exists. Verify travel supplies and preserve return fare. Check teleport jewelry charges and rune availability before committing to a route, then confirm actual arrival.

**Pass when** each ready bundle triggers one actionable request, busy peers retain their reservation under a bounded renewal policy, and both groups can regroup before and after tunnel access without an unsafe crossing.

## E · Manage demand and contention

- **Low stock.** Track usable essence, coal, logs and GP after reservations and goods in transit. Start with up to three available peers and expand to five total if demand remains. This proposed fleet-wide cap prevents overlapping requests from summoning everyone. Assign quantities, acknowledge jobs, reclaim expired work and stop at the refill target. Use permitted earning activities for GP.
- **Craft first.** For gear the QM can make, verify levels, materials, tools and facilities before spending GP or collecting finished items. Reserve inputs once. If crafting is infeasible, log why and compare permitted shop and ground sources.
- **Scarce nodes.** Extend existing site claims to individual mithril and adamantite rocks when demand exceeds supply. Include world, plane, resource and coordinate in matching. Release depleted or abandoned claims. Redirect overflow to permitted work.
- **Fresh accounts.** Stagger identical starts and split eligible peers across skilling and questing while respecting prerequisites. Ensure deferred peers get another turn.

**Pass when** parallel shortages respect the cap, stock is counted once, crafting wins when feasible, and a fresh cohort spreads out and recovers from disconnects.

## F · Refine training and utility

- Compare Normal and Alternative routes separately for skilling and combat. Preserve player preference, skill requirements, combat readiness and safe fallbacks. Record XP, supplies spent, idle time, failed trips and deaths under comparable conditions.
- Extend the teleport checks from D to all relevant activities. Cover missing runes, depleted jewelry, unavailable destinations and failed casts.
- Tune pacing by measuring when each action actually finishes. Replace proven excess waits incrementally. Preserve stop handling, dialogue delays, cooldowns and settlement checks. Reject changes that increase duplicate actions, missed outcomes or stalls.

## Earlier source evidence and verification

Compared against the December 27, 20:10 LA handoff and matching project archive. Recheck these leads after intake.

| Earlier code | Why it matters |
|---|---|
| `src/mesh/mesh.js` and `src/mesh/quartermaster/meshQuartermaster.js` | Existing readiness messages and mid-quest checks. The bank proximity rule can classify an active quest as interruptible within eight tiles. The earlier outbox held 32 entries for 45 seconds, supply digests expired after 150 seconds and bank cache after 600 seconds. These are configured values, not measured capacity. |
| `meshTransfer.js` and `qmDelivery.js` | Existing settlement checks and timeout paths that indicate self-sourcing. Trace actual planner behavior. The earlier 12-tick settlement window needs live evidence. |
| `questPartner.js`, `shieldofarrav.js`, `heroquest.js` | Both quests call the partner trade helper. Update partner tests for the owner’s hard rule. |
| `qmProduction.js` and `sharedSites.js` | Reuse existing production assignments, pickup work and site claims. Earlier site keys used kind and x/z, omitting plane. |
| `combatCannon.js`, `agility.js`, `navigation.js`, `settings.js` | Inspect existing equipment, obstacle, travel and route choices before adding new logic. |

After implementation approval, isolate each change for rollback. Run the relevant settlement, navigation, shared-site, partner, trade and production suites plus new failure cases. Rebuild and check both bundles. Separate simulation results from authorized live observations. Update the existing handoff with changed files, evidence, unresolved risks and the next action. If a regression appears, revert the isolated change and keep unsafe trading disabled.

~~~~


### Phase-C-order-and-changes-to-D-E-F.md

~~~~markdown
# MaxPlanner · Phase C work order for Claude

30 December 2026 · 10.38.11 · P0 · **Planning only. Wait for the owner’s start signal.**

Read the current handoff.md, PROJECT_RULES.md, docs/note-to-gpt-next-phase.md and this order. This supplements MaxPlanner_Priority_Plan.md §§ C–F. The 08:07 owner decision supersedes the B11 trial recommendation and earlier live checkpoints. The owner does not control the server or assign activities. Finish the agreed list before requesting any live testing. No deployment, real accounts, forced activity mix or storage clearing.

## Baseline and limits

The latest archive passed integrity checks. Both standalone notes match their archive copies. The source tree is unchanged from the reviewed 10.38.11. Archive SHA-256 is 186be405b96b6f7be722c983a0e36aaec7a985dc7d985bdc23556801b0cc2532. The priority plan was a separate workspace file. Use this order with the archive. Recheck the base if it changes.

A and A.1 are reviewed. Carry their unresolved quantities and last safe banks into C. B1–B3 are implemented and the tested B3 storage cases are closed. Preserve the designated QM, peer-local activity selection, bank and trade safeguards, protected stock, independent-mode rules and emergency actions. An assigned peer never shops, even on an order. The mesh-off exception for a peer that never had a QM stands. Keep Shield of Arrav and Heroes’ Quest enabled and unchanged. B4 and both deferred findings remain parked.

The following are targeted static findings and proposed tests. No failing runtime case is claimed here. After authorization, run the smallest test first on unchanged code. Save the expected and observed results. If it already passes, keep the regression and skip the edit. If the rule is unknown, document the uncertainty before changing behavior. Do not invent a failure to justify a rewrite.

**Evidence methods.** Offline means deterministic tests against actual modules with controlled inventory, equipment, journal and clock. Simulation means multiple isolated peers with replayable messages, delays and restarts. Local means Claude’s private, disposable rev289 bench only, with matching Content a922d42 and the supplied rs2b0t client. Use it for movement, dialogue and actual item transitions that mocks cannot prove. Record the revisions and time scale. If unavailable, label the specific check unverified. No owner trial substitutes for it.

## C1 · Identify uncovered encounters and verify minimums

**Gap.** A syntax scan found 42 calls to questPrepCombatAtBank. Forty specify minFood. The other two already check food locally. Dragon Slayer’s Elvarg preparation checks eight at dragonslayer.js:644–652. Temple of Ikov checks five plus bow and pendant at ikov.js:369–377. Those are current script choices, not universal server requirements. The helper default of zero is insufficient evidence of a bug. Some fights bypass this helper, including the Lost City fight. A call count cannot establish stage coverage.

**First test · offline.** Compare the existing Phase A evidence with current journal branches, direct attacks, scripted spawns and dialogue or crossing triggers. Start with Elvarg, Ikov and Lost City. Fail the coverage check for an unclassified trigger or a missing safe-departure checkpoint. Follow calls across modules, including shared helpers. Exclude parked quests from edits.

**Work and exit.** Use src/quests/{helpers,dragonslayer,ikov,lostcity,legendsCommon,safespot,f2pQuick}.js as starting points, then the other reachable quest modules. For every supported encounter record stage, last reachable safe bank or alternative, trigger, worn slots, usable carried quantities, alternatives, forbidden items, exit supplies, failure route and evidence. Separate server rules from planner margins. Mark genuinely inapplicable fields explicitly. Do not count unresolved rows as verified. Return only changed or missing rows plus coverage totals. **Rollback** removes only the new coverage fixture or documentation.

## C2 · Check the actual loadout before departure and commitment

**Gap.** In src/quests/helpers.js:664–694 the generic weapon check depends on food and other flags. Forced slots, special ammunition and scripted encounters need verification in their own paths. Existing checks and the second packing pass should stay intact.

**First test · offline.** Simulate successful withdrawal followed by a failed equip. Then repeat with a correct bank departure and remove a critical item before the trigger. Assert no premature departure, attack, trigger dialogue or crossing. Run positive controls with valid substitutes, forced equipment and legitimate restricted or unarmed stages.

**Work and exit.** Extend tests/r8-quest-safety.mjs and only the affected quest paths from C1. Verify actual worn slots and compatible ammunition or runes. Exclude bank-only, promised, protected or unusable stock from the departure check. Reserve escape resources separately. Test exactly the minimum and one short, a full pack, interrupted swaps and stale preparation flags. Verify an automatic fight on the local bench. Exit when each covered path proceeds with a valid kit and holds safely on a real deficit. **Rollback** by encounter, retaining earlier safeguards. Never impose one global food threshold.

## C3 · Recover safely and send the exact shortage

**Gap.** A safe bank abort alone does not prove the right request was published or the next attempt rebuilt its requirements. Check src/activities/{nativeQuests,supplyPolicy,qmOrders}.js, src/core/{mesh,runtime}.js and affected quest recovery branches.

**First test · simulation.** Start with eight usable of ten required, then simulate a partial delivery, duplicate message, restart and objective change. Separately test ten total with only eight needed now. At a bank include owned withdrawable stock before asking for more. After departure count only accessible supplies for immediate safety.

**Work and exit.** Reconstruct journal, gear, inventory, reservations and verified transfers after death, loss or restart. Publish the remaining tradable shortage once per material change. Keep future needs separate. Route unique or untradeable items through quest recovery. If committed, use the encounter’s safe retreat or survival path. Verify no stale acknowledgement advances progress, duplicate credit, repeated bank loop or stranded task. Replay one retreat and resumption locally. **Rollback** the affected recovery branch only. Preserve B’s records and never reset quest progress.

## C4 · Verify training gear after swaps and before engagement

**Gap.** src/activities/combat/combatCannon.js around 416–429 and pvmCamps.js around 539–559 equip gear and check food. A nonzero food check does not establish a full usable kit. Verify the route-specific minimum and post-equip result. Preserve existing food-free exceptions such as the rock-crab branch unless evidence contradicts them.

**First test · offline.** Make an equip action return success while the slot stays unchanged. Repeat with incompatible ammunition, depleted runes where relevant, a travel weapon still equipped after arrival and supplies reserved for a quest. Test ordinary combat, camp training and applicable assigned hunts in dropHunt.js.

**Work and exit.** Check the affected bank-to-walk and arrival-to-attack transitions. Preserve permitted training choices and loadouts. Reuse C2 checks only where requirements match. Hold safely, request the exact deficit or choose permissible work. Require a positive and negative case per changed path. On the local bench verify one real swap and one recovery. **Rollback** each training adapter separately, keeping quest protections.

## C5 · Prevent Gnome pipe stalls without blocking the other lane

**Gap.** src/activities/skills/agility.js detects stage 6 and treats XP or movement as general progress. Neither alone proves pipe exit. src/data/world.js groups IDs 154 and 4058. Content scripts/skill_agility/scripts/gnome_course.rs2 uses separate occupancy variables for those two entries. Approach movement occurs before the busy check. A refused attempt can therefore move the player. Confirm both placements on the local map.

**First test · simulation.** Have two peers choose the same entrance simultaneously and a third choose the other. Inject an approach move followed by the busy message without exit. Assert no false completion, lap increment or repeated click while occupied. Repeat with a solo peer, an outside player, failed crossing, lost release, logout, restart, different worlds and planes.

**Work and exit.** In agility.js, sharedSites.js and src/mesh/mesh.js reuse observations where practical. Identify the actual selected entrance by world, plane, object and tile. Keep fair arrival order with deterministic ties, one outstanding attempt per lane, bounded retry, stale-turn expiry and safe cancellation. Confirm a real exit using the stage and exit area after movement. Distinguish failure from success. Do not reuse long resource-claim timers blindly. Validate both lanes and the busy response locally. Exit when every eligible waiter eventually crosses or safely yields, solo use stays prompt and two independent lanes can progress. **Rollback** only pipe coordination, keeping existing obstacle safety and unrelated site claims intact.

## C6 · Close with regression evidence

**First test · offline and simulation.** Replay C1–C5 failures with delayed updates, a restart and a QM request during unsafe activity. Check for newly introduced interruptions, bank loops, lost reservations and duplicate clicks. Use existing r6, r8, r19–r23, phase-a, planner and trade suites where touched. Include the 29-peer simulation for shared messaging changes. Compare readable builds, types, era and quest-order checks. Pin Bun 1.4.5 for reproducible minification.

**Exit.** Return the coverage delta, failing and passing evidence, revisions, seeds, changed files, unresolved local-only checks and separate reversible patches. Update handoff.md only during approved implementation. No claim of live proof. **Rollback** the smallest failing patch and rerun its control. Do not move to D automatically.

### Parked C safety item · DFR-04

Separate approval required. The reported level-25 fare path near (3057, 3529) is unverified. Trace actual intermediate tiles for both pickCoinTarget and the fallback in src/services/navigation/boatBridge.js, plus src/data/world.js and the client walker. Test the route offline, then on the local map. A safe destination proves little about the path. Check for forbidden tiles and a safe alternate or deferral. Do not broaden Wilderness permissions. If approved and reproduced, isolate any route change and revert it independently.

## Corrections to the remaining priority plan

| Phase | Carry forward and revise | Evidence before live testing |
|---|---|---|
| D · Handoffs | Preserve current revision, acknowledgements, reservations and the 30–60 second shared wait. Test deduplicated pickup-ready notices, missed replies, safe travel and final readiness. Replace the mandatory fixed-bank assumption with the comparison below. No owner-led five-peer checkpoint. | Simulate both mountain sides, before and after tunnel access, unavailable routes, stale replies and missing return fare. Use local paths for bank access, hazards and actual teleport arrival. |
| E · Demand | Build on existing job recovery, craft checks and site claims. Test combined shortages, usable GP, essence, coal and logs after reservations and transit. Keep peer shopping prohibited. Proposed limits of three rising to five apply across replenishment orders, not all work. Stagger fresh starts through peer eligibility and claims without transferring quest choice to the QM. | Simulate 29 peers, retries, reconnects, safe handovers, craftable versus unavailable inputs and individual mithril/adamantite rocks. Recheck B and D under pressure. Use local extraction and crafting examples. |
| F · Training and utility | Normal and Alternative already exist. Compare skilling and combat separately, preserve preference and safe fallback. Extend D’s travel checks to other activities. Tune only measured excess waits. | Match initial state and seeds. Compare XP, supplies, idle time, failed trips, deaths and missed or duplicate actions. Use local timing for casts, depleted charges, missing runes, cooldowns, dialogue and settlement. Reject reliability regressions. |

**D bank recommendation.** Keep pickQmMeeting in src/mesh/quartermaster/qmDelivery.js as the baseline. It ranks same-side candidates by distance to both parties and excludes some banks. Distance is not a reachability check. Compare with Falador East and Seers’ Village as preferred fallback points, only when both parties can safely reach them. Fixed banks simplify coordination but can add travel or block access. Preserve authorized in-place resupply. Never force a peer across the mountain for an audit. Compare failed approaches, travel time, returns and retries on identical local scenarios before enforcing a fixed rule.

**D timing experiment.** Compare the current policy, a fresh final readiness poll within the existing deadline, then that poll plus one optional extension of at most 30 seconds per round. Replay B11’s 40-second wait with peers clear after 10 and 18 seconds and the 60-second wait with a peer clear at 59 seconds. Include competing deliveries, lost replies, eight-second walking segments, a stuck peer, unsafe states and 29-peer contention. Distinguish a missed poll while serving another peer from a peer actually leaving late. Require a current request, progress and fresh safety confirmation. No advance bank commitment or permission to trade from a leaving signal. Compare same-round completions, delay to ready peers, total wait, retries and unsafe interruptions. Adopt extra time only if it adds benefit beyond the final poll without compromising safety or delaying ready peers. Simulation can isolate scheduling effects. It cannot estimate real-server frequency.

**Parked E item · DFR-03.** With separate approval, test dropHunt.js and amuletOrder.js at four hours, with the current worker still eligible and another qualified. Do not apply this deadline to the ordinary 45-minute job timer. Prefer a replacement at a safe handover. If alone, renew with a fresh start. Verify no lost goods or simultaneous owners and revert selection independently.

## Owner decisions in one place

These are recommendations, not authorization. Only the Phase C start signal is needed for the core C work. Resolve the rest before the affected work or final scope decision.

| Decision | Recommended answer |
|---|---|
| Start C1–C6? | Approve separately when ready. Keep parked items excluded. |
| C · DFR-04 | Authorize a separate route investigation only. Decide on a fix after evidence. |
| D · Meeting banks | Retain same-side selection with validated fallback banks. Compare against fixed banks offline. |
| D · Extra time | Test a final readiness poll first. Keep the extension disabled pending comparative evidence. |
| E · Replenishment | Start with three available workers, expand to five total for persistent fleet shortages. Keep activity selection local to peers. |
| E · DFR-03 | Authorize rotation separately, with safe handover and solo renewal. |
| F · Route preferences | Preserve current preferences. No new setting or default change without approval. |
| Final scope · B4 and deferred items | Keep both gang quests unchanged. Before calling the list complete, explicitly exclude parked items from this cycle or approve their later work. |

The earlier open startup timer is settled at a configurable 5, 10, 15, 20 or 30 minutes, default 10. The separate combat wait defaults to 60 seconds. Neither requires another decision. Any future owner test should observe naturally selected tasks after the list is complete, only when the owner chooses.

~~~~
