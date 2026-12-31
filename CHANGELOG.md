# Changelog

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
