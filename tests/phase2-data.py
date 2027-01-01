#!/usr/bin/env python3
"""Checks every item source of the bot against the server data.
usage: python3 -I phase2-data.py DUMP.json   (DUMP from phase2-dump.mjs)"""
import json,re,sys,pickle,glob,collections
C='/home/claude/ref/full/C'
cfg,pl,bl=pickle.load(open('/home/claude/ref/q.pkl','rb'))
D=json.load(open(sys.argv[1]));W=D['world']
bad=[];n=collections.Counter()
def err(kind,msg): bad.append((kind,msg))
def ok(kind,cond,msg):
    n[kind]+=1
    if not cond: err(kind,msg)
# ---- configs in full, _unpack only as a fallback
def load(ext):
    out={}
    files=sorted(glob.glob(f'{C}/scripts/**/*.{ext}',recursive=True),key=lambda f:('_unpack' not in f, f))
    for f in files:                       # later (real) files override
        cur=None
        for l in open(f,errors='replace'):
            l=l.strip()
            if l.startswith('['): cur={'_file':f,'param':{},'stock':[]};out[l[1:-1]]=cur
            elif cur is not None and '=' in l and not l.startswith('//'):
                a,b=l.split('=',1)
                if a=='param':
                    k,v=b.split(',',1);cur['param'][k]=v
                elif re.fullmatch(r'stock\d+',a): cur['stock'].append(b.split(','))
                else: cur[a]=b
    return out
OBJ=load('obj');NPC=load('npc');INV=load('inv');LOC=load('loc')
objname={int(k):v for k,v in cfg['obj'][0].items()};objid={v:k for k,v in objname.items()}
npcname={int(k):v for k,v in cfg['npc'][0].items()};locname={int(k):v for k,v in cfg['loc'][0].items()}
def oname(i):
    d=objname.get(int(i));o=OBJ.get(d,{})
    if 'certlink' in o: o=OBJ.get(o['certlink'],o)
    return o.get('name') or (d or '?').replace('_',' ').capitalize()
def nname(dbg): return NPC.get(dbg,{}).get('name') or ''
def lname(dbg): return LOC.get(dbg,{}).get('name') or ''
npcs=[(x,z,l,npcname.get(int(i),'?')) for x,z,l,i,_ in pl['npc']]
objs=[(x,z,l,int(i),r) for x,z,l,i,r in pl['obj']]
locs=[(x,z,l,locname.get(int(i),'?'),int(i)) for x,z,l,i,_ in pl['loc']]
def d(t,x,z,l): return 999 if (t.get('level') or 0)!=l else max(abs(t['x']-x),abs(t['z']-z))
def near_npc(name,t,r): return sorted([(d(t,x,z,l),dbg,(x,z,l)) for x,z,l,dbg in npcs if nname(dbg).lower()==name.lower() and d(t,x,z,l)<=r])
# script-opened shops: npc -> (inv, sell, delta)
SCRIPT={}
for f in glob.glob(f'{C}/scripts/**/*.rs2',recursive=True):
    cur=None
    for l in open(f,errors='replace'):
        m=re.match(r'\[(op|ap)npc\d,(\w+)\]',l)
        if l.startswith('['): cur=m[2] if m else None
        m=re.search(r'~openshop\((\w+), *(\d+), *(\d+), *(\d+)',l)
        if m and cur: SCRIPT.setdefault(cur,[]).append((m[1],int(m[3]),int(m[4])))
# rommik/dommik open by map_members; prefer the members inventory
def shops(dbg):
    p=NPC.get(dbg,{}).get('param',{})
    out=[]
    if 'owned_shop' in p: out.append((p['owned_shop'],int(p.get('shop_sell_multiplier',1000)),int(p.get('shop_delta',10))))
    return out+SCRIPT.get(dbg,[])
