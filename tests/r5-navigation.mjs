// Run with node --test tests/r5-navigation.mjs. Only the test process enables gated definitions.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
let here, main, clicks, walks, errs, listener, loc, coins, button, done;
const no=()=>false;
const query=()=>({name(){return this;},within(){return this;},withinOf(){return this;},where(){return this;},nearest:()=>loc});
const nobody=()=>({name(){return this;},within(){return this;},withinOf(){return this;},where(){return this;},action(){return this;},nearest:()=>null});
const reader={modals:()=>({main}),ifText:id=>"KURT"[id-760],mainModalTexts:()=>["card"]};
globalThis.MAXPLANNER_UNTESTED_QUESTS=true;
globalThis.__rs2b0t={apiVersion:1, Tile, reader, Game:{tile:()=>here}, Skills:{hpFraction:()=>1},
  Inventory:{countById:id=>id===995?coins:0,free:()=>25,items:()=>[]},
  Bank:{isOpen:no}, Shop:{isOpen:no}, ChatDialog:{isOpen:no}, Locs:{query},Npcs:{query:nobody},
  Traversal:{walkResilient:async dest=>{walks.push(dest);return false;}},
  Reachability:{canReach:no,walkable:()=>true},events:{on:(_,fn)=>{listener=fn;return ()=>{listener=null;};}},
  Execution:{delayTicks:async()=>{},delayUntil:async f=>!!f()}};
const {getNativeQuest}=await import("../src/quests/registry.js");
const {isKaramjaTile}=await import("../src/core/abiHelpers.js");
const {questPressButton,questCloseWindow,questMainModal,questModalTexts,questComponentText}=await import("../src/quests/helpers.js");
const {questTargetGone}=await import("../src/quests/safespot.js");
const {hmSendCart}=await import("../src/quests/hauntedmine.js");
const {auditMethods}=await import("../src/planner/audit.js");
const {QUEST_CATALOG}=await import("../src/data/quests.js");
const bot=()=>({liveQuestStatusByAioId:()=>done?"complete":"in_progress",log(){},recordError:(k,e)=>errs.push(e.message),
  settings:{num:(_,v)=>v,bool:(_,v)=>v},hasAuditedBankOnce:true,cachedBankOnly:new Map(),shouldAutoRunQuests:()=>true,
  disembarkShipIfNeeded:async()=>{},resumeQuestInPlace:no,resolveNearestBank:()=>null,walkToNearestBank:async()=>false,questStoodIn:()=>null,questLogAwaited:true,auditWalkFails:0,
  safeWalkNear:async dest=>{walks.push(dest);return false;},crossMountainViaBoatBridge:async()=>{walks.push("bridge");}});
const job=(progress=80)=>({data:{progress,packed:true},stage:"init"});
beforeEach(()=>{
  here=new Tile(3200,3100); main=-1; clicks=[];walks=[];errs=[];coins=0;done=false;loc=null;listener=null;button=()=>true;
  globalThis.rs2b0t={actions:{ifButton(id){clicks.push(id);return button(id);},closeModal(){main=-1;return true;}}};
});
test("island coverage and mainland exclusions",()=>{
  for(const [x,z] of [[2917,3058],[2944,3041],[2946,3041],[2999,3043],[3010,3070],[2772,3225]]) assert.ok(isKaramjaTile(new Tile(x,z)));
  for(const [x,z] of [[3200,3100],[2999,3071],[3011,3043],[2999,3004],[2946,3205],[2834,3256]]) assert.equal(isKaramjaTile(new Tile(x,z)),false);
});
test("stage 80 mainland restart without fare does not head for the shipyard",async()=>{
  const j=job();assert.equal(await getNativeQuest("grandtree").step(bot(),j),"abort_missing_items");
  assert.equal(j.stage,"pack_fare");assert.deepEqual(walks,[]);
});
test("stage 80 no location waits without routing",async()=>{
  here=null;assert.equal(await getNativeQuest("grandtree").step(bot(),job()),"in_progress");assert.deepEqual(walks,[]);
});
test("stage 80 jungle landing routes to west side of gate",async()=>{
  here=new Tile(2917,3058);const j=job();await getNativeQuest("grandtree").step(bot(),j);
  assert.equal(j.stage,"shipyard_gate");assert.deepEqual(walks,[new Tile(2944,3041)]);
});
test("foreman restart stays in yard and departing walks to gate before boat",async()=>{
  here=new Tile(2999,3043);const j=job();await getNativeQuest("grandtree").step(bot(),j);
  assert.equal(j.stage,"foreman");walks=[];await getNativeQuest("grandtree").step(bot(),job(90));
  assert.deepEqual(walks,[new Tile(2946,3041)]);
});
test("upper level does not trigger surface foreman route",async()=>{
  here=new Tile(2999,3043,1);const j=job();await getNativeQuest("grandtree").step(bot(),j);assert.equal(j.stage,"pack_fare");
});
test("missing methods, malformed readers and invalid IDs are not successes",()=>{
  const b=bot();globalThis.rs2b0t.actions={};assert.equal(questPressButton(11708,b),false);assert.equal(questCloseWindow(b),false);
  assert.equal(errs.length,2);assert.equal(questPressButton(-1,b),false);
  for(const [key,fn] of [["modals",questMainModal],["ifText",questComponentText],["mainModalTexts",questModalTexts]]){
    const old=reader[key];try{reader[key]=null;assert.throws(fn,/rs2b0t/);}finally{reader[key]=old;}
  }
  const old=reader.modals;try{reader.modals=()=>({main:"716"});assert.throws(questMainModal,/window ID/);}finally{reader.modals=old;}
});
test("client stop propagates and ordinary action exceptions are logged",()=>{
  button=()=>{throw Error("temporary");};assert.equal(questPressButton(1,bot()),false);assert.deepEqual(errs,["temporary"]);
  button=()=>{throw Object.assign(Error("stop"),{name:"ScriptAborted"});};assert.throws(()=>questPressButton(1,bot()),/stop/);
});
for(const mode of ["rejected","unchanged","closed"]) test("Tribal Totem confirm "+mode,async()=>{
  here=new Tile(2635,3323);main=716;button=()=>{if(mode==="closed")main=-1;return mode!=="rejected";};
  const j=job(4);await getNativeQuest("tribaltotem").step(bot(),j);
  assert.deepEqual(clicks,[774]);assert.equal(!!j.data.lockOpen,mode==="closed");
});
for(const [mode,out] of [["rejected",null],["unchanged",null],["sink","sink"],["back","back"],["silent-close","win"]])
  test("Haunted Mine send "+mode,async()=>{
    main=11485;button=()=>{
      if(mode==="sink")listener({text:"seems to have sunk"});
      if(mode==="back")listener({text:"come right back"});
      if(mode==="silent-close") main=-1;
      return mode!=="rejected";
    };
    assert.equal(await hmSendCart(bot(),job()),out);assert.deepEqual(clicks,[11708]);assert.equal(listener,null);
  });
