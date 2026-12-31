// Offline characterization. A reproduced defect is an expected observation, not a reliability pass.
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
const empty=()=>[], no=()=>false;
globalThis.__rs2b0t={apiVersion:1,Tile,reader:{},events:{on:()=>no},
 Game:{tile:()=>new Tile(3013,3355),inCombat:no},Skills:{xp:()=>15000000,level:()=>99,hpFraction:()=>1},
 Inventory:{items:empty,countById:()=>0},Equipment:{items:empty,contains:no},Quests:{points:()=>145},
 Trade:{request:no},Execution:{delayTicks:async()=>{}},depositAllExcept:no,Bank:{isOpen:no,items:empty,depositAllMatching:async()=>{}}};
const {meshMethods:mm}=await import("../src/mesh/mesh.js");
const {meshQuartermasterMethods:qm}=await import("../src/mesh/quartermaster/meshQuartermaster.js");
const {meshTransferMethods:tx}=await import("../src/mesh/meshTransfer.js");
const {qmTrace,qmTraceExport,exposeQmTrace}=await import("../src/mesh/quartermaster/qmTrace.js");
const {QUEST_CATALOG:catalog,normQuest}=await import("../src/data/quests.js");
const {storeWrite}=await import("../src/core/persistence.js");
let clock=1e12, quota=Infinity;
Date.now=()=>clock;
const db=new Map();
const size=()=>[...db].reduce((n,[k,v])=>n+Buffer.byteLength(k+v),0);
globalThis.localStorage={get length(){return db.size},key:i=>[...db.keys()][i],getItem:k=>db.get(k)??null,
 removeItem:k=>db.delete(k),setItem(k,v){
 if(quota<Infinity && size()+Buffer.byteLength(k+v)>quota)throw Object.assign(new Error("quota"),{name:"QuotaExceededError"});
 db.set(k,v);}};
