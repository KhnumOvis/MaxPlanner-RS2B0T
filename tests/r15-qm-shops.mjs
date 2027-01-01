// Rune gear and staves for the Quartermaster: slow shelves, no weaker stand-ins, coins from the others.
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync,readdirSync,statSync} from "node:fs";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
const empty=()=>[], no=()=>false;
let clock=1e12,qp=40,here=new Tile(3180,3440); Date.now=()=>clock;
globalThis.__rs2b0t={apiVersion:1,Tile,reader:{},events:{on:()=>no},Trade:{active:no},ChatDialog:{isOpen:no},Shop:{isOpen:no,close:async()=>{}},
 Game:{tile:()=>here,inCombat:no,ingame:()=>true},Skills:{xp:()=>0,level:()=>60,hpFraction:()=>1},Locs:{},
 Inventory:{items:empty,countById:()=>0,free:()=>28},Equipment:{items:empty,contains:no},Quests:{points:()=>qp},Execution:{delayTicks:async()=>{},noteProgress(){}},Bank:{isOpen:no,items:empty}};
const {meshQuartermasterMethods:qm}=await import("../src/mesh/quartermaster/meshQuartermaster.js");
const {qmDeliveryMethods:dl}=await import("../src/mesh/quartermaster/qmDelivery.js");
const {qmProductionMethods:pr}=await import("../src/mesh/quartermaster/qmProduction.js");
const {navigationMethods:nav}=await import("../src/services/navigation/navigation.js");
const {SHOP_OPTIONS}=await import("../src/data/world.js");
const {shopMethods:sh}=await import("../src/activities/utilities/shopAndTools.js").then(m=>({shopMethods:Object.values(m).find(v=>v?.resolveShopSource)}));
const STAFF=1387,LEGS=1079,SKIRT=1093,CHAIN=1113,PLATE=1127,SCIM=1333,LONG=1303,COIF=1169,MIN=60000;
const boss=(o={})=>({...qm,...dl,...nav,...pr,settings:{num:(k,d)=>d,bool:(k,d)=>d},mesh:{peers:new Map(),digests:new Map(),peerId:"boss",qmBuyCooldown:new Map(),qmInitialSyncDone:true},isDesignatedQuartermaster:()=>true,isActiveQuartermasterLeader:()=>true,
 cachedBankOnly:new Map([[995,1e6]]),bankStock:new Map(),coins:1e6,questReserved:new Map(),questStatuses:[],fleetStock:new Map(),idNames:new Map(),normalizeItemId:i=>i.id,buildFullOwnershipIndex:()=>({}),ownsExactItem:no,qmSession:null,log(){},heldFood:()=>null,noteQmPeerResult(){},
 isQmTradeOneByOne:no,isQuestConfirmedComplete:()=>true,isSourceBlocked:no,canQuartermasterUseHub:no,isMidQuestStep:no,hasAuditedBankOnce:true,meshElectQuartermaster:()=>({isSelf:true}),readQmDirective:()=>null,shouldQmStockUp:no,qmGivers:empty,qmCraftable:()=>0,isPeerEligibleForQm:()=>true,isMeshEnabled:()=>true,isAtQmBase:()=>true,resolveNearestBank:()=>({name:"bank",tile:here}),...o});
const slow=Object.entries(SHOP_OPTIONS).flatMap(([id,l])=>l.filter(s=>s.qmOnly).map(s=>[+id,s]));

