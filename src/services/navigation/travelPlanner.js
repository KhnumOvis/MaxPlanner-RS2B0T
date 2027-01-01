// src/services/navigation/travelPlanner.js: Pure weighted multi-hop region-graph router for 2004scape (r289)
// Combines teleports, teleport jewelry, Karamja boats, White Wolf Mountain tunnel, and agility shortcuts.
import { Tile } from "@rs2b0t/api";
import { invCoins, isAltarPlaneTile, isCrandorTile, isEntranaTile, isHeroesBasementTile, isKaramjaTile, isZanarisTile, localTile, mountainSideOfTile, planarDist, wildernessLevelOfTile } from "../../core/abiHelpers.js";
import { BRIMHAVEN_AGILITY, SPELLBOOK_MAX_WILDY, SPELLBOOK_TELEPORTS, TELEPORT_JEWELRY } from "../../data/world.js";
import { effectiveAgilityLevel, hasHpForShortcut, selectShortcutForLeg } from "./shortcuts.js";

export const TRAVEL_ANCHORS = Object.freeze({
  portSarimDock: new Tile(3027, 3218, 0),
  musaPointDock: new Tile(2954, 3146, 0),
  ardougneDock: BRIMHAVEN_AGILITY.ardyDockTile,
  brimhavenDock: new Tile(2772, 3225, 0),
  tunnelEast: new Tile(2876, 3482, 0),
  tunnelWest: new Tile(2820, 3486, 0),
  wwmEast: new Tile(2893, 3462, 0),
  wwmWest: new Tile(2820, 3486, 0)
});

// Same tile-equivalent cost scale as navigation.js teleportCostPenalty().
export function computeTeleportCost(kind, { familyKey = null, spell = null, heroesComplete = false } = {}) {
  if (kind === "jewelry") {
    if (familyKey === "glory")
      return heroesComplete ? 8 : 18;
    if (familyKey === "dueling")
      return 14;
    if (familyKey === "games")
      return 16;
    return 20;
  }
  const lawQty = (spell?.runes ?? []).find((r) => r.id === 563)?.qty ?? 1;
  return 18 + lawQty * 6;
}

export function regionOfTile(tile) {
  if (!tile)
    return "unknown";
  if (isKaramjaTile(tile))
    return "karamja";
  if (isCrandorTile(tile))
    return "crandor";
  if (isEntranaTile(tile))
    return "entrana";
  if (isZanarisTile(tile))
    return "zanaris";
  if (isHeroesBasementTile(tile))
    return "heroes_basement";
  if (isAltarPlaneTile(tile))
    return "altar";
  return mountainSideOfTile(tile) ?? "unknown";
}

function sameWalkRegion(a, b) {
  const ra = regionOfTile(a);
  return ra === regionOfTile(b) && (ra === "east" || ra === "west" || ra === "karamja");
}

function addWalkHops(hops, from, to, ctx) {
  const direct = planarDist(from, to);
  if (direct <= 1)
    return;
  if (ctx.useShortcuts && (from.level ?? 0) === (to.level ?? 0)) {
    const sc = selectShortcutForLeg(from, to, {
      agilityLevel: ctx.agilityLevel ?? 1,
      isAllowed: ctx.isShortcutAllowed ?? (() => true),
      isOnCooldown: ctx.isShortcutOnCooldown ?? (() => false),
      hasHp: ctx.hasHpForShortcut ?? (() => true)
    });
    if (sc) {
      hops.push({
        kind: "shortcut",
        shortcutId: sc.shortcut.id,
        label: sc.shortcut.label,
        from,
        to: sc.exit,
        entry: sc.entry,
        cost: sc.entryDist + 4
      });
      if (planarDist(sc.exit, to) > 1)
        hops.push({ kind: "walk", label: "walk", from: sc.exit, to, cost: planarDist(sc.exit, to) });
      return;
    }
  }
  hops.push({ kind: "walk", label: "walk", from, to, cost: direct });
}

