// The record of deliveries: restarts around a trade, unclear cases, refused storage (R4)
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

test("closed right after the last click: the count in the bank decides, in both directions",()=>{
 boss();let b=again("Boss",[[PLANK,195],[BOX,8]]);b.settleLedger();
 assert.deepEqual([...b.fleetStock],[]);assert.equal(b.ledger.open.length,0);assert.equal(b.ledger.done[0].state,"traded");
 b=again("Boss",[[PLANK,195],[BOX,8]]);b.settleLedger();assert.deepEqual([...b.fleetStock],[]);
 boss();b=again("Boss",[[PLANK,200],[BOX,9]]);b.settleLedger();
 assert.deepEqual([...b.fleetStock],[[PLANK,5],[BOX,1]]);assert.equal(b.ledger.done[0].state,"canceled");
});
test("items still in the pack count too",()=>{
 boss();pack=[{id:PLANK,count:5},{id:BOX,count:1}];const b=again("Boss",[[PLANK,195],[BOX,8]]);b.settleLedger();assert.equal(b.ledger.done[0].state,"canceled");
});
test("unclear: both sides differ, or half is gone. It stays open, is reserved and not sent again",()=>{
 boss();let b=again("Boss",[[PLANK,197],[BOX,8]]);b.settleLedger();
 assert.equal(b.ledger.open[0].state,"uncertain");assert.equal(b.isLedgerOpen("Alice",PLANK),true);assert.equal(b.isLedgerOpen("Bob",PLANK),false);assert.equal(b.ledgerHeldQty(PLANK),5);
 assert.match(b.logs[0],/UNRESOLVED/);b.settleLedger();assert.equal(b.logs.length,1);assert.deepEqual([...b.fleetStock],[[PLANK,5],[BOX,1]]);
 // the other bot's record settles it
 disk.set("maxplanner:ledger:alice",JSON.stringify({v:1,open:[],done:[{...THEIRS,state:"traded"}]}));b.settleLedger();
 assert.equal(b.ledger.open.length,0);assert.deepEqual([...b.fleetStock],[]);
 boss();disk.set("maxplanner:ledger:alice",JSON.stringify({v:1,open:[],done:[{...THEIRS,state:"canceled"}]}));
 b=again("Boss",[[PLANK,195],[BOX,8]]);b.settleLedger();assert.equal(b.ledger.open.length,1);
});
test("stock marks and booking are saved together; a refused save changes neither for good",()=>{
 const b=boss();full=true;b.fleetStock.clear();b.applyLedger("t1");b.saveState();assert.equal(b.ledger.open.length,1);
 full=false;const c=again("Boss",[[PLANK,195],[BOX,8]]);assert.equal(c.fleetStock.get(PLANK),5);c.settleLedger();assert.deepEqual([...c.fleetStock],[]);
 // booked and saved, but the record could not be closed
 const d=boss();d.fleetStock.clear();d.applyLedger("t1");disk.set("state:Boss",JSON.stringify({f:[],a:d.appliedTx}));
 const e=again("Boss",[[PLANK,195],[BOX,8]]);e.fleetStock.set(PLANK,3);e.settleLedger();assert.equal(e.fleetStock.get(PLANK),3);assert.equal(e.ledger.open.length,0);
});
test("a refused record: no trade, reported once, and on again when the storage works",()=>{
 const b=boss();assert.equal(b.isStorageReady(),true);full=true;assert.equal(b.openLedger(tx("donor","Alice",{txId:"t2"})),false);assert.equal(b.openLedger(tx("donor","Alice",{txId:"t3"})),false);
 assert.equal(b.logs.length,1);assert.deepEqual(b.ledger.open.map(r=>r.txId),["t1"]);assert.equal(b.isStorageReady(),false);
 full=false;assert.equal(b.isStorageReady(),false);clock+=30001;assert.equal(b.isStorageReady(),true);assert.equal(b.logs.length,2);assert.equal(b.openLedger(tx("donor","Alice",{txId:"t2"})),true);
});
test("booked but not yet saved: no further trade before the save has worked",()=>{
 const b=boss();full=true;b.fleetStock.clear();b.applyLedger("t1");b.saveState();assert.equal(b.isStorageReady(),false);full=false;b.saveState();assert.equal(b.isStorageReady(),true);
});
test("a closing that could not be written is written later",()=>{
 const b=boss();full=true;b.closeLedger("t1","canceled");assert.equal(JSON.parse(disk.get("maxplanner:ledger:boss")).open.length,1);full=false;clock+=30001;assert.equal(b.isStorageReady(),true);assert.equal(JSON.parse(disk.get("maxplanner:ledger:boss")).open.length,0);
});
test("the same transaction with another partner, world, revision or amount proves nothing",()=>{
 for(const wrong of [{peer:"bob"},{world:2},{rev:9},{role:"donor"},{items:[[PLANK,4],[BOX,1]]}]){
  boss();disk.set("maxplanner:ledger:alice",JSON.stringify({v:1,open:[],done:[{...THEIRS,state:"traded",...wrong}]}));const b=again("Boss",[[PLANK,195],[BOX,8]]);b.settleLedger();
  assert.equal(b.ledger.open[0]?.state,"uncertain",JSON.stringify(wrong));assert.deepEqual([...b.fleetStock],[[PLANK,5],[BOX,1]]);
 }
});
test("the receiver, and stock handed in to the Quartermaster",()=>{
 reset();const a=make("Alice",[]);a.openLedger(tx("receiver","Boss"));const b=again("Alice",[[PLANK,5],[BOX,1]]);b.settleLedger();assert.deepEqual(b.received,[PLANK,BOX]);assert.equal(b.ledger.done[0].state,"traded");
 reset();const q=make("Boss",[]);q.saveState();q.openLedger(tx("receiver","Dora",{collect:true}));const r=again("Boss",[[PLANK,5],[BOX,1]]);r.settleLedger();assert.deepEqual([...r.fleetStock],[[PLANK,5],[BOX,1]]);
});
test("what was sent counts against an older list, also after a restart, and once only",()=>{
 const b=boss();const t0=clock;clock+=5000;b.fleetStock.clear();b.applyLedger("t1");b.saveState();
 b.qmSession={sentLog:[{peerId:"a",id:PLANK,qty:5,at:clock,txId:"t1"},{peerId:"a",id:PLANK,qty:2,at:clock,txId:"old"}]};
 assert.equal(b.qmSentSince("a",PLANK,t0),7);assert.equal(b.qmSentSince("a",PLANK,clock+1),0);
 const c=again("Boss",[]);c.readLedger();assert.equal(c.qmSentSince("a",PLANK,t0),5);
});
