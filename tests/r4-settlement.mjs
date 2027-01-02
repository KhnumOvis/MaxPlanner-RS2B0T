// node --test tests/r4-settlement.mjs (local @rs2b0t/api dependency required)
import test from "node:test";
import assert from "node:assert/strict";
let tick, packAt, open;
globalThis.__rs2b0t = {
  apiVersion: 1, Tile: class { constructor(x,z,level=0){ Object.assign(this,{x,z,level}); } },
  Execution: { delayTicks: async n => { tick += n; } },
  Inventory: { items: () => packAt(tick), free: () => 20 },
  Trade: { active: () => open }, Game: { inCombat: () => false },
  Bank: { isOpen: () => false }, Shop: { isOpen: () => false }
};
const { meshTransferMethods } = await import("../src/mesh/meshTransfer.js");
const pack = (a,b,noted=false) => [{id:noted?961:960,count:a},{id:995,count:b}].filter(i=>i.count);
function fixture(role, timeline, agreed = [[960,2],[995,5]]) {
  tick = 0;
  open = false;
  packAt = timeline;
  const donor = role === "donor";
  const bundle = [
    {id:960,itemIds:[960,961],name:"Plank",preHeld:donor?3:1,qty:2},
    {id:995,itemIds:[995],name:"Coins",preHeld:donor?15:10,qty:5}
  ];
  const tx = { bundle, role, tradeSeen:true, confirmed:true, peerId:"peer", txId:"one", inPlace:true,
    isQmBundle:true, agreement:meshTransferMethods.meshAgreement(bundle,new Map(agreed)) };
  const packets = [], counted = [];
  const bot = { ...meshTransferMethods, meshTransfer:tx, mesh:{transfersCompleted:0}, fareRequest:{gp:5},
    log(){}, saveState(){}, logQm1x1(){}, syncLiveStockFromCache(){}, meshPublishSupplyDigest(){},
    noteQmReceived(ids){this.received=ids;}, sendMeshPacket(type){if(type==="TX_COUNTED")counted.push(type);else packets.push(type);},
    endResupply(){}, noteQmPeerResult(){}, finishQuartermasterSession(){this.qmSession=null;}
  };
  const finish = () => bot.finishMeshTransfer(tx);
  return {bot,tx,packets,counted,finish};
}
test("delayed receipt of notes and coins commits exactly once",async()=>{
  const f=fixture("receiver",t=>t<3?pack(1,10):t<8?pack(3,10,true):pack(3,15,true));
  await Promise.all([f.finish(),f.finish()]);
  await f.finish();
  assert.equal(f.counted.length,1); // and counts once
  assert.deepEqual(f.packets,["TX_DONE"]);
  assert.equal(f.bot.mesh.transfersCompleted,1);
  assert.deepEqual(f.bot.received,[960,995]);
  assert.ok(tick>=9);
});
test("agreed smaller delivery excludes coins from credit and preserves fare request",async()=>{
  const f=fixture("receiver",()=>pack(2,10),[[960,1]]);
  f.tx.bundle[0].qty=9;
  await f.finish();
  assert.deepEqual(f.packets,["TX_DONE"]);
  assert.deepEqual(f.bot.received,[960]);
  assert.equal(f.bot.fareRequest.gp,5);
});
test("donor credit reflects verified quantities only",async()=>{
  const f=fixture("donor",()=>pack(1,10));
  f.bot.saveState=()=>{};
  const qm=f.bot.qmSession={peersDelivered:0,itemsDelivered:0,boughtCounts:new Map([[960,3]])};
  await f.finish();
  assert.equal(qm.itemsDelivered,7);
  assert.equal(qm.boughtCounts.get(960),1);
  assert.deepEqual([...qm.deliveredToPeer.get("peer")],[[960,2],[995,5]]);
  assert.deepEqual(f.packets,["TX_DONE"]);
});
for (const [label,role,observe] of [
  ["donor partial","donor",()=>pack(1,15)],
  ["receiver partial","receiver",()=>pack(3,10)],
  ["same total, wrong split","receiver",()=>pack(4,14)],
  ["excess","receiver",()=>pack(3,16)],
  ["opposite direction","receiver",()=>pack(0,15)],
  ["part of a canceled offer returned","donor",t=>t<7?pack(1,10):pack(3,10)],
  ["only one exact sample","receiver",t=>t===12?pack(3,15):pack(2,10)]
]) test(label+" requires fresh audit without retry", async()=>{
  const f=fixture(role,observe);
  await f.finish();
  assert.deepEqual(f.packets,["TX_CANCEL"]);
  assert.equal(f.bot.mesh.transfersCompleted,0);
  assert.equal(f.bot.forceBankAudit,true);
  assert.equal(f.tx.tradeRetries,undefined);
});
test("late return of the whole canceled offer is a canceled trade, tried again at the same meeting",async()=>{
  const f=fixture("donor",t=>t<7?pack(1,10):pack(3,15));
  await f.finish();
  assert.equal(f.tx.phase,"rendezvous"); assert.equal(f.tx.tradeRetries,1); assert.deepEqual(f.packets,["TX_READY"]); assert.equal(f.bot.mesh.transfersCompleted,0);
});
test("items that arrive at the last moment and stay are a delivery",async()=>{
  const f=fixture("receiver",t=>t<12?pack(1,10):pack(3,15));
  await f.finish();
  assert.deepEqual(f.packets,["TX_DONE"]); assert.equal(f.bot.mesh.transfersCompleted,1);
});
test("unchanged pack permits bounded retry without stale agreement",async()=>{
  const f=fixture("receiver",()=>pack(1,10));
  await f.finish();
  assert.equal(f.tx.phase,"rendezvous");
  assert.equal(f.tx.tradeRetries,1);
  assert.equal(f.tx.agreement,null);
  assert.equal(f.tx.confirmed,false);
  assert.deepEqual(f.packets,[]);
});
test("overlapping item identifiers cannot prove two deliveries",()=>{
  const {tx,bot}=fixture("donor",()=>[]);
  tx.bundle[1].itemIds.push(961);
  assert.equal(bot.meshAgreement(tx.bundle,new Map([[960,2],[995,5]])),null);
});
test("open screen and stale transaction cannot commit",async()=>{
  const f=fixture("donor",()=>pack(1,10));
  open=true;
  await f.finish();
  open=false;
  f.bot.meshTransfer={};
  await f.finish();
  assert.deepEqual(f.packets,[]);
});
test("post-trade bookkeeping failure cannot repeat completion or strand the job",async()=>{
  const f=fixture("donor",()=>pack(1,10));
  f.bot.syncLiveStockFromCache=()=>{throw Error("cache failure");};
  await assert.rejects(f.finish,/cache failure/);
  await f.finish();
  assert.equal(f.bot.meshTransfer,null);
  assert.equal(f.bot.forceBankAudit,true);
  assert.deepEqual(f.packets,["TX_DONE"]);
  assert.equal(f.bot.mesh.transfersCompleted,1);
});
