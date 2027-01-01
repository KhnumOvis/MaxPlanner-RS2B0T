import test from "node:test";
import assert from "node:assert/strict";
import { SETTINGS } from "./src/settings.js";
import { captureTickPlan, tickDeficit, tickEligible } from "./src/core/tickManipulation/eligibility.js";
import { tryTickGather } from "./src/core/tickManipulation/controller.js";
import { inventoryPlan } from "./src/core/tickManipulation/inventory.js";
import { frame, replay } from "./replay.mjs";

function fixture(values={enableTickManipulation:true}) {
  const id=1519, job={id,qty:450,tickBulk:true,source:{kind:"woodcutting"}};
  const reports=[{need:[{id,qty:450}]}];
  const read=k=>values[k]??SETTINGS[k].default;
  const port=replay([frame(0),frame(1,{progress:true})]);
  const bot={settings:{bool:read,str:read,num:read},activeJob:job,reports,
    cachedBankOnly:new Map([[id,40]]),wantedMap:new Map([[id,450]]),
    tickGatherPort:port,hasUrgentQmInterrupt:()=>false};
  captureTickPlan(bot,reports,new Map([[id,50]]));
  const allowed=(held=10,method="Chop down")=>tickEligible(bot,job,method,()=>held,port);
  return {bot,job,port,values,allowed,run:()=>tryTickGather(bot,job,{},"Chop down",()=>10)};
}
test("schema defaults and master lock",()=>{
  assert.equal(fixture({}).allowed(),false);
  const {allowed,values}=fixture();
  assert.ok(allowed()); assert.ok(allowed(10,"Lure")); assert.ok(!allowed(10,"Harpoon"));
  values.tickHarpoon=true; assert.ok(allowed(10,"Harpoon"));
  values.tickWoodcutting=false; assert.ok(!allowed());
  values.tickFlyFishing=false; assert.ok(!allowed(10,"Lure"));
});
test("net demand accounts for already carried stock and bank transfers",()=>{
  const {bot,job,allowed,values}=fixture();
  assert.equal(tickDeficit(bot,job,10),450);
  bot.cachedBankOnly.set(job.id,440);
  assert.ok(allowed(10)); assert.ok(!allowed(11));
  values.tickMinDeficit=49; assert.ok(allowed(11));
  assert.equal(tickDeficit(bot,job,60),0);
  assert.equal(tickDeficit(bot,job,61),0);
});
test("stale, mixed and unidentified demand stays ordinary",()=>{
  for(const change of [x=>x.bot.reports=[],x=>x.job.qty=100,x=>x.bot.wantedMap.set(1519,500),
      x=>x.bot.needsReaudit=true,x=>x.job.tickBulk=false,x=>x.bot.fleetStock=new Map([[1519,1]]),
      x=>x.bot.pendingOrder={},x=>x.values.tickMinDeficit=0]){
    const x=fixture(); change(x); assert.ok(!x.allowed());
  }
});
test("mode matrix and adaptive evidence tied to route and method",()=>{
  for(const [mode,res,train] of [["resources",true,false],["training",false,true],
    ["both",true,true],["adaptive",false,false],["unknown",false,false]]){
    const x=fixture(); x.values.tickMode=mode; assert.equal(x.allowed(),res);
    x.job.training=true; assert.equal(x.allowed(),train);
  }
  const x=fixture(); x.values.tickMode="adaptive";
  const m={pairedRuns:3,normalRate:100,timedRate:120,route:"local"};
  x.port.metrics={"Chop down":m}; assert.ok(x.allowed()); assert.ok(!x.allowed(10,"Lure"));
  m.route="other"; assert.ok(!x.allowed()); m.route="local"; m.timedRate=95; assert.ok(!x.allowed());
});
test("mid-flight changes prevent another batch",async()=>{
  for(const interrupt of [x=>x.bot.skipRequest={},x=>x.bot.isPausedByPlayer=()=>true,
    x=>x.values.enableTickManipulation=false,x=>x.bot.wantedMap.clear()]){
    const x=fixture(); let writes=0, stopped=false;
    x.port.drive=async(t,m,b,step)=>{
      if(step(frame(0))?.ops) writes++;
      interrupt(x);
      assert.ok(step(frame(1,{newAnim:1248})).stop);
      stopped=!!step(frame(3)).stop;
    };
    assert.equal(await x.run(),true); assert.equal(writes,1); assert.ok(stopped);
  }
});
test("script cancellation propagates",async()=>{
  const x=fixture();
  x.port.drive=async()=>{throw Object.assign(Error("stop"),{name:"ScriptAborted"})};
  await assert.rejects(x.run(),{name:"ScriptAborted"});
});
test("inventory previews respect master and method switches",()=>{
  const {bot,values}=fixture();
  const f=frame(4,{opsUsed:0,lastWrite:0,mode:"drop",items:[{slot:6,disposable:true}]});
  assert.deepEqual(inventoryPlan(f,bot.settings),[]);
  values.tickDropping=true; assert.equal(inventoryPlan(f,bot.settings).length,1);
  values.enableTickManipulation=false; assert.deepEqual(inventoryPlan(f,bot.settings),[]);
});
