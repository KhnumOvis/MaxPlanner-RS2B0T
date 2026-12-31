// Amulets of power on order: who makes them, what it needs, and the steps.
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
const empty=()=>[], no=()=>false;
let clock=1e12; Date.now=()=>clock;
globalThis.__rs2b0t={apiVersion:1,Tile,reader:{},events:{on:()=>no},Trade:{active:no},ChatDialog:{isOpen:no},Shop:{isOpen:no},Game:{tile:()=>new Tile(2655,3283)},Skills:{xp:()=>0,level:()=>75,hpFraction:()=>1},
 Inventory:{items:empty,countById:()=>0},Equipment:{items:empty,contains:no},Quests:{},Execution:{},Bank:{isOpen:no,items:empty}};
const {amuletOrderMethods:am}=await import("../src/mesh/quartermaster/amuletOrder.js");
const {qmProductionMethods:pr}=await import("../src/mesh/quartermaster/qmProduction.js");
const {planner:pl}=await import("../src/planner/skillPlanner.js").then(m=>({planner:Object.values(m).find(v=>v?.jewelryPriorityQueue)}));
const UNCUT=1617,DIA=1601,GOLD=2357,WOOL=1759,COSMIC=564,EARTH=557,RAW=1681,STRUNG=1700,POWER=1731,HOUR=3600000;
const qm=(spare={},banks={},o={})=>({...am,mesh:{qmJobs:null},qmSpareBankCount:(id)=>spare[id]??0,qmGivers:()=>o.givers??[],readPeerBankCache:(id)=>({bank:Object.entries(banks[id]??{}).map(([k,v])=>[+k,v])}),...o});
const peer=(id,crafting=75,magic=60,o={})=>({peerId:id,levels:{crafting,magic},huntFree:true,jobNo:[],...o});
const giver=(id,spare)=>({peer:{peerId:id},spare:new Map(Object.entries(spare).map(([k,v])=>[+k,v]))});
const assign=(b,need,peers,givers=[])=>{const jobs={};b.assignAmulets(jobs,need,peers,givers,clock);b.mesh.qmJobs=jobs;return jobs;};
test("only one that can do all of it, and only as many as there are diamonds",()=>{
 const peers=[peer("low",60),peer("dull",75,50),peer("able"),peer("rich")];
 assert.deepEqual(assign(qm(),28,peers),{});
 assert.equal(assign(qm({[UNCUT]:2}),28,peers).able.qty,2);
 const j=assign(qm({[UNCUT]:1},{rich:{[DIA]:2,[RAW]:1}}),28,peers,[giver("x",{[DIA]:1})]);assert.deepEqual([Object.keys(j),j.rich.qty],[["rich"],5]);
 assert.equal(assign(qm({[UNCUT]:50}),28,peers).able.qty,10);assert.deepEqual(assign(qm({[UNCUT]:5}),0,peers),{});
});
test("the same bot goes on, for four hours at most",()=>{
 const b=qm({[UNCUT]:5}),peers=[peer("a"),peer("b")];
 assert.ok(assign(b,5,peers).a);peers[0].huntFree=false;clock+=HOUR;assert.ok(assign(b,5,peers).a);
 clock+=4*HOUR;assert.ok(assign(b,5,peers).b);
});
test("the material it lacks, less what it has",()=>{
 const b=qm({[UNCUT]:2,[DIA]:1});b.mesh.qmJobs={a:{id:POWER,qty:4,make:true}};
 const need=(bank)=>Object.fromEntries(b.amuletParts("a",new Map(Object.entries(bank).map(([k,v])=>[+k,v]))));
 assert.deepEqual(need({}),{[UNCUT]:2,[DIA]:1,[GOLD]:4,[WOOL]:4,[COSMIC]:4,[EARTH]:40});
 assert.deepEqual(need({[STRUNG]:1,[RAW]:1,[DIA]:2,[GOLD]:9,1385:1}),{[WOOL]:3,[COSMIC]:4});
 assert.deepEqual(b.amuletParts("other",new Map()),[]);
});
const maker=(stock,o={})=>{const started=[];const b={...am,mesh:{},bankStock:new Map(),isMeshEnabled:()=>true,myQmJob:()=>({id:POWER,qty:3,make:true}),usableStockMap:()=>new Map(Object.entries(stock).map(([k,v])=>[+k,v])),canCastEnchantSpell:()=>true,hasToolOrFreeSpawn:()=>true,trainSteps:()=>({steps:[],per:[],tools:[]}),recipeSetsPerTrip:()=>27,log(){},
 pickJewelryJob:()=>({jewel:{key:"diamond_amulet"}}),launchFocusMode(m){b.activeJob={type:m};started.push(m);return true;},...o};return b;};