test("stock, price and pace are those of the server",()=>{
 if (!process.env.CONTENT_ROOT) return;
 const C=process.env.CONTENT_ROOT;const files=(d)=>readdirSync(d).flatMap(f=>{const p=d+"/"+f;return statSync(p).isDirectory()?(/_unpack|_test/.test(f)?[]:files(p)):[p];});
 let all;try{all=files(C+"/scripts");}catch{return;} // no server data here
 const names=new Map(readFileSync(C+"/pack/obj.pack","utf8").trim().split(/\r?\n/).map(l=>l.split("=")));
 const blocks=(ext)=>{const out={};for(const p of all.filter(f=>f.endsWith(ext))){let cur;for(const l of readFileSync(p,"utf8").split(/\r?\n/)){if(l[0]==="[")out[cur=l.slice(1,l.indexOf("]"))]=[];else if(cur)out[cur].push(l.trim());}}return out;};
 const inv=blocks(".inv"),obj=blocks(".obj");
 const shop={Zaff:["memberstaffshop",1000],Scavvo:["runiteshop",1000],Oziach:["runeplateshop",1300],"Armour salesman":["ranging_guild_armourshop",1000],Helemos:["dragonaxeshop",1000]};
 for(const [id,s] of slow){const [key,mult]=shop[s.npc],name=names.get(String(id));
  const row=inv[key].find(l=>new RegExp(`^stock\\d+=${name},`).test(l));assert.ok(row,s.npc+" "+name);
  assert.deepEqual(row.split("=")[1].split(",").slice(1).map(Number),[s.stock,s.restock],name);
  assert.equal(s.approxCost,Math.floor(+obj[name].find(l=>l.startsWith("cost=")).slice(5)*mult/1000),name);}
 assert.equal(slow.length,10);
});
test("only the Quartermaster goes there, and only if they let him in",()=>{
 const bot={...sh,canTravelTo:()=>true,isSourceBlocked:no,isQuestConfirmedComplete:()=>true,sortSpots(){}};
 for(const [id] of slow)assert.equal(bot.resolveShopSource(id),null);
 const b=boss();assert.equal(b.resolveQmShopSource(CHAIN).npc,"Scavvo");assert.equal(b.resolveQmShopSource(PLATE).npc,"Oziach");
 qp=31;assert.equal(b.resolveQmShopSource(CHAIN),null);qp=32;assert.ok(b.resolveQmShopSource(CHAIN));
 b.isQuestConfirmedComplete=no;assert.equal(b.resolveQmShopSource(PLATE),null);assert.ok(b.resolveQmShopSource(STAFF));
});
test("an emptied shelf is left alone until it can be full again",()=>{
 const b=boss(),zaff=b.resolveQmShopSource(STAFF),scav=b.resolveQmShopSource(CHAIN);
 assert.equal(b.qmShelf(zaff,STAFF),2);
 b.noteQmShelf(zaff,STAFF,0);b.noteQmShelf(scav,CHAIN,0);
 clock+=29*MIN;assert.equal(b.resolveQmShopSource(STAFF),null);
 clock+=MIN;assert.equal(b.qmShelf(zaff,STAFF),2);assert.equal(b.resolveQmShopSource(CHAIN),null);
 clock+=119*MIN;assert.equal(b.resolveQmShopSource(CHAIN),null);clock+=MIN;assert.ok(b.resolveQmShopSource(CHAIN)); // 150 minutes
 b.noteQmShelf(zaff,STAFF,1);assert.equal(b.qmShelf(zaff,STAFF),1); // one is still there
});
const starts=async(b,items,givers=[])=>{
 const peers=[{peerId:"a",name:"a",items:items.map(([id,qty])=>({id,qty,cat:"combat"}))}];b.mesh.peers.set("a",{peerId:"a",name:"a",qmBusy:""});b.meshSameWorldPeers=()=>peers;b.qmGivers=()=>givers;
 b.collectFleetGearDemand=()=>({peers,totals:items.map(([id,qty])=>({id,totalQty:qty,cat:"combat",estCost:50000}))});
 const r=await b.meshMaybeStartQuartermaster(clock);const s=r===true&&!!b.qmSession;return s;};
