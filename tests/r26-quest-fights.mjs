// The kit a quest took from the bank has to be there before the first blow, and before a step that brings the monster (C1, C2)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { questFights } from "../scripts/list-quest-fights.mjs";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
const no=()=>false;let pack=[],worn=[],stuck=new Set(),food=8,bank=[],foe=null,struck=0;
const SCIM={id:1333,name:"Rune scimitar"},SILVER={id:2402,name:"Silverlight"},here=new Tile(3253,3420);
const Q={name(){return this;},action(){return this;},within(){return this;},withinOf(){return this;},where(f){return foe&&f(foe)?this:{...Q,where(){return this;},nearest:()=>null};},nearest:()=>foe};
globalThis.__rs2b0t={apiVersion:1,Tile,reader:{},depositAllExcept:()=>no,Reachability:{canReach:()=>true,lineOfSight:()=>true},Traversal:{walkResilient:async()=>{}},events:{on:()=>no},ChatDialog:{isOpen:no,canContinue:no,texts:()=>[]},Shop:{isOpen:no},Game:{tile:()=>here,inCombat:no,ingame:()=>true,autoRetaliateOn:()=>true},
 Skills:{level:()=>60,effective:()=>60,hpFraction:()=>1},Prayer:{points:()=>0,available:no,active:no},Npcs:{query:()=>Q},GroundItems:{query:()=>({where(){return this;},withinOf(){return this;},within(){return this;},nearest:()=>null})},
 Inventory:{items:()=>pack,countById:(id)=>pack.filter(p=>p.id===id).length,free:()=>28-pack.length,used:()=>pack.length},Equipment:{items:()=>worn,contains:(n)=>worn.some(w=>w.name===n)},
 Bank:{isOpen:()=>true,items:()=>bank,depositAllMatching:async()=>{},withdraw:async(n)=>{const i=bank.find(b=>b.name===n);if(i)pack.push({...i});return true;}},Quests:{points:()=>0,all:()=>[]},Execution:{delayTicks:async()=>{},delayUntil:async(f)=>f()}};
const H=await import("../src/quests/helpers.js"),fk=Object.values(await import("../src/activities/combat/fightKit.js")).find(v=>v?.wearAndCheck);
const wear=async(list)=>{for(const e of list){const i=pack.find(p=>p.id===e.id);if(i&&!stuck.has(e.id)){pack=pack.filter(p=>p!==i);worn=worn.filter(w=>w.id!==SCIM.id&&w.id!==SILVER.id);worn.push(i);}}};
const make=(o={})=>({activeJob:{data:{}},logs:[],log(m){this.logs.push(m);},wearAndCheck:fk.wearAndCheck,unwearable:new Map(),isUnwearable:no,recordError(k,e){throw e;},isValid2004BankTile:()=>true,openBankReady:async()=>true,closeBankAndSync:async()=>{},questFightShortfall:()=>null,
 markUnwearable(){},settings:{num:(k,d)=>d},bestGearFor:()=>SCIM,isWearingCombatItem:(e)=>worn.some(w=>w.id===e?.id),canWearCombatItem:()=>true,equipGearList:wear,heldFood:()=>null,foodInPack:()=>food,foodCount:()=>50,withdrawFood:async()=>{},
 async prepareCombatGearAtBank({skipSlots}){if(skipSlots.has("weapon")||worn.some(w=>w.id===SCIM.id))return {toWear:[]};if(!pack.some(p=>p.id===SCIM.id))pack.push({...SCIM});return {toWear:[SCIM]};},...o});
const reset=()=>{pack=[];worn=[];stuck=new Set();food=8;bank=[];foe={id:1,index:1,name:"Foe",health:9,actions:()=>["Attack"],targetsMe:no,targetsAnotherPlayer:no,tile:()=>here,networkTile:()=>here,interact:async()=>{struck++;return true;}};struck=0;};
const prep=(b,o={})=>H.questPrepCombatAtBank(b,{bankTile:here,minFood:8,label:"t",...o});
const hit=(b)=>H.questFightAndLoot(b,{npcNames:["Foe"],anchorTile:here,label:"t"});

