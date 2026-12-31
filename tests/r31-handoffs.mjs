// Phase D: which bank the two meet at when the way to the usual one fails, and the one last question when his wait ends
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
const empty=()=>[], no=()=>false;let clock=1e12,here=new Tile(2729,3480);Date.now=()=>clock;
globalThis.__rs2b0t={apiVersion:1,Tile,reader:{},events:{on:()=>no},Trade:{active:no},ChatDialog:{isOpen:no,options:empty,canContinue:no},Shop:{isOpen:no},Game:{tile:()=>here,inCombat:no,ingame:()=>true},
 Skills:{xp:()=>0,level:()=>40,hpFraction:()=>1},Locs:{},Npcs:{},Inventory:{items:empty,countById:()=>0,free:()=>28},Equipment:{items:empty,contains:no},Quests:{points:()=>0},Execution:{},Bank:{isOpen:no,items:empty}};
const pick=async(p,k)=>Object.values(await import(p)).find(v=>v?.[k]);
const dl=await pick("../src/mesh/quartermaster/qmDelivery.js","pickQmMeeting"),qm=await pick("../src/mesh/quartermaster/meshQuartermaster.js","waitForMoment");
const boss=()=>({...qm,...dl,mesh:{peerId:"q",peers:new Map()},settings:{str:(k,d)=>d},logs:[],log(m){this.logs.push(m);}});
const west={name:"Alice",side:"west",tile:{x:2612,z:3100,level:0}},east={name:"Eve",side:"east",tile:{x:3254,z:3420,level:0}};
const HALF_HOUR=1800000;
const nav=await pick("../src/services/navigation/navigation.js","noteBankRoute"),mesh=await pick("../src/mesh/mesh.js","qmBreakWanted"),LIST=(await import("../src/data/world.js")).BANKS_2004_LIST;
test("as long as nothing fails they meet near both, also in the east",()=>{
 const b=boss();assert.equal(b.pickQmMeeting(west).name,"Ardougne South bank");here=new Tile(3185,3436);assert.match(b.pickQmMeeting(east).name,/Varrock/);here=new Tile(2729,3480);
});
test("no way for one bot: the fixed bank of that side for this bot, for half an hour; the others are not affected",()=>{
 const b=boss(),first=b.pickQmMeeting(west);b.noteMeetingFailed("Alice",first.tile);
 assert.equal(b.pickQmMeeting(west).name,"Seers' Village bank");assert.equal(b.pickQmMeeting({...west,name:"Bob"}).name,first.name);
 clock+=HALF_HOUR-1;assert.equal(b.pickQmMeeting(west).name,"Seers' Village bank");clock+=1;assert.equal(b.pickQmMeeting(west).name,first.name);
});
test("no way for him: nobody is called there; the fixed bank closed too: the next nearest; all closed: still a bank",()=>{
 const b=boss(),first=b.pickQmMeeting(west);b.noteMeetingFailed("Alice",first.tile,true);
 assert.equal(b.pickQmMeeting({...west,name:"Bob"}).name,"Seers' Village bank");
 b.noteMeetingFailed("Alice",{x:2726,z:3492});b.noteMeetingFailed("Alice",b.pickQmMeeting({...west,name:"Bob"}).tile);
 const third=b.pickQmMeeting(west);assert.ok(![first.name,"Seers' Village bank"].includes(third.name));
 for(let i=0;i<12;i++)b.noteMeetingFailed("Alice",b.pickQmMeeting(west).tile);assert.equal(b.pickQmMeeting(west).side,"west");
});
test("in the east the fixed bank is Falador East, and a failure in the west says nothing about the east",()=>{
 here=new Tile(3185,3436);const b=boss(),first=b.pickQmMeeting(east);b.noteMeetingFailed("Eve",{x:2655,z:3283});assert.equal(b.pickQmMeeting(east).name,first.name);
 b.noteMeetingFailed("Eve",first.tile);assert.equal(b.pickQmMeeting(east).name,"Falador East bank");here=new Tile(2729,3480);
});
test("a bot that waits on the spot is still visited where it stands",()=>{
 const b=boss();b.noteMeetingFailed("Alice",{x:2655,z:3283});assert.equal(b.pickQmMeeting({...west,resupply:{tile:{x:2700,z:3400}}}).inPlace,true);
});
test("when his wait ends he asks once more, for all who are still in a fight, and only once",()=>{
 const b=boss();for(const id of ["a","b"])b.mesh.peers.set(id,{peerId:id,name:id,side:"west",at:clock});
 const s={moment:new Set(["a","b"]),servicedPeers:new Set(["a","b"]),momentUntil:0};
 assert.equal(b.waitForMoment(s),true);for(const id of ["a","b"])b.mesh.peers.get(id).at=clock+60000;clock+=60000;
 s.freeAsk={};s.servicedPeers.add("a");s.servicedPeers.add("b");assert.equal(b.waitForMoment(s),true);assert.equal(s.freeAsk,null);assert.equal(s.servicedPeers.size,0);
 s.freeAsk={};s.servicedPeers.add("a");assert.equal(b.waitForMoment(s),false);assert.equal(s.moment.size,0);
});
test("nobody is left that is only fighting: no last question",()=>{
 const b=boss(),s={moment:new Set(["gone"]),servicedPeers:new Set(),momentUntil:clock-1};assert.equal(b.waitForMoment(s),false);assert.equal(s.momentLast,undefined);
});
// ---- extra time (10.38.19)
const asked=()=>{const b=boss(),s={moment:new Set(["a"]),servicedPeers:new Set(),momentUntil:0,leavingAt:new Map()};b.mesh.peers.set("a",{peerId:"a",name:"a",side:"west",at:clock});
 b.go=(sec,sign)=>{clock+=sec*1000;b.mesh.peers.get("a").at=clock;if(sign)s.leavingAt.set("a",clock);return b.waitForMoment(s);};b.go(0);return [b,s];};
