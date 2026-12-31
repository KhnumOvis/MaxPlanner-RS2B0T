// Reading the delivery record and the saved state: nothing is taken for empty by mistake, nothing unread is written over (B3-R1)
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

const key="maxplanner:ledger:boss";
for(const mode of ["normal","throw once","bad JSON","bad shape"]){
 test(mode,()=>{
 const old=boss();old.markLedgerUncertain({txId:"t1"});
 const good=disk.get(key);assert.equal(JSON.parse(good).open[0].state,"uncertain");
 if(mode==="bad JSON") disk.set(key,"{");
 if(mode==="bad shape") disk.set(key,'{"v":1,"open":{},"done":[]}');
 const before=disk.get(key),read=localStorage.getItem;
 const b=again("Boss",[[PLANK,197],[BOX,8]]);
 if(mode==="throw once")localStorage.getItem=k=>{if(k===key){localStorage.getItem=read;throw Error("transient read failure")}return read(k)};
 const ready=b.isStorageReady();localStorage.getItem=read;
 const allowed=ready && b.openLedger(tx("donor","Bob",{txId:"t2"}));
 const after=disk.get(key);console.log({mode,ready,allowed,replaced:before!==after,records:after!==before?JSON.parse(after).open.map(t=>t.txId):"unchanged"});
 if(mode==="normal")assert.ok(JSON.parse(after).open.some(t=>t.txId==="t1"));
 else assert.ok(after===before || JSON.parse(after).open.some(t=>t.txId==="t1"),"prior evidence overwritten");
 });
}
for(const fault of [false,true])test(fault?"peer read failed":"peer conflict control",()=>{
 boss();
 const other="maxplanner:ledger:alice";
 disk.set(other,JSON.stringify({v:1,open:[],done:[{...THEIRS,state:"canceled"}]}));
 const b=again("Boss",[[PLANK,195],[BOX,8]]);
 const read=localStorage.getItem;
 if(fault)localStorage.getItem=k=>{if(k===other){localStorage.getItem=read;throw Error("read failed")}return read(k)};
 try{b.settleLedger()}finally{localStorage.getItem=read}
 console.log({fault,open:b.ledger.open.map(t=>t.state),closed:b.ledger.done.map(t=>t.state),applied:b.appliedTx});
 assert.equal(b.ledger.open[0]?.state,"uncertain","stored conflict must remain unresolved");
});

const failing=(k,times)=>{const read=localStorage.getItem;let left=times;localStorage.getItem=x=>{if(x===k&&left-->0)throw Error("read failed");return read(x);};return()=>{localStorage.getItem=read;};};
const seen=()=>JSON.parse(disk.get(key)).open.map(t=>t.txId);

