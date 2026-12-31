// Quartermaster: stock for the others, order of a round, large requests (fixes after Phase A).
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
const empty=()=>[], no=()=>false;
let clock=1e12; Date.now=()=>clock;
globalThis.__rs2b0t={apiVersion:1,Tile,reader:{},events:{on:()=>no},Trade:{},ChatDialog:{isOpen:no},Shop:{isOpen:no},
 Game:{tile:()=>new Tile(3013,3355),inCombat:no,ingame:()=>true},Skills:{xp:()=>0,level:()=>60,hpFraction:()=>1},
 Inventory:{items:empty,countById:()=>0},Equipment:{items:empty,contains:no},Quests:{points:()=>0},Execution:{delayTicks:async()=>{},noteProgress(){}},Bank:{isOpen:no,items:empty}};
const {meshQuartermasterMethods:qm,qmMaxQty}=await import("../src/mesh/quartermaster/meshQuartermaster.js");
const {qmDeliveryMethods:dl}=await import("../src/mesh/quartermaster/qmDelivery.js");
const {navigationMethods:nav}=await import("../src/services/navigation/navigation.js");
const {idsForItem}=await import("../src/core/abiHelpers.js");
const {isMeshTransferStackable}=await import("../src/mesh/meshTransfer.js");
const ROPE=954;
const boss=(o={})=>({...qm,...dl,...nav,mesh:{peers:new Map(),digests:new Map(),peerId:"boss"},isDesignatedQuartermaster:()=>true,isActiveQuartermasterLeader:()=>true,
 cachedBankOnly:new Map(),questReserved:new Map(),questStatuses:[],fleetStock:new Map(),idNames:new Map(),normalizeItemId:i=>i.id,buildFullOwnershipIndex:()=>({}),ownsExactItem:no,qmSession:null,log(){},...o});

test("what he bought for the others is not there for his own quests",()=>{
 const b=boss({cachedBankOnly:new Map([[ROPE,3]]),fleetStock:new Map([[ROPE,3]])});
 b.syncLiveStockFromCache();
 assert.equal(b.bankStock.get(ROPE),0);
 assert.equal(b.qmSpareBankCount(ROPE),3);
});
test("the others come before a quest he has not begun, not before one he has",()=>{
 const b=boss({cachedBankOnly:new Map([[ROPE,3]]),questReserved:new Map([[ROPE,2]]),
  questStatuses:[{rawStatus:"not_started",reserved:new Map([[ROPE,1]])}]});
 assert.equal(b.qmSpareBankCount(ROPE),3);
 b.questStatuses.push({rawStatus:"in_progress",reserved:new Map([[ROPE,1]])});
 assert.equal(b.qmSpareBankCount(ROPE),2);
 b.isDesignatedQuartermaster=no; // an ordinary bot keeps all it has set aside
 assert.equal(b.qmSpareBankCount(ROPE),1);
});
test("the stock list never claims more than there is",()=>{
 const b=boss({cachedBankOnly:new Map([[ROPE,1]]),fleetStock:new Map([[ROPE,3],[1917,2]])});
 b.trimFleetStock();
 assert.deepEqual([...b.fleetStock],[[ROPE,1]]);
});
test("a delivery counts only until the bot has written a newer list",()=>{
 const b=boss();
 b.qmSession={sentLog:[{peerId:"a",id:884,qty:250,at:clock}]};
 assert.equal(b.qmSentSince("a",884,clock-1000),250);
 assert.equal(b.qmSentSince("a",884,clock+1000),0);
 assert.equal(b.qmSentSince("b",884,0),0);
});
test("arrows, bolts, knives and bait stack and are not mixed up with their neighbours",()=>{
 for(const id of [313,884,877,866,1939])assert.deepEqual([isMeshTransferStackable(id),idsForItem(id)],[true,[id]]);
 assert.equal(qmMaxQty(884),5000);assert.equal(qmMaxQty(2351),250);
 assert.deepEqual(idsForItem(2351),[2351,2352]);
});
test("a bot waits between two jobs when he has things for it, and only for a while",async()=>{
 const him={meshRole:"quartermaster",qmOwed:["me"],side:"east",qmBusy:"is_quartermaster",qmPlan:null};
 const p={...dl,mesh:{peerId:"me",transfersCompleted:0},isMeshEnabled:()=>true,isDesignatedQuartermaster:no,hasAuditedBankOnce:true,qmBusyReason:()=>"",
  meshSameWorldPeers:()=>[him],wd:{},log(){}};
 assert.equal(p.holdForQuartermaster(),true);
 clock+=20000;assert.equal(await p.runQmHold(),true);
 clock+=80000;assert.equal(await p.runQmHold(),false);
 assert.equal(p.holdForQuartermaster(),false); // not again for ten minutes
 clock+=600001;assert.equal(p.holdForQuartermaster(),true);
 p.mesh.transfersCompleted=1;assert.equal(await p.runQmHold(),false);
 assert.equal(p.holdForQuartermaster(),true); // more to come
 p.qmHold=null;p.meshSameWorldPeers=()=>[him,...Array(4).fill({waitsForQm:1})];
 assert.equal(p.holdForQuartermaster(),false); // four stand in line already
 p.meshSameWorldPeers=()=>[him];
 p.qmHold=null;him.mode="native_quest";assert.equal(p.holdForQuartermaster(),false);
});
test("his own new quests wait for the others, twenty minutes at most",()=>{
 const b=boss();b.mesh.qmOwed=["a"];
 assert.equal(b.qmQuestsCanWait(),true);
 clock+=1200001;assert.equal(b.qmQuestsCanWait(),false);
 b.mesh.qmOwed=[];assert.equal(b.qmQuestsCanWait(),false);
});
test("he does not wear what he bought for a bot",async()=>{
 const {combatCannonMethods:cc}=await import("../src/activities/combat/combatCannon.js");
 const legs={id:1073,name:"Adamant platelegs"};
 const bank=globalThis.__rs2b0t.Bank;bank.isOpen=()=>true;bank.items=()=>[{id:1073,name:"Adamant platelegs",count:1}];
 const b={...cc,fleetStock:new Map([[1073,1]]),isWearingCombatItem:no};
 globalThis.__rs2b0t.Inventory.first=()=>null;
 assert.equal(b.ownsCombatItem(legs),false);
 b.fleetStock.clear();assert.equal(b.ownsCombatItem(legs),true);
 bank.isOpen=no;bank.items=empty;
});
