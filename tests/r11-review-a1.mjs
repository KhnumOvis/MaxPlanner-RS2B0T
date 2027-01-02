// The findings A1-01 to A1-06 of the independent review, each as the test that failed before the fix.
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

const {meshTransferMethods:tx}=await import("../src/mesh/meshTransfer.js");
const {qmRoundTime}=await import("../src/mesh/quartermaster/meshQuartermaster.js");
const {runtimeMethods}=await import("../src/core/runtime.js");
const {noteOf,itemOfNote}=await import("../src/data/items.js");
const ARROWS=884;
function round(needs){
 const b=boss({meshSameWorldPeers:()=>[{peerId:"a",name:"A"}],isPeerEligibleForQm:()=>true,readPeerBankCache:()=>null,isQmPeerPaused:no,
  canQuartermasterUseHub:no,resolveQmShopSource:()=>null,referencePrice:()=>1,sendMeshPacket(){},async recountAfterTrade(){},awaitPeerCount(){},noteQmPeerResult(){},syncLiveStockFromCache(){},saveState(){},logQm1x1(){}});
 b.mesh.transfersCompleted=0;
 b.qmSession={sentAt:new Map(),sentLog:[],owned:new Map(),deliveredToPeer:new Map(),servicedPeers:new Set(),busyAt:new Map(),deliveredPeers:new Set(),peersDelivered:0,itemsDelivered:0};
 b.list=(rows)=>{clock+=1000;b.mesh.digests.set("a",{at:clock,gearNeeds:[],readyQuestNeeds:rows});clock+=1000;};
 b.give=(id,qty)=>tx.creditMeshTransfer.call(b,{peerId:"a",peerName:"A",role:"donor",agreement:[{id,qty,actualQty:qty,itemName:"x"}]});
 b.want=()=>b.collectFleetGearDemand(clock).totals.map(x=>[x.id,x.totalQty]);
 b.list(needs);
 return b;
}
test("A1-01 a second rope survives the delivery of arrows",async()=>{
 const b=round([[ROPE,1]]);
 await b.give(ROPE,1);
 assert.deepEqual(b.want(),[]);
 b.list([[ROPE,1],[ARROWS,300]]);
 await b.give(ARROWS,300);
 assert.deepEqual(b.want(),[[ROPE,1]]);
});
test("A1-01 the same item in parts, across a new list",async()=>{
 const b=round([[ARROWS,300]]);
 await b.give(ARROWS,100);clock+=10;await b.give(ARROWS,50);
 assert.deepEqual(b.want(),[[ARROWS,150]]);
 b.list([[ARROWS,150]]);
 assert.deepEqual(b.want(),[[ARROWS,150]]);
 await b.give(ARROWS,150);
 assert.deepEqual(b.want(),[]);
});
test("A1-01 a substitute counts for the item asked for",async()=>{
 const b=round([[179,1]]); // any dose of antipoison will do
 await b.give(175,1);
 assert.deepEqual(b.want(),[]);
});
test("A1-01 turned down as already owned: only that item, and only up to that number",()=>{
 const b=round([[ROPE,1],[ARROWS,300]]);
 b.noteQmOwned("a",ROPE,1);
 assert.deepEqual(b.want(),[[ARROWS,300]]);
 b.list([[ROPE,2],[ARROWS,300]]);
 assert.deepEqual(b.want().sort((x,y)=>x[0]-y[0]),[[ARROWS,300],[ROPE,2]]);
});
const names=Array.from({length:29},(_,i)=>"p"+String(i).padStart(2,"0"));
test("A1-02 one rope is promised to one bot, and the one that waits comes first",()=>{
 const b=boss({cachedBankOnly:new Map([[ROPE,1]]),isQmPeerPaused:(name)=>name==="p03"});
 const peers=names.map(id=>({peerId:id,name:id,items:[{id:ROPE,qty:1}]}));
 b.noteQmOwed(peers);assert.deepEqual(b.mesh.qmOwed,["p00"]);
 for(const id of names)b.mesh.peers.set(id,{qmBusy:id==="p00"?"mid_quest":"",waitsForQm:0});
 b.noteQmOwed(peers);assert.deepEqual(b.mesh.qmOwed,["p01"]);
 b.mesh.peers.get("p07").waitsForQm=clock;
 b.noteQmOwed(peers);assert.deepEqual(b.mesh.qmOwed,["p07"]);
 b.isQmPeerPaused=(name)=>name==="p01"; // it did not come: the next one
 b.mesh.peers.get("p07").waitsForQm=0;b.noteQmOwed(peers);assert.deepEqual(b.mesh.qmOwed,["p02"]);
 b.cachedBankOnly.set(ROPE,30);b.noteQmOwed(peers);assert.equal(b.mesh.qmOwed.length,29);
});
test("A1-02 29 bots step into the line at the same moment: four stay",async()=>{
 const him={meshRole:"quartermaster",qmOwed:names,side:"east",qmBusy:"is_quartermaster",qmPlan:null};
 const seen=[];
 const bots=names.map(peerId=>({...dl,mesh:{peerId,transfersCompleted:0},isMeshEnabled:()=>true,isDesignatedQuartermaster:no,hasAuditedBankOnce:true,qmBusyReason:()=>"",
  meshSameWorldPeers:()=>[him,...seen.filter(p=>p.peerId!==peerId)],wd:{},log(){}}));
 assert.equal(bots.filter(p=>p.holdForQuartermaster()).length,29); // nobody has seen another one yet
 seen.push(...bots.map(p=>({peerId:p.mesh.peerId,waitsForQm:p.qmHold.at}))); // one heartbeat later
 clock+=5000;
 let stay=0;for(const p of bots)stay+=await p.runQmHold()?1:0;
 assert.equal(stay,4);
});
test("A1-03 a refused save is not taken for a saved state",()=>{
 let full=true,tries=0,saved=null;
 globalThis.localStorage={length:0,key:()=>null,getItem:()=>null,setItem(k,v){tries++;if(full)throw Object.assign(new Error("quota"),{name:"QuotaExceededError"});saved=JSON.parse(v);}};
 const c={...runtimeMethods,prog:{savedAt:0},getMyName:()=>"Boss",fleetStock:new Map([[ROPE,3]]),cannon:{},agility:{},thieving:{},firemaking:{},log(){}};
 for(const k of ["extraWanted","sourceFails","questDeaths","gearAsked","toolUpgradeAsked","priceHistory"])c[k]=new Map();
 c.saveState(true);assert.equal(c.prog.savedAt,0);
 const first=tries;clock+=1000;c.saveState(true);assert.equal(tries,first); // not with every tick
 full=false;clock+=4000;c.saveState(false);
 assert.deepEqual(saved.fleetStock,[[ROPE,3]]);assert.equal(c.prog.savedAt,clock);
 delete globalThis.localStorage;
});
test("A1-04 a round tells who was served, who was busy and who is still short",()=>{
 const b=boss({collectFleetGearDemand:()=>({peers:names.slice(1).map(peerId=>({peerId}))})});
 const qm={deliveredPeers:new Set(["p00"]),busyAt:new Map([["p01",clock]]),freeAsk:{asked:new Set(["p01","p02"]),answers:new Map([["p01","busy"]])}};
 assert.deepEqual(b.qmOutcome(qm),{delivered:1,busy:1,unfilled:27,silent:1,partial:0,unclear:0});
});
test("A1-05 an item goes with its own note and with nothing else",()=>{
 assert.deepEqual(idsForItem(299),[299]);assert.equal(isMeshTransferStackable(299),true);
 for(const id of [589,669,2958,884,313,1939])assert.deepEqual(idsForItem(id),[id]);
 assert.deepEqual(idsForItem(954),[954,955]);assert.deepEqual(idsForItem(3101),[3101,3121]);assert.deepEqual(idsForItem(272),[272,2478]);
 assert.equal(itemOfNote(955),954);assert.equal(itemOfNote(954),0);assert.equal(noteOf(955),0);
 const b=boss();delete b.normalizeItemId;b.normalizeItemId=nav.normalizeItemId;
 assert.equal(b.normalizeItemId({id:955,name:"Rope"}),954);
});
test("A1-06 the boats stop the shopping clock and do not turn it back",async()=>{
 const b=boss({settings:{num:(k,d)=>d,bool:(k,d)=>d},coins:0,trimQmShopQueue(){},qmWaitingPeer:no,isAtQmBase:no,stepToQmBase:async()=>{},resolveQmShopSource:()=>null,planQmShopQueue:q=>q,qmEntryShop:()=>null,heldFood:()=>null});
 const qm=b.qmSession={phase:"buy_shop",startedAt:clock,capFrom:0,shopMs:0,shopTickAt:0,shopQueue:[],busyAt:new Map(),servicedPeers:new Set()};
 const tick=async(min)=>{clock+=min*60000;qm.shopQueue=[{id:1,qty:1},{id:2,qty:1}];await b.runQuartermasterJob();return qm.shopQueue.length>0;};
 await tick(0);assert.equal(await tick(9),true);
 qm.shopTickAt=0;assert.equal(await tick(6),true); // on the boat
 assert.equal(await tick(0.9),true);
 assert.equal(await tick(0.2),false); // 10.1 minutes of shopping
});
test("the limit of a round and the shown time are the same clock",()=>{
 const qm={startedAt:clock,capFrom:0};
 assert.deepEqual(qmRoundTime(qm,clock+1800000),{elapsed:1800000,remaining:0});
 assert.equal(qmRoundTime(qm,clock+1800001).remaining,-1);
 qm.capFrom=clock+600000;assert.equal(qmRoundTime(qm,clock+1800001).remaining,599999);
});
test("food for the boat trip does not send him back to the bank",async()=>{
 const inv=globalThis.__rs2b0t.Inventory;inv.items=()=>[{id:995,name:"Coins",count:90},{id:379,name:"Lobster",count:1}];
 let back=0,on=0;
 const peer={peerId:"a",name:"A",side:"west",items:[{id:ROPE,qty:1}]};
 const b=boss({settings:{num:(k,d)=>d,bool:(k,d)=>d},heldFood:()=>null,isAtQmBase:no,stepToQmBase:async()=>{back++;},collectFleetGearDemand:()=>({peers:[],totals:[]}),
  crossToQmSide:async()=>{on++;return false;},finishQuartermasterSession:async()=>{on++;},isQmTradeOneByOne:no,refreshQmPlan(){}});
 b.qmSession={phase:"distribute",startedAt:clock,capFrom:0,shopQueue:[],hubQueue:[],collectQueue:[],busyAt:new Map(),servicedPeers:new Set(),deliveredPeers:new Set(),sentLog:[],packClearTries:0,crossTo:null};
 await b.runQuartermasterJob();assert.deepEqual([back,on],[1,0]); // left over from a trade: bank it
 b.qmSession.crossTo="east";
 await b.runQuartermasterJob().catch((e)=>{throw e;});assert.equal(back,1);
 inv.items=empty;
});
