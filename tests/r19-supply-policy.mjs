// Only the Quartermaster gets supplies. Bots ask and train meanwhile; he waits for the fleet at his start.
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
const empty=()=>[], no=()=>false;
let clock=1e12,here=new Tile(2655,3283); Date.now=()=>clock;
globalThis.__rs2b0t={apiVersion:1,Tile,reader:{},events:{on:()=>no},Trade:{active:no},ChatDialog:{isOpen:no},Shop:{isOpen:no,close:async()=>{}},AXES:[],PICKAXES:[],
 Game:{tile:()=>here,inCombat:no,ingame:()=>true},Skills:{xp:()=>0,level:()=>40,hpFraction:()=>1},Locs:{},Npcs:{},
 Inventory:{items:empty,countById:()=>0,free:()=>28,isFull:no},Equipment:{items:empty,contains:no},Quests:{points:()=>0},Execution:{delayTicks:async()=>{},delayUntil:async()=>{}},Bank:{isOpen:no,items:empty}};
const pick=async(path,key)=>Object.values(await import(path)).find(v=>v?.[key]);
const sp=await pick("../src/mesh/supplyPolicy.js","mustAskQm");
const shop=await pick("../src/activities/utilities/shopAndTools.js","resolveShopSource");
const sup=await pick("../src/activities/quests/questSupplies.js","hasDirectSource");
const pr=await pick("../src/mesh/quartermaster/qmProduction.js","refreshQmJobs");
const am=await pick("../src/mesh/quartermaster/amuletOrder.js","assignAmulets");
const qm=await pick("../src/mesh/quartermaster/meshQuartermaster.js","meshElectQuartermaster");
const dl=await pick("../src/mesh/quartermaster/qmDelivery.js","onlineQuartermaster");
const mesh=await pick("../src/mesh/mesh.js","isMeshEnabled");
const snap=await pick("../src/planner/snapshot.js","initActivityRegistry");
const settings=(o={})=>({bool:(k,d)=>o[k]??d,num:(k,d)=>o[k]??d,str:(k,d)=>o[k]??d});
const bot=(o={})=>({...mesh,...shop,...sup,...snap,...pr,...am,...qm,...dl,...sp,settings:settings(o.set),mesh:{peerId:"p",peers:new Map(),digests:new Map(),qmBuyCooldown:new Map()},supplyAsks:new Map(),
 assignedQm:"",knownFleet:[],sourceFails:new Map(),bankStock:new Map(),cachedBankOnly:new Map(),wantedMap:new Map(),readyQuestNeeds:new Map(),questWantedIds:new Set(),coins:50000,idNames:new Map(),logs:[],
 log(m){this.logs.push(m);},saveState(){},meshPublishSupplyDigest(){},getMyName:()=>o.name??"Alice",canTravelTo:()=>true,sortSpots(){},meshClaimSpot(){},meshSameWorldPeers:()=>[],isQuestConfirmedComplete:()=>true,...o});
const ROPE=954,LOG=1511;

