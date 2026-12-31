// Walks go round the Wilderness, unless they end in there or have to get out of there (DFR-04)
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
let here=new Tile(3013,3355),calls=[],fail=false;
const walk=(dest,o)=>{calls.push(o);if(fail){fail=false;throw new Error("walker");}return true;};
globalThis.__rs2b0t={apiVersion:1,Tile,reader:{},events:{on:()=>()=>0},Game:{tile:()=>here},Reachability:{canReach:()=>true},Traversal:{walkResilient:async(d,o)=>walk(d,o),walkTo:async(d,o)=>walk(d,o)}};
const A=await import("../src/core/abiHelpers.js");
const EDGE=new Tile(3094,3493),MONASTERY=new Tile(3052,3490),ALTAR=new Tile(3239,3608);
const zones=async(from,to,...rest)=>{here=from;calls=[];await A.walkNear(to,...rest);return calls.map((o)=>(o.avoidZones??[]).includes(A.WILDERNESS_ZONE));};

test("the server's own border, to the tile",()=>{
 for(const [x,z,inside] of [[3094,3519,false],[3094,3520,true],[2943,3525,false],[2944,3525,true],[3391,3525,true],[3392,3525,false]])assert.equal(A.isWildernessTile(new Tile(x,z)),inside,`${x},${z}`);
});
test("ordinary walks go round it, long ones, short legs and the second try alike",async()=>{
 for(const blocked of [true,false]){A.setWwmWalkBlocked(blocked);
  assert.deepEqual(await zones(new Tile(3013,3355),EDGE),[true]);assert.deepEqual(await zones(MONASTERY,EDGE),[true]);assert.deepEqual(await zones(EDGE,MONASTERY,2,false,9000),[true]);
  fail=true;assert.deepEqual(await zones(MONASTERY,EDGE),[true,true]);}
});
test("White Wolf Mountain stays blocked beside it",async()=>{
 A.setWwmWalkBlocked(true);await zones(MONASTERY,EDGE);assert.ok(calls[0].avoidZones.includes("white-wolf-mountain"));await zones(EDGE,ALTAR);assert.deepEqual(calls[0].avoidZones.includes("white-wolf-mountain"),true);
});
test("sent in on purpose, or standing in there: no zone, so nobody is locked in or out",async()=>{
 assert.deepEqual(await zones(EDGE,ALTAR),[false]);assert.deepEqual(await zones(ALTAR,EDGE),[false]);assert.deepEqual(await zones(ALTAR,new Tile(3216,3812)),[false]);
});
