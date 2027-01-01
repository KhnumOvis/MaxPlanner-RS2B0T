import {simulate,frame,replay} from "./replay.mjs";
import {tryTickGather} from "./src/core/tickManipulation/controller.js";
console.log(process.version,process.platform,process.arch);
for(const method of ["Chop down","Lure","Harpoon"])
  for(const delays of [[0],[1],[2],[0,1,2,0],[4]])
    console.log(JSON.stringify(simulate(method,delays)));

function actor(enabled){
  const job={training:true,source:{}};
  const port=replay([frame(0),frame(1,{newAnim:1248}),frame(2),frame(3,{progress:true})]);
  return {activeJob:job,tickGatherPort:port,settings:{bool:()=>enabled,str:()=>"training"},hasUrgentQmInterrupt:()=>false};
}
for(const n of [1,30]) for(const enabled of [false,true]){
  const bots=Array.from({length:n},()=>actor(enabled)), samples=[];
  const rounds=Math.ceil(30000/n);
  let count=0;
  for(let repeat=0;repeat<9;repeat++){
    const start=performance.now();
    for(let i=0;i<rounds;i++) for(const b of bots){
      count+=Number(await tryTickGather(b,b.activeJob,{},"Chop down"));
      b.tickGatherPort.writes.length=0;
    }
    if(repeat>=2) samples.push((performance.now()-start)*1000/rounds);
  }
  if(count!==Number(enabled)*9*rounds*n) throw Error("unexpected path");
  samples.sort((a,b)=>a-b);
  console.log({bots:n,enabled,medianUsPerGroup:+samples[3].toFixed(3)});
}