test("with a Quartermaster a bot asks, whether he is there or not; only the setting and a quest step change that",()=>{
 const b=bot();assert.equal(b.mustAskQm(),true);
 b.meshSameWorldPeers=()=>[{peerId:"q",name:"Boss",normName:"boss",meshRole:"quartermaster",qmEnabled:true}];assert.equal(b.mustAskQm(),true);
 b.activeJob={type:"native_quest"};assert.equal(b.mustAskQm(),false);
 assert.equal(bot({set:{supplyMode:"independent"}}).mustAskQm(),false);
 assert.equal(bot({set:{enableBotMesh:false}}).mustAskQm(),false);
 const off={enableBotMesh:false,quartermasterName:"Boss"};assert.equal(bot({set:off}).mustAskQm(),true);assert.equal(bot({set:{...off,supplyMode:"independent"}}).mustAskQm(),false);assert.equal(bot({name:"Boss",set:off}).mustAskQm(),false);
 assert.equal(bot({set:{enableBotMesh:false},assignedQm:"boss"}).mustAskQm(),true);
 assert.equal(bot({name:"Boss",set:{quartermasterName:"Boss"}}).mustAskQm(),false);
});
test("buying becomes a request, once, and the plan goes on without the item for half an hour",()=>{
 const b=bot();assert.equal(b.canBuySkillSupplyNow(ROPE,1),true);
 assert.equal(b.startSkillShopJob(ROPE,2,"crafting"),false);assert.equal(b.activeJob,undefined);
 assert.deepEqual(b.openSupplyAsks(),[[ROPE,2]]);assert.equal(b.canBuySkillSupplyNow(ROPE,1),false);
 b.startSkillShopJob(ROPE,1,"crafting");assert.deepEqual(b.openSupplyAsks(),[[ROPE,2]]);assert.equal(b.logs.length,1);
 clock+=31*60000;assert.equal(b.canBuySkillSupplyNow(ROPE,1),true);assert.equal(b.openSupplyAsks().length,1);
 b.bankStock.set(ROPE,1);assert.deepEqual(b.openSupplyAsks(),[[ROPE,1]]);b.bankStock.set(ROPE,2);assert.deepEqual(b.openSupplyAsks(),[]);
 b.askQm(ROPE,3);b.bankStock.clear();clock+=121*60000;assert.deepEqual(b.openSupplyAsks(),[]);
});
test("none of the supply jobs is planned for a bot that has to ask; the same bot plans them on its own",()=>{
 for(const mode of ["quartermaster","independent"]){
  const b=bot({set:{supplyMode:mode},isQmBringing:no,pickSupplyJob:()=>({id:1,qty:1}),pickBestGatherJob:()=>({id:LOG}),activityById:new Map(),activityByMode:new Map(),activities:[]});b.initActivityRegistry();
  b.readyQuestNeeds.set(ROPE,1);b.readyQuestNeeds.set(952,1);b.wantedMap.set(LOG,1);
  const s={readyQuestNeeds:b.readyQuestNeeds,wantedMap:b.wantedMap,coins:50000};
  for(const id of ["pickup","shop","quest_supply","gather"])assert.equal(!!b.activityById.get(id).canRun(s),mode==="independent",`${mode} ${id}`);
  assert.equal(b.hasShopWork(),mode==="independent");
 }
});
test("a supply job from before ends when it runs; ordered work and training go on",async()=>{
 const b=bot({activeJob:{type:"shop",id:ROPE,qty:4,shop:{tile:here}}});await b.runShopJob();
 assert.equal(b.activeJob,null);assert.equal(b.needsReaudit,true);assert.deepEqual(b.openSupplyAsks(),[[ROPE,4]]);
 assert.equal(b.refuseOwnSupply({id:LOG,qmJob:true}),false);b.activeJob={type:"shop",id:LOG,qmJob:true};assert.equal(b.refuseOwnSupply(b.activeJob),true);assert.equal(b.activeJob,null);assert.equal(b.supplyAsks.has(LOG),false);assert.equal(b.refuseOwnSupply({id:LOG,training:true}),false);
});
const worker=(o={})=>bot({hasAuditedBankOnce:true,isFreeForQmJob:()=>true,meshSurplusOf:()=>0,questStatuses:[],collectedQuests:[],spareStock(id){return this.bankStock.get(id)??0;},supplyBlocker:()=>"",
 resolveGatherSource:(id)=>id===LOG||id===434?{kind:id===LOG?"woodcutting":"mining",level:1,tile:here}:null,canGatherNow:()=>true,gatherSpotKey:()=>"k",startSupplyJob(j){this.activeJob={type:"supply",...j};return true;},...o});
