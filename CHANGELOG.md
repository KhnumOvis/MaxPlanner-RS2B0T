# Changelog

## 10.40.0 · Test build

**Update every bot:** the bots now check who sends the Quartermaster's orders, so the whole fleet has to be on the same version.

### Quartermaster

- Rounds no longer end or stall without need: a short fight, a bank that does not open or a hub out of reach each have their own way on.
- A trade that neither bot has settled is checked against the other bot's bank. What stays unclear is released after two hours instead of never.
- He no longer eats the food he holds for other bots unless his health is below 35%, and a round is not finished while purchases are still in his pack.
- Shopping: an empty shop window is opened again before another shop is tried, and he fetches more coins when prices have risen.
- The log names the real reason why a round ended. Bots obey only the Quartermaster they know by his id.

### Getting around

- The nearest bank is chosen by walking distance, not in a straight line through water and walls.
- Teleports, teleport jewelry and agility shortcuts are used on the way. Shortcuts only where the map shows that they save time.
- Long walks get the time they need and stop on the way where the map calls for it, for example on the way to Canifis.
- Low-level bots walk round 45 places where dangerous monsters stand beside the road, as long as the way round is short.
- The Gnome Stronghold's upstairs bank and spinning wheel can be reached, and its fly fishing spot no longer lies in the water.

### Quests

- Legends' Quest, Monkey Madness, Haunted Mine and Throne of Miscellania: fixed the places where bots got stuck, lost their way or clicked something out of reach. The ways are checked against the server's map.
- Fixed crashes in Throne of Miscellania (full pack at the cake stall) and Gertrude's Cat (searching the crates).
- Many smaller fixes from an audit of all quests.

### Training

- Ranged up to 40 and Magic up to 25 are part of normal training when they lag behind, without a quest asking for them.
- New Agility courses in the plan: Barbarian, and Wilderness where it is allowed. New recipes: cannonballs, charged orbs and Low Alchemy. Mithril, adamantite and runite ore can be mined.
- Bots bring attack, strength, defence and ranging potions from the bank and drink them in fights.
- Antipoison: bots take a spare dose to the druid camps near poison spiders, and drink one when they are poisoned in their own fights.
- Cooking always uses the range closest to the bank, by walking distance.
- Three deaths within 30 minutes at one training spot shut it for two hours.
- Ten minutes of walking about without getting anywhere: the task is put aside for another one.
- Missing arrows or runes rest only their own skill, not all fights.

### Settings and log

- New in the menu: agility shortcuts, combat potions, the reward of Legends' Quest, and dropping iron ore while training Mining.
- The clue setting says what else it needs, and the log says why a clue is not started.
- A bot that waits for a Quartermaster who never shows up says so.
- Nothing is sold at the trading hub below half of the known price. A trader who does not pay is left alone for 30 minutes.
- When the script stops, the log lists teleports, shortcuts and errors.
- Removed the account planner and its `[SHADOW PLAN]` lines. It only wrote to the log, so bots choose as before.

### For developers

- GitHub runs every check on each pull request.
- `node scripts/check-all.mjs` runs the checks side by side and builds both files. A new check finds names that are neither declared nor imported.
- `bun run watch` writes the same file as `bun run build`.

## 10.39.1 · Test build

- Trades that are under way are no longer canceled too early: when the second trade screen shows no partner name, when it opens late, or when the waiting time runs out in the middle of a trade.
- Trading hub: the 45 seconds count from the last change in the trade, up to three minutes. Coins on the table no longer count as missing, and a confirmed trade is always checked and counted.
- `maxplanner.min.js` is built from the same source as `maxplanner.js` again, and a test reports when either file is out of date (issue 15).
- The script log shows more and has pause, skip and minimize controls.
- After an interruption the bot recovers its cannon and picks up spilled cannonballs.

## 10.39.0 · Test build

- The Quartermaster chooses shops by the whole trip: price, stock, distance and how much of the list a shop covers. He remembers what was on the shelf in every shop.
- All shops share one list with location, prices, stock and entry rules, and one entry check for every bot. Added the Heroes' Guild and Shilo Village shops.
- A bot that is let into a shop buys there for a Quartermaster who is not. He brings missing coins, and fetches and delivers the item, also across White Wolf Mountain. The buyer keeps at least 25,000 coins.
- Bots notice when a quest or level opens a shop. The log suggests which quest, skill or quest points to unlock next, and for which bot.
- Combat and cosmic runes share one reliable way into Zanaris. The Dramen staff is banked before a fight there, and a lost one can be replaced from Entrana.
- Fixed: a new unlock left a bot waiting for gear nobody could supply; combat without a Dramen staff walked to and fro without end; a bot restarted in the Entrana dungeon after Lost City did not find its way out; a missing import.
- Update every bot: one on an older version gets no shopping orders.

## 10.38.21 · Test build

- Check availability once more before ending a delivery round. Allow one short extension for a peer leaving combat and cancel stale departure signals when the peer reports it is still busy.
- Track travel progress across detours and floor changes. Avoid failed bank routes on the affected floor and retry deliveries at reachable alternatives.
- Choose meeting banks using shared locations, tunnel access and return fares. If the Quartermaster cannot cross the mountain, eligible peers can travel to another available bank on the Quartermaster’s side.

## 10.38.17 · Test build

- Updated Monkey Madness routing around the village guards and the bridge, with new checks for restocking food and prayer potions.
- Grouped activities by skill, combat, quest and utility. Navigation and fleet coordination now have dedicated source directories. The deployment format is unchanged.

## 10.38.16 · Test build

- Quest combat now uses accepted attacks, spells or defensive engagement to identify a continuing fight. Eligibility checks alone no longer renew the fight record.
