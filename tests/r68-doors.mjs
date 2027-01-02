// Shared door/gate opening (openBlockingDoor, interactReachable, openNearbyDoor) and reachable-first combat targeting.
import assert from "node:assert/strict";
import test from "node:test";

class Tile { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }

let playerTile = new Tile(3200, 3200, 0);
let locs = [];
let npcs = [];
let reachFn = () => false;
let walkCalls = [];
let walkResult = false;
let doorLogs = [];

const makeLocQuery = () => {
  let pred = () => true;
  let list = () => locs.map((l) => l.look()).filter(pred);
  return {
    where(fn) { pred = fn; return this; },
    withinOf(t, r) {
      const prev = pred;
      pred = (l) => prev(l) && Math.max(Math.abs(l.tile().x - t.x), Math.abs(l.tile().z - t.z)) <= r;
      return this;
    },
    results() { return list(); },
    nearest() { return list()[0] ?? null; }
  };
};

const makeNpcQuery = () => {
  let pred = () => true;
  return {
    name(...names) {
      const set = new Set(names.map((s) => s.toLowerCase()));
      const prev = pred;
      pred = (n) => prev(n) && set.has(n.name.toLowerCase());
      return this;
    },
    withinOf() { return this; },
    where(fn) {
      const prev = pred;
      pred = (n) => prev(n) && fn(n);
      return this;
    },
    nearest() { return npcs.filter(pred)[0] ?? null; }
  };
};

globalThis.__rs2b0t = {
  apiVersion: 1,
  Tile,
  NAV_WITH_TELES: {},
  ENT_NPC_IDS: new Set(),
  isEntNpcId: () => false,
  depositAllExcept: async () => true,
  withdrawOp: async () => null,
  Bank: { isOpen: () => false, waitReady: async () => true },
  Banking: { open: async () => false },
  ChatDialog: { isOpen: () => false, canContinue: () => false, options: () => [] },
  Equipment: { items: () => [], contains: () => false },
  Execution: { delayTicks: async () => {}, delayUntil: async (fn) => !!fn() },
  Game: { tile: () => playerTile, inCombat: () => false, ingame: () => true },
  GroundItems: { query: () => ({ withinOf: () => ({ where: () => ({ nearest: () => null }) }) }) },
  Inventory: { items: () => [], countById: () => 0, free: () => 28, isFull: () => false },
  Locs: { query: makeLocQuery },
  Npcs: { query: makeNpcQuery },
  Players: { query: () => ({}) },
  Prayer: { available: () => false, active: () => false, set: async () => {} },
  Quests: { points: () => 0 },
  Reachability: {
    canReach: (t, opts) => reachFn(t, opts),
    walkable: () => true,
    probeable: () => true
  },
  Shop: { isOpen: () => false },
  Skills: { xp: () => 0, level: () => 1, effective: () => 1, hpFraction: () => 1 },
  Special: {},
  Trade: { active: () => false },
  Traversal: {
    walkResilient: async (t, opts) => { walkCalls.push([t, opts]); return walkResult; },
    walkTo: async () => false
  },
  events: { on: () => () => {} },
  reader: {}
};

const { clearDoorCooldowns, interactReachable, isDoorOnCooldown, openBlockingDoor } = await import("../src/core/abiHelpers.js");
const { openNearbyDoor } = await import("../src/quests/helpers.js");
const { combatCannonMethods } = await import("../src/activities/combat/combatCannon.js");

const mkDoor = (name, x, z, actions, onOpen = () => {}) => {
  let acts = [...actions];
  const t = new Tile(x, z, 0);
  const clicked = [];
  const interact = async (op) => {
    clicked.push(op);
    if (op === "Open") {
      onOpen();
      if (onOpen.change !== false)
        acts = ["Close"];
    }
    return true;
  };
  // As in the client: what a query returns keeps the actions of that moment, whatever becomes of the door
  const look = () => {
    const seen = [...acts];
    return { name, tile: () => t, actions: () => seen, interact };
  };
  return { clicked, tile: () => t, look, shut: () => { acts = ["Open"]; } };
};

