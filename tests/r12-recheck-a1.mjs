// The findings A1-R1, R2, R3 and R5 of the recheck of 10.38.2, each as the test that failed before the fix.
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
const empty=()=>[], no=()=>false;
let clock=1e12; Date.now=()=>clock;
globalThis.__rs2b0t={apiVersion:1,Tile,reader:{},events:{on:()=>no},Trade:{active:no},ChatDialog:{isOpen:no},Shop:{isOpen:no},
 Game:{tile:()=>new Tile(3013,3355),inCombat:no,ingame:()=>true},Skills:{xp:()=>0,level:()=>60,hpFraction:()=>1},
 Inventory:{items:empty,countById:()=>0,freeSlots:()=>28},Equipment:{items:empty,contains:no},Quests:{points:()=>0},Execution:{delayTicks:async()=>{},noteProgress(){}},Bank:{isOpen:no,items:empty}};
const {meshQuartermasterMethods:qm}=await import("../src/mesh/quartermaster/meshQuartermaster.js");
const {qmDeliveryMethods:dl}=await import("../src/mesh/quartermaster/qmDelivery.js");
const {navigationMethods:nav}=await import("../src/services/navigation/navigation.js");
const {runtimeMethods}=await import("../src/core/runtime.js");
const ROPE=954,SILK=950,DOSE3=175,DOSE4=179;
const settings={num:(k,d)=>d,bool:(k,d)=>d};
const boss=(o={})=>({...qm,...dl,...nav,settings,mesh:{peers:new Map(),digests:new Map(),peerId:"boss",qmBuyCooldown:new Map()},isDesignatedQuartermaster:()=>true,isActiveQuartermasterLeader:()=>true,
 cachedBankOnly:new Map(),questReserved:new Map(),questStatuses:[],fleetStock:new Map(),idNames:new Map(),normalizeItemId:i=>i.id,buildFullOwnershipIndex:()=>({}),ownsExactItem:no,qmSession:null,log(){},
 heldFood:()=>null,noteQmPeerResult(){},isQmTradeOneByOne:no,...o});

test("R1 a refused save is tried again after five seconds, also right after a good one",()=>{
 let full=false,tries=0,saved=null;
 globalThis.localStorage={length:0,key:()=>null,getItem:()=>null,setItem(k,v){tries++;if(full)throw Object.assign(new Error("quota"),{name:"QuotaExceededError"});saved=JSON.parse(v);}};
 const c={...runtimeMethods,prog:{savedAt:0},getMyName:()=>"Boss",fleetStock:new Map([[ROPE,3]]),cannon:{},agility:{},thieving:{},firemaking:{},log(){}};
 for(const k of ["extraWanted","sourceFails","questDeaths","gearAsked","toolUpgradeAsked","priceHistory"])c[k]=new Map();
 c.saveState(true);assert.deepEqual(saved.fleetStock,[[ROPE,3]]);
 clock+=1000;full=true;c.fleetStock.set(ROPE,2);c.saveState(true);
 full=false;const first=tries;
 clock+=4999;c.saveState(false);c.saveState(true);assert.equal(tries,first);
 clock+=1;c.saveState(false);assert.deepEqual(saved.fleetStock,[[ROPE,2]]);
 const done=tries;clock+=6000;c.saveState(false);assert.equal(tries,done); // the usual thirty seconds again
 clock+=24000;c.saveState(false);assert.ok(tries>done);
 delete globalThis.localStorage;
});