function bot(i){
 const id="bot"+i;
 return {...mm,...qm,mesh:{peerId:id,channelName:"test",seq:0,outbox:[],recentPacketIds:new Map(),inboundQueue:[],digests:new Map(),peers:new Map()},
 isMeshEnabled:()=>true,getMyName:()=>id,getMeshWorld:()=>1,isActiveQuartermasterLeader:()=>!i,
 getMeshRole:()=>i?"peer":"quartermaster",isSkillDisabled:no,combatLevel:()=>70,
 buildMeshSkillsSnapshot:()=>({attack:60}),buildMeshQuestsSnapshot:()=>Object.fromEntries(catalog.map(q=>[q.aioId,"not_started"])),
 meshSurplus:empty,meshNextNeeds:empty,meshCoinNeed:()=>({}),bankStock:new Map(),questReserved:new Map(),
 cachedBankOnly:new Map([[995,3000]]),idNames:new Map(),hasAuditedBankOnce:true,shouldPrepQuests:()=>true,
 getQuestMode:()=>"all",suppliedQuestIds:empty,fleetStock:new Map(),isDesignatedQuartermaster:()=>!i,questItemsShort:new Set(),normalizeItemId:x=>x.id,
 questMap:new Map(catalog.map(q=>[normQuest(q.name),"complete"])),log(){},readQmDirective:()=>null};
}
test("replay round endpoints against the real session guard",async()=>{
 for(const [start,end,age,expected] of [[10,39.6,30.01,true],[54.9,59.1,5,false],[67.9,99.6,32,true],[105.1,117,12,false]]){
  const b=bot(0);let reason;
  // Exact start offsets unavailable. Inject elapsed ages, not simulated purchasing.
  b.qmSession={startedAt:clock-age*60000,phase:expected?"buy_shop":"probe"};
  b.finishQuartermasterSession=async r=>{reason=r};
  await b.runQuartermasterJob();
  assert.equal(reason==="session_cap",expected);
  console.log({start,end,age,reason:reason??"under cap"});
 }
});
test("trace bounds, failed request and isolation",async()=>{
 const b=bot(1);exposeQmTrace(b);
 assert.equal(await tx.sendMeshTradeRequest.call(b,null,"Boss"),false);
 assert.equal(qmTraceExport(b).history[0].result,false);
 for(let i=0;i<800;i++)qmTrace(b,"abort",()=>({reason:"x".repeat(150),i}));
 const r=JSON.parse(globalThis.maxPlannerQmDiagnostics.exportJSON());
 assert.equal(r.attempts.length,50);assert.ok(r.historyBytesUpperBound<=262144&&r.dropped>0);
 assert.equal(qmTraceExport(bot(2)).history.length,0);
 qmTrace(b,"bad",()=>{throw new Error("test")});assert.equal(qmTraceExport(b).errors,1);
});
test("measure real enqueue, drain and outbox paths with synthetic QM_FREE replies",async()=>{
 for(const n of [2,29]) for(const mode of ["burst","stagger","idlePause"]){
  db.clear(); const b=bot(0), peers=Array.from({length:n},(_,i)=>bot(i+1));
  let handled=0,peak=0,oldest=0;
  b.handleQmFree=()=>handled++;
  const drain=async()=>{while(b.mesh.inboundQueue.length){oldest=Math.max(oldest,clock-b.mesh.inboundQueue[0].at);await b.drainMeshInboundQueue();}};
  for(const p of peers){
   p.writeMeshBankCache();
   p.mesh.bc={postMessage(pkt){b.enqueueMeshPacket(pkt);b.enqueueMeshPacket(pkt)}};
   for(let j=0;j<4;j++)p.sendMeshPacket("QM_FREE",{askId:"poll"+j,to:"bot0",free:true});
   peak=Math.max(peak,b.mesh.inboundQueue.length);
   if(mode==="stagger"){clock+=200;await drain();}
  }
  if(mode==="idlePause")clock+=5000;
  await drain();
  const delivered=handled; b.syncPeersFromMeshStorage();await drain();
  console.log({n,mode,bytes:size(),peak,oldest,distinct:4*n,delivered,recovered:handled-delivered,missing:4*n-handled});
  assert.equal(handled,4*n);
  clock+=45001;b.syncPeersFromMeshStorage();assert.equal(db.size,n);
  clock+=600000;b.syncPeersFromMeshStorage();assert.equal(db.size,0);
 }
});
test("restart, storage loss, stale outbox and forced quota pressure",async()=>{
 db.clear();const p=bot(1), b=bot(0);let count=0;
 b.handleQmFree=()=>count++;
 for(let j=0;j<40;j++)p.sendMeshPacket("QM_FREE",{askId:"poll"+j,to:"bot0",free:true});
 b.syncPeersFromMeshStorage(); await b.drainMeshInboundQueue();assert.equal(count,32);
 b.syncPeersFromMeshStorage();await b.drainMeshInboundQueue();assert.equal(count,32);
 const fresh=bot(0);fresh.handleQmFree=()=>count++;
 fresh.syncPeersFromMeshStorage();await fresh.drainMeshInboundQueue();assert.equal(count,64);
 db.clear();fresh.syncPeersFromMeshStorage();assert.equal(fresh.mesh.inboundQueue.length,0);
 const fleet=Array.from({length:30},(_,i)=>bot(i));
 for(const a of fleet){a.writeMeshBankCache();a.sendMeshPacket("QM_FREE",{to:"bot0",askId:"x",free:true});}
 const before=size();quota=before;
 const result=storeWrite("stress",{text:"x".repeat(before+100)});
 console.log({before,result,keysAfter:db.size});assert.equal(result,false);
 // Fixed after Phase A: a record that cannot fit clears nothing, and messages on their way are never cleared.
 assert.equal(db.size,60);
 quota=before+500;
 assert.equal(storeWrite("order",{text:"x".repeat(3000)}),true);
 assert.equal([...db.keys()].filter(k=>k.includes(":outbox:")).length,30);
 assert.ok([...db.keys()].filter(k=>k.includes(":bankcache:")).length<30);quota=Infinity;
});
function demand(rows,older){
 const b=bot(0);Object.assign(b,{meshSameWorldPeers:()=>[{peerId:"a",name:"A"}],isPeerEligibleForQm:()=>true,
 readPeerBankCache:()=>older?{readyQuestNeeds:older,at:clock-500000}:null,isQmPeerPaused:no,
 canQuartermasterUseHub:no,resolveQmShopSource:()=>null,referencePrice:()=>1,resupplyItems:empty});
 b.mesh.digests.set("a",{at:clock,gearNeeds:[],readyQuestNeeds:rows});
 return b.collectFleetGearDemand(clock).totals;
}
test("trace the 300 arrow catalog requirement across real publication and QM aggregation",()=>{
 const p=bot(1), id="monkeymadness",key=normQuest("Monkey Madness");
 p.questMap.set(key,"not_started");
 const read=()=>p.buildMeshReadyQuestNeeds().filter(([k])=>k===884);
 assert.deepEqual(read(),[[884,300]]);
 assert.equal(demand(read())[0].totalQty,300); // was capped at 250
 assert.equal(demand(read(),[])[0].totalQty,300); // an older, empty bank list masked it
 p.questMap.set(key,"in_progress");assert.deepEqual(read(),[]);
 p.questItemsShort.add(id);assert.deepEqual(read(),[[884,300]]);
});
test("without the fleet stock, personal keep recreates a 1-unit shortage; with it nothing is bought twice",()=>{
 const b=bot(0);b.buildFullOwnershipIndex=()=>({});b.ownsExactItem=()=>false;
 for(const id of [1925,1931,954,1917,1935,1929,1937,1592,1595,1597,2349,1265]){
  b.cachedBankOnly.set(id,1);
  b.qmSession={boughtCounts:new Map([[id,1]])};const during=b.qmSpareBankCount(id);
  b.qmSession=null;const next=b.qmSpareBankCount(id);
  console.log({id,during,next});
  assert.equal(next,[1592,1595,1597,1265].includes(id)?0:1);
  b.fleetStock=new Map([[id,1]]);assert.equal(b.qmSpareBankCount(id),1);b.fleetStock=new Map();
 }
});
test("stale poll replies recover too late for a replaced ask",async()=>{
 db.clear();const b=bot(0),p=bot(1);
 b.qmSession={freeAsk:{askId:"new",asked:new Set(["bot1"]),answers:new Map()}};
 p.sendMeshPacket("QM_FREE",{to:"bot0",askId:"old",free:true});
 b.syncPeersFromMeshStorage();await b.drainMeshInboundQueue();
 assert.equal(b.qmSession.freeAsk.answers.size,0);
 b.mesh.peers.set("bot1",{peerId:"bot1",at:Date.now()});assert.equal(b.qmPeerBusyReason("bot1"),"no_answer"); // no answer to the present question is not free
});
test("offline single-writer comparison, simulated checkpoint failure and replay",()=>{
 // Reference model only. No production orders, scheduling or storage are changed.
 const roster=Array.from({length:29},(_,i)=>"bot"+(i+1));
 const rows=roster.map(peer=>({from:"bot0",peer,id:"order-"+peer,revision:2,qty:1}));
 const apply=(ledger,row)=>{
   if(row.from!=="bot0" || (ledger.get(row.id)?.revision??0)>=row.revision)return false;
   ledger.set(row.id,row);return true;
 };
 let ledger=new Map();
 rows.forEach(r=>apply(ledger,r));
 const checkpoint=JSON.stringify([...ledger]);
 ledger.clear(); ledger=new Map(JSON.parse(checkpoint));
 for(const r of rows){
   assert.equal(apply(ledger,r),false);
   assert.equal(apply(ledger,{...r,revision:1}),false);
   assert.equal(apply(ledger,{...r,from:"bot2",revision:3}),false);
 }
 assert.equal(ledger.size,29);
 console.log({oneCopyBytes:Buffer.byteLength(checkpoint),records:ledger.size});
});

