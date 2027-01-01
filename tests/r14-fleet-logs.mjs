// Fleet regressions covering raw bear meat and rounds that end with nothing.
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
const empty=()=>[], no=()=>false;
let clock=1e12,pack=[],xp=0; Date.now=()=>clock;
const count=(id)=>pack.filter(i=>i.id===id).length;
const raw=(id,name)=>({id,name,count:1,async useOn(){pack.splice(pack.findIndex(i=>i.id===id),1);xp+=30;}});
globalThis.__rs2b0t={apiVersion:1,Tile,reader:{},events:{on:()=>no},Trade:{active:no},ChatDialog:{isOpen:no,isMakeMenu:no,canContinue:no,isMainMakePanel:no},Shop:{isOpen:no},
 Game:{tile:()=>new Tile(3273,3180),inCombat:no,ingame:()=>true},Skills:{xp:()=>xp,level:()=>42,hpFraction:()=>1},
 Locs:{query:()=>({name:()=>({withinOf:()=>({nearest:()=>({})})})})},
 Inventory:{items:()=>pack,countById:count,count:()=>0},Equipment:{items:empty,contains:no},Quests:{points:()=>0},Execution:{delayTicks:async()=>{},delayUntil:async()=>{},noteProgress(){}},Bank:{isOpen:no,items:empty}};
const {evaluateQuests,SKILLS}=await import("../src/planner/engine.js");
const {QUEST_CATALOG,normQuest}=await import("../src/data/quests.js");
const {RECIPES}=await import("../src/data/recipes.js");
const {RAW_SET,itemName,lcName,RAW_COOK_LEVEL}=await import("../src/data/items.js");
const {upkeepMethods:up}=await import("../src/core/upkeep.js").then(m=>({upkeepMethods:Object.values(m).find(v=>v?.cookRaw)}));
const {trainMethods:tr}=await import("../src/activities/skills/bankstanding.js").then(m=>({trainMethods:Object.values(m).find(v=>v?.runTrainJob)}));
const {meshQuartermasterMethods:qm}=await import("../src/mesh/quartermaster/meshQuartermaster.js");
const {qmDeliveryMethods:dl}=await import("../src/mesh/quartermaster/qmDelivery.js");
const {navigationMethods:nav}=await import("../src/services/navigation/navigation.js");
const BEEF=2132,RAT=2134,BEAR=2136,CHICKEN=2138,MEATS=[BEEF,RAT,BEAR,CHICKEN];
const look=(status,n,mode=true)=>{const m=new Map(QUEST_CATALOG.map(q=>[normQuest(q.name),"complete"]));if(status)m.set(normQuest("Druidic Ritual"),status);else m.delete(normQuest("Druidic Ritual"));
 return evaluateQuests(Object.fromEntries(SKILLS.map(s=>[s,60000])),new Map(MEATS.map(id=>[id,n])),m,mode,100);};
