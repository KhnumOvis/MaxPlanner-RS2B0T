// src/planner/skills/preferences.js: Skill planning preferences, route filtering & disabled skill rules
import { MELEE_SKILLS } from "../../data/combat.js";

export const skillPreferenceMethods = {
  // ---- Streamlined Setting Helpers (Quest Mode & Disabled Skills) -----------------------------
  getQuestMode() {
    const raw = String(this.settings.str("questMode", "unlocks") ?? "unlocks").trim().toLowerCase();
    return ["unlocks", "all", "prep_only", "off"].includes(raw) ? raw : "unlocks";
  },

  shouldPrepQuests() {
    return this.getQuestMode() !== "off";
  },

  shouldAutoRunQuests() {
    const m = this.getQuestMode();
    return m === "unlocks" || m === "all";
  },

  getMiningPreference() {
    const raw = String(this.settings.str("miningPreference", "iron") ?? "iron").trim().toLowerCase();
    return ["iron", "coal", "gold"].includes(raw) ? raw : "iron";
  },

  isBankedXpPriority() {
    const raw = String(this.settings.str("bankPlanPriority", "normal") ?? "normal").trim().toLowerCase();
    return raw === "banked_xp" || raw === "most_xp";
  },

  getLevelingRoute() {
    const raw = String(this.settings.str("levelingRoute", "normal") ?? "normal").trim().toLowerCase();
    return (raw === "alternative" || raw === "alt" || raw === "alterative") ? "alternative" : "normal";
  },

  isAlternativeRoute() {
    return this.getLevelingRoute() === "alternative";
  },

  // Universal route filter:
  // - Normal mode: excludes spots explicitly tagged route === "alternative" (100% unchanged standard behavior).
  // - Alternative mode: prefers route === "alternative" / preferAlt === true spots whenever eligible, falling back cleanly otherwise.
  filterSpotsByRoute(spots) {
    if (!Array.isArray(spots) || spots.length === 0)
      return [];
    if (!this.isAlternativeRoute()) {
      const std = spots.filter((s) => s && s.route !== "alternative");
      return std.length ? std : spots;
    }
    const preferred = spots.filter((s) => s && (s.route === "alternative" || s.preferAlt === true));
    return preferred.length ? preferred : spots;
  },

  getDisabledSkillsSet() {
    const raw = String(this.settings.str("disabledSkills", "") ?? "");
    const set = new Set();
    for (const part of raw.split(",")) {
      const k = part.trim().toLowerCase();
      if (!k)
        continue;
      if (k === "defense")
        set.add("defence");
      else if (k === "rc")
        set.add("runecraft");
      else if (k === "wc")
        set.add("woodcutting");
      else if (k === "fm")
        set.add("firemaking");
      else if (k === "melee")
        set.add("combat");
      else
        set.add(k);
    }
    return set;
  },

  isSkillDisabled(skill) {
    if (!skill)
      return false;
    const sk = String(skill).trim().toLowerCase();
    if (this.isSkillResting?.(sk))
      return true;
    const cfg = this.getDisabledSkillsSet();
    if (cfg.has(sk))
      return true;
    if (MELEE_SKILLS.includes(sk) && cfg.has("combat"))
      return true;
    if (sk === "combat" && MELEE_SKILLS.every((m) => cfg.has(m)))
      return true;
    return false;
  }
};