test("on its way out when the last question is answered: thirty seconds more, once a round, with a last question of its own",()=>{
 const [b,s]=asked();assert.equal(b.go(60,true),true);assert.ok(!s.momentExtra);assert.equal(b.go(1,true),true);assert.equal(s.momentExtra,true);assert.equal(s.momentUntil-clock,30000);
 for(let i=0;i<5;i++)assert.equal(b.go(5,true),true);assert.equal(b.go(5,true),true);assert.equal(s.momentLast,true);assert.equal(b.go(1,true),false);
});
test("no sign, or an old one: no extra time; and it ends when the sign is no longer renewed",()=>{
 let [b]=asked();b.go(60);assert.equal(b.go(1),false);[b]=asked();b.go(40,true);b.go(20);assert.equal(b.go(1),false);
 [b]=asked();b.go(60,true);assert.equal(b.go(1,true),true);assert.equal(b.go(15),true);assert.equal(b.go(1),false);
});
test("the bot says so only when it has begun to leave, has health left and he has something for it",()=>{
 const b=boss();b.mode="combat";b.qmBreakWanted=()=>true;const says=(job,mode="combat")=>{b.activeJob=job;b.mode=mode;return b.isLeavingFight();};
 assert.equal(says({qmFoe:null}),false);assert.equal(says({}),false);assert.equal(says({qmFoe:-1}),false);assert.equal(says(null),false);assert.equal(says({qmFoe:0}),true);assert.equal(says({qmLeave:clock}),true);
 assert.equal(says({qmFoe:3},"native_quest"),false);const hp=globalThis.__rs2b0t.Skills.hpFraction;globalThis.__rs2b0t.Skills.hpFraction=()=>0.4;assert.equal(says({qmFoe:3}),false);globalThis.__rs2b0t.Skills.hpFraction=hp;
 b.qmBreakWanted=()=>false;assert.equal(says({qmFoe:3}),false);
});
// ---- giving up on the way to the bank (10.38.19). Each step: [x, result, level, seconds inside the walk, seconds before it]
const tx=await pick("../src/mesh/meshTransfer.js","runMeshTransferJob");
const walk=async steps=>{
 const b={...tx,mesh:{peers:new Map([["q",{}]])},meshTransfer:{role:"receiver",peerId:"q",startedAt:clock,phase:"prep_bank",bankTile:new Tile(2800,3400),isQmBundle:true},isMeshEnabled:()=>true,hasQmPeerMovedOn:no,log(){},
  disembarkShipIfNeeded:no,descendUpperFloorIfNeeded:no,stepTravelToMeet:async()=>{const [x,state="failed",level=0,sec=1]=b.step;clock+=sec*1000;here=new Tile(2700+x,3400,level);return state;},abortMeshTransfer:async r=>{b.reason=r;}};
 let n=0;for(const s of steps){b.step=s;clock+=(s[4]??0)*1000;await b.runMeshTransferJob();n++;if(b.reason)break;}here=new Tile(2729,3480);return b.reason?`${b.reason} after ${n}`:"goes on";
};
const still=(n,...rest)=>Array.from({length:n},()=>[0,...rest]);
test("on the spot: gives up at the twelfth failure, or at the second one when they took three minutes",async()=>{
 assert.equal(await walk(still(14)),"cannot_reach_bank after 12");assert.equal(await walk(still(4,"failed",0,100)),"cannot_reach_bank after 2");assert.equal(await walk([[0,"failed",0,240]]),"goes on");
});
test("progress in between starts the count again: nearer, another floor, or a detour that leads away first",async()=>{
 assert.equal(await walk([...still(11),[8,"in_progress"],...Array.from({length:11},()=>[8])]),"goes on");
 assert.equal(await walk([...still(11,"failed",1),[0,"in_progress",0],...still(11)]),"goes on");
 assert.equal(await walk([...still(11),[-20,"in_progress"],...Array.from({length:11},()=>[-20])]),"goes on");
 assert.equal(await walk([[0,"failed",0,100],[5,"in_progress",0,60],[5,"failed",0,100]]),"goes on");
});
test("in progress without a step, or a few tiles to and fro, is no progress",async()=>{
 assert.equal(await walk(Array.from({length:14},()=>[[0],[0,"in_progress"]]).flat()),"cannot_reach_bank after 23");
 assert.equal(await walk(Array.from({length:14},(_,i)=>[i%2*3])),"cannot_reach_bank after 12");
});
test("a fight or a talk between two failed walks does not count towards the three minutes",async()=>{
 assert.equal(await walk([[0,"failed",0,20],[0,"failed",0,20,200],[0,"failed",0,20,200]]),"goes on");
});
// ---- which bank, fallbacks and the tunnel (10.38.20)
const at=(x,z,side,more={})=>({name:"Alice",side,tile:{x,z,level:0},...more}),CATHERBY=new Tile(2809,3441),stay=new Tile(2729,3480);
const meet=(from,peer,more={})=>{here=from;const b=Object.assign(boss(),{isMountainTunnelOpen:no},more),m=b.pickQmMeeting(peer);here=stay;return [m.side,m.name,b];};
test("the fixed bank only when the best one is closed; the closed one stays closed",()=>{
 const b=boss(),near=at(2612,3100,"west"),far=at(2443,3083,"west");b.noteMeetingFailed("Alice",b.pickQmMeeting(near).tile);assert.match(b.pickQmMeeting(near).name,/Seers/);
 here=new Tile(2443,3083);assert.equal(b.pickQmMeeting(far).name,"Castle Wars bank");here=stay;
});
test("a bot that may use the tunnel comes over when he would need the boat, and never otherwise",()=>{
 const taverley=at(2900,3440,"east",{tunnel:true});
 assert.equal(meet(CATHERBY,taverley)[0],"west");assert.equal(meet(CATHERBY,{...taverley,tunnel:false})[0],"east");
 assert.equal(meet(CATHERBY,{...taverley,tunnel:undefined})[0],"east");
 assert.equal(meet(CATHERBY,taverley,{isMountainTunnelOpen:()=>true})[0],"east"); // he is through as fast, and the bot has no way back to walk
 assert.equal(meet(CATHERBY,taverley,{bestAnyTeleportFor:()=>({kind:"spell"})})[0],"east");
 assert.equal(meet(new Tile(2955,3146),taverley)[0],"east"); // he is on Karamja already
});
test("a bot far from the tunnel stays on its side when it would not be clearly sooner, or when several wait there",()=>{
 assert.equal(meet(new Tile(2655,3283),at(3269,3167,"east",{tunnel:true}))[0],"east");
 const plan=n=>{const m={peerId:"q",peers:new Map()},p={};for(let i=0;i<n;i++){m.peers.set("p"+i,{side:"east"});p["p"+i]=[1];}return {mesh:m,qmSession:{plan:p}};};
 const bot=at(2900,3440,"east",{tunnel:true});assert.equal(meet(CATHERBY,bot,plan(1))[0],"west");assert.equal(meet(CATHERBY,bot,plan(6))[0],"east");
});
test("when the bot did not get to a bank over there, he comes to its side",()=>{
 const p=at(2900,3440,"east",{tunnel:true}),[,,b]=meet(CATHERBY,p);here=CATHERBY;b.noteMeetingFailed("Alice",b.pickQmMeeting(p).tile);assert.equal(b.pickQmMeeting(p).side,"east");here=stay;
});
// ---- by boat
const cannot={qmSession:{plan:{}},mesh:{peerId:"q",peers:new Map(),qmNoCross:{side:"east",until:1e15}}};
test("a bot without the tunnel is weighed by boat, with the way back, and only when it can pay for both ways",()=>{
 const sarim=at(3029,3217,"east",{coins:120}),far=new Tile(2443,3424);
 assert.equal(meet(CATHERBY,sarim)[0],"east"); // one of them has to sail; he does it once, the bot would do it twice
 assert.equal(meet(far,sarim)[0],"east");
 assert.equal(meet(CATHERBY,sarim,cannot)[0],"west");
 for(const coins of [119,0,undefined])assert.equal(meet(CATHERBY,{...sarim,coins},cannot)[0],"east",String(coins));
 assert.equal(meet(CATHERBY,{...sarim,coins:0,combatLevel:77},cannot)[0],"west"); // over the mountain on foot, free
});
test("he could not get over: a bot that can comes to him, near the place where the boat lands",()=>{
 assert.equal(meet(CATHERBY,at(3029,3217,"east",{coins:120}),cannot)[1],"Ardougne South bank");
 assert.equal(meet(CATHERBY,at(2900,3440,"east",{tunnel:true}),cannot)[0],"west");
 const later={...cannot,mesh:{...cannot.mesh,qmNoCross:{side:"east",until:clock}}};
 assert.equal(meet(CATHERBY,at(3029,3217,"east",{coins:120}),later)[0],"east");
});
// ---- Crossing, floor and departure regressions (10.38.21)
const SARIM=at(3029,3217,"east",{coins:120}),stuckBoss=()=>Object.assign(boss(),{isMountainTunnelOpen:no,qmSession:{plan:{}},mesh:{peerId:"q",peers:new Map(),qmNoCross:{side:"east",until:clock+HALF_HOUR}}});
const from=(t,f)=>{here=t;try{return f();}finally{here=stay;}};
test("D3: he can't cross: a held bank on his side is left out, the others stay, for him and for the bot",()=>from(CATHERBY,()=>{
 for(const his of [true,false]){const b=stuckBoss(),first=b.pickQmMeeting(SARIM);b.noteMeetingFailed("Alice",{x:2726,z:3492},his);assert.deepEqual(b.pickQmMeeting(SARIM),first);
  b.noteMeetingFailed("Alice",first.tile,his);const next=b.pickQmMeeting(SARIM);assert.equal(next.side,"west");assert.notDeepEqual(next.tile,first.tile);}
}));
test("D3: every bank held: the bot's side, as before; open again after half an hour",()=>from(CATHERBY,()=>{
 const b=stuckBoss(),first=b.pickQmMeeting(SARIM);for(const k of LIST.filter(k=>k.side==="west"))b.noteMeetingFailed("Alice",k.tile);
 assert.equal(b.pickQmMeeting(SARIM).side,"east");clock+=HALF_HOUR;b.mesh.qmNoCross.until=clock+1;assert.deepEqual(b.pickQmMeeting(SARIM),first);
}));
test("D3: once he got over, nothing of it is left",async()=>{
 const b=stuckBoss();here=new Tile(3029,3217);assert.equal(await b.crossToQmSide(b.qmSession,{side:"east"}),true);here=stay;assert.equal(b.mesh.qmNoCross,null);
});
test("D4: a bank upstairs is held upstairs, not on the floor below, and is free again on arrival",()=>{
 const w={...nav,bankRouteFails:new Map(),log(){}},up=LIST.find(b=>b.key==="gnomeSouth"),t=up.tile;
 for(let i=0;i<3;i++)w.noteBankRoute(up,false);
 assert.equal(w.isBankRouteHeld(t),true);assert.equal(w.isBankRouteHeld(new Tile(t.x+8,t.z,1)),true);assert.equal(w.isBankRouteHeld(new Tile(t.x,t.z,0)),false);
 w.noteBankRoute(up,true);assert.equal(w.bankRouteFails.size,0);
});
const signAfter=(answers)=>{const b=boss(),s=b.qmSession={leavingAt:new Map(),freeAsk:null};for(const a of answers){s.freeAsk={askId:"q1",at:clock,asked:new Set(["a"]),answers:new Map(),answeredAt:new Map()};b.handleQmFree({from:"a",askId:a.askId??"q1",...a},a.world??true);}return s.leavingAt.has("a");};
const YES={free:false,reason:"in_combat",leaving:true},NO={free:false,reason:"in_combat",leaving:false};
test("D5: a later no of a busy bot takes its sign back; free, an old question or another world does not",()=>{
 assert.equal(signAfter([YES]),true);assert.equal(signAfter([YES,NO]),false);assert.equal(signAfter([YES,NO,YES]),true);
 assert.equal(signAfter([YES,{free:true,reason:"",leaving:false}]),true);assert.equal(signAfter([YES,{...NO,askId:"old"}]),true);assert.equal(signAfter([YES,{...NO,world:false}]),true);assert.equal(signAfter([YES,{free:false,reason:"in_combat"}]),true);
});
test("D5: the question with which the bot's minute runs out starts a new one, so it doesn't say no in between",()=>{
 const sent=[],b=Object.assign(boss(),{mode:"combat",activeJob:{type:"combat",qmFoe:7},isAuthorizedQuartermasterSender:()=>true,qmDeferReason:()=>"in_combat",qmBusyReason:()=>"",sendMeshPacket:(k,p)=>sent.push(p.leaving),qmBreakWanted:mesh.qmBreakWanted});
 b.mesh.auditOwed={};for(const wait of [0,59000,1000,1000]){clock+=wait;b.answerQmAskFree({askId:"x",from:"boss"});}
 assert.deepEqual(sent,[true,true,true,true]);
 b.activeJob.qmFoe=null;b.answerQmAskFree({askId:"x",from:"boss"});assert.equal(sent.at(-1),false);
});
