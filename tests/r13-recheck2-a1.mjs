// The two follow-ups of the review of 10.38.3, and what else came up while fixing them.
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
const empty=()=>[], no=()=>false;
let clock=1e12,room=28; Date.now=()=>clock;
globalThis.__rs2b0t={apiVersion:1,Tile,reader:{},events:{on:()=>no},Trade:{active:no},ChatDialog:{isOpen:no},Shop:{isOpen:no},
 Game:{tile:()=>new Tile(3013,3355),inCombat:no,ingame:()=>true},Skills:{xp:()=>0,level:()=>60,hpFraction:()=>1},
 Inventory:{items:empty,countById:()=>0,count:()=>0,free:()=>room,freeSlots:()=>room},Equipment:{items:empty,contains:no},Quests:{points:()=>0},Execution:{delayTicks:async()=>{},noteProgress(){}},Bank:{isOpen:no,items:empty}};
const {meshQuartermasterMethods:qm}=await import("../src/mesh/quartermaster/meshQuartermaster.js");
const {qmDeliveryMethods:dl}=await import("../src/mesh/quartermaster/qmDelivery.js");
const {navigationMethods:nav}=await import("../src/services/navigation/navigation.js");
const ROPE=954,BREAD=2309,LOBSTER=379,ARROWS=884,DOSE=179,OTHER_DOSE=2446;
const NAMES=new Map([[BREAD,"Bread"],[LOBSTER,"Lobster"],[ROPE,"Rope"],[ARROWS,"Iron arrow"],[DOSE,"Antipoison"],[OTHER_DOSE,"Antipoison(4)"]]);
const boss=(o={})=>({...qm,...dl,...nav,settings:{num:(k,d)=>d,bool:(k,d)=>d},mesh:{peers:new Map(),digests:new Map(),peerId:"boss",qmBuyCooldown:new Map()},isDesignatedQuartermaster:()=>true,isActiveQuartermasterLeader:()=>true,
 cachedBankOnly:new Map(),questReserved:new Map(),questStatuses:[],fleetStock:new Map(),idNames:NAMES,normalizeItemId:i=>i.id,buildFullOwnershipIndex:()=>({}),ownsExactItem:no,qmSession:null,log(){},heldFood:()=>null,noteQmPeerResult(){},isQmTradeOneByOne:no,
 meshSameWorldPeers:()=>[],isPeerEligibleForQm:()=>true,readPeerBankCache:()=>null,isQmPeerPaused:no,canQuartermasterUseHub:no,resolveQmShopSource:()=>null,referencePrice:()=>1,...o});