test("a bot short of its own quest item is free, and may get the order for it",()=>{
 const b=worker({myQmJob:()=>({id:LOG,qty:6})});b.readyQuestNeeds.set(LOG,6);
 assert.equal(b.hasObtainableQuestNeed(),false);assert.equal(b.tryStartQmJob(),true);assert.equal(b.activeJob.id,LOG);assert.equal(b.activeJob.qmJob,true);
});
test("an order for something made: ingredients first, shop goods are asked for, then the making",()=>{
 const b=worker({myQmJob:()=>({id:1761,qty:4})}); // soft clay: clay and a bucket of water
 assert.equal(b.tryStartQmJob(),true);assert.equal(b.activeJob.id,434);
 b.activeJob=null;b.bankStock.set(434,4);assert.equal(b.tryStartQmJob(),false);assert.ok(b.supplyAsks.has(1925));assert.equal(b.mesh.qmJobNo?.size??0,0);
 for(let i=0;i<9;i++)assert.equal(b.tryStartQmJob(),false);assert.equal(b.mesh.qmJobNo?.size??0,0);
 b.bankStock.set(1925,4);assert.equal(b.tryStartQmJob(),true);assert.equal(b.activeJob.id,1929);
 b.activeJob=null;b.bankStock.set(1929,4);assert.equal(b.tryStartQmJob(),true);assert.equal(b.activeJob.id,1761);assert.equal(b.activeJob.qmJob,true);
});
test("without a name in the settings nobody else takes over while the Quartermaster is away",()=>{
 const q=(name,o={})=>({peerId:name+"1",name,normName:name.toLowerCase(),meshRole:"quartermaster",qmEnabled:true,...o});let on=[q("Boss")];
 const b=bot({meshSameWorldPeers:()=>on,readPeerBankCache:()=>null});
 assert.equal(b.meshElectQuartermaster().name,"Boss");on=[q("Other",{bankCoins:1e6,qmActive:true})];
 assert.equal(b.meshElectQuartermaster(),null);assert.equal(b.onlineQuartermaster(),null);
 on=[q("Boss",{peerId:"new"}),q("Other")];assert.equal(b.meshElectQuartermaster().peerId,"new");assert.equal(b.onlineQuartermaster().peerId,"new");
});
test("start: all there at once, or those present after the chosen time; a double login counts once",()=>{
 const p=(n)=>({peerId:n,normName:n.split("#")[0]});let on=[p("a"),p("a#2")];
 const b=bot({name:"Boss",set:{quartermasterName:"Boss",fleetSize:2},meshSameWorldPeers:()=>on,isPeerEligibleForQm:()=>true,knownFleet:["a","b"]});
 assert.equal(b.fleetReady(),false);clock+=9*60000;assert.equal(b.fleetReady(),false);clock+=61000;assert.equal(b.fleetReady(),true);assert.deepEqual(b.mesh.rosterMissing,["b"]);
 b.mesh={};on=[p("a"),p("b")];assert.equal(b.fleetReady(),true);assert.deepEqual(b.mesh.rosterMissing,[]);on=[];assert.equal(b.fleetReady(),true);
 b.mesh={};b.settings=settings({fleetSize:2,fleetWaitMinutes:"30"});assert.equal(b.fleetReady(),false);clock+=29*60000;assert.equal(b.fleetReady(),false);clock+=61000;assert.equal(b.fleetReady(),true);
});
// DFR-01 and DFR-02
const POWER=1731,DIA=1601;
const fleet=(ids,banks={},spare={})=>{const peers=ids.map((id)=>({peerId:id,jobFree:true,huntFree:true,jobNo:[],levels:{crafting:80,magic:80}}));
 const b=bot({name:"Boss",set:{quartermasterName:"Boss"},hasAuditedBankOnce:true,meshSameWorldPeers:()=>peers,isPeerEligibleForQm:()=>true,isFreeForQmSelfJob:no,noteQmOwed(){},qmPlanAhead:empty,assignQmHunts(){},
  resolveQmShopSource:()=>null,qmTotalSpareWithAnyOf:()=>0,qmSpareBankCount:()=>0,qmCraftable:()=>0,readPeerBankCache:(id)=>({bank:banks[id]??[]}),
  qmGivers:()=>Object.entries(spare).map(([id,rows])=>({peer:{peerId:id},spare:new Map(rows)}))});return b;};
const refresh=(b,totals)=>{b.collectFleetGearDemand=()=>({peers:[],totals});b.mesh.qmJobsAt=0;clock+=61000;b.refreshQmJobs();return b.mesh.qmJobs;};
test("the bot at the amulets keeps them and another one gathers; alone, the gathering stays open",()=>{
 const totals=[{id:LOG,totalQty:10},{id:POWER,totalQty:2}],banks={A:[[DIA,2]]};
 const b=fleet(["A","B"],banks);b.mesh.qmJobs={A:{id:POWER,qty:2,since:clock,make:true}};
 const jobs=refresh(b,totals);assert.equal(jobs.A.make,true);assert.equal(jobs.B.id,LOG);
 const c=fleet(["A"],banks);c.mesh.qmJobs={A:{id:POWER,qty:2,since:clock,make:true}};assert.equal(refresh(c,totals).A.make,true);
 const d=fleet(["A","B"],{...banks,B:[[DIA,2]]}),j=refresh(d,totals);assert.equal(Object.values(j).filter((x)=>x.id===LOG).length,1);assert.equal(Object.values(j).filter((x)=>x.make).length,1);
});
test("the maker's own diamonds count once",()=>{
 const t=[{id:POWER,totalQty:6}];
 assert.equal(refresh(fleet(["A"],{A:[[DIA,2]]},{A:[[DIA,2]]}),t).A.qty,2);
 assert.equal(refresh(fleet(["A"],{A:[[DIA,2]]},{A:[[DIA,2]],B:[[DIA,2]]}),t).A.qty,4);
});