// One tick of handing out. `busy` holds the answers to "are you free?".
function handout(bank,peers,seen={},busy={}){
 const pings=[],polls=[];let end=null;
 const b=boss({cachedBankOnly:new Map(bank),collectFleetGearDemand:()=>({peers,totals:[]}),crossToQmSide:async()=>true,
  pickQmMeeting:()=>({name:"x",tile:{x:1,z:1,level:0}}),isAtQmBase:()=>true,qmPeerBusyReason:(id)=>busy[id]??"",
  sendQmAskFree(q,open,now){polls.push(open.map(p=>p.peerId));q.freeAsk={askId:"q",at:now,asked:new Set(open.map(p=>p.peerId)),answers:new Map(open.map(p=>[p.peerId,busy[p.peerId]??""]))};},
  sendMeshPacket(type,pkt){if(type==="QM_PING")pings.push([pkt.to,pkt.items.map(([id,qty])=>[id,qty])]);},writeQmDirective(){},finishQuartermasterSession:async(r)=>{end=r;}});
 for(const p of peers)b.mesh.peers.set(p.peerId,{peerId:p.peerId,name:p.name,qmBusy:"",waitsForQm:0,...seen[p.peerId]});
 b.qmSession={phase:"distribute",startedAt:clock,capFrom:0,shopQueue:[],hubQueue:[],collectQueue:[],busyAt:new Map(),servicedPeers:new Set(),deliveredPeers:new Set(),sentAt:new Map(),sentLog:[],owned:new Map(),deliveredToPeer:new Map(),packClearTries:0,crossTo:null,stockFirst:"done",sideFails:0};
 const run=async(n=6)=>{for(let i=0;i<n&&!pings.length&&!end;i++){clock+=600;await b.runQuartermasterJob();}};
 return {b,pings,polls,run,end:()=>end};
}
const bot=(id,...items)=>({peerId:id,name:id,side:"east",distToHub:1,items:items.map(([i,qty])=>({id:i,qty,cat:"quest"}))});
test("R2 the bot that was promised the rope gets it, not the nearer one",async()=>{
 const h=handout([[ROPE,1]],[bot("alice",[ROPE,1]),bot("dora",[ROPE,1])],{dora:{waitsForQm:clock}});
 await h.run();
 assert.deepEqual(h.b.mesh.qmOwed,["dora"]);assert.deepEqual(h.pings,[["dora",[[ROPE,1]]]]);
});
test("R2 what he sends is the part that was dealt to the bot, not all there is",async()=>{
 const h=handout([[SILK,3]],[bot("alice",[SILK,3]),bot("dora",[SILK,2])],{dora:{waitsForQm:clock}});
 h.b.pickQmMeeting=(p)=>({name:p.name,tile:{x:1,z:1,level:0}});
 await h.run();assert.deepEqual(h.pings,[["alice",[[SILK,1]]]]);
});
test("R2 the part of a bot that turns out to be busy goes to the next one",async()=>{
 const h=handout([[ROPE,1]],[bot("alice",[ROPE,1]),bot("dora",[ROPE,1])],{dora:{waitsForQm:clock}},{dora:"mid_quest"});
 await h.run();
 assert.deepEqual(h.pings,[["alice",[[ROPE,1]]]]);assert.equal(h.b.qmSession.busyAt.has("dora"),true);
});
test("R2 a bot there is nothing for is not asked, and mixed doses go together",async()=>{
 const h=handout([[DOSE3,1],[DOSE4,1]],[bot("alice",[ROPE,1]),bot("dora",[DOSE4,2])]);
 await h.run();
 assert.deepEqual(h.polls,[["dora"]]);
 assert.deepEqual(h.pings[0][1].map(([,q])=>q).reduce((a,q)=>a+q,0),2);
});
test("R3 all busy is only said when nobody else is short",async()=>{
 const h=handout([[ROPE,1]],[bot("alice",[ROPE,1]),bot("dora",[SILK,1])],{},{alice:"mid_quest"});
 await h.run();assert.equal(h.end(),"some_still_short");
 const g=handout([[ROPE,1]],[bot("alice",[ROPE,1])],{},{alice:"mid_quest"});
 await g.run();assert.equal(g.end(),"all_peers_busy");
});

