// What is really worn and carried decides whether a training fight starts (C4)
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
const no=()=>false;let clock=1e12,pack=[],worn=[],stuck=new Set(),food=14,here=new Tile(3094,3493),clicks=0;Date.now=()=>clock;
const SCIM={id:1333,name:"Rune scimitar"},ADDY={id:1331,name:"Adamant scimitar"},HELM={id:1163,name:"Rune full helm"},AMULET={id:295,name:"Glarial's amulet"};
const equip=async(name)=>{clicks++;const i=pack.find(p=>p.name===name);if(i&&!stuck.has(i.id)){pack=pack.filter(p=>p!==i);worn.push(i);}return true;}; // says yes, whatever happens
globalThis.__rs2b0t={apiVersion:1,Tile,reader:{},events:{on:()=>no},depositAllExcept:()=>no,Trade:{active:no},ChatDialog:{isOpen:no},Shop:{isOpen:no},Game:{tile:()=>here,inCombat:no,ingame:()=>true,setCombatStyle(){}},
 Skills:{xp:()=>0,level:()=>60,hpFraction:()=>1},Locs:{},Npcs:{},Inventory:{items:()=>pack,countById:(id)=>pack.filter(p=>p.id===id).length,free:()=>28-pack.length,first:(n)=>pack.find(p=>p.name===n),used:()=>pack.length},
 Equipment:{items:()=>worn,contains:(n)=>worn.some(w=>w.name===n),equip},Quests:{points:()=>0},Execution:{delayTicks:async()=>{},delayUntil:async(f)=>f()},Bank:{isOpen:()=>true,items:()=>[],close:async()=>{},depositAllMatching:async()=>{}}};
const pick=async(p,k)=>Object.values(await import(p)).find(v=>v?.[k]);
const cc=await pick("../src/activities/combat/combatCannon.js","equipGearList"),fk=await pick("../src/activities/combat/fightKit.js","fightKitGap"),pv=await pick("../src/activities/combat/pvmCamps.js","pvmCampBank"),sp=await pick("../src/mesh/supplyPolicy.js","restSkill");
const reset=()=>{pack=[];worn=[];stuck=new Set();food=14;here=new Tile(3094,3493);clicks=0;};
const bot=(job,o={})=>({...cc,...pv,...fk,...sp,mode:"",activeJob:job,logs:[],log(m){this.logs.push(m);},settings:{num:(k,d)=>d,bool:(k,d)=>d,str:(k,d)=>d},isSkillDisabled:no,owned:[SCIM,ADDY],
 bestGearFor(slot){return slot==="weapon"?this.owned.find(e=>!this.isUnwearable(e.id))??null:null;},foodInPack:()=>food,foodCount:()=>60,walkOffForQm:async()=>false,pvmCampEnsureSafeExit:async()=>true,pvmCampBankInfo:()=>({name:"bank"}),goToOpenBank:async()=>true,openBankReady:async()=>true,
 async prepareCombatGearAtBank(){const e=this.bestGearFor("weapon");if(!e||this.isWearingCombatItem(e))return {toWear:[]};if(!pack.includes(e))pack.push({...e});return {toWear:[e,...(this.more??[])]};},withdrawFood:async()=>({total:food}),closeBankAndSync:async()=>{},combatGearBracketSig:()=>"s",syncLiveStockFromCache(){},clearLockedTask(){},
 isValid2004BankTile:()=>true,canTravelTo:()=>true,resolveNearestBank:()=>({tile:here}),questMap:new Map(),...o});
const camp=(o={})=>({type:"pvm_camp",campKey:"hillgiant",phase:"bank",foodWithdraw:14,...o});
const TIER={name:"Guards",food:true,target:"Guard",anchor:{x:3094,z:3493,level:0},bank:{x:3094,z:3493,level:0},radius:10,loot:[]};
const train=(o={})=>({type:"combat",phase:"bank",tier:TIER,tries:0,walkTries:0,...o});

