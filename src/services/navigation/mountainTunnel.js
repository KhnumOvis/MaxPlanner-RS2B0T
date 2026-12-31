// src/services/navigation/mountainTunnel.js: The dwarves' tunnel under White Wolf Mountain, open to anyone who finished Fishing Contest
import { Execution, Locs, Tile } from "@rs2b0t/api";
import { interactAny, isMountainTunnelTile, isWithinTile, localTile, mountainSideOfTile, setWwmWalkBlocked, walkNear } from "../../core/abiHelpers.js";

export const TUNNEL = {
  west: { top: new Tile(2820, 3486, 0), bottom: new Tile(2820, 9882, 0), out: new Tile(2820, 3486, 0) },
  east: { top: new Tile(2876, 3482, 0), bottom: new Tile(2876, 9878, 0), out: new Tile(2893, 3462, 0) }
};

const TUNNEL_MIDDLE_X = 2848;

export const mountainTunnelMethods = {
  isMountainTunnelOpen() {
    return this.isQuestConfirmedComplete("fishing contest");
  },

  // One leg per call: "arrived" | "in_progress" | "failed". The wolves live higher up; both mouths are quiet.
  async crossMountainViaTunnel(targetSide) {
    const here = localTile();
    const below = isMountainTunnelTile(here);
    if (!below && mountainSideOfTile(here) === targetSide)
      return "arrived";
    const mouth = TUNNEL[below ? targetSide : mountainSideOfTile(here)];
    const from = below ? mouth.bottom : mouth.top;
    this.status = `taking the dwarves' tunnel to the ${targetSide} side`;
    this.tunnelTarget = targetSide;
    this.tunnelMouthUntil = Date.now() + 15000; // the eastern mouth is inside the wolf fence: no retreat from it meanwhile
    setWwmWalkBlocked(false); // the eastern mouth lies at the foot of the mountain
    try {
      if (!isWithinTile(from, 3) && !await walkNear(from, 2, false))
        return "failed";
      const stairs = Locs.query().name("Stairs").withinOf(from, 6).nearest();
      if (!stairs || !await interactAny(stairs, ["Climb-down", "Climb-up", "Climb"]))
        return "failed";
      if (!await Execution.delayUntil(() => isMountainTunnelTile(localTile()) !== below, 7000))
        return "failed";
      await Execution.delayTicks(2);
      if (!below)
        return "in_progress";
      this.lastMainlandSide = targetSide;
      this.tunnelTarget = null;
      await walkNear(mouth.out, 2, false);
      return "arrived";
    } finally {
      this.syncWwmWalkBlock();
    }
  },

  // Nothing we do takes place down here, and the tiles say nothing about a side: out by the end we were heading for.
  // After a restart we no longer know it, and take the nearer one.
  async leaveMountainTunnel() {
    return await this.crossMountainViaTunnel(this.tunnelTarget ?? (localTile().x < TUNNEL_MIDDLE_X ? "west" : "east"));
  },

  // The whole way. True once on the wanted side.
  async passMountainTunnel(targetSide) {
    for (let leg = 0, fails = 0; leg < 6 && fails < 2; leg++) {
      const state = await this.crossMountainViaTunnel(targetSide);
      if (state === "arrived")
        return true;
      if (state === "failed")
        fails++;
    }
    return false;
  }
};
