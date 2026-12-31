# Changelog

## 10.38.21 · Test build

- Check availability once more before ending a delivery round. Allow one short extension for a peer leaving combat and cancel stale departure signals when the peer reports it is still busy.
- Track travel progress across detours and floor changes. Avoid failed bank routes on the affected floor and retry deliveries at reachable alternatives.
- Choose meeting banks using shared locations, tunnel access and return fares. If the Quartermaster cannot cross the mountain, eligible peers can travel to another available bank on the Quartermaster’s side.

## 10.38.17 · Test build

- Updated Monkey Madness routing around the village guards and the bridge, with new checks for restocking food and prayer potions.
- Grouped activities by skill, combat, quest and utility. Navigation and fleet coordination now have dedicated source directories. The deployment format is unchanged.

## 10.38.16 · Test build

- Quest combat now uses accepted attacks, spells or defensive engagement to identify a continuing fight. Eligibility checks alone no longer renew the fight record.
