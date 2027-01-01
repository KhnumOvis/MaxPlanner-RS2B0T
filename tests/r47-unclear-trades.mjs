// A trade neither count explains: the other bot's shared bank list decides, or after two hours it is let go.
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
const empty=()=>[], no=()=>false;
let clock=1e12,pack=[],full=false;Date.now=()=>clock;const disk=new Map();
globalThis.localStorage={getItem:(k)=>disk.get(k)??null,setItem:(k,v)=>{if(full)throw Object.assign(Error("quota"),{name:"QuotaExceededError"});disk.set(k,v);},removeItem:(k)=>disk.delete(k),get length(){return disk.size;},key:(i)=>[...disk.keys()][i]};
globalThis.__rs2b0t={apiVersion:1,Tile,reader:{},events:{on:()=>no},Trade:{active:no},ChatDialog:{isOpen:no},Shop:{isOpen:no},Game:{tile:()=>new Tile(2655,3283),inCombat:no,ingame:()=>true},
 Skills:{xp:()=>0,level:()=>40,hpFraction:()=>1},Locs:{},Npcs:{},Inventory:{items:()=>pack,countById:(id)=>pack.filter(i=>i.id===id).reduce((s,i)=>s+i.count,0),free:()=>28},Equipment:{items:empty,contains:no},Quests:{points:()=>0},Execution:{},Bank:{isOpen:no,items:empty}};
const {tradeLedgerMethods:tl}=await import("../src/mesh/tradeLedger.js");
const qm=await import("../src/mesh/quartermaster/meshQuartermaster.js").then(m=>Object.values(m).find(v=>v?.qmSentSince));
const PLANK=960,BOX=590;
const make=(name,bank,fleet=[])=>({...tl,qmSentSince:qm.qmSentSince,mesh:{peers:new Map([["a",{name:"Alice"}]])},cachedBankOnly:new Map(bank),fleetStock:new Map(fleet),appliedTx:[],hasAuditedBankOnce:true,logs:[],received:[],
 log(m){this.logs.push(m);},getMyName:()=>name,noteQmReceived(ids){this.received.push(...ids);},
 saveState(){if(full)return;disk.set("state:"+name,JSON.stringify({f:[...this.fleetStock],a:this.appliedTx}));this.closeAppliedLedger();}});
const again=(name,bank)=>{const s=JSON.parse(disk.get("state:"+name)??'{"f":[],"a":[]}');const b=make(name,bank,s.f);b.appliedTx=s.a;return b;};
const tx=(role,peer,o={})=>({txId:"t1",role,peerName:peer,agreement:[{id:PLANK,actualQty:5,preHeld:role==="donor"?5:0},{id:BOX,actualQty:1,preHeld:role==="donor"?1:0}],...o});
const THEIRS={txId:"t1",role:"receiver",peer:"boss",world:0,rev:0,collect:false,items:[[BOX,1],[PLANK,5]]};
const reset=()=>{disk.clear();full=false;pack=[];};
const boss=()=>{reset();const b=make("Boss",[[PLANK,195],[BOX,8]],[[PLANK,5],[BOX,1]]);b.saveState();b.openLedger(tx("donor","Alice"));return b;};
const H=3600000;
// Alice has not settled it either: her record is still open, and her bank list says what she has.
const alice=(b,o={})=>{disk.set("maxplanner:ledger:alice",JSON.stringify({v:1,done:[],open:[{...THEIRS,at:clock,state:"uncertain",before:[[PLANK,2],[BOX,0]],...o.rec}]}));
 b.mesh.peers.set("a",{peerId:"a",name:"Alice"});b.readPeerBankCache=(id)=>id==="a"?{at:clock+2*60000,bank:[[PLANK,2]],inv:[],equip:[],...o.cache}:null;return b;};
const unclear=()=>{const b=boss();b.cachedBankOnly.set(PLANK,193);return b;}; // five gave 195; two more used up since

test("her bank list shows that the things arrived, or that they did not",()=>{
 let b=alice(unclear(),{cache:{bank:[[PLANK,7]],inv:[[BOX,1]]}});b.settleLedger();assert.equal(b.ledger.open.length,0);assert.equal(b.ledger.done[0].state,"traded");assert.deepEqual([...b.fleetStock],[]);
 b=alice(unclear());b.settleLedger();assert.equal(b.ledger.done[0].state,"canceled");assert.deepEqual([...b.fleetStock],[[PLANK,5],[BOX,1]]);
});
test("a list that is too old, half of the things, worn things or another trade prove nothing",()=>{
 for(const o of [{cache:{at:clock+1000}},{cache:{at:clock+1000,bank:[[PLANK,7],[BOX,1]]}},{cache:{bank:[[PLANK,7]]}},{cache:{bank:[[PLANK,7],[BOX,1]],equip:[[BOX,1]]}},{rec:{rev:9}},{rec:{peer:"bob"}}]){
  const b=alice(unclear(),o);b.settleLedger();assert.equal(b.ledger.open[0]?.state,"uncertain",JSON.stringify(o));}
 const b=unclear();b.settleLedger();assert.equal(b.ledger.open.length,1); // she is not there at all
});
test("his clear count against her clear list: nobody is believed",()=>{
 const b=alice(boss());b.settleLedger();assert.equal(b.ledger.open[0].state,"uncertain"); // he lacks five, she has none
});
test("after two hours the things are given out again, also when he was closed in between, and once only",()=>{
 const t0=clock;let b=unclear();b.saveState();b.settleLedger();clock+=H;b.settleLedger();assert.equal(b.isLedgerOpen("Alice",PLANK),true);
 b=again("Boss",[[PLANK,193],[BOX,8]]);clock=t0+2*H-1000;b.settleLedger();assert.equal(b.ledger.open.length,1);
 clock=t0+2*H;b.settleLedger();assert.equal(b.ledger.open.length,0);assert.equal(b.isLedgerOpen("Alice",PLANK),false);assert.equal(b.ledgerHeldQty(PLANK),0);
 assert.deepEqual([...b.fleetStock],[[PLANK,5],[BOX,1]]);assert.equal(b.logs.filter(l=>/could not be cleared up in 2 hours/.test(l)).length,1);
 const count=b.logs.length;b.settleLedger();assert.equal(b.logs.length,count);assert.equal(b.ledgerSentSince("Alice",new Set([PLANK]),0),0);
 const c=again("Boss",[[PLANK,193],[BOX,8]]);c.readLedger();assert.equal(c.ledgerUnread,"");assert.equal(c.isStorageReady(),true); // still a record he can read
});
test("away for a day: the two hours count from the first look, not from the trade",()=>{
 unclear();const b=again("Boss",[[PLANK,193],[BOX,8]]);clock+=24*H;b.settleLedger();assert.equal(b.ledger.open.length,1);clock+=2*H;b.settleLedger();assert.equal(b.ledger.open.length,0);
});
test("what one bot has let go is no proof for the other",()=>{
 const b=boss();disk.set("maxplanner:ledger:alice",JSON.stringify({v:1,open:[],done:[{...THEIRS,state:"canceled",released:true}]}));
 b.settleLedger();assert.equal(b.ledger.done[0].state,"traded");
});
