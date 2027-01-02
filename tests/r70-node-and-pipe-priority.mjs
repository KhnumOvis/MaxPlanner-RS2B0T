// Mesh per-node gathering delegation (rocks/trees) and hybrid Agility-first Gnome pipe queueing.
import assert from "node:assert/strict";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }
globalThis.__rs2b0t = {
  apiVersion: 1,
  Tile,
  NAV_WITH_TELES: {},
  ENT_NPC_IDS: new Set(),
  isEntNpcId: () => false,
  depositAllExcept: async () => true,
  withdrawOp: async () => null,
  Bank: { isOpen: () => false },
  ChatDialog: { isOpen: () => false, canContinue: () => false, options: () => [] },
  Equipment: { items: () => [], contains: () => false },
  Execution: { delayTicks: async () => {}, delayUntil: async (fn) => !!fn() },
  Game: { tile: () => new Tile(3285, 3368, 0), inCombat: () => false, ingame: () => true },
  Inventory: { items: () => [], countById: () => 0, free: () => 28 },
  Locs: { query: () => ({}) },
  Npcs: { query: () => ({}) },
  Players: { query: () => ({}) },
  Reachability: { canReach: () => true, walkable: () => true, probeable: () => true },
  Shop: { isOpen: () => false },
  Skills: { xp: () => 0, level: () => 25, effective: () => 25, hpFraction: () => 1 },
  Special: {},
  Trade: { active: () => false },
  Traversal: { walkResilient: async () => true, walkTo: async () => true },
  events: { on: () => () => {} },
  reader: {}
};

const {
  NODE_CLAIM_TTL_MS,
  PIPE_ANTI_STARVE_MS,
  assignNodesForPeers,
  nodeKeyForTile,
  pickDelegatedNode,
  rankGnomePipeQueue,
  sharedSiteMethods
} = await import("../src/mesh/sharedSites.js");

const mkNode = (x, z, level = 0) => ({ tile: () => new Tile(x, z, level), id: `${x},${z}` });

test("assignNodesForPeers splits 6 rocks disjointly across 3 peers and gives a lone peer all 6", () => {
  const rocks = [
    mkNode(3285, 3368),
    mkNode(3286, 3368),
    mkNode(3287, 3368),
    mkNode(3285, 3369),
    mkNode(3286, 3369),
    mkNode(3287, 3369)
  ];
  const lone = assignNodesForPeers(rocks, [], "a");
  assert.equal(lone.length, 6);

  const peers = [{ peerId: "a" }, { peerId: "b" }, { peerId: "c" }];
  const sA = assignNodesForPeers(rocks, peers, "a").map((n) => n.id);
  const sB = assignNodesForPeers(rocks, peers, "b").map((n) => n.id);
  const sC = assignNodesForPeers(rocks, peers, "c").map((n) => n.id);
  assert.equal(sA.length, 2);
  assert.equal(sB.length, 2);
  assert.equal(sC.length, 2);
  assert.equal(new Set([...sA, ...sB, ...sC]).size, 6);
});

test("pickDelegatedNode avoids fresh peer node claims, expires stale ones, and falls back when slice is empty", () => {
  const now = 100000;
  const r1 = mkNode(3285, 3368);
  const r2 = mkNode(3286, 3368);
  const k1 = nodeKeyForTile(r1.tile(), 440);
  const here = new Tile(3285, 3368, 0);

  // Fresh peer claim on r1 pushes us to r2
  const pFresh = [{ peerId: "peer-b", nodeKey: k1, nodeAt: now - 2000 }];
  const res1 = pickDelegatedNode([r1, r2], pFresh, "peer-a", here, { now, nodeId: 440 });
  assert.equal(res1.node, r2);
  assert.equal(res1.delegated, true);

  // Stale peer claim (> NODE_CLAIM_TTL_MS) releases r1
  const pStale = [{ peerId: "peer-b", nodeKey: k1, nodeAt: now - NODE_CLAIM_TTL_MS - 1000 }];
  const res2 = pickDelegatedNode([r1, r2], pStale, "peer-a", here, { now, nodeId: 440 });
  assert.equal(res2.node, r1);

  // Only one node left (even if claimed by peer) -> idle-free fallback still returns it
  const res3 = pickDelegatedNode([r1], pFresh, "peer-a", here, { now, nodeId: 440 });
  assert.equal(res3.node, r1);
});