const {qmDeliveryMethods:delivery}=await import("../src/mesh/quartermaster/qmDelivery.js");
const {nativeQuestMethods:native}=await import("../src/activities/quests/nativeQuests.js");
test("an ammo-only runtime shortage is in the in-place request",async()=>{
 const b=Object.assign(bot(1),delivery);
 const q=catalog.find(x=>x.aioId==="grandtree");
 // Controlled below-threshold melee and a selected ranged kit. Only the kit and its deficit are stubbed.
 const level=globalThis.__rs2b0t.Skills.level;
 globalThis.__rs2b0t.Skills.level=()=>20;
 try {
  b.log=l=>(b.log.lines??=[]).push(l);
  Object.assign(b,{questDeaths:new Map(),bestAnyTeleportFor:()=>true,
    questFightStyle:()=>"ranged",questFightKit:()=>({items:[{id:884,qty:60}]}),
    styleKitMissing:k=>k.items,describeMissing:()=>"arrows",questFightShortfall:native.questFightShortfall,
    questStatuses:[{quest:q,missingItems:[]}],refreshPlanFromLocalState:async()=>{},
    resupply:{aioId:q.aioId,items:null,since:clock}});
  assert.equal(b.questFightShortfall(q).kind,"ammo");
  await b.runResupplyWait();
  assert.ok(b.log.lines?.some(l=>/60 x Iron arrow/.test(l)));
 }finally{globalThis.__rs2b0t.Skills.level=level;}
});
test("in-place requests bring all 300 arrows, other items stay capped",()=>{
 const b=Object.assign(bot(0),delivery);
 b.cachedBankOnly.set(884,500);
 assert.equal(b.resupplyItems({items:[[884,300]]})[0].qty,300);
 assert.equal(b.resupplyItems({items:[[2351,300]]})[0].qty,250);
});