// Dijkstra over mainland/Karamja anchor nodes + eligible teleports. Returns { totalCost, hops, firstHop } | null.
export function planTravelRoute(from, to, ctx = {}) {
  if (!from || !to)
    return null;
  const fromRegion = regionOfTile(from);
  const toRegion = regionOfTile(to);
  if (fromRegion === "unknown" || toRegion === "unknown")
    return null;
  const nodes = [
    { id: "start", tile: from, region: fromRegion },
    { id: "goal", tile: to, region: toRegion },
    { id: "port_sarim", tile: TRAVEL_ANCHORS.portSarimDock, region: "east" },
    { id: "musa_point", tile: TRAVEL_ANCHORS.musaPointDock, region: "karamja" },
    { id: "ardougne_dock", tile: TRAVEL_ANCHORS.ardougneDock, region: "west" },
    { id: "brimhaven_dock", tile: TRAVEL_ANCHORS.brimhavenDock, region: "karamja" }
  ];
  if (ctx.tunnelOpen) {
    nodes.push({ id: "tunnel_east", tile: TRAVEL_ANCHORS.tunnelEast, region: "east" });
    nodes.push({ id: "tunnel_west", tile: TRAVEL_ANCHORS.tunnelWest, region: "west" });
  }
  if (ctx.allowCrossWwm && ctx.canWalkOverMountain) {
    nodes.push({ id: "wwm_east", tile: TRAVEL_ANCHORS.wwmEast, region: "east" });
    nodes.push({ id: "wwm_west", tile: TRAVEL_ANCHORS.wwmWest, region: "west" });
  }

  const adj = new Map(nodes.map((n) => [n.id, []]));
  const addEdge = (u, v, edge) => adj.get(u)?.push({ target: v, ...edge });

  // Teleport landing nodes (usable only from "start" when allowed by r289 rules).
  const canTeleFromStart = !!ctx.useTeleports && !ctx.hasFragileItem;
  const wildyLvl = ctx.wildyLevel ?? wildernessLevelOfTile(from);
  const directSameRegion = sameWalkRegion(from, to) ? planarDist(from, to) : Infinity;
  const teleWorthwhile = (landTile, side) => {
    if (!Number.isFinite(directSameRegion) || side !== fromRegion)
      return true;
    const after = planarDist(landTile, to);
    return directSameRegion >= 55 && directSameRegion - after >= 35;
  };
  if (canTeleFromStart) {
    if (wildyLvl <= SPELLBOOK_MAX_WILDY) {
      for (const spell of Object.values(SPELLBOOK_TELEPORTS)) {
        if (!ctx.hasSpell?.(spell))
          continue;
        const land = spell.surfaceTile ?? spell.tile;
        if (!teleWorthwhile(land, spell.side))
          continue;
        const id = `spell:${spell.key}`;
        nodes.push({ id, tile: land, region: spell.side });
        adj.set(id, []);
        addEdge("start", id, {
          kind: "spell",
          spellKey: spell.key,
          label: spell.label,
          from,
          to: land,
          cost: computeTeleportCost("spell", { spell })
        });
      }
    }
    for (const [familyKey, fam] of Object.entries(TELEPORT_JEWELRY)) {
      if (wildyLvl > (fam.maxWildy ?? 20))
        continue;
      if (!ctx.hasJewelry?.(familyKey))
        continue;
      const cost = computeTeleportCost("jewelry", { familyKey, heroesComplete: !!ctx.heroesComplete });
      for (const [destKey, d] of Object.entries(fam.dests)) {
        const land = d.surfaceTile ?? d.tile;
        if (!teleWorthwhile(land, d.side))
          continue;
        const id = `jew:${familyKey}:${destKey}`;
        nodes.push({ id, tile: land, region: d.side });
        adj.set(id, []);
        addEdge("start", id, {
          kind: "jewelry",
          familyKey,
          destKey,
          label: `${fam.label} -> ${d.label}`,
          from,
          to: land,
          cost
        });
      }
    }
  }

  // Same-region walk edges (avoid adding useless self/reverse edges into "start").
  for (let i = 0; i < nodes.length; i++) {
    for (let j = 0; j < nodes.length; j++) {
      if (i === j || nodes[j].id === "start")
        continue;
      const a = nodes[i];
      const b = nodes[j];
      if (!sameWalkRegion(a.tile, b.tile))
        continue;
      // Don't chain straight from one teleport directly into another teleport anchor walk? Walking onward from a landing tile is normal.
      const dist = planarDist(a.tile, b.tile);
      addEdge(a.id, b.id, { kind: "walk", label: "walk", from: a.tile, to: b.tile, cost: dist });
    }
  }

  // Boat bridges (30gp each way).
  const coins = ctx.coins ?? 0;
  if (coins >= BRIMHAVEN_AGILITY.boatFare) {
    const boatCost = 35;
    addEdge("port_sarim", "musa_point", { kind: "boat", label: "Port Sarim -> Musa Point", from: TRAVEL_ANCHORS.portSarimDock, to: TRAVEL_ANCHORS.musaPointDock, cost: boatCost, gp: 30 });
    addEdge("musa_point", "port_sarim", { kind: "boat", label: "Musa Point -> Port Sarim", from: TRAVEL_ANCHORS.musaPointDock, to: TRAVEL_ANCHORS.portSarimDock, cost: boatCost, gp: 30 });
    addEdge("ardougne_dock", "brimhaven_dock", { kind: "boat", label: "Ardougne -> Brimhaven", from: TRAVEL_ANCHORS.ardougneDock, to: TRAVEL_ANCHORS.brimhavenDock, cost: boatCost, gp: 30 });
    addEdge("brimhaven_dock", "ardougne_dock", { kind: "boat", label: "Brimhaven -> Ardougne", from: TRAVEL_ANCHORS.brimhavenDock, to: TRAVEL_ANCHORS.ardougneDock, cost: boatCost, gp: 30 });
  }

  // Dwarves' tunnel under White Wolf Mountain (Fishing Contest, free).
  if (ctx.tunnelOpen) {
    addEdge("tunnel_east", "tunnel_west", { kind: "tunnel", side: "west", label: "Dwarves' tunnel -> west", from: TRAVEL_ANCHORS.tunnelEast, to: TRAVEL_ANCHORS.tunnelWest, cost: 40 });
    addEdge("tunnel_west", "tunnel_east", { kind: "tunnel", side: "east", label: "Dwarves' tunnel -> east", from: TRAVEL_ANCHORS.tunnelWest, to: TRAVEL_ANCHORS.tunnelEast, cost: 40 });
  }

  // Overland mountain pass (only if explicitly permitted and strong enough against wolves).
  if (ctx.allowCrossWwm && ctx.canWalkOverMountain) {
    addEdge("wwm_east", "wwm_west", { kind: "mountain", side: "west", label: "White Wolf Mountain -> west", from: TRAVEL_ANCHORS.wwmEast, to: TRAVEL_ANCHORS.wwmWest, cost: 120 });
    addEdge("wwm_west", "wwm_east", { kind: "mountain", side: "east", label: "White Wolf Mountain -> east", from: TRAVEL_ANCHORS.wwmWest, to: TRAVEL_ANCHORS.wwmEast, cost: 120 });
  }

  // Dijkstra over small graph (<= ~25 nodes).
  const dist = new Map(nodes.map((n) => [n.id, Infinity]));
  const prev = new Map();
  const visited = new Set();
  dist.set("start", 0);

  for (let step = 0; step < nodes.length; step++) {
    let cur = null;
    let best = Infinity;
    for (const n of nodes) {
      if (visited.has(n.id))
        continue;
      const d = dist.get(n.id);
      if (d < best) {
        best = d;
        cur = n.id;
      }
    }
    if (!cur || cur === "goal")
      break;
    visited.add(cur);
    for (const e of adj.get(cur) ?? []) {
      const nd = best + e.cost;
      if (nd < dist.get(e.target)) {
        dist.set(e.target, nd);
        prev.set(e.target, { fromNode: cur, edge: e });
      }
    }
  }

  const totalCost = dist.get("goal");
  if (!Number.isFinite(totalCost))
    return null;

  const rawEdges = [];
  for (let cur = "goal"; cur !== "start"; ) {
    const rec = prev.get(cur);
    if (!rec)
      return null;
    rawEdges.push(rec.edge);
    cur = rec.fromNode;
  }
  rawEdges.reverse();

  const hops = [];
  for (const e of rawEdges) {
    if (e.kind === "walk")
      addWalkHops(hops, e.from, e.to, ctx);
    else
      hops.push(e);
  }
  return { totalCost, hops, firstHop: hops[0] ?? null };
}