def price(item,sell,delta,bought): return max(1,int(max(100,sell-max(-5000,min(1000,-bought*delta)))*int(OBJ[item].get('cost',1))/1000))
W_ROW=[]
def check_shop(kind,where,npc,t,item_ids,name,approx=None,stackable=None,dialog=False,gate=None):
    hits=near_npc(npc,t,6)
    ok(kind,hits,f'{where}: no "{npc}" within 6 of {t["x"]},{t["z"]},{t.get("level",0)}; nearest {near_npc(npc,t,60)[:2]}')
    if not hits: return
    ops=NPC[hits[0][1]]
    if dialog:
        ok(kind,any(v.lower().startswith('talk') for k,v in ops.items() if k.startswith('op') and isinstance(v,str)),f'{where}: {npc} has no Talk-to');return
    ok(kind,any(v=='Trade' for k,v in ops.items() if isinstance(v,str)) or SCRIPT.get(hits[0][1]),f'{where}: {npc} has no Trade op')
    sh=[s for h in hits for s in shops(h[1])]
    ok(kind,sh,f'{where}: {npc} ({hits[0][1]}) has no shop inventory');
    if not sh: return
    for i in item_ids:
        rows=[(s,st) for s in sh for st in INV[s[0]]['stock'] if st[0]==objname[int(i)]]
        ok(kind,rows and int(rows[0][1][1])>0,f'{where}: {npc} stocks {rows[0][1] if rows else "no"} {objname[int(i)]}')
        if not rows: continue
        s,st=rows[0];o=objname[int(i)]
        ok(kind,name.lower()==oname(i).lower(),f'{where}: named "{name}", server "{oname(i)}"')
        first=[x[0] for x in INV[s[0]]['stock'] if (OBJ.get(x[0],{}).get('name') or '').lower()==oname(i).lower()]
        ok('dupname',first[:1]==[o],f'{where}: {s[0]} lists {first} under one name; buying by name always takes {first[:1]}')
        if approx is not None:
            p1=price(o,s[1],s[2],0);p2=price(o,s[1],s[2],min(int(st[1]),10)-1)
            ok('price',approx>=p1*0.9,f'{where}: approx {approx} below server price {p1} (10th: {p2}, stock {st[1]})')
            W_ROW.append((where,approx,p1,p2,int(st[1])))
        if stackable is not None:
            ok(kind,stackable==(OBJ[o].get('stackable')=='yes'),f'{where}: stackable flag {stackable}, server {OBJ[o].get("stackable")}')
for i,l in W['SHOP_OPTIONS'].items():
    for s in l:
        w=f'SHOP {i} {oname(i)} @ {s["npc"]}'
        if s.get('buyViaDialog'): check_shop('shop',w,s['npc'],s['tile'],[],'',dialog=True);ok('shop',s['shopItem'].lower()==oname(i).lower(),f'{w}: named {s["shopItem"]}, server {oname(i)}')
        elif s.get('shopItemIds'):
            check_shop('shop',w,s['npc'],s['tile'],[2028],s['shopItem'],s['approxCost'],s['stackable'])
        else: check_shop('shop',w,s['npc'],s['tile'],[i],s['shopItem'],s['approxCost'],s['stackable'])
name2id=collections.defaultdict(list)
for i in objname:
    if 'certlink' not in OBJ.get(objname[i],{}): name2id[oname(i).lower()].append(i)
for kind,vs in list(W['TOOL_VENDORS'].items())+[('fishing',W['FISHING_VENDORS'])]:
    for v in vs:
        for s in v['stocks']:
            ids=[j for j in name2id[s.lower()]]
            hits=near_npc(v['npc'],v['tile'],6);have={st[0] for h in hits for sh in shops(h[1]) for st in INV[sh[0]]['stock'] if int(st[1])>0}
            ok('vendor',any(objname[j] in have for j in ids),f'{kind} vendor {v["npc"]}: {s} not stocked')
for kind,ts in W['TOOL_TIER_CATALOG'].items():
    for t in ts:
        o=OBJ[objname[t['id']]];ok('tooltier',oname(t['id'])==t['name'],f'{t["name"]}: id {t["id"]} is {oname(t["id"])}')
        lv=[v for k,v in o['param'].items() if 'levelrequire' in k];ok('tooltier',not lv or int(lv[0])==t['atk'],f'{t["name"]}: attack {t["atk"]} vs server {lv}')
        if t['shopCost']:
            ps=[]
            for v in W['TOOL_VENDORS'][kind]:
                if t['name'] in v['stocks']:
                    for h in near_npc(v['npc'],v['tile'],6):
                        for s in shops(h[1]):
                            if any(st[0]==objname[t['id']] for st in INV[s[0]]['stock']): ps.append((v['npc'],price(objname[t['id']],s[1],s[2],0)))
            ok('price',ps and max(p for _,p in ps)<=t['shopCost'],f'{t["name"]}: shopCost {t["shopCost"]} vs {ps}')