test("a fight preparation with a minimum refuses an empty pack and tells the runner",async t=>{
 t.mock.method(globalThis.__rs2b0t.Bank,"isOpen",()=>true);
 const {questPrepCombatAtBank}=await import("../src/quests/helpers.js");
 const b=Object.assign(bot(1),{isValid2004BankTile:()=>true,openBankReady:async()=>true,
  prepareCombatGearAtBank:async()=>({toWear:[]}),foodInPack:()=>0,withdrawFood:async()=>false,
  closeBankAndSync:async()=>{},bestGearFor:()=>null,isWearingCombatItem:no});
 const bankTile=new Tile(3013,3355);
 assert.equal(await questPrepCombatAtBank(b,{bankTile,required:[],optionalFood:18,keepIds:[]}),"ready");
 assert.equal(await questPrepCombatAtBank(b,{bankTile,required:[],optionalFood:18,minFood:1}),"not_ready");
 b.activeJob={data:{}};
 await questPrepCombatAtBank(b,{bankTile,required:[],optionalFood:18,minFood:8,keepIds:[]});
 assert.equal(b.activeJob.data.fightNotReady,true);
 const {readFileSync,readdirSync}=await import("node:fs");
 const open=[];
 for(const f of readdirSync(new URL("../src/quests/",import.meta.url))){
  const src=readFileSync(new URL("../src/quests/"+f,import.meta.url),"utf8");
  for(const m of src.matchAll(/await questPrepCombatAtBank\(bot, \{[\s\S]*?label:/g))if(!/minFood/.test(m[0]))open.push(f);
 }
 assert.deepEqual(open,["dragonslayer.js","ikov.js"]); // Elvarg and the Fire Warrior: own checks right after it
});