export const travelPlannerMethods = {
  planTravelRoute(destTile, { heldOnly = true } = {}) {
    const from = localTile();
    if (!from || !destTile)
      return null;
    const allowCross = this.settings?.bool?.("allowCrossWhiteWolf", false) || this.isQuestCrossWwmAllowed?.();
    return planTravelRoute(from, destTile, {
      useTeleports: this.settings?.bool?.("useTeleports", true) ?? true,
      useShortcuts: this.settings?.bool?.("useShortcuts", true) ?? true,
      agilityLevel: effectiveAgilityLevel(),
      hasFragileItem: this.hasFragileTeleportItem?.() ?? false,
      wildyLevel: wildernessLevelOfTile(from),
      heroesComplete: this.isQuestConfirmedComplete?.("heroes' quest") ?? false,
      tunnelOpen: this.isMountainTunnelOpen?.() ?? false,
      allowCrossWwm: !!allowCross,
      canWalkOverMountain: this.canWalkOverMountain?.() ?? false,
      coins: Math.max(this.coins ?? 0, invCoins()),
      hasSpell: (spell) => this.canCastSpellbookTeleport?.(spell, heldOnly) ?? false,
      hasJewelry: (familyKey) => heldOnly ? !!this.findHeldTeleportItem?.(familyKey) : !!this.hasJewelryFamily?.(familyKey),
      isShortcutAllowed: (s) => !s.reqQuest || (this.isQuestConfirmedComplete?.(s.reqQuest) ?? false),
      isShortcutOnCooldown: (id) => this.isShortcutOnCooldown?.(id) ?? false,
      hasHpForShortcut
    });
  }
};