test("with everything on, both kinds of training leave the bank; a second try is enough",async()=>{
 reset();let j=camp(),b=bot(j);await b.pvmCampBank(j);assert.equal(j.phase,"walk");assert.deepEqual(worn.map(w=>w.id),[1333]);assert.ok(b.logs.includes("native PvM: wearing Rune scimitar"));
 reset();j=train();b=bot(j);await b.combatBank(j);assert.equal(j.phase,"walk");
 reset();stuck.add(1333);j=camp();b=bot(j);const real=b.equipGearList;let n=0;b.equipGearList=async function(...a){if(n++)stuck.clear();return real.apply(this,a);};await b.pvmCampBank(j);assert.equal(j.phase,"walk");assert.equal(b.isUnwearable(1333),false);
});
test("the click says yes but nothing is worn: no lie in the log, the next best weapon, and only then off",async()=>{
 for(const [make,run] of [[camp,"pvmCampBank"],[train,"combatBank"]]){reset();stuck.add(1333);const j=make(),b=bot(j);await b[run](j);assert.equal(j.phase,"bank");assert.ok(!b.logs.some(l=>/wearing Rune/.test(l)));assert.equal(b.isUnwearable(1333),true);
  await b[run](j);assert.equal(j.phase,"walk");assert.ok(worn.some(w=>w.id===1331));clock+=1800000;assert.equal(b.isUnwearable(1333),false);}
});
test("nothing goes on at all: training rests, no trip and no endless loop",async()=>{
 for(const [make,run] of [[camp,"pvmCampBank"],[train,"combatBank"]]){reset();stuck=new Set([1333,1331]);const j=make(),b=bot(j);for(let i=0;i<6&&b.activeJob;i++)await b[run](j);
  assert.equal(b.activeJob,null);assert.notEqual(j.phase,"walk");assert.equal(b.isCombatOff(),true);assert.ok(clicks<=8,String(clicks));clock+=1200000;assert.equal(b.isCombatOff(),false);}
});
test("food: exactly enough goes, one short does not; rock crabs need none; cows need neither food nor a weapon",async()=>{
 const go=async(job,run,have,o)=>{reset();food=have;const b=bot(job,o);await b[run](job);return [job.phase==="walk",b];};
 assert.equal((await go(camp(),"pvmCampBank",8))[0],true);assert.equal((await go(camp(),"pvmCampBank",7))[0],false);assert.equal((await go(camp({campKey:"brimfire"}),"pvmCampBank",11,{packForBrimhaven:async()=>true}))[0],false);
 assert.equal((await go(camp({campKey:"rockcrab"}),"pvmCampBank",0))[0],true);assert.equal((await go(train(),"combatBank",7))[0],false);
 const cows={...TIER,food:false};assert.equal((await go(train({tier:cows}),"combatBank",0,{owned:[]}))[0],true);assert.equal((await go(train(),"combatBank",14,{owned:[]}))[0],false);
 let b=(await go(camp(),"pvmCampBank",3,{foodCount:()=>3}))[1];assert.equal(b.isCombatOff(),false);assert.equal(b.activeJob,null); // none left at all: the planner fishes, no rest
 b=(await go(camp(),"pvmCampBank",3))[1];assert.equal(b.isCombatOff(),true); // there is some, but not for this
});
test("a helmet that does not go on keeps nobody at the bank for good",async()=>{
 reset();stuck.add(1163);pack.push({...HELM});const j=camp(),b=bot(j,{more:[HELM]});await b.pvmCampBank(j);assert.equal(j.phase,"bank");b.more=[];await b.pvmCampBank(j);assert.equal(j.phase,"walk");
});
test("on arrival: a travel weapon is changed, food may be half gone, a real gap sends it back, three times at most",async()=>{
 reset();worn=[{id:772,name:"Dramen staff"}];pack=[{...SCIM}];food=4;let j=train({phase:"fight"}),b=bot(j);assert.equal(await b.turnsBackFromFight(j),false);assert.ok(worn.some(w=>w.id===1333));assert.equal(j.kitSeen,true);
 reset();worn=[{...ADDY}];j=train({phase:"fight"});b=bot(j);assert.equal(await b.turnsBackFromFight(j),false); // the better one lies in the bank, this one will do
 for(const f of [()=>{food=3;},()=>{worn=[];},()=>{worn=[{id:772,name:"Dramen staff"}];pack=[{...SCIM}];stuck.add(1333);}]){reset();worn=[{...SCIM}];f();j=train({phase:"fight"});b=bot(j,{bestGearFor:()=>SCIM});
  for(let i=0;i<3;i++){j.phase="fight";assert.equal(await b.turnsBackFromFight(j),true);assert.equal(j.phase,"bank");}assert.equal(b.activeJob,null);assert.equal(b.isCombatOff(),true);}
});
test("bow, arrows, runes and Zanaris",()=>{
 reset();const BOW={id:853,name:"Maple shortbow"};let j=train({style:"ranged",wear:[BOW,{id:884,name:"Iron arrow"}],arrowId:884,tier:{...TIER,food:false}});const b=bot(j);
 pack=[{id:884,name:"Iron arrow"}];assert.equal(b.fightKitGap(j),"Maple shortbow is not worn");worn=[BOW];assert.equal(b.fightKitGap(j),"Iron arrow is not worn");pack=[];assert.equal(b.fightKitGap(j),"no arrows");worn.push({id:884});assert.equal(b.fightKitGap(j),"");
 j=train({style:"magic",tier:{...TIER,food:false}});b.trainingKit=()=>({items:[{id:556},{id:558}]});pack=[{id:556}];assert.equal(b.fightKitGap(j),"no runes");pack.push({id:558});assert.equal(b.fightKitGap(j),"");
 j=train({tier:{...TIER,zanaris:true}});worn=[{id:772,name:"Dramen staff"}];pack=[];assert.match(b.fightKitGap(j),/Zanaris/);pack=[{...SCIM}];assert.equal(b.fightKitGap(j),"");here=new Tile(3153,9544-0);
});
test("fire giants: no way behind the waterfall without the amulet on",async()=>{
 reset();stuck.add(295);pack=[{...AMULET},{id:954,name:"Rope"}];const j=camp({campKey:"firegiant"}),b=bot(j);for(let i=0;i<5&&b.activeJob;i++)await b.pvmCampBank(j);assert.notEqual(j.phase,"walk");assert.equal(b.isCombatOff(),true);
});
test("dragons: the shield has to be on the arm",async()=>{
 const pd=await pick("../src/delegates/pvm.js","startJiveDragons");reset();let started=0;const b=bot(null,{...pd,ensureDelegateCombatGear:async()=>true,computeMeleeStopTarget:()=>null,startBuiltin:async()=>{started++;return true;}});
 for(let i=0;i<3;i++)assert.equal(await b.startJiveDragons({site:"x"}),false);assert.equal(started,0);assert.equal(b.isCombatOff(),true);worn=[{id:1540,name:"Anti-dragon shield"}];await b.startJiveDragons({site:"x"});assert.equal(started,1);
});
const BOW={id:853,name:"Maple shortbow"},ARROW={id:884,name:"Iron arrow"},NOFOOD={...TIER,food:false};
const strike=(job,o={})=>{const b=bot(job,o);return b;};
test("no shot without bow and arrows in their slots; a late swap still counts; after three tries the bank, food plays no part",async()=>{
 reset();food=0;const j=train({style:"ranged",wear:[BOW,ARROW],arrowId:884,phase:"fight",tier:TIER}),b=strike(j);worn=[BOW];pack=[{...ARROW}];assert.equal(await b.readyToStrike(j),true);assert.ok(worn.some(w=>w.id===884));
 worn=[BOW];pack=[{...ARROW}];stuck.add(884);assert.equal(await b.readyToStrike(j),false);assert.equal(j.phase,"fight");stuck.clear();assert.equal(await b.readyToStrike(j),true);assert.equal(j.strikeFails,0);
 worn=[BOW];pack=[{...ARROW}];stuck.add(884);for(let i=0;i<3;i++)assert.equal(await b.readyToStrike(j),false);assert.equal(j.phase,"bank");assert.match(b.logs.at(-1),/Iron arrow is not worn/);assert.equal(b.isCombatOff(),false);
 j.phase="fight";worn=[ARROW];pack=[];assert.equal(await b.readyToStrike(j),false);assert.equal(j.phase,"bank");assert.match(b.logs.at(-1),/shortbow is not worn/);
 j.phase="fight";worn=[BOW];pack=[];assert.equal(await b.readyToStrike(j),false);assert.match(b.logs.at(-2),/no arrows/);assert.equal(b.isSkillResting("ranged"),true);assert.equal(b.isCombatOff(),false); // the third time in a row: Ranged rests, melee goes on
});
test("blows and spells: a lost weapon or empty rune pouch stops them, cows are fine with bare hands",async()=>{
 reset();let j=camp({phase:"fight"}),b=strike(j);worn=[{...ADDY}];assert.equal(await b.readyToStrike(j),true);worn=[];assert.equal(await b.readyToStrike(j),false);assert.equal(j.phase,"bank");
 j=train({phase:"fight",tier:NOFOOD});b=strike(j,{owned:[]});assert.equal(await b.readyToStrike(j),true);
 j=train({phase:"fight",style:"magic",tier:NOFOOD});b=strike(j,{trainingKit:()=>({items:[{id:556},{id:558}]})});pack=[{id:556}];assert.equal(await b.readyToStrike(j),false);pack.push({id:558});assert.equal(await b.readyToStrike(j),true);
});
test("the talisman hunt holds like the others",async()=>{
 const rc=await pick("../src/activities/skills/runecraft.js","runTalismanHuntJob");reset();const run=async(have,o={})=>{reset();food=have;const j={phase:"bank",tries:0,talismanId:1438,spot:{label:"Spot",food:true,tile:here,radius:5}},b=bot(j,{...rc,walkToNearestBank:async()=>true,bestJewelryTeleportFor:()=>null,recordError(t,e){throw e;},idNames:new Map(),...o});for(let i=0;i<5&&b.activeJob&&j.phase==="bank";i++)await b.runTalismanHuntJob();return [j.phase,b];};
 assert.equal((await run(8))[0],"walk");let [p,b]=await run(7);assert.equal(p,"bank");assert.equal(b.isCombatOff(),true);[p,b]=await run(14,{owned:[]});assert.equal(b.activeJob,null);
});
