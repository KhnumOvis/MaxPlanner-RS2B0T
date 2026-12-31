// The two gnome pipes, simulated in game ticks with the server's rules (gnome_course.rs2): a lock of 13 ticks for everybody, no
// line, a refused try walks up to the pipe and says so, which the client passes on once. Nobody sees a pipe that is in use. Several of our bots, strangers, restarts (C5)
import assert from "node:assert/strict";
import test from "node:test";
class Tile { constructor(x,z,level=0){Object.assign(this,{x,z,level});} }
const TICK=600;let tick=0,me=null,W=null;Date.now=()=>1e12+tick*TICK;
const loc=(id,x)=>({id,tile:()=>new Tile(x,3431),name:"Obstacle pipe",interact:async(op)=>{assert.equal(op,"Squeeze-through");me.clicks++;me.walk={x,z:3430,then:"pipe"};return true;}});
const LOCS=[loc(154,2484),loc(4058,2487)];
const q=(list)=>{const mk=(fs)=>({where:(f)=>mk([...fs,f]),nearest:()=>list().find((e)=>fs.every((f)=>f(e)))??null});return mk([]);};
// Every wait gives the turn back to the simulation, one tick at a time
const nextTick=()=>new Promise((res)=>{me.resume=res;W.parked();});
globalThis.__rs2b0t={apiVersion:1,Tile,reader:{},events:{on:()=>()=>0},Trade:{},ChatDialog:{isOpen:()=>false},Shop:{},Game:{tile:()=>new Tile(me.x,me.z),animating:()=>!!me.inPipe,ingame:()=>true},Skills:{xp:()=>me.xp,level:()=>20},Npcs:{},
 Players:{query:()=>q(()=>W.all.filter((p)=>p!==me).map((p)=>({tile:()=>new Tile(p.x,p.z)})))},Locs:{query:()=>q(()=>LOCS.filter((l)=>!W.all.some((p)=>p.inPipe?.lane===(l.id===154?0:1))))},Inventory:{items:()=>[]},Equipment:{items:()=>[]},Quests:{},Bank:{},
 Traversal:{walkResilient:async(d)=>{while(me.x!==d.x||me.z!==d.z){me.x+=Math.sign(d.x-me.x);me.z+=Math.sign(d.z-me.z);await nextTick();}return true;}},Reachability:{canReach:()=>true},Execution:{delayTicks:async(n)=>{for(let i=0;i<n;i++)await nextTick();},delayUntil:async(f,ms)=>{const end=tick+Math.ceil(ms/TICK);while(!f()&&tick<end)await nextTick();return !!f();}}};
