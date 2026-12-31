// Fighting for items without a shop: who goes, how many, and when it ends.
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
const empty=()=>[], no=()=>false;
let clock=1e12,here=new Tile(2655,3283),levels={},sent=[]; Date.now=()=>clock;
const pack=new Map();
globalThis.__rs2b0t={apiVersion:1,Tile,reader:{},events:{on:()=>no},Trade:{active:no},ChatDialog:{isOpen:no},Shop:{isOpen:no},
 Game:{tile:()=>here,inCombat:no,ingame:()=>true},Skills:{xp:()=>0,level:(s)=>levels[s]??70,hpFraction:()=>1},Locs:{},Npcs:{},
 Inventory:{items:empty,countById:(id)=>pack.get(id)??0,free:()=>28},Equipment:{items:empty,contains:no},Quests:{points:()=>0},Execution:{delayTicks:async()=>{},delayUntil:async()=>{}},Bank:{isOpen:no,items:empty}};
const {dropHuntMethods:dh,brimhavenRoom,inWaterfallDungeon}=await import("../src/activities/combat/dropHunt.js");
const {qmProductionMethods:pr}=await import("../src/mesh/quartermaster/qmProduction.js");
const {meshMethods:mesh}=await import("../src/mesh/mesh.js").then(m=>({meshMethods:Object.values(m).find(v=>v?.qmBusyReason)}));
const {DROP_HUNTS,PVM_CAMPS}=await import("../src/data/world.js");
const SCIM=1333,HELM=1163,ROPE=954,MIN=60000;
const qm=(o={})=>({...pr,...dh,mesh:{peerId:"boss",qmJobs:null,qmOwed:[]},isFreeForHunt:()=>true,huntCamps:empty,...o});
const peer=(id,hunts,o={})=>({peerId:id,hunts,huntFree:true,jobNo:[],hunting:"",...o});
const assign=(b,needs,peers,jobs={})=>{b.assignQmHunts(jobs,new Map(needs),peers,clock);b.mesh.qmJobs=jobs;return jobs;};
const all=Object.keys(PVM_CAMPS).filter(k=>PVM_CAMPS[k].hunters);
test("five at most, not all at one place, and both items get hunters",()=>{
 const peers=Array.from({length:12},(_,i)=>peer("p"+i,all));
 const jobs=assign(qm(),[[SCIM,24],[HELM,19]],peers);
 const list=Object.values(jobs);assert.equal(list.length,5);
 for(const camp of all)assert.ok(list.filter(j=>j.hunt===camp).length<=PVM_CAMPS[camp].hunters,camp);
 assert.ok(list.some(j=>j.id===SCIM)&&list.some(j=>j.id===HELM));assert.equal(jobs.boss,undefined);
 for(const j of list)assert.ok(DROP_HUNTS[j.id].includes(j.hunt));
});
test("whoever is at it stays, even while busy in the dungeon; after four hours another one",()=>{
 const b=qm(),peers=[peer("a",all),peer("b",all)];
 const one=assign(b,[[HELM,1]],peers);assert.equal(one.a.hunt,"brimdemon");
 peers[0]=peer("a",empty(),{huntFree:false,hunting:"brimdemon"});clock+=60*MIN;
 const two=assign(b,[[HELM,1]],peers);assert.equal(two.a.since,one.a.since);
 clock+=200*MIN;assert.equal(assign(b,[[HELM,1]],peers).a,undefined);
 assert.deepEqual(assign(qm(),[],peers),{});
});
test("he refuses nobody's refusal, and goes himself only when nobody else can",()=>{
 assert.deepEqual(assign(qm(),[[HELM,3]],[peer("a",all,{jobNo:[HELM]}),peer("b",[]),peer("c",all,{huntFree:false})]),{});
 const strong={huntCamps:()=>["brimdemon"]};
 assert.equal(assign(qm(strong),[[HELM,3]],[peer("b",[])]).boss.hunt,"brimdemon");
 assert.equal(assign(qm(strong),[[HELM,3]],[peer("a",all)]).boss,undefined);
 assert.equal(assign(qm({...strong,mesh:{peerId:"boss",qmOwed:["b"]}}),[[HELM,3]],[peer("b",[])]).boss,undefined);
 assert.equal(assign(qm({...strong,isFreeForHunt:no}),[[HELM,3]],[peer("b",[])]).boss,undefined);
});
const hunter=(o={})=>({...pr,...dh,...mesh,hasAuditedBankOnce:true,isSkillDisabled:no,foodCount:()=>60,cachedBankOnly:new Map([[995,9000]]),bankStock:new Map([[1351,1],[295,1],[ROPE,1]]),meleeAvg:()=>65,bestGearFor:()=>({}),questMap:new Map([["waterfall quest","complete"]]),log(){},saveState(){},isMeshEnabled:()=>true,isActiveQuartermasterLeader:no,isMidQuestStep:no,...o});
test("who is fit for what",()=>{
 assert.deepEqual(hunter().huntCamps(),["firegiant","brimfire","brimdemon"]);
 assert.deepEqual(hunter({questMap:new Map()}).huntCamps(),["brimfire","brimdemon"]);
 assert.deepEqual(hunter({meleeAvg:()=>57,questMap:new Map()}).huntCamps(),["brimfire"]);
 for(const o of [{meleeAvg:()=>50},{foodCount:()=>10},{cachedBankOnly:new Map([[995,1000]])},{bestGearFor:()=>null},{isSkillDisabled:()=>true}])assert.deepEqual(hunter(o).huntCamps(),[]);
 levels={woodcutting:20};assert.deepEqual(hunter().huntCamps(),["firegiant"]);levels={};
});
test("free for a hunt: quests that are only ready do not count, a running one does",()=>{
 const b=(o)=>hunter({hasFareRequest:no,readyForAIOQuester:["x"],...o}).isFreeForHunt();
 assert.equal(b({}),true);assert.equal(b({activeJob:{type:"train"}}),true);
 for(const o of [{activeJob:{type:"native_quest"}},{activeJob:{type:"shop",isQuest:true}},{resupply:{}},{isMidQuestStep:()=>true},{meshTransfer:{}}])assert.equal(b(o),false);
});
test("two deaths end it for that place",()=>{
 const b=hunter({activeJob:{hunt:{id:HELM,camp:"brimdemon"}}});
 b.noteHuntDeath();assert.ok(b.huntCamps().includes("brimdemon"));
 b.noteHuntDeath();assert.deepEqual(b.huntCamps(),["firegiant","brimfire"]);
});
test("it goes on as long as the Quartermaster wants it",()=>{
 const job={hunt:{id:HELM,camp:"brimdemon"}};let order={id:HELM,qty:2,hunt:"brimdemon"};
 const b=hunter({myQmJob:()=>order});assert.equal(b.huntStillWanted(job),true);
 order={id:SCIM,qty:2,hunt:"brimfire"};assert.equal(b.huntStillWanted(job),false);order=null;assert.equal(b.huntStillWanted(job),false);
});
test("no calls to a bot down there; it is free at the bank",()=>{
 const b=hunter({activeJob:{campKey:"brimdemon",type:"pvm_camp"}});
 assert.equal(b.qmBusyReason(),"");
 for(const t of [new Tile(2700,9564),new Tile(2660,9562),new Tile(2660,9585),new Tile(2636,9492,2)]){here=t;assert.equal(b.qmBusyReason(),"in_dungeon");}
 here=new Tile(2655,3283);
});
test("the rooms of Brimhaven Dungeon",()=>{
 const r=(x,z,l=0)=>brimhavenRoom(new Tile(x,z,l));
 assert.deepEqual([r(2713,9564),r(2691,9564),r(2689,9564),r(2683,9568),r(2683,9570),r(2649,9591),r(2643,9595,2),r(2636,9480,2),r(2650,9500),r(2744,3152)],["hall","hall","giants","giants","stairs","stairs","upper","upper","other",""]);
 assert.equal(inWaterfallDungeon(new Tile(2575,9893)),true);assert.equal(inWaterfallDungeon(new Tile(2575,3493)),false);
});
test("a bot that does not set out loses its place for an hour",()=>{
 const b=qm(),a=peer("a",all);
 assert.ok(assign(b,[[HELM,1]],[a]).a);clock+=29*MIN;assert.ok(assign(b,[[HELM,1]],[a,peer("b",all)]).a);
 clock+=2*MIN;const j=assign(b,[[HELM,1]],[a,peer("b",all)]);assert.equal(j.a,undefined);assert.ok(j.b);
 clock+=61*MIN;assert.ok(assign(qm({mesh:{...b.mesh,qmJobs:null}}),[[HELM,1]],[a]).a);
});
test("the order waits for the next bank, and the training is set aside",()=>{
 let near=false,started=0,saved=0;
 const b=hunter({mesh:{},hasFareRequest:no,activeJob:{type:"train"},myQmJob:()=>({id:HELM,qty:1,hunt:"brimdemon"}),isNearAnyBank:()=>near,suspendTaskForQuartermaster(){saved++;},tryStartQmJob(){started++;return true;}});
 assert.equal(b.switchToHunt(),false);near=true;assert.equal(b.switchToHunt(),true);assert.deepEqual([saved,started],[1,1]);
 b.activeJob={type:"pvm_camp",hunt:{}};assert.equal(b.switchToHunt(),false);
 b.activeJob={type:"native_quest"};assert.equal(b.switchToHunt(),false);
 b.activeJob=null;b.myQmJob=()=>({id:HELM,qty:1});assert.equal(b.switchToHunt(),false);
});
test("a gathering order interrupts training at a bank, or after ten minutes; not again at once, and not for what lies ready",()=>{
 let near=false,started=0,spare=0,ok=true;
 const b=hunter({mesh:{},hasFareRequest:no,activeJob:{type:"combat"},myQmJob:()=>({id:231,qty:5}),isNearAnyBank:()=>near,isFreeForQmJob:()=>true,meshSurplusOf:()=>spare,suspendTaskForQuartermaster(){},tryStartQmJob(){started++;return ok;}});
 assert.equal(b.switchToHunt(),false);near=true;ok=false;assert.equal(b.switchToHunt(),false);assert.equal(started,1);assert.equal(b.switchToHunt(),false);assert.equal(started,1);
 clock+=10*MIN;near=false;ok=true;assert.equal(b.switchToHunt(),true);assert.equal(started,2);clock+=10*MIN;spare=5;assert.equal(b.switchToHunt(),false);assert.equal(started,2);
 spare=0;clock+=10*MIN;b.activeJob={type:"gather",qmJob:true};assert.equal(b.switchToHunt(),false);
});
