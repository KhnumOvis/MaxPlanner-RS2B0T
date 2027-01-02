// src/types.ts: Shared TypeScript interfaces
import type { WorldTile } from "@rs2b0t/api";

export interface QuestRequirementItem {
  id: number;
  qty: number;
  anyOf?: number[];
}

export interface QuestDefinition {
  name: string;
  aioId: string;
  skills: Record<string, number>;
  questPoints?: number;
  prereqQuests?: string[];
  items: QuestRequirementItem[];
  unlocks: string;
}

export interface QuestStatusEntry {
  quest: QuestDefinition;
  state: "COMPLETE" | "UNVERIFIED" | "NEEDS_SKILLS" | "NEEDS_ITEMS" | "READY_FOR_AIOQUESTER";
  missingSkills: string[];
  missingItems: { id: number; qty: number }[];
  rawStatus?: string;
}

export interface SkillReport {
  skill: string;
  xp: number;
  banked: number;
  short: number;
  need: { id: number; qty: number }[];
  notes: string[];
}

export interface OwnedClue {
  id: number;
  name: string;
  where: "inv" | "bank";
}

export interface AccountSnapshot {
  capturedAt: number;
  tile: WorldTile | null;
  xp: Record<string, number>;
  levels: Record<string, number>;
  combatLevel: number;
  meleeAvg: number;
  questMap: Map<string, string>;
  qp: number | null;
  questStatuses: QuestStatusEntry[];
  bankStock: Map<number, number>;
  usableStock: Map<number, number>;
  coins: number;
  wantedMap: Map<number, number>;
  readyQuestNeeds: Map<number, number>;
  foodCount: number;
  ownedClue: OwnedClue | null;
  atTradingHub: boolean;
  hasHubTradeWork: boolean;
  hasShopWork: boolean;
  urgentQuestPickup: boolean;
  urgentQuestShop: boolean;
  hasExecutableBankPlan: boolean;
  ordinaryCaskets: number;
  crystalKeyHalves: number;
  crystalKeys: number;
  unchargedGlories: number;
  chargedGlories: number;
}

export interface DelegateOutcome {
  scriptName: string;
  reason: string;
  failed: boolean;
}

export interface DelegateOptions {
  overrides?: Record<string, unknown>;
  requiredKeys?: string[];
  reason?: string;
  maxMinutes?: number;
  stepTimeoutMs?: number;
  embeddedMode?: string | null;
  keepBankOpenOnFinish?: boolean;
  failureKey?: string;
  stopCheck?: (delegate: ActiveDelegate) => string | null;
  onComplete?: (outcome: DelegateOutcome) => number | void;
}

export interface ActiveDelegate {
  scriptName: string;
  reason: string;
  bot: unknown;
  startedAt: number;
  maxMinutes: number;
  finished: boolean;
  failed: boolean;
  finishReason: string;
  stopCheck: ((delegate: ActiveDelegate) => string | null) | null;
  onComplete: ((outcome: DelegateOutcome) => number | void) | null;
}

export interface ModeMeta {
  mode: string;
  busy: boolean;
  watchdogWaiting: boolean;
  allowSustain: boolean | ((job: unknown) => boolean);
  allowBankFood: boolean | ((job: unknown) => boolean);
  allowClean: boolean | ((job: unknown) => boolean);
  tick: (() => Promise<void>) | null;
}

export interface ActivityDefinition<TPlan = unknown> {
  id: string;
  category: string;
  isDelegate?: boolean;
  order?: number;
  canRun: (snap: AccountSnapshot, opts?: Record<string, unknown>) => TPlan | null;
  score: (snap: AccountSnapshot, plan: TPlan, opts?: Record<string, unknown>) => number;
  start: (snap: AccountSnapshot, plan: TPlan) => boolean | Promise<boolean>;
}

export interface ErrorTelemetryEntry {
  at: number;
  tag: string;
  msg: string;
  count: number;
}

export interface ErrorTelemetryState {
  total: number;
  counts: Map<string, number>;
  recent: ErrorTelemetryEntry[];
}

export interface QmDirective {
  type: "QM_SYNC_BANKS";
  syncId: string;
  expiresAt: number;
  pendingIds?: string[];
  from: string;
  name: string;
  world: number;
  at: number;
}