const {agilityMethods:ag}=await import("../src/activities/skills/agility.js");
const {sharedSiteMethods:ss}=await import("../src/mesh/sharedSites.js");
const {meshMethods:mm}=await import("../src/mesh/mesh.js").then(m=>({meshMethods:Object.values(m).find(v=>v?.meshClaimSpot)}));
const GONE_TICKS=75; // a bot that crashes is still counted for 45 seconds; claims arrive with the next tick
function world({bots=1,strangers=0,mesh=true,lapTicks=45,starts=()=>0}){
 const lock=[0,0],all=[];
 for(let i=0;i<bots;i++){const m={id:"b"+String(i).padStart(2,"0"),x:2484+i%4,z:3428,xp:0,clicks:0,own:true,at:starts(i),laps:0,skips:0,waits:[],on:true};
  m.job={fails:0};m.mode="agility";m.peer={peerId:m.id,spotKey:null,spotClaimedAt:0};
  m.bot={...ag,sharedSiteRank:ss.sharedSiteRank,agility:{laps:0},activeJob:m.job,log(){},isMeshEnabled:()=>mesh,mesh:{peerId:m.id,lastSpotKey:null,spotClaimedAt:0},
   meshPeersAtSpot:(k)=>all.filter(p=>p.own&&p!==m&&!(p.gone&&tick-p.gone>GONE_TICKS)&&p.peer.spotKey===k).map(p=>p.peer),meshPeerCountAtSpot(k){return this.meshPeersAtSpot(k).length;},
   meshClaimSpot(k,since=0){if(!mesh||(k===this.mesh.lastSpotKey&&k!==null))return;this.mesh.lastSpotKey=k;this.mesh.spotClaimedAt=k?since||Date.now():0;const was={spotKey:k,spotClaimedAt:this.mesh.spotClaimedAt};W.later.push(()=>Object.assign(m.peer,was));}};
  all.push(m);}
 for(let i=0;i<strangers;i++)all.push({id:"s"+i,x:2484+(i%2)*3,z:3430,xp:0,clicks:0,own:false,at:0,on:true,laps:0,lane:i%2});
 W={all,lock,later:[],order:[],maxTries:0,parked:()=>0};
 return W;
}
const enter=(p,lane)=>{const open=tick>W.lock[lane];if(!open){if(p.own&&!p.told){p.told=true;p.bot.hearPipeBusy("The pipe is being used");}return false;}W.lock[lane]=tick+12;p.inPipe={until:tick+8,lane};p.x=2484+lane*3;p.z=3430;p.inPipe.at=tick+3;W.order.push(p.id);return true;};
async function run(w,ticks,{lap=45}={}){
 for(;ticks-->0;tick++){
  for(const f of w.later.splice(0))f();
  let tries=[0,0];
  // the server goes through the players in a fixed order; strangers come first here, the worst case for us
  for(const p of [...w.all].sort((a,b)=>a.own-b.own)){
   if(p.gone)continue;
   if(p.inPipe){if(p.own&&w.breaks>0&&tick>=p.inPipe.at-1){w.breaks--;p.inPipe=null;p.z=3430;continue;}if(tick>=p.inPipe.at)p.z=3431;if(tick>=p.inPipe.until){p.xp+=46.5;p.z=3437;p.inPipe=null;p.laps++;p.at=tick+lap;p.done=true;}continue;}
   if(p.at>tick)continue;
   if(p.done){p.done=false;p.x=2484+(p.id.charCodeAt(1)%4);p.z=p.own?3428:3430;if(p.own)p.arrived=tick;}
   if(!p.own){enter(p,p.lane);continue;}
   if(p.walk){const d=Math.max(Math.abs(p.walk.x-p.x),Math.abs(p.walk.z-p.z));if(d>2){p.x+=Math.sign(p.walk.x-p.x)*Math.min(2,Math.abs(p.walk.x-p.x));p.z+=Math.sign(p.walk.z-p.z)*Math.min(2,Math.abs(p.walk.z-p.z));}else{p.x=p.walk.x;p.z=p.walk.z;const lane=p.x===2484?0:1;p.walk=null;tries[lane]++;enter(p,lane);}}
  }
  w.maxTries=Math.max(w.maxTries,...tries);
  for(const p of w.all.filter(b=>b.own&&!b.gone)){
   if(p.at>tick&&!p.resume)continue;
   me=p;
   await new Promise((res)=>{w.parked=res;
    if(p.resume){const go=p.resume;p.resume=null;go();return;}
    if(p.busy)return res();
    p.arrived??=tick;p.busy=true;p.startAt??=tick;
    p.bot.takeGnomePipe(p.job).then(()=>{p.busy=false;if(p.job.pipeSkip){p.job.pipeSkip=false;p.skips++;p.at=tick+lap;p.done=true;}w.parked();}).catch((e)=>{console.log("THROW",e.stack);process.exit(1);});});
  }
 }
}
const own=(w)=>w.all.filter(p=>p.own);
test("alone: in at once, one click, one lap, nothing skipped",async()=>{
 for(const mesh of [true,false]){const w=world({mesh});await run(w,14);const p=own(w)[0];assert.equal(p.laps,1);assert.equal(p.clicks,1);assert.equal(p.bot.agility.laps,1);assert.equal(p.job.fails,0);}
});
test("two at once use both pipes, a third one waits its turn, nobody crowds",async()=>{
 let w=world({bots:2});await run(w,14);assert.deepEqual(own(w).map(p=>p.laps),[1,1]);
 w=world({bots:3});await run(w,30);assert.deepEqual(own(w).map(p=>p.laps),[1,1,1]);assert.equal(w.maxTries,1);assert.ok(own(w).every(p=>p.job.fails===0));
});
test("a refusal is no progress and no failed try, and the lap is not counted",async()=>{
 const w=world({});w.lock[0]=w.lock[1]=tick+20;await run(w,12);const p=own(w)[0];assert.ok(p.clicks>=3);assert.equal(p.bot.agility.laps,0);assert.equal(p.job.fails,0);await run(w,25);assert.equal(p.laps,1);
});
test("one pipe held by a stranger: the other one is used",async()=>{
 const w=world({strangers:1});w.all.find(p=>!p.own).lane=0;await run(w,300,{lap:0});assert.equal(own(w)[0].skips,0);assert.ok(own(w)[0].laps>=8,String(own(w)[0].laps));
});
test("strangers at both pipes who never stop and always come first: skipped after half a minute, never stuck",async()=>{
 const w=world({strangers:6,bots:3});await run(w,600,{lap:0});for(const p of own(w)){assert.ok(p.skips>=5,JSON.stringify([p.laps,p.skips]));assert.equal(p.job.fails,0);}
});
test("busy strangers with a lap to run in between: our bots still get through",async()=>{
 const w=world({strangers:4,bots:4});await run(w,1500);for(const p of own(w))assert.ok(p.laps>=10,JSON.stringify([p.id,p.laps,p.skips]));
});
test("29 of our own: one per pipe tries, everybody gets turns, and whoever skipped goes first",async()=>{
 const w=world({bots:29,starts:(i)=>tick+i});await run(w,3000);const laps=own(w).map(p=>p.laps);
 assert.ok(w.maxTries<=2);assert.ok(Math.min(...laps)>=8,laps.join());assert.ok(Math.max(...laps)-Math.min(...laps)<=12,laps.join());assert.ok(laps.reduce((a,b)=>a+b)>=0.85*2*3000/13,String(laps.reduce((a,b)=>a+b)));
});
test("a bot that crashes in front holds up nobody for longer than the half minute, and not at all when a pipe is free",async()=>{
 let w=world({bots:2});await run(w,2);own(w)[0].gone=tick;await run(w,20);assert.equal(own(w)[1].laps,1);
 w=world({bots:6});await run(w,2);for(const p of own(w).slice(0,2))p.gone=tick;await run(w,400);for(const p of own(w).slice(2))assert.ok(p.laps>=3&&p.skips<=2,JSON.stringify([p.laps,p.skips]));
});
test("the place in line: arrival, and ten minutes earlier after a skip",()=>{
 const sent=[];const m={...mm,isMeshEnabled:()=>true,mesh:{peerId:"a",lastSpotKey:null},buildMeshPresence:()=>({}),writeSelfToMeshStorage(){},sendMeshPacket:(t,p)=>sent.push(p.peer.spotClaimedAt)};
 m.meshClaimSpot("gnome_pipe:0",123);m.meshClaimSpot(null);m.meshClaimSpot("x");assert.deepEqual(sent,[123,0,Date.now()]);
 m.mode="agility";m.sharedSiteKey=()=>null;m.activeJob={pipeLane:1};assert.equal(m.currentMeshSpotKey(),"gnome_pipe:1");m.activeJob={pipeLane:null};assert.equal(m.currentMeshSpotKey(),null);
});
test("a place in line does not live on into the next lap",async()=>{
 const claims=[];const b={...ag,agility:{laps:0},settings:{},log(){},focus:null,isMeshEnabled:()=>true,meshClaimSpot:(k)=>claims.push(k)};const job={fails:0,pipeSince:5,pipeLane:1};me={x:2474,z:3437,xp:0};
 const real=ag.detectGnomeStage;await b.runGnomeAgility(job,false).catch(()=>0);assert.equal(job.pipeSince,0);assert.equal(job.pipeLane,null);assert.deepEqual(claims,[null]);
});
const broken=(times,o={})=>{const w=world({bots:1,...o});w.breaks=times;return w;};
test("a try that breaks off keeps the clock running: again at once, and round the pipe after half a minute, never a reset",async()=>{
 let w=broken(1);await run(w,40);let p=own(w)[0];assert.equal(p.laps,1);assert.equal(p.skips,0);assert.equal(p.job.fails,0);assert.equal(p.bot.agility.laps,1);
 w=broken(1e9);await run(w,150,{lap:0});p=own(w)[0];assert.equal(p.laps,0);assert.ok(p.skips>=2,String(p.skips));assert.equal(p.job.fails,0);
});
