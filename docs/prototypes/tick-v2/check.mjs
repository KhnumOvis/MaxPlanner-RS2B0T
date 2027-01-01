import test from "node:test";
import assert from "node:assert/strict";
import { gatherClock } from "./src/core/tickManipulation/timing.js";
import { tryTickGather } from "./src/core/tickManipulation/controller.js";
import { inventoryPlan as preview } from "./src/core/tickManipulation/inventory.js";
const inventoryPlan = f => preview(f,{bool:()=>true});
import { frame, replay, simulate } from "./replay.mjs";

function setup(frames = [frame(0)]) {
  const job = { training: true, source: {} };
  const port = replay(frames);
  const bot = { activeJob: job, tickGatherPort: port, settings: { bool: () => true, str: () => "training" },
    hasUrgentQmInterrupt: () => false };
  return { bot, job, port, run: (m = "Chop down") => tryTickGather(bot, job, {}, m) };
}
test("disabled, absent client, unsupported method and supply work fall back", async () => {
  const {bot, job, run, port} = setup();
  assert.equal(await run("Net"), false);
  for (const k of ["qmJob","levelUpFor","isQuest","coalResupply"]) {
    job[k] = true; assert.equal(await run(), false); delete job[k];
  }
  bot.settings.bool = () => false; assert.equal(await run(), false);
  bot.settings.bool = () => true; delete bot.tickGatherPort;
  assert.equal(await run(), false); assert.deepEqual(port.writes, []);
});
test("gear, capacity and distance preflight", async () => {
  for (const patch of [{log:null},{knife:2},{canFletch:false},{freeSlots:0},{inRange:false}])
    assert.equal(await setup([frame(0, patch)]).run(), false);
});
test("single write, duplicate tick ignored, stop on progress", async () => {
  const {run,port} = setup([frame(0),frame(0),frame(1,{newAnim:1248}),frame(2),frame(3,{progress:true})]);
  assert.equal(await run(), true);
  assert.deepEqual(port.writes, [[0,[["use",1,2],["make",8889],["close"],["Chop down"]]]]);
});
test("harpoon gets a separate +2 follow, fly does not", () => {
  assert.equal(simulate("Harpoon",[0],9).ops,15);
  assert.equal(simulate("Lure",[0],9).ops,12);
  assert.equal(simulate("Harpoon",[2],9).stop,"late follow");
});
test("one flight even on burst, dual timeout", () => {
  const c = gatherClock();
  c.step(frame(0),"Lure");
  assert.equal(c.step(frame(5,{ms:40}),"Lure"),null);
  assert.equal(c.step(frame(6,{ms:1800}),"Lure").stop,"timeout");
});
test("two accounts learn independently and six new samples replace old ones", () => {
  const a = gatherClock(), b = gatherClock();
  for (const lag of [2,0,0,0,0,0,0]) {
    a.resetTarget(); a.step(frame(0),"Lure"); a.step(frame(lag+1,{newAnim:1248}),"Lure");
    if (lag) { assert.equal(a.estimate(),2); assert.equal(b.estimate(),0); }
  }
  assert.equal(a.estimate(),0);
});
test("lost target, urgent work or replacement job suppress duplicate ordinary click", async () => {
  const {bot,run,port} = setup([frame(0),frame(1,{safe:false}),frame(3)]);
  assert.equal(await run(),true); assert.equal(port.writes.length,1);
  const urgent = setup(); urgent.bot.hasUrgentQmInterrupt = () => true;
  assert.equal(await urgent.run(),true); assert.equal(urgent.port.writes.length,0);
  const swapped = setup(); swapped.bot.activeJob = {};
  assert.equal(await swapped.run(),true); assert.equal(swapped.port.writes.length,0);
});
test("uncertain write backs off for three normal passes", async () => {
  const {port,run} = setup();
  port.drive = async () => { throw Error("disconnect"); };
  assert.equal(await run(),true);
  for (let i=0;i<3;i++) assert.equal(await run(),false);
  assert.equal(await run(),true);
});
test("overlapping requests cannot acquire a second lease", async () => {
  const {port,run} = setup();
  await Promise.all([run(),run()]); assert.equal(port.writes.length,1);
});
test("inventory delta plus time, protected slots and exclusive budget", () => {
  const f = frame(3,{mode:"cook",raw:3,previousRaw:4,keep:2,rawSlot:6,lastWrite:0,opsUsed:0});
  assert.equal(inventoryPlan(f).length,1);
  for (const patch of [{tick:2},{raw:2},{raw:4},{menu:true},{opsUsed:1}])
    assert.deepEqual(inventoryPlan({...f,...patch}),[]);
  f.mode="drop"; f.items=Array.from({length:13},(_,slot)=>({slot,disposable:true,reserved:slot===0}));
  assert.deepEqual(inventoryPlan(f).map(x=>x[1]),[3,4,5,6,7]);
  f.items.splice(3,5);
  assert.deepEqual(inventoryPlan(f).map(x=>x[1]),[8,9,10,11,12]);
});
