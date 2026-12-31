# MaxPlanner

MaxPlanner is a modular planner for rs2b0t. Quest execution is native only, including Barcrawl. Quests without native implementations must wait.

## Quick Start

1. Open the project root with Node.js and Bun 1.4.5 installed.
2. Install dependencies (uses the bundled `./packages/rs2b0t-api`):
   ```bash
   bun install
   ```
3. Type-check and compile to a single drop-in ESM script:
   ```bash
   bun run check
   ```
   Or auto-rebuild while editing modules:
   ```bash
   bun run watch
   ```
   `bun run build` alone joins the modules in `src/` into the readable `dist/maxplanner.js`; `bun run build:min` makes the smaller `dist/maxplanner.min.js`. `bun run watch` writes an equivalent file in Bun's own layout.

4. Load `dist/maxplanner.js` into the `rs2b0t` client (a pre-built `dist/maxplanner.js` is already included).

## Offline checks

Run `node scripts/check-all.mjs quick` for the readable build, audits, type checks and offline suites. For trade simulations, set `CONTENT_ROOT` to the root of LostCityRS/Content at revision `a922d42` and run `node scripts/check-all.mjs`. Run `bun run build:min` separately to regenerate the minified script.

## Where things are

| Folder | What is in it |
| :--- | :--- |
| `src/core` | running, upkeep, saving, client helpers, chat |
| `src/planner` | what the bot sees, and what it does next |
| `src/quests` | one file per quest, with shared helpers and safe spots |
| `src/mesh/quartermaster` | the Quartermaster: stock, orders, what he has made, deliveries, his trace |
| `src/activities/skills` | training and processing |
| `src/activities/combat` | training camps, cannon, gear checks before a fight, hunting for drops |
| `src/activities/utilities` | shopping, tools, caskets, chests and other side jobs |
| `src/services/navigation` | teleports, banks, routes, the boat to Karamja and the tunnel under White Wolf Mountain |
| `src/mesh` | the link between the bots: who is there, trades and their record, shared places, who may shop |
| `src/activities/quests` | starting quests, their supplies and training, quests for two bots |
| `src/trading` | trades with other players |
| `src/delegates` | client scripts we hand over to |
| `src/data` | items, places, recipes, quest order |
| `tests` | Offline regression tests, simulations and fixtures |

## Native activity modules

| Module | Native Loops |
| :--- | :--- |
| `src/activities/utilities/lootAndSkilling.js` | Ordinary Caskets (`405`), Crystal Key Combiner + Taverley Crystal Chest, High/Low Alchemy (5-tick noted), Falador Vial Filler, Gnome Stronghold Magic Trees (WC 75+ + fletch) |
| `src/activities/skills/herblorePipeline.js` | All 8 Herblore Secondary Collectors (Red spiders' eggs, Snape grass, Eye of newt, Toad's legs, Chocolate dust, Unicorn horn dust, Blue dragon scale, White berries) + Fast 5/tick Potion Maker |
| `src/activities/combat/pvmCamps.js` | Rellekka Rock Crabs (wake + aggro reset), Chaos Druids (Tower picklock + Swarm flee, Yanille ledge, Edgeville), Edgeville Hill Giants (Brass key + 5 pit spots), Waterfall Fire Giants (raft/rope/amulet entry + barrel exit) |
| `src/activities/skills/agility.js`, `runecraft.js`, `smithing.js`, `jewelryMagic.js`, `thievingFiremaking.js`, `bankstanding.js`, `src/activities/combat/combatCannon.js`, `gatheringEconomy.js` | Full 19-skill self-sufficient maxing loops, Superheat Item, Law/Nature Runecrafting, Gnome + Brimhaven Agility, Thieving, Firemaking, Cannon, Gathering & Economy |

## External delegates

The non-quest delegates include ClueSolver, BankSorter, RangingGuild and JiveDragons. Shared quest helpers also depend on specific client interfaces. Check the supplied client before changing these calls.

## Rules for changes

- Wait only with `Execution`. For a client call that needs a time limit, use `settleWithin()` in `src/core/abiHelpers.js`.
- Start every `catch` around an `await` with `rethrowStop(err)`, so pressing Stop works at once.
- Report progress with `noteObservedProgress()`. Call `noteAlive()` only after checking that the bot is waiting on purpose; an unconditional call turns the client's stuck-bot detection off.
- Run every bot in the mesh on the same version.

The version number lives in `package.json`, `src/MaxPlanner.js` and `src/index.ts`. See `CHANGELOG.md` for history.