test("bear and rat meat are never cooked",()=>{
 for(const r of RECIPES.filter(r=>r.skill==="cooking"))assert.ok(!r.inputs.some(i=>[BEAR,RAT].includes(i.id)),r.name);
 pack=[raw(BEAR,"Raw bear meat"),raw(RAT,"Raw rat meat")];
 assert.deepEqual({...up}.heldCookableRaw(BEAR),[]);
});
test("whatever the plan can choose, the cooking step accepts",()=>{
 for(const r of RECIPES.filter(r=>r.skill==="cooking"))assert.ok(RAW_SET.has(lcName(itemName(r.inputs[0].id)))&&r.inputs[0].id in RAW_COOK_LEVEL,r.name);
});
test("the four meats are kept until Druidic Ritual is complete",()=>{
 for(const st of ["not_started","in_progress","unknown",null]){
  const r=look(st,3);
  for(const id of MEATS){assert.equal(r.remainingStock.get(id),2,`${st} ${id}`);assert.equal(r.questReserved.get(id),1);}
  if(st!=="not_started")assert.equal(r.questNeeds.has(BEAR),false); // it asks for nothing
 }
 assert.equal(look("complete",3).remainingStock.get(BEEF),3);
 assert.equal(look("in_progress",3,false).remainingStock.get(BEEF),3); // quests are off
});
const cook=(reserved,bank={})=>({...up,...tr,questReserved:new Map([[BEEF,reserved]]),cachedBankOnly:new Map(Object.entries(bank).map(([k,v])=>[+k,v])),resolveNearestBank:()=>null,log(){},hasUrgentQmInterrupt:no,canTravelTo:()=>true,filterSpotsByRoute:s=>s,isQuestConfirmedComplete:()=>true,checkJobSkillGoal:()=>null});
test("cooking stops before the piece the quest wants",async()=>{
 pack=Array.from({length:5},()=>raw(BEEF,"Raw beef"));
 const b=cook(1);for(let i=0;i<9;i++)await b.cookRaw();
 assert.equal(count(BEEF),1);assert.equal(await b.cookRaw(BEEF),false);
 pack=[raw(BEEF,"Raw beef")];await cook(1,{[BEEF]:1}).cookRaw();assert.equal(count(BEEF),0); // the bank holds the quest's piece
 pack=[raw(BEEF,"Raw beef")];await cook(0).cookRaw();assert.equal(count(BEEF),0);
});
test("training goes to the bank when only the quest's piece is left, not in circles",async()=>{
 pack=Array.from({length:3},()=>raw(BEEF,"Raw beef"));
 const b=cook(1);let bank=0;b.trainRestock=async(job)=>{bank++;job.exhausted="ran out of materials";};b.endTrainJob=(job)=>{b.activeJob=null;};
 b.activeJob={skill:"cooking",recipe:{name:"Cook beef"},steps:[{kind:"cook",a:BEEF,watch:BEEF}],stepIdx:0,stuck:0};
 let n=0;while(b.activeJob&&n++<20)await b.runTrainJob();
 assert.equal(count(BEEF),1);assert.equal(bank,1);assert.ok(n<8);
});

const ROPE=954,STAFF=1387;
function boss(peers,seen,pauses={}){
 const totals=new Map();for(const p of peers)for(const it of p.items){const t=totals.get(it.id)??{id:it.id,totalQty:0,cat:"quest",estCost:10};t.totalQty+=it.qty;totals.set(it.id,t);}
 const b={...qm,...dl,...nav,settings:{num:(k,d)=>d,bool:(k,d)=>d},mesh:{peers:new Map(),digests:new Map(),peerId:"boss",qmBuyCooldown:new Map(),qmPeerPause:new Map(Object.entries(pauses)),qmInitialSyncDone:true},isDesignatedQuartermaster:()=>true,isActiveQuartermasterLeader:()=>true,
  cachedBankOnly:new Map([[ROPE,9],[995,1e6]]),questReserved:new Map(),questStatuses:[],fleetStock:new Map(),idNames:new Map(),normalizeItemId:i=>i.id,buildFullOwnershipIndex:()=>({}),ownsExactItem:no,qmSession:null,log(){},
  collectFleetGearDemand:()=>({peers,totals:[...totals.values()]}),hasAuditedBankOnce:true,resolveQmShopSource:()=>null,isMidQuestStep:no,meshElectQuartermaster:()=>({isSelf:true}),readQmDirective:()=>null,canQuartermasterUseHub:no,qmGivers:empty,qmCraftable:()=>0,shouldQmStockUp:no,meshSameWorldPeers:()=>peers,isPeerEligibleForQm:()=>true,isMeshEnabled:()=>true};
 for(const p of peers)b.mesh.peers.set(p.peerId,{peerId:p.peerId,name:p.name,qmBusy:"",...seen[p.peerId]});
 return b.meshMaybeStartQuartermaster(clock).then(r=>r===true&&!!b.qmSession);
}
const bot=(id,item)=>({peerId:id,name:id,items:[{id:item,qty:1,cat:"quest"}]});
test("no round for a bot that is still left alone, though it is free again",async()=>{
 const peers=[bot("free",STAFF),bot("runner",ROPE)],paused={runner:{until:clock+90000,at:clock-30000,busy:true,fails:0}};
 assert.equal(await boss(peers,{},paused),false);
 assert.equal(await boss(peers,{runner:{waitsForQm:clock-1000}},paused),true); // it waits for him now
 assert.equal(await boss(peers,{},{runner:{...paused.runner,until:clock-1}}),true); // the pause is over
 assert.equal(await boss(peers,{runner:{qmBusy:"out_of_reach"}}),false);
});
