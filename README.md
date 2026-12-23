# MaxPlanner v10.16.5 (rs2b0t)

r289 server-verified self-sufficient maxing planner for `rs2b0t`, featuring Quartermaster peer-mesh supply, Phases 1–6 Advanced Tick Engine, and hardened `AIOQuester` delegation.

## Included Files
* `maxplanner-nearest-bank-v10.16.5.min.js` — Minified MultiBox drop-in bundle (`919 KB`)
* `maxplanner-nearest-bank-v10.16.5.js` — Readable single-file drop-in bundle (`1.26 MB`, 31,572 lines)
* `maxplanner-v10.16.5-project.zip` — Full 44-module source project

## Highlights in v10.16.5
* **Configurable `skipQuests` Override (default: `priestperil`):** Added under **Quests & Utilities** so broken or unwanted quests are excluded from `AIOQuester` dispatch, item reservations, NPC shopping, and Quartermaster supply until cleared in settings.
* **Per-Quest `AIOQuester` Fault Isolation:** Dispatches one ready quest per run under its own `quest:<aioId>` cooldown key so a stalling quest never blocks other ready quests.
* **Dual-Timer Tile-Independent Stall Guard:** Aborts `AIOQuester` after 120s of complete freeze or 180s with zero real progress (inventory, XP, live quest status, or combat), catching walking loops such as `locate phase` retries.
* **Core Hardening & Performance:** 24/24 guarded tick-mutex claims, consolidated `openBankReady()` / `closeBankAndSync()` across 102 bank-close sites, `FOOD_RANK` O(1) lookup, cached regex & tick-hook sorting, and 250ms QM directive caching.
```[cite: 45, 46, 47]