test("openBlockingDoor prefers reachable midpoint door over closer wrong-room door and skips Close", async () => {
  clearDoorCooldowns();
  playerTile = new Tile(3200, 3200, 0);
  const target = new Tile(3208, 3200, 0);
  let targetOpen = false;
  reachFn = (t) => t.x === 3208 ? targetOpen : true;

  const closeDoor = mkDoor("Door", 3200, 3201, ["Close"]); // already open -> ignored
  const wrongRoom = mkDoor("Door", 3199, 3200, ["Open"]); // closer to player, away from target
  const midDoor = mkDoor("Door", 3204, 3200, ["Open"], () => { targetOpen = true; });
  locs = [closeDoor, wrongRoom, midDoor];

  const bot = { status: "", log: (m) => doorLogs.push(m) };
  assert.equal(await openBlockingDoor(target, { bot, radius: 10 }), true);
  assert.deepEqual(closeDoor.clicked, []);
  assert.deepEqual(wrongRoom.clicked, []);
  assert.deepEqual(midDoor.clicked, ["Open"]);
});

test("openBlockingDoor cools down a locked door after two unsuccessful tries", async () => {
  clearDoorCooldowns();
  doorLogs = [];
  playerTile = new Tile(3200, 3200, 0);
  const target = new Tile(3206, 3200, 0);
  reachFn = (t) => t.x !== 3206;

  const locked = mkDoor("Door", 3203, 3200, ["Open"], Object.assign(() => {}, { change: false }));
  locs = [locked];
  const bot = { status: "", log: (m) => doorLogs.push(m) };

  assert.equal(await openBlockingDoor(target, { bot, now: 1000, cooldownMs: 60000 }), false);
  assert.equal(isDoorOnCooldown(locked.tile(), 1000), false);
  assert.equal(await openBlockingDoor(target, { bot, now: 2000, cooldownMs: 60000 }), false);
  assert.equal(isDoorOnCooldown(locked.tile(), 2000), true);
  assert.equal(locked.clicked.length, 2);
  assert.ok(doorLogs.some((m) => /door blocked/i.test(m)));

  // Third call during cooldown skips clicking the locked door
  assert.equal(await openBlockingDoor(target, { bot, now: 5000, cooldownMs: 60000 }), false);
  assert.equal(locked.clicked.length, 2);
  // After cooldown expires it is eligible again
  assert.equal(isDoorOnCooldown(locked.tile(), 70000), false);
});

test("interactReachable skips doors when reachable, opens door, respects allowWalk:false, and blocks clicking through walls", async () => {
  clearDoorCooldowns();
  walkCalls = [];
  walkResult = false;
  playerTile = new Tile(3200, 3200, 0);
  const npcTile = new Tile(3206, 3200, 0);
  let npcClicked = 0;
  const npc = { name: "Guard", tile: () => npcTile, valid: () => true, interact: async () => { npcClicked++; return true; } };

  // 1. Already reachable -> direct interact, no door/walk
  reachFn = () => true;
  locs = [];
  assert.equal(await interactReachable(npc, ["Attack"]), true);
  assert.equal(npcClicked, 1);
  assert.equal(walkCalls.length, 0);

  // 2. Unreachable with door -> opens door then attacks without walking
  let open = false;
  reachFn = (t) => t.x === 3206 ? open : true;
  locs = [mkDoor("Gate", 3203, 3200, ["Open"], () => { open = true; })];
  assert.equal(await interactReachable(npc, ["Attack"]), true);
  assert.equal(npcClicked, 2);
  assert.equal(walkCalls.length, 0);

  // 3. Unreachable, no door, allowWalk: false -> does not walk and does not click through wall
  locs = [];
  reachFn = () => false;
  assert.equal(await interactReachable(npc, ["Attack"], { allowWalk: false }), false);
  assert.equal(walkCalls.length, 0);
  assert.equal(npcClicked, 2);

  // 4. Unreachable, no door, allowWalk: true -> short Traversal.walkResilient leg
  assert.equal(await interactReachable(npc, ["Attack"], { allowWalk: true, walkTimeoutMs: 5000 }), false);
  assert.equal(walkCalls.length, 1);
  assert.equal(walkCalls[0][1].timeoutMs, 5000);
  assert.equal(walkCalls[0][1].attempts, 1);
});