// Herblore ingredients from the ground (review of 10.38.8, 3)
const {herblorePipelineMethods:hb,groundSecondaryName}=await import("../src/activities/skills/herblorePipeline.js");const SNAPE=231;
const brewer=(o={})=>bot({...hb,isSkillDisabled:no,herbloreSupplies:()=>({herbLvl:50}),canBuySkillSupplyNow:no,getSnapshot:()=>({foodCount:20}),...o});
test("snape grass and spiders' eggs are asked for, not collected; the independent bot collects them",()=>{
 const snap={questMap:new Map([["druidic ritual",true]]),xp:{},foodCount:10};
 for(const [unf,sec,lvl] of [[99,231,50],[3004,223,65]]){const s={...snap,usableStock:new Map([[unf,20]])},b=brewer({herbloreSupplies:()=>({herbLvl:lvl})});assert.equal(b.pickNativeHerbSecondaryPlan(s),null);assert.deepEqual(b.openSupplyAsks(),[[sec,20]]);
  assert.equal(brewer({herbloreSupplies:()=>({herbLvl:lvl}),set:{supplyMode:"independent"}}).pickNativeHerbSecondaryPlan(s).def.itemId,sec);}
 const hb2=brewer({herbloreSupplies:()=>({herbLvl:50})});assert.equal(hb2.pickNativeHerbSecondaryPlan({...snap,usableStock:new Map([[97,20]])}),null);assert.deepEqual(hb2.openSupplyAsks(),[[1975,20]]);
});
test("a collecting trip from before ends; one on order goes on",async()=>{
 const def={itemId:SNAPE,name:"Snape grass",mode:"loot"},b=brewer({activeJob:{type:"herb_secondary",def,targetCollect:50,gathered:0,fails:0,trips:0,banking:true}});await b.runHerbSecondaryJob();
 assert.equal(b.activeJob,null);assert.deepEqual(b.openSupplyAsks(),[[SNAPE,50]]);assert.equal(b.forceBankAudit,true);
 const w=brewer({hasAuditedBankOnce:true,isFreeForQmJob:()=>true,meshSurplusOf:()=>0,questStatuses:[],resolveGatherSource:()=>null,myQmJob:()=>({id:SNAPE,qty:50}),findSecondarySourceDef:()=>def});
 assert.equal(w.tryStartQmJob(),true);assert.equal(w.activeJob.type,"herb_secondary");assert.equal(w.activeJob.qmJob,true);assert.equal(w.activeJob.targetCollect,50);assert.equal(w.currentQmWork().id,SNAPE);
 assert.equal(groundSecondaryName(SNAPE),"Snape grass");assert.equal(groundSecondaryName(239),"");
});
test("many are an order for a bot, a few the Quartermaster picks up himself",()=>{
 let j=refresh(fleet(["A"]),[{id:SNAPE,totalQty:40}]);assert.equal(j.A.id,SNAPE);j=refresh(fleet(["A"]),[{id:SNAPE,totalQty:3}]);assert.equal(j.A,undefined);assert.equal(j.p.pickup,true);
});
// Orders outlive a restart (review of 10.38.8, 5)
const named=(id,name,o={})=>({peerId:id,name,normName:name.toLowerCase(),jobFree:true,huntFree:true,jobNo:[],levels:{},...o});
const logs=[{id:LOG,totalQty:10}];
const boss2=(peers,book=[],spare={})=>{const b=fleet([],{},spare);b.meshSameWorldPeers=()=>peers;b.mesh.peers=new Map(peers.map((p)=>[p.peerId,p]));b.qmJobBook=book;return b;};
const owners=(jobs)=>Object.entries(jobs).filter(([,j])=>j.id===LOG).map(([p])=>p);
test("the Quartermaster restarts: whoever had the order keeps it, accepted, half done or finished",()=>{
 const A=named("a","Alice"),B=named("b","Bob");let q=boss2([A,B]);refresh(q,logs);assert.deepEqual(owners(q.mesh.qmJobs),["a"]);const since=q.mesh.qmJobs.a.since,book=JSON.parse(JSON.stringify(q.qmJobBook));
 q=boss2([B,A],book);refresh(q,logs);assert.deepEqual(owners(q.mesh.qmJobs),["a"]);assert.equal(q.mesh.qmJobs.a.since,since);
 q=boss2([B,A],book,{a:[[LOG,5]]});refresh(q,logs);assert.deepEqual(owners(q.mesh.qmJobs),["a"]);assert.equal(q.mesh.qmJobs.a.qty,5);
 q=boss2([B,A],book,{a:[[LOG,10]]});refresh(q,logs);assert.deepEqual(owners(q.mesh.qmJobs),[]);assert.deepEqual(q.qmJobBook,[]);
});
test("his list is lost too: a bot that is at it says so and keeps it, even when it is not free this minute",()=>{
 const A=named("a","Alice",{jobFree:false,working:{id:LOG,qty:10,since:clock-5000}}),q=boss2([named("b","Bob"),A]);refresh(q,logs);assert.deepEqual(owners(q.mesh.qmJobs),["a"]);
});
test("the bot restarts, or is away: its order waits ten minutes for it, then goes to another one",()=>{
 const B=named("b","Bob"),q=boss2([named("a","Alice"),B]);refresh(q,logs);let peers=[B];q.meshSameWorldPeers=()=>peers;
 refresh(q,logs);assert.deepEqual(owners(q.mesh.qmJobs),[]);assert.equal(q.qmJobBook.length,1);peers=[B,named("a2","Alice")];refresh(q,logs);assert.deepEqual(owners(q.mesh.qmJobs),["a2"]);
 peers=[B];refresh(q,logs);clock+=600000;refresh(q,logs);assert.deepEqual(owners(q.mesh.qmJobs),["b"]);
 peers=[named("a3","Alice",{working:{id:LOG,qty:10,since:1}}),B];refresh(q,logs);assert.deepEqual(owners(q.mesh.qmJobs),["b"]); // back too late: one owner only
});
test("a bot stops work that was given to another one, not while his list is still empty",()=>{
 let jobs=null;const b=worker({activeJob:{id:LOG,qmJob:true},onlineQuartermaster:()=>({qmJobs:jobs})});b.mesh.myOrder={id:LOG,qty:10};
 const later=()=>{clock+=121000;return b.dropStaleQmJob();};assert.equal(b.dropStaleQmJob(),false);assert.equal(later(),false);
 jobs={p:{id:LOG}};assert.equal(later(),false);jobs={b:{id:LOG}};assert.equal(b.dropStaleQmJob(),false);assert.equal(later(),true);assert.equal(b.activeJob,null);assert.equal(b.forceBankAudit,true);
});
test("ready quests that do not start keep no bot from working for him; a running one does",()=>{
 const b=bot({isMidQuestStep:no,hasFareRequest:no,qmBusyReason:()=>"",hasAuditedBankOnce:true,readyForAIOQuester:["x"],activeJob:{type:"combat"}});assert.equal(b.isFreeForQmJob(),true);b.activeJob={type:"native_quest"};assert.equal(b.isFreeForQmJob(),false);
});
test("with quests switched off its requests are still published",()=>{
 const b=bot({hasAuditedBankOnce:true,shouldPrepQuests:no,questMap:new Map(),normalizeItemId:(i)=>i.id});assert.deepEqual(b.buildMeshReadyQuestNeeds(),[]);b.askQm(SNAPE,28);assert.deepEqual(b.buildMeshReadyQuestNeeds(),[[SNAPE,28]]);
});
test("the last few of a collecting order stay with the bot that began it, also after a restart",()=>{
 const A=named("a","Alice"),q=boss2([A]);refresh(q,[{id:SNAPE,totalQty:28}]);assert.equal(q.mesh.qmJobs.a.id,SNAPE);const book=JSON.parse(JSON.stringify(q.qmJobBook));
 refresh(q,[{id:SNAPE,totalQty:5}]);assert.equal(q.mesh.qmJobs.a.qty,5);const r=boss2([named("a2","Alice")],book);refresh(r,[{id:SNAPE,totalQty:5}]);assert.equal(r.mesh.qmJobs.a2.id,SNAPE);assert.equal(r.mesh.qmJobs.p,undefined);
});
test("a bot keeps its order while it hands something in or is hurt, not when it is on a quest",()=>{
 for(const [busy,who] of [["other_delivery","a"],["low_hp","a"],["mid_quest","b"]]){const A=named("a","Alice"),q=boss2([A,named("b","Bob")]);refresh(q,logs);Object.assign(A,{jobFree:false,qmBusy:busy});refresh(q,logs);assert.deepEqual(owners(q.mesh.qmJobs),[who],busy);}
});
