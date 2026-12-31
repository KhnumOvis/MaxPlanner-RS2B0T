// A bot's request with its revision, the Quartermaster's answer, and who gets the last piece
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
const empty=()=>[], no=()=>false;let clock=1e12,pack=[];Date.now=()=>clock;
globalThis.__rs2b0t={apiVersion:1,Tile,reader:{},events:{on:()=>no},Trade:{active:no},ChatDialog:{isOpen:no},Shop:{isOpen:no},Game:{tile:()=>new Tile(2655,3283),inCombat:no,ingame:()=>true},
 Skills:{xp:()=>0,level:()=>40,hpFraction:()=>1},Locs:{},Npcs:{},Inventory:{items:()=>pack,countById:()=>0,free:()=>28},Equipment:{items:empty,contains:no},Quests:{points:()=>0},Execution:{},Bank:{isOpen:no,items:empty}};
const pick=async(p,k)=>Object.values(await import(p)).find(v=>v?.[k]);
const od=await pick("../src/mesh/quartermaster/qmOrders.js","meshOrder"),dl=await pick("../src/mesh/quartermaster/qmDelivery.js","qmShareOut");
const PLANK=960,ROPE=954,FEATHER=314;
const bot=(o={})=>({...od,mesh:{peerId:"a",peers:new Map()},order:{rev:0,since:0,sig:""},questStatuses:[],saveState(){},logs:[],log(m){this.logs.push(m);},...o});
const status=(aioId,rawStatus,ids)=>({quest:{aioId},rawStatus,missingItems:ids.map(id=>Array.isArray(id)?{id:id[0],qty:id[1]}:{id,qty:1})});
test("a new revision for a changed list or quest, not for every step",()=>{
 const b=bot({questStatuses:[status("dwarfcannon","in_progress",[PLANK]),status("x","not_started",[ROPE])],prepQuestId:"x"});
 const one=b.meshOrder([[PLANK,10],[FEATHER,200]]);assert.deepEqual([one.rev,one.quest,one.now],[1,"dwarfcannon",[[PLANK,1]]]);
 clock+=5000;b.activeJob={type:"native_quest",aioId:"dwarfcannon",stage:"3"};const two=b.meshOrder([[FEATHER,200],[PLANK,10]]);assert.equal(two.rev,1);assert.equal(two.since,one.since);assert.equal(two.stage,"3");
 assert.equal(b.meshOrder([[PLANK,2],[FEATHER,200]]).rev,2);b.questStatuses=[status("x","not_started",[ROPE])];b.activeJob=null;assert.equal(b.meshOrder([[ROPE,1]]).rev,3);
});
const row=(id,qty,urgent)=>({id,qty,now:urgent===true?qty:urgent||0});
const boss=(stock,seen={},o={})=>({...dl,...od,mesh:{peers:new Map(Object.entries(seen))},qmSession:{servicedPeers:new Set(),shopQueue:[],hubQueue:[]},isQmPeerPaused:no,qmSpareBankCount:(id)=>stock[id]??0,qmTotalSpareWithAnyOf:(id)=>stock[id]??0,readLedger:()=>({open:[],done:[]}),logs:[],log(m){this.logs.push(m);},...o});
const total=(share,peer,id)=>(share.get(peer)?.get(id)??[]).reduce((s,[,q])=>s+q,0);
test("the last piece goes to the bot whose quest waits for it; among equals to the older request; a busy bot blocks nobody",()=>{
 const p=(id,items,since)=>({peerId:id,name:id,items,order:{rev:1,since}});
 let s=boss({[ROPE]:1}).qmShareOut([p("a",[row(ROPE,1)],1),p("b",[row(ROPE,1,true)],9)]);assert.equal(total(s,"a",ROPE),0);assert.equal(total(s,"b",ROPE),1);
 s=boss({[ROPE]:1}).qmShareOut([p("a",[row(ROPE,1,true)],9),p("b",[row(ROPE,1,true)],1)]);assert.equal(total(s,"b",ROPE),1);
 s=boss({[ROPE]:1},{b:{qmBusy:"native_quest"}}).qmShareOut([p("a",[row(ROPE,1)],9),p("b",[row(ROPE,1,true)],1)]);assert.equal(total(s,"a",ROPE),1);
});
test("ten asked for, eight there: the answer says what is missing, and when eight are enough for the step nothing holds it up",()=>{
 const b=boss({[PLANK]:8});let peers=[{peerId:"a",items:[row(PLANK,10,true)],order:{rev:4}}];b.noteQmAcks(peers,b.qmShareOut(peers));
 assert.deepEqual(b.mesh.qmAcks.a,{rev:4,state:"partial",ready:8,lines:[[PLANK,8,2,0]]});
 b.qmSession.shopQueue=[{id:PLANK,qty:2}];b.noteQmAcks(peers,b.qmShareOut(peers));assert.equal(b.mesh.qmAcks.a.state,"shopping");
 peers=[{peerId:"a",items:[row(PLANK,8,true),row(FEATHER,200)],order:{rev:5}}];b.noteQmAcks(peers,b.qmShareOut(peers));assert.equal(b.mesh.qmAcks.a.state,"ready");
 peers=[{peerId:"a",items:[row(ROPE,1,true)],order:{rev:6}}];b.noteQmAcks(peers,b.qmShareOut(peers));assert.equal(b.mesh.qmAcks.a.state,"waiting");
});
test("the bot believes only an answer to its present list, and says so once",()=>{
 const q={qmAcks:{a:{rev:3,state:"partial",ready:8,lines:[[PLANK,8,2,0]]}}},b=bot({order:{rev:3,since:0,sig:""},onlineQuartermaster:()=>q});
 b.noteQmAnswer();b.noteQmAnswer();assert.equal(b.logs.length,1);assert.match(b.logs[0],/8 thing/);b.order.rev=4;assert.equal(b.qmAnswer(),null);
});
test("a bot that can go on is served before a long shopping trip, not before the last shop",()=>{
 const demand={peers:[{peerId:"a",name:"Alice",side:"west",items:[row(PLANK,8,true),row(FEATHER,5)]}]};
 const mk=(shops)=>{const b=boss({[PLANK]:5},{a:{}},{collectFleetGearDemand:()=>demand,currentQmSide:()=>"west",resolveQmShopSource:(id)=>({npc:"s"+id})});b.qmSession={startedAt:clock-400000,shopQueue:shops.map(id=>({id}))};return b;};
 pack=[{id:PLANK,count:3}];let b=mk([1,2,3]);assert.equal(b.qmStepReady(b.qmSession),true);assert.equal(b.qmStepReady(b.qmSession),false);
 b=mk([1]);assert.equal(b.qmStepReady(b.qmSession),false);pack=[];b=mk([1,2,3]);assert.equal(b.qmStepReady(b.qmSession),false);
 pack=[{id:PLANK,count:3}];b=mk([1,2,3]);b.mesh.peers.get("a").qmBusy="combat";assert.equal(b.qmStepReady(b.qmSession),false);
});
test("eight now and ten in all: eight are enough to go on, two stay open; ten now: a new revision and an old answer no longer counts",()=>{
 const q=boss({[PLANK]:8}),b=bot({questStatuses:[status("x","in_progress",[[PLANK,8]])]});
 const ask=()=>{const order=b.meshOrder([[PLANK,10]]);return [{peerId:"a",order,items:[row(PLANK,10,order.now[0][1])]}];};
 let peers=ask();q.noteQmAcks(peers,q.qmShareOut(peers));assert.equal(total(q.qmShareOut(peers),"a",PLANK),8);
 assert.deepEqual(q.mesh.qmAcks.a,{rev:1,state:"ready",ready:8,lines:[[PLANK,8,0,2]]});b.onlineQuartermaster=()=>({qmAcks:q.mesh.qmAcks});assert.equal(b.qmAnswer().state,"ready");assert.match(b.qmAnswerText(),/later: 2 x/);
 b.questStatuses=[status("x","in_progress",[[PLANK,10]])];peers=ask();assert.equal(peers[0].order.rev,2);assert.equal(b.qmAnswer(),null);
 q.noteQmAcks(peers,q.qmShareOut(peers));assert.deepEqual(q.mesh.qmAcks.a,{rev:2,state:"partial",ready:8,lines:[[PLANK,8,2,0]]});
});
test("what one bot needs now goes before what another needs later, also of the same item",()=>{
 const p=(id,items,since)=>({peerId:id,name:id,items,order:{rev:1,since}}),s=boss({[PLANK]:10}).qmShareOut([p("a",[row(PLANK,10,2)],1),p("b",[row(PLANK,6,6)],9)]);
 assert.equal(total(s,"a",PLANK),4);assert.equal(total(s,"b",PLANK),6);
});
test("while a bot waits on the spot, what it asked for there is what it needs now",()=>{
 const b=bot({questStatuses:[status("x","in_progress",[[PLANK,10]])],resupply:{items:[[PLANK,3]]}});assert.deepEqual(b.meshOrder([[PLANK,10]]).now,[[PLANK,3]]);
});
