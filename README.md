**MaxPlanner v10.16.5** is a self-contained, 44-module JavaScript/TypeScript automation script built for the `rs2b0t` browser bot client on 2004-era `rs2b2t` (rev 289) private servers. Rather than acting as a single-skill grinder, it audits an account's bank, inventory, stats, and quest log, then orchestrates long-horizon progression, resource supply, and multi-account coordination.

## Core Capabilities

* **Planning & Auditing:** Scans cached/live banks, equipment, quest points, and skill XP to rank milestones, reserve quest items, track GP budgets, and persist progress in `localStorage`.


* **Skilling & Processing:** Covers gathering (woodcutting, fishing, mining, flax spinning, essence runs), bankstanding (cooking, fletching, crafting, herblore cleaning/mixing, prayer burying, firemaking), smithing/smelting/superheating, jewelry enchanting, high alchemy, thieving ladders, agility (Gnome Stronghold and Brimhaven Arena), and runecrafting routes.


* **Combat & Navigation:** Supports melee training tiers, PvM camps, Dwarf Multi-Cannon operation, weapon special attacks, food sustain, teleport jewelry/spellbook routing, boat bridges, and White Wolf Mountain guards.


* **Quests & Utilities:** Evaluates catalog quests, supports built-in clue solving, caskets, crystal chests, barcrawl, and bank sorting, and delegates eligible quests to `AIOQuester` with per-quest cooldown isolation and a configurable `skipQuests` list (defaulting to `priestperil`).


* **MultiBox Mesh & Quartermaster:** Coordinates peers over `BroadcastChannel` and `localStorage` with world-scoped spot spreading, shared shop/price intelligence, bank-cache syncing, and Quartermaster supply runs.


* **Advanced Tick Engine:** Tracks tick timing/jitter, enforces a per-tick action mutex, auto-throttles under lag, and provides optional zero-time/tick-synced helpers (journal stalling, fletching/magic carries, tick eating, prayer flicking, 3-tick gathering, and 1-tick cooking).



## Packaging & Safeguards

* **Build Targets:** Distributed as a modular 44-file source archive (`maxplanner-v10.16.5-project.zip`), a readable single-file bundle, and a minified bundle for MultiBox walls.


* **Stall & Failure Controls:** Includes dual-timer `AIOQuester` progress checks (120s frozen / 180s tile-independent real-progress) and watchdog recovery to keep a single stuck quest or activity from halting the profile.
