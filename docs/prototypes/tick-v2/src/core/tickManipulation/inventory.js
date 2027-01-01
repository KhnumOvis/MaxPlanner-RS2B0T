import { previewCook } from "./strategies/cooking.js";
import { previewDrops } from "./strategies/dropping.js";

export function tickGearReady(f) {
  return f.freeSlots > 0 && f.canFletch && Number.isInteger(f.knife) &&
    Number.isInteger(f.log) && f.knife >= 0 && f.log >= 0 &&
    f.knife < 28 && f.log < 28 && f.knife !== f.log;
}

// Offline only. No live cooking or dropping hooks.
export function inventoryPlan(f, settings) {
  if (settings && !settings.bool("enableTickManipulation", false)) return [];
  if (f.mode === "cook" && settings?.bool("tickCooking", false)) return previewCook(f);
  if (f.mode === "drop" && settings?.bool("tickDropping", false)) return previewDrops(f);
  return [];
}