test("empty shelves are no reason for a round",async()=>{
 const b=boss();for(const [id,npc] of [[LEGS,"Scavvo"],[SKIRT,"Scavvo"]])b.noteQmShelf(SHOP_OPTIONS[id].find(s=>s.npc===npc),id,0);
 assert.equal(await starts(b,[[LEGS,19]]),false);
 const c=boss();c.noteQmShelf(SHOP_OPTIONS[LEGS][0],LEGS,0);assert.equal(await starts(c,[[LEGS,19]]),true); // a plateskirt is as good
 assert.equal(await starts(boss(),[[1359,26]]),false); // nobody sells a rune axe
});
test("he plans what is there: one of each legs, and a longsword for a scimitar",async()=>{
 const b=boss();assert.equal(await starts(b,[[LEGS,19],[SCIM,24],[STAFF,28],[COIF,8]]),true);
 Object.assign(b.qmSession,{phase:"audit_hub",selfAudited:true});b.planQmCollects=empty;b.refreshQmPlan=()=>new Map();
 await b.runQuartermasterJob();
 const q=b.qmSession.shopQueue.map(e=>[e.id,e.qty,e.forId]).sort((x,y)=>x[0]-y[0]);
 // He stands in Varrock: the two coifs of Scavvo are nearer than the ten in the Ranging Guild.
 assert.deepEqual(q,[[LEGS,1,LEGS],[SKIRT,1,LEGS],[COIF,2,COIF],[LONG,1,SCIM],[STAFF,2,STAFF]]);
 b.trimQmShopQueue(b.qmSession,clock+1e6);assert.equal(b.qmSession.shopQueue.length,5); // nothing dropped
 b.collectFleetGearDemand=()=>({peers:[],totals:[{id:LEGS,totalQty:1}]});b.trimQmShopQueue(b.qmSession,clock+2e6);
 assert.equal(b.qmSession.shopQueue.length,1); // one bot left: legs or skirt, not both
});
test("short of coins he asks the others",async()=>{
 const poor=()=>boss({coins:30000,cachedBankOnly:new Map([[995,30000]])}),rich=[{peer:{peerId:"r",name:"r"},spare:new Map([[995,90000]])}];
 assert.equal(await starts(poor(),[[CHAIN,1]]),false);
 const b=poor();assert.equal(await starts(b,[[CHAIN,12]],rich),true);
 Object.assign(b.qmSession,{phase:"audit_hub",selfAudited:true});b.refreshQmPlan=()=>new Map();b.readPeerBankCache=()=>null;
 await b.runQuartermasterJob();
 const coins=b.qmSession.collectQueue[0]?.items.find(([id])=>id===995)?.[1];
 assert.equal(coins,55000); // one chainbody is on the shelf: 60,000 with the margin, he may spend 5,000 of his own
});
const LEVELS={attack:45,defence:45,ranged:1,woodcutting:45,mining:1};
const needs=(owned,canSourceId)=>boss({ownsExactItem:(i,id)=>owned.includes(id),referencePrice:()=>100}).computeGearNeedsForAccount({},LEVELS,{},{canSourceId}).map(x=>x[0]);
test("no weaker stand-in from rune on, the ladder below stays",()=>{
 const none=()=>false,some=(id)=>[1331,1111,1161,1073,1355].includes(id);
 for(const src of [none,some]){const n=needs([1329,1355],src);for(const id of [SCIM,CHAIN,LEGS,1163,1201,1359])assert.ok(n.includes(id),String(id));for(const id of [1331,1111,1161,1073])assert.ok(!n.includes(id));}
 LEVELS.defence=25;const low=needs([],(id)=>id===1109);assert.ok(low.includes(1109));LEVELS.defence=45;
});
test("a random event on the way does not cost him the shop",async()=>{
 const b=boss({trimQmShopQueue(){},qmWaitingPeer:no,prepCoinsOnlyAtNearestBank:async()=>"ready"});let walks=0,ok=false;
 globalThis.__rs2b0t.Inventory.items=()=>[{id:995,name:"Coins",count:9e5}];
 b.safeWalkNear=async()=>{walks++;return ok;};
 b.qmSession={phase:"buy_shop",startedAt:clock,capFrom:0,shopMs:0,shopTickAt:0,shopQueue:[{id:STAFF,qty:1},{id:1265,qty:1}],busyAt:new Map(),servicedPeers:new Set(),sentAt:new Map()};
 const order=()=>b.qmSession.shopQueue.map(e=>e.id);
 b.qmSession.shopQueue=b.planQmShopQueue(b.qmSession.shopQueue);
 await b.runQuartermasterJob();assert.deepEqual([walks,order()],[1,[STAFF,1265]]);
 here=new Tile(2008,4762);await b.runQuartermasterJob();assert.deepEqual([walks,order()],[1,[STAFF,1265]]);
 here=new Tile(3180,3440);await b.runQuartermasterJob();assert.equal(order()[0],STAFF);
 await b.runQuartermasterJob();assert.ok(!order().includes(STAFF)); // the third time in a row
 globalThis.__rs2b0t.Inventory.items=empty;
});
