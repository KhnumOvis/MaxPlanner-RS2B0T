// From project root. CONTENT_ROOT points to an extracted rev289 Content tree.
// Walk quest definitions and named local functions, following shared named imports.
import ts from "typescript";
import {readFileSync,writeFileSync,readdirSync} from "node:fs";
import {join,dirname,normalize} from "node:path";
import assert from "node:assert/strict";
const read=p=>readFileSync(p,"utf8"), root=process.env.CONTENT_ROOT, out="docs/phase-a/";
assert.ok(root,"Set CONTENT_ROOT");
globalThis.__rs2b0t={apiVersion:1,Tile:class {constructor(x,z,level=0){Object.assign(this,{x,z,level})}},reader:{},events:{on:()=>()=>{}}};
const {QUEST_CATALOG:C,questStylePlan}=await import("../src/data/quests.js");
const {QUEST_ORDER:order}=await import("../src/data/questOrder.js");
await import("../src/activities/quests/nativeQuests.js");
const names=new Map(read(join(root,"pack/obj.pack")).trim().split(/\r?\n/).map(l=>l.split("=")));
const notes=new Map(read(out+"quest-checkpoints.tsv").trim().split("\n").map(l=>{const [id,...data]=l.split("\t");return [id,data]}));
const registry=read("src/quests/registry.js");
const funcs=new Map(),imports=new Map(),calls=[],matrix=[],md=[],targets=new Set();
for(const path of readdirSync("src/quests").filter(p=>p.endsWith(".js"))){
 const f=ts.createSourceFile(path,read("src/quests/"+path),ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
 for(const st of f.statements){
  if(ts.isImportDeclaration(st)){
   const b=st.importClause?.namedBindings;
   if(b&&ts.isNamedImports(b))for(const x of b.elements)
     imports.set(path+":"+x.name.text,normalize(join(dirname(path),st.moduleSpecifier.text))+":"+(x.propertyName??x.name).text);
  }
  if(ts.isFunctionDeclaration(st))funcs.set(path+":"+st.name.text,st);
  if(ts.isVariableStatement(st))for(const d of st.declarationList.declarations)funcs.set(path+":"+d.name.getText(),d);
 }
}
const clean=x=>x.replace(/\/\/[^\n]*/g," ").replace(/\s+/g," ").trim();
const line=n=>n.getSourceFile().getLineAndCharacterOfPosition(n.getStart()).line+1;
const checkpoints=["questPrepCombatAtBank","ensureQuestLoadout","questFightAndLoot","questSafespotFight","sustainQuestHp","questSetProgress","questProgress","questPartnerTrade","withdrawFood","safeWithdrawById","pickBowKit","wearBowKit","equipGearList","questProtect","startResupplyWait","questLootGroundItems"];
function evidence(id,key){
 const visited=new Set(), rows=[];
 function visit(k){
  if(!funcs.has(k)||visited.has(k))return;
  visited.add(k);
  const node=funcs.get(k),file=node.getSourceFile().fileName;
  function walk(n){
   let kind="",details="",min="";
   if(ts.isIfStatement(n)&&/foodInPack|foodCount/.test(n.expression.getText())){
    kind="food condition";details=n.expression.getText();
   }else if(ts.isBinaryExpression(n)&&n.operatorToken.kind===ts.SyntaxKind.EqualsToken&&n.left.getText()==="job.stage"){
    kind="stage";details=n.right.getText();
   }else if(ts.isReturnStatement(n)&&n.expression&&/^["'](abort_|complete)/.test(n.expression.getText())){
    kind="exit";details=n.expression.getText();
   }else if(ts.isCallExpression(n)){
    const name=n.expression.getText().split(".").at(-1);
    if(checkpoints.includes(name)||/^(?:\w+)(?:Pack|Fight|Combat|Needs|Kit|Bank|Supplies|Gear|Repack|Restock|Resupply|Escape|TeleportOut)$/.test(name)||/["']Attack["']/.test(n.getText())&&name==="interactAny"){
      kind=name; details=n.getText();
      if(kind==="questPrepCombatAtBank"){
       const opts=n.arguments[1];
       const prop=opts?.properties?.find(x=>x.name?.getText()==="minFood");
       min=prop?prop.initializer?.getText()??"minFood":opts&&ts.isObjectLiteralExpression(opts)&&!opts.properties.some(ts.isSpreadAssignment)?"0 (default)":"inspect";
       targets.add(file+":"+line(n));
      }
    }
   }
   if(kind)rows.push([id,file,line(n),k.split(":")[1],kind,clean(details),min]);
   if(ts.isIdentifier(n)&&n!==node.name&&!(ts.isPropertyAccessExpression(n.parent)&&n.parent.name===n)){
    const dep=file+":"+n.text,ref=imports.get(dep)??dep;
    if(!/^(helpers|safespot|registry)\.js:/.test(ref)&&!ref.endsWith("_QUEST"))visit(ref);
   }
   ts.forEachChild(n,walk);
  }
  walk(node);
 }
 visit(key);
 return rows.sort((a,b)=>a[1].localeCompare(b[1])||a[2]-b[2]);
}
const fmt=s=>String(s).replaceAll("|","&#124;").replaceAll("\n"," ");
const csv=(name,rows)=>writeFileSync(out+name,rows.map(row=>row.map(v=>'"'+String(v??"").replaceAll('"','""')+'"').join(",")).join("\n")+"\n");
md.push("# Quest supply review · "+JSON.parse(read("package.json")).version,"","Read the checkpoints as review instructions. Catalog values are planner policy. Combat levels, suggested food, safety margins and manually suggested precautions are not server-enforced requirements. The server reference for each quest is under scripts/quests in Content a922d42. The journal identifies progression. Map, NPC and area scripts can add constraints outside it.","",
"**Using the matrix.** For each checkpoint read the journal and confirm the expected inventory, worn slots and location before starting the next leg. Reconcile bank, equipment, carried supplies and pending transactions on restart. Count delivered items only once. Where possible resupply at the last reachable bank before the listed transition. Preserve unique quest items and reacquire them through the quest. Check tradeability before routing ordinary shortages to the QM. If the route, escape or remaining minimum is unknown, flag it for verification before entry. Do not force a bank trip out of a committed encounter.","",
"Content-evidence.csv lists journal branches and inventory or skill operations from quest folders. A check can be optional, a reward, or part of a different branch. Verify its context before treating it as a requirement. Stage-evidence.csv indexes assignments, transitions, packing, equipment, combat and exit calls with the enclosing function and line. It is a static call inventory, not an execution trace. Shared helpers can appear under more than one quest. Indirect calls and runtime values require inspection. Missing entries never imply a safe zero. All listed requirements are preflight targets unless the handler explicitly enforces them.","");
const server=[["Quest ID","Relative to scripts/quests","Line","Type","Observed condition or operation"]];
for(const [id,qp,why] of order){
 const q=C.find(c=>c.aioId===id),[folder,kind,note]=notes.get(id);
 const varname=registry.match(new RegExp("^  "+id+": (\\w+)","m"))[1];
 const rootKey=[...funcs.keys()].find(k=>k.endsWith(":"+varname));
 assert.ok(rootKey,id);
 const rows=evidence(id,rootKey);
 calls.push(...rows);
 const folderPath="quest_"+folder+"/scripts";
 const journals=readdirSync(join(root,"scripts/quests",folderPath),{recursive:true}).filter(f=>/journal.*\.rs2$/.test(f)&&read(join(root,"scripts/quests",folderPath,f)).includes("questlist:"));
 const reference=folderPath+"/"+(journals[0]??"");
 assert.ok(journals.length,id);
 const dir=join(root,"scripts/quests",folderPath);
 for(const f of readdirSync(dir,{recursive:true}).filter(f=>f.endsWith(".rs2")).sort()){
  read(join(dir,f)).split(/\r?\n/).forEach((raw,i)=>{
   const code=raw.split("//")[0].split('"')[0].trim();
   const emit=(type,expr)=>server.push([id,folderPath+"/"+f,i+1,type,expr]);
   if(journals.includes(f)&&/^(?:\}?\s*else\s+)?(?:if|switch_\w+|case)\b/.test(code))emit("journal branch",code.split("{")[0]);
   for(const match of code.matchAll(/\b(?:inv_total|inv_getobj|inv_del|inv_add|inv_freespace|stat|stat_base)\([^()]*\)(?:\s*(?:>=|<=|>|<|=|!)\s*\d+)?/g))emit("operation",match[0]);
  });
 }
 const risk={N:"Noncombat",H:"Travel hazards",F:"Combat or combat branch"}[kind];
 const gate=[...(q.prereqQuests??[]),q.questPoints?q.questPoints+" QP":"",...Object.entries(q.skills??{}).map(([s,v])=>s+" "+v)].filter(Boolean).join(", ")||"None listed";
 const items=(q.items??[]).map(i=>i.qty+" × "+(i.anyOf??[i.id]).map(v=>(names.get(String(v))??"item")+" ("+v+")").join(" / ")).join(", ")||"No catalog items";
 const protection=["combat "+(q.combat??"—"),"food "+(q.food??"—"),"coins "+(q.coins??"—"),q.gear===false?"standard gear waived":"",q.combatSafe?"safe "+q.combatSafe:"",q.combatNoEscape?"no escape "+q.combatNoEscape:"",...["magic","ranged"].map(s=>questStylePlan(q,s)).filter(Boolean).map(t=>t.style+" "+t.level+", "+t.shots+" shots")].filter(Boolean).join(" · ");
 const fights=(q.fights??[]).join(", ");
 const prep=rows.filter(r=>r[4]==="questPrepCombatAtBank");
 const mins=prep.map(r=>r[1]+":"+r[2]+" → "+r[6]).join(" · ")||"No shared combat prep call traced";
 const stages=rows.filter(r=>r[4]==="stage").map(r=>r[5].replaceAll('"',""));
 const src=rootKey.split(":")[0]+":"+line(funcs.get(rootKey));
 matrix.push([id,q.name,risk,gate,items,protection,fights,mins,note,src,reference,stages.length]);
 md.push("## "+matrix.length+". "+q.name+" · "+risk,"",note,"","- Entry · "+gate,"- Planner · "+protection,"- Pack · "+items,
 ...(fights?["- Catalog fights · "+fights]:[]),"- Minimum food at shared prep · "+mins,
 "- Evidence · `src/quests/"+src+"` and `"+reference+"`","- Stage labels in source order · "+([...new Set(stages)].map(fmt).join(", ")||"See handler and journal"),"");
}
assert.equal(matrix.length,C.length);
assert.equal(matrix.length,notes.size);
csv("Content-evidence.csv",server);
csv("Quest-matrix.csv",[["Quest ID","Name","Encounter","Planner entry","Catalog items and substitutes","Planner limits","Catalog fights","Food checks","Checkpoint review","Handler","Content journal","Stage assignments"],...matrix]);
csv("Stage-evidence.csv",[["Quest ID","File","Line","Function","Event","Expression","minFood"],...calls]);
writeFileSync(out+"Quest-matrix.md",md.join("\n")+"\n");
console.log({quests:matrix.length,events:calls.length,preps:targets.size,stageAssignments:calls.filter(r=>r[4]==="stage").length,missing:matrix.filter(r=>r[10].endsWith("/")).map(r=>r[0])});
