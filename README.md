# MaxPlanner

[![Checks](https://github.com/KhnumOvis/MaxPlanner-RS2B0T/actions/workflows/checks.yml/badge.svg)](https://github.com/KhnumOvis/MaxPlanner-RS2B0T/actions/workflows/checks.yml)

A script for the rs2b0t client (rev 289) that takes an account towards 99 in every skill by itself. It looks through the bank, stats and quest log, decides what to do next, and gets what it needs on the way. Several bots can work together, with a Quartermaster who shops and delivers for the others.

What changed in each version is in the [changelog](CHANGELOG.md).

## What it does

- **Skills:** trains all 19 skills, from gathering to processing what is in the bank.
- **Combat:** picks camps by level, brings food, gear and potions, and can use the Dwarf Cannon.
- **Quests:** runs quests itself, and gets the items and levels they ask for first.
- **Getting around:** uses teleports, jewelry, agility shortcuts, ships and the tunnel under White Wolf Mountain, and keeps low levels away from dangerous monsters.
- **Bot fleets:** bots on the same computer share what they know, spread over the training spots, and are supplied by a Quartermaster.

## Using it

1. Load [`dist/maxplanner.js`](dist/maxplanner.js) into the rs2b0t client. [`dist/maxplanner.min.js`](dist/maxplanner.min.js) does the same in a smaller file.
2. Look through the settings. These matter most at the start:

| Setting | What to know |
| :--- | :--- |
| Who gets the supplies | The default is "Quartermaster only": bots then buy and gather no supplies themselves. Choose **Independent** if you run a bot without a Quartermaster. |
| Quartermaster character name | For a fleet: enter the same name on every bot. |
| Quest automation mode | The default runs only quests that unlock something useful. |
| Work on both sides of White Wolf Mountain | Off by default: a bot stays on its side. |
| Disabled skills | Skills to leave out, separated by commas. |

Run every bot of a fleet on the same version.

## Working on it

You need Node.js 24 and Bun 1.4.5.

```bash
bun install
bun run build:all
```

| Command | What it does |
| :--- | :--- |
| `bun run build:all` | Builds both files in `dist/`. Commit them together with the source. |
| `bun run watch` | Builds `dist/maxplanner.js` again after every change (Windows and macOS). |
| `node scripts/check-all.mjs quick` | Builds both files and runs the checks that need nothing else. |
| `node scripts/check-all.mjs` | Every check, with the trade simulations and the checks against the server's map. |
| `node scripts/whole-map.mjs` | Writes down anew which doors, climbs and places need code of their own, and says what is new. Only when `tests/whole-map.mjs` fails on something that is meant. |

The full run needs the server's files: download [LostCityRS/Content](https://github.com/LostCityRS/Content) at revision `a922d4220611f13384058fed2843c512cd06cca1` and set `CONTENT_ROOT` to that folder. GitHub does the full run for every pull request.

### Where things are

| Folder | What is in it |
| :--- | :--- |
| `src/core` | running, upkeep, saving, client helpers |
| `src/planner` | what the bot sees, and what it does next |
| `src/quests` | the quests, with shared helpers and safe spots |
| `src/activities/skills` | training and processing |
| `src/activities/combat` | training camps, cannon, gear and potions |
| `src/activities/quests` | starting quests, their supplies and training |
| `src/activities/utilities` | shopping, tools, caskets, chests and other side jobs |
| `src/services` | banks, routes, teleports, shops and what unlocks them |
| `src/mesh` | the link between the bots, and trades between them |
| `src/mesh/quartermaster` | the Quartermaster: stock, orders, shopping, deliveries |
| `src/trading` | trades with other players |
| `src/delegates` | client scripts that jobs are handed to |
| `src/data` | items, places, recipes, quest order, tables made from the server's map |
| `scripts` | builds, checks, and the scripts that make the map tables |
| `tests` | regression tests and simulations |

### Rules for changes

- Wait only with `Execution`. For a client call that needs a time limit, use `settleWithin()` in `src/core/abiHelpers.js`.
- Start every `catch` around an `await` with `rethrowStop(err)`, so that pressing Stop works at once.
- Report progress with `noteObservedProgress()`. Call `noteAlive()` only after checking that the bot is waiting on purpose: it keeps the client from noticing a stuck bot.
- A new file in `src/` also goes into the list in `scripts/build-bundle.mjs`.
- The version is in `package.json`, `src/MaxPlanner.js`, `src/index.ts` and at the top of `CHANGELOG.md`. A test checks that they agree.
