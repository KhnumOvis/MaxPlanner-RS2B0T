// White Wolf Mountain: below combat 77 only by boat, above it on foot.
import test from "node:test";
import assert from "node:assert/strict";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
const empty=()=>[], no=()=>false;
let clock=1e12,here=new Tile(2655,3283),levels={},sent=[]; Date.now=()=>clock;
const pack=new Map();
globalThis.__rs2b0t={apiVersion:1,Tile,reader:{},events:{on:()=>no},Trade:{active:no},ChatDialog:{isOpen:no},Shop:{isOpen:no},
 Game:{tile:()=>here,inCombat:no,ingame:()=>true},Skills:{xp:()=>0,level:(s)=>levels[s]??70,hpFraction:()=>1},Locs:{},Npcs:{},
 Inventory:{items:empty,countById:(id)=>pack.get(id)??0,free:()=>28},Equipment:{items:empty,contains:no},Quests:{points:()=>0},Execution:{delayTicks:async()=>{},delayUntil:async()=>{}},Bank:{isOpen:no,items:empty}};
const {boatBridgeMethods:bridge}=await import("../src/services/navigation/boatBridge.js");
const {navigationMethods:nav}=await import("../src/services/navigation/navigation.js");
const CATHERBY=new Tile(2809,3441,0),FALADOR=new Tile(2946,3368,0),SEERS=new Tile(2724,3493,0),PASS=new Tile(2860,3500,0),BRIMHAVEN=new Tile(2760,3178,0),CAVE=new Tile(2820,9800,0);
test("the wolves' limit is combat 77",()=>{
 for(const [level,ok] of [[3,false],[76,false],[77,true],[126,true]])assert.equal(bridge.canWalkOverMountain.call({combatLevel:()=>level}),ok);
 assert.equal(bridge.canWalkOverMountain.call({}),false);
});
test("only a walk to the other side above ground is a crossing",()=>{
 const n=(a,b)=>nav.needsMountainCrossing(a,b);
 assert.equal(n(SEERS,FALADOR),true);assert.equal(n(FALADOR,CATHERBY),true);assert.equal(n(SEERS,CATHERBY),false);
 assert.equal(n(SEERS,PASS),false);assert.equal(n(BRIMHAVEN,FALADOR),false);assert.equal(n(CAVE,FALADOR),false);assert.equal(n(null,FALADOR),false);
});
test("the crossing goes on until it is done, and gives up after three failures",async()=>{
 const run=async(states)=>{let i=0;const b={crossMountainViaBoatBridge:async()=>states[Math.min(i++,states.length-1)]};const ok=await bridge.passMountain.call(b,"east");assert.equal(b.passingMountain,false);return [ok,i];};
 assert.deepEqual(await run(["in_progress","failed","in_progress","arrived"]),[true,4]);
 assert.deepEqual(await run(["failed"]),[false,3]);
 assert.equal((await run(["in_progress"]))[0],false);
 assert.equal(await bridge.passMountain.call({passingMountain:true},"east"),false);
});