test("a failed read stops the trades, and they go on by themselves with everything still known",()=>{
 boss().markLedgerUncertain({txId:"t1"});const b=again("Boss",[[PLANK,197],[BOX,8]]),mend=failing(key,2);
 assert.equal(b.isStorageReady(),false);assert.equal(b.openLedger(tx("donor","Bob",{txId:"t2"})),false);assert.equal(b.ledgerHeldQty(PLANK),Infinity);assert.equal(b.isLedgerOpen("Bob",1),true);
 assert.equal(b.writeLedger(),false);b.closeLedger("t1","traded");clock+=30000;assert.equal(b.isStorageReady(),false);clock+=29999;assert.equal(b.isStorageReady(),false);assert.deepEqual(seen(),["t1"]);
 clock+=1;assert.equal(b.isStorageReady(),true);mend();assert.equal(b.ledgerHeldQty(PLANK),5);assert.equal(b.openLedger(tx("donor","Bob",{txId:"t2"})),true);assert.deepEqual(seen(),["t1","t2"]);
 assert.equal(b.logs.filter(l=>/can't be read/.test(l)).length,1);assert.equal(b.logs.filter(l=>/can be read again/.test(l)).length,1);
});
test("the very first use, no storage at all, and a name that comes later",()=>{
 reset();const b=make("Boss",[]);assert.equal(b.isStorageReady(),true);assert.equal(b.openLedger(tx("donor","Alice")),true);b.markLedgerUncertain({txId:"t1"});
 const ls=globalThis.localStorage;globalThis.localStorage=undefined;const c=make("Boss",[]);assert.equal(c.isStorageReady(),false);globalThis.localStorage=ls;
 const d=make("Boss",[]);let name="";d.getMyName=()=>name;d.ledgerHeldQty(PLANK);assert.equal(d.isStorageReady(),false);assert.equal(d.openLedger(tx("donor","Bob",{txId:"t2"})),false);
 name="Boss";assert.equal(d.isStorageReady(),true);assert.equal(d.ledgerHeldQty(PLANK),5);assert.deepEqual(d.logs,[]);
});
test("a damaged record stays as it is through any number of restarts, for both roles",()=>{
 for(const [name,role] of [["Boss","donor"],["Alice","receiver"]])for(const bad of ["{","null","[]",'""',"",'{"v":2,"open":[],"done":[]}','{"v":1,"open":[{"txId":"t1"}],"done":[]}','{"v":1,"open":[],"done":[null]}']){
  reset();const k="maxplanner:ledger:"+name.toLowerCase();disk.set(k,bad);
  for(let i=0;i<3;i++){const b=again(name,[[PLANK,200]]);assert.equal(b.isStorageReady(),false);clock+=30000;assert.equal(b.openLedger(tx(role,"Bob")),false);b.settleLedger();b.markLedgerUncertain({txId:"t1"});assert.equal(disk.get(k),bad,bad);assert.ok(/damaged/.test(b.logs[0]));}
 }
});
test("the other bot's record: unreadable or damaged holds this trade alone, and it is booked once when the record is back",()=>{
 for(const role of ["donor","receiver"])for(const mode of ["throws","{",'{"v":1,"open":[],"done":{}}']){
  reset();const me=role==="donor"?"Boss":"Alice",you=role==="donor"?"Alice":"Boss",other="maxplanner:ledger:"+you.toLowerCase();
  const a=make(me,[[PLANK,100],[BOX,8]],role==="donor"?[[PLANK,5],[BOX,1]]:[]);if(role==="donor"){a.cachedBankOnly.set(PLANK,95).set(BOX,7);}a.saveState();assert.equal(a.openLedger(tx(role,you)),true);
  const theirs=JSON.stringify({v:1,open:[],done:[{...THEIRS,role:role==="donor"?"receiver":"donor",peer:me.toLowerCase(),state:"traded"}]});disk.set(other,mode==="throws"?theirs:mode);
  const now=role==="donor"?[[PLANK,95],[BOX,7]]:[[PLANK,105],[BOX,9]];const mend=mode==="throws"?failing(other,99):()=>0;
  let b;for(let i=0;i<3;i++){b=again(me,now);b.settleLedger();assert.equal(b.readLedger().open[0].state,"uncertain");assert.deepEqual(b.appliedTx,[]);assert.equal(b.isStorageReady(),true);if(role==="donor"){assert.equal(b.ledgerHeldQty(PLANK),5);assert.equal(b.fleetStock.get(PLANK),5);}}
  mend();disk.set(other,theirs);b.settleLedger();assert.deepEqual(b.appliedTx,["t1"]);assert.equal(b.readLedger().open.length,0);b=again(me,now);b.settleLedger();assert.deepEqual(b.appliedTx,["t1"]);assert.equal(b.fleetStock.size,0);
 }
});
test("a bot that really has no record yet leaves the decision to the own count, as before",()=>{
 boss();const b=again("Boss",[[PLANK,195],[BOX,8]]);b.settleLedger();assert.deepEqual([b.readLedger().open.length,b.readLedger().done[0].state],[0,"traded"]);
 boss();const c=again("Boss",[[PLANK,200],[BOX,9]]);c.settleLedger();assert.deepEqual([c.readLedger().open.length,c.readLedger().done[0].state],[0,"canceled"]);
});

const rt=Object.values(await import("../src/core/runtime.js")).find(v=>v?.loadState),SK="maxplanner:v1:boss";
const bot=(o={})=>{const maps={};for(const k of ["priceHistory","extraWanted","fleetStock","gearAsked","toolUpgradeAsked","sourceFails","questDeaths","huntDeaths"])maps[k]=new Map;
 return {...rt,...maps,cannon:{},agility:{},thieving:{},firemaking:{},prog:{savedAt:0},mesh:{},logs:[],log(m){this.logs.push(m);},getMyName:()=>"Boss",isDesignatedQuartermaster:()=>true,isSkillGoalValidFor:()=>true,...o};};
const SAVED=JSON.stringify({v:1,savedAt:clock,fleetStock:[[960,40]],appliedTx:["t1"],qmJobBook:[{name:"alice",id:231}]});
test("saved state: a failed read is tried again, nothing is written over it, and the Quartermaster waits until then",()=>{
 reset();disk.set(SK,SAVED);const b=bot(),mend=failing(SK,2);b.loadState();assert.equal(b.stateUnread,"unreadable");b.saveState(true);assert.equal(disk.get(SK),SAVED);
 assert.equal(b.retryLoadState(),true);clock+=30000;assert.equal(b.retryLoadState(),true);clock+=30000;assert.equal(b.retryLoadState(),false);mend();
 assert.equal(b.fleetStock.get(960),40);assert.deepEqual(b.appliedTx,["t1"]);assert.equal(b.qmJobBook.length,1);b.saveState(true);assert.deepEqual(JSON.parse(disk.get(SK)).fleetStock,[[960,40]]);
 const p=bot({isDesignatedQuartermaster:no}),m2=failing(SK,1);p.loadState();assert.equal(p.retryLoadState(),false);assert.equal(p.stateUnread,"unreadable");m2(); // the others go on with their work
});
test("saved state: damaged stays as it is; none at all is a fresh start; without a name nothing happens",()=>{
 for(const bad of ["{","null",'{"v":2}','{"v":1,"fleetStock":{}}']){reset();disk.set(SK,bad);const b=bot();b.loadState();for(let i=0;i<3;i++){clock+=30000;assert.equal(b.retryLoadState(),true);b.saveState(true);}assert.equal(disk.get(SK),bad);assert.equal(b.logs.length,1);}
 reset();const f=bot();f.loadState();assert.equal(f.stateUnread,"");assert.equal(f.retryLoadState(),false);f.saveState(true);assert.ok(disk.get(SK));
 reset();disk.set(SK,SAVED);let name="";const n=bot({getMyName:()=>name});n.loadState();assert.equal(n.stateUnread,"name");n.saveState(true);assert.equal(disk.size,1);name="Boss";assert.equal(n.retryLoadState(),false);assert.equal(n.fleetStock.get(960),40);
});
test("no trade and no settling before the saved state is known",()=>{
 boss();const b=again("Boss",[[PLANK,195],[BOX,8]]);b.stateUnread="unreadable";assert.equal(b.isStorageReady(),false);b.settleLedger();assert.equal(b.readLedger().open[0].state,"confirming");b.stateUnread="";assert.equal(b.isStorageReady(),true);
});

test("nonterminal peer status in completed records must not authorize credit",()=>{
 boss();disk.set("maxplanner:ledger:alice",JSON.stringify({v:1,open:[],done:[{...THEIRS,state:"uncertain"}]}));
 const b=again("Boss",[[PLANK,197],[BOX,8]]);b.settleLedger();
 console.log("peer uncertain",{applied:b.appliedTx,done:b.ledger.done.map(t=>t.state),reserved:[...b.fleetStock]});
 assert.deepEqual(b.appliedTx,[]);assert.equal(b.ledger.open.length,1);
});
test("a missing before count must not prove a received trade",()=>{
 reset();const a=make("Alice",[]);a.openLedger(tx("receiver","Boss"));
 const k="maxplanner:ledger:alice",record=JSON.parse(disk.get(k));record.open[0].before=[];disk.set(k,JSON.stringify(record));
 const b=again("Alice",[[PLANK,5],[BOX,1]]);b.settleLedger();
 console.log("before missing",{applied:b.appliedTx,received:b.received});
 assert.deepEqual(b.appliedTx,[]);assert.equal(b.ledgerUnread,"damaged");
});
for(const row of [null,[960]])test("malformed saved fleetStock row "+JSON.stringify(row),()=>{
 reset();const raw=JSON.stringify({v:1,fleetStock:[row],appliedTx:["t1"]});disk.set(SK,raw);const b=bot();
 let error="";try{b.loadState()}catch(e){error=String(e)}
 console.log({row,error,stateUnread:b.stateUnread});
 assert.equal(error,"");assert.equal(b.stateUnread,"damaged");b.saveState(true);assert.equal(disk.get(SK),raw);
});
for (const state of ["traded","canceled"])test("valid peer result "+state,()=>{
 boss();disk.set("maxplanner:ledger:alice",JSON.stringify({v:1,open:[],done:[{...THEIRS,state}]}));
 const b=again("Boss",[[PLANK,197],[BOX,8]]);b.settleLedger();b.settleLedger();
 assert.deepEqual(b.appliedTx,state==="traded"?["t1"]:[]);assert.equal(b.ledger.done[0].state,state);
});
test("valid saved pair",()=>{reset();disk.set(SK,JSON.stringify({v:1,fleetStock:[[960,5]]}));const b=bot();b.loadState();assert.equal(b.fleetStock.get(960),5)});
const OPEN={txId:"t1",role:"donor",peer:"alice",world:0,rev:0,collect:false,at:1,state:"confirming",items:[[PLANK,5]],before:[[PLANK,200]]};
test("own record: any wrong part stops the trades and stays as it is; repaired, the trade is booked once",()=>{
 const bad=[{state:"traded"},{state:undefined},{role:"x"},{items:[]},{items:[[PLANK,0]]},{items:[[PLANK,-5]]},{items:[[PLANK,"5"]]},{items:[[PLANK,1.5]]},{items:[[null,5]]},{before:[]},{before:[[PLANK,null]]},{before:[[PLANK,-1]]},{before:[[BOX,200]]},{before:undefined},{at:null},{txId:""}];
 for(const o of bad){reset();const raw=JSON.stringify({v:1,open:[{...OPEN,...o}],done:[]});disk.set(key,raw);disk.set("state:Boss",JSON.stringify({f:[[PLANK,5]],a:[]}));
  for(let i=0;i<2;i++){const b=again("Boss",[[PLANK,195]]);b.settleLedger();assert.equal(b.ledgerUnread,"damaged",JSON.stringify(o));assert.equal(b.isStorageReady(),false);assert.deepEqual(b.appliedTx,[]);assert.equal(disk.get(key),raw);
   if(i){disk.set(key,JSON.stringify({v:1,open:[OPEN],done:[]}));clock+=30000;b.settleLedger();assert.deepEqual(b.appliedTx,["t1"]);assert.equal(b.fleetStock.size,0);const c=again("Boss",[[PLANK,195]]);c.settleLedger();assert.deepEqual(c.appliedTx,["t1"]);assert.equal(c.isStorageReady(),true);}}
 }
 for(const o of [{state:"confirming"},{state:"done"},{at:null},{items:[[PLANK]]}]){reset();disk.set(key,JSON.stringify({v:1,open:[],done:[{...THEIRS,at:1,state:"traded",...o}]}));assert.equal(make("Boss",[]).isStorageReady(),false);}
 reset();disk.set(key,JSON.stringify({v:1,open:[{...OPEN,before:[[PLANK,0]],role:"receiver"}],done:[]}));const z=make("Boss",[[PLANK,5]]);z.settleLedger();assert.deepEqual(z.appliedTx,["t1"]); // a real zero is fine
});
test("a trade that can't be written down completely is not accepted, and the record stays good",()=>{
 reset();for(const agreement of [[],[{id:PLANK,actualQty:5}],[{id:PLANK,actualQty:NaN,preHeld:0}],[{id:undefined,actualQty:5,preHeld:0}]]){const b=make("Boss",[[PLANK,5]]);assert.equal(b.openLedger({...tx("donor","Alice"),agreement}),false);assert.equal(b.isStorageReady(),true);assert.equal(disk.has(key),false);}
});
test("saved state: a wrong entry in what decides about stock and orders stops it, elsewhere it is skipped",()=>{
 const good={v:1,savedAt:clock,fleetStock:[[960,40],["590",0]],appliedTx:["t1"],supplyAsks:[[960,{qty:3,at:1}]],qmJobBook:[{name:"alice",id:231,qty:5,since:1}],qmJobItems:[[231,{own:-2}]],order:{rev:3,since:0,sig:""},assignedQm:"boss"};
 const at=(o)=>{reset();const raw=JSON.stringify({...good,...o});disk.set(SK,raw);const b=bot();b.loadState();return [b,raw];};
 for(const o of [{fleetStock:[[960,-1]]},{fleetStock:[[960,"4"]]},{fleetStock:[["x",4]]},{fleetStock:{}},{appliedTx:[null]},{supplyAsks:[[960,null]]},{supplyAsks:[[960,{at:1}]]},{qmJobBook:[null]},{qmJobBook:[["alice",{}]]},{qmJobItems:[[231,null]]},{order:[]},{order:{}},{assignedQm:5}]){
  const [b,raw]=at(o);assert.equal(b.stateUnread,"damaged",JSON.stringify(o));assert.equal(b.fleetStock.size,0);assert.deepEqual(b.appliedTx??[],[]);b.saveState(true);assert.equal(disk.get(SK),raw);
  disk.set(SK,JSON.stringify(good));clock+=30000;assert.equal(b.retryLoadState(),false);assert.equal(b.fleetStock.get(960),40);
 }
 const [b]=at({priceHistory:[null,[995,{unit:1,at:clock}]],extraWanted:[[1]],knownFleet:[null,"alice"],sourceFails:[7],questDeaths:{},huntDeaths:[null],gearAsked:[[5,null]],toolUpgradeAsked:"x",collectedQuests:[1]});
 assert.equal(b.stateUnread,"");assert.equal(b.priceHistory.size,1);assert.deepEqual(b.knownFleet,["alice"]);assert.equal(b.sourceFails.size+b.gearAsked.size+b.extraWanted.size+b.huntDeaths.size,0);assert.equal(b.fleetStock.get(590),0);
 const [old]=at({fleetStock:undefined,appliedTx:undefined,supplyAsks:undefined,qmJobBook:undefined,qmJobItems:undefined,order:undefined,assignedQm:undefined});assert.equal(old.stateUnread,""); // an older version
});