test("zero without prior health is unknown and a positive-to-zero transition is recognized",()=>{
  assert.equal(questTargetGone({id:1,health:0},{id:1,health:0}),false);
  assert.equal(questTargetGone({id:1,health:8},{id:1,health:0}),true);
  assert.equal(questTargetGone({id:1,health:0},{id:1,health:0,snap:{totalHealth:8}}),true);
  assert.equal(questTargetGone({id:1},null),true);
});
test("completed copied tower restart uses ladder and stops after leaving",async()=>{
  const b=bot();done=true;here=new Tile(2933,4712,2);
  loc={id:2797,tile:()=>here,interact:async op=>{clicks.push(op);here=new Tile(2544,3112);return true;}};
  await auditMethods.auditAtNearestBank.call(b);await auditMethods.auditAtNearestBank.call(b);
  assert.deepEqual(clicks,["Climb-down"]);assert.equal(b.auditWalkFails,1);
});
test("blocked tower exit attempts are bounded",async()=>{
  const b=bot();done=true;here=new Tile(2928,4715,2);
  for(let i=0;i<8;i++) await auditMethods.auditAtNearestBank.call(b);
  assert.equal(walks.length,6);assert.equal(b.auditWalkFails,2);
});
test("no rescue for unfinished quest, disabled catalog or unrelated tower floor",async()=>{
  const b=bot();here=new Tile(2928,4715,2);await auditMethods.auditAtNearestBank.call(b);
  done=true;const i=QUEST_CATALOG.findIndex(q=>q.aioId==="watchtower");assert.ok(i>=0);
  const [q]=QUEST_CATALOG.splice(i,1);try{await auditMethods.auditAtNearestBank.call(b);}finally{QUEST_CATALOG.splice(i,0,q);}
  here=new Tile(2544,3112,1);await auditMethods.auditAtNearestBank.call(b);
  assert.deepEqual(walks,[]);assert.equal(b.auditWalkFails,3);
});

const {svReadScroll}=await import("../src/quests/shilo.js");
for (const outcome of ["rejected","silent","existing modal","new book"]) {
  test("Shilo scroll interaction with " + outcome, async t=>{
    const j=job();
    if(outcome==="existing modal") main=42;
    t.mock.method(globalThis.__rs2b0t.Inventory,"items",()=>[{id:607,interact:async()=>{
      if(outcome==="new book") main=43;
      return outcome!=="rejected";
    }}]);
    await svReadScroll(bot(),j,607);
    assert.equal(!!j.data.readTattered,outcome==="new book");
    assert.equal(main,outcome==="existing modal"?42:-1);
    assert.equal(!!j.journalDirty,outcome!=="rejected");
  });
}
