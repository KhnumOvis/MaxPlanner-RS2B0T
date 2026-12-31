// src/index.ts: Script entry point
import { defineBot } from "@rs2b0t/api";
import type { SettingsSchema } from "@rs2b0t/api";
import { SETTINGS } from "./settings.js";
import { MaxPlanner } from "./MaxPlanner.js";

export type {
  AccountSnapshot,
  ActivityDefinition,
  ActiveDelegate,
  DelegateOptions,
  DelegateOutcome,
  ErrorTelemetryEntry,
  ErrorTelemetryState,
  MeshPacket,
  MeshPeerState,
  MeshSupplyDigest,
  MeshTransferState,
  ModeMeta,
  NativeQuestDefinition,
  NativeQuestJob,
  OwnedClue,
  QmDirective,
  QuestDefinition,
  QuestStatusEntry,
  SkillReport
} from "./types.js";

export { MaxPlanner, SETTINGS };

export default defineBot({
  name: "MaxPlanner",
  description:
    "MaxPlanner v10.38.17 for rev289 — native quest progression, self-sufficient training and Quartermaster deliveries.",
  category: "General",
  settingsSchema: SETTINGS as unknown as SettingsSchema,
  create: () => new MaxPlanner()
});