// A bot on the spot asks; he counts, deals out and pings; the bot checks the ping. Returns [asked for, offered, accepted].
async function onTheSpot(ask,bank,{sent=[],free=28}={}){
 room=free;const pings=[];
 const peer={peerId:"a",name:"A",at:clock,side:"east",qmBusy:"",waitsForQm:0,resupply:{...ask,at:clock-5000,tile:{x:3013,z:3355,level:0}}};
 const b=boss({cachedBankOnly:new Map(bank),meshSameWorldPeers:()=>[peer],crossToQmSide:async()=>true,pickQmMeeting:()=>({name:"x",tile:{x:1,z:1,level:0},inPlace:true}),isAtQmBase:()=>true,qmPeerBusyReason:()=>"",
  sendQmAskFree(q,open,now){q.freeAsk={askId:"q",at:now,asked:new Set(["a"]),answers:new Map([["a",""]])};},sendMeshPacket(t,p){if(t==="QM_PING")pings.push(p.items);},writeQmDirective(){},finishQuartermasterSession:async()=>{}});
 b.mesh.peers.set("a",peer);
 b.qmSession={phase:"distribute",startedAt:clock,capFrom:0,shopQueue:[],hubQueue:[],collectQueue:[],busyAt:new Map(),servicedPeers:new Set(),deliveredPeers:new Set(),sentAt:new Map(),sentLog:sent.map(([id,qty])=>({peerId:"a",id,qty,at:clock-100})),owned:new Map(),asked:new Map(),deliveredToPeer:new Map(),packClearTries:0,crossTo:null,stockFirst:"done",sideFails:0};
 const total=b.collectFleetGearDemand(clock,true).totals.map(t=>[t.id,t.totalQty]);
 for(let i=0;i<4&&!pings.length;i++){clock+=600;peer.at=clock;await b.runQuartermasterJob();}
 const bot=boss({meshResupplyRequest:()=>ask});
 const got=bot.verifyResupplyItems(pings[0]??[]).map(i=>[i.id,i.qty]);
 room=28;
 return [total,(pings[0]??[]).map(([id,q])=>[id,q]),got];
}
test("bread for the quest and bread as food: three asked, three offered, three accepted",async()=>{
 const all=[[BREAD,3]];
 assert.deepEqual(await onTheSpot({items:[[BREAD,1]],food:2},[[BREAD,40]]),[all,all,all]);
});
test("bread for the quest, another food to eat",async()=>{
 const all=[[BREAD,1],[LOBSTER,2]];
 assert.deepEqual(await onTheSpot({items:[[BREAD,1]],food:2},[[BREAD,5],[LOBSTER,40]]),[all,all,all]);
});
test("what was delivered already counts once",async()=>{
 const left=[[BREAD,2]];
 const [total,offer]=await onTheSpot({items:[[BREAD,1]],food:2},[[BREAD,40]],{sent:[[BREAD,1]]});
 assert.deepEqual([total,offer],[left,left]);
});
test("the same item on two rows",async()=>{
 const all=[[ROPE,3]];
 assert.deepEqual(await onTheSpot({items:[[ROPE,1],[ROPE,2]],food:0},[[ROPE,9]]),[all,all,all]);
 const short=[[ROPE,2]];
 assert.deepEqual((await onTheSpot({items:[[ROPE,1],[ROPE,2]],food:0},[[ROPE,2]])).slice(1),[short,short]);
});
test("mixed doses: not more than asked for",async()=>{
 const [,offer,got]=await onTheSpot({items:[[DOSE,3]],food:0},[[DOSE,1],[OTHER_DOSE,9]]);
 assert.deepEqual(offer,[[DOSE,1],[OTHER_DOSE,2]]);assert.deepEqual(got,offer);
 const bot=boss({meshResupplyRequest:()=>({items:[[DOSE,2]],food:0})});
 assert.deepEqual(bot.verifyResupplyItems([[DOSE,2],[OTHER_DOSE,2]]).map(i=>[i.id,i.qty]),[[DOSE,2]]);
});
test("a full pack: quest items first, then food",async()=>{
 const ask={items:[[BREAD,1],[ROPE,1]],food:10};
 assert.deepEqual((await onTheSpot(ask,[[BREAD,40],[ROPE,1]],{free:4}))[2],[[BREAD,3],[ROPE,1]]);
 assert.deepEqual((await onTheSpot(ask,[[BREAD,40],[ROPE,1]],{free:2}))[2],[[BREAD,1],[ROPE,1]]);
 assert.deepEqual((await onTheSpot(ask,[[BREAD,40],[ROPE,1]],{free:0}))[2],[]);
 // Much food does not push a quest item out of the offer either.
 const offer=(await onTheSpot({items:[[BREAD,1],[ROPE,1]],food:20},[[BREAD,90],[ROPE,1]]))[1];
 assert.ok(offer.some(([id])=>id===ROPE));assert.ok(offer.every(([id,q])=>q<=(id===BREAD?21:1)));
});
test("a stack takes one place",()=>{
 room=1;const bot=boss({meshResupplyRequest:()=>({items:[[ARROWS,300],[ROPE,1]],food:0})});
 assert.deepEqual(bot.verifyResupplyItems([[ARROWS,300],[ROPE,1]]).map(i=>[i.id,i.qty]),[[ARROWS,300]]);room=28;
});

function refusal(seenAgain){
 let rows=[[ROPE,1]];
 const b=boss({cachedBankOnly:new Map([[ROPE,5]]),meshSameWorldPeers:()=>[{peerId:"a",name:"A"}],readPeerBankCache:()=>({at:clock,bank:[],levels:{},quests:{},readyQuestNeeds:rows}),
  buildOwnershipIndexFromPeerCache:()=>({}),mergePeerSkillAndQuestTelemetry:()=>({}),qmSpareCoins:()=>0,computeGearNeedsForAccount:empty});
 b.qmSession={sentLog:[],owned:new Map(),asked:new Map(),servicedPeers:new Set()};
 const want=()=>b.collectFleetGearDemand(clock).totals.map(x=>[x.id,x.totalQty]);
 want();b.noteQmOwned("a",ROPE,1);
 if(seenAgain)assert.deepEqual(want(),[]);
 b.cachedBankOnly.clear();clock+=1000;rows=[];want();
 clock+=1000;rows=[[ROPE,1]];b.cachedBankOnly.set(ROPE,5);
 return want();
}
test("a refusal ends with the first newer list, seen in between or not",()=>{
 assert.deepEqual(refusal(true),[[ROPE,1]]);assert.deepEqual(refusal(false),[[ROPE,1]]);
});
test("a refused substitute counts for the item asked for",()=>{
 const b=boss({cachedBankOnly:new Map([[OTHER_DOSE,5]]),meshSameWorldPeers:()=>[{peerId:"a",name:"A"}]});
 b.qmSession={sentLog:[],owned:new Map(),asked:new Map(),servicedPeers:new Set()};
 const list=(rows)=>{clock+=1000;b.mesh.digests.set("a",{at:clock,gearNeeds:[],readyQuestNeeds:rows});clock+=1000;};
 const want=()=>b.collectFleetGearDemand(clock).totals.map(x=>[x.id,x.totalQty]);
 list([[DOSE,1]]);assert.deepEqual(want(),[[DOSE,1]]);
 b.noteQmOwned("a",OTHER_DOSE,1);assert.deepEqual(want(),[]);
 list([[DOSE,1]]);assert.deepEqual(want(),[]);list([]);want();list([[DOSE,1]]);assert.deepEqual(want(),[[DOSE,1]]);
});
