import test from "node:test";
import assert from "node:assert/strict";
class Tile { constructor(x,z,level=0){ Object.assign(this,{x,z,level}); } }
let pack = [], level = 43, points = 43, active = "", toggle = true, sight = true, casts = 0;
const closed = { isOpen: () => false };
const target = { id:742, index:1, size:4, health:100, networkTile:()=>new Tile(2854,9639),
  targetsMe:()=>true, targetsAnotherPlayer:()=>false, actions:()=>["Attack"] };
const query = { name(){return this;}, withinOf(){return this;}, within(){return this;},
  where(fn){return fn(target) ? this : { ...this, nearest:()=>null };}, nearest(){return target;} };
let here = new Tile(2856,9630);
globalThis.MAXPLANNER_UNTESTED_QUESTS = true;
globalThis.__rs2b0t = {
  apiVersion:1, Tile, events:{on(){}}, reader:{}, Inventory:{items:()=>pack,countById:(id)=>pack.filter(i=>i.id===id).reduce((n,i)=>n+(i.count??1),0)}, Equipment:{items:()=>[]},
  Prayer:{points:()=>points, available:()=>points>0, active:n=>active===n,
    set:async(n,on)=>{if(toggle) active=on?n:"";}},
  Skills:{level:()=>level,effective:()=>level,hpFraction:()=>1},
  Game:{tile:()=>here, autoRetaliateOn:()=>false, castOnNpc:async(spell)=>{assert.equal(spell,"Fire Strike");casts++;return true;}},
  Npcs:{query:()=>query}, ChatDialog:closed, Bank:{...closed,depositAllMatching:async()=>{},items:()=>[]}, Shop:closed, Execution:{delayTicks:async()=>{}},
  Reachability:{lineOfSight:()=>sight}, Traversal:{walkResilient:async t=>{assert.notEqual(t.x,2854);here=t;}}
};
const { nativeQuestMethods } = await import("../src/activities/quests/nativeQuests.js");
const { erGuardThrowers, erZone } = await import("../src/quests/eadgar.js");
const { lcCombatSpell } = await import("../src/quests/lostcity.js");
const { questHasAnyGearOrWeapon, questStripGearAtBank } = await import("../src/quests/helpers.js");
const { bestOneHanded, questSafespotFight } = await import("../src/quests/safespot.js");
const { LC_STRIKES } = await import("../src/data/quests.js");
const bot = { ...nativeQuestMethods, log(){}, liveQuestStatusByAioId:()=>"not_started",
  bankStock:new Map(LC_STRIKES.map(r=>[r.id,r.qty])),bestAnyTeleportFor:()=>null,
  recordError(k,e){throw e;} };