test("every place a quest can fight from is in the table, and nothing else is",()=>{
 const rows=JSON.parse(readFileSync(new URL("../docs/phase-c/fight-coverage.json",import.meta.url))),keys=questFights().map(f=>f.key);
 assert.deepEqual(keys.filter(k=>!rows.some(r=>r.key===k)),[],"fights without a row");assert.deepEqual(rows.map(r=>r.key).filter(k=>!keys.includes(k)),[],"rows without a fight");
 assert.equal(new Set(rows.map(r=>r.key)).size,rows.length);for(const r of rows)for(const k of ["quest","who","start","kit","checkedBefore","whenShort","bench"])assert.ok(r[k],`${r.key}: ${k}`);
 // every call of a shared fight says what it needs; the others check by themselves, and the table says how
 const own=rows.filter(r=>["own check","shared step"].includes(r.stated)).map(r=>r.key),silent=questFights().filter(f=>!/\bneeds: /.test(f.text)).map(f=>f.key),parked=rows.filter(r=>r.kit==="parked").map(r=>r.key);
 assert.deepEqual(silent.filter(k=>!own.includes(k)&&!parked.includes(k)),[],"fights that do not say what they need");
});
test("a full kit leaves the bank and strikes; the weapon lost on the way sends it back without a blow",async()=>{
 reset();const b=make();assert.equal(await prep(b),"ready");assert.equal(await hit(b),"fought");assert.equal(struck,1);
 worn=[];assert.equal(await hit(b),"retreat_low_hp");assert.equal(struck,1);
 pack=[{...SCIM}];assert.equal(await hit(b),"fought");assert.ok(worn.some(w=>w.id===SCIM.id));
});
test("one that is already after us is always fought",async()=>{
 reset();const b=make();await prep(b);worn=[];foe.targetsMe=()=>true;assert.equal(await hit(b),"fought");
});
test("food: exactly the minimum goes, one short stays; on the way half is enough",async()=>{
 reset();let b=make();assert.equal(await prep(b),"ready");food=4;assert.equal(await H.questFitForFight(b),true);food=3;assert.equal(await H.questFitForFight(b),false);assert.equal(await H.questFitForFight(b,{food:3}),true);
 reset();food=7;b=make();b.activeJob.data.foodAgain=true;assert.equal(await prep(b),"not_ready");
});
test("a weapon that does not go on: other tries, then an end, never ready",async()=>{
 reset();stuck.add(SCIM.id);const b=make();let r="in_progress",n=0;for(;r==="in_progress"&&n<12;n++)r=await prep(b);assert.equal(r,"not_ready");assert.ok(n<=5,String(n));
});
test("the quest's own weapon counts instead of the best one; a full pack changes nothing",async()=>{
 reset();worn=[{...SILVER}];pack=Array.from({length:28},(_,i)=>({id:9000+i,name:"x"}));const b=make(),o={skipSlots:["weapon"],forceEquipIds:[SILVER.id]};assert.equal(await prep(b,o),"ready");
 assert.equal(await H.questFitForFight(b,{critical:[SILVER.id]}),true);worn=[{...SCIM}];assert.equal(await hit(b),"retreat_low_hp");assert.equal(await H.questFitForFight(b,{critical:[SILVER.id]}),false);
});
test("things without which the fight cannot be won are asked for by name",async()=>{
 reset();const b=make();await prep(b);assert.match(await H.questFightGap(b,{critical:[1549,2347]}),/gone$/);pack.push({id:1549},{id:2347});assert.equal(await H.questFightGap(b,{critical:[1549,2347]}),"");
});
test("fights without a weapon stay possible: no bank kit, or stripped on purpose",async()=>{
 reset();let b=make();assert.equal(await hit(b),"fought");await prep(b);worn=[];await H.questStripGearAtBank(b,{bankTile:here,optionalFood:0});assert.equal(b.activeJob.data.fightKit,null);assert.equal(await hit(b),"fought");
});
test("refused again and again: the quest ends as not ready instead of going round for ever",async()=>{
 reset();const b=make();await prep(b);worn=[];for(let i=0;i<5;i++){await hit(b);assert.ok(!b.activeJob.data.fightNotReady);}await hit(b);assert.equal(b.activeJob.data.fightNotReady,true);
});
test("in combat says nothing about with whom: only an attacker is fought without a check, everybody else is a new fight",async()=>{
 const G=globalThis.__rs2b0t.Game,wolf={id:9,index:7,name:"Wolf",health:9,level:1,actions:()=>["Attack"],targetsMe:()=>true,targetsAnotherPlayer:no,tile:()=>here,networkTile:()=>here,interact:async()=>{struck+=100;return true;}};
 const fresh=async()=>{reset();const b=make({questFightClickAt:0,questFightMisses:0});await prep(b);return b;};G.inCombat=()=>true;
 try{
  let b=await fresh();assert.equal(await hit(b),"fought");assert.equal(struck,1); // hit a moment ago, all there
  b=await fresh();worn=[];assert.equal(await hit(b),"retreat_low_hp");assert.equal(struck,0);
  b=await fresh();food=0;assert.equal(await hit(b),"retreat_low_hp");assert.equal(struck,0);
  b=await fresh();worn=[];food=0;foe.targetsMe=()=>true;assert.equal(await hit(b),"fought");assert.equal(struck,1); // it is after us
  // a wolf is after us, the target is not: without a weapon the wolf, never the target
  const keep=Q.nearest,where=Q.where;let two=[];Q.where=function(f){const l=(this.l??two).filter(f);return {...Q,l,nearest:()=>l[0]??null};};Q.nearest=function(){return (this.l??[foe])[0]??null;};
  try{b=await fresh();worn=[];two=[foe,wolf];assert.equal(await hit(b),"fought");assert.equal(struck,100);}finally{Q.nearest=keep;Q.where=where;}
 }finally{G.inCombat=no;}
});
test("food gone in the middle of a fight does not end it; the next opponent is a new fight",async()=>{
 reset();const b=make({questFightClickAt:0});await prep(b);assert.equal(await hit(b),"fought");food=0;assert.equal(await hit(b),"fought");assert.equal(struck,2);foe.index=2;assert.equal(await hit(b),"retreat_low_hp");assert.equal(struck,2);
});
test("nothing on record is not the same as nothing needed",async()=>{
 const go=(b,needs)=>H.questFightAndLoot(b,{npcNames:["Foe"],anchorTile:here,needs,label:"t"});
 reset();let b=make();assert.equal(await go(b,8),"retreat_low_hp");pack=[{...SCIM}];assert.equal(await go(b,8),"fought");assert.ok(worn.some(w=>w.id===SCIM.id));
 reset();b=make();worn=[{...SCIM}];food=3;assert.equal(await go(b,8),"retreat_low_hp");food=0;assert.equal(await go(b,0),"fought"); // 0: a weapon, but no food
 reset();food=0;b=make();assert.equal(await go(b,"nothing"),"fought");
});
test("the parked quests keep their old way",async()=>{
 for(const aioId of ["heroquest","shieldofarrav"]){reset();const b=make();b.activeJob.aioId=aioId;assert.equal(await prep(b),"ready");worn=[];food=0;assert.equal(await hit(b),"fought");}
});
test("passing the check is no fight: only an accepted blow or an attacker keeps the food question away, for six seconds",async()=>{
 const G=globalThis.__rs2b0t.Game,now=Date.now;let t=1e12;Date.now=()=>t;
 const go=async(o={},first=()=>{})=>{reset();const b=make({questFightClickAt:0,questFightMisses:0});await prep(b);first(b);await hit(b);const n=struck;food=0;t+=1500;o.then?.(b);const res=await H.questFightAndLoot(b,{npcNames:["Foe"],anchorTile:here,needs:8,...o.opts,label:"t"});return [res,struck-n,b];};
 try{
  assert.deepEqual((await go()).slice(0,2),["fought",1]);
  // refused clicks, three in a row, and never a blow
  let tries=0;const deaf=()=>{foe.interact=async()=>{tries++;return false;};};let [res,,b]=await go({},deaf);assert.equal(res,"retreat_low_hp");assert.equal(tries,1);
  reset();b=make({questFightClickAt:0});await prep(b);deaf();for(let i=0;i<3;i++){await hit(b);t+=1500;}assert.equal(b.questFightOn,null);food=0;tries=0;assert.equal(await hit(b),"retreat_low_hp");assert.equal(tries,0);
  // looking on is no blow either: the click has to wait, the check has passed
  G.inCombat=()=>true;[res]=await go({then:()=>{G.inCombat=no;}},(b)=>{b.questFightClickAt=t;});assert.equal(res,"retreat_low_hp");
  // another job, another kind of monster on the same number, more than six seconds
  assert.equal((await go({then:(b)=>{b.activeJob={data:{...b.activeJob.data}};}}))[0],"retreat_low_hp");
  assert.equal((await go({then:()=>{foe.id=2;}}))[0],"retreat_low_hp");
  assert.equal((await go({then:()=>{t+=4600;}}))[0],"retreat_low_hp");
  // one that changes its shape is still the same one, when the fight says so
  assert.equal((await go({then:()=>{foe.id=2;},opts:{forms:[1,2]}}))[0],"fought");
  // checks alone do not keep it alive, an attacker does
  reset();b=make({questFightClickAt:0});await prep(b);await hit(b);G.inCombat=()=>true;for(let i=0;i<4;i++){t+=1400;await hit(b);}assert.equal(struck,2);t+=5000;food=0;foe.targetsMe=()=>true;await hit(b);foe.targetsMe=no;t+=1000;assert.equal(await hit(b),"fought");
  // turned down once, the old fight is over
  worn=[];assert.equal(await hit(b),"retreat_low_hp");assert.equal(b.questFightOn,null);
 }finally{G.inCombat=no;Date.now=now;}
});
test("the safe spot: walking there with a full kit is no fight, a spell that went off is",async()=>{
 const {questSafespotFight}=await import("../src/quests/safespot.js"),api=globalThis.__rs2b0t,spot=new Tile(2491,9865),tile=api.Game.tile;let me=new Tile(2480,9870),casts=0,works=true;
 Object.assign(api.Game,{tile:()=>me,setAutoRetaliate(){},castOnNpc:async()=>{casts++;return works;}});
 const at=new Tile(2491,9871),go=(b)=>questSafespotFight(b,"grandtree","demon",{npcNames:["Foe"],anchorTile:at,radius:30,needs:8,label:"t"},{spell:"Fire Strike"});
 const start=async()=>{me=here;reset();Object.assign(foe,{tile:()=>at,networkTile:()=>at});const b=make({safespot:null});await prep(b);me=new Tile(2480,9870);casts=0;works=true;return b;};
 try{
  let b=await start();assert.equal(await go(b),"fought");assert.equal(casts,0);food=0;me=spot;assert.equal(await go(b),"retreat_low_hp");assert.equal(casts,0);
  b=await start();me=spot;await go(b);assert.equal(casts,1);food=0;assert.equal(await go(b),"fought");assert.equal(casts,2);
  b=await start();me=spot;works=false;await go(b);food=0;assert.equal(await go(b),"retreat_low_hp");
 }finally{api.Game.tile=tile;}
});