function starter(bank,peers,busy,source=()=>null){
 const totals=new Map();for(const p of peers)for(const it of p.items){const t=totals.get(it.id)??{id:it.id,totalQty:0,cat:"quest",estCost:10};t.totalQty+=it.qty;totals.set(it.id,t);}
 const b=boss({cachedBankOnly:new Map(bank),collectFleetGearDemand:()=>({peers,totals:[...totals.values()]}),hasAuditedBankOnce:true,resolveQmShopSource:source,qmShopCandidates:id=>[source(id)].filter(Boolean),
  isMidQuestStep:no,meshElectQuartermaster:()=>({isSelf:true}),readQmDirective:()=>null,canQuartermasterUseHub:no,qmGivers:()=>[],qmCraftable:()=>0,shouldQmStockUp:no,meshSameWorldPeers:()=>peers.map(p=>b.mesh.peers.get(p.peerId)),isPeerEligibleForQm:()=>true,isMeshEnabled:()=>true});
 for(const p of peers)b.mesh.peers.set(p.peerId,{peerId:p.peerId,name:p.name,qmBusy:busy.includes(p.peerId)?"mid_quest":""});
 return b;
}
const starts=async(b)=>{b.mesh.qmInitialSyncDone=true;b.cachedBankOnly.set(995,1e6);b.mesh.world=1;const r=await b.meshMaybeStartQuartermaster(clock);const s=!!b.qmSession;b.qmSession=null;b.mode="";b.activeJob=null;return r===true&&s;};
test("R3 one bot's stocked item does not start a round for another bot's missing one",async()=>{
 const none=starter([[ROPE,1]],[bot("alice",[ROPE,1]),bot("dora",[SILK,1])],["alice"]);
 assert.equal(await starts(none),false);
 const free=starter([[ROPE,1]],[bot("alice",[ROPE,1]),bot("dora",[SILK,1])],["dora"]);
 assert.equal(await starts(free),true);
});
test("R3 a busy bot's shopping keeps its pause, a free bot's does not wait for it",async()=>{
 const shop=()=>({npc:"x"});
 const b=starter([],[bot("alice",[ROPE,1]),bot("dora",[SILK,1])],["alice"],(id)=>id===ROPE?shop():null);
 assert.equal(await starts(b),true);clock+=60000;assert.equal(await starts(b),false);clock+=300000;assert.equal(await starts(b),true);
 const f=starter([],[bot("alice",[ROPE,1])],[],shop);
 f.mesh.qmBusyShopAt=clock;assert.equal(await starts(f),true);
});

function round(needs){
 const b=boss({meshSameWorldPeers:()=>[{peerId:"a",name:"A"}],isPeerEligibleForQm:()=>true,readPeerBankCache:()=>null,isQmPeerPaused:no,canQuartermasterUseHub:no,resolveQmShopSource:()=>null,referencePrice:()=>1,cachedBankOnly:new Map([[ROPE,5],[SILK,5]])});
 b.qmSession={sentLog:[],owned:new Map(),servicedPeers:new Set()};
 b.list=(rows)=>{clock+=1000;b.mesh.digests.set("a",{at:clock,gearNeeds:[],readyQuestNeeds:rows});clock+=1000;};
 b.want=()=>b.collectFleetGearDemand(clock).totals.map(x=>[x.id,x.totalQty]);
 b.list(needs);return b;
}
test("R5 a refused item can be asked for again once it was off the list",()=>{
 const b=round([[ROPE,1]]);
 b.noteQmOwned("a",ROPE,1);assert.deepEqual(b.want(),[]);
 b.list([[ROPE,1]]);assert.deepEqual(b.want(),[]); // the same request, sent again
 b.list([[SILK,1]]);assert.deepEqual(b.want(),[[SILK,1]]);
 b.list([[ROPE,1]]);assert.deepEqual(b.want(),[[ROPE,1]]);
});
test("R5 the same when he has none in his bank at that moment, and with an empty list",()=>{
 const b=round([[ROPE,1]]);b.cachedBankOnly.clear();
 b.noteQmOwned("a",ROPE,1);b.list([]);assert.deepEqual(b.want(),[]);
 b.list([[ROPE,1]]);assert.deepEqual(b.want(),[[ROPE,1]]);
});
test("R5 gear that he only has no source for counts as still on the list",()=>{
 const b=round([]);let shop=true,needs=true;
 b.readPeerBankCache=()=>({at:clock,bank:[],levels:{},quests:{}});b.mesh.digests.clear();
 Object.assign(b,{buildOwnershipIndexFromPeerCache:()=>({}),mergePeerSkillAndQuestTelemetry:()=>({}),qmSpareCoins:()=>0,resolveQmShopSource:()=>shop?{npc:"x"}:null,
  computeGearNeedsForAccount:(i,l,q,o)=>needs&&o.canSourceId(1333)?[[1333,1,"combat",100]]:[]});
 const want=()=>{clock+=1000;return b.want().length;};
 assert.equal(want(),1);b.noteQmOwned("a",1333,1);assert.equal(want(),0);
 shop=false;want();shop=true;assert.equal(want(),0); // the shop was only left out for a while
 needs=false;want();needs=true;assert.equal(want(),1); // really off the list
});