test("direct start respects base Prayer, Magic and full Strike stock",()=>{
  level=42;assert.equal(bot.startNativeQuest("eadgar"),false);
  level=43;assert.equal(bot.startNativeQuest("eadgar"),true);
  level=12;assert.equal(bot.startNativeQuest("lostcity"),false);
  level=13;assert.equal(bot.startNativeQuest("lostcity"),true);
  level=75;bot.bankStock.set(558,159);assert.equal(bot.startNativeQuest("lostcity"),false);
});
test("both sheltered exits require an acknowledged toggle without NPC visibility",async()=>{
  const job={data:{}};
  toggle=false; assert.equal(await erGuardThrowers(bot,job,"pass","trollheim"),false);
  toggle=true; assert.equal(await erGuardThrowers(bot,job,"pass","trollheim"),true);
  assert.equal(active,"Protect from Missiles");
  assert.equal(erZone(new Tile(2907,3652)), "trollheim");
  assert.equal(await erGuardThrowers(bot,job,"trollheim","cave"),true);
  await erGuardThrowers(bot,job,"cave","cave");assert.equal(active,"");
  points=0;assert.equal(await erGuardThrowers({...bot,foodInPack:()=>3},job,"cave","trollheim"),false);
  // no altar, potion or teleport up there: cross on food instead of standing still, but never set out like that
  assert.equal(await erGuardThrowers({...bot,foodInPack:()=>8},job,"cave","trollheim"),true);
  assert.equal(await erGuardThrowers({...bot,foodInPack:()=>8},job,"trollheim","pass"),true);
  assert.equal(await erGuardThrowers({...bot,foodInPack:()=>8},{data:{}},"pass","trollheim"),false);
  points=15;assert.equal(await erGuardThrowers(bot,job,"cave","trollheim"),true);
});
test("both Lost City targets use only Fire Strike, reserving 60 casts and the exit",()=>{
  const stock={558:160,556:330,554:490,557:2,562:1};
  const pick=(z,l)=>lcCombatSpell(z,l,id=>stock[id],{556:3,554:1});
  assert.equal(pick(false,12),null);
  assert.equal(pick(false,13),"Fire Strike");
  for (const level of [13,38,39,99]) {
    assert.equal(pick(true,level),"Fire Strike");
    assert.equal(pick(false,level),"Fire Strike");
  }
  stock[558]=0; assert.equal(pick(true,99),null);
  assert.equal(pick(false,99),null);
  stock[558]=160;
  stock[556]=123;assert.equal(pick(true,39),null);
  stock[556]=4;assert.equal(pick(false,39),null);
});
test("Elvarg casts from cover, never chases and retreats after blocked tiles",async()=>{
  const run=()=>questSafespotFight(bot,"dragonslayer","elvarg",{npcNames:["Elvarg"],minFoodHp:0.65},{spell:"Fire Strike",strict:true});
  assert.equal(await run(),"fought");assert.equal(casts,1);
  sight=false;
  let result;
  for(let i=0;i<60 && result!=="retreat_low_hp";i++)result=await run();
  assert.equal(result,"retreat_low_hp");assert.ok(casts<=9); // eight tries from the hidden tile
  assert.equal(bot.safespot,null);
});
test("a safe spot out of sight waits for her, then shoots",async()=>{
  const run=()=>questSafespotFight(bot,"dragonslayer","elvarg",{npcNames:["Elvarg"],minFoodHp:0.65},{spell:"Fire Strike",strict:true});
  casts=0;sight=false;here=new Tile(2856,9630);bot.safespot=null;
  for(let i=0;i<10;i++)assert.equal(await run(),"fought");
  assert.equal(casts,0);sight=true;
  await run();assert.equal(casts,1);assert.equal(bot.safespot.tile,0);
});
test("swordfish is food, real weapons are gear",()=>{
  for(const [name,gear] of [["Swordfish",false],["Raw swordfish",false],["Lobster",false],["Rune sword",true],["Bronze longsword",true],["Rune 2h sword",true]]) {
    pack=[{id:1,name,count:1}];
    assert.equal(questHasAnyGearOrWeapon(),gear,name);
  }
  pack=[];
});
test("gear that never goes away puts the quest off instead of banking forever",async()=>{
  pack=[{id:1,name:"Rune sword",count:1}];
  const banker={...bot,log(){},activeJob:{data:{}},foodInPack:()=>0,foodCount:()=>0,isValid2004BankTile:()=>true,
    openBankReady:async()=>true,closeBankAndSync:async()=>{},withdrawFood:async()=>{}};
  let result, rounds=0;
  do result=await questStripGearAtBank(banker,{bankTile:here,optionalFood:0}); while(result==="in_progress" && ++rounds<20);
  assert.equal(result,"missing_items");assert.ok(rounds<=5);
  pack=[];
});
test("the best one-handed ranged weapon by level and stock",()=>{
  const stock={837:1,877:200,868:100};
  level=39;assert.equal(bestOneHanded(id=>stock[id]??0,79*84).kit.name,"Crossbow");
  level=40;assert.equal(bestOneHanded(id=>stock[id]??0,79*84).kit.name,"Rune knife");
  assert.equal(bestOneHanded(id=>id===877?200:0,79*84),null);
  level=70;assert.ok(Math.abs(bestOneHanded(id=>id===868?0:stock[id]??0,79*84).damage-0.3125)<0.01);
});