test("cut, craft, string, enchant: the last step there is material for",()=>{
 const step=(stock,o)=>{const b=maker(stock,o);if(!b.startAmuletStep({id:POWER,qty:3}))return "wait";assert.equal(b.activeJob.qmJob,true);return b.activeJob.recipe?.name??b.activeJob.type;};
 assert.equal(step({}),"wait");assert.equal(step({[UNCUT]:2}),"Cut diamond");assert.equal(step({[DIA]:1}),"wait");
 assert.equal(step({[DIA]:1,[GOLD]:1}),"jewelry");assert.equal(step({[RAW]:1,[UNCUT]:1}),"Cut diamond");assert.equal(step({[RAW]:1,[WOOL]:1}),"String diamond amulet");
 assert.equal(step({[STRUNG]:1,[COSMIC]:1,[DIA]:1,[GOLD]:1}),"enchant");
 assert.equal(step({[STRUNG]:1,[COSMIC]:1},{canCastEnchantSpell:no}),"wait");
});
test("the order comes before its own jewellery, and only while there is one",()=>{
 const b={...pl,...maker({}),countJewelryFamilyStock:()=>0,totalGloriesOwned:()=>0,rubyRingSlotsLeft:()=>0,ringOfForgingSlotsLeft:()=>0,dragonstoneRingSlotsLeft:()=>0};
 const first=(m)=>{const q=b.jewelryPriorityQueue(new Map(m),75)[0];return [q.key,q.craftNeed,q.enchantNeed];};
 assert.deepEqual(first([[STRUNG,1],[RAW,1]]),["diamond_amulet",1,1]);
 b.myQmJob=()=>null;assert.equal(first([])[0],"emerald_ring");
});
test("the maker does not hand its diamonds back",()=>{
 const b={...pr,...am,...maker({}),cachedBankOnly:new Map([[DIA,3]]),idNames:new Map(),mesh:{},questStatuses:[],wantedMap:new Map(),readyQuestNeeds:new Map(),qmSpareBankCount:()=>3};
 assert.equal(b.meshSurplusOf(DIA),0);b.myQmJob=()=>null;assert.equal(b.meshSurplusOf(DIA),3);
});
test("three times nothing: the order goes back",()=>{
 const b=maker({[UNCUT]:2});for(let i=0;i<3;i++)assert.equal(b.startAmuletStep({id:POWER,qty:2}),true);
 assert.equal(b.startAmuletStep({id:POWER,qty:2}),false);assert.equal(b.activeJob,null);assert.ok(b.mesh.qmJobNo.get(POWER)>clock);
 const c=maker({[UNCUT]:2});for(let i=0;i<6;i++){c.bankStock.set(DIA,i);assert.equal(c.startAmuletStep({id:POWER,qty:2}),true);}
});
test("the enchant spells carry the server's names",async()=>{
 if (!process.env.CONTENT_ROOT) return;
 const {ENCHANT_SPELLS}=await import("../src/data/recipes.js");const {readFileSync}=await import("node:fs");
 let page;try{page=readFileSync((process.env.CONTENT_ROOT)+"/scripts/skill_magic/interfaces/magic.if","utf8");}catch{return;}
 for(const s of ENCHANT_SPELLS)assert.ok(page.includes("action="+s.spellNames[0]+"\n")||page.includes("action="+s.spellNames[0]+"\r"),s.spellNames[0]);
});
