// One request from the catalog to the delivery and past a restart: planner, order, Quartermaster's answer, delivery record and the
// saved state, all real code on one simulated disk. Death Plateau wants ten breads, eight are there, one arrives (C3)
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
const empty=()=>[], no=()=>false;let clock=1e12;Date.now=()=>clock;const disk=new Map();
globalThis.localStorage={getItem:(k)=>disk.get(k)??null,setItem:(k,v)=>{disk.set(k,v);},removeItem:(k)=>disk.delete(k),get length(){return disk.size;},key:(i)=>[...disk.keys()][i]};
globalThis.__rs2b0t={apiVersion:1,Tile,reader:{},events:{on:()=>no},Trade:{active:no},ChatDialog:{isOpen:no},Shop:{isOpen:no},Game:{tile:()=>new Tile(2946,3368),inCombat:no,ingame:()=>true},
 Skills:{xp:()=>0,level:()=>70,hpFraction:()=>1},Locs:{},Npcs:{},Inventory:{items:empty,countById:()=>0,free:()=>28},Equipment:{items:empty,contains:no},Quests:{points:()=>0},Execution:{},Bank:{isOpen:no,items:empty}};
const pick=async(p,k)=>Object.values(await import(p)).find(v=>v?.[k]);
const od=await pick("../src/mesh/quartermaster/qmOrders.js","meshOrder"),dl=await pick("../src/mesh/quartermaster/qmDelivery.js","qmShareOut"),{tradeLedgerMethods:tl}=await import("../src/mesh/tradeLedger.js");
const {evaluateQuests}=await import("../src/planner/engine.js"),{QUEST_CATALOG,normQuest}=await import("../src/data/quests.js");
const BREAD=2309,TROUT=333,XP=Object.fromEntries(["attack","strength","defence","hitpoints","prayer","ranged","magic","agility","thieving"].map(s=>[s,800000]));
const others=[[1905,1],[2064,1],[TROUT,10],[2351,1],[995,5000]];
// The bot: its bank, its quest log and what it saved. `again` starts it anew from the disk alone.
const make=(bread,saved={})=>({...od,...tl,mesh:{peerId:"a",peers:new Map()},order:{rev:0,since:0,sig:""},appliedTx:[],fleetStock:new Map(),cachedBankOnly:new Map([...others,[BREAD,bread]]),hasAuditedBankOnce:true,quests:{},received:[],logs:[],...saved,
 log(m){this.logs.push(m);},getMyName:()=>"Alice",noteQmReceived(ids){this.received.push(...ids);},saveState(){disk.set("state",JSON.stringify({order:this.order,appliedTx:this.appliedTx,quests:this.quests}));this.closeAppliedLedger();},
 publish(){const map=new Map(QUEST_CATALOG.map(q=>[normQuest(q.name),this.quests[q.aioId]??"complete"]));const r=evaluateQuests(XP,this.cachedBankOnly,map,true,200,"all");this.questStatuses=r.questStatuses;this.prepQuestId=Object.keys(this.quests).find(q=>this.quests[q]==="not_started");return this.meshOrder([...r.questNeeds]);}});
const again=(bread)=>make(bread,JSON.parse(disk.get("state")));
const bread=(order)=>order.now.find(([id])=>id===BREAD)?.[1]??0;
const boss=(stock)=>({...dl,...od,mesh:{peers:new Map()},qmSession:{servicedPeers:new Set(),shopQueue:[],hubQueue:[]},isQmPeerPaused:no,qmSpareBankCount:(id)=>stock[id]??0,qmTotalSpareWithAnyOf:(id)=>stock[id]??0,readLedger:()=>({open:[],done:[]}),log(){}});
const answer=(stock,order)=>{const q=boss(stock),peers=[{peerId:"a",order,items:order.now.map(([id,qty])=>({id,qty,now:qty}))}];q.noteQmAcks(peers,q.qmShareOut(peers));return {qmAcks:q.mesh.qmAcks};};

test("ten wanted, eight there: 2, then 1 after one arrives, 1 when it is read twice, 1 after a restart; then another quest",()=>{
 let b=make(8,{quests:{deathplateau:"not_started"}});let o=b.publish();assert.equal(bread(o),2);assert.equal(o.quest,"deathplateau");assert.equal(b.publish().rev,o.rev,"the same list is no new request");
 const first=o.rev,q=answer({[BREAD]:1},o);b.onlineQuartermaster=()=>q;assert.deepEqual(b.qmAnswer().lines,[[BREAD,1,1,0]]);
 assert.equal(b.openLedger({txId:"t1",role:"receiver",peerName:"Boss",agreement:[{id:BREAD,actualQty:1,preHeld:0}]}),true);b.saveState();
 // the bread is in the bank, and the browser closes before the bot has booked it
 b=again(9);b.onlineQuartermaster=()=>q;b.settleLedger();assert.deepEqual(b.received,[BREAD]);assert.equal(b.ledger.done[0].state,"traded");o=b.publish();assert.equal(bread(o),1);assert.equal(o.rev,first+1);
 assert.equal(b.qmAnswer(),null,"the answer to the old list is worth nothing now");
 // the same receipt once more, before and after another restart
 b.settleLedger();b.applyLedger("t1");b.saveState();assert.equal(bread(b.publish()),1);assert.equal(b.received.length,1);
 b=again(9);b.onlineQuartermaster=()=>q;b.settleLedger();b.settleLedger();assert.deepEqual(b.received,[]);assert.equal(b.ledger.open.length,0);assert.equal(b.ledger.done.length,1);assert.deepEqual(b.appliedTx,["t1"]);
 o=b.publish();assert.equal(bread(o),1);assert.equal(o.rev,first+1,"a restart is no new request");assert.equal(b.quests.deathplateau,"not_started");
 // another quest: counted anew, no bread asked for, and no old answer counts
 b.quests={deathplateau:"complete",cooksassistant:"not_started"};o=b.publish();assert.equal(bread(o),0);assert.notEqual(o.quest,"deathplateau");assert.equal(o.rev,first+2);assert.equal(b.qmAnswer(),null);
});