for k,i in W['FISHING_GEAR_IDS'].items(): ok('gearid',oname(i).lower()==k,f'{k}: {i} is {oname(i)}')
# ---- ground spawns
for i,l in W['FREE_GROUND_SPAWNS'].items():
    for s in l:
        t=s['tile'];hit=[o for o in objs if o[3]==int(i) and d(t,*o[:3])==0]
        ok('spawn',hit,f'SPAWN {i} {s["name"]} {t}: nothing there; near: {[o for o in objs if o[3]==int(i) and d(t,*o[:3])<30][:3]}')
        ok('spawn',s['name'].lower()==oname(i).lower(),f'SPAWN {i}: named {s["name"]}, server {oname(i)}')
# ---- gathering
LV={};
for i,s in W['GATHER_SOURCES'].items():
    spots=(s.get('altSpots') or [])+[s]
    out=int(s.get('rawId') or i)
    for sp in spots:
        t=sp.get('tile') or sp['flaxTile'];w=f'GATHER {i} {oname(i)} {sp["label"]}'
        if s['kind']=='woodcutting':
            tr=[x for x in locs if lname(x[3]).lower() in [y.lower() for y in s['treeNames']] and any(v=='Chop down' for k,v in LOC[x[3]].items() if isinstance(v,str)) and d(t,*x[:3])<=14]
            ok('gather',len(tr)>=1,f'{w}: no {s["treeNames"]} within 14')
        elif s['kind']=='mining':
            rid=W['FALLBACK_ROCK_IDS'][s['rockType']];rk=[x for x in locs if x[4] in rid and d(t,*x[:3])<=12]
            ok('gather',rk,f'{w}: no {s["rockType"]} rock within 12')
        elif s['kind']=='fishing':
            fs=[(nn,NPC[nn]) for x,z,l,nn in npcs if d(t,x,z,l)<=22 and nname(nn)=='Fishing spot']
            ops=[{k:v for k,v in f.items() if re.fullmatch(r'op\d',k)} for _,f in fs]
            ok('gather',any(s['action'] in o.values() and s['pairAction'] in o.values() for o in ops),f'{w}: no spot with {s["action"]}/{s["pairAction"]} within 22; has {set(map(str,ops))}')
        elif s['kind']=='flax_spin':
            ok('gather',any(lname(x[3])=='Flax' and d(sp['flaxTile'],*x[:3])<=10 for x in locs),f'{w}: no flax')
            ok('gather',any('pinning wheel' in lname(x[3]) and d(sp['wheelTile'],*x[:3])<=6 for x in locs),f'{w}: no wheel')
        b=sp.get('bankTile')
        if b: ok('bank',any(re.search('bank',(lname(x[3]) or '')+x[3],re.I) and d(b,*x[:3])<=8 for x in locs),f'{w}: no bank near {b}')
# ---- banks
for b in W['BANKS_2004_LIST']: ok('bank',any(re.search('bank',(lname(x[3]) or '')+x[3],re.I) and d(b['tile'],*x[:3])<=8 for x in locs),f'BANK {b["name"]}: no booth')
# ---- the other tables of places
def near_loc(rx,t,r): return [x for x in locs if re.search(rx,lname(x[3]),re.I) and d(t,*x[:3])<=r]
for k,rx,r in(('FURNACE_SPOTS','furnace',6),('ANVIL_SPOTS','^anvil$',6),('SPIN_WHEELS','spinning wheel',6),('COOK_SPOTS','range|stove|fire',14)):
    for sp in W[k]: ok('place',near_loc(rx,sp['tile'],r),f'{k} {sp["label"]}: nothing at {sp["tile"]}')
