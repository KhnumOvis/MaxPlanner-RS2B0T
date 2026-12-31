// What a quest fight still lacks: counted from what the bot really has, asked for once, and one return trip (C3)
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
const no=()=>false,here=new Tile(3253,3420);let pack=[];
globalThis.__rs2b0t={apiVersion:1,Tile,reader:{},events:{on:()=>no},ChatDialog:{isOpen:no},Shop:{isOpen:no},Bank:{isOpen:no,items:()=>[]},Trade:{active:no},Game:{tile:()=>here,inCombat:no,ingame:()=>true,autoRetaliateOn:()=>true,setAutoRetaliate(){}},Prayer:{points:()=>0,active:no,available:no},
 Skills:{level:()=>60,effective:()=>60,hpFraction:()=>1},Npcs:{},Inventory:{items:()=>pack,countById:(id)=>pack.filter(p=>p.id===id).length,free:()=>28-pack.length},Equipment:{items:()=>[]},Quests:{points:()=>0},Execution:{delayTicks:async()=>{},delayUntil:async(f)=>f()}};
const pick=async(p,k)=>Object.values(await import(p)).find(v=>v?.[k]);
const nq=await pick("../src/activities/quests/nativeQuests.js","questFightShortfall"),dl=await pick("../src/mesh/quartermaster/qmDelivery.js","runResupplyWait");
const Q={aioId:"witchshouse",name:"Witch's House",combat:20,food:10},EASY={...Q,aioId:"demonslayer",name:"Demon Slayer",food:6};
let stock=8;
const make=(o={})=>({...dl,...nq,logs:[],log(m){this.logs.push(m);},recordError(k,e){throw e;},questDeaths:new Map(),bestAnyTeleportFor:()=>({}),bestGearFor:()=>({id:1}),coins:0,planMissingQuestGear:()=>null,foodCount:()=>stock+pack.length,foodInPack:()=>pack.length,
 nativeQuestFails:new Map(),nativeQuestHolds:new Map(),questItemsShort:new Set(),questStatuses:[{quest:Q,missingItems:[]}],refreshPlanFromLocalState:async()=>{},holdNativeQuest(id){this.held=(this.held??0)+1;},startResupplyWait(id){this.waits=(this.waits??0)+1;return true;},...o});

test("ten wanted, eight owned, in the bank or in the pack alike: two are missing, neither ten nor eight",()=>{
 for(const inPack of [0,3,8]){stock=8-inPack;pack=Array.from({length:inPack},()=>({id:379}));assert.equal(make().questFightShortfall(Q).missing,2);}
});
test("a partial delivery leaves the rest, the same delivery read twice changes nothing, a restart counts the same",()=>{
 pack=[];stock=9;const b=make();assert.equal(b.questFightShortfall(Q).missing,1);assert.equal(b.questFightShortfall(Q).missing,1);assert.equal(make().questFightShortfall(Q).missing,1);stock=10;assert.equal(b.questFightShortfall(Q),null);
});
test("another quest asks for its own amount, nothing is left over from the last one",()=>{
 stock=8;const b=make();assert.equal(b.questFightShortfall(Q).missing,2);assert.equal(b.questFightShortfall(EASY),null);stock=4;assert.equal(b.questFightShortfall(EASY).missing,2);
});
test("the request on the spot names exactly the gap, once",async()=>{
 stock=8;pack=[];const b=make({resupply:{aioId:Q.aioId,items:null,food:0,since:0},onlineQuartermaster:()=>null});await b.runResupplyWait();
 assert.equal(b.logs.filter(l=>/waiting here for the Quartermaster: 2 food/.test(l)).length,1);
});
test("a quest that ends because its kit never holds: one hold, one bank count, one request",async()=>{
 const b=make();b.activeJob={type:"native_quest",aioId:Q.aioId,questName:Q.name,startedAt:Date.now(),data:{}};await b.finishNativeQuest(b.activeJob,false,"not_ready");
 assert.equal(b.held,1);assert.equal(b.waits,1);assert.equal(b.forceBankAudit,true);assert.equal(b.activeJob,null);
});