test("rankGnomePipeQueue prioritizes skipped-first, anti-starvation, highest Agility, then FIFO and peerId", () => {
  const now = 1000000;

  // Higher Agility beats lower Agility when both arrive together
  const lowVsHigh = rankGnomePipeQueue(
    { peerId: "a", agilityLevel: 10, claimedAt: now - 1000, waitedMs: 1000 },
    [{ peerId: "b", levels: { agility: 39 }, spotClaimedAt: now - 500, waitedMs: 500 }],
    { now }
  );
  assert.equal(lowVsHigh.rank, 1);
  assert.equal(lowVsHigh.reason, "higher_level");

  const highVsLow = rankGnomePipeQueue(
    { peerId: "b", agilityLevel: 39, claimedAt: now - 500, waitedMs: 500 },
    [{ peerId: "a", levels: { agility: 10 }, spotClaimedAt: now - 1000, waitedMs: 1000 }],
    { now }
  );
  assert.equal(highVsLow.rank, 0);
  assert.equal(highVsLow.reason, "clear");

  // Anti-starvation: low-level bot waiting >= PIPE_ANTI_STARVE_MS beats freshly arrived level 39
  const starvingLow = rankGnomePipeQueue(
    { peerId: "a", agilityLevel: 5, claimedAt: now - PIPE_ANTI_STARVE_MS, waitedMs: PIPE_ANTI_STARVE_MS },
    [{ peerId: "b", levels: { agility: 39 }, spotClaimedAt: now - 1000, waitedMs: 1000 }],
    { now }
  );
  assert.equal(starvingLow.rank, 0);

  const freshHigh = rankGnomePipeQueue(
    { peerId: "b", agilityLevel: 39, claimedAt: now - 1000, waitedMs: 1000 },
    [{ peerId: "a", levels: { agility: 5 }, spotClaimedAt: now - PIPE_ANTI_STARVE_MS, waitedMs: PIPE_ANTI_STARVE_MS }],
    { now }
  );
  assert.equal(freshHigh.rank, 1);
  assert.equal(freshHigh.reason, "anti_starve");

  // Skipped last lap (via pipeMissed or PIPE_SKIP_BONUS_MS offset) beats everyone
  const skippedLow = rankGnomePipeQueue(
    { peerId: "a", agilityLevel: 1, claimedAt: now - 600000, pipeMissed: true, waitedMs: 500 },
    [{ peerId: "b", levels: { agility: 39 }, spotClaimedAt: now - PIPE_ANTI_STARVE_MS - 5000, waitedMs: PIPE_ANTI_STARVE_MS + 5000 }],
    { now }
  );
  assert.equal(skippedLow.rank, 0);
  assert.equal(skippedLow.reason, "skipped_first");

  // Equal Agility -> FIFO then peerId
  const tieLater = rankGnomePipeQueue(
    { peerId: "b", agilityLevel: 20, claimedAt: now - 1000, waitedMs: 1000 },
    [{ peerId: "a", levels: { agility: 20 }, spotClaimedAt: now - 2000, waitedMs: 2000 }],
    { now }
  );
  assert.equal(tieLater.rank, 1);
  assert.equal(tieLater.reason, "fifo");
});

test("sharedSiteMethods.meshClaimNode stores and clears nodeKey cleanly", () => {
  const bot = { ...sharedSiteMethods, mesh: { lastNodeKey: null, nodeClaimedAt: 0 } };
  bot.meshClaimNode("node:440:3285,3368,0", 5000);
  assert.equal(bot.mesh.lastNodeKey, "node:440:3285,3368,0");
  assert.equal(bot.mesh.nodeClaimedAt, 5000);
  bot.meshClaimNode(null, 6000);
  assert.equal(bot.mesh.lastNodeKey, null);
  assert.equal(bot.mesh.nodeClaimedAt, 0);
});