test("openNearbyDoor delegates cleanly with backwards-compatible signature", async () => {
  clearDoorCooldowns();
  playerTile = new Tile(3200, 3200, 0);
  reachFn = () => true;
  const gate = mkDoor("Prison door", 3202, 3200, ["Open"]);
  locs = [gate];
  assert.equal(await openNearbyDoor({ status: "" }, new Tile(3202, 3200, 0), 6), true);
  assert.deepEqual(gate.clicked, ["Open"]);
});

test("a door that falls shut again can be opened every time", async () => {
  clearDoorCooldowns();
  playerTile = new Tile(3200, 3200, 0);
  reachFn = () => true;
  const door = mkDoor("Door", 3201, 3200, ["Open"]);
  locs = [door];
  for (let visit = 1; visit <= 4; visit++) {
    door.shut();
    assert.equal(await openNearbyDoor({ status: "" }, door.tile(), 6), true);
    assert.equal(door.clicked.length, visit);
  }
});

test("a door that lets the bot through and shuts behind it counts as opened", async () => {
  clearDoorCooldowns();
  playerTile = new Tile(3200, 3200, 0);
  reachFn = (t) => (t.x <= 3200) === (playerTile.x <= 3200); // a wall between 3200 and 3201
  const door = mkDoor("Prison door", 3201, 3200, ["Open"], Object.assign(() => { playerTile = new Tile(playerTile.x <= 3200 ? 3201 : 3200, 3200, 0); }, { change: false }));
  locs = [door];
  for (let visit = 1; visit <= 3; visit++) {
    assert.equal(await openNearbyDoor({ status: "" }, door.tile(), 6), true);
    assert.equal(isDoorOnCooldown(door.tile()), false);
  }
  assert.equal(door.clicked.length, 3);
});

test("walking up to a locked door is not taken for going through it, and old failures are forgotten", async () => {
  clearDoorCooldowns();
  playerTile = new Tile(3200, 3200, 0);
  reachFn = (t) => t.x <= 3203;
  const locked = mkDoor("Door", 3204, 3200, ["Open"], Object.assign(() => { playerTile = new Tile(3203, 3200, 0); }, { change: false }));
  locs = [locked];
  const target = new Tile(3206, 3200, 0);
  assert.equal(await openBlockingDoor(target, { now: 1000 }), false);
  assert.equal(await openBlockingDoor(target, { now: 1000 + 200000 }), false);
  assert.equal(isDoorOnCooldown(locked.tile(), 1000 + 200000), false);
  assert.equal(await openBlockingDoor(target, { now: 1000 + 201000 }), false);
  assert.equal(isDoorOnCooldown(locked.tile(), 1000 + 201000), true);
});

test("the door in the wall is taken from its far side too, not a closer one that leads nowhere", async () => {
  clearDoorCooldowns();
  playerTile = new Tile(3200, 3200, 0);
  let open = false;
  reachFn = (t) => t.x <= 3203 || open; // the door stands on 3204: from here only the tile before it can be reached
  const wall = mkDoor("Door", 3204, 3200, ["Open"], () => { open = true; });
  const other = mkDoor("Door", 3200, 3204, ["Open"]);
  locs = [other, wall];
  assert.equal(await openBlockingDoor(new Tile(3207, 3200, 0), { radius: 10 }), true);
  assert.equal(wall.clicked.length, 1);
  assert.equal(other.clicked.length, 0);
});

const mkNpc = (name, x, targetsMe = false) => ({
  name,
  tile: () => new Tile(x, 3200, 0),
  valid: () => true,
  inCombat: false,
  targetsMe: () => targetsMe,
  targetsAnotherPlayer: () => false
});
const fightJob = () => ({ tier: { target: "Guard", anchor: new Tile(3200, 3200, 0), radius: 10 } });

test("out of reach, only an attacker or one behind a door is fought", () => {
  clearDoorCooldowns();
  playerTile = new Tile(3200, 3200, 0);
  reachFn = (t) => t.x <= 3203;
  const caged = mkNpc("Guard", 3207);
  npcs = [caged];
  locs = [];
  assert.equal(combatCannonMethods.combatTarget(fightJob()), null); // waits for the next one

  locs = [mkDoor("Gate", 3204, 3200, ["Open"])];
  assert.equal(combatCannonMethods.combatTarget(fightJob()), caged);
  locs = [mkDoor("Gate", 3212, 3200, ["Open"])]; // on the far side of the cage
  assert.equal(combatCannonMethods.combatTarget(fightJob()), null);

  locs = [];
  const shooter = mkNpc("Guard", 3206, true);
  npcs = [caged, shooter];
  assert.equal(combatCannonMethods.combatTarget(fightJob()), shooter);
  const near = mkNpc("Guard", 3202);
  npcs = [caged, shooter, near];
  assert.equal(combatCannonMethods.combatTarget(fightJob()), near);
});