for sp in W['TANNER_VENDORS']+W['ESSENCE_TELEPORTERS']: ok('place',near_npc(sp['npc'],sp['tile'],10),f'{sp["label"]}: no {sp["npc"]}; nearest {near_npc(sp["npc"],sp["tile"],80)[:2]}')
for i,l in W['TALISMAN_HUNT_SPOTS'].items():
    for sp in l: ok('place',near_npc(sp['npc'],sp['tile'],sp['radius']),f'TALISMAN {i} {sp["label"]}: no {sp["npc"]} within {sp["radius"]}; nearest {near_npc(sp["npc"],sp["tile"],60)[:2]}')
for h in W['HERBLORE_SECONDARY_SOURCES']:
    if h.get('shopNpc'):
        z=near_npc(h['shopNpc'],h['shopStand'],h['searchRadius']);ok('place',z,f'HERB {h["id"]}: no {h["shopNpc"]} within {h["searchRadius"]} of the stand; nearest {near_npc(h["shopNpc"],h["shopStand"],60)[:2]}')
        want=objname[h.get('grindFromId') or h['itemId']]
        if z: ok('place',any(st[0]==want and int(st[1])>0 for s in shops(z[0][1]) for st in INV[s[0]]['stock']),f'HERB {h["id"]}: {h["shopNpc"]} does not stock {want}')
    elif h['mode']=='loot': ok('place',any(o[3]==h['itemId'] and d(h['anchor'],*o[:3])<=h['searchRadius'] for o in objs),f'HERB {h["id"]}: no spawn near the anchor')
for b in W['BANKS_2004_LIST']: pass
# ---- recipes
for i,r in D['supplies']['SUPPLY_RECIPES'].items():
    w=f'RECIPE {i} {oname(i)}'
    for t in r.get('spots',[]):
        if r['kind'] in('kill','npc'):
            h=[x for nm in r['npcs'] for x in near_npc(nm,t,16) if not r.get('npcIds') or int(cfg_id(x[1])) in r['npcIds']] if 0 else [x for nm in r['npcs'] for x in near_npc(nm,t,16) if not r.get('npcIds') or [k for k,v in npcname.items() if v==x[1]][0] in r['npcIds']]
            ok('recipe',h,f'{w}: no {r["npcs"]} within 16 of {t}')
            W_ROW.append((w,(t['x'],t['z']),collections.Counter((x[1],NPC[x[1]].get('vislevel'),tuple(v for k,v in NPC[x[1]].items() if re.fullmatch(r'op\d',k))) for x in h),'',''))
        elif r['kind'] in('loc','pick'):
            h=sorted([(d(t,*x[:3]),x[3],x[:3]) for x in locs if lname(x[3]) in r['locs'] and d(t,*x[:3])<=14])
            ok('recipe',h,f'{w}: no {r["locs"]} within 14 of {t}');W_ROW.append((w,(t['x'],t['z']),h[:2],'',''))
        elif r['kind']=='burn': pass
    if r['kind']=='talk':
        ok('recipe',near_npc(r['npc'],r['tile'],r.get('radius',8)),f'{w}: no {r["npc"]}')
# ---- names, quest catalogue
for i,nm in D['items']['ITEM_NAMES'].items():
    ok('name',oname(i).lower()==nm.lower(),f'ITEM_NAMES {i}: "{nm}", server "{oname(i)}" ({objname.get(int(i))})')
src=set(W['SHOP_OPTIONS'])|set(W['FREE_GROUND_SPAWNS'])|set(W['GATHER_SOURCES'])|set(D['supplies']['SUPPLY_RECIPES'])
for q in D['quests']['QUEST_CATALOG']:
    for it in q.get('items',[])+(q.get('weak') or {}).get('items',[]):
        for j in it.get('anyOf') or [it['id']]:
            ok('quest',str(j) in D['items']['ITEM_NAMES'],f'{q["name"]}: {j} has no name entry')
        ok('quest',str(it['id']) in src,f'{q["name"]}: {it["id"]} {oname(it["id"])} has no source')
for i,r in D['supplies']['SUPPLY_RECIPES'].items():
    for p in [x[0] for x in r.get('inputs') or []]+(r.get('tools') or []): ok('quest',str(p) in src,f'RECIPE {i}: part {p} {oname(p)} has no source')
if '-v' in sys.argv:
    for r in W_ROW: print(*r)
print(dict(n));print(len(bad),'problems')
for k,m in bad: print(f'[{k}] {m}')
