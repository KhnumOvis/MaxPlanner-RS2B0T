// src/services/navigation/zanaris.js: Into Zanaris through the shed in Lumbridge Swamp. The way out is a ladder that asks for
// no staff: leaveZanarisIfNeeded() in navigation.js.
import { Equipment, Execution, Locs } from "@rs2b0t/api";
import { interactAny, invCountById, isWithinTile, isZanarisTile, localTile } from "../../core/abiHelpers.js";
import { RC_ALTARS } from "../../data/world.js";

export var DRAMEN_STAFF_ID = 772;
var SHED_DOOR_ID = 2406;

export const zanarisMethods = {
  // Worn, carried or in the bank
  hasDramenStaff() {
    return Equipment.contains("Dramen staff") || invCountById(DRAMEN_STAFF_ID) > 0 || (this.bankStock.get(DRAMEN_STAFF_ID) ?? 0) > 0;
  },

  // One step on the way in: "inside", "on the way", "failed" (this step did not work) or "no staff" (none worn or carried).
  async enterZanaris() {
    if (isZanarisTile(localTile()))
      return "inside";
    if (!Equipment.contains("Dramen staff")) {
      if (invCountById(DRAMEN_STAFF_ID) < 1)
        return "no staff";
      this.status = "equipping Dramen staff to enter Zanaris";
      await Equipment.equip("Dramen staff");
      return await Execution.delayUntil(() => Equipment.contains("Dramen staff"), 3000) ? "on the way" : "failed";
    }
    // The door only leads to Zanaris for who comes from the west. From inside the shed it is an ordinary door.
    const outside = RC_ALTARS.cosmic.shedTile;
    if (!isWithinTile(outside, 1)) {
      this.status = "walking to Lumbridge Swamp shed (Zanaris)";
      return await this.safeWalkNear(outside, 1, "Lumbridge Swamp Zanaris shed") ? "on the way" : "failed";
    }
    const door = Locs.query().where((l) => l.id === SHED_DOOR_ID).withinOf(outside, 4).nearest();
    if (!door) {
      await Execution.delayTicks(3);
      return "failed";
    }
    this.status = "entering Zanaris via Lumbridge Swamp shed";
    await interactAny(door, ["Open"]);
    await Execution.delayUntil(() => isZanarisTile(localTile()), 6000);
    return isZanarisTile(localTile()) ? "inside" : "failed";
  }
};
