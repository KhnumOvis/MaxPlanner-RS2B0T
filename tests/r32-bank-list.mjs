// One list of bank tiles (BANKS_2004) for everything that is not a quest: deliveries, training, shops and the client's own list
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
const no=()=>false,empty=()=>[];
globalThis.__rs2b0t=new Proxy({apiVersion:1,Tile,reader:{},events:{on:()=>no},Game:{tile:()=>new Tile(3000,3300),inCombat:no,ingame:()=>true},Skills:{level:()=>99,xp:()=>0,hpFraction:()=>1},Inventory:{items:empty},Equipment:{items:empty,contains:no},Bank:{isOpen:no,items:empty}},{get:(t,k)=>t[k]??(typeof k==="string"?()=>null:undefined),has:()=>true});
const world=await import("../src/data/world.js"),combat=await import("../src/data/combat.js"),nav=Object.values(await import("../src/services/navigation/navigation.js")).find(v=>v?.normalizeBankEntry);
const LIST=world.BANKS_2004_LIST,dist=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.z-b.z)),lv=t=>t.level??0;
const near=t=>LIST.find(b=>lv(b.tile)===lv(t)&&dist(b.tile,t)<=8);
test("whatever the data calls a bank's tile is the tile of the list",()=>{
 const bad=[],seen=new Set();let n=0;
 const look=(v,path)=>{if(!v||typeof v!=="object"||seen.has(v))return;seen.add(v);for(const [k,x] of Object.entries(v)){if(/bank/i.test(k)&&x&&typeof x.x==="number"&&typeof x.z==="number"){n++;const b=near(x);if(b&&(b.tile.x!==x.x||b.tile.z!==x.z))bad.push(`${path}.${k} ${x.x},${x.z} is not ${b.name}`);}else look(x,`${path}.${k}`);}};
 for(const [m,o] of [["world",world],["combat",combat]])for(const [k,v] of Object.entries(o))look(v,`${m}.${k}`);
 assert.ok(n>100,`only ${n} found`);assert.deepEqual(bad,[]);
});
test("a bank from the client's list, or one that a job names, is walked to at the tile of the list",()=>{
 const at=e=>nav.normalizeBankEntry.call({},e);
 for(const b of LIST){const got=at({name:"client's name",tile:new Tile(b.tile.x+2,b.tile.z-1,lv(b.tile))});assert.deepEqual([got.tile.x,got.tile.z,lv(got.tile)],[b.tile.x,b.tile.z,lv(b.tile)],b.name);}
 assert.deepEqual([at({x:2655,z:3286}).tile.x,at({x:2655,z:3286}).tile.z],[2655,3283]);
});
test("other banks, other floors and nothing at all stay as they are",()=>{
 const at=e=>nav.normalizeBankEntry.call({},e);
 assert.equal(at({name:"Far",tile:new Tile(2936,3280)}).tile.z,3280);assert.equal(at({tile:new Tile(2726,3492,1)}).tile.level,1);assert.equal(at({tile:new Tile(2726,3503)}).tile.z,3503);assert.equal(at(null),null);assert.equal(at({name:"x"}),null);
});
test("no two banks of the list are so near that one could be taken for the other",()=>{
 for(const a of LIST)for(const b of LIST)if(a!==b&&lv(a.tile)===lv(b.tile))assert.ok(dist(a.tile,b.tile)>16,`${a.name} / ${b.name}`);
});
const C=process.env.CONTENT_ROOT;
test("nothing stands on any of the tiles (server's map data)",{skip:!C||!existsSync(`${C}/maps`)},()=>{
 const names=new Map(readFileSync(`${C}/pack/loc.pack`,"utf8").split("\n").map(l=>l.trim().split("="))),bad=[];
 for(const {name,tile:t} of LIST){let sec="";for(const l of readFileSync(`${C}/maps/m${t.x>>6}_${t.z>>6}.jm2`,"utf8").split("\n")){const h=l.match(/^==== (\w+)/);if(h){sec=h[1];continue;}
  const m=l.match(/^(\d) (\d+) (\d+): (.*)/);if(!m||+m[1]!==lv(t)||+m[2]!==(t.x&63)||+m[3]!==(t.z&63))continue;
  if(sec==="MAP"&&+(m[4].match(/f(\d+)/)?.[1]??0)&1)bad.push(`${name}: blocked`);if(sec==="LOC"){const [id,shape=10]=m[4].split(" ");if(+shape!==22)bad.push(`${name}: ${names.get(id)}`);}}}
 assert.deepEqual(bad,[]);
});