const caster = (o = {}) => ({
  ...combatCannonMethods, turnsBackFromFight: async () => false, settings: { num: (k, d) => d, bool: (k, d) => d }, fightSkill: (j) => j.style, styleTrainingTier: () => null, checkJobSkillGoal: () => null,
  combatXp: () => 0, combatLoot: () => null, trainingKitHeld: () => true, leaveFightForQm: () => false, readyToStrike: async () => true, heldFood: () => null, log() {}, recordError() {}, ...o
});

test("magic opens the door to its target instead of casting at the wall", async () => {
  clearDoorCooldowns();
  playerTile = new Tile(3200, 3200, 0);
  let open = false, casts = 0;
  reachFn = (t) => t.x <= 3203 || open;
  globalThis.__rs2b0t.Game.castOnNpc = async () => { casts++; };
  const gate = mkDoor("Gate", 3204, 3200, ["Open"], () => { open = true; });
  locs = [gate];
  npcs = [mkNpc("Guard", 3207)];
  const job = { ...fightJob(), phase: "fight", style: "magic", spell: "Wind Strike", idle: 0, lastXp: 0, lastXpAt: Date.now() };
  const bot = caster({ activeJob: job });
  await bot.combatFight(job);
  assert.deepEqual([gate.clicked.length, casts], [1, 0]);
  await bot.combatFight(job);
  assert.deepEqual([gate.clicked.length, casts], [1, 1]);

  open = false; locs = []; // an attacker behind a fence is answered from where the bot stands
  npcs = [mkNpc("Guard", 3207, true)];
  await bot.combatFight(job);
  assert.equal(casts, 2);
});

test("with a bow the bot shoots back at an attacker behind a fence, and does not walk", async () => {
  clearDoorCooldowns();
  walkCalls = [];
  playerTile = new Tile(3200, 3200, 0);
  reachFn = (t) => t.x <= 3203;
  locs = [];
  let shots = 0;
  npcs = [{ ...mkNpc("Guard", 3206, true), interact: async () => { shots++; return true; } }];
  const job = { ...fightJob(), phase: "fight", style: "ranged", idle: 0, lastXp: 0, lastXpAt: Date.now() };
  await caster({ activeJob: job }).combatFight(job);
  assert.deepEqual([shots, walkCalls.length], [1, 0]);
});

test("combatTarget prefers reachable targets before falling back to unreachable targets", () => {
  const blocked = mkNpc("Guard", 3201, false);
  const clear = mkNpc("Guard", 3205, false);
  npcs = [blocked, clear];
  reachFn = (t) => t.x === 3205;

  const job = { tier: { target: "Guard", anchor: new Tile(3200, 3200, 0), radius: 10 } };
  assert.equal(combatCannonMethods.combatTarget(job), clear);

  // Only unreachable left -> falls back so interactReachable can open the door
  npcs = [blocked];
  locs = [mkDoor("Door", 3204, 3200, ["Open"])];
  assert.equal(combatCannonMethods.combatTarget(job), blocked);
});

test("openBankReady opens blocking door and retries Banking.open once on failure", async () => {
  clearDoorCooldowns();
  playerTile = new Tile(3200, 3200, 0);
  let openCalls = 0;
  let doorOpened = false;
  reachFn = () => true;
  locs = [mkDoor("Door", 3201, 3200, ["Open"], () => { doorOpened = true; })];
  globalThis.__rs2b0t.Banking.open = async () => {
    openCalls++;
    return doorOpened;
  };
  const { navigationMethods } = await import("../src/services/navigation/navigation.js");
  const bot = { status: "", log() {} };
  assert.equal(await navigationMethods.openBankReady.call(bot), true);
  assert.equal(openCalls, 2);
  assert.equal(doorOpened, true);
});
