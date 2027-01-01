import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {frame,replay} from "./replay.mjs";
const dir=resolve(process.argv[2] || "../model","src/activities/skills");
const {tryTickGather}=await import(pathToFileURL(resolve(dir,"../../core/tickManipulation/controller.js")));
const source=readFileSync(resolve(dir,"gatheringEconomy.js"),"utf8")
  .replace(/^import .*;$/gm,"").replace("export const gatheringEconomyMethods =", "globalThis.methods =");
const {captureTickPlan}=await import(pathToFileURL(resolve(dir,"../../core/tickManipulation/eligibility.js")));
for(const method of ["Chop down","Lure","Harpoon"]) {
  for(const mode of ["no port","disabled","enabled","peer","missing log","interrupt","low demand","at threshold","already carried"]) {
    test(method+" / "+mode,async()=>{
      const clicks=[];
      const query={name(){return this},action(){return this},withinOf(){return this},
        where(){return this},nearest(){return {interact:a=>clicks.push(a)}}};
      const ctx={tryTickGather,Locs:{query:()=>query},Npcs:{query:()=>query},
        Execution:{delayUntil:()=>{}},Skills:{xp:()=>0},ChatDialog:{canContinue:()=>false},
        invCountById:()=>mode==="already carried"?1:0,invUsed:()=>5,invFull:()=>false,isWithinTile:()=>true,nearbyEntTiles:()=>[],
        toIdSet:()=>new Set(),WHIRLPOOL_IDS:[]};
      vm.runInNewContext(source,ctx);
      const port=replay([frame(0,{log:mode==="missing log"?null:2}),frame(1,{progress:true})]);
      const job={id:method==="Chop down"?1519:method==="Lure"?335:359,qty:mode==="low demand"?49:mode==="enabled"?450:50,tickBulk:true,source:{action:method,treeNames:["Oak"],spotNames:["Fishing spot"]}};
      const bot={...ctx.methods,activeJob:job,settings:{bool:()=>mode!=="disabled",str:()=>"resources",num:()=>50},
        tickGatherPort:mode==="no port"?undefined:port,hasUrgentQmInterrupt:()=>mode==="interrupt",
        ensureTool:()=>true,ensureFishingGear:()=>true,maybeYieldGatherSpotToPeer:()=>mode==="peer"};
      bot.reports=[{need:[{id:job.id,qty:job.qty}]}];
      bot.wantedMap=new Map([[job.id,job.qty]]);
      bot.cachedBankOnly=new Map();
      captureTickPlan(bot,bot.reports,new Map());
      if(method==="Chop down") await bot.doWoodcutting(job);
      else await bot.doFishing(job);
      assert.deepEqual(clicks,["no port","disabled","missing log","low demand","already carried"].includes(mode)?[method]:[]);
      assert.deepEqual(port.writes.map(w=>w[1][3][0]),["enabled","at threshold"].includes(mode)?[method]:[]);
    });
  }
}