export interface MeshPeerState {
  peerId: string;
  name: string;
  normName: string;
  world: number;
  seq: number;
  mode: string;
  activityId: string;
  tile: WorldTile | null;
  side: "west" | "east" | "karamja" | "unknown";
  spotKey: string | null;
  spotClaimedAt: number;
  bankCoins?: number;
  coins?: number;
  meshRole?: "peer" | "quartermaster";
  qmEnabled?: boolean;
  qmEta?: { state: string; seconds: number | null; tiles?: number | null; sampledAt: number; rev: number; target: [number, number, number] };
  at: number;
}

export interface MeshPacket {
  v: number;
  seq?: number;
  world?: number;
  type:
    | "HELLO"
    | "HEARTBEAT"
    | "CLAIM_SPOT"
    | "BYE"
    | "INTEL_PRICE"
    | "INTEL_VENDOR_REJECT"
    | "INTEL_SNAPSHOT"
    | "SUPPLY_DIGEST"
    | "TX_READY"
    | "TX_DONE"
    | "TX_CANCEL"
    | "QM_SYNC_BANKS"
    | "QM_AUDIT_DONE"
    | "QM_ASK_FREE"
    | "QM_FREE"
    | "QM_PING"
    | "QM_ACCEPT"
    | "QM_DECLINE"
    | "QM_READY";
  from: string;
  to?: string;
  name?: string;
  at: number;
  peer?: MeshPeerState;
  spotKey?: string | null;
  label?: string;
  npc?: string;
  vendor?: string;
  id?: number;
  unit?: number;
  until?: number;
  prices?: { vendor: string; id: number; unit: number; at: number }[];
  rejects?: string[];
  oos?: [string, number][];
  shopOos?: [string, number][];
  digest?: MeshSupplyDigest;
  txId?: string;
  syncId?: string;
  pendingIds?: string[];
  doneIds?: string[];
  status?: string;
  itemId?: number;
  itemName?: string;
  category?: "quest" | "tool" | "food" | "gp";
  qty?: number;
  actualQty?: number;
  noted?: boolean;
  bankName?: string;
  bankTile?: WorldTile;
  freeSlots?: number;
  expiresAt?: number;
  reason?: string;
  items?: [number, number, string][];
}

export interface MeshSupplyDigest {
  peerId: string;
  name: string;
  normName: string;
  world: number;
  side: "west" | "east" | "karamja" | "unknown";
  role: "both" | "donor" | "receiver";
  tile: WorldTile | null;
  gearNeeds?: [number, number, "tool" | "combat", number][];
  coins?: number;
  at: number;
}

export interface MeshTransferState {
  txId: string;
  role: "donor" | "receiver";
  phase: "prep_bank" | "rendezvous" | "trade" | "finish";
  peerId: string;
  peerName: string;
  isQmBundle?: boolean;
  bundle?: { id: number; qty: number; actualQty: number; name: string; itemIds: number[]; noted: boolean; preHeld: number }[];
  itemId: number;
  itemName: string;
  itemIds: number[];
  category: "quest" | "tool" | "food" | "gp";
  qty: number;
  actualQty: number;
  noted: boolean;
  bankName: string;
  bankTile: WorldTile;
  peerReady: boolean;
  peerFreeSlots: number;
  startedAt: number;
  arrivedAt: number;
  lastRequestAt: number;
  lastReadySentAt?: number;
  walkFails?: number;
  bankFails?: number;
  confirmed: boolean;
  preHeld: number;
  rev?: number;
  collect?: boolean;
  agreement?: { id: number; actualQty: number; itemIds: number[]; preHeld: number }[];
}

export interface NativeQuestJob {
  type: "native_quest";
  aioId: string;
  questName: string;
  reason: string;
  phase: string;
  stage: string;
  startedAt: number;
  lastProgressAt: number;
  lastRealSig: string;
  varpChanges: number;
  journalDirty: boolean;
  journalAt: number;
  journalText: string;
  stepFails: number;
  beforeAudit?: boolean;
  data: Record<string, unknown>;
}

export interface NativeQuestDefinition {
  aioId: string;
  name: string;
  allowCrossWwm: boolean;
  side: "east" | "west" | "both";
  step: (bot: unknown, job: NativeQuestJob) => Promise<"in_progress" | "complete" | "abort" | "abort_missing_items" | "abort_missing_prereq">;
  onFinish?: (bot: unknown, job: NativeQuestJob, completed: boolean) => Promise<void>;
}
