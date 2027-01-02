// A bulk gathering job ends when it has what the plan was short of: the goods go to the bank, and the plan is made again.
import assert from "node:assert/strict";
import test from "node:test";
let pack, bank, open, fails, refused, stuck;
const none = () => null, loose = (o = {}) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : none) });
const rows = (m) => [...m].filter(([, n]) => n > 0).map(([id, count]) => ({ id, count, name: `item ${id}` }));
globalThis.__rs2b0t = new Proxy({
  apiVersion: 1, LoopingBot: class {}, Tile: class { constructor(x, z, level = 0) { Object.assign(this, { x, z, level }); } }, Execution: { delayTicks: async () => {}, delayUntil: async (f) => f(), noteProgress() {} },
  Skills: loose({ level: () => 99, xp: () => 0 }), Game: loose(), Equipment: loose({ items: () => [] }), depositAllExcept: () => () => true,
  Inventory: loose({ items: () => rows(pack), countById: (id) => pack.get(id) ?? 0 }),
  Bank: loose({ isOpen: () => open, items: () => rows(bank), close: async () => { open = false; return true; }, depositAllMatching: async () => { if (refused > 0) { refused--; return; } for (const [id, n] of [...pack]) if (id !== stuck) { bank.set(id, (bank.get(id) ?? 0) + n); pack.delete(id); } } })
}, { get: (t, k) => (k in t ? t[k] : loose()) });
const { MaxPlanner } = await import("../src/MaxPlanner.js");

function bot(job, { stocked = 0, carried = 0, perRound = 1, trip = 27 } = {}) {
  pack = new Map(carried ? [[job.id, carried]] : []); bank = new Map(stocked ? [[job.id, stocked]] : []); open = false; fails = refused = 0; stuck = null;
  const b = new MaxPlanner();
  const work = async () => { if ((pack.get(job.id) ?? 0) >= trip) { await b.goToOpenBank(); await Bank.depositAllMatching(); await b.closeBankAndSync(); } else { pack.set(job.id, (pack.get(job.id) ?? 0) + perRound); b.made += perRound; } };
  const Bank = globalThis.__rs2b0t.Bank;
  Object.assign(b, { made: 0, logs: [], log(m) { this.logs.push(m); }, settings: { bool: (k, d) => d, num: (k, d) => d, str: (k, d) => d }, canTravelTo: () => true, writeMeshBankCache() {}, goToOpenBank: async () => { if (fails-- > 0) return false; open = true; return true; },
    doWoodcutting: work, doFishing: work, doMining: work, doFlaxSpin: work, activeJob: job, needsReaudit: false, cachedBankOnly: new Map(bank), wantedMap: new Map([[job.id, job.qty ?? 1]]) });
  return b;
}
async function run(b, rounds = 2000) { let i = 0; for (; i < rounds && b.activeJob; i++) await b.runGatherJob(); return i; }
const source = (kind) => ({ kind, tile: { x: 1, z: 1, level: 0 }, label: kind });

test("wood, fish, ore and bow strings: as many as needed, in the bank, and the plan is asked again", async () => {
  for (const [kind, id] of [["woodcutting", 1515], ["fishing", 377], ["mining", 453], ["flax_spin", 1777]]) for (const o of [{}, { stocked: 400 }, { carried: 5 }, { stocked: 400, carried: 27 }]) {
    const b = bot({ id, qty: 60, source: source(kind) }, o);
    await run(b);
    assert.equal(b.activeJob, null, kind); assert.equal(b.needsReaudit, true); assert.equal(b.made, 60, `${kind} ${JSON.stringify(o)}`);
    assert.equal(bank.get(id), 60 + (o.stocked ?? 0) + (o.carried ?? 0)); assert.equal(pack.size, 0);
  }
});
test("more than one at a time, and a bank that does not open at once", async () => {
  const b = bot({ id: 1515, qty: 10, source: source("woodcutting") }, { perRound: 3 }); fails = 4;
  await run(b);
  assert.equal(b.made, 12); assert.equal(bank.get(1515), 12); assert.equal(b.activeJob, null);
});
test("one short is not enough", async () => {
  const b = bot({ id: 1515, qty: 10, source: source("woodcutting") });
  await run(b, 10); assert.equal(b.made, 10); assert.ok(b.activeJob); await run(b, 1); assert.equal(b.activeJob, null);
});
test("a bank that takes nothing for a while: the job waits, gathers no more and ends once", async () => {
  for (const passes of [3, 4, 11]) { // three passes are one try
    const b = bot({ id: 1515, qty: 10, source: source("woodcutting") }, { stocked: 7 }); refused = passes;
    let ended = 0;
    for (let i = 0; i < 40; i++) {
      const had = b.activeJob; await b.runGatherJob(); if (had && !b.activeJob) ended++;
      assert.ok(b.made <= 10); assert.equal((bank.get(1515) ?? 0) + (pack.get(1515) ?? 0), 7 + b.made);
      if (pack.get(1515) > 0) assert.ok(b.activeJob, "not over while the goods are in the pack");
      if (!b.activeJob) break;
    }
    assert.equal(ended, 1); assert.equal(b.made, 10); assert.equal(bank.get(1515), 17); assert.equal(b.needsReaudit, true); assert.equal(b.logs.length, 0);
  }
});
test("a bank that never takes it: the job gives up after five tries, and the goods still count", async () => {
  const b = bot({ id: 1515, qty: 10, source: source("woodcutting") }); refused = Infinity;
  const rounds = await run(b, 100);
  assert.equal(rounds, 15); assert.equal(b.activeJob, null); assert.equal(b.made, 10); assert.equal(b.bankStock.get(1515), 10); assert.equal(b.logs.length, 1);
});
test("something else that stays in the pack does not hold the job up", async () => {
  const b = bot({ id: 1515, qty: 10, source: source("woodcutting") }); pack.set(4251, 1); stuck = 4251;
  assert.equal(await run(b, 100), 11); assert.equal(bank.get(1515), 10); assert.equal(pack.get(4251), 1);
});
test("training goes on, whatever number is in the job", async () => {
  for (const extra of [{ training: true }, { training: true, levelUpFor: 1515, levelUpSkill: "woodcutting", levelUpTarget: 100 }]) {
    const b = bot({ id: 1521, qty: 10, source: source("woodcutting"), ...extra });
    b.checkJobSkillGoal = () => null;
    await run(b, 200); assert.ok(b.activeJob); assert.equal(b.needsReaudit, false);
  }
});
