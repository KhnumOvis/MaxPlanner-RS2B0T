// When a bot can be called: not in a fight, a talk or when silent; and one bank look at most is kept for later
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
const empty=()=>[], no=()=>false;let clock=1e12,fight=false,hp=1,options=[];Date.now=()=>clock;
globalThis.__rs2b0t={apiVersion:1,Tile,reader:{},events:{on:()=>no},Trade:{active:no},ChatDialog:{isOpen:()=>options.length>0,options:()=>options,canContinue:no},Shop:{isOpen:no},Game:{tile:()=>new Tile(2655,3283),inCombat:()=>fight,ingame:()=>true},
 Skills:{xp:()=>0,level:()=>40,hpFraction:()=>hp},Locs:{},Npcs:{},Inventory:{items:empty,countById:()=>0,free:()=>28},Equipment:{items:empty,contains:no},Quests:{points:()=>0},Execution:{},Bank:{isOpen:no,items:empty}};
const pick=async(p,k)=>Object.values(await import(p)).find(v=>v?.[k]);
const ms=await pick("../src/mesh/mesh.js","qmDeferReason"),dl=await pick("../src/mesh/quartermaster/qmDelivery.js","leaveFightForQm"),qm=await pick("../src/mesh/quartermaster/meshQuartermaster.js","runOwedAudit");
const bot=(o={})=>({...qm,...ms,mesh:{peerId:"a",peers:new Map([["q",{peerId:"q"}]])},isMeshEnabled:()=>true,isActiveQuartermasterLeader:no,isMidQuestStep:no,hasFareRequest:no,onlineQuartermaster:()=>({qmOwed:o.owed?["a"]:[]}),logs:[],log(m){this.logs.push(m);},isAuthorizedQuartermasterSender:()=>true,sendMeshPacket(){},writeMeshBankCache(){},suspendTaskForQuartermaster(){},hasUrgent:no,...o});
const reset=()=>{fight=false;hp=1;options=[];};
test("a fight is finished first, however long it takes; a delivery under way is not given up for it",()=>{
 reset();const b=bot({owed:true});assert.equal(b.qmDeferReason(),"");fight=true;for(const dt of [0,59999,1,3600000]){clock+=dt;assert.equal(b.qmDeferReason(),"in_combat");assert.equal(b.canAcceptQmSyncReason(),"in_combat");}
 assert.equal(b.canAcceptQmPreempt("t"),false);b.meshTransfer={isQmBundle:true,txId:"t"};assert.equal(b.canAcceptQmPreempt("t"),true);b.meshTransfer=null;
 fight=false;assert.equal(b.qmDeferReason(),"");fight=true;assert.equal(b.qmBusyReason(),""); // still counts as free for work
});
test("a bot in training makes a break when he has something for it, for a minute at a time",()=>{
 reset();fight=true;const b=bot({canHoldForQuartermaster:()=>b.owes});assert.equal(b.qmBreakWanted(),false);
 b.owes=true;assert.equal(b.qmBreakWanted(),true);clock+=59000;assert.equal(b.qmBreakWanted(),true);clock+=1000;assert.equal(b.qmBreakWanted(),false);clock+=299000;assert.equal(b.qmBreakWanted(),false);clock+=1000;assert.equal(b.qmBreakWanted(),true);
 b.activeJob={hunt:{camp:"x"}};assert.equal(b.qmBreakWanted(),false);b.activeJob=null;hp=0.2;assert.equal(b.qmBreakWanted(),false);hp=1;b.owes=false;b.mesh.auditOwed={};assert.equal(b.qmBreakWanted(),true);
});
test("any open dialogue is a bad moment, also one with only a click to go on",()=>{reset();const b=bot();options=["Yes","No"];assert.equal(b.qmDeferReason(),"in_dialogue");options=[""];assert.equal(b.canAcceptQmSyncReason(),"in_dialogue");options=[];assert.equal(b.qmDeferReason(),"");});
test("free only by a present answer that no newer heartbeat contradicts",()=>{
 reset();const b=bot(),at=clock;b.mesh.peers=new Map(["yes","mute","changed","gone","old"].map(id=>[id,{at:clock}]));b.mesh.peers.get("gone").at=clock-45001;b.mesh.peers.get("old").at=clock-45000;
 Object.assign(b.mesh.peers.get("changed"),{qmBusy:"mid_quest",at:clock+1});clock+=0;
 b.qmSession={freeAsk:{answers:new Map([["yes",""],["changed",""],["gone",""],["old",""]]),answeredAt:new Map([["yes",at],["changed",at],["old",at]])}};
 assert.deepEqual(["yes","mute","changed","gone","old","nobody"].map(id=>b.qmPeerBusyReason(id)),["","no_answer","mid_quest","silent","","silent"]);
 b.mesh.peers.get("yes").qmBusy="combat";assert.equal(b.qmPeerBusyReason("yes"),""); // that heartbeat is not newer than the answer
});
test("a bank look at a bad moment is made up for once, unless the bot was there anyway",async()=>{
 reset();const b=bot();fight=true;await b.handleQmSyncBanks({from:"q",name:"Boss",syncId:"s1"},true,clock);assert.equal(b.mesh.pendingBankSync,undefined);assert.equal(b.mesh.auditOwed.pkt.syncId,"s1");
 await b.handleQmSyncBanks({from:"q",name:"Boss",syncId:"s2"},true,clock);assert.equal(b.mesh.auditOwed.pkt.syncId,"s2");
 await b.runOwedAudit();assert.equal(b.mesh.pendingBankSync,undefined);fight=false;await b.runOwedAudit();assert.equal(b.mesh.pendingBankSync,undefined);clock+=3000;await b.runOwedAudit();assert.equal(b.mesh.pendingBankSync.syncId,"s2");assert.equal(b.mesh.auditOwed,null);
 const c=bot();c.mesh.auditOwed={pkt:{from:"q",syncId:"s"},at:clock};c.mesh.bankLookAt=clock+1;await c.runOwedAudit();assert.equal(c.mesh.pendingBankSync,undefined);assert.equal(c.mesh.auditOwed,null);
});
test("a request for the boat fare allows the delivery, not a look into the bank",()=>{
 reset();const b=bot({isMidQuestStep:()=>true,hasFareRequest:()=>true,isResupplySpot:()=>true});assert.equal(b.qmDeferReason(),"");assert.equal(b.canAcceptQmSyncReason(),"mid_quest");
});
test("among monsters that attack by themselves: the present opponent is finished, then the bot goes to its bank and waits there",()=>{
 reset();fight=true;let on=[{index:7,d:2},{index:9,d:1}],near=false,held=0;
 const q=(f=[])=>({where:g=>q([...f,g]),within:()=>q(f),nearest:()=>on.filter(n=>f.every(g=>g(n))).sort((a,b)=>a.d-b.d)[0]??null});
 for(const n of on)Object.assign(n,{valid:()=>true,targetsMe:()=>true,health:5});
 globalThis.__rs2b0t.Npcs.query=()=>q();
 const job={phase:"fight"},b=bot({mode:"pvm_camp",activeJob:job,canHoldForQuartermaster:()=>b.owes,isNearAnyBank:()=>near});
 for(const k of ["leaveFightForQm","breakForQuartermaster","isClearOfFight"])b[k]=dl[k];b.holdForQuartermaster=()=>{held++;return true;};
 assert.equal(b.leaveFightForQm(job),false);assert.equal(job.phase,"fight");
 b.owes=true;assert.equal(b.leaveFightForQm(job),false);on[1].d=3;assert.equal(b.leaveFightForQm(job),false);
 on=[on[0]];assert.equal(b.leaveFightForQm(job),true);assert.equal(job.phase,"bank"); // number 9 is dead, number 7 is left alone
 fight=false;assert.equal(b.breakForQuartermaster(),false);clock+=300000;assert.equal(b.qmBreakWanted(),true); // the walk may take a while
 on[0].targetsMe=()=>false;on[0].name="Giant";job.campKey="hillgiant";assert.equal(b.breakForQuartermaster(),false); // one that may attack is still near
 on=[];assert.equal(b.breakForQuartermaster(),true);assert.equal(held,1);assert.equal(job.qmLeave,0);
 b.activeJob=job;assert.equal(b.breakForQuartermaster(),false);near=true;assert.equal(b.breakForQuartermaster(),true);assert.equal(job.qmLeave,0);
 b.activeJob={qmLeave:1};b.mesh.breakSince=clock;clock+=600000;assert.equal(b.qmBreakWanted(),false);assert.equal(b.activeJob.qmLeave,0); // not for ever
});
test("a free bot on a long walk gets up to three minutes to answer the call, a silent or busy one does not",()=>{
 reset();const b=bot(),sentAt=clock,ping={peerId:"w",sentAt,expiresAt:sentAt+45000};b.mesh.peers=new Map([["w",{at:clock}]]);b.qmSession={freeAsk:{answers:new Map([["w",""]]),answeredAt:new Map([["w",clock]])}};
 const at=(ms,o={})=>{clock=sentAt+ms;Object.assign(b.mesh.peers.get("w"),{at:clock,qmBusy:""},o);return b.isPingWorthWaiting(ping);};
 assert.equal(at(34999),false);assert.equal(at(35000),true);assert.equal(at(40000,{qmBusy:"mid_quest"}),false);assert.equal(at(50000,{at:sentAt}),false);
 ping.expiresAt=sentAt+185000;assert.equal(at(179999),true);assert.equal(at(180000),false);b.qmSession.freeAsk.answers.clear();assert.equal(at(179999),false);
});
test("a call turned down stays turned down; on the way out of a fight the bot waits for the next call instead",async()=>{
 reset();const sent=[],b=bot({getMyName:()=>"a",sendMeshPacket:(t,p)=>sent.push(t+":"+(p.reason??"")),verifyNeededGearAgainstLiveBank:()=>[]});b.hasAuditedBankOnce=true;b.questMap=new Map([["x",1]]);b.meshPublishSupplyDigest=()=>0;
 const ping=(txId,ms=9000)=>b.handleQmPing({from:"q",name:"q",txId,items:[[960,1,"Plank"]],expiresAt:clock+ms},true,clock);
 fight=true;await ping("t1");fight=false;await ping("t1");assert.deepEqual(sent,["QM_DECLINE:busy"]);
 b.activeJob={qmLeave:1};fight=true;await ping("t2");assert.equal(sent.length,1);fight=false;await ping("t2");assert.deepEqual(sent.slice(1),["QM_DECLINE:already_owned"]);
 await ping("t3",-1);await ping("t3");assert.deepEqual(sent.slice(2),["QM_DECLINE:expired"]);
});
test("asked by him during a fight, a bot makes its break at once, whatever happened to the last one",()=>{
 reset();fight=true;const sent=[],b=bot({isLeavingFight:dl.isLeavingFight,canHoldForQuartermaster:()=>clock>=(b.mesh.qmHoldAfter??0),sendMeshPacket:(t,p)=>sent.push([t,p.reason])});
 b.mesh.breakAfter=clock+300000;b.mesh.qmHoldAfter=clock+600000;assert.equal(b.qmBreakWanted(),false);b.answerQmAskFree({askId:"1",from:"q",peers:["a"]});assert.deepEqual(sent,[["QM_FREE","in_combat"]]);assert.equal(b.qmBreakWanted(),true);
});
test("a pickpocket's break: no matter where, unless somebody is after it",()=>{
 reset();let on=[];const q=()=>({where:f=>({within:()=>({nearest:()=>on.find(f)??null})})});globalThis.__rs2b0t.Npcs.query=q;let held=0;
 const b=bot({mode:"thieving",activeJob:{},canHoldForQuartermaster:()=>true,isNearAnyBank:no});for(const k of ["breakForQuartermaster","isClearOfFight"])b[k]=dl[k];b.holdForQuartermaster=()=>{held++;return true;};
 on=[{name:"Guard",valid:()=>true,targetsMe:()=>true}];assert.equal(b.breakForQuartermaster(),false);on=[{name:"Guard",valid:()=>true,targetsMe:no}];assert.equal(b.breakForQuartermaster(),true);assert.equal(held,1);
 fight=true;b.activeJob={};assert.equal(b.breakForQuartermaster(),false);
});